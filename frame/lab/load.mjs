// 研究用：保存済みの月を読み、画面と同じ形の行にする（公式にも本番にも取りに行かない）
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { toHorses } from '../nar.mjs';
import { mergeInto } from '../view.mjs';
export function load(dir = process.env.KEEP || 'keep') {
  const db = {}, best = {}; for (const f of readdirSync(dir).sort()) { const m = /^(\d{4}-\d\d)-([RO])(\d*)\.json\.gz$/.exec(f); if (m) { const k = m[1] + m[2]; if (!best[k] || +m[3] > best[k].v) best[k] = { v: +m[3], f }; } }
  for (const k of Object.keys(best).sort()) { const z = JSON.parse(gunzipSync(readFileSync(`${dir}/${best[k].f}`))); z.scope = 'monthly'; for (const r of Object.values(z.races)) if (r.odds?.umaren) { r.odds.um = r.odds.umaren; delete r.odds.umaren; delete r.odds.wakutan; } mergeInto(db, z); }
  return Object.values(db).filter(r => r.entries).map(r => { const o = r.snaps.at(-1)?.odds; return { ...r, horses: toHorses(r, o), waku: o?.waku, um: o?.um, wide: o?.wide }; });
}
