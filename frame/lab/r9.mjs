import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8502: ['frame-review', '2026-12-30T15:41', 1], 8501: ['main', '2026-12-30T15:41'] });
const b = await tab('2026-12-30T15:41:40+09:00');
for (const [p, k] of [[8501, 'T1'], [8502, 'T2']]) { await b.open(p, rid(9)); await b.tapOn(`document.querySelectorAll('.ob .ow')[1]`); await nap(1500); await b.shot(k); await b.ev(`document.querySelector('.hp').scrollTop=300`); await nap(300); await b.shot(k + 'b'); }
await end();
