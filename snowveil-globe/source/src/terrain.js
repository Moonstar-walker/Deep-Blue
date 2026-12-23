import * as THREE from 'three';
import { GLOBE, RIVER, CABIN, HERO_TREE, REINDEER } from './config.js';
import { clamp, lerp, smoothstep, fbm } from './util.js';

const _pts = RIVER.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
export const riverCurve = new THREE.CatmullRomCurve3(_pts, false, 'catmullrom', 0.5);

export function riverHalfWidth(t) {
  return 0.43 + 0.11 * Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 0.8) + 0.022 * Math.sin(t * 17.0 + 0.6);
}

export const RIVER_SAMPLES = 88;
const riverSamples = [];
for (let i = 0; i <= RIVER_SAMPLES; i++) {
  const t = i / RIVER_SAMPLES;
  const p = riverCurve.getPoint(t);
  riverSamples.push({ x: p.x, z: p.z, t, hw: riverHalfWidth(t) });
}

export function riverInfo(x, z) {
  let best = 1e9;
  let hw = 0.5;
  let t = 0;
  for (let i = 0; i < riverSamples.length; i++) {
    const s = riverSamples[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      hw = s.hw;
      t = s.t;
    }
  }
  return { dist: Math.sqrt(best), hw, t };
}

export function riverFrame(t) {
  const c = clamp(t, 0, 1);
  const p = riverCurve.getPoint(c);
  const tan = riverCurve.getTangent(c);
  const len = Math.hypot(tan.x, tan.z) || 1;
  const tx = tan.x / len;
  const tz = tan.z / len;
  return { x: p.x, z: p.z, tx, tz, nx: -tz, nz: tx, hw: riverHalfWidth(c) };
}

export function snowHeightAt(x, z) {
  const r = Math.hypot(x, z);
  let y = GLOBE.snowBase;
  y += 0.06 * fbm(x * 0.52 + 2.1, z * 0.52 - 1.3, 3, 7) - 0.028;
  y += 0.036 * Math.sin(x * 1.55 + 0.4) * Math.cos(z * 1.25 - 0.3);
  y += 0.018 * Math.sin(x * 2.6 + z * 1.9 + 1.2);
  y += 0.34 * Math.exp(-((x + 0.95) * (x + 0.95) + (z + 2.75) * (z + 2.75)) / 1.45);
  y += 0.16 * Math.exp(-((x - 2.55) * (x - 2.55) + (z + 2.3) * (z + 2.3)) / 1.1);
  y += 0.12 * Math.exp(-((x + 3.15) * (x + 3.15) + (z + 0.3) * (z + 0.3)) / 0.9);

  const rim = smoothstep(3.18, 3.7, r) * (0.72 + 0.28 * Math.sin(Math.atan2(z, x) * 5.0 + 0.8));
  y += rim * 0.34;

  const padCabin = 1 - smoothstep(1.74, 2.4, Math.hypot(x - CABIN.x, z - CABIN.z));
  y = lerp(y, 2.665, padCabin);
  const padTree = 1 - smoothstep(0.42, 1.02, Math.hypot(x - HERO_TREE.x, z - HERO_TREE.z));
  y = lerp(y, 2.665, padTree * 0.92);
  const padDeer = 1 - smoothstep(0.72, 1.35, Math.hypot(x - REINDEER.x, z - REINDEER.z));
  y = lerp(y, 2.7, padDeer * 0.85);

  const ri = riverInfo(x, z);
  const edge = ri.hw + 0.46;
  if (ri.dist < edge) {
    const bankK = clamp((ri.dist - ri.hw) / 0.46, 0, 1);
    y += Math.sin(bankK * Math.PI) * 0.095;
    const carve = 1 - smoothstep(ri.hw * 0.5, ri.hw + 0.06, ri.dist);
    y = lerp(y, RIVER.surfaceY - 0.055, carve);
  }
  return y;
}

const GRID_N = 60;
const GRID_MIN = -4.25;
const GRID_MAX = 4.25;
const heightGrid = new Float32Array((GRID_N + 1) * (GRID_N + 1));
for (let j = 0; j <= GRID_N; j++) {
  for (let i = 0; i <= GRID_N; i++) {
    const x = lerp(GRID_MIN, GRID_MAX, i / GRID_N);
    const z = lerp(GRID_MIN, GRID_MAX, j / GRID_N);
    heightGrid[j * (GRID_N + 1) + i] = snowHeightAt(x, z);
  }
}

export function groundHeightFast(x, z) {
  const gx = clamp(((x - GRID_MIN) / (GRID_MAX - GRID_MIN)) * GRID_N, 0, GRID_N - 0.001);
  const gz = clamp(((z - GRID_MIN) / (GRID_MAX - GRID_MIN)) * GRID_N, 0, GRID_N - 0.001);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const row = GRID_N + 1;
  const a = heightGrid[iz * row + ix];
  const b = heightGrid[iz * row + ix + 1];
  const c = heightGrid[(iz + 1) * row + ix];
  const d = heightGrid[(iz + 1) * row + ix + 1];
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

export function buildSnowTerrain(snowMat) {
  const rings = 46;
  const segs = 112;
  const R = 4.05;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  const cHigh = new THREE.Color('#fbfdff');
  const cMid = new THREE.Color('#e8f1fb');
  const cLow = new THREE.Color('#c9dbed');
  const cWet = new THREE.Color('#a9c4dc');

  const pushVertex = (x, z) => {
    const y = snowHeightAt(x, z);
    positions.push(x, y, z);
    const ri = riverInfo(x, z);
    const wet = 1 - smoothstep(ri.hw * 0.85, ri.hw + 0.55, ri.dist);
    const noise = fbm(x * 1.9 + 4.2, z * 1.9 - 2.4, 3, 21);
    const heightK = clamp((y - 2.6) / 0.62, 0, 1);
    const col = cMid.clone();
    col.lerp(cHigh, clamp(0.25 + heightK * 0.75 + (noise - 0.5) * 0.25, 0, 1));
    col.lerp(cLow, clamp((0.5 - heightK) * 0.55 + Math.max(0, 0.44 - noise) * 0.5, 0, 1));
    col.lerp(cWet, wet * 0.8);
    colors.push(col.r, col.g, col.b);
    uvs.push(x / (R * 2) + 0.5, z / (R * 2) + 0.5);
  };

  pushVertex(0, 0);
  for (let ring = 1; ring <= rings; ring++) {
    const rr = Math.pow(ring / rings, 0.92) * R;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const wobble = 1 + 0.006 * Math.sin(a * 7 + 0.6);
      pushVertex(Math.cos(a) * rr * wobble, Math.sin(a) * rr * wobble);
    }
  }

  for (let s = 0; s < segs; s++) {
    const a = 1 + s;
    const b = 1 + ((s + 1) % segs);
    indices.push(0, b, a);
  }
  for (let ring = 1; ring < rings; ring++) {
    const baseA = 1 + (ring - 1) * segs;
    const baseB = 1 + ring * segs;
    for (let s = 0; s < segs; s++) {
      const s2 = (s + 1) % segs;
      const a0 = baseA + s;
      const a1 = baseA + s2;
      const b0 = baseB + s;
      const b1 = baseB + s2;
      indices.push(a0, a1, b0);
      indices.push(a1, b1, b0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, snowMat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'snowTerrain';

  const collarPts = [
    new THREE.Vector2(4.07, 3.02),
    new THREE.Vector2(4.1, 2.9),
    new THREE.Vector2(4.04, 2.74),
    new THREE.Vector2(3.94, 2.6),
    new THREE.Vector2(3.93, 2.5),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPts, 112);
  const collar = new THREE.Mesh(collarGeo, snowMat);
  collar.receiveShadow = true;
  collar.name = 'snowCollar';

  const group = new THREE.Group();
  group.add(mesh, collar);
  return { group, mesh, collar };
}

export function buildRiverGeometry(segments = 128, across = 6) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const f = riverFrame(t);
    const wobble = 1 + 0.08 * Math.sin(t * 21.0 + 0.8) + 0.05 * Math.sin(t * 47.0);
    const hw = f.hw * wobble + 0.05;
    for (let j = 0; j < across; j++) {
      const v = j / (across - 1);
      const side = (v - 0.5) * 2;
      const x = f.x + f.nx * side * hw;
      const z = f.z + f.nz * side * hw;
      const edgeLift = Math.pow(Math.abs(side), 3) * 0.035;
      const y = RIVER.surfaceY + Math.sin(t * 28 + side * 2.2) * 0.007 + edgeLift;
      positions.push(x, y, z);
      uvs.push(t * 6.5, v);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < across - 1; j++) {
      const a = i * across + j;
      const b = a + across;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}