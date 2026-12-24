process.on('unhandledRejection', e => { console.log('誤り', e); process.exit(1); }); setTimeout(() => { console.log('誤り 時間切れ'); process.exit(1); }, 90000).unref();
// 画面の確認用：実際の1日分のデータで、作業中の版をスマホの幅で撮り、画像をログに出す
import { execSync, spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const sh = c => execSync(c, { stdio: ['ignore', 'pipe', 'inherit'] }).toString(), nap = ms => new Promise(r => setTimeout(r, ms)), REF = 'frame-eleven';
sh(`git fetch -q --depth 1 origin ${REF} && git worktree add -q -f /tmp/app FETCH_HEAD && gunzip -c frame/lab/report_new.json.gz > /tmp/report.json`); sh('SMALL=1 QUIET=1 node frame/lab/y2.mjs');
const kids = [['before', '8101'], ['after', '8102']].map(([STAGE, port]) => spawn('python3', ['frame/lab/shot/live.py', '0', port, '/tmp/app'], { stdio: 'inherit', env: { ...process.env, STAGE } }));
kids.push(spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=/tmp/chrome', 'about:blank'], { stdio: ['ignore', 'ignore', 'inherit'] })); for (let i = 0; i < 40; i++) { await nap(1000); if (await fetch('http://127.0.0.1:9333/json/version').then(r => r.ok, () => false)) break; }
async function tab(date) {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result || m.error); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') console.log('JSの誤り', JSON.stringify(m.params.exceptionDetails).slice(0, 400)); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,off=${Date.parse(date)}-D.now();Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}}` });
  return { cmd, async shot(url, name, text) { await cmd('Page.navigate', { url }); await nap(1800); if (text) console.log('文字', name, (await cmd('Runtime.evaluate', { expression: 'document.querySelector("main").innerText' })).result?.value?.replace(/\n+/g, ' | ').slice(0, 1800)); const h = Math.min(6000, (await cmd('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight' })).result.value), w = (await cmd('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth' })).result.value; const s = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: h, scale: 1 } }); console.log('幅', w, name); for (let i = 0; i < s.data.length; i += 8000) console.log(`PNG ${name} ` + s.data.slice(i, i + 8000)); } };
}
const a = await tab('2026-12-23T14:16:00+09:00'), b = await tab('2026-12-23T15:30:00+09:00');
try {
const say = async (t, w) => console.log('文字', w, (await t.cmd('Runtime.evaluate', { expression: 'document.querySelector("main").innerText' })).result?.value?.replace(/\n+/g, ' | ').slice(0, 900));
for (const [t, port, tag] of [[a, 8101, 'before'], [b, 8102, 'after']]) {
  await t.shot(`http://127.0.0.1:${port}/`, tag + '_list', 1);
  for (const id of ['浦和-05', '浦和-07', '浦和-08', '大井-01']) { await t.cmd('Page.navigate', { url: `http://127.0.0.1:${port}/#/race/` + encodeURIComponent('20261223-' + id) }); await nap(900); await say(t, tag + ' ' + id); }
}
// 見ている途中で取消になり、10頭に減ったとき（同じ画面のまま次の更新で変わるか）
await a.cmd('Page.navigate', { url: 'http://127.0.0.1:8101/#/race/' + encodeURIComponent('20261223-浦和-06') }); await nap(1200); await say(a, '取消の前 6R'); await fetch('http://127.0.0.1:8101/api/test/scratch?id=' + encodeURIComponent('20261223-浦和-06')); await a.cmd('Runtime.evaluate', { expression: `document.querySelector('[data-act="reload"]').click()` }); await nap(1500); await say(a, '取消のあと 6R'); await a.cmd('Runtime.evaluate', { expression: `document.querySelector('a.more').click()` }); await nap(1200); await say(a, '一覧に戻る');
await a.shot('http://127.0.0.1:8101/#/pattern', 'pattern', 1); await a.shot('http://127.0.0.1:8101/#/about', 'about', 1);
} catch (e) { console.log('誤り', e.stack); }
kids.forEach(k => k.kill('SIGKILL')); process.exit(0);
