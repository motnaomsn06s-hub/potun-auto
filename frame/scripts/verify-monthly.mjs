// 南関の過去レースで検証する。公式の月次ZIP（レース情報・オッズ情報）を1回ずつ取り、結果を report.json に書く。
//   node frame/scripts/verify-monthly.mjs 出力先.json [開始 2026-03]
// 公式の決まり：プログラムで取ってよいのはデータダウンロードだけ、月次は1日1回まで。だから1ファイル1回、間も2分以上あける。
import { writeFileSync } from 'node:fs';
import { readZip } from '../nar.mjs';
import { mergeInto, rowsFrom } from '../view.mjs';
import { runReport } from '../verify.mjs';
const BASE = 'https://www.keiba.go.jp/KeibaWeb/DataDownload/', WAIT = 130_000, out = process.argv[2] || 'report.json', from = process.argv[3] || '2026-03';
const now = new Date(Date.now() + 9 * 36e5), months = [];
for (let [y, m] = from.split('-').map(Number); y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth() + 1); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
const db = {}, notes = []; let first = true;
for (const [y, m] of months) for (const path of ['RaceDataDownload', 'OddsDataDownload']) {
  if (!first) await new Promise(r => setTimeout(r, WAIT)); first = false;
  const url = `${BASE}${path}?type=monthly&k_year=${y}&k_month=${m}`;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'FrameScope/1.0 (potun-auto; personal use)' }, signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const z = await readZip(new Uint8Array(await r.arrayBuffer()), ''); z.scope = 'monthly'; mergeInto(db, z);
    console.log(y, m, path, Object.keys(z.races).length + 'レース', z.bets.join(','));
    if (path[0] === 'O' && Object.keys(z.races).length && !z.bets.includes('waku')) notes.push(`${y}年${m}月のオッズに枠連がありません`);
  } catch (e) {
    notes.push(`${y}年${m}月 ${path}：${e.message}`); console.log('::warning::' + notes.at(-1));
    if (/HTTP (403|429)/.test(e.message)) { console.log('::error::公式に断られたので、ここで止めます'); process.exit(1); }
  }
}
const rows = rowsFrom(db), rep = runReport(rows);
writeFileSync(out, JSON.stringify({ ...rep, notes, races: rows.length, madeAt: new Date().toISOString() }, null, 1));
console.log(JSON.stringify(rep, null, 1)); if (!rep.a) process.exit(1);
