"""全場の月次レース情報を、まだ無い月だけ新しい順に取る（130秒あける、1つの月は1回）"""
import sys, time, os; sys.path[:0] = [".", "frame/lab"]
from wide import *
M = [f"{y}-{m:02d}" for y in (2026, 2025) for m in range(12, 0, -1) if (y, m) >= (2025, 1)]; need = [m for m in M if not os.path.exists(f"wide/m-{m}.zip")][:int(os.environ.get("N", 11))]
for i, m in enumerate(need):
    time.sleep(130)
    try: d = get("month:" + m); q = rows(d); print("文字 取得", m, len(d), len(q), flush=True)
    except Exception as e: print("文字 失敗", m, type(e).__name__, str(e)[:120], flush=True); break
