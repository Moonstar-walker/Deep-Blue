export const VIEW_W = 640;
export const VIEW_H = 360;
export const ARENA_W = 1000;
export const GROUND_Y = 300;

export const PLAYER = {
  maxHp: 100,
  runSpeed: 238,
  accelGround: 2900,
  accelAir: 2100,
  frictionGround: 3200,
  frictionAir: 520,
  jumpVel: 392,
  doubleJumpVel: 342,
  gravity: 1280,
  gravHoldMul: 0.62,
  gravFallMul: 1.32,
  maxFall: 720,
  coyote: 0.095,
  jumpBuffer: 0.115,
  dashSpeed: 540,
  dashTime: 0.165,
  dashCd: 0.24,
  slideSpeed: 340,
  slideTime: 0.44,
  slideCd: 0.32,
  dodgeTime: 0.30,
  dodgeInvuln: 0.27,
  dodgeSlots: 2,
  dodgeRegen: 1.75,
  burstMax: 3,
  burstRadius: 155,
  burstDamage: 120,
  invulnAfterHit: 1.05,
  hitboxW: 12,
  hitboxH: 24,
  slideHitboxH: 10,
  grazeRadius: 26,
};

export const COMBO = [
  { dur: 0.25, cancel: 0.13, active: [0.045, 0.15], dmg: 34, range: 50, reach: 12, kb: 1.5, hitstop: 0.035, shake: 2.2, style: 60 },
  { dur: 0.26, cancel: 0.13, active: [0.045, 0.15], dmg: 38, range: 52, reach: 12, kb: 1.8, hitstop: 0.04, shake: 2.6, style: 70 },
  { dur: 0.38, cancel: 0.24, active: [0.07, 0.21], dmg: 66, range: 64, reach: 14, kb: 4.2, hitstop: 0.075, shake: 5.2, style: 130, finisher: true },
];

export const AIR_COMBO = [
  { dur: 0.28, active: [0.05, 0.17], dmg: 30, range: 52, reach: 10, hitstop: 0.035, shake: 2.2, style: 55 },
  { dur: 0.34, active: [0.06, 0.2], dmg: 46, range: 58, reach: 12, hitstop: 0.06, shake: 4.2, style: 100, finisher: true },
];

export const BULLET_COLORS = {
  gold: '#ffd75e',
  amber: '#ffb347',
  cyan: '#7ff0ff',
  blue: '#6fa8ff',
  magenta: '#ff6fc8',
  violet: '#b07bff',
  crimson: '#ff4d6d',
  mint: '#9dffd0',
  white: '#fff6e8',
};

export const STYLE_RANKS = [
  { name: 'D', need: 0, color: '#9aa3c7' },
  { name: 'C', need: 320, color: '#7fd6ff' },
  { name: 'B', need: 900, color: '#8dffb0' },
  { name: 'A', need: 1800, color: '#ffe066' },
  { name: 'S', need: 3200, color: '#ffb347' },
  { name: 'SS', need: 5200, color: '#ff8ad8' },
  { name: 'SSS', need: 7800, color: '#fff6a8' },
];
export const STYLE_DECAY = 150;
export const STYLE_MAX_POINTS = 9999;

export const DIFFICULTY = {
  normal: {
    id: 'normal', label: 'Normal', nameCn: '星夜',
    bossHp: 4600, bossDmgMul: 1.0,
    playerDmg: { bullet: 16, heavy: 22, laser: 20, wave: 14, dash: 22 },
    bulletSpeedMul: 1.0, densityMul: 1.0, autoRevives: 3,
  },
  hell: {
    id: 'hell', label: 'Hell', nameCn: '终焉',
    bossHp: 6000, bossDmgMul: 1.25,
    playerDmg: { bullet: 20, heavy: 26, laser: 24, wave: 18, dash: 26 },
    bulletSpeedMul: 1.08, densityMul: 1.12, autoRevives: 3,
  },
};

export const PHASE2_HP = 0.56;
export const LAST_SPELL_HP = 0.30;