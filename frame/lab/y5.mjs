// 今日（12/25）の出馬表で、展開予測と指数の材料が足りるかを見る（保存済みの月だけ）
import { load } from './load.mjs'; import { runsOf, features } from '../form.mjs';
const all = load(), day = '2026-12-25', rs = all.filter(r => r.date === day), names = new Set(rs.flatMap(r => Object.values(r.entries).map(e => e.name))), hist = {};
for (const q of all.filter(x => x.date < day)) for (const [n, x] of runsOf(q)) if (names.has(n)) (hist[n] ||= []).push(x);
for (const r of rs.sort((a, b) => a.id < b.id ? -1 : 1)) { const f = features(r, hist), k = f.filter(x => x.last != null).length; console.log('文字', r.id, r.name, `${f.length}頭`, `近走あり${k}`, k < Math.max(4, f.length * .5) ? '図なし' : '図あり', f.length >= 11 ? '枠' : f.length >= 9 ? '軸だけ' : '対象外'); }
