import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (n) => args.includes(n);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const rawTarget = opt('--url', opt('--file', join(root, '深海邮局.html')));
const url = /^(https?|file):/.test(rawTarget) ? rawTarget : pathToFileURL(resolve(root, rawTarget)).href;
const fullUrl = url + (url.includes('?') ? '&' : '?') + 'shot=1';
const outDir = resolve(root, opt('--out-dir', 'preview/raw'));
const width = Number(opt('--width', 1280));
const height = Number(opt('--height', 720));
const quick = has('--quick');
const only = opt('--only', '');
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'postoffice-'));
const browser = spawn(browserPath, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
  '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
  '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });

let ws = null;
const errors = [];
const warnings = [];
let nextId = 1;
const pending = new Map();
const log = (...a) => console.log(...a);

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
    const timer = setTimeout(() => { pending.delete(id); rej(new Error('CDP timeout: ' + method)); }, 600000);
    pending.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const capture = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const file = join(outDir, name.endsWith('.png') ? name : name + '.png');
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
    return file;
  };
  const mouse = async (type, x, y, button = 'left', buttons = 0, clickCount = 1) => send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, 'left', 1); await sleep(50); await mouse('mouseReleased', x, y, 'left', 0); await sleep(60); };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const t0 = Date.now();
  await send('Page.navigate', { url: fullUrl });
  let ready = false, failed = false;
  for (let i = 0; i < 1200 && !ready && !failed; i++) {
    try {
      ready = await evaluate('Boolean(window.__app && window.__app.ready)');
      if (!ready) failed = await evaluate('Boolean(window.__fatal)');
    } catch (_) {}
    if (!ready && !failed) await sleep(250);
  }
  const loadedMs = Date.now() - t0;
  log('loaded', ready, loadedMs + 'ms');
  if (!ready) {
    const st = await evaluate('(() => ({ err: window.__lastErr || null, ld: (document.querySelector("#loader .ld-sub") || {}).textContent || "", app: Boolean(window.__app), DL: Object.keys(window.DL || {}).join(",") }))()').catch((e) => String(e));
    log('not ready state:', JSON.stringify(st));
    throw new Error('page not ready');
  }
  await evaluate('__app.app.manual = true; __app.app.headless = true;');
  const report = { loadedMs, steps: {}, shots: [] };
  const shot = async (name) => { const f = await capture(name); report.shots.push(f); log('  shot', name); return f; };
  const tick = (dt, n) => evaluate(`__app.tick(${dt}, ${n})`);
  const polish = () => evaluate(`(() => { const t = document.getElementById('toast'); if (t) { t.style.transition = 'none'; t.classList.remove('show'); } const it = document.getElementById('intro'); if (it) it.style.display = 'none'; const md = document.getElementById('modal'); if (md && md.classList.contains('hidden')) md.style.display = 'none'; const mn = document.getElementById('manual'); if (mn) mn.style.transition = 'none'; return true; })()`);
  const info = () => evaluate(`(() => { const a = window.__app; return { t: +a.S.t.toFixed(2), mood: a.S.mood, m: a.S.m.map(v => +v.toFixed(2)), active: a.app.active, started: a.S.started, fade: +a.app.fade.toFixed(2), cam: [a.camera.position.x, a.camera.position.y, a.camera.position.z].map(v => +v.toFixed(1)), calls: a.renderer.info.render.calls, tris: a.renderer.info.render.triangles, lamps: a.base.lamps.length, whale: { active: a.sea.whale.active, u: +a.sea.whale.u.toFixed(2) } }; })()`);

  // ---------- 1. intro ----------
  await sleep(1400);
  await tick(1 / 30, 2);
  await shot('01_intro');
  report.intro = await info();
  log('intro', JSON.stringify(report.intro));
  if (quick) {
    // just start + home
    const rect = await evaluate(`(() => { const r = document.getElementById('intro-btn').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await click(rect.x, rect.y);
    await tick(1 / 30, 130);
    await sleep(1400);
    await tick(1 / 30, 2);
    await polish();
    await shot('02_home');
    report.home = await info();
    log('home', JSON.stringify(report.home));
    report.errors = errors.slice(); report.warnings = warnings.slice();
    writeFileSync(join(outDir, 'verify_report.json'), JSON.stringify(report, null, 1));
    log('DONE errors=' + errors.length + ' warnings=' + warnings.length);
    if (errors.length) log(errors.slice(0, 10).join('\n---\n'));
    try { ws.close(); } catch (_) {}
    try { browser.kill(); } catch (_) {}
    process.exit(0);
  }

  // ---------- 2. start via real click ----------
  const rect = await evaluate(`(() => { const r = document.getElementById('intro-btn').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await click(rect.x, rect.y);
  report.started = await evaluate('({ started: __app.S.started, actx: __app.audio && __app.audio.ctx ? __app.audio.ctx.state : "none" })');
  await tick(1 / 30, 140);
  await sleep(1500);
  await polish();
  await shot('02_home');
  report.home = await info();
  log('home', JSON.stringify(report.home));

  // ---------- 3. POIs ----------
  const lookIds = ['mailboxes', 'lamp-chime', 'jelly-lamp', 'nautilus', 'postmark', 'letter-inks', 'anemone', 'wax-seal', 'scale-stamps', 'pigeonholes', 'bench-musicbox', 'kettle', 'floor-port', 'tide-clock'];
  const eventIds = ['send-letter', 'whale', 'tides'];
  const want = (id) => !only || only.split(',').includes(id);
  report.pois = {};
  for (const id of [...lookIds, ...eventIds]) {
    if (!want(id)) continue;
    await evaluate(`__app.reset()`);
    await tick(1 / 30, 30);
    await evaluate(`document.getElementById('modal').style.display = ''; __app.activate('${id}')`);
    await tick(1 / 30, 47);
    if (id === 'wax-seal') await tick(1 / 30, 42);
    else if (id === 'postmark') await tick(1 / 30, 12);
    else if (id === 'pigeonholes') await tick(1 / 30, 14);
    else if (id === 'bench-musicbox') await tick(1 / 30, 40);
    else if (id === 'anemone') await tick(1 / 30, 20);
    else if (id === 'send-letter') {
      await polish();
      await shot('poi_send-modal');
      await evaluate(`document.querySelector('#modal-letters .letter[data-id="sea"] .lt-send').click()`);
      await sleep(450);
      await polish();
      await tick(1 / 30, 55);
      await polish();
      await shot('poi_send-flying');
      await tick(1 / 30, 60);
    } else if (id === 'whale') {
      await tick(1 / 30, 220);
    }
    await polish();
    await shot('poi_' + id.replace(/-/g, '_'));
    report.pois[id] = await evaluate(`(() => { const a = window.__app; return { active: a.app.active, title: document.getElementById('pc-title').textContent, cardHidden: document.getElementById('poi-card').classList.contains('hidden'), cam: [a.camera.position.x, a.camera.position.y, a.camera.position.z].map(v => +v.toFixed(1)) }; })()`);
    log('poi', id, JSON.stringify(report.pois[id]));
  }
  await evaluate(`__app.reset()`);
  await tick(1 / 30, 60);

  // ---------- 4. moods ----------
  report.moods = [];
  for (const m of [1, 2, 0]) {
    await evaluate(`__app.setMood(${m})`);
    await tick(1 / 30, 6);
    await polish();
    await shot('mood_' + m);
    report.moods.push({ m, st: await info() });
  }

  // ---------- 5. markers off + manual closed + UI toggles ----------
  await evaluate(`__app.ui.setManual(false); __app.app.markersOn = false; __app.app.hoverId = 'nautilus'`);
  await tick(1 / 30, 4);
  await shot('clean_view');
  await evaluate(`__app.app.markersOn = true; __app.app.hoverId = null; __app.ui.setManual(true)`);

  // ---------- 6. whale passage mid-shot (mood 1) ----------
  await evaluate(`__app.setMood(1); __app.sea.startWhale(30); __app.activate('whale')`);
  await tick(1 / 30, 45);
  await tick(1 / 30, 220);
  await polish();
  await shot('whale_pass');
  report.whale = await info();
  await evaluate(`__app.reset()`);
  await tick(1 / 30, 40);
  await evaluate(`__app.setMood(0)`);
  await tick(1 / 30, 50);

  // ---------- 7. mobile layout ----------
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await evaluate('window.dispatchEvent(new Event("resize")); __app.app.manual = true; __app.ui.setManual(false); __app.reset(); __app.setMood(0);');
  await sleep(700);
  await tick(1 / 30, 70);
  await polish();
  await shot('mobile_home');
  await evaluate(`__app.activate('nautilus'); __app.tick(1/30, 50)`);
  await polish();
  await shot('mobile_poi');
  report.mobile = await info();
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  // ---------- 8. interaction: drag rotate / wheel zoom / dblclick reset ----------
  await evaluate('window.dispatchEvent(new Event("resize")); __app.app.manual = true; __app.reset(); __app.tick(1/30, 70);');
  const c0 = await info();
  await mouse('mouseMoved', 640, 360);
  await mouse('mousePressed', 640, 360, 'left', 1);
  for (let i = 0; i < 12; i++) await mouse('mouseMoved', 640 + i * 14, 360 + i * 2, 'left', 1);
  await mouse('mouseReleased', 820, 384, 'left', 0);
  await tick(1 / 30, 40);
  const c1 = await info();
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 360, deltaX: 0, deltaY: -600 });
  await tick(1 / 30, 30);
  const c2 = await info();
  report.interact = { before: c0.cam, afterDrag: c1.cam, afterWheel: c2.cam };
  log('interact', JSON.stringify(report.interact));

  report.errors = errors.slice();
  report.warnings = warnings.slice();
  writeFileSync(join(outDir, 'verify_report.json'), JSON.stringify(report, null, 1));
  log('DONE errors=' + errors.length + ' warnings=' + warnings.length);
  if (errors.length) log(errors.slice(0, 12).join('\n---\n'));
} catch (err) {
  console.log(JSON.stringify({ fatal: String((err && err.stack) || err), errors: errors.slice(0, 12), warnings: warnings.slice(0, 6) }, null, 1));
  try { await capture('99_fatal'); } catch (_) {}
  process.exitCode = 1;
} finally {
  try { if (ws) ws.close(); } catch (_) {}
  try { browser.kill(); } catch (_) {}
  await sleep(700);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
}
