// 南関の過去レースで検証する。公式の月次ZIP（レース情報・オッズ情報）を1回ずつ取り、結果を report.json に書く。
//   node frame/scripts/verify-monthly.mjs 出力先.json [開始 2026-03]
// 公式の決まり：プログラムで取ってよいのはデータダウンロードだけ、月次は1日1回まで。だから1ファイル1回、間も2分以上あける。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readZip, toHorses } from '../nar.mjs';
import { mergeInto, rowsFrom } from '../view.mjs';
import { runReport } from '../verify.mjs';
import { evolveReport } from '../evolve.mjs';
import { runsOf } from '../form.mjs';
const BASE = 'https://www.keiba.go.jp/KeibaWeb/DataDownload/', WAIT = 130_000, out = process.argv[2] || 'report.json', from = process.argv[3] || '2025-07', ODDS_FROM = '2026-03';   // 枠連を含むオッズは2026年3月から。その前は近走用にレース情報だけ
const now = new Date(Date.now() + 9 * 36e5), months = [];
for (let [y, m] = from.split('-').map(Number); y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth() + 1); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
// 取った月は南関の行だけにして KEEP に残し、2回目からは公式に取りに行かない（今月分だけは日が変わったら取り直す）
const KEEP = process.env.FRAME_KEEP || '', today = now.toISOString().slice(0, 10), kept = (y, m, k) => `${KEEP}/${y}-${String(m).padStart(2, '0')}-${k}.json.gz`; if (KEEP) mkdirSync(KEEP, { recursive: true });
const db = {}, notes = []; let first = true;
const old = (y, m) => `${y}-${String(m).padStart(2, '0')}` < ODDS_FROM;
for (const [y, m] of months) for (const path of old(y, m) ? ['RaceDataDownload'] : ['RaceDataDownload', 'OddsDataDownload']) {
  const file = KEEP && kept(y, m, path[0] + '2'), have = file && existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file))) : null, past = y < now.getUTCFullYear() || m < now.getUTCMonth() + 1;
  if (have && (have.on === today || (past && have.on.slice(0, 7) > `${y}-${String(m).padStart(2, '0')}`))) { mergeInto(db, have); console.log(y, m, path, Object.keys(have.races).length + 'レース（保存済み）'); continue; }
  const v1 = KEEP && kept(y, m, path[0]); if (v1 && existsSync(v1) && JSON.parse(gunzipSync(readFileSync(v1))).on === today) { console.log('::error::この月は今日もう取っています。公式の決まり（1日1回）なので、日付が変わってから動かしてください'); process.exit(1); }
  if (!first) await new Promise(r => setTimeout(r, WAIT)); first = false;
  const url = `${BASE}${path}?type=monthly&k_year=${y}&k_month=${m}`;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'FrameScope/1.0 (potun-auto; personal use)' }, signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const z = await readZip(new Uint8Array(await r.arrayBuffer()), ''); z.scope = 'monthly'; z.on = today; if (file) writeFileSync(file, gzipSync(JSON.stringify(z))); mergeInto(db, z);
    console.log(y, m, path, Object.keys(z.races).length + 'レース', z.bets.join(','), z.names.join('/'));
    if (path[0] === 'O' && Object.keys(z.races).length && !z.bets.includes('waku')) notes.push(`${y}年${m}月のオッズに枠連がありません`);
  } catch (e) {
    notes.push(`${y}年${m}月 ${path}：${e.message}`); console.log('::warning::' + notes.at(-1));
    if (/HTTP (403|429)/.test(e.message)) { console.log('::error::公式に断られたので、ここで止めます'); process.exit(1); }
  }
}
const all = Object.values(db).filter(r => r.entries), rows = rowsFrom(db).filter(r => r.waku), rep = runReport(rows);
const full = all.map(r => { const o = r.snaps.at(-1)?.odds; return { ...r, horses: toHorses(r, o), waku: o?.waku, um: o?.um, wide: o?.wide }; }), odd = all.find(r => r.snaps.length && r.pay);
const next = evolveReport(full, rep.model);
console.log('レース', all.length, 'オッズあり', all.filter(r => r.snaps.length).length, ...['waku', 'um', 'wide'].flatMap(k => [k, all.filter(r => Object.keys(r.snaps.at(-1)?.odds[k] || {}).length).length]), '払戻あり', all.filter(r => r.pay).length, 'コーナーあり', all.filter(r => r.corners?.length).length, '成績の欄', JSON.stringify(next.rec));
if (process.env.FRAME_SHOW && db[process.env.FRAME_SHOW]) console.log('SHOW ' + JSON.stringify({ ...db[process.env.FRAME_SHOW], hist: Object.fromEntries(Object.values(db[process.env.FRAME_SHOW].entries).map(e => [e.name, all.filter(r => r.date < db[process.env.FRAME_SHOW].date && r.entries && Object.values(r.entries).some(x => x.name === e.name)).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5).flatMap(r => runsOf(r).filter(([n]) => n === e.name).map(([, x]) => x))])) }));
if (odd) console.log('例', odd.id, JSON.stringify({ pays: odd.pays, corners: odd.corners, entry: Object.values(odd.entries)[0], win: odd.snaps.at(-1).odds.win }));
writeFileSync(out, JSON.stringify({ ...rep, model: next.model, next, notes, races: rows.length, madeAt: new Date().toISOString() }, null, 1));
const { jockeys, ...form } = next.form || {}; console.log(JSON.stringify({ ...rep, next: { ...next, form } }, null, 1)); if (!rep.a) process.exit(1);
