// 朝の点検：今日の開催を1回だけ読み、手元で該当馬を数える
import { gzipSync } from 'node:zlib'; const t0 = Date.now(), r = await fetch('https://potun-auto.onrender.com/api/frame/day'), j = await r.json(), q = Object.values(j.races || {});
console.log('文字', r.status, j.version, j.date, q.length, 'エラー', j.error || 'なし', j.now, '出馬表', j.race_ok, 'オッズ', j.odds_ok, '秒', (Date.now() - t0) / 1000); for (const x of q) console.log('文字', x.venue, x.no + 'R', x.post, Object.keys(x.entries || {}).length + '頭', x.dist, x.name);
const b = gzipSync(JSON.stringify(j)).toString('base64'); for (let i = 0; i < b.length; i += 8000) console.log('PNG today ' + b.slice(i, i + 8000)); await new Promise(f => process.stdout.write('\n', f));
