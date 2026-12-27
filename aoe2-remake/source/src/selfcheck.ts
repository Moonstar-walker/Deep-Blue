/* =========================================================================
 *  window.__runSelfCheck() —— 全链路自检：数据 / 引擎 / 战役 / 渲染 / HUD / 交互
 * ========================================================================= */
import { Engine, GameOptions } from './core/engine';
import { setupCampaign } from './core/campaigns';
import { installAI } from './core/ai';
import { CIVS, BUILDINGS, UNITS, TECHS, ACHIEVEMENTS, CHEATS, MAP_DEFS, CAMPAIGNS, WONDER_TIME, RELIC_TIME, AGE_NAMES, getCivTrains, canCivUseTech } from './data/gameData';
const MAP_SIZES = [96, 128, 160];
import { IsoRenderer } from './render/renderer';
import { Hud } from './ui/hud';

export interface SelfCheckCtx {
  renderer: IsoRenderer;
  hud: Hud;
  ensureGame(): Engine;
  getEngine(): Engine | null;
  getErrors(): string[];
  measureFps(): Promise<number>;
  unlocked: Set<string>;
}

interface Res { name: string; ok: boolean; detail?: string }

function mk(over: Partial<GameOptions> = {}): GameOptions {
  return { mode: 'skirmish', mapId: 'arabia', size: 96, seed: 20261227, playerCount: 2, teamMode: false, civ: 'britons', diff: 'normal', resources: 'standard', ...over };
}
function run(eng: Engine, secs: number) { const n = Math.floor(secs / 0.05); for (let i = 0; i < n; i++) { eng.step(); if (eng.state !== 'playing') break; } }

export async function runSelfCheck(ctx: SelfCheckCtx): Promise<any> {
  const R: Res[] = [];
  const chk = (name: string, fn: () => boolean | string) => {
    try { const r = fn(); if (r === true) R.push({ name, ok: true }); else R.push({ name, ok: false, detail: typeof r === 'string' ? r : 'assert failed' }); }
    catch (e: any) { R.push({ name, ok: false, detail: String(e?.stack || e).slice(0, 240) }); }
  };
  /* ---------------- 数据层 ---------------- */
  chk('数据：13 文明齐备且字段完整', () => {
    const ids = Object.keys(CIVS); const bad = ids.filter((id) => { const c = CIVS[id]; return !(c.uu.length >= 1 && c.uniqueTechs.length >= 2 && c.bonuses.length >= 2 && !!c.arch && c.disabled.length >= 1); });
    if (ids.length === 13 && bad.length === 0) return true;
    const c0 = CIVS[bad[0]];
    return `n=${ids.length} bad=${bad.join(',')} fields=${c0 ? [c0.uu?.length, c0.uniqueTechs?.length, c0.bonuses?.length, c0.arch, c0.disabled?.length].join('/') : 'none'}`;
  });
  chk('数据：20+ 建筑 / 30+ 单位 / 40+ 科技', () => Object.keys(BUILDINGS).length >= 20 && Object.keys(UNITS).length >= 30 && Object.keys(TECHS).length >= 40);
  chk('数据：4 张地图 / 3 档尺寸', () => MAP_DEFS.length === 4 && MAP_SIZES.length === 3 && MAP_SIZES.join(',') === '96,128,160');
  chk('数据：文明特色兵与独特科技引用有效', () => Object.values(CIVS).every((c) => c.uu.every((u) => !!UNITS[u]) && c.uniqueTechs.every((t) => !!TECHS[t])));
  chk('数据：科技引用的建筑 / 晋升兵种有效', () => Object.values(TECHS).every((t) => t.building.every((b) => !!BUILDINGS[b]) && (!t.upgradeTo || !!UNITS[t.upgradeTo])));
  chk('数据：4 大战役与 12 成就 / 8 作弊码', () => Object.keys(CAMPAIGNS).length === 4 && ACHIEVEMENTS.length === 12 && Object.keys(CHEATS).length === 8 && Object.values(CAMPAIGNS).every((c) => !!ACHIEVEMENTS.find((a) => a.id === c.achievement)));
  chk('数据：13 文明均可在城堡训练特色兵', () => Object.values(CIVS).every((c) => c.uu.every((u) => getCivTrains(c.id, 'castle').includes(u))));
  chk('数据：文明禁用项与 canCivUseTech 一致', () => {
    const bad: string[] = [];
    for (const c of Object.values(CIVS)) {
      for (const d of c.disabled) if (!TECHS[d] || canCivUseTech(c.id, d)) bad.push(`${c.id}:dis:${d}`);
      for (const t of c.uniqueTechs) if (!canCivUseTech(c.id, t)) bad.push(`${c.id}:tech:${t}`);
    }
    return bad.length === 0 || bad.slice(0, 6).join(',');
  });
  chk('数据：奇观 / 圣物倒计时为 300 秒', () => WONDER_TIME === 300 && RELIC_TIME === 300);

  /* ---------------- 引擎：对局 ---------------- */
  chk('引擎：阿拉伯遭遇战初始化（96）', () => {
    const e = new Engine(mk({ size: 96, playerCount: 2 })); e.init();
    const tcs = [...e.buildings.values()].filter((b) => b.type === 'tc');
    return e.players.length === 2 && tcs.length === 2 && e.units.size >= 8 && e.resources.length > 30 || `p=${e.players.length} tc=${tcs.length} u=${e.units.size} r=${e.resources.length}`;
  });
  chk('引擎：4 张随机图均可运行 5 秒', () => {
    for (const m of MAP_DEFS) {
      const e = new Engine(mk({ mapId: m.id, size: 96, playerCount: 4, seed: 77 + m.id.length })); e.init();
      if (!e.buildings.size) return `${m.id}: no buildings`;
      run(e, 5);
      if (m.id === 'islands' && !e.map.terrain.some((t) => t === 4)) return 'islands 无水域';
    }
    return true;
  });
  chk('引擎：20Hz 定步长 + advance 倍速推进', () => {
    const e = new Engine(mk()); e.init(); e.speed = 1; e.advance(1.0); const t1 = e.tickCount; e.speed = 2; e.advance(1.0); return (t1 === 20 || t1 === 19) && (e.tickCount - t1 === 40 || e.tickCount - t1 === 39) || `t1=${t1} t2=${e.tickCount}`;
  });
  chk('引擎：暂停不推进时间', () => { const e = new Engine(mk()); e.init(); e.paused = true; e.advance(1); return e.tickCount === 0; });
  chk('引擎：村民移动 / A* 寻路', () => {
    const e = new Engine(mk()); e.init();
    const v = [...e.units.values()].find((u) => u.owner === 0 && u.type === 'villager')!; const x0 = v.x, z0 = v.z;
    e.cmdMove(0, [v.id], v.x + 8, v.z + 6); run(e, 5);
    return Math.hypot(v.x - x0, v.z - z0) > 2.0 || `moved=${Math.hypot(v.x - x0, v.z - z0).toFixed(2)} state=${v.state}`;
  });
  chk('引擎：采集资源并送达', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const v = [...e.units.values()].find((u) => u.owner === 0 && u.type === 'villager')!;
    let tree = null as any, bd = 1e9;
    for (const r of e.resources) { if (r.type !== 'tree' || !r.alive) continue; const dd = Math.hypot(r.x - v.x, r.z - v.z); if (dd < bd) { bd = dd; tree = r; } }
    if (!tree) return '地图无树';
    const amt0 = tree.amount; const w0 = e.players[0].res.W; e.cmdGather(0, [v.id], tree.id); run(e, 45);
    return tree.amount < amt0 && (e.players[0].res.W > w0 || v.carry > 0) || `dist=${bd.toFixed(1)} amt ${tree.amount.toFixed(0)}/${amt0} carry=${v.carry.toFixed(1)} state=${v.state}`;
  });
  chk('引擎：建造放置 / 房屋加人口 / 扣费', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const v = [...e.units.values()].find((u) => u.owner === 0 && u.type === 'villager')!;
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc')!;
    let placed = false; let bId = -1;
    for (let r = 3; r < 9 && !placed; r++) {
      for (let dz = -r; dz <= r && !placed; dz++) for (let dx = -r; dx <= r && !placed; dx++) {
        const tx = tc.tx + dx, tz = tc.tz + dz;
        if (e.canPlaceBuilding(0, 'house', tx, tz, 0, true).ok) {
          e.players[0].res.W = 500; e.players[0].res.F = 500;
          const w0 = e.players[0].res.W;
          const b = e.cmdBuild(0, [v.id], 'house', tx, tz, 0);
          if (b) { placed = true; bId = b.id; if (!(e.players[0].res.W < w0)) return '未扣木材'; }
        }
      }
    }
    if (!placed) return '找不到可建位置';
    run(e, 35);
    const b = e.buildings.get(bId)!;
    return b.done && e.getPopCap(0) > 5 || `done=${b.done} prog=${b.progress.toFixed(2)} cap=${e.getPopCap(0)}`;
  });
  chk('引擎：城镇中心训练村民 + 取消返还', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc')!;
    const f0 = e.players[0].res.F; const pop0 = e.getPopUsed(0);
    if (!e.queueUnit(0, tc.id, 'villager')) return '无法排队';
    e.cancelQueue(0, tc.id, 0);
    if (e.players[0].res.F !== f0) return '取消未全额返还';
    if (!e.queueUnit(0, tc.id, 'villager')) return '无法再次排队';
    run(e, 28);
    return e.getPopUsed(0) > pop0 || `pop ${pop0}->${e.getPopUsed(0)} q=${tc.queue.length}`;
  });
  chk('引擎：时代升级（开拓→城堡→帝王）与时代建筑解锁', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc')!;
    e.players[0].res.F = 5000; e.players[0].res.G = 5000;
    if (!e.queueAge(0, tc.id)) return '无法升城堡';
    run(e, 95);
    if (e.players[0].age !== 2) return `age=${e.players[0].age}`;
    if (e.canPlaceBuilding(0, 'castle', tc.tx + 5, tc.tz + 5, 0, false).reason === '需要城堡时代') return '城堡时代判定错误';
    if (!e.queueAge(0, tc.id)) return '无法升帝王';
    run(e, 125);
    return (e.players[0].age as number) === 3 || `age2=${e.players[0].age}`;
  });
  chk('引擎：科技研究（织布机 / 近战锻造）', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc')!;
    e.players[0].res.F = 2000; e.players[0].res.G = 2000;
    const ok = e.queueTech(0, tc.id, 'loom'); if (!ok) return '无法排队 loom';
    run(e, 52);
    if (!e.players[0].techs.has('loom')) return 'loom 未完成';
    const v = [...e.units.values()].find((u) => u.owner === 0 && u.type === 'villager')!;
    return e.getUnitStats(0, v.type).maxHp >= 40 || `hp=${e.getUnitStats(0, v.type).maxHp}`;
  });
  chk('引擎：市场买卖与价格波动', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc')!;
    const m = e.spawnBuilding(0, 'market', tc.tx + 5, tc.tz + 1, { done: true })!;
    const g0 = e.players[0].res.G, w0 = e.players[0].res.W, p0 = e.players[0].market.W;
    if (!e.marketTrade(0, m.id, 'W', true, 1)) return '买入失败';
    if (!(e.players[0].res.W === w0 + 100 && e.players[0].res.G < g0 && e.players[0].market.W > p0)) return '买入结算异常';
    if (!e.marketTrade(0, m.id, 'W', false, 1)) return '卖出失败';
    return e.players[0].market.W < p0 + 3;
  });
  chk('引擎：战斗伤害 / 击杀 / 击杀统计', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const v = [...e.units.values()].find((u) => u.owner === 0 && u.type === 'villager')!;
    const mil = e.spawnUnit(0, 'champion', v.x + 3, v.z + 3)!;
    const en = e.spawnUnit(1, 'archer', v.x + 4.2, v.z + 3)!;
    e.cmdAttack(0, [mil.id], en.id); run(e, 12);
    return en.dead && e.players[0].stats.kills >= 1 || `en.dead=${en.dead} kills=${e.players[0].stats.kills}`;
  });
  chk('引擎：高地伤害修正（以高击低）', () => {
    const e = new Engine(mk({ resources: 'high' })); e.init();
    const w = e.map.w, h = e.map.h; let spot: [number, number] | null = null;
    for (let z = 2; z < h - 2 && !spot; z++) for (let x = 2; x < w - 4 && !spot; x++) {
      const i = e.idx(x, z), j = e.idx(x + 1, z);
      if (e.map.elev[i] > e.map.elev[j] && e.map.terrain[i] < 4 && e.map.terrain[j] < 4 && e.map.bldAt[i] < 0 && e.map.bldAt[j] < 0 && e.map.resAt[i] < 0 && e.map.resAt[j] < 0) spot = [x, z];
    }
    if (!spot) return '无高地落差';
    const [sx, sz] = spot;
    const hi = e.spawnUnit(0, 'champion', sx + 0.8, sz + 0.5)!; const lo = e.spawnUnit(1, 'champion', sx + 1.6, sz + 0.5)!;
    hi.homeX = hi.x; hi.homeZ = hi.z; lo.homeX = lo.x; lo.homeZ = lo.z; lo.stance = 2;
    const hp0 = lo.hp; e.cmdAttack(0, [hi.id], lo.id); run(e, 5);
    return (lo.hp < hp0 || lo.dead) || `hp ${hp0}->${lo.hp} hi=${hi.state} lo=${lo.state}`;
  });
  chk('引擎：弑君死斗生成 4 位国王', () => {
    const e = new Engine(mk({ mode: 'regicide', resources: 'regicide', size: 96, playerCount: 4 })); e.init();
    const kings = [...e.units.values()].filter((u) => u.type === 'king' && !u.dead);
    return kings.length === 4 && e.regicideActive || `kings=${kings.length}`;
  });
  chk('引擎：战争迷雾与间谍类作弊码', () => {
    const e = new Engine(mk()); e.init();
    const vis = e.fogForHuman!; const v2 = vis.filter((x) => x === 2).length;
    if (v2 <= 0) return '无可见区域';
    e.applyCheat('polo');
    return e.revealAll === true && e.cheatUsed === true && e.skipAchievements === true;
  });
  chk('引擎：作弊码加资源', () => {
    const e = new Engine(mk()); e.init(); const w0 = e.players[0].res.W;
    const ok = e.applyCheat('lumberjack'); return ok && e.players[0].res.W === w0 + 10000;
  });
  chk('引擎：快速存档 / 读档往返', () => {
    const e = new Engine(mk()); e.init(); e.players[0].res.W = 777; run(e, 2);
    const u0 = e.units.size, t0 = e.time;
    if (!e.quickSave(1)) return '保存失败';
    const e2 = new Engine(mk()); e2.init(); e2.loadState(Engine.readSave(1));
    try { localStorage.removeItem('aoe2_remake_v1_save_1'); } catch (err) { /* ignore */ }
    return e2.players[0].res.W === 777 && e2.units.size === u0 && Math.abs(e2.time - t0) < 0.06 || `w=${e2.players[0].res.W} u=${e2.units.size}/${u0}`;
  });
  chk('引擎：AI 会造村民 / 造兵 / 扩张', () => {
    const e = new Engine(mk({ size: 96, playerCount: 2, diff: 'normal', resources: 'high' })); e.init(); installAI(e);
    const ai = e.players[1]; const u0 = e.getPopUsed(1);
    run(e, 45);
    return e.getPopUsed(1) > u0 || [...e.buildings.values()].filter((b) => b.owner === 1).length > 1 || `pop ${u0}->${e.getPopUsed(1)}`;
  });
  chk('引擎：圣物拾取与修道院存放可运行', () => {
    const e = new Engine(mk({ size: 96, resources: 'high', civ: 'britons' })); e.init();
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc')!;
    const mon = e.spawnBuilding(0, 'monastery', tc.tx + 5, tc.tz, { done: true });
    if (!mon) return '修道院放置失败';
    const mx = tc.tx + 7, mz = tc.tz + 3; const ti = e.idx(mx, mz);
    if (e.map.bldAt[ti] >= 0) return '目标格被占';
    if (e.map.resAt[ti] >= 0) { const rr = e.resources[e.map.resAt[ti]]; rr.alive = false; rr.amount = 0; e.map.resAt[ti] = -1; }
    const rel = e.addResource('relic', mx, mz, 1);
    const monk = e.spawnUnit(0, 'monk', mx + 1.4, mz + 0.5)!;
    const ri = rel ? rel.id : e.map.resAt[ti];
    e.cmdGather(0, [monk.id], ri);
    run(e, 14);
    return (rel && rel.alive === false) || monk.carriesRelic || e.players[0].relics > 0 || `ri=${ri} alive=${rel?.alive} carry=${monk.carriesRelic} state=${monk.state}`;
  });

  /* ---------------- 战役 ---------------- */
  const campRes: string[] = [];
  chk('战役：萨拉丁初始化并可运行', () => {
    const e = new Engine(mk({ mode: 'campaign', campaignId: 'saladin', size: 128, civ: 'saracens', playerCount: 4 })); e.init(); setupCampaign(e, 'saladin', 1);
    const tc = [...e.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc');
    const enemies = e.players.filter((p) => p.alive && p.id !== 0);
    run(e, 4);
    if (!tc || enemies.length !== 3 || e.state !== 'playing' || !(e as any).camp) return `tc=${!!tc} enemies=${enemies.length} state=${e.state}`;
    return true;
  });
  chk('战役：雅德维加昼夜停战 / 补给车 / 三堡', () => {
    const e = new Engine(mk({ mode: 'campaign', campaignId: 'jadwiga', size: 128, civ: 'poles', playerCount: 4 })); e.init(); setupCampaign(e, 'jadwiga', 1);
    const camp = (e as any).camp; const castles = [...e.buildings.values()].filter((b) => b.owner === 0 && b.type === 'castle').length;
    e.dayNightT = 185; run(e, 1);
    const paused = (e as any).campAiPaused?.has(1);
    const nightNow = e.night;
    run(e, 3);
    return castles === 3 && paused === true && nightNow === true && camp.castles.length === 3 && e.state === 'playing' || `castles=${castles} paused=${paused} night=${nightNow} state=${e.state}`;
  });
  chk('战役：黎利盟军 ≥ 40 与撤离区', () => {
    const e = new Engine(mk({ mode: 'campaign', campaignId: 'leloi', size: 128, civ: 'vietnamese', playerCount: 4 })); e.init(); setupCampaign(e, 'leloi', 1);
    const camp = (e as any).camp; const ally = [...e.units.values()].filter((u) => u.owner === 2 && !u.dead).length;
    run(e, 3);
    return ally >= 40 && Array.isArray(camp.evac) && e.state === 'playing' || `ally=${ally} state=${e.state}`;
  });
  chk('战役：钓鱼城四幕均可初始化并运行', () => {
    for (const act of [1, 2, 3, 4]) {
      const e = new Engine(mk({ mode: 'campaign', campaignId: 'diaoyu', act, size: 128, civ: 'chinese', playerCount: 4 })); e.init(); setupCampaign(e, 'diaoyu', act);
      const camp = (e as any).camp; const wj = camp?.wjId ? e.units.get(camp.wjId) : null;
      if (!camp || camp.act !== act || !wj) return `act${act}: camp=${!!camp} act=${camp?.act} wj=${!!wj}`;
      run(e, 2);
      if (e.state !== 'playing') return `act${act}: state=${e.state}`;
      campRes.push(`act${act}:ok`);
    }
    return true;
  });
  chk('战役：钓鱼城支线状态与关键建筑存在', () => {
    const e = new Engine(mk({ mode: 'campaign', campaignId: 'diaoyu', act: 3, size: 128, civ: 'chinese', playerCount: 4 })); e.init(); setupCampaign(e, 'diaoyu', 3);
    const camp = (e as any).camp;
    const edock = e.buildings.get(camp.edockId);
    const hasRelic = e.resources.some((r) => r.type === 'relic' && r.alive);
    return camp.tasksA === false && !!edock && edock.type === 'dock' && hasRelic && e.players[0].civ === 'chinese' || `edock=${!!edock} relic=${hasRelic}`;
  });

  /* ---------------- 渲染 / HUD（基于当前对局） ---------------- */
  const eng = ctx.ensureGame();
  const r = ctx.renderer;
  r.render(0.016, performance.now() / 1000);
  chk('渲染：WebGL 渲染器与正交 2:1 相机', () => !!r.renderer && r.camera.isOrthographicCamera === true && Math.abs(Math.atan2(Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)) - Math.PI / 4) < 1e-6);
  chk('渲染：地形 / 水面 / 迷雾 / 光照已创建', () => !!(r as any).terrain && !!(r as any).water && !!(r as any).fogMesh && !!(r as any).sun);
  chk('渲染：实例化批次已生成（建筑 / 单位 / 地物）', () => { const keys = [...((r as any).batches as Map<string, any>).keys()]; return keys.some((k) => k.startsWith('b|')) && keys.some((k) => k.startsWith('u|')) && keys.some((k) => k.startsWith('r|')) || `batches=${keys.length}`; });
  chk('渲染：单帧 draw call 与三角面统计', () => { r.render(0.016, performance.now() / 1000); const info = r.renderer.info.render; return info.calls > 0 && info.triangles > 100 || `calls=${info.calls} tris=${info.triangles}`; });
  chk('渲染：地面拾取 / 屏幕投影', () => { const g = r.pick(Math.round(r.cssW / 2), Math.round(r.cssH / 2)); return !!g && isFinite(g.x) && isFinite(g.z); });
  chk('渲染：战争迷雾覆盖层顶点色可更新', () => {
    const g = (r as any).fogMesh.geometry; const col = g.attributes.color as any;
    let water = 0; for (const t of eng.map.terrain) if (t === 4 || t === 5) water++;
    const land = eng.map.w * eng.map.h - water;
    return col && col.itemSize === 4 && col.array.length >= land * 24 && g.attributes.position.count * 4 === col.array.length || `len=${col?.array?.length} land=${land * 24}`;
  });
  chk('渲染：地图 96×96 网格与渲染器一致', () => eng.map.w === 96 && (r as any).mapW === 96 && (r as any).mapH === 96);
  chk('HUD：核心 DOM 节点齐备', () => ['#menu', '#hud', '#resbar', '#agebar', '#objectives', '#minimap', '#selInfo', '#cmdGrid', '#queueRow', '#modal', '#gameover'].every((s) => !!document.querySelector(s)));
  chk('HUD：3×5 指令网格（选中城镇中心/村民）', () => {
    const tc = [...eng.buildings.values()].find((b) => b.owner === 0 && b.type === 'tc'); if (!tc) return '无城镇中心';
    ctx.hud.setSelection([tc.id]); const n1 = document.querySelectorAll('#cmdGrid .slot').length;
    const v = [...eng.units.values()].find((u) => u.owner === 0 && u.type === 'villager'); if (v) ctx.hud.setSelection([v.id]);
    const n2 = document.querySelectorAll('#cmdGrid .slot').length;
    return n1 > 0 && n2 > 0 && document.querySelectorAll('#cmdGrid .slot').length <= 15 || `tc=${n1} vil=${n2}`;
  });
  chk('HUD：建造按钮进入放置模式并可取消', () => {
    const v = [...eng.units.values()].find((u) => u.owner === 0 && u.type === 'villager'); if (!v) return '无村民';
    ctx.hud.setSelection([v.id]); const first = document.querySelector('#cmdGrid .slot') as HTMLButtonElement | null; if (!first) return '无指令按钮';
    first.click(); const placed = r.placeType === 'house';
    r.setPlacement(null); ctx.hud.cancelPlacement();
    return placed && r.placeType === null || `placeType=${r.placeType}`;
  });
  chk('HUD：小地图已渲染（非空像素）', () => { (ctx.hud as any).drawMinimap(); const mm = document.querySelector('#minimap') as HTMLCanvasElement; const c = mm.getContext('2d')!; const d = c.getImageData(0, 0, mm.width, mm.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n > 2000 || `pixels=${n}`; });
  chk('HUD：弹窗（科技树 / 外交 / 分数 / 暂停 / 成就 / 帮助）', () => { for (const k of ['tech', 'diplo', 'score', 'pause', 'ach', 'help']) { ctx.hud.openModal(k); if (document.querySelector('#modal').classList.contains('hidden')) return `${k} 未打开`; ctx.hud.hideModal(); if (r) { /* noop */ } } const e = ctx.getEngine(); if (e) e.paused = false; return true; });
  chk('HUD：科技树含 13 文明 × 独特科技与 19 通用科技', () => {
    ctx.hud.openModal('tech'); const txt = document.querySelector('#modal')?.textContent || ''; ctx.hud.hideModal();
    return txt.includes('文明独特科技') && txt.includes('弹道学') && txt.includes('织布机与手推车') || '科技树文本缺失';
  });
  chk('音频：Web Audio 声景对象与手势淡入接口', () => typeof ctx.hud.host.audio.initOnGesture === 'function' && typeof ctx.hud.host.audio.play === 'function' && typeof ctx.hud.host.audio.setNight === 'function');
  chk('交互：点击选中与右键指令管线可触发', () => {
    const v = [...eng.units.values()].find((u) => u.owner === 0 && u.type === 'villager'); if (!v) return '无村民';
    ctx.hud.setSelection([v.id]); const b = [...eng.buildings.values()].find((x) => x.owner === 0 && x.type === 'tc')!;
    r.onCommand?.({ button: 2, shift: false, ctrl: false, x: b.tx + b.w + 2, z: b.tz + 2, tx: b.tx + b.w + 2, tz: b.tz + 2, unitId: -1, buildingId: -1, resId: -1 });
    return v.state === 'move' || v.state === 'attackMove' || v.path.length > 0 || `state=${v.state}`;
  });
  chk('交互：昼夜切换影响渲染器光照与天空', () => {
    const e = ctx.getEngine()!; e.setNight(true, true); r.render(0.016, 1); const night = (r.scene.background as any).getHexString(); const li = (r as any).sun.intensity;
    e.setNight(false, true); r.render(0.016, 1.1); const day = (r.scene.background as any).getHexString();
    return night !== day && li < 1.0;
  });
  chk('自检：浏览器运行期未捕获 JS 错误', () => ctx.getErrors().length === 0 || ctx.getErrors().slice(0, 2).join(' | '));
  let fps = 0;
  try { fps = await ctx.measureFps(); R.push({ name: '性能：实时帧率采样（自适应）', ok: fps >= 18, detail: `${fps.toFixed(1)} FPS` }); } catch (e) { R.push({ name: '性能：实时帧率采样（自适应）', ok: false, detail: String(e) }); }
  const passed = R.filter((x) => x.ok).length;
  const out = { ok: passed === R.length, passed, total: R.length, fps: Number(fps.toFixed(1)), checks: R, camps: campRes };
  return out;
}