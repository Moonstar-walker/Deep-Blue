"use strict";

var RANKS = ["D", "C", "B", "A", "S", "SS", "SSS"];
var RANK_TH = [0, 36, 90, 170, 270, 390, 560];
var RANK_COLORS = ["#9aa0b8", "#8fd4ff", "#7ee8c6", "#ffe07a", "#ffb35c", "#ff7f9e", "#fff2b0"];

var ALLY_DEFS = [
  {
    id: "hero", name: "宿", role: "宿主", path: "开拓", pathEn: "TRAILBLAZE", color: "#ffd36b",
    av: "assets/img/av_hero.jpg", fig: "figHero", cut: "cutHero", cutStyle: "full",
    hp: 5800, atk: 1080, def: 640, spd: 116, crit: 0.15, energyMax: 100,
    basic: { n: "粉笔点刺", ratio: 1.0, hits: 1, brk: 14, en: 22, sp: 1, desc: "单体 100% 攻击 · 获得 1 战技点" },
    skill: { n: "粉笔剑意", ratio: 2.0, hits: 1, brk: 36, en: 30, sp: 1, desc: "单体 200% 攻击 · 破甲（防 -20%，2 回合）" },
    ult: { n: "熄灯", en: 100, ratio: 1.75, hits: 1, brk: 24, desc: "全体 175% 攻击 · 我方回复 15 能量", cutSub: "LIGHTS OUT" },
    talent: "墙边补作业：每次击破触发时，额外获得 1 战技点。"
  },
  {
    id: "shen", name: "沈知微", role: "术刃", path: "毁灭", pathEn: "DESTRUCTION", color: "#d7b3ff",
    av: "assets/img/av_shen.jpg", fig: "figShen", cut: "cutShen", cutStyle: "full",
    hp: 4400, atk: 1420, def: 560, spd: 122, crit: 0.25, energyMax: 120,
    basic: { n: "裁纸", ratio: 1.0, hits: 1, brk: 12, en: 22, sp: 1, desc: "单体 100% 攻击 · 获得 1 战技点" },
    skill: { n: "以智为刃", ratio: 2.4, hits: 1, brk: 32, en: 30, sp: 1, desc: "单体 240% 攻击" },
    ult: { n: "知微 · 千刃星落", en: 120, ratio: 0.9, hits: 4, brk: 48, desc: "单体 4 段共 360% 攻击 · 目标处于破防易伤时伤害 +25%", cutSub: "THOUSAND BLADES" },
    talent: "残影：击破触发时，自身行动提前 25%。"
  },
  {
    id: "zhaotie", name: "赵铁", role: "坦克", path: "存护", pathEn: "PRESERVATION", color: "#ffc46b",
    av: "assets/img/av_zhaotie.jpg", fig: "figZhaotie", cut: null, cutStyle: "sprite",
    hp: 8200, atk: 680, def: 1050, spd: 92, crit: 0.1, energyMax: 110,
    basic: { n: "挡一下", ratio: 0.9, hits: 1, brk: 12, en: 20, sp: 1, desc: "单体 90% 攻击 · 获得 1 战技点" },
    skill: { n: "挡在前面", ratio: 0.8, hits: 1, brk: 20, en: 28, sp: 1, desc: "单体 80% 攻击 · 全队护盾（12% 生命 + 400）与 12% 减伤（2 回合）" },
    ult: { n: "铁壁", en: 110, ratio: 0, hits: 0, brk: 0, desc: "全队护盾（26% 最大生命）· 治疗 12% · 净化负面", cutSub: "IRON BULWARK" },
    talent: "不动如山：回合结束时若自身仍有护盾，全队回复 3% 生命。"
  },
  {
    id: "linyi", name: "林一", role: "输出", path: "巡猎", pathEn: "HUNT", color: "#9fd4ff",
    av: "assets/img/av_linyi.jpg", fig: "figLinyi", cut: null, cutStyle: "sprite",
    hp: 3900, atk: 1540, def: 500, spd: 118, crit: 0.35, energyMax: 110,
    basic: { n: "划重点", ratio: 1.05, hits: 1, brk: 12, en: 22, sp: 1, desc: "单体 105% 攻击 · 获得 1 战技点" },
    skill: { n: "一笔判", ratio: 2.3, hits: 1, brk: 30, en: 30, sp: 1, desc: "单体 230% 攻击" },
    ult: { n: "一划封神", en: 110, ratio: 3.8, hits: 1, brk: 40, desc: "单体 380% 攻击 · 目标处于破防易伤时伤害 +40%", cutSub: "FINAL STROKE" },
    talent: "追笔：敌方被击破时立即追加一次 120% 攻击（每回合一次）。"
  },
  {
    id: "bailu", name: "白露", role: "群攻 / 治疗", path: "丰饶", pathEn: "ABUNDANCE", color: "#b8f0ff",
    av: "assets/img/av_bailu.jpg", fig: "figBailu", cut: null, cutStyle: "sprite",
    hp: 4700, atk: 880, def: 590, spd: 104, crit: 0.12, energyMax: 130,
    basic: { n: "点名", ratio: 0.9, hits: 1, brk: 12, en: 22, sp: 1, desc: "单体 90% 攻击 · 治疗生命最低的友方 5%" },
    skill: { n: "晚风过场", ratio: 1.1, hits: 1, brk: 18, en: 30, sp: 1, desc: "全体 110% 攻击 · 全队回复 12% 生命与 8 能量" },
    ult: { n: "晚风星雨", en: 130, ratio: 0, hits: 0, brk: 0, desc: "全队回复 28% 生命与 30 能量 · 净化负面", cutSub: "EVENING RAIN" },
    talent: "露水：回合结束时治疗生命最低的友方 4% 生命。"
  },
  {
    id: "chenmo", name: "陈默", role: "控制", path: "虚无", pathEn: "NIHILITY", color: "#c79bff",
    av: "assets/img/av_chenmo.jpg", fig: "figChenmo", cut: null, cutStyle: "sprite",
    hp: 4300, atk: 1000, def: 620, spd: 120, crit: 0.18, energyMax: 110,
    basic: { n: "合上书", ratio: 0.95, hits: 1, brk: 12, en: 22, sp: 1, desc: "单体 95% 攻击 · 获得 1 战技点" },
    skill: { n: "噤声", ratio: 1.6, hits: 1, brk: 20, en: 30, sp: 1, desc: "单体 160% 攻击 · 行动延后 25% · 攻击 -15%（2 回合）· 受伤 +8%" },
    ult: { n: "收声", en: 110, ratio: 2.4, hits: 1, brk: 24, desc: "全体 240% 攻击 · 主目标行动延后 15% · 受伤 +15%（2 回合）", cutSub: "SILENCE" },
    talent: "静音领域：被陈默技能命中的敌人受到伤害 +8%，持续 2 回合。"
  }
];

var BLESSINGS = [
  { id: "overtime", n: "加班费", ch: "终", d: "终结技伤害 +20%", fn: function (b) { b.ultBonus += 0.2; } },
  { id: "slack", n: "带薪摸鱼", ch: "点", d: "战技点上限 +1，并立即补充 2 点", fn: function (b) { b.spMaxAdd += 1; } },
  { id: "breaker", n: "拆钟匠", ch: "破", d: "破防效率 +30%", fn: function (b) { b.breakBonus += 0.3; } },
  { id: "raise", n: "涨薪通知", ch: "攻", d: "全队攻击力 +12%", fn: function (b) { b.atkBonus += 0.12; } },
  { id: "refill", n: "续杯", ch: "愈", d: "每回合开始回复全队 4% 生命", fn: function (b) { b.regen += 0.04; } },
  { id: "fast", n: "倍速播放", ch: "速", d: "全队速度 +8%", fn: function (b) { b.spdBonus += 0.08; } },
  { id: "adAgain", n: "再来一条", ch: "能", d: "击破触发时全队回复 12 能量", fn: function (b) { b.breakEnergy += 12; } },
  { id: "mute", n: "免打扰", ch: "免", d: "每场战斗首次致命伤免疫，保留 1 点生命", fn: function (b) { b.reviveOnce = true; } },
  { id: "blocker", n: "弹窗拦截", ch: "弹", d: "召唤物出现时立即损失 25% 最大生命", fn: function (b) { b.addNuke += 0.25; } }
];

var TEXTS = {
  narration: [
    "校钟楼的指针，停在了 23:59。",
    "「叮——恭喜宿主，天命广告系统全新版本已上线：午夜特供频道。」",
    "「今晚的压轴商品，是你们的——命。」"
  ],
  bossIntroLine: "「各位观众晚上好——欢迎收看《天命广告》午夜特别节目，我是主持人星铃。」",
  heroLine: "「广告位，我不租。命，我自己带走。」",
  shenLine: "「台上那位——你的节目，该收场了。」",
  phase2: "「收视率还不够呢……那就把钟，拨快一点吧。」",
  lastSpell: "「零点了哦。乖孩子该睡觉了——这一击，是今晚的压轴广告！」",
  defeatLine: "「……真是的，明明人家才是主角嘛……」",
  ending: [
    "钟楼停摆的清晨，演播厅的灯一盏盏亮起。",
    "「叮——恭喜宿主通关，天命广告系统结算奖励已到账。」",
    "而被停职的报时姬，抱着她的钟表，开始了新一档节目——《早间新闻》。"
  ],
  help: [
    ["行动条", "左侧为行动序列，速度越快行动越频繁；击破、破防与拉条会改变出手顺序。"],
    ["战技点", "全队共享 0–5 点。普攻 +1，战技消耗 1，终结技不消耗战技点。"],
    ["终结技", "能量满后点击角色卡或「终结技」按钮释放，可在自己的行动回合内随时插入。"],
    ["击破", "打空 Boss 血条下的破防条即可击破：Boss 眩晕 1 回合、受伤 +50%。Boss 升空演出期间不可击破。"],
    ["破绽", "Boss 转阶段或终幕落地后会进入破绽期：受伤大幅增加、行动被拖后——集中倾泻火力。"],
    ["敲钟", "终幕弹幕到来时按 空格 或点击屏幕「完美敲钟」，可减伤 35% 并获得 1 战技点。"],
    ["快捷键", "1–6 释放对应角色终结技 · A/D 切换目标 · Tab 自动 · R 重开 · Esc 暂停"]
  ]
};

function unitPos(u) {
  if (!u) return { x: 360, y: 560 };
  if (u.side === "ally") {
    var i = B.allies.indexOf(u);
    if (i < 0) i = 0;
    return { x: LAYOUT.allyX[i], y: LAYOUT.allyY - LAYOUT.allyH * 0.55 };
  }
  if (u.kind === "boss") {
    var fly = u.fly || 0;
    return { x: LAYOUT.bossX, y: LAYOUT.bossY - LAYOUT.bossH * 0.55 - fly * 190 };
  }
  var p = LAYOUT.addPos[u.slot] || LAYOUT.addPos[0];
  return { x: p.x, y: p.y - 36 };
}

function allyById(id) {
  for (var i = 0; i < B.allies.length; i++) if (B.allies[i].id === id) return B.allies[i];
  return null;
}

function rankOf(combo) {
  var idx = 0;
  for (var i = 0; i < RANK_TH.length; i++) if (combo >= RANK_TH[i]) idx = i;
  return idx;
}