import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_NAME = '深海邮局.html';
const t0 = Date.now();
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const cssRe = /<link[^>]*rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/;
const cm = html.match(cssRe);
if (!cm) throw new Error('stylesheet link not found');
const css = fs.readFileSync(path.join(root, cm[1]), 'utf8');
html = html.replace(cm[0], () => `<style>\n${css}\n</style>`);

const order = [];
html = html.replace(/<script src="([^"]+)"><\/script>\s*/g, (m, src) => {
  order.push(src);
  return '';
});

let combined = '';
const stats = [];
for (const src of order) {
  let js = fs.readFileSync(path.join(root, src), 'utf8');
  if (src.includes('three.min.js')) js = js.replace(/^console\.warn\(/, 'void (');
  js = js.replace(/<\/script/gi, '<\\/script');
  combined += `/* ===== ${src} ===== */\n${js}\n;\n`;
  stats.push(`${path.basename(src)}:${(js.length / 1024).toFixed(0)}KB`);
}
if (!order.length) throw new Error('no script tags found in index.html');
if (!html.includes('</body>')) throw new Error('no </body> in index.html');
html = html.replace('</body>', () => `<script>\n${combined}</script>\n</body>`);

const outPath = path.join(root, OUT_NAME);
fs.writeFileSync(outPath, html, 'utf8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(0);
console.log(`[single] wrote ${outPath} (${kb} KB) in ${((Date.now() - t0) / 1000).toFixed(1)}s\n  ${stats.join(' ')}`);
