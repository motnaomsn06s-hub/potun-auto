"""交流重賞（ダート）の出走馬と、その馬たちの地方での走りを、暗号化して手元へ渡す（保存済みの月だけを読む。公式には取りに行かない）"""
import sys, glob, json, gzip, re, subprocess, collections; sys.path[:0] = ["frame/lab", "."]
import wide
rs = wide.load(); print("文字 ファイル", len(glob.glob("wide/*.zip")), "行", len(rs), min(x["d"] for x in rs), max(x["d"] for x in rs))
seen = set(); q = []
for x in rs:
    k = (x["d"], x["v"], x["r"], x["no"])
    if k not in seen: seen.add(k); q.append(x)
G = collections.defaultdict(list)
for x in q: G[(x["d"], x["v"], x["r"])].append(x)
pat = re.compile(r"(Jpn|JPN|jpn|G)\s*(I{1,3}|Ⅰ|Ⅱ|Ⅲ|[123])")
hit = {k for k, v in G.items() if sum(x["tr"].startswith("JRA") for x in v) >= 2 and (pat.search(v[0]["rname"] + " " + v[0]["cond"]) or "重賞" in v[0]["cond"])}
alt = collections.Counter(v[0]["cond"] for k, v in G.items() if sum(x["tr"].startswith("JRA") for x in v) >= 2)
print("文字 重賞の候補", len(hit), "JRA2頭以上の条件", alt.most_common(12))
names = {(x["name"], x["born"]) for k in hit for x in G[k]}; extra = "リベイクフルシティ ジュンゴールド ホウオウルーレット ケンシレインボー フォーエバーヤング フィンガー セラフィックコール アウトレンジ ナンセイホワイト ノットリグレット ディクテオン イッテラッシャイ ジューンアヲニヨシ メルカントゥール アヤサンジョウタロ".split()
rows = [x for x in q if (x["name"], x["born"]) in names or x["name"] in extra or (x["d"], x["v"], x["r"]) in hit]
runs = {(x["d"], x["v"], x["r"]) for x in rows}; field = {"|".join(map(str, k)): [[x["name"], x["place"], x["time"], x["pop"], x["l3"]] for x in sorted(G[k], key=lambda x: x["place"] or 99)] for k in runs}
print("文字 行", len(rows), "レース", len(runs))
json.dump({"hit": sorted("|".join(map(str, k)) for k in hit), "rows": rows, "field": field}, open("/tmp/q1.json", "w"), ensure_ascii=False)
js = """import{randomBytes,createCipheriv,publicEncrypt}from'node:crypto';import{readFileSync}from'node:fs';import{gzipSync}from'node:zlib';
const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),d=Buffer.concat([c.update(gzipSync(readFileSync('/tmp/q1.json'),{level:9})),c.final(),c.getAuthTag()]);const b=Buffer.concat([publicEncrypt(readFileSync('frame/lab/q1.pem'),k),iv,d]).toString('base64');for(let i=0;i<b.length;i+=8000)console.log('SEAL '+b.slice(i,i+8000));console.log('文字 大きさ',b.length);"""
r = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True); print(r.stdout); print(r.stderr[-500:])
