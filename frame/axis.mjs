// 軸馬：3着以内に来る見込みがいちばん高い1頭。芯は単勝の支持・枠連とのズレ・オッズ断層。そこに馬連とワイドと複勝の売れ方、南関での近走を足す（2026-12-30 から）。
// 足したほうが、前半（5〜9月を月ごと）と後半（10月から）の両方で当たりも見込みの正しさも良くなった。結果を見る前に決めた手順は README。
import { runners, winProbs, top3Probs, frameGaps } from './frame.mjs';
import { faults } from './dansou.mjs';
import { pulls, materials } from './rules.mjs';
import { collect } from './form.mjs';
import { formZ, formRow, powerRows } from './ability.mjs';
import { MODEL } from './model.mjs';
import { logistic, logit, sig, dot, mean } from './stats.mjs';
export const AXIS_MIN = 11;                                      // 画面に出し、成績を数えるのは11頭以上（2026-12-25、本人の決定）
export const FIT_MIN = 9;                                        // 式の重みを決める材料は、これまでどおり9頭以上（重みは変えない）
export const HIGH = .85, MID = .7, BACK = -.07;                  // 自信あり＝見込み85%以上で、その馬の枠が枠連でも売れている（裏づけ）。70%未満は見送り
export const gradeOf = (p, frame) => p >= HIGH && frame > BACK ? 'high' : p >= MID ? 'mid' : 'low';
export const PARTS = ['base', 'win', 'win2', 'frame', 'down', 'up'];
const cap = v => Math.min(1.5, Math.max(0, v)), one = v => v == null || !Number.isFinite(v) ? 0 : Math.max(-1, Math.min(1, v));
// 1頭ごとの材料。win＝単勝からの3着内の見込み、frame＝その馬の枠が枠連でどれだけ余計に売れているか（ln）、down／up＝すぐ下・すぐ上の馬とのオッズの開き（ln）、
// pull＝馬連とワイドでの売れ方（ln）、place＝複勝での売れ方（ln）。fs＝近走の分（サーバーが1頭1つの数字にして出馬表に付ける。ない馬は0）
export function axisRows(horses, odds, model = MODEL, min = AXIS_MIN) {
  const o = odds?.waku ? odds : { waku: odds }, hs = runners(horses); if (hs.length < min) return null;
  const g = frameGaps(horses, o.waku, model); if (!g.ok) return null;
  const t = top3Probs(winProbs(hs), ...model.top3), by = new Map(g.frames.map(f => [f.waku, f])), order = faults(hs).horses, at = new Map(order.map((h, i) => [h.no, i])), pl = pulls(horses, o, model), rt = new Map(materials(horses, null, {}, model).map(h => [h.no, h.ratio]));
  return hs.map((h, i) => {
    const k = at.get(h.no), f = by.get(h.waku), l = logit(t[i]), next = order[k + 1], prev = order[k - 1];
    return { no: h.no, waku: h.waku, name: h.name, win: h.win, pmin: h.pmin, pmax: h.pmax, rank: k + 1, base: t[i], ratio: f.ratio, sub: f.sub, down: next ? next.win / h.win : null, up: prev ? h.win / prev.win : null, fs: h.fs || 0,
      x: [1, l, l * l * Math.sign(l), f.sub ? 0 : Math.max(-.7, Math.min(.7, Math.log(f.ratio))), next ? cap(Math.log(next.win / h.win)) : 0, prev ? cap(Math.log(h.win / prev.win)) : 0, one(pl[h.no]), one(rt.get(h.no) ? Math.log(rt.get(h.no)) : null)] };
  });
}
// 1頭ずつの、3着以内に来る見込み。集計がまだ前の形（重みが6つ）なら、芯だけで出す
export function chances(horses, odds, model = MODEL) {
  const a = model.axis; if (!a?.w) return null; const rows = axisRows(horses, odds, model); if (!rows) return null;
  return rows.map(r => ({ ...r, p: sig(dot(r.x.slice(0, a.w.length), a.w) + (a.form ? r.fs : 0)) })).sort((a, b) => b.p - a.p || a.rank - b.rank);
}
export function axisOf(horses, odds, model = MODEL, all = chances(horses, odds, model)) {
  return all && { ...all[0], f: all[0].x[3], grade: gradeOf(all[0].p, all[0].x[3]), second: all[1], fav: all[0].rank === 1 };
}
// 騎手の3着以内率：その日より前だけで数え、少ない騎手は全体の平均に寄せる
const RIDES = 30, USUAL = .27, tab = c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round((v[1] + RIDES * USUAL) / (v[0] + RIDES) * 1000) / 1000]));
export function walkForm(races) {                                 // レースごとに、その日より前の近走と騎手の表を付ける
  const cnt = {}; let day = null, wait = [], J = {};
  return collect(races).map(({ race, hist }) => {
    if (race.date !== day) { for (const r of wait) for (const e of Object.values(r.entries || {})) if (e.place >= 1 && e.jockey) { const c = cnt[e.jockey] ||= [0, 0]; c[0]++; if (e.place <= 3) c[1]++; } wait = []; day = race.date; J = tab(cnt); }
    wait.push(race); return { race, hist, jockeys: J };
  });
}
export const jockeyTable = races => { const c = {}; for (const r of races) for (const e of Object.values(r.entries || {})) if (e.place >= 1 && e.jockey) { const v = c[e.jockey] ||= [0, 0]; v[0]++; if (e.place <= 3) v[1]++; } return tab(c); };
const items = (races, model) => walkForm(races).map(({ race: r, hist, jockeys }) => { const rows = r.waku && r.pay && Object.keys(r.pay).length ? axisRows(r.horses, r, model, FIT_MIN) : null; if (!rows) return null; const by = new Map(r.horses.map(h => [h.no, h])), z = new Map(formZ(r, hist, jockeys).map(x => [x.no, formRow(x)])); return { id: r.id, date: r.date, n: rows.length, rows: rows.map(x => ({ ...x, x: [...x.x, ...z.get(x.no)], y: by.get(x.no).place >= 1 && by.get(x.no).place <= 3 ? 1 : 0, yen: r.pay[x.no] || 0 })) }; }).filter(Boolean);
const CORE = [0, 1, 2, 3, 4, 5];
export function fitAxis(races, use = CORE) {
  const flat = races.flatMap(r => r.rows), w = logistic(flat.map(x => use.map(i => x.x[i])), flat.map(x => x.y)), out = Array(flat[0].x.length).fill(0); use.forEach((i, k) => { out[i] = Math.round(w[k] * 1e4) / 1e4; }); return out;
}
// 能力指数の重みと成績（1位の3着内率、上位3頭のうち3着以内に来た数）。前半は月ごとに前だけで決め、後半は前半だけで決める
export function powerReport(races, split = '2026-10-01', min = AXIS_MIN) {
  const all = walkForm(races).filter(({ race: r }) => r.pay && Object.keys(r.pay).length && Object.values(r.entries || {}).filter(e => e.place >= 1).length >= FIT_MIN).map(({ race: r, hist, jockeys }) => ({ date: r.date, rows: powerRows(r, hist, jockeys).filter(x => r.entries[x.no]?.place >= 1 || Object.values(r.entries).find(e => e.no === x.no)?.place >= 1).map(x => ({ x: x.x, y: Object.values(r.entries).find(e => e.no === x.no).place <= 3 ? 1 : 0 })) }));
  const from = new Date(Date.parse(all[0].date) + 90 * 864e5).toISOString().slice(0, 10), use = all.filter(r => r.date >= from), fit = q => { const f = q.flatMap(r => r.rows); return logistic(f.map(x => x.x), f.map(x => x.y)).map(v => Math.round(v * 1e4) / 1e4); };
  const tell = (q, w) => q.filter(r => r.rows.length >= min).map(r => [...r.rows].sort((a, b) => dot(b.x, w(r)) - dot(a.x, w(r)))).map(v => [v[0].y, v[0].y + v[1].y + v[2].y]), sum1 = v => !v.length ? { n: 0 } : ({ n: v.length, hit: r1(100 * mean(v.map(x => x[0]))), three: Math.round(100 * mean(v.map(x => x[1]))) / 100 });
  const A = use.filter(r => r.date < split); if (A.length < 200) return null;
  const B = use.filter(r => r.date >= split), ms = [...new Set(A.map(r => r.date.slice(0, 7)))].filter(m => m >= '2026-05' && A.filter(r => r.date.slice(0, 7) < m).length >= 200), W = Object.fromEntries(ms.map(m => [m, fit(A.filter(r => r.date.slice(0, 7) < m))])), wa = fit(A);
  return { w: fit(use), first: wa, a: sum1(tell(A.filter(r => W[r.date.slice(0, 7)]), r => W[r.date.slice(0, 7)])), b: sum1(tell(B, () => wa)) };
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
  const FULL = A[0].rows[0].x.map((_, i) => i), SETS = { old: CORE, core: FULL }, walk = {}, last = {}, weights = {}, SB = B.filter(big);
  for (const [k, use] of Object.entries(SETS)) {
    walk[k] = ms.flatMap(m => { const w = fitAxis(A.filter(r => r.date.slice(0, 7) < m), use); return A.filter(r => r.date.startsWith(m) && big(r)).map(r => pick(r, w)); });
    const w = weights[k] = fitAxis(A, use); last[k] = SB.map(r => pick(r, w));
  }
  const fav = rs => rs.map(r => ({ ...r.rows.find(x => x.rank === 1), p: 1 })), WA = A.filter(r => ms.includes(r.date.slice(0, 7)) && big(r)), diff = (a, b) => ({ plus: a.filter((x, i) => x.y > b[i].y).length, minus: a.filter((x, i) => x.y < b[i].y).length });
  // 軸馬の枠が枠連でどれだけ売れているかで分ける（見込みと実際の差が出るか）
  const frameBy = v => [['売れていない', x => x.x[3] <= -.07], ['見込みどおり', x => x.x[3] > -.07 && x.x[3] < .05], ['売れている', x => x.x[3] >= .05]].map(([label, f]) => ({ label, high: tally(v.filter(x => x.p >= .85 && f(x))), mid: tally(v.filter(x => x.p >= .7 && x.p < .85 && f(x))), low: tally(v.filter(x => x.p < .7 && f(x))) }));
  const side = (rs, picks) => ({ fav: tally(fav(rs)), ...Object.fromEntries(Object.entries(picks).map(([k, v]) => [k, { ...tally(v), ...diff(v, fav(rs)), steps: steps(v) }])), frameBy: frameBy(picks.core), grades: Object.fromEntries(['high', 'mid', 'low'].map(g => [g, tally(picks.core.filter(x => gradeOf(x.p, x.x[3]) === g), rs.length)])), top: tally(picks.core.filter(x => x.p >= .9 && x.x[3] > BACK), rs.length) });
  const cut = w => ({ w: w.slice(0, 8), form: w.slice(8) }); return { ...cut(fitAxis(all, FULL)), first: cut(weights.core), min, from: all[0].date, to: all.at(-1).date, a: side(WA, walk), b: side(SB, last), all: { core: { ...tally([...walk.core, ...last.core]), steps: steps([...walk.core, ...last.core]) }, fav: tally([...fav(WA), ...fav(SB)]), jra: tally([...walk.core, ...last.core].filter(x => x.x.at(-1) === 1)) } };
}
