"""アプリ（Render）が止まっている間だけ、南関のオッズを外で記録しておく。本番には何も書かない。
使うのは公式のデータダウンロード（当日ファイル、2分に1回まで）だけ。取る時刻の決まりは本番と同じ関数。アプリが動き出したら、すぐやめて任せる。
記録は capture ブランチの 日付/ に1回ずつ残す（消さない）。"""
import base64, gzip, json, os, sys, time, urllib.error, urllib.request
from datetime import datetime, timedelta
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "cap"))
import frame_feed as F
JST, R = F.JST, os.environ["GITHUB_REPOSITORY"]; now = lambda: datetime.now(JST); began = now(); DAY = began.date().isoformat(); MAX = 4.6 * 3600
say = lambda s: print(f"文字 [{now():%H:%M:%S}] {s}", flush=True)

def gh(method, path, body=None):
    q = urllib.request.Request(f"https://api.github.com/repos/{R}{path}", method=method, data=None if body is None else json.dumps(body).encode(), headers={"Authorization": "Bearer " + os.environ["GH_TOKEN"], "Accept": "application/vnd.github+json", "User-Agent": "frame-capture/1"})
    with urllib.request.urlopen(q, timeout=60) as r: return json.loads(r.read().decode() or "{}")

def keep(name, x):
    b = base64.b64encode(gzip.compress(json.dumps(x, ensure_ascii=False, separators=(",", ":")).encode())).decode()
    for i in range(5):
        try: gh("PUT", f"/contents/{DAY}/{name}.json.gz", {"message": f"{DAY} {name}", "branch": "capture", "content": b}); return True
        except Exception as e: say(f"残せません {type(e).__name__} {e}"); time.sleep(5 * (i + 1))
    print("控え", name, b, flush=True); return False            # 最後の手段：ログに残す

def alive():
    """アプリが動いているか。止まっている間は Render が 503 を返すだけで、アプリには届かない"""
    try:
        with urllib.request.urlopen(urllib.request.Request("https://potun-auto.onrender.com/api/tick", headers={"User-Agent": "odds-scope-keepalive/2"}), timeout=20) as r: return bool((json.loads(r.read().decode()).get("scheduler") or {}).get("loop_alive"))
    except urllib.error.HTTPError as e: return f"{e.code} {e.headers.get('x-render-routing')}"
    except Exception as e: return type(e).__name__

races, odds_try, race_try, race_ok, err, n = {}, None, None, False, False, 0
try:                                                              # 前の当番の続き
    for f in gh("GET", f"/contents/{DAY}?ref=capture"):
        t = datetime.strptime(DAY + f["name"][5:11], "%Y-%m-%d%H%M%S").replace(tzinfo=JST)
        if f["name"].startswith("odds"): odds_try = max(odds_try or t, t)
        else: race_try = max(race_try or t, t)
except urllib.error.HTTPError as e: say(f"はじめての当番 {e.code}")
post = lambda r: datetime.fromisoformat(f"{DAY}T{r['post']}:00+09:00")
while True:
    t = now(); rs = list(races.values()); posts = [post(r) for r in rs if r.get("post")]
    if t.date().isoformat() != DAY: break
    if rs and all(r.get("pay") for r in rs): say("全レースの結果まで残しました"); break
    if (t - began).total_seconds() > MAX and not any(-60 < (p - t).total_seconds() < 960 for p in posts):
        gh("POST", "/actions/workflows/frame-verify.yml/dispatches", {"ref": "frame-scope", "inputs": {"lab": "frame/lab/cap1.py"}}); say("次の当番に代わります"); break
    kind = "odds" if F.odds_due(t, posts, odds_try) else "race" if (not rs and (not race_try or (t - race_try).total_seconds() > F.MIN_GAP)) or (rs and F.races_due(t, DAY, race_try, any(not r.get("pay") for r in rs), err, F.weigh_due(t, rs))) else None
    if not kind: time.sleep(10); continue
    a = alive()
    if a is True: say("アプリが動き出したので、記録をアプリに任せます"); keep(f"back-{t:%H%M%S}", {"at": t.isoformat()}); break
    if kind == "odds": odds_try = t
    else: race_try = t
    try:
        data, name = F.download(kind); z = F.read_zip(data, name); q = {k: v for k, v in z["races"].items() if v["date"] == DAY}; err = False
        if kind == "race":
            for k, v in q.items(): races.setdefault(k, {}).update({a: b for a, b in v.items() if b not in (None, "", {}, [])})
        else: q = {k: {**v, "odds": v["odds"]} for k, v in q.items() if k in races and v.get("odds", {}).get("win") and -3 <= (post(races[k]) - t).total_seconds() / 60 <= 20}
        ok = keep(f"{kind}-{t:%H%M%S}", {"got": t.isoformat(), "stamp": z["stamp"], "file": name[:200], "races": q}); n += 1
        say(f"{kind} {'残しました' if ok else 'ログだけ'} アプリ={a} 公式の時刻={z['stamp']} " + (" ".join(f"{k[9:]}:{len(v['odds']['win'])}頭/枠連{len(v['odds']['waku'])}" for k, v in q.items()) if kind == "odds" else " ".join(f"{k[9:]}({v.get('post')},{sum(not e.get('out') for e in (v.get('entries') or {}).values())}頭{',結果' if v.get('pay') else ''})" for k, v in sorted(q.items()))))
    except Exception as e: err = True; say(f"{kind} 取れません {type(e).__name__}: {str(e)[:200]}")
say(f"終わり {n}回")
