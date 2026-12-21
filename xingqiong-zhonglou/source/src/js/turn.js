"use strict";

var B = {
  mode: "title",
  difficulty: "normal",
  seed: 1,
  allies: [], adds: [], boss: null,
  sp: 3, spMax: 5,
  flow: 0, round: 1, maxRounds: 30,
  elapsed: 0, turnCount: 0, hitsTaken: 0, breaks: 0, ultsUsed: 0,
  combo: 0, maxCombo: 0, rankIdx: 0, maxRankIdx: 0, maxRank: "D",
  over: false, finished: false, finishing: false,
  pending: 0, pendingEnd: false,
  auto: false, fast: false, skipCut: false, paused: false, headless: false,
  active: null, targetUid: "boss", transition: false, busy: false,
  awaitCmd: false, cmdResolve: null, extraMode: false,
  ultQueue: [], guardActive: null,
  followUpUsed: false, roundDamaged: false, adUsed: false,
  bless: null, blessings: [], phase: 1, stats: { dealt: 0 },
  addSeq: 0, usedAuto: false, currentUid: null, result: null,
  abort: false, running: false, epoch: 0
};

function freshBless() {
  return { ultBonus: 0, spMaxAdd: 0, breakBonus: 0, atkBonus: 0, regen: 0, spdBonus: 0, breakEnergy: 0, reviveOnce: false, reviveUsed: false, addNuke: 0 };
}

function makeAlly(def, i) {
  var nm = def.id === "hero" ? ((Store.data.name || "").trim() || "宿主") : def.name;
  return {
    uid: "ally_" + def.id, id: def.id, name: nm, tpl: def, side: "ally", kind: "ally",
    hp: def.hp, maxHp: def.hp, atk: def.atk, def: def.def, spd: def.spd, crit: def.crit,
    energy: def.id === "hero" ? 30 : 20, energyMax: def.energyMax,
    alive: true, av: 10000 / def.spd, shield: 0, st: {}, flash: 0, lunge: 0
  };
}

function initBattle(diff, seed) {
  B.difficulty = diff || "normal";
  B.seed = seed || ((Date.now() & 0x7fffffff) || 1);
  srand(B.seed);
  B.phase = 1;
  B.sp = 3; B.spMax = 5;
  B.flow = 0; B.round = 1; B.maxRounds = 30;
  B.elapsed = 0; B.turnCount = 0; B.hitsTaken = 0; B.breaks = 0; B.ultsUsed = 0;
  B.combo = 0; B.maxCombo = 0; B.rankIdx = 0; B.maxRankIdx = 0; B.maxRank = "D";
  B.over = false; B.finished = false; B.finishing = false;
  B.pending = 0; B.pendingEnd = false;
  B.auto = false; B.fast = false; B.paused = false; B.busy = false; B.transition = false;
  B.active = null; B.awaitCmd = false; B.cmdResolve = null; B.extraMode = false;
  B.targetUid = "boss"; B.ultQueue = []; B.guardActive = null;
  B.followUpUsed = false; B.roundDamaged = false; B.adUsed = false;
  B.bless = freshBless(); B.blessings = [];
  B.trace = [];
  B.stats = { dealt: 0 };
  B.adds = []; B.addSeq = 0;
  B.allies = ALLY_DEFS.map(makeAlly);
  B.boss = bossCreate(B.difficulty);
  B.usedAuto = false;
  B.currentUid = null;
  B.result = null;
  B.abort = false;
  B.running = false;
  TIME.scale = 1;
  FX.clear();
  CAM.reset();
  if (typeof R !== "undefined") { R.bgCur = "stage1"; R.bgPrev = null; R.bgT = 1; R.bgDur = 0.001; }
  B.mode = "battle";
  UI.setupBattle();
  UI.sync();
}

function allUnits() {
  var a = B.allies.slice();
  if (B.boss) a.push(B.boss);
  for (var i = 0; i < B.adds.length; i++) a.push(B.adds[i]);
  return a;
}
function aliveAllies() { return B.allies.filter(function (a) { return a.alive; }); }
function aliveEnemies() {
  var a = [];
  for (var i = 0; i < B.adds.length; i++) if (B.adds[i].alive) a.push(B.adds[i]);
  if (B.boss && B.boss.alive) a.push(B.boss);
  return a;
}
function lowestAlly() {
  var al = aliveAllies();
  if (!al.length) return null;
  al.sort(function (a, b) { return (a.hp / a.maxHp) - (b.hp / b.maxHp); });
  return al[0];
}
function pickTarget(uid) {
  if (B.boss && B.boss.alive && uid === "boss") return B.boss;
  for (var i = 0; i < B.adds.length; i++) if (B.adds[i].alive && B.adds[i].uid === uid) return B.adds[i];
  if (B.boss && B.boss.alive) return B.boss;
  for (i = 0; i < B.adds.length; i++) if (B.adds[i].alive) return B.adds[i];
  return null;
}
function cycleTarget() {
  var list = aliveEnemies();
  if (!list.length) return;
  var idx = -1;
  for (var i = 0; i < list.length; i++) if (list[i].uid === B.targetUid) idx = i;
  var next = list[(idx + 1) % list.length];
  B.targetUid = next.uid;
  UI.toast("目标：" + next.name);
  AUDIO.sfx("select");
}

/* ---------------- round flow ---------------- */
function pickNext() {
  var alive = allUnits().filter(function (u) { return u.alive; });
  if (!alive.length) return null;
  var min = Infinity, i;
  for (i = 0; i < alive.length; i++) if (alive[i].av < min) min = alive[i].av;
  var delta = Math.max(0, min);
  B.flow += delta;
  for (i = 0; i < alive.length; i++) alive[i].av -= delta;
  while (Math.floor(B.flow / 100) + 1 > B.round) {
    B.round++;
    onRoundEnd();
    if (B.round > B.maxRounds) {
      finishBattle(false, "回合耗尽");
      return null;
    }
  }
  var ready = alive.filter(function (u) { return u.av <= 0.001; });
  ready.sort(function (a, b) {
    if (Math.abs(a.av - b.av) > 0.0005) return a.av - b.av;
    if (a.side !== b.side) return a.side === "ally" ? -1 : 1;
    return effSpd(b) - effSpd(a);
  });
  return ready[0] || alive[0];
}

function onRoundEnd() {
  if (B.round > 1) {
    if (!B.roundDamaged) {
      addCombo(15);
      FX.text(360, 478, "无伤回合 +15", { color: "#9de8ff", size: 26 });
    }
    if (B.bless.regen) {
      for (var i = 0; i < B.allies.length; i++) if (B.allies[i].alive) healAlly(B.allies[i], B.allies[i].maxHp * B.bless.regen, true);
    }
    var zt = allyById("zhaotie");
    if (zt && zt.alive && zt.shield > 0) {
      for (var j = 0; j < B.allies.length; j++) if (B.allies[j].alive) healAlly(B.allies[j], B.allies[j].maxHp * 0.03, true);
    }
    var bl = allyById("bailu");
    if (bl && bl.alive) {
      var lo = lowestAlly();
      if (lo) healAlly(lo, lo.maxHp * 0.04, true);
    }
  }
  for (var a = 0; a < B.allies.length; a++) if (B.allies[a].alive) tickSt(B.allies[a]);
  if (B.boss) tickSt(B.boss);
  for (var k = 0; k < B.adds.length; k++) if (B.adds[k].alive) tickSt(B.adds[k]);
  B.followUpUsed = false;
  B.roundDamaged = false;
}

async function endCheck() {
  if (B.over) return true;
  var anyAlly = false;
  for (var i = 0; i < B.allies.length; i++) if (B.allies[i].alive) anyAlly = true;
  if (!anyAlly) return await onPartyWipe();
  return false;
}

async function onPartyWipe() {
  if (B.over) return true;
  if (!B.adUsed) {
    var ok = false;
    if (B.auto || B.headless) ok = true;
    else ok = await UI.adModal();
    if (ok) {
      await useEmergencyAd();
      return false;
    }
  }
  await finishBattle(false, "全员倒下");
  return true;
}

async function useEmergencyAd() {
  B.adUsed = true;
  B.ultQueue.length = 0;
  if (!B.headless) {
    UI.showAd(3);
    AUDIO.sfx("ad");
  }
  await wait(2800);
  for (var i = 0; i < B.allies.length; i++) {
    var a = B.allies[i];
    a.alive = true;
    a.hp = Math.round(a.maxHp * 0.6);
    a.energy = a.energyMax;
    a.shield = 0;
    a.st = {};
    a.flash = 1;
  }
  B.roundDamaged = true;
  if (B.boss) B.boss.av = Math.max(B.boss.av, avBase(B.boss) * 0.8);
  UI.toast("应急广告位生效：全员复活 60%，能量回满");
  AUDIO.sfx("heal");
  FX.ring(360, 700, "#ffe08a", 60, 560, 0.9, 10, true);
  FX.stars(360, 700, "#ffe9a8", 30, 420);
  await wait(420);
}

async function openBlessing(opts) {
  opts = opts || {};
  if (B.headless) {
    var pick = BLESSINGS[Math.floor(rnd() * BLESSINGS.length)];
    applyBlessing(pick);
    return;
  }
  if (B.auto) {
    var pa = AUTO.pickBlessing();
    applyBlessing(pa);
    UI.toast("天命广告祝福：" + pa.n + " — " + pa.d);
    await wait(600);
    return;
  }
  var pool = BLESSINGS.slice();
  var choices = [];
  while (choices.length < 3 && pool.length) choices.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  var chosen = await UI.blessingModal(choices, opts.title, opts.sub);
  applyBlessing(chosen);
}

async function openOpeningTechnique() {
  UI.toast("秘技 · 翻垃圾桶：翻出一条『午夜特供』！", 2200);
  FX.ring(360, 780, "#ffe08a", 20, 260, 0.7, 8, true);
  FX.stars(360, 760, "#ffe9a8", 16, 340);
  AUDIO.sfx("popup");
  await wait(420);
  await openBlessing({ title: "秘技 · 翻垃圾桶", sub: "战前翻出一条午夜特供广告——选择一条祝福：" });
}

function applyBlessing(b) {
  if (!b) return;
  b.fn(B.bless);
  if (b.id === "slack") {
    B.spMax = 5 + (B.bless.spMaxAdd || 0);
    B.sp = Math.min(B.spMax, B.sp + 2);
  }
  B.blessings.push(b.id);
  AUDIO.sfx("ad");
  UI.toast("获得祝福：" + b.n + " — " + b.d);
  UI.sync();
}

async function resolvePending() {
  var p = B.pending;
  B.pending = 0;
  B.ultQueue.length = 0;
  if (p === 2) await runTransition2();
  else if (p === 3) await runLastSpell();
  if (B.boss) clampBossHp();
}

async function runLoop() {
  while (!B.over && !B.abort && (B.mode === "battle" || B.headless)) {
    if (B.paused) { await rawSleep(50); continue; }
    if (B.headless && B.round > B.maxRounds) { finishBattle(false, "回合耗尽"); break; }
    if (B.ultQueue.length && !B.busy && !B.awaitCmd) await runQueuedUlts();
    if (B.over) break;
    if (B.pending) { await resolvePending(); continue; }
    if (B.pendingEnd) { await finishVictory(); break; }
    var u = pickNext();
    if (!u) { if (!B.over) break; else break; }
    B.currentUid = u.uid;
    if (u.side === "ally") await allyTurn(u);
    else if (u.kind === "boss") await bossTurn();
    else await addTurn(u);
    if (u.alive && !B.over) u.av = avBase(u);
    if (B.over) break;
    if (B.pendingEnd) { await finishVictory(); break; }
    if (B.pending) { await resolvePending(); continue; }
    if (await endCheck()) break;
  }
}

async function allyTurn(u) {
  if (!u.alive || B.over) return;
  if (B.auto) {
    await wait(220);
    await autoAct(u, false);
    return;
  }
  await wait(100);
  var act = await requestCmd(u, false);
  await performAction(u, act);
}

async function extraAllyTurn(u) {
  if (!u.alive || B.over) return;
  if (B.auto) {
    await wait(160);
    await autoAct(u, true);
    return;
  }
  var act = await requestCmd(u, true);
  await performAction(u, act);
}

function requestCmd(u, extra) {
  return new Promise(function (resolve) {
    B.active = u;
    B.awaitCmd = true;
    B.extraMode = !!extra;
    B.cmdResolve = resolve;
    UI.openCommand(u, !!extra);
  });
}

function resolveCmd(act) {
  if (!B.awaitCmd || !B.cmdResolve) return;
  var r = B.cmdResolve;
  B.awaitCmd = false;
  B.cmdResolve = null;
  B.extraMode = false;
  B.active = null;
  UI.closeCommand();
  r(act);
}

function makeAutoTarget() {
  var adds = B.adds.filter(function (a) { return a.alive; });
  if (adds.length) {
    adds.sort(function (a, b) { return a.hp - b.hp; });
    return adds[0].uid;
  }
  return "boss";
}

function cmdClick(type) {
  if (!B.awaitCmd || B.busy || !B.active || B.over) return;
  var u = B.active;
  if (type === "basic") {
    AUDIO.sfx("select");
    resolveCmd({ type: "basic", target: B.targetUid });
  } else if (type === "skill") {
    if (B.sp < (u.tpl.skill.sp || 1)) { UI.toast("战技点不足"); AUDIO.sfx("nosp"); return; }
    AUDIO.sfx("select");
    resolveCmd({ type: "skill", target: B.targetUid });
  } else if (type === "ult") {
    tryCastUlt(u);
  } else if (type === "target") {
    cycleTarget();
  }
}

async function tryCastUlt(u) {
  if (!u || !u.alive || B.over) return;
  if (u.energy < u.energyMax) { UI.toast(u.name + " 终结技能量不足"); AUDIO.sfx("nosp"); return; }
  if (B.boss && B.boss.invuln && u.id !== "zhaotie" && u.id !== "bailu") {
    UI.toast("星穹屏障 · 演出中，无法造成伤害");
    AUDIO.sfx("nosp");
    return;
  }
  if (B.busy) return;
  if (!B.awaitCmd) {
    if (B.mode === "battle" && !B.over && !B.transition) {
      if (B.ultQueue.indexOf(u) < 0) B.ultQueue.push(u);
      UI.toast("终结技已预约：" + u.name);
      AUDIO.sfx("select");
    }
    return;
  }
  B.busy = true;
  UI.setCmdVisible(false);
  await castUlt(u);
  B.busy = false;
  if (B.awaitCmd && B.active) UI.openCommand(B.active, B.extraMode);
}

async function runQueuedUlts() {
  while (B.ultQueue.length && !B.over) {
    var u = B.ultQueue.shift();
    if (!u.alive || u.energy < u.energyMax) continue;
    if (B.boss && B.boss.invuln) continue;
    B.busy = true;
    await castUlt(u);
    B.busy = false;
  }
}

async function castUlt(u, targetUid) {
  if (!u || !u.alive || u.energy < u.energyMax || B.over) return;
  u.energy = 0;
  B.ultsUsed++;
  var ult = u.tpl.ult;
  AUDIO.sfx("ult");
  await CutIn.play(u);
  addCombo(18);
  CAM.zoomTo(1.05, 0.35);
  FX.glow(LAYOUT.bossX, LAYOUT.bossY - 300, 240, "rgba(255,232,170,0.32)", 0.45);
  await unitAct(u, ult, pickTarget(targetUid || B.targetUid), "ult");
  await wait(120);
}

function pickBestAlive(uid) {
  var t = pickTarget(uid);
  if (t) return t;
  return aliveEnemies()[0] || null;
}

async function performAction(u, act) {
  if (!act) return;
  if (!u || !u.alive || B.over || B.abort) return;
  act = act || { type: "basic", target: B.targetUid };
  B.busy = true;
  if (act.type === "basic") {
    var sk = u.tpl.basic;
    var tgt = pickBestAlive(act.target);
    if (tgt) await unitAct(u, sk, tgt, "basic");
    gainEnergy(u, sk.en || 0);
    if (u.alive) addSp(1);
    B.turnCount++;
  } else if (act.type === "skill") {
    var sk2 = u.tpl.skill;
    if (B.sp < (sk2.sp || 1)) { UI.toast("战技点不足"); AUDIO.sfx("nosp"); B.busy = false; return; }
    addSp(-(sk2.sp || 1));
    var tgt2 = pickBestAlive(act.target);
    if (tgt2) await unitAct(u, sk2, tgt2, "skill");
    gainEnergy(u, sk2.en || 0);
    B.turnCount++;
  }
  B.busy = false;
}

async function singleHit(u, target, ratio, brk, opt) {
  opt = opt || {};
  if (!target || !target.alive) return null;
  var p = unitPos(target);
  if (!opt.quiet) {
    FX.slash(p.x + rr(-30, 30), p.y + rr(-30, 30), rr(-0.8, 0.8), 200, opt.color || "#ffe2a0", 18, 0.22);
  }
  await wait(opt.quiet ? 30 : 70);
  return await hitEnemy(u, target, ratio, brk, opt);
}

async function unitAct(u, sk, target, kind) {
  var color = u.tpl.color;
  var isUlt = kind === "ult";
  var enemies = aliveEnemies();
  if (!enemies.length) return;
  if (!target || !target.alive) target = B.boss && B.boss.alive ? B.boss : enemies[0];
  u.lunge = 1;
  var up = unitPos(u);
  FX.ring(up.x, up.y, color, 16, 78, 0.32, 4);
  AUDIO.sfx(isUlt ? "ultHit" : (kind === "skill" ? "skill" : "swing"));
  await wait(isUlt ? 90 : 140);
  u.lunge = 0;

  var hits = sk.hits || 1;
  var ratio = sk.ratio || 0;
  var brk = sk.brk || 0;
  var i;

  if (u.id === "zhaotie") {
    if (kind === "skill") {
      await singleHit(u, target, ratio, brk, { color: color });
      for (i = 0; i < B.allies.length; i++) {
        var a = B.allies[i];
        if (a.alive) {
          addShield(a, a.maxHp * 0.12 + 400);
          addSt(a, "dmgReduce", 0.12, 2);
        }
      }
      FX.text(up.x, up.y - 86, "全员护盾", { color: "#ffe3a0", size: 26 });
      AUDIO.sfx("shield");
    } else if (kind === "ult") {
      for (i = 0; i < B.allies.length; i++) {
        var a2 = B.allies[i];
        if (a2.alive) {
          addShield(a2, a2.maxHp * 0.26);
          healAlly(a2, a2.maxHp * 0.12, true);
          delete a2.st.atkDown; delete a2.st.defDown; delete a2.st.fragile; delete a2.st.vuln;
        }
      }
      FX.ring(360, 720, "#ffd76a", 60, 560, 0.75, 12, true);
      FX.text(360, 600, "铁壁", { color: "#ffd76a", size: 54 });
      FX.stars(360, 700, "#ffe9a8", 24, 420);
      AUDIO.sfx("shield");
      AUDIO.sfx("heal", { delay: 0.16 });
      await wait(360);
    } else {
      await singleHit(u, target, ratio, brk, { color: color });
    }
    return;
  }

  if (u.id === "bailu") {
    if (kind === "ult") {
      for (i = 0; i < B.allies.length; i++) {
        var b1 = B.allies[i];
        if (b1.alive) { healAlly(b1, b1.maxHp * 0.28); gainEnergy(b1, 30); }
      }
      FX.stars(360, 650, "#b8f0ff", 42, 440, 1.2);
      FX.ring(360, 700, "#b8f0ff", 60, 540, 0.9, 10, true);
      FX.text(360, 600, "晚风星雨", { color: "#b8f0ff", size: 54 });
      AUDIO.sfx("heal");
      AUDIO.sfx("shield", { delay: 0.2 });
      await wait(430);
    } else if (kind === "skill") {
      for (i = 0; i < enemies.length; i++) {
        if (enemies[i].alive) await singleHit(u, enemies[i], ratio, brk, { color: color, quiet: i > 0 });
      }
      for (i = 0; i < B.allies.length; i++) {
        var b2 = B.allies[i];
        if (b2.alive) { healAlly(b2, b2.maxHp * 0.12); gainEnergy(b2, 8); }
      }
      AUDIO.sfx("heal");
      await wait(180);
    } else {
      await singleHit(u, target, ratio, brk, { color: color });
      var lo = lowestAlly();
      if (lo) healAlly(lo, lo.maxHp * 0.05);
    }
    return;
  }

  if (u.id === "chenmo") {
    if (kind === "ult") {
      for (i = 0; i < enemies.length; i++) {
        if (enemies[i].alive) await singleHit(u, enemies[i], ratio, brk, { color: color, quiet: i > 0 });
      }
      if (B.boss && B.boss.alive && !B.boss.invuln) {
        delayUnit(B.boss, 0.15);
        addSt(B.boss, "fragile", 0.15, 2);
      }
      FX.text(360, 560, "收声", { color: "#c79bff", size: 54 });
      FX.ring(360, 640, "#c79bff", 60, 520, 0.7, 10, true);
      AUDIO.sfx("push");
      await wait(260);
    } else if (kind === "skill") {
      await singleHit(u, target, ratio, brk, { color: color });
      if (target.alive && target.kind === "boss" && !target.invuln) {
        delayUnit(target, 0.25);
        addSt(target, "atkDown", 0.15, 2);
        addSt(target, "fragile", 0.08, 2);
        var tp = unitPos(target);
        FX.text(tp.x, tp.y - 112, "延后 25%", { color: "#c79bff", size: 24 });
      }
    } else {
      await singleHit(u, target, ratio, brk, { color: color });
    }
    return;
  }

  if (u.id === "hero") {
    if (kind === "ult") {
      for (i = 0; i < enemies.length; i++) {
        if (enemies[i].alive) await singleHit(u, enemies[i], ratio, brk, { color: color, quiet: i > 0 });
      }
      for (i = 0; i < B.allies.length; i++) if (B.allies[i].alive) gainEnergy(B.allies[i], 15);
      FX.ring(360, 640, "#ffd76b", 80, 640, 0.9, 12, true);
      FX.stars(360, 560, "#ffe9a8", 40, 520, 1.3);
      await wait(230);
    } else if (kind === "skill") {
      await singleHit(u, target, ratio, brk, { color: color });
      if (target.alive && target.kind === "boss" && !target.invuln) {
        addSt(target, "defDown", 0.2, 2);
        var hp2 = unitPos(target);
        FX.text(hp2.x + 46, hp2.y - 100, "破甲", { color: "#ffd76b", size: 26 });
      }
    } else {
      await singleHit(u, target, ratio, brk, { color: color });
    }
    return;
  }

  if (u.id === "shen") {
    if (kind === "ult") {
      for (i = 0; i < hits; i++) {
        if (!target.alive) break;
        await singleHit(u, target, ratio, Math.round(brk / hits), { color: color, extraVuln: 0.25, quiet: i > 0, hitstop: 34 });
        var sp2 = unitPos(target);
        FX.slash(sp2.x + rr(-70, 70), sp2.y + rr(-70, 70), rr(-1.0, 1.0), 230, "#d7b3ff", 16, 0.2);
      }
      await wait(180);
    } else {
      await singleHit(u, target, ratio, brk, { color: color });
    }
    return;
  }

  if (u.id === "linyi") {
    if (kind === "ult") {
      await singleHit(u, target, ratio, brk, { color: color, extraVuln: 0.4 });
      FX.text(360, 520, "一划封神", { color: "#bfe6ff", size: 52 });
      await wait(210);
    } else {
      await singleHit(u, target, ratio, brk, { color: color });
    }
    return;
  }

  await singleHit(u, target, ratio, brk, { color: color });
}

async function addTurn(add) {
  if (!add.alive || B.over) return;
  var boss = B.boss;
  if (!boss || !boss.alive) return;
  var p = LAYOUT.addPos[add.slot] || LAYOUT.addPos[0];
  add.flash = 1;
  if (add.addType === "popup") {
    var amt = Math.round(boss.maxHp * 0.012);
    boss.hp = Math.min(boss.maxHp, boss.hp + amt);
    FX.beam(p.x, p.y, LAYOUT.bossX, LAYOUT.bossY - 300, "#b79bff", 7, 0.3);
    FX.text(LAYOUT.bossX, 372, "+" + fmt(amt), { color: "#9dffb0", size: 26 });
    UI.toast(add.name + " 为星铃回复了生命");
    AUDIO.sfx("popup");
  } else {
    addSt(boss, "atkUp", 0.06, 2);
    FX.beam(p.x, p.y, LAYOUT.bossX, LAYOUT.bossY - 300, "#ffd76a", 7, 0.3);
    FX.text(LAYOUT.bossX, 372, "攻击提升", { color: "#ffd76a", size: 24 });
    UI.toast(add.name + " 为星铃叠加了攻击增益");
    AUDIO.sfx("popup");
  }
  await wait(480);
}

/* ---------------- finish ---------------- */
async function finishVictory() {
  if (B.finishing || B.finished) return;
  B.finishing = true;
  B.over = true;
  B.busy = true;
  B.awaitCmd = false;
  if (B.guardActive) { B.guardActive = null; UI.hideGuard(); }
  var boss = B.boss;
  UI.setBarrier(false);
  B.ultQueue.length = 0;
  AUDIO.stopBattle(1.4);
  AUDIO.sfx("ultHit");
  TIME.scale = 0.22;
  CAM.focus(LAYOUT.bossX, 500, 1.38, 2.2);
  CAM.flashScreen("#fff4cf", 0.85);
  CAM.shake(1.0);
  FX.stars(LAYOUT.bossX, 470, "#ffe9a8", 70, 720, 1.6);
  FX.stars(LAYOUT.bossX, 470, "#bfe6ff", 40, 520, 1.6);
  FX.ring(LAYOUT.bossX, 470, "#ffe9a8", 40, 500, 1.4, 12, true);
  FX.shards(LAYOUT.bossX, 470, "#ffe9a8", 18, 560);
  if (boss) boss.flash = 1;
  UI.setBubble(TEXTS.defeatLine, 2600);
  await wait(1500);
  TIME.scale = 1;
  CAM.reset();
  CAM.flashScreen("#ffffff", 0.95);
  AUDIO.cue("victory", 0.95);
  if (boss) boss.fly = 0;
  await wait(350);
  await UI.playEnding();
  await finishBattle(true, "通关");
}

function bestScore(r) {
  if (!r) return -1;
  var s = { SSS: 6, S: 5, A: 4, B: 3 }[r.rank] || 0;
  return s * 100000 - Math.round(r.time);
}

function computeResult(win, reason) {
  var time = B.elapsed;
  var hits = B.hitsTaken;
  var rounds = Math.min(B.round, B.maxRounds);
  var rank = "B";
  if (win) {
    var score = 0;
    if (time <= 230) score += 2; else if (time <= 330) score += 1;
    if (hits <= 12) score += 2; else if (hits <= 24) score += 1;
    if (B.maxRankIdx >= 5) score += 2; else if (B.maxRankIdx >= 3) score += 1;
    if (rounds <= 22) score += 1;
    rank = score >= 6 ? "SSS" : score >= 4 ? "S" : score >= 2 ? "A" : "B";
  }
  return {
    win: win, reason: reason || "", time: time, hitsTaken: hits, rounds: rounds,
    maxRank: B.maxRank, maxCombo: B.maxCombo, rank: rank, difficulty: B.difficulty,
    ults: B.ultsUsed, breaks: B.breaks, dealt: B.stats.dealt, auto: B.usedAuto, adUsed: B.adUsed
  };
}

async function finishBattle(win, reason) {
  if (B.finished) return;
  B.finished = true;
  B.over = true;
  B.busy = false;
  B.transition = false;
  B.awaitCmd = false;
  B.cmdResolve = null;
  if (B.guardActive) { B.guardActive = null; UI.hideGuard(); }
  if (!win) {
    AUDIO.stopBattle(0.8);
    AUDIO.sfx("lose");
    AUDIO.cue("defeat", 0.9);
  }
  B.result = computeResult(win, reason);
  if (win) {
    if (!Store.data.best) Store.data.best = { normal: null, hell: null };
    var prev = Store.data.best[B.difficulty];
    if (!prev || bestScore(B.result) > bestScore(prev)) {
      Store.data.best[B.difficulty] = {
        rank: B.result.rank, time: Math.round(B.result.time), maxCombo: B.result.maxCombo,
        maxRank: B.result.maxRank, rounds: B.result.rounds, hits: B.result.hitsTaken, date: Date.now()
      };
      Store.save();
    }
    if (!B.headless && typeof Shell !== "undefined" && Shell.onFinaleWin) Shell.onFinaleWin(B.result);
  }
  await wait(win ? 250 : 550);
  B.mode = "result";
  UI.showResult(B.result);
}

/* ---------------- auto mode & misc ---------------- */
function setAuto(v) {
  B.auto = !!v;
  if (B.auto) B.usedAuto = true;
  UI.syncSys();
  if (B.auto && B.awaitCmd && B.active) {
    var p = AUTO.plan(B.active, B.extraMode);
    resolveCmd(p.act);
  }
}
function setFast(v) {
  B.fast = !!v;
  UI.syncSys();
}
function setSkipCut(v) {
  B.skipCut = !!v;
  Store.set("skipCut", B.skipCut);
  UI.syncSys();
}
function setPaused(v) {
  if (B.mode !== "battle" || !B.running) return;
  B.paused = !!v;
  UI.setPaused(B.paused);
}