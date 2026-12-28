process.on('unhandledRejection', e => { console.log('文字 誤り', e); process.exit(1); }); setTimeout(() => { console.log('文字 誤り 時間切れ'); process.exit(1); }, 420000).unref();
import { execSync, spawn } from 'node:child_process';
const sh = c => execSync(c, { stdio: ['ignore', 'inherit', 'inherit'] }), nap = ms => new Promise(r => setTimeout(r, ms));
sh('pip install -q requests'); sh('python3 frame/lab/z7get.py'); sh(`git fetch -q --depth 1 origin frame-transfer && git worktree add -q -f /tmp/app FETCH_HEAD && git fetch -q --depth 1 origin main && git worktree add -q -f /tmp/old FETCH_HEAD && gunzip -c frame/lab/report_new.json.gz > /tmp/report.json`);
const T = { a: ['2026-12-29T07:10', 8101, '/tmp/app'], b: ['2026-12-28T20:46', 8102, '/tmp/app'], c: ['2026-12-28T20:46', 8103, '/tmp/old'] }, kids = Object.values(T).map(([AT, port, dir]) => spawn('python3', ['frame/lab/shot/real.py', '0', String(port), dir], { stdio: 'inherit', env: { ...process.env, AT } }));
kids.push(spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=/tmp/chrome', 'about:blank'], { stdio: 'ignore' }));
for (const u of ['9333/json/version', '8101/', '8102/', '8103/']) for (let i = 0; i < 120; i++) { if (await fetch('http://127.0.0.1:' + u).then(r => r.ok, () => false)) break; await nap(1000); }
async function tab(now, width = 390) {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result || m.error); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') console.log('文字 JSの誤り', JSON.stringify(m.params.exceptionDetails).slice(0, 500)); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async e => (await cmd('Runtime.evaluate', { expression: e })).result?.value;
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,off=${Date.parse(now)}-D.now();Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}}` });
  return async (port, h, name, clip, words) => {
    await cmd('Page.navigate', { url: 'about:blank' }); await cmd('Page.navigate', { url: `http://127.0.0.1:${port}/${h}` }); await nap(3200); await ev(`document.querySelector('#nav')&&(document.querySelector('#nav').style.display='none')`);
    if (words) console.log('文字', name, (await ev('document.querySelector("main").innerText')).replace(/\n+/g, ' | ').slice(0, 3500)); console.log('幅', name, await ev('document.documentElement.scrollWidth'), await ev('document.documentElement.scrollHeight'));
    let box = { x: 0, y: 0, width, height: Math.min(6500, await ev('document.documentElement.scrollHeight')) }; if (clip) { const b = await ev(`(()=>{const s=[...document.querySelectorAll('section')].find(x=>x.innerText.startsWith(${JSON.stringify(clip)}));if(!s)return '';const r=s.getBoundingClientRect();return JSON.stringify([r.y+scrollY,r.height])})()`); if (!b) return console.log('文字 見つからない', name, clip); const [y, H] = JSON.parse(b); box = { x: 0, y: y - 10, width, height: H + 20 }; }
    const s = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } }); if (!s.data) return console.log('文字 撮れない', name, JSON.stringify(s)); for (let i = 0; i < s.data.length; i += 8000) console.log(`PNG ${name} ` + s.data.slice(i, i + 8000));
  };
}
const id = (d, n) => '#/race/' + encodeURIComponent(`${d}-大井-${n}`), J = '転入馬と中央所属の馬';
try {
  const a = await tab('2026-12-29T07:10:20+09:00'), b = await tab('2026-12-28T20:46:20+09:00'), n = await tab('2026-12-29T07:10:20+09:00', 320);
  await a(8101, '', 'zL', null, 1); await a(8101, id('20261229', '09'), 'z9', null, 1); await a(8101, id('20261229', '03'), 'z3', J, 1); await n(8101, id('20261229', '06'), 'zn'); await n(8102, id('20261228', '10'), 'zn10');
  await b(8102, id('20261228', '10'), 'b10', null, 1); await b(8103, id('20261228', '10'), 'o10', null, 1); await b(8102, '', 'bL', null, 1); await b(8103, '', 'oL');
} catch (e) { console.log('文字 誤り', e.stack); }
kids.forEach(k => k.kill('SIGKILL')); await new Promise(r => process.stdout.write('\n', r)); await nap(1500); process.exit(0);
