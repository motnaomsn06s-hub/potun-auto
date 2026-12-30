// FRAME SCOPE の計算の試験  node test_frame.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VENUES } from './frame/nar.mjs';
import { faults, levelOf } from './frame/dansou.mjs';
import { expectedFrames, winProbs, top3Probs, frameGaps, exactaProbs, runners } from './frame/frame.mjs';
import { MODEL } from './frame/model.mjs';
import { ladder, COLOR } from './frame/waku.mjs';
import { raceView, pickBoard } from './frame/view.mjs';
import { rowsOf, fitModel, verify, verdict, TESTS } from './frame/verify.mjs';
const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`), sum = a => a.reduce((s, x) => s + x, 0);

// 断層：1.5倍ちょうど・2倍付近で線が抜けない（3.3÷2.2 は小数の誤差で 1.4999… になる）
assert.equal(levelOf(3.3, 2.2), 'blue'); assert.ok(3.3 / 2.2 < 1.5);
for (let a = 10; a <= 400; a++) { assert.equal(levelOf(a * 1.5 / 10, a / 10) != null, Math.round(a * 1.5) * 10 >= a * 15); }
assert.equal(levelOf(3.9, 2.0), 'red'); assert.equal(levelOf(3.8, 2.0), 'blue'); assert.equal(levelOf(2.9, 2.0), null);
const H = [[1, 1, 2.2], [2, 2, 3.3], [3, 3, 9.9], [4, 4, 14.8], [5, 5, 6.0], [6, 5, 40.1], [7, 6, 12.0], [8, 6, 55.0], [9, 7, 7.1], [10, 7, 88.2], [11, 8, 21.0], [12, 8, 130.4]].map(([no, waku, win]) => ({ no, waku, win }));
const f = faults(H); assert.deepEqual(f.horses.map(h => h.no), [1, 2, 5, 9, 3, 7, 4, 11, 6, 8, 10, 12]);
assert.deepEqual(f.lines.map(l => [l.after, l.level]), [[1, 'blue'], [2, 'blue'], [8, 'blue'], [10, 'blue']]); assert.equal(f.top, 2); assert.equal(f.groups, 5);

// 確率：合計が合う
const p = winProbs(H); close(sum(p), 1); close(sum(exactaProbs(p, .65).flat()), 1); close(sum(top3Probs(p, .76, .65)), 3, 1e-6);
const e = expectedFrames(H, .65); close(sum(Object.values(e.pairs)), 1); assert.ok(!('1-1' in e.pairs) && '5-5' in e.pairs);
// 単勝どおりに売れた枠連ならズレなし。1枠だけ多く売れると、その枠だけに印が付く
const bias = { ...MODEL, bias: [0, 0, 0, 0, 0] }, fair = Object.fromEntries(Object.entries(e.pairs).map(([k, v]) => [k, .75 / v]));
let g = frameGaps(H, fair, bias); assert.ok(g.ok); g.frames.forEach(x => { close(x.ratio, 1, 1e-6); assert.equal(x.sign, null); });
const hot = Object.fromEntries(Object.entries(fair).map(([k, o]) => [k, k.split('-').includes('7') ? o / 1.6 : o])); g = frameGaps(H, hot, bias);
assert.deepEqual(g.frames.filter(x => x.sign === 'up').map(x => x.waku), [7]); assert.deepEqual(g.frames.find(x => x.waku === 7).horses, [9, 10]);
// 発売なし・取得途中・取消馬のいる枠は判定しない
assert.equal(frameGaps(H, {}, bias).reason, 'noboard'); assert.equal(frameGaps(H, Object.fromEntries(Object.entries(fair).slice(0, 9)), bias).reason, 'partial');
g = frameGaps([...H.filter(h => h.no !== 10), { no: 10, waku: 7, win: null, scratched: true }], hot, bias); assert.ok(g.frames.find(x => x.waku === 7).sub); assert.equal(g.frames.find(x => x.waku === 7).sign, null);

// 判定盤面：発走15〜3分前のうち、5分前に最も近いオッズ。3分前を過ぎたオッズでは判定しない
const post = Date.parse('2026-12-21T20:10:00+09:00'), odds = k => ({ win: Object.fromEntries(H.map(h => [h.no, h.no === 9 ? h.win * k : h.win])), place: {}, waku: fair });
const r = { id: 'x', venue: '大井', date: '2026-12-21', no: 11, post: '20:10', entries: Object.fromEntries(H.map(h => [h.no, { no: h.no, waku: h.waku, name: '馬' + h.no, jockey: '' }])), snaps: [[15, 1], [10, .95], [5, .9], [3, .85], [2, .8], [1, .5], [-10, .4]].map(([m, k]) => ({ at: post - m * 6e4, odds: odds(k) })) };
const at = (m, x = r) => pickBoard({ ...x, snaps: x.snaps.filter(s => s.at <= post - m * 6e4) }, post - m * 6e4);
assert.deepEqual([at(10).state, at(5).state, at(1).state], ['live', 'done', 'done']); for (const m of [5, 1, -20]) assert.equal(at(m).board.at, post - 5 * 6e4);
assert.equal(at(1).base.at, post - 15 * 6e4); assert.equal(at(-20).last.at, post + 10 * 6e4);
const late = pickBoard({ ...r, snaps: r.snaps.slice(4) }, post); assert.deepEqual([late.state, late.late], ['live', true]);
const v = raceView(r, post - 6e4); assert.equal(v.state, 'done'); assert.ok(v.target && v.judge && v.board && !v.result); assert.equal(v.odds.horses[0].no, 1); assert.equal(v.left, 1); assert.ok(v.mats.find(m => m.no === 9).flow < 0);
assert.equal(raceView({ ...r, snaps: [] }).state, 'wait'); assert.equal(raceView({ ...r, entries: {} }).state, 'wait');
// 対象は11頭以上だけ：発売前からの10頭以下、出馬表の取消、オッズから消えた馬、判定のあとの取消のどれでも外れる
const less = (k, how) => { const x = JSON.parse(JSON.stringify(r)); for (const no of Object.keys(x.entries).slice(0, k)) how(x, no); return raceView(x, post - 6e4, { ...MODEL, axis: { w: [0, 1, 0, 1, 0, 0] } }); };
const out = (x, no) => { x.entries[no].out = '取消'; }, gone = (x, no) => x.snaps.forEach(s => delete s.odds.win[no]);
for (const how of [out, gone]) { const e = less(1, how), t = less(2, how); assert.deepEqual([e.runners, e.target, !!e.judge, !!e.axis], [how === out ? 12 : 11, true, true, true]); assert.equal(t.target, false); assert.equal(t.judge, null); }
assert.equal(raceView({ ...r, snaps: [], entries: Object.fromEntries(Object.entries(r.entries).slice(0, 10)) }).target, false); assert.equal(raceView({ ...r, snaps: [], entries: Object.fromEntries(Object.entries(r.entries).slice(0, 11)) }).target, true);
const ten = raceView({ ...r, entries: Object.fromEntries(Object.entries(r.entries).slice(0, 10)) }, post); assert.equal(ten.target, false); assert.equal(ten.judge, null);

// 転入馬と中央所属の馬の言葉
{ const { diffText, bodyLine, waitNote, weighed } = await import('./frame/body.mjs'), t = e => bodyLine(e).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  assert.deepEqual(['+31', '-11', '0', '', '計不', undefined].map(bwd => diffText({ bwd })), ['+31', '−11', '±0', '', '', '']);
  assert.equal(t({ sex: '牡', age: 3, kg: '56', bw: 571, bwd: '+31' }), '|牡3|斤量|56|571|kg|+31|'); assert.equal(t({ sex: 'セン', age: 5, kg: '▲51', bw: null, bwd: '' }), '|セン5|斤量|▲51|'); assert.equal(bodyLine({}), '');
  assert.match(bodyLine({ bw: 500, bwd: '-10' }), /big/); assert.doesNotMatch(bodyLine({ bw: 500, bwd: '+9' }), /big/);
  const e = (bw, x = {}) => ({ entries: { 1: { no: 1, bw, ...x } } }); assert.ok(waitNote(e(null)) && !waitNote(e(480)) && !waitNote(e(null), true) && !waitNote({}) && weighed(e(480))); }
{ const { tagOf, textOf, isFirst, movers, lineOf, noteOf, riskNote, axisNote } = await import('./frame/move.mjs'), m = (w, n) => ({ mv: { w, n } });
  assert.deepEqual([[], m('中央', 0), m('他地区', 1), m('所属', 0), m('休み明け', 0)].map(e => [tagOf(e), isFirst(e)]), [['', false], ['転入初戦', true], ['転入2戦目', false], ['中央所属', false], ['久しぶり', true]]);
  assert.equal(textOf(m('中央', 0)), '中央から転入・南関は初めて'); assert.equal(textOf(m('他地区', 2)), '他地区から転入・南関は3戦目'); assert.equal(textOf(m('所属', 1)), '中央所属・南関の近走は1走');
  const x = { entries: { 3: { no: 3, ...m('所属', 0) }, 6: { no: 6, ...m('中央', 0) }, 7: { no: 7, ...m('中央', 2) }, 8: { no: 8, ...m('中央', 0), out: '取消' }, 9: { no: 9 } } };
  assert.deepEqual(movers(x).map(e => e.no), [3, 6, 7]); assert.equal(lineOf(x), '中央所属 3番　南関の近走なし 6番'); assert.equal(lineOf({ entries: {} }), ''); assert.ok(noteOf(x).includes('上げて')); assert.ok(riskNote(x, [6, 3]).startsWith('6番も')); assert.equal(riskNote(x, [3]), ''); assert.ok(axisNote(x.entries[3])); assert.equal(axisNote(x.entries[6]), ''); }
// 展開の動画：一覧に書いたレースにだけボタンが出て、動画と絵がそろっている
{ const { SIMS, simCard, simOf } = await import('./frame/sim.mjs'), { statSync } = await import('node:fs');
  for (const [id, v] of Object.entries(SIMS)) { assert.match(id, /^\d{8}-(浦和|船橋|大井|川崎)-\d{2}$/); for (const u of [v.src, v.thumb]) assert.ok(statSync(new URL('.' + u, import.meta.url)).size > 1000, u); const h = simCard(id); assert.ok(h.includes('展開を見る') && h.includes('実際の結果ではありません') && !h.includes('.mp4')); }
  for (const id of ['20261229-大井-08', '20261229-大井-10', '20261228-大井-09', 'toString', undefined]) { assert.equal(simOf(id), null); assert.equal(simCard(id), ''); } }
// 動画の案内は、そのレースのページだけ。一覧（home）には、どの日にも出さない
{ const s = readFileSync(new URL('./frame/app.mjs', import.meta.url), 'utf8'), home = s.slice(s.indexOf('function home()'), s.indexOf('function sumUp(')); assert.ok(home.length > 500 && !/simCard|simNews|SIMS|\.thumb/.test(home)); assert.equal(s.split('simCard(').length - 1, 1); }
// 検証：作り物のデータで、効くときだけ「効いた」になる
let seed = 11; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd());
function make(n, power, day) {
  return Array.from({ length: n }, (_, i) => {
    const waku = [1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8], s = waku.map(() => gauss() * .9), x = waku.map(() => gauss() * .15), q = s.map(a => Math.exp(a)), Q = sum(q);
    const hs = waku.map((w, j) => ({ no: j + 1, waku: w, win: Math.max(1.1, Math.round(10 * .8 * Q / q[j]) / 10) })), ex = expectedFrames(hs, .65).pairs, board = {};
    for (const k in ex) board[k] = Math.max(1, Math.round(10 * .75 / (ex[k] * Math.exp(sum(k.split('-').map(Number).map(w => x[w])) * 1))) / 10);
    const left = hs.map(h => ({ h, w: Math.exp(s[h.no - 1] + power * x[h.waku]) })), order = []; while (order.length < 3) { let t = rnd() * sum(left.map(a => a.w)), k = 0; while ((t -= left[k].w) > 0 && k < left.length - 1) k++; order.push(left.splice(k, 1)[0].h); }
    order.forEach((h, j) => { h.place = j + 1; }); return { id: day + i, date: day, horses: hs, waku: board, pay: Object.fromEntries(order.map(h => [h.no, Math.max(100, Math.round(h.win * 25))])) };
  });
}
for (const [power, want] of [[4, 'plus'], [0, 'none']]) {
  const A = make(400, power, '2026-05-01'), B = make(300, power, '2026-11-01'), m = fitModel(A, '試験'), a = verify(rowsOf(A, m)), b = verify(rowsOf(B, m));
  assert.equal(verdict(a, b, 'all'), want, `power ${power}: ${JSON.stringify([a.all, b.all])}`); assert.ok(TESTS.every(([k]) => a[k])); assert.equal(a.races, 400);
}
assert.ok(runners([{ no: 1, waku: 9, win: 2 }]).length === 0);
// 対象は南関だけ。画面に中央のレースは出さない（南関に出る中央所属の馬と転入馬の説明だけは move.mjs に置く）
assert.deepEqual(VENUES, ['浦和', '船橋', '大井', '川崎']);
for (const f of ['app.mjs', 'view.mjs', 'verify.mjs', 'rules.mjs', 'patterns.mjs', 'waku.mjs', 'index.html']) assert.ok(!/中央|JRA/.test(readFileSync(new URL('./frame/' + f, import.meta.url), 'utf8')), f);
// 枠理論の図：8枠が左右に1つずつ、候補枠は枠連2位と3位、まん中に乖離
{ const f = [[4, 1, 1], [6, 2, 4], [3, 3, 2], [7, 4, 3], [8, 5, 5], [1, 6, 7], [5, 7, 6], [2, 8, 8]].map(([waku, rank, winRank]) => ({ waku, rank, winRank })), s = ladder(f, 6, 3);
  assert.equal(s.split('<circle').length - 1, 18); assert.ok(s.includes('6枠は枠連2位、単勝4位') && s.includes('>+2<')); assert.ok(ladder(f, 3, 6).includes('>−1<')); assert.equal(COLOR.length, 9); assert.ok(!/NaN|undefined/.test(ladder(f.slice(0, 5), 4, null))); }
console.log('FRAME SCOPE: すべて通過');

// 展開予測の図：16頭でも馬どうしの段が重ならず、左右は予測した前後の順のまま
{ const { plan, flow, zoneOf, isLeft, isNight, sunset } = await import('./frame/flow.mjs');
  const hs = Array.from({ length: 16 }, (_, i) => ({ no: i + 1, at: .1 + (i * 7 % 16) * .05, known: i !== 5 && i !== 9 })), rows = hs.map((h, i) => ({ no: h.no, rank: i + 1, point: 70 - i })), p = plan(hs, rows);
  assert.equal(p.known.length, 14); assert.deepEqual(p.rest.map(h => [h.no, h.rank, h.point]), [[6, 6, 65], [10, 10, 61]]);   // 近走なしの馬にも指数の順位が付く
  p.known.slice(1).forEach((h, i) => assert.ok(h.y - p.known[i].y >= h.r + p.known[i].r, '段が重なる'));
  const x = [...p.known].sort((a, b) => a.at - b.at).map(h => h.x); assert.deepEqual(x, [...x].sort((a, b) => a - b)); assert.ok(x[0] >= 24 && x.at(-1) <= 332);
  assert.deepEqual([0, .12, .2, .5, 1].map(zoneOf), [0, 0, 1, 2, 3]);
  const svg = flow(hs, no => ({ name: 'アイウエオカキクケ', waku: Math.ceil(no / 2) }), rows, { axis: 1, pick: 3 }); assert.ok(svg.includes('近走なし') && svg.includes('軸') && svg.includes('優勢')); assert.ok(!/NaN|undefined/.test(svg));
  assert.ok(!/NaN|undefined/.test(flow(hs, no => ({ name: 'ア', waku: 1 }), null))); 
  assert.deepEqual([{ venue: '浦和', dist: 1400 }, { venue: '大井', dist: 1600 }, { venue: '大井', dist: 1650 }, { venue: '大井', dist: 1600, turn: '右' }, { venue: '船橋', dist: 1200, turn: '左' }].map(isLeft), [true, false, true, false, true]);
  const at = (svg, n) => +new RegExp(`<text x="([\\d.]+)"[^>]*text-anchor="middle"[^>]*Barlow[^>]*>${n}</text>`).exec(svg)[1], ent = no => ({ name: 'アイウ', waku: Math.ceil(no / 2) });   // 左回りは前の馬ほど右、右回りは左
  assert.ok(at(flow(hs, ent, null, { left: true }), 1) > at(flow(hs, ent, null, { left: true }), 7)); assert.ok(at(flow(hs, ent, null, { left: false }), 1) < at(flow(hs, ent, null, { left: false }), 7));
  for (const [d, m] of [['2026-12-25', 16 * 60 + 32], ['2026-06-21', 19 * 60], ['2026-03-20', 17 * 60 + 53], ['2026-09-23', 17 * 60 + 38]]) assert.ok(Math.abs(sunset(d) - m) <= 3, d + ' ' + sunset(d));
  assert.deepEqual(['16:25', '17:00', '18:25', ''].map(post => isNight({ date: '2026-12-25', post })), [false, true, true, false]); assert.ok(!isNight({ date: '2026-06-21', post: '18:25' }));
  assert.ok(!/NaN|undefined/.test(flow(hs, ent, rows, { left: false, night: true, axis: 2, pick: 2 })));
  console.log('展開予測の図: 通過'); }

// 次にオッズを取る時刻：サーバーの決まり（発走15分前、10分前、6分半前から2分前まで）と同じになる
{ const { nextOdds } = await import('./frame/view.mjs'), M = 6e4, P = 1e9, ago = (now, m) => nextOdds([P], now, P - m * M);
  assert.equal(ago(null, 60), P - 15.5 * M); assert.equal(ago(P - 15.4 * M, 14), P - 10.5 * M); assert.equal(ago(P - 15.4 * M, 15.6 - .4), P - 10.5 * M);
  assert.equal(ago(P - 30 * M, 14), P - 14 * M); assert.equal(ago(P - 10.4 * M, 8), P - 6.5 * M); assert.equal(ago(P - 6.4 * M, 6), P - 6.4 * M + 125e3); assert.equal(ago(P - 2.5 * M, 2.2), null); assert.equal(ago(P - 2.5 * M, -5), null);
  assert.equal(nextOdds([P, P + 35 * M], P - 2.5 * M, P), P + 19.5 * M); assert.equal(nextOdds([], null, 0), null);
  console.log('次のオッズの時刻: 通過'); }
