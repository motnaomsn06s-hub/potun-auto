// 馬の詳細に出す7項目（純粋関数）。中央版の馬の画面と同じ項目と並びを、南関の近走から計算する。オッズは使わない。能力指数もここで作る
import { features, relative, index } from './form.mjs';
import { mean, dot } from './stats.mjs';
export const ITEMS = [['time', 'タイム'], ['agari', '上がり'], ['dist', '距離適性'], ['prev', '近走内容'], ['front', '先行力'], ['jockey', '騎手'], ['body', '馬体・年齢']];
// 標準のタイムと上がり3F（秒）：場と距離ごとの、完走馬のまん中の値。[良・稍重, 重・不良]。2025年7月〜2026年12月25日の南関4,936レース
export const BASE = {
  浦和: { 800: [[48.9, 36.2], [48.7, 36]], 1300: [[86, 39.8], [85.4, 39.7]], 1400: [[91.4, 39.7], [91, 39.5]], 1500: [[98.2, 39.7], [97.9, 39.4]], 2000: [[134.4, 40.5], [133.9, 40.3]] },
  船橋: { 1000: [[62.6, 38.3], [63.2, 38.8]], 1200: [[76.9, 39.4], [77.6, 39.9]], 1500: [[99.7, 40.4], [100.2, 40.7]], 1600: [[105.1, 40.2], [105.5, 40.5]], 1700: [[110.9, 40], [111.5, 40.7]], 1800: [[118.9, 40.3], [119.5, 41.1]], 2200: [[148.5, 41.3], [149.6, 41.4]] },
  大井: { 1000: [[61.3, 37], [61.3, 37]], 1200: [[75.4, 38.6], [75.6, 38.9]], 1400: [[89.5, 39.2], [89.7, 39.3]], 1600: [[104.8, 40.3], [104.9, 40.6]], 1650: [[107.2, 40.5], [107.1, 40.7]], 1800: [[117.1, 39.4], [117.2, 39.7]], 2000: [[130.9, 39.9], [131.4, 40.5]], 2400: [[161.1, 40.2], [162.1, 41.8]] },
  川崎: { 900: [[56.4, 38.2], [56.6, 38.4]], 1400: [[93.9, 41], [94.5, 41.5]], 1500: [[99, 41.2], [99.6, 41.4]], 1600: [[106, 40.5], [106.7, 40.8]], 2000: [[136.7, 41.4], [137.8, 42.1]], 2100: [[140.9, 40.3], [140.9, 40.3]] },
};
// 項目の中の重み。2025年10月〜2026年12月の11頭以上2,835レースで、3着以内に来たかから決めた。
// 9月までで決めた重みを10月からの522レースで確かめると、どの項目も点の高い馬ほど3着以内が多かった（例：タイム60以上は51%、40未満は6%）
export const PARTS = { time: { spB: .079, spM: .857 }, agari: { lfB: .036, lfM: .522 }, dist: { near: .527, rd: .473, gap: .042 }, prev: { mg: .411, pl: .646 }, front: { st: .483 }, jockey: { jr: .612 }, body: { age: -.25, fem: -.137, bw: .197, rest: .14 } };
const KEYS = Object.values(PARTS).flatMap(Object.keys), clip = (v, a, b) => Math.min(b, Math.max(a, v)), nums = a => a.filter(x => x != null && Number.isFinite(x)), avg = a => (a = nums(a)).length ? mean(a) : null, best = a => (a = nums(a)).length ? Math.max(...a) : null;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
// 1走ごとの、標準との差（速いほど＋）。sp＝タイム（1600mに直した秒）、lf＝上がり3F
export function speed(x) {
  const b = BASE[x.v]?.[x.m]?.[/重|不良/.test(x.g || '') && x.g !== '稍重' ? 1 : 0]; if (!b) return { ...x, sp: null, lf: null };
  return { ...x, sp: x.t ? clip((b[0] - x.t) / x.m * 1600, -8, 6) : null, lf: x.h ? clip(b[1] - x.h, -6, 4) : null };
}
// 脚質：最初のコーナーの位置から
export function styleOf(runs) {
  const q = runs.filter(x => x.s != null && x.f > 1); if (!q.length) return null; const led = q.filter(x => x.s <= 1.5).length, m = mean(q.map(x => x.s / x.f));
  return led * 2 >= q.length ? '逃げ' : m <= .4 ? '先行' : m <= .7 ? '差し' : '追込';
}
const spread = (list, get, set) => {                              // 同じレースの中での偏り（平均0・ばらつき1）
  const v = nums(list.map(get)), m = v.length >= 3 ? mean(v) : null, s = m == null ? 0 : Math.sqrt(mean(v.map(x => (x - m) ** 2)));
  for (const x of list) { const q = get(x); set(x, q == null || !(s > 1e-6) ? null : clip((q - m) / s, -3, 3)); }
};
// 1頭ごとの材料と、同じレースの中での偏り z。軸馬の見込み・能力指数・7項目は、どれもここから作る（サーバー側の同じ計算は frame_form.py）
export function formZ(r, history, jockeys = {}) {
  const by = new Map(Object.values(r.entries || {}).map(e => [e.no, e])), list = features(r, history, jockeys).map(f => {
    const e = by.get(f.no), runs = f.runs.map(speed), l = runs[0], near = runs.filter(x => x.m && Math.abs(x.m - r.dist) <= 200), jra = /^JRA/.test(f.trainer);
    return { no: f.no, f, runs, first: !jra && !f.n && f.total ? 1 : 0, jra: jra ? 1 : 0, z: {}, raw: { spB: best(runs.map(x => x.sp)), spM: avg(runs.map(x => x.sp)), lfB: best(runs.map(x => x.lf)), lfM: avg(runs.map(x => x.lf)), near: best(near.map(x => x.b == null ? null : -Math.min(x.b, 5))), rd: f.raw[5], gap: l?.m ? -Math.min(4, Math.abs(l.m - r.dist) / 200) : null, mg: f.raw[0], pl: f.raw[1], st: f.start == null ? null : -f.start, jr: f.raw[6], age: e.age ?? null, fem: e.sex ? +/牝/.test(e.sex) : null, bw: e.bw || null, rest: l ? Math.log(1 + days(l.d, r.date)) : null } };
  });
  for (const k of KEYS) spread(list, x => x.raw[k], (x, v) => { x.z[k] = v; });
  return list;
}
// 軸馬の見込みに足す、近走の分。オッズとは関係がないので、1頭1つの数字になる（w は集計の model.axis.form）
export const FORM_KEYS = [...KEYS, 'first', 'jra'], formRow = x => [...KEYS.map(k => x.z[k] ?? 0), x.first, x.jra];
export const formScores = (r, history, jockeys, w) => new Map(formZ(r, history, jockeys).map(x => [x.no, dot(formRow(x), w)]));
// 能力指数：近走の着順と着差・通算と当場と当距離の成績・騎手（form.mjs と同じ7つ）に、タイム・上がり・先行力・馬体と年齢を足したもの。オッズは使わない
export const MORE = ['spB', 'spM', 'lfB', 'lfM', 'st', 'age', 'fem', 'bw', 'rest', 'near'];
export function powerRows(r, history, jockeys = {}) { const list = formZ(r, history, jockeys), rel = relative(list.map(x => x.f)); return list.map((x, i) => ({ ...x, x: [1, ...rel[i], ...MORE.map(k => x.z[k] ?? 0), x.first, x.jra] })); }
export function power(r, history, fm) {
  if (!fm?.power) return index(r, history, fm);
  const list = powerRows(r, history, fm.jockeys); if (list.length < 5 || list.filter(x => x.f.raw.filter(v => v != null).length >= 2).length < Math.max(5, list.length * .6)) return null;
  const s = list.map(x => dot(x.x, fm.power)), m = mean(s), sd = Math.sqrt(mean(s.map(x => (x - m) ** 2))) || 1;
  const rows = list.map((x, i) => ({ ...x.f, score: s[i], z: (s[i] - m) / sd, point: Math.round(50 + 10 * (s[i] - m) / sd) })).sort((a, b) => b.score - a.score || a.no - b.no);
  rows.forEach((x, i) => { x.rank = i + 1; }); return { rows, n: list.length };
}
// 南関の走りだけでは出せない項目を、中央のダートでの近走から出す。中央の数字はそのまま使わず、過去の転入馬が南関で実際に出した数字に置き換える。
// 2025年7月〜2026年12月に中央から南関へ来た馬の、南関での最初の3走まで4,129走から決めた（芝での近走は、南関での走りとほとんど関係がなかったので使わない）
// 並びは [もとの値, 自分の値, タイム, クラス, 中央所属]。クラスは 未勝利0・1勝1・2勝2・3勝3・オープン4
// b（距離適性）は「近い距離でいちばん良かった1走」なので、1走ごとの予想に、3走のうちの最良と平均の差 0.57 を足してある
export const AWAY = { sp: [.608, 0, .351, .408, .807], lf: [.103, .183, .077, .134, .129], mg: [-.575, .224, .026, -.061, -.037], pl: [-.238, .256, 0, -.017, -.03], st: [.248, .355, 0, 0, .019], b: [-.349, .138, .058, -.127, -.153] };
export const OLD_AWAY = 400, dirt = x => x.sf === 'ダ';
export function awayRaw(r, e, runs) {
  const k = runs.filter(x => dirt(x) && x.d < r.date).slice(0, 5); if (!k.length || !r.dist) return null; const w = k.map((x, i) => .8 ** i * Math.exp(-Math.abs(x.m - r.dist) / 800)), jra = /^JRA/.test(e.trainer || '') ? 1 : 0;
  const me = f => { const q = k.map((x, i) => [f(x), w[i]]).filter(z => z[0] != null && Number.isFinite(z[0])); return q.length ? q.reduce((a, z) => a + z[0] * z[1], 0) / q.reduce((a, z) => a + z[1], 0) : null; }, pos = (v, n) => v == null || n < 2 ? null : (v - 1) / (n - 1);
  const sp = avg(k.map(x => x.sp)), lv = me(x => x.lv ?? 0), to = (c, own) => own == null || (c[2] && sp == null) ? null : c[0] + c[1] * own + c[2] * (sp ?? 0) + c[3] * lv + c[4] * jra, near = k.filter(x => Math.abs(x.m - r.dist) <= 200).map(x => to(AWAY.b, x.b == null ? null : -Math.min(x.b, 5)));
  const st = to(AWAY.st, me(x => pos(x.s, x.f)));
  return { spM: sp == null ? null : to(AWAY.sp, 0), lfM: to(AWAY.lf, avg(k.map(x => x.lf))), near: best(near), gap: -Math.min(4, Math.abs(k[0].m - r.dist) / 200), mg: to(AWAY.mg, me(x => x.b == null ? null : -Math.min(x.b, 5) / x.m * 1000)), pl: to(AWAY.pl, me(x => { const p = pos(x.p, x.f); return p == null ? null : -p; })), st: st == null ? null : -st };
}
// レース1つ → { 馬番: { items:{項目:点}, runs:[近い5走], style } }。点は50がこのレースの平均、材料のない項目は null
export function abilities(r, history, jockeys = {}, away = {}) {
  const list = formZ(r, history, jockeys), out = Object.fromEntries(list.map(x => [x.no, { items: {}, runs: x.runs, style: styleOf(x.runs) }]));
  for (const [g] of ITEMS) spread(list, x => { const q = Object.entries(PARTS[g]); return q.some(([k]) => x.z[k] != null) ? q.reduce((s, [k, w]) => s + w * (x.z[k] ?? 0), 0) : null; }, (x, v) => { out[x.no].items[g] = v == null ? null : Math.round(50 + 10 * v); });
  fill(r, list, out, away); return out;
}
// 「―」の項目だけを埋める。ほかの馬の点は動かさない。比べる相手は、そのレースの南関の走りがある馬（3頭より少ないときは、中央から出した馬も入れて比べる）
const FILL = ['time', 'agari', 'dist', 'prev', 'front'];
function fill(r, list, out, away) {
  const by = new Map(Object.values(r.entries || {}).map(e => [e.no, e])), raw = new Map();
  for (const x of list) { const e = by.get(x.no), v = away?.[e.name]?.filter(q => q.d < r.date) || []; if (v.length) out[x.no].away = v.slice(0, Math.max(0, 5 - x.runs.length)); if (v.length && !x.runs.length) { const q = awayRaw(r, e, v); if (q) raw.set(x.no, q); } }
  if (!raw.size) return; const val = (x, k) => raw.get(x.no)?.[k] ?? x.raw[k];
  const ruler = (own, all) => { const v = nums(own).length >= 3 ? nums(own) : nums(all); if (v.length < 3) return null; const m = mean(v), s = Math.sqrt(mean(v.map(q => (q - m) ** 2))); return s > 1e-6 ? [m, s] : null; }, on = (z, q) => z && q != null && Number.isFinite(q) ? clip((q - z[0]) / z[1], -3, 3) : null, home = list.filter(x => !raw.has(x.no));
  for (const g of FILL) {
    const keys = Object.entries(PARTS[g]), z = Object.fromEntries(keys.map(([k]) => [k, ruler(home.map(x => x.raw[k]), list.map(x => val(x, k)))])), sum = x => { const q = keys.map(([k, w]) => [on(z[k], val(x, k)), w]); return q.some(a => a[0] != null) ? q.reduce((s, a) => s + a[1] * (a[0] ?? 0), 0) : null; }, key = keys.map(k => k[0]).filter(k => k !== 'gap');
    const t = ruler(home.map(sum), list.map(sum));
    for (const x of list) if (out[x.no].items[g] == null && (raw.has(x.no) ? key.some(k => raw.get(x.no)[k] != null) : true)) { const v = on(t, sum(x)); if (v == null) continue; out[x.no].items[g] = Math.round(50 + 10 * v); if (raw.has(x.no)) (out[x.no].from ||= {})[g] = 1; }
  }
}
