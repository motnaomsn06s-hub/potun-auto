import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8102: ['main', '2026-12-30T15:41'], 8202: ['frame-review', '2026-12-30T15:41', 1], 8203: ['frame-review', '2026-12-30T18:35', 1] });
const b = await tab('2026-12-30T15:41:40+09:00'), c = await tab('2026-12-30T18:35:40+09:00');
await b.open(8102, rid(9)); await b.shot('P1'); await b.tapOn(`document.querySelectorAll('.ob .ow')[1]`); await nap(1500); await b.shot('P2'); await b.open(8102); await b.shot('P0');
await b.open(8202); await b.shot('Q0'); await b.open(8202, rid(9)); await b.shot('Q1'); await b.tapOn(`document.querySelectorAll('.ob .ow')[1]`); await nap(1500); await b.shot('Q2'); await b.ev(`document.querySelector('.hp').scrollTop=9999`); await nap(300); await b.shot('Q3');
await c.open(8203, rid(12)); await c.full('Q4', 0, 5600);
const s = await tab('2026-12-30T15:41:40+09:00', 360, 740); await s.open(8202, rid(9)); await s.shot('Q5');
await end();
