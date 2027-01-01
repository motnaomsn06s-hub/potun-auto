"""FRAME SCOPE のデータ係（南関4場だけ）。

地方競馬公式の「データダウンロード」（レース情報・オッズ情報のZIP）だけを使う。公式の説明書は、
プログラムでの取得をこの機能に限って認め、当日ファイルは2分に1回までと決めている（2026-12-24に確認）。
前回の取得時刻はDBに残すので、サーバーが再起動しても間隔は縮まらない。

月次のレース情報（1ファイル1日1回まで）は、指数と展開に使う近走を1年分ためるときだけ取る。
DBは frame_ で始まる表を足すだけで、以前からの表は読み書きしない。
"""
import csv
import gzip
import hashlib
import io
import json
import os
import re
import threading
import time
import unicodedata
import zipfile
from datetime import datetime, timedelta, timezone

import frame_call
import frame_form
import frame_jra

JST = timezone(timedelta(hours=9))
BASE = "https://www.keiba.go.jp/KeibaWeb/DataDownload/"
VENUES = ("浦和", "船橋", "大井", "川崎")
MIN_GAP = 125                 # 秒。公式の上限（2分に1回）より少し長くあける
RACE_EVERY = 30 * 60          # レース情報（出馬表・結果）は30分ごと
RETRY_EVERY = 10 * 60         # 取れなかったときは10分後にもう一度
WEIGH_EVERY = 10 * 60          # 馬体重の発表を待つ間だけ10分ごと
QUIET_EVERY = 3 * 3600        # 南関の開催がない日は3時間ごとに確かめるだけ
MAX_ZIP = 60_000_000
MONTHS_BACK = 12              # 近走用にさかのぼる月数
SCHEMA = """
CREATE TABLE IF NOT EXISTS frame_races(race_id TEXT PRIMARY KEY,date TEXT,payload TEXT,latest TEXT,updated_at TEXT);
CREATE INDEX IF NOT EXISTS frame_races_date ON frame_races(date);
CREATE TABLE IF NOT EXISTS frame_odds(race_id TEXT,at TEXT,payload TEXT,PRIMARY KEY(race_id,at));
CREATE TABLE IF NOT EXISTS frame_state(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS frame_calls(race_id TEXT PRIMARY KEY,date TEXT,at TEXT,fixed_at TEXT,payload TEXT);
CREATE TABLE IF NOT EXISTS frame_runs(horse TEXT,race_id TEXT,date TEXT,payload TEXT,PRIMARY KEY(horse,race_id));
CREATE TABLE IF NOT EXISTS frame_away(horse TEXT PRIMARY KEY,date TEXT,venue TEXT);
CREATE TABLE IF NOT EXISTS frame_jra(horse TEXT,born INTEGER,payload TEXT,PRIMARY KEY(horse,born))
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


def _rows(raw, need, every=False):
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
    keep = (line for line in text if every or line.lstrip('"').startswith(VENUES))
    for c in csv.reader(keep):
        if len(c) < len(need):
            continue
        venue = next((v for v in VENUES if _n(c[at["競馬場"]]).startswith(v)), None)
        day, no = _day(c[at["競走年月日"]]), _num(c[at["レース番号"]], int)
        if every and not venue: venue = _n(c[at["競馬場"]])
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
    """公式ZIP → {"races": {id: {...}}, "stamp": ISO時刻 or None, "kinds": set, "bets": set, "away": {馬名: [日付, 場]}}"""
    races, kinds, bets, away = {}, set(), set(), {}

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
                        race(b).update(post=_hm(g("発走時刻")), name=_n(g("レース名")), dist=_num(g("距離"), int), going=_n(g("馬場")), turn=_n(g("回り")), corner=next((x for x in (_n(g(f"コーナー通過順{i}")) for i in range(8, 0, -1)) if x), None), corners=[x for x in (_n(g(f"コーナー通過順{i}")) for i in range(1, 9)) if x], weather=_n(g("天候")), field=_num(g("頭数"), int))
                elif "horselist" in base:
                    for b, g in _rows(raw, KEYS + ["枠番", "馬番", "馬名"], True):
                        if b["venue"] not in VENUES:                 # 南関の外は、どこの馬かを見分けるために名前と日付だけ使う
                            name = _n(g("馬名"))
                            if name and "帯広" not in b["venue"] and not _n(g("調教師所属")).startswith("JRA") and b["date"] > away.get(name, [""])[0]: away[name] = [b["date"], b["venue"]]
                            continue
                        no, waku = _num(g("馬番"), int), _num(g("枠番"), int)
                        if not no or not waku or not 1 <= no <= 18 or not 1 <= waku <= 8:
                            continue
                        st = _n(g("着順"))
                        race(b).setdefault("entries", {})[str(no)] = {"no": no, "waku": waku, "name": _n(g("馬名")), "jockey": re.sub(r"^[^\w]+", "", _n(g("騎手名"))), "place": _num(st, int), "sex": _n(g("性")), "age": _num(g("齢"), int), "kg": _n(g("負担重量")), "trainer": "・".join(x for x in (_n(g("調教師所属")), _n(g("調教師"))) if x),
                            "bw": _num(g("馬体重"), int), "bwd": _n(g("馬体重増減")), "time": _n(g("タイム")), "margin": _n(g("着差")), "last3f": _num(g("上がり3F")), "pop": _num(g("人気"), int), "rec": [_rec(g(k)) for k in ("全成績", "当競馬場成績", "うち当距離成績")], "out": st if re.search("取消|除外|中止|失格", st) else None}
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
                            if t == "waku":
                                if a <= 8 and c and 1 <= c <= 8: od["waku"][pair_key(a, c)] = o
                            elif c and c != a: od.setdefault(t, {})[pair_key(a, c)] = o
    if not kinds:
        raise ValueError("公式の「レース情報」「オッズ情報」のZIPではありません")
    m = re.search(r"(?:^|[/\"=])(?:\d{8}|\d{6})_(\d{10})\d*_", name or "")
    return {"races": races, "stamp": datetime.fromtimestamp(int(m[1]), JST).isoformat() if m else None, "kinds": kinds, "bets": bets, "away": away}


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
                         "s": r2(a[e["no"]]) if len(cs) > 1 and e["no"] in a else None, "c": r2(z.get(e["no"])), "l": l3.index(e["last3f"]) + 1 if e.get("last3f") else None, "j": e.get("jockey") or "", "t": _sec(e.get("time")), "h": e.get("last3f") or None, "o": e.get("pop") or None, "n": r.get("name") or ""}) for e in es]


# ---------------------------------------------------------------- 転入馬と中央所属の馬を見分ける
AWAY_DAYS = 400                 # 近走と同じ期間（frame/form.mjs の OLD）
NEWCOMER = 3                    # 南関で走ったのが3回までなら、転入して間もない馬とみる
FILL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frame_fill")
AWAY_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frame_away.json.gz")


def away_key(name): return hashlib.sha1(name.encode()).hexdigest()[:10]


def moved(e, venue, seen, away):
    """1頭の {"w": どこの馬か, "n": 南関での近走の数}。ふつうの南関の馬と新馬は None。
    seen＝その日より前400日の南関での走り（場の名前）、away＝同じ期間に南関の外の地方競馬場で走ったか。
    公式の出馬表の全成績には中央の走りも入るので、地方のどこでも見つからない分を中央とみる。"""
    n, total, here = len(seen), sum((e.get("rec") or [None])[0] or []), sum((e.get("rec") or [None, None])[1] or [])
    if (e.get("trainer") or "").startswith("JRA"): return {"w": "所属", "n": n}
    if not total or n > NEWCOMER or total <= n: return None
    if here > seen.count(venue): return None if n else {"w": "休み明け", "n": 0}
    return {"w": "他地区" if away else "中央", "n": n}


def month_due(now, posts, state):
    """近走用の月次ファイルを取るか。レースの前後は触らず、1つの月は1日1回まで。タイムまで残した月（month_t_）は二度と取らない。"""
    if any(-5 <= (t - now).total_seconds() / 60 <= 25 for t in posts): return None
    for done in ("month_ok_", "month_t_"):                       # まだの月が先。そのあと、タイムを残していなかった月を1回だけ取り直す
        for i in range(MONTHS_BACK + 1):
            y, m = divmod(now.year * 12 + now.month - 1 - i, 12); k = f"{y}-{m + 1:02d}"
            if not state.get(done + k) and state.get("month_try_" + k) != now.date().isoformat(): return k
    return None


# ---------------------------------------------------------------- いつ取るか
def odds_due(now, posts, last):
    """オッズを取るべきか。発走15分前・10分前に1回ずつ、6分半前からは間隔をあけて1分半前まで続ける。"""
    if last and (now - last).total_seconds() < MIN_GAP:
        return False
    for t in posts:
        m, prev = (t - now).total_seconds() / 60, (t - last).total_seconds() / 60 if last else 1e9
        if 1.5 <= m <= 6.5: return True
        if 13 <= m <= 15.5 and prev > 15.5: return True
        if 8.5 <= m <= 10.5 and prev > 10.5: return True
    return False


def weigh_due(now, rs):
    """馬体重の発表待ちのレースがあるか。発走75分前から10分前までで、まだ1頭も入っていないもの"""
    for r in rs:
        es = [e for e in (r.get("entries") or {}).values() if not e.get("out")]
        if r.get("post") and es and not any(e.get("bw") for e in es) and 10 <= (datetime.fromisoformat(f"{r['date']}T{r['post']}:00+09:00") - now).total_seconds() / 60 <= 75: return True
    return False


def races_due(now, day, last, open_races, failed=False, weigh=False):
    """公式の当日ファイルは0時すぎに新しい日付へ替わる（2026-12-25の0:02に確認）。日付が変わって最初の1回は夜中でも取る。"""
    if now.hour == 0 and now.minute < 10: return False
    if not last or last.astimezone(JST).date() != now.date(): return True
    gap = (now - last).total_seconds()
    if weigh and gap >= WEIGH_EVERY: return True
    if failed: return gap >= RETRY_EVERY                     # 取れなかったときは3時間待たずに取り直す
    if not 8 <= now.hour < 23: return False
    return gap >= (RACE_EVERY if open_races else QUIET_EVERY)


# ---------------------------------------------------------------- 取って保存する
def download(kind):
    """kind は race / odds（当日）か、month:2026-11（月次のレース情報）"""
    import requests
    month = kind[6:].split("-") if kind.startswith("month:") else None
    path = "OddsDataDownload" if kind == "odds" else "RaceDataDownload"
    r = requests.get(BASE + path, params={"type": "monthly", "k_year": int(month[0]), "k_month": int(month[1])} if month else {"type": "daily"}, headers={"User-Agent": "FrameScope/1.0 (potun-auto; personal use)"}, timeout=(5, 60), stream=True)
    try:
        r.raise_for_status()
        buf = io.BytesIO()
        for part in r.iter_content(65536):
            buf.write(part)
            if buf.tell() > MAX_ZIP: raise ValueError("公式ファイルが大きすぎます")
        return buf.getvalue(), r.headers.get("Content-Disposition", "") + " " + r.url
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

    def forget(self, kind):
        """その種類の控えを捨てる。次に開いた人が新しいものを作る"""
        with self.lock:
            for k in [k for k in self.v if k[0] == kind]: self.v.pop(k)

    def renew(self, key, stale, make):
        """新しいデータが入ったとき、最近見られている画面だけその場で作り直す。更新を押した人に、1つ前のものを返さないため"""
        with self.lock: hit = self.v.get(key)
        if not hit or self.clock() - hit[0] >= stale: return      # しばらく見られていなければ、次に開いたときに作る
        try:
            x = make()
            with self.lock: self.v[key] = (self.clock(), x)
        except Exception: pass

    def _quiet(self, *a):
        try: self._run(*a)
        except Exception: pass                                      # 次に開いたときにまた試す


class Frame:
    def __init__(self, con, fetch=download, clock=lambda: datetime.now(JST), model=lambda: None, start="", jra=None):
        self.jra = jra; self.con, self.fetch, self.clock, self.model, self.ready, self.cache, self.start = con, fetch, clock, model, False, Cache(), start      # start より前の日は画面に出さない（記録は残す）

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
        if self.fill(st, now): self.cache.v.clear()
        fixed = self.fix(rs, now)
        if fixed: self._renew(today)
        posts = [datetime.fromisoformat(f"{today}T{r['post']}:00+09:00") for r in rs if r.get("post")]
        kind = "odds" if odds_due(now, posts, when("odds_try")) else "race" if races_due(now, today, when("race_try"), any(not r.get("pay") for r in rs), bool(st.get("race_error")) or not st.get("race_ok","").startswith(today), weigh_due(now, rs)) else None
        month = None
        if not kind:
            last = max((t for t in (when("odds_try"), when("race_try"), when("month_at")) if t), default=None)
            seen, gap = when("seen_at"), (now - last).total_seconds() if last else 1e9
            watched = seen is not None and (now - seen).total_seconds() < 180          # 誰かが見ている間は、近走の取り込みを10分に1回までにする
            month = month_due(now, posts, st) if gap >= (600 if watched else MIN_GAP) else None
            if not month and self.jra and frame_jra.due(now, posts, st): return self.central(now, st)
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
        self._renew(today)
        return kind + (":ERR " + err if err else ":OK")

    def _renew(self, today):
        for d in (None, today): self.cache.renew(("day", d or ""), 150, lambda d=d: self.day(d))

    def month(self, k, now):
        c = self.con()
        try:
            self._set(c, "month_try_" + k, now.date().isoformat()); self._set(c, "month_at", now.isoformat()); c.commit()
        finally:
            c.close()
        try:
            z = read_zip(*self.fetch("month:" + k)); c = self.con()
            try:
                n = self._runs(c, *z["races"].values()); self._gone(c, z["away"]); self._set(c, "month_ok_" + k, now.isoformat()); self._set(c, "month_t_" + k, now.isoformat()); c.commit()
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
            c.execute("INSERT INTO frame_runs(horse,race_id,date,payload) VALUES " + ",".join(["(%s,%s,%s,%s)"] * len(q)) + " ON CONFLICT(horse,race_id) DO UPDATE SET payload=EXCLUDED.payload WHERE frame_runs.payload NOT LIKE %s", [v for x in q for v in x] + ['%"t": %'])      # 前からある行には、足りなかったタイムなどを足すだけ
        return len(rows)

    @staticmethod
    def _gone(c, away):
        rows = [(k, d, v) for k, (d, v) in away.items()]
        for i in range(0, len(rows), 200):
            q = rows[i:i + 200]
            c.execute("INSERT INTO frame_away(horse,date,venue) VALUES " + ",".join(["(%s,%s,%s)"] * len(q)) + " ON CONFLICT(horse) DO UPDATE SET date=EXCLUDED.date,venue=EXCLUDED.venue WHERE frame_away.date<EXCLUDED.date", [v for x in q for v in x])

    def _aways(self):
        """南関の外で走った馬の控え（{馬名の印: 最後に走った月}）。公開前の分を1つのファイルにまとめてある"""
        if getattr(self, "_away", None) is None:
            try:
                with gzip.open(AWAY_FILE, "rt", encoding="utf-8") as f: self._away = {k: m for m, v in json.load(f).items() for k in v.split()}
            except (OSError, ValueError): self._away = {}
        return self._away

    def view_moves(self, date):
        """その日の {レース: {馬番: 転入・中央所属}}。取れなくても、画面と結論の固定は止めない"""
        def make():
            c = self.con()
            try: return self.moves(c, [json.loads(x["payload"]) for x in c.execute("SELECT payload FROM frame_races WHERE date=%s", (date,)).fetchall()])
            finally: c.close()
        try: return self.cache.get(("mv", date), 300, 3600, make)
        except Exception: return {}

    def central(self, now, st):
        """中央での近走（能力値の画面だけに使う）。失敗しても、ほかの取り込みには響かない"""
        c = self.con(); tag, n, err = st.get("jra_tag", ""), 0, ""
        try:
            self._set(c, "jra_try", now.isoformat()); c.commit(); key = frame_jra.private(c, st, self._set)
            try:
                blob, new = self.jra(tag)
                if blob:
                    part = []
                    def put():
                        c.execute("INSERT INTO frame_jra(horse,born,payload) VALUES " + ",".join(["(%s,%s,%s)"] * len(part)) + " ON CONFLICT(horse,born) DO UPDATE SET payload=EXCLUDED.payload", [v for x in part for v in x])
                    for x in frame_jra.rows(frame_jra.unseal(blob, key)):
                        part.append(x); n += 1
                        if len(part) == 200: put(); part.clear()
                    if part: put()
                    self._set(c, "jra_tag", new); self._set(c, "jra_ok", now.isoformat())
            except Exception as e:
                c.close(); c = self.con(); err = f"{type(e).__name__}: {str(e)[:200]}"
            self._set(c, "jra_error", err); c.commit()
        finally: c.close()
        if n: self.cache.forget("form")
        return f"jra:{'ERR ' + err if err else n}"

    def jra_status(self):
        """相手側の鍵（公開してよいほう）と、入っている頭数"""
        if not self.ready: self.init()
        c = self.con()
        try: st = self._state(c); key = frame_jra.private(c, st, self._set); n = c.execute("SELECT COUNT(*) AS n FROM frame_jra").fetchone()["n"]
        finally: c.close()
        return {"ok": True, "pub": frame_jra.x25519(key).hex(), "horses": n, "loaded": st.get("jra_ok"), "tried": st.get("jra_try"), "error": st.get("jra_error", "")}

    def view_fs(self, date):
        """その日の {レース: {馬番: 近走の分}}。画面と結論の固定が同じ数字を使う。取れなくても、どちらも止めない（近走の分は0になる）"""
        old = date < self.clock().date().isoformat()
        try: return self.cache.get(("fs", date), 3600 if old else 120, 86400 if old else 300, lambda: self.forms(date))
        except Exception: return {}

    def forms(self, date):
        m = self.model() or {}; w = (m.get("axis") or {}).get("form")
        if not w: return {}
        c = self.con()
        try:
            rs = [json.loads(x["payload"]) for x in c.execute("SELECT payload FROM frame_races WHERE date=%s", (date,)).fetchall()]; rs = [r for r in rs if sum(not e.get("out") for e in (r.get("entries") or {}).values()) >= frame_call.MIN_FIELD]
            names = sorted({e["name"] for r in rs for e in r["entries"].values() if e.get("name")}); first = (datetime.fromisoformat(date) - timedelta(days=frame_form.OLD)).date().isoformat(); runs = {}
            for i in range(0, len(names), 200):
                q = names[i:i + 200]
                for x in c.execute(f"SELECT horse,payload FROM frame_runs WHERE horse IN ({','.join(['%s'] * len(q))}) AND date>=%s AND date<%s", (*q, first, date)).fetchall(): runs.setdefault(x["horse"], []).append(json.loads(x["payload"]))
        finally: c.close()
        return {r["id"]: {str(k): v for k, v in frame_form.scores(r, runs, m.get("jockeys") or {}, w).items()} for r in rs}

    def moves(self, c, rs):
        """レースごとに {馬番: moved の結果}"""
        names = sorted({e["name"] for r in rs for e in (r.get("entries") or {}).values() if e.get("name")}); runs, away, old = {}, {}, self._aways()
        for i in range(0, len(names), 200):
            q = names[i:i + 200]; marks = ",".join(["%s"] * len(q))
            for x in c.execute(f"SELECT horse,race_id,date FROM frame_runs WHERE horse IN ({marks})", q).fetchall(): runs.setdefault(x["horse"], []).append((x["date"], x["race_id"].split("-")[1]))
            for x in c.execute(f"SELECT horse,date FROM frame_away WHERE horse IN ({marks})", q).fetchall(): away[x["horse"]] = x["date"]
        out = {}
        for r in rs:
            first = (datetime.fromisoformat(r["date"]) - timedelta(days=AWAY_DAYS)).date().isoformat(); m = out[r["id"]] = {}
            for no, e in (r.get("entries") or {}).items():
                last = away.get(e.get("name"), ""); far = first <= last < r["date"] or first[:7] <= old.get(away_key(e.get("name") or ""), "") <= r["date"][:7]
                x = moved(e, r["venue"], [v for d, v in runs.get(e.get("name"), []) if first <= d < r["date"]], far)
                if x: m[no] = x
        return out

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
                first = next((s for s in snaps if left(s) > left(ok[0])), None)
                for no, x in self.view_moves(r["date"]).get(r["id"], {}).items():
                    if no in r["entries"]: r["entries"][no]["mv"] = x
                for no, x in self.view_fs(r["date"]).get(r["id"], {}).items():
                    if no in r["entries"]: r["entries"][no]["fs"] = x
                q = frame_call.chances(r, ok[0]["odds"], self.model())
                j = frame_call.judge(r, ok[0]["odds"], first and first["odds"]["win"], self.model(), {x["no"]: x["p"] for x in q} if q else None)
                if not j: j = {"level": "skip", "rule": frame_call.RULE, "none": True}
                j["axis"] = frame_call.axis(r, ok[0]["odds"], self.model(), q)
                c.execute("INSERT INTO frame_calls(race_id,date,at,fixed_at,payload) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(race_id) DO NOTHING", (r["id"], r["date"], ok[0]["at"], now.isoformat(), json.dumps(j, ensure_ascii=False))); done.append(r["id"])
            c.commit()
        finally:
            c.close()
        return done

    def fill(self, st, now):
        """止まっていた間の結果と確定オッズを、公式ファイルから取っておいた控え（frame_fill/）で1回だけ埋める。
        発走前に取った記録・固定した結論・入っている結果には触らない。確定オッズを入れたレースには added の印を付け、結論は作らないので、成績には数えられない。
        track は、ほかのサイトに残っていた発走前のオッズの動き。自分で取った記録（frame_odds）とは混ぜず、推移の表示だけに使う。
        snaps は、アプリが止まっている間に、同じ取り方で外に残しておいた発走前のオッズ（公式の当日ファイル）。本物の記録なので frame_odds に足す。
        ただし結論は発走前に固定できていないので、own の印を付け、成績には数えない。"""
        todo = [n for n in sorted(os.listdir(FILL_DIR)) if n.endswith(".json.gz") and not st.get("fill_" + n)] if os.path.isdir(FILL_DIR) else []
        for name in todo:
            with gzip.open(os.path.join(FILL_DIR, name), "rt", encoding="utf-8") as f: z = json.load(f)
            c, done = self.con(), []
            try:
                for rid, x in z["races"].items():
                    old = c.execute("SELECT payload,latest FROM frame_races WHERE race_id=%s FOR UPDATE", (rid,)).fetchone(); p, odds, track, latest = json.loads(old["payload"]) if old else {}, x.pop("odds", None), x.pop("track", None), old["latest"] if old else None; snaps = x.pop("snaps", None) or []
                    if "pay" not in p and x.get("pay"):
                        p.update({k: v for k, v in x.items() if v not in (None, "", {}, [])}); self._runs(c, p); done.append(rid)
                    if odds and not c.execute("SELECT 1 AS n FROM frame_odds WHERE race_id=%s", (rid,)).fetchone() and not c.execute("SELECT 1 AS n FROM frame_calls WHERE race_id=%s", (rid,)).fetchone():
                        p["added"] = {"at": z["stamp"], **({"track": track} if track else {})}; latest = json.dumps({"at": z["stamp"], "odds": odds}, ensure_ascii=False); done.append(rid)
                    if snaps:
                        for at, o in snaps: c.execute("INSERT INTO frame_odds(race_id,at,payload) VALUES(%s,%s,%s) ON CONFLICT(race_id,at) DO NOTHING", (rid, at, json.dumps(o, ensure_ascii=False)))
                        if not c.execute("SELECT 1 AS n FROM frame_calls WHERE race_id=%s", (rid,)).fetchone(): p["added"] = {"at": z["stamp"], "own": 1}
                        at, o = snaps[-1]
                        if not latest or datetime.fromisoformat(json.loads(latest)["at"]) < datetime.fromisoformat(at): latest = json.dumps({"at": at, "odds": o}, ensure_ascii=False)
                        done.append(rid)
                    if rid in done:
                        c.execute("INSERT INTO frame_races(race_id,date,payload,latest,updated_at) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(race_id) DO UPDATE SET payload=EXCLUDED.payload,latest=EXCLUDED.latest,updated_at=EXCLUDED.updated_at", (rid, x["date"], json.dumps(p, ensure_ascii=False), latest, now.isoformat()))
                self._set(c, "fill_" + name, f"{now.isoformat()} {len(set(done))}"); c.commit()
            finally:
                c.close()
        return todo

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
            away = {}
            if names:      # 中央での近走（その日より前の400日以内）。同じ名前の別の馬と取り違えないよう、生まれた年も合わせる
                born, first = {e["name"]: int(r["date"][:4]) - e["age"] for e in r["entries"].values() if e.get("name") and e.get("age")}, (datetime.fromisoformat(r["date"]) - timedelta(days=frame_form.OLD)).date().isoformat()
                for y in c.execute(f"SELECT horse,born,payload FROM frame_jra WHERE horse IN ({','.join(['%s'] * len(names))})", names).fetchall():
                    v = [x for x in json.loads(y["payload"]) if first <= x["d"] < r["date"]][:5] if born.get(y["horse"]) == y["born"] else []
                    if v: away[y["horse"]] = v
            st = self._state(c)
            return {"ok": True, "away": away, "runs": out, "months": sum(k.startswith("month_ok_") for k in st), "timed": sum(k.startswith("month_t_") for k in st)}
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
            es = r.get("entries") or {}; a = j.get("axis")
            if sum(not re.search("取消|除外", e.get("out") or "") for e in es.values()) < frame_call.MIN_FIELD: continue       # 固定のあとの取消で11頭を割ったレースは、画面と同じく数えない
            ae = es.get(str(a["no"])) or {} if a else {}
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
                if "bw_at" not in p and not x.get("pay") and any(e.get("bw") for e in (x.get("entries") or {}).values()): p["bw_at"] = now.isoformat()      # 馬体重が初めて入った時刻
                p.update({k: v for k, v in x.items() if v not in (None, "", {}, [])})
                if fresh and x.get("pay"): self._runs(c, p)          # 結果が出たら、次からの近走に足す
                latest = json.dumps({"at": at, "odds": odds}, ensure_ascii=False) if odds and odds["win"] else old["latest"] if old else None
                c.execute("INSERT INTO frame_races(race_id,date,payload,latest,updated_at) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(race_id) DO UPDATE SET payload=EXCLUDED.payload,latest=EXCLUDED.latest,updated_at=EXCLUDED.updated_at",
                          (rid, x["date"], json.dumps(p, ensure_ascii=False), latest, now.isoformat()))
                if odds and odds["win"] and p.get("post"):       # 時系列に残すのは発走20分前から直後まで
                    m = (datetime.fromisoformat(f"{x['date']}T{p['post']}:00+09:00") - datetime.fromisoformat(at)).total_seconds() / 60
                    if -3 <= m <= 20:
                        c.execute("INSERT INTO frame_odds(race_id,at,payload) VALUES(%s,%s,%s) ON CONFLICT(race_id,at) DO NOTHING", (rid, at, json.dumps(odds, ensure_ascii=False)))
            self._gone(c, z["away"])
            c.commit()
        finally:
            c.close()

    # ---- 画面へ渡す（手元の控えから。開催日は20秒、過ぎた日は10分で作り直す）
    def view_day(self, date=None):
        now = self.clock(); old = bool(date) and date < now.date().isoformat()
        d = self.cache.get(("day", date or ""), 600 if old else 20, 86400 if old else 150, lambda: self._seen(self.day(date)))
        return {**d, "now": now.isoformat()}

    def view_form(self, rid): return self.cache.get(("form", rid), 600, 86400, lambda: self.form(rid))
    def view_score(self): return self.cache.get(("score",), 120, 600, self.score)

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
            dates = [x["date"] for x in c.execute("SELECT DISTINCT date FROM frame_races WHERE date>=%s ORDER BY date DESC LIMIT 60", (self.start,)).fetchall()]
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
        races, mv, fs = {}, self.view_moves(date) if rows else {}, self.view_fs(date) if rows else {}
        for x in rows:
            s, last = snaps.get(x["race_id"], []), json.loads(x["latest"]) if x["latest"] else None
            if last and all(y["at"] != last["at"] for y in s): s = sorted(s + [last], key=lambda y: datetime.fromisoformat(y["at"]))
            races[x["race_id"]] = {**json.loads(x["payload"]), "snaps": s, "call": calls.get(x["race_id"])}
            for no, m in mv.get(x["race_id"], {}).items():
                if no in (races[x["race_id"]].get("entries") or {}): races[x["race_id"]]["entries"][no]["mv"] = m
            for no, v in fs.get(x["race_id"], {}).items():
                if no in (races[x["race_id"]].get("entries") or {}): races[x["race_id"]]["entries"][no]["fs"] = v
        err = st.get("odds_error") or st.get("race_error") or ""
        return {"ok": True, "date": date, "dates": dates, "races": races, "recorded": recorded, "error": err, "odds_ok": st.get("odds_ok"), "race_ok": st.get("race_ok"), "now": self.clock().isoformat()}


REPORT_URL = "https://raw.githubusercontent.com/motnaomsn06s-hub/potun-auto/frame-report-4/report.json"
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
