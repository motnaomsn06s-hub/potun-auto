"""FRAME SCOPE のデータ係（南関4場だけ）。

地方競馬公式の「データダウンロード」（レース情報・オッズ情報のZIP）だけを使う。公式の説明書は、
プログラムでの取得をこの機能に限って認め、当日ファイルは2分に1回までと決めている（2026-12-24に確認）。
前回の取得時刻はDBに残すので、サーバーが再起動しても間隔は縮まらない。

月次のレース情報（1ファイル1日1回まで）は、指数と展開に使う近走を1年分ためるときだけ取る。
DBは frame_ で始まる表を足すだけで、以前からの表は読み書きしない。
"""
import csv
import io
import json
import re
import tempfile
import threading
import time
import unicodedata
import zipfile
from datetime import date as Date, datetime, timedelta, timezone

import frame_call

JST = timezone(timedelta(hours=9))
BASE = "https://www.keiba.go.jp/KeibaWeb/DataDownload/"
VENUES = ("浦和", "船橋", "大井", "川崎")
MIN_GAP = 125                 # 秒。公式の上限（2分に1回）より少し長くあける
RACE_EVERY = 30 * 60          # レース情報（出馬表・結果）は30分ごと
RETRY_EVERY = 10 * 60         # 取れなかったときは10分後にもう一度
QUIET_EVERY = 3 * 3600        # 南関の開催がない日は3時間ごとに確かめるだけ
MAX_ZIP = 60_000_000
MONTHS_BACK = 12              # 近走用にさかのぼる月数
FINAL_READY = timedelta(hours=26, minutes=30)      # 公式の月次は毎日午前2時ごろ、前の日までの確定分に替わる
FINAL_BACK, FINAL_TRIES = 31, 3                    # 確定オッズで埋めるのは1か月前まで。1日1回、3回だめならやめる
MONTH_SPENT = {"2026-12-25"}                       # この日の12月分は、GitHub の検証（frame-verify）が0時台に取り終えている（月次は1日1回まで）
SCHEMA = """
CREATE TABLE IF NOT EXISTS frame_races(race_id TEXT PRIMARY KEY,date TEXT,payload TEXT,latest TEXT,updated_at TEXT);
CREATE INDEX IF NOT EXISTS frame_races_date ON frame_races(date);
CREATE TABLE IF NOT EXISTS frame_odds(race_id TEXT,at TEXT,payload TEXT,PRIMARY KEY(race_id,at));
CREATE TABLE IF NOT EXISTS frame_state(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS frame_calls(race_id TEXT PRIMARY KEY,date TEXT,at TEXT,fixed_at TEXT,payload TEXT);
CREATE TABLE IF NOT EXISTS frame_runs(horse TEXT,race_id TEXT,date TEXT,payload TEXT,PRIMARY KEY(horse,race_id))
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
    if re.fullmatch(r"馬(連|番連勝)?(複|複式)|馬連", t): return "um"
    if re.match(r"ワイド|拡大馬(連|番連勝)?複?", t): return "wide"
    return None                                   # 枠単・馬単・三連単などは使わない


def _rec(s):
    """成績「1-2-3-10」→ [1着,2着,3着,着外]"""
    v = re.findall(r"\d+", _n(s))
    return [int(x) for x in v[:4]] if len(v) >= 4 else None


def pair_key(a, b): return f"{min(a, b)}-{max(a, b)}"


def _rows(raw, need, days=None):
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
    keep = (line for line in text if line.lstrip('"').startswith(VENUES) and (days is None or re.sub(r"\D", "", line.split(",", 2)[1]) in days))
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


def read_zip(data, name="", days=None):
    """公式ZIP → {"races": {id: {...}}, "stamp": ISO時刻 or None, "kinds": set, "bets": set}。days を渡すと、その日の行だけを読む"""
    races, kinds, bets, days = {}, set(), set(), days and {d.replace("-", "") for d in days}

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
                    for b, g in _rows(raw, KEYS + ["発走時刻", "距離"], days):
                        race(b).update(post=_hm(g("発走時刻")), name=_n(g("レース名")), dist=_num(g("距離"), int), going=_n(g("馬場")), turn=_n(g("回り")), corner=next((x for x in (_n(g(f"コーナー通過順{i}")) for i in range(8, 0, -1)) if x), None), corners=[x for x in (_n(g(f"コーナー通過順{i}")) for i in range(1, 9)) if x], weather=_n(g("天候")), field=_num(g("頭数"), int))
                elif "horselist" in base:
                    for b, g in _rows(raw, KEYS + ["枠番", "馬番", "馬名"], days):
                        no, waku = _num(g("馬番"), int), _num(g("枠番"), int)
                        if not no or not waku or not 1 <= no <= 18 or not 1 <= waku <= 8:
                            continue
                        st = _n(g("着順"))
                        race(b).setdefault("entries", {})[str(no)] = {"no": no, "waku": waku, "name": _n(g("馬名")), "jockey": re.sub(r"^[^\w]+", "", _n(g("騎手名"))), "place": _num(st, int), "sex": _n(g("性")), "age": _num(g("齢"), int), "kg": _n(g("負担重量")), "trainer": "・".join(x for x in (_n(g("調教師所属")), _n(g("調教師"))) if x),
                            "bw": _num(g("馬体重"), int), "bwd": _n(g("馬体重増減")), "time": _n(g("タイム")), "margin": _n(g("着差")), "last3f": _num(g("上がり3F")), "pop": _num(g("人気"), int), "rec": [_rec(g(k)) for k in ("全成績", "当競馬場成績", "うち当距離成績")], "out": st if re.search("取消|除外|中止|失格", st) else None}
                elif "payback" in base:
                    for b, g in _rows(raw, KEYS + ["複勝組番1", "複勝払戻金1(円)", "枠複組番1", "枠複組番2", "枠複払戻金(円)"], days):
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
                    for b, g in _rows(raw, KEYS + ["賭式", "番号1", "番号2", "オッズ"], days):
                        t, o, a = bet_of(g("賭式")), _num(g("オッズ")), _num(g("番号1"), int)
                        if not t or not o or o < 1 or not a:
                            continue
                        bets.add(t)
                        od = race(b).setdefault("odds", {"win": {}, "place": {}, "waku": {}})
                        if t == "win": od["win"][str(a)] = o
                        elif t == "place": od["place"][str(a)] = [o, _num(g("オッズ(最大)")) or o]
                        else:
                            c = _num(g("番号2"), int)
                            if t == "waku":
                                if a <= 8 and c and 1 <= c <= 8: od["waku"][pair_key(a, c)] = o
                            elif c and c != a: od.setdefault(t, {})[pair_key(a, c)] = o
    if not kinds:
        raise ValueError("公式の「レース情報」「オッズ情報」のZIPではありません")
    m = re.search(r"(?:^|[/\"=])(?:\d{8}|\d{6})_(\d{10})\d*_", name or "")
    return {"races": races, "stamp": datetime.fromtimestamp(int(m[1]), JST).isoformat() if m else None, "kinds": kinds, "bets": bets}


# ---------------------------------------------------------------- 終わったレース → 馬ごとの1走（frame/form.mjs の runsOf と同じ）
def corner(text):
    out, at = {}, 0
    for m in re.finditer(r"\(([^)]*)\)|\d+", str(text or "")):
        g = [int(x) for x in re.findall(r"\d+", m[1] if m[1] is not None else m[0])]
        for x in g: out.setdefault(x, at + (len(g) + 1) / 2)
        at += len(g)
    return out


def _sec(s):
    """公式のタイムは「1277」（1分27秒7）や「499」（49秒9）。「1:27.7」の形も読む"""
    if re.fullmatch(r"\d{3,5}", s or ""): return int(s.zfill(4)[:-3]) * 60 + int(s[-3:]) / 10
    m = re.fullmatch(r"(?:(\d+):)?(\d+(?:\.\d+)?)", s or "")
    return int(m[1] or 0) * 60 + float(m[2]) if m else None


def runs_of(r):
    es = [e for e in (r.get("entries") or {}).values() if (e.get("place") or 0) >= 1 and e.get("name")]
    if len(es) < 5: return []
    times = [t for t in (_sec(e.get("time")) for e in es) if t]; win = min(times) if times else None
    cs = r.get("corners") or ([r["corner"]] if r.get("corner") else []); a, z = corner(cs[0]) if cs else {}, corner(cs[-1]) if cs else {}; l3 = sorted(e["last3f"] for e in es if e.get("last3f"))
    r2 = lambda v: None if v is None else round(v + 1e-9, 2)
    return [(e["name"], {"d": r["date"], "v": r["venue"], "r": r["no"], "m": r.get("dist"), "g": r.get("going") or "", "f": len(es), "p": e["place"], "b": r2(_sec(e.get("time")) - win) if _sec(e.get("time")) and win else None,
                         "s": r2(a[e["no"]]) if len(cs) > 1 and e["no"] in a else None, "c": r2(z.get(e["no"])), "l": l3.index(e["last3f"]) + 1 if e.get("last3f") else None, "j": e.get("jockey") or ""}) for e in es]


def month_due(now, posts, state):
    """近走用の月次ファイルを取るか。レースの前後は触らず、1つの月は1日1回まで、取れた月は二度と取らない。"""
    if any(-5 <= (t - now).total_seconds() / 60 <= 25 for t in posts): return None
    for i in range(MONTHS_BACK + 1):
        y, m = divmod(now.year * 12 + now.month - 1 - i, 12); k = f"{y}-{m + 1:02d}"
        if not state.get("month_ok_" + k) and state.get("month_try_" + k) != now.date().isoformat(): return k
    return None


def final_ready(day): return datetime.combine(Date.fromisoformat(day), datetime.min.time(), JST) + FINAL_READY


def final_due(now, posts, state, lack):
    """記録のない終わったレースを、公式の月次ファイル（確定オッズ・結果）で埋めるか。lack は {日付: {"odds","race"}}。返すのは (種類, 月, 日付の一覧)。"""
    today = now.date().isoformat()
    if today in MONTH_SPENT or (now.hour == 0 and now.minute < 10) or any(-5 <= (t - now).total_seconds() / 60 <= 25 for t in posts): return None
    for kind, used in (("odds", "final_try_"), ("race", "month_try_")):
        for m in sorted({d[:7] for d in lack}):
            days = sorted(d for d, k in lack.items() if d[:7] == m and kind in k and now >= final_ready(d) and int(state.get(f"final_n_{kind}_{d}") or 0) < FINAL_TRIES)
            if days and state.get(used + m) != today: return kind, m, days
    return None


def final_day(now, state, day):
    """その日の確定オッズを取りに行く予定日。もう取りに行かないなら None。"""
    if day >= now.date().isoformat() or (now.date() - Date.fromisoformat(day)).days > FINAL_BACK or int(state.get("final_n_odds_" + day) or 0) >= FINAL_TRIES: return None
    d = max(now, final_ready(day)).date()
    while d.isoformat() in MONTH_SPENT or state.get("final_try_" + day[:7]) == d.isoformat(): d += timedelta(days=1)
    return d.isoformat()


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


def races_due(now, day, last, open_races, failed=False):
    """公式の当日ファイルは0時すぎに新しい日付へ替わる（2026-12-25の0:02に確認）。日付が変わって最初の1回は夜中でも取る。"""
    if now.hour == 0 and now.minute < 10: return False
    if not last or last.astimezone(JST).date() != now.date(): return True
    gap = (now - last).total_seconds()
    if failed: return gap >= RETRY_EVERY                     # 取れなかったときは3時間待たずに取り直す
    if not 8 <= now.hour < 23: return False
    return gap >= (RACE_EVERY if open_races else QUIET_EVERY)


# ---------------------------------------------------------------- 取って保存する
def download(kind):
    """kind は race / odds（当日）か、month:2026-11（月次のレース情報）、final:2026-11（月次の確定オッズ）"""
    import requests
    month = kind[6:].split("-") if kind.startswith(("month:", "final:")) else None
    path = "OddsDataDownload" if kind.startswith(("odds", "final:")) else "RaceDataDownload"
    r = requests.get(BASE + path, params={"type": "monthly", "k_year": int(month[0]), "k_month": int(month[1])} if month else {"type": "daily"}, headers={"User-Agent": "FrameScope/1.0 (potun-auto; personal use)"}, timeout=(5, 60), stream=True)
    try:
        r.raise_for_status()
        big = kind.startswith("final:"); buf = tempfile.SpooledTemporaryFile(max_size=8_000_000) if big else io.BytesIO()      # 月次のオッズは大きいので、メモリに載せずに読む
        for part in r.iter_content(65536):
            buf.write(part)
            if buf.tell() > (3 * MAX_ZIP if big else MAX_ZIP): raise ValueError("公式ファイルが大きすぎます")
        return buf if big else buf.getvalue(), r.headers.get("Content-Disposition", "") + " " + r.url
    finally:
        r.close()


class Cache:
    """画面に返すものを手元に持つ。古くなったら、まず手元のものを返し、裏で1本だけ作り直す。画面をデータベース待ちにしない。"""
    def __init__(self, clock=time.monotonic): self.v, self.busy, self.lock, self.clock = {}, {}, threading.Lock(), clock

    def get(self, key, fresh, stale, make):
        with self.lock:
            hit = self.v.get(key); age = self.clock() - hit[0] if hit else None
            if hit and age < fresh: return hit[1]
            job = self.busy.get(key); mine = job is None
            if mine: job = self.busy[key] = threading.Event()
        if hit and age < stale:
            if mine: threading.Thread(target=self._quiet, args=(key, make, job), daemon=True, name="frame-cache").start()
            return hit[1]
        if mine: return self._run(key, make, job)
        job.wait(20); hit = self.v.get(key)
        return hit[1] if hit else make()

    def _run(self, key, make, job):
        try:
            x = make()
            with self.lock:
                self.v[key] = (self.clock(), x)
                while len(self.v) > 80: self.v.pop(min(self.v, key=lambda k: self.v[k][0]))
            return x
        finally:
            with self.lock: self.busy.pop(key, None)
            job.set()

    def _quiet(self, *a):
        try: self._run(*a)
        except Exception: pass                                      # 次に開いたときにまた試す


class Frame:
    def __init__(self, con, fetch=download, clock=lambda: datetime.now(JST), model=lambda: None):
        self.con, self.fetch, self.clock, self.model, self.ready, self.cache = con, fetch, clock, model, False, Cache()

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
        fixed = self.fix(rs, now)
        posts = [datetime.fromisoformat(f"{today}T{r['post']}:00+09:00") for r in rs if r.get("post")]
        kind = "odds" if odds_due(now, posts, when("odds_try")) else "race" if races_due(now, today, when("race_try"), any(not r.get("pay") for r in rs), bool(st.get("race_error")) or not st.get("race_ok","").startswith(today)) else None
        month = None
        if not kind:
            last = max((t for t in (when("odds_try"), when("race_try"), when("month_at")) if t), default=None)
            seen, gap = when("seen_at"), (now - last).total_seconds() if last else 1e9
            fill = final_due(now, posts, st, self.lacking(now)) if gap >= MIN_GAP else None
            if fill: return self.final(*fill, now)
            watched = seen is not None and (now - seen).total_seconds() < 180          # 誰かが見ている間は、近走の取り込みを10分に1回までにする
            month = month_due(now, posts, st) if gap >= (600 if watched else MIN_GAP) else None
            if not month: return "fix:" + ",".join(fixed) if fixed else None
            return self.month(month, now)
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

    def lacking(self, now):
        """終わった日のうち、オッズの記録か結果が欠けているもの。欠けがなければ10分は見に行かない。"""
        if getattr(self, "_full", None) and now < self._full: return {}
        c = self.con(); out = {}
        try:
            for x in c.execute("SELECT r.date,r.payload,r.latest,EXISTS(SELECT 1 FROM frame_odds o WHERE o.race_id=r.race_id) AS n FROM frame_races r WHERE r.date<%s AND r.date>=%s", (now.date().isoformat(), (now.date() - timedelta(days=FINAL_BACK)).isoformat())).fetchall():
                if not x["n"] and not (x["latest"] and json.loads(x["latest"])["at"] is None): out.setdefault(x["date"], set()).add("odds")
                if '"pays"' not in x["payload"]: out.setdefault(x["date"], set()).add("race")
        finally:
            c.close()
        if not out: self._full = now + timedelta(minutes=10)
        return out

    def final(self, kind, month, days, now):
        """月次ファイルで、欠けている日だけを埋める。発走前の記録（frame_odds）と固定した結論（frame_calls）には触らない。"""
        c = self.con()                                # 取りに行く前に回数と日付を残す（失敗しても1日1回を守る）
        try:
            st = self._state(c); self._set(c, ("final_try_" if kind == "odds" else "month_try_") + month, now.date().isoformat()); self._set(c, "month_at", now.isoformat())
            for d in days: self._set(c, f"final_n_{kind}_{d}", str(int(st.get(f"final_n_{kind}_{d}") or 0) + 1))
            c.commit()
        finally:
            c.close()
        try:
            data, name = self.fetch(("final:" if kind == "odds" else "month:") + month); z = read_zip(data, name, days); c = self.con(); n = 0
            try:
                for rid, x in z["races"].items():
                    old = c.execute("SELECT payload,latest FROM frame_races WHERE race_id=%s FOR UPDATE", (rid,)).fetchone()
                    if not old: continue
                    if kind == "race":
                        p = json.loads(old["payload"]); p.update({k: v for k, v in x.items() if v not in (None, "", {}, [])})
                        c.execute("UPDATE frame_races SET payload=%s,updated_at=%s WHERE race_id=%s", (json.dumps(p, ensure_ascii=False), now.isoformat(), rid)); n += 1
                        if p.get("pay"): self._runs(c, p)
                    elif (x.get("odds") or {}).get("win") and not c.execute("SELECT 1 AS n FROM frame_odds WHERE race_id=%s LIMIT 1", (rid,)).fetchone():
                        c.execute("UPDATE frame_races SET latest=%s,updated_at=%s WHERE race_id=%s", (json.dumps({"at": None, "odds": x["odds"]}, ensure_ascii=False), now.isoformat(), rid)); n += 1
                c.commit()
            finally:
                c.close()
            with self.cache.lock: self.cache.v.clear()
            return f"final-{kind}:{month}:OK {n}"
        except Exception as e:
            return f"final-{kind}:{month}:ERR {type(e).__name__}: {str(e)[:200]}"

    def month(self, k, now):
        c = self.con()
        try:
            self._set(c, "month_try_" + k, now.date().isoformat()); self._set(c, "month_at", now.isoformat()); c.commit()
        finally:
            c.close()
        try:
            z = read_zip(*self.fetch("month:" + k)); c = self.con()
            try:
                n = self._runs(c, *z["races"].values()); self._set(c, "month_ok_" + k, now.isoformat()); c.commit()
            finally:
                c.close()
            return f"month:{k}:OK {n}"
        except Exception as e:
            return f"month:{k}:ERR {type(e).__name__}: {str(e)[:200]}"

    @staticmethod
    def _runs(c, *races):
        # 1行ずつ送ると1か月分で数分かかるので、200行ずつまとめて送る
        rows = [(name, r["id"], r["date"], json.dumps(x, ensure_ascii=False)) for r in races for name, x in runs_of(r)]
        for i in range(0, len(rows), 200):
            q = rows[i:i + 200]
            c.execute("INSERT INTO frame_runs(horse,race_id,date,payload) VALUES " + ",".join(["(%s,%s,%s,%s)"] * len(q)) + " ON CONFLICT(horse,race_id) DO NOTHING", [v for x in q for v in x])
        return len(rows)

    def fix(self, rs, now):
        """発走3分前を過ぎたら、その時点の判定盤面で結論を1回だけ保存する。発走後には作らない・書き換えない。"""
        todo = [r for r in rs if r.get("post") and r.get("entries") and 0 < (datetime.fromisoformat(f"{r['date']}T{r['post']}:00+09:00") - now).total_seconds() <= 180]
        if not todo: return []
        done, c = [], self.con()
        try:
            for r in todo:
                if c.execute("SELECT 1 AS n FROM frame_calls WHERE race_id=%s", (r["id"],)).fetchone(): continue
                post = datetime.fromisoformat(f"{r['date']}T{r['post']}:00+09:00"); left = lambda s: (post - datetime.fromisoformat(s["at"])).total_seconds() / 60
                snaps = [{"at": x["at"], "odds": json.loads(x["payload"])} for x in c.execute("SELECT at,payload FROM frame_odds WHERE race_id=%s ORDER BY at", (r["id"],)).fetchall()]
                ok = sorted((s for s in snaps if 3 <= left(s) <= 15), key=lambda s: (abs(left(s) - 5), left(s)))
                if not ok: continue
                first = next((s for s in snaps if left(s) > left(ok[0])), None); j = frame_call.judge(r, ok[0]["odds"], first and first["odds"]["win"], self.model())
                if not j: j = {"level": "skip", "rule": frame_call.RULE, "none": True}
                j["axis"] = frame_call.axis(r, ok[0]["odds"], self.model())
                c.execute("INSERT INTO frame_calls(race_id,date,at,fixed_at,payload) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(race_id) DO NOTHING", (r["id"], r["date"], ok[0]["at"], now.isoformat(), json.dumps(j, ensure_ascii=False))); done.append(r["id"])
            c.commit()
        finally:
            c.close()
        return done

    def form(self, rid):
        """そのレースの馬の、その日より前の近走（南関・新しい順に8走まで）。"""
        if not self.ready: self.init()
        c = self.con()
        try:
            x = c.execute("SELECT payload FROM frame_races WHERE race_id=%s", (rid,)).fetchone(); r = json.loads(x["payload"]) if x else {}; out = {}
            names = [e["name"] for e in (r.get("entries") or {}).values() if e.get("name")]
            if names:
                for y in c.execute(f"SELECT horse,payload FROM frame_runs WHERE horse IN ({','.join(['%s'] * len(names))}) AND date<%s ORDER BY date DESC", (*names, r["date"])).fetchall():
                    v = out.setdefault(y["horse"], [])
                    if len(v) < 8: v.append(json.loads(y["payload"]))
            return {"ok": True, "runs": out, "months": sum(k.startswith("month_ok_") for k in self._state(c))}
        finally:
            c.close()

    def score(self):
        """発走前に固定した結論の採点。払戻が出たレースだけ。取消になった馬は数えない。"""
        if not self.ready: self.init()
        c = self.con()
        try:
            rows = c.execute("SELECT k.race_id,k.date,k.payload AS call,r.payload AS race FROM frame_calls k JOIN frame_races r USING(race_id) ORDER BY k.date,k.race_id").fetchall()
        finally:
            c.close()
        out, axes, wait = [], [], 0
        for x in rows:
            j, r = json.loads(x["call"]), json.loads(x["race"])
            if j.get("none") and not j.get("axis"): continue
            if not r.get("pay"): wait += 1; continue
            es = r.get("entries") or {}; a = j.get("axis"); ae = es.get(str(a["no"])) or {} if a else {}
            if a and not re.search("取消|除外", ae.get("out") or ""): axes.append({"id": x["race_id"], "date": x["date"], "venue": r["venue"], "no": r["no"], "axis": a["no"], "waku": a["waku"], "rank": a["rank"], "p": a["p"], "grade": a.get("grade"), "win": a["win"], "place": ae.get("place"), "hit": 1 if (ae.get("place") or 99) <= 3 else 0, "yen": r["pay"].get(str(a["no"]), 0)})
            if j.get("none"): continue
            e = es.get(str(j["pick"])) or {}
            mark = lambda ns: [{"no": n, "yen": r["pay"].get(str(n), 0), "hit": 1 if r["pay"].get(str(n)) else 0} for n in ns or [] if not re.search("取消|除外", (es.get(str(n)) or {}).get("out") or "")]
            if re.search("取消|除外", e.get("out") or ""): continue
            yen = r["pay"].get(str(j["pick"]), 0); out.append({"id": x["race_id"], "date": x["date"], "venue": r["venue"], "no": r["no"], **{k: j.get(k) for k in ("waku", "pick", "type", "gap", "level", "win", "pickRank", "z", "rule")}, "risk": mark(j.get("risk")), "buys": mark(j.get("buys")), "place": e.get("place"), "hit": 1 if yen else 0, "yen": yen, "frame": 1 if str(j["waku"]) in ((r.get("wakuPay") or {}).get("pair") or "").split("-") else 0})
        return {"ok": True, "rows": out, "axes": axes, "wait": wait}

    def save(self, z, now):
        at = z["stamp"] or now.isoformat()
        c = self.con()
        try:
            for rid, x in z["races"].items():
                old = c.execute("SELECT payload,latest FROM frame_races WHERE race_id=%s FOR UPDATE", (rid,)).fetchone()
                p = json.loads(old["payload"]) if old else {}; fresh = "pay" not in p
                odds = x.pop("odds", None)
                p.update({k: v for k, v in x.items() if v not in (None, "", {}, [])})
                if fresh and x.get("pay"): self._runs(c, p)          # 結果が出たら、次からの近走に足す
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

    # ---- 画面へ渡す（手元の控えから。開催日は20秒、過ぎた日は10分で作り直す）
    def view_day(self, date=None):
        now = self.clock(); old = bool(date) and date < now.date().isoformat()
        d = self.cache.get(("day", date or ""), 600 if old else 20, 86400 if old else 150, lambda: self._seen(self.day(date)))
        return {**d, "now": now.isoformat()}

    def view_form(self, rid): return self.cache.get(("form", rid), 600, 86400, lambda: self.form(rid))
    def view_score(self): return self.cache.get(("score",), 120, 86400, self.score)

    def _seen(self, d):
        """画面が見られている印。取り込みを譲るためだけに使う"""
        now = self.clock()
        if getattr(self, "_mark", None) is None or (now - self._mark).total_seconds() >= 60:
            self._mark = now; threading.Thread(target=self._save_seen, args=(now,), daemon=True, name="frame-seen").start()
        return d

    def _save_seen(self, now):
        try:
            c = self.con()
            try: self._set(c, "seen_at", now.isoformat()); c.commit()
            finally: c.close()
        except Exception: pass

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
            calls = {x["race_id"]: {**json.loads(x["payload"]), "at": x["at"], "fixed_at": x["fixed_at"]} for x in c.execute("SELECT * FROM frame_calls WHERE date=%s", (date,)).fetchall()} if date else {}
            st = self._state(c)
            recorded = c.execute("SELECT COUNT(*) AS n FROM frame_races r WHERE payload LIKE %s AND EXISTS(SELECT 1 FROM frame_odds o WHERE o.race_id=r.race_id)", ('%"pay"%',)).fetchone()["n"]
        finally:
            c.close()
        races = {}
        for x in rows:
            s, last = snaps.get(x["race_id"], []), json.loads(x["latest"]) if x["latest"] else None
            if last and last["at"] is None: s = s or [last]               # 確定オッズ（時刻なし）。発走前の記録があればそちらだけを使う
            elif last and all(y["at"] != last["at"] for y in s): s = sorted(s + [last], key=lambda y: datetime.fromisoformat(y["at"]))
            races[x["race_id"]] = {**json.loads(x["payload"]), "snaps": s, "call": calls.get(x["race_id"])}
        err = st.get("odds_error") or st.get("race_error") or ""
        return {"ok": True, "date": date, "dates": dates, "races": races, "recorded": recorded, "error": err, "fill": final_day(self.clock(), st, date) if date and any(not r["snaps"] for r in races.values()) else None, "odds_ok": st.get("odds_ok"), "race_ok": st.get("race_ok"), "now": self.clock().isoformat()}


REPORT_URL = "https://raw.githubusercontent.com/motnaomsn06s-hub/potun-auto/frame-report/report.json"
_report = {"at": None, "data": None}


def report(now=None):
    """過去レースの検証結果（GitHub Actions の frame-verify が作る）。1時間に1回だけ、裏で見に行く。"""
    now = now or datetime.now(JST)
    if _report["at"] is None or now - _report["at"] > timedelta(hours=1):
        _report["at"] = now
        t = threading.Thread(target=_load_report, daemon=True, name="frame-report"); t.start()
        if _report["data"] is None: t.join(4)                       # 最初の1回だけ少し待つ
    return _report["data"]


def _load_report():
    import requests
    try:
        r = requests.get(REPORT_URL, timeout=(3, 8))
        if r.status_code == 200: _report["data"] = r.json()
    except Exception:
        if _report["data"] is None: _report["at"] = datetime.now(JST) - timedelta(minutes=55)      # 5分後にもう一度
