import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const rawTarget = opt('--url', opt('--file', join(root, '星辰与钟表.html')));
const url = /^(https?|file):/.test(rawTarget) ? rawTarget : pathToFileURL(resolve(root, rawTarget)).href;
const outDir = resolve(root, opt('--out-dir', 'preview/raw'));
const width = Number(opt('--width', 1280));
const height = Number(opt('--height', 720));
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const profileDir = mkdtempSync(join(tmpdir(), 'clock-'));
const browser = spawn(browserPath, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
  '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
  '--allow-file-access-from-files', 'about:blank',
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
    const timer = setTimeout(() => { pending.delete(id); rej(new Error('CDP timeout: ' + method)); }, 180000);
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
  const keyDown = (code, key, vk) => send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  const keyUp = (code, key, vk) => send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  const KEYMAP = {
    KeyA: ['a', 65], KeyD: ['d', 68], KeyW: ['w', 87], KeyS: ['s', 83], KeyJ: ['j', 74], KeyK: ['k', 75], KeyL: ['l', 76],
    KeyT: ['t', 84], KeyP: ['p', 80], KeyM: ['m', 77], KeyR: ['r', 82], KeyZ: ['z', 90], KeyX: ['x', 88], KeyC: ['c', 67], KeyV: ['v', 86],
    Space: [' ', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], ShiftLeft: ['Shift', 16],
    ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
  };
  const pressKey = async (code, frames = 2) => {
    const [key, vk] = KEYMAP[code];
    await keyDown(code, key, vk);
    await evaluate(`__step(${frames})`);
    await keyUp(code, key, vk);
    await evaluate('__step(1, true)');
  };
  const mouse = async (type, x, y, button = 'left', buttons = 0, clickCount = 1) => send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount });
  const click = async (x, y, button = 'left') => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, button, button === 'left' ? 1 : 2); await sleep(40); await mouse('mouseReleased', x, y, button, 0); await sleep(80); };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const t0 = Date.now();
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 300 && !ready; i++) {
    try { ready = await evaluate('Boolean(window.__game)'); } catch (_) {}
    if (!ready) await sleep(100);
  }
  const loadedMs = Date.now() - t0;
  log('loaded', ready, loadedMs + 'ms');
  await sleep(300);

  await evaluate(`
    window.__sum = () => { const g = window.__game, p = g.player, b = g.boss; return {
      state: g.state, ending: g.ending, endShown: g.endShown, elapsed: +g.elapsed.toFixed(1), phase: b.phase, bstate: b.state,
      bhp: Math.round(b.hp), bmax: b.maxHp, brk: Math.round(b.breakGauge), hp: Math.round(p.hp), hits: p.hitsTaken, revives: p.revives,
      rank: p.styleRank, maxRank: p.maxRank, maxHits: p.maxHits, chain: p.hitChain, bullets: g.bullets.active.length, style: Math.round(p.style),
      perfect: p.perfectDodges, bursts: p.burstsUsed, dmg: Math.round(p.dmgDealt), auto: g.autoOn, fps: Math.round(g.fps),
      layers: g.audio.layerTargets, bgmOk: g.audio.bgmOk, actx: g.audio.ctx ? g.audio.ctx.state : 'none', cam: [+g.cam.cx.toFixed(0), +g.cam.cy.toFixed(0), +g.cam.zoom.toFixed(2)],
      px: +p.x.toFixed(0), bx: +b.x.toFixed(0), py: +p.y.toFixed(0), pstate: p.state, air: b.airborne, inv: b.invulnerable };
    };
    window.__ff = (sec, until) => { const g = window.__game; const n = Math.ceil(sec * 60); for (let i = 0; i < n; i++) { if (until && until()) break; g.update(1 / 60); g.input.clearEdges(); } g.render(); return window.__sum(); };
    window.__step = (n, noRender) => { const g = window.__game; for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.clearEdges(); } if (!noRender) g.render(); return window.__sum(); };
    window.__errs = [];
  `);

  const report = { loadedMs, steps: {}, shots: [] };
  const shot = async (name) => { const f = await capture(name); report.shots.push(f); return f; };

  // ---------- A. title ----------
  await evaluate('__step(2)');
  report.title = await evaluate('__sum()');
  await evaluate('__step(1)');
  await shot('01_title');

  // real mouse click on start button
  const rect = await evaluate(`(() => { const r = document.getElementById('btn-start').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await click(rect.x, rect.y);
  report.afterStart = await evaluate('__step(66)');
  await shot('02_cutin');
  report.fightStart = await evaluate('__step(150)');
  report.fightIdle = await evaluate('__step(40)');
  await shot('03_fight_idle');

  // ---------- C. manual input checks (real key + mouse events, deterministic frame stepping) ----------
  const manual = {};
  await evaluate('window.__game.boss.co = null; window.__game.boss.state = "idle"; window.__game.bullets.clear(); __step(2)');
  const x0 = await evaluate('__game.player.x');
  await keyDown('KeyD', 'd', 68); await evaluate('__step(25)'); await keyUp('KeyD', 'd', 68);
  manual.moveX = [Math.round(x0), await evaluate('Math.round(__game.player.x)'), await evaluate('__game.player.facing')];
  await evaluate('__game.player.x = 240; __game.player.vx = 0; __game.player.state = "idle"; __step(2)');
  await keyDown('Space', ' ', 32); await evaluate('__step(7)');
  manual.jump = await evaluate('({ st: __game.player.state, y: Math.round(__game.player.y), used: __game.player.jumpsUsed, vy: Math.round(__game.player.vy) })');
  await keyUp('Space', ' ', 32); await evaluate('__step(6)');
  await keyDown('Space', ' ', 32); await evaluate('__step(2)');
  manual.doubleJump = await evaluate('({ used: __game.player.jumpsUsed, vy: Math.round(__game.player.vy), st: __game.player.state })');
  await keyUp('Space', ' ', 32);
  await evaluate('__step(80); __game.player.x = 240; __game.player.vx = 0; __game.player.state = "idle"; __game.player.onGround = true; __game.player.y = 300; __step(2)');
  await keyDown('KeyS', 's', 83); await evaluate('__step(6)');
  manual.slide = await evaluate('({ st: __game.player.state, h: __game.player.hurtCircle().y })');
  await keyUp('KeyS', 's', 83);
  await evaluate('__step(40)');
  await pressKey('KeyJ', 2);
  manual.attack = await evaluate('({ st: __game.player.state, step: __game.player.attackStep })');
  await evaluate('__step(40)');
  await pressKey('KeyJ', 2); await evaluate('__step(9)'); await pressKey('KeyJ', 2); await evaluate('__step(9)'); await pressKey('KeyJ', 2);
  manual.combo = await evaluate('({ st: __game.player.state, step: __game.player.attackStep })');
  await evaluate('__step(50)');
  const dashX0 = await evaluate('__game.player.x');
  await pressKey('ShiftLeft', 1);
  manual.dash = await evaluate('({ st: __game.player.state, vx: Math.round(__game.player.vx), dx: Math.round(__game.player.x - ' + dashX0 + ') })');
  await evaluate('__step(30)');
  await evaluate('__game.player.burst = 1.5; __step(1)');
  await pressKey('KeyK', 1);
  manual.burst = await evaluate('({ st: __game.player.state, burst: +__game.player.burst.toFixed(2) })');
  await evaluate('__step(40)');
  const slotsBefore = await evaluate('__game.player.dodgeSlots[0]');
  await pressKey('KeyL', 1);
  manual.dodge = await evaluate('({ st: __game.player.state, slots: __game.player.dodgeSlots[0] })');
  manual.dodge.before = slotsBefore;
  await evaluate('__step(50)');
  await pressKey('KeyP', 1); manual.pause = await evaluate('__game.state');
  await pressKey('KeyP', 1); manual.resume = await evaluate('__game.state');
  await pressKey('KeyT', 1);
  manual.autoOn = await evaluate('({ auto: __game.autoOn, chip: !document.getElementById("auto-chip").classList.contains("hidden") })');
  await pressKey('KeyT', 1);
  manual.autoOff = await evaluate('__game.autoOn');
  await pressKey('KeyM', 1);
  manual.mute = await evaluate('__game.audio.muted');
  await pressKey('KeyM', 1);
  manual.muteOff = await evaluate('__game.audio.muted');
  report.manual = manual;
  log('manual', JSON.stringify(manual));

  // ---------- D. Auto demo full playthrough (normal, fast sim) ----------
  const runAuto = async (diffId, label, shots) => {
    await evaluate(`__game.startRun('${diffId}', true)`);
    const trace = [];
    let sawP2 = false, sawP2Combat = false, sawLast = false, sawStagger = false, sawWin = false, guard = 0;
    let out = null;
    while (guard++ < 260) {
      out = await evaluate('__ff(1.5)');
      trace.push(out.elapsed + ':' + out.state + '/' + out.bstate + ' hp' + out.hp + ' bhp' + out.bhp + ' bl' + out.bullets + ' rk' + out.rank + ' hits' + out.hits + ' rev' + out.revives + ' fps' + out.fps);
      if (shots) {
        if (!sawP2 && out.bstate === 'transition') { sawP2 = true; const s0 = await evaluate('__ff(0.6)'); trace.push('  [transition] ' + JSON.stringify(s0)); await shot(label + '_p2_transition'); }
        else if (!sawP2Combat && sawP2 && out.phase === 2 && out.bstate === 'idle') {
          sawP2Combat = true;
          const s1 = await evaluate('__ff(1.2)');
          trace.push('  [p2combat] ' + JSON.stringify(s1));
          if (s1.phase === 2 && (s1.bstate === 'idle')) await shot(label + '_p2_combat');
        }
        if (!sawLast && out.bstate === 'lastspell') {
          sawLast = true;
          const s2 = await evaluate('__ff(2.6, () => __game.boss.state !== "lastspell")');
          trace.push('  [lastspell] ' + JSON.stringify(s2));
          await shot(label + '_lastspell');
        }
        if (!sawStagger && sawLast && out.bstate === 'stagger' && out.phase === 2) {
          sawStagger = true;
          await shot(label + '_stagger');
        }
        if (!sawWin && out.ending === 'win') { sawWin = true; await shot(label + '_victory_moment'); }
      }
      if (out.state === 'result' || out.ending === 'defeat') break;
    }
    if (out && out.state !== 'result') {
      out = await evaluate('(__game.showResult && __game.ending ? (__game.showResult(), __sum()) : __sum())');
    }
    if (shots) { await evaluate('__step(1)'); await shot(label + '_result'); }
    const res = await evaluate(`(() => { const g = window.__game, p = g.player; return { state: g.state, ending: g.ending, elapsed: +g.elapsed.toFixed(2), grade: document.getElementById('r-grade').textContent, title: document.getElementById('r-title').textContent, hits: p.hitsTaken, revives: p.revives, maxRank: p.maxRank, maxHits: p.maxHits, perfect: p.perfectDodges, bursts: p.burstsUsed, grazes: p.grazes, dmg: Math.round(p.dmgDealt), bossHp: Math.round(g.boss.hp), bgmOk: g.audio.bgmOk, actx: g.audio.ctx ? g.audio.ctx.state : 'none', layers: JSON.parse(JSON.stringify(g.audio.layerTargets)), revivesLeft: g.diff.autoRevives, fps: Math.round(g.fps) }; })()`);
    return { res, trace };
  };
  const autoNormal = await runAuto('normal', 'auto_normal', true);
  report.autoNormal = autoNormal.res;
  report.autoNormalTrace = autoNormal.trace;
  log('autoNormal', JSON.stringify(autoNormal.res));

  // ---------- E. Auto Hell (no shots, fast) ----------
  const autoHell = await runAuto('hell', 'auto_hell', false);
  report.autoHell = autoHell.res;
  report.autoHellTrace = autoHell.trace;
  log('autoHell', JSON.stringify(autoHell.res));

  // ---------- F. R-key instant restart from result, then real-time-ish Auto chunks ----------
  await pressKey('KeyR', 1);
  report.afterRestart = await evaluate('({ state: __game.state, auto: __game.autoOn, diff: __game.diff.id, hp: __game.player.hp })');
  await evaluate('__ff(3.2)');
  for (let k = 0; k < 6; k++) await evaluate('__step(60)');
  report.liveAuto = await evaluate('__sum()');
  await shot('live_auto');
  log('liveAuto', JSON.stringify(report.liveAuto));

  // ---------- G. resize ----------
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 560, deviceScaleFactor: 1, mobile: false });
  await evaluate('window.dispatchEvent(new Event("resize")); __step(2)');
  report.resize = await evaluate('(() => { const c = document.getElementById("screen").getBoundingClientRect(); const t = document.getElementById("touch"); return { iw: window.innerWidth, ih: window.innerHeight, cw: Math.round(c.width), ch: Math.round(c.height), internal: [document.getElementById("screen").width, document.getElementById("screen").height], touchShown: t ? !t.classList.contains("hidden") : null, state: __game.state }; })()');
  await shot('resize_900x560');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  report.errors = errors.slice();
  report.warnings = warnings.slice();
  writeFileSync(join(outDir, 'verify_report.json'), JSON.stringify(report, null, 1));
  log('DONE errors=' + errors.length + ' warnings=' + warnings.length);
  if (errors.length) log(errors.slice(0, 8).join('\n'));
} catch (err) {
  console.log(JSON.stringify({ fatal: String(err && err.stack || err), errors, warnings }, null, 1));
  process.exitCode = 1;
} finally {
  try { if (ws) ws.close(); } catch (_) {}
  try { browser.kill(); } catch (_) {}
  await sleep(700);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
}