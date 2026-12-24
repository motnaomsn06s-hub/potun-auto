// 丸い計器。1つの扇が1つの枠。扇の幅＝単勝の人気の大きさ、白い輪＝単勝からの見込み、
// 輪からはみ出した分＝枠連で余計に売れている分、輪に届かない分＝売れていない分。
import { COLOR, INK, EDGE } from './waku.mjs';
const DIAL = COLOR.map((c, i) => i === 2 ? '#5F6268' : c), JP = 'Zen Kaku Gothic New', EN = 'Barlow Condensed', C = 180, R = 122, GOLD = '#F3D58A', INKW = '#F4F1EA';
const rad = a => (a - 90) * Math.PI / 180, P = (r, a) => `${(C + r * Math.cos(rad(a))).toFixed(2)} ${(C + r * Math.sin(rad(a))).toFixed(2)}`;
export function sector(r0, r1, a0, a1) { const big = a1 - a0 > 180 ? 1 : 0; return `M${P(r1, a0)}A${r1} ${r1} 0 ${big} 1 ${P(r1, a1)}L${P(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${P(r0, a0)}Z`; }
const arc = (r, a0, a1) => `M${P(r, a0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${P(r, a1)}`;
export const word = (y, s, z, w, c, f = JP, x = C, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`;
const ticks = lit => Array.from({ length: 90 }, (_, i) => `<path d="M${P(171, i * 4)}L${P(i % 5 ? 174 : 178, i * 4)}" stroke="${i < lit ? GOLD : i % 5 ? '#3A3426' : '#75673F'}" stroke-width="${i < lit ? 2 : 1}"/>`).join('');
const wrap = (body, size, c = '') => `<svg class="scope ${c}" viewBox="0 0 360 360" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
const badge = no => no === '' ? '' : word(209, `${no}<tspan font-size="50">R</tspan>`, 88, 800, INKW, EN);
export function layout(map, min = 22) {
  const s = map.reduce((a, x) => a + x.expect, 0) || 1, free = 360 - min * map.length; let at = 0;
  return map.map(x => { const w = min + free * x.expect / s, o = { ...x, a0: at, a1: at + w, mid: at + w / 2 }; at += w; return o; });
}
// map：frameGaps の frames。mark：結論の枠、sub：もう1つの候補枠、risk：注意の人気馬がいる枠
export function scope(map, { size = 360, mark = null, sub = null, risk = [], mini = false, soft = false, center = '', lit = 0, no = '' } = {}) {
  const r0 = mini ? 72 : 84, gap = mini ? 3 : 1.6, k = 44 / Math.max(.34, ...map.map(x => Math.abs(Math.log(x.ratio)))), out = mini ? [] : [ticks(lit)];
  for (const x of layout(map)) {
    const r1 = Math.max(r0 + 8, Math.min(164, R + k * Math.log(x.ratio))), a0 = x.a0 + gap, a1 = x.a1 - gap, on = x.waku === mark, two = x.waku === sub, col = DIAL[x.waku], low = r1 < R, op = on ? 1 : two ? .8 : low ? .34 : .5;
    out.push(`<path d="${sector(r0, R, a0, a1)}" fill="#1A1814"/>`);
    out.push(`<g class="wedge ${on && !soft ? 'on' : ''}" style="--d:${x.waku * 45}ms;--c:${col}"><path d="${sector(r0, Math.min(r1, R), a0, a1)}" fill="${col}" fill-opacity="${op}"/>${r1 > R + 1 ? `<path d="${sector(R + 1.5, r1, a0, a1)}" fill="${col}" fill-opacity="${on ? 1 : two ? .9 : .72}"/>` : ''}</g>`);
    const edge = Math.max(r1, R);
    if (on && !mini) out.push(`<path d="${arc(edge + 5, a0, a1)}" fill="none" stroke="${GOLD}" stroke-width="3"/>${soft ? '' : `<path d="${arc(edge + 10, a0 + 1, a1 - 1)}" fill="none" stroke="${GOLD}" stroke-opacity=".3" stroke-width="5"/>`}`);
    if (on && mini) out.push(`<path d="${arc(edge + 9, a0, a1)}" fill="none" stroke="${GOLD}" stroke-width="9"/>`);
    if (two && !mini) out.push(`<path d="${arc(edge + 5, a0, a1)}" fill="none" stroke="${GOLD}" stroke-width="1.5" stroke-dasharray="3 4"/>`);
    if (risk.includes(x.waku) && !on) out.push(`<path d="${arc(edge + (mini ? 8 : 5), a0, a1)}" fill="none" stroke="#FF6B4A" stroke-width="${mini ? 9 : 3}" stroke-dasharray="${mini ? '' : '5 4'}"/>`);
    if (!mini) { const [tx, ty] = P((r0 + Math.max(r0 + 28, Math.min(r1, R))) / 2, x.mid).split(' '), z = on ? 30 : x.a1 - x.a0 < 26 ? 19 : 23; out.push(word(+ty + z * .35, x.waku, z, 800, on || two ? INK[x.waku] : INKW, EN, tx)); }
  }
  out.push(`<circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="${INKW}" stroke-opacity="${mini ? .75 : .9}" stroke-width="${mini ? 5 : 1.6}"/>`, badge(no));
  return wrap(out.join('') + center, size);
}
// まん中の表示：候補枠と乖離
export function reading(waku, gap, soft) {
  return `${word(141, '候補', 15, 900, GOLD, JP, 138)}<circle cx="180" cy="135" r="19" fill="${COLOR[waku]}" stroke="${EDGE[waku]}" stroke-width="1.4"/>${word(145, waku, 29, 800, INK[waku], EN)}${word(141, '枠', 15, 900, GOLD, JP, 213)}${word(222, (gap > 0 ? '+' : gap < 0 ? '−' : '±') + Math.abs(gap), 84, 800, gap > 0 && !soft ? GOLD : INKW, EN)}${word(245, '乖離', 14, 700, '#C9BFA6')}`;
}
// オッズが出る前：1頭が1つの扇。枠の色と馬番だけで、今日の並びを見せる
export function gate(horses, { size = 360, mini = false, center = '', lit = 0, no = '' } = {}) {
  const hs = [...horses].sort((a, b) => a.no - b.no), n = hs.length || 1, r0 = mini ? 72 : 92, r1 = mini ? 124 : 142, by = [...new Set(hs.map(h => h.waku))], space = mini ? 7 : 5, w = (360 - by.length * space) / n, out = mini ? [] : [ticks(lit), `<circle cx="180" cy="180" r="153" fill="none" stroke="${GOLD}" stroke-opacity=".35"/>`]; let at = space / 2, last = null;
  for (const h of hs) {
    if (last != null && last !== h.waku) at += space; const a0 = at + (last === h.waku && !mini ? .5 : 0), a1 = at + w; at += w; last = h.waku; const [tx, ty] = P((r0 + r1) / 2, (a0 + a1) / 2).split(' ');
    out.push(`<g class="wedge" style="--d:${h.no * 30}ms"><path d="${sector(r0, r1, a0, a1)}" fill="${DIAL[h.waku]}" fill-opacity="${mini ? .62 : .94}"/>${mini ? '' : word(+ty + 8, h.no, 23, 800, INK[h.waku], EN, tx)}</g>`);
  }
  if (!mini) for (const k of by) { const q = hs.filter(h => h.waku === k), i = hs.indexOf(q[0]), g = by.indexOf(k), mid = space / 2 + g * space + (i + q.length / 2) * w, [tx, ty] = P(153, mid).split(' '); out.push(`<circle cx="${tx}" cy="${ty}" r="8.5" fill="#0A0908"/>`, word(+ty + 4.4, k, 13, 700, '#C9BFA6', EN, tx)); }
  return wrap(out.join('') + badge(no) + center, size);
}
// トップの写真（top.webp、756×840）の計器に重ねる表示。写真の8区画は左上が1枠で、時計回りに8枠まで
const PX = 378, PY = 348, pp = (r, a) => `${(PX + r * Math.cos(rad(a))).toFixed(1)} ${(PY + r * Math.sin(rad(a))).toFixed(1)}`, seg = (r0, r1, a0, a1) => `M${pp(r1, a0)}A${r1} ${r1} 0 0 1 ${pp(r1, a1)}L${pp(r0, a1)}A${r0} ${r0} 0 0 0 ${pp(r0, a0)}Z`;
// mark：候補枠、sub：もう1つの候補枠、label：枠ごとに置く文字（枠番か馬番）、center：まん中の文字
export function onPhoto({ mark = null, sub = null, soft = false, label = w => w, bright = false, center = '' } = {}) {
  const out = [124, 220, 250].map(r => `<circle cx="${PX}" cy="${PY}" r="${r}" fill="none" stroke="#8C7448" stroke-opacity=".4" stroke-width="1.5"/>`); for (let w = 1; w <= 8; w++) { // 輪は写真が届くまでの下書き
    const a0 = -45 + (w - 1) * 45, a1 = a0 + 45, on = w === mark, two = w === sub, [x, y] = pp(172, a0 + 22.5).split(' '), t = label(w), z = on ? 60 : String(t).length > 3 ? 30 : 36;
    if (on || two) { const d = seg(125, 219, a0 + 1, a1 - 1), low = w === 5 || w === 6; // 5枠と6枠は騎手の頭にかからないよう、そこだけ抜く
      out.push(`<g class="${on ? 'lit' : 'half'}" ${low ? 'mask="url(#head)"' : ''}><path d="${d}" fill="${on ? `url(#s${w})` : DIAL[w]}" fill-opacity="${on ? soft ? .6 : 1 : .22}" stroke="${GOLD}" stroke-width="${on ? 5 : 2}" stroke-opacity="${on ? 1 : .7}" stroke-linejoin="round"/>${on && !low ? `<path d="M${pp(239, a0 + 1)}A239 239 0 0 1 ${pp(239, a1 - 1)}" fill="none" stroke="${GOLD}" stroke-width="10" stroke-linecap="round"/>` : ''}</g>`); }
    out.push(`<text x="${x}" y="${(+y + z * .35).toFixed(1)}" text-anchor="middle" font-family="${EN}" font-size="${z}" font-weight="800" fill="${on ? INK[w] : INKW}" fill-opacity="${on || two || bright ? 1 : .6}" ${on ? '' : 'stroke="#0A0908" stroke-width="7" stroke-opacity=".75" paint-order="stroke"'}>${t}</text>`);
  }
  return `<svg class="ov" viewBox="0 0 756 700" aria-hidden="true"><defs>${mark ? `<radialGradient id="s${mark}" gradientUnits="userSpaceOnUse" cx="${PX}" cy="${PY}" r="219"><stop offset=".56" stop-color="${DIAL[mark]}" stop-opacity=".95"/><stop offset="1" stop-color="${DIAL[mark]}" stop-opacity=".62"/></radialGradient>` : ''}<mask id="head" maskUnits="userSpaceOnUse" x="0" y="0" width="756" height="700"><rect width="756" height="700" fill="#fff"/><ellipse cx="384" cy="552" rx="21" ry="27" fill="#000"/><ellipse cx="246" cy="566" rx="17" ry="18" fill="#000"/></mask></defs>${out.join('')}${center}</svg>`;
}
// 写真の計器のまん中：候補枠と乖離
export const core = (w, gap, soft) => `${word(292, '候補', 25, 900, GOLD, JP, 315)}<circle cx="378" cy="283" r="29" fill="${COLOR[w]}" stroke="${EDGE[w]}" stroke-width="2"/>${word(298, w, 44, 800, INK[w], EN, 378)}${word(292, '枠', 25, 900, GOLD, JP, 428)}${word(408, (gap > 0 ? '+' : gap < 0 ? '−' : '±') + Math.abs(gap), 118, 800, gap > 0 && !soft ? GOLD : INKW, EN, 378)}${word(442, '乖離', 25, 700, '#D5CFC2', JP, 378)}`;
