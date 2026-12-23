import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CABIN } from './config.js';
import {
  clamp,
  lerp,
  smoothstep,
  damp,
  easeInOutCubic,
  mat4,
  boxPart,
  mergeParts,
  fbm,
  hash2,
  mulberry32,
  colorMixHex,
} from './util.js';
import { snowHeightAt } from './terrain.js';
import {
  makeBarkTexture,
  makeLogEndTexture,
  makeRoofTexture,
  makeWoodPlankTexture,
  makeBrickTexture,
  makeCarpetTexture,
  makeFlameTexture,
  makeGlowTexture,
  makeSoftDotTexture,
} from './textures.js';

const LOG_R = 0.072;
const GAP = 0.143;
const ROWS = 10;

function makeWallLogs(partsBark, partsEnd, axis, fixed, spanA, spanB, y, radius, openings = []) {
  let segs = [[spanA, spanB]];
  for (const op of openings) {
    if (y + radius * 1.2 > op.a0 && y - radius * 1.2 < op.a1) {
      const next = [];
      for (const [s0, s1] of segs) {
        if (op.b1 <= s0 || op.b0 >= s1) {
          next.push([s0, s1]);
          continue;
        }
        if (op.b0 > s0) next.push([s0, op.b0]);
        if (op.b1 < s1) next.push([op.b1, s1]);
      }
      segs = next;
    }
  }
  for (const [s0, s1] of segs) {
    const len = s1 - s0;
    if (len < 0.05) continue;
    const mid = (s0 + s1) / 2;
    const g = new THREE.CylinderGeometry(radius, radius, len, 12, 1, true);
    const uv = g.attributes.uv;
    const uRep = Math.max(1, Math.round((Math.PI * 2 * radius) / 0.34));
    const vRep = Math.max(1, Math.round(len / 0.42));
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
    }
    if (axis === 'x') {
      g.rotateZ(Math.PI / 2);
      g.translate(mid, y, fixed);
    } else {
      g.rotateX(Math.PI / 2);
      g.translate(fixed, y, mid);
    }
    partsBark.push({ geometry: g, matrix: null });

    const capR = radius * 0.965;
    for (const end of [s0, s1]) {
      const cg = new THREE.CircleGeometry(capR, 12);
      if (axis === 'x') {
        cg.rotateY(end === s0 ? -Math.PI / 2 : Math.PI / 2);
        cg.translate(end, y, fixed);
      } else {
        if (end === s0) cg.rotateY(Math.PI);
        cg.translate(fixed, y, end);
      }
      partsEnd.push({ geometry: cg, matrix: null });
    }
  }
}

function roundedSnowGeo(w, h, d, r, seed = 1) {
  const g = new RoundedBoxGeometry(w, h, d, 4, r);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = fbm(x * 1.9 + seed * 2.1, z * 1.9 + seed, 2, 31) - 0.5;
    const k = clamp((y + h * 0.5) / h, 0, 1);
    pos.setY(i, y + n * 0.075 * (0.35 + k * 0.65));
    pos.setX(i, x + Math.sin(z * 2.3 + seed) * 0.012);
  }
  g.computeVertexNormals();
  return g;
}

function makeWreath(mats) {
  const g = new THREE.Group();
  g.name = 'windowWreath';
  const rand = mulberry32(818);
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x224a3a, roughness: 0.88, metalness: 0.02 });
  const twigDark = new THREE.MeshStandardMaterial({ color: 0x17352b, roughness: 0.9 });
  const berryMat = new THREE.MeshPhysicalMaterial({ color: 0xb21f2c, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.8 });
  const goldMat = mats.goldMat;
  const bowMat = new THREE.MeshPhysicalMaterial({ color: 0xa51f2d, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color(0xff9a9a), sheenRoughness: 0.5 });

  const ringParts = [];
  const sprigParts = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 0.205 + (rand() - 0.5) * 0.022;
    const s = 0.05 + rand() * 0.025;
    const base = new THREE.IcosahedronGeometry(1, 0);
    sprigParts.push({
      geometry: base,
      matrix: mat4(Math.cos(a) * r, Math.sin(a) * r, (rand() - 0.5) * 0.035, rand() * 3, rand() * 3, a, s * 1.5, s, s * 1.25),
    });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const cone = new THREE.ConeGeometry(0.018, 0.11 + rand() * 0.05, 5);
    sprigParts.push({
      geometry: cone,
      matrix: mat4(Math.cos(a) * 0.275, Math.sin(a) * 0.275, rand() * 0.03, 0, 0, a - Math.PI / 2 + (rand() - 0.5) * 0.5),
    });
  }
  const ringBack = new THREE.Mesh(mergeParts(sprigParts), twigMat);
  ringBack.castShadow = true;
  g.add(ringBack);

  const twigParts = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const box = new THREE.BoxGeometry(0.055, 0.028, 0.026);
    twigParts.push({ geometry: box, matrix: mat4(Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0.045, 0.2, 0.2, a + 0.7) });
  }
  const twigs = new THREE.Mesh(mergeParts(twigParts), twigDark);
  g.add(twigs);

  const berryParts = [];
  const berryGeo = new THREE.SphereGeometry(0.025, 8, 6);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.13 + (rand() - 0.5) * 0.15;
    const r = 0.205 + (rand() - 0.5) * 0.035;
    berryParts.push({ geometry: berryGeo, matrix: mat4(Math.cos(a) * r, Math.sin(a) * r, 0.065, 0, 0, 0, 1, 1, 1) });
  }
  const berries = new THREE.Mesh(mergeParts(berryParts), berryMat);
  g.add(berries);

  const ornParts = [];
  const ornGeo = new THREE.SphereGeometry(0.032, 10, 8);
  const ornAngles = [0.6, 1.9, 3.3, 4.6, 5.7];
  for (const a of ornAngles) {
    ornParts.push({ geometry: ornGeo, matrix: mat4(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.068) });
  }
  const orns = new THREE.Mesh(mergeParts(ornParts), goldMat);
  g.add(orns);

  const bowParts = [];
  const loopGeo = new THREE.TorusGeometry(0.07, 0.026, 8, 20);
  for (const s of [-1, 1]) {
    bowParts.push({ geometry: loopGeo, matrix: mat4(s * 0.068, -0.225, 0.075, 0, 0, s * 0.55, 1.15, 0.8, 0.55) });
    const tail = new THREE.ConeGeometry(0.032, 0.17, 6);
    bowParts.push({ geometry: tail, matrix: mat4(s * 0.055, -0.34, 0.07, 0.1, 0, s * 0.35 + Math.PI, 0.75, 1, 0.5) });
  }
  const bow = new THREE.Mesh(mergeParts(bowParts), bowMat);
  bow.castShadow = true;
  g.add(bow);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), bowMat);
  knot.position.set(0, -0.225, 0.085);
  knot.scale.set(1, 0.85, 0.7);
  g.add(knot);
  return g;
}

function buildDoor(mats) {
  const pivot = new THREE.Group();
  pivot.name = 'doorPivot';
  const { cx, w, h, hingeX } = CABIN.door;
  pivot.position.set(hingeX, CABIN.floorY, CABIN.d / 2 + 0.055);
  pivot.userData = { hingeX, width: w, height: h, centerX: cx };

  const panelMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: mats.doorWoodTex, roughness: 0.62, metalness: 0.04, clearcoat: 0.35, clearcoatRoughness: 0.4, envMapIntensity: 0.5 });
  const panel = new THREE.Mesh(new RoundedBoxGeometry(w - 0.015, h - 0.012, 0.062, 3, 0.025), panelMat);
  panel.position.set(w / 2, h / 2, 0);
  panel.castShadow = true;
  panel.receiveShadow = true;
  pivot.add(panel);

  const trimParts = [];
  for (const sx of [0.055, w - 0.055]) {
    trimParts.push(boxPart(0.045, h - 0.08, 0.024, sx, h / 2, 0.04));
  }
  for (const sy of [0.06, h * 0.52, h - 0.06]) {
    trimParts.push(boxPart(w - 0.1, 0.045, 0.024, w / 2, sy, 0.04));
  }
  const trim = new THREE.Mesh(mergeParts(trimParts), mats.darkWoodMat);
  trim.castShadow = true;
  pivot.add(trim);

  const ironParts = [];
  for (const sy of [0.22, h - 0.22]) {
    ironParts.push(boxPart(0.26, 0.052, 0.018, 0.14, sy, 0.045));
    const kg = new THREE.CircleGeometry(0.026, 10);
    ironParts.push({ geometry: kg, matrix: mat4(0.018, sy, 0.055, 0, 0, 0) });
  }
  const iron = new THREE.Mesh(mergeParts(ironParts), mats.ironMat);
  pivot.add(iron);

  const handleParts = [];
  const ring = new THREE.TorusGeometry(0.052, 0.015, 8, 20);
  handleParts.push({ geometry: ring, matrix: mat4(w - 0.085, h * 0.5, 0.06, 0, 0, 0) });
  const plate = new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12);
  handleParts.push({ geometry: plate, matrix: mat4(w - 0.085, h * 0.5 + 0.03, 0.045, Math.PI / 2, 0, 0) });
  const handle = new THREE.Mesh(mergeParts(handleParts), mats.brassMat);
  handle.castShadow = true;
  pivot.add(handle);

  const kick = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.075, 0.02), mats.brassMat);
  kick.position.set(w / 2, 0.11, 0.04);
  pivot.add(kick);

  const smallWreath = makeWreath(mats);
  smallWreath.scale.setScalar(0.62);
  smallWreath.position.set(w / 2, h * 0.68, 0.058);
  pivot.add(smallWreath);
  return pivot;
}

function buildChimney(mats) {
  const g = new THREE.Group();
  g.name = 'chimney';
  const ch = CABIN.chimney;
  const body = new THREE.Mesh(new RoundedBoxGeometry(ch.w, ch.topY - ch.bottomY, ch.d, 2, 0.03), mats.brickMat);
  body.position.set(ch.x, (ch.topY + ch.bottomY) / 2, ch.z);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const cap = new THREE.Mesh(new RoundedBoxGeometry(ch.w + 0.11, 0.085, ch.d + 0.11, 2, 0.025), mats.stoneCapMat);
  cap.position.set(ch.x, ch.topY + 0.035, ch.z);
  cap.castShadow = true;
  g.add(cap);
  const snow = new THREE.Mesh(roundedSnowGeo(ch.w + 0.1, 0.09, ch.d + 0.1, 0.045, 7), mats.snowMat);
  snow.position.set(ch.x, ch.topY + 0.125, ch.z);
  snow.castShadow = true;
  snow.receiveShadow = true;
  g.add(snow);
  return g;
}

function buildPorch(mats) {
  const g = new THREE.Group();
  g.name = 'porch';
  const p = CABIN.porch;
  const deckMat = mats.porchWoodMat;
  const deck = new THREE.Mesh(new RoundedBoxGeometry(p.x1 - p.x0, 0.085, p.z1 - p.z0, 2, 0.02), deckMat);
  deck.position.set((p.x0 + p.x1) / 2, p.y - 0.02, (p.z0 + p.z1) / 2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  const step1 = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.085, 0.26, 2, 0.018), deckMat);
  step1.position.set(CABIN.door.cx, 0.105, 1.79);
  step1.castShadow = true;
  step1.receiveShadow = true;
  g.add(step1);
  const step2 = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.07, 0.24, 2, 0.018), deckMat);
  step2.position.set(CABIN.door.cx, 0.04, 2.02);
  step2.castShadow = true;
  step2.receiveShadow = true;
  g.add(step2);

  const postParts = [];
  for (const px of [p.x0 + 0.04, p.x1 - 0.04]) {
    postParts.push(boxPart(0.08, 1.12, 0.08, px, p.y + 0.56, p.z1 - 0.04));
  }
  const posts = new THREE.Mesh(mergeParts(postParts), mats.beamMat);
  posts.castShadow = true;
  posts.receiveShadow = true;
  g.add(posts);

  const canopyAngle = 0.26;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(p.x1 - p.x0 + 0.16, 0.065, 0.72), mats.roofMat);
  canopy.position.set((p.x0 + p.x1) / 2 + 0.02, 1.355, 1.38);
  canopy.rotation.x = canopyAngle;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(p.x1 - p.x0 + 0.18, 0.075, 0.06), mats.darkWoodMat);
  fascia.position.set((p.x0 + p.x1) / 2 + 0.02, 1.25, 1.72);
  fascia.rotation.x = canopyAngle;
  fascia.castShadow = true;
  g.add(fascia);

  const cSnow = new THREE.Mesh(roundedSnowGeo(p.x1 - p.x0 + 0.04, 0.11, 0.56, 0.05, 14), mats.snowMat);
  cSnow.position.set((p.x0 + p.x1) / 2 + 0.02, 1.445, 1.36);
  cSnow.rotation.x = canopyAngle;
  cSnow.castShadow = true;
  cSnow.receiveShadow = true;
  g.add(cSnow);

  const snowParts = [];
  const snowBlob = new THREE.SphereGeometry(1, 12, 8);
  for (const px of [p.x0 + 0.04, p.x1 - 0.04]) {
    snowParts.push({ geometry: snowBlob, matrix: mat4(px, p.y + 1.14, p.z1 - 0.04, 0, 0, 0, 0.085, 0.04, 0.085) });
  }
  snowParts.push({ geometry: snowBlob, matrix: mat4(0.27, 0.15, 1.76, 0, 0.4, 0, 0.14, 0.035, 0.1) });
  snowParts.push({ geometry: snowBlob, matrix: mat4(1.11, 0.15, 1.76, 0, 0.4, 0, 0.11, 0.03, 0.085) });
  snowParts.push({ geometry: snowBlob, matrix: mat4(0.4, 0.09, 2.08, 0, 0.4, 0, 0.14, 0.032, 0.09) });
  const smallSnow = new THREE.Mesh(mergeParts(snowParts), mats.snowMat);
  smallSnow.castShadow = true;
  smallSnow.receiveShadow = true;
  g.add(smallSnow);

  const iceParts = [];
  const iceGeo = new THREE.ConeGeometry(0.03, 1, 6);
  const rand = mulberry32(55);
  for (let i = 0; i < 8; i++) {
    const x = 0.14 + rand() * 1.02;
    const len = 0.13 + rand() * 0.19;
    iceParts.push({ geometry: iceGeo, matrix: mat4(x, 1.245 - len * 0.5, 1.725 + (rand() - 0.5) * 0.02, Math.PI, 0, 0, 0.8 + rand() * 0.5, len, 0.8 + rand() * 0.5) });
  }
  const icicles = new THREE.Mesh(mergeParts(iceParts), mats.iceMat);
  g.add(icicles);

  return g;
}

function buildWalls(mats) {
  const g = new THREE.Group();
  const { w, d, floorY, wallH } = CABIN;
  const partsBark = [];
  const partsEnd = [];
  const frontOps = [
    { a0: CABIN.door.y0 ?? floorY, a1: floorY + CABIN.door.h, b0: CABIN.door.cx - CABIN.door.w / 2 - 0.02, b1: CABIN.door.cx + CABIN.door.w / 2 + 0.02 },
    { a0: CABIN.frontWin.y0, a1: CABIN.frontWin.y1, b0: CABIN.frontWin.cx - CABIN.frontWin.w / 2 - 0.02, b1: CABIN.frontWin.cx + CABIN.frontWin.w / 2 + 0.02 },
  ];
  const rightOps = [{ a0: CABIN.sideWin.y0, a1: CABIN.sideWin.y1, b0: CABIN.sideWin.cz - CABIN.sideWin.w / 2 - 0.02, b1: CABIN.sideWin.cz + CABIN.sideWin.w / 2 + 0.02 }];
  const leftOps = [{ a0: CABIN.leftWin.y0, a1: CABIN.leftWin.y1, b0: CABIN.leftWin.cz - CABIN.leftWin.w / 2 - 0.02, b1: CABIN.leftWin.cz + CABIN.leftWin.w / 2 + 0.02 }];

  for (let i = 0; i < ROWS; i++) {
    const yFB = floorY + LOG_R + i * GAP;
    makeWallLogs(partsBark, partsEnd, 'x', d / 2, -w / 2 - 0.18, w / 2 + 0.18, yFB, LOG_R, frontOps);
    makeWallLogs(partsBark, partsEnd, 'x', -d / 2, -w / 2 - 0.2, w / 2 + 0.2, yFB, LOG_R, []);
    const yS = yFB + GAP * 0.5;
    makeWallLogs(partsBark, partsEnd, 'z', w / 2, -d / 2 - 0.18, d / 2 + 0.18, yS, LOG_R, rightOps);
    makeWallLogs(partsBark, partsEnd, 'z', -w / 2, -d / 2 - 0.18, d / 2 + 0.18, yS, LOG_R, leftOps);
  }
  const logs = new THREE.Mesh(mergeParts(partsBark), mats.barkMat);
  logs.castShadow = true;
  logs.receiveShadow = true;
  g.add(logs);
  const ends = new THREE.Mesh(mergeParts(partsEnd), mats.logEndMat);
  ends.castShadow = true;
  g.add(ends);

  const ridgeY = wallH + CABIN.roofH;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, wallH - 0.02);
  shape.lineTo(w / 2, wallH - 0.02);
  shape.lineTo(0, ridgeY);
  shape.closePath();
  const gableGeo = new THREE.ShapeGeometry(shape);
  const uv = gableGeo.attributes.uv;
  const pos = gableGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / 1.1 + 0.5, (pos.getY(i) - wallH) / 1.1);
  }
  const gableF = new THREE.Mesh(gableGeo, mats.gableMat);
  gableF.position.z = d / 2 - 0.01;
  gableF.castShadow = true;
  gableF.receiveShadow = true;
  g.add(gableF);
  const gableB = new THREE.Mesh(gableGeo.clone(), mats.gableMat);
  gableB.position.z = -d / 2 + 0.01;
  gableB.rotation.y = Math.PI;
  gableB.castShadow = true;
  g.add(gableB);

  const ventGroup = new THREE.Group();
  const ventRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 10, 28), mats.trimMat);
  const ventGlass = new THREE.Mesh(new THREE.CircleGeometry(0.155, 24), mats.atticGlowMat);
  ventGroup.add(ventRing, ventGlass);
  ventGroup.position.set(0, wallH + CABIN.roofH * 0.4, d / 2 + 0.012);
  g.add(ventGroup);
  const ventBars = [];
  for (let i = 0; i < 4; i++) ventBars.push(boxPart(0.028, 0.31, 0.02, 0, 0, 0.018, 0, 0, (i * Math.PI) / 4));
  const bars = new THREE.Mesh(mergeParts(ventBars), mats.darkWoodMat);
  ventGroup.add(bars);

  return { group: g, ventGlass };
}

function buildRoof(mats) {
  const g = new THREE.Group();
  g.name = 'roof';
  const { w, d, wallH, roofH, overhangX, overhangZ } = CABIN;
  const angle = Math.atan(roofH / (d / 2));
  const ridgeY = wallH + roofH;
  const slopeBase = Math.hypot(roofH, d / 2);
  const slopeLen = slopeBase + overhangZ / Math.cos(angle);
  const width = w + overhangX * 2;
  const iceParts = [];

  for (const sign of [1, -1]) {
    const sg = new THREE.Group();
    sg.position.set(0, ridgeY, 0);
    sg.rotation.x = sign * angle;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.075, slopeLen), mats.roofMat);
    slab.position.set(0, -0.038, sign * slopeLen * 0.5);
    slab.castShadow = true;
    slab.receiveShadow = true;
    sg.add(slab);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.085, 0.07), mats.darkWoodMat);
    fascia.position.set(0, -0.06, sign * (slopeLen - 0.035));
    fascia.castShadow = true;
    sg.add(fascia);

    const snow = new THREE.Mesh(roundedSnowGeo(width * 0.92, 0.16, slopeLen * 0.82, 0.075, sign > 0 ? 3 : 9), mats.snowMat);
    snow.position.set(0, 0.085, sign * slopeLen * 0.445);
    snow.castShadow = true;
    snow.receiveShadow = true;
    sg.add(snow);

    const rand = mulberry32(sign > 0 ? 19 : 29);
    const droopParts = [];
    const blob = new THREE.SphereGeometry(1, 12, 8);
    for (let i = 0; i < 8; i++) {
      const x = -width * 0.4 + (i / 7) * width * 0.8 + (rand() - 0.5) * 0.1;
      const zm = slopeLen * 0.66 - (rand() * 0.06);
      const edge = slopeLen * 0.445 + slopeLen * 0.41;
      droopParts.push({
        geometry: blob,
        matrix: mat4(x, 0.055 + (rand() - 0.5) * 0.02, sign * (edge - 0.02 + (rand() - 0.5) * 0.05), 0, rand() * 3, 0, 0.16 + rand() * 0.1, 0.075 + rand() * 0.045, 0.14 + rand() * 0.08),
      });
    }
    for (let i = 0; i < 5; i++) {
      const x = (rand() - 0.5) * width * 0.72;
      droopParts.push({
        geometry: blob,
        matrix: mat4(x, 0.125, sign * (slopeLen * (0.25 + rand() * 0.32)), 0, rand() * 4, 0, 0.2 + rand() * 0.16, 0.05 + rand() * 0.03, 0.24 + rand() * 0.16),
      });
    }
    const droop = new THREE.Mesh(mergeParts(droopParts), mats.snowMat);
    droop.castShadow = true;
    droop.receiveShadow = true;
    sg.add(droop);
    g.add(sg);
  }

  const eaveZ = slopeLen * Math.cos(angle);
  const eaveY = ridgeY - slopeLen * Math.sin(angle);
  const iceGeo = new THREE.ConeGeometry(0.031, 1, 6);
  const rand = mulberry32(191);
  for (let i = 0; i < 15; i++) {
    const x = -width * 0.45 + (i / 14) * width * 0.9 + (rand() - 0.5) * 0.07;
    if (x > 0.16 && x < 1.14) continue;
    const len = 0.12 + rand() * 0.24;
    iceParts.push({
      geometry: iceGeo,
      matrix: mat4(x, eaveY - 0.04 - len * 0.5, eaveZ + 0.01 + rand() * 0.03, Math.PI, 0, 0, 0.8 + rand() * 0.5, len, 0.8 + rand() * 0.5),
    });
  }
  for (let i = 0; i < 8; i++) {
    const x = -width * 0.42 + (i / 7) * width * 0.84 + (rand() - 0.5) * 0.08;
    const len = 0.1 + rand() * 0.2;
    iceParts.push({
      geometry: iceGeo,
      matrix: mat4(x, eaveY - 0.04 - len * 0.5, -(eaveZ - 0.01) - rand() * 0.03, Math.PI, 0, 0, 0.8 + rand() * 0.5, len, 0.8 + rand() * 0.5),
    });
  }
  const icicleMesh = new THREE.Mesh(mergeParts(iceParts), mats.iceMat);
  icicleMesh.castShadow = false;
  g.add(icicleMesh);

  const ridge = new THREE.Mesh(new RoundedBoxGeometry(width + 0.08, 0.11, 0.16, 2, 0.035), mats.darkWoodMat);
  ridge.position.set(0, ridgeY + 0.035, 0);
  ridge.castShadow = true;
  g.add(ridge);
  const ridgeSnow = new THREE.Mesh(roundedSnowGeo(width * 0.86, 0.12, 0.22, 0.055, 22), mats.snowMat);
  ridgeSnow.position.set(0, ridgeY + 0.12, 0);
  ridgeSnow.castShadow = true;
  ridgeSnow.receiveShadow = true;
  g.add(ridgeSnow);
  return g;
}

function buildWindowFrame(w, h, mats, withBottomSill = true) {
  const g = new THREE.Group();
  const trim = 0.065;
  const parts = [];
  parts.push(boxPart(w + trim * 2, trim, 0.11, 0, h / 2 + trim / 2, 0));
  parts.push(boxPart(w + trim * 2, trim, 0.11, 0, -h / 2 - trim / 2, 0));
  parts.push(boxPart(trim, h, 0.11, -w / 2 - trim / 2, 0, 0));
  parts.push(boxPart(trim, h, 0.11, w / 2 + trim / 2, 0, 0));
  parts.push(boxPart(0.04, h, 0.065, 0, 0, 0.015));
  parts.push(boxPart(w, 0.04, 0.065, 0, 0.01, 0.015));
  if (withBottomSill) parts.push(boxPart(w + 0.24, 0.055, 0.17, 0, -h / 2 - trim - 0.022, 0.035));
  const frame = new THREE.Mesh(mergeParts(parts), mats.trimMat);
  frame.castShadow = true;
  frame.receiveShadow = true;
  g.add(frame);
  return g;
}

function buildLantern(mats, glowTex) {
  const g = new THREE.Group();
  g.name = 'porchLantern';
  const armParts = [
    boxPart(0.045, 0.045, 0.24, 0, 0.33, -0.08),
    boxPart(0.045, 0.045, 0.1, 0, 0.24, 0.02),
  ];
  const arm = new THREE.Mesh(mergeParts(armParts), mats.ironMat);
  g.add(arm);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6), mats.ironMat);
  chain.position.set(0, 0.15, 0.02);
  g.add(chain);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.09, 8), mats.ironMat);
  cap.position.set(0, 0.055, 0.02);
  cap.castShadow = true;
  g.add(cap);
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 12), mats.ironMat);
  topRing.position.set(0, 0.11, 0.02);
  g.add(topRing);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.19, 8), mats.lanternGlassMat);
  glass.position.set(0, -0.08, 0.02);
  g.add(glass);
  const cageParts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    cageParts.push(boxPart(0.012, 0.2, 0.012, Math.cos(a) * 0.083, -0.08, 0.02 + Math.sin(a) * 0.083));
  }
  const cage = new THREE.Mesh(mergeParts(cageParts), mats.ironMat);
  g.add(cage);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.098, 0.05, 8), mats.ironMat);
  base.position.set(0, -0.195, 0.02);
  base.castShadow = true;
  g.add(base);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb45c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true }));
  glow.position.set(0, -0.08, 0.04);
  glow.scale.set(1.1, 1.1, 1);
  glow.renderOrder = 7;
  g.add(glow);
  return { group: g, glass, glow };
}

function buildFireplace(mats, glowTex) {
  const g = new THREE.Group();
  g.name = 'fireplace';
  const fy = CABIN.floorY;
  const zB = -CABIN.d / 2 + 0.11;

  const hearth = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.075, 0.34, 2, 0.02), mats.hearthMat);
  hearth.position.set(0, fy + 0.037, zB + 0.3);
  hearth.receiveShadow = true;
  hearth.castShadow = true;
  g.add(hearth);

  const brickParts = [
    boxPart(0.25, 0.66, 0.22, -0.33, fy + 0.42, zB + 0.06),
    boxPart(0.25, 0.66, 0.22, 0.33, fy + 0.42, zB + 0.06),
    boxPart(0.92, 0.22, 0.22, 0, fy + 0.86, zB + 0.06),
    boxPart(0.8, 0.56, 0.19, 0, fy + 1.25, zB + 0.02),
    boxPart(0.5, 0.57, 0.05, 0, fy + 0.41, zB - 0.04),
  ];
  const brick = new THREE.Mesh(mergeParts(brickParts), mats.fireBrickMat);
  brick.castShadow = true;
  brick.receiveShadow = true;
  g.add(brick);

  const soot = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), new THREE.MeshBasicMaterial({ color: 0x160c0a }));
  soot.position.set(0, fy + 0.43, zB - 0.012);
  g.add(soot);

  const mantel = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.075, 0.3, 2, 0.025), mats.darkWoodMat);
  mantel.position.set(0, fy + 1.0, zB + 0.09);
  mantel.castShadow = true;
  g.add(mantel);

  const logGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.38, 10);
  const logParts = [];
  const logData = [
    [-0.02, fy + 0.13, zB + 0.11, 0.1, 0.13],
    [0.02, fy + 0.19, zB + 0.02, -0.16, 0.12],
    [0.0, fy + 0.22, zB + 0.14, 0.32, 0.2],
  ];
  for (const [lx, ly, lz, ry, rz] of logData) {
    logParts.push({ geometry: logGeo, matrix: mat4(lx, ly, lz, 0, ry, Math.PI / 2 + rz) });
  }
  const fireLogs = new THREE.Mesh(mergeParts(logParts), mats.barkMat);
  fireLogs.castShadow = false;
  g.add(fireLogs);

  const ember = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.2), new THREE.MeshBasicMaterial({ color: 0xff6b22, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  ember.rotation.x = -Math.PI / 2;
  ember.position.set(0, fy + 0.095, zB + 0.1);
  ember.renderOrder = 3;
  g.add(ember);

  const flameTex = makeFlameTexture();
  const flames = [];
  const specs = [
    { s: [0.27, 0.47], c: 0xff8a3c, o: 0.9, y: 0.38, ph: 0.0 },
    { s: [0.2, 0.36], c: 0xffc45c, o: 0.95, y: 0.36, ph: 1.7 },
    { s: [0.12, 0.25], c: 0xfff0c4, o: 0.95, y: 0.33, ph: 3.1 },
    { s: [0.13, 0.24], c: 0xff9c44, o: 0.85, y: 0.31, ph: 4.4, x: 0.085 },
    { s: [0.12, 0.22], c: 0xffb24e, o: 0.85, y: 0.3, ph: 5.6, x: -0.085 },
  ];
  for (const sp of specs) {
    const mat = new THREE.SpriteMaterial({ map: flameTex, color: sp.c, transparent: true, opacity: sp.o, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true });
    const spr = new THREE.Sprite(mat);
    spr.position.set(sp.x || 0, fy + sp.y, zB + 0.12 + (sp.x ? -0.02 : 0));
    spr.scale.set(sp.s[0], sp.s[1], 1);
    spr.renderOrder = 5;
    spr.userData = { base: sp, sx: sp.s[0], sy: sp.s[1], bx: sp.x || 0 };
    g.add(spr);
    flames.push(spr);
  }

  const fireGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a48, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  fireGlow.position.set(0, fy + 0.4, zB + 0.16);
  fireGlow.scale.set(1.2, 1.0, 1);
  fireGlow.renderOrder = 4;
  g.add(fireGlow);

  const stockParts = [];
  const sockMat = new THREE.MeshStandardMaterial({ color: 0x9a2430, roughness: 0.85 });
  const sockCuff = new THREE.MeshStandardMaterial({ color: 0xf4ead6, roughness: 0.92 });
  for (const sx of [-0.27, 0.27]) {
    const body = new RoundedBoxGeometry(0.11, 0.24, 0.05, 3, 0.02);
    stockParts.push({ geometry: body, matrix: mat4(sx, fy + 0.86, zB + 0.235, 0, 0, sx > 0 ? -0.06 : 0.06) });
    stockParts.push({ geometry: body, matrix: mat4(sx + (sx > 0 ? 0.035 : -0.035), fy + 0.77, zB + 0.25, 0, 0, sx > 0 ? -0.8 : 0.8, 0.78, 0.5, 1) });
  }
  const stockings = new THREE.Mesh(mergeParts(stockParts), sockMat);
  g.add(stockings);
  const cuffParts = [];
  for (const sx of [-0.27, 0.27]) cuffParts.push({ geometry: new RoundedBoxGeometry(0.125, 0.065, 0.06, 2, 0.02), matrix: mat4(sx, fy + 0.975, zB + 0.24) });
  const cuffs = new THREE.Mesh(mergeParts(cuffParts), sockCuff);
  g.add(cuffs);

  const candParts = [];
  const candGeo = new THREE.CylinderGeometry(0.022, 0.025, 0.12, 10);
  for (const cx of [-0.44, 0.44]) {
    const holder = new THREE.CylinderGeometry(0.045, 0.055, 0.025, 12);
    candParts.push({ geometry: holder, matrix: mat4(cx, fy + 1.05, zB + 0.1) });
    candParts.push({ geometry: candGeo, matrix: mat4(cx, fy + 1.12, zB + 0.1) });
  }
  const candles = new THREE.Mesh(mergeParts(candParts), mats.brassMat);
  g.add(candles);

  const sparkCount = 22;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkData = [];
  for (let i = 0; i < sparkCount; i++) {
    sparkData.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, phase: Math.random() * 6 });
    sparkPos[i * 3 + 1] = -10;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 0.055,
    map: glowTex,
    color: 0xffb457,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  sparks.renderOrder = 6;
  g.add(sparks);

  const fireLight = new THREE.PointLight(0xff9c4e, 8, 5.2, 2);
  fireLight.position.set(0, fy + 0.48, zB + 0.36);
  g.add(fireLight);

  return { group: g, flames, fireGlow, ember, fireLight, sparks, sparkData, zB };
}

function buildSofa(mats) {
  const g = new THREE.Group();
  g.name = 'sofa';
  const fy = CABIN.floorY;
  const velvet = mats.velvetMat;
  const velvetLight = mats.velvetLightMat;

  const base = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.17, 0.52, 3, 0.05), velvet);
  base.position.set(0, fy + 0.18, 0.25);
  g.add(base);
  const seatParts = [];
  for (const sx of [-0.25, 0.25]) {
    seatParts.push({ geometry: new RoundedBoxGeometry(0.48, 0.16, 0.46, 3, 0.06), matrix: mat4(sx, fy + 0.33, 0.22) });
  }
  const seats = new THREE.Mesh(mergeParts(seatParts), velvetLight);
  g.add(seats);
  const back = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.62, 0.17, 4, 0.065), velvet);
  back.position.set(0, fy + 0.63, 0.5);
  back.rotation.x = -0.14;
  g.add(back);
  const armParts = [];
  const armGeo = new THREE.CapsuleGeometry(0.1, 0.38, 5, 12);
  for (const sx of [-0.52, 0.52]) {
    armParts.push({ geometry: armGeo, matrix: mat4(sx, fy + 0.47, 0.25, Math.PI / 2, 0, 0) });
  }
  const arms = new THREE.Mesh(mergeParts(armParts), velvet);
  g.add(arms);

  const pillowA = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.28, 0.11, 3, 0.05), mats.pillowCreamMat);
  pillowA.position.set(-0.31, fy + 0.64, 0.32);
  pillowA.rotation.set(-0.26, 0.1, 0.2);
  g.add(pillowA);
  const pillowB = new THREE.Mesh(new RoundedBoxGeometry(0.27, 0.25, 0.1, 3, 0.045), mats.pillowGreenMat);
  pillowB.position.set(0.31, fy + 0.62, 0.3);
  pillowB.rotation.set(-0.3, -0.08, -0.15);
  g.add(pillowB);

  const legParts = [];
  const legGeo = new THREE.CylinderGeometry(0.03, 0.024, 0.11, 8);
  for (const lx of [-0.44, 0.44]) for (const lz of [0.06, 0.45]) legParts.push({ geometry: legGeo, matrix: mat4(lx, fy + 0.055, lz) });
  const legs = new THREE.Mesh(mergeParts(legParts), mats.darkWoodMat);
  g.add(legs);

  const blanket = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.055, 0.36, 3, 0.028), mats.blanketMat);
  blanket.position.set(0.43, fy + 0.52, 0.36);
  blanket.rotation.set(-0.16, 0.08, 0.08);
  g.add(blanket);
  const drape = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.26, 0.045, 3, 0.022), mats.blanketMat);
  drape.position.set(0.495, fy + 0.4, 0.52);
  drape.rotation.set(0.2, 0.1, 0.06);
  g.add(drape);

  g.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = false;
      c.receiveShadow = true;
    }
  });
  return g;
}

export function createCabin(scene, ctx) {
  const { snowMat, glowTex, iceMat, goldMat } = ctx;
  const group = new THREE.Group();
  group.name = 'cabin';
  const yBase = 2.655;
  group.position.set(CABIN.x, yBase, CABIN.z);
  group.rotation.y = CABIN.yaw;

  const barkTex = makeBarkTexture();
  const logEndTex = makeLogEndTexture();
  const roofTex = makeRoofTexture();
  roofTex.repeat.set(2.2, 1.6);
  const brickTex = makeBrickTexture();
  brickTex.repeat.set(1.3, 2.4);
  const fireBrickTex = makeBrickTexture();
  fireBrickTex.repeat.set(1.1, 1.8);
  const floorTex = makeWoodPlankTexture('#a3724b', '#6c4630', '#c69465');
  const porchTex = makeWoodPlankTexture('#8a5a3b', '#573623', '#b27e52');
  porchTex.repeat.set(1.3, 1.0);
  const doorTex = makeWoodPlankTexture('#7c2432', '#45101a', '#a03a48');
  doorTex.center.set(0.5, 0.5);
  doorTex.rotation = Math.PI / 2;
  doorTex.repeat.set(0.9, 1.25);
  const gableTex = makeWoodPlankTexture('#e6d7c0', '#a8957d', '#f3e8d4');
  gableTex.repeat.set(2.2, 1.3);
  const trimTex = makeWoodPlankTexture('#eadbc2', '#b6a084', '#fbf1de');
  trimTex.repeat.set(1.6, 1.2);
  const beamTex = makeWoodPlankTexture('#6a412b', '#40251a', '#8d5c3c');
  const carpetTex = makeCarpetTexture();

  const mats = {
    snowMat,
    goldMat,
    iceMat,
    barkMat: new THREE.MeshStandardMaterial({ map: barkTex, color: 0xdcc6b4, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.35 }),
    logEndMat: new THREE.MeshStandardMaterial({ map: logEndTex, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.3 }),
    roofMat: new THREE.MeshStandardMaterial({ map: roofTex, color: 0xd9e4dc, roughness: 0.82, metalness: 0.04, envMapIntensity: 0.45 }),
    gableMat: new THREE.MeshStandardMaterial({ map: gableTex, color: 0xf3e8d6, roughness: 0.9 }),
    trimMat: new THREE.MeshStandardMaterial({ map: trimTex, color: 0xfbf0dd, roughness: 0.82 }),
    darkWoodMat: new THREE.MeshStandardMaterial({ color: 0x4f3020, roughness: 0.82, envMapIntensity: 0.3 }),
    beamMat: new THREE.MeshStandardMaterial({ map: beamTex, color: 0xcab29a, roughness: 0.86 }),
    porchWoodMat: new THREE.MeshStandardMaterial({ map: porchTex, color: 0xe1c8ae, roughness: 0.85 }),
    brickMat: new THREE.MeshStandardMaterial({ map: brickTex, color: 0xe1cbc0, roughness: 0.92 }),
    fireBrickMat: new THREE.MeshStandardMaterial({ map: fireBrickTex, color: 0xcfa89a, roughness: 0.92 }),
    stoneCapMat: new THREE.MeshStandardMaterial({ color: 0x8f8a84, roughness: 0.9 }),
    hearthMat: new THREE.MeshStandardMaterial({ color: 0x7b7470, roughness: 0.9, map: makeBrickTexture() }),
    ironMat: new THREE.MeshStandardMaterial({ color: 0x2c2b2d, roughness: 0.5, metalness: 0.72, envMapIntensity: 0.8 }),
    brassMat: new THREE.MeshStandardMaterial({ color: 0xd0a65e, roughness: 0.3, metalness: 0.92, envMapIntensity: 1.2 }),
    doorWoodTex: doorTex,
    floorMat: new THREE.MeshStandardMaterial({ map: floorTex, color: 0xf1dfc8, roughness: 0.82 }),
    wallCreamMat: new THREE.MeshStandardMaterial({ color: 0xeadbc2, roughness: 0.94 }),
    carpetMat: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.96, color: 0xffffff }),
    velvetMat: new THREE.MeshPhysicalMaterial({ color: 0x671a28, roughness: 0.9, sheen: 0.8, sheenColor: new THREE.Color(0xe27a86), sheenRoughness: 0.62, envMapIntensity: 0.35 }),
    velvetLightMat: new THREE.MeshPhysicalMaterial({ color: 0x7a2231, roughness: 0.9, sheen: 0.8, sheenColor: new THREE.Color(0xec8e97), sheenRoughness: 0.62, envMapIntensity: 0.35 }),
    pillowCreamMat: new THREE.MeshStandardMaterial({ color: 0xf1e2c8, roughness: 0.92 }),
    pillowGreenMat: new THREE.MeshStandardMaterial({ color: 0x2e5a49, roughness: 0.92 }),
    blanketMat: new THREE.MeshStandardMaterial({ color: 0xcfae74, roughness: 0.93 }),
    lanternGlassMat: new THREE.MeshStandardMaterial({ color: 0xffd58d, emissive: 0xffa63e, emissiveIntensity: 0.35, roughness: 0.25, transparent: true, opacity: 0.86 }),
    windowGlassMat: new THREE.MeshPhysicalMaterial({ color: 0xd9edf8, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.03 }),
    atticGlowMat: new THREE.MeshStandardMaterial({ color: 0x3c281e, emissive: 0xffae58, emissiveIntensity: 0.1, roughness: 0.6 }),
  };

  // interior shell
  const floor = new THREE.Mesh(new RoundedBoxGeometry(CABIN.w - 0.12, 0.06, CABIN.d - 0.12, 2, 0.015), mats.floorMat);
  floor.position.set(0, CABIN.floorY - 0.03, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(new RoundedBoxGeometry(CABIN.w - 0.1, 0.06, CABIN.d - 0.1, 2, 0.015), mats.beamMat);
  ceiling.position.set(0, CABIN.wallH - 0.03, 0);
  ceiling.receiveShadow = true;
  group.add(ceiling);
  const ceilBeamParts = [];
  for (const bz of [-0.55, 0, 0.55]) ceilBeamParts.push(boxPart(CABIN.w - 0.15, 0.09, 0.09, 0, CABIN.wallH - 0.085, bz));
  const ceilBeams = new THREE.Mesh(mergeParts(ceilBeamParts), mats.darkWoodMat);
  group.add(ceilBeams);

  const liningParts = [
    boxPart(2.34, 1.3, 0.035, 0, CABIN.floorY + 0.65, -CABIN.d / 2 + 0.1),
    boxPart(0.035, 1.3, 1.9, -CABIN.w / 2 + 0.1, CABIN.floorY + 0.65, 0),
    boxPart(0.035, 1.3, 0.42, CABIN.w / 2 - 0.1, CABIN.floorY + 0.65, -0.83),
    boxPart(0.035, 1.3, 0.42, CABIN.w / 2 - 0.1, CABIN.floorY + 0.65, 0.84),
  ];
  const lining = new THREE.Mesh(mergeParts(liningParts), mats.wallCreamMat);
  lining.receiveShadow = true;
  group.add(lining);
  const baseboardParts = [
    boxPart(2.3, 0.11, 0.03, 0, CABIN.floorY + 0.055, -CABIN.d / 2 + 0.13),
    boxPart(0.03, 0.11, 1.84, -CABIN.w / 2 + 0.13, CABIN.floorY + 0.055, 0),
  ];
  const baseboards = new THREE.Mesh(mergeParts(baseboardParts), mats.darkWoodMat);
  group.add(baseboards);

  // walls, roof, chimney, porch
  const walls = buildWalls(mats);
  group.add(walls.group);
  const roof = buildRoof(mats);
  group.add(roof);
  const chimney = buildChimney(mats);
  group.add(chimney);
  const porch = buildPorch(mats);
  group.add(porch);

  // door frame + door
  const dframeParts = [];
  const fz = CABIN.d / 2 + 0.07;
  dframeParts.push(boxPart(0.08, 1.08, 0.11, CABIN.door.cx - CABIN.door.w / 2 - 0.045, CABIN.floorY + 0.54, fz));
  dframeParts.push(boxPart(0.08, 1.08, 0.11, CABIN.door.cx + CABIN.door.w / 2 + 0.045, CABIN.floorY + 0.54, fz));
  dframeParts.push(boxPart(CABIN.door.w + 0.17, 0.085, 0.12, CABIN.door.cx, CABIN.floorY + CABIN.door.h + 0.042, fz));
  const doorFrame = new THREE.Mesh(mergeParts(dframeParts), mats.trimMat);
  doorFrame.castShadow = true;
  doorFrame.receiveShadow = true;
  group.add(doorFrame);

  const doorPivot = buildDoor(mats);
  group.add(doorPivot);

  // windows
  const fw = CABIN.frontWin;
  const frontWin = buildWindowFrame(fw.w, fw.y1 - fw.y0, mats);
  frontWin.position.set(fw.cx, (fw.y0 + fw.y1) / 2, CABIN.d / 2 + 0.065);
  group.add(frontWin);
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(fw.w, fw.y1 - fw.y0), mats.windowGlassMat);
  frontGlass.position.set(fw.cx, (fw.y0 + fw.y1) / 2, CABIN.d / 2 + 0.02);
  frontGlass.renderOrder = 3;
  group.add(frontGlass);

  const wreath = makeWreath(mats);
  wreath.position.set(fw.cx, (fw.y0 + fw.y1) / 2 + 0.01, CABIN.d / 2 + 0.135);
  wreath.scale.setScalar(1.06);
  group.add(wreath);

  const sw = CABIN.sideWin;
  const rightWin = buildWindowFrame(sw.w, sw.y1 - sw.y0, mats);
  rightWin.rotation.y = Math.PI / 2;
  rightWin.position.set(CABIN.w / 2 + 0.065, (sw.y0 + sw.y1) / 2, sw.cz);
  group.add(rightWin);
  const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(sw.w, sw.y1 - sw.y0), mats.windowGlassMat);
  rightGlass.rotation.y = Math.PI / 2;
  rightGlass.position.set(CABIN.w / 2 + 0.02, (sw.y0 + sw.y1) / 2, sw.cz);
  rightGlass.renderOrder = 3;
  group.add(rightGlass);

  const lw = CABIN.leftWin;
  const leftWin = buildWindowFrame(lw.w, lw.y1 - lw.y0, mats);
  leftWin.rotation.y = -Math.PI / 2;
  leftWin.position.set(-CABIN.w / 2 - 0.065, (lw.y0 + lw.y1) / 2, lw.cz);
  group.add(leftWin);
  const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(lw.w, lw.y1 - lw.y0), mats.windowGlassMat);
  leftGlass.rotation.y = -Math.PI / 2;
  leftGlass.position.set(-CABIN.w / 2 - 0.02, (lw.y0 + lw.y1) / 2, lw.cz);
  leftGlass.renderOrder = 3;
  group.add(leftGlass);

  // window sill snow
  const sillParts = [];
  const blob = new THREE.SphereGeometry(1, 12, 8);
  const sillY = fw.y0 - 0.105;
  for (let i = 0; i < 4; i++) {
    sillParts.push({ geometry: blob, matrix: mat4(fw.cx - 0.36 + i * 0.24, sillY + 0.03, CABIN.d / 2 + 0.15, 0, i * 1.1, 0, 0.19 + (i % 2) * 0.04, 0.058, 0.085) });
  }
  for (let i = 0; i < 3; i++) {
    sillParts.push({ geometry: blob, matrix: mat4(CABIN.w / 2 + 0.15, sw.y0 - 0.09, sw.cz - 0.35 + i * 0.33, 0, i, 0, 0.085, 0.05, 0.17) });
  }
  const sillSnow = new THREE.Mesh(mergeParts(sillParts), mats.snowMat);
  sillSnow.castShadow = true;
  sillSnow.receiveShadow = true;
  group.add(sillSnow);

  // interior furniture
  const fireplace = buildFireplace(mats, glowTex);
  group.add(fireplace.group);
  const sofa = buildSofa(mats);
  group.add(sofa);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.94), mats.carpetMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-0.04, CABIN.floorY + 0.007, -0.16);
  rug.receiveShadow = true;
  group.add(rug);

  const interiorFill = new THREE.PointLight(0xffd3a0, 2.4, 3.8, 2);
  interiorFill.position.set(0.05, CABIN.wallH - 0.24, 0.18);
  group.add(interiorFill);

  const ceilLamp = new THREE.Group();
  const lampChain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), mats.ironMat);
  lampChain.position.y = CABIN.wallH - 0.15;
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 12, 1, true), mats.brassMat);
  lampShade.position.y = CABIN.wallH - 0.24;
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0.95 });
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), lampGlowMat);
  lampBulb.position.y = CABIN.wallH - 0.255;
  ceilLamp.add(lampChain, lampShade, lampBulb);
  group.add(ceilLamp);

  // porch lantern
  const lantern = buildLantern(mats, glowTex);
  lantern.group.position.set(0.2, 1.12, 1.2);
  group.add(lantern.group);
  const porchLight = new THREE.PointLight(0xffad55, 0.7, 3.6, 2);
  porchLight.position.set(0.2, 1.1, 1.38);
  group.add(porchLight);

  // snow clumps at base of cabin & porch
  const baseSnowParts = [];
  const rand = mulberry32(212);
  for (let i = 0; i < 20; i++) {
    const side = i % 4;
    let x, z;
    if (side === 0) {
      x = (rand() - 0.5) * 2.3;
      z = -CABIN.d / 2 - 0.18 - rand() * 0.2;
    } else if (side === 1) {
      x = -CABIN.w / 2 - 0.2 - rand() * 0.2;
      z = (rand() - 0.5) * 1.8;
    } else if (side === 2) {
      x = CABIN.w / 2 + 0.2 + rand() * 0.18;
      z = (rand() - 0.5) * 1.8;
    } else {
      x = (rand() - 0.5) * 2.5;
      z = CABIN.d / 2 + (x > 0.1 && x < 1.25 ? 2.2 : 0.25 + rand() * 0.12);
    }
    const s = 0.15 + rand() * 0.17;
    baseSnowParts.push({ geometry: blob, matrix: mat4(x, 0.02 + rand() * 0.02, z, 0, rand() * 6, 0, s * 1.3, s * 0.45, s) });
  }
  const baseSnow = new THREE.Mesh(mergeParts(baseSnowParts), mats.snowMat);
  baseSnow.receiveShadow = true;
  g_add(group, baseSnow);

  scene.add(group);
  group.updateMatrixWorld(true);

  const chimneyTopLocal = new THREE.Vector3(CABIN.chimney.x, CABIN.chimney.topY + 0.16, CABIN.chimney.z);
  const chimneyTopWorld = chimneyTopLocal.clone().applyMatrix4(group.matrixWorld);
  const doorCenterLocal = new THREE.Vector3(CABIN.door.cx, CABIN.floorY + CABIN.door.h * 0.55, CABIN.d / 2 + 0.12);
  const doorCenterWorld = new THREE.Vector3();
  const doorHingeWorld = new THREE.Vector3();
  const lanternWorld = new THREE.Vector3(0.2, 1.12, 1.24).applyMatrix4(group.matrixWorld);

  const state = {
    doorOpen: false,
    doorTarget: 0,
    doorT: 0,
    doorProgress: 0,
    fireLevel: 8,
  };

  const toggleDoor = () => {
    state.doorOpen = !state.doorOpen;
    state.doorTarget = state.doorOpen ? 1 : 0;
    return state.doorOpen;
  };
  const setDoor = (open, instant = false) => {
    state.doorOpen = open;
    state.doorTarget = open ? 1 : 0;
    if (instant) {
      state.doorT = state.doorTarget;
      state.doorProgress = state.doorTarget;
      doorPivot.rotation.y = -easeInOutCubic(state.doorProgress) * CABIN.door.maxAngle;
    }
  };

  const tmpV = new THREE.Vector3();
  const update = (dt, t, nightMix, windVec) => {
    if (state.doorT !== state.doorTarget) {
      const dir = Math.sign(state.doorTarget - state.doorT);
      state.doorT = clamp(state.doorT + dir * dt / 1.15, 0, 1);
      state.doorProgress = state.doorT;
    }
    doorPivot.rotation.y = -easeInOutCubic(state.doorProgress) * CABIN.door.maxAngle;
    doorPivot.updateWorldMatrix(true, false);

    doorCenterLocal.set(CABIN.door.cx - CABIN.door.hingeX, CABIN.door.h * 0.52, 0.05);
    doorCenterWorld.copy(doorCenterLocal);
    doorPivot.localToWorld(doorCenterWorld);

    const flick = 0.82 + 0.13 * Math.sin(t * 9.3) + 0.07 * Math.sin(t * 23.1 + 1.7) + 0.05 * Math.sin(t * 4.1 + 0.4);
    fireplace.fireLight.intensity = lerp(7.5, 15.5, nightMix) * flick;
    fireplace.fireGlow.material.opacity = lerp(0.32, 0.56, nightMix) * (0.85 + 0.15 * flick);
    fireplace.fireGlow.scale.setScalar(1.1 + 0.1 * flick);
    fireplace.ember.material.opacity = 0.68 + 0.22 * flick;
    for (const f of fireplace.flames) {
      const b = f.userData;
      const ph = b.base.ph;
      const fl = 0.78 + 0.24 * Math.sin(t * (8.5 + (ph % 3)) + ph) + 0.12 * Math.sin(t * 19.0 + ph * 2.0);
      f.scale.set(b.sx * (0.9 + 0.13 * Math.sin(t * 6.7 + ph)), b.sy * (0.82 + fl * 0.35), 1);
      f.position.x = b.bx + Math.sin(t * 7.2 + ph) * 0.022;
      f.position.y = CABIN.floorY + b.base.y + (fl - 0.86) * 0.07;
      f.material.opacity = b.base.o * (0.82 + 0.18 * fl);
    }

    const sp = fireplace.sparkData;
    const positions = fireplace.sparks.geometry.attributes.position;
    for (let i = 0; i < sp.length; i++) {
      const s = sp[i];
      s.life += dt;
      if (s.life > s.max) {
        s.max = 0.65 + Math.random() * 0.9;
        s.life = Math.random() * 0.15;
        s.vx = (Math.random() - 0.5) * 0.16 + (windVec ? windVec.x * 0.012 : 0);
        s.vy = 0.28 + Math.random() * 0.34;
        s.vz = (Math.random() - 0.5) * 0.12;
      }
      const k = s.life / s.max;
      positions.setXYZ(
        i,
        Math.sin(s.life * 5 + s.phase) * 0.07 + s.vx * s.life,
        CABIN.floorY + 0.28 + s.vy * s.life,
        fireplace.zB + 0.14 + s.vz * s.life,
      );
      if (k >= 1) positions.setY(i, -10);
    }
    positions.needsUpdate = true;

    const lampOn = smoothstep(0.1, 0.9, nightMix);
    mats.lanternGlassMat.emissiveIntensity = lerp(0.28, 2.6, nightMix) * (0.94 + 0.06 * Math.sin(t * 13));
    lantern.glow.material.opacity = lerp(0.08, 0.78, nightMix);
    lantern.glow.scale.setScalar(lerp(0.85, 1.35, nightMix));
    porchLight.intensity = lerp(0.35, 5.2, nightMix);
    interiorFill.intensity = lerp(2.1, 4.2, nightMix);
    mats.atticGlowMat.emissiveIntensity = lerp(0.06, 1.35, nightMix);
    mats.atticGlowMat.color.setHex(nightMix > 0.4 ? 0xffca7a : 0x3c281e);
    lampGlowMat.opacity = lerp(0.55, 0.95, nightMix);
  };

  return {
    group,
    doorPivot,
    doorPick: [doorPivot],
    mats,
    fireplace,
    lantern,
    porchLight,
    interiorFill,
    state,
    toggleDoor,
    setDoor,
    chimneyTopWorld,
    doorCenterWorld,
    doorHingeWorld,
    lanternWorld,
    update,
  };
}

function g_add(parent, child) {
  parent.add(child);
}