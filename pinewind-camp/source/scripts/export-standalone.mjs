import { copyFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'dist', 'index.html');
const target = path.join(root, '松风营地.html');
if (!existsSync(source)) throw new Error('dist/index.html not found, run vite build first');
copyFileSync(source, target);
console.log(`standalone exported: ${target} (${(statSync(target).size / 1024).toFixed(1)} KB)`);
