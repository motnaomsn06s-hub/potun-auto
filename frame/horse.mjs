// 馬名をタップして開く、馬の画面（純粋関数）。項目と並びは中央版と同じで、色は黒と金
import { ITEMS } from './ability.mjs';
import { showTime } from './form.mjs';
import { diffText, sexAge } from './body.mjs';
const GOLD = '#F3D58A', INK = '#F4F1EA', DIM = '#A9A294', EN = 'font-family="Barlow Condensed"', esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// 材料のない項目には点を打たない。5項目そろわなければ形は作らず、ある項目だけを線で出す（平均に見えてしまうため）
export function radar(items) {
  const known = ITEMS.map(([k], i) => [k, i]).filter(([k]) => items[k] != null);
  const at = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / ITEMS.length; return [150 + r * Math.cos(a), 128 + r * Math.sin(a)]; }, xy = (i, r) => at(i, r).map(v => v.toFixed(1)).join(','), len = v => Math.max(8, Math.min(88, ((v ?? 50) - 25) / 50 * 88)), poly = (f, a) => `<polygon points="${ITEMS.map((x, i) => xy(i, f(x))).join(' ')}" ${a}/>`;
  return `<svg viewBox="0 0 300 262" class="rdr" role="img" aria-label="能力の七角形：${ITEMS.map(([k, n]) => `${n}${items[k] ?? '材料なし'}`).join('、')}"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3D58A"/><stop offset="1" stop-color="#B07F2E"/></linearGradient></defs>
  ${poly(() => 88, 'fill="#14110B" stroke="#6B5A38" stroke-width="1.5"')}${[66, 22].map(r => poly(() => r, 'fill="none" stroke="#332B1C"')).join('')}${ITEMS.map((_, i) => `<path d="M150 128L${xy(i, 88)}" stroke="#332B1C"/>`).join('')}${poly(() => 44, `fill="none" stroke="${DIM}" stroke-dasharray="3 3"`)}
  <g class="grw">${known.length >= 5 ? `<polygon points="${known.map(([k, i]) => xy(i, len(items[k]))).join(' ')}" fill="url(#hg)" fill-opacity=".45" stroke="${GOLD}" stroke-width="2.4" stroke-linejoin="round"/>` : known.map(([k, i]) => `<path d="M150 128L${xy(i, len(items[k]))}" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/>`).join('')}${known.map(([k, i]) => { const [x, y] = at(i, len(items[k])); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#14110B" stroke="${GOLD}" stroke-width="1.6"/>`; }).join('')}</g>
  ${ITEMS.map(([k, n], i) => { const [x, y] = at(i, 112), v = items[k]; return `<text x="${x.toFixed(1)}" y="${(y - 1).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#D5CFC2">${n}</text><text x="${x.toFixed(1)}" y="${(y + 15).toFixed(1)}" text-anchor="middle" ${EN} font-size="18" font-weight="800" fill="${v >= 60 ? GOLD : v == null ? DIM : INK}">${v ?? '―'}</text>`; }).join('')}</svg>`;
}
export function ring(x) {                                          // 指数の輪（20〜80を一周の4分の3で表す）
  const c = 2 * Math.PI * 46, on = x ? Math.max(.03, Math.min(1, (x.point - 20) / 60)) * .75 * c : 0, arc = (n, col) => `<circle cx="58" cy="58" r="46" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${n.toFixed(1)} ${(c - n).toFixed(1)}" transform="rotate(135 58 58)"/>`;
  return `<svg viewBox="0 0 116 112" class="rng" role="img" aria-label="能力指数 ${x ? x.point : 'なし'}">${arc(.75 * c, '#2E2718')}${on ? arc(on, GOLD) : ''}<text x="58" y="71" text-anchor="middle" ${EN} font-size="44" font-weight="800" fill="${INK}">${x ? x.point : '―'}</text><text x="58" y="98" text-anchor="middle" font-size="12" font-weight="700" fill="${DIM}">能力指数</text></svg>`;
}
const day = d => { const [, m, x] = d.split('-').map(Number); return `${m}/${x}`; }, at = v => Math.floor(v);
function run(x) {
  const gap = x.b == null ? '' : x.p === 1 ? '（勝ち）' : `（${x.b.toFixed(1)}秒差）`, way = [x.s, x.c].filter(v => v != null).map(at), l3 = x.h ? `上がり${x.h.toFixed(1)}${x.l ? `（${x.l}位）` : ''}` : x.l ? `上がり${x.l}位` : '';
  return `<div class="hrn"><div class="${x.p <= 3 ? 'on' : ''}"><b class="n">${x.p}<small>着</small></b><small>${x.f}頭</small></div><div><p>${day(x.d)} ${esc(x.v)}${x.r}R${x.n ? `　${esc(x.n)}` : ''}</p><small>${[x.m ? `ダ${x.m}` : '', esc(x.g)].filter(Boolean).join(' ')}${x.o ? `　${x.o}番人気` : ''}${x.j ? `　${esc(x.j)}` : ''}<br>${[x.t ? `${showTime(x.t.toFixed(1))}${gap}` : gap ? gap.slice(1, -1) : '', l3, way.length ? `道中 ${way.join('→')}番手` : ''].filter(Boolean).map(s => `<span>${s}</span>`).join('　')}</small></div><div class="${x.sp == null ? '' : x.sp >= 0 ? 'on' : 'lo'}"><b class="n">${x.sp == null ? '―' : (x.sp > 0 ? '+' : x.sp < 0 ? '−' : '±') + Math.abs(x.sp).toFixed(1)}</b><small>タイム差</small></div></div>`;
}
const pct = v => Math.round(100 * v);
// q：{ e 出馬表の1頭, n 頭数, cloth 馬番の印, ix 指数の行, ab 7項目, h オッズの行, p 3着内の見込み, place 着順, tag 転入の印, note 転入の説明, load まだ読み込み中か, late タイムを取り込み中か, prev/next 前後の馬, by その並び, from 指数の材料 }
const go = (x, k, by) => x ? `<button data-m="${x.no}" class="${k}" aria-label="${by}で${k === 'pv' ? '前' : '次'}の馬 ${esc(x.name)}">${k === 'pv' ? '<i>‹</i>' : ''}${x.cloth}<b>${esc(x.name)}</b>${k === 'pv' ? '' : '<i>›</i>'}</button>` : '<span></span>';
export function horseSheet({ e, n, cloth, ix, ab, h, p, place, tag, note, load, late, prev, next, by}) {
  const it = ab?.items || {}, some = ab && Object.values(it).some(v => v != null), t = diffText(e), sub = [sexAge(e), e.kg ? `斤量${e.kg}` : '', ab?.style, e.bw ? `${e.bw}kg${t ? `（${t}）` : ''}` : ''].filter(Boolean).map(esc).join('　'), rec = [['通算', 0], ['この競馬場', 1], ['この距離', 2]].filter(([, i]) => e.rec?.[i]);
  const tile = (l, v, u, c = '') => `<p class="${c}"><small>${l}</small><b class="n">${v ?? '―'}${v == null ? '' : `<small>${u}</small>`}</b></p>`;
  return `<button class="shade" data-act="close" aria-label="閉じる"></button><section class="hp" role="dialog" aria-modal="true" aria-label="${esc(e.name)}の能力値"><button class="hx" data-act="close" aria-label="閉じる"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16"/></svg></button>
  <div class="hh1">${cloth}<div><h2>${esc(e.name)}</h2><p>${esc(e.jockey || '')}　${sub}</p></div></div>
  <div class="hi1">${ring(ix)}<div>${ix ? `<p class="${ix.rank <= 3 ? 'on' : ''}"><b class="n">${ix.rank}</b><span>位<small>／${n}頭</small></span></p>` : ''}${place ? `<span class="ch ${place <= 3 ? 'on' : ''}">結果 ${place}着</span>` : ''}${tag ? `<span class="ch">${tag}</span>` : ''}</div></div>
  ${h?.win ? `<div class="htl">${tile('人気', h.rank, '番')}${tile('単勝', h.win.toFixed(1), '倍')}${tile('複勝', h.pmin?.toFixed(1), '倍〜')}${tile('3着以内', p == null ? null : pct(p), '%', 'on')}</div>` : ''}
  ${load ? '<p class="note">能力値を読み込んでいます。</p>' : some ? `${radar(it)}
  <p class="note">点線と50がこのレースの平均で、60以上は金色です。オッズと人気は使っていません。能力指数は、この7つの材料と通算成績をまとめたものです。${ITEMS.some(([k]) => it[k] == null) ? '「―」は、材料が足りなくて出せない項目です。' : ''}</p>${late ? '<p class="note">過去のタイムと上がりは取り込み中で、そろうまで「―」になることがあります。</p>' : ''}` : '<p class="note">この馬の能力値を出す材料がまだありません。</p>'}
  ${note ? `<p class="note">${note}</p>` : ''}
  ${rec.length ? `<div class="hrc">${rec.map(([l, i]) => `<p><small>${l}</small><b class="n">${e.rec[i].join('-')}</b></p>`).join('')}</div>` : ''}
  ${load ? '' : `<h3>南関での近${ab?.runs.length || ''}走</h3>${ab?.runs.length ? `${ab.runs.map(run).join('')}<p class="note">タイム差は、同じ競馬場と距離の標準より何秒速いかです（1600mに直した秒）。</p>` : '<p class="note">南関での近走はありません。</p>'}`}${prev || next ? `<div class="hmv">${go(prev, 'pv', by)}<small>${by}</small>${go(next, 'nx1', by)}</div>` : ''}</section>`;
}
