import * as THREE from 'three';
import { WATER, inMainPool, inLowPool, isRiverCell } from './terrain.js';

function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function palette(hexes) {
  return hexes.map((h) => new THREE.Color(h));
}

const RIVER_COLORS = palette(['#3eb9c4', '#4bc7ce', '#32acba', '#59ced2', '#3bb4c2', '#4fc5ce']);
const POOL_COLORS = palette(['#2fb5c2', '#3cc3cc', '#23a2b4', '#4fd0d2', '#2b9ab1', '#57ccd0']);
const POOL_SHALLOW = palette(['#85e2e2', '#74d8dc', '#96e8e4', '#67d2d7']);
const LOW_COLORS = palette(['#1f86a1', '#2994aa', '#339fb2', '#1b7894', '#248da5', '#3aa7b6']);
const FALL_COLORS = palette(['#ffffff', '#f2fffd', '#d8f8f6', '#b9eff0', '#93e3e8', '#e9fcfb', '#7fd7e0']);
const FOAM_COLORS = palette(['#ffffff', '#f3fffd', '#e5fbf9', '#d4f6f4', '#c2f1f0']);

export function buildWater(terrain, waterTexture, softTexture) {
  const rng = mulberry32(48151623);
  const group = new THREE.Group();
  group.name = 'water';

  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTexture,
    transparent: true,
    opacity: 0.88,
    roughness: 0.16,
    metalness: 0.08,
    emissive: new THREE.Color('#3bc0c8'),
    emissiveIntensity: 0.32,
    depthWrite: false,
  });

  const fallMat = new THREE.MeshStandardMaterial({
    map: waterTexture,
    transparent: true,
    opacity: 0.92,
    roughness: 0.12,
    metalness: 0.03,
    emissive: new THREE.Color('#9eecea'),
    emissiveIntensity: 0.45,
    depthWrite: true,
  });

  const tiles = [];
  const pick = (arr, n) => arr[Math.floor(n * arr.length) % arr.length];

  for (let z = -7; z <= 12; z++) {
    for (let x = -8; x <= 16; x++) {
      const h = terrain.heightAt(x, z);
      if (h === null || h > 3 || !inMainPool(x, z)) continue;
      const dFall = Math.hypot(x - 4, (z + 5.2) * 0.8);
      const shallow = dFall < 5.2 ? 0.66 : dFall < 7 ? 0.3 : 0;
      let color;
      if (rng() < shallow) color = pick(POOL_SHALLOW, rng());
      else color = pick(POOL_COLORS, rng());
      color = color.clone().multiplyScalar(0.94 + rng() * 0.12);
      tiles.push({
        x,
        z,
        surface: WATER.main,
        height: 0.72,
        phase: rng() * Math.PI * 2,
        speed: 0.85 + rng() * 0.85,
        bob: 0.022 + rng() * 0.024,
        rot: (rng() - 0.5) * 0.9,
        color,
      });
    }
  }

  for (let z = 15; z <= 27; z++) {
    for (let x = -8; x <= 16; x++) {
      const h = terrain.heightAt(x, z);
      if (h === null || h > -1 || !inLowPool(x, z)) continue;
      const dFall = Math.hypot(x - 4, z - 15.4);
      const shallow = dFall < 3.4 ? 0.62 : 0;
      let color;
      if (rng() < shallow) color = pick(POOL_SHALLOW, rng()).clone().multiplyScalar(0.9);
      else color = pick(LOW_COLORS, rng()).clone();
      color.multiplyScalar(0.93 + rng() * 0.12);
      tiles.push({
        x,
        z,
        surface: WATER.low,
        height: 0.72,
        phase: rng() * Math.PI * 2,
        speed: 0.75 + rng() * 0.8,
        bob: 0.02 + rng() * 0.02,
        rot: (rng() - 0.5) * 0.9,
        color,
      });
    }
  }

  for (let z = -28; z <= -8; z++) {
    for (let x = -2; x <= 10; x++) {
      const h = terrain.heightAt(x, z);
      if (!isRiverCell(x, z, h)) continue;
      tiles.push({
        x,
        z,
        surface: WATER.up,
        height: 0.7,
        phase: rng() * Math.PI * 2,
        speed: 1.1 + rng() * 0.9,
        bob: 0.018 + rng() * 0.02,
        rot: (rng() - 0.5) * 0.9,
        color: pick(RIVER_COLORS, rng()).clone().multiplyScalar(0.94 + rng() * 0.12),
      });
    }
  }

  const tileGeo = new THREE.BoxGeometry(1, 1, 1);
  const tileMesh = new THREE.InstancedMesh(tileGeo, waterMat, tiles.length);
  tileMesh.frustumCulled = false;
  tileMesh.receiveShadow = true;
  tileMesh.renderOrder = 1;
  tileMesh.name = 'water-tiles';
  for (let i = 0; i < tiles.length; i++) tileMesh.setColorAt(i, tiles[i].color);
  tileMesh.instanceColor.needsUpdate = true;
  group.add(tileMesh);

  const FALL_LENGTH = 1.5 + (WATER.up - 0.12 - 3.18);
  const fallStrands = [];
  for (let x = 1; x <= 7; x++) {
    fallStrands.push({
      x,
      count: 15,
      sx: 1.0,
      sz: 0.78,
      scaleY: 1.12,
      speed: 9.0 + rng() * 2.2,
      offset: rng() * FALL_LENGTH,
      zOff: (rng() - 0.5) * 0.1,
      drift: 0,
    });
  }
  const extraStrands = [
    { x: 0.5, count: 12, sx: 0.5, sz: 0.6, scaleY: 1.06, speed: 11.2, offset: rng() * FALL_LENGTH, zOff: 0.16, drift: -0.06 },
    { x: 7.5, count: 12, sx: 0.5, sz: 0.6, scaleY: 1.06, speed: 10.6, offset: rng() * FALL_LENGTH, zOff: 0.15, drift: 0.06 },
    { x: 4.1, count: 13, sx: 0.46, sz: 0.66, scaleY: 1.04, speed: 12.4, offset: rng() * FALL_LENGTH, zOff: 0.3, drift: 0.02 },
    { x: 2.45, count: 11, sx: 0.44, sz: 0.52, scaleY: 1.0, speed: 10.8, offset: rng() * FALL_LENGTH, zOff: 0.28, drift: -0.02 },
    { x: 5.7, count: 11, sx: 0.44, sz: 0.52, scaleY: 1.0, speed: 11.6, offset: rng() * FALL_LENGTH, zOff: 0.29, drift: 0.02 },
  ];
  fallStrands.push(...extraStrands);

  const fallItems = [];
  for (let si = 0; si < fallStrands.length; si++) {
    const st = fallStrands[si];
    for (let k = 0; k < st.count; k++) {
      const whiteBias = si < 7 ? 0.43 : 0.26;
      const color = (rng() < whiteBias ? pick(FALL_COLORS.slice(0, 4), rng()) : pick(FALL_COLORS, rng()))
        .clone()
        .multiplyScalar(0.96 + rng() * 0.08);
      fallItems.push({
        strand: si,
        phase: k * (FALL_LENGTH / st.count) + st.offset,
        jitter: rng() * Math.PI * 2,
        zj: (rng() - 0.5) * 0.14,
        thick: rng(),
        color,
      });
    }
  }
  const fallMesh = new THREE.InstancedMesh(tileGeo, fallMat, fallItems.length);
  fallMesh.frustumCulled = false;
  fallMesh.castShadow = false;
  fallMesh.receiveShadow = false;
  fallMesh.renderOrder = 2;
  fallMesh.name = 'waterfall';
  for (let i = 0; i < fallItems.length; i++) fallMesh.setColorAt(i, fallItems[i].color);
  fallMesh.instanceColor.needsUpdate = true;
  group.add(fallMesh);

  const cascadeStrands = [];
  for (let x = 1; x <= 7; x++) {
    cascadeStrands.push({
      x,
      count: 5,
      sx: 0.98,
      sz: 0.74,
      scaleY: 1.05,
      speed: 4.5 + rng() * 0.7,
      offset: rng() * 2.9,
      zOff: (rng() - 0.5) * 0.06,
      drift: 0,
    });
  }
  cascadeStrands.push(
    { x: 2.1, count: 4, sx: 0.44, sz: 0.58, scaleY: 1.0, speed: 5.4, offset: rng() * 2.9, zOff: 0.13, drift: 0 },
    { x: 6.2, count: 4, sx: 0.44, sz: 0.58, scaleY: 1.0, speed: 5.1, offset: rng() * 2.9, zOff: 0.12, drift: 0 },
  );

  const cascadeItems = [];
  cascadeStrands.forEach((st, si) => {
    for (let k = 0; k < st.count; k++) {
      cascadeItems.push({
        strand: si,
        phase: k * (2.9 / st.count) + st.offset,
        zj: (rng() - 0.5) * 0.1,
        thick: rng(),
        color: pick(FALL_COLORS, rng()).clone().multiplyScalar(0.95 + rng() * 0.09),
      });
    }
  });

  const CASCADE_LENGTH = 2.9;
  const cascadeMesh = new THREE.InstancedMesh(tileGeo, fallMat, cascadeItems.length);
  cascadeMesh.frustumCulled = false;
  cascadeMesh.renderOrder = 2;
  cascadeMesh.name = 'waterfall-low';
  for (let i = 0; i < cascadeItems.length; i++) cascadeMesh.setColorAt(i, cascadeItems[i].color);
  cascadeMesh.instanceColor.needsUpdate = true;
  group.add(cascadeMesh);

  const foamItems = [];
  for (let i = 0; i < 34; i++) {
    const x = 0.25 + rng() * 7.5;
    const z = -6.75 + rng() * 1.5;
    foamItems.push({
      x,
      y: 3.66 + rng() * 0.52,
      z,
      size: 0.32 + rng() * 0.55,
      phase: rng() * Math.PI * 2,
      speed: 2.0 + rng() * 1.8,
      bob: 0.14 + rng() * 0.16,
      color: pick(FOAM_COLORS, rng()).clone(),
    });
  }
  for (let i = 0; i < 11; i++) {
    foamItems.push({
      x: 0.7 + rng() * 6.6,
      y: WATER.up + 0.13,
      z: -8.3 + rng() * 0.42,
      size: 0.24 + rng() * 0.26,
      phase: rng() * Math.PI * 2,
      speed: 2.4 + rng() * 1.6,
      bob: 0.08 + rng() * 0.08,
      color: pick(FOAM_COLORS, rng()).clone(),
    });
  }
  for (let i = 0; i < 18; i++) {
    foamItems.push({
      x: 0.6 + rng() * 6.8,
      y: -0.32 + rng() * 0.3,
      z: 15.35 + rng() * 0.95,
      size: 0.28 + rng() * 0.42,
      phase: rng() * Math.PI * 2,
      speed: 2.2 + rng() * 1.6,
      bob: 0.1 + rng() * 0.1,
      color: pick(FOAM_COLORS, rng()).clone(),
    });
  }

  const foamMesh = new THREE.InstancedMesh(tileGeo, fallMat, foamItems.length);
  foamMesh.frustumCulled = false;
  foamMesh.renderOrder = 3;
  foamMesh.name = 'foam';
  for (let i = 0; i < foamItems.length; i++) foamMesh.setColorAt(i, foamItems[i].color);
  foamMesh.instanceColor.needsUpdate = true;
  group.add(foamMesh);

  const mists = [];
  const mistSpecs = [
    { x: 1.6, y: 4.9, z: -5.7, size: 5.8, opacity: 0.18, phase: 0.2 },
    { x: 4.0, y: 4.4, z: -6.1, size: 7.2, opacity: 0.21, phase: 1.7 },
    { x: 6.6, y: 5.1, z: -5.6, size: 5.9, opacity: 0.18, phase: 3.1 },
    { x: 2.8, y: 6.7, z: -5.1, size: 6.8, opacity: 0.11, phase: 4.4 },
    { x: 5.4, y: 8.0, z: -4.8, size: 7.6, opacity: 0.09, phase: 5.3 },
    { x: 2.5, y: WATER.up + 0.55, z: -7.1, size: 3.6, opacity: 0.12, phase: 2.2 },
    { x: 5.4, y: WATER.up + 0.85, z: -7.0, size: 4.0, opacity: 0.11, phase: 0.9 },
    { x: 4.2, y: 5.4, z: 2.2, size: 6.8, opacity: 0.07, phase: 3.8 },
    { x: 3.0, y: 1.4, z: 16.4, size: 5.4, opacity: 0.11, phase: 5.8 },
  ];
  for (const spec of mistSpecs) {
    const mat = new THREE.SpriteMaterial({
      map: softTexture,
      color: new THREE.Color('#ffe4d0'),
      transparent: true,
      opacity: spec.opacity,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(spec.x, spec.y, spec.z);
    sprite.scale.setScalar(spec.size);
    sprite.renderOrder = 4;
    group.add(sprite);
    mists.push({ sprite, spec });
  }

  const dummy = new THREE.Object3D();

  const update = (t) => {
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const wave = Math.sin(t * tile.speed + tile.phase);
      dummy.position.set(tile.x, tile.surface - tile.height / 2 + wave * tile.bob, tile.z);
      dummy.rotation.set(0, tile.rot + Math.sin(t * 0.35 + tile.phase) * 0.03, 0);
      dummy.scale.set(0.985, tile.height, 0.985);
      dummy.updateMatrix();
      tileMesh.setMatrixAt(i, dummy.matrix);
    }
    tileMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < fallItems.length; i++) {
      const item = fallItems[i];
      const st = fallStrands[item.strand];
      const phase = t * st.speed + item.phase;
      const s = ((phase % FALL_LENGTH) + FALL_LENGTH) % FALL_LENGTH;
      let y;
      let z;
      const fallTop = WATER.up - 0.12;
      if (s < 1.5) {
        const q = s / 1.5;
        y = WATER.up - 0.12 * q * q;
        z = -8.15 + 1.42 * q;
      } else {
        const d = s - 1.5;
        y = fallTop - d;
        z = -6.73 + 0.34 * (1 - Math.exp(-d * 0.55));
      }
      const x = st.x + st.drift * (s / FALL_LENGTH) + Math.sin(phase * 0.7 + item.jitter) * 0.03;
      dummy.position.set(x, y, z + st.zOff + item.zj);
      dummy.rotation.set(0, Math.sin(phase * 0.3 + item.jitter) * 0.04, 0);
      dummy.scale.set(st.sx, st.scaleY, st.sz * (0.88 + item.thick * 0.24));
      dummy.updateMatrix();
      fallMesh.setMatrixAt(i, dummy.matrix);
    }
    fallMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < cascadeItems.length; i++) {
      const item = cascadeItems[i];
      const st = cascadeStrands[item.strand];
      const phase = t * st.speed + item.phase;
      const s = ((phase % CASCADE_LENGTH) + CASCADE_LENGTH) % CASCADE_LENGTH;
      const p = s / CASCADE_LENGTH;
      dummy.position.set(
        st.x + st.drift + Math.sin(phase * 1.1 + item.thick * 5) * 0.025,
        3.62 - 4.08 * Math.pow(p, 1.32),
        12.55 + 2.6 * p + st.zOff + item.zj,
      );
      dummy.rotation.set(0.28, 0, 0);
      dummy.scale.set(st.sx, st.scaleY, st.sz * (0.9 + item.thick * 0.2));
      dummy.updateMatrix();
      cascadeMesh.setMatrixAt(i, dummy.matrix);
    }
    cascadeMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < foamItems.length; i++) {
      const f = foamItems[i];
      const wave = Math.sin(t * f.speed + f.phase);
      const s = f.size * (0.84 + 0.18 * wave);
      dummy.position.set(f.x + Math.sin(t * 0.6 + f.phase) * 0.12, f.y + wave * f.bob, f.z);
      dummy.rotation.set(0, t * 0.5 + f.phase, 0);
      dummy.scale.set(s, s * (0.8 + 0.2 * wave), s * 0.92);
      dummy.updateMatrix();
      foamMesh.setMatrixAt(i, dummy.matrix);
    }
    foamMesh.instanceMatrix.needsUpdate = true;

    for (const m of mists) {
      const { sprite, spec } = m;
      sprite.position.set(
        spec.x + Math.sin(t * 0.21 + spec.phase) * 0.7,
        spec.y + Math.sin(t * 0.42 + spec.phase) * 0.45,
        spec.z + Math.cos(t * 0.17 + spec.phase) * 0.35,
      );
      sprite.scale.setScalar(spec.size * (0.93 + 0.1 * Math.sin(t * 0.33 + spec.phase)));
      sprite.material.opacity = spec.opacity * (0.84 + 0.16 * Math.sin(t * 0.55 + spec.phase));
    }
  };

  const setMood = (mood) => {
    waterMat.emissive.copy(mood.waterEmissive);
    waterMat.emissiveIntensity = mood.waterEmissiveIntensity;
    fallMat.emissive.copy(mood.fallEmissive);
    fallMat.emissiveIntensity = mood.fallEmissiveIntensity;
    for (const m of mists) m.sprite.material.color.copy(mood.mistColor);
  };

  update(0);

  return {
    group,
    count: tiles.length + fallItems.length + cascadeItems.length + foamItems.length,
    tileCount: tiles.length,
    update,
    setMood,
    materials: { waterMat, fallMat },
  };
}