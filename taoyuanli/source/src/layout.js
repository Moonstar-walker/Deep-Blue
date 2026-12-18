import { clamp, hash2, valueNoise } from './util.js';

export const WORLD = { W: 88, D: 66, X0: -44, Z0: -33, PPM: 8, CW: 704, CH: 528 };
export const POND = { x: -15.8, z: 5.2, rx: 8.0, rz: 6.2 };
export const BRIDGE = { x: -26.3, z: -8.4, rot: 0.06, length: 6.0, width: 2.3, rise: 0.62 };

export const STREAM_IN = [
  [-45.0, -28.4],
  [-38.2, -25.6],
  [-33.0, -22.6],
  [-29.4, -17.0],
  [-26.8, -10.6],
  [-24.6, -4.2],
  [-20.9, -0.9],
];

export const STREAM_OUT = [
  [-20.8, 9.7],
  [-24.6, 13.6],
  [-27.5, 18.6],
  [-29.6, 23.6],
  [-31.5, 28.5],
  [-33.5, 34.5],
];

export const PATHS = [
  { id: 'main', half: 1.06, pts: [[-2.4, 34.5], [-2.6, 29.2], [-1.8, 24.4], [0.2, 19.0], [1.1, 13.5], [2.1, 8.0], [4.2, 2.5], [5.8, -2.6], [6.8, -8.8]] },
  { id: 'branch', half: 0.9, pts: [[5.8, -2.6], [-1.4, -4.8], [-9.0, -6.1], [-18.0, -7.4], [-24.5, -8.25], [-28.1, -8.75], [-32.4, -10.2], [-40.5, -11.3]] },
  { id: 'east', half: 0.82, pts: [[11.8, -5.0], [16.8, -6.2], [21.6, -7.2]] },
  { id: 'field', half: 0.72, pts: [[1.1, 13.5], [6.4, 15.2], [10.9, 15.2]] },
];

export const COURT = { x0: -3.4, x1: 16.4, z0: -10.6, z1: -1.2, r: 1.5 };

export const HOUSES = [
  { id: 'main', name: '正堂', x: 6.2, z: -14.8, w: 14.6, d: 7.8, wallH: 5.8, roofH: 4.0, rot: 0, bays: 5, seed: 101, lanterns: true, windows: [{ u: 0.24, v: 0.54, w: 0.145, h: 0.28 }, { u: 0.76, v: 0.54, w: 0.145, h: 0.28 }] },
  { id: 'west', name: '西舍', x: -8.6, z: -14.2, w: 9.6, d: 6.2, wallH: 4.4, roofH: 3.2, rot: 0.1, bays: 3, seed: 102, lanterns: false, windows: [{ u: 0.22, v: 0.54, w: 0.19, h: 0.3 }, { u: 0.78, v: 0.54, w: 0.19, h: 0.3 }] },
  { id: 'east', name: '东庐', x: 25.0, z: -10.2, w: 9.8, d: 6.2, wallH: 4.5, roofH: 3.2, rot: -0.22, bays: 3, seed: 103, lanterns: false, windows: [{ u: 0.22, v: 0.54, w: 0.185, h: 0.3 }, { u: 0.78, v: 0.54, w: 0.185, h: 0.3 }] },
];

export const FIELDS = [
  { id: 'rice1', type: 'rice', x0: 14.3, x1: 24.9, z0: 1.3, z1: 9.5, seed: 11 },
  { id: 'rice2', type: 'rice', x0: 27.5, x1: 36.9, z0: 1.6, z1: 9.6, seed: 12 },
  { id: 'rape', type: 'rape', x0: 14.1, x1: 24.3, z0: 13.9, z1: 21.7, seed: 13 },
  { id: 'veg', type: 'veg', x0: 27.4, x1: 36.2, z0: 13.8, z1: 21.4, seed: 14 },
];

export const LANTERNS = [
  { x: -2.2, z: -1.8, s: 1.0 },
  { x: 15.2, z: -2.2, s: 1.0 },
  { x: -2.2, z: -9.2, s: 0.9 },
  { x: 12.4, z: -9.2, s: 0.9 },
  { x: -29.3, z: -6.7, s: 0.92 },
  { x: 3.2, z: 12.2, s: 0.9 },
  { x: 0.6, z: 24.0, s: 0.9 },
  { x: -4.7, z: 28.7, s: 0.96 },
  { x: -0.5, z: 28.7, s: 0.96 },
];

export const PROPS = [
  { type: 'table', x: 2.1, z: -8.0, s: 1.0 },
  { type: 'well', x: 14.4, z: -7.4, s: 0.95 },
];

function prepPolyline(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    segs.push({ x0, z0, x1, z1, dx, dz, len, tx: dx / len, tz: dz / len, start: total });
    total += len;
  }
  return { segs, total };
}

function nearestOn(prep, x, z) {
  let best = { dist: 1e9, cx: 0, cz: 0, tx: 1, tz: 0, t: 0 };
  for (const s of prep.segs) {
    let k = ((x - s.x0) * s.dx + (z - s.z0) * s.dz) / (s.len * s.len);
    k = clamp(k, 0, 1);
    const cx = s.x0 + s.dx * k;
    const cz = s.z0 + s.dz * k;
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist < best.dist) {
      best = { dist, cx, cz, tx: s.tx, tz: s.tz, t: (s.start + s.len * k) / prep.total };
    }
  }
  return best;
}

function sampleOn(prep, t) {
  const target = clamp(t, 0, 1) * prep.total;
  for (const s of prep.segs) {
    if (target <= s.start + s.len || s === prep.segs[prep.segs.length - 1]) {
      const k = clamp((target - s.start) / s.len, 0, 1);
      return { x: s.x0 + s.dx * k, z: s.z0 + s.dz * k, tx: s.tx, tz: s.tz, nx: -s.tz, nz: s.tx };
    }
  }
  return { x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1 };
}

const P_STREAM_IN = prepPolyline(STREAM_IN);
const P_STREAM_OUT = prepPolyline(STREAM_OUT);
const P_PATHS = PATHS.map((p) => ({ ...p, prep: prepPolyline(p.pts) }));

export function streamSdf(x, z) {
  const a = nearestOn(P_STREAM_IN, x, z);
  const b = nearestOn(P_STREAM_OUT, x, z);
  const wobA = (valueNoise(x * 0.62 + 1.7, z * 0.62 - 4.2, 19) - 0.5) * 0.55;
  const wobB = (valueNoise(x * 0.62 - 7.1, z * 0.62 + 3.6, 23) - 0.5) * 0.5;
  const halfA = 1.08 + 0.52 * clamp((a.t - 0.55) / 0.45) + 0.22 * Math.sin(a.t * 26);
  const halfB = 1.2 + 0.18 * Math.sin(b.t * 18 + 1.2);
  return Math.min(a.dist - halfA + wobA, b.dist - halfB + wobB);
}

export function pondSdf(x, z) {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  const ang = Math.atan2(dz, dx);
  const wob = 0.045 * Math.sin(ang * 3 + 0.8) + 0.03 * Math.sin(ang * 5 - 1.2) + (valueNoise(x * 0.52 + 7.1, z * 0.52 + 2.4, 43) - 0.5) * 0.075;
  const r = Math.sqrt(dx * dx + dz * dz) - 1 - wob;
  return r * Math.min(POND.rx, POND.rz) * 0.92;
}

export function waterDepth(x, z) {
  return Math.max(-streamSdf(x, z), -pondSdf(x, z));
}

export function isWater(x, z, threshold = 0.04) {
  return waterDepth(x, z) > threshold;
}

export function pathSdf(x, z) {
  let best = 1e9;
  for (const p of P_PATHS) {
    const n = nearestOn(p.prep, x, z);
    const wob = (valueNoise(x * 0.82 + p.half * 30, z * 0.82 - 2.4, 53) - 0.5) * 0.42;
    const d = n.dist - p.half + wob;
    if (d < best) best = d;
  }
  return best;
}

export function waterTintAt(x, z) {
  const a = nearestOn(P_STREAM_IN, x, z);
  const b = nearestOn(P_STREAM_OUT, x, z);
  return a.dist < b.dist ? { side: 0, tx: a.tx, tz: a.tz, dist: a.dist, t: a.t } : { side: 1, tx: b.tx, tz: b.tz, dist: b.dist, t: b.t };
}

export function sdRoundRect(x, z, r, x0, x1, z0, z1) {
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const hx = (x1 - x0) / 2;
  const hz = (z1 - z0) / 2;
  const qx = Math.abs(x - cx) - hx + r;
  const qz = Math.abs(z - cz) - hz + r;
  return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r;
}

export function courtyardSdf(x, z) {
  return sdRoundRect(x, z, COURT.r, COURT.x0, COURT.x1, COURT.z0, COURT.z1);
}

export function fieldAt(x, z, pad = 0) {
  for (const f of FIELDS) {
    if (x >= f.x0 - pad && x <= f.x1 + pad && z >= f.z0 - pad && z <= f.z1 + pad) return f;
  }
  return null;
}

export function housePoint(h, x, z, pad = 0) {
  const dx = x - h.x;
  const dz = z - h.z;
  const c = Math.cos(h.rot);
  const s = Math.sin(h.rot);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= h.w / 2 + 0.7 + pad && Math.abs(lz) <= h.d / 2 + 0.75 + pad;
}

export function bridgeLocal(x, z) {
  const dx = x - BRIDGE.x;
  const dz = z - BRIDGE.z;
  const c = Math.cos(BRIDGE.rot);
  const s = Math.sin(BRIDGE.rot);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

export function onBridge(x, z, pad = 0) {
  const l = bridgeLocal(x, z);
  return Math.abs(l.x) <= BRIDGE.length / 2 + 0.35 + pad && Math.abs(l.z) <= BRIDGE.width / 2 - 0.08 + pad;
}

export function bridgeDeckY(x, z) {
  const l = bridgeLocal(x, z);
  const k = clamp(Math.abs(l.x) / (BRIDGE.length / 2 + 0.2), 0, 1);
  return 0.1 + BRIDGE.rise * Math.pow(Math.cos(k * Math.PI * 0.5), 1.15);
}

export function canWalk(x, z) {
  if (x < -41.2 || x > 41.2 || z < -30.2 || z > 30.4) return false;
  if (onBridge(x, z, -0.12)) return true;
  if (waterDepth(x, z) > -0.3) return false;
  for (const h of HOUSES) if (housePoint(h, x, z, 0.35)) return false;
  for (const f of FIELDS) if (x > f.x0 - 0.35 && x < f.x1 + 0.35 && z > f.z0 - 0.35 && z < f.z1 + 0.35) return false;
  for (const l of LANTERNS) if (Math.hypot(x - l.x, z - l.z) < 0.55) return false;
  for (const p of PROPS) if (Math.hypot(x - p.x, z - p.z) < (p.type === 'well' ? 1.25 : 1.35)) return false;
  return true;
}

export function nearestWalkable(x, z) {
  if (canWalk(x, z)) return { x, z };
  for (let r = 0.6; r <= 5; r += 0.6) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const nx = x + Math.cos(a) * r;
      const nz = z + Math.sin(a) * r;
      if (canWalk(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x: -2.2, z: 26.5 };
}

function plantFree(x, z, margin = 0) {
  if (x < -41.2 + margin || x > 41.2 - margin || z < -30.2 + margin || z > 30.2 - margin) return false;
  if (waterDepth(x, z) > -(1.0 + margin)) return false;
  if (pathSdf(x, z) < 0.62 + margin) return false;
  if (courtyardSdf(x, z) < 0.85 + margin) return false;
  if (fieldAt(x, z, 0.75 + margin)) return false;
  for (const h of HOUSES) if (housePoint(h, x, z, 1.15 + margin)) return false;
  if (onBridge(x, z, 1.25 + margin)) return false;
  return true;
}

const tooClose = (list, x, z, minD) => list.some((p) => Math.hypot(p.x - x, p.z - z) < minD);

function buildFlora() {
  const peach = [];
  const addPeach = (x, z, scale = 1, minD = 3.0) => {
    if (!plantFree(x, z, 0.1) || tooClose(peach, x, z, minD)) return false;
    const h1 = hash2(Math.round(x * 7), Math.round(z * 9), 91);
    const h2 = hash2(Math.round(x * 3), Math.round(z * 5), 57);
    peach.push({ x, z, scale, variant: Math.floor(h1 * 3) % 3, flip: h2 > 0.5, id: peach.length });
    return true;
  };

  const pondAngles = [-0.08, 0.5, 1.08, 1.72, 2.96, 3.5, 5.5, 4.72];
  for (const a of pondAngles) {
    const x = POND.x + Math.cos(a) * (POND.rx + 2.8);
    const z = POND.z + Math.sin(a) * (POND.rz + 2.6);
    addPeach(x, z, 0.96 + 0.08 * Math.cos(a * 3), 2.8);
  }

  const bankSpecsIn = [0.06, 0.17, 0.28, 0.4, 0.52, 0.64, 0.75, 0.86, 0.94];
  for (const t of bankSpecsIn) {
    const s = sampleOn(P_STREAM_IN, t);
    const len = 2.25 + 0.35 * Math.sin(t * 17);
    for (const side of [-1, 1]) {
      const off = len + hash2(Math.round(t * 99), side + 3, 71) * 1.1;
      addPeach(s.x + s.nx * off * side, s.z + s.nz * off * side, 0.9 + hash2(Math.round(t * 51), side + 9, 73) * 0.14, 2.75);
    }
  }
  const bankSpecsOut = [0.14, 0.3, 0.46, 0.62, 0.78, 0.92];
  for (const t of bankSpecsOut) {
    const s = sampleOn(P_STREAM_OUT, t);
    for (const side of [-1, 1]) {
      const off = 2.05 + hash2(Math.round(t * 121), side + 5, 81) * 1.2;
      addPeach(s.x + s.nx * off * side, s.z + s.nz * off * side, 0.88 + hash2(Math.round(t * 77), side + 4, 83) * 0.14, 2.7);
    }
  }

  const extraPeach = [
    [-39.6, -24.8, 1.05],
    [-40.1, -16.5, 0.98],
    [-38.4, -5.0, 1.0],
    [-36.2, 10.2, 0.95],
    [-40.2, 20.5, 1.0],
    [-11.2, -2.6, 0.96],
    [-7.2, 23.2, 0.86],
    [7.6, 24.0, 0.92],
    [-13.6, 26.8, 0.9],
    [17.6, 26.6, 0.88],
    [38.6, 26.2, 0.85],
    [1.8, -22.0, 0.95],
    [18.2, 23.8, 0.82],
    [-24.8, -21.6, 0.96],
    [-31.5, -27.2, 0.94],
    [33.0, -22.5, 0.9],
  ];
  for (const [x, z, s] of extraPeach) addPeach(x, z, s, 2.8);

  const bamboo = [];
  const bambooSeeds = [
    [16.8, -17.6, 1.04],
    [18.4, -19.4, 1.12],
    [20.0, -17.0, 0.96],
    [15.2, -20.2, 1.0],
    [21.6, -20.6, 1.06],
    [-15.8, -18.5, 1.0],
    [-17.8, -16.3, 0.92],
    [-14.0, -20.0, 1.1],
    [-18.8, -19.8, 1.04],
    [32.2, -14.8, 1.0],
    [34.0, -12.8, 0.92],
    [34.4, -16.6, 1.08],
    [-35.2, -11.0, 1.05],
    [-37.0, -9.2, 0.95],
    [-36.4, -13.6, 1.0],
    [-5.2, -20.2, 1.0],
    [-10.2, -20.6, 1.05],
    [1.2, -21.0, 1.0],
    [12.2, -20.8, 1.04],
    [28.8, -18.8, 1.0],
  ];
  for (const [x, z, s] of bambooSeeds) {
    if (!plantFree(x, z, 0.0) || tooClose(bamboo, x, z, 1.55)) continue;
    const h1 = hash2(Math.round(x * 11), Math.round(z * 13), 201);
    bamboo.push({ x, z, scale: s, variant: Math.floor(h1 * 3) % 3, flip: h1 > 0.5 });
  }

  const bushes = [];
  const bushSeeds = [
    [12.6, 10.2, 1.0], [25.9, 10.5, 0.95], [37.6, 11.2, 0.95], [25.9, 13.2, 0.9],
    [12.7, 22.6, 1.0], [37.4, 22.3, 1.0], [12.6, 12.9, 0.85], [6.8, 10.6, 0.9],
    [-3.4, 10.8, 0.9], [-26.6, 22.4, 0.9], [-12.8, 16.8, 0.85], [-4.8, 16.0, 0.85],
    [4.2, 21.0, 0.9], [-20.6, 24.6, 0.9], [33.8, 25.6, 0.95], [-18.2, -6.4, 0.9],
    [22.4, -2.2, 0.86], [-1.4, 27.0, 0.9], [12.0, 26.0, 0.92], [-31.2, 14.6, 0.92],
  ];
  for (const [x, z, s] of bushSeeds) {
    if (!plantFree(x, z, 0.1) || tooClose(bushes, x, z, 1.4) || tooClose(peach, x, z, 1.2)) continue;
    const h1 = hash2(Math.round(x * 17), Math.round(z * 19), 301);
    bushes.push({ x, z, scale: s, variant: h1 > 0.45 ? 1 : 0, flip: h1 > 0.5 });
  }

  const reeds = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + 0.07;
    if (a > 3.45 && a < 4.55) continue;
    if (a > 2.15 && a < 2.7) continue;
    const wob = 1 + 0.035 * Math.sin(a * 4 + 0.5);
    const x = POND.x + Math.cos(a) * POND.rx * wob;
    const z = POND.z + Math.sin(a) * POND.rz * wob;
    if (pathSdf(x, z) < 0.3 || onBridge(x, z, 0.8) || tooClose(reeds, x, z, 1.45)) continue;
    if (hash2(i, 5, 401) > 0.68) continue;
    if (reeds.length >= 18) break;
    reeds.push({ x, z, scale: 0.82 + hash2(i, 9, 409) * 0.3, variant: i % 2, flip: hash2(i, 2, 411) > 0.5 });
  }
  for (const [prep, count, stride] of [
    [P_STREAM_IN, 10, 0.085],
    [P_STREAM_OUT, 9, 0.095],
  ]) {
    for (let i = 1; i <= count; i++) {
      const t = i * stride;
      const s = sampleOn(prep, t);
      for (const side of [-1, 1]) {
        const off = (prep === P_STREAM_IN ? 1.12 + 0.5 * clamp((t - 0.55) / 0.45) : 1.2) + 0.18;
        const x = s.x + s.nx * off * side;
        const z = s.z + s.nz * off * side;
        if (waterDepth(x, z) > 0.45 || pathSdf(x, z) < 0.35 || onBridge(x, z, 0.9) || tooClose(reeds, x, z, 1.35)) continue;
        if (hash2(i * 7, side + 3, 421) > 0.62) continue;
        if (reeds.length >= 32) break;
        reeds.push({ x, z, scale: 0.82 + hash2(i, side + 5, 431) * 0.28, variant: (i + (side > 0 ? 1 : 0)) % 2, flip: side > 0 });
      }
    }
  }

  const rocks = [];
  const rockSpecs = [
    [-22.2, -1.4, 1.05], [-8.6, 1.6, 0.95], [-23.0, 9.2, 1.1], [-12.2, 11.5, 0.9],
    [-28.4, -14.6, 1.0], [-31.2, -19.8, 0.9], [-25.2, 16.6, 1.0], [-30.4, 26.2, 0.95],
    [-36.8, 8.6, 1.0], [12.8, 0.0, 0.85], [25.8, 0.0, 0.8], [-1.6, 15.2, 0.8],
  ];
  for (const [x, z, s] of rockSpecs) {
    if (waterDepth(x, z) > -0.15 || pathSdf(x, z) < 0.55 || courtyardSdf(x, z) < 0.6 || fieldAt(x, z, 0.5) || onBridge(x, z, 0.8)) continue;
    if (tooClose(rocks, x, z, 1.8)) continue;
    rocks.push({ x, z, scale: s, variant: rocks.length % 2, flip: rocks.length % 3 === 0 });
  }

  const lotus = [];
  const lotusSeeds = [
    [-18.4, 4.1, 1.1, 0], [-14.5, 6.5, 0.95, 1], [-19.6, 7.3, 1.0, 1],
    [-12.3, 3.5, 0.9, 0], [-16.4, 2.4, 1.0, 0], [-11.6, 8.2, 0.85, 1],
  ];
  for (const [x, z, s, v] of lotusSeeds) {
    if (waterDepth(x, z) > 0.35) lotus.push({ x, z, y: 0.08, scale: s, variant: v, flip: v === 1 });
  }

  return { peach, bamboo, bushes, reeds, rocks, lotus };
}

const flora = buildFlora();

export const LAYOUT = {
  flora,
  peachTrees: flora.peach,
  bamboos: flora.bamboo,
  bushes: flora.bushes,
  reeds: flora.reeds,
  rocks: flora.rocks,
  lotus: flora.lotus,
  sampleStreamIn: (t) => sampleOn(P_STREAM_IN, t),
  sampleStreamOut: (t) => sampleOn(P_STREAM_OUT, t),
  streamInLength: P_STREAM_IN.total,
  streamOutLength: P_STREAM_OUT.total,
  playerStart: { x: -2.15, z: 26.6 },
};

export function waterForestBlossomLine(x, z) {
  let best = 99;
  for (const p of flora.peach) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best) best = d;
  }
  return best;
}