// 新しい計算で集計を作り直す（保存済みの月だけ。公式には行かない）
process.on('unhandledRejection', e => { console.log('文字 誤り', e); process.exit(1); });
import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
const sh = (c, env = {}) => execSync(c, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28, env: { ...process.env, ...env } }).toString();
sh('git fetch -q --depth 1 origin frame-review && git worktree add -q -f /tmp/app FETCH_HEAD && git fetch -q --depth 1 origin frame-report && git show FETCH_HEAD:report.json > /tmp/rep.json'); const old = JSON.parse(readFileSync('/tmp/rep.json'));
console.log('文字 前', JSON.stringify(old.model.axis), old.madeAt, old.next.n, JSON.stringify(old.next.axis.a.core).slice(0, 200)); const t = Date.now(); sh(`node /tmp/app/frame/scripts/verify-monthly.mjs /tmp/new.json`, { FRAME_KEEP: process.cwd() + '/keep', FRAME_OFFLINE: '1', FRAME_OLD: JSON.stringify(old.model.axis.w) });
const n = JSON.parse(readFileSync('/tmp/new.json')), S = x => `${x.n}R ${x.hit}% 回${x.back} +${x.plus}/-${x.minus}`, x = n.next.axis; console.log('文字 秒', (Date.now() - t) / 1000, n.next.n, n.next.from, n.next.to);
for (const s of ['a', 'b']) console.log('文字 軸', s, '前の式', S(x[s].old), '新', S(x[s].core), '1番人気', x[s].fav.hit, x[s].fav.back, '段階', JSON.stringify(Object.fromEntries(Object.entries(x[s].grades).map(([k, v]) => [k, [v.n, v.hit, v.say, v.back]]))), '90+', JSON.stringify([x[s].top.n, x[s].top.hit]));
console.log('文字 重み', JSON.stringify(n.model.axis)); console.log('文字 指数', JSON.stringify(n.next.form.score), JSON.stringify(n.next.form.power), '前の指数の材料', JSON.stringify(n.next.form.w));
for (const k of ['types', 'gaps', 'levels', 'venues']) console.log('文字', k, n.next[k].map((y, i) => `${y.label} ${y.all.n}R ${old.next[k][i].all.hit}→${y.all.hit}%(目安${y.all.base}) 回${old.next[k][i].all.back}→${y.all.back} ${y.verdict}`).join(' / ')); console.log('文字 試験', Object.entries(n.next.tests).map(([k, v]) => k + ':' + old.next.tests[k]?.verdict + '→' + v.verdict).join(' '), JSON.stringify(n.next.tests.pick.all));
const b = gzipSync(JSON.stringify(n), { level: 9 }).toString('base64'); for (let i = 0; i < b.length; i += 8000) console.log('PNG report4 ' + b.slice(i, i + 8000)); await new Promise(r => process.stdout.write('\n', r));
// 2回目：中央所属の軸の数も入れる
