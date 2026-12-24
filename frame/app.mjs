import { VENUES } from './nar.mjs';
import { raceView, postMs } from './view.mjs';
import { marketFrames } from './frame.mjs';
import { compare, PLACE_GAP, EXTREME, MIN_FIELD, TYPES } from './rules.mjs';
import { TESTS, verdict } from './verify.mjs';
import { NEW_TESTS } from './evolve.mjs';
import { MODEL } from './model.mjs';
import { index, fourth, PARTS, showTime } from './form.mjs';
import { boot, mean } from './stats.mjs';
import { ladder, COLOR, INK, EDGE } from './waku.mjs';
import { LOGO } from './logo.mjs';

const $ = s => document.querySelector(s), main = $('#main'), sheet = $('#sheet'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('frame:' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('frame:' + k, JSON.stringify(v)); } catch { /* 保存できなくても画面は使える */ } };
let db = {}, dates = [], date = null, info = {}, report = null, err = '', mine = new Set(load('mine', [])), open = load('others', true), allRows = false, allIndex = false, score = null;
const form = {}, model = () => ({ ...MODEL, ...(report?.model || {}) }), LEVEL = { see: '注目', normal: 'ふつう', skip: '見送り' };
const GOLD = '#E6CC94', WARN = '#FF7A5C', DIM = '#A89F8E', WHITE = '#F2EBDD';
const pct = (v, d = 0) => (100 * v).toFixed(d) + '%', od = v => v == null ? '―' : v.toFixed(1), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v), clock = t => new Date(t).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' }), bai = v => v.toFixed(2) + '倍', pt = v => (v >= 0 ? '+' : '−') + Math.abs(100 * v).toFixed(1);
const jday = d => { const [, m, x] = d.split('-').map(Number); return [`${m}/${x}`, '日月火水木金土'[new Date(d + 'T00:00:00Z').getUTCDay()]]; };
const cloth = (no, waku, c = '') => `<span class="c ${c}" style="background:${COLOR[waku]};color:${INK[waku]};border-color:${EDGE[waku]}">${no}</span>`, link = id => '#/race/' + encodeURIComponent(id), num = (v, u = '', c = '') => `<b class="n ${c}">${v}${u ? `<small>${u}</small>` : ''}</b>`;
const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z';
const starBtn = id => `<button class="st" data-star="${id}" aria-pressed="${mine.has(id)}" aria-label="${mine.has(id) ? 'マイレースから外す' : 'マイレースに入れる'}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}" fill="${mine.has(id) ? GOLD : 'none'}" stroke="${mine.has(id) ? GOLD : '#6E685C'}" stroke-width="1.6" stroke-linejoin="round"/></svg></button>`;
const ico = (d, c = WHITE, n = 22) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const RELOAD = `<button class="ib" data-act="reload" aria-label="更新する">${ico('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', DIM)}</button>`;
const h2 = (t, s = '') => `<div class="h"><h2>${t}</h2>${s ? `<p>${s}</p>` : ''}</div>`, sec = (t, s, body, c = '') => `<section class="${c}">${h2(t, s)}${body}</section>`, wait = (t, why = '材料がまだ揃っていません') => `<section>${h2(t)}<p class="none">${why}</p></section>`;
const rough = n => `<span class="rg" role="img" aria-label="荒れ度 5段階中${n}">${'★'.repeat(n)}</span>`;
const hitOf = v => { const no = v.call?.pick ?? v.judge?.main.pick.no, e = v.result?.rows.find(x => x.no === no), yen = v.result?.pay?.[no]; return yen ? { no, place: e?.place ?? '―', yen } : null; };
// 軸馬：3着内の見込みがいちばん高い馬。発走前に固定したものがあれば、そちらを出す
const GRADE = { high: '自信あり', mid: 'ふつう', low: '見送り' }, axTone = a => a.grade === 'high' ? 'hi' : a.grade === 'low' ? 'lo' : '';
const axisIn = v => { const c = v.axisCall, a = v.axis; if (!c) return a || null; const h = v.odds?.horses.find(x => x.no === c.no) || {}; return a?.no === c.no ? { ...a, p: c.p, f: c.f, grade: c.grade } : { ...h, ...c }; };
const axDone = (v, a) => { const e = v.result.rows.find(x => x.no === a.no), y = v.result.pay?.[a.no]; return e?.place <= 3 ? `<b class="ok">${e.place}着${y ? `<small>複勝${y}円</small>` : ''}</b>` : '<b class="ng">3着外</b>'; };
const past3 = (x, f) => { const q = [x?.a, x?.b].map(z => z && f(z)).filter(z => z?.n), n = q.reduce((s, z) => s + z.n, 0), w = k => q.reduce((s, z) => s + z.n * z[k], 0) / n; return n ? { n, hit: w('hit'), back: w('back') } : null; };
const nameOf = (v, no) => Object.values(db[v.id]?.entries || {}).find(e => e.no === no)?.name || '';

// ---- 共通の見出し
const fw = (w, c = '') => `<span class="w k${w} ${c}">${w}</span>`, medal = (w, c = '') => `<span class="md ${c}">${w ? fw(w, 'x') : '<span class="w x no">枠</span>'}</span>`;
const gapBig = g => `<p class="gp ${g > 0 ? 'up' : ''}"><small>乖離</small><b class="n">${sgn(g)}</b></p>`;
const top = k => `<header class="top"><button class="rb" data-act="days" aria-label="開催日を選ぶ">${ico('M4 7h16M4 12h16M4 17h16', GOLD, 20)}</button>${LOGO}<a class="rb" href="#/about" aria-label="見方と判定ルール"><svg width="20" height="20" viewBox="0 0 24 24" fill="${GOLD}" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></a></header>
  <p class="tl"><i></i><span>枠連と単勝の人気の乖離を読む</span><i></i></p><nav class="seg" aria-label="画面の切り替え"><a href="#/" ${k === 0 ? 'aria-current="page"' : ''}>レース分析</a><a href="#/pattern" ${k === 1 ? 'aria-current="page"' : ''}>パターン学習</a></nav>`;
const cd = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `あと${num(h, '時間')}${num(m, '分')}` : s >= 900 ? `あと${num(m, '分')}` : `あと${num(`${m}:${String(s % 60).padStart(2, '0')}`)}`; };
const leftOf = v => v.result ? '確定' : v.left == null ? '' : v.left > 0 ? `<span data-post="${postMs(db[v.id])}">${cd(postMs(db[v.id]) - Date.now())}</span>` : '発走済み';

// ---- 一覧
const isOff = v => v.level === 'off' || (v.runners > 0 && !v.target);
const STATE = { done: '判定盤面 取得済', live: '現在盤面の読み', wait: '盤面待ち' };
// 終わったのにオッズの記録がないレース。公式の確定オッズが入れば、確定オッズで計算して出す（採点には入れない）
const ended = v => !!v.result || (v.left != null && v.left <= 0), fixedOdds = v => v.state !== 'wait' && !v.at, stateOf = v => v.state === 'wait' && ended(v) ? 'オッズの記録なし' : fixedOdds(v) ? '確定オッズ' : STATE[v.state];
const fill = d => { const m = info.date === d ? info.fill : null; return m ? `公式の確定オッズを${jday(m)[0]}に取り込む予定です。` : ''; };
const frameOf = v => { const c = v.call, j = v.judge, m = j?.main, f = c && j?.frames.find(x => x.waku === c.waku); return c ? { waku: c.waku, gap: c.gap, type: c.type, no: c.pick, rank: f?.rank, winRank: f?.winRank } : m ? { waku: m.waku, gap: m.gap, type: m.type, no: m.pick.no, rank: m.rank, winRank: m.winRank } : null; };
const oddsOf = (v, no) => v.odds?.horses.find(h => h.no === no)?.win;
const doneTag = v => { const h = hitOf(v); return h ? `<b class="ok">${h.place}着<small>複勝${h.yen}円</small></b>` : '<b class="ng">3着外</b>'; };
const chip = (t, c = '') => `<span class="ch ${c}">${t}</span>`;
function card(v) {
  const f = frameOf(v), a = axisIn(v), st = v.result ? [fixedOdds(v) ? '確定オッズ' : '結果あり', ''] : isOff(v) ? [`対象外（${v.runners}頭）`, ''] : [stateOf(v), ''];
  return `<article class="my ${v.level === 'see' ? 'see' : ''}"><a href="${link(v.id)}" aria-label="${v.venue}${v.no}R"><div class="m1"><b class="vn">${v.venue}<span class="n">${v.no}R</span></b><span class="n tm">${v.post || '--:--'}</span><span class="lf">${leftOf(v)}</span></div>
  ${f ? `<div class="m2">${medal(f.waku)}<div><p class="wn"><b class="n">${f.waku}</b>枠</p><p class="rk">枠連<b class="n">${f.rank ?? '―'}</b>位<i></i>単勝<b class="n">${f.winRank ?? '―'}</b>位</p></div>${gapBig(f.gap)}</div><div class="m3">${chip(f.type, 'ty')}${v.level === 'see' ? chip('注目', 'on') : v.level === 'skip' ? chip('見送り') : ''}${chip(...st)}</div>
  <div class="m4"><span class="yu">優勢</span>${cloth(f.no, f.waku)}<b class="hn">${esc(nameOf(v, f.no))}</b>${v.result ? doneTag(v) : `<b class="n od">${od(oddsOf(v, f.no))}<small>倍</small></b>`}</div>${a ? `<div class="m4 ax4 ${axTone(a)}"><span class="yu">軸馬</span>${cloth(a.no, a.waku)}<b class="hn">${esc(nameOf(v, a.no))}</b>${v.result ? axDone(v, a) : `<b class="n od">${pct(a.p).slice(0, -1)}<small>%</small></b>`}</div>` : ''}${v.risk?.length ? `<p class="rs">人気馬に注意　${v.risk.map(h => `${h.no}番（${h.rank}番人気）`).join('・')}</p>` : ''}` : `<div class="m2 wt">${medal(0)}<div><p class="wn">${isOff(v) ? '対象外' : stateOf(v)}</p><p class="rk">${isOff(v) ? `${MIN_FIELD}頭未満のレース` : `${v.runners ? v.runners + '頭立て。' : ''}${ended(v) ? '確定オッズ待ち' : '発走15分前から計測'}`}</p></div></div>`}</a>${starBtn(v.id)}</article>`;
}
function row(v) {
  const f = frameOf(v), a = axisIn(v), ax = a?.grade === 'high' ? `<p class="h jk"><em>軸</em>${cloth(a.no, a.waku, 's')}<span>${esc(nameOf(v, a.no))}</span>${v.result ? axDone(v, a).replace(/<small>.*<\/small>/, '') : `<b class="n">${pct(a.p)}</b>`}</p>` : '';
  return `<article class="or ${v.level || ''}"><a href="${link(v.id)}" aria-label="${v.venue}${v.no}R"><div class="o1"><b class="n">${v.post || '--:--'}</b><span>${v.venue}<b class="n">${v.no}R</b></span></div>${f ? `${fw(f.waku, 'm')}<div class="o2"><p><small>乖離</small><b class="n g ${f.gap > 0 ? 'up' : ''}">${sgn(f.gap)}</b><span class="t">${f.type}</span>${v.level === 'see' ? '<em>注目</em>' : ''}</p><p class="h">${cloth(f.no, f.waku, 's')}<span>${esc(nameOf(v, f.no))}</span></p>${ax}${v.risk?.length ? `<p class="a">人気馬に注意　${v.risk.map(h => h.no + '番').join('・')}</p>` : ''}</div><div class="o3">${v.result ? doneTag(v) : `<b class="n od">${od(oddsOf(v, f.no))}<small>倍</small></b>`}</div>` : `<span class="w m no">枠</span><div class="o2 wt"><p>${isOff(v) ? `対象外（${v.runners}頭）` : v.state === 'wait' ? `${stateOf(v)}${v.runners ? `　${v.runners}頭` : ''}` : '枠連のオッズなし'}</p>${ax}</div>`}</a>${starBtn(v.id)}</article>`;
}
function home() {
  const vs = Object.values(db).filter(r => r.date === date).map(r => raceView(r, Date.now(), model())).sort((a, b) => (a.post || '99') < (b.post || '99') ? -1 : a.post === b.post ? VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue) : 1), done = v => v.result || !(v.left > -5);
  const [d, w] = date ? jday(date) : ['―', ''], my = vs.filter(v => mine.has(v.id)), next = my.length ? null : vs.find(v => !isOff(v) && !done(v)), ot = vs.filter(v => !mine.has(v.id) && v !== next), later = ot.filter(v => !done(v)), past = ot.filter(done), st = (t, n) => `<div class="mh"><h2>${t}</h2><small>${n}</small></div>`;
  const head = top(0) + `<div class="dr"><button data-act="days" aria-label="開催日を選ぶ"><b class="n">${d}</b><b>${w ? `（${w}）` : ''}</b><small>${vs.length ? [...new Set(vs.map(v => v.venue))].join('・') : '南関'}・${MIN_FIELD}頭以上</small></button><div><small>${info.odds_ok ? `更新 <b class="n">${clock(Date.parse(info.odds_ok))}</b>` : ''}</small>${RELOAD}</div></div>`;
  if (!vs.length) return head + `<p class="dash">${info.now ? '南関のレースがまだ入っていません。<br>開催日の朝8時から自動で入ります。' : '読み込み中…'}</p>`;
  const fx = vs.filter(v => fixedOdds(v) && (frameOf(v) || v.axis)), no = vs.filter(v => ended(v) && v.state === 'wait'), why = no.length ? `<p class="dash l">${no.length}レースは、発走前のオッズを記録できませんでした。${fill(date)}</p>` : fx.length ? `<p class="dash l"><b>${fx.length === vs.length ? '' : `${fx.length}レースは`}確定オッズでの計算です。</b>発走前の記録がないため、自動採点には入れていません。</p>` : '';
  return head + why + `<div class="mh s"><svg width="17" height="17" viewBox="0 0 24 24" fill="${GOLD}" aria-hidden="true"><path d="${STAR}"/></svg><h2>マイレース</h2><small>${my.length}レース</small></div>${my.length ? my.map(card).join('') : '<p class="dash">☆を付けたレースが、ここに発走順で並びます。</p>'}${next ? st('次のレース', '') + card(next) : ''}
  ${ot.length ? `<button class="ot" data-act="others" aria-expanded="${open}"><span><b>${my.length || next ? 'その他のレース' : 'レース'}</b><small>${ot.length}レース</small></span><span>${open ? 'たたむ' : '開く'}</span></button>${open ? later.map(row).join('') + (later.length && past.length ? '<p class="hd">終わったレース</p>' : '') + past.map(row).join('') : ''}` : ''}<details class="rl2"><summary><span>判定ルールと仕様</span></summary>${RULES()}</details>`;
}
const RULES = () => `<dl class="ab">${[['候補枠', '枠連合計の2位と3位の枠です。乖離が大きいほうを先に出します。'], ['乖離', '単勝合計の順位から、枠連の順位を引いた数です。+2なら、単勝より枠連で2つ上に売れています。'], ['型', `候補枠の人気上位2頭で分けます。片方の単勝が${EXTREME}倍以上なら片極端型、人気差1以内なら並び型、2なら中間型、3以上なら離れ型。1頭だけの枠は1頭枠です。`], ['優勢の馬', '候補枠の人気上位2頭を、単勝人気・複勝ズレ・複勝シェア・異常レシオ・馬連ワイド・単勝の流れで比べ、多く上回ったほうです。同数なら人気上位です。'], ['判定盤面', '発走15〜3分前のうち、5分前にいちばん近いオッズです。取れる前は最新のオッズで「現在盤面の読み」と出します。発走前の記録がない終わったレースは、「確定オッズ」と書いて計算し、自動採点には入れません。'], ['注目・見送り', `乖離が+1以上で、枠連の支持がふだんのばらつきより多ければ「注目」。乖離が0以下か、取消馬のいる枠は「見送り」です。${MIN_FIELD}頭未満は対象外です。`]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

// ---- レース
function shapeCard(v) {
  const s = v.shape;
  return `<section class="bx sh0"><div class="sh"><small>レースの荒れ</small><b>${s.label}</b><span role="img" aria-label="荒れ度 5段階中${s.stars}">${[1, 2, 3, 4, 5].map(i => `<svg width="19" height="19" viewBox="0 0 24 24" fill="${i <= s.stars ? GOLD : '#3A3324'}" aria-hidden="true"><path d="${STAR}"/></svg>`).join('')}</span></div>
  <div class="sb">${s.share.map((x, i) => `<i class="b${i}" style="width:${pct(x, 1)}"></i>`).join('')}</div><div class="s4">${['1番人気', '2番人気', '3番人気', '4番以下'].map((l, i) => `<p>${l}<b class="n">${pct(s.share[i], 1)}</b></p>`).join('')}</div><p class="note">4番人気以下が2頭以上、3着までに来る見込みは<b class="n">${pct(s.upset)}</b></p></section>`;
}
function oddsCard(v) {
  const cd = v.judge?.main.waku, buy = new Set((v.buys || []).map(h => h.no)), bad = new Set((v.risk || []).map(h => h.no));
  return sec('オッズと断層', v.final ? '確定オッズ' : v.lastAt ? `<b class="n">${clock(v.lastAt)}</b> のオッズ` : '', `<div class="tb"><div class="cr hh"><span>人気</span><span>馬番</span><span class="nm">馬名</span><span>単勝</span><span>複勝</span></div>${v.odds.horses.map((h, i) => {
    const l = v.odds.lines.find(x => x.after === i + 1);
    return `<div class="cr ${h.waku === cd ? 'cd' : ''}"><span class="n k">${h.rank}</span>${cloth(h.no, h.waku)}<span class="nm">${esc(h.name)}${bad.has(h.no) ? '<em class="bad">注意</em>' : buy.has(h.no) ? '<em>馬連で人気</em>' : ''}</span><b class="n ${h.win < 10 ? 'hot' : ''}">${od(h.win)}</b><span class="n pl ${h.pmax && h.pmax < 10 ? 'hot' : ''}">${h.pmin ? `${od(h.pmin)}-${od(h.pmax)}` : '―'}</span></div>${l ? `<div class="cf ${l.level === 'red' ? 'big' : ''}"><span>断層<b class="n">×${l.ratio.toFixed(1)}</b></span><i></i></div>` : ''}`; }).join('')}</div>`);
}
function wakuCard(v) {
  const j = v.judge; if (!j) return wait('枠連順位', !v.target ? `${MIN_FIELD}頭未満は対象外です` : v.board ? '枠連のオッズが取得途中です' : '枠連のオッズがありません');
  const p = j.pairs.slice(0, 3), fr = [...new Set(p.flatMap(x => [x.a, x.b]))].sort((a, b) => a - b), on = x => x.a === j.main.waku || x.b === j.main.waku;
  return sec('枠連順位（上位3組）', '', `<div class="w3">${p.map(x => `<div class="${on(x) ? 'cd' : ''}"><small><b class="n">${x.rank}</b>位</small><p>${fw(x.a)}<i></i>${fw(x.b)}</p><b class="n">${od(x.odds)}<small>倍</small></b></div>`).join('')}</div><p class="ap"><span>登場する枠</span>${fr.map(w => fw(w, 's')).join('')}</p>`);
}
function record(type) {
  const t = report?.next?.types?.find(x => x.label === type), a = t?.all; if (!a?.n) return `<div class="rec"><small>${type}の過去成績</small><p class="note">まだ集計できていません。</p></div>`;
  return `<div class="rec"><small>${type}の過去成績（<b class="n">${a.n}</b>レース・優勢の馬・確定オッズ）</small><div><p>3着内率<b class="n">${a.hit.toFixed(0)}<small>%</small></b></p><p>複勝回収率<b class="n">${a.back.toFixed(0)}<small>%</small></b></p>${a.base == null ? '' : `<p>同じ単勝の馬<b class="n dm">${a.base.toFixed(0)}<small>%</small></b></p>`}</div></div>`;
}
// 結論の中の軸馬。理由は「単勝の人気・枠連との関係・次の馬との断層」の3つだけ
function axisBlock(v) {
  const a = axisIn(v); if (!a) return ''; const g = past3(report?.next?.axis, z => z.grades?.[a.grade]), m = v.judge?.main, bad = (v.risk || []).some(h => h.no === a.no), q = [['単勝', `${a.rank}`, '番人気', 1]];
  if (a.ratio != null) q.push([`枠連での${a.waku}枠`, a.ratio.toFixed(2), '倍', a.f > -.07]); if (a.down != null) q.push(['次の馬との断層', '×' + a.down.toFixed(1), '', a.down >= 1.5]);
  return `<div class="axb ${axTone(a)}"><p class="gr1"><span class="yu">軸馬</span><b>${GRADE[a.grade]}</b></p><div class="pk">${cloth(a.no, a.waku, 'l')}<div><b class="${nameOf(v, a.no).length > 7 ? 'lg9' : ''}">${esc(nameOf(v, a.no))}</b><p class="fx"><span>${m?.pick.no === a.no ? '優勢の馬と同じ' : m?.waku === a.waku ? '候補枠の馬' : `${a.waku}枠`}</span><span>単勝<b class="n">${od(a.win)}</b>倍</span></p></div><p class="xp">${num(pct(a.p).slice(0, -1), '%')}<small>3着内の見込み</small></p></div><div class="x3">${q.map(([l, n, u, k]) => `<p class="${k ? '' : 'no'}"><small>${l}</small>${num(n, u)}</p>`).join('')}</div>
  <p class="gr2">${bad ? '枠連で売れていない人気馬です' : a.p >= .85 && a.grade !== 'high' ? '見込みは高いが、枠連の裏づけがありません' : g ? `「${GRADE[a.grade]}」は過去${g.n}レースで3着内${g.hit.toFixed(0)}%・回収${g.back.toFixed(0)}%` : ''}</p>${v.result ? `<p class="rz"><span>軸馬の結果</span>${axDone(v, a)}</p>` : ''}</div>`;
}
function verdictCard(v) {
  const j = v.judge, c = v.call; if (!j && axisIn(v)) return `<section class="vd" id="vd"><div class="vk"><b>結論</b>${chip('軸馬だけ')}</div>${axisBlock(v)}<p class="note">${MIN_FIELD}頭未満なので、候補枠は出していません。</p></section>`; if (!j) return c ? sec('結論', '', `<p class="note">発走前に固定した結論は${c.waku}枠・${c.pick}番です。</p>`) : '';
  const m = j.main, s = j.sub, p = m.pick, same = !c || (c.waku === m.waku && c.pick === p.no);
  return `<section class="vd ${v.level || ''}" id="vd"><div class="vk"><b>結論</b>${v.level === 'see' ? chip('注目', 'on') : v.level === 'skip' ? chip(m.sub ? '見送り　取消あり' : '見送り') : ''}</div><div class="m2">${medal(m.waku)}<div><p class="wn"><small>候補枠</small><b class="n">${m.waku}</b>枠</p><p class="rk">枠連<b class="n">${m.rank}</b>位<i></i>単勝合計<b class="n">${m.winRank}</b>位</p></div>${gapBig(m.gap)}</div>
  <div class="m3">${chip(m.type, 'ty')}${m.gap > 0 ? chip('乖離形', 'ty') : ''}${chip(m.best ? `上位10組に${m.times}回・最良${m.best}位` : '上位10組になし')}</div>${ladder(j.frames, m.waku, s?.waku)}
  <div class="pk"><span class="yu">優勢</span>${cloth(p.no, p.waku, 'l')}<div><b>${esc(p.name)}</b><p class="fx"><span>${p.rank}番人気</span><span>単勝<b class="n">${od(p.win)}</b>倍</span><span>複勝<b class="n">${od(p.pmin)}-${od(p.pmax)}</b></span></p></div></div>${v.result ? `<p class="rz"><span>優勢の馬の結果</span>${doneTag(v)}</p>` : ''}${axisBlock(v)}
  ${m.ratio == null ? '' : `<p class="note">${m.waku}枠を含む枠連の支持は<b class="n">${pct(m.support, 1)}</b>。単勝から見込まれる<b class="n">${pct(m.expect, 1)}</b>の<b class="n">${m.ratio.toFixed(2)}</b>倍です。</p>`}${m.sub ? '<p class="note">この枠に取消の馬がいます。その票は同じ枠の馬に残るので、判定は見送りです。</p>' : ''}${s ? `<p class="s2"><span>もう1つの候補枠</span>${fw(s.waku, 's')}<span>枠連<b class="n">${s.rank}</b>位・乖離<b class="n">${sgn(s.gap)}</b>・${s.type}</span></p>` : ''}${record(m.type)}
  <p class="lock">${c ? `${ico('M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z', DIM, 15)}${clock(v.fixedAt)}に固定${same ? '。書き換えません' : `した結論は${c.waku}枠・${c.pick}番`}` : fixedOdds(v) ? '確定オッズでの計算です。自動採点には入れません' : v.result || v.final ? '発走前に固定した結論はありません' : '発走3分前に固定し、結果で自動採点します'}</p></section>`;
}
function riskCard(v) {
  if (!v.risk?.length) return ''; const a = report?.a?.weak, b = report?.b?.weak, ok = a?.n && b?.n && verdict(report.a, report.b, 'weak') === 'minus', w = f => ((a[f] * a.n + b[f] * b.n) / (a.n + b.n)).toFixed(0);
  return `<section class="warn"><h2>人気馬に注意</h2>${v.risk.map(h => `<div class="pk">${cloth(h.no, h.waku, 'l')}<div><b>${esc(h.name)}</b><p>${h.rank}番人気　単勝<b class="n">${od(h.win)}</b>倍</p></div><p class="wr"><b class="n">${h.fr.toFixed(2)}<small>倍</small></b><small>${h.waku}枠の枠連</small></p></div>`).join('')}<p class="note">単勝の人気ほど、枠連では売れていません。${ok ? `同じ形の人気馬は過去${a.n + b.n}頭で3着内${w('hit')}%。同じ単勝の馬の${w('base')}%を下回ります。` : ''}</p></section>`;
}
const VAL = { 単勝人気: h => h.rank + '番', 複勝ズレ: h => h.placeGap == null ? '―' : (h.placeGap < 0 ? '−' : '+') + Math.abs(h.placeGap).toFixed(1), 複勝シェア: h => h.placeShare == null ? '―' : pct(h.placeShare, 1), 異常レシオ: h => h.ratio == null ? '―' : '×' + h.ratio.toFixed(2), '馬連・ワイド': h => h.pull == null ? '―' : '×' + Math.exp(h.pull).toFixed(2), 単勝の流れ: h => h.flow == null ? '―' : h.flow < -.03 ? '買われる' : h.flow > .03 ? '売られる' : '横ばい' };
function compareCard(v) {
  const j = v.judge; if (!j) return ''; const m = j.main, h = m.two[0];
  if (m.two.length < 2) { const ok = h.placeGap >= PLACE_GAP; return sec('枠の馬番比較', `${m.waku}枠は1頭だけ`, `<div class="bx"><div class="pk">${cloth(h.no, h.waku, 'l')}<div><b>${esc(h.name)}</b><p>${h.rank}番人気　単勝<b class="n">${od(h.win)}</b>倍</p></div></div><div class="cms">${['複勝ズレ', '複勝シェア', '異常レシオ', '馬連・ワイド', '単勝の流れ'].map(k => `<p class="c1"><span>${k}${k === '複勝ズレ' ? `（基準 +${PLACE_GAP.toFixed(1)}）` : ''}</span><b class="n ${k === '複勝ズレ' && ok ? 'g' : ''}">${VAL[k](h)}</b></p>`).join('')}</div><p class="sum">${h.placeGap == null ? '複勝オッズ待ち' : ok ? '複勝ズレが基準を超えています' : '複勝ズレは基準に届かず'}</p></div>`); }
  const [a, b] = m.two, c = m.cmp || compare(a, b), best = c.best, side = x => `<div class="hc ${x === best ? 'on' : ''}">${cloth(x.no, x.waku, 'l')}<b>${esc(x.name)}</b><small>${x === best ? '優勢' : '劣勢'}</small></div>`;
  return sec('枠の馬番比較', `${m.waku}枠・${m.horses.length}頭${m.horses.length > 2 ? '（人気上位2頭）' : ''}`, `<div class="bx"><div class="two">${side(a)}${side(b)}</div><div class="cms">${c.rows.map(r => `<p class="cm"><b class="n ${r.win > 0 ? 'g' : ''} ${r.label === '単勝の流れ' ? 'tx' : ''}">${VAL[r.label](a)}</b><span>${r.label}</span><b class="n ${r.win < 0 ? 'g' : ''} ${r.label === '単勝の流れ' ? 'tx' : ''}">${VAL[r.label](b)}</b></p>`).join('')}</div><p class="sum"><b>${best.no}番が優勢</b>${c.left === c.right ? '同数のため人気上位' : `${c.known}項目中${Math.max(c.left, c.right)}項目で上回る`}</p></div>`);
}
// 3着内率の点と幅。縦の線が同じ単勝の馬の目安
const dots = (rows, max = 70) => `<div class="dt">${rows.map(([l, x, c = GOLD]) => { const at = v => Math.max(0, Math.min(100, 100 * v / max)), lo = x.lo ?? x.base + x.diffCi[0], hi = x.hi ?? x.base + x.diffCi[1]; return `<div><p>${l}<small>${x.n}${x.u || 'レース'}</small></p><div class="ax"><i class="ci" style="left:${at(lo).toFixed(1)}%;width:${(at(hi) - at(lo)).toFixed(1)}%"></i>${x.base == null ? '' : `<i class="bs" style="left:${at(x.base).toFixed(1)}%"></i>`}<i class="p" style="left:${at(x.hit).toFixed(1)}%;background:${c}"></i></div>${num(x.hit.toFixed(0), '%')}<b class="n bk">${x.back.toFixed(0)}<small>%</small></b></div>`; }).join('')}</div>`;
const tone = x => x.verdict === 'plus' || x.verdict === 'buy' ? GOLD : x.verdict === 'minus' ? WARN : WHITE;
const KEYS = '<p class="ax-k"><span><i class="p"></i>3着内率</span><span><i class="bs"></i>同じ単勝の馬の目安</span><span>右端は複勝の回収</span></p>';
const past = v => form[v.id]?.runs, noForm = v => form[v.id] === undefined ? '読み込み中' : form[v.id] && form[v.id].months < 3 ? '近走を取り込み中です' : '近走の材料が足りません';
function flowCard(v, r) {
  const x = past(v) ? fourth(r, past(v)) : null; if (!x) return wait('展開予測（4コーナー）', noForm(v) + (v.corner ? `。実際は ${esc(v.corner)}` : ''));
  // 長方形の馬場：上が内ラチ、左が進行方向。横は近走から予測した前後、縦の段は重なりをよけるため馬番の内から順に置く
  const by = new Map(Object.values(r.entries).map(h => [h.no, h])), n = x.horses.length, lo = x.horses[0].at, hi = Math.max(lo + .15, x.horses.at(-1).at), cd = v.judge?.main.waku, chk = report?.next?.corner?.b, W = 358, GAP = 49, ROW = 50, lanes = [];
  const pts = x.horses.map((h, i) => ({ h: by.get(h.no), known: h.known, x: 30 + (W - 60) * (.5 * (h.at - lo) / (hi - lo) + .5 * i / (n - 1)) })).sort((a, b) => a.h.no - b.h.no);
  for (const p of pts) { let l = 0; while (lanes[l]?.some(q => Math.abs(q - p.x) < GAP)) l++; (lanes[l] ||= []).push(p.x); p.y = 52 + l * ROW; }
  const H = 40 + lanes.length * ROW + 8, t = (a, y, s, z, w, c, m = 'middle', f = 'Zen Kaku Gothic New') => `<text x="${a}" y="${y}" text-anchor="${m}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`;
  return sec('展開予測（4コーナー）', 'ペース <b class="n">―</b>', `<svg class="tk" viewBox="0 0 ${W} ${H}" role="img" aria-label="前から予測した並び：${x.horses.map(h => h.no).join('、')}"><defs><linearGradient id="dirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A3020"/><stop offset="1" stop-color="#231D13"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#dirt)"/><rect width="${W}" height="7" fill="#8C7448"/><rect y="7" width="${W}" height="1.5" fill="#F2EBDD" fill-opacity=".55"/>${lanes.slice(1).map((_, i) => `<path d="M0 ${27 + (i + 1) * ROW + 5}H${W}" stroke="#F2EBDD" stroke-opacity=".05"/>`).join('')}${t(12, 26, '← 進行方向', 11, 700, '#CFC6B4', 'start')}${t(W - 12, 26, '内ラチ', 11, 500, DIM, 'end')}${pts.map(p => { const on = p.h.waku === cd, k = p.known; return `<g>${on ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y}" r="17" fill="none" stroke="#F6E4B8" stroke-width="2"/>` : ''}<circle cx="${p.x.toFixed(1)}" cy="${p.y}" r="13.5" fill="${COLOR[p.h.waku]}" fill-opacity="${k ? 1 : .35}" stroke="${on ? '#231D13' : EDGE[p.h.waku]}" stroke-opacity="${k ? 1 : .5}" stroke-width="1.2"/>${t(p.x.toFixed(1), p.y + 6.2, p.h.no, 18, 800, k ? INK[p.h.waku] : '#CFC6B4', 'middle', 'Barlow Condensed')}${t(p.x.toFixed(1), p.y + (on ? 29 : 27), esc([...p.h.name].slice(0, 4).join('')), 11, 700, !k ? '#8C8068' : on ? '#F6E4B8' : '#DDD3BF')}</g>`; }).join('')}</svg>${v.corner ? `<p class="real"><span>実際</span><b class="n">${esc(v.corner)}</b></p>` : ''}<p class="note">横の位置は、南関での近5走のコーナー位置からの予測です。上下の段は馬番の内から順に置いたもので、内外の予測ではありません。${x.known < n ? `薄い${n - x.known}頭は南関の近走がありません。` : ''}${chk?.n ? `過去${chk.n}レースで、実際の順番との一致度は${chk.rho.toFixed(2)}でした（1で完全一致、0で無関係）。` : ''}ペース（H・M・S）は、過去のレースで当たると確かめられるまで空けています。</p>`);
}
function chart(series, t, fmt) {
  const pts = series.flatMap(s => s.p), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), X = x => 6 + 280 * (x - x0) / (x1 - x0 || 1), Y = y => 16 + 92 * (1 - (y - y0) / (y1 - y0 || 1)), tx = (x, y, a, c, s, w = 500, f = 'Barlow Condensed', z = 17) => `<text x="${x}" y="${y}" text-anchor="${a}" font-family="${f}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`;
  return `<svg class="gr" viewBox="0 0 360 134" role="img" aria-label="推移">${series.map(s => { const e = s.p.at(-1); return `<path d="M${s.p.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="3" stroke-linejoin="round" ${s.d ? 'stroke-dasharray="2 5" stroke-linecap="round"' : ''}/><circle cx="${X(e[0]).toFixed(1)}" cy="${Y(e[1]).toFixed(1)}" r="4.5" fill="${s.c}"/>${tx(296, Y(e[1]) + 6, 'start', s.c, `${s.l} ${fmt(e[1])}`, 700)}`; }).join('')}${[x0, x1].map((x, i) => tx(X(x), 130, i ? 'end' : 'start', DIM, x >= t ? '締切後' : `${Math.round((t - x) / 6e4)}分前`, 500, 'Zen Kaku Gothic New', 12)).join('')}</svg>`;
}
function charts(v, r) {
  const j = v.judge, t = postMs(r), s = v.snaps?.filter(x => x.at) || []; if (!j || !t || s.length < 2) return wait('推移グラフ', v.final && !s.length ? 'このレースは時刻ごとの記録がありません' : '記録が2回たまると出ます');
  const line = (get, l, c, d) => ({ l, c, d, p: s.map(x => [x.at, get(x)]).filter(p => p[1] != null && Number.isFinite(p[1])) }), a = j.main.two.map((h, i) => line(x => x.odds.win[h.no], h.no + '番', i ? DIM : GOLD)).filter(x => x.p.length > 1), b = [line(x => marketFrames(x.odds.waku)?.frames[j.main.waku], j.main.waku + '枠', GOLD)].filter(x => x.p.length > 1);
  return sec('推移グラフ', '', `${b.length ? `<h3>枠連の支持</h3>${chart(b, t, y => pct(y))}` : ''}${a.length ? `<h3>単勝オッズ</h3>${chart(a, t, y => y.toFixed(1))}` : ''}`);
}
function indexCard(v, r) {
  const fm = report?.next?.form, x = past(v) && fm ? index(r, past(v), fm) : null; if (!x) return wait('指数ランキング', !fm && past(v) ? '重みを検証中です' : noForm(v));
  const rk = new Map((v.odds?.horses || []).map(h => [h.no, h.rank])), t = report.next.tests?.form, by = new Map(Object.values(r.entries).map(h => [h.no, h])), rows = allIndex ? x.rows : x.rows.slice(0, 5), hi = x.rows[0].point, lo = x.rows.at(-1).point;
  return sec('指数ランキング', '50がこのレースの平均', `<div class="ix">${rows.map(h => `<div><span class="n k">${h.rank}</span>${cloth(h.no, by.get(h.no).waku)}<div><p>${esc(h.name)}<small>${rk.get(h.no) ? rk.get(h.no) + '番人気' : ''}${h.n ? '' : '　南関の近走なし'}</small></p><i style="width:${Math.max(3, 100 * (h.point - lo) / (hi - lo || 1)).toFixed(0)}%"></i></div>${num(h.point)}</div>`).join('')}</div>${x.rows.length > 5 ? `<button class="more" data-act="index"><span>${allIndex ? '上位5頭にする' : `全${x.rows.length}頭を見る`}</span></button>` : ''}<p class="note">${PARTS.filter((_, k) => fm.w[k] > 0).join('・')}から計算し、オッズは使っていません。${t?.verdict === 'plus' ? '単勝オッズに足すと、当たり方が良くなりました。' : '単勝オッズに足しても当たり方は良くなっていません。参考です。'}</p>`);
}
const KIND = ['単勝', '複勝', '枠連', '馬連', 'ワイド', '枠単', '馬単', '3連複', '3連単'];
function resultCard(v) {
  const x = v.result; if (!x) return ''; const by = new Map((v.odds?.horses || []).map(h => [h.no, h])), rows = allRows ? x.rows : x.rows.slice(0, 3);
  return sec('結果・払戻', '', `<div class="tb">${rows.map(e => { const o = by.get(e.no); return `<div class="fr"><span class="ps"><b class="n">${e.place}</b>着</span><span class="q" style="background:${COLOR[e.waku]};color:${INK[e.waku]}"><b class="n">${e.no}</b><small>${e.waku}枠</small></span><span class="hn2"><b>${esc(e.name)}</b><small>${esc(e.sex || '')}${e.age || ''}　${esc(e.jockey)}${e.kg ? ` ${esc(e.kg)}` : ''}</small><small>${e.bw ? `${e.bw}kg${e.bwd ? `(${esc(e.bwd)})` : ''}` : ''}　${esc(e.trainer || '')}</small></span><span class="tt"><b class="n">${esc(showTime(e.time))}</b><b class="n ${o && o.win < 10 ? 'hot' : 'dm'}">${o ? od(o.win) + '<small>倍</small>' : ''}</b><small>${o ? o.rank + '番人気' : ''}</small></span></div>`; }).join('')}</div>${x.rows.length > 3 ? `<button class="more" data-act="rows"><span>${allRows ? '3着までにする' : '全着順を見る'}</span></button>` : ''}${x.pays ? `<div class="tb py0">${KIND.map((k, i) => x.pays[k]?.length ? `<div class="py p${i}"><b>${k}</b><div>${x.pays[k].map(([c, y, p]) => `<p><b class="n">${esc(c)}</b><b class="n y">${y.toLocaleString()}<small>円</small></b><small>${p ? p + '番人気' : ''}</small></p>`).join('')}</div></div>` : '').join('')}</div>` : ''}`);
}
function race(id) {
  const back = `<a class="bk" href="#/">${ico('M15 5l-7 7 7 7', GOLD, 20)}レース一覧</a>`, r = db[id]; if (!r) return `<header class="tp">${back}</header><p class="dash">${fresh ? 'このレースのデータがありません。' : '読み込み中…'}</p>`;
  const v = raceView(r, Date.now(), model()), on = v.state !== 'wait', f = on ? frameOf(v) : null;
  return `<header class="tp">${back}<span>${RELOAD}${starBtn(id)}</span></header><div class="rh"><div><h1>${v.venue}<b class="n">${v.no}R</b></h1><p><b class="n">${v.post || '--:--'}</b><span class="lf">${leftOf(v)}</span></p></div><p class="rn">${esc(v.name)}</p><p class="rd">${v.dist ? `ダ${v.dist}m・` : ''}${v.runners}頭${v.going ? `・${esc(v.going)}` : ''}${on && !isOff(v) ? chip(v.at ? `${v.state === 'done' ? '判定盤面' : '現在盤面'} ${clock(v.at)}` : '確定オッズ', 'ty') : ''}</p></div>
  ${f ? `<button class="strip" data-act="jump">${fw(f.waku, 'm')}<b>${f.waku}枠</b><span>乖離<b class="n ${f.gap > 0 ? 'up' : ''}">${sgn(f.gap)}</b></span><span class="t">${f.type}</span>${cloth(f.no, f.waku)}${ico('M6 9l6 6 6-6', DIM, 18)}</button>` : ''}
  ${!on ? `<p class="dash">${ended(v) ? `発走前のオッズを記録できませんでした。${fill(v.date)}` : '発走15分前からオッズの計測が始まります。'}</p>${flowCard(v, r)}${indexCard(v, r)}` : shapeCard(v) + oddsCard(v) + wakuCard(v) + verdictCard(v) + riskCard(v) + compareCard(v) + flowCard(v, r) + charts(v, r) + indexCard(v, r)}${resultCard(v)}<a class="more" href="#/"><span>レース一覧に戻る</span></a>`;
}

// ---- 成績
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / 2 / n, e = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [100 * (c - e) / d, 100 * (c + e) / d]; };
const own = rows => { const n = rows.length, k = rows.filter(r => r.hit).length, [lo, hi] = wilson(k, n); return { n, k, hit: 100 * k / n, back: mean(rows.map(r => r.yen)), lo, hi, base: null, bc: k >= 5 ? boot(rows, q => mean(q.map(r => r.yen))) : null }; };
const LIVE = [...TYPES.map(t => [t, r => r.type === t]), ['乖離+2以上', r => r.gap >= 2], ['乖離+1', r => r.gap === 1], ['注目', r => r.level === 'see'], ['ふつう', r => r.level === 'normal'], ['見送り', r => r.level === 'skip'], ...VENUES.map(t => [t, r => r.venue === t])], MARKS = [['馬連で買われた馬', r => r.buys || []], ['注意の人気馬', r => r.risk || []]];
function livePart() {
  const rows = score?.rows || []; if (!rows.length) return sec('自動採点', '', `<p class="none">次の南関の開催日から始まります。発走3分前の結論を保存し、書き換えずに結果で採点します。${score?.wait ? `結果待ちは${score.wait}レースです。` : ''}</p>`);
  const o = own(rows), g = [...LIVE.map(([l, f]) => [l, rows.filter(f)]), ...MARKS.map(([l, f]) => [l, rows.flatMap(f)])].map(([l, q]) => [l, q]).filter(x => x[1].length), big = g.filter(x => x[1].length >= 20), few = g.filter(x => x[1].length < 20);
  return sec('自動採点', '発走前に固定した結論だけ', `<div class="fig f3"><div>${num(o.n)}<p>レース</p></div><div>${num(o.hit.toFixed(0), '%')}<p>3着内率</p><small>${o.lo.toFixed(0)}〜${o.hi.toFixed(0)}%</small></div><div>${num(o.back.toFixed(0), '%')}<p>複勝の回収率</p><small>${o.bc ? `${o.bc[0].toFixed(0)}〜${o.bc[1].toFixed(0)}%` : ''}</small></div></div>${big.length ? dots(big.map(([l, q]) => [l, { ...own(q), u: '件' }, WHITE])) : ''}${few.length ? `<p class="note">20件まで率を出さないもの：${few.map(([l, q]) => `${l} ${q.length}件中${q.filter(r => r.hit).length}回`).join('、')}</p>` : ''}<p class="note">小さい幅は、偶然でぶれる範囲です。${o.n < 100 ? `まだ${o.n}レースなので、良し悪しは言えません。` : ''}結果待ちは${score.wait}レースです。</p>
  <details><summary>1レースずつ見る</summary>${rows.slice(-40).reverse().map(r => `<p class="lg"><span class="n">${jday(r.date)[0]}</span><span>${r.venue}<b class="n">${r.no}R</b></span>${cloth(r.pick, r.waku, 's')}<span>${LEVEL[r.level]}</span><b class="${r.hit ? 'gold' : ''}">${r.place ? r.place + '着' : '―'}${r.hit ? ` ${r.yen}円` : ''}</b></p>`).join('')}</details>`);
}
function axisPart() {
  const x = report?.next?.axis, rs = score?.axes || [], G = [['high', '自信あり'], ['mid', 'ふつう'], ['low', '見送り']], line = (l, z, c = '') => z ? `<div class="${c}"><p>${l}</p><span class="n">${z.n}</span>${num(z.hit.toFixed(0), '%')}<b class="n bk">${z.back.toFixed(0)}<small>%</small></b></div>` : '', head = t => `<div class="hh"><p>${t}</p><span>レース</span><span>3着内</span><span>複勝回収</span></div>`;
  const tal = q => q.length ? { n: q.length, hit: 100 * q.filter(r => r.hit).length / q.length, back: mean(q.map(r => r.yen)) } : null, live = rs.length ? `<div class="at">${head('発走前に固定した軸馬')}${G.map(([g, l]) => line(l, tal(rs.filter(r => r.grade === g)), g === 'high' ? 'on' : '')).join('')}${line('全レース', tal(rs))}</div>` : '';
  if (!x?.a?.core) return live ? sec('軸馬の成績', '', live) : ''; const all = past3(x, z => z.core);
  return sec('軸馬の成績', '3着以内に来た率', `${live}<div class="at">${head('過去のレース')}${line('見込み90%以上', past3(x, z => z.top), 'on')}${G.map(([g, l]) => line(l, past3(x, z => z.grades?.[g]), g === 'high' ? 'on' : '')).join('')}${line('全レース', all)}${line('1番人気', past3(x, z => z.fav), 'fv')}</div><p class="note">南関${all.n}レース（9頭以上）を、先の結果を見ずに決めた式で当てた成績です。全レースでは1番人気と同じで、見込みの高いレースに絞ると当たりが増えます。確定オッズでの計算です。複勝を買い続けて増える水準ではありません。</p>`);
}
const SAY = { see: '「注目」の優勢馬', skip: '「見送り」の優勢馬', pull: '馬連・ワイドの売れ方（全馬）', hot: '異常レシオが高い馬', form: '指数（全馬）', formMid: '指数1位の4番人気以下', above: '断層のすぐ上の優勢馬', pick: '優勢馬（全レース）', buy: '馬連で買われた馬', buyMid: '馬連で買われた4番人気以下' }, SAY0 = { frame: '枠のズレ（連対する枠を読む）', all: '枠のズレ（全馬の3着内）', mid: '枠のズレ（4番人気以下）', mark: '枠連で売れすぎの中穴馬', weak: '枠連で売れない人気馬', above: '断層のすぐ上の中穴馬', below: '断層のすぐ下の中穴馬', both: '売れすぎで断層のすぐ上の中穴馬' };
const RES = { buy: ['買える水準', GOLD], plus: ['効いた', GOLD], minus: ['来なかった', WARN], none: ['確かでない', DIM], short: ['数が足りない', DIM] };
function pattern() {
  const p = report?.next, ok = p?.types, g = (t, q) => `<h3>${t}</h3>${dots(q.filter(x => x.all.n >= 20).map(x => [x.label, x.all, tone(x)]))}`, tests = [...(ok ? NEW_TESTS.filter(([k]) => p.tests[k]).map(([k, l]) => [p.tests[k].verdict, SAY[k] || l]) : []), ...(report?.a ? TESTS.map(([k, l]) => [verdict(report.a, report.b, k), SAY0[k] || l]) : [])], rank = { buy: 0, plus: 1, minus: 2, none: 3, short: 4 };
  return `${top(1)}${axisPart()}${livePart()}
  ${!ok ? wait('型ごとの過去成績', '南関の過去レースを集計しています') : sec('型ごとの過去成績', `${p.from.slice(0, 7).replace('-', '年')}月〜${p.to.slice(0, 7).replace('-', '年')}月　${p.n}レース`, `<p class="note">候補枠の優勢馬の複勝を、毎レース1頭ずつ買った成績です。確定オッズでの計算なので、発走5分前の成績とは少し違います。</p>${KEYS}${g('型', p.types)}${g('乖離', p.gaps)}${g('見る価値', p.levels)}${p.tests.buy && report.a?.weak ? `<h3>馬ごとの印</h3>${dots([['馬連で買われた馬', { ...p.tests.buy.all, u: '頭' }, tone(p.tests.buy)], ['注意の人気馬', (({ a: { weak: a }, b: { weak: b } }) => { const n = a.n + b.n, w = f => (a[f] * a.n + b[f] * b.n) / n; return { n, u: '頭', hit: w('hit'), base: w('base'), back: w('back'), diffCi: [Math.min(a.diffCi[0], b.diffCi[0]), Math.max(a.diffCi[1], b.diffCi[1])] }; })(report), WARN]])}` : ''}${g('競馬場', p.venues)}<p class="note">金は前半（9月まで）と後半（10月から）の両方で目安より来たもの、朱は両方で来なかったものです。${[...p.levels, ...p.types, ...p.gaps, ...p.venues].some(x => x.all.back > 100) ? '' : '複勝の回収が100%を超えた形はありません。'}</p>`)}
  ${ok ? sec('荒れ具合は当たるか', '4番以下が2頭以上来た率', `<div class="ud">${[0, 1, 2, 3, 4].map(i => { const x = p.stars.b[i], y = p.stars.a[i]; return `<div>${num(x.upset == null ? '―' : x.upset.toFixed(0), '%')}<i style="height:${(x.upset || 0) * 1.7}px"><u style="bottom:${(y.upset || 0) * 1.7}px"></u></i>${rough(i + 1)}</div>`; }).join('')}</div><p class="note">4番人気以下が2頭以上、3着までに来たレースの割合です。棒が10月から、横線が9月まで。右の段ほど荒れる見込みのレースです。</p>`) : ''}
  ${tests.length ? sec('何が効いたか', '前半・後半の両方で確かめる', `<div class="ts">${tests.sort((a, b) => rank[a[0]] - rank[b[0]]).map(([k, l]) => `<p><b style="color:${RES[k][1]}">${RES[k][0]}</b><span>${l}</span></p>`).join('')}</div>`) : ''}`;
}
// ---- 見方
function about() {
  const demo = [[4, 1, 1], [6, 2, 4], [3, 3, 2], [7, 4, 3], [8, 5, 5], [1, 6, 7], [5, 7, 6], [2, 8, 8]].map(([waku, rank, winRank]) => ({ waku, rank, winRank })), q = [['断層', '人気順に見て、すぐ上の馬の1.5倍以上オッズが離れた所です。緑の細い線が1.5倍以上、黄色の太い線が2倍以上です。'], ['レースの荒れ', '単勝オッズから、4番人気以下が2頭以上3着までに来る見込みを出し、星5つで表します。'], ['馬番比較の数字', '複勝ズレは、複勝の支持率から単勝の支持率を引いた数です。異常レシオと馬連・ワイドは、同じ単勝オッズの馬の平均と比べた倍率で、×1.00がふつうです。'], ['軸馬', '3着以内に来る見込みがいちばん高い1頭です。単勝の人気、その枠が枠連でどれだけ売れているか、上下の馬とのオッズ断層から計算します。見込み85%以上で、枠連でも売れていれば「自信あり」、70%未満は「見送り」です。9頭以上のレースで出します。'], ['人気馬に注意', '1〜3番人気なのに、その枠が枠連で売れていない馬です。過去の検証では、同じ単勝の馬より来ていません。'], ['結論の固定', '発走3分前に結論を保存し、あとから書き換えません。結果が出たら自動で採点します。'], ['データ', '地方競馬公式のデータダウンロードだけを、決められた間隔（2分に1回まで）で使います。対象は浦和・船橋・大井・川崎です。']];
  return `<header class="tp"><a class="bk" href="#/">${ico('M15 5l-7 7 7 7', GOLD, 20)}レース一覧</a></header><h1 class="ph">見方と判定ルール</h1><p class="note">同じ枠の馬の人気は、単勝でも枠連でも同じくらいの順位になるはずです。枠連でだけ順位が高い枠には、単勝に出ていない票が入っています。その差が「乖離」です。</p><div class="bx">${ladder(demo, 6, 3)}<p class="note ce">説明用の図です。6枠は単勝4位なのに枠連2位で、乖離は+2です。</p></div>${RULES()}<dl class="ab">${q.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="note">オッズの最終取得 ${info.odds_ok ? clock(Date.parse(info.odds_ok)) : 'まだ'}　出馬表と結果 ${info.race_ok ? clock(Date.parse(info.race_ok)) : 'まだ'}</p><a class="more" href="/potun"><span>前の地方版（全場）を開く</span></a>`;
}
function panel(on) {
  if (!on) { sheet.hidden = true; sheet.innerHTML = ''; return; }
  sheet.innerHTML = `<button class="shade" data-act="close" aria-label="閉じる"></button><div class="pn" role="dialog" aria-label="開催日を選ぶ"><h2>開催日</h2><div>${dates.map(d => { const [a, b] = jday(d); return `<button data-date="${d}" aria-pressed="${d === date}"><b class="n">${a}</b>${b}</button>`; }).join('') || '<p class="none">まだ記録がありません。</p>'}</div></div>`; sheet.hidden = false;
}
let shown = '';
function render() {
  const h = decodeURIComponent(location.hash.slice(1) || '/'), k = h.startsWith('/pattern') ? 1 : h.startsWith('/about') ? 2 : 0, body = h.startsWith('/race/') ? race(h.slice(6)) : k === 1 ? pattern() : k === 2 ? about() : home(), out = (err ? `<p class="err" role="alert">${esc(err)}</p>` : '') + body;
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
  else if (a === 'others') { open = !open; save('others', open); render(); }
  else if (a === 'jump') document.querySelector('#vd')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  else if (a === 'rows') { allRows = !allRows; render(); } else if (a === 'index') { allIndex = !allIndex; render(); } else if (a === 'reload') sync(); else if (a === 'close') panel(); else if (a === 'days') panel(true);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') panel(); });
addEventListener('hashchange', () => { err = ''; allRows = allIndex = false; panel(); render(); scrollTo(0, 0); sync(); });
setInterval(() => { for (const el of document.querySelectorAll('[data-post]')) { const t = cd(el.dataset.post - Date.now()); if (el.innerHTML !== t) el.innerHTML = t; } }, 1000);
{ const j = load('day', null); report = load('report', null); score = load('score', null); if (j?.races) try { take(j); } catch { info = {}; } }
render(); setTimeout(() => { if (!fresh && !err) { err = info.now ? '前回の画面です。最新のデータを取りに行っています。' : 'サーバーを起こしています。1分ほどかかることがあります。'; render(); } }, 5000); sync().then(() => { syncReport(); syncScore(); }); setInterval(() => document.hidden || sync(), 60000); setInterval(() => { if (!document.hidden) { syncScore(); syncReport(); } }, 600000); document.addEventListener('visibilitychange', () => document.hidden || sync());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* なくても動く */ });
