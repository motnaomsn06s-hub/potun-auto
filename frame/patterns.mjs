// 型ごとの成績（決めごとは README。結果を見る前に固定）
import { judge, shape, TYPES, MIN_FIELD } from './rules.mjs';
import { runners, winProbs, top3Probs } from './frame.mjs';
import { MODEL } from './model.mjs';
import { boot, logistic, logit, sig, dot, mean } from './stats.mjs';
const r1 = v => v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;

export function patternRows(races) {
  const out = [];
  for (const r of races) {
    const hs = runners(r.horses); if (hs.length < MIN_FIELD || !r.pay || !Object.keys(r.pay).length || !r.waku) continue;
    const j = judge(r.horses, r.waku, r.base); if (!j) continue;
    const t3 = top3Probs(winProbs(hs), ...MODEL.top3), at = new Map(hs.map((h, i) => [h.no, { t: t3[i], hit: h.place >= 1 && h.place <= 3 ? 1 : 0, yen: r.pay[h.no] || 0 }])), p = at.get(j.main.pick.no), s = shape(hs);
    const upset = j.mats.filter(h => h.rank >= 4 && at.get(h.no).hit).length >= 2 ? 1 : 0;
    out.push({ id: r.id, date: r.date, type: j.main.type, gap: j.main.gap, ...p, win: j.main.pick.win, frameHit: hs.some(h => h.waku === j.main.waku && h.place >= 1 && h.place <= 2) ? 1 : 0, stars: s.stars, label: s.label, upset, all: [...at.values()] });
  }
  return out;
}
export function calib(rows) {
  const flat = rows.flatMap(r => r.all), w = logistic(flat.map(h => [1, logit(h.t), logit(h.t) ** 2]), flat.map(h => h.hit));
  return t => { const x = logit(t); return sig(dot([1, x, x * x], w)); };
}
function group(rows, cal) {
  if (!rows.length) return { n: 0 };
  const diff = q => 100 * (mean(q.map(x => x.hit)) - mean(q.map(x => cal(x.t)))), back = q => mean(q.map(x => x.yen));
  return { n: rows.length, hit: r1(100 * mean(rows.map(x => x.hit))), base: r1(100 * mean(rows.map(x => cal(x.t)))), diff: r1(diff(rows)), diffCi: boot(rows, diff).map(r1), back: r1(back(rows)), backCi: boot(rows, back).map(r1), frame: r1(100 * mean(rows.map(x => x.frameHit))) };
}
export const GAPS = [['乖離 +1以上', r => r.gap >= 1], ['乖離なし', r => r.gap === 0], ['乖離 マイナス', r => r.gap < 0]];
export const STARS = ['一強', '二強', '三強', '混戦', '大混戦'];
export function patternReport(races, split = '2026-10-01') {
  const rows = patternRows(races), A = rows.filter(r => r.date < split), B = rows.filter(r => r.date >= split);
  if (A.length < 50 || B.length < 50) return { n: rows.length, short: true };
  const cal = calib(A), both = f => { const a = group(A.filter(f), cal), b = group(B.filter(f), cal), all = group(rows.filter(f), cal); return { all, a, b, verdict: verdictOf(a, b) }; };
  return { n: rows.length, from: rows[0].date, to: rows.at(-1).date, types: TYPES.map(t => ({ label: t, ...both(r => r.type === t) })), gaps: GAPS.map(([label, f]) => ({ label, ...both(f) })), total: both(() => true),
    stars: STARS.map((label, i) => { const f = q => { const s = q.filter(r => r.stars === i + 1); return { n: s.length, upset: s.length ? r1(100 * mean(s.map(r => r.upset))) : null }; }; return { label, a: f(A), b: f(B) }; }) };
}
// 良い＝前半も後半も目安を上回り幅が0をまたがない。買い＝さらに両方で回収の下限が100を超える
export function verdictOf(a, b) {
  if (!(a.n >= 30 && b.n >= 30)) return 'short';
  const s = x => x.diffCi[0] > 0 ? 1 : x.diffCi[1] < 0 ? -1 : 0;
  if (s(a) > 0 && s(b) > 0) return a.backCi[0] > 100 && b.backCi[0] > 100 ? 'buy' : 'plus';
  return s(a) < 0 && s(b) < 0 ? 'minus' : 'none';
}
