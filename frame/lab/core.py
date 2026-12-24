"""軸馬の選び方の共通部分。芯＝単勝・枠連のズレ・断層、補助＝馬連/ワイド/複勝・騎手・近走など"""
import warnings; warnings.filterwarnings("ignore")
from feat import *
import lightgbm as lgb
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
def prep(D):
    for d in D:
        r, h, X = d["r"], d["h"], d["X"]; w = [r["odds"]["win"][str(e["no"])] for e in h]; o = sorted(range(len(h)), key=lambda i: (w[i], h[i]["no"])); step = {}; s = 0
        for a, i in enumerate(o):
            if a and w[i] / w[o[a - 1]] >= 1.5: s += 1
            step[i] = s
        fr = defaultdict(float); fw = defaultdict(float)
        for i, e in enumerate(h): fr[e["waku"]] += np.exp(X[i]["pull"]); fw[e["waku"]] = min(fw[e["waku"]] or 1e9, w[i])
        best = X[o[0]]["pull"]
        for i, x in enumerate(X):
            x["w"] = w[i]; x["step"] = step[i]; x["inTop"] = float(step[i] == 0); x["topN"] = sum(v == 0 for v in step.values()); x["steps"] = s; x["nq"] = np.log(x["n"] / 11); x["hv2"] = x["hv"] ** 2 * (1 if x["hv"] > 0 else -1); x["rpull"] = x["pull"] - best; x["pf"] = x["pull"] * float(x["rank"] <= 2); x["pa"] = x["pull"] * x["alone"]
            x["down"] = min(1.5, x["gap"]) if x["rank"] < x["n"] - 1 else 0; x["upq"] = min(1.5, x["up"]); x["frank"] = sum(v < fw[h[i]["waku"]] for v in fw.values())
            for a, m in (("fp", .45), ("fb", 1.8), ("fl", .45), ("ft", .28), ("recr", .29)): x[a + "0"] = (x[a] if x[a] == x[a] else m) - m
        d["fav"] = o[0]
    return D
CORE = ["hv", "pull", "alone", "down", "upq", "inTop", "nq"]; MKT = ["hu", "qs"]; FORM = ["j", "t", "fp0", "fb0", "ft0", "chj", "recr0", "dr", "kg", "mare"]
def mat(S, ks): return np.array([[x[k] for k in ks] for d in S for x in d["X"]], float), np.concatenate([d["y"] for d in S])
def cut(P, S):
    out = {}; i = 0
    for d in S: k = len(d["y"]); out[d["r"]["id"]] = P[i:i + k]; i += k
    return out
def fitL(tr, ks, C=.3):
    X, y = mat(tr, ks); s = StandardScaler().fit(X); m = LogisticRegression(C=C, max_iter=500).fit(s.transform(X), y); return lambda S: m.predict_proba(s.transform(mat(S, ks)[0]))[:, 1]
def fitG(tr, ks):
    X, y = mat(tr, ks); ms = [lgb.LGBMClassifier(n_estimators=250, learning_rate=.03, num_leaves=8, min_child_samples=150, subsample=.7, subsample_freq=1, colsample_bytree=.6, reg_lambda=10, verbose=-1, random_state=q).fit(X, y) for q in range(3)]; return lambda S: np.mean([m.predict_proba(mat(S, ks)[0])[:, 1] for m in ms], 0)
def walk(D, fit, start):
    ms = sorted({d["m"] for d in D}); out = {}
    for m in ms:
        if m < start: continue
        te = [d for d in D if d["m"] == m]; out.update(cut(fit([d for d in D if d["m"] < m])(te), te))
    return out
def pick(d, P, delta=0):
    p = P[d["r"]["id"]]; b = int(np.argmax(p)); return b if p[b] - p[d["fav"]] > delta or b == d["fav"] else d["fav"]
def score(S, P, delta=0):
    k = np.array([d["y"][pick(d, P, delta)] for d in S]); f = np.array([d["y"][d["fav"]] for d in S]); return k.mean() * 100, int(((k == 1) & (f == 0)).sum()), int(((k == 0) & (f == 1)).sum())
def ll(S, P): a = np.clip(np.concatenate([P[d["r"]["id"]] for d in S]), 1e-6, 1 - 1e-6); y = np.concatenate([d["y"] for d in S]); return -np.mean(y * np.log(a) + (1 - y) * np.log(1 - a))
def tiers(S, P, delta=0, cuts=(.95, .9, .85, .8, .75, .7, .6, 0), name=""):
    R = [(P[d["r"]["id"]][i], d["y"][i], d["r"]["pay"].get(str(d["h"][i]["no"]), 0), i == d["fav"]) for d in S for i in [pick(d, P, delta)]]
    for c in cuts:
        T = [r for r in R if r[0] >= c]
        if not T: continue
        k = sum(r[1] for r in T); y = sum(r[2] for r in T); m = sum(r[2] > 0 for r in T); lo, hi = wilson(k, len(T)); print(f"  {name} 見込み{c*100:.0f}%以上 {len(T)}レース({len(T)/len(S)*100:.0f}%) 3着内={k/len(T)*100:.1f}% [{lo:.0f}-{hi:.0f}] 見込み平均={np.mean([r[0] for r in T])*100:.1f} 複勝平均払戻={y/max(1,m):.0f} 回収={y/len(T):.1f} 1番人気以外={sum(not r[3] for r in T)}")
