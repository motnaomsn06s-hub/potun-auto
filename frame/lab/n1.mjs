// 研究用：馬の詳細の7項目（中央と同じ並び）を南関の実データで作れるかを数える
import { load } from './load.mjs'; import { sec, corner } from '../form.mjs'; import { logistic, mean, dot } from '../stats.mjs';
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
const R = JSON.parse(gunzipSync(readFileSync('frame/lab/report_new.json.gz'))), J = R.next.form.jockeys, FW = R.next.form.w;
const races = load().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1), SPLIT = '2026-10-01';
const med = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; }, wet = g => /重|不良/.test(g || '') ? 'W' : 'G', clip = (v, a, b) => Math.min(b, Math.max(a, v));
const tot = {}; for (const r of races) for (const e of Object.values(r.entries)) if (e.place >= 1) { const t = sec(e.time); for (const k of [wet(r.going), 'A']) { const b = tot[`${r.venue}|${r.dist}|${k}`] ||= [[], []]; if (t > 30) b[0].push(t); if (e.last3f > 20) b[1].push(e.last3f); } }
const BASE = Object.fromEntries(Object.entries(tot).filter(([, b]) => b[0].length >= 80 && b[1].length >= 80).map(([k, b]) => [k, [med(b[0]), med(b[1]), b[0].length]]));
console.log('文字 レース', races.length, races[0].date, races.at(-1).date, '上がりの例', races.at(-1).entries && Object.values(races.at(-1).entries).slice(0, 2).map(e => [e.time, e.last3f, e.bw, e.pop].join('/')).join(' '));
console.log('文字 BASE', JSON.stringify(BASE)); console.log('文字 距離ごとの数', JSON.stringify(Object.fromEntries(Object.entries(tot).filter(([k]) => k.endsWith('A')).map(([k, b]) => [k, b[0].length]))));
const ms = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, pos = (k, n) => k == null || n < 2 ? null : (k - 1) / (n - 1), avg = v => { const q = v.filter(x => x != null && Number.isFinite(x)); return q.length ? mean(q) : null; }, best = v => { const q = v.filter(x => x != null && Number.isFinite(x)); return q.length ? Math.max(...q) : null; };
const rate = (rec, k0 = 8, p0 = .3) => { const n = rec ? rec.reduce((a, x) => a + x, 0) : 0; return n ? (rec[0] + rec[1] + rec[2] + k0 * p0) / (n + k0) : null; };
const wm = v => { const q = v.filter(x => x[0] != null && Number.isFinite(x[0])); return q.length ? q.reduce((a, x) => a + x[0] * x[1], 0) / q.reduce((a, x) => a + x[1], 0) : null; };
const GROUPS = { time: ['spB', 'spM'], agari: ['lfB', 'lfM'], dist: ['near', 'rd', 'gap'], prev: ['mg', 'pl'], front: ['st'], jockey: ['jr'], body: ['age', 'fem', 'bw', 'rest'] }, F = Object.values(GROUPS).flat();
const hist = {}, items = []; let day = null, waitq = [];
for (const r of races) {
  if (r.date !== day) { waitq.forEach(([n, x]) => (hist[n] ||= []).push(x)); waitq = []; day = r.date; }
  const es = Object.values(r.entries).filter(e => !/取消|除外/.test(e.out || ''));
  if (es.length >= 11 && es.some(e => e.place === 1)) {
    const X = es.map(e => {
      const rs = (hist[e.name] || []).filter(x => ms(x.d, r.date) <= 400).slice(-5).reverse(), w = x => .8 ** rs.indexOf(x) * Math.exp(-Math.abs(x.m - r.dist) / 800), g = f => wm(rs.map(x => [f(x), w(x)])), nr = rs.filter(x => Math.abs(x.m - r.dist) <= 200), l = rs[0];
      return { no: e.no, y: e.place >= 1 && e.place <= 3 ? 1 : 0, n: rs.length, f: { spB: best(rs.map(x => x.sp)), spM: avg(rs.map(x => x.sp)), lfB: best(rs.map(x => x.lf)), lfM: avg(rs.map(x => x.lf)), near: best(nr.map(x => x.b == null ? null : -Math.min(x.b, 5))), rd: rate(e.rec?.[2]), gap: l ? -Math.min(4, Math.abs(l.m - r.dist) / 200) : null, mg: g(x => x.b == null ? null : -Math.min(x.b, 5) / x.m * 1000), pl: g(x => -pos(x.p, x.f)), st: (v => v == null ? null : -v)(g(x => pos(x.s, x.f))), jr: J[e.jockey] ?? null, age: e.age ?? null, fem: e.sex ? +/牝/.test(e.sex) : null, bw: e.bw ?? null, rest: l ? Math.log(1 + ms(l.d, r.date)) : null } };
    });
    for (const k of F) { const v = X.map(x => x.f[k]).filter(x => x != null), m = v.length >= 3 ? mean(v) : null, s = m == null ? 0 : Math.sqrt(mean(v.map(x => (x - m) ** 2))); for (const x of X) x.f[k] = x.f[k] == null || !(s > 1e-6) ? null : clip((x.f[k] - m) / s, -3, 3); }
    items.push({ date: r.date, X });
  }
  const fin = es.filter(e => e.place >= 1), win = Math.min(...fin.map(e => sec(e.time)).filter(Boolean)), cs = r.corners?.length ? r.corners : [], a = corner(cs[0]);
  if (fin.length >= 5) for (const e of fin) { const t = sec(e.time), b = BASE[`${r.venue}|${r.dist}|${wet(r.going)}`] || BASE[`${r.venue}|${r.dist}|A`]; waitq.push([e.name, { d: r.date, m: r.dist, p: e.place, f: fin.length, b: t && Number.isFinite(win) ? t - win : null, s: cs.length > 1 ? a[e.no] ?? null : null, sp: b && t ? clip((b[0] - t) / r.dist * 1600, -8, 6) : null, lf: b && e.last3f ? clip(b[1] - e.last3f, -6, 4) : null }]); }
}
const from = races[0].date.slice(0, 4) + '-' + String(+races[0].date.slice(5, 7) + 3).padStart(2, '0'), use = items.filter(i => i.date >= from), A = use.filter(i => i.date < SPLIT), B = use.filter(i => i.date >= SPLIT);
console.log('文字 対象', use.length, 'A', A.length, 'B', B.length, 'から', from);
const W = {}; const show = (nm, S, P) => { const o = {}; for (const { X } of S) { const v = X.map(P), q = v.filter(x => x != null); if (q.length < 3) continue; const m = mean(q), s = Math.sqrt(mean(q.map(x => (x - m) ** 2))) || 1; X.forEach((x, i) => { if (v[i] == null) { (o.none ||= []).push(x.y); return; } const z = 50 + 10 * (v[i] - m) / s; (o[z >= 60 ? '60+' : z >= 55 ? '55' : z >= 45 ? '45' : z >= 40 ? '40' : '-40'] ||= []).push(x.y); }); } return nm + ' ' + ['60+', '55', '45', '40', '-40', 'none'].map(k => `${k}:${o[k] ? (100 * mean(o[k])).toFixed(1) + '%/' + o[k].length : '-'}`).join('  '); };
for (const [g, ks] of Object.entries(GROUPS)) {
  const fit = S => logistic(S.flatMap(i => i.X.filter(x => ks.some(k => x.f[k] != null)).map(x => [1, ...ks.map(k => x.f[k] ?? 0)])), S.flatMap(i => i.X.filter(x => ks.some(k => x.f[k] != null)).map(x => x.y))).slice(1);
  const wa = fit(A), wb = fit(B), wl = fit(use); W[g] = Object.fromEntries(ks.map((k, i) => [k, +wl[i].toFixed(3)]));
  console.log('文字', g, 'A', wa.map(v => v.toFixed(3)).join(','), 'B', wb.map(v => v.toFixed(3)).join(','), '全', JSON.stringify(W[g]));
  const P = w => x => ks.some(k => x.f[k] != null) ? ks.reduce((s, k, i) => s + w[i] * (x.f[k] ?? 0), 0) : null;
  console.log('文字  ', show('B(Aの重み)', B, P(wa)));
}
console.log('文字 近走なし', use.flatMap(i => i.X).filter(x => !x.n).length, '/', use.flatMap(i => i.X).length);
