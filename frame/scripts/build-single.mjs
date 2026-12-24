// 1枚のHTMLにまとめる（サーバーなしで、公式ZIPを自分で選んで使う版）。  node frame/scripts/build-single.mjs 出力先.html
import { readFileSync, writeFileSync } from 'node:fs';
const D = new URL('../', import.meta.url), done = new Map(), out = [];
function add(file) {
  if (done.has(file)) return done.get(file);
  const name = 'm_' + file.replace(/\W/g, '_'); done.set(file, name);
  let s = readFileSync(new URL(file, D), 'utf8'); const names = [];
  s = s.replace(/^import \{([^}]+)\} from '\.\/([^']+)';$/gm, (_, what, dep) => `const {${what.replace(/ as /g, ': ')}} = ${add(dep)};`);
  s = s.replace(/^export (async function\*?|function\*?|const) ?/gm, (m, k) => k + ' ').replace(/^(?:const|function\*?|async function\*?) .*/gm, x => x);
  for (const m of readFileSync(new URL(file, D), 'utf8').matchAll(/^export (?:async )?(?:function\*?|const) (.+)$/gm)) for (const n of file === 'x' ? [] : m[1].startsWith('*') ? [m[1].slice(1)] : [m[1]]) names.push(...(/^\w+\(/.test(n) || /^\* ?\w+/.test(n) ? [n.replace(/^\* ?/, '').match(/^\w+/)[0]] : [...n.matchAll(/(?:^|, )(\w+) = /g)].map(x => x[1])));
  if (/^(import|export) /m.test(s)) throw Error('まとめられない書き方があります：' + file);
  out.push(`const ${name} = (() => {\n${s}\nreturn { ${[...new Set(names)].join(', ')} };\n})();`); return name;
}
add('app.mjs');
let html = readFileSync(new URL('index.html', D), 'utf8').replace(' data-mode="server"', '').replace(/<link rel="apple-touch-icon"[^>]*>\n/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${readFileSync(new URL('app.css', D), 'utf8')}</style>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">\n${out.join('\n').replace(/<\/script/g, '<\\/script')}\n</script>`);
writeFileSync(process.argv[2] || 'frame-scope.html', html); console.log('書き出しました', process.argv[2], Math.round(html.length / 1024) + 'KB');
