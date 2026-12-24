import { load } from './load.mjs';
import { runReport } from '../verify.mjs';
import { axisReport } from '../axis.mjs';
const races = load(), rows = races.filter(r => r.waku).map(r => ({ id: r.id, date: r.date, pay: r.pay, waku: r.waku, horses: r.horses })), x = axisReport(races, runReport(rows).model);
for (const q of x.a.frameBy) for (const k of ['high', 'mid', 'low']) console.log(q.label, k, JSON.stringify(q[k]));   // 前半だけ
x.b = null; x.all = null; console.log('AXIS ' + JSON.stringify(x));
