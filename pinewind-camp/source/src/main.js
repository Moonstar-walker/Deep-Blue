import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';

const POND = { x: 10.2, z: 6.8, r: 5.3 };
const POLE = { x: -3.15, z: 4.7 };
const SIGN = { x: 3.95, z: 8.55 };
const WATER_Y = -0.45;
const PADS = [
  { x: -5.6, z: -2.2, r: 3.8, h: 0.34, yaw: 1.18, scale: 1.0, main: true },
  { x: 6.3, z: -4.3, r: 3.1, h: 0.55, yaw: -0.97, scale: 0.8, main: false },
];
const PATHS = [
  [[4.6, 13.6], [3.5, 9.4], [1.7, 5.6], [0.45, 2.7]],
  [[0.45, 2.7], [-1.3, 0.9], [-2.3, -0.3], [-3.1, -1.2]],
  [[1.7, 5.6], [3.6, 4.5], [5.85, 4.0]],
];
const ROUND_TREES = [
  { x: -10.2, z: 9.3, s: 0.95, kind: 0 },
  { x: -12.6, z: 2.6, s: 1.12, kind: 1 },
  { x: 15.6, z: 2.2, s: 1.05, kind: 0 },
  { x: 16.6, z: 10.6, s: 0.92, kind: 2 },
  { x: -4.8, z: 12.9, s: 0.95, kind: 1 },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeInOut = (t) => t * t * (3 - 2 * t);
const moveToward = (cur, goal, step) => (cur < goal ? Math.min(goal, cur + step) : Math.max(goal, cur - step));

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261227);
const rand = (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return s - Math.floor(s); };

function distSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 0 ? clamp(((px - ax) * vx + (pz - az) * vz) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
function distToPath(x, z) {
  let d = 1e9;
  for (const line of PATHS) for (let i = 0; i < line.length - 1; i++) d = Math.min(d, distSeg(x, z, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  return d;
}

function terrainH(x, z) {
  let h = 0.3 * Math.sin(x * 0.26 + 0.4) * Math.cos(z * 0.22 - 0.2) + 0.2 * Math.sin((x - z) * 0.37 + 1.1);
  const ridge = smoothstep(8, 25, -z);
  h += ridge * (3.8 + 1.15 * Math.sin(x * 0.28 + 0.6) + 0.65 * Math.sin(x * 0.62 + 1.4));
  h += smoothstep(11, 26, -x) * (2.3 + 0.8 * Math.sin(z * 0.33 + 0.5));
  h += smoothstep(13, 26, x) * (1.7 + 0.8 * Math.sin(z * 0.3 + 1.2));
  h += smoothstep(12, 26, z) * (-0.3 + 0.35 * Math.sin(x * 0.3));
  const cr = Math.hypot(x, z);
  h = lerp(h, 0.07 + 0.055 * Math.sin(x * 0.72) * Math.cos(z * 0.62 + 0.4), 1 - smoothstep(5.2, 9.4, cr));
  for (const pad of PADS) {
    const d = Math.hypot(x - pad.x, z - pad.z);
    h = lerp(h, pad.h, 1 - smoothstep(pad.r * 0.56, pad.r, d));
  }
  const pd = Math.hypot(x - POND.x, z - POND.z);
  if (pd < 7.4) {
    const t = clamp(pd / 5.7, 0, 1);
    const target = -1.9 + 2.1 * Math.pow(t, 2.15);
    h = lerp(target, h, smoothstep(4.9, 7.4, pd));
  }
  return h;
}

const $ = (id) => document.getElementById(id);
const app = $('app');
const canvas = $('scene');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe4ea, 44, 118);

const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 420);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.rotateSpeed = 0.72;
controls.zoomSpeed = 0.85;
controls.minDistance = 11.5;
controls.maxDistance = 44;
controls.minPolarAngle = 0.62;
controls.maxPolarAngle = 1.42;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.32;
controls.target.set(0.1, 2.0, 1.0);
{
  const initAspect = window.innerWidth / Math.max(1, window.innerHeight);
  const az = 0.62, pol = 1.29;
  const dist = initAspect < 0.75 ? Math.min(50, 29.2 * Math.pow(0.9 / initAspect, 0.62)) : 29.2;
  if (initAspect < 1) camera.fov = clamp(44 + (1 - initAspect) * 36, 44, 62);
  camera.position.set(
    controls.target.x + dist * Math.sin(pol) * Math.sin(az),
    controls.target.y + dist * Math.cos(pol),
    controls.target.z + dist * Math.sin(pol) * Math.cos(az),
  );
  camera.lookAt(controls.target);
}

const state = {
  ready: false,
  nightGoal: 0, nightT: 0, nightMix: 0,
  fireGoal: 1, fireProg: 1, fireEase: 1,
  autoRotate: true,
  fps: 60, fpsSmooth: 60, quality: 1, dpr: 1,
  fpsCap: 60,
};

const clock = { time: 0, last: 0, lastRender: 0, frameCount: 0, fpsAcc: 0, fpsCount: 0, perfCooldown: 0, lowFpsStreak: 0 };

const C = (hex) => new THREE.Color(hex);
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _dummy = new THREE.Object3D();
const _up = new THREE.Vector3(0, 1, 0);

const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0.02, flatShading: true, ...opts });

const WOOD = M(0x7c5438);
const WOOD_DARK = M(0x5c3f2c);
const WOOD_LIGHT = M(0xac7f55);
const CUT_WOOD = M(0xdcb27c, { roughness: 0.95 });
const IRON = M(0x33373c, { roughness: 0.55, metalness: 0.45 });
const STONE = M(0x8a8a8c, { roughness: 0.96 });

function makeGlowTexture(inner, mid) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const TEX_FIRE = makeGlowTexture('rgba(255,244,214,1)', 'rgba(255,158,66,0.58)');
const TEX_WARM = makeGlowTexture('rgba(255,247,226,1)', 'rgba(255,192,112,0.42)');
const TEX_COOL = makeGlowTexture('rgba(238,245,255,1)', 'rgba(160,190,255,0.4)');
const TEX_FLY = makeGlowTexture('rgba(250,255,206,1)', 'rgba(198,255,126,0.6)');
const TEX_STAR = makeGlowTexture('rgba(255,255,255,1)', 'rgba(206,224,255,0.34)');

function addSprite(tex, color, opacity = 1, scale = 1, blending = THREE.AdditiveBlending) {
  const mat = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, blending, depthWrite: false, fog: false, toneMapped: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.setScalar(scale);
  return sp;
}

function poleBetween(a, b, radius, mat, sides = 5) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, len, sides), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(_up, dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function setShadows(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; }
  });
  return obj;
}

/* ---------- Sky, sun, moon, stars ---------- */
const skyUniforms = {
  top: { value: C('#4b8ede') },
  mid: { value: C('#9dd3f2') },
  bottom: { value: C('#f5e7cf') },
};
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: skyUniforms,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: [
    'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vDir;',
    'void main(){',
    '  float h = normalize(vDir).y;',
    '  vec3 c = mix(bottom, mid, smoothstep(-0.07, 0.07, h));',
    '  c = mix(c, top, smoothstep(0.05, 0.34, h));',
    '  gl_FragColor = vec4(c, 1.0);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '}',
  ].join('\n'),
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(160, 32, 20), skyMat);
skyMesh.renderOrder = -10;
scene.add(skyMesh);

const SKY = {
  day: { top: C('#4b8ede'), mid: C('#9dd3f2'), bottom: C('#f5e7cf'), fog: C('#cfe4ea'), hemiSky: C('#d8ecff'), hemiGround: C('#907757'), key: C('#fff0d2'), exposure: 1.05, cloud: C('#ffffff') },
  night: { top: C('#050a1f'), mid: C('#0e1c44'), bottom: C('#22345f'), fog: C('#152446'), hemiSky: C('#364a84'), hemiGround: C('#1c2234'), key: C('#9fb9ff'), exposure: 0.98, cloud: C('#6f7fae') },
};

const hemi = new THREE.HemisphereLight(0xd8ecff, 0x907757, 1.0);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.18);
scene.add(ambient);
const keyLight = new THREE.DirectionalLight(0xfff0d2, 2.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 110;
keyLight.shadow.camera.left = -25;
keyLight.shadow.camera.right = 25;
keyLight.shadow.camera.top = 25;
keyLight.shadow.camera.bottom = -25;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.05;
scene.add(keyLight);
scene.add(keyLight.target);
const KEY_DIR_DAY = new THREE.Vector3(0.5, 0.72, 0.48).normalize();
const KEY_DIR_NIGHT = new THREE.Vector3(-0.48, 0.7, 0.46).normalize();

const sunMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), new THREE.MeshBasicMaterial({ color: 0xfff6cf, fog: false, transparent: true, opacity: 1, toneMapped: false }));
const sunPos = new THREE.Vector3(-49, 13.4, -36.8);
sunMesh.position.copy(sunPos);
scene.add(sunMesh);
const sunGlow = addSprite(TEX_WARM, 0xffd27a, 0.8, 18);
sunGlow.position.copy(sunPos).multiplyScalar(1.03);
scene.add(sunGlow);

const moonMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), new THREE.MeshBasicMaterial({ color: 0xeef3ff, fog: false, transparent: true, opacity: 0, toneMapped: false }));
const moonPos = new THREE.Vector3(-45, 11.8, -55);
moonMesh.position.copy(moonPos);
scene.add(moonMesh);
const moonGlow = addSprite(TEX_COOL, 0xa9c2ff, 0, 15);
moonGlow.position.copy(moonPos).multiplyScalar(1.03);
scene.add(moonGlow);

const starGeo = new THREE.BufferGeometry();
{
  const count = 720;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const az = rand(0, Math.PI * 2);
    const el = i < 440 ? Math.asin(rand(0.02, 0.12)) : Math.asin(rand(0.12, 1));
    const r = 132;
    pos[i * 3] = Math.cos(el) * Math.sin(az) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = Math.cos(el) * Math.cos(az) * r;
    const b = rand(0.6, 1.0);
    _c1.setHSL(rand(0.55, 0.68), rand(0.05, 0.35), b * 0.9);
    col[i * 3] = _c1.r; col[i * 3 + 1] = _c1.g; col[i * 3 + 2] = _c1.b;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const starMat = new THREE.PointsMaterial({ size: 1.7, map: TEX_STAR, transparent: true, opacity: 0, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, sizeAttenuation: true, toneMapped: false });
const stars = new THREE.Points(starGeo, starMat);
stars.renderOrder = -6;
scene.add(stars);

/* ---------- Clouds ---------- */
const cloudMat = M(0xffffff, { roughness: 1, metalness: 0, emissive: C('#ffffff'), emissiveIntensity: 0.2 });
const clouds = [];
{
  const geo = new THREE.DodecahedronGeometry(1, 0);
  for (let k = 0; k < 6; k++) {
    const g = new THREE.Group();
    const n = 4 + (k % 3);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(geo, cloudMat);
      m.position.set((j - (n - 1) / 2) * 1.5 + rand(-0.3, 0.3), rand(-0.15, 0.35), rand(-0.4, 0.4));
      m.scale.set(rand(1.4, 2.1), rand(0.48, 0.7), rand(1.0, 1.35));
      m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      g.add(m);
    }
    g.scale.setScalar(rand(1.5, 2.3));
    g.position.set(-62 + k * 25 + rand(-6, 6), rand(15, 21), rand(-78, -58));
    g.userData.speed = rand(0.25, 0.55);
    scene.add(g);
    clouds.push(g);
  }
}

/* ---------- Distant low-poly mountains ---------- */
{
  const group = new THREE.Group();
  const nearMat = M(0x5c76aa, { roughness: 1, metalness: 0 });
  const farMat = M(0x8aa2cc, { roughness: 1, metalness: 0 });
  const snowMat = M(0xf2f6ff, { roughness: 0.95, metalness: 0 });
  const makePeak = (x, z, radius, height, mat, snow, seed) => {
    const geo = new THREE.ConeGeometry(radius, height, 6, 2).toNonIndexed();
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n = hash2(vx * 1.7 + seed * 3.1, vz * 2.1 + seed);
      const k = 0.85 + n * 0.28;
      pos.setXYZ(i, vx * k, vy + (n - 0.5) * height * 0.05, vz * k);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, -7 + height * 0.5, z);
    mesh.rotation.y = seed * 1.7;
    group.add(mesh);
    if (snow) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.42, height * 0.34, 6, 1), snowMat);
      cap.position.set(x, -7 + height - height * 0.34 * 0.5 - 0.15, z);
      cap.rotation.y = seed * 2.3;
      group.add(cap);
    }
  };
  [
    [-46, -50, 15, 19, nearMat, true, 0.7], [-28, -45, 12, 16, nearMat, false, 1.9], [-9, -50, 14, 21, nearMat, true, 2.4],
    [10, -47, 12, 17, nearMat, false, 3.6], [28, -44, 13, 16, nearMat, true, 4.8], [45, -50, 15, 19, nearMat, true, 5.5],
    [-58, -64, 17, 23, farMat, true, 6.3], [-34, -66, 17, 22, farMat, false, 7.1], [-12, -68, 19, 27, farMat, true, 8.2],
    [12, -66, 17, 23, farMat, false, 9.4], [34, -66, 18, 24, farMat, true, 10.1], [56, -62, 17, 21, farMat, false, 11.6],
  ].forEach(([x, z, r, h, m, s, seed]) => makePeak(x, z, r, h, m, s, seed));
  group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  scene.add(group);
}

/* ---------- Terrain ---------- */
const COL = {
  grass: ['#8cc25f', '#7db556', '#6ea54d', '#5f9646', '#548b40'].map(C),
  grassWarm: ['#9cc964', '#a9bd5b', '#7fb154'].map(C),
  grassDeep: ['#4f8546', '#477a44', '#558c48'].map(C),
  dirt: ['#c8a06a', '#bd925b', '#d1ad78', '#b58955'].map(C),
  sand: ['#dcc796', '#cfb681', '#e4d2a6'].map(C),
  rock: ['#8d8f8e', '#7f8488', '#99958c', '#767c82'].map(C),
  underwater: ['#4f7872', '#5d8579', '#446a66'].map(C),
  cliff: ['#6f6a63', '#5d5a56', '#7b7267', '#4d4b4a'].map(C),
};
const pickCol = (arr, h) => arr[Math.min(arr.length - 1, Math.floor(clamp(h, 0, 0.9999) * arr.length))];

function terrainFaceColor(x, z, y, ny) {
  const r = Math.hypot(x, z);
  const pd = Math.hypot(x - POND.x, z - POND.z);
  const h1 = hash2(Math.round(x * 3.7 + 11), Math.round(z * 4.3 - 7));
  const h2 = hash2(x * 0.53 + 3.1, z * 0.47 + 8.7);
  const h = h1 * 0.55 + h2 * 0.45;
  if (r > 28.2) return pickCol(COL.cliff, h);
  if (ny < 0.78) return pickCol(COL.rock, h);
  if (y < WATER_Y - 0.03) return pickCol(COL.underwater, h);
  if (pd < 6.0 && y < WATER_Y + 0.5 + h * 0.18) return pickCol(COL.sand, h);
  for (const pad of PADS) if (Math.hypot(x - pad.x, z - pad.z) < pad.r * 0.74) return pickCol(COL.dirt, h);
  if (r < 2.25) return pickCol(COL.dirt, h);
  if (distToPath(x, z) < 0.64 + h * 0.46 && r < 22) return pickCol(COL.dirt, h);
  if (r > 21 && -z > 12) return pickCol(COL.grassDeep, h);
  if (h2 > 0.8 && r > 4.5) return pickCol(COL.grassWarm, h1);
  return pickCol(COL.grass, h);
}

let terrainMesh;
{
  const size = 60, seg = 48;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let y = terrainH(x, z);
    if (r > 27.5) y -= Math.pow(Math.min(r, 32.5) - 27.5, 1.38) * 1.15;
    pos.setY(i, y);
  }
  const non = geo.toNonIndexed();
  non.computeVertexNormals();
  const np = non.attributes.position;
  const nn = non.attributes.normal;
  const colors = new Float32Array(np.count * 3);
  const triCount = np.count / 3;
  for (let i = 0; i < triCount; i++) {
    const i0 = i * 3, i1 = i0 + 1, i2 = i0 + 2;
    const cx = (np.getX(i0) + np.getX(i1) + np.getX(i2)) / 3;
    const cy = (np.getY(i0) + np.getY(i1) + np.getY(i2)) / 3;
    const cz = (np.getZ(i0) + np.getZ(i1) + np.getZ(i2)) / 3;
    const ny = (nn.getY(i0) + nn.getY(i1) + nn.getY(i2)) / 3;
    const col = terrainFaceColor(cx, cz, cy, ny);
    for (let k = 0; k < 3; k++) { colors[(i0 + k) * 3] = col.r; colors[(i0 + k) * 3 + 1] = col.g; colors[(i0 + k) * 3 + 2] = col.b; }
  }
  non.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true });
  terrainMesh = new THREE.Mesh(non, mat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
}

/* ---------- Pond water, ripples, lily pads ---------- */
let waterGeo, waterBase, waterMesh;
const ripples = [];
const lilyPads = [];
{
  const seg = 18;
  const positions = [];
  const colors = [];
  const palette = [C('#2b8197'), C('#3695a4'), C('#4aa8ab'), C('#2a7b90'), C('#3f9fa8')];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const r0 = POND.r * (0.92 + 0.09 * hash2(i * 3.1, 1.7));
    const r1 = POND.r * (0.92 + 0.09 * hash2((i + 1) * 3.1, 1.7));
    const col = palette[i % palette.length];
    const push = (x, z) => { positions.push(x, 0, z); colors.push(col.r, col.g, col.b); };
    push(0, 0); push(Math.cos(a0) * r0, Math.sin(a0) * r0); push(Math.cos(a1) * r1, Math.sin(a1) * r1);
    if (i % 2 === 0) {
      const rm0 = r0 * 0.52, rm1 = r1 * 0.52;
      const col2 = palette[(i + 2) % palette.length];
      const add = (x, z) => { positions.push(x, 0, z); colors.push(col2.r, col2.g, col2.b); };
      add(Math.cos(a0) * r0, Math.sin(a0) * r0); add(Math.cos(a1) * r1, Math.sin(a1) * r1); add(Math.cos(a1) * rm1, Math.sin(a1) * rm1);
      add(Math.cos(a0) * r0, Math.sin(a0) * r0); add(Math.cos(a1) * rm1, Math.sin(a1) * rm1); add(Math.cos(a0) * rm0, Math.sin(a0) * rm0);
    }
  }
  waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  waterGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  waterGeo.computeVertexNormals();
  waterBase = new Float32Array(positions);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.12, flatShading: true, transparent: true, opacity: 0.9, depthWrite: false });
  waterMesh = new THREE.Mesh(waterGeo, mat);
  waterMesh.position.set(POND.x, WATER_Y, POND.z);
  waterMesh.receiveShadow = true;
  waterMesh.renderOrder = 1;
  scene.add(waterMesh);

  for (let i = 0; i < 3; i++) {
    const rm = new THREE.MeshBasicMaterial({ color: 0xcdf3f5, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 28), rm);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(POND.x + [-1.8, 2.1, -0.4][i], WATER_Y + 0.035, POND.z + [1.6, -1.2, 2.6][i]);
    mesh.renderOrder = 2;
    scene.add(mesh);
    ripples.push({ mesh, mat: rm, offset: i * 0.34 });
  }

  const padsLocal = [[2.9, 1.2, 0.34], [-2.7, 1.9, 0.3], [-1.9, -2.3, 0.35], [2.2, -2.4, 0.3], [3.6, -0.8, 0.28], [-3.5, -0.4, 0.32]];
  const padGeo = new THREE.CylinderGeometry(1, 1, 0.035, 7);
  const padMat = M(0x4f9a63, { roughness: 0.85 });
  padsLocal.forEach(([px, pz, pr], i) => {
    const m = new THREE.Mesh(padGeo, padMat);
    m.scale.set(pr, 1, pr);
    m.position.set(POND.x + px, WATER_Y + 0.035, POND.z + pz);
    m.rotation.y = i * 0.7;
    m.castShadow = false;
    scene.add(m);
    lilyPads.push({ mesh: m, baseY: WATER_Y + 0.035, phase: i * 1.1 });
    if (i === 0 || i === 3) {
      const flower = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), M(0xffcdd8, { roughness: 0.7 }));
      flower.position.set(POND.x + px + 0.05, WATER_Y + 0.1, POND.z + pz + 0.03);
      scene.add(flower);
      lilyPads.push({ mesh: flower, baseY: WATER_Y + 0.1, phase: i * 1.7 });
    }
  });
}

/* ---------- Instanced rocks & boulders ---------- */
const rockList = [];
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2 + 0.12;
  rockList.push({ x: Math.sin(a) * 1.05, z: Math.cos(a) * 1.05, y: terrainH(0, 0) + 0.02 + rand(0.0, 0.04), s: rand(0.2, 0.27), sy: rand(0.75, 1.0), color: pickCol([C('#6f6a64'), C('#7c7770'), C('#888279')], rand()) });
}
const shoreAngles = [0.2, 0.7, 1.15, 1.75, 2.6, 3.25, 3.8, 4.5, 5.0, 5.7, 6.1];
shoreAngles.forEach((a, i) => {
  const pd = POND.r * rand(0.9, 1.08);
  const x = POND.x + Math.cos(a) * pd, z = POND.z + Math.sin(a) * pd;
  rockList.push({ x, z, y: terrainH(x, z) + rand(0.05, 0.25), s: rand(0.32, 0.82), sy: rand(0.6, 1.0), color: pickCol([C('#7f8b94'), C('#8f969b'), C('#74808b')], rand()) });
});
[[8.6, 12.8, 1.05], [6.7, 12.2, 0.62], [-1.6, 13.6, 0.85], [11.8, 10.6, 0.72], [-8.2, 11.4, 0.7], [13.2, -1.6, 0.9], [-13.8, -8.6, 1.1], [1.3, -8.9, 0.75], [-4.2, 5.0, 0.42], [2.6, 6.6, 0.38], [-7.4, 4.8, 0.55], [9.4, -3.2, 0.5]].forEach(([x, z, s], i) => {
  rockList.push({ x, z, y: terrainH(x, z) + s * 0.22, s, sy: rand(0.65, 0.95), color: pickCol([C('#8d8e90'), C('#7d8489'), C('#9a958b')], hash2(i, 2.2)) });
});
for (let i = 0; i < 12; i++) {
  const a = rand(0, Math.PI * 2), d = rand(7.5, 22);
  const x = Math.sin(a) * d, z = Math.cos(a) * d;
  if (POND.r * 1.1 > Math.hypot(x - POND.x, z - POND.z)) continue;
  const s = rand(0.22, 0.55);
  rockList.push({ x, z, y: terrainH(x, z) + s * 0.2, s, sy: rand(0.6, 0.95), color: pickCol([C('#87898c'), C('#7a8288'), C('#938f86')], rand()) });
}
{
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = M(0xffffff, { roughness: 0.95, metalness: 0.01 });
  const rocks = new THREE.InstancedMesh(geo, mat, rockList.length);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.frustumCulled = false;
  rockList.forEach((r, i) => {
    _dummy.position.set(r.x, r.y, r.z);
    _dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    _dummy.scale.set(r.s, r.s * r.sy, r.s * rand(0.8, 1.25));
    _dummy.updateMatrix();
    rocks.setMatrixAt(i, _dummy.matrix);
    rocks.setColorAt(i, r.color);
  });
  rocks.instanceMatrix.needsUpdate = true;
  rocks.instanceColor.needsUpdate = true;
  scene.add(rocks);
}

/* ---------- Pines (InstancedMesh) ---------- */
const pinePositions = [];
{
  const blocked = (x, z) => {
    if (Math.hypot(x, z) > 26) return true;
    if (Math.hypot(x, z) < 7.8) return true;
    for (const pad of PADS) if (Math.hypot(x - pad.x, z - pad.z) < pad.r + 0.9) return true;
    if (Math.hypot(x - POND.x, z - POND.z) < 6.9) return true;
    if (distToPath(x, z) < 1.7) return true;
    for (const t of ROUND_TREES) if (Math.hypot(x - t.x, z - t.z) < 2.2) return true;
    if (Math.hypot(x - POLE.x, z - POLE.z) < 1.8 || Math.hypot(x - SIGN.x, z - SIGN.z) < 2.4) return true;
    if (Math.hypot(x + 3.55, z - 2.55) < 2.0 || Math.hypot(x + 4.55, z - 1.85) < 1.8) return true;
    if (Math.hypot(x + 2.55, z + 1.85) < 1.5) return true;
    return false;
  };
  const tryAdd = (x, z, s, minD = 2.15) => {
    if (blocked(x, z)) return false;
    for (const t of pinePositions) if (Math.hypot(t.x - x, t.z - z) < minD) return false;
    pinePositions.push({ x, z, s });
    return true;
  };
  let n = 0, tries = 0;
  while (n < 27 && tries++ < 1400) { if (tryAdd(rand(-24, 24), rand(-25, -7.4), rand(0.85, 1.5) * (1 + 0.16 * smoothstep(10, 24, -rand(10, 26))))) n++; }
  n = 0; tries = 0;
  while (n < 6 && tries++ < 300) { if (tryAdd(rand(-25.5, -10.2), rand(-7, 6.5), rand(1.0, 1.65))) n++; }
  n = 0; tries = 0;
  while (n < 4 && tries++ < 300) { if (tryAdd(rand(12.4, 24), rand(-10, -1.5), rand(0.95, 1.5))) n++; }
  n = 0; tries = 0;
  while (n < 5 && tries++ < 400) {
    const x = rand(-24, 24), z = rand(6, 24);
    if (Math.abs(x) > 11 || z > 15) { if (tryAdd(x, z, rand(0.85, 1.3), 2.4)) n++; }
  }
}
{
  const count = pinePositions.length;
  const tierGeo = new THREE.ConeGeometry(1, 1, 7, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.5, 6);
  const pineMat = M(0xffffff, { roughness: 0.92, metalness: 0 });
  const trunkMat = M(0x7a5237, { roughness: 0.94 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tiers = [0, 1, 2].map(() => new THREE.InstancedMesh(tierGeo, pineMat, count));
  const bases = ['#2f6b4a', '#347453', '#2a6143', '#3b7b52', '#2c6a5a', '#366f4c'];
  const tip = C('#77b56d');
  [trunks, ...tiers].forEach((im) => { im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; });
  const tierCenters = [1.85, 2.65, 3.4];
  const tierHeights = [2.0, 1.7, 1.5];
  const tierRadii = [1.5, 1.15, 0.82];
  pinePositions.forEach((p, i) => {
    const y0 = terrainH(p.x, p.z) - 0.18;
    const s = p.s;
    _dummy.rotation.set(0, 0, 0);
    _dummy.position.set(p.x, y0 + 0.75 * s, p.z);
    _dummy.scale.set(s, s, s);
    _dummy.updateMatrix();
    trunks.setMatrixAt(i, _dummy.matrix);
    const base = C(bases[(i * 5 + 3) % bases.length]);
    const shade = 0.9 + hash2(i * 1.7, 3.3) * 0.22;
    for (let t = 0; t < 3; t++) {
      _dummy.position.set(p.x, y0 + tierCenters[t] * s, p.z);
      _dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
      _dummy.scale.set(tierRadii[t] * s, tierHeights[t] * s, tierRadii[t] * s);
      _dummy.updateMatrix();
      tiers[t].setMatrixAt(i, _dummy.matrix);
      _c1.copy(base).lerp(tip, 0.08 + t * 0.16).multiplyScalar(shade);
      tiers[t].setColorAt(i, _c1);
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  tiers.forEach((im) => { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; scene.add(im); });
  scene.add(trunks);
}

/* ---------- Round deciduous trees ---------- */
{
  const blobGeo = new THREE.IcosahedronGeometry(1, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.17, 0.28, 2.4, 6);
  const palettes = [
    [C('#5c9a4f'), C('#6eaa58'), C('#7cb862')],
    [C('#d2a441'), C('#e0b655'), C('#e8c465')],
    [C('#8b9f4b'), C('#9fb158'), C('#7f9645')],
  ];
  ROUND_TREES.forEach((t, idx) => {
    const g = new THREE.Group();
    const s = t.s;
    const y0 = terrainH(t.x, t.z) - 0.12;
    const trunk = new THREE.Mesh(trunkGeo, WOOD);
    trunk.position.y = 1.2 * s;
    trunk.scale.setScalar(s);
    trunk.rotation.y = idx * 1.3;
    g.add(trunk);
    const pal = palettes[t.kind];
    const blobs = [
      [0, 3.1, 0, 1.35], [0.95, 2.55, 0.25, 0.95], [-0.85, 2.7, -0.3, 0.9], [0.1, 2.75, 0.95, 0.8], [-0.15, 3.85, 0.05, 0.82],
    ];
    blobs.forEach(([bx, by, bz, br], b) => {
      const m = new THREE.Mesh(blobGeo, M(pal[(b + idx) % pal.length], { roughness: 0.9 }));
      m.position.set(bx * s, by * s, bz * s);
      m.scale.set(br * s, br * s * rand(0.86, 1.02), br * s);
      m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    });
    g.position.set(t.x, y0, t.z);
    scene.add(g);
  });
}

/* ---------- Bushes, grass, flowers (InstancedMesh) ---------- */
const BUSH_CLEAR = (x, z) => {
  const r = Math.hypot(x, z);
  if (r < 3.2 || r > 26.5) return false;
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.5) return false;
  for (const pad of PADS) if (Math.hypot(x - pad.x, z - pad.z) < pad.r * 0.8) return false;
  if (distToPath(x, z) < 1.15) return false;
  return true;
};
{
  const bushes = [];
  let tries = 0;
  while (bushes.length < 22 && tries++ < 600) {
    const a = rand(0, Math.PI * 2), d = rand(6.5, 24);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (BUSH_CLEAR(x, z)) bushes.push({ x, z, s: rand(0.55, 1.05), c: pickCol([C('#5d9a4c'), C('#6da957'), C('#4f8c47'), C('#84b05a'), C('#bf8a45')], hash2(x * 1.3, z * 1.7)) });
  }
  const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), M(0xffffff, { roughness: 0.92 }), bushes.length);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  bushes.forEach((b, i) => {
    _dummy.position.set(b.x, terrainH(b.x, b.z) + b.s * 0.42, b.z);
    _dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    _dummy.scale.set(b.s, b.s * rand(0.62, 0.82), b.s * rand(0.85, 1.15));
    _dummy.updateMatrix();
    im.setMatrixAt(i, _dummy.matrix);
    im.setColorAt(i, b.c);
  });
  im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
  scene.add(im);
}
{
  const grass = [];
  let tries = 0;
  while (grass.length < 200 && tries++ < 1600) {
    const a = rand(0, Math.PI * 2), d = rand(3.2, 25.5);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (!BUSH_CLEAR(x, z) || distToPath(x, z) < 0.95) continue;
    if (Math.hypot(x + 3.55, z - 2.55) < 1.4 || Math.hypot(x - POLE.x, z - POLE.z) < 1.2) continue;
    grass.push({ x, z, s: rand(0.7, 1.35), c: pickCol([C('#7fb757'), C('#93c463'), C('#6fa64d'), C('#a3c967')], rand()) });
  }
  const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.52, 3), M(0xffffff, { roughness: 0.92 }), grass.length);
  im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
  grass.forEach((g, i) => {
    _dummy.position.set(g.x, terrainH(g.x, g.z) + 0.24 * g.s, g.z);
    _dummy.rotation.set(rand(-0.13, 0.13), rand(0, 3), rand(-0.13, 0.13));
    _dummy.scale.set(g.s, g.s, g.s);
    _dummy.updateMatrix();
    im.setMatrixAt(i, _dummy.matrix);
    im.setColorAt(i, g.c);
  });
  im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
  scene.add(im);
}
{
  const flowers = [];
  let tries = 0;
  const cols = [C('#fff3dc'), C('#ffe38f'), C('#ffcbd7'), C('#c9c0ff'), C('#ffd0a6')];
  while (flowers.length < 54 && tries++ < 900) {
    const a = rand(0, Math.PI * 2), d = rand(4.0, 17.5);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (!BUSH_CLEAR(x, z) || distToPath(x, z) < 0.9) continue;
    flowers.push({ x, z, s: rand(0.8, 1.25), c: pickCol(cols, rand()) });
  }
  const stems = new THREE.InstancedMesh(new THREE.ConeGeometry(0.022, 0.34, 3), M(0x6c9f4c), flowers.length);
  const heads = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.095, 0), M(0xffffff, { roughness: 0.8 }), flowers.length);
  stems.frustumCulled = false; heads.frustumCulled = false;
  flowers.forEach((f, i) => {
    const y = terrainH(f.x, f.z);
    _dummy.position.set(f.x, y + 0.17 * f.s, f.z);
    _dummy.rotation.set(0, rand(0, 3), 0);
    _dummy.scale.setScalar(f.s);
    _dummy.updateMatrix();
    stems.setMatrixAt(i, _dummy.matrix);
    _dummy.position.set(f.x, y + 0.36 * f.s, f.z);
    _dummy.rotation.set(rand(0, 3), rand(0, 3), 0);
    _dummy.updateMatrix();
    heads.setMatrixAt(i, _dummy.matrix);
    heads.setColorAt(i, f.c);
  });
  stems.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true; heads.instanceColor.needsUpdate = true;
  scene.add(stems); scene.add(heads);
}

/* ---------- Decorative props: log seats, woodpile, axe stump, signpost, backpack ---------- */
const FIRE_Y = terrainH(0, 0);
{
  const barkA = M(0x7c5438, { roughness: 0.94 });
  const barkB = M(0x86603f, { roughness: 0.94 });
  const makeRoundLog = (r, len, mat) => new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, len, 7), [mat, CUT_WOOD, CUT_WOOD]);
  const seats = [
    { a: 0.98, r: 2.42, len: 1.6, rad: 0.31, mat: barkA },
    { a: 1.86, r: 2.36, len: 1.5, rad: 0.3, mat: barkB },
    { a: 2.76, r: 2.45, len: 1.55, rad: 0.32, mat: barkA },
  ];
  seats.forEach((s) => {
    const m = makeRoundLog(s.rad, s.len, s.mat);
    const x = Math.sin(s.a) * s.r, z = Math.cos(s.a) * s.r;
    m.position.set(x, terrainH(x, z) + s.rad * 0.92, z);
    m.rotation.set(rand(-0.04, 0.04), s.a, Math.PI / 2);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  });
  const stumpSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.56, 7), [barkB, CUT_WOOD, CUT_WOOD]);
  const ssx = Math.sin(-0.78) * 2.38, ssz = Math.cos(-0.78) * 2.38;
  stumpSeat.position.set(ssx, terrainH(ssx, ssz) + 0.27, ssz);
  stumpSeat.castShadow = true; stumpSeat.receiveShadow = true;
  scene.add(stumpSeat);
}

{
  const g = new THREE.Group();
  const logGeo = new THREE.CylinderGeometry(0.15, 0.16, 1.22, 6);
  const rows = [[-0.33, 0.17], [0, 0.17], [0.33, 0.17], [-0.165, 0.44], [0.165, 0.44], [0, 0.7]];
  rows.forEach(([x, y], i) => {
    const m = new THREE.Mesh(logGeo, i % 2 ? [WOOD, CUT_WOOD, CUT_WOOD] : [WOOD_DARK, CUT_WOOD, CUT_WOOD]);
    m.position.set(x, y, rand(-0.05, 0.05));
    m.rotation.x = Math.PI / 2;
    m.rotation.z = rand(-0.04, 0.04);
    g.add(m);
  });
  [-0.56, 0.56].forEach((x) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 5), WOOD_DARK);
    post.position.set(x, 0.5, 0);
    g.add(post);
  });
  g.position.set(-3.55, terrainH(-3.55, 2.55), 2.55);
  g.rotation.y = 0.55;
  setShadows(g);
  scene.add(g);
}

{
  const g = new THREE.Group();
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.45, 0.62, 7), [WOOD_DARK, CUT_WOOD, CUT_WOOD]);
  stump.position.y = 0.31;
  g.add(stump);
  const axe = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.98, 5), WOOD_LIGHT);
  handle.position.y = 0.52;
  axe.add(handle);
  const bladeMat = M(0xb8bcc2, { roughness: 0.42, metalness: 0.65 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.055), bladeMat);
  blade.position.set(0.13, 0.08, 0);
  axe.add(blade);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.1), bladeMat);
  head.position.set(0, 0.08, 0);
  axe.add(head);
  axe.position.set(0.06, 0.6, 0.02);
  axe.rotation.set(0.18, 0.25, -0.55);
  g.add(axe);
  g.position.set(-4.55, terrainH(-4.55, 1.85), 1.85);
  setShadows(g);
  scene.add(g);
}

{
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 2.2, 6), WOOD);
  pole.position.y = 1.1;
  g.add(pole);
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.52, -0.16); arrowShape.lineTo(0.32, -0.16); arrowShape.lineTo(0.62, 0); arrowShape.lineTo(0.32, 0.16); arrowShape.lineTo(-0.52, 0.16); arrowShape.closePath();
  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.07, bevelEnabled: false });
  const a1 = new THREE.Mesh(arrowGeo, M(0xc2603e, { roughness: 0.9 }));
  a1.position.set(0.08, 1.72, 0.09);
  g.add(a1);
  const a2 = new THREE.Mesh(arrowGeo, M(0xecd9b2, { roughness: 0.9 }));
  a2.position.set(-0.08, 1.34, 0.1);
  a2.scale.set(-0.84, 0.86, 1);
  g.add(a2);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 6), WOOD_DARK);
  cap.position.y = 2.28;
  g.add(cap);
  g.position.set(SIGN.x, terrainH(SIGN.x, SIGN.z), SIGN.z);
  g.rotation.y = -0.3;
  setShadows(g);
  scene.add(g);
}

{
  const g = new THREE.Group();
  const bagMat = M(0x76854a, { roughness: 0.9 });
  const bagDark = M(0x5f6e3b, { roughness: 0.9 });
  const main = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.32), bagMat);
  main.position.y = 0.38;
  g.add(main);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.36), bagDark);
  flap.position.set(0, 0.68, 0.02);
  g.add(flap);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.1), bagDark);
  pocket.position.set(0, 0.32, 0.2);
  g.add(pocket);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.64, 6), M(0xd49a5a, { roughness: 0.9 }));
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 0.92, 0.0);
  g.add(roll);
  [-0.17, 0.17].forEach((x) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.6, 0.34), M(0x4a392c, { roughness: 0.95 }));
    strap.position.set(x, 0.45, 0.0);
    g.add(strap);
  });
  g.position.set(-2.55, terrainH(-2.55, -1.85), -1.85);
  g.rotation.y = 0.75;
  setShadows(g);
  scene.add(g);
}

/* ---------- Pond dock, boat, reeds ---------- */
const POND_U = new THREE.Vector2((0 - POND.x), (0 - POND.z)).normalize();
let dockLampMat, dockLampHalo, boatGroup;
{
  const mid = new THREE.Vector2(POND.x + POND_U.x * 4.05, POND.z + POND_U.y * 4.05);
  const g = new THREE.Group();
  g.position.set(mid.x, WATER_Y + 0.48, mid.y);
  g.rotation.y = Math.atan2(POND_U.x, POND_U.y);
  const plankMats = [M(0x9c6b44, { roughness: 0.92 }), M(0x8f603c, { roughness: 0.92 }), M(0xa5764d, { roughness: 0.92 })];
  for (let i = 0; i < 7; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.075, 0.33), plankMats[i % 3]);
    plank.position.set(rand(-0.03, 0.03), 0, -1.35 + i * 0.45);
    plank.rotation.y = rand(-0.035, 0.035);
    g.add(plank);
  }
  [-0.42, 0.42].forEach((x) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 3.05), WOOD_DARK);
    beam.position.set(x, -0.1, 0);
    g.add(beam);
  });
  [[-0.5, -1.32], [0.5, -1.32], [-0.5, 1.32], [0.5, 1.32]].forEach(([x, z]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 1.85, 6), WOOD_DARK);
    post.position.set(x, -0.82, z);
    g.add(post);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 6), CUT_WOOD);
    cap.position.set(x, 0.12, z);
    g.add(cap);
  });
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.9, 5), WOOD);
  lampPost.position.set(0.52, 0.45, -1.32);
  g.add(lampPost);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.055), WOOD);
  arm.position.set(0.38, 0.88, -1.32);
  g.add(arm);
  dockLampMat = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: C('#ffb354'), emissiveIntensity: 0.4, roughness: 0.45, flatShading: true });
  const lampCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), dockLampMat);
  lampCore.position.set(0.25, 0.76, -1.32);
  g.add(lampCore);
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 6), IRON);
  cage.position.set(0.25, 0.88, -1.32);
  g.add(cage);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 4), IRON);
  chain.position.set(0.25, 0.9, -1.32);
  g.add(chain);
  dockLampHalo = addSprite(TEX_WARM, 0xffc472, 0, 1.4);
  dockLampHalo.position.set(0.25, 0.76, -1.32);
  g.add(dockLampHalo);
  setShadows(g);
  scene.add(g);
}

{
  const perp = new THREE.Vector2(-POND_U.y, POND_U.x);
  const bx = POND.x + POND_U.x * 2.05 + perp.x * 1.12;
  const bz = POND.z + POND_U.y * 2.05 + perp.y * 1.12;
  const g = new THREE.Group();
  const stations = [[-1.08, 0.2], [-0.56, 0.4], [0.34, 0.38], [1.08, 0.045]];
  const ys = [0.34, 0.0, -0.13];
  const positions = [];
  const cols = [];
  const cOuter = C('#8b5a3a'), cInner = C('#a06c46'), cBottom = C('#74492f');
  const tri = (a, b, c, col) => { positions.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) cols.push(col.r, col.g, col.b); };
  for (let i = 0; i < stations.length - 1; i++) {
    const [z0, w0] = stations[i], [z1, w1] = stations[i + 1];
    for (const sgn of [-1, 1]) {
      const r0 = [sgn * w0, ys[0], z0], r1 = [sgn * w1, ys[0], z1];
      const ch0 = [sgn * w0 * 0.7, ys[1], z0], ch1 = [sgn * w1 * 0.7, ys[1], z1];
      const k0 = [0, ys[2], z0], k1 = [0, ys[2], z1];
      if (sgn > 0) { tri(r0, ch0, ch1, cOuter); tri(r0, ch1, r1, cOuter); tri(ch0, k0, k1, cBottom); tri(ch0, k1, ch1, cBottom); }
      else { tri(r0, ch1, ch0, cInner); tri(r0, r1, ch1, cInner); tri(ch0, k1, k0, cBottom); tri(ch0, ch1, k1, cBottom); }
    }
  }
  const [zs, ws] = stations[0];
  tri([-ws, ys[0], zs], [ws, ys[0], zs], [ws * 0.7, ys[1], zs], cOuter);
  tri([-ws, ys[0], zs], [ws * 0.7, ys[1], zs], [-ws * 0.7, ys[1], zs], cOuter);
  tri([-ws * 0.7, ys[1], zs], [ws * 0.7, ys[1], zs], [0, ys[2], zs], cOuter);
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, flatShading: true, side: THREE.DoubleSide }));
  g.add(hull);
  [[-0.34, 0.78], [0.3, 0.72]].forEach(([z, w]) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.24), WOOD_LIGHT);
    bench.position.set(0, 0.19, z);
    g.add(bench);
  });
  const paddle = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.5, 5), WOOD_LIGHT);
  shaft.rotation.z = Math.PI / 2;
  paddle.add(shaft);
  const bladeP = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.17), WOOD_LIGHT);
  bladeP.position.set(0.85, 0, 0);
  paddle.add(bladeP);
  paddle.position.set(-0.05, 0.28, -0.02);
  paddle.rotation.y = 0.62;
  g.add(paddle);
  g.position.set(bx, WATER_Y + 0.06, bz);
  g.rotation.y = Math.atan2(POND_U.x, POND_U.y) + 0.12;
  setShadows(g);
  scene.add(g);
  boatGroup = g;
  g.userData.baseY = WATER_Y + 0.06;
  g.userData.baseYaw = g.rotation.y;
}

{
  const stemMat = M(0x5f8f4f, { roughness: 0.92 });
  const tipMat = M(0x6e4a32, { roughness: 0.95 });
  const stems = [], tips = [];
  let tries = 0;
  while (stems.length < 26 && tries++ < 200) {
    const a = rand(0, Math.PI * 2);
    const dirToCamp = Math.atan2(POND_U.y, POND_U.x);
    let da = Math.atan2(Math.sin(a - dirToCamp), Math.cos(a - dirToCamp));
    if (Math.abs(da) < 0.45) continue;
    const rr = POND.r * rand(0.86, 1.06);
    const x = POND.x + Math.cos(a) * rr, z = POND.z + Math.sin(a) * rr;
    if (terrainH(x, z) > 0.35) continue;
    const h = rand(0.75, 1.35);
    const yBase = Math.max(terrainH(x, z), WATER_Y) - 0.06;
    stems.push({ x, y: yBase + h * 0.5, z, h, tiltX: rand(-0.1, 0.1), tiltZ: rand(-0.1, 0.1) });
    if (rand() < 0.68) tips.push({ x: x + rand(-0.03, 0.03), y: yBase + h * 0.9, z: z + rand(-0.03, 0.03), h });
  }
  const stemIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.032, 1, 4), stemMat, stems.length);
  const tipIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 5), tipMat, tips.length);
  stemIM.frustumCulled = false; tipIM.frustumCulled = false;
  stems.forEach((s, i) => {
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(s.tiltX, 0, s.tiltZ);
    _dummy.scale.set(1, s.h, 1);
    _dummy.updateMatrix();
    stemIM.setMatrixAt(i, _dummy.matrix);
  });
  tips.forEach((s, i) => {
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(0, rand(0, 3), rand(-0.1, 0.1));
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    tipIM.setMatrixAt(i, _dummy.matrix);
  });
  stemIM.instanceMatrix.needsUpdate = true; tipIM.instanceMatrix.needsUpdate = true;
  scene.add(stemIM); scene.add(tipIM);
}

/* ---------- Tents ---------- */
function buildTentGeometry({ W = 4.2, L = 4.8, H = 2.55, doorW = 1.32, canvas, accent, dark, floor }) {
  const halfW = W / 2, halfL = L / 2, dw = doorW / 2;
  const doorTop = H * (1 - dw / halfW);
  const positions = [], colors = [];
  const addTri = (a, b, c, colHex) => {
    const col = colHex.isColor ? colHex : C(colHex);
    positions.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b);
  };
  const addQuad = (a, b, c, d, col1, col2) => { addTri(a, b, c, col1); addTri(a, c, d, col2 || col1); };
  const P = (sgn, s, z) => [sgn * halfW * s, H * (1 - s), z];
  for (const sgn of [-1, 1]) {
    for (const [z0, z1] of [[-halfL, 0], [0, halfL]]) {
      addQuad(P(sgn, 0, z0), P(sgn, 0, z1), P(sgn, 0.78, z1), P(sgn, 0.78, z0), canvas[0], canvas[1]);
      addQuad(P(sgn, 0.78, z0), P(sgn, 0.78, z1), P(sgn, 1, z1), P(sgn, 1, z0), accent[0], accent[1]);
    }
  }
  addTri([-halfW, 0, -halfL], [halfW, 0, -halfL], [0, H, -halfL], dark[0]);
  addQuad([-halfW, 0.02, halfL], [-dw, 0, halfL], [-dw, doorTop, halfL], [0, H, halfL], accent[0], accent[2]);
  addQuad([dw, 0, halfL], [halfW, 0.02, halfL], [0, H, halfL], [dw, doorTop, halfL], accent[0], accent[2]);
  const inset = 0.1;
  addQuad([-halfW + inset, 0.045, -halfL + inset], [halfW - inset, 0.045, -halfL + inset], [halfW - inset, 0.045, halfL - inset], [-halfW + inset, 0.045, halfL - inset], floor[0], floor[1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return { geo, doorTop, halfW, halfL };
}

const tents = [];
function buildTent(pad, palette) {
  const W = 4.2, L = 4.8, H = 2.55, doorW = 1.32;
  const { geo, doorTop, halfW, halfL } = buildTentGeometry({ W, L, H, doorW, ...palette });
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.0, flatShading: true, side: THREE.DoubleSide });
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = true; body.receiveShadow = false;
  g.add(body);

  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, L + 0.6, 5), WOOD);
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, H + 0.035, 0);
  g.add(ridge);
  const apexF = new THREE.Vector3(0, H + 0.11, halfL + 0.36);
  const apexB = new THREE.Vector3(0, H + 0.11, -halfL - 0.3);
  [-1, 1].forEach((sgn) => {
    g.add(poleBetween(apexF, new THREE.Vector3(sgn * (halfW + 0.34), 0, halfL + 0.14), 0.045, WOOD_DARK, 5));
    g.add(poleBetween(apexB, new THREE.Vector3(sgn * (halfW + 0.3), 0, -halfL - 0.1), 0.045, WOOD_DARK, 5));
    const pegF = new THREE.Vector3(sgn * 0.55, 0, halfL + 1.55);
    const pegB = new THREE.Vector3(sgn * 0.5, 0, -halfL - 1.45);
    g.add(poleBetween(new THREE.Vector3(sgn * 0.06, H - 0.02, halfL + 0.05), pegF, 0.013, WOOD_DARK, 4));
    g.add(poleBetween(new THREE.Vector3(sgn * 0.06, H - 0.02, -halfL - 0.05), pegB, 0.013, WOOD_DARK, 4));
    [pegF, pegB].forEach((p) => {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.36, 5), WOOD_LIGHT);
      peg.position.copy(p).setY(0.11);
      peg.rotation.set(sgn * 0.35, 0, sgn * 0.3);
      g.add(peg);
    });
  });

  const flapMat = M(palette.accentHex, { roughness: 0.92 });
  const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, doorTop + 0.1, 6), flapMat);
  flap.position.set(-doorW / 2 - 0.03, (doorTop + 0.1) / 2, halfL + 0.085);
  g.add(flap);
  const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.13, 6), M(0x5a4332, { roughness: 0.95 }));
  tie.position.set(-doorW / 2 - 0.03, doorTop * 0.42, halfL + 0.085);
  g.add(tie);

  const matMat = M(0x8a7358, { roughness: 0.95 });
  const doorMat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.035, 0.52), matMat);
  doorMat.position.set(0, 0.04, halfL + 0.42);
  doorMat.receiveShadow = true;
  g.add(doorMat);

  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.13, 2.12), M(0x3d6e72, { roughness: 0.9 }));
  bag.position.set(0.47, 0.12, -0.42);
  g.add(bag);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.42), M(0xc2603e, { roughness: 0.9 }));
  blanket.position.set(0.47, 0.196, -0.12);
  g.add(blanket);
  const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.38, 6), M(0xf0e3c8, { roughness: 0.92 }));
  pillow.rotation.z = Math.PI / 2;
  pillow.position.set(0.47, 0.21, -1.2);
  g.add(pillow);

  const coreMat = new THREE.MeshStandardMaterial({ color: 0xffe3b0, emissive: C('#ffb04a'), emissiveIntensity: 1.2, roughness: 0.45, flatShading: true });
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.55, 4), IRON);
  cord.position.set(0, H - 0.32, 0.52);
  g.add(cord);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), coreMat);
  lantern.position.set(0, H - 0.68, 0.52);
  g.add(lantern);

  const innerMat = new THREE.MeshBasicMaterial({ color: 0xffa94f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(doorW * 2.3, doorTop * 0.86), innerMat);
  inner.position.set(0, doorTop * 0.47, -halfL + 0.06);
  inner.renderOrder = 3;
  g.add(inner);

  const doorGlowMat = new THREE.SpriteMaterial({ map: TEX_WARM, color: 0xffb35c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const doorGlow = new THREE.Sprite(doorGlowMat);
  doorGlow.scale.set(2.1, 1.7, 1);
  doorGlow.position.set(0, doorTop * 0.46, halfL + 0.22);
  g.add(doorGlow);

  g.position.set(pad.x, pad.h - 0.01, pad.z);
  g.rotation.y = pad.yaw;
  g.scale.setScalar(pad.scale);
  g.updateMatrixWorld(true);
  scene.add(g);

  let light = null;
  if (pad.main) {
    light = new THREE.PointLight(0xffb468, 3, 9, 2);
    light.position.set(0, 1.32, 0.55);
    g.add(light);
  }
  const rec = { group: g, coreMat, innerMat, doorGlowMat, light, halfL, H, doorTop, main: pad.main };
  tents.push(rec);
  return rec;
}
const mainTent = buildTent(PADS[0], {
  canvas: ['#efe3c9', '#e7d9bc', '#f2e8d3'], accent: ['#c2603e', '#b85535', '#cc6d48'], dark: ['#d5c4a4', '#cdbb9b'], floor: ['#6a4d37', '#5f4430'], accentHex: 0xcf6e49,
});
const secondTent = buildTent(PADS[1], {
  canvas: ['#5f9488', '#578a7f', '#689f92'], accent: ['#e9dcc2', '#e1d1b4', '#efe4cd'], dark: ['#4d7d73', '#47736a'], floor: ['#5c4331', '#523b2b'], accentHex: 0xe6d5b6,
});

/* ---------- String lights + lantern pole ---------- */
const bulbs = [];
let lanternLight, lanternCoreMat, lanternHaloMat, poleTop;
{
  const anchorA = mainTent.group.localToWorld(new THREE.Vector3(0, mainTent.H + 0.12, mainTent.halfL + 0.1));
  const poleX = POLE.x, poleZ = POLE.z;
  const poleBaseY = terrainH(poleX, poleZ);
  poleTop = new THREE.Vector3(poleX, poleBaseY + 2.78, poleZ);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 2.86, 6), WOOD);
  pole.position.set(poleX, poleBaseY + 1.43, poleZ);
  pole.castShadow = true;
  scene.add(pole);
  const armDir = new THREE.Vector2(-poleX, -poleZ).normalize();
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), WOOD_DARK);
  arm.position.set(poleX + armDir.x * 0.28, poleBaseY + 2.55, poleZ + armDir.y * 0.28);
  arm.rotation.y = -Math.atan2(armDir.y, armDir.x);
  arm.castShadow = true;
  scene.add(arm);
  const lx = poleX + armDir.x * 0.5, ly = poleBaseY + 2.38, lz = poleZ + armDir.y * 0.5;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 4), IRON);
  chain.position.set(lx, ly + 0.12, lz);
  scene.add(chain);
  lanternCoreMat = new THREE.MeshStandardMaterial({ color: 0xffe4ae, emissive: C('#ffb450'), emissiveIntensity: 1.2, roughness: 0.4, flatShading: true });
  const lBody = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.3, 6), lanternCoreMat);
  lBody.position.set(lx, ly - 0.06, lz);
  scene.add(lBody);
  const lTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), IRON);
  lTop.position.set(lx, ly + 0.14, lz);
  scene.add(lTop);
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 6), IRON);
  lBase.position.set(lx, ly - 0.235, lz);
  scene.add(lBase);
  lanternHaloMat = new THREE.SpriteMaterial({ map: TEX_WARM, color: 0xffc271, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const halo = new THREE.Sprite(lanternHaloMat);
  halo.scale.setScalar(1.7);
  halo.position.set(lx, ly - 0.05, lz);
  scene.add(halo);
  lanternLight = new THREE.PointLight(0xffbd70, 2, 11, 2);
  lanternLight.position.set(lx, ly - 0.05, lz);
  scene.add(lanternLight);

  const cordPts = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const p = new THREE.Vector3().lerpVectors(anchorA, poleTop, u);
    p.y -= 4 * 0.62 * u * (1 - u);
    cordPts.push(p);
  }
  const cordGeo = new THREE.BufferGeometry().setFromPoints(cordPts);
  const cord = new THREE.Line(cordGeo, new THREE.LineBasicMaterial({ color: 0x3a2e26 }));
  scene.add(cord);

  const bulbCols = ['#ffd489', '#ffb95d', '#fff0c4', '#ffcf7d', '#ffc46b'];
  const bulbGeo = new THREE.OctahedronGeometry(0.088, 0);
  const count = 12;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const p = new THREE.Vector3().lerpVectors(anchorA, poleTop, u);
    p.y -= 4 * 0.62 * u * (1 - u) + 0.09;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffe8c0, emissive: C(bulbCols[i % bulbCols.length]), emissiveIntensity: 0.5, roughness: 0.4, flatShading: true });
    const mesh = new THREE.Mesh(bulbGeo, mat);
    mesh.position.copy(p);
    mesh.scale.set(0.85, 1.25, 0.85);
    scene.add(mesh);
    const haloMat = new THREE.SpriteMaterial({ map: TEX_WARM, color: C(bulbCols[i % bulbCols.length]), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(0.8);
    halo.position.copy(p);
    scene.add(halo);
    bulbs.push({ mat, haloMat, mesh, phase: i * 1.37 + 0.4, speed: 1.35 + (i % 4) * 0.28 });
  }
}

/* ---------- Campfire ---------- */
let fireLight, flameGroup, fireGlowMat, groundGlowMat, charMat, emberChunkMat, emberMesh, smokeMesh, smokeMat;
const flames = [];
const embers = [];
const smokePuffs = [];
let emberAcc = 0, smokeAcc = 0;
{
  const fireBase = new THREE.Group();
  fireBase.position.set(0, FIRE_Y, 0);
  scene.add(fireBase);

  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.98, 10), M(0x37322e, { roughness: 1 }));
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.045;
  ash.receiveShadow = true;
  fireBase.add(ash);

  charMat = new THREE.MeshStandardMaterial({ color: 0x3f2c22, roughness: 0.95, emissive: C('#ff4d12'), emissiveIntensity: 1, flatShading: true });
  const logGeo = new THREE.CylinderGeometry(0.11, 0.135, 1.28, 6);
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(logGeo, charMat);
    const a = i * 0.82 + 0.3;
    log.rotation.set(0, a, Math.PI / 2 + (i % 2 ? 0.16 : -0.14));
    log.position.set(0, 0.2 + (i % 2) * 0.06, 0);
    log.castShadow = true;
    fireBase.add(log);
  }
  for (let i = 0; i < 2; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.74, 5), charMat);
    log.rotation.set(0, 1.1 + i * 1.3, Math.PI / 2 + 0.45);
    log.position.set(0, 0.33 + i * 0.07, 0);
    log.castShadow = true;
    fireBase.add(log);
  }

  emberChunkMat = new THREE.MeshStandardMaterial({ color: 0x5a2a16, roughness: 0.9, emissive: C('#ff6a1f'), emissiveIntensity: 1.8, flatShading: true });
  const chunkGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const chunkPos = [[0.16, 0.1, 0.12], [-0.2, 0.1, 0.05], [0.02, 0.1, -0.22], [-0.1, 0.11, 0.2], [0.22, 0.1, -0.12]];
  chunkPos.forEach(([x, y, z], i) => {
    const m = new THREE.Mesh(chunkGeo, emberChunkMat);
    m.position.set(x, y, z);
    m.scale.setScalar(0.8 + (i % 3) * 0.22);
    m.rotation.set(i, i * 2.1, i * 0.7);
    fireBase.add(m);
  });

  flameGroup = new THREE.Group();
  flameGroup.position.y = 0.16;
  fireBase.add(flameGroup);
  const flameDefs = [
    { r: 0.34, h: 1.24, seg: 6, color: 0xff6a16, op: 0.82, ox: 0, oz: 0, speed: 8.4, phase: 0.2 },
    { r: 0.255, h: 1.0, seg: 5, color: 0xff9d24, op: 0.9, ox: 0.05, oz: 0.03, speed: 10.3, phase: 1.5 },
    { r: 0.175, h: 0.76, seg: 5, color: 0xffd35c, op: 0.95, ox: -0.04, oz: -0.02, speed: 12.2, phase: 2.7 },
    { r: 0.1, h: 0.5, seg: 4, color: 0xfff3c8, op: 1.0, ox: 0.015, oz: 0.01, speed: 14.6, phase: 3.6 },
    { r: 0.15, h: 0.66, seg: 4, color: 0xffb23a, op: 0.82, ox: -0.13, oz: 0.09, speed: 11.1, phase: 4.4 },
  ];
  flameDefs.forEach((d) => {
    const mat = new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: d.op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(1, 1, d.seg, 1), mat);
    mesh.renderOrder = 4;
    flameGroup.add(mesh);
    flames.push({ mesh, mat, ...d, baseOpacity: d.op });
  });

  fireGlowMat = new THREE.SpriteMaterial({ map: TEX_FIRE, color: 0xffa24a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const glow = new THREE.Sprite(fireGlowMat);
  glow.scale.setScalar(5.6);
  glow.position.set(0, 0.95, 0);
  fireBase.add(glow);

  groundGlowMat = new THREE.MeshBasicMaterial({ map: TEX_FIRE, color: 0xff8f4a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, fog: false });
  const decal = new THREE.Mesh(new THREE.CircleGeometry(3.3, 28), groundGlowMat);
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.135;
  decal.renderOrder = 2;
  fireBase.add(decal);

  fireLight = new THREE.PointLight(0xff8a3d, 0, 28, 1.9);
  fireLight.position.set(0, 1.25, 0);
  fireBase.add(fireLight);

  const apex = new THREE.Vector3(0, 2.18, 0);
  const legAngles = [0.55, 2.55, 4.6];
  legAngles.forEach((a) => {
    const foot = new THREE.Vector3(Math.cos(a) * 1.12, 0.03, Math.sin(a) * 1.12);
    fireBase.add(poleBetween(apex, foot, 0.038, WOOD_DARK, 5));
  });
  const potGroup = new THREE.Group();
  potGroup.position.copy(apex);
  const chainPot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.52, 4), IRON);
  chainPot.position.y = -0.26;
  potGroup.add(chainPot);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.27, 7), IRON);
  pot.position.y = -0.66;
  pot.castShadow = true;
  potGroup.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.025, 4, 7), IRON);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.525;
  potGroup.add(rim);
  fireBase.add(potGroup);
  potGroup.userData.sway = true;

  scene.userData.potGroup = potGroup;

  emberMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), 64);
  emberMesh.frustumCulled = false;
  emberMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(emberMesh);
  for (let i = 0; i < 64; i++) {
    embers.push({ life: 0, maxLife: 1, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, spin: 0, shade: 0 });
    emberMesh.setMatrixAt(i, _m1.makeScale(0, 0, 0));
    emberMesh.setColorAt(i, _c1.set(0xffb347));
  }
  emberMesh.instanceMatrix.needsUpdate = true;
  emberMesh.instanceColor.needsUpdate = true;

  smokeMat = new THREE.MeshBasicMaterial({ color: 0xe4e0d6, transparent: true, opacity: 0.4, depthWrite: false, fog: true });
  smokeMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), smokeMat, 26);
  smokeMesh.frustumCulled = false;
  smokeMesh.renderOrder = 3;
  smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(smokeMesh);
  for (let i = 0; i < 26; i++) {
    smokePuffs.push({ life: 0, maxLife: 1, age: 0, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, size: 0.3, rotX: 0, rotY: 0, rotZ: 0, spin: 0 });
    smokeMesh.setMatrixAt(i, _m1.makeScale(0, 0, 0));
  }
  smokeMesh.instanceMatrix.needsUpdate = true;
}
const fireBaseGroup = fireLight.parent;

function spawnEmber() {
  for (let i = 0; i < embers.length; i++) {
    const e = embers[i];
    if (e.life > 0) continue;
    e.life = e.maxLife = rand(0.9, 1.9);
    e.x = rand(-0.24, 0.24); e.y = rand(0.35, 0.65); e.z = rand(-0.24, 0.24);
    e.vx = rand(-0.18, 0.18); e.vy = rand(1.15, 2.3); e.vz = rand(-0.18, 0.18);
    e.size = rand(0.07, 0.16);
    e.spin = rand(-6, 6);
    e.shade = rand();
    return;
  }
}
function spawnSmoke() {
  for (let i = 0; i < smokePuffs.length; i++) {
    const s = smokePuffs[i];
    if (s.life > 0) continue;
    s.life = s.maxLife = rand(3.2, 4.4);
    s.age = 0;
    s.x = rand(-0.14, 0.14); s.y = rand(1.05, 1.35); s.z = rand(-0.14, 0.14);
    s.vx = rand(-0.08, 0.08); s.vy = rand(0.55, 0.85); s.vz = rand(-0.08, 0.08);
    s.size = rand(0.62, 0.92);
    s.rotX = rand(0, 3); s.rotY = rand(0, 3); s.rotZ = rand(0, 3);
    s.spin = rand(-0.35, 0.35);
    return;
  }
}

/* ---------- Fireflies & butterflies ---------- */
const fireflies = [];
let fireflyMat, fireflyGeo;
{
  const N = 72;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    let x, z;
    if (i < 30) {
      const a = rand(0, Math.PI * 2), r = POND.r * rand(0.75, 1.55);
      x = POND.x + Math.cos(a) * r; z = POND.z + Math.sin(a) * r;
    } else if (i < 56) {
      const a = rand(0, Math.PI * 2), r = rand(5.2, 10.5);
      x = Math.sin(a) * r; z = Math.cos(a) * r;
    } else {
      x = rand(-13, 13); z = rand(-13, 2);
    }
    const gy = Math.max(terrainH(x, z), WATER_Y) + rand(0.45, 1.45);
    fireflies.push({ hx: x, hz: z, hy: gy, rx: rand(0.5, 1.5), rz: rand(0.5, 1.5), ry: rand(0.15, 0.4), speed: rand(0.25, 0.6), phase: rand(0, 6.28), blink: rand(0, 6.28), blinkSpeed: rand(1.1, 2.6) });
    pos[i * 3] = x; pos[i * 3 + 1] = gy; pos[i * 3 + 2] = z;
  }
  fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  fireflyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  fireflyMat = new THREE.PointsMaterial({ size: 0.42, map: TEX_FLY, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false, toneMapped: false });
  const pts = new THREE.Points(fireflyGeo, fireflyMat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  scene.add(pts);
}

const butterflies = [];
const butterflyMats = [];
{
  const cols = [0xffe28a, 0xffc7d8, 0xf7f1dc, 0xffd0a0, 0xc9d7ff];
  const sites = [[-3.8, 4.8, 1.9], [3.6, 7.2, 1.7], [-6.2, 6.2, 2.1], [2.4, -5.2, 1.8], [7.4, 2.4, 1.6], [-1.8, 8.4, 1.5]];
  const wingGeo = new THREE.CircleGeometry(0.17, 3);
  sites.forEach(([sx, sz, rad], i) => {
    const mat = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide, transparent: true, opacity: 1, toneMapped: false, fog: false });
    butterflyMats.push(mat);
    const g = new THREE.Group();
    const wingL = new THREE.Group();
    const mgl = new THREE.Mesh(wingGeo, mat); mgl.rotation.x = -Math.PI / 2; mgl.position.x = -0.14; wingL.add(mgl);
    const wingR = new THREE.Group();
    const mgr = new THREE.Mesh(wingGeo, mat); mgr.rotation.x = -Math.PI / 2; mgr.rotation.z = Math.PI; mgr.position.x = 0.14; wingR.add(mgr);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.26, 4), M(0x3e352c));
    body.rotation.x = Math.PI / 2;
    g.add(wingL, wingR, body);
    g.userData = { wingL, wingR, sx, sz, rad, speed: rand(0.35, 0.62), phase: rand(0, 6.28), flap: rand(14, 19), dir: i % 2 ? 1 : -1 };
    g.scale.setScalar(rand(0.85, 1.15));
    scene.add(g);
    butterflies.push(g);
  });
}

/* ---------- UI & state control ---------- */
const dayBtns = [...document.querySelectorAll('#daySeg button')];
const fireBtn = $('fireBtn'), fireLabel = $('fireLabel'), orbitBtn = $('orbitBtn'), orbitLabel = $('orbitLabel');
const statusText = $('statusText');

function syncUI() {
  dayBtns.forEach((b) => {
    const on = (b.dataset.day === '1') === (state.nightGoal === 0);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  fireBtn.classList.toggle('on', state.fireGoal === 1);
  fireBtn.setAttribute('aria-pressed', state.fireGoal === 1 ? 'true' : 'false');
  fireLabel.textContent = state.fireGoal === 1 ? '燃烧中' : '已熄灭';
  orbitBtn.classList.toggle('on', state.autoRotate);
  orbitBtn.setAttribute('aria-pressed', state.autoRotate ? 'true' : 'false');
  orbitLabel.textContent = state.autoRotate ? '自动环绕 · 开' : '自动环绕 · 关';
  statusText.textContent = `${state.nightGoal === 0 ? '白天' : '夜晚'} · ${state.fireGoal === 1 ? '篝火燃烧中' : '篝火已熄灭'}`;
  app.classList.toggle('night', state.nightGoal === 1);
  app.classList.toggle('fire-off', state.fireGoal === 0);
}

function setDay(day, instant = false) {
  state.nightGoal = day ? 0 : 1;
  if (instant) { state.nightT = state.nightGoal; state.nightMix = state.nightT; }
  syncUI();
}
function setFire(on, instant = false) {
  state.fireGoal = on ? 1 : 0;
  if (instant) { state.fireProg = state.fireGoal; state.fireEase = state.fireProg; }
  syncUI();
}
function setAutoRotate(on) {
  state.autoRotate = !!on;
  controls.autoRotate = state.autoRotate;
  syncUI();
}
const toggleDay = () => setDay(state.nightGoal === 1);
const toggleFire = () => setFire(state.fireGoal === 0);

dayBtns.forEach((b) => b.addEventListener('click', () => setDay(b.dataset.day === '1')));
fireBtn.addEventListener('click', toggleFire);
orbitBtn.addEventListener('click', () => setAutoRotate(!state.autoRotate));
controls.addEventListener('start', () => { if (state.autoRotate) setAutoRotate(false); });
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'n') toggleDay();
  else if (k === 'f') toggleFire();
  else if (k === 'a') setAutoRotate(!state.autoRotate);
});
canvas.addEventListener('pointerdown', () => canvas.classList.add('dragging'));
window.addEventListener('pointerup', () => canvas.classList.remove('dragging'));
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
canvas.addEventListener('webglcontextrestored', () => window.location.reload());
syncUI();

/* ---------- Resize & quality ---------- */
function applySize() {
  const w = window.innerWidth, h = window.innerHeight;
  const budget = 2.4e6;
  const pr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(budget / Math.max(1, w * h))) * state.quality;
  state.dpr = Math.round(pr * 100) / 100;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  const aspect = w / Math.max(1, h);
  camera.aspect = aspect;
  if (Math.abs(camera.fov - lastAutoFov) < 0.01) {
    camera.fov = aspect < 1 ? clamp(44 + (1 - aspect) * 36, 44, 62) : 44;
    lastAutoFov = camera.fov;
  }
  controls.maxDistance = aspect < 0.75 ? 52 : 44;
  camera.updateProjectionMatrix();
}
let lastAutoFov = camera.fov;
window.addEventListener('resize', applySize);
applySize();

/* ---------- Animation loop ---------- */
const NIGHT_TOP = C('#050a1f'), NIGHT_MID = C('#0e1c44'), NIGHT_BOT = C('#22345f'), NIGHT_FOG = C('#152446');
const DAY_TOP = C('#4b8ede'), DAY_MID = C('#9dd3f2'), DAY_BOT = C('#f5e7cf'), DAY_FOG = C('#cfe4ea');
const NIGHT_HEMI_SKY = C('#364a84'), NIGHT_HEMI_GND = C('#1c2234'), DAY_HEMI_SKY = C('#d8ecff'), DAY_HEMI_GND = C('#907757');
const NIGHT_KEY = C('#9fb9ff'), DAY_KEY = C('#fff0d2');
const NIGHT_CLOUD = C('#7b8cba'), DAY_CLOUD = C('#ffffff');
const NIGHT_SMOKE = C('#93a1bd'), DAY_SMOKE = C('#e4e0d6');
const NIGHT_CLOUD_EMISSIVE = C('#3d4f86');
const EMBER_COLS = [C('#ffb347'), C('#ff8a2a'), C('#ffd977'), C('#ff6a1f')];
const FLY_BASE = C('#d8ff82');
const CHAR_OFF = C('#3f2c22'), CHAR_ON = C('#3a2218');

function updateVisuals(dt, now) {
  const time = clock.time;
  const n = state.nightMix;
  const d = 1 - n;
  const ease = state.fireEase;

  // Sky & fog & global light
  skyUniforms.top.value.copy(NIGHT_TOP).lerp(DAY_TOP, d);
  skyUniforms.mid.value.copy(NIGHT_MID).lerp(DAY_MID, d);
  skyUniforms.bottom.value.copy(NIGHT_BOT).lerp(DAY_BOT, d);
  scene.fog.color.copy(NIGHT_FOG).lerp(DAY_FOG, d);
  hemi.color.copy(NIGHT_HEMI_SKY).lerp(DAY_HEMI_SKY, d);
  hemi.groundColor.copy(NIGHT_HEMI_GND).lerp(DAY_HEMI_GND, d);
  hemi.intensity = lerp(0.5, 1.0, d);
  ambient.intensity = lerp(0.14, 0.18, d);
  keyLight.color.copy(NIGHT_KEY).lerp(DAY_KEY, d);
  keyLight.intensity = lerp(1.0, 2.9, d);
  _v1.copy(KEY_DIR_NIGHT).lerp(KEY_DIR_DAY, d).normalize();
  keyLight.position.copy(_v1).multiplyScalar(46);
  keyLight.target.position.set(0, 0, 0);
  keyLight.target.updateMatrixWorld();
  renderer.toneMappingExposure = lerp(0.98, 1.05, d);

  starMat.opacity = n * 0.95;
  stars.rotation.y = time * 0.004;
  stars.visible = n > 0.01;
  sunMesh.material.opacity = d;
  sunMesh.visible = d > 0.01;
  sunGlow.material.opacity = d * 0.72;
  sunGlow.visible = d > 0.01;
  sunGlow.scale.setScalar(22 + Math.sin(time * 0.5) * 1.1);
  moonMesh.material.opacity = n;
  moonMesh.visible = n > 0.01;
  moonGlow.material.opacity = n * 0.62;
  moonGlow.visible = n > 0.01;
  moonGlow.scale.setScalar(14 + Math.sin(time * 0.6) * 0.6);

  cloudMat.color.copy(NIGHT_CLOUD).lerp(DAY_CLOUD, d);
  cloudMat.emissive.copy(NIGHT_CLOUD_EMISSIVE).lerp(DAY_CLOUD, d);
  cloudMat.emissiveIntensity = lerp(0.22, 0.42, d);
  for (const c of clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 74) c.position.x = -74;
  }

  // Water
  {
    const p = waterGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const bx = waterBase[i * 3], bz = waterBase[i * 3 + 2];
      const wx = waterBase[i * 3] + POND.x, wz = waterBase[i * 3 + 2] + POND.z;
      p.setY(i, 0.032 * Math.sin(time * 1.3 + wx * 0.55 + wz * 0.42) + 0.022 * Math.sin(time * 1.9 + bx * 0.9 - bz * 0.6));
    }
    p.needsUpdate = true;
    waterGeo.computeVertexNormals();
    for (const r of ripples) {
      const p0 = (time * 0.28 + r.offset) % 1;
      r.mesh.scale.setScalar(0.45 + p0 * 2.9);
      r.mat.opacity = Math.sin(p0 * Math.PI) * (0.2 + 0.1 * d);
    }
    for (const lp of lilyPads) lp.mesh.position.y = lp.baseY + 0.022 * Math.sin(time * 1.5 + lp.phase);
    boatGroup.position.y = boatGroup.userData.baseY + 0.035 * Math.sin(time * 1.35 + 0.5);
    boatGroup.rotation.z = 0.045 * Math.sin(time * 1.1);
    boatGroup.rotation.x = 0.02 * Math.sin(time * 0.9 + 1.1);
  }

  // Fire & lights
  const f1 = Math.sin(time * 13.7) * 0.5 + Math.sin(time * 29.1 + 1.3) * 0.3 + Math.sin(time * 7.3 + 0.5) * 0.2;
  const flicker = 1 + f1 * 0.11;
  fireBaseGroup.visible = true;
  flameGroup.visible = ease > 0.008;
  flameGroup.scale.set(0.56 + 0.44 * ease, 0.1 + 0.9 * ease, 0.56 + 0.44 * ease);
  for (const f of flames) {
    const hw = 0.82 + 0.22 * Math.sin(time * f.speed + f.phase) + 0.08 * Math.sin(time * f.speed * 2.3 + 1.7);
    const rw = 1 + 0.13 * Math.sin(time * f.speed * 1.4 + f.phase * 1.6);
    const sy = f.h * hw;
    const sx = f.r * rw;
    f.mesh.scale.set(sx, sy, sx);
    f.mesh.position.set(f.ox + 0.055 * Math.sin(time * f.speed * 0.7 + f.phase), sy * 0.5, f.oz + 0.055 * Math.cos(time * f.speed * 0.6 + f.phase));
    f.mesh.rotation.y = time * 1.3 * ((f.seg % 2) ? 1 : -1) + f.phase;
    f.mat.opacity = ease * f.baseOpacity * (0.82 + 0.18 * Math.sin(time * f.speed * 1.8 + f.phase));
  }
  fireLight.intensity = ease * lerp(54, 108, n) * flicker;
  fireGlowMat.opacity = ease * (0.26 + 0.24 * n) * (0.84 + 0.16 * flicker);
  groundGlowMat.opacity = ease * (0.16 + 0.18 * n) * flicker;
  charMat.emissiveIntensity = ease * (0.55 + 0.5 * n) * (0.8 + 0.2 * flicker);
  charMat.color.copy(CHAR_OFF).lerp(CHAR_ON, ease);
  emberChunkMat.emissiveIntensity = ease * (2.2 + 1.2 * n) * (0.8 + 0.2 * flicker);
  potGroupUpdate(time);

  // String lights, lantern, tents glow
  let bulbGlowSum = 0;
  for (const b of bulbs) {
    const tw = 0.62 + 0.38 * Math.sin(time * b.speed + b.phase);
    b.mat.emissiveIntensity = 0.35 + n * 3.6 * tw + d * 0.12;
    b.haloMat.opacity = n * (0.38 + 0.5 * tw);
    b.mesh.scale.setScalar(0.85 + 0.12 * tw * n);
    bulbGlowSum += b.haloMat.opacity;
  }
  lanternCoreMat.emissiveIntensity = 0.6 + n * 3.6;
  lanternHaloMat.opacity = n * (0.72 + 0.1 * Math.sin(time * 5.3));
  lanternLight.intensity = lerp(2.0, 19, n);
  dockLampMat.emissiveIntensity = 0.35 + n * 3.2;
  dockLampHalo.material.opacity = n * (0.65 + 0.1 * Math.sin(time * 4.1 + 1.2));

  for (const t of tents) {
    const pulse = 0.9 + 0.1 * Math.sin(time * 2.1 + (t.main ? 0 : 1.4));
    t.coreMat.emissiveIntensity = 0.8 + n * 3.0 * pulse;
    t.innerMat.opacity = 0.03 + n * (t.main ? 0.34 : 0.52) * pulse;
    t.doorGlowMat.opacity = 0.03 + n * (t.main ? 0.22 : 0.3) * pulse;
    if (t.light) t.light.intensity = lerp(3.2, 15, n) * pulse;
  }
  smokeMat.color.copy(NIGHT_SMOKE).lerp(DAY_SMOKE, d);
  smokeMat.opacity = lerp(0.32, 0.42, d);

  // Embers
  emberAcc += dt * 30 * ease;
  while (emberAcc >= 1) { emberAcc -= 1; spawnEmber(); }
  let emberActive = 0;
  const windX = 0.32 + 0.12 * Math.sin(time * 0.23);
  const windZ = 0.08 + 0.05 * Math.sin(time * 0.31 + 1.0);
  for (let i = 0; i < embers.length; i++) {
    const e = embers[i];
    if (e.life > 0) {
      e.life -= dt;
      e.vy += 0.18 * dt;
      e.vx += (windX * 0.6 - e.vx) * 0.5 * dt;
      e.vz += (windZ * 0.6 - e.vz) * 0.5 * dt;
      e.x += (e.vx + Math.sin(time * 5 + i) * 0.12) * dt;
      e.y += e.vy * dt;
      e.z += (e.vz + Math.cos(time * 4.1 + i * 1.7) * 0.12) * dt;
      if (e.life <= 0) {
        _dummy.position.set(0, -50, 0); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(0, 0, 0); _dummy.updateMatrix();
        emberMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      emberActive++;
      const k = e.life / e.maxLife;
      const fade = Math.pow(clamp(k, 0, 1), 0.7);
      const sz = e.size * (0.45 + 0.55 * fade) * (0.8 + 0.2 * Math.sin(time * 18 + i * 2.1));
      _dummy.position.set(e.x + POND_U.x * 0, FIRE_Y + e.y, e.z);
      _dummy.rotation.set(time * e.spin, time * e.spin * 0.7 + i, 0);
      _dummy.scale.set(sz, sz * 1.25, sz);
      _dummy.updateMatrix();
      emberMesh.setMatrixAt(i, _dummy.matrix);
      _c1.copy(EMBER_COLS[i % EMBER_COLS.length]).multiplyScalar(0.55 + 0.55 * fade);
      emberMesh.setColorAt(i, _c1);
    }
  }
  emberMesh.instanceMatrix.needsUpdate = true;
  if (emberMesh.instanceColor) emberMesh.instanceColor.needsUpdate = true;

  // Smoke puffs
  smokeAcc += dt * 3.3 * ease;
  while (smokeAcc >= 1) { smokeAcc -= 1; spawnSmoke(); }
  let smokeActive = 0;
  for (let i = 0; i < smokePuffs.length; i++) {
    const s = smokePuffs[i];
    if (s.life <= 0) continue;
    s.age += dt;
    s.life -= dt;
    if (s.life <= 0) {
      _dummy.position.set(0, -60, 0); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(0, 0, 0); _dummy.updateMatrix();
      smokeMesh.setMatrixAt(i, _dummy.matrix);
      continue;
    }
    smokeActive++;
    const p = clamp(s.age / s.maxLife, 0, 1);
    s.vx += (windX * 1.1 - s.vx) * 0.55 * dt;
    s.vz += (windZ * 1.1 - s.vz) * 0.55 * dt;
    s.x += (s.vx + Math.sin(time * 0.9 + s.age * 1.4 + i) * 0.08) * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    s.rotY += s.spin * dt;
    const grow = 0.3 + 1.15 * Math.pow(p, 0.72);
    const shrink = 1 - smoothstep(0.74, 1.0, p);
    const sc = s.size * grow * shrink;
    _dummy.position.set(s.x, FIRE_Y + s.y, s.z);
    _dummy.rotation.set(s.rotX + p * 0.6, s.rotY, s.rotZ);
    _dummy.scale.set(sc, sc * 0.92, sc);
    _dummy.updateMatrix();
    smokeMesh.setMatrixAt(i, _dummy.matrix);
  }
  smokeMesh.instanceMatrix.needsUpdate = true;

  // Fireflies
  {
    const p = fireflyGeo.attributes.position;
    const c = fireflyGeo.attributes.color;
    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      const t = time * f.speed + f.phase;
      p.setXYZ(i, f.hx + Math.sin(t) * f.rx + Math.sin(t * 0.47 + 1.3) * f.rx * 0.4, f.hy + Math.sin(t * 1.3 + f.phase) * f.ry + 0.15 * Math.sin(t * 2.1), f.hz + Math.cos(t * 0.83) * f.rz);
      const b = clamp(0.35 + 0.65 * Math.sin(time * f.blinkSpeed + f.blink), 0, 1);
      const lum = 0.25 + b * 0.95;
      c.setXYZ(i, FLY_BASE.r * lum, FLY_BASE.g * lum, FLY_BASE.b * lum);
    }
    p.needsUpdate = true;
    c.needsUpdate = true;
    fireflyMat.opacity = n;
  }

  // Butterflies
  const showButterflies = d > 0.02;
  for (const m of butterflyMats) m.opacity = d;
  for (const b of butterflies) {
    const u = b.userData;
    const t = time * u.speed + u.phase;
    b.visible = showButterflies;
    b.position.set(u.sx + Math.cos(t) * u.rad + Math.sin(t * 2.3) * 0.35, terrainH(u.sx, u.sz) + 0.95 + Math.sin(t * 2.6) * 0.32, u.sz + Math.sin(t * 1.2) * u.rad * 0.7);
    b.rotation.y = -t * 1.2 + Math.PI / 2;
    const flap = 0.18 + Math.abs(Math.sin(time * u.flap + u.phase)) * 1.05;
    u.wingL.rotation.z = -flap;
    u.wingR.rotation.z = flap;
  }

  controls.update(dt);
  controls.autoRotate = state.autoRotate;

  return { emberActive, smokeActive, bulbGlowAvg: bulbGlowSum / bulbs.length };
}

function potGroupUpdate(time) {
  const pg = scene.userData.potGroup;
  if (!pg) return;
  pg.rotation.z = 0.04 * Math.sin(time * 1.25);
  pg.rotation.x = 0.025 * Math.sin(time * 1.05 + 0.8);
}

let lastInfo = { emberActive: 0, smokeActive: 0, bulbGlowAvg: 0 };

function animate(now) {
  requestAnimationFrame(animate);
  if (!clock.last) clock.last = now - 16.7;
  if (state.fpsCap > 0 && clock.lastRender && now - clock.lastRender < 1000 / state.fpsCap - 0.6) return;
  const realDt = (now - clock.last) / 1000;
  clock.last = now;
  clock.lastRender = now;
  const dt = clamp(realDt, 0.001, 0.05);
  clock.time += dt;

  state.nightT = moveToward(state.nightT, state.nightGoal, dt / 2.2);
  state.nightMix = easeInOut(state.nightT);
  state.fireProg = moveToward(state.fireProg, state.fireGoal, dt / (state.fireGoal > state.fireProg ? 0.9 : 1.35));
  state.fireEase = easeInOut(state.fireProg);

  lastInfo = updateVisuals(dt, now);
  renderer.render(scene, camera);
  clock.frameCount++;

  if (!state.ready) {
    state.ready = true;
    requestAnimationFrame(() => app.classList.add('ready'));
  }

  clock.fpsAcc += dt; clock.fpsCount++;
  if (clock.fpsAcc >= 0.5) {
    state.fps = clock.fpsCount / clock.fpsAcc;
    state.fpsSmooth = state.fps;
    clock.fpsAcc = 0; clock.fpsCount = 0;
    clock.perfCooldown = Math.max(0, clock.perfCooldown - 0.5);
    if (state.fps < 27 && state.quality > 0.68 && clock.perfCooldown <= 0 && !document.hidden && state.fpsCap >= 30) {
      state.quality = Math.max(0.68, state.quality - 0.12);
      clock.perfCooldown = 2.5;
      applySize();
    }
  }
}

/* ---------- Debug / test API ---------- */
const counts = {
  pines: pinePositions.length,
  roundTrees: ROUND_TREES.length,
  rocks: rockList.length,
  fireflies: fireflies.length,
  embers: embers.length,
  smoke: smokePuffs.length,
  butterflies: butterflies.length,
  bulbs: bulbs.length,
  flames: flames.length,
  triangles: renderer.info.render.triangles,
};
function getState() {
  const camDist = camera.position.distanceTo(controls.target);
  return {
    ready: state.ready,
    night: state.nightGoal === 1,
    nightGoal: state.nightGoal,
    nightMix: Math.round(state.nightMix * 1000) / 1000,
    dayMix: Math.round((1 - state.nightMix) * 1000) / 1000,
    fireOn: state.fireGoal === 1,
    fireGoal: state.fireGoal,
    fireLevel: Math.round(state.fireEase * 1000) / 1000,
    fireLight: Math.round(fireLight.intensity * 10) / 10,
    fireVisible: flameGroup.visible,
    emberActive: lastInfo.emberActive,
    smokeActive: lastInfo.smokeActive,
    firefliesOpacity: Math.round(fireflyMat.opacity * 1000) / 1000,
    bulbGlowAvg: Math.round(lastInfo.bulbGlowAvg * 1000) / 1000,
    starsOpacity: Math.round(starMat.opacity * 1000) / 1000,
    moonOpacity: Math.round(moonMesh.material.opacity * 1000) / 1000,
    sunOpacity: Math.round(sunMesh.material.opacity * 1000) / 1000,
    lanternLight: Math.round(lanternLight.intensity * 10) / 10,
    tentLight: Math.round((mainTent.light ? mainTent.light.intensity : 0) * 10) / 10,
    hemiIntensity: Math.round(hemi.intensity * 1000) / 1000,
    keyIntensity: Math.round(keyLight.intensity * 1000) / 1000,
    exposure: Math.round(renderer.toneMappingExposure * 1000) / 1000,
    fog: '#' + scene.fog.color.getHexString(),
    camera: { az: Math.round(controls.getAzimuthalAngle() * 1000) / 1000, polar: Math.round(controls.getPolarAngle() * 1000) / 1000, dist: Math.round(camDist * 100) / 100 },
    autoRotate: state.autoRotate,
    fps: Math.round(state.fpsSmooth),
    dpr: renderer.getPixelRatio(),
    quality: Math.round(state.quality * 100) / 100,
    counts: { ...counts, triangles: renderer.info.render.triangles },
    render: { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls },
  };
}
function measureFps(ms = 2000) {
  return new Promise((resolve) => {
    const startFrames = clock.frameCount;
    const t0 = performance.now();
    setTimeout(() => {
      const elapsed = (performance.now() - t0) / 1000;
      const fps = (clock.frameCount - startFrames) / elapsed;
      resolve({ fps: Math.round(fps * 10) / 10, dpr: renderer.getPixelRatio(), quality: state.quality });
    }, ms);
  });
}

window.__PINE__ = {
  getState,
  setDay,
  setFire,
  toggleDay,
  toggleFire,
  setAutoRotate,
  measureFps,
  setFpsCap(n) { state.fpsCap = n; },
  setFov(v) { camera.fov = v; camera.updateProjectionMatrix(); },
  setView(az, polar, dist, tx, ty, tz) {
    state.autoRotate = false;
    controls.autoRotate = false;
    syncUI();
    if (tx !== undefined) controls.target.set(tx, ty, tz);
    camera.position.set(
      controls.target.x + dist * Math.sin(polar) * Math.sin(az),
      controls.target.y + dist * Math.cos(polar),
      controls.target.z + dist * Math.sin(polar) * Math.cos(az),
    );
    camera.lookAt(controls.target);
    controls.update();
  },
  projectTarget(x, y, z) {
    _v1.set(x ?? 0, y ?? FIRE_Y + 0.8, z ?? 0).project(camera);
    return { x: (0.5 + _v1.x * 0.5) * window.innerWidth, y: (0.5 - _v1.y * 0.5) * window.innerHeight };
  },
  projectBoat() {
    _v2.copy(boatGroup.position).project(camera);
    return { x: (0.5 + _v2.x * 0.5) * window.innerWidth, y: (0.5 - _v2.y * 0.5) * window.innerHeight };
  },
};

requestAnimationFrame(animate);