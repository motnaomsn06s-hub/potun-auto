"""保存済みの12月のオッズがどの日まで入っているかを見る。続けて公式の当日オッズを1回だけ取り、発売中のオッズがいま何レース分あるかを見る（公開中のアプリは読まない）"""
import sys; sys.path.insert(0, ".")
from datetime import datetime
import collections, glob, gzip, json, frame_feed as f
for p in sorted(glob.glob("keep/2026-12-*")):
    z = json.load(gzip.open(p)); c = collections.defaultdict(lambda: [0, 0, 0, 0])
    for r in z["races"].values():
        q = c[r["date"]]; q[0] += 1; q[1] += bool(r.get("entries")); q[2] += bool(r.get("pay")); q[3] += bool((r.get("odds") or {}).get("waku"))
    print(p, z.get("on"), {k: v for k, v in sorted(c.items())})
d, name = f.download("odds"); print(datetime.now(f.JST).isoformat(), "ファイル名", name[:90], "KB", len(d) // 1024)
z = f.read_zip(d, name); print("時刻", z["stamp"], "賭式", sorted(z["bets"]))
for k, r in sorted(z["races"].items()):
    o = r.get("odds") or {}; w = o.get("win") or {}; k2 = o.get("waku") or {}; print(k, "単勝", len(w), sorted(w.values())[:6], "枠連", len(k2), sorted(k2.values())[:4], "馬連", len(o.get("um") or {}))
if not z["races"]: print("南関のオッズなし")
