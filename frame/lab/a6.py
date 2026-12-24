"""補助（馬連・ワイド・複勝・騎手・近走・全成績）を足すと、芯だけの軸馬より当たるか。前半で1つ選び、後半は1回だけ"""
import sys; sys.path.insert(0, "frame/lab")
from core import *
D = [d for d in prep(dataset(load())) if len(d["h"]) >= 9 and d["r"]["odds"].get("waku")]; print("races", len(D), "ワイドあり", sum(len(d["r"]["odds"].get("wide") or {}) > 20 for d in D), "全成績あり", sum(bool(d["h"][0].get("rec")) for d in D))
for d in D:
    n = len(d["h"]); lg = lambda v: np.log(v / (1 - v)); idx = {e["no"]: i for i, e in enumerate(d["h"])}; wd = d["r"]["odds"].get("wide") or {}; s = np.zeros(n); t = 0
    for k, o in wd.items():
        a, b = map(int, k.split("-"))
        if a in idx and b in idx: s[idx[a]] += 1 / o; s[idx[b]] += 1 / o; t += 1 / o
    for i, x in enumerate(d["X"]): x["qw"] = lg(min(.985, max(.002, 1.5 * s[i] / t))) if t else x["hv"]; x["hv2"] = x["hv"] ** 2 * (1 if x["hv"] > 0 else -1); x["wx"] = x["qw"] - x["hv"]; x["ux"] = x["hu"] - x["hv"]; x["px"] = x["qs"] - x["hv"]
C = ["hv", "hv2", "pull", "down", "upq"]; ALL = C + ["ux", "wx", "px"]
M = {"単勝だけ": (fitL, ["hv", "hv2"]), "芯": (fitL, C), "芯+馬連": (fitL, C + ["ux"]), "芯+ワイド": (fitL, C + ["wx"]), "芯+複勝": (fitL, C + ["px"]), "芯+3券種": (fitL, ALL), "芯+3券種+成績": (fitL, ALL + FORM), "G 芯+3券種": (fitG, ALL + ["n", "rank"]), "G 全部": (fitG, ALL + FORM + ["n", "rank", "draw", "age", "days"])}
A = [d for d in D if "2026-05" <= d["m"] <= "2026-09"]; B = [d for d in D if d["m"] >= "2026-10"]; TR = [d for d in D if d["m"] <= "2026-09"]
P = {k: walk([d for d in D if d["m"] <= "2026-09"], (lambda tr, f=f, ks=ks: f(tr, ks)), "2026-05") for k, (f, ks) in M.items()}; P["混合"] = {i: (P["芯+3券種+成績"][i] + P["G 全部"][i]) / 2 for i in P["芯"]}
def line(S, p, k): h, a, b = score(S, p); o = sorted(S, key=lambda d: -p[d["r"]["id"]][pick(d, p)]); print(f"{k:14s} ll={ll(S,p):.5f} 3着内={h:.1f} 1番人気との差+{a}/-{b} 上位10/15/20/30%=" + "/".join("%.1f" % (np.mean([d["y"][pick(d, p)] for d in o[:int(len(o) * z)]]) * 100) for z in (.1, .15, .2, .3)))
print("前半", len(A), "1番人気", round(np.mean([d["y"][d["fav"]] for d in A]) * 100, 1))
for k, p in P.items(): line(A, p, k)
best = min((k for k in P if k not in ("芯", "単勝だけ")), key=lambda k: ll(A, P[k])); print("前半で選んだ補助つき:", best)
F = lambda k: cut(M[k][0](TR, M[k][1])(B), B); Q = {"単勝だけ": F("単勝だけ"), "芯": F("芯")}
if best == "混合": a, b = F("芯+3券種+成績"), F("G 全部"); Q[best] = {i: (a[i] + b[i]) / 2 for i in a}
else: Q[best] = F(best)
print("後半", len(B), "1番人気", round(np.mean([d["y"][d["fav"]] for d in B]) * 100, 1))
for k, p in Q.items(): line(B, p, k); tiers(B, p, name=k, cuts=(.9, .85, .8, .7, 0))
