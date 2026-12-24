// 枠連と単勝のズレ（純粋関数）。
//  1. 単勝オッズから1頭ごとの勝率を出し、2着までに入る組み合わせの確率を計算する
//  2. それを枠ごとに足して「単勝から見た枠の連対の見込み」にする
//  3. 枠連（枠複）オッズから「枠連で実際に支持されている割合」を出し、2と比べる
import { MODEL, GAP } from './model.mjs';
const num = v => Number.isFinite(v) && v >= 1;
export const runners = horses => (horses || []).filter(h => h && !h.scratched && num(h.win) && h.waku >= 1 && h.waku <= 8);

export function winProbs(hs) {
  const s = hs.reduce((a, h) => a + 1 / h.win, 0);
  return hs.map(h => 1 / h.win / s);
}
// i→j の順で1着・2着になる確率。2着争いは人気の差が縮むので指数 lambda を掛ける
export function exactaProbs(p, lambda) {
  const w = p.map(x => x ** lambda), W = w.reduce((a, x) => a + x, 0);
  return p.map((pi, i) => w.map((wj, j) => i === j ? 0 : pi * wj / (W - w[i])));
}
const key = (a, b) => a <= b ? `${a}-${b}` : `${b}-${a}`;
export function expectedFrames(hs, lambda) {
  const ex = exactaProbs(winProbs(hs), lambda), pairs = {}, frames = {};
  hs.forEach((a, i) => hs.forEach((b, j) => {
    if (i === j) return;
    const k = key(a.waku, b.waku), v = ex[i][j];
    pairs[k] = (pairs[k] || 0) + v;
    for (const w of new Set([a.waku, b.waku])) frames[w] = (frames[w] || 0) + v;
  }));
  return { pairs, frames };
}
// 枠複オッズ {"1-2": 12.3} → 組ごと・枠ごとの支持の割合。発売のない組は入れない
export function marketFrames(board, allowed) {
  const pairs = {}, frames = {};
  let s = 0;
  for (const [k, o] of Object.entries(board || {})) if (num(o) && (!allowed || k in allowed)) { pairs[k] = 1 / o; s += 1 / o; }
  if (!s) return null;
  for (const k in pairs) {
    pairs[k] /= s;
    for (const w of new Set(k.split('-'))) frames[w] = (frames[w] || 0) + pairs[k];
  }
  return { pairs, frames, sum: s };
}
// 3着以内の確率（単勝だけの目安）。i→j→k を全部足す
export function top3Probs(p, l2, l3) {
  const w2 = p.map(x => x ** l2), w3 = p.map(x => x ** l3), W2 = w2.reduce((a, x) => a + x, 0), W3 = w3.reduce((a, x) => a + x, 0);
  const out = p.map(() => 0), n = p.length;
  if (n <= 3) return p.map(() => 1);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (j === i) continue;
    const pij = p[i] * w2[j] / (W2 - w2[i]), d = W3 - w3[i] - w3[j];
    out[i] += pij; out[j] += pij;
    for (let k = 0; k < n; k++) if (k !== i && k !== j) out[k] += pij * w3[k] / d;
  }
  return out;
}
const dot = (x, w) => x.reduce((s, v, i) => s + v * w[i], 0);
export const biasRow = (E, n) => { const l = Math.log(E); return [1, l, l * l, n === 2 ? 1 : 0, n >= 3 ? 1 : 0]; };
export const sdRow = E => biasRow(E, 1).slice(0, 3);
// 枠ごとのズレ。ratio＝同じくらいの人気の枠の平均に対して枠連で何倍売れているか。z＝ふだんのばらつきの何個分か
export function frameGaps(horses, board, model = MODEL) {
  const hs = runners(horses), waku = [...new Set(hs.map(h => h.waku))];
  if (hs.length < 5 || waku.length < 4) return { ok: false, reason: 'few', frames: [] };
  const e = expectedFrames(hs, model.lambda), m = marketFrames(board, e.pairs);
  if (!m) return { ok: false, reason: 'noboard', frames: [] };
  // 取消馬のいる枠は、枠連の票が同じ枠の馬に残るので（代用）、ズレとして読まない
  const gone = new Set((horses || []).filter(h => h.scratched).map(h => h.waku));
  // 1枠1頭ずつなら枠連は馬連と同じ。組の数が足りない板（発売前・取得途中）は判定しない
  const need = Object.keys(e.pairs).length, have = Object.keys(m.pairs).length;
  if (have < need * 0.9) return { ok: false, reason: 'partial', frames: [], have, need };
  const frames = waku.sort((a, b) => a - b).map(w => {
    const own = hs.filter(h => h.waku === w).sort((a, b) => a.win - b.win), E = e.frames[w], M = m.frames[w] || 0;
    const raw = Math.log(Math.max(M, 1e-6) / E), mean = dot(biasRow(E, own.length), model.bias), sd = Math.max(dot(sdRow(E), model.sd), 0.05);
    const z = (raw - mean) / sd;
    return { waku: w, horses: own.map(h => h.no), expect: E * Math.exp(mean), market: M, ratio: Math.exp(raw - mean), z, sub: gone.has(w), sign: gone.has(w) ? null : z >= GAP ? 'up' : z <= -GAP ? 'down' : null };
  });
  return { ok: true, frames, have, need, single: waku.length === hs.length };
}
