"use strict";

var AUTO = {
  prefers: ["raise", "breaker", "overtime", "slack", "adAgain", "refill", "fast", "blocker", "mute"],

  avgHp: function () {
    var s = 0, n = 0;
    for (var i = 0; i < B.allies.length; i++) {
      var a = B.allies[i];
      if (a.alive) { s += a.hp / a.maxHp; n++; }
    }
    return n ? s / n : 0;
  },

  minHp: function () {
    var m = 1;
    for (var i = 0; i < B.allies.length; i++) {
      var a = B.allies[i];
      if (a.alive) m = Math.min(m, a.hp / a.maxHp);
    }
    return m;
  },

  target: function () {
    var adds = B.adds.filter(function (a) { return a.alive; });
    if (adds.length) {
      adds.sort(function (a, b) { return a.hp - b.hp; });
      return adds[0].uid;
    }
    return "boss";
  },

  wantUlt: function (u) {
    var boss = B.boss;
    if (!u.alive || u.energy < u.energyMax) return false;
    if (!boss || !boss.alive || boss.invuln) return false;
    var avg = this.avgHp(), mn = this.minHp();
    var broken = boss.stun > 0 || boss.st.vuln || boss.fatigued;
    var chargingBig = boss.charging && boss.charging.big;
    if (u.id === "zhaotie") return avg < 0.78 || mn < 0.6 || chargingBig;
    if (u.id === "bailu") return avg < 0.78 || mn < 0.55 || chargingBig || (broken && boss.hp > 0);
    if (broken || B.phase === 3) return true;
    if (boss.breakGauge <= boss.breakMax * 0.4) return false;
    if (boss.charging) return false;
    return true;
  },

  plan: function (u, extra) {
    var boss = B.boss;
    var SP = B.sp;
    var broken = boss && (boss.stun > 0 || boss.st.vuln || boss.fatigued) && !boss.invuln;
    var target = this.target();
    var act = { type: "basic", target: target };
    var ult = this.wantUlt(u);
    var ultTarget = target;

    if (!u || !u.alive) return { act: act, ult: false, ultTarget: null };

    if (u.id === "zhaotie") {
      var noShield = 0;
      for (var i = 0; i < B.allies.length; i++) if (B.allies[i].alive && !(B.allies[i].shield > 0)) noShield++;
      var needShield = noShield >= 2 || (boss && boss.charging && boss.charging.big) || this.avgHp() < 0.62 || B.phase === 3;
      if (needShield && SP >= 1) act.type = "skill";
      return { act: act, ult: ult, ultTarget: "boss" };
    }

    if (u.id === "bailu") {
      if ((this.minHp() < 0.58 || this.avgHp() < 0.66) && SP >= 1) act.type = "skill";
      else if (broken && SP >= 3) act.type = "skill";
      return { act: act, ult: ult, ultTarget: "boss" };
    }

    // damage dealers
    if (broken) {
      if (SP >= 1) act.type = "skill";
    } else if (SP >= 3) {
      act.type = "skill";
    } else if (extra && SP >= 1) {
      act.type = "skill";
    }
    if (target !== "boss" && (u.id === "hero" || u.id === "chenmo")) {
      // keep single-target burst on the boss when it is close to breaking
      if (boss && !broken && boss.breakGauge < boss.breakMax * 0.35) act.target = "boss";
    }
    return { act: act, ult: ult, ultTarget: ultTarget };
  },

  pickBlessing: function () {
    for (var i = 0; i < this.prefers.length; i++) {
      var id = this.prefers[i];
      for (var j = 0; j < BLESSINGS.length; j++) {
        if (BLESSINGS[j].id === id && B.blessings.indexOf(id) < 0) return BLESSINGS[j];
      }
    }
    return BLESSINGS[0];
  }
};

async function autoAct(u, extra) {
  if (!u.alive || B.over) return;
  var plan = AUTO.plan(u, extra);
  if (plan.ult && u.alive && u.energy >= u.energyMax && B.boss && B.boss.alive && !B.boss.invuln) {
    B.busy = true;
    await castUlt(u, plan.ultTarget || undefined);
    B.busy = false;
    if (B.over) return;
  }
  await performAction(u, plan.act);
}