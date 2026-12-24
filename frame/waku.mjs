// 枠の色と、枠連の順位・単勝の順位を並べて線で結ぶ図（枠理論の見取り図）
export const COLOR = ['', '#F4F1EA', '#1D1D1F', '#E5484D', '#4C86F0', '#F2CF3F', '#3FAE6A', '#F28C38', '#F19CC0'];
export const INK = ['', '#1A150D', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#1A150D', '#FFFFFF', '#1A150D', '#1A150D'];
export const EDGE = ['', '#F4F1EA', '#77736A', '#E5484D', '#4C86F0', '#F2CF3F', '#3FAE6A', '#F28C38', '#F19CC0'];
const JP = 'Zen Kaku Gothic New', EN = 'Barlow Condensed', T = (x, y, s, z, w, c, a = 'middle', f = JP) => `<text x="${x}" y="${y}" text-anchor="${a}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`;
const disc = (x, y, w, r, dim) => `<g opacity="${dim ? .5 : 1}"><circle cx="${x}" cy="${y}" r="${r}" fill="${COLOR[w]}" stroke="${EDGE[w]}" stroke-width="1.2"/>${T(x, y + r * .42, w, r * 1.25, 800, INK[w], 'middle', EN)}</g>`;
// frames：[{waku, rank（枠連の順位）, winRank（単勝合計の順位）}]。main：結論の枠、sub：もう1つの候補枠
export function ladder(frames, main, sub) {
  const n = frames.length, H = 30, top = 44, y = r => top + (r - 1) * H, L = 92, R = 234, by = w => frames.find(f => f.waku === w), m = by(main), gap = m ? m.winRank - m.rank : 0, col = gap > 0 ? '#F3D58A' : '#CBB688', out = [];
  const line = f => { const a = y(f.rank), b = y(f.winRank); return `M${L + 15} ${a}C${L + 70} ${a} ${R - 70} ${b} ${R - 15} ${b}`; };
  out.push(T(L, 18, '枠連の人気', 13, 900, '#F3D58A'), T(R, 18, '単勝の人気', 13, 900, '#CFC6B4'));
  if (n > 2) out.push(`<rect x="8" y="${y(2) - H / 2 + 1}" width="${L + 14}" height="${H * 2 - 2}" rx="${H / 2}" fill="#F3D58A" fill-opacity=".1" stroke="#F3D58A" stroke-opacity=".55"/>`);
  for (const f of frames) if (f.waku !== main) out.push(`<path d="${line(f)}" fill="none" stroke="${f.waku === sub ? '#8C7B58' : '#3A3324'}" stroke-width="${f.waku === sub ? 2 : 1.5}"/>`);
  if (m) out.push(`<path d="${line(m)}" fill="none" stroke="${col}" stroke-opacity=".22" stroke-width="12"/><path d="${line(m)}" fill="none" stroke="${col}" stroke-width="4"/>`);
  for (const f of frames) {
    const k = f.waku === main, c = k || f.waku === sub;
    out.push(T(32, y(f.rank) + 6, `${f.rank}<tspan font-family="${JP}" font-size="11" font-weight="500">位</tspan>`, 19, 800, f.rank === 2 || f.rank === 3 ? '#F3D58A' : '#8A8172', 'middle', EN), T(300, y(f.winRank) + 6, `${f.winRank}<tspan font-family="${JP}" font-size="11" font-weight="500">位</tspan>`, 19, 800, k ? '#F2EBDD' : '#8A8172', 'middle', EN));
    for (const [x, r] of [[L, f.rank], [R, f.winRank]]) out.push((k ? `<circle cx="${x}" cy="${y(r)}" r="17.5" fill="#0A0908" stroke="${col}" stroke-width="2"/>` : '') + disc(x, y(r), f.waku, k ? 14 : 11.5, !c));
  }
  if (m) { const my = (y(m.rank) + y(m.winRank)) / 2; out.push(`<rect x="${(L + R) / 2 - 24}" y="${my - 14}" width="48" height="28" rx="14" fill="#0A0908" stroke="${col}" stroke-width="1.5"/>`, T((L + R) / 2, my + 8, (gap > 0 ? '+' : gap < 0 ? '−' : '±') + Math.abs(gap), 23, 800, col, 'middle', EN)); }
  return `<svg class="ld" viewBox="0 0 326 ${y(n) + 22}" role="img" aria-label="枠連の人気順と単勝の人気順。${m ? `${main}枠は枠連${m.rank}位、単勝${m.winRank}位` : ''}">${out.join('')}</svg>`;
}
