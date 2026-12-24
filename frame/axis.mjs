// 軸馬：3着以内に来る見込みがいちばん高い1頭。読むのは単勝の支持・枠連とのズレ・オッズ断層だけ（芯）。
// 式の重みは前半（2026年9月まで）の南関の着順で決め、後半（10月から）で確かめる。結果を見る前に決めた手順は README。
import { runners, winProbs, top3Probs, frameGaps } from './frame.mjs';
import { faults } from './dansou.mjs';
import { MODEL } from './model.mjs';
import { pulls } from './rules.mjs';
import { features, collect } from './form.mjs';
import { logistic, logit, sig, dot, mean } from './stats.mjs';
export const AXIS_MIN = 9;                                       // 枠連が売られ、1枠に2頭以上が入る頭数から
export const HIGH = .85, MID = .7, BACK = -.07;                  // 自信あり＝見込み85%以上で、その馬の枠が枠連でも売れている（裏づけ）。70%未満は見送り
export const gradeOf = (p, frame) => p >= HIGH && frame > BACK ? 'high' : p >= MID ? 'mid' : 'low';
const cap = v => Math.min(1.5, Math.max(0, v)), clamp = (v, k = .7) => Math.max(-k, Math.min(k, v));
// 近走と人の材料：指数と同じ7つに、調教師・斤量・性別・騎手の乗り替わりを足し、レースの中の平均との差にする
export const FORM = ['着差', '着順', '上がり', '通算', '当場', '当距離', '騎手', '調教師', '斤量', '牝馬', '乗り替わり'];
export function people(races) {                                  // 騎手・調教師の3着内率（30走以上、平均へ寄せる）
  const c = { j: {}, t: {} }, all = [0, 0]; for (const r of races) for (const e of Object.values(r.entries || {})) if (e.place >= 1) { const y = e.place <= 3 ? 1 : 0; all[0]++; all[1] += y; for (const [k, n] of [['j', e.jockey], ['t', e.trainer]]) if (n) { const q = c[k][n] ||= [0, 0]; q[0]++; q[1] += y; } }
  const p0 = all[1] / all[0], out = t => Object.fromEntries(Object.entries(t).filter(([, q]) => q[0] >= 30).map(([k, q]) => [k, Math.round(1e3 * (q[1] + 30 * p0) / (q[0] + 30)) / 1e3])); return { j: out(c.j), t: out(c.t) };
}
export function formRows(race, history, tab) {
  const fs = features(race, history, tab?.j || {}); if (fs.length < 5) return null; const by = new Map(Object.values(race.entries).map(e => [e.no, e]));
  const raw = fs.map(f => { const e = by.get(f.no), kg = parseFloat(e.kg); return [...f.raw, tab?.t?.[e.trainer] ?? null, Number.isFinite(kg) ? kg : null, e.sex ? (e.sex === '牝' ? 1 : 0) : null, f.runs.length ? (f.runs[0].j !== e.jockey ? 1 : 0) : null]; });
  const M = FORM.map((_, k) => { const v = raw.map(x => x[k]).filter(x => x != null), m = v.length >= 3 ? mean(v) : null; return [m, m == null ? 1 : Math.max(Math.sqrt(mean(v.map(x => (x - m) ** 2))), 1e-3)]; });
  return Object.fromEntries(fs.map((f, i) => [f.no, raw[i].map((x, k) => x == null || M[k][0] == null ? 0 : Math.round(1e3 * clamp((x - M[k][0]) / M[k][1], 2.5)) / 1e3)]));
}
// 1頭ごとの材料。芯＝単勝からの見込み、その馬の枠が枠連でどれだけ余計に売れているか（ln）、すぐ下・すぐ上の馬とのオッズの開き（ln）
// 補助＝馬連・ワイド・複勝での売れ方（単勝からの見込みとの差、ln）と、近走と人
export const PARTS = ['base', 'win', 'win2', 'frame', 'down', 'up', 'um', 'wide', 'place', ...FORM], CORE = [0, 1, 2, 3, 4, 5];
export function axisRows(horses, odds, model = MODEL, form = null) {
  const o = odds?.waku ? odds : { waku: odds }, hs = runners(horses); if (hs.length < AXIS_MIN) return null;
  const g = frameGaps(horses, o.waku, model); if (!g.ok) return null;
  const wp = winProbs(hs), t = top3Probs(wp, ...model.top3), by = new Map(g.frames.map(f => [f.waku, f])), order = faults(hs).horses, at = new Map(order.map((h, i) => [h.no, i]));
  const flat = { ...model, um: [0, 0, 0], wide: [0, 0, 0] }, um = o.um ? pulls(horses, { um: o.um }, flat) : {}, wide = o.wide ? pulls(horses, { wide: o.wide }, flat) : {}, mid = hs.map(h => h.pmin ? 2 / (h.pmin + (h.pmax || h.pmin)) : 0), S = mid.reduce((a, x) => a + x, 0);
  return hs.map((h, i) => {
    const k = at.get(h.no), f = by.get(h.waku), l = logit(t[i]), next = order[k + 1], prev = order[k - 1];
    return { no: h.no, waku: h.waku, name: h.name, win: h.win, pmin: h.pmin, pmax: h.pmax, rank: k + 1, base: t[i], ratio: f.ratio, sub: f.sub, down: next ? next.win / h.win : null, up: prev ? h.win / prev.win : null,
      x: [1, l, l * l * Math.sign(l), f.sub ? 0 : clamp(Math.log(f.ratio)), next ? cap(Math.log(next.win / h.win)) : 0, prev ? cap(Math.log(h.win / prev.win)) : 0,
        clamp(um[h.no] ?? 0), clamp(wide[h.no] ?? 0), mid[i] && S ? clamp(Math.log(mid[i] / S / wp[i]), 1.5) : 0, ...(form?.[h.no] || FORM.map(() => 0))] };
  });
}
export function axisOf(horses, odds, model = MODEL, form = null) {
  const w = model.axis?.w; if (!w) return null; const rows = axisRows(horses, odds, model, form); if (!rows) return null;
  const all = rows.map(r => ({ ...r, p: sig(dot(r.x, w)) })).sort((a, b) => b.p - a.p || a.rank - b.rank);
  return { ...all[0], f: all[0].x[3], grade: gradeOf(all[0].p, all[0].x[3]), second: all[1], fav: all[0].rank === 1 };
}
// 近走はその日より前、騎手と調教師の率はその月より前のレースだけで作る
export function axisItems(races, model) {
  const items = collect(races), tabs = {}; for (const m of new Set(items.map(x => x.race.date.slice(0, 7)))) tabs[m] = people(races.filter(r => r.date.slice(0, 7) < m));
  return items.map(({ race: r, hist }) => { const rows = r.waku && Object.keys(r.waku).length && r.pay && Object.keys(r.pay).length ? axisRows(r.horses, { waku: r.waku, um: r.um, wide: r.wide }, model, formRows(r, hist, tabs[r.date.slice(0, 7)])) : null; if (!rows) return null; const by = new Map(r.horses.map(h => [h.no, h])); return { id: r.id, date: r.date, n: rows.length, rows: rows.map(x => ({ ...x, y: by.get(x.no).place >= 1 && by.get(x.no).place <= 3 ? 1 : 0, yen: r.pay[x.no] || 0 })) }; }).filter(Boolean);
}
const ALL = PARTS.map((_, i) => i);
export function fitAxis(races, use = ALL) {
  const flat = races.flatMap(r => r.rows), w = logistic(flat.map(x => use.map(i => x.x[i])), flat.map(x => x.y)), out = PARTS.map(() => 0); use.forEach((i, k) => { out[i] = Math.round(w[k] * 1e4) / 1e4; }); return out;
}
const pick = (r, w) => r.rows.map(x => ({ ...x, p: sig(dot(x.x, w)) })).sort((a, b) => b.p - a.p || a.rank - b.rank)[0];
const wil = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / 2 / n, e = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [100 * (c - e) / d, 100 * (c + e) / d].map(v => Math.round(v * 10) / 10); };
const r1 = v => Math.round(v * 10) / 10;
export const CUTS = [.9, .85, .8, .75, .7, 0];
export function tally(rs, total = rs.length) { const n = rs.length, k = rs.filter(x => x.y).length, m = rs.filter(x => x.yen).length, y = rs.reduce((a, x) => a + x.yen, 0); return n ? { n, share: r1(100 * n / total), hit: r1(100 * k / n), ci: wil(k, n), say: r1(100 * mean(rs.map(x => x.p))), pay: m ? Math.round(y / m) : null, back: r1(y / n), notFav: rs.filter(x => x.rank !== 1).length } : { n: 0 }; }
const steps = (rs) => CUTS.map(c => ({ cut: c, ...tally(rs.filter(x => x.p >= c), rs.length) }));
// 前半の中は「その月より前だけで決めて、その月を当てる」。後半は前半だけで決めた重みで1回だけ当てる
export function axisReport(races, model, split = '2026-10-01', min = AXIS_MIN) {
  const all = axisItems(races, model).filter(r => r.n >= min).sort((a, b) => a.id < b.id ? -1 : 1), A = all.filter(r => r.date < split), B = all.filter(r => r.date >= split), ms = [...new Set(A.map(r => r.date.slice(0, 7)))].slice(2);
  if (A.length < 300 || B.length < 100) return null;
  const SETS = { win: [0, 1, 2], frame: [0, 1, 2, 3], cliff: [0, 1, 2, 4, 5], core: [0, 1, 2, 3, 4, 5] }, walk = {}, last = {}, weights = {};
  for (const [k, use] of Object.entries(SETS)) {
    walk[k] = ms.flatMap(m => { const w = fitAxis(A.filter(r => r.date.slice(0, 7) < m), use); return A.filter(r => r.date.startsWith(m)).map(r => pick(r, w)); });
    const w = weights[k] = fitAxis(A, use); last[k] = B.map(r => pick(r, w));
  }
  const fav = rs => rs.map(r => ({ ...r.rows.find(x => x.rank === 1), p: 1 })), WA = A.filter(r => ms.includes(r.date.slice(0, 7))), diff = (a, b) => ({ plus: a.filter((x, i) => x.y > b[i].y).length, minus: a.filter((x, i) => x.y < b[i].y).length });
  // 軸馬の枠が枠連でどれだけ売れているかで分ける（見込みと実際の差が出るか）
  const frameBy = v => [['売れていない', x => x.x[3] <= -.07], ['見込みどおり', x => x.x[3] > -.07 && x.x[3] < .05], ['売れている', x => x.x[3] >= .05]].map(([label, f]) => ({ label, high: tally(v.filter(x => x.p >= .85 && f(x))), mid: tally(v.filter(x => x.p >= .7 && x.p < .85 && f(x))), low: tally(v.filter(x => x.p < .7 && f(x))) }));
  const side = (rs, picks) => ({ fav: tally(fav(rs)), ...Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, { ...tally(v), ...diff(v, fav(rs)), steps: steps(v) }])), frameBy: frameBy(picks.core), grades: Object.fromEntries(['high', 'mid', 'low'].map(g => [g, tally(picks.core.filter(x => gradeOf(x.p, x.x[3]) === g), rs.length)])), top: tally(picks.core.filter(x => x.p >= .9 && x.x[3] > BACK), rs.length) });
  return { w: fitAxis(A), weights, min, from: all[0].date, to: all.at(-1).date, a: side(WA, walk), b: side(B, last), all: { core: { ...tally([...walk.core, ...last.core]), steps: steps([...walk.core, ...last.core]) }, fav: tally([...fav(WA), ...fav(B)]) } };
}
