import { rng, distPolyline } from './noise.js';

// 世界尺度：1 米 = 24 像素；地面全景贴图 64 m × 52 m。
export const PPU = 24;
export const WORLD = { x0: -32, x1: 32, z0: -26, z1: 26 };
export const W_PX = (WORLD.x1 - WORLD.x0) * PPU;
export const H_PX = (WORLD.z1 - WORLD.z0) * PPU;

function catmull(ctrl, step = 0.6) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const n = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

export const STREAM = catmull([[-36, 6], [-27, 3.4], [-19, 2.2], [-11, 4.2], [-4, 2.2], [2, -1.2], [8, -0.8], [13, 1.0]]);
export const OUTFLOW = catmull([[21.5, 5.6], [25, 8.6], [28.5, 12.4], [36, 16]]);
export const POND = { x: 17.6, z: 2.3, rx: 6.2, rz: 4.7 };
export const BRIDGE = { x: -8.45, z: 3.95, len: 4.5, w: 1.8 };

export const PATHS = [
  { w: 0.8, pts: [[-23, 15], [-18, 11], [-12, 8.4], [-9, 6.4], [-8.45, 3.95], [-8.1, 1.5], [-7.4, -2.4], [-5.8, -6.2], [-5.5, -9.8]] },
  { w: 0.62, pts: [[-7.4, -2.4], [-1.5, -4.8], [3.8, -8.2], [8.2, -12.2]] },
  { w: 0.58, pts: [[-7.4, -2.4], [-12.5, -4.4], [-18.4, -6.6]] },
  { w: 0.62, pts: [[-12, 8.4], [-5, 9.6], [2.5, 9.9], [9.5, 9.4], [15.5, 9.9]] },
  { w: 0.5, pts: [[-1.5, -4.8], [4.5, -5.4], [10.5, -6.4], [15.6, -6.4]] },
];

export const HOUSES = [
  { name: 'main', x: -5.5, z: -13.4, w: 10, d: 5.6, h: 3.3, pitch: 30, ov: 0.75, kind: 'main' },
  { name: 'east', x: 8.2, z: -15.4, w: 7.4, d: 4.8, h: 2.9, pitch: 28, ov: 0.65, kind: 'cottage' },
  { name: 'west', x: -18.6, z: -9.6, w: 6.6, d: 4.4, h: 2.7, pitch: 28, ov: 0.6, kind: 'cottage' },
  { name: 'shed', x: 18.2, z: 17.6, w: 4.2, d: 3.2, h: 2.2, pitch: 34, ov: 0.5, kind: 'thatch' },
];

export const YARDS = [
  { x0: -9.6, x1: -1.4, z0: -10.6, z1: -7.5 },
  { x0: 5.2, x1: 11.2, z0: -13.0, z1: -10.6 },
  { x0: -21.2, x1: -16.0, z0: -7.4, z1: -5.4 },
];

export const FIELDS = [];
{
  const kinds = ['rice', 'rape', 'veg', 'veg', 'rice', 'rape'];
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 3; i++) FIELDS.push({ x0: -2.5 + i * 6.1, z0: 11.2 + j * 5.3, w: 5.6, d: 4.8, crop: kinds[j * 3 + i] });
  }
}

// ---------------------------------------------------------------- 距离场（0.25 m 网格）
const CELL = 0.25;
const GW = Math.round((WORLD.x1 - WORLD.x0) / CELL) + 1;
const GH = Math.round((WORLD.z1 - WORLD.z0) / CELL) + 1;
const waterGrid = new Float32Array(GW * GH);
const pathGrid = new Float32Array(GW * GH);
const streamHw = (x) => 1.35 + 0.25 * Math.sin(x * 0.45 + 1.0);
for (let j = 0; j < GH; j++) {
  for (let i = 0; i < GW; i++) {
    const x = WORLD.x0 + i * CELL;
    const z = WORLD.z0 + j * CELL;
    const ds = distPolyline(STREAM, x, z) - streamHw(x);
    const dout = distPolyline(OUTFLOW, x, z) - (1.1 + 0.2 * Math.sin(x * 0.5));
    const ang = Math.atan2(z - POND.z, x - POND.x);
    const pe = (Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) - 1) * Math.min(POND.rx, POND.rz) + 0.3 * Math.sin(ang * 3 + 1.0);
    waterGrid[j * GW + i] = Math.min(ds, dout, pe);
    let dp = 1e9;
    for (const p of PATHS) dp = Math.min(dp, distPolyline(p.pts, x, z) - p.w);
    pathGrid[j * GW + i] = dp;
  }
}
function sample(grid, x, z) {
  const fx = Math.min(GW - 1.001, Math.max(0, (x - WORLD.x0) / CELL));
  const fz = Math.min(GH - 1.001, Math.max(0, (z - WORLD.z0) / CELL));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const a = grid[iz * GW + ix];
  const b = grid[iz * GW + ix + 1];
  const c = grid[(iz + 1) * GW + ix];
  const d = grid[(iz + 1) * GW + ix + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}
export const waterSd = (x, z) => sample(waterGrid, x, z); // > 0 为水域
export const pathSd = (x, z) => sample(pathGrid, x, z);

function free(x, z, m = 0.6) {
  if (x < WORLD.x0 + 1 || x > WORLD.x1 - 1 || z < WORLD.z0 + 1 || z > WORLD.z1 - 1) return false;
  if (waterSd(x, z) < m) return false;
  if (pathSd(x, z) < 0.55) return false;
  for (const h of HOUSES) if (Math.abs(x - h.x) < h.w / 2 + 1.7 && Math.abs(z - h.z) < h.d / 2 + 1.9) return false;
  for (const f of FIELDS) if (x > f.x0 - 0.6 && x < f.x0 + f.w + 0.6 && z > f.z0 - 0.6 && z < f.z0 + f.d + 0.6) return false;
  for (const y of YARDS) if (x > y.x0 - 0.4 && x < y.x1 + 0.4 && z > y.z0 - 0.4 && z < y.z1 + 0.4) return false;
  return true;
}

// ---------------------------------------------------------------- 植被与摆件
const r = rng(20261218);
export const PEACH = [];
for (let i = 0; i < STREAM.length - 1; i += 5) {
  const p = STREAM[i];
  const q = STREAM[i + 1];
  const tx = q[0] - p[0];
  const tz = q[1] - p[1];
  const l = Math.hypot(tx, tz) || 1;
  for (const side of [-1, 1]) {
    if (r() < 0.1) continue;
    const off = 3.0 + r() * 1.9;
    const x = p[0] + (-tz / l) * side * off + (r() - 0.5) * 0.9;
    const z = p[1] + (tx / l) * side * off + (r() - 0.5) * 0.9;
    if (x < WORLD.x0 + 1.2 && Math.abs(z - 5) < 4) continue;
    if (free(x, z, 0.8)) PEACH.push({ x, z, v: (r() * 3) | 0, s: 0.85 + r() * 0.45 });
  }
}
for (let k = 0; k < 11; k++) {
  const a = -2.6 + (k / 10) * 4.4;
  const x = POND.x + Math.cos(a) * POND.rx * 1.42;
  const z = POND.z + Math.sin(a) * POND.rz * 1.42;
  if (free(x, z, 0.8)) PEACH.push({ x, z, v: (r() * 3) | 0, s: 0.9 + r() * 0.4 });
}
for (const [x, z] of [[-11.9, -11.4], [1.2, -12.8], [13.4, -14.4], [-23.8, -11.6], [-14.4, -15.6], [3.2, -17.8], [-13.2, -1.2], [1.4, -2.6], [20.6, 9.6], [-7.2, 12.6], [22.4, -4.6]]) {
  if (free(x, z, 0.6)) PEACH.push({ x, z, v: (r() * 3) | 0, s: 0.95 + r() * 0.35 });
}
for (let x = -20; x <= 20; x += 3.4) {
  const z = -23.4 + (r() - 0.5) * 1.6;
  if (free(x, z, 0.6)) PEACH.push({ x, z, v: (r() * 3) | 0, s: 1.0 + r() * 0.4 });
}
for (const side of [-1, 1]) {
  for (let z = -12; z <= 23; z += 3.1) {
    const x = side * (30.2 + (r() - 0.5) * 1.2);
    if (free(x, z, 0.5)) PEACH.push({ x, z, v: (r() * 3) | 0, s: 1.05 + r() * 0.4 });
  }
}

export const BAMBOO = [];
const grove = (x0, x1, z0, z1, n) => {
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0);
    const z = z0 + r() * (z1 - z0);
    if (free(x, z, 0.5)) BAMBOO.push({ x, z, v: (r() * 2) | 0, s: 0.8 + r() * 0.5 });
  }
};
grove(-31, -23.6, -25.4, -15.6, 30);
grove(21.6, 31, -25.4, -13.6, 30);
grove(-26.4, -23.4, -6.6, -2.6, 6);
grove(21.4, 24.4, 14.6, 20.4, 7);
grove(-12, -4, -24.6, -20.6, 8);

export const MULBERRY = [];
for (const [x, z] of [[-4.7, 11.8], [-4.7, 14.9], [-4.7, 18.0], [-4.7, 21.0], [13.2, -11.6], [-14.4, -12.6], [25.2, -9.4], [-27.6, 12.6]]) {
  if (free(x, z, 0.5)) MULBERRY.push({ x, z, s: 0.9 + r() * 0.3 });
}

export const REEDS = [];
export const ROCKS = [];
function bankItems(pts, hw, every) {
  for (let i = 0; i < pts.length - 1; i += every) {
    const p = pts[i];
    const q = pts[i + 1];
    const tx = q[0] - p[0];
    const tz = q[1] - p[1];
    const l = Math.hypot(tx, tz) || 1;
    for (const side of [-1, 1]) {
      const roll = r();
      if (roll < 0.34) {
        const off = hw - 0.2 + r() * 0.5;
        const x = p[0] + (-tz / l) * side * off;
        const z = p[1] + (tx / l) * side * off;
        if (Math.abs(x - BRIDGE.x) > 1.6 || Math.abs(z - BRIDGE.z) > 3.2) REEDS.push({ x, z, v: (r() * 2) | 0, s: 0.8 + r() * 0.5 });
      } else if (roll < 0.46) {
        const off = hw + 0.05 + r() * 0.5;
        const x = p[0] + (-tz / l) * side * off;
        const z = p[1] + (tx / l) * side * off;
        if (Math.abs(x - BRIDGE.x) > 1.6 || Math.abs(z - BRIDGE.z) > 3.2) ROCKS.push({ x, z, v: (r() * 2) | 0, s: 0.6 + r() * 0.7 });
      }
    }
  }
}
bankItems(STREAM, 1.4, 2);
bankItems(OUTFLOW, 1.1, 2);
for (let k = 0; k < 30; k++) {
  const a = r() * Math.PI * 2;
  const f = 1.0 + r() * 0.08;
  const roll = r();
  const x = POND.x + Math.cos(a) * POND.rx * f;
  const z = POND.z + Math.sin(a) * POND.rz * f;
  if (roll < 0.6) REEDS.push({ x, z, v: (r() * 2) | 0, s: 0.8 + r() * 0.5 });
  else ROCKS.push({ x, z, v: (r() * 2) | 0, s: 0.6 + r() * 0.6 });
}
export const STREAM_ROCKS = [[-17.2, 2.9, 0.55], [-1.2, 1.5, 0.7], [6.6, -0.9, 0.5]];

export const TUFTS = [];
export const BLOOMS = [];
for (let i = 0; i < 4000 && TUFTS.length < 280; i++) {
  const x = WORLD.x0 + 1 + r() * (WORLD.x1 - WORLD.x0 - 2);
  const z = WORLD.z0 + 1 + r() * (WORLD.z1 - WORLD.z0 - 2);
  if (free(x, z, 0.3)) TUFTS.push({ x, z, s: 0.7 + r() * 0.7 });
}
for (let i = 0; i < 2000 && BLOOMS.length < 80; i++) {
  const x = WORLD.x0 + 1 + r() * (WORLD.x1 - WORLD.x0 - 2);
  const z = WORLD.z0 + 1 + r() * (WORLD.z1 - WORLD.z0 - 2);
  if (free(x, z, 0.3)) BLOOMS.push({ x, z, s: 0.7 + r() * 0.6, c: (r() * 3) | 0 });
}

export const LOTUS = [];
for (let i = 0; i < 400 && LOTUS.length < 17; i++) {
  const a = r() * Math.PI * 2;
  const f = Math.sqrt(r()) * 0.78;
  const x = POND.x + Math.cos(a) * POND.rx * f;
  const z = POND.z + Math.sin(a) * POND.rz * f;
  if (LOTUS.every((l) => Math.hypot(l.x - x, l.z - z) > 0.95)) LOTUS.push({ x, z, r: 0.2 + r() * 0.2, flower: r() < 0.4 });
}

export const LANTERNS = [[-7.9, -9.3], [-3.1, -9.3], [-10.4, 7.6], [14.8, -6.0], [5.0, -11.2], [-21.8, -5.4], [13.6, 10.6]];
export const FENCES = [[-11.8, -7.4, -7.4, -7.4], [-3.6, -7.4, 0.8, -7.4], [4.6, -10.4, 6.6, -10.4]];
export const HAYSTACKS = [[2.2, -13.4], [3.6, -12.2], [12.6, -12.6], [-13.6, -8.4]];
export const JARS = [[-0.4, -11.2], [-10.0, -11.0], [11.8, -13.6]];
export const PAVILION = { x: 17.4, z: -7.6 };
export const BOAT = { x: -23.4, z: 0 };
for (let z = 3; z < 10; z += 0.1) {
  if (waterSd(BOAT.x, z) > -0.25) {
    BOAT.z = z;
    break;
  }
}
// 远山与雾带是盒景的「背景幕」：俯视镜头看不到地平线，所以把它们立在场地边缘，旅人走近或拉远镜头时才入画。
export const MOUNTAINS = [
  { x: -46, z: -29, w: 44, v: 0 },
  { x: -20, z: -30, w: 40, v: 1 },
  { x: 8, z: -29, w: 46, v: 2 },
  { x: 36, z: -30, w: 42, v: 0 },
  { x: -30, z: -37, w: 76, v: 2 },
  { x: 22, z: -38, w: 80, v: 1 },
  { x: -37, z: -14, w: 26, v: 1 },
  { x: -38, z: 2, w: 24, v: 2 },
  { x: -37, z: 18, w: 26, v: 0 },
  { x: 37, z: -14, w: 26, v: 2 },
  { x: 38, z: 2, w: 24, v: 0 },
  { x: 37, z: 18, w: 26, v: 1 },
];
export const MIST = [
  { x: 0, z: -27.4, w: 116, h: 5.5 },
  { x: -38, z: -6, w: 46, h: 3.6 },
  { x: 38, z: 4, w: 46, h: 3.6 },
];
export const START = { x: -8.3, z: 1.2 };
