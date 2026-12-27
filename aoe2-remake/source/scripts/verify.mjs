import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const shotsOn = args.includes('--shots');
const defaultTarget = join(root, '帝国时代2.html');
const rawTarget = opt('--url', opt('--file', defaultTarget));
const isWeb = /^(https?|file):/.test(rawTarget);
const targetFile = isWeb ? '' : resolve(root, rawTarget);
const url = isWeb ? rawTarget : pathToFileURL(resolve(root, rawTarget)).href;
const outDir = resolve(root, opt('--out-dir', 'preview'));
const width = 1440, height = 900;
const browserPath = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error('Chrome/Edge not found');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });

const report = { target: rawTarget, fileSizeKB: targetFile && existsSync(targetFile) ? Math.round(statSync(targetFile).size / 102.4) / 10 : null, startedAt: new Date().toISOString(), checks: {}, errors: [], warnings: [], metrics: {}, shots: {} };
const externalRequests = [];
const check = (name, pass, detail) => { report.checks[name] = { pass: !!pass, detail }; return !!pass; };
const near = (a, b, eps) => Math.abs(a - b) <= eps;

async function withSession(label, fn, { mobile = false, query = '' } = {}) {
  const profileDir = mkdtempSync(join(tmpdir(), 'aoe2-verify-'));
  const browser = spawn(browserPath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`,
    '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', 'about:blank',
  ], { stdio: 'ignore' });
  let ws = null; let nextId = 1; const pending = new Map();
  const localErrors = [];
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
        const { res, rej } = pending.get(msg.id); pending.delete(msg.id);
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
        if (!/^(file:|data:|blob:|chrome:)/.test(u) && u !== url && !u.startsWith(url.split('?')[0])) externalRequests.push(u);
      } else if (msg.method === 'Inspector.targetCrashed') {
        report.errors.push(`[${label}] TARGET_CRASHED`);
      }
    });
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = nextId++;
      const timer = setTimeout(() => { pending.delete(id); rej(new Error('CDP timeout: ' + method)); }, 240000);
      pending.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
      try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { clearTimeout(timer); pending.delete(id); rej(e); }
    });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value;
    };
    const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse', ...extra });
    const hoverAt = async (x, y) => { await mouse('mouseMoved', x, y, { buttons: 0 }); await sleep(120); };
    const clickAt = async (x, y, button = 'left') => {
      await mouse('mouseMoved', x, y, { button, buttons: 0 }); await sleep(70);
      await mouse('mousePressed', x, y, { button, buttons: button === 'left' ? 1 : 2 }); await sleep(60);
      await mouse('mouseReleased', x, y, { button, buttons: 0 }); await sleep(90);
    };
    const rectOf = async (sel) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};})()`);
    const clickSel = async (sel, button = 'left') => { const r = await rectOf(sel); if (!r) throw new Error('no element ' + sel); await clickAt(r.x, r.y, button); };
    const key = async (k, code, vk, modifiers = 0) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers }); await sleep(30); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers }); await sleep(70); };
    const pressF = async (n) => key(`F${n}`, `F${n}`, 111 + n);
    const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id ?? 0 })) });
    const capture = async (name) => {
      if (!shotsOn) return null;
      const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const file = join(outDir, name);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      report.shots[name] = file; return file;
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : width, height: mobile ? 844 : height, deviceScaleFactor: 1, mobile });
    if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const t0 = Date.now();
    await send('Page.navigate', { url: url + query });
    let ready = false;
    for (let i = 0; i < 400 && !ready && report.errors.length === 0; i++) {
      try { ready = await evaluate('Boolean(window.__app && window.__runSelfCheck)'); } catch (_) { /* navigating */ }
      if (!ready) await sleep(100);
    }
    const loadedInMs = Date.now() - t0;
    await sleep(900);
    await fn({ send, evaluate, mouse, hoverAt, clickAt, clickSel, rectOf, key, pressF, touch, capture, ready, loadedInMs });
  } finally {
    try { if (ws) ws.close(); } catch (_) { /* ignore */ }
    try { browser.kill(); } catch (_) { /* ignore */ }
    await sleep(800);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
    localErrors.forEach((e) => report.errors.push(e));
  }
}

const proj = (x, y, z) => `(()=>{const p=window.__app.renderer.project(${x},${y},${z}); return {x:p.x,y:p.y};})()`;

try {
  await withSession('flow', async ({ evaluate, mouse, hoverAt, clickAt, clickSel, rectOf, key, pressF, capture, ready, loadedInMs }) => {
    report.metrics.loadedInMs = loadedInMs; report.metrics.ready = ready;
    check('页面加载完成', ready && loadedInMs < 20000, `loaded in ${loadedInMs}ms`);
    const menu0 = await evaluate(`(()=>{const c=document.querySelectorAll('.civCard').length, m=document.querySelectorAll('.mapCard').length, t=document.querySelectorAll('.mtab').length, on=document.querySelectorAll('.civCard.on').length; const menu=document.getElementById('menu'); return {c,m,t,on,visible:!menu.classList.contains('hidden'), bg: getComputedStyle(document.querySelector('.menuBg')).backgroundImage.slice(0,60)};})()`);
    check('主菜单：13 文明 / 4 地图 / 2 模式页签 / 背景预览半透明', menu0.c === 13 && menu0.m === 4 && menu0.t === 2 && menu0.on === 1 && menu0.visible, JSON.stringify(menu0));
    const gl0 = await evaluate(`(()=>{const c=document.getElementById('gl'); const r=c.getBoundingClientRect(); return {w:r.width,h:r.height,ctx: !!(c.getContext('webgl2')||c.getContext('webgl'))};})()`);
    check('WebGL 画布铺满视口', gl0.ctx && gl0.w === 1440 && gl0.h === 900, JSON.stringify(gl0));
    await capture('verify_01_menu.png');

    console.error('[verify] menu -> real clicks -> start skirmish');
    await clickSel('.civCard[data-v="japanese"]');
    await clickSel('.mapCard[data-v="blackforest"]');
    await clickSel('[data-act="menuSize"][data-v="160"]');
    await clickSel('[data-act="menuPlayers"][data-v="4"]');
    const menu1 = await evaluate(`({civ:document.querySelector('.civCard.on')?.dataset.v, map:document.querySelector('.mapCard.on')?.dataset.v, size:document.querySelector('[data-act="menuSize"].on')?.dataset.v, pl:document.querySelector('[data-act="menuPlayers"].on')?.dataset.v, info:document.querySelector('.civInfo b')?.textContent})`);
    check('主菜单：点击切换文明 / 地图 / 尺寸 / 对手', menu1.civ === 'japanese' && menu1.map === 'blackforest' && menu1.size === '160' && menu1.pl === '4' && /日本/.test(menu1.info || ''), JSON.stringify(menu1));
    await clickSel('[data-act="startSkirmish"]');
    await sleep(900);
    const started = await evaluate(`(()=>{const e=window.__app.engine; const menu=document.getElementById('menu'), hud=document.getElementById('hud'); return {has:!!e, civ:e?.opts.civ, map:e?.opts.mapId, size:e?.opts.size, players:e?.opts.playerCount, state:e?.state, menuHidden:menu.classList.contains('hidden'), hudVisible:!hud.classList.contains('hidden'), t0:e?.time, banner:document.getElementById('bigBanner')?.textContent.slice(0,30)};})()`);
    check('开始对局：真实点击生效并进入对局', started.has && started.civ === 'japanese' && started.map === 'blackforest' && started.size === 160 && started.players === 4 && started.state === 'playing' && started.menuHidden && started.hudVisible, JSON.stringify(started));
    await sleep(1600);
    const t1 = await evaluate('window.__app.engine.time');
    check('20Hz 定步长推进', t1 - started.t0 > 0.8 && t1 - started.t0 < 2.4, `dt=${(t1 - started.t0).toFixed(2)}s`);
    const top0 = await evaluate(`({res:document.getElementById('resbar')?.textContent.replace(/\\s+/g,' ').trim().slice(0,60), age:document.getElementById('agebar')?.textContent.replace(/\\s+/g,' ').trim().slice(0,60), obj:document.getElementById('objectives')?.textContent.replace(/\\s+/g,' ').trim().slice(0,50), slots:document.querySelectorAll('#cmdGrid .slot').length})`);
    check('HUD：资源栏 / 时代条 / 目标面板就绪', /木/.test(top0.res) && /肉/.test(top0.res) && /金/.test(top0.res) && /石/.test(top0.res) && /开拓时代/.test(top0.age) && top0.obj.length > 4, JSON.stringify(top0));

    console.error('[verify] selfcheck');
    const sc = await evaluate('window.__runSelfCheck().then(r=>JSON.stringify({ok:r.ok,passed:r.passed,total:r.total,fps:+r.fps.toFixed(1),failed:r.checks.filter(c=>!c.ok)}))');
    const scObj = JSON.parse(sc);
    report.metrics.selfcheck = scObj;
    check('内置自检 __runSelfCheck()', scObj.ok && scObj.passed === scObj.total, `${scObj.passed}/${scObj.total} fps=${scObj.fps} failed=${JSON.stringify(scObj.failed).slice(0, 300)}`);
    await sleep(600);

    await evaluate(`window.__app.engine.applyCheat('marco'); window.__app.engine.updateFog && window.__app.engine.updateFog(true); 'ok'`);
    await sleep(400);
    const base = await evaluate(`(()=>{const e=window.__app.engine, r=window.__app.renderer; const pl=e.players[0]; const tc=[...e.buildings.values()].find(b=>b.owner===0&&b.type==='tc'); const vs=[...e.units.values()].filter(u=>u.owner===0&&u.type==='villager'&&!u.dead); let best=null; const trees=e.resources.filter(x=>x.type==='tree'&&x.alive&&e.isTileExplored(x.x,x.z)); for(const v of vs){for(const t of trees){const d=Math.hypot(t.x+0.5-v.x,t.z+0.5-v.z); if(!best||d<best.d) best={v:v.id,t:t.id,d,x:(v.x+t.x+0.5)/2,z:(v.z+t.z+0.5)/2};}} const id=best.v; return {tc:tc.id, tcx:tc.tx+tc.w/2, tcz:tc.tz+tc.h/2, v:best.v, t:best.t, d:+best.d.toFixed(2), mx:best.x, mz:best.z, vs:vs.length, W:pl.res.W, F:pl.res.F, units:e.units.size};})()`);
    report.metrics.base = base;
    await evaluate(`window.__app.renderer.centerOn(${base.mx}, ${base.mz})`);
    await sleep(350);
    const pTc = await evaluate(proj(base.tcx, 0.9, base.tcz));
    await hoverAt(pTc.x, pTc.y);
    await clickAt(pTc.x, pTc.y);
    await sleep(250);
    const selTc = await evaluate(`({sel: window.__app.hud.selection.slice(), info: document.getElementById('selInfo').textContent.replace(/\\s+/g,' ').trim().slice(0,40), slots: document.querySelectorAll('#cmdGrid .slot').length, cols: getComputedStyle(document.getElementById('cmdGrid')).gridTemplateColumns.split(' ').filter(x=>x&&x!=='none').length, first: document.querySelector('#cmdGrid .slot')?.textContent.replace(/\\s+/g,' ').trim().slice(0,24)})`);
    check('画布左键点选城镇中心 + 3×5 指令网格', selTc.sel.includes(base.tc) && /城镇中心/.test(selTc.info) && selTc.slots >= 5 && selTc.slots <= 15 && selTc.cols === 5, JSON.stringify(selTc));
        await key('q', 'KeyQ', 81);
    await sleep(300);
    const q1 = await evaluate(`(()=>{const tc=window.__app.engine.buildings.get(${base.tc}); return {len: tc.queue.length, qi: tc.queue[0]?.type, row: document.querySelectorAll('#queueRow .qItem').length};})()`);
    check('热键 Q：城镇中心训练村民进入队列', q1.len === 1 && q1.row === 1, JSON.stringify(q1));
    await capture('verify_02_game.png');
    await clickSel('#queueRow .qItem');
    await sleep(250);
    const q2 = await evaluate(`window.__app.engine.buildings.get(${base.tc}).queue.length`);
    check('点击队列条取消训练', q2 === 0, `queue=${q2}`);

    console.error('[verify] hover/select villager -> right click tree -> gather');
    const pV = await evaluate(`(()=>{const r=window.__app.renderer, e=window.__app.engine; const u=e.units.get(${base.v}); const p=r.project(u.x, r.tileH(u.x, u.z)+0.5, u.z); return {x:p.x,y:p.y,ux:u.x,uz:u.z};})()`);
    await hoverAt(pV.x, pV.y);
    const hov = await evaluate(`({hover: window.__app.renderer.hover?.unitId ?? -1, cursor: document.getElementById('gl').style.cursor})`);
    check('悬停村民：拾取高亮与手型光标', hov.hover === base.v && hov.cursor === 'pointer', JSON.stringify(hov));
    await clickAt(pV.x, pV.y);
    await sleep(220);
    const selV = await evaluate(`({sel: window.__app.hud.selection.slice(), slots: document.querySelectorAll('#cmdGrid .slot').length})`);
    check('点击选中村民（指令网格切到 15 格建造页）', selV.sel.length === 1 && selV.sel[0] === base.v && selV.slots === 15, JSON.stringify(selV));
    const tg = await evaluate(`(()=>{const r=window.__app.renderer, e=window.__app.engine; const t=e.resources[${base.t}]; const p=r.project(t.x+0.5, r.tileH(t.x+0.5, t.z+0.5)+0.3, t.z+0.5); const pk=r.pick(p.x,p.y); return {x:p.x,y:p.y,tx:t.x,tz:t.z,pk: pk?{res:pk.resId,unit:pk.unitId,b:pk.buildingId,gx:+pk.x.toFixed(1),gz:+pk.z.toFixed(1)}:null};})()`);
    report.metrics.gather = { tg, base };
    await clickAt(Math.min(1430, Math.max(10, tg.x)), Math.min(880, Math.max(10, tg.y)), 'right');
    await sleep(400);
    const g0 = await evaluate(`(()=>{const v=window.__app.engine.units.get(${base.v}); return {state:v.state, target:v.targetRes, path:v.path.length};})()`);
    const g1 = JSON.parse(await evaluate(`new Promise((res)=>{const t0=performance.now(); const tick=()=>{const e=window.__app.engine; const v=e.units.get(${base.v}); const pl=e.players[0]; if(v.carry>0.4 || pl.res.W>${base.W}+0.4 || performance.now()-t0>20000) res(JSON.stringify({state:v.state, carry:+v.carry.toFixed(2), ctype:v.carryType, W:+pl.res.W.toFixed(1), path:v.path.length, wait:Math.round((performance.now()-t0)/100)/10, alive:v.dead?0:1})); else setTimeout(tick, 250);}; tick();})`));
    report.metrics.gather = { tg, base, g0, g1 };
    check('右键点树：村民前往采集并产出木材', g0.state === 'gather' && g0.target === base.t && (g1.W > base.W + 0.4 || g1.carry > 0.4), JSON.stringify({ tg: tg.pk, g0, g1, W0: base.W, t: base.t, v: base.v }));
    await capture('verify_03_gather.png');

    console.error('[verify] camera pan / wheel / minimap');
    const cam0 = await evaluate(`({tx:window.__app.renderer.target.x, tz:window.__app.renderer.target.z, zoom:window.__app.renderer.zoom})`);
    await mouse('mouseMoved', 760, 430, { buttons: 0 }); await sleep(60);
    await mouse('mousePressed', 760, 430, { button: 'right', buttons: 2 }); await sleep(50);
    for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', 760 - i * 12, 430 - i * 5, { button: 'right', buttons: 2 }); await sleep(22); }
    await mouse('mouseReleased', 640, 380, { button: 'right', buttons: 0 }); await sleep(200);
    const cam1 = await evaluate(`({tx:window.__app.renderer.target.x, tz:window.__app.renderer.target.z, zoom:window.__app.renderer.zoom})`);
    check('右键拖动平移镜头且不改动选择', (Math.abs(cam1.tx - cam0.tx) + Math.abs(cam1.tz - cam0.tz)) > 1.2 && (await evaluate(`window.__app.hud.selection.length`)) === 1, JSON.stringify({ cam0, cam1 }));
    for (let i = 0; i < 3; i++) { await mouse('mouseWheel', 700, 450, { deltaX: 0, deltaY: -220 }); await sleep(60); }
    await sleep(200);
    const cam2 = await evaluate(`window.__app.renderer.zoom`);
    check('滚轮缩放镜头', cam2 > cam1.zoom + 0.15, `zoom ${cam1.zoom.toFixed(2)} -> ${cam2.toFixed(2)}`);
    const mm = await rectOf('#minimap');
    const mmTxt0 = await evaluate(`document.querySelector('[data-act="mmMode"]').textContent`);
    await clickAt(mm.l + mm.w * 0.7, mm.t + mm.h * 0.3);
    await sleep(300);
    const cam3 = await evaluate(`({tx:window.__app.renderer.target.x, tz:window.__app.renderer.target.z, mode:document.querySelector('[data-act="mmMode"]').textContent})`);
    await clickSel('[data-act="mmMode"]'); await sleep(250);
    const mmTxt1 = await evaluate(`document.querySelector('[data-act="mmMode"]').textContent`);
    check('菱形/方形小地图点击跳转 + 视图切换', (Math.abs(cam3.tx - cam1.tx) + Math.abs(cam3.tz - cam1.tz)) > 3 && mmTxt0 !== mmTxt1, JSON.stringify({ cam1, cam3, mmTxt0, mmTxt1 }));

    console.error('[verify] modal / pause / speed / save-load / cheat');
    await pressF(1); await sleep(300);
    const m1 = await evaluate(`({open:!document.getElementById('modal').classList.contains('hidden'), txt:document.getElementById('modal').textContent.slice(0,60)})`);
    await key('Escape', 'Escape', 27); await sleep(200);
    const m1c = await evaluate(`document.getElementById('modal').classList.contains('hidden')`);
    await pressF(2); await sleep(300);
    const m2 = await evaluate(`({open:!document.getElementById('modal').classList.contains('hidden'), txt:document.getElementById('modal').textContent.slice(0,60)})`);
    await key('Escape', 'Escape', 27); await sleep(200);
    await pressF(6); await sleep(300);
    const m3 = await evaluate(`({open:!document.getElementById('modal').classList.contains('hidden'), txt:document.getElementById('modal').textContent.slice(0,60)})`);
    await key('Escape', 'Escape', 27); await sleep(200);
    check('F1 科技树 / F2 外交 / F6 分数板弹窗可开关', m1.open && /科技树/.test(m1.txt) && m1c && m2.open && /外交/.test(m2.txt) && m3.open && /分数/.test(m3.txt), JSON.stringify({ m1: m1.txt.slice(0, 20), m2: m2.txt.slice(0, 20), m3: m3.txt.slice(0, 20) }));
    await pressF(3); await sleep(300);
    const p1 = await evaluate(`({paused:window.__app.engine.paused, t:window.__app.engine.time, open:!document.getElementById('modal').classList.contains('hidden'), btn:document.querySelector('[data-act="pause"]').textContent})`);
    await sleep(900);
    const p2 = await evaluate(`window.__app.engine.time`);
    await clickSel('[data-act="resumeGame"]'); await sleep(500);
    const p3 = await evaluate(`({paused:window.__app.engine.paused, hid:document.getElementById('modal').classList.contains('hidden')})`);
    check('F3 暂停冻结时间 / 点击继续恢复', p1.paused && !p1.open === false && p2 === p1.t && !p3.paused && p3.hid, JSON.stringify({ p1, p2, p3 }));
    await pressF(4); await sleep(250);
    const sp1 = await evaluate(`({s:window.__app.engine.speed, t:document.querySelector('[data-act="speed"]').textContent})`);
    await pressF(4); await sleep(200);
    const sp2 = await evaluate(`({s:window.__app.engine.speed, t:document.querySelector('[data-act="speed"]').textContent})`);
    await key('F4', 'F4', 115); await key('F4', 'F4', 115); await key('F4', 'F4', 115); await sleep(200);
    const sp3 = await evaluate(`window.__app.engine.speed`);
    check('F4 倍速循环', sp1.s === 1.5 && sp2.s === 2 && sp2.t === '2×' && sp3 === 1, JSON.stringify({ sp1, sp2, sp3 }));
    const before = await evaluate(`({units: window.__app.engine.units.size, alive: [...window.__app.engine.units.values()].filter(u=>!u.dead).length})`);
    await pressF(5); await sleep(400);
    const saved = await evaluate(`({keys:Object.keys(localStorage).filter(k=>k.includes('save')).length, toast:document.getElementById('toasts').textContent.slice(-30)})`);
    const killed = await evaluate(`(()=>{const e=window.__app.engine; const v=[...e.units.values()].find(u=>u.owner===0&&u.type==='villager'&&!u.dead); e.cmdDelete(0, v.id); return v.id;})()`);
    await sleep(2600);
    const mid = await evaluate(`({alive:[...window.__app.engine.units.values()].filter(u=>!u.dead).length, has: !!window.__app.engine.units.get(${killed}) && !window.__app.engine.units.get(${killed}).dead})`);
    await pressF(9); await sleep(900);
    const loaded = await evaluate(`(()=>{const e=window.__app.engine; const u=e.units.get(${killed}); return {alive:[...e.units.values()].filter(x=>!x.dead).length, has: !!u && !u.dead, time:+e.time.toFixed(1)};})()`);
    check('F5 快存 / F9 快读恢复状态', saved.keys >= 1 && mid.has === false && loaded.has === true && loaded.alive === before.alive, JSON.stringify({ saved, before: before.alive, mid, loaded }));

    await clickSel('[data-act="menu"]'); await sleep(350);
    const pm = await evaluate(`({open:!document.getElementById('modal').classList.contains('hidden'), hasInput: !!document.getElementById('cheatInput')})`);
    await evaluate(`(()=>{const i=document.getElementById('cheatInput'); i.value="cheese steak jimmy's"; return i.value;})()`);
    await clickSel('[data-act="applyCheat"]'); await sleep(350);
    const ch = await evaluate(`(()=>{const e=window.__app.engine; return {cheatUsed:e.cheatUsed, F:Math.round(e.players[0].res.F), badge:document.getElementById('flagBadge').textContent, hidden:document.getElementById('flagBadge').classList.contains('hidden')};})()`);
    check('暂停菜单作弊码生效并亮起“成就永久禁用”红标', pm.open && pm.hasInput && ch.cheatUsed === true && ch.F >= 10000 && /永久禁用/.test(ch.badge) && ch.hidden === false, JSON.stringify(ch));
    await capture('verify_04_pause_cheat.png');
    await clickSel('[data-act="resumeGame"]'); await sleep(300);

    console.error('[verify] day/night');
    await evaluate('window.__app.engine.setNight(true)'); await sleep(300);
    const n0 = await evaluate(`({nf:window.__app.engine.nightFactor, night:window.__app.engine.night})`);
    await sleep(2900);
    const n1 = await evaluate(`(()=>{const e=window.__app.engine, r=window.__app.renderer; return {nf:+e.nightFactor.toFixed(2), exp:+r.renderer.toneMappingExposure.toFixed(2), bg:'#'+r.scene.background.getHexString(), badge:document.getElementById('agebar').textContent.includes('夜晚')};})()`);
    await capture('verify_05_night.png');
    await evaluate('window.__app.engine.setNight(false)'); await sleep(3200);
    const n2 = await evaluate(`(()=>{const e=window.__app.engine, r=window.__app.renderer; return {nf:+e.nightFactor.toFixed(2), exp:+r.renderer.toneMappingExposure.toFixed(2), bg:'#'+r.scene.background.getHexString()};})()`);
    report.metrics.night = { n0, n1, n2 };
    check('昼夜平滑过渡：环境光 / 天空 / 曝光随时间渐变', n0.night === true && n0.nf > 0 && n0.nf < 0.5 && n1.nf === 1 && n1.exp <= 1.005 && n1.bg === '#0b1424' && n1.badge && n2.nf === 0 && n2.exp === 1.06 && n2.bg === '#7fb0d6', JSON.stringify({ n0, n1, n2 }));
    const fps = await evaluate('window.__app.measureFps()');
    const info = await evaluate(`(()=>{const r=window.__app.renderer.renderer.info.render; return {calls:r.calls, tris:r.triangles};})()`);
    report.metrics.fps = fps; report.metrics.render = info;
    check('帧率与渲染预算', fps >= 24 && info.calls > 5 && info.calls < 200 && info.tris > 5000 && info.tris < 800000, `fps=${fps.toFixed(1)} ${JSON.stringify(info)}`);
    await clickSel('[data-act="menu"]'); await sleep(300);
    await clickSel('[data-act="toMenu"]'); await sleep(700);
    const back = await evaluate(`({menu:!document.getElementById('menu').classList.contains('hidden'), hud:document.getElementById('hud').classList.contains('hidden'), eng: window.__app.engine===null})`);
    check('返回主菜单并恢复预览场景', back.menu && back.hud && back.eng, JSON.stringify(back));
  });

  await withSession('campaign', async ({ evaluate, clickSel, capture, ready, loadedInMs }) => {
    console.error('[verify] campaign');
    await clickSel('.mtab[data-v="campaign"]'); await sleep(250);
    const cards = await evaluate(`({n:document.querySelectorAll('.campCard').length, txt:document.querySelector('.campWrap')?.textContent.replace(/\\s+/g,' ').slice(0,80)})`);
    check('历史战役页：4 个战役卡片', cards.n === 4 && /萨拉丁/.test(cards.txt || ''), JSON.stringify(cards));
    await clickSel('[data-act="startCamp"][data-id="saladin"]'); await sleep(1200);
    const camp = await evaluate(`(()=>{const e=window.__app.engine; return {has:!!e, mode:e?.opts.mode, id:e?.opts.campaignId, act:e?.opts.act, state:e?.state, obj:document.getElementById('objectives').textContent.replace(/\\s+/g,' ').slice(0,70), banner:document.getElementById('bigBanner').textContent.slice(0,24)};})()`);
    check('进入萨拉丁战役第一幕', camp.has && camp.mode === 'campaign' && camp.id === 'saladin' && camp.state === 'playing' && camp.obj.length > 6, JSON.stringify(camp));
    await capture('verify_06_campaign.png');
    const dio = await evaluate(`(async()=>{ window.__app.startCampaign('diaoyu', 1, false); await new Promise(r=>setTimeout(r,700)); const e=window.__app.engine; return {id:e?.opts.campaignId, act:e?.opts.act, state:e?.state, units:e?.units.size, blds:e?.buildings.size, txt:document.getElementById('bigBanner').textContent.slice(0,30)}; })()`);
    check('钓鱼城战役第一幕可加载', dio.id === 'diaoyu' && dio.state === 'playing' && dio.units > 0, JSON.stringify(dio));
  });

  await withSession('urlflags', async ({ evaluate, clickSel, capture, send, ready, loadedInMs }) => {
    console.error('[verify] url flags');
    const f0 = await evaluate(`({flags: JSON.parse(JSON.stringify(window.__app.flags)), dis: localStorage.getItem('aoe2_remake_v1_disabled'), achTxt: document.querySelector('.menuFooter')?.textContent.slice(-30)})`);
    check('URL 调试参数：永久禁用成就并写入 localStorage', f0.flags.debug === true && f0.flags.disabled === true && String(f0.dis).includes('1') && /永久禁用/.test(f0.achTxt || ''), JSON.stringify(f0));
    await clickSel('[data-act="startSkirmish"]'); await sleep(900);
    const badge = await evaluate(`({badge: document.getElementById('flagBadge').textContent, hidden: document.getElementById('flagBadge').classList.contains('hidden'), skip: window.__app.engine.skipAchievements})`);
    check('调试参数对局内亮红标且 skipAchievements=true', badge.hidden === false && /永久禁用/.test(badge.badge) && badge.skip === true, JSON.stringify(badge));
    await capture('verify_07_debug_badge.png');
    await evaluate(`window.__app.quickSave(0)`); await sleep(200);
    await clickSel('[data-act="menu"]'); await sleep(250); await clickSel('[data-act="toMenu"]'); await sleep(500);
    await send('Page.navigate', { url });
    let ready2 = false;
    for (let i = 0; i < 200 && !ready2; i++) { try { ready2 = await evaluate('Boolean(window.__app && window.__runSelfCheck)'); } catch (_) { /* nav */ } if (!ready2) await sleep(100); }
    await sleep(700);
    const f1 = await evaluate(`({dis:localStorage.getItem('aoe2_remake_v1_disabled'), flag: window.__app.flags.disabled, warn: /永久禁用/.test(document.querySelector('.menuFooter')?.textContent || ''), save: Object.keys(localStorage).filter(k=>k.includes('save')).length})`);
    check('永久禁用：去掉 URL 参数后再次打开仍生效', String(f1.dis).includes('1') && f1.flag === true && f1.warn === true, JSON.stringify(f1));
  }, { query: '?debug=1&cheat=1' });

  await withSession('mobile', async ({ evaluate, touch, ready, loadedInMs }) => {
    console.error('[verify] mobile');
    const mob = await evaluate(`(()=>{const c=document.getElementById('gl').getBoundingClientRect(); return {cw:c.width, ch:c.height, sw:document.documentElement.scrollWidth, sh:document.documentElement.scrollHeight, menuW:document.querySelector('.menuInner')?.getBoundingClientRect().width, cards:document.querySelectorAll('.civCard').length, start: !!document.querySelector('[data-act="startSkirmish"]')};})()`);
    report.metrics.mobile = mob;
    check('移动端 390×844：画布自适应、无横向溢出、主菜单可用', mob.cw === 390 && mob.ch === 844 && mob.sw <= 392 && mob.cards === 13 && mob.start, JSON.stringify(mob));
    await evaluate(`document.querySelector('[data-act="startSkirmish"]').click()`); await sleep(900);
    const s0 = await evaluate(`(()=>{const r=window.__app.renderer; return {tx:r.target.x, tz:r.target.z, has:!!window.__app.engine, cw:document.getElementById('gl').clientWidth};})()`);
    await touch('touchStart', [[190, 380, 1]]);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', [[190 + i * 8, 380 - i * 6, 1]]); await sleep(26); }
    await touch('touchEnd', []);
    await sleep(350);
    const s1 = await evaluate(`(()=>{const r=window.__app.renderer; return {tx:r.target.x, tz:r.target.z, zoom:r.zoom};})()`);
    check('触屏拖动平移镜头', Math.abs(s1.tx - s0.tx) + Math.abs(s1.tz - s0.tz) > 0.6, JSON.stringify({ s0, s1 }));
    await touch('touchStart', [[150, 380, 1], [240, 380, 2]]);
    await sleep(50);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', [[150 - i * 9, 380, 1], [240 + i * 9, 380, 2]]); await sleep(28); }
    await touch('touchEnd', []);
    await sleep(350);
    const s2 = await evaluate(`window.__app.renderer.zoom`);
    check('双指捏合缩放', s2 > s1.zoom * 1.15, `zoom=${s1.zoom.toFixed(2)} -> ${s2.toFixed(2)}`);
  }, { mobile: true });

  check('控制台无报错', report.errors.length === 0, report.errors.slice(0, 3).join(' | '));
  check('控制台无警告', report.warnings.length === 0, report.warnings.slice(0, 3).join(' | '));
  check('无外部网络请求（单文件离线）', externalRequests.length === 0, externalRequests.slice(0, 3).join(' | '));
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
console.log(JSON.stringify({ summary: report.summary, failed: Object.entries(checks).filter(([, v]) => !v.pass).map(([k, v]) => `${k}: ${v.detail}`), metrics: { ...report.metrics, base: undefined, selfcheck: report.metrics.selfcheck && { ...report.metrics.selfcheck, failed: undefined } }, errors: report.errors.slice(0, 5), warnings: report.warnings.slice(0, 5) }, null, 2));
process.exit(report.ok ? 0 : 1);