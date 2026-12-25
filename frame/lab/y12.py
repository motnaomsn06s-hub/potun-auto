"""いまの公式オッズで単勝が出ていない馬を1回だけ見る（取消か、まだ票がないか）"""
import sys; sys.path.insert(0, ".")
import frame_feed as f
o = f.read_zip(*f.download("odds")); r = f.read_zip(*f.download("race"))
print("文字 時刻", o["stamp"], r["stamp"])
for k, x in sorted(r["races"].items()):
    if k not in o["races"] or not o["races"][k].get("odds"): continue
    w = o["races"][k]["odds"]["win"]; es = x["entries"]
    print("文字", k, len(es), "頭", "単勝なし", [(n, e["name"], e.get("out")) for n, e in es.items() if str(n) not in w], "取消など", [(n, e.get("out")) for n, e in es.items() if e.get("out")], flush=True)
