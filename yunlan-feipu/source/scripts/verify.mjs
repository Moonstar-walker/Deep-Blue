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

const target = option('--url', option('--file', resolve(root, '云岚飞瀑.html')));
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
const outDir = resolve(root, option('--out-dir', 'preview'));
const prefix = option('--prefix', '');
const width = Number(option('--width', 1440));
const height = Number(option('--height', 900));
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
const browserPath = chromeCandidates.find((candidate) => existsSync(candidate));
if (!browserPath) throw new Error('Chrome or Edge was not found. Set CHROME_PATH to a Chromium-based browser executable.');

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.ws = null;
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolvePromise, rejectPromise) => {
      this.ws.addEventListener('open', resolvePromise, { once: true });
      this.ws.addEventListener('error', () => rejectPromise(new Error('CDP websocket failed to open')), { once: true });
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
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise });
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
    } catch {
      // Ignore socket shutdown errors.
    }
  }
}

async function waitForFile(filePath, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(filePath)) {
      const content = readFileSync(filePath, 'utf8').trim().split(/\r?\n/);
      if (content.length >= 2 && content[0]) return { port: Number(content[0]), wsPath: content[1].trim() };
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${filePath}`);
}

mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'cloudveil-verify-'));
const browser = spawn(
  browserPath,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    '--force-device-scale-factor=1',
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
  if (!pageTarget) throw new Error('No Chrome page target was found');

  client = new CDP(pageTarget.webSocketDebuggerUrl);
  await client.connect();

  const errors = [];
  const consoleMessages = [];
  const networkRequests = [];
  client.on('Network.requestWillBeSent', (event) => {
    if (event.request?.url) networkRequests.push(event.request.url);
  });
  client.on('Runtime.exceptionThrown', (event) => {
    const detail = event.exceptionDetails || {};
    errors.push(`exception: ${detail.text || 'unknown'} ${detail.exception?.description || ''}`.trim());
  });
  client.on('Runtime.consoleAPICalled', (event) => {
    const text = (event.args || [])
      .map((arg) => (arg.value !== undefined ? String(arg.value) : arg.description || ''))
      .join(' ');
    consoleMessages.push({ type: event.type, text });
    if (event.type === 'error') errors.push(`console.error: ${text}`);
  });
  client.on('Log.entryAdded', (event) => {
    const entry = event.entry || {};
    if (entry.level === 'error') errors.push(`log: ${entry.text}`);
  });

  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await client.send('Network.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const evaluate = async (expression) => {
    const response = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'Evaluation failed');
    }
    return response.result?.value;
  };

  const waitFor = async (expression, timeoutMs = 20000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await evaluate(expression)) return Date.now() - start;
      await sleep(120);
    }
    throw new Error(`Timed out waiting for: ${expression}`);
  };

  const screenshot = async (name) => {
    const result = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const file = join(outDir, `${prefix}${name}.png`);
    writeFileSync(file, Buffer.from(result.data, 'base64'));
    return file;
  };

  const readDebug = () =>
    evaluate(`(() => {
      const d = window.__sceneDebug;
      return {
        ready: d.ready,
        fps: d.fps,
        fpsAvg: d.fpsAvg,
        frames: d.frames,
        voxelCount: d.voxelCount,
        quality: d.quality,
        mood: d.mood,
        calls: d.calls,
        triangles: d.triangles,
        counts: d.counts,
        view: d.getView(),
        renderer: d.getRendererInfo(),
      };
    })()`);

  const loadStart = Date.now();
  await client.send('Page.navigate', { url });
  const readyMs = await waitFor('Boolean(window.__sceneDebug && window.__sceneDebug.ready)', 25000);
  const loadedInMs = Date.now() - loadStart;
  await sleep(1800);

  const initial = await readDebug();
  const dom = await evaluate(`(() => ({
    title: document.title,
    bodyClass: document.body.className,
    moodAttr: document.body.dataset.mood,
    fpsLabel: document.getElementById('fpsValue').textContent,
    voxelLabel: document.getElementById('voxelValue').textContent,
    modeLabel: document.getElementById('hudMode').textContent,
    tourPressed: document.getElementById('tourBtn').getAttribute('aria-pressed'),
    activeMood: document.querySelector('.mood.is-active')?.dataset.mood,
    loaderHidden: getComputedStyle(document.getElementById('loader')).visibility === 'hidden',
    canvas: { width: document.getElementById('scene').width, height: document.getElementById('scene').height }
  }))()`);

  const shots = {};
  shots.dawn = await screenshot('dawn');

  const sampleFps = async (durationMs, tag) => {
    const samples = [];
    const startFrames = (await readDebug()).frames;
    const start = Date.now();
    while (Date.now() - start < durationMs) {
      await sleep(550);
      const state = await readDebug();
      samples.push({ fps: state.fps, quality: state.quality });
    }
    const endState = await readDebug();
    const elapsedSec = (Date.now() - start) / 1000;
    const measuredAvg = Number(((endState.frames - startFrames) / elapsedSec).toFixed(1));
    return {
      tag,
      samples: samples.map((s) => s.fps),
      min: Math.min(...samples.map((s) => s.fps)),
      max: Math.max(...samples.map((s) => s.fps)),
      average: measuredAvg,
      quality: endState.quality,
    };
  };

  const fpsDawn = await sampleFps(4200, 'dawn-auto-orbit');

  await evaluate(`document.querySelector('.mood[data-mood="dusk"]').click()`);
  await sleep(3000);
  const duskState = await evaluate(`(() => ({ mood: window.__sceneDebug.mood, attr: document.body.dataset.mood, mode: document.getElementById('hudMode').textContent, active: document.querySelector('.mood.is-active')?.dataset.mood }))()`);
  shots.dusk = await screenshot('dusk');
  const fpsDusk = await sampleFps(2300, 'dusk-auto-orbit');

  await evaluate(`document.querySelector('.mood[data-mood="night"]').click()`);
  await sleep(3000);
  const nightState = await evaluate(`(() => ({ mood: window.__sceneDebug.mood, attr: document.body.dataset.mood, mode: document.getElementById('hudMode').textContent, active: document.querySelector('.mood.is-active')?.dataset.mood }))()`);
  shots.night = await screenshot('night');

  await evaluate(`document.querySelector('.mood[data-mood="dawn"]').click()`);
  await sleep(2700);

  const tourToggle1 = await evaluate(`(() => { document.getElementById('tourBtn').click(); return { pressed: document.getElementById('tourBtn').getAttribute('aria-pressed'), label: document.getElementById('tourLabel').textContent }; })()`);
  await sleep(250);
  const tourToggle2 = await evaluate(`(() => { document.getElementById('tourBtn').click(); return { pressed: document.getElementById('tourBtn').getAttribute('aria-pressed'), label: document.getElementById('tourLabel').textContent }; })()`);
  await sleep(2100);
  const tourResumed = await evaluate(`window.__sceneDebug.getView()`);

  const beforeDrag = await evaluate(`window.__sceneDebug.getView()`);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: width * 0.52, y: height * 0.5, button: 'left', buttons: 1, clickCount: 1 });
  for (let step = 1; step <= 12; step++) {
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: width * (0.52 + step * 0.018),
      y: height * (0.5 - step * 0.004),
      button: 'left',
      buttons: 1,
    });
    await sleep(25);
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: width * 0.736, y: height * 0.452, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(500);
  const afterDrag = await evaluate(`window.__sceneDebug.getView()`);
  const dragDistance = Number(
    Math.hypot(
      afterDrag.position[0] - beforeDrag.position[0],
      afterDrag.position[1] - beforeDrag.position[1],
      afterDrag.position[2] - beforeDrag.position[2],
    ).toFixed(2),
  );

  await evaluate(`document.getElementById('tourBtn').click()`);
  await sleep(2100);
  const tourAfterDrag = await evaluate(`({ view: window.__sceneDebug.getView(), pressed: document.getElementById('tourBtn').getAttribute('aria-pressed') })`);

  await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(450);
  const resized = await evaluate(`(() => {
    const canvas = document.getElementById('scene');
    return { inner: [innerWidth, innerHeight], canvas: [canvas.width, canvas.height], ratioOk: Math.abs(canvas.width / canvas.height - innerWidth / innerHeight) < 0.02 };
  })()`);
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(400);

  const selfContained = await evaluate(`document.querySelectorAll('script[src], link[rel="stylesheet"]').length === 0`);
  const externalRequests = networkRequests.filter((requestUrl) => !/^(file:|data:|blob:|https?:\/\/(127\.0\.0\.1|localhost)|wss?:\/\/(127\.0\.0\.1|localhost))/.test(requestUrl));
  const errorsSnapshot = [...errors];
  const fpsValues = [...fpsDawn.samples, ...fpsDusk.samples];
  const minSampled = Math.min(...fpsValues);
  const avgFps = Number(((fpsDawn.average + fpsDusk.average) / 2).toFixed(1));

  await sleep(300);
  const finalState = await readDebug();
  const report = {
    ok:
      errorsSnapshot.length === 0 &&
      initial.ready &&
      initial.mood === 'dawn' &&
      dom.loaderHidden &&
      dragDistance > 0.5 &&
      resized.ratioOk &&
      externalRequests.length === 0,
    generatedAt: new Date().toISOString(),
    url,
    viewport: { width, height, deviceScaleFactor: 1 },
    browser: browserPath,
    loadedInMs,
    readyMs,
    dom,
    initial,
    fps: { dawn: fpsDawn, dusk: fpsDusk, average: avgFps, minSampled, meets30fps: minSampled >= 30 },
    moods: { dusk: duskState, night: nightState },
    interactions: {
      tourPause: tourToggle1,
      tourResumeClick: tourToggle2,
      tourResumed: { pressed: tourResumed.tourOn, position: tourResumed.position },
      dragBefore: beforeDrag,
      dragAfter: afterDrag,
      dragDistance,
      tourAfterDrag,
      resized,
    },
    selfContained,
    network: { totalRequests: networkRequests.length, externalRequests },
    final: finalState,
    shots,
    errors: errorsSnapshot,
    consoleTail: consoleMessages.slice(-8),
  };

  writeFileSync(join(outDir, `${prefix}verify-report.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok: report.ok,
    loadedInMs,
    voxelCount: initial.voxelCount,
    counts: initial.counts,
    renderer: initial.renderer,
    fps: report.fps,
    moods: report.moods,
    loaderHidden: dom.loaderHidden,
    tourPause: tourToggle1,
    tourResumed: tourAfterDrag.pressed,
    dragDistance,
    resized,
    selfContained,
    externalRequests,
    errors: errorsSnapshot,
    shots,
  }, null, 2));
  if (!report.ok) exitCode = 1;
} catch (error) {
  console.error('VERIFY_FAILED:', error.stack || error.message || error);
  exitCode = 1;
} finally {
  client?.close();
  if (browser.pid) {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      browser.kill('SIGKILL');
    }
  }
  await sleep(400);
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // Chromium may keep a lock briefly after exit.
  }
}

process.exit(exitCode);