import * as THREE from 'three';
import { U } from './glsl.js';

const C = (h) => new THREE.Color(h);

export const PRESETS = {
  afternoon: {
    label: '晴朗午后',
    sunElev: 44, sunAz: 52, lightElev: 44, lightAz: 52,
    sunCol: C('#fff1d8'), sunInt: 2.7, glow: C('#fff0c8'), glowAmt: 1.0,
    zenith: C('#1a68e4'), horizon: C('#9fd8ff'), haze: C('#d6eeff'),
    skyAmb: C('#f3f1ec'), groundAmb: C('#d8c6a6'), ambInt: 1.15, envInt: 0.5,
    fogK: 0.00024, deep: C('#0a4f9e'), shallow: C('#4fdcdc'), absorb: [0.36, 0.085, 0.055],
    waterAmb: C('#ffffff'),
    cloud: 0.45, cloudLit: C('#ffffff'), cloudShade: C('#9dbbe6'), cumulus: C('#ffffff'),
    stars: 0, lights: 0, rain: 0, exposure: 1.0, sat: 1.16, bloom: 0.5, hour: 15.2,
  },
  dusk: {
    label: '浪漫黄昏',
    sunElev: 5.5, sunAz: 14, lightElev: 13, lightAz: 24,
    sunCol: C('#ff9a55'), sunInt: 2.3, glow: C('#ff7a3c'), glowAmt: 2.2,
    zenith: C('#3f63c4'), horizon: C('#ffb98a'), haze: C('#ffd3b0'),
    skyAmb: C('#b7b3e6'), groundAmb: C('#b07a66'), ambInt: 0.85, envInt: 0.6,
    fogK: 0.00034, deep: C('#1d3f86'), shallow: C('#58b6c8'), absorb: [0.36, 0.1, 0.07],
    waterAmb: C('#ffd9c0'),
    cloud: 0.5, cloudLit: C('#ffdcbc'), cloudShade: C('#b392c4'), cumulus: C('#ffb894'),
    stars: 0.08, lights: 0.75, rain: 0, exposure: 1.02, sat: 1.18, bloom: 0.62, hour: 18.4,
  },
  blue: {
    label: '蓝调时分',
    sunElev: -7, sunAz: -6, lightElev: 20, lightAz: -70,
    sunCol: C('#8fa4e8'), sunInt: 0.6, glow: C('#ff8a70'), glowAmt: 0.8,
    zenith: C('#16276a'), horizon: C('#6c7fc8'), haze: C('#8f8fd0'),
    skyAmb: C('#6f86d8'), groundAmb: C('#4a4a78'), ambInt: 0.95, envInt: 0.6,
    fogK: 0.00038, deep: C('#0c2a66'), shallow: C('#2f86b8'), absorb: [0.4, 0.12, 0.08],
    waterAmb: C('#9fb0f0'),
    cloud: 0.5, cloudLit: C('#8d93d6'), cloudShade: C('#3d4488'), cumulus: C('#7a80c8'),
    stars: 0.45, lights: 1, rain: 0, exposure: 1.18, sat: 1.12, bloom: 0.75, hour: 19.15,
  },
  night: {
    label: '繁星夜晚',
    sunElev: -30, sunAz: 14, lightElev: 40, lightAz: -42,
    sunCol: C('#9db8ff'), sunInt: 0.45, glow: C('#3a4a90'), glowAmt: 0.3,
    zenith: C('#040a22'), horizon: C('#13265a'), haze: C('#1b2f66'),
    skyAmb: C('#3d56a8'), groundAmb: C('#1c2244'), ambInt: 0.8, envInt: 0.45,
    fogK: 0.00032, deep: C('#04143c'), shallow: C('#1b5f96'), absorb: [0.42, 0.13, 0.085],
    waterAmb: C('#6f86d8'),
    cloud: 0.48, cloudLit: C('#3a4a86'), cloudShade: C('#141c44'), cumulus: C('#2c3a72'),
    stars: 1, lights: 1, rain: 0, exposure: 1.3, sat: 1.1, bloom: 0.9, hour: 22.5,
  },
  rain: {
    label: '朦胧细雨',
    sunElev: 38, sunAz: 40, lightElev: 38, lightAz: 40,
    sunCol: C('#dfe6f0'), sunInt: 1.0, glow: C('#c9d6e6'), glowAmt: 0.35,
    zenith: C('#6f8fb4'), horizon: C('#b9cbd8'), haze: C('#c6d5df'),
    skyAmb: C('#c3d2e0'), groundAmb: C('#8c8f8c'), ambInt: 1.15, envInt: 0.7,
    fogK: 0.0011, deep: C('#2b5f7c'), shallow: C('#6fb8b8'), absorb: [0.4, 0.12, 0.09],
    waterAmb: C('#dbe6ee'),
    cloud: 0.86, cloudLit: C('#e2e8ee'), cloudShade: C('#8c9aaa'), cumulus: C('#aab6c2'),
    stars: 0, lights: 0.6, rain: 1, exposure: 1.02, sat: 0.92, bloom: 0.55, hour: 14.0,
  },
};

export const PRESET_ORDER = ['afternoon', 'dusk', 'blue', 'night', 'rain'];

const COLOR_KEYS = ['sunCol', 'glow', 'zenith', 'horizon', 'haze', 'skyAmb', 'groundAmb', 'deep', 'shallow', 'waterAmb', 'cloudLit', 'cloudShade', 'cumulus'];
const NUM_KEYS = ['sunElev', 'sunAz', 'lightElev', 'lightAz', 'sunInt', 'glowAmt', 'ambInt', 'envInt', 'fogK', 'cloud', 'stars', 'lights', 'rain', 'exposure', 'sat', 'bloom', 'hour'];

function cloneState(p) {
  const s = { absorb: p.absorb.slice(), name: p.name };
  for (const k of COLOR_KEYS) s[k] = p[k].clone();
  for (const k of NUM_KEYS) s[k] = p[k];
  return s;
}

function dirFrom(elevDeg, azDeg, out) {
  const e = THREE.MathUtils.degToRad(elevDeg);
  const a = THREE.MathUtils.degToRad(azDeg);
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

export class Environment {
  constructor() {
    this.current = cloneState({ ...PRESETS.afternoon, name: 'afternoon' });
    this.from = cloneState({ ...PRESETS.afternoon, name: 'afternoon' });
    this.to = cloneState({ ...PRESETS.afternoon, name: 'afternoon' });
    this.t = 1;
    this.duration = 3.2;
    this.name = 'afternoon';
    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
    this.onEnvMap = null;
    this.envTimer = 0;
    this.apply();
  }

  set(name, instant = false) {
    if (!PRESETS[name]) return;
    this.name = name;
    this.from = cloneState({ ...this.current, name: this.current.name });
    this.to = cloneState({ ...PRESETS[name], name });
    this.t = instant ? 1 : 0;
    if (instant) {
      this.current = cloneState(this.to);
      this.apply();
      if (this.onEnvMap) this.onEnvMap(true);
    }
  }

  update(dt) {
    if (this.t >= 1) return false;
    this.t = Math.min(1, this.t + dt / this.duration);
    const k = this.t * this.t * (3 - 2 * this.t);
    const c = this.current;
    for (const key of COLOR_KEYS) c[key].copy(this.from[key]).lerp(this.to[key], k);
    for (const key of NUM_KEYS) c[key] = this.from[key] + (this.to[key] - this.from[key]) * k;
    c.absorb[0] = this.from.absorb[0] + (this.to.absorb[0] - this.from.absorb[0]) * k;
    c.absorb[1] = this.from.absorb[1] + (this.to.absorb[1] - this.from.absorb[1]) * k;
    c.absorb[2] = this.from.absorb[2] + (this.to.absorb[2] - this.from.absorb[2]) * k;
    this.apply();
    this.envTimer -= dt;
    if (this.onEnvMap && (this.envTimer <= 0 || this.t >= 1)) {
      this.envTimer = 0.45;
      this.onEnvMap(this.t >= 1);
    }
    return true;
  }

  apply() {
    const c = this.current;
    dirFrom(c.sunElev, c.sunAz, this.sunDir);
    dirFrom(c.lightElev, c.lightAz, this.lightDir);
    U.uSunDir.value.copy(this.sunDir);
    U.uSunCol.value.copy(c.sunCol);
    U.uSunVis.value = THREE.MathUtils.smoothstep(c.sunElev, -6, 3) * (1 - 0.8 * c.rain);
    U.uGlow.value.copy(c.glow).multiplyScalar(c.glowAmt);
    U.uZenith.value.copy(c.zenith);
    U.uHorizon.value.copy(c.horizon);
    U.uHaze.value.copy(c.haze);
    U.uCloudLit.value.copy(c.cloudLit);
    U.uCloudShade.value.copy(c.cloudShade);
    U.uCloud.value = c.cloud;
    U.uStars.value = c.stars;
    U.uDeep.value.copy(c.deep);
    U.uShallow.value.copy(c.shallow);
    U.uAbsorb.value.set(c.absorb[0], c.absorb[1], c.absorb[2]);
    U.uFogK.value = c.fogK;
    U.uRain.value = c.rain;
    U.uLights.value = c.lights;
  }
}
