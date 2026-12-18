import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const file = option('--file', resolve(root, '桃源里.html'));
const target = option('--url', file);
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
const outDir = resolve(root, option('--out-dir', 'preview'));
const name = option('--name', 'snap');
const width = Number(option('--width', 1440));
const height = Number(option('--height', 900));
const waitMs = Number(option('--wait', 1500));
const evalExpr = option('--eval', '');
const evalAfter = option('--eval-after', '');
const waitAfter = Number(option('--wait-after', 1200));
const dprOverride = Number(option('--dpr', 1));
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const browserPath = chromeCandidates.find((candidate) => existsSync(candidate));
if (!browserPath) throw new Error('Chrome or Edge was not found');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', () => rej(new Error('CDP open failed')), { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve: done, reject: fail } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) fail(new Error(`${message.error.message} (${message.error.code})`));
        else done(message.result || {});
      } else if (message.method) {
        const list = this.handlers.get(message.method);
        if (list) for (const handler of list) handler(message.params || {});
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, handler) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(handler);
  }
  close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function waitForFile(filePath, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(filePath)) {
      const content = readFileSync(filePath, 'utf8').trim().split(/\r?\n/);
      if (content.length >= 2 && content[0]) return { port: Number(content[0]) };
    }
    await sleep(100);
  }
  throw new Error('Timeout waiting for DevToolsActivePort');
}

mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'taoyuan-snap-'));
const browser = spawn(
  browserPath,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${dprOverride}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let client = null;
let exitCode = 0;
try {
  const { port } = await waitForFile(join(profileDir, 'DevToolsActivePort'), 25000);
  let pageTarget = null;
  for (let attempt = 0; attempt < 60 && !pageTarget; attempt++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    pageTarget = list.find((item) => item.type === 'page');
    if (!pageTarget) await sleep(150);
  }
  if (!pageTarget) throw new Error('No page target');
  client = new CDP(pageTarget.webSocketDebuggerUrl);
  await client.connect();
  const errors = [];
  const consoleMessages = [];
  client.on('Runtime.exceptionThrown', (event) => {
    const detail = event.exceptionDetails || {};
    errors.push(`exception: ${detail.text || ''} ${detail.exception?.description || ''}`.trim());
  });
  client.on('Runtime.consoleAPICalled', (event) => {
    const text = (event.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
    consoleMessages.push({ type: event.type, text });
    if (event.type === 'error' || event.type === 'warning') consoleMessages.push({ type: event.type, text });
    if (event.type === 'error') errors.push(`console.error: ${text}`);
  });
  client.on('Log.entryAdded', (event) => {
    const entry = event.entry || {};
    if (entry.level === 'error') errors.push(`log: ${entry.text}`);
  });
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dprOverride, mobile: false });
  const evaluate = async (expression) => {
    const response = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'eval failed');
    }
    return response.result?.value;
  };
  const waitFor = async (expression, timeoutMs = 25000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await evaluate(expression)) return Date.now() - start;
      await sleep(120);
    }
    throw new Error(`Timeout waiting for ${expression}`);
  };
  const shot = async (suffix) => {
    const result = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const out = join(outDir, `${name}${suffix}.png`);
    writeFileSync(out, Buffer.from(result.data, 'base64'));
    return out;
  };
  const t0 = Date.now();
  await client.send('Page.navigate', { url });
  let readyMs = 0;
  try {
    readyMs = await waitFor('Boolean(window.__TAOYUAN__ && window.__TAOYUAN__.ready)', 30000);
  } catch (waitErr) {
    console.error('WAIT_FAILED', waitErr.message);
    console.error('ERRORS', JSON.stringify(errors, null, 2));
    console.error('CONSOLE', JSON.stringify(consoleMessages.slice(-25), null, 2));
    const probe = await evaluate(`(() => ({ hasApi: Boolean(window.__TAOYUAN__), title: document.title, body: document.body.innerHTML.slice(0, 300) }))()`).catch((e) => ({ evalError: String(e) }));
    console.error('PROBE', JSON.stringify(probe, null, 2));
    throw waitErr;
  }
  const loadDone = Date.now() - t0;
  await sleep(waitMs);
  const probe = evalExpr ? await evaluate(evalExpr) : null;
  if (evalExpr || evalAfter) await sleep(waitAfter);
  const state = await evaluate(`(() => { try { return window.__TAOYUAN__.getState(); } catch (e) { return { error: String(e) }; } })()`);
  const shotPath = await shot(evalAfter ? '_b' : '');
  let shotPath2 = null;
  if (evalAfter) {
    await evaluate(evalAfter);
    await sleep(waitAfter);
    shotPath2 = await shot('_c');
  }
  console.log(
    JSON.stringify(
      {
        readyMs,
        loadDone,
        probe,
        state,
        stateAfter: evalAfter ? await evaluate('window.__TAOYUAN__.getState()') : null,
        errors,
        consoleTail: consoleMessages.slice(-10),
        shots: [shotPath, shotPath2].filter(Boolean),
      },
      null,
      2,
    ),
  );
  if (errors.length) exitCode = 1;
} catch (error) {
  console.error('SNAP_FAILED:', error.stack || error.message || error);
  exitCode = 1;
} finally {
  client?.close();
  if (browser.pid) spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
  await sleep(300);
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {}
}
process.exit(exitCode);