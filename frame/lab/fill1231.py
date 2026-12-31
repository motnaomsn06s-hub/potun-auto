"""大井 12/31 の公式の当日ファイル（レース情報とオッズ情報を1回ずつ、2分以上あけて）を読み、大井の分だけをログに出す。1月1日0時すぎには中身が替わるため"""
import sys, json, gzip, base64, time, subprocess, os
subprocess.run("pip install -q requests; git fetch -q --depth 1 origin main && git show FETCH_HEAD:frame_feed.py > /tmp/ff/frame_feed.py; git show FETCH_HEAD:frame_call.py > /tmp/ff/frame_call.py; git show FETCH_HEAD:frame_form.py > /tmp/ff/frame_form.py; git show FETCH_HEAD:frame_jra.py > /tmp/ff/frame_jra.py".replace("pip install", "mkdir -p /tmp/ff; pip install", 1), shell=True, check=True)
sys.path.insert(0, "/tmp/ff"); import frame_feed as F
out = {}
for i, kind in enumerate(("race", "odds")):
    if i: time.sleep(130)
    data, name = F.download(kind); z = F.read_zip(data, name); q = {k: v for k, v in z["races"].items() if k.startswith("20261231-大井-")}; out[kind] = {"stamp": z["stamp"], "bets": sorted(z["bets"]), "races": q}
    print("文字", kind, z["stamp"], len(data), len(q), sorted(z["bets"]))
for k, r in sorted(out["race"]["races"].items()): print("文字", k, r.get("post"), len(r.get("entries", {})), "着順", sum(bool(e.get("place")) for e in r.get("entries", {}).values()), "払戻", len(r.get("pays", {})), "オッズ", {a: len(b) for a, b in (out["odds"]["races"].get(k, {}).get("odds") or {}).items()})
b = base64.b64encode(gzip.compress(json.dumps(out, ensure_ascii=False).encode())).decode()
for i in range(0, len(b), 8000): print("PNG fill1231 " + b[i:i + 8000])
