"use strict";

/* =====================================================================
   Story shell: lobby (main menu) + chapter pages + opening CG viewer
   Data & rules carried over from the original 异变纪元 demo, with the
   final chapter 「星穹钟楼」 attached as the last stage.
   ===================================================================== */

var SHELL_KEY = "ybjy_v6";

function shToday() { return new Date().toISOString().slice(0, 10); }
function shFmt(n) { return Math.round(n).toLocaleString("en-US"); }

var Shell = {
  IMG: {
    heroQ: "assets/img/hero_q.jpg",
    heroCard: "assets/img/hero_card.jpg",
    heroStand: "assets/img/hero_stand.png",
    heroFig: "assets/img/fig_hero.png",
    shenQ: "assets/img/shen_q.jpg",
    shenCard: "assets/img/shen_card.jpg",
    shenPose: "assets/img/shen_pose.jpg",
    shenUlt: "assets/img/shen_ult.jpg",
    shenFig: "assets/img/fig_shen.png",
    bgTeach: "assets/img/bg_teach.jpg",
    bgLib: "assets/img/bg_lib.jpg",
    scene: "assets/img/bg_scene.jpg"
  },

  ITEMS: [
    { id: "blade", n: "新手短刃", slot: "weapon", atk: 10, q: 1, d: "基础攻击 +10，朴素的校园短刀。" },
    { id: "staff", n: "天命法杖", slot: "weapon", skill: 0.15, q: 4, d: "技能伤害 +15%，杖首悬金色光核。" },
    { id: "tome", n: "镇魂书本", slot: "weapon", atk: 34, def: 6, q: 3, d: "翻开即涌出紫焰字符的法系武器。" },
    { id: "knuckle", n: "裂风拳套", slot: "weapon", atk: 30, spd: 4, q: 3, d: "指节镶金，拳缘缠着紫色风刃。" },
    { id: "heavy", n: "暗影重刃", slot: "weapon", atk: 52, spd: -6, q: 4, d: "纯黑重刃，刃缘流动紫雾。" },
    { id: "spear", n: "灵纹长枪", slot: "weapon", atk: 42, spd: 2, q: 3, d: "枪身刻满金色灵纹，枪尖缠紫光带。" },
    { id: "coat", n: "学院制服外套", slot: "armor", def: 22, hp: 260, q: 1, d: "深色战斗制服，金纹滚边。" },
    { id: "cloak", n: "守护披风", slot: "armor", def: 34, hp: 380, q: 4, d: "前排承伤用，领口绣金色法阵纹。" },
    { id: "bracer", n: "灵纹护腕", slot: "armor", def: 18, spd: 4, q: 3, d: "一对金属护腕，紫光带缠绕。" },
    { id: "badge", n: "天命徽章", slot: "accessory", atk: 12, def: 8, q: 5, d: "金色六边形，中央系统法阵常亮。" },
    { id: "pet", n: "灵宠挂件", slot: "accessory", hp: 220, atk: 8, q: 4, d: "半透明紫光小兽，呆萌护主。" },
    { id: "hp", n: "回血药剂", slot: "use", act: "heal", q: 1, d: "战斗中回复 30% 生命。" },
    { id: "en", n: "能量药剂", slot: "use", act: "energy", q: 1, d: "战斗中回复 3 格能量（30 点）。" },
    { id: "atk", n: "增益药剂", slot: "use", act: "buff", q: 2, d: "下一场战斗攻击 +20%，持续 3 回合。" },
    { id: "cleanse", n: "净化药剂", slot: "use", act: "cleanse", q: 2, d: "解除自身负面状态。" },
    { id: "scroll", n: "经验卷轴", slot: "use", act: "exp", q: 3, d: "使用后获得 200 讲台灰。" },
    { id: "ticket", n: "天命召唤券", slot: "use", act: "summon", q: 4, d: "召唤一名尚未加入的同伴。" },
    { id: "revive", n: "复活信物", slot: "use", act: "revive", q: 5, d: "战败时自动消耗，复活一名倒下的同伴（30% 生命）。" },
    { id: "food", n: "背包食物", slot: "use", act: "food", q: 1, d: "战斗中回复 30% 生命并回能量。" },
    { id: "ticketB", n: "天命广告浏览券", slot: "mat", act: "draw", q: 4, d: "使用后 +1 次天命浏览。" },
    { id: "dan", n: "战力突破丹", slot: "mat", act: "break", q: 4, d: "境界突破材料，Lv.9 的倍数时消耗 1 枚。" },
    { id: "stone", n: "装备强化石", slot: "mat", act: "enhance", q: 3, d: "强化已装备武器 +1（最高 +10），每级 +5% 属性。" },
    { id: "shard", n: "同伴碎片", slot: "mat", act: "star", q: 5, d: "为沈知微升星，每星全属性 +8%（最高 5 星）。" },
    { id: "intel", n: "副本情报残页", slot: "mat", act: "intel", q: 3, d: "使用后永久解锁副本敌人详情。" },
    { id: "chest", n: "离线收益宝箱", slot: "mat", act: "offline", q: 4, d: "按离线时长结算金币与天命值。" }
  ],
  ICONS: {
    blade: "assets/img/it_blade.jpg", staff: "assets/img/it_staff.jpg", tome: "assets/img/it_tome.jpg",
    knuckle: "assets/img/it_knuckle.jpg", heavy: "assets/img/it_heavy.jpg", spear: "assets/img/it_spear.jpg",
    coat: "assets/img/it_coat.jpg", cloak: "assets/img/it_cloak.jpg", bracer: "assets/img/it_bracer.jpg",
    badge: "assets/img/it_badge.jpg", pet: "assets/img/it_pet.jpg",
    hp: "assets/img/it_hp.jpg", en: "assets/img/it_en.jpg", atk: "assets/img/it_atk.jpg",
    cleanse: "assets/img/it_cleanse.jpg", scroll: "assets/img/it_scroll.jpg", ticket: "assets/img/it_ticket.jpg",
    revive: "assets/img/it_revive.jpg", food: "assets/img/it_food.jpg",
    ticketB: "assets/img/x_ticketB.jpg", dan: "assets/img/x_dan.jpg", stone: "assets/img/x_stone.jpg",
    shard: "assets/img/x_shard.jpg", intel: "assets/img/x_intel.jpg", chest: "assets/img/x_chest.jpg",
    frameMyth: "assets/img/x_frameMyth.jpg", plaque: "assets/img/x_plaque.jpg", poster: "assets/img/x_poster.jpg",
    coin: "assets/img/x_coin.jpg", fategem: "assets/img/x_fategem.jpg"
  },
  SLOTS: { weapon: "武器", armor: "防具", accessory: "饰品" },
  REALMS: ["凡境", "觉醒境", "驭诡境", "镇邪境", "无相境", "龙傲天境"],
  QUALITIES: [
    { n: "凡品", c: "#9c93b8" }, { n: "良品", c: "#7fb96b" }, { n: "优品", c: "#5aa8e0" },
    { n: "珍品", c: "#b07ce8" }, { n: "绝品", c: "#e8a04a" }, { n: "神话", c: "#ff5f7a" }
  ],
  QUALITY_RATE: [
    [60, 25, 10, 4.5, 0.5, 0], [45, 30, 15, 7.5, 2.3, 0.2], [30, 30, 22, 13, 4.5, 0.5],
    [15, 25, 28, 21, 9.5, 1.5], [5, 18, 30, 28, 15, 4], [0, 10, 28, 33, 22, 7]
  ],

  COMPS: [
    { id: "zhaotie", name: "赵铁", role: "坦克", ch: "赵", hp: 1900, atk: 70, def: 150, spd: 88, rarity: "精良",
      fig: "assets/img/fig_zhaotie.png", icon: "assets/img/av_zhaotie.jpg",
      card: "assets/img/ult_zhaotie.jpg", ult: "assets/img/ult_zhaotie.jpg",
      skill: { name: "挡在前面", type: "guard", ratio: 0.3, desc: "自身回血并减伤一回合" } },
    { id: "linyi", name: "林一", role: "输出", ch: "林", hp: 900, atk: 140, def: 70, spd: 112, rarity: "精良",
      fig: "assets/img/fig_linyi.png", icon: "assets/img/av_linyi.jpg",
      card: "assets/img/ult_linyi.jpg", ult: "assets/img/ult_linyi.jpg",
      skill: { name: "一笔判", type: "single", ratio: 2.2, desc: "单体 220% 伤害" } },
    { id: "bailu", name: "白露", role: "群攻", ch: "白", hp: 1000, atk: 110, def: 80, spd: 104, rarity: "精良",
      fig: "assets/img/fig_bailu.png", icon: "assets/img/av_bailu.jpg",
      card: "assets/img/ult_bailu.jpg", ult: "assets/img/ult_bailu.jpg",
      skill: { name: "晚风过场", type: "aoe", ratio: 1.3, desc: "全体 130% 伤害" } },
    { id: "chenmo", name: "陈默", role: "控制", ch: "陈", hp: 950, atk: 95, def: 85, spd: 120, rarity: "精良",
      fig: "assets/img/fig_chenmo.png", icon: "assets/img/av_chenmo.jpg",
      card: "assets/img/ult_chenmo.jpg", ult: "assets/img/ult_chenmo.jpg",
      skill: { name: "噤声", type: "stun", ratio: 0.8, desc: "80% 伤害并眩晕 1 回合" } },
    { id: "shenzhiwei", name: "沈知微", role: "术刃", ch: "沈", rarity: "史诗",
      img: "assets/img/shen_q.jpg", card: "assets/img/shen_card.jpg", pose: "assets/img/shen_pose.jpg", ult: "assets/img/shen_ult.jpg",
      icon: "assets/img/av_shen.jpg", fig: "assets/img/fig_shen.png",
      hp: 1000, atk: 138, def: 78, spd: 116,
      skill: { name: "以智为刃", type: "single", ratio: 2.3, desc: "单体 230% 伤害，出手时展开法术刃" } }
  ],

  CH1: "教学楼 · 第一章",
  CH2: "图书馆 · 第二章",
  CH3: "终章 · 校钟楼顶层",
  STAGES: [
    { id: "3-1", chapter: "教学楼 · 第一章", bg: "assets/img/bg_teach.jpg", name: "走廊尽头", desc: "暗影小怪 ×2", boss: false,
      enemies: [{ k: "imp", n: "暗影小怪", hp: 460, atk: 56, def: 55, spd: 92 }],
      reinforce: [{ round: 2, add: [{ k: "imp", n: "暗影小怪", hp: 460, atk: 56, def: 55, spd: 88 }] }] },
    { id: "3-2", chapter: "教学楼 · 第一章", bg: "assets/img/bg_teach.jpg", name: "第二间教室", desc: "暗影小怪 ×3", boss: false,
      enemies: [{ k: "imp", n: "暗影小怪", hp: 540, atk: 62, def: 60, spd: 96 },
                { k: "imp", n: "暗影小怪", hp: 520, atk: 60, def: 58, spd: 94 }],
      reinforce: [{ round: 2, add: [{ k: "imp", n: "暗影小怪", hp: 540, atk: 62, def: 60, spd: 90 }] }] },
    { id: "3-3", chapter: "教学楼 · 第一章", bg: "assets/img/bg_teach.jpg", name: "办公室门缝", desc: "暗影法师 + 利爪 + 小怪", boss: false,
      enemies: [{ k: "mage", n: "暗影法师", hp: 700, atk: 78, def: 70, spd: 104 },
                { k: "claw", n: "暗影利爪", hp: 820, atk: 86, def: 66, spd: 112 },
                { k: "imp", n: "暗影小怪", hp: 560, atk: 64, def: 60, spd: 94 }],
      reinforce: [{ round: 3, add: [{ k: "imp", n: "暗影小怪", hp: 600, atk: 66, def: 62, spd: 88 }] }] },
    { id: "3-4", chapter: "教学楼 · 第一章", bg: "assets/img/bg_teach.jpg", name: "讲台之后", desc: "BOSS 拖堂先生", boss: true,
      enemies: [{ k: "boss", n: "拖堂先生", hp: 2000, atk: 105, def: 85, spd: 112, boss: true },
                { k: "mage", n: "暗影法师", hp: 720, atk: 80, def: 72, spd: 102 }],
      reinforce: [{ round: 3, add: [{ k: "imp", n: "暗影小怪", hp: 600, atk: 66, def: 62, spd: 88 }] }] },
    { id: "4-1", chapter: "图书馆 · 第二章", bg: "assets/img/bg_lib.jpg", name: "闭馆后的借阅台", desc: "法师 ×2 + 巨兽", boss: false,
      enemies: [{ k: "mage", n: "暗影法师", hp: 1150, atk: 96, def: 90, spd: 108 },
                { k: "mage", n: "暗影法师", hp: 1150, atk: 96, def: 90, spd: 104 },
                { k: "beast", n: "暗影巨兽", hp: 1900, atk: 104, def: 110, spd: 92 }],
      reinforce: [{ round: 3, add: [{ k: "claw", n: "暗影利爪", hp: 1000, atk: 100, def: 76, spd: 112 }] }] },
    { id: "4-2", chapter: "图书馆 · 第二章", bg: "assets/img/bg_lib.jpg", name: "借阅台之后", desc: "BOSS 借阅者", boss: true,
      enemies: [{ k: "boss", n: "借阅者", hp: 3400, atk: 128, def: 104, spd: 118, boss: true },
                { k: "beast", n: "暗影巨兽", hp: 1900, atk: 104, def: 110, spd: 92 }],
      reinforce: [{ round: 3, add: [{ k: "claw", n: "暗影利爪", hp: 1200, atk: 112, def: 80, spd: 116 }] }] },
    { id: "终章", chapter: "终章 · 校钟楼顶层", name: "终末报时姬 · 星铃", desc: "最终 BOSS · 三幕 + 终幕 Last Spell", boss: true, final: true, enemies: [] }
  ],

  CGS: [
    { n: "01 · 早八", src: "assets/img/cg1.jpg", t: "清晨的大学教室还浸在阳光里，主角刚从瞌睡中抬起头。", e: "" },
    { n: "02 · 天色", src: "assets/img/cg2.jpg", t: "窗外的天色却在这一刻骤然暗下——紫黑色乌云翻涌，弯月悬在诡异的光晕之后。", e: "" },
    { n: "03 · 杂音", src: "assets/img/cg3.jpg", t: "广播刺啦一声中断，教室里骚动起来。", e: "同学们起身张望，紫色雾气顺着门缝漫进走廊。" },
    { n: "04 · 廊道", src: "assets/img/cg4.jpg", t: "主角走到门口，看见长廊深处的雾里，几道黑色暗影正在游荡。", e: "" },
    { n: "05 · 觉醒", src: "assets/img/cg5.jpg", t: "【叮——恭喜宿主觉醒天命广告系统，浏览天命广告即可获得不同奖励，提升战力，一路逆袭。】", e: "金色面板在眼前展开，脚下法阵亮起。" },
    { n: "06 · 首抽", src: "assets/img/cg6.jpg", t: "系统提示：首次免费天命浏览机会 ×1。", e: "「免费浏览」——轮到我翻盘了。" }
  ],

  S: null,
  cgIdx: 0,
  cgActive: false,
  cgDone: null,

  /* ---------------- save / load ---------------- */
  defaultState: function () {
    return {
      name: "无名宿主", lv: 1, gold: 800, fate: 0, mats: 0,
      owned: { shenzhiwei: true, zhaotie: true, linyi: true, bailu: true, chenmo: true },
      team: ["shenzhiwei", "zhaotie", "linyi", "bailu", "chenmo"], teamAll: 1,
      cleared: [false, false, false, false, false, false, false],
      pity: 0, fateLeft: 10, daily: shToday(), signed: "",
      powerBonus: 0, hpBonus: 0, defBonus: 0, skillBonus: 0, nextBuff: false, buffTurns: 0, seenCg: 0, freeUsed: 0,
      equip: { weapon: "blade", armor: "coat", accessory: "badge" },
      enh: {}, stars: { shenzhiwei: 0 }, intel: 0, lastBox: 0,
      bag: { hp: 3, en: 2, atk: 1, cleanse: 1, scroll: 2, ticket: 1, revive: 1, food: 2, ticketB: 1, dan: 1, stone: 3, shard: 2, intel: 1, chest: 1 }
    };
  },
  load: function () {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(SHELL_KEY) || "null"); } catch (e) {}
    if (!s) {
      try { var old = JSON.parse(localStorage.getItem("ybjy_v5") || "null"); if (old && typeof old === "object") s = old; } catch (e) {}
    }
    var d = this.defaultState();
    if (s && typeof s === "object") {
      for (var k in d) if (!(k in s)) s[k] = d[k];
      this.S = s;
    } else this.S = d;
    if (!this.S.cleared) this.S.cleared = [];
    while (this.S.cleared.length < this.STAGES.length) this.S.cleared.push(false);
    if (!this.S.bag) this.S.bag = d.bag;
    if (!this.S.owned) this.S.owned = {};
    var ids = this.COMPS.map(function (c) { return c.id; });
    for (var ci = 0; ci < ids.length; ci++) this.S.owned[ids[ci]] = true;
    if (!Array.isArray(this.S.team)) this.S.team = [];
    this.S.team = this.S.team.filter(function (x) { return ids.indexOf(x) >= 0; });
    if (!this.S.teamAll) { this.S.team = ids.slice(); this.S.teamAll = 1; }
    this.dailyCheck();
  },
  dailyCheck: function () {
    if (this.S.daily !== shToday()) { this.S.daily = shToday(); this.S.fateLeft = 10; this.S.signed = ""; }
  },
  save: function () { try { localStorage.setItem(SHELL_KEY, JSON.stringify(this.S)); } catch (e) {} },

  /* ---------------- helpers ---------------- */
  init: function () {
    var self = this;
    this.load();
    var nav = $id("navbar");
    if (nav) nav.addEventListener("click", function (e) {
      var d = e.target.closest("div[data-go]");
      if (d) { AUDIO.sfx("click"); self.open(d.dataset.go); }
    });
    var bd = $id("btnDraw");
    if (bd) bd.addEventListener("click", function () { self.onDraw(); });
    for (var i = 0; i < this.CGS.length; i++) { var im = new Image(); im.src = this.CGS[i].src; }
  },
  toast: function (m) { UI.toast(m, 1700); },
  hostName: function () {
    var n = (Store.data.name || "").trim();
    if (n) return n;
    var s = this.S && this.S.name;
    return (s && s !== "无名宿主" ? s : "") || "无名宿主";
  },
  bagCount: function (id) { return this.S.bag[id] || 0; },
  itemById: function (id) { for (var i = 0; i < this.ITEMS.length; i++) if (this.ITEMS[i].id === id) return this.ITEMS[i]; return null; },
  itemImg: function (id) {
    return this.ICONS[id] || this.ICONS.hp;
  },
  icon: function (key) { return this.itemImg(key); },
  potionCount: function () { return this.bagCount("hp"); },

  /* ---------------- stats ---------------- */
  eqSum: function () {
    var s = { atk: 0, def: 0, hp: 0, spd: 0, skill: 0 }, eq = this.S.equip || {};
    for (var k in eq) {
      var it = this.itemById(eq[k]); if (!it) continue;
      var mul = 1 + 0.05 * (this.S.enh[it.id] || 0);
      s.atk += Math.round((it.atk || 0) * mul);
      s.def += Math.round((it.def || 0) * mul);
      s.hp += Math.round((it.hp || 0) * mul);
      s.spd += Math.round((it.spd || 0) * mul);
      s.skill += (it.skill || 0) * mul;
    }
    return s;
  },
  eqText: function (it) {
    var p = [];
    if (it.atk) p.push("攻+" + it.atk);
    if (it.def) p.push("防+" + it.def);
    if (it.hp) p.push("血+" + it.hp);
    if (it.spd) p.push("速" + (it.spd > 0 ? "+" : "") + it.spd);
    if (it.skill) p.push("技伤+" + Math.round(it.skill * 100) + "%");
    return p.join(" ") || "无加成";
  },
  heroStats: function () {
    var S = this.S, lv = S.lv, realmMul = 1 + Math.floor((lv - 1) / 9) * 0.30, eq = this.eqSum();
    return {
      maxHp: Math.round((1200 + (lv - 1) * 220 + S.hpBonus) * realmMul) + eq.hp,
      atk: Math.round((110 + (lv - 1) * 20 + S.powerBonus) * realmMul) + eq.atk,
      def: Math.round((110 + (lv - 1) * 10 + S.defBonus) * realmMul) + eq.def,
      spd: 118 + (lv - 1) * 2 + eq.spd
    };
  },
  compStats: function (c) {
    var S = this.S, star = (S.stars && S.stars[c.id]) || 0, k = (1 + (S.lv - 1) * 0.16) * (1 + 0.08 * star);
    return { maxHp: Math.round(c.hp * k), atk: Math.round(c.atk * k), def: Math.round(c.def * k), spd: c.spd };
  },
  power: function () {
    var self = this, h = this.heroStats();
    var p = h.atk * 3 + h.maxHp / 10 + h.def * 2;
    this.S.team.forEach(function (id) {
      var c = self.compsById(id); if (!c) return;
      var s = self.compStats(c); p += s.atk * 2 + s.maxHp / 14;
    });
    return Math.round(p);
  },
  compsById: function (id) { for (var i = 0; i < this.COMPS.length; i++) if (this.COMPS[i].id === id) return this.COMPS[i]; return null; },
  realmText: function () {
    var lv = this.S.lv, i = Math.min(Math.floor((lv - 1) / 9), this.REALMS.length - 1);
    return this.REALMS[i] + " " + ((lv - 1) % 9 + 1) + "层";
  },
  clearedCount: function () {
    var n = 0; for (var i = 0; i < this.S.cleared.length; i++) if (this.S.cleared[i]) n++;
    return n;
  },

  /* ---------------- navigation ---------------- */
  enterFromTitle: function () {
    var self = this;
    UI.hideTitle();
    $id("shRoot").classList.remove("hidden");
    if (!AUDIO.ctx) {
      AUDIO.volume = Store.data.volume; AUDIO.muted = !!Store.data.muted;
      AUDIO.init().then(function () { if (APP.state === "lobby" || APP.state === "cg") AUDIO.playTitle(); });
    } else { AUDIO.mode = "title"; AUDIO.playTitle(); }
    if (!this.S.seenCg) {
      this.cgRun(function () { self.S.seenCg = 1; self.save(); self.open("lobby"); });
    } else this.open("lobby");
  },
  backToTitle: function () { $id("shRoot").classList.add("hidden"); Game.toTitle(); },
  open: function (view) {
    var root = $id("shRoot");
    root.classList.remove("hidden");
    var scr = $id("scr-" + view);
    if (!scr) { view = "lobby"; scr = $id("scr-lobby"); }
    var all = root.querySelectorAll(".screen"), i;
    for (i = 0; i < all.length; i++) all[i].classList.toggle("active", all[i] === scr);
    var navs = root.querySelectorAll("#navbar div");
    for (i = 0; i < navs.length; i++) navs[i].classList.toggle("on", navs[i].dataset.go === view);
    var ov = $id("overlay"); if (ov) { ov.classList.add("hidden"); ov.innerHTML = ""; }
    APP.state = "lobby";
    B.mode = "lobby";
    this.dailyCheck();
    if (view === "lobby") this.renderLobby();
    else if (view === "stages") this.renderStages();
    else if (view === "team") this.renderTeam();
    else if (view === "grow") this.renderGrow();
    else if (view === "gacha") this.renderGacha();
    else if (view === "me") this.renderMe();
    else if (view === "hero") this.renderHeroPage();
  },

  /* ---------------- opening CG ---------------- */
  cgRun: function (done) {
    var view = $id("cgView"); if (!view) { if (done) done(); return; }
    $id("shRoot").classList.remove("hidden");
    APP.state = "cg"; this.cgIdx = 0; this.cgActive = true; this.cgDone = done || null;
    view.classList.add("on");
    this.cgPaint();
  },
  cgPaint: function () {
    var d = this.CGS[this.cgIdx], box = $id("cgStage");
    var img = new Image(); img.alt = "";
    img.onload = function () {
      box.innerHTML = ""; box.appendChild(img);
      requestAnimationFrame(function () { img.classList.add("on"); });
    };
    img.src = d.src;
    $id("cgCap").innerHTML = '<div class="cw"><b>' + d.n + '</b>' + d.t + (d.e ? '<em>' + d.e + '</em>' : '') + '</div>';
    var dots = "", i;
    for (i = 0; i < this.CGS.length; i++) dots += '<i class="' + (i === this.cgIdx ? "on" : "") + '"></i>';
    $id("cgDots").innerHTML = dots;
    AUDIO.sfx("tick");
  },
  cgNext: function () {
    if (!this.cgActive) return;
    if (this.cgIdx >= this.CGS.length - 1) { this.cgEnd(); return; }
    this.cgIdx++; this.cgPaint();
  },
  cgEnd: function () {
    if (!this.cgActive) return;
    this.cgActive = false;
    $id("cgView").classList.remove("on");
    $id("cgStage").innerHTML = "";
    var cb = this.cgDone; this.cgDone = null;
    if (cb) cb(); else this.open("lobby");
  },

  /* ---------------- overlays ---------------- */
  panel: function (html, after) {
    var box = $id("overlay");
    box.innerHTML = html; box.classList.remove("hidden");
    if (after) after(box);
  },
  closePanel: function () { var box = $id("overlay"); box.classList.add("hidden"); box.innerHTML = ""; },
  playAd: function (title, cb) {
    var box = $id("overlay");
    box.innerHTML = '<div class="panel"><div class="tag">演示用模拟广告，未接入真实广告 SDK</div><div class="ptitle" style="font-size:19px">' + title + '</div><div class="adbox">广告播放中……<span id="adSec">3</span>s</div><div class="adbar"><i id="adBar"></i></div></div>';
    box.classList.remove("hidden");
    var p = 0;
    var t = setInterval(function () {
      p += 4;
      var bar = $id("adBar"), sec = $id("adSec");
      if (bar) bar.style.width = Math.min(100, p) + "%";
      if (sec) sec.textContent = Math.max(0, Math.ceil(3 - p / 34));
      if (p >= 100) { clearInterval(t); Shell.closePanel(); cb(); }
    }, 100);
  },

  /* ---------------- lobby ---------------- */
  renderLobby: function () {
    var S = this.S, self = this;
    $id("lobbyName").textContent = this.hostName();
    $id("lobbyLv").textContent = S.lv;
    $id("lobbyPower").textContent = "战力 " + shFmt(this.power());
    $id("powerTag").textContent = "战力 " + shFmt(this.power());
    $id("curGold").textContent = shFmt(S.gold);
    $id("curFate").textContent = shFmt(S.fate);
    $id("lobbyFateTxt").innerHTML = S.freeUsed
      ? '今日剩余 <b id="lobbyFateLeft">' + S.fateLeft + '</b>/10 次 ›'
      : '新手免费 <b id="lobbyFateLeft">×1</b> ›';
    $id("dotSign").style.display = S.signed === shToday() ? "none" : "block";
  },
  doSign: function () {
    if (this.S.signed === shToday()) { this.toast("今日已签到"); return; }
    this.S.signed = shToday(); this.S.gold += 300; this.S.fate += 10;
    this.save(); this.renderLobby(); AUDIO.sfx("ad");
    this.toast("签到成功：金币 +300，天命值 +10");
  },

  /* ---------------- stages ---------------- */
  renderStages: function () {
    var self = this, S = this.S, list = $id("stageList"), html = "", lastCh = "";
    this.STAGES.forEach(function (st, i) {
      if (st.chapter && st.chapter !== lastCh) {
        lastCh = st.chapter;
        html += '<div class="chapRow">' + st.chapter + '</div>';
      }
      if (st.final) {
        html += '<div class="stage boss final" data-i="' + i + '">' +
          '<div><div class="sn"><span class="finTag">最终关卡</span>' + st.name + '</div>' +
          '<div class="sd">' + st.desc + '</div></div>' +
          '<button class="sbtn">' + (S.cleared[i] ? "再战" : "挑战") + '</button></div>';
      } else {
        var unlocked = i === 0 || S.cleared[i - 1];
        var intel = S.intel ? st.enemies.map(function (e) { return e.n + " " + e.hp + "血/" + e.spd + "速"; }).join("　") : "";
        html += '<div class="stage' + (unlocked ? "" : " locked") + (S.cleared[i] ? " clear" : "") + (st.boss ? " boss" : "") + '" data-i="' + i + '">' +
          '<div><div class="sn">' + st.id + '　' + st.name + '</div><div class="sd">' + st.desc + '</div>' +
          (intel ? '<div class="sd" style="color:#8d7fb5;font-size:9px;margin-top:3px">' + intel + '</div>' : "") +
          '</div><button class="sbtn">' + (S.cleared[i] ? "已通关" : (unlocked ? "挑战" : "未解锁")) + '</button></div>';
      }
    });
    list.innerHTML = html;
    var cards = list.querySelectorAll(".stage");
    for (var k = 0; k < cards.length; k++) {
      (function (el) {
        el.onclick = function () {
          var i = parseInt(el.dataset.i, 10), st = self.STAGES[i];
          if (st.final) { AUDIO.sfx("click"); self.startFinale(); return; }
          var unlocked = i === 0 || self.S.cleared[i - 1];
          if (!unlocked) { self.toast("先通关上一关吧"); return; }
          AUDIO.sfx("click");
          LegacyBattle.start(i);
        };
      })(cards[k]);
    }
  },
  startFinale: function () {
    UI.hideTitle();
    $id("shRoot").classList.add("hidden");
    APP.state = "battle";
    Game.startRun(false, Store.data.diff || "normal");
  },
  startFinaleAuto: function () {
    UI.hideTitle();
    $id("shRoot").classList.add("hidden");
    APP.state = "battle";
    Game.startRun(true, Store.data.diff || "normal");
  },
  onFinaleWin: function (r) {
    var S = this.S; if (!S) return;
    var first = !S.cleared[6];
    S.cleared[6] = true;
    S.gold += first ? 1200 : 400;
    S.fate += first ? 80 : 20;
    S.mats += first ? 10 : 3;
    S.bag.stone = (S.bag.stone || 0) + 1;
    if (first) S.bag.dan = (S.bag.dan || 0) + 1;
    this.save();
  },
  onLegacyWin: function (idx, st) {
    var S = this.S;
    S.cleared[idx] = true;
    var gold = 200 + idx * 120, mats = st.boss ? 3 : 1, drops = [];
    S.gold += gold; S.mats += mats;
    if (Math.random() < 0.6) { S.bag.hp += 1; drops.push("回血药剂×1"); }
    if (Math.random() < 0.3) { S.bag.stone += 1; drops.push("强化石×1"); }
    if (st.boss && Math.random() < 0.35) { S.bag.shard += 1; drops.push("同伴碎片×1"); }
    this.save();
    return { gold: gold, mats: mats, drops: drops };
  },

  /* ---------------- team ---------------- */
  renderTeam: function () {
    var self = this, S = this.S, tl = $id("teamList"), bl = $id("benchList");
    tl.innerHTML = ""; bl.innerHTML = "";
    var hero = document.createElement("div");
    hero.className = "tslot";
    hero.innerHTML = '<div class="tface"><img src="' + this.IMG.heroQ + '" alt=""></div><div class="info"><div class="nm">' + this.hostName() + '</div>' +
      '<div class="rl">宿主 · Lv.' + S.lv + ' · ' + this.realmText() + '</div></div><button class="tbtn on">上阵</button>';
    hero.querySelector(".tface").onclick = function () { self.open("hero"); };
    hero.querySelector(".info").onclick = function () { self.open("hero"); };
    tl.appendChild(hero);

    S.team.forEach(function (id) {
      var c = self.compsById(id); if (!c) return;
      var s = self.compStats(c);
      var row = document.createElement("div");
      row.className = "tslot";
      row.innerHTML = '<div class="tface"><img src="' + c.icon + '" alt=""></div><div class="info"><div class="nm">' + c.name + '</div>' +
        '<div class="rl">' + c.role + ' · 生命 ' + shFmt(s.maxHp) + ' · 攻击 ' + s.atk + ' · 速度 ' + s.spd + '</div></div>' +
        '<button class="tbtn on">下场</button>';
      row.querySelector(".tface").onclick = function () { self.openCompCard(id); };
      row.querySelector(".info").onclick = function () { self.openCompCard(id); };
      row.querySelector("button").onclick = function () {
        S.team = S.team.filter(function (x) { return x !== id; });
        self.save(); self.renderTeam();
      };
      tl.appendChild(row);
    });

    for (var i = S.team.length + 1; i < 6; i++) {
      var e = document.createElement("div");
      e.className = "tslot empty";
      e.innerHTML = '<div class="tface" style="background:#1c142e;color:#3f3960">空</div><div class="info"><div class="nm" style="color:#5f5878">空位</div>' +
        '<div class="rl">前两章战斗中可增援补位</div></div>';
      tl.appendChild(e);
    }

    this.COMPS.forEach(function (c) {
      if (S.team.indexOf(c.id) >= 0) return;
      var owned = !!S.owned[c.id];
      var s = self.compStats(c);
      var row = document.createElement("div");
      row.className = "tslot";
      row.style.opacity = owned ? "1" : ".5";
      row.innerHTML = '<div class="tface" style="' + (owned ? "" : "filter:grayscale(1)") + '">' + (owned ? '<img src="' + c.icon + '" alt="">' : "?") + '</div>' +
        '<div class="info"><div class="nm">' + (owned ? c.name : "未知同伴") + '</div>' +
        '<div class="rl">' + c.role + ' · ' + (owned ? ("生命 " + shFmt(s.maxHp) + " · 攻击 " + s.atk) : "天命系统抽卡 / 召唤券解锁") + '</div></div>' +
        '<button class="tbtn" ' + (owned ? "" : "disabled") + '>' + (owned ? "上阵" : "未获得") + '</button>';
      if (owned) {
        row.querySelector(".tface").onclick = function () { self.openCompCard(c.id); };
        row.querySelector(".info").onclick = function () { self.openCompCard(c.id); };
        row.querySelector("button").onclick = function () {
          if (S.team.length >= 5) { self.toast("最多 6 人上阵（含宿主）"); return; }
          S.team.push(c.id); self.save(); self.renderTeam();
        };
      }
      bl.appendChild(row);
    });
    if (!bl.children.length) {
      bl.innerHTML = '<div class="card" style="font-size:10.5px;color:#8f84b0;line-height:1.9;text-align:center">全部同伴已上阵：宿主 + 沈知微 / 赵铁 / 林一 / 白露 / 陈默<br>前两章战斗开局先上 3 人，其余 2 人可在战斗中「召唤」增援补位。</div>';
    }
  },
  openCompCard: function (id) {
    var self = this, c = this.compsById(id); if (!c) return;
    var s = this.compStats(c);
    var head = c.card
      ? '<img src="' + c.card + '" style="width:100%;max-height:318px;object-fit:cover;object-position:center 22%;border-radius:10px;display:block;margin-bottom:11px" alt="">'
      : '<div style="height:148px;display:flex;align-items:flex-end;justify-content:center;margin-bottom:6px"><img src="' + c.fig + '" style="height:100%;object-fit:contain" alt=""></div>';
    this.panel('<div class="panel" style="padding:12px">' + head +
      '<div class="ptitle" style="font-size:20px">' + c.name + '</div>' +
      '<div class="psub">' + c.role + ' · ' + (c.rarity || "精良") + ' · Lv.' + this.S.lv + '</div>' +
      '<div class="ggrid">' +
      '<div class="stat"><div class="k">生命</div><div class="v" style="font-size:15px">' + shFmt(s.maxHp) + '</div></div>' +
      '<div class="stat"><div class="k">攻击</div><div class="v" style="font-size:15px">' + s.atk + '</div></div>' +
      '<div class="stat"><div class="k">防御</div><div class="v" style="font-size:15px">' + s.def + '</div></div>' +
      '<div class="stat"><div class="k">速度</div><div class="v" style="font-size:15px">' + s.spd + '</div></div></div>' +
      '<div class="card" style="margin-top:10px;text-align:left;font-size:11px;line-height:1.9"><b style="color:#e4dcf7">' + c.skill.name + '</b>　' + c.skill.desc + '</div>' +
      '<div class="pbtns" style="margin-top:12px">' +
      (c.pose ? '<button class="gold" id="btnStand">查看立绘</button>' : "") +
      (c.ult ? '<button id="btnUlt">大招演出</button>' : "") +
      '<button id="btnCardClose">关闭</button></div></div>', function (box) {
        if (c.pose) box.querySelector("#btnStand").onclick = function () { self.showUlt(c.pose); };
        if (c.ult) box.querySelector("#btnUlt").onclick = function () { self.showUlt(c.ult); };
        box.querySelector("#btnCardClose").onclick = function () { self.closePanel(); };
      });
  },
  showUlt: function (url) {
    var self = this;
    this.panel('<div style="width:100%"><img src="' + url + '" style="width:100%;border-radius:14px;display:block;box-shadow:0 0 40px rgba(232,195,122,.35)" alt="">' +
      '<button class="actbtn" style="margin-top:12px" id="ultClose">关闭</button></div>', function (box) {
        box.querySelector("#ultClose").onclick = function () { self.closePanel(); };
      });
  },
  showCutIn: function (url) {
    var el = $id("cutin"); if (!el) return;
    el.querySelector("img").src = url;
    el.classList.remove("hidden"); void el.offsetWidth; el.classList.add("on");
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.classList.remove("on");
      setTimeout(function () { el.classList.add("hidden"); }, 220);
    }, 820 / (LegacyBattle.speed() || 1));
  },

  /* ---------------- grow ---------------- */
  renderGrow: function () {
    var self = this, S = this.S, h = this.heroStats();
    var needGold = 120 + (S.lv - 1) * 90;
    var needDan = S.lv % 9 === 0 && S.lv > 0 ? 1 : 0;
    var canLv = S.gold >= needGold && this.bagCount("dan") >= needDan;
    var skillAll = Math.round((2.6 + S.skillBonus + this.eqSum().skill) * 100);
    var html = '<div class="card" style="display:flex;gap:12px;align-items:center">' +
      '<div class="tface" style="width:52px;height:52px"><img src="' + this.IMG.heroQ + '" alt=""></div>' +
      '<div style="flex:1"><div style="font-size:15px">' + this.hostName() + '</div>' +
      '<div style="font-size:10.5px;color:#8d84a8;margin-top:4px">' + this.realmText() + ' · Lv.' + S.lv + '</div>' +
      '<div style="font-size:10.5px;color:#f8e7bb;margin-top:3px">战力 ' + shFmt(this.power()) + '</div></div></div>' +
      '<div class="secT">基础属性</div><div class="ggrid">' +
      '<div class="stat"><div class="k">生命</div><div class="v">' + shFmt(h.maxHp) + '</div><div class="d">升级 +220</div></div>' +
      '<div class="stat"><div class="k">攻击</div><div class="v">' + shFmt(h.atk) + '</div><div class="d">升级 +20</div></div>' +
      '<div class="stat"><div class="k">防御</div><div class="v">' + shFmt(h.def) + '</div><div class="d">升级 +10</div></div>' +
      '<div class="stat"><div class="k">速度</div><div class="v">' + shFmt(h.spd) + '</div><div class="d">升级 +2</div></div></div>' +
      '<button class="actbtn" id="btnLv" ' + (canLv ? "" : "disabled") + '>升级　消耗 ' + shFmt(needGold) + ' 金币' + (needDan ? " + 战力突破丹 ×1" : "") + '</button>' +
      '<div class="secT">装备 · 宿主</div><div class="eqrow">';
    ["weapon", "armor", "accessory"].forEach(function (slot) {
      var it = self.itemById(S.equip[slot]);
      var lv = it ? (S.enh[it.id] || 0) : 0;
      html += '<div class="eqbox">' + (it ? '<img src="' + self.itemImg(it.id) + '" alt="">' : '<div class="noeq">空</div>') +
        '<div class="eqn">' + (it ? it.n : self.SLOTS[slot]) + (lv ? ' <span class="enh">+' + lv + '</span>' : "") + '</div>' +
        '<div class="eqs">' + (it ? self.eqText(it) : "—") + '</div>' +
        '<button class="mini" onclick="Shell.unequip(\'' + slot + '\')" ' + (it ? "" : "disabled") + '>卸下</button></div>';
    });
    html += '</div><div class="secT">背包 · 可穿戴（点击穿戴）</div><div class="itgrid">';
    this.ITEMS.filter(function (i) { return i.slot === "weapon" || i.slot === "armor" || i.slot === "accessory"; }).forEach(function (i) {
      html += '<div class="itcard ' + (S.equip[i.slot] === i.id ? "on" : "") + ' ' + (i.q >= 5 ? "myth" : "") + '" onclick="Shell.equipItem(\'' + i.id + '\')">' +
        '<img src="' + self.itemImg(i.id) + '" alt=""><div class="itn">' + i.n + (S.enh[i.id] ? " +" + S.enh[i.id] : "") + '</div><div class="itd">' + self.eqText(i) + '</div></div>';
    });
    html += '</div><div class="secT">背包 · 消耗品（点击使用）</div><div class="itgrid">';
    this.ITEMS.filter(function (i) { return i.slot === "use"; }).forEach(function (i) {
      html += '<div class="itcard ' + (self.bagCount(i.id) > 0 ? "" : "out") + '" onclick="Shell.useItem(\'' + i.id + '\')">' +
        '<img src="' + self.itemImg(i.id) + '" alt=""><div class="itn">' + i.n + ' ×' + self.bagCount(i.id) + '</div><div class="itd">' + i.d + '</div></div>';
    });
    html += '</div><div class="secT">背包 · 系统材料（点击使用）</div><div class="itgrid">';
    this.ITEMS.filter(function (i) { return i.slot === "mat"; }).forEach(function (i) {
      html += '<div class="itcard ' + (self.bagCount(i.id) > 0 ? "" : "out") + '" onclick="Shell.useItem(\'' + i.id + '\')">' +
        '<img src="' + self.itemImg(i.id) + '" alt=""><div class="itn">' + i.n + ' ×' + self.bagCount(i.id) + '</div><div class="itd">' + i.d + '</div></div>';
    });
    html += '</div><div class="secT">持有资源</div><div class="ggrid">' +
      '<div class="stat"><div class="k">金币</div><div class="v">' + shFmt(S.gold) + '</div></div>' +
      '<div class="stat"><div class="k">讲台灰（强化材料）</div><div class="v">' + S.mats + '</div></div>' +
      '<div class="stat"><div class="k">沈知微星级</div><div class="v">' + ("★".repeat((S.stars && S.stars.shenzhiwei) || 0) || "—") + '</div></div>' +
      '<div class="stat"><div class="k">副本情报</div><div class="v">' + (S.intel ? "已解锁" : "未解锁") + '</div></div></div>' +
      '<div class="secT">概率公示（当前境界）</div><div class="card" style="font-size:10.5px;color:#9a91b8;line-height:2">' +
      this.QUALITIES.map(function (q, i) { return q.n + " " + self.QUALITY_RATE[Math.min(Math.floor((S.lv - 1) / 9), 5)][i] + "%"; }).join("　") +
      '<br>保底：每 10 次浏览必出珍品及以上；累计 80 次必出首个神话。</div>' +
      '<button class="actbtn" style="border-color:#342551;color:#8d84a8;background:#150d24" onclick="Shell.open(\'hero\')">查看完整角色属性</button>' +
      '<div style="font-size:9px;color:#5f5878;margin-top:8px;text-align:center">技能倍率：粉笔剑意 ' + skillAll + '% · 熄灯 ' + Math.round((1.2 + S.skillBonus + this.eqSum().skill) * 100) + '%</div>';
    $id("growBox").innerHTML = html;
    $id("btnLv").onclick = function () { self.levelUp(); };
  },
  levelUp: function () {
    var S = this.S, needGold = 120 + (S.lv - 1) * 90;
    var needDan = S.lv % 9 === 0 && S.lv > 0 ? 1 : 0;
    if (S.gold < needGold) { this.toast("金币不足"); return; }
    if (needDan && this.bagCount("dan") < needDan) { this.toast("缺少战力突破丹，去天命浏览碰碰运气"); return; }
    S.gold -= needGold;
    if (needDan) S.bag.dan -= 1;
    S.lv += 1;
    this.save(); AUDIO.sfx("heal");
    this.toast("升级成功 · Lv." + S.lv + (needDan ? "　境界突破" : ""));
    this.renderGrow();
  },
  equipItem: function (id) {
    var it = this.itemById(id);
    if (!it || it.slot === "use" || it.slot === "mat") return;
    this.S.equip[it.slot] = id;
    this.save(); AUDIO.sfx("click");
    this.toast("已装备：" + it.n);
    this.renderGrow();
  },
  unequip: function (slot) {
    this.S.equip[slot] = null;
    this.save(); AUDIO.sfx("click");
    this.renderGrow();
  },
  useItem: function (id) {
    var S = this.S, it = this.itemById(id);
    if (!it) return;
    if (this.bagCount(id) <= 0) { this.toast("数量不足"); return; }
    if (it.act === "buff") { S.nextBuff = true; S.buffTurns = 3; }
    else if (it.act === "exp") { S.mats += 200; }
    else if (it.act === "draw") { S.fateLeft += 1; }
    else if (it.act === "revive") { this.toast("战败时自动触发：复活一名倒下的同伴"); return; }
    else if (it.act === "summon") {
      var pool = this.COMPS.filter(function (c) { return !S.owned[c.id]; });
      if (pool.length) {
        var c = pool[Math.floor(Math.random() * pool.length)];
        S.owned[c.id] = true;
        this.toast("召唤成功：" + c.name + " 加入编队候选");
      } else { S.fate += 30; this.toast("同伴已全收服，折算天命值 +30"); }
      S.bag[id] -= 1; this.save(); AUDIO.sfx("ad"); this.renderGrow();
      return;
    }
    else if (it.act === "break") { this.toast("境界突破时自动消耗，无需手动使用"); return; }
    else if (it.act === "enhance") {
      var w = this.itemById(S.equip.weapon);
      if (!w) { this.toast("先装备一把武器"); return; }
      var lv = S.enh[w.id] || 0;
      if (lv >= 10) { this.toast("已达强化上限 +10"); return; }
      if (S.gold < 200) { this.toast("金币不足（强化需 200）"); return; }
      S.gold -= 200; S.enh[w.id] = lv + 1;
      S.bag[id] -= 1; this.save(); AUDIO.sfx("heal"); this.renderGrow();
      this.toast(w.n + " 强化至 +" + (lv + 1)); return;
    }
    else if (it.act === "star") {
      var cur = (S.stars && S.stars.shenzhiwei) || 0;
      if (cur >= 5) { this.toast("已达 5 星上限"); return; }
      S.stars.shenzhiwei = cur + 1;
      S.bag[id] -= 1; this.save(); AUDIO.sfx("heal"); this.renderGrow();
      this.toast("沈知微升至 " + (cur + 1) + " 星"); return;
    }
    else if (it.act === "intel") {
      if (S.intel) { this.toast("副本情报已解锁"); return; }
      S.intel = 1; S.bag[id] -= 1; this.save(); this.renderGrow();
      this.toast("已解锁副本敌人详情"); return;
    }
    else if (it.act === "offline") {
      var now = Date.now(), last = S.lastBox || (now - 2 * 3600 * 1000);
      var mins = Math.max(30, Math.min(8 * 60, (now - last) / 60000));
      var gold = Math.round(mins / 60 * 120), fate = Math.round(mins / 60 * 6);
      S.gold += gold; S.fate += fate; S.lastBox = now;
      S.bag[id] -= 1; this.save(); AUDIO.sfx("ad"); this.renderGrow();
      this.toast("离线 " + Math.round(mins) + " 分钟：金币 +" + gold + "，天命值 +" + fate); return;
    }
    else { this.toast("战斗中使用：前两章进副本后点「道具」"); return; }
    S.bag[id] -= 1;
    this.save(); this.toast(it.n + " 已使用");
  },

  /* ---------------- hero page ---------------- */
  renderHeroPage: function () {
    var S = this.S, h = this.heroStats();
    var sk1 = Math.round((2.6 + S.skillBonus + this.eqSum().skill) * 100);
    var sk2 = Math.round((1.2 + S.skillBonus + this.eqSum().skill) * 100);
    $id("heroContent").innerHTML =
      '<div class="card" style="display:flex;gap:13px">' +
      '<div style="width:104px;height:146px;border-radius:10px;overflow:hidden;border:1px solid #e8c37a;flex:none"><img src="' + this.IMG.heroCard + '" style="width:100%;height:100%;object-fit:cover;object-position:center 12%" alt=""></div>' +
      '<div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:6px"><div style="font-size:17px">' + this.hostName() + '</div>' +
      '<div style="font-size:11px;color:#e8c37a;letter-spacing:1px">' + this.realmText() + '　Lv.' + S.lv + '</div>' +
      '<div style="font-size:10.5px;color:#8d84a8">战力 <b style="color:#f8e7bb;font-size:16px">' + shFmt(this.power()) + '</b></div>' +
      '<div style="font-size:10px;color:#5f5878">章节进度 ' + this.clearedCount() + '/' + this.STAGES.length + '（含终章）</div></div></div>' +
      '<div class="secT">基础属性</div><div class="ggrid">' +
      '<div class="stat"><div class="k">生命</div><div class="v">' + shFmt(h.maxHp) + '</div></div>' +
      '<div class="stat"><div class="k">攻击</div><div class="v">' + shFmt(h.atk) + '</div></div>' +
      '<div class="stat"><div class="k">防御</div><div class="v">' + shFmt(h.def) + '</div></div>' +
      '<div class="stat"><div class="k">速度</div><div class="v">' + shFmt(h.spd) + '</div><div class="d">决定出手序</div></div></div>' +
      '<div class="secT">技能</div><div class="card" style="font-size:11px;line-height:2.1;color:#b9b0d4">' +
      '<b style="color:#e4dcf7">粉笔点刺</b>　单体 100%，命中回能 30<br>' +
      '<b style="color:#e4dcf7">粉笔剑意</b>　100 能量，单体 ' + sk1 + '%，破甲 30%<br>' +
      '<b style="color:#e4dcf7">熄灯</b>　60 能量，全体 ' + sk2 + '%<br>' +
      '<b style="color:#e4dcf7">靠墙防御</b>　本回合减伤 50%，回能 40</div>' +
      '<div class="secT">说明</div><div class="card" style="font-size:10px;color:#6f6688;line-height:1.9">' +
      '不设属性与克制，差异只体现在数值、技能类型与站位分工。<br>伤害 = 攻击 × 系数 × (1 − 防御 ÷ (防御 + 800))，暴击 1.5 倍。<br>' +
      '终章「星穹钟楼」为独立演出规则（行动条 / 战技点 / 终结技 cut-in / 击破 / 终幕弹幕）。</div>';
  },

  /* ---------------- gacha ---------------- */
  rollQuality: function () {
    var S = this.S;
    var idx = Math.min(Math.floor((S.lv - 1) / 9), 5), rates = this.QUALITY_RATE[idx];
    S.pity += 1;
    var q = 0;
    if (S.pity % 10 === 0) { q = 3 + Math.floor(Math.random() * 3); }
    else {
      var r = Math.random() * 100, acc = 0;
      for (var i = 0; i < 6; i++) { acc += rates[i]; if (r < acc) { q = i; break; } }
    }
    if (S.pity >= 80) q = 5;
    return Math.min(q, 5);
  },
  DROPS: ["power", "equip", "skill", "item", "info", "buff", "comp"],
  rollType: function () {
    var w = [26, 24, 16, 12, 8, 7, 7], r = Math.random() * 100, acc = 0;
    for (var i = 0; i < w.length; i++) { acc += w[i]; if (r < acc) return this.DROPS[i]; }
    return "power";
  },
  drawOnce: function () {
    var S = this.S;
    var q = this.rollQuality(), qq = this.QUALITIES[q], mult = q + 1;
    var type = this.rollType();
    if (type === "comp") {
      var has = this.COMPS.some(function (c) { return !S.owned[c.id]; });
      if (!has) type = "power";
    }
    var title = "", detail = "", gained = 0, c, pool;
    if (type === "comp") {
      pool = this.COMPS.filter(function (c2) { return !S.owned[c2.id]; });
      c = pool[Math.floor(Math.random() * pool.length)];
      S.owned[c.id] = true;
      title = "同伴 · " + c.name;
      detail = c.role + "　" + c.skill.name + "：" + c.skill.desc;
      gained = 600 * mult;
    } else if (type === "power") {
      var atkGain = 2 * mult, hpGain = 20 * mult;
      S.powerBonus += atkGain; S.hpBonus += hpGain;
      title = "战力灌注"; detail = "攻击 +" + atkGain + "　生命 +" + hpGain; gained = 120 * mult;
    } else if (type === "equip") {
      var dg = 2 * mult; S.defBonus += dg;
      title = "装备碎片"; detail = "防御 +" + dg; gained = 90 * mult;
    } else if (type === "skill") {
      var sb = 0.05 * mult; S.skillBonus += sb;
      title = "功法残页"; detail = "技能倍率 +" + Math.round(sb * 100) + "%"; gained = 100 * mult;
    } else if (type === "item") {
      S.bag.hp = (S.bag.hp || 0) + mult;
      title = "回血药剂 ×" + mult; detail = "战斗中可使用，回复 30% 生命"; gained = 30 * mult;
    } else if (type === "info") {
      title = "副本情报"; detail = "已标记下一关敌人数量与出手速度"; S.gold += 50; gained = 50;
    } else {
      S.nextBuff = true; title = "临时增益"; detail = "下一场战斗全队攻击 +15%"; gained = 60;
    }
    S.fate += gained;
    if (S.pity >= 80 && q === 5) S.pity = 0;
    this.save();
    return { q: qq, type: type, title: title, detail: detail, gained: gained };
  },
  renderGacha: function () {
    var self = this, S = this.S;
    var free = !S.freeUsed;
    $id("gFateLeft").textContent = S.fateLeft;
    $id("gNewbie").style.display = free ? "inline-block" : "none";
    $id("pityTxt").innerHTML = '累计浏览 ' + S.pity + ' 次 · 距下次保底 ' + (10 - S.pity % 10) + ' 次<br>已获得天命值 <b style="color:#f8e7bb">' + shFmt(S.fate) + '</b>';
    $id("btnDraw").disabled = !free && S.fateLeft <= 0;
    $id("btnDraw").textContent = free ? "免费浏览" : (S.fateLeft > 0 ? "浏览天命（观看广告）" : "今日次数已用完 · 明日再来");
    var shop = $id("shopList"); shop.innerHTML = "";
    [
      { n: "金币 ×3,000", cost: 30, fn: function () { S.gold += 3000; } },
      { n: "讲台灰 ×5（突破材料）", cost: 60, fn: function () { S.mats += 5; } },
      { n: "回血药剂 ×3", cost: 40, fn: function () { S.bag.hp = (S.bag.hp || 0) + 3; } },
      { n: "战力突破丹 ×1", cost: 120, fn: function () { S.bag.dan = (S.bag.dan || 0) + 1; } },
      { n: "装备强化石 ×2", cost: 90, fn: function () { S.bag.stone = (S.bag.stone || 0) + 2; } }
    ].forEach(function (it) {
      var row = document.createElement("div");
      row.className = "shopline";
      row.innerHTML = '<span>' + it.n + '</span><button>' + it.cost + ' 天命值</button>';
      row.querySelector("button").onclick = function () {
        if (S.fate < it.cost) { self.toast("天命值不足"); return; }
        S.fate -= it.cost; it.fn(); self.save(); AUDIO.sfx("ad"); self.renderGacha();
        self.toast("兑换成功：" + it.n);
      };
      shop.appendChild(row);
    });
  },
  onDraw: function () {
    var self = this, S = this.S, free = !S.freeUsed;
    if (!free && S.fateLeft <= 0) { this.toast("今日次数已用完，凌晨刷新"); return; }
    this.playAd(free ? "新手免费天命浏览" : "浏览天命", function () {
      if (free) S.freeUsed = 1; else S.fateLeft -= 1;
      var r = self.drawOnce();
      self.showGachaResult(r);
      if (self.S.freeUsed) { self.renderGacha(); }
    });
  },
  showGachaResult: function (r) {
    var card = $id("gCard");
    card.classList.remove("flip"); void card.offsetWidth; card.classList.add("flip");
    card.style.borderColor = r.q.c;
    card.style.boxShadow = "0 0 34px " + r.q.c;
    var glyph = r.type === "comp" ? "缘" : r.type === "skill" ? "诀" : r.type === "equip" ? "器" : r.type === "info" ? "卷" : "命";
    card.innerHTML = '<div style="text-align:center"><div style="font-size:12px;color:' + r.q.c + ';letter-spacing:4px">' + r.q.n + '</div>' +
      '<div class="q" style="color:' + r.q.c + ';text-shadow:0 0 18px ' + r.q.c + ';margin-top:6px">' + glyph + '</div></div>';
    this.panel('<div class="panel"><div class="tag">演示用模拟广告，未接入真实广告 SDK</div>' +
      '<div class="ptitle" style="font-size:20px;color:' + r.q.c + ';background:none;-webkit-background-clip:initial;background-clip:initial;-webkit-text-fill-color:' + r.q.c + '">' + r.q.n + '</div>' +
      '<div class="psub">' + r.title + '</div>' +
      '<div class="rows"><div>' + r.detail + '</div><div>折算天命值　<span class="v">+' + r.gained + '</span></div></div>' +
      '<div class="pbtns"><button class="gold" onclick="Shell.closePanel()">收下</button></div></div>');
    AUDIO.sfx("ad");
  },

  /* ---------------- me ---------------- */
  renderMe: function () {
    var S = this.S, cc = this.clearedCount();
    var titles = [
      { n: "三尺粉笔", c: S.cleared[0] },
      { n: "熄灯之后", c: S.cleared[1] },
      { n: "一人镇一楼", c: cc >= 3 },
      { n: "破境者", c: S.lv >= 10 },
      { n: "天命在握", c: S.pity >= 10 },
      { n: "神话初见", c: Object.keys(S.owned).length >= 5 },
      { n: "图书馆清场", c: S.cleared[5] },
      { n: "午夜报时终结者", c: S.cleared[6] }
    ];
    var html = '<div class="card" style="text-align:center"><div style="font-size:16px;color:#f8e7bb">' + this.hostName() + '</div>' +
      '<div style="font-size:10.5px;color:#8d84a8;margin-top:5px">' + this.realmText() + ' · Lv.' + S.lv + '</div>' +
      '<div style="font-size:10.5px;color:#f8e7bb;margin-top:4px">战力 ' + shFmt(this.power()) + '</div></div>' +
      '<div class="secT">称号</div><div class="ggrid">';
    titles.forEach(function (t) {
      html += '<div class="stat" style="' + (t.c ? "border-color:#5a4470" : "opacity:.45") + '"><div class="k">' + (t.c ? "已获得" : "未解锁") + '</div>' +
        '<div style="font-size:13px;color:' + (t.c ? "#f8e7bb" : "#5f5878") + ';margin-top:3px">' + t.n + '</div></div>';
    });
    html += '</div><div class="secT">战绩</div><div class="card" style="font-size:11px;color:#b9b0d4;line-height:2.1">' +
      '已通关 ' + cc + '/' + this.STAGES.length + ' 关（含终章）<br>已收服同伴 ' + Object.keys(S.owned).length + ' 名<br>累计浏览天命 ' + S.pity + ' 次</div>' +
      '<div class="secT">其他</div>' +
      '<button class="actbtn" style="margin-bottom:8px" onclick="Shell.showPoster()">生成战绩海报</button>' +
      '<button class="actbtn" style="margin-bottom:8px" onclick="Shell.cgRun(function(){ Shell.open(\'lobby\'); })">重看开场剧情</button>' +
      '<button class="actbtn" style="margin-bottom:8px" onclick="Shell.backToTitle()">返回标题</button>' +
      '<button class="actbtn" onclick="Shell.resetSave()">清空存档</button>' +
      '<div style="font-size:9px;color:#5f5878;text-align:center;margin-top:8px">当前版本 · 含开场剧情、前两章副本与终章星穹钟楼</div>';
    $id("meBox").innerHTML = html;
  },
  resetSave: function () {
    try { localStorage.removeItem(SHELL_KEY); localStorage.removeItem("ybjy_v5"); } catch (e) {}
    location.reload();
  },
  showPoster: function () {
    var S = this.S, cc = this.clearedCount();
    this.panel('<div class="posterWrap"><div class="poster">' +
      '<img class="pframe" src="' + this.itemImg("poster") + '" alt="">' +
      '<div class="pinner"><div class="pplaque"><img src="' + this.itemImg("plaque") + '" alt=""><span>' + this.hostName() + '</span></div>' +
      '<div class="phero"><img src="' + this.IMG.heroStand + '" alt=""></div>' +
      '<div class="pstat"><div><b>' + this.realmText() + '</b><em>Lv.' + S.lv + '</em></div>' +
      '<div><b>' + shFmt(this.power()) + '</b><em>战力</em></div>' +
      '<div><b>' + cc + '/' + this.STAGES.length + '</b><em>通关</em></div>' +
      '<div><b>' + Object.keys(S.owned).length + '</b><em>同伴</em></div></div></div></div>' +
      '<button class="actbtn" style="margin-top:10px" onclick="Shell.closePanel()">关闭</button></div>');
  }
};