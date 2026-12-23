import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const defaultTarget = join(root, '星愿圣诞树.html');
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
  const profileDir = mkdtempSync(join(tmpdir(), 'starwish-verify-'));
  const browser = spawn(browserPath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
    '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', 'about:blank',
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
        report.errors.push(d.exception?.description || d.text || 'exception');
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || '')).join(' ');
        if (msg.params.type === 'error') report.errors.push(text);
        else if (msg.params.type === 'warning') report.warnings.push(text);
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry || {};
        if (e.level === 'error') report.errors.push(e.text || 'log error');
        else if (e.level === 'warning') report.warnings.push(e.text || 'log warning');
      } else if (msg.method === 'Network.requestWillBeSent') {
        const u = msg.params.request?.url || '';
        if (!/^(file:|data:|blob:|chrome:)/.test(u) && u !== url) externalRequests.push(u);
      } else if (msg.method === 'Inspector.targetCrashed') {
        report.errors.push('TARGET_CRASHED');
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
    const state = () => evaluate('window.__STARWISH__.getState()');
    const mouse = async (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseMoved' && extra.dragging ? 1 : type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'mouse', ...extra });
    const clickAt = async (x, y) => { await mouse('mouseMoved', x, y, { buttons: 0 }); await sleep(60); await mouse('mousePressed', x, y); await sleep(40); await mouse('mouseReleased', x, y); };
    const rectOf = async (sel) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};})()`);
    const clickSel = async (sel) => { const r = await rectOf(sel); if (!r) throw new Error('no element ' + sel); await clickAt(r.x, r.y); };
    const capture = async (name) => {
      if (!args.includes('--shots')) return null;
      await evaluate('window.__STARWISH__.setFpsCap(8)');
      await sleep(320);
      const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await evaluate('window.__STARWISH__.setFpsCap(60)');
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
      try { ready = await evaluate('Boolean(window.__STARWISH__ && window.__STARWISH__.getState().ready)'); } catch (_) {}
      if (!ready) await sleep(100);
    }
    const loadedInMs = Date.now() - t0;
    if (!('loadedInMs' in report.metrics)) { report.metrics.loadedInMs = loadedInMs; report.metrics.ready = ready; }
    await sleep(1300);
    await fn({ send, evaluate, state, mouse, clickAt, clickSel, rectOf, capture, ready, loadedInMs });
  } finally {
    try { if (ws) ws.close(); } catch (_) {}
    try { browser.kill(); } catch (_) {}
    await sleep(800);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
  }
}

try {
  await withSession('interactions', async ({ evaluate, state, mouse, clickAt, clickSel, capture, ready, loadedInMs }) => {
    const init = await state();
    report.metrics.counts = init.counts;
    const loaderHidden = await evaluate('document.getElementById("loader").classList.contains("hidden")');
    check('ready', ready, `loaded in ${loadedInMs}ms`);
    check('loaderHidden', loaderHidden, 'loading curtain fades out');
    check('initialState', init.ready && init.T < 6 && init.chapter <= 1 && init.wishShown === false, JSON.stringify({ T: init.T, chapter: init.chapter }));
    check('objectCounts', init.counts.needles > 8000 && init.counts.blobs > 800 && init.counts.ornaments >= 55 && init.counts.gifts === 11 && init.counts.snow >= 1400 && init.counts.ribbon > 2000 && init.counts.garland > 500 && init.counts.stars >= 1500, JSON.stringify(init.counts));

    console.error('[verify] chapters');
    await evaluate('window.__STARWISH__.freeze()');
    const chapterProbe = [
      [1.6, 0, '星火初临', false], [7, 1, '光脉蜿蜒', false], [15, 2, '松枝舒展', false], [23, 3, '繁星点灯', false],
      [29.5, 4, '雪原来信', false], [36, 5, '祝福降临', true], [44, 6, '星愿盛放', true],
    ];
    const chResults = [];
    let prevProgress = -1, progressMono = true;
    for (const [t, idx, name, wish] of chapterProbe) {
      await evaluate(`window.__STARWISH__.setTime(${t})`);
      await sleep(520);
      const st = await state();
      const dom = await evaluate('({idx:document.getElementById("chIdx").textContent,name:document.getElementById("chName").textContent,show:document.getElementById("wish").classList.contains("show")})');
      const okRow = st.chapter === idx && dom.idx === String(idx + 1).padStart(2, '0') && dom.name === name && st.wishShown === wish && dom.show === wish;
      if (st.progress < prevProgress) progressMono = false;
      prevProgress = st.progress;
      chResults.push({ t, ok: okRow, ch: dom.name, progress: st.progress, wishShown: st.wishShown });
    }
    check('chapters', chResults.every((r) => r.ok), JSON.stringify(chResults.map((r) => [r.t, r.ok, r.ch, r.progress])));
    check('progressMonotonic', progressMono && chResults[6].progress === 100, `progress ${chResults[0].progress} → ${chResults[6].progress}`);
    await evaluate('window.__STARWISH__.setTime(2.2)');
    await sleep(600);
    const starPt = await evaluate('window.__STARWISH__.projectStar()');
    check('openingStar', starPt.x > 420 && starPt.x < 1020 && starPt.y > 30 && starPt.y < 330, JSON.stringify(starPt));
    await capture('01_opening.png');

    console.error('[verify] replay/skip');
    await clickSel('#replayBtn');
    await sleep(420);
    let st = await state();
    const replayOk = st.T < 3.2 && st.paused === false && st.wishShown === false && st.chapter === 0 && st.progress < 10;
    check('replay', replayOk, JSON.stringify({ T: st.T, paused: st.paused, chapter: st.chapter, wishShown: st.wishShown }));
    await clickSel('#skipBtn');
    await sleep(350);
    st = await state();
    const skipOk = st.T >= 40.8 && st.T < 46 && st.chapter === 6 && st.wishShown === true && (st.fxActive + st.fxShells) > 0;
    check('skip', skipOk, JSON.stringify({ T: st.T, chapter: st.chapter, wishShown: st.wishShown, fx: st.fxActive + st.fxShells }));
    await sleep(1500);
    st = await state();
    check('finaleFireworks', st.fxActive > 80, `active particles ${st.fxActive}`);

    console.error('[verify] wish');
    const line0 = (await state()).line;
    await clickSel('#wishBtn');
    await sleep(900);
    st = await state();
    const line1 = st.line;
    const flashGo = await evaluate('document.getElementById("flash").classList.contains("go")');
    check('wishButton', line1 !== line0 && (st.fxActive + st.fxShells) > 100 && st.pulse > 0.2 && flashGo, JSON.stringify({ line: line1, fx: st.fxActive + st.fxShells, pulse: st.pulse, flashGo }));
    await sleep(900);
    await clickSel('#wishBtn');
    await sleep(700);
    const line2 = (await state()).line;
    check('wishCyclesBlessing', line2 !== line1 && line2 !== line0, `${line0} → ${line1} → ${line2}`);

    console.error('[verify] starClick');
    await sleep(700);
    const pt2 = await evaluate('window.__STARWISH__.projectStar()');
    const lineBeforeStar = (await state()).line;
    await clickAt(pt2.x, pt2.y);
    await sleep(800);
    st = await state();
    check('starClickWish', st.line !== lineBeforeStar, `${lineBeforeStar} → ${st.line}`);

    console.error('[verify] drag');
    const before = await state();
    const lineBeforeDrag = before.line;
    await mouse('mouseMoved', 760, 440, { buttons: 0 });
    await mouse('mousePressed', 760, 440);
    for (let i = 1; i <= 14; i++) { await mouse('mouseMoved', 760 + i * 12, 440 + i * 2.2, { buttons: 1, dragging: true }); await sleep(16); }
    await mouse('mouseReleased', 928, 471);
    await sleep(650);
    let after = await state();
    check('orbitDrag', Math.abs(after.user.az - before.user.az) > 0.45 && Math.abs(after.rig.az - before.rig.az) > 0.12 && after.line === lineBeforeDrag, JSON.stringify({ az: after.user.az, rigAzDiff: Math.round((after.rig.az - before.rig.az) * 100) / 100, lineKept: after.line === lineBeforeDrag }));

    console.error('[verify] wheel');
    const distBefore = (await state()).rig.dist;
    for (let i = 0; i < 4; i++) { await mouse('mouseWheel', 760, 450, { deltaX: 0, deltaY: -160 }); await sleep(40); }
    await sleep(700);
    after = await state();
    check('wheelZoom', after.user.zoom < -0.2 && after.rig.dist < distBefore - 0.8, JSON.stringify({ zoom: after.user.zoom, distBefore: Math.round(distBefore * 10) / 10, distAfter: Math.round(after.rig.dist * 10) / 10 }));

    console.error('[verify] touch');
    await clickSel('#replayBtn');
    await sleep(300);
    await clickSel('#skipBtn');
    await sleep(500);
    const touchRes = await evaluate(`(()=>{
      const c = document.getElementById('scene');
      const ev = (type, id, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 21, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      const s0 = window.__STARWISH__.getState();
      ev('pointerdown', 21, 600, 430); ev('pointermove', 21, 520, 436); ev('pointermove', 21, 470, 440); ev('pointerup', 21, 470, 440);
      const s1 = window.__STARWISH__.getState();
      ev('pointerdown', 31, 660, 460); ev('pointerdown', 32, 760, 460);
      ev('pointermove', 31, 620, 460); ev('pointermove', 32, 820, 460);
      ev('pointerup', 31, 620, 460); ev('pointerup', 32, 820, 460);
      const s2 = window.__STARWISH__.getState();
      return { az0: s0.user.az, az1: s1.user.az, zoom1: s1.user.zoom, zoom2: s2.user.zoom };
    })()`);
    check('touchControls', Math.abs(touchRes.az1 - touchRes.az0) > 0.25 && Math.abs(touchRes.zoom2 - touchRes.zoom1) > 0.15, JSON.stringify(touchRes));

    console.error('[verify] music');
    await clickSel('#musicBtn');
    await sleep(650);
    const m1 = await state();
    const musicClassOn = await evaluate('document.getElementById("musicBtn").classList.contains("on")');
    await clickSel('#musicBtn');
    await sleep(450);
    const m2 = await state();
    check('musicBox', m1.audioOn === true && musicClassOn === true && m2.audioOn === false, JSON.stringify({ on: m1.audioOn, off: m2.audioOn, classOn: musicClassOn }));

    console.error('[verify] curated');
    if (args.includes('--shots')) for (const [t, name, wish] of [[8.2, '02_ribbon.png', false], [16, '03_foliage.png', false], [23.5, '04_lights.png', false], [30.5, '05_gifts.png', false], [46.5, '06_finale_wish.png', true]]) {
      await evaluate(`window.__STARWISH__.setTime(${t})`);
      await sleep(wish ? 350 : 1900);
      if (wish) { await evaluate('window.__STARWISH__.wish()'); await sleep(2100); }
      console.error('[verify] capturing ' + name);
      await capture(name);
    }
  });

  await withSession('natural', async ({ evaluate, state, capture }) => {
    console.error('[verify] natural');
    const tRun0 = Date.now();
    const run = { samples: [], chapters: new Set(), maxFx: 0, stallMax: 0, minFps: 999, naturalShot: null, lastT: 0, lastSampleAt: Date.now() };
    let shotDone = false;
    while (Date.now() - tRun0 < 60000) {
      const s = await state();
      const now = Date.now();
      run.chapters.add(s.chapter);
      run.maxFx = Math.max(run.maxFx, s.fxActive + s.fxShells);
      if (s.fps > 0) run.minFps = Math.min(run.minFps, s.fps);
      if (s.T <= run.lastT + 0.01 && !s.paused && s.T < 46) run.stallMax = Math.max(run.stallMax, now - run.lastSampleAt);
      if (s.T > run.lastT + 0.01) run.lastSampleAt = now;
      run.lastT = s.T;
      run.samples.push([Math.round(s.T * 10) / 10, s.chapter, s.fps, s.contextLost ? 1 : 0]);
      if (args.includes('--shots') && !shotDone && s.T >= 38.0 && s.T <= 40.5) {
        run.naturalShot = await capture('natural_fireworks.png');
        shotDone = true;
        run.lastSampleAt = Date.now();
      }
      if (s.T >= 46.5) break;
      await sleep(420);
    }
    await sleep(500);
    const endState = await state();
    const fpsFinal = await evaluate('window.__STARWISH__.measureFps(3000)');
    report.metrics.naturalRun = { seconds: Math.round((Date.now() - tRun0) / 100) / 10, endT: endState.T, chapter: endState.chapter, wishShown: endState.wishShown, chaptersVisited: [...run.chapters].sort(), maxFx: run.maxFx, minSmoothedFps: Math.round(run.minFps), finalFps: fpsFinal, stallMaxMs: Math.round(run.stallMax), samples: run.samples.filter((_, i) => i % 5 === 0) };
    report.metrics.counts = endState.counts;
    check('naturalPlayback', endState.T >= 46.5 && endState.chapter === 6 && endState.wishShown === true && run.chapters.has(0) && run.chapters.has(2) && run.chapters.has(4) && run.chapters.has(6), `T=${endState.T}, chapters=${[...run.chapters].sort().join(',')}`);
    check('naturalFireworks', run.maxFx > 120, `peak fireworks particles ${run.maxFx}`);
    check('smoothFrameRate', fpsFinal.fps >= 30, `final rendered FPS ${fpsFinal.fps} (dpr ${fpsFinal.dpr}, quality ${fpsFinal.quality})`);
    check('noStall', run.stallMax < 1600, `max stall ${Math.round(run.stallMax)}ms`);
    check('contextStable', endState.contextLost === false && report.warnings.filter((w) => /CONTEXT_LOST/i.test(w)).length === 0, 'WebGL context never lost');
    check('noErrors', report.errors.length === 0, report.errors.slice(0, 3).join(' | '));
    check('noWarnings', report.warnings.length === 0, report.warnings.slice(0, 3).join(' | '));
    check('noExternalRequests', externalRequests.length === 0, externalRequests.slice(0, 3).join(' | '));
    report.metrics.fps = fpsFinal;
    report.metrics.finalState = { T: endState.T, chapter: endState.chapter, qualityScale: endState.qualityScale, dpr: endState.dpr, line: endState.line };
  });

  await withSession('mobile', async ({ evaluate, capture }) => {
    console.error('[verify] mobile');
    await evaluate('window.__STARWISH__.freeze()');
    await evaluate('window.__STARWISH__.setTime(46.5)');
    await sleep(2600);
    const mob = await evaluate(`(()=>{ const w=document.getElementById('wish').getBoundingClientRect(); const b=document.getElementById('wishBtn').getBoundingClientRect(); const t=document.querySelector('.timeline').getBoundingClientRect(); return { compact: window.__STARWISH__.getState().compact, cw: document.getElementById('scene').clientWidth, sw: document.documentElement.scrollWidth, wl: Math.round(w.left), wr: Math.round(w.right), wt: Math.round(w.top), wb: Math.round(w.bottom), bl: Math.round(b.left), br: Math.round(b.right), bt: Math.round(b.top), bb: Math.round(b.bottom), tl: Math.round(t.left), tr: Math.round(t.right), tb: Math.round(t.bottom) }; })()`);
    await capture('07_mobile_finale.png');
    check('mobileLayout', mob.compact === true && mob.cw === 390 && mob.sw <= 390 && mob.wl >= 0 && mob.wr <= 390 && mob.wt >= 0 && mob.wb <= mob.bb && mob.bl >= 0 && mob.br <= 390 && mob.bt >= 0 && mob.bb < 640 && mob.tl >= 0 && mob.tr <= 390, JSON.stringify(mob));
  }, { mobile: true });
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
console.log(JSON.stringify({ summary: report.summary, failed: Object.entries(checks).filter(([, v]) => !v.pass).map(([k, v]) => `${k}: ${v.detail}`), metrics: report.metrics, errors: report.errors.slice(0, 3), warnings: report.warnings.slice(0, 3) }, null, 2));
process.exit(report.ok ? 0 : 1);