"""地方競馬全場の月次レース情報を読む（ばんえいは除く）。1走＝1行の辞書"""
import csv, glob, io, os, re, zipfile, unicodedata
from collections import defaultdict
n = lambda s: unicodedata.normalize("NFKC", str(s or "")).replace("　", " ").strip()
def tot(s): q = re.findall(r"\d+", n(s)); return [int(x) for x in q[:4]] if len(q) >= 4 else None
def rows(data):
    zz = zipfile.ZipFile(io.BytesIO(data)); T = {}
    for m in zz.namelist():
        k = next((k for k in ("racelist", "horselist") if k in m.lower()), None)
        if not k: continue
        t = zz.read(m)
        for enc in ("utf-8-sig", "cp932"):
            try: s = t.decode(enc); break
            except UnicodeDecodeError: pass
        T.setdefault(k, []).extend(csv.DictReader(io.StringIO(s)))
    key = lambda r: (n(r["競走年月日"]).replace("/", "").replace("-", ""), n(r["競馬場"]), int(n(r["レース番号"]) or 0)); R = {key(r): r for r in T.get("racelist", [])}; out = []
    for h in T.get("horselist", []):
        k = key(h)
        if "帯広" in k[1]: continue
        r = R.get(k, {}); pl = n(h["着順"])
        out.append(dict(d=k[0], v=k[1], r=k[2], no=int(n(h["馬番"]) or 0), waku=int(n(h["枠番"]) or 0), name=n(h["馬名"]), born=n(h["生年月日"]), sex=n(h["性"]), age=n(h["齢"]), tr=n(h["調教師所属"]), jk=n(h["騎手名"]), rec=tot(h["全成績"]), left=tot(h["ダート左成績"]), right=tot(h["ダート右成績"]), here=tot(h["当競馬場成績"]), place=int(pl) if pl.isdigit() else None, out=pl if pl and not pl.isdigit() else "", pop=n(h["人気"]), time=n(h["タイム"]), margin=n(h["着差"]), l3=n(h["上がり3F"]), dist=n(r.get("距離")), surf=n(r.get("芝ダート区分")), going=n(r.get("馬場")), field=n(r.get("頭数")), rname=n(r.get("レース名")), cond=n(r.get("条件")), post=n(r.get("発走時刻"))))
    return out
def load(dir="wide"):
    out = []
    for f in sorted(glob.glob(dir + "/*.zip")): out += rows(open(f, "rb").read())
    return out
def history(rs):
    H = defaultdict(list)
    for x in rs: H[(x["name"], x["born"])].append(x)
    for v in H.values(): v.sort(key=lambda x: (x["d"], x["r"]))
    return H
def get(k, dir="wide"):
    import sys; sys.path.insert(0, "."); import frame_feed as f
    os.makedirs(dir, exist_ok=True); d, _ = f.download(k); open(f"{dir}/{k.replace('month:', 'm-')}.zip", "wb").write(d); return d
