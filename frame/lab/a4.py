import sys; sys.path.insert(0, "frame/lab")
from core import *
D = prep(dataset(load())); print("races", len(D)); A = [d for d in D if "2026-05" <= d["m"] <= "2026-09"]
M = {"C1 単勝": (fitL, ["hv"]), "C2 単勝+ズレ": (fitL, ["hv", "pull"]), "C2b 単勝+断層": (fitL, ["hv", "down", "upq", "inTop"]), "C3 芯": (fitL, CORE), "C4 芯+交互": (fitL, CORE + ["hv2", "pf", "pa", "rpull"]), "C6 G芯": (fitG, CORE + ["n", "rank", "step", "topN", "steps", "rpull", "frank"]),
     "A1 芯+他の券種": (fitL, CORE + MKT), "A2 芯+券種+成績": (fitL, CORE + MKT + FORM), "A3 G全部": (fitG, CORE + MKT + FORM + ["n", "rank", "step", "topN", "steps", "rpull", "lpm", "lpx", "draw", "age", "dist", "wet", "days"])}
P = {k: walk(D, (lambda tr, f=f, ks=ks: f(tr, ks)), "2026-05") for k, (f, ks) in M.items()}
P["A4 混合 A2+A3"] = {i: (P["A2 芯+券種+成績"][i] + P["A3 G全部"][i]) / 2 for i in P["C1 単勝"]}; P["C7 混合 C3+C6"] = {i: (P["C3 芯"][i] + P["C6 G芯"][i]) / 2 for i in P["C1 単勝"]}
print("1番人気", round(np.mean([d["y"][d["fav"]] for d in A]) * 100, 2), "n", len(A))
for k, p in P.items(): print(f"{k:16s} ll={ll(A,p):.5f} " + " ".join(f"δ{q}: {'%.1f +%d/-%d' % score(A,p,q)}" for q in (0, .02, .04, .06, .1)))
print("-- 1番人気の枠のズレ別（3着内率。目安は単勝だけの見込み）")
for a, b in ((-9, -.3), (-.3, -.15), (-.15, 0), (0, .15), (.15, .3), (.3, 9)):
    T = [d for d in A if a <= d["X"][d["fav"]]["pull"] < b]; T and print(f"  ズレ {a}〜{b} n={len(T)} {np.mean([d['y'][d['fav']] for d in T])*100:.1f} 目安 {np.mean([P['C1 単勝'][d['r']['id']][d['fav']] for d in T])*100:.1f}")
print("-- 決まりで乗り換え：1番人気の枠が売れず、別の上位馬の枠が売れているとき")
for t in (-.1, -.2, -.3):
    for q in (1.3, 1.5, 2.0):
        k = f = n = 0
        for d in A:
            X = d["X"]; c = [i for i, x in enumerate(X) if i != d["fav"] and x["w"] <= X[d["fav"]]["w"] * q and x["pull"] > 0 and x["pull"] - X[d["fav"]]["pull"] > -t * 1.5]
            if X[d["fav"]]["pull"] <= t and c: b = max(c, key=lambda i: X[i]["hv"]); n += 1; k += d["y"][b]; f += d["y"][d["fav"]]
        print(f"  ズレ≤{t} 単勝{q}倍以内 n={n} 乗り換え={k/max(n,1)*100:.1f} 1番人気のまま={f/max(n,1)*100:.1f}")
for k in ("C1 単勝", "C3 芯", "C7 混合 C3+C6", "A2 芯+券種+成績", "A4 混合 A2+A3"): print(k); tiers(A, P[k])
