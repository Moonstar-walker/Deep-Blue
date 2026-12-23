import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import './style.css';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeOutBack = (t) => {
  t = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261225);
const rand = (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));
const C = (hex) => new THREE.Color(hex);
const TAU = Math.PI * 2;

const isCompactView = () => window.innerWidth < 900 || window.innerWidth / window.innerHeight < 1.15;
let compact = isCompactView();
const Q = compact ? 0.64 : 1;

const STAR_Y = 6.92;
const SEQ_END = 40.8;
const CHAPTERS = [
  { t: 0, name: '星火初临', en: 'A STAR IS BORN' },
  { t: 4.1, name: '光脉蜿蜒', en: 'RIBBON OF LIGHT' },
  { t: 11.4, name: '松枝舒展', en: 'EVERGREEN BLOOM' },
  { t: 19.6, name: '繁星点灯', en: 'LIGHTS & ORNAMENTS' },
  { t: 27.2, name: '雪原来信', en: 'GIFTS IN THE SNOW' },
  { t: 33.6, name: '祝福降临', en: 'A WISH UPON THE STARS' },
  { t: 40.8, name: '星愿盛放', en: 'MAKE A WISH' },
];
const WISH_LINES = [
  '愿星光落满你的心愿，愿长夜总有灯火可亲。',
  '愿你所念皆星河，所行皆坦途。',
  '愿平安喜乐，得偿所愿，岁岁常欢愉。',
  '愿今冬的每一片雪，都替好运落在你肩上。',
  'Merry Christmas，愿你的世界永远闪闪发光。',
];

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const loaderEl = $('loader');
const wishEl = $('wish');
const wishLineEl = $('wishLine');
const wishBtn = $('wishBtn');
const flashEl = $('flash');
const chapterEl = $('chapter');
const chIdxEl = $('chIdx');
const chNameEl = $('chName');
const chEnEl = $('chEn');
const trackFillEl = $('trackFill');
const trackDotsEl = $('trackDots');
const musicBtn = $('musicBtn');
const skipBtn = $('skipBtn');
const replayBtn = $('replayBtn');
const hintEl = $('hint');

/* ============================================================
   Renderer / camera / composer
   ============================================================ */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
renderer.setClearColor(0x030616, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.99;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
canvas.addEventListener('webglcontextrestored', () => { window.location.reload(); }, false);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x060c26, 0.011);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 230);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());

const shared = { uTime: { value: 0 }, uScale: { value: 700 } };
const PT = {};
const treeCounts = { blobs: 0, needles: 0, ribbon: 0, garland: 0, ornaments: 0, gifts: 0, snow: 0, stars: 0 };

/* ============================================================
   Canvas textures
   ============================================================ */
function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.62)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeSnowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const r = mulberry32(991);
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256;
    const y = (i / 256) | 0;
    let v = 224 + 16 * Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2.0) * Math.cos(y * 0.09) + (r() - 0.5) * 22;
    v = clamp(v, 185, 255);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = Math.min(255, v + 6);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function makeEnvTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#050a22');
  grad.addColorStop(0.42, '#1b2a6b');
  grad.addColorStop(0.55, '#2c2a63');
  grad.addColorStop(1, '#120c22');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  const blob = (x, y, r, c0) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, c0);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(350, 86, 95, 'rgba(255,220,170,0.95)');
  blob(120, 100, 85, 'rgba(150,205,255,0.8)');
  blob(470, 150, 78, 'rgba(255,130,160,0.55)');
  blob(250, 60, 70, 'rgba(180,160,255,0.5)');
  const r = mulberry32(77);
  for (let i = 0; i < 90; i++) {
    const x = r() * 512, y = r() * 150;
    g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.55})`;
    g.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  return new THREE.CanvasTexture(c);
}
function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(4,6,18,0.92)');
  grad.addColorStop(0.5, 'rgba(4,6,18,0.5)');
  grad.addColorStop(1, 'rgba(4,6,18,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = makeGlowTexture();
const snowTex = makeSnowTexture();
const shadowTex = makeShadowTexture();
{
  const envSrc = makeEnvTexture();
  envSrc.mapping = THREE.EquirectangularReflectionMapping;
  envSrc.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(envSrc).texture;
  scene.environmentIntensity = 0.85;
  envSrc.dispose();
  pmrem.dispose();
}

/* ============================================================
   Sky, stars, halos
   ============================================================ */
function makeSkyTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const data = img.data;
  const smooth2 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const makeLayer = (seed, low, mid, high, gain) => {
    const curtain = new Float32Array(W), flow = new Float32Array(W), rayPh = new Float32Array(W), bend = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const warp = Math.sin(u * TAU * 3.0 + seed * 1.3) * 1.6 + Math.sin(u * TAU * 1.0 + seed * 2.7) * 0.9;
      const base = Math.max(0, Math.sin(u * TAU * 2.4 + warp * 1.8 + seed * 3.9));
      curtain[x] = Math.pow(base, 2.2);
      flow[x] = 0.68 + 0.32 * Math.sin(u * TAU * 5.0 - seed * 2.1);
      rayPh[x] = u * TAU * 46.0 + warp * 6.0 + seed * 5.1;
      bend[x] = Math.sin(u * TAU * 4.0 + seed * 2.3) * 0.03 + Math.sin(u * TAU * 2.0 - seed) * 0.015;
    }
    return { curtain, flow, rayPh, bend, low, mid, high, gain };
  };
  const L1 = makeLayer(1.7, [30, 238, 168], [48, 165, 255], [150, 92, 255], 1.0);
  const L2 = makeLayer(4.6, [240, 96, 190], [126, 104, 255], [80, 205, 255], 0.72);
  const mix3 = (L, t) => {
    if (t < 0.5) { const k = smooth2(t * 2); return [lerp(L.low[0], L.mid[0], k), lerp(L.low[1], L.mid[1], k), lerp(L.low[2], L.mid[2], k)]; }
    const k = smooth2((t - 0.5) * 2);
    return [lerp(L.mid[0], L.high[0], k), lerp(L.mid[1], L.high[1], k), lerp(L.mid[2], L.high[2], k)];
  };
  const colsA = [], colsB = [];
  for (let i = 0; i < 33; i++) { colsA.push(mix3(L1, i / 32)); colsB.push(mix3(L2, i / 32)); }
  for (let y = 0; y < H; y++) {
    const v = 1 - y / H;
    let br0, bg0, bb0;
    if (v > 0.5) {
      const t = smooth2((v - 0.5) / 0.48);
      br0 = lerp(22, 3, t); bg0 = lerp(24, 5, t); bb0 = lerp(72, 16, t);
    } else if (v > 0.28) {
      const t = smooth2((0.5 - v) / 0.22);
      br0 = lerp(22, 9, t); bg0 = lerp(24, 13, t); bb0 = lerp(72, 40, t);
    } else {
      const t = smooth2((0.28 - v) / 0.28);
      br0 = lerp(9, 3, t); bg0 = lerp(13, 5, t); bb0 = lerp(40, 14, t);
    }
    const hump = Math.exp(-Math.pow((v - 0.44) / 0.12, 2));
    br0 += hump * 7; bg0 += hump * 4; bb0 += hump * 13;
    for (let x = 0; x < W; x++) {
      const vA = v + L1.bend[x];
      const bandA = smooth2((vA - 0.325) / 0.035) * (1 - smooth2((vA - 0.43) / 0.085));
      const tA = clamp((v - 0.33) / 0.25, 0, 1);
      const cA = colsA[(tA * 32) | 0];
      const rayA = Math.max(0, 0.5 + 0.5 * Math.sin(L1.rayPh[x] + v * 34.0));
      const aA = Math.min(bandA * L1.curtain[x] * L1.flow[x] * L1.gain, 1.0) * 0.68 * (0.45 + 0.55 * rayA * rayA);
      const vB = v + L2.bend[x];
      const bandB = smooth2((vB - 0.505) / 0.02) * (1 - smooth2((vB - 0.545) / 0.075));
      const tB = clamp((v - 0.5) / 0.16, 0, 1);
      const cB = colsB[(tB * 32) | 0];
      const rayB = Math.max(0, 0.5 + 0.5 * Math.sin(L2.rayPh[x] + v * 38.0));
      const aB = Math.min(bandB * L2.curtain[x] * L2.flow[x] * L2.gain, 1.0) * 0.4 * (0.45 + 0.55 * rayB * rayB);
      const i = (y * W + x) * 4;
      data[i] = clamp(br0 + cA[0] * aA + cB[0] * aB, 0, 255);
      data[i + 1] = clamp(bg0 + cA[1] * aA + cB[1] * aB, 0, 255);
      data[i + 2] = clamp(bb0 + cA[2] * aA + cB[2] * aB, 0, 255);
      data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}
const skyMat = new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 28), skyMat);
skyMesh.renderOrder = -20;
scene.add(skyMesh);

const starsMat = new THREE.ShaderMaterial({
  uniforms: { uTime: shared.uTime, uScale: shared.uScale, uDim: { value: 1 } },
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uTime;
    uniform float uScale;
    uniform float uDim;
    attribute float aSize;
    attribute float aPhase;
    attribute vec3 aColor;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float tw = 0.5 + 0.5 * sin(uTime * (0.7 + fract(aPhase * 5.3) * 2.4) + aPhase * 6.2831);
      gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 14.0) * (0.82 + 0.36 * tw);
      gl_Position = projectionMatrix * mv;
      vColor = aColor * (0.55 + 0.75 * tw) * uDim;
      vAlpha = 1.0;
    }`,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = pow(smoothstep(0.5, 0.0, d), 1.6);
      gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
    }`,
});
{
  const N = compact ? 1050 : 1750;
  const pos = [], col = [], size = [], phase = [];
  const palette = ['#ffffff', '#dfe8ff', '#bcd6ff', '#ffe6bd', '#ffc7d8', '#c7e9ff'];
  for (let i = 0; i < N; i++) {
    const u = rand(-0.18, 1);
    const a = rand(TAU);
    const r = rand(58, 88);
    const s = Math.sqrt(1 - u * u);
    pos.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
    const c = C(palette[(rand() * palette.length) | 0]);
    const b = rand(0.3, 1.05);
    col.push(c.r * b, c.g * b, c.b * b);
    size.push(rand(0.18, 0.72) * (rand() < 0.05 ? 1.5 : 1) * (compact ? 1.25 : 1));
    phase.push(rand());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  const stars = new THREE.Points(g, starsMat);
  PT.stars = stars;
  treeCounts.stars = N;
  stars.frustumCulled = false;
  stars.renderOrder = -18;
  scene.add(stars);
}

const haloBig = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x3d58ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false }));
haloBig.scale.set(30, 30, 1);
haloBig.renderOrder = -12;
scene.add(haloBig);
const haloWarm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa45a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false }));
haloWarm.scale.set(12, 12, 1);
haloWarm.renderOrder = -11;
scene.add(haloWarm);

/* ============================================================
   Lights
   ============================================================ */
const hemi = new THREE.HemisphereLight(0x8aa4ff, 0x1b1738, 0.74);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xbdd4ff, 1.55);
moon.position.set(-8.5, 13, 9.5);
scene.add(moon);
const starLight = new THREE.PointLight(0xffcf86, 0, 26, 1.35);
starLight.position.set(0, STAR_Y, 0.9);
scene.add(starLight);
const warmLight = new THREE.PointLight(0xffb26b, 0, 19, 1.35);
warmLight.position.set(0, 1.9, 3.2);
scene.add(warmLight);
const roseLight = new THREE.PointLight(0xff7f9f, 0, 20, 1.4);
roseLight.position.set(-5.6, 3.2, 2.6);
const cyanLight = new THREE.PointLight(0x74d9ff, 0, 20, 1.4);
cyanLight.position.set(5.4, 4.2, -2.2);

/* ============================================================
   Island / rune / crystals / ground sparkles
   ============================================================ */
function snowY(x, z) {
  const rho = Math.min(Math.hypot(x, z), 5.6);
  let y = 0.44 - 0.085 * Math.pow(rho / 5.4, 2.0);
  y += 0.026 * Math.sin(x * 1.65 + 0.6) * Math.cos(z * 1.42 - 0.3) + 0.014 * Math.sin((x + z) * 2.1);
  if (rho > 4.85) y -= 0.22 * Math.pow((rho - 4.85) / 0.55, 2.0);
  return y;
}
const snowMat = new THREE.MeshStandardMaterial({ map: snowTex, color: 0xe2ebff, roughness: 0.9, metalness: 0.02, emissive: 0x101c48, emissiveIntensity: 0.26 });
{
  const SEG = 100, RINGS = 26, R = 5.4;
  const pos = [0, snowY(0, 0), 0];
  for (let i = 1; i <= RINGS; i++) {
    const r = R * (i / RINGS);
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * TAU;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x, snowY(x, z), z);
    }
  }
  const idx = [];
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j);
  for (let i = 1; i < RINGS; i++) {
    const a0 = 1 + (i - 1) * SEG, b0 = 1 + i * SEG;
    for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG;
      idx.push(a0 + j, a0 + j1, b0 + j, a0 + j1, b0 + j1, b0 + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, snowMat);
  scene.add(ground);

  const shellPts = [
    new THREE.Vector2(5.4, 0.17), new THREE.Vector2(4.95, -0.15), new THREE.Vector2(4.05, -0.68),
    new THREE.Vector2(3.05, -1.45), new THREE.Vector2(1.95, -2.35), new THREE.Vector2(0.95, -3.0), new THREE.Vector2(0.02, -3.25),
  ];
  const shell = new THREE.Mesh(
    new THREE.LatheGeometry(shellPts, 84),
    new THREE.MeshStandardMaterial({ color: 0x101d46, roughness: 0.6, metalness: 0.3, flatShading: true, emissive: 0x0a1650, emissiveIntensity: 0.7 })
  );
  scene.add(shell);
}
const rimRing = new THREE.Mesh(
  new THREE.TorusGeometry(5.39, 0.036, 8, 180),
  new THREE.MeshBasicMaterial({ color: 0x9be8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
);
rimRing.rotation.x = Math.PI / 2;
rimRing.position.y = 0.18;
rimRing.renderOrder = 2;
scene.add(rimRing);

{
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x9fe2ff, roughness: 0.14, metalness: 0.1, transparent: true, opacity: 0.74, emissive: 0x2d86c8, emissiveIntensity: 0.85, envMapIntensity: 1.3 });
  const crystalGeo = new THREE.ConeGeometry(0.14, 1, 6);
  const clusters = [[0.55, 4.45], [1.5, 4.7], [2.55, 4.35], [3.45, 4.75], [4.45, 4.4], [5.3, 4.72], [0.0, 4.7]];
  clusters.forEach(([a, r], ci) => {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const g = new THREE.Group();
    g.position.set(x, snowY(x, z) - 0.04, z);
    const main = new THREE.Mesh(crystalGeo, iceMat);
    const h = rand(0.7, 1.25);
    main.scale.set(rand(0.85, 1.2), h, rand(0.85, 1.2));
    main.position.y = h * 0.5;
    main.rotation.z = rand(-0.16, 0.16);
    main.rotation.x = rand(-0.12, 0.12);
    g.add(main);
    for (let k = 0; k < 2; k++) {
      const s = new THREE.Mesh(crystalGeo, iceMat);
      const sh = h * rand(0.4, 0.62);
      s.scale.set(0.75, sh, 0.75);
      s.position.set(rand(-0.18, 0.18), sh * 0.48, rand(-0.18, 0.18));
      s.rotation.z = rand(-0.5, 0.5);
      s.rotation.x = rand(-0.4, 0.4);
      g.add(s);
    }
    g.rotation.y = ci * 1.1;
    scene.add(g);
  });
}

const runeMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: shared.uTime,
    uRune: { value: 0 },
    uPulse: { value: 0 },
    uColA: { value: C('#ffd489') },
    uColB: { value: C('#86e6ff') },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime, uRune, uPulse;
    uniform vec3 uColA, uColB;
    varying vec2 vUv;
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float r = length(p);
      if (r > 1.0) discard;
      float a = atan(p.y, p.x);
      float ring1 = smoothstep(0.014, 0.0, abs(r - 0.76));
      float ring2 = smoothstep(0.009, 0.0, abs(r - 0.88));
      float dashes = step(0.32, fract(a * 18.0 / 6.2831 + uTime * 0.1));
      float outer = ring1 * (0.5 + 0.5 * dashes) + ring2 * 0.85;
      float spokes = pow(max(0.0, cos(a * 6.0 + uTime * 0.22)), 30.0) * smoothstep(0.36, 0.42, r) * smoothstep(0.82, 0.74, r);
      float hex = pow(max(0.0, cos(a * 3.0 - uTime * 0.16)), 70.0) * smoothstep(0.34, 0.4, r) * smoothstep(0.8, 0.7, r) * 0.8;
      float runes = step(0.72, fract((a * 24.0 + r * 7.0) / 6.2831 + uTime * 0.04)) * smoothstep(0.9, 0.92, r) * smoothstep(0.985, 0.95, r);
      float flake = pow(max(0.0, cos(a * 12.0)), 50.0) * smoothstep(0.5, 0.56, r) * smoothstep(0.72, 0.66, r);
      float wave = 0.75 + 0.25 * sin(r * 34.0 - uTime * 2.0);
      float alpha = (outer + spokes * 0.7 + hex + runes * 0.7 + flake * 0.85) * wave;
      alpha *= uRune * (1.0 + uPulse * 1.8);
      alpha *= smoothstep(1.0, 0.92, r);
      vec3 c = mix(uColA, uColB, clamp(smoothstep(0.3, 0.9, r) * 0.7 + 0.18 * sin(a * 3.0 + uTime * 0.6), 0.0, 1.0));
      gl_FragColor = vec4(c * alpha, 1.0);
    }`,
});
{
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 6.9), runeMat);
  rune.rotation.x = -Math.PI / 2;
  rune.position.y = 0.512;
  rune.renderOrder = 2;
  scene.add(rune);
}
const groundGlowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb373, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
{
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.5, 48), groundGlowMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.505;
  disc.renderOrder = 1;
  scene.add(disc);
}
const treeShadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0, depthWrite: false });
{
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.0, 48), treeShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.498;
  shadow.renderOrder = 1;
  scene.add(shadow);
}

function makeGlowMaterial({ sizeMul = 1, gain = 1, soft = 1.7 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uScale: shared.uScale,
      uLights: { value: 0 },
      uSizeMul: { value: sizeMul },
      uGain: { value: gain },
      uSoft: { value: soft },
    },
    vertexShader: `
      uniform float uTime, uScale, uLights, uSizeMul;
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aOrder;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float ign = smoothstep(aOrder * 0.93, aOrder * 0.93 + 0.08, uLights);
        float tw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(aPhase * 7.13) * 2.3) + aPhase * 6.2831);
        float pulse = 0.86 + 0.14 * sin(uTime * 0.9 + aPhase * 11.0);
        float s = mix(0.12, 1.0, ign) * (0.76 + 0.4 * tw);
        gl_PointSize = clamp(aSize * uSizeMul * s * uScale / max(0.1, -mv.z), 0.0, 72.0);
        gl_Position = projectionMatrix * mv;
        vColor = aColor * (0.72 + 0.68 * tw) * pulse;
        vAlpha = ign;
      }`,
    fragmentShader: `
      uniform float uGain, uSoft;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float a = pow(smoothstep(0.5, 0.0, d), uSoft);
        gl_FragColor = vec4(vColor * a * vAlpha * uGain, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
}

const groundSparkleMat = makeGlowMaterial({ sizeMul: 1, gain: 1.15, soft: 1.6 });
{
  const N = compact ? 260 : 380;
  const pos = [], col = [], size = [], phase = [], order = [];
  const pal = ['#ffffff', '#cfeeff', '#ffe2a8', '#b8dcff'];
  for (let i = 0; i < N; i++) {
    const a = rand(TAU);
    const r = Math.sqrt(rand(0.04, 1)) * 5.15;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, snowY(x, z) + 0.035, z);
    const c = C(pal[(rand() * pal.length) | 0]);
    const b = rand(0.7, 1.3);
    col.push(c.r * b, c.g * b, c.b * b);
    size.push(rand(0.03, 0.075));
    phase.push(rand());
    order.push(rand(0, 0.82));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aOrder', new THREE.Float32BufferAttribute(order, 1));
  const pts = new THREE.Points(g, groundSparkleMat);
  PT.groundSparkles = pts;
  pts.renderOrder = 3;
  scene.add(pts);
}

/* ============================================================
   Christmas tree — foliage, ribbon stream, lights, ornaments, star
   ============================================================ */
const TIER_R = [2.42, 2.14, 1.86, 1.58, 1.28, 0.98, 0.68];
const TIER_N = [15, 14, 13, 12, 11, 10, 9];
const TIER_D = [0.68, 0.63, 0.58, 0.53, 0.47, 0.4, 0.32];
const tierTop = (t) => 1.45 + t * 0.88;

function boughPoint(t, k, s) {
  const n = TIER_N[t];
  const r = TIER_R[t];
  const droop = TIER_D[t];
  const bAngle = (k / n) * TAU + t * 0.37 + 0.11;
  const rad = 0.1 + s * (r - 0.08);
  const y = tierTop(t) - droop * Math.pow(s, 1.6) + 0.05 * Math.sin(s * Math.PI);
  const ang = bAngle + s * 0.32;
  return { x: Math.cos(ang) * rad, y, z: Math.sin(ang) * rad, ang, rad, s };
}

const foliageU = { uTime: shared.uTime, uScale: shared.uScale, uGrow: { value: 0 }, uGlobal: { value: 0.9 }, uTwinkle: { value: 0.35 }, uOpacity: { value: 0.62 } };
const bodyMat = new THREE.ShaderMaterial({
  uniforms: foliageU,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.NormalBlending,
  vertexShader: `
    uniform float uTime, uScale, uGrow, uGlobal, uTwinkle;
    attribute float aSize;
    attribute vec3 aColor;
    attribute float aPhase;
    attribute float aOrder;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float local = clamp((uGrow - aOrder) / 0.14, 0.0, 1.0);
      float g = local * local * (3.0 - 2.0 * local);
      vec3 p = position;
      p.xz *= mix(0.52, 1.0, g);
      p.y += (1.0 - g) * 0.16;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float tw = 1.0 + uTwinkle * 0.16 * sin(uTime * 1.4 + aPhase * 6.2831);
      gl_PointSize = clamp(aSize * mix(0.3, 1.0, g) * uScale / max(0.1, -mv.z), 0.0, 92.0);
      gl_Position = projectionMatrix * mv;
      vColor = aColor * uGlobal * tw;
      vAlpha = g;
    }`,
  fragmentShader: `
    uniform float uOpacity;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.04, d) * vAlpha * uOpacity;
      gl_FragColor = vec4(vColor, a);
    }`,
});
const needleU = { uTime: shared.uTime, uScale: shared.uScale, uGrow: { value: 0 }, uGlobal: { value: 1.0 }, uTwinkle: { value: 0.42 } };
const needleMat = new THREE.ShaderMaterial({
  uniforms: needleU,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uTime, uScale, uGrow, uGlobal, uTwinkle;
    attribute float aSize;
    attribute vec3 aColor;
    attribute float aPhase;
    attribute float aOrder;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float local = clamp((uGrow - aOrder) / 0.14, 0.0, 1.0);
      float g = local * local * (3.0 - 2.0 * local);
      vec3 p = position;
      p.xz *= mix(0.52, 1.0, g);
      p.y += (1.0 - g) * 0.16;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float tw = 1.0 + uTwinkle * sin(uTime * 1.7 + aPhase * 6.2831);
      gl_PointSize = clamp(aSize * mix(0.25, 1.0, g) * uScale / max(0.1, -mv.z), 0.0, 64.0);
      gl_Position = projectionMatrix * mv;
      vColor = aColor * uGlobal * tw;
      vAlpha = g;
    }`,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = pow(smoothstep(0.5, 0.0, d), 1.7) * vAlpha;
      gl_FragColor = vec4(vColor * a, 1.0);
    }`,
});

{
  const body = { pos: [], col: [], size: [], phase: [], order: [] };
  const deep = C('#062f25'), mid = C('#0d6a4a'), tip = C('#16845e');
  const c = new THREE.Color();
  for (let t = 0; t < 7; t++) {
    for (let k = 0; k < TIER_N[t]; k++) {
      for (let i = 0; i < 12; i++) {
        const s = 0.05 + 0.95 * ((i + rand(0.8)) / 12);
        const p = boughPoint(t, k, s);
        const j = rand(-0.08, 0.08) * (0.4 + s);
        const ang = p.ang;
        const x = p.x - Math.sin(ang) * j;
        const z = p.z + Math.cos(ang) * j;
        const y = p.y + rand(-0.07, 0.07);
        const mix = smooth(s);
        c.copy(deep).lerp(mid, mix);
        if (s > 0.75) c.lerp(tip, 0.5);
        const b = rand(0.86, 1.1);
        body.pos.push(x, y, z);
        body.col.push(c.r * b, c.g * b, c.b * b);
        body.size.push(lerp(0.17, 0.38, s) * rand(0.82, 1.16));
        body.phase.push(rand());
        body.order.push(clamp(t * 0.135 + (k / TIER_N[t]) * 0.035 + s * 0.02 + rand(0.02), 0, 0.92));
      }
    }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(body.pos, 3));
  bg.setAttribute('aColor', new THREE.Float32BufferAttribute(body.col, 3));
  bg.setAttribute('aSize', new THREE.Float32BufferAttribute(body.size, 1));
  bg.setAttribute('aPhase', new THREE.Float32BufferAttribute(body.phase, 1));
  bg.setAttribute('aOrder', new THREE.Float32BufferAttribute(body.order, 1));
  const bodyPts = new THREE.Points(bg, bodyMat);
  PT.body = bodyPts;
  bodyPts.frustumCulled = false;
  bodyPts.renderOrder = 3;
  scene.add(bodyPts);
  treeCounts.blobs = body.size.length;

  const nd = { pos: [], col: [], size: [], phase: [], order: [] };
  const emerald = ['#1fb874', '#159c62', '#2fd08a', '#1aa77b', '#45e09c', '#128a66'].map(C);
  const deepC = ['#0c6b4c', '#0a5a41', '#107653'].map(C);
  const goldC = ['#ffd37a', '#ffe3a6', '#ffbf66'].map(C);
  const iceC = ['#b8f3ff', '#8fe6ff'].map(C);
  const per = Math.round(86 * Q);
  for (let t = 0; t < 7; t++) {
    for (let k = 0; k < TIER_N[t]; k++) {
      for (let i = 0; i < per; i++) {
        const s = Math.pow(rand(), 0.72);
        const p = boughPoint(t, k, s);
        const jr = rand(-0.16, 0.16) * (0.15 + s);
        const jy = rand(-0.13, 0.13) * (0.12 + s);
        const ang = p.ang;
        const x = p.x - Math.sin(ang) * jr;
        const z = p.z + Math.cos(ang) * jr;
        const y = p.y + jy;
        const r = rand();
        let col;
        let b;
        if (s > 0.76 && r < 0.24) { col = goldC[(rand() * goldC.length) | 0]; b = rand(0.95, 1.45); }
        else if (r < 0.1) { col = iceC[(rand() * iceC.length) | 0]; b = rand(0.8, 1.2); }
        else if (r < 0.4) { col = deepC[(rand() * deepC.length) | 0]; b = rand(0.6, 0.95); }
        else { col = emerald[(rand() * emerald.length) | 0]; b = rand(0.58, 1.08); }
        nd.pos.push(x, y, z);
        nd.col.push(col.r * b, col.g * b, col.b * b);
        nd.size.push(rand(0.022, 0.05) * (rand() < 0.08 ? 1.65 : 1));
        nd.phase.push(rand());
        nd.order.push(clamp(t * 0.135 + (k / TIER_N[t]) * 0.035 + s * 0.025 + rand(0.02), 0, 0.92));
      }
    }
  }
  const fill = Math.round(1850 * Q);
  for (let i = 0; i < fill; i++) {
    const t = (rand() * 7) | 0;
    const p = boughPoint(t, (rand() * TIER_N[t]) | 0, rand(0.12, 0.9));
    const k = rand(0.12, 0.78);
    const col = rand() < 0.55 ? deepC[(rand() * deepC.length) | 0] : emerald[(rand() * emerald.length) | 0];
    nd.pos.push(p.x * k, p.y + rand(-0.24, 0.18), p.z * k);
    const b = rand(0.42, 0.82);
    nd.col.push(col.r * b, col.g * b, col.b * b);
    nd.size.push(rand(0.03, 0.064));
    nd.phase.push(rand());
    nd.order.push(clamp(t * 0.135 + rand(0.1), 0, 0.9));
  }
  const tips = Math.round(430 * Q);
  for (let i = 0; i < tips; i++) {
    const t = (rand() * 7) | 0;
    const p = boughPoint(t, (rand() * TIER_N[t]) | 0, rand(0.86, 1.02));
    const arr = rand() < 0.55 ? goldC : iceC;
    const col = arr[(rand() * arr.length) | 0];
    const b = rand(0.85, 1.5);
    nd.pos.push(p.x + rand(-0.08, 0.08), p.y + rand(-0.08, 0.08), p.z + rand(-0.08, 0.08));
    nd.col.push(col.r * b, col.g * b, col.b * b);
    nd.size.push(rand(0.04, 0.085));
    nd.phase.push(rand());
    nd.order.push(clamp(t * 0.135 + rand(0.06, 0.3), 0, 0.94));
  }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(nd.pos, 3));
  ng.setAttribute('aColor', new THREE.Float32BufferAttribute(nd.col, 3));
  ng.setAttribute('aSize', new THREE.Float32BufferAttribute(nd.size, 1));
  ng.setAttribute('aPhase', new THREE.Float32BufferAttribute(nd.phase, 1));
  ng.setAttribute('aOrder', new THREE.Float32BufferAttribute(nd.order, 1));
  const needles = new THREE.Points(ng, needleMat);
  PT.needles = needles;
  needles.frustumCulled = false;
  needles.renderOrder = 4;
  scene.add(needles);
  treeCounts.needles = nd.size.length;
}

const trunkGeo = new THREE.CylinderGeometry(0.075, 0.17, 5.4, 10);
trunkGeo.translate(0, 2.7, 0);
const trunk = new THREE.Mesh(
  trunkGeo,
  new THREE.MeshStandardMaterial({ color: 0x271a12, roughness: 0.85, metalness: 0.04 })
);
trunk.position.y = 0.45;
trunk.scale.y = 0.01;
trunk.visible = false;
trunk.castShadow = false;
scene.add(trunk);

const ribbonMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: shared.uTime,
    uScale: shared.uScale,
    uHead: { value: -0.2 },
    uAlpha: { value: 0 },
  },
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uTime, uScale, uHead, uAlpha;
    attribute float aSize;
    attribute vec3 aColor;
    attribute float aPhase;
    attribute float aU;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec3 p = position;
      float swirl = sin(uTime * 1.6 + aPhase * 6.2831 + aU * 10.0);
      p.xz *= 1.0 + swirl * 0.028;
      p += vec3(sin(aPhase * 21.0 + uTime * 1.4), cos(aPhase * 17.0 + uTime * 0.9), sin(aPhase * 13.0 + uTime * 1.1)) * 0.045;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float d = uHead - aU;
      float trail = smoothstep(0.55, 0.0, d) * step(-0.015, d);
      float hd = (aU - uHead + 0.015) / 0.022;
      float head = exp(-hd * hd);
      float vis = clamp(trail * 0.72 + head * 1.4, 0.0, 1.25) * uAlpha;
      float sizeMul = (0.72 + head * 1.9) * (0.82 + 0.36 * sin(uTime * 7.0 + aPhase * 42.0));
      gl_PointSize = clamp(aSize * sizeMul * uScale / max(0.1, -mv.z), 0.0, 72.0);
      gl_Position = projectionMatrix * mv;
      vColor = aColor * (0.72 + head * 1.75);
      vAlpha = vis;
    }`,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = pow(smoothstep(0.5, 0.0, d), 1.6) * vAlpha;
      gl_FragColor = vec4(vColor * a, 1.0);
    }`,
});
{
  const strands = compact ? 4 : 5;
  const per = compact ? 300 : 440;
  const pos = [], col = [], size = [], phase = [], au = [];
  const pal = ['#ffd684', '#fff2d4', '#ff9bb5', '#99e9ff'];
  for (let s = 0; s < strands; s++) {
    for (let i = 0; i < per; i++) {
      const u = (i + rand(0.5)) / per;
      const y = 6.92 - u * 6.25;
      const r = 2.42 * Math.pow(clamp(u * 0.97 + 0.015, 0, 1), 1.05) + 0.09 + rand(-0.09, 0.09);
      const ang = (s * TAU) / strands + u * TAU * 4.4;
      pos.push(Math.cos(ang) * r, y + rand(-0.05, 0.05), Math.sin(ang) * r);
      const cr = rand();
      const hex = cr < 0.55 ? pal[0] : cr < 0.76 ? pal[1] : cr < 0.9 ? pal[2] : pal[3];
      const c = C(hex);
      const b = rand(0.85, 1.25);
      col.push(c.r * b, c.g * b, c.b * b);
      size.push(rand(0.04, 0.088));
      phase.push(rand());
      au.push(clamp(u + rand(-0.006, 0.006), 0, 1.02));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1));
  const pts = new THREE.Points(g, ribbonMat);
  PT.ribbon = pts;
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  scene.add(pts);
  treeCounts.ribbon = size.length;
}

const garlandMat = makeGlowMaterial({ sizeMul: 1, gain: 0.92, soft: 1.85 });
const garlandHaloMat = makeGlowMaterial({ sizeMul: 2.6, gain: 0.14, soft: 2.2 });
{
  const strands = 3;
  const per = compact ? 132 : 180;
  const pos = [], col = [], size = [], phase = [], order = [];
  const pal = [['#ffc766', 0.4], ['#ffe2ae', 0.12], ['#ff6f95', 0.18], ['#6fdcff', 0.15], ['#7dffbd', 0.15]];
  for (let s = 0; s < strands; s++) {
    for (let i = 0; i < per; i++) {
      const u = (i + 0.5) / per;
      const y = 6.56 - u * 5.7;
      const env = 2.46 * Math.pow(clamp((6.86 - y) / 6.15, 0, 1), 1.02) + 0.17;
      const r = env + rand(-0.06, 0.06);
      const ang = (s * TAU) / strands + u * TAU * 3.5 + 0.16 * Math.sin(u * 17 + s * 2.1);
      pos.push(Math.cos(ang) * r, y + rand(-0.06, 0.06), Math.sin(ang) * r);
      let q = rand();
      let hex = pal[0][0];
      for (const [h, w] of pal) { if (q < w) { hex = h; break; } q -= w; }
      const c = C(hex);
      const b = rand(0.85, 1.2);
      col.push(c.r * b, c.g * b, c.b * b);
      size.push(rand(0.062, 0.108));
      phase.push(rand());
      order.push(clamp(u * 0.9 + rand(0.04), 0, 0.96));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aOrder', new THREE.Float32BufferAttribute(order, 1));
  const halos = new THREE.Points(g, garlandHaloMat);
  PT.garlandHalo = halos;
  halos.frustumCulled = false;
  halos.renderOrder = 5;
  scene.add(halos);
  const pts = new THREE.Points(g, garlandMat);
  PT.garland = pts;
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  scene.add(pts);
  treeCounts.garland = size.length;
}

const ORN_DEFS = [
  { name: 'crimson', hex: '#d92b45', weight: 0.3, metalness: 0.35, roughness: 0.16, emissive: '#7d1222', ei: 0.55 },
  { name: 'gold', hex: '#ffc45c', weight: 0.27, metalness: 0.95, roughness: 0.2, emissive: '#8a5210', ei: 0.5 },
  { name: 'ivory', hex: '#fff1d8', weight: 0.18, metalness: 0.2, roughness: 0.15, emissive: '#5e5748', ei: 0.35 },
  { name: 'rose', hex: '#ff7f9f', weight: 0.15, metalness: 0.4, roughness: 0.18, emissive: '#82233f', ei: 0.5 },
  { name: 'emerald', hex: '#27c795', weight: 0.1, metalness: 0.45, roughness: 0.18, emissive: '#0a5742', ei: 0.5 },
];
const ornGroups = [];
const ornaments = [];
const ornHaloMat = makeGlowMaterial({ sizeMul: 1, gain: 0.34, soft: 2.0 });
{
  const tierCount = [4, 10, 10, 10, 9, 9, 8];
  const sphereGeo = new THREE.SphereGeometry(1, 18, 12);
  const pickColor = () => {
    let q = rand();
    for (let i = 0; i < ORN_DEFS.length; i++) { if (q < ORN_DEFS[i].weight) return i; q -= ORN_DEFS[i].weight; }
    return 0;
  };
  const raw = [];
  for (let t = 0; t < 7; t++) {
    for (let k = 0; k < tierCount[t]; k++) {
      const s = t === 0 ? rand(0.7, 0.86) : rand(0.5, 0.78);
      const p = boughPoint(t, k * (TIER_N[t] / tierCount[t]) + rand(0.3), s);
      const out = 0.05;
      const x = p.x + Math.cos(p.ang) * out;
      const z = p.z + Math.sin(p.ang) * out;
      const y = p.y + 0.04;
      const rad = (0.082 + 0.055 * (1 - t / 6)) * rand(0.88, 1.14);
      raw.push({ x, y, z, rad, order: clamp(t * 0.128 + (k / tierCount[t]) * 0.045 + rand(0.035), 0, 0.86), phase: rand(TAU), ci: pickColor() });
    }
  }
  const halo = { pos: [], col: [], size: [], phase: [], order: [] };
  ORN_DEFS.forEach((def, ci) => {
    const list = raw.filter((o) => o.ci === ci);
    if (!list.length) return;
    const mat = new THREE.MeshStandardMaterial({
      color: def.hex, metalness: def.metalness, roughness: def.roughness + 0.06,
      emissive: def.emissive, emissiveIntensity: def.ei, envMapIntensity: 1.5,
    });
    const mesh = new THREE.InstancedMesh(sphereGeo, mat, list.length);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    const group = { mesh, def, color: C(def.hex) };
    list.forEach((o, idx) => {
      o.group = group;
      o.inst = idx;
      o.y0 = o.y;
      ornaments.push(o);
      halo.pos.push(o.x, o.y, o.z);
      const c = C(def.hex);
      halo.col.push(c.r * 0.9, c.g * 0.9, c.b * 0.9);
      halo.size.push(o.rad * 2.8 + 0.18);
      halo.phase.push(o.phase / TAU);
      halo.order.push(o.order);
    });
    ornGroups.push(group);
  });
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(halo.pos, 3));
  hg.setAttribute('aColor', new THREE.Float32BufferAttribute(halo.col, 3));
  hg.setAttribute('aSize', new THREE.Float32BufferAttribute(halo.size, 1));
  hg.setAttribute('aPhase', new THREE.Float32BufferAttribute(halo.phase, 1));
  hg.setAttribute('aOrder', new THREE.Float32BufferAttribute(halo.order, 1));
  const halos = new THREE.Points(hg, ornHaloMat);
  PT.ornHalo = halos;
  halos.frustumCulled = false;
  halos.renderOrder = 7;
  scene.add(halos);
  treeCounts.ornaments = ornaments.length;
}
const _m4 = new THREE.Matrix4();
const _qId = new THREE.Quaternion();
const _v3 = new THREE.Vector3();
const _s3 = new THREE.Vector3();
function updateOrnaments(prog, time) {
  ornHaloMat.uniforms.uLights.value = prog;
  for (const g of ornGroups) {
    g.mesh.visible = prog > 0.001;
  }
  if (prog <= 0.001) return;
  for (const o of ornaments) {
    const local = clamp((prog * 1.05 - o.order) / 0.12, 0, 1);
    const sc = local <= 0 ? 0.0001 : o.rad * easeOutBack(local);
    const bob = local > 0.9 ? Math.sin(time * 1.15 + o.phase) * 0.012 : 0;
    _v3.set(o.x, o.y0 + (1 - local) * 0.22 + bob, o.z);
    _s3.set(sc, sc, sc);
    _m4.compose(_v3, _qId, _s3);
    o.group.mesh.setMatrixAt(o.inst, _m4);
  }
  for (const g of ornGroups) g.mesh.instanceMatrix.needsUpdate = true;
}

const starGroup = new THREE.Group();
starGroup.position.set(0, STAR_Y, 0);
scene.add(starGroup);
let starMesh;
{
  const shape = new THREE.Shape();
  const outer = 0.66, inner = 0.285;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 1 });
  geo.center();
  starMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffdf9c, emissive: 0xffb347, emissiveIntensity: 1.6, metalness: 0.55, roughness: 0.25, envMapIntensity: 1.5 }));
  starGroup.add(starMesh);
}
const starGlowMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: shared.uTime, uPower: { value: 0 }, uColor: { value: C('#ffd27a') }, uColor2: { value: C('#fff5dc') } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime, uPower;
    uniform vec3 uColor, uColor2;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float halo = exp(-r * r * 7.5);
      float rayH = exp(-abs(p.y) * 85.0) * exp(-abs(p.x) * 2.3);
      float rayV = exp(-abs(p.x) * 105.0) * exp(-abs(p.y) * 3.1);
      float core = exp(-r * r * 55.0);
      float pulse = 0.86 + 0.14 * sin(uTime * 2.3);
      float inten = (halo * 0.36 + rayH * 0.56 + rayV * 0.3 + core * 0.95) * pulse;
      vec3 c = mix(uColor, uColor2, smoothstep(0.0, 0.45, r));
      gl_FragColor = vec4(c * inten * uPower, 1.0);
    }`,
});
const starGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.8), starGlowMat);
starGlow.renderOrder = 9;
starGlow.frustumCulled = false;
scene.add(starGlow);
const starPick = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
starPick.position.set(0, STAR_Y, 0);
scene.add(starPick);

/* ============================================================
   Gifts
   ============================================================ */
const GIFTS = [
  { w: 0.66, h: 0.5, d: 0.6, color: 0xa81f38, ribbon: 0xffcf7a, ang: -2.5, r: 3.52, rot: 0.25 },
  { w: 0.5, h: 0.62, d: 0.5, color: 0x0f6b52, ribbon: 0xffe3ad, ang: -2.05, r: 3.2, rot: -0.2 },
  { w: 0.7, h: 0.4, d: 0.56, color: 0xf0e4d2, ribbon: 0xd6455e, ang: -1.55, r: 3.6, rot: 0.1 },
  { w: 0.46, h: 0.36, d: 0.46, color: 0x2f4b9e, ribbon: 0xffd47c, ang: -1.02, r: 3.25, rot: 0.3 },
  { w: 0.58, h: 0.5, d: 0.52, color: 0xd9a640, ribbon: 0x8e1f32, ang: -0.48, r: 3.72, rot: -0.15 },
  { w: 0.42, h: 0.34, d: 0.42, color: 0xd96b8a, ribbon: 0xfff0d4, ang: 0.02, r: 3.12, rot: 0.2 },
  { w: 0.6, h: 0.44, d: 0.6, color: 0xb5263f, ribbon: 0xffd27c, ang: 0.52, r: 3.68, rot: -0.25 },
  { w: 0.5, h: 0.58, d: 0.5, color: 0x15705a, ribbon: 0xffd98f, ang: 1.05, r: 3.28, rot: 0.12 },
  { w: 0.68, h: 0.42, d: 0.54, color: 0xf1e6d6, ribbon: 0xc53b54, ang: 1.58, r: 3.6, rot: -0.18 },
  { w: 0.46, h: 0.4, d: 0.46, color: 0xe0aa45, ribbon: 0x9c2338, ang: 2.12, r: 3.28, rot: 0.22 },
  { w: 0.56, h: 0.46, d: 0.52, color: 0x3a55a8, ribbon: 0xffe2a3, ang: 2.62, r: 3.6, rot: -0.12 },
];
const giftObjs = [];
function makeGift(spec) {
  const g = new THREE.Group();
  const { w, h, d } = spec;
  const u = Math.min(w, d);
  const boxMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.36, metalness: 0.1, envMapIntensity: 1.1 });
  const ribbonCol = new THREE.Color(spec.ribbon);
  const ribbonMatG = new THREE.MeshStandardMaterial({ color: spec.ribbon, metalness: 0.72, roughness: 0.28, emissive: ribbonCol.clone().multiplyScalar(0.28), emissiveIntensity: 0.85, envMapIntensity: 1.4 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
  box.position.y = h / 2;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, h * 0.18, d * 1.06), boxMat);
  lid.position.y = h - h * 0.09 + 0.02;
  const rw = u * 0.17;
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(rw, h + 0.045, d + 0.024), ribbonMatG);
  r1.position.y = h / 2;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.024, h + 0.045, rw), ribbonMatG);
  r2.position.y = h / 2;
  const bowR = u * 0.2, bowT = u * 0.062;
  const bowY = h + 0.07;
  const loopGeo = new THREE.TorusGeometry(bowR, bowT, 8, 16, Math.PI * 1.22);
  const l1 = new THREE.Mesh(loopGeo, ribbonMatG);
  l1.position.set(-bowR * 0.72, bowY, 0);
  l1.rotation.set(Math.PI / 2, 0.2, 0.9);
  const l2 = new THREE.Mesh(loopGeo, ribbonMatG);
  l2.position.set(bowR * 0.72, bowY, 0);
  l2.rotation.set(Math.PI / 2, -0.2, -0.9 + Math.PI);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(bowT * 1.25, 10, 8), ribbonMatG);
  knot.position.set(0, bowY, 0);
  g.add(box, lid, r1, r2, l1, l2, knot);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return g;
}
const giftShadowGeo = new THREE.PlaneGeometry(1, 1);
const giftShadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.62, depthWrite: false });
GIFTS.forEach((spec, i) => {
  const x = Math.cos(spec.ang) * spec.r;
  const z = Math.sin(spec.ang) * spec.r;
  const baseY = snowY(x, z) + 0.015;
  const group = makeGift(spec);
  group.position.set(x, baseY, z);
  group.rotation.y = spec.rot + rand(-0.15, 0.15);
  group.scale.setScalar(0.0001);
  scene.add(group);
  const shadow = new THREE.Mesh(giftShadowGeo, giftShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(x + 0.12, snowY(x, z) + 0.055, z - 0.08);
  shadow.scale.set(spec.w * 1.9, spec.d * 1.9, 1);
  shadow.visible = false;
  shadow.renderOrder = 1;
  scene.add(shadow);
  giftObjs.push({ group, shadow, sw: spec.w * 2.0, sd: spec.d * 2.0, x, z, baseY, rot: spec.rot, h: spec.h, order: clamp((i / (GIFTS.length - 1)) * 0.72 + rand(0.06), 0, 0.84), popped: false });
  treeCounts.gifts++;
});

/* ============================================================
   Snowfall (CPU pool) + dust motes
   ============================================================ */
const SNOW_N = compact ? 820 : 1450;
const snowU = { uTime: shared.uTime, uScale: shared.uScale, uOpacity: { value: 0.8 } };
const snowFlakeMat = new THREE.ShaderMaterial({
  uniforms: snowU,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.NormalBlending,
  vertexShader: `
    uniform float uScale;
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float depth = -mv.z;
      float nearFade = smoothstep(1.6, 4.2, depth);
      gl_PointSize = clamp(aSize * uScale * nearFade / max(0.4, depth), 0.0, 30.0);
      gl_Position = projectionMatrix * mv;
      vColor = aColor;
      vAlpha = aAlpha * nearFade;
    }`,
  fragmentShader: `
    uniform float uOpacity;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.1, d) * vAlpha * uOpacity;
      gl_FragColor = vec4(vColor, a);
    }`,
});
const snowState = { x: new Float32Array(SNOW_N), y: new Float32Array(SNOW_N), z: new Float32Array(SNOW_N), vy: new Float32Array(SNOW_N), sway: new Float32Array(SNOW_N), freq: new Float32Array(SNOW_N), phase: new Float32Array(SNOW_N) };
let snowGeo;
{
  const pos = new Float32Array(SNOW_N * 3);
  const col = new Float32Array(SNOW_N * 3);
  const size = new Float32Array(SNOW_N);
  const alpha = new Float32Array(SNOW_N);
  const snowCols = ['#ffffff', '#e6f1ff', '#d4e6ff', '#fff4dd'].map(C);
  const reset = (i, initial) => {
    const a = rand(TAU);
    const r = Math.sqrt(rand(0.02, 1)) * 7.2;
    snowState.x[i] = Math.cos(a) * r;
    snowState.z[i] = Math.sin(a) * r;
    snowState.y[i] = initial ? rand(0.2, 12.2) : rand(10.6, 13.2);
    snowState.vy[i] = rand(0.55, 1.55);
    snowState.sway[i] = rand(0.15, 0.75);
    snowState.freq[i] = rand(0.4, 1.25);
    snowState.phase[i] = rand(TAU);
    const c = snowCols[(rand() * snowCols.length) | 0];
    const b = rand(0.8, 1.15);
    col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
  };
  for (let i = 0; i < SNOW_N; i++) {
    reset(i, true);
    const big = rand() < 0.08;
    size[i] = big ? rand(0.11, 0.16) : rand(0.022, 0.07) * (compact ? 1.16 : 1);
    alpha[i] = big ? rand(0.14, 0.26) : rand(0.42, 0.86);
  }
  snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  snowGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  snowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const pts = new THREE.Points(snowGeo, snowFlakeMat);
  PT.snow = pts;
  pts.frustumCulled = false;
  pts.renderOrder = 8;
  scene.add(pts);
  snowState.reset = reset;
  treeCounts.snow = SNOW_N;
}
function updateSnow(dt, time, intensity) {
  const pos = snowGeo.attributes.position.array;
  const windScale = 0.55 + 0.35 * intensity;
  const wx = 0.55 * windScale;
  const wz = 0.22 * windScale;
  const fallScale = 0.62 + 0.55 * intensity;
  for (let i = 0; i < SNOW_N; i++) {
    const px = snowState.x[i], py = snowState.y[i], pz = snowState.z[i];
    let nx = px + (wx + Math.sin(time * snowState.freq[i] + snowState.phase[i]) * snowState.sway[i]) * dt;
    let ny = py - snowState.vy[i] * fallScale * dt;
    let nz = pz + (wz + Math.cos(time * snowState.freq[i] * 0.8 + snowState.phase[i]) * snowState.sway[i] * 0.65) * dt;
    if (ny < -0.4 || nx * nx + nz * nz > 88) {
      snowState.reset(i, false);
      nx = snowState.x[i]; ny = snowState.y[i]; nz = snowState.z[i];
    } else {
      snowState.x[i] = nx; snowState.y[i] = ny; snowState.z[i] = nz;
    }
    pos[i * 3] = nx; pos[i * 3 + 1] = ny; pos[i * 3 + 2] = nz;
  }
  snowGeo.attributes.position.needsUpdate = true;
}

const DUST_N = compact ? 230 : 380;
const dustMat = makeGlowMaterial({ sizeMul: 1, gain: 1.0, soft: 1.5 });
let dustGeo;
const dustBase = [];
{
  const pos = new Float32Array(DUST_N * 3);
  const col = new Float32Array(DUST_N * 3);
  const size = new Float32Array(DUST_N);
  const phase = new Float32Array(DUST_N);
  const order = new Float32Array(DUST_N);
  const pal = ['#ffd88c', '#ffe9c4', '#9fe7ff', '#ffb2c6', '#c6b6ff'].map(C);
  for (let i = 0; i < DUST_N; i++) {
    const r = rand(0.9, 5.2);
    const a = rand(TAU);
    const y = rand(0.5, 8.3);
    const c = pal[(rand() * pal.length) | 0];
    const b = rand(0.55, 1.15);
    dustBase.push({ r, a, y, dir: rand() < 0.5 ? -1 : 1, speed: rand(0.035, 0.085), ph: rand(TAU), amp: rand(0.18, 0.45) });
    col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
    size[i] = rand(0.028, 0.068);
    phase[i] = rand();
    order[i] = rand(0, 0.82);
  }
  dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  dustGeo.setAttribute('aOrder', new THREE.BufferAttribute(order, 1));
  const pts = new THREE.Points(dustGeo, dustMat);
  PT.dust = pts;
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  scene.add(pts);
}
function updateDust(time) {
  const pos = dustGeo.attributes.position.array;
  for (let i = 0; i < DUST_N; i++) {
    const b = dustBase[i];
    const ang = b.a + time * 0.045 * b.speed * 10 * b.dir + Math.sin(time * 0.35 + b.ph) * 0.24;
    pos[i * 3] = Math.cos(ang) * b.r;
    pos[i * 3 + 1] = b.y + Math.sin(time * 0.5 + b.ph) * b.amp;
    pos[i * 3 + 2] = Math.sin(ang) * b.r;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

/* ============================================================
   Fireworks / bursts / shock rings
   ============================================================ */
const FW_MAX = compact ? 2400 : 4200;
const fw = {
  px: new Float32Array(FW_MAX), py: new Float32Array(FW_MAX), pz: new Float32Array(FW_MAX),
  vx: new Float32Array(FW_MAX), vy: new Float32Array(FW_MAX), vz: new Float32Array(FW_MAX),
  life: new Float32Array(FW_MAX), maxLife: new Float32Array(FW_MAX), size: new Float32Array(FW_MAX),
  r: new Float32Array(FW_MAX), g: new Float32Array(FW_MAX), b: new Float32Array(FW_MAX),
  drag: new Float32Array(FW_MAX), grav: new Float32Array(FW_MAX), phase: new Float32Array(FW_MAX), twAmt: new Float32Array(FW_MAX),
  active: new Uint8Array(FW_MAX), cursor: 0,
};
const fwPos = new Float32Array(FW_MAX * 3);
const fwCol = new Float32Array(FW_MAX * 3);
const fwSize = new Float32Array(FW_MAX);
const fwAlpha = new Float32Array(FW_MAX);
const fwGeo = new THREE.BufferGeometry();
fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute('aColor', new THREE.BufferAttribute(fwCol, 3).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute('aSize', new THREE.BufferAttribute(fwSize, 1).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fwAlpha, 1).setUsage(THREE.DynamicDrawUsage));
const fwMat = new THREE.ShaderMaterial({
  uniforms: { uScale: shared.uScale },
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uScale;
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 1.0, 56.0);
      gl_Position = projectionMatrix * mv;
      vColor = aColor;
      vAlpha = aAlpha;
    }`,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float a = pow(smoothstep(0.5, 0.0, d), 1.55) * vAlpha;
      gl_FragColor = vec4(vColor * a, 1.0);
    }`,
});
{
  const pts = new THREE.Points(fwGeo, fwMat);
  PT.fireworks = pts;
  pts.frustumCulled = false;
  pts.renderOrder = 9;
  scene.add(pts);
  for (let i = 0; i < FW_MAX; i++) { fwPos[i * 3 + 1] = -999; fwAlpha[i] = 0; }
}
const PALETTES = {
  gold: ['#ffd27a', '#ffe9bb', '#ffb85c', '#fff3d6'],
  rose: ['#ff7fa0', '#ff9fb8', '#ffd0dc', '#ffb36b'],
  cyan: ['#7fe4ff', '#b8f4ff', '#5eb6ff', '#d9f8ff'],
  violet: ['#b78cff', '#8f7bff', '#ff8fd0', '#d6c4ff'],
  candy: ['#ff6b7f', '#ffd27a', '#7fe9c4', '#8fd8ff', '#ff9ad1'],
  emerald: ['#5cf0b0', '#9fffd8', '#2bd89a', '#fff0b8'],
  white: ['#ffffff', '#fff3d6', '#d9ecff', '#ffe6b8'],
};
const palCache = {};
function getPalette(name) {
  if (!palCache[name]) palCache[name] = (PALETTES[name] || PALETTES.gold).map((h) => C(h).multiplyScalar(1.55));
  return palCache[name];
}
function spawnParticle(x, y, z, vx, vy, vz, life, size, c, drag, grav, twAmt) {
  const i = fw.cursor;
  fw.cursor = (fw.cursor + 1) % FW_MAX;
  fw.active[i] = 1;
  fw.px[i] = x; fw.py[i] = y; fw.pz[i] = z;
  fw.vx[i] = vx; fw.vy[i] = vy; fw.vz[i] = vz;
  fw.life[i] = life; fw.maxLife[i] = life; fw.size[i] = size;
  fw.r[i] = c.r; fw.g[i] = c.g; fw.b[i] = c.b;
  fw.drag[i] = drag; fw.grav[i] = grav; fw.phase[i] = rand(TAU); fw.twAmt[i] = twAmt;
}
function emitBurst(x, y, z, opts = {}) {
  const pal = getPalette(opts.palette || 'gold');
  const count = Math.round((opts.count ?? 160) * (compact ? 0.85 : 1));
  const baseSpeed = opts.speed ?? 4.4;
  const lifeBase = opts.life ?? 1.7;
  const sizeBase = opts.size ?? 0.085;
  const drag = opts.drag ?? 1.35;
  const grav = opts.grav ?? 1.65;
  const ring = !!opts.ring;
  const down = !!opts.willow;
  for (let i = 0; i < count; i++) {
    let ux, uy, uz;
    if (ring) {
      const a = rand(TAU);
      ux = Math.cos(a); uz = Math.sin(a); uy = rand(-0.08, 0.16);
    } else {
      const u = rand(-1, 1);
      const a = rand(TAU);
      const s = Math.sqrt(1 - u * u);
      ux = Math.cos(a) * s; uy = u * 0.94 + 0.12; uz = Math.sin(a) * s;
    }
    const len = Math.hypot(ux, uy, uz) || 1;
    const sp = baseSpeed * (0.22 + 0.78 * Math.pow(rand(), 0.55));
    const c = pal[(rand() * pal.length) | 0];
    const b = rand(0.75, 1.25);
    const c2 = { r: c.r * b, g: c.g * b, b: c.b * b };
    const life = lifeBase * (0.62 + 0.5 * rand());
    spawnParticle(
      x + rand(-0.08, 0.08), y + rand(-0.08, 0.08), z + rand(-0.08, 0.08),
      (ux / len) * sp, (uy / len) * sp + (down ? 0.4 : 0.2), (uz / len) * sp,
      life, sizeBase * (0.62 + 0.75 * rand()), c2,
      drag, down ? grav * 1.45 : grav, opts.twinkle ?? 0.36
    );
  }
}
const shells = [];
function launchShell(opts) {
  shells.push({
    t: 0, dur: opts.dur ?? 0.8,
    fx: opts.from[0], fy: opts.from[1], fz: opts.from[2],
    tx: opts.to[0], ty: opts.to[1], tz: opts.to[2],
    count: opts.count ?? 160, palette: opts.palette || 'gold', speed: opts.speed ?? 4.4,
    life: opts.life ?? 1.7, size: opts.size ?? 0.085, drag: opts.drag ?? 1.35, grav: opts.grav ?? 1.65,
    ring: !!opts.ring, willow: !!opts.willow, trailAcc: 0,
  });
}
function updateFireworks(dt, time) {
  for (let s = shells.length - 1; s >= 0; s--) {
    const sh = shells[s];
    sh.t += dt;
    const k = clamp(sh.t / sh.dur, 0, 1);
    const e = 1 - Math.pow(1 - k, 2.1);
    const hx = lerp(sh.fx, sh.tx, e);
    const hz = lerp(sh.fz, sh.tz, e);
    const hy = lerp(sh.fy, sh.ty, e) + Math.sin(k * Math.PI) * 0.35;
    sh.trailAcc += dt * 46;
    const n = Math.floor(sh.trailAcc);
    sh.trailAcc -= n;
    const tc = getPalette('gold')[0];
    for (let j = 0; j < n; j++) {
      spawnParticle(hx + rand(-0.05, 0.05), hy + rand(-0.05, 0.05), hz + rand(-0.05, 0.05), rand(-0.35, 0.35), rand(-0.7, 0.1), rand(-0.35, 0.35), rand(0.3, 0.6), rand(0.035, 0.06), tc, 1.7, 0.7, 0.4);
    }
    if (k >= 1) {
      emitBurst(sh.tx, sh.ty, sh.tz, sh);
      shells.splice(s, 1);
    }
  }
  for (let i = 0; i < FW_MAX; i++) {
    if (!fw.active[i]) continue;
    fw.life[i] -= dt;
    if (fw.life[i] <= 0) {
      fw.active[i] = 0;
      fwAlpha[i] = 0;
      fwSize[i] = 0;
      fwPos[i * 3 + 1] = -999;
      continue;
    }
    const dr = Math.exp(-fw.drag[i] * dt);
    fw.vx[i] *= dr; fw.vz[i] *= dr;
    fw.vy[i] = fw.vy[i] * dr - fw.grav[i] * dt;
    fw.px[i] += fw.vx[i] * dt; fw.py[i] += fw.vy[i] * dt; fw.pz[i] += fw.vz[i] * dt;
    const f = fw.life[i] / fw.maxLife[i];
    let a = Math.min(1, (1 - f) * 9) * Math.min(1, f * 2.1);
    a *= 1 - fw.twAmt[i] * 0.5 + fw.twAmt[i] * 0.5 * Math.sin(time * 30 + fw.phase[i] * 6.0);
    fwPos[i * 3] = fw.px[i]; fwPos[i * 3 + 1] = fw.py[i]; fwPos[i * 3 + 2] = fw.pz[i];
    fwCol[i * 3] = fw.r[i]; fwCol[i * 3 + 1] = fw.g[i]; fwCol[i * 3 + 2] = fw.b[i];
    fwSize[i] = fw.size[i] * (0.55 + 0.45 * f);
    fwAlpha[i] = a;
  }
  fwGeo.attributes.position.needsUpdate = true;
  fwGeo.attributes.aColor.needsUpdate = true;
  fwGeo.attributes.aSize.needsUpdate = true;
  fwGeo.attributes.aAlpha.needsUpdate = true;
}
function clearFireworks() {
  for (let i = 0; i < FW_MAX; i++) { fw.active[i] = 0; fwAlpha[i] = 0; fwSize[i] = 0; fwPos[i * 3 + 1] = -999; }
  shells.length = 0;
  fwGeo.attributes.position.needsUpdate = true;
  fwGeo.attributes.aSize.needsUpdate = true;
  fwGeo.attributes.aAlpha.needsUpdate = true;
}

const shocks = [];
const shockGeo = new THREE.RingGeometry(0.9, 1.0, 64);
const shockProtoMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
const shockProto = new THREE.Mesh(shockGeo, shockProtoMat);
shockProto.visible = false;
scene.add(shockProto);
function spawnShock(pos, { color = '#ffe0a4', start = 0.4, end = 13, dur = 1.35, opacity = 0.85 } = {}) {
  const mat = shockProtoMat.clone();
  mat.color.copy(C(color));
  mat.opacity = opacity;
  const mesh = new THREE.Mesh(shockGeo, mat);
  mesh.position.copy(pos);
  mesh.renderOrder = 10;
  scene.add(mesh);
  shocks.push({ mesh, mat, t: 0, dur, start, end, opacity });
}
function clearShocks() {
  for (const s of shocks) { scene.remove(s.mesh); s.mat.dispose(); }
  shocks.length = 0;
}
function updateShocks(dt) {
  for (let i = shocks.length - 1; i >= 0; i--) {
    const s = shocks[i];
    s.t += dt;
    const k = s.t / s.dur;
    if (k >= 1) {
      scene.remove(s.mesh);
      s.mat.dispose();
      shocks.splice(i, 1);
      continue;
    }
    s.mesh.scale.setScalar(lerp(s.start, s.end, easeOutCubic(k)));
    s.mat.opacity = s.opacity * Math.pow(1 - k, 2.0);
    s.mesh.quaternion.copy(camera.quaternion);
  }
}

/* ============================================================
   Scripted fireworks & state
   ============================================================ */
const SCRIPTED = [
  { t: 34.2, from: [-6.2, 0.9, -2.6], to: [-5.2, 7.6, -3.4], count: 125, palette: 'rose', speed: 4.2, life: 1.6, dur: 0.78 },
  { t: 35.25, from: [6.3, 0.9, -2.4], to: [5.2, 8.0, -3.9], count: 125, palette: 'cyan', speed: 4.2, life: 1.6, dur: 0.78 },
  { t: 36.3, from: [0.5, 1.0, -1.6], to: [0.0, 8.3, -4.8], count: 175, palette: 'gold', speed: 4.6, life: 1.8, grav: 1.35, dur: 0.85 },
  { t: 37.5, from: [-4.2, 0.9, -4.4], to: [-3.6, 7.9, -5.6], count: 130, palette: 'violet', speed: 4.0, life: 1.7, dur: 0.82 },
  { t: 38.6, from: [4.6, 0.9, -4.2], to: [4.0, 8.2, -5.8], count: 130, palette: 'candy', speed: 4.0, life: 1.7, dur: 0.82 },
  { t: 39.7, from: [0, 0.8, 0.6], to: [-0.2, 8.0, -2.8], count: 190, palette: 'gold', speed: 4.7, life: 1.9, grav: 1.25, dur: 0.8 },
].map((s) => ({ ...s, done: false }));

const seq = {
  T: 0, paused: false, chapter: -1, pulse: 0, nextIdle: 0, wishIdx: 0, wishShown: false,
  flags: { starShock: false, finaleShock: false, finaleBurst: false },
  user: { az: 0, polar: 0, zoom: 0, azGoal: 0, polarGoal: 0, zoomGoal: 0 },
  audioOn: false,
};
const BURST_SKY = [
  [-5.2, 7.6, -3.4], [5.2, 8.0, -3.9], [0.0, 8.3, -4.8], [-3.6, 7.9, -5.6], [4.0, 8.2, -5.8], [0.2, 8.0, -2.8],
];
function idleBurst() {
  const pal = ['gold', 'rose', 'cyan', 'violet', 'candy', 'emerald', 'gold'][(rand() * 7) | 0];
  const p = BURST_SKY[(rand() * BURST_SKY.length) | 0];
  launchShell({
    from: [p[0] * 0.45 + rand(-1, 1), 0.9, p[2] + rand(-0.6, 0.8)],
    to: [p[0] + rand(-0.6, 0.6), p[1] + rand(-0.3, 0.4), p[2] + rand(-0.5, 0.4)],
    count: rand(125, 175), palette: pal, speed: rand(3.9, 4.6), life: rand(1.5, 1.9), dur: rand(0.7, 0.95),
    ring: rand() < 0.2, willow: rand() < 0.16,
  });
}

/* ============================================================
   Camera rig & input
   ============================================================ */
const rig = {
  az: 0.88, polar: 1.39, dist: 19.4, target: new THREE.Vector3(0, 3.7, 0),
  snapNext: true,
};
function autoCamera(T, time) {
  const final = compact
    ? { az: 0.5, polar: 1.3, dist: 21.6, tx: 0, ty: 5.05 }
    : { az: 0.57, polar: 1.31, dist: 16.3, tx: -1.6, ty: 3.38 };
  const keys = [
    { t: 0, az: 0.88, polar: 1.39, dist: 19.4, tx: 0, ty: 3.7 },
    { t: 4.1, az: 0.64, polar: 1.36, dist: 16.5, tx: 0, ty: 3.55 },
    { t: 11.4, az: 0.46, polar: 1.33, dist: 15.0, tx: 0, ty: 3.46 },
    { t: 19.6, az: 0.54, polar: 1.315, dist: 14.8, tx: 0, ty: 3.42 },
    { t: 27.2, az: 0.43, polar: 1.31, dist: 14.7, tx: 0, ty: 3.42 },
    { t: 33.6, az: 0.5, polar: 1.31, dist: 15.0, tx: 0, ty: 3.48 },
    { t: SEQ_END, ...final },
  ];
  let base;
  if (T <= 0) base = { ...keys[0] };
  else if (T >= SEQ_END) {
    const d = T - SEQ_END;
    base = { ...final, az: final.az + 0.1 * Math.sin(d * 0.11), dist: final.dist + 0.2 * Math.sin(d * 0.08) };
  } else {
    let i = 0;
    while (i < keys.length - 2 && T >= keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1];
    const k = smooth((T - a.t) / (b.t - a.t));
    base = { az: lerp(a.az, b.az, k), polar: lerp(a.polar, b.polar, k), dist: lerp(a.dist, b.dist, k), tx: lerp(a.tx, b.tx, k), ty: lerp(a.ty, b.ty, k) };
  }
  const swayIn = ramp(T, 4, 12);
  const swayOut = 1 - ramp(T, 33.5, 40.5);
  base.az += 0.04 * Math.sin(time * 0.14 + 0.6) * swayIn * swayOut;
  return base;
}
function updateCamera(dt, time, T) {
  const u = seq.user;
  const ku = 1 - Math.exp(-dt * 8);
  u.az = lerp(u.az, u.azGoal, ku);
  u.polar = lerp(u.polar, u.polarGoal, ku);
  u.zoom = lerp(u.zoom, u.zoomGoal, ku);
  const ac = autoCamera(T, time);
  const azGoal = ac.az + u.az;
  const polarGoal = clamp(ac.polar + u.polar, 0.84, 1.56);
  const distGoal = clamp(ac.dist * Math.exp(u.zoom), 8.6, 26.5);
  if (rig.snapNext) {
    rig.az = azGoal; rig.polar = polarGoal; rig.dist = distGoal; rig.target.set(ac.tx, ac.ty, 0);
    rig.snapNext = false;
  } else {
    const k = 1 - Math.exp(-dt * 3.4);
    rig.az = lerp(rig.az, azGoal, k);
    rig.polar = lerp(rig.polar, polarGoal, k);
    rig.dist = lerp(rig.dist, distGoal, k);
    rig.target.x = lerp(rig.target.x, ac.tx, k);
    rig.target.y = lerp(rig.target.y, ac.ty, k);
  }
  const sp = Math.sin(rig.polar);
  camera.position.set(
    rig.target.x + Math.sin(rig.az) * sp * rig.dist,
    rig.target.y + Math.cos(rig.polar) * rig.dist,
    rig.target.z + Math.cos(rig.az) * sp * rig.dist
  );
  camera.lookAt(rig.target);
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let hoveringStar = false;
function starHitAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObject(starPick, false).length > 0;
}
const pointers = new Map();
let drag = null;
let pinchPrev = 0;
function pinchDist() {
  const arr = [...pointers.values()];
  if (arr.length < 2) return 0;
  return Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  if (pointers.size === 1) {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
    canvas.classList.add('dragging');
  } else if (pointers.size === 2) {
    drag = null;
    pinchPrev = pinchDist();
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) {
    if (seq.T > 33.6 && e.pointerType === 'mouse') {
      const hit = starHitAt(e.clientX, e.clientY);
      if (hit !== hoveringStar) {
        hoveringStar = hit;
        canvas.classList.toggle('pickable', hit);
      }
    }
    return;
  }
  const p = pointers.get(e.pointerId);
  const px = p.x, py = p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2) {
    const d = pinchDist();
    if (pinchPrev > 0 && d > 0) seq.user.zoomGoal = clamp(seq.user.zoomGoal + Math.log(pinchPrev / d) * 0.95, -0.44, 0.5);
    pinchPrev = d;
  } else if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - px, dy = e.clientY - py;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    seq.user.azGoal = clamp(seq.user.azGoal - dx * 0.0052, -2.6, 2.6);
    seq.user.polarGoal = clamp(seq.user.polarGoal - dy * 0.0042, -0.32, 0.24);
  }
});
function endPointer(e) {
  const wasTracked = pointers.has(e.pointerId);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchPrev = 0;
  if (drag && drag.id === e.pointerId) {
    canvas.classList.remove('dragging');
    const quick = performance.now() - drag.t < 650;
    if (wasTracked && drag.moved < 7 && quick && e.type === 'pointerup') {
      if (seq.T > 33.6 && starHitAt(e.clientX, e.clientY)) doWish();
    }
    drag = null;
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => {
  if (hoveringStar) { hoveringStar = false; canvas.classList.remove('pickable'); }
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  seq.user.zoomGoal = clamp(seq.user.zoomGoal + dy * 0.0011, -0.44, 0.5);
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

/* ============================================================
   UI helpers
   ============================================================ */
trackDotsEl.innerHTML = '';
CHAPTERS.forEach((ch, i) => {
  const d = document.createElement('span');
  d.className = 'track-dot';
  d.style.left = `${(i / (CHAPTERS.length - 1)) * 100}%`;
  trackDotsEl.appendChild(d);
});
const trackDots = [...trackDotsEl.children];
function setChapter(idx) {
  if (seq.chapter === idx) return;
  seq.chapter = idx;
  const ch = CHAPTERS[idx];
  chIdxEl.textContent = String(idx + 1).padStart(2, '0');
  chNameEl.textContent = ch.name;
  chEnEl.textContent = ch.en;
  chapterEl.classList.remove('swap');
  void chapterEl.offsetWidth;
  chapterEl.classList.add('swap');
  trackDots.forEach((d, i) => d.classList.toggle('on', i <= idx));
}
function triggerFlash() {
  _v3.set(0, STAR_Y, 0).project(camera);
  const fx = clamp((_v3.x * 0.5 + 0.5) * 100, 8, 92);
  const fy = clamp((-_v3.y * 0.5 + 0.5) * 100, 6, 88);
  flashEl.style.setProperty('--fx', `${fx}%`);
  flashEl.style.setProperty('--fy', `${fy}%`);
  flashEl.classList.remove('go');
  void flashEl.offsetWidth;
  flashEl.classList.add('go');
}
function setWishLine(text, animate = true) {
  if (!animate) {
    wishLineEl.classList.remove('swap');
    wishLineEl.style.transition = '';
    wishLineEl.style.transitionDelay = '';
    wishLineEl.textContent = text;
    return;
  }
  wishLineEl.classList.add('swap');
  window.setTimeout(() => {
    wishLineEl.textContent = text;
    wishLineEl.style.transition = 'opacity 0.55s ease, transform 0.55s ease';
    wishLineEl.style.transitionDelay = '0s';
    wishLineEl.classList.remove('swap');
  }, 240);
}
function showWishIfNeeded(show) {
  if (seq.wishShown === show) return;
  seq.wishShown = show;
  wishEl.classList.toggle('show', show);
}
function doWish() {
  if (seq.T < 33.0) return;
  seq.pulse = 1;
  seq.wishIdx = (seq.wishIdx + 1) % WISH_LINES.length;
  setWishLine(WISH_LINES[seq.wishIdx], true);
  triggerFlash();
  const starPos = _v3.set(0, starGroup.position.y, 0).clone();
  spawnShock(starPos, { color: '#ffe3b0', start: 0.3, end: 6.5, dur: 1.3, opacity: 0.55 });
  spawnShock(new THREE.Vector3(0, 0.6, 0), { color: '#8fe7ff', start: 0.4, end: 4.5, dur: 1.1, opacity: 0.28 });
  emitBurst(0, starGroup.position.y, 0, { count: 150, palette: seq.wishIdx % 2 === 0 ? 'gold' : 'rose', speed: 3.4, life: 2.1, size: 0.085, drag: 1.15, grav: 1.05, twinkle: 0.45 });
  emitBurst(0, starGroup.position.y, 0, { count: 70, palette: 'white', speed: 2.0, life: 2.4, size: 0.068, drag: 1.5, grav: 0.55, willow: true });
  emitBurst(0, 0.7, 0, { count: 64, palette: 'gold', speed: 1.3, life: 1.7, size: 0.058, drag: 1.6, grav: -0.25, ring: true });
  const picks = [0, 2, 5, 3, 1];
  for (let i = 0; i < 2; i++) {
    const p = BURST_SKY[picks[(seq.wishIdx + i) % picks.length]];
    const pal = ['gold', 'rose', 'cyan', 'violet', 'candy'][(seq.wishIdx + i) % 5];
    launchShell({
      from: [p[0] * 0.4, 0.9, p[2] + 0.7],
      to: [p[0] + rand(-0.4, 0.4), p[1] + rand(0, 0.3), p[2]],
      count: 150, palette: pal, speed: rand(4.3, 4.8), life: 1.8, dur: 0.5 + i * 0.1, grav: 1.45,
    });
  }
}
function skipToFinale() {
  if (seq.T >= SEQ_END - 0.05) return;
  clearShocks();
  seq.T = SEQ_END + 0.05;
  SCRIPTED.forEach((s) => { s.done = true; });
  seq.flags.starShock = true;
  seq.flags.finaleShock = true;
  seq.flags.finaleBurst = true;
  seq.pulse = 1;
  spawnShock(new THREE.Vector3(0, STAR_Y, 0), { color: '#ffe3b0', start: 0.3, end: 6.5, dur: 1.3, opacity: 0.55 });
  triggerFlash();
  for (let i = 0; i < 2; i++) {
    const p = BURST_SKY[[0, 2][i]];
    launchShell({ from: [p[0] * 0.35, 0.9, p[2] + 0.7], to: p, count: 165, palette: ['gold', 'rose'][i], speed: 4.5, life: 1.8, dur: 0.55 + i * 0.12, grav: 1.45 });
  }
  seq.nextIdle = seq.T + 3.2;
  seq.user.azGoal = 0; seq.user.polarGoal = 0; seq.user.zoomGoal = 0;
}
function replayAll() {
  seq.T = 0;
  seq.paused = false;
  seq.pulse = 0;
  seq.starTrail = 0; seq.chapter = -1;
  seq.wishIdx = 0;
  seq.flags.starShock = false; seq.flags.finaleShock = false; seq.flags.finaleBurst = false;
  seq.nextIdle = 0;
  SCRIPTED.forEach((s) => { s.done = false; });
  clearFireworks();
  clearShocks();
  giftsResetPop();
  setWishLine(WISH_LINES[0], false);
  showWishIfNeeded(false);
  seq.user.azGoal = 0; seq.user.polarGoal = 0; seq.user.zoomGoal = 0;
  seq.user.az = 0; seq.user.polar = 0; seq.user.zoom = 0;
  rig.snapNext = true;
}
function setTime(t) {
  const target = clamp(t, 0, SEQ_END + 0.05);
  seq.T = target;
  seq.paused = true;
  clearFireworks();
  clearShocks();
  seq.pulse = 0;
  seq.starTrail = 0;
  seq.nextIdle = target >= SEQ_END ? target + 2.6 : 0;
  SCRIPTED.forEach((s) => { s.done = s.t <= target - 0.75; });
  seq.flags.starShock = target >= 4.7;
  seq.flags.finaleShock = target >= 34.8;
  seq.flags.finaleBurst = target >= 40.0;
  giftsResetPop(true, target);
  seq.chapter = -1;
  rig.snapNext = true;
}
function resumeSeq() {
  seq.paused = false;
  if (seq.T >= SEQ_END) seq.nextIdle = seq.T + 2.4;
  seq.user.azGoal = 0; seq.user.polarGoal = 0; seq.user.zoomGoal = 0;
}
let _giftProgLast = 0;
function giftsResetPop(markShown = false, T = 0) {
  const prog = ramp(T, 27.4, 32.9) * 1.1;
  giftObjs.forEach((g) => {
    g.popped = markShown ? clamp((prog * 1.02 - g.order) / 0.16, 0, 1) > 0.32 : false;
  });
  _giftProgLast = prog;
}

/* ============================================================
   Music box (procedural WebAudio)
   ============================================================ */
let audioCtx = null;
let audioMaster = null;
let audioDry = null;
let audioWet = null;
let audioTimer = 0;
let audioSched = null;
const NOTE_F = {
  G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98,
};
const BEAT = 0.33;
const MELODY = [
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1], ['D5', 1], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1], ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1], ['D5', 1], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1], ['E5', 1], ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
];
const PAD_CHORDS = [
  ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F4', 'A4', 'C5'], ['G3', 'B3', 'D4'],
  ['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'],
];
const SPARKLE_NOTES = ['C6', 'E6', 'G6', 'D6', 'G6', 'E6', 'C6', 'G6'];
function initAudio() {
  if (audioCtx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const dry = ctx.createGain();
    dry.gain.value = 0.82;
    dry.connect(master);
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.6);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.7);
    }
    conv.buffer = buf;
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    conv.connect(wet);
    wet.connect(master);
    audioCtx = ctx; audioMaster = master; audioDry = dry; audioWet = conv;
    return true;
  } catch (_) {
    return false;
  }
}
function scheduleTone(freq, t, dur, peak, type = 'sine', glide = 0) {
  const ctx = audioCtx;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * glide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.014);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(1.15, dur + 1.25));
  osc.connect(g);
  g.connect(audioDry);
  g.connect(audioWet);
  osc.start(t);
  osc.stop(t + Math.max(1.3, dur + 1.45));
}
function audioPump() {
  if (!audioCtx || !audioSched) return;
  const now = audioCtx.currentTime;
  const horizon = now + 0.35;
  const s = audioSched;
  while (s.noteTime < horizon) {
    const [name, beats] = MELODY[s.noteIdx];
    const f = NOTE_F[name];
    if (f) {
      scheduleTone(f, s.noteTime, beats * BEAT, 0.105, 'sine');
      scheduleTone(f * 2, s.noteTime, beats * BEAT * 0.5, 0.028, 'sine');
      scheduleTone(f * 3.01, s.noteTime, 0.4, 0.012, 'triangle');
    }
    s.noteTime += beats * BEAT;
    s.noteIdx = (s.noteIdx + 1) % MELODY.length;
  }
  while (s.padTime < horizon) {
    const chord = PAD_CHORDS[s.padIdx % PAD_CHORDS.length];
    chord.forEach((nm, i) => {
      const f = NOTE_F[nm];
      if (!f) return;
      scheduleTone(f / 2, s.padTime, 4 * BEAT, 0.028, 'triangle');
      scheduleTone(f, s.padTime + i * 0.035, 4 * BEAT, 0.017, 'sine');
    });
    s.padTime += 4 * BEAT;
    s.padIdx = (s.padIdx + 1) % PAD_CHORDS.length;
  }
  while (s.sparkTime < horizon) {
    const f = NOTE_F[SPARKLE_NOTES[s.sparkIdx % SPARKLE_NOTES.length]];
    if (f) scheduleTone(f * 2, s.sparkTime, 0.5, 0.018, 'sine');
    s.sparkTime += 2 * BEAT;
    s.sparkIdx = (s.sparkIdx + 1) % SPARKLE_NOTES.length;
  }
}
async function toggleMusic() {
  if (!initAudio()) {
    musicBtn.disabled = true;
    return;
  }
  try {
    if (audioCtx.state === 'suspended') await audioCtx.resume();
  } catch (_) {}
  const now = audioCtx.currentTime;
  if (!seq.audioOn) {
    seq.audioOn = true;
    if (!audioSched) {
      audioSched = { noteIdx: 0, noteTime: now + 0.1, padIdx: 0, padTime: now + 0.05, sparkIdx: 0, sparkTime: now + 0.35 };
      audioTimer = window.setInterval(audioPump, 110);
    } else {
      audioSched.noteTime = now + 0.1;
      audioSched.padTime = now + 0.05;
      audioSched.sparkTime = now + 0.35;
      audioTimer = window.setInterval(audioPump, 110);
    }
    audioMaster.gain.cancelScheduledValues(now);
    audioMaster.gain.setValueAtTime(Math.max(0.0001, audioMaster.gain.value), now);
    audioMaster.gain.linearRampToValueAtTime(0.85, now + 0.5);
    musicBtn.classList.add('on');
    musicBtn.setAttribute('aria-pressed', 'true');
    audioPump();
  } else {
    seq.audioOn = false;
    window.clearInterval(audioTimer);
    audioTimer = 0;
    audioMaster.gain.cancelScheduledValues(now);
    audioMaster.gain.setValueAtTime(audioMaster.gain.value, now);
    audioMaster.gain.linearRampToValueAtTime(0.0001, now + 0.35);
    musicBtn.classList.remove('on');
    musicBtn.setAttribute('aria-pressed', 'false');
  }
}
musicBtn.addEventListener('click', toggleMusic);
skipBtn.addEventListener('click', skipToFinale);
replayBtn.addEventListener('click', replayAll);
wishBtn.addEventListener('click', doWish);

/* ============================================================
   Update scene from timeline
   ============================================================ */
let time = 0;
let ready = false;
let snowIntensity = 0.42;
const _camDir = new THREE.Vector3();
const _starPos = new THREE.Vector3();
function updateGifts(prog, allowPop) {
  for (const g of giftObjs) {
    const local = clamp((prog * 1.02 - g.order) / 0.16, 0, 1);
    if (local <= 0) {
      g.group.visible = false;
      g.shadow.visible = false;
      continue;
    }
    g.group.visible = true;
    g.shadow.visible = true;
    const ss = 0.5 + 0.5 * easeOutCubic(local);
    g.shadow.scale.set(g.sw * ss, g.sd * ss, 1);
    const s = Math.max(0.001, easeOutBack(local));
    g.group.scale.setScalar(s);
    g.group.position.y = g.baseY + (1 - easeOutCubic(local)) * 0.6 + Math.sin(time * 1.1 + g.order * 9) * 0.008 * local;
    g.group.rotation.y = g.rot + (1 - easeOutCubic(local)) * 0.7;
    if (allowPop && !g.popped && local > 0.32) {
      g.popped = true;
      emitBurst(g.x, g.baseY + g.h + 0.25, g.z, { count: 28, palette: 'gold', speed: 1.0, life: 0.95, size: 0.045, drag: 1.5, grav: 0.9, twinkle: 0.5 });
    }
  }
}
function applyVisuals(dt, allowPop) {
  const T = seq.T;
  const grow = ramp(T, 11.4, 19.8) * 1.06;
  const ribHead = ramp(T, 4.1, 11.0) * 1.18;
  const ribAlpha = ramp(T, 3.95, 4.55) * (1 - ramp(T, 12.0, 14.2));
  const rune = ramp(T, 4.6, 9.8) * 0.62 + ramp(T, 19.5, 25.5) * 0.38;
  const garland = ramp(T, 19.6, 25.8) * 1.15;
  const ornProg = ramp(T, 20.2, 26.8) * 1.12;
  const giftProg = ramp(T, 27.4, 32.9) * 1.1;
  const dustProg = ramp(T, 8.5, 15) * 1.06;
  const finale = ramp(T, 33.6, 38.0);
  const desc = ramp(T, 0.25, 3.7);
  const starLit = ramp(T, 3.3, 4.6);
  snowIntensity = 0.42 + 0.58 * ramp(T, 26, 33.2);

  shared.uTime.value = time;
  foliageU.uGrow.value = grow;
  foliageU.uGlobal.value = 0.82 + 0.14 * ramp(T, 12, 20) + 0.06 * finale;
  needleU.uGrow.value = grow;
  needleU.uGlobal.value = 0.8 + 0.16 * ramp(T, 12, 20) + 0.1 * finale;
  bodyMat.uniforms.uOpacity.value = 0.86;
  ribbonMat.uniforms.uHead.value = ribHead;
  ribbonMat.uniforms.uAlpha.value = ribAlpha;
  garlandMat.uniforms.uLights.value = garland;
  garlandHaloMat.uniforms.uLights.value = garland;
  groundSparkleMat.uniforms.uLights.value = ramp(T, 5.5, 11.0) * 1.05;
  dustMat.uniforms.uLights.value = dustProg;
  runeMat.uniforms.uRune.value = rune;
  runeMat.uniforms.uPulse.value = seq.pulse;
  rimRing.material.opacity = 0.28 + 0.3 * rune + 0.35 * seq.pulse;
  groundGlowMat.opacity = 0.08 + 0.12 * ramp(T, 4, 12) + 0.06 * finale + 0.2 * seq.pulse;
  treeShadowMat.opacity = 0.34 * ramp(T, 11.0, 14.5) + 0.08 * ramp(T, 20, 26);

  updateOrnaments(ornProg, time);
  updateGifts(giftProg, allowPop);
  trunk.visible = grow > 0.012;
  if (trunk.visible) trunk.scale.y = clamp(grow * 0.98, 0.05, 1.0);

  const starY = STAR_Y + (1 - desc) * 4.4;
  starGroup.position.y = starY;
  starPick.position.y = starY;
  starLight.position.y = starY + 0.25;
  const starScale = (0.42 + 0.58 * desc) * (1 + 0.05 * Math.sin(time * 2.3) + 0.22 * seq.pulse);
  starGroup.scale.setScalar(starScale);
  starGroup.visible = desc > 0.004;
  starMesh.rotation.y = 0.2 + Math.sin(time * 0.55) * 0.5;
  starMesh.material.emissiveIntensity = 0.35 + 0.95 * starLit + 0.35 * finale + 0.65 * seq.pulse;
  starGlow.position.set(0, starY, 0);
  starGlow.quaternion.copy(camera.quaternion);
  starGlow.visible = desc > 0.004;
  starGlowMat.uniforms.uPower.value = desc * (0.14 + 0.42 * starLit + 0.14 * finale + 0.45 * seq.pulse) * (0.88 + 0.12 * Math.sin(time * 2.2));
  starLight.intensity = desc * (starLit * 20 + finale * 6 + seq.pulse * 24 + starLit * 2.5 * Math.sin(time * 5.0));
  warmLight.intensity = (ramp(T, 7, 13) * 5 + ramp(T, 20, 26) * 12 + ramp(T, 27, 32) * 6 + 4 * finale + 8 * seq.pulse) * (1 + 0.04 * Math.sin(time * 2.7));
  roseLight.intensity = 0;
  cyanLight.intensity = 0;
  hemi.intensity = 0.7 + 0.1 * finale;
  moon.intensity = 1.5 + 0.22 * finale;
  skyMesh.rotation.y = time * 0.0045;
  const skyPulse = 0.9 + 0.1 * ramp(T, 4, 20) + 0.12 * ramp(T, 33, 37) + 0.07 * seq.pulse;
  skyMat.color.setScalar(skyPulse);
  starsMat.uniforms.uDim.value = 0.82 + 0.2 * finale + 0.28 * seq.pulse;

  _camDir.copy(rig.target).sub(camera.position).normalize();
  haloBig.position.copy(rig.target).addScaledVector(_camDir, -30);
  haloBig.position.y = 4.2;
  haloBig.material.opacity = 0.025 + 0.03 * finale + 0.01 * Math.sin(time * 0.5) + 0.035 * seq.pulse;
  haloWarm.position.copy(rig.target).addScaledVector(_camDir, -22);
  haloWarm.position.y = 3.4;
  haloWarm.material.opacity = 0.02 + 0.035 * ramp(T, 12, 22) + 0.03 * finale + 0.05 * seq.pulse;

  renderer.toneMappingExposure = 0.985 + 0.035 * finale + 0.1 * seq.pulse;
  snowU.uOpacity.value = 0.3 + 0.62 * snowIntensity;
  updateSnow(dt, time, snowIntensity);
  updateDust(time);

  if (!seq.paused) {
    seq.pulse = Math.max(0, seq.pulse - dt * 0.62);
    if (T > 0.3 && T < 3.85 && !seq.noTrail) {
      seq.starTrail = (seq.starTrail || 0) + dt * 46;
      const n = Math.floor(seq.starTrail);
      seq.starTrail -= n;
      const gp = getPalette('gold');
      for (let i = 0; i < n; i++) {
        const c = gp[(rand() * gp.length) | 0];
        spawnParticle(rand(-0.1, 0.1), starY + rand(0.1, 0.6), rand(-0.1, 0.1), rand(-0.35, 0.35), rand(-0.45, 0.1), rand(-0.35, 0.35), rand(0.45, 0.95), rand(0.035, 0.065), c, 1.4, 0.2, 0.45);
      }
    } else {
      seq.starTrail = 0;
    }
    if (!seq.flags.starShock && T >= 4.05) {
      seq.flags.starShock = true;
      spawnShock(_starPos.set(0, starY, 0), { color: '#ffe0a8', start: 0.3, end: 6.0, dur: 1.2, opacity: 0.6 });
    }
    if (!seq.flags.finaleShock && T >= 34.0) {
      seq.flags.finaleShock = true;
      spawnShock(_starPos.set(0, starY, 0), { color: '#ffe3b0', start: 0.35, end: 7.5, dur: 1.5, opacity: 0.6 });
    }
    if (T < SEQ_END) {
      seq.nextIdle = SEQ_END + 2.4;
    } else if (T >= seq.nextIdle) {
      idleBurst();
      seq.nextIdle = T + rand(5.8, 9.0);
    }
  }
  for (const b of SCRIPTED) {
    if (!b.done && T >= b.t) {
      if (T - b.t < 1.1) launchShell(b);
      b.done = true;
    } else if (b.done && T < b.t - 0.4) {
      b.done = false;
    }
  }
  const showWish = T >= 33.9;
  showWishIfNeeded(showWish);
  let ci = 0;
  for (let i = 0; i < CHAPTERS.length; i++) if (T >= CHAPTERS[i].t) ci = i;
  setChapter(ci);
  trackFillEl.style.width = `${clamp(T / SEQ_END, 0, 1) * 100}%`;
  if (showWish) hintEl.textContent = compact ? '单指旋转 · 双指缩放 · 轻点星星许愿' : '拖动旋转 · 滚轮缩放 · 点亮后点击星星许愿';
  else hintEl.textContent = compact ? '单指旋转 · 双指缩放' : '拖动旋转 · 滚轮缩放 · 点亮后点击星星许愿';
}

/* ============================================================
   Resize / adaptive quality / main loop
   ============================================================ */
let viewW = 1, viewH = 1;
let basePR = 1;
let qualityScale = 0.86;
let currentDPR = 1;
let autoQuality = true;
function applySize() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  compact = isCompactView();
  document.body.classList.toggle('compact', compact);
  camera.fov = compact ? 46 : 38;
  camera.aspect = viewW / Math.max(1, viewH);
  const devPR = Math.min(window.devicePixelRatio || 1, 1.6);
  const budget = 1.05e6;
  let pr = devPR;
  const px = viewW * viewH * pr * pr;
  if (px > budget) pr *= Math.sqrt(budget / px);
  basePR = Math.max(0.7, pr);
  currentDPR = basePR * qualityScale;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(currentDPR);
  renderer.setSize(viewW, viewH);
  composer.setPixelRatio(currentDPR);
  composer.setSize(viewW, viewH);
  shared.uScale.value = (viewH * currentDPR) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
}
window.addEventListener('resize', applySize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', applySize);

let lastNow = performance.now();
let fpsSmooth = 60;
let perfAcc = 0;
let perfFrames = 0;
let perfCooldown = 0;
let loaderHidden = false;
window.__perfLog = [];
window.__ctxLog = [];
canvas.addEventListener('webglcontextlost', () => window.__ctxLog.push({ ev: 'lost', ms: Math.round(performance.now()), T: Math.round(seq.T * 100) / 100 }));
canvas.addEventListener('webglcontextrestored', () => window.__ctxLog.push({ ev: 'restored', ms: Math.round(performance.now()), T: Math.round(seq.T * 100) / 100 }));
let fpsCap = 40;
let readyTime = 0;
let renderedFrames = 0;
let renderPaused = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (ready && fpsCap > 0 && now - lastNow < 1000 / fpsCap - 0.6) return;
  const rawDt = Math.max(0.001, (now - lastNow) / 1000);
  lastNow = now;
  const dt = Math.min(0.05, rawDt);
  time += dt;
  if (ready && !seq.paused) seq.T += dt;

  const p0 = performance.now();
  updateCamera(dt, time, seq.T);
  applyVisuals(dt, !seq.paused);
  updateFireworks(dt, time);
  updateShocks(dt);
  const p1 = performance.now();
  if (!renderPaused) {
    composer.render();
    renderedFrames++;
  }
  const p2 = performance.now();
  if (ready && (p1 - p0 > 25 || p2 - p1 > 25 || rawDt > 0.25)) {
    window.__perfLog.push({ ms: Math.round(now), T: Math.round(seq.T * 100) / 100, raw: Math.round(rawDt * 1000), up: Math.round(p1 - p0), render: Math.round(p2 - p1) });
    if (window.__perfLog.length > 40) window.__perfLog.shift();
  }

  if (ready && !seq.paused) {
    fpsSmooth = lerp(fpsSmooth, 1 / rawDt, 0.055);
    if (time - readyTime > 2.2) {
      perfAcc += rawDt;
      perfFrames++;
      perfCooldown = Math.max(0, perfCooldown - rawDt);
      if (perfAcc >= 2.0) {
        const fps = perfFrames / perfAcc;
        perfAcc = 0; perfFrames = 0;
        if (autoQuality && fps < Math.min(30, fpsCap * 0.8) && qualityScale > 0.58 && perfCooldown <= 0 && !document.hidden) {
          qualityScale = Math.max(0.58, qualityScale - 0.1);
          perfCooldown = 2.2;
          applySize();
        }
      }
    }
  }

  if (!ready) {
    ready = true;
    readyTime = time;
    rig.snapNext = false;
    if (!loaderHidden) {
      loaderHidden = true;
      window.setTimeout(() => loaderEl.classList.add('hidden'), 380);
    }
  }
}

applySize();
lastNow = performance.now();
{
  const hidden = [];
  scene.traverse((o) => { if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; } });
  const start = () => {
    hidden.forEach((o) => { o.visible = false; });
    lastNow = performance.now();
    requestAnimationFrame(frame);
  };
  if (renderer.compileAsync) {
    renderer.compileAsync(scene, camera).then(start, () => { try { renderer.compile(scene, camera); } catch (_) {} start(); });
  } else {
    try { renderer.compile(scene, camera); } catch (_) {}
    start();
  }
}

/* ============================================================
   Debug API
   ============================================================ */
window.__DBG__ = { scene, camera, renderer, moon, hemi, snowMat, foliageU, rig, points: PT };
window.__STARWISH__ = {
  getState: () => ({
    ready, T: Math.round(seq.T * 100) / 100, paused: seq.paused, chapter: seq.chapter,
    wishShown: seq.wishShown, audioOn: seq.audioOn, contextLost: renderer.getContext().isContextLost(),
    line: wishLineEl.textContent, progress: Math.round(clamp(seq.T / SEQ_END, 0, 1) * 100),
    fxActive: (() => { let n = 0; for (let i = 0; i < FW_MAX; i++) if (fw.active[i]) n++; return n; })(), fxShells: shells.length,
    shots: shocks.length, pulse: Math.round(seq.pulse * 100) / 100,
    fps: Math.round(fpsSmooth * 10) / 10, qualityScale: Math.round(qualityScale * 100) / 100,
    dpr: Math.round(currentDPR * 100) / 100, compact, snowIntensity: Math.round(snowIntensity * 100) / 100,
    counts: { ...treeCounts, fwMax: FW_MAX, dust: DUST_N },
    rig: { az: rig.az, polar: rig.polar, dist: rig.dist, target: rig.target.toArray() },
    user: { az: seq.user.azGoal, polar: seq.user.polarGoal, zoom: seq.user.zoomGoal },
  }),
  skip: skipToFinale,
  replay: replayAll,
  setTime,
  resume: resumeSeq,
  freeze: () => { seq.paused = true; },
  wish: doWish,
  toggleMusic,
  setAutoQuality: (v) => { autoQuality = !!v; },
  setFpsCap: (v) => { fpsCap = Number(v) || 0; },
  setTrail: (v) => { seq.noTrail = !v; },
  setRenderPaused: (v) => { renderPaused = !!v; },
  isContextLost: () => renderer.getContext().isContextLost(),
  getPerf: () => ({ perf: window.__perfLog.slice(), ctx: window.__ctxLog.slice(), T: Math.round(seq.T * 100) / 100 }),
  measureFps: (ms = 1800) => new Promise((res) => {
    const f0 = renderedFrames;
    const t0 = performance.now();
    window.setTimeout(() => {
      const dt = (performance.now() - t0) / 1000;
      res({ fps: Math.round(((renderedFrames - f0) / dt) * 10) / 10, dpr: Math.round(currentDPR * 100) / 100, quality: qualityScale });
    }, ms);
  }),
  projectStar: () => {
    const v = new THREE.Vector3(0, starGroup.position.y, 0).project(camera);
    return { x: (v.x * 0.5 + 0.5) * viewW, y: (-v.y * 0.5 + 0.5) * viewH };
  },
};