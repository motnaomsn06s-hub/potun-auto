// 南関の過去レースで検証する。公式の月次ZIP（レース情報・オッズ情報）を1回ずつ取り、結果を report.json に書く。
//   node frame/scripts/verify-monthly.mjs 出力先.json [開始 2026-03]
// 公式の決まり：プログラムで取ってよいのはデータダウンロードだけ、月次は1日1回まで。だから1ファイル1回、間も2分以上あける。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readZip, toHorses } from '../nar.mjs';
import { mergeInto, rowsFrom } from '../view.mjs';
import { runReport } from '../verify.mjs';
import { evolveReport } from '../evolve.mjs';
import { axisReport } from '../axis.mjs';
import { runsOf } from '../form.mjs';
const BASE = 'https://www.keiba.go.jp/KeibaWeb/DataDownload/', WAIT = 130_000, out = process.argv[2] || 'report.json', from = process.argv[3] || '2025-07', ODDS_FROM = '2026-03';   // 枠連を含むオッズは2026年3月から。その前は近走用にレース情報だけ
const now = new Date(Date.now() + 9 * 36e5), months = [];
for (let [y, m] = from.split('-').map(Number); y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth() + 1); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
// 取った月は南関の行だけにして KEEP に残し、2回目からは公式に取りに行かない（今月分だけは日が変わったら取り直す）
const KEEP = process.env.FRAME_KEEP || '', today = now.toISOString().slice(0, 10), kept = (y, m, k) => `${KEEP}/${y}-${String(m).padStart(2, '0')}-${k}.json.gz`; if (KEEP) mkdirSync(KEEP, { recursive: true });
const OFFLINE = process.env.FRAME_OFFLINE === '1', tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - 9 * 36e5 + 180_000;   // OFFLINE：保存済みだけで計算し、公式には行かない
const todo = [], db = {}, notes = []; let first = true;
const old = (y, m) => `${y}-${String(m).padStart(2, '0')}` < ODDS_FROM;
const list = months.flatMap(([y, m]) => (old(y, m) ? ['RaceDataDownload'] : ['RaceDataDownload', 'OddsDataDownload']).map(path => ({ y, m, path })));
const load = f => f && existsSync(f) ? JSON.parse(gunzipSync(readFileSync(f))) : null, v1of = z => { for (const r of Object.values(z.races)) if (r.odds) { const { umaren, wakutan, ...o } = r.odds; r.odds = { ...o, ...(umaren ? { um: umaren } : {}) }; } return z; };
for (const x of list) {
  const { y, m, path } = x, month = `${y}-${String(m).padStart(2, '0')}`; x.file = KEEP && kept(y, m, path[0] + '2');
  const have = load(x.file), past = month < today.slice(0, 7), v1 = load(KEEP && kept(y, m, path[0])), say = z => console.log(y, m, path, Object.keys(z.races).length + 'レース（保存済み）');
  if (have && (have.on === today || (past && have.on.slice(0, 7) > month))) { mergeInto(db, have); say(have); }
  else if (OFFLINE) { if (v1 || have) { const z = have || v1of(v1); mergeInto(db, z); say(z); } }
  else todo.push({ ...x, late: v1?.on === today });               // 今日もう取った月は、日付が変わるまで待つ（月次は1日1回まで）
}
for (const { y, m, path, file, late } of todo.sort((a, b) => a.late - b.late)) {
  if (late && Date.now() < tomorrow) { console.log('日付が変わるまで待ちます'); await new Promise(r => setTimeout(r, tomorrow - Date.now())); }
  if (!first) await new Promise(r => setTimeout(r, WAIT)); first = false;
  const url = `${BASE}${path}?type=monthly&k_year=${y}&k_month=${m}`, on = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'FrameScope/1.0 (potun-auto; personal use)' }, signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const z = await readZip(new Uint8Array(await r.arrayBuffer()), ''); z.scope = 'monthly'; z.on = on; if (file) writeFileSync(file, gzipSync(JSON.stringify(z))); mergeInto(db, z);
    console.log(y, m, path, Object.keys(z.races).length + 'レース', z.bets.join(','), z.names.join('/'));
    if (path[0] === 'O' && Object.keys(z.races).length && !z.bets.includes('waku')) notes.push(`${y}年${m}月のオッズに枠連がありません`);
  } catch (e) {
    notes.push(`${y}年${m}月 ${path}：${e.message}`); console.log('::warning::' + notes.at(-1));
    if (/HTTP (403|429)/.test(e.message)) { console.log('::error::公式に断られたので、ここで止めます'); process.exit(1); }
  }
}
const all = Object.values(db).filter(r => r.entries), rows = rowsFrom(db).filter(r => r.waku), rep = runReport(rows);
const full = all.map(r => { const o = r.snaps.at(-1)?.odds; return { ...r, horses: toHorses(r, o), waku: o?.waku, um: o?.um, wide: o?.wide }; }), odd = all.find(r => r.snaps.length && r.pay);
const next = evolveReport(full, rep.model), ax = axisReport(full, rep.model); if (ax) { next.axis = ax; if (next.model) next.model.axis = { w: ax.w }; }
console.log('レース', all.length, 'オッズあり', all.filter(r => r.snaps.length).length, ...['waku', 'um', 'wide'].flatMap(k => [k, all.filter(r => Object.keys(r.snaps.at(-1)?.odds[k] || {}).length).length]), '払戻あり', all.filter(r => r.pay).length, 'コーナーあり', all.filter(r => r.corners?.length).length, '成績の欄', JSON.stringify(next.rec));
// 画像づくり用：頭がそろうレース（例 20261203-大井）の中身と、その日より前の近走をログに出す
if (process.env.FRAME_SHOW) for (const r of all.filter(x => x.id.startsWith(process.env.FRAME_SHOW))) {
  const names = new Set(Object.values(r.entries).map(e => e.name)), hist = {}; for (const q of all.filter(x => x.date < r.date).sort((x, y) => x.date < y.date ? 1 : -1)) for (const [n, x] of runsOf(q)) if (names.has(n) && (hist[n] ||= []).length < 8) hist[n].push(x);
  console.log('SHOW ' + JSON.stringify({ ...r, hist }));
}
if (odd) console.log('例', odd.id, JSON.stringify({ pays: odd.pays, corners: odd.corners, entry: Object.values(odd.entries)[0], win: odd.snaps.at(-1).odds.win }));
writeFileSync(out, JSON.stringify({ ...rep, model: next.model, next, notes, races: rows.length, madeAt: new Date().toISOString() }, null, 1));
const { jockeys, ...form } = next.form || {}; console.log(JSON.stringify({ ...rep, next: { ...next, form } }, null, 1)); if (!rep.a) process.exit(1);
