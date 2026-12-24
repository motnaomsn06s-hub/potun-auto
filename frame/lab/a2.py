import sys, warnings; sys.path.insert(0, "frame/lab"); warnings.filterwarnings("ignore")
from feat import *
import lightgbm as lgb
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
D = dataset(load()); print("races", len(D)); ms = sorted({d["m"] for d in D})
ODDS = ["hv", "hu", "qs"]; 
SETS = {"L 単勝だけ": ("L", ["hv"]), "L 複勝だけ": ("L", ["qs"]), "L 馬連だけ": ("L", ["hu"]), "L 単複馬": ("L", ODDS), "L 単複馬+枠": ("L", ODDS + ["pull", "alone", "nq"]),
 "L 全部": ("L", ODDS + ["pull", "alone", "nq", "gap", "up", "j", "t", "dr", "kg", "bwd", "mare", "age", "chj", "fp0", "fb0", "fl0", "ft0", "draw"]),
 "L 単複馬+騎手近走": ("L", ODDS + ["j", "t", "fp0", "fb0", "ft0", "chj"]),
 "G オッズ": ("G", ODDS + ["pull", "alone", "n", "gap", "up", "top1", "top2", "top3", "ent", "rank", "dum", "lpm", "lpx"]),
 "G 全部": ("G", None)}
allk = [k for k in D[0]["X"][0]]
for d in D:
    for x in d["X"]:
        x["nq"] = np.log(x["n"] / 11) 
        for a, m in (("fp", .45), ("fb", 1.8), ("fl", .45), ("ft", .28)): x[a + "0"] = (x[a] if x[a] == x[a] else m) - m
def mat(S, ks): return np.array([[x[k] for k in ks] for d in S for x in d["X"]], float), np.concatenate([d["y"] for d in S])
def rate(P, S):
    out = []; i = 0
    for d in S: k = len(d["y"]); out.append(P[i:i + k]); i += k
    return out
res = {}
for nm, (t, ks) in SETS.items():
    ks = ks or allk; res[nm] = {}
    for m in ms[2:]:
        tr = [d for d in D if d["m"] < m]; te = [d for d in D if d["m"] == m]; X, y = mat(tr, ks); Z, _ = mat(te, ks)
        if t == "L":
            s = StandardScaler().fit(X); P = LogisticRegression(C=.1 if len(ks) > 6 else 1).fit(s.transform(X), y).predict_proba(s.transform(Z))[:, 1]
        else:
            P = np.mean([lgb.LGBMClassifier(n_estimators=250, learning_rate=.03, num_leaves=8, min_child_samples=150, subsample=.7, subsample_freq=1, colsample_bytree=.5, reg_lambda=10, verbose=-1, random_state=q).fit(X, y).predict_proba(Z)[:, 1] for q in range(3)], 0)
        for d, p in zip(te, rate(P, te)): res[nm][d["r"]["id"]] = p
res["混合 L全部+G全部"] = {i: (res["L 全部"][i] + res["G 全部"][i]) / 2 for i in res["L 全部"]}
res["混合 L単複馬+G全部"] = {i: (res["L 単複馬"][i] + res["G 全部"][i]) / 2 for i in res["L 全部"]}
T = [d for d in D if d["m"] in ms[2:]]
def show(S, tag):
    f = [d["y"][min(range(len(d["h"])), key=lambda i: (d["X"][i]["rank"]))] for d in S]; print(f"== {tag} n={len(S)}  1番人気 top3={np.mean(f)*100:.2f}")
    for nm, P in res.items():
        a = np.concatenate([P[d["r"]["id"]] for d in S]); y = np.concatenate([d["y"] for d in S]); ll = -np.mean(y * np.log(a) + (1 - y) * np.log(1 - a)); pk = np.array([d["y"][int(np.argmax(P[d["r"]["id"]]))] for d in S]); pr = np.array([P[d["r"]["id"]].max() for d in S]); f = np.array(f)
        o = np.argsort(-pr); q = [pk[o[:int(len(S) * z)]].mean() * 100 for z in (.1, .2, .3, .5)]
        print(f"{nm:18s} logloss={ll:.5f} top3={pk.mean()*100:.2f} 差 +{int(((pk==1)&(f==0)).sum())}/-{int(((pk==0)&(f==1)).sum())} 上位10/20/30/50%={'/'.join('%.1f'%x for x in q)}")
show([d for d in T if d["m"] <= "2026-09"], "前半 5〜9月")
