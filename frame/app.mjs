import { readZip, VENUES } from './nar.mjs';
import { raceView, mergeInto, rowsFrom } from './view.mjs';
import { MODEL } from './model.mjs';
import { runReport, verdict, TESTS } from './verify.mjs';
import { PRE } from './pre.mjs';

const $ = s => document.querySelector(s), main = $('#main'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const OFFICIAL = 'https://www.keiba.go.jp/KeibaWeb/TodayRaceInfo/TodayRaceInfoTop';
const SERVER = document.documentElement.dataset.mode === 'server';
const mem = {}, load = (k, d) => { try { return JSON.parse(localStorage.getItem('frame:' + k)) ?? d; } catch { return mem[k] ?? d; } }, save = (k, v) => { mem[k] = v; try { localStorage.setItem('frame:' + k, JSON.stringify(v)); return true; } catch { return false; } };
let db = SERVER ? {} : load('races', {}), serverDates = [], info = {}, mine = new Set(load('mine', [])), report = load('report', null), show = 'all', date = null, msg = '', err = '';
const model = () => report?.model || MODEL;
const pct = v => Math.round(v * 100) + '%', od = v => v == null ? '―' : v >= 100 ? String(Math.round(v)) : v.toFixed(1);
const clock = t => new Date(t).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
const jday = d => { const [, m, x] = d.split('-').map(Number), w = '日月火水木金土'[new Date(d + 'T00:00:00Z').getUTCDay()]; return `${m}月${x}日（${w}）`; };
const chip = h => `<span class="w w${h.waku}">${h.no}</span>`, wk = w => `<span class="w w${w}">${w}</span>`;
const dates = () => SERVER ? serverDates : [...new Set(Object.values(db).map(r => r.date))].sort().reverse();
const list = d => Object.values(db).filter(r => r.date === d).sort((a, b) => VENUES.indexOf(a.venue) - VENUES.indexOf(b.venue) || a.no - b.no);

function strip(v) {
  if (v.state !== 'ok') return '';
  const by = []; v.horses.slice(0, 8).forEach(h => { const l = v.lines.find(x => x.after === h.rank - 1); by.push((l ? `<i class="${l.level}"></i>` : '') + `<span class="g${Math.min(h.group, 6)}">${h.no}</span>`); });
  return `<div class="gl">${by.join('')}</div>`;
}
function home() {
  const ds = dates(); if (!date || !ds.includes(date)) date = ds[0] || null;
  if (!date && SERVER) return `<p class="empty">${info.now ? '南関のレースがまだ入っていません。開催日の朝8時から自動で入ります。' : '読み込み中…'}</p>`;
  if (!date) return `<h1>南関のレースを読む</h1><p class="note">枠連と単勝のズレ、単勝の断層を、浦和・船橋・大井・川崎だけで見ます。</p>${filePanel()}`;
  const rs = list(date), shown = show === 'mine' ? rs.filter(r => mine.has(r.id)) : rs;
  return `<h1>${jday(date)}　${[...new Set(rs.map(r => r.venue))].join('・')}</h1>
  ${ds.length > 1 ? `<div class="tabs">${ds.slice(0, 14).map(d => `<button data-date="${d}" class="${d === date ? 'on' : ''}">${jday(d)}</button>`).join('')}</div>` : ''}
  <div class="tabs"><button data-show="all" class="${show === 'all' ? 'on' : ''}">全レース</button><button data-show="mine" class="${show === 'mine' ? 'on' : ''}">★ 選んだレース（${rs.filter(r => mine.has(r.id)).length}）</button></div>
  ${shown.map(r => { const v = raceView(r, model()); return `<div class="race ${mine.has(r.id) ? 'mine' : ''}"><button class="star ${mine.has(r.id) ? 'on' : ''}" data-star="${r.id}" aria-pressed="${mine.has(r.id)}" aria-label="${r.venue}${r.no}Rを選ぶ">${mine.has(r.id) ? '★' : '☆'}</button>
    <a href="#/race/${encodeURIComponent(r.id)}"><div class="t">${r.venue}${r.no}R<small>${r.post || ''}${v.runners ? `　${v.runners}頭` : ''}</small></div><div class="nm">${esc(r.name)}</div>${strip(v)}</a>
    <div class="side">${v.state === 'ok' ? `${v.rough ? `<span class="pt ${v.rough.key}">${v.rough.label}</span>` : ''}${v.watch.length ? `<em>ズレ ${v.watch.map(x => x.waku + '枠').join('・')}</em>` : ''}` : '<span class="pt none">オッズ待ち</span>'}</div></div>`; }).join('') || '<p class="empty">☆を押すと、ここに見たいレースだけが並びます。</p>'}
  <p class="note">枠の色つき数字は単勝の人気順の馬番。赤線は2倍以上、青線は1.5倍以上の断層です。</p>`;
}
function conclusion(v) {
  const a = v.axis, cheap = a.pmin && a.pmin < 1.6;
  return `<section class="card con"><div class="vh"><span class="stamp">見送り</span><p><span class="try">検証中</span> 南関で効くと確かめた買い方は、まだありません</p></div>
  <div class="sr"><span class="lb">軸の<br>候補</span>${chip(a)}<div class="an">${esc(a.name)}<small>${a.rank}番人気　単勝${od(a.win)}倍・複勝${od(a.pmin)}〜${od(a.pmax)}倍${cheap ? '（安い）' : ''}</small></div><div class="big"><b>${pct(a.top3)}</b><small>3着以内の目安</small></div></div>
  ${v.watch.map(x => `<div class="sr"><span class="lb up">枠連で<br>売れすぎ</span>${chip(x.horse)}<div class="an">${esc(x.horse.name)}<small>${x.waku}枠　${x.horse.rank}番人気　単勝${od(x.horse.win)}倍${x.mates.length ? `　同枠 ${x.mates.map(m => m.no + '番').join('・')}` : ''}</small></div><div class="big"><small>ふつうの枠の</small><b>${x.ratio.toFixed(2)}倍</b></div></div>`).join('')}
  ${v.weak.map(x => `<div class="sr"><span class="lb">枠連で<br>不人気</span>${chip(x.horse)}<div class="an">${esc(x.horse.name)}<small>${x.waku}枠　${x.horse.rank}番人気　単勝${od(x.horse.win)}倍</small></div><div class="big"><small>ふつうの枠の</small><b>${x.ratio.toFixed(2)}倍</b></div></div>`).join('')}
  ${v.gaps.ok ? v.watch.length || v.weak.length ? '' : '<p class="none">枠連と単勝に、目立つズレはありません。</p>' : `<p class="none">${{ noboard: '枠連のオッズがありません（発売がないか、発売前です）。断層だけ見られます。', partial: '枠連のオッズがまだそろっていません。', few: '頭数が少ないため、枠のズレは出しません。' }[v.gaps.reason]}</p>`}</section>`;
}
function frameCard(v) {
  if (!v.gaps.ok) return '';
  const top = Math.max(...v.gaps.frames.flatMap(f => [f.expect, f.market])), bar = x => `<span class="bx"><i style="width:${Math.max(2, 100 * x / top).toFixed(1)}%"></i></span>`;
  return `<h2>枠のズレ</h2><section class="card">${v.gaps.frames.map(f => `<div class="fr ${f.sign === 'up' ? 'up' : f.sign === 'down' ? 'dn' : ''}">${wk(f.waku)}<div class="hn">${f.horses.map(n => n + '番').join('<br>')}</div><div class="two"><div>${bar(f.expect)}${pct(f.expect)}</div><div class="m">${bar(f.market)}${pct(f.market)}</div></div><div class="rt"><b>${f.ratio.toFixed(2)}倍</b>${f.sub ? '取消あり' : f.sign === 'up' ? '売れすぎ' : f.sign === 'down' ? '不人気' : 'ふつう'}</div></div>`).join('')}
  <div class="key"><span><i class="k1"></i>単勝から見た見込み</span><span><i class="k2"></i>枠連の実際の支持</span><span><i class="k3"></i>売れすぎの枠</span></div></section>
  <p class="note">2着以内にその枠が入る見込みと、枠連の売れ方を比べています。同じ枠に2頭いるときは、どちらの馬が買われているかまでは分かりません。取消馬のいる枠は、票が残るので判定しません。</p>`;
}
function oddsTable(v) {
  return `<h2>単勝の断層</h2>${v.rough ? `<section class="card rough"><span class="pt ${v.rough.key}">${v.rough.label}</span><p>7番人気までの断層が${v.rough.count}本。荒れ具合の目安で、馬を選ぶ印ではありません。</p></section>` : ''}
  <table class="odds"><thead><tr><th></th><th>人気</th><th>馬番</th><th>馬名</th><th>単勝</th><th>複勝</th></tr></thead><tbody>${v.horses.map((h, i) => { const l = v.lines.find(x => x.after === i); return `<tr class="g${Math.min(h.group, 6)} ${l?.level || ''}"><td class="rail">${l ? `<em>${l.ratio.toFixed(1)}倍</em>` : ''}${l || !i ? `<span>G${h.group}</span>` : ''}</td><td class="c">${h.rank}</td><td class="c">${chip(h)}</td><td class="nm">${esc(h.name)}${h.lead && h.sign ? `<span class="tg ${h.sign === 'down' ? 'dn' : ''}">${h.sign === 'up' ? '枠▲' : '枠▽'}</span>` : ''}<small>${esc(h.jockey)}</small></td><td class="r win">${h.move ? `<span class="mv ${h.move}">${h.move === 'down' ? '▼' : '△'}</span>` : ''}${od(h.win)}</td><td class="r pl">${od(h.pmin)}〜${od(h.pmax)}</td></tr>`; }).join('')}</tbody></table>
  <div class="key"><span><i class="lr"></i>2倍以上の断層</span><span><i class="lb2"></i>1.5倍以上の断層</span><span>枠▲ 枠連で売れすぎ</span><span>枠▽ 枠連で不人気</span><span>▼ 単勝が売れた</span><span>△ 単勝が売れていない</span></div>`;
}
function result(v) {
  if (!v.result) return ''; const by = new Map(v.horses.map(h => [h.no, h])), p = v.result;
  return `<h2>結果</h2><section class="card res"><ol>${p.rows.slice(0, 3).map(e => `<li><b>${e.place}着</b>${chip(e)}<span class="an">${esc(e.name)}</span><span>${by.get(e.no) ? by.get(e.no).rank + '番人気' : ''}${p.pay?.[e.no] ? `　複勝${p.pay[e.no]}円` : ''}</span></li>`).join('')}</ol>${p.wakuPay ? `<p class="pay">枠複 ${p.wakuPay.pair}　${p.wakuPay.yen.toLocaleString()}円${p.wakuPay.pop ? `（${p.wakuPay.pop}番人気）` : ''}</p>` : ''}</section>`;
}
function race(id) {
  const r = db[id]; if (!r) return '<p class="empty">このレースのデータがありません。</p>';
  const v = raceView(r, model()), on = mine.has(id);
  return `<a class="back" href="#/">← レース一覧</a><h1>${r.venue}${r.no}R　${esc(r.name)}</h1><p class="note">${[jday(r.date), r.post && '発走 ' + r.post, r.dist && `ダート${r.dist.toLocaleString()}m`, r.going, v.runners && v.runners + '頭'].filter(Boolean).join('　')}</p>
  ${v.state !== 'ok' ? `<p class="empty">${v.state === 'noentry' ? '出馬表がありません。公式の「レース情報」も読み込んでください。' : 'オッズがまだありません。'}</p>` : `<p class="note">${v.at ? `${clock(v.at)} のオッズ${v.late ? '（発走2分前より後）' : ''}` : '確定オッズ（買える時点のものではありません）'}</p>${result(v)}${conclusion(v)}${frameCard(v)}${oddsTable(v)}`}
  <button class="clr" data-star="${id}">${on ? '★ 選んだレースから外す' : '☆ 選んだレースに入れる'}</button>`;
}
const VD = { plus: '効いた', minus: '逆に出た', none: '確かでない', short: '頭数不足' };
function line(x) {
  if (!x?.n) return 'データなし';
  if ('diff' in x) return `${x.n}頭　3着以内${x.hit}%（同じ単勝の目安${x.base}%、差の幅${x.diffCi[0]}〜${x.diffCi[1]}）　複勝回収${x.back}%`;
  return x.coef == null ? `${x.n}件（少なすぎます）` : `${x.n.toLocaleString()}件　効き目${x.coef}（幅${x.ci[0]}〜${x.ci[1]}）`;
}
function tests(p) { return TESTS.map(([k, l]) => { const d = verdict(p.a, p.b, k); return `<div class="tst"><div class="q"><span>${l}</span><span class="vd ${d}">${VD[d]}</span></div><p>前半：${line(p.a[k])}<br>後半：${line(p.b[k])}</p></div>`; }).join(''); }
function rough(p) { return `<table class="stat"><thead><tr><th>7番人気までの断層</th><th>レース</th><th>4番人気以下が2頭以上</th><th>1番人気3着内</th></tr></thead><tbody>${p.b.rough.map((x, i) => `<tr><td>${x.label}</td><td>${p.a.rough[i].n + x.n}</td><td>${p.a.rough[i].rough ?? '―'}% → ${x.rough ?? '―'}%</td><td>${p.a.rough[i].fav ?? '―'}% → ${x.fav ?? '―'}%</td></tr>`).join('')}</tbody></table>`; }
function check() {
  const R = report?.a ? report : null;
  return `<h1>検証</h1><p class="note">前半で見つかり、後半でも同じ向きに出たものだけを「効いた」とします。「効いた」が出るまで、買いの印は出しません。効き目は0なら効果なしで、幅が0をまたぐものは確かでないとします。</p>
  <h2>南関（浦和・船橋・大井・川崎）</h2><section class="card">${R ? `<p class="note">${R.a.from} 〜 ${R.b.to}　${R.a.races + R.b.races}レース　確定オッズ</p>${tests(R)}` : `<div class="tst"><div class="q"><span>まだ0レースです</span><span class="vd wait">検証中</span></div><p>公式の月ごとのファイル（2026年3月以降）で計算すると、ここに結果が出ます。</p></div>`}</section>${R ? `<h2>断層と荒れ具合（南関）</h2><section class="card">${rough(R)}<p class="note">前半 → 後半の割合です。</p></section>` : ''}
  ${SERVER ? `<p class="note">買える時点（発走2分前まで）の記録と結果がそろったレース：${info.recorded ?? 0}（確かめる目安は200レース）。</p>` : `<label class="pick alt">月ごとのZIPを選んで検証する<input type="file" id="month" accept=".zip,application/zip" multiple></label><p class="note">同じ月の「レース情報」と「オッズ情報」を両方選んでください。ファイルはこの端末の中だけで計算し、どこにも送りません。</p><p class="prog" id="prog" role="status"></p>`}
  <details><summary class="note">参考：中央競馬での予備確認（${PRE.a.races + PRE.b.races}レース・発走2分前）</summary><section class="card">${tests(PRE)}${rough(PRE)}<p class="note">計算の点検に使ったもので、南関の成績ではありません。</p></section></details>`;
}
function filePanel() {
  return `<section class="card"><ol class="steps"><li><a class="lnk" href="${OFFICIAL}" target="_blank" rel="noopener">地方競馬公式の「本日のレース情報」</a>を開く</li><li>ページの一番下で「レース情報」と「オッズ情報」を押して保存する</li><li>下のボタンで、保存した2つのZIPを選ぶ</li></ol><label class="pick">保存したZIPを選ぶ<input type="file" id="today" accept=".zip,application/zip" multiple></label><p class="prog" id="prog" role="status"></p></section><p class="note">当日のオッズは約2分ごとに変わります。新しいオッズを見るときは「オッズ情報」だけを保存し直して、もう一度選んでください。公式は2分に1回までの利用を求めています。</p>`;
}
function other() {
  return `<h1>その他</h1><section class="card"><p>オッズは発走15分前・10分前と、6分半前から2分前まで、公式の配布ファイルから自動で取ります（2分に1回まで）。</p><p class="note">最後に取れた時刻：オッズ ${info.odds_ok ? clock(Date.parse(info.odds_ok)) : 'まだ'}・出馬表と結果 ${info.race_ok ? clock(Date.parse(info.race_ok)) : 'まだ'}</p></section><a class="pick alt" href="/potun">前の地方版（全場）を開く</a>`;
}
function file() {
  if (SERVER) return other();
  return `<h1>読み込み</h1>${filePanel()}${Object.keys(db).length ? `<button class="clr" id="clear">読み込んだレースを消す</button>` : ''}`;
}
function render() {
  if (SERVER) $('[data-tab=file]').lastChild.textContent = 'その他';
  const h = decodeURIComponent(location.hash.slice(1) || '/'), tab = h.startsWith('/check') ? 'check' : h.startsWith('/file') ? 'file' : 'day';
  main.innerHTML = (err ? `<p class="err" role="alert">${esc(err)}</p>` : '') + (msg ? `<p class="note" role="status">${esc(msg)}</p>` : '') + (h.startsWith('/race/') ? race(h.slice(6)) : tab === 'check' ? check() : tab === 'file' ? file() : home());
  document.querySelectorAll('.nav a').forEach(a => { a.classList.toggle('on', a.dataset.tab === tab); a.toggleAttribute('aria-current', a.dataset.tab === tab); });
}
function prune() { const ds = dates(); for (const id in db) if (ds.indexOf(db[id].date) >= 14 && !mine.has(id)) delete db[id]; }
function store() { prune(); while (!save('races', db)) { const old = dates().at(-1); if (!old || dates().length < 2) { err = 'この端末に保存できませんでした。画面を閉じると消えます。'; break; } for (const id in db) if (db[id].date === old) delete db[id]; } }

async function openToday(files) {
  err = msg = ''; let got = 0, last = null;
  for (const f of [...files].sort((a, b) => /odds/.test(a.name) - /odds/.test(b.name))) {
    try {
      const z = await readZip(await f.arrayBuffer(), f.name);
      if (z.scope !== 'monthly') z.stamp ||= f.lastModified || Date.now();
      const n = Object.keys(z.races).length; got += n; if (!n) err = `${f.name}：南関のレースが入っていません。`;
      if (z.kinds.includes('odds') && n && !z.bets.includes('waku')) err = '枠連のオッズが入っていないファイルです。断層だけ表示します。';
      mergeInto(db, z); last = Object.values(z.races)[0]?.date || last;
    } catch (e) { err = `${f.name}：${e.message}`; }
  }
  if (got) { store(); if (last) date = last; msg = '読み込みました。'; location.hash = '#/'; } render(); msg = '';
}
async function openMonths(files) {
  const all = {}, prog = t => { const p = $('#prog'); if (p) p.textContent = t; }; err = ''; let i = 0;
  for (const f of files) { prog(`読み込み中 ${++i}/${files.length}　${f.name}`); await new Promise(r => setTimeout(r, 30)); try { mergeInto(all, await readZip(await f.arrayBuffer(), f.name)); } catch (e) { err = `${f.name}：${e.message}`; } }
  prog('計算中…'); await new Promise(r => setTimeout(r, 30));
  const out = runReport(rowsFrom(all)); if (out.a) { report = out; if (!save('report', out)) err = '結果をこの端末に保存できませんでした。'; } else err = out.reason; render();
}
async function sync() {
  if (!SERVER) return;
  const h = decodeURIComponent(location.hash), m = /^#\/race\/(\d{4})(\d\d)(\d\d)-/.exec(h), want = m ? `${m[1]}-${m[2]}-${m[3]}` : date;
  try {
    const r = await fetch('/api/frame/day' + (want ? '?date=' + want : ''), { cache: 'no-store' }), j = await r.json(); if (!r.ok || !j.ok) throw Error(j.error);
    for (const x of Object.values(j.races)) for (const s of x.snaps) s.at = Date.parse(s.at);
    db = { ...db, ...j.races }; serverDates = j.dates; date = date || j.date; info = j; err = j.error ? `公式のデータを取れませんでした。${j.error}` : '';
  } catch { err = '最新のデータを取れませんでした。少し待って、右上の更新を押してください。'; }
  render();
}
async function syncReport() { try { const j = await (await fetch('/api/frame/report')).json(); if (j.report?.a) { report = j.report; render(); } } catch { /* 検証の結果がなくても画面は使える */ } }

main.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.star) { const id = b.dataset.star; mine.has(id) ? mine.delete(id) : mine.add(id); save('mine', [...mine]); render(); }
  else if (b.dataset.date) { date = b.dataset.date; render(); sync(); } else if (b.dataset.show) { show = b.dataset.show; render(); }
  else if (b.id === 'clear') { db = {}; save('races', db); date = null; render(); }
});
main.addEventListener('change', e => { if (e.target.id === 'today') openToday(e.target.files); if (e.target.id === 'month') openMonths(e.target.files); });
$('#reload').addEventListener('click', () => SERVER ? sync() : (location.hash = '#/file'));
window.addEventListener('hashchange', () => { err = ''; render(); scrollTo(0, 0); if (SERVER) sync(); });
render(); if (SERVER) { sync(); syncReport(); setInterval(() => document.hidden || sync(), 60000); document.addEventListener('visibilitychange', () => document.hidden || sync()); }
