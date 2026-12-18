import * as THREE from 'three';
import './style.css';
import { buildWorld } from './world.js';
import { tickBillboards } from './billboards.js';
import { Lighting } from './lighting.js';
import { Pipeline } from './pipeline.js';
import { Player } from './player.js';
import { createParticles } from './particles.js';
import { START } from './layout.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd6eadf, 0.0105);
scene.background = new THREE.Color(0xd6eadf);
const camera = new THREE.PerspectiveCamera(26, 1, 1, 260);

const world = buildWorld(scene);
const player = new Player(world.walk);
scene.add(player.mesh);
const particles = createParticles(scene, world.chimneys);
const lighting = new Lighting();
const pipeline = new Pipeline(renderer);

const sun = new THREE.DirectionalLight(0xffffff, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
scene.add(hemi);
const lamps = [[-5.5, -9.4], [-10.4, 7.6], [14.8, -6.0], [8.2, -12.2]].map(([x, z]) => {
  const l = new THREE.PointLight(0xffa94d, 0, 8, 1.5);
  l.position.set(x, 1.2, z + 0.4);
  scene.add(l);
  return l;
});

// ---------------------------------------------------------------- 镜头：低 FOV 俯视的盒景视角，目标点在旅人身后偏北
const rig = { target: new THREE.Vector3(START.x, 0.9, START.z - 3), dist: 26, pitch: THREE.MathUtils.degToRad(40), bias: 3 };
function updateCamera(dt, snap = false) {
  const k = snap ? 1 : 1 - Math.exp(-dt * 4.5);
  rig.target.x += (THREE.MathUtils.clamp(player.pos.x, -25, 25) - rig.target.x) * k;
  rig.target.z += (THREE.MathUtils.clamp(player.pos.z, -18, 21) - rig.bias - rig.target.z) * k;
  const d = rig.dist * Math.max(1, 1.45 / camera.aspect);
  camera.position.set(rig.target.x, rig.target.y + Math.sin(rig.pitch) * d, rig.target.z + Math.cos(rig.pitch) * d);
  camera.lookAt(rig.target);
  return d;
}

function applyLighting(time) {
  const c = lighting.cur;
  sun.color.copy(c.sun);
  sun.intensity = c.sunI;
  hemi.color.copy(c.sky);
  hemi.groundColor.copy(c.ground);
  hemi.intensity = c.hemiI;
  scene.fog.color.copy(c.fog);
  scene.fog.density = c.fogD;
  scene.background.copy(c.fog);
  const flick = 1 + Math.sin(time * 7.3) * 0.03 + Math.sin(time * 12.7) * 0.02;
  for (const m of world.glowMats) m.emissiveIntensity = c.night * 3.2 * flick;
  for (const m of world.lanternMats) m.emissiveIntensity = c.night * 5.5 * flick;
  for (const l of lamps) l.intensity = c.night * 6 * flick;
  world.sparkle.value = c.sparkle;
}

// ---------------------------------------------------------------- 分辨率自适应：帧率不足时降低内部渲染分辨率
let scale = Number(params.get('scale')) || 1;
const fixedScale = params.has('scale');
let ceil = 1;
let ceilUntil = 0;
function resize() {
  const w = Math.max(320, Math.round(innerWidth * scale));
  const h = Math.max(240, Math.round(innerHeight * scale));
  renderer.setSize(w, h, false);
  pipeline.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let acc = 0;
let frames = 0;
let cool = 0;
let fps = 60;
function adapt(raw) {
  acc += raw;
  frames++;
  if (acc < 1) return;
  fps = frames / acc;
  acc = 0;
  frames = 0;
  if (fixedScale) return;
  if (cool > 0) {
    cool--;
    return;
  }
  if (fps < 38 && scale > 0.5) {
    scale = Math.max(0.5, scale - 0.1);
    ceil = scale;
    ceilUntil = performance.now() + 30000;
    cool = 2;
    resize();
  } else if (fps > 57 && scale < Math.min(1, performance.now() < ceilUntil ? ceil : 1)) {
    scale = Math.min(1, scale + 0.05);
    cool = 3;
    resize();
  }
}

// ---------------------------------------------------------------- 输入
const keys = new Set();
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
function setMode(mode, instant = false) {
  lighting.set(mode, instant);
  document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyT') setMode(lighting.next());
  else if (e.code === 'Digit1') setMode('day');
  else if (e.code === 'Digit2') setMode('dusk');
  else if (e.code === 'Digit3') setMode('night');
  else if (e.code === 'KeyH') document.body.classList.toggle('bare');
  if (MOVE[e.code]) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.querySelectorAll('#mode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
addEventListener('wheel', (e) => {
  rig.dist = THREE.MathUtils.clamp(rig.dist + Math.sign(e.deltaY) * 2, 12, 50);
}, { passive: true });
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
let down = [0, 0];
canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (ray.ray.intersectPlane(groundPlane, hit)) player.goTo(hit.x, hit.z);
});

// ---------------------------------------------------------------- 主循环
let time = 0;
let last = performance.now();
let ready = false;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.25, (now - last) / 1000);
  last = now;
  const dt = Math.min(0.05, raw);
  time += dt;
  // 先做分辨率自适应（可能重建画布），紧接着在同一帧内重新渲染，避免出现空白帧
  adapt(raw);
  let ix = 0;
  let iz = 0;
  for (const k of keys) {
    if (MOVE[k]) {
      ix += MOVE[k][0];
      iz += MOVE[k][1];
    }
  }
  player.update(dt, ix, iz, keys.has('ShiftLeft') || keys.has('ShiftRight'));
  const d = updateCamera(dt);
  lighting.update(dt);
  applyLighting(time);
  world.time.value = time;
  tickBillboards(time);
  particles.update(time, rig.target, lighting.cur);
  sun.target.position.copy(rig.target);
  sun.position.copy(rig.target).addScaledVector(lighting.cur.sunDir, 80);
  const c = lighting.cur;
  const dw = 1 - Math.abs(2 * c.night - 1);
  pipeline.render(scene, camera, {
    focus: d,
    range: 11 * (d / 26),
    tilt: c.tilt,
    maxCoc: 6.5,
    exposure: c.exposure,
    bloom: c.bloom,
    grade: [1 + 0.03 * dw - 0.05 * c.night, 1 - 0.02 * c.night, 1 + 0.05 * c.night - 0.04 * dw],
  });
  if (!ready) {
    ready = true;
    document.body.classList.add('ready');
    window.__scene.ready = true;
  }
}

window.__scene = {
  ready: false,
  debug: { world, scene, renderer, pipeline, player, lighting, rig },
  ground: (type = 'image/png') => world.groundCanvas.toDataURL(type),
  info: () => ({ fps: Number(fps.toFixed(1)), scale: Number(scale.toFixed(2)), size: [pipeline.w, pipeline.h], mode: lighting.mode, pos: [Number(player.pos.x.toFixed(2)), Number(player.pos.z.toFixed(2))], moving: player.moving, path: player.path.length, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs?.length }),
  setMode,
  teleport: (x, z) => {
    player.pos.set(x, 0, z);
    player.path.length = 0;
    player.sync();
    updateCamera(0, true);
  },
  zoom: (d) => {
    rig.dist = d;
    updateCamera(0, true);
  },
  goTo: (x, z) => player.goTo(x, z),
  bench: (sec) =>
    new Promise((ok) => {
      const t0 = performance.now();
      const dts = [];
      let prev = t0;
      const tick = (t) => {
        dts.push(t - prev);
        prev = t;
        if (t - t0 < sec * 1000) requestAnimationFrame(tick);
        else {
          dts.sort((a, b) => a - b);
          ok({ fps: (dts.length / (t - t0)) * 1000, p95Ms: dts[Math.floor(dts.length * 0.95)], worstMs: dts[dts.length - 1], scale, size: [pipeline.w, pipeline.h] });
        }
      };
      requestAnimationFrame(tick);
    }),
};
requestAnimationFrame(frame);
