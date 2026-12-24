"""公開中の画面が開くまでの時間を測る（読むだけ・軽い回数）"""
import gzip, json, time, urllib.request, urllib.parse, re, concurrent.futures as cf
B = "https://potun-auto.onrender.com"
def get(p):
    t = time.time()
    try:
        r = urllib.request.urlopen(urllib.request.Request(B + p, headers={"User-Agent": "frame-check/1", "Accept-Encoding": "gzip"}), timeout=90); h = r.headers; f = time.time() - t; b = r.read(); n = len(b); b = gzip.decompress(b) if h.get('Content-Encoding') == 'gzip' else b; return p, r.status, round(f, 2), round(time.time() - t, 2), n, h.get("Content-Encoding"), b
    except Exception as e: return p, str(e)[:80], None, round(time.time() - t, 2), 0, None, b""
def show(x): print(f"{x[3]:6.2f}s 先頭{x[2]}s {x[4]/1024:8.1f}KB {x[5]} {x[1]} {x[0]}", flush=True)
t0 = time.time(); x = get("/"); show(x); html = x[6]
A = ["/frame/" + n for n in ("app.css", "fonts.css", "icon.png", "app.mjs", "view.mjs", "nar.mjs", "frame.mjs", "dansou.mjs", "model.mjs", "stats.mjs", "verify.mjs", "rules.mjs", "patterns.mjs", "form.mjs", "evolve.mjs", "scope.mjs")]
for k in range(1):
    print("== 同時に開く", k + 1); t = time.time()
    with cf.ThreadPoolExecutor(6) as ex: rs = list(ex.map(get, A + ["/api/frame/day", "/api/frame/report", "/api/frame/score"] + [f"/frame/fonts/{n}" for n in ("barlow-600.woff2", "barlow-800.woff2", "zen-500-0.woff2", "zen-900-0.woff2")]))
    for r in rs: (k == 0 or r[3] > 1.5) and show(r)
    print("全部で", round(time.time() - t, 1), "秒", sum(r[4] for r in rs) // 1024, "KB"); time.sleep(8)
d = json.loads(next(r for r in rs if r[0] == "/api/frame/day")[6]); print({k: (v if not isinstance(v, (dict, list)) else len(v)) for k, v in d.items()})
i = sorted(d["races"])[0]; show(get("/api/frame/form?id=" + urllib.parse.quote(i))); h = get("/api/capture-health"); show(h); print(h[6][:1500].decode("utf-8", "ignore"))
l = get("/api/capture-log?limit=1000"); show(l); z = json.loads(l[6]); rows = next(v for v in z.values() if isinstance(v, list)); print(len(rows), rows[-1]["at"], rows[0]["at"])
from collections import Counter
print("pid", Counter(e.get("pid") for e in rows).most_common(8)); print("kind", Counter(e.get("kind") for e in rows).most_common(20))
last = None
for e in reversed(rows):
    if e.get("pid") != last: print("起動?", e["at"], e.get("pid"), e.get("kind")); last = e.get("pid")
for e in rows:
    if "FRAME" in str(e.get("kind")): print(e["at"][11:19], e["kind"], str(e["detail"])[:120], e.get("pid"))
