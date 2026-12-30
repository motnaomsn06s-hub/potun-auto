// 本番に入れたあとの確認：開催日の1回分だけ読む
const r = await fetch('https://potun-auto.onrender.com/api/frame/day'), j = await r.json(); const q = Object.values(j.races || {});
console.log('文字', r.status, j.version, j.date, JSON.stringify(j.dates), q.length, j.error || 'なし', j.now);
for (const x of q) { const e = Object.values(x.entries), f = e.map(h => h.fs).filter(v => typeof v === 'number'); console.log('文字', x.no + 'R', x.post, e.length + '頭', '近走の分', f.length, f.length ? [Math.min(...f), Math.max(...f)].join('〜') : '', '記録', x.snaps.length, '規則', x.call?.rule); }
await new Promise(f => process.stdout.write('\n', f));
