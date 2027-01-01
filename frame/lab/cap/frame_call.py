"""FRAME SCOPE の結論を、発走前にサーバーで固定するための計算。

画面の計算（frame/rules.mjs, frame/frame.mjs）と同じ式を、Pythonの標準機能だけで書いたもの。
二つが同じ答えになることは test_frame_call.py が何百もの盤面で確かめる。式を変えるときは両方と RULE を変える。
"""
import math

RULE = 4                       # frame/rules.mjs の RULE と同じ
MIN_FIELD, EXTREME, SEE, GAP = 11, 90, 1.0, 1.3
MODEL = {"source": "仮", "lambda": 0.65, "top3": [0.76, 0.65], "bias": [0.0735, 0.1065, 0.0271, -0.0118, 0.0478], "sd": [0.0636, -0.0550, -0.0044],
         "place": [0, 0, 0], "um": [0, 0, 0], "wide": [0, 0, 0], "pullHot": None}


def _ok(v): return isinstance(v, (int, float)) and math.isfinite(v) and v >= 1
def key(a, b): return f"{min(a, b)}-{max(a, b)}"
def _dot(x, w): return sum(a * b for a, b in zip(x, w))


def first_run(e):
    """南関が初めてか久しぶりの馬（中央所属は別）。過去の数え直しで「人気馬に注意」が効いていなかったので、印を付けない"""
    m = e.get("mv") or {}
    return m.get("n") == 0 and m.get("w") != "所属"


def horses_of(race, odds):
    win, place, out = odds.get("win") or {}, odds.get("place") or {}, []
    for e in sorted((race.get("entries") or {}).values(), key=lambda e: e["no"]):
        n = str(e["no"]); p = place.get(n) or [None, None]
        out.append({"no": e["no"], "waku": e["waku"], "win": win.get(n), "pmin": p[0], "pmax": p[1], "gone": len(win) >= 3 and win.get(n) is None, "new": first_run(e), "fs": e.get("fs") or 0})
    return out


def runners(hs): return [h for h in hs if not h["gone"] and _ok(h["win"]) and 1 <= h["waku"] <= 8]


def win_probs(hs):
    s = sum(1 / h["win"] for h in hs)
    return [1 / h["win"] / s for h in hs]


def exacta(p, lam):
    w = [x ** lam for x in p]; W = sum(w)
    return [[0 if i == j else p[i] * w[j] / (W - w[i]) for j in range(len(p))] for i in range(len(p))]


def expected(hs, lam):
    ex, pairs, frames = exacta(win_probs(hs), lam), {}, {}
    for i, a in enumerate(hs):
        for j, b in enumerate(hs):
            if i == j: continue
            k = key(a["waku"], b["waku"]); pairs[k] = pairs.get(k, 0) + ex[i][j]
            for w in {a["waku"], b["waku"]}: frames[w] = frames.get(w, 0) + ex[i][j]
    return pairs, frames


def market(board, allowed):
    pairs = {k: 1 / o for k, o in (board or {}).items() if _ok(o) and k in allowed}; s = sum(pairs.values()); frames = {}
    if not s: return None
    for k in pairs:
        pairs[k] /= s
        for w in {int(x) for x in k.split("-")}: frames[w] = frames.get(w, 0) + pairs[k]
    return pairs, frames


def pulls(hs, odds, m):
    n, p, out = len(hs), win_probs(hs), {h["no"]: [] for h in hs}
    if n < 5: return {}
    l2, l3 = m["top3"]; w2, w3 = [x ** l2 for x in p], [x ** l3 for x in p]; W2, W3 = sum(w2), sum(w3); ex, um, wide = exacta(p, m["lambda"]), {}, {}
    for i in range(n):
        for j in range(n):
            if i != j: k = key(hs[i]["no"], hs[j]["no"]); um[k] = um.get(k, 0) + ex[i][j]
    if odds.get("wide"):
        for i in range(n):
            for j in range(n):
                if j == i: continue
                pij = p[i] * w2[j] / (W2 - w2[i])
                for c in range(n):
                    if c in (i, j): continue
                    v = pij * w3[c] / (W3 - w3[i] - w3[j]) / 3
                    for x, y in ((i, j), (i, c), (j, c)): k = key(hs[x]["no"], hs[y]["no"]); wide[k] = wide.get(k, 0) + v
    for name, e in (("um", um), ("wide", wide)):
        if name == "wide" and any(m["um"]) and not any(m["wide"]): continue
        b = odds.get(name) or {}; keys = [k for k in e if _ok(b.get(k))]
        if len(keys) < n * (n - 1) / 2 * .9: continue
        S, T = sum(1 / b[k] for k in keys), sum(e[k] for k in keys)
        for i, h in enumerate(hs):
            own = [k for k in keys if str(h["no"]) in k.split("-")]; mk, x, l = sum(1 / b[k] for k in own) / S, sum(e[k] for k in own) / T, math.log(p[i])
            if mk and x: out[h["no"]].append(math.log(mk / x) - _dot([1, l, l * l], m[name]))
    return {no: sum(v) / len(v) for no, v in out.items() if v}


def judge(race, odds, base=None, model=None, ps=None):
    """判定盤面のオッズから結論を出す。材料が足りなければ None。base は最初の記録の単勝オッズ。ps は 馬番→3着以内の見込み（あれば優勢の馬をこれで選ぶ）。"""
    m = {**MODEL, **{k: v for k, v in (model or {}).items() if v is not None}}
    every = horses_of(race, odds); hs = runners(every); board = odds.get("waku") or {}
    if len(hs) < MIN_FIELD: return None
    ep, ef = expected(hs, m["lambda"]); mk = market(board, ep)
    if not mk or len(mk[0]) < len(ep) * .9 or len(ef) < 4: return None
    mf, p, win = mk[1], win_probs(hs), {}
    for h, q in zip(hs, p): win[h["waku"]] = win.get(h["waku"], 0) + q
    wr, mr = sorted(win, key=lambda w: (-win[w], w)), sorted(win, key=lambda w: (-mf.get(w, 0), w))
    rank = {h["no"]: i + 1 for i, h in enumerate(sorted(hs, key=lambda h: (h["win"], h["no"])))}
    mids = [2 / (h["pmin"] + (h["pmax"] or h["pmin"])) if h["pmin"] else None for h in hs]; S, pl, mats = sum(x or 0 for x in mids), pulls(hs, odds, m), {}
    for h, q, x in zip(hs, p, mids):
        share, l, b = (x / S if x is not None and S else None), math.log(q), (base or {}).get(str(h["no"]))
        mats[h["no"]] = {"rank": rank[h["no"]], "win": h["win"], "gap": None if share is None else 100 * (share - q), "share": share, "ratio": None if share is None else share / q / math.exp(_dot([1, l, l * l], m["place"])), "pull": pl.get(h["no"]), "flow": h["win"] / b - 1 if _ok(b) else None}
    gone = {h["waku"] for h in every if h["gone"]}

    def build(w):
        own = sorted((h["no"] for h in hs if h["waku"] == w), key=lambda n: rank[n]); two = own[:2]; E, M = ef[w], mf.get(w, 0)
        raw, l = math.log(max(M, 1e-6) / E), math.log(E); mean = _dot([1, l, l * l, len(own) == 2, len(own) >= 3], m["bias"]); z = (raw - mean) / max(_dot([1, l, l * l], m["sd"]), .05)
        if len(two) == 1: kind, pick = "1頭枠", two[0]
        else:
            a, b = mats[two[0]], mats[two[1]]; d = abs(a["rank"] - b["rank"]); kind = "片極端型" if max(a["win"], b["win"]) >= EXTREME else "並び型" if d <= 1 else "中間型" if d == 2 else "離れ型"
            score = 0
            for f in (lambda h: -h["rank"], lambda h: h["gap"], lambda h: h["share"], lambda h: h["ratio"], lambda h: h["pull"], lambda h: None if h["flow"] is None else -h["flow"]):
                x, y = f(a), f(b)
                if x is not None and y is not None and abs(x - y) >= 1e-9: score += 1 if x > y else -1
            pick = two[0] if score >= 0 else two[1]
            if ps and two[0] in ps and two[1] in ps: pick = two[1] if ps[two[1]] > ps[two[0]] else two[0]
        return {"waku": w, "rank": mr.index(w) + 1, "winRank": wr.index(w) + 1, "gap": wr.index(w) - mr.index(w), "type": kind, "pick": pick, "z": z, "ratio": round(math.exp(raw - mean), 3), "sub": w in gone}
    every_frame = {w: build(w) for w in mr}; a, b = every_frame[mr[1]], every_frame[mr[2]]; main, other = (b, a) if b["gap"] > a["gap"] else (a, b)
    return {**main, "z": round(main["z"], 3), "win": mats[main["pick"]]["win"], "pickRank": mats[main["pick"]]["rank"], "other": other["waku"], "level": "skip" if main["sub"] or main["gap"] <= 0 else "see" if main["z"] >= SEE else "normal", "risk": [h["no"] for h in sorted(hs, key=lambda h: rank[h["no"]]) if rank[h["no"]] <= 3 and not h["new"] and not every_frame[h["waku"]]["sub"] and every_frame[h["waku"]]["z"] <= -GAP],
            "buys": [] if m["pullHot"] is None else sorted((n for n, h in mats.items() if h["pull"] is not None and h["pull"] >= m["pullHot"]), key=lambda n: -mats[n]["pull"]), "rule": RULE, "model": m.get("source") or ""}


AXIS_MIN = MIN_FIELD              # 軸馬も候補枠と同じ11頭以上（frame/axis.mjs の AXIS_MIN と同じ）


def _top3(p, l2, l3):
    n = len(p); w2, w3 = [x ** l2 for x in p], [x ** l3 for x in p]; W2, W3 = sum(w2), sum(w3); out = [0.0] * n
    for i in range(n):
        for j in range(n):
            if i == j: continue
            q = p[i] * w2[j] / (W2 - w2[i]); d = W3 - w3[i] - w3[j]; out[i] += q; out[j] += q
            for k in range(n):
                if k != i and k != j: out[k] += q * w3[k] / d
    return out


def _place_ratio(hs, p, m):
    """複勝での売れ方：複勝シェア÷単勝シェアを、同じ単勝の馬の平均で割ったもの（1.0＝ふつう）"""
    mids = [2 / (h["pmin"] + (h["pmax"] or h["pmin"])) if h["pmin"] else None for h in hs]; S = sum(x or 0 for x in mids); out = {}
    for h, q, x in zip(hs, p, mids): l = math.log(q); out[h["no"]] = None if x is None or not S else x / S / q / math.exp(_dot([1, l, l * l], m["place"]))
    return out


def chances(race, odds, model=None):
    """1頭ずつの、3着以内に来る見込み（frame/axis.mjs の chances と同じ式）。重みがまだ決まっていないか、材料が足りなければ None。"""
    m = {**MODEL, **{k: v for k, v in (model or {}).items() if v is not None}}; a = m.get("axis") or {}; w = a.get("w")
    every = horses_of(race, odds); hs = runners(every)
    if not w or len(hs) < AXIS_MIN: return None
    ep, ef = expected(hs, m["lambda"]); mk = market(odds.get("waku") or {}, ep)
    if not mk or len(mk[0]) < len(ep) * .9 or len(ef) < 4: return None
    wp = win_probs(hs); gone, t = {h["waku"] for h in every if h["gone"]}, _top3(wp, *m["top3"]); order = sorted(range(len(hs)), key=lambda i: (hs[i]["win"], hs[i]["no"])); out = []
    cap = lambda v: min(1.5, max(0.0, v)); one = lambda v: 0 if v is None or not math.isfinite(v) else max(-1, min(1, v)); more = len(w) > 6; pl, rt = (pulls(hs, odds, m), _place_ratio(hs, wp, m)) if more else ({}, {})
    for k, i in enumerate(order):
        h, l = hs[i], math.log(t[i] / (1 - t[i])); f = h["waku"]; own = sum(x["waku"] == f for x in hs); E = ef[f]; e = math.log(E)
        pull = 0 if f in gone else math.log(max(mk[1].get(f, 0), 1e-6) / E) - _dot([1, e, e * e, own == 2, own >= 3], m["bias"])
        nx, pv = (hs[order[k + 1]] if k + 1 < len(order) else None), (hs[order[k - 1]] if k else None)
        x = [1, l, l * l * (1 if l > 0 else -1), max(-.7, min(.7, pull)), cap(math.log(nx["win"] / h["win"])) if nx else 0, cap(math.log(h["win"] / pv["win"])) if pv else 0]
        if more: x += [one(pl.get(h["no"])), one(math.log(rt[h["no"]]) if rt.get(h["no"]) else None)]
        p = 1 / (1 + math.exp(-_dot(x, w) - (h["fs"] if a.get("form") else 0)))
        out.append({"no": h["no"], "waku": f, "rank": k + 1, "win": h["win"], "p": p, "f": round(max(-.7, min(.7, pull)), 4)})
    return sorted(out, key=lambda x: (-x["p"], x["rank"]))


def axis(race, odds, model=None, all=None):
    """軸馬：見込みがいちばん高い1頭"""
    q = all or chances(race, odds, model)
    return {**q[0], "p": round(q[0]["p"], 4), "grade": "high" if q[0]["p"] >= .85 and q[0]["f"] > -.07 else "mid" if q[0]["p"] >= .7 else "low"} if q else None
