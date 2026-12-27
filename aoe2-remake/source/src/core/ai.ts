/* =========================================================================
 *  多文明 AI：经济分配 / 建造序列 / 科技 / 升代 / 兵种组合 / 进攻波次 / 防守
 * ========================================================================= */
import { Engine, PlayerState, Unit, Building, Diff } from './engine';
import { UNITS, BUILDINGS, AGE_COST, RES_KEYS, ResKey, Cost, BUILDINGS as BD, UnitDef } from '../data/gameData';

interface Brain { t: number; attackT: number; wave: number; think: number; lastBuilders: number; checked: number; ageT: number }
const DIFFS: Record<Diff, { vils: number; wave: number; think: number; attackGap: number }> = {
  easy: { vils: 14, wave: 6, think: 1.0, attackGap: 55 },
  normal: { vils: 22, wave: 8, think: 0.8, attackGap: 42 },
  hard: { vils: 30, wave: 10, think: 0.65, attackGap: 34 },
  extreme: { vils: 38, wave: 13, think: 0.5, attackGap: 26 },
};
const TECH_PRIORITY = [
  'loom', 'doubleAxe', 'heavyPlow', 'goldMining', 'forging1', 'archery1', 'armor1', 'husbandry',
  'wheelbarrow', 'forging2', 'archery2', 'armor2', 'ballistics', 'murderHoles', 'chemistry', 'siegeEngineers',
  'masonry', 'sanctity', 'dryDock', 'conscription',
  'scout_elite', 'lightCavUp', 'eliteSkirmUp', 'cavArcherUp', 'arbalestUp', 'paladinUp', 'heavyCamelUp', 'championUp', 'halberdierUp',
  'heavyRamUp', 'onagerUp', 'heavyScorpUp', 'warGalleyUp', 'fastFireUp', 'heavyDemoUp',
];

function getBrain(eng: Engine, plId: number): Brain {
  const store = eng as any;
  if (!store.aiBrains) store.aiBrains = {};
  if (!store.aiBrains[plId]) store.aiBrains[plId] = { t: 0, attackT: 25 + Math.random() * 15, wave: 0, think: 0.9, lastBuilders: 0, checked: 0, ageT: 0 };
  return store.aiBrains[plId];
}
export function resetAIBrains(eng: Engine) { (eng as any).aiBrains = {}; }

function baseInfo(eng: Engine, plId: number): { x: number; z: number; tc: Building | null; bs: Building[] } {
  let tc: Building | null = null; const bs: Building[] = [];
  for (const b of eng.buildings.values()) {
    if (b.dead || b.owner !== plId) continue;
    bs.push(b);
    if (b.type === 'tc' && (!tc || b.done && !tc.done)) tc = b;
  }
  if (tc) return { x: tc.tx + tc.w / 2, z: tc.tz + tc.h / 2, tc, bs };
  if (bs.length) { const b = bs[0]; return { x: b.tx + b.w / 2, z: b.tz + b.h / 2, tc: null, bs }; }
  return { x: eng.map.w / 2, z: eng.map.h / 2, tc: null, bs: [] };
}
function countB(bs: Building[], type: string, doneOnly = false): number { let n = 0; for (const b of bs) if (b.type === type && (!doneOnly || b.done)) n++; return n; }
function hasBuilding(bs: Building[], pred: (b: Building) => boolean): boolean { return bs.some(pred); }

function ageCostFor(eng: Engine, pl: PlayerState): Cost | null {
  if (pl.age >= 3) return null;
  const next = AGE_COST[pl.age + 1]; const cost: Cost = { ...next.cost };
  if (pl.civ === 'chinese') { const disc = pl.age === 1 ? 0.15 : 0.2; cost.F = Math.round(cost.F * (1 - disc)); cost.G = Math.round(cost.G * (1 - disc)); }
  return cost;
}

function findPlacement(eng: Engine, pl: PlayerState, type: string, base: { x: number; z: number }, seed = 0): { tx: number; tz: number; rot: number } | null {
  const def = BD[type]; const rot = def.gate ? 0 : 0;
  const w = def.size[0], h = def.size[1];
  if (def.dock) {
    // 在基地附近找水面
    const bx = Math.floor(base.x), bz = Math.floor(base.z);
    for (let r = 3; r <= 24; r++) {
      for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const tx = bx + dx, tz = bz + dz;
        if (eng.canPlaceBuilding(pl.id, type, tx, tz, 0, true).ok) return { tx, tz, rot: 0 };
      }
    }
    return null;
  }
  // 资源类建筑优先靠资源
  const wantRes: Record<string, string> = { lumberCamp: 'tree', miningCamp: 'gold', mill: 'berry' };
  if (wantRes[type]) {
    const rt = wantRes[type];
    const cands = eng.resources.filter((r) => r.alive && r.type === rt && Math.hypot(r.x - base.x, r.z - base.z) < 26)
      .sort((a, b) => Math.hypot(a.x - base.x, a.z - base.z) - Math.hypot(b.x - base.x, b.z - base.z)).slice(0, 8);
    for (const rn of cands) {
      for (let rr = 1; rr <= 4; rr++) for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
        const tx = rn.x + dx - Math.floor(w / 2), tz = rn.z + dz - Math.floor(h / 2);
        if (Math.hypot(tx + w / 2 - base.x, tz + h / 2 - base.z) > 24) continue;
        if (eng.canPlaceBuilding(pl.id, type, tx, tz, rot, true).ok) return { tx, tz, rot };
      }
    }
  }
  if (type === 'farm') {
    const bx = Math.floor(base.x), bz = Math.floor(base.z);
    for (let r = 2; r <= 14; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if ((dx + dz + seed) % 2 !== 0) continue;
        const tx = bx + dx - 1, tz = bz + dz - 1;
        const chk = eng.canPlaceBuilding(pl.id, type, tx, tz, 0, true);
        if (chk.ok && eng.elev(tx + 1, tz + 1) >= 1) return { tx, tz, rot: 0 };
      }
    }
    for (let r = 2; r <= 14; r++) for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) {
      const tx = bx + dx - 1, tz = bz + dz - 1;
      if (eng.canPlaceBuilding(pl.id, type, tx, tz, 0, true).ok) return { tx, tz, rot: 0 };
    }
  }
  const bx = Math.floor(base.x), bz = Math.floor(base.z);
  const maxR = Math.min(22, Math.max(eng.map.w, eng.map.h) / 2 - 4);
  for (let r = 3; r <= maxR; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      if (((dx * 7 + dz * 13 + seed) & 3) !== (seed & 3)) continue;
      const tx = bx + dx - Math.floor(w / 2), tz = bz + dz - Math.floor(h / 2);
      if (eng.canPlaceBuilding(pl.id, type, tx, tz, rot, true).ok) return { tx, tz, rot };
    }
  }
  return null;
}

export function assignBuilder(eng: Engine, pl: PlayerState, type: string, tx: number, tz: number, rot = 0, near?: { x: number; z: number }): boolean {
  let best: Unit | null = null, bestD = 1e9;
  const cx = near ? near.x : tx, cz = near ? near.z : tz;
  for (const u of eng.units.values()) {
    if (u.dead || u.owner !== pl.id || u.type !== 'villager' || u.garrisonRef || u.boardRef || u.hero) continue;
    if (u.state === 'build') continue;
    const d = Math.hypot(u.x - cx, u.z - cz) - (u.state === 'idle' || (u.state === 'gather' && u.resType === 'W') ? 6 : 0);
    if (d < bestD) { bestD = d; best = u; }
  }
  if (!best) return false;
  const b = eng.cmdBuild(pl.id, [best.id], type, tx, tz, rot);
  return !!b;
}

export function aiTick(eng: Engine, pl: PlayerState, dt: number) {
  if (pl.isHuman || !pl.alive || eng.state !== 'playing') return;
  const D = DIFFS[pl.diff] || DIFFS.normal;
  const brain = getBrain(eng, pl.id);
  brain.t += dt;
  if (brain.t < D.think) return;
  const step = brain.t; brain.t = 0;
  const store = eng as any;
  const paused = store.campAiPaused && store.campAiPaused.has(pl.id);
  const base = baseInfo(eng, pl.id);
  if (!base.bs.length) return;

  // ---------- 村民统计与分配 ----------
  const vils: Unit[] = [];
  for (const u of eng.units.values()) if (!u.dead && u.owner === pl.id && u.type === 'villager') vils.push(u);
  const nVil = vils.length;
  const counts: Record<ResKey, number> = { W: 0, F: 0, G: 0, S: 0 };
  let builders = 0, idle: Unit[] = [];
  for (const u of vils) {
    if (u.garrisonRef || u.boardRef) continue;
    if (u.state === 'gather' || u.state === 'dropoff') counts[u.resType || (u.carryType as string) || 'F'] = (counts[u.resType || (u.carryType as string) || 'F'] || 0) + 1;
    else if (u.state === 'build') builders++;
    else if (u.state === 'idle') idle.push(u);
  }
  const targets: Record<ResKey, number> = { F: Math.max(4, Math.round(nVil * 0.42)), W: Math.max(3, Math.round(nVil * 0.28)), G: Math.max(2, Math.round(nVil * 0.18)), S: Math.max(1, Math.round(nVil * 0.06)) };
  const need: Record<ResKey, number> = { F: targets.F - counts.F, W: targets.W - counts.W, G: targets.G - counts.G, S: targets.S - counts.S };

  const assignGather = (u: Unit, rt: ResKey): boolean => {
    if (rt === 'F') {
      // 先农田
      let farm: Building | null = null, bd = 16;
      for (const b of base.bs) { if (b.type !== 'farm' || !b.done || b.depleted || b.farmFood <= 1) continue; const workers = [...eng.units.values()].filter((x) => !x.dead && x.state === 'gather' && x.farmId === b.id).length; if (workers >= 2) continue; const d = Math.hypot(b.tx - u.x, b.tz - u.z); if (d < bd) { bd = d; farm = b; } }
      if (farm) { eng.beginGatherFarm(u, farm); return true; }
    }
    const rid = eng.findNearbyResource(rt, u.x, u.z, 30);
    if (rid >= 0) { eng.cmdGather(pl.id, [u.id], rid); return true; }
    return false;
  };

  // 空闲村民：优先补缺口资源
  for (const u of idle) {
    let done = false;
    const order: ResKey[] = (['F', 'W', 'G', 'S'] as ResKey[]).sort((a, b) => need[b] - need[a]);
    for (const rt of order) {
      if (need[rt] > 0) { if (assignGather(u, rt)) { need[rt]--; done = true; break; } }
    }
    if (!done) { for (const rt of order) if (assignGather(u, rt)) { done = true; break; } }
  }

  // ---------- 住房与建造序列 ----------
  const popCap = eng.getPopCap(pl.id), popUsed = eng.getPopUsed(pl.id), popQ = eng.getPopQueued(pl.id);
  const room = popCap - popUsed - popQ;
  const bldInProg = base.bs.filter((b) => !b.done).length;
  let want: string | null = null;
  const seed = (eng.tickCount + pl.id * 17) | 0;
  const nHouses = countB(base.bs, 'house');
  const hasBarracks = countB(base.bs, 'barracks') > 0, hasArch = countB(base.bs, 'archeryRange') > 0, hasStable = countB(base.bs, 'stable') > 0;
  const hasSmith = countB(base.bs, 'blacksmith') > 0, hasMarket = countB(base.bs, 'market') > 0, hasMill = countB(base.bs, 'mill') > 0;
  const hasLumber = countB(base.bs, 'lumberCamp') > 0, hasMining = countB(base.bs, 'miningCamp') > 0;
  const hasCastle = countB(base.bs, 'castle') > 0, hasMona = countB(base.bs, 'monastery') > 0, hasUni = countB(base.bs, 'university') > 0;
  const hasSiege = countB(base.bs, 'siegeWorkshop') > 0, hasDock = countB(base.bs, 'dock') > 0;
  const nFarms = countB(base.bs, 'farm');
  const nTowers = countB(base.bs, 'watchTower');
  const isWaterMap = eng.opts.mapId === 'islands' || eng.opts.mapId === 'river';
  const affordable = (t: string) => eng.canAfford(pl.id, eng.getBuildingCostNow(pl.id, t));
  if (room <= 2 && popCap < 125 && nHouses < 25) want = 'house';
  else if (!hasLumber && affordable('lumberCamp') && nVil >= 3) want = 'lumberCamp';
  else if (!hasMill && affordable('mill') && nVil >= 4) want = 'mill';
  else if (!hasMining && affordable('miningCamp') && nVil >= 6) want = 'miningCamp';
  else if (!hasBarracks && affordable('barracks') && nVil >= 6) want = 'barracks';
  else if (hasBarracks && !hasArch && affordable('archeryRange') && nVil >= 7) want = 'archeryRange';
  else if (!hasStable && affordable('stable') && nVil >= 8 && (hasArch || pl.civ === 'mongols' || pl.civ === 'franks' || pl.civ === 'poles')) want = 'stable';
  else if (nFarms < Math.min(10, 3 + pl.age * 2) && affordable('farm') && nVil >= 5 && builders === 0 && counts.F < targets.F + 1) want = 'farm';
  else if (!hasSmith && affordable('blacksmith') && nVil >= 8) want = 'blacksmith';
  else if (!hasMarket && affordable('market') && nVil >= 9) want = 'market';
  else if (pl.age >= 2 && !hasCastle && affordable('castle')) want = 'castle';
  else if (pl.age >= 2 && !hasMona && affordable('monastery') && nVil >= 12) want = 'monastery';
  else if (pl.age >= 2 && !hasSiege && affordable('siegeWorkshop') && nVil >= 12) want = 'siegeWorkshop';
  else if (pl.age >= 2 && !hasUni && affordable('university') && nVil >= 12) want = 'university';
  else if (isWaterMap && pl.age >= 1 && !hasDock && affordable('dock') && nVil >= 8 && pl.id % 2 === 0) want = 'dock';
  else if (pl.age >= 2 && nTowers < 2 && affordable('watchTower') && pl.res.S >= 180 && nVil >= 12 && !paused) want = 'watchTower';
  else if (pl.age === 3 && !hasBuilding(base.bs, (b) => b.type === 'castle') === false && countB(base.bs, 'castle') < 2 && affordable('castle') && nVil >= 20) want = 'castle';
  else if (pl.age === 3 && eng.opts.mode !== 'campaign' && !base.bs.some((b) => b.type === 'wonder') && affordable('wonder') && (pl.diff === 'extreme' || (pl.diff === 'hard' && eng.time > 780))) want = 'wonder';
  else if (hasBarracks && hasArch && nHouses < 14 && affordable('house') && builders === 0) want = 'house';

  if (want && builders === 0 && bldInProg < 3) {
    const lowPrio = want === 'farm' || want === 'house' || want === 'watchTower';
    if (!(paused && !lowPrio)) {
      const spot = findPlacement(eng, pl, want, base, seed);
      if (spot) {
        if (assignBuilder(eng, pl, want, spot.tx, spot.tz, spot.rot, base)) { /* built */ }
        else if (want === 'farm' || want === 'house') {
          const nid = base.bs[0]?.id;
          if (nid) eng.cmdBuild(pl.id, [], want, spot.tx, spot.tz, spot.rot);
        }
      }
    }
  }

  // ---------- 城镇中心：村民与升代 ----------
  if (base.tc && base.tc.done) {
    const tc = base.tc;
    const vilsQ = tc.queue.filter((q) => q.kind === 'unit' && q.id === 'villager').length;
    if (tc.queue.length < (pl.diff === 'easy' ? 1 : 2) && nVil + vilsQ < D.vils && eng.popRoom(pl.id, 1) && pl.res.F >= 50 && !paused) {
      eng.queueUnit(pl.id, tc.id, 'villager');
    }
    const ac = ageCostFor(eng, pl);
    if (ac && !pl.aging && !eng.buildingsHasAgeQueue() && tc.queue.length === 0) {
      const needVils = pl.age === 1 ? Math.min(D.vils - 2, 14) : Math.min(D.vils - 2, 18);
      if (nVil >= needVils && eng.canAfford(pl.id, ac)) eng.queueAge(pl.id, tc.id);
    }
  }

  // ---------- 科技研究 ----------
  if (!paused || pl.id >= 0) {
    for (const b of base.bs) {
      if (!b.done || b.queue.length > 0) continue;
      if (b.type === 'farm' || b.type === 'house' || b.type === 'palisadeWall' || b.type === 'stoneWall' || b.type === 'palisadeGate' || b.type === 'stoneGate' || b.type === 'wonder') continue;
      const avail = eng.techAvailableInBuilding(pl.id, b);
      if (!avail.length) continue;
      let pick = avail.find((t) => TECH_PRIORITY.includes(t.id) && (t.civ !== undefined || t.age <= pl.age));
      if (!pick) {
        // 独特科技优先（如果资源宽裕）
        pick = avail.find((t) => t.civ === pl.civ && t.age <= pl.age && eng.canAfford(pl.id, eng.techCostFor(pl.id, t)));
      }
      if (!pick) pick = avail.find((t) => eng.canAfford(pl.id, eng.techCostFor(pl.id, t)));
      if (pick) {
        // 升级类只在资源宽裕时研究
        const cost = eng.techCostFor(pl.id, pick);
        let total = 0; for (const k of RES_KEYS) total += cost[k] || 0;
        if (pick.upgradeTo && total > 450 && eng.tickCount % 5 !== 0) continue;
        eng.queueTech(pl.id, b.id, pick.id);
      }
    }
  }

  // ---------- 军事生产 ----------
  if (!paused) {
    for (const b of base.bs) {
      if (!b.done) continue;
      const capQ = b.type === 'castle' ? 2 : 1;
      if (b.queue.length >= capQ) continue;
      const opts = eng.trainOptionsInBuilding(pl.id, b);
      if (!opts.length) continue;
      if (!eng.popRoom(pl.id, 1)) continue;
      let pick: string | null = null;
      const alt = (eng.tickCount / 20 + b.id) % 4;
      if (b.type === 'barracks') {
        const list = opts.filter((o) => ['militia', 'spearman', 'zhentianlei'].includes(o));
        pick = list.includes('militia') ? (alt % 3 === 2 && list.includes('spearman') ? 'spearman' : 'militia') : list[0] || null;
      } else if (b.type === 'archeryRange') {
        pick = opts.includes('archer') ? (alt % 3 === 1 && opts.includes('skirmisher') ? 'skirmisher' : alt % 4 === 3 && opts.includes('cavArcher') ? 'cavArcher' : 'archer') : opts[0];
      } else if (b.type === 'stable') {
        pick = opts.includes('knight') ? (alt % 2 === 0 ? 'knight' : opts.includes('scout') ? 'scout' : 'knight') : opts[0];
      } else if (b.type === 'castle') {
        const uu = opts.find((o) => UNITS[o]?.unique);
        if (uu && alt % 3 !== 2) pick = uu;
        else if (opts.includes('trebuchet') && pl.res.W >= 250 && pl.res.G >= 250) pick = 'trebuchet';
        else pick = opts[0];
      } else if (b.type === 'siegeWorkshop') {
        pick = opts[alt % opts.length];
      } else if (b.type === 'monastery') {
        const monks = [...eng.units.values()].filter((u) => !u.dead && u.owner === pl.id && u.type === 'monk').length;
        pick = monks < 3 ? 'monk' : null;
      } else if (b.type === 'dock') {
        const ships = [...eng.units.values()].filter((u) => !u.dead && u.owner === pl.id && UNITS[u.type].cls === 'ship').length;
        if (ships > 8) continue;
        pick = ships < 2 && opts.includes('fishingShip') ? 'fishingShip' : opts.includes('galley') ? 'galley' : opts[0];
      }
      if (pick) {
        const cost = eng.getUnitCostNow(pl.id, pick);
        if (eng.canAfford(pl.id, cost)) eng.queueUnit(pl.id, b.id, pick);
      }
    }
  }

  // ---------- 防御：基地遇袭 ----------
  let threat: Building | null = null;
  for (const b of base.bs) if (b.done && eng.tickCount - b.lastHitTick < 50) { threat = b; break; }
  if (threat) {
    const tx = threat.tx + threat.w / 2, tz = threat.tz + threat.h / 2;
    let enemyNear: Unit | null = null, bd = 22;
    for (const e of eng.units.values()) {
      if (e.dead || e.garrisonRef || e.boardRef || !eng.enemy(pl.id, e.owner)) continue;
      const d = Math.hypot(e.x - tx, e.z - tz); if (d < bd) { bd = d; enemyNear = e; }
    }
    if (enemyNear) {
      const defenders: number[] = [];
      for (const u of eng.units.values()) {
        if (u.dead || u.owner !== pl.id || u.hero || u.type === 'villager' || u.garrisonRef || u.boardRef) continue;
        if (UNITS[u.type].attack <= 0 || UNITS[u.type].cls === 'ship') continue;
        if ((u.state === 'idle' || u.state === 'attackMove' || u.state === 'move') && Math.hypot(u.x - tx, u.z - tz) < 32) defenders.push(u.id);
        if (defenders.length >= 14) break;
      }
      if (defenders.length) eng.cmdAttackMove(pl.id, defenders, enemyNear.x, enemyNear.z);
    }
  }

  // ---------- 僧侣取圣物 ----------
  for (const u of eng.units.values()) {
    if (u.dead || u.owner !== pl.id || u.type !== 'monk' || u.state !== 'idle' || u.carriesRelic || u.garrisonRef) continue;
    for (const rn of eng.resources) {
      if (!rn.alive || rn.type !== 'relic') continue;
      if (Math.hypot(rn.x - u.x, rn.z - u.z) < 45) { eng.cmdAttack(pl.id, [u.id], 0, rn.id); break; }
    }
  }

  // ---------- 进攻波次 ----------
  brain.attackT -= step;
  const aggr = store.campAiAggression?.[pl.id];
  if (brain.attackT <= 0 && !paused && aggr !== 0) {
    brain.attackT = D.attackGap * (aggr || 1) + Math.random() * 8;
    const army: Unit[] = [];
    for (const u of eng.units.values()) {
      if (u.dead || u.owner !== pl.id || u.hero || u.type === 'villager' || u.garrisonRef || u.boardRef) continue;
      if (UNITS[u.type].attack <= 0 || UNITS[u.type].cls === 'ship') continue;
      if (u.state !== 'idle') continue;
      if (Math.hypot(u.x - base.x, u.z - base.z) > 42) continue;
      army.push(u);
    }
    const need = Math.max(3, D.wave + (pl.age - 1) * 2 - (aggr && aggr < 1 ? 2 : 0));
    if (army.length >= need) {
      // 选目标：最近敌方建筑，否则敌方单位
      let tx = -1, tz = -1, bd = 1e9;
      for (const b of eng.buildings.values()) {
        if (b.dead || !eng.enemy(pl.id, b.owner)) continue;
        const d = Math.hypot(b.tx + b.w / 2 - base.x, b.tz + b.h / 2 - base.z) * (b.type === 'castle' || b.type === 'tc' ? 0.75 : 1);
        if (d < bd) { bd = d; tx = b.tx + b.w / 2; tz = b.tz + b.h / 2; }
      }
      if (tx < 0) {
        let ed = 1e9;
        for (const e of eng.units.values()) { if (e.dead || !eng.enemy(pl.id, e.owner)) continue; const d = Math.hypot(e.x - base.x, e.z - base.z); if (d < ed) { ed = d; tx = e.x; tz = e.z; } }
      }
      if (tx >= 0) {
        brain.wave++;
        eng.cmdAttackMove(pl.id, army.slice(0, 18).map((u) => u.id), tx, tz);
        store.lastWave = { owner: pl.id, time: eng.time, count: Math.min(18, army.length), x: tx, z: tz };
      }
    }
  }
}

export function installAI(eng: Engine) {
  resetAIBrains(eng);
  eng.aiHook = (e, pl, dt) => aiTick(e, pl, dt);
  // 清理野猪仇恨等（无需）
}