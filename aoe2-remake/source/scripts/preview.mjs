import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const flag = (name) => args.includes(name);
const rawTarget = opt('--url', opt('--file', join(root, '帝国时代2.html')));
const url = /^(https?|file):/.test(rawTarget) ? rawTarget : pathToFileURL(resolve(root, rawTarget)).href;
const outDir = resolve(root, opt('--out-dir', 'preview/raw'));
const width = Number(opt('--width', 1440));
const height = Number(opt('--height', 900));
const shotsFile = opt('--shots-file', '');
const name = opt('--name', 'shot');
const evalJs = opt('--eval', '');
const evalFile = opt('--eval-file', '');
const settleMs = Number(opt('--settle', 1500));
const preEval = opt('--pre', '');
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'aoe2-'));
const browser = spawn(browserPath, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
  '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', 'about:blank',
], { stdio: 'ignore' });

let ws = null;
const errors = [];
const warnings = [];
let nextId = 1;
const pending = new Map();
try {
  const portFile = join(profileDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 150 && !port; i++) {
    if (existsSync(portFile)) { const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (lines[0]) port = Number(lines[0]); }
    if (!port) await sleep(80);
  }
  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    page = list.find((t) => t.type === 'page');
    if (!page) await sleep(100);
  }
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', () => rej(new Error('ws error')), { once: true }); });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result || {});
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails || {};
      errors.push(d.exception?.description || d.text || 'exception');
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
      if (msg.params.type === 'error') errors.push(text);
      else if (msg.params.type === 'warning') warnings.push(text);
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry || {};
      if (e.level === 'error') errors.push(e.text || 'log error');
      else if (e.level === 'warning') warnings.push(e.text || 'log warning');
    }
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = nextId++;
    const timer = setTimeout(() => { pending.delete(id); rej(new Error('CDP timeout: ' + method)); }, 120000);
    pending.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const capture = async (file) => {
    const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
  };
  const mouse = async (type, x, y, button = 'left', buttons = 0, clickCount = 1) => send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount });
  const click = async (x, y, button = 'left') => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, button, button === 'left' ? 1 : 2); await sleep(40); await mouse('mouseReleased', x, y, button, 0); await sleep(60); };
  const key = async (k, code, keyCode, modifiers = 0) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers }); };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const api = { send, evaluate, capture, mouse, click, key, sleep, errors, warnings, outDir, url };
  if (preEval) await evaluate(preEval);
  const t0 = Date.now();
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 300 && !ready; i++) {
    try { ready = await evaluate('Boolean(window.__app && window.__runSelfCheck)'); } catch (_) {}
    if (!ready) await sleep(100);
  }
  const loadedInMs = Date.now() - t0;
  await sleep(settleMs);

  const result = { ready, loadedInMs, errors, warnings };
  if (shotsFile) {
    const mod = await import(pathToFileURL(resolve(root, shotsFile)).href);
    result.shots = await mod.default(api, opt);
  } else {
    if (evalFile) {
      if (evalFile.endsWith('.mjs')) { const mod = await import(pathToFileURL(resolve(root, evalFile)).href); const r = await mod.default(api, opt); if (r !== undefined) result.evalResult = r; }
      else { const r = await evaluate(readFileSync(resolve(root, evalFile), 'utf8')); result.evalResult = r; }
    }
    else if (evalJs) {
      const r = await evaluate(evalJs);
      result.evalResult = r;
    }
    if (!flag('--no-shot')) {
      await sleep(400);
      const file = join(outDir, name.endsWith('.png') ? name : name + '.png');
      await capture(file);
      result.shot = file;
    }
  }
  result.errors = errors.slice();
  console.log(JSON.stringify(result, null, 1));
} catch (err) {
  console.log(JSON.stringify({ fatal: String(err && err.stack || err), errors, warnings }, null, 1));
  process.exitCode = 1;
} finally {
  try { if (ws) ws.close(); } catch (_) {}
  try { browser.kill(); } catch (_) {}
  await sleep(700);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
}