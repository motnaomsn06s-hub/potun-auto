"""FRAME SCOPE を本物のPostgreSQLとFlaskで確かめる（CIの使い捨てDBだけ）。"""
import os
import unittest
from datetime import timedelta
from unittest.mock import patch

import test_frame_feed as T


@unittest.skipUnless(os.environ.get('DATABASE_URL') and os.environ.get('ODDS_SCOPE_TEST_DB') == '1', 'needs disposable PostgreSQL')
class FramePostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import app
        cls.a = app

    def test_race_day_through_the_api(self):
        a = self.a; now = [T.T(19, 40)]; files = {'race': T.race_zip(), 'odds': T.odds_zip()}
        files.update({f'month:2026-{m:02d}': T.race_zip('20261118', done=True) for m in range(1, 13)}, **{'month:2025-12': T.race_zip('20251218', done=True)})
        f = T.F.Frame(a.con, lambda k: (files[k], ''), lambda: now[0])
        while now[0] < T.T(20, 9): a._leased_work('frame', f.step); now[0] += timedelta(seconds=15)
        with patch.object(a, 'FRAME', f):
            c = a.app.test_client(); r = c.get('/api/frame/day?date=2026-12-21')
            self.assertEqual(r.status_code, 200, r.get_data(as_text=True)); d = r.json
            self.assertEqual(list(d['races']), ['20261221-大井-11']); self.assertGreaterEqual(len(d['races']['20261221-大井-11']['snaps']), 4); self.assertEqual(d['error'], '')
            self.assertIn('waku', d['races']['20261221-大井-11']['snaps'][0]['odds'])
            call = d['races']['20261221-大井-11']['call']; self.assertEqual(call['fixed_at'], T.T(20, 7).isoformat()); self.assertEqual(c.get('/api/frame/score').json, {'ok': True, 'rows': [], 'axes': [], 'wait': 1})
            files['race'] = T.race_zip(done=True)
            while now[0] < T.T(21, 30): a._leased_work('frame', f.step); now[0] += timedelta(seconds=15)
            f.cache.v.clear(); s = c.get('/api/frame/score').json; self.assertEqual((len(s['rows']), s['wait'], s['rows'][0]['pick']), (1, 0, call['pick'])); self.assertEqual(c.get('/api/frame/day?date=2026-12-21').json['races']['20261221-大井-11']['call'], call)
            r = c.get('/api/frame/form?id=20261221-大井-11').json; self.assertTrue(r['ok'] and r['runs']['テスト2']); self.assertEqual(c.get('/api/frame/form?id=x').status_code, 400)

    def test_pages(self):
        c = self.a.app.test_client(); r = c.get('/'); self.assertIn('SCOPE FRAME', r.get_data(as_text=True)); r.close()
        r = c.get('/potun'); self.assertIn('api/status', r.get_data(as_text=True)); r.close()      # 前の地方版も開ける
        for n, m in self.a.FRAME_FILES.items():
            r = c.get('/frame/' + n); self.assertEqual((r.status_code, r.mimetype), (200, m)); r.close()
        with patch.object(self.a, 'FRAME_VERSION', 'abc1234567'):      # 部品は版つきの場所から。同じ版だけ端末に残す
            r = c.get('/'); page = r.get_data(as_text=True); self.assertEqual(r.headers['X-Frame-Scope'], 'abc1234567'); self.assertNotIn('/frame/v-0/', page); self.assertIn('/frame/v-abc1234567/app.mjs', page); r.close()
            for n in self.a.FRAME_FILES:
                r = c.get('/frame/v-abc1234567/' + n); self.assertEqual(r.status_code, 200); self.assertIn('immutable', r.headers['Cache-Control']); r.close()
            r = c.get('/frame/v-older/app.mjs'); self.assertEqual((r.status_code, r.headers['Cache-Control']), (200, 'no-store')); r.close(); self.assertEqual(c.get('/frame/v-abc1234567/index.html').status_code, 404)
        r = c.get('/sw.js'); self.assertEqual((r.status_code, r.mimetype, r.headers['Cache-Control']), (200, 'text/javascript', 'no-cache')); r.close()
        r = c.get('/frame/fonts/zen-900-0.woff2'); self.assertEqual((r.status_code, r.mimetype), (200, 'font/woff2')); r.close(); self.assertEqual(c.get('/frame/fonts/OFL-BarlowCondensed.txt').status_code, 404)
        self.assertEqual(c.get('/frame/index.html').status_code, 404); self.assertEqual(c.get('/frame/..%2fapp.py').status_code, 404)


if __name__ == '__main__':
    unittest.main()
