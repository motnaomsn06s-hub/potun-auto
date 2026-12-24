#!/usr/bin/env python3
"""記録のない日が確定オッズで埋まるまで、アプリを1分おきに起こす（読むだけ・最長20分）。 python3 scripts/frame_final.py 2026-12-24"""
import json, os, sys, time, urllib.request
BASE, day = os.environ.get("ODDS_SCOPE_URL", "https://potun-auto.onrender.com").rstrip("/"), sys.argv[1]


def get(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "frame-final/1", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=100) as r: return json.loads(r.read().decode("utf-8"))


for i in range(20):
    try:
        get("/api/tick")
        if i % 4 == 3:
            rs = get("/api/frame/day?date=" + day)["races"]; n = lambda f: sum(bool(f(r)) for r in rs.values())
            got = {"レース": len(rs), "単勝": n(lambda r: r["snaps"] and r["snaps"][-1]["odds"]["win"]), "枠連": n(lambda r: r["snaps"] and r["snaps"][-1]["odds"]["waku"]), "全券種の払戻": n(lambda r: r.get("pays"))}
            print(got, flush=True)
            if rs and got["単勝"] and got["全券種の払戻"]:
                for k, r in sorted(rs.items()): print(k, len(r.get("entries") or {}), "頭 単勝", len(r["snaps"][-1]["odds"]["win"]) if r["snaps"] else 0, "枠連", len(r["snaps"][-1]["odds"]["waku"]) if r["snaps"] else 0)
                sys.exit(0)
    except Exception as e: print(f"{type(e).__name__}: {e}", flush=True)
    time.sleep(60)
print("::warning::まだ埋まっていません。朝8時からの分で取り込みます")
