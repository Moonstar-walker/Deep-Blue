import * as THREE from 'three';
import { inMainPool, inLowPool, valleyCenter, valleyWidth } from './terrain.js';

function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + 918273;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

const PALETTE = {
  pine: ['#1c5045', '#245f4d', '#2b6c53', '#347a59', '#3f8862', '#4a956a'].map((c) => new THREE.Color(c)),
  gold: ['#c47429', '#d7892d', '#e39a34', '#e9a940', '#efb94e', '#f4c760'].map((c) => new THREE.Color(c)),
  maple: ['#a8432a', '#b84d2c', '#c95a2e', '#d66c34', '#df7e3c', '#e58f49'].map((c) => new THREE.Color(c)),
  bark: ['#564030', '#614836', '#4a372b'].map((c) => new THREE.Color(c)),
  barkWarm: ['#674836', '#73523c', '#5c4031'].map((c) => new THREE.Color(c)),
  shrubGreen: ['#4c7a44', '#5d8c4d', '#6e9c57', '#3e6c49'].map((c) => new THREE.Color(c)),
  shrubGold: ['#c78631', '#d59a3a', '#b86a2d', '#e0a849'].map((c) => new THREE.Color(c)),
  shrubPink: ['#cf7883', '#e19a98', '#c46779', '#e8ada3'].map((c) => new THREE.Color(c)),
  vine: ['#3d714b', '#4a8255', '#356547'].map((c) => new THREE.Color(c)),
};

function pickColor(palette, rng) {
  return palette[Math.floor(rng() * palette.length) % palette.length];
}

export function buildNature(terrain, voxelTexture) {
  const rng = mulberry32(20261217);
  const foliage = [];
  const trunks = [];
  const placed = [];

  const addFoliage = (x, y, z, color, sx = 0.96, sy = sx, sz = sx, ry = 0) => {
    foliage.push({
      x,
      y,
      z,
      sx,
      sy,
      sz,
      ry,
      color: color.clone().multiplyScalar(0.93 + rng() * 0.14),
    });
  };

  const addTrunk = (x, y, z, color, width = 0.56, height = 1.02) => {
    trunks.push({
      x,
      y,
      z,
      sx: width,
      sy: height,
      sz: width,
      ry: (rng() - 0.5) * 0.16,
      color: color.clone().multiplyScalar(0.92 + rng() * 0.14),
    });
  };

  const blocked = (x, z) => {
    if (inMainPool(x, z) || inLowPool(x, z)) return true;
    if (x >= -2 && x <= 10 && z >= -7 && z <= 24) return true;
    if (z <= -7 && z >= -29) {
      const xc = valleyCenter(z);
      const vw = valleyWidth(z);
      if (Math.abs(x - xc) < vw + 1.6) return true;
    }
    return false;
  };

  const treeSpot = (x, z, type) => {
    const h = terrain.heightAt(x, z);
    if (h === null || h < 4 || h > 19) return null;
    if (blocked(x, z)) return null;
    const neighbors = [
      terrain.heightAt(x + 1, z),
      terrain.heightAt(x - 1, z),
      terrain.heightAt(x, z + 1),
      terrain.heightAt(x, z - 1),
    ];
    if (neighbors.some((v) => v === null)) return null;
    const slope = Math.max(...neighbors.map((v) => Math.abs(v - h)));
    if (slope > (type === 'pine' ? 3 : 2)) return null;
    return { h, slope };
  };

  const farEnough = (x, z, minDist) => {
    const d2 = minDist * minDist;
    for (const p of placed) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < d2) return false;
    }
    return true;
  };

  const addPine = (x, h, z) => {
    const trunkH = 3 + (rng() < 0.58 ? 1 : 0) + (rng() < 0.14 ? 1 : 0);
    const treeH = h + trunkH + 2;
    if (treeH > 25 || terrain.heightAt(x, z + 2, 0) > h + 3) return;

    const bark = pickColor(PALETTE.bark, rng);
    for (let i = 0; i < trunkH; i++) addTrunk(x, h + i + 0.5, z, bark);

    const tiers = [
      { k: trunkH - 2, kind: 'full', c0: 0, c1: 2 },
      { k: trunkH - 1, kind: 'plus', c0: 1, c1: 3 },
      { k: trunkH, kind: 'full', c0: 2, c1: 4 },
      { k: trunkH + 1, kind: 'plus', c0: 3, c1: 5 },
      { k: trunkH + 2, kind: 'single', c0: 4, c1: 5 },
    ];

    for (const tier of tiers) {
      const baseY = h + tier.k + 0.5;
      const ci = tier.c0 + Math.floor(rng() * (tier.c1 - tier.c0 + 1));
      const color = PALETTE.pine[ci];
      if (tier.kind === 'single') {
        addFoliage(x + (rng() - 0.5) * 0.06, baseY, z + (rng() - 0.5) * 0.06, color, 0.86);
      } else if (tier.kind === 'plus') {
        for (const [dx, dz] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          addFoliage(
            x + dx + (rng() - 0.5) * 0.08,
            baseY + (rng() - 0.5) * 0.05,
            z + dz + (rng() - 0.5) * 0.08,
            color,
            0.94,
            0.94,
            0.94,
            (rng() - 0.5) * 0.12,
          );
        }
      } else {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            addFoliage(
              x + dx + (rng() - 0.5) * 0.08,
              baseY + (rng() - 0.5) * 0.05,
              z + dz + (rng() - 0.5) * 0.08,
              color,
              0.95,
              0.95,
              0.95,
              (rng() - 0.5) * 0.12,
            );
          }
        }
      }
    }
  };

  const addBroadleaf = (x, h, z, kind) => {
    const isMaple = kind === 'maple';
    const palette = isMaple ? PALETTE.maple : PALETTE.gold;
    const trunkH = 2 + (rng() < 0.65 ? 1 : 0);
    const treeH = h + trunkH + 2;
    if (treeH > 25 || terrain.heightAt(x, z + 2, 0) > h + 3) return;

    const bark = pickColor(isMaple ? PALETTE.bark : PALETTE.barkWarm, rng);
    for (let i = 0; i < trunkH; i++) addTrunk(x, h + i + 0.5, z, bark, 0.58, 1.02);

    const layers = [
      { k: trunkH - 1, kind: 'plus', ci: [0, 2] },
      { k: trunkH, kind: 'full', ci: [1, 4] },
      { k: trunkH + 1, kind: 'plus', ci: [2, 5] },
      { k: trunkH + 2, kind: 'single', ci: [4, 5] },
    ];
    for (const layer of layers) {
      const baseY = h + layer.k + 0.5;
      const color = palette[layer.ci[0] + Math.floor(rng() * (layer.ci[1] - layer.ci[0] + 1))];
      if (layer.kind === 'single') {
        addFoliage(x, baseY, z, color, 0.86);
      } else if (layer.kind === 'plus') {
        for (const [dx, dz] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          addFoliage(
            x + dx + (rng() - 0.5) * 0.09,
            baseY + (rng() - 0.5) * 0.06,
            z + dz + (rng() - 0.5) * 0.09,
            color,
            0.96,
            0.96,
            0.96,
            (rng() - 0.5) * 0.1,
          );
        }
      } else {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            if (Math.abs(dx) === 1 && Math.abs(dz) === 1 && rng() < 0.25) continue;
            addFoliage(
              x + dx + (rng() - 0.5) * 0.09,
              baseY + (rng() - 0.5) * 0.06,
              z + dz + (rng() - 0.5) * 0.09,
              color,
              0.97,
              0.97,
              0.97,
              (rng() - 0.5) * 0.1,
            );
          }
        }
      }
    }
  };

  const placeTree = (x, z, type, minDist = 2.2) => {
    if (!farEnough(x, z, minDist)) return false;
    const spot = treeSpot(x, z, type);
    if (!spot) return false;
    if (type === 'pine') addPine(x, spot.h, z);
    else addBroadleaf(x, spot.h, z, type);
    placed.push({ x, z, type });
    return true;
  };

  const heroes = [
    [-6, 2, 'gold'],
    [13, 3, 'gold'],
    [-8, 8, 'pine'],
    [15, 8, 'gold'],
    [-6, 14, 'pine'],
    [14, 14, 'gold'],
    [-9, -1, 'pine'],
    [18, 0, 'pine'],
    [-5, 20, 'gold'],
    [13, 21, 'pine'],
    [-11, 14, 'gold'],
    [16, 18, 'gold'],
    [19, 9, 'pine'],
    [-7, -7, 'pine'],
  ];
  for (const [x, z, type] of heroes) placeTree(x, z, type, 1.9);

  const MAX_TREES = 94;
  let attempts = 0;
  while (placed.length < MAX_TREES && attempts < 8000) {
    attempts++;
    const x = Math.floor(rng() * 67) - 33;
    const z = Math.floor(rng() * 61) - 30;
    const spot = treeSpot(x, z, 'pine');
    if (!spot) continue;

    const nearBasin = spot.h <= 9 && z >= -5 && z <= 23 ? 0.14 : 0;
    const density = Math.min(0.84, 0.3 + 0.5 * smoothNoise2(x * 0.13 + 7.3, z * 0.13 - 4.6) + nearBasin);
    if (rng() > density) continue;

    let type = 'pine';
    const r = rng();
    if (spot.h <= 8) type = r < 0.54 ? 'gold' : r < 0.67 ? 'maple' : 'pine';
    else if (spot.h <= 12) type = r < 0.4 ? 'gold' : r < 0.51 ? 'maple' : 'pine';
    else if (spot.h <= 17) type = r < 0.24 ? 'gold' : r < 0.32 ? 'maple' : 'pine';
    else type = r < 0.16 ? 'gold' : 'pine';

    placeTree(x, z, type, 2.2);
  }

  let shrubCount = 0;
  for (let i = 0; i < 800 && shrubCount < 48; i++) {
    const x = Math.floor(rng() * 66) - 33;
    const z = Math.floor(rng() * 60) - 30;
    const h = terrain.heightAt(x, z);
    if (h === null || h < 4 || h > 19 || blocked(x, z)) continue;
    const n1 = terrain.heightAt(x + 1, z);
    const n2 = terrain.heightAt(x - 1, z);
    const n3 = terrain.heightAt(x, z + 1);
    const n4 = terrain.heightAt(x, z - 1);
    if ([n1, n2, n3, n4].some((v) => v === null || Math.abs(v - h) > 2)) continue;
    if (rng() < 0.22) continue;

    let palette = PALETTE.shrubGreen;
    const roll = rng();
    if (h <= 9 && roll < 0.25) palette = PALETTE.shrubPink;
    else if (roll < 0.47) palette = PALETTE.shrubGold;

    const blocks = 2 + Math.floor(rng() * 3);
    for (let b = 0; b < blocks; b++) {
      const ox = b === 0 ? 0 : (rng() - 0.5) * 1.05;
      const oz = b === 0 ? 0 : (rng() - 0.5) * 1.05;
      const s = 0.5 + rng() * 0.22;
      addFoliage(
        x + ox,
        h + 0.26 + rng() * 0.16 + (b === 0 ? 0.08 : 0),
        z + oz,
        pickColor(palette, rng),
        s,
        s * (0.85 + rng() * 0.25),
        s,
        (rng() - 0.5) * 0.5,
      );
    }
    shrubCount++;
  }

  const flowerColors = ['#f7d06a', '#f3a8b8', '#fff1dd', '#ec8e87', '#f5c15e', '#e9b1d4'].map((c) => new THREE.Color(c));
  const flowers = [];
  let flowerCount = 0;
  for (let i = 0; i < 950 && flowerCount < 62; i++) {
    const x = Math.floor(rng() * 64) - 32;
    const z = Math.floor(rng() * 58) - 28;
    const h = terrain.heightAt(x, z);
    if (h === null || h < 4 || h > 12) continue;
    if (inMainPool(x, z) || inLowPool(x, z)) continue;
    if (x >= 1 && x <= 7 && z >= 12 && z <= 16) continue;
    if (z <= -7 && z >= -29 && Math.abs(x - valleyCenter(z)) < valleyWidth(z) + 1.2) continue;
    const n1 = terrain.heightAt(x + 1, z);
    const n2 = terrain.heightAt(x - 1, z);
    const n3 = terrain.heightAt(x, z + 1);
    const n4 = terrain.heightAt(x, z - 1);
    if ([n1, n2, n3, n4].some((v) => v === null || Math.abs(v - h) > 2)) continue;
    if (rng() < 0.2) continue;

    const color = pickColor(flowerColors, rng);
    const blocks = 2 + Math.floor(rng() * 3);
    for (let b = 0; b < blocks; b++) {
      const s = 0.19 + rng() * 0.1;
      flowers.push({
        x: x + (rng() - 0.5) * 0.95,
        y: h + 0.1 + rng() * 0.08,
        z: z + (rng() - 0.5) * 0.95,
        sx: s * 1.15,
        sy: s * 1.05,
        sz: s * 1.15,
        ry: rng() * 1.4,
        color: color.clone().multiplyScalar(0.92 + rng() * 0.16),
      });
    }
    flowerCount++;
  }

  let vineCount = 0;
  for (let x = -11; x <= 19; x++) {
    for (let z = -8; z <= 6; z++) {
      const h = terrain.heightAt(x, z);
      const hFront = terrain.heightAt(x, z + 1);
      if (h === null || hFront === null || h < 9 || hFront > 6.5) continue;
      if (x >= 0 && x <= 8 && z <= -4) continue;
      const r = hash2(x * 5 + 11, z * 7 - 3);
      if (r > 0.5) continue;
      const length = 2 + Math.floor(hash2(x + 31, z - 17) * 3);
      for (let i = 0; i < length; i++) {
        foliage.push({
          x: x + (hash2(x + i * 3, z + 8) - 0.5) * 0.24,
          y: h - 0.68 - i * 0.62,
          z: z + 0.56,
          sx: 0.42 + (i === 0 ? 0.12 : 0),
          sy: 0.72,
          sz: 0.24,
          ry: 0,
          color: PALETTE.vine[i % PALETTE.vine.length].clone().multiplyScalar(0.9 + rng() * 0.2),
        });
      }
      vineCount++;
    }
  }

  const material = new THREE.MeshStandardMaterial({
    map: voxelTexture,
    roughness: 0.9,
    metalness: 0,
  });

  const buildMesh = (items, name, mat = material, shadows = true) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, items.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry || 0, 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, it.color);
    }
    dummy.rotation.set(0, 0, 0);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.frustumCulled = false;
    mesh.name = name;
    return mesh;
  };

  const flowerMaterial = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  const group = new THREE.Group();
  group.name = 'nature';
  const foliageMesh = buildMesh(foliage, 'foliage');
  const trunkMesh = buildMesh(trunks, 'trunks');
  const flowerMesh = flowers.length ? buildMesh(flowers, 'flowers', flowerMaterial, false) : null;
  group.add(foliageMesh, trunkMesh);
  if (flowerMesh) group.add(flowerMesh);

  return {
    group,
    count: foliage.length + trunks.length + flowers.length,
    treeCount: placed.length,
    shrubCount,
    vineCount,
    flowerCount,
    flowerBlocks: flowers.length,
  };
}