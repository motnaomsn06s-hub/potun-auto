// 今日の出馬表で、中央の印がついた能力値の見た目を確かめる（中央の数字は作り物）
import { gunzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'; import { boot, tab, end, nap } from './tab.mjs';
writeFileSync('shotodds/live/day-2026-12-31.json', gunzipSync(readFileSync('frame/lab/shot/today.gz'))); process.env.AWAY = JSON.stringify([['スターチューン', 2023, 'ダ'], ['タイキジュビリー', 2023, 'ダ'], ['テラシエスタ', 2023, 'ダ'], ['アメリカンジゴロ', 2023, '芝']]);
await boot({ 8502: ['frame-jra', '2026-12-31T07:41'] }); const b = await tab('2026-12-31T07:41:40+09:00'), id = '#/race/' + encodeURIComponent('20261231-大井-01');
await b.open(8502, id); console.log('文字', (await b.words()).slice(0, 300).replace(/\n/g, ' '));
for (const [n, k] of [['スターチューン', 'W1'], ['アメリカンジゴロ', 'W2']]) { console.log('文字', n, await b.tapOn(`[...document.querySelectorAll('.nm,.ow,[data-horse],button,a')].filter(e=>e.textContent.includes('${n}')).at(-1)`)); await nap(1500); await b.shot(k); for (const [i, y] of [[2, 620], [3, 1300]]) { await b.ev(`document.querySelector('.hp').scrollTop=${y}`); await nap(300); await b.shot(k + i); } console.log('文字', (await b.ev(`document.querySelector('.hp').innerText`) || '').replace(/\n/g, ' ')); await b.open(8502, id); }
await end();
