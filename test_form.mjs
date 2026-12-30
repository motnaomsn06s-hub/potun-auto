// 指数・展開・進化版の検証の試験  node test_form.mjs
import assert from 'node:assert/strict';
import { corner, sec, showTime, runsOf, index, fourth, collect, fitForm, recordIsBefore, cornerCheck } from './frame/form.mjs';
import { judge, risky, pulls, upsetProb, place, lead, shape } from './frame/rules.mjs';
import { evolveReport, NEW_TESTS } from './frame/evolve.mjs';
import { expectedFrames, exactaProbs, winProbs, top3Probs } from './frame/frame.mjs';
import { MODEL } from './frame/model.mjs';
const sum = a => a.reduce((s, x) => s + x, 0), close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
assert.deepEqual(corner('(5,11),3,12-8,13'), { 5: 1.5, 11: 1.5, 3: 3, 12: 4, 8: 5, 13: 6 }); assert.deepEqual(corner('2・1・(3,*4)'), { 2: 1, 1: 2, 3: 3.5, 4: 3.5 }); assert.deepEqual(corner(''), {});
assert.deepEqual([sec('499'), sec('1277'), sec('1:27.7'), sec('2093'), showTime('1277'), showTime('499'), showTime('')], [49.9, 87.7, 87.7, 129.3, '1:27.7', '49.9', '―']);
// 公式の形のレースを作る。strength が強いほど前に来る。馬は200頭が何度も走る
let seed = 5; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd());
const W = [1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8], pool = Array.from({ length: 400 }, (_, i) => ({ name: '馬' + i, q: gauss() * .7, front: rnd(), rec: [0, 0, 0, 0] }));
const mmss = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
function make(days, per, start, { hidden = 0, upd = 'before' } = {}) {
  const out = []; for (let d = 0; d < days; d++) for (let k = 0; k < per; k++) {
    const date = new Date(Date.parse(start) + d * 864e5).toISOString().slice(0, 10), hs = []; while (hs.length < 12) { const h = pool[rnd() * 400 | 0]; if (!hs.includes(h) && !out.slice(-k || out.length).some(r => r.date === date && Object.values(r.entries).some(e => e.name === h.name))) hs.push(h); }
    const seen = hs.map(h => h.q + hidden * gauss()), ex = seen.map(q => Math.exp(q)), E = sum(ex), odds = Object.fromEntries(ex.map((x, i) => [i + 1, Math.max(1.1, Math.round(8 * E / x) / 10)])), run = hs.map((h, i) => ({ i, h, v: h.q + .9 * -Math.log(-Math.log(rnd() || 1e-9)) })).sort((a, b) => b.v - a.v), cs = hs.map((h, i) => [i + 1, h.front + .15 * gauss()]).sort((a, b) => a[1] - b[1]).map(x => x[0]).join(',');
    const entries = {}; run.forEach((x, p) => { const before = [...x.h.rec]; x.h.rec[Math.min(p, 3)]++; entries[x.i + 1] = { no: x.i + 1, waku: W[x.i], name: x.h.name, jockey: '騎手' + x.i, place: p + 1, time: mmss(88 + p * .3), last3f: 38 + p * .1, rec: [upd === 'before' ? before : [...x.h.rec], null, null], out: null }; });
    const hr = Object.values(entries).map(e => ({ ...e, win: odds[e.no], pmin: Math.max(1, odds[e.no] / 4), pmax: Math.max(1.1, odds[e.no] / 3) })), e = expectedFrames(hr, .65).pairs, p = winProbs(hr), x2 = exactaProbs(p, .65), um = {}; hr.forEach((a, i) => hr.forEach((b, j) => { if (i < j) um[`${a.no}-${b.no}`] = Math.max(1, Math.round(7.5 / (x2[i][j] + x2[j][i])) / 10); }));
    out.push({ id: `${date}-${k}`, date, venue: '大井', dist: 1400, going: '良', corners: [cs, cs], corner: cs, entries, horses: hr, waku: Object.fromEntries(Object.entries(e).map(([q, v]) => [q, Math.max(1, Math.round(7.5 / v * Math.exp(.15 * gauss())) / 10)])), um, pay: Object.fromEntries(run.slice(0, 3).map(x => [x.i + 1, Math.max(100, Math.round(odds[x.i + 1] * 25))])) });
  } return out;
}
const R = make(190, 4, '2026-05-01', { hidden: .8 }), last = R.at(-1), items = collect(R);
assert.deepEqual(items[0].hist, {}); for (const { race, hist } of items.slice(-20)) for (const v of Object.values(hist)) assert.ok(v.every(x => x.d < race.date));   // 当日以後の走りは使わない
assert.equal(runsOf(last).length, 12); assert.equal(runsOf(last).find(([n]) => n === last.horses.find(h => h.place === 1).name)[1].b, 0);
const c = recordIsBefore(R); assert.ok(c.before > 200 && c.after === 0, JSON.stringify(c)); const c2 = recordIsBefore(make(60, 4, '2026-05-01', { upd: 'after' })); assert.ok(c2.after > 100 && c2.before === 0, JSON.stringify(c2));
const f = fitForm(items.slice(200, 600), '試験'), ix = index(last, items.at(-1).hist, f); assert.equal(ix.rows.length, 12); close(sum(ix.rows.map(x => x.z)), 0, 1e-6); assert.equal(index(last, {}, { ...f, jockeys: {} })?.rows.every(x => x.n === 0) ?? true, true);
// 南関の近走がない馬と中央所属の馬は、同じ材料なら指数が上がる。新馬はそのまま
{ const h = items.at(-1).hist, no = String(ix.rows.at(-1).no), nm = last.entries[no].name, h2 = { ...h, [nm]: [] }, at = x => index({ ...last, entries: { ...last.entries, [no]: { ...last.entries[no], ...x } } }, h2, f).rows.find(y => y.no === +no), zero = at({ rec: [[0, 0, 0, 0], null, null] }), some = at({ rec: [[1, 1, 1, 3], null, null] }), jra = at({ rec: [[1, 1, 1, 3], null, null], trainer: 'JRA・a' });
  assert.ok(some.point > zero.point + 2 && jra.point > zero.point + 2 && some.point > jra.point); close(sum(index({ ...last, entries: last.entries }, h2, f).rows.map(x => x.z)), 0, 1e-6); }
const q = fourth(last, items.at(-1).hist); assert.equal(q.horses.length, 12); assert.ok(cornerCheck(items.slice(300)).rho > .5); assert.equal(fourth(last, {}), null);
// オッズどおりなら買われ方は0。1頭だけ馬連で多く売れると、その馬だけ上がる
const hs = last.horses, pl = pulls(hs, { um: last.um }); assert.equal(Object.keys(pl).length, 12); assert.ok(Object.values(pl).every(v => Math.abs(v) < .1)); const no = hs[3].no, hot = Object.fromEntries(Object.entries(last.um).map(([k, v]) => [k, k.split('-').includes(String(no)) ? v / 1.5 : v])), p2 = pulls(hs, { um: hot }); assert.equal(+Object.entries(p2).sort((a, b) => b[1] - a[1])[0][0], no); assert.deepEqual(pulls(hs, {}), {});
const u = upsetProb(hs); assert.ok(u > 0 && u < 1); { const n = 200000, p = winProbs(hs), o = p.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(3).map(x => x[1]), t = top3Probs(p, ...MODEL.top3); assert.ok(u <= sum(o.map(i => t[i])) / 2 + 1e-9); void n; }
const j = judge(hs, { waku: last.waku, um: last.um }); assert.ok(['see', 'normal', 'skip'].includes(j.level) && Number.isFinite(j.main.z) && j.main.expect > 0); assert.equal(j.level === 'skip', j.main.gap <= 0); assert.ok(place(hs, j.main.pick.no).text);
{ const odds = { win: Object.fromEntries(hs.map(h => [h.no, h.win])), waku: last.waku }, w = j.main.waku, up = { ...odds, waku: Object.fromEntries(Object.entries(last.waku).map(([k, v]) => [k, k.split('-').includes(String(w)) ? v / 1.4 : v])) }; assert.equal(lead(odds, up, hs, w).sign, 'up'); assert.equal(lead(odds, odds, hs, w).sign, null); assert.equal(lead({ win: {} }, up, hs, w), null); }
{ const w = hs.find(h => h.no === [...hs].sort((a, b) => a.win - b.win)[0].no).waku, cold = Object.fromEntries(Object.entries(last.waku).map(([k, v]) => [k, k.split('-').includes(String(w)) ? v * 2 : v])); assert.ok(risky(hs, cold).some(h => h.waku === w && h.fr < .9)); }
// 検証：単勝に読み違いのある世界では指数が効き、関係のないものは「効いた」にならない
const rep = evolveReport(R); assert.ok(NEW_TESTS.every(([k]) => rep.tests[k]?.verdict)); assert.equal(rep.tests.form.verdict, 'plus', JSON.stringify(rep.tests.form)); assert.notEqual(rep.tests.pull.verdict, 'plus'); assert.equal(rep.leak, false); assert.ok(rep.model.upset.every((x, i, a) => !i || x >= a[i - 1])); assert.ok(shape(hs, rep.model).stars >= 1);
console.log('指数・展開・検証: すべて通過');

// 馬の画面の7項目：速くて前の馬ほど点が高い。材料のない項目は null。能力指数の式には触らない
{
  const { abilities, ITEMS, speed, styleOf } = await import('./frame/ability.mjs'), { horseSheet } = await import('./frame/horse.mjs');
  const es = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, { no: i + 1, waku: 1 + (i >> 1), name: '試' + i, jockey: 'j' + i, sex: '牡', age: 4, kg: '56', bw: 480 + i, bwd: '+4', rec: [[1, 2, 3, 4], [0, 1, 0, 2], i % 3 ? [1, 0, 0, 3] : null] }]));
  const hist = Object.fromEntries(Object.values(es).slice(0, 11).map((e, i) => [e.name, [1, 2, 3].map(k => ({ d: `2026-1${k - 1}-05`, v: '大井', r: 5, m: 1200, g: '良', f: 12, p: i + 1, b: i * .3, s: i + 1, c: i + 1, l: i + 1, j: 'x', t: 74 + i * .3, h: 37.5 + i * .2, o: 3, n: 'C2' }))])), r = { date: '2026-12-28', dist: 1200, entries: es }, a = abilities(r, hist, { j0: .5, j1: .4, j2: .2, j3: .1 });
  assert.equal(ITEMS.length, 7); for (const k of ['time', 'agari', 'prev', 'front', 'jockey']) assert.ok(a[1].items[k] > 55, k); assert.ok(a[11].items.time < 45 && a[11].items.prev < 45); assert.equal(a[12].items.time, null); assert.equal(a[12].runs.length, 0); assert.equal(a[9].items.jockey, null); assert.equal(a[1].style, '逃げ'); assert.equal(a[11].style, '追込');
  assert.ok(Math.abs(speed({ v: '大井', m: 1200, g: '良', t: 74.4, h: 38 }).sp - 1.333) < .01); assert.equal(speed({ v: '大井', m: 1201, t: 74 }).sp, null); assert.notEqual(speed({ v: '船橋', m: 1200, g: '重', t: 76 }).sp, speed({ v: '船橋', m: 1200, g: '稍重', t: 76 }).sp);
  const old = abilities(r, Object.fromEntries(Object.entries(hist).map(([n, v]) => [n, v.map(({ t, h, o, n: _, ...x }) => x)])), {}); assert.equal(old[1].items.time, null); assert.ok(old[1].items.prev > 55);      // タイムを取り込む前の記録でも動く
  { // 南関の近走がない馬の「―」だけを、中央のダートから埋める。ほかの馬の点と能力指数は動かない
    const J = (x = {}) => ({ d: '2026-10-05', v: '中山', r: 3, m: 1200, sf: 'ダ', g: '良', f: 16, p: 2, b: .2, s: 2, c: 2, h: 36.8, t: 71.5, sp: .6, lf: .4, lv: 1, ...x }), go = away => abilities(r, hist, { j0: .5 }, away), good = go({ 試11: [J(), J({ d: '2026-08-01' })] }), bad = go({ 試11: [J({ p: 16, b: 4, sp: -5, lf: -4, s: 15, lv: 0 })] }), turf = go({ 試11: [J({ sf: '芝' })] });
    for (const k of ['time', 'agari', 'dist', 'prev', 'front']) { assert.ok(good[12].items[k] >= bad[12].items[k] && good[12].from[k], k); } assert.ok(good[12].items.time > bad[12].items.time + 3); assert.deepEqual(good[3], a0(3)); assert.equal(turf[12].items.time, null); assert.equal(turf[12].from, undefined); assert.equal(turf[12].away.length, 1); assert.equal(go({ 試11: [J({ d: '2026-12-28' })] })[12].away, undefined);
    function a0(no) { return abilities(r, hist, { j0: .5 })[no]; } const few = Object.fromEntries(Object.entries(hist).slice(0, 2)), all = Object.fromEntries(Object.values(es).slice(2).map((e, i) => [e.name, [J({ p: i + 1, b: i * .3, sp: 1 - i * .4 })]])), g = abilities(r, few, {}, all); assert.ok(g[3].items.time > g[12].items.time && g[1].items.time != null && !g[1].from);      // 交流重賞のように中央の馬が多いとき
    const t = horseSheet({ e: es[12], n: 12, cloth: '', ab: good[12] }); assert.ok(t.includes('<em>中央</em>') && t.includes('中央での近走') && t.includes('ダ1200') && !/undefined|NaN|null/.test(t)); assert.ok(horseSheet({ e: es[12], n: 12, cloth: '', ab: turf[12] }).includes('芝1200')); assert.ok(!horseSheet({ e: es[3], n: 12, cloth: '', ab: good[3] }).includes('中央')); }
  for (const [ab, no] of [[a, 1], [a, 12], [old, 3], [{}, 5]]) { const t = horseSheet({ e: es[no], n: 12, cloth: '', ix: null, ab: ab[no] || null }); assert.ok(t.includes(es[no].name) && !/undefined|NaN|null/.test(t)); }
  assert.ok(horseSheet({ e: { ...es[1], name: '<b>' }, n: 12, cloth: '', ab: a[1] }).includes('&lt;b&gt;')); console.log('馬の画面: 通過');
}
