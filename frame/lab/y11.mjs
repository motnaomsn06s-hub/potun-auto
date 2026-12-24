// 公式データの「回り」を、場と距離ごとに数える
import { load } from './load.mjs';
const c = {}; for (const r of load()) { const k = `${r.venue} ${r.dist} ${r.turn || '空'}`; c[k] = (c[k] || 0) + 1; }
console.log('文字', Object.entries(c).sort().map(([k, v]) => `${k}:${v}`).join(' / '));
