"""FRAME SCOPE のデータ係（南関4場だけ）。

地方競馬公式の「データダウンロード」（レース情報・オッズ情報のZIP）だけを使う。公式の説明書は、
プログラムでの取得をこの機能に限って認め、当日ファイルは2分に1回までと決めている（2026-12-24に確認）。
前回の取得時刻はDBに残すので、サーバーが再起動しても間隔は縮まらない。

DBは frame_ で始まる3つの表を足すだけで、以前からの表は読み書きしない。
"""
import csv
import io
import json
import re
import unicodedata
import zipfile
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))
BASE = "https://www.keiba.go.jp/KeibaWeb/DataDownload/"
VENUES = ("浦和", "船橋", "大井", "川崎")
MIN_GAP = 125                 # 秒。公式の上限（2分に1回）より少し長くあける
RACE_EVERY = 30 * 60          # レース情報（出馬表・結果）は30分ごと
QUIET_EVERY = 3 * 3600        # 南関の開催がない日は3時間ごとに確かめるだけ
MAX_ZIP = 60_000_000
SCHEMA = """
CREATE TABLE IF NOT EXISTS frame_races(race_id TEXT PRIMARY KEY,date TEXT,payload TEXT,latest TEXT,updated_at TEXT);
CREATE INDEX IF NOT EXISTS frame_races_date ON frame_races(date);
CREATE TABLE IF NOT EXISTS frame_odds(race_id TEXT,at TEXT,payload TEXT,PRIMARY KEY(race_id,at));
CREATE TABLE IF NOT EXISTS frame_state(k TEXT PRIMARY KEY,v TEXT)
"""


# ---------------------------------------------------------------- ZIP を読む（frame/nar.mjs と同じ形にそろえる）
def _n(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", s or "").replace("\ufeff", "")).strip()


def _num(s, kind=float):
    t = _n(s).replace(",", "")
    return kind(float(t)) if re.fullmatch(r"\d+(\.\d+)?", t) else None


def _day(s):
    t = re.sub(r"\D", "", _n(s))
    return f"{t[:4]}-{t[4:6]}-{t[6:]}" if re.fullmatch(r"20\d{6}", t) else None


def _hm(s):
    t = re.sub(r"\D", "", _n(s))
    return f"{t[:-2].zfill(2)}:{t[-2:]}" if re.fullmatch(r"\d{3,4}", t) else None


def bet_of(s):
    t = _n(s).replace(" ", "")
    if t.startswith("単勝"): return "win"
    if t.startswith("複勝"): return "place"
    if re.fullmatch(r"枠(連|番連勝)?(複|複式)|枠連", t): return "waku"
    return None                                   # 枠単・馬連・三連単などは使わない


def _rows(raw, need):
    head = raw.read(4096)
    try:
        head.decode("utf-8")
        enc = "utf-8"
    except UnicodeDecodeError as e:
        enc = "utf-8" if e.start > 4090 else "cp932"   # 4096バイト目で文字が切れただけならUTF-8
    text = io.TextIOWrapper(io.BufferedReader(_Joined(head, raw)), encoding=enc, errors="replace", newline="")
    first = next(csv.reader([text.readline()]), [])
    names = [_n(x).replace(" ", "") for x in first]
    miss = [x for x in need if x not in names]
    if miss:
        raise ValueError("公式ファイルの列が変わっています：" + "・".join(miss))
    at = {x: i for i, x in enumerate(names)}
    keep = (line for line in text if line.lstrip('"').startswith(VENUES))
    for c in csv.reader(keep):
        if len(c) < len(need):
            continue
        venue = next((v for v in VENUES if _n(c[at["競馬場"]]).startswith(v)), None)
        day, no = _day(c[at["競走年月日"]]), _num(c[at["レース番号"]], int)
        if venue and day and no and 1 <= no <= 12:
            yield {"venue": venue, "date": day, "no": no}, (lambda k, c=c: c[at[k]] if k in at and at[k] < len(c) else "")


class _Joined(io.RawIOBase):
    def __init__(self, head, rest): self.head, self.rest = head, rest
    def readable(self): return True
    def readinto(self, b):
        d = self.head[:len(b)] if self.head else self.rest.read(len(b))
        if self.head: self.head = self.head[len(d):]
        b[:len(d)] = d
        return len(d)


PAYS = ([("単勝", ["単勝組番"], "単勝払戻金(円)", "単勝人気")] + [("複勝", [f"複勝組番{i}"], f"複勝払戻金{i}(円)", f"複勝人気{i}") for i in (1, 2, 3)]
        + [("枠連", ["枠複組番1", "枠複組番2"], "枠複払戻金(円)", "枠複人気"), ("馬連", ["馬複組番1", "馬複組番2"], "馬複払戻金(円)", "馬複人気1")]
        + [("ワイド", [f"ワイド組番{i}馬番1", f"ワイド組番{i}馬番2"], f"ワイド払戻金{i}(円)", f"ワイド人気{i}") for i in (1, 2, 3)]
        + [("枠単", ["枠単組番1", "枠単組番2"], "枠単払戻金(円)", "枠単人気"), ("馬単", ["馬単組番1", "馬単組番2"], "馬単払戻金(円)", "馬単人気1")]
        + [(k, [f"{k}組番馬番{i}" for i in (1, 2, 3)], f"{k}払戻金(円)", f"{k}人気") for k in ("3連複", "3連単")])
KEYS = ["競馬場", "競走年月日", "レース番号"]


def read_zip(data, name=""):
    """公式ZIP → {"races": {id: {...}}, "stamp": ISO時刻 or None, "kinds": set, "bets": set}"""
    races, kinds, bets = {}, set(), set()

    def race(b):
        rid = f"{b['date'].replace('-', '')}-{b['venue']}-{b['no']:02d}"
        return races.setdefault(rid, {"id": rid, **b})

    with zipfile.ZipFile(io.BytesIO(data) if isinstance(data, bytes) else data) as z:
        if sum(i.file_size for i in z.infolist()) > 1_500_000_000:
            raise ValueError("ZIPの中身が大きすぎます")
        for info in z.infolist():
            base = info.filename.rsplit("/", 1)[-1].lower()
            if not base.endswith(".csv"):
                continue
            with z.open(info) as raw:
                if "racelist" in base:
                    kinds.add("race")
                    for b, g in _rows(raw, KEYS + ["発走時刻", "距離"]):
                        race(b).update(post=_hm(g("発走時刻")), name=_n(g("レース名")), dist=_num(g("距離"), int), going=_n(g("馬場")), turn=_n(g("回り")), corner=next((x for x in (_n(g(f"コーナー通過順{i}")) for i in range(8, 0, -1)) if x), None), weather=_n(g("天候")), field=_num(g("頭数"), int))
                elif "horselist" in base:
                    for b, g in _rows(raw, KEYS + ["枠番", "馬番", "馬名"]):
                        no, waku = _num(g("馬番"), int), _num(g("枠番"), int)
                        if not no or not waku or not 1 <= no <= 18 or not 1 <= waku <= 8:
                            continue
                        st = _n(g("着順"))
                        race(b).setdefault("entries", {})[str(no)] = {"no": no, "waku": waku, "name": _n(g("馬名")), "jockey": re.sub(r"^[^\w]+", "", _n(g("騎手名"))), "place": _num(st, int), "sex": _n(g("性")), "age": _num(g("齢"), int), "kg": _n(g("負担重量")), "trainer": "・".join(x for x in (_n(g("調教師所属")), _n(g("調教師"))) if x),
                            "bw": _num(g("馬体重"), int), "bwd": _n(g("馬体重増減")), "time": _n(g("タイム")), "margin": _n(g("着差")), "last3f": _num(g("上がり3F")), "out": st if re.search("取消|除外|中止|失格", st) else None}
                elif "payback" in base:
                    for b, g in _rows(raw, KEYS + ["複勝組番1", "複勝払戻金1(円)", "枠複組番1", "枠複組番2", "枠複払戻金(円)"]):
                        r, pay = race(b), {}
                        for i in (1, 2, 3):
                            no, yen = _num(g(f"複勝組番{i}"), int), _num(g(f"複勝払戻金{i}(円)"), int)
                            if no and yen: pay[str(no)] = yen
                        if pay: r["pay"] = {**r.get("pay", {}), **pay}
                        for k, nos, yen, pop in PAYS:
                            nums, y = [_num(g(x), int) for x in nos], _num(g(yen), int)
                            if y and all(nums):
                                combo, rows = ("→" if "単" in k else "-").join(map(str, nums)), r.setdefault("pays", {}).setdefault(k, [])
                                if all(x[0] != combo for x in rows): rows.append([combo, y, _num(g(pop), int)])
                        a, c, y = _num(g("枠複組番1"), int), _num(g("枠複組番2"), int), _num(g("枠複払戻金(円)"), int)
                        if a and c and y and "wakuPay" not in r: r["wakuPay"] = {"pair": "-".join(map(str, sorted((a, c)))), "yen": y, "pop": _num(g("枠複人気"), int)}
                        w, y = _num(g("単勝組番"), int), _num(g("単勝払戻金(円)"), int)
                        if w and y and "winPay" not in r: r["winPay"] = {"no": w, "yen": y}
                elif "odds" in base:
                    kinds.add("odds")
                    for b, g in _rows(raw, KEYS + ["賭式", "番号1", "番号2", "オッズ"]):
                        t, o, a = bet_of(g("賭式")), _num(g("オッズ")), _num(g("番号1"), int)
                        if not t or not o or o < 1 or not a:
                            continue
                        bets.add(t)
                        od = race(b).setdefault("odds", {"win": {}, "place": {}, "waku": {}})
                        if t == "win": od["win"][str(a)] = o
                        elif t == "place": od["place"][str(a)] = [o, _num(g("オッズ(最大)")) or o]
                        else:
                            c = _num(g("番号2"), int)
                            if a <= 8 and c and 1 <= c <= 8: od["waku"]["-".join(map(str, sorted((a, c))))] = o
    if not kinds:
        raise ValueError("公式の「レース情報」「オッズ情報」のZIPではありません")
    m = re.search(r"(?:^|[/\"=])(?:\d{8}|\d{6})_(\d{10})\d*_", name or "")
    return {"races": races, "stamp": datetime.fromtimestamp(int(m[1]), JST).isoformat() if m else None, "kinds": kinds, "bets": bets}


# ---------------------------------------------------------------- いつ取るか
def odds_due(now, posts, last):
    """オッズを取るべきか。発走15分前・10分前に1回ずつ、6分半前からは間隔をあけて2分前まで続ける。"""
    if last and (now - last).total_seconds() < MIN_GAP:
        return False
    for t in posts:
        m, prev = (t - now).total_seconds() / 60, (t - last).total_seconds() / 60 if last else 1e9
        if 2.0 <= m <= 6.5: return True
        if 13 <= m <= 15.5 and prev > 15.5: return True
        if 8.5 <= m <= 10.5 and prev > 10.5: return True
    return False


def races_due(now, day, last, open_races):
    if not 8 <= now.hour < 23: return False
    if not last or last.astimezone(JST).date() != now.date(): return True
    gap = (now - last).total_seconds()
    return gap >= (RACE_EVERY if open_races else QUIET_EVERY)


# ---------------------------------------------------------------- 取って保存する
def download(kind):
    import requests
    path = {"race": "RaceDataDownload", "odds": "OddsDataDownload"}[kind]
    r = requests.get(BASE + path, params={"type": "daily"}, headers={"User-Agent": "FrameScope/1.0 (potun-auto; personal use)"}, timeout=(5, 60), stream=True)
    try:
        r.raise_for_status()
        buf = io.BytesIO()
        for part in r.iter_content(65536):
            buf.write(part)
            if buf.tell() > MAX_ZIP: raise ValueError("公式ファイルが大きすぎます")
        return buf.getvalue(), r.headers.get("Content-Disposition", "") + " " + r.url
    finally:
        r.close()


class Frame:
    def __init__(self, con, fetch=download, clock=lambda: datetime.now(JST)):
        self.con, self.fetch, self.clock, self.ready = con, fetch, clock, False

    def init(self):
        c = self.con()
        try:
            for s in SCHEMA.split(";"):
                if s.strip(): c.execute(s)
            c.commit()
            self.ready = True
        finally:
            c.close()

    def _state(self, c): return {x["k"]: x["v"] for x in c.execute("SELECT k,v FROM frame_state").fetchall()}

    @staticmethod
    def _set(c, k, v): c.execute("INSERT INTO frame_state(k,v) VALUES(%s,%s) ON CONFLICT(k) DO UPDATE SET v=EXCLUDED.v", (k, v))

    def step(self):
        """15秒ごとに呼ばれる。1回に取るのは多くても1ファイル。何を取ったかを返す。"""
        if not self.ready: self.init()
        now = self.clock(); today = now.date().isoformat()
        c = self.con()
        try:
            st = self._state(c)
            rows = c.execute("SELECT race_id,payload FROM frame_races WHERE date=%s", (today,)).fetchall()
        finally:
            c.close()
        rs = [json.loads(x["payload"]) for x in rows]
        when = lambda k: datetime.fromisoformat(st[k]) if st.get(k) else None
        posts = [datetime.fromisoformat(f"{today}T{r['post']}:00+09:00") for r in rs if r.get("post")]
        kind = "odds" if odds_due(now, posts, when("odds_try")) else "race" if races_due(now, today, when("race_try"), any(not r.get("pay") for r in rs)) else None
        if not kind: return None
        c = self.con()                                # 取りに行く前に時刻を残す（失敗しても間隔を守る）
        try:
            self._set(c, kind + "_try", now.isoformat()); c.commit()
        finally:
            c.close()
        try:
            data, name = self.fetch(kind)
            z = read_zip(data, name)
            self.save(z, now)
            err = "" if kind == "race" or not z["races"] or "waku" in z["bets"] else "公式のオッズ情報に枠連が入っていません"
        except Exception as e:
            err = f"{type(e).__name__}: {str(e)[:200]}"
        c = self.con()
        try:
            self._set(c, kind + "_error", err)
            if not err: self._set(c, kind + "_ok", now.isoformat())
            c.commit()
        finally:
            c.close()
        return kind + (":ERR " + err if err else ":OK")

    def save(self, z, now):
        at = z["stamp"] or now.isoformat()
        c = self.con()
        try:
            for rid, x in z["races"].items():
                old = c.execute("SELECT payload,latest FROM frame_races WHERE race_id=%s FOR UPDATE", (rid,)).fetchone()
                p = json.loads(old["payload"]) if old else {}
                odds = x.pop("odds", None)
                p.update({k: v for k, v in x.items() if v not in (None, "", {})})
                latest = json.dumps({"at": at, "odds": odds}, ensure_ascii=False) if odds and odds["win"] else old["latest"] if old else None
                c.execute("INSERT INTO frame_races(race_id,date,payload,latest,updated_at) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(race_id) DO UPDATE SET payload=EXCLUDED.payload,latest=EXCLUDED.latest,updated_at=EXCLUDED.updated_at",
                          (rid, x["date"], json.dumps(p, ensure_ascii=False), latest, now.isoformat()))
                if odds and odds["win"] and p.get("post"):       # 時系列に残すのは発走20分前から直後まで
                    m = (datetime.fromisoformat(f"{x['date']}T{p['post']}:00+09:00") - datetime.fromisoformat(at)).total_seconds() / 60
                    if -3 <= m <= 20:
                        c.execute("INSERT INTO frame_odds(race_id,at,payload) VALUES(%s,%s,%s) ON CONFLICT(race_id,at) DO NOTHING", (rid, at, json.dumps(odds, ensure_ascii=False)))
            c.commit()
        finally:
            c.close()

    # ---- 画面へ渡す
    def day(self, date=None):
        if not self.ready: self.init()
        c = self.con()
        try:
            dates = [x["date"] for x in c.execute("SELECT DISTINCT date FROM frame_races ORDER BY date DESC LIMIT 60").fetchall()]
            date = date if date in dates else dates[0] if dates else None
            rows = c.execute("SELECT race_id,payload,latest FROM frame_races WHERE date=%s", (date,)).fetchall() if date else []
            snaps = {}
            for x in c.execute("SELECT o.race_id,o.at,o.payload FROM frame_odds o JOIN frame_races r USING(race_id) WHERE r.date=%s ORDER BY o.at", (date,)).fetchall() if date else []:
                snaps.setdefault(x["race_id"], []).append({"at": x["at"], "odds": json.loads(x["payload"])})
            st = self._state(c)
            recorded = c.execute("SELECT COUNT(*) AS n FROM frame_races r WHERE payload LIKE %s AND EXISTS(SELECT 1 FROM frame_odds o WHERE o.race_id=r.race_id)", ('%"pay"%',)).fetchone()["n"]
        finally:
            c.close()
        races = {}
        for x in rows:
            s, last = snaps.get(x["race_id"], []), json.loads(x["latest"]) if x["latest"] else None
            if last and all(y["at"] != last["at"] for y in s): s = sorted(s + [last], key=lambda y: datetime.fromisoformat(y["at"]))
            races[x["race_id"]] = {**json.loads(x["payload"]), "snaps": s}
        err = st.get("odds_error") or st.get("race_error") or ""
        return {"ok": True, "date": date, "dates": dates, "races": races, "recorded": recorded, "error": err, "odds_ok": st.get("odds_ok"), "race_ok": st.get("race_ok"), "now": self.clock().isoformat()}


REPORT_URL = "https://raw.githubusercontent.com/motnaomsn06s-hub/potun-auto/frame-report/report.json"
_report = {"at": None, "data": None}


def report(now=None):
    """過去レースの検証結果（GitHub Actions の frame-verify が作る）。1時間に1回だけ見に行く。"""
    import requests
    now = now or datetime.now(JST)
    if _report["at"] is None or now - _report["at"] > timedelta(hours=1):
        _report["at"] = now
        try:
            r = requests.get(REPORT_URL, timeout=(3, 8))
            if r.status_code == 200: _report["data"] = r.json()
        except Exception:
            pass
    return _report["data"]
