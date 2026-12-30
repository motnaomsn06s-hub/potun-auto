import { boot, tab, rid, end, nap } from './tab.mjs';
await boot({ 8301: ['main', '2026-12-30T18:35'], 8302: ['frame-review', '2026-12-30T18:35'] });
const c = await tab('2026-12-30T18:35:40+09:00'); let bad = 0; const q = [];
for (const n of [1, 2, 4, 5, 6, 7, 9, 10, 11, 12]) { const g = async p => { await c.open(p, rid(n), 2200); return c.ev(`(()=>{const t=document.querySelector('#vd')?.innerText.replace(/\\s+/g,' ')||'';const b=t.split('候補枠の優勢の馬');const cmp=[...document.querySelectorAll('.sum')].map(x=>x.innerText.replace(/\\s+/g,' ')).join();return JSON.stringify([(b[0].match(/軸馬 \\S+ (\\d+ \\S+)/)||[])[1],(b[0].match(/(\\d+) % 3着内/)||[])[1],(b[1]||'').slice(0,30),(b[1]||'').match(/優勢の馬の結果 \\S+/)?.[0],cmp])})()`); }; const x = await g(8301), y = await g(8302); console.log('文字', n, x, '｜', y); }
await c.open(8302, rid(6)); await c.ev(`document.querySelector('[data-go=axis]').click()`); await nap(1200); await c.shot('R1');
await c.open(8302, '#/pattern'); console.log('文字', await c.ev(`[...document.querySelectorAll('section')].slice(0,2).map(s=>s.innerText.replace(/\\s+/g,' ')).join('／')`));
await end();
