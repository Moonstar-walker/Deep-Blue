import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLOBE, RIVER, CAMERA_INIT } from './config.js';
import { makeCanvas, canvasTexture, mergeParts, mat4, boxPart, clamp, lerp, fbm, hash2, mulberry32 } from './util.js';
import {
  buildSnowTerrain,
  buildRiverGeometry,
  riverFrame,
  snowHeightAt,
  RIVER_SAMPLES,
} from './terrain.js';
import {
  makeSnowTexture,
  makeFrostBumpTexture,
  makeBrickTexture,
  makeStoneTexture,
  makeGlowTexture,
  makePlaqueTexture,
} from './textures.js';

function makeLacquerTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a1522';
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(404);
  for (let i = 0; i < 42; i++) {
    const x = rand() * 256;
    const w = 1 + rand() * 5;
    const light = rand() > 0.45;
    ctx.strokeStyle = light ? `rgba(152,52,62,${0.08 + rand() * 0.14})` : `rgba(24,4,10,${0.12 + rand() * 0.16})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) {
      ctx.lineTo(x + Math.sin(y * 0.03 + i * 1.7) * 4 + (rand() - 0.5) * 2, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = rand() * 256;
    const g = ctx.createLinearGradient(x, 0, x + 18, 0);
    g.addColorStop(0, 'rgba(255,190,170,0)');
    g.addColorStop(0.5, `rgba(255,186,168,${0.03 + rand() * 0.05})`);
    g.addColorStop(1, 'rgba(255,190,170,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 18, 256);
  }
  return canvasTexture(c, { repeat: [4, 1] });
}

function makeBase(scene) {
  const group = new THREE.Group();
  group.name = 'globeBase';

  const lacquerTex = makeLacquerTexture();
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: 0x8a2a3c,
    map: lacquerTex,
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.85,
    emissive: new THREE.Color(0x2a0710),
    emissiveIntensity: 0.35,
  });

  const profile = [
    [0.0, 0.0],
    [3.1, 0.0],
    [4.78, 0.0],
    [5.1, 0.015],
    [5.28, 0.09],
    [5.36, 0.26],
    [5.33, 0.46],
    [5.16, 0.62],
    [5.0, 0.8],
    [4.93, 1.02],
    [4.97, 1.2],
    [4.9, 1.38],
    [4.83, 1.52],
    [4.8, 1.84],
    [4.78, 2.14],
    [4.78, 2.34],
    [4.75, 2.46],
    [4.64, 2.54],
    [4.32, 2.57],
    [4.06, 2.57],
    [3.97, 2.54],
    [3.945, 2.44],
    [3.945, 2.3],
  ];
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const lathe = new THREE.LatheGeometry(pts, 128);
  const baseMesh = new THREE.Mesh(lathe, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd0a860,
    metalness: 0.92,
    roughness: 0.3,
    envMapIntensity: 1.2,
  });
  const darkGoldMat = new THREE.MeshStandardMaterial({
    color: 0xa37b3f,
    metalness: 0.88,
    roughness: 0.38,
    envMapIntensity: 1.0,
  });

  const rings = [
    { r: 5.19, y: 0.13, t: 0.048, mat: darkGoldMat },
    { r: 4.955, y: 1.34, t: 0.052, mat: goldMat },
    { r: 4.82, y: 1.62, t: 0.034, mat: darkGoldMat },
    { r: 4.77, y: 2.45, t: 0.055, mat: goldMat },
    { r: 3.985, y: 2.56, t: 0.03, mat: darkGoldMat },
  ];
  for (const rg of rings) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(rg.r, rg.t, 12, 128), rg.mat);
    torus.rotation.x = Math.PI / 2;
    torus.position.y = rg.y;
    torus.castShadow = true;
    torus.receiveShadow = true;
    group.add(torus);
  }

  const studParts = [];
  const studGeo = new THREE.SphereGeometry(0.058, 10, 8);
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const rr = 4.885;
    studParts.push({ geometry: studGeo, matrix: mat4(Math.cos(a) * rr, 1.88, Math.sin(a) * rr) });
  }
  const studs = new THREE.Mesh(mergeParts(studParts), goldMat);
  studs.castShadow = false;
  group.add(studs);

  const toothParts = [];
  const toothGeo = new THREE.BoxGeometry(0.075, 0.07, 0.02);
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    toothParts.push({ geometry: toothGeo, matrix: mat4(Math.cos(a) * 4.845, 1.52, Math.sin(a) * 4.845, 0, -a + Math.PI / 2, 0) });
  }
  const teeth = new THREE.Mesh(mergeParts(toothParts), goldMat);
  group.add(teeth);

  const plaqueGroup = new THREE.Group();
  const az = CAMERA_INIT.az;
  plaqueGroup.rotation.y = az;
  plaqueGroup.position.set(Math.sin(az) * 5.09, 0.74, Math.cos(az) * 5.09);
  const plaqueBack = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.52, 0.09, 3, 0.07), goldMat);
  plaqueBack.position.z = 0.0;
  plaqueBack.castShadow = true;
  const plaqueTex = makePlaqueTexture();
  const plaqueFaceMat = new THREE.MeshStandardMaterial({ map: plaqueTex, color: 0xffffff, metalness: 0.72, roughness: 0.36, envMapIntensity: 1.1 });
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.44), plaqueFaceMat);
  plaqueFace.position.z = 0.047;
  plaqueGroup.add(plaqueBack, plaqueFace);
  plaqueGroup.rotation.x = -0.03;
  group.add(plaqueGroup);

  scene.add(group);
  return { group, baseMat, goldMat, darkGoldMat };
}

function makeGlass(scene) {
  const group = new THREE.Group();
  group.name = 'glassShell';
  const geo = new THREE.SphereGeometry(GLOBE.R, 72, 48);

  const envMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9f4ff,
    roughness: 0.035,
    metalness: 0.0,
    transparent: true,
    opacity: 0.055,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.25,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const envMesh = new THREE.Mesh(geo, envMat);
  envMesh.position.y = GLOBE.cy;
  envMesh.renderOrder = 11;
  envMesh.name = 'glassEnv';
  group.add(envMesh);

  const fresnelMat = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: 0 },
      uStrength: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vP = mv.xyz;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform float uStrength;
      varying vec3 vN;
      varying vec3 vP;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(-vP);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.7);
        vec3 L1 = normalize(vec3(-0.46, 0.66, 0.6));
        float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 140.0);
        float sw = pow(max(dot(N, normalize(L1 + V)), 0.0), 16.0) * 0.12;
        vec3 L2 = normalize(vec3(0.6, 0.22, 0.78));
        float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 46.0) * 0.3;
        vec3 L3 = normalize(vec3(0.05, -0.72, 0.68));
        float s3 = pow(max(dot(N, normalize(L3 + V)), 0.0), 30.0) * 0.22;
        float band = smoothstep(0.2, 0.82, N.y) * 0.055 + smoothstep(-0.25, -0.86, N.y) * 0.06;
        vec3 rimCol = mix(vec3(0.76, 0.9, 1.0), vec3(0.62, 0.74, 1.0), uNight);
        vec3 hiCol = mix(vec3(1.0, 0.97, 0.9), vec3(0.82, 0.9, 1.0), uNight * 0.45);
        vec3 col = rimCol * fres * 0.7 + hiCol * (s1 * 1.65 + sw + s2 + s3) + rimCol * band;
        float alpha = clamp(fres * 0.5 + s1 * 0.85 + sw * 0.5 + s2 * 0.35 + s3 * 0.25 + band * 0.55, 0.0, 0.88);
        gl_FragColor = vec4(col * uStrength, alpha * uStrength);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
  const fresnelMesh = new THREE.Mesh(geo, fresnelMat);
  fresnelMesh.position.y = GLOBE.cy;
  fresnelMesh.renderOrder = 12;
  fresnelMesh.name = 'glassFresnel';
  group.add(fresnelMesh);

  scene.add(group);
  return { group, fresnelMat, envMat, fresnelMesh, envMesh };
}

function makeHat(scene) {
  const group = new THREE.Group();
  group.name = 'santaHat';
  group.position.set(0.02, GLOBE.top - 0.17, 0.0);
  group.rotation.set(0.1, 0.05, -0.24);

  const velvetMat = new THREE.MeshPhysicalMaterial({
    color: 0x9e1f2d,
    roughness: 0.82,
    metalness: 0,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xff8e8e),
    sheenRoughness: 0.65,
    envMapIntensity: 0.35,
  });
  const velvetBump = makeFrostBumpTexture();
  velvetBump.repeat.set(2, 2);
  velvetMat.bumpMap = velvetBump;
  velvetMat.bumpScale = 0.012;

  const fluffMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6efe3,
    roughness: 0.96,
    metalness: 0,
    sheen: 0.5,
    sheenColor: new THREE.Color(0xffffff),
    sheenRoughness: 0.85,
    envMapIntensity: 0.3,
  });

  const hatH = 1.82;
  const bodyGeo = new THREE.ConeGeometry(1.08, hatH, 36, 22, true);
  bodyGeo.translate(0, hatH / 2, 0);
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clamp(y / hatH, 0, 1);
    const bend = t * t * t;
    pos.setX(i, pos.getX(i) + 0.72 * bend);
    pos.setZ(i, pos.getZ(i) + 0.18 * bend);
    pos.setY(i, y - 0.2 * t * t * t * t);
  }
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, velvetMat);
  body.castShadow = false;
  body.receiveShadow = true;
  group.add(body);

  const brimGeo = new THREE.TorusGeometry(1.12, 0.245, 16, 56);
  const brim = new THREE.Mesh(brimGeo, fluffMat);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.06;
  brim.castShadow = false;
  brim.receiveShadow = true;
  group.add(brim);

  const rand = mulberry32(88);
  const puffs = [];
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + rand() * 0.08;
    const rr = 1.12 + (rand() - 0.5) * 0.09;
    const s = 0.1 + rand() * 0.085;
    puffs.push({ geometry: puffGeo, matrix: mat4(Math.cos(a) * rr, 0.06 + (rand() - 0.5) * 0.13, Math.sin(a) * rr, 0, 0, 0, s, s * (0.8 + rand() * 0.3), s) });
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const s = 0.085 + rand() * 0.06;
    puffs.push({ geometry: puffGeo, matrix: mat4(Math.cos(a) * 1.02, 0.22 + rand() * 0.1, Math.sin(a) * 1.02, 0, 0, 0, s, s, s) });
  }
  const cuffFluff = new THREE.Mesh(mergeParts(puffs), fluffMat);
  cuffFluff.castShadow = false;
  group.add(cuffFluff);

  const tipX = 0.74;
  const tipY = hatH - 0.22;
  const tipZ = 0.18;
  const pomParts = [];
  const pomGeo = new THREE.SphereGeometry(1, 12, 10);
  for (let i = 0; i < 12; i++) {
    const a = rand() * Math.PI * 2;
    const b = rand() * Math.PI;
    const rr = i === 0 ? 0 : 0.12 + rand() * 0.1;
    const s = i === 0 ? 0.27 : 0.14 + rand() * 0.08;
    pomParts.push({
      geometry: pomGeo,
      matrix: mat4(tipX + Math.cos(a) * Math.sin(b) * rr, tipY + Math.cos(b) * rr * 0.8, tipZ + Math.sin(a) * Math.sin(b) * rr, 0, 0, 0, s, s, s),
    });
  }
  const pom = new THREE.Mesh(mergeParts(pomParts), fluffMat);
  pom.castShadow = false;
  group.add(pom);

  scene.add(group);
  return { group, velvetMat, fluffMat, tip: new THREE.Vector3(tipX, tipY, tipZ) };
}

function makeSnowRocksAndIce(scene, snowMat) {
  const group = new THREE.Group();
  group.name = 'riverBanks';

  const stoneMat = new THREE.MeshStandardMaterial({ map: makeStoneTexture('#bdb8b0'), color: 0xffffff, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.5 });
  const rand = mulberry32(1207);
  const stoneParts = [];
  const snowParts = [];
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4eefb,
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.7,
    envMapIntensity: 1.7,
    depthWrite: false,
  });
  const iceParts = [];

  const placeRock = (x, z, s, flat = 0.72) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const baseY = snowHeightAt(x, z);
    const p = g.attributes.position;
    const seed = rand() * 100;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i);
      const pz = p.getZ(i);
      const k = 1 + (hash2(Math.round(px * 37 + pz * 19), Math.round(py * 31 - pz * 13), seed) - 0.5) * 0.24;
      p.setXYZ(i, px * k, py * k, pz * k);
    }
    g.computeVertexNormals();
    stoneParts.push({
      geometry: g,
      matrix: mat4(x, baseY + s * 0.28, z, rand() * 0.3, rand() * 6.28, rand() * 0.25, s * (0.92 + rand() * 0.28), s * flat, s * (0.86 + rand() * 0.28)),
    });
    const sg = new THREE.SphereGeometry(1, 10, 7);
    snowParts.push({
      geometry: sg,
      matrix: mat4(x + (rand() - 0.5) * 0.08, baseY + s * 0.62, z + (rand() - 0.5) * 0.08, 0, rand() * 6, 0, s * 0.82, s * 0.3, s * 0.78),
    });
  };

  for (let i = 0; i < RIVER_SAMPLES; i += 6) {
    const t = i / RIVER_SAMPLES;
    if (t < 0.06 || t > 0.95) continue;
    const f = riverFrame(t);
    for (const side of [-1, 1]) {
      if (rand() < 0.34) continue;
      const off = f.hw + 0.22 + rand() * 0.32;
      const x = f.x + f.nx * side * off;
      const z = f.z + f.nz * side * off;
      if (Math.hypot(x, z) > 3.85) continue;
      placeRock(x, z, 0.1 + rand() * 0.12, 0.62 + rand() * 0.2);
    }
  }
  const extraRocks = [
    [-2.45, 1.55, 0.2],
    [0.45, 2.75, 0.15],
    [-1.15, 2.7, 0.13],
    [2.8, -1.1, 0.19],
    [0.6, -2.95, 0.17],
    [-2.9, 1.75, 0.16],
  ];
  for (const [x, z, s] of extraRocks) placeRock(x, z, s, 0.68);

  const stones = new THREE.Mesh(mergeParts(stoneParts), stoneMat);
  stones.castShadow = true;
  stones.receiveShadow = true;
  group.add(stones);
  const rockSnow = new THREE.Mesh(mergeParts(snowParts), snowMat);
  rockSnow.castShadow = true;
  rockSnow.receiveShadow = true;
  group.add(rockSnow);

  for (let k = 0; k < 16; k++) {
    const t = 0.12 + rand() * 0.76;
    const f = riverFrame(t);
    const side = rand() > 0.5 ? 1 : -1;
    const off = f.hw * (0.82 + rand() * 0.22);
    const x = f.x + f.nx * side * off;
    const z = f.z + f.nz * side * off;
    const g = new THREE.CircleGeometry(1, 9);
    const sx = 0.12 + rand() * 0.2;
    const sz = 0.28 + rand() * 0.42;
    iceParts.push({
      geometry: g,
      matrix: mat4(x, RIVER.surfaceY + 0.035 + k * 0.0004, z, -Math.PI / 2 + (rand() - 0.5) * 0.06, 0, rand() * Math.PI, sx, sz, 1),
    });
  }
  const ice = new THREE.Mesh(mergeParts(iceParts), iceMat);
  ice.renderOrder = 2;
  group.add(ice);

  scene.add(group);
  return { group, stoneMat, iceMat };
}

export function createGlobe(scene, renderer) {
  const base = makeBase(scene);
  const glass = makeGlass(scene);
  const hat = makeHat(scene);

  const snowTex = makeSnowTexture();
  const snowBump = makeFrostBumpTexture();
  const snowMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: snowTex,
    bumpMap: snowBump,
    bumpScale: 0.03,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.55,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xd8ecff),
    sheenRoughness: 0.8,
    envMapIntensity: 0.38,
  });

  const terrain = buildSnowTerrain(snowMat);
  const snowPlainMat = snowMat.clone();
  snowPlainMat.vertexColors = false;
  snowPlainMat.needsUpdate = true;
  terrain.mesh.material = snowMat;
  terrain.collar.material = snowPlainMat;
  scene.add(terrain.group);

  const riverUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.7, 0.55).normalize() },
    uDeep: { value: new THREE.Color('#0d4552') },
    uShallow: { value: new THREE.Color('#2a7d80') },
    uSkyDay: { value: new THREE.Color('#e4f1fb') },
    uSkyNight: { value: new THREE.Color('#4d61a6') },
    uHighlight: { value: new THREE.Color('#d6f4f3') },
  };
  const riverMat = new THREE.ShaderMaterial({
    uniforms: riverUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNight;
      uniform vec3 uSunDir;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSkyDay;
      uniform vec3 uSkyNight;
      uniform vec3 uHighlight;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vec2 p = vec2(vUv.x * 1.85 - uTime * 0.26, vUv.y * 3.4);
        float w1 = sin(p.y * 2.6 + sin(p.x * 2.2 + 0.8) * 1.5 + uTime * 0.22) * 0.5 + 0.5;
        float w2 = sin(p.x * 4.4 - p.y * 1.7 + uTime * 0.34) * 0.5 + 0.5;
        float w3 = sin((p.x + p.y) * 6.4 + uTime * 0.5) * 0.5 + 0.5;
        float flow = w1 * w2;
        float streak = smoothstep(0.66, 0.88, flow) * (0.55 + 0.45 * w3);
        float sparkle = smoothstep(0.9, 0.985, flow * w3) * 0.9;
        float across = abs(vUv.y - 0.5) * 2.0;
        float edge = smoothstep(0.35, 1.0, across);
        vec3 base = mix(uDeep, uShallow, edge * 0.55 + w1 * 0.14);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (N.y < 0.0) N = -N;
        N = normalize(vec3(sin(p.x * 6.0 + uTime) * 0.08, 1.0, cos(p.y * 5.0 - uTime * 0.8) * 0.08));
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
        vec3 sky = mix(uSkyDay, uSkyNight, uNight);
        vec3 col = base + sky * fres * 0.42;
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 84.0);
        vec3 sunCol = mix(vec3(1.0, 0.94, 0.82), vec3(0.65, 0.78, 1.0), uNight);
        col += sunCol * spec * 0.9;
        vec3 hi = mix(uHighlight, vec3(0.68, 0.82, 1.0), uNight * 0.45);
        col += hi * (streak * 0.5 + sparkle * 0.75);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const riverMesh = new THREE.Mesh(buildRiverGeometry(132, 7), riverMat);
  riverMesh.name = 'river';
  riverMesh.receiveShadow = false;
  scene.add(riverMesh);

  const banks = makeSnowRocksAndIce(scene, snowPlainMat);
  const glowTex = makeGlowTexture();

  const update = (dt, t, nightMix, sunDir) => {
    riverUniforms.uTime.value = t;
    riverUniforms.uNight.value = nightMix;
    if (sunDir) riverUniforms.uSunDir.value.copy(sunDir);
    glass.fresnelMat.uniforms.uNight.value = nightMix;
    glass.envMat.envMapIntensity = lerp(1.25, 1.05, nightMix);
    glass.fresnelMat.uniforms.uStrength.value = lerp(0.95, 0.88, nightMix);
  };

  return {
    base,
    glass,
    hat,
    snowMat,
    snowPlainMat,
    terrain,
    river: riverMesh,
    riverUniforms,
    banks,
    glowTex,
    update,
  };
}