import { VENUES } from './nar.mjs';
import { raceView, postMs } from './view.mjs';
import { marketFrames } from './frame.mjs';
import { compare, PLACE_GAP, EXTREME, MIN_FIELD } from './rules.mjs';
import { TESTS, verdict } from './verify.mjs';

const $ = s => document.querySelector(s), main = $('#main'), sheet = $('#sheet'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('frame:' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('frame:' + k, JSON.stringify(v)); } catch { /* 保存できなくても画面は使える */ } };
let db = {}, dates = [], date = null, info = {}, report = null, err = '', mine = new Set(load('mine', [])), open = load('others', true), allRows = false;
const flow = {};
const pct = (v, d = 0) => (100 * v).toFixed(d) + '%', od = v => v == null ? '―' : v.toFixed(1), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v), clock = t => new Date(t).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
const jday = d => { const [, m, x] = d.split('-').map(Number); return `${m}/${x}（${'日月火水木金土'[new Date(d + 'T00:00:00Z').getUTCDay()]}）`; };
const f = (h, c = '') => `<span class="f k${h.waku} ${c}">${h.no}</span>`, fw = (w, c = 'o') => `<span class="f k${w} ${c}">${w}</span>`;
const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z', star = n => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${STAR}"/></svg>`;
const ico = (d, n = 18, w = 2) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const RELOAD = `<button class="ic" data-act="reload" aria-label="更新する">${ico('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7')}</button>`;
const starBtn = (id, n = 22) => `<button class="st ${mine.has(id) ? 'on' : ''}" data-star="${id}" aria-pressed="${mine.has(id)}" aria-label="${mine.has(id) ? 'マイレースから外す' : 'マイレースに入れる'}">${star(n)}</button>`;
const STATE = { done: '判定盤面 取得済', live: '現在盤面の読み', wait: '盤面待ち' };
const link = id => '#/race/' + encodeURIComponent(id);
const left = v => v.result ? '確定' : v.left == null ? '' : v.left > 0 ? v.left >= 100 ? `あと${Math.floor(v.left / 60)}時間${v.left % 60}分` : `あと${v.left}分` : '発走済';

function head(tab) {
  return `<div class="hd"><button class="rb" data-act="days" aria-label="開催日を選ぶ">${ico('M4 7h16M4 12h16M4 17h16', 20, 1.8)}</button><div class="fs">FS</div><button class="rb" data-act="more" aria-label="その他"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button></div>
  <div class="orn" aria-hidden="true"><i></i><b></b><i></i></div><div class="ttl"><h1>FRAME SCOPE</h1><span>地方</span></div><p class="sb">枠連と単勝の人気の乖離を読む</p>
  <nav class="tabs"><a href="#/" class="${tab ? '' : 'on'}">レース分析</a><a href="#/pattern" class="${tab ? 'on' : ''}">パターン学習</a></nav>`;
}
function home() {
  const vs = Object.values(db).filter(r => r.date === date).map(r => raceView(r)).sort((a, b) => (a.post || '99') < (b.post || '99') ? -1 : a.post === b.post ? VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue) : 1), my = vs.filter(v => mine.has(v.id)), ot = vs.filter(v => !mine.has(v.id));
  const st = v => v.target || !v.runners ? v.state : 'off', label = v => v.result ? '結果あり' : st(v) === 'off' ? `対象外（${v.runners}頭）` : STATE[v.state];
  return head(0) + `<div class="dr"><div><b>${date ? jday(date) : '開催待ち'}</b><small>南関・${MIN_FIELD}頭以上</small></div><div><small>${info.odds_ok ? '更新 ' + clock(Date.parse(info.odds_ok)) : ''}</small>${RELOAD}</div></div>
  ${!vs.length ? `<p class="empty">${info.now ? '南関のレースがまだ入っていません。<br>開催日の朝8時から自動で入ります。' : '読み込み中…'}</p>` : `<div class="mh"><span style="color:var(--gold)"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STAR}"/></svg></span><h2>マイレース</h2><small>${my.length}レース</small></div>
  ${my.length ? my.map(v => `<div class="mr ${st(v) === 'done' ? 'done' : ''}"><a href="${link(v.id)}"><div class="tm"><b>${v.post || '--:--'}</b><small>${left(v)}</small></div><div class="bd"><b>${v.venue} ${v.no}R<small>${v.runners ? v.runners + '頭' : ''}</small></b><div class="chs"><span class="ch ${st(v)}">${label(v)}</span>${v.judge ? `<span class="ch ty">${v.judge.main.type}</span><span class="ch ty">${v.judge.main.waku}枠 乖離${sgn(v.judge.main.gap)}</span>` : ''}</div></div></a>${starBtn(v.id)}</div>`).join('') : '<div class="dash">下の一覧で☆を付けたレースが<br>ここに発走順で並びます</div>'}
  <button class="ot" data-act="others" aria-expanded="${open}"><span><b>その他のレース</b><small>${ot.length}レース</small></span><span>${open ? 'たたむ' : '開く'}</span></button>
  ${open ? ot.map(v => `<div class="or"><a href="${link(v.id)}"><span class="num">${v.post || '--:--'}</span><span class="vn">${v.venue} ${v.no}R</span><small class="${st(v)}">${label(v)}</small></a>${starBtn(v.id, 20)}</div>`).join('') : ''}`}
  <details class="rl"><summary>判定ルールと仕様</summary><p><b>判定盤面</b>発走15〜3分前のうち、発走5分前に最も近いオッズ。取れる前は最新のオッズで「現在盤面の読み」と出します。</p><p><b>候補枠</b>枠連合計の2位と3位。乖離（単勝合計の順位−枠連の順位）が大きいほうを先に出します。</p><p><b>型</b>候補枠の人気上位2頭で分けます。片極端型（片方の単勝${EXTREME}倍以上）／並び型（人気差1以内）／中間型（人気差2）／離れ型（人気差3以上）。1頭だけの枠は1頭枠。</p><p><b>馬番比較</b>複勝ズレは複勝シェア−単勝シェア、異常レシオは複勝シェア÷単勝シェア。異常レシオの式と荒れの星の区切りは仮です。</p><p><b>断層</b>すぐ上の馬の単勝の1.5倍以上に緑の線、2倍以上に黄色の太い線。</p><p><b>対象</b>南関（浦和・船橋・大井・川崎）の${MIN_FIELD}頭以上。</p></details>`;
}

const sec = (h, small, body) => `<section><div class="h"><h2>${h}</h2>${small ? `<small>${small}</small>` : ''}</div>${body}</section>`, wait = (h, why = '材料がまだ揃っていません') => `<section class="wt"><h2>${h}</h2><span>${why}</span></section>`;
function shapeCard(v) {
  const s = v.shape;
  return `<section class="bx" style="margin-top:18px"><div class="sh"><span><small>レースの荒れ</small><b>${s.label}</b></span><span class="ss" role="img" aria-label="荒れ度 5段階中${s.stars}">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= s.stars ? 'on' : ''}"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></span>`).join('')}</span></div>
  <div class="sbar">${s.share.slice(0, 3).map(x => `<i style="width:${pct(x, 1)}"></i>`).join('')}</div><div class="s4">${['1番人気', '2番人気', '3番人気', '4番人気以下'].map((l, i) => `<span>${l}<b class="num">${pct(s.share[i], 1)}</b></span>`).join('')}</div></section>`;
}
function oddsCard(v) {
  const cd = v.judge?.main.waku;
  return sec('オッズ（単勝・複勝）', v.final ? '確定オッズ' : v.lastAt ? clock(v.lastAt) + ' のオッズ' : '', `<div class="tb"><div class="or1 hh"><span>人気</span><span>馬番</span><span class="nm">馬名</span><span class="r">単勝</span><span class="r">複勝</span></div>${v.odds.horses.map((h, i) => {
    const l = v.odds.lines.find(x => x.after === i + 1);
    return `<div class="or1 ${h.waku === cd ? 'cd' : ''}"><span class="num pp">${h.rank}</span><span>${f(h)}</span><span class="nm">${esc(h.name)}</span><span class="num r wn ${h.win < 10 ? 'hot' : ''}">${od(h.win)}</span><span class="num r pl ${h.pmax && h.pmax < 10 ? 'hot' : ''}">${h.pmin ? `${od(h.pmin)}-${od(h.pmax)}` : '―'}</span></div>${l ? `<div class="gp ${l.level === 'red' ? 'big' : ''}"><span class="num">断層 ×${l.ratio.toFixed(1)}</span><i></i></div>` : ''}`; }).join('')}</div>`);
}
function wakuCard(v) {
  const j = v.judge; if (!j) return wait('枠連順位（上位3組）', !v.target ? `${MIN_FIELD}頭未満は対象外` : v.board ? '枠連のオッズが取得途中です' : '枠連のオッズがありません');
  const p = j.pairs.slice(0, 3), fr = [...new Set(p.flatMap(x => [x.a, x.b]))].sort();
  return sec('枠連順位（上位3組）', `登場する枠 <b class="num" style="color:var(--ink)">${fr.join('・')}</b>`, `<div class="w3">${p.map(x => `<div class="${x.a === j.main.waku || x.b === j.main.waku ? 'cd' : ''}"><small>${x.rank}位</small><p>${fw(x.a)}−${fw(x.b)}</p><b class="num">${od(x.odds)}<small>倍</small></b></div>`).join('')}</div>`);
}
const PV = { buy: '買える水準', plus: '目安より来ている', minus: '目安より来ていない', none: '確かでない', short: '頭数が足りない' };
function record(type) {
  const t = report?.patterns?.types?.find(x => x.label === type);
  if (!t || !t.all.n) return `<div class="rec"><small>${type}の過去成績</small><p>まだ集計できていません。検証中です。</p></div>`;
  return `<div class="rec"><small>${type}の過去成績（${t.all.n}レース・確定オッズで判定・優勢の馬の成績）</small><div class="v"><span>3着内率<b class="num">${t.all.hit}%</b></span><span>複勝回収率<b class="num">${t.all.back}%</b></span></div><p>${t.verdict === 'buy' ? '前半・後半とも回収が100%を超えています。' : `同じ単勝オッズの目安は${t.all.base}%。${t.verdict === 'plus' ? '目安より来ていますが、回収は100%を超えていません。' : t.verdict === 'minus' ? '目安より来ていません。' : '目安との差は確かではありません。'}買いの印は出しません。`}</p></div>`;
}
function verdictCard(v) {
  const j = v.judge; if (!j) return '';
  const m = j.main, s = j.sub;
  return `<section class="vd"><small>結論</small><div class="vm">${fw(m.waku, 'x')}<div><b>候補枠 ${m.waku}枠</b><span class="num gpv ${m.gap > 0 ? 'up' : ''}">乖離 ${sgn(m.gap)}</span><p>枠連 ${m.rank}位 ／ 単勝合計 ${m.winRank}位</p></div></div>
  <div class="chs">${m.gap > 0 ? '<span class="ch done">乖離形</span>' : ''}<span class="ch ty">${m.type}</span><span class="ch">${m.best ? `上位10組に${m.times}回・最良${m.best}位` : '上位10組になし'}</span></div>
  <div class="pk"><span class="lb">優勢</span>${f(m.pick, 'm')}<div><b>${esc(m.pick.name)}</b><small>${m.pick.rank}番人気　単勝${od(m.pick.win)}倍・複勝${od(m.pick.pmin)}-${od(m.pick.pmax)}倍</small></div></div>
  ${s ? `<p class="s2">もう1つの候補枠　${s.waku}枠（枠連${s.rank}位・乖離${sgn(s.gap)}・${s.type}）</p>` : ''}${record(m.type)}</section>`;
}
const val = { 単勝人気: h => h.rank + '番', 複勝ズレ: h => h.placeGap == null ? '―' : sgn(+h.placeGap.toFixed(1)), 複勝シェア: h => h.placeShare == null ? '―' : pct(h.placeShare, 1), 異常レシオ: h => h.ratio == null ? '―' : '×' + h.ratio.toFixed(1), 単勝の流れ: h => h.flow == null ? '―' : h.flow < -.03 ? '↓ 買われる' : h.flow > .03 ? '↑ 売られる' : '横ばい' };
function compareCard(v) {
  const j = v.judge; if (!j) return '';
  const m = j.main, h = m.two[0];
  if (m.two.length === 2) {
    const [a, b] = m.two, c = m.cmp || compare(a, b), best = c.best, hc = x => `<div class="hc ${x === best ? 'on' : ''}">${f(x, 'm')}<b>${esc(x.name)}</b><small>${x === best ? '優勢' : '劣勢'}</small></div>`, top = Math.max(c.left, c.right);
    return sec('枠の馬番比較', `${m.waku}枠・${m.horses.length}頭${m.horses.length > 2 ? '（人気上位2頭）' : ''}`, `<div class="bx"><div class="two">${hc(a)}${hc(b)}</div><div class="cms">${c.rows.map(r => `<div class="cm num"><span class="${r.win > 0 ? 'g' : ''}">${val[r.label](a)}</span><small>${r.label}</small><span class="${r.win < 0 ? 'g' : ''}">${val[r.label](b)}</span></div>`).join('')}</div><div class="sum">${best.no}番が優勢<span class="num">${c.left === c.right ? '同数のため人気上位' : `${c.known}項目中${top}項目で上回る`}</span></div></div>`);
  }
  const ok = h.placeGap != null && h.placeGap >= PLACE_GAP;
  return sec('枠の馬番比較', `${m.waku}枠・1頭`, `<div class="bx"><div class="sr" style="display:flex;align-items:center;gap:10px">${f(h, 'm')}<b>${esc(h.name)}</b></div><div class="cms"><div class="sg ${ok ? 'g' : ''}"><span>複勝ズレ（基準 +${PLACE_GAP.toFixed(1)}）</span><b class="num">${val.複勝ズレ(h)}</b><b>${h.placeGap == null ? '' : ok ? '○' : '×'}</b></div><div class="sg"><span>異常レシオ（基準は未設定）</span><b class="num">${val.異常レシオ(h)}</b><b></b></div><div class="sg"><span>単勝の流れ</span><b class="num">${val.単勝の流れ(h)}</b><b></b></div></div><div class="sum ${ok ? '' : 'no'}">くる判定：${h.placeGap == null ? '複勝オッズ待ち' : ok ? '複勝ズレは基準を超えています' : '基準に届かず'}</div></div>`);
}
function flowCard(v) {
  const x = flow[v.id], real = v.corner ? `<p class="note">実際の4コーナー　${esc(v.corner)}</p>` : '';
  if (x === undefined) return wait('展開予測（4コーナー）', '読み込み中') + real;
  if (!x?.horses?.length || !(x.flow_confidence >= 50)) return wait('展開予測（4コーナー）') + real;
  const n = x.horses.length, hs = [...x.horses].sort((a, b) => a.path[2] - b.path[2]), lo = hs[0].path[2], hi = Math.max(lo + 1, hs.at(-1).path[2]), lanes = [], cd = v.judge?.main.waku, by = new Map(v.odds.horses.map(h => [h.no, h]));
  const at = hs.filter(h => by.has(h.horse)).map(h => { const X = 9 + 82 * (h.path[2] - lo) / (hi - lo); let l = lanes.findIndex(e => X - e >= 15); if (l < 0) l = lanes.length; lanes[l] = X; return { h: by.get(h.horse), X, l }; });
  return sec('展開予測（4コーナー）', `ペース <b style="font-size:14px;color:${x.pace === 'HIGH' ? 'var(--red)' : 'var(--ink)'}">${{ HIGH: 'H', BALANCED: 'M', SLOW: 'S' }[x.pace] || '―'}</b>`, `<div class="tk" style="height:${46 + lanes.length * 48}px"><small>← 進行方向　内ラチ</small>${at.map(a => `<div class="${a.h.waku === cd ? 'cd' : ''}" style="left:${a.X.toFixed(1)}%;top:${34 + a.l * 48}px">${f(a.h, 'o')}${esc([...a.h.name].slice(0, 4).join(''))}</div>`).join('')}</div>${real}<p class="note">近走のコーナー位置からの予測です。上下の並びは重なりを避けたもので、内外は表しません。</p>`);
}
function chart(series, t, fmt) {
  const pts = series.flatMap(s => s.p), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), X = x => 40 + 290 * (x - x0) / (x1 - x0 || 1), Y = y => 12 + 96 * (1 - (y - y0) / (y1 - y0 || 1));
  return `<svg viewBox="0 0 340 134" role="img" aria-label="推移">${[y1, y0].map(y => `<path d="M40 ${Y(y)}H330" stroke="#2A2418"/><text x="34" y="${Y(y) + 4}" text-anchor="end">${fmt(y)}</text>`).join('')}${series.map(s => `<path d="M${s.p.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="2.4" ${s.d ? 'stroke-dasharray="5 4"' : ''}/>${s.p.map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3" fill="${s.c}"/>`).join('')}`).join('')}${[x0, x1].map((x, i) => `<text x="${X(x)}" y="128" text-anchor="${i ? 'end' : 'start'}">${x >= t ? '締切後' : `${Math.round((t - x) / 6e4)}分前`}</text>`).join('')}</svg><div class="lg">${series.map(s => `<span><i style="color:${s.c};border-top-style:${s.d ? 'dashed' : 'solid'}"></i>${s.l}</span>`).join('')}</div>`;
}
function charts(v, r) {
  const j = v.judge, t = postMs(r), s = v.snaps?.filter(x => x.at) || [], C = ['#D8BE8A', '#6FD3E8', '#5FC77A'];
  if (!j || !t || s.length < 2) return wait('推移グラフ', s.length ? '記録がまだ1回分です' : '材料がまだ揃っていません');
  const hs = j.main.two, line = (get, l, c, d) => ({ l, c, d, p: s.map(x => [x.at, get(x)]).filter(p => p[1] != null && Number.isFinite(p[1])) });
  const a = hs.flatMap((h, i) => [line(x => x.odds.win[h.no], `${h.no}番 単勝`, C[i]), line(x => x.odds.place[h.no]?.[0], `${h.no}番 複勝（下限）`, C[i], true)]).filter(x => x.p.length > 1), b = [line(x => marketFrames(x.odds.waku)?.frames[j.main.waku], `${j.main.waku}枠の枠連シェア`, C[0])].filter(x => x.p.length > 1);
  return `<section><div class="h"><h2>推移グラフ</h2></div>${a.length ? `<div class="gr"><p>候補枠の馬の単勝・複勝オッズ</p>${chart(a, t, y => y.toFixed(1))}</div>` : ''}${b.length ? `<div class="gr"><p>候補枠の枠連シェア</p>${chart(b, t, y => pct(y, 1))}</div>` : ''}</section>`;
}
const KIND = ['単勝', '複勝', '枠連', '馬連', 'ワイド', '枠単', '馬単', '3連複', '3連単'];
function resultCard(v) {
  const x = v.result; if (!x) return '';
  const by = new Map(v.odds?.horses.map(h => [h.no, h]) || []), rows = allRows ? x.rows : x.rows.slice(0, 3);
  return `<section><div class="h"><h2>結果・払戻</h2></div><div class="tb"><div class="fr hh"><span>着順</span><span>枠</span><span>馬番</span><span class="hn">馬名</span><span>タイム</span><span>オッズ</span></div>${rows.map(e => { const o = by.get(e.no); return `<div class="fr"><span class="ps">${e.place}<small>着</small></span><span class="q k${e.waku}">${e.waku}</span><span class="q k${e.waku}">${e.no}</span><span class="hn"><b>${esc(e.name)}</b><span><i style="font-style:normal">${esc(e.sex || '')}${e.age || ''}</i><i style="font-style:normal">${esc(e.jockey)} ${esc(e.kg || '')}</i></span><span><i style="font-style:normal" class="num">${e.bw ? `${e.bw}${e.bwd ? `(${esc(e.bwd)})` : ''}` : ''}</i><i style="font-style:normal">${esc(e.trainer || '')}</i></span></span><span class="tt num"><b>${esc(e.time || '―')}</b>${esc(e.margin || '')}<span>${e.last3f ? `(${e.last3f.toFixed(1)})` : ''}</span></span><span class="tt num"><b class="${o && o.win < 10 ? 'hot' : ''}">${o ? od(o.win) + '倍' : '―'}</b>${o ? o.rank + '人気' : ''}</span></div>`; }).join('')}</div>${x.rows.length > 3 ? `<button class="btn" data-act="rows">${allRows ? '3着までにする' : '全着順を見る'}</button>` : ''}
  ${x.pays ? `<div class="tb" style="margin-top:14px">${KIND.map((k, i) => x.pays[k]?.length ? `<div class="py p${i}"><b>${k}</b><div>${x.pays[k].map(([c, y, p]) => `<p><b class="num">${esc(c)}</b><b class="num">${y.toLocaleString()}円</b><span>${p ? p + '人気' : ''}</span></p>`).join('')}</div></div>` : '').join('')}</div>` : ''}</section>`;
}
function race(id) {
  const r = db[id]; if (!r) return `<div class="tp"><a href="#/">${ico('M15 6l-6 6 6 6', 18, 2.2)}レース一覧</a></div><p class="empty">${info.now ? 'このレースのデータがありません。' : '読み込み中…'}</p>`;
  const v = raceView(r), on = v.state !== 'wait';
  return `<div class="tp"><a href="#/">${ico('M15 6l-6 6 6 6', 18, 2.2)}レース一覧</a><div>${RELOAD}${starBtn(id)}</div></div>
  <div class="rh"><h1>${v.venue} ${v.no}R</h1><b>${esc(v.name)}</b><p><span>発走 <span class="num">${v.post || '--:--'}</span>・${v.dist ? `ダ${v.dist}m・` : ''}${v.runners}頭${v.going ? `・${esc(v.going)}` : ''}</span>${on ? `<span class="pill">${v.state === 'done' ? '判定盤面' : '現在盤面'} ${v.at ? clock(v.at) : '確定'}</span>` : ''}</p></div>
  ${!on ? `<p class="empty">盤面待ちです。オッズは発走15分前から取り始めます。</p>${flowCard({ ...v, odds: { horses: Object.values(r.entries || {}) } })}` : shapeCard(v) + oddsCard(v) + wakuCard(v) + verdictCard(v) + compareCard(v) + flowCard(v) + charts(v, r) + wait('指数ランキング')}${resultCard(v)}<a class="btn" style="margin-top:24px" href="#/">レース一覧に戻る</a>`;
}

const ci = x => x.n ? `前半${x.n}レース ${x.hit}%（目安${x.base}%）・回収${x.back}%` : '前半0レース';
function pattern() {
  const p = report?.patterns, ok = p?.types, row = t => `<div class="pt"><div><b>${t.label}</b><span class="vt ${t.verdict}">${t.all.n ? PV[t.verdict] : 'まだ0レース'}</span></div>${t.all.n ? `<dl><div><dt>レース</dt><dd>${t.all.n}</dd></div><div><dt>3着内率</dt><dd>${t.all.hit}%</dd></div><div><dt>複勝回収率</dt><dd>${t.all.back}%</dd></div></dl><p>${ci(t.a)}<br>${ci(t.b).replace('前半', '後半')}</p>` : ''}</div>`;
  return head(1) + `<div class="dr"><div><b>型ごとの成績</b><small>${ok ? `${p.n}レース` : '集計中'}</small></div></div>${!ok ? '<div class="dash">南関の過去レースを集計しています。<br>終わるとここに型ごとの成績が出ます。</div>' : `<p class="note">${p.from} 〜 ${p.to}、南関・${MIN_FIELD}頭以上。候補枠の優勢の馬を1頭買った成績です。過去分は確定オッズでの判定なので、買える時点より甘く出ることがあります。前半は9月まで、後半は10月からです。</p>${p.types.map(row).join('')}
  <section><div class="h"><h2>乖離の向き</h2></div>${p.gaps.map(row).join('')}</section><section><div class="h"><h2>荒れの星</h2><small>4番人気以下が2頭以上来た割合</small></div><div class="bx"><table class="stt"><tr><th></th><th>前半</th><th>後半</th></tr>${p.stars.map((s, i) => `<tr><td>${'★'.repeat(i + 1)} ${s.label}</td><td>${s.a.n ? `${s.a.upset}%（${s.a.n}）` : '―'}</td><td>${s.b.n ? `${s.b.upset}%（${s.b.n}）` : '―'}</td></tr>`).join('')}</table></div></section>`}
  ${report?.a ? `<details class="rl"><summary>枠のズレと断層の検証</summary>${TESTS.map(([k, l]) => `<p><b>${{ plus: '効いた', minus: '逆に出た', none: '確かでない', short: '頭数不足' }[verdict(report.a, report.b, k)]}</b>${l}</p>`).join('')}</details>` : ''}<p class="note">買える時点（発走3分前まで）の記録と結果がそろったレース：${info.recorded ?? 0}</p>`;
}
function panel(kind) {
  if (!kind) { sheet.hidden = true; sheet.innerHTML = ''; return; }
  sheet.innerHTML = `<button class="shade" data-act="close" aria-label="閉じる"></button><div class="pn" role="dialog" aria-label="${kind === 'days' ? '開催日' : 'その他'}">${kind === 'days' ? `<h2>開催日を選ぶ</h2>${dates.map(d => `<button class="it ${d === date ? 'on' : ''}" data-date="${d}">${jday(d)}${d === date ? '<small>表示中</small>' : ''}</button>`).join('') || '<p class="note">まだ記録がありません。</p>'}` : `<h2>その他</h2><p class="note">オッズは公式の配布ファイルから、2分に1回までの決まりの中で自動で取ります。<br>最後に取れた時刻：オッズ ${info.odds_ok ? clock(Date.parse(info.odds_ok)) : 'まだ'}・出馬表と結果 ${info.race_ok ? clock(Date.parse(info.race_ok)) : 'まだ'}</p><a class="it" href="/potun">前の地方版（全場）を開く</a>`}<button class="btn" data-act="close">閉じる</button></div>`; sheet.hidden = false;
}
let shown = '';
function render() {
  const h = decodeURIComponent(location.hash.slice(1) || '/'), body = h.startsWith('/race/') ? race(h.slice(6)) : h.startsWith('/pattern') ? pattern() : home(), out = (err ? `<p class="err" role="alert">${esc(err)}</p>` : '') + body;
  if (out !== shown) main.innerHTML = shown = out;
}
async function getFlow(id) { if (!id || flow[id]) return; try { const j = await (await fetch('/api/frame/flow?id=' + encodeURIComponent(id))).json(); flow[id] = j.ok ? j.flow : null; } catch { flow[id] = null; } render(); }
const raceId = () => { const h = decodeURIComponent(location.hash); return h.startsWith('#/race/') ? h.slice(7) : null; };
async function sync() {
  const id = raceId(), m = /^(\d{4})(\d\d)(\d\d)-/.exec(id || ''), want = m ? `${m[1]}-${m[2]}-${m[3]}` : date;
  try {
    const r = await fetch('/api/frame/day' + (want ? '?date=' + want : ''), { cache: 'no-store' }), j = await r.json(); if (!r.ok || !j.ok) throw Error(j.error);
    for (const x of Object.values(j.races)) for (const s of x.snaps) s.at = s.at ? Date.parse(s.at) : null;
    db = { ...db, ...j.races }; dates = j.dates; if (!date) { const t = new Date(Date.parse(j.now) + 9 * 36e5).toISOString().slice(0, 10); date = dates.includes(t) ? t : j.date; } info = j; err = j.error ? `公式のデータを取れませんでした。${j.error}` : '';
  } catch { err = '最新のデータを取れませんでした。少し待って、更新を押してください。'; }
  render(); getFlow(raceId());
}
async function syncReport() { try { const j = await (await fetch('/api/frame/report')).json(); if (j.report) { report = j.report; render(); } } catch { /* 成績がなくても画面は使える */ } }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.act;
  if (b.dataset.star) { const id = b.dataset.star; mine.has(id) ? mine.delete(id) : mine.add(id); save('mine', [...mine]); render(); }
  else if (b.dataset.date) { date = b.dataset.date; panel(); location.hash = '#/'; render(); sync(); }
  else if (a === 'others') { open = !open; save('others', open); render(); } else if (a === 'rows') { allRows = !allRows; render(); } else if (a === 'reload') sync(); else if (a === 'close') panel(); else if (a === 'days' || a === 'more') panel(a);
});
addEventListener('hashchange', () => { err = ''; allRows = false; panel(); render(); scrollTo(0, 0); sync(); });
render(); sync(); syncReport(); setInterval(() => document.hidden || sync(), 60000); document.addEventListener('visibilitychange', () => document.hidden || sync());
