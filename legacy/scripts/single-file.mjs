// Packs the built site (apps/web/dist) into one HTML file that opens with a double-click: release/UltraSim-NDT.html.
// Browsers block separate module scripts on file://, so the script, the styles, the icon and the workers go inside the page.
// <html data-single> tells the app that there is no service worker and no separate prototype page.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dist = new URL('../apps/web/dist/', import.meta.url), assets = new URL('assets/', dist), out = new URL('../release/', import.meta.url);
const read = (name) => readFileSync(new URL(name, assets), 'utf8').replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '');
/** Replace exactly `n` matches, or stop: a new bundler version must not break the file silently. */
const swap = (text, re, to, n) => {
  const found = text.match(re)?.length ?? 0;
  if (found !== n) throw new Error(`${re}: expected ${n}, found ${found}`);
  return text.replace(re, to);
};

const names = readdirSync(assets), workers = names.filter((f) => /\.worker-.*\.js$/.test(f));
// Module workers are refused on file://, so each one runs as a classic worker; they import nothing. The wrapper keeps strict mode and scope.
const source = Object.fromEntries(workers.map((f) => [f, `(()=>{"use strict";${read(f)}\n})()`]));
const url = (f) => `URL.createObjectURL(new Blob([__workers[${JSON.stringify(f)}]],{type:"text/javascript"}))`;
let js = read(names.find((f) => /^index-.*\.js$/.test(f)));
js = swap(js, /new URL\(new URL\(`([\w.-]+)`,import\.meta\.url\)\.href,``\+import\.meta\.url\),\{type:`module`\}/g, (_, f) => { if (!source[f]) throw new Error(`unknown worker ${f}`); return url(f); }, workers.length);
js = `const __workers=${JSON.stringify(source).replace(/</g, '\\u003c')};\n${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '\\x3c!--')}`;
const css = read(names.find((f) => f.endsWith('.css'))), icon = readFileSync(new URL('icon.svg', dist)).toString('base64');

let html = readFileSync(new URL('index.html', dist), 'utf8');
html = swap(html, /<html /g, () => '<html data-single ', 1);
html = swap(html, /href="\.\/icon\.svg"/g, () => `href="data:image/svg+xml;base64,${icon}"`, 1);
html = swap(html, /\s*<link rel="manifest"[^>]*>/g, () => '', 1);
html = swap(html, /<link rel="stylesheet"[^>]*>/g, () => `<style>${css}</style>`, 1);
html = swap(html, /\s*<script type="module"[^>]*><\/script>/g, () => '', 1);
html = swap(html, /<\/title>/g, () => '</title>\n  <meta name="claude:search" content="Ultrasonic testing (NDT) simulator with four pages: conventional UT, TOFD, phased array (PAUT) and total focusing (TFM). Set a probe, a wedge, a steel plate and flaws, and see the A-scan, scan images and readings change. Dark technical page with canvas plots, in English, French and Arabic. Planning and training aid only.">', 1);
html = swap(html, /<\/body>/g, () => `<script type="module">${js}</script>\n</body>`, 1);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('UltraSim-NDT.html', out), html);
console.log(`release/UltraSim-NDT.html: ${Math.round(html.length / 1024)} KB`);
