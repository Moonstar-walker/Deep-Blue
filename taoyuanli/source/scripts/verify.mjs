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
const prefix = option('--prefix', '');
const width = Number(option('--width', 1440));
const height = Number(option('--height', 900));
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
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
    this.ws = null;
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', () => rej(new Error('CDP websocket failed to open')), { once: true });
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
const profileDir = mkdtempSync(join(tmpdir(), 'taoyuan-verify-'));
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
  if (!pageTarget) throw new Error('No Chrome page target');

  client = new CDP(pageTarget.webSocketDebuggerUrl);
  await client.connect();

  const errors = [];
  const warnings = [];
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
    if (event.type === 'warning') warnings.push(`console.warn: ${text}`);
  });
  client.on('Log.entryAdded', (event) => {
    const entry = event.entry || {};
    if (entry.level === 'error') errors.push(`log: ${entry.text}`);
    if (entry.level === 'warning') warnings.push(`log.warn: ${entry.text}`);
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
  const waitFor = async (expression, timeoutMs = 30000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await evaluate(expression)) return Date.now() - start;
      await sleep(120);
    }
    throw new Error(`Timed out waiting for: ${expression}`);
  };
  const screenshot = async (name) => {
    const result = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const out = join(outDir, `${prefix}${name}.png`);
    writeFileSync(out, Buffer.from(result.data, 'base64'));
    return out;
  };
  const getState = () => evaluate('window.__TAOYUAN__.getState()');
  const getDom = () =>
    evaluate(`(() => ({
      title: document.title,
      mode: document.body.dataset.mode,
      timeLabel: document.getElementById('timeLabel')?.textContent,
      timeBtn: document.getElementById('timeBtn')?.textContent,
      resetBtn: document.getElementById('resetBtn')?.textContent,
      loaderHidden: getComputedStyle(document.getElementById('loader')).display === 'none' || getComputedStyle(document.getElementById('loader')).visibility === 'hidden',
      titleCanvas: (() => { const c = document.getElementById('titleCanvas'); return [c.width, c.height]; })(),
      canvas: (() => { const c = document.getElementById('scene'); return [c.width, c.height, c.clientWidth, c.clientHeight]; })(),
      externalTags: document.querySelectorAll('script[src], link[rel="stylesheet"]').length,
      buttonsVisible: ['timeBtn', 'resetBtn'].every((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 20 && r.height > 10; }),
    }))()`);

  const sampleFps = async (durationMs, tag, action = null) => {
    const samples = [];
    const start = await evaluate('({ frames: window.__TAOYUAN__.getState().frames, t: performance.now() })');
    const actionPromise = action ? action() : Promise.resolve();
    const loopStart = Date.now();
    while (Date.now() - loopStart < durationMs) {
      await sleep(520);
      const s = await getState();
      samples.push({ fps: Number(s.fps.toFixed(1)), dpr: Number(s.dpr.toFixed(2)) });
    }
    await actionPromise;
    const end = await evaluate('({ frames: window.__TAOYUAN__.getState().frames, t: performance.now() })');
    const elapsed = (end.t - start.t) / 1000;
    const state = await getState();
    return {
      tag,
      fps: Number(((end.frames - start.frames) / elapsed).toFixed(1)),
      samples,
      minSampled: Math.min(...samples.map((s) => s.fps)),
      dpr: Number(state.dpr.toFixed(2)),
      qualityScale: Number(state.qualityScale.toFixed(2)),
    };
  };

  const loadStart = Date.now();
  await client.send('Page.navigate', { url });
  const readyMs = await waitFor('Boolean(window.__TAOYUAN__ && window.__TAOYUAN__.ready)', 35000);
  const loadedInMs = Date.now() - loadStart;
  await sleep(1600);
  const timings = await evaluate('window.__TAOYUAN__.debug.world.timings');
  const domDay = await getDom();
  await sleep(1700);
  const initial = await getState();
  const shots = {};
  shots.day = await screenshot('day');

  const fpsDay = await sampleFps(3200, 'day-idle-orbit');

  const beforeDrag = await getState();
  const fpsDrag = await sampleFps(2600, 'day-dragging', async () => {
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: width * 0.5, y: height * 0.48, button: 'left', buttons: 1, clickCount: 1 });
    for (let step = 1; step <= 16; step++) {
      await sleep(120);
      const x = width * 0.5 + step * 13;
      const y = height * 0.48 - step * 2.2;
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      if (step === 8) await sleep(500);
    }
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: width * 0.5 + 208, y: height * 0.48 - 35, button: 'left', buttons: 0, clickCount: 1 });
  });
  await sleep(500);
  const afterDrag = await getState();
  const dragDelta = {
    az: Number((afterDrag.camera.az - beforeDrag.camera.az).toFixed(3)),
    polar: Number((afterDrag.camera.polar - beforeDrag.camera.polar).toFixed(3)),
    cameraMoved: Number(
      Math.hypot(
        afterDrag.camera.x - beforeDrag.camera.x,
        afterDrag.camera.y - beforeDrag.camera.y,
        afterDrag.camera.z - beforeDrag.camera.z,
      ).toFixed(2),
    ),
  };

  const beforeWheel = await getState();
  await client.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: width * 0.5, y: height * 0.5, deltaX: 0, deltaY: -420 });
  await sleep(900);
  const afterWheel = await getState();
  const wheelDelta = Number((afterWheel.camera.radius - beforeWheel.camera.radius).toFixed(2));

  await evaluate(`document.getElementById('resetBtn').click()`);
  await sleep(2200);
  const afterReset = await getState();

  const beforeKeys = await getState();
  const keyDown = (code, key, vk) =>
    client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  const keyUp = (code, key, vk) =>
    client.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await keyDown('KeyW', 'w', 87);
  await sleep(900);
  const duringKeys = await getState();
  await keyUp('KeyW', 'w', 87);
  await sleep(300);
  const afterKeys = await getState();
  const keyMove = {
    dz: Number((afterKeys.player.z - beforeKeys.player.z).toFixed(2)),
    dx: Number((afterKeys.player.x - beforeKeys.player.x).toFixed(2)),
    dirMoving: duringKeys.player.dir,
    movingFlag: duringKeys.player.moving,
    stoppedFlag: afterKeys.player.moving,
  };

  const clickTarget = { x: 0.2, z: 19.0 };
  const clickPoint = await evaluate('window.__TAOYUAN__.debug.project(0.2, 0, 19.0)');
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: clickPoint.x, y: clickPoint.y, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(60);
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: clickPoint.x, y: clickPoint.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(2600);
  const afterClickMove = await getState();
  const clickMove = {
    target: clickTarget,
    screen: { x: Math.round(clickPoint.x), y: Math.round(clickPoint.y) },
    player: { x: Number(afterClickMove.player.x.toFixed(2)), z: Number(afterClickMove.player.z.toFixed(2)) },
    distance: Number(Math.hypot(afterClickMove.player.x - clickTarget.x, afterClickMove.player.z - clickTarget.z).toFixed(2)),
  };

  const bridgeTeleport = await evaluate('window.__TAOYUAN__.teleport(-26.3, -8.4)');
  await sleep(450);
  const bridgeState = await getState();
  await evaluate(`window.__TAOYUAN__.teleport(4.6, -6.6); window.__TAOYUAN__.setView({ x: 4.2, y: 3.0, z: -6.2, az: 0.07, polar: 0.99, radius: 62 });`);
  await sleep(2500);
  shots.courtyard = await screenshot('courtyard');
  await evaluate('window.__TAOYUAN__.resetView()');
  await sleep(2000);

  await sleep(600);
  const fpsBeforeNight = await getState();
  await evaluate(`document.getElementById('timeBtn').click()`);
  await sleep(3200);
  const domNight = await getDom();
  const nightState = await getState();
  const nightUniforms = await evaluate(`(() => { const p = window.__TAOYUAN__.debug.post; return { bloom: p.finalPass.uniforms.uBloom.value, night: p.gradePass.uniforms.uNight.value, exposure: window.__TAOYUAN__.debug.renderer.toneMappingExposure }; })()`);
  shots.night = await screenshot('night');
  const fpsNight = await sampleFps(2600, 'night-idle-orbit');

  await keyDown('KeyN', 'n', 78);
  await keyUp('KeyN', 'n', 78);
  await sleep(3000);
  const domBackDay = await getDom();
  const backDayState = await getState();

  await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(700);
  const resized = await evaluate(`(() => {
    const c = document.getElementById('scene');
    return { inner: [innerWidth, innerHeight], canvas: [c.width, c.height], ratioOk: Math.abs(c.width / c.height - innerWidth / innerHeight) < 0.02 };
  })()`);
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(700);

  const finalState = await getState();
  const externalRequests = networkRequests.filter((u) => !/^(file:|data:|blob:|https?:\/\/(127\.0\.0\.1|localhost)|wss?:\/\/(127\.0\.0\.1|localhost))/.test(u));
  const selfContained = await evaluate(`document.querySelectorAll('script[src], link[rel="stylesheet"]').length === 0 && !document.querySelector('img[src^="http"], video, audio')`);

  const fpsMin = Math.min(fpsDay.fps, fpsDrag.fps, fpsNight.fps);
  const checks = {
    noErrors: errors.length === 0,
    ready: initial.ready === true,
    loaderHidden: domDay.loaderHidden === true,
    selfContained,
    noExternalRequests: externalRequests.length === 0,
    dayMode: initial.mode === 'day' && domDay.mode === 'day' && domDay.timeLabel.includes('昼'),
    dayFullView: initial.camera.radius > 140 && initial.camera.radius < 170 && initial.camera.polar > 0.9 && initial.camera.polar < 1.12,
    fpsDay: fpsDay.fps >= 30,
    fpsDrag: fpsDrag.fps >= 30,
    fpsNight: fpsNight.fps >= 30,
    dragOrbit: Math.abs(dragDelta.az) > 0.15 && dragDelta.cameraMoved > 3,
    wheelZoom: wheelDelta < -5,
    resetView: Math.abs(afterReset.camera.radius - initial.camera.radius) < 2 && Math.abs(afterReset.camera.az - initial.camera.az) < 0.12,
    wasdMove: keyMove.dz < -2 && keyMove.movingFlag === true && keyMove.stoppedFlag === false,
    clickMove: clickMove.distance < 0.7,
    bridgeWalk: Math.abs(bridgeState.player.x + 26.3) < 0.2 && bridgeState.player.y > 0.5,
    nightMode: nightState.mode === 'night' && domNight.mode === 'night' && domNight.timeLabel.includes('夜') && nightState.night > 0.97,
    selectiveBloom: nightUniforms.bloom > 0.7 && nightUniforms.night > 0.97,
    backToDay: backDayState.mode === 'day' && domBackDay.mode === 'day' && backDayState.night < 0.03,
    resizeOk: resized.ratioOk === true,
  };
  const ok = Object.values(checks).every(Boolean);
  const report = {
    ok,
    generatedAt: new Date().toISOString(),
    artifact: file,
    viewport: { width, height, deviceScaleFactor: 1 },
    browser: browserPath,
    loadedInMs,
    readyMs,
    timings,
    domDay,
    domNight,
    domBackDay,
    initial,
    night: { state: nightState, uniforms: nightUniforms },
    backToDay: { mode: backDayState.mode, night: backDayState.night, domMode: domBackDay.mode },
    fps: { day: fpsDay, drag: fpsDrag, night: fpsNight, min: fpsMin, meets30fps: fpsMin >= 30 },
    interactions: {
      drag: { before: beforeDrag.camera, after: afterDrag.camera, delta: dragDelta },
      wheel: { before: beforeWheel.camera.radius, after: afterWheel.camera.radius, delta: wheelDelta },
      reset: { camera: afterReset.camera },
      keyboard: keyMove,
      clickMove,
      bridge: { teleport: bridgeTeleport, player: bridgeState.player },
      resize: resized,
    },
    checks,
    selfContained,
    network: { totalRequests: networkRequests.length, externalRequests },
    final: finalState,
    shots,
    errors,
    warnings,
    consoleTail: consoleMessages.slice(-8),
  };
  writeFileSync(join(outDir, `${prefix}verify-report.json`), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        ok,
        loadedInMs,
        readyMs,
        timings,
        fps: { day: fpsDay.fps, drag: fpsDrag.fps, night: fpsNight.fps, dprDay: fpsDay.dpr, dprNight: fpsNight.dpr },
        checks,
        nightUniforms,
        dragDelta,
        wheelDelta,
        keyMove,
        clickMove,
        bridge: { x: bridgeState.player.x, y: bridgeState.player.y, z: bridgeState.player.z },
        resized,
        errors,
        warnings,
        shots,
      },
      null,
      2,
    ),
  );
  if (!ok) exitCode = 1;
} catch (error) {
  console.error('VERIFY_FAILED:', error.stack || error.message || error);
  exitCode = 1;
} finally {
  client?.close();
  if (browser.pid) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
    else browser.kill('SIGKILL');
  }
  await sleep(400);
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {}
}
process.exit(exitCode);