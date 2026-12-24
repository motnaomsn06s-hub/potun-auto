// 画面の確認用：保存済みの1日分（オッズ・着順・近走）をログに出す
import { gzipSync } from 'node:zlib'; import { load } from './load.mjs'; import { runsOf } from '../form.mjs';
const all = load(), day = '2026-12-23', out = [];
for (const r of all.filter(x => x.date === day)) { const names = new Set(Object.values(r.entries).map(e => e.name)), hist = {}; for (const q of all.filter(x => x.date < day).sort((x, y) => x.date < y.date ? 1 : -1)) for (const [n, x] of runsOf(q)) if (names.has(n) && (hist[n] ||= []).length < 8) hist[n].push(x); const { horses, waku, um, wide, ...z } = r; out.push({ ...z, hist }); }
(await import('node:fs')).writeFileSync('/tmp/day.json', JSON.stringify(out)); console.log(day, out.length); if (!process.env.QUIET) { const b = gzipSync(JSON.stringify(out)).toString('base64'); for (let i = 0; i < b.length; i += 4000) console.log('B64 ' + b.slice(i, i + 4000)); }
