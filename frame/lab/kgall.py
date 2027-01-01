"""交流重賞の指数：地方の全レース（ばんえいを除く）の要る列だけを、暗号化してログで手元へ渡す。
frame/lab/kg_months.txt の1行目が「保存」なら保存済みの月を全部読む（公式へは取りに行かない）。「取る 2026-12 2027-01」ならその月だけを公式の月次データから取る（130秒あける。1つの月は1日1回まで）"""
import sys, glob, json, lzma, re, subprocess, zipfile, io, csv, time, base64; sys.path[:0] = ["frame/lab", "."]
from wide import n, get
a = open("frame/lab/kg_months.txt").read().split(); d = "wide"
if a[0] == "取る":
    d = "kgnew"
    for i, m in enumerate(a[1:]):
        if i: time.sleep(130)
        print("文字 取得", m, len(get("month:" + m, d)), flush=True)
RC = ["レース名", "芝ダート区分", "回り", "距離", "馬場", "条件", "1着賞金(円)"]
HC = ["馬番", "馬名", "生年月日", "性", "齢", "騎手所属", "調教師", "調教師所属", "着順", "タイム", "人気", "全成績"]
key = lambda r: "|".join([n(r["競走年月日"]).replace("/", "").replace("-", ""), n(r["競馬場"]), str(int(n(r["レース番号"]) or 0))]); R = {}; H = {}; seen = set()
for f in sorted(glob.glob(d + "/m-*.zip")):
    zz = zipfile.ZipFile(f)
    for m in zz.namelist():
        low = m.lower()
        if "racelist" not in low and "horselist" not in low: continue
        t = zz.read(m)
        for enc in ("utf-8-sig", "cp932"):
            try: s = t.decode(enc); break
            except UnicodeDecodeError: pass
        for r in csv.DictReader(io.StringIO(s)):
            if "帯広" in n(r["競馬場"]): continue
            k = key(r)
            if "racelist" in low: R[k] = [n(r.get(c)) for c in RC] + [[x for x in (n(r.get(f"コーナー通過順{i}")) for i in range(1, 9)) if x]]
            elif (k, n(r["馬番"]), n(r["馬名"])) not in seen: seen.add((k, n(r["馬番"]), n(r["馬名"]))); H.setdefault(k, []).append([n(r.get(c)) for c in HC])
D = dict(RC=RC + ["コーナー"], HC=HC, race=R, hs=H); b = lzma.compress(json.dumps(D, ensure_ascii=False, separators=(",", ":")).encode(), preset=6); open("/tmp/kgall.xz", "wb").write(b)
print("文字 レース", len(R), "行", len(seen), min(R), max(R), "大きさ", len(b), flush=True)
js = """import{randomBytes,createCipheriv,publicEncrypt}from'node:crypto';import{readFileSync}from'node:fs';
const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),d=Buffer.concat([c.update(readFileSync('/tmp/kgall.xz')),c.final(),c.getAuthTag()]);const b=Buffer.concat([publicEncrypt(readFileSync('frame/lab/kgall.pem'),k),iv,d]).toString('base64');let o='';for(let i=0;i<b.length;i+=8000)o+='SEAL '+b.slice(i,i+8000)+'\\n';process.stdout.write(o);"""
r = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True); print(r.stdout); print(r.stderr[-500:])
