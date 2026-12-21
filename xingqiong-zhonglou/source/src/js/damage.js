"use strict";

function getSt(u, k) {
  return (u && u.st && u.st[k]) ? u.st[k] : null;
}

function addSt(u, k, val, turns) {
  if (!u || !u.alive) return;
  if (u.kind === "boss" && u.invuln) return;
  var cur = u.st[k];
  if (cur) {
    cur[0] = Math.max(cur[0], val);
    cur[1] = Math.max(cur[1], turns);
  } else {
    u.st[k] = [val, turns];
  }
}

function tickSt(u) {
  if (!u || !u.st) return;
  for (var k in u.st) {
    u.st[k][1] -= 1;
    if (u.st[k][1] <= 0) delete u.st[k];
  }
}

function effAtk(u) {
  var m = 1;
  var up = getSt(u, "atkUp"); if (up) m += up[0];
  var dn = getSt(u, "atkDown"); if (dn) m -= dn[0];
  if (u.side === "ally" && B.bless) m += (B.bless.atkBonus || 0);
  return u.atk * Math.max(0.2, m);
}

function effDef(u) {
  var m = 1;
  var dn = getSt(u, "defDown"); if (dn) m -= dn[0];
  return u.def * Math.max(0.2, m);
}

function effSpd(u) {
  var m = 1;
  var sp = getSt(u, "spdUp"); if (sp) m += sp[0];
  if (u.side === "ally" && B.bless) m += (B.bless.spdBonus || 0);
  return u.spd * m;
}

function avBase(u) { return 10000 / effSpd(u); }

function advanceUnit(u, pct) {
  if (!u || !u.alive) return;
  u.av = Math.max(0, u.av - pct * avBase(u));
}

function delayUnit(u, pct) {
  if (!u || !u.alive) return;
  u.av += pct * avBase(u);
}

function addCombo(v) {
  if (B.headless && v > 0) { /* keep combo for tests */ }
  B.combo = clamp(B.combo + v, 0, 650);
  if (B.combo > B.maxCombo) B.maxCombo = B.combo;
  var idx = rankOf(B.combo);
  if (idx > B.rankIdx) {
    B.rankIdx = idx;
    var rp = unitPos(B.allies[0]);
    FX.text(604, 430, RANKS[idx], { color: RANK_COLORS[idx], size: 56 + idx * 5, life: 1.0 });
    FX.ring(604, 420, RANK_COLORS[idx], 20, 120 + idx * 14, 0.5, 5);
    if (idx >= 4) AUDIO.sfx("crit");
  }
  if (idx > B.maxRankIdx) { B.maxRankIdx = idx; B.maxRank = RANKS[idx]; }
}

function gainEnergy(u, v) {
  if (!u || !u.alive || v <= 0) return;
  u.energy = Math.min(u.energyMax, u.energy + v);
}

function addSp(v) {
  B.sp = clamp(B.sp + v, 0, B.spMax);
  if (v > 0) AUDIO.sfx("sp");
}

function addShield(u, amount, silent) {
  if (!u || !u.alive) return;
  var val = Math.round(amount);
  u.shield = Math.max(u.shield || 0, val);
  if (!silent) {
    var p = unitPos(u);
    FX.ring(p.x, p.y, "#ffe3a0", 20, 90, 0.4, 4);
    FX.text(p.x, p.y - 46, "盾 +" + fmt(val), { color: "#ffe3a0", size: 21 });
  }
}

function healAlly(u, amount, silent) {
  if (!u || !u.alive) return 0;
  var real = Math.min(u.maxHp - u.hp, Math.round(amount));
  if (real <= 0) return 0;
  u.hp += real;
  if (!silent) {
    var p = unitPos(u);
    FX.text(p.x, p.y - 30, "+" + fmt(real), { color: "#9dffb0", size: 28 });
    FX.glow(p.x, p.y, 70, "rgba(130,255,170,0.5)", 0.45);
  }
  return real;
}

function clampBossHp() {
  var b = B.boss;
  if (!b) return;
  if (b.invuln) { if (b.hp < 1) b.hp = 1; return; }
  if (b.phase === 1) {
    var c1 = b.maxHp * 0.6;
    if (b.hp <= c1) { b.hp = c1; if (!B.pending) B.pending = 2; }
  } else if (b.phase === 2) {
    var c2 = b.maxHp * 0.25;
    if (b.hp <= c2) { b.hp = c2; if (!B.pending) B.pending = 3; }
  } else {
    if (b.hp <= 0) { b.hp = 0; if (!B.pendingEnd) B.pendingEnd = true; }
  }
}

async function killAdd(add) {
  if (!add.alive) return;
  add.alive = false;
  add.hp = 0;
  var p = unitPos(add);
  FX.shards(p.x, p.y, add.addType === "gear" ? "#ffd76a" : "#b79bff", 16, 420);
  FX.ring(p.x, p.y, "#ffe0a0", 10, 130, 0.42, 5);
  FX.text(p.x, p.y - 46, "清除", { color: "#ffe27a", size: 30 });
  addCombo(10);
  addSp(1);
  AUDIO.sfx("break");
  await wait(100);
}

async function hitEnemy(src, tgt, ratio, brk, opt) {
  opt = opt || {};
  if (!tgt || !tgt.alive) return { dmg: 0, crit: false };
  var crit = rnd() < (src.crit || 0.1) + (opt.critAdd || 0);
  var atk = effAtk(src);
  var def = effDef(tgt);
  var dmg = atk * ratio * (1000 / (1000 + def));
  var vul = getSt(tgt, "vuln"); if (vul) dmg *= 1 + vul[0];
  var fr = getSt(tgt, "fragile"); if (fr) dmg *= 1 + fr[0];
  if (opt.extraVuln && vul) dmg *= 1 + opt.extraVuln;
  if (src.side === "ally" && src.kind === "ally" && opt.isUlt) {
    dmg *= 1 + (B.bless.ultBonus || 0) + B.rankIdx * 0.025;
  }
  if (tgt.kind === "boss" && tgt.invuln) dmg *= 0.05;
  if (crit) dmg *= 1.5;
  dmg *= 0.94 + rnd() * 0.12;
  dmg = Math.max(1, Math.round(dmg));

  var absorbed = 0;
  if (tgt.shield > 0) {
    absorbed = Math.min(tgt.shield, dmg);
    tgt.shield -= absorbed;
    dmg -= absorbed;
  }
  tgt.hp -= dmg;
  B.stats.dealt += dmg;
  tgt.flash = 1;
  var pos = unitPos(tgt);

  if (dmg > 0) {
    FX.text(pos.x + rr(-26, 26), pos.y - 26 + rr(-12, 12), fmt(dmg), {
      color: crit ? "#ffe36e" : "#ffffff", size: crit ? 46 : 33, sub: crit ? "暴击" : null
    });
  } else if (absorbed > 0) {
    FX.text(pos.x, pos.y - 20, "护盾格挡", { color: "#ffe3a0", size: 24 });
  }
  FX.sparks(pos.x + rr(-18, 18), pos.y + rr(-18, 18), crit ? "#ffe36e" : (opt.color || "#ffd9a0"), crit ? 15 : 8, 320);
  if (crit) { AUDIO.sfx("crit"); CAM.shake(0.2); addCombo(6); }
  else { if (!opt.silent) AUDIO.sfx("hit"); CAM.shake(0.09); }

  if (tgt.kind === "boss") {
    if (!tgt.invuln && brk > 0 && tgt.stun <= 0) {
      var effBrk = brk * (1 + (B.bless.breakBonus || 0));
      tgt.breakGauge = Math.max(0, tgt.breakGauge - effBrk);
      if (tgt.breakGauge <= 0) await triggerBreak(src);
    }
    clampBossHp();
  } else if (tgt.kind === "add" && tgt.hp <= 0) {
    await killAdd(tgt);
  }
  await wait(opt.hitstop === undefined ? 50 : opt.hitstop);
  return { dmg: dmg, crit: crit };
}

async function hitAlly(src, ally, ratio, opt) {
  opt = opt || {};
  if (!ally || !ally.alive) return 0;
  var atk = effAtk(src) * (opt.atkMul || 1);
  var dmg = atk * ratio * (1000 / (1000 + effDef(ally)));
  var dr = getSt(ally, "dmgReduce"); if (dr) dmg *= (1 - dr[0]);
  if (opt.perfect) dmg *= 0.65;
  dmg *= 0.95 + rnd() * 0.1;
  dmg = Math.max(1, Math.round(dmg));
  var absorbed = 0;
  if (ally.shield > 0) {
    absorbed = Math.min(ally.shield, dmg);
    ally.shield -= absorbed;
    dmg -= absorbed;
  }
  var pos = unitPos(ally);
  if (dmg > 0) {
    if (ally.hp - dmg <= 0 && B.bless.reviveOnce && !B.bless.reviveUsed) {
      B.bless.reviveUsed = true;
      dmg = Math.max(1, ally.hp - 1);
      FX.text(pos.x, pos.y - 70, "免打扰", { color: "#ffe27a", size: 28 });
    }
    ally.hp -= dmg;
    ally.flash = 1;
    B.hitsTaken++;
    B.roundDamaged = true;
    FX.text(pos.x + rr(-22, 22), pos.y - 20, "-" + fmt(dmg), { color: "#ff879e", size: 34 });
    FX.sparks(pos.x, pos.y, "#ff9db0", 8, 280);
    if (opt.penalize !== false) addCombo(-45);
    if (opt.sfx !== false) AUDIO.sfx("hit");
    CAM.shake(opt.shake === undefined ? 0.22 : opt.shake);
    if (ally.hp <= 0) {
      ally.hp = 0; ally.alive = false; ally.energy = 0; ally.shield = 0;
      addCombo(-80);
      FX.text(pos.x, pos.y - 84, "倒下", { color: "#ff6f8f", size: 30 });
      FX.shards(pos.x, pos.y, "#ff9db0", 12, 380);
    }
  } else {
    FX.text(pos.x, pos.y - 20, "护盾格挡", { color: "#ffe3a0", size: 24 });
  }
  await wait(opt.hitstop === undefined ? 40 : opt.hitstop);
  return dmg;
}

async function followUpAttack(u) {
  if (!B.boss || !B.boss.alive || B.over) return;
  var p = unitPos(B.boss);
  FX.text(p.x, p.y - 150, "追笔", { color: "#9fd4ff", size: 28 });
  AUDIO.sfx("follow");
  addCombo(12);
  FX.slash(p.x, p.y, rr(-0.5, 0.5), 280, "#bfe6ff", 24, 0.26);
  await wait(130);
  await hitEnemy(u, B.boss, 1.2, 14, { hitstop: 36, color: "#bfe6ff" });
}

async function triggerBreak(src) {
  var boss = B.boss;
  if (!boss || boss.stun > 0 || boss.invuln) return;
  boss.breakGauge = 0;
  boss.stun = 1;
  addSt(boss, "vuln", 0.5, 2);
  if (boss.charging) {
    boss.charging = null;
    FX.text(LAYOUT.bossX, 330, "蓄力打断！", { color: "#ffd76a", size: 36 });
  }
  B.breaks++;
  addCombo(30);
  FX.text(LAYOUT.bossX, 348, "击破", { color: "#ffe27a", size: 72 });
  FX.ring(LAYOUT.bossX, LAYOUT.bossY - 250, "#ffe08a", 30, 310, 0.6, 9, true);
  FX.stars(LAYOUT.bossX, LAYOUT.bossY - 300, "#ffd76a", 26, 600);
  FX.shards(LAYOUT.bossX, LAYOUT.bossY - 300, "#ffe9a8", 12, 520);
  CAM.shake(0.9);
  CAM.flashScreen("#fff2c0", 0.4);
  AUDIO.sfx("break");
  await wait(150);

  var hero = allyById("hero"); if (hero && hero.alive) addSp(1);
  var shen = allyById("shen");
  if (shen && shen.alive) {
    advanceUnit(shen, 0.25);
    var sp = unitPos(shen);
    FX.text(sp.x, sp.y - 70, "残影 · 拉条", { color: "#d7b3ff", size: 22 });
  }
  if (B.bless.breakEnergy) {
    for (var i = 0; i < B.allies.length; i++) if (B.allies[i].alive) gainEnergy(B.allies[i], B.bless.breakEnergy);
  }
  var linyi = allyById("linyi");
  if (linyi && linyi.alive && !B.followUpUsed && boss.alive && !B.over) {
    B.followUpUsed = true;
    await followUpAttack(linyi);
  }
}