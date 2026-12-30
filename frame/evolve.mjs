// 進化版の係数決めと検証。試すのは README の10だけ（結果を見る前に固定）。着順を使って決めるのは指数の重みだけで、前半だけを使う
import { judge, shape, upsetProb, pulls, materials, place, TYPES, MIN_FIELD } from './rules.mjs';
import { runners, winProbs, top3Probs } from './frame.mjs';
import { faults } from './dansou.mjs';
import { MODEL } from './model.mjs';
import { calib, verdictOf, GAPS } from './patterns.mjs';
import { fitForm, cornerCheck, recordIsBefore } from './form.mjs';
import { axisReport, chances, walkForm, powerReport, jockeyTable } from './axis.mjs';
import { power, formScores } from './ability.mjs';
import { boot, logistic, logit, sig, dot, loss, mean, ols } from './stats.mjs';
const r1 = v => v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10, r3 = v => v == null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000, clip = z => Math.max(-3, Math.min(3, z));
const quant = (v, q) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

// 前半のオッズ同士の対応だけで、複勝・馬連・ワイドの「ふつう」と荒れの星の区切りを決める（着順は使わない）
export function fitExtra(races, model) {
  const m = { ...model, place: [0, 0, 0], um: [0, 0, 0], wide: [0, 0, 0] }, X = { place: [], um: [], wide: [] }, Y = { place: [], um: [], wide: [] }, up = [];
  for (const r of races) {
    const hs = runners(r.horses); if (hs.length < MIN_FIELD) continue; const p = winProbs(hs), row = i => [1, Math.log(p[i]), Math.log(p[i]) ** 2]; up.push(upsetProb(hs, m));
    for (const h of materials(r.horses, null, {}, m)) if (h.ratio) { X.place.push(row(hs.findIndex(x => x.no === h.no))); Y.place.push(Math.log(h.ratio)); }
    for (const k of ['um', 'wide']) { const v = pulls(r.horses, { [k]: r[k] }, m); hs.forEach((h, i) => { if (v[h.no] != null) { X[k].push(row(i)); Y[k].push(v[h.no]); } }); }
  }
  const out = { ...m }; for (const k of ['place', 'um', 'wide']) if (X[k].length >= 500) out[k] = ols(X[k], Y[k]).map(v => Math.round(v * 1e4) / 1e4);
  if (Y.place.length >= 500) out.placeHot = Math.round(quant(Y.place.map((y, i) => Math.exp(y - dot(X.place[i], out.place))), .9) * 100) / 100;
  if (Y.um.length >= 500) out.pullHot = r3(quant(races.flatMap(r => runners(r.horses).length < MIN_FIELD ? [] : Object.values(pulls(r.horses, { um: r.um, wide: r.wide }, out))), .9));
  if (up.length >= 200) out.upset = [.2, .4, .6, .8].map(q => r3(quant(up, q)));
  return out;
}
export function evolveRows(items, model, form) {
  const out = [];
  for (const { race: r0, hist, jockeys } of items) {
    if (!r0.pay || !r0.waku) continue; const fs = model.axis?.form ? formScores(r0, hist, jockeys, model.axis.form) : null, r = fs ? { ...r0, horses: r0.horses.map(h => ({ ...h, fs: fs.get(h.no) || 0 })) } : r0;
    const hs = runners(r.horses); if (hs.length < MIN_FIELD || !r.pay || !Object.keys(r.pay).length || !r.waku || !Object.keys(r.waku).length) continue;
    const od = { waku: r.waku, um: r.um, wide: r.wide }, ps = chances(r.horses, od, model), j = judge(r.horses, od, null, model, ps && new Map(ps.map(x => [x.no, x.p]))); if (!j) continue;
    const t3 = top3Probs(winProbs(hs), ...model.top3), ix = form ? power(r, hist, { ...form, jockeys }) : null, iz = new Map(ix?.rows.map(x => [x.no, x]) || []), s = shape(hs, model), rank = new Map(faults(hs).horses.map(h => [h.no, h.rank])), mt = new Map(j.mats.map(h => [h.no, h]));
    const all = hs.map((h, i) => ({ no: h.no, t: t3[i], win: h.win, rank: rank.get(h.no), hit: h.place >= 1 && h.place <= 3 ? 1 : 0, yen: r.pay[h.no] || 0, pull: mt.get(h.no)?.pull ?? null, ratio: mt.get(h.no)?.ratio ?? null, z: iz.get(h.no)?.z ?? null, ir: iz.get(h.no)?.rank ?? null })), at = new Map(all.map(h => [h.no, h]));
    out.push({ id: r.id, date: r.date, venue: r.venue, type: j.main.type, gap: j.main.gap, level: j.level, ...at.get(j.main.pick.no), pickPlace: place(hs, j.main.pick.no), frameHit: hs.some(h => h.waku === j.main.waku && h.place >= 1 && h.place <= 2) ? 1 : 0, stars: s.stars, upset: all.filter(h => h.rank >= 4 && h.hit).length >= 2 ? 1 : 0, all });
  }
  return out;
}
// 選んだ馬の成績：レース単位で引き直して幅を出す
function group(rows, pick, cal) {
  const by = rows.map(r => pick(r).map(h => ({ hit: h.hit, e: cal(h.t), yen: h.yen }))).filter(v => v.length), all = by.flat(); if (!all.length) return { n: 0 };
  const diff = q => { const s = q.flat(); return 100 * (mean(s.map(o => o.hit)) - mean(s.map(o => o.e))); }, back = q => mean(q.flat().map(o => o.yen));
  return { n: all.length, hit: r1(100 * mean(all.map(o => o.hit))), base: r1(100 * mean(all.map(o => o.e))), diff: r1(diff(by)), diffCi: boot(by, diff).map(r1), back: r1(back(by)), backCi: boot(by, back).map(r1), frame: null };
}
// 単勝だけの目安に x を足すと、3着以内の当たり方が良くなるか
function adds(rows, f) {
  const by = rows.map(r => r.all.filter(h => f(h) != null).map(h => ({ y: h.hit, x: logit(h.t), z: clip(f(h)) }))).filter(v => v.length), flat = by.flat(); if (flat.length < 300) return { n: flat.length };
  const X = q => q.map(o => [1, o.x, o.x * o.x, o.z]), fit = q => logistic(X(q), q.map(o => o.y)), w = fit(flat), w0 = logistic(flat.map(o => [1, o.x, o.x * o.x]), flat.map(o => o.y));
  return { n: flat.length, races: by.length, coef: r3(w[3]), ci: boot(by, q => fit(q.flat())[3], 200).map(r3), gain: Math.round(1e5 * mean(flat.map(o => loss(o.y, sig(dot([1, o.x, o.x * o.x], w0))) - loss(o.y, sig(dot([1, o.x, o.x * o.x, o.z], w)))))) / 1e5 };
}
export const NEW_TESTS = [
  ['see', '「注目」のレースの優勢馬'], ['skip', '「見送り」（乖離0以下）の優勢馬'], ['pull', '馬連・ワイドの買われ方で、3着以内の当たり方が良くなるか'], ['hot', '異常レシオが基準以上の馬'],
  ['form', '指数で、3着以内の当たり方が良くなるか'], ['formMid', '指数1位で4番人気以下の馬'], ['above', '優勢馬が断層のすぐ上のとき'], ['pick', '優勢馬（見込みで選ぶ）'], ['buy', '馬連・ワイドで買われている馬'], ['buyMid', '馬連・ワイドで買われている4番人気以下の馬'],
];
const field = r => Object.values(r.entries || {}).filter(e => !/取消|除外/.test(e.out || '')).length;
const VENUE = ['浦和', '船橋', '大井', '川崎'], self = r => [r], when = f => r => f(r) ? [r] : [];
const PICKS = m => ({ see: when(r => r.level === 'see'), skip: when(r => r.gap <= 0), hot: r => r.all.filter(h => m.placeHot && h.ratio >= m.placeHot), formMid: r => r.all.filter(h => h.ir === 1 && h.rank >= 4), above: when(r => r.pickPlace?.above), pick: self, buy: r => r.all.filter(h => m.pullHot != null && h.pull >= m.pullHot), buyMid: r => r.all.filter(h => m.pullHot != null && h.pull >= m.pullHot && h.rank >= 4) });
export function verdictNew(x) {
  if (x.a?.ci || x.b?.ci) { const s = c => !c ? 0 : c[0] > 0 ? 1 : c[1] < 0 ? -1 : 0; return !x.a?.ci || !x.b?.ci ? 'short' : s(x.a.ci) && s(x.a.ci) === s(x.b.ci) ? s(x.a.ci) > 0 ? 'plus' : 'minus' : 'none'; }
  return verdictOf(x.a, x.b);
}
// races：toRow の形に venue, dist, going, corner, corners, entries, um, wide を足したもの。オッズのない月（近走用）も混ぜてよい
export function evolveReport(races, base, split = '2026-10-01') {
  const items = walkForm(races), A = items.filter(x => x.race.date < split), B = items.filter(x => x.race.date >= split), first = races.map(r => r.date).sort()[0], from = first && new Date(Date.parse(first) + 90 * 864e5).toISOString().slice(0, 10);
  const model = fitExtra(A.map(x => x.race), base || MODEL), rec = recordIsBefore(races), leak = rec.after > rec.before || rec.same > rec.before;
  if (leak) for (const x of items) x.race = { ...x.race, entries: Object.fromEntries(Object.entries(x.race.entries || {}).map(([k, e]) => [k, { ...e, rec: null }])) };
  const base1 = fitForm(A.filter(x => x.race.date >= from), '南関'), pw = powerReport(races, split), ax = axisReport(races, model, split), form = base1 && { ...base1, ...(pw ? { power: pw.first } : {}) };
  if (ax) model.axis = ax.first; const ra = evolveRows(A, model, form), rb = evolveRows(B, model, form); if (ra.length < 50 || rb.length < 50) return { model, form, rec, short: true, n: [ra.length, rb.length] };
  const cal = calib(ra), P = PICKS(model), both = pick => { const x = { all: group([...ra, ...rb], pick, cal), a: group(ra, pick, cal), b: group(rb, pick, cal) }; return { ...x, verdict: verdictOf(x.a, x.b) }; };
  const tests = Object.fromEntries(NEW_TESTS.map(([k]) => { const x = k === 'pull' ? { a: adds(ra, h => h.pull), b: adds(rb, h => h.pull) } : k === 'form' ? { a: adds(ra, h => h.z), b: adds(rb, h => h.z) } : both(P[k]); return [k, { ...x, verdict: verdictNew(x) }]; }));
  const rough = f => [1, 2, 3, 4, 5].map(i => { const s = f.filter(r => r.stars === i); return { n: s.length, upset: s.length ? r1(100 * mean(s.map(r => r.upset))) : null }; });
  if (ax) model.axis = { w: ax.w, form: ax.form };                 // 画面で使う重みは、全部の期間で決め直したもの。成績は上の前半・後半のもの
  return { model, axis: ax, form: form && { ...form, jockeys: jockeyTable(races), ...(pw ? { power: pw.w, score: { a: pw.a, b: pw.b } } : {}) }, rec, leak, n: ra.length + rb.length, from: ra[0].date, to: rb.at(-1).date, tests, stars: { a: rough(ra), b: rough(rb) }, corner: { a: cornerCheck(A.filter(x => x.race.date >= from && field(x.race) >= MIN_FIELD)), b: cornerCheck(B.filter(x => field(x.race) >= MIN_FIELD)) },
    types: TYPES.map(label => ({ label, ...both(when(r => r.type === label)) })), gaps: GAPS.map(([label, f]) => ({ label, ...both(when(f)) })), venues: VENUE.map(label => ({ label, ...both(when(r => r.venue === label)) })), levels: [['注目', 'see'], ['ふつう', 'normal'], ['見送り', 'skip']].map(([label, k]) => ({ label, ...both(when(r => r.level === k)) })) };
}
