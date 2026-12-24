// 8枠のスコープ（計器）。1つの扇が1つの枠。扇の幅＝人気の大きさ、ふちの輪＝単勝からの見込み、
// 輪からはみ出した分＝枠連で余計に売れている分、輪に届かない分＝売れていない分。
export const COLOR = ['', '#F4F1EA', '#5A5D63', '#E5484D', '#4C86F0', '#F2CF3F', '#3FAE6A', '#F28C38', '#F19CC0'];
export const INK = ['', '#14120E', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#14120E', '#FFFFFF', '#14120E', '#14120E'];
const rad = a => (a - 90) * Math.PI / 180, P = (c, r, a) => `${(c + r * Math.cos(rad(a))).toFixed(2)} ${(c + r * Math.sin(rad(a))).toFixed(2)}`;
export function sector(c, r0, r1, a0, a1) { const big = a1 - a0 > 180 ? 1 : 0; return `M${P(c, r1, a0)}A${r1} ${r1} 0 ${big} 1 ${P(c, r1, a1)}L${P(c, r0, a1)}A${r0} ${r0} 0 ${big} 0 ${P(c, r0, a0)}Z`; }
const arc = (c, r, a0, a1) => `M${P(c, r, a0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${P(c, r, a1)}`;
// map：frameGaps の frames。mark：結論の枠、risk：注意の人気馬がいる枠
export function layout(map, min = 22) {
  const s = map.reduce((a, x) => a + x.expect, 0) || 1, free = 360 - min * map.length; let at = 0;
  return map.map(x => { const w = min + free * x.expect / s, o = { ...x, a0: at, a1: at + w, mid: at + w / 2 }; at += w; return o; });
}
export function scope(map, { size = 360, mark = null, risk = [], mini = false, center = '', lit = 0, no = '', axis = null } = {}) {
  const c = 180, R = 122, r0 = mini ? 72 : 84, gap = mini ? 3 : 1.6, k = 46 / Math.max(.34, ...map.map(x => Math.abs(Math.log(x.ratio)))), out = [];
  if (!mini) out.push(...Array.from({ length: 90 }, (_, i) => `<path d="M${P(c, 171, i * 4)}L${P(c, i % 5 ? 174 : 178, i * 4)}" stroke="${i < lit ? '#F3D58A' : i % 5 ? '#2C2820' : '#5C5139'}" stroke-width="${i < lit ? 1.8 : 1}"/>`));
  // まだオッズがないとき：8枠の色だけを薄く置く
  if (!map.length) for (let i = 1; i <= 8; i++) out.push(`<path d="${sector(c, r0, R, i * 45 - 45 + gap, i * 45 - gap)}" fill="${mini ? '#1A1814' : COLOR[i]}" fill-opacity="${mini ? 1 : .2}"/>`);
  for (const x of layout(map)) {
    const r1 = Math.max(r0 + 8, Math.min(168, R + k * Math.log(x.ratio))), a0 = x.a0 + gap, a1 = x.a1 - gap, on = x.waku === mark, col = COLOR[x.waku], low = r1 < R, bad = risk.includes(x.waku);
    out.push(`<path d="${sector(c, r0, R, a0, a1)}" fill="#1A1814"/>`);
    out.push(`<g class="wedge ${on ? 'on' : ''}" style="--d:${x.waku * 45}ms;--c:${col}"><path d="${sector(c, r0, Math.min(r1, R), a0, a1)}" fill="${col}" fill-opacity="${on ? 1 : low ? .3 : .55}"/>${r1 > R + 1 ? `<path d="${sector(c, R + 1.5, r1, a0, a1)}" fill="${col}" fill-opacity="${on ? 1 : .8}"/>` : ''}</g>`);
    if (x.waku === axis) out.push(`<path d="${arc(c, r0 - (mini ? 0 : 6), a0, a1)}" fill="none" stroke="#FFFFFF" stroke-width="${mini ? 9 : 5}"/>`);
    if (on && !mini) out.push(`<path d="${arc(c, r1 + 5, a0, a1)}" fill="none" stroke="#F3D58A" stroke-width="2.5"/><path d="${arc(c, r1 + 9, a0 + 1, a1 - 1)}" fill="none" stroke="#F3D58A" stroke-opacity=".3" stroke-width="4"/>`);
    if (bad) out.push(`<path d="${arc(c, r1 + (mini ? 8 : 4), a0, a1)}" fill="none" stroke="#FF6B4A" stroke-width="${mini ? 10 : 3}" stroke-dasharray="${mini ? '' : '5 4'}"/>`);
    if (!mini) { const [tx, ty] = P(c, (r0 + Math.max(r0 + 26, Math.min(r1, R))) / 2, x.mid).split(' '); out.push(`<text x="${tx}" y="${+ty + 7}" text-anchor="middle" font-family="Barlow Condensed" font-size="${x.a1 - x.a0 < 26 ? 18 : 22}" font-weight="700" fill="${low && !on ? '#F4F1EA' : INK[x.waku]}">${x.waku}</text>`); }
  }
  out.push(`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#F4F1EA" stroke-opacity="${mini ? .75 : .85}" stroke-width="${mini ? 5 : 1.5}"/>`);
  if (no !== '') out.push(`<text x="180" y="211" text-anchor="middle" font-family="Barlow Condensed" font-size="90" font-weight="800" fill="#F4F1EA">${no}<tspan font-size="52">R</tspan></text>`);
  return `<svg class="scope" viewBox="0 0 360 360" width="${size}" height="${size}" aria-hidden="true">${out.join('')}${center}</svg>`;
}
