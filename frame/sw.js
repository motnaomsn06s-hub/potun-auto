// 画面をすぐ出すための控え。サーバーが眠っていても、前に開いた画面と部品は端末から出す。
// 数字（/api/）はここでは持たない。画面は必ずサーバーに聞きに行き、2.5秒で返らないときだけ控えを使う。
const KEEP = 'frame-scope-1', ours = r => r.ok && r.headers.get('X-Frame-Scope');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function page(req) {
  const c = await caches.open(KEEP), net = fetch(req).then(async r => { if (!ours(r)) return null; const v = r.headers.get('X-Frame-Scope'); p = (await c.match('/'))?.headers.get('X-Frame-Scope'); await c.put('/', r.clone()); if (p && p !== v) for (const k of await c.keys()) if (k.url.includes('/frame/v-') && ![v, p].some(x => k.url.includes(`/frame/v-${x}/`))) await c.delete(k); return r; }).catch(() => null);
  const old = await c.match('/'); if (!old) return await net || fetch(req);
  return await Promise.race([net, new Promise(f => setTimeout(f, 2500, null))]) || old;
}
async function part(req) {
  const c = await caches.open(KEEP), old = await c.match(req); if (old) return old;
  const r = await fetch(req); if (r.ok && r.headers.get('Cache-Control') !== 'no-store') await c.put(req, r.clone()); return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && u.pathname === '/') e.respondWith(page(e.request));
  else if (u.pathname.startsWith('/frame/v-') || u.pathname.startsWith('/frame/fonts/')) e.respondWith(part(e.request));
});
