// 画面の確認の共通部分：サーバーとブラウザを起動し、指の操作と撮影をする
import { execSync, spawn } from 'node:child_process'; export const nap = ms => new Promise(r => setTimeout(r, ms)); const kids = [];
process.on('unhandledRejection', e => { console.log('文字 誤り', e); process.exit(1); }); setTimeout(() => { console.log('文字 誤り 時間切れ'); process.exit(1); }, 540000).unref();
export async function boot(servers) {                              // { ポート: [枝, 時刻, RECALL] }。frame-report-4 があれば、frame-review だけそちらの集計で動かす
  const sh = c => execSync(c, { stdio: ['ignore', 'inherit', 'inherit'] }); sh('pip install -q requests; git fetch -q --depth 1 origin frame-report && git show FETCH_HEAD:report.json > /tmp/report.json; git fetch -q --depth 1 origin frame-report-4 && git show FETCH_HEAD:report.json > /tmp/report-frame-review.json || true');
  for (const b of new Set(Object.values(servers).map(s => s[0]))) sh(`git fetch -q --depth 1 origin ${b} && git worktree add -q -f /tmp/app-${b} FETCH_HEAD`);
  for (const [port, [b, AT, RECALL]] of Object.entries(servers)) kids.push(spawn('python3', ['frame/lab/shot/live2.py', '0', port, '/tmp/app-' + b], { stdio: 'inherit', env: { ...process.env, REPORT: process.env.OLDREPORT ? '/tmp/report.json' : '/tmp/report-frame-review.json', AT, RECALL: RECALL ? '1' : '' } }));
  kids.push(spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=/tmp/chrome', 'about:blank'], { stdio: 'ignore' }));
  for (const u of ['9333/json/version', ...Object.keys(servers).map(p => p + '/')]) { let ok = false; for (let i = 0; i < 90 && !ok; i++) { ok = await fetch('http://127.0.0.1:' + u).then(r => r.ok, () => false); if (!ok) await nap(1000); } if (!ok) console.log('文字 誤り 起動しない', u); }
}
export async function tab(now, width = 390, height = 844) {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result || m.error); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') console.log('文字 JSの誤り', JSON.stringify(m.params.exceptionDetails).slice(0, 600)); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); const n = id; setTimeout(() => { if (wait.delete(n)) { console.log('文字 返事なし', method); r({}); } }, 12000).unref(); ws.send(JSON.stringify({ id, method, params })); }), ev = async e => (await cmd('Runtime.evaluate', { expression: e, awaitPromise: true })).result?.value;
  const size = (h = height, w = width) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await cmd('Page.enable'); await cmd('Runtime.enable'); await size(); await cmd('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,off=${Date.parse(now)}-D.now();Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}}` });
  const front = () => cmd('Page.bringToFront'); const put = (k, d = '') => { for (let i = 0; i < d.length; i += 8000) console.log(`PNG ${k} ` + d.slice(i, i + 8000)); };
  const open = async (port, h = '', ms = 3500) => { await front(); await cmd('Page.navigate', { url: 'about:blank' }); await cmd('Page.navigate', { url: `http://127.0.0.1:${port}/${h}` }); await nap(ms); };
  const shot = async (k, format = 'jpeg') => { await front(); put(k, (await cmd('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 70 } : {}) })).data); };        // 見えている範囲
  const full = async (k, y = 0, H = 6000) => { await front(); await ev(`document.querySelector('nav#nav,#nav').style.display='none'`); const h = await ev('document.documentElement.scrollHeight'); console.log('幅', k, await ev('document.documentElement.scrollWidth'), h); put(k, (await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 55, captureBeyondViewport: true, clip: { x: 0, y, width, height: Math.min(H, h - y), scale: 1 } })).data); };
  const tapOn = async js => { await front(); const q = await ev(`(()=>{const e=${js};if(!e)return'';e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()`); if (!q) return false; const p = JSON.parse(q); await nap(200); for (const type of ['touchStart', 'touchEnd']) await cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x: p[0], y: p[1] }] : [] }); await nap(700); return true; };
  return { cmd, ev, size, open, shot, full, tapOn, words: () => ev('document.querySelector("main").innerText') };
}
export const rid = n => '#/race/' + encodeURIComponent(`20261230-大井-${String(n).padStart(2, '0')}`);
export async function end() { kids.forEach(k => k.kill('SIGKILL')); await new Promise(r => process.stdout.write('\n', r)); await nap(1500); process.exit(0); }
