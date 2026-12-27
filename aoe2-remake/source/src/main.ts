/* =========================================================================
 *  main.ts —— 启动、对局生命周期、主循环、事件分发、成就、自检挂载
 * ========================================================================= */
import { Engine, GameOptions } from './core/engine';
import { installAI } from './core/ai';
import { setupCampaign } from './core/campaigns';
import { IsoRenderer } from './render/renderer';
import { GameAudio } from './audio/audio';
import { Hud } from './ui/hud';
import { runSelfCheck } from './selfcheck';
import { ACHIEVEMENTS, CAMPAIGNS, STORAGE_PREFIX, UNITS } from './data/gameData';

const KEY_ACH = STORAGE_PREFIX + 'achievements';
const KEY_DIS = STORAGE_PREFIX + 'disabled';
const KEY_CAMP = STORAGE_PREFIX + 'campaigns';

function loadSet(key: string): Set<string> { try { const s = localStorage.getItem(key); return new Set<string>(s ? JSON.parse(s) : []); } catch (e) { return new Set<string>(); } }
function saveSet(key: string, s: Set<string>) { try { localStorage.setItem(key, JSON.stringify([...s])); } catch (e) { /* ignore */ } }

const errors: string[] = [];
const origErr = console.error.bind(console);
console.error = (...a: any[]) => { try { errors.push(a.map(String).join(' ').slice(0, 300)); } catch (e) { /* ignore */ } origErr(...a); };
window.addEventListener('error', (e) => { errors.push(String(e.message || e.error || 'error').slice(0, 300)); });
window.addEventListener('unhandledrejection', (e) => { errors.push('unhandledrejection: ' + String((e as any).reason).slice(0, 260)); });

/* ---------------- URL 参数：debug / cheat / skip / scenario → 永久禁用成就 ---------------- */
const usp = new URLSearchParams(location.search);
const urlFlags = {
  debug: usp.has('debug') || usp.has('dev'),
  cheat: usp.has('cheat'),
  skip: usp.has('skip') || usp.has('skipAchievements'),
  scenario: usp.get('scenario') || undefined,
};
let flagDisabled = loadSet(KEY_DIS).has('1');
if (urlFlags.debug || urlFlags.cheat || urlFlags.skip || urlFlags.scenario) {
  if (!flagDisabled) { flagDisabled = true; const s = loadSet(KEY_DIS); s.add('1'); saveSet(KEY_DIS, s); }
  try { console.info('[AOE2] 调试/作弊/跳关参数已生效：本机成就永久禁用'); } catch (e) { /* ignore */ }
}
const flags = { debug: urlFlags.debug, cheat: urlFlags.cheat, skip: urlFlags.skip, disabled: flagDisabled, scenario: urlFlags.scenario };
const unlocked: Set<string> = loadSet(KEY_ACH);
const campaignWins: Set<string> = loadSet(KEY_CAMP);

/* ---------------- 核心对象 ---------------- */
const canvas = document.getElementById('gl') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui') as HTMLElement;
const renderer = new IsoRenderer(canvas, overlay);
const audio = new GameAudio();

let engine: Engine | null = null;
let lastStart: { kind: 'skirmish'; opts: GameOptions } | { kind: 'campaign'; id: string; act: number; seq: boolean } | null = null;
let gameOverShown = false;
let combatHeat = 0;
let fpsSmooth = 60; let fpsFrames = 0; let fpsTime = 0; let fpsValue = 0;
let lastNight = -1;

function buildCampaignOpts(id: string, act: number, seq: boolean): GameOptions {
  const c = CAMPAIGNS[id];
  const o: any = {
    mode: 'campaign', mapId: 'arabia', size: c.mapSize, seed: 1000 + id.length * 31 + act * 7 + id.charCodeAt(0), playerCount: 4, teamMode: false,
    civ: c.civ, diff: 'normal', resources: 'standard', campaignId: id, act, seqTasks: seq,
  };
  return o as GameOptions;
}

function launch(opts: GameOptions): Engine {
  gameOverShown = false; combatHeat = 0; lastNight = -1;
  const eng = new Engine(opts);
  eng.init();
  if (opts.mode === 'campaign' && opts.campaignId) setupCampaign(eng, opts.campaignId, opts.act || 1);
  engine = eng;
  renderer.setEngine(eng);
  renderer.setNightColors(eng.nightFactor);
  hud.attachEngine(eng, opts);
  lastNight = eng.nightFactor;
  drainEvents(eng);
  return eng;
}

function startSkirmish(o: GameOptions): void {
  const opt: any = { ...o, cheated: flags.cheat, debug: flags.debug, skipAchievements: flags.disabled || flags.cheat || flags.skip || flags.debug };
  if (flags.scenario) opt.scenario = flags.scenario;
  lastStart = { kind: 'skirmish', opts: opt };
  launch(opt);
  audio.initOnGesture();
  hud.hideMenu();
}
function startCampaign(id: string, act: number, seq = false): void {
  const opt: any = buildCampaignOpts(id, act, seq);
  opt.cheated = flags.cheat; opt.debug = flags.debug; opt.skipAchievements = flags.disabled || flags.cheat || flags.skip || flags.debug;
  lastStart = { kind: 'campaign', id, act, seq };
  launch(opt);
  audio.initOnGesture();
  hud.hideMenu();
}
function restart(): void {
  if (!lastStart) return;
  if (lastStart.kind === 'skirmish') launch(lastStart.opts); else startCampaign(lastStart.id, lastStart.act, lastStart.seq);
}
function nextAct(): void {
  if (lastStart && lastStart.kind === 'campaign' && lastStart.id === 'diaoyu' && lastStart.act < 4) startCampaign('diaoyu', lastStart.act + 1, true);
  else restart();
}
function backToMenu(): void {
  engine = null; lastStart = null; gameOverShown = false;
  renderer.detachEngine();
  hud.showMenu();
  audio.setIntensity(0);
  bootPreview();
}
function quickSave(slot: number): boolean {
  if (!engine || engine.opts.mode === 'campaign' || engine.state !== 'playing') return false;
  return engine.quickSave(slot);
}
function quickLoad(slot: number): boolean {
  if (!engine || engine.opts.mode === 'campaign') return false;
  const o = Engine.readSave(slot); if (!o || !o.opts) return false;
  if (o.opts.mode === 'campaign') return false;
  const eng = new Engine(o.opts);
  if (!eng.loadState(o)) return false;
  eng.paused = false;
  gameOverShown = false; engine = eng;
  renderer.setEngine(eng); renderer.setNightColors(eng.nightFactor);
  hud.attachEngine(eng, eng.opts);
  return true;
}
function resumeSave(slot: number): boolean {
  if (!Engine.hasSave(slot)) return false;
  const o = Engine.readSave(slot); if (!o || !o.opts) return false;
  const eng = new Engine(o.opts);
  if (!eng.loadState(o)) return false;
  lastStart = { kind: 'skirmish', opts: o.opts };
  engine = eng; gameOverShown = false;
  renderer.setEngine(eng); renderer.setNightColors(eng.nightFactor);
  hud.attachEngine(eng, eng.opts);
  audio.initOnGesture();
  hud.hideMenu();
  return true;
}
function unlock(id: string): void {
  if (!engine || engine.skipAchievements || flags.disabled || engine.cheatUsed) return;
  if (unlocked.has(id)) return;
  unlocked.add(id); saveSet(KEY_ACH, unlocked);
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  hud.toast(`🏅 解锁成就：${a?.name || id}`, 'ach');
  audio.play('bell');
  setTimeout(() => { try { audio.play('victory'); } catch (e) { /* ignore */ } }, 420);
}
function hasAchievement(id: string): boolean { return unlocked.has(id); }

/* ---------------- 成就判定 ---------------- */
function checkAchievements(eng: Engine, end?: { win: boolean; reason: string; title?: string }) {
  if (eng.cheatUsed || eng.skipAchievements || flags.disabled) return;
  const pl = eng.players[0]; if (!pl) return;
  const camp = (eng as any).camp;
  if (!end) {
    let ownU = 0; for (const u of eng.units.values()) if (!u.dead && u.owner === 0) ownU++;
    let ownB = 0; for (const b of eng.buildings.values()) if (!b.dead && b.owner === 0) ownB++;
    if (eng.opts.mode !== 'regicide' && pl.age >= 2 && ownU >= 24 && ownB >= 12) unlock('first_empire');
    if ((pl.stats.highGroundKills || 0) >= 3) unlock('high_ground');
    if ((pl.stats.convertedKills || 0) >= 1) unlock('wololo');
    if ((pl.stats.transportLandings || 0) >= 1) unlock('sea_lord');
    return;
  }
  if (!end.win) return;
  const campId = eng.opts.mode === 'campaign' ? (eng.opts.campaignId || '') : '';
  if (end.reason === 'wonder') unlock('wonder_win');
  if (end.reason === 'relic') unlock('relic_guardian');
  if (eng.opts.mode === 'regicide') unlock('regicide');
  if (campId) {
    if (campId === 'saladin' && camp && !camp.wonderBuilt) unlock('akra_lion');
    if (campId === 'jadwiga' && camp && (camp.castlesLost || 0) === 0) unlock('vilnius_shield');
    if (campId === 'leloi' && camp && (camp.evacuated || 0) >= 40 && camp.heroEvac) unlock('lam_son_breakout');
    if (campId === 'diaoyu' && (eng.opts.act || 1) === 4 && camp && camp.questOk) unlock('broken_whip');
    campaignWins.add(campId); saveSet(KEY_CAMP, campaignWins);
    if (['saladin', 'jadwiga', 'leloi', 'diaoyu'].every((c) => campaignWins.has(c))) unlock('warlords');
  }
}

/* ---------------- 事件分发 ---------------- */
function drainEvents(eng: Engine) {
  if (!eng.events.length) return;
  const evs = eng.events.splice(0, eng.events.length);
  hud.handleEvents(evs);
  for (const ev of evs) {
    const d = ev.data || {};
    switch (ev.type) {
      case 'melee': case 'attack': case 'dmg': case 'hit': case 'explode': case 'splash': case 'trebImpact': case 'cannonHit': combatHeat = Math.min(1, combatHeat + 0.08); break;
      case 'death': case 'buildingDestroyed': combatHeat = Math.min(1, combatHeat + 0.12); break;
      case 'ageUp': case 'age': audio.play('ageUp'); break;
      case 'wonder': audio.play('horn'); break;
      case 'cheatUsed': hud.toast('作弊码生效：本局成就永久失效', 'warn'); break;
      case 'gameOver': {
        const win = !!d.win;
        audio.play(win ? 'victory' : 'defeat');
        if (eng.opts.mode === 'campaign' && win) audio.play('horn');
        checkAchievements(eng, { win, reason: d.reason || '', title: d.title });
        if (!gameOverShown) { gameOverShown = true; setTimeout(() => { if (engine === eng) hud.showGameOver(d); }, 650); }
        break;
      }
      default: break;
    }
  }
}

/* ---------------- HUD 宿主 ---------------- */
const hud = new Hud(uiRoot, {
  renderer, audio,
  startSkirmish, startCampaign, resumeSave, restart, nextAct, backToMenu,
  getEngine: () => engine,
  quickSave, quickLoad,
  hasSave: (slot) => Engine.hasSave(slot),
  unlock, hasAchievement, flags,
});

/* ---------------- 菜单背景演示场景（不消耗成就、不可操作） ---------------- */
function bootPreview() {
  try {
    const o: any = { mode: 'skirmish', mapId: 'arabia', size: 128, seed: 20261227, playerCount: 4, teamMode: false, civ: 'britons', diff: 'normal', resources: 'high', skipAchievements: true };
    const eng = new Engine(o); eng.init(); installAI(eng); eng.paused = true;
    renderer.setEngine(eng);
  } catch (e) { errors.push('preview: ' + String(e)); }
}
bootPreview();

/* ---------------- 帧率测量 ---------------- */
let fpsSampling = false; let fpsSampleFrames = 0; let fpsSampleStart = 0; let fpsSampleResolve: ((v: number) => void) | null = null;
function measureFps(): Promise<number> {
  return new Promise((resolve) => {
    fpsSampling = true; fpsSampleFrames = 0; fpsSampleStart = performance.now(); fpsSampleResolve = resolve;
    setTimeout(() => { if (fpsSampling) { const v = fpsSampleFrames / Math.max(0.001, (performance.now() - fpsSampleStart) / 1000); fpsSampling = false; fpsSampleResolve = null; resolve(v); } }, 1300);
  });
}

/* ---------------- 主循环 ---------------- */
const fpsEl = document.getElementById('fps') as HTMLElement;
let lastT = performance.now(); let fpsUiT = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0.0001, (now - lastT) / 1000)); lastT = now;
  fpsFrames++; fpsTime += dt; fpsUiT += dt;
  if (fpsTime >= 0.5) { fpsValue = fpsFrames / fpsTime; fpsSmooth = fpsValue; fpsFrames = 0; fpsTime = 0; }
  if (fpsSampling) { fpsSampleFrames++; if (now - fpsSampleStart > 1250 && fpsSampleResolve) { fpsSampling = false; const fn = fpsSampleResolve; fpsSampleResolve = null; fn(fpsSampleFrames / ((now - fpsSampleStart) / 1000)); } }
  const eng = engine;
  if (eng) {
    eng.advance(dt);
    drainEvents(eng);
    combatHeat = Math.max(0, combatHeat - dt * 0.35);
    audio.setIntensity(combatHeat);
    if (eng.nightFactor !== lastNight) { lastNight = eng.nightFactor; }
    audio.setNight(eng.nightFactor);
  }
  renderer.render(dt, now / 1000);
  audio.update(dt);
  hud.update(dt);
  if (fpsUiT >= 0.5) {
    fpsUiT = 0;
    if (fpsEl) fpsEl.textContent = `${fpsValue.toFixed(0)} FPS · ${renderer.renderer.info.render.calls} DC · ${(renderer.renderer.info.render.triangles / 1000).toFixed(1)}k △`;
  }
  (window as any).__fps = fpsValue;
}
requestAnimationFrame(frame);

/* ---------------- 自检 & 调试挂载 ---------------- */
function ensureGame(): Engine {
  if (engine && engine.state === 'playing' && engine.opts.mode !== 'campaign' && engine.players.length === 2 && engine.opts.size === 96) return engine;
  startSkirmish({ mode: 'skirmish', mapId: 'arabia', size: 96, seed: 20261227, playerCount: 2, teamMode: false, civ: 'britons', diff: 'normal', resources: 'standard' });
  return engine!;
}
(window as any).__runSelfCheck = async () => {
  const res = await runSelfCheck({ renderer, hud, ensureGame, getEngine: () => engine, getErrors: () => errors.slice(), measureFps, unlocked });
  return res;
};
(window as any).__app = {
  get engine() { return engine; }, renderer, hud, audio, flags, unlocked, errors,
  startSkirmish, startCampaign, restart, nextAct, backToMenu, quickSave, quickLoad, resumeSave, measureFps,
  getFps: () => fpsValue,
};

/* URL 直达：?play=skirmish&civ=... / ?play=campaign&id=saladin&act=1 / ?scenario=demo */
(function urlBoot() {
  const play = usp.get('play');
  if (play === 'campaign') {
    const id = usp.get('id') || 'saladin'; const act = parseInt(usp.get('act') || '1', 10);
    startCampaign(id, act, false);
  } else if (play === 'skirmish') {
    const o: GameOptions = {
      mode: (usp.get('mode') as any) || 'skirmish', mapId: usp.get('map') || 'arabia', size: parseInt(usp.get('size') || '128', 10),
      seed: parseInt(usp.get('seed') || '20261227', 10), playerCount: parseInt(usp.get('players') || '4', 10), teamMode: usp.get('teams') === '1',
      civ: usp.get('civ') || 'britons', diff: (usp.get('diff') as any) || 'normal', resources: (usp.get('res') as any) || 'standard',
    };
    startSkirmish(o);
  }
})();