"""転入の見分け方を過去で確かめる表と、本番に積む「南関の外で走った馬」の控えを作る"""
import sys, glob, json, gzip, collections, subprocess, re, datetime
sys.path.insert(0, "frame/lab"); sys.path.insert(0, "."); import wide, frame_feed as F
print("文字 ファイル", sorted(glob.glob("wide/*.zip")))
rs = wide.load(); D = lambda d: f"{d[:4]}-{d[4:6]}-{d[6:]}"; seen = set(); q = []
for x in rs:
    k = (x["d"], x["v"], x["r"], x["no"])
    if k not in seen: seen.add(k); q.append(x)
LIM = lambda d: (datetime.date.fromisoformat(d) - datetime.timedelta(days=400)).isoformat(); S = ("浦和", "船橋", "大井", "川崎"); q.sort(key=lambda x: (x["d"], x["r"])); print("文字 頭数", len(q), q[0]["d"], q[-1]["d"], collections.Counter(x["v"] for x in q))
runs, away, out, last = collections.defaultdict(list), collections.defaultdict(list), [], {}
import base
for r in base.load().values():
    if r['date'] < '2026-01-01':
        for e in (r.get('entries') or {}).values():
            if (e.get('place') or 0) >= 1: runs[e['name']].append((r['date'], r['venue']))
for x in q:
    d = D(x["d"])
    if x["v"].startswith(S):
        v = next(s for s in S if x["v"].startswith(s))
        if x["d"] >= "20260901": out.append([d, v, x["r"], x["no"], x["name"], x["tr"], x["rec"], x["here"], (sum(x["rec"] or [0]) - sum(x["left"] or [0]) - sum(x["right"] or [0])), [w for e, w in runs[x["name"]] if LIM(d) <= e < d], [w for e, w in away[x["name"]] if e < d][-3:], x["place"], x["age"]])
        if x["place"]: runs[x["name"]].append((d, v))
    elif not x["tr"].startswith("JRA"): away[x["name"]].append((d, x["v"])); last[x["name"]] = d
import hashlib; m = collections.defaultdict(list)
for n, d in last.items(): m[d[:7]].append(hashlib.sha1(n.encode()).hexdigest()[:10])
print("文字 控え", {k: len(v) for k, v in sorted(m.items())})
json.dump({"out": out, "away": {k: " ".join(sorted(v)) for k, v in sorted(m.items())}}, open("/tmp/z6.json", "w"), ensure_ascii=False)
print(subprocess.run(["node", "--input-type=module", "-e", "import{seal}from'./frame/lab/enc.mjs';import{readFileSync}from'node:fs';seal(readFileSync('/tmp/z6.json'))"], capture_output=True, text=True).stdout)
