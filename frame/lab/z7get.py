"""見本の画面用に、12月の月次オッズ（公式、1日1回）から12/28の分だけを残す"""
import os, sys, json, io; sys.path.insert(0, "."); import frame_feed as F, requests
if not os.path.exists("shotodds/1228.json"):
    os.makedirs("shotodds", exist_ok=True); r = requests.get(F.BASE + "OddsDataDownload", params={"type": "monthly", "k_year": 2026, "k_month": 12}, headers={"User-Agent": "FrameScope/1.0 (potun-auto; personal use)"}, timeout=(5, 300)); r.raise_for_status()
    z = F.read_zip(r.content); q = {k: v["odds"] for k, v in z["races"].items() if v["date"] == "2026-12-28" and v.get("odds")}; print("文字 12/28のオッズ", len(r.content), len(q), max(v["date"] for v in z["races"].values())); json.dump(q, open("shotodds/1228.json", "w"))
