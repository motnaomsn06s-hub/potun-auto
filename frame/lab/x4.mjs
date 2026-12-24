// 決め終わったあとの1回だけ：後半（2026年10月〜）
import { load } from './load.mjs';
import { runReport } from '../verify.mjs';
import { axisReport } from '../axis.mjs';
const races = load(), rows = races.filter(r => r.waku).map(r => ({ id: r.id, date: r.date, pay: r.pay, waku: r.waku, horses: r.horses })), model = runReport(rows).model;
for (const min of [9, 11]) { const x = axisReport(races, model, '2026-10-01', min); console.log('==', min); for (const [n, s] of [['前半', x.a], ['後半', x.b]]) { console.log(n, '1番人気', JSON.stringify(s.fav)); for (const k of ['win', 'core']) { const { steps, ...o } = s[k]; console.log(n, k, JSON.stringify(o)); } console.log(n, 'top', JSON.stringify(s.top)); for (const g of ['high', 'mid', 'low']) console.log(n, g, JSON.stringify(s.grades[g])); for (const z of s.core.steps) console.log(n, '幅', JSON.stringify(z)); for (const q of s.frameBy) console.log(n, q.label, JSON.stringify(q.high), JSON.stringify(q.mid)); } if (min === 9) console.log('AXIS ' + JSON.stringify(x)); }
