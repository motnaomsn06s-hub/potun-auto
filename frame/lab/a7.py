"""発走5分前・3分前のオッズで軸馬を選んだら、確定オッズで選んだときとどう違うか（枠連は過去の直前分がないので、単勝だけの部分）"""
import sys; sys.path.insert(0, "frame/lab")
from core import *
import gzip
db = load(); L = json.load(gzip.open("late/late.json.gz")); T = {k: [] for k in ("15", "10", "5", "3")}
for x in L.values():
    r = db.get(x["id"])
    if not r or not usable(r): continue
    fw = {e["no"]: r["odds"]["win"][str(e["no"])] for e in runners(r)}; pl = {e["no"]: e.get("place") for e in runners(r)}; ff = min(fw, key=lambda n: (fw[n], n))
    if len(fw) < 9: continue
    for k in T:
        o = {int(n): v for n, v in ((x["snaps"].get(k) or {}).get("win") or {}).items() if v}
        if len(o) < 9: continue
        a = min(o, key=lambda n: (o[n], n)); s = sum(1 / v for v in o.values()); sf = sum(1 / v for v in fw.values()); T[k].append((a == ff, (pl.get(a) or 99) <= 3, (pl.get(ff) or 99) <= 3, 1 / o[a] / s, 1 / fw.get(a, 1e9) / sf, r["pay"].get(str(a), 0)))
for k, q in T.items():
    if q:
        n = len(q); m = lambda i: sum(x[i] for x in q) / n; d = sorted(abs(np.log(x[3] / x[4])) for x in q); print(f"{k}分前 {n}レース 確定と同じ1番人気 {m(0)*100:.0f}% 3着内 {m(1)*100:.1f}%（確定で選ぶと {m(2)*100:.1f}%） 支持率のずれ 中央 {(np.exp(d[n//2])-1)*100:.0f}% 9割がた {(np.exp(d[int(n*.9)])-1)*100:.0f}%以内")
        for lo, hi in ((.45, 1), (.35, .45), (0, .35)):
            z = [x for x in q if lo <= x[3] < hi]
            if z: print(f"   支持率{lo*100:.0f}%〜 {len(z)}レース 3着内 {sum(x[1] for x in z)/len(z)*100:.0f}% 確定でも{lo*100:.0f}%以上 {sum(x[4]>=lo for x in z)/len(z)*100:.0f}%")
