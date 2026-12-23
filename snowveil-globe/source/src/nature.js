import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HERO_TREE, REINDEER, WOODPILE, GLOBE } from './config.js';
import {
  clamp,
  lerp,
  damp,
  mat4,
  boxPart,
  mergeParts,
  mulberry32,
  fbm,
} from './util.js';
import { snowHeightAt } from './terrain.js';
import {
  makeBarkTexture,
  makeLogEndTexture,
  makeGiftPatternTexture,
  makeStoneTexture,
  makeWoodPlankTexture,
  makeGlowTexture,
  makeSoftDotTexture,
  makeFrostBumpTexture,
} from './textures.js';

function boughTemplate() {
  const g = new THREE.ConeGeometry(0.46, 1, 7, 1, false);
  g.translate(0, 0.5, 0);
  g.rotateX(Math.PI / 2 + 0.24);
  return g;
}

function makeSnowBlobMat() {
  const bump = makeFrostBumpTexture();
  bump.repeat.set(2, 2);
  return new THREE.MeshPhysicalMaterial({
    color: 0xf6faff,
    roughness: 0.86,
    metalness: 0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.5,
    sheen: 0.3,
    sheenColor: new THREE.Color(0xd8ecff),
    sheenRoughness: 0.8,
    envMapIntensity: 0.36,
    bumpMap: bump,
    bumpScale: 0.012,
  });
}

function buildForest(scene, snowBlobMat) {
  const specs = [
    { x: -2.22, z: -2.52, h: 2.42, r: 0.78, tint: 0.08 },
    { x: -1.58, z: -2.98, h: 2.28, r: 0.7, tint: 0.42 },
    { x: -0.92, z: -2.92, h: 2.95, r: 0.86, tint: 0.32 },
    { x: 0.26, z: -3.22, h: 2.6, r: 0.8, tint: 0.18 },
    { x: 2.86, z: -2.42, h: 2.35, r: 0.76, tint: 0.25 },
    { x: 3.26, z: -0.52, h: 1.82, r: 0.6, tint: 0.55 },
    { x: 2.72, z: 2.46, h: 1.42, r: 0.5, tint: 0.16 },
    { x: 1.98, z: -3.2, h: 1.92, r: 0.62, tint: 0.5 },
  ];
  const rand = mulberry32(909);
  const boughGeo = boughTemplate();
  const trunkGeo = new THREE.CylinderGeometry(0.78, 1.08, 1, 8);
  const coreGeo = new THREE.ConeGeometry(1, 1, 10);
  coreGeo.translate(0, 0.5, 0);
  const snowGeo = new THREE.SphereGeometry(1, 10, 7);

  const boughs = [];
  const cores = [];
  const trunks = [];
  const snows = [];
  const boughColors = [];
  const coreColors = [];
  const baseGreen = new THREE.Color('#2a5644');
  const darkGreen = new THREE.Color('#1a3a2e');
  const lightGreen = new THREE.Color('#3f6d56');

  for (const sp of specs) {
    const gy = snowHeightAt(sp.x, sp.z) - 0.04;
    const trunkH = sp.h * 0.4;
    trunks.push(mat4(sp.x, gy + trunkH * 0.5, sp.z, 0, rand() * 3, 0, sp.r * 0.85, trunkH, sp.r * 0.85));
    const tiers = 5;
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1);
      const y = gy + sp.h * (0.16 + t * 0.68);
      const rad = sp.r * (1 - t * 0.82) + 0.045;
      const count = k === 0 ? 8 : k < 3 ? 7 : 6;
      for (let j = 0; j < count; j++) {
        const az = (j / count) * Math.PI * 2 + k * 0.55 + (rand() - 0.5) * 0.28;
        const len = rad * (1.02 + rand() * 0.12);
        const wid = rad * (0.86 + rand() * 0.14);
        const thk = 0.25 + (1 - t) * 0.1;
        boughs.push(mat4(sp.x, y, sp.z, 0, az, 0, wid, thk, len));
        const col = baseGreen.clone().lerp(rand() > 0.5 ? lightGreen : darkGreen, sp.tint * 0.5 + rand() * 0.35);
        boughColors.push(col);

        if ((j + k) % 2 === 0) {
          const d = rad * (0.58 + rand() * 0.18);
          const sx = Math.sin(az) * d;
          const sz = Math.cos(az) * d;
          snows.push(mat4(sp.x + sx, y + 0.058, sp.z + sz, 0, az + 0.3, 0, rad * (0.36 + rand() * 0.1), 0.06 + rand() * 0.022, rad * (0.28 + rand() * 0.08)));
        }
      }
      const coreH = sp.h * 0.19;
      cores.push(mat4(sp.x, y - 0.02, sp.z, 0, k * 0.5, 0, rad * 0.62, coreH, rad * 0.62));
      coreColors.push(baseGreen.clone().lerp(darkGreen, 0.45 + t * 0.25));
    }
    snows.push(mat4(sp.x, gy + 0.01, sp.z, 0, 0, 0, sp.r * 0.68, 0.14, sp.r * 0.68));
  }

  const group = new THREE.Group();
  group.name = 'forest';

  const barkTex = makeBarkTexture();
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0xa88c76, roughness: 0.9 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
  trunks.forEach((m, i) => trunkMesh.setMatrixAt(i, m));
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  const boughMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.28 });
  const boughMesh = new THREE.InstancedMesh(boughGeo, boughMat, boughs.length);
  boughs.forEach((m, i) => {
    boughMesh.setMatrixAt(i, m);
    boughMesh.setColorAt(i, boughColors[i]);
  });
  boughMesh.instanceColor.needsUpdate = true;
  boughMesh.castShadow = true;
  boughMesh.receiveShadow = true;
  group.add(boughMesh);

  const coreMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, envMapIntensity: 0.22 });
  const coreMesh = new THREE.InstancedMesh(coreGeo, coreMat, cores.length);
  cores.forEach((m, i) => {
    coreMesh.setMatrixAt(i, m);
    coreMesh.setColorAt(i, coreColors[i]);
  });
  coreMesh.instanceColor.needsUpdate = true;
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);

  const snowMesh = new THREE.InstancedMesh(snowGeo, snowBlobMat, snows.length);
  snows.forEach((m, i) => snowMesh.setMatrixAt(i, m));
  snowMesh.castShadow = true;
  snowMesh.receiveShadow = true;
  group.add(snowMesh);

  group.userData = { treeCount: specs.length, boughCount: boughs.length, snowCount: snows.length };
  scene.add(group);
  return group;
}

function buildHeroTree(scene, ctx, snowBlobMat) {
  const { glowTex } = ctx;
  const group = new THREE.Group();
  group.name = 'heroTree';
  const gy = snowHeightAt(HERO_TREE.x, HERO_TREE.z);
  group.position.set(HERO_TREE.x, gy, HERO_TREE.z);
  const H = HERO_TREE.height;
  const baseR = HERO_TREE.radius;

  const barkTex = makeBarkTexture();
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0x9d7f66, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.115, 1.05, 10), trunkMat);
  trunk.position.y = 0.52;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const boughGeo = boughTemplate();
  const partsA = [];
  const partsB = [];
  const partsC = [];
  const snowParts = [];
  const tiers = 7;
  const rAt = (hy) => baseR * Math.pow(clamp(1 - hy / (H * 0.94), 0, 1), 0.84) + 0.075;
  const snowBlob = new THREE.SphereGeometry(1, 10, 7);

  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    const y = 0.16 + Math.pow(t, 0.9) * (H * 0.8);
    const rad = rAt(y + 0.08);
    const count = k < 2 ? 9 : k < 5 ? 8 : 6;
    for (let j = 0; j < count; j++) {
      const az = (j / count) * Math.PI * 2 + k * 0.64 + (j % 2) * 0.18;
      const len = rad * (1.02 + (j % 3) * 0.045);
      const wid = rad * 0.9;
      const thk = 0.26 + (1 - t) * 0.1;
      const target = (j + k) % 3 === 0 ? partsA : (j + k) % 3 === 1 ? partsB : partsC;
      target.push({ geometry: boughGeo, matrix: mat4(0, y, 0, 0, az, 0, wid, thk, len) });
      if ((j + k) % 3 === 0 || (k >= tiers - 2 && j % 2 === 0)) {
        const d = rad * 0.68;
        snowParts.push({
          geometry: snowBlob,
          matrix: mat4(Math.sin(az) * d, y + 0.065, Math.cos(az) * d, 0, az, 0, rad * 0.34, 0.065, rad * 0.26),
        });
      }
    }
    const coreGeo = new THREE.ConeGeometry(rad * 0.66, 0.3 + (1 - t) * 0.14, 10);
    partsB.push({ geometry: coreGeo, matrix: mat4(0, y + 0.08, 0) });
  }

  const matA = new THREE.MeshStandardMaterial({ color: 0x2c5c46, roughness: 0.86, envMapIntensity: 0.3 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x1f4436, roughness: 0.88, envMapIntensity: 0.26 });
  const matC = new THREE.MeshStandardMaterial({ color: 0x3d7057, roughness: 0.85, envMapIntensity: 0.3 });
  for (const [parts, mat] of [[partsA, matA], [partsB, matB], [partsC, matC]]) {
    const m = new THREE.Mesh(mergeParts(parts), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const heroSnow = new THREE.Mesh(mergeParts(snowParts), snowBlobMat);
  heroSnow.castShadow = true;
  heroSnow.receiveShadow = true;
  group.add(heroSnow);

  const baseSnowParts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    baseSnowParts.push({ geometry: snowBlob, matrix: mat4(Math.cos(a) * 0.52, 0.015, Math.sin(a) * 0.52, 0, a, 0, 0.28, 0.08, 0.22) });
  }
  const baseSnow = new THREE.Mesh(mergeParts(baseSnowParts), snowBlobMat);
  baseSnow.receiveShadow = true;
  group.add(baseSnow);

  // ornaments
  const ornGeo = new THREE.SphereGeometry(1, 14, 10);
  const ornDefs = [
    { color: 0xc2242f, rough: 0.22, metal: 0.08, count: 8 },
    { color: 0xddb25f, rough: 0.24, metal: 0.85, count: 8 },
    { color: 0xf2e3c8, rough: 0.32, metal: 0.12, count: 6 },
    { color: 0x2f6b52, rough: 0.26, metal: 0.125, count: 6 },
  ];
  const rand = mulberry32(1219);
  const ornMeshes = [];
  const totalOrn = ornDefs.reduce((a, b) => a + b.count, 0);
  let ornPlaced = 0;
  ornDefs.forEach((def, idx) => {
    const mat = new THREE.MeshPhysicalMaterial({ color: def.color, roughness: def.rough, metalness: def.metal, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1.0 });
    const inst = new THREE.InstancedMesh(ornGeo, mat, def.count);
    for (let i = 0; i < def.count; i++) {
      ornPlaced++;
      const hy = 0.26 + ((i + 0.5) / def.count) * (H * 0.76) + (rand() - 0.5) * 0.12;
      const ang = (ornPlaced * 2.39996) + idx * 0.8;
      const rr = rAt(hy) * (0.88 + rand() * 0.08);
      const s = 0.062 + rand() * 0.035;
      inst.setMatrixAt(i, mat4(Math.sin(ang) * rr, hy, Math.cos(ang) * rr, 0, 0, 0, s, s, s));
    }
    inst.castShadow = false;
    inst.instanceMatrix.needsUpdate = true;
    ornMeshes.push(inst);
    group.add(inst);
  });

  // garland
  const garlandPts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const hy = 0.24 + t * (H * 0.78);
    const ang = t * Math.PI * 2 * 4.3 + Math.PI + 0.3;
    const rr = rAt(hy) * 0.94 + 0.02;
    garlandPts.push(new THREE.Vector3(Math.sin(ang) * rr, hy, Math.cos(ang) * rr));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
  const garlandMat = new THREE.MeshStandardMaterial({ color: 0xd9b064, metalness: 0.88, roughness: 0.32, envMapIntensity: 1.1 });
  const garland = new THREE.Mesh(new THREE.TubeGeometry(garlandCurve, 160, 0.016, 5, false), garlandMat);
  garland.castShadow = false;
  group.add(garland);

  // lights
  const bulbCount = 46;
  const bulbPositions = [];
  const bulbColors = [];
  const bulbPhases = [];
  const palette = [new THREE.Color('#ffe6b0'), new THREE.Color('#ff5a4d'), new THREE.Color('#ffc04a'), new THREE.Color('#7be39b')];
  for (let i = 0; i < bulbCount; i++) {
    const t = i / (bulbCount - 1);
    const hy = 0.24 + t * (H * 0.8) + 0.02 * Math.sin(i * 1.7);
    const ang = t * Math.PI * 2 * 4.7 + 0.35;
    const rr = rAt(hy) * 1.02 + 0.035;
    const p = new THREE.Vector3(Math.sin(ang) * rr, hy, Math.cos(ang) * rr);
    bulbPositions.push(p);
    const col = palette[i % 4].clone();
    bulbColors.push(col.r, col.g, col.b);
    bulbPhases.push((i * 0.618033 + 0.17) % 1);
  }
  const bulbGeo = new THREE.SphereGeometry(0.027, 8, 6);
  const bulbGeoInst = bulbGeo.clone();
  bulbGeoInst.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(bulbColors), 3));
  bulbGeoInst.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(bulbPhases), 1));
  const bulbMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vPhase;
      void main() {
        vColor = aColor;
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNight;
      varying vec3 vColor;
      varying float vPhase;
      void main() {
        float tw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(vPhase) * 1.8) + vPhase * 6.2831);
        float boost = mix(0.72, 2.7, uNight);
        gl_FragColor = vec4(vColor * boost * (0.45 + 0.9 * tw), 1.0);
      }
    `,
  });
  const bulbs = new THREE.InstancedMesh(bulbGeoInst, bulbMat, bulbCount);
  bulbPositions.forEach((p, i) => bulbs.setMatrixAt(i, mat4(p.x, p.y, p.z)));
  bulbs.castShadow = false;
  bulbs.frustumCulled = false;
  group.add(bulbs);

  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbPositions.flatMap((p) => [p.x, p.y, p.z]), 3));
  glowGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(bulbColors, 3));
  glowGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(bulbPhases, 1));
  const bulbGlowUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uScale: { value: 800 },
    uTex: { value: makeSoftDotTexture() },
  };
  const bulbGlowMat = new THREE.ShaderMaterial({
    uniforms: bulbGlowUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uTime;
      uniform float uNight;
      uniform float uScale;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        vColor = aColor;
        float tw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(aPhase) * 1.8) + aPhase * 6.2831);
        vTw = tw;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float size = mix(0.12, 0.42, uNight) * (0.72 + 0.45 * tw);
        gl_PointSize = clamp(size * uScale / -mv.z, 1.0, 64.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform sampler2D uTex;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        float a = t.a * mix(0.26, 0.92, uNight) * (0.45 + 0.55 * vTw);
        gl_FragColor = vec4(vColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bulbGlow = new THREE.Points(glowGeo, bulbGlowMat);
  bulbGlow.frustumCulled = false;
  bulbGlow.renderOrder = 8;
  group.add(bulbGlow);

  // star topper
  const starGroup = new THREE.Group();
  starGroup.name = 'starGroup';
  starGroup.position.set(0, H + 0.08, 0);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? 0.23 : 0.098;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.055, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.022, bevelThickness: 0.02, curveSegments: 2 });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({ color: 0xf2cb79, metalness: 0.82, roughness: 0.26, emissive: 0xffb347, emissiveIntensity: 1.0, envMapIntensity: 1.1 });
  const star = new THREE.Mesh(starGeo, starMat);
  star.castShadow = false;
  starGroup.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd488, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  starGlow.scale.setScalar(1.15);
  starGlow.renderOrder = 8;
  starGroup.add(starGlow);
  group.add(starGroup);

  // gifts
  const giftDefs = [
    { x: -0.52, z: 0.56, w: 0.42, h: 0.3, d: 0.34, ry: 0.28, boxMat: 'wine', ribbon: 0xe6c17f, bow: 0xe6c17f, style: 0 },
    { x: -0.08, z: 0.74, w: 0.3, h: 0.25, d: 0.28, ry: -0.2, boxMat: 'dots', ribbon: 0x2f5c49, bow: 0x2f5c49, style: 1 },
    { x: -0.78, z: 0.08, w: 0.27, h: 0.21, d: 0.25, ry: 0.55, boxMat: 'stars', ribbon: 0xb3282f, bow: 0xb3282f, style: 2 },
    { x: 0.28, z: 0.56, w: 0.24, h: 0.19, d: 0.23, ry: -0.4, boxMat: 'green', ribbon: 0xf0dcb8, bow: 0xf0dcb8, style: 0 },
    { x: -0.34, z: 0.26, w: 0.18, h: 0.27, d: 0.17, ry: 0.2, boxMat: 'cream', ribbon: 0x8b2431, bow: 0x8b2431, style: 0 },
    { x: 0.1, z: 0.36, w: 0.22, h: 0.16, d: 0.2, ry: 0.75, boxMat: 'wine', ribbon: 0xe5c88a, bow: 0xe5c88a, style: 1 },
  ];
  const giftMats = {
    wine: new THREE.MeshPhysicalMaterial({ color: 0x6b1c2a, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4, map: makeGiftPatternTexture('stars') }),
    dots: new THREE.MeshStandardMaterial({ map: makeGiftPatternTexture('dots'), roughness: 0.72 }),
    stars: new THREE.MeshPhysicalMaterial({ color: 0xd8b06a, roughness: 0.42, metalness: 0.55, map: makeGiftPatternTexture('stars'), envMapIntensity: 0.9 }),
    green: new THREE.MeshStandardMaterial({ map: makeGiftPatternTexture('stripes'), roughness: 0.7 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf0e1c8, roughness: 0.78 }),
  };
  const ribbonMats = new Map();
  const ribbonMat = (hex) => {
    if (!ribbonMats.has(hex)) ribbonMats.set(hex, new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.42, metalness: hex === 0xe6c17f || hex === 0xe5c88a ? 0.45 : 0.08, clearcoat: 0.45, sheen: 0.3, sheenColor: new THREE.Color(0xfff0d0), envMapIntensity: 0.7 }));
    return ribbonMats.get(hex);
  };
  const giftGroups = [];
  for (const gd of giftDefs) {
    const gg = new THREE.Group();
    gg.position.set(gd.x, 0.01 + gd.h / 2, gd.z);
    gg.rotation.y = gd.ry;
    const box = new THREE.Mesh(new RoundedBoxGeometry(gd.w, gd.h, gd.d, 3, 0.025), giftMats[gd.boxMat]);
    box.castShadow = true;
    box.receiveShadow = true;
    gg.add(box);
    const rp = [];
    rp.push(boxPart(gd.w + 0.012, gd.h + 0.012, 0.055, 0, 0, 0));
    rp.push(boxPart(0.055, gd.h + 0.012, gd.d + 0.012, 0, 0, 0));
    if (gd.style === 1) {
      rp.push(boxPart(gd.w + 0.012, 0.042, gd.d + 0.012, 0, gd.h * 0.18, 0));
    }
    const ribbons = new THREE.Mesh(mergeParts(rp), ribbonMat(gd.ribbon));
    ribbons.castShadow = true;
    gg.add(ribbons);
    const bowParts = [];
    const loop = new THREE.TorusGeometry(gd.w * 0.17, 0.024, 6, 14);
    for (const s of [-1, 1]) {
      bowParts.push({ geometry: loop, matrix: mat4(s * gd.w * 0.16, gd.h / 2 + 0.025, 0, 0, s * 0.3, s * 0.72, 1.15, 0.8, 0.45) });
      const tail = new THREE.ConeGeometry(0.035, gd.h * 0.7, 5);
      bowParts.push({ geometry: tail, matrix: mat4(s * gd.w * 0.12, gd.h / 2 - 0.01, 0.03, 0, 0, s * 0.5 + Math.PI, 0.9, 1, 0.5) });
    }
    const bow = new THREE.Mesh(mergeParts(bowParts), ribbonMat(gd.bow));
    bow.castShadow = true;
    gg.add(bow);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(gd.w * 0.09, 8, 6), ribbonMat(gd.bow));
    knot.position.set(0, gd.h / 2 + 0.025, 0);
    gg.add(knot);
    group.add(gg);
    giftGroups.push(gg);
  }

  scene.add(group);
  group.updateMatrixWorld(true);
  const starWorld = new THREE.Vector3();
  starGroup.getWorldPosition(starWorld);

  const update = (dt, t, nightMix) => {
    bulbMat.uniforms.uTime.value = t;
    bulbMat.uniforms.uNight.value = nightMix;
    bulbGlowUniforms.uTime.value = t;
    bulbGlowUniforms.uNight.value = nightMix;
    starMat.emissiveIntensity = lerp(0.95, 2.6, nightMix) * (0.92 + 0.08 * Math.sin(t * 2.2));
    starGlow.material.opacity = lerp(0.26, 0.78, nightMix) * (0.88 + 0.12 * Math.sin(t * 2.2));
    starGlow.scale.setScalar(lerp(1.0, 1.35, nightMix));
    starGroup.rotation.y = Math.sin(t * 0.55) * 0.38;
    starGroup.rotation.z = Math.sin(t * 0.8) * 0.04;
  };

  return { group, update, starWorld, bulbs, bulbGlow, bulbGlowUniforms, rAt };
}

function buildReindeer(scene, snowBlobMat) {
  const group = new THREE.Group();
  group.name = 'reindeer';
  const gy = snowHeightAt(REINDEER.x, REINDEER.z) - 0.015;
  group.position.set(REINDEER.x, gy, REINDEER.z);
  group.rotation.y = REINDEER.yaw;
  group.scale.setScalar(1.12);

  const fawn = new THREE.MeshStandardMaterial({ color: 0xa5754d, roughness: 0.86, envMapIntensity: 0.28 });
  const fawnLight = new THREE.MeshStandardMaterial({ color: 0xbd8e64, roughness: 0.86 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xecdcc2, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4e382b, roughness: 0.78 });
  const hoof = new THREE.MeshStandardMaterial({ color: 0x35261f, roughness: 0.6 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0x8c6f54, roughness: 0.82 });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x161210, roughness: 0.15, clearcoat: 0.8 });

  const body = new THREE.Group();
  group.add(body);
  const blobs = [];
  const torso = new THREE.SphereGeometry(1, 20, 14);
  blobs.push({ geometry: torso, matrix: mat4(0, 0.63, 0.0, 0, 0, 0, 0.33, 0.3, 0.53), mat: fawn });
  blobs.push({ geometry: torso, matrix: mat4(0, 0.65, 0.3, 0, 0, 0, 0.275, 0.28, 0.27), mat: fawnLight });
  blobs.push({ geometry: torso, matrix: mat4(0, 0.63, -0.27, 0, 0, 0, 0.275, 0.27, 0.25), mat: fawn });
  blobs.push({ geometry: torso, matrix: mat4(0, 0.52, 0.04, 0, 0, 0, 0.26, 0.2, 0.38), mat: cream });
  blobs.push({ geometry: torso, matrix: mat4(0, 0.8, -0.03, 0, 0, 0, 0.26, 0.1, 0.4), mat: snowBlobMat });
  const bodyMesh = new THREE.Mesh(mergeParts(blobs.filter((b) => b.mat === fawn).map(({ geometry, matrix }) => ({ geometry, matrix }))), fawn);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  body.add(bodyMesh);
  const bodyLight = new THREE.Mesh(mergeParts(blobs.filter((b) => b.mat === fawnLight).map(({ geometry, matrix }) => ({ geometry, matrix }))), fawnLight);
  bodyLight.castShadow = true;
  body.add(bodyLight);
  const belly = new THREE.Mesh(torso, cream);
  belly.scale.set(0.26, 0.2, 0.38);
  belly.position.set(0, 0.52, 0.04);
  body.add(belly);
  const backSnowParts = [0, 1, 2].map((i) => ({
    geometry: new THREE.SphereGeometry(1, 10, 6),
    matrix: mat4((i - 1) * 0.11, 0.88 - Math.abs(i - 1) * 0.025, -0.05 + i * 0.03, 0, i, 0, 0.13, 0.048, 0.19),
  }));
  const backSnow = new THREE.Mesh(mergeParts(backSnowParts), snowBlobMat);
  body.add(backSnow);

  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.24, 6, 12), fawn);
  neck.position.set(0, 0.78, 0.4);
  neck.rotation.x = 0.62;
  neck.castShadow = true;
  body.add(neck);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), cream);
  chest.scale.set(0.13, 0.17, 0.12);
  chest.position.set(0, 0.73, 0.45);
  body.add(chest);

  const legParts = [];
  const legPartsFawn = [];
  const legGeo = new THREE.CylinderGeometry(0.04, 0.03, 1, 8);
  const hoofGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.075, 8);
  const legDefs = [
    [-0.17, 0.29, 0.03, 0.02],
    [0.17, 0.29, 0.03, 0.02],
    [-0.18, -0.29, -0.05, -0.06],
    [0.18, -0.29, -0.05, -0.06],
  ];
  for (const [lx, lz, rz, ox] of legDefs) {
    legParts.push({ geometry: legGeo, matrix: mat4(lx + ox * 0.4, 0.33, lz, 0.04, 0, rz * 0.5, 1, 0.46, 1) });
    legParts.push({ geometry: legGeo, matrix: mat4(lx + ox, 0.12, lz - 0.01, 0.02, 0, rz * 0.2, 0.72, 0.3, 0.72) });
    legPartsFawn.push({ geometry: hoofGeo, matrix: mat4(lx + ox, 0.035, lz + 0.015) });
  }
  const legsMesh = new THREE.Mesh(mergeParts(legParts), fawn);
  legsMesh.castShadow = true;
  legsMesh.receiveShadow = true;
  body.add(legsMesh);
  const hooves = new THREE.Mesh(mergeParts(legPartsFawn), hoof);
  body.add(hooves);

  const footSnowParts = [];
  for (const [lx, lz, ox] of [[-0.17, 0.29, 0], [0.17, 0.29, 0], [-0.18, -0.29, -0.05], [0.18, -0.29, -0.05]]) {
    footSnowParts.push({ geometry: new THREE.SphereGeometry(1, 10, 6), matrix: mat4(lx + ox, 0.02, lz, 0, lx, 0, 0.13, 0.045, 0.12) });
  }
  const footSnow = new THREE.Mesh(mergeParts(footSnowParts), snowBlobMat);
  footSnow.receiveShadow = true;
  group.add(footSnow);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.72, -0.5);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cream);
  tail.scale.set(0.065, 0.105, 0.07);
  tail.position.set(0, 0.03, -0.04);
  tail.castShadow = true;
  tailPivot.add(tail);
  body.add(tailPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.79, 0.5);
  headPivot.userData.baseRotX = 1.02;
  headPivot.rotation.x = 1.02;
  body.add(headPivot);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 13), fawn);
  headMesh.scale.set(0.155, 0.17, 0.24);
  headMesh.position.set(0, -0.02, 0.11);
  headMesh.castShadow = true;
  headPivot.add(headMesh);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), cream);
  muzzle.scale.set(0.09, 0.085, 0.13);
  muzzle.position.set(0, -0.075, 0.29);
  headPivot.add(muzzle);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.043, 10, 8), eyeMat);
  nose.position.set(0, -0.085, 0.405);
  nose.scale.set(1.1, 0.9, 0.85);
  headPivot.add(nose);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeMat);
    eye.position.set(s * 0.115, -0.005, 0.19);
    headPivot.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(s * 0.132, 0.012, 0.2);
    headPivot.add(glint);
  }

  const earGeo = new THREE.ConeGeometry(0.06, 0.16, 8);
  earGeo.translate(0, 0.08, 0);
  const ears = [];
  for (const s of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(s * 0.12, 0.1, 0.02);
    earPivot.userData.baseZ = s * -0.72;
    earPivot.rotation.z = s * -0.72;
    earPivot.rotation.x = -0.2;
    const inner = new THREE.Mesh(earGeo, fawn);
    inner.scale.set(0.8, 1, 0.5);
    inner.castShadow = true;
    earPivot.add(inner);
    const innerEar = new THREE.Mesh(earGeo, new THREE.MeshStandardMaterial({ color: 0xdcb79a, roughness: 0.9 }));
    innerEar.scale.set(0.48, 0.74, 0.32);
    innerEar.position.set(0, 0.01, 0.02);
    earPivot.add(innerEar);
    headPivot.add(earPivot);
    ears.push({ pivot: earPivot, side: s });
  }

  const antlerParts = [];
  const addBranch = (p0, p1, r0, r1) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 6);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const m = new THREE.Matrix4().compose(p0, q, new THREE.Vector3(1, 1, 1));
    antlerParts.push({ geometry: g, matrix: m });
  };
  for (const s of [-1, 1]) {
    const bx = s * 0.075;
    const bz = 0.05;
    addBranch(new THREE.Vector3(bx, 0.11, bz), new THREE.Vector3(bx + s * 0.11, 0.34, bz - 0.02), 0.024, 0.019);
    addBranch(new THREE.Vector3(bx + s * 0.11, 0.34, bz - 0.02), new THREE.Vector3(bx + s * 0.19, 0.56, bz - 0.06), 0.019, 0.011);
    addBranch(new THREE.Vector3(bx + s * 0.06, 0.22, bz), new THREE.Vector3(bx + s * 0.2, 0.3, bz + 0.12), 0.016, 0.01);
    addBranch(new THREE.Vector3(bx + s * 0.12, 0.37, bz - 0.02), new THREE.Vector3(bx + s * 0.06, 0.5, bz + 0.12), 0.014, 0.009);
    addBranch(new THREE.Vector3(bx + s * 0.15, 0.45, bz - 0.04), new THREE.Vector3(bx + s * 0.29, 0.54, bz + 0.02), 0.013, 0.008);
  }
  const antlers = new THREE.Mesh(mergeParts(antlerParts), antlerMat);
  antlers.castShadow = true;
  headPivot.add(antlers);

  // exposed grass & moss patch in front of muzzle
  const fwd = new THREE.Vector3(Math.sin(REINDEER.yaw), 0, Math.cos(REINDEER.yaw));
  const patchPos = new THREE.Vector3(REINDEER.x + fwd.x * 0.82 - fwd.z * 0.02, 0, REINDEER.z + fwd.z * 0.82 + fwd.x * 0.02);
  const patchY = snowHeightAt(patchPos.x, patchPos.z);
  const patchGroup = new THREE.Group();
  patchGroup.name = 'reindeerPatch';
  patchGroup.position.set(patchPos.x, patchY + 0.012, patchPos.z);
  const mossMat = new THREE.MeshStandardMaterial({ map: makeStoneTexture('#5d6b46'), color: 0xc7c9a2, roughness: 0.95 });
  const moss = new THREE.Mesh(new THREE.CircleGeometry(0.3, 18), mossMat);
  moss.rotation.x = -Math.PI / 2;
  moss.scale.set(1.1, 0.78, 1);
  moss.receiveShadow = true;
  patchGroup.add(moss);
  const grassPartsGold = [];
  const grassPartsGreen = [];
  const bladeGeo = new THREE.ConeGeometry(0.018, 1, 4);
  bladeGeo.translate(0, 0.5, 0);
  const gr = mulberry32(303);
  for (let i = 0; i < 34; i++) {
    const a = gr() * Math.PI * 2;
    const rr = Math.sqrt(gr()) * 0.31;
    const bx = Math.cos(a) * rr * 1.08;
    const bz = Math.sin(a) * rr * 0.78;
    const hgt = 0.1 + gr() * 0.2;
    const tiltX = (gr() - 0.5) * 0.7;
    const tiltZ = (gr() - 0.5) * 0.7;
    const arr = i % 3 === 0 ? grassPartsGreen : grassPartsGold;
    arr.push({ geometry: bladeGeo, matrix: mat4(bx, 0, bz, tiltX, gr() * 6, tiltZ, 1, hgt, 1) });
  }
  const gGold = new THREE.Mesh(mergeParts(grassPartsGold), new THREE.MeshStandardMaterial({ color: 0xc7a35c, roughness: 0.9 }));
  const gGreen = new THREE.Mesh(mergeParts(grassPartsGreen), new THREE.MeshStandardMaterial({ color: 0x6f8a58, roughness: 0.9 }));
  gGold.castShadow = true;
  gGreen.castShadow = true;
  patchGroup.add(gGold, gGreen);
  scene.add(patchGroup);
  scene.add(group);

  group.updateMatrixWorld(true);
  const noseWorld = new THREE.Vector3(0, -0.085, 0.42);
  headPivot.localToWorld(noseWorld);

  const update = (dt, t) => {
    const breath = Math.sin(t * 1.65);
    body.scale.set(1 + breath * 0.012, 1 + breath * 0.018, 1 + breath * 0.01);
    body.position.y = breath * 0.006;
    const munch = Math.sin(t * 2.6) * 0.045 + Math.sin(t * 5.1 + 0.6) * 0.018;
    headPivot.rotation.x = headPivot.userData.baseRotX + munch;
    headPivot.rotation.y = Math.sin(t * 0.72) * 0.085 + Math.sin(t * 0.31 + 1.2) * 0.04;
    const tw = Math.pow(Math.max(0, Math.sin(t * 1.3 + 0.4)), 12) * 0.5;
    ears[0].pivot.rotation.z = ears[0].pivot.userData.baseZ + tw * 0.55 + Math.sin(t * 3.1) * 0.04;
    ears[1].pivot.rotation.z = ears[1].pivot.userData.baseZ - tw * 0.5 + Math.sin(t * 2.7 + 1) * 0.04;
    tailPivot.rotation.x = Math.sin(t * 6.4) * 0.22 + Math.sin(t * 3.2) * 0.12;
    tailPivot.rotation.z = Math.sin(t * 4.8 + 0.5) * 0.2;
    tailPivot.rotation.y = Math.sin(t * 5.5) * 0.25;
  };

  return { group, update, patchGroup, noseWorld };
}

function buildFence(scene, snowBlobMat, barkMat, logEndMat) {
  const group = new THREE.Group();
  group.name = 'backyardFence';
  const pts = [
    [-3.4, -0.02],
    [-3.4, -0.92],
    [-2.96, -1.9],
    [-2.02, -2.58],
    [-0.98, -2.84],
  ];
  const postParts = [];
  const railParts = [];
  const endParts = [];
  const snowParts = [];
  const snowGeo = new THREE.SphereGeometry(1, 10, 6);
  const rand = mulberry32(447);
  const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 1, 8);
  const railGeo = new THREE.CylinderGeometry(0.034, 0.038, 1, 7);

  const posts = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.round(segLen / 0.56));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      posts.push([lerp(x0, x1, t), lerp(z0, z1, t)]);
    }
  }
  posts.push(pts[pts.length - 1]);
  posts.forEach(([x, z], idx) => {
    const gy = snowHeightAt(x, z) - 0.03;
    const h = 0.44 + (idx % 3) * 0.025;
    postParts.push({ geometry: postGeo, matrix: mat4(x, gy + h / 2, z, (rand() - 0.5) * 0.07, rand() * 3, (rand() - 0.5) * 0.07, 1, h, 1) });
    const cg = new THREE.CircleGeometry(0.046, 8);
    cg.rotateX(-Math.PI / 2);
    endParts.push({ geometry: cg, matrix: mat4(x, gy + h + 0.002, z) });
    if (idx % 2 === 0) snowParts.push({ geometry: snowGeo, matrix: mat4(x, gy + h + 0.02, z, 0, rand() * 3, 0, 0.08, 0.036, 0.08) });
    if (idx < posts.length - 1) {
      const [nx, nz] = posts[idx + 1];
      const ng = snowHeightAt(nx, nz) - 0.03;
      for (const level of [0.17, 0.33]) {
        const p0 = new THREE.Vector3(x, gy + level, z);
        const p1 = new THREE.Vector3(nx, ng + level + (rand() - 0.5) * 0.02, nz);
        const dir = new THREE.Vector3().subVectors(p1, p0);
        const len = dir.length() + 0.12;
        const g = railGeo.clone();
        g.scale(1, len, 1);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
        railParts.push({ geometry: g, matrix: m });
        if (level > 0.3 && idx % 2 === 1) {
          const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
          snowParts.push({ geometry: snowGeo, matrix: mat4(mid.x, mid.y + 0.035, mid.z, 0, Math.atan2(dir.x, dir.z), 0, 0.075, 0.03, len * 0.32) });
        }
      }
    }
  });
  const postsMesh = new THREE.Mesh(mergeParts(postParts), barkMat);
  postsMesh.castShadow = true;
  postsMesh.receiveShadow = true;
  group.add(postsMesh);
  const railsMesh = new THREE.Mesh(mergeParts(railParts), barkMat);
  railsMesh.castShadow = true;
  railsMesh.receiveShadow = true;
  group.add(railsMesh);
  const endsMesh = new THREE.Mesh(mergeParts(endParts), logEndMat);
  group.add(endsMesh);
  const snowMesh = new THREE.Mesh(mergeParts(snowParts), snowBlobMat);
  snowMesh.castShadow = true;
  group.add(snowMesh);
  scene.add(group);
  return group;
}

function buildWoodpile(scene, snowBlobMat, barkMat, logEndMat, goldMat) {
  const group = new THREE.Group();
  group.name = 'woodpile';
  const gy = snowHeightAt(WOODPILE.x, WOODPILE.z);
  group.position.set(WOODPILE.x, gy, WOODPILE.z);
  group.rotation.y = WOODPILE.yaw;
  group.scale.setScalar(0.86);
  group.rotation.z = -0.04;

  const woodDark = new THREE.MeshStandardMaterial({ map: makeWoodPlankTexture('#6d452e', '#3d2418', '#916343'), roughness: 0.88 });
  const splitMat = new THREE.MeshStandardMaterial({ color: 0xe0b982, roughness: 0.82 });
  const postParts = [];
  for (const sx of [-0.46, 0.46]) {
    postParts.push(boxPart(0.07, 0.68, 0.07, sx, 0.34, 0.25));
    postParts.push(boxPart(0.065, 0.86, 0.065, sx, 0.43, -0.25));
  }
  const posts = new THREE.Mesh(mergeParts(postParts), woodDark);
  posts.castShadow = true;
  group.add(posts);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.74), woodDark);
  roof.position.set(0, 0.78, 0);
  roof.rotation.x = 0.34;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);
  const roofSnow = new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.11, 0.62, 3, 0.05), snowBlobMat);
  roofSnow.position.set(0, 0.86, -0.01);
  roofSnow.rotation.x = 0.34;
  roofSnow.castShadow = true;
  roofSnow.receiveShadow = true;
  group.add(roofSnow);
  const dripParts = [];
  const blob = new THREE.SphereGeometry(1, 10, 6);
  for (let i = 0; i < 4; i++) {
    dripParts.push({ geometry: blob, matrix: mat4(-0.42 + i * 0.28, 0.7, 0.34, 0, i, 0, 0.16, 0.06, 0.1) });
  }
  const drips = new THREE.Mesh(mergeParts(dripParts), snowBlobMat);
  drips.castShadow = true;
  group.add(drips);

  const logParts = [];
  const endParts = [];
  const splitParts = [];
  const logGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  const endGeo = new THREE.CircleGeometry(1, 10);
  const rows = [5, 4, 4, 3, 2];
  const logR = 0.062;
  let placed = 0;
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.125 + (row % 2 ? 0.02 : 0);
      const y = 0.075 + row * 0.112;
      const z = 0.0 + ((placed % 3) - 1) * 0.015;
      const rr = logR * (0.9 + ((placed * 37) % 17) / 100);
      const g = logGeo.clone();
      g.rotateX(Math.PI / 2);
      g.scale(rr, rr, 0.46);
      g.translate(x, y, z);
      logParts.push({ geometry: g, matrix: null });
      for (const endZ of [z - 0.232, z + 0.232]) {
        const cg = new THREE.CircleGeometry(rr * 0.97, 10);
        if (endZ < z) cg.rotateY(Math.PI);
        cg.translate(x, y, endZ);
        endParts.push({ geometry: cg, matrix: null });
      }
      placed++;
    }
  });
  const logs = new THREE.Mesh(mergeParts(logParts), barkMat);
  logs.castShadow = true;
  logs.receiveShadow = true;
  group.add(logs);
  const ends = new THREE.Mesh(mergeParts(endParts), logEndMat);
  ends.castShadow = true;
  group.add(ends);

  const wedgeGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.46, 3);
  const wedges = [
    [0.18, 0.64, 0.02, 0.4],
    [-0.24, 0.6, 0.05, 1.2],
    [0.42, 0.07, 0.3, 2.0],
    [-0.52, 0.07, 0.12, 0.7],
  ];
  for (const [wx, wy, wz, ry] of wedges) {
    const g = wedgeGeo.clone();
    g.rotateX(Math.PI / 2);
    g.rotateZ(ry);
    g.translate(wx, wy, wz);
    splitParts.push({ geometry: g, matrix: null });
  }
  const splitLogs = new THREE.Mesh(mergeParts(splitParts), splitMat);
  splitLogs.castShadow = true;
  group.add(splitLogs);

  const topSnowParts = [
    { geometry: blob, matrix: mat4(-0.25, 0.7, 0.02, 0, 0.3, 0, 0.24, 0.055, 0.2) },
    { geometry: blob, matrix: mat4(0.3, 0.685, -0.02, 0, 0.8, 0, 0.19, 0.05, 0.18) },
    { geometry: blob, matrix: mat4(0.64, 0.02, 0.2, 0, 1, 0, 0.2, 0.055, 0.22) },
  ];
  const topSnow = new THREE.Mesh(mergeParts(topSnowParts), snowBlobMat);
  topSnow.castShadow = true;
  group.add(topSnow);

  // chopping stump + axe
  const stump = new THREE.Group();
  stump.position.set(0.7, 0, 0.24);
  const stubBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.25, 12), barkMat);
  stubBody.position.y = 0.12;
  stubBody.castShadow = true;
  stubBody.receiveShadow = true;
  stump.add(stubBody);
  const stubTop = new THREE.Mesh(new THREE.CircleGeometry(0.135, 14), logEndMat);
  stubTop.rotation.x = -Math.PI / 2;
  stubTop.position.y = 0.251;
  stump.add(stubTop);
  const stubSnow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), snowBlobMat);
  stubSnow.scale.set(0.15, 0.045, 0.13);
  stubSnow.position.set(-0.05, 0.27, 0.05);
  stump.add(stubSnow);
  const axe = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.46, 7), new THREE.MeshStandardMaterial({ color: 0x9c7048, roughness: 0.8 }));
  handle.position.y = 0.22;
  axe.add(handle);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.03), new THREE.MeshStandardMaterial({ color: 0x9da5aa, metalness: 0.85, roughness: 0.35 }));
  head.position.set(0.045, 0.36, 0);
  axe.add(head);
  axe.position.set(0.01, 0.25, -0.04);
  axe.rotation.set(0.25, 0.2, -0.62);
  stump.add(axe);
  group.add(stump);

  scene.add(group);
  return group;
}

function buildSled(scene, snowBlobMat, goldMat) {
  const group = new THREE.Group();
  group.name = 'sled';
  const sx = -1.0;
  const sz = 1.78;
  group.position.set(sx, snowHeightAt(sx, sz) + 0.01, sz);
  group.rotation.y = -0.52;
  group.rotation.z = 0.035;

  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb9c4cd, metalness: 0.95, roughness: 0.24, envMapIntensity: 1.4 });
  const woodMat = new THREE.MeshPhysicalMaterial({ map: makeWoodPlankTexture('#8a4c32', '#51291d', '#b3714d'), roughness: 0.72, clearcoat: 0.25, clearcoatRoughness: 0.5 });

  const runnerCurvePts = [
    new THREE.Vector3(0, 0.035, -0.42),
    new THREE.Vector3(0, 0.04, -0.15),
    new THREE.Vector3(0, 0.045, 0.22),
    new THREE.Vector3(0, 0.075, 0.4),
    new THREE.Vector3(0, 0.15, 0.52),
    new THREE.Vector3(0, 0.25, 0.56),
    new THREE.Vector3(0, 0.28, 0.52),
  ];
  for (const x of [-0.18, 0.18]) {
    const pts = runnerCurvePts.map((p) => new THREE.Vector3(x, p.y, p.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
    const runner = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.02, 7, false), metalMat);
    runner.castShadow = true;
    group.add(runner);
    const curlPts = [new THREE.Vector3(x, 0.28, 0.52), new THREE.Vector3(x + 0.02 * Math.sign(x), 0.31, 0.46), new THREE.Vector3(x, 0.3, 0.4)];
    const curl = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curlPts), 12, 0.016, 6, false), metalMat);
    group.add(curl);
  }
  const strutParts = [];
  const metalBar = new THREE.BoxGeometry(1, 1, 1);
  for (const z of [-0.32, 0.05, 0.3]) {
    strutParts.push({ geometry: metalBar, matrix: mat4(0, 0.055, z, 0, 0, 0, 0.4, 0.022, 0.035) });
  }
  for (const x of [-0.18, 0.18]) {
    for (const z of [-0.34, 0.06, 0.3]) {
      strutParts.push({ geometry: metalBar, matrix: mat4(x, 0.14, z, 0, 0, 0, 0.032, 0.18, 0.032) });
    }
  }
  const struts = new THREE.Mesh(mergeParts(strutParts), metalMat);
  group.add(struts);

  const slatParts = [];
  for (let i = 0; i < 6; i++) {
    slatParts.push(boxPart(0.48, 0.026, 0.065, 0, 0.235, -0.36 + i * 0.118));
  }
  for (const x of [-0.225, 0.225]) {
    slatParts.push(boxPart(0.04, 0.055, 0.72, x, 0.255, -0.02));
  }
  const deck = new THREE.Mesh(mergeParts(slatParts), woodMat);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const handleParts = [];
  const railPts = (x) => new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 0.27, -0.38),
    new THREE.Vector3(x, 0.29, -0.1),
    new THREE.Vector3(x, 0.31, 0.22),
    new THREE.Vector3(x, 0.4, 0.45),
  ]);
  for (const x of [-0.18, 0.18]) {
    const bar = new THREE.Mesh(new THREE.TubeGeometry(railPts(x), 24, 0.022, 6, false), woodMat);
    bar.castShadow = true;
    group.add(bar);
  }
  const snowParts = [
    { geometry: new THREE.SphereGeometry(1, 10, 6), matrix: mat4(-0.15, 0.26, -0.26, 0, 0.4, 0, 0.15, 0.035, 0.12) },
    { geometry: new THREE.SphereGeometry(1, 10, 6), matrix: mat4(0.1, 0.255, -0.32, 0, 0.8, 0, 0.12, 0.03, 0.1) },
  ];
  const snow = new THREE.Mesh(mergeParts(snowParts), snowBlobMat);
  group.add(snow);

  const bowMat = new THREE.MeshPhysicalMaterial({ color: 0xb12832, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color(0xff9c9c) });
  const bowParts = [];
  const loop = new THREE.TorusGeometry(0.055, 0.02, 6, 14);
  for (const s of [-1, 1]) {
    bowParts.push({ geometry: loop, matrix: mat4(s * 0.05, 0.31, 0.36, 0, 0.2, s * 0.6, 1.1, 0.8, 0.5) });
  }
  const bow = new THREE.Mesh(mergeParts(bowParts), bowMat);
  bow.position.set(0.12, 0.275, 0.06);
  group.add(bow);

  scene.add(group);
  return group;
}

function buildStumpsAndGrass(scene, snowBlobMat, barkMat, logEndMat) {
  const group = new THREE.Group();
  group.name = 'snowDetails';
  const stumps = [
    [-1.2, 2.3, 0.14, 0.24],
    [2.25, -1.0, 0.12, 0.2],
    [-1.75, 2.55, 0.15, 0.22],
  ];
  const parts = [];
  const ends = [];
  const caps = [];
  const blob = new THREE.SphereGeometry(1, 10, 6);
  stumps.forEach(([x, z, r, h], i) => {
    const gy = snowHeightAt(x, z);
    const g = new THREE.CylinderGeometry(r * 0.9, r * 1.06, h, 12);
    parts.push({ geometry: g, matrix: mat4(x, gy + h / 2 - 0.02, z, 0, i * 1.3, 0) });
    const cg = new THREE.CircleGeometry(r * 0.88, 14);
    cg.rotateX(-Math.PI / 2);
    ends.push({ geometry: cg, matrix: mat4(x, gy + h - 0.018, z) });
    caps.push({ geometry: blob, matrix: mat4(x - r * 0.2, gy + h + 0.005, z + r * 0.1, 0, i, 0, r * 0.85, r * 0.3, r * 0.7) });
  });
  const stumpMesh = new THREE.Mesh(mergeParts(parts), barkMat);
  stumpMesh.castShadow = true;
  stumpMesh.receiveShadow = true;
  group.add(stumpMesh);
  const stumpEnds = new THREE.Mesh(mergeParts(ends), logEndMat);
  group.add(stumpEnds);
  const stumpSnow = new THREE.Mesh(mergeParts(caps), snowBlobMat);
  stumpSnow.castShadow = true;
  group.add(stumpSnow);

  // scattered dry grass tufts
  const rand = mulberry32(661);
  const goldParts = [];
  const greenParts = [];
  const bladeGeo = new THREE.ConeGeometry(0.016, 1, 4);
  bladeGeo.translate(0, 0.5, 0);
  const spots = [
    [-2.25, 1.95, 1.2], [-1.95, 2.45, 0.8], [0.85, 2.75, 0.9], [1.95, 2.25, 0.7],
    [2.75, 0.35, 0.9], [-2.9, 1.35, 1.0], [-0.65, 2.55, 0.8], [1.9, -0.55, 0.8],
    [-1.55, -1.95, 0.9], [0.4, -2.5, 0.8], [-2.35, -0.75, 0.9], [2.5, -1.75, 0.7],
  ];
  spots.forEach(([cx, cz, spread], si) => {
    const n = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * spread * 0.28;
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      const gy = snowHeightAt(x, z);
      const hgt = 0.12 + rand() * 0.16;
      const arr = (i + si) % 3 === 0 ? greenParts : goldParts;
      arr.push({ geometry: bladeGeo, matrix: mat4(x, gy - 0.02, z, (rand() - 0.5) * 0.5, rand() * 6, (rand() - 0.5) * 0.5, 1, hgt, 1) });
    }
  });
  const gold = new THREE.Mesh(mergeParts(goldParts), new THREE.MeshStandardMaterial({ color: 0xc9a660, roughness: 0.9 }));
  const green = new THREE.Mesh(mergeParts(greenParts), new THREE.MeshStandardMaterial({ color: 0x6f8a5a, roughness: 0.9 }));
  gold.castShadow = true;
  green.castShadow = true;
  group.add(gold, green);

  // footprints
  const printParts = [];
  const trail = [
    [0.18, 2.28, 0.4], [0.36, 2.32, 0.5], [0.58, 2.26, 0.7], [0.78, 2.16, 0.85], [0.96, 2.02, 1.0], [1.12, 1.88, 1.1],
    [-0.26, 2.25, 0.3], [-0.46, 2.18, 0.45], [-0.66, 2.06, 0.65], [-0.84, 1.95, 0.8],
  ];
  for (let i = 0; i < trail.length; i++) {
    const [x, z, yaw] = trail[i];
    const gy = snowHeightAt(x, z);
    const g = new THREE.CircleGeometry(1, 10);
    g.rotateX(-Math.PI / 2);
    g.rotateY(yaw);
    printParts.push({ geometry: g, matrix: mat4(x, gy + 0.012, z, 0, 0, 0, 0.046, 1, 0.085) });
  }
  const prints = new THREE.Mesh(
    mergeParts(printParts),
    new THREE.MeshBasicMaterial({ color: 0x90a9c4, transparent: true, opacity: 0.52, depthWrite: false }),
  );
  prints.renderOrder = 1;
  group.add(prints);

  scene.add(group);
  return group;
}

export function createNature(scene, ctx) {
  const snowBlobMat = makeSnowBlobMat();
  const barkTex = makeBarkTexture();
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0xcbb29c, roughness: 0.9 });
  const logEndMat = new THREE.MeshStandardMaterial({ map: makeLogEndTexture(), roughness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd0a860, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.1 });

  const forest = buildForest(scene, snowBlobMat);
  const heroTree = buildHeroTree(scene, ctx, snowBlobMat);
  const reindeer = buildReindeer(scene, snowBlobMat);
  const fence = buildFence(scene, snowBlobMat, barkMat, logEndMat);
  const woodpile = buildWoodpile(scene, snowBlobMat, barkMat, logEndMat, goldMat);
  const sled = buildSled(scene, snowBlobMat, goldMat);
  const details = buildStumpsAndGrass(scene, snowBlobMat, barkMat, logEndMat);

  const update = (dt, t, nightMix) => {
    heroTree.update(dt, t, nightMix);
    reindeer.update(dt, t);
  };

  return {
    forest,
    heroTree,
    reindeer,
    fence,
    woodpile,
    sled,
    details,
    snowBlobMat,
    update,
  };
}