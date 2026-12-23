import { copyFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'dist', 'index.html');
const target = path.join(root, '星愿圣诞树.html');

if (!existsSync(source)) {
  throw new Error('dist/index.html not found, run vite build first');
}
copyFileSync(source, target);
const size = statSync(target).size;
console.log(`standalone exported: ${target} (${(size / 1024).toFixed(1)} KB)`);