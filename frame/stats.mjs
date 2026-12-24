// 検証用の小さな統計（依存なし）
export const sum = a => a.reduce((s, x) => s + x, 0), mean = a => a.length ? sum(a) / a.length : null;
export const sig = z => 1 / (1 + Math.exp(-z)), logit = x => { const v = Math.min(Math.max(x, 1e-6), 1 - 1e-6); return Math.log(v / (1 - v)); };
export function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let q = i + 1; q < n; q++) if (Math.abs(M[q][i]) > Math.abs(M[p][i])) p = q;
    [M[i], M[p]] = [M[p], M[i]];
    for (let q = 0; q < n; q++) if (q !== i) { const f = M[q][i] / M[i][i]; for (let j = i; j <= n; j++) M[q][j] -= f * M[i][j]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
export function ols(X, y) {
  const k = X[0].length, A = Array.from({ length: k }, () => Array(k).fill(0)), b = Array(k).fill(0);
  X.forEach((x, r) => { for (let i = 0; i < k; i++) { b[i] += x[i] * y[r]; for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j]; } });
  return solve(A, b);
}
export function logistic(X, y, it = 30) {
  const k = X[0].length; let w = Array(k).fill(0);
  for (let t = 0; t < it; t++) {
    const g = Array(k).fill(0), H = Array.from({ length: k }, () => Array(k).fill(0));
    X.forEach((x, r) => { const m = sig(dot(x, w)), v = m * (1 - m); for (let i = 0; i < k; i++) { g[i] += (y[r] - m) * x[i]; for (let j = 0; j < k; j++) H[i][j] += v * x[i] * x[j]; } });
    const d = solve(H.map((r, i) => r.map((v, j) => v + (i === j ? 1e-9 : 0))), g); w = w.map((v, i) => v + d[i]);
    if (Math.max(...d.map(Math.abs)) < 1e-8) break;
  }
  return w;
}
export const dot = (x, w) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * w[i]; return s; };
export const loss = (y, p) => -(y ? Math.log(Math.max(p, 1e-9)) : Math.log(Math.max(1 - p, 1e-9)));
export function boot(xs, f, n = 1000, seed = 7) {
  let s = seed; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, v = [];
  for (let i = 0; i < n; i++) { const q = []; for (let j = 0; j < xs.length; j++) q.push(xs[rnd() * xs.length | 0]); const x = f(q); if (Number.isFinite(x)) v.push(x); }
  v.sort((a, b) => a - b); return v.length ? [v[v.length * .025 | 0], v[Math.min(v.length - 1, v.length * .975 | 0)]] : null;
}
