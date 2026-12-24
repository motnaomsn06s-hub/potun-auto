// 検証（決めごとは README の「検証のやり方」。結果を見る前に固定した7つだけを計算する）
// races: [{ id, date, horses:[{no,waku,win,place(着順)}], waku:{'1-2':オッズ}, pay:{馬番:複勝払戻} }]
import { frameGaps, winProbs, top3Probs, expectedFrames, marketFrames, runners, biasRow, sdRow } from './frame.mjs';
import { faults } from './dansou.mjs';
import { MODEL, GAP } from './model.mjs';
import { boot, logistic, ols, logit, sig, dot, loss, mean, sum } from './stats.mjs';

const SHOW_MIN = 11;      // 係数は9頭以上のオッズから。成績として数えるのは、画面に出す11頭以上だけ
// 着順を使わずに、単勝→枠連の対応だけで係数を決める
export function fitModel(races, source) {
  const use = races.filter(r => r.waku && runners(r.horses).length >= 9);
  if (use.length < 100) return null;
  let best = null;
  for (let l = 0.5; l <= 1.001; l += 0.05) {
    let kl = 0;
    for (const r of use) { const e = expectedFrames(runners(r.horses), l), m = marketFrames(r.waku, e.pairs); if (m) for (const k in m.pairs) kl += m.pairs[k] * Math.log(m.pairs[k] / e.pairs[k]); }
    if (!best || kl < best.kl) best = { l, kl };
  }
  const X = [], y = [], S = [];
  for (const r of use) {
    const hs = runners(r.horses), e = expectedFrames(hs, best.l), m = marketFrames(r.waku, e.pairs); if (!m) continue;
    for (const w in m.frames) { const n = hs.filter(h => h.waku === Number(w)).length; X.push(biasRow(e.frames[w], n)); S.push(sdRow(e.frames[w])); y.push(Math.log(m.frames[w] / e.frames[w])); }
  }
  const has3 = X.some(x => x[4]), has2 = X.some(x => x[3]);
  const cols = [0, 1, 2, ...(has2 ? [3] : []), ...(has3 ? [4] : [])], b = ols(X.map(x => cols.map(c => x[c])), y), bias = [0, 0, 0, 0, 0];
  cols.forEach((c, i) => { bias[c] = b[i]; });
  const sd = ols(S, y.map((v, i) => Math.abs(v - dot(X[i], bias)) * 1.2533));
  return { ...MODEL, source: `${source}（${use.length}レース）`, lambda: Math.round(best.l * 100) / 100, bias, sd };
}

export function rowsOf(races, model = MODEL) {
  const out = [];
  for (const r of races) {
    const hs = runners(r.horses); if (hs.length < 9 || !r.pay || !Object.keys(r.pay).length) continue;   // 8頭以下は枠連と馬連が同じになるので分けて考える
    const g = frameGaps(hs, r.waku, model); if (!g.ok) continue;
    const f = faults(hs), p = winProbs(hs), t3 = top3Probs(p, ...model.top3), base = new Map(hs.map((h, i) => [h.no, t3[i]])), Z = new Map(g.frames.map(x => [x.waku, x]));
    const horses = f.horses.map((h, i) => {
      const fr = Z.get(h.waku);
      return { no: h.no, win: h.win, rank: h.rank, t: base.get(h.no), z: fr.z, lead: fr.horses[0] === h.no, hit: h.place >= 1 && h.place <= 3 ? 1 : 0, yen: r.pay[h.no] || 0,
        above: f.lines.some(l => l.after === h.rank), below: f.lines.some(l => l.after === h.rank - 1) };
    });
    out.push({ id: r.id, date: r.date, horses, frames: g.frames.map(x => ({ E: Math.min(x.expect, 0.999), z: x.z, hit: hs.some(h => h.waku === x.waku && h.place >= 1 && h.place <= 2) ? 1 : 0 })), lines: f.top });
  }
  return out;
}
const mid = h => h.rank >= 4 && h.win < 30;
const r1 = v => v == null ? null : Math.round(v * 10) / 10, r3 = v => v == null ? null : Math.round(v * 1000) / 1000;

// 単勝だけの目安に z を足すと当たり方が良くなるか
function adds(rows, pick) {
  const flat = rows.flatMap((r, i) => pick(r).map(o => ({ i, y: o.hit, x: logit(o.t), z: Math.max(-3, Math.min(3, o.z)) })));
  if (flat.length < 200) return { n: flat.length };
  const fit = s => logistic(s.map(o => [1, o.x, o.z]), s.map(o => o.y))[2];
  const w0 = logistic(flat.map(o => [1, o.x]), flat.map(o => o.y)), w1 = logistic(flat.map(o => [1, o.x, o.z]), flat.map(o => o.y));
  const by = rows.map(() => []); flat.forEach(o => by[o.i].push(o));
  const gain = by.map(s => sum(s.map(o => loss(o.y, sig(dot([1, o.x], w0))) - loss(o.y, sig(dot([1, o.x, o.z], w1))))));
  return { n: flat.length, races: rows.length, coef: r3(w1[2]), ci: boot(by, q => fit(q.flat()), 200).map(r3), gain: Math.round(mean(gain) * 1e5) / 1e5 };
}
// 条件に合う馬の、同じ単勝オッズの目安との差と複勝回収
function group(rows, cond, cal) {
  const by = rows.map(r => r.horses.filter(cond).map(h => ({ hit: h.hit, e: cal(h), yen: h.yen }))), all = by.flat();
  if (!all.length) return { n: 0 };
  const diff = q => { const s = q.flat(); return s.length ? 100 * (mean(s.map(o => o.hit)) - mean(s.map(o => o.e))) : NaN; }, back = q => { const s = q.flat(); return s.length ? mean(s.map(o => o.yen)) : NaN; };
  return { n: all.length, hit: r1(100 * mean(all.map(o => o.hit))), base: r1(100 * mean(all.map(o => o.e))), diff: r1(diff(by)), diffCi: boot(by, diff).map(r1), back: r1(back(by)), backCi: boot(by, back).map(r1) };
}
export function calibrate(rows) {
  const flat = rows.flatMap(r => r.horses), w = logistic(flat.map(h => [1, logit(h.t), logit(h.t) ** 2]), flat.map(h => h.hit));
  return h => { const x = logit(h.t); return sig(dot([1, x, x * x], w)); };
}
export const TESTS = [
  ['frame', '枠のズレで、2着以内に入る枠の当たり方が良くなるか'],
  ['all', '全部の馬：3着以内の当たり方が良くなるか'],
  ['mid', '4番人気以下（30倍未満）：3着以内の当たり方が良くなるか'],
  ['mark', '枠連で売れすぎの枠の中穴馬'],
  ['weak', '枠連で売れていない枠の1〜3番人気'],
  ['above', '断層のすぐ上の中穴馬'], ['below', '断層のすぐ下の中穴馬'],
  ['both', '枠連で売れすぎ＋断層のすぐ上の中穴馬'],
];
export function verify(rows, cal = calibrate(rows)) {
  return {
    races: rows.length, from: rows[0]?.date || null, to: rows.at(-1)?.date || null,
    frame: adds(rows, r => r.frames.map(f => ({ ...f, t: f.E }))),
    all: adds(rows, r => r.horses), mid: adds(rows, r => r.horses.filter(mid)),
    mark: group(rows, h => mid(h) && h.lead && h.z >= GAP, cal),
    weak: group(rows, h => h.rank <= 3 && h.z <= -GAP, cal),
    above: group(rows, h => mid(h) && h.above, cal), below: group(rows, h => mid(h) && h.below, cal),
    both: group(rows, h => mid(h) && h.lead && h.z >= GAP && h.above, cal),
    ref: group(rows, mid, cal),
    rough: [['3本以上', r => r.lines >= 3], ['2本', r => r.lines === 2], ['0〜1本', r => r.lines <= 1]].map(([label, f]) => {
      const s = rows.filter(f), up = s.map(r => [r.horses.filter(h => h.rank >= 4 && h.hit).length >= 2 ? 1 : 0]), fav = s.map(r => r.horses[0].hit);
      return { label, n: s.length, rough: s.length ? r1(100 * mean(up.flat())) : null, ci: s.length ? boot(up, q => 100 * mean(q.flat())).map(r1) : null, fav: r1(100 * mean(fav)) };
    }),
  };
}
// 合格＝前半と後半の両方で、同じ向きに区間が0をまたがない
export function verdict(a, b, key) {
  const ci = x => x[key]?.ci || x[key]?.diffCi, s = x => { const c = ci(x); return !c ? 0 : c[0] > 0 ? 1 : c[1] < 0 ? -1 : 0; };
  if (!ci(a) || !ci(b)) return 'short';
  return s(a) && s(a) === s(b) ? (s(a) > 0 ? 'plus' : 'minus') : 'none';
}
// 前半＝9月まで、後半＝10月から（結果を見る前に決めた区切り）。係数は前半のオッズだけで作る
export function runReport(rs, split = '2026-10-01', source = '南関') {
  const A = rs.filter(r => r.date < split), B = rs.filter(r => r.date >= split), m = fitModel(A, source);
  if (!m) return { reason: `前半（9月まで）の枠連オッズがあるレースが足りません（100レース以上必要）。` };
  const big = r => r.horses.length >= SHOW_MIN, a = rowsOf(A, m).filter(big), b = rowsOf(B, m).filter(big); if (b.length < 50) return { reason: '後半（10月以降）のレースが足りません（50レース以上必要）。' };
  const cal = calibrate(a); return { model: m, a: verify(a, cal), b: verify(b, cal) };
}
