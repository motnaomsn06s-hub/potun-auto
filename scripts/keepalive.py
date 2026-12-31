#!/usr/bin/env python3
"""地方のアプリ（Render の無料枠）を、南関のレースがある時間帯だけ起こしておく。使った時間も数える。

無料枠は、2つのアプリ（地方と中央）を合わせて月750時間まで。使い切ると両方が翌月まで止まる（2026-12-31 15:55 に起きた）。
15分アクセスがないとサーバーは眠り、眠っている間は時間を使わない。そこで、

- 朝9時に1回だけ起こし、今日の南関の番組を読む（この間に出馬表と近走の取り込みも動く）。開催がなければ、そのまま眠らせる
- 開催日は、対象（11頭以上）の最初のレースの75分前から、最後のレースの結果が入るまで、1分おきに呼んで眠らせない
- 番組が読めないときは、眠らせずに読めるまで続ける（記録の抜けのほうを避ける）
- 1日1回、アプリの動作記録から使った時間を数えて、usage ブランチの usage.json に残す。上限に届きそうなら失敗にして知らせる

GitHub の定時起動は抜けることがあるので、当番は夜もつないだままにする（待つ間、サーバーには触らない）。
標準の機能だけで動く。Usage: python3 scripts/keepalive.py
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))
BASE = os.environ.get("ODDS_SCOPE_URL", "https://potun-auto.onrender.com").rstrip("/")
CHECK_H = 9                          # 朝の確認の時刻
BEFORE, MIN_FIELD = 75, 11           # 最初の対象レースの何分前から起こすか（馬体重の発表待ちが75分前から）／対象の頭数
AFTER, GIVE_UP = 20, 120             # 最後の発走のあと、結果を確かめ始める分と、待つのをやめる分
NAP = 25                             # 起こすまでこの分数より短いなら、眠らせずに続ける
PING, REREAD, SLOW = 60, 600, 300    # 秒。呼ぶ間隔／結果を待つ間の読み直し／読めない・つながらないときの間隔
MAX_RUN = int(os.environ.get("KEEPALIVE_MAX_SECONDS", str(5 * 3600 + 45 * 60)))
FAILS_LOUD, DOWN_MAX = 5, 30 * 60    # 続けて何回つながらなければ知らせるか／その状態で当番を終えるまでの秒
LIMIT, WARN_USED, WARN_AHEAD = 750, 620, 710

# 中央のアプリは自分で起き続ける：開催の前日に起こされてから、開催日の17時45分まで。土日のほかの開催日と、開催のない土日
JRA_PLUS = {"2026-12-28", "2027-01-04", "2027-01-05", "2027-01-11"}
JRA_MINUS = {"2027-01-02", "2027-01-03"}


# ---------------------------------------------------------------- いつ起こすか（純粋関数）
def parse_day(d, today):
    """/api/frame/day の答え → {date, known, races:[{no, post, n, done, call}]}。known＝今日の番組だと言い切れるか"""
    fresh, races = str(d.get("race_ok") or "").startswith(today), []
    if d.get("date") == today:
        for r in (d.get("races") or {}).values():
            if not r.get("post"): continue
            n = sum(not any(w in (e.get("out") or "") for w in ("取消", "除外")) for e in (r.get("entries") or {}).values())
            races.append({"no": r.get("no"), "venue": r.get("venue"), "post": datetime.fromisoformat(f"{today}T{r['post']}:00+09:00"), "n": n, "done": bool(r.get("pay")), "call": bool(r.get("call"))})
    return {"date": today, "known": bool(races) or fresh, "races": sorted(races, key=lambda r: r["post"])}


def next_morning(now):
    t = now.replace(hour=CHECK_H, minute=0, second=0, microsecond=0)
    return t if t > now else t + timedelta(days=1)


def decide(now, info, read_at):
    """次にすること：("wait", いつまで) サーバーに触らず待つ／("read", 理由) 番組を読む／("ping", 理由) 眠らせない"""
    today = now.date().isoformat()
    if not info or info["date"] != today:
        return ("read", "朝の確認") if now.hour >= CHECK_H else ("wait", next_morning(now))
    if not info["known"]:
        return ("read", "番組がまだ読めない")
    if not info["races"]: return ("wait", next_morning(now))
    main = [r for r in info["races"] if r["n"] >= MIN_FIELD]
    if not main: return ("wait", next_morning(now))
    start, last = main[0]["post"] - timedelta(minutes=BEFORE), info["races"][-1]["post"]
    if now < start - timedelta(minutes=NAP): return ("wait", start)
    if now >= last + timedelta(minutes=GIVE_UP): return ("wait", next_morning(now))
    if now >= last + timedelta(minutes=AFTER):
        fresh = read_at and read_at >= last + timedelta(minutes=AFTER)
        if fresh and all(r["done"] for r in info["races"]): return ("wait", next_morning(now))
        if not fresh or (now - read_at).total_seconds() >= REREAD: return ("read", "最後の結果待ち")
    elif now >= start and (not read_at or read_at < start): return ("read", "始まる前の読み直し")      # 朝のあとに変わった発走時刻と取消
    return ("ping", "開催中")


def info_end(info): return info["races"][-1]["post"] + timedelta(minutes=GIVE_UP) if info["races"] else datetime.max.replace(tzinfo=JST)


def missed(info, now):
    """発走を過ぎたのに、発走前の結論が残っていない対象レース"""
    return [f"{r['venue']}{r['no']}R" for r in (info or {}).get("races", []) if r["n"] >= MIN_FIELD and not r["call"] and now > r["post"] + timedelta(minutes=5)]


# ---------------------------------------------------------------- 使った時間（純粋関数）
def merge(spans):
    out = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1]: out[-1][1] = max(out[-1][1], b)
        else: out.append([a, b])
    return out


def awake_hours(day, gaps, now):
    """その日に起きていた時間。gaps＝アプリの記録にある、止まっていた区間 [(から, まで)]"""
    lo = datetime.fromisoformat(f"{day}T00:00:00+09:00"); hi = min(lo + timedelta(days=1), now)
    if hi <= lo: return 0.0
    off = sum((min(b, hi) - max(a, lo)).total_seconds() for a, b in merge(gaps) if min(b, hi) > max(a, lo))
    return round(max(0.0, (hi - lo).total_seconds() - off) / 3600, 2)


def gaps_of(health):
    out = []
    for g in (health.get("scheduler") or {}).get("gaps_today") or []:
        q = dict(x.split("=", 1) for x in str(g.get("detail") or "").split() if "=" in x)
        try: out.append((datetime.fromisoformat(q["down_from"]), datetime.fromisoformat(q["up_at"])))
        except (KeyError, ValueError): pass
    return out


def is_jra(d): k = d.isoformat(); return k in JRA_PLUS or (d.weekday() >= 5 and k not in JRA_MINUS)


def central_hours(d):
    """中央のアプリが起きている見込みの時間。前日は、平日なら15時から、土日なら9時から。1日1時間は、開いたときと書き出しの分"""
    a, b = is_jra(d), is_jra(d + timedelta(days=1))
    return 1 + (24 if a and b else 17.75 if a else (15 if d.weekday() >= 5 else 9) if b else 0) - (1 if a and b else 0)


def forecast(days, today):
    """{日付: 地方の時間}（昨日まで）→ 今月ここまでと、月末までの見込み"""
    y, m = today.year, today.month; own = {k: v for k, v in days.items() if k.startswith(f"{y}-{m:02d}-")}
    used, left = sum(own.values()), range(today.day, monthrange(y, m)[1] + 1); rate = used / len(own) if len(own) >= 5 else 10.0      # はじめの数日は多めに見る
    cen = [central_hours(date(y, m, i)) for i in range(1, monthrange(y, m)[1] + 1)]; cu = sum(cen[:today.day - 1])
    return {"month": f"{y}-{m:02d}", "地方": round(used, 1), "中央の見込み": round(cu, 1), "ここまで": round(used + cu, 1), "月末の見込み": round(used + rate * len(left) + sum(cen), 1), "上限": LIMIT}


# ---------------------------------------------------------------- 外とのやりとり
def get(path, timeout=100):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "odds-scope-keepalive/2", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def gh(method, path, body=None):
    req = urllib.request.Request("https://api.github.com/repos/" + os.environ["GITHUB_REPOSITORY"] + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Authorization": "Bearer " + os.environ["GH_TOKEN"], "Accept": "application/vnd.github+json", "User-Agent": "odds-scope-keepalive/2"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8") or "{}")


class Memo:
    """当番のあいだで引き継ぐ控え（usage ブランチの usage.json）。使った時間と、次に起こす時刻"""
    def __init__(self, api=gh): self.api = api

    def load(self):
        try: f = self.api("GET", "/contents/usage.json?ref=usage"); return json.loads(base64.b64decode(f["content"])), f["sha"]
        except urllib.error.HTTPError as e:
            if e.code == 404: return {}, None
            raise

    def save(self, title, **new):
        for last in (False, True):                     # 続けて書くと、前の書きこみとぶつかることがある。読み直してもう1回だけ
            old, sha = self.load(); body = base64.b64encode(json.dumps({**old, **new}, ensure_ascii=False, indent=1).encode()).decode()
            try: self.api("PUT", "/contents/usage.json", {"message": title, "branch": "usage", "content": body, **({"sha": sha} if sha else {})}); return
            except urllib.error.HTTPError as e:
                if last or e.code not in (409, 422): raise
                time.sleep(3)

    def rest_until(self): v = self.load()[0].get("rest_until"); return datetime.fromisoformat(v) if v else None
    def rest(self, t): self.save(f"次に起こすのは {t:%m/%d %H:%M}", rest_until=t.isoformat())

    def count(self, now, fetch=get):
        """昨日までの使った時間を数えて残す。1日1回。戻り値は今月の見込み（もう数えてあれば None）"""
        old, today = self.load()[0], now.date()
        if old.get("counted") == today.isoformat(): return None
        days = dict(old.get("days") or {}); first = today.replace(day=1); todo = [d for d in (first + timedelta(days=i) for i in range((today - first).days)) if d.isoformat() not in days]
        gaps = [g for d in [*todo, today] for g in gaps_of(fetch("/api/capture-health?date=" + d.isoformat()))] if todo else []      # 夜の区間は、次に起きた日の記録にある
        for d in todo: days[d.isoformat()] = awake_hours(d.isoformat(), gaps, now)
        f = forecast(days, today); self.save("使った時間 " + today.isoformat(), counted=today.isoformat(), now=f, days=dict(sorted(days.items())[-70:])); return f


def main(clock=lambda: datetime.now(JST), sleep=time.sleep, fetch=get, memo=None):
    memo = memo or Memo(); began, info, read_at, tries, fails, down, bad, counted, rest = clock(), None, None, 0, 0, None, [], False, None
    say = lambda s: print(f"[{clock():%m/%d %H:%M:%S}] {s}", flush=True)
    try: rest = memo.rest_until()                      # 前の当番が決めた、次に起こす時刻。それまではサーバーに触らない
    except Exception as e: print(f"::warning::控えが読めません {type(e).__name__}: {e}", flush=True)
    while True:
        now = clock(); left = MAX_RUN - (now - began).total_seconds()
        if left <= 0: break
        do, why = decide(now, info, read_at)
        if do == "read" and not info and rest and now < rest <= next_morning(now): do, why = "wait", rest
        if do == "wait":
            for x in missed(info, now):
                if x not in bad: bad.append(x); print(f"::error::{x} の発走前の結論が残っていません", flush=True)
            if info and why != rest:
                if now >= info_end(info) and not all(r["done"] for r in info["races"]): bad.append("結果"); print("::error::最後まで待っても、入っていない結果があります", flush=True)
                rest = why
                try: memo.rest(why)
                except Exception as e: print(f"::warning::控えを残せません {type(e).__name__}: {e}", flush=True)
            say(f"{why:%m/%d %H:%M} まで、サーバーに触らず待ちます"); sleep(min(left, max(1, (why - now).total_seconds()))); continue
        try:
            if do == "read":
                info = parse_day(fetch("/api/frame/day"), now.date().isoformat()); read_at, tries = now, tries + 1; q = [r for r in info["races"] if r["n"] >= MIN_FIELD]
                say(f"{why}：" + (f"対象 {len(q)}レース {q[0]['post']:%H:%M}〜、最後の発走 {info['races'][-1]['post']:%H:%M}、結果 {sum(r['done'] for r in info['races'])}/{len(info['races'])}" if q else "今日の南関に、対象のレースはありません" if info["known"] else "まだ今日の番組が入っていません"))
                pause = PING if info["known"] or tries <= 10 else SLOW
                if info["known"]:
                    tries = 0
                    if not counted:
                        counted = True
                        try:
                            f = memo.count(now, fetch)
                            if f:
                                say("使った時間 " + json.dumps(f, ensure_ascii=False))
                                if f["ここまで"] >= WARN_USED or f["月末の見込み"] >= WARN_AHEAD: bad.append("時間"); print(f"::error::無料の時間が足りなくなりそうです {json.dumps(f, ensure_ascii=False)}", flush=True)
                        except Exception as e: print(f"::warning::使った時間を数えられませんでした {type(e).__name__}: {e}", flush=True)
            else:
                b = fetch("/api/tick"); s = b.get("scheduler") or {}; pause = PING
                if now.minute % 10 == 0 or fails: say(f"動いています（取得の巡回 {s.get('loop_alive')}、起動 {str(s.get('process_started'))[5:16]}）")
            fails, down = 0, None
        except Exception as e:
            fails += 1; down = down or now; pause = PING if fails < FAILS_LOUD else 2 * PING
            print(f"::warning::つながりません（{fails}回続けて）{type(e).__name__}: {e}", flush=True)
            if (now - down).total_seconds() >= DOWN_MAX: print("::error::アプリにつながらない状態が30分続いています", flush=True); return 1
        sleep(max(1.0, min(left, pause - (clock() - now).total_seconds())))
    say("次の当番に代わります"); return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
