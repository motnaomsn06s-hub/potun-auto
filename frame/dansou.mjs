// 単勝オッズの断層（純粋関数）。使うのは単勝オッズだけ。
//  赤・太線：すぐ上の馬の約2倍以上（1.95倍以上＝小数1桁に丸めて2.0倍）
//  青・細線：1.5倍以上
// オッズは0.1刻みなので10倍した整数で比べる（3.3÷2.2 が 1.4999… になって線が抜けるのを防ぐ）
export const RED = 1.95, BLUE = 1.5, TOP_RANGE = 7;
const tenth = o => Math.round(o * 10);
export const levelOf = (hi, lo) => tenth(hi) * 100 >= tenth(lo) * 195 ? 'red' : tenth(hi) * 10 >= tenth(lo) * 15 ? 'blue' : null;

export function faults(horses) {
  const list = (horses || []).filter(h => h && !h.scratched && Number.isFinite(h.win) && h.win >= 1).map(h => ({ ...h })).sort((a, b) => a.win - b.win || a.no - b.no);
  const lines = []; let group = 1;
  list.forEach((h, i) => {
    if (i) {
      const level = levelOf(h.win, list[i - 1].win);
      if (level) { lines.push({ after: i, level, ratio: Math.round(h.win / list[i - 1].win * 100) / 100 }); group++; }
    }
    h.rank = i + 1; h.group = group;
  });
  const top = lines.filter(l => l.after < TOP_RANGE).length;
  return { horses: list, lines, groups: group, top };
}
