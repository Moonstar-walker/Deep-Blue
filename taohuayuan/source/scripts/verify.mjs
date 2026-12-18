// Headless check of the built page through the Chrome DevTools Protocol:
// loads the scene, records console errors, takes screenshots, tests input and measures the frame rate.
//   node scripts/verify.mjs [--file path|url] [--width 1440] [--height 900] [--measure 6] [--no-shots] [--shots "name|js;;name|js"] [--prefix hd-]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const target = option('--file', resolve(root, '..', '世外桃源.html'));
const query = option('--query', '');
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
const fullUrl = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url;
const outDir = resolve(root, option('--out-dir', 'preview'));
const width = Number(option('--width', 1440));
const height = Number(option('--height', 900));
const prefix = option('--prefix', '');
const measure = Number(option('--measure', 6));
const shotsArg = option('--shots', '');

const SHOTS = [
  { name: 'day', js: 's.setMode("day", true); s.teleport(-8.3, 1.2); s.zoom(26);', wait: 1500 },
  { name: 'house', js: 's.teleport(-5.5, -8.2); s.zoom(15);', wait: 1500 },
  { name: 'pond', js: 's.teleport(13.5, -5.2); s.zoom(24);', wait: 1500 },
  { name: 'fields', js: 's.teleport(6, 9.6); s.zoom(24);', wait: 1500 },
  { name: 'overview', js: 's.teleport(-2, 2); s.zoom(50);', wait: 1500 },
  { name: 'dusk', js: 's.teleport(-8.3, 1.2); s.zoom(26); s.setMode("dusk", true);', wait: 1500 },
  { name: 'night', js: 's.setMode("night", true);', wait: 1500 },
  { name: 'night-house', js: 's.teleport(-5.5, -8.2); s.zoom(15);', wait: 1500 },
  { name: 'night-overview', js: 's.teleport(-2, 2); s.zoom(50);', wait: 1500 },
];
const shots = shotsArg
  ? shotsArg
      .split(';;')
      .filter(Boolean)
      .map((item) => {
        const [name, js, w] = item.split('|');
        return { name, js, wait: Number(w) || 1500 };
      })
  : SHOTS;

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browserPath = chromeCandidates.find((c) => existsSync(c));
if (!browserPath) throw new Error('Chrome or Edge was not found. Set CHROME_PATH.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { resolve: ok, reject: fail } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) fail(new Error(m.error.message));
        else ok(m.result);
      } else if (m.method) {
        for (const h of this.handlers.get(m.method) || []) h(m.params);
      }
    });
  }

  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }

  send(method, params = {}, sessionId) {
    const id = ++this.nextId;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    return new Promise((ok, fail) => {
      this.pending.set(id, { resolve: ok, reject: fail });
      this.ws.send(JSON.stringify(msg));
    });
  }
}

async function waitForFile(file, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(file)) {
      const text = readFileSync(file, 'utf8').trim().split(/\r?\n/);
      if (text.length >= 2 && text[0]) return text;
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${file}`);
}

mkdirSync(outDir, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'taohuayuan-'));
const chrome = spawn(
  browserPath,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--allow-file-access-from-files',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const report = { url: fullUrl, viewport: `${width}x${height}`, console: [], exceptions: [], requests: [], shots: [], fps: null };
let exitCode = 0;

try {
  const [port, path] = await waitForFile(join(profile, 'DevToolsActivePort'), 20000);
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', () => fail(new Error('CDP socket failed')), { once: true });
  });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  report.logs = [];
  cdp.on('Runtime.consoleAPICalled', (p) => {
    const line = `${p.type}: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ')}`;
    if (p.type === 'error' || p.type === 'warning') report.console.push(line);
    else report.logs.push(line);
  });
  cdp.on('Runtime.exceptionThrown', (p) => report.exceptions.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
  cdp.on('Log.entryAdded', (p) => {
    if (p.entry.level === 'error' || p.entry.level === 'warning') report.console.push(`${p.entry.level}: ${p.entry.text}`);
  });
  cdp.on('Network.requestWillBeSent', (p) => report.requests.push(p.request.url));

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const navStart = Date.now();
  await send('Page.navigate', { url: fullUrl });
  let ready = false;
  while (!ready && Date.now() - navStart < 120000) {
    await sleep(200);
    try {
      ready = await evaluate('!!(window.__scene && window.__scene.ready)');
    } catch {
      ready = false;
    }
  }
  if (!ready) throw new Error('Scene did not become ready');
  report.readyMs = Date.now() - navStart;
  await sleep(2500);
  report.info = await evaluate('window.__scene.info()');
  report.gpu = await evaluate(`(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`);

  const jpeg = argv.includes('--jpeg');
  const snap = async (name, format = jpeg ? 'jpeg' : 'png') => {
    const shot = await send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 82 } : {}) });
    const file = join(outDir, `${prefix}${name}.${format === 'jpeg' ? 'jpg' : 'png'}`);
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
    return file;
  };
  report.shots.push({ name: 'open', file: await snap('open') });

  const evalArg = option('--eval', '');
  if (evalArg) {
    report.eval = await evaluate(evalArg);
    if (typeof report.eval === 'string' && report.eval.startsWith('data:image')) {
      writeFileSync(join(outDir, `${prefix}debug.png`), Buffer.from(report.eval.split(',')[1], 'base64'));
      report.eval = 'saved to debug.png';
    }
    await sleep(800);
  }

  if (measure > 0) {
    await evaluate('(() => { const s = window.__scene; s.setMode("day", true); s.teleport(-8.3, 1.2); s.zoom(26); })()');
    await sleep(4000);
    const near = await evaluate(`window.__scene.bench(${measure})`);
    await evaluate('window.__scene.zoom(50)');
    await sleep(2500);
    const far = await evaluate(`window.__scene.bench(${measure})`);
    await evaluate('window.__scene.zoom(26)');
    const brief = (b) => ({ avg: Number(b.fps.toFixed(1)), p95Ms: Number(b.p95Ms.toFixed(1)), worstMs: Number(b.worstMs.toFixed(1)), scale: b.scale, size: b.size });
    report.fps = { default: brief(near), overview: brief(far) };
  }

  for (const s of argv.includes('--no-shots') ? [] : shots) {
    await evaluate(`(() => { const s = window.__scene; ${s.js} })()`);
    await sleep(s.wait);
    report.shots.push({ name: s.name, file: await snap(s.name), info: await evaluate('window.__scene.info()') });
  }

  // walk test: hold W for two seconds and check that the traveller moves north
  await evaluate('(() => { const s = window.__scene; s.setMode("day", true); s.teleport(-8.3, 1.2); s.zoom(26); })()');
  await sleep(600);
  const w0 = await evaluate('window.__scene.info().pos');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
  await sleep(2000);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
  await sleep(300);
  const w1 = await evaluate('window.__scene.info().pos');
  report.walk = { from: w0, to: w1, moved: Number(Math.hypot(w1[0] - w0[0], w1[1] - w0[1]).toFixed(2)) };
  // click test: clicking the ground plans a path and the traveller follows it
  await evaluate('window.__scene.teleport(-8.3, 1.2)');
  await sleep(400);
  const c0 = await evaluate('window.__scene.info().pos');
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: width * 0.5, y: height * 0.45, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: width * 0.5, y: height * 0.45, button: 'left', clickCount: 1 });
  await sleep(2500);
  const c1 = await evaluate('window.__scene.info().pos');
  report.click = { from: c0, to: c1, moved: Number(Math.hypot(c1[0] - c0[0], c1[1] - c0[1]).toFixed(2)) };
  // long walk: from the landing over the bridge to the main house door
  const long = await evaluate('(async () => { const s = window.__scene; s.teleport(-18, 11); const ok = s.goTo(-5.5, -9.6); await new Promise((r) => setTimeout(r, 16000)); return { ok, pos: s.info().pos }; })()');
  report.route = long;
  // time controls: buttons and the T key
  await evaluate('document.querySelector(\'#mode button[data-mode="night"]\').click()');
  await sleep(3200);
  report.modeClick = await evaluate('window.__scene.info().mode');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyT', key: 't', windowsVirtualKeyCode: 84, nativeVirtualKeyCode: 84 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyT', key: 't', windowsVirtualKeyCode: 84, nativeVirtualKeyCode: 84 });
  await sleep(300);
  report.modeKey = await evaluate('window.__scene.info().mode');
  await evaluate('document.querySelector(\'#mode button[data-mode="day"]\').click()');
  report.infoAfter = await evaluate('window.__scene.info()');
  report.externalRequests = report.requests.filter((u) => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
  ws.close();
} catch (err) {
  report.error = String(err?.stack || err);
  exitCode = 1;
} finally {
  chrome.kill();
  await sleep(400);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* profile cleanup is best effort */
  }
  writeFileSync(join(outDir, `${prefix}verify-report.json`), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        error: report.error,
        readyMs: report.readyMs,
        gpu: report.gpu,
        info: report.info,
        fps: report.fps,
        walk: report.walk,
        click: report.click,
        route: report.route,
        modeClick: report.modeClick,
        modeKey: report.modeKey,
        eval: report.eval,
        infoAfter: report.infoAfter,
        console: report.console.slice(0, 12),
        consoleCount: report.console.length,
        logs: report.logs.slice(0, 12),
        exceptions: report.exceptions,
        externalRequests: report.externalRequests,
        shots: report.shots.map((s) => ({ file: s.file, fps: s.info?.fps, scale: s.info?.scale, size: s.info?.size })),
      },
      null,
      2,
    ),
  );
  process.exit(exitCode);
}



