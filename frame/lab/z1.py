"""公式の当日ファイルの見出しと、12/28大井10Rの行をそのまま見る"""
import sys, io, zipfile, csv, glob, os; sys.path.insert(0, ".")
import frame_feed as f
d, n = f.download("race"); zz = zipfile.ZipFile(io.BytesIO(d)); print("文字 当日", n[-120:])
for m in zz.namelist():
    t = zz.read(m)
    for enc in ("utf-8-sig", "cp932"):
        try: s = t.decode(enc); break
        except Exception: s = ""
    R = list(csv.reader(io.StringIO(s))); print("文字 見出し", len(R), m.encode("cp437", "ignore").decode("cp932", "ignore")[-30:], R[0])
    if "horse" in m.lower():
        H = R[0]; print("文字 会場", sorted({(r[0], r[1]) for r in R[1:]}))
        for r in R[1:]:
            if r[0] == "大井" and r[2].zfill(2) in ("10", "01"): print("文字 行", dict((h, x) for h, x in zip(H, r) if x))
print("文字 置き場", os.getcwd(), [(p, os.path.getsize(p)) for p in glob.glob("**/*.zip", recursive=True)[:60]])
