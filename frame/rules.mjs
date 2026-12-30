// 元の FRAME SCOPE（2026-12-03のデザイン）の判定ルール（純粋関数）
import { isFirst } from './move.mjs';
import { runners, winProbs, marketFrames, expectedFrames, exactaProbs, frameGaps } from './frame.mjs';
import { faults } from './dansou.mjs';
import { MODEL } from './model.mjs';

export const RULE = 4;                                         // 判定の決まりを変えたら増やす。固定した結論に残る

export const MIN_FIELD = 11;                                   // 対象は南関・11頭以上
export const TYPES = ['並び型', '中間型', '離れ型', '片極端型', '1頭枠'];
export const EXTREME = 90, PLACE_GAP = 2.0, TOP_PAIRS = 10, SEE = 1.0;

// 枠ごとの順位：枠連合計（枠を含む組の支持率の合計）と単勝合計（枠の馬の単勝支持率の合計）
export function frameRanks(horses, board) {
  const hs = runners(horses), p = winProbs(hs), need = Object.keys(expectedFrames(hs, 1).pairs);
  const m = marketFrames(board, Object.fromEntries(need.map(k => [k, 1])));
  if (!m || Object.keys(m.pairs).length < need.length * 0.9) return null;
  const win = {}; hs.forEach((h, i) => { win[h.waku] = (win[h.waku] || 0) + p[i]; });
  const ws = Object.keys(win).map(Number), order = f => [...ws].sort((a, b) => f(b) - f(a) || a - b), wr = order(w => win[w]), mr = order(w => m.frames[w] || 0);
  const pairs = Object.entries(board).filter(([k]) => k in m.pairs).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([k, odds], i) => ({ rank: i + 1, a: +k[0], b: +k[2], odds }));
  return { pairs, frames: mr.map((w, i) => {
    const inTop = pairs.slice(0, TOP_PAIRS).filter(x => x.a === w || x.b === w);
    return { waku: w, rank: i + 1, share: m.frames[w] || 0, winShare: win[w], winRank: wr.indexOf(w) + 1, gap: wr.indexOf(w) - i, times: inTop.length, best: inTop[0]?.rank ?? null };
  }) };
}
export function typeOf(two) {
  if (two.length < 2) return '1頭枠';
  if (two.some(h => h.win >= EXTREME)) return '片極端型';
  const d = Math.abs(two[0].rank - two[1].rank);
  return d <= 1 ? '並び型' : d === 2 ? '中間型' : '離れ型';
}
// 4番人気以下が2頭以上、3着までに入る見込み（単勝オッズだけから）
export function upsetProb(horses, model = MODEL) {
  const p = winProbs(horses).sort((a, b) => b - a), n = p.length, [l2, l3] = model.top3, w2 = p.map(x => x ** l2), w3 = p.map(x => x ** l3), W2 = w2.reduce((a, x) => a + x, 0), W3 = w3.reduce((a, x) => a + x, 0);
  let out = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (j === i) continue; const pij = p[i] * w2[j] / (W2 - w2[i]), d = W3 - w3[i] - w3[j], c = (i > 2) + (j > 2); if (!c) continue; for (let k = c === 2 ? 0 : 3; k < n; k++) if (k !== i && k !== j) out += pij * w3[k] / d; }
  return out;
}
// レースの荒れ：形の名前は元のデザインどおり単勝の偏り、星は荒れる見込みを南関の前半を5等分した区切りで
export function shape(horses, model = MODEL) {
  const p = winProbs(horses).sort((a, b) => b - a), s = [p[0], p[0] + p[1], p[0] + p[1] + p[2]], u = upsetProb(horses, model);
  const label = s[0] >= .4 ? '一強' : s[1] >= .5 ? '二強' : s[2] >= .6 ? '三強' : s[2] >= .5 ? '混戦' : '大混戦';
  return { stars: 1 + model.upset.filter(c => u >= c).length, label, upset: u, share: [p[0], p[1], p[2], Math.max(0, 1 - s[2])] };
}
// 馬連・ワイドでの買われ方：その馬が入る組の支持 ÷ 単勝からの見込み（ln）。同じくらいの単勝の馬の平均を0にする
export function pulls(horses, odds, model = MODEL) {
  const hs = runners(horses), n = hs.length, p = winProbs(hs), out = Object.fromEntries(hs.map(h => [h.no, []])); if (n < 5) return {};
  const k = (a, b) => a < b ? `${a}-${b}` : `${b}-${a}`, ex = exactaProbs(p, model.lambda), [l2, l3] = model.top3, w2 = p.map(x => x ** l2), w3 = p.map(x => x ** l3), W2 = w2.reduce((a, x) => a + x, 0), W3 = w3.reduce((a, x) => a + x, 0);
  const um = {}, wide = {}; hs.forEach((a, i) => hs.forEach((b, j) => { if (i !== j) um[k(a.no, b.no)] = (um[k(a.no, b.no)] || 0) + ex[i][j]; }));
  if (odds?.wide) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) for (let c = 0; c < n; c++) if (c !== i && c !== j) { const v = p[i] * w2[j] / (W2 - w2[i]) * w3[c] / (W3 - w3[i] - w3[j]) / 3; for (const [x, y] of [[i, j], [i, c], [j, c]]) { const q = k(hs[x].no, hs[y].no); wide[q] = (wide[q] || 0) + v; } }
  for (const [name, e, bias] of [['um', um, model.um], ['wide', wide, model.wide]]) {
    if (name === 'wide' && model.um.some(Boolean) && !model.wide.some(Boolean)) continue;       // 馬連だけ「ふつう」が決まっている間は、ワイドを混ぜない
    const b = odds?.[name] || {}, keys = Object.keys(e).filter(q => b[q] >= 1); if (keys.length < n * (n - 1) / 2 * .9) continue;
    const S = keys.reduce((a, q) => a + 1 / b[q], 0), T = keys.reduce((a, q) => a + e[q], 0);
    hs.forEach((h, i) => { const own = keys.filter(q => q.split('-').includes(String(h.no))), m = own.reduce((a, q) => a + 1 / b[q], 0) / S, x = own.reduce((a, q) => a + e[q], 0) / T, l = Math.log(p[i]); if (m && x) out[h.no].push(Math.log(m / x) - bias[0] - bias[1] * l - bias[2] * l * l); });
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v.length).map(([no, v]) => [no, v.reduce((a, x) => a + x, 0) / v.length]));
}
const shareOf = v => { const s = v.reduce((a, x) => a + (x || 0), 0); return v.map(x => x == null || !s ? null : x / s); };
// 1頭ごとの材料。複勝シェアは複勝オッズ（下限と上限のまん中）から。異常レシオ＝複勝シェア÷単勝シェアを、同じ単勝の馬の平均で割ったもの（1.0＝ふつう）
export function materials(horses, base = null, pull = {}, model = MODEL) {
  const hs = faults(horses).horses, win = winProbs(hs), pl = shareOf(hs.map(h => h.pmin ? 2 / (h.pmin + (h.pmax || h.pmin)) : null));
  return hs.map((h, i) => {
    const b = base?.[h.no], flow = b >= 1 ? h.win / b - 1 : null, l = Math.log(win[i]), usual = Math.exp(model.place[0] + model.place[1] * l + model.place[2] * l * l);
    return { ...h, winShare: win[i], placeShare: pl[i], placeGap: pl[i] == null ? null : 100 * (pl[i] - win[i]), ratio: pl[i] == null ? null : pl[i] / win[i] / usual, pull: pull[h.no] ?? null, flow };
  });
}
export const ITEMS = [['単勝人気', h => -h.rank], ['複勝ズレ', h => h.placeGap], ['複勝シェア', h => h.placeShare], ['異常レシオ', h => h.ratio], ['馬連・ワイド', h => h.pull], ['単勝の流れ', h => h.flow == null ? null : -h.flow]];
export function compare(a, b) {
  const rows = ITEMS.map(([label, f]) => { const x = f(a), y = f(b); return { label, win: x == null || y == null || Math.abs(x - y) < 1e-9 ? 0 : x > y ? 1 : -1, known: x != null && y != null }; });
  const l = rows.filter(r => r.win > 0).length, r = rows.filter(x => x.win < 0).length;
  return { rows, known: rows.filter(x => x.known).length, left: l, right: r, best: l === r ? (a.rank < b.rank ? a : b) : l > r ? a : b };
}
// 断層のどこにいる馬か
export function place(horses, no) {
  const f = faults(horses), h = f.horses.find(x => x.no === no); if (!h) return null;
  const up = f.lines.find(l => l.after === h.rank - 1), down = f.lines.find(l => l.after === h.rank), top = h.group === 1 ? '先頭グループ' : `${h.group}つ目のグループ`;
  return { group: h.group, below: !!up, above: !!down, text: up && down ? `上下を断層にはさまれた1頭（${top}）` : up ? `断層のすぐ下、${top}の先頭` : down ? `断層のすぐ上、${top}の最後` : top + 'の中' };
}
// 枠連だけが先に売れたか：最初の記録から判定盤面までの、枠連の支持と単勝からの見込みの動き
export function lead(first, last, horses, waku, model = MODEL) {
  const one = o => { const hs = runners(horses.map(h => ({ ...h, win: o?.win?.[h.no] ?? null, scratched: false }))); if (hs.length < 5) return null; const e = expectedFrames(hs, model.lambda), m = marketFrames(o.waku, e.pairs); return m && m.frames[waku] && Object.keys(m.pairs).length >= Object.keys(e.pairs).length * .9 ? [m.frames[waku], e.frames[waku]] : null; }, a = one(first), b = one(last);
  if (!a || !b) return null;
  const x = Math.log(b[0] / b[1]) - Math.log(a[0] / a[1]);
  return { waku: b[0] - a[0], win: b[1] - a[1], x, sign: x >= .08 ? 'up' : x <= -.08 ? 'down' : null };
}
// 危ない人気馬：1〜3番人気で、枠の枠連が単勝からの見込みより明らかに売れていない（z≦−GAP）。南関が初めてか久しぶりの馬では効いていなかったので付けない
export function risky(horses, board, model = MODEL, all = false) {
  const g = frameGaps(horses, board, model); if (!g.ok || runners(horses).length < 9) return [];
  const skip = new Set(horses.filter(h => !all && isFirst(h)).map(h => h.no)), low = new Map(g.frames.filter(x => x.sign === 'down').map(x => [x.waku, x])); return faults(horses).horses.filter(h => h.rank <= 3 && low.has(h.waku) && !skip.has(h.no)).map(h => ({ ...h, fr: low.get(h.waku).ratio, z: low.get(h.waku).z }));
}
// 結論：枠連2位・3位が候補枠。主役は乖離の大きいほう。odds＝{waku, um, wide}（枠連の表だけでもよい）
// ps＝1頭ずつの3着以内の見込み（Map 馬番→見込み）。あれば、候補枠の人気上位2頭のうち見込みの高いほうを優勢にする。なければ前の決まり（6項目の比べ）
export function judge(horses, odds, base = null, model = MODEL, ps = null) {
  const o = odds?.waku ? odds : { waku: odds }, hs = runners(horses); if (hs.length < 4) return null;
  const ranks = frameRanks(horses, o.waku); if (!ranks) return null;
  const g = frameGaps(horses, o.waku, model), by = new Map(g.frames.map(f => [f.waku, f])), mats = materials(horses, base, pulls(horses, o, model), model), build = f => {
    const all = mats.filter(h => h.waku === f.waku), two = all.slice(0, 2), cmp = two.length === 2 ? compare(two[0], two[1]) : null, x = by.get(f.waku), q = h => ps?.get(h.no), best = !cmp ? two[0] : q(two[0]) != null && q(two[1]) != null ? q(two[1]) > q(two[0]) ? two[1] : two[0] : cmp.best;
    return { ...f, horses: all, two, type: typeOf(two), cmp, pick: best, p: ps ? two.map(q) : null, z: x?.z ?? null, support: x?.market ?? null, expect: x?.expect ?? null, ratio: x?.ratio ?? null, sub: !!x?.sub };
  };
  const cands = ranks.frames.slice(1, 3).map(build), [main, sub] = cands[1] && cands[1].gap > cands[0].gap ? [cands[1], cands[0]] : cands;
  return { ...ranks, main, sub, mats, level: main.sub || main.gap <= 0 ? 'skip' : main.z >= SEE ? 'see' : 'normal' };
}
