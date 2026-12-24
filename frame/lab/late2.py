"""前の地方版が発走15〜3分前に残した南関の単勝オッズを、夜中に1度だけ写す。
1レース20秒あけ、返事に8秒以上かかったら画面の邪魔になるのでそこで止める。以後はこの写しだけで計算する。"""
import gzip, json, os, time, urllib.parse, urllib.request
def get(p):
    t = time.time(); d = json.loads(urllib.request.urlopen(urllib.request.Request("https://potun-auto.onrender.com" + p, headers={"User-Agent": "frame-check/1"}), timeout=90).read()); return d, time.time() - t
os.makedirs("late", exist_ok=True); f = "late/late.json.gz"; have = json.load(gzip.open(f)) if os.path.exists(f) else {}; NK = ("浦和", "船橋", "大井", "川崎"); rs = []; b = None; get("/api/frame/day"); time.sleep(20)
while len(rs) < 420:
    z, dt = get("/api/races?limit=200" + ("&before=" + urllib.parse.quote(b) if b else "")); rs += [r for r in z["races"] if r["baba_name"] in NK and {3, 5} <= set(r["current_slots"]) and r["date"] < "2026-12-24"]; b = z.get("next_before"); print("一覧", len(rs), round(dt, 1), flush=True); time.sleep(20)
    if not b: break
todo = [r for r in rs if r["race_key"] not in have][:int(os.environ.get("N") or 130)]; t0 = time.time()
for i, r in enumerate(todo):
    try: s, dt = get("/api/status?race_key=" + urllib.parse.quote(r["race_key"]))
    except Exception as e: print("止める", e); break
    have[r["race_key"]] = {"id": f"{r['date'].replace('-', '')}-{r['baba_name']}-{int(r['race']):02d}", "snaps": {k: {"at": v.get("fetched_at"), "win": {str(x["horse"]): x.get("odds") for x in v.get("rows", [])}} for k, v in s["snaps"].items()}}
    if i % 20 == 0: print(i, round(dt, 1), flush=True)
    if dt > 8: print("遅いので止める", dt); break
    time.sleep(20)
json.dump(have, gzip.open(f, "wt"), ensure_ascii=False); print("写した", len(have))
