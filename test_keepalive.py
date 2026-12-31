"""起こしておく時間帯と、使った時間の数え方の試験。時計とサーバーは作り物で、1日を通して動かす"""
import contextlib
import importlib.util
import io
import json
import os
import unittest
import urllib.error
from datetime import date, datetime, timedelta

spec = importlib.util.spec_from_file_location("keepalive", os.path.join(os.path.dirname(os.path.abspath(__file__)), "scripts", "keepalive.py"))
K = importlib.util.module_from_spec(spec); spec.loader.exec_module(K)
T = lambda s: datetime.fromisoformat(s + ":00+09:00")
DAY12 = [("11:00", 14), ("11:35", 10), ("12:10", 10), ("12:45", 9), ("13:20", 9), ("13:55", 14), ("14:30", 16), ("15:05", 11), ("15:45", 9), ("16:30", 16), ("17:10", 16), ("17:50", 14)]


class Memo:
    def __init__(self): self.t, self.counts = None, 0
    def rest_until(self): return self.t
    def rest(self, t): self.t = t
    def count(self, now, fetch): self.counts += 1; return None


class World:
    """15分さわられないと眠るサーバー。起きている間だけ、番組・オッズ（発走2.5分前）・結果（発走15分後）を取り込む"""
    def __init__(self, start, meets, down=()): self.now, self.meets, self.down, self.touch, self.up, self.hours, self.calls, self.seen, self.paid, self.fresh = T(start), meets, down, None, None, {}, set(), 0, set(), None

    def tick(self, sec):
        end = self.now + timedelta(seconds=sec)
        while self.now < end:
            step = min(30, (end - self.now).total_seconds()); d = self.now.date().isoformat()
            if self.touch and (self.now - self.touch).total_seconds() < 900:
                self.hours[d] = self.hours.get(d, 0) + step / 3600
                if (self.now - self.up).total_seconds() >= 60 and self.now.hour + self.now.minute / 60 > .2: self.fresh = d
                for i, (p, n) in enumerate(self.meets.get(d, [])):
                    m = (T(f"{d}T{p}") - self.now).total_seconds() / 60
                    if 2 <= m <= 3 and self.fresh == d: self.calls.add((d, i))
                    if m <= -15: self.paid.add((d, i))
            self.now += timedelta(seconds=step)

    def fetch(self, path):
        for a, b in self.down:
            if T(a) <= self.now < T(b): raise urllib.error.URLError("suspended")
        if not self.touch or (self.now - self.touch).total_seconds() >= 900: self.up = self.now
        self.touch = self.now; self.seen += 1
        if path == "/api/tick": return {"scheduler": {"loop_alive": True}}
        d = self.now.date().isoformat() if self.fresh == self.now.date().isoformat() and self.meets.get(self.now.date().isoformat()) else "2000-01-01"
        return {"ok": True, "date": d, "race_ok": (self.fresh or "2000-01-01") + "T09:01:00+09:00", "races": {str(i): {"no": i + 1, "venue": "大井", "post": p, "entries": {str(k): {"no": k, "out": ""} for k in range(n)}, **({"pay": {"1": 100}} if (d, i) in self.paid else {}), "call": {"axis": 1} if (d, i) in self.calls else None} for i, (p, n) in enumerate(self.meets.get(d, []))}}


def run(w, until):
    memo, codes = Memo(), []
    with contextlib.redirect_stdout(io.StringIO()): return _run(w, until, memo, codes)


def _run(w, until, memo, codes):
    while w.now < T(until): codes.append(K.main(lambda: w.now, w.tick, w.fetch, memo)); w.tick(60 if not codes[-1] else 330)      # 当番の交代
    return codes, memo


class Hours(unittest.TestCase):
    def test_a_day_like_oi_1231(self):
        w = World("2026-12-30T20:00", {"2026-12-31": DAY12}); codes, _ = run(w, "2027-01-01T08:00")
        self.assertFalse(any(codes)); self.assertEqual(len(w.calls), 12); self.assertEqual(len(w.paid), 12); self.assertAlmostEqual(w.hours["2026-12-31"], 9.4, delta=.5); self.assertLess(w.hours.get("2026-12-30", 0), .6); self.assertLess(w.hours.get("2027-01-01", 0), .4)

    def test_night_meeting(self):
        w = World("2027-01-19T23:00", {"2027-01-20": [(f"{14 + i // 2}:{'30' if i % 2 == 0 else '55'}", 12) for i in range(12)] + [("20:50", 14)]}); codes, _ = run(w, "2027-01-21T08:59")
        self.assertFalse(any(codes)); self.assertEqual(len(w.calls), 13); self.assertEqual(len(w.paid), 13); self.assertLess(w.hours["2027-01-20"], 9.6)

    def test_no_meeting_costs_a_quarter_of_an_hour(self):
        w = World("2027-01-05T00:00", {}); codes, memo = run(w, "2027-01-06T00:00"); self.assertFalse(any(codes)); self.assertLess(w.hours["2027-01-05"], .4); self.assertEqual(memo.t, T("2027-01-06T09:00"))

    def test_whole_january(self):
        # 川崎1〜4、浦和6〜9、大井11〜15と25〜29、船橋18〜22。昼は11時から、夜は14時半から20時50分まで
        night = [(f"{(870 + i * 35) // 60:02d}:{(870 + i * 35) % 60:02d}", 12) for i in range(11)] + [("20:50", 12)]; days = [*range(1, 5), *range(6, 10), *range(11, 16), *range(18, 23), *range(25, 30)]
        w = World("2027-01-01T00:00", {f"2027-01-{d:02d}": DAY12 if d < 4 or 6 <= d < 10 else night for d in days}); codes, _ = run(w, "2027-02-01T00:00"); own = sum(w.hours.values()); cen = sum(K.central_hours(date(2027, 1, d)) for d in range(1, 32))
        print(f"\n1月の見積もり：地方 {own:.0f}時間（{len(days)}日）、中央 {cen:.0f}時間、合わせて {own + cen:.0f}時間"); self.assertEqual(len(w.calls), 12 * len(days)); self.assertFalse(any(codes)); self.assertLess(own, 240); self.assertLess(own + cen, 620)

    def test_comes_back_after_a_stop(self):      # 月の切り替わりで動き出す日。つながるまで続け、つながったらその日の1Rから取る
        w = World("2026-12-31T20:30", {"2027-01-01": DAY12}, [("2026-12-31T15:55", "2027-01-01T09:12")]); codes, _ = run(w, "2027-01-02T08:00"); self.assertEqual(len(w.calls), 12); self.assertEqual(len(w.paid), 12)
        w = World("2027-01-20T08:00", {"2027-01-20": DAY12}, [("2027-01-20T14:05", "2027-01-20T14:35")]); codes, _ = run(w, "2027-01-21T08:00"); self.assertTrue(any(codes)); self.assertEqual(len(w.calls), 11)      # 抜けた1つを知らせる

    def test_unreadable_card_keeps_the_server_awake(self):
        w = World("2027-01-20T08:50", {"2027-01-20": DAY12}); real = w.fetch
        def broken(p): x = real(p); return {**x, "race_ok": "2027-01-19T17:00:00+09:00", "date": "2027-01-19", "races": {}} if p != "/api/tick" and w.now < T("2027-01-20T13:00") else x
        w.fetch = broken; codes, _ = run(w, "2027-01-21T08:00"); self.assertEqual(len(w.calls), 12)

    def test_late_start_and_handover_in_the_middle(self):
        for at in ("10:20", "10:44", "12:00", "17:49"):      # 定時起動が抜けて、途中からになった日
            w = World("2027-01-20T" + at, {"2027-01-20": DAY12}); codes, _ = run(w, "2027-01-21T08:00"); left = sum(p > (T("2027-01-20T" + at) + timedelta(minutes=5)).strftime("%H:%M") for p, _ in DAY12); self.assertGreaterEqual(len(w.calls), left)

    def test_night_is_left_alone_and_the_morning_is_never_missed(self):      # 夜のどこで当番が始まっても、サーバーに触るのは朝9時から。交代をはさんでも遅れない
        for m in range(0, 540, 37):
            w = World(f"2027-01-20T{m // 60:02d}:{m % 60:02d}", {"2027-01-20": DAY12}); first = []; real = w.fetch; w.fetch = lambda p, w=w, real=real, first=first: (first.append(w.now), real(p))[1]; run(w, "2027-01-20T09:30"); self.assertTrue(T("2027-01-20T09:00") <= first[0] <= T("2027-01-20T09:02"), first[0])

    def test_small_fields_only(self):
        w = World("2027-01-20T08:50", {"2027-01-20": [("11:00", 8), ("12:00", 10)]}); run(w, "2027-01-20T23:00"); self.assertLess(w.hours["2027-01-20"], .4)


class Count(unittest.TestCase):
    def test_hours_from_the_gaps(self):
        g = [(T("2027-01-01T22:15"), T("2027-01-02T09:00")), (T("2027-01-02T09:20"), T("2027-01-02T12:20"))]; now = T("2027-01-03T09:00")
        self.assertEqual(K.awake_hours("2027-01-01", g, now), 22.25); self.assertEqual(K.awake_hours("2027-01-02", g, now), 12.0); self.assertEqual(K.awake_hours("2027-01-05", g, now), 0)
        self.assertEqual(K.gaps_of({"scheduler": {"gaps_today": [{"detail": "down_from=2027-01-01T22:15:00+09:00 up_at=2027-01-02T09:00:00+09:00 gap_s=1"}, {"detail": "x"}]}}), [g[0]])

    def test_once_a_day_and_kept(self):
        import base64
        box = {}; asked = []
        def api(m, p, b=None):
            if m == "GET":
                if not box: raise urllib.error.HTTPError(p, 404, "", {}, None)
                return {"content": box["c"], "sha": "s"}
            box["c"] = b["content"]; self.assertEqual(b["branch"], "usage")
        def fetch(p): asked.append(p[-10:]); return {"scheduler": {"gaps_today": [{"detail": f"down_from={p[-10:]}T00:00:00+09:00 up_at={p[-10:]}T12:00:00+09:00"}]}}
        m = K.Memo(api); f = m.count(T("2027-01-04T09:02"), fetch); self.assertEqual(f["地方"], 36.0); self.assertEqual(asked, ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]); self.assertIsNone(m.count(T("2027-01-04T15:00"), fetch))
        m.rest(T("2027-01-05T09:00")); asked.clear(); f = m.count(T("2027-01-05T09:02"), fetch); self.assertEqual(asked, ["2027-01-04", "2027-01-05"]); d = json.loads(base64.b64decode(box["c"])); self.assertEqual((len(d["days"]), d["rest_until"]), (4, "2027-01-05T09:00:00+09:00")); self.assertEqual(m.count(T("2027-02-01T09:00"), fetch)["地方"], 0)

    def test_central_estimate(self):
        h = lambda s: K.central_hours(date.fromisoformat(s)); self.assertEqual([h("2027-01-15"), h("2027-01-16"), h("2027-01-17"), h("2027-01-18"), h("2027-01-04"), h("2027-01-05"), h("2027-01-02")], [10, 24, 18.75, 1, 24, 18.75, 1])


if __name__ == "__main__":
    unittest.main()
