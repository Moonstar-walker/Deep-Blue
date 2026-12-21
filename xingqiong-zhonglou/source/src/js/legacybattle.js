"use strict";

/* =====================================================================
   Legacy battle engine — chapters 1 & 2 (教学楼 / 图书馆, 6 stages).
   DOM based turn battle ported from the original 异变纪元 demo.
   ===================================================================== */

var LegacyBattle = (function () {
  var LB = { stage: null, stageIndex: 0, allies: [], enemies: [], reserve: [], logs: [],
    round: 1, over: false, resolve: null, target: null, reinforceDone: {}, speedMul: 2, active: false };
  var uid = 0, epoch = 0;

  function $(id) { return document.getElementById(id); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms / LB.speedMul); }); }
  function toast(t) { UI.toast(t, 1600); }
  function sfx(n) { try { AUDIO.sfx(n); } catch (e) {} }
  function stageEl() { return $("scr-battle"); }

  /* ---------------- units ---------------- */
  function newHeroUnit() {
    var S = Shell.S, h = Shell.heroStats();
    var buff3 = S.buffTurns > 0;
    var mul = buff3 ? 1.2 : (S.nextBuff ? 1.15 : 1);
    return { uid: "h" + (++uid), side: "ally", kind: "hero", name: Shell.hostName(), ch: "宿", slot: -1,
      hp: h.maxHp, maxHp: h.maxHp, atk: Math.round(h.atk * mul), atkBase: h.atk, buff3: buff3,
      def: h.def, spd: h.spd, energy: 0, alive: true, boss: false, guard: 0, stunned: 0, buffs: {}, s1cd: 0, s2cd: 0 };
  }
  function newCompUnit(c) {
    var S = Shell.S, s = Shell.compStats(c);
    var buff3 = S.buffTurns > 0;
    var mul = buff3 ? 1.2 : (S.nextBuff ? 1.15 : 1);
    return { uid: "c" + (++uid), side: "ally", kind: "comp", name: c.name, ch: c.ch, comp: c, slot: -1,
      hp: s.maxHp, maxHp: s.maxHp, atk: Math.round(s.atk * mul), atkBase: s.atk, buff3: buff3,
      def: s.def, spd: s.spd, energy: 0, alive: true, boss: false, guard: 0, stunned: 0, buffs: {} };
  }
  function newEnemyUnit(d) {
    return { uid: "e" + (++uid), side: "enemy", kind: d.k, name: d.n, ch: "诡", slot: -1,
      hp: d.hp, maxHp: d.hp, atk: d.atk, def: d.def, spd: d.spd,
      energy: 0, alive: true, boss: !!d.boss, guard: 0, stunned: 0, buffs: {} };
  }

  function monsterSVG(kind) {
    var eyes = '<circle cx="27" cy="40" r="2.2" fill="#c9a8ff"/><circle cx="37" cy="40" r="2.2" fill="#c9a8ff"/>';
    if (kind === "mage") return '<svg class="msvg k-mage" viewBox="0 0 64 88">' +
      '<path d="M22 88 Q20 50 27 34 Q28 18 32 12 Q36 18 37 34 Q44 50 42 88 Z" fill="#07050e"/>' +
      '<path d="M32 10 L24 26 Q32 20 40 26 Z" fill="#07050e"/>' +
      '<path d="M27 34 Q32 30 37 34 L36 43 Q32 39 28 43 Z" fill="#120c22"/>' +
      '<circle cx="29.6" cy="37.5" r="1.7" fill="#c9a8ff"/><circle cx="34.4" cy="37.5" r="1.7" fill="#c9a8ff"/>' +
      '<rect x="50" y="20" width="2.6" height="68" rx="1.3" fill="#07050e"/>' +
      '<circle cx="51.3" cy="18" r="5.2" fill="#160e28" stroke="#8b5cf6" stroke-width="1.3"/></svg>';
    if (kind === "beast") return '<svg class="msvg k-beast" viewBox="0 0 64 84">' +
      '<path d="M8 84 Q4 58 13 44 Q16 30 26 26 Q32 22 38 26 Q48 30 51 44 Q60 58 56 84 Z" fill="#07050e"/>' +
      '<path d="M18 28 L9 10 L25 24 Z" fill="#07050e"/><path d="M46 28 L55 10 L39 24 Z" fill="#07050e"/>' + eyes +
      '<path d="M22 58 Q32 52 42 58" stroke="#150e26" stroke-width="3" fill="none"/>' +
      '<path d="M13 84 L8 84 L11 72 Z" fill="#07050e"/><path d="M51 84 L56 84 L53 72 Z" fill="#07050e"/></svg>';
    if (kind === "claw") return '<svg class="msvg k-claw" viewBox="0 0 64 88">' +
      '<path d="M25 88 Q23 52 27 38 Q29 22 32 18 Q35 22 37 38 Q41 52 39 88 Z" fill="#07050e"/>' +
      '<path d="M26 44 Q10 48 5 66 L9 68 Q17 56 28 54 Z" fill="#07050e"/>' +
      '<path d="M38 44 Q54 48 59 66 L55 68 Q47 56 36 54 Z" fill="#07050e"/>' +
      '<path d="M5 66 L2 77 L8 72 Z" fill="#07050e"/><path d="M9 68 L8 80 L13 73 Z" fill="#07050e"/>' +
      '<path d="M59 66 L62 77 L56 72 Z" fill="#07050e"/><path d="M55 68 L56 80 L51 73 Z" fill="#07050e"/>' +
      '<circle cx="30" cy="34" r="1.7" fill="#c9a8ff"/><circle cx="34" cy="34" r="1.7" fill="#c9a8ff"/></svg>';
    if (kind === "boss") return '<svg class="msvg k-boss" viewBox="0 0 64 92">' +
      '<path d="M10 92 Q6 60 15 44 Q18 28 32 26 Q46 28 49 44 Q58 60 54 92 Z" fill="#07050e"/>' +
      '<path d="M20 30 L8 8 L28 24 Z" fill="#07050e"/><path d="M44 30 L56 8 L36 24 Z" fill="#07050e"/>' +
      '<circle cx="26" cy="42" r="2.6" fill="#c9a8ff"/><circle cx="38" cy="42" r="2.6" fill="#c9a8ff"/>' +
      '<path d="M24 58 Q32 52 40 58" stroke="#1b1230" stroke-width="3" fill="none"/></svg>';
    return '<svg class="msvg k-imp" viewBox="0 0 64 84">' +
      '<path d="M15 84 Q10 58 17 46 Q13 34 20 26 L25 33 Q28 28 32 28 Q36 28 39 33 L44 26 Q51 34 47 46 Q54 58 49 84 Z" fill="#07050e"/>' +
      '<path d="M15 48 L3 40 L12 58 Z" fill="#07050e"/><path d="M49 48 L61 40 L52 58 Z" fill="#07050e"/>' +
      '<path d="M20 26 L17 13 L27 22 Z" fill="#07050e"/><path d="M44 26 L47 13 L37 22 Z" fill="#07050e"/>' +
      '<circle cx="27" cy="38" r="2.1" fill="#c9a8ff"/><circle cx="37" cy="38" r="2.1" fill="#c9a8ff"/>' +
      '<path d="M20 84 L14 84 L18 74 Z" fill="#07050e"/><path d="M44 84 L50 84 L46 74 Z" fill="#07050e"/></svg>';
  }

  function unitInner(u) {
    var art, fig = false;
    if (u.kind === "hero") { art = '<img src="' + Shell.IMG.heroFig + '" alt="">'; fig = true; }
    else if (u.kind === "comp") { art = '<img src="' + (u.comp.fig || u.comp.icon) + '" alt="">'; fig = true; }
    else art = monsterSVG(u.kind);
    return '<div class="unit" id="' + u.uid + '">' +
      '<div class="art' + (fig ? " fig" : "") + '">' + art + '</div>' +
      '<div class="ring"></div><div class="nm">' + u.name + '</div>' +
      '<div class="statline hp"><i></i><b>' + Math.ceil(u.hp) + '</b></div>' +
      '<div class="statline en"><i></i></div><div class="statusIcons" id="st_' + u.uid + '"></div></div>';
  }

  function buildField() {
    var a = $("campAlly"), e = $("campEnemy");
    a.innerHTML = ""; e.innerHTML = "";
    for (var i = 0; i < 6; i++) {
      var s = document.createElement("div");
      s.className = "slot ally-slot empty" + (i % 2 === 1 ? " front" : " back"); s.id = "aslot" + i;
      a.appendChild(s);
      var t = document.createElement("div");
      t.className = "slot enemy-slot empty" + (i % 2 === 0 ? " front" : " back"); t.id = "eslot" + i;
      e.appendChild(t);
    }
  }
  function slotEl(u) { return $((u.side === "ally" ? "aslot" : "eslot") + u.slot); }
  function placeUnit(u) {
    var host = slotEl(u); if (!host) return;
    host.classList.remove("empty");
    host.innerHTML = unitInner(u);
    updateUnit(u);
  }
  function clearSlot(side, slot) {
    var host = $((side === "ally" ? "aslot" : "eslot") + slot); if (!host) return;
    host.classList.add("empty"); host.innerHTML = "";
  }
  function freeAllySlot() { for (var i = 0; i < 6; i++) if (!LB.allies.some(function (a) { return a.alive && a.slot === i; })) return i; return -1; }
  function freeEnemySlot() { for (var i = 0; i < 6; i++) if (!LB.enemies.some(function (a) { return a.alive && a.slot === i; })) return i; return -1; }

  function updateUnit(u) {
    var el = $(u.uid); if (!el) return;
    var pct = Math.max(0, u.hp / u.maxHp * 100);
    var hpFill = el.querySelector(".statline.hp i"), hpTxt = el.querySelector(".statline.hp b");
    if (hpFill) {
      hpFill.style.width = pct + "%";
      hpFill.style.background = pct > 30 ? "linear-gradient(90deg,#7d1a2b,#d9435c)" : "linear-gradient(90deg,#5e1220,#b32b3f)";
    }
    if (hpTxt) hpTxt.textContent = Math.ceil(Math.max(0, u.hp));
    var enFill = el.querySelector(".statline.en i");
    if (enFill) enFill.style.width = Math.min(100, u.energy) + "%";
    var st = $("st_" + u.uid);
    if (st) st.innerHTML = (u.stunned > 0 ? "<span class='sicon'>晕</span>" : "") + (u.buffs.defDown ? "<span class='sicon'>破</span>" : "");
  }

  function aliveAllies() { return LB.allies.filter(function (u) { return u.alive; }); }
  function aliveEnemies() { return LB.enemies.filter(function (u) { return u.alive; }); }

  function log(t) {
    LB.logs.push(t); if (LB.logs.length > 14) LB.logs.shift();
    var w = $("logWin"); if (!w) return;
    w.innerHTML = LB.logs.slice(-5).map(function (x) { return "<div>" + x + "</div>"; }).join("");
  }
  function popText(u, text, cls) {
    var el = $(u.uid), pops = $("pops");
    if (!el || !pops) return;
    var r = el.getBoundingClientRect(), f = $("field").getBoundingClientRect();
    var d = document.createElement("div");
    d.className = "pop " + (cls || "");
    d.textContent = text;
    d.style.left = (r.left - f.left + r.width / 2) + "px";
    d.style.top = (r.top - f.top + r.height * 0.28) + "px";
    pops.appendChild(d);
    setTimeout(function () { d.remove(); }, 1100);
  }
  function hurtFx(u) { var el = $(u.uid); if (!el) return; el.classList.remove("hurt"); void el.offsetWidth; el.classList.add("hurt"); }
  function actFx(u) { var el = $(u.uid); if (!el) return; el.classList.add("act"); setTimeout(function () { el.classList.remove("act"); }, 300); }
  function shake() { var f = $("field"); if (!f) return; f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake"); }

  function calcDmg(atk, def, ratio) {
    var reduce = 1 - def / (def + 800);
    var crit = Math.random() < 0.06;
    return { dmg: Math.max(1, atk * ratio * reduce * (crit ? 1.5 : 1) * rnd(0.95, 1.05)), crit: crit };
  }

  async function hit(src, tgt, ratio) {
    var my = epoch;
    var r = calcDmg(src.atk, tgt.def, ratio);
    var real = Math.round(r.dmg * (tgt.guard > 0 ? 0.5 : 1));
    tgt.hp -= real;
    tgt.energy = Math.min(100, (tgt.energy || 0) + 10);
    hurtFx(tgt); if (r.crit) shake();
    sfx(r.crit ? "crit" : "hit");
    popText(tgt, real + (r.crit ? " 暴击" : ""), r.crit ? "crit" : "");
    if (tgt.hp <= 0) { tgt.hp = 0; tgt.alive = false; }
    updateUnit(tgt); syncStrip();
    await sleep(380);
    if (my !== epoch) return;
    if (!tgt.alive) {
      log(tgt.name + " 退场。");
      await sleep(200);
      if (my !== epoch) return;
      clearSlot(tgt.side, tgt.slot);
    }
  }
  function healUnit(u, amount, label) {
    var real = Math.min(u.maxHp - u.hp, Math.round(amount));
    u.hp += real;
    updateUnit(u); popText(u, "+" + real, "heal");
    sfx("heal");
    if (label) log(label);
  }

  /* ---------------- battle flow ---------------- */
  function start(index) {
    if (LB.resolve) { var stale = LB.resolve; LB.resolve = null; try { stale(); } catch (e) {} }
    epoch++;
    var my = epoch;
    LB.active = true;
    LB.stageIndex = index;
    var st = Shell.STAGES[index];
    LB.stage = st; LB.round = 1; LB.over = false; LB.resolve = null;
    LB.reinforceDone = {}; LB.target = null; LB.logs = [];
    LB.allies = []; LB.enemies = []; LB.reserve = [];

    var S = Shell.S;
    var hero = newHeroUnit(); hero.slot = 0; LB.allies.push(hero);
    S.team.map(function (id) { return Shell.compsById(id); }).filter(Boolean).map(newCompUnit).forEach(function (u, i) {
      if (i < 2) { u.slot = i + 1; LB.allies.push(u); }
      else LB.reserve.push(u);
    });
    LB.enemies = st.enemies.map(function (d, i) { var u = newEnemyUnit(d); u.slot = i; return u; });

    $("btStage").textContent = st.chapter || "教学楼 · 第一章";
    $("btRound").textContent = "回合 1/30";
    $("field").style.backgroundImage = "url('" + (st.bg || Shell.IMG.bgTeach) + "')";
    $("field").style.filter = "";
    $("pFaceImg").src = Shell.IMG.heroQ;
    $("pName").textContent = Shell.hostName();
    $("pops").innerHTML = "";
    buildField();
    LB.allies.forEach(placeUnit);
    LB.enemies.forEach(placeUnit);

    var t0 = LB.enemies[0];
    if (t0) { LB.target = t0.uid; var el = $(t0.uid); if (el) el.classList.add("target"); }

    log("诡异降临。" + (st.chapter.indexOf("图书") >= 0 ? "书架之间，纸页沙沙作响。" : "走廊的灯，只剩三盏。"));
    syncStrip(); showCmd(false); updateCmdMeta(); renderQueue([]);
    Shell.open("battle");
    APP.state = "legacy";
    setTimeout(function () { if (my === epoch) runRound(my); }, 640);
  }

  function quit() {
    if (!LB.active) return;
    LB.over = true; LB.active = false; epoch++;
    if (LB.resolve) { var r = LB.resolve; LB.resolve = null; try { r(); } catch (e) {} }
    Shell.open("stages");
  }

  function syncStrip() {
    var h = LB.allies.find(function (u) { return u.kind === "hero"; });
    if (!h) return;
    if ($("hsHp")) $("hsHp").textContent = Math.ceil(h.hp) + "/" + h.maxHp;
    if ($("hsEn")) $("hsEn").textContent = Math.floor(h.energy);
    var pl = document.querySelector("#scr-battle .pline.hp i"), pe = document.querySelector("#scr-battle .pline.en i");
    if (pl) pl.style.width = Math.max(0, h.hp / h.maxHp * 100) + "%";
    if (pe) pe.style.width = Math.min(100, h.energy) + "%";
  }

  function updateCmdMeta() {
    var h = LB.allies.find(function (u) { return u.kind === "hero"; });
    var ic = $("itemCount"), rc = $("refillCount"), sc = $("skCost");
    if (ic) ic.textContent = "×" + Shell.bagCount("hp") + "·" + Shell.bagCount("en");
    if (rc) rc.textContent = "后备 " + LB.reserve.length;
    if (sc) sc.textContent = !h ? "能量" : (h.s1cd > 0 ? "剑意 CD " + h.s1cd : "100/60 能量");
    var ib = $("cmds").querySelector('[data-act="item"]');
    if (ib) ib.disabled = Shell.bagCount("hp") + Shell.bagCount("en") <= 0;
    var rb = $("cmds").querySelector('[data-act="refill"]');
    if (rb) rb.disabled = LB.reserve.length === 0;
    var sb = $("cmds").querySelector('[data-act="skill"]');
    if (sb) sb.disabled = !h || h.energy < 60;
  }

  function showCmd(on) {
    $("cmds").classList.toggle("hidden", !on);
    $("subMenu").classList.add("hidden");
    if (!on) return;
    updateCmdMeta();
    $("hint").textContent = "选择行动 · 点敌人可切换集火目标";
  }

  function waitPlayer() {
    return new Promise(function (res) {
      LB.resolve = res;
      showCmd(true);
      var root = stageEl();
      root.querySelectorAll(".slot.enemy-slot").forEach(function (host) {
        host.onclick = function () {
          var inner = host.firstElementChild;
          if (!inner) return;
          var u = LB.enemies.find(function (x) { return x.uid === inner.id && x.alive; });
          if (!u) return;
          LB.target = u.uid;
          root.querySelectorAll(".unit").forEach(function (n) { n.classList.remove("target"); });
          inner.classList.add("target");
          sfx("select");
        };
      });
      root.querySelectorAll(".unit").forEach(function (n) { n.classList.remove("target"); });
      var t = LB.enemies.find(function (x) { return x.uid === LB.target && x.alive; });
      if (t && $(t.uid)) $(t.uid).classList.add("target");
    });
  }

  function subButtons(defs) {
    var sub = $("subMenu");
    sub.classList.remove("hidden"); sub.innerHTML = "";
    defs.forEach(function (d) {
      var b = document.createElement("button");
      b.innerHTML = d.label + '<br><span style="font-size:8.5px;color:#8d84a8">' + d.tip + "</span>";
      b.disabled = !d.ok;
      b.onclick = d.fn;
      sub.appendChild(b);
    });
  }

  function openSkillMenu() {
    var h = LB.allies.find(function (u) { return u.kind === "hero"; }); if (!h) return;
    var S = Shell.S, sk = S.skillBonus + Shell.eqSum().skill;
    subButtons([
      { label: "粉笔剑意 · 100 能量", tip: h.s1cd > 0 ? "冷却中 " + h.s1cd + " 回合" : "单体 " + Math.round((2.6 + sk) * 100) + "% + 破甲", ok: h.energy >= 100 && h.s1cd === 0, fn: function () { doAction("skill1"); } },
      { label: "熄灯 · 60 能量", tip: h.s2cd > 0 ? "冷却中 " + h.s2cd + " 回合" : "全体 " + Math.round((1.2 + sk) * 100) + "%", ok: h.energy >= 60 && h.s2cd === 0, fn: function () { doAction("skill2"); } }
    ]);
  }
  function openItemMenu() {
    subButtons([
      { label: "回血药剂 ×" + Shell.bagCount("hp"), tip: "回复 30% 生命", ok: Shell.bagCount("hp") > 0, fn: function () { doAction("item_hp"); } },
      { label: "能量药剂 ×" + Shell.bagCount("en"), tip: "回复 3 格能量", ok: Shell.bagCount("en") > 0, fn: function () { doAction("item_en"); } }
    ]);
  }
  function openRefillMenu() {
    if (LB.reserve.length === 0) { toast("没有后备单位"); return; }
    subButtons(LB.reserve.map(function (u) {
      return { label: u.name + " · " + u.comp.role, tip: "补上空位，占用本次行动", ok: true, fn: function () { doRefill(u); } };
    }));
  }

  async function doRefill(u) {
    var done = LB.resolve; if (!done) return;
    var slot = freeAllySlot();
    if (slot < 0) { toast("场上已满 6 人"); return; }
    LB.resolve = null;
    showCmd(false);
    u.slot = slot;
    LB.reserve = LB.reserve.filter(function (x) { return x !== u; });
    LB.allies.push(u);
    placeUnit(u); updateUnit(u); actFx(u); sfx("select");
    log("【增援】" + u.name + " 踏上战场。");
    await sleep(420);
    updateCmdMeta();
    done();
  }

  async function doAction(act) {
    var my = epoch;
    var h = LB.allies.find(function (u) { return u.kind === "hero"; });
    if (!LB.resolve || !h || !h.alive) return;
    var done = LB.resolve; LB.resolve = null;
    showCmd(false);
    var S = Shell.S, sk = S.skillBonus + Shell.eqSum().skill;
    if (act === "attack") {
      var t = LB.enemies.find(function (x) { return x.uid === LB.target && x.alive; }) || aliveEnemies()[0];
      actFx(h); sfx("swing");
      log(Shell.hostName() + " 抽出粉笔，一击。");
      var el = $(h.uid); if (el) el.style.transform = "translateX(14px)";
      await sleep(180); if (el) el.style.transform = "";
      if (t) await hit(h, t, 1.0);
      h.energy = Math.min(100, h.energy + 30);
    } else if (act === "skill1") {
      h.energy -= 100; h.s1cd = 2;
      var t1 = LB.enemies.find(function (x) { return x.uid === LB.target && x.alive; }) || aliveEnemies()[0];
      actFx(h); sfx("skill");
      log("【粉笔剑意】粉笔化剑，三尺之内。");
      var el1 = $(h.uid); if (el1) el1.style.transform = "translateX(24px)";
      await sleep(240); if (el1) el1.style.transform = "";
      if (t1) {
        await hit(h, t1, 2.6 + sk);
        if (my !== epoch) return;
        if (t1.alive) { t1.def = Math.round(t1.def * 0.7); t1.buffs.defDown = true; updateUnit(t1); }
      }
    } else if (act === "skill2") {
      h.energy -= 60; h.s2cd = 2;
      actFx(h); sfx("skill");
      log("【熄灯】走廊的灯，全灭了。");
      $("field").style.filter = "brightness(.35)";
      await sleep(300); if ($("field")) $("field").style.filter = "";
      var list = aliveEnemies().slice();
      for (var i = 0; i < list.length; i++) { await hit(h, list[i], 1.2 + sk); if (my !== epoch) return; }
    } else if (act === "defend") {
      h.guard = 1; h.energy = Math.min(100, h.energy + 40);
      sfx("shield");
      log("宿主退到墙边，本回合减伤 50%。");
      popText(h, "防御", "heal");
      await sleep(420);
    } else if (act === "item_hp") {
      if (Shell.bagCount("hp") <= 0) { toast("回血药剂用完了"); return; }
      S.bag.hp -= 1; Shell.save();
      healUnit(h, h.maxHp * 0.3, "回血药剂：回复 30% 生命。");
      await sleep(520);
    } else if (act === "item_en") {
      if (Shell.bagCount("en") <= 0) { toast("能量药剂用完了"); return; }
      S.bag.en -= 1; Shell.save();
      h.energy = Math.min(100, h.energy + 30);
      sfx("heal");
      log("能量药剂：能量 +3 格。");
      popText(h, "+3 能量", "heal");
      updateUnit(h);
      await sleep(460);
    }
    if (my !== epoch) return;
    updateUnit(h); syncStrip(); updateCmdMeta();
    done();
  }

  async function allyAuto(u) {
    var my = epoch;
    if (!u.alive || LB.over) return;
    var c = u.comp;
    if (u.energy >= 100 && c) {
      u.energy = 0; actFx(u); sfx("skill");
      log(c.name + "：" + c.skill.name + "。");
      if (c.ult) { Shell.showCutIn(c.ult); await sleep(180); }
      if (c.skill.type === "healAll") {
        aliveAllies().forEach(function (a) { healUnit(a, a.maxHp * 0.25); });
        await sleep(500);
      } else if (c.skill.type === "guard") {
        u.guard = 2; healUnit(u, u.maxHp * 0.3);
        await sleep(450);
      } else if (c.skill.type === "aoe") {
        var ae = aliveEnemies().slice();
        for (var i = 0; i < ae.length; i++) { await hit(u, ae[i], c.skill.ratio); if (my !== epoch) return; }
      } else if (c.skill.type === "stun") {
        var ts = aliveEnemies()[0];
        if (ts) { await hit(u, ts, c.skill.ratio); if (my !== epoch) return; if (ts.alive) { ts.stunned = 1; updateUnit(ts); } }
      } else {
        var t = LB.enemies.find(function (x) { return x.uid === LB.target && x.alive; }) || aliveEnemies()[0];
        if (t) {
          var el = $(u.uid); if (el) el.style.transform = "translateX(14px)";
          await sleep(170); if (el) el.style.transform = "";
          await hit(u, t, c.skill.ratio);
        }
      }
    } else {
      var t2 = LB.enemies.find(function (x) { return x.uid === LB.target && x.alive; }) || aliveEnemies()[0];
      if (!t2) return;
      actFx(u); sfx("swing");
      var el2 = $(u.uid); if (el2) el2.style.transform = "translateX(12px)";
      await sleep(160); if (el2) el2.style.transform = "";
      await hit(u, t2, 1.0);
      u.energy = Math.min(100, u.energy + 30);
    }
    if (my !== epoch) return;
    updateUnit(u);
  }

  async function enemyAct(u) {
    var my = epoch;
    if (!u.alive || LB.over) return;
    var alive = aliveAllies(); if (!alive.length) return;
    var target = Math.random() < 0.7 ? alive[0] : alive[Math.floor(Math.random() * alive.length)];
    actFx(u);
    var el = $(u.uid);
    if (u.boss && LB.round % 3 === 0) {
      var name = u.name;
      log("「" + name + "」" + (name === "拖堂先生" ? "抬起粉笔：再讲一分钟。" : "合上借阅册：这本书，你还没还。"));
      sfx("ult");
      if (el) { el.style.transform = "translateX(-16px)"; await sleep(230); el.style.transform = ""; }
      await hit(u, target, 2.0);
    } else {
      log(u.name + " 扑了过来。");
      if (el) { el.style.transform = "translateX(-14px)"; await sleep(190); el.style.transform = ""; }
      await hit(u, target, 1.0);
    }
    if (my !== epoch) return;
  }

  function endCheck() {
    if (aliveEnemies().length === 0) { finishBattle(true); return true; }
    if (aliveAllies().length === 0) {
      if (Shell.bagCount("revive") > 0 && tryRevive()) return false;
      finishBattle(false); return true;
    }
    return false;
  }
  function tryRevive() {
    var fallen = LB.allies.filter(function (u) { return !u.alive && u.slot >= 0; }).sort(function (a, b) { return b.atk - a.atk; })[0];
    if (!fallen) return false;
    Shell.S.bag.revive -= 1; Shell.save();
    fallen.alive = true; fallen.hp = Math.round(fallen.maxHp * 0.3); fallen.energy = 0; fallen.guard = 0; fallen.stunned = 0;
    placeUnit(fallen); updateUnit(fallen);
    log("复活信物碎裂——" + fallen.name + " 以 30% 生命重新站起。");
    popText(fallen, "复活", "heal");
    return true;
  }

  function renderQueue(queue) {
    var bar = $("queueBar"); bar.innerHTML = "";
    queue.forEach(function (u) {
      var d = document.createElement("div");
      d.className = "qi"; d.id = "q_" + u.uid;
      d.textContent = u.side === "ally" ? (u.kind === "hero" ? "宿" : u.ch) : "诡";
      if (u.side === "ally") d.style.color = "#e8c37a";
      bar.appendChild(d);
    });
  }
  function markQueue(u) {
    stageEl().querySelectorAll(".qi").forEach(function (n) { n.classList.remove("now"); });
    var q = $("q_" + u.uid); if (q) q.classList.add("now");
  }

  async function runRound(my) {
    if (LB.over || my !== epoch) return;
    $("btRound").textContent = "回合 " + LB.round + "/30";
    (LB.stage.reinforce || []).forEach(function (r, i) {
      if (r.round === LB.round && !LB.reinforceDone[i]) {
        LB.reinforceDone[i] = true;
        r.add.forEach(function (d) {
          var slot = freeEnemySlot(); if (slot < 0) return;
          var u = newEnemyUnit(d); u.slot = slot;
          LB.enemies.push(u); placeUnit(u); updateUnit(u); actFx(u);
        });
        log("黑暗里，又有影子挤了进来。");
      }
    });

    var queue = LB.allies.concat(LB.enemies).filter(function (u) { return u.alive; })
      .sort(function (a, b) { return b.spd - a.spd || (a.side === "ally" ? -1 : 1); });
    renderQueue(queue);

    for (var qi = 0; qi < queue.length; qi++) {
      var u = queue[qi];
      if (LB.over || my !== epoch) return;
      if (!u.alive) continue;
      if (u.stunned > 0) { u.stunned -= 1; updateUnit(u); log(u.name + " 被镇住，无法行动。"); await sleep(260); continue; }
      if (my !== epoch) return;
      markQueue(u);
      if (u.kind === "hero") { await waitPlayer(); if (my !== epoch) return; await sleep(90); }
      else if (u.side === "ally") { await sleep(180); if (my !== epoch) return; await allyAuto(u); }
      else { await sleep(220); if (my !== epoch) return; await enemyAct(u); }
      if (my !== epoch) return;
      if (endCheck()) return;
    }
    if (my !== epoch) return;

    LB.allies.concat(LB.enemies).forEach(function (u2) {
      if (!u2.alive) return;
      u2.energy = Math.min(100, u2.energy + 10);
      u2.guard = 0;
      if (u2.buff3 && LB.round >= 3) { u2.atk = u2.atkBase; u2.buff3 = false; log(u2.name + " 的增益药剂药力消退。"); }
      if (u2.s1cd) u2.s1cd = Math.max(0, u2.s1cd - 1);
      if (u2.s2cd) u2.s2cd = Math.max(0, u2.s2cd - 1);
      updateUnit(u2);
    });
    syncStrip(); updateCmdMeta();
    LB.round += 1;
    if (LB.round > 30) {
      var h = LB.allies.find(function (u3) { return u3.kind === "hero"; });
      finishBattle(!!h && h.alive && h.hp / h.maxHp > 0.3);
      return;
    }
    await sleep(240);
    runRound(my);
  }

  function finishBattle(win) {
    if (LB.over) return;
    LB.over = true; LB.resolve = null;
    Shell.S.nextBuff = false; Shell.S.buffTurns = 0;
    sfx(win ? "win" : "lose");
    setTimeout(function () { showResult(win); }, 650);
  }

  function showResult(win) {
    var st = LB.stage, idx = LB.stageIndex;
    if (win) {
      var reward = Shell.onLegacyWin(idx, st);
      var extra = "";
      if (idx === 5) extra = '<div style="color:#f8e7bb">终章「星穹钟楼」已开启 —— 校钟楼顶层，终末报时姬在等你。</div>';
      Shell.panel('<div class="panel"><div class="ptitle">' + (st.boss ? "镇压完成" : "通关") + '</div>' +
        '<div class="psub">' + st.id + ' ' + st.name + '</div>' +
        '<div class="rows"><div>金币　<span class="v">+' + reward.gold + '</span></div>' +
        '<div>讲台灰　<span class="v">+' + reward.mats + '</span></div>' +
        (reward.drops.length ? '<div>掉落　<span class="v">' + reward.drops.join("　") + '</span></div>' : "") +
        '<div>当前等级　<span class="v">Lv.' + Shell.S.lv + '</span></div>' +
        '<div>战力　<span class="v">' + shFmt(Shell.power()) + '</span></div>' + extra + '</div>' +
        '<div class="pbtns"><button class="gold" id="lbDouble">看广告 · 奖励翻倍<small>自愿观看，可得双倍金币与材料</small></button>' +
        '<button id="lbBackMap">返回副本</button></div></div>', function (box) {
          box.querySelector("#lbDouble").onclick = function () {
            Shell.playAd("奖励翻倍", function () {
              Shell.S.gold += reward.gold; Shell.S.mats += reward.mats; Shell.save();
              var b = box.querySelector("#lbDouble"); if (b) b.remove();
              toast("已获得双倍奖励"); sfx("ad");
            });
          };
          box.querySelector("#lbBackMap").onclick = function () { sfx("click"); Shell.closePanel(); LB.active = false; Shell.open("stages"); };
        });
    } else {
      Shell.panel('<div class="panel"><div class="ptitle" style="background:linear-gradient(180deg,#ffd0d0,#c05070);-webkit-background-clip:text;background-clip:text;color:transparent">力竭</div>' +
        '<div class="psub">' + st.id + ' ' + st.name + '</div>' +
        '<div class="rows"><div>已造成伤害　<span class="v">' + shFmt(LB.enemies.reduce(function (s, u) { return s + (u.maxHp - u.hp); }, 0)) + '</span></div>' +
        '<div>提示　<span class="v">战力不足，可复活续战或先去养成</span></div></div>' +
        '<div class="pbtns"><button class="gold" id="lbRevive">看广告 · 复活续战<small>全体复活并恢复 60% 生命</small></button>' +
        '<button id="lbRetry">重新挑战</button><button id="lbBackMap2">返回副本</button></div></div>', function (box) {
          box.querySelector("#lbRevive").onclick = function () {
            Shell.playAd("复活续战", function () { reviveContinue(); });
          };
          box.querySelector("#lbRetry").onclick = function () { sfx("click"); Shell.closePanel(); start(LB.stageIndex); };
          box.querySelector("#lbBackMap2").onclick = function () { sfx("click"); Shell.closePanel(); LB.active = false; Shell.open("stages"); };
        });
    }
  }

  function reviveContinue() {
    Shell.closePanel();
    epoch++;
    var my = epoch;
    LB.over = false; LB.resolve = null; LB.active = true;
    LB.allies.forEach(function (u) {
      u.alive = true; u.hp = Math.round(u.maxHp * 0.6);
      u.energy = Math.min(100, (u.energy || 0) + 40);
    });
    LB.allies.forEach(function (u, i) { u.slot = i < 6 ? i : u.slot; });
    for (var s = 0; s < 6; s++) clearSlot("ally", s);
    buildField();
    LB.enemies.forEach(function (u) { if (u.alive && u.slot >= 0) placeUnit(u); });
    LB.allies.forEach(function (u) { if (u.alive) placeUnit(u); });
    log("【叮——复活成功。】再来。");
    sfx("ad");
    showCmd(false);
    runRound(my);
  }

  /* ---------------- input binding ---------------- */
  function bind() {
    var cmds = $("cmds");
    if (cmds) cmds.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn || !LB.resolve || btn.disabled) return;
      sfx("click");
      var act = btn.dataset.act;
      if (act === "skill") { openSkillMenu(); return; }
      if (act === "item") { openItemMenu(); return; }
      if (act === "refill") { openRefillMenu(); return; }
      doAction(act);
    });
    var bq = $("btnQuit");
    if (bq) bq.onclick = function () { sfx("click"); quit(); };
    var bs = $("btnSpeed");
    if (bs) bs.onclick = function () {
      LB.speedMul = LB.speedMul === 1 ? 2 : (LB.speedMul === 2 ? 3 : 1);
      bs.textContent = "×" + LB.speedMul;
      sfx("click");
    };
    var cg = $("cgTap");
    if (cg) cg.onclick = function () { Shell.cgNext(); };
    var cgSkip = $("cgSkip");
    if (cgSkip) cgSkip.onclick = function (e) { e.stopPropagation(); Shell.cgEnd(); };
  }

  return { start: start, bind: bind, quit: quit, state: LB, speed: function () { return LB.speedMul; } };
})();