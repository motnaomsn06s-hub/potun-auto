import sys; sys.path.insert(0, "frame/lab")
from core import *
D = prep(dataset(load())); A = [d for d in D if "2026-05" <= d["m"] <= "2026-09"]
def fitTop(tr, ks, K=3, C=.3):
    """人気上位K頭だけで学ぶ（軸を決める場面に合わせる）。それより下の馬は単勝だけの見込み"""
    rows = [x for d in tr for x in d["X"] if x["rank"] < K]; y = np.array([d["y"][i] for d in tr for i, x in enumerate(d["X"]) if x["rank"] < K]); X = np.array([[x[k] for k in ks] for x in rows]); s = StandardScaler().fit(X); m = LogisticRegression(C=C, max_iter=500).fit(s.transform(X), y); base = fitL(tr, ["hv"], 1)
    def f(S):
        p = base(S); Z, _ = mat(S, ks); rk = np.array([x["rank"] for d in S for x in d["X"]]); q = m.predict_proba(s.transform(Z))[:, 1]; return np.where(rk < K, q, np.minimum(p, .5))
    f.w = dict(zip(ks, np.round(m.coef_[0], 3))); return f
C0 = ["hv"]; C2 = ["hv", "pull"]; C3 = CORE; C5 = ["hv", "pull", "down", "upq"]; C6 = ["hv", "pull", "alone", "down", "upq", "nq", "rpull"]
M = {}
for K in (1, 2, 3, 4):
    for nm, ks in (("単勝", C0), ("+ズレ", C2), ("+ズレ+断層", C5), ("芯", C3), ("芯+他券種", C3 + MKT), ("芯+券種+成績", C3 + MKT + FORM)): M[f"上位{K} {nm}"] = (lambda tr, ks=ks, K=K: fitTop(tr, ks, K))
P = {k: walk(D, f, "2026-05") for k, f in M.items()}
def favll(S, Q): a = np.array([Q[d["r"]["id"]][d["fav"]] for d in S]); y = np.array([d["y"][d["fav"]] for d in S]); return -np.mean(y * np.log(a) + (1 - y) * np.log(1 - a))
def top(S, Q, z):
    o = sorted(S, key=lambda d: -Q[d["r"]["id"]][pick(d, Q)]); T = o[:int(len(o) * z)]; return np.mean([d["y"][pick(d, Q)] for d in T]) * 100
for k, p in P.items(): print(f"{k:16s} 1番人気の当たりll={favll(A,p):.5f} " + " ".join(f"δ{q}: {'%.1f +%d/-%d' % score(A,p,q)}" for q in (0, .03, .06)), "上位10/20/30/40/50%=" + "/".join(f"{top(A,p,z):.1f}" for z in (.1, .2, .3, .4, .5)))
for K in (1, 3): print(K, fitTop([d for d in D if d["m"] <= "2026-09"], C3, K).w)
for k in ("上位3 芯", "上位1 芯", "上位3 芯+他券種"): print(k); tiers(A, P[k])
