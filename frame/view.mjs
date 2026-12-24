// 1レースを画面用にまとめる（純粋関数）。サーバー版も単体版も同じものを使う
import { toHorses, toRow } from './nar.mjs';
import { runners, winProbs, top3Probs, frameGaps } from './frame.mjs';
import { faults } from './dansou.mjs';
import { MODEL } from './model.mjs';

export const LIMIT_MIN = 2, MOVE = 0.1;                    // 判定に使うのは発走2分前まで
export const postMs = r => r.post ? Date.parse(`${r.date}T${r.post}:00+09:00`) : null;
// 判定に使うオッズ：発走2分前までで一番新しいもの。なければ手元にあるもの（締切後・確定なら late）
export function pickSnap(r) {
  const s = [...(r.snaps || [])].filter(x => Object.keys(x.odds?.win || {}).length).sort((a, b) => (a.at || Infinity) - (b.at || Infinity)), t = postMs(r);
  if (!s.length) return null;
  const ok = t ? s.filter(x => x.at && x.at <= t - LIMIT_MIN * 6e4) : [], now = ok.at(-1) || s.at(-1);
  return { ...now, late: !ok.length, base: s[0] !== now && s[0].at ? s[0] : null };
}
export const ROUGH = [{ key: 'A', label: '堅い', lines: '3本以上', ok: n => n >= 3 }, { key: 'B', label: '中荒れ', lines: '2本', ok: n => n === 2 }, { key: 'C', label: '荒れ', lines: '0〜1本', ok: n => n <= 1 }];

export function raceView(r, model = MODEL) {
  const snap = pickSnap(r), head = { id: r.id, venue: r.venue, date: r.date, no: r.no, post: r.post, name: r.name, dist: r.dist, going: r.going, field: r.field };
  if (!snap) return { ...head, state: 'wait' };
  const all = toHorses(r, snap.odds), hs = runners(all);
  if (hs.length < 3) return { ...head, state: Object.keys(r.entries || {}).length ? 'wait' : 'noentry' };
  const f = faults(all), t3 = new Map(top3Probs(winProbs(hs), ...model.top3).map((p, i) => [hs[i].no, p])), g = frameGaps(all, snap.odds.waku, model), Z = new Map(g.frames.map(x => [x.waku, x]));
  const horses = f.horses.map(h => {
    const b = snap.base?.odds?.win?.[h.no], fr = Z.get(h.waku);
    return { ...h, top3: t3.get(h.no) ?? null, sign: fr?.sign || null, lead: fr?.horses[0] === h.no, move: b ? h.win <= b * (1 - MOVE) ? 'down' : h.win >= b * (1 + MOVE) ? 'up' : null : null };
  });
  const by = new Map(horses.map(h => [h.no, h]));
  const watch = g.frames.filter(x => x.sign === 'up').map(x => ({ waku: x.waku, ratio: x.ratio, horse: by.get(x.horses[0]), mates: x.horses.slice(1).map(n => by.get(n)) })).sort((a, b) => b.ratio - a.ratio);
  const weak = g.frames.filter(x => x.sign === 'down' && by.get(x.horses[0]).rank <= 3).map(x => ({ waku: x.waku, ratio: x.ratio, horse: by.get(x.horses[0]) }));
  const placed = Object.values(r.entries || {}).filter(e => e.place >= 1).sort((a, b) => a.place - b.place || a.no - b.no);
  return { ...head, state: 'ok', at: snap.at || null, late: snap.late, runners: hs.length, horses, lines: f.lines, groups: f.groups, rough: hs.length >= 5 ? { ...ROUGH.find(x => x.ok(f.top)), ok: undefined, count: f.top } : null,
    gaps: g, axis: horses.reduce((a, h) => h.top3 > a.top3 ? h : a), places: hs.length >= 8 ? 3 : 2, watch, weak, out: all.filter(h => h.scratched),
    result: placed.length >= 3 ? { rows: placed, pay: r.pay || null, winPay: r.winPay || null, wakuPay: r.wakuPay || null } : null };
}
// 読み込んだZIPの中身を手元のレースに重ねる
export function mergeInto(db, z) {
  for (const [id, x] of Object.entries(z.races)) {
    const r = db[id] ||= { id, venue: x.venue, date: x.date, no: x.no, snaps: [] };
    for (const k of ['post', 'name', 'dist', 'going', 'weather', 'field', 'pay', 'pays', 'winPay', 'wakuPay', 'turn', 'corner']) if (x[k] != null && x[k] !== '') r[k] = x[k];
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
