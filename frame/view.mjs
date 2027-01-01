// 1レースを画面用にまとめる（純粋関数）
import { toHorses, toRow } from './nar.mjs';
import { runners, frameGaps } from './frame.mjs';
import { faults } from './dansou.mjs';
import { judge, shape, materials, place, lead, pulls, risky, MIN_FIELD, RULE } from './rules.mjs';
import { axisOf, chances } from './axis.mjs';
import { MODEL } from './model.mjs';

export const postMs = r => r.post ? Date.parse(`${r.date}T${r.post}:00+09:00`) : null;
// 判定盤面：発走15〜3分前のうち、5分前に最も近いオッズ。まだなければ最新で「現在盤面の読み」
// 次にオッズを取りに行く時刻。サーバーの決まり（frame_feed.py の odds_due）と同じで、発走15分前と10分前に1回ずつ、6分半前から1分半前までは2分あまりおき
export function nextOdds(posts, last, now) {
  const free = (last || 0) + 125e3, c = [];
  for (const p of posts) {
    const at = m => p - m * 6e4;
    for (const [a, b] of [[15.5, 13], [10.5, 8.5]]) if (now < at(a) || (now < at(b) && !(last >= at(a)))) c.push(Math.max(now, at(a), free));
    if (now < at(1.5)) { const t = Math.max(now, at(6.5), free); if (t < at(1.5)) c.push(t); }
  }
  return c.length ? Math.min(...c) : null;
}
export function pickBoard(r, now = Date.now()) {
  const s = (r.snaps || []).filter(x => Object.keys(x.odds?.win || {}).length).sort((a, b) => (a.at || Infinity) - (b.at || Infinity)), t = postMs(r);
  if (!s.length) return { state: 'wait', last: null, board: null, snaps: s };
  const last = s.at(-1), left = x => (t - x.at) / 6e4, win = t ? s.filter(x => x.at && left(x) >= 3 && left(x) <= 15) : [];
  const near = [...win].sort((a, b) => Math.abs(left(a) - 5) - Math.abs(left(b) - 5) || b.at - a.at)[0];
  const done = near && (left(near) <= 7 || now > t - 3 * 6e4) ? near : !last.at ? last : null, board = done || last;
  return { state: done ? 'done' : 'live', board, last, base: board.at ? s.find(x => x.at && x.at < board.at) || null : null, snaps: s, late: !done && !!t && !!board.at && left(board) < 3 };
}
export function raceView(r, now = Date.now(), model = MODEL) {
  const b = pickBoard(r, now), n = Object.values(r.entries || {}).filter(e => !/取消|除外/.test(e.out || '')).length || r.field || 0, t = postMs(r);
  const placed = Object.values(r.entries || {}).filter(e => e.place >= 1).sort((x, y) => x.place - y.place || x.no - y.no);
  const v = { id: r.id, venue: r.venue, date: r.date, no: r.no, post: r.post, name: r.name, dist: r.dist, going: r.going, weather: r.weather, corner: r.corner || null, runners: n, target: n >= MIN_FIELD, state: n ? b.state : 'wait', left: t ? Math.ceil((t - now) / 6e4) : null, added: !!r.added && !r.call, own: !!r.added?.own && !r.call, at: b.board?.at || null, lastAt: b.last?.at || null, late: b.late,
    call: r.call && !r.call.none ? r.call : null, axisCall: r.call?.axis || null, fixedAt: r.call?.fixed_at ? Date.parse(r.call.fixed_at) : null, result: placed.length >= 3 ? { rows: placed, pays: r.pays || null, pay: r.pay || null } : null };
  if (!b.board || !n) return { ...v, state: 'wait' };
  const all = toHorses(r, b.board.odds), hs = runners(all); if (hs.length < 3) return { ...v, state: 'wait' };
  const big = v.target && hs.length >= MIN_FIELD, kept = r.call && !r.call.none && (r.call.rule || 0) < RULE, ps = big ? chances(all, b.board.odds, kept && model.axis?.old ? { ...model, axis: { w: model.axis.old } } : model) : null;   // 前の決まりで固定した結論は、前の決まりのまま見せる
  const latest = toHorses(r, b.last.odds), f = faults(latest), j = big ? judge(all, b.board.odds, b.base?.odds?.win, model, ps && !kept ? new Map(ps.map(x => [x.no, x.p])) : null) : null, m = j?.main;
  const mats = j?.mats || materials(all, b.base?.odds?.win, pulls(all, b.board.odds, model), model);
  return { ...v, runners: hs.length, target: v.target && hs.length >= MIN_FIELD, shape: shape(hs, model), odds: f, final: !b.last.at || (t && b.last.at > t), out: latest.filter(h => h.scratched), map: hs.length >= MIN_FIELD ? frameGaps(all, b.board.odds.waku, model).frames : [], board: Object.keys(b.board.odds.waku || {}).length > 0, axis: axisOf(all, b.board.odds, model, ps), ps, judge: j, level: v.target && hs.length >= MIN_FIELD ? v.call?.level || j?.level || null : 'off', risk: hs.length < MIN_FIELD ? [] : risky(all, b.board.odds.waku, model), cold: hs.length < MIN_FIELD ? [] : risky(all, b.board.odds.waku, model, true).map(h => h.no), spot: m ? place(all, m.pick.no) : null, lead: m && b.base ? { ...lead(b.base.odds, b.board.odds, all, m.waku, model), from: b.base.at } : null, mats, buys: model.pullHot == null || hs.length < MIN_FIELD ? [] : mats.filter(h => h.pull >= model.pullHot).sort((a, b) => b.pull - a.pull), snaps: b.snaps };
}
// 読み込んだZIPの中身を手元のレースに重ねる
export function mergeInto(db, z) {
  for (const [id, x] of Object.entries(z.races)) {
    const r = db[id] ||= { id, venue: x.venue, date: x.date, no: x.no, snaps: [] };
    for (const k of ['post', 'name', 'dist', 'going', 'weather', 'field', 'pay', 'pays', 'winPay', 'wakuPay', 'turn', 'corner', 'corners']) if (x[k] != null && x[k] !== '') r[k] = x[k];
    if (x.entries) r.entries = { ...r.entries, ...x.entries };
    if (x.odds && Object.keys(x.odds.win).length) {
      const at = z.scope === 'monthly' ? null : z.stamp;
      r.snaps = r.snaps.filter(s => s.at !== at); r.snaps.push({ at, odds: x.odds });
      if (r.snaps.length > 12) r.snaps = [r.snaps[0], ...r.snaps.slice(-11)];
    }
  }
  return db;
}
// 検証用：日付順に、いちばん新しい（月次なら確定）オッズで1行にする
export const rowsFrom = db => Object.values(db).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1).map(r => toRow({ ...r, odds: r.snaps.at(-1)?.odds }));
