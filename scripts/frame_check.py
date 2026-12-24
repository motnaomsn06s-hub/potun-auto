#!/usr/bin/env python3
"""公開中の FRAME SCOPE が新しい版に切り替わり、動いているかを確かめる（読むだけ）。 python3 scripts/frame_check.py コミット"""
import json, os, sys, time, urllib.parse, urllib.request
BASE = os.environ.get("ODDS_SCOPE_URL", "https://potun-auto.onrender.com").rstrip("/")
want, until = sys.argv[1][:7], time.time() + 900


def get(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "frame-check/1", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=90) as r: return r.status, r.read().decode("utf-8")


while True:
    try:
        d = json.loads(get("/api/frame/day")[1]); live = d.get("version")
    except Exception as e:
        d, live = {}, f"{type(e).__name__}: {e}"
    print("live:", live, flush=True)
    if live == want: break
    if time.time() > until: print("::error::15分たっても新しい版に切り替わりません"); sys.exit(1)
    time.sleep(20)
time.sleep(100)                       # 起動後の最初の取り込みを待つ
d = json.loads(get("/api/frame/day")[1]); rs = d["races"]
ok = {"top": "SCOPE FRAME" in get("/")[1], "app": "raceView" in get("/frame/app.mjs")[1], "potun": "api/status" in get("/potun")[1],
      "rules": "judge" in get("/frame/rules.mjs")[1], "patterns": "patternReport" in get("/frame/patterns.mjs")[1], "design": "--gold:#F3D58A" in get("/frame/app.css")[1], "waku": "枠理論の見取り図" in get("/frame/waku.mjs")[1], "fonts": "unicode-range" in get("/frame/fonts.css")[1], "digits": "url(/frame/fonts/barlow-800" in get("/frame/app.css")[1]}
forms = []
for k in sorted(rs)[:3]:               # 近走の取り込みの進み具合（足りなくても公開の失敗にはしない）
    try: f = json.loads(get("/api/frame/form?id=" + urllib.parse.quote(k))[1]); forms.append([k, f.get("ok"), f.get("months"), len(f.get("runs", {}))])
    except Exception as e: forms.append([k, f"{type(e).__name__}: {e}"])
print("form:", json.dumps(forms, ensure_ascii=False)); s = json.loads(get("/api/frame/score")[1]); ok["score"] = bool(s.get("ok")); print("score:", len(s.get("rows", [])), s.get("wait"))
health = json.loads(get("/api/capture-health")[1])
print(json.dumps({"version": d["version"], "date": d["date"], "races": sorted(rs), "entries": sum(bool(r.get("entries")) for r in rs.values()), "with_pay": sum(bool(r.get("pay")) for r in rs.values()), "with_waku_pay": sum(bool(r.get("wakuPay")) for r in rs.values()),
                  "snaps": {k: [(s["at"], len(s["odds"]["win"]), len(s["odds"]["waku"])) for s in r["snaps"]] for k, r in rs.items() if r["snaps"]}, "error": d["error"], "race_ok": d["race_ok"], "odds_ok": d["odds_ok"], "pages": ok,
                  "old_races": len(health.get("races", [])), "old_results": sum(bool(x.get("result")) for x in health.get("races", [])), "scheduler_stale": health.get("scheduler", {}).get("stale")}, ensure_ascii=False, indent=1))
if d["error"]: print("::warning::" + d["error"])
sys.exit(0 if all(ok.values()) else 1)
