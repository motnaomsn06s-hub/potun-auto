"""公式の当日ファイルが、夜中のいま何日分になっているかを1回だけ見る"""
import sys; sys.path.insert(0, ".")
from datetime import datetime
import collections, frame_feed as f
d, name = f.download("race"); z = f.read_zip(d, name); print(datetime.now(f.JST).isoformat(), "ファイル名", name[:90], "時刻", z["stamp"], "KB", len(d)//1024)
c = collections.defaultdict(list)
for r in z["races"].values(): c[(r["date"], r["venue"])].append((r["no"], r.get("post"), len(r.get("entries") or {}), bool(r.get("pay"))))
for k, v in sorted(c.items()): print(k, sorted(v))
if not c: print("南関なし")
