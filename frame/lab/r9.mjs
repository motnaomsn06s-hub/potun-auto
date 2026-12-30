import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8202: ['frame-review', '2026-12-30T15:41', 1], 8203: ['frame-review', '2026-12-30T18:35', 1] });
const b = await tab('2026-12-30T15:41:40+09:00'), c = await tab('2026-12-30T18:35:40+09:00');
await b.open(8202); await b.full('N1'); await c.open(8203); await c.full('N2');
await b.open(8202, rid(9)); await b.full('N3'); await c.open(8203, rid(12)); await c.full('N4');
await b.open(8202); await b.tapOn(`document.querySelectorAll('.ob .ow')[1]`); await nap(1500); await b.shot('N5'); console.log('文字', await b.ev(`JSON.stringify([location.hash,!!document.querySelector('.hp'),history.length])`)); await b.ev(`document.querySelector('[data-m].nx1').click()`); await nap(300); await b.shot('N6'); await b.ev(`history.back()`); await nap(400); console.log('文字 戻る', await b.ev(`JSON.stringify([location.hash,!!document.querySelector('.hp'),document.querySelector('main').innerText.slice(0,30)])`));
await b.open(8202, rid(9)); await b.ev(`document.querySelector('[data-go=flow]').click()`); await nap(900); await b.shot('N7');
await end();
