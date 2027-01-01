import { VENUES } from './nar.mjs';
import { raceView, postMs, nextOdds } from './view.mjs';
import { marketFrames } from './frame.mjs';
import { RULE, compare, PLACE_GAP, EXTREME, MIN_FIELD, TYPES } from './rules.mjs';
import { TESTS, verdict } from './verify.mjs';
import { NEW_TESTS } from './evolve.mjs';
import { MODEL } from './model.mjs';
import { fourth, showTime } from './form.mjs';
import { boot, mean } from './stats.mjs';
import { ladder, COLOR, INK, EDGE } from './waku.mjs';
import { scope, gate, onPhoto, reading, core, word } from './scope.mjs';
import { flow, isLeft, isNight } from './flow.mjs';
import { LOGO } from './logo.mjs';
import { simCard, openSim } from './sim.mjs';
import { bodyLine, waitNote, ABOUT } from './body.mjs';
import { abilities, power } from './ability.mjs';
import { horseSheet } from './horse.mjs';
import { tagOf, textOf, movers, lineOf, noteOf, riskNote, axisNote, sheetNote, ABILITY, TITLE } from './move.mjs';

const $ = s => document.querySelector(s), main = $('#main'), nav = $('#nav'), sheet = $('#sheet'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('frame:' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('frame:' + k, JSON.stringify(v)); } catch { /* 保存できなくても画面は使える */ } };
let db = {}, dates = [], date = null, info = {}, report = null, err = '', allRows = false, allIndex = false, score = null;
const got = new Set(); // 中身を受け取った開催日。まだの日は「ありません」と言わず、読み込み中と出す
const form = {}, model = () => ({ ...MODEL, ...(report?.model || {}) }), LEVEL = { see: '注目', normal: 'ふつう', skip: '見送り' };
const GOLD = '#F3D58A', WARN = '#FF6B4A', DIM = '#A9A294', WHITE = '#F4F1EA';
const pct = (v, d = 0) => (100 * v).toFixed(d) + '%', od = v => v == null ? '―' : v.toFixed(1), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v), clock = t => new Date(t).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' }), bai = v => v.toFixed(2) + '倍', pt = v => (v >= 0 ? '+' : '−') + Math.abs(100 * v).toFixed(1);
const jday = d => { const [, m, x] = d.split('-').map(Number); return [`${m}/${x}`, '日月火水木金土'[new Date(d + 'T00:00:00Z').getUTCDay()]]; };
const cloth = (no, waku, c = '') => `<span class="c ${c}" style="background:${COLOR[waku]};color:${INK[waku]};border-color:${EDGE[waku]}">${no}</span>`, link = id => '#/race/' + encodeURIComponent(id), num = (v, u = '', c = '') => `<b class="n ${c}">${v}${u ? `<small>${u}</small>` : ''}</b>`;
const ico = (d, c = WHITE, n = 22) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
// 更新ボタン。左に、いま画面に出ているオッズの時刻を添える（今日の開催だけ）
const isToday = d => !!info.now && d === today(info.now), oddsAt = () => info.odds_ok && isToday(today(info.odds_ok)) ? clock(Date.parse(info.odds_ok)) : '';
const RELOAD = `<button class="ib" data-act="reload" aria-label="最新に更新する">${ico('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', GOLD, 20)}<span>更新</span></button>`, when = at => at ? `<small>オッズ<b class="n">${at}</b></small>` : '', reload = at => `<span class="rl">${when(at)}${RELOAD}</span>`;
const h2 = (t, s = '') => `<div class="h"><h2>${t}</h2>${s ? `<p>${s}</p>` : ''}</div>`, sec = (t, s, body, c = '') => `<section class="${c}">${h2(t, s)}${body}</section>`, wait = (t, why = '材料がまだ揃っていません') => `<section>${h2(t)}<p class="none">${why}</p></section>`;
const rough = (n, k = 1) => `<svg class="rg" width="${26 * k}" height="${16 * k}" viewBox="0 0 26 16" role="img" aria-label="荒れ度 5段階中${n}">${[1, 2, 3, 4, 5].map(i => `<rect x="${(i - 1) * 5.4}" y="${16 - i * 3.2}" width="3.8" height="${i * 3.2}" fill="${i <= n ? n > 3 ? WARN : GOLD : '#39352C'}"/>`).join('')}</svg>`;
const hitOf = v => { const no = v.call?.pick ?? v.judge?.main.pick.no, e = v.result?.rows.find(x => x.no === no), yen = v.result?.pay?.[no]; return yen ? { no, place: e?.place ?? '―', yen } : null; };
// 軸馬：3着内の見込みがいちばん高い馬。発走前に固定したものがあれば、そちらを出す
const GRADE = { high: '自信あり', mid: 'ふつう', low: '見送り' }, axTone = a => a.grade === 'high' ? 'hi' : a.grade === 'low' ? 'lo' : '';
const axisIn = v => { const c = v.axisCall, a = v.axis; if (!c) return a || null; const h = v.odds?.horses.find(x => x.no === c.no) || {}; return a?.no === c.no ? { ...a, p: c.p, f: c.f, grade: c.grade } : { ...h, ...c }; };
const axDone = (v, a) => { const e = v.result.rows.find(x => x.no === a.no), y = v.result.pay?.[a.no]; return e?.place <= 3 ? `<b class="ok">${e.place}着${y ? `<small>複勝${y}円</small>` : ''}</b>` : '<b class="ng">3着外</b>'; };
const pOf = (v, no) => { const a = axisIn(v); return a?.no === no ? a.p : v.ps?.find(x => x.no === no)?.p ?? null; };      // その馬が3着以内に来る見込み
const past3 = (x, f) => { const q = [x?.a, x?.b].map(z => z && f(z)).filter(z => z?.n), n = q.reduce((s, z) => s + z.n, 0), w = k => q.reduce((s, z) => s + z.n * z[k], 0) / n; return n ? { n, hit: w('hit'), back: w('back') } : null; };
// 馬名の出る所に付ける印。タップすると、その馬の能力値の画面が開く
const tapH = no => ` data-h="${no}" role="button" tabindex="0" aria-haspopup="dialog"`;
const nameOf = (v, no) => Object.values(db[v.id]?.entries || {}).find(e => e.no === no)?.name || '';

// ---- 共通の見出し
const fw = (w, c = '') => `<span class="w k${w} ${c}">${w}</span>`;
const gapBig = g => `<p class="gp ${g > 0 ? 'up' : ''}"><small>乖離</small><b class="n">${sgn(g)}</b></p>`;
const left = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${num(h, '時間')}${num(m, '分')}` : s >= 900 ? num(m, '分') : num(`${m}:${String(s % 60).padStart(2, '0')}`); };
const leftOf = v => v.result ? '確定' : v.left == null ? '' : v.left > 0 ? `あと<span data-to="${postMs(db[v.id])}">${left(postMs(db[v.id]) - Date.now())}</span>` : '発走済み';
// オッズの計測は発走15分前から。まん中の時計は、それまでの残り時間
const OPEN = 15, openMs = v => postMs(db[v.id]) - OPEN * 6e4, openAt = v => v.post ? clock(openMs(v)) + 'ごろ' : '発走15分前', field = v => Object.values(db[v.id]?.entries || {}).filter(e => !/取消|除外/.test(e.out || '')).sort((a, b) => a.no - b.no);
const clockFace = (y, big, x = 180) => v => v.left > OPEN ? `${word(y, 'オッズまで', big * .3, 700, '#C9BFA6', undefined, x)}<text class="tk0" data-svg="1" data-to="${openMs(v)}" x="${x}" y="${y + big * .95}" text-anchor="middle" font-family="Barlow Condensed" font-size="${big}" font-weight="800" fill="${WHITE}">${face(openMs(v) - Date.now())}</text>` : ended(v) ? word(y + big * .5, v.result ? '確定' : '発走済み', big * .42, 900, WHITE, undefined, x) : word(y + big * .5, '計測中', big * .46, 900, GOLD, undefined, x);
const face = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = x => String(x).padStart(2, '0'); return h ? `${h}:${z(m)}:${z(s % 60)}` : `${m}:${z(s % 60)}`; };

// ---- 一覧
// 対象は11頭以上だけ。はじめから10頭以下のレースも、取消で10頭以下になったレースも、画面には出さない（記録は残る）
const isOff = v => v.runners > 0 && !v.target;
const ended = v => !!v.result || (v.left != null && v.left <= 0);
// 控えの画面や、しばらく裏にあった画面は、発走より前に取ったデータのことがある。そのときは「記録なし」と決めつけず、最新を取るまで確認中と出す
const checked = v => !v.post || Date.parse(info.now || 0) >= postMs(db[v.id]), lost = v => checked(v) ? '発走前のオッズを記録できませんでした。' : 'オッズの記録を確認しています。';
const frameOf = v => { const c = v.call, j = v.judge, m = j?.main, f = c && j?.frames.find(x => x.waku === c.waku); return c ? { waku: c.waku, gap: c.gap, type: c.type, no: c.pick, rank: f?.rank, winRank: f?.winRank } : m ? { waku: m.waku, gap: m.gap, type: m.type, no: m.pick.no, rank: m.rank, winRank: m.winRank } : null; };
const doneTag = v => { const h = hitOf(v); return h ? `<b class="ok">${h.place}着<small>複勝${h.yen}円</small></b>` : '<b class="ng">3着外</b>'; };
const chip = (t, c = '') => `<span class="ch ${c}">${t}</span>`;
const placeOf = (v, no) => v.result?.rows.find(x => x.no === no)?.place, gcls = g => 'g' + Math.min(6, g);
const ix = v => { const fm = report?.next?.form, r = past(v); return r && fm ? power(db[v.id], r, fm) : null; };
// オッズ表：単勝の人気順。断層で区切った組ごとに色を変え、右端に組の名前と断層の倍率を置く
function board(v, max = 99) {
  const a = axisIn(v), f = frameOf(v), w = f?.waku, bad = new Set((v.risk || []).map(h => h.no)), buy = new Set((v.buys || []).map(h => h.no)), full = max > 20, po = full ? new Map((ix(v)?.rows || []).map(h => [h.no, h.rank])) : null, hs = v.odds.horses, by = db[v.id].entries, cut = max < hs.length - 2 ? max : hs.length, gs = [];
  for (const h of hs.slice(0, cut)) (gs[h.group] ||= []).push(h);
  const line = g => v.odds.lines[g - 2], ent = no => by[no], tag = h => { const p = placeOf(v, h.no), t = `${a?.no === h.no ? '<em class="jk">軸</em>' : ''}${f?.no === h.no ? '<em class="ys">優勢</em>' : ''}${bad.has(h.no) ? '<em class="bad">注意</em>' : full && buy.has(h.no) ? '<em class="by">馬連</em>' : ''}${tagOf(ent(h.no)) ? `<em class="mv0">${tagOf(ent(h.no))}</em>` : ''}${p && p <= 3 ? `<em class="pl${p}">${p}着</em>` : ''}`; return t; };
  const pp = no => { const p = pOf(v, no); return p == null ? '' : `<span class="pr ${p >= .7 ? 'hi' : ''}">3着内<b class="n">${pct(p)}</b></span>`; }, rest = hs.slice(cut), rg = []; for (const h of rest) (rg[h.group] ||= []).push(h);
  return `<div class="ob ${full ? 'full' : ''}"><div class="oh"><span>人気</span><span>馬番</span><span>馬名</span><span>単勝</span>${full ? '<span>複勝</span>' : ''}<span>断層</span></div>${gs.map((q, g) => `${g > 1 && line(g) ? `<div class="fl ${line(g).level}"><b class="n">${line(g).ratio.toFixed(2)}</b></div>` : ''}<div class="og ${gcls(g)}">${q.map((h, i) => { const e = Object.values(by).find(x => x.no === h.no) || {}; return `<div class="ow ${h.waku === w ? 'cd' : ''}"${tapH(h.no)}><span class="n k">${h.rank}</span>${cloth(h.no, h.waku)}<div class="nm"><b>${esc(h.name)}</b>${full ? `<p>${tag(h)}<small>${esc(e.jockey || '')}</small></p>` : tag(h)}</div><b class="n od1">${od(h.win)}</b>${full ? `<span class="n pp">${h.pmin ? `${od(h.pmin)}-${od(h.pmax)}` : '―'}</span>` : ''}<span class="n gn">${i ? '' : 'G' + g}</span>${full ? pp(h.no) + bodyLine(e, esc, po?.get(h.no) ? `<span>指数<b class="n">${po.get(h.no)}</b>位</span>` : '') : ''}</div>`; }).join('')}</div>`).join('')}${rest.length ? `<p class="rs1"><small>${cut + 1}番人気から</small>${rg.map((q, g) => `${line(g) && hs[cut - 1].group !== g ? `<i class="${line(g).level}"></i>` : ''}<span class="gc ${gcls(g)}">${q.map(h => `<b class="n ${h.waku === w ? 'cd' : ''}">${h.no}</b>`).join('')}</span>`).join('')}</p>` : ''}</div>`;
}
const chips = (v, max = 9) => { let k = 0; const a = axisIn(v)?.no, w = frameOf(v)?.waku, gs = []; for (const h of v.odds.horses) (gs[h.group] ||= []).push(h); const last = v.odds.horses.length > max; return `<p class="gcs">${gs.map((q0, g) => { const q = q0.slice(0, Math.max(0, max - k)); k += q.length; return !q.length ? '' : `${g > 1 ? `<i class="${v.odds.lines[g - 2].level}"></i>` : ''}<span class="gc ${gcls(g)}">${q.map(h => `<b class="n ${h.no === a ? 'jk' : ''} ${h.waku === w ? 'cd' : ''}">${h.no}</b>`).join('')}</span>`; }).join('')}${last ? '<small>…</small>' : ''}</p>`; };
const soft = v => v.level === 'skip', subOf = v => { const j = v.judge, w = frameOf(v)?.waku; return j && [j.sub?.waku, j.main.waku].find(x => x && x !== w); };
const dial = (v, o) => { const f = frameOf(v); return scope(v.map || [], { mark: f?.waku, sub: subOf(v), soft: soft(v), risk: (v.risk || []).map(h => h.waku), ...o }); };
// 2頭の行：候補枠の優勢の馬と、軸馬
const in3p = p => p == null ? '' : `<p class="xp1"><small>3着内</small>${num(pct(p).slice(0, -1), '%')}</p>`;
function two(v) {
  const f = frameOf(v), a = axisIn(v), ln = (t, c, no, waku, r) => `<div class="${c}"${tapH(no)}><span>${t}</span>${cloth(no, waku)}<b>${esc(nameOf(v, no))}</b>${r}</div>`;
  return `<div class="tw">${f ? ln('優勢', '', f.no, f.waku, v.result ? doneTag(v) : `${v.level === 'see' ? chip('注目', 'on') : soft(v) ? chip('見送り') : ''}${in3p(pOf(v, f.no))}`) : ''}${a ? ln('軸馬', axTone(a), a.no, a.waku, v.result ? axDone(v, a) : `${a.grade === 'high' ? chip('自信あり', 'on') : a.grade === 'low' ? chip('見送り') : ''}${in3p(a.p)}`) : ''}</div>`;
}
// 一覧の1番上。写真の計器がそのまま枠の提示になり、すぐ下にオッズ表が続く
function lead1(v) {
  const on = v.state !== 'wait', f = on ? frameOf(v) : null, hs = field(v), at = w => hs.filter(h => h.waku === w).map(h => h.no).join('・');
  const center = f ? core(f.waku, f.gap, soft(v)) : clockFace(322, 66, 378)(v);
  return `<section class="nx"><a href="${link(v.id)}" aria-label="${v.venue}${v.no}R"><div class="ph0">${onPhoto(f ? { mark: f.waku, sub: subOf(v), soft: soft(v), center } : { label: on ? undefined : at, bright: true, center })}
  <div class="nt"><h1><small>次のレース${on ? `${rough(v.shape.stars)}${v.shape.label}` : ''}</small>${v.venue}<b class="n">${v.no}R</b></h1><p><span class="lf">${leftOf(v)}</span><span><b class="n">${v.post || '--:--'}</b>発走</span></p></div></div></a>
  ${on ? `<div data-r="${esc(v.id)}">${board(v, 6)}${two(v)}</div><p class="tapn ce">馬名をタップすると、その馬の能力値が出ます</p>${v.risk?.length ? `<p class="rs">人気馬に注意　${v.risk.map(h => `${h.no}番（${h.rank}番人気）`).join('・')}</p>` : ''}` : `<p class="wt1">${ended(v) ? lost(v) : `オッズ、断層、枠、軸馬は<b class="n">${openAt(v)}</b>に出ます。`}</p>${flowCard(v, db[v.id], true)}`}<a class="more" href="${link(v.id)}"><span>${on ? `${v.no}Rの全頭オッズと枠の読みへ` : `${v.no}Rの出馬表と指数へ`}</span></a></section>`;
}
// 一覧の1行の中の、軸馬と優勢の馬。発走前は3着内の見込み、終わったら着順
function who(v, t, no, waku, c = '') {
  if (!no) return ''; const p = placeOf(v, no), r = v.result ? p <= 3 ? `<b class="ok">${p}着</b>` : `<b class="ng">${p ? p + '着' : '着外'}</b>` : `<b class="n pc ${c}">${pOf(v, no) == null ? '' : pct(pOf(v, no))}</b>`;
  return `<p class="wh"><small>${t}</small>${cloth(no, waku, 's')}<b>${esc(nameOf(v, no))}</b>${r}</p>`;
}
function row(v) {
  const f = frameOf(v), a = axisIn(v), on = v.state !== 'wait', o = { size: 74, mini: true, no: v.no };
  return `<article class="rw ${v.level || ''} ${on ? 'on' : ''}"><a href="${link(v.id)}" aria-label="${v.venue}${v.no}R">${on && v.map?.length ? dial(v, o) : gate(field(v), o)}<div class="r1"><p class="r0"><b class="n">${v.post || '--:--'}</b><span>${v.venue}</span>${on ? `${rough(v.shape.stars)}<small>${v.shape.label}</small>${f ? `<span class="fg">${fw(f.waku, 's')}<b class="n ${f.gap > 0 && !soft(v) ? 'gold' : ''}">${sgn(f.gap)}</b></span>` : ''}` : `<small>${v.runners}頭${v.dist ? `・ダ${v.dist}m` : ''}</small>`}</p>${on ? `${chips(v)}${who(v, '軸', a?.no, a?.waku, axTone(a || {}))}${who(v, '優勢', f?.no, f?.waku)}` : `<p class="r9">${esc(v.name || '')}</p>`}${v.added ? `<p class="ra">${v.own ? '軸馬はあとから計算した参考です' : 'あとから確定オッズで入れた参考です'}。成績には数えません</p>` : ''}${v.risk?.length ? `<p class="ra">人気馬に注意　${v.risk.map(h => h.no + '番').join('・')}</p>` : ''}${lineOf(db[v.id]) ? `<p class="ra mv1">${lineOf(db[v.id])}</p>` : ''}</div>
  <div class="r2">${on ? '' : ended(v) ? `<small>${checked(v) ? 'オッズの<br>記録なし' : '確認中'}</small>` : `<b class="n op">${clock(openMs(v))}</b><small>からオッズ</small>`}</div></a></article>`;
}
function home() {
  const day = Object.values(db).filter(r => r.date === date).map(r => raceView(r, Date.now(), model())), vs = day.filter(v => !isOff(v)).sort((a, b) => (a.post || '99') < (b.post || '99') ? -1 : a.post === b.post ? VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue) : 1), done = v => v.result || !(v.left > -5);
  const [d, w] = date ? jday(date) : ['―', ''], next = vs.find(v => !done(v)), ot = vs.filter(v => v !== next), later = ot.filter(v => !done(v)), past1 = ot.filter(done), hd = (t, n) => `<div class="hd"><h2>${t}</h2><small>${n}レース</small></div>`;
  const head = `<header class="bar">${LOGO}<button class="day" data-act="days" aria-label="開催日を選ぶ"><b class="n">${d}</b>${w}${ico('M7 10l5 5 5-5', DIM, 18)}</button>${RELOAD}</header>`;
  if (!vs.length) return head + `<div class="ph0">${onPhoto({ bright: true })}</div><p class="dash">${day.length ? `この日は、${MIN_FIELD}頭以上のレースがありません。` : got.has(date) ? '南関のレースがまだ入っていません。<br>開催日の朝8時から自動で入ります。' : '読み込み中…'}</p>`;
  return head + `${next ? lead1(next) : sumUp(vs, d)}${later.length ? `<div class="hdr">${hd('このあとのレース', later.length)}<span class="rl">${when(isToday(date) && oddsAt())}</span></div>${later.map(row).join('')}` : ''}${past1.length ? `<div class="hdr">${hd('終わったレース', past1.length)}${later.length ? '' : `<span class="rl">${when(isToday(date) && next && oddsAt())}</span>`}</div>${[...past1].reverse().map(row).join('')}` : ''}<p class="note">南関の${MIN_FIELD}頭以上のレースだけです。${info.odds_ok ? `オッズの更新 ${clock(Date.parse(info.odds_ok))}` : ''}</p>`;
}
// 全レースが終わった日：発走前に固定した結論だけで、来たかどうかを数える
function sumUp(vs, d) {
  const q = vs.filter(v => v.result && v.call), ax = q.filter(v => v.axisCall), in3 = (v, no) => v.result.rows.find(x => x.no === no)?.place <= 3, A = ax.filter(v => in3(v, v.axisCall.no)).length, B = q.filter(v => in3(v, v.call.pick)).length;
  return `<section class="nx"><div class="ph0">${onPhoto({ bright: true, center: word(330, `${d}は`, 34, 700, '#C9BFA6', undefined, 378) + word(384, '全レース終了', 38, 900, WHITE, undefined, 378) })}</div>${q.length ? `<div class="fin"><p>軸馬<b class="n">${A}<small>/${ax.length}</small></b></p><p>優勢の馬<b class="n">${B}<small>/${q.length}</small></b></p></div><p class="note ce">3着以内に来た数（発走3分前に固定した結論）${vs.some(v => v.added) ? `<br>${vs.filter(v => v.added).map(v => v.no + 'R').join('・')}は、発走前に結論を固定できなかったので数えていません` : ''}</p>` : ''}</section>`;
}
const RULES = () => `<dl class="ab">${[['候補枠', '枠連合計の2位と3位の枠です。乖離が大きいほうを先に出します。'], ['乖離', '単勝合計の順位から、枠連の順位を引いた数です。+2なら、単勝より枠連で2つ上に売れています。'], ['型', `候補枠の人気上位2頭で分けます。片方の単勝が${EXTREME}倍以上なら片極端型、人気差1以内なら並び型、2なら中間型、3以上なら離れ型。1頭だけの枠は1頭枠です。`], ['優勢の馬', '候補枠の人気上位2頭のうち、3着以内に来る見込みが高いほうです。見込みは軸馬と同じ計算です。'], ['判定盤面', '発走15〜3分前のうち、5分前にいちばん近いオッズです。取れる前は最新のオッズで「現在盤面の読み」と出します。'], ['注目・見送り', `乖離が+1以上で、枠連の支持がふだんのばらつきより多ければ「注目」。乖離が0以下か、取消馬のいる枠は「見送り」です。`], ['対象のレース', `${MIN_FIELD}頭以上のレースだけです。${MIN_FIELD - 1}頭以下のレースと、取消で${MIN_FIELD - 1}頭以下になったレースは出しません。`]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

// ---- レース
function shapeCard(v) {
  const s = v.shape;
  return `<section class="bx"><div class="sh"><small>荒れ具合</small><b>${s.label}</b>${rough(s.stars, 2)}</div>
  <div class="sb">${s.share.map((x, i) => `<i class="b${i}" style="width:${pct(x, 1)}"></i>`).join('')}</div><div class="s4">${['1番人気', '2番人気', '3番人気', '4番以下'].map((l, i) => `<p>${l}<b class="n">${pct(s.share[i], 1)}</b></p>`).join('')}</div><p class="note">4番人気以下が2頭以上、3着までに来る見込みは<b class="n">${pct(s.upset)}</b></p></section>`;
}
const TAP = '<p class="tapn">馬名をタップすると、能力値と近走が出ます</p>';
const waitLine = v => { const t = waitNote(db[v.id], ended(v)); return t ? `<p class="note wn">${t}</p>` : ''; };
function oddsCard(v) {
  return `<section class="s1">${h2('オッズと断層', `${v.final ? '確定オッズ' : v.lastAt ? `<b class="n">${clock(v.lastAt)}</b> のオッズ` : ''}`)}${v.own ? `<p class="note wn">このレースの間、アプリは止まっていました。オッズは、発走前にアプリの外で公式のファイルから取っておいた記録です。軸馬と優勢の馬はあとから計算した参考で、成績には数えていません。</p>` : v.added ? `<p class="note wn">このアプリでは、発走前のオッズを記録できませんでした。結果と確定オッズを、あとから公式のファイルで入れています。軸馬と優勢の馬は確定オッズから計算した参考で、成績には数えていません。</p>` : ''}${TAP}${waitLine(v)}${board(v)}<p class="kk"><span><i class="red"></i>2倍以上の断層</span><span><i class="blue"></i>1.5倍以上</span>${v.judge ? '<span><i class="cd"></i>候補枠の馬</span>' : ''}</p></section>`;
}
// 枠の提示：計器、候補枠、乖離、型。下の表は枠連の人気順に8枠を並べたもの
function frameCard(v) {
  const j = v.judge, f = frameOf(v); if (!j) return wait('枠の提示', v.board ? '枠連のオッズが取得途中です' : '枠連のオッズがありません');
  const m = j.main, s = j.sub, p = j.pairs.slice(0, 3);
  return sec('枠の提示', '枠連と単勝の人気のズレ', `<div class="dl">${dial(v, { size: 358, center: reading(f.waku, f.gap, soft(v)) })}</div><p class="key"><span><i class="o"></i>白い輪：単勝からの見込み</span><span><i class="b"></i>外側：枠連で売れすぎ</span></p>
  <div class="ln">${m.ratio == null ? '' : `<p><small>枠連の支持</small><b class="n">${m.ratio.toFixed(2)}<small>倍</small></b><small>見込み比</small></p>`}<p><small>型</small><b>${m.type}</b><small>${soft(v) ? m.sub ? '取消あり・見送り' : '見送り' : v.level === 'see' ? '注目' : 'ふつう'}</small></p>${s ? `<p><small>もう1つの候補</small><b>${fw(s.waku, 's')}<b class="n">${sgn(s.gap)}</b></b><small>${s.type}</small></p>` : ''}</div>
  <h3 class="lh3">枠連と単勝の順位</h3>${ladder(j.frames, m.waku, s?.waku)}${m.sub ? '<p class="note">この枠に取消の馬がいます。その票は同じ枠の馬に残るので、判定は見送りです。</p>' : ''}
  <p class="tri"><small>枠連の上位</small>${p.map(x => `<span>${fw(x.a, 's')}${fw(x.b, 's')}<b class="n">${od(x.odds)}</b></span>`).join('')}</p>`, 'fr0');
}
function record(type) {
  const t = report?.next?.types?.find(x => x.label === type), a = t?.all; if (!a?.n) return `<div class="rec"><small>${type}の過去成績</small><p class="note">まだ集計できていません。</p></div>`;
  return `<div class="rec"><small>${type}の過去成績（<b class="n">${a.n}</b>レース・確定オッズ）</small><div><p>3着内率<b class="n">${a.hit.toFixed(0)}<small>%</small></b></p><p>複勝回収率<b class="n">${a.back.toFixed(0)}<small>%</small></b></p>${a.base == null ? '' : `<p>同じ単勝の馬<b class="n dm">${a.base.toFixed(0)}<small>%</small></b></p>`}</div></div>`;
}
// 結論の中の軸馬。理由は「単勝の人気・枠連との関係・次の馬との断層」の3つだけ
function axisBlock(v) {
  const a = axisIn(v); if (!a) return ''; const g = past3(report?.next?.axis, z => z.grades?.[a.grade]), m = v.judge?.main, bad = (v.risk || []).some(h => h.no === a.no), q = [['単勝', `${a.rank}`, '番人気', 1]];
  if (a.ratio != null) q.push([`枠連での${a.waku}枠`, a.ratio.toFixed(2), '倍', a.f > -.07]); if (a.down != null) q.push(['次の馬との断層', '×' + a.down.toFixed(1), '', a.down >= 1.5]);
  return `<div class="axb ${axTone(a)}"><p class="gr1"><span class="yu">軸馬</span><b>${GRADE[a.grade]}</b></p><div class="pk"${tapH(a.no)}>${cloth(a.no, a.waku, 'l')}<div><b class="${nameOf(v, a.no).length > 7 ? 'lg9' : ''}">${esc(nameOf(v, a.no))}</b><p class="fx"><span>${m?.pick.no === a.no ? '優勢の馬と同じ' : m?.waku === a.waku ? '候補枠の馬' : `${a.waku}枠`}</span><span>単勝<b class="n">${od(a.win)}</b>倍</span></p></div><p class="xp">${num(pct(a.p).slice(0, -1), '%')}<small>3着内の見込み</small></p></div><div class="x3">${q.map(([l, n, u, k]) => `<p class="${k ? '' : 'no'}"><small>${l}</small>${num(n, u)}</p>`).join('')}</div>
  <p class="gr2">${bad ? '枠連で売れていない人気馬です' : axisNote(db[v.id].entries[a.no], report?.next?.axis?.all?.jra) ? axisNote(db[v.id].entries[a.no], report.next.axis.all.jra) : a.p >= .85 && a.grade !== 'high' ? '見込みは高いが、枠連の裏づけがありません' : g ? `「${GRADE[a.grade]}」は過去${g.n}レースで3着内${g.hit.toFixed(0)}%・回収${g.back.toFixed(0)}%` : ''}</p>${v.result ? `<p class="rz"><span>軸馬の結果</span>${axDone(v, a)}</p>` : ''}</div>`;
}
function verdictCard(v) {
  const j = v.judge, c = v.call; if (!j) return c ? sec('軸馬と結論', '', `<p class="note">発走前に固定した結論は${c.waku}枠・${c.pick}番です。</p>`) : '';
  const m = j.main, p = m.pick, same = !c || (c.waku === m.waku && c.pick === p.no);
  return `<section class="vd ${v.level || ''}" id="vd"><div class="vk"><b>軸馬と結論</b>${v.level === 'see' ? chip('注目', 'on') : soft(v) ? chip('候補枠は見送り') : ''}</div>${axisBlock(v)}
  <div class="axb ov1 ${(pOf(v, p.no) ?? 1) < .7 ? 'lo' : ''}"><p class="gr1"><span class="yu">候補枠の優勢の馬</span><b>${m.waku}枠・${m.type}</b></p><div class="pk"${tapH(p.no)}>${cloth(p.no, p.waku, 'l')}<div><b>${esc(p.name)}</b><p class="fx"><span>${p.rank}番人気</span><span>単勝<b class="n">${od(p.win)}</b>倍</span><span>複勝<b class="n">${od(p.pmin)}-${od(p.pmax)}</b></span></p></div>${pOf(v, p.no) == null ? '' : `<p class="xp">${num(pct(pOf(v, p.no)).slice(0, -1), '%')}<small>3着内の見込み</small></p>`}</div>${v.result ? `<p class="rz"><span>優勢の馬の結果</span>${doneTag(v)}</p>` : ''}${record(m.type)}</div>
  <p class="lock">${c ? `${ico('M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z', DIM, 15)}${clock(v.fixedAt)}に固定${same ? '。書き換えません' : `した結論は${c.waku}枠・${c.pick}番`}` : v.own ? '発走前のオッズから、あとで計算した参考です。発走前に固定した結論ではなく、成績には数えていません' : v.added ? '確定オッズからあとで計算した参考です。発走前に固定した結論ではなく、成績には数えていません' : v.result || v.final ? '確定オッズでの計算' : '発走3分前に固定し、結果で自動採点します'}</p></section>`;
}
// 南関の外から来た馬。どこの馬か、指数に何が入っていないかを出す（言葉は move.mjs）
function moveCard(v, r) {
  const q = movers(r), rk = new Map((v.odds?.horses || []).map(h => [h.no, h.rank])), x = riskNote(r, v.cold || []); if (!q.length) return '';
  return sec(TITLE, `${q.length}頭`, `<div class="mvs">${q.map(e => `<div${tapH(e.no)}>${cloth(e.no, e.waku)}<div><b>${esc(e.name)}</b><small>${textOf(e)}</small></div>${rk.get(e.no) ? `<span><b class="n">${rk.get(e.no)}</b>番人気</span>` : ''}</div>`).join('')}</div><p class="note">${noteOf(r)}${x}</p>`);
}
function riskCard(v) {
  if (!v.risk?.length) return ''; const a = report?.a?.weak, b = report?.b?.weak, ok = a?.n && b?.n && verdict(report.a, report.b, 'weak') === 'minus', w = f => ((a[f] * a.n + b[f] * b.n) / (a.n + b.n)).toFixed(0);
  return `<section class="warn"><h2>人気馬に注意</h2>${v.risk.map(h => `<div class="pk"${tapH(h.no)}>${cloth(h.no, h.waku, 'l')}<div><b>${esc(h.name)}</b><p>${h.rank}番人気　単勝<b class="n">${od(h.win)}</b>倍</p></div><p class="wr"><b class="n">${h.fr.toFixed(2)}<small>倍</small></b><small>${h.waku}枠の枠連</small></p></div>`).join('')}<p class="note">単勝の人気ほど、枠連では売れていません。${ok ? `同じ形の人気馬は過去${a.n + b.n}頭で3着内${w('hit')}%。同じ単勝の馬の${w('base')}%を下回ります。` : ''}</p></section>`;
}
const VAL = { 単勝人気: h => h.rank + '番', 複勝ズレ: h => h.placeGap == null ? '―' : (h.placeGap < 0 ? '−' : '+') + Math.abs(h.placeGap).toFixed(1), 複勝シェア: h => h.placeShare == null ? '―' : pct(h.placeShare, 1), 異常レシオ: h => h.ratio == null ? '―' : '×' + h.ratio.toFixed(2), '馬連・ワイド': h => h.pull == null ? '―' : '×' + Math.exp(h.pull).toFixed(2), 単勝の流れ: h => h.flow == null ? '―' : h.flow < -.03 ? '買われる' : h.flow > .03 ? '売られる' : '横ばい' };
function compareCard(v) {
  const j = v.judge; if (!j) return ''; const m = j.main, h = m.two[0];
  if (m.two.length < 2) { const ok = h.placeGap >= PLACE_GAP; return sec('枠の馬番比較', `${m.waku}枠は1頭だけ`, `<div class="bx"><div class="pk"${tapH(h.no)}>${cloth(h.no, h.waku, 'l')}<div><b>${esc(h.name)}</b><p>${h.rank}番人気　単勝<b class="n">${od(h.win)}</b>倍</p></div></div><div class="cms">${['複勝ズレ', '複勝シェア', '異常レシオ', '馬連・ワイド', '単勝の流れ'].map(k => `<p class="c1"><span>${k}${k === '複勝ズレ' ? `（基準 +${PLACE_GAP.toFixed(1)}）` : ''}</span><b class="n ${k === '複勝ズレ' && ok ? 'g' : ''}">${VAL[k](h)}</b></p>`).join('')}</div><p class="sum">${h.placeGap == null ? '複勝オッズ待ち' : ok ? '複勝ズレが基準を超えています' : '複勝ズレは基準に届かず'}</p></div>`); }
  const [a, b] = m.two, c = m.cmp || compare(a, b), neo = v.ps && !(v.call && (v.call.rule || 0) < RULE) && pOf(v, a.no) != null && pOf(v, b.no) != null, best = m.pick, pa = pOf(v, a.no), pb = pOf(v, b.no), side = x => `<div class="hc ${x === best ? 'on' : ''}"${tapH(x.no)}>${cloth(x.no, x.waku, 'l')}<b>${esc(x.name)}</b><small>${x === best ? '優勢' : '劣勢'}</small></div>`;
  return sec('枠の馬番比較', `${m.waku}枠・${m.horses.length}頭${m.horses.length > 2 ? '（人気上位2頭）' : ''}`, `<div class="bx"><div class="two">${side(a)}${side(b)}</div><div class="cms">${neo ? `<p class="cm top"><b class="n ${best === a ? 'g' : ''}">${pct(pa)}</b><span>3着内の見込み</span><b class="n ${best === b ? 'g' : ''}">${pct(pb)}</b></p><p class="cmh">下の6つは参考です</p>` : ''}${c.rows.map(r => `<p class="cm"><b class="n ${r.win > 0 ? 'g' : ''} ${r.label === '単勝の流れ' ? 'tx' : ''}">${VAL[r.label](a)}</b><span>${r.label}</span><b class="n ${r.win < 0 ? 'g' : ''} ${r.label === '単勝の流れ' ? 'tx' : ''}">${VAL[r.label](b)}</b></p>`).join('')}</div><p class="sum"><b>${best.no}番が優勢</b>${neo ? '3着内の見込みが高いほう' : c.left === c.right ? '同数のため人気上位' : `${c.known}項目中${Math.max(c.left, c.right)}項目で上回る`}</p></div>`);
}
// 3着内率の点と幅。縦の線が同じ単勝の馬の目安
const dots = (rows, max = 70) => `<div class="dt">${rows.map(([l, x, c = GOLD]) => { const at = v => Math.max(0, Math.min(100, 100 * v / max)), lo = x.lo ?? x.base + x.diffCi[0], hi = x.hi ?? x.base + x.diffCi[1]; return `<div><p>${l}<small>${x.n}${x.u || 'レース'}</small></p><div class="ax"><i class="ci" style="left:${at(lo).toFixed(1)}%;width:${(at(hi) - at(lo)).toFixed(1)}%"></i>${x.base == null ? '' : `<i class="bs" style="left:${at(x.base).toFixed(1)}%"></i>`}<i class="p" style="left:${at(x.hit).toFixed(1)}%;background:${c}"></i></div>${num(x.hit.toFixed(0), '%')}<b class="n bk">${x.back.toFixed(0)}<small>%</small></b></div>`; }).join('')}</div>`;
const tone = x => x.verdict === 'plus' || x.verdict === 'buy' ? GOLD : x.verdict === 'minus' ? WARN : WHITE;
const KEYS = '<p class="ax-k"><span><i class="p"></i>3着内率</span><span><i class="bs"></i>同じ単勝の馬の目安</span><span>右端は複勝の回収</span></p>';
const past = v => form[v.id]?.runs, noForm = v => form[v.id] === undefined ? '読み込み中' : form[v.id] && form[v.id].months < 3 ? '近走を取り込み中です' : '近走の材料が足りません';
function flowCard(v, r, brief) {
  const x = past(v) ? fourth(r, past(v)) : null; if (!x) return brief ? '' : wait('展開予測（4コーナー）', noForm(v) + (v.corner ? `。実際は ${esc(v.corner)}` : ''));
  const by = new Map(Object.values(r.entries).map(h => [h.no, h])), q = ix(v), chk = report?.next?.corner?.b, left = isLeft(r);
  return sec('展開予測（4コーナー）', '近走からの予測', `<div data-r="${esc(v.id)}">${flow(x.horses, no => by.get(no), q?.rows, { axis: axisIn(v)?.no, pick: frameOf(v)?.no, left, night: isNight(r) })}</div>${v.corner ? `<p class="real"><span>実際</span><b class="n">${esc(v.corner)}</b></p>` : ''}<p class="note">${q ? '上の大きい馬ほど指数が高く、' : ''}${left ? '右' : '左'}にいるほど前です。上下は内外の位置ではありません。</p>${brief ? '' : `<details class="fd"><summary>図の決め方</summary><p class="note">左右は、南関での近5走のコーナー位置からの予測です。先頭と最後方の馬の間を4つに区切っています。${chk?.n ? `過去${chk.n}レースで、実際の順番との一致度は${chk.rho.toFixed(2)}でした（1で完全一致、0で無関係）。` : ''}内外の位置とペースは、当たると確かめられていないので出していません。</p></details>`}`);
}
function chart(series, t, fmt) {
  const pts = series.flatMap(s => s.p), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), X = x => 6 + 280 * (x - x0) / (x1 - x0 || 1), Y = y => 16 + 92 * (1 - (y - y0) / (y1 - y0 || 1)), tx = (x, y, a, c, s, w = 500, f = 'Barlow Condensed, Zen Kaku Gothic New', z = 17) => `<text x="${x}" y="${y}" text-anchor="${a}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`;
  return `<svg class="gr" viewBox="0 0 360 134" role="img" aria-label="推移">${series.map(s => { const e = s.p.at(-1); return `<path d="M${s.p.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="3" stroke-linejoin="round" ${s.d ? 'stroke-dasharray="2 5" stroke-linecap="round"' : ''}/><circle cx="${X(e[0]).toFixed(1)}" cy="${Y(e[1]).toFixed(1)}" r="4.5" fill="${s.c}"/>${s.m ? s.p.slice(0, -1).map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="2.6" fill="${s.c}"/>`).join('') : ''}${tx(296, Y(e[1]) + 6, 'start', s.c, `${s.l} ${fmt(e[1])}`, 700)}`; }).join('')}${[x0, x1].map((x, i) => tx(X(x), 130, i ? 'end' : 'start', DIM, x >= t ? '締切後' : `${Math.round((t - x) / 6e4)}分前`, 500, 'Zen Kaku Gothic New', 12)).join('')}</svg>`;
}
// あとから入れたレースの動き。自分で取った記録とは分け、出どころを書いて出す。残っていない時刻は空けたままにする
function trackCard(v, r) {
  const k = r.added.track, j = v.judge, t = postMs(r), end = r.snaps.at(-1).odds, ms = x => Date.parse(`${r.date}T${x}:00+09:00`), near = p => p[0] >= t - 6e4 * 60 && p[1] != null && Number.isFinite(p[1]);
  const win = no => [...k.win.t.map((x, i) => [ms(x), k.win.o[no]?.[i]]), [t, end.win[no]]].filter(near), sup = w => [...k.waku.t.map((x, i) => [ms(x), marketFrames(Object.fromEntries(Object.entries(k.waku.o).map(([q, o]) => [q, o[i]]).filter(q => q[1] != null)))?.frames[w]]), [t, marketFrames(end.waku)?.frames[w]]].filter(near);
  const grid = (q, z, name) => `<div class="tg"><table><thead><tr><th>時刻</th>${Object.keys(q.o).map(x => `<th>${name(x)}</th>`).join('')}</tr></thead><tbody>${[...q.t.map((x, i) => [x, y => q.o[y][i]]), ['確定', y => z[y]]].reverse().map(([x, f]) => `<tr><th>${x}</th>${Object.keys(q.o).map(y => `<td>${od(f(y))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  return sec('推移グラフ', '', `<p class="note wn">発走前の動きは、ほかのサイト（${esc(k.src)}）に残っていた記録です。このアプリが発走前に取ったものではありません。右端は公式の確定オッズです。</p>${j ? `<h3>枠連の支持</h3>${chart([{ l: j.main.waku + '枠', c: GOLD, m: 1, p: sup(j.main.waku) }], t, y => pct(y))}<h3>単勝オッズ</h3>${chart(j.main.two.map((h, i) => ({ l: h.no + '番', c: i ? DIM : GOLD, d: i, m: 1, p: win(h.no) })), t, y => y.toFixed(1))}` : ''}<p class="note">点のある所が、記録の残っていた時刻です。グラフは発走60分前から出しています。</p>
  <details class="fd"><summary>単勝の動き（全頭・${k.win.t[0]}から）</summary>${grid(k.win, end.win, x => x + '番')}</details><details class="fd"><summary>枠連の動き（全部の組・${k.waku.t[0]}から）</summary>${grid(k.waku, end.waku, x => x)}</details>`);
}
function charts(v, r) {
  if (v.added && r.added.track && v.final) return trackCard(v, r);
  const j = v.judge, t = postMs(r), s = v.snaps?.filter(x => x.at) || []; if (!j || !t || s.length < 2) return wait('推移グラフ', v.final && !s.length ? 'このレースは時刻ごとの記録がありません' : '記録が2回たまると出ます');
  const line = (get, l, c, d) => ({ l, c, d, p: s.map(x => [x.at, get(x)]).filter(p => p[1] != null && Number.isFinite(p[1])) }), a = j.main.two.map((h, i) => line(x => x.odds.win[h.no], h.no + '番', i ? DIM : GOLD)).filter(x => x.p.length > 1), b = [line(x => marketFrames(x.odds.waku)?.frames[j.main.waku], j.main.waku + '枠', GOLD)].filter(x => x.p.length > 1);
  return sec('推移グラフ', '', `${b.length ? `<h3>枠連の支持</h3>${chart(b, t, y => pct(y))}` : ''}${a.length ? `<h3>単勝オッズ</h3>${chart(a, t, y => y.toFixed(1))}` : ''}`);
}
const FROM = '近走の着順・着差・タイム・上がり・先行力、通算と当場と当距離の成績、騎手、馬体と年齢';
function indexCard(v, r) {
  const fm = report?.next?.form, x = past(v) && fm ? power(r, past(v), fm) : null; if (!x) return v.state === 'wait' ? sec('出馬表', `指数は${noForm(v)}`, `${TAP}${waitLine(v)}<div class="ix">${field(v).map(h => `<div${tapH(h.no)}>${cloth(h.no, h.waku)}<div><p>${esc(h.name)}<small>${esc(h.jockey || '')}</small></p>${bodyLine(h, esc)}</div></div>`).join('')}</div>`) : wait('指数ランキング', !fm && past(v) ? '重みを検証中です' : noForm(v));
  const rk = new Map((v.odds?.horses || []).map(h => [h.no, h.rank])), sc = past3(fm.score, z => ({ ...z, back: 0 })), by = new Map(Object.values(r.entries).map(h => [h.no, h])), all = allIndex || v.state === 'wait', rows = all ? x.rows : x.rows.slice(0, 5), hi = x.rows[0].point, lo = x.rows.at(-1).point;
  return sec(v.state === 'wait' ? '出馬表と指数' : '指数ランキング', '50がこのレースの平均', `${TAP}${v.state === 'wait' ? waitLine(v) : ''}<div class="ix">${rows.map(h => `<div${tapH(h.no)}><span class="n k">${h.rank}</span>${cloth(h.no, by.get(h.no).waku)}<div><p>${esc(h.name)}<small>${rk.get(h.no) ? rk.get(h.no) + '番人気' : esc(by.get(h.no).jockey || '')}${tagOf(by.get(h.no)) ? `<em class="mvt">${tagOf(by.get(h.no))}</em>` : h.n ? '' : '　南関の近走なし'}</small></p>${v.state === 'wait' ? bodyLine(by.get(h.no), esc) : ''}<i style="width:${Math.max(3, 100 * (h.point - lo) / (hi - lo || 1)).toFixed(0)}%"></i></div>${num(h.point)}</div>`).join('')}</div>${x.rows.length > 5 && v.state !== 'wait' ? `<button class="more" data-act="index"><span>${allIndex ? '上位5頭にする' : `全${x.rows.length}頭を見る`}</span></button>` : ''}<p class="note">${FROM}から計算し、オッズは使っていません。${sc?.n ? `1位の馬が3着以内に来たのは、過去${sc.n}レースで${sc.hit.toFixed(0)}%です。` : ''}</p>`);
}
const KIND = ['単勝', '複勝', '枠連', '馬連', 'ワイド', '枠単', '馬単', '3連複', '3連単'];
function resultCard(v) {
  const x = v.result; if (!x) return ''; const by = new Map((v.odds?.horses || []).map(h => [h.no, h])), rows = allRows ? x.rows : x.rows.slice(0, 3);
  return sec('結果・払戻', '', `<div class="tb">${rows.map(e => { const o = by.get(e.no); return `<div class="fr"${tapH(e.no)}><span class="ps"><b class="n">${e.place}</b>着</span><span class="q" style="background:${COLOR[e.waku]};color:${INK[e.waku]}"><b class="n">${e.no}</b><small>${e.waku}枠</small></span><span class="hn2"><b>${esc(e.name)}</b><small>${esc(e.sex || '')}${e.age || ''}　${esc(e.jockey)}${e.kg ? ` ${esc(e.kg)}` : ''}</small><small>${e.bw ? `${e.bw}kg${e.bwd ? `(${esc(e.bwd)})` : ''}` : ''}　${esc(e.trainer || '')}</small></span><span class="tt"><b class="n">${esc(showTime(e.time))}</b><b class="n ${o && o.win < 10 ? 'hot' : 'dm'}">${o ? od(o.win) + '<small>倍</small>' : ''}</b><small>${o ? o.rank + '番人気' : ''}</small></span></div>`; }).join('')}</div>${x.rows.length > 3 ? `<button class="more" data-act="rows"><span>${allRows ? '3着までにする' : '全着順を見る'}</span></button>` : ''}${x.pays ? `<div class="tb py0">${KIND.map((k, i) => x.pays[k]?.length ? `<div class="py p${i}"><b>${k}</b><div>${x.pays[k].map(([c, y, p]) => `<p><b class="n">${esc(c)}</b><b class="n y">${y.toLocaleString()}<small>円</small></b><small>${p ? p + '番人気' : ''}</small></p>`).join('')}</div></div>` : '').join('')}</div>` : ''}`);
}
// 前と次のレース。同じ競馬場の中を番号順に進む。画面に出さない10頭以下のレースは飛ばす
function near(r) {
  const same = Object.values(db).filter(x => x.date === r.date && x.venue === r.venue && x.id !== r.id && !isOff(raceView(x, Date.now(), model()))).sort((a, b) => a.no - b.no);
  return { prev: same.findLast(x => x.no < r.no), next: same.find(x => x.no > r.no) };
}
const stepLink = (x, k, w) => x ? `<a class="${k}" href="${link(x.id)}" aria-label="${w}のレース ${x.venue}${x.no}R">${k === 'pv' ? ico('M15 5l-7 7 7 7', GOLD, 18) : ''}<span><small>${w}のレース</small><span><b>${x.venue}<b class="n">${x.no}R</b></b><i class="n">${x.post || ''}</i></span></span>${k === 'pv' ? '' : ico('M9 5l7 7-7 7', GOLD, 18)}</a>` : '<span></span>';
function steps(r, foot) {
  const { prev, next } = near(r); if (!prev && !next) return '';
  return `<nav class="mv ${foot ? 'ft' : ''}" aria-label="前後のレースへ">${stepLink(prev, 'pv', '前')}${stepLink(next, 'nx1', '次')}</nav>`;
}
// 長いページの中を飛ぶ帯。下へ送っても上に残る
const at = (k, body) => body ? `<div class="jp" id="j-${k}">${body}</div>` : '';
const jump = v => `<div class="jb" role="navigation" aria-label="このページの中">${[['odds', 'オッズ'], ['frame', '枠'], ['axis', '軸馬'], ['flow', '展開'], ['index', '指数'], ...(v.result ? [['pay', '結果']] : [])].map(([k, l]) => `<button data-go="${k}">${l}</button>`).join('')}</div>`;
function race(id) {
  const back = `<a class="bk" href="#/">${ico('M15 5l-7 7 7 7', GOLD, 20)}レース一覧</a>`, r = db[id]; if (!r) return `<header class="tp">${back}</header><p class="dash">${got.has(dateOf(id)) ? 'このレースのデータがありません。' : '読み込み中…'}</p>`;
  const v = raceView(r, Date.now(), model()), on = v.state !== 'wait';
  if (isOff(v)) return `<header class="tp">${back}</header>${steps(r)}<p class="dash">${v.venue}${v.no}Rは${MIN_FIELD - 1}頭以下なので、表示していません。</p><a class="more" href="#/"><span>レース一覧に戻る</span></a>`;
  return `<header class="tp">${back}${reload(isToday(r.date) && !ended(v) && on && v.lastAt && clock(v.lastAt))}</header>${steps(r)}<div class="rh"><div><h1>${v.venue}<b class="n">${v.no}R</b></h1><p><span class="lf">${leftOf(v)}</span><span><b class="n">${v.post || '--:--'}</b>発走</span></p></div><p class="rd"><b>${esc(v.name)}</b><span>${v.dist ? `ダ${v.dist}m・` : ''}${v.runners}頭${v.going ? `・${esc(v.going)}` : ''}</span></p></div>${simCard(v.id)}
  ${!on ? `<div class="dl">${gate(field(v), { size: 358, center: clockFace(166, 50)(v) })}</div><p class="wt1">${ended(v) ? lost(v) : `オッズ、断層、枠、軸馬は<b class="n">${openAt(v)}</b>に出ます。`}</p>${moveCard(v, r)}${flowCard(v, r)}${indexCard(v, r)}` : jump(v) + at('odds', oddsCard(v)) + at('frame', frameCard(v)) + at('axis', verdictCard(v)) + riskCard(v) + moveCard(v, r) + compareCard(v) + at('flow', flowCard(v, r)) + at('index', indexCard(v, r)) + shapeCard(v) + charts(v, r)}${at('pay', resultCard(v))}${steps(r, true)}<a class="more" href="#/"><span>レース一覧に戻る</span></a>`;
}

// ---- 成績
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / 2 / n, e = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [100 * (c - e) / d, 100 * (c + e) / d]; };
const own = rows => { const n = rows.length, k = rows.filter(r => r.hit).length, [lo, hi] = wilson(k, n); return { n, k, hit: 100 * k / n, back: mean(rows.map(r => r.yen)), lo, hi, base: null, bc: k >= 5 ? boot(rows, q => mean(q.map(r => r.yen))) : null }; };
const LIVE = [...TYPES.map(t => [t, r => r.type === t]), ['乖離+2以上', r => r.gap >= 2], ['乖離+1', r => r.gap === 1], ['注目', r => r.level === 'see'], ['ふつう', r => r.level === 'normal'], ['見送り', r => r.level === 'skip'], ...VENUES.map(t => [t, r => r.venue === t])], MARKS = [['馬連で買われた馬', r => r.buys || []], ['注意の人気馬', r => r.risk || []]];
function livePart() {
  const rows = score?.rows || []; if (!rows.length) return sec('自動採点', '', `<p class="none">次の南関の開催日から始まります。発走3分前の結論を保存し、書き換えずに結果で採点します。${score?.wait ? `結果待ちは${score.wait}レースです。` : ''}</p>`);
  const o = own(rows), g = [...LIVE.map(([l, f]) => [l, rows.filter(f)]), ...MARKS.map(([l, f]) => [l, rows.flatMap(f)])].map(([l, q]) => [l, q]).filter(x => x[1].length), big = g.filter(x => x[1].length >= 20), few = g.filter(x => x[1].length < 20);
  return sec('自動採点', '発走前に固定した結論だけ', `<div class="fig f3"><div>${num(o.n)}<p>レース</p></div><div>${num(o.hit.toFixed(0), '%')}<p>3着内率</p><small>${o.lo.toFixed(0)}〜${o.hi.toFixed(0)}%</small></div><div>${num(o.back.toFixed(0), '%')}<p>複勝の回収率</p><small>${o.bc ? `${o.bc[0].toFixed(0)}〜${o.bc[1].toFixed(0)}%` : ''}</small></div></div>${big.length ? dots(big.map(([l, q]) => [l, { ...own(q), u: '件' }, WHITE])) : ''}${few.length ? `<p class="note">20件まで率を出さないもの：${few.map(([l, q]) => `${l} ${q.length}件中${q.filter(r => r.hit).length}回`).join('、')}</p>` : ''}<p class="note">小さい幅は、偶然でぶれる範囲です。${o.n < 100 ? `まだ${o.n}レースなので、良し悪しは言えません。` : ''}結果待ちは${score.wait}レースです。${new Set(rows.map(r => (r.rule || 0) >= RULE)).size > 1 ? `優勢の馬は、${jday(rows.find(r => r.rule >= RULE).date)[0]}から見込みの高いほうに変えました（前の決め方${rows.filter(r => (r.rule || 0) < RULE).length}レース、いまの決め方${rows.filter(r => r.rule >= RULE).length}レース）。` : ''}</p>
  <details><summary>1レースずつ見る</summary>${rows.slice(-40).reverse().map(r => `<p class="lg"><span class="n">${jday(r.date)[0]}</span><span>${r.venue}<b class="n">${r.no}R</b></span>${cloth(r.pick, r.waku, 's')}<span>${LEVEL[r.level]}</span><b class="${r.hit ? 'gold' : ''}">${r.place ? r.place + '着' : '―'}${r.hit ? ` ${r.yen}円` : ''}</b></p>`).join('')}</details>`);
}
function axisPart() {
  const x = report?.next?.axis, rs = score?.axes || [], G = [['high', '自信あり'], ['mid', 'ふつう'], ['low', '見送り']], line = (l, z, c = '') => z ? `<div class="${c}"><p>${l}</p><span class="n">${z.n}</span>${num(z.hit.toFixed(0), '%')}<b class="n bk">${z.back.toFixed(0)}<small>%</small></b></div>` : '', head = t => `<div class="hh"><p>${t}</p><span>レース</span><span>3着内</span><span>複勝回収</span></div>`;
  const tal = q => q.length ? { n: q.length, hit: 100 * q.filter(r => r.hit).length / q.length, back: mean(q.map(r => r.yen)) } : null, live = rs.length ? `<div class="at">${head('発走前に固定した軸馬')}${G.map(([g, l]) => line(l, tal(rs.filter(r => r.grade === g)), g === 'high' ? 'on' : '')).join('')}${line('全レース', tal(rs))}</div>` : '';
  if (!x?.a?.core) return live ? sec('軸馬の成績', '', live) : ''; const all = past3(x, z => z.core);
  return sec('軸馬の成績', '3着以内に来た率', `${live}<div class="at">${head('過去のレース')}${line('見込み90%以上', past3(x, z => z.top), 'on')}${G.map(([g, l]) => line(l, past3(x, z => z.grades?.[g]), g === 'high' ? 'on' : '')).join('')}${line('全レース', all)}${line('1番人気', past3(x, z => z.fav), 'fv')}</div><p class="note">南関${all.n}レース（${MIN_FIELD}頭以上）を、先の結果を見ずに決めた式で当てた成績です。見込みの高いレースに絞るほど、当たりが増えます。確定オッズでの計算です。複勝を買い続けて増える水準ではありません。</p>`);
}
const SAY = { see: '「注目」の優勢馬', skip: '「見送り」の優勢馬', pull: '馬連・ワイドの売れ方（全馬）', hot: '異常レシオが高い馬', form: '指数（全馬）', formMid: '指数1位の4番人気以下', above: '断層のすぐ上の優勢馬', pick: '優勢馬（全レース）', buy: '馬連で買われた馬', buyMid: '馬連で買われた4番人気以下' }, SAY0 = { frame: '枠のズレ（連対する枠を読む）', all: '枠のズレ（全馬の3着内）', mid: '枠のズレ（4番人気以下）', mark: '枠連で売れすぎの中穴馬', weak: '枠連で売れない人気馬', above: '断層のすぐ上の中穴馬', below: '断層のすぐ下の中穴馬', both: '売れすぎで断層のすぐ上の中穴馬' };
const RES = { buy: ['買える水準', GOLD], plus: ['効いた', GOLD], minus: ['来なかった', WARN], none: ['確かでない', DIM], short: ['数が足りない', DIM] };
function pattern() {
  const p = report?.next, ok = p?.types, g = (t, q) => `<h3>${t}</h3>${dots(q.filter(x => x.all.n >= 20).map(x => [x.label, x.all, tone(x)]))}`, tests = [...(ok ? NEW_TESTS.filter(([k]) => p.tests[k]).map(([k, l]) => [p.tests[k].verdict, SAY[k] || l]) : []), ...(report?.a ? TESTS.map(([k, l]) => [verdict(report.a, report.b, k), SAY0[k] || l]) : [])], rank = { buy: 0, plus: 1, minus: 2, none: 3, short: 4 };
  return `<header class="bar">${LOGO}</header><h1 class="ph">パターン学習</h1>${axisPart()}${livePart()}
  ${!ok ? wait('型ごとの過去成績', '南関の過去レースを集計しています') : sec('型ごとの過去成績', `${+p.from.slice(0, 4)}年${+p.from.slice(5, 7)}月〜${p.to.slice(0, 4) === p.from.slice(0, 4) ? '' : `${+p.to.slice(0, 4)}年`}${+p.to.slice(5, 7)}月　${p.n}レース`, `<p class="note">候補枠の優勢馬の複勝を、毎レース1頭ずつ買った成績です。確定オッズでの計算なので、発走5分前の成績とは少し違います。</p>${KEYS}${g('型', p.types)}${g('乖離', p.gaps)}${g('見る価値', p.levels)}${p.tests.buy && report.a?.weak ? `<h3>馬ごとの印</h3>${dots([['馬連で買われた馬', { ...p.tests.buy.all, u: '頭' }, tone(p.tests.buy)], ['注意の人気馬', (({ a: { weak: a }, b: { weak: b } }) => { const n = a.n + b.n, w = f => (a[f] * a.n + b[f] * b.n) / n; return { n, u: '頭', hit: w('hit'), base: w('base'), back: w('back'), diffCi: [Math.min(a.diffCi[0], b.diffCi[0]), Math.max(a.diffCi[1], b.diffCi[1])] }; })(report), WARN]])}` : ''}${g('競馬場', p.venues)}<p class="note">金は前半（9月まで）と後半（10月から）の両方で目安より来たもの、朱は両方で来なかったものです。${[...p.levels, ...p.types, ...p.gaps, ...p.venues].some(x => x.all.back > 100) ? '' : '複勝の回収が100%を超えた形はありません。'}</p>`)}
  ${ok ? sec('荒れ具合は当たるか', '4番以下が2頭以上来た率', `<div class="ud">${[0, 1, 2, 3, 4].map(i => { const x = p.stars.b[i], y = p.stars.a[i]; return `<div>${num(x.upset == null ? '―' : x.upset.toFixed(0), '%')}<i style="height:${(x.upset || 0) * 1.7}px"><u style="bottom:${(y.upset || 0) * 1.7}px"></u></i>${rough(i + 1)}</div>`; }).join('')}</div><p class="note">4番人気以下が2頭以上、3着までに来たレースの割合です。棒が10月から、横線が9月まで。右の段ほど荒れる見込みのレースです。</p>`) : ''}
  ${tests.length ? sec('何が効いたか', '前半・後半の両方で確かめる', `<div class="ts">${tests.sort((a, b) => rank[a[0]] - rank[b[0]]).map(([k, l]) => `<p><b style="color:${RES[k][1]}">${RES[k][0]}</b><span>${l}</span></p>`).join('')}</div>`) : ''}`;
}
// ---- 見方
function about() {
  const demo = [[4, 1, 1], [6, 2, 4], [3, 3, 2], [7, 4, 3], [8, 5, 5], [1, 6, 7], [5, 7, 6], [2, 8, 8]].map(([waku, rank, winRank]) => ({ waku, rank, winRank })), q = [['断層', '人気順に見て、すぐ上の馬の1.5倍以上オッズが離れた所です。青い線が1.5倍以上、赤い線が2倍以上です。線で区切った組を、上からG1、G2と呼びます。'], ['レースの荒れ', '単勝オッズから、4番人気以下が2頭以上3着までに来る見込みを出し、5段階で表します。'], ['馬番比較の数字', '複勝ズレは、複勝の支持率から単勝の支持率を引いた数です。異常レシオと馬連・ワイドは、同じ単勝オッズの馬の平均と比べた倍率で、×1.00がふつうです。'], ['軸馬', '3着以内に来る見込みがいちばん高い1頭です。単勝の人気、枠連・馬連・ワイド・複勝での売れ方、上下の馬とのオッズ断層に、南関での近走と騎手を足して計算します。いちばん大きいのは単勝の人気です。見込み85%以上で、枠連でも売れていれば「自信あり」、70%未満は「見送り」です。'], ABOUT, ['馬の能力値', '馬名をタップすると出ます。タイム、上がり、距離適性、近走内容、先行力、騎手、馬体・年齢の7つを、同じレースの馬と比べた点です。50が平均で、南関での近い5走から計算します。' + ABILITY + '色は項目の区別で、強い弱いの意味はありません。過去のレースでは、どの項目も点の高い馬ほど3着以内に多く来ています。'], ['能力指数', `${FROM}をまとめた1つの数字です。オッズは使っていません。50がそのレースの平均です。`], ['人気馬に注意', '1〜3番人気なのに、その枠が枠連で売れていない馬です。過去の検証では、同じ単勝の馬より来ていません。'], ['結論の固定', '発走3分前に結論を保存し、あとから書き換えません。結果が出たら自動で採点します。'], ['データ', '地方競馬公式のデータダウンロードだけを、決められた間隔（2分に1回まで）で使います。対象は浦和・船橋・大井・川崎です。']];
  return `<header class="tp"><a class="bk" href="#/">${ico('M15 5l-7 7 7 7', GOLD, 20)}レース一覧</a></header><h1 class="ph">見方と判定ルール</h1><p class="note">同じ枠の馬の人気は、単勝でも枠連でも同じくらいの順位になるはずです。枠連でだけ順位が高い枠には、単勝に出ていない票が入っています。その差が「乖離」です。</p><div class="bx">${ladder(demo, 6, 3)}<p class="note ce">説明用の図です。6枠は単勝4位なのに枠連2位で、乖離は+2です。</p></div>${RULES()}<dl class="ab">${q.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="note">オッズの最終取得 ${info.odds_ok ? clock(Date.parse(info.odds_ok)) : 'まだ'}　出馬表と結果 ${info.race_ok ? clock(Date.parse(info.race_ok)) : 'まだ'}</p><a class="more" href="/potun"><span>前の地方版（全場）を開く</span></a>`;
}
let stopSim = null, open1 = null;
// 馬の画面。近走を読み込み中に開いたときは、届いたら中身を入れ直す
function horse(id, no, move) {
  const r = db[id], e = Object.values(r?.entries || {}).find(x => x.no === no); if (!e) return; const first = !open1; open1 = { id, no };
  const v = raceView(r, Date.now(), model()), fm = report?.next?.form, runs = past(v), load = !runs && form[id] !== null, x = runs && fm ? power(r, runs, fm) : null, ab = runs ? abilities(r, runs, fm?.jockeys, form[id]?.away)[no] : null, order = v.odds?.horses.map(q => q.no) || field(v).map(q => q.no), k = order.indexOf(no), side = i => { const q = order[i]; return q == null ? null : { no: q, name: nameOf(v, q), cloth: cloth(q, field(v).find(z => z.no === q)?.waku || 1, 's') }; };
  if (first && form[id] === undefined) getForm(id);
  const html = horseSheet({ e, n: v.runners, cloth: cloth(no, e.waku, 'l'), ix: x?.rows.find(q => q.no === no), ab, h: v.odds?.horses.find(q => q.no === no), p: pOf(v, no), prev: side(k - 1), next: side(k + 1), by: v.odds ? '人気順' : '馬番順', place: v.result ? placeOf(v, no) : null, tag: tagOf(e), note: sheetNote(e, ab), load, late: runs && (form[id].timed ?? 0) < 12 });
  if (html === sheet.dataset.was && !first) return; const top = first || move ? 0 : sheet.querySelector('.hp')?.scrollTop || 0; if (first) { from = document.activeElement; history.pushState({ sheet: 1 }, ''); }      // スマホの「戻る」で、馬の画面だけを閉じる
  sheet.innerHTML = sheet.dataset.was = html; sheet.hidden = false; document.documentElement.style.overflow = 'hidden'; const hp = sheet.querySelector('.hp'); hp.scrollTop = top; if (first) hp.querySelector('.hx').focus({ preventScroll: true }); else hp.classList.add('still');
}
let from = null;
function panel(on, keep) {
  const back = open1 && !keep && history.state?.sheet; if (open1 && !on) from?.focus?.({ preventScroll: true }); open1 = null; if (back) history.back(); delete sheet.dataset.was; stopSim?.(); stopSim = null; document.documentElement.style.overflow = '';
  if (!on) { sheet.hidden = true; sheet.innerHTML = ''; return; }
  sheet.innerHTML = `<button class="shade" data-act="close" aria-label="閉じる"></button><div class="pn" role="dialog" aria-label="開催日を選ぶ"><h2>開催日</h2><div>${dates.map(d => { const [a, b] = jday(d); return `<button data-date="${d}" aria-pressed="${d === date}"><b class="n">${a}</b>${b}</button>`; }).join('') || '<p class="none">まだ記録がありません。</p>'}</div></div>`; sheet.hidden = false;
}
let shown = '';
function render() {
  const h = decodeURIComponent(location.hash.slice(1) || '/'), k = h.startsWith('/pattern') ? 1 : h.startsWith('/about') ? 2 : 0, body = h.startsWith('/race/') ? race(h.slice(6)) : k === 1 ? pattern() : k === 2 ? about() : home(), out = (err ? `<p class="err" role="alert">${esc(err)}</p>` : '') + body;
  nav.innerHTML = [['#/', 'レース', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v5M12 16v5M3 12h5M16 12h5'], ['#/pattern', 'パターン学習', 'M4 20V10M10 20V4M16 20v-8M22 20H2'], ['#/about', '見方', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5']].map(([u, l, d], i) => `<a href="${u}" ${i === k ? 'aria-current="page"' : ''}>${ico(d, i === k ? GOLD : '#8A8375')}${l}</a>`).join('');
  document.body.dataset.view = h.startsWith('/race/') ? 'race' : ['home', 'pattern', 'about'][k];
  if (open1) horse(open1.id, open1.no);
  if (out === shown) return;
  main.classList.toggle('in', main.dataset.at !== h || !shown); if (info.now) main.dataset.at = h; main.innerHTML = shown = out;
}
async function getForm(id) { if (!id || form[id]?.runs) return; try { const j = await (await fetch('/api/frame/form?id=' + encodeURIComponent(id))).json(); form[id] = j.ok ? j : null; } catch { form[id] = null; } render(); }
// 一覧の先頭に出す次のレースで、まだオッズがないときだけ近走も取りに行く（展開図と指数のため）
const soon = () => { const h = location.hash; if (h && h !== '#/') return null; const v = Object.values(db).filter(r => r.date === date).map(r => raceView(r, Date.now(), model())).filter(v => !isOff(v) && !v.result && v.left > -5).sort((a, b) => a.left - b.left || VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue))[0]; return v?.state === 'wait' ? v.id : null; };
const raceId = () => { const h = decodeURIComponent(location.hash); return h.startsWith('#/race/') ? h.slice(7) : null; };
// 前に開いたときの控えをまず出し、裏で最新を取りに行く。サーバーが眠っていたら、起きるまで聞き直す
let auto = true, fresh = false, tries = 0, again = 0;
const ask = async (u, ms = 25000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { cache: 'no-store', signal: c.signal }), j = await r.json(); if (!r.ok || !j.ok) throw Error(j.error); return j; } finally { clearTimeout(t); } };
const today = t => new Date(Date.parse(t) + 9 * 36e5).toISOString().slice(0, 10);
function take(j) {
  for (const x of Object.values(j.races)) for (const s of x.snaps) if (typeof s.at === 'string') s.at = Date.parse(s.at);
  db = { ...db, ...j.races }; dates = j.dates; if (auto) { const t = today(j.now); date = dates.includes(t) ? t : j.date; } info = j;
}
const dateOf = id => /^\d{8}-/.test(id || '') ? `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}` : null;
async function sync() {
  let good = false; const id = raceId(), want = dateOf(id) || (auto ? null : date); clearTimeout(again);
  try {
    let j = await ask('/api/frame/day' + (want ? '?date=' + want : '')); take(j); if (!want && date !== j.date) take(j = await ask('/api/frame/day?date=' + date));
    fresh = true; got.add(j.date); if (want) got.add(want); tries = 0; good = true; err = j.error ? `公式のデータを取れませんでした。${j.error}` : ''; if (auto && j.date === date) save('day', j);
  } catch {
    tries++; if (tries <= 20) again = setTimeout(sync, tries < 4 ? 3000 : 8000);
    err = tries > 20 ? '最新のデータを取れませんでした。少し待って、更新を押してください。' : tries < 2 ? err : info.now ? '前回の画面です。最新のデータを取りに行っています。' : 'サーバーを起こしています。1分ほどかかることがあります。';
  }
  render(); getForm(raceId() || soon()); return good;
}
// 更新を押したとき：回る印と「更新しています」を出し、終わったら何が変わったか、変わらないなら次はいつかを知らせる
const tip = $('#tip'); let pulling = false, tipOff = 0;
const say = (t, stay) => { clearTimeout(tipOff); tip.textContent = t; tip.className = t ? 'on' : ''; if (t && !stay) tipOff = setTimeout(() => { tip.className = ''; }, 6000); };
const soonAt = t => clock(Math.ceil(t / 6e4) * 6e4) + 'ごろ', viewNow = () => { const r = db[raceId()]; return r && raceView(r, Date.now(), model()); }, seenNow = () => { const v = viewNow(); return { odds: v ? v.lastAt : info.odds_ok, race: info.race_ok, pay: !!v?.result }; };
function told(old) {
  const now = Date.now(), v = viewNow(), at = v ? v.state !== 'wait' && v.lastAt && clock(v.lastAt) : oddsAt(), n = nextOdds(Object.values(db).filter(x => isToday(x.date) && x.post).map(postMs), Date.parse(info.odds_ok || 0), now);
  if (v?.result) return old.pay ? '最新です。結果まで出ています。' : '結果が出ました。';
  if (v && ended(v)) return `結果はまだ出ていません。${info.race_ok && isToday(v.date) ? `次の確認は${soonAt(Math.max(now, Date.parse(info.race_ok) + 30 * 6e4))}です。` : ''}`;
  if (!isToday(v ? v.date : date)) return '最新です。';
  if (v && !at) return `最新です。オッズは${openAt(v)}に出ます。`;
  if (at && (v ? v.lastAt : info.odds_ok) !== old.odds) return `${at}のオッズに更新しました。`;
  if (!v && info.race_ok !== old.race) return '出馬表と結果を更新しました。';
  return `${at ? `${at}のオッズが最新です。` : 'オッズはまだ出ていません。'}${n && !(v && n >= postMs(v)) ? `次は${soonAt(n)}です。` : at ? '発走前の分は取り終わりました。' : ''}`;
}
async function pull() {
  if (pulling) return; pulling = true; const old = seenNow(), t = Date.now(); document.body.dataset.pull = '1'; say('更新しています', true);
  const slow = setTimeout(() => say('時間がかかっています。そのままお待ちください', true), 6000), good = await sync(); await new Promise(f => setTimeout(f, Math.max(0, 700 - (Date.now() - t)))); clearTimeout(slow);
  pulling = false; delete document.body.dataset.pull; if (!good) { err = `更新できませんでした。${oddsAt() ? `${oddsAt()}のオッズのままです。` : ''}もう一度取りに行きます。`; render(); } say(err ? '' : told(old));
}
async function syncScore() { try { const j = await (await fetch('/api/frame/score', { cache: 'no-store' })).json(); if (j.ok) { score = j; save('score', j); render(); } } catch { /* 採点がなくても画面は使える */ } }
async function syncReport() { try { const j = await (await fetch('/api/frame/report')).json(); if (j.report) { report = j.report; save('report', report); render(); } } catch { /* 成績がなくても画面は使える */ } }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-h]'), rid = t && (t.closest('[data-r]')?.dataset.r || raceId()); if (rid) { horse(rid, +t.dataset.h); return; }
  const g = e.target.closest('[data-go]'), m = e.target.closest('[data-m]'); if (g) { document.getElementById('j-' + g.dataset.go)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return; } if (m && open1) { const o = { ...open1, no: +m.dataset.m }; open1 = o; horse(o.id, o.no, true); return; }
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.act;
  if (b.dataset.date) { date = b.dataset.date; auto = false; panel(); if (raceId()) location.hash = '#/'; render(); sync(); }
  else if (a === 'rows') { allRows = !allRows; render(); } else if (a === 'index') { allIndex = !allIndex; render(); } else if (a === 'reload') pull(); else if (a === 'close') panel(); else if (a === 'days') panel(true); else if (a === 'sim' && db[raceId()]) { panel(); stopSim = openSim(db[raceId()], sheet, () => panel()); document.documentElement.style.overflow = 'hidden'; }
});
// 一覧の上の帯は、下へ送っても残る。写真の上では透かし、離れたら地の色を敷く
const held = () => document.body.classList.toggle('dn', scrollY > 24); addEventListener('scroll', held, { passive: true });
document.addEventListener('keydown', e => { if (e.key === 'Escape') panel(); else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-h]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
addEventListener('popstate', () => { if (open1) panel(false, true); });
addEventListener('hashchange', () => { err = ''; if (!pulling) say(''); allRows = allIndex = false; panel(false, true); render(); scrollTo(0, 0); sync(); });
setInterval(() => { for (const el of document.querySelectorAll('[data-to]')) { const t = (el.dataset.svg ? face : left)(el.dataset.to - Date.now()); if (el.innerHTML !== t) el.innerHTML = t; } }, 1000);
// 写真は文字と表のあとから。読み終わったら浮かび上がらせる
addEventListener('load', () => { const s = $('#sky'), i = new Image(); i.onload = () => { s.style.backgroundImage = `url(${i.src})`; s.className = 'on'; }; i.src = new URL('top.webp', import.meta.url).href; });
{ const j = load('day', null); report = load('report', null); score = load('score', null); if (j?.races) try { take(j); } catch { info = {}; } }
render(); setTimeout(() => { if (!fresh && !err) { err = info.now ? '前回の画面です。最新のデータを取りに行っています。' : 'サーバーを起こしています。1分ほどかかることがあります。'; render(); } }, 5000); sync().then(() => { syncReport(); syncScore(); }); setInterval(() => document.hidden || sync(), 60000); setInterval(() => { if (!document.hidden) { syncScore(); syncReport(); } }, 600000); document.addEventListener('visibilitychange', () => document.hidden || sync());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* なくても動く */ });
