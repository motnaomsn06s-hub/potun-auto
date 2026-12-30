"""軸馬の見込みに足す、近走の分（1頭1つの数字）。frame/ability.mjs の formScores と同じ計算を、Pythonの標準機能だけで書いたもの。

オッズとは関係がないので、サーバーで1回だけ計算して出馬表に付け、画面と発走前の固定の両方で同じ数字を使う。
二つが同じ答えになることは test_frame_call.py が確かめる。標準のタイムは ability.mjs の BASE を読む（二重に持たない）。
"""
import json
import math
import re
from datetime import date
from pathlib import Path

RUNS, OLD = 5, 400
KEYS = ("spB", "spM", "lfB", "lfM", "near", "rd", "gap", "mg", "pl", "st", "jr", "age", "fem", "bw", "rest")


def _base():
    s = Path(__file__).with_name("frame").joinpath("ability.mjs").read_text(encoding="utf-8"); s = s[s.index("export const BASE = {") + 20:]; s = s[:s.index("\n};") + 2]
    return json.loads(re.sub(r",\s*}", "}", re.sub(r"([{,]\s*)([^\s{},:\[\]\"]+):", r'\1"\2":', s)))


BASE = _base()


def _days(a, b): return (date.fromisoformat(b) - date.fromisoformat(a)).days
def _clip(v, a, b): return min(b, max(a, v))
def _nums(v): return [x for x in v if x is not None and math.isfinite(x)]
def _avg(v): v = _nums(v); return sum(v) / len(v) if v else None
def _best(v): v = _nums(v); return max(v) if v else None
def _pos(k, n): return None if k is None or n < 2 else (k - 1) / (n - 1)


def _rate(rec):
    n = sum(rec) if rec else 0
    return (rec[0] + rec[1] + rec[2] + 2.4) / (n + 8) if n else None


def _speed(x):
    g = x.get("g") or ""; b = (BASE.get(x.get("v")) or {}).get(str(x.get("m")))
    if not b: return None, None
    b = b[1 if re.search("重|不良", g) and g != "稍重" else 0]
    return (_clip((b[0] - x["t"]) / x["m"] * 1600, -8, 6) if x.get("t") else None), (_clip(b[1] - x["h"], -6, 4) if x.get("h") else None)


def scores(race, runs, jockeys, w):
    """{馬番: 近走の分}。runs は 馬名→近走（新しい順）、w は重み（KEYS の順、最後の2つは転入初戦と中央所属）"""
    d, dist, out = race["date"], race.get("dist"), []
    if not w: return {}
    for e in sorted((race.get("entries") or {}).values(), key=lambda e: e["no"]):
        if re.search("取消|除外", e.get("out") or ""): continue
        rs = sorted((x for x in runs.get(e.get("name")) or [] if x["d"] < d and _days(x["d"], d) <= OLD), key=lambda x: x["d"], reverse=True)[:RUNS]; m0 = dist or 0
        wt = [.8 ** i * math.exp(-abs((x.get("m") or m0) - m0) / 800) for i, x in enumerate(rs)]

        def mean(f):
            q = [(f(x), k) for x, k in zip(rs, wt)]; q = [(v, k) for v, k in q if v is not None and math.isfinite(v)]
            return sum(v * k for v, k in q) / sum(k for _, k in q) if q else None
        sp = [_speed(x) for x in rs]; near = [x for x in rs if x.get("m") and abs(x["m"] - m0) <= 200]; l = rs[0] if rs else None; rec = e.get("rec") or [None] * 3; tr = e.get("trainer") or ""; jra = tr.startswith("JRA")
        st = mean(lambda x: _pos(x.get("s"), x["f"]))
        out.append({"no": e["no"], "first": 1 if not jra and not rs and sum(rec[0] or []) else 0, "jra": 1 if jra else 0, "raw": {
            "spB": _best([a for a, _ in sp]), "spM": _avg([a for a, _ in sp]), "lfB": _best([b for _, b in sp]), "lfM": _avg([b for _, b in sp]),
            "near": _best([None if x.get("b") is None else -min(x["b"], 5) for x in near]), "rd": _rate(rec[2] if len(rec) > 2 else None), "gap": -min(4, abs(l["m"] - m0) / 200) if l and l.get("m") else None,
            "mg": mean(lambda x: None if x.get("b") is None else -min(x["b"], 5) / (x.get("m") or 1400) * 1000), "pl": mean(lambda x: None if x.get("p") is None or x["f"] < 2 else -_pos(x["p"], x["f"])), "st": None if st is None else -st,
            "jr": jockeys.get(e.get("jockey")), "age": e.get("age"), "fem": (1 if "牝" in e["sex"] else 0) if e.get("sex") else None, "bw": e.get("bw") or None, "rest": math.log(1 + _days(l["d"], d)) if l else None}})
    z = {x["no"]: w[len(KEYS)] * x["first"] + w[len(KEYS) + 1] * x["jra"] for x in out}
    for k, c in zip(KEYS, w):
        v = _nums(x["raw"][k] for x in out)
        if len(v) < 3: continue
        m = sum(v) / len(v); s = math.sqrt(sum((x - m) ** 2 for x in v) / len(v))
        if not s > 1e-6: continue
        for x in out:
            if x["raw"][k] is not None: z[x["no"]] += c * _clip((x["raw"][k] - m) / s, -3, 3)
    return {no: round(v, 4) for no, v in z.items()}
