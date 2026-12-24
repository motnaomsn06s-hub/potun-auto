// 画面の確認用：実際の1日分のデータで、作業中の版をスマホの幅で撮り、画像をログに出す
import { execSync, spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const sh = c => execSync(c, { stdio: ['ignore', 'pipe', 'inherit'] }).toString(), nap = ms => new Promise(r => setTimeout(r, ms)), REF = 'frame-final';
sh(`git fetch -q --depth 1 origin ${REF} && git worktree add -q -f /tmp/app FETCH_HEAD && git fetch -q --depth 1 origin frame-report && git show FETCH_HEAD:report.json > /tmp/report.json`); sh('QUIET=1 node frame/lab/y2.mjs');
const kids = [['1', '8101'], ['0', '8102']].map(a => spawn('python3', ['frame/lab/shot/serve.py', ...a, '/tmp/app'], { stdio: 'inherit' }));
kids.push(spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=/tmp/chrome', 'about:blank'], { stdio: ['ignore', 'ignore', 'inherit'] })); for (let i = 0; i < 40; i++) { await nap(1000); if (await fetch('http://127.0.0.1:9333/json/version').then(r => r.ok, () => false)) break; }
async function tab(date) {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result || m.error); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') console.log('JSの誤り', JSON.stringify(m.params.exceptionDetails).slice(0, 400)); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,off=${Date.parse(date)}-D.now();Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}}` });
  return { cmd, async shot(url, name, text) { await cmd('Page.navigate', { url }); await nap(1800); if (text) console.log('文字', name, (await cmd('Runtime.evaluate', { expression: 'document.querySelector("main").innerText' })).result?.value?.replace(/\n+/g, ' | ').slice(0, 1800)); const h = Math.min(6000, (await cmd('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight' })).result.value), w = (await cmd('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth' })).result.value; const s = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: h, scale: 1 } }); console.log('幅', w, name); for (let i = 0; i < s.data.length; i += 8000) console.log(`PNG ${name} ` + s.data.slice(i, i + 8000)); } };
}
const L = '/#/race/' + encodeURIComponent('20261223-浦和-');
const a = await tab('2026-12-26T09:00:00+09:00'), b = await tab('2026-12-25T09:00:00+09:00');
await a.shot('http://127.0.0.1:8101/', 'fill_list', 1); for (const n of ['05', '07', '11']) await a.shot('http://127.0.0.1:8101' + L + n, 'fill_' + n, 1);
await b.shot('http://127.0.0.1:8102/', 'wait_list', 1); await b.shot('http://127.0.0.1:8102' + L + '05', 'wait_05', 1);
kids.forEach(k => k.kill()); process.exit(0);
