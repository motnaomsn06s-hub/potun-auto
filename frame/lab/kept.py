"""以前の地方版の記録が残っているかを、一覧2回だけで見る"""
import json, time, urllib.request, urllib.parse, collections
g = lambda p: json.loads(urllib.request.urlopen(urllib.request.Request("https://potun-auto.onrender.com" + p, headers={"User-Agent": "frame-check/1"}), timeout=60).read())
h = g("/api/capture-health"); print("health", h.get("date"), collections.Counter((r.get("date"), bool(r.get("result"))) for r in h.get("races", [])).most_common(4), list((h.get("races") or [{}])[0])[:14])
time.sleep(5); z = g("/api/races?limit=200"); print("一覧", collections.Counter(r["date"] for r in z["races"]).most_common(8), "続き", bool(z.get("next_before"))); print({k: z["races"][60][k] for k in list(z["races"][60])[:16]})
time.sleep(5); y = g("/api/frame/day?date=2026-12-24"); print("FRAME 12/24", len(y["races"]), "払戻", sum(bool(r.get("pay")) for r in y["races"].values()))
