import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8201: ['frame-review', '2026-12-30T10:05', 1], 8202: ['frame-review', '2026-12-30T15:41', 1], 8203: ['frame-review', '2026-12-30T18:35', 1] });
const b = await tab('2026-12-30T15:41:40+09:00'), c = await tab('2026-12-30T18:35:40+09:00'), a = await tab('2026-12-30T10:05:40+09:00');
await b.open(8202); await b.tapOn(`document.querySelectorAll('.ob .ow')[1]`); await nap(1500); await b.shot('N5'); console.log('文字', await b.ev(`JSON.stringify([location.hash,!!document.querySelector('.hp'),history.length])`)); await b.ev(`document.querySelector('[data-m].nx1').click()`); await nap(300); await b.shot('N6'); await b.ev(`history.back()`); await nap(400); console.log('文字 戻る', await b.ev(`JSON.stringify([location.hash,!!document.querySelector('.hp'),document.querySelector('main').innerText.slice(0,30)])`));
await b.open(8202, rid(9)); await b.shot('N7'); await b.ev(`document.querySelector('[data-go=axis]').click()`); await nap(1200); await b.shot('N8');
await c.open(8203, '#/pattern'); await c.full('N9'); await c.open(8203, '#/about'); await c.full('Na', 0, 3500);
await a.open(8201, rid(5)); await a.full('Nb', 0, 3500);
const s = await tab('2026-12-30T15:41:40+09:00', 360, 740); await s.open(8202, rid(9)); await s.shot('Nc'); await s.open(8202); await s.shot('Nd'); console.log('文字 はみ出し', await s.ev('document.documentElement.scrollWidth'));
await end();
