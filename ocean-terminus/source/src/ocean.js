import * as THREE from 'three';
import { createWaterMaterial, patchUnderwater } from './glsl.js';

const sstep = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};

export const NEAR = { x0: -170, x1: 190, z0: -162, z1: 198 };

// Rail-top height along the line: on the island the track sits in a shallow cutting, out at sea the rails are submerged.
export function railY(z) {
  return 0.45 - 0.65 * sstep(-30, -55, z);
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function vnoise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Height of the ground / sea bed. The water surface is y = 0.
export function groundHeight(x, z) {
  const ang = Math.atan2(z - 18, x - 10);
  const wob = 1 + 0.06 * Math.sin(ang * 3 + 1.3) + 0.04 * Math.sin(ang * 7 + 0.4) + 0.025 * Math.sin(ang * 13 + 2.0);
  const ei = Math.hypot((x - 10) / 40, (z - 18) / 62) / wob;
  const rail = Math.abs(x);
  let bed = -0.62 - 2.2 * sstep(3.5, 24, rail) - 8 * sstep(24, 160, rail) - 24 * sstep(160, 800, rail);
  bed = Math.max(bed, -0.7 - 6.0 * Math.max(ei - 1.0, 0));
  bed += 0.045 * Math.sin(x * 0.9 + Math.sin(z * 0.35) * 1.5) * sstep(4, 10, rail);
  let h = bed;
  const top = 1.05 - 0.3 * sstep(0.82, 1.0, ei);
  h = Math.max(h, top - (top - bed) * sstep(1.0, 1.07, ei));
  const hx = (x - 6) / 80;
  const hz = (z - 128) / 62;
  const hd2 = hx * hx + hz * hz;
  if (hd2 < 1) {
    const f = (1 - hd2) * (1 - hd2);
    const ridge = 1 + 0.1 * Math.sin(x * 0.11 + 1.0) * Math.sin(z * 0.09) + 0.06 * Math.sin(x * 0.31) * Math.sin(z * 0.27 + 2.0);
    h = Math.max(h, -1.0 + 40 * f * ridge);
  }
  if (z < 87.2) {
    const form = railY(z) - 0.3;
    const cut = sstep(3.5, 2.3, rail) * sstep(87.2, 85.2, z);
    h += (Math.min(h, form) - h) * cut;
  }
  return h;
}

const C_SAND = new THREE.Color('#e6d5a8');
const C_SAND_DEEP = new THREE.Color('#b9ab88');
const C_WET = new THREE.Color('#bfae86');
const C_GRASS = new THREE.Color('#6aa84c');
const C_GRASS2 = new THREE.Color('#4f8f3f');
const C_FOREST = new THREE.Color('#3f7a3a');
const C_ROCK = new THREE.Color('#958c7d');
const C_GRAVEL = new THREE.Color('#8f877b');
const tmp = new THREE.Color();

function groundColor(x, z, h, slope, out) {
  const n = vnoise2(x * 0.08, z * 0.08);
  const n2 = vnoise2(x * 0.35, z * 0.35);
  if (h < 0.22) {
    out.copy(C_SAND).lerp(C_SAND_DEEP, sstep(-0.5, -6, h));
    if (h > -0.1) out.lerp(C_WET, sstep(-0.1, 0.22, h));
    if (Math.abs(x) < 3.2 && z < 84) out.lerp(C_GRAVEL, 0.55);
    return out;
  }
  if (h < 0.7) {
    out.copy(C_WET).lerp(C_ROCK, sstep(0.25, 0.7, h) * (0.5 + 0.5 * n2));
    return out;
  }
  out.copy(C_GRASS).lerp(C_GRASS2, n);
  out.lerp(C_FOREST, sstep(4, 26, h) * 0.8);
  if (slope > 0.85) out.lerp(C_ROCK, sstep(0.85, 1.4, slope) * 0.45);
  if (Math.abs(x) < 3.6 && z < 86) out.lerp(C_GRAVEL, sstep(3.6, 2.4, Math.abs(x)) * 0.9);
  return out;
}

function gridGeometry(x0, x1, z0, z1, nx, nz, lower) {
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array((nx + 1) * (nz + 1) * 3);
  const hs = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      const z = z0 + ((z1 - z0) * j) / nz;
      hs[j * (nx + 1) + i] = groundHeight(x, z);
    }
  }
  const dx = (x1 - x0) / nx;
  const dz = (z1 - z0) / nz;
  const c = new THREE.Color();
  let k = 0;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const idx = j * (nx + 1) + i;
      const x = x0 + dx * i;
      const z = z0 + dz * j;
      let h = hs[idx];
      const hl = hs[j * (nx + 1) + Math.max(i - 1, 0)];
      const hr = hs[j * (nx + 1) + Math.min(i + 1, nx)];
      const hu = hs[Math.max(j - 1, 0) * (nx + 1) + i];
      const hd = hs[Math.min(j + 1, nz) * (nx + 1) + i];
      const slope = Math.hypot((hr - hl) / (2 * dx), (hd - hu) / (2 * dz));
      groundColor(x, z, h, slope, c);
      if (lower && x > NEAR.x0 && x < NEAR.x1 && z > NEAR.z0 && z < NEAR.z1) h -= 40;
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
      k += 3;
    }
  }
  const index = new Uint32Array(nx * nz * 6);
  let q = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const d = a + nx + 1;
      const e = d + 1;
      index[q++] = a;
      index[q++] = d;
      index[q++] = b;
      index[q++] = b;
      index[q++] = d;
      index[q++] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  return geo;
}

function waterGeometry() {
  const rings = 118;
  const segs = 200;
  const pos = [0, 0, 0];
  let r = 0.55;
  for (let i = 0; i < rings; i++) {
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
    r *= 1.09;
  }
  const index = [];
  for (let s = 0; s < segs; s++) index.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let i = 0; i < rings - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a = 1 + i * segs + s;
      const b = 1 + i * segs + ((s + 1) % segs);
      const c = a + segs;
      const d = b + segs;
      index.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  return geo;
}

export function createOcean(scene) {
  const groundMat = patchUnderwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }), { ripple: true, detail: true });
  const near = new THREE.Mesh(gridGeometry(NEAR.x0, NEAR.x1, NEAR.z0, NEAR.z1, 240, 240, false), groundMat);
  near.receiveShadow = true;
  scene.add(near);
  const far = new THREE.Mesh(gridGeometry(-9000, 9000, -9000, 9000, 120, 120, true), groundMat);
  scene.add(far);

  const waterMat = createWaterMaterial();
  const water = new THREE.Mesh(waterGeometry(), waterMat);
  water.frustumCulled = false;
  water.layers.set(1);
  water.renderOrder = -1;
  scene.add(water);

  return {
    water,
    waterMat,
    near,
    update(camera, env) {
      water.position.set(Math.round(camera.position.x), 0, Math.round(camera.position.z));
      waterMat.uniforms.uNear.value = camera.near;
      waterMat.uniforms.uFar.value = camera.far;
      const amb = waterMat.uniforms.uAmbient.value;
      amb.copy(env.current.skyAmb).multiplyScalar(0.36 * env.current.ambInt).add(tmp.copy(env.current.sunCol).multiplyScalar(0.16 * env.current.sunInt * U_SUNVIS(env)));
    },
  };
}

function U_SUNVIS(env) {
  return env.current.sunElev > 0 ? 1 - 0.6 * env.current.rain : 0.25;
}
