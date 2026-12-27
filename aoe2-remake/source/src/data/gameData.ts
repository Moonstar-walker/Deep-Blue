/* =========================================================================
 *  帝国时代 II · 离线复刻  —  单一数据源 gameData.ts
 *  数值按照任务书：13 文明 / 3 时代 / 20 建筑 / 18 陆军 + 7 海军 + 英雄
 *  19 项通用科技 + 文明独特科技 / 4 张随机图 / 4 战役 / 3 模式 / 12 成就
 * ========================================================================= */

export type ResKey = 'W' | 'F' | 'G' | 'S';
export type Cost = Partial<Record<ResKey, number>>;
export type Age = 1 | 2 | 3;
export type ArmorClass = 'infantry' | 'spear' | 'archer' | 'cavalry' | 'camel' | 'elephant' | 'siege' | 'monk' | 'ship' | 'building' | 'unique';
export type TerrainCode = 0 | 1 | 2 | 3 | 4 | 5 | 6; // grass, dirt, sand, mud, water, shallow, cliff

export const RES_KEYS: ResKey[] = ['W', 'F', 'G', 'S'];
export const RES_NAMES: Record<ResKey, string> = { W: '木', F: '肉', G: '金', S: '石' };
export const RES_COLORS: Record<ResKey, string> = { W: '#c98e4b', F: '#e25f55', G: '#f2c84b', S: '#a9b3bf' };
export const AGE_NAMES = ['', '开拓', '城堡', '帝王'];
export const AGE_ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
export const POP_CAP = 125;
export const TICK_MS = 50;
export const STORAGE_PREFIX = 'aoe2_remake_v1_';
export const WONDER_TIME = 300;
export const RELIC_TIME = 300;

export interface Bonus { cls: ArmorClass; amount: number }
export interface UnitDef {
  id: string; name: string; en: string; icon: string;
  building: string | string[];
  age: Age;
  cost: Cost;
  hp: number; attack: number; attackType: 'melee' | 'ranged' | 'none';
  cls: ArmorClass; extraClasses?: ArmorClass[];
  armor: [number, number];
  range: number; minRange?: number; reload: number; speed: number; los: number; trainTime: number;
  bonus?: Bonus[];
  line?: string; tier?: number; upgradeFrom?: string; upgradeTo?: string;
  civ?: string; hero?: boolean; unique?: boolean;
  radius: number;
  garrisonCap?: number;
  splash?: number; splashEnemyOnly?: boolean; splashFull?: boolean;
  pierceCount?: number; pierceRange?: number;
  trample?: number;
  hitChance?: number;
  selfDestruct?: boolean;
  trade?: boolean; fish?: boolean; transport?: number;
  heal?: number; convert?: number;
  trebuchet?: boolean; packSpeed?: number;
  arrowShip?: boolean;
  buildingsOnly?: boolean;
  reqTech?: string; slows?: boolean;
  desc: string;
}

export interface BuildingDef {
  id: string; name: string; icon: string;
  age: Age; cost: Cost; size: [number, number];
  hp: number[]; armor: [number, number]; fixedArmor?: boolean;
  buildTime: number; los: number;
  attack?: number; attackClass?: ArmorClass; reload?: number; range?: number; minRange?: number; arrows?: number;
  garrison?: number; pop?: number; drop?: ResKey[]; dropFood?: boolean;
  trains?: string[]; techs?: string[];
  wall?: boolean; gate?: boolean; wonder?: boolean; castle?: boolean; tc?: boolean; dock?: boolean; farm?: boolean; house?: boolean; military?: boolean; eco?: boolean;
  desc: string;
}

export interface TechDef {
  id: string; name: string; cost: Cost; time: number; building: string[]; age: Age;
  desc: string; civ?: string; unique?: boolean; upgradeTo?: string;
  reqTech?: string; reqBuilding?: string;
}

export interface CivDef {
  id: string; name: string; en: string; shield: string; color: string;
  arch: string; music: 'west' | 'east' | 'mead' | 'eastAsia' | 'sea' | 'steppe' | 'africa' | 'andes';
  uu: string[]; uniqueTechs: string[];
  bonuses: string[];
  disabled: string[];
  disabledUnits?: string[];
  teamBonus: string;
  wonderName: string;
}

export interface MapDef { id: string; name: string; en: string; desc: string; icon: string }
export interface CampaignDef {
  id: string; title: string; stars: number; age: Age; civ: string;
  enemies: string[]; start: Cost; mapSize: number; subs: string[];
  intro: string; objectiveShort: string[]; acts?: string[];
  achievement: string; hidden?: boolean; dayNight?: boolean;
  wonderAllowed?: boolean; buildBlocked?: string[];
}

export interface AchievementDef { id: string; name: string; desc: string; icon: string; hidden?: boolean }

/* ------------------------------ 资源与常量 ------------------------------ */
export const GATHER_RATE = { wood: 0.39, berry: 0.31, sheep: 0.33, hunt: 0.41, farm: 0.35, gold: 0.38, stone: 0.36, fish: 0.45 };
export const CARRY_CAP = { villager: 10, villagerLoom: 13, fishingShip: 15 };
export const AGE_COST: Record<number, { cost: Cost; time: number; name: string }> = {
  2: { cost: { F: 550, G: 150 }, time: 90, name: '城堡时代' },
  3: { cost: { F: 900, G: 650 }, time: 120, name: '帝王时代' },
};
export const START_RES_STANDARD: Cost = { W: 200, F: 200, G: 100, S: 200 };
export const START_RES_HIGH: Cost = { W: 1000, F: 1000, G: 800, S: 600 };
export const REGICIDE_RES: Cost = { W: 10000, F: 10000, G: 10000, S: 10000 };

export const TECH_NAMES = {
  forging1: '近战锻造Ⅰ', forging2: '近战锻造Ⅱ', archery1: '远程箭术Ⅰ', archery2: '远程箭术Ⅱ',
  armor1: '全军重甲Ⅰ', armor2: '全军重甲Ⅱ',
  ballistics: '弹道学', murderHoles: '近射孔', masonry: '石工与垛墙', chemistry: '化学', siegeEngineers: '攻城技师',
  loom: '织布机与手推车', doubleAxe: '伐木强化', heavyPlow: '重犁', goldMining: '采矿强化',
  husbandry: '血统与畜牧', sanctity: '圣洁与救赎', dryDock: '干船坞', conscription: '征兵',
  championUp: '冠军剑士晋升', halberdierUp: '长戟兵晋升', arbalestUp: '劲弩手晋升', eliteSkirmUp: '精锐掷矛手晋升',
  cavArcherUp: '重装骑射手晋升', lightCavUp: '翼骑兵晋升', paladinUp: '游侠晋升', heavyCamelUp: '重装骆驼晋升',
  eliteElephantUp: '精锐象兵晋升', heavyRamUp: '重型冲车晋升', onagerUp: '中型投石车晋升', heavyScorpUp: '重型弩炮晋升',
  warGalleyUp: '大战舰晋升', fastFireUp: '快速喷火船晋升', heavyDemoUp: '重型爆破船晋升',
} as const;

const T = (id: string, name: string, cost: Cost, time: number, building: string[], age: Age, desc: string, extra: Partial<TechDef> = {}): TechDef =>
  ({ id, name, cost, time, building, age, desc, ...extra });

export const TECHS: Record<string, TechDef> = {};
const addTech = (t: TechDef) => { TECHS[t.id] = t; };

// 铁匠铺 6 项
addTech(T('forging1', TECH_NAMES.forging1, { F: 150, G: 50 }, 35, ['blacksmith'], 1, '步兵与骑兵近战攻击 +2'));
addTech(T('forging2', TECH_NAMES.forging2, { F: 300, G: 200 }, 35, ['blacksmith'], 3, '步兵与骑兵近战攻击 +2'));
addTech(T('archery1', TECH_NAMES.archery1, { F: 120, G: 60 }, 35, ['blacksmith'], 1, '射手 / 箭塔 / 城堡 / 战船 攻击 +1、射程 +1'));
addTech(T('archery2', TECH_NAMES.archery2, { F: 300, G: 200 }, 35, ['blacksmith'], 3, '射手 / 箭塔 / 城堡 / 战船 攻击 +2、射程 +1'));
addTech(T('armor1', TECH_NAMES.armor1, { F: 220, G: 120 }, 35, ['blacksmith'], 2, '步兵 / 骑兵 / 射手 近防 +1、远防 +1'));
addTech(T('armor2', TECH_NAMES.armor2, { F: 350, G: 220 }, 35, ['blacksmith'], 3, '步兵 / 骑兵 / 射手 近防 +2、远防 +2'));
// 大学 5 项
addTech(T('ballistics', TECH_NAMES.ballistics, { W: 300, G: 175 }, 50, ['university'], 2, '远程弹道按目标速度解算提前量'));
addTech(T('murderHoles', TECH_NAMES.murderHoles, { F: 200, S: 100 }, 35, ['university'], 2, '消除箭塔与城堡 1 格射击盲区'));
addTech(T('masonry', TECH_NAMES.masonry, { F: 250, S: 150 }, 45, ['university'], 2, '石墙直升 3000 血垛墙，其余建筑血 +20%，全 20 建筑护甲 +2/+2'));
addTech(T('chemistry', TECH_NAMES.chemistry, { F: 300, G: 200 }, 45, ['university'], 3, '远程攻击 +1 并附火箭，解锁火枪手与炮舰'));
addTech(T('siegeEngineers', TECH_NAMES.siegeEngineers, { F: 500, W: 550 }, 40, ['university'], 3, '远程攻城器射程 +1，所有攻城器拆建筑 +20%'));
// 经济军事 8 项
addTech(T('loom', TECH_NAMES.loom, { F: 180, G: 60 }, 50, ['tc'], 1, '村民血 +15、护甲 +1/+2、速度 +10%、负重 +25%'));
addTech(T('doubleAxe', TECH_NAMES.doubleAxe, { F: 150, W: 80 }, 35, ['lumberCamp'], 2, '伐木 +30%'));
addTech(T('heavyPlow', TECH_NAMES.heavyPlow, { F: 150, W: 150 }, 35, ['mill'], 2, '农田食物 200 → 400'));
addTech(T('goldMining', TECH_NAMES.goldMining, { F: 150, W: 100 }, 35, ['miningCamp'], 2, '采金与采石 +25%'));
addTech(T('husbandry', TECH_NAMES.husbandry, { F: 200, G: 100 }, 40, ['stable'], 2, '骑兵血 +20%、速度 +10%'));
addTech(T('sanctity', TECH_NAMES.sanctity, { G: 400 }, 45, ['monastery'], 2, '僧侣血 +15，可招降建筑与攻城器'));
addTech(T('dryDock', TECH_NAMES.dryDock, { F: 500, G: 350 }, 45, ['dock'], 3, '船只速度 +15%，运输船载量翻倍'));
addTech(T('conscription', TECH_NAMES.conscription, { F: 150, G: 150 }, 40, ['castle'], 3, '全军生产速度 +33%'));
// 兵种晋升
addTech(T('championUp', TECH_NAMES.championUp, { F: 450, G: 200 }, 40, ['barracks'], 3, '剑士晋升为冠军剑士', { upgradeTo: 'champion', reqBuilding: 'militia' }));
addTech(T('halberdierUp', TECH_NAMES.halberdierUp, { F: 300, G: 400 }, 40, ['barracks'], 3, '长枪兵晋升为长戟兵', { upgradeTo: 'halberdier', reqBuilding: 'spearman' }));
addTech(T('arbalestUp', TECH_NAMES.arbalestUp, { F: 350, G: 300 }, 40, ['archeryRange'], 3, '步弓兵晋升为劲弩手', { upgradeTo: 'arbalest', reqBuilding: 'archer' }));
addTech(T('eliteSkirmUp', TECH_NAMES.eliteSkirmUp, { W: 200, G: 100 }, 35, ['archeryRange'], 2, '掷矛手晋升为精锐掷矛手', { upgradeTo: 'eliteSkirmisher', reqBuilding: 'skirmisher' }));
addTech(T('cavArcherUp', TECH_NAMES.cavArcherUp, { F: 500, G: 350 }, 40, ['archeryRange'], 3, '骑射手晋升为重装骑射手', { upgradeTo: 'heavyCavArcher', reqBuilding: 'cavArcher' }));
addTech(T('lightCavUp', TECH_NAMES.lightCavUp, { F: 500, G: 400 }, 40, ['stable'], 3, '斥候晋升为翼骑兵', { upgradeTo: 'lightCavalry', reqBuilding: 'scout' }));
addTech(T('paladinUp', TECH_NAMES.paladinUp, { F: 800, G: 500 }, 50, ['stable'], 3, '骑士晋升为游侠', { upgradeTo: 'paladin', reqBuilding: 'knight' }));
addTech(T('heavyCamelUp', TECH_NAMES.heavyCamelUp, { F: 350, G: 300 }, 40, ['stable'], 3, '骆驼晋升为重装骆驼', { upgradeTo: 'heavyCamel', reqBuilding: 'camel' }));
addTech(T('eliteElephantUp', TECH_NAMES.eliteElephantUp, { F: 600, G: 400 }, 45, ['stable'], 3, '象兵晋升为精锐象兵', { upgradeTo: 'eliteElephant', reqBuilding: 'warElephant' }));
addTech(T('heavyRamUp', TECH_NAMES.heavyRamUp, { F: 600, G: 400 }, 45, ['siegeWorkshop'], 3, '冲车晋升为重型冲车', { upgradeTo: 'heavyRam', reqBuilding: 'batteringRam' }));
addTech(T('onagerUp', TECH_NAMES.onagerUp, { F: 650, G: 400 }, 45, ['siegeWorkshop'], 3, '投石车晋升为中型投石车', { upgradeTo: 'onager', reqBuilding: 'mangonel' }));
addTech(T('heavyScorpUp', TECH_NAMES.heavyScorpUp, { W: 500, G: 400 }, 40, ['siegeWorkshop'], 3, '弩炮晋升为重型弩炮', { upgradeTo: 'heavyScorpion', reqBuilding: 'scorpion' }));
addTech(T('warGalleyUp', TECH_NAMES.warGalleyUp, { F: 400, W: 315 }, 40, ['dock'], 3, '战船晋升为大战舰', { upgradeTo: 'warGalley', reqBuilding: 'galley' }));
addTech(T('fastFireUp', TECH_NAMES.fastFireUp, { W: 280, G: 250 }, 35, ['dock'], 3, '喷火船晋升为快速喷火船', { upgradeTo: 'fastFireShip', reqBuilding: 'fireShip' }));
addTech(T('heavyDemoUp', TECH_NAMES.heavyDemoUp, { W: 200, G: 300 }, 35, ['dock'], 3, '爆破船晋升为重型爆破船', { upgradeTo: 'heavyDemoShip', reqBuilding: 'demolitionShip' }));

/* ------------------------------ 13 文明 ------------------------------ */
const U = (civ: string, name: string, cost: Cost, time: number, building: string[], age: Age, desc: string, upgradeTo?: string, reqBuilding?: string): TechDef =>
  ({ id: `${civ}_u`, name, cost, time, building, age, desc, civ: civ.replace(/G$/, ''), unique: true, upgradeTo, reqBuilding });
const cTechs: Record<string, TechDef[]> = {
  britons: [
    U('britons', '义勇', { W: 600, G: 400 }, 40, ['castle'], 2, '步弓兵（含长弓手）射程 +1，箭塔攻击 +2'),
    U('britonsG', '战狼', { W: 750, G: 400 }, 40, ['castle'], 3, '巨型投石机溅射 0.75 格，对单位 100% 伤害'),
  ],
  franks: [
    U('franks', '胡须斧', { F: 300, G: 300 }, 40, ['castle'], 2, '掷斧手射程 +1'),
    U('franksG', '骑士精神', { W: 550, G: 350 }, 45, ['castle'], 2, '马厩训练速度 +40%'),
  ],
  chinese: [
    U('chinese', '长城', { W: 400, S: 200 }, 40, ['castle'], 2, '城墙与箭塔血 +30%'),
    U('chineseG', '火箭术', { W: 600, G: 550 }, 45, ['castle'], 3, '诸葛弩主箭与弩炮攻击 +25%，战船附火箭'),
  ],
  japanese: [
    U('japanese', '射箭孔', { W: 300, S: 300 }, 40, ['castle'], 2, '箭塔基础箭与上限 +2（至 7）'),
    U('japaneseG', '弹射器', { W: 400, G: 400 }, 45, ['castle'], 3, '巨型投石机拆装 4 倍速（1.25 秒），射速 +33%'),
  ],
  persians: [
    U('persians', '波斯弓', { F: 400, G: 300 }, 40, ['castle'], 2, '步弓兵仅需 60 木、免金'),
    U('persiansG', '城堡堡垒', { W: 600, G: 300 }, 45, ['castle'], 3, '城堡 +4 攻，每箭对攻城 +4，承受附加伤害 -25%'),
  ],
  poles: [
    U('poles', '贵族特权', { F: 500, G: 300 }, 40, ['castle'], 2, '骑兵黄金成本 -60%（骑士系 75G → 30G）'),
    U('polesG', '列希特遗产', { F: 700, G: 500 }, 45, ['castle'], 3, '斥候 / 翼骑兵践踏 0.5 格（50%）'),
  ],
  teutons: [
    U('teutons', '铁甲', { W: 400, F: 350 }, 40, ['castle'], 2, '攻城器近防 +4'),
    U('teutonsG', '垛口', { F: 600, S: 400 }, 45, ['castle'], 3, '城堡射程 +3，驻扎步兵可射箭'),
  ],
  danes: [
    U('danes', '狂化', { F: 450, G: 300 }, 40, ['castle'], 2, '步兵按损失血量最高 +50% 攻击'),
    U('danesG', '北方之怒', { W: 600, G: 400 }, 45, ['castle'], 3, '攻城器 / 炮舰 / 战船拆建筑 +40% 且射程 +1'),
  ],
  saracens: [
    U('saracens', '比马里斯坦', { W: 300, G: 200 }, 40, ['castle'], 2, '僧侣获得 4 格范围群体治疗 1.5 血/秒'),
    U('saracensG', '配重', { F: 600, G: 450 }, 45, ['castle'], 3, '投石车与巨型投石机攻击 +15%'),
  ],
  vietnamese: [
    U('vietnamese', '华盖', { F: 250, G: 250 }, 40, ['castle'], 2, '象兵血 +100'),
    U('vietnameseG', '交子', { F: 500, W: 200 }, 45, ['castle'], 3, '伐木场交木时额外获得 10% 等值黄金'),
  ],
  mongols: [
    U('mongols', '游牧', { W: 300, G: 150 }, 40, ['castle'], 2, '房屋被毁不降低人口上限'),
    U('mongolsG', '操练', { F: 500, G: 450 }, 45, ['castle'], 3, '攻城器移动与打包速度 +50%'),
  ],
  ethiopians: [
    U('ethiopians', '皇家卫队', { F: 300, G: 300 }, 40, ['castle'], 2, '弯刀勇士与骆驼受到骑兵附加伤害 -3'),
    U('ethiopiansG', '扭力引擎', { F: 900, G: 550 }, 45, ['castle'], 3, '冲车 / 投石车 / 弩炮爆炸半径 +0.45 格'),
  ],
  mapuche: [
    U('mapuche', '马隆突袭', { F: 450, G: 300 }, 40, ['castle'], 2, '投索骑手与掷矛手穿透 1.5 格，对后排造成 50% 伤害'),
    U('mapucheG', '部族大联盟', { W: 550, G: 350 }, 45, ['castle'], 3, '全队特色兵造价 -15%'),
  ],
};
for (const arr of Object.values(cTechs)) arr.forEach(addTech);

export const CIVS: Record<string, CivDef> = {
  britons: {
    id: 'britons', name: '不列颠', en: 'Britons', shield: '狮心', color: '#d6453d', arch: 'west', music: 'west',
    uu: ['longbowman'], uniqueTechs: ['britons_u', 'britonsG_u'], teamBonus: '靶场训练速度 +10%',
    bonuses: ['城镇中心仅需 138W 100S（-50% 木）', '牧羊采集 +25%', '步弓兵含长弓手城 / 帝各 +1 射程'],
    disabled: ['paladinUp', 'heavyCamelUp', 'husbandry', 'heavyRamUp'],
    disabledUnits: ['paladin', 'heavyCamel', 'heavyRam'],
    wonderName: '巨石阵',
  },
  franks: {
    id: 'franks', name: '法兰克', en: 'Franks', shield: '鸢尾', color: '#3f6fd6', arch: 'west', music: 'west',
    uu: ['throwingAxeman'], uniqueTechs: ['franks_u', 'franksG_u'], teamBonus: '骑兵训练速度 +10%',
    bonuses: ['骑兵血 +20%', '城堡仅需 488 石（-25%）', '免费获得重犁'],
    disabled: ['arbalestUp', 'archery2', 'heavyCamelUp'], disabledUnits: ['arbalest', 'heavyCamel'],
    wonderName: '兰斯大教堂',
  },
  chinese: {
    id: 'chinese', name: '中国', en: 'Chinese', shield: '蟠龙', color: '#e0b23a', arch: 'eastAsia', music: 'eastAsia',
    uu: ['chuKoNu'], uniqueTechs: ['chinese_u', 'chineseG_u'], teamBonus: '农田食物 +10%',
    bonuses: ['开局 +3 民（初 10 人口），初资少 200F 50W', '升城堡科技 -15%、升帝王 -20%', '解锁震天雷投掷手（钓鱼城）'],
    disabled: ['paladinUp', 'heavyCamelUp'], disabledUnits: ['paladin', 'handCannoneer', 'cannonGalleon'],
    wonderName: '天坛祈年殿',
  },
  japanese: {
    id: 'japanese', name: '日本', en: 'Japanese', shield: '三叶', color: '#e05a8a', arch: 'eastAsia', music: 'eastAsia',
    uu: ['samurai'], uniqueTechs: ['japanese_u', 'japaneseG_u'], teamBonus: '步兵攻击速度 +10%',
    bonuses: ['步兵攻击速度 +33%', '渔船 120 血且捕鱼 +20%', '磨坊 / 伐木场 / 采矿场仅需 50W'],
    disabled: ['paladinUp', 'heavyCamelUp', 'heavyRamUp'], disabledUnits: ['paladin', 'heavyCamel', 'heavyRam'],
    wonderName: '东大寺',
  },
  persians: {
    id: 'persians', name: '波斯', en: 'Persians', shield: '神鸟', color: '#35b39b', arch: 'middleEast', music: 'mead',
    uu: ['warElephant'], uniqueTechs: ['persians_u', 'persiansG_u'], teamBonus: '骑士血 +10%',
    bonuses: ['城镇中心与码头双倍血量', '城镇中心 / 码头工作效率城 +15% / 帝 +20%', '城堡堡垒：附加伤 -25%'],
    disabled: ['championUp', 'arbalestUp', 'archery2'], disabledUnits: ['champion', 'arbalest'],
    wonderName: '波斯波利斯',
  },
  poles: {
    id: 'poles', name: '波兰', en: 'Poles', shield: '白鹰', color: '#d94f6e', arch: 'east', music: 'west',
    uu: ['obuch'], uniqueTechs: ['poles_u', 'polesG_u'], teamBonus: '投石车攻击 +5%',
    bonuses: ['福尔瓦克替代磨坊：125W、+5 人口，5 格内新 / 复耕农田立即收获 10% 食物', '采石 +50%', '村民每秒回复 0.25 血'],
    disabled: ['paladinUp', 'halberdierUp', 'heavyCamelUp'], disabledUnits: ['paladin', 'halberdier', 'heavyCamel'],
    wonderName: '瓦维尔城堡',
  },
  teutons: {
    id: 'teutons', name: '条顿', en: 'Teutons', shield: '黑十字', color: '#8b929c', arch: 'central', music: 'west',
    uu: ['teutonicKnight'], uniqueTechs: ['teutons_u', 'teutonsG_u'], teamBonus: '房屋 +2 人口',
    bonuses: ['农田复耕仅需 36W', '步兵 / 骑兵城 / 帝各 +1 近防', '免费近射孔，抗招降（6 秒 / 12% / 14 秒）'],
    disabled: ['lightCavUp', 'archery2', 'heavyCamelUp'], disabledUnits: ['lightCavalry', 'heavyCamel'],
    wonderName: '科隆大教堂',
  },
  danes: {
    id: 'danes', name: '丹麦', en: 'Danes', shield: '渡鸦', color: '#c3503d', arch: 'north', music: 'sea',
    uu: ['jomsviking'], uniqueTechs: ['danes_u', 'danesG_u'], teamBonus: '码头造价 -10%',
    bonuses: ['摧毁建筑掠夺其造价 25%', '兵营与攻城武器厂晋升 -66% 黄金', '战船系速度 +10%（龙头船）'],
    disabled: ['paladinUp', 'heavyCamelUp'], disabledUnits: ['paladin', 'heavyCamel', 'handCannoneer'],
    wonderName: '耶灵石碑',
  },
  saracens: {
    id: 'saracens', name: '撒拉森', en: 'Saracens', shield: '新月', color: '#2fa37c', arch: 'middleEast', music: 'mead',
    uu: ['mamluk'], uniqueTechs: ['saracens_u', 'saracensG_u'], teamBonus: '骑射手对建筑 +1',
    bonuses: ['市场税率仅 5%', '战船攻击速度 +25%', '骆驼血 +25%', '运输船 200 血，载量 10（干船坞 20）'],
    disabled: ['paladinUp', 'halberdierUp'], disabledUnits: ['paladin', 'halberdier'],
    wonderName: '大马士革清真寺',
  },
  vietnamese: {
    id: 'vietnamese', name: '越南', en: 'Vietnamese', shield: '铜鼓', color: '#e27a3f', arch: 'southeastAsia', music: 'sea',
    uu: ['rattanArcher'], uniqueTechs: ['vietnamese_u', 'vietnameseG_u'], teamBonus: '投索骑手对建筑 +1',
    bonuses: ['开局可见敌方城镇中心', '织布 / 伐木 / 重犁 / 采矿 / 干船坞免木且耗时 -50%', '射手血 +20%', '免费征兵'],
    disabled: ['paladinUp', 'heavyCamelUp'], disabledUnits: ['paladin', 'heavyCamel', 'handCannoneer'],
    wonderName: '顺化皇城',
  },
  mongols: {
    id: 'mongols', name: '蒙古', en: 'Mongols', shield: '苍狼', color: '#4f7fc7', arch: 'steppe', music: 'steppe',
    uu: ['mangudai'], uniqueTechs: ['mongols_u', 'mongolsG_u'], teamBonus: '斥候视野 +2',
    bonuses: ['狩猎采集 +40%', '骑射手攻击速度 +25%', '轻骑兵城 / 帝血 +20% / +30%'],
    disabled: ['paladinUp', 'halberdierUp', 'armor2'], disabledUnits: ['paladin', 'halberdier', 'cannonGalleon'],
    wonderName: '哈拉和林',
  },
  ethiopians: {
    id: 'ethiopians', name: '埃塞俄比亚', en: 'Ethiopians', shield: '犹大狮', color: '#56a94f', arch: 'africa', music: 'africa',
    uu: ['shotelWarrior'], uniqueTechs: ['ethiopians_u', 'ethiopiansG_u'], teamBonus: '长枪兵免费晋升长戟兵',
    bonuses: ['弓手攻击速度 +18%', '升代赠 120F 120G', '免费长戟兵晋升'],
    disabled: ['paladinUp', 'championUp', 'husbandry'], disabledUnits: ['paladin', 'champion'],
    wonderName: '拉利贝拉岩石教堂',
  },
  mapuche: {
    id: 'mapuche', name: '马普切', en: 'Mapuche', shield: '秃鹰', color: '#d6a23c', arch: 'southAmerica', music: 'andes',
    uu: ['kona', 'slingerRider'], uniqueTechs: ['mapuche_u', 'mapucheG_u'], teamBonus: '特色兵造价 -10%',
    bonuses: ['浆果采集 +25%', '骑兵击杀敌人 +3 金', '敌方新建城堡立即在小地图与迷雾中显位'],
    disabled: ['heavyCamelUp', 'championUp', 'lightCavUp'], disabledUnits: ['knight', 'paladin', 'heavyCamel', 'champion', 'handCannoneer', 'cannonGalleon', 'militia'],
    wonderName: '圣女山神庙',
  },
};
export const CIV_IDS = Object.keys(CIVS);
export const CIV_LIST = CIV_IDS.map((id) => CIVS[id]);

/* ------------------------------ 20 种建筑 ------------------------------ */
export const BUILDINGS: Record<string, BuildingDef> = {};
const B = (b: BuildingDef) => { BUILDINGS[b.id] = b; };
B({ id: 'tc', name: '城镇中心', icon: '🏛', age: 1, cost: { W: 275, S: 100 }, size: [4, 4], hp: [2400], armor: [3, 5], buildTime: 120, los: 8, attack: 5, attackClass: 'archer', reload: 2, range: 6, arrows: 0, garrison: 15, pop: 5, drop: ['W', 'F', 'G', 'S'], dropFood: true, trains: ['villager'], tc: true, desc: '+5 人口，训练村民、升级时代、存放全部资源；可驻 15 人，敲钟加箭并复工。' });
B({ id: 'house', name: '房屋', icon: '🏠', age: 1, cost: { W: 25 }, size: [2, 2], hp: [600, 800, 950], armor: [0, 7], buildTime: 20, los: 2, pop: 5, house: true, desc: '+5 人口（受 125 上限限制）。' });
B({ id: 'mill', name: '磨坊 / 福尔瓦克', icon: '🌾', age: 1, cost: { W: 100 }, size: [2, 2], hp: [700, 900, 1050], armor: [0, 7], buildTime: 30, los: 6, drop: ['F'], dropFood: true, techs: ['heavyPlow'], eco: true, desc: '存放食物，研究重犁；波兰可建福尔瓦克（+5 人口）。' });
B({ id: 'farm', name: '农田', icon: '🌱', age: 1, cost: { W: 60 }, size: [3, 3], hp: [480], armor: [0, 0], fixedArmor: true, buildTime: 12, los: 1, farm: true, desc: '提供 200 食物，耗尽后 60 木复耕（条顿 36 木）。' });
B({ id: 'lumberCamp', name: '伐木场', icon: '🪓', age: 1, cost: { W: 100 }, size: [2, 2], hp: [700, 900, 1050], armor: [0, 7], buildTime: 30, los: 6, drop: ['W'], techs: ['doubleAxe'], eco: true, desc: '存放木材，研究伐木强化。' });
B({ id: 'miningCamp', name: '采矿营地', icon: '⛏', age: 1, cost: { W: 100 }, size: [2, 2], hp: [700, 900, 1050], armor: [0, 7], buildTime: 30, los: 6, drop: ['G', 'S'], techs: ['goldMining'], eco: true, desc: '存放黄金与石料，研究采矿强化。' });
B({ id: 'dock', name: '码头', icon: '⚓', age: 1, cost: { W: 150 }, size: [3, 3], hp: [1800], armor: [0, 7], buildTime: 30, los: 6, dropFood: true, techs: ['warGalleyUp', 'fastFireUp', 'heavyDemoUp', 'dryDock'], dock: true, eco: true, desc: '沿岸建造，生产全部 7 种船只，存放渔船渔获。' });
B({ id: 'barracks', name: '兵营', icon: '⚔', age: 1, cost: { W: 175 }, size: [3, 3], hp: [1400, 1800, 2100], armor: [0, 7], buildTime: 40, los: 6, techs: ['championUp', 'halberdierUp'], military: true, desc: '训练步兵与长枪兵，研究晋升。' });
B({ id: 'archeryRange', name: '靶场', icon: '🏹', age: 1, cost: { W: 175 }, size: [3, 3], hp: [1500, 1800, 2100], armor: [1, 8], buildTime: 40, los: 6, techs: ['eliteSkirmUp', 'arbalestUp', 'cavArcherUp'], military: true, desc: '训练步弓、掷矛、骑射、火枪与投索骑手。' });
B({ id: 'stable', name: '马厩', icon: '🐎', age: 1, cost: { W: 175 }, size: [3, 3], hp: [1500, 1800, 2100], armor: [1, 8], buildTime: 40, los: 6, techs: ['husbandry', 'lightCavUp', 'paladinUp', 'heavyCamelUp', 'eliteElephantUp'], military: true, desc: '训练斥候、骑士、骆驼与象兵。' });
B({ id: 'blacksmith', name: '铁匠铺', icon: '🔨', age: 1, cost: { W: 150 }, size: [3, 3], hp: [1600, 1800, 2100], armor: [1, 8], buildTime: 35, los: 6, techs: ['forging1', 'forging2', 'archery1', 'archery2', 'armor1', 'armor2'], eco: true, desc: '研究 6 项攻防与射程科技。' });
B({ id: 'market', name: '市场', icon: '⚖', age: 1, cost: { W: 175 }, size: [4, 4], hp: [1600, 1800, 2100], armor: [1, 8], buildTime: 45, los: 6, eco: true, desc: '浮动买卖资源与贸易车；基准 100G / 100 资源，买 +3 卖 -3（20–500）。' });
B({ id: 'palisadeWall', name: '木栅', icon: '🪵', age: 1, cost: { W: 3 }, size: [1, 1], hp: [300], armor: [2, 5], fixedArmor: true, buildTime: 7, los: 2, wall: true, desc: '快速封口的木墙，可拖拽连建。' });
B({ id: 'palisadeGate', name: '木门', icon: '🚪', age: 1, cost: { W: 30 }, size: [4, 1], hp: [500], armor: [2, 5], fixedArmor: true, buildTime: 25, los: 6, gate: true, desc: '4×1 木门，按 R 旋转，可开锁 / 锁定。' });
B({ id: 'stoneWall', name: '石墙', icon: '🧱', age: 2, cost: { S: 5 }, size: [1, 1], hp: [1800], armor: [8, 10], fixedArmor: true, buildTime: 10, los: 2, wall: true, desc: '高防石墙，研石工与垛墙后直升 3000 血。' });
B({ id: 'stoneGate', name: '石门', icon: '🚧', age: 2, cost: { S: 30 }, size: [4, 1], hp: [3200], armor: [8, 10], fixedArmor: true, buildTime: 50, los: 6, gate: true, desc: '4×1 石门，按 R 旋转，可开锁 / 锁定。' });
B({ id: 'watchTower', name: '箭塔', icon: '🗼', age: 1, cost: { W: 25, S: 125 }, size: [1, 1], hp: [1050, 1500, 2250], armor: [1, 7], buildTime: 60, los: 10, attack: 5, attackClass: 'archer', reload: 2, range: 8, minRange: 1, arrows: 1, garrison: 5, military: true, desc: '守点箭塔，随时代升级（瞭望→警→大）；驻 5 人，研近射孔后消除盲区。' });
B({ id: 'monastery', name: '修道院', icon: '⛪', age: 2, cost: { W: 175 }, size: [3, 3], hp: [2100], armor: [2, 9], buildTime: 35, los: 6, techs: ['sanctity'], trains: ['monk'], castle: false, eco: true, desc: '训练僧侣，存放 5 件圣物（每件 +30 金/分）。' });
B({ id: 'university', name: '大学', icon: '🎓', age: 2, cost: { W: 200 }, size: [4, 4], hp: [2100], armor: [2, 9], buildTime: 50, los: 6, techs: ['ballistics', 'murderHoles', 'masonry', 'chemistry', 'siegeEngineers'], eco: true, desc: '研究弹道学、近射孔、石工垛墙、化学与攻城技师。' });
B({ id: 'siegeWorkshop', name: '攻城武器厂', icon: '🛞', age: 2, cost: { W: 200 }, size: [4, 4], hp: [1800, 2100], armor: [2, 9], buildTime: 35, los: 6, techs: ['heavyRamUp', 'onagerUp', 'heavyScorpUp'], military: true, desc: '制造冲车、投石车、弩炮与晋升。' });
B({ id: 'castle', name: '城堡', icon: '🏰', age: 2, cost: { S: 650 }, size: [4, 4], hp: [4800], armor: [8, 11], fixedArmor: true, buildTime: 160, los: 11, attack: 11, attackClass: 'archer', reload: 2, range: 8, minRange: 1, arrows: 4, garrison: 20, pop: 20, castle: true, military: true, desc: '+20 人口，发射 4 箭，训练特色兵与巨型投石机，研究独特科技与征兵。' });
B({ id: 'wonder', name: '世界奇观', icon: '🕌', age: 3, cost: { W: 1000, G: 1000, S: 1000 }, size: [5, 5], hp: [4800], armor: [3, 10], fixedArmor: true, buildTime: 250, los: 8, wonder: true, desc: '建成后公告并触发 200 年（300 秒）倒计时，守到归零即胜。' });

// 由数据生成训练列表（只保留每文明可用的单位）
const BASE_TRAINS: Record<string, string[]> = {
  tc: ['villager'],
  barracks: ['militia', 'spearman'],
  archeryRange: ['archer', 'skirmisher', 'cavArcher', 'handCannoneer'],
  stable: ['scout', 'knight', 'camel', 'warElephant'],
  siegeWorkshop: ['batteringRam', 'mangonel', 'scorpion'],
  monastery: ['monk'],
  castle: [],
  dock: ['fishingShip', 'tradeCog', 'transportShip', 'galley', 'fireShip', 'demolitionShip', 'cannonGalleon'],
};
export function getCivTrains(civId: string, buildingId: string): string[] {
  const civ = CIVS[civId];
  const dis = new Set(civ.disabledUnits || []);
  if (buildingId === 'castle') {
    const arr = [...civ.uu, 'trebuchet'];
    return arr.filter((u) => !dis.has(u));
  }
  if (buildingId === 'barracks' && civId === 'chinese') return ['militia', 'spearman', 'zhentianlei'];
  return (BASE_TRAINS[buildingId] || []).filter((u) => !dis.has(u));
}

/* ------------------------------ 兵种数据 ------------------------------ */
export const UNITS: Record<string, UnitDef> = {};
const AU = (u: UnitDef) => { UNITS[u.id] = u; };
const RADIUS: Record<string, number> = { inf: 0.22, arch: 0.22, cav: 0.30, camel: 0.30, elephant: 0.45, siege: 0.45, ship: 0.55, monk: 0.22 };
// 村民 / 经济
AU({ id: 'villager', name: '村民', en: 'Villager', icon: '👷', building: 'tc', age: 1, cost: { F: 50 }, hp: 25, attack: 3, attackType: 'melee', cls: 'infantry', armor: [0, 0], range: 0, reload: 2.0, speed: 0.80, los: 4, trainTime: 22, radius: RADIUS.inf, desc: '采集、建造、修理、驻扎射箭；织布机后 40 血 / 1,2 甲 / 速度 +10% / 负重 13。' });
AU({ id: 'tradeCart', name: '贸易车', en: 'Trade Cart', icon: '🛒', building: 'market', age: 1, cost: { W: 100, G: 50 }, hp: 70, attack: 0, attackType: 'none', cls: 'cavalry', armor: [0, 0], range: 0, reload: 0, speed: 1.15, los: 7, trainTime: 40, radius: RADIUS.cav, trade: true, desc: '往返两座市场产金：单程 round(0.35×d^1.15)，8–120 金。' });
AU({ id: 'king', name: '国王', en: 'King', icon: '👑', building: '', age: 1, cost: {}, hp: 75, attack: 0, attackType: 'none', cls: 'unique', armor: [0, 0], range: 0, reload: 0, speed: 1.32, los: 6, trainTime: 0, radius: RADIUS.inf, hero: true, desc: '弑君死斗核心：可驻扎、可登船；国王阵亡即淘汰。' });
// 步兵线
AU({ id: 'militia', name: '剑士', en: 'Militia', icon: '🗡', building: 'barracks', age: 1, cost: { F: 60, G: 20 }, hp: 48, attack: 7, attackType: 'melee', cls: 'infantry', armor: [0, 1], range: 0, reload: 2.0, speed: 0.92, los: 5, trainTime: 20, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 2 }], line: 'infantry', tier: 1, upgradeTo: 'champion', desc: '近战主力，对建筑 +2。' });
AU({ id: 'champion', name: '冠军剑士', en: 'Champion', icon: '🗡', building: 'barracks', age: 3, cost: { F: 60, G: 20 }, hp: 70, attack: 13, attackType: 'melee', cls: 'infantry', armor: [1, 1], range: 0, reload: 2.0, speed: 0.92, los: 5, trainTime: 20, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 4 }], line: 'infantry', tier: 2, upgradeFrom: 'militia', desc: '剑士晋升：13 近攻、70 血，对建筑 +4。' });
AU({ id: 'spearman', name: '长枪兵', en: 'Spearman', icon: '🔱', building: 'barracks', age: 1, cost: { F: 35, W: 25 }, hp: 45, attack: 4, attackType: 'melee', cls: 'infantry', extraClasses: ['spear'], armor: [0, 0], range: 0, reload: 3.0, speed: 1.0, los: 4, trainTime: 20, radius: RADIUS.inf, bonus: [{ cls: 'cavalry', amount: 16 }, { cls: 'camel', amount: 12 }, { cls: 'elephant', amount: 16 }], line: 'spear', tier: 1, upgradeTo: 'halberdier', desc: '克制骑兵（骑 +16 / 骆 +12 / 象 +16），对建筑无效。' });
AU({ id: 'halberdier', name: '长戟兵', en: 'Halberdier', icon: '🔱', building: 'barracks', age: 3, cost: { F: 35, W: 25 }, hp: 60, attack: 6, attackType: 'melee', cls: 'infantry', extraClasses: ['spear'], armor: [0, 0], range: 0, reload: 3.0, speed: 1.0, los: 4, trainTime: 20, radius: RADIUS.inf, bonus: [{ cls: 'cavalry', amount: 32 }, { cls: 'camel', amount: 24 }, { cls: 'elephant', amount: 28 }], line: 'spear', tier: 2, upgradeFrom: 'spearman', desc: '长枪兵晋升：骑 +32 / 骆 +24 / 象 +28。' });
// 射手
AU({ id: 'archer', name: '步弓兵', en: 'Archer', icon: '🏹', building: 'archeryRange', age: 1, cost: { W: 25, G: 45 }, hp: 32, attack: 5, attackType: 'ranged', cls: 'archer', armor: [0, 0], range: 4, reload: 2.0, speed: 0.96, los: 7, trainTime: 28, radius: RADIUS.arch, bonus: [{ cls: 'spear', amount: 3 }], line: 'archer', tier: 1, upgradeTo: 'arbalest', desc: '远程主力，对长枪系 +3。' });
AU({ id: 'arbalest', name: '劲弩手', en: 'Arbalest', icon: '🏹', building: 'archeryRange', age: 3, cost: { W: 25, G: 45 }, hp: 40, attack: 6, attackType: 'ranged', cls: 'archer', armor: [0, 0], range: 5, reload: 2.0, speed: 0.96, los: 7, trainTime: 28, radius: RADIUS.arch, bonus: [{ cls: 'spear', amount: 3 }], line: 'archer', tier: 2, upgradeFrom: 'archer', desc: '步弓兵晋升：射程 5、6 远攻。' });
AU({ id: 'skirmisher', name: '掷矛手', en: 'Skirmisher', icon: '🪃', building: 'archeryRange', age: 1, cost: { F: 25, W: 35 }, hp: 30, attack: 2, attackType: 'ranged', cls: 'archer', armor: [0, 3], range: 4, minRange: 1, reload: 3.0, speed: 0.96, los: 7, trainTime: 20, radius: RADIUS.arch, hitChance: 0.80, bonus: [{ cls: 'archer', amount: 3 }, { cls: 'spear', amount: 3 }], line: 'skirmisher', tier: 1, upgradeTo: 'eliteSkirmisher', desc: '反弓手（射 +3、长枪 +3），命中 80%，最小射程 1。' });
AU({ id: 'eliteSkirmisher', name: '精锐掷矛手', en: 'Elite Skirmisher', icon: '🪃', building: 'archeryRange', age: 2, cost: { F: 25, W: 35 }, hp: 35, attack: 3, attackType: 'ranged', cls: 'archer', armor: [0, 4], range: 5, minRange: 1, reload: 3.0, speed: 0.96, los: 7, trainTime: 20, radius: RADIUS.arch, hitChance: 0.80, bonus: [{ cls: 'archer', amount: 4 }, { cls: 'spear', amount: 3 }], line: 'skirmisher', tier: 2, upgradeFrom: 'skirmisher', desc: '掷矛手晋升：射 +4、射程 5。' });
AU({ id: 'cavArcher', name: '骑射手', en: 'Cavalry Archer', icon: '🐴', building: 'archeryRange', age: 2, cost: { W: 40, G: 60 }, hp: 50, attack: 6, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [0, 0], range: 4, reload: 2.0, speed: 1.40, los: 6, trainTime: 28, radius: RADIUS.cav, hitChance: 0.80, bonus: [{ cls: 'spear', amount: 2 }], line: 'cavArcher', tier: 1, upgradeTo: 'heavyCavArcher', desc: '高机动骑射，命中 80%，对长枪 +2。' });
AU({ id: 'heavyCavArcher', name: '重装骑射手', en: 'Heavy Cav Archer', icon: '🐴', building: 'archeryRange', age: 3, cost: { W: 40, G: 60 }, hp: 60, attack: 7, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [1, 0], range: 4, reload: 2.0, speed: 1.40, los: 6, trainTime: 28, radius: RADIUS.cav, hitChance: 0.80, bonus: [{ cls: 'spear', amount: 2 }], line: 'cavArcher', tier: 2, upgradeFrom: 'cavArcher', desc: '骑射手晋升：60 血、1 近甲、7 远攻。' });
AU({ id: 'handCannoneer', name: '火枪手', en: 'Hand Cannoneer', icon: '🔫', building: 'archeryRange', age: 3, cost: { F: 45, G: 50 }, hp: 35, attack: 17, attackType: 'ranged', cls: 'archer', armor: [1, 0], range: 7, reload: 3.45, speed: 0.96, los: 9, trainTime: 30, radius: RADIUS.arch, hitChance: 0.65, bonus: [{ cls: 'infantry', amount: 10 }], reqTech: 'chemistry', desc: '需化学；17 远攻对步兵 +10，命中 65%，不吃箭术射程。' });
// 骑兵
AU({ id: 'scout', name: '斥候', en: 'Scout', icon: '🐎', building: 'stable', age: 1, cost: { F: 80 }, hp: 50, attack: 5, attackType: 'melee', cls: 'cavalry', armor: [0, 2], range: 0, reload: 1.9, speed: 1.50, los: 8, trainTime: 26, radius: RADIUS.cav, bonus: [{ cls: 'monk', amount: 8 }], line: 'scout', tier: 1, upgradeTo: 'lightCavalry', desc: '快速侦查与骚扰，对僧侣 +8。' });
AU({ id: 'lightCavalry', name: '翼骑兵', en: 'Light Cavalry', icon: '🐎', building: 'stable', age: 3, cost: { F: 80 }, hp: 75, attack: 7, attackType: 'melee', cls: 'cavalry', armor: [0, 2], range: 0, reload: 1.9, speed: 1.50, los: 10, trainTime: 26, radius: RADIUS.cav, bonus: [{ cls: 'monk', amount: 12 }], line: 'scout', tier: 2, upgradeFrom: 'scout', desc: '斥候晋升：75 血、视野 10、对僧侣 +12。' });
AU({ id: 'knight', name: '骑士', en: 'Knight', icon: '🛡', building: 'stable', age: 2, cost: { F: 60, G: 75 }, hp: 100, attack: 10, attackType: 'melee', cls: 'cavalry', armor: [2, 2], range: 0, reload: 1.8, speed: 1.35, los: 5, trainTime: 28, radius: RADIUS.cav, line: 'knight', tier: 1, upgradeTo: 'paladin', desc: '重装骑兵主力，100 血、2/2 甲。' });
AU({ id: 'paladin', name: '游侠', en: 'Paladin', icon: '🛡', building: 'stable', age: 3, cost: { F: 60, G: 75 }, hp: 160, attack: 14, attackType: 'melee', cls: 'cavalry', armor: [2, 3], range: 0, reload: 1.8, speed: 1.35, los: 5, trainTime: 28, radius: RADIUS.cav, line: 'knight', tier: 2, upgradeFrom: 'knight', desc: '骑士晋升：160 血、14 攻。' });
AU({ id: 'camel', name: '骆驼', en: 'Camel', icon: '🐫', building: 'stable', age: 2, cost: { F: 55, G: 60 }, hp: 100, attack: 6, attackType: 'melee', cls: 'camel', armor: [0, 0], range: 0, reload: 2.0, speed: 1.45, los: 5, trainTime: 22, radius: RADIUS.camel, bonus: [{ cls: 'cavalry', amount: 9 }], line: 'camel', tier: 1, upgradeTo: 'heavyCamel', desc: '骑兵克星：对骑兵 +9。' });
AU({ id: 'heavyCamel', name: '重装骆驼', en: 'Heavy Camel', icon: '🐫', building: 'stable', age: 3, cost: { F: 55, G: 60 }, hp: 120, attack: 7, attackType: 'melee', cls: 'camel', armor: [0, 0], range: 0, reload: 2.0, speed: 1.45, los: 5, trainTime: 22, radius: RADIUS.camel, bonus: [{ cls: 'cavalry', amount: 18 }], line: 'camel', tier: 2, upgradeFrom: 'camel', desc: '骆驼晋升：对骑兵 +18。' });
AU({ id: 'warElephant', name: '象兵', en: 'War Elephant', icon: '🐘', building: 'stable', age: 2, cost: { F: 120, G: 70 }, hp: 250, attack: 12, attackType: 'melee', cls: 'elephant', extraClasses: ['cavalry'], armor: [1, 2], range: 0, reload: 2.0, speed: 0.85, los: 5, trainTime: 24, radius: RADIUS.elephant, trample: 0.5, bonus: [{ cls: 'building', amount: 7 }], line: 'elephant', tier: 1, upgradeTo: 'eliteElephant', desc: '250 血巨兽，0.5 格践踏 50%，对建筑 +7。' });
AU({ id: 'eliteElephant', name: '精锐象兵', en: 'Elite War Elephant', icon: '🐘', building: 'stable', age: 3, cost: { F: 120, G: 70 }, hp: 300, attack: 16, attackType: 'melee', cls: 'elephant', extraClasses: ['cavalry'], armor: [1, 3], range: 0, reload: 2.0, speed: 0.85, los: 5, trainTime: 24, radius: RADIUS.elephant, trample: 0.5, bonus: [{ cls: 'building', amount: 10 }], line: 'elephant', tier: 2, upgradeFrom: 'warElephant', desc: '象兵晋升：300 血、16 攻、对建筑 +10。' });
// 攻城器
AU({ id: 'batteringRam', name: '冲车', en: 'Battering Ram', icon: '🪵', building: 'siegeWorkshop', age: 2, cost: { W: 160, G: 75 }, hp: 175, attack: 2, attackType: 'melee', cls: 'siege', armor: [-3, 180], range: 0, reload: 5.0, speed: 0.50, los: 3, trainTime: 32, radius: RADIUS.siege, bonus: [{ cls: 'building', amount: 125 }], garrisonCap: 4, line: 'ram', tier: 1, upgradeTo: 'heavyRam', desc: '拆建筑 +125；驻 4 步兵每名 +0.05 速与 +10 拆建。' });
AU({ id: 'heavyRam', name: '重型冲车', en: 'Heavy Ram', icon: '🪵', building: 'siegeWorkshop', age: 3, cost: { W: 160, G: 75 }, hp: 270, attack: 4, attackType: 'melee', cls: 'siege', armor: [-3, 195], range: 0, reload: 5.0, speed: 0.50, los: 3, trainTime: 32, radius: RADIUS.siege, bonus: [{ cls: 'building', amount: 200 }], garrisonCap: 6, line: 'ram', tier: 2, upgradeFrom: 'batteringRam', desc: '冲车晋升：拆建 +200，驻 6 步兵。' });
AU({ id: 'mangonel', name: '投石车', en: 'Mangonel', icon: '🪨', building: 'siegeWorkshop', age: 2, cost: { W: 160, G: 135 }, hp: 50, attack: 40, attackType: 'melee', cls: 'siege', armor: [0, 6], range: 7, minRange: 3, reload: 6.0, speed: 0.60, los: 10, trainTime: 40, radius: RADIUS.siege, bonus: [{ cls: 'building', amount: 35 }], splash: 1.0, line: 'mangonel', tier: 1, upgradeTo: 'onager', desc: '范围 1.0 格溅射，误伤友军，对建筑 +35；可砸树开路。' });
AU({ id: 'onager', name: '中型投石车', en: 'Onager', icon: '🪨', building: 'siegeWorkshop', age: 3, cost: { W: 160, G: 135 }, hp: 60, attack: 50, attackType: 'melee', cls: 'siege', armor: [0, 7], range: 8, minRange: 3, reload: 6.0, speed: 0.60, los: 10, trainTime: 40, radius: RADIUS.siege, bonus: [{ cls: 'building', amount: 45 }], splash: 1.25, line: 'mangonel', tier: 2, upgradeFrom: 'mangonel', desc: '投石车晋升：溅射 1.25 格，可砸开密林。' });
AU({ id: 'scorpion', name: '弩炮', en: 'Scorpion', icon: '🎯', building: 'siegeWorkshop', age: 2, cost: { W: 75, G: 75 }, hp: 40, attack: 12, attackType: 'ranged', cls: 'siege', armor: [0, 7], range: 7, minRange: 2, reload: 3.6, speed: 0.65, los: 9, trainTime: 28, radius: RADIUS.siege, bonus: [{ cls: 'elephant', amount: 6 }], pierceCount: 2, pierceRange: 2.5, line: 'scorpion', tier: 1, upgradeTo: 'heavyScorpion', desc: '穿透身后 2.5 格（后排 50% 伤害），对象兵 +6。' });
AU({ id: 'heavyScorpion', name: '重型弩炮', en: 'Heavy Scorpion', icon: '🎯', building: 'siegeWorkshop', age: 3, cost: { W: 75, G: 75 }, hp: 50, attack: 16, attackType: 'ranged', cls: 'siege', armor: [0, 8], range: 7, minRange: 2, reload: 3.6, speed: 0.65, los: 9, trainTime: 28, radius: RADIUS.siege, bonus: [{ cls: 'elephant', amount: 8 }], pierceCount: 2, pierceRange: 3.0, line: 'scorpion', tier: 2, upgradeFrom: 'scorpion', desc: '弩炮晋升：穿透 3.0 格，对象 +8。' });
AU({ id: 'trebuchet', name: '巨型投石机', en: 'Trebuchet', icon: '🏗', building: 'castle', age: 3, cost: { W: 200, G: 200 }, hp: 150, attack: 200, attackType: 'melee', cls: 'siege', armor: [1, 150], range: 16, minRange: 4, reload: 10.0, speed: 0.80, los: 18, trainTime: 45, radius: RADIUS.siege, bonus: [{ cls: 'building', amount: 250 }], hitChance: 0.85, trebuchet: true, packSpeed: 0, desc: '打包移动 / 展开射击（5 秒），对建筑 85% 命中 / 对单位 15%；对建筑 +250。' });
// 僧侣
AU({ id: 'monk', name: '僧侣', en: 'Monk', icon: '✝', building: 'monastery', age: 2, cost: { G: 100 }, hp: 30, attack: 0, attackType: 'none', cls: 'monk', armor: [0, 0], range: 9, reload: 1.0, speed: 0.70, los: 11, trainTime: 45, radius: RADIUS.monk, heal: 2.5, convert: 9, desc: '治疗 2.5 血/秒；招降 4 秒禁转、4–10 秒每秒 25%、10 秒必成；可搬圣物。' });
// 特色 / 英雄 / 专属
AU({ id: 'longbowman', name: '长弓手', en: 'Longbowman', icon: '🏹', building: 'castle', age: 2, cost: { W: 35, G: 40 }, hp: 35, attack: 6, attackType: 'ranged', cls: 'archer', armor: [0, 0], range: 5, reload: 2.0, speed: 0.96, los: 8, trainTime: 18, radius: RADIUS.arch, bonus: [{ cls: 'spear', amount: 2 }], line: 'longbowman', tier: 1, upgradeTo: 'eliteLongbowman', civ: 'britons', unique: true, desc: '不列颠特色兵：基础射程 5（满科技 11），对长枪 +2。精锐 800F500G。' });
AU({ id: 'eliteLongbowman', name: '精锐长弓手', en: 'Elite Longbowman', icon: '🏹', building: 'castle', age: 3, cost: { W: 35, G: 40 }, hp: 40, attack: 7, attackType: 'ranged', cls: 'archer', armor: [0, 1], range: 6, reload: 2.0, speed: 0.96, los: 8, trainTime: 18, radius: RADIUS.arch, bonus: [{ cls: 'spear', amount: 2 }], line: 'longbowman', tier: 2, upgradeFrom: 'longbowman', civ: 'britons', unique: true, desc: '精锐长弓手：40 血、7 攻、射程 6。' });
AU({ id: 'throwingAxeman', name: '掷斧手', en: 'Throwing Axeman', icon: '🪓', building: 'castle', age: 2, cost: { F: 55, G: 25 }, hp: 60, attack: 7, attackType: 'melee', cls: 'infantry', armor: [0, 0], range: 3, reload: 2.0, speed: 1.0, los: 6, trainTime: 16, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 1 }], line: 'throwingAxeman', tier: 1, upgradeTo: 'eliteThrowingAxeman', civ: 'franks', unique: true, desc: '法兰克特色兵：近战伤害 3 格射程，对建筑 +1。' });
AU({ id: 'eliteThrowingAxeman', name: '精锐掷斧手', en: 'Elite Throwing Axeman', icon: '🪓', building: 'castle', age: 3, cost: { F: 55, G: 25 }, hp: 70, attack: 8, attackType: 'melee', cls: 'infantry', armor: [1, 0], range: 4, reload: 2.0, speed: 1.0, los: 6, trainTime: 16, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 2 }], line: 'throwingAxeman', tier: 2, upgradeFrom: 'throwingAxeman', civ: 'franks', unique: true, desc: '精锐掷斧手：70 血、8 攻、射程 4。' });
AU({ id: 'chuKoNu', name: '诸葛弩', en: 'Chu Ko Nu', icon: '🏹', building: 'castle', age: 2, cost: { W: 40, G: 35 }, hp: 45, attack: 8, attackType: 'ranged', cls: 'archer', armor: [0, 0], range: 4, reload: 3.0, speed: 0.96, los: 6, trainTime: 16, radius: RADIUS.arch, bonus: [{ cls: 'spear', amount: 2 }], line: 'chuKoNu', tier: 1, upgradeTo: 'eliteChuKoNu', civ: 'chinese', unique: true, desc: '中国特色兵：每次连发 3 箭，副箭固定 3 远伤。' });
AU({ id: 'eliteChuKoNu', name: '精锐诸葛弩', en: 'Elite Chu Ko Nu', icon: '🏹', building: 'castle', age: 3, cost: { W: 40, G: 35 }, hp: 50, attack: 8, attackType: 'ranged', cls: 'archer', armor: [0, 0], range: 4, reload: 3.0, speed: 0.96, los: 6, trainTime: 16, radius: RADIUS.arch, bonus: [{ cls: 'spear', amount: 2 }], line: 'chuKoNu', tier: 2, upgradeFrom: 'chuKoNu', civ: 'chinese', unique: true, desc: '精锐诸葛弩：每次 5 箭，副箭固定 3 远伤。' });
AU({ id: 'samurai', name: '武士', en: 'Samurai', icon: '🗾', building: 'castle', age: 2, cost: { F: 60, G: 30 }, hp: 60, attack: 8, attackType: 'melee', cls: 'infantry', armor: [1, 0], range: 0, reload: 1.45, speed: 1.0, los: 5, trainTime: 12, radius: RADIUS.inf, bonus: [{ cls: 'unique', amount: 10 }], line: 'samurai', tier: 1, upgradeTo: 'eliteSamurai', civ: 'japanese', unique: true, desc: '日本特色兵：对特色兵 +10，攻速 1.45 秒。' });
AU({ id: 'eliteSamurai', name: '精锐武士', en: 'Elite Samurai', icon: '🗾', building: 'castle', age: 3, cost: { F: 60, G: 30 }, hp: 80, attack: 12, attackType: 'melee', cls: 'infantry', armor: [1, 0], range: 0, reload: 1.45, speed: 1.0, los: 5, trainTime: 12, radius: RADIUS.inf, bonus: [{ cls: 'unique', amount: 12 }], line: 'samurai', tier: 2, upgradeFrom: 'samurai', civ: 'japanese', unique: true, desc: '精锐武士：80 血、12 攻，对特色兵 +12。' });
AU({ id: 'warElephantP', name: '波斯战象', en: 'War Elephant', icon: '🐘', building: 'castle', age: 2, cost: { F: 200, G: 75 }, hp: 450, attack: 15, attackType: 'melee', cls: 'elephant', extraClasses: ['cavalry', 'unique'], armor: [1, 2], range: 0, reload: 2.0, speed: 0.60, los: 5, trainTime: 28, radius: RADIUS.elephant, trample: 0.5, bonus: [{ cls: 'building', amount: 7 }], line: 'warElephantP', tier: 1, upgradeTo: 'eliteWarElephantP', civ: 'persians', unique: true, desc: '波斯特色兵：450 血，0.5 格践踏，对建筑 +7。精锐 800F500G。' });
AU({ id: 'eliteWarElephantP', name: '精锐波斯战象', en: 'Elite War Elephant', icon: '🐘', building: 'castle', age: 3, cost: { F: 200, G: 75 }, hp: 600, attack: 20, attackType: 'melee', cls: 'elephant', extraClasses: ['cavalry', 'unique'], armor: [1, 3], range: 0, reload: 2.0, speed: 0.60, los: 5, trainTime: 28, radius: RADIUS.elephant, trample: 0.5, bonus: [{ cls: 'building', amount: 10 }], line: 'warElephantP', tier: 2, upgradeFrom: 'warElephantP', civ: 'persians', unique: true, desc: '精锐波斯战象：600 血、20 攻、对建筑 +10。' });
AU({ id: 'obuch', name: '奥布奇', en: 'Obuch', icon: '🔨', building: 'castle', age: 2, cost: { F: 55, G: 20 }, hp: 80, attack: 11, attackType: 'melee', cls: 'infantry', armor: [4, 0], range: 0, reload: 2.0, speed: 0.99, los: 5, trainTime: 14, radius: RADIUS.inf, bonus: [{ cls: 'unique', amount: 2 }], line: 'obuch', tier: 1, upgradeTo: 'eliteObuch', civ: 'poles', unique: true, desc: '波兰特色兵：每次命中永久削 1 点近防与远防（下限 0）。' });
AU({ id: 'eliteObuch', name: '精锐奥布奇', en: 'Elite Obuch', icon: '🔨', building: 'castle', age: 3, cost: { F: 55, G: 20 }, hp: 95, attack: 14, attackType: 'melee', cls: 'infantry', armor: [5, 0], range: 0, reload: 2.0, speed: 0.99, los: 5, trainTime: 14, radius: RADIUS.inf, bonus: [{ cls: 'unique', amount: 2 }], line: 'obuch', tier: 2, upgradeFrom: 'obuch', civ: 'poles', unique: true, desc: '精锐奥布奇：95 血、14 攻、5/0 甲。' });
AU({ id: 'teutonicKnight', name: '条顿武士', en: 'Teutonic Knight', icon: '✠', building: 'castle', age: 2, cost: { F: 85, G: 30 }, hp: 80, attack: 12, attackType: 'melee', cls: 'infantry', armor: [5, 2], range: 0, reload: 2.0, speed: 0.70, los: 5, trainTime: 14, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 4 }], line: 'teutonicKnight', tier: 1, upgradeTo: 'eliteTeutonicKnight', civ: 'teutons', unique: true, desc: '条顿特色兵：5/2 重甲，对建筑 +4，抗招降。' });
AU({ id: 'eliteTeutonicKnight', name: '精锐条顿武士', en: 'Elite Teutonic Knight', icon: '✠', building: 'castle', age: 3, cost: { F: 85, G: 30 }, hp: 100, attack: 17, attackType: 'melee', cls: 'infantry', armor: [10, 2], range: 0, reload: 2.0, speed: 0.70, los: 5, trainTime: 14, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 4 }], line: 'teutonicKnight', tier: 2, upgradeFrom: 'teutonicKnight', civ: 'teutons', unique: true, desc: '精锐条顿武士：100 血、17 攻、10/2 甲。' });
AU({ id: 'jomsviking', name: '约姆斯维京', en: 'Jomsviking', icon: '🪓', building: 'castle', age: 2, cost: { F: 60, G: 25 }, hp: 70, attack: 10, attackType: 'melee', cls: 'infantry', armor: [1, 2], range: 0, reload: 1.9, speed: 1.05, los: 6, trainTime: 14, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 8 }, { cls: 'ship', amount: 8 }], line: 'jomsviking', tier: 1, upgradeTo: 'eliteJomsviking', civ: 'danes', unique: true, desc: '丹麦特色兵：对建筑与船只 +8，掷火把。' });
AU({ id: 'eliteJomsviking', name: '精锐约姆斯维京', en: 'Elite Jomsviking', icon: '🪓', building: 'castle', age: 3, cost: { F: 60, G: 25 }, hp: 85, attack: 13, attackType: 'melee', cls: 'infantry', armor: [2, 2], range: 0, reload: 1.9, speed: 1.05, los: 6, trainTime: 14, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 12 }, { cls: 'ship', amount: 12 }], line: 'jomsviking', tier: 2, upgradeFrom: 'jomsviking', civ: 'danes', unique: true, desc: '精锐约姆斯维京：85 血、13 攻、对建筑 / 船只 +12。' });
AU({ id: 'mamluk', name: '马穆鲁克', en: 'Mamluk', icon: '⚔', building: 'castle', age: 2, cost: { F: 55, G: 85 }, hp: 65, attack: 8, attackType: 'melee', cls: 'unique', extraClasses: ['camel'], armor: [0, 0], range: 3, reload: 2.0, speed: 1.40, los: 5, trainTime: 22, radius: RADIUS.camel, bonus: [{ cls: 'cavalry', amount: 9 }], line: 'mamluk', tier: 1, upgradeTo: 'eliteMamluk', civ: 'saracens', unique: true, desc: '撒拉森特色兵：骆驼 + 特色兵（不算骑兵），3 格近战射程，对骑兵 +9。' });
AU({ id: 'eliteMamluk', name: '精锐马穆鲁克', en: 'Elite Mamluk', icon: '⚔', building: 'castle', age: 3, cost: { F: 55, G: 85 }, hp: 80, attack: 10, attackType: 'melee', cls: 'unique', extraClasses: ['camel'], armor: [1, 0], range: 3, reload: 2.0, speed: 1.40, los: 5, trainTime: 22, radius: RADIUS.camel, bonus: [{ cls: 'cavalry', amount: 12 }], line: 'mamluk', tier: 2, upgradeFrom: 'mamluk', civ: 'saracens', unique: true, desc: '精锐马穆鲁克：80 血、10 攻、对骑兵 +12。' });
AU({ id: 'rattanArcher', name: '藤弓手', en: 'Rattan Archer', icon: '🏹', building: 'castle', age: 2, cost: { W: 50, G: 45 }, hp: 35, attack: 9, attackType: 'ranged', cls: 'archer', armor: [0, 4], range: 4, reload: 2.0, speed: 1.10, los: 6, trainTime: 16, radius: RADIUS.arch, line: 'rattanArcher', tier: 1, upgradeTo: 'eliteRattanArcher', civ: 'vietnamese', unique: true, desc: '越南特色兵：0/4 远防弓手，速度快。' });
AU({ id: 'eliteRattanArcher', name: '精锐藤弓手', en: 'Elite Rattan Archer', icon: '🏹', building: 'castle', age: 3, cost: { W: 50, G: 45 }, hp: 45, attack: 11, attackType: 'ranged', cls: 'archer', armor: [0, 6], range: 5, reload: 2.0, speed: 1.10, los: 6, trainTime: 16, radius: RADIUS.arch, line: 'rattanArcher', tier: 2, upgradeFrom: 'rattanArcher', civ: 'vietnamese', unique: true, desc: '精锐藤弓手：45 血、11 攻、0/6 远防、射程 5。' });
AU({ id: 'mangudai', name: '突骑兵', en: 'Mangudai', icon: '🏹', building: 'castle', age: 2, cost: { W: 55, G: 65 }, hp: 60, attack: 6, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [0, 0], range: 4, reload: 1.35, speed: 1.45, los: 6, trainTime: 24, radius: RADIUS.cav, hitChance: 0.80, bonus: [{ cls: 'siege', amount: 3 }, { cls: 'building', amount: 3 }], line: 'mangudai', tier: 1, upgradeTo: 'eliteMangudai', civ: 'mongols', unique: true, desc: '蒙古特色兵：零延迟骑射，对攻城器与建筑 +3。' });
AU({ id: 'eliteMangudai', name: '精锐突骑兵', en: 'Elite Mangudai', icon: '🏹', building: 'castle', age: 3, cost: { W: 55, G: 65 }, hp: 60, attack: 8, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [1, 0], range: 4, reload: 1.35, speed: 1.45, los: 6, trainTime: 24, radius: RADIUS.cav, hitChance: 0.80, bonus: [{ cls: 'siege', amount: 5 }, { cls: 'building', amount: 5 }], line: 'mangudai', tier: 2, upgradeFrom: 'mangudai', civ: 'mongols', unique: true, desc: '精锐突骑兵：对攻城器与建筑 +5，1 近甲。' });
AU({ id: 'shotelWarrior', name: '弯刀勇士', en: 'Shotel Warrior', icon: '🗡', building: 'castle', age: 2, cost: { F: 50, G: 30 }, hp: 40, attack: 18, attackType: 'melee', cls: 'infantry', armor: [0, 0], range: 0, reload: 2.0, speed: 1.20, los: 4, trainTime: 8, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 2 }], line: 'shotelWarrior', tier: 1, upgradeTo: 'eliteShotelWarrior', civ: 'ethiopians', unique: true, desc: '埃塞俄比亚特色兵：8 秒快出、18 攻、对建筑 +2。' });
AU({ id: 'eliteShotelWarrior', name: '精锐弯刀勇士', en: 'Elite Shotel Warrior', icon: '🗡', building: 'castle', age: 3, cost: { F: 50, G: 30 }, hp: 50, attack: 22, attackType: 'melee', cls: 'infantry', armor: [0, 1], range: 0, reload: 2.0, speed: 1.20, los: 4, trainTime: 8, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 2 }], line: 'shotelWarrior', tier: 2, upgradeFrom: 'shotelWarrior', civ: 'ethiopians', unique: true, desc: '精锐弯刀勇士：50 血、22 攻、0/1 甲。' });
AU({ id: 'kona', name: '科纳', en: 'Kona', icon: '🪓', building: 'castle', age: 2, cost: { F: 65, G: 40 }, hp: 125, attack: 9, attackType: 'melee', cls: 'cavalry', armor: [0, 3], range: 0, reload: 1.9, speed: 1.40, los: 5, trainTime: 20, radius: RADIUS.cav, bonus: [{ cls: 'unique', amount: 2 }], line: 'kona', tier: 1, upgradeTo: 'eliteKona', civ: 'mapuche', unique: true, desc: '马普切特色骑：目标每损 20% 血 +2 攻；精锐 800F500G 45s。' });
AU({ id: 'eliteKona', name: '精锐科纳', en: 'Elite Kona', icon: '🪓', building: 'castle', age: 3, cost: { F: 65, G: 40 }, hp: 150, attack: 12, attackType: 'melee', cls: 'cavalry', armor: [1, 3], range: 0, reload: 1.9, speed: 1.40, los: 5, trainTime: 20, radius: RADIUS.cav, line: 'kona', tier: 2, upgradeFrom: 'kona', civ: 'mapuche', unique: true, desc: '精锐科纳：150 血、12 攻。' });
AU({ id: 'slingerRider', name: '投索骑手', en: 'Slinger Rider', icon: '🪢', building: 'archeryRange', age: 2, cost: { W: 50, G: 55 }, hp: 55, attack: 5, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [0, 1], range: 4, reload: 2.1, speed: 1.35, los: 6, trainTime: 22, radius: RADIUS.cav, hitChance: 0.80, bonus: [{ cls: 'spear', amount: 2 }], line: 'slingerRider', tier: 1, upgradeTo: 'eliteSlingerRider', civ: 'mapuche', unique: true, slows: true, desc: '马普切特色骑射：命中使目标减速 30% 持续 3 秒；精锐 500F350G。' } as any);
AU({ id: 'eliteSlingerRider', name: '精锐投索骑手', en: 'Elite Slinger Rider', icon: '🪢', building: 'archeryRange', age: 3, cost: { W: 50, G: 55 }, hp: 65, attack: 6, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [0, 2], range: 5, reload: 2.1, speed: 1.35, los: 6, trainTime: 22, radius: RADIUS.cav, hitChance: 0.80, bonus: [{ cls: 'spear', amount: 2 }], line: 'slingerRider', tier: 2, upgradeFrom: 'slingerRider', civ: 'mapuche', unique: true, slows: true, desc: '精锐投索骑手：65 血、6 攻、射程 5，减速 30% 3 秒。' } as any);
AU({ id: 'zhentianlei', name: '震天雷投掷手', en: 'Zhentianlei Thrower', icon: '💥', building: ['barracks', 'archeryRange'], age: 2, cost: { F: 45, G: 45 }, hp: 45, attack: 14, attackType: 'ranged', cls: 'archer', armor: [0, 1], range: 4, reload: 2.8, speed: 0.96, los: 6, trainTime: 26, radius: RADIUS.inf, splash: 0.85, splashEnemyOnly: true, bonus: [{ cls: 'building', amount: 12 }, { cls: 'siege', amount: 8 }], civ: 'chinese', unique: true, desc: '钓鱼城专属：14 远攻、0.85 溅射仅伤敌、对建筑 +12、对攻城 +8。' });
// 英雄
AU({ id: 'richard', name: '狮心王理查', en: 'Richard the Lionheart', icon: '🦁', building: '', age: 3, cost: {}, hp: 360, attack: 18, attackType: 'melee', cls: 'cavalry', armor: [4, 4], range: 0, reload: 1.8, speed: 1.4, los: 7, trainTime: 0, radius: RADIUS.cav, hero: true, unique: true, desc: '不列颠英雄：360 血、18 近攻、4/4 甲；脱战回 0.5 血/秒，不可招降。' });
AU({ id: 'jadwiga', name: '雅德维加', en: 'Jadwiga', icon: '👸', building: '', age: 3, cost: {}, hp: 280, attack: 15, attackType: 'melee', cls: 'cavalry', armor: [3, 3], range: 0, reload: 1.8, speed: 1.45, los: 7, trainTime: 0, radius: RADIUS.cav, hero: true, unique: true, desc: '波兰英雄：280 血、15 近攻、3/3 甲，脱战回复，不可招降。' });
AU({ id: 'jogaila', name: '约盖拉', en: 'Jogaila', icon: '🤴', building: '', age: 3, cost: {}, hp: 280, attack: 15, attackType: 'melee', cls: 'cavalry', armor: [3, 3], range: 0, reload: 1.8, speed: 1.45, los: 7, trainTime: 0, radius: RADIUS.cav, hero: true, unique: true, desc: '波兰英雄：280 血、15 近攻、3/3 甲。' });
AU({ id: 'vytautas', name: '维陶塔斯', en: 'Vytautas', icon: '🤴', building: '', age: 3, cost: {}, hp: 280, attack: 15, attackType: 'melee', cls: 'cavalry', armor: [3, 3], range: 0, reload: 1.8, speed: 1.45, los: 7, trainTime: 0, radius: RADIUS.cav, hero: true, unique: true, desc: '波兰英雄：280 血、15 近攻、3/3 甲。' });
AU({ id: 'leloi', name: '黎利', en: 'Le Loi', icon: '🗡', building: '', age: 3, cost: {}, hp: 320, attack: 16, attackType: 'melee', cls: 'infantry', armor: [4, 3], range: 0, reload: 1.7, speed: 1.15, los: 7, trainTime: 0, radius: RADIUS.inf, bonus: [{ cls: 'building', amount: 4 }], hero: true, unique: true, desc: '越南英雄：320 血、16 近攻（对建筑 +4）、4/3 甲。' });
AU({ id: 'wangjian', name: '王坚', en: 'Wang Jian', icon: '🛡', building: '', age: 3, cost: {}, hp: 300, attack: 16, attackType: 'melee', cls: 'cavalry', armor: [4, 3], range: 0, reload: 1.8, speed: 1.40, los: 7, trainTime: 0, radius: RADIUS.cav, hero: true, unique: true, desc: '钓鱼城守将：300 血、16 近攻、4/3 甲。' });
AU({ id: 'mongke', name: '蒙哥', en: 'Mongke Khan', icon: '👑', building: '', age: 3, cost: {}, hp: 420, attack: 16, attackType: 'ranged', cls: 'archer', extraClasses: ['cavalry'], armor: [3, 4], range: 5, reload: 1.5, speed: 1.45, los: 8, trainTime: 0, radius: RADIUS.cav, bonus: [{ cls: 'building', amount: 6 }], hero: true, unique: true, desc: '蒙古大汗：420 血、16 远攻（攻城 +6）、3/4 甲、射程 5。' });
// 7 种海军
AU({ id: 'fishingShip', name: '渔船', en: 'Fishing Ship', icon: '🎣', building: 'dock', age: 1, cost: { W: 75 }, hp: 60, attack: 0, attackType: 'none', cls: 'ship', armor: [0, 4], range: 0, reload: 0, speed: 1.26, los: 6, trainTime: 32, radius: RADIUS.ship, fish: true, desc: '自动捕捞鱼群并送回码头，负重 15。' });
AU({ id: 'tradeCog', name: '贸易商船', en: 'Trade Cog', icon: '⛵', building: 'dock', age: 1, cost: { W: 100, G: 50 }, hp: 80, attack: 0, attackType: 'none', cls: 'ship', armor: [0, 6], range: 0, reload: 0, speed: 1.35, los: 6, trainTime: 32, radius: RADIUS.ship, trade: true, desc: '往返两座码头产金。' });
AU({ id: 'transportShip', name: '运输船', en: 'Transport Ship', icon: '🚢', building: 'dock', age: 1, cost: { W: 125 }, hp: 100, attack: 0, attackType: 'none', cls: 'ship', armor: [4, 8], range: 0, reload: 0, speed: 1.45, los: 6, trainTime: 38, radius: RADIUS.ship, transport: 5, desc: '载 5 名陆军（干船坞 10；撒拉森 10/20），抢滩卸载。' });
AU({ id: 'galley', name: '战船', en: 'Galley', icon: '⛵', building: 'dock', age: 1, cost: { W: 90, G: 30 }, hp: 120, attack: 6, attackType: 'ranged', cls: 'ship', armor: [0, 6], range: 5, reload: 3.0, speed: 1.43, los: 8, trainTime: 36, radius: RADIUS.ship, bonus: [{ cls: 'ship', amount: 6 }], hitChance: 0.85, line: 'galley', tier: 1, upgradeTo: 'warGalley', desc: '基础战舰，对船 +6，箭矢命中 85%。' });
AU({ id: 'warGalley', name: '大战舰', en: 'War Galley', icon: '⛵', building: 'dock', age: 3, cost: { W: 90, G: 30 }, hp: 165, attack: 8, attackType: 'ranged', cls: 'ship', armor: [0, 8], range: 7, reload: 3.0, speed: 1.43, los: 8, trainTime: 36, radius: RADIUS.ship, bonus: [{ cls: 'ship', amount: 8 }], hitChance: 0.85, line: 'galley', tier: 2, upgradeFrom: 'galley', desc: '战船晋升：165 血、射程 7、对船 +8。' });
AU({ id: 'fireShip', name: '喷火船', en: 'Fire Ship', icon: '🔥', building: 'dock', age: 2, cost: { W: 75, G: 45 }, hp: 120, attack: 2, attackType: 'ranged', cls: 'ship', armor: [0, 6], range: 2.5, reload: 0.25, speed: 1.35, los: 6, trainTime: 32, radius: RADIUS.ship, bonus: [{ cls: 'ship', amount: 3 }], arrowShip: true, line: 'fireShip', tier: 1, upgradeTo: 'fastFireShip', desc: '近距持续火焰，对船 +3（每秒 4 跳伤害）。' });
AU({ id: 'fastFireShip', name: '快速喷火船', en: 'Fast Fire Ship', icon: '🔥', building: 'dock', age: 3, cost: { W: 75, G: 45 }, hp: 140, attack: 3, attackType: 'ranged', cls: 'ship', armor: [0, 9], range: 2.5, reload: 0.25, speed: 1.43, los: 6, trainTime: 32, radius: RADIUS.ship, bonus: [{ cls: 'ship', amount: 4 }], arrowShip: true, line: 'fireShip', tier: 2, upgradeFrom: 'fireShip', desc: '喷火船晋升：140 血、对船 +4、速度 1.43。' });
AU({ id: 'demolitionShip', name: '爆破船', en: 'Demolition Ship', icon: '💣', building: 'dock', age: 2, cost: { W: 70, G: 50 }, hp: 60, attack: 110, attackType: 'melee', cls: 'ship', armor: [0, 3], range: 0, reload: 0, speed: 1.60, los: 6, trainTime: 28, radius: RADIUS.ship, splash: 2.5, splashEnemyOnly: true, selfDestruct: true, line: 'demoShip', tier: 1, upgradeTo: 'heavyDemoShip', desc: '自爆溅射 2.5 格（仅伤敌）110 近伤。' });
AU({ id: 'heavyDemoShip', name: '重型爆破船', en: 'Heavy Demolition Ship', icon: '💣', building: 'dock', age: 3, cost: { W: 70, G: 50 }, hp: 70, attack: 140, attackType: 'melee', cls: 'ship', armor: [0, 5], range: 0, reload: 0, speed: 1.60, los: 6, trainTime: 28, radius: RADIUS.ship, splash: 3.0, splashEnemyOnly: true, selfDestruct: true, line: 'demoShip', tier: 2, upgradeFrom: 'demolitionShip', desc: '重型爆破船：3.0 格溅射 140 近伤。' });
AU({ id: 'cannonGalleon', name: '炮舰', en: 'Cannon Galleon', icon: '💥', building: 'dock', age: 3, cost: { W: 200, G: 150 }, hp: 120, attack: 35, attackType: 'melee', cls: 'ship', armor: [0, 6], range: 13, minRange: 3, reload: 10.0, speed: 1.10, los: 15, trainTime: 40, radius: RADIUS.ship, bonus: [{ cls: 'building', amount: 200 }], reqTech: 'chemistry', desc: '超远 3–13 射程拆岸堡塔，对建筑 +200，需化学。' });

/* 特色兵精锐升级价格表（100% 按任务书） */
const ELITE_TECHS: Array<[string, string, string, Cost, number]> = [
  ['longbowman', 'eliteLongbowman', '精锐长弓手', { F: 800, G: 500 }, 45],
  ['throwingAxeman', 'eliteThrowingAxeman', '精锐掷斧手', { F: 800, G: 500 }, 45],
  ['chuKoNu', 'eliteChuKoNu', '精锐诸葛弩', { F: 800, G: 500 }, 45],
  ['samurai', 'eliteSamurai', '精锐武士', { F: 800, G: 500 }, 45],
  ['warElephantP', 'eliteWarElephantP', '精锐波斯战象', { F: 800, G: 500 }, 45],
  ['obuch', 'eliteObuch', '精锐奥布奇', { F: 800, G: 500 }, 45],
  ['teutonicKnight', 'eliteTeutonicKnight', '精锐条顿武士', { F: 800, G: 500 }, 45],
  ['jomsviking', 'eliteJomsviking', '精锐约姆斯维京', { F: 800, G: 500 }, 45],
  ['mamluk', 'eliteMamluk', '精锐马穆鲁克', { F: 800, G: 500 }, 45],
  ['rattanArcher', 'eliteRattanArcher', '精锐藤弓手', { F: 800, G: 500 }, 45],
  ['mangudai', 'eliteMangudai', '精锐突骑兵', { F: 800, G: 500 }, 45],
  ['shotelWarrior', 'eliteShotelWarrior', '精锐弯刀勇士', { F: 800, G: 500 }, 45],
  ['kona', 'eliteKona', '精锐科纳', { F: 800, G: 500 }, 45],
  ['slingerRider', 'eliteSlingerRider', '精锐投索骑手', { F: 500, G: 350 }, 45],
];
for (const [from, to, name, cost, time] of ELITE_TECHS) {
  const u = UNITS[from];
  const building = from === 'slingerRider' ? 'archeryRange' : 'castle';
  addTech(T(`elite_${to}`, name, cost, time, [building], 3, `将 ${u.name} 晋升为 ${UNITS[to].name}`, { upgradeTo: to, reqBuilding: from, civ: u.civ, unique: true }));
}
// 将精锐晋升加入对应文明独特科技列表
for (const [from, to] of ELITE_TECHS) {
  const u = UNITS[from];
  if (u?.civ && CIVS[u.civ]) CIVS[u.civ].uniqueTechs.push(`elite_${to}`);
}

/* ------------------------------ 成就 / 作弊 / 随机地图 ------------------------------ */
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_empire', name: '初建帝国', desc: '首次升级到帝王时代', icon: '👑' },
  { id: 'wonder_win', name: '天降奇观', desc: '以世界奇观倒计时归零获胜', icon: '🕌' },
  { id: 'relic_guardian', name: '圣物守护者', desc: '集齐 5 件圣物并守住倒计时获胜', icon: '🏺' },
  { id: 'high_ground', name: '以高击低', desc: '单局依靠高地增伤击杀 30 名敌人', icon: '⛰' },
  { id: 'wololo', name: 'Wololo!', desc: '招降敌方骑兵 / 游侠 / 象兵并击杀 1 名原阵营敌人', icon: '✨' },
  { id: 'sea_lord', name: '碧海霸主', desc: '运输船跨海登陆并用炮舰摧毁 1 座沿岸城堡', icon: '🚢' },
  { id: 'akra_lion', name: '阿克之狮', desc: '通关《萨拉丁·狮子与恶魔》，隐藏：不建奇观全灭敌军', icon: '🦁', hidden: true },
  { id: 'vilnius_shield', name: '维尔纽斯之盾', desc: '三堡无损通关《雅德维加·围攻维尔纽斯》', icon: '🛡' },
  { id: 'lam_son_breakout', name: '至灵山突围', desc: '困难难度通关《黎利·至灵山魂》', icon: '⛰' },
  { id: 'broken_whip', name: '上帝折鞭', desc: '完成三条支线并通关《钓鱼城·上帝折鞭》', icon: '💥' },
  { id: 'warlords', name: '诸侯逐鹿', desc: '≥4 人 FFA 困难 / 极难难度夺冠', icon: '🏆' },
  { id: 'regicide', name: '弑君者', desc: '≥3 阵营弑君死斗中斩杀 ≥2 名敌王并获胜', icon: '🗡' },
];
export const CHEATS: Record<string, string> = {
  'marco': '全地形可见（仍保留迷雾染色）',
  'polo': '移除战争迷雾',
  'aegis': '仅玩家建造 / 研发 / 训练瞬间完成',
  'cheese steak jimmy\'s': '+10000 食物',
  'lumberjack': '+10000 木材',
  'robin hood': '+10000 黄金',
  'rock on': '+10000 石料',
  'how do you turn this on': '眼镜蛇跑车彩蛋（作弊）',
};
export const MAP_DEFS: MapDef[] = [
  { id: 'arabia', name: '阿拉伯', en: 'Arabia', desc: '草沙 0–3 级缓坡、稀疏林、开阔难封；中央金石与圣物。', icon: '🏜' },
  { id: 'blackforest', name: '黑森林', en: 'Black Forest', desc: '密林隔咽喉 + 浅池 + 林中隐藏矿空地，可砍树或中投砸树开暗道。', icon: '🌲' },
  { id: 'river', name: '河道渡口', en: 'River Ford', desc: '大江斜贯、两岸高地、2–3 处泛白浅滩陆船双通、深水鱼群。', icon: '🌊' },
  { id: 'islands', name: '海陆群岛', en: 'Islands', desc: '独立玩家岛资紧 + 中央富矿圣物岛，必争海权与运输船抢滩。', icon: '🏝' },
];

/* ------------------------------ 四大战役 ------------------------------ */
export const CAMPAIGNS: Record<string, CampaignDef> = {
  saladin: {
    id: 'saladin', title: '萨拉丁 · 狮子与恶魔', stars: 4, age: 3, civ: 'saracens',
    enemies: ['britons', 'teutons', 'franks'], start: { W: 800, F: 800, G: 600, S: 400 }, mapSize: 128,
    subs: ['128×128 阿克海滨：西深海与无资禁奇观礁岛', '城内建奇观守 200 年，或全灭三路敌军核心营', '隐藏成就：不建奇观、纯武力全灭'],
    intro: '1189 年，阿克城。狮心王理查率不列颠巨投与长弓营逼近东门，条顿骑士团于东北筑堡，法兰克大营与舰队扼守东南海岸。你只有一座城、一座奇观的可能，以及萨拉丁的智慧。',
    objectiveShort: ['城内建造世界奇观并守住 300 秒', '或摧毁不列颠 / 条顿 / 法兰克全部核心营'],
    achievement: 'akra_lion', wonderAllowed: true,
  },
  jadwiga: {
    id: 'jadwiga', title: '雅德维加 · 围攻维尔纽斯', stars: 4, age: 2, civ: 'poles',
    enemies: ['teutons'], start: { W: 800, F: 600, G: 500, S: 250 }, mapSize: 128,
    subs: ['英雄携奥布奇与骑兵从西南清南门接管全城', '昼夜循环：白昼 180 秒猛攻北门，夜晚 90 秒蓝月火把停战', '截杀 5 辆补给车获胜；三堡全毁即败；禁建新城堡与攻城器'],
    intro: '东北弯河石桥，中西部石城，三座核心城堡守护着维尔纽斯。白昼条顿大军猛攻北门，入夜蓝月与火把映照停战；截杀官道上的 5 辆补给车，救出吉塞拉与圣物，守住三座城堡。',
    objectiveShort: ['截杀 5 辆补给车', '守住三座城堡（全毁则败）', '可选：救吉塞拉、夺圣物获得增益'],
    achievement: 'vilnius_shield', dayNight: true, buildBlocked: ['castle', 'stoneGate', 'palisadeGate', 'batteringRam', 'mangonel', 'scorpion', 'trebuchet', 'siegeWorkshop'],
  },
  leloi: {
    id: 'leloi', title: '黎利 · 至灵山魂', stars: 5, age: 3, civ: 'vietnamese',
    enemies: ['chinese'], start: { W: 600, F: 600, G: 400, S: 0 }, mapSize: 128,
    subs: ['中西部绝壁山顶寨（3–4 级高地，仅南 / 东窄坡）', '严禁建墙 / 门 / 箭塔 / 城堡 / 攻城器', '清东路封锁营，掩护 ≥40 盟军与黎利抵达最东金旗撤离区'],
    intro: '1427 年，至灵山。明军三面围谷，东路走廊中段被箭塔与兵营锁死。黎利不能失去，山魂不能熄灭——清开封锁，带 40 名以上同胞撤向东方金旗。',
    objectiveShort: ['黎利阵亡或城堡全毁则败', '摧毁东路封锁营', '护送 ≥40 名盟军与黎利抵达最东撤离区'],
    achievement: 'lam_son_breakout', buildBlocked: ['palisadeWall', 'palisadeGate', 'stoneWall', 'stoneGate', 'watchTower', 'castle', 'siegeWorkshop'],
  },
  diaoyu: {
    id: 'diaoyu', title: '钓鱼城 · 上帝折鞭', stars: 3, age: 2, civ: 'chinese',
    enemies: ['mongols', 'persians'], start: { W: 600, F: 600, G: 300, S: 200 }, mapSize: 128,
    subs: ['巴蜀三江孤峰钓鱼山（3–4 级陡坡），两道一字城墙拱卫水军码头', '四幕：护粮入港 → 接管孤城固守 → 三条支线 → 蒙哥与波斯巨投压轴', '解锁专属兵种「震天雷投掷手」；全支线通关得「上帝折鞭」'],
    intro: '1259 年，钓鱼城。嘉陵江环抱孤峰，王坚与军民用田、池、城、堡把一座山变成要塞。护粮入港、三支线（暗道粮营 / 水路夜袭 / 古寺圣物与鲜鱼面饼彩蛋）、川蜀市场换援军，最后直面蒙哥与西域巨投。',
    objectiveShort: ['① 护送 3 艘粮船进入水门码头', '② 接管钓鱼城，依托高地固守', '③ 三条支线：暗道袭粮营 / 水路夜袭 / 古寺圣物', '④ 击毁巨投并击溃蒙哥'],
    acts: ['护粮入港', '孤城固守', '三线奇兵', '上帝折鞭'],
    achievement: 'broken_whip', wonderAllowed: false,
  },
};

/* ------------------------------ 便捷查询 ------------------------------ */
export function unitCost(u: UnitDef, civId: string): Cost {
  const c: Cost = { ...u.cost };
  if (civId === 'persians' && (u.id === 'archer' || u.id === 'arbalest')) { c.W = 60; delete c.G; }
  if (civId === 'poles' && u.line === 'knight' && c.G) c.G = Math.round(c.G * 0.4);
  if (u.unique && u.building === 'castle' && c.G && civId !== 'poles') { /* 不改变特色兵成本 */ }
  return c;
}
export function buildingCost(b: BuildingDef, civId: string): Cost {
  const c: Cost = { ...b.cost };
  if (b.id === 'tc' && civId === 'britons') { c.W = 138; c.S = 100; }
  if (b.id === 'castle' && civId === 'franks') c.S = 488;
  if (b.id === 'mill') { if (civId === 'poles') { c.W = 125; return { W: 125 }; } if (civId === 'japanese') c.W = 50; }
  if (b.id === 'lumberCamp' && civId === 'japanese') c.W = 50;
  if (b.id === 'miningCamp' && civId === 'japanese') c.W = 50;
  if (b.id === 'dock' && civId === 'persians') { c.W = 150; }
  if (b.id === 'farm' && civId === 'chinese') { /* 团队加成在 colect 里体现 */ }
  return c;
}
export function getUnitDef(id: string): UnitDef { return UNITS[id]; }
export function canCivUseTech(civId: string, techId: string): boolean {
  const civ = CIVS[civId];
  if (!civ) return false;
  const t = TECHS[techId];
  if (!t) return false;
  if (civ.disabled.includes(techId)) return false;
  if (t.civ && t.civ !== civId) return false;
  if (t.upgradeTo && civ.disabledUnits?.includes(t.upgradeTo)) return false;
  if (techId === 'sanctity' && civId === 'teutons') return false;
  return true;
}