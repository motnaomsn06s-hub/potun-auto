"""中央の近走を、公開の場所に中身を出さずに受け取る部分の試験"""
import gzip
import json
import shutil
import subprocess
import unittest
from datetime import timedelta

import frame_jra as J
import test_frame_feed as T


def bundle(rows): return gzip.compress("\n".join(json.dumps(x, ensure_ascii=False) for x in rows).encode())
RUN = {"d": "2026-10-04", "v": "中山", "r": 3, "m": 1200, "sf": "ダ", "g": "良", "f": 16, "p": 2, "t": 71.5, "sp": .6}


class Lock(unittest.TestCase):
    def test_rfc7748(self):
        h = bytes.fromhex; self.assertEqual(J.x25519(h("a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4"), h("e6db6867583030db3594c1a424b15f7c726624ec26b3353b10a903a6d0ab1c4c")).hex(), "c3da55379de9c6908e94ea4df28d084f32eccf03491c71f754b4075577a28552")
        a, b = h("77076d0a7318a57d3c16c17251b26645df4c2f92ebc0992ac177fba51db99c2a"), h("5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb"); self.assertEqual(J.x25519(a, J.x25519(b)), J.x25519(b, J.x25519(a)))

    @unittest.skipUnless(shutil.which("node"), "node なし")
    def test_same_answer_as_a_standard_library(self):
        js = "const c=require('crypto'),p=Buffer.from('302e020100300506032b656e04220420','hex');console.log(JSON.stringify([1,2,3].map(i=>{const k=Buffer.alloc(32,i*77),q=c.createPrivateKey({key:Buffer.concat([p,k]),format:'der',type:'pkcs8'});return[k.toString('hex'),c.createPublicKey(q).export({format:'der',type:'spki'}).subarray(-32).toString('hex')]})))"
        for k, pub in json.loads(subprocess.run(["node", "-e", js], capture_output=True, check=True).stdout): self.assertEqual(J.x25519(bytes.fromhex(k)).hex(), pub)

    def test_only_the_owner_can_open(self):
        k, other = bytes(range(32)), bytes(range(1, 33)); d = "中央の近走".encode() * 1000; z = J.seal(d, J.x25519(k)); self.assertEqual(J.unseal(z, k), d); self.assertNotIn("中央".encode(), z); self.assertNotEqual(J.seal(d, J.x25519(k)), z)
        for x, key in ((z, other), (z[:-1] + bytes([z[-1] ^ 1]), k), (b"xxx" + z, k), (z[:40], k)):
            with self.assertRaises(ValueError): J.unseal(x, key)


class Load(T.Store):
    def test_whole_race(self): pass
    def test_failures_keep_the_interval_and_are_shown(self): pass
    def test_missing_bracket_odds_are_reported(self): pass
    def test_only_new_tables(self): pass

    def test_runs_arrive_and_are_shown_only_for_the_right_horse(self):
        self.files = {"race": T.race_zip(), "odds": T.odds_zip(), **{f"month:2026-{m:02d}": OSError("x") for m in range(1, 13)}, "month:2025-12": OSError("x")}; got = []
        def jra(tag): got.append((self.now, tag)); return (None, tag) if tag == "e1" or not self.blob else (self.blob, "e1")
        self.f.jra = jra; self.blob = None; self.now = T.T(9, 0); self.f.step(); s = self.f.jra_status(); self.assertEqual((s["horses"], s["error"]), (0, "")); self.assertEqual(self.f.jra_status()["pub"], s["pub"]); self.assertNotIn("key", json.dumps(s))
        born = 2026 - self.f.day()["races"]["20261221-大井-11"]["entries"]["1"]["age"]; n = self.f.day()["races"]["20261221-大井-11"]["entries"]["1"]["name"]; n2 = self.f.day()["races"]["20261221-大井-11"]["entries"]["2"]["name"]
        self.assertEqual(self.f.form("20261221-大井-11")["away"], {}); self.blob = J.seal(bundle([[n, born, [{**RUN, "d": "2026-12-21"}, RUN, {**RUN, "d": "2025-10-01"}]], [n2, born - 9, [RUN]], *[[f"馬{i}", 2020, [RUN]] for i in range(450)]]), bytes.fromhex(s["pub"]))
        self.now += timedelta(minutes=30); [self.f.step() for _ in range(3)]; self.assertEqual(self.f.jra_status()["horses"], 452); self.assertEqual(self.f.form("20261221-大井-11")["away"], {n: [RUN]})      # 当日と400日より前、年の合わない馬は出さない
        k = len(got); self.now += timedelta(minutes=30); self.f.step(); self.assertEqual(len(got), k); self.now += timedelta(minutes=31); [self.f.step() for _ in range(3)]; self.assertEqual(got[-1][1], "e1"); self.assertEqual(self.f.jra_status()["horses"], 452)
        self.blob = b"FJ1" + bytes(200); self.f.jra = lambda tag: (self.blob, "e2"); self.now += timedelta(minutes=61); [self.f.step() for _ in range(3)]; s = self.f.jra_status(); self.assertIn("開けません", s["error"]); self.assertEqual(s["horses"], 452)      # 壊れたものでは書き換えない

    def test_never_near_a_start(self):
        t = T.T(20, 0); self.assertFalse(J.due(t, [t + timedelta(minutes=19)], {})); self.assertTrue(J.due(t, [t + timedelta(minutes=25)], {})); self.assertFalse(J.due(t, [], {"jra_ok": "x", "jra_try": (t - timedelta(minutes=50)).isoformat()})); self.assertTrue(J.due(t, [], {"jra_try": (t - timedelta(minutes=6)).isoformat()}))


if __name__ == "__main__":
    unittest.main()
