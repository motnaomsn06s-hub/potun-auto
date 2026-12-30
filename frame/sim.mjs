// 展開の動画（発走前の想定）。ここに書いたレースのページにだけ「展開を見る」を出す。動画は frame/sim/ に置く
export const SIMS = {
  '20261229-大井-09': { src: '/frame/sim/20261229-ooi09-3.mp4', thumb: '/frame/sim/20261229-ooi09-3.jpg', length: '約72秒', name: '東京大賞典' },
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const simOf = id => Object.hasOwn(SIMS, id) ? SIMS[id] : null;
export const simCard = id => { const v = simOf(id); return v ? `<button class="simb" data-act="sim"><img src="${v.thumb}" alt="" width="76" height="76"><span><b>展開を見る</b><small>発走前のデータから作った想定の動画<br>実際の結果ではありません　${v.length}</small></span><i aria-hidden="true"></i></button>` : ''; };
// 日付が変わると、前の日のレースは一覧から消える。動画のあるレースは、そのあと3日だけ、別の日の一覧からも開けるようにする
export const simNews = date => Object.entries(SIMS).map(([id, v]) => { const d = `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}`, n = (Date.parse(date) - Date.parse(d)) / 864e5, [, ven, no] = id.split('-'); return n > 0 && n <= 3 ? `<a class="simb" href="#/race/${id}"><img src="${v.thumb}" alt="" width="76" height="76"><span><b>${+id.slice(4, 6)}/${+id.slice(6, 8)} ${ven}${+no}R ${v.name}</b><small>展開の動画（発走前の想定）は、このレースのページで見られます</small></span><i aria-hidden="true"></i></a>` : ''; }).join('');
// 再生の画面。動画は押すまで読まない。最初は音を切っておく。片づける関数を返す
export function openSim(r, box, close) {
  const v = simOf(r.id); if (!v) return null; const out = Object.values(r.entries || {}).filter(e => /取消|除外/.test(e.out || ''));
  box.innerHTML = `<div class="simv" role="dialog" aria-modal="true" aria-label="${esc(r.name)}の展開の動画"><div class="simp"><video playsinline muted preload="auto" src="${v.src}"></video><p class="se">読み込んでいます</p></div><input type="range" min="0" max="1000" value="0" aria-label="再生の位置"><div class="simc"><button class="sm">音を出す</button><button class="sp">止める</button><button class="sr">最初から</button><button class="sx">閉じる</button></div><p class="simn">${out.length ? `<b>${out.map(e => `${e.no}番${esc(e.name)}`).join('、')}は取消・除外になりました。</b><br>` : ''}発走前のデータから作った想定の一例です。実際の結果ではありません。動画の能力指数は、中央の馬の走りと海外の着順も入れた、交流重賞用の計算です。この画面の指数とは点も順位も違います。</p></div>`; box.hidden = false;
  const q = s => box.querySelector(s), m = q('video'), se = q('.se'), bar = q('input'), go = () => m.play()?.catch(() => label()); let gone = false;
  const label = () => { if (gone) return; q('.sm').textContent = m.muted ? '音を出す' : '音を消す'; q('.sm').classList.toggle('on', !m.muted); q('.sp').textContent = m.paused ? '再生する' : '止める'; };
  m.muted = true; m.onvolumechange = m.onplay = m.onpause = label; m.onloadeddata = m.onplaying = () => { se.hidden = true; }; m.onerror = () => { if (gone) return; se.textContent = '読み込めませんでした。閉じてから、もう一度押してください'; se.hidden = false; };
  m.ontimeupdate = () => { if (m.duration) bar.value = m.currentTime / m.duration * 1000; }; bar.oninput = () => { if (m.duration) m.currentTime = bar.value / 1000 * m.duration; };
  q('.sm').onclick = () => { m.muted = !m.muted; if (!m.muted) go(); label(); }; q('.sp').onclick = () => m.paused ? go() : m.pause(); q('.sr').onclick = () => { m.currentTime = 0; go(); }; q('.sx').onclick = close; go(); q('.sx').focus({ preventScroll: true });
  return () => { gone = true; m.pause(); m.removeAttribute('src'); m.load(); };
}
