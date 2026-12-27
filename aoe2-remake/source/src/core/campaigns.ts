/* =========================================================================
 *  四大战役：萨拉丁 · 狮子与恶魔 / 雅德维加 · 围攻维尔纽斯 / 黎利 · 至灵山魂 / 钓鱼城 · 上帝折鞭
 * ========================================================================= */
import { Engine, PlayerState, Unit, Building } from './engine';
import { BUILDINGS, UNITS, CIVS, CAMPAIGNS, STORAGE_PREFIX } from '../data/gameData';
import { installAI, resetAIBrains } from './ai';

type Camp = any;

function B(eng: Engine, owner: number, type: string, tx: number, tz: number, opts: any = {}): Building | null {
  return eng.spawnBuilding(owner, type, tx, tz, { done: true, ...opts });
}
function U(eng: Engine, owner: number, type: string, x: number, z: number, opts: any = {}): Unit | null { return eng.spawnUnit(owner, type, x, z, opts); }
function freeTile(eng: Engine, cx: number, cz: number, rMin: number, rMax: number, forShip = false): [number, number] | null {
  for (let r = rMin; r <= rMax; r += 0.8) {
    const steps = Math.max(8, Math.floor(r * 6));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2 + r * 1.7;
      const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r);
      if (!eng.inb(x, z)) continue;
      const ti = eng.idx(x, z);
      if (forShip) { if (eng.map.terrain[ti] === 4) return [x, z]; continue; }
      if (eng.map.terrain[ti] >= 4 || eng.map.terrain[ti] === 6) continue;
      if (eng.map.bldAt[ti] >= 0 || (eng.map.resAt[ti] >= 0 && eng.resources[eng.map.resAt[ti]]?.alive)) continue;
      return [x, z];
    }
  }
  return null;
}
function spawnAround(eng: Engine, owner: number, type: string, cx: number, cz: number, rMin: number, rMax: number, count: number, opts: any = {}): Unit[] {
  const out: Unit[] = [];
  for (let i = 0; i < count; i++) {
    const spot = freeTile(eng, cx, cz, rMin, rMax, UNITS[type]?.cls === 'ship');
    const x = spot ? spot[0] + 0.5 : cx + (Math.random() - 0.5), z = spot ? spot[1] + 0.5 : cz + (Math.random() - 0.5);
    const u = U(eng, owner, type, x, z, opts);
    if (u) out.push(u);
  }
  return out;
}
function tryRes(eng: Engine, type: string, x: number, z: number, amount: number): boolean {
  if (!eng.inb(x, z)) return false;
  const ti = eng.idx(x, z);
  if (eng.map.resAt[ti] >= 0 || eng.map.bldAt[ti] >= 0) return false;
  const t = eng.map.terrain[ti];
  if (type !== 'fish') { if (t === 4 || t === 5 || t === 6) return false; if (eng.map.elev[ti] > 3) return false; }
  else if (t !== 4 && t !== 5) return false;
  eng.addResource(type, x, z, amount);
  return true;
}
function seedBaseResources(eng: Engine, cx: number, cz: number, seed = 1) {
  const rng = (() => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; })();
  // 森林三片
  for (let f = 0; f < 3; f++) {
    const ang = f * 2.1 + seed * 0.7, r = 8.5 + f * 0.7;
    const fx = cx + Math.cos(ang) * r, fz = cz + Math.sin(ang) * r;
    for (let k = 0, tries = 0; k < 22 && tries < 70; tries++) {
      const x = Math.round(fx + (rng() - 0.5) * 5), z = Math.round(fz + (rng() - 0.5) * 5);
      if (tryRes(eng, 'tree', x, z, 100)) k++;
    }
  }
  // 浆果
  const ba = 0.9 + seed; const bx = cx + Math.cos(ba) * 8, bz = cz + Math.sin(ba) * 8;
  for (let k = 0, tries = 0; k < 5 && tries < 30; tries++) { const x = Math.round(bx + (rng() - 0.5) * 3), z = Math.round(bz + (rng() - 0.5) * 3); if (tryRes(eng, 'berry', x, z, 125)) k++; }
  // 金 / 石
  for (let k = 0, tries = 0; k < 6 && tries < 40; tries++) { const a = rng() * 6.28, r = 9 + rng() * 2.5; if (tryRes(eng, 'gold', Math.round(cx + Math.cos(a) * r), Math.round(cz + Math.sin(a) * r), 800)) k++; }
  for (let k = 0, tries = 0; k < 4 && tries < 40; tries++) { const a = rng() * 6.28, r = 8.5 + rng() * 2.5; if (tryRes(eng, 'stone', Math.round(cx + Math.cos(a) * r), Math.round(cz + Math.sin(a) * r), 350)) k++; }
  // 羊
  spawnAround(eng, 0, 'king', cx, cz, 0, 0, 0);
  for (let k = 0, tries = 0; k < 4 && tries < 30; tries++) { const a = rng() * 6.28, r = 4 + rng() * 2; const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (tryRes(eng, 'sheep', x, z, 100)) k++; }
}
function placeDockNear(eng: Engine, owner: number, cx: number, cz: number, radius = 12): Building | null {
  const bx = Math.floor(cx), bz = Math.floor(cz);
  for (let r = 0; r <= radius; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const tx = bx + dx, tz = bz + dz;
      if (eng.canPlaceBuilding(owner, 'dock', tx, tz, 0, false).ok) return eng.spawnBuilding(owner, 'dock', tx, tz, { done: true });
    }
  }
  return null;
}
function findBankTile(eng: Engine, b: Building, r = 3): [number, number] | null {
  const cx = Math.floor(b.tx + b.w / 2), cz = Math.floor(b.tz + b.h / 2);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const x = cx + dx, z = cz + dz; if (!eng.inb(x, z)) continue;
    const ti = eng.idx(x, z); const t = eng.map.terrain[ti];
    if (t < 4 && eng.map.bldAt[ti] < 0 && eng.map.resAt[ti] < 0) return [x, z];
  }
  return null;
}
function neutralizePlayer(eng: Engine, id: number) { const pl = eng.players[id]; if (pl) { pl.alive = false; pl.isHuman = false; } }
function resetCiv(eng: Engine, id: number, civ: string, team: number, age: 1 | 2 | 3, res: any, name: string) {
  const pl = eng.players[id]; if (!pl) return;
  pl.civ = civ; pl.team = team; pl.age = age; pl.res = { W: res.W || 0, F: res.F || 0, G: res.G || 0, S: res.S || 0 }; pl.name = name; pl.alive = true; pl.techs = new Set(); pl.ageProg = 0; pl.aging = false; pl.wonderTimer = 0; pl.wonderStarted = false; pl.relics = 0; pl.relicTimer = 0;
  pl.stats = { kills: 0, losses: 0, built: 0, gathered: 0, highGroundKills: 0, convertedKills: 0, castlesDestroyed: 0, wondersBuilt: 0, relicsCollected: 0, siegeBuilt: 0, transportLandings: 0, cannonCastlesDestroyed: 0 };
  pl.uuCount = {};
}

/* =====================================================================
 *  战役 1：萨拉丁 · 狮子与恶魔
 * ===================================================================== */
function setupSaladin(eng: Engine, _act: number) {
  eng.players.length = 4;
  resetCiv(eng, 0, 'saracens', 0, 3, { W: 800, F: 800, G: 600, S: 400 }, '萨拉丁');
  resetCiv(eng, 1, 'britons', 1, 3, { W: 2600, F: 2600, G: 2000, S: 1200 }, '狮心王理查');
  resetCiv(eng, 2, 'teutons', 1, 3, { W: 2400, F: 2400, G: 1800, S: 1200 }, '条顿骑士团');
  resetCiv(eng, 3, 'franks', 1, 3, { W: 2400, F: 2400, G: 1800, S: 1000 }, '法兰克十字军');
  eng.setNight(false, true);
  // 玩家：阿克城
  B(eng, 0, 'tc', 52, 62);
  B(eng, 0, 'castle', 62, 76);
  B(eng, 0, 'barracks', 48, 67);
  B(eng, 0, 'archeryRange', 58, 60);
  B(eng, 0, 'stable', 58, 68);
  B(eng, 0, 'blacksmith', 48, 59);
  B(eng, 0, 'monastery', 44, 64);
  B(eng, 0, 'market', 54, 74);
  B(eng, 0, 'siegeWorkshop', 64, 68);
  B(eng, 0, 'university', 44, 55);
  B(eng, 0, 'house', 44, 60); B(eng, 0, 'house', 54, 58); B(eng, 0, 'house', 62, 64);
  B(eng, 0, 'watchTower', 66, 61); B(eng, 0, 'watchTower', 66, 67);
  for (let z = 60; z <= 62; z++) B(eng, 0, 'stoneWall', 68, z);
  B(eng, 0, 'stoneGate', 68, 63, { rot: 0 });
  spawnAround(eng, 0, 'villager', 54, 65, 3, 6, 12);
  spawnAround(eng, 0, 'champion', 50, 70, 1.5, 4, 6);
  spawnAround(eng, 0, 'arbalest', 60, 64, 1.5, 4, 5);
  spawnAround(eng, 0, 'mamluk', 60, 73, 1.5, 4, 5);
  spawnAround(eng, 0, 'camel', 58, 78, 2, 5, 4);
  spawnAround(eng, 0, 'monk', 47, 65, 1.5, 3, 3);
  const treb = spawnAround(eng, 0, 'trebuchet', 57, 76, 2, 4, 1);
  treb.forEach((u) => { u.packed = false; });
  seedBaseResources(eng, 39, 72, 3);
  seedBaseResources(eng, 62, 86, 7);
  // 敌方 1：不列颠（东门）
  B(eng, 1, 'tc', 92, 56); B(eng, 1, 'castle', 90, 47); B(eng, 1, 'barracks', 98, 52); B(eng, 1, 'archeryRange', 98, 60); B(eng, 1, 'stable', 97, 66); B(eng, 1, 'blacksmith', 88, 64); B(eng, 1, 'house', 88, 52); B(eng, 1, 'house', 94, 68); B(eng, 1, 'house', 100, 56); B(eng, 1, 'watchTower', 88, 58);
  spawnAround(eng, 1, 'villager', 94, 58, 3, 6, 7);
  spawnAround(eng, 1, 'longbowman', 94, 58, 2, 5, 10);
  spawnAround(eng, 1, 'champion', 94, 60, 2, 5, 5);
  spawnAround(eng, 1, 'knight', 94, 62, 2, 5, 4);
  spawnAround(eng, 1, 'skirmisher', 92, 54, 2, 5, 4);
  spawnAround(eng, 1, 'mangonel', 90, 60, 2, 4, 1);
  spawnAround(eng, 1, 'monk', 96, 56, 1.5, 3, 1);
  const richard = U(eng, 1, 'richard', 90, 58); if (richard) { richard.homeX = richard.x; richard.homeZ = richard.z; }
  seedBaseResources(eng, 100, 52, 11); seedBaseResources(eng, 92, 70, 13);
  // 敌方 2：条顿（东北）
  B(eng, 2, 'tc', 92, 20); B(eng, 2, 'castle', 87, 24); B(eng, 2, 'castle', 98, 26); B(eng, 2, 'barracks', 100, 18); B(eng, 2, 'stable', 84, 18); B(eng, 2, 'archeryRange', 102, 30); B(eng, 2, 'blacksmith', 96, 12); B(eng, 2, 'siegeWorkshop', 86, 32); B(eng, 2, 'house', 92, 30); B(eng, 2, 'house', 104, 22); B(eng, 2, 'watchTower', 90, 34);
  spawnAround(eng, 2, 'villager', 94, 22, 3, 6, 7);
  spawnAround(eng, 2, 'teutonicKnight', 94, 26, 2, 5, 8);
  spawnAround(eng, 2, 'paladin', 92, 30, 2, 5, 3);
  spawnAround(eng, 2, 'arbalest', 98, 22, 2, 5, 6);
  spawnAround(eng, 2, 'mangonel', 90, 28, 2, 4, 2);
  spawnAround(eng, 2, 'monk', 96, 20, 1.5, 3, 2);
  seedBaseResources(eng, 100, 14, 17); seedBaseResources(eng, 84, 28, 19);
  // 敌方 3：法兰克（东南）
  B(eng, 3, 'tc', 88, 96); B(eng, 3, 'castle', 84, 104); B(eng, 3, 'barracks', 96, 92); B(eng, 3, 'stable', 90, 90); B(eng, 3, 'archeryRange', 94, 102); B(eng, 3, 'blacksmith', 82, 96); B(eng, 3, 'house', 86, 92); B(eng, 3, 'house', 100, 96); B(eng, 3, 'house', 80, 100); B(eng, 3, 'watchTower', 96, 86);
  spawnAround(eng, 3, 'villager', 90, 98, 3, 6, 7);
  spawnAround(eng, 3, 'throwingAxeman', 90, 96, 2, 5, 8);
  spawnAround(eng, 3, 'paladin', 92, 100, 2, 5, 4);
  spawnAround(eng, 3, 'scout', 88, 100, 2, 5, 6);
  spawnAround(eng, 3, 'batteringRam', 92, 94, 2, 4, 2);
  spawnAround(eng, 3, 'mangonel', 86, 92, 2, 4, 1);
  spawnAround(eng, 3, 'galley', 119, 105, 0, 3, 2);
  seedBaseResources(eng, 90, 106, 23); seedBaseResources(eng, 100, 90, 29);
  eng.campaignBuildBlocked = [];
  eng.campaignTrainBlocked = [];
  (eng as any).campAiAggression = { 1: 0.85, 2: 0.95, 3: 0.95 };
  const camp: Camp = { id: 'saladin', t: 0, wonderBuilt: false, raidDone: false, hint: 0 };
  (eng as any).camp = camp;
  eng.campaignHook = (e, dt) => {
    camp.t += dt;
    const pl = e.players[0];
    if (pl.wonderStarted || pl.stats.wondersBuilt > 0) camp.wonderBuilt = true;
    if (!camp.raidDone && camp.t > 35) {
      camp.raidDone = true;
      const raiders: number[] = [];
      for (const u of e.units.values()) if (!u.dead && u.owner === 1 && (u.type === 'knight' || u.type === 'longbowman') && u.state === 'idle') { raiders.push(u.id); if (raiders.length >= 8) break; }
      if (raiders.length) e.cmdAttackMove(1, raiders, 68, 64);
      e.announce('不列颠前锋逼近东门！', 0);
    }
    // 提示节奏
    if (camp.hint === 0 && camp.t > 6) { camp.hint = 1; e.announce('目标：在城中建造世界奇观并坚守 300 秒，或全灭三路敌军核心营', 0); }
    // 胜负判定（奇观 / 圣物由引擎处理）
    if (e.state === 'playing') {
      const enemiesLeft = e.players.filter((p) => p.alive && e.enemy(p.id, 0)).length;
      if (enemiesLeft === 0) e.finish(true, 'conquest', 'victory', 0);
    }
  };
  eng.emit('campaignUpdate', { camp: 'saladin' });
  eng.updateFog(true);
}

/* =====================================================================
 *  战役 2：雅德维加 · 围攻维尔纽斯
 * ===================================================================== */
function setupJadwiga(eng: Engine, _act: number) {
  eng.players.length = 2;
  resetCiv(eng, 0, 'poles', 0, 2, { W: 800, F: 600, G: 500, S: 250 }, '雅德维加');
  resetCiv(eng, 1, 'teutons', 1, 3, { W: 3000, F: 3000, G: 2400, S: 1600 }, '条顿骑士团');
  eng.campaignBuildBlocked = ['castle', 'stoneGate', 'palisadeGate', 'batteringRam', 'mangonel', 'scorpion', 'trebuchet', 'siegeWorkshop'];
  eng.campaignTrainBlocked = ['batteringRam', 'heavyRam', 'mangonel', 'onager', 'scorpion', 'heavyScorpion', 'trebuchet', 'cannonGalleon'];
  eng.dayNightCycle = true; eng.dayNightT = 0; eng.setNight(false, true);
  // 西南波兰营地
  B(eng, 0, 'tc', 18, 102); B(eng, 0, 'barracks', 24, 98); B(eng, 0, 'archeryRange', 26, 104); B(eng, 0, 'stable', 16, 95); B(eng, 0, 'blacksmith', 27, 96); B(eng, 0, 'mill', 20, 108); B(eng, 0, 'house', 13, 102); B(eng, 0, 'house', 28, 100); B(eng, 0, 'house', 23, 110);
  spawnAround(eng, 0, 'villager', 21, 103, 3, 5, 9);
  const heroes: Unit[] = [];
  const h1 = U(eng, 0, 'jadwiga', 23, 101, { hero: true }); if (h1) { h1.homeX = h1.x; h1.homeZ = h1.z; heroes.push(h1); }
  const h2 = U(eng, 0, 'jogaila', 24.5, 101.5, { hero: true }); if (h2) { h2.homeX = h2.x; h2.homeZ = h2.z; heroes.push(h2); }
  const h3 = U(eng, 0, 'vytautas', 25.5, 102.5, { hero: true }); if (h3) { h3.homeX = h3.x; h3.homeZ = h3.z; heroes.push(h3); }
  const h4 = spawnAround(eng, 0, 'obuch', 24, 104, 1, 3, 5);
  const h5 = spawnAround(eng, 0, 'knight', 21, 100, 1, 3, 3);
  const h6 = spawnAround(eng, 0, 'archer', 23, 106, 1, 3, 5);
  heroes.forEach((u) => { u.state = 'idle'; u.escort = true; });
  seedBaseResources(eng, 21, 103, 5);
  // 城中三堡
  const c1 = B(eng, 0, 'castle', 42, 62), c2 = B(eng, 0, 'castle', 52, 56), c3 = B(eng, 0, 'castle', 50, 78);
  B(eng, 0, 'watchTower', 58, 60); B(eng, 0, 'watchTower', 46, 74);
  B(eng, 0, 'house', 46, 66); B(eng, 0, 'house', 56, 70); B(eng, 0, 'house', 40, 70); B(eng, 0, 'barracks', 54, 68);
  spawnAround(eng, 0, 'obuch', 50, 68, 2, 5, 4);
  spawnAround(eng, 0, 'archer', 54, 66, 2, 5, 4);
  spawnAround(eng, 0, 'knight', 48, 66, 2, 5, 2);
  spawnAround(eng, 0, 'villager', 52, 66, 4, 6, 3);
  // 条顿主攻大营（北）
  B(eng, 1, 'tc', 54, 8); B(eng, 1, 'castle', 48, 14); B(eng, 1, 'castle', 60, 14); B(eng, 1, 'barracks', 58, 20); B(eng, 1, 'stable', 46, 22); B(eng, 1, 'archeryRange', 66, 8); B(eng, 1, 'blacksmith', 44, 10); B(eng, 1, 'siegeWorkshop', 68, 18); B(eng, 1, 'house', 56, 24); B(eng, 1, 'house', 64, 24); B(eng, 1, 'watchTower', 52, 28);
  spawnAround(eng, 1, 'villager', 54, 12, 3, 6, 8);
  spawnAround(eng, 1, 'teutonicKnight', 56, 16, 2, 6, 10);
  spawnAround(eng, 1, 'paladin', 54, 22, 2, 6, 5);
  spawnAround(eng, 1, 'arbalest', 58, 14, 2, 6, 7);
  spawnAround(eng, 1, 'mangonel', 52, 24, 2, 5, 2);
  spawnAround(eng, 1, 'monk', 54, 10, 2, 4, 2);
  // 条顿西北大营
  B(eng, 1, 'tc', 18, 22); B(eng, 1, 'barracks', 24, 26); B(eng, 1, 'stable', 26, 20); B(eng, 1, 'house', 14, 28); B(eng, 1, 'house', 22, 18); B(eng, 1, 'watchTower', 26, 30);
  spawnAround(eng, 1, 'villager', 20, 24, 3, 6, 5);
  spawnAround(eng, 1, 'teutonicKnight', 22, 26, 2, 5, 6);
  spawnAround(eng, 1, 'paladin', 20, 28, 2, 5, 2);
  spawnAround(eng, 1, 'arbalest', 24, 22, 2, 5, 4);
  seedBaseResources(eng, 56, 10, 31); seedBaseResources(eng, 22, 26, 37);
  // 吉塞拉（东郊被俘）
  const gisela = U(eng, 1, 'villager', 104, 88, { hero: false });
  if (gisela) { gisela.hero = false; }
  const gid = gisela ? gisela.id : 0;
  const guards = spawnAround(eng, 1, 'spearman', 104, 88, 1.5, 3, 4);
  // 地标圣物
  eng.addResource('relic', 110, 22, 1);
  const camp: Camp = { id: 'jadwiga', t: 0, giselaId: gid, guardIds: guards.map((g) => g.id), rescued: false, relicBonus: false, castles: [c1?.id, c2?.id, c3?.id].filter((x) => x), castlesLost: 0, cartsKilled: 0, cartNext: 25, activeCarts: [] as number[], cartStage: {} as Record<number, number>, hint: 0, won: false };
  (eng as any).camp = camp;
  (eng as any).campAiPaused = new Set<number>();
  (eng as any).campAiAggression = { 1: 0.8 };
  eng.campaignHook = (e, dt) => {
    camp.t += dt; const pl = e.players[0];
    // 昼夜：AI 夜晚停战
    const pset: Set<number> = (e as any).campAiPaused || new Set();
    if (e.night) pset.add(1); else pset.delete(1);
    (e as any).campAiPaused = pset;
    // 三堡损失
    let lost = 0; for (const cid of camp.castles) { const b = e.buildings.get(cid); if (!b || b.dead) lost++; }
    camp.castlesLost = lost;
    if (e.state !== 'playing') return;
    if (lost >= 3) { e.finish(false, 'castles', 'defeat', -1); return; }
    // 吉塞拉救援
    if (!camp.rescued && camp.giselaId) {
      const g = e.units.get(camp.giselaId);
      if (!g || g.dead) { camp.rescued = true; camp.giselaId = 0; }
      else {
        let near = false;
        for (const u of e.units.values()) { if (u.dead || u.owner !== 0) continue; if (Math.hypot(u.x - g.x, u.z - g.z) <= 5) { near = true; break; } }
        if (near) {
          camp.rescued = true; g.owner = 0; g.hero = false; g.state = 'idle'; g.path = [];
          pl.res.G += 500; e.announce('救出吉塞拉！获得 500 金，王后为你祝福', 0);
          e.emit('achievement', { id: 'gisela' });
          for (const gid2 of camp.guardIds) { const gu = e.units.get(gid2); if (gu && !gu.dead) { gu.owner = 1; e.cmdAttack(0, [g.id], gu.id); } }
        }
      }
    }
    // 圣物增益
    if (!camp.relicBonus && pl.relics >= 1) { camp.relicBonus = true; pl.res.W += 300; pl.res.F += 300; pl.res.G += 200; e.announce('夺回圣物：获得 300 木 / 300 肉 / 200 金', 0); }
    // 补给车（沿官道：西北营 → 东郊 → 北门）
    if (camp.cartsKilled < 5 && camp.t >= camp.cartNext) {
      camp.cartNext = camp.t + 26;
      const cart = U(e, 1, 'tradeCart', 26, 30);
      if (cart) {
        cart.state = 'idle'; camp.activeCarts.push(cart.id); camp.cartStage[cart.id] = 0;
        e.setPathTo(cart, 90, 36);
        cart.state = 'move';
        const esc = spawnAround(e, 1, 'paladin', 26, 30, 1, 2.5, 2);
        esc.forEach((g) => { g.escortCart = cart.id; g.state = 'move'; e.setPathTo(g, 90, 36); });
        e.announce('一辆条顿补给车正沿官道驶来！', 0);
      }
    }
    // 补给车行进 / 拦截判定
    for (const cid of [...camp.activeCarts]) {
      const cart = e.units.get(cid);
      if (!cart || cart.dead) {
        camp.activeCarts = camp.activeCarts.filter((x) => x !== cid); delete camp.cartStage[cid];
        camp.cartsKilled++;
        e.announce(`击毁补给车（${Math.min(5, camp.cartsKilled)}/5）`, 0);
        if (camp.cartsKilled >= 5) { e.finish(true, 'supply', 'victory', 0); return; }
        continue;
      }
      if (cart.state === 'idle') {
        const st = camp.cartStage[cid] || 0;
        if (st === 0 && Math.hypot(cart.x - 90, cart.z - 36) < 4) { camp.cartStage[cid] = 1; e.setPathTo(cart, 56, 46); cart.state = 'move'; }
        else if (st === 1 && Math.hypot(cart.x - 56, cart.z - 46) < 4) { e.killUnit(cart, -1, undefined, true); camp.activeCarts = camp.activeCarts.filter((x) => x !== cid); delete camp.cartStage[cid]; e.announce('一辆补给车突破封锁进入维尔纽斯北门', 0); }
      }
    }
    // 英雄驻守：未操作时留在附近
    if (camp.hint === 0 && camp.t > 6) { camp.hint = 1; e.announce('目标：截杀 5 辆补给车并守住三座城堡；白昼敌军猛攻，夜晚停战', 0); }
  };
  installAI(eng);
  eng.updateFog(true);
}

/* =====================================================================
 *  战役 3：黎利 · 至灵山魂
 * ===================================================================== */
function setupLeloi(eng: Engine, _act: number) {
  eng.players.length = 3;
  resetCiv(eng, 0, 'vietnamese', 0, 3, { W: 600, F: 600, G: 400, S: 0 }, '黎利');
  resetCiv(eng, 1, 'chinese', 1, 3, { W: 3600, F: 3600, G: 3000, S: 1800 }, '大明征夷军');
  resetCiv(eng, 2, 'vietnamese', 0, 2, { W: 0, F: 0, G: 0, S: 0 }, '至灵山义军');
  eng.players[2].isHuman = false;
  eng.campaignBuildBlocked = ['palisadeWall', 'palisadeGate', 'stoneWall', 'stoneGate', 'watchTower', 'castle', 'siegeWorkshop'];
  eng.campaignTrainBlocked = ['batteringRam', 'heavyRam', 'mangonel', 'onager', 'scorpion', 'heavyScorpion', 'trebuchet', 'cannonGalleon'];
  eng.setNight(false, true);
  // 山顶寨
  B(eng, 0, 'tc', 46, 55); const castle = B(eng, 0, 'castle', 52, 59); B(eng, 0, 'barracks', 44, 60); B(eng, 0, 'archeryRange', 48, 51); B(eng, 0, 'stable', 54, 54); B(eng, 0, 'monastery', 41, 56); B(eng, 0, 'blacksmith', 55, 63); B(eng, 0, 'house', 44, 53); B(eng, 0, 'house', 52, 50); B(eng, 0, 'house', 46, 64); B(eng, 0, 'house', 57, 58);
  spawnAround(eng, 0, 'villager', 49, 59, 2, 5, 11);
  const leloi = U(eng, 0, 'leloi', 49, 57, { hero: true }); if (leloi) { leloi.homeX = leloi.x; leloi.homeZ = leloi.z; }
  spawnAround(eng, 0, 'rattanArcher', 51, 56, 1.5, 4, 7);
  spawnAround(eng, 0, 'champion', 47, 61, 1.5, 4, 6);
  spawnAround(eng, 0, 'warElephant', 53, 62, 1.5, 4, 2);
  spawnAround(eng, 0, 'monk', 43, 58, 1, 3, 2);
  // 山顶与山腰资源
  for (let k = 0, tries = 0; k < 20 && tries < 80; tries++) { const a = tries * 0.9, r = 8 + (tries % 5); const x = Math.round(50 + Math.cos(a) * r), z = Math.round(58 + Math.sin(a) * r); if (tryRes(eng, 'tree', x, z, 100)) k++; }
  for (let k = 0, tries = 0; k < 5 && tries < 40; tries++) { const a = tries * 1.3; const x = Math.round(50 + Math.cos(a) * 9), z = Math.round(58 + Math.sin(a) * 9); if (tryRes(eng, 'gold', x, z, 800)) k++; }
  for (let k = 0, tries = 0; k < 4 && tries < 40; tries++) { const a = tries * 1.9; const x = Math.round(50 + Math.cos(a) * 10), z = Math.round(58 + Math.sin(a) * 10); if (tryRes(eng, 'stone', x, z, 350)) k++; }
  for (let k = 0, tries = 0; k < 5 && tries < 30; tries++) { const a = tries * 1.1; const x = Math.round(50 + Math.cos(a) * 7), z = Math.round(58 + Math.sin(a) * 7); if (tryRes(eng, 'berry', x, z, 125)) k++; }
  for (let k = 0, tries = 0; k < 4 && tries < 30; tries++) { const a = tries * 1.6; const x = Math.round(50 + Math.cos(a) * 4), z = Math.round(58 + Math.sin(a) * 4); if (tryRes(eng, 'sheep', x, z, 100)) k++; }
  // 盟友 44 人（南谷）
  const allyIds: number[] = [];
  const allyCenter: [number, number] = [44, 84];
  const allySpec: Array<[string, number]> = [['spearman', 16], ['archer', 14], ['rattanArcher', 6], ['villager', 8]];
  for (const [t, cnt] of allySpec) { for (const u of spawnAround(eng, 2, t, allyCenter[0], allyCenter[1], 0.5, 4.5, cnt)) allyIds.push(u.id); }
  // 明军五营
  const mingBuild = (cx: number, cz: number, kind: number) => {
    B(eng, 1, 'tc', Math.round(cx) - 2, Math.round(cz) - 2);
    B(eng, 1, 'house', Math.round(cx) + 3, Math.round(cz) + 1); B(eng, 1, 'house', Math.round(cx) - 5, Math.round(cz) - 1);
    spawnAround(eng, 1, 'villager', cx, cz, 2, 5, 5);
    const army: Array<[string, number]> = kind === 5 ? [['chuKoNu', 6], ['champion', 5], ['spearman', 4], ['knight', 3], ['archer', 4]] : [['chuKoNu', 3], ['champion', 4], ['archer', 3], ['spearman', 2]];
    for (const [t, n] of army) spawnAround(eng, 1, t, cx, cz, 2, 5, n);
  };
  // C1 (36,92)
  mingBuild(36, 92, 1); B(eng, 1, 'barracks', 32, 89); B(eng, 1, 'watchTower', 40, 96);
  // C2 (70,94)
  mingBuild(70, 94, 2); B(eng, 1, 'barracks', 66, 91); B(eng, 1, 'archeryRange', 74, 90);
  // C3 (38,24)
  mingBuild(38, 24, 3); B(eng, 1, 'barracks', 34, 21); B(eng, 1, 'stable', 43, 27);
  // C4 (72,22)
  mingBuild(72, 22, 4); B(eng, 1, 'archeryRange', 68, 19); B(eng, 1, 'watchTower', 76, 26);
  // C5 东路封锁营 (88,60)
  B(eng, 1, 'watchTower', 85, 57); B(eng, 1, 'watchTower', 85, 63); B(eng, 1, 'barracks', 89, 58); B(eng, 1, 'archeryRange', 93, 56); B(eng, 1, 'stable', 93, 62); B(eng, 1, 'house', 97, 58); B(eng, 1, 'house', 97, 62);
  spawnAround(eng, 1, 'chuKoNu', 90, 60, 2, 5, 6); spawnAround(eng, 1, 'champion', 90, 61, 2, 5, 6); spawnAround(eng, 1, 'knight', 90, 59, 2, 5, 3); spawnAround(eng, 1, 'spearman', 91, 60, 2, 5, 4);
  seedBaseResources(eng, 36, 96, 41); seedBaseResources(eng, 70, 98, 43); seedBaseResources(eng, 38, 28, 47); seedBaseResources(eng, 72, 26, 53);
  const evac: [number, number] = [117, 60];
  const camp: Camp = { id: 'leloi', t: 0, evac, allyIds, heroId: leloi?.id || 0, castleId: castle?.id || 0, followed: false, evacuated: 0, heroEvac: false, hint: 0, won: false, checkT: 0 };
  (eng as any).camp = camp;
  (eng as any).campAiAggression = { 1: 0.75 };
  installAI(eng);
  eng.campaignHook = (e, dt) => {
    camp.t += dt; if (e.state !== 'playing') return;
    const hero = e.units.get(camp.heroId);
    if (!hero || hero.dead) { e.finish(false, 'hero', 'defeat', -1); return; }
    const cs = e.buildings.get(camp.castleId);
    if (!cs || cs.dead) { e.finish(false, 'castle', 'defeat', -1); return; }
    // 义军跟随：玩家靠近南谷后向撤离区进发
    if (!camp.followed) {
      let near = false;
      for (const u of e.units.values()) { if (u.dead || u.owner !== 0 || u.hero) continue; if (Math.hypot(u.x - allyCenter[0], u.z - allyCenter[1]) <= 10) { near = true; break; } }
      if (near) { camp.followed = true; e.announce('义军看见黎利旗号，正向东方金旗撤离区进发！', 0); }
    }
    camp.checkT += dt;
    if (camp.checkT >= 2.5) {
      camp.checkT = 0;
      for (const id of camp.allyIds) {
        const u = e.units.get(id); if (!u || u.dead) continue;
        const d = Math.hypot(u.x - evac[0], u.z - evac[1]);
        if (d <= 4.2) {
          e.killUnit(u, -1, undefined, true);
          camp.evacuated++;
          e.emit('evacuated', { count: camp.evacuated, x: evac[0], z: evac[1] });
          continue;
        }
        if (camp.followed && u.state === 'idle') e.cmdAttackMove(2, [id], evac[0] + (Math.random() - 0.5) * 3, evac[1] + (Math.random() - 0.5) * 3);
      }
      // 黎利到达撤离区
      if (!camp.heroEvac && Math.hypot(hero.x - evac[0], hero.z - evac[1]) <= 4.5) { camp.heroEvac = true; e.announce('黎利抵达金旗撤离区！', 0); }
      // 清掉东路封锁后，义军自动前进
      if (camp.evacuated >= 40 && camp.heroEvac) { e.finish(true, 'escort', 'victory', 0); return; }
    }
    if (camp.hint === 0 && camp.t > 6) { camp.hint = 1; e.announce('目标：清开东路封锁营，护送黎利与 ≥40 名义军抵达最东金旗（撤离 0/40）', 0); }
  };
  eng.updateFog(true);
  eng.emit('campaignUpdate', { camp: 'leloi' });
}

/* =====================================================================
 *  战役 4：钓鱼城 · 上帝折鞭（四幕）
 * ===================================================================== */
function buildDiaoyuBase(eng: Engine, act: number) {
  const pl = eng.players[0];
  resetCiv(eng, 0, 'chinese', 0, 2, act === 1 ? { W: 300, F: 400, G: 200, S: 100 } : { W: 700, F: 700, G: 450, S: 350 }, '王坚');
  B(eng, 0, 'tc', 48, 60); B(eng, 0, 'barracks', 44, 58); B(eng, 0, 'archeryRange', 52, 63); B(eng, 0, 'blacksmith', 46, 66); B(eng, 0, 'monastery', 52, 55); B(eng, 0, 'house', 42, 62); B(eng, 0, 'house', 55, 59); B(eng, 0, 'house', 49, 54); B(eng, 0, 'house', 55, 66);
  const dock = placeDockNear(eng, 0, 30, 86, 12);
  let bank: [number, number] | null = null;
  if (dock) {
    bank = findBankTile(eng, dock, 4);
    if (bank) { B(eng, 0, 'watchTower', bank[0], bank[1]); const adj = findBankTile(eng, dock, 4); }
    const spot = findBankTile(eng, dock, 5);
    if (spot && eng.isBuildingFootprintFree('barracks', spot[0] - 1, spot[1] - 1)) B(eng, 0, 'barracks', spot[0] - 1, spot[1] - 1);
  }
  spawnAround(eng, 0, 'villager', 49, 62, 2, 5, act === 1 ? 4 : 11);
  const wj = U(eng, 0, 'wangjian', 49, 58, { hero: true }); if (wj) { wj.homeX = wj.x; wj.homeZ = wj.z; }
  spawnAround(eng, 0, 'archer', 50, 64, 1.5, 4, 4);
  spawnAround(eng, 0, 'spearman', 46, 61, 1.5, 4, 4);
  spawnAround(eng, 0, 'zhentianlei', 52, 61, 1.5, 4, act === 1 ? 1 : 3);
  spawnAround(eng, 0, 'monk', 51, 56, 1, 3, 2);
  spawnAround(eng, 0, 'chuKoNu', 50, 67, 1.5, 4, 3);
  return { dock, wjId: wj?.id || 0, bank };
}
function mongolCamps(eng: Engine, owner: number, mode: 'a' | 'b' | 'both', age: 1 | 2 | 3 = 2) {
  const pl = eng.players[owner]; pl.age = age;
  // A 营 (84,22)
  if (mode === 'a' || mode === 'both') {
    B(eng, owner, 'tc', 79, 18); B(eng, owner, 'barracks', 86, 18); B(eng, owner, 'archeryRange', 88, 24); B(eng, owner, 'stable', 79, 25); B(eng, owner, 'house', 84, 29); B(eng, owner, 'house', 90, 16); B(eng, owner, 'watchTower', 82, 24);
    spawnAround(eng, owner, 'villager', 84, 22, 2, 5, 5);
    spawnAround(eng, owner, 'mangudai', 84, 22, 2, 5, 4);
    spawnAround(eng, owner, 'champion', 83, 24, 2, 5, 4);
    spawnAround(eng, owner, 'spearman', 85, 20, 2, 5, 3);
    spawnAround(eng, owner, 'scout', 86, 26, 2, 5, 3);
  }
  // B 营 (86,44)
  if (mode === 'b' || mode === 'both') {
    B(eng, owner, 'tc', 82, 40); B(eng, owner, 'barracks', 88, 42); B(eng, owner, 'stable', 86, 48); B(eng, owner, 'archeryRange', 78, 44); B(eng, owner, 'house', 90, 46); B(eng, owner, 'house', 80, 36); B(eng, owner, 'watchTower', 90, 36);
    spawnAround(eng, owner, 'villager', 86, 44, 2, 5, 5);
    spawnAround(eng, owner, 'mangudai', 86, 44, 2, 5, 4);
    spawnAround(eng, owner, 'champion', 86, 46, 2, 5, 4);
    spawnAround(eng, owner, 'spearman', 84, 42, 2, 5, 3);
    spawnAround(eng, owner, 'knight', 88, 44, 2, 5, 2);
  }
}
function setupDiaoyu(eng: Engine, act: number) {
  const seq = !!(eng.opts as any).seqTasks;
  // 玩家
  if (act === 4) {
    eng.players.length = 3;
    resetCiv(eng, 1, 'mongols', 1, 3, { W: 5500, F: 5500, G: 4500, S: 3000 }, '蒙哥汗');
    resetCiv(eng, 2, 'persians', 1, 3, { W: 4500, F: 4500, G: 4000, S: 3000 }, '西域巨投营');
    eng.setNight(false, true);
    const base = buildDiaoyuBase(eng, 4);
    mongolCamps(eng, 1, 'both', 3);
    const mongke = U(eng, 1, 'mongke', 80, 31, { hero: true }); if (mongke) { mongke.homeX = mongke.x; mongke.homeZ = mongke.z; }
    // 波斯：西域巨投营 (98,34)
    B(eng, 2, 'tc', 99, 30); B(eng, 2, 'castle', 104, 36); B(eng, 2, 'siegeWorkshop', 100, 41); B(eng, 2, 'house', 96, 36); B(eng, 2, 'house', 108, 32); B(eng, 2, 'watchTower', 98, 38);
    spawnAround(eng, 2, 'villager', 100, 34, 2, 5, 6);
    spawnAround(eng, 2, 'warElephantP', 98, 36, 2, 5, 2);
    spawnAround(eng, 2, 'camel', 100, 36, 2, 5, 3);
    spawnAround(eng, 2, 'arbalest', 102, 34, 2, 5, 4);
    const trebs = spawnAround(eng, 2, 'trebuchet', 91, 37, 1, 4, 2);
    trebs.forEach((u) => { u.packed = false; u.homeX = u.x; u.homeZ = u.z; });
    seedBaseResources(eng, 90, 26, 59); seedBaseResources(eng, 102, 44, 61);
    // 山顶资源
    seedBaseResources(eng, 50, 66, 67);
    eng.campaignBuildBlocked = []; eng.campaignTrainBlocked = [];
    (eng as any).campAiAggression = { 1: 0.65, 2: 1.1 };
    const camp: Camp = { id: 'diaoyu', act: 4, t: 0, wjId: base.wjId, trebIds: trebs.map((t) => t.id), mongkeId: mongke?.id || 0, tasksA: seq, tasksB: seq, tasksC: seq, hint: 0, trebsDead: false, mongkeDead: false, ts: 0 };
    (eng as any).camp = camp;
    installAI(eng);
    eng.campaignHook = (e, dt) => {
      camp.t += dt; if (e.state !== 'playing') return;
      const wj = e.units.get(camp.wjId);
      if (!wj || wj.dead) { e.finish(false, 'hero', 'defeat', -1); return; }
      // 王坚到达巨投附近会主动攻击；AI 驱动巨投轰城
      let aliveTreb = 0;
      for (const tid of camp.trebIds) { const t = e.units.get(tid); if (t && !t.dead) aliveTreb++; }
      if (aliveTreb === 0 && !camp.trebsDead) { camp.trebsDead = true; e.announce('两台西域巨投已被摧毁！', 0); e.emit('achievement', { id: 'diaoyu_trebs' }); }
      const mk = e.units.get(camp.mongkeId);
      if ((!mk || mk.dead) && !camp.mongkeDead) { camp.mongkeDead = true; e.announce('蒙哥汗中炮身亡！蒙古大军群龙无首！', 0); }
      if (camp.hint === 0 && camp.t > 6) { camp.hint = 1; e.announce('最终幕：击毁两台西域巨投，击溃蒙古与波斯联军，斩杀蒙哥', 0); }
      // 让巨投持续拆建筑（作为攻城主力，不参与近战乱跑）
      if (camp.t > 15 && Math.floor(camp.t * 2) % 10 === 0) {
        for (const tid of camp.trebIds) {
          const t = e.units.get(tid); if (!t || t.dead) continue;
          if (t.state === 'idle' || t.state === 'attackMove') {
            // 攻击玩家最近的建筑（优先城堡/兵营）
            let best: Building | null = null, bd = 1e9;
            for (const b of e.buildings.values()) { if (b.dead || b.owner !== 0) continue; const d = Math.hypot(b.tx - t.x, b.tz - t.z); if (d < bd && d < 13) { bd = d; best = b; } }
            if (best) e.cmdAttack(2, [tid], best.id);
            else { const spot: [number, number] = [50, 64]; if (Math.hypot(t.x - spot[0], t.z - spot[1]) > 9 && t.state === 'idle') { t.state = 'move'; e.setPathTo(t, best ? best.tx : 60, best ? best.tz : 52); if (t.packed === false) { t.state = 'pack'; t.packT = 5; t.targetId = -2; } } }
          }
        }
      }
      // 全灭 → 结算：全部支线完成才发「上帝折鞭」
      const left = e.players.filter((p) => p.alive && e.enemy(p.id, 0)).length;
      if (left === 0) { camp.questOk = camp.tasksA && camp.tasksB && camp.tasksC; e.finish(true, 'conquest', 'victory', 0); }
    };
    eng.updateFog(true);
    eng.emit('campaignUpdate', { camp: 'diaoyu', act: 4 });
    return;
  }
  // 幕 1~3
  eng.players.length = 2;
  resetCiv(eng, 1, 'mongols', 1, act === 1 ? 1 : 2, { W: 3000, F: 3000, G: 2200, S: 1500 }, '蒙古水陆大军');
  eng.setNight(false, true);
  if (act === 1) {
    resetCiv(eng, 0, 'chinese', 0, 2, { W: 300, F: 400, G: 200, S: 100 }, '宋军粮队');
    const base = buildDiaoyuBase(eng, 1);
    // 三艘粮船（运输船）在南侧水道
    const ships: number[] = [];
    for (const [sx, sz] of [[84, 110], [84, 116], [88, 112]] as Array<[number, number]>) {
      const s = U(eng, 0, 'transportShip', sx, sz); if (s) { s.hp = 160; s.hero = false; ships.push(s.id); }
    }
    // 蒙古水军
    const fleet = spawnAround(eng, 1, 'galley', 70, 84, 0, 18, 4);
    const fleet2 = spawnAround(eng, 1, 'galley', 44, 88, 0, 6, 2);
    const dockPos = base.dock ? [base.dock.tx + 1.5, base.dock.tz + 1.5] : [30, 88];
    const camp: Camp = { id: 'diaoyu', act: 1, t: 0, ships, dockPos, shipWp: {} as Record<number, number>, wjId: base.wjId, arrived: 0, hint: 0, fleetT: 0 };
    (eng as any).camp = camp;
    const waypoints: Array<[number, number]> = [[84, 78], [66, 86], [48, 88], [dockPos[0], dockPos[1]]];
    eng.campaignHook = (e, dt) => {
      camp.t += dt; if (e.state !== 'playing') return;
      let alive = 0;
      for (const sid of camp.ships) {
        const s = e.units.get(sid);
        if (!s || s.dead) continue; alive++;
        const wp = camp.shipWp[sid] || 0;
        if (Math.hypot(s.x - dockPos[0], s.z - dockPos[1]) <= 3.2) {
          if (!(camp as any)['arr' + sid]) { (camp as any)['arr' + sid] = true; camp.arrived++; e.announce(`粮船抵达水门码头（${camp.arrived}/3）`, 0); e.emit('shipArrived', { count: camp.arrived }); }
          continue;
        }
        if ((s.state === 'idle' || s.state === 'attackMove' || s.state === 'move') && wp < waypoints.length) {
          const [wx, wz] = waypoints[wp];
          if (Math.hypot(s.x - wx, s.z - wz) < 3.5) camp.shipWp[sid] = wp + 1;
          else { s.state = 'move'; e.setPathTo(s, wx, wz); }
        }
      }
      if (alive === 0) { e.finish(false, 'ships', 'defeat', -1); return; }
      if (camp.arrived >= 3) { e.finish(true, 'act', 'victory', 0); return; }
      // 蒙古舰队追击
      camp.fleetT -= dt;
      if (camp.fleetT <= 0) {
        camp.fleetT = 2.2;
        const targets = camp.ships.map((id: number) => e.units.get(id)).filter((s: any) => s && !s.dead && !(camp as any)['arr' + s.id]);
        if (targets.length) {
          for (const g of e.units.values()) {
            if (g.dead || g.owner !== 1 || g.type !== 'galley') continue;
            const t = targets[(g.id + Math.floor(camp.t)) % targets.length];
            const d = Math.hypot(g.x - t.x, g.z - t.z);
            if (g.state === 'idle' || g.state === 'attackMove') { if (d < 45) e.cmdAttackMove(1, [g.id], t.x, t.z); }
            else if (g.state === 'attack' && d > 30) { g.state = 'idle'; }
          }
        }
      }
      if (camp.hint === 0 && camp.t > 5) { camp.hint = 1; e.announce('第一幕 · 护粮入港：护送 3 艘粮船避开蒙古舰队，抵达西南水门码头', 0); }
    };
    eng.updateFog(true);
    eng.emit('campaignUpdate', { camp: 'diaoyu', act: 1 });
    return;
  }
  if (act === 2) {
    const base = buildDiaoyuBase(eng, 2);
    const pl = eng.players[1]; resetCiv(eng, 1, 'mongols', 1, 2, { W: 3600, F: 3600, G: 2600, S: 1600 }, '蒙古围城军');
    mongolCamps(eng, 1, 'a', 2); mongolCamps(eng, 1, 'b', 2);
    seedBaseResources(eng, 50, 66, 67);
    eng.campaignBuildBlocked = []; eng.campaignTrainBlocked = [];
    (eng as any).campAiAggression = { 1: 0.55 };
    const camp: Camp = { id: 'diaoyu', act: 2, t: 0, wjId: base.wjId, hold: 180, hint: 0 };
    (eng as any).camp = camp;
    installAI(eng);
    eng.campaignHook = (e, dt) => {
      camp.t += dt; if (e.state !== 'playing') return;
      const wj = e.units.get(camp.wjId);
      if (!wj || wj.dead) { e.finish(false, 'hero', 'defeat', -1); return; }
      camp.hold -= dt;
      if (camp.hold <= 0) { e.finish(true, 'act', 'victory', 0); return; }
      if (camp.hint === 0 && camp.t > 5) { camp.hint = 1; e.announce('第二幕 · 孤城固守：依托 3–4 级高地与山城死守 180 秒，等待三线奇兵时机', 0); }
    };
    eng.updateFog(true);
    eng.emit('campaignUpdate', { camp: 'diaoyu', act: 2 });
    return;
  }
  // act 3：三线奇兵
  const base = buildDiaoyuBase(eng, 3);
  resetCiv(eng, 1, 'mongols', 1, 2, { W: 3800, F: 3800, G: 2800, S: 1800 }, '蒙古围城军');
  mongolCamps(eng, 1, 'both', 2);
  seedBaseResources(eng, 50, 66, 67);
  eng.campaignBuildBlocked = []; eng.campaignTrainBlocked = [];
  // 支线 A：东北粮囤（对应暗道袭粮营）
  const g1 = eng.spawnBuilding(1, 'house', 104, 18, { done: true });
  const g2 = spawnBuildingTagged(eng, 1, 'house', 108, 22);
  B(eng, 1, 'watchTower', 104, 24); spawnAround(eng, 1, 'spearman', 106, 20, 1, 3, 5);
  // 支线 B：北岸河运码头（水路夜袭）
  const edock = placeDockNear(eng, 1, 64, 28, 14);
  const eships = edock ? spawnAround(eng, 1, 'galley', edock.tx + 1.5, edock.tz + 1.5, 2, 6, 2) : [];
  if (edock) { const bt = findBankTile(eng, edock, 4); if (bt) B(eng, 1, 'watchTower', bt[0], bt[1]); }
  // 支线 C：东南古寺圣物
  tryRes(eng, 'relic', 92, 94, 1); tryRes(eng, 'relic', 94, 92, 1);
  // 玩家可用水师
  if (base.dock) { spawnAround(eng, 0, 'fishingShip', base.dock.tx + 1.5, base.dock.tz + 1.5, 2, 5, 1); spawnAround(eng, 0, 'galley', base.dock.tx + 1.5, base.dock.tz + 1.5, 2, 5, 1); }
  (eng as any).campAiAggression = { 1: 0.8 };
  const camp: Camp = { id: 'diaoyu', act: 3, t: 0, wjId: base.wjId, tasksA: false, tasksB: false, tasksC: false, fishEgg: false, g1: g1?.id || 0, g2: g2?.id || 0, edockId: edock?.id || 0, tunnelDiscover: false, hint: 0, checkT: 0, eships: eships.map((s) => s.id) };
  (eng as any).camp = camp;
  installAI(eng);
  eng.campaignHook = (e, dt) => {
    camp.t += dt; if (e.state !== 'playing') return;
    const wj = e.units.get(camp.wjId);
    if (!wj || wj.dead) { e.finish(false, 'hero', 'defeat', -1); return; }
    const pl = e.players[0];
    // 暗道发现：玩家军事单位靠近 (72,44)
    if (!camp.tunnelDiscover) {
      for (const u of e.units.values()) { if (u.dead || u.owner !== 0 || u.type === 'villager' || u.boardRef) continue; if (Math.hypot(u.x - 72, u.z - 44) < 3.5) { camp.tunnelDiscover = true; e.announce('发现山后暗道！直通东北蒙古粮囤', 0); break; } }
    }
    // 支线 A：摧毁两处粮囤
    if (!camp.tasksA) {
      const a1 = e.buildings.get(camp.g1), a2 = e.buildings.get(camp.g2);
      if ((!a1 || a1.dead) && (!a2 || a2.dead)) { camp.tasksA = true; e.announce('支线完成：暗道袭粮营！蒙古粮草被焚（1/3）', 0); }
    }
    // 支线 B：摧毁北岸蒙古码头
    if (!camp.tasksB) {
      const d = e.buildings.get(camp.edockId);
      if (camp.edockId && (!d || d.dead)) { camp.tasksB = true; e.announce('支线完成：水路夜袭得手，北岸码头被毁（2/3）', 0); }
    }
    // 支线 C：古寺圣物
    if (!camp.tasksC && pl.stats.relicsCollected >= 1) { camp.tasksC = true; e.announce('支线完成：古寺圣物已供奉（3/3）', 0); }
    // 鲜鱼面饼彩蛋
    if (!camp.fishEgg) {
      for (const u of e.units.values()) { if (u.dead || u.owner !== 0) continue; if (u.type === 'fishingShip' && u.carry >= 10) { camp.fishEgg = true; pl.res.F += 300; e.announce('彩蛋「鲜鱼面饼」：王坚与将士分食鲜鱼面饼，士气大振（+300 肉）', 0); e.emit('achievement', { id: 'fish_cake' }); break; } }
    }
    camp.checkT += dt;
    if (camp.checkT >= 1.5) {
      camp.checkT = 0;
      const ct = (camp.tasksA ? 1 : 0) + (camp.tasksB ? 1 : 0) + (camp.tasksC ? 1 : 0);
      e.emit('campTasks', { a: camp.tasksA, b: camp.tasksB, c: camp.tasksC, fish: camp.fishEgg });
      if (ct >= 3) { e.finish(true, 'act', 'victory', 0); }
    }
    if (camp.hint === 0 && camp.t > 5) { camp.hint = 1; e.announce('第三幕 · 三线奇兵：① 暗道袭粮营 ② 水路夜袭 ③ 古寺圣物；三条支线全部完成即可进入最终幕', 0); }
  };
  eng.updateFog(true);
  eng.emit('campaignUpdate', { camp: 'diaoyu', act: 3 });
}
function spawnBuildingTagged(eng: Engine, owner: number, type: string, tx: number, tz: number): Building | null {
  return eng.spawnBuilding(owner, type, tx, tz, { done: true });
}

/* =====================================================================
 *  入口
 * ===================================================================== */
export function setupCampaign(eng: Engine, id: string, act = 1) {
  (eng as any).camp = null; (eng as any).campAiPaused = new Set<number>(); (eng as any).campAiAggression = {};
  resetAIBrains(eng);
  eng.campaignBuildBlocked = []; eng.campaignTrainBlocked = [];
  eng.dayNightCycle = false; eng.dayNightT = 0;
  if (id === 'saladin') setupSaladin(eng, act);
  else if (id === 'jadwiga') setupJadwiga(eng, act);
  else if (id === 'leloi') setupLeloi(eng, act);
  else if (id === 'diaoyu') setupDiaoyu(eng, Math.max(1, Math.min(4, act || 1)));
  // 泛用：所有非人类玩家安装 AI（若尚未安装）
  if (!eng.aiHook) installAI(eng);
  // 玩家初始资源（战役）
  const c = CAMPAIGNS[id];
  if (c && eng.players[0]) {
    if (!(id === 'diaoyu')) { /* 各战役自定义资源 */ }
  }
}
export function campaignDefaultAct(id: string) { return 1; }