// 展開予測の図（純粋関数）。左右＝4コーナーでの前後の予測、上下と大きさ＝指数の順。1頭に1段を使うので、16頭でも重ならない
import { COLOR, INK, EDGE } from './waku.mjs';
const JP = 'Zen Kaku Gothic New', EN = 'Barlow Condensed', GOLD = '#F3D58A', WHITE = '#F4F1EA', W = 358, L = 24, R = W - 26;
export const ZONES = [['先頭', 0], ['好位', .13], ['中団', .43], ['後方', .74]];      // 先頭の馬を0、最後方の馬を1としたときの区切り
export const zoneOf = t => ZONES.findLastIndex(z => t >= z[1]);
const T = (x, y, s, z, w, c, a = 'middle', f = JP, more = '') => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" text-anchor="${a}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}" ${more}>${s}</text>`;
const wide = s => [...String(s)].reduce((a, c) => a + (/[ -~]/.test(c) ? .55 : 1), 0);
// horses：fourth() の並び [{no, at, known}]、entry(no)：{name, waku}、rows：index() の行（なければ null）、axis・pick：軸馬と優勢の馬番
export function plan(horses, rows) {
  const on = horses.filter(h => h.known), lo = Math.min(...on.map(h => h.at)), hi = Math.max(lo + .2, ...on.map(h => h.at)), by = new Map((rows || []).map(x => [x.no, x])), known = on.map(h => ({ ...h, t: (h.at - lo) / (hi - lo), rank: by.get(h.no)?.rank ?? null, point: by.get(h.no)?.point ?? null }));
  known.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || a.t - b.t || a.no - b.no); let y = 64;
  known.forEach((h, i) => { const k = h.rank != null && h.rank <= 3; h.r = k ? 17.5 - h.rank : h.rank == null ? 12 : Math.max(10.5, 13 - .22 * (i - 3)); h.y = y; y += k ? 42 : 26; if (k && h.rank === 3) y -= 6; h.x = L + (R - L) * h.t; h.zone = zoneOf(h.t); });
  return { known, rest: horses.filter(h => !h.known), bottom: y };
}
export function flow(horses, entry, rows, { axis = null, pick = null } = {}) {
  const { known, rest, bottom } = plan(horses, rows), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), H = bottom - 4 + (rest.length ? 30 * Math.ceil(rest.length / 2) + 14 : 0), end = bottom - 8, X = t => L + (R - L) * t, out = [];
  const disc = (x, y, r, w, no, o = 1) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${COLOR[w]}" fill-opacity="${o}" stroke="${EDGE[w]}" stroke-width="1.2"/>${T(x, y + r * .4, no, r * 1.24, 800, INK[w], 'middle', EN)}`;
  out.push(`<defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A4520"/><stop offset=".35" stop-color="#2C2314"/><stop offset="1" stop-color="#110F0B"/></linearGradient><radialGradient id="fl" cx=".02" cy="0" r=".9"><stop offset="0" stop-color="#F3D58A" stop-opacity=".34"/><stop offset="1" stop-color="#F3D58A" stop-opacity="0"/></radialGradient>${[1, 2, 3, 4, 5, 6, 7, 8].map(w => `<linearGradient id="ft${w}"><stop offset="0" stop-color="${w === 2 ? '#8B8E96' : COLOR[w]}" stop-opacity=".75"/><stop offset="1" stop-color="${w === 2 ? '#8B8E96' : COLOR[w]}" stop-opacity="0"/></linearGradient>`).join('')}</defs><rect width="${W}" height="${H}" fill="url(#fg)"/><rect width="${W}" height="${H}" fill="url(#fl)"/>`);
  out.push(Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 137.5 % W).toFixed(0)}" cy="${(40 + i * 61.8 % (H - 44)).toFixed(0)}" r="${(.5 + i % 3 * .35).toFixed(2)}" fill="${GOLD}" fill-opacity="${(.08 + i % 4 * .05).toFixed(2)}"/>`).join(''));
  // 区切り：先頭・好位・中団・後方
  ZONES.forEach(([name, a], i) => { const x0 = i ? X(a) : 0, x1 = i < 3 ? X(ZONES[i + 1][1]) : W, n = known.filter(h => h.zone === i).length; out.push(`<rect x="${x0.toFixed(1)}" width="${(x1 - x0).toFixed(1)}" height="${end + 4}" fill="#0A0908" fill-opacity="${i % 2 ? .22 : 0}"/>`, i ? `<path d="M${x0.toFixed(1)} 30V${end + 4}" stroke="${GOLD}" stroke-opacity=".28" stroke-dasharray="2 4"/>` : '', T(i ? (x0 + x1) / 2 : Math.max(x1 / 2, 24), 25, name, 13, 900, i ? WHITE : GOLD)); });
  out.push(`<rect width="${W}" height="5" fill="#B08E4A"/><rect y="5" width="${W}" height="1.2" fill="${WHITE}" fill-opacity=".6"/><path d="M0 34H${W}" stroke="${GOLD}" stroke-opacity=".3"/>`);
  for (const h of [...known].reverse()) {
    const e = entry(h.no), k = h.rank != null && h.rank <= 3, i = known.indexOf(h), o = k || h.rank == null ? 1 : Math.max(.62, .95 - .035 * (i - 3)), mk = h.no === axis || h.no === pick, z = k ? 14.5 : 12, name = [...e.name].slice(0, 9).join(''), tags = [...(h.no === axis ? ['軸'] : []), ...(h.no === pick ? ['優勢'] : [])], pw = h.point == null ? 0 : k ? 20 : 15, len = wide(name) * z + pw + tags.reduce((a, t) => a + wide(t) * 11 + 13, 0) + 6, right = h.x + h.r + 7 + len < W - 4, tail = Math.min(W - h.x, 60 + (k ? 70 : 10));
    out.push(`<path d="M${h.x.toFixed(1)} ${(h.y - h.r * .8).toFixed(1)}L${(h.x + tail).toFixed(1)} ${(h.y - 1).toFixed(1)}V${(h.y + 1).toFixed(1)}L${h.x.toFixed(1)} ${(h.y + h.r * .8).toFixed(1)}Z" fill="url(#ft${e.waku})" fill-opacity="${k ? .8 : .4 * o}"/>`);
    if (k) out.push(`<circle cx="${h.x.toFixed(1)}" cy="${h.y}" r="${h.r + 3}" fill="#0A0908" stroke="${GOLD}" stroke-width="2"/>`); out.push(`<g opacity="${o.toFixed(2)}">${disc(h.x, h.y, h.r, e.waku, h.no)}</g>`);
    // 馬名、指数、印。右に入らないときは左に置く
    let x = right ? h.x + h.r + (k ? 8 : 6) : Math.max(4, h.x - h.r - (k ? 14 : 6) - len + 4); const halo = 'stroke="#17130B" stroke-width="3.5" stroke-opacity=".85" paint-order="stroke"', yy = h.y + z * .36;
    out.push(T(x, yy, esc(name), z, k || mk ? 900 : 700, k ? WHITE : `rgba(244,241,234,${mk ? 1 : o.toFixed(2)})`, 'start', JP, halo)); x += wide(name) * z + 4;
    if (h.point != null) { out.push(T(x, yy + 1, h.point, k ? 19 : 14.5, 800, k ? GOLD : `rgba(201,191,166,${o.toFixed(2)})`, 'start', EN, halo)); x += pw + 2; }
    for (const t of tags) { const w = wide(t) * 11 + 8; out.push(`<rect x="${x.toFixed(1)}" y="${h.y - 8.5}" width="${w}" height="17" rx="4" fill="${t === '軸' ? GOLD : '#0A0908'}" stroke="${GOLD}" stroke-width="1.3"/>`, T(x + w / 2, h.y + 4, t, 11, 900, t === '軸' ? '#1A150D' : GOLD)); x += w + 5; }
  }
  for (const h of known.filter(h => h.rank != null && h.rank <= 3)) out.push(`<circle cx="${(h.x - h.r * .86).toFixed(1)}" cy="${(h.y - h.r * .86).toFixed(1)}" r="8" fill="${GOLD}"/>`, T(h.x - h.r * .86, h.y - h.r * .86 + 4.3, h.rank, 13, 800, '#1A150D', 'middle', EN));
  if (rest.length) { out.push(`<rect y="${end + 4}" width="${W}" height="${H - end}" fill="#0A0908" fill-opacity=".6"/>`, T(10, end + 29, '近走なし', 11, 700, '#A9A294', 'start')); rest.forEach((h, i) => { const e = entry(h.no), x = 82 + i % 2 * 138, y = end + 25 + Math.floor(i / 2) * 30; out.push(`<circle cx="${x}" cy="${y}" r="11" fill="none" stroke="${EDGE[e.waku]}" stroke-width="1.6" stroke-dasharray="3 2.5"/>`, T(x, y + 5, h.no, 14, 800, WHITE, 'middle', EN), T(x + 16, y + 4, esc([...e.name].slice(0, 9).join('')), 11, 700, '#C9BFA6', 'start')); }); }
  return `<svg class="tk" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="前から予測した並び：${[...known].sort((a, b) => a.t - b.t).map(h => h.no).join('、')}">${out.join('')}</svg>`;
}
