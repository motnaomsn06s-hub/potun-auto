import sys; sys.path.insert(0, "frame/lab")
from base import *
db = load(); print("races", len(db)); U = [r for r in db.values() if usable(r)]; print("usable", len(U))
by = defaultdict(lambda: [0, 0, 0])
for r in db.values(): b = by[r["date"][:7]]; b[0] += 1; b[1] += usable(r); b[2] += bool(r.get("corners") and len(r["corners"]) > 1)
print(dict(by))
r = max((x for x in U if x["date"] < "2026-12-10"), key=lambda x: x["id"]); print(json.dumps({**r, "odds": {k: dict(list(v.items())[:4]) for k, v in r["odds"].items()}, "entries": dict(list(r["entries"].items())[:2])}, ensure_ascii=False))
print("fields", sorted(((n, sum(len(runners(r)) == n for r in U)) for n in range(4, 17))))
def ev(name, f, S):
    k = y = b = kp = 0
    for r in S:
        h = runners(r); p = f(r, h); 
        if p is None: continue
        b += 1; pl = p.get("place"); k += bool(pl and pl <= 3); q = r["pay"].get(str(p["no"]), 0); y += q; kp += q > 0
    lo, hi = wilson(k, b); print(f"{name:26s} n={b} top3={k/b*100:.1f} [{lo:.1f},{hi:.1f}] 複勝的中={kp/b*100:.1f} 平均払戻={y/max(kp,1):.0f} 回収={y/b:.1f}")
win = lambda r, e: r["odds"]["win"][str(e["no"])]; pl = lambda r, e: r["odds"]["place"].get(str(e["no"]), [99, 99])
fav = lambda r, h: min(h, key=lambda e: (win(r, e), pl(r, e)[0]))
plc = lambda r, h: min(h, key=lambda e: (pl(r, e)[0] + pl(r, e)[1], win(r, e)))
def ums(r, e):
    n = e["no"]; return sum(1 / o for k, o in r["odds"].get("um", {}).items() if str(n) in k.split("-"))
umf = lambda r, h: max(h, key=lambda e: ums(r, e))
def split(S): return [("all", S), ("H1 -09", [r for r in S if r["date"] < "2026-10"]), ("H2 10-", [r for r in S if r["date"] >= "2026-10"])]
for nm, S in split(U):
    print("==", nm); ev("1番人気", fav, S); ev("複勝最安", plc, S); ev("馬連の支持最大", umf, S)
    ev("1番人気 8頭以上", fav, [r for r in S if len(runners(r)) >= 8]); 
    for a, b in ((1, 1.3), (1.3, 1.6), (1.6, 2), (2, 2.5), (2.5, 3), (3, 99)): 
        T = [r for r in S if a <= min(r["odds"]["win"].values()) < b]; T and ev(f"1番人気 {a}-{b}", fav, T)
    print("一致 fav=plc", sum(fav(r, runners(r)) is plc(r, runners(r)) for r in S) / len(S), "fav=um", sum(fav(r, runners(r))["no"] == umf(r, runners(r))["no"] for r in S) / len(S))
    D = [r for r in S if fav(r, runners(r))["no"] != plc(r, runners(r))["no"]]; ev("不一致で 1番人気", fav, D); ev("不一致で 複勝最安", plc, D)
