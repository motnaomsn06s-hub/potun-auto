// 転入馬と中央所属の馬の見せ方（純粋関数）。どこの馬かはサーバーが entries[馬番].mv に入れる（frame_feed.py の moved）
// w＝所属（いまも中央の馬）・中央・他地区・休み明け、n＝南関での近走の数。ふつうの南関の馬には mv がない
export const isFirst = e => !!e?.mv && e.mv.n === 0 && e.mv.w !== '所属';            // 南関が初めてか久しぶり。近走の材料がない
export const tagOf = e => { const m = e?.mv; return !m ? '' : m.w === '所属' ? '中央所属' : m.w === '休み明け' ? '久しぶり' : m.n ? `転入${m.n + 1}戦目` : '転入初戦'; };
export const textOf = e => { const m = e?.mv; return !m ? '' : m.w === '所属' ? `中央所属・南関の近走は${m.n ? m.n + '走' : 'なし'}` : m.w === '休み明け' ? '南関は久しぶりで、1年ほど走っていません' : `${m.w}から転入・南関は${m.n ? m.n + 1 + '戦目' : '初めて'}`; };
export const movers = r => Object.values(r?.entries || {}).filter(e => e.mv && !/取消|除外/.test(e.out || '')).sort((a, b) => a.no - b.no);
// 一覧の1行。中央所属と、南関が初めてか久しぶりの馬だけ
export const lineOf = r => { const q = movers(r), f = w => q.filter(w).map(e => e.no), a = f(e => e.mv.w === '所属'), b = f(isFirst); return [a.length ? `中央所属 ${a.join('・')}番` : '', b.length ? `南関の近走なし ${b.join('・')}番` : ''].filter(Boolean).join('　'); };
// 過去の数え直し（2026年3月〜12月の南関、11頭以上のレース。見込みは確定した単勝オッズなどから）
export const PAST = { risk: { n: 97, hit: 56, want: 57 } };
export const noteOf = r => { const q = movers(r), first = q.some(isFirst); return `指数と展開予測に入っているのは、南関での走りだけです。中央や他地区での走りは入っていません。${first || q.some(e => e.mv.w === '所属') ? `そのままだと指数が低く出すぎるので、南関の近走がない馬と中央所属の馬は上げて計算しています。` : ''}`; };
export const riskNote = (r, nos) => { const q = movers(r).filter(e => isFirst(e) && nos.includes(e.no)); return q.length ? `${q.map(e => e.no + '番').join('・')}も枠連では売れていませんが、南関の近走がない馬には「注意」を付けていません。過去${PAST.risk.n}頭で3着内${PAST.risk.hit}%と、見込みの${PAST.risk.want}%どおりに来ていたためです。` : ''; };
// q は集計の中の、中央所属の馬が軸だったレース。見込みより来ていないときだけ知らせる
export const axisNote = (e, q) => e?.mv?.w === '所属' && q?.n >= 20 && q.hit < q.say - 3 ? `中央所属の馬が軸のときは、過去${q.n}レースで3着内${Math.round(q.n * q.hit / 100)}回。見込みは${Math.round(q.n * q.say / 100)}回ほどでした` : '';
export const TITLE = '転入馬と中央所属の馬';
export const sheetNote = (e, ab) => !e?.mv ? '' : `${textOf(e)}。能力指数に入っているのは、南関での走りだけです。${ab && !ab.runs.length && !ab.from && !ab.away?.length && /中央|所属/.test(e.mv.w) ? '中央での最近の成績も手元にありません。' : ''}`;
export const ABILITY = '南関の近走がない転入馬と中央所属の馬は、中央のダートでの近走から出して「中央」の印を付けます。';
