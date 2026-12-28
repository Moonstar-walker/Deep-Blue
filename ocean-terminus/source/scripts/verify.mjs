// Headless check of the built page through the Chrome DevTools Protocol:
// loads the scene, records console errors, takes screenshots and measures the frame rate.
//   node scripts/verify.mjs [--file path|url] [--width 1440] [--height 900] [--measure 8] [--no-shots] [--shots "name|js;..."]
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

const target = option('--file', resolve(root, '..', '海之终站.html'));
const query = option('--query', '');
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
const fullUrl = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url;
const outDir = resolve(root, option('--out-dir', 'preview'));
const width = Number(option('--width', 1440));
const height = Number(option('--height', 900));
const prefix = option('--prefix', '');
const measure = Number(option('--measure', 8));
const shotsArg = option('--shots', '');

const SHOTS = [
  { name: 'hero', js: 's.setQuality(1); s.setEnv("afternoon"); s.setView(0); s.setTrain("stop"); s.snap();', wait: 2600 },
  { name: 'platform', js: 's.setView(1); s.setTrain("stop"); s.snap();', wait: 2600 },
  { name: 'dusk', js: 's.setEnv("dusk"); s.setView(0); s.setTrain("stop");', wait: 2600 },
  { name: 'blue', js: 's.setEnv("blue"); s.setView(0); s.setTrain("stop");', wait: 2600 },
  { name: 'night', js: 's.setEnv("night"); s.setView(0); s.setTrain("stop");', wait: 2600 },
  { name: 'rain', js: 's.setEnv("rain"); s.setView(0); s.setTrain("stop");', wait: 2600 },
  { name: 'aerial', js: 's.setEnv("afternoon"); s.setView(4); s.setTrain("sea");', wait: 2600 },
  { name: 'follow', js: 's.setView(2); s.setTrain("sea");', wait: 2600 },
  { name: 'cabin', js: 's.setView(3); s.setTrain("sea");', wait: 2600 },
  { name: 'lighthouse', js: 's.setView(5); s.setTrain("mid");', wait: 2600 },
];
const shots = shotsArg
  ? shotsArg
      .split(';;')
      .filter(Boolean)
      .map((item) => {
        const [name, js] = item.split('|');
        return { name, js, wait: 2000 };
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
const profile = mkdtempSync(join(tmpdir(), 'ocean-terminus-'));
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

  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error' || p.type === 'warning') report.console.push(`${p.type}: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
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

  const snap = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const file = join(outDir, `${prefix}${name}.png`);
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
    await evaluate('(() => { const s = window.__scene; s.setQuality(0); s.setEnv("afternoon", true); s.setView(0); s.snap(); s.setTrain("stop"); })()');
    await sleep(11000);
    const orbit = await evaluate(`window.__scene.bench(${measure})`);
    await evaluate('(() => { const s = window.__scene; s.setView(2); s.setTrain("sea"); })()');
    await sleep(11000);
    const tour = await evaluate(`window.__scene.bench(${measure})`);
    report.fps = {
      orbit: { avg: Number(orbit.fps.toFixed(1)), p95Ms: Number(orbit.p95Ms.toFixed(1)), worstMs: Number(orbit.worstMs.toFixed(1)), quality: orbit.quality },
      follow: { avg: Number(tour.fps.toFixed(1)), p95Ms: Number(tour.p95Ms.toFixed(1)), worstMs: Number(tour.worstMs.toFixed(1)), quality: tour.quality },
    };
    await evaluate('(() => { const s = window.__scene; s.setView(0); s.setTrain("stop"); s.snap(); })()');
    await sleep(1500);
  }

  for (const s of argv.includes('--no-shots') ? [] : shots) {
    await evaluate(`(() => { const s = window.__scene; ${s.js} })()`);
    await sleep(s.wait);
    report.shots.push({ name: s.name, file: await snap(s.name) });
  }
  report.infoAfter = await evaluate('window.__scene.info()');
  // train test: the train must move on its own and the doors must open at the platform
  await evaluate('(() => { const s = window.__scene; s.setView(0); s.setTrain("run"); })()');
  await sleep(400);
  const t0 = await evaluate('window.__scene.info().train');
  await sleep(3000);
  const t1 = await evaluate('window.__scene.info().train');
  await evaluate('(() => { const s = window.__scene; s.setTrain("stop"); })()');
  await sleep(400);
  const t2 = await evaluate('window.__scene.info().train');
  report.train = { moving: { z0: t0.z, z1: t1.z, moved: Number(Math.abs(t1.z - t0.z).toFixed(1)) }, stopped: { z: t2.z, door: t2.door } };
  // walk test: hold W for two seconds on the platform and check that the camera moves
  await evaluate('(() => { const s = window.__scene; s.setView(7); s.snap(); })()');
  await sleep(700);
  const w0 = await evaluate('window.__scene.info().cam');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
  await sleep(2000);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
  await sleep(300);
  const w1 = await evaluate('window.__scene.info().cam');
  report.walk = { from: w0, to: w1, moved: Number(Math.hypot(w1[0] - w0[0], w1[2] - w0[2]).toFixed(1)) };
  // preset test: the environment buttons must switch the atmosphere
  await evaluate('(() => { const s = window.__scene; s.setView(0); s.snap(); })()');
  await sleep(500);
  await evaluate('document.querySelectorAll("#envs .chip")[1].click()');
  await sleep(4200);
  report.envClick = await evaluate('window.__scene.info().env');
  await evaluate('document.querySelectorAll("#views .chip")[1].click()');
  await sleep(600);
  report.viewClick = await evaluate('window.__scene.info().view');
  // sound button and photo mode must work without errors
  await evaluate('document.querySelector("#btnSound").click()');
  await sleep(900);
  report.soundOn = await evaluate('document.querySelector("#btnSound").classList.contains("on")');
  await evaluate('document.querySelector("#btnSound").click()');
  await evaluate('document.querySelector("#btnPhoto").click()');
  await sleep(300);
  report.photoOn = await evaluate('document.querySelector("#ui").classList.contains("photo")');
  await evaluate('document.querySelector("#btnPhoto").click()');
  await sleep(300);
  report.photoOff = await evaluate('!document.querySelector("#ui").classList.contains("photo")');
  await evaluate('(() => { const s = window.__scene; s.setEnv("afternoon"); s.setEnvUi("afternoon"); s.setView(0); s.snap(); })()');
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
  const brief = {
    error: report.error,
    readyMs: report.readyMs,
    gpu: report.gpu,
    info: report.info,
    fps: report.fps,
    train: report.train,
    walk: report.walk,
    envClick: report.envClick,
    viewClick: report.viewClick,
    soundOn: report.soundOn,
    photoOn: report.photoOn,
    photoOff: report.photoOff,
    eval: report.eval,
    console: report.console.slice(0, 10),
    consoleCount: report.console.length,
    exceptions: report.exceptions,
    externalRequests: report.externalRequests,
    shots: report.shots.map((s) => s.file),
  };
  console.log(JSON.stringify(brief, null, 2));
  process.exit(exitCode);
}
