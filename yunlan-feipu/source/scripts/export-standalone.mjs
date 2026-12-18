import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'dist', 'index.html');
const target = resolve(root, '云岚飞瀑.html');

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);

const kb = (statSync(target).size / 1024).toFixed(1);
console.log(`Standalone single-file build ready: ${target} (${kb} KB)`);