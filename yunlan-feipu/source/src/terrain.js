import * as THREE from 'three';

export const WORLD = {
  minX: -36,
  maxX: 36,
  minZ: -33,
  maxZ: 33,
  width: 73,
  depth: 67,
};

export const WATER = {
  up: 21.45,
  main: 3.55,
  low: -0.45,
};

const VALLEY_BED = 21;

function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hashInt(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + 20261217;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hashInt(ix, iz);
  const b = hashInt(ix + 1, iz);
  const c = hashInt(ix, iz + 1);
  const d = hashInt(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let sum = 0;
  let norm = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq + i * 17.31, z * freq - i * 9.17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridgedFbm(x, z, octaves = 4) {
  let sum = 0;
  let norm = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise(x * freq + i * 11.7, z * freq + i * 23.4);
    sum += (1 - Math.abs(n * 2 - 1)) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

const PEAKS = [
  { x: -16.5, z: -9, a: 28.5, rx: 9.6, rz: 9.4, p: 1.65 },
  { x: -28, z: -18, a: 12.0, rx: 7.6, rz: 7.4, p: 1.7 },
  { x: -25, z: 10.5, a: 9.2, rx: 8.8, rz: 8.0, p: 1.7 },
  { x: 17, z: -10, a: 25.5, rx: 9.2, rz: 9.0, p: 1.65 },
  { x: 29, z: -18, a: 11.5, rx: 7.2, rz: 7.0, p: 1.7 },
  { x: 25, z: 11, a: 9.8, rx: 8.6, rz: 8.0, p: 1.7 },
  { x: -1.5, z: -26, a: 21.0, rx: 8.8, rz: 7.5, p: 1.6 },
  { x: -13.5, z: -28, a: 12.5, rx: 6.6, rz: 6.0, p: 1.7 },
  { x: 11.5, z: -28, a: 13.0, rx: 6.8, rz: 6.2, p: 1.7 },
  { x: -5.8, z: -11.5, a: 15.5, rx: 5.0, rz: 5.2, p: 1.8 },
  { x: 12.8, z: -11.5, a: 14.5, rx: 5.0, rz: 5.2, p: 1.8 },
];

export function valleyCenter(z) {
  const upstream = 1 - smoothstep(-15, -8, z);
  return 4 + 1.5 * Math.sin((z + 8) * 0.21) * upstream;
}

export function valleyWidth(z) {
  return 2.45 + 0.85 * smoothstep(-16, -9, z);
}

function rawHeight(x, z) {
  const base = 4 + (fbm(x * 0.085 + 1.7, z * 0.085 - 4.1, 3) - 0.5) * 1.8;
  let maxPeak = 0;
  let sumPeak = 0;
  for (const p of PEAKS) {
    const dx = (x - p.x) / p.rx;
    const dz = (z - p.z) / p.rz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 2.05) continue;
    const value = p.a * Math.exp(-Math.pow(d, p.p));
    if (value > maxPeak) maxPeak = value;
    sumPeak += value;
  }
  const peaks = maxPeak + (sumPeak - maxPeak) * 0.2;
  const cragMask = smoothstep(4, 18, peaks);
  const crag = (ridgedFbm(x * 0.14 + 5.3, z * 0.14 - 2.7) - 0.46) * 4.8 * cragMask;
  const micro = (fbm(x * 0.35 + 8.11, z * 0.35 - 3.7, 2) - 0.5) * 1.0;
  return base + peaks + crag + micro;
}

function poolNoise(x, z, a, b) {
  return (valueNoise(x * 0.47 + a, z * 0.47 + b) - 0.5) * 0.085;
}

export function inMainPool(x, z) {
  if (z > 12) return false;
  const dx = (x - 4) / 10.3;
  const dz = (z - 3.2) / 10.5;
  return dx * dx + dz * dz + poolNoise(x, z, 21.3, -7.1) < 0.985;
}

export function inLowPool(x, z) {
  if (x >= 1 && x <= 7 && z === 15) return true;
  if (z < 15) return false;
  const dx = (x - 4) / 10.2;
  const dz = (z - 20.5) / 5.3;
  return dx * dx + dz * dz + poolNoise(x, z, -14.2, 8.6) < 0.985;
}

export function isRiverCell(x, z, height) {
  if (z < -28 || z > -8) return false;
  if (height !== VALLEY_BED) return false;
  return Math.abs(x - valleyCenter(z)) <= valleyWidth(z) + 0.02;
}

function snowLineAt(x, z) {
  return 23.3 + (fbm(x * 0.15 - 4.2, z * 0.15 + 11.6, 3) - 0.5) * 3.0;
}

function makePalette(hexes) {
  return hexes.map((hex) => new THREE.Color(hex));
}

function pick(palette, n) {
  const i = Math.max(0, Math.min(palette.length - 1, Math.floor(n * palette.length)));
  return palette[i];
}

const TOP_PALETTE = {
  snow: makePalette(['#f8fbff', '#edf4fa', '#ffffff', '#e7f0f7']),
  wet: makePalette(['#3e5b57', '#46645d', '#365450']),
  shore: makePalette(['#8d8468', '#7b8560', '#728a56', '#978b70', '#70825c']),
  riverbed: makePalette(['#3f615c', '#496b62', '#355751']),
  grassLow: makePalette(['#5a9246', '#6aa052', '#4f8345', '#79aa5c', '#61964d']),
  grassMid: makePalette(['#4b8248', '#5b9350', '#42724a', '#699c58', '#4f8350']),
  mossValley: makePalette(['#56874d', '#659457', '#497a4e', '#71965a', '#5b8a52']),
  rock: makePalette(['#807b74', '#8d877f', '#747473', '#696c6e', '#979089', '#7b7773']),
  rockHigh: makePalette(['#8d8a85', '#9b958e', '#7d8082', '#88847f', '#a29a90']),
  lichen: makePalette(['#70825f', '#7d8b66', '#657c5e']),
};

const SNOW_SIDE = makePalette(['#e2ecf4', '#ebf2f8', '#d8e5f0', '#f0f5fa']);
const ROCK_BANDS = makePalette(['#585a60', '#676362', '#726d6b', '#837a72', '#68666a', '#8b8177', '#5f5f64', '#7b7572', '#8f8379']);
const UNDER_BANDS = makePalette(['#373540', '#413d48', '#4a434e', '#3d3a46', '#50474f', '#443e4a']);
const BOULDER_ROCK = makePalette(['#756f6b', '#807871', '#696b6d', '#8a8178', '#73706d']);
const BOULDER_MOSS = makePalette(['#688c52', '#5b804e', '#76975b']);

function topColor(x, z, h) {
  const n1 = valueNoise(x * 0.37 + 17.3, z * 0.37 - 9.1);
  const n2 = fbm(x * 0.15 - 4.2, z * 0.15 + 11.6, 3);
  const n3 = valueNoise(x * 0.61 + 3.7, z * 0.61 + 14.2);
  const variance = 0.93 + hashInt(x * 3 + 1, z * 5 + 2) * 0.14;

  let base;
  if (h <= -1) {
    base = pick(TOP_PALETTE.wet, n1);
  } else {
    const xc = valleyCenter(z);
    const vw = valleyWidth(z);
    const nearValley = z <= -7 && z >= -29;
    const basin = z >= -7 && z <= 27 && Math.hypot((x - 4) / 15.5, (z - 4) / 14.5) < 1.0;
    const snowLine = snowLineAt(x, z);

    if (nearValley && Math.abs(x - xc) <= vw + 6.5 && h <= VALLEY_BED + 2) {
      if (h === VALLEY_BED && Math.abs(x - xc) <= vw + 0.4) base = pick(TOP_PALETTE.riverbed, n1);
      else if (h <= VALLEY_BED + 1 || n1 < 0.62) base = pick(TOP_PALETTE.mossValley, n2);
      else base = pick(TOP_PALETTE.rock, n3);
    } else if (basin && h <= 4) {
      base = pick(TOP_PALETTE.shore, n1);
    } else if (h >= snowLine) {
      base = pick(TOP_PALETTE.snow, n1);
    } else if (h >= 21) {
      base = n1 < 0.22 ? pick(TOP_PALETTE.lichen, n2) : pick(TOP_PALETTE.rockHigh, n3);
    } else if (h >= 17) {
      base = n1 < 0.42 ? pick(TOP_PALETTE.lichen, n2) : pick(TOP_PALETTE.rock, n3);
    } else if (h >= 12) {
      base = n1 < 0.68 ? pick(TOP_PALETTE.grassMid, n2) : pick(TOP_PALETTE.rock, n3);
    } else if (h >= 6) {
      base = pick(TOP_PALETTE.grassMid, n2);
    } else {
      base = pick(TOP_PALETTE.grassLow, n2);
    }
  }
  return base.clone().multiplyScalar(variance);
}

function sideColor(x, z, level, topH) {
  if (level <= -2) {
    const wobble = valueNoise(x * 0.2 + 3.1, z * 0.2 - 6.4);
    const idx = Math.floor(Math.abs(level + 80 + wobble * 2.2) / 1.8) % UNDER_BANDS.length;
    const variation = 0.84 + hashInt(x * 3 + 70, level * 11 + 80) * 0.26;
    return UNDER_BANDS[idx].clone().multiplyScalar(variation);
  }
  const snowLine = snowLineAt(x, z);
  if (topH >= snowLine - 0.25) {
    const capDepth = topH >= snowLine + 3 ? 2 : 1;
    if (level >= topH - capDepth) {
      const n = valueNoise(x * 0.41 + 12.7, z * 0.41 + level * 0.53);
      return SNOW_SIDE[Math.floor(n * SNOW_SIDE.length) % SNOW_SIDE.length].clone().multiplyScalar(0.94 + n * 0.1);
    }
  }
  const warp = valueNoise(x * 0.17 + 3.3, z * 0.17 - 8.1) * 1.7;
  const band = Math.floor((level + warp + 60) / 2.6);
  let idx = ((band % ROCK_BANDS.length) + ROCK_BANDS.length) % ROCK_BANDS.length;
  if (valueNoise(x * 0.43 + 9.2, z * 0.43 + level * 0.7) > 0.83) {
    idx = (idx + 1) % ROCK_BANDS.length;
  }
  const variation = 0.88 + valueNoise(x * 0.5 + 12.1, z * 0.5 + level * 0.9) * 0.22;
  return ROCK_BANDS[idx].clone().multiplyScalar(variation);
}

export function buildTerrain(voxelTexture) {
  const { minX, maxX, minZ, maxZ, width: W, depth: D } = WORLD;
  const heights = new Int16Array(W * D);
  const minLevels = new Int16Array(W * D);
  const inside = new Uint8Array(W * D);

  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = (z - minZ) * W + (x - minX);
      const r = Math.sqrt(Math.pow(x / 35.4, 2) + Math.pow((z + 0.8) / 32.1, 2));
      const angle = Math.atan2(z + 0.8, x);
      const edgeNoise =
        (fbm(x * 0.075 + 11.7, z * 0.075 - 6.4, 3) - 0.5) * 0.18 +
        Math.sin(angle * 3 + 1.1) * 0.05 +
        Math.sin(angle * 5 - 0.6) * 0.03 +
        Math.sin(angle * 2 - 2.0) * 0.025;
      if (r + edgeNoise >= 1.0) continue;
      inside[idx] = 1;

      let h = rawHeight(x, z);

      if (z <= -8 && z >= -29) {
        const xc = valleyCenter(z);
        const vw = valleyWidth(z);
        const d = Math.abs(x - xc);
        const t = 1 - smoothstep(vw + 0.35, vw + 2.6, d);
        if (t > 0) h = h * (1 - t) + VALLEY_BED * t;
      }

      if (z >= -7 && z <= 14) {
        const d = Math.hypot((x - 4) / 12.4, (z - 3.4) / 11.7);
        const t = 1 - smoothstep(0.975, 1.06, d);
        if (t > 0) {
          const target = 2 + (valueNoise(x * 0.31 + 5.1, z * 0.31 + 9.7) > 0.42 ? 1 : 0);
          h = h * (1 - t) + target * t;
        }
      }

      if ((z === 13 || z === 14) && x >= -9 && x <= 17 && !(x >= 1 && x <= 7)) {
        const dRim = Math.hypot((x - 4) / 12.4, (z - 13.4) / 11.7);
        if (dRim < 1.08) {
          const rimH = 4.6 + Math.floor(valueNoise(x * 0.37 - 2.2, z * 0.37 + 6.6) * 1.7);
          h = Math.max(h, rimH);
        }
      }

      if (z >= 15 && z <= 27) {
        const d = Math.hypot((x - 4) / 11.8, (z - 20.5) / 6.2);
        const t = 1 - smoothstep(0.97, 1.06, d);
        if (t > 0) {
          const target = -2 + (valueNoise(x * 0.41 + 15.3, z * 0.41 - 4.2) > 0.43 ? 1 : 0);
          h = h * (1 - t) + target * t;
        }
      }

      if (z >= 13 && z <= 14 && x >= 1 && x <= 7) h = -1;

      const edgeDrop =
        smoothstep(0.86, 1.0, r + edgeNoise) * (1.2 + valueNoise(x * 0.21 + 7.3, z * 0.21 - 2.9) * 2.8);
      h -= edgeDrop;

      h = Math.round(h);

      if (z >= -7 && z <= 12) {
        const d = Math.hypot((x - 4) / 10.3, (z - 3.2) / 10.5);
        if (d < 1.03) h = Math.min(h, 3);
      }
      if (z >= 15 && z <= 26) {
        const d = Math.hypot((x - 4) / 10.2, (z - 20.5) / 5.3);
        if (d < 1.03) h = Math.min(h, -1);
      }

      h = Math.max(-2, Math.min(37, h));
      heights[idx] = h;

      const edge = Math.max(0, 1 - r);
      const edgeF = smoothstep(0, 0.5, edge);
      const depth = 1 + Math.floor(edgeF * (3.0 + 2.6 * fbm(x * 0.14 + 40.2, z * 0.14 - 22.8, 3)));
      minLevels[idx] = -3 - depth;
    }
  }

  const items = [];
  const exposedAt = (nx, nz, level) => {
    if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) return true;
    const ni = (nz - minZ) * W + (nx - minX);
    if (!inside[ni]) return true;
    return level > heights[ni] - 1 || level < minLevels[ni];
  };

  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = (z - minZ) * W + (x - minX);
      if (!inside[idx]) continue;
      const topLevel = heights[idx] - 1;
      const bottomLevel = minLevels[idx];
      for (let level = bottomLevel; level <= topLevel; level++) {
        let exposed = level === topLevel || level === bottomLevel;
        if (!exposed) {
          exposed =
            exposedAt(x - 1, z, level) ||
            exposedAt(x + 1, z, level) ||
            exposedAt(x, z - 1, level) ||
            exposedAt(x, z + 1, level);
        }
        if (!exposed) continue;
        const color = level === topLevel ? topColor(x, z, heights[idx]) : sideColor(x, z, level, heights[idx]);
        items.push({ x, y: level + 0.5, z, sx: 1, sy: 1, sz: 1, color });
      }
    }
  }

  const shellCount = items.length;

  const boulders = [
    [-3.2, 3.85, 2.4, 1.45, 1.2, 1.35],
    [10.4, 3.9, 3.6, 1.3, 1.2, 1.2],
    [-0.8, 3.55, 10.2, 1.25, 1.0, 1.2],
    [9.8, 3.55, -3.3, 1.15, 1.1, 1.15],
    [-4.6, 3.4, 7.4, 1.0, 0.9, 1.0],
  ];
  boulders.forEach(([bx, by, bz, sx, sy, sz], i) => {
    items.push({
      x: bx,
      y: by,
      z: bz,
      sx,
      sy,
      sz,
      color: BOULDER_ROCK[i % BOULDER_ROCK.length].clone().multiplyScalar(0.92 + (i % 3) * 0.06),
    });
    items.push({
      x: bx,
      y: by + sy * 0.5 + 0.14,
      z: bz,
      sx: sx * 0.76,
      sy: 0.36,
      sz: sz * 0.74,
      color: BOULDER_MOSS[i % BOULDER_MOSS.length].clone(),
    });
  });

  const material = new THREE.MeshStandardMaterial({
    map: voxelTexture,
    roughness: 0.94,
    metalness: 0,
  });

  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, items.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, it.color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = 'terrain';

  const indexAt = (x, z) => {
    const ix = Math.round(x) - minX;
    const iz = Math.round(z) - minZ;
    if (ix < 0 || ix >= W || iz < 0 || iz >= D) return -1;
    return iz * W + ix;
  };

  const heightAt = (x, z, fallback = null) => {
    const idx = indexAt(x, z);
    if (idx < 0 || !inside[idx]) return fallback;
    return heights[idx];
  };

  const isInside = (x, z) => {
    const idx = indexAt(x, z);
    return idx >= 0 && inside[idx] === 1;
  };

  return {
    mesh,
    count: items.length,
    shellCount,
    heightAt,
    isInside,
    minLevelAt: (x, z) => {
      const idx = indexAt(x, z);
      return idx >= 0 && inside[idx] ? minLevels[idx] : 0;
    },
  };
}