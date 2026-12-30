"""発走前に固定する結論（Python）が画面の計算（JavaScript）と同じ答えになるか、固定と採点が正しいかの試験。"""
import json
import random
import shutil
import subprocess
import unittest
from datetime import timedelta
from pathlib import Path

import frame_call as C
import frame_feed as F
import frame_form
import test_frame_feed as T

JS = """import {judge,risky,RULE} from './frame/rules.mjs';import {axisOf,chances} from './frame/axis.mjs';import {formScores} from './frame/ability.mjs';import {toHorses} from './frame/nar.mjs';import {MODEL} from './frame/model.mjs';import {runsOf} from './frame/form.mjs';
const c=[];for await(const x of process.stdin)c.push(x);const q=JSON.parse(Buffer.concat(c));
console.log(JSON.stringify({axis:q.cases.map(x=>{const a=axisOf(toHorses(x.race,x.odds),x.odds.waku,{...MODEL,...x.model,axis:x.axis||{w:q.w}});return a&&{no:a.no,waku:a.waku,rank:a.rank,win:a.win,p:a.p,grade:a.grade}}),rule:RULE,model:MODEL,runs:q.runs.map(runsOf),fs:(q.fs||[]).map(x=>Object.fromEntries(formScores(x.race,x.runs,x.jockeys,q.form))),picks:q.cases.filter(x=>x.axis).map(x=>{const hs=toHorses(x.race,x.odds),m={...MODEL,...x.model,axis:x.axis},ps=chances(hs,x.odds,m),j=ps&&judge(hs,x.odds,x.base,m,new Map(ps.map(y=>[y.no,y.p])));return ps&&{ps:ps.map(y=>[y.no,y.p]),pick:j&&j.main.pick.no,ax:axisOf(hs,x.odds,m).no}}),out:q.cases.map(x=>{const hs=toHorses(x.race,x.odds),n=hs.filter(h=>!h.scratched&&h.win>=1).length;const j=n>=11?judge(hs,x.odds,x.base,{...MODEL,...x.model}):null;const M={...MODEL,...x.model};return j&&{risk:risky(hs,x.odds.waku,M).map(h=>h.no),buys:M.pullHot==null?[]:j.mats.filter(h=>h.pull!=null&&h.pull>=M.pullHot).sort((a,b)=>b.pull-a.pull).map(h=>h.no),waku:j.main.waku,rank:j.main.rank,winRank:j.main.winRank,gap:j.main.gap,type:j.main.type,pick:j.main.pick.no,z:j.main.z,ratio:j.main.ratio,sub:j.main.sub,level:j.level,other:j.sub.waku,win:j.main.pick.win,pickRank:j.main.pick.rank}})}))"""

W = [-.04, .79, .1, 1.4, -.02, .04]
FORM = [-.04, .07, .08, -.01, -.03, -.06, -.05, .05, -.18, -.01, -.05, -.07, -.08, -.02, -.01, -.13, -.004]
NEW = {"w": [.11, .85, .13, .13, -.03, .11, 1.88, -.54], "form": FORM}


def past(r):
    """近走の分の試験に使う1レース。記録が欠けた馬、近走のない馬、中央の馬も混ぜる"""
    n, es, runs = r.randint(9, 16), {}, {}
    for i in range(1, n + 1):
        es[str(i)] = {"no": i, "waku": (i + 1) // 2, "name": f"馬{i}", "jockey": f"騎{r.randint(1, 9)}", "sex": r.choice(["牡", "牝", "セン", ""]), "age": r.choice([None, 3, 4, 5, 8]), "bw": r.choice([None, 480, 455, 530]), "trainer": "JRA・甲" if r.random() < .1 else "大井・乙", "rec": [r.choice([None, [0, 0, 0, 0], [1, 0, 2, 5], [0, 1, 0, 9]]) for _ in range(3)], **({"out": "取消"} if r.random() < .05 else {})}
        v = runs[f"馬{i}"] = []
        for k in range(r.choice([0, 1, 3, 9])):
            f = r.randint(5, 16); p = r.randint(1, f); v.append({"d": f"202{r.choice('56')}-{r.randint(1, 12):02d}-{r.randint(1, 28):02d}", "v": r.choice(["大井", "船橋", "川崎", "浦和"]), "m": r.choice([1200, 1400, 1600, 1800, 1201]), "g": r.choice(["良", "稍重", "重", "不良", None]), "f": f, "p": p, "b": r.choice([None, round(r.uniform(0, 7), 1)]), "s": r.choice([None, r.randint(1, f)]), "t": r.choice([None, round(r.uniform(72, 118), 1)]), "h": r.choice([None, round(r.uniform(36, 43), 1)])})
        v[:] = sorted({x["d"]: x for x in v}.values(), key=lambda x: x["d"], reverse=True)      # 同じ日に2度は走らない
    return {"race": {"id": "x", "date": "2026-12-29", "dist": r.choice([1200, 1600, 1800]), "entries": es}, "runs": runs, "jockeys": {f"騎{k}": .1 * k / 2 for k in range(1, 8)}}


def case(r):
    n = r.randint(10, 16); waku, q = [], [8 * (i + 1) // n for i in range(n)]
    waku = sorted(max(1, x) for x in q); p = [r.lognormvariate(0, 1.2) for _ in range(n)]; s = sum(p); win = [max(1.1, round(.8 * s / x, 1)) for x in p]
    hs = [{"no": i + 1, "waku": waku[i], "win": win[i], "gone": False} for i in range(n)]; ep, _ = C.expected(hs, .65)
    odds = {"win": {str(i + 1): win[i] for i in range(n)}, "place": {str(i + 1): [max(1, round(win[i] / 4, 1)), max(1.1, round(win[i] / 2.5, 1))] for i in range(n)}, "waku": {k: max(1, round(.75 / v * r.lognormvariate(0, .3), 1)) for k, v in ep.items()}}
    if r.random() < .8:
        for name, k in (("um", 1), ("wide", .35)): odds[name] = {C.key(a, b): max(1, round(k * win[a - 1] * win[b - 1] * r.lognormvariate(0, .2), 1)) for a in range(1, n + 1) for b in range(a + 1, n + 1)}
    if r.random() < .2: odds["win"].pop(str(r.randint(1, n)))
    if r.random() < .1: odds["waku"] = dict(list(odds["waku"].items())[:9])
    if r.random() < .1: odds["place"] = {}
    base = {k: round(v * r.uniform(.8, 1.3), 1) for k, v in odds["win"].items()} if r.random() < .7 else None
    model = {"place": [.1, -.2, .01], "um": [.05, .1, .02], "wide": [0, -.1, 0], "source": "試験", "pullHot": .1} if r.random() < .5 else {"um": [.05, .1, .02], "wide": [0, 0, 0], "pullHot": .1} if r.random() < .5 else {}
    return {"race": {"entries": {str(i + 1): {"no": i + 1, "waku": waku[i], "name": f"馬{i}", **({"mv": {"w": r.choice(["中央", "他地区", "所属", "休み明け"]), "n": r.choice([0, 0, 1, 2])}} if r.random() < .3 else {})} for i in range(n)}}, "odds": odds, "base": base, "model": model}


class SameAsScreen(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "node なし")
    def test_python_and_javascript_agree(self):
        r = random.Random(3); cases = [case(r) for _ in range(300)]; extra = [case(r) for _ in range(150)]; back = [past(r) for _ in range(60)]
        for x in extra:
            x["axis"] = NEW
            for e in x["race"]["entries"].values(): e["fs"] = round(r.uniform(-1, 1), 4)
        cases += extra; race = F.read_zip(T.race_zip(done=True))["races"]["20261221-大井-11"]; race2 = {**race, "entries": {k: {**e, "time": "1277" if e["place"] == 1 else str(1277 + 4 * e["place"])} for k, e in race["entries"].items()}, "corners": ["(2,1),3,4", "9,2,1-(3,4)"], "corner": "9,2,1-(3,4)"}
        out = subprocess.run(["node", "--input-type=module", "-e", JS], input=json.dumps({"w": W, "cases": cases, "fs": back, "form": FORM, "runs": [race, race2]}).encode(), capture_output=True, cwd=Path(__file__).parent)
        self.assertEqual(out.returncode, 0, out.stderr.decode()); js = json.loads(out.stdout)
        self.assertEqual(js["rule"], C.RULE)
        for k, v in C.MODEL.items(): self.assertEqual(js["model"][k], v, k)
        self.assertEqual(js["runs"], json.loads(json.dumps([F.runs_of(race), F.runs_of(race2)])))
        for i, (x, a) in enumerate(zip(cases[:300], js["axis"])):
            b = C.axis(x["race"], x["odds"], {**x["model"], "axis": {"w": W}}); self.assertEqual(a is None, b is None, i)
            if a: self.assertEqual({k: a[k] for k in ("no", "waku", "rank", "win", "grade")}, {k: b[k] for k in ("no", "waku", "rank", "win", "grade")}, i); self.assertAlmostEqual(a["p"], b["p"], 3)
        self.assertGreater(sum(a is not None for a in js["axis"]), 200); self.assertGreater(sum(a is not None and a["rank"] > 1 for a in js["axis"]), 5); self.assertIsNone(C.axis(cases[0]["race"], cases[0]["odds"], {}))
        for i, (x, a) in enumerate(zip(back, js["fs"])):
            b = frame_form.scores(x["race"], x["runs"], x["jockeys"], FORM); self.assertEqual({int(k) for k in a}, set(b), i)
            for k, v in a.items(): self.assertAlmostEqual(v, b[int(k)], 3, (i, k))
        self.assertGreater(len({v for a in js["fs"] for v in a.values()}), 300); moved = 0
        for i, (x, a) in enumerate(zip([x for x in cases if x.get("axis")], js["picks"])):      # 重みが新しい形のとき：見込み、軸馬、優勢の馬
            m = {**x["model"], "axis": NEW}; q = C.chances(x["race"], x["odds"], m); self.assertEqual(a is None, q is None, i)
            if not a: continue
            self.assertEqual([n for n, _ in a["ps"]], [y["no"] for y in q], i)
            for (_, p), y in zip(a["ps"], q): self.assertAlmostEqual(p, y["p"], 6, i)
            j, o = C.judge(x["race"], x["odds"], x["base"], m, {y["no"]: y["p"] for y in q}), C.judge(x["race"], x["odds"], x["base"], m); self.assertEqual((a["pick"], a["ax"]), (j and j["pick"], C.axis(x["race"], x["odds"], m)["no"]), i); moved += bool(j and j["pick"] != o["pick"])
        self.assertGreater(moved, 5); got = 0
        for i, (x, a) in enumerate(zip(cases, js["out"])):
            b = C.judge(x["race"], x["odds"], x["base"], x["model"])
            if a is None: self.assertIsNone(b, i); continue
            got += 1
            for k in ("waku", "rank", "winRank", "gap", "type", "pick", "sub", "level", "other", "win", "pickRank", "risk", "buys"): self.assertEqual(a[k], b[k], (i, k))
            for k in ("z", "ratio"): self.assertAlmostEqual(a[k], b[k], 2, (i, k))
        flat = [C.judge({"entries": {k: {**e, "mv": None} for k, e in x["race"]["entries"].items()}}, x["odds"], x["base"], x["model"]) for x in cases]; cut = [(x, b, a) for x, b, a in zip(cases, flat, js["out"]) if a and b["risk"] != a["risk"]]
        self.assertGreater(len(cut), 3); self.assertTrue(all(C.first_run(x["race"]["entries"][str(n)]) for x, b, a in cut for n in set(b["risk"]) - set(a["risk"])))      # 印が消えるのは南関の近走がない馬だけ
        self.assertGreater(got, 150); self.assertTrue(any(a and a['risk'] for a in js['out']) and any(a and a['buys'] for a in js['out'])); self.assertGreater(len({a["level"] for a in js["out"] if a}), 2)


class FixAndScore(T.Store):
    def test_whole_race(self): pass
    def test_failures_keep_the_interval_and_are_shown(self): pass
    def test_missing_bracket_odds_are_reported(self): pass
    def test_only_new_tables(self): pass

    def test_call_is_fixed_before_the_start_and_never_rewritten(self):
        self.files = {"race": T.race_zip(), "odds": T.odds_zip(), **{f"month:2026-{m:02d}": T.race_zip("20261118", done=True) for m in range(1, 13)}, "month:2025-12": T.race_zip("20251218", done=True)}
        self.run_until(T.T(20, 6, 45)); self.assertIsNone(self.f.day()["races"]["20261221-大井-11"]["call"])
        self.run_until(T.T(20, 8)); a = self.f.day()["races"]["20261221-大井-11"]["call"]; self.assertEqual(a["fixed_at"], T.T(20, 7).isoformat()); self.assertIn(a["pick"], range(1, 13)); self.assertLessEqual(a["at"], T.T(20, 7).isoformat())
        self.assertEqual(self.f.score(), {"ok": True, "rows": [], "axes": [], "wait": 1})
        self.files["odds"] = T.odds_zip(scale=.3); self.files["race"] = T.race_zip(done=True); self.run_until(T.T(21, 0)); self.assertEqual(self.f.day()["races"]["20261221-大井-11"]["call"], a)      # 発走後の動きでは変わらない
        s = self.f.score(); self.assertEqual((len(s["rows"]), s["wait"]), (1, 0)); x = s["rows"][0]; pay = {2: 140, 1: 110, 9: 210}; self.assertEqual((x["pick"], x["yen"], x["hit"]), (a["pick"], pay.get(a["pick"], 0), int(a["pick"] in pay))); self.assertEqual([r["hit"] for r in x["risk"]], [int(n in pay) for n in a["risk"]]); self.assertEqual(x["frame"], int(a["waku"] in (1, 2)))

    def test_recent_runs_reach_both_the_screen_and_the_fixed_call(self):
        self.files = {"race": T.race_zip(), "odds": T.odds_zip(), **{f"month:2026-{m:02d}": T.race_zip("20261118", done=True) for m in range(1, 13)}, "month:2025-12": T.race_zip("20251218", done=True)}
        self.f.model = lambda: {"axis": NEW, "jockeys": {}}; self.run_until(T.T(20, 8)); r = self.f.day()["races"]["20261221-大井-11"]; fs = {k: e.get("fs") for k, e in r["entries"].items()}
        self.assertTrue(all(isinstance(v, float) for v in fs.values()), fs); self.assertGreater(len(set(fs.values())), 3); a = r["call"]; self.assertEqual(a["rule"], 4)
        snap = next(s for s in r["snaps"] if s["at"] == a["at"]); q = C.chances(r, snap["odds"], self.f.model()); self.assertEqual((a["axis"]["no"], a["axis"]["p"]), (q[0]["no"], round(q[0]["p"], 4)))
        self.f.forms = lambda date: 1 / 0; self.f.cache = F.Cache(); self.assertNotIn("fs", self.f.day()["races"]["20261221-大井-11"]["entries"]["1"])      # 近走が読めなくても画面は止まらない

    def test_only_fields_of_eleven_or_more(self):
        r = random.Random(5); n = 0
        for x in (case(r) for _ in range(200)):
            k = sum(o is not None for o in x["odds"]["win"].values()); a = C.axis(x["race"], x["odds"], {"axis": {"w": W}}); n += k < 11
            if k < 11: self.assertIsNone(a); self.assertIsNone(C.judge(x["race"], x["odds"]))
        self.assertGreater(n, 10)
        self.files = {"race": T.race_zip(), "odds": T.odds_zip(), "month:2026-12": OSError("x")}; self.run_until(T.T(20, 8)); self.files["race"] = T.race_zip(done=True); self.run_until(T.T(21, 0)); self.assertEqual(len(self.f.score()["rows"]), 1)
        rid = "20261221-大井-11"; c = self.f.con(); p = json.loads(c.execute("SELECT payload FROM frame_races WHERE race_id=%s", (rid,)).fetchone()["payload"])
        for k in ("11", "12"): p["entries"][k]["out"] = "競走除外"                     # 固定のあとに2頭減って10頭になった
        c.execute("UPDATE frame_races SET payload=%s WHERE race_id=%s", (json.dumps(p), rid)); c.commit(); c.close(); s = self.f.score(); self.assertEqual((s["rows"], s["axes"], s["wait"]), ([], [], 0)); self.assertIsNotNone(self.f.day()["races"][rid]["call"])

    def test_no_call_after_the_start(self):
        self.files = {"race": T.race_zip(), "odds": T.odds_zip(), "month:2026-12": OSError("x")}; self.run_until(T.T(20, 6)); self.now = T.T(20, 11); self.run_until(T.T(20, 20)); self.assertIsNone(self.f.day()["races"]["20261221-大井-11"]["call"])

    def test_months_are_fetched_once_and_spaced(self):
        files = {f"month:{'2025' if m == 0 else '2026'}-{m or 12:02d}": T.race_zip(f"{'2025' if m == 0 else '2026'}{m or 12:02d}10", done=True) for m in range(13)}; files["month:2026-08"] = OSError("だめ"); self.files = {"race": T.race_zip(), "odds": T.odds_zip(), **files}
        self.run_until(T.T(21, 30)); got = [(k, t) for k, t in self.calls if k.startswith("month:")]; self.assertEqual(sorted(k for k, _ in got), sorted(files)); t = [t for _, t in self.calls]
        self.assertGreaterEqual(min((b - a).total_seconds() for (_, a), (_, b) in zip(got, got[1:])), F.MIN_GAP); self.assertTrue(all(not -5 <= (T.T(20, 10) - x).total_seconds() / 60 <= 25 for _, x in got))
        n = len(got); self.now += timedelta(days=1); self.run_until(T.T(9, 0) + timedelta(days=1)); self.now = T.T(8, 0) + timedelta(days=1); self.run_until(T.T(10, 0) + timedelta(days=1)); self.assertEqual([k for k, _ in self.calls if k.startswith("month:")][n:], ["month:2026-08"])     # 失敗した月だけ翌日に
        f = self.f.form("20261221-大井-11"); self.assertEqual(f["months"], 12); self.assertEqual(len(f["runs"]["テスト2"]), 8); self.assertTrue(all(x["d"] < "2026-12-21" for v in f["runs"].values() for x in v)); self.assertEqual(f["runs"]["テスト2"][0]["p"], 1)


if __name__ == "__main__":
    unittest.main()
