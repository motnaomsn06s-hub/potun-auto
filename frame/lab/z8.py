"""全場の月次レース情報の古い月（2023-07〜2024-12）を、まだ無い月だけ取る（公式の配布データ。130秒あける、1つの月は1回）"""
import sys, time, os, glob, io, zipfile, csv; sys.path[:0] = [".", "frame/lab"]
from wide import *
have = sorted(glob.glob("wide/m-*.zip")); print("文字 手元", len(have), [os.path.basename(x)[2:9] for x in have], flush=True)
zz = zipfile.ZipFile(have[-1])
for m in zz.namelist():
    t = zz.read(m)
    for enc in ("utf-8-sig", "cp932"):
        try: s = t.decode(enc); break
        except UnicodeDecodeError: pass
    r = csv.DictReader(io.StringIO(s)); x = next(r, {}); print("文字 列", m, dict(x), flush=True)
if len(have) < 30: sys.exit("手元の月が少ないので止める")
M = ["2025-01"] + [f"{y}-{m:02d}" for y in (2024, 2023) for m in range(12, 0, -1) if (y, m) >= (2023, 7)]; need = [m for m in M if not os.path.exists(f"wide/m-{m}.zip")]
for m in need:
    time.sleep(130)
    try: d = get("month:" + m); q = rows(d); print("文字 取得", m, len(d), len(q), flush=True)
    except Exception as e: print("文字 失敗", m, type(e).__name__, str(e)[:120], flush=True); break
