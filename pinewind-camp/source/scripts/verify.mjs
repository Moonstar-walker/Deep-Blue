import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const defaultTarget = join(root, '松风营地.html');
const rawTarget = opt('--url', opt('--file', defaultTarget));
const targetFile = /^(https?|file):/.test(rawTarget) ? '' : resolve(root, rawTarget);
const url = /^(https?|file):/.test(rawTarget) ? rawTarget : pathToFileURL(resolve(root, rawTarget)).href;
const outDir = resolve(root, opt('--out-dir', 'preview'));
const width = 1440, height = 900;
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });

const report = { target: rawTarget, fileSizeKB: targetFile && existsSync(targetFile) ? Math.round(statSync(targetFile).size / 102.4) / 10 : null, startedAt: new Date().toISOString(), checks: {}, errors: [], warnings: [], metrics: {}, shots: {} };
const externalRequests = [];
const check = (name, pass, detail) => { report.checks[name] = { pass: !!pass, detail }; return !!pass; };

async function withSession(label, fn, { mobile = false } = {}) {
  const profileDir = mkdtempSync(join(tmpdir(), 'pinewind-verify-'));
  const browser = spawn(browserPath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
    '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank',
  ], { stdio: 'ignore' });
  let ws = null;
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
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message)); else res(msg.result || {});
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails || {};
        report.errors.push(`[${label}] ` + (d.exception?.description || d.text || 'exception'));
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
        if (msg.params.type === 'error') report.errors.push(`[${label}] ` + text);
        else if (msg.params.type === 'warning') report.warnings.push(`[${label}] ` + text);
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry || {};
        if (e.level === 'error') report.errors.push(`[${label}] ` + (e.text || 'log error'));
        else if (e.level === 'warning') report.warnings.push(`[${label}] ` + (e.text || 'log warning'));
      } else if (msg.method === 'Network.requestWillBeSent') {
        const u = msg.params.request?.url || '';
        if (!/^(file:|data:|blob:|chrome:)/.test(u) && u !== url) externalRequests.push(u);
      } else if (msg.method === 'Inspector.targetCrashed') {
        report.errors.push(`[${label}] TARGET_CRASHED`);
      }
    });
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = nextId++;
      const timer = setTimeout(() => { pending.delete(id); rej(new Error('CDP timeout: ' + method)); }, 20000);
      pending.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
      try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { clearTimeout(timer); pending.delete(id); rej(e); }
    });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value;
    };
    const state = () => evaluate('window.__PINE__.getState()');
    const mouse = async (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseMoved' && extra.dragging ? 1 : type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'mouse', ...extra });
    const clickAt = async (x, y) => { await mouse('mouseMoved', x, y, { buttons: 0 }); await sleep(60); await mouse('mousePressed', x, y); await sleep(40); await mouse('mouseReleased', x, y); };
    const rectOf = async (sel) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};})()`);
    const clickSel = async (sel) => { const r = await rectOf(sel); if (!r) throw new Error('no element ' + sel); await clickAt(r.x, r.y); };
    const touch = async (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id ?? 0 })) });
    const capture = async (name) => {
      if (!args.includes('--shots')) return null;
      await evaluate('window.__PINE__.setFpsCap(6)');
      await sleep(360);
      const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await evaluate('window.__PINE__.setFpsCap(60)');
      await sleep(140);
      const file = join(outDir, name);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      report.shots[name] = file;
      return file;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : width, height: mobile ? 844 : height, deviceScaleFactor: 1, mobile });
    if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const t0 = Date.now();
    await send('Page.navigate', { url });
    let ready = false;
    for (let i = 0; i < 300 && !ready && report.errors.length === 0; i++) {
      try { ready = await evaluate('Boolean(window.__PINE__ && window.__PINE__.getState().ready)'); } catch (_) {}
      if (!ready) await sleep(100);
    }
    const loadedInMs = Date.now() - t0;
    if (!('loadedInMs' in report.metrics)) { report.metrics.loadedInMs = loadedInMs; report.metrics.ready = ready; }
    await sleep(1200);
    await fn({ send, evaluate, state, mouse, clickAt, clickSel, rectOf, touch, capture, ready, loadedInMs });
  } finally {
    try { if (ws) ws.close(); } catch (_) {}
    try { browser.kill(); } catch (_) {}
    await sleep(800);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
  }
}

const near = (a, b, eps) => Math.abs(a - b) <= eps;

try {
  await withSession('interactions', async ({ evaluate, state, mouse, clickSel, capture, ready, loadedInMs }) => {
    console.error('[verify] initial');
    const init = await state();
    const veilGone = await evaluate('document.getElementById("app").classList.contains("ready")');
    const webgl = await evaluate(`(()=>{const c=document.getElementById('scene'); const gl=c.getContext('webgl2')||c.getContext('webgl'); return gl? {ok:true, cw:c.clientWidth, ch:c.clientHeight}: {ok:false};})()`);
    report.metrics.counts = init.counts;
    check('ready', ready && loadedInMs < 15000, `loaded in ${loadedInMs}ms`);
    check('veilFaded', veilGone, 'loading veil fades out after first render');
    check('webglCanvas', webgl.ok && webgl.cw === 1440 && webgl.ch === 900, JSON.stringify(webgl));
    check('initialState', init.ready && init.night === false && init.fireOn === true && init.autoRotate === true && init.fireLevel === 1 && init.fireVisible === true, JSON.stringify({ night: init.night, fireOn: init.fireOn, autoRotate: init.autoRotate, fireLevel: init.fireLevel }));
    check('initialDayLighting', init.dayMix === 1 && init.firefliesOpacity === 0 && init.starsOpacity === 0 && init.moonOpacity === 0 && init.sunOpacity === 1 && near(init.hemiIntensity, 1.0, 0.02) && near(init.keyIntensity, 2.9, 0.05) && near(init.exposure, 1.05, 0.01) && init.fog === '#cfe4ea', JSON.stringify({ hemi: init.hemiIntensity, key: init.keyIntensity, exp: init.exposure, fog: init.fog, sun: init.sunOpacity, moon: init.moonOpacity }));
    check('objectCounts', init.counts.pines === 42 && init.counts.roundTrees === 5 && init.counts.rocks >= 44 && init.counts.fireflies === 72 && init.counts.embers === 64 && init.counts.smoke === 26 && init.counts.butterflies === 6 && init.counts.bulbs === 12 && init.counts.flames === 5 && init.counts.triangles > 15000, JSON.stringify(init.counts));
    const proj = await evaluate('({fire: window.__PINE__.projectTarget(0, 1.2, 0), boat: window.__PINE__.projectBoat(), tent: window.__PINE__.projectTarget(-5.0, 1.4, -2.0), pond: window.__PINE__.projectTarget(10.2, -0.45, 6.8)})');
    const inFrame = (p) => p.x > 120 && p.x < 1320 && p.y > 90 && p.y < 810;
    report.metrics.projection = proj;
    check('defaultFraming', inFrame(proj.fire) && inFrame(proj.boat) && inFrame(proj.tent) && inFrame(proj.pond), JSON.stringify(proj));
    check('defaultCamera', init.camera.dist > 27 && init.camera.dist < 31 && init.camera.polar > 1.2 && init.camera.polar < 1.38 && init.camera.az > 0.5 && init.camera.az < 1.1, JSON.stringify(init.camera));
    const statusText = await evaluate('document.getElementById("statusText").textContent');
    const fireLabel = await evaluate('document.getElementById("fireLabel").textContent');
    check('uiInitialText', statusText === '白天 · 篝火燃烧中' && fireLabel === '燃烧中', `${statusText} / ${fireLabel}`);
    await capture('verify_day.png');

    console.error('[verify] autoRotate + orbit + zoom');
    const cam0 = (await state()).camera;
    await sleep(1300);
    const cam1 = (await state()).camera;
    check('autoRotateSpins', Math.abs(cam1.az - cam0.az) > 0.008 && cam1.dist === cam0.dist, `az ${cam0.az} -> ${cam1.az}`);
    await mouse('mouseMoved', 700, 470, { buttons: 0 });
    await mouse('mousePressed', 700, 470);
    for (let i = 1; i <= 16; i++) { await mouse('mouseMoved', 700 + i * 11, 470 - i * 2.4, { buttons: 1, dragging: true }); await sleep(16); }
    await mouse('mouseReleased', 876, 431.6);
    await sleep(750);
    const cam2 = (await state()).camera;
    const stAfterDrag = await state();
    const orbitLabel = await evaluate('document.getElementById("orbitLabel").textContent');
    check('orbitDrag', Math.abs(cam2.az - cam1.az) > 0.35 && Math.abs(cam2.polar - cam1.polar) > 0.03, JSON.stringify({ az0: cam1.az, az1: cam2.az, polar0: cam1.polar, polar1: cam2.polar }));
    check('dragStopsAutoRotate', stAfterDrag.autoRotate === false && orbitLabel === '自动环绕 · 关', `${stAfterDrag.autoRotate} / ${orbitLabel}`);
    const distBefore = cam2.dist;
    for (let i = 0; i < 5; i++) { await mouse('mouseWheel', 720, 460, { deltaX: 0, deltaY: -180 }); await sleep(45); }
    await sleep(750);
    const cam3 = (await state()).camera;
    check('wheelZoom', cam3.dist < distBefore - 2.0 && cam3.dist >= 11.4, `${distBefore} -> ${cam3.dist}`);
    const prev = await state();
    await mouse('mouseMoved', 860, 740, { buttons: 0 });
    await mouse('mousePressed', 860, 740);
    for (let i = 1; i <= 14; i++) { await mouse('mouseMoved', 860 - i * 12, 740 + i * 8, { buttons: 1, dragging: true }); await sleep(16); }
    await mouse('mouseReleased', 692, 852);
    await sleep(700);
    const cam4 = (await state()).camera;
    check('orbitDragBack', Math.abs(cam4.az - prev.camera.az) > 0.3, `az ${prev.camera.az} -> ${cam4.az}`);

    console.error('[verify] night transition');
    await clickSel('#daySeg button[data-day="0"]');
    await sleep(150);
    const nDom = await evaluate('({night:document.getElementById("app").classList.contains("night"), status:document.getElementById("statusText").textContent, pressed:document.querySelector("#daySeg button[data-day=\\"0\\"]").getAttribute("aria-pressed")})');
    const nStart = await state();
    await sleep(900);
    const nMid = await state();
    await sleep(2100);
    const nEnd = await state();
    check('nightUIImmediate', nStart.night === true && nStart.nightGoal === 1 && nDom.night === true && nDom.pressed === 'true' && nDom.status === '夜晚 · 篝火燃烧中', JSON.stringify(nDom));
    check('nightSmoothTransition', nMid.nightMix > 0.1 && nMid.nightMix < 0.9 && nEnd.nightMix === 1 && nEnd.dayMix === 0, JSON.stringify({ start: nStart.nightMix, mid: nMid.nightMix, end: nEnd.nightMix }));
    report.metrics.nightState = { fireflies: nEnd.firefliesOpacity, stars: nEnd.starsOpacity, moon: nEnd.moonOpacity, sun: nEnd.sunOpacity, lantern: nEnd.lanternLight, tent: nEnd.tentLight, bulbs: nEnd.bulbGlowAvg, hemi: nEnd.hemiIntensity, key: nEnd.keyIntensity, exposure: nEnd.exposure, fog: nEnd.fog, fireLight: nEnd.fireLight };
    check('nightLighting', nEnd.night === true && nEnd.firefliesOpacity === 1 && nEnd.starsOpacity === 0.95 && nEnd.moonOpacity === 1 && nEnd.sunOpacity === 0 && near(nEnd.lanternLight, 19, 0.3) && nEnd.tentLight > 12 && nEnd.tentLight <= 15.1 && nEnd.bulbGlowAvg > 0.3 && near(nEnd.hemiIntensity, 0.5, 0.02) && near(nEnd.keyIntensity, 1.0, 0.05) && near(nEnd.exposure, 0.98, 0.01) && nEnd.fog === '#152446', JSON.stringify({ stars: nEnd.starsOpacity, moon: nEnd.moonOpacity, lantern: nEnd.lanternLight, tent: nEnd.tentLight, bulbs: nEnd.bulbGlowAvg, hemi: nEnd.hemiIntensity, key: nEnd.keyIntensity, fog: nEnd.fog }));
    check('nightFireBright', nEnd.fireLight > 95 && nEnd.fireVisible === true && nEnd.emberActive > 0 && nEnd.smokeActive > 0, JSON.stringify({ fireLight: nEnd.fireLight, embers: nEnd.emberActive, smoke: nEnd.smokeActive }));
    await capture('verify_night.png');

    console.error('[verify] fire off / on');
    await clickSel('#fireBtn');
    await sleep(160);
    const fDom = await evaluate('({label:document.getElementById("fireLabel").textContent, status:document.getElementById("statusText").textContent, off:document.getElementById("app").classList.contains("fire-off"), pressed:document.getElementById("fireBtn").getAttribute("aria-pressed")})');
    const fStart = await state();
    await sleep(560);
    const fMid = await state();
    await sleep(1500);
    const fEnd0 = await state();
    await sleep(3600);
    const fEnd = await state();
    check('fireOffUIImmediate', fStart.fireOn === false && fStart.fireGoal === 0 && fDom.label === '已熄灭' && fDom.status === '夜晚 · 篝火已熄灭' && fDom.off === true && fDom.pressed === 'false', JSON.stringify(fDom));
    check('fireOffSmooth', fMid.fireLevel > 0.05 && fMid.fireLevel < 0.95 && fMid.fireVisible === true && fMid.fireLight > 0, JSON.stringify({ start: fStart.fireLevel, mid: fMid.fireLevel, midLight: fMid.fireLight, end: fEnd.fireLevel }));
    check('fireTailFadesNaturally', fEnd0.fireLevel < 0.01 && fEnd0.fireLight < 0.5 && fEnd0.fireVisible === false && fEnd0.emberActive > 0 && fEnd0.smokeActive > 0, JSON.stringify({ embers: fEnd0.emberActive, smoke: fEnd0.smokeActive }));
    report.metrics.fireOffState = { level: fEnd.fireLevel, fireLight: fEnd.fireLight, fireVisible: fEnd.fireVisible, emberActive: fEnd.emberActive, smokeActive: fEnd.smokeActive };
    check('fireOffDark', fEnd.fireLevel < 0.01 && fEnd.fireLight < 0.5 && fEnd.fireVisible === false && fEnd.emberActive === 0 && fEnd.smokeActive === 0, JSON.stringify(report.metrics.fireOffState));
    check('fireOffKeepsOtherLights', near(fEnd.lanternLight, 19, 0.3) && fEnd.tentLight > 12 && fEnd.bulbGlowAvg > 0.3 && fEnd.firefliesOpacity === 1, JSON.stringify({ lantern: fEnd.lanternLight, tent: fEnd.tentLight, bulbs: fEnd.bulbGlowAvg }));
    await capture('verify_night_fireoff.png');
    await clickSel('#fireBtn');
    await sleep(150);
    const fOnStart = await state();
    await sleep(1250);
    const fOnEnd = await state();
    check('fireOnAgain', fOnStart.fireOn === true && fOnStart.fireGoal === 1 && fOnEnd.fireLevel === 1 && fOnEnd.fireVisible === true && fOnEnd.fireLight > 95 && fOnEnd.emberActive > 0 && fOnEnd.smokeActive > 0, JSON.stringify({ level: fOnEnd.fireLevel, fireLight: fOnEnd.fireLight, embers: fOnEnd.emberActive, smoke: fOnEnd.smokeActive }));

    console.error('[verify] back to day + keys');
    await clickSel('#daySeg button[data-day="1"]');
    await sleep(2600);
    const dEnd = await state();
    check('backToDay', dEnd.night === false && dEnd.nightMix === 0 && dEnd.dayMix === 1 && dEnd.sunOpacity === 1 && dEnd.moonOpacity === 0 && dEnd.starsOpacity === 0 && dEnd.firefliesOpacity === 0 && near(dEnd.lanternLight, 2, 0.1) && dEnd.tentLight > 2.4 && dEnd.tentLight <= 3.25 && dEnd.fog === '#cfe4ea' && near(dEnd.keyIntensity, 2.9, 0.05), JSON.stringify({ night: dEnd.night, mix: dEnd.nightMix, sun: dEnd.sunOpacity, lantern: dEnd.lanternLight, tent: dEnd.tentLight, key: dEnd.keyIntensity, fog: dEnd.fog }));

    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", {key:"n"}))');
    await sleep(1400);
    const kN = await state();
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", {key:"n"}))');
    await sleep(1200);
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", {key:"f"}))');
    await sleep(1700);
    const kF1 = await state();
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", {key:"f"}))');
    await sleep(1100);
    const kF2 = await state();
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", {key:"a"}))');
    await sleep(200);
    const kA1 = await state();
    await evaluate('window.dispatchEvent(new KeyboardEvent("keydown", {key:"a"}))');
    await sleep(200);
    const kA2 = await state();
    check('keyboardShortcuts', kN.night === true && kF1.fireOn === false && kF1.fireLevel === 0 && kF2.fireOn === true && kF2.fireLevel === 1 && kA1.autoRotate === true && kA2.autoRotate === false, JSON.stringify({ n: kN.night, fOff: kF1.fireLevel, fOn: kF2.fireLevel, a1: kA1.autoRotate, a2: kA2.autoRotate }));

    console.error('[verify] reset + orbit button');
    await clickSel('#orbitBtn');
    await sleep(250);
    const orbitOn = await state();
    await clickSel('#orbitBtn');
    await sleep(250);
    const orbitOff = await state();
    check('orbitButton', orbitOn.autoRotate === true && orbitOff.autoRotate === false, `${orbitOn.autoRotate} -> ${orbitOff.autoRotate}`);
    await evaluate('window.__PINE__.setDay(true, true); window.__PINE__.setFire(true, true); window.__PINE__.setView(0.62, 1.29, 29.2, 0.1, 2.0, 1.0);');
    await sleep(500);
    await capture('verify_final_day.png');
  });

  await withSession('performance', async ({ evaluate, state, ready, loadedInMs }) => {
    console.error('[verify] performance');
    await evaluate('window.__PINE__.setAutoRotate(false)');
    await sleep(600);
    const fps = await evaluate('window.__PINE__.measureFps(2600)');
    const st = await state();
    report.metrics.fps = fps;
    report.metrics.render = st.render;
    report.metrics.quality = st.quality;
    report.metrics.dpr = st.dpr;
    check('frameRate', fps.fps >= 30, `${fps.fps} fps (dpr ${st.dpr}, quality ${st.quality})`);
    check('renderBudget', st.render.triangles > 10000 && st.render.triangles < 120000 && st.render.calls > 20 && st.render.calls < 900, JSON.stringify(st.render));
    check('qualityStable', st.quality === 1, `quality ${st.quality}, dpr ${st.dpr}`);
    const info = await evaluate(`(()=>{const c=document.createElement('canvas'); const gl=c.getContext('webgl2')||c.getContext('webgl'); const ext=gl&&gl.getExtension('WEBGL_debug_renderer_info'); return gl? {renderer: ext? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL): 'n/a', version: gl.getParameter(gl.VERSION)} : null;})()`);
    report.metrics.gpu = info;
  }, {});

  await withSession('mobile', async ({ evaluate, state, touch, rectOf, clickSel, capture }) => {
    console.error('[verify] mobile');
    const mob = await evaluate(`(()=>{ const p=document.getElementById('panel').getBoundingClientRect(); const b=document.getElementById('brand').getBoundingClientRect(); const h=document.getElementById('hint'); const s=document.getElementById('status'); const hr=h.getBoundingClientRect(); const sr=s.getBoundingClientRect(); return { cw: document.getElementById('scene').clientWidth, ch: document.getElementById('scene').clientHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, pl: Math.round(p.left), pr: Math.round(p.right), pt: Math.round(p.top), pb: Math.round(p.bottom), pw: Math.round(p.width), ph: Math.round(p.height), bl: Math.round(b.left), br: Math.round(b.right), bt: Math.round(b.top), bb: Math.round(b.bottom), hintHidden: getComputedStyle(h).display === 'none' || hr.width === 0, statusHidden: getComputedStyle(s).display === 'none' || sr.width === 0, buttons: document.querySelectorAll('#panel button').length }; })()`);
    report.metrics.mobileLayout = mob;
    check('mobileLayout', mob.cw === 390 && mob.ch === 844 && mob.sw <= 390 && mob.sh <= 844 && mob.pl >= 0 && mob.pr <= 390 && mob.pt >= 380 && mob.pb <= 844 && mob.pw > 300 && mob.ph > 80 && mob.bl >= 0 && mob.br <= 390 && mob.bt >= 0 && mob.hintHidden && mob.statusHidden && mob.buttons === 4, JSON.stringify(mob));
    await evaluate('window.__PINE__.setAutoRotate(false)');
    await sleep(500);
    const t0 = await state();
    await touch('touchStart', [[190, 300, 1]]);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', [[190 + i * 9, 300 + i * 2, 1]]); await sleep(24); }
    await touch('touchEnd', []);
    await sleep(700);
    const t1 = await state();
    check('touchRotate', Math.abs(t1.camera.az - t0.camera.az) > 0.2 && t1.autoRotate === false, `az ${t0.camera.az} -> ${t1.camera.az}`);
    await touch('touchStart', [[150, 320, 1], [240, 320, 2]]);
    await sleep(60);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', [[150 - i * 9, 320, 1], [240 + i * 9, 320, 2]]); await sleep(30); }
    await touch('touchEnd', []);
    await sleep(700);
    const t2 = await state();
    check('touchPinchZoom', t2.camera.dist < t1.camera.dist - 1.2, `dist ${t1.camera.dist} -> ${t2.camera.dist}`);
    await clickSel('#daySeg button[data-day="0"]');
    await sleep(2500);
    const t3 = await state();
    check('mobileDayNight', t3.night === true && t3.nightMix === 1 && t3.firefliesOpacity === 1, JSON.stringify({ night: t3.night, mix: t3.nightMix }));
    await capture('verify_mobile_night.png');
    await clickSel('#fireBtn');
    await sleep(1700);
    const t4 = await state();
    check('mobileFireToggle', t4.fireOn === false && t4.fireLevel === 0 && t4.fireLight < 0.5 && t4.fireVisible === false, JSON.stringify({ fireOn: t4.fireOn, level: t4.fireLevel, light: t4.fireLight }));
    await clickSel('#fireBtn');
    await sleep(1100);
    await clickSel('#daySeg button[data-day="1"]');
    await sleep(2600);
    await capture('verify_mobile_day.png');
  }, { mobile: true });

  check('noErrors', report.errors.length === 0, report.errors.slice(0, 3).join(' | '));
  check('noWarnings', report.warnings.length === 0, report.warnings.slice(0, 3).join(' | '));
  check('noExternalRequests', externalRequests.length === 0, externalRequests.slice(0, 3).join(' | '));
} catch (err) {
  report.fatal = err && err.stack || String(err);
  report.errors.push('VERIFY_FATAL: ' + (err && err.message || err));
  report.checks.fatal = { pass: false, detail: String(err && err.message || err) };
}

const checks = report.checks;
const total = Object.keys(checks).length;
const passed = Object.values(checks).filter((c) => c.pass).length;
report.ok = passed === total && report.errors.length === 0 && report.warnings.length === 0 && externalRequests.length === 0;
report.summary = { passed, total, ok: report.ok, errors: report.errors.length, warnings: report.warnings.length, externalRequests: externalRequests.length };
report.finishedAt = new Date().toISOString();
writeFileSync(join(outDir, 'verify-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ summary: report.summary, failed: Object.entries(checks).filter(([, v]) => !v.pass).map(([k, v]) => `${k}: ${v.detail}`), metrics: { ...report.metrics, projection: undefined, mobileLayout: undefined }, errors: report.errors.slice(0, 4), warnings: report.warnings.slice(0, 4) }, null, 2));
process.exit(report.ok ? 0 : 1);