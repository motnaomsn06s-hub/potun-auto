// 南関の過去レースで検証する。公式の月次ZIP（レース情報・オッズ情報）を1回ずつ取り、結果を report.json に書く。
//   node frame/scripts/verify-monthly.mjs 出力先.json [開始 2026-03]
// 公式の決まり：プログラムで取ってよいのはデータダウンロードだけ、月次は1日1回まで。だから1ファイル1回、間も2分以上あける。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readZip } from '../nar.mjs';
import { mergeInto, rowsFrom } from '../view.mjs';
import { runReport } from '../verify.mjs';
import { patternReport } from '../patterns.mjs';
const BASE = 'https://www.keiba.go.jp/KeibaWeb/DataDownload/', WAIT = 130_000, out = process.argv[2] || 'report.json', from = process.argv[3] || '2026-03';
const now = new Date(Date.now() + 9 * 36e5), months = [];
for (let [y, m] = from.split('-').map(Number); y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth() + 1); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
// 取った月は南関の行だけにして KEEP に残し、2回目からは公式に取りに行かない（今月分だけは日が変わったら取り直す）
const KEEP = process.env.FRAME_KEEP || '', today = now.toISOString().slice(0, 10), kept = (y, m, k) => `${KEEP}/${y}-${String(m).padStart(2, '0')}-${k}.json.gz`; if (KEEP) mkdirSync(KEEP, { recursive: true });
const db = {}, notes = []; let first = true;
for (const [y, m] of months) for (const path of ['RaceDataDownload', 'OddsDataDownload']) {
  const file = KEEP && kept(y, m, path[0]), old = file && existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file))) : null, past = y < now.getUTCFullYear() || m < now.getUTCMonth() + 1;
  if (old && (old.on === today || (past && old.on.slice(0, 7) > `${y}-${String(m).padStart(2, '0')}`))) { mergeInto(db, old); console.log(y, m, path, Object.keys(old.races).length + 'レース（保存済み）'); continue; }
  if (!first) await new Promise(r => setTimeout(r, WAIT)); first = false;
  const url = `${BASE}${path}?type=monthly&k_year=${y}&k_month=${m}`;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'FrameScope/1.0 (potun-auto; personal use)' }, signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const z = await readZip(new Uint8Array(await r.arrayBuffer()), '', true); z.scope = 'monthly'; z.on = today; if (file) writeFileSync(file, gzipSync(JSON.stringify(z))); mergeInto(db, z);
    console.log(y, m, path, Object.keys(z.races).length + 'レース', z.bets.join(','));
    if (path[0] === 'O' && Object.keys(z.races).length && !z.bets.includes('waku')) notes.push(`${y}年${m}月のオッズに枠連がありません`);
  } catch (e) {
    notes.push(`${y}年${m}月 ${path}：${e.message}`); console.log('::warning::' + notes.at(-1));
    if (/HTTP (403|429)/.test(e.message)) { console.log('::error::公式に断られたので、ここで止めます'); process.exit(1); }
  }
}
const rows = rowsFrom(db), rep = { ...runReport(rows), patterns: patternReport(rows) }, any = Object.values(db), odd = any.find(r => r.snaps.length && r.pay);
console.log('レース', any.length, 'オッズあり', any.filter(r => r.snaps.length).length, '枠連あり', any.filter(r => Object.keys(r.snaps.at(-1)?.odds.waku || {}).length).length, '払戻あり', any.filter(r => r.pay).length, '出馬表あり', any.filter(r => r.entries).length, '4角あり', any.filter(r => r.corner).length);
if (process.env.FRAME_SHOW && db[process.env.FRAME_SHOW]) console.log('SHOW ' + JSON.stringify(db[process.env.FRAME_SHOW]));
if (odd) console.log('例', odd.id, JSON.stringify({ pays: odd.pays, corner: odd.corner, entry: odd.entries && Object.values(odd.entries)[0], win: odd.snaps.at(-1).odds.win, waku: odd.snaps.at(-1).odds.waku }));
writeFileSync(out, JSON.stringify({ ...rep, notes, races: rows.length, madeAt: new Date().toISOString() }, null, 1));
console.log(JSON.stringify(rep, null, 1)); if (!rep.a) process.exit(1);
