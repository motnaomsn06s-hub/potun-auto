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
        f = T.F.Frame(a.con, lambda k: (files[k], ''), lambda: now[0])
        while now[0] < T.T(20, 11): a._leased_work('frame', f.step); now[0] += timedelta(seconds=15)
        with patch.object(a, 'FRAME', f):
            c = a.app.test_client(); r = c.get('/api/frame/day?date=2026-12-21')
            self.assertEqual(r.status_code, 200, r.get_data(as_text=True)); d = r.json
            self.assertEqual(list(d['races']), ['20261221-大井-11']); self.assertGreaterEqual(len(d['races']['20261221-大井-11']['snaps']), 4); self.assertEqual(d['error'], '')
            self.assertIn('waku', d['races']['20261221-大井-11']['snaps'][0]['odds'])

    def test_pages(self):
        c = self.a.app.test_client(); r = c.get('/'); self.assertIn('FRAME SCOPE', r.get_data(as_text=True)); r.close()
        r = c.get('/potun'); self.assertIn('api/status', r.get_data(as_text=True)); r.close()      # 前の地方版も開ける
        for n, m in self.a.FRAME_FILES.items():
            r = c.get('/frame/' + n); self.assertEqual((r.status_code, r.mimetype), (200, m)); r.close()
        self.assertEqual(c.get('/frame/index.html').status_code, 404); self.assertEqual(c.get('/frame/..%2fapp.py').status_code, 404)


if __name__ == '__main__':
    unittest.main()
