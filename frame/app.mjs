import { VENUES } from './nar.mjs';
import { raceView, postMs } from './view.mjs';
import { marketFrames } from './frame.mjs';
import { compare, PLACE_GAP, EXTREME, MIN_FIELD, TYPES } from './rules.mjs';
import { TESTS, verdict } from './verify.mjs';
import { NEW_TESTS } from './evolve.mjs';
import { MODEL } from './model.mjs';
import { index, fourth, PARTS, showTime } from './form.mjs';
import { boot, mean } from './stats.mjs';
import { scope, COLOR, INK } from './scope.mjs';
import { LOGO } from './logo.mjs';

const $ = s => document.querySelector(s), main = $('#main'), nav = $('#nav'), sheet = $('#sheet'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('frame:' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('frame:' + k, JSON.stringify(v)); } catch { /* 保存できなくても画面は使える */ } };
let db = {}, dates = [], date = null, info = {}, report = null, err = '', mine = new Set(load('mine', [])), tab = load('tab', 'all'), allRows = false, allIndex = false, score = null;
const form = {}, model = () => ({ ...MODEL, ...(report?.model || {}) }), LEVEL = { see: '注目', normal: 'ふつう', skip: '見送り' };
const GOLD = '#F3D58A', WARN = '#FF6B4A', DIM = '#A9A294', WHITE = '#F4F1EA';
const pct = (v, d = 0) => (100 * v).toFixed(d) + '%', od = v => v == null ? '―' : v.toFixed(1), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v), clock = t => new Date(t).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' }), bai = v => v.toFixed(2) + '倍', pt = v => (v >= 0 ? '+' : '−') + Math.abs(100 * v).toFixed(1);
const jday = d => { const [, m, x] = d.split('-').map(Number); return [`${m}/${x}`, '日月火水木金土'[new Date(d + 'T00:00:00Z').getUTCDay()]]; };
const cloth = (no, waku, c = '') => `<span class="c ${c}" style="background:${COLOR[waku]};color:${INK[waku]}">${no}</span>`, link = id => '#/race/' + encodeURIComponent(id), num = (v, u = '', c = '') => `<b class="n ${c}">${v}${u ? `<small>${u}</small>` : ''}</b>`;
const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z';
const starBtn = id => `<button class="st" data-star="${id}" aria-pressed="${mine.has(id)}" aria-label="${mine.has(id) ? 'マイレースから外す' : 'マイレースに入れる'}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}" fill="${mine.has(id) ? GOLD : 'none'}" stroke="${mine.has(id) ? GOLD : '#6E685C'}" stroke-width="1.6" stroke-linejoin="round"/></svg></button>`;
const ico = (d, c = WHITE, n = 22) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const RELOAD = `<button class="ib" data-act="reload" aria-label="更新する">${ico('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', DIM)}</button>`;
const h2 = (t, s = '') => `<div class="h"><h2>${t}</h2>${s ? `<p>${s}</p>` : ''}</div>`, sec = (t, s, body, c = '') => `<section class="${c}">${h2(t, s)}${body}</section>`, wait = (t, why = '材料がまだ揃っていません') => `<section>${h2(t)}<p class="none">${why}</p></section>`;
const rough = (n, k = 1) => `<svg class="rg" width="${26 * k}" height="${16 * k}" viewBox="0 0 26 16" role="img" aria-label="荒れ度 5段階中${n}">${[1, 2, 3, 4, 5].map(i => `<rect x="${(i - 1) * 5.4}" y="${16 - i * 3.2}" width="3.8" height="${i * 3.2}" fill="${i <= n ? WHITE : '#39352C'}"/>`).join('')}</svg>`;
const hitOf = v => { const no = v.call?.pick ?? v.judge?.main.pick.no, e = v.result?.rows.find(x => x.no === no), yen = v.result?.pay?.[no]; return yen ? { no, place: e?.place ?? '―', yen } : null; };
const mainOf = v => v.call ? { waku: v.call.waku, no: v.call.pick } : v.judge ? { waku: v.judge.main.waku, no: v.judge.main.pick.no } : null;
const nameOf = (v, no) => Object.values(db[v.id]?.entries || {}).find(e => e.no === no)?.name || '';
const marks = (v, o) => scope(v.map?.length ? v.map : [], { mark: v.level === 'skip' ? null : mainOf(v)?.waku, risk: (v.risk || []).map(h => h.waku), axis: axisIn(v)?.waku ?? null, ...o });
// 軸馬：発走前に固定したものがあればそれ、なければいまのオッズから
const axisIn = v => { const c = v.axisCall, a = v.axis; if (!c) return a || null; const h = v.odds?.horses.find(x => x.no === c.no) || {}; return a?.no === c.no ? { ...a, p: c.p } : { ...h, no: c.no, waku: c.waku, rank: c.rank, win: c.win, p: c.p }; };
const HIGH = .85, MID = .7, trust = p => p >= HIGH ? '自信あり' : p >= MID ? 'ふつう' : '見送り', axTone = p => p >= HIGH ? 'gold' : p >= MID ? '' : 'dim';
const axHit = v => { const a = axisIn(v), e = a && v.result?.rows.find(x => x.no === a.no); return !v.result || !a ? null : e?.place <= 3 ? { place: e.place, yen: v.result.pay?.[a.no] || 0 } : false; };
const EMPTY = t => `<text x="180" y="176" text-anchor="middle" font-family="Zen Kaku Gothic New" font-size="17" font-weight="900" fill="${WHITE}">${t[0]}</text><text x="180" y="202" text-anchor="middle" font-family="Zen Kaku Gothic New" font-size="13" font-weight="500" fill="${DIM}">${t[1]}</text>`;

// ---- 一覧
const isOff = v => v.level === 'off' || (v.runners > 0 && !v.target);
const ratioOf = v => { const m = mainOf(v); return m && v.map?.find(x => x.waku === m.waku)?.ratio; };
function row(v, venue) {
  const m = mainOf(v), r = ratioOf(v), hit = v.result && m ? hitOf(v) : null, ax = axisIn(v), ah = axHit(v);
  const right = v.result && m ? hit ? `${num(hit.place, '着', 'gold')}<small class="gold">複${hit.yen}円</small>` : `<b class="out">3着外</b>${v.call ? '' : '<small>参考</small>'}` : r ? `${num(r.toFixed(2), '', v.level === 'see' ? 'gold' : 'dim')}<small>${LEVEL[v.level]}</small>` : '';
  return `<article class="row ${v.level || ''}"><a href="${link(v.id)}" aria-label="${v.venue}${v.no}R">${marks(v, { size: 80, mini: true, no: v.no })}<div><p class="t">${venue ? `<b class="v">${v.venue}</b>` : ''}<span class="n tm">${v.post || '--:--'}</span>${v.shape ? rough(v.shape.stars) : ''}${v.level === 'see' ? '<em>注目</em>' : ''}</p>
  <p class="w">${m ? `${cloth(m.no, m.waku, 's')}<span>${esc(nameOf(v, m.no))}</span>` : `<span class="dim">${v.state === 'wait' ? `${v.runners ? v.runners + '頭　' : ''}15分前から計測` : '枠連のオッズなし'}</span>`}</p>${ax ? `<p class="w jx"><i>軸</i>${cloth(ax.no, ax.waku, 's')}<span>${esc(nameOf(v, ax.no))}</span><b class="n ${axTone(ax.p)}">${pct(ax.p)}</b>${v.result ? `<b class="${ah ? 'gold' : 'dim'}">${ah ? ah.place + '着' : '着外'}</b>` : ''}</p>` : ''}${v.risk?.length ? `<p class="a">注意 ${v.risk.map(h => `${h.no}番`).join('・')}（${v.risk.map(h => h.rank).join('・')}番人気）</p>` : ''}</div><div class="x">${right}</div></a>${starBtn(v.id)}</article>`;
}
function countdown(v) {
  if (v.left == null || v.left <= 0) return `<p class="cd"><b class="n">${v.post || '--:--'}</b></p>`;
  return `<p class="cd" data-post="${postMs(db[v.id])}">${cd(postMs(db[v.id]) - Date.now())}</p>`;
}
const cd = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${num(h, '時間')}${num(m, '分')}` : s >= 900 ? num(m, '分') : num(`${m}:${String(s % 60).padStart(2, '0')}`); };
// いちばん上：次のレースの計器。まん中が発走までの時間、外の目盛りは残り時間（1周で60分）
function lens(v, { live, head, side, mid }) {
  const m = mainOf(v), r = ratioOf(v), see = v.level === 'see', e = m && Object.values(db[v.id].entries || {}).find(x => x.no === m.no), hit = v.result && m ? hitOf(v) : null, a = axisIn(v), ah = axHit(v);
  return `<a class="lens ${see ? 'see' : ''}" href="${link(v.id)}"><div class="lh"><h1>${head}</h1><p>${side}</p></div><div class="dial">${marks(v, { size: 390, lit: live && v.left > 0 ? Math.min(90, Math.ceil(v.left * 1.5)) : 0 })}<div class="mid">${mid}</div></div>
  ${a ? `<div class="tag jk"><i>軸</i>${cloth(a.no, a.waku, 'l')}<div><p>${a.rank}番人気　単勝${od(a.win)}倍</p><b>${esc(nameOf(v, a.no))}</b></div><div class="r">${v.result ? `<b class="${ah ? 'gold' : ''}">${ah ? ah.place + '着' : '3着外'}</b><small>見込み${pct(a.p)}</small>` : `${num(pct(a.p).replace('%', ''), '%', axTone(a.p))}<small>${trust(a.p)}</small>`}</div></div>` : ''}<div class="tag">${m ? `${cloth(m.no, m.waku, 'l')}<div><p>候補${m.waku}枠の優勢馬</p><b>${esc(e?.name || '')}</b></div><div class="r">${v.result ? hit ? `${num(hit.place, '着', 'gold')}<small>複勝${hit.yen}円</small>` : '<b>3着外</b><small>確定</small>' : `${num(r ? r.toFixed(2) : '―', '倍', see ? 'gold' : '')}<small>${LEVEL[v.level] || ''}${v.call ? '・固定済み' : ''}</small>`}</div>` : `<p class="wt">${v.runners ? `${v.runners}頭立て。` : ''}発走15分前に計測が始まります</p>`}</div></a>`;
}
function home() {
  const vs = Object.values(db).filter(r => r.date === date).map(r => raceView(r, Date.now(), model())).sort((a, b) => (a.post || '99') < (b.post || '99') ? -1 : a.post === b.post ? VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue) : 1), many = new Set(vs.map(v => v.venue)).size > 1;
  const on = vs.filter(v => !isOff(v)), done = v => v.result || !(v.left > -5), next = on.find(v => v.left > 0 && !v.result), [d, w] = date ? jday(date) : ['―', ''], see = vs.filter(v => v.level === 'see'), my = vs.filter(v => mine.has(v.id)), off = vs.filter(isOff), sure = on.filter(v => axisIn(v)?.p >= HIGH), list = tab === 'ax' ? sure : tab === 'see' ? see : tab === 'my' ? my : on, T = [['all', 'すべて', on.length], ['ax', '軸', sure.length], ['see', '注目', see.length], ['my', 'マイレース', my.length]];
  const top = `<header class="bar">${LOGO}<button class="day" data-act="days" aria-label="開催日を選ぶ"><span><b class="n">${d}</b>${w}${ico('M7 10l5 5 5-5', DIM, 18)}</span></button></header>`;
  if (!vs.length) return top + `<div class="lens"><div class="dial">${scope([], { size: 390, center: EMPTY(info.now ? ['南関の開催待ち', '朝8時に始まります'] : ['読み込み中', '']) })}</div></div>`;
  const best = next ? null : on.filter(v => ratioOf(v)).sort((a, b) => (b.level === 'see') - (a.level === 'see') || ratioOf(b) - ratioOf(a))[0], day = date === (info.now || '').slice(0, 10), venues = [...new Set(vs.map(v => v.venue))].join('・');
  const hero = next ? lens(next, { live: true, head: `<span>${next.venue}</span><b class="n">${next.no}R</b>`, side: `<b class="n">${next.post}</b>発走`, mid: `<p class="ml">発走まで</p>${countdown(next)}` })
    : best ? lens(best, { head: `<span>${best.venue}</span><b class="n">${best.no}R</b>`, side: `${day ? '本日の' : ''}南関は終了<br>${venues} 全${vs.length}レース`, mid: `<p class="ml">${best.waku || mainOf(best).waku}枠が売れすぎ</p><p class="cd">${num(ratioOf(best).toFixed(2), '', 'gold')}</p>` }) : `<div class="end"><h1>${day ? '本日の南関は終了' : `${d}の南関`}</h1><p class="sm">${venues}　全${vs.length}レース</p></div>`;
  const later = list.filter(v => !done(v)), past = list.filter(done), rows = q => q.map(v => row(v, many)).join('');
  return top + hero + `<div class="tabs" role="tablist">${T.map(([k, l, n]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}"><span>${l}<b class="n">${n}</b></span></button>`).join('')}${RELOAD}</div>
  <div class="list">${!list.length ? `<p class="none">${tab === 'ax' ? '見込み85%以上の軸馬は、いまありません。発走15分前から順に決まります。' : tab === 'see' ? 'いま「注目」のレースはありません。発走15分前から順に決まります。' : '星を押したレースが、ここに発走順で並びます。'}</p>` : later.length && past.length ? `${rows(later)}<h2 class="hd">終わったレース</h2>${rows(past)}` : rows(list)}</div>${tab === 'all' && off.length ? `<p class="offs"><span>対象外（${MIN_FIELD}頭未満）</span>${off.map(v => `<a href="${link(v.id)}">${many ? v.venue : ''}<b class="n">${v.no}R</b></a>`).join('')}</p>` : ''}`;
}

// ---- レース
function heroCard(v) {
  const j = v.judge, m = j?.main, T = (y, s, w, c, t, f = 'Zen Kaku Gothic New') => `<text x="180" y="${y}" text-anchor="middle" font-family="${f}" font-size="${s}" font-weight="${w}" fill="${c}">${t}</text>`;
  const center = !m ? EMPTY(!v.target ? ['対象外', `${MIN_FIELD}頭未満`] : v.board ? ['取得途中', '枠連のオッズ'] : ['枠連なし', 'オッズが出ていません']) : T(140, 17, 900, v.level === 'see' ? GOLD : WHITE, LEVEL[v.level]) + T(207, 82, 800, v.level === 'see' ? GOLD : WHITE, m.ratio == null ? '―' : m.ratio.toFixed(2), 'Barlow Condensed') + T(233, 13, 500, DIM, `${m.waku}枠の支持 ÷ 見込み`);
  return `<div class="hero">${marks(v, { size: 358, center })}</div>${m ? `<p class="key"><span><i class="o"></i>単勝の見込み</span><span><i class="b"></i>枠連の売れすぎ</span>${axisIn(v) ? '<span><i class="j"></i>軸馬の枠</span>' : ''}</p>` : ''}`;
}
// 軸馬：3着以内に来る見込みがいちばん高い1頭。単勝の支持・枠連のズレ・断層から
function axisCard(v) {
  const a = axisIn(v); if (!a) return ''; const x = report?.next?.axis, band = x && stepOf(x, a.p), h = axHit(v), q = [];
  q.push([a.rank === 1, `${a.rank}`, '番人気', '単勝の支持', a.base == null ? '' : `単勝だけの見込み${pct(a.base)}`]);
  q.push([a.ratio >= 1.05, a.ratio == null ? '―' : a.ratio.toFixed(2), a.ratio == null ? '' : '倍', `枠連での${a.waku}枠`, a.ratio == null ? '' : a.sub ? '取消あり' : a.ratio >= 1.05 ? '見込みより売れている' : a.ratio <= .95 ? '見込みより売れていない' : '見込みどおり']);
  q.push([a.down >= 1.5, a.down == null ? '―' : a.down.toFixed(1), a.down == null ? '' : '倍', '次の馬との断層', a.down >= 1.5 ? '差が開いている' : '差は小さい']);
  return `<section class="jc ${axTone(a.p)}"><div class="h"><h2>軸馬</h2><p>${v.axisCall ? `${clock(v.fixedAt)}に固定` : v.result || v.final ? '確定オッズでの計算' : '発走3分前に固定'}</p></div><div class="pick">${cloth(a.no, a.waku, 'l')}<div><h2>${esc(nameOf(v, a.no))}</h2><p>単勝${od(a.win)}倍　複勝${od(a.pmin)}-${od(a.pmax)}</p></div><p class="odds">${num(pct(a.p).replace('%', ''), '%', axTone(a.p))}<small>3着内の見込み</small></p></div>
  <div class="tr2"><i style="width:${pct(a.p, 1)}"></i><u style="left:${pct(MID)}"></u><u style="left:${pct(HIGH)}"></u></div><p class="lv"><b class="${axTone(a.p)}">${trust(a.p)}</b>${band ? `<span>過去の同じ見込み ${band.n}レースで${band.hit.toFixed(0)}%</span>` : ''}${v.result ? `<b class="${h ? 'gold' : ''}">${h ? `${h.place}着${h.yen ? `　複勝${h.yen}円` : ''}` : '3着外'}</b>` : ''}</p>
  <div class="fig f3">${q.map(([k, n, u, l, t]) => `<div class="${k ? 'on' : ''}">${num(n, u)}<p>${l}</p><small>${t}</small></div>`).join('')}</div></section>`;
}
// 見込みの幅ごとの過去の成績（「以上」の累計どうしの差から、その幅だけを出す）
const BANDS = [[.9, 1.01], [.85, .9], [.8, .85], [.75, .8], [.7, .75], [0, .7]];
function stepOf(x, p) {
  const s = [...(x.a?.core?.steps || []), ...(x.b?.core?.steps || [])], [lo, hi] = BANDS.find(b => p >= b[0] && p < b[1]) || BANDS.at(-1), at = c => { const q = s.filter(z => z.cut === c && z.n), n = q.reduce((a, z) => a + z.n, 0); return { n, k: q.reduce((a, z) => a + z.n * z.hit / 100, 0) }; };
  const A = at(lo), B = hi > 1 ? { n: 0, k: 0 } : at(hi), n = A.n - B.n; return n >= 20 ? { n, hit: 100 * (A.k - B.k) / n } : null;
}
function verdictCard(v) {
  const j = v.judge, c = v.call; if (!j) return c ? `<section><p class="lock">発走前に固定した結論は${c.waku}枠・${c.pick}番です。</p></section>` : '';
  const m = j.main, p = m.pick, same = !c || (c.waku === m.waku && c.pick === p.no), hit = v.result ? hitOf(v) : null;
  return `<section class="vd"><p class="sm">${v.level === 'skip' ? `見送り（${m.sub ? '取消あり' : '枠連と単勝の順位に差なし'}）` : `候補${m.waku}枠の優勢馬`}</p><div class="pick ${v.level === 'skip' ? 'sk' : ''}">${cloth(p.no, p.waku, 'l')}<div><h2>${esc(p.name)}</h2><p>${p.rank}番人気　${m.type}</p></div><p class="odds">${num(od(p.win), '倍')}<small>複勝 <b class="n">${od(p.pmin)}-${od(p.pmax)}</b></small></p></div>
  <p class="lock">${c ? `${ico('M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z', DIM, 16)}<span>${clock(v.fixedAt)}に固定${same ? '' : `した結論は${c.waku}枠・${c.pick}番`}</span>` : `<span>${v.result || v.final ? '確定オッズでの計算' : '結論は発走3分前に固定'}</span>`}${v.result ? hit ? `<b class="gold">${hit.place}着　複勝${hit.yen}円</b>` : `<b>3着外</b>` : ''}</p>${m.sub ? '<p class="note">この枠に取消の馬がいます。その票は同じ枠の馬に残るので、判定は見送りです。</p>' : ''}</section>`;
}
function riskCard(v) {
  if (!v.risk?.length) return ''; const a = report?.a?.weak, b = report?.b?.weak, ok = a?.n && b?.n && verdict(report.a, report.b, 'weak') === 'minus';
  return `<section class="warn"><p class="wl">人気馬に注意</p>${v.risk.map(h => `<div class="pick">${cloth(h.no, h.waku, 'l')}<div><h2>${esc(h.name)}</h2><p>${h.rank}番人気　単勝${od(h.win)}倍</p></div><p class="odds">${num(h.fr.toFixed(2), '倍')}<small>枠の支持÷見込み</small></p></div>`).join('')}${ok ? `<p class="note">同じ形の人気馬は過去${a.n + b.n}頭で3着内${((a.hit * a.n + b.hit * b.n) / (a.n + b.n)).toFixed(0)}%。同じ単勝の馬の${((a.base * a.n + b.base * b.n) / (a.n + b.n)).toFixed(0)}%より来ていません。</p>` : ''}</section>`;
}
// 根拠：大きな数字と短い説明。はっきりしたものだけ金
function reasonCard(v) {
  const j = v.judge; if (!j) return ''; const m = j.main, a = m.pick, b = m.two.find(h => h !== a), hot = model().placeHot, L = v.lead, q = [], p = a.pull == null ? null : Math.exp(a.pull), o = b?.pull == null ? null : Math.exp(b.pull);
  q.push([m.z >= 1, m.ratio == null ? '―' : m.ratio.toFixed(2), '倍', '枠連の支持', m.support == null ? '' : `${pct(m.support, 1)}（見込み${pct(m.expect, 1)}）`]);
  q.push([m.gap > 0, sgn(m.gap), '', '順位の乖離', `枠連${m.rank}位・単勝${m.winRank}位`]);
  q.push([p >= 1.1 && (!o || p > o), p == null ? '―' : p.toFixed(2), p == null ? '' : '倍', `${a.no}番の馬連の売れ方`, p == null ? 'オッズ待ち' : o ? `同じ枠の${b.no}番は${bai(o)}` : '同じ単勝の馬と比べて']);
  q.push([!!hot && a.ratio >= hot, a.ratio == null ? '―' : a.ratio.toFixed(2), a.ratio == null ? '' : '倍', `${a.no}番の複勝の売れ方`, '同じ単勝の馬と比べて']);
  if (v.spot) q.push([false, `${v.spot.group}`, '段目', '断層の位置', v.spot.text.replace(/（.*）/, '').replace(/、.*/, '')]);
  q.push([L?.sign === 'up', L?.x == null ? '―' : pt(L.waku), L?.x == null ? '' : 'pt', '直前の枠連の動き', L?.x == null ? '記録が2回たまると出ます' : `単勝の見込みは${pt(L.win)}pt`]);
  const s = j.sub; return sec('根拠', '', `<div class="fig">${q.map(([k, n, u, l, t]) => `<div class="${k ? 'on' : ''}">${num(n, u)}<p>${l}</p><small>${t}</small></div>`).join('')}</div>${s ? `<p class="note">もう1つの候補は${s.waku}枠（枠連${s.rank}位・乖離${sgn(s.gap)}・${s.type}）</p>` : ''}`);
}
// 3着内率の点と幅。縦の線が同じ単勝の馬の目安
const dots = (rows, max = 70) => `<div class="dt">${rows.map(([l, x, c = GOLD]) => { const at = v => Math.max(0, Math.min(100, 100 * v / max)), lo = x.lo ?? x.base + x.diffCi[0], hi = x.hi ?? x.base + x.diffCi[1]; return `<div><p>${l}<small>${x.n}${x.u || 'レース'}</small></p><div class="ax"><i class="ci" style="left:${at(lo).toFixed(1)}%;width:${(at(hi) - at(lo)).toFixed(1)}%"></i>${x.base == null ? '' : `<i class="bs" style="left:${at(x.base).toFixed(1)}%"></i>`}<i class="p" style="left:${at(x.hit).toFixed(1)}%;background:${c}"></i></div>${num(x.hit.toFixed(0), '%')}<b class="n bk">${x.back.toFixed(0)}<small>%</small></b></div>`; }).join('')}</div>`;
const tone = x => x.verdict === 'plus' || x.verdict === 'buy' ? GOLD : x.verdict === 'minus' ? WARN : WHITE;
const KEYS = '<p class="ax-k"><span><i class="p"></i>3着内率</span><span><i class="bs"></i>同じ単勝の馬の目安</span><span>右端は複勝の回収</span></p>';
function recordCard(v) {
  const p = report?.next, j = v.judge; if (!j) return ''; const a = p?.levels?.find(x => x.label === LEVEL[v.level]), t = p?.types?.find(x => x.label === j.main.type), q = [[`${LEVEL[v.level]}`, a], [j.main.type, t]].filter(x => x[1]?.all.n);
  if (!q.length) return wait('この形の過去成績', 'まだ集計できていません');
  const say = a?.verdict === 'plus' ? '「注目」の優勢馬は、同じ単勝の馬より来ています。ただし複勝を買い続けて増える水準ではありません。' : a?.verdict === 'buy' ? '前半・後半とも、複勝の回収が100%を超えています。' : '同じ単勝の馬との差は、確かめられていません。';
  return sec('この形の過去成績', '優勢の馬', `${KEYS}${dots(q.map(([l, x]) => [l, x.all, tone(x)]))}<p class="note">${say}過去分は確定オッズでの計算です。</p>`);
}
// 断層：人気順に並べ、右の端が段々に落ちていく。1.5倍以上の差で崖になる
function cliffCard(v) {
  const hs = v.odds.horses, lw = h => Math.log(1 / h.win), lo = lw(hs.at(-1)), hi = lw(hs[0]), W = h => 30 + 70 * (lw(h) - lo) / (hi - lo || 1), cd = v.judge?.main.waku, buy = new Map((v.buys || []).map(h => [h.no, h])), bad = new Set((v.risk || []).map(h => h.no));
  return sec('断層', v.final ? '確定オッズ' : v.lastAt ? clock(v.lastAt) + ' のオッズ' : '', `<div class="cl"><div class="ch cg"><span>人気</span><span></span><span></span><span>単勝</span><span>複勝</span></div>${hs.map((h, i) => {
    const l = v.odds.lines.find(x => x.after === i + 1), w = W(h), n = hs[i + 1] && W(hs[i + 1]);
    return `<div class="cr ${h.waku === cd ? 'on' : ''}"><i class="g" style="width:${w.toFixed(1)}%"></i><div class="cg"><span class="n k">${h.rank}</span>${cloth(h.no, h.waku)}<span class="nm">${esc(h.name)}${bad.has(h.no) ? '<em class="bad">注意</em>' : buy.has(h.no) ? '<em>馬連で人気</em>' : ''}</span><b class="n">${od(h.win)}</b><span class="n pl">${h.pmin ? `${od(h.pmin)}-${od(h.pmax)}` : '―'}</span></div></div>${l ? `<div class="cf ${l.level}" style="height:${Math.round(24 + 26 * Math.min(1.2, Math.log(l.ratio)))}px"><i style="left:${n.toFixed(1)}%;width:${(w - n).toFixed(1)}%"></i><b class="n">${l.ratio.toFixed(1)}<small>倍の断層</small></b></div>` : ''}`; }).join('')}</div>`);
}
function shapeCard(v) {
  const s = v.shape, C = [WHITE, '#A9A294', '#6E685C', '#2B2822'];
  return sec('荒れ具合', '', `<div class="ro"><div>${num(pct(s.upset).replace('%', ''), '%')}<p>4番人気以下が2頭以上、3着までに来る見込み</p></div><div class="rs2">${rough(s.stars, 2.6)}<b>${s.label}</b></div></div><div class="sb">${s.share.map((x, i) => `<i style="width:${pct(x, 1)};background:${C[i]}"></i>`).join('')}</div><div class="s4">${['1番人気', '2番人気', '3番人気', '4番以下'].map((l, i) => `<p>${l}<b class="n">${pct(s.share[i])}</b></p>`).join('')}</div>`);
}
function pairCard(v) {
  const j = v.judge; if (!j) return ''; const p = j.pairs.slice(0, 5);
  return sec('枠連の人気', `上位10組に${j.main.waku}枠が${j.main.times}回`, `<div class="pr">${p.map(x => `<div class="${x.a === j.main.waku || x.b === j.main.waku ? 'on' : ''}"><span class="n k">${x.rank}</span><p>${cloth(x.a, x.a, 's')}${cloth(x.b, x.b, 's')}</p>${num(od(x.odds), '倍')}</div>`).join('')}</div>`);
}
function buyCard(v) {
  if (!v.buys?.length) return ''; const t = report?.next?.tests?.buy;
  return sec('馬連で買われている馬', '同じ単勝の馬との比', `${v.buys.slice(0, 3).map(h => `<div class="pick md">${cloth(h.no, h.waku)}<div><h3>${esc(h.name)}</h3><p>${h.rank}番人気　単勝${od(h.win)}倍</p></div>${num(Math.exp(h.pull).toFixed(2), '倍', t?.verdict === 'plus' ? 'gold' : '')}</div>`).join('')}${t?.all?.n ? `<p class="note">過去${t.all.n}頭で3着内${t.all.hit.toFixed(0)}%。同じ単勝の馬の${t.all.base.toFixed(0)}%より${t.verdict === 'plus' ? '来ていますが' : '確かに来るとは言えず'}、複勝の回収は${t.all.back.toFixed(0)}%です。</p>` : ''}`);
}
const VAL = { 単勝人気: h => h.rank + '番', 複勝ズレ: h => h.placeGap == null ? '―' : (h.placeGap < 0 ? '−' : '+') + Math.abs(h.placeGap).toFixed(1), 複勝シェア: h => h.placeShare == null ? '―' : pct(h.placeShare, 1), 異常レシオ: h => h.ratio == null ? '―' : h.ratio.toFixed(2), '馬連・ワイド': h => h.pull == null ? '―' : Math.exp(h.pull).toFixed(2), 単勝の流れ: h => h.flow == null ? '―' : h.flow < -.03 ? '買われる' : h.flow > .03 ? '売られる' : '横ばい' };
function compareCard(v) {
  const j = v.judge; if (!j) return ''; const m = j.main, h = m.two[0];
  if (m.two.length < 2) return sec('馬番の比較', `${m.waku}枠は1頭だけ`, `<div class="fig">${['複勝ズレ', '複勝シェア', '異常レシオ', '馬連・ワイド'].map(k => `<div class="${k === '複勝ズレ' && h.placeGap >= PLACE_GAP ? 'on' : ''}">${num(VAL[k](h))}<p>${k}</p>${k === '複勝ズレ' ? `<small>基準 +${PLACE_GAP.toFixed(1)}</small>` : ''}</div>`).join('')}</div>`);
  const [a, b] = m.two, c = m.cmp || compare(a, b), best = c.best, side = x => `<div class="${x === best ? 'on' : ''}">${cloth(x.no, x.waku, 'l')}<b>${esc(x.name)}</b></div>`;
  return sec('馬番の比較', `${best.no}番が${c.left === c.right ? '人気上位' : `${c.known}項目中${Math.max(c.left, c.right)}項目で上`}`, `<div class="vs"><div class="vh">${side(a)}<span class="n">VS</span>${side(b)}</div>${c.rows.map(r => `<div class="vr"><b class="n ${r.win > 0 ? 'on' : ''}">${VAL[r.label](a)}</b><span>${r.label}</span><b class="n ${r.win < 0 ? 'on' : ''}">${VAL[r.label](b)}</b></div>`).join('')}</div>${m.horses.length > 2 ? `<p class="note">${m.waku}枠は${m.horses.length}頭。人気の上位2頭を比べています。</p>` : ''}`);
}
const past = v => form[v.id]?.runs, noForm = v => form[v.id] === undefined ? '読み込み中' : form[v.id] && form[v.id].months < 3 ? '近走を取り込み中です' : '近走の材料が足りません';
function flowCard(v, r) {
  const x = past(v) ? fourth(r, past(v)) : null; if (!x) return wait('4コーナーの並び', noForm(v) + (v.corner ? `。実際は ${esc(v.corner)}` : ''));
  const by = new Map(Object.values(r.entries).map(h => [h.no, h])), right = r.turn === '右', lo = x.horses[0].at, hi = Math.max(lo + .15, x.horses.at(-1).at), used = [], cd = v.judge?.main.waku, chk = report?.next?.corner?.b, CX = 180, CY = 262;
  const pts = x.horses.map(h => { const t = -64 + 128 * (h.at - lo) / (hi - lo); let l = 0; while (used.some(u => u.l === l && Math.abs(u.t - t) * Math.PI / 180 * (142 + l * 29) < 29)) l++; used.push({ t, l }); const R = 142 + l * 29, a = t * Math.PI / 180 * (right ? -1 : 1); return { h: by.get(h.no), known: h.known, x: CX + R * Math.sin(a), y: CY - R * Math.cos(a) }; }), deep = Math.max(...used.map(u => u.l)), top = Math.max(0, CY - 142 - deep * 29 - 24);
  const path = R => { const a = 72 * Math.PI / 180; return `M${CX - R * Math.sin(a)} ${CY - R * Math.cos(a)}A${R} ${R} 0 0 1 ${CX + R * Math.sin(a)} ${CY - R * Math.cos(a)}`; };
  return sec('4コーナーの並び', x.pace ? `先行しそうな馬 ${x.front}頭　ペース${{ H: '速い', M: 'ふつう', S: '遅い' }[x.pace]}` : '', `<svg class="tr" viewBox="0 ${top.toFixed(0)} 360 ${(232 - top).toFixed(0)}" role="img" aria-label="予測した並び：${x.horses.map(h => h.no).join('、')}"><path d="${path(142 + deep * 14.5)}" fill="none" stroke="#15130F" stroke-width="${32 + deep * 29}"/><path d="${path(122)}" fill="none" stroke="${WHITE}" stroke-width="2"/><text x="${right ? 330 : 30}" y="228" text-anchor="middle" font-family="Zen Kaku Gothic New" font-size="12" fill="${DIM}">前</text><text x="${right ? 30 : 330}" y="228" text-anchor="middle" font-family="Zen Kaku Gothic New" font-size="12" fill="${DIM}">後ろ</text>${pts.map(p => `<g opacity="${p.known ? 1 : .4}"><rect x="${(p.x - 12.5).toFixed(1)}" y="${(p.y - 12.5).toFixed(1)}" width="25" height="25" rx="4" fill="${COLOR[p.h.waku]}" ${p.h.waku === cd ? `stroke="${GOLD}" stroke-width="2.5"` : ''}/><text x="${p.x.toFixed(1)}" y="${(p.y + 6.2).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed" font-size="18" font-weight="800" fill="${INK[p.h.waku]}">${p.h.no}</text></g>`).join('')}</svg>${v.corner ? `<p class="real"><span>実際</span><b class="n">${esc(v.corner)}</b></p>` : ''}<p class="note">南関での近5走の位置から出した予測です。${x.known < x.n ? `薄い${x.n - x.known}頭は南関の近走がありません。` : ''}${chk?.n ? `過去${chk.n}レースでの一致度は${chk.rho.toFixed(2)}（1で完全一致、0で無関係）。` : ''}</p>`);
}
function chart(series, t, fmt) {
  const pts = series.flatMap(s => s.p), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), X = x => 6 + 280 * (x - x0) / (x1 - x0 || 1), Y = y => 16 + 92 * (1 - (y - y0) / (y1 - y0 || 1)), tx = (x, y, a, c, s, w = 500, f = 'Barlow Condensed', z = 17) => `<text x="${x}" y="${y}" text-anchor="${a}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`;
  return `<svg class="gr" viewBox="0 0 360 134" role="img" aria-label="推移">${series.map(s => { const e = s.p.at(-1); return `<path d="M${s.p.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="3" stroke-linejoin="round" ${s.d ? 'stroke-dasharray="2 5" stroke-linecap="round"' : ''}/><circle cx="${X(e[0]).toFixed(1)}" cy="${Y(e[1]).toFixed(1)}" r="4.5" fill="${s.c}"/>${tx(296, Y(e[1]) + 6, 'start', s.c, `${s.l} ${fmt(e[1])}`, 700)}`; }).join('')}${[x0, x1].map((x, i) => tx(X(x), 130, i ? 'end' : 'start', DIM, x >= t ? '締切後' : `${Math.round((t - x) / 6e4)}分前`, 500, 'Zen Kaku Gothic New', 12)).join('')}</svg>`;
}
function charts(v, r) {
  const j = v.judge, t = postMs(r), s = v.snaps?.filter(x => x.at) || []; if (!j || !t || s.length < 2) return wait('オッズの動き', v.final && !s.length ? 'このレースは時刻ごとの記録がありません' : '記録が2回たまると出ます');
  const line = (get, l, c, d) => ({ l, c, d, p: s.map(x => [x.at, get(x)]).filter(p => p[1] != null && Number.isFinite(p[1])) }), a = j.main.two.map((h, i) => line(x => x.odds.win[h.no], h.no + '番', i ? DIM : GOLD)).filter(x => x.p.length > 1), b = [line(x => marketFrames(x.odds.waku)?.frames[j.main.waku], j.main.waku + '枠', GOLD)].filter(x => x.p.length > 1);
  return sec('オッズの動き', '', `${b.length ? `<h3>枠連の支持</h3>${chart(b, t, y => pct(y))}` : ''}${a.length ? `<h3>単勝オッズ</h3>${chart(a, t, y => y.toFixed(1))}` : ''}`);
}
function indexCard(v, r) {
  const fm = report?.next?.form, x = past(v) && fm ? index(r, past(v), fm) : null; if (!x) return wait('指数', !fm && past(v) ? '重みを検証中です' : noForm(v));
  const rk = new Map((v.odds?.horses || []).map(h => [h.no, h.rank])), t = report.next.tests?.form, by = new Map(Object.values(r.entries).map(h => [h.no, h])), rows = allIndex ? x.rows : x.rows.slice(0, 5), hi = x.rows[0].point, lo = x.rows.at(-1).point;
  return sec('指数', '50がこのレースの平均', `<div class="ix">${rows.map(h => `<div><span class="n k">${h.rank}</span>${cloth(h.no, by.get(h.no).waku)}<div><p>${esc(h.name)}<small>${rk.get(h.no) ? rk.get(h.no) + '番人気' : ''}${h.n ? '' : '　南関の近走なし'}</small></p><i style="width:${Math.max(3, 100 * (h.point - lo) / (hi - lo || 1)).toFixed(0)}%"></i></div>${num(h.point)}</div>`).join('')}</div>${x.rows.length > 5 ? `<button class="more" data-act="index"><span>${allIndex ? '上位5頭にする' : `全${x.rows.length}頭を見る`}</span></button>` : ''}<p class="note">${PARTS.filter((_, k) => fm.w[k] > 0).join('・')}から計算し、オッズは使っていません。${t?.verdict === 'plus' ? '単勝オッズに足すと、当たり方が良くなりました。' : '単勝オッズに足しても当たり方は良くなっていません。参考です。'}</p>`);
}
const KIND = ['単勝', '複勝', '枠連', '馬連', 'ワイド', '枠単', '馬単', '3連複', '3連単'];
function resultCard(v) {
  const x = v.result; if (!x) return ''; const o = new Map((v.odds?.horses || []).map(h => [h.no, h])), rows = allRows ? x.rows : x.rows.slice(0, 3);
  return sec('結果', '', `<div class="rl">${rows.map(e => `<div><b class="n pl">${e.place}</b>${cloth(e.no, e.waku)}<div><p>${esc(e.name)}</p><small>${esc(e.jockey)}　${esc(e.sex || '')}${e.age || ''}　${e.bw ? `${e.bw}kg${e.bwd ? `(${esc(e.bwd)})` : ''}` : ''}</small></div><p class="ti"><b class="n">${esc(showTime(e.time))}</b><small>${o.get(e.no) ? o.get(e.no).rank + '番人気' : ''}</small></p></div>`).join('')}</div>${x.rows.length > 3 ? `<button class="more" data-act="rows"><span>${allRows ? '3着までにする' : '全着順を見る'}</span></button>` : ''}${x.pays ? `<div class="py">${KIND.map(k => x.pays[k]?.length ? `<div><span>${k}</span><div>${x.pays[k].map(([c, y, p]) => `<p><b class="n">${esc(c)}</b><b class="n y">${y.toLocaleString()}<small>円</small></b><small>${p ? p + '番人気' : ''}</small></p>`).join('')}</div></div>` : '').join('')}</div>` : ''}`);
}
function race(id) {
  const back = `<a class="bk" href="#/" aria-label="レース一覧">${ico('M15 5l-7 7 7 7')}</a>`, r = db[id]; if (!r) return `<header class="bar">${back}</header><p class="none">${fresh ? 'このレースのデータがありません。' : '読み込み中…'}</p>`;
  const v = raceView(r, Date.now(), model()), on = v.state !== 'wait', open = v.left > 0 && !v.result;
  return `<header class="bar rc">${back}<h1>${v.venue}<b class="n">${v.no}R</b></h1><span class="sp"></span>${RELOAD}${starBtn(id)}</header>
  <div class="mt"><div><p>${esc(v.name)}</p><p class="sm">${v.dist ? `ダ${v.dist}m　` : ''}${v.runners}頭${v.going ? `　${esc(v.going)}` : ''}</p></div><div>${open ? `<p class="cd" data-post="${postMs(r)}">${cd(postMs(r) - Date.now())}</p>` : `<b class="n">${v.post || '--:--'}</b>`}<small>${open ? `${v.post} 発走` : v.result ? '確定' : '発走済み'}</small></div></div>
  ${!on ? `<div class="hero">${scope([], { size: 358, center: EMPTY(['計測前', '発走15分前から始まります']) })}</div>${flowCard(v, r)}${indexCard(v, r)}` : heroCard(v) + axisCard(v) + verdictCard(v) + riskCard(v) + reasonCard(v) + recordCard(v) + cliffCard(v) + shapeCard(v) + pairCard(v) + buyCard(v) + compareCard(v) + flowCard(v, r) + charts(v, r) + indexCard(v, r)}${resultCard(v)}`;
}

// ---- 成績
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / 2 / n, e = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [100 * (c - e) / d, 100 * (c + e) / d]; };
const own = rows => { const n = rows.length, k = rows.filter(r => r.hit).length, [lo, hi] = wilson(k, n); return { n, k, hit: 100 * k / n, back: mean(rows.map(r => r.yen)), lo, hi, base: null, bc: k >= 5 ? boot(rows, q => mean(q.map(r => r.yen))) : null }; };
const LIVE = [['注目', r => r.level === 'see'], ['ふつう', r => r.level === 'normal'], ['見送り', r => r.level === 'skip'], ...TYPES.map(t => [t, r => r.type === t]), ...VENUES.map(t => [t, r => r.venue === t]), ['乖離+2以上', r => r.gap >= 2], ['乖離+1', r => r.gap === 1]], MARKS = [['馬連で買われた馬', r => r.buys || []], ['注意の人気馬', r => r.risk || []]];
function livePart() {
  const rows = score?.rows || []; if (!rows.length) return sec('自動採点', '', `<p class="none">次の南関の開催日から始まります。発走3分前の結論を保存し、書き換えずに結果で採点します。${score?.wait ? `結果待ちは${score.wait}レースです。` : ''}</p>`);
  const o = own(rows), g = [...LIVE.map(([l, f]) => [l, rows.filter(f)]), ...MARKS.map(([l, f]) => [l, rows.flatMap(f)])].map(([l, q]) => [l, q]).filter(x => x[1].length), big = g.filter(x => x[1].length >= 20), few = g.filter(x => x[1].length < 20);
  return sec('自動採点', '発走前に固定した結論だけ', `<div class="fig f3"><div>${num(o.n)}<p>レース</p></div><div>${num(o.hit.toFixed(0), '%')}<p>3着内率</p><small>${o.lo.toFixed(0)}〜${o.hi.toFixed(0)}%</small></div><div>${num(o.back.toFixed(0), '%')}<p>複勝の回収率</p><small>${o.bc ? `${o.bc[0].toFixed(0)}〜${o.bc[1].toFixed(0)}%` : ''}</small></div></div>${big.length ? dots(big.map(([l, q]) => [l, { ...own(q), u: '件' }, WHITE])) : ''}${few.length ? `<p class="note">20件まで率を出さないもの：${few.map(([l, q]) => `${l} ${q.length}件中${q.filter(r => r.hit).length}回`).join('、')}</p>` : ''}<p class="note">小さい幅は、偶然でぶれる範囲です。${o.n < 100 ? `まだ${o.n}レースなので、良し悪しは言えません。` : ''}結果待ちは${score.wait}レースです。</p>
  <details><summary>1レースずつ見る</summary>${rows.slice(-40).reverse().map(r => `<p class="lg"><span class="n">${jday(r.date)[0]}</span><span>${r.venue}<b class="n">${r.no}R</b></span>${cloth(r.pick, r.waku, 's')}<span>${LEVEL[r.level]}</span><b class="${r.hit ? 'gold' : ''}">${r.place ? r.place + '着' : '―'}${r.hit ? ` ${r.yen}円` : ''}</b></p>`).join('')}</details>`);
}
function axisPart() {
  const x = report?.next?.axis, rs = score?.axes || [], live = [['自信あり（85%以上）', rs.filter(r => r.p >= HIGH)], ['ふつう（70〜85%）', rs.filter(r => r.p >= MID && r.p < HIGH)], ['見送り（70%未満）', rs.filter(r => r.p < MID)]].filter(q => q[1].length);
  const lv = rs.length ? `<h3>発走前に固定した軸馬</h3><div class="at">${live.map(([l, q]) => `<div><p>${l}</p><span>${q.length}レース</span><b class="n">${(100 * q.filter(r => r.hit).length / q.length).toFixed(0)}<small>%</small></b><span>${mean(q.map(r => r.yen)).toFixed(0)}%</span></div>`).join('')}</div>` : '<p class="none">発走前に固定した軸馬の採点は、次の南関の開催日から始まります。</p>';
  if (!x?.a?.core) return sec('軸馬', '3着以内に来た率', lv + '<p class="note">過去のレースでの成績は集計中です。</p>');
  const S = [x.a, x.b].filter(q => q?.core), sum = (f, g) => S.reduce((a, q) => { const z = f(q); return a + (z?.n ? g(z) : 0); }, 0), tot = sum(q => q.core, z => z.n), line = (l, f, c = '') => { const n = sum(f, z => z.n), k = sum(f, z => z.n * z.hit / 100), y = sum(f, z => z.n * z.back); return n ? `<div class="${c}"><p>${l}</p><span>${n}レース</span><b class="n">${(100 * k / n).toFixed(0)}<small>%</small></b><span>${(y / n).toFixed(0)}%</span></div>` : ''; };
  return sec('軸馬', '3着以内に来た率', `${lv}<h3>過去のレース</h3><div class="at"><div class="hd2"><p>見込み</p><span>対象</span><span>3着内</span><span>複勝回収</span></div>${[.9, .85, .8, .7].map(c => line(`${c * 100}%以上`, q => q.core.steps.find(z => z.cut === c), c >= HIGH ? 'on' : '')).join('')}${line('全レース', q => q.core)}${line('1番人気（くらべる相手）', q => q.fav, 'fv')}</div><p class="note">${x.from.slice(0, 7).replace('-', '年')}月からの${tot}レース（枠連のある9頭以上）。その月より前のデータだけで決めた式で当てています。確定オッズでの計算なので、発走前のオッズでは少し変わります。複勝を買い続けて増える水準ではありません。</p>`);
}
const SAY = { see: '「注目」の優勢馬', skip: '「見送り」の優勢馬', pull: '馬連・ワイドの売れ方（全馬）', hot: '異常レシオが高い馬', form: '指数（全馬）', formMid: '指数1位の4番人気以下', above: '断層のすぐ上の優勢馬', pick: '優勢馬（全レース）', buy: '馬連で買われた馬', buyMid: '馬連で買われた4番人気以下' }, SAY0 = { frame: '枠のズレ（連対する枠を読む）', all: '枠のズレ（全馬の3着内）', mid: '枠のズレ（4番人気以下）', mark: '枠連で売れすぎの中穴馬', weak: '枠連で売れない人気馬', above: '断層のすぐ上の中穴馬', below: '断層のすぐ下の中穴馬', both: '売れすぎで断層のすぐ上の中穴馬' };
const RES = { buy: ['買える水準', GOLD], plus: ['効いた', GOLD], minus: ['来なかった', WARN], none: ['確かでない', DIM], short: ['数が足りない', DIM] };
function pattern() {
  const p = report?.next, ok = p?.types, g = (t, q) => `<h3>${t}</h3>${dots(q.filter(x => x.all.n >= 20).map(x => [x.label, x.all, tone(x)]))}`, tests = [...(ok ? NEW_TESTS.filter(([k]) => p.tests[k]).map(([k, l]) => [p.tests[k].verdict, SAY[k] || l]) : []), ...(report?.a ? TESTS.map(([k, l]) => [verdict(report.a, report.b, k), SAY0[k] || l]) : [])], rank = { buy: 0, plus: 1, minus: 2, none: 3, short: 4 };
  return `<header class="bar">${LOGO}</header><h1 class="ph">成績</h1>${axisPart()}${livePart()}
  ${!ok ? wait('過去の集計', '南関の過去レースを集計しています') : sec('過去の集計', `${p.from.slice(0, 7).replace('-', '年')}月〜${p.to.slice(0, 7).replace('-', '年')}月　${p.n}レース`, `<p class="note">候補枠の優勢馬の複勝を、毎レース1頭ずつ買った成績です。確定オッズでの計算なので、発走5分前の成績とは少し違います。</p>${KEYS}${g('見る価値', p.levels)}${p.tests.buy && report.a?.weak ? `<h3>馬ごとの印</h3>${dots([['馬連で買われた馬', { ...p.tests.buy.all, u: '頭' }, tone(p.tests.buy)], ['注意の人気馬', (({ a: { weak: a }, b: { weak: b } }) => { const n = a.n + b.n, w = f => (a[f] * a.n + b[f] * b.n) / n; return { n, u: '頭', hit: w('hit'), base: w('base'), back: w('back'), diffCi: [Math.min(a.diffCi[0], b.diffCi[0]), Math.max(a.diffCi[1], b.diffCi[1])] }; })(report), WARN]])}` : ''}${g('型', p.types)}${g('乖離', p.gaps)}${g('競馬場', p.venues)}<p class="note">金は前半（9月まで）と後半（10月から）の両方で目安より来たもの、朱は両方で来なかったものです。${[...p.levels, ...p.types, ...p.gaps, ...p.venues].some(x => x.all.back > 100) ? '' : '複勝の回収が100%を超えた形はありません。'}</p>`)}
  ${ok ? sec('荒れ具合は当たるか', '4番以下が2頭以上来た率', `<div class="ud">${[0, 1, 2, 3, 4].map(i => { const x = p.stars.b[i], y = p.stars.a[i]; return `<div>${num(x.upset == null ? '―' : x.upset.toFixed(0), '%')}<i style="height:${(x.upset || 0) * 1.7}px"><u style="bottom:${(y.upset || 0) * 1.7}px"></u></i>${rough(i + 1)}</div>`; }).join('')}</div><p class="note">4番人気以下が2頭以上、3着までに来たレースの割合です。棒が10月から、横線が9月まで。右の段ほど荒れる見込みのレースです。</p>`) : ''}
  ${tests.length ? sec('何が効いたか', '前半・後半の両方で確かめる', `<div class="ts">${tests.sort((a, b) => rank[a[0]] - rank[b[0]]).map(([k, l]) => `<p><b style="color:${RES[k][1]}">${RES[k][0]}</b><span>${l}</span></p>`).join('')}</div>`) : ''}`;
}
// ---- 見方
function about() {
  const demo = [1.05, .92, 1, .8, 1.02, 1.36, .96, 1.04].map((ratio, i) => ({ waku: i + 1, ratio, expect: [.2, .15, .3, .45, .25, .3, .2, .15][i] })), q = [['計器', '扇の1つが1つの枠です。扇の幅はその枠の人気、白い輪は単勝オッズから計算した枠連の見込みです。輪からはみ出すほど、枠連で余計に売れています。届かない枠は売れていません。トップ画面では外の目盛りが発走までの残り時間で、1周が60分です。'], ['軸馬', '3着以内に来る見込みがいちばん高い1頭です。単勝の支持に、その馬の枠が枠連でも売れているか、次の馬との間に断層があるかを足して計算します。85%以上を「自信あり」、70%未満を「見送り」とします。計器では内側の白い弧がその馬の枠です。'], ['候補枠と乖離', '枠連の人気が2位と3位の枠が候補です。乖離は、単勝で見た順位から枠連の順位を引いた数です。大きいほうを先に出します。'], ['注目・見送り', `乖離が+1以上で、枠連の支持がふだんのばらつきより多ければ「注目」。乖離が0以下か、取消馬のいる枠は「見送り」です。${MIN_FIELD}頭未満は対象外です。`], ['優勢馬', '候補枠の人気上位2頭を、単勝人気・複勝ズレ・複勝シェア・異常レシオ・馬連ワイド・単勝の流れの6項目で比べ、多く上回ったほうです。同数なら人気上位です。'], ['型', `候補枠の人気上位2頭の組み合わせです。片方が単勝${EXTREME}倍以上なら片極端型、人気差1なら並び型、2なら中間型、3以上なら離れ型、1頭だけなら1頭枠です。`], ['断層', '人気順に見て、すぐ上の馬の1.5倍以上オッズが離れた所です。2倍以上は太い線にしています。'], ['人気馬に注意', '1〜3番人気なのに、その枠が枠連で売れていない馬です。過去の検証では、同じ単勝の馬より来ていません。'], ['売れ方の倍率', '馬連や複勝での売れ方を、同じ単勝オッズの馬の平均と比べた数です。1.00倍がふつうです。'], ['結論の固定', '発走3分前に結論を保存し、あとから書き換えません。結果が出たら自動で採点します。判定に使うのは、発走15〜3分前のうち5分前にいちばん近いオッズです。'], ['データ', '地方競馬公式のデータダウンロードだけを、決められた間隔（2分に1回まで）で使います。対象は浦和・船橋・大井・川崎です。']];
  return `<header class="bar">${LOGO}</header><h1 class="ph">見方</h1><div class="hero">${scope(demo, { size: 300, mark: 6, risk: [4], center: `<text x="180" y="174" text-anchor="middle" font-family="Zen Kaku Gothic New" font-size="16" font-weight="900" fill="${GOLD}">6枠が売れ</text><text x="180" y="202" text-anchor="middle" font-family="Zen Kaku Gothic New" font-size="16" font-weight="900" fill="${WARN}">4枠は売れず</text>` })}</div><p class="note ce">説明用の図です</p><dl class="ab">${q.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="note">オッズの最終取得 ${info.odds_ok ? clock(Date.parse(info.odds_ok)) : 'まだ'}　出馬表と結果 ${info.race_ok ? clock(Date.parse(info.race_ok)) : 'まだ'}</p><a class="more" href="/potun"><span>前の地方版（全場）を開く</span></a>`;
}
function panel(on) {
  if (!on) { sheet.hidden = true; sheet.innerHTML = ''; return; }
  sheet.innerHTML = `<button class="shade" data-act="close" aria-label="閉じる"></button><div class="pn" role="dialog" aria-label="開催日を選ぶ"><h2>開催日</h2><div>${dates.map(d => { const [a, b] = jday(d); return `<button data-date="${d}" aria-pressed="${d === date}"><b class="n">${a}</b>${b}</button>`; }).join('') || '<p class="none">まだ記録がありません。</p>'}</div></div>`; sheet.hidden = false;
}
let shown = '';
function render() {
  const h = decodeURIComponent(location.hash.slice(1) || '/'), k = h.startsWith('/pattern') ? 1 : h.startsWith('/about') ? 2 : 0, body = h.startsWith('/race/') ? race(h.slice(6)) : k === 1 ? pattern() : k === 2 ? about() : home(), out = (err ? `<p class="err" role="alert">${esc(err)}</p>` : '') + body;
  nav.innerHTML = [['#/', 'レース', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v5M12 16v5M3 12h5M16 12h5'], ['#/pattern', '成績', 'M4 20V10M10 20V4M16 20v-8M22 20H2'], ['#/about', '見方', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5']].map(([u, l, d], i) => `<a href="${u}" ${i === k ? 'aria-current="page"' : ''}>${ico(d, i === k ? GOLD : '#8A8375')}${l}</a>`).join('');
  if (out === shown) return;
  main.classList.toggle('in', main.dataset.at !== h || !shown); if (info.now) main.dataset.at = h; main.innerHTML = shown = out;
}
async function getForm(id) { if (!id || form[id]?.runs) return; try { const j = await (await fetch('/api/frame/form?id=' + encodeURIComponent(id))).json(); form[id] = j.ok ? j : null; } catch { form[id] = null; } render(); }
const raceId = () => { const h = decodeURIComponent(location.hash); return h.startsWith('#/race/') ? h.slice(7) : null; };
// 前に開いたときの控えをまず出し、裏で最新を取りに行く。サーバーが眠っていたら、起きるまで聞き直す
let auto = true, fresh = false, tries = 0, again = 0;
const ask = async (u, ms = 25000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { cache: 'no-store', signal: c.signal }), j = await r.json(); if (!r.ok || !j.ok) throw Error(j.error); return j; } finally { clearTimeout(t); } };
const today = t => new Date(Date.parse(t) + 9 * 36e5).toISOString().slice(0, 10);
function take(j) {
  for (const x of Object.values(j.races)) for (const s of x.snaps) if (typeof s.at === 'string') s.at = Date.parse(s.at);
  db = { ...db, ...j.races }; dates = j.dates; if (auto) { const t = today(j.now); date = dates.includes(t) ? t : j.date; } info = j;
}
async function sync() {
  const id = raceId(), m = /^(\d{4})(\d\d)(\d\d)-/.exec(id || ''), want = m ? `${m[1]}-${m[2]}-${m[3]}` : auto ? null : date; clearTimeout(again);
  try {
    let j = await ask('/api/frame/day' + (want ? '?date=' + want : '')); take(j); if (!want && date !== j.date) take(j = await ask('/api/frame/day?date=' + date));
    fresh = true; tries = 0; err = j.error ? `公式のデータを取れませんでした。${j.error}` : ''; if (auto && j.date === date) save('day', j);
  } catch {
    tries++; if (tries <= 20) again = setTimeout(sync, tries < 4 ? 3000 : 8000);
    err = tries > 20 ? '最新のデータを取れませんでした。少し待って、更新を押してください。' : tries < 2 ? err : info.now ? '前回の画面です。最新のデータを取りに行っています。' : 'サーバーを起こしています。1分ほどかかることがあります。';
  }
  render(); getForm(raceId());
}
async function syncScore() { try { const j = await (await fetch('/api/frame/score', { cache: 'no-store' })).json(); if (j.ok) { score = j; save('score', j); render(); } } catch { /* 採点がなくても画面は使える */ } }
async function syncReport() { try { const j = await (await fetch('/api/frame/report')).json(); if (j.report) { report = j.report; save('report', report); render(); } } catch { /* 成績がなくても画面は使える */ } }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.act;
  if (b.dataset.star) { const id = b.dataset.star; mine.has(id) ? mine.delete(id) : mine.add(id); save('mine', [...mine]); render(); }
  else if (b.dataset.date) { date = b.dataset.date; auto = false; panel(); if (raceId()) location.hash = '#/'; render(); sync(); }
  else if (b.dataset.tab) { tab = b.dataset.tab; save('tab', tab); render(); }
  else if (a === 'rows') { allRows = !allRows; render(); } else if (a === 'index') { allIndex = !allIndex; render(); } else if (a === 'reload') sync(); else if (a === 'close') panel(); else if (a === 'days') panel(true);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') panel(); });
addEventListener('hashchange', () => { err = ''; allRows = allIndex = false; panel(); render(); scrollTo(0, 0); sync(); });
setInterval(() => { for (const el of document.querySelectorAll('[data-post]')) { const t = cd(el.dataset.post - Date.now()); if (el.innerHTML !== t) el.innerHTML = t; } }, 1000);
{ const j = load('day', null); report = load('report', null); score = load('score', null); if (j?.races) try { take(j); } catch { info = {}; } }
render(); setTimeout(() => { if (!fresh && !err) { err = info.now ? '前回の画面です。最新のデータを取りに行っています。' : 'サーバーを起こしています。1分ほどかかることがあります。'; render(); } }, 5000); sync().then(() => { syncReport(); syncScore(); }); setInterval(() => document.hidden || sync(), 60000); setInterval(() => { if (!document.hidden) { syncScore(); syncReport(); } }, 600000); document.addEventListener('visibilitychange', () => document.hidden || sync());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* なくても動く */ });
