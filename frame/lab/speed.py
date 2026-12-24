"""公開中の画面が開くまでの秒数（1回につき最初の画面と部品とデータだけ。3回、間をあけて）"""
import json, re, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
B = "https://potun-auto.onrender.com"
def get(p):
    t = time.time(); r = urllib.request.urlopen(urllib.request.Request(B + p, headers={"User-Agent": "frame-check/1", "Accept-Encoding": "gzip"}), timeout=60); b = r.read(); return p, r.status, len(b), round(time.time() - t, 2), r.headers.get("Cache-Control"), b
for n in range(3):
    t = time.time(); h = get("/"); t1 = time.time() - t; import gzip; s = h[5]; s = gzip.decompress(s) if s[:2] == b"\x1f\x8b" else s; ps = sorted(set(re.findall(r'(?:href|src)="(/frame/[^"]+)"', s.decode())))
    with ThreadPoolExecutor(6) as x: z = list(x.map(get, ps + ["/api/frame/day"]))
    print(f"{n+1}回目 HTML {t1:.2f}秒 すべて {time.time()-t:.2f}秒", [(a[0].split('/')[-1], a[3]) for a in z if a[3] > .8], "部品", len(ps), z[0][4])
    if n == 0: print(ps[:12]); print("sw", get("/sw.js")[1:4])
    if n < 2: time.sleep(15)
r = json.loads(gzip.decompress(x) if (x := get("/api/frame/report")[5])[:2] == b"\x1f\x8b" else x)["report"] or {}; print("集計のワイド", (r.get("model") or {}).get("wide"), "作成", r.get("madeAt"))
d = json.loads(gzip.decompress(x) if (x := get("/api/frame/day")[5])[:2] == b"\x1f\x8b" else x); print("版", d.get("version"), "日付", d["date"], d["dates"][:4], len(d["races"]), "エラー", d["error"], "出馬表", d["race_ok"], "1Rの頭数", {k: len(v.get("entries") or {}) for k, v in d["races"].items() if k.endswith("-01")})
