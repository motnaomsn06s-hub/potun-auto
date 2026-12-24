"""南関の過去レースを読み、1レースずつの辞書にする（研究用。アプリでは使わない）"""
import glob, gzip, json, os, math
from collections import defaultdict
KEEP = os.environ.get("KEEP", "keep")
def load():
    db = {}
    files = defaultdict(dict)
    for f in sorted(glob.glob(KEEP + "/*.json.gz")):
        b = os.path.basename(f)[:-8]; m, k = b[:7], b[8:]          # 2026-03, R / O / R2 / O2
        files[(m, k[0])][len(k)] = f
    for (m, k), v in sorted(files.items()):
        z = json.load(gzip.open(v[max(v)]))
        for i, r in z["races"].items():
            q = db.setdefault(i, {}); od = r.pop("odds", None)
            q.update({a: b for a, b in r.items() if b is not None})
            if od:
                if "umaren" in od: od["um"] = od.pop("umaren")
                q["odds"] = od
    return db
def usable(r):
    return bool(r.get("entries") and r.get("odds", {}).get("win") and r.get("pay") and sum(1 for e in r["entries"].values() if e.get("place")) >= 4)
def runners(r):
    w = r["odds"]["win"]
    return [e for k, e in sorted(r["entries"].items(), key=lambda x: int(x[0])) if str(e["no"]) in w]
def wilson(k, n, z=1.96):
    if not n: return (0, 0)
    p = k / n; d = 1 + z * z / n; c = p + z * z / 2 / n; s = z * math.sqrt(p * (1 - p) / n + z * z / 4 / n / n)
    return ((c - s) / d * 100, (c + s) / d * 100)
