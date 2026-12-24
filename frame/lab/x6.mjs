import { load } from './load.mjs'; import { collect, fourth, sec } from '../form.mjs'; import { readdirSync } from 'node:fs';
console.log(readdirSync(process.env.KEEP || 'keep').sort().join(' ')); const m = {};
for (const { race: r, hist } of collect(load())) { const k = m[r.date.slice(0, 7)] ||= { n: 0, time: 0, l3: 0, corner: 0, corners: 0, hist: 0, f: 0, pace: 0 }, w = Object.values(r.entries).find(e => e.place === 1), f = fourth(r, hist); k.n++; k.time += !!(w && sec(w.time)); k.l3 += !!w?.last3f; k.corner += !!r.corner; k.corners += (r.corners || []).length > 1; k.hist += Object.keys(hist).length > 4; k.f += !!f; k.pace += !!f?.pace; }
console.table(m);
