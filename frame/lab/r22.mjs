// 大井 12/31 の3レースを、あとから入れたときの画面
import { gunzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'; import { boot, tab, end, nap } from './tab.mjs';
writeFileSync('shotodds/live/day-2026-12-31.json', gunzipSync(readFileSync('frame/lab/shot/today.gz'))); process.env.FILL = '1';
await boot({ 8502: ['fill-1231', '2027-01-01T07:40'] }); const b = await tab('2027-01-01T07:41:40+09:00');
await b.open(8502); console.log('文字 一覧', (await b.words()).replace(/\n/g, ' ').slice(0, 1500)); await b.full('F0', 0, 2600);
for (const n of [10, 11, 12]) { await b.open(8502, '#/race/' + encodeURIComponent(`20261231-大井-${n}`)); console.log('文字', n, (await b.words()).replace(/\n/g, ' ').slice(0, n === 10 ? 6000 : 700)); await b.full('F' + n, 0, 3000); }
await end();
