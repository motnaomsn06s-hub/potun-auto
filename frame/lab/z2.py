"""12/28と12/29の南関の出走馬から、中央所属と転入らしい馬を一覧にする（速報）"""
import sys, time, glob; sys.path[:0] = [".", "frame/lab"]
from wide import *; import base
base_v = ("大井", "川崎", "船橋", "浦和"); S = lambda q: sum(q) if q else 0
day = rows(get("race")); time.sleep(130); mon = rows(get("month:2026-12")); H = defaultdict(list)
for r in base.load().values():
    for e in (r.get("entries") or {}).values():
        if (e.get("place") or 0) >= 1: H[e["name"]].append((r["date"].replace("-", ""), r["venue"]))
allm = history(mon); print("文字 手元", sorted(glob.glob("keep/*"))[:3], len(H), "12月", len(mon), min(x["d"] for x in mon), max(x["d"] for x in mon))
for x in [x for x in mon if x["d"] == "20261228" and x["v"] == "大井"] + [x for x in day if x["v"] in ("大井", "川崎", "船橋", "浦和")]:
    T = S(x["rec"]); done = x["d"] == "20261228"; turf = T - S(x["left"]) - S(x["right"]); nk = sorted({y for y in H[x["name"]] + [(z["d"], z["v"]) for z in allm[(x["name"], x["born"])] if z["v"] in base_v and z["place"]] if y[0] < x["d"]})
    jra = "JRA" in x["tr"].upper() or "中央" in x["tr"]
    if jra or (T > 0 and len(nk) <= 3) : print("文字 馬", x["d"][4:], f'{x["r"]}R', x["no"], x["name"], x["age"], "所属", x["tr"], "全成績", x["rec"], "ダ左", x["left"], "ダ右", x["right"], "差(芝など)", turf, "当場", x["here"], "南関の近走", len(nk), nk[-3:], "着", x["place"], x["out"], "人気", x["pop"], "頭数", x["field"], x["rname"], x["cond"][:40])
