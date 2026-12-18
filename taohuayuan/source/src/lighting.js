import * as THREE from 'three';

// 三套光影：昼（暖阳）/ 昏（霞光）/ 夜（月色）。切换时在两套预设之间连续插值。
export const PRESETS = {
  day: {
    label: '昼',
    sunDir: [-0.52, 0.72, 0.46],
    sun: 0xfff0d2,
    sunI: 2.9,
    sky: 0xdcecff,
    ground: 0xc9b58a,
    hemiI: 0.8,
    fog: 0xd6eadf,
    fogD: 0.0065,
    exposure: 0.96,
    night: 0,
    sparkle: 0.95,
    bloom: 0.5,
    tilt: 1.0,
  },
  dusk: {
    label: '昏',
    sunDir: [-0.8, 0.36, 0.34],
    sun: 0xff9a55,
    sunI: 2.6,
    sky: 0xc9a9dc,
    ground: 0x9a6f5c,
    hemiI: 0.7,
    fog: 0xf0c2a4,
    fogD: 0.0075,
    exposure: 1.02,
    night: 0.6,
    sparkle: 0.85,
    bloom: 0.6,
    tilt: 1.0,
  },
  night: {
    label: '夜',
    sunDir: [0.48, 0.74, 0.36],
    sun: 0x9db6ff,
    sunI: 0.85,
    sky: 0x4a5fb0,
    ground: 0x1d2748,
    hemiI: 0.85,
    fog: 0x1a2548,
    fogD: 0.008,
    exposure: 1.22,
    night: 1,
    sparkle: 0.4,
    bloom: 0.75,
    tilt: 1.0,
  },
};

const NUM = ['sunI', 'hemiI', 'fogD', 'exposure', 'night', 'sparkle', 'bloom', 'tilt'];
const COL = ['sun', 'sky', 'ground', 'fog'];

function clone(p) {
  const o = { label: p.label, sunDir: new THREE.Vector3(...p.sunDir).normalize() };
  for (const k of NUM) o[k] = p[k];
  for (const k of COL) o[k] = new THREE.Color(p[k]);
  return o;
}

export class Lighting {
  constructor() {
    this.mode = 'day';
    this.cur = clone(PRESETS.day);
    this.from = clone(PRESETS.day);
    this.to = clone(PRESETS.day);
    this.k = 1;
    this.duration = 2.6;
  }

  set(mode, instant = false) {
    if (!PRESETS[mode]) return;
    this.mode = mode;
    this.from = this.cur;
    this.to = clone(PRESETS[mode]);
    this.k = instant ? 1 : 0;
    if (instant) this.cur = clone(PRESETS[mode]);
  }

  next() {
    this.set({ day: 'dusk', dusk: 'night', night: 'day' }[this.mode]);
    return this.mode;
  }

  update(dt) {
    if (this.k >= 1) return false;
    this.k = Math.min(1, this.k + dt / this.duration);
    const e = this.k * this.k * (3 - 2 * this.k);
    const c = this.cur;
    const a = this.from;
    const b = this.to;
    c.label = b.label;
    c.sunDir.copy(a.sunDir).lerp(b.sunDir, e).normalize();
    for (const k of NUM) c[k] = a[k] + (b[k] - a[k]) * e;
    for (const k of COL) c[k].copy(a[k]).lerp(b[k], e);
    return true;
  }
}


