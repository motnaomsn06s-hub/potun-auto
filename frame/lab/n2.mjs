process.on('unhandledRejection', e => { console.log('文字 誤り', e); process.exit(1); }); setTimeout(() => { console.log('文字 誤り 時間切れ'); process.exit(1); }, 420000).unref();
import { execSync, spawn } from 'node:child_process';
const sh = c => execSync(c, { stdio: ['ignore', 'inherit', 'inherit'] }), nap = ms => new Promise(r => setTimeout(r, ms));
sh('pip install -q requests'); sh('python3 frame/lab/z7get.py'); sh(`git fetch -q --depth 1 origin frame-horse && git worktree add -q -f /tmp/app FETCH_HEAD && git fetch -q --depth 1 origin main && git worktree add -q -f /tmp/old FETCH_HEAD && gunzip -c frame/lab/report_new.json.gz > /tmp/report.json`);
const T = { a: ['2026-12-28T17:25', 8101, '/tmp/app'], b: ['2026-12-28T17:25', 8102, '/tmp/old'], c: ['2026-12-29T07:10', 8103, '/tmp/app'] }, kids = Object.values(T).map(([AT, port, dir]) => spawn('python3', ['frame/lab/shot/real.py', '0', String(port), dir], { stdio: 'inherit', env: { ...process.env, AT } }));
kids.push(spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=/tmp/chrome', 'about:blank'], { stdio: 'ignore' }));
for (const u of ['9333/json/version', '8101/', '8102/', '8103/']) for (let i = 0; i < 120; i++) { if (await fetch('http://127.0.0.1:' + u).then(r => r.ok, () => false)) break; await nap(1000); }
async function tab(now, width = 390) {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result || m.error); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') console.log('文字 JSの誤り', JSON.stringify(m.params.exceptionDetails).slice(0, 500)); };
  const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async e => (await cmd('Runtime.evaluate', { expression: e, awaitPromise: true })).result?.value;
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date,off=${Date.parse(now)}-D.now();Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}}` });
  const go = async (port, h, name, clip, words) => {
    await cmd('Page.navigate', { url: 'about:blank' }); await cmd('Page.navigate', { url: `http://127.0.0.1:${port}/${h}` }); await nap(3200); await ev(`document.querySelector('#nav')&&(0)`);
    if (words) console.log('文字', name, (await ev('document.querySelector("main").innerText')).replace(/\n+/g, ' | ').slice(0, 3500)); console.log('幅', name, await ev('document.documentElement.scrollWidth'), await ev('document.documentElement.scrollHeight'));
    let box = { x: 0, y: 0, width, height: Math.min(6500, await ev('document.documentElement.scrollHeight')) }; if (clip) { const b = await ev(`(()=>{const s=[...document.querySelectorAll('section')].find(x=>x.innerText.startsWith(${JSON.stringify(clip)}));if(!s)return '';const r=s.getBoundingClientRect();return JSON.stringify([r.y+scrollY,r.height])})()`); if (!b) return console.log('文字 見つからない', name, clip); const [y, H] = JSON.parse(b); box = { x: 0, y: y - 10, width, height: H + 20 }; }
    await snap(name, box); };
  const snap = async (name, box) => { const s = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } }); if (!s.data) return console.log('文字 撮れない', name, JSON.stringify(s)); for (let i = 0; i < s.data.length; i += 8000) console.log(`PNG ${name} ` + s.data.slice(i, i + 8000));
  };
  return Object.assign(go, { ev, cmd, snap });
}
const id = (d, n) => '#/race/' + encodeURIComponent(`${d}-大井-${n}`);
try {
  const N = '2026-12-28T17:25:20+09:00';
  const shot = async (t, k) => { const s = await t.cmd('Page.captureScreenshot', { format: 'png' }); for (let i = 0; i < s.data.length; i += 8000) console.log(`PNG ${k} ` + s.data.slice(i, i + 8000)); };
  const tapAt = async (t, js) => { const q = await t.ev(`(()=>{const e=${js};if(!e)return'';e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()`); if (!q) return false; const p = JSON.parse(q); await nap(150); for (const type of ['touchStart', 'touchEnd']) await t.cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x: p[0], y: p[1] }] : [] }); await nap(500); return true; };
  const look = `(()=>{const h=document.querySelector('.hp');return h?JSON.stringify({t:h.innerText.replace(/\\n+/g,' | ').slice(0,900),w:h.scrollWidth-h.clientWidth,h:h.scrollHeight}):'閉'})()`;
  for (const [w, h, k] of [[390, 844, 'a'], [320, 568, 'n']]) {
    const t = await tab(N, w); await t.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await t.cmd('Emulation.setTouchEmulationEnabled', { enabled: true });
    const open = async (port, u) => { await t.cmd('Page.navigate', { url: 'about:blank' }); await t.cmd('Page.navigate', { url: `http://127.0.0.1:${port}/${u}` }); await nap(4000); };
    await open(8101, id('20261228', '04')); await shot(t, 'h0' + k);
    for (const [q, n] of [['.ob .ow[data-h]', 'オッズ表'], ['.axb .pk[data-h]', '軸馬'], ['.ov1 .pk[data-h]', '優勢の馬'], ['.mvs [data-h]', '転入馬'], ['.hc[data-h],.bx>.pk[data-h]', '馬番比較'], ['svg.tk g[data-h]', '展開図'], ['.ix [data-h]', '指数'], ['.fr[data-h]', '結果'], ['.warn [data-h]', '注意']]) {
      const ok = await tapAt(t, `document.querySelector('${q}')`); console.log('文字', k, n, ok ? (await t.ev(look)).slice(0, n === 'オッズ表' || n === '展開図' ? 1400 : 160) : 'なし');
      if (n === 'オッズ表') { await nap(600); await shot(t, 'h1' + k); await t.ev(`document.querySelector('.hp').scrollTop=430`); await nap(200); await shot(t, 'h2' + k); await t.ev(`document.querySelector('.hp').scrollTop=9999`); await nap(200); await shot(t, 'h3' + k); }
      if (ok) { await tapAt(t, `document.querySelector('.hx')`); const c = await t.ev(look); if (c !== '閉') console.log('文字 誤り 閉じない', n); }
    }
    // 全レースの全頭を開いて、はみ出しと抜けを見る
    const all = await t.ev(`(async()=>{const bad=[],out=[];let n=0;for(const no of ['01','02','03','04','05','06','07','08','10','11','12']){location.hash='#/race/20261228-'+encodeURIComponent('大井')+'-'+no;await new Promise(r=>setTimeout(r,1500));const hs=[...new Set([...document.querySelectorAll('[data-h]')].map(e=>e.dataset.h))];for(const x of hs){document.querySelector('[data-h="'+x+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));const p=document.querySelector('.hp');n++;if(!p)bad.push(no+'-'+x+'開かない');else{if(p.scrollWidth>p.clientWidth)bad.push(no+'-'+x+'幅'+(p.scrollWidth-p.clientWidth));if(/undefined|NaN|null|Infinity/.test(p.innerHTML))bad.push(no+'-'+x+'文字');const d=[...p.querySelectorAll('.hbr b')].map(b=>b.innerText).join(',');if(out.length<14||d.includes('―'))out.push(no+'-'+x+':'+d);document.querySelector('.hx').click()}}out.push(no+' '+hs.length+'頭')}return JSON.stringify({n,bad,out})})()`.replace(/^/, ''));
    console.log('文字 全頭', k, all);
    if (k === 'a') { await open(8101, ''); await shot(t, 'h5' + k); console.log('文字 一覧', await tapAt(t, `document.querySelector('[data-r] g[data-h]')`), (await t.ev(look)).slice(0, 300)); await open(8101, id('20261228', '08')); await shot(t, 'h4' + k); await tapAt(t, `document.querySelector('.ix [data-h]')`); await shot(t, 'h6' + k); console.log('文字 オッズ前', (await t.ev(look)).slice(0, 700)); }
  }
} catch (e) { console.log('文字 誤り', e.stack); }
kids.forEach(k => k.kill('SIGKILL')); await new Promise(r => process.stdout.write('\n', r)); await nap(1500); process.exit(0);
// 2
