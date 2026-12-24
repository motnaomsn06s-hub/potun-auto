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
// 右回りか左回りか。公式の「回り」を使い、空のときだけ場と距離で決める（大井は右、ただし1650mは左。ほかの3場は左）
export const isLeft = r => /^[左右]/.test(r.turn || '') ? r.turn[0] === '左' : r.venue !== '大井' || r.dist === 1650;
const INKD = '#1A150D', SAND = ['#CDAE7C', '#C4A371'];
// スタンドから見た図。奥（上）が内ラチで、左回りは右へ、右回りは左へ進む。後ろ側で砂の目とラチが曲がり、そこが4コーナー
export function flow(horses, entry, rows, { axis = null, pick = null, left = true } = {}) {
  const { known, rest, bottom } = plan(horses, rows), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), TOP = 24, H = bottom + TOP - 4 + (rest.length ? 30 * Math.ceil(rest.length / 2) + 14 : 0), end = bottom + TOP - 8, M = x => left ? W - x : x, X = t => M(L + (R - L) * t), out = [], id = left ? 'fsl' : 'fsr';
  out.push(`<defs><clipPath id="${id}"><rect width="${W}" height="${end + 4}"/></clipPath></defs><rect width="${W}" height="${H}" fill="${SAND[0]}"/>`);
  ZONES.forEach(([name, a], i) => { const p = i ? X(a) : M(0), q = i < 3 ? X(ZONES[i + 1][1]) : M(W), x0 = Math.min(p, q), w = Math.abs(p - q); if (i % 2) out.push(`<rect x="${x0.toFixed(1)}" width="${w.toFixed(1)}" height="${end + 4}" fill="${SAND[1]}"/>`); });
  // 砂の目：直線はまっすぐ、後ろ側は内ラチの角を中心に曲がる
  const bend = M(W - 62), rear = left ? -1 : 1, seam = r => `M${M(0)} ${30 + r}H${bend}A${r + 26} ${r + 26} 0 0 ${left ? 1 : 0} ${(bend + rear * (r + 26)).toFixed(1)} 4V-20`;
  out.push(`<g clip-path="url(#${id})" fill="none" stroke="#8F7344" stroke-opacity=".3" stroke-width="1">${Array.from({ length: Math.ceil(end / 13) }, (_, i) => `<path d="${seam(12 + i * 13)}"/>`).join('')}</g>`);
  // 内馬場と内ラチ
  const rail = `M${M(0)} 30H${bend}A26 26 0 0 ${left ? 1 : 0} ${bend + rear * 26} 4V0`;
  out.push(`<path d="${rail}H${M(0)}Z" fill="#2C3320"/><path d="${rail}" fill="none" stroke="#FFFFFF" stroke-width="3.5"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${M(14 + i * 28)} 31V37" stroke="#FFFFFF" stroke-width="2"/>`).join('')}`);
  // 回りと進行方向
  const ar = left ? 1 : -1, ax = M(16), dx = M(148); out.push(`<rect x="${dx - 33}" y="5" width="66" height="18" rx="9" fill="${GOLD}"/>`, T(dx, 18.4, left ? '左回り' : '右回り', 12.5, 900, INKD), `<path d="M${ax} 14L${ax - ar * 9} 8.5V11.8H${ax - ar * 24}V16.2H${ax - ar * 9}V19.5Z" fill="${WHITE}"/>`, T(ax - ar * 30, 18, '進行方向', 11.5, 700, WHITE, left ? 'end' : 'start'));
  ZONES.forEach(([name, a], i) => { const p = i ? X(a) : M(0), q = i < 3 ? X(ZONES[i + 1][1]) : M(W); out.push(i ? `<path d="M${p.toFixed(1)} 42V${end + 4}" stroke="${INKD}" stroke-opacity=".4" stroke-dasharray="3 4"/>` : '', T((p + q) / 2, 55, name, 13.5, 900, INKD)); });
  for (const h of known) {
    const e = entry(h.no), k = h.rank != null && h.rank <= 3, y = h.y + TOP, hx = M(h.x), o = k || h.rank == null ? 1 : Math.max(.74, 1 - .024 * (known.indexOf(h) - 3)), z = k ? 14.5 : 12.5, name = [...e.name].slice(0, 9).join(''), tags = [...(h.no === axis ? ['軸'] : []), ...(h.no === pick ? ['優勢'] : [])], pw = h.point == null ? 0 : k ? 20 : 15, pad = k ? 9 : 0, body = wide(name) * z + 4 + pw + pad * 2, len = body + tags.reduce((a, t) => a + wide(t) * 11 + 12, 0), gap = h.r + (k ? 6 : 5), back = left ? hx - gap - len : hx + gap, fits = back >= 3 && back + len <= W - 3;
    let x = fits ? back : left ? hx + gap : hx - gap - len; x = Math.max(3, Math.min(W - 3 - len, x));
    if (k) out.push(`<rect x="${x.toFixed(1)}" y="${y - 12.5}" width="${body.toFixed(1)}" height="25" rx="6" fill="${INKD}"/>`);
    out.push(T(x + pad, y + z * .36, esc(name), z, 900, k ? WHITE : INKD, 'start', JP, k ? '' : `fill-opacity="${o.toFixed(2)}"`)); if (h.point != null) out.push(T(x + pad + wide(name) * z + 4, y + (k ? 6.6 : 5.4), h.point, k ? 19 : 15, 800, k ? GOLD : INKD, 'start', EN, k ? '' : `fill-opacity="${(o * .85).toFixed(2)}"`)); x += body + 4;
    for (const t of tags) { const w = wide(t) * 11 + 8; out.push(`<rect x="${x.toFixed(1)}" y="${y - 9}" width="${w}" height="18" rx="4" fill="${t === '軸' ? GOLD : INKD}" stroke="${INKD}" stroke-width="1.4"/>`, T(x + w / 2, y + 4, t, 11, 900, t === '軸' ? INKD : GOLD)); x += w + 4; }
    out.push(`<circle cx="${hx.toFixed(1)}" cy="${y}" r="${h.r}" fill="${COLOR[e.waku]}" stroke="${INKD}" stroke-width="${k ? 2.4 : 1.4}"/>`, T(hx, y + h.r * .4, h.no, h.r * 1.24, 800, INK[e.waku], 'middle', EN));
    if (k) { const bx = hx + ar * h.r * .8, by = y - h.r * .8; out.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="8" fill="${GOLD}" stroke="${INKD}" stroke-width="1.4"/>`, T(bx, by + 4.4, h.rank, 13, 800, INKD, 'middle', EN)); }
  }
  if (rest.length) { out.push(`<rect y="${end + 4}" width="${W}" height="${H - end}" fill="${INKD}"/>`, T(10, end + 29, '近走なし', 11, 700, '#C9BFA6', 'start')); rest.forEach((h, i) => { const e = entry(h.no), x = 82 + i % 2 * 138, y = end + 25 + Math.floor(i / 2) * 30; out.push(`<circle cx="${x}" cy="${y}" r="11" fill="none" stroke="${EDGE[e.waku]}" stroke-width="1.6" stroke-dasharray="3 2.5"/>`, T(x, y + 5, h.no, 14, 800, WHITE, 'middle', EN), T(x + 16, y + 4, esc([...e.name].slice(0, 9).join('')), 11, 700, '#C9BFA6', 'start')); }); }
  return `<svg class="tk" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="${left ? '左回り' : '右回り'}。前から予測した並び：${[...known].sort((a, b) => a.t - b.t).map(h => h.no).join('、')}">${out.join('')}</svg>`;
}
