// 軸馬：3着以内に来る見込みがいちばん高い1頭。読むのは単勝の支持・枠連とのズレ・オッズ断層だけ（芯）。
// 式の重みは前半（2026年9月まで）の南関の着順で決め、後半（10月から）で確かめる。結果を見る前に決めた手順は README。
import { runners, winProbs, top3Probs, frameGaps } from './frame.mjs';
import { faults } from './dansou.mjs';
import { MODEL } from './model.mjs';
import { logistic, logit, sig, dot, mean } from './stats.mjs';
export const AXIS_MIN = 11;                                      // 画面に出し、成績を数えるのは11頭以上（2026-12-25、本人の決定）
export const FIT_MIN = 9;                                        // 式の重みを決める材料は、これまでどおり9頭以上（重みは変えない）
export const HIGH = .85, MID = .7, BACK = -.07;                  // 自信あり＝見込み85%以上で、その馬の枠が枠連でも売れている（裏づけ）。70%未満は見送り
export const gradeOf = (p, frame) => p >= HIGH && frame > BACK ? 'high' : p >= MID ? 'mid' : 'low';
export const PARTS = ['base', 'win', 'win2', 'frame', 'down', 'up'];
const cap = v => Math.min(1.5, Math.max(0, v));
// 1頭ごとの材料。win＝単勝からの3着内の見込み、frame＝その馬の枠が枠連でどれだけ余計に売れているか（ln）、down／up＝すぐ下・すぐ上の馬とのオッズの開き（ln）
export function axisRows(horses, board, model = MODEL, min = AXIS_MIN) {
  const hs = runners(horses); if (hs.length < min) return null;
  const g = frameGaps(horses, board, model); if (!g.ok) return null;
  const t = top3Probs(winProbs(hs), ...model.top3), by = new Map(g.frames.map(f => [f.waku, f])), order = faults(hs).horses, at = new Map(order.map((h, i) => [h.no, i]));
  return hs.map((h, i) => {
    const k = at.get(h.no), f = by.get(h.waku), l = logit(t[i]), next = order[k + 1], prev = order[k - 1];
    return { no: h.no, waku: h.waku, name: h.name, win: h.win, pmin: h.pmin, pmax: h.pmax, rank: k + 1, base: t[i], ratio: f.ratio, sub: f.sub, down: next ? next.win / h.win : null, up: prev ? h.win / prev.win : null,
      x: [1, l, l * l * Math.sign(l), f.sub ? 0 : Math.max(-.7, Math.min(.7, Math.log(f.ratio))), next ? cap(Math.log(next.win / h.win)) : 0, prev ? cap(Math.log(h.win / prev.win)) : 0] };
  });
}
export function axisOf(horses, board, model = MODEL) {
  const w = model.axis?.w; if (!w) return null; const rows = axisRows(horses, board, model); if (!rows) return null;
  const all = rows.map(r => ({ ...r, p: sig(dot(r.x, w)) })).sort((a, b) => b.p - a.p || a.rank - b.rank);
  return { ...all[0], f: all[0].x[3], grade: gradeOf(all[0].p, all[0].x[3]), second: all[1], fav: all[0].rank === 1 };
}
const items = (races, model) => races.map(r => { const rows = r.waku && r.pay && Object.keys(r.pay).length ? axisRows(r.horses, r.waku, model, FIT_MIN) : null; if (!rows) return null; const by = new Map(r.horses.map(h => [h.no, h])); return { id: r.id, date: r.date, n: rows.length, rows: rows.map(x => ({ ...x, y: by.get(x.no).place >= 1 && by.get(x.no).place <= 3 ? 1 : 0, yen: r.pay[x.no] || 0 })) }; }).filter(Boolean);
export function fitAxis(races, use = [0, 1, 2, 3, 4, 5]) {
  const flat = races.flatMap(r => r.rows), w = logistic(flat.map(x => use.map(i => x.x[i])), flat.map(x => x.y)), out = [0, 0, 0, 0, 0, 0]; use.forEach((i, k) => { out[i] = Math.round(w[k] * 1e4) / 1e4; }); return out;
}
const pick = (r, w) => r.rows.map(x => ({ ...x, p: sig(dot(x.x, w)) })).sort((a, b) => b.p - a.p || a.rank - b.rank)[0];
const wil = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / 2 / n, e = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [100 * (c - e) / d, 100 * (c + e) / d].map(v => Math.round(v * 10) / 10); };
const r1 = v => Math.round(v * 10) / 10;
export const CUTS = [.9, .85, .8, .75, .7, 0];
export function tally(rs, total = rs.length) { const n = rs.length, k = rs.filter(x => x.y).length, m = rs.filter(x => x.yen).length, y = rs.reduce((a, x) => a + x.yen, 0); return n ? { n, share: r1(100 * n / total), hit: r1(100 * k / n), ci: wil(k, n), say: r1(100 * mean(rs.map(x => x.p))), pay: m ? Math.round(y / m) : null, back: r1(y / n), notFav: rs.filter(x => x.rank !== 1).length } : { n: 0 }; }
const steps = (rs) => CUTS.map(c => ({ cut: c, ...tally(rs.filter(x => x.p >= c), rs.length) }));
// 前半の中は「その月より前だけで決めて、その月を当てる」。後半は前半だけで決めた重みで1回だけ当てる
export function axisReport(races, model, split = '2026-10-01', min = AXIS_MIN) {
  const big = r => r.n >= min, all = items(races, model).sort((a, b) => a.id < b.id ? -1 : 1), A = all.filter(r => r.date < split), B = all.filter(r => r.date >= split), ms = [...new Set(A.map(r => r.date.slice(0, 7)))].slice(2);
  if (A.length < 300 || B.length < 100) return null;
  const SETS = { win: [0, 1, 2], frame: [0, 1, 2, 3], cliff: [0, 1, 2, 4, 5], core: [0, 1, 2, 3, 4, 5] }, walk = {}, last = {}, weights = {}, SB = B.filter(big);
  for (const [k, use] of Object.entries(SETS)) {
    walk[k] = ms.flatMap(m => { const w = fitAxis(A.filter(r => r.date.slice(0, 7) < m), use); return A.filter(r => r.date.startsWith(m) && big(r)).map(r => pick(r, w)); });
    const w = weights[k] = fitAxis(A, use); last[k] = SB.map(r => pick(r, w));
  }
  const fav = rs => rs.map(r => ({ ...r.rows.find(x => x.rank === 1), p: 1 })), WA = A.filter(r => ms.includes(r.date.slice(0, 7)) && big(r)), diff = (a, b) => ({ plus: a.filter((x, i) => x.y > b[i].y).length, minus: a.filter((x, i) => x.y < b[i].y).length });
  // 軸馬の枠が枠連でどれだけ売れているかで分ける（見込みと実際の差が出るか）
  const frameBy = v => [['売れていない', x => x.x[3] <= -.07], ['見込みどおり', x => x.x[3] > -.07 && x.x[3] < .05], ['売れている', x => x.x[3] >= .05]].map(([label, f]) => ({ label, high: tally(v.filter(x => x.p >= .85 && f(x))), mid: tally(v.filter(x => x.p >= .7 && x.p < .85 && f(x))), low: tally(v.filter(x => x.p < .7 && f(x))) }));
  const side = (rs, picks) => ({ fav: tally(fav(rs)), ...Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, { ...tally(v), ...diff(v, fav(rs)), steps: steps(v) }])), frameBy: frameBy(picks.core), grades: Object.fromEntries(['high', 'mid', 'low'].map(g => [g, tally(picks.core.filter(x => gradeOf(x.p, x.x[3]) === g), rs.length)])), top: tally(picks.core.filter(x => x.p >= .9 && x.x[3] > BACK), rs.length) });
  return { w: fitAxis(A), weights, min, from: all[0].date, to: all.at(-1).date, a: side(WA, walk), b: side(SB, last), all: { core: { ...tally([...walk.core, ...last.core]), steps: steps([...walk.core, ...last.core]) }, fav: tally([...fav(WA), ...fav(SB)]) } };
}
