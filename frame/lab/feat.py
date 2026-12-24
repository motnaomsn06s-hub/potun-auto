from base import *
import numpy as np, datetime as dt
def pt(x): return float(x) if x is not None else np.nan
def msec(t):
    t = str(t or "")
    if not t.isdigit(): return None
    v = int(t); return (v // 1000) * 60 + (v % 1000) / 10 if v >= 1000 else v / 10
class Hist:
    """過去のレースだけから作る近走・騎手・調教師の材料。レースの日より前だけを使う"""
    def __init__(s): s.h = defaultdict(list); s.j = defaultdict(lambda: [0, 0]); s.t = defaultdict(lambda: [0, 0]); s.jp = defaultdict(lambda: [0., 0.]); s.dr = defaultdict(lambda: [0, 0])
    def add(s, r):
        es = [e for e in r["entries"].values() if e.get("place")]; n = len(es)
        if n < 4: return
        ts = [msec(e.get("time")) for e in es]; b = min([t for t in ts if t] or [0]); l3 = sorted(e["last3f"] for e in es if e.get("last3f"))
        for e, t in zip(es, ts):
            top = e["place"] <= 3
            s.h[e["name"]].append(dict(d=r["date"], p=(e["place"] - 1) / (n - 1), top=top, beat=(t - b) if t and b else None, dist=r.get("dist"), v=r["venue"], l=(l3.index(e["last3f"]) / max(1, len(l3) - 1)) if e.get("last3f") else None, pop=e.get("pop"), n=n, kg=e.get("bw"), going=r.get("going"), j=e.get("jockey")))
            for d, k in ((s.j, e.get("jockey")), (s.t, e.get("trainer"))): d[k][0] += top; d[k][1] += 1
            z = s.dr[(r["venue"], r.get("dist"), min(8, e["waku"]))]; z[0] += top - 3 / n; z[1] += 1
def feats(r, H):
    h = runners(r); n = len(h); od = r["odds"]; w = np.array([od["win"][str(e["no"])] for e in h]); p = 1 / w; p /= p.sum(); idx = {e["no"]: i for i, e in enumerate(h)}
    pm = np.array([od["place"].get(str(e["no"]), [np.nan] * 2)[0] for e in h], float); px = np.array([od["place"].get(str(e["no"]), [np.nan] * 2)[1] for e in h], float)
    med = np.nanmedian(pm) if np.isfinite(pm).any() else 5; pm = np.where(np.isfinite(pm), pm, med); px = np.where(np.isfinite(px), px, med * 2)
    def strength(k):
        o = od.get(k) or {}
        if len(o) < n * (n - 1) / 2 * .5: return p.copy(), False
        q = [(idx[a], idx[b], 1 / v) for (a, b), v in (((int(x.split("-")[0]), int(x.split("-")[1])), v) for x, v in o.items()) if a in idx and b in idx]
        i, j, v = map(np.array, zip(*q)); v = v / v.sum(); s = p.copy()                     # Bradley的な反復：組の支持 v_ij ∝ 二頭の強さから s を戻す
        tgt = np.zeros(n); np.add.at(tgt, i, v); np.add.at(tgt, j, v)
        for _ in range(60):
            e = s[i] * s[j] * (1 / (1 - s[i]) + 1 / (1 - s[j])); e /= e.sum(); c = np.zeros(n); np.add.at(c, i, e); np.add.at(c, j, e)
            s = s * (tgt / np.maximum(c, 1e-12)) ** .8; s /= s.sum()
        return np.clip(s, 1e-5, .97), True
    um, okm = strength("um"); wd, okw = strength("wide")
    # 枠の売れすぎ
    wk = od.get("waku") or {}; ws = np.zeros(9); we = np.zeros(9); wn = np.array([e["waku"] for e in h])
    if wk:
        t = sum(1 / v for v in wk.values())
        for k, v in wk.items():
            a, b = map(int, k.split("-")); ws[a] += 1 / v / t; ws[b] += (1 / v / t) if a != b else 0
        for i in range(n):
            for j in range(i + 1, n):
                q = p[i] * p[j] * (1 / (1 - p[i]) + 1 / (1 - p[j])); we[wn[i]] += q; we[wn[j]] += q if wn[i] != wn[j] else 0
    pull = np.log(np.maximum(ws[wn], 1e-4) / np.maximum(we[wn], 1e-4)) if wk else np.zeros(n)
    # Harville の3着内（単勝・馬連の強さから）
    def top3(s):
        s = s / s.sum(); a = 1 - s; q2 = np.zeros(n); q3 = np.zeros(n)
        for i in range(n):
            for j in range(n):
                if j == i: continue
                q2[i] += s[j] * s[i] / a[j]
                for k in range(n):
                    if k != i and k != j: q3[i] += s[j] * s[k] / a[j] * s[i] / max(1e-9, 1 - s[j] - s[k])
        return np.clip(s + q2 + q3, 1e-4, 1 - 1e-4)
    lam = lambda s, l: (s ** l) / (s ** l).sum()
    hv, hu = top3(p), top3(um); lg = lambda x: np.log(x / (1 - x)); inv = 1 / ((pm + px) / 2); qs = np.clip(inv / inv.sum() * min(3, n - 1), 1e-3, .985)
    o = np.argsort(np.argsort(w, kind="stable"), kind="stable"); so = np.sort(p)[::-1]; day = dt.date.fromisoformat(r["date"]); X = []
    kg = np.array([float(e["kg"]) if str(e.get("kg") or "").replace(".", "").isdigit() else np.nan for e in h]); kgm = np.nanmean(kg) if np.isfinite(kg).any() else 55
    sm = lambda c, a=20, m=.28: (c[0] + a * m) / (c[1] + a)
    for i, e in enumerate(h):
        q = H.h.get(e["name"], [])[-6:]; f = [x for x in q[::-1]]; wt = [.75 ** k for k in range(len(f))]; av = lambda key: (sum(a * x[key] for a, x in zip(wt, f) if x[key] is not None) / sum(a for a, x in zip(wt, f) if x[key] is not None)) if any(x[key] is not None for x in f) else np.nan
        try: bwd = int(str(e.get("bwd")).replace("+", ""))
        except Exception: bwd = 0
        X.append(dict(lw=np.log(p[i]), hv=lg(hv[i]), hu=lg(hu[i]), qs=lg(qs[i]), lpm=np.log(pm[i]), lpx=np.log(px[i]), lum=np.log(um[i]), lwd=np.log(wd[i]), dum=np.log(um[i] / p[i]), dwd=np.log(wd[i] / p[i]), pull=pull[i], alone=float((wn == wn[i]).sum() == 1), n=n, rank=o[i], top1=so[0], top2=so[1], top3=so[2], gap=np.log(so[o[i]] / so[min(o[i] + 1, n - 1)]), up=np.log(so[max(o[i] - 1, 0)] / so[o[i]]),
            ent=float(-(p * np.log(p)).sum()), draw=(e["no"] - 1) / (n - 1), age=pt(e.get("age")), kg=(kg[i] - kgm) if np.isfinite(kg[i]) else 0, bw=pt(e.get("bw")), bwd=bwd, mare=float(e.get("sex") == "牝"), dist=pt(r.get("dist")), wet=float((r.get("going") or "") in ("重", "不良")), no=r["no"], v=["浦和", "船橋", "大井", "川崎"].index(r["venue"]),
            j=sm(H.j[e.get("jockey")]) if e.get("jockey") in H.j else .28, t=sm(H.t[e.get("trainer")]) if e.get("trainer") in H.t else .28, dr=(lambda c: c[0] / (c[1] + 60))(H.dr[(r["venue"], r.get("dist"), min(8, e["waku"]))]), runs=len(f), fp=av("p"), fb=av("beat"), fl=av("l"), ft=av("top"), lastp=f[0]["p"] if f else np.nan, days=(day - dt.date.fromisoformat(f[0]["d"])).days if f else np.nan, dd=(r.get("dist") or 0) - (f[0]["dist"] or 0) if f else np.nan, chj=float(bool(f) and f[0]["j"] != e.get("jockey")), recr=(lambda c: (c[0] + c[1] + c[2] + 2) / (sum(c) + 7) if c else np.nan)((e.get("rec") or [None])[0])))
    y = np.array([float(bool(e.get("place") and e["place"] <= 3)) for e in h]); return h, X, y
def dataset(db, hist=True):
    H = Hist(); out = []; days = defaultdict(list)
    for r in db.values():
        if r.get("entries") and r.get("date"): days[r["date"]].append(r)
    for d in sorted(days):
        for r in sorted(days[d], key=lambda r: r["id"]):
            if usable(r):
                h, X, y = feats(r, H); out.append(dict(r=r, h=h, X=X, y=y, m=d[:7]))
        for r in days[d]: H.add(r)
    return out
