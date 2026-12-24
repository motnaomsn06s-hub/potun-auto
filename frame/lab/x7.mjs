// 予測ペース（先行しそうな馬の数）が、実際の前半の速さと合うか。決め方は前半（〜9月）だけで選び、後半は1回
import { load } from './load.mjs'; import { collect, fourth, features, sec, corner } from '../form.mjs'; import { mean } from '../stats.mjs';
const med = v => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; }, rs = load(), items = collect(rs), out = [];
// 実際のペース：勝ち時計から勝ち馬の上がり3ハロンを引いた前半のタイム ÷ 上がり（200mあたり）。小さいほど前半が速い
const act = r => { const w = Object.values(r.entries).find(e => e.place === 1), t = w && sec(w.time); return t && w.last3f && r.dist > 800 ? ((t - w.last3f) / (r.dist - 600)) / (w.last3f / 600) : null; };
const grp = {}; for (const { race: r } of items) { const a = act(r); if (a) (grp[r.venue + r.dist] ||= []).push({ d: r.date, a }); }
for (const { race: r, hist } of items) {
  if (r.date < '2026-04-15') continue; const a = act(r), g = (grp[r.venue + r.dist] || []).filter(x => x.d <= '2026-09-30'), f = fourth(r, hist); if (!a || g.length < 25 || !f) continue;
  const v = g.map(x => x.a), rank = v.filter(x => x < a).length / v.length, st = features(r, hist).map(x => x.last).filter(x => x != null).sort((x, y) => x - y), z = corner(r.corner), n = Object.keys(z).length, lead = Object.values(r.entries).filter(e => z[e.no] && z[e.no] <= n / 4), y = lead.length ? mean(lead.map(e => e.place >= 1 && e.place <= 3 ? 1 : 0)) : null;
  out.push({ m: r.date.slice(0, 7), y: 1 - rank, lead: y, pace: null, front: st.filter(x => x <= .15).length, share: st.filter(x => x <= .15).length / f.n, top3: -mean(st.slice(0, 3)), top2: -mean(st.slice(0, 2)), top4: -mean(st.slice(0, 4)), n: f.n, dist: r.dist });
}
const rk = v => { const s = [...v].sort((a, b) => a - b), f = new Map(); s.forEach((x, i) => { const q = f.get(x) || [0, 0]; q[0] += i; q[1]++; f.set(x, q); }); return v.map(x => f.get(x)[0] / f.get(x)[1]); };
const cor = (a, b) => { const x = rk(a), y = rk(b), ma = mean(x), mb = mean(y); return mean(x.map((v, i) => (v - ma) * (y[i] - mb))) / Math.sqrt(mean(x.map(v => (v - ma) ** 2)) * mean(y.map(v => (v - mb) ** 2))); };
const A = out.filter(x => x.m <= '2026-09'), B = out.filter(x => x.m > '2026-09'), K = ['front', 'share', 'top3', 'top2', 'top4'];
const tab = (S, g) => ['H', 'M', 'S'].map(p => { const q = S.filter(x => g(x) === p), l = q.filter(x => x.lead != null); return `${p} ${q.length}R 前半が速かった(上位1/3) ${(mean(q.map(x => +(x.y >= 2 / 3))) * 100).toFixed(0)}% 遅かった ${(mean(q.map(x => +(x.y <= 1 / 3))) * 100).toFixed(0)}% 先団の3着内 ${(mean(l.map(x => x.lead)) * 100).toFixed(1)}%`; }).join(' | ');
console.log('前半', A.length, '後半', B.length); for (const k of K) console.log(k, '前半の順位相関', cor(A.map(x => x[k]), A.map(x => x.y)).toFixed(3));
const best = K.reduce((a, k) => cor(A.map(x => x[k]), A.map(x => x.y)) > cor(A.map(x => x[a]), A.map(x => x.y)) ? k : a, K[0]), s = A.map(x => x[best]).sort((a, b) => a - b), lo = s[Math.floor(s.length / 3)], hi = s[Math.floor(s.length * 2 / 3)], g = x => x[best] >= hi ? 'H' : x[best] < lo ? 'S' : 'M';
console.log('前半で選んだ材料', best, '区切り', lo, hi); console.log('新しい決め方 前半', tab(A, g));
const ci = r => 1.96 / Math.sqrt(B.length - 3); for (const k of new Set(['front', best])) { const r = cor(B.map(x => x[k]), B.map(x => x.y)); console.log('後半', k, r.toFixed(3), '±', ci(r).toFixed(3)); }
console.log('新しい決め方 後半', tab(B, g)); console.log('9頭以上 後半', tab(B.filter(x => x.n >= 11), g));
