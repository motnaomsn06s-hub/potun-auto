"""公式の当日オッズに、南関の単勝と枠連が何時から入るかを見る。7時台から11:30まで30分おきに1回ずつ取る（公開中のアプリは読まない。アプリの計測が始まる11:55より前に終える）"""
import sys, time; sys.path.insert(0, ".")
from datetime import datetime, timedelta
import frame_feed as f
t = datetime.now(f.JST).replace(second=0, microsecond=0); t += timedelta(minutes=30 - t.minute % 30); end = t.replace(hour=11, minute=30)
while t <= end:
    time.sleep(max(0, (t - datetime.now(f.JST)).total_seconds())); t += timedelta(minutes=30)
    try:
        z = f.read_zip(*f.download("odds")); rs = z["races"]; n = lambda k, m: sum(len((r.get("odds") or {}).get(k) or {}) >= m for r in rs.values())
        x = [(k, len(r["odds"]["win"]), len(r["odds"]["waku"]), round(sum(1 / v for v in r["odds"]["waku"].values()), 2), round(sum(1 / v for v in r["odds"]["win"].values()), 2)) for k, r in sorted(rs.items()) if r.get("odds")]
        print("文字", datetime.now(f.JST).strftime("%H:%M"), "時刻", z["stamp"], "南関", len(rs), "単勝あり", n("win", 3), "枠連あり", n("waku", 10), x, flush=True)
    except Exception as e: print("文字", datetime.now(f.JST).strftime("%H:%M"), type(e).__name__, str(e)[:200], flush=True)
