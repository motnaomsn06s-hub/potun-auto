"""今日の公式ファイルに、南関のレースがあるかを1回だけ見る"""
import sys, io, zipfile, csv, collections; sys.path.insert(0, ".")
import frame_feed as f
d, n = f.download("race")
try: z = f.read_zip(d, n); print("文字 時刻", z["stamp"], "南関", len(z["races"]), sorted((k, r.get("post")) for k, r in z["races"].items())[:40])
except Exception as e: print("文字 読み取り", type(e).__name__, str(e)[:200])
zz = zipfile.ZipFile(io.BytesIO(d)); c = collections.Counter()
for m in zz.namelist():
    t = zz.read(m)
    for enc in ("utf-8-sig", "cp932"):
        try: s = t.decode(enc); break
        except Exception: s = ""
    rows = list(csv.reader(io.StringIO(s))); print("文字 ファイル", m.encode("cp437", "ignore").decode("cp932", "ignore")[:60], len(rows), rows[0][:6] if rows else ""); 
    for r in rows[1:]: c[tuple(r[:2])] += 1
print("文字 開催", dict(c.most_common(30)))
