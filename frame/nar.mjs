// 地方競馬公式「データダウンロード」のZIPを読む。南関4場と、使う賭式の行だけを残す。
// ブラウザでもNodeでも同じコードで動く（Node 20.12以上）。
export const VENUES = ['浦和', '船橋', '大井', '川崎'];
const MAX_ROW = 20000;

// ---- ZIP ----
export async function* zipEntries(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf), d = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let e = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (d.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw Error('ZIPファイルではありません');
  let p = d.getUint32(e + 16, true); const n = d.getUint16(e + 10, true);
  for (let k = 0; k < n; k++) {
    if (d.getUint32(p, true) !== 0x02014b50) throw Error('ZIPの中身を読めません');
    const flags = d.getUint16(p + 8, true), method = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), at = d.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (flags & 1) throw Error('パスワード付きのZIPは読めません');
    if (!/\.csv$/i.test(name) || size === 0xffffffff) continue;
    const start = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = new Blob([u.subarray(start, start + size)]).stream();
    if (method !== 0 && method !== 8) throw Error('対応していない圧縮形式です');
    yield { name: name.split('/').pop(), stream: method === 8 ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw };
  }
}
// 1行ずつ読む。月次のオッズは大きいので、全部を文字列にしない
export async function* lines(stream) {
  const rd = stream.getReader(); let dec = null, rest = '';
  for (;;) {
    const { value, done } = await rd.read();
    if (value) {
      if (!dec) dec = new TextDecoder(isUtf8(value) ? 'utf-8' : 'shift_jis');
      rest += dec.decode(value, { stream: true });
      const a = rest.split(/\r?\n/); rest = a.pop();
      if (rest.length > MAX_ROW) throw Error('CSVの行が長すぎます');
      yield* a;
    }
    if (done) { rest += dec ? dec.decode() : ''; if (rest) yield rest; return; }
  }
}
function isUtf8(b) {
  const s = b.subarray(0, 4096);
  try { new TextDecoder('utf-8', { fatal: true }).decode(s, { stream: true }); return true; } catch { return false; }
}
export function cells(line) {
  if (!line.includes('"')) return line.split(',').map(x => x.trim());
  const out = []; let v = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(v.trim()); v = ''; } else v += c;
  }
  out.push(v.trim()); return out;
}
const nfkc = s => (s || '').normalize('NFKC').replace(/^\uFEFF/, '').replace(/\s+/g, ' ').trim();
const n = s => { const t = nfkc(s).replace(/,/g, ''); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
export const pairKey = (a, b) => a <= b ? `${a}-${b}` : `${b}-${a}`;
const venueOf = s => VENUES.find(v => nfkc(s).startsWith(v)) || null;
const day = s => { const t = nfkc(s).replace(/\D/g, ''); return /^20\d{6}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : null; };
const hm = s => { const t = nfkc(s).replace(/\D/g, ''); return /^\d{3,4}$/.test(t) ? `${t.slice(0, -2).padStart(2, '0')}:${t.slice(-2)}` : null; };
export const raceId = (date, venue, no) => `${date.replaceAll('-', '')}-${venue}-${String(no).padStart(2, '0')}`;
export function betOf(s) {
  const t = nfkc(s).replace(/ /g, '');
  return /^単勝/.test(t) ? 'win' : /^複勝/.test(t) ? 'place' : /^枠(連|番連勝)?(複|複式)$|^枠連$/.test(t) ? 'waku' : /^馬(連|番連勝)?(複|複式)$|^馬連$/.test(t) ? 'um' : /^ワイド|^拡大馬(連|番連勝)?複?/.test(t) ? 'wide' : null;
}

// 見出しの名前で列を探す（列の並びが変わっても読める）
async function table(stream, need, onRow) {
  let head = null, kept = 0;
  for await (const line of lines(stream)) {
    if (!line) continue;
    if (!head) {
      const h = cells(line).map(x => nfkc(x).replace(/ /g, ''));
      const miss = need.filter(x => !h.includes(x)); if (miss.length) throw Error('公式ファイルの列が変わっています：' + miss.join('・'));
      head = Object.fromEntries(h.map((x, i) => [x, i])); continue;
    }
    if (!VENUES.some(v => line.startsWith(v) || line.startsWith('"' + v))) continue;
    const c = cells(line), get = k => k in head ? c[head[k]] : ''; const venue = venueOf(get('競馬場')), date = day(get('競走年月日')), no = n(get('レース番号'));
    if (!venue || !date || !(no >= 1 && no <= 12)) continue;
    kept++; onRow(raceId(date, venue, no), { venue, date, no }, get);
  }
  return kept;
}
const KEYS = ['競馬場', '競走年月日', 'レース番号'];

// ZIP1つ → { races:{id:{...}}, stamp, kinds, bets }
export const PAYS = [['単勝', ['単勝組番'], '単勝払戻金(円)', '単勝人気'], ...[1, 2, 3].map(i => ['複勝', ['複勝組番' + i], `複勝払戻金${i}(円)`, '複勝人気' + i]), ['枠連', ['枠複組番1', '枠複組番2'], '枠複払戻金(円)', '枠複人気'], ['馬連', ['馬複組番1', '馬複組番2'], '馬複払戻金(円)', '馬複人気1'],
  ...[1, 2, 3].map(i => ['ワイド', [`ワイド組番${i}馬番1`, `ワイド組番${i}馬番2`], `ワイド払戻金${i}(円)`, 'ワイド人気' + i]), ['枠単', ['枠単組番1', '枠単組番2'], '枠単払戻金(円)', '枠単人気'], ['馬単', ['馬単組番1', '馬単組番2'], '馬単払戻金(円)', '馬単人気1'],
  ['3連複', [1, 2, 3].map(i => '3連複組番馬番' + i), '3連複払戻金(円)', '3連複人気'], ['3連単', [1, 2, 3].map(i => '3連単組番馬番' + i), '3連単払戻金(円)', '3連単人気']];
const rec = s => { const v = nfkc(s).match(/\d+/g); return v && v.length >= 4 ? v.slice(0, 4).map(Number) : null; };   // 成績 [1着,2着,3着,着外]
const ALONG = [1, 2, 3, 4, 5, 6, 7, 8];
export async function readZip(buf, fileName = '') {
  const races = {}, kinds = new Set(), bets = new Set(), names = new Set();
  const race = (id, base) => races[id] ||= { id, ...base };
  for await (const f of zipEntries(buf)) {
    if (/racelist/i.test(f.name)) {
      kinds.add('race');
      await table(f.stream, [...KEYS, '発走時刻', '距離'], (id, b, g) => Object.assign(race(id, b), { post: hm(g('発走時刻')), name: nfkc(g('レース名')), dist: n(g('距離')), going: nfkc(g('馬場')), turn: nfkc(g('回り')), corner: ALONG.map(i => nfkc(g('コーナー通過順' + i))).filter(Boolean).at(-1) || null, corners: ALONG.map(i => nfkc(g('コーナー通過順' + i))).filter(Boolean), weather: nfkc(g('天候')), field: n(g('頭数')) }));
    } else if (/horselist/i.test(f.name)) {
      await table(f.stream, [...KEYS, '枠番', '馬番', '馬名'], (id, b, g) => {
        const no = n(g('馬番')), waku = n(g('枠番')); if (!(no >= 1 && no <= 18) || !(waku >= 1 && waku <= 8)) return;
        const r = race(id, b), st = nfkc(g('着順')); (r.entries ||= {})[no] = { no, waku, name: nfkc(g('馬名')), jockey: nfkc(g('騎手名')).replace(/^[^\p{L}]+/u, ''), place: n(st), sex: nfkc(g('性')), age: n(g('齢')), kg: nfkc(g('負担重量')), trainer: [nfkc(g('調教師所属')), nfkc(g('調教師'))].filter(Boolean).join('・'), bw: n(g('馬体重')), bwd: nfkc(g('馬体重増減')), time: nfkc(g('タイム')), margin: nfkc(g('着差')), last3f: n(g('上がり3F')), pop: n(g('人気')), rec: [rec(g('全成績')), rec(g('当競馬場成績')), rec(g('うち当距離成績'))], out: /取消|除外|中止|失格/.test(st) ? st : null };
      });
    } else if (/payback/i.test(f.name)) {
      await table(f.stream, [...KEYS, '複勝組番1', '複勝払戻金1(円)', '枠複組番1', '枠複組番2', '枠複払戻金(円)'], (id, b, g) => {
        const r = race(id, b), pay = {}, pair = n(g('枠複組番1')) && n(g('枠複組番2')) ? [n(g('枠複組番1')), n(g('枠複組番2'))].sort((x, y) => x - y).join('-') : null;
        for (let i = 1; i <= 3; i++) { const no = n(g('複勝組番' + i)), yen = n(g(`複勝払戻金${i}(円)`)); if (no && yen) pay[no] = yen; }
        if (Object.keys(pay).length) r.pay = { ...r.pay, ...pay };
        for (const [k, nos, yen, pop] of PAYS) { const c = nos.map(x => n(g(x))), y = n(g(yen)); if (y && c.every(Boolean)) { const l = (r.pays ||= {})[k] ||= [], a = c.join(/単/.test(k) ? '→' : '-'); if (!l.some(x => x[0] === a)) l.push([a, y, n(g(pop))]); } }
        if (pair && n(g('枠複払戻金(円)'))) r.wakuPay ||= { pair, yen: n(g('枠複払戻金(円)')), pop: n(g('枠複人気')) };
        const w = n(g('単勝組番')), wy = n(g('単勝払戻金(円)')); if (w && wy) r.winPay ||= { no: w, yen: wy };
      });
    } else if (/odds/i.test(f.name)) {
      kinds.add('odds');
      await table(f.stream, [...KEYS, '賭式', '番号1', '番号2', 'オッズ'], (id, b, g) => {
        const t = betOf(g('賭式')); names.add(nfkc(g('賭式'))); if (!t) return;
        const o = n(g('オッズ')), a = n(g('番号1')); if (!(o >= 1) || !a) return;
        bets.add(t); const r = race(id, b), od = r.odds ||= { win: {}, place: {}, waku: {} };
        if (t === 'win') od.win[a] = o;
        else if (t === 'place') od.place[a] = [o, n(g('オッズ(最大)')) ?? o];
        else if (t !== 'waku') { const c = n(g('番号2')); if (c && c !== a) (od[t] ||= {})[pairKey(a, c)] = o; }
        else { const c = n(g('番号2')); if (a <= 8 && c >= 1 && c <= 8) od.waku[pairKey(a, c)] = o; }
      });
    }
  }
  if (!kinds.size) throw Error('公式の「レース情報」か「オッズ情報」のZIPではありません');
  // ファイル名：YYYYMMDD_(UNIX時刻)_odds.zip（当日）／ YYYYMM_…（月次＝確定オッズ）
  const m = /(?:^|\/)(\d{6}|\d{8})_(\d{10})(\d{3})?_/.exec(fileName);
  return { races, stamp: m ? Number(m[2]) * 1000 : null, scope: m ? (m[1].length === 6 ? 'monthly' : 'daily') : null, kinds: [...kinds], bets: [...bets], names: [...names] };
}

// 画面と計算に渡す形
export function toHorses(r, odds) {
  const priced = Object.keys(odds?.win || {}).length >= 3;
  return Object.values(r.entries || {}).sort((a, b) => a.no - b.no).map(e => {
    const win = odds?.win?.[e.no] ?? null, p = odds?.place?.[e.no];
    return { ...e, win, pmin: p?.[0] ?? null, pmax: p?.[1] ?? null, scratched: priced && win == null };
  });
}
export const toRow = r => ({ id: r.id, date: r.date, pay: r.pay, waku: r.odds?.waku, horses: toHorses(r, r.odds) });
