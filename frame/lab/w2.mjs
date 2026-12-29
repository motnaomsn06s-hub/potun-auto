// 南関の過去レースを、画面と同じ計算（軸馬・注意・優勢・指数）つきの表にして渡す
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { load } from './load.mjs'; import { seal } from './enc.mjs';
import { MODEL } from '../model.mjs'; import { axisRows, axisOf } from '../axis.mjs'; import { risky, judge } from '../rules.mjs'; import { collect, index } from '../form.mjs'; import { sig, dot } from '../stats.mjs';
const last = {}, pend = [], kgOf = s => +(String(s || '').match(/[\d.]+/)?.[0]) || null, mkOf = s => String(s || '').match(/^[^\d]*/)[0]; let day = '';
const R = JSON.parse(gunzipSync(readFileSync('frame/lab/report_new.json.gz'))), M = { ...MODEL, ...R.model }, W = M.axis.w, out = [], sum = a => a ? a.reduce((x, y) => x + y, 0) : null;
for (const { race: r, hist } of collect(load())) {
  const pv = new Map(); for (const e of Object.values(r.entries || {})) { pv.set(e.no, last[e.name] || null); if (e.name) pend.push([e.name, r.date, kgOf(e.kg), e.bw || null]); }
  if (r.date !== day) { const keep = pend.splice(0, pend.length - Object.keys(r.entries || {}).length); keep.forEach(([a, ...b]) => { last[a] = b; }); for (const e of Object.values(r.entries || {})) pv.set(e.no, last[e.name] || null); day = r.date; }
  const paid = r.pay && Object.keys(r.pay).length; if (!r.waku || !paid) continue; let ax, rk, jd, rows, ix;
  try { rows = axisRows(r.horses, r.waku, M, 9); if (!rows) continue; ax = [...rows].map(x => ({ ...x, p: sig(dot(x.x, W)) })).sort((a, b) => b.p - a.p || a.rank - b.rank); rk = risky(r.horses, r.waku, M); jd = judge(r.horses, { waku: r.waku, um: r.um, wide: r.wide }, null, M); ix = index(r, hist, M.form || R.next?.form || undefined); } catch (e) { console.log('文字 失敗', r.id, e.message); continue; }
  const P = new Map(ax.map(x => [x.no, x])), I = new Map((ix?.rows || []).map(x => [x.no, x]));
  out.push({ i: r.id, d: r.date, m: r.dist, n: rows.length, nm: r.name, ax: ax[0].no, rk: rk.map(x => [x.no, +x.fr.toFixed(3), +x.z.toFixed(2)]), pk: jd?.main?.pick?.no, lv: jd?.level, ty: jd?.main?.type, h: Object.values(r.entries).filter(e => P.has(e.no)).map(e => { const p = P.get(e.no), q = I.get(e.no); return [e.no, e.waku, e.name, e.age, (e.trainer || '').split('・')[0], sum(e.rec?.[0]), sum(e.rec?.[1]), p.win, p.rank, e.place || 0, r.pay[e.no] || 0, p.x.map(v => +v.toFixed(4)), q?.point ?? null, q?.rank ?? null, q?.n ?? null, kgOf(e.kg), mkOf(e.kg), e.bw || null, String(e.bwd ?? ''), e.sex, pv.get(e.no), e.jockey]; }) });
}
console.log('文字 レース', out.length, out[0].d, out.at(-1).d, '指数の式', !!R.next?.form); seal({ W, out });
