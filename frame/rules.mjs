// 元の FRAME SCOPE（2026-12-03のデザイン）の判定ルール（純粋関数）
import { runners, winProbs, marketFrames, expectedFrames } from './frame.mjs';
import { faults } from './dansou.mjs';

export const MIN_FIELD = 11;                                   // 対象は南関・11頭以上
export const TYPES = ['並び型', '中間型', '離れ型', '片極端型', '1頭枠'];
export const EXTREME = 90, PLACE_GAP = 2.0, TOP_PAIRS = 10;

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
// レースの荒れ：単勝の支持の偏りで5段階（区切りは仮）
export function shape(horses) {
  const p = winProbs(horses).sort((a, b) => b - a), s = [p[0], p[0] + p[1], p[0] + p[1] + p[2]];
  const [stars, label] = s[0] >= .4 ? [1, '一強'] : s[1] >= .5 ? [2, '二強'] : s[2] >= .6 ? [3, '三強'] : s[2] >= .5 ? [4, '混戦'] : [5, '大混戦'];
  return { stars, label, share: [p[0], p[1], p[2], Math.max(0, 1 - s[2])] };
}
const shareOf = v => { const s = v.reduce((a, x) => a + (x || 0), 0); return v.map(x => x == null || !s ? null : x / s); };
// 1頭ごとの材料。複勝シェアは複勝オッズ（下限と上限のまん中）から
export function materials(horses, base = null) {
  const hs = faults(horses).horses, win = winProbs(hs), pl = shareOf(hs.map(h => h.pmin ? 2 / (h.pmin + (h.pmax || h.pmin)) : null));
  return hs.map((h, i) => {
    const b = base?.[h.no], flow = b >= 1 ? h.win / b - 1 : null;
    return { ...h, winShare: win[i], placeShare: pl[i], placeGap: pl[i] == null ? null : 100 * (pl[i] - win[i]), ratio: pl[i] == null ? null : pl[i] / win[i], flow };
  });
}
export const ITEMS = [['単勝人気', h => -h.rank], ['複勝ズレ', h => h.placeGap], ['複勝シェア', h => h.placeShare], ['異常レシオ', h => h.ratio], ['単勝の流れ', h => h.flow == null ? null : -h.flow]];
export function compare(a, b) {
  const rows = ITEMS.map(([label, f]) => { const x = f(a), y = f(b); return { label, win: x == null || y == null || Math.abs(x - y) < 1e-9 ? 0 : x > y ? 1 : -1, known: x != null && y != null }; });
  const l = rows.filter(r => r.win > 0).length, r = rows.filter(x => x.win < 0).length;
  return { rows, known: rows.filter(x => x.known).length, left: l, right: r, best: l === r ? (a.rank < b.rank ? a : b) : l > r ? a : b };
}
// 結論：枠連2位・3位が候補枠。主役は乖離の大きいほう
export function judge(horses, board, base = null) {
  const hs = runners(horses); if (hs.length < 4) return null;
  const ranks = frameRanks(horses, board); if (!ranks) return null;
  const mats = materials(horses, base), build = f => {
    const all = mats.filter(h => h.waku === f.waku), two = all.slice(0, 2), cmp = two.length === 2 ? compare(two[0], two[1]) : null;
    return { ...f, horses: all, two, type: typeOf(two), cmp, pick: cmp ? cmp.best : two[0] };
  };
  const cands = ranks.frames.slice(1, 3).map(build), [main, sub] = cands[1] && cands[1].gap > cands[0].gap ? [cands[1], cands[0]] : cands;
  return { ...ranks, main, sub, mats };
}
