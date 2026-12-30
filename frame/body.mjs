// 性齢・斤量・馬体重の見せ方（純粋関数）。公式の出馬表の値をそのまま使う。計算に入れているのは馬体重と年齢と性別だけで、斤量と増減は入れていない
export const BIG = 10;                                         // これ以上の増減は字を明るくする（良い悪いの意味は付けない）
export const diffOf = e => { const m = /^([+-]?)(\d+)$/.exec(String(e?.bwd ?? '').trim()); return m ? (m[1] === '-' ? -1 : 1) * +m[2] : null; };
export const diffText = e => { const d = diffOf(e); return d == null ? '' : d > 0 ? '+' + d : d < 0 ? '−' + -d : '±0'; };
export const sexAge = e => `${e?.sex || ''}${e?.age || ''}`;
export const weighed = r => Object.values(r?.entries || {}).some(e => e.bw);
// 1頭の行。馬体重がまだの馬は、性齢と斤量だけ出す
export const bodyLine = (e, esc = x => x, more = '') => { const d = diffOf(e), t = diffText(e), a = sexAge(e); return !a && !e?.kg && !e?.bw && !more ? '' : `<p class="wl"><span>${esc(a)}</span><span>${e.kg ? `斤量<b class="n">${esc(e.kg)}</b>` : ''}</span>${e.bw ? `<span><b class="n">${e.bw}</b>kg${t ? `<b class="n df ${Math.abs(d) >= BIG ? 'big' : ''}">${t}</b>` : ''}</span>` : ''}${more}</p>`; };
export const waitNote = (r, over) => over || weighed(r) || !Object.keys(r?.entries || {}).length ? '' : '馬体重はまだ入っていません。発表されると、前走からの増減といっしょに出ます。';
// 過去の数え直し（2026年3月〜12月の南関、11頭以上のレース）
export const ABOUT = ['斤量と馬体重', '斤量は騎手と鞍などの重さです。数字の前の▲△☆◇は、若手や女性騎手などで軽くなっている印です。馬体重の横の数字は前走からの増減で、10kg以上は明るい字にしています。能力指数と軸馬の計算には、馬体重と年齢と性別が入っています。斤量と増減は入れていません。2026年3月から12月の1,758レースで試して、足しても当たり方が安定して良くならなかったためです。'];
