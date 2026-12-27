/* =========================================================================
 *  引擎核心：模拟世界 / 经济 / 建造 / 战斗 / 寻路 / 迷雾 / 存档
 * ========================================================================= */
import {
  UNITS, BUILDINGS, TECHS, CIVS, UnitDef, BuildingDef, TechDef, Cost, ResKey, RES_KEYS, CHEATS,
  ArmorClass, AGE_COST, AGE_NAMES, POP_CAP, GATHER_RATE, STORAGE_PREFIX, WONDER_TIME, RELIC_TIME,
  getCivTrains, buildingCost, unitCost, canCivUseTech,
} from '../data/gameData';
import { GameMapData, generateSkirmishMap, generateCampaignMap, hashSeed, mulberry32, mapSizeLabel } from './mapgen';

export type Mode = 'skirmish' | 'regicide' | 'campaign';
export type Diff = 'easy' | 'normal' | 'hard' | 'extreme';

export interface GameOptions {
  mode: Mode; mapId: string; size: number; seed: number; playerCount: number; teamMode: boolean;
  civ: string; diff: Diff; resources: 'standard' | 'high' | 'regicide';
  campaignId?: string; act?: number;
  debug?: boolean; cheated?: boolean; skipAchievements?: boolean;
}

export interface PlayerStats {
  kills: number; losses: number; built: number; gathered: number; highGroundKills: number;
  convertedKills: number; castlesDestroyed: number; enemyWonders?: number; wondersBuilt: number;
  relicsCollected: number; siegeBuilt: number; convertedCavalryKills?: number; wonNoWonder?: boolean;
  castleLost?: number; lostCastlesInCampaign?: number; lostUnits?: number; supplyKills?: number;
  transportLandings: number; cannonCastlesDestroyed: number; heroAlive?: boolean;
}
export interface PlayerState {
  id: number; name: string; civ: string; color: string; team: number; isHuman: boolean; alive: boolean;
  res: Record<ResKey, number>; age: 1 | 2 | 3; ageProg: number; aging: boolean;
  techs: Set<string>;
  market: Record<'W' | 'F' | 'S', number>;
  wonderTimer: number; relicTimer: number; relics: number; wonderStarted: boolean;
  stats: PlayerStats;
  autoReseed: boolean;
  diff: Diff;
  defeatedBy?: string;
  uuCount: Record<string, number>;
  disabledUnits?: string[];
}

export interface Unit {
  id: number; owner: number; type: string;
  x: number; z: number; hp: number;
  state: string; path: number[]; pi: number; gx: number; gz: number;
  targetId: number; targetRes: number;
  carry: number; carryType: ResKey | ''; gatherTimer: number; resType: string;
  cd: number; attackAnim: number; facing: number; animT: number;
  convertTarget: number; convertTime: number; convertCd: number;
  garrisonRef: number; boardRef: number;
  packed: boolean; packT: number;
  buildType: string; buildTx: number; buildTz: number; buildRot: number;
  lastHitBy: number; lastHitTick: number;
  carriesRelic: boolean; tradeFrom: number; tradeTo: number;
  slowUntil: number; aggroCd: number; stance: number; patrolX: number; patrolZ: number;
  fireT: number; deathT: number; dead: boolean; attackedArmorShred?: number;
  unloadT?: number; vuln?: number; spawnedTick: number; charged?: boolean;
  homeX: number; homeZ: number; hero: boolean; escort?: boolean;
  lastAttackerTick?: number; killedByHero?: boolean; convertedOwner?: number; wasConverted?: boolean;
  escortTarget?: string; trail?: number[];
  farmId?: number; dropId?: number; queuedWalls?: number; boarTick?: number; stuckT?: number;
  armorShred?: number; originalOwner?: number; escortCart?: number;
}

export interface Building {
  id: number; owner: number; type: string; tx: number; tz: number; w: number; h: number;
  hp: number; done: boolean; progress: number; queue: QueueItem[];
  rallyX: number; rallyZ: number; rallyRes: number;
  locked: boolean; gateOpen: boolean; gateAnim: number; garrison: number[];
  farmFood: number; depleted: boolean; autoReseed: boolean;
  relicIds: number[]; attackCd: number; smokeT: number; fireT: number;
  buildWork: number; builtTick: number; deathT: number; dead: boolean;
  buildRot: number; blockedTiles: number[];
  repairers: number; trainingBoost: number;
  lastHitTick: number; bellT: number; bellBoost: number;
  age?: number;
}
export interface QueueItem { kind: 'unit' | 'tech' | 'age'; id: string; left: number; total: number; cost: Cost; progress: number; }
export interface ResourceNode {
  id: number; type: string; x: number; z: number; amount: number; max: number; alive: boolean;
  tiles: number[]; owner?: number; radius: number; respawnT?: number;
}
export interface Projectile {
  id: number; owner: number; kind: string; x: number; y: number; z: number;
  sx: number; sy: number; sz: number; ex: number; ey: number; ez: number;
  t: number; dur: number; targetId: number; targetRes: number; homing: boolean;
  target: 'unit' | 'building' | 'res' | 'ground';
  payload: any;
  trailT: number;
}
export interface DecalEvent { type: string; x: number; z: number; r?: number; kind?: string; id?: number; owner?: number; text?: string; building?: string; color?: string; y?: number }
export interface SimEvent { type: string; data: any; x?: number; z?: number; owner?: number; text?: string; id?: number }

export interface GameMap {
  w: number; h: number;
  terrain: number[]; elev: number[];
  resAt: Int32Array; bldAt: Int32Array;
  version: number;
}

export interface AIBrain { t: number; think: number; attackT: number; wave: number; target: number; builtOrder: string[]; want: Record<string, number>; baseX: number; baseZ: number; campPhase: number; tickAcc: number; fleeT: number }

export type UnitStat = UnitDef & {
  maxHp: number; attack: number; meleeArmor: number; pierceArmor: number; range: number; minRange: number; reload: number;
  speed: number; los: number; bonus: Bonus[]; clsSet: Set<string>; effCost: Cost;
  hasBallistics?: boolean; isHero?: boolean; attackType2: 'melee' | 'ranged' | 'none';
};
export interface Bonus { cls: ArmorClass; amount: number }
export interface EffBuilding { attack: number; range: number; minRange: number; arrows: number; reload: number; maxHp: number; meleeArmor: number; pierceArmor: number; los: number; attackClass: ArmorClass }

const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const HERO_REGEN = 0.5;

export const PLAYER_COLORS = ['#3d7bfd', '#e14b4b', '#f2c230', '#33b27a', '#9b6bff', '#f07a2a', '#3fc6d6', '#e86fb0'];

export class Engine {
  opts: GameOptions;
  map: GameMap;
  players: PlayerState[] = [];
  units = new Map<number, Unit>();
  buildings = new Map<number, Building>();
  resources: ResourceNode[] = [];
  projectiles: Projectile[] = [];
  nextId = 1;
  tickCount = 0;
  time = 0;
  state: 'playing' | 'won' | 'lost' = 'playing';
  winnerTeam = -1;
  events: SimEvent[] = [];
  aiHook: ((eng: Engine, pl: PlayerState, dt: number) => void) | null = null;
  campaignHook: ((eng: Engine, dt: number) => void) | null = null;
  speed = 1;
  paused = false;
  night = false;
  nightFactor = 0;
  autoNight = false;
  dayNightT = 0;
  dayNightCycle = false;
  cheatUsed = false;
  debugUsed = false;
  skipAchievements = false;
  statsDirty = true;
  aiThinkAcc = 0;
  // 临时寻路缓冲
  private gScore: Float32Array; private fScore: Float32Array; private came: Int32Array; private stamp: Int32Array; private curStamp = 1;
  private heap: number[] = [];
  selVersion = 0;
  endedAt = 0;
  totalTicks = 0;
  pauseAI = false;
  fogForHuman: Uint8Array | null = null;
  exploredForHuman: Uint8Array | null = null;
  fogT = 0;
  visibleEnemyCache = new Set<number>();
  aiMapSys: any = null; // 由 AI 模块挂载的建造/训练辅助

  constructor(opts: GameOptions) {
    this.opts = opts;
    this.cheatUsed = !!opts.cheated;
    this.debugUsed = !!opts.debug;
    this.skipAchievements = !!opts.skipAchievements || !!opts.debug || !!opts.cheated;
  }

  /* ------------------------------ 初始化 ------------------------------ */
  init() {
    const o = this.opts;
    const data: GameMapData = o.mode === 'campaign'
      ? generateCampaignMap(o.campaignId || 'saladin', o.seed, o.size)
      : generateSkirmishMap(o.mapId, o.size, o.size, o.seed, o.playerCount);
    const n = o.size * o.size;
    this.map = {
      w: o.size, h: o.size, terrain: Array.from(data.terrain), elev: Array.from(data.elev),
      resAt: new Int32Array(n).fill(-1), bldAt: new Int32Array(n).fill(-1), version: 1,
    };
    for (const r of data.resources) this.addResource(r.type, r.x, r.z, r.amount);
    this.gScore = new Float32Array(n); this.fScore = new Float32Array(n); this.came = new Int32Array(n); this.stamp = new Int32Array(n);
    // 玩家
    const count = o.mode === 'campaign' ? 1 + (this.campaignPlayerCount(o.campaignId || 'saladin')) : o.playerCount;
    this.players = [];
    for (let i = 0; i < 8; i++) {
      if (i >= count) break;
    }
    this.setupPlayers(count);
    if (o.mode === 'campaign') {
      // 其余玩家由战役钩子延迟添加
    } else {
      for (let i = 0; i < count; i++) {
        const s = data.starts[i] || { x: Math.floor(o.size / 2), z: Math.floor(o.size / 2) };
        this.spawnStartingTown(i, s.x, s.z);
      }
      if (o.mode === 'regicide') this.spawnKings();
    }
    this.fogForHuman = new Uint8Array(n); this.exploredForHuman = new Uint8Array(n);
    this.updateFog(true);
    this.emit('init', {});
  }
  campaignPlayerCount(_id: string) { return 3; }
  setupPlayers(count: number) {
    const o = this.opts;
    for (let i = 0; i < count; i++) {
      const isHuman = i === 0;
      const civ = isHuman ? o.civ : this.aiCivFor(i);
      let team = 0;
      if (o.teamMode && count >= 4) team = Math.floor(i / 2);
      else if (o.teamMode && count === 2) team = i;
      else team = i;
      const res: Record<ResKey, number> = { W: 200, F: 200, G: 100, S: 200 };
      if (o.resources === 'high' || !isHuman && o.mode !== 'campaign') { res.W = 1000; res.F = 1000; res.G = 800; res.S = 600; }
      if (o.resources === 'regicide') { res.W = res.F = res.G = res.S = 10000; }
      if (civ === 'chinese') { res.F = Math.max(0, res.F - 200); res.W = Math.max(0, res.W - 50); }
      if (o.mode === 'campaign') { res.W = res.F = res.G = res.S = 0; }
      const diff: Diff = isHuman ? 'normal' : o.diff;
      const diffMul = diff === 'extreme' ? 1.6 : diff === 'hard' ? 1.3 : 1;
      if (!isHuman && o.mode !== 'campaign') { res.W = Math.round(res.W * diffMul); res.F = Math.round(res.F * diffMul); res.G = Math.round(res.G * diffMul); res.S = Math.round(res.S * diffMul); }
      const pl: PlayerState = {
        id: i, name: isHuman ? '你' : this.aiName(civ, i), civ, color: PLAYER_COLORS[i % PLAYER_COLORS.length], team,
        isHuman, alive: true, res, age: 1, ageProg: 0, aging: false, techs: new Set(),
        market: { W: 100, F: 100, S: 100 }, wonderTimer: 0, relicTimer: 0, relics: 0, wonderStarted: false,
        stats: { kills: 0, losses: 0, built: 0, gathered: 0, highGroundKills: 0, convertedKills: 0, castlesDestroyed: 0, wondersBuilt: 0, relicsCollected: 0, siegeBuilt: 0, transportLandings: 0, cannonCastlesDestroyed: 0 },
        autoReseed: true, diff, uuCount: {}, disabledUnits: (CIVS[civ]?.disabledUnits || []).slice(),
      };
      if (o.mode === 'campaign' && !isHuman) pl.diff = o.diff;
      this.players.push(pl);
    }
  }
  addPlayer(civ: string, team: number, isHuman = false, res?: Cost, age: 1 | 2 | 3 = 1, name?: string): PlayerState {
    const i = this.players.length;
    const pl: PlayerState = {
      id: i, name: name || (isHuman ? '你' : this.aiName(civ, i)), civ, color: PLAYER_COLORS[i % PLAYER_COLORS.length], team, isHuman, alive: true,
      res: { W: res?.W ?? 0, F: res?.F ?? 0, G: res?.G ?? 0, S: res?.S ?? 0 }, age, ageProg: 0, aging: false, techs: new Set(),
      market: { W: 100, F: 100, S: 100 }, wonderTimer: 0, relicTimer: 0, relics: 0, wonderStarted: false,
      stats: { kills: 0, losses: 0, built: 0, gathered: 0, highGroundKills: 0, convertedKills: 0, castlesDestroyed: 0, wondersBuilt: 0, relicsCollected: 0, siegeBuilt: 0, transportLandings: 0, cannonCastlesDestroyed: 0 },
      autoReseed: true, diff: this.opts.diff, uuCount: {}, disabledUnits: (CIVS[civ]?.disabledUnits || []).slice(),
    };
    this.players.push(pl);
    return pl;
  }
  aiName(civ: string, i: number) {
    const names: Record<string, string> = { britons: '狮心王', franks: '铁锤查理', chinese: '大宋禁军', japanese: '源氏大名', persians: '波斯王', poles: '波兰翼骑', teutons: '条顿大团长', danes: '维京海王', saracens: '撒拉森苏丹', vietnamese: '大越王', mongols: '蒙古可汗', ethiopians: '所罗门王', mapuche: '马普切酋长' };
    return (names[civ] || '诸侯') + (i > 0 ? `·${i}` : '');
  }
  aiCivFor(i: number): string {
    const pool = ['britons', 'franks', 'teutons', 'japanese', 'persians', 'mongols', 'saracens', 'vietnamese', 'danes', 'poles', 'chinese', 'ethiopians', 'mapuche'];
    const human = this.opts.civ;
    const rest = pool.filter((c) => c !== human);
    return rest[(i * 3 + (this.opts.seed % 5)) % rest.length];
  }

  /* ------------------------------ 基础工具 ------------------------------ */
  idx(x: number, z: number) { return z * this.map.w + x; }
  inb(x: number, z: number) { return x >= 0 && z >= 0 && x < this.map.w && z < this.map.h; }
  terr(x: number, z: number) { return this.inb(x, z) ? this.map.terrain[this.idx(x, z)] : 4; }
  elev(x: number, z: number) { return this.inb(x, z) ? this.map.elev[this.idx(x, z)] : 0; }
  elevAt(x: number, z: number) { return this.elev(Math.floor(x), Math.floor(z)); }
  emit(type: string, data?: any) { if (this.events.length < 400) this.events.push({ type, data: data || {} }); }
  announce(text: string, owner = -1) { this.emit('announce', { text, owner }); }

  addResource(type: string, x: number, z: number, amount: number): ResourceNode {
    if (!this.inb(x, z)) return null;
    const ti = this.idx(x, z);
    const existing = this.map.resAt[ti];
    if (existing >= 0 && this.resources[existing]?.alive) return this.resources[existing];
    const node: ResourceNode = {
      id: this.resources.length, type, x, z, amount, max: amount, alive: amount > 0,
      tiles: [ti], radius: type === 'relic' ? 0.3 : type === 'gold' || type === 'stone' ? 0.45 : type === 'fish' ? 0.5 : 0.4,
    };
    this.resources.push(node);
    this.map.resAt[ti] = node.id;
    return node;
  }
  removeResourceTile(node: ResourceNode) {
    for (const ti of node.tiles) if (this.map.resAt[ti] === node.id) this.map.resAt[ti] = -1;
    node.alive = false; node.amount = 0;
    this.map.version++;
  }

  /* ------------------------------ 地形占用与可通行 ------------------------------ */
  isBuildingFootprintFree(type: string, tx: number, tz: number, rot = 0, ignoreBld?: number): boolean {
    const def = BUILDINGS[type];
    const [w, h] = rot === 1 ? [def.size[1], def.size[0]] : def.size;
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) {
      const x = tx + dx, z = tz + dz;
      if (!this.inb(x, z)) return false;
      const ti = this.idx(x, z);
      if (this.map.bldAt[ti] >= 0 && this.map.bldAt[ti] !== ignoreBld) return false;
      const r = this.map.resAt[ti];
      if (r >= 0 && this.resources[r]?.alive && this.resources[r].type !== 'fish' && this.resources[r].type !== 'relic') return false;
    }
    return true;
  }
  canPlaceBuilding(owner: number, type: string, tx: number, tz: number, rot = 0, pay = true): { ok: boolean; reason?: string } {
    const def = BUILDINGS[type]; const pl = this.players[owner];
    if (!def) return { ok: false, reason: '未知建筑' };
    if (pl.age < def.age) return { ok: false, reason: `需要${AGE_NAMES[def.age]}时代` };
    if (this.opts.mode === 'campaign' && this.campaignBuildBlocked?.includes(type)) return { ok: false, reason: '本关禁止建造该建筑' };
    const [w, h] = rot === 1 ? [def.size[1], def.size[0]] : def.size;
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) {
      const x = tx + dx, z = tz + dz;
      if (!this.inb(x, z)) return { ok: false, reason: '超出地图边界' };
      const ti = this.idx(x, z); const t = this.map.terrain[ti];
      if (def.dock) { if (t !== 4 && t !== 5) return { ok: false, reason: '码头必须建在水面 / 浅滩' }; }
      else { if (t === 4 || t === 5) return { ok: false, reason: '不能建在水中' }; if (t === 6) return { ok: false, reason: '峭壁无法建造' }; }
    }
    if (def.dock) {
      let nearLand = false;
      for (let dz = -2; dz < h + 2 && !nearLand; dz++) for (let dx = -2; dx < w + 2; dx++) { const x = tx + dx, z = tz + dz; if (this.inb(x, z) && this.map.terrain[this.idx(x, z)] < 4) { nearLand = true; break; } }
      if (!nearLand) return { ok: false, reason: '码头必须紧邻岸边' };
    }
    if (!this.isBuildingFootprintFree(type, tx, tz, rot)) return { ok: false, reason: '位置被占用' };
    if (def.wall) {
      // 木栅不可紧贴封死已有建筑？直接允许
    }
    if (pay) {
      const c = buildingCost(def, pl.civ);
      if (!this.canAfford(owner, c)) return { ok: false, reason: '资源不足' };
    }
    return { ok: true };
  }
  campaignBuildBlocked: string[] = [];
  campaignTrainBlocked: string[] = [];

  isWalkableTile(x: number, z: number, mode: 'land' | 'ship'): boolean {
    if (!this.inb(x, z)) return false;
    const ti = this.idx(x, z); const t = this.map.terrain[ti];
    if (mode === 'ship') { if (t !== 4 && t !== 5) return false; return true; }
    if (t === 4 || t === 6) return false;
    const bi = this.map.bldAt[ti];
    if (bi >= 0) {
      const b = this.buildings.get(bi);
      if (b && !b.dead) {
        if (b.type === 'farm') { /* 可行走 */ }
        else if (BUILDINGS[b.type].gate) { if (!b.gateOpen) return false; }
        else if (b.type === 'dock') return false;
        else if (!b.done && b.type === 'palisadeWall') return false;
        else return false;
      }
    }
    const ri = this.map.resAt[ti];
    if (ri >= 0) { const r = this.resources[ri]; if (r && r.alive && r.type !== 'fish' && r.type !== 'relic') return false; }
    return true;
  }
  isWalkableAt(fx: number, fz: number, mode: 'land' | 'ship' = 'land') { return this.isWalkableTile(Math.floor(fx), Math.floor(fz), mode); }
  unitMode(u: Unit): 'land' | 'ship' { return UNITS[u.type]?.cls === 'ship' ? 'ship' : 'land'; }

  /* ------------------------------ 人口 / 资源 ------------------------------ */
  canAfford(owner: number, c: Cost): boolean {
    const r = this.players[owner].res;
    for (const k of RES_KEYS) if ((c[k] || 0) > (r[k] || 0)) return false;
    return true;
  }
  pay(owner: number, c: Cost) { const r = this.players[owner].res; for (const k of RES_KEYS) r[k] -= (c[k] || 0); this.statsDirty = true; }
  refund(owner: number, c: Cost) { const r = this.players[owner].res; for (const k of RES_KEYS) r[k] += (c[k] || 0); this.statsDirty = true; }
  addRes(owner: number, k: ResKey, amt: number) { const p = this.players[owner]; if (!p) return; p.res[k] += amt; if (amt > 0) p.stats.gathered += amt; }

  getPopCap(owner: number): number {
    const pl = this.players[owner]; if (!pl) return 0;
    let cap = 0; let tcCount = 0;
    for (const b of this.buildings.values()) {
      if (b.dead || b.owner !== owner) continue;
      if (b.type === 'tc') { tcCount++; cap += 5; }
      else if (b.type === 'house') { if (b.done) cap += 5 + (pl.civ === 'teutons' ? 0 : 0); if (b.done && pl.civ === 'teutons') cap += 2; }
      else if (b.type === 'castle') { if (b.done) cap += 20; }
      else if (b.type === 'mill' && pl.civ === 'poles') { if (b.done) cap += 5; }
    }
    if (pl.civ === 'chinese' && tcCount > 0) { /* 初 10 人口由初始城镇中心 (2×TC 效果) 实现 */ }
    return Math.min(POP_CAP, cap);
  }
  getPopUsed(owner: number): number {
    let n = 0;
    for (const u of this.units.values()) if (!u.dead && u.owner === owner) n++;
    return n;
  }
  getPopQueued(owner: number): number {
    let n = 0;
    for (const b of this.buildings.values()) { if (b.dead || b.owner !== owner) continue; for (const q of b.queue) if (q.kind === 'unit') n++; }
    return n;
  }
  popRoom(owner: number, add = 1): boolean { return this.getPopUsed(owner) + this.getPopQueued(owner) + add <= this.getPopCap(owner); }

  /* ------------------------------ 生成实体 ------------------------------ */
  spawnUnit(owner: number, type: string, x: number, z: number, opts: { hp?: number; hero?: boolean; garrison?: number; noFacing?: boolean } = {}): Unit | null {
    const def = UNITS[type]; if (!def) return null;
    if (!this.inb(Math.floor(x), Math.floor(z))) return null;
    if (opts.garrison && opts.garrison > 0) {
      const b = this.buildings.get(opts.garrison);
      if (!b || b.dead) return null;
      const u: Unit = this.makeUnit(owner, def, x, z, opts);
      u.garrisonRef = b.id; u.state = 'garrisoned'; b.garrison.push(u.id);
      this.units.set(u.id, u); this.placeAtBuildingEdge(u, b);
      return u;
    }
    const u = this.makeUnit(owner, def, x, z, opts);
    // 若位置不可走，寻找最近可走格
    const mode = this.unitMode(u);
    if (!this.isWalkableAt(x, z, mode)) {
      const spot = this.findNearestWalkable(Math.floor(x), Math.floor(z), mode, 8);
      if (spot >= 0) { u.x = spot % this.map.w + 0.5; u.z = Math.floor(spot / this.map.w) + 0.5; }
    }
    this.units.set(u.id, u);
    return u;
  }
  makeUnit(owner: number, def: UnitDef, x: number, z: number, opts: { hp?: number; hero?: boolean } = {}): Unit {
    const id = this.nextId++;
    const st = this.getUnitStats(owner, def.id);
    const u: Unit = {
      id, owner, type: def.id, x, z, hp: opts.hp ?? st.maxHp,
      state: 'idle', path: [], pi: 0, gx: x, gz: z, targetId: 0, targetRes: -1,
      carry: 0, carryType: '', gatherTimer: 0, resType: '', cd: 0.4 + Math.random() * 0.4, attackAnim: 0, facing: 0, animT: Math.random() * 6,
      convertTarget: 0, convertTime: 0, convertCd: 0, garrisonRef: 0, boardRef: 0, packed: false, packT: 0,
      buildType: '', buildTx: 0, buildTz: 0, buildRot: 0, lastHitBy: 0, lastHitTick: -999,
      carriesRelic: false, tradeFrom: 0, tradeTo: 0, slowUntil: 0, aggroCd: Math.random() * 0.3, stance: 0, patrolX: -1, patrolZ: -1,
      fireT: 0, deathT: 0, dead: false, spawnedTick: this.tickCount, homeX: x, homeZ: z, hero: !!def.hero || !!opts.hero,
      unloadT: 0, trail: [],
    };
    if (def.trebuchet) { u.packed = true; u.packT = 0; }
    return u;
  }
  placeAtBuildingEdge(u: Unit, b: Building) {
    const ang = (u.id * 2.399963) % (Math.PI * 2);
    u.x = b.tx + b.w / 2 + Math.cos(ang) * (b.w / 2 + 0.7);
    u.z = b.tz + b.h / 2 + Math.sin(ang) * (b.h / 2 + 0.7);
  }
  spawnBuilding(owner: number, type: string, tx: number, tz: number, opts: { done?: boolean; hp?: number; rot?: number; garrisoned?: string[]; free?: boolean } = {}): Building | null {
    const def = BUILDINGS[type]; if (!def) return null;
    const rot = opts.rot || 0;
    const [w, h] = rot === 1 ? [def.size[1], def.size[0]] : def.size;
    if (!this.inb(tx, tz) || !this.inb(tx + w - 1, tz + h - 1)) return null;
    const id = this.nextId++;
    const st = this.getBuildingStats(owner, { type, owner });
    const b: Building = {
      id, owner, type, tx, tz, w, h, hp: opts.hp ?? (opts.done === false ? 1 : st.maxHp), done: opts.done !== false,
      progress: opts.done === false ? 0 : 1, queue: [], rallyX: tx + w + 1, rallyZ: tz + h + 1, rallyRes: -1,
      locked: false, gateOpen: true, gateAnim: 1, garrison: [], farmFood: def.farm ? 200 : 0, depleted: false, autoReseed: false,
      relicIds: [], attackCd: 0.5, smokeT: 0, fireT: Math.random() * 5, buildWork: 0, builtTick: this.tickCount,
      deathT: 0, dead: false, buildRot: rot, blockedTiles: [], repairers: 0, trainingBoost: 0,
      lastHitTick: -999, bellT: 0, bellBoost: 0, age: 1,
    };
    if (def.farm) { b.farmFood = this.farmBaseFood(owner); }
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) {
      const ti = this.idx(tx + dx, tz + dz); b.blockedTiles.push(ti);
      this.map.bldAt[ti] = id;
      // 建筑覆盖掉地面资源节点（装饰性）
      const r = this.map.resAt[ti];
      if (r >= 0 && this.resources[r]?.alive && this.resources[r].type !== 'fish' && this.resources[r].type !== 'relic') { this.resources[r].alive = false; this.resources[r].amount = 0; this.map.resAt[ti] = -1; }
    }
    this.buildings.set(id, b);
    if (opts.garrisoned) for (const t of opts.garrisoned) this.spawnUnit(owner, t, tx + w / 2, tz + h / 2, { garrison: id });
    this.map.version++;
    if (b.done) this.onBuildingCompleted(b, true);
    if (this.players[owner]?.civ === 'mapuche' && type === 'castle' && b.done) this.emit('mapucheCastle', { id, owner });
    return b;
  }
  farmBaseFood(owner: number): number {
    let f = 200; const pl = this.players[owner];
    if (pl.techs.has('heavyPlow')) f = 400;
    return f;
  }
  getUnitStats(owner: number, typeId: string): UnitStat {
    const def = UNITS[typeId]; const pl = this.players[owner];
    if (!def || !pl) return { ...(def as any), maxHp: 1, attack: 0, meleeArmor: 0, pierceArmor: 0, range: 0, minRange: 0, reload: 1, speed: 0, los: 0, bonus: [], clsSet: new Set(), effCost: {}, attackType2: 'none' };
    const techs = pl.techs; const civ = pl.civ; const age = pl.age;
    const clsSet = new Set<string>([def.cls, ...(def.extraClasses || [])]);
    let maxHp = def.hp, attack = def.attack, ma = def.armor[0], pa = def.armor[1];
    let range = def.range, reload = def.reload, speed = def.speed, los = def.los, minRange = def.minRange || 0;
    const bonus: Bonus[] = (def.bonus || []).map((b) => ({ ...b }));
    const isVill = def.id === 'villager'; const isInf = clsSet.has('infantry'); const isCav = def.cls === 'cavalry' || (def.cls === 'elephant'); const isCavOnly = clsSet.has('cavalry') && !clsSet.has('camel');
    const isArcherW = def.cls === 'archer' && !['handCannoneer', 'fireShip', 'fastFireShip', 'zhentianlei'].includes(def.id);
    const isShip = def.cls === 'ship'; const isShipW = isShip && def.id !== 'cannonGalleon';
    const isRanged = def.attackType === 'ranged' || def.attackType === 'none';
    // 文明被动
    if (civ === 'chinese' && typeId === 'zhentianlei') { /* 专属兵种 */ }
    if (civ === 'britons' && age >= 2 && (def.line === 'archer' || def.line === 'longbowman')) range += (age >= 3 ? 2 : 1);
    if (civ === 'britons' && techs.has('britons_u') && (isArcherW && !['skirmisher', 'eliteSkirmisher'].includes(def.id) || def.line === 'longbowman')) range += 1;
    if (civ === 'franks' && def.cls === 'cavalry') maxHp = Math.round(maxHp * 1.2);
    if (civ === 'japanese') { if (def.id === 'fishingShip') maxHp = 120; }
    if (civ === 'persians' && false) {}
    if (civ === 'saracens' && def.cls === 'camel') maxHp = Math.round(maxHp * 1.25);
    if (civ === 'vietnamese' && def.cls === 'archer') maxHp = Math.round(maxHp * 1.2);
    if (civ === 'vietnamese' && techs.has('vietnamese_u') && def.cls === 'elephant') maxHp += 100;
    if (civ === 'mongols' && def.line === 'scout' && age >= 2) maxHp = Math.round(maxHp * (age >= 3 ? 1.3 : 1.2));
    if (civ === 'teutons' && (isInf || def.cls === 'cavalry')) { if (age >= 2) ma += 1; if (age >= 3) ma += 1; }
    if (civ === 'mapuche' && def.cls === 'cavalry') { /* 击杀得金在 dealDamage 处理 */ }
    // 科技加成：护甲
    if (techs.has('armor1') && (isInf || def.cls === 'cavalry' || def.cls === 'camel' || def.cls === 'elephant' || def.cls === 'archer')) { ma += 1; pa += 1; if (clsSet.has('cavalry') && def.cls === 'archer') { ma += 0; pa += 0; } }
    if (techs.has('armor2') && (isInf || def.cls === 'cavalry' || def.cls === 'camel' || def.cls === 'elephant' || def.cls === 'archer')) { ma += 2; pa += 2; }
    // 近战锻造
    if (techs.has('forging1') && (isInf || def.cls === 'cavalry' || def.cls === 'camel' || def.cls === 'elephant') && def.attackType === 'melee') attack += 2;
    if (techs.has('forging2') && (isInf || def.cls === 'cavalry' || def.cls === 'camel' || def.cls === 'elephant') && def.attackType === 'melee') attack += 2;
    // 箭术（不影响火枪 / 震天雷 / 喷火船 / 弩炮 / 投石车 / 战象等）
    const arrowUnit = ['archer', 'skirmisher', 'cavArcher', 'galley', 'fireShip', 'cannonGalleon', 'longbowman', 'chuKoNu', 'rattanArcher', 'mangudai', 'slingerRider', 'samurai'].includes(def.line || '') && def.attackType === 'ranged';
    if (techs.has('archery1') && arrowUnit) { attack += 1; range += def.attackType === 'ranged' && !def.arrowShip && def.cls !== 'ship' ? 1 : 0; if (isShipW) range += 0; }
    if (techs.has('archery2') && arrowUnit) { attack += 2; range += def.attackType === 'ranged' && !def.arrowShip && def.cls !== 'ship' ? 1 : 0; }
    if (techs.has('chemistry') && def.attackType === 'ranged' && arrowUnit) attack += 1;
    // 织布机与手推车
    if (isVill && techs.has('loom')) { maxHp += 15; ma += 1; pa += 2; speed *= 1.1; }
    // 血统与畜牧
    if (techs.has('husbandry') && def.cls === 'cavalry' && ['scout', 'lightCavalry', 'knight', 'paladin', 'warElephant', 'eliteElephant'].includes(def.id) && !def.unique) { maxHp = Math.round(maxHp * 1.2); speed *= 1.1; }
    if (techs.has('husbandry') && def.civ === 'franks') { /* 法兰克骑兵同样受益 */ }
    if (techs.has('husbandry') && def.id === 'kona') { maxHp = Math.round(maxHp * 1.0); }
    // 圣洁
    if (def.id === 'monk' && techs.has('sanctity')) maxHp += 15;
    // 文明独特科技
    if (civ === 'chinese' && techs.has('chineseG')) {
      if (def.id === 'chuKoNu' || def.id === 'eliteChuKoNu') attack = Math.round(attack * 1.25);
      if (def.line === 'scorpion') attack = Math.round(attack * 1.25);
    }
    if (civ === 'ethiopians' && techs.has('ethiopiansG') && ['batteringRam', 'heavyRam', 'mangonel', 'onager', 'scorpion', 'heavyScorpion'].includes(def.id)) { /* 半径加成在爆炸时读取 */ }
    if (civ === 'mapuche' && techs.has('mapucheG') && def.unique && def.building === 'castle') { /* 造价 -15% 在 effCost */ }
    if (civ === 'mapuche' && techs.has('mapuche_u') && ['slingerRider', 'eliteSlingerRider', 'skirmisher', 'eliteSkirmisher'].includes(def.id)) { /* 穿透在投射物读取 */ }
    if (civ === 'poles' && techs.has('polesG') && def.line === 'scout') { /* 践踏在投射物读取 */ }
    if (civ === 'poles' || true) { /* Obuch 词条在命中处理 */ }
    if (civ === 'britons' && techs.has('britonsG') && def.id === 'trebuchet') { /* 溅射读取 */ }
    if (civ === 'saracens' && techs.has('saracensG') && ['mangonel', 'onager', 'trebuchet'].includes(def.id)) attack = Math.round(attack * 1.15);
    if (civ === 'japanese' && techs.has('japaneseG') && def.id === 'trebuchet') reload /= 1.33;
    if (civ === 'danes' && techs.has('danesG') && ['batteringRam', 'heavyRam', 'mangonel', 'onager', 'scorpion', 'heavyScorpion', 'cannonGalleon', 'galley', 'warGalley'].includes(def.id)) range += 1;
    // 特殊兵种基础（科技前置不写在 stats 里，在命令层校验）
    // 攻速
    if (civ === 'japanese' && isInf) reload /= 1.33;
    if (civ === 'ethiopians' && def.cls === 'archer') reload /= 1.18;
    if (civ === 'mongols' && (def.line === 'cavArcher' || def.line === 'mangudai')) reload /= 1.25;
    if (civ === 'saracens' && isShipW) reload /= 1.25;
    // 速度
    if (civ === 'danes' && (def.line === 'galley' || def.id === 'fireShip' || def.id === 'fastFireShip' || def.id === 'demolitionShip' || def.id === 'heavyDemoShip') && def.cls === 'ship') speed *= 1.1;
    if (techs.has('dryDock') && def.cls === 'ship') speed *= 1.15;
    if (techs.has('mongolsG') && def.cls === 'siege') speed *= 1.5;
    // 视野
    if (civ === 'mongols' && def.line === 'scout') los += 2;
    if (!isRanged && def.attackType === 'melee') { /* melee */ }
    // 石工垛墙对塔的影响在 getBuildingStats
    const baseCost = unitCost(def, civ);
    const effCost: Cost = { ...baseCost };
    if (civ === 'mapuche' && techs.has('mapucheG') && def.unique && def.building === 'castle' && effCost.G) effCost.G = Math.round(effCost.G * 0.85);
    if (techs.has('conscription')) { /* 训练速度在训练时读取 */ }
    if (def.unique && def.building === 'castle' && def.id !== 'trebuchet') { maxHp = maxHp + 0; }
    return {
      ...def, maxHp, attack, meleeArmor: ma, pierceArmor: pa, range, minRange, reload: Math.max(0.2, reload), speed, los,
      bonus, clsSet, effCost, attackType2: def.attackType,
    };
  }
  getUnitCostNow(owner: number, typeId: string): Cost {
    const pl = this.players[owner]; const def = UNITS[typeId];
    const c: Cost = { ...unitCost(def, pl.civ) };
    if (pl.civ === 'poles' && pl.techs.has('poles_u') && (def.line === 'knight')) { if (c.G) c.G = Math.round(c.G * 0.4); }
    if (pl.civ === 'mapuche' && pl.techs.has('mapucheG') && def.unique && def.building === 'castle') { if (c.G) c.G = Math.round(c.G * 0.85); }
    return c;
  }
  getBuildingStats(owner: number, b: Building | { type: string; age?: number; owner: number }): EffBuilding {
    const pl = this.players[owner]; const def = BUILDINGS[b.type]; const techs = pl.techs;
    const ageIdx = Math.min(def.hp.length - 1, Math.max(0, pl.age - 1));
    let maxHp = def.hp[Math.min(def.hp.length - 1, ageIdx)];
    let ma = def.armor[0], pa = def.armor[1];
    let attack = def.attack || 0, range = def.range || 0, minRange = def.minRange || 0, arrows = def.arrows || 0, reload = def.reload || 2, los = def.los || 2;
    let attackClass: ArmorClass = def.attackClass || 'archer';
    if (pl.civ === 'persians' && (def.id === 'tc' || def.id === 'dock')) { maxHp *= 2; }
    if (def.id === 'watchTower') {
      const lv = pl.age; maxHp = [0, 1050, 1500, 2250][lv]; attack = [0, 5, 7, 9][lv];
      arrows = 1; los = 10; range = 8; minRange = 1; attackClass = 'archer';
      if (techs.has('murderHoles') || pl.civ === 'teutons') minRange = 0;
      if (pl.civ === 'britons' && techs.has('britons_u')) attack += 2;
      if (pl.civ === 'japanese' && techs.has('japanese_u')) arrows += 2;
    }
    if (def.id === 'castle') {
      arrows = 4; minRange = 1;
      if (techs.has('murderHoles')) minRange = 0;
      if (pl.civ === 'persians' && techs.has('persiansG')) { attack += 4; }
      if (pl.civ === 'teutons' && techs.has('teutonsG')) range += 3;
    }
    if (def.id === 'tc') arrows = 0;
    // 箭术与化学
    if ((def.id === 'watchTower' || def.id === 'castle' || def.id === 'tc') && def.attack) {
      if (techs.has('archery1')) { attack += 1; if (def.id !== 'tc') { range += 1; } }
      if (techs.has('archery2')) { attack += 2; if (def.id !== 'tc') { range += 1; } }
      if (techs.has('chemistry')) attack += 1;
    }
    // 石工与垛墙
    if (techs.has('masonry')) {
      if (def.id === 'stoneWall') maxHp = 3000;
      else if (!def.fixedArmor) maxHp = Math.round(maxHp * 1.2);
      if (!def.fixedArmor) { ma += 2; pa += 2; }
    }
    if (pl.civ === 'chinese' && techs.has('chinese_u') && (def.wall || def.gate || def.id === 'watchTower')) maxHp = Math.round(maxHp * 1.3);
    return { attack, range, minRange, arrows, reload, maxHp: Math.round(maxHp), meleeArmor: ma, pierceArmor: pa, los, attackClass };
  }
  getBuildingCostNow(owner: number, type: string): Cost { return buildingCost(BUILDINGS[type], this.players[owner].civ); }
  techCostFor(owner: number, tech: TechDef): Cost {
    const pl = this.players[owner]; const c: Cost = { ...tech.cost };
    if (pl.civ === 'vietnamese' && ['loom', 'doubleAxe', 'heavyPlow', 'goldMining', 'dryDock'].includes(tech.id)) { c.W = 0; }
    if (pl.civ === 'danes' && tech.upgradeTo && ['batteringRam', 'mangonel', 'scorpion', 'galley', 'fireShip', 'demolitionShip'].includes(UNITS[tech.reqBuilding || '']?.id || '') === false) { /* 见下 */ }
    return c;
  }

  /* ------------------------------ 选择 / 查询辅助 ------------------------------ */
  getEntity(id: number): Unit | Building | null { return this.units.get(id) || this.buildings.get(id) || null; }
  *allUnits(): IterableIterator<Unit> { for (const u of this.units.values()) if (!u.dead) yield u; }
  *allBuildings(): IterableIterator<Building> { for (const b of this.buildings.values()) if (!b.dead) yield b; }
  enemy(a: number, b: number): boolean { const pa = this.players[a], pb = this.players[b]; return !!pa && !!pb && pa.team !== pb.team; }
  ally(a: number, b: number): boolean { const pa = this.players[a], pb = this.players[b]; return !!pa && !!pb && pa.team === pb.team; }
  findNearestWalkable(tx: number, tz: number, mode: 'land' | 'ship', maxR = 12): number {
    if (this.isWalkableTile(tx, tz, mode)) return this.idx(tx, tz);
    for (let r = 1; r <= maxR; r++) {
      let best = -1, bestD = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = tx + dx, z = tz + dz; if (this.isWalkableTile(x, z, mode)) { const d = dx * dx + dz * dz; if (d < bestD) { bestD = d; best = this.idx(x, z); } }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  closestDrop(owner: number, x: number, z: number, resType: ResKey): Building | null {
    let best: Building | null = null, bestD = 1e9;
    for (const b of this.buildings.values()) {
      if (b.dead || !b.done || b.owner !== owner) continue;
      const def = BUILDINGS[b.type];
      let ok = false;
      if (def.tc) ok = true;
      else if (resType === 'F' && (def.dropFood || def.drop?.includes('F'))) ok = true;
      else if (def.drop && def.drop.includes(resType)) ok = true;
      if (!ok) continue;
      if (b.garrison.length >= (def.garrison || 0) && def.tc) continue;
      const d = Math.hypot(b.tx + b.w / 2 - x, b.tz + b.h / 2 - z);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }
  nearestEnemyTarget(u: Unit, range: number): Unit | Building | null {
    let best: any = null, bestD = range;
    const st = this.getUnitStats(u.owner, u.type);
    for (const e of this.units.values()) {
      if (e.dead || e.owner === u.owner || !this.enemy(u.owner, e.owner) || e.garrisonRef || e.boardRef) continue;
      const d = Math.hypot(e.x - u.x, e.z - u.z) - 0.25;
      if (d <= bestD) { bestD = d; best = e; }
    }
    if (best) return best;
    if (st.attack > 0 || UNITS[u.type].convert || UNITS[u.type].heal) {
      for (const b of this.buildings.values()) {
        if (b.dead || b.owner === u.owner || !this.enemy(u.owner, b.owner)) continue;
        const d = this.distToBuilding(u.x, u.z, b);
        if (d <= bestD) { bestD = d; best = b; }
      }
    }
    return best;
  }
  distToBuilding(x: number, z: number, b: Building): number {
    const dx = Math.max(b.tx - x, 0, x - (b.tx + b.w));
    const dz = Math.max(b.tz - z, 0, z - (b.tz + b.h));
    return Math.hypot(dx, dz);
  }
  buildingCenter(b: Building): [number, number] { return [b.tx + b.w / 2, b.tz + b.h / 2]; }

/* =====================================================================
   *  寻路（A* + 二叉堆 + 时间戳复用）
   * ===================================================================== */
  private heapPush(node: number) {
    const h = this.heap; h.push(node); let i = h.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (this.fScore[h[p]] <= this.fScore[h[i]]) break; const t = h[p]; h[p] = h[i]; h[i] = t; i = p; }
  }
  private heapPop(): number {
    const h = this.heap; const top = h[0]; const last = h.pop();
    if (h.length > 0) {
      h[0] = last; let i = 0;
      while (true) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < h.length && this.fScore[h[l]] < this.fScore[h[m]]) m = l;
        if (r < h.length && this.fScore[h[r]] < this.fScore[h[m]]) m = r;
        if (m === i) break;
        const t = h[m]; h[m] = h[i]; h[i] = t; i = m;
      }
    }
    return top;
  }
  findPath(sx: number, sz: number, gx: number, gz: number, mode: 'land' | 'ship'): number[] | null {
    const w = this.map.w, h = this.map.h;
    let s = this.idx(Math.max(0, Math.min(w - 1, Math.floor(sx))), Math.max(0, Math.min(h - 1, Math.floor(sz))));
    let gxI = Math.max(0, Math.min(w - 1, Math.floor(gx))), gzI = Math.max(0, Math.min(h - 1, Math.floor(gz)));
    if (!this.isWalkableTile(gxI, gzI, mode)) {
      const alt = this.findNearestWalkable(gxI, gzI, mode, mode === 'ship' ? 10 : 16);
      if (alt < 0) return null;
      gxI = alt % w; gzI = Math.floor(alt / w);
    }
    if (!this.isWalkableTile(s % w, Math.floor(s / w), mode)) {
      const alt = this.findNearestWalkable(s % w, Math.floor(s / w), mode, 6);
      if (alt < 0) return null; s = alt;
    }
    const g = this.idx(gxI, gzI);
    if (s === g) return [g];
    this.curStamp++; if (this.curStamp > 0x70000000) { this.stamp.fill(0); this.curStamp = 1; }
    const st = this.curStamp; this.heap.length = 0;
    const gS = this.gScore, fS = this.fScore, came = this.came, stamp = this.stamp;
    const heur = (i: number) => { const x = i % w, z = (i / w) | 0; const dx = Math.abs(x - gxI), dz = Math.abs(z - gzI); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    gS[s] = 0; fS[s] = heur(s); came[s] = -1; stamp[s] = st; this.heapPush(s);
    let found = false; let iter = 0; const maxIter = 9000;
    while (this.heap.length > 0 && iter++ < maxIter) {
      const cur = this.heapPop();
      if (cur === g) { found = true; break; }
      const cx = cur % w, cz = (cur / w) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = cx + DIR8[d][0], nz = cz + DIR8[d][1];
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        if (!this.isWalkableTile(nx, nz, mode)) continue;
        const ni = this.idx(nx, nz);
        let extra = 1;
        if (d >= 4) {
          if (!this.isWalkableTile(cx + DIR8[d][0], cz, mode) || !this.isWalkableTile(cx, cz + DIR8[d][1], mode)) continue;
          extra = 1.4142;
        }
        const tent = gS[cur] + extra;
        if (stamp[ni] !== st || tent < gS[ni]) {
          stamp[ni] = st; gS[ni] = tent; came[ni] = cur; this.fScore[ni] = tent + heur(ni) * 1.05; this.heapPush(ni);
        }
      }
    }
    if (!found) return null;
    const path: number[] = []; let c = g; let guard = 0;
    while (c >= 0 && guard++ < w * h) { path.push(c); c = came[c]; }
    path.reverse();
    return path;
  }
  reachable(sx: number, sz: number, gx: number, gz: number, mode: 'land' | 'ship'): boolean {
    return this.findPath(sx, sz, gx, gz, mode) !== null;
  }

  /* =====================================================================
   *  寻路移动（单元内部）
   * ===================================================================== */
  tileX(i: number) { return i % this.map.w + 0.5; }
  tileZ(i: number) { return Math.floor(i / this.map.w) + 0.5; }
  unitSpeedNow(u: Unit): number {
    const st = this.getUnitStats(u.owner, u.type);
    let sp = st.speed;
    if (this.tickCount < u.slowUntil) sp *= 0.7;
    const def = UNITS[u.type];
    if (def.id === 'batteringRam' || def.id === 'heavyRam') {
      let n = 0; for (const id of this.unitsOnGarrison(u.garrisonRef)) n++;
      sp += Math.min(6, n) * 0.05;
    }
    return sp;
  }
  unitsOnGarrison(bId: number): Unit[] { const b = this.buildings.get(bId); if (!b) return []; const arr: Unit[] = []; for (const id of b.garrison) { const u = this.units.get(id); if (u && !u.dead) arr.push(u); } return arr; }
  assignPath(u: Unit, gx: number, gz: number): boolean {
    u.gx = gx; u.gz = gz;
    const p = this.findPath(u.x, u.z, gx, gz, this.unitMode(u));
    if (!p) { u.path = []; u.pi = 0; return false; }
    u.path = p; u.pi = 0; return true;
  }
  /** 沿路径移动；返回 true 表示到达终点 */
  stepMove(u: Unit, dt: number, stopBefore = 0.0): boolean {
    const sp = this.unitSpeedNow(u) * dt;
    const mode = this.unitMode(u);
    if (u.path.length === 0) { u.path = this.findPath(u.x, u.z, u.gx, u.gz, mode) || []; u.pi = 0; if (u.path.length === 0) return true; }
    let remaining = sp; let guard = 0;
    while (remaining > 0 && guard++ < 4) {
      if (u.pi >= u.path.length) return true;
      if (u.pi < u.path.length - 1 && u.path[u.pi] === this.idx(Math.floor(u.x), Math.floor(u.z))) { u.pi++; continue; }
      const last = u.pi === u.path.length - 1;
      const tx = last ? u.gx : this.tileX(u.path[u.pi]);
      const tz = last ? u.gz : this.tileZ(u.path[u.pi]);
      const dx = tx - u.x, dz = tz - u.z; const dist = Math.hypot(dx, dz);
      if (dist < 0.08) { u.pi++; if (u.pi >= u.path.length) return true; continue; }
      let step = Math.min(remaining, dist);
      let nx = u.x + (dx / dist) * step, nz = u.z + (dz / dist) * step;
      // 终点前的截断（攻击距离 / 建造距离）
      if (last && dist - stopBefore > 0.05 && dist <= stopBefore + step) { return true; }
      if (!this.isWalkableAt(nx, nz, mode)) {
        // 尝试滑向下一节点
        const nt = u.path[u.pi]; const tx2 = this.tileX(nt), tz2 = this.tileZ(nt);
        if (this.isWalkableAt(tx2, nz, mode)) { nx = u.x; nz += (tz2 > u.z ? 1 : -1) * Math.min(step, 0.2); }
        else if (this.isWalkableAt(nx, tz2, mode)) { nz = u.z; nx += (tx2 > u.x ? 1 : -1) * Math.min(step, 0.2); }
        else { u.path = []; return false; }
      }
      u.facing = Math.atan2(dz, dx);
      u.x = Math.max(0.2, Math.min(this.map.w - 0.2, nx)); u.z = Math.max(0.2, Math.min(this.map.h - 0.2, nz));
      remaining -= step;
      if (last && Math.hypot(u.gx - u.x, u.gz - u.z) <= Math.max(0.09, stopBefore)) return true;
    }
    return false;
  }
  /** 朝目标点直行（用于近战贴身），到达距离返回 true */
  stepToward(u: Unit, tx: number, tz: number, dt: number, reach: number): boolean {
    const dx = tx - u.x, dz = tz - u.z; const dist = Math.hypot(dx, dz);
    if (dist <= reach) return true;
    const mode = this.unitMode(u);
    const sp = this.unitSpeedNow(u) * dt;
    const nx = u.x + (dx / dist) * Math.min(sp, dist), nz = u.z + (dz / dist) * Math.min(sp, dist);
    u.facing = Math.atan2(dz, dx);
    if (this.isWalkableAt(nx, nz, mode) && (dist - reach <= sp || this.isWalkableAt(Math.floor(nx + (dx / dist) * 0.4), Math.floor(nz + (dz / dist) * 0.4), mode))) { u.x = nx; u.z = nz; }
    else if (!u.path.length && Math.random() < 0.15) { this.assignPath(u, tx, tz); u.path.shift(); u.pi = 0; }
    else if (u.path.length && u.pi < u.path.length) {
      // 沿 A* 路径绕行
      const last = u.pi === u.path.length - 1; const px = last ? tx : this.tileX(u.path[u.pi]), pz = last ? tz : this.tileZ(u.path[u.pi]);
      const ddx = px - u.x, ddz = pz - u.z; const dd = Math.hypot(ddx, ddz);
      if (dd < 0.15) { u.pi++; }
      else if (this.isWalkableAt(u.x + (ddx / dd) * 0.1, u.z + (ddz / dd) * 0.1, mode)) { u.x += (ddx / dd) * Math.min(sp, dd); u.z += (ddz / dd) * Math.min(sp, dd); }
    }
    return Math.hypot(tx - u.x, tz - u.z) <= reach;
  }
  separateUnits() {
    const arr: Unit[] = [];
    for (const u of this.units.values()) { if (!u.dead && !u.garrisonRef && !u.boardRef && !UNITS[u.type].building) arr.push(u); }
    // 网格分桶加速
    const cell = 1.5; const grid = new Map<number, Unit[]>();
    for (const u of arr) { const k = (Math.floor(u.x / cell) << 12) | Math.floor(u.z / cell); let g = grid.get(k); if (!g) { g = []; grid.set(k, g); } g.push(u); }
    for (const u of arr) {
      const cx = Math.floor(u.x / cell), cz = Math.floor(u.z / cell);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const g = grid.get(((cx + dx) << 12) | (cz + dz)); if (!g) continue;
        for (const o of g) {
          if (o.id <= u.id) continue;
          const rx = o.x - u.x, rz = o.z - u.z; const d2 = rx * rx + rz * rz; const minD = 0.58;
          if (d2 >= minD * minD || d2 < 1e-6) continue;
          const d = Math.sqrt(d2); const push = (minD - d) * 0.5;
          const ux = rx / d * push, uz = rz / d * push;
          const mode = this.unitMode(u);
          if (this.isWalkableAt(u.x - ux, u.z - uz, mode)) { u.x -= ux; u.z -= uz; }
          if (this.isWalkableAt(o.x + ux, o.z + uz, mode)) { o.x += ux; o.z += uz; }
        }
      }
    }
  }

  /* =====================================================================
   *  玩家指令
   * ===================================================================== */
  private movable(u: Unit): boolean { return !u.dead && !u.garrisonRef && !u.boardRef; }
  private clearTask(u: Unit) {
    u.targetId = 0; u.targetRes = -1; u.convertTarget = 0; u.convertTime = 0; u.path = []; u.pi = 0; u.patrolX = -1; u.patrolZ = -1; u.resType = ''; u.buildType = '';
    if (u.packed === false && UNITS[u.type].trebuchet) { /* 保持 */ }
  }
  cmdStop(owner: number, ids: number[]) {
    for (const id of ids) { const u = this.units.get(id); if (!u || u.owner !== owner || u.dead) continue; if (u.garrisonRef) this.ungarrisonUnit(u); this.clearTask(u); u.state = 'idle'; }
  }
  cmdMove(owner: number, ids: number[], x: number, z: number) {
    const list: Unit[] = []; for (const id of ids) { const u = this.units.get(id); if (u && u.owner === owner && this.movable(u)) list.push(u); }
    if (!list.length) return;
    // 编队目标格
    const mode = this.unitMode(list[0]);
    const cols = Math.max(1, Math.ceil(Math.sqrt(list.length)));
    const spacing = 0.95;
    list.forEach((u, i) => {
      const ox = ((i % cols) - (cols - 1) / 2) * spacing, oz = (Math.floor(i / cols) - (Math.ceil(list.length / cols) - 1) / 2) * spacing;
      let tx = x + ox, tz = z + oz;
      const umode = this.unitMode(u);
      if (!this.isWalkableAt(tx, tz, umode)) {
        if (!this.isWalkableAt(x, z, umode)) { const s = this.findNearestWalkable(Math.floor(x), Math.floor(z), umode, 12); if (s >= 0) { tx = this.tileX(s); tz = this.tileZ(s); } }
        else { tx = x; tz = z; }
      }
      if (u.garrisonRef) this.ungarrisonUnit(u);
      this.clearTask(u);
      if (UNITS[u.type].trebuchet && !u.packed) { u.state = 'pack'; u.packT = 0; u.gx = tx; u.gz = tz; u.targetId = -2; return; }
      u.state = 'move'; u.gx = tx; u.gz = tz; this.assignPath(u, tx, tz);
    });
  }
  cmdAttackMove(owner: number, ids: number[], x: number, z: number) {
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || !this.movable(u) || UNITS[u.type].attack <= 0) continue;
      this.clearTask(u); u.state = 'attackMove'; u.gx = x; u.gz = z; this.assignPath(u, x, z);
    }
  }
  cmdAttack(owner: number, ids: number[], targetId: number, targetRes = -1) {
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || !this.movable(u)) continue;
      const def = UNITS[u.type];
      if (targetRes >= 0) {
        const rn = this.resources[targetRes];
        if (!rn || !rn.alive) continue;
        if (def.id === 'villager') { this.beginGather(u, targetRes); continue; }
        if (def.id === 'fishingShip' && rn.type === 'fish') { this.beginGather(u, targetRes); continue; }
        if (def.id === 'monk' && rn.type === 'relic') { this.beginRelic(u, targetRes); continue; }
        continue;
      }
      const t = this.getEntity(targetId);
      if (!t) continue;
      if (t instanceof Object && (t as Building).tx !== undefined) {
        const b = t as Building;
        if (b.dead) continue;
        if (b.owner === owner || this.ally(owner, b.owner)) { // 友方建筑：进入 / 驻扎
          if (def.id === 'villager' && BUILDINGS[b.type].farm && b.done) { this.beginGatherFarm(u, b); continue; }
          if ((BUILDINGS[b.type].garrison || 0) > 0) { this.beginGarrison(u, b.id); }
          continue;
        }
        if (def.attack <= 0) continue;
        if (def.id === 'monk') continue; // 僧侣不攻击建筑
        this.clearTask(u); u.state = 'attack'; u.targetId = b.id; u.path = []; u.pi = 0;
      } else {
        const tu = t as Unit;
        if (tu.dead) continue;
        if (tu.owner === owner || this.ally(owner, tu.owner)) {
          if (def.id === 'monk' && def.heal && tu.hp < this.getUnitStats(tu.owner, tu.type).maxHp) { this.clearTask(u); u.state = 'heal'; u.targetId = tu.id; }
          continue;
        }
        if (!this.enemy(owner, tu.owner)) continue;
        if (def.id === 'monk' && def.convert) {
          if (tu.hero || tu.garrisonRef || tu.boardRef) continue;
          this.clearTask(u); u.state = 'convert'; u.targetId = tu.id; u.convertTime = 0; u.convertTarget = tu.id; u.path = [];
          continue;
        }
        if (def.attack <= 0) continue;
        this.clearTask(u); u.state = 'attack'; u.targetId = tu.id; u.path = []; u.pi = 0; u.aggroCd = 0;
      }
    }
  }
  beginGather(u: Unit, resIdx: number) {
    const rn = this.resources[resIdx]; if (!rn || !rn.alive) return;
    if (rn.type === 'relic') { if (UNITS[u.type].id === 'monk') this.beginRelic(u, resIdx); return; }
    let resType: ResKey = 'W';
    if (rn.type === 'tree') resType = 'W';
    else if (['berry', 'sheep', 'boar', 'deer'].includes(rn.type)) resType = 'F';
    else if (rn.type === 'gold') resType = 'G';
    else if (rn.type === 'stone') resType = 'S';
    else if (rn.type === 'fish') resType = 'F';
    else return;
    if (UNITS[u.type].id === 'fishingShip' && rn.type !== 'fish') return;
    if (UNITS[u.type].id !== 'villager' && UNITS[u.type].id !== 'fishingShip') return;
    if (u.garrisonRef) this.ungarrisonUnit(u);
    this.clearTask(u);
    u.state = 'gather'; u.targetRes = resIdx; u.resType = resType; u.gatherTimer = 0;
    u.path = []; u.pi = 0;
  }
  beginGatherFarm(u: Unit, b: Building) {
    if (u.garrisonRef) this.ungarrisonUnit(u);
    this.clearTask(u);
    u.state = 'gather'; u.targetId = b.id; u.resType = 'F'; u.gatherTimer = 0;
  }
  beginRelic(u: Unit, resIdx: number) {
    const rn = this.resources[resIdx]; if (!rn || !rn.alive || rn.type !== 'relic') return;
    this.clearTask(u); u.state = 'relic'; u.targetRes = resIdx;
  }
  beginGarrison(u: Unit, bId: number) {
    const b = this.buildings.get(bId); if (!b || b.dead || b.owner !== u.owner && !this.ally(u.owner, b.owner)) return;
    const def = BUILDINGS[b.type]; if (!def.garrison) return;
    this.clearTask(u); u.state = 'garrison'; u.targetId = bId;
  }
  cmdGather(owner: number, ids: number[], resIdx: number) { for (const id of ids) { const u = this.units.get(id); if (u && u.owner === owner && this.movable(u)) this.beginGather(u, resIdx); } }
  cmdBuild(owner: number, ids: number[], type: string, tx: number, tz: number, rot = 0): Building | null {
    const pl = this.players[owner];
    const chk = this.canPlaceBuilding(owner, type, tx, tz, rot);
    if (!chk.ok) { if (pl.isHuman) this.emit('error', { text: chk.reason }); return null; }
    const def = BUILDINGS[type]; const cost = this.getBuildingCostNow(owner, type);
    this.pay(owner, cost);
    const b = this.spawnBuilding(owner, type, tx, tz, { done: false, rot });
    if (!b) { this.refund(owner, cost); return null; }
    pl.stats.built++;
    const [w, h] = [b.w, b.h];
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || u.dead || UNITS[u.type].id !== 'villager') continue;
      if (u.garrisonRef) this.ungarrisonUnit(u);
      this.clearTask(u); u.state = 'build'; u.targetId = b.id; u.buildType = type;
      if (this.cheatAegis(owner)) { b.progress = 1; this.completeBuilding(b); break; }
      // 站到建筑边缘
      this.sendToBuilding(u, b, 1.5);
    }
    if (!this.cheatAegis(owner)) this.emit('place', { x: tx + w / 2, z: tz + h / 2 });
    return b;
  }
  cheatAegis(owner: number) { return this.cheatUsed && this.players[owner]?.isHuman && this.cheats.has('aegis'); }
  cheats = new Set<string>();
  /** 让单位走到建筑外围某点 */
  sendToBuilding(u: Unit, b: Building, reach = 1.4) {
    const cx = b.tx + b.w / 2, cz = b.tz + b.h / 2;
    const ang = Math.atan2(u.z - cz, u.x - cx);
    const hx = cx + Math.cos(ang) * (b.w / 2 + 0.9), hz = cz + Math.sin(ang) * (b.h / 2 + 0.9);
    let ox = hx, oz = hz;
    const mode = this.unitMode(u);
    if (!this.isWalkableAt(ox, oz, mode)) {
      // 找建筑周围最近可走点
      let bestD = 1e9, bx = b.tx + b.w / 2, bz = b.tz + b.h + 0.7;
      for (let dz = -2; dz <= b.h + 1; dz += 0.5) for (let dx = -2; dx <= b.w + 1; dx += 0.5) {
        const px = b.tx + dx, pz = b.tz + dz;
        if (px > b.tx - 0.3 && px < b.tx + b.w + 0.3 && pz > b.tz - 0.3 && pz < b.tz + b.h + 0.3) continue;
        if (this.isWalkableAt(px, pz, mode)) { const dd = Math.hypot(px - u.x, pz - u.z); if (dd < bestD) { bestD = dd; bx = px; bz = pz; } }
      }
      ox = bx; oz = bz;
    }
    u.gx = ox; u.gz = oz; const p = this.findPath(u.x, u.z, ox, oz, mode); u.path = p || []; u.pi = 0;
  }
  cmdRepair(owner: number, ids: number[], bId: number) {
    const b = this.buildings.get(bId); if (!b || b.dead) return;
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || u.dead || UNITS[u.type].id !== 'villager') continue;
      if (u.garrisonRef) this.ungarrisonUnit(u);
      this.clearTask(u); u.state = 'repair'; u.targetId = bId; this.sendToBuilding(u, b, 1.4);
    }
  }
  cmdGarrison(owner: number, ids: number[], bId: number) {
    const b = this.buildings.get(bId); if (!b || b.dead) return;
    for (const id of ids) { const u = this.units.get(id); if (!u || u.owner !== owner || !this.movable(u)) continue; this.beginGarrison(u, bId); }
  }
  cmdUngarrison(owner: number, bId: number, unitId?: number) {
    const b = this.buildings.get(bId); if (!b || b.dead) return;
    const list = [...b.garrison];
    for (const id of list.reverse()) {
      if (unitId && id !== unitId) continue;
      const u = this.units.get(id); if (!u) continue;
      if (b.bellBoost > 0 && u.type === 'villager' && b.type === 'tc') continue;
      this.ungarrisonUnit(u, b);
      if (unitId) break;
    }
  }
  ungarrisonUnit(u: Unit, b?: Building) {
    const bId = u.garrisonRef; if (!bId) return; const bb = b || this.buildings.get(bId);
    if (bb) { bb.garrison = bb.garrison.filter((x) => x !== u.id); this.placeAtBuildingEdge(u, bb); }
    u.garrisonRef = 0; u.state = 'idle'; u.path = []; u.targetId = 0;
    const mode = this.unitMode(u);
    if (!this.isWalkableAt(u.x, u.z, mode)) { const s = this.findNearestWalkable(Math.floor(u.x), Math.floor(u.z), mode, 10); if (s >= 0) { u.x = this.tileX(s); u.z = this.tileZ(s); } }
  }
  cmdBell(owner: number, tcId: number) {
    const b = this.buildings.get(tcId); if (!b || b.dead || b.owner !== owner || b.type !== 'tc') return;
    b.bellBoost = 15; b.bellT = 15;
    for (const u of this.units.values()) {
      if (u.dead || u.owner !== owner || u.type !== 'villager' || u.garrisonRef || u.boardRef) continue;
      if (Math.hypot(u.x - (b.tx + b.w / 2), u.z - (b.tz + b.h / 2)) <= 13 && u.state !== 'build') this.beginGarrison(u, b.id);
    }
    this.emit('bell', { id: b.id });
  }
  cmdGate(owner: number, bId: number, locked?: boolean) {
    const b = this.buildings.get(bId); if (!b || b.dead || b.owner !== owner || !BUILDINGS[b.type].gate) return;
    b.locked = locked !== undefined ? locked : !b.locked;
  }
  cmdEnterGateOrToggle() { /* UI 层直接调用 cmdGate */ }
  cmdStance(owner: number, ids: number[], stance: number) {
    for (const id of ids) { const u = this.units.get(id); if (u && u.owner === owner && !u.dead) u.stance = stance; }
  }
  cmdPatrol(owner: number, ids: number[], x: number, z: number) {
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || !this.movable(u)) continue;
      this.clearTask(u); u.state = 'patrol'; u.patrolX = x; u.patrolZ = z; u.gx = x; u.gz = z; this.assignPath(u, x, z);
    }
  }
  cmdBoard(owner: number, ids: number[], shipId: number) {
    const ship = this.units.get(shipId); if (!ship || ship.dead || ship.owner !== owner || UNITS[ship.type].transport === undefined) return;
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || !this.movable(u) || UNITS[u.type].cls === 'ship') continue;
      this.clearTask(u); u.state = 'board'; u.targetId = shipId; u.gx = ship.x; u.gz = ship.z; this.assignPath(u, ship.x, ship.z);
    }
  }
  shipCapacity(ship: Unit): number {
    const pl = this.players[ship.owner]; const def = UNITS[ship.type];
    let cap = def.transport || 0;
    if (pl.civ === 'saracens') cap = pl.techs.has('dryDock') ? 20 : 10;
    else if (pl.techs.has('dryDock')) cap *= 2;
    return cap;
  }
  cmdUnload(owner: number, shipId: number) {
    const ship = this.units.get(shipId); if (!ship || ship.dead || ship.owner !== owner) return;
    const cargo = [...this.units.values()].filter((u) => !u.dead && u.boardRef === shipId);
    for (const u of cargo) {
      // 寻找附近可走的陆地格
      let spot = -1;
      for (let r = 1; r <= 6 && spot < 0; r++) {
        for (let dz = -r; dz <= r && spot < 0; dz++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const tx = Math.floor(ship.x) + dx, tz = Math.floor(ship.z) + dz;
          if (this.isWalkableTile(tx, tz, 'land')) { spot = this.idx(tx, tz); break; }
        }
      }
      if (spot < 0) break;
      u.boardRef = 0; u.x = this.tileX(spot); u.z = this.tileZ(spot); u.state = 'idle'; u.path = []; u.gx = u.x; u.gz = u.z;
      if (UNITS[u.type].hero && u.type === 'king') this.emit('kingLand', { id: u.id });
      this.players[owner].stats.transportLandings++;
      this.emit('unload', { x: u.x, z: u.z });
    }
  }
  cmdTrade(owner: number, ids: number[], toBuildingId?: number) {
    for (const id of ids) {
      const u = this.units.get(id); if (!u || u.owner !== owner || !this.movable(u) || !UNITS[u.type].trade) continue;
      const isShip = UNITS[u.type].cls === 'ship';
      const wants = isShip ? 'dock' : 'market';
      const markets = [...this.buildings.values()].filter((b) => !b.dead && b.done && b.type === wants && (b.owner === owner || this.ally(owner, b.owner)));
      if (markets.length < 2) { if (this.players[owner].isHuman) this.emit('error', { text: '需要两座市场 / 码头才能贸易' }); return; }
      let from = markets.reduce((a, b) => Math.hypot(b.tx - u.x, b.tz - u.z) < Math.hypot(a.tx - u.x, a.tz - u.z) ? b : a, markets[0]);
      let to = markets.filter((m) => m.id !== from.id && (m.owner === owner || this.ally(owner, m.owner))).sort((a, b) => Math.hypot(b.tx - from.tx, b.tz - from.tz) - Math.hypot(a.tx - from.tx, a.tz - from.tz))[0];
      if (toBuildingId) { const tb = this.buildings.get(toBuildingId); if (tb && !tb.dead && tb.type === wants && tb.id !== from.id) to = tb; }
      if (!to) return;
      this.clearTask(u); u.state = 'trade'; u.tradeFrom = from.id; u.tradeTo = to.id; this.sendToBuilding(u, to, 1.8);
    }
  }
  cmdDelete(owner: number, id: number) {
    const b = this.buildings.get(id);
    if (b && b.owner === owner && !b.dead) { b.hp = 0; this.destroyBuilding(b, -1); return; }
    const u = this.units.get(id);
    if (u && u.owner === owner && !u.dead) { u.hp = 0; this.killUnit(u, -1); }
  }
  cmdSetRally(owner: number, bId: number, x: number, z: number, resIdx = -1) {
    const b = this.buildings.get(bId); if (!b || b.dead || b.owner !== owner) return;
    b.rallyX = x; b.rallyZ = z; b.rallyRes = resIdx;
  }

  /* =====================================================================
   *  生产 / 科技 / 升代 / 市场
   * ===================================================================== */
  queueUnit(owner: number, bId: number, unitId: string): boolean {
    const b = this.buildings.get(bId); const pl = this.players[owner];
    if (!b || b.dead || !b.done || b.owner !== owner) return false;
    const def = BUILDINGS[b.type]; const ud = UNITS[unitId];
    if (!ud || !pl) return false;
    if (!getCivTrains(pl.civ, b.type).includes(unitId)) {
      if (!(pl.civ === 'mapuche' && b.type === 'archeryRange' && ['slingerRider', 'eliteSlingerRider'].includes(unitId))) return false;
    }
    if (pl.age < ud.age) return false;
    if (ud.reqTech && !pl.techs.has(ud.reqTech)) return false;
    if (ud.civ && ud.civ !== pl.civ) return false;
    if (this.opts.mode === 'campaign' && this.campaignTrainBlocked.includes(unitId)) return false;
    if ((pl.disabledUnits || CIVS[pl.civ].disabledUnits || []).includes(unitId)) return false;
    if (b.queue.length >= (b.type === 'tc' || b.type === 'dock' ? 8 : 5)) return false;
    if (this.getPopCap(owner) <= 0 && ud.id !== 'villager') return false;
    if (!this.popRoom(owner, 1)) { if (pl.isHuman) this.emit('error', { text: '人口已满，需要更多房屋' }); return false; }
    const cost = this.getUnitCostNow(owner, unitId);
    if (!this.canAfford(owner, cost)) { if (pl.isHuman) this.emit('error', { text: '资源不足' }); return false; }
    this.pay(owner, cost);
    b.queue.push({ kind: 'unit', id: unitId, left: ud.trainTime, total: ud.trainTime, cost, progress: 0 });
    return true;
  }
  resolveTrainUnit(owner: number, unitId: string): string {
    const pl = this.players[owner];
    let cur = unitId;
    for (let guard = 0; guard < 3; guard++) {
      const def = UNITS[cur]; if (!def) break;
      let upgraded: string | null = null;
      for (const t of pl.techs) {
        const td = TECHS[t];
        if (td?.upgradeTo && td.reqBuilding === cur) { upgraded = td.upgradeTo; break; }
      }
      if (!upgraded) break;
      cur = upgraded;
    }
    return cur;
  }
  queueTech(owner: number, bId: number, techId: string): boolean {
    const b = this.buildings.get(bId); const pl = this.players[owner]; const td = TECHS[techId];
    if (!b || b.dead || !b.done || b.owner !== owner || !td || !pl) return false;
    if (!td.building.includes(b.type)) return false;
    if (pl.age < td.age) return false;
    if (pl.techs.has(techId)) return false;
    if (!canCivUseTech(pl.civ, techId)) return false;
    if (td.id === 'sanctity' && (pl.disabledUnits || []).includes('monk')) return false;
    if (td.reqTech && !pl.techs.has(td.reqTech)) return false;
    // 是否已有同科技在队列里
    for (const bb of this.buildings.values()) { if (bb.queue.some((q) => q.kind === 'tech' && q.id === techId)) return false; }
    if (b.queue.length >= 5) return false;
    // 文明禁止项（游戏规则）在 canCivUseTech 处理；攻城技师等大学科技对无攻城器文明仍可研（显示残废）→ 允许
    const cost = this.techCostFor(owner, td);
    if (!this.canAfford(owner, cost)) { if (pl.isHuman) this.emit('error', { text: '资源不足' }); return false; }
    this.pay(owner, cost);
    let time = td.time / 1.0;
    // 越南：五项经济科技免木且耗时 -50%
    if (pl.civ === 'vietnamese' && ['loom', 'doubleAxe', 'heavyPlow', 'goldMining', 'dryDock'].includes(techId)) time *= 0.5;
    // 丹麦：兵营与攻城武器厂晋升 -66% 黄金
    if (pl.civ === 'danes' && td.cost.G && ['barracks', 'siegeWorkshop'].includes(b.type) && td.upgradeTo) { cost.G = Math.round(cost.G * 0.34); }
    if (this.cheatAegis(owner)) time = 0;
    b.queue.push({ kind: 'tech', id: techId, left: time, total: time, cost, progress: 0 });
    return true;
  }
  queueAge(owner: number, tcId: number): boolean {
    const b = this.buildings.get(tcId); const pl = this.players[owner];
    if (!b || b.dead || !b.done || b.owner !== owner || b.type !== 'tc' || !pl) return false;
    if (pl.age >= 3 || pl.aging) return false;
    if ([...this.buildings.values()].some((x) => x.queue.some((q) => q.kind === 'age'))) return false;
    const next = AGE_COST[pl.age + 1]; const cost: Cost = { ...next.cost };
    if (pl.civ === 'chinese') { const disc = pl.age === 1 ? 0.15 : 0.2; cost.F = Math.round(cost.F * (1 - disc)); cost.G = Math.round(cost.G * (1 - disc)); }
    if (!this.canAfford(owner, cost)) { if (pl.isHuman) this.emit('error', { text: '资源不足' }); return false; }
    this.pay(owner, cost);
    let time = next.time; if (this.cheatAegis(owner)) time = 0;
    b.queue.push({ kind: 'age', id: 'age', left: time, total: time, cost, progress: 0 });
    pl.aging = true;
    return true;
  }
  buildingsHasAgeQueue(): boolean { for (const b of this.buildings.values()) if (!b.dead && b.queue.some((q) => q.kind === 'age')) return true; return false; }
  cancelQueue(owner: number, bId: number, idx: number) {
    const b = this.buildings.get(bId); if (!b || b.dead || b.owner !== owner) return;
    const q = b.queue[idx]; if (!q) return;
    this.refund(owner, q.cost);
    if (q.kind === 'age') this.players[owner].aging = false;
    b.queue.splice(idx, 1);
  }
  productionSpeed(b: Building, item: QueueItem): number {
    const pl = this.players[b.owner]; let m = 1;
    const def = BUILDINGS[b.type];
    if (item.kind === 'unit') {
      const ud = UNITS[item.id];
      if (pl.civ === 'persians' && (def.id === 'tc' || def.id === 'dock')) m *= pl.age >= 3 ? 1.2 : pl.age >= 2 ? 1.15 : 1;
      if (pl.techs.has('conscription') && def.id !== 'tc') m *= 1.33;
      if (pl.civ === 'vietnamese' && item.id === 'conscription') m *= 1;
      if (pl.civ === 'franks' && def.id === 'stable') m *= 1.4;
      if (b.bellBoost > 0 && def.id === 'tc') m *= 1.25;
    }
    return m;
  }
  applyTech(owner: number, techId: string) {
    const pl = this.players[owner]; const td = TECHS[techId]; if (!pl || !td) return;
    if (pl.techs.has(techId)) return;
    pl.techs.add(techId);
    if (td.upgradeTo) {
      for (const u of this.units.values()) {
        if (u.owner === owner && !u.dead && u.type === td.reqBuilding) {
          const oldHp = this.getUnitStats(owner, u.type).maxHp; const ratio = u.hp / oldHp;
          const carried = u.carry; const cType = u.carryType; const res = u.targetRes; const st = u.state;
          u.type = td.upgradeTo; u.hp = Math.round(this.getUnitStats(owner, u.type).maxHp * Math.max(0.1, ratio));
          u.carry = carried; u.carryType = cType; u.targetRes = res; if (st === 'dead') u.dead = true;
        }
      }
      this.emit('upgrade', { owner, unit: td.upgradeTo });
    }
    this.statsDirty = true;
    pl.stats.built += 0;
    this.emit('techDone', { owner, techId });
  }
  completeAgeUp(owner: number) {
    const pl = this.players[owner]; if (!pl || pl.age >= 3) { if (pl) pl.aging = false; return; }
    pl.age = (pl.age + 1) as 1 | 2 | 3; pl.aging = false; pl.ageProg = 0;
    if (pl.civ === 'ethiopians') { pl.res.F += 120; pl.res.G += 120; }
    if (pl.civ === 'teutons' && pl.age >= 2) { pl.techs.add('murderHoles'); }
    if (pl.civ === 'ethiopians' && pl.age >= 2) { if (!pl.techs.has('halberdierUp') && !CIVS[pl.civ].disabled.includes('halberdierUp')) this.applyTech(owner, 'halberdierUp'); }
    if (pl.civ === 'vietnamese') { for (const t of ['loom', 'doubleAxe', 'heavyPlow', 'goldMining', 'dryDock']) if (!pl.techs.has(t)) { /* 免费科技在各自建筑可用时仍可瞬间研究，这里只给征兵 */ } if (pl.age >= 2 && !pl.techs.has('conscription')) this.applyTech(owner, 'conscription'); }
    if (pl.civ === 'franks' && pl.age >= 2 && !pl.techs.has('heavyPlow')) this.applyTech(owner, 'heavyPlow');
    this.statsDirty = true;
    this.emit('ageUp', { owner, age: pl.age });
    this.announce(`${pl.name} 进入了${AGE_NAMES[pl.age]}时代！`, owner);
  }
  techAvailableInBuilding(owner: number, b: Building): TechDef[] {
    const pl = this.players[owner]; const def = BUILDINGS[b.type];
    const list: TechDef[] = [];
    const disabledList = pl.disabledUnits || CIVS[pl.civ]?.disabledUnits || [];
    for (const td of Object.values(TECHS)) {
      if (!td.building.includes(b.type)) continue;
      if (pl.age < td.age) continue;
      if (pl.techs.has(td.id)) continue;
      if (!canCivUseTech(pl.civ, td.id)) continue;
      if (td.reqTech && !pl.techs.has(td.reqTech)) continue;
      if (td.reqBuilding && disabledList.includes(td.reqBuilding)) continue;
      if (td.reqBuilding && disabledList.includes(td.upgradeTo || '')) continue;
      if (td.upgradeTo && disabledList.includes(td.upgradeTo)) continue;
      if (td.id === 'husbandry' && pl.civ === 'teutons') continue;
      if (td.id === 'sanctity' && disabledList.includes('monk')) continue;
      if (b.type === 'tc' && td.id === 'loom' && pl.civ === 'vietnamese') { /* 可研 */ }
      if ([...this.buildings.values()].some((bb) => !bb.dead && bb.queue.some((q) => q.kind === 'tech' && q.id === td.id))) continue;
      list.push(td);
    }
    return list;
  }
  trainOptionsInBuilding(owner: number, b: Building): string[] {
    const pl = this.players[owner]; const def = BUILDINGS[b.type]; const out: string[] = [];
    if (!this.requireBuilding(owner, b)) return out;
    let list: string[] = [];
    if (pl.civ === 'mapuche' && b.type === 'archeryRange') list = ['archer', 'skirmisher', 'cavArcher', 'slingerRider', 'handCannoneer'];
    else if (b.type === 'tc') list = ['villager'];
    else if (b.type === 'castle') list = [...CIVS[pl.civ].uu, 'trebuchet'];
    else list = getCivTrains(pl.civ, b.type);
    const disabled = pl.disabledUnits || CIVS[pl.civ]?.disabledUnits || [];
    for (const uid of list) {
      const ud = UNITS[uid]; if (!ud) continue;
      if (disabled.includes(uid)) continue;
      if (uid === 'slingerRider' && pl.civ !== 'mapuche') continue;
      if (uid === 'zhentianlei' && !(pl.civ === 'chinese' && (this.opts.campaignId === 'diaoyu' || this.opts.mapId === 'diaoyu' || this.debugAllowsZtl))) continue;
      if (uid === 'handCannoneer' && !pl.techs.has('chemistry')) continue;
      if (ud.age > pl.age) continue;
      if (ud.civ && ud.civ !== pl.civ) continue;
      if (this.opts.mode === 'campaign' && this.campaignTrainBlocked.includes(uid)) continue;
      // 晋升后的单位不直接出按钮，按钮显示基础兵种
      if (ud.upgradeFrom) continue;
      out.push(uid);
    }
    return out;
  }
  debugAllowsZtl = false;
  requireBuilding(_owner: number, _b: Building) { return true; }

  /* ------------------------------ 市场 ------------------------------ */
  marketFee(owner: number): number { return this.players[owner].civ === 'saracens' ? 0.05 : 0.10; }
  marketTrade(owner: number, bId: number, res: 'W' | 'F' | 'S', buy: boolean, lots = 1): boolean {
    const b = this.buildings.get(bId); const pl = this.players[owner];
    if (!b || b.dead || !b.done || b.type !== 'market' || b.owner !== owner || !pl) return false;
    const fee = this.marketFee(owner);
    for (let i = 0; i < lots; i++) {
      const p = pl.market[res];
      if (buy) {
        const costG = Math.round(p * (1 + fee));
        if (pl.res.G < costG) { if (pl.isHuman) this.emit('error', { text: '黄金不足' }); return i > 0; }
        pl.res.G -= costG; pl.res[res] += 100; pl.market[res] = Math.min(500, p + 3);
        this.emit('trade', { x: b.tx + b.w / 2, z: b.tz + b.h / 2, text: `-${costG}G +100${res}` });
      } else {
        const gainG = Math.round(p * (1 - fee));
        if (pl.res[res] < 100) { if (pl.isHuman) this.emit('error', { text: '资源不足 100' }); return i > 0; }
        pl.res[res] -= 100; pl.res.G += gainG; pl.market[res] = Math.max(20, p - 3);
        this.emit('trade', { x: b.tx + b.w / 2, z: b.tz + b.h / 2, text: `-100${res} +${gainG}G` });
      }
    }
    return true;
  }

/* =====================================================================
   *  单位状态机
   * ===================================================================== */
  packTime(u: Unit, unpack: boolean): number {
    const pl = this.players[u.owner];
    let t = unpack ? 5 : 5;
    if (pl.civ === 'japanese' && pl.techs.has('japaneseG')) t = 1.25;
    if (pl.civ === 'mongols' && pl.techs.has('mongolsG')) t = t / 1.5;
    return t;
  }
  setPathTo(u: Unit, tx: number, tz: number): boolean {
    u.gx = tx; u.gz = tz;
    const mode = this.unitMode(u);
    const p = this.findPath(u.x, u.z, tx, tz, mode);
    if (!p || !p.length) { u.path = []; u.pi = 0; return false; }
    const last = p[p.length - 1];
    if (!this.isWalkableAt(tx, tz, mode)) { u.gx = this.tileX(last); u.gz = this.tileZ(last); }
    u.path = p; u.pi = 0; return true;
  }
  chaseUnit(u: Unit, tu: Unit, dt: number, reach: number): boolean {
    u.stuckT -= dt;
    if (u.stuckT <= 0 || !u.path.length || Math.hypot(u.gx - tu.x, u.gz - tu.z) > 0.9) {
      this.setPathTo(u, tu.x, tu.z); u.stuckT = 0.55;
    }
    return this.stepMove(u, dt, reach);
  }
  resTypeOfNode(type: string): ResKey {
    if (type === 'tree') return 'W'; if (type === 'gold') return 'G'; if (type === 'stone') return 'S'; return 'F';
  }
  gatherRate(u: Unit, type: string): number {
    const pl = this.players[u.owner]; const base = type === 'tree' ? GATHER_RATE.wood : type === 'berry' ? GATHER_RATE.berry : type === 'gold' ? GATHER_RATE.gold : type === 'stone' ? GATHER_RATE.stone : type === 'fish' ? GATHER_RATE.fish : type === 'sheep' ? GATHER_RATE.sheep : type === 'farm' ? GATHER_RATE.farm : GATHER_RATE.hunt;
    let m = 1;
    if (type === 'tree' && pl.techs.has('doubleAxe')) m *= 1.3;
    if ((type === 'gold' || type === 'stone') && pl.techs.has('goldMining')) m *= 1.25;
    if (type === 'stone' && pl.civ === 'poles') m *= 1.5;
    if (type === 'fish' && pl.civ === 'japanese') m *= 1.2;
    if (type === 'sheep' && pl.civ === 'britons') m *= 1.25;
    if ((type === 'boar' || type === 'deer') && pl.civ === 'mongols') m *= 1.4;
    if (type === 'berry' && pl.civ === 'mapuche') m *= 1.25;
    if (type === 'farm' && this.players[pl.team]?.civ === 'chinese') m *= 1.1;
    return base * m;
  }
  findNearbyResource(resType: string, x: number, z: number, maxDist: number): number {
    let best = -1, bestD = maxDist;
    for (const r of this.resources) {
      if (!r.alive || r.amount <= 0) continue;
      if (this.resTypeOfNode(r.type) !== resType) continue;
      if (resType === 'F' && r.type === 'fish') continue;
      if (r.type === 'relic') continue;
      const d = Math.hypot(r.x + 0.5 - x, r.z + 0.5 - z);
      if (d < bestD) { bestD = d; best = r.id; }
    }
    return best;
  }
  gatherSpotFor(u: Unit, rn: ResourceNode): number {
    const mode = this.unitMode(u);
    let best = -1, bestD = 1e9;
    let inRing1 = false;
    for (let dz = -1; dz <= 1 && !inRing1; dz++) for (let dx = -1; dx <= 1 && !inRing1; dx++) { if ((dx || dz) && this.isWalkableTile(rn.x + dx, rn.z + dz, mode)) inRing1 = true; }
    const maxR = inRing1 ? 1 : 3;
    for (let r = 1; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = rn.x + dx, z = rn.z + dz;
        if (!this.isWalkableTile(x, z, mode)) continue;
        if (Math.hypot(x - rn.x, z - rn.z) > 2.2) continue;
        const d = Math.hypot(x + 0.5 - u.x, z + 0.5 - u.z);
        if (d < bestD) { bestD = d; best = this.idx(x, z); }
      }
      if (best >= 0) break;
    }
    if (best < 0 && this.isWalkableTile(rn.x, rn.z, mode)) best = this.idx(rn.x, rn.z);
    return best;
  }
  startDropoff(u: Unit, _resType: string) {
    if (u.carry <= 0.01) { u.state = 'idle'; return; }
    const drop = this.closestDrop(u.owner, u.x, u.z, u.carryType as ResKey);
    if (!drop) { u.state = 'idle'; return; }
    u.state = 'dropoff'; u.targetId = drop.id; u.dropId = drop.id; u.path = []; u.pi = 0; u.stuckT = 0;
  }
  depositCarry(u: Unit, b: Building) {
    const pl = this.players[u.owner];
    const c = u.carry, type = u.carryType as ResKey;
    if (c > 0 && type) {
      this.addRes(u.owner, type, c);
      if (pl.civ === 'vietnamese' && pl.techs.has('vietnameseG') && type === 'W') pl.res.G += c * 0.1;
      this.emit('deposit', { id: u.id, x: b.tx + b.w / 2, z: b.tz + b.h / 2, type, amount: c });
    }
    u.carry = 0; u.carryType = '';
    const farmId = u.farmId;
    if (farmId) {
      const fb = this.buildings.get(farmId);
      if (fb && !fb.dead && fb.farmFood > 0.5) { this.beginGatherFarm(u, fb); return; }
      u.farmId = 0;
    }
    if (u.targetRes >= 0) {
      const rn = this.resources[u.targetRes];
      if (rn && rn.alive) { u.state = 'gather'; u.path = []; u.pi = 0; return; }
    }
    u.state = 'idle'; u.targetId = 0;
  }
  depleteResource(rn: ResourceNode) {
    this.removeResourceTile(rn);
    if (rn.type === 'tree') { const ti = this.idx(rn.x, rn.z); if (this.map.terrain[ti] === 0) this.map.terrain[ti] = 1; }
    this.emit('resGone', { x: rn.x, z: rn.z, kind: rn.type });
    if (rn.type === 'gold' || rn.type === 'stone' || rn.type === 'tree') { /* 固定矿无再生 */ }
  }
  reseedCost(owner: number): number { return this.players[owner].civ === 'teutons' ? 36 : 60; }
  tryReseed(fb: Building, _u?: Unit): boolean {
    if (!fb || fb.dead || !BUILDINGS[fb.type].farm) return false;
    const pl = this.players[fb.owner];
    if (!pl.autoReseed) return false;
    const cost = this.reseedCost(fb.owner);
    if (pl.res.W < cost) return false;
    pl.res.W -= cost;
    let food = this.farmBaseFood(fb.owner);
    // 波兰福尔瓦克：5 格内新 / 复耕农田立即 +10% 食物
    if (pl.civ === 'poles') {
      for (const b of this.buildings.values()) {
        if (b.dead || !b.done || b.owner !== fb.owner || b.type !== 'mill') continue;
        if (Math.hypot(b.tx + b.w / 2 - (fb.tx + fb.w / 2), b.tz + b.h / 2 - (fb.tz + fb.h / 2)) <= 5) { food = Math.round(food * 1.1); break; }
      }
    }
    if (this.players[pl.team]?.civ === 'chinese') food = Math.round(food * 1.1);
    fb.farmFood = food; fb.depleted = false; fb.autoReseed = false;
    this.emit('reseed', { id: fb.id, x: fb.tx + fb.w / 2, z: fb.tz + fb.h / 2 });
    return true;
  }
  findNextFarmOrIdle(u: Unit): boolean {
    let best: Building | null = null, bestD = 14;
    for (const b of this.buildings.values()) {
      if (b.dead || !b.done || b.owner !== u.owner || b.type !== 'farm' || b.depleted || b.farmFood <= 0.5) continue;
      const d = Math.hypot(b.tx + b.w / 2 - u.x, b.tz + b.h / 2 - u.z);
      if (d < bestD) { bestD = d; best = b; }
    }
    if (best) { this.beginGatherFarm(u, best); return true; }
    u.state = 'idle'; return false;
  }
  updateUnit(u: Unit, dt: number) {
    if (u.dead) { u.deathT += dt; return; }
    const def = UNITS[u.type]; if (!def) return;
    u.animT += dt; u.cd -= dt; u.aggroCd -= dt; u.convertCd -= dt;
    if (u.attackAnim > 0) u.attackAnim -= dt;
    if (u.spawnedTick === this.tickCount) u.spawnedTick = this.tickCount - 1;
    if (u.garrisonRef || u.boardRef) return;
    if (u.hero && this.tickCount - u.lastHitTick > 60) {
      const mx = this.getUnitStats(u.owner, u.type).maxHp;
      if (u.hp < mx) u.hp = Math.min(mx, u.hp + HERO_REGEN * dt);
    }
    if (u.state === 'pack') { u.packT -= dt; if (u.packT <= 0) { u.packed = true; if (u.targetId === -2) { u.targetId = 0; u.state = 'move'; this.setPathTo(u, u.gx, u.gz); } else u.state = 'idle'; } return; }
    if (u.state === 'unpack') { u.packT -= dt; if (u.packT <= 0) { u.packed = false; u.state = 'idle'; } return; }
    const st = this.getUnitStats(u.owner, u.type);
    switch (u.state) {
      case 'idle': {
        if (def.id === 'monk' && def.heal) {
          if (u.carriesRelic && u.convertCd <= 0) {
            // 携带圣物：寻找己方修道院
            let mon: Building | null = null, bd = 1e9;
            for (const b of this.buildings.values()) { if (b.dead || !b.done || b.owner !== u.owner || b.type !== 'monastery') continue; const d = Math.hypot(b.tx - u.x, b.tz - u.z); if (d < bd) { bd = d; mon = b; } }
            if (mon) { u.state = 'returnRelic'; u.targetId = mon.id; u.stuckT = 0; return; }
          }
          for (const a of this.units.values()) {
            if (a.dead || a.owner !== u.owner || a.garrisonRef || a.boardRef || a.id === u.id) continue;
            if (a.hp < this.getUnitStats(a.owner, a.type).maxHp && Math.hypot(a.x - u.x, a.z - u.z) < 7) { u.state = 'heal'; u.targetId = a.id; return; }
          }
        }
        if (def.attack > 0 && def.id !== 'villager' && !def.trebuchet && u.stance !== 2 && u.aggroCd <= 0) {
          const range = def.attackType === 'ranged' ? Math.max(3.5, st.los * 0.8) : (u.stance === 0 ? 4.5 : 3.2);
          const t = this.nearestEnemyTarget(u, range);
          if (t) { u.state = 'attack'; u.targetId = t.id; u.stuckT = 0; u.aggroCd = 0.35; }
          else u.aggroCd = 0.3;
        }
        break;
      }
      case 'move': {
        if (this.stepMove(u, dt)) { u.state = 'idle'; u.path = []; }
        break;
      }
      case 'attackMove': {
        if (u.aggroCd <= 0) {
          u.aggroCd = 0.25;
          if (def.attack > 0) {
            const t = this.nearestEnemyTarget(u, Math.max(3.5, Math.min(st.los, 6.5)));
            if (t) { u.state = 'attack'; u.targetId = t.id; u.stuckT = 0; break; }
          }
        }
        if (this.stepMove(u, dt)) { u.state = 'idle'; u.path = []; }
        break;
      }
      case 'patrol': {
        if (u.aggroCd <= 0 && def.attack > 0) {
          u.aggroCd = 0.25; const t = this.nearestEnemyTarget(u, Math.max(3.5, Math.min(st.los, 6)));
          if (t) { u.state = 'attack'; u.targetId = t.id; u.stuckT = 0; break; }
        }
        if (this.stepMove(u, dt)) {
          const nx = Math.abs(u.gx - u.patrolX) < 0.5 && Math.abs(u.gz - u.patrolZ) < 0.5 ? u.homeX : u.patrolX;
          const nz = Math.abs(u.gx - u.patrolX) < 0.5 && Math.abs(u.gz - u.patrolZ) < 0.5 ? u.homeZ : u.patrolZ;
          this.setPathTo(u, nx, nz);
        }
        break;
      }
      case 'attack': this.updateAttackState(u, dt, st); break;
      case 'convert': {
        const tu = this.units.get(u.targetId);
        if (!tu || tu.dead || tu.garrisonRef || tu.boardRef || !this.enemy(u.owner, tu.owner) || tu.hero) { u.state = 'idle'; u.targetId = 0; u.convertTime = 0; break; }
        if (u.convertCd > 0) { u.state = 'idle'; u.targetId = 0; break; }
        const d = Math.hypot(tu.x - u.x, tu.z - u.z);
        if (d > 8.5) { this.chaseUnit(u, tu, dt, 7.2); break; }
        u.path = []; u.facing = Math.atan2(tu.z - u.z, tu.x - u.x);
        const tPl = this.players[tu.owner];
        let need = 9 + (((u.id * 7 + tu.id * 3) % 3) - 1) * 0.9;
        if (tPl.civ === 'teutons') need = 13 + (((u.id + tu.id) % 3) - 1);
        u.convertTime += dt;
        if (u.convertTime >= need) {
          this.convertUnit(tu, u.owner, u);
          u.convertTime = 0; u.convertCd = 4; u.state = 'idle'; u.targetId = 0;
        }
        break;
      }
      case 'heal': {
        const tu = this.units.get(u.targetId);
        if (!tu || tu.dead || tu.garrisonRef || tu.boardRef || tu.owner !== u.owner) { u.state = 'idle'; u.targetId = 0; break; }
        const tmx = this.getUnitStats(tu.owner, tu.type).maxHp;
        if (tu.hp >= tmx) { u.state = 'idle'; u.targetId = 0; break; }
        const d = Math.hypot(tu.x - u.x, tu.z - u.z);
        if (d > 5.5) { this.chaseUnit(u, tu, dt, 4.2); break; }
        u.path = []; u.facing = Math.atan2(tu.z - u.z, tu.x - u.x);
        tu.hp = Math.min(tmx, tu.hp + 2.5 * dt);
        u.fireT += dt; if (u.fireT > 0.4) { u.fireT = 0; this.emit('healFx', { x: tu.x, z: tu.z }); }
        break;
      }
      case 'gather': this.updateGatherState(u, dt, st); break;
      case 'dropoff': {
        let b = this.buildings.get(u.targetId);
        if (!b || b.dead || !b.done || b.owner !== u.owner) {
          b = this.closestDrop(u.owner, u.x, u.z, u.carryType as ResKey);
          if (!b) { u.state = 'idle'; break; }
          u.targetId = b.id; u.dropId = b.id; u.stuckT = 0;
        }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.sendToBuilding(u, b, 0.9); u.stuckT = 0.8; }
        this.stepMove(u, dt, 0.4);
        if (this.distToBuilding(u.x, u.z, b) <= 1.45) this.depositCarry(u, b);
        break;
      }
      case 'build': {
        const b = this.buildings.get(u.targetId);
        if (!b || b.dead) { u.state = 'idle'; u.targetId = 0; break; }
        if (b.done) { u.state = 'idle'; u.targetId = 0; break; }
        if (this.distToBuilding(u.x, u.z, b) <= 1.25) {
          u.path = []; u.facing = Math.atan2(b.tz + b.h / 2 - u.z, b.tx + b.w / 2 - u.x);
          u.attackAnim = 0.35; if (u.animT > 0.5) { u.animT = 0; this.emit('buildFx', { x: u.x, z: u.z }); }
          break;
        }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.sendToBuilding(u, b, 0.55); u.stuckT = 0.9; }
        this.stepMove(u, dt, 0.25);
        break;
      }
      case 'repair': {
        const b = this.buildings.get(u.targetId);
        if (!b || b.dead || !b.done) { u.state = 'idle'; u.targetId = 0; break; }
        const mx = this.getBuildingStats(b.owner, b).maxHp;
        if (b.hp >= mx) { u.state = 'idle'; u.targetId = 0; break; }
        if (this.distToBuilding(u.x, u.z, b) <= 1.3) {
          u.path = []; u.facing = Math.atan2(b.tz + b.h / 2 - u.z, b.tx + b.w / 2 - u.x);
          u.attackAnim = 0.35;
          const defB = BUILDINGS[b.type];
          b.hp = Math.min(mx, b.hp + (mx / (Math.max(10, defB.buildTime) * 1.6)) * dt);
          break;
        }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.sendToBuilding(u, b, 0.6); u.stuckT = 0.9; }
        this.stepMove(u, dt, 0.25);
        break;
      }
      case 'garrison': {
        const b = this.buildings.get(u.targetId);
        if (!b || b.dead) { u.state = 'idle'; u.targetId = 0; break; }
        const cap = BUILDINGS[b.type].garrison || 0;
        if (b.garrison.length >= cap) { u.state = 'idle'; u.targetId = 0; break; }
        if (this.distToBuilding(u.x, u.z, b) <= 1.15) {
          u.garrisonRef = b.id; b.garrison.push(u.id); u.state = 'garrisoned'; u.path = []; u.targetId = 0;
          this.emit('garrison', { id: u.id, b: b.id });
          break;
        }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.sendToBuilding(u, b, 0.55); u.stuckT = 0.9; }
        this.stepMove(u, dt, 0.25);
        break;
      }
      case 'board': {
        const ship = this.units.get(u.targetId);
        if (!ship || ship.dead) { u.state = 'idle'; u.targetId = 0; break; }
        const aboard = this.countAboard(ship.id);
        if (aboard >= this.shipCapacity(ship)) { u.state = 'idle'; u.targetId = 0; break; }
        if (Math.hypot(ship.x - u.x, ship.z - u.z) <= 1.7) { u.boardRef = ship.id; u.state = 'boarded'; u.path = []; u.targetId = 0; break; }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.setPathTo(u, ship.x, ship.z); u.stuckT = 0.6; }
        this.stepMove(u, dt, 1.2);
        break;
      }
      case 'trade': {
        const to = this.buildings.get(u.tradeTo);
        if (!to || to.dead || !to.done) {
          const wants = UNITS[u.type].cls === 'ship' ? 'dock' : 'market';
          const others = [...this.buildings.values()].filter((b) => !b.dead && b.done && b.type === wants && b.id !== u.tradeFrom && (b.owner === u.owner || this.ally(u.owner, b.owner)));
          if (!others.length) { u.state = 'idle'; break; }
          u.tradeTo = others[0].id; u.stuckT = 0;
          break;
        }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.sendToBuilding(u, to, 1.3); u.stuckT = 0.9; }
        this.stepMove(u, dt, 0.5);
        if (this.distToBuilding(u.x, u.z, to) <= 1.9) {
          const from = this.buildings.get(u.tradeFrom);
          if (from && !from.dead) {
            const d = Math.hypot((to.tx + to.w / 2) - (from.tx + from.w / 2), (to.tz + to.h / 2) - (from.tz + from.h / 2));
            const gain = Math.max(8, Math.min(120, Math.round(0.35 * Math.pow(d, 1.15))));
            this.addRes(u.owner, 'G', gain);
            this.emit('gold', { x: u.x, z: u.z, amount: gain, owner: u.owner });
            const tmp = u.tradeFrom; u.tradeFrom = u.tradeTo; u.tradeTo = tmp; u.stuckT = 0; u.path = []; u.pi = 0;
          } else { u.state = 'idle'; }
        }
        break;
      }
      case 'relic': {
        const rn = this.resources[u.targetRes];
        if (!rn || !rn.alive) { u.state = 'idle'; break; }
        const nx = rn.x + 0.5, nz = rn.z + 0.5;
        if (Math.hypot(nx - u.x, nz - u.z) > 1.2) {
          u.stuckT -= dt;
          if (u.stuckT <= 0) { this.setPathTo(u, nx, nz); u.stuckT = 0.8; }
          this.stepMove(u, dt, 0.5);
          break;
        }
        u.dropId = rn.id; u.carriesRelic = true; u.targetRes = -1;
        this.removeResourceTile(rn); this.emit('relicPick', { x: nx, z: nz });
        u.state = 'returnRelic'; u.targetId = 0; u.stuckT = 0;
        break;
      }
      case 'returnRelic': {
        if (!u.carriesRelic) { u.state = 'idle'; break; }
        let b = this.buildings.get(u.targetId);
        if (!b || b.dead || b.owner !== u.owner || b.type !== 'monastery') {
          b = null; let bd = 1e9;
          for (const bb of this.buildings.values()) { if (bb.dead || !bb.done || bb.owner !== u.owner || bb.type !== 'monastery') continue; const d = Math.hypot(bb.tx - u.x, bb.tz - u.z); if (d < bd) { bd = d; b = bb; } }
          if (!b) { u.state = 'idle'; break; }
          u.targetId = b.id; u.stuckT = 0;
        }
        u.stuckT -= dt;
        if (u.stuckT <= 0) { this.sendToBuilding(u, b, 1.0); u.stuckT = 0.9; }
        this.stepMove(u, dt, 0.5);
        if (this.distToBuilding(u.x, u.z, b) <= 1.6) {
          const pl = this.players[u.owner];
          u.carriesRelic = false; b.relicIds.push(u.dropId || 0); u.dropId = 0;
          pl.relics++; pl.stats.relicsCollected++;
          this.announce(`${pl.name} 取得第 ${pl.relics} 件圣物`, u.owner);
          this.emit('relicDeposit', { x: b.tx + b.w / 2, z: b.tz + b.h / 2, owner: u.owner });
          u.state = 'idle'; u.targetId = 0;
        }
        break;
      }
      default: u.state = 'idle';
    }
  }
  countAboard(shipId: number): number {
    let n = 0; for (const u of this.units.values()) if (!u.dead && u.boardRef === shipId) n++; return n;
  }
  updateGatherState(u: Unit, dt: number, _st: UnitStat) {
    const pl = this.players[u.owner];
    const cap = (u.type === 'villager' && pl.techs.has('loom')) ? 12.5 : (u.type === 'fishingShip' ? 15 : 10);
    if (u.carry >= cap - 0.02) { this.startDropoff(u, u.resType); return; }
    if (u.farmId) {
      const fb = this.buildings.get(u.farmId);
      if (!fb || fb.dead) { u.farmId = 0; this.findNextFarmOrIdle(u); return; }
      if (fb.farmFood <= 0.01) { this.depleteFarm(fb, u); if (fb.farmFood <= 0.01) { u.farmId = 0; this.findNextFarmOrIdle(u); } return; }
      const cx = fb.tx + fb.w / 2, cz = fb.tz + fb.h / 2;
      if (Math.max(Math.abs(u.x - cx) - fb.w / 2, Math.abs(u.z - cz) - fb.h / 2) > 0.45) {
        u.stuckT -= dt; if (u.stuckT <= 0) { this.setPathTo(u, cx, cz); u.stuckT = 0.8; }
        this.stepMove(u, dt, 0.6); return;
      }
      u.path = [];
      const rate = this.gatherRate(u, 'farm');
      const take = Math.min(rate * dt, fb.farmFood, cap - u.carry);
      fb.farmFood -= take; u.carry += take; u.carryType = 'F';
      if (fb.farmFood <= 0.01) { fb.farmFood = 0; this.depleteFarm(fb, u); if (fb.farmFood <= 0.01) { u.farmId = 0; this.findNextFarmOrIdle(u); } }
      return;
    }
    let rn = this.resources[u.targetRes];
    if (!rn || !rn.alive) {
      const nxt = this.findNearbyResource(u.resType, u.x, u.z, 10);
      if (nxt < 0) { if (u.carry > 0.02) this.startDropoff(u, u.resType); else { u.state = 'idle'; u.targetId = 0; } return; }
      u.targetRes = nxt; rn = this.resources[nxt]; u.path = []; u.pi = 0; u.stuckT = 0;
    }
    const nx = rn.x + 0.5, nz = rn.z + 0.5;
    const d = Math.hypot(nx - u.x, nz - u.z);
    if (d > 2.35) {
      u.stuckT -= dt;
      if (u.stuckT <= 0 || u.path.length === 0) {
        const spot = this.gatherSpotFor(u, rn);
        if (spot >= 0) this.setPathTo(u, this.tileX(spot), this.tileZ(spot)); else this.setPathTo(u, nx, nz);
        u.stuckT = 1.2;
      }
      const arrived = this.stepMove(u, dt, 0.2);
      if (arrived && Math.hypot(nx - u.x, nz - u.z) > 2.5) u.stuckT = 0;
      return;
    }
    u.path = []; u.facing = Math.atan2(nz - u.z, nx - u.x);
    const rate = this.gatherRate(u, rn.type);
    const take = Math.min(rate * dt, rn.amount, cap - u.carry);
    rn.amount -= take; u.carry += take; u.carryType = this.resTypeOfNode(rn.type);
    if (rn.type === 'boar') {
      u.boarTick = (u.boarTick || 0) - dt;
      if (u.boarTick <= 0) { u.boarTick = 2.4; if (u.hp > 5) { u.hp -= 4; u.lastHitTick = this.tickCount; this.emit('hit', { id: u.id, x: u.x, z: u.z }); if (u.hp <= 0) { this.killUnit(u, -1); return; } } }
    }
    if (rn.amount <= 0.02) {
      this.depleteResource(rn);
      const nxt = this.findNearbyResource(u.resType, u.x, u.z, 10);
      if (nxt >= 0) { u.targetRes = nxt; u.stuckT = 0; u.path = []; }
      else { u.targetRes = -1; if (u.carry > 0.02) this.startDropoff(u, u.resType); else u.state = 'idle'; }
    }
  }
  depleteFarm(fb: Building, u?: Unit) {
    fb.farmFood = 0; fb.depleted = true;
    this.emit('farmDepleted', { id: fb.id, x: fb.tx + fb.w / 2, z: fb.tz + fb.h / 2 });
    if (!this.tryReseed(fb, u)) { /* 留待玩家手动 / 自动复耕（updateBuilding 中处理） */ }
  }

  /* =====================================================================
   *  建筑状态机
   * ===================================================================== */
  updateBuilding(b: Building, dt: number) {
    if (b.dead) return;
    const def = BUILDINGS[b.type]; const pl = this.players[b.owner]; if (!pl) return;
    const bs = this.getBuildingStats(b.owner, b);
    if (b.hp > bs.maxHp) b.hp = bs.maxHp;
    b.fireT += dt; b.smokeT += dt;
    if (def.gate) {
      const target = (b.gateOpen && !b.locked) ? 1 : 0;
      if (b.gateAnim !== target) { const step = dt * 2.2; b.gateAnim += Math.sign(target - b.gateAnim) * Math.min(step, Math.abs(target - b.gateAnim)); }
    }
    if (!b.done) {
      let n = 0;
      for (const u of this.units.values()) {
        if (u.dead || u.state !== 'build' || u.targetId !== b.id || u.owner !== b.owner) continue;
        if (this.distToBuilding(u.x, u.z, b) <= 1.9) n++;
      }
      if (n > 0) {
        b.progress += ((n + 2) / (3 * Math.max(5, def.buildTime))) * dt;
        if (this.cheatAegis(b.owner)) b.progress = 1;
        if (b.progress >= 1) this.completeBuilding(b);
      }
      return;
    }
    b.age = pl.age;
    // 队列
    if (b.queue.length > 0) {
      const q = b.queue[0];
      const sp = this.productionSpeed(b, q);
      q.left -= dt * sp;
      q.progress = 1 - Math.max(0, q.left) / Math.max(0.01, q.total);
      if (q.left <= 0) {
        let ok = true;
        if (q.kind === 'unit') ok = this.spawnFromBuilding(b, this.resolveTrainUnit(b.owner, q.id));
        else if (q.kind === 'tech') this.applyTech(b.owner, q.id);
        else if (q.kind === 'age') this.completeAgeUp(b.owner);
        if (ok) b.queue.shift(); else q.left = 0.4;
      }
    }
    // 箭塔 / 城堡 / 城镇中心射击
    if (bs.attack > 0 && (def.id === 'watchTower' || def.id === 'castle' || def.id === 'tc')) {
      b.attackCd -= dt;
      if (b.attackCd <= 0) {
        const arrows = this.garrisonArrows(b, bs);
        let fired = 0;
        if (arrows > 0) {
          for (let i = 0; i < arrows; i++) {
            const tgt = this.findBuildingTarget(b, bs, i);
            if (!tgt) break;
            this.fireBuildingArrow(b, bs, tgt, i);
            fired++;
          }
        }
        b.attackCd = fired > 0 ? bs.reload : 0.35;
      }
    }
    if (b.bellBoost > 0) {
      b.bellBoost -= dt;
      if (b.bellBoost <= 0) {
        b.bellBoost = 0;
        for (const id of [...b.garrison]) { const u = this.units.get(id); if (u && u.type === 'villager') this.ungarrisonUnit(u, b); }
        this.announce(`${pl.name} 的城镇中心解除警戒`, b.owner);
      }
    }
    if (def.farm && b.depleted && pl.autoReseed) this.tryReseed(b);
    // 世界奇观倒计时
    if (def.wonder && b.owner === pl.id) {
      if (!pl.wonderStarted) { pl.wonderStarted = true; pl.wonderTimer = WONDER_TIME; pl.stats.wondersBuilt++; this.announce(`${pl.name} 建成世界奇观「${CIVS[pl.civ].wonderName}」，开始 ${WONDER_TIME} 秒倒计时！`, pl.id); this.emit('wonder', { owner: pl.id, id: b.id }); }
    }
  }
  garrisonArrows(b: Building, bs: EffBuilding): number {
    const pl = this.players[b.owner]; const units = this.unitsOnGarrison(b.id);
    if (b.type === 'tc') {
      return Math.min(10, units.length) + (b.bellBoost > 0 ? 1 : 0);
    }
    if (b.type === 'watchTower') {
      const shooters = units.filter((u) => UNITS[u.type].attack > 0 && u.type !== 'villager').length;
      const bonus = (pl.civ === 'japanese' && pl.techs.has('japanese_u')) ? 2 : 0;
      return 1 + bonus + Math.min(shooters, 5 + bonus * 2);
    }
    if (b.type === 'castle') {
      const teut = pl.civ === 'teutons' && pl.techs.has('teutonsG');
      const shooters = units.filter((u) => UNITS[u.type].attack > 0 && u.type !== 'villager').length;
      const cap = teut ? 16 : 14;
      return Math.min(cap, 4 + Math.floor(shooters / 2) + (teut ? 1 : 0));
    }
    return 0;
  }
  spawnFromBuilding(b: Building, unitType: string): boolean {
    const def = UNITS[unitType]; if (!def) return true;
    const isShip = def.cls === 'ship';
    if (b.type === 'dock') {
      // 在码头周围找水面格
      let spot = -1, bestD = 1e9;
      for (let dz = -3; dz <= b.h + 2 && spot < 0; dz++) for (let dx = -3; dx <= b.w + 2; dx++) {
        const x = b.tx + dx, z = b.tz + dz;
        if (!this.isWalkableTile(x, z, 'ship')) continue;
        const d = Math.hypot(x - (b.tx + b.w / 2), z - (b.tz + b.h / 2));
        if (d < bestD) { bestD = d; spot = this.idx(x, z); }
      }
      if (spot < 0) return false;
      const u = this.spawnUnit(b.owner, unitType, this.tileX(spot), this.tileZ(spot));
      if (u) { u.homeX = u.x; u.homeZ = u.z; this.applyRally(b, u); this.emit('spawn', { id: u.id, x: u.x, z: u.z }); }
      return !!u;
    }
    // 陆地建筑：环形找可走格
    let spot = -1, bestD = 1e9;
    const isVill = unitType === 'villager';
    for (let r = 1; r <= 6 && spot < 0; r++) {
      for (let dz = -r; dz <= b.h - 1 + r; dz++) for (let dx = -r; dx <= b.w - 1 + r; dx++) {
        if (dx >= 0 && dx < b.w && dz >= 0 && dz < b.h) continue;
        if (dx > 0 && dx < b.w - 1 && dz > 0 && dz < b.h - 1) continue;
        if (Math.max(dx < 0 ? -dx : dx > b.w - 1 ? dx - (b.w - 1) : 0, dz < 0 ? -dz : dz > b.h - 1 ? dz - (b.h - 1) : 0) !== r) continue;
        const x = b.tx + dx, z = b.tz + dz;
        if (!this.isWalkableTile(x, z, 'land')) continue;
        const tx = b.rallyX, tz = b.rallyZ;
        const d = Math.hypot(x + 0.5 - tx, z + 0.5 - tz);
        if (d < bestD) { bestD = d; spot = this.idx(x, z); }
      }
    }
    if (spot < 0) return false;
    const u = this.spawnUnit(b.owner, unitType, this.tileX(spot), this.tileZ(spot));
    if (!u) return false;
    u.homeX = u.x; u.homeZ = u.z;
    this.applyRally(b, u);
    this.emit('spawn', { id: u.id, x: u.x, z: u.z });
    return true;
  }
  applyRally(b: Building, u: Unit) {
    const pl = this.players[b.owner]; const def = UNITS[u.type];
    const hasRally = Math.hypot(b.rallyX - (b.tx + b.w + 1), b.rallyZ - (b.tz + b.h + 1)) > 0.01;
    if (b.rallyRes >= 0 && (u.type === 'villager' || u.type === 'fishingShip')) {
      const rn = this.resources[b.rallyRes];
      if (rn && rn.alive) { this.beginGather(u, b.rallyRes); return; }
    }
    if (pl.civ === 'britons' && false) { /* 团队加成占位 */ }
    if (hasRally) {
      if (def.id === 'villager' && b.rallyRes === -1 && b.type !== 'market' && b.type !== 'dock') { /* 普通集结点 */ }
      this.clearTask(u); u.state = 'move'; this.setPathTo(u, b.rallyX, b.rallyZ);
    }
  }
  completeBuilding(b: Building) {
    if (b.done) { return; }
    b.done = true; b.progress = 1;
    const bs = this.getBuildingStats(b.owner, b);
    b.hp = bs.maxHp;
    for (const u of this.units.values()) {
      if (u.dead || u.state !== 'build' || u.targetId !== b.id) continue;
      if (u.owner === b.owner) { u.state = 'idle'; u.targetId = 0; u.path = []; }
    }
    this.onBuildingCompleted(b, false);
    this.emit('complete', { id: b.id, x: b.tx + b.w / 2, z: b.tz + b.h / 2, owner: b.owner, type: b.type });
    this.map.version++;
  }
  onBuildingCompleted(b: Building, instant: boolean) {
    const pl = this.players[b.owner]; const def = BUILDINGS[b.type];
    if (!pl) return;
    if (!instant) pl.stats.built++;
    if (def.wonder) {
      pl.wonderStarted = true; pl.wonderTimer = WONDER_TIME; pl.stats.wondersBuilt++;
      this.announce(`${pl.name} 建成世界奇观「${CIVS[pl.civ].wonderName}」，开始 ${WONDER_TIME} 秒倒计时！`, pl.id);
      this.emit('wonder', { owner: pl.id, id: b.id });
    }
    if (b.type === 'farm') { /* 已在生成时初始化 */ }
    if (pl.civ === 'mapuche' && b.type === 'castle' && !instant) this.emit('mapucheCastle', { owner: pl.id, x: b.tx + b.w / 2, z: b.tz + b.h / 2 });
    if (b.type === 'monastery' && b.relicIds.length === 0) { /* 无 */ }
  }

push3: number;
autoNightTimer: number;
fogDirty: boolean;
discovered = new Set<number>();
endReason = '';
endOwner = -1;
regicideActive = false;
revealAll = false;
acc = 0;

/* =====================================================================
   *  战斗：攻击状态 / 开火 / 伤害 / 投射物 / 溅射 / 穿透 / 践踏
   * ===================================================================== */
  updateAttackState(u: Unit, dt: number, st: UnitStat) {
    const t = this.getEntity(u.targetId);
    if (!t) { u.state = 'idle'; u.targetId = 0; return; }
    const isB = (t as Building).tx !== undefined;
    const tb = isB ? (t as Building) : null;
    const tu = isB ? null : (t as Unit);
    if ((tb && tb.dead) || (tu && (tu.dead || tu.garrisonRef || tu.boardRef))) { u.state = 'idle'; u.targetId = 0; return; }
    const def = UNITS[u.type];
    if (def.convert) { u.state = 'idle'; return; }
    if (def.trebuchet && u.packed) { u.state = 'unpack'; u.packT = this.packTime(u, true); return; }
    const reach = Math.max(0.9, st.range) + (tb ? 0.55 : 0.30);
    let inRange: boolean;
    if (tb) inRange = this.distToBuilding(u.x, u.z, tb) <= Math.max(0.85, st.range) + 0.78;
    else inRange = Math.hypot(tu.x - u.x, tu.z - u.z) <= reach;
    if (!inRange) {
      u.stuckT -= dt;
      if (tb) {
        if (u.stuckT <= 0) { this.sendToBuilding(u, tb, Math.min(1.4, Math.max(0.6, reach))); u.stuckT = 0.6; }
        this.stepMove(u, dt, 0.15);
      } else this.chaseUnit(u, tu, dt, reach);
      return;
    }
    u.path = []; u.pi = 0;
    if (tb) u.facing = Math.atan2(tb.tz + tb.h / 2 - u.z, tb.tx + tb.w / 2 - u.x);
    else u.facing = Math.atan2(tu.z - u.z, tu.x - u.x);
    if (def.selfDestruct) { this.explodeDemoShip(u, st); return; }
    if (u.cd <= 0) {
      this.fireUnitAttack(u, { kind: tb ? 'building' : 'unit', unit: tu, building: tb }, st);
      u.cd = Math.max(0.25, st.reload);
      u.attackAnim = 0.35;
    }
  }
  isSiegeLine(line: string): boolean { return ['batteringRam', 'heavyRam', 'mangonel', 'onager', 'scorpion', 'heavyScorpion'].includes(line); }
  isDanesSiegeLine(line: string): boolean { return this.isSiegeLine(line) || line === 'trebuchet' || line === 'cannonGalleon' || line === 'galley' || line === 'fireShip' || line === 'demolitionShip'; }
  makePayloadFromUnit(u: Unit, st: UnitStat, tx: number, tz: number): any {
    const def = UNITS[u.type]; const pl = this.players[u.owner];
    let attack = st.attack;
    const isInf = def.cls === 'infantry' || (def.extraClasses || []).includes('infantry');
    if (pl.civ === 'danes' && pl.techs.has('danes_u') && isInf && def.attackType === 'melee') {
      attack = Math.round(attack * (1 + 0.5 * (1 - u.hp / Math.max(1, st.maxHp))));
    }
    const line = def.line || def.id;
    const bonus = st.bonus.map((b) => ({ ...b }));
    if ((def.id === 'batteringRam' || def.id === 'heavyRam') && u.garrisonRef) {
      const gs = this.unitsOnGarrison(u.garrisonRef).filter((x) => (UNITS[x.type].cls === 'infantry') && x.type !== 'villager').length;
      if (gs > 0) bonus.push({ cls: 'building', amount: Math.min(gs, 6) * 10 });
    }
    const rawSplash = def.splash || 0;
    const eth = pl.civ === 'ethiopians' && pl.techs.has('ethiopiansG') && ['mangonel', 'onager', 'scorpion', 'heavyScorpion'].includes(def.id);
    const polesTrample = pl.civ === 'poles' && pl.techs.has('polesG') && def.line === 'scout';
    const mapP = pl.civ === 'mapuche' && pl.techs.has('mapuche_u') && ['slingerRider', 'eliteSlingerRider', 'skirmisher', 'eliteSkirmisher'].includes(def.id);
    return {
      attack, attackType: def.attackType === 'ranged' ? 'ranged' : 'melee', bonus, owner: u.owner, sourceId: u.id, srcFromUnit: true,
      srcX: u.x, srcZ: u.z, srcElev: this.elevAt(u.x, u.z), line, unitType: def.id,
      siegeEng: pl.techs.has('siegeEngineers') && this.isSiegeLine(line),
      danesRage: pl.civ === 'danes' && pl.techs.has('danesG') && this.isDanesSiegeLine(line),
      obuch: def.line === 'obuch', kona: def.line === 'kona', slows: !!(def as any).slows,
      pierceCount: mapP ? 1 : (def.pierceCount || 0),
      pierceRange: mapP ? 1.5 : (def.pierceRange || 0) + (eth ? 0.45 : 0),
      trample: def.trample || (polesTrample ? 0.5 : 0),
      splash: rawSplash + (eth ? 0.45 : 0), splashEnemyOnly: !!def.splashEnemyOnly, friendlyFire: rawSplash > 0 && !def.splashEnemyOnly,
      treb: !!def.trebuchet, britG: pl.civ === 'britons' && pl.techs.has('britonsG') && def.id === 'trebuchet',
      hitChance: def.hitChance || 1, miss: false,
    };
  }
  makePayloadFromBuilding(b: Building, bs: EffBuilding): any {
    const pl = this.players[b.owner];
    const bonus: { cls: ArmorClass; amount: number }[] = [];
    if (b.type === 'castle' && pl.civ === 'persians' && pl.techs.has('persiansG')) bonus.push({ cls: 'siege', amount: 4 });
    return {
      attack: bs.attack, attackType: 'ranged', bonus, owner: b.owner, sourceId: b.id, srcFromUnit: false, srcKind: 'building',
      srcX: b.tx + b.w / 2, srcZ: b.tz + b.h / 2, srcElev: this.elev(b.tx, b.tz), line: 'towerArrow', unitType: 'arrow',
      siegeEng: false, danesRage: false, obuch: false, kona: false, slows: false, pierceCount: 0, pierceRange: 0, trample: 0,
      splash: 0, splashEnemyOnly: false, friendlyFire: false, treb: false, britG: false, hitChance: 1, miss: false,
    };
  }
  calcDamage(p: any, tu: Unit | null, tb: Building | null): number {
    let armor = 0, bonusTotal = 0, tr = 0, az = 0;
    let clsSet: Set<string> | null = null;
    if (tu) {
      const ts = this.getUnitStats(tu.owner, tu.type); clsSet = ts.clsSet;
      const shred = Math.min(10, tu.armorShred || 0);
      armor = p.attackType === 'ranged' ? Math.max(0, ts.pierceArmor - shred) : Math.max(0, ts.meleeArmor - shred);
      tr = this.elevAt(tu.x, tu.z);
    } else if (tb) {
      const bs = this.getBuildingStats(tb.owner, tb);
      armor = p.attackType === 'ranged' ? bs.pierceArmor : bs.meleeArmor;
      az = this.elev(tb.tx, tb.tz);
    }
    if (p.bonus) {
      for (const b of p.bonus) {
        if (b.cls === 'building') { if (tb) bonusTotal += b.amount; }
        else if (tu && clsSet && clsSet.has(b.cls)) bonusTotal += b.amount;
      }
    }
    let bonusPart = bonusTotal;
    if (tb && tb.type === 'castle') {
      const tpl = this.players[tb.owner];
      if (tpl && tpl.civ === 'persians' && tpl.techs.has('persiansG')) bonusPart *= 0.75;
    }
    if (p.kona && tu) {
      const ts = this.getUnitStats(tu.owner, tu.type);
      const miss = Math.max(0, 1 - tu.hp / Math.max(1, ts.maxHp));
      bonusPart += Math.floor(miss * 5) * 2;
    }
    let dmg = p.attack - armor + bonusPart;
    if (tb) {
      if (p.siegeEng) dmg *= 1.2;
      if (p.danesRage) dmg *= 1.4;
    }
    if (tu && p.srcFromUnit) {
      const se = p.srcElev ?? 0;
      if (se > tr) dmg *= 1.25; else if (se < tr) dmg *= 0.75;
    }
    return Math.max(1, Math.round(dmg));
  }
  dealUnitDamage(tu: Unit, dmg: number, p: any) {
    if (tu.dead || tu.garrisonRef) return;
    tu.hp -= dmg; tu.lastHitTick = this.tickCount; tu.lastHitBy = p.owner;
    if (p.obuch) tu.armorShred = Math.min(10, (tu.armorShred || 0) + 1);
    if (p.slows) tu.slowUntil = this.tickCount + 60;
    this.emit('dmg', { id: tu.id, x: tu.x, z: tu.z, amount: dmg, owner: p.owner, kind: p.attackType, src: p.sourceId, srcB: p.srcKind === 'building' });
    if (tu.hp <= 0) { this.killUnit(tu, p.owner, p); return; }
    // 受击反击 / 村民逃跑
    const defT = UNITS[tu.type];
    if (defT.id === 'villager') {
      if (tu.state === 'idle' || tu.state === 'gather') {
        // 逃跑
        const ang = Math.atan2(tu.z - (p.srcZ ?? tu.z), tu.x - (p.srcX ?? tu.x));
        const tx = tu.x + Math.cos(ang) * 3, tz = tu.z + Math.sin(ang) * 3;
        if (this.isWalkableAt(tx, tz, 'land')) { this.clearTask(tu); tu.state = 'move'; this.setPathTo(tu, tx, tz); }
      }
    } else if (tu.state === 'idle' && defT.attack > 0 && !defT.trebuchet && tu.stance !== 2) {
      tu.state = 'attack'; tu.targetId = p.sourceId; tu.stuckT = 0;
    }
  }
  dealBuildingDamage(b: Building, dmg: number, p: any) {
    if (b.dead) return;
    b.hp -= dmg; b.lastHitTick = this.tickCount;
    this.emit('dmgB', { id: b.id, x: b.tx + b.w / 2, z: b.tz + b.h / 2, amount: dmg, owner: p?.owner ?? -1, kind: p?.attackType || 'melee' });
    if (b.hp <= 0) this.destroyBuilding(b, p?.owner ?? -1, p);
  }
  killUnit(u: Unit, killerOwner: number, p?: any, silent = false) {
    if (u.dead) return;
    u.dead = true; u.deathT = 0; u.hp = 0; u.state = 'dead';
    const def = UNITS[u.type];
    // 驻军 / 运输船
    if (u.garrisonRef) { const b = this.buildings.get(u.garrisonRef); if (b) b.garrison = b.garrison.filter((x) => x !== u.id); u.garrisonRef = 0; }
    if (u.boardRef) { u.boardRef = 0; }
    // 圣物掉落
    if (u.carriesRelic) {
      u.carriesRelic = false;
      const spot = this.findNearestFreeLandTile(Math.floor(u.x), Math.floor(u.z), 4);
      if (spot >= 0) { const x = spot % this.map.w, z = Math.floor(spot / this.map.w); const rn = this.addResource('relic', x, z, 1); if (rn) this.emit('relicDrop', { x, z, id: rn.id }); }
    }
    const killer = killerOwner >= 0 ? this.players[killerOwner] : null;
    if (killer && this.enemy(killerOwner, u.owner)) {
      killer.stats.kills++;
      if (p && p.srcFromUnit) {
        if ((p.srcElev ?? 0) > this.elevAt(u.x, u.z)) killer.stats.highGroundKills++;
        const src = this.units.get(p.sourceId);
        if (src && !src.dead && killer.civ === 'mapuche' && (def.cls === 'cavalry')) killer.res.G += 3;
      }
      if (u.wasConverted && u.originalOwner === killerOwner) killer.stats.convertedKills++;
      if (this.opts.mode === 'regicide' && u.type === 'king') { /* 弑君 */ }
      if (killer.civ === 'danes' && false) {}
    }
    const owner = this.players[u.owner];
    if (owner) owner.stats.losses++;
    if (!silent) this.emit('death', { id: u.id, x: u.x, z: u.z, owner: u.owner, type: u.type, hero: !!def.hero, killer: killerOwner });
  }
  destroyBuilding(b: Building, attackerOwner: number, p?: any, silent = false) {
    if (b.dead) return;
    b.dead = true; b.deathT = 0; b.hp = 0; b.gateOpen = true;
    const def = BUILDINGS[b.type]; const pl = this.players[b.owner];
    for (const ti of b.blockedTiles) { if (this.map.bldAt[ti] === b.id) this.map.bldAt[ti] = -1; if (this.map.terrain[ti] !== 4 && this.map.terrain[ti] !== 5 && this.map.terrain[ti] !== 6) this.map.terrain[ti] = 1; }
    this.map.version++;
    // 驻军阵亡
    for (const uid of [...b.garrison]) { const u = this.units.get(uid); if (u && !u.dead) { u.garrisonRef = 0; this.killUnit(u, attackerOwner, undefined, true); } }
    b.garrison = [];
    // 圣物散落
    if (b.relicIds && b.relicIds.length) {
      for (const rid of b.relicIds) {
        const cx = Math.floor(b.tx + b.w / 2), cz = Math.floor(b.tz + b.h / 2);
        const spot = this.findNearestFreeLandTile(cx, cz, 5);
        if (spot >= 0) this.addResource('relic', spot % this.map.w, Math.floor(spot / this.map.w), 1);
      }
      if (pl) { pl.relics = Math.max(0, pl.relics - b.relicIds.length); if (pl.relics === 0) pl.relicTimer = 0; }
      b.relicIds = [];
    }
    // 奇观
    if (def.wonder && pl) {
      let other = false; for (const bb of this.buildings.values()) if (!bb.dead && bb !== b && bb.owner === pl.id && bb.type === 'wonder' && bb.done) { other = true; break; }
      if (!other) { pl.wonderStarted = false; pl.wonderTimer = 0; }
    }
    // 正在施工 / 采集的单位回到空闲
    for (const u of this.units.values()) { if (u.dead) continue; if (u.targetId === b.id && ['build', 'repair', 'trade', 'dropoff', 'returnRelic', 'garrison'].includes(u.state)) { u.state = 'idle'; u.targetId = 0; u.path = []; } if (u.farmId === b.id) { u.farmId = 0; u.state = 'idle'; } }
    // 攻击者收益与统计
    const attacker = attackerOwner >= 0 ? this.players[attackerOwner] : null;
    if (attacker && pl && this.enemy(attackerOwner, b.owner)) {
      if (b.type === 'castle') {
        attacker.stats.castlesDestroyed++;
        if (p && p.unitType === 'cannonGalleon') attacker.stats.cannonCastlesDestroyed++;
      }
      if (attacker.civ === 'danes') {
        const c = buildingCost(def, pl.civ); let gained = 0;
        for (const k of RES_KEYS) { const amt = Math.round((c[k] || 0) * 0.25); attacker.res[k] += amt; gained += amt; }
        if (gained > 0) this.emit('loot', { owner: attackerOwner, x: b.tx + b.w / 2, z: b.tz + b.h / 2, amount: gained });
      }
    }
    if (!silent) {
      if (def.wonder) this.announce(`${pl ? pl.name : ''} 的世界奇观被摧毁！`, b.owner);
      else if (b.type === 'tc') this.announce(`${pl ? pl.name : ''} 的城镇中心被摧毁！`, b.owner);
      this.emit('destroy', { id: b.id, x: b.tx + b.w / 2, z: b.tz + b.h / 2, type: b.type, owner: b.owner, by: attackerOwner, w: b.w, h: b.h });
    }
  }
  findNearestFreeLandTile(tx: number, tz: number, maxR: number): number {
    const w = this.map.w, h = this.map.h;
    for (let r = 0; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = tx + dx, z = tz + dz; if (x < 1 || z < 1 || x >= w - 1 || z >= h - 1) continue;
        const i = this.idx(x, z); if (this.map.bldAt[i] >= 0 || this.map.resAt[i] >= 0) continue;
        const t = this.map.terrain[i]; if (t === 4 || t === 5 || t === 6) continue;
        return i;
      }
    }
    return -1;
  }
  convertUnit(tu: Unit, newOwner: number, monk: Unit) {
    const oldOwner = tu.owner; const oldPl = this.players[oldOwner]; const newPl = this.players[newOwner];
    tu.wasConverted = true; tu.originalOwner = tu.originalOwner !== undefined ? tu.originalOwner : oldOwner;
    tu.owner = newOwner; tu.state = 'idle'; tu.targetId = 0; tu.targetRes = -1; tu.path = []; tu.pi = 0; tu.convertTarget = 0; tu.convertTime = 0; tu.carry = 0; tu.carryType = ''; tu.slowUntil = 0; tu.armorShred = 0;
    if (tu.type === 'monk' && tu.carriesRelic) {
      tu.carriesRelic = false; const spot = this.findNearestFreeLandTile(Math.floor(tu.x), Math.floor(tu.z), 4);
      if (spot >= 0) this.addResource('relic', spot % this.map.w, Math.floor(spot / this.map.w), 1);
    }
    if (tu.type === 'monk') { tu.cd = 1.5; }
    this.emit('convert', { id: tu.id, x: tu.x, z: tu.z, from: oldOwner, to: newOwner, type: tu.type });
    this.announce(`${newPl.name} 招降了 ${oldPl.name} 的 ${UNITS[tu.type].name}！`, newOwner);
    if (monk && (UNITS[tu.type].cls === 'cavalry')) this.emit('wololo', { owner: newOwner, type: tu.type });
  }
  explodeDemoShip(u: Unit, st: UnitStat) {
    const def = UNITS[u.type]; const R = def.splash || 2.5;
    const p: any = this.makePayloadFromUnit(u, st, u.x, u.z);
    p.splash = R; p.splashEnemyOnly = true;
    for (const o of this.units.values()) {
      if (o.dead || o.garrisonRef || o.boardRef || !this.enemy(u.owner, o.owner)) continue;
      if (Math.hypot(o.x - u.x, o.z - u.z) <= R) { const d = this.calcDamage(p, o, null); this.dealUnitDamage(o, d, p); }
    }
    for (const b of this.buildings.values()) {
      if (b.dead || !this.enemy(u.owner, b.owner)) continue;
      const dx = Math.max(b.tx - u.x, 0, u.x - (b.tx + b.w)), dz = Math.max(b.tz - u.z, 0, u.z - (b.tz + b.h));
      if (Math.hypot(dx, dz) <= R) this.dealBuildingDamage(b, this.calcDamage(p, null, b), p);
    }
    this.emit('explode', { x: u.x, z: u.z, r: R, owner: u.owner });
    this.killUnit(u, -1);
  }
  fireUnitAttack(u: Unit, target: { kind: 'unit' | 'building'; unit?: Unit; building?: Building }, st: UnitStat) {
    const def = UNITS[u.type]; const pl = this.players[u.owner];
    const tu = target.unit || null; const tb = target.building || null;
    const tx = tb ? tb.tx + tb.w / 2 : tu.x, tz = tb ? tb.tz + tb.h / 2 : tu.z;
    const p = this.makePayloadFromUnit(u, st, tx, tz);
    // 近战（无射程 / 近战射程 > 1.5 的掷斧、马穆鲁克除外）
    if (def.attackType === 'melee' && def.range <= 1.5 && !def.splash) {
      if (tu) {
        const dmg = this.calcDamage(p, tu, null);
        this.dealUnitDamage(tu, dmg, p);
        if (def.slows) tu.slowUntil = this.tickCount + 60;
        if (p.trample) this.trampleAt(tu, p, dmg);
        if (p.pierceCount) this.pierceFrom(tu, p, dmg);
      } else if (tb) {
        const dmg = this.calcDamage(p, null, tb);
        this.dealBuildingDamage(tb, dmg, p);
      }
      this.emit('melee', { id: u.id, x: u.x, z: u.z, tx, tz, type: u.type, owner: u.owner });
      return;
    }
    // 远程 / 抛射
    const dist = Math.hypot(tx - u.x, tz - u.z);
    const elevDiff = this.elevAt(u.x, u.z) - (tb ? this.elev(tb.tx, tb.tz) : this.elevAt(tu.x, tu.z));
    const sy = 0.6 + this.elevAt(u.x, u.z) * 0.35;
    const ty = 0.5 + (tb ? 0.6 * Math.min(6, Math.floor(tb.w * tb.h / 2)) : this.elevAt(tu.x, tu.z) * 0.35);
    if (def.id === 'mangonel' || def.id === 'onager') {
      let ex = tx, ez = tz;
      if (!tb) { const sp = this.unitSpeedNow(tu); ex = tu.x + Math.cos(tu.facing) * sp * 0.8; ez = tu.z + Math.sin(tu.facing) * sp * 0.8; }
      const dur = Math.max(0.4, dist / 4.2);
      this.addProjectile(u.owner, 'stone', u.x, sy, u.z, ex, 0.4, ez, dur, p, 0, 'ground', 0, false, 2.6);
      this.emit('siegeShot', { x: u.x, z: u.z, owner: u.owner });
      return;
    }
    if (def.trebuchet) {
      const ex = tx, ez = tz; const dur = Math.max(0.5, dist / 5.5);
      this.projectiles.push({ id: this.nextId++, owner: u.owner, kind: 'treb', x: u.x, y: sy, z: u.z, sx: u.x, sy, sz: u.z, ex, ey: ty, ez, t: 0, dur, targetId: tb ? tb.id : 0, targetRes: -1, homing: false, target: tb ? 'building' : 'ground', payload: p, trailT: 0 });
      this.emit('trebShot', { x: u.x, z: u.z, owner: u.owner });
      return;
    }
    if (def.id === 'cannonGalleon') {
      let ex = tx, ez = tz; const dur = Math.max(0.5, dist / 6.0);
      this.projectiles.push({ id: this.nextId++, owner: u.owner, kind: 'cannon', x: u.x, y: sy, z: u.z, sx: u.x, sy, sz: u.z, ex, ey: ty, ez, t: 0, dur, targetId: tb ? tb.id : 0, targetRes: -1, homing: false, target: tb ? 'building' : 'ground', payload: p, trailT: 0 });
      return;
    }
    if (def.id === 'handCannoneer') {
      let ex = tx, ez = tz; const miss = Math.random() > (def.hitChance || 0.65);
      if (miss) { p.miss = true; ex += (Math.random() - 0.5) * 2.4; ez += (Math.random() - 0.5) * 2.4; }
      const dur = Math.max(0.08, dist / 14);
      this.projectiles.push({ id: this.nextId++, owner: u.owner, kind: 'bullet', x: u.x, y: sy, z: u.z, sx: u.x, sy, sz: u.z, ex, ey: ty, ez, t: 0, dur, targetId: tu && !miss ? tu.id : 0, targetRes: -1, homing: !miss, target: tu && !miss ? 'unit' : 'ground', payload: p, trailT: 0 });
      this.emit('gunShot', { x: u.x, z: u.z, owner: u.owner });
      return;
    }
    if (def.id === 'zhentianlei') {
      let ex = tx, ez = tz; if (!tb) { const sp = this.unitSpeedNow(tu); ex = tu.x + Math.cos(tu.facing) * sp * 0.7; ez = tu.z + Math.sin(tu.facing) * sp * 0.7; }
      const dur = Math.max(0.35, dist / 5);
      this.projectiles.push({ id: this.nextId++, owner: u.owner, kind: 'bomb', x: u.x, y: sy, z: u.z, sx: u.x, sy, sz: u.z, ex, ey: 0.4, ez, t: 0, dur, targetId: 0, targetRes: -1, homing: false, target: 'ground', payload: p, trailT: 0 });
      return;
    }
    if (def.id === 'fireShip' || def.id === 'fastFireShip') {
      const miss = Math.random() > 0.85;
      const dur = Math.max(0.12, dist / 3.2);
      this.projectiles.push({ id: this.nextId++, owner: u.owner, kind: 'fire', x: u.x, y: 0.6, z: u.z, sx: u.x, sy: 0.6, sz: u.z, ex: tx, ey: ty, ez: tz, t: 0, dur, targetId: tu && !miss ? tu.id : 0, targetRes: -1, homing: !miss, target: tu && !miss ? 'unit' : 'ground', payload: p, trailT: 0 });
      return;
    }
    // 箭矢 / 掷斧 / 投索
    const isShip = def.cls === 'ship';
    const speed = isShip ? 7.5 : 8.5;
    const kind = def.line === 'throwingAxeman' ? 'axe' : 'arrow';
    const plBallistics = pl.techs.has('ballistics');
    const fireMain = (dx: number, dz: number, homing: boolean, miss: boolean, targetUnitId: number, extra = 0) => {
      const ex = dx, ez = dz; const dd = Math.hypot(ex - u.x, ez - u.z); const dur = Math.max(0.1, dd / speed);
      const pp = extra > 0 ? { ...p, bonus: [], extra } : p;
      this.projectiles.push({ id: this.nextId++, owner: u.owner, kind, x: u.x, y: sy, z: u.z, sx: u.x, sy, sz: u.z, ex, ey: ty, ez, t: 0, dur, targetId: targetUnitId, targetRes: -1, homing, target: homing ? 'unit' : 'ground', payload: pp, trailT: 0 });
    };
    let missed = def.hitChance ? Math.random() > def.hitChance : false;
    let ex = tx, ez = tz, homing = false, tgtId = 0;
    if (tu) {
      if (missed) { ex += (Math.random() - 0.5) * 2.2; ez += (Math.random() - 0.5) * 2.2; p.miss = true; }
      else if (plBallistics) {
        // 弹道学：按目标速度解算提前量
        const sp = this.unitSpeedNow(tu); const dur0 = Math.max(0.1, dist / speed);
        const moving = ['move', 'attackMove', 'patrol', 'attack', 'gather', 'dropoff', 'build', 'trade', 'garrison', 'board'].includes(tu.state);
        if (moving) { ex = tu.x + Math.cos(tu.facing) * sp * dur0 * 0.85; ez = tu.z + Math.sin(tu.facing) * sp * dur0 * 0.85; }
        homing = true; tgtId = tu.id;
      } else {
        // 无弹道学：瞄准当前位置，落点判定
        homing = false; tgtId = 0;
      }
    }
    fireMain(ex, ez, homing, missed, tgtId);
    if (def.line === 'chuKoNu') {
      const n = def.id === 'eliteChuKoNu' ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const jx = (tu ? tu.x : tx) + (Math.random() - 0.5) * 0.9, jz = (tu ? tu.z : tz) + (Math.random() - 0.5) * 0.9;
        fireMain(jx, jz, false, false, 0, 3);
      }
    }
    if (def.line === 'slingerRider' || def.line === 'skirmisher') {
      // 投索 / 掷矛仅单发
    }
  }
  addProjectile(owner: number, kind: string, sx: number, sy: number, sz: number, ex: number, ey: number, ez: number, dur: number, payload: any, targetId: number, target: Projectile['target'], targetRes: number, homing: boolean, arc = 1.6) {
    payload.arc = arc;
    this.projectiles.push({ id: this.nextId++, owner, kind, x: sx, y: sy, z: sz, sx, sy, sz, ex, ey, ez, t: 0, dur, targetId, targetRes, homing, target, payload, trailT: 0 });
  }
  fireBuildingArrow(b: Building, bs: EffBuilding, tgt: { unit?: Unit; building?: Building }, idx: number) {
    const p = this.makePayloadFromBuilding(b, bs);
    const cx = b.tx + b.w / 2, cz = b.tz + b.h / 2;
    const sy = 2.0 + Math.min(b.w, b.h) * 0.35 + this.elev(b.tx, b.tz) * 0.3;
    if (tgt.unit) {
      const tu = tgt.unit; const lead = 0.35;
      const dur = Math.max(0.15, Math.hypot(tu.x - cx, tu.z - cz) / 7.2);
      let ex = tu.x, ez = tu.z;
      const pl = this.players[b.owner];
      if (pl.techs.has('ballistics')) { const sp = this.unitSpeedNow(tu); ex += Math.cos(tu.facing) * sp * (dur + lead) * 0.8; ez += Math.sin(tu.facing) * sp * (dur + lead) * 0.8; }
      this.projectiles.push({ id: this.nextId++, owner: b.owner, kind: 'arrow', x: cx, y: sy, z: cz, sx: cx, sy, sz: cz, ex, ey: 0.6, ez, t: 0, dur, targetId: tu.id, targetRes: -1, homing: true, target: 'unit', payload: p, trailT: 0 });
    } else if (tgt.building) {
      const tb = tgt.building; const ex = tb.tx + (0.2 + 0.6 * ((idx * 37) % 10) / 10) * tb.w, ez = tb.tz + (0.2 + 0.6 * ((idx * 53) % 10) / 10) * tb.h;
      const dur = Math.max(0.15, Math.hypot(ex - cx, ez - cz) / 7.2);
      this.projectiles.push({ id: this.nextId++, owner: b.owner, kind: 'arrow', x: cx, y: sy, z: cz, sx: cx, sy, sz: cz, ex, ey: 0.6, ez, t: 0, dur, targetId: tb.id, targetRes: -1, homing: true, target: 'building', payload: p, trailT: 0 });
    }
  }
  findBuildingTarget(b: Building, bs: EffBuilding, idx: number): { unit?: Unit; building?: Building } | null {
    const list: { unit?: Unit; building?: Building; d: number }[] = [];
    for (const u of this.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || !this.enemy(b.owner, u.owner)) continue;
      const d = this.distToBuilding(u.x, u.z, b);
      if (d <= bs.range + 0.2 && d >= bs.minRange - 0.2 && d > 0.01) list.push({ unit: u, d });
    }
    if (list.length) { list.sort((a, c) => a.d - c.d); return { unit: list[Math.min(idx, list.length - 1)].unit }; }
    for (const o of this.buildings.values()) {
      if (o.dead || o === b || !this.enemy(b.owner, o.owner)) continue;
      const cx = o.tx + o.w / 2, cz = o.tz + o.h / 2;
      const d = Math.max(0, Math.hypot(cx - (b.tx + b.w / 2), cz - (b.tz + b.h / 2)) - Math.max(o.w, o.h) / 2);
      if (d <= bs.range) list.push({ building: o, d });
    }
    if (list.length) { list.sort((a, c) => a.d - c.d); return { building: list[Math.min(idx, list.length - 1)].building }; }
    return null;
  }
  updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      p.t += dt;
      const frac = Math.min(1, p.t / p.dur);
      if (p.homing) {
        if (p.target === 'unit') { const tu = this.units.get(p.targetId); if (tu && !tu.dead && !tu.garrisonRef && !tu.boardRef) { p.ex = tu.x; p.ez = tu.z; } }
        else if (p.target === 'building') { const tb = this.buildings.get(p.targetId); if (tb && !tb.dead) { p.ex = tb.tx + tb.w / 2; p.ez = tb.tz + tb.h / 2; } }
      }
      const distNow = Math.hypot(p.ex - p.sx, p.ez - p.sz);
      const rem = 1 - frac;
      // 跟踪弹道：起始段沿直线追，越接近目标越贴合（避免超远距离直线追踪不自然）
      p.x = p.sx + (p.ex - p.sx) * frac; p.z = p.sz + (p.ez - p.sz) * frac;
      const arc = p.payload?.arc ?? (p.kind === 'arrow' ? 1.0 : 2.2);
      const baseY = p.sy + (p.ey - p.sy) * frac;
      p.y = baseY + Math.sin(frac * Math.PI) * Math.min(arc, 0.6 + distNow * 0.09) + (p.kind === 'arrow' ? 0 : Math.sin(frac * Math.PI) * arc * 0.5);
      p.trailT += dt;
      if (p.t >= p.dur) {
        (p as any).done = true;
        this.resolveProjectile(p);
      }
    }
    if (this.projectiles.length) this.projectiles = this.projectiles.filter((p) => !(p as any).done);
  }
  resolveProjectile(p: Projectile) {
    const pay = p.payload; const kind = p.kind;
    if (p.homing && p.target === 'unit') {
      const tu = this.units.get(p.targetId);
      if (tu && !tu.dead && !tu.garrisonRef && !tu.boardRef) {
        if (pay.extra) {
          const ts = this.getUnitStats(tu.owner, tu.type); const d = Math.max(1, pay.extra - (pay.attackType === 'ranged' ? ts.pierceArmor : ts.meleeArmor));
          this.dealUnitDamage(tu, d, pay); return;
        }
        const dmg = this.calcDamage(pay, tu, null);
        this.dealUnitDamage(tu, dmg, pay);
        if (pay.pierceCount) this.pierceFrom(tu, pay, dmg);
        if (pay.trample) this.trampleAt(tu, pay, dmg);
      } else if (kind === 'stone' || kind === 'bomb') {
        this.splashAt(p.ex, p.ez, pay);
      }
      return;
    }
    if (p.homing && p.target === 'building') {
      const tb = this.buildings.get(p.targetId);
      if (tb && !tb.dead) this.dealBuildingDamage(tb, this.calcDamage(pay, null, tb), pay);
      return;
    }
    switch (kind) {
      case 'stone': case 'bomb': this.splashAt(p.ex, p.ez, pay); break;
      case 'treb': this.trebImpact(p); break;
      case 'cannon': {
        const tb = this.nearestEnemyBuilding(p.ex, p.ez, pay.owner, 1.3);
        if (tb) this.dealBuildingDamage(tb, this.calcDamage(pay, null, tb), pay);
        this.splashAt(p.ex, p.ez, { ...pay, splash: 0.7, splashEnemyOnly: true, friendlyFire: false });
        this.emit('cannonHit', { x: p.ex, z: p.ez });
        break;
      }
      default: {
        if (pay.miss) { this.emit('miss', { x: p.ex, z: p.ez }); break; }
        if (pay.extra) {
          // 副箭落空判定：范围内最近敌人
          const tu = this.findEnemyUnitNear(p.ex, p.ez, pay.owner, 0.9);
          if (tu) { const ts = this.getUnitStats(tu.owner, tu.type); const d = Math.max(1, pay.extra - ts.pierceArmor); this.dealUnitDamage(tu, d, pay); }
          break;
        }
        const tu = this.findEnemyUnitNear(p.ex, p.ez, pay.owner, 0.78);
        if (tu) {
          const dmg = this.calcDamage(pay, tu, null);
          this.dealUnitDamage(tu, dmg, pay);
          if (pay.pierceCount) this.pierceFrom(tu, pay, dmg);
          if (pay.trample) this.trampleAt(tu, pay, dmg);
        }
        break;
      }
    }
  }
  findEnemyUnitNear(x: number, z: number, owner: number, radius: number): Unit | null {
    let best: Unit | null = null, bd = radius;
    for (const u of this.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || !this.enemy(owner, u.owner)) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d <= bd) { bd = d; best = u; }
    }
    return best;
  }
  nearestEnemyBuilding(x: number, z: number, owner: number, radius: number): Building | null {
    let best: Building | null = null, bd = radius;
    for (const b of this.buildings.values()) {
      if (b.dead || !this.enemy(owner, b.owner)) continue;
      const dx = Math.max(b.tx - x, 0, x - (b.tx + b.w)), dz = Math.max(b.tz - z, 0, z - (b.tz + b.h));
      const d = Math.hypot(dx, dz); if (d <= bd) { bd = d; best = b; }
    }
    return best;
  }
  splashAt(x: number, z: number, pay: any) {
    const R = pay.splash || 0; if (R <= 0) return;
    const enemyOnly = !!pay.splashEnemyOnly;
    const hit: Unit[] = [];
    for (const u of this.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || u.id === pay.sourceId) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d > R) continue;
      const isEnemy = this.enemy(pay.owner, u.owner);
      if (enemyOnly && !isEnemy) continue;
      if (!enemyOnly && !pay.friendlyFire && !isEnemy) continue;
      hit.push(u);
    }
    for (const u of hit) {
      const d = this.calcDamage(pay, u, null);
      this.dealUnitDamage(u, d, pay);
      if (pay.slows) u.slowUntil = this.tickCount + 60;
    }
    // 建筑（仅敌意溅射 / 震天雷 / 爆破船）
    if (enemyOnly) {
      for (const b of this.buildings.values()) {
        if (b.dead || !this.enemy(pay.owner, b.owner)) continue;
        const dx = Math.max(b.tx - x, 0, x - (b.tx + b.w)), dz = Math.max(b.tz - z, 0, z - (b.tz + b.h));
        if (Math.hypot(dx, dz) <= Math.max(0.6, R * 0.8)) this.dealBuildingDamage(b, Math.max(1, Math.round(this.calcDamage(pay, null, b) * 0.5)), pay);
      }
    }
    // 投石车可砸树开路
    if (!enemyOnly && pay.friendlyFire && (pay.unitType === 'mangonel' || pay.unitType === 'onager')) {
      for (const rn of this.resources) {
        if (!rn.alive || rn.type !== 'tree') continue;
        if (Math.hypot(rn.x + 0.5 - x, rn.z + 0.5 - z) <= R * 0.8) { this.depleteResource(rn); this.emit('treeDown', { x: rn.x, z: rn.z }); }
      }
      this.map.version++;
    }
    this.emit('splash', { x, z, r: R, owner: pay.owner });
  }
  trebImpact(p: Projectile) {
    const pay = p.payload;
    // 建筑：落点 1 格内最近敌方建筑
    const tb = this.nearestEnemyBuilding(p.ex, p.ez, pay.owner, 1.25);
    if (tb) this.dealBuildingDamage(tb, this.calcDamage(pay, null, tb), pay);
    const units: { u: Unit; d: number }[] = [];
    for (const u of this.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || !this.enemy(pay.owner, u.owner)) continue;
      const d = Math.hypot(u.x - p.ex, u.z - p.ez);
      if (d <= (pay.britG ? 0.9 : 0.65)) units.push({ u, d });
    }
    if (pay.britG) {
      for (const it of units) { this.dealUnitDamage(it.u, this.calcDamage(pay, it.u, null), pay); }
    } else if (units.length) {
      units.sort((a, b) => a.d - b.d);
      if (Math.random() < 0.45 + (tb ? 0 : 0.15)) this.dealUnitDamage(units[0].u, this.calcDamage(pay, units[0].u, null), pay);
    }
    this.emit('trebImpact', { x: p.ex, z: p.ez, r: pay.britG ? 0.9 : 0.65, owner: pay.owner });
  }
  pierceFrom(target: Unit, pay: any, dmg: number) {
    const dx = target.x - pay.srcX, dz = target.z - pay.srcZ; const dl = Math.hypot(dx, dz) || 1;
    const ux = dx / dl, uz = dz / dl; const R = pay.pierceRange || 2.5;
    const list: { u: Unit; t: number }[] = [];
    for (const o of this.units.values()) {
      if (o.dead || o.garrisonRef || o.boardRef || o.id === target.id || !this.enemy(pay.owner, o.owner)) continue;
      const rx = o.x - target.x, rz = o.z - target.z; const along = rx * ux + rz * uz;
      if (along <= 0.05 || along > R) continue;
      const perp = Math.abs(rx * uz - rz * ux);
      if (perp > 0.75) continue;
      list.push({ u: o, t: along });
    }
    list.sort((a, b) => a.t - b.t);
    for (const it of list.slice(0, pay.pierceCount)) {
      const d = Math.max(1, Math.round(this.calcDamage(pay, it.u, null) * 0.5));
      this.dealUnitDamage(it.u, d, pay);
    }
  }
  trampleAt(target: Unit, pay: any, dmg: number) {
    const R = pay.trample || 0.5;
    for (const o of this.units.values()) {
      if (o.dead || o.garrisonRef || o.boardRef || o.id === target.id || !this.enemy(pay.owner, o.owner)) continue;
      if (Math.hypot(o.x - target.x, o.z - target.z) > R) continue;
      this.dealUnitDamage(o, Math.max(1, Math.round(dmg * 0.5)), pay);
    }
  }

  /* =====================================================================
   *  时间步进 / 昼夜 / 迷雾 / 胜负
   * ===================================================================== */
  setNight(v: boolean, instant = false) {
    this.night = v;
    if (instant) { this.nightFactor = v ? 1 : 0; this.fogDirty = true; }
    this.emit('night', { night: v });
  }
  updateNight(dt: number) {
    if (this.dayNightCycle) {
      this.dayNightT += dt;
      if (this.dayNightT >= 270) this.dayNightT -= 270;
      const wantNight = this.dayNightT >= 180;
      if (wantNight !== this.night) { this.night = wantNight; this.emit('night', { night: wantNight, auto: true }); }
    }
    const target = this.night ? 1 : 0;
    if (this.nightFactor !== target) {
      const step = dt / 2.5;
      this.nightFactor += Math.sign(target - this.nightFactor) * Math.min(step, Math.abs(target - this.nightFactor));
      this.fogDirty = true;
    }
  }
  slowNightProgress(): number { return this.dayNightCycle ? this.dayNightT : 0; }
  updateFog(force = false) {
    if (!this.fogForHuman || (!force && !this.fogDirty && this.tickCount % 5 !== 0)) return;
    const w = this.map.w, h = this.map.h, vis = this.fogForHuman, ex = this.exploredForHuman;
    vis.fill(0);
    if (this.revealAll) { vis.fill(2); ex.fill(1); }
    else {
      const human = this.players[0];
      const nightMul = this.nightFactor > 0.5 ? 0.75 : 1;
      const reveal = (cx: number, cz: number, r: number) => {
        const r2 = r * r;
        for (let z = Math.max(0, Math.floor(cz - r)); z <= Math.min(h - 1, Math.floor(cz + r)); z++) {
          for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.floor(cx + r)); x++) {
            const dx = x + 0.5 - cx, dz = z + 0.5 - cz;
            if (dx * dx + dz * dz <= r2) { const i = z * w + x; vis[i] = 2; ex[i] = 1; }
          }
        }
      };
      for (const u of this.units.values()) {
        if (u.dead || u.garrisonRef || u.boardRef) continue;
        const p = this.players[u.owner]; if (!p || !p.alive || !(p.id === 0 || this.ally(p.id, 0))) continue;
        const st = this.getUnitStats(u.owner, u.type);
        reveal(u.x, u.z, Math.max(2.2, st.los * nightMul));
      }
      for (const b of this.buildings.values()) {
        if (b.dead) continue; const p = this.players[b.owner]; if (!p || !p.alive || !(p.id === 0 || this.ally(p.id, 0))) continue;
        const bs = this.getBuildingStats(b.owner, b);
        reveal(b.tx + b.w / 2, b.tz + b.h / 2, Math.max(b.w, b.h) / 2 + Math.max(2.5, bs.los * (this.nightFactor > 0.5 ? 0.82 : 1)));
      }
    }
    this.visibleEnemyCache.clear();
    this.discovered.clear();
    for (const u of this.units.values()) {
      if (u.dead) continue; const p = this.players[u.owner]; if (!p || p.id === 0 || this.ally(p.id, 0)) continue;
      const tx = Math.max(0, Math.min(w - 1, Math.floor(u.x))), tz = Math.max(0, Math.min(h - 1, Math.floor(u.z)));
      if (vis[tz * w + tx] === 2) this.visibleEnemyCache.add(u.id);
    }
    for (const b of this.buildings.values()) {
      if (b.dead) continue; const p = this.players[b.owner]; if (!p || p.id === 0 || this.ally(p.id, 0)) continue;
      let seenNow = false, seenBefore = false;
      for (let dz = 0; dz < b.h; dz++) for (let dx = 0; dx < b.w; dx++) {
        const i = this.idx(b.tx + dx, b.tz + dz);
        if (vis[i] === 2) seenNow = true; if (ex[i] === 1) seenBefore = true;
      }
      if (seenNow || seenBefore) this.discovered.add(b.id);
    }
    this.fogDirty = false;
  }
  isTileVisible(tx: number, tz: number): boolean {
    if (!this.inb(tx, tz)) return false;
    return this.fogForHuman ? this.fogForHuman[this.idx(tx, tz)] === 2 : true;
  }
  isTileExplored(tx: number, tz: number): boolean {
    if (!this.inb(tx, tz)) return false;
    if (!this.fogForHuman) return true;
    const i = this.idx(tx, tz);
    return this.fogForHuman[i] === 2 || this.exploredForHuman[i] === 1;
  }
  isUnitVisible(u: Unit): boolean {
    if (!u) return false;
    if (u.owner === 0 || this.ally(u.owner, 0)) return true;
    return this.visibleEnemyCache.has(u.id);
  }
  isBuildingVisible(b: Building): boolean {
    if (!b) return false;
    if (b.owner === 0 || this.ally(b.owner, 0)) return true;
    return this.discovered.has(b.id);
  }
  spawnKings() {
    this.regicideActive = true;
    for (const pl of this.players) {
      let tc: Building | null = null;
      for (const b of this.buildings.values()) if (b.owner === pl.id && b.type === 'tc') { tc = b; break; }
      if (!tc) continue;
      const k = this.spawnUnit(pl.id, 'king', tc.tx + tc.w + 1.5, tc.tz + tc.h + 1.2);
      if (k) k.homeX = k.x; k.homeZ = k.z;
      // 开局守军
      const kinds = pl.civ === 'chinese' ? ['militia', 'archer', 'archer'] : pl.civ === 'mongols' ? ['scout', 'cavArcher', 'cavArcher'] : ['militia', 'militia', 'archer'];
      kinds.forEach((t, i) => this.spawnUnit(pl.id, t, tc.tx - 1.5 - i * 0.8, tc.tz + tc.h + 1.2));
    }
  }
  spawnStartingTown(owner: number, cx: number, cz: number) {
    const pl = this.players[owner];
    const tc = this.spawnBuilding(owner, 'tc', cx - 2, cz - 2, { done: true });
    if (!tc) return;
    this.spawnUnit(owner, 'villager', cx - 3.6, cz + 2.2);
    this.spawnUnit(owner, 'villager', cx - 3.4, cz + 1.2);
    this.spawnUnit(owner, 'villager', cx + 3.2, cz + 2.4);
    const startVils = pl.civ === 'chinese' ? 3 : 0;
    for (let i = 0; i < startVils; i++) this.spawnUnit(owner, 'villager', cx + 3.0 + i * 0.2, cz + 3.2 - i * 0.8);
    const s = pl.civ === 'mongols' ? 1 : pl.civ === 'britons' ? 1 : 1;
    for (let i = 0; i < s; i++) this.spawnUnit(owner, 'scout', cx + 4.4, cz - 2.4 - i * 0.9);
  }
  evaluateDefeat() {
    for (const pl of this.players) {
      if (!pl.alive) continue;
      let hasB = false, hasU = false;
      for (const b of this.buildings.values()) if (!b.dead && b.owner === pl.id) { hasB = true; break; }
      for (const u of this.units.values()) if (!u.dead && u.owner === pl.id) { hasU = true; break; }
      let dead = !hasB && !hasU;
      if (this.regicideActive) {
        let hasKing = false; for (const u of this.units.values()) if (!u.dead && u.owner === pl.id && u.type === 'king') { hasKing = true; break; }
        if (!hasKing) dead = true;
      }
      if (dead) this.eliminatePlayer(pl.id);
      if (this.state !== 'playing') return;
    }
  }
  eliminatePlayer(id: number) {
    const pl = this.players[id]; if (!pl || !pl.alive) return;
    pl.alive = false;
    if (id === 0) this.emit('eliminated', { owner: id });
    else this.announce(`${pl.name} 已被击败！`, id);
    this.emit('eliminated', { owner: id });
    for (const u of [...this.units.values()]) if (!u.dead && u.owner === id) { if (u.garrisonRef) { u.garrisonRef = 0; } if (u.boardRef) u.boardRef = 0; this.killUnit(u, -1, undefined, true); }
    for (const b of [...this.buildings.values()]) if (!b.dead && b.owner === id) this.destroyBuilding(b, -1, undefined, true);
    if (this.state !== 'playing') return;
    if (id === 0) { this.finish(false, 'conquest', 'defeat', -1); return; }
    const enemies = this.players.filter((p) => p.alive && this.enemy(p.id, 0));
    if (enemies.length === 0) this.finish(true, 'conquest', 'victory', 0);
  }
  finishByPlayer(owner: number, reason: string) {
    if (this.state !== 'playing') return;
    const win = this.players[owner]?.team === this.players[0]?.team;
    this.finish(win, reason, reason === 'wonder' ? 'wonder' : 'relic', owner);
  }
  finish(win: boolean, reason: string, title: string, owner = -1) {
    if (this.state !== 'playing') return;
    this.state = win ? 'won' : 'lost';
    this.endReason = reason; this.endOwner = owner; this.winnerTeam = owner >= 0 ? this.players[owner].team : (win ? this.players[0].team : -1);
    this.endedAt = this.time;
    this.emit('gameOver', { win, reason, title, owner });
  }
  applyCheat(text: string): boolean {
    const t = text.trim().toLowerCase();
    let matched = false;
    for (const k of Object.keys(CHEATS)) if (k.toLowerCase() === t) matched = true;
    if (!matched) return false;
    this.cheatUsed = true; this.skipAchievements = true; this.cheats.add(t);
    this.emit('cheatUsed', { text: t });
    const pl = this.players[0];
    if (t === 'cheese steak jimmy\'s') pl.res.F += 10000;
    else if (t === 'lumberjack') pl.res.W += 10000;
    else if (t === 'robin hood') pl.res.G += 10000;
    else if (t === 'rock on') pl.res.S += 10000;
    else if (t === 'marco') { if (this.exploredForHuman) { this.exploredForHuman.fill(1); this.fogDirty = true; } }
    else if (t === 'polo') { this.revealAll = true; this.fogDirty = true; }
    else if (t === 'aegis') { /* 在 cheatAegis 中即时完成 */ }
    else if (t === 'how do you turn this on') {
      let tc: Building | null = null; for (const b of this.buildings.values()) if (b.owner === 0 && b.type === 'tc' && !b.dead) { tc = b; break; }
      if (tc) { for (let i = 0; i < 2; i++) { const u = this.spawnUnit(0, 'paladin', tc.tx + tc.w + 2 + i, tc.tz + tc.h + 2); if (u) { u.hero = true; u.hp = 999; } } }
      this.announce('眼镜蛇跑车彩蛋（作弊）：两辆金色重甲已送达');
    }
    this.announce(`作弊已启用：${text}（本存档成就已失效）`);
    return true;
  }
  step() {
    const dt = 0.05;
    this.tickCount++; this.time += dt; this.totalTicks++;
    if (this.state !== 'playing') {
      for (const u of [...this.units.values()]) if (u.dead) { u.deathT += dt; if (u.deathT > 2) this.units.delete(u.id); }
      for (const b of [...this.buildings.values()]) if (b.dead) { b.deathT += dt; if (b.deathT > 2) this.buildings.delete(b.id); }
      this.updateProjectiles(dt); this.updateNight(dt); this.separateUnits();
      for (const u of [...this.units.values()]) if (!u.dead) u.animT += dt;
      return;
    }
    if (!this.pauseAI) {
      if (this.aiHook) for (const pl of this.players) if (pl.alive && !pl.isHuman) this.aiHook(this, pl, dt);
    }
    if (this.campaignHook) this.campaignHook(this, dt);
    if (this.state !== 'playing') return;
    for (const b of [...this.buildings.values()]) if (!b.dead) this.updateBuilding(b, dt);
    for (const b of [...this.buildings.values()]) if (b.dead) { b.deathT += dt; if (b.deathT > 1.6) this.buildings.delete(b.id); }
    for (const u of [...this.units.values()]) if (!u.dead) this.updateUnit(u, dt);
    this.updateProjectiles(dt);
    this.separateUnits();
    for (const u of [...this.units.values()]) if (u.dead) { u.deathT += dt; if (u.deathT > 2.0) this.units.delete(u.id); }
    if (this.tickCount % 40 === 0) { for (const pl of this.players) if (pl.alive && pl.relics > 0) pl.res.G += pl.relics * 1; }
    if (this.tickCount % 10 === 0) {
      for (const pl of this.players) {
        if (!pl.alive) continue;
        if (pl.wonderStarted) {
          let has = false; for (const b of this.buildings.values()) if (!b.dead && b.owner === pl.id && b.type === 'wonder' && b.done) { has = true; break; }
          if (has) { pl.wonderTimer -= 0.5; if (pl.wonderTimer <= 0) { this.finishByPlayer(pl.id, 'wonder'); return; } }
          else { pl.wonderStarted = false; pl.wonderTimer = 0; }
        }
        if (pl.relics >= 5) {
          let hasMon = false; for (const b of this.buildings.values()) if (!b.dead && b.owner === pl.id && b.type === 'monastery' && b.done) { hasMon = true; break; }
          if (hasMon) { pl.relicTimer += 0.5; if (pl.relicTimer >= RELIC_TIME) { this.finishByPlayer(pl.id, 'relic'); return; } }
          else pl.relicTimer = 0;
        } else if (pl.relics === 0) pl.relicTimer = 0;
      }
      this.evaluateDefeat();
      if (this.state !== 'playing') return;
    }
    if (this.tickCount % 5 === 0) { this.fogDirty = true; this.updateFog(false); }
    this.updateNight(dt);
    if (this.tickCount % 20 === 0) this.emit('tick', {});
  }
  advance(dtSec: number) {
    if (this.paused) return;
    this.acc += dtSec * this.speed;
    let guard = 0;
    while (this.acc >= 0.05 && guard++ < 60) { this.acc -= 0.05; this.step(); if (this.paused) break; }
    if (guard >= 60) this.acc = 0;
  }

  /* =====================================================================
   *  存档（紧凑 JSON + base64）
   * ===================================================================== */
  serialize(): any {
    const o: any = {
      v: 1, opts: this.opts, mapId: this.opts.mapId, size: this.opts.size, seed: this.opts.seed, mode: this.opts.mode,
      time: this.time, tick: this.tickCount, nextId: this.nextId, state: this.state, winnerTeam: this.winnerTeam,
      night: this.night, nightFactor: this.nightFactor, dayNightT: this.dayNightT, dayNightCycle: this.dayNightCycle,
      cheatUsed: this.cheatUsed, debugUsed: this.debugUsed, skipAchievements: this.skipAchievements, cheats: [...this.cheats],
      endReason: this.endReason, endOwner: this.endOwner, regicideActive: this.regicideActive, revealAll: this.revealAll,
      campaignBuildBlocked: this.campaignBuildBlocked, speed: this.speed, fogForHuman: null,
      terrain: u8ToB64(Uint8Array.from(this.map.terrain)), elev: u8ToB64(Uint8Array.from(this.map.elev)),
      explored: this.exploredForHuman ? u8ToB64(this.exploredForHuman) : '',
    };
    o.players = this.players.map((p) => ({ ...p, techs: [...p.techs] }));
    o.units = [...this.units.values()].filter((u) => !u.dead || u.deathT < 1.0).map((u) => {
      const cp: any = { ...u };
      if (u.path && u.path.length > 1) { cp.path = u.path.slice(Math.max(0, u.pi)); cp.pi = 0; }
      if (cp.trail) cp.trail = [];
      return cp;
    });
    o.buildings = [...this.buildings.values()].filter((b) => !b.dead).map((b) => ({ ...b }));
    o.resources = this.resources.filter((r) => r.alive || r.max > 0).map((r) => ({ ...r }));
    o.projectiles = this.projectiles;
    return o;
  }
  quickSave(slot: number): boolean {
    try {
      const o = this.serialize();
      o.savedAt = Date.now();
      localStorage.setItem(STORAGE_PREFIX + 'save_' + slot, JSON.stringify(o));
      return true;
    } catch (e) { return false; }
  }
  static hasSave(slot: number): boolean { try { return !!localStorage.getItem(STORAGE_PREFIX + 'save_' + slot); } catch (e) { return false; } }
  static readSave(slot: number): any { try { const s = localStorage.getItem(STORAGE_PREFIX + 'save_' + slot); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  loadState(o: any): boolean {
    try {
      const w = o.opts.size, h = o.opts.size, n = w * h;
      this.opts = o.opts;
      const terrain = Uint8Array.from(u8FromB64(o.terrain)); const elev = Uint8Array.from(u8FromB64(o.elev));
      this.map = { w, h, terrain: Array.from(terrain), elev: Array.from(elev), resAt: new Int32Array(n).fill(-1), bldAt: new Int32Array(n).fill(-1), version: 1 };
      this.gScore = new Float32Array(n); this.fScore = new Float32Array(n); this.came = new Int32Array(n); this.stamp = new Int32Array(n);
      this.players = o.players.map((p: any) => ({ ...p, techs: new Set<string>(p.techs) }));
      this.units = new Map(); for (const u of o.units) this.units.set(u.id, u);
      this.buildings = new Map(); for (const b of o.buildings) this.buildings.set(b.id, b);
      this.resources = o.resources || [];
      for (const r of this.resources) { if (r.alive) for (const ti of r.tiles) this.map.resAt[ti] = r.id; }
      for (const b of this.buildings.values()) for (const ti of b.blockedTiles) this.map.bldAt[ti] = b.id;
      this.projectiles = o.projectiles || [];
      this.time = o.time; this.tickCount = o.tick; this.nextId = o.nextId; this.state = o.state; this.winnerTeam = o.winnerTeam;
      this.night = o.night; this.nightFactor = o.nightFactor ?? (o.night ? 1 : 0); this.dayNightT = o.dayNightT || 0; this.dayNightCycle = !!o.dayNightCycle;
      this.cheatUsed = !!o.cheatUsed; this.debugUsed = !!o.debugUsed; this.skipAchievements = !!o.skipAchievements; this.cheats = new Set(o.cheats || []);
      this.endReason = o.endReason || ''; this.endOwner = o.endOwner ?? -1; this.regicideActive = !!o.regicideActive; this.revealAll = !!o.revealAll;
      this.campaignBuildBlocked = o.campaignBuildBlocked || []; this.speed = o.speed || 1;
      this.fogForHuman = new Uint8Array(n); this.exploredForHuman = o.explored ? Uint8Array.from(u8FromB64(o.explored)) : new Uint8Array(n);
      this.acc = 0; this.statsDirty = true; this.fogDirty = true; this.updateFog(true);
      return true;
    } catch (e) { console.error('loadState failed', e); return false; }
  }
}

function u8ToB64(u8: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) s += String.fromCharCode.apply(null, Array.from(u8.subarray(i, i + chunk)) as any);
  return btoa(s);
}
function u8FromB64(b64: string): Uint8Array {
  const s = atob(b64); const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}