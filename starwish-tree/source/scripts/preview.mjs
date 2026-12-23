import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(name);
const defaultTarget = join(root, '星愿圣诞树.html');
const rawTarget = opt('--url', opt('--file', defaultTarget));
const url = /^(https?|file):/.test(rawTarget) ? rawTarget : pathToFileURL(resolve(root, rawTarget)).href;
const outDir = resolve(root, opt('--out-dir', 'preview'));
const tag = opt('--tag', '');
const width = Number(opt('--width', 1440));
const height = Number(opt('--height', 900));
const mobile = flag('--mobile');
const timeSpec = opt('--times', '3:opening,8:ribbon,16:foliage,23.5:lights,30.5:gifts,37.2:blessing,44.5:finale');
const shots = timeSpec.split(',').map((s) => {
  const [t, name] = s.split(':');
  return { t: Number(t), name: name || `t${t}` };
});
const settleMs = Number(opt('--settle', 1900));
const measure = !flag('--no-fps');
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'starwish-'));
const browser = spawn(browserPath, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
  '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', 'about:blank',
], { stdio: 'ignore' });

let ws = null;
const errors = [];
const warnings = [];
const logs = [];
try {
  const portFile = join(profileDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 120 && !port; i++) {
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0]) port = Number(lines[0]);
    }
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
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message)); else res(msg.result || {});
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails || {};
      errors.push(d.exception?.description || d.text || 'exception');
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
      if (msg.params.type === 'error') errors.push(text);
      else if (msg.params.type === 'warning') warnings.push(text);
      logs.push(`${msg.params.type}: ${text}`);
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry || {};
      if (e.level === 'error') errors.push(e.text || 'log error');
      else if (e.level === 'warning') warnings.push(e.text || 'log warning');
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
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const t0 = Date.now();
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 260 && !ready && errors.length === 0; i++) {
    try { ready = await evaluate('Boolean(window.__STARWISH__ && window.__STARWISH__.getState().ready)'); } catch (_) {}
    if (!ready) await sleep(100);
  }
  const loadedInMs = Date.now() - t0;
  await sleep(1300);
  const result = { url, ready, loadedInMs, width, height, mobile, errors, warnings, shots: {}, fps: null, state: null };
  if (ready) {
    const evalBefore = opt('--eval-before', '');
    if (evalBefore) result.evalBefore = await evaluate(evalBefore);
    result.phases = [{ ph: 'beforeFreeze', lost: await evaluate('window.__STARWISH__.getState().contextLost') }];
    if (!flag('--no-freeze')) await evaluate('window.__STARWISH__.freeze()');
    result.contextLog = [];
    for (const s of shots) {
      if (!flag('--no-seek')) await evaluate(`window.__STARWISH__.setTime(${s.t})`);
      result.phases.push({ ph: `afterSet_${s.name}`, lost: await evaluate('window.__STARWISH__.getState().contextLost') });
      if (/wish/i.test(s.name)) {
        await sleep(400);
        await evaluate('window.__STARWISH__.wish()');
        await sleep(1350);
      } else {
        await sleep(settleMs);
      }
      result.phases.push({ ph: `afterSettle_${s.name}`, lost: await evaluate('window.__STARWISH__.getState().contextLost') });
      await evaluate('window.__STARWISH__.setFpsCap(8)');
      await sleep(300);
      const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await evaluate('window.__STARWISH__.setFpsCap(60)');
      await sleep(120);
      const file = join(outDir, `${tag}${s.name}.png`);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      result.shots[s.name] = file;
      const lost = await evaluate('window.__STARWISH__.getState().contextLost');
      result.contextLog.push({ shot: s.name, t: s.t, contextLost: lost });
    }
    if (measure) {
      await evaluate('window.__STARWISH__.resume()');
      await sleep(900);
      result.fps = await evaluate('window.__STARWISH__.measureFps(2200)');
      result.state = await evaluate('window.__STARWISH__.getState()');
    }
    const evalAfter = opt('--eval-after', '');
    if (evalAfter) result.evalAfter = await evaluate(evalAfter);
  }
  if (flag('--logs')) result.logs = logs.slice(-40);
  console.log(JSON.stringify(result, null, 2));
} catch (err) {
  console.error('PREVIEW ERROR', err && err.stack || err);
  process.exitCode = 1;
} finally {
  try { if (ws) ws.close(); } catch (_) {}
  try { browser.kill(); } catch (_) {}
  await sleep(300);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
}