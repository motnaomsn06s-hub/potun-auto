// 入れ替えのあとの確認：採点の記録、朝の一覧、1Rの近走（件数だけ）
const U = 'https://potun-auto.onrender.com/api/frame/', get = async p => (await fetch(U + p)).json(), nap = ms => new Promise(f => setTimeout(f, ms));
const s = await get('score'), n = (a, k) => a.filter(x => x[k]).length; console.log('文字 採点', s.rows.length, s.axes.length, '軸', n(s.axes, 'hit'), '優勢', n(s.rows, 'hit'), '12/30の軸', s.axes.filter(x => x.date === '2026-12-30' && x.hit).length, '/', s.axes.filter(x => x.date === '2026-12-30').length, '最初の日', s.rows.map(x => x.date).sort()[0]);
const p = await get('day?date=2026-12-30'), c = Object.values(p.races).filter(r => r.call); console.log('文字 12/30の結論', c.length, [...new Set(c.map(r => r.call.rule))].join()); const d = await get('day'); console.log('文字 今日', d.version, d.date, Object.keys(d.races).length, d.error || 'エラーなし', d.now, d.race_ok);
for (let i = 0; i < 2; i++) { const j = await get('form?id=' + encodeURIComponent('20261231-大井-01')); console.log('文字 1R', JSON.stringify(Object.entries(j.away || {}).map(([k, v]) => [k, v.length]))); await nap(15000); }
await new Promise(f => process.stdout.write('\n', f));
