import { TerrainCode } from '../data/gameData';

export interface ResNodeInit { type: 'tree' | 'berry' | 'gold' | 'stone' | 'sheep' | 'boar' | 'deer' | 'fish' | 'relic'; x: number; z: number; amount: number }
export interface GameMapData {
  w: number; h: number; seed: number;
  terrain: Uint8Array; elev: Uint8Array;
  resources: ResNodeInit[];
  starts: { x: number; z: number }[];
}

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise(seed: number) {
  const rng = mulberry32(seed);
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const h = (x: number, y: number) => perm[(perm[x & 255] + (y & 255)) & 511] / 255;
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    const u = smooth(xf), v = smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n: (x: number, y: number) => number, x: number, y: number, oct = 3) {
  let s = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) { s += n(x * f, y * f) * amp; tot += amp; amp *= 0.5; f *= 2.02; }
  return s / tot;
}

interface Builder {
  d: GameMapData; rng: () => number; noise: (x: number, y: number) => number;
  idx: (x: number, z: number) => number;
  set: (x: number, z: number, t: TerrainCode, e?: number) => void;
  getT: (x: number, z: number) => TerrainCode;
  getE: (x: number, z: number) => number;
  inb: (x: number, z: number) => boolean;
  rectWater: (x0: number, z0: number, x1: number, z1: number, t: TerrainCode) => void;
  blob: (cx: number, cz: number, r: number, fn: (x: number, z: number, dist: number) => void) => void;
  elevDisc: (cx: number, cz: number, r: number, e: number, soft?: number) => void;
  flat: (cx: number, cz: number, r: number) => void;
  addStartPad: (x: number, z: number, r: number) => void;
  scatter: (cx: number, cz: number, count: number, rMin: number, rMax: number) => { x: number; z: number }[];
  w: number; h: number; terrain: Uint8Array; elev: Uint8Array;
}

function makeBuilder(w: number, h: number, seed: number): Builder {
  const d: GameMapData = { w, h, seed, terrain: new Uint8Array(w * h), elev: new Uint8Array(w * h), resources: [], starts: [] };
  const rng = mulberry32(seed);
  const noise = valueNoise(seed);
  const idx = (x: number, z: number) => z * w + x;
  const inb = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < h;
  const b: Builder = {
    d, rng, noise, idx, inb, w, h, terrain: d.terrain, elev: d.elev,
    set(x, z, t, e) { if (!inb(x, z)) return; const i = idx(x, z); d.terrain[i] = t; if (e !== undefined) d.elev[i] = Math.max(0, Math.min(4, e)); },
    getT(x, z) { return inb(x, z) ? (d.terrain[idx(x, z)] as TerrainCode) : 4; },
    getE(x, z) { return inb(x, z) ? d.elev[idx(x, z)] : 0; },
    rectWater(x0, z0, x1, z1, t) { for (let z = Math.max(0, z0); z <= Math.min(h - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) b.set(x, z, t); },
    blob(cx, cz, r, fn) {
      for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (!inb(x, z)) continue;
        const dist = Math.hypot(x - cx, z - cz);
        if (dist <= r) fn(x, z, dist);
      }
    },
    elevDisc(cx, cz, r, e, soft = 2) {
      b.blob(cx, cz, r + soft, (x, z, dist) => {
        const k = dist <= r ? 1 : Math.max(0, 1 - (dist - r) / soft);
        const old = d.elev[idx(x, z)];
        const nv = Math.round(old + (e - old) * k);
        d.elev[idx(x, z)] = Math.max(0, Math.min(4, nv));
      });
    },
    flat(cx, cz, r) { b.blob(cx, cz, r, (x, z) => { d.elev[idx(x, z)] = 1; }); },
    addStartPad(x, z, r) {
      b.blob(x, z, r, (xx, zz, dist) => {
        const i = idx(xx, zz);
        if (d.terrain[i] === 4 || d.terrain[i] === 5) d.terrain[i] = 2;
        d.elev[i] = 1;
        if (dist < r * 0.55 && d.terrain[i] !== 6) d.terrain[i] = 1;
      });
    },
    scatter(cx, cz, count, rMin, rMax) {
      const out: { x: number; z: number }[] = [];
      for (let i = 0; i < count; i++) { const a = rng() * Math.PI * 2, r = rMin + rng() * (rMax - rMin); const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (inb(x, z)) out.push({ x, z }); }
      return out;
    },
  };
  for (let i = 0; i < w * h; i++) d.terrain[i] = 0;
  return b;
}

function distToSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function placeResourcesAroundStart(b: Builder, sx: number, sz: number, size: number, opts: { waterSide?: boolean; tight?: boolean; lane?: number } = {}) {
  const { w, h, resources } = b.d;
  const rng = b.rng;
  const tryPlace = (type: ResNodeInit['type'], x: number, z: number, amount: number) => {
    if (!b.inb(x, z)) return false;
    const i = b.idx(x, z); const t = b.d.terrain[i];
    if (type === 'fish') { if (t !== 4 && t !== 5) return false; }
    else { if (t === 4 || t === 5 || t === 6) return false; }
    if (resources.some((r) => r.x === x && r.z === z)) return false;
    resources.push({ type, x, z, amount });
    return true;
  };
  const ring = (cnt: number, rMin: number, rMax: number) => b.scatter(sx, sz, cnt, rMin, rMax);
  // 森林：2~3 片，每片 26~40 棵
  const forestDirs = [rng() * 6.28, rng() * 6.28 + 2.1, rng() * 6.28 + 4.2];
  const nForest = opts.tight ? 3 : 2 + (rng() < 0.5 ? 1 : 0);
  for (let f = 0; f < nForest; f++) {
    const r = (opts.tight ? 10 : 12) + rng() * 4;
    const ang = forestDirs[f];
    const cx = sx + Math.cos(ang) * r, cz = sz + Math.sin(ang) * r;
    const rad = 2.6 + rng() * 1.2; const count = 26 + Math.floor(rng() * 12);
    let placed = 0;
    for (let k = 0; k < count * 3 && placed < count; k++) {
      const a = rng() * 6.28, rr = Math.sqrt(rng()) * rad;
      const x = Math.round(cx + Math.cos(a) * rr), z = Math.round(cz + Math.sin(a) * rr);
      if (x < 2 || z < 2 || x >= w - 2 || z >= h - 2) continue;
      if (b.getT(x, z) === 4 || b.getT(x, z) === 5 || b.getT(x, z) === 6) continue;
      if (Math.hypot(x - sx, z - sz) < 8) continue;
      if (b.getE(x, z) > 2) continue;
      if (tryPlace('tree', x, z, 100)) placed++;
    }
  }
  // 主金 7×800，主石 5×350
  const goldA = rng() * 6.28; const gx = sx + Math.cos(goldA) * 9.5, gz = sz + Math.sin(goldA) * 9.5;
  for (let k = 0, tries = 0; k < 7 && tries < 60; tries++) {
    const x = Math.round(gx + (rng() - 0.5) * 3.2 + (k % 3 - 1) * 0.9), z = Math.round(gz + (rng() - 0.5) * 3.2 + (Math.floor(k / 3) - 1) * 0.9);
    if (Math.hypot(x - sx, z - sz) > 6 && tryPlace('gold', x, z, 800)) k++;
  }
  const stoneA = goldA + 2.2 + rng() * 1.0; const stx = sx + Math.cos(stoneA) * 9, stz = sz + Math.sin(stoneA) * 9;
  for (let k = 0, tries = 0; k < 5 && tries < 50; tries++) {
    const x = Math.round(stx + (rng() - 0.5) * 3.2), z = Math.round(stz + (rng() - 0.5) * 3.2);
    if (Math.hypot(x - sx, z - sz) > 6 && tryPlace('stone', x, z, 350)) k++;
  }
  // 6 丛浆果（每丛 5 棵 25F = 125F）
  const berryA = stoneA + 2.3;
  const bx = sx + Math.cos(berryA) * 9.5, bz = sz + Math.sin(berryA) * 9.5;
  for (let k = 0, tries = 0; k < 5 && tries < 50; tries++) {
    const x = Math.round(bx + (rng() - 0.5) * 2.8), z = Math.round(bz + (rng() - 0.5) * 2.8);
    if (Math.hypot(x - sx, z - sz) > 6 && tryPlace('berry', x, z, 25)) k++;
  }
  // 绵羊：4 近 + 2 群 4 远
  const nearP = b.scatter(sx, sz, 4, 3.6, 6.5);
  nearP.forEach((p, i) => tryPlace('sheep', p.x, p.z, 100));
  for (let g = 0; g < 2; g++) {
    const a = rng() * 6.28, r = 14 + rng() * 4; const cx = sx + Math.cos(a) * r, cz = sz + Math.sin(a) * r;
    b.scatter(cx, cz, 4, 0.5, 2.2).forEach((p) => tryPlace('sheep', p.x, p.z, 100));
  }
  // 2 野猪 340F
  b.scatter(sx, sz, 2, 11, 16).forEach((p) => tryPlace('boar', p.x, p.z, 340));
  // 3~4 野鹿 140F
  const deerA = rng() * 6.28, deerR = 13 + rng() * 4; const dcx = sx + Math.cos(deerA) * deerR, dcz = sz + Math.sin(deerA) * deerR;
  b.scatter(dcx, dcz, 3 + (rng() < 0.6 ? 1 : 0), 0.6, 2.6).forEach((p) => tryPlace('deer', p.x, p.z, 140));
  // 前压副矿
  const fwdA = rng() * 6.28;
  const fx = sx + Math.cos(fwdA) * 17, fz = sz + Math.sin(fwdA) * 17;
  for (let k = 0; k < 3; k++) tryPlace(rng() < 0.7 ? 'gold' : 'stone', Math.round(fx + (rng() - 0.5) * 3), Math.round(fz + (rng() - 0.5) * 3), 500);
  if (opts.waterSide) {
    const shore = b.scatter(sx, sz, 26, 7, 12).filter((p) => b.getT(p.x, p.z) === 4);
    shore.slice(0, 5).forEach((p) => tryPlace('fish', p.x, p.z, 225 + Math.floor(rng() * 4) * 25));
  }
  return { goldA, stoneA };
}

function markStart(b: Builder, x: number, z: number, r: number) {
  b.addStartPad(x, z, r);
  // 清空起点脚下方块内的资源（后加的资源会避让）
  b.d.resources = b.d.resources.filter((res) => Math.hypot(res.x - x, res.z - z) > r * 0.8);
}

function chooseStarts(w: number, h: number, count: number, layout: string): { x: number, z: number }[] {
  const cx = w / 2, cz = h / 2; const pts: { x: number, z: number }[] = [];
  const R = Math.min(w, h) * 0.35;
  if (layout === 'river') {
    // 沿河两岸分布
    const positions: Array<[number, number]> = [[0.24, 0.26], [0.76, 0.74], [0.24, 0.72], [0.76, 0.26], [0.5, 0.2], [0.5, 0.8], [0.16, 0.5], [0.84, 0.5]];
    for (let i = 0; i < count; i++) pts.push({ x: Math.round(w * positions[i][0]), z: Math.round(h * positions[i][1]) });
  } else {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (count === 2 ? 0.4 : 0.2);
      pts.push({ x: Math.round(cx + Math.cos(a) * R * (count === 2 ? 1.15 : 1)), z: Math.round(cz + Math.sin(a) * R * (count === 2 ? 1.15 : 1)) });
    }
  }
  return pts.map((p) => ({ x: Math.max(8, Math.min(w - 9, p.x)), z: Math.max(8, Math.min(h - 9, p.z)) }));
}

/* ============================ 随机地图 ============================ */
export function generateSkirmishMap(mapId: string, w: number, h: number, seed: number, playerCount: number): GameMapData {
  const b = makeBuilder(w, h, seed);
  const { terrain, elev } = b.d;
  const rng = b.rng;
  // 基础起伏
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const n = fbm(b.noise, x * 0.055, z * 0.055, 3);
    const edge = Math.min(x, z, w - 1 - x, h - 1 - z) / Math.min(w, h);
    let e = n < 0.36 ? 0 : n < 0.56 ? 1 : n < 0.7 ? 2 : 3;
    if (edge < 0.08) e = Math.max(e, 1);
    elev[b.idx(x, z)] = e;
    const m = b.noise(x * 0.09 + 9.3, z * 0.09 - 2.1);
    terrain[b.idx(x, z)] = m < 0.22 ? 1 : m > 0.78 ? 2 : 0;
  }
  if (mapId === 'arabia') {
    // 草沙缓坡 + 稀疏林 + 中央金石圣物
    const starts = chooseStarts(w, h, playerCount, 'ring');
    b.d.starts = starts;
    for (const s of starts) markStart(b, s.x, s.z, 7);
    // 中央富矿
    const cx = Math.round(w / 2), cz = Math.round(h / 2);
    b.flat(cx, cz, 7);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; b.d.resources.push({ type: 'gold', x: Math.round(cx + Math.cos(a) * 4), z: Math.round(cz + Math.sin(a) * 4), amount: 800 }); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + 0.5; b.d.resources.push({ type: 'stone', x: Math.round(cx + Math.cos(a) * 2.4), z: Math.round(cz + Math.sin(a) * 2.4), amount: 350 }); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + 0.2; const rx = Math.round(cx + Math.cos(a) * 9.5), rz = Math.round(cz + Math.sin(a) * 9.5); if (!b.d.resources.some((r) => r.x === rx && r.z === rz)) b.d.resources.push({ type: 'relic', x: rx, z: rz, amount: 1 }); }
    // 稀疏树
    for (let k = 0; k < Math.floor(w * h * 0.012); k++) {
      const x = 2 + Math.floor(rng() * (w - 4)), z = 2 + Math.floor(rng() * (h - 4));
      if (starts.some((s) => Math.hypot(s.x - x, s.z - z) < 9)) continue;
      if (b.d.resources.some((r) => r.x === x && r.z === z)) continue;
      if (b.getE(x, z) <= 2) b.d.resources.push({ type: 'tree', x, z, amount: 100 });
    }
    starts.forEach((s, i) => placeResourcesAroundStart(b, s.x, s.z, w, { tight: i >= 4 }));
  } else if (mapId === 'blackforest') {
    // 密林隔咽喉 + 浅池 + 林中隐藏矿空地
    const starts = chooseStarts(w, h, playerCount, 'ring');
    b.d.starts = starts;
    for (const s of starts) markStart(b, s.x, s.z, 6.5);
    // 林带：以起点为圆心的环形密林，留 2~3 条咽喉通道
    const cx = w / 2, cz = h / 2;
    for (let z = 3; z < h - 3; z++) for (let x = 3; x < w - 3; x++) {
      const i = b.idx(x, z);
      const n = fbm(b.noise, x * 0.11 + 31, z * 0.11 - 17, 2);
      const dCenter = Math.hypot(x - cx, z - cz) / Math.min(w, h);
      const dStart = Math.min(...starts.map((s) => Math.hypot(x - s.x, z - s.z)));
      const band = Math.abs(dCenter - 0.26) < 0.05 || Math.abs(dCenter - 0.41) < 0.035;
      const angle = Math.atan2(z - cz, x - cx);
      const gate = Math.abs(Math.sin(angle * 2.5 + 0.6)) < 0.16;
      if (band && !gate && n > 0.25 && dStart > 8) {
        if (!b.d.resources.some((r) => r.x === x && r.z === z)) b.d.resources.push({ type: 'tree', x, z, amount: 100 });
        terrain[i] = 0; elev[i] = Math.min(2, elev[i]);
      }
    }
    // 浅池
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * 6.28 + 0.7; const px = Math.round(cx + Math.cos(a) * w * 0.2), pz = Math.round(cz + Math.sin(a) * h * 0.2);
      b.blob(px, pz, 2.4, (x, z, dd) => { const i = b.idx(x, z); terrain[i] = dd < 1.4 ? 4 : 5; elev[i] = 0; b.d.resources = b.d.resources.filter((r) => !(r.x === x && r.z === z)); });
    }
    // 林中隐藏矿空地（两条对角带）
    const clearings: Array<[number, number]> = [[w * 0.33, h * 0.5], [w * 0.67, h * 0.5], [w * 0.5, h * 0.3], [w * 0.5, h * 0.7]];
    for (let ci = 0; ci < 4; ci++) {
      const [qx, qz] = clearings[ci]; const cx2 = Math.round(qx), cz2 = Math.round(qz);
      b.flat(cx2, cz2, 3);
      for (let z = cz2 - 3; z <= cz2 + 3; z++) for (let x = cx2 - 3; x <= cx2 + 3; x++) b.d.resources = b.d.resources.filter((r) => !(r.x === x && r.z === z));
      for (let i = 0; i < 5; i++) b.d.resources.push({ type: 'gold', x: cx2 - 2 + (i % 3), z: cz2 - 1 + Math.floor(i / 3), amount: 800 });
      for (let i = 0; i < 4; i++) b.d.resources.push({ type: ci % 2 ? 'stone' : 'gold', x: cx2 + 1 - (i % 2), z: cz2 + 2 - Math.floor(i / 2), amount: ci % 2 ? 350 : 800 });
      if (ci === 0) b.d.resources.push({ type: 'relic', x: cx2, z: cz2, amount: 1 });
    }
    // 中央圣物
    b.flat(cx, cz, 4);
    for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 2; x <= cx + 2; x++) b.d.resources = b.d.resources.filter((r) => !(r.x === x && r.z === z));
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.4; b.d.resources.push({ type: 'relic', x: Math.round(cx + Math.cos(a) * 2), z: Math.round(cz + Math.sin(a) * 2), amount: 1 }); }
    starts.forEach((s, i) => placeResourcesAroundStart(b, s.x, s.z, w, { tight: i >= 4 }));
  } else if (mapId === 'river') {
    // 大江斜贯、浅滩渡口、两岸高地、深水鱼群
    const starts = chooseStarts(w, h, playerCount, 'river');
    b.d.starts = starts;
    const ax = 0, az = Math.round(h * 0.78), bx2 = w - 1, bz2 = Math.round(h * 0.22);
    const fords: number[] = [];
    for (let i = 0; i < 3; i++) fords.push(0.2 + i * 0.3 + (rng() - 0.5) * 0.06);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const dseg = distToSeg(x, z, ax, az, bx2, bz2);
      const n = b.noise(x * 0.08, z * 0.08);
      const halfW = 3.6 + n * 1.8;
      const i = b.idx(x, z);
      if (dseg < halfW) {
        const t = ((x - ax) * (bx2 - ax) + (z - az) * (bz2 - az)) / ((bx2 - ax) ** 2 + (bz2 - az) ** 2);
        const isFord = fords.some((f) => Math.abs(t - f) < 0.032);
        terrain[i] = isFord ? 5 : 4; elev[i] = 0;
      } else if (dseg < halfW + 2.2) {
        terrain[i] = 2; elev[i] = 1;
      } else {
        if (elev[i] === 0) elev[i] = 1;
        if (dseg < halfW + 6 && n > 0.45) elev[i] = Math.min(3, elev[i] + 1);
      }
    }
    // 清掉水面资源
    b.d.resources = b.d.resources.filter((r) => terrain[b.idx(r.x, r.z)] < 4);
    for (const s of starts) markStart(b, s.x, s.z, 7);
    for (let k = 0; k < 12; k++) {
      const t = 0.15 + rng() * 0.7; const px = Math.round(ax + (bx2 - ax) * t), pz = Math.round(az + (bz2 - az) * t + (rng() - 0.5) * 3);
      for (let m = 0; m < 3; m++) { const x = px + Math.floor((rng() - 0.5) * 3), z = pz + Math.floor((rng() - 0.5) * 3); if (b.inb(x, z) && terrain[b.idx(x, z)] === 4) b.d.resources.push({ type: 'fish', x, z, amount: 250 }); }
    }
    for (let z = 0; z < h; z += 2) for (let x = 0; x < w; x += 3) {
      const dseg = distToSeg(x, z, ax, az, bx2, bz2);
      if (dseg > 7 && dseg < 14 && rng() < 0.45 && b.getT(x, z) < 4) b.d.resources.push({ type: 'tree', x, z, amount: 100 });
    }
    starts.forEach((s) => placeResourcesAroundStart(b, s.x, s.z, w));
  } else {
    // islands：独立玩家岛 + 中央富矿圣物岛 + 鱼群
    b.rectWater(0, 0, w - 1, h - 1, 4);
    const cx = w / 2, cz = h / 2;
    const starts = chooseStarts(w, h, playerCount, 'ring');
    const R = Math.min(w, h) * 0.35;
    starts.forEach((s, i) => {
      const rad = Math.max(6.5, Math.min(9.5, R * 0.42));
      b.blob(s.x, s.z, rad + 1.3, (x, z, dd) => { const i2 = b.idx(x, z); if (dd < rad) { terrain[i2] = dd > rad - 1.5 ? 2 : (b.noise(x * 0.3, z * 0.3) > 0.6 ? 1 : 0); elev[i2] = dd < rad * 0.55 ? 1 : 0; } else if (dd < rad + 1.2) terrain[i2] = 5; });
      markStart(b, s.x, s.z, Math.min(5.5, rad * 0.7));
      placeResourcesAroundStart(b, s.x, s.z, w, { tight: true });
      // 岛边鱼群
      for (let k = 0; k < 4; k++) { const a = k / 4 * 6.28 + i; const fx = Math.round(s.x + Math.cos(a) * (rad + 2.5)), fz = Math.round(s.z + Math.sin(a) * (rad + 2.5)); if (b.inb(fx, fz) && (terrain[b.idx(fx, fz)] === 4 || terrain[b.idx(fx, fz)] === 5)) b.d.resources.push({ type: 'fish', x: fx, z: fz, amount: 250 }); }
    });
    // 中央富矿圣物岛
    const cRad = Math.max(8, Math.min(11, R * 0.5));
    b.blob(cx, cz, cRad + 1.4, (x, z, dd) => { const i2 = b.idx(x, z); if (dd < cRad) { terrain[i2] = dd > cRad - 1.5 ? 2 : 0; elev[i2] = dd < cRad * 0.5 ? 1 : 0; } else if (dd < cRad + 1.3) terrain[i2] = 5; });
    b.d.resources = b.d.resources.filter((r) => Math.hypot(r.x - cx, r.z - cz) > cRad - 0.5);
    [[-2, -2], [0, -3], [2, -2], [-3, 1], [-2, 2], [2, 1], [3, 2], [0, 3]].forEach(([dx, dz], i) => b.d.resources.push({ type: i % 3 === 2 ? 'stone' : 'gold', x: Math.round(cx + dx), z: Math.round(cz + dz), amount: i % 3 === 2 ? 350 : 800 }));
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; b.d.resources.push({ type: 'relic', x: Math.round(cx + Math.cos(a) * 4.2), z: Math.round(cz + Math.sin(a) * 4.2), amount: 1 }); }
    for (let k = 0; k < 26; k++) { const a = rng() * 6.28, r = cRad + 2 + rng() * 5; const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (b.inb(x, z) && terrain[b.idx(x, z)] === 4) b.d.resources.push({ type: 'fish', x, z, amount: 225 + Math.floor(rng() * 4) * 25 }); }
  }
  return b.d;
}

/* ============================ 战役地形 ============================ */
export function generateCampaignMap(campId: string, seed: number, size = 128): GameMapData {
  const b = makeBuilder(size, size, seed);
  const { terrain, elev, w, h } = b;
  // 基础缓坡
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const n = fbm(b.noise, x * 0.05, z * 0.05, 3); const i = b.idx(x, z);
    elev[i] = n < 0.38 ? 0 : n < 0.6 ? 1 : n < 0.74 ? 2 : 3;
    terrain[i] = b.noise(x * 0.11 + 5, z * 0.11 + 8) < 0.25 ? 1 : 0;
  }
  b.rectWater(0, 0, w - 1, h - 1, 0);
  if (campId === 'saladin') {
    // 阿克海滨：西侧深海 + 礁岛；城 (52,64)；不列颠东门 (96,58)；条顿东北 (94,22)；法兰克东南 (98,100)
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = b.idx(x, z); const coast = 20 + Math.sin(z * 0.09) * 4 + fbm(b.noise, x * 0.08, z * 0.08, 2) * 7;
      if (x < coast) { terrain[i] = x < coast - 6 ? 4 : 5; elev[i] = 0; continue; }
      if (x < coast + 4) { terrain[i] = 2; elev[i] = 0; continue; }
      if (x > 82 && z > 46 && z < 110) elev[i] = Math.min(3, Math.max(1, elev[i] + 1));
      if ((x > 76 && x < 110 && z < 16)) { elev[i] = Math.min(4, elev[i] + 2); terrain[i] = 6; }
      if (x > 110 && z > 40 && z < 80) { elev[i] = Math.min(4, elev[i] + 1); }
    }
    // 东南海湾
    b.blob(118, 112, 25, (x, z, dd) => { if (dd < 22) { terrain[b.idx(x, z)] = dd < 15 ? 4 : 5; elev[b.idx(x, z)] = 0; } });
    // 西礁岛（无资源）
    b.blob(9, 44, 5.2, (x, z, dd) => { const i = b.idx(x, z); if (dd < 3.2) { terrain[i] = 2; elev[i] = 1; } else if (dd < 5) { terrain[i] = 5; elev[i] = 0; } });
    b.blob(7, 90, 4, (x, z, dd) => { const i = b.idx(x, z); if (dd < 2.6) { terrain[i] = 6; elev[i] = 2; } else if (dd < 4.2) { terrain[i] = 5; elev[i] = 0; } });
    // 阿克城平地
    b.flat(56, 66, 24);
    // 通道
    for (let z = 0; z < h; z++) for (let x = 30; x < w; x++) {
      const d1 = distToSeg(x, z, 66, 66, 94, 58), d2 = distToSeg(x, z, 66, 60, 92, 24), d3 = distToSeg(x, z, 66, 72, 94, 98);
      if (Math.min(d1, d2, d3) < 2.2) { const i = b.idx(x, z); terrain[i] = 1; elev[i] = Math.min(elev[i], 1); }
    }
    b.d.starts = [{ x: 56, z: 66 }];
    // 城内稀缺金石
    [[40, 54], [41, 55], [42, 54], [40, 76], [41, 77], [64, 52], [65, 52], [42, 66], [42, 67]].forEach(([x, z], k) => b.d.resources.push({ type: k < 6 ? 'gold' : 'stone', x, z, amount: k < 6 ? 600 : 300 }));
    b.d.resources.push({ type: 'relic', x: 70, z: 80, amount: 1 });
    // 城内/城外树丛
    for (let k = 0; k < 160; k++) {
      const x = 26 + Math.floor(b.rng() * 86), z = 8 + Math.floor(b.rng() * 112), i = b.idx(x, z);
      if (terrain[i] >= 4 || elev[i] > 1) continue;
      if (Math.hypot(x - 56, z - 66) < 20) continue;
      if (Math.hypot(x - 94, z - 58) < 11 || Math.hypot(x - 92, z - 24) < 11 || Math.hypot(x - 96, z - 98) < 11) continue;
      if (b.d.resources.some((r) => r.x === x && r.z === z)) continue;
      b.d.resources.push({ type: 'tree', x, z, amount: 100 });
    }
    // 海域鱼群
    for (let k = 0; k < 60; k++) { const x = 2 + Math.floor(b.rng() * 18), z = 4 + Math.floor(b.rng() * (h - 8)); if (terrain[b.idx(x, z)] === 4) b.d.resources.push({ type: 'fish', x, z, amount: 250 }); }
  } else if (campId === 'jadwiga') {
    // 东北弯河石桥；城 (52,64)；西南波兰 (22,104)；北/西北条顿大营；东郊逃兵与吉塞拉；东北林圣物
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = b.idx(x, z);
      const dRiver = distToSeg(x, z, 62, 0, 70, 40) * 0 + Math.abs(Math.hypot(x - 92, z - 16) - 26) * 0.55;
      // 用一条弧线代替：从 (58,-4) 到 (96,34) 再到 (128,10)
      const dR = Math.min(distToSeg(x, z, 56, -2, 88, 38), distToSeg(x, z, 88, 38, 132, 18));
      if (dR < 3.4 + Math.sin(x * 0.12) * 0.8) { terrain[i] = 4; elev[i] = 0; }
      else if (dR < 5.4) { terrain[i] = 2; elev[i] = 0; }
      else if (Math.hypot(x - 92, z - 12) < 12) elev[i] = Math.min(3, elev[i] + 1);
    }
    // 石桥（浅滩可通）
    for (let z = 26; z <= 44; z++) for (let x = 84; x <= 93; x++) {
      if (distToSeg(x, z, 56, -2, 88, 38) < 6 || distToSeg(x, z, 88, 38, 132, 18) < 6) { const i = b.idx(x, z); if (terrain[i] === 4 || terrain[i] === 5) terrain[i] = 5; }
    }
    // 城平地
    b.flat(52, 66, 24);
    // 道路
    for (let z = 0; z < h; z++) for (let x = 8; x < w - 8; x++) {
      const d1 = distToSeg(x, z, 26, 102, 46, 78), d2 = distToSeg(x, z, 46, 58, 54, 12), d3 = distToSeg(x, z, 58, 60, 96, 52), d4 = distToSeg(x, z, 92, 36, 60, 14);
      if (Math.min(d1, d2, d3, d4) < 2) { const i = b.idx(x, z); if (terrain[i] < 4) { terrain[i] = 1; elev[i] = Math.min(1, elev[i]); } }
    }
    for (let z = 0; z < h; z++) { const x = 88; const i = b.idx(x, z); if (terrain[i] > 5) terrain[i] = 1; }
    b.d.starts = [{ x: 22, z: 104 }];
    b.d.resources.push({ type: 'relic', x: 110, z: 22, amount: 1 });
    for (let k = 0; k < 220; k++) { const x = 6 + Math.floor(b.rng() * (w - 12)), z = 4 + Math.floor(b.rng() * (h - 8)), i = b.idx(x, z); if (terrain[i] >= 4 || elev[i] > 1) continue; if (Math.hypot(x - 52, z - 64) < 22 || Math.hypot(x - 22, z - 104) < 10) continue; if (b.d.resources.some((r) => r.x === x && r.z === z)) continue; b.d.resources.push({ type: 'tree', x, z, amount: 100 }); }
    // 东北林圣物周边树
    for (let k = 0; k < 40; k++) { const x = 100 + Math.floor(b.rng() * 22), z = 8 + Math.floor(b.rng() * 30); if (Math.hypot(x - 110, z - 22) < 4) continue; if (terrain[b.idx(x, z)] < 4 && !b.d.resources.some((r) => r.x === x && r.z === z)) b.d.resources.push({ type: 'tree', x, z, amount: 100 }); }
  } else if (campId === 'leloi') {
    // 中西部绝壁山顶寨 (50,58) 3~4 级；三面谷地明营；东路走廊 z≈60 至东端撤离区 (116,60)
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = b.idx(x, z); const d = Math.hypot((x - 50) * 0.95, (z - 58) * 1.0);
      if (d < 13) { elev[i] = d < 7 ? 4 : 3; terrain[i] = d < 7 ? 0 : (b.noise(x * 0.2, z * 0.2) > 0.5 ? 0 : 1); }
      else if (d < 17) { elev[i] = 2; terrain[i] = 1; }
      else { elev[i] = 1 + (b.noise(x * 0.07, z * 0.07) > 0.62 ? 1 : 0); }
    }
    // 南坡窄道 & 东坡窄道
    for (let z = 68; z <= 86; z++) for (let x = 46; x <= 54; x++) { const i = b.idx(x, z); const k = Math.abs(x - 50); if (k < 2 + (z - 70) * 0.08) { elev[i] = Math.max(0, Math.min(3, Math.round(3 - (z - 66) / 6))); terrain[i] = 1; } }
    for (let x = 58; x <= 76; x++) for (let z = 56; z <= 64; z++) { const i = b.idx(x, z); const k = Math.abs(z - 60); if (k < 2 + (x - 60) * 0.06) { elev[i] = Math.max(1, Math.round(3 - (x - 58) / 7)); terrain[i] = 1; } }
    // 东路走廊
    for (let x = 70; x < 124; x++) for (let z = 54; z <= 68; z++) { const i = b.idx(x, z); const k = Math.abs(z - 60); if (k < 3.2) { elev[i] = 1; terrain[i] = 1; } }
    // 谷地明军营地
    [[36, 92], [70, 94], [38, 24], [72, 22], [88, 60]].forEach(([x, z]) => b.flat(x, z, 5));
    b.d.starts = [{ x: 50, z: 58 }];
    for (let k = 0; k < 260; k++) { const x = 4 + Math.floor(b.rng() * (w - 8)), z = 4 + Math.floor(b.rng() * (h - 8)); const d = Math.hypot(x - 50, z - 58); if (d < 18 || Math.abs(z - 60) < 5) continue; if (terrain[b.idx(x, z)] >= 4 || elev[b.idx(x, z)] > 2) continue; if (b.d.resources.some((r) => r.x === x && r.z === z)) continue; b.d.resources.push({ type: 'tree', x, z, amount: 100 }); }
  } else {
    // diaoyu：三江孤峰 (52,62) 3~4 级；北岸蒙古大营；东南古寺；西岸市场；江面可通船
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = b.idx(x, z);
      const dm = Math.hypot((x - 52) * 0.92, (z - 62) * 1.0);
      if (dm < 16) { elev[i] = dm < 8 ? 4 : 3; terrain[i] = dm < 8 ? 0 : (b.noise(x * 0.2, z * 0.2) > 0.45 ? 0 : 1); }
      else if (dm < 20) { elev[i] = 2; terrain[i] = 2; }
      else { elev[i] = 1; terrain[i] = b.noise(x * 0.08 + 3, z * 0.08) > 0.55 ? 1 : 0; }
    }
    // 环绕江水
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = b.idx(x, z); const dm = Math.hypot((x - 52) * 0.92, (z - 62) * 1.0);
      if (dm > 23 && dm < 31) { terrain[i] = 4; elev[i] = 0; }
      else if (dm >= 31 && dm < 34) { terrain[i] = 5; elev[i] = 0; }
    }
    // 东北窄脊连北岸 (52,62)->(74,38)->(82,28)
    for (let t = 0; t <= 1; t += 0.004) {
      const ax = 52 + (82 - 52) * t, az = 62 + (28 - 62) * t;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = Math.round(ax + dx), z = Math.round(az + dz); if (!b.inb(x, z)) continue; const i = b.idx(x, z);
        if (Math.hypot(x - 52, z - 62) < 30 && terrain[i] >= 4) { terrain[i] = 1; elev[i] = Math.max(1, Math.round((1 - t) * 4)); }
      }
    }
    // 江面连通：确保环形江与外部水路连通
    for (let z = 0; z < 34; z++) for (let x = 78; x <= 90; x++) { const i = b.idx(x, z); if (terrain[i] >= 4 || elev[i] <= 1) { terrain[i] = 4; elev[i] = 0; } }
    for (let z = 90; z < h; z++) for (let x = 78; x <= 90; x++) { const i = b.idx(x, z); terrain[i] = 4; elev[i] = 0; }
    // 北岸营地平地 (84,24)/(84,44)，东南古寺 (92,92)，西岸市场 (24,64)
    [[84, 22, 6], [86, 44, 6], [24, 64, 5], [92, 94, 5], [30, 84, 4]].forEach(([x, z, r]) => b.flat(x, z, r));
    // 水军码头位置西南江岸 (30,84)附近
    b.flat(30, 84, 4);
    b.d.starts = [{ x: 52, z: 62 }];
    for (let k = 0; k < 120; k++) { const x = 6 + Math.floor(b.rng() * (w - 12)), z = 6 + Math.floor(b.rng() * (h - 12)), i = b.idx(x, z); if (terrain[i] >= 4 || elev[i] > 2) continue; const dm = Math.hypot((x - 52) * 0.92, (z - 62)); if (dm < 21) continue; if (b.d.resources.some((r) => r.x === x && r.z === z)) continue; b.d.resources.push({ type: 'tree', x, z, amount: 100 }); }
  }
  return b.d;
}

export const MAP_SIZES = [96, 128, 160] as const;
export function mapSizeLabel(n: number): string { return n === 96 ? '96 小' : n === 128 ? '128 中' : '160 大'; }