import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const target = opt('--url', resolve(root, 'index.html'));
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
const name = opt('--name', 'shot');
const outDir = resolve(root, opt('--out-dir', 'preview'));
const width = Number(opt('--width', 1440));
const height = Number(opt('--height', 900));
const waitMs = Number(opt('--wait', 1400));
const waitAfter = Number(opt('--wait-after', 900));
const evalExpr = opt('--eval', '');
const evalAfter = opt('--eval-after', '');
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'snowveil-snap-'));
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`, '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
let exitCode = 0;
let ws = null;
try {
  const portFile = join(profileDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) {
    if (existsSync(portFile)) {
      const lines = (await import('node:fs')).readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0]) port = Number(lines[0]);
    }
    if (!port) await sleep(100);
  }
  let page = null;
  for (let i = 0; i < 50 && !page; i++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    page = list.find((t) => t.type === 'page');
    if (!page) await sleep(120);
  }
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', () => rej(new Error('ws error')), { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const errors = [];
  const logs = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result || {});
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails || {};
      errors.push(d.exception?.description || d.text || 'exception');
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
      if (msg.params.type === 'error') errors.push(text);
      logs.push(`${msg.params.type}: ${text}`);
    }
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const t0 = Date.now();
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 300 && !ready && errors.length === 0; i++) {
    try {
      ready = await evaluate('Boolean(window.__SNOWVEIL__ && window.__SNOWVEIL__.getState().ready)');
    } catch {}
    if (!ready) await sleep(120);
  }
  const readyMs = Date.now() - t0;
  await sleep(waitMs);
  let evalResult = null;
  if (evalExpr) evalResult = await evaluate(evalExpr);
  if (evalExpr || evalAfter) await sleep(waitAfter);
  if (evalAfter) evalResult = await evaluate(evalAfter);
  if (evalAfter) await sleep(waitAfter);
  const state = await evaluate('(() => { try { return window.__SNOWVEIL__.getState(); } catch (e) { return { error: String(e) }; } })()');
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const out = join(outDir, `${name}.png`);
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(JSON.stringify({ name, readyMs, state, evalResult, errors, logs: logs.slice(-8), shot: out }, null, 2));
  if (errors.length) exitCode = 1;
} catch (e) {
  console.error('SNAP_FAILED:', e.stack || e.message || e);
  exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  if (browser.pid) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
    else browser.kill('SIGKILL');
  }
  await sleep(350);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(exitCode);