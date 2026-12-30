import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8402: ['frame-review', '2026-12-30T15:41', 1], 8403: ['frame-review', '2026-12-30T18:35', 1] });
const b = await tab('2026-12-30T15:41:40+09:00'), c = await tab('2026-12-30T18:35:40+09:00');
await b.open(8402, rid(9)); for (const [i, k] of [[1, 'S1'], [2, 'S2'], [0, 'S3']]) { await b.ev(`document.querySelectorAll('.ob .ow')[${i}].click()`); await nap(1300); await b.shot(k); if (i === 1) { await b.ev(`document.querySelector('.hp').scrollTop=330`); await nap(300); await b.shot('S1b'); } await b.ev(`document.querySelector('.hx').click()`); await nap(300); }
await c.open(8403, rid(12)); await c.ev(`document.querySelectorAll('.ob .ow')[3].click()`); await nap(1300); await c.shot('S4');
const s = await tab('2026-12-30T15:41:40+09:00', 360, 740); await s.open(8402, rid(9)); await s.ev(`document.querySelectorAll('.ob .ow')[1].click()`); await nap(1300); await s.shot('S5');
await end();
