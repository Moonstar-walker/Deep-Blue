// Copies the single-file build next to the project as 世外桃源.html.
import { copyFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'dist', 'index.html');
const target = resolve(root, '..', '世外桃源.html');

copyFileSync(source, target);
console.log(`standalone -> ${target} (${(statSync(target).size / 1024).toFixed(0)} KB)`);
