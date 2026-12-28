import { build } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist-single');
const OUT_NAME = '星辰与钟表.html';

const t0 = Date.now();
await build({
  root,
  configFile: false,
  base: './',
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2020',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 8000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});

const htmlPath = path.join(outDir, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

const scriptRe = /<script[^>]*src="\.?\/?([^"]+\.js)"[^>]*><\/script>/;
const styleRe = /<link[^>]*rel="stylesheet"[^>]*href="\.?\/?([^"]+\.css)"[^>]*>/;
const sm = html.match(scriptRe);
const lm = html.match(styleRe);
if (!sm) throw new Error('bundle script tag not found in dist html');
if (!lm) throw new Error('bundle style tag not found in dist html');

let js = fs.readFileSync(path.join(outDir, sm[1]), 'utf8');
const css = fs.readFileSync(path.join(outDir, lm[1]), 'utf8');
js = js.replace(/<\/script/gi, '<\\/script');

const stems = ['base', 'phase2', 'lastspell'];
const data = {};
for (const s of stems) {
  const p = path.join(root, 'assets', 'bgm', s + '.ogg');
  if (!fs.existsSync(p)) throw new Error('missing stem ' + p);
  data[s] = 'data:audio/ogg;base64,' + fs.readFileSync(p).toString('base64');
}
const bgmScript = '<script>window.__BGM_DATA__=' + JSON.stringify(data) + ';</script>';

html = html.replace(lm[0], () => '<style>' + css + '</style>');
html = html.replace(sm[0], () => bgmScript + '\n<script type="module">' + js + '</script>');

const outPath = path.join(root, OUT_NAME);
fs.writeFileSync(outPath, html, 'utf8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(0);
console.log(`[single] wrote ${outPath} (${kb} KB) in ${((Date.now() - t0) / 1000).toFixed(1)}s  js=${(js.length / 1024).toFixed(0)}KB css=${(css.length / 1024).toFixed(0)}KB`);