"""交流重賞の指数づくりの材料を、暗号化して手元へ渡す（kg1 と同じ中身。鍵だけ東京大賞典の動画用）（保存済みの月だけを読む。公式には取りに行かない）"""
import sys, glob, json, gzip, re, subprocess, collections, zipfile, io, csv; sys.path[:0] = ["frame/lab", "."]
from wide import n, tot
R, H, P = {}, [], {}
key = lambda r: (n(r["競走年月日"]).replace("/", "").replace("-", ""), n(r["競馬場"]), int(n(r["レース番号"]) or 0)); seen = set()
for f in sorted(glob.glob("wide/m-*.zip")):
    zz = zipfile.ZipFile(f)
    for m in zz.namelist():
        t = zz.read(m)
        for enc in ("utf-8-sig", "cp932"):
            try: s = t.decode(enc); break
            except UnicodeDecodeError: pass
        q = list(csv.DictReader(io.StringIO(s))); low = m.lower()
        if not q: continue
        for r in q:
            if "帯広" in n(r["競馬場"]): continue
            k = key(r)
            if "racelist" in low: R[k] = r
            elif "horselist" in low:
                u = (*k, n(r["馬番"]), n(r["馬名"]))
                if u not in seen: seen.add(u); H.append((k, r))
            else: P.setdefault(k, r)
print("文字 レース", len(R), "行", len(H), min(R)[0], max(R)[0], "列", list(H[0][1]), flush=True)
G = collections.defaultdict(list)
for k, h in H: G[k].append(h)
jra = lambda h: n(h["調教師所属"]).startswith("JRA")
pat = re.compile(r"(Jpn|JPN|jpn|G)\s*(I{1,3}|[123])"); txt = lambda k: n(R[k].get("レース名")) + " " + n(R[k].get("条件"))
two = {k for k, v in G.items() if k in R and sum(map(jra, v)) >= 2}; hit = {k for k in two if pat.search(txt(k)) or "重賞" in n(R[k].get("条件"))}
print("文字 交流", len(two), "重賞", len(hit), collections.Counter(k[0][:4] for k in hit), flush=True)
names = {(n(h["馬名"]), n(h["生年月日"])) for k in hit for h in G[k]}
run = {k for k, v in G.items() if k in R and any((n(h["馬名"]), n(h["生年月日"])) in names for h in v)} | two
RC = ["発走時刻", "競走種類名称", "レース名", "芝ダート区分", "回り", "距離", "天候", "馬場", "頭数", "条件", "1着賞金(円)", "上がり3F"] + [f"コーナー通過順{i}" for i in range(1, 9)]
HC = [c for c in H[0][1] if c not in ("競馬場", "競走年月日", "レース番号")]
race = {"|".join(map(str, k)): [n(R[k].get(c)) for c in RC] for k in run}; hs = {"|".join(map(str, k)): [[n(h.get(c)) for c in HC] for h in G[k]] for k in run}
J = collections.defaultdict(lambda: [0, 0, 0, 0.0])
for k, v in G.items():
    f = sum(n(h["着順"]).isdigit() for h in v)
    for h in v:
        p = n(h["着順"])
        if p.isdigit(): a = J[(n(h["騎手名"]), k[0][:6])]; a[0] += 1; a[1] += p == "1"; a[2] += int(p) <= 3; a[3] += min(1, 3 / f)
T = collections.defaultdict(lambda: [0, 0, 0.0])
for k, v in G.items():
    f = sum(n(h["着順"]).isdigit() for h in v)
    for h in v:
        p = n(h["着順"])
        if p.isdigit(): a = T[(n(h["調教師"]), n(h["調教師所属"]), k[0][:6])]; a[0] += 1; a[1] += int(p) <= 3; a[2] += min(1, 3 / f)
base = [[*k, n(R[k].get("距離")), n(R[k].get("回り")), n(R[k].get("馬場")), n(R[k].get("1着賞金(円)")), len(v), min([n(h["タイム"]).zfill(5) for h in v if n(h["着順"]) == "1"], default=""), n(R[k].get("上がり3F"))] for k, v in G.items() if k in R]
pay = {"|".join(map(str, k)): {a: n(b) for a, b in P[k].items() if n(b)} for k in two if k in P}
D = dict(RC=RC, HC=HC, hit=sorted("|".join(map(str, k)) for k in hit), two=sorted("|".join(map(str, k)) for k in two), race=race, hs=hs, tr=[[*k, *v] for k, v in T.items()], jk=[[*k, *v] for k, v in J.items()], base=base, pay=pay)
json.dump(D, open("/tmp/kg1.json", "w"), ensure_ascii=False, separators=(",", ":")); print("文字 走りのレース", len(run), "騎手", len(J), "基準", len(base))
js = """import{randomBytes,createCipheriv,publicEncrypt}from'node:crypto';import{readFileSync}from'node:fs';import{gzipSync}from'node:zlib';
const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),d=Buffer.concat([c.update(gzipSync(readFileSync('/tmp/kg1.json'),{level:9})),c.final(),c.getAuthTag()]);const b=Buffer.concat([publicEncrypt(readFileSync('frame/lab/q1.pem'),k),iv,d]).toString('base64');for(let i=0;i<b.length;i+=8000)console.log('SEAL '+b.slice(i,i+8000));console.log('文字 大きさ',b.length);"""
r = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True); print(r.stdout); print(r.stderr[-500:])
