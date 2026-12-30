import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8101: ['main', '2026-12-30T10:05'], 8102: ['main', '2026-12-30T15:41'], 8103: ['main', '2026-12-30T18:35'] });
const a = await tab('2026-12-30T10:05:40+09:00'), b = await tab('2026-12-30T15:41:40+09:00'), c = await tab('2026-12-30T18:35:40+09:00');
await a.open(8101); await a.full('A1'); await b.open(8102); await b.full('B1'); await c.open(8103); await c.full('C1');
await b.open(8102, rid(9)); await b.full('B2'); await a.open(8101, rid(5)); await a.full('A2'); await c.open(8103, rid(12)); await c.full('C2');
await c.open(8103, '#/pattern'); await c.full('C3'); await c.open(8103, '#/about'); await c.full('C4');
await b.open(8102, rid(9)); await b.tapOn(`document.querySelectorAll('.ob .ow')[1]`); await b.shot('B3'); await b.ev(`document.querySelector('.hp').scrollTop=420`); await nap(300); await b.shot('B4');
await end();
