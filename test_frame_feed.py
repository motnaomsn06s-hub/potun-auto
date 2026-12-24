"""FRAME SCOPE のデータ係の試験。通信もPostgreSQLも使わない（SQLiteで代用）。"""
import io
import json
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

    def test_a_finished_day_without_a_record_is_filled_with_confirmed_odds(self):
        rid = "20261221-大井-11"; old = F.read_zip(race_zip(done=True)); old["races"][rid].pop("pays"); self.f.init(); self.now = T(21, 20); self.f.save(old, self.now)      # 記録の版が、レースのあとに入った日
        self.files = {"race": zipped({"x_racelist.csv": csv_text(RACELIST, [])}), "final:2026-12": odds_zip(), "month:2026-12": race_zip(done=True)} | {f"month:{y}-{m:02d}": race_zip(day=f"{y}{m:02d}05", done=True) for y, m in [(2025, 12)] + [(2026, k) for k in range(1, 12)]}
        d = self.f.day("2026-12-21"); self.assertEqual((d["races"][rid]["snaps"], d["fill"]), ([], None)); day = lambda n: [k for k, t in self.calls if k[:5] in ("final", "month") and k.endswith("2026-12") and t.day == n]
        self.now = T(0, 0) + timedelta(days=1); self.assertEqual(self.f.day("2026-12-21")["fill"], "2026-12-22"); self.run_until(T(2, 29) + timedelta(days=1)); self.assertNotIn("final:2026-12", day(22))      # 午前2時ごろの更新を待つ
        self.run_until(T(9, 0) + timedelta(days=1)); self.assertEqual(day(22).count("final:2026-12"), 1); d = self.f.day("2026-12-21"); r = d["races"][rid]
        self.assertEqual(([x["at"] for x in r["snaps"]], r["snaps"][0]["odds"]["waku"]["2-3"], d["fill"], r["call"], d["recorded"]), ([None], 47.0, None, None, 0)); self.assertEqual(self.f.score()["rows"], [])      # 記録にも採点にも混ぜない
        self.run_until(T(9, 0) + timedelta(days=2)); r = self.f.day("2026-12-21")["races"][rid]; self.assertIn("枠連", r["pays"]); self.assertEqual(sum(k == "final:2026-12" for k, _ in self.calls), 1)
        at = [t for k, t in self.calls if k[:5] in ("final", "month")]; self.assertGreaterEqual(min((b - a).total_seconds() for a, b in zip(at, at[1:])), 120)
        for n in (22, 23): self.assertLessEqual(max(day(n).count(k) for k in ("final:2026-12", "month:2026-12")), 1)                  # 月次は1日1回まで

    def test_the_fill_respects_the_daily_limit_and_gives_up(self):
        j = lambda *a: datetime(2026, 12, *a, tzinfo=F.JST); lack = {"2026-12-24": {"odds", "race"}}
        self.assertIsNone(F.final_due(j(25, 9, 0), [], {}, lack)); self.assertEqual(F.final_day(j(25, 9, 0), {}, "2026-12-24"), "2026-12-26")      # 12/25 の分は検証で使い終えている
        self.assertIsNone(F.final_due(j(26, 0, 5), [], {}, lack)); self.assertEqual(F.final_due(j(26, 0, 12), [], {}, lack), ("odds", "2026-12", ["2026-12-24"]))
        st = {"final_try_2026-12": "2026-12-26"}; self.assertEqual(F.final_due(j(26, 0, 20), [], st, lack)[0], "race"); self.assertIsNone(F.final_due(j(26, 0, 30), [], st | {"month_try_2026-12": "2026-12-26"}, lack))
        self.assertIsNone(F.final_due(j(26, 12, 0), [j(26, 12, 10)], {}, lack)); self.assertIsNone(F.final_due(j(27, 9, 0), [], {"final_n_odds_2026-12-24": "3", "final_n_race_2026-12-24": "3"}, lack)); self.assertIsNone(F.final_day(j(27, 9, 0), {"final_n_odds_2026-12-24": "3"}, "2026-12-24"))
        self.assertIsNone(F.final_due(j(26, 0, 12), [], {}, {"2026-12-25": {"odds"}})); self.assertIsNotNone(F.final_due(j(26, 2, 30), [], {}, {"2026-12-25": {"odds"}}))

    def test_confirmed_odds_never_replace_a_record(self):
        self.files = {"race": race_zip(), "odds": odds_zip()}; self.run_until(T(20, 12)); before = self.f.day()["races"]; self.files["final:2026-12"] = odds_zip(scale=3)
        self.f.final("odds", "2026-12", ["2026-12-21"], T(9, 0) + timedelta(days=1)); self.assertEqual(self.f.day()["races"], before)

    def test_only_the_missing_day_is_read(self):
        both = {"a_odds.csv": csv_text(ODDS, [["大井", d, 11, "単勝", 1, "", "", 2.0, "", ""] for d in ("20261221", "20261222")])}
        self.assertEqual(list(F.read_zip(zipped(both), "", ["2026-12-22"])["races"]), ["20261222-大井-11"]); self.assertEqual(len(F.read_zip(zipped(both))["races"]), 2)

    def test_only_new_tables(self):
        names = re.findall(r"(?:TABLE IF NOT EXISTS|INTO|FROM|UPDATE|JOIN) (\w+)", Path(F.__file__).read_text(encoding="utf-8"))
        self.assertTrue(all(n.startswith("frame_") for n in names if n not in ("SET",)), set(names))
        self.assertNotRegex(Path(F.__file__).read_text(encoding="utf-8"), r"\b(DROP|DELETE|TRUNCATE)\b")


if __name__ == "__main__":
    unittest.main()
