import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browserPath = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => existsSync(p));
const profileDir = mkdtempSync(join(tmpdir(), 'po-dbg-'));
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, '--window-size=1280,720', '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
let ws;
try {
  const portFile = join(profileDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 150 && !port; i++) { if (existsSync(portFile)) { const l = readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (l[0]) port = Number(l[0]); } if (!port) await sleep(80); }
  let page = null;
  for (let i = 0; i < 60 && !page; i++) { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); page = list.find((t) => t.type === 'page'); if (!page) await sleep(100); }
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', () => rej(new Error('ws')), { once: true }); });
  let nid = 1; const pending = new Map(); const logs = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result || {}); }
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + (m.params.args || []).map((a) => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ').slice(0, 400));
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 500));
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const id = nid++; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return 'ERR: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  await send('Page.enable'); await send('Runtime.enable');
  const url = pathToFileURL(join(root, '深海邮局.html')).href + '?shot=1';
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 800 && !ready; i++) { ready = await ev('Boolean(window.__app && window.__app.ready)'); if (!ready) await sleep(200); }
  console.log('ready', ready);
  await ev('__app.app.manual = true; __app.app.headless = true;');
  const script = process.argv[2] ? readFileSync(resolve(process.argv[2]), 'utf8') : null;
  if (script) {
    const steps = script.split('\n---\n');
    for (const s of steps) {
      const out = await ev(s.trim());
      console.log('>>', s.trim().slice(0, 80).replace(/\n/g, ' '), '\n  =>', typeof out === 'string' ? out : JSON.stringify(out));
    }
  }
  console.log('logs:', logs.slice(-20).join('\n'));
} catch (e) { console.log('DBG fatal', e); } finally { try { ws && ws.close(); } catch (_) {} try { browser.kill(); } catch (_) {} await sleep(500); try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {} }
