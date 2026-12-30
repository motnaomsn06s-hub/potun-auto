// 本番の相手側の鍵（公開してよいほう）と、入った頭数を1回だけ見る
const r = await fetch('https://potun-auto.onrender.com/api/frame/jra'), t = await r.text(); console.log('文字', r.status, t.slice(0, 600)); await new Promise(f => process.stdout.write('\n', f));
