"""FRAME SCOPE のデータ係の試験。通信もPostgreSQLも使わない（SQLiteで代用）。"""
import gzip
import io
import json
import os
import re
import threading
import time
import shutil
import sqlite3
import subprocess
import unittest
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

import frame_feed as F

RACELIST = ["競馬場", "競走年月日", "レース番号", "発走時刻", "競走種類名称", "レース名", "距離", "天候", "馬場", "頭数", "コーナー通過順1", "コーナー通過順2"]
HORSE = ["競馬場", "競走年月日", "レース番号", "枠番", "帽色", "馬番", "馬名", "騎手名", "着順", "人気", "性", "齢", "負担重量", "調教師所属", "調教師", "馬体重", "馬体重増減", "タイム", "着差", "上がり3F", "全成績", "当競馬場成績", "うち当距離成績"]
PAY = ["競馬場", "競走年月日", "レース番号", "レース名", "単勝組番", "単勝払戻金（円）", "単勝人気", "複勝組番1", "複勝払戻金1（円）", "複勝人気1", "複勝組番2", "複勝払戻金2（円）", "複勝人気2",
       "複勝組番3", "複勝払戻金3（円）", "複勝人気3", "枠複組番1", "枠複組番2", "枠複払戻金（円）", "枠複人気"]
ODDS = ["競馬場", "競走年月日", "レース番号", "賭式", "番号1", "番号2", "番号3", "オッズ", "オッズ（最大）", "人気"]
WAKU = [1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8]                      # 12頭立て
WIN = [2.2, 3.3, 9.9, 14.8, 6.0, 40.1, 12.0, 55.0, 7.1, 88.2, 21.0, 130.4]


def csv_text(head, rows): return "\ufeff" + "\r\n".join(",".join(map(str, r)) for r in [head] + rows) + "\r\n"


def zipped(files, enc="utf-8"):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for n, t in files.items(): z.writestr(n, t.encode(enc, "ignore"))
    return b.getvalue()


def race_zip(day="20261221", post="2010", done=False):
    rows = [["大井", day, 11, post, "特別", '"聖夜特別, 記念"', 1600, "晴", "良", 12] + (["2,1,(3,4),5,6,7,8,9,10,11,12".replace(",", "・"), "2・1・9"] if done else ["", ""]), ["門別", day, 1, "1500", "普通", "対象外", 1200, "晴", "良", 8, "", ""]]
    fin = {2: 1, 1: 2, 9: 3}
    horses = [["大井", day, 11, WAKU[i], "白", i + 1, f"テスト{i + 1}", "◇見習太郎" if i == 0 else "騎手" + str(i), (fin.get(i + 1, i + 5) if done else ""), "", "牝", 4, "54.0", "大井", "調教師" + str(i), 470 + i, "+2", "1:28.0" if done else "", "", 38.1 if done else "", "3-2-1-10", "1-0-0-4", ""] for i in range(12)]
    horses += [["門別", day, 1, 1, "白", i + 1, n, "騎手", "", "", "牡", 2, "55.0", s, "調教師", 470, "", "", "", "", "1-0-0-0", "1-0-0-0", ""] for i, (n, s) in enumerate([("ヨソノウマ", "北海道"), ("チュウオウノウマ", "JRA")])]
    pay = [["大井", day, 11, "聖夜", 2, 330, 2, 2, 140, 2, 1, 110, 1, 9, 210, 4, 1, 2, '"1,120"', 1]] if done else []
    return zipped({f"{day}_racelist.csv": csv_text(RACELIST, rows), f"{day}_horselist.csv": csv_text(HORSE, horses), f"{day}_payback.csv": csv_text(PAY, pay)})


def odds_zip(day="20261221", scale=1.0, enc="utf-8", waku=True):
    o = [["大井", day, 11, "単勝", i + 1, "", "", round(w * scale, 1), "", ""] for i, w in enumerate(WIN)]
    o += [["大井", day, 11, "複勝", i + 1, "", "", round(max(1, w / 3), 1), round(max(1.1, w / 2), 1), ""] for i, w in enumerate(WIN)]
    if waku:
        for a in range(1, 9):
            for b in range(a, 9):
                if a < b or WAKU.count(a) > 1: o.append(["大井", day, 11, "枠複", b, a, "", 5.0 + 7 * a * b, "", ""])
    o += [["大井", day, 11, "枠単", 1, 2, "", 9.9, "", ""], ["大井", day, 11, "馬複", 2, 1, "", 4.4, "", ""], ["大井", day, 11, "ワイド", 1, 2, "", 2.0, 2.4, ""], ["大井", day, 11, "３連単", 1, 2, 3, "1,234.5", "", ""], ["門別", day, 1, "単勝", 1, "", "", 1.5, "", ""]]
    return zipped({f"{day}_odds.csv": csv_text(ODDS, o)}, enc)


class Lite:
    """psycopg の代わり（%s → ?、FOR UPDATE なし）"""
    def __init__(self, path): self.c = sqlite3.connect(path, uri=True); self.c.row_factory = sqlite3.Row
    def execute(self, q, p=()): return self.c.execute(q.replace("%s", "?").replace(" FOR UPDATE", ""), p)
    def commit(self): self.c.commit()
    def close(self): self.c.close()


T = lambda h, m, s=0: datetime(2026, 12, 21, h, m, s, tzinfo=F.JST)


class Parser(unittest.TestCase):
    def test_race_file(self):
        z = F.read_zip(race_zip(done=True), "20261221_1798000000_race.zip")
        self.assertEqual(list(z["races"]), ["20261221-大井-11"])                         # 南関以外は残さない
        r = z["races"]["20261221-大井-11"]
        self.assertEqual((r["post"], r["dist"], r["name"]), ("20:10", 1600, "聖夜特別, 記念"))
        e = r["entries"]["1"]; self.assertEqual((e["no"], e["waku"], e["name"], e["jockey"], e["place"], e["trainer"], e["bw"], e["time"], e["last3f"]), (1, 1, "テスト1", "見習太郎", 2, "大井・調教師0", 470, "1:28.0", 38.1)); self.assertEqual((e["rec"], len(r["corners"]), r["corner"]), ([[3, 2, 1, 10], [1, 0, 0, 4], None], 2, "2・1・9"))
        self.assertEqual(r["pays"], {"単勝": [["2", 330, 2]], "複勝": [["2", 140, 2], ["1", 110, 1], ["9", 210, 4]], "枠連": [["1-2", 1120, 1]]})
        self.assertEqual(r["pay"], {"2": 140, "1": 110, "9": 210})
        self.assertEqual(r["wakuPay"], {"pair": "1-2", "yen": 1120, "pop": 1})

    def test_odds_file(self):
        z = F.read_zip(odds_zip(), "20261221_1798000000_odds.zip"); o = z["races"]["20261221-大井-11"]["odds"]
        self.assertEqual(z["bets"], {"win", "place", "waku", "um", "wide"}); self.assertEqual((o["um"], o["wide"]), ({"1-2": 4.4}, {"1-2": 2.0}))
        self.assertEqual(o["win"]["2"], 3.3); self.assertEqual(o["place"]["3"], [3.3, 5.0])
        self.assertEqual(o["waku"]["2-3"], 47.0); self.assertIn("5-5", o["waku"]); self.assertNotIn("1-1", o["waku"])
        self.assertEqual(z["stamp"], datetime.fromtimestamp(1798000000, F.JST).isoformat())
        self.assertEqual(F.read_zip(odds_zip(enc="cp932"))["races"]["20261221-大井-11"]["odds"], o)

    def test_changed_columns_are_reported(self):
        with self.assertRaisesRegex(ValueError, "列が変わっています：オッズ"):
            F.read_zip(zipped({"x_odds.csv": csv_text([x for x in ODDS if x != "オッズ"], [])}))
        with self.assertRaises(ValueError): F.read_zip(zipped({"readme.txt": "x"}))

    def test_bet_names(self):
        for s, k in {"枠複": "waku", "枠連複": "waku", "枠番連勝複式": "waku", "枠連": "waku", "枠単": None, "枠連単": None, "馬複": "um", "馬連複": "um", "馬単": None, "ワイド": "wide", "単勝": "win", "複勝式": "place", "３連複": None}.items():
            self.assertEqual(F.bet_of(s), k, s)

    @unittest.skipUnless(shutil.which("node"), "node なし")
    def test_browser_parser_gives_the_same_result(self):
        for name, data in {"race.zip": race_zip(done=True), "odds.zip": odds_zip(), "sjis.zip": odds_zip(enc="cp932")}.items():
            js = "import {readZip} from './frame/nar.mjs';const c=[];for await(const x of process.stdin)c.push(x);console.log(JSON.stringify((await readZip(Buffer.concat(c),'')).races))"
            out = subprocess.run(["node", "--input-type=module", "-e", js], input=data, capture_output=True, cwd=Path(__file__).parent, check=True).stdout
            self.assertEqual(json.loads(out), json.loads(json.dumps(F.read_zip(data)["races"])), name)


class Schedule(unittest.TestCase):
    def test_never_faster_than_the_official_limit(self):
        posts, now, last, got = [T(18, 0) + timedelta(minutes=30 * i) for i in range(6)], T(17, 30), None, []
        while now < T(21, 0):
            if F.odds_due(now, posts, last): got.append(now); last = now
            now += timedelta(seconds=15)
        self.assertGreaterEqual(min((b - a).total_seconds() for a, b in zip(got, got[1:])), 120)
        for p in posts:
            m = [(p - g).total_seconds() / 60 for g in got if g <= p]
            self.assertTrue(any(2 <= x <= 4.5 for x in m), p); self.assertTrue(any(13 <= x <= 15.5 for x in m), p)
        self.assertLessEqual(len(got), 6 * 5)

    def test_quiet_days(self):
        self.assertTrue(F.races_due(T(8, 0), None, T(8, 0) - timedelta(days=1), False))
        self.assertFalse(F.races_due(T(9, 0), None, T(8, 0), False)); self.assertTrue(F.races_due(T(3, 0), None, None, False)); self.assertFalse(F.races_due(T(0, 5), None, None, False))
        self.assertFalse(F.races_due(T(3, 0), None, T(1, 0), True))
        self.assertTrue(F.races_due(T(9, 0), None, T(8, 0), True))
        self.assertFalse(F.races_due(T(8, 9), None, T(8, 0), False, True)); self.assertTrue(F.races_due(T(8, 10), None, T(8, 0), False, True))   # 失敗したら10分後

    def test_weigh_due(self):
        r = lambda post, bw, out=None: {"date": T(9, 0).date().isoformat(), "post": post, "entries": {"1": {"no": 1, "bw": bw, "out": None}, "2": {"no": 2, "bw": 480 if out else bw, "out": out}}}
        self.assertTrue(F.weigh_due(T(11, 0), [r("11:40", None)])); self.assertTrue(F.weigh_due(T(11, 0), [r("11:40", None, "取消")]))
        self.assertFalse(F.weigh_due(T(11, 0), [r("11:40", 471)])); self.assertFalse(F.weigh_due(T(11, 0), [r("11:05", None), r("13:00", None)])); self.assertFalse(F.weigh_due(T(11, 0), [{"date": "2026-12-30", "post": "11:40"}]))
        self.assertTrue(F.races_due(T(11, 0), None, T(10, 50), True, False, True)); self.assertFalse(F.races_due(T(11, 0), None, T(10, 51), True, False, True)); self.assertFalse(F.races_due(T(11, 0), None, T(10, 45), True))


T0 = F.datetime(2027, 1, 1, 9, 30, tzinfo=F.JST)
REAL_FILL, F.FILL_DIR = F.FILL_DIR, "なし"        # 止まっていた日の控えは、それ専用の試験だけで使う


class Store(unittest.TestCase):
    def setUp(self):
        self.db = f"file:frame{id(self)}?mode=memory&cache=shared"; self.keep = Lite(self.db); self.now = T(19, 0); self.calls = []; self.files = {}
        def fetch(kind):
            self.calls.append((kind, self.now)); v = self.files[kind]
            if isinstance(v, Exception): raise v
            return v, ""
        self.f = F.Frame(lambda: Lite(self.db), fetch, lambda: self.now)

    def tearDown(self): self.keep.close()

    def run_until(self, end):
        while self.now < end: self.f.step(); self.now += timedelta(seconds=15)

    def test_whole_race(self):
        self.files = {"race": race_zip(), "odds": odds_zip()}
        self.run_until(T(20, 4)); self.files["odds"] = odds_zip(scale=0.8); self.run_until(T(20, 12)); self.files["race"] = race_zip(done=True); self.run_until(T(21, 0))
        d = self.f.day(); r = d["races"]["20261221-大井-11"]
        self.assertEqual((d["date"], d["dates"], d["error"], d["recorded"]), ("2026-12-21", ["2026-12-21"], "", 1))
        self.assertGreaterEqual(len(r["snaps"]), 4); self.assertEqual(r["pay"]["9"], 210); self.assertEqual(r["entries"]["2"]["place"], 1)
        self.assertEqual(r["snaps"][0]["odds"]["win"]["1"], 2.2); self.assertEqual(r["snaps"][-1]["odds"]["win"]["1"], 1.8)
        last = [datetime.fromisoformat(s["at"]) for s in r["snaps"] if datetime.fromisoformat(s["at"]) <= T(20, 8)][-1]
        self.assertGreaterEqual(last, T(20, 5, 30))

    def test_failures_keep_the_interval_and_are_shown(self):
        self.files = {"race": race_zip(), "odds": ConnectionError("つながりません")}
        self.run_until(T(20, 8, 15)); o = [t for k, t in self.calls if k == "odds"]
        self.assertGreaterEqual(min((b - a).total_seconds() for a, b in zip(o, o[1:])), 120)
        self.assertIn("つながりません", self.f.day()["error"])
        self.f = F.Frame(self.f.con, self.f.fetch, self.f.clock); n = len(self.calls); self.f.step(); self.assertEqual(len(self.calls), n)   # 再起動しても間隔を守る

    def test_new_day_is_picked_up_even_if_the_first_try_fails(self):
        self.files = {"race": ConnectionError("つながりません")}; self.now = T(8, 0); self.run_until(T(8, 1)); self.assertIsNone(self.f.day()["date"])
        self.files = {"race": race_zip()}; self.run_until(T(8, 9)); self.assertIsNone(self.f.day()["date"])
        self.run_until(T(8, 12)); d = self.f.day(); self.assertEqual((d["date"], d["error"]), ("2026-12-21", ""))
        self.assertEqual(len([1 for k, _ in self.calls if k == "race"]), 2)

    def test_missing_bracket_odds_are_reported(self):
        self.files = {"race": race_zip(), "odds": odds_zip(waku=False)}; self.run_until(T(20, 0)); self.assertIn("枠連が入っていません", self.f.day()["error"])

    def test_months_come_in_bulk_and_step_aside_while_someone_is_watching(self):
        self.files = {"race": race_zip(), "odds": odds_zip()} | {f"month:{y}-{m:02d}": race_zip(day=f"{y}{m:02d}05", done=True) for y in (2025, 2026) for m in range(1, 13)}
        self.now = T(22, 0); self.run_until(T(22, 20)); got = [t for k, t in self.calls if k.startswith("month:")]
        self.assertGreaterEqual(len(got), 7); self.assertGreaterEqual(min((b - a).total_seconds() for a, b in zip(got, got[1:])), 120)
        n = self.keep.execute("SELECT COUNT(*) AS n FROM frame_runs").fetchone()["n"]; self.assertGreater(n, 7 * 4); self.assertTrue(self.f.view_form("20261221-大井-11")["runs"])
        self.calls.clear(); end = T(22, 45)
        while self.now < end: self.f._save_seen(self.now); self.f.step(); self.now += timedelta(seconds=15)
        self.assertLessEqual(len([1 for k, t in self.calls if k.startswith("month:")]), 3)

    def test_old_months_are_read_once_more_to_add_the_times(self):
        self.files = {"race": race_zip(), "odds": odds_zip()} | {f"month:{y}-{m:02d}": race_zip(day=f"{y}{m:02d}05", done=True) for y in (2025, 2026) for m in range(1, 13)}
        months = lambda: [k for k, _ in self.calls if k.startswith("month:")]
        self.now = T(22, 0); self.run_until(T(22, 59)); c = self.keep; self.assertEqual(len(months()), 13); self.assertEqual(len(set(months())), 13)
        rows = c.execute("SELECT horse,race_id,payload FROM frame_runs").fetchall(); self.assertTrue(all("t" in json.loads(x["payload"]) for x in rows))
        for x in rows:                                             # タイムを残していなかったころの記録に戻す
            y = {k: v for k, v in json.loads(x["payload"]).items() if k not in "thon"}; c.execute("UPDATE frame_runs SET payload=? WHERE horse=? AND race_id=?", (json.dumps(y), x["horse"], x["race_id"]))
        c.execute("DELETE FROM frame_state WHERE substr(k,1,8)='month_t_'"); c.commit(); self.f.cache.v.clear(); self.calls.clear(); self.run_until(T(23, 59)); self.assertEqual(months(), [])       # 同じ日には、同じ月を2度取らない
        self.now = T(22, 0) + timedelta(days=1); self.run_until(T(23, 30) + timedelta(days=1)); self.assertEqual((len(months()), len(set(months()))), (13, 13))
        now = c.execute("SELECT horse,race_id,payload FROM frame_runs").fetchall(); self.assertEqual(sorted(map(tuple, now)), sorted(map(tuple, rows))); self.assertEqual(self.f.form("20261221-大井-11")["timed"], 13)
        self.calls.clear(); self.run_until(T(23, 50) + timedelta(days=1)); self.assertEqual(months(), [])

    def test_a_press_right_after_new_odds_gets_the_new_odds(self):
        self.files = {"race": race_zip(), "odds": odds_zip()}; last = lambda: self.f.view_day()["odds_ok"]
        tick = [0.0]; self.f.cache.clock = lambda: tick[0]; seen = []
        self.f._seen = lambda d: d; self.f.cache._quiet = lambda key, make, job: (self.f.cache.busy.pop(key), job.set())      # 裏の作り直しに頼らなくても新しいこと
        while self.now < T(20, 8):
            before = len([1 for k, _ in self.calls if k == "odds"]); self.f.step()
            if len([1 for k, _ in self.calls if k == "odds"]) > before: seen.append(last()); self.assertEqual(datetime.fromisoformat(seen[-1]), self.now)
            else: last()
            self.now += timedelta(seconds=15); tick[0] += 15
        self.assertGreaterEqual(len(seen), 4)
        n = len(self.calls); self.assertIsNone(self.f.cache.renew(("day", "2026-01-01"), 150, lambda: self.fail("見られていない日は作り直さない"))); self.assertEqual(len(self.calls), n)

    def test_screens_do_not_wait_for_the_database(self):
        t = [0.0]; k = F.Cache(lambda: t[0]); made = []; gate = threading.Event()
        def make(): made.append(1); return len(made)
        self.assertEqual([k.get("a", 20, 150, make) for _ in range(3)], [1, 1, 1])
        def slow(): gate.wait(5); return make()
        t[0] = 60; self.assertEqual([k.get("a", 20, 150, slow) for _ in range(5)], [1] * 5); gate.set()      # 古い控えをすぐ返し、裏で1回だけ作り直す
        end = time.time() + 5
        while k.busy and time.time() < end: time.sleep(.01)
        self.assertEqual((k.get("a", 20, 150, make), len(made)), (2, 2))
        t[0] = 999; out = []; ts = [threading.Thread(target=lambda: out.append(k.get("a", 20, 150, make))) for _ in range(6)]
        for x in ts: x.start()
        for x in ts: x.join()
        self.assertEqual((set(out), len(made)), ({3}, 3))
        def bad(): raise RuntimeError("だめ")
        with self.assertRaises(RuntimeError): k.get("b", 20, 150, bad)
        self.assertEqual(k.get("b", 20, 150, make), 4)

    def test_days_before_the_start_are_hidden_but_kept(self):
        self.f.init(); self.f.save(F.read_zip(race_zip(day="20261220", done=True)), self.now); self.f.save(F.read_zip(race_zip(done=True)), self.now); self.assertEqual(self.f.day()["dates"], ["2026-12-21", "2026-12-20"])
        f = F.Frame(self.f.con, self.f.fetch, self.f.clock, start="2026-12-21"); d = f.day("2026-12-20"); self.assertEqual((d["date"], d["dates"], list(d["races"])), ("2026-12-21", ["2026-12-21"], ["20261221-大井-11"]))
        self.assertEqual(f.day("2026-12-21")["races"], d["races"]); self.assertEqual(self.keep.execute("SELECT COUNT(*) AS n FROM frame_races").fetchone()["n"], 2); self.assertIsNone(F.Frame(self.f.con, self.f.fetch, self.f.clock, start="2027-01-01").day()["date"])

    def test_horses_from_outside_are_told_apart(self):
        e = lambda total, here=0, tr="大井・a": {"trainer": tr, "rec": [[total, 0, 0, 0], [here, 0, 0, 0], None]}
        for x, seen, away, want in [(e(8), [], False, ("中央", 0)), (e(8), [], True, ("他地区", 0)), (e(9), ["川崎"], False, ("中央", 1)), (e(0), [], False, None), (e(3), ["大井"] * 3, False, None), (e(40, 30), ["大井"], False, None),
                                    (e(74, 8), [], False, ("休み明け", 0)), (e(20), ["川崎"] * 4, False, None), (e(17, 1, "JRA・b"), ["大井"], False, ("所属", 1)), (e(0, 0, "JRA・b"), [], False, ("所属", 0))]:
            m = F.moved(x, "大井", seen, away); self.assertEqual(m and (m["w"], m["n"]), want, (x, seen, away))
        z = F.read_zip(race_zip()); self.assertEqual(z["away"], {"ヨソノウマ": ["2026-12-21", "門別"]}); self.assertEqual(list(z["races"]), ["20261221-大井-11"])      # 中央の馬が地方に遠征しただけなら、他地区の馬とはみない
        f = self.f; f.init(); f._away = {F.away_key("テスト3"): "2026-05", F.away_key("テスト4"): "2025-01"}
        for d in ("20261201", "20261110"): f.save(F.read_zip(race_zip(day=d)), self.now)
        self.assertEqual([tuple(x) for x in self.keep.execute("SELECT horse,date FROM frame_away").fetchall()], [("ヨソノウマ", "2026-12-01")])       # 新しいほうの日付だけ残す
        z = F.read_zip(race_zip()); es = z["races"]["20261221-大井-11"]["entries"]
        for k, e2 in es.items(): e2["rec"] = [[3, 2, 1, 10], [0, 0, 0, 0], None]
        es["5"]["name"] = "ヨソノウマ"; es["6"]["trainer"] = "JRA・c"; z["away"] = {}; es["7"]["rec"] = [[0, 0, 0, 0]] * 3; f.save(z, self.now)
        c = f.con(); c.execute("INSERT INTO frame_runs(horse,race_id,date,payload) VALUES(%s,%s,%s,%s)", ("テスト8", "20261125-船橋-02", "2026-11-25", "{}")); c.execute("INSERT INTO frame_runs(horse,race_id,date,payload) VALUES(%s,%s,%s,%s)", ("テスト9", "20261222-船橋-02", "2026-12-22", "{}")); c.commit(); c.close()
        got = {k: (x["mv"]["w"], x["mv"]["n"]) if x.get("mv") else None for k, x in f.day()["races"]["20261221-大井-11"]["entries"].items()}
        self.assertEqual([got[k] for k in ("1", "3", "4", "5", "6", "7", "8", "9")], [("中央", 0), ("他地区", 0), ("中央", 0), ("他地区", 0), ("所属", 0), None, ("中央", 1), ("中央", 0)])
        self.assertNotIn("mv", self.keep.execute("SELECT payload FROM frame_races WHERE race_id='20261221-大井-11'").fetchone()["payload"])      # 記録には書き込まない
        f.cache.v.clear(); f.moves = lambda *a: 1 / 0; self.assertEqual(len(f.day()["races"]["20261221-大井-11"]["entries"]), 12)                     # 見分けられなくても画面は出す

    def test_only_new_tables(self):
        names = re.findall(r"(?:TABLE IF NOT EXISTS|INTO|FROM|UPDATE|JOIN) (\w+)", Path(F.__file__).read_text(encoding="utf-8"))
        self.assertTrue(all(n.startswith("frame_") for n in names if n not in ("SET",)), set(names))
        self.assertNotRegex(Path(F.__file__).read_text(encoding="utf-8"), r"\b(DROP|DELETE|TRUNCATE)\b")


class Fill(unittest.TestCase):
    """2026-12-31 15:55 にサーバーが止まり、抜けた大井の3レースを、あとから埋める"""
    def setUp(self): self.db = f"file:fill{id(self)}?mode=memory&cache=shared"; self.keep = Lite(self.db); self.f = F.Frame(lambda: Lite(self.db), None, lambda: T0); self.f.init()
    def tearDown(self): self.keep.close()

    def test_the_three_races_are_filled_once_and_never_scored(self):
        with gzip.open(os.path.join(REAL_FILL, "20261231.json.gz"), "rt", encoding="utf-8") as f: z = json.load(f)
        R = lambda n: f"20261231-大井-{n:02d}"; c = Lite(self.db); call = {"level": "see", "rule": 4, "pick": 1, "waku": 1, "type": "x", "axis": {"no": 1, "waku": 1, "rank": 1, "p": .7, "win": 2.0}}
        for n in range(1, 13):      # 止まる前の状態：出馬表は全部、結果は1〜7R、オッズと結論は1〜8Rのうち11頭以上
            x = {k: v for k, v in z["races"][R(n)].items() if k != "odds" and (n < 8 or k not in ("pay", "pays", "winPay", "wakuPay", "corner", "corners"))}; x["mark"] = 1
            if n >= 8: x["entries"] = {k: {**e, "place": None, "time": ""} for k, e in x["entries"].items()}
            c.execute("INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)", (R(n), "2026-12-31", json.dumps(x, ensure_ascii=False), '{"at": "2026-12-31T10:57:00+09:00", "odds": {"win": {"1": 2.0}}}' if n < 9 else None, ""))
            if n in (1, 6, 7, 8): c.execute("INSERT INTO frame_odds VALUES(%s,%s,%s)", (R(n), "2026-12-31T10:57:00+09:00", '{"win": {"1": 2.0}}')); c.execute("INSERT INTO frame_calls VALUES(%s,%s,%s,%s,%s)", (R(n), "2026-12-31", "a", "b", json.dumps(call)))
        c.commit(); before = {x["race_id"]: (x["payload"], x["latest"]) for x in c.execute("SELECT * FROM frame_races").fetchall()}; calls = [dict(x) for x in c.execute("SELECT * FROM frame_calls").fetchall()]
        F.FILL_DIR = REAL_FILL
        try:
            self.assertEqual(self.f.fill({}, T0), ["20261231.json.gz"]); st = self.f._state(c); self.assertEqual(self.f.fill(st, T0), [])
        finally: F.FILL_DIR = "なし"
        d = self.f.day("2026-12-31")["races"]
        for n in range(1, 13):
            r, q = d[R(n)], z["races"][R(n)]; self.assertEqual(r["pays"], q["pays"]); self.assertEqual({k: e["place"] for k, e in r["entries"].items()}, {k: e["place"] for k, e in q["entries"].items()}); self.assertEqual("added" in r, n >= 10)
            if n >= 10: self.assertEqual([s["odds"] for s in r["snaps"]], [q["odds"]]); self.assertIsNone(r["call"]); self.assertEqual(len(q["odds"]["win"]), len(q["entries"])); self.assertEqual(sorted(q["odds"]), ["place", "um", "waku", "wide", "win"]); k = r["added"]["track"]; self.assertEqual(k, q["track"]); self.assertEqual(k["src"], "KeibaOdds"); self.assertTrue(all(set(k[b]["o"]) == set(q["odds"][b]) and k[b]["t"] == sorted(k[b]["t"]) and k[b]["t"][-1] < r["post"] and all(len(o) == len(k[b]["t"]) for o in k[b]["o"].values()) for b in ("win", "waku")))
        after = {x["race_id"]: (x["payload"], x["latest"]) for x in c.execute("SELECT * FROM frame_races").fetchall()}; self.assertTrue(all(after[R(n)] == before[R(n)] for n in range(1, 8))); self.assertEqual(after[R(8)][1], before[R(8)][1])      # 記録のあるレースには触らない
        self.assertEqual([dict(x) for x in c.execute("SELECT * FROM frame_calls").fetchall()], calls); s = self.f.score(); self.assertEqual({x["id"] for x in s["axes"]}, {R(n) for n in (1, 6, 7, 8)}); self.assertEqual(s["wait"], 0)
        self.assertEqual(c.execute("SELECT COUNT(*) AS n FROM frame_odds").fetchone()["n"], 4); self.assertGreater(c.execute("SELECT COUNT(*) AS n FROM frame_runs WHERE date='2026-12-31'").fetchone()["n"], 60); c.close()

    def test_odds_kept_outside_while_down_become_records_but_never_a_call(self):
        """2027-01-01：アプリが止まったままの川崎。発走前に外で残したオッズは本物の記録、結論は参考"""
        import tempfile
        w = lambda a, n=12: {"win": {str(i): a + i for i in range(1, n + 1)}, "place": {}, "waku": {"1-2": a + 5}}; ent = lambda p: {str(i): {"no": i, "waku": (i + 1) // 2 if i < 9 else 8, "name": f"馬{i}", "place": i if p else None} for i in range(1, 13)}
        rid = lambda n: f"20270101-川崎-{n:02d}"; base = lambda n, p=True: {"id": rid(n), "venue": "川崎", "date": "2027-01-01", "no": n, "post": f"{10 + n}:00", "entries": ent(p), **({"pay": {"1": 110}} if p else {})}
        A = lambda h, m: f"2027-01-01T{h}:{m:02d}:00+09:00"; z = {"stamp": A(20, 0), "why": "停止中", "races": {rid(1): {**base(1), "snaps": [[A(10, 45), w(2)], [A(10, 55), w(3)]]}, rid(2): {**base(2), "snaps": [[A(11, 45), w(2)]]}, rid(3): {**base(3), "snaps": [[A(12, 45), w(2)]]}}}
        c = Lite(self.db); call = json.dumps({"level": "skip", "rule": 4, "none": True}); late = json.dumps({"at": A(18, 0), "odds": w(9)})
        for n in (2, 3): c.execute("INSERT INTO frame_races VALUES(%s,%s,%s,%s,%s)", (rid(n), "2027-01-01", json.dumps(base(n)), late, ""))
        c.execute("INSERT INTO frame_odds VALUES(%s,%s,%s)", (rid(3), A(12, 45), json.dumps(w(7)))); c.execute("INSERT INTO frame_calls VALUES(%s,%s,%s,%s,%s)", (rid(3), "2027-01-01", A(12, 45), A(12, 57), call)); c.commit()
        with tempfile.TemporaryDirectory() as d:
            with gzip.open(os.path.join(d, "20270101.json.gz"), "wt", encoding="utf-8") as f: json.dump(z, f)
            F.FILL_DIR = d
            try: self.assertEqual(self.f.fill({}, T0), ["20270101.json.gz"]); self.assertEqual(self.f.fill(self.f._state(c), T0), [])
            finally: F.FILL_DIR = "なし"
        r = self.f.day("2027-01-01")["races"]
        self.assertEqual([s["at"] for s in r[rid(1)]["snaps"]], [A(10, 45), A(10, 55)]); self.assertEqual(r[rid(1)]["added"]["own"], 1); self.assertIsNone(r[rid(1)]["call"])
        self.assertEqual([s["at"] for s in r[rid(2)]["snaps"]], [A(11, 45), A(18, 0)])                 # あとで入った確定に近いオッズは残す
        self.assertNotIn("added", r[rid(3)]); self.assertEqual(r[rid(3)]["snaps"][0]["odds"], w(7)); self.assertTrue(r[rid(3)]["call"])      # アプリが自分で取れたレースはそのまま
        s = self.f.score(); self.assertEqual(s["wait"], 0); self.assertNotIn(rid(1), {x["id"] for x in s["axes"]}); c.close()


if __name__ == "__main__":
    unittest.main()
