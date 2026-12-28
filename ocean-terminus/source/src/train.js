import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from './glsl.js';
import { railY } from './ocean.js';

const CAR_LEN = 16;
const GAP = 0.55;
const NOSE = 1.6;
export const TRAIN_HALF = (CAR_LEN * 3 + GAP * 2) / 2;
const HALF_LEN = CAR_LEN / 2;

// cross-section of the car body: [height above rail, half width]
const PROFILE = [
  [0.55, 1.22], [0.72, 1.33], [0.95, 1.375], [1.72, 1.375], [1.78, 1.375], [2.72, 1.375], [2.8, 1.375],
  [3.02, 1.35], [3.22, 1.25], [3.38, 1.05], [3.5, 0.75], [3.58, 0.4], [3.62, 0.0],
];
const G = 0;
const GOLD = 1;
const CREAM = 2;
const ROOF = 3;
const GLASS = 4;
const BAND_MAT = [G, G, G, GOLD, CREAM, GOLD, CREAM, ROOF, ROOF, ROOF, ROOF, ROOF];

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const smooth = THREE.MathUtils.smoothstep;

function layout(noseDir) {
  const W = noseDir === 0 ? 9 / 7 : 10 / 7;
  const P = 0.4;
  const D = 1.3;
  const seq = noseDir === 0 ? ['wall', 'W', 'P', 'W', 'P', 'D', 'P', 'W', 'P', 'W', 'P', 'W', 'P', 'D', 'P', 'W', 'P', 'W', 'wall'] : ['cab', 'P', 'W', 'P', 'W', 'P', 'D', 'P', 'W', 'P', 'W', 'P', 'W', 'P', 'W', 'P', 'W', 'P', 'W', 'wall'];
  const len = { wall: 0.4, W, P, D, cab: 0.7 };
  const type = { W: 'window', P: 'wall', D: 'door' };
  let z = -HALF_LEN + (noseDir !== 0 ? NOSE : 0);
  const segs = [];
  for (const s of seq) {
    segs.push({ z0: z, z1: z + len[s], type: type[s] || s });
    z += len[s];
  }
  if (noseDir > 0) return segs.map((s) => ({ z0: -s.z1, z1: -s.z0, type: s.type })).reverse();
  return segs;
}

function shellGeometry(segs, noseDir) {
  const N = PROFILE.length;
  const spans = segs.map((s) => ({ ...s }));
  if (noseDir !== 0) {
    const a = noseDir * HALF_LEN;
    const b = noseDir * (HALF_LEN - NOSE);
    spans.push({ z0: Math.min(a, b), z1: Math.max(a, b), type: 'nose' });
  }
  spans.sort((p, q) => p.z0 - q.z0);
  const zset = new Set();
  for (const s of spans) {
    zset.add(s.z0);
    zset.add(s.z1);
  }
  if (noseDir !== 0) for (let k = 1; k < 4; k++) zset.add(noseDir * HALF_LEN - noseDir * NOSE * (k / 4));
  const zs = [...zset].sort((a, b) => a - b);
  const S = zs.length;
  const taper = (z) => (noseDir === 0 ? 0 : THREE.MathUtils.clamp(((z - noseDir * (HALF_LEN - NOSE)) * noseDir) / NOSE, 0, 1));
  const P = (z, j, side) => {
    const t = taper(z);
    const [y0, w0] = PROFILE[j];
    const y = y0 > 2.8 ? 2.8 + (y0 - 2.8) * (1 - 0.3 * t * t) : y0;
    const zz = z - noseDir * 0.35 * t * t * ((y0 - 1.0) / 2.2);
    return [side * w0 * (1 - 0.14 * t * t), y, zz];
  };
  const pos = [];
  const nor = [];
  const groups = [[], [], [], [], []];
  const inner = [];
  for (let i = 0; i < S; i++) {
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      for (let j = 0; j < N; j++) {
        const p = P(zs[i], j, side);
        pos.push(p[0], p[1], p[2]);
        const a = P(Math.max(zs[0], zs[i] - 0.05), j, side);
        const b = P(Math.min(zs[S - 1], zs[i] + 0.05), j, side);
        const tz = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const c = P(zs[i], Math.max(0, j - 1), side);
        const d = P(zs[i], Math.min(N - 1, j + 1), side);
        const tj = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const n = norm(side > 0 ? cross(tj, tz) : cross(tz, tj));
        nor.push(n[0], n[1], n[2]);
      }
    }
  }
  const vi = (i, s, j) => (i * 2 + s) * N + j;
  for (const sp of spans) {
    for (let i = 0; i < S - 1; i++) {
      if (zs[i] < sp.z0 - 1e-6 || zs[i + 1] > sp.z1 + 1e-6) continue;
      for (let j = 0; j < N - 1; j++) {
        let mat = BAND_MAT[j];
        if (j === 4) {
          if (sp.type === 'window' || sp.type === 'cab') mat = GLASS;
          else if (sp.type === 'nose') mat = (taper(zs[i]) + taper(zs[i + 1])) / 2 > 0.8 ? CREAM : GLASS;
        }
        if (sp.type === 'door' && j <= 6) continue;
        for (let s = 0; s < 2; s++) {
          const a = vi(i, s, j);
          const b = vi(i + 1, s, j);
          const c = vi(i + 1, s, j + 1);
          const d = vi(i, s, j + 1);
          const list = s === 0 ? [a, b, c, a, c, d] : [a, d, c, a, c, b];
          groups[mat].push(...list);
          if (mat !== GLASS) inner.push(...list);
        }
      }
    }
  }
  const cap = (z, dir, isNose) => {
    const base = pos.length / 3;
    const u = P(z, 6, 1);
    const l = P(z, 6, -1);
    const t = P(z, N - 1, 1);
    const b0 = P(z, 0, 1);
    let n = cross([u[0] - l[0], u[1] - l[1], u[2] - l[2]], [t[0] - b0[0], t[1] - b0[1], t[2] - b0[2]]);
    if (dir < 0) n = [-n[0], -n[1], -n[2]];
    n = norm(n);
    for (let j = 0; j < N; j++) {
      for (const side of [-1, 1]) {
        const p = P(z, j, side);
        pos.push(p[0], p[1], p[2]);
        nor.push(n[0], n[1], n[2]);
      }
    }
    const ci = (j, s) => base + j * 2 + s;
    for (let j = 0; j < N - 1; j++) {
      const mat = isNose && j === 4 ? GLASS : BAND_MAT[j];
      const a = ci(j, 1);
      const b = ci(j, 0);
      const c = ci(j + 1, 0);
      const d = ci(j + 1, 1);
      const list = dir < 0 ? [a, b, c, a, c, d] : [a, d, c, a, c, b];
      groups[mat].push(...list);
      if (mat !== GLASS) inner.push(...list);
    }
  };
  if (noseDir !== 0) cap(noseDir * HALF_LEN, noseDir, true);
  cap(-(noseDir || 1) * HALF_LEN, -(noseDir || 1), false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const index = [];
  groups.forEach((list, m) => {
    geo.addGroup(index.length, list.length, m);
    for (const v of list) index.push(v);
  });
  geo.setIndex(index);
  const geoInner = new THREE.BufferGeometry();
  geoInner.setAttribute('position', geo.attributes.position);
  geoInner.setAttribute('normal', geo.attributes.normal);
  geoInner.setIndex(inner);
  return { geo, geoInner, P };
}

export function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}
export function cyl(r, h, x, y, z, axis = 'y', seg = 14) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
export function tube(a, b, r = 0.02, seg = 8) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const geo = new THREE.CylinderGeometry(r, r, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  geo.applyQuaternion(q);
  geo.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return geo;
}
export const merge = (list) => mergeGeometries(list, false);

function signTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#14110c';
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#ffb648';
  g.font = '700 78px "Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('海のはて', 256, 68);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 512, 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMaterials() {
  const paint = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, metalness: 0.0, clearcoat: 0.85, clearcoatRoughness: 0.14, side: THREE.DoubleSide });
  const sign = signTexture();
  const M = {
    green: paint('#1c7a5c'),
    gold: new THREE.MeshStandardMaterial({ color: '#d8b46a', metalness: 0.92, roughness: 0.3, side: THREE.DoubleSide }),
    cream: paint('#f5eedb'),
    roof: new THREE.MeshStandardMaterial({ color: '#8b949b', metalness: 0.35, roughness: 0.55, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#8fc4cf', transparent: true, opacity: 0.46, roughness: 0.03, metalness: 0, envMapIntensity: 1.9, depthWrite: false, side: THREE.DoubleSide }),
    inner: new THREE.MeshBasicMaterial({ color: '#d9cdb4', side: THREE.BackSide }),
    dark: new THREE.MeshStandardMaterial({ color: '#2a2f35', metalness: 0.55, roughness: 0.6 }),
    steel: new THREE.MeshStandardMaterial({ color: '#a9b1b8', metalness: 0.9, roughness: 0.32 }),
    floor: new THREE.MeshStandardMaterial({ color: '#b79a6c', roughness: 0.7 }),
    seat: new THREE.MeshStandardMaterial({ color: '#2c6b5b', roughness: 0.95 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff6dd', emissive: '#ffe2a8', emissiveIntensity: 1.2, roughness: 0.4 }),
    head: new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff0c0', emissiveIntensity: 0.4, roughness: 0.2 }),
    tail: new THREE.MeshStandardMaterial({ color: '#7a1414', emissive: '#ff2a1a', emissiveIntensity: 0.2, roughness: 0.3 }),
    sign: new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.5 }),
    beam: new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#fff0c8') } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv; void main() { float a = pow(vUv.y, 1.5) * (1.0 - smoothstep(0.9, 1.0, vUv.y)) * uOpacity; gl_FragColor = vec4(uColor * a, a); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    }),
  };
  M.list = [M.green, M.gold, M.cream, M.roof, M.glass];
  M.glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'float fr_ = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);\n diffuseColor.a = mix(diffuseColor.a, 0.86, fr_);\n#include <opaque_fragment>',
    );
  };
  return M;
}

function leafGeometry() {
  const green = box(0.04, 1.12, 0.645, 0, 1.16, 0);
  const gold = merge([box(0.046, 0.06, 0.645, 0, 1.75, 0), box(0.046, 0.05, 0.645, 0, 2.76, 0), cyl(0.014, 0.26, 0.03, 2.1, 0.24, 'y', 8)]);
  const cream = merge([box(0.04, 0.28, 0.645, 0, 2.86, 0), box(0.04, 0.94, 0.05, 0, 2.25, -0.2975), box(0.04, 0.94, 0.05, 0, 2.25, 0.2975), box(0.04, 0.05, 0.645, 0, 2.69, 0)]);
  const glass = box(0.018, 0.9, 0.545, 0, 2.22, 0);
  return mergeGeometries([green, gold, cream, glass], true);
}

function buildCar(noseDir, M) {
  const group = new THREE.Group();
  const segs = layout(noseDir);
  const { geo, geoInner, P } = shellGeometry(segs, noseDir);
  const shell = new THREE.Mesh(geo, M.list);
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);
  group.add(new THREE.Mesh(geoInner, M.inner));

  const acc = { green: [], gold: [], cream: [], roof: [], dark: [], steel: [], floor: [], seat: [], lamp: [] };
  const doors = segs.filter((s) => s.type === 'door');
  const windows = segs.filter((s) => s.type === 'window');
  const cabEnd = noseDir !== 0 ? noseDir * (HALF_LEN - NOSE - 0.7) : -HALF_LEN;
  const otherEnd = noseDir !== 0 ? -noseDir * HALF_LEN : HALF_LEN;
  const zLo = Math.min(cabEnd, otherEnd) + 0.12;
  const zHi = Math.max(cabEnd, otherEnd) - 0.12;

  // window frames and glazing bars
  for (const w of [...windows, ...segs.filter((s) => s.type === 'cab')]) {
    const zc = (w.z0 + w.z1) / 2;
    const len = w.z1 - w.z0;
    for (const side of [-1, 1]) {
      const x = side * 1.383;
      acc.gold.push(box(0.022, 0.035, len, x, 1.795, zc), box(0.022, 0.035, len, x, 2.705, zc), box(0.022, 0.03, len, x, 2.53, zc));
      acc.cream.push(box(0.03, 0.95, 0.045, x, 2.25, w.z0 + 0.02), box(0.03, 0.95, 0.045, x, 2.25, w.z1 - 0.02));
    }
  }
  // door headers and thresholds
  for (const d of doors) {
    const zc = (d.z0 + d.z1) / 2;
    for (const side of [-1, 1]) acc.cream.push(box(0.05, 0.12, d.z1 - d.z0, side * 1.35, 2.97, zc));
    acc.steel.push(box(2.5, 0.03, d.z1 - d.z0, 0, 0.985, zc));
  }

  // interior
  acc.floor.push(box(2.6, 0.06, zHi - zLo, 0, 0.95, (zLo + zHi) / 2));
  acc.cream.push(box(2.0, 0.05, zHi - zLo, 0, 3.3, (zLo + zHi) / 2));
  for (const w of windows) {
    const zc = (w.z0 + w.z1) / 2;
    const len = w.z1 - w.z0 - 0.12;
    for (const side of [-1, 1]) {
      acc.seat.push(box(0.5, 0.42, len, side * 0.98, 1.19, zc), box(0.1, 0.62, len, side * 1.21, 1.68, zc));
      acc.cream.push(box(0.56, 1.0, 0.05, side * 0.97, 1.48, w.z0 + 0.03), box(0.56, 1.0, 0.05, side * 0.97, 1.48, w.z1 - 0.03));
    }
  }
  for (const d of doors) {
    for (const side of [-1, 1]) for (const z of [d.z0 - 0.12, d.z1 + 0.12]) acc.steel.push(cyl(0.018, 2.3, side * 0.52, 2.13, z, 'y', 8));
  }
  const lampN = 5;
  for (let i = 0; i < lampN; i++) acc.lamp.push(box(0.34, 0.03, 1.5, 0, 3.262, zLo + ((i + 0.5) * (zHi - zLo)) / lampN));

  // underframe and bogies
  acc.dark.push(box(2.3, 0.22, CAR_LEN - 1.2, 0, 0.62, 0));
  for (const bz of [-5.2, 5.2]) {
    acc.dark.push(box(2.2, 0.2, 2.7, 0, 0.48, bz), box(0.16, 0.26, 2.5, -0.98, 0.44, bz), box(0.16, 0.26, 2.5, 0.98, 0.44, bz));
    for (const dz of [-0.9, 0.9]) {
      acc.steel.push(cyl(0.07, 1.9, 0, 0.42, bz + dz, 'x', 10));
      for (const side of [-1, 1]) acc.dark.push(box(0.2, 0.3, 0.34, side * 0.98, 0.42, bz + dz));
    }
  }
  for (const [ez, el] of [[-2.2, 1.5], [0.2, 1.9], [2.4, 1.3]]) acc.dark.push(box(1.9, 0.42, el, 0, 0.4, ez));
  for (const ez of [-HALF_LEN + 0.25, HALF_LEN - 0.25]) acc.dark.push(box(0.3, 0.22, 0.6, 0, 0.62, ez));
  if (noseDir !== 0) {
    const nz = noseDir * (HALF_LEN - 0.5);
    acc.dark.push(box(2.3, 0.4, 0.5, 0, 0.36, nz));
    acc.steel.push(box(2.1, 0.05, 0.7, 0, 0.2, noseDir * (HALF_LEN - 0.2), noseDir * 0.5));
    // cab partition and driver's console
    const pz = noseDir * (HALF_LEN - NOSE - 0.72);
    acc.cream.push(box(0.95, 2.3, 0.05, -0.82, 2.13, pz), box(0.95, 2.3, 0.05, 0.82, 2.13, pz), box(0.7, 0.9, 0.05, 0, 1.43, pz));
    acc.dark.push(box(0.7, 1.35, 0.03, 0, 2.25, pz));
    acc.dark.push(box(1.9, 0.75, 0.5, 0, 1.34, noseDir * (HALF_LEN - 0.95)));
    acc.seat.push(box(0.5, 0.5, 0.5, 0.45, 1.5, noseDir * (HALF_LEN - 1.6)));
  }

  // roof equipment
  for (const rz of noseDir === 0 ? [-3.6, 3.6] : [noseDir * -2.6]) {
    acc.roof.push(box(1.7, 0.3, 2.3, 0, 3.74, rz), box(1.5, 0.06, 2.1, 0, 3.91, rz));
    acc.dark.push(box(1.72, 0.05, 2.32, 0, 3.6, rz));
  }
  for (let i = 0; i < 9; i++) acc.roof.push(box(2.0, 0.035, 0.05, 0, 3.5, -HALF_LEN + 1.2 + i * 1.7));

  for (const key of Object.keys(acc)) {
    if (!acc[key].length) continue;
    const mesh = new THREE.Mesh(merge(acc[key]), M[key]);
    mesh.castShadow = key !== 'lamp';
    group.add(mesh);
  }
  return { group, doors, P, noseDir };
}

function pantograph(M) {
  const g = new THREE.Group();
  const parts = [box(1.2, 0.06, 1.4, 0, 3.66, 0)];
  for (const sx of [-0.45, 0.45]) {
    parts.push(tube([sx, 3.68, -0.5], [sx, 4.35, 0.75]), tube([sx, 4.35, 0.75], [sx, 4.96, -0.05]));
    parts.push(tube([sx, 3.68, 0.5], [sx, 4.3, -0.2], 0.014), tube([sx, 4.3, -0.2], [sx, 4.96, -0.05], 0.014));
  }
  parts.push(tube([-0.9, 4.97, -0.05], [0.9, 4.97, -0.05], 0.02), box(1.7, 0.03, 0.12, 0, 5.0, -0.05));
  const m = new THREE.Mesh(merge(parts), M.dark);
  m.castShadow = true;
  g.add(m);
  return g;
}

export function createTrain(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const M = makeMaterials();
  const leafGeo = leafGeometry();
  const leafMats = [M.green, M.gold, M.cream, M.glass];
  const cars = [buildCar(-1, M), buildCar(0, M), buildCar(1, M)];
  const offsets = [-(CAR_LEN + GAP), 0, CAR_LEN + GAP];
  const leaves = [];
  const lamps = [];
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.13, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#8f989f', metalness: 0.9, roughness: 0.35 });
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, 24);
  wheelMesh.castShadow = true;
  wheelMesh.frustumCulled = false;
  group.add(wheelMesh);
  const wheelBase = [];
  cars.forEach((car, ci) => {
    car.group.position.z = offsets[ci];
    group.add(car.group);
    // doors: animated leaves on the platform side (+x), fixed leaves on the far side
    for (const d of car.doors) {
      const zc = (d.z0 + d.z1) / 2;
      for (const half of [-1, 1]) {
        const leaf = new THREE.Mesh(leafGeo, leafMats);
        leaf.position.set(1.36, 0, zc + half * 0.3275);
        leaf.castShadow = true;
        car.group.add(leaf);
        leaves.push({ mesh: leaf, z: zc + half * 0.3275, half });
        const far = new THREE.Mesh(leafGeo, leafMats);
        far.position.set(-1.36, 0, zc + half * 0.3275);
        car.group.add(far);
      }
    }
    for (const bz of [-5.2, 5.2]) for (const dz of [-0.9, 0.9]) for (const side of [-1, 1]) wheelBase.push([side * 0.72, 0.42, offsets[ci] + bz + dz]);
    if (car.noseDir !== 0) {
      const nd = car.noseDir;
      const z = nd * HALF_LEN;
      // flat panel lying on the raked front face
      const quad = (y0, y1, xa, xb, off, mat) => {
        const pt = (y, x) => new THREE.Vector3(x, y > 2.8 ? 2.8 + (y - 2.8) * 0.7 : y, z - nd * 0.35 * ((y - 1.0) / 2.2) + nd * off);
        const p = [pt(y0, xa), pt(y0, xb), pt(y1, xb), pt(y1, xa)];
        const pos = [];
        const uv = [];
        const order = nd < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
        for (const i of order) {
          pos.push(p[i].x, p[i].y, p[i].z);
          uv.push((i === 1 || i === 2) === nd > 0 ? 1 : 0, i >= 2 ? 1 : 0);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat);
        car.group.add(m);
        return m;
      };
      quad(2.83, 3.1, -0.62, 0.62, 0.012, M.sign);
      for (const sx of [-0.78, 0.78]) {
        quad(1.14, 1.42, sx - 0.14, sx + 0.14, 0.014, M.head);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.178, 24), M.gold);
        ring.position.set(sx, 1.28, z - nd * 0.0445 + nd * 0.012);
        ring.rotation.y = nd < 0 ? Math.PI : 0;
        car.group.add(ring);
      }
      for (const sx of [-1.04, 1.04]) quad(1.18, 1.38, sx - 0.09, sx + 0.09, 0.014, M.tail);
      // headlight beam
      const cone = new THREE.CylinderGeometry(0.12, 2.4, 16, 20, 1, true);
      cone.translate(0, -8, 0);
      cone.rotateX(nd > 0 ? -Math.PI / 2 : Math.PI / 2);
      const beam = new THREE.Mesh(cone, M.beam);
      beam.position.set(0, 1.28, z + nd * 0.05);
      beam.rotation.x = nd > 0 ? 0.045 : -0.045;
      beam.visible = false;
      car.group.add(beam);
      lamps.push({ mesh: beam, dir: nd });
    }
  });
  group.add(pantograph(M));

  // spray thrown up by the wheels when the train runs through the sea
  const MAXP = 700;
  const pPos = new Float32Array(MAXP * 3);
  const pSize = new Float32Array(MAXP);
  const pAlpha = new Float32Array(MAXP);
  const pVel = new Float32Array(MAXP * 3);
  const pLife = new Float32Array(MAXP);
  const pMax = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));
  const sprayMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1000 }, uTint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale; void main() { vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vA; uniform vec3 uTint; void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.08, d) * vA; gl_FragColor = vec4(uTint, a); }',
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const spray = new THREE.Points(pGeo, sprayMat);
  spray.frustumCulled = false;
  spray.renderOrder = 5;
  scene.add(spray);
  let pNext = 0;
  let pCarry = 0;

  const Z_TUNNEL = 112;
  const Z_FAR = -620;
  const ACC = 26 / 11;
  const SEQ = [
    { name: 'tunnel', dur: 5 },
    { name: 'arrive', dur: 14 },
    { name: 'dwell', dur: 9 },
    { name: 'depart', dur: 11 + (Math.abs(Z_FAR) - 143) / 26 },
    { name: 'far', dur: 4 },
    { name: 'return', dur: 22 + (Math.abs(Z_FAR) - 286) / 26 },
    { name: 'dwell2', dur: 9 },
    { name: 'tunnelOut', dur: Math.sqrt((2 * Z_TUNNEL) / 2.8) },
  ];
  const cycle = SEQ.reduce((a, s) => a + s.dur, 0);
  const state = { z: 0, dir: -1, speed: 0, door: 0, phase: 'arrive', clock: 9 };
  const fadeMats = [M.green, M.gold, M.cream, M.roof, M.glass, M.inner, M.dark, M.steel, M.floor, M.seat, M.lamp, M.head, M.tail, M.sign, wheelMat];
  const baseOpacity = new Map(fadeMats.map((m) => [m, m.opacity]));
  const tint = new THREE.Color();
  let fade = 1;

  function pose(clock) {
    let t = ((clock % cycle) + cycle) % cycle;
    for (const s of SEQ) {
      if (t <= s.dur) {
        const u = t / s.dur;
        state.phase = s.name;
        if (s.name === 'tunnel') return { z: Z_TUNNEL, door: 0, dir: 1 };
        if (s.name === 'arrive') return { z: Z_TUNNEL * (1 - u) * (1 - u), door: 0, dir: -1 };
        if (s.name === 'dwell' || s.name === 'dwell2') return { z: 0, door: smooth(u, 0.1, 0.22) * (1 - smooth(u, 0.7, 0.82)), dir: s.name === 'dwell' ? -1 : 1 };
        if (s.name === 'depart') return { z: -(t < 11 ? 0.5 * ACC * t * t : 143 + 26 * (t - 11)), door: 0, dir: -1 };
        if (s.name === 'far') return { z: Z_FAR, door: 0, dir: 1 };
        if (s.name === 'return') {
          const cruise = (Math.abs(Z_FAR) - 286) / 26;
          const tau = t - cruise;
          const dist = tau < 0 ? Math.abs(Z_FAR) - 26 * t : 286 - (26 * tau - 0.5 * (26 / 22) * tau * tau);
          return { z: -dist, door: 0, dir: 1 };
        }
        return { z: 0.5 * 2.8 * t * t, door: 0, dir: 1 };
      }
      t -= s.dur;
    }
    return { z: Z_TUNNEL, door: 0, dir: 1 };
  }

  function applyPose(p, dt) {
    const prevZ = state.z;
    state.z = p.z;
    state.door = p.door;
    state.dir = p.dir;
    state.speed = dt > 0 && Math.abs(p.z - prevZ) < 30 ? (p.z - prevZ) / dt : 0;
    if (state.phase === 'dwell' || state.phase === 'dwell2' || state.phase === 'far') state.speed = 0;
    group.position.set(0, railY(p.z), p.z);
    group.rotation.x = Math.atan2(railY(p.z - 20) - railY(p.z + 20), 40);
    for (const l of leaves) {
      l.mesh.position.z = l.z + l.half * 0.62 * p.door;
      l.mesh.position.x = 1.36 + 0.07 * smooth(p.door, 0, 0.3);
    }
  }

  const dummy = new THREE.Object3D();
  let wheelAngle = 0;
  const train = {
    group,
    state,
    SEQ,
    holdFade: null,
    setFade(f) {
      if (f === fade) return;
      fade = f;
      const tr = f < 1;
      for (const m of fadeMats) {
        const want = tr || baseOpacity.get(m) < 1;
        if (m.transparent !== want) {
          m.transparent = want;
          m.needsUpdate = true;
        }
        m.opacity = baseOpacity.get(m) * f;
      }
      group.visible = f > 0.01;
    },
    update(dt, env, view) {
      state.clock += dt;
      const p = pose(state.clock);
      applyPose(p, dt);
      const speed = state.speed;
      const moving = Math.abs(speed) > 0.05;
      const travel = Math.sign(speed) || state.dir;
      wheelAngle += (speed * dt) / 0.42;
      for (let i = 0; i < wheelBase.length; i++) {
        const b = wheelBase[i];
        dummy.position.set(b[0], b[1], b[2]);
        dummy.rotation.set(wheelAngle, 0, 0);
        dummy.updateMatrix();
        wheelMesh.setMatrixAt(i, dummy.matrix);
      }
      wheelMesh.instanceMatrix.needsUpdate = true;

      // lights
      const lights = env.current.lights;
      const front = travel < 0 ? -1 : 1;
      M.head.emissiveIntensity = (0.25 + 3.2 * lights) * (moving ? 1 : 0.6);
      M.tail.emissiveIntensity = (0.15 + 2.4 * lights) * (moving ? 1 : 0.6);
      M.lamp.emissiveIntensity = 0.9 + 2.4 * lights;
      M.inner.color.setRGB(0.78, 0.72, 0.6).lerp(tint.setRGB(1.0, 0.78, 0.5), 0.75 * lights).multiplyScalar(0.55 + 0.45 * env.current.ambInt);
      M.sign.emissiveIntensity = 0.7 + 1.3 * lights;
      for (const l of lamps) l.mesh.visible = lights > 0.25 && l.dir === front && p.z < 70;
      M.beam.uniforms.uOpacity.value = 0.2 * lights;

      // fade into the sea haze at the far end of the run
      this.setFade(this.holdFade ?? 1 - smooth(-p.z, 540, 615));
      U.uTrain.value.set(p.z, moving ? speed : 0, TRAIN_HALF, 0);

      // spray
      if (p.z < -36 && moving) {
        pCarry += dt * 260 * Math.min(1, Math.abs(speed) / 18);
        while (pCarry >= 1) {
          pCarry -= 1;
          const i = pNext;
          pNext = (pNext + 1) % MAXP;
          const b = wheelBase[(Math.random() * wheelBase.length) | 0];
          const side = Math.sign(b[0]);
          const wz = p.z + b[2] + (Math.random() - 0.5) * 1.6;
          if (railY(wz) > -0.15) continue;
          pPos[i * 3] = b[0] + side * (0.1 + Math.random() * 0.5);
          pPos[i * 3 + 1] = 0.02 + Math.random() * 0.15;
          pPos[i * 3 + 2] = wz;
          pVel[i * 3] = side * (0.8 + Math.random() * 2.6);
          pVel[i * 3 + 1] = 1.6 + Math.random() * 3.2 * Math.min(1, Math.abs(speed) / 14);
          pVel[i * 3 + 2] = speed * (0.25 + Math.random() * 0.3);
          pMax[i] = 0.55 + Math.random() * 0.6;
          pLife[i] = pMax[i];
          pSize[i] = 0.1 + Math.random() * 0.24;
        }
      }
      for (let i = 0; i < MAXP; i++) {
        if (pLife[i] <= 0) {
          pAlpha[i] = 0;
          continue;
        }
        pLife[i] -= dt;
        pVel[i * 3 + 1] -= 9.8 * dt;
        pPos[i * 3] += pVel[i * 3] * dt;
        pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
        pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        if (pPos[i * 3 + 1] < -0.05) pLife[i] = 0;
        pAlpha[i] = Math.min(1, (pLife[i] / pMax[i]) * 2.2) * 0.8;
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.aSize.needsUpdate = true;
      pGeo.attributes.aAlpha.needsUpdate = true;
      sprayMat.uniforms.uScale.value = view.h / (2 * Math.tan(THREE.MathUtils.degToRad(view.fov) / 2));
      const c = env.current;
      sprayMat.uniforms.uTint.value.copy(c.skyAmb).multiplyScalar(0.75 * c.ambInt).add(tint.copy(c.sunCol).multiplyScalar(0.5 * c.sunInt));
    },
    setClock(t) {
      state.clock = t;
    },
    debugSet(phase) {
      const find = (name) => SEQ.findIndex((s) => s.name === name);
      const set = (name, u) => {
        let t = 0;
        for (let i = 0; i < find(name); i++) t += SEQ[i].dur;
        state.clock = t + SEQ[find(name)].dur * u;
      };
      if (phase === 'stop') set('dwell', 0.45);
      else if (phase === 'run') set('depart', 0.12);
      else if (phase === 'sea') set('depart', 0.45);
      else if (phase === 'mid') set('depart', 0.75);
      else if (phase === 'far') set('far', 0.5);
      else if (phase === 'back') set('return', 0.5);
      else if (phase === 'arrive') set('arrive', 0.45);
      else if (phase === 'tunnel') set('tunnel', 0.5);
      else if (phase === 'leave') set('tunnelOut', 0.6);
      const p = pose(state.clock);
      applyPose(p, 0);
    },
  };
  applyPose(pose(state.clock), 0);
  return train;
}
