// 公式の過去レースから、指数と4コーナーの予測を作る（純粋関数）。オッズは使わない
import { mean, dot, logistic } from './stats.mjs';
export const RUNS = 5, OLD = 400;                              // 使うのは近い5走、400日以内
// 公式のタイムは「1277」（1分27秒7）や「499」（49秒9）。「1:27.7」の形も読む
export const sec = s => { if (/^\d{3,5}$/.test(s || '')) { const v = s.padStart(4, '0'); return +v.slice(0, -3) * 60 + +v.slice(-3) / 10; } const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(s || ''); return m ? (+(m[1] || 0)) * 60 + +m[2] : null; };
export const showTime = s => { const t = sec(s); return t == null ? s || '―' : t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : t.toFixed(1); };
const r2 = v => v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100;
// 「(5,11),3,12-8」→ 馬番ごとの位置。かっこの中は並走なので同じ順位にする
export function corner(text) {
  const out = {}; let at = 0;
  for (const m of String(text || '').matchAll(/\(([^)]*)\)|\d+/g)) { const g = (m[1] ?? m[0]).match(/\d+/g) || []; g.forEach(x => { out[+x] ??= at + (g.length + 1) / 2; }); at += g.length; }
  return out;
}
// 終わった1レース → 馬ごとの1走 [[馬名, {…}]]
export function runsOf(r) {
  const es = Object.values(r.entries || {}).filter(e => e.place >= 1 && e.name); if (es.length < 5) return [];
  const win = Math.min(...es.map(e => sec(e.time)).filter(Boolean)), cs = r.corners?.length ? r.corners : r.corner ? [r.corner] : [], a = corner(cs[0]), z = corner(cs.at(-1)), l = es.map(e => e.last3f).filter(Boolean).sort((x, y) => x - y), n = es.length;
  return es.map(e => [e.name, { d: r.date, v: r.venue, r: r.no, m: r.dist, g: r.going || '', f: n, p: e.place, b: sec(e.time) && Number.isFinite(win) ? r2(sec(e.time) - win) : null, s: cs.length > 1 && a[e.no] ? r2(a[e.no]) : null, c: z[e.no] ? r2(z[e.no]) : null, l: e.last3f ? l.indexOf(e.last3f) + 1 : null, j: e.jockey || '', t: sec(e.time), h: e.last3f || null, o: e.pop || null, n: r.name || '' }]);
}
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const past = (runs, date) => (runs || []).filter(x => x.d < date && days(x.d, date) <= OLD).sort((a, b) => a.d < b.d ? 1 : -1).slice(0, RUNS);
const wm = v => { const q = v.filter(x => x[0] != null && Number.isFinite(x[0])); return q.length ? q.reduce((a, x) => a + x[0] * x[1], 0) / q.reduce((a, x) => a + x[1], 0) : null; };
const pos = (k, n) => k == null || n < 2 ? null : (k - 1) / (n - 1);     // 0＝先頭、1＝最後
const rate = (rec, k0 = 8, p0 = .3) => { const n = rec ? rec.reduce((a, x) => a + x, 0) : 0; return n ? (rec[0] + rec[1] + rec[2] + k0 * p0) / (n + k0) : null; };
export const PARTS = ['着差', '着順', '上がり', '通算', '当場', '当距離', '騎手'];
export function features(r, history, jockeys = {}) {
  return Object.values(r.entries || {}).filter(e => !/取消|除外/.test(e.out || '')).sort((a, b) => a.no - b.no).map(e => {
    const runs = past(history?.[e.name], r.date), w = x => .8 ** runs.indexOf(x) * Math.exp(-Math.abs((x.m || r.dist) - r.dist) / 800), g = f => wm(runs.map(x => [f(x), w(x)]));
    return { no: e.no, name: e.name, n: runs.length, trainer: e.trainer || '', total: (e.rec?.[0] || []).reduce((a, x) => a + x, 0), runs, raw: [g(x => x.b == null ? null : -Math.min(x.b, 5) / (x.m || 1400) * 1000), g(x => -pos(x.p, x.f)), g(x => x.l == null ? null : -pos(x.l, x.f)), rate(e.rec?.[0]), rate(e.rec?.[1]), rate(e.rec?.[2]), jockeys[e.jockey] ?? null],
      start: g(x => pos(x.s, x.f)), last: g(x => pos(x.c, x.f)) };
  });
}
// レースの中で比べる：材料のある馬どうしの平均と差。ない材料は0（ふつう）
export function relative(fs) {
  const M = PARTS.map((_, k) => { const v = fs.map(f => f.raw[k]).filter(x => x != null), m = v.length >= 3 ? mean(v) : null, s = m == null ? 0 : Math.sqrt(mean(v.map(x => (x - m) ** 2))); return [m, Math.max(s, 1e-3)]; });
  return fs.map(f => f.raw.map((x, k) => x == null || M[k][0] == null ? 0 : Math.max(-2.5, Math.min(2.5, (x - M[k][0]) / M[k][1]))));
}
// 南関の近走がない馬（新馬は別）と中央所属の馬は、南関の走りだけだと低く出すぎる。足りない分を、レース内のばらつきの何倍足すか（過去レースから。オッズは使わない）
export const LIFT = { first: .6, jra: .5 };
const lift = f => /^JRA/.test(f.trainer) ? LIFT.jra : !f.n && f.total ? LIFT.first : 0;
export const FORM = { source: '仮', w: [.35, .3, .15, .3, .15, .1, .3], jockeys: {} };
export function index(r, history, model = FORM) {
  const fs = features(r, history, model.jockeys); if (fs.length < 5) return null;
  const X = relative(fs), known = fs.filter(f => f.raw.filter(x => x != null).length >= 2).length; if (known < Math.max(5, fs.length * .6)) return null;
  const s0 = X.map(x => dot(x, model.w)), m0 = mean(s0), d0 = Math.sqrt(mean(s0.map(x => (x - m0) ** 2))) || 1, s = s0.map((x, i) => x + d0 * lift(fs[i])), m = mean(s), sd = Math.sqrt(mean(s.map(x => (x - m) ** 2))) || 1;
  const rows = fs.map((f, i) => ({ ...f, score: s[i], z: (s[i] - m) / sd, point: Math.round(50 + 10 * (s[i] - m) / sd), good: PARTS.map((p, k) => [p, X[i][k] * model.w[k]]).filter(x => x[1] > .15).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]) })).sort((a, b) => b.score - a.score || a.no - b.no);
  rows.forEach((x, i) => { x.rank = i + 1; }); return { rows, known, n: fs.length };
}
// 4コーナーの並び：近走の1つ目と最後のコーナーの位置から。材料のない馬はまん中に置く
export function fourth(r, history) {
  const fs = features(r, history), k = fs.filter(f => f.last != null).length; if (fs.length < 5 || k < Math.max(4, fs.length * .5)) return null;
  const horses = fs.map(f => ({ no: f.no, at: f.last == null ? .5 : .75 * f.last + .25 * (f.start ?? f.last), known: f.last != null, front: f.start != null && f.start <= .15 })), front = horses.filter(h => h.front).length;
  return { horses: horses.sort((a, b) => a.at - b.at || a.no - b.no), known: k, n: fs.length, front, pace: fs.filter(f => f.start != null).length < fs.length * .5 ? null : front >= 3 ? 'H' : front ? 'M' : 'S' };
}
// ---- 係数決めと検証（着順を使うのは前半だけ）
export function collect(races) {                                 // 日付順にたどり、その日より前の走りだけで材料を作る
  const hist = {}, out = []; let day = null, wait = [];
  for (const r of [...races].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1)) {
    if (r.date !== day) { wait.forEach(([n, x]) => (hist[n] ||= []).push(x)); wait = []; day = r.date; }
    const h = {}; for (const e of Object.values(r.entries || {})) if (hist[e.name]) h[e.name] = hist[e.name].slice(-8);
    out.push({ race: r, hist: h }); wait.push(...runsOf(r));
  }
  return out;
}
export function fitForm(items, source) {
  const cnt = {}, all = [0, 0]; for (const { race } of items) for (const e of Object.values(race.entries || {})) if (e.place >= 1 && e.jockey) { const c = cnt[e.jockey] ||= [0, 0]; c[0]++; all[0]++; if (e.place <= 3) { c[1]++; all[1]++; } }
  const p0 = all[1] / all[0], jockeys = Object.fromEntries(Object.entries(cnt).filter(([, c]) => c[0] >= 30).map(([k, c]) => [k, r2((c[1] + 30 * p0) / (c[0] + 30))]));
  const X = [], y = []; for (const { race, hist } of items) { const fs = features(race, hist, jockeys); if (fs.length < 8) continue; relative(fs).forEach((x, i) => { X.push([1, ...x]); y.push(race.entries[fs[i].no].place <= 3 && race.entries[fs[i].no].place >= 1 ? 1 : 0); }); }
  if (X.length < 1000) return null;
  return { source, w: logistic(X, y).slice(1).map(v => Math.round(Math.max(0, v) * 1000) / 1000), jockeys, n: X.length };
}
// 予測した並びと実際の最後のコーナーの順位相関
export function cornerCheck(items) {
  const rho = []; for (const { race, hist } of items) {
    const f = fourth(race, hist), z = corner(race.corner); if (!f) continue; const hs = f.horses.filter(h => z[h.no]); if (hs.length < 6) continue;
    const rk = (v, x) => v.filter(y => y < x).length + (v.filter(y => y === x).length + 1) / 2, A = hs.map(h => h.at), B = hs.map(h => z[h.no]), a = A.map(x => rk(A, x)), b = B.map(x => rk(B, x)), ma = mean(a), c = a.reduce((s, x, i) => s + (x - ma) * (b[i] - ma), 0), d = Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - ma) ** 2, 0)); if (d) rho.push(c / d);
  }
  return { n: rho.length, rho: r2(mean(rho)) };
}
// 成績の欄が「そのレースの前」の数字かを確かめる（後の数字なら、過去の検証に使うと答えを見たことになる）
export function recordIsBefore(races) {
  const by = {}; for (const r of [...races].sort((a, b) => a.date < b.date ? -1 : 1)) for (const e of Object.values(r.entries || {})) if (e.rec?.[0] && e.place >= 1) (by[e.name] ||= []).push({ place: e.place, t: e.rec[0] });
  const c = { before: 0, after: 0, same: 0, other: 0 }, k = p => Math.min(p, 4) - 1;
  for (const v of Object.values(by)) for (let i = 1; i < v.length; i++) { const d = v[i].t.map((x, j) => x - v[i - 1].t[j]); if (d.every(x => !x)) c.same++; else if (d.reduce((a, x) => a + x, 0) !== 1 || k(v[i].place) === k(v[i - 1].place)) c.other++; else if (d[k(v[i - 1].place)] === 1) c.before++; else if (d[k(v[i].place)] === 1) c.after++; }
  return c;
}
