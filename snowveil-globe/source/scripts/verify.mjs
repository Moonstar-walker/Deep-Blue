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
const file = option('--file', resolve(root, '雪绒冬境.html'));
const target = option('--url', file);
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target)).href;
const outDir = resolve(root, option('--out-dir', 'preview'));
const prefix = option('--prefix', '');
const width = Number(option('--width', 1440));
const height = Number(option('--height', 900));
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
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
      this.ws.addEventListener('error', () => rej(new Error('CDP websocket failed')), { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: done, reject: fail } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) fail(new Error(`${msg.error.message} (${msg.error.code})`));
        else done(msg.result || {});
      } else if (msg.method) {
        const list = this.handlers.get(msg.method);
        if (list) for (const fn of list) fn(msg.params || {});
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
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  close() {
    try { this.ws?.close(); } catch {}
  }
}

mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'snowveil-verify-'));
const browser = spawn(browserPath, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
  `--window-size=${width},${height}`, '--force-device-scale-factor=1', '--hide-scrollbars',
  '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });

let client = null;
let exitCode = 0;

try {
  const portFile = join(profileDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 240 && !port; i++) {
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0]) port = Number(lines[0]);
    }
    if (!port) await sleep(100);
  }
  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    page = list.find((t) => t.type === 'page');
    if (!page) await sleep(120);
  }
  client = new CDP(page.webSocketDebuggerUrl);
  await client.connect();

  const errors = [];
  const warnings = [];
  const consoleMessages = [];
  const networkRequests = [];
  client.on('Network.requestWillBeSent', (e) => { if (e.request?.url) networkRequests.push(e.request.url); });
  client.on('Runtime.exceptionThrown', (e) => {
    const detail = e.exceptionDetails || {};
    errors.push(`exception: ${detail.text || 'unknown'} ${detail.exception?.description || ''}`.trim());
  });
  client.on('Runtime.consoleAPICalled', (e) => {
    const text = (e.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
    consoleMessages.push({ type: e.type, text });
    if (e.type === 'error') errors.push(`console.error: ${text}`);
    if (e.type === 'warning') warnings.push(`console.warn: ${text}`);
  });
  client.on('Log.entryAdded', (e) => {
    const entry = e.entry || {};
    if (entry.level === 'error') errors.push(`log: ${entry.text}`);
    if (entry.level === 'warning') warnings.push(`log.warn: ${entry.text}`);
  });

  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await client.send('Network.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const evaluate = async (expression) => {
    const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'Evaluation failed');
    return r.result?.value;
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
    const shot = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const out = join(outDir, `${prefix}${name}.png`);
    writeFileSync(out, Buffer.from(shot.data, 'base64'));
    return out;
  };
  const getState = () => evaluate('window.__SNOWVEIL__.getState()');
  const mouseMove = (x, y) => client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  const mouseDown = (x, y, button = 'left') => client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'right' ? 2 : 1, clickCount: 1 });
  const mouseUp = (x, y, button = 'left') => client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
  const clickAt = async (x, y) => {
    await mouseMove(x, y);
    await sleep(40);
    await mouseDown(x, y);
    await sleep(50);
    await mouseUp(x, y);
  };
  const domState = () => evaluate(`(() => ({
    title: document.title,
    mode: document.body.dataset.mode,
    snowVal: document.getElementById('snowVal')?.textContent,
    snowActive: [...document.querySelectorAll('[data-snow]')].find((b) => b.classList.contains('active'))?.dataset.snow ?? null,
    windVal: document.getElementById('windVal')?.textContent,
    dirVal: document.getElementById('dirVal')?.textContent,
    dirArrow: document.getElementById('dirArrow')?.style.transform,
    windPreset: ['windCalm','windBreeze','windStrong'].find((id) => document.getElementById(id).classList.contains('active')) ?? null,
    timeVal: document.getElementById('timeVal')?.textContent,
    timeActive: document.getElementById('dayBtn').classList.contains('active') ? 'day' : 'night',
    loaderHidden: getComputedStyle(document.getElementById('loader')).visibility === 'hidden' || getComputedStyle(document.getElementById('loader')).display === 'none' || document.getElementById('loader').classList.contains('hidden'),
    canvas: (() => { const c = document.getElementById('scene'); return [c.width, c.height, c.clientWidth, c.clientHeight]; })(),
    panelVisible: (() => { const r = document.getElementById('panel').getBoundingClientRect(); return r.width > 100 && r.height > 100; })(),
    externalTags: document.querySelectorAll('script[src], link[rel="stylesheet"]').length,
  }))()`);

  const sampleFps = async (durationMs, tag, action = null) => {
    const samples = [];
    const start = await evaluate('({ frames: window.__SNOWVEIL__.getState().frames, t: performance.now() })');
    const actionPromise = action ? action() : Promise.resolve();
    const loopStart = Date.now();
    while (Date.now() - loopStart < durationMs) {
      await sleep(520);
      const s = await getState();
      samples.push({ fps: Number(s.fps.toFixed(1)), dpr: Number(s.dpr.toFixed(2)) });
    }
    await actionPromise;
    const end = await evaluate('({ frames: window.__SNOWVEIL__.getState().frames, t: performance.now() })');
    const elapsed = (end.t - start.t) / 1000;
    const state = await getState();
    const fps = Number(((end.frames - start.frames) / elapsed).toFixed(1));
    return { tag, fps, samples, minSampled: Math.min(...samples.map((s) => s.fps)), dpr: Number(state.dpr.toFixed(2)), qualityScale: Number(state.qualityScale.toFixed(2)) };
  };

  const loadStart = Date.now();
  await client.send('Page.navigate', { url });
  const readyMs = await waitFor('Boolean(window.__SNOWVEIL__ && window.__SNOWVEIL__.getState().ready)', 40000);
  const loadedInMs = Date.now() - loadStart;
  await sleep(1900);
  const domDay = await domState();
  const initial = await getState();
  const shots = {};
  shots.day = await screenshot('day');

  const framing = await evaluate(`(() => {
    const d = window.__SNOWVEIL__.debug;
    const V = () => d.camera.position.clone();
    const proj = (v) => window.__SNOWVEIL__.projectWorld(v.x, v.y, v.z);
    const hatTop = d.globe.hat.group.localToWorld(V().set(0.74, 1.72, 0.18));
    const az = 0.45;
    const baseFront = proj(d.globe.base.group.localToWorld(V().set(Math.sin(az) * 5.36, 0.02, Math.cos(az) * 5.36)));
    const baseLeft = proj(d.globe.base.group.localToWorld(V().set(Math.cos(az) * -5.3, 0.4, Math.sin(az) * 5.3)));
    const baseRight = proj(d.globe.base.group.localToWorld(V().set(Math.cos(az) * 5.3, 0.4, Math.sin(az) * -5.3)));
    return { hatTop: proj(hatTop), baseFront, baseLeft, baseRight, width: innerWidth, height: innerHeight };
  })()`);
  const names = await evaluate(`(() => { const s = window.__SNOWVEIL__.debug.scene; const set = new Set(); s.traverse((o) => { if (o.name) set.add(o.name); }); return [...set]; })()`);
  const requiredNames = ['sofa', 'fireplace', 'doorPivot', 'windowWreath', 'porchLantern', 'reindeer', 'woodpile', 'sled', 'heroTree', 'forest', 'chimney', 'porch', 'roof', 'santaHat', 'glassShell', 'snowTerrain', 'river', 'reindeerPatch', 'snowParticles', 'chimneySmoke'];
  const objectsPresent = requiredNames.filter((n) => names.includes(n));

  const fpsDay = await sampleFps(3000, 'day-idle');

  // hover and door interaction
  let doorScreen = await evaluate('window.__SNOWVEIL__.debug.getDoorScreen()');
  const wallScreen = await evaluate('window.__SNOWVEIL__.debug.getWallScreen()');
  await mouseMove(doorScreen.x, doorScreen.y);
  await sleep(300);
  const hoverDoor = await evaluate('window.__SNOWVEIL__.debug.getHoverInfo()');
  shots.hover = await screenshot('door_hover');
  await mouseMove(wallScreen.x, wallScreen.y);
  await sleep(300);
  const hoverWall = await evaluate('window.__SNOWVEIL__.debug.getHoverInfo()');

  await clickAt(wallScreen.x, wallScreen.y);
  await sleep(350);
  const afterWallClick = await getState();

  await mouseMove(doorScreen.x, doorScreen.y);
  await sleep(100);
  await mouseDown(doorScreen.x, doorScreen.y);
  for (let i = 1; i <= 10; i++) {
    await sleep(22);
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: doorScreen.x + i * 9, y: doorScreen.y - i * 2, button: 'left', buttons: 1 });
  }
  await mouseUp(doorScreen.x + 90, doorScreen.y - 20);
  await sleep(550);
  const afterDoorDrag = await getState();
  const dragOnDoor = {
    doorOpen: afterDoorDrag.door.open,
    progress: afterDoorDrag.door.progress,
    cameraMoved: Number(Math.abs(afterDoorDrag.camera.az - initial.camera.az).toFixed(3)),
  };
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1700);
  doorScreen = await evaluate('window.__SNOWVEIL__.debug.getDoorScreen()');
  await clickAt(doorScreen.x, doorScreen.y);
  await sleep(240);
  const doorMid = await getState();
  await sleep(1350);
  const doorOpen = await getState();
  shots.doorOpen = await screenshot('door_open');
  const pickOpen = await evaluate('window.__SNOWVEIL__.debug.getDoorScreen()');
  await mouseMove(pickOpen.x, pickOpen.y);
  await sleep(320);
  const hoverOpen = await evaluate('window.__SNOWVEIL__.debug.getHoverInfo()');
  await clickAt(pickOpen.x, pickOpen.y);
  await sleep(240);
  const doorClosing = await getState();
  await sleep(1350);
  const doorClosed = await getState();
  await mouseMove(40, height * 0.5);
  await sleep(200);

  // camera controls
  const camBefore = await getState();
  await mouseMove(330, 300);
  await mouseDown(330, 300);
  for (let i = 1; i <= 10; i++) {
    await sleep(24);
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 330 + i * 16, y: 300 - i * 4, button: 'left', buttons: 1 });
  }
  await mouseUp(490, 260);
  const camAfterOrbit = await getState();
  const orbitDampingGap = await evaluate('Math.abs(window.__SNOWVEIL__.debug.rig.az - window.__SNOWVEIL__.debug.rig.azGoal)');
  await sleep(900);
  const orbitSettled = await getState();
  await mouseMove(330, 300);
  await mouseDown(330, 300);
  for (let i = 1; i <= 8; i++) {
    await sleep(20);
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 330, y: 300 + i * 70, button: 'left', buttons: 1 });
  }
  await mouseUp(330, 860);
  await sleep(200);
  const polarLimit = await getState();
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1500);

  for (let i = 0; i < 10; i++) {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 450, deltaX: 0, deltaY: -360 });
    await sleep(35);
  }
  await sleep(900);
  const zoomIn = await getState();
  for (let i = 0; i < 16; i++) {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 450, deltaX: 0, deltaY: 420 });
    await sleep(30);
  }
  await sleep(900);
  const zoomOut = await getState();
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1500);

  const panBefore = await getState();
  await mouseMove(430, 360);
  await mouseDown(430, 360, 'right');
  for (let i = 1; i <= 8; i++) {
    await sleep(22);
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 430 + i * 18, y: 360 + i * 7, button: 'right', buttons: 2 });
  }
  await mouseUp(574, 416, 'right');
  await sleep(700);
  const panAfter = await getState();
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1500);
  const resetState = await getState();
  await mouseMove(40, height * 0.5);
  await sleep(200);

  // touch gestures (single-finger orbit + two-finger pinch zoom)
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const touchBefore = await getState();
  const touch = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i + 1, radiusX: 8, radiusY: 8, force: 1 })) });
  await touch('touchStart', [[600, 420], [840, 420]]);
  await sleep(70);
  for (let i = 1; i <= 6; i++) {
    await sleep(45);
    await touch('touchMove', [[600 - i * 14, 420], [840 + i * 14, 420]]);
  }
  await touch('touchEnd', []);
  await sleep(800);
  const touchAfterPinch = await getState();
  await touch('touchStart', [[650, 300]]);
  for (let i = 1; i <= 6; i++) {
    await sleep(45);
    await touch('touchMove', [[650 + i * 18, 300 + i * 2]]);
  }
  await touch('touchEnd', []);
  await sleep(800);
  const touchAfterRotate = await getState();
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  const touchResult = {
    pinchBefore: touchBefore.camera.dist,
    pinchAfter: touchAfterPinch.camera.dist,
    azAfterPinch: touchAfterPinch.camera.az,
    azAfterRotate: touchAfterRotate.camera.az,
  };
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1500);

  const fpsDrag = await sampleFps(2600, 'day-dragging', async () => {
    await mouseMove(800, 300);
    await mouseDown(800, 300);
    for (let i = 1; i <= 18; i++) {
      await sleep(110);
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 800 - i * 14, y: 300 + i * 2, button: 'left', buttons: 1 });
    }
    await mouseUp(548, 336);
  });
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1500);

  // snow modes and stop fade-out
  await evaluate(`document.getElementById('snowHeavy').click()`);
  await sleep(350);
  const domHeavy = await domState();
  await sleep(3100);
  const snowHeavyState = await getState();
  shots.heavy = await screenshot('snow_heavy');
  await evaluate(`document.getElementById('snowOff').click()`);
  await sleep(380);
  const snowStopStart = await getState();
  const domOff = await domState();
  const stopCurve = [{ t: 0.38, active: snowStopStart.snow.activeCount }];
  const stopT0 = Date.now();
  let snowZeroMs = null;
  let stopViolationMax = snowHeavyState.snow.maxRadius;
  while (Date.now() - stopT0 < 20000) {
    await sleep(650);
    const s = await getState();
    stopCurve.push({ t: Number(((Date.now() - stopT0) / 1000 + 0.38).toFixed(2)), active: s.snow.activeCount });
    stopViolationMax = Math.max(stopViolationMax, s.snow.maxRadius);
    if (s.snow.activeCount === 0) {
      snowZeroMs = Date.now() - stopT0;
      break;
    }
  }
  await sleep(1200);
  const snowAfterZero = await getState();
  await evaluate(`document.getElementById('snowLight').click()`);
  await sleep(300);
  const domLight = await domState();
  await sleep(2600);
  const snowLightState = await getState();

  // wind controls
  await evaluate(`document.getElementById('snowHeavy').click()`);
  await sleep(2400);
  await evaluate(`(() => { const r = document.getElementById('windRange'); r.value = '90'; r.dispatchEvent(new Event('input', { bubbles: true })); const d = document.getElementById('dirRange'); d.value = '90'; d.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(600);
  const domWindEast = await domState();
  await sleep(2300);
  const windEast = await getState();
  await evaluate(`(() => { const d = document.getElementById('dirRange'); d.value = '270'; d.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(4400);
  const windWest = await getState();
  await evaluate(`document.getElementById('windCalm').click()`);
  await sleep(1800);
  const domCalm = await domState();
  const windCalmState = await getState();
  await evaluate(`(() => { const r = document.getElementById('windRange'); r.value = '28'; r.dispatchEvent(new Event('input', { bubbles: true })); const d = document.getElementById('dirRange'); d.value = '130'; d.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('snowLight').click(); })()`);
  await sleep(600);

  // night transition
  await evaluate(`document.getElementById('nightBtn').click()`);
  await sleep(300);
  const nightEarly = await getState();
  await sleep(550);
  const nightMid = await getState();
  await sleep(2300);
  const domNight = await domState();
  const nightState = await getState();
  shots.night = await screenshot('night');
  const fpsNight = await sampleFps(2600, 'night-idle');
  await evaluate(`window.__SNOWVEIL__.setCameraView({ az: 0.36, polar: 1.24, dist: 10.2, target: [0.15, 3.3, 0.25] }, true)`);
  await sleep(900);
  shots.nightCabin = await screenshot('night_cabin');
  await evaluate('window.__SNOWVEIL__.resetView()');
  await sleep(1500);
  await evaluate(`document.getElementById('dayBtn').click()`);
  await sleep(700);
  const dayMid = await getState();
  await sleep(2300);
  const domBackDay = await domState();
  const backDay = await getState();

  // resize
  await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  const resized = await evaluate(`(() => { const c = document.getElementById('scene'); return { inner: [innerWidth, innerHeight], canvas: [c.width, c.height], ratioOk: Math.abs(c.width / c.height - innerWidth / innerHeight) < 0.02 }; })()`);
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(600);

  const finalState = await getState();
  const sameOrigin = (u) => {
    try { return new URL(u).origin === new URL(url).origin; } catch { return false; }
  };
  const externalRequests = networkRequests.filter((u) => !/^(data:|blob:)/.test(u) && !sameOrigin(u));
  const selfContained = await evaluate(`document.querySelectorAll('script[src], link[rel="stylesheet"]').length === 0 && !document.querySelector('img[src^="http"], video, audio')`);
  const fpsMin = Math.min(fpsDay.fps, fpsDrag.fps, fpsNight.fps);
  const stopMonotonic = stopCurve.every((p, i) => i === 0 || p.active <= stopCurve[i - 1].active);
  const sEast = windEast.snow;
  const sWest = windWest.snow;
  const checks = {
    noErrors: errors.length === 0,
    noWarnings: warnings.length === 0,
    ready: initial.ready === true,
    loaderHidden: domDay.loaderHidden === true,
    selfContained,
    noExternalRequests: externalRequests.length === 0,
    initialFraming: framing.hatTop.visible && framing.hatTop.y > 8 && framing.baseFront.visible && framing.baseFront.y < height - 6 && framing.baseLeft.x > 8 && framing.baseRight.x < width - 8,
    cameraInitial: Math.abs(initial.camera.az - 0.45) < 0.01 && Math.abs(initial.camera.dist - 25.2) < 0.2,
    objectsPresent: objectsPresent.length === requiredNames.length,
    dayMode: domDay.mode === 'day' && domDay.timeVal.includes('白天') && domDay.snowVal === '小雪' && domDay.windVal === '微风 · 28' && domDay.dirVal === '吹向东南 · 130°',
    fpsDay: fpsDay.fps >= 30,
    fpsDrag: fpsDrag.fps >= 30,
    fpsNight: fpsNight.fps >= 30,
    hoverDoor: hoverDoor.hover === true && hoverDoor.cursor.includes('door-hover') && hoverDoor.tipShown === true && hoverDoor.tipText === '点击开门',
    hoverWall: hoverWall.hover === false && !hoverWall.cursor.includes('door-hover') && hoverWall.tipShown === false,
    wallClickNoDoor: afterWallClick.door.open === false && afterWallClick.door.progress === 0,
    dragNotClickDoor: dragOnDoor.doorOpen === false && dragOnDoor.progress === 0 && dragOnDoor.cameraMoved > 0.15,
    doorSmoothOpen: doorMid.door.open === true && doorMid.door.progress > 0.02 && doorMid.door.progress < 0.98 && doorOpen.door.progress === 1 && Math.abs(Math.abs(doorOpen.door.angle) - doorOpen.door.maxAngle) < 0.02,
    doorMovesIndependently: Math.hypot(doorOpen.door.centerWorld[0] - doorMid.door.centerWorld[0], doorOpen.door.centerWorld[2] - doorMid.door.centerWorld[2]) > 0.05,
    hoverOpenDoor: hoverOpen.hover === true && hoverOpen.tipText === '点击关门',
    doorSmoothClose: doorClosing.door.open === false && doorClosing.door.progress < doorOpen.door.progress && doorClosing.door.progress > 0 && doorClosed.door.progress === 0 && Math.abs(doorClosed.door.angle) < 0.02,
    orbitWorks: Math.abs(camAfterOrbit.camera.az - camBefore.camera.az) > 0.2 && orbitDampingGap > 0.002 && Math.abs(orbitSettled.camera.az - camAfterOrbit.camera.az) > 0.005,
    polarLimit: polarLimit.camera.polar <= 1.421,
    zoomWorks: zoomIn.camera.dist < 12 && zoomIn.camera.dist >= 7.79 && zoomOut.camera.dist > 22 && zoomOut.camera.dist <= 24.6,
    panWorks: Math.hypot(panAfter.camera.target[0] - panBefore.camera.target[0], panAfter.camera.target[1] - panBefore.camera.target[1]) > 0.2,
    resetWorks: Math.abs(resetState.camera.dist - 25.2) < 0.4 && Math.abs(resetState.camera.az - 0.45) < 0.08,
    touchWorks: touchResult.pinchAfter < touchResult.pinchBefore - 0.8 && Math.abs(touchResult.azAfterRotate - touchResult.azAfterPinch) > 0.1,
    snowHeavy: domHeavy.snowVal === '大雪' && domHeavy.snowActive === '2' && snowHeavyState.snowLevel === 2 && snowHeavyState.snow.activeCount > 420 && snowHeavyState.snow.insideViolations === 0 && snowHeavyState.snow.maxRadius <= snowHeavyState.snow.limitRadius + 0.002,
    snowStopGradual: domOff.snowVal === '停雪' && domOff.snowActive === '0' && snowStopStart.snow.activeCount > 150 && snowZeroMs !== null && snowZeroMs > 2500 && stopMonotonic && stopViolationMax <= snowHeavyState.snow.limitRadius + 0.002 && snowAfterZero.snow.activeCount === 0,
    snowLight: domLight.snowVal === '小雪' && domLight.snowActive === '1' && snowLightState.snowLevel === 1 && snowLightState.snow.target === 235 && snowLightState.snow.activeCount >= 170 && snowLightState.snow.insideViolations === 0,
    windUi: domWindEast.windVal === '强风 · 90' && domWindEast.windPreset === 'windStrong' && domWindEast.dirVal === '吹向东 · 90°' && domWindEast.dirArrow.includes('90deg') && domCalm.windVal === '无风 · 0' && domCalm.windPreset === 'windCalm',
    windEastConsistent: windEast.wind.x > 1.8 && Math.abs(windEast.wind.z) < 0.3 && sEast.avgVelocityX > 0.5 && Math.abs(sEast.avgVelocityZ) < 0.8 && windEast.smoke.avgDriftX > 0.04 && windEast.smoke.avgDriftX > Math.abs(windEast.smoke.avgDriftZ) * 1.5 && windEast.smoke.activeCount > 10,
    windWestFlips: windWest.wind.x < -1.8 && sWest.avgVelocityX < -0.5 && windWest.smoke.avgDriftX < -0.02,
    windCalmStops: windCalmState.windValue === 0 && Math.abs(windCalmState.wind.x) < 0.05 && Math.abs(windCalmState.snow.avgVelocityX) < 0.45,
    nightSmooth: nightEarly.nightMix > 0 && nightEarly.nightMix < 0.35 && nightMid.nightMix > nightEarly.nightMix && nightMid.nightMix < 0.85 && nightMid.lights.exposure > 0.98 && nightMid.lights.exposure < 1.14,
    nightState: domNight.mode === 'night' && domNight.timeVal.includes('夜晚') && nightState.mode === 'night' && nightState.nightMix > 0.995 && nightState.lights.lantern > 3 && nightState.lights.lanternEmissive > 1.5 && nightState.lights.starEmissive > 1.8 && nightState.lights.exposure > 1.1 && nightState.lights.sun < 2.0,
    daySmoothBack: dayMid.nightMix > 0.1 && dayMid.nightMix < 0.95 && backDay.mode === 'day' && backDay.nightMix < 0.005 && domBackDay.timeVal.includes('白天') && backDay.lights.lantern < 0.6 && backDay.lights.exposure < 1.0,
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
    domDay,
    domHeavy,
    domOff,
    domLight,
    domWindEast,
    domCalm,
    domNight,
    domBackDay,
    initial,
    framing,
    objectsPresent,
    requiredNames,
    fps: { day: fpsDay, drag: fpsDrag, night: fpsNight, min: fpsMin, meets30fps: fpsMin >= 30 },
    interactions: {
      hover: { door: hoverDoor, wall: hoverWall, openDoor: hoverOpen },
      wallClick: { doorOpen: afterWallClick.door.open, progress: afterWallClick.door.progress },
      dragOnDoor,
      door: {
        mid: { open: doorMid.door.open, progress: doorMid.door.progress, angle: doorMid.door.angle },
        fullOpen: doorOpen.door,
        closing: { open: doorClosing.door.open, progress: doorClosing.door.progress },
        closed: doorClosed.door,
      },
      orbit: { before: camBefore.camera, after: camAfterOrbit.camera, dampingGap: orbitDampingGap, settled: orbitSettled.camera },
      polarLimit: polarLimit.camera.polar,
      zoom: { in: zoomIn.camera.dist, out: zoomOut.camera.dist },
      pan: { before: panBefore.camera.target, after: panAfter.camera.target },
      reset: resetState.camera,
      touch: touchResult,
    },
    snow: {
      heavy: snowHeavyState.snow,
      stopStart: snowStopStart.snow,
      stopCurve,
      zeroMs: snowZeroMs,
      afterZero: snowAfterZero.snow,
      light: snowLightState.snow,
      violationMaxRadius: stopViolationMax,
    },
    wind: {
      east: { wind: windEast.wind, snow: windEast.snow, smoke: windEast.smoke },
      west: { wind: windWest.wind, snow: windWest.snow, smoke: windWest.smoke },
      calm: { windValue: windCalmState.windValue, wind: windCalmState.wind, snowVelocity: windCalmState.snow.avgVelocityX },
    },
    dayNight: {
      early: { nightMix: nightEarly.nightMix, exposure: nightEarly.lights.exposure },
      mid: { nightMix: nightMid.nightMix, exposure: nightMid.lights.exposure, sun: nightMid.lights.sun, hemi: nightMid.lights.hemi },
      night: { nightMix: nightState.nightMix, lights: nightState.lights, cam: nightState.camera },
      dayMid: { nightMix: dayMid.nightMix, exposure: dayMid.lights.exposure },
      backDay: { nightMix: backDay.nightMix, lights: backDay.lights },
    },
    resize: resized,
    selfContained,
    network: { totalRequests: networkRequests.length, externalRequests },
    checks,
    shots,
    errors,
    warnings,
    consoleTail: consoleMessages.slice(-8),
    final: finalState,
  };
  writeFileSync(join(outDir, `${prefix}verify-report.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok,
    loadedInMs,
    readyMs,
    fps: { day: fpsDay.fps, drag: fpsDrag.fps, night: fpsNight.fps, dprDay: fpsDay.dpr, dprNight: fpsNight.dpr },
    checks,
    snow: { heavyActive: snowHeavyState.snow.activeCount, stopZeroMs: snowZeroMs, curveTail: stopCurve.slice(-4), maxRadius: stopViolationMax, limit: snowHeavyState.snow.limitRadius, violations: snowHeavyState.snow.insideViolations },
    wind: { eastVel: sEast.avgVelocityX, eastSmoke: windEast.smoke.avgDriftX, westVel: sWest.avgVelocityX, westSmoke: windWest.smoke.avgDriftX, calmVel: windCalmState.snow.avgVelocityX },
    door: { mid: doorMid.door.progress, open: doorOpen.door.progress, closing: doorClosing.door.progress, closed: doorClosed.door.progress },
    night: { early: nightEarly.nightMix, mid: nightMid.nightMix, final: nightState.nightMix, lantern: nightState.lights.lantern, starEmissive: nightState.lights.starEmissive },
    framing,
    errors,
    warnings,
    shots,
  }, null, 2));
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
  try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(exitCode);