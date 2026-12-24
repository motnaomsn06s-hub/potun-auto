// 元の FRAME SCOPE の判定ルールの試験  node test_rules.mjs
import assert from 'node:assert/strict';
import { judge, typeOf, shape, frameRanks, materials, compare } from './frame/rules.mjs';
import { patternRows, patternReport } from './frame/patterns.mjs';
import { expectedFrames, runners } from './frame/frame.mjs';
// 12/3 大井10R（元のデザインに載っている実データの単勝・複勝）
const W = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 5, 7: 5, 8: 6, 9: 6, 10: 7, 11: 7, 12: 8, 13: 8 };
const H = [[5, 1.8, 1.1, 1.4], [3, 4.0, 1.4, 2.1], [11, 6.6, 1.6, 2.4], [12, 8.9, 1.7, 2.6], [13, 15.2, 3.2, 5.4], [10, 20.4, 2.2, 3.6], [8, 34.0, 2.7, 4.5], [2, 42.9, 3.8, 6.5], [7, 72.2, 9.7, 17.2], [4, 126.3, 24.3, 43.3], [1, 134.2, 11.6, 20.5], [9, 179.0, 30.0, 53.6], [6, 326.6, 60.7, 99.9]].map(([no, win, pmin, pmax]) => ({ no, waku: W[no], win, pmin, pmax }));
assert.deepEqual([typeOf([{ win: 8, rank: 4 }, { win: 15, rank: 5 }]), typeOf([{ win: 8, rank: 3 }, { win: 15, rank: 5 }]), typeOf([{ win: 8, rank: 2 }, { win: 15, rank: 5 }]), typeOf([{ win: 8, rank: 4 }, { win: 90, rank: 5 }]), typeOf([{ win: 8, rank: 4 }])], ['並び型', '中間型', '離れ型', '片極端型', '1頭枠']);
const s = shape(H); assert.equal(s.label, '一強'); assert.ok(s.upset > 0 && s.upset < 1); assert.ok(Math.abs(s.share.reduce((a, x) => a + x, 0) - 1) < 1e-9);
// 8枠だけ枠連でよく売れている盤面 → 枠連2位・単勝合計4位・乖離+2・並び型・12番が優勢（元のデザインと同じ結論）
const e = expectedFrames(runners(H), .65).pairs, board = Object.fromEntries(Object.entries(e).map(([k, v]) => [k, Math.round(10 * .75 / (v * (k.includes('8') ? 2.3 : 1))) / 10]));
const j = judge(H, board); assert.equal(j.main.waku, 8); assert.equal(j.main.rank, 2); assert.equal(j.main.winRank, 4); assert.equal(j.main.gap, 2); assert.equal(j.main.type, '並び型'); assert.equal(j.main.pick.no, 12);
assert.equal(j.frames.length, 8); assert.deepEqual(j.frames.map(f => f.rank), [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(j.frames.reduce((a, f) => a + f.gap, 0), 0); assert.equal(j.pairs[0].rank, 1); assert.ok(j.main.best >= 1 && j.main.times >= 1);
assert.equal(frameRanks(H, {}), null); assert.equal(judge(H, Object.fromEntries(Object.entries(board).slice(0, 5))), null);
const m = materials(H, { 12: 12, 13: 14 }), a = m.find(h => h.no === 12), b = m.find(h => h.no === 13); assert.ok(a.flow < 0 && b.flow > 0 && a.placeGap > 0); assert.deepEqual([compare(a, b).best.no, compare(a, b).known], [12, 5]);
// 成績の集計：馬の成績と払戻がそのまま数えられる
const races = Array.from({ length: 240 }, (_, i) => ({ id: String(i), date: i < 120 ? '2026-05-01' : '2026-11-01', waku: board, pay: i % 3 ? { 5: 110, 3: 150, 11: 170 } : { 5: 110, 3: 150, 12: 200 }, horses: H.map(h => ({ ...h, place: h.no === 5 ? 1 : h.no === 3 ? 2 : h.no === (i % 3 ? 11 : 12) ? 3 : 9 })) }));
assert.equal(patternRows(races).length, 240); const rep = patternReport(races), t = rep.types.find(x => x.label === '並び型'); assert.equal(t.all.n, 240); assert.equal(t.all.hit, 33.3); assert.equal(t.all.back, 66.7); assert.equal(rep.types.find(x => x.label === '離れ型').verdict, 'short');
assert.equal(patternRows([{ ...races[0], horses: races[0].horses.slice(0, 10) }]).length, 0);       // 11頭未満は対象外
console.log('判定ルール: すべて通過');
