process.on('unhandledRejection', e => { console.log('文字 誤り', e); process.exit(1); }); setTimeout(() => { console.log('文字 誤り 時間切れ'); process.exit(1); }, 420000).unref();
import { execSync, spawn } from 'node:child_process';
const sh = c => execSync(c, { stdio: ['ignore', 'inherit', 'inherit'] }), nap = ms => new Promise(r => setTimeout(r, ms));
sh('pip install -q requests'); sh('python3 frame/lab/z7get.py'); sh(`git fetch -q --depth 1 origin frame-sim && git worktree add -q -f /tmp/app FETCH_HEAD && git fetch -q --depth 1 origin main && git worktree add -q -f /tmp/old FETCH_HEAD && gunzip -c frame/lab/report_new.json.gz > /tmp/report.json`);
const T = { a: ['2026-12-29T21:40', 8101, '/tmp/app'] }, kids = Object.values(T).map(([AT, port, dir]) => spawn('python3', ['frame/lab/shot/real.py', '0', String(port), dir], { stdio: 'inherit', env: { ...process.env, AT } }));
kids.push(spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=/tmp/chrome', 'about:blank'], { stdio: 'ignore' }));
for (const u of ['9333/json/version', '8101/']) for (let i = 0; i < 120; i++) { if (await fetch('http://127.0.0.1:' + u).then(r => r.ok, () => false)) break; await nap(1000); }
async function tab(now, width = 390) {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result || m.error); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') console.log('文字 JSの誤り', JSON.stringify(m.params.exceptionDetails).slice(0, 500)); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async e => (await cmd('Runtime.evaluate', { expression: e })).result?.value;
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,off=${Date.parse(now)}-D.now();Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}}` });
  const go = async (port, h, name, clip, words) => {
    await cmd('Page.navigate', { url: 'about:blank' }); await cmd('Page.navigate', { url: `http://127.0.0.1:${port}/${h}` }); await nap(3200); await ev(`document.querySelector('#nav')&&(document.querySelector('#nav').style.display='none')`);
    if (words) console.log('文字', name, (await ev('document.querySelector("main").innerText')).replace(/\n+/g, ' | ').slice(0, 3500)); console.log('幅', name, await ev('document.documentElement.scrollWidth'), await ev('document.documentElement.scrollHeight'));
    let box = { x: 0, y: 0, width, height: Math.min(6500, await ev('document.documentElement.scrollHeight')) }; if (clip) { const b = await ev(`(()=>{const s=[...document.querySelectorAll('section')].find(x=>x.innerText.startsWith(${JSON.stringify(clip)}));if(!s)return '';const r=s.getBoundingClientRect();return JSON.stringify([r.y+scrollY,r.height])})()`); if (!b) return console.log('文字 見つからない', name, clip); const [y, H] = JSON.parse(b); box = { x: 0, y: y - 10, width, height: H + 20 }; }
    await snap(name, box); };
  const snap = async (name, box) => { const s = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } }); if (!s.data) return console.log('文字 撮れない', name, JSON.stringify(s)); for (let i = 0; i < s.data.length; i += 8000) console.log(`PNG ${name} ` + s.data.slice(i, i + 8000));
  };
  return Object.assign(go, { ev, cmd, snap });
}
const id = (d, n) => '#/race/' + encodeURIComponent(`${d}-大井-${n}`), J = '転入馬と中央所属の馬';
try {
  const tap = async (t, q) => { const p = JSON.parse(await t.ev(`(()=>{const e=document.querySelector('${q}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()`)); for (const type of ['touchStart', 'touchEnd']) await t.cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x: p[0], y: p[1] }] : [] }); };
  const tell = async (t, k) => console.log('文字', k, await t.ev(`JSON.stringify((()=>{const v=document.querySelector('video');return{simb:document.querySelectorAll('.simb').length,hidden:document.querySelector('#sheet').hidden,lock:document.documentElement.style.overflow,v:v&&{t:+v.currentTime.toFixed(1),d:v.duration,muted:v.muted,paused:v.paused,w:v.videoWidth,h:v.videoHeight,err:v.error&&v.error.message,box:[v.clientWidth,v.clientHeight]},b:[...document.querySelectorAll('.simc button')].map(x=>x.textContent+':'+Math.round(x.getBoundingClientRect().bottom)),se:document.querySelector('.se')?.hidden,w:document.documentElement.scrollWidth,iw:innerWidth,wide:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>321&&innerWidth<350).slice(0,8).map(e=>e.tagName+'.'+(e.className.baseVal??e.className)+Math.round(e.getBoundingClientRect().right))}})())`));
  for (const [w, h, k] of [[390, 844, 'a'], [320, 568, 'n']]) {
    const t = await tab('2026-12-29T21:40:20+09:00', w); await t.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await t.cmd('Emulation.setTouchEmulationEnabled', { enabled: true });
    const all = { x: 0, y: 0, width: w, height: h };
    for (const no of ['08', '10']) { await t(8101, id('20261229', no), 'q' + no + k, '出馬表'); await tell(t, k + no + 'R'); }
    await t(8101, id('20261229', '09'), 's9' + k); await tell(t, k + '9R'); await tap(t, '.simb'); await nap(2500); await tell(t, '押した'); await nap(8000); await tell(t, '10秒後'); await t.snap('v1' + k, all);
    await tap(t, '.sm'); await nap(500); await tell(t, '音'); await tap(t, '.sp'); await nap(400); await tell(t, '止める'); await t.ev(`(()=>{const b=document.querySelector('.simv input');b.value=830;b.oninput()})()`); await nap(1200); await tap(t, '.sp'); await nap(1500); await tell(t, '後ろへ'); await t.snap('v2' + k, all); await tap(t, '.sr'); await nap(900); await tell(t, '最初から');
    await tap(t, '.sx'); await nap(400); await tell(t, '閉じる'); await tap(t, '.simb'); await nap(2000); await tell(t, 'もう一度'); await t.ev(`location.hash='#/'`); await nap(1500); await tell(t, '一覧へ');
  }
} catch (e) { console.log('文字 誤り', e.stack); }
kids.forEach(k => k.kill('SIGKILL')); await new Promise(r => process.stdout.write('\n', r)); await nap(1500); process.exit(0);
