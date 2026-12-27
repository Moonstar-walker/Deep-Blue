import { copyFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'dist', 'index.html');
const dst = join(root, '帝国时代2.html');
copyFileSync(src, dst);
console.log('standalone exported:', dst, `(${(statSync(dst).size / 1024).toFixed(1)} KB)`);