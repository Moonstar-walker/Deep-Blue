"use strict";

var BAL = {
  normal: { hp: 300000, atk: 1760, def: 800, brkMul: 1.0, addHp: 1.0, waveMul: 1.0 },
  hell: { hp: 372000, atk: 2050, def: 880, brkMul: 1.15, addHp: 1.25, waveMul: 1.12 }
};

var ADD_DEFS = {
  popup: { name: "弹窗小怪", hp: 4200, def: 400, spd: 126, color: "#b79bff" },
  gear: { name: "报时齿轮", hp: 5600, def: 520, spd: 132, color: "#ffd76a" }
};

var P1_ROT = [
  { id: "minute", name: "分针扫射", kind: "multi", mode: "single", hits: 2, ratio: 1.02, color: "#ffcf7a" },
  { id: "second", name: "秒针点射", kind: "multi", mode: "random", hits: 3, ratio: 0.56, color: "#ffcf7a", line: "秒针点射——别眨眼哦。" },
  { id: "popup", name: "弹窗广告", kind: "summon", summon: "popup", num: 2, mode: "single", hits: 1, ratio: 0.82, line: "插播一条广告~" },
  { id: "minute2", name: "分针扫射", kind: "multi", mode: "single", hits: 2, ratio: 1.02, color: "#ffcf7a" },
  { id: "bell", name: "整点报时", kind: "charge", line: "当——当——当——", release: { id: "bell_release", name: "整点报时", kind: "multi", mode: "all", hits: 1, ratio: 1.95, big: true, color: "#ffe08a" } },
  { id: "second2", name: "秒针点射", kind: "multi", mode: "random", hits: 3, ratio: 0.56, color: "#ffcf7a" }
];

var P2_ROT = [
  { id: "hour", name: "时针扫场", kind: "multi", mode: "all", hits: 1, ratio: 1.12, push: 0.18, color: "#8fe8ff", line: "时针扫场——站稳了。" },
  { id: "star", name: "星轨弹幕", kind: "multi", mode: "random", hits: 6, ratio: 0.4, color: "#bfe6ff" },
  { id: "popup2", name: "弹窗广告", kind: "summon", summon: "gear", num: 2, mode: "single", hits: 1, ratio: 0.78 },
  { id: "twelve", name: "十二钟鸣", kind: "multi", mode: "random", hits: 12, ratio: 0.22, grow: 0.055, big: true, color: "#ffd76a", hitGap: 70, line: "十二钟鸣——听见了吗？" },
  { id: "rewind", name: "时间倒流", kind: "charge", line: "把时间……倒回去。", release: { id: "rewind_release", name: "时间倒流", kind: "rewind", heal: 0.04, color: "#8fe8ff" } },
  { id: "hour2", name: "时针扫场", kind: "multi", mode: "all", hits: 1, ratio: 1.12, push: 0.18, color: "#8fe8ff" }
];

function bossCreate(diff) {
  var k = BAL[diff] || BAL.normal;
  var bm = Math.round(260 * k.brkMul);
  return {
    uid: "boss", kind: "boss", side: "enemy", name: "星铃", hp: k.hp, maxHp: k.hp, atk: k.atk, def: k.def, spd: 112,
    av: 10000 / 112, alive: true, shield: 0, st: {}, breakMax: bm, breakGauge: bm, phase: 1, rot: 0,
    charging: null, stun: 0, invuln: false, fatigued: false, flash: 0, fly: 0, cast: 0, crit: 0
  };
}

function addCreate(type, slot, diff) {
  var d = ADD_DEFS[type];
  var k = BAL[diff] || BAL.normal;
  var hp = Math.round(d.hp * k.addHp);
  B.addSeq++;
  return {
    uid: "add_" + B.addSeq, kind: "add", addType: type, side: "enemy", name: d.name,
    hp: hp, maxHp: hp, atk: 0, def: d.def, spd: d.spd, av: 10000 / d.spd, alive: true, shield: 0,
    st: {}, slot: slot, flash: 0, bob: rr(0, 6.28)
  };
}

function bossSummon(type, n) {
  if (!B.boss) return 0;
  var added = 0;
  for (var t = 0; t < n; t++) {
    var used = {};
    for (var j = 0; j < B.adds.length; j++) if (B.adds[j].alive) used[B.adds[j].slot] = 1;
    var slot = -1;
    for (var s = 0; s < 3; s++) if (!used[s]) { slot = s; break; }
    if (slot < 0) break;
    var a = addCreate(type, slot, B.difficulty);
    B.adds.push(a);
    added++;
    var p = LAYOUT.addPos[slot];
    FX.ring(p.x, p.y, "#b79bff", 10, 150, 0.45, 5);
    FX.stars(p.x, p.y, "#d9c2ff", 14, 300);
    if (B.bless.addNuke) {
      a.hp = Math.max(1, a.hp - Math.round(a.maxHp * B.bless.addNuke));
      FX.text(p.x, p.y - 50, "弹窗拦截", { color: "#ffe27a", size: 22 });
    }
  }
  if (added) {
    AUDIO.sfx("popup");
    UI.toast("星铃召唤了 " + (type === "gear" ? "报时齿轮" : "弹窗小怪") + " ×" + added);
  }
  return added;
}

function bossNextSkill(boss) {
  if (boss.charging) {
    var rel = boss.charging;
    boss.charging = null;
    return rel;
  }
  var list = boss.phase === 1 ? P1_ROT : P2_ROT;
  var sk = list[boss.rot % list.length];
  boss.rot++;
  if (sk.charge) {
    boss.charging = sk.release;
    return sk;
  }
  return sk;
}

async function bossTurn() {
  var boss = B.boss;
  if (!boss || !boss.alive || B.over) return;
  await runQueuedUlts();
  if (!boss.alive || B.over) return;
  if (boss.stun > 0) {
    boss.stun--;
    FX.text(LAYOUT.bossX, 372, boss.fatigued ? "力竭" : "破防", { color: "#ffe27a", size: 44 });
    UI.setBubble(boss.fatigued ? "……（钟摆停住了）" : "……（钟面裂开了）", 1500);
    if (boss.stun === 0) {
      if (boss.fatigued) { boss.fatigued = false; boss.rot = 0; }
      boss.breakGauge = boss.breakMax;
    }
    await wait(700);
    return;
  }
  boss.breakGauge = Math.min(boss.breakMax, boss.breakGauge + boss.breakMax * 0.08);
  var sk = bossNextSkill(boss);
  await bossExecute(boss, sk);
}

async function bossExecute(boss, sk) {
  if (sk.line) UI.setBubble(sk.line, 2300);
  await runQueuedUlts();
  if (B.over || !boss.alive) return;
  if (sk.kind === "charge") {
    var isRewind = sk.release && sk.release.id === "rewind_release";
    FX.text(LAYOUT.bossX, 332, isRewind ? "时间倒流 · 蓄力" : "整点报时 · 蓄力", { color: "#ffd76a", size: 40 });
    FX.ring(LAYOUT.bossX, LAYOUT.bossY - 250, "#ffd76a", 250, 140, 0.85, 7, true);
    AUDIO.sfx("warning");
    UI.toast("星铃正在蓄力——用击破打断它！");
    await wait(900);
    return;
  }
  if (sk.kind === "rewind") {
    var heal = boss.maxHp * (sk.heal || 0.04);
    boss.hp = Math.min(boss.maxHp, boss.hp + heal);
    boss.breakGauge = boss.breakMax;
    FX.ring(LAYOUT.bossX, LAYOUT.bossY - 250, "#8fe8ff", 40, 320, 0.85, 9, true);
    FX.text(LAYOUT.bossX, 338, "时间倒流", { color: "#8fe8ff", size: 46 });
    FX.text(LAYOUT.bossX, 404, "+" + fmt(heal), { color: "#9dffb0", size: 32 });
    AUDIO.sfx("shield");
    CAM.shake(0.5);
    await wait(650);
    return;
  }
  if (sk.kind === "summon") {
    bossSummon(sk.summon, sk.num);
    await wait(300);
    if (sk.ratio) await bossAttack(boss, { mode: sk.mode || "single", hits: 1, ratio: sk.ratio, color: "#b79bff" });
    return;
  }
  await bossAttack(boss, sk);
}

async function bossAttack(boss, sk, opt) {
  opt = opt || {};
  var mode = sk.mode || "single";
  var hits = sk.hits || 1;
  var ratio = sk.ratio || 1;
  var scale = opt.mul || 1;
  var color = sk.color || "#b48cff";
  if (sk.big) {
    AUDIO.sfx("warning");
    FX.ring(LAYOUT.bossX, LAYOUT.bossY - 250, "#ff6f8f", 300, 80, 0.6, 10);
    await wait(380);
  }
  boss.cast = 1;
  var fixed = null;
  function pickFixed() {
    var al = B.allies.filter(function (a) { return a.alive; });
    if (!al.length) return null;
    al.sort(function (a, b) { return (a.hp / a.maxHp) - (b.hp / b.maxHp); });
    return al[0];
  }
  if (mode === "single") fixed = pickFixed();
  for (var h = 0; h < hits; h++) {
    var alive = B.allies.filter(function (a) { return a.alive; });
    if (!alive.length || B.over) break;
    var r = ratio * scale;
    if (sk.grow) r = ratio * Math.pow(1 + sk.grow, h) * scale;
    var targets = [];
    if (mode === "all") targets = alive;
    else if (mode === "random") targets = [alive[Math.floor(rnd() * alive.length)]];
    else {
      if (!fixed || !fixed.alive) fixed = pickFixed();
      targets = fixed ? [fixed] : [alive[0]];
    }
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      var p = unitPos(t);
      if (mode === "all") FX.slash(p.x, p.y - 24, (i % 2 ? 0.6 : -0.6), 140, color, 12, 0.2);
      else FX.beam(LAYOUT.bossX - 30, LAYOUT.bossY - 300 - (boss.fly || 0) * 160, p.x, p.y, color, 8, 0.2);
      await hitAlly(boss, t, r, {
        perfect: opt.perfect,
        penalize: (i === 0 && h === 0),
        hitstop: mode === "all" ? 26 : 36
      });
    }
    if (hits > 1) await wait(sk.hitGap === undefined ? 85 : sk.hitGap);
  }
  if (sk.push) {
    for (var j = 0; j < B.allies.length; j++) if (B.allies[j].alive) delayUnit(B.allies[j], sk.push);
    UI.toast("时针扫场：我方行动延后 " + Math.round(sk.push * 100) + "%");
  }
  boss.cast = 0;
}

/* ---------------- phase transition 1 -> 2 ---------------- */
function tween(durMs, fn) {
  if (B.headless) { fn(1); return Promise.resolve(); }
  return new Promise(function (res) {
    var t0 = performance.now();
    function step() {
      var k = Math.min(1, (performance.now() - t0) / durMs);
      fn(k);
      if (k < 1) requestAnimationFrame(step);
      else res();
    }
    step();
  });
}

async function runTransition2() {
  if (B.over) return;
  B.transition = true;
  B.busy = true;
  var boss = B.boss;
  boss.invuln = true;
  boss.charging = null;
  boss.stun = 0;
  UI.setBarrier(true);
  AUDIO.cue("stingerPhase", 0.95);
  CAM.focus(LAYOUT.bossX, 520, 1.12, 1.2);
  CAM.flashScreen("#bfe6ff", 0.6);
  for (var i = 0; i < B.adds.length; i++) {
    var a = B.adds[i];
    if (a.alive) {
      var ap = LAYOUT.addPos[a.slot];
      FX.stars(ap.x, ap.y, "#bfe6ff", 18, 380);
      FX.ring(ap.x, ap.y, "#bfe6ff", 10, 140, 0.5, 5);
    }
  }
  B.adds = [];
  await tween(700, function (k) { boss.fly = easeOut(k); });
  FX.ring(LAYOUT.bossX, 480, "#bfe6ff", 60, 560, 0.9, 10, true);
  FX.stars(LAYOUT.bossX, 470, "#bfe6ff", 50, 580, 1.4);
  UI.banner("星轨升空 · 逆行的十二点", "PHASE 2 · 钟盘倒转", 1900);
  R.stageTo("stage2", 900);
  UI.setBubble(TEXTS.phase2, 3000);
  AUDIO.setPhase(2);
  await wait(1900);

  boss.phase = 2;
  boss.spd = 126;
  B.trace.push("p2@" + B.round);
  boss.breakMax = Math.round(300 * (BAL[B.difficulty] || BAL.normal).brkMul);
  boss.breakGauge = 0;
  B.phase = 2;
  UI.setPhase(2);
  await tween(520, function (k) { boss.fly = 1 - easeIn(k); });
  boss.fly = 0;
  boss.invuln = false;
  UI.setBarrier(false);

  boss.av += avBase(boss) * 1.2;
  boss.stun = 1;
  addSt(boss, "vuln", 0.5, 2);
  CAM.reset();
  CAM.shake(0.75);
  CAM.flashScreen("#ffe9a8", 0.45);
  FX.ring(LAYOUT.bossX, LAYOUT.bossY - 240, "#ffe08a", 40, 340, 0.7, 8, true);
  FX.text(LAYOUT.bossX, 356, "破绽期", { color: "#ffe27a", size: 62 });
  UI.toast("破绽期：星铃落地硬直，受伤 +50%！");
  await wait(650);
  B.busy = false;
  B.transition = false;
  await openBlessing();
}

/* ---------------- Last Spell ---------------- */
function guardPrompt(wave) {
  return new Promise(function (resolve) {
    if (B.headless) { resolve(true); return; }
    if (B.auto) {
      UI.guardFlash();
      wait(560).then(function () { resolve(true); });
      return;
    }
    var done = false;
    function finish(ok) {
      if (done) return;
      done = true;
      B.guardActive = null;
      UI.hideGuard();
      if (ok) {
        AUDIO.sfx("bell");
        addCombo(20);
        FX.text(360, 486, "完美敲钟", { color: "#ffe27a", size: 42 });
        FX.ring(360, 560, "#ffe08a", 40, 240, 0.5, 8, true);
      }
      resolve(ok);
    }
    B.guardActive = finish;
    UI.showGuard(860, finish);
  });
}

async function runLastSpell() {
  if (B.over) return;
  B.transition = true;
  var boss = B.boss;
  boss.invuln = true;
  boss.charging = null;
  boss.stun = 0;
  UI.setBarrier(true);
  AUDIO.cue("stingerLast", 1.0);
  AUDIO.setPhase(3);
  R.stageTo("stage3", 700);
  B.phase = 3;
  boss.phase = 3;
  B.trace.push("last@" + B.round);
  UI.setPhase(3);
  boss.spd = 138;
  CAM.focus(LAYOUT.bossX, 500, 1.15, 2.0);
  CAM.flashScreen("#fff3c4", 0.75);
  for (var i = 0; i < B.adds.length; i++) {
    var a = B.adds[i];
    if (a.alive) { var ap = LAYOUT.addPos[a.slot]; FX.stars(ap.x, ap.y, "#ffe9a8", 18, 380); }
  }
  B.adds = [];
  await tween(650, function (k) { boss.fly = easeOut(k); });
  UI.banner("终幕 · 午夜零点 · 终焉报时", "LAST SPELL", 1500);
  UI.setBubble(TEXTS.lastSpell, 3200);
  FX.ring(LAYOUT.bossX, 470, "#ffe08a", 60, 580, 1.0, 12, true);
  await wait(1150);
  await playLastSpellWaves();
  if (B.over) { B.transition = false; return; }

  boss.invuln = false;
  UI.setBarrier(false);
  await tween(600, function (k) { boss.fly = 1 - easeIn(k); });
  boss.fly = 0;
  boss.fatigued = true;
  boss.stun = 2;
  addSt(boss, "vuln", 0.6, 3);
  boss.breakGauge = 0;
  boss.rot = 0;
  boss.av += avBase(boss) * 1.4;
  for (var j = 0; j < B.allies.length; j++) {
    var u = B.allies[j];
    if (u.alive) { u.energy = u.energyMax; advanceUnit(u, 0.5); }
  }
  CAM.reset();
  CAM.shake(0.9);
  CAM.flashScreen("#ffe9a8", 0.5);
  FX.text(LAYOUT.bossX, 356, "力竭", { color: "#ffe27a", size: 66 });
  FX.ring(LAYOUT.bossX, LAYOUT.bossY - 240, "#ffe08a", 40, 360, 0.8, 10, true);
  UI.banner("破绽 · 终焉之后", "全队能量回满 · 行动提前", 2200);
  AUDIO.sfx("break");
  await wait(900);
  B.transition = false;
}

async function playLastSpellWaves() {
  var boss = B.boss;
  var hell = B.difficulty === "hell";
  var waves = [
    { name: "指针雨", mode: "random", hits: 8, ratio: 0.36, color: "#bfe6ff" },
    { name: "弹窗风暴", mode: "all", hits: 1, ratio: 1.35, color: "#b79bff" },
    { name: "整点连鸣", mode: "random", hits: 6, ratio: 0.5, color: "#ffd76a", hitGap: 100 }
  ];
  if (hell) waves.push({ name: "逆流钟摆", mode: "all", hits: 4, ratio: 0.55, color: "#8fe8ff" });
  waves.push({ name: "零时", mode: "all", hits: 1, ratio: 2.7, big: true, color: "#ffe08a", final: true });
  var mul = hell ? 1.1 : 1.0;
  for (var i = 0; i < waves.length; i++) {
    var w = waves[i];
    if (B.over) return;
    FX.text(LAYOUT.bossX, 326, w.name, { color: w.color, size: 46 });
    AUDIO.sfx("warning");
    await wait(360);
    var perfect = await guardPrompt(w);
    if (B.over) return;
    await bossAttack(boss, w, { perfect: perfect, mul: mul });
    if (w.final) { CAM.flashScreen("#fff3c4", 0.85); CAM.shake(1.0); AUDIO.sfx("lastbell"); }
    if (B.over) return;
    var anyAlive = B.allies.some(function (a) { return a.alive; });
    if (!anyAlive) {
      var ended = await onPartyWipe();
      if (ended || B.over) return;
    }
    if (i < waves.length - 1) {
      await lastSpellWindow(i);
      if (B.over) return;
    }
  }
}

async function lastSpellWindow(i) {
  var alive = B.allies.filter(function (a) { return a.alive; });
  if (!alive.length) return;
  alive.sort(function (a, b) { return effSpd(b) - effSpd(a); });
  var u = alive[i % alive.length];
  UI.toast("紧急指令：" + u.name + " 获得额外行动");
  var p = unitPos(u);
  FX.text(p.x, p.y - 84, "额外行动", { color: "#ffe27a", size: 26 });
  FX.ring(p.x, p.y, "#ffe27a", 20, 100, 0.45, 5);
  await wait(420);
  await extraAllyTurn(u);
  await runQueuedUlts();
  await wait(180);
}