import { load } from './load.mjs';
import { toRow } from '../nar.mjs';
import { runReport } from '../verify.mjs';
import { axisReport } from '../axis.mjs';
const races = load(), rows = races.filter(r => r.waku).map(r => ({ id: r.id, date: r.date, pay: r.pay, waku: r.waku, horses: r.horses })), model = runReport(rows).model;
console.log(races.length, rows.length, JSON.stringify(model));
for (const min of [9, 11]) {
  const x = axisReport(races, model, '2026-10-01', min); console.log(`== ${min}頭以上 重み`, JSON.stringify(x.weights));
  // 後半（b）はここでは出さない。決め終わってから1回だけ見る
  console.log('1番人気', JSON.stringify(x.a.fav)); for (const k of ['win', 'frame', 'cliff', 'core']) { const { steps, ...o } = x.a[k]; console.log(k, JSON.stringify(o)); for (const s of steps) console.log('   ', JSON.stringify(s)); }
}
