import { VENUES } from './nar.mjs';
import { raceView, postMs } from './view.mjs';
import { marketFrames } from './frame.mjs';
import { compare, PLACE_GAP, EXTREME, MIN_FIELD } from './rules.mjs';
import { TESTS, verdict } from './verify.mjs';
import { NEW_TESTS } from './evolve.mjs';
import { MODEL } from './model.mjs';
import { index, fourth, PARTS, showTime } from './form.mjs';
import { boot, mean } from './stats.mjs';

const $ = s => document.querySelector(s), main = $('#main'), sheet = $('#sheet'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('frame:' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('frame:' + k, JSON.stringify(v)); } catch { /* 保存できなくても画面は使える */ } };
let db = {}, dates = [], date = null, info = {}, report = null, err = '', mine = new Set(load('mine', [])), open = load('others', true), only = load('only', false), allRows = false, allIndex = false, score = null;
const form = {}, model = () => ({ ...MODEL, ...(report?.model || {}) }), LEVEL = { see: '注目', normal: 'ふつう', skip: '見送り' };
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
const hitOf = v => { const e = v.result?.rows.find(x => x.no === v.call?.pick), yen = v.result?.pay?.[v.call?.pick]; return yen ? { place: e?.place ?? '―', yen } : null; };
function home() {
  const vs = Object.values(db).filter(r => r.date === date).map(r => raceView(r, Date.now(), model())).sort((a, b) => (a.post || '99') < (b.post || '99') ? -1 : a.post === b.post ? VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue) : 1), my = vs.filter(v => mine.has(v.id)), ot = vs.filter(v => !mine.has(v.id) && (!only || v.level === 'see')), cnt = k => vs.filter(v => v.level === k).length;
  const st = v => v.target || !v.runners ? v.state : 'off', label = v => v.result ? '結果あり' : st(v) === 'off' ? `対象外（${v.runners}頭）` : v.call ? '結論 固定済' : STATE[v.state], lv = v => LEVEL[v.level] ? `<span class="lv ${v.level}">${LEVEL[v.level]}</span>` : '', pick = v => v.call ? v.call.pick : v.judge?.main.pick.no;
  return head(0) + `<div class="dr"><div><b>${date ? jday(date) : '開催待ち'}</b><small>南関・${MIN_FIELD}頭以上</small></div><div><small>${info.odds_ok ? '更新 ' + clock(Date.parse(info.odds_ok)) : ''}</small>${RELOAD}</div></div>
  ${!vs.length ? `<p class="empty">${info.now ? '南関のレースがまだ入っていません。<br>開催日の朝8時から自動で入ります。' : '読み込み中…'}</p>` : `${vs.some(v => LEVEL[v.level]) ? `<div class="pick3"><span>${['see', 'normal', 'skip'].map(k => `<span class="lv ${k}">${LEVEL[k]}</span><b class="num">${cnt(k)}</b>`).join('')}</span><button data-act="only" class="${only ? 'on' : ''}" aria-pressed="${only}">注目だけ</button></div>` : ''}<div class="mh"><span style="color:var(--gold)"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STAR}"/></svg></span><h2>マイレース</h2><small>${my.length}レース</small></div>
  ${my.length ? my.map(v => `<div class="mr ${st(v) === 'done' ? 'done' : ''}"><a href="${link(v.id)}"><div class="tm"><b>${v.post || '--:--'}</b><small>${left(v)}</small></div><div class="bd"><b>${v.venue} ${v.no}R<small>${v.runners ? v.runners + '頭' : ''}</small></b><div class="chs">${lv(v)}<span class="ch ${st(v)}">${label(v)}</span>${v.judge ? `<span class="ch ty">${v.judge.main.type}</span><span class="ch ty">${v.judge.main.waku}枠 乖離${sgn(v.judge.main.gap)}</span>` : ''}${v.risk?.length ? `<span class="ch wn2">${v.risk.map(h => h.no + '番').join('・')}注意</span>` : ''}</div>${v.call && v.result ? `<p class="rs ${hitOf(v) ? 'hit' : ''}">${hitOf(v) ? `${v.call.pick}番が${hitOf(v).place}着・複勝${hitOf(v).yen}円` : `${v.call.pick}番は3着外`}</p>` : ''}</div></a>${starBtn(v.id)}</div>`).join('') : '<div class="dash">下の一覧で☆を付けたレースが<br>ここに発走順で並びます</div>'}
  <button class="ot" data-act="others" aria-expanded="${open}"><span><b>その他のレース</b><small>${ot.length}レース</small></span><span>${open ? 'たたむ' : '開く'}</span></button>
  ${open && only && !ot.length ? '<p class="note">いま「注目」のレースはありません。盤面は発走15分前から順に決まります。</p>' : ''}${open ? ot.map(v => `<div class="or"><a href="${link(v.id)}"><span class="num">${v.post || '--:--'}</span><span class="vn">${v.venue} ${v.no}R</span>${lv(v)}<small class="${st(v)}">${label(v)}</small></a>${starBtn(v.id, 20)}</div>`).join('') : ''}`}
  <details class="rl"><summary>判定ルールと仕様</summary><p><b>判定盤面</b>発走15〜3分前のうち、発走5分前に最も近いオッズ。取れる前は最新のオッズで「現在盤面の読み」と出します。</p><p><b>候補枠</b>枠連合計の2位と3位。乖離（単勝合計の順位−枠連の順位）が大きいほうを先に出します。</p><p><b>型</b>候補枠の人気上位2頭で分けます。片極端型（片方の単勝${EXTREME}倍以上）／並び型（人気差1以内）／中間型（人気差2）／離れ型（人気差3以上）。1頭だけの枠は1頭枠。</p><p><b>注目・見送り</b>乖離が+1以上で、枠連の支持が単勝からの見込みより明らかに多ければ注目。乖離が0以下か、取消馬のいる枠なら見送り。当たりやすさの印ではありません。</p><p><b>人気馬に注意</b>1〜3番人気なのに、その枠の枠連が単勝からの見込みより明らかに売れていない馬。過去の検証で、同じ単勝の馬より来ていませんでした。</p><p><b>結論の固定</b>発走3分前に結論を保存し、あとから変えません。結果が出たら自動で採点して「パターン学習」に出します。</p><p><b>馬番比較</b>複勝ズレは複勝シェア−単勝シェア。異常レシオは複勝シェア÷単勝シェアを、同じ単勝の馬の平均で割った数（1.0がふつう）。馬連・ワイドは、その馬が入る組の売れ方を同じように見たもの。</p><p><b>荒れの星</b>4番人気以下が2頭以上、3着までに来る見込みを5段階にしたもの。</p><p><b>断層</b>すぐ上の馬の単勝の1.5倍以上に緑の線、2倍以上に黄色の太い線。</p><p><b>対象</b>南関（浦和・船橋・大井・川崎）の${MIN_FIELD}頭以上。</p></details>`;
}

const sec = (h, small, body) => `<section><div class="h"><h2>${h}</h2>${small ? `<small>${small}</small>` : ''}</div>${body}</section>`, wait = (h, why = '材料がまだ揃っていません') => `<section class="wt"><h2>${h}</h2><span>${why}</span></section>`;
function shapeCard(v) {
  const s = v.shape;
  return `<section class="bx" style="margin-top:18px"><div class="sh"><span><small>レースの荒れ</small><b>${s.label}</b></span><span class="ss" role="img" aria-label="荒れ度 5段階中${s.stars}">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= s.stars ? 'on' : ''}"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></span>`).join('')}</span></div>
  <div class="sbar">${s.share.slice(0, 3).map(x => `<i style="width:${pct(x, 1)}"></i>`).join('')}</div><p class="note" style="margin:0 0 8px">4番人気以下が2頭以上、3着までに来る見込み <b class="num" style="color:var(--ink)">${pct(s.upset)}</b></p><div class="s4">${['1番人気', '2番人気', '3番人気', '4番人気以下'].map((l, i) => `<span>${l}<b class="num">${pct(s.share[i], 1)}</b></span>`).join('')}</div></section>`;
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
  const t = report?.next?.types?.find(x => x.label === type), live = (score?.rows || []).filter(x => x.type === type);
  return `<div class="rec"><small>${type}の過去成績（優勢の馬・複勝）</small>${t?.all.n ? `<div class="v"><span>3着内率<b class="num">${t.all.hit}%</b></span><span>複勝回収率<b class="num">${t.all.back}%</b></span><span>${t.all.n}レース</span></div><p>${t.verdict === 'buy' ? '前半・後半とも回収が100%を超えています。' : `同じ単勝オッズの目安は${t.all.base}%。${t.verdict === 'plus' ? '目安より来ていますが、回収は100%を超えていません。' : t.verdict === 'minus' ? '目安より来ていません。' : '目安との差は確かではありません。'}`}過去分は確定オッズでの判定です。</p>` : '<p>まだ集計できていません。</p>'}${live.length ? `<p>発走前に固定した分：${live.length}レース中 ${live.filter(x => x.hit).length}回が3着内</p>` : ''}</div>`;
}
const pt = v => (v >= 0 ? '+' : '−') + Math.abs(100 * v).toFixed(1) + 'pt', times = v => '×' + v.toFixed(2), bai = v => v.toFixed(2) + '倍';
// 結論の根拠。◎＝はっきり、○＝あり、―＝ふつう・材料なし
function reasons(v) {
  const j = v.judge, m = j.main, a = m.pick, b = m.two.find(h => h !== a), hot = model().placeHot, L = v.lead, out = [];
  out.push([m.gap >= 2 ? '◎' : m.gap > 0 ? '○' : '―', '順位の差', `枠連${m.rank}位、単勝合計${m.winRank}位（乖離${sgn(m.gap)}）`]);
  if (m.ratio) out.push([m.z >= 2 ? '◎' : m.z >= 1 ? '○' : '―', '枠連の支持', `${pct(m.support, 1)}。単勝からの見込み${pct(m.expect, 1)}の${bai(m.ratio)}`]);
  const p = a.pull == null ? null : Math.exp(a.pull), q = b?.pull == null ? null : Math.exp(b.pull);
  out.push([p == null ? '―' : p >= 1.1 && (!q || p > q) ? '○' : '―', b ? '同じ枠の比べ' : '1頭枠の馬', p == null ? '馬連・ワイドのオッズ待ち' : b && q ? `馬連・ワイドの売れ方は${a.no}番${bai(p)}、${b.no}番${bai(q)}。${p > q * 1.03 ? `${a.no}番のほうが買われています` : q > p * 1.03 ? `${b.no}番のほうが買われています` : '差はありません'}` : `馬連・ワイドで、同じ単勝の馬の${bai(p)}売れています`]);
  if (a.ratio != null) out.push([hot && a.ratio >= hot ? '○' : '―', '複勝の売れ方', `${a.no}番は同じ単勝の馬の${bai(a.ratio)}${hot ? `（基準${bai(hot)}）` : '（基準は検証中）'}`]);
  if (v.spot) out.push(['―', '断層の位置', v.spot.text]);
  if (L?.x != null) out.push([L.sign === 'up' ? '○' : '―', '直前の動き', `枠連${pt(L.waku)}、単勝の見込み${pt(L.win)}。${L.sign === 'up' ? '枠連が先に売れています' : L.sign === 'down' ? '単勝のほうが売れています' : '同じ動きです'}`]);
  return `<dl class="rn">${out.map(([k, l, t]) => `<div class="${k === '―' ? '' : 'g'}"><i>${k}</i><dt>${l}</dt><dd>${t}</dd></div>`).join('')}</dl>`;
}
// 枠連で売れていない枠の1〜3番人気。過去の検証で、前半・後半とも同じ単勝の馬より来ていない
function riskCard(v) {
  if (!v.risk?.length) return ''; const a = report?.a?.weak, b = report?.b?.weak, ok = a?.n && b?.n && verdict(report.a, report.b, 'weak') === 'minus';
  return `<section class="bx rk"><div class="vt0"><small>人気馬に注意</small></div>${v.risk.map(h => `<div class="pk">${f(h, 'm')}<div><b>${esc(h.name)}</b><small>${h.rank}番人気　単勝${od(h.win)}倍</small></div></div><p class="note">${h.waku}枠の枠連の支持は、単勝からの見込みの${bai(h.fr)}しかありません。</p>`).join('')}${ok ? `<p class="note">過去の同じ形は、3着内率が${a.hit}%（同じ単勝の目安${a.base}%、${a.n}頭）と${b.hit}%（目安${b.base}%、${b.n}頭）でした。前半・後半とも目安より来ていません。</p>` : ''}</section>`;
}
// 馬連・ワイドで、同じ単勝の馬より多く買われている馬
function buyCard(v) {
  if (!v.buys?.length) return ''; const t = report?.next?.tests?.buy;
  return `<section class="bx"><div class="vt0"><small>馬連・ワイドで買われている馬</small></div>${v.buys.slice(0, 3).map(h => `<div class="pk">${f(h, 'm')}<div><b>${esc(h.name)}</b><small>${h.rank}番人気　単勝${od(h.win)}倍　同じ単勝の馬の<b class="num in">${bai(Math.exp(h.pull))}</b></small></div></div>`).join('')}${t?.a?.n && t.b?.n ? `<p class="note">過去の同じ形は、3着内率が${t.a.hit}%（同じ単勝の目安${t.a.base}%、${t.a.n}頭）と${t.b.hit}%（目安${t.b.base}%、${t.b.n}頭）、複勝回収率は${t.all.back}%でした。${t.verdict === 'plus' ? '前半・後半とも目安より来ていますが、買い続けて増える水準ではありません。' : t.verdict === 'buy' ? '前半・後半とも回収が100%を超えています。' : '目安との差は確かではありません。'}</p>` : ''}</section>`;
}
function verdictCard(v) {
  const j = v.judge; if (!j) return v.call ? `<section class="vd"><small>結論</small><p class="s2">発走前に固定した結論は${v.call.waku}枠・${v.call.pick}番です。</p></section>` : '';
  const m = j.main, s = j.sub, c = v.call, same = !c || (c.waku === m.waku && c.pick === m.pick.no), hit = c && v.result ? hitOf(v) : null;
  return `<section class="vd"><div class="vt0"><small>結論</small>${LEVEL[v.level] ? `<span class="lv ${v.level}">${LEVEL[v.level]}</span>` : ''}</div><div class="vm">${fw(m.waku, 'x')}<div><b>候補枠 ${m.waku}枠</b><span class="num gpv ${m.gap > 0 ? 'up' : ''}">乖離 ${sgn(m.gap)}</span><p>枠連 ${m.rank}位 ／ 単勝合計 ${m.winRank}位</p></div></div>
  <div class="chs">${m.gap > 0 ? '<span class="ch done">乖離形</span>' : ''}<span class="ch ty">${m.type}</span><span class="ch">${m.best ? `上位10組に${m.times}回・最良${m.best}位` : '上位10組になし'}</span></div>
  <div class="pk"><span class="lb">優勢</span>${f(m.pick, 'm')}<div><b>${esc(m.pick.name)}</b><small>${m.pick.rank}番人気　単勝${od(m.pick.win)}倍・複勝${od(m.pick.pmin)}-${od(m.pick.pmax)}倍</small></div></div>
  ${m.sub ? '<p class="s2">この枠に取消の馬がいます。枠連の票が同じ枠の馬に残るので、判定は見送りです。</p>' : ''}${reasons(v)}
  <p class="fx">${c ? `${clock(v.fixedAt)}に固定${same ? '。このあと変わりません' : `した結論は${c.waku}枠・${c.pick}番です。採点はこちらで行います`}${v.result ? `<b class="${hit ? 'hit' : ''}">${hit ? `${c.pick}番が${hit.place}着、複勝${hit.yen}円` : `${c.pick}番は3着外`}</b>` : ''}` : v.result ? '発走前に固定した結論はありません。上は残っているオッズでの計算です。' : '発走3分前に固定します。それまでは変わることがあります。'}</p>
  ${s ? `<p class="s2">もう1つの候補枠　${s.waku}枠（枠連${s.rank}位・乖離${sgn(s.gap)}・${s.type}）</p>` : ''}${record(m.type)}</section>`;
}
const val = { 単勝人気: h => h.rank + '番', 複勝ズレ: h => h.placeGap == null ? '―' : (h.placeGap < 0 ? '−' : '+') + Math.abs(h.placeGap).toFixed(1), 複勝シェア: h => h.placeShare == null ? '―' : pct(h.placeShare, 1), 異常レシオ: h => h.ratio == null ? '―' : times(h.ratio), '馬連・ワイド': h => h.pull == null ? '―' : times(Math.exp(h.pull)), 単勝の流れ: h => h.flow == null ? '―' : h.flow < -.03 ? '↓ 買われる' : h.flow > .03 ? '↑ 売られる' : '横ばい' };
function compareCard(v) {
  const j = v.judge; if (!j) return '';
  const m = j.main, h = m.two[0];
  if (m.two.length === 2) {
    const [a, b] = m.two, c = m.cmp || compare(a, b), best = c.best, hc = x => `<div class="hc ${x === best ? 'on' : ''}">${f(x, 'm')}<b>${esc(x.name)}</b><small>${x === best ? '優勢' : '劣勢'}</small></div>`, top = Math.max(c.left, c.right);
    return sec('枠の馬番比較', `${m.waku}枠・${m.horses.length}頭${m.horses.length > 2 ? '（人気上位2頭）' : ''}`, `<div class="bx"><div class="two">${hc(a)}${hc(b)}</div><div class="cms">${c.rows.map(r => `<div class="cm num"><span class="${r.win > 0 ? 'g' : ''}">${val[r.label](a)}</span><small>${r.label}</small><span class="${r.win < 0 ? 'g' : ''}">${val[r.label](b)}</span></div>`).join('')}</div><div class="sum">${best.no}番が優勢<span class="num">${c.left === c.right ? '同数のため人気上位' : `${c.known}項目中${top}項目で上回る`}</span></div></div>`);
  }
  const ok = h.placeGap != null && h.placeGap >= PLACE_GAP;
  return sec('枠の馬番比較', `${m.waku}枠・1頭`, `<div class="bx"><div class="sr" style="display:flex;align-items:center;gap:10px">${f(h, 'm')}<b>${esc(h.name)}</b></div><div class="cms"><div class="sg ${ok ? 'g' : ''}"><span>複勝ズレ（基準 +${PLACE_GAP.toFixed(1)}）</span><b class="num">${val.複勝ズレ(h)}</b><b>${h.placeGap == null ? '' : ok ? '○' : '×'}</b></div><div class="sg"><span>異常レシオ（${model().placeHot ? `基準 ${times(model().placeHot)}` : '基準は検証中'}）</span><b class="num">${val.異常レシオ(h)}</b><b></b></div><div class="sg"><span>馬連・ワイドの売れ方</span><b class="num">${val['馬連・ワイド'](h)}</b><b></b></div><div class="sg"><span>単勝の流れ</span><b class="num">${val.単勝の流れ(h)}</b><b></b></div></div><div class="sum ${ok ? '' : 'no'}">くる判定：${h.placeGap == null ? '複勝オッズ待ち' : ok ? '複勝ズレは基準を超えています' : '基準に届かず'}</div></div>`);
}
const past = v => form[v.id]?.runs, noForm = v => form[v.id] === undefined ? '読み込み中' : form[v.id] && form[v.id].months < 3 ? '近走を取り込み中です' : '近走の材料が足りません';
function flowCard(v, r) {
  const x = past(v) ? fourth(r, past(v)) : null, real = v.corner ? `<p class="note">実際の最後のコーナー　${esc(v.corner)}</p>` : '';
  if (!x) return wait('展開予測（4コーナー）', noForm(v)) + real;
  const lo = x.horses[0].at, hi = Math.max(lo + .1, x.horses.at(-1).at), lanes = [], cd = v.judge?.main.waku, by = new Map(Object.values(r.entries).map(h => [h.no, h])), chk = report?.next?.corner?.b;
  const at = x.horses.map(h => { const X = 9 + 82 * (h.at - lo) / (hi - lo); let l = lanes.findIndex(e => X - e >= 15); if (l < 0) l = lanes.length; lanes[l] = X; return { h: by.get(h.no), known: h.known, X, l }; });
  return sec('展開予測（4コーナー）', `ペース <b style="font-size:14px;color:${x.pace === 'H' ? 'var(--red)' : 'var(--ink)'}">${x.pace}</b>`, `<div class="tk" style="height:${46 + lanes.length * 48}px"><small>← 進行方向　先行しそうな馬 ${x.front}頭</small>${at.map(a => `<div class="${a.h.waku === cd ? 'cd' : ''} ${a.known ? '' : 'un'}" style="left:${a.X.toFixed(1)}%;top:${34 + a.l * 48}px">${f(a.h, 'o')}${esc([...a.h.name].slice(0, 4).join(''))}</div>`).join('')}</div>${real}<p class="note">南関での近5走のコーナー位置から並べた予測です。内外は表しません。${x.known < x.n ? `南関の近走がない${x.n - x.known}頭は、まん中に薄く置いています。` : ''}${chk?.n ? `過去${chk.n}レースで実際の並びとの一致度は${chk.rho.toFixed(2)}でした（1が完全一致、0が無関係）。` : ''}</p>`);
}
function indexCard(v, r) {
  const fm = report?.next?.form, x = past(v) && fm ? index(r, past(v), fm) : null; if (!x) return wait('指数ランキング', !fm && past(v) ? '重みを検証中です' : noForm(v));
  const rk = new Map((v.odds?.horses || []).map(h => [h.no, h.rank])), t = report.next.tests?.form, by = new Map(Object.values(r.entries).map(h => [h.no, h])), rows = allIndex ? x.rows : x.rows.slice(0, 5), hi = x.rows[0].point, lo = x.rows.at(-1).point;
  return sec('指数ランキング', '50がこのレースの平均', `<div class="tb">${rows.map(h => `<div class="ir ${h.waku === v.judge?.main.waku ? 'cd' : ''}"><span class="num pp">${h.rank}</span>${f(by.get(h.no))}<div><b>${esc(h.name)}</b><small>${rk.get(h.no) ? rk.get(h.no) + '番人気' : ''}${h.n ? '' : '　南関の近走なし'}${h.good.length ? '　良い点：' + h.good.join('・') : ''}</small><span class="bar"><i style="width:${Math.max(4, 100 * (h.point - lo) / (hi - lo || 1)).toFixed(0)}%"></i></span></div><b class="num">${h.point}</b></div>`).join('')}</div>${x.rows.length > 5 ? `<button class="btn" data-act="index">${allIndex ? '上位5頭にする' : '全頭を見る'}</button>` : ''}<p class="note">${PARTS.filter((_, k) => fm.w[k] > 0).join('・')}から計算し、オッズは使っていません。${t?.verdict === 'plus' ? '過去の検証では、単勝オッズに足すと当たり方が良くなりました。' : t ? '過去の検証では、単勝オッズに足しても良くなるとは確かめられていません。参考です。' : ''}</p>`);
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
  return `<section><div class="h"><h2>結果・払戻</h2></div><div class="tb"><div class="fr hh"><span>着順</span><span>枠</span><span>馬番</span><span class="hn">馬名</span><span>タイム</span><span>オッズ</span></div>${rows.map(e => { const o = by.get(e.no); return `<div class="fr"><span class="ps ${v.call?.pick === e.no ? 'my' : ''}">${e.place}<small>着</small></span><span class="q k${e.waku}">${e.waku}</span><span class="q k${e.waku}">${e.no}</span><span class="hn"><b>${esc(e.name)}</b><span><i style="font-style:normal">${esc(e.sex || '')}${e.age || ''}</i><i style="font-style:normal">${esc(e.jockey)} ${esc(e.kg || '')}</i></span><span><i style="font-style:normal" class="num">${e.bw ? `${e.bw}${e.bwd ? `(${esc(e.bwd)})` : ''}` : ''}</i><i style="font-style:normal">${esc(e.trainer || '')}</i></span></span><span class="tt num"><b>${esc(showTime(e.time))}</b>${esc(e.margin || '')}<span>${e.last3f ? `(${e.last3f.toFixed(1)})` : ''}</span></span><span class="tt num"><b class="${o && o.win < 10 ? 'hot' : ''}">${o ? od(o.win) + '倍' : '―'}</b>${o ? o.rank + '人気' : ''}</span></div>`; }).join('')}</div>${x.rows.length > 3 ? `<button class="btn" data-act="rows">${allRows ? '3着までにする' : '全着順を見る'}</button>` : ''}
  ${x.pays ? `<div class="tb" style="margin-top:14px">${KIND.map((k, i) => x.pays[k]?.length ? `<div class="py p${i}"><b>${k}</b><div>${x.pays[k].map(([c, y, p]) => `<p><b class="num">${esc(c)}</b><b class="num">${y.toLocaleString()}円</b><span>${p ? p + '人気' : ''}</span></p>`).join('')}</div></div>` : '').join('')}</div>` : ''}</section>`;
}
function race(id) {
  const r = db[id]; if (!r) return `<div class="tp"><a href="#/">${ico('M15 6l-6 6 6 6', 18, 2.2)}レース一覧</a></div><p class="empty">${info.now ? 'このレースのデータがありません。' : '読み込み中…'}</p>`;
  const v = raceView(r, Date.now(), model()), on = v.state !== 'wait';
  return `<div class="tp"><a href="#/">${ico('M15 6l-6 6 6 6', 18, 2.2)}レース一覧</a><div>${RELOAD}${starBtn(id)}</div></div>
  <div class="rh"><h1>${v.venue} ${v.no}R</h1><b>${esc(v.name)}</b><p><span>発走 <span class="num">${v.post || '--:--'}</span>・${v.dist ? `ダ${v.dist}m・` : ''}${v.runners}頭${v.going ? `・${esc(v.going)}` : ''}</span>${on ? `<span class="pill">${v.state === 'done' ? '判定盤面' : '現在盤面'} ${v.at ? clock(v.at) : '確定'}</span>` : ''}</p></div>
  ${!on ? `<p class="empty">盤面待ちです。オッズは発走15分前から取り始めます。</p>${flowCard(v, r)}${indexCard(v, r)}` : shapeCard(v) + oddsCard(v) + wakuCard(v) + verdictCard(v) + buyCard(v) + riskCard(v) + compareCard(v) + flowCard(v, r) + charts(v, r) + indexCard(v, r)}${resultCard(v)}<a class="btn" style="margin-top:24px" href="#/">レース一覧に戻る</a>`;
}

const half = (x, l) => x.n ? `${l} ${x.n}${x.races ? '頭' : ''}：${x.hit}%（目安${x.base}%）・回収${x.back}%` : `${l} なし`;
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / 2 / n, e = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [100 * (c - e) / d, 100 * (c + e) / d]; };
const own = rows => { const n = rows.length, k = rows.filter(r => r.hit).length; return { n, k, hit: 100 * k / n, back: mean(rows.map(r => r.yen)), c: [wilson(k, n), k >= 5 ? boot(rows, q => mean(q.map(r => r.yen))) : null] }; };
const live = [['全部', () => true], ['注目', r => r.level === 'see'], ['ふつう', r => r.level === 'normal'], ['見送り', r => r.level === 'skip'], ...['並び型', '中間型', '離れ型', '片極端型', '1頭枠'].map(t => [t, r => r.type === t]), ...VENUES.map(t => [t, r => r.venue === t]), ['乖離+2以上', r => r.gap >= 2], ['乖離+1', r => r.gap === 1]], marks = [['馬連・ワイドで買われた馬', r => r.buys || []], ['注意の人気馬', r => r.risk || []]];
function liveScore() {
  const rows = score?.rows || [], ln = ([l, q]) => { const o = own(q); if (o.n < 20) return `<div class="lt"><span>${l}</span><span class="num">${o.n}</span><span class="num">${o.k}回</span><span><small>20から率を出します</small></span></div>`; return `<div class="lt"><span>${l}</span><span class="num">${o.n}</span><span class="num">${wd(o.hit, o.c[0], '%')}</span><span class="num">${wd(o.back, o.c[1], '%')}</span></div>`; }, wd = (v, a, u) => `${v.toFixed(0)}${u}${a ? `<small>${a[0].toFixed(0)}〜${a[1].toFixed(0)}</small>` : ''}`;
  return `<section><div class="h"><h2>自動採点</h2><small>発走前に固定した結論だけ</small></div>${!rows.length ? `<div class="dash">次の南関の開催日から、発走3分前の結論を<br>保存して、結果が出たら自動で採点します。${score?.wait ? `<br>結果待ち ${score.wait}レース` : ''}</div>` : `<div class="tb"><div class="lt hh"><span></span><span>数</span><span>3着内率</span><span>複勝回収率</span></div>${[...live.map(([l, f]) => [l, rows.filter(f)]), ...marks.map(([l, f]) => [l, rows.flatMap(f)])].filter(x => x[1].length).map(ln).join('')}</div><p class="note">小さい数字は、偶然でぶれる幅です。${rows.length < 100 ? `まだ${rows.length}レースなので、良し悪しは言えません。` : ''}結果待ちは${score.wait}レースです。</p>
  <details class="rl"><summary>1レースずつ見る</summary>${rows.slice(-30).reverse().map(r => `<p><b>${jday(r.date)} ${r.venue}${r.no}R</b>${r.waku}枠 ${r.pick}番（${r.type}・乖離${sgn(r.gap)}・${LEVEL[r.level]}）${r.hit ? `${r.place}着 複勝${r.yen}円` : `${r.place || '―'}着`}</p>`).join('')}</details>`}</section>`;
}
function pattern() {
  const p = report?.next, ok = p?.types, row = t => `<div class="pt"><div><b>${t.label}</b><span class="vt ${t.verdict}">${t.all.n ? PV[t.verdict] : 'まだ0レース'}</span></div>${t.all.n ? `<dl><div><dt>レース</dt><dd>${t.all.n}</dd></div><div><dt>3着内率</dt><dd>${t.all.hit}%</dd></div><div><dt>複勝回収率</dt><dd>${t.all.back}%</dd></div></dl><p>${half(t.a, '前半')}<br>${half(t.b, '後半')}<br>回収率のぶれの幅 ${t.all.backCi[0]}〜${t.all.backCi[1]}%</p>` : ''}</div>`;
  const RES = { buy: '買える水準', plus: '効いた', minus: '逆に出た', none: '確かでない', short: '頭数不足' };
  return head(1) + liveScore() + `<div class="dr"><div><b>過去の集計</b><small>${ok ? `${p.n}レース` : '集計中'}</small></div></div>${!ok ? '<div class="dash">南関の過去レースを集計しています。<br>終わるとここに型ごとの成績が出ます。</div>' : `<p class="note">${p.from} 〜 ${p.to}、南関・${MIN_FIELD}頭以上。候補枠の優勢の馬の複勝を1頭ずつ買った成績です。過去分は確定オッズでの判定なので、発走5分前に買える時点とは違います。前半は9月まで、後半は10月からです。</p>
  <section><div class="h"><h2>型ごと</h2></div>${p.types.map(row).join('')}</section><section><div class="h"><h2>注目・見送り</h2></div>${p.levels.map(row).join('')}</section><section><div class="h"><h2>乖離の向き</h2></div>${p.gaps.map(row).join('')}</section><section><div class="h"><h2>競馬場ごと</h2></div>${p.venues.map(row).join('')}</section>
  <section><div class="h"><h2>荒れの星</h2><small>4番人気以下が2頭以上来た割合</small></div><div class="bx"><table class="stt"><tr><th></th><th>前半</th><th>後半</th></tr>${[0, 1, 2, 3, 4].map(i => `<tr><td>${'★'.repeat(i + 1)}</td>${['a', 'b'].map(k => `<td>${p.stars[k][i].n ? `${p.stars[k][i].upset}%（${p.stars[k][i].n}）` : '―'}</td>`).join('')}</tr>`).join('')}</table></div></section>
  <details class="rl"><summary>判定の材料は効いたか</summary>${NEW_TESTS.map(([k, l]) => `<p><b>${RES[p.tests[k].verdict]}</b>${l}</p>`).join('')}</details>`}
  ${report?.a ? `<details class="rl"><summary>枠のズレと断層の検証</summary>${TESTS.map(([k, l]) => `<p><b>${RES[verdict(report.a, report.b, k)]}</b>${l}</p>`).join('')}</details>` : ''}`;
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
async function getForm(id) { if (!id || form[id]?.runs) return; try { const j = await (await fetch('/api/frame/form?id=' + encodeURIComponent(id))).json(); form[id] = j.ok ? j : null; } catch { form[id] = null; } render(); }
const raceId = () => { const h = decodeURIComponent(location.hash); return h.startsWith('#/race/') ? h.slice(7) : null; };
async function sync() {
  const id = raceId(), m = /^(\d{4})(\d\d)(\d\d)-/.exec(id || ''), want = m ? `${m[1]}-${m[2]}-${m[3]}` : date;
  try {
    const r = await fetch('/api/frame/day' + (want ? '?date=' + want : ''), { cache: 'no-store' }), j = await r.json(); if (!r.ok || !j.ok) throw Error(j.error);
    for (const x of Object.values(j.races)) for (const s of x.snaps) s.at = s.at ? Date.parse(s.at) : null;
    db = { ...db, ...j.races }; dates = j.dates; if (!date) { const t = new Date(Date.parse(j.now) + 9 * 36e5).toISOString().slice(0, 10); date = dates.includes(t) ? t : j.date; } info = j; err = j.error ? `公式のデータを取れませんでした。${j.error}` : '';
  } catch { err = '最新のデータを取れませんでした。少し待って、更新を押してください。'; }
  render(); getForm(raceId());
}
async function syncScore() { try { const j = await (await fetch('/api/frame/score', { cache: 'no-store' })).json(); if (j.ok) { score = j; render(); } } catch { /* 採点がなくても画面は使える */ } }
async function syncReport() { try { const j = await (await fetch('/api/frame/report')).json(); if (j.report) { report = j.report; render(); } } catch { /* 成績がなくても画面は使える */ } }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.act;
  if (b.dataset.star) { const id = b.dataset.star; mine.has(id) ? mine.delete(id) : mine.add(id); save('mine', [...mine]); render(); }
  else if (b.dataset.date) { date = b.dataset.date; panel(); location.hash = '#/'; render(); sync(); }
  else if (a === 'others') { open = !open; save('others', open); render(); } else if (a === 'rows') { allRows = !allRows; render(); } else if (a === 'index') { allIndex = !allIndex; render(); } else if (a === 'only') { only = !only; save('only', only); if (only) { open = true; save('others', open); } render(); } else if (a === 'reload') sync(); else if (a === 'close') panel(); else if (a === 'days' || a === 'more') panel(a);
});
addEventListener('hashchange', () => { err = ''; allRows = allIndex = false; panel(); render(); scrollTo(0, 0); sync(); });
render(); sync(); syncReport(); syncScore(); setInterval(() => document.hidden || sync(), 60000); setInterval(() => document.hidden || syncScore(), 600000); document.addEventListener('visibilitychange', () => document.hidden || sync());
