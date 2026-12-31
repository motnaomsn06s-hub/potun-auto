// 大井 12/31 の3レースに足したオッズの動き
import { gunzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'; import { boot, tab, end, nap } from './tab.mjs';
writeFileSync('shotodds/live/day-2026-12-31.json', gunzipSync(readFileSync('frame/lab/shot/today.gz'))); process.env.FILL = '1';
await boot({ 8502: ['fill-1231', '2027-01-01T07:40'] }); const b = await tab('2027-01-01T07:41:40+09:00');
for (const n of [10, 11, 12]) { await b.open(8502, '#/race/' + encodeURIComponent(`20261231-大井-${n}`)); const w = (await b.words()).replace(/\n/g, ' '), i = w.indexOf('推移グラフ'); console.log('文字', n, w.slice(0, 160), '…', w.slice(i, i + 700)); await b.ev(`document.querySelectorAll('details').forEach(d => { if (/の動き/.test(d.textContent)) d.open = true; }); const h = [...document.querySelectorAll('h2')].find(x => x.textContent === '推移グラフ'); h.scrollIntoView(); scrollY`).then(async y => { console.log('幅', n, await b.ev('document.documentElement.scrollWidth + "/" + innerWidth')); await b.full('G' + n, y - 10, 1900); }); }
await end();
