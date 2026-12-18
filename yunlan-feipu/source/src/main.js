import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTerrain } from './terrain.js';
import { buildNature } from './nature.js';
import { buildWater } from './water.js';
import { createAtmosphere, MOODS, compileMood, COLOR_KEYS, VECTOR_KEYS } from './atmosphere.js';
import {
  createVoxelTexture,
  createWaterTexture,
  createSoftCircleTexture,
  createGlowTexture,
  createCloudSheetTexture,
} from './textures.js';

const canvas = document.getElementById('scene');
const fpsValue = document.getElementById('fpsValue');
const voxelValue = document.getElementById('voxelValue');
const hudMode = document.getElementById('hudMode');
const tourBtn = document.getElementById('tourBtn');
const tourLabel = document.getElementById('tourLabel');
const moodButtons = [...document.querySelectorAll('.mood')];

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 900);

const VIEW = {
  target: new THREE.Vector3(-4.5, 13.8, -2.0),
  baseAz: 0.13,
  basePolar: 1.4,
  baseRadius: 87.5,
};

const voxelTexture = createVoxelTexture();
const waterTexture = createWaterTexture();
const softTexture = createSoftCircleTexture();
const glowTexture = createGlowTexture();
const cloudSheetTexture = createCloudSheetTexture();

const terrain = buildTerrain(voxelTexture);
scene.add(terrain.mesh);

const nature = buildNature(terrain, voxelTexture);
scene.add(nature.group);

const water = buildWater(terrain, waterTexture, softTexture);
scene.add(water.group);

const atmosphere = createAtmosphere(scene, camera, {
  glow: glowTexture,
  cloudSheet: cloudSheetTexture,
  soft: softTexture,
});

const voxelCount = terrain.count + nature.count + water.count + atmosphere.cloudCount + 14;
voxelValue.textContent = voxelCount.toLocaleString('en-US');

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.72, 0.82);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const maxDpr = Math.min(window.devicePixelRatio || 1, 1.4);
const PIXEL_BUDGET = 1560000;
const initialPixels = Math.max(1, window.innerWidth * window.innerHeight) * maxDpr * maxDpr;
let qualityScale = Math.min(1, Math.max(0.78, Math.sqrt(PIXEL_BUDGET / initialPixels)));

function applySize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
  const dpr = maxDpr * qualityScale;
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);
}

applySize();

const controls = new OrbitControls(camera, canvas);
controls.target.copy(VIEW.target);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.7;
controls.minDistance = 34;
controls.maxDistance = 125;
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = 1.52;

const desiredPos = new THREE.Vector3();
const desiredQuat = new THREE.Quaternion();
const lookMatrix = new THREE.Matrix4();
const upVector = new THREE.Vector3(0, 1, 0);

function orbitPose(t, out = desiredPos) {
  const az = VIEW.baseAz + Math.sin(t * 0.085) * 0.24 + Math.sin(t * 0.037 + 1.1) * 0.03;
  const polar = VIEW.basePolar + Math.sin(t * 0.061 + 0.5) * 0.02;
  const radius = VIEW.baseRadius + Math.sin(t * 0.052 + 1.9) * 1.5;
  const sinP = Math.sin(polar);
  return out.set(
    VIEW.target.x + radius * sinP * Math.sin(az),
    VIEW.target.y + radius * Math.cos(polar),
    VIEW.target.z + radius * sinP * Math.cos(az),
  );
}

const auto = {
  active: true,
  blending: false,
  userDisabled: false,
  time: 0,
  blendT: 0,
  blendDuration: 1.7,
  resumeAt: 0,
  fromPos: new THREE.Vector3(),
  fromQuat: new THREE.Quaternion(),
};

function tourIsOn() {
  return auto.active || auto.blending;
}

function updateTourUI() {
  const on = tourIsOn();
  tourBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  tourLabel.textContent = on ? '自动巡游' : '已暂停';
}

function beginAuto(resetUserLock) {
  if (resetUserLock) auto.userDisabled = false;
  auto.resumeAt = 0;
  auto.fromPos.copy(camera.position);
  auto.fromQuat.copy(camera.quaternion);
  auto.blendT = 0;
  auto.blending = true;
  auto.active = false;
  controls.enabled = false;
  updateTourUI();
}

function toggleTour() {
  if (tourIsOn()) {
    auto.active = false;
    auto.blending = false;
    auto.userDisabled = true;
    auto.resumeAt = 0;
    controls.enabled = true;
    updateTourUI();
  } else {
    beginAuto(true);
  }
}

canvas.addEventListener('dblclick', () => beginAuto(true));
tourBtn.addEventListener('click', toggleTour);

let userInteracting = false;

controls.addEventListener('start', () => {
  userInteracting = true;
  auto.resumeAt = 0;
  if (auto.active) {
    auto.active = false;
    auto.blending = false;
    auto.userDisabled = false;
    updateTourUI();
  }
});

controls.addEventListener('end', () => {
  userInteracting = false;
  if (!auto.userDisabled && !auto.active && !auto.blending) {
    auto.resumeAt = performance.now() + 4500;
  }
});

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLButtonElement) return;
  if (event.key === '1') setMood('dawn');
  else if (event.key === '2') setMood('dusk');
  else if (event.key === '3') setMood('night');
  else if (event.code === 'Space') {
    event.preventDefault();
    toggleTour();
  }
});

camera.position.copy(orbitPose(0));
camera.lookAt(VIEW.target);
controls.update();

const compiledMoods = {};
for (const [name, raw] of Object.entries(MOODS)) compiledMoods[name] = compileMood(raw);

function cloneMood(mood) {
  const out = { ...mood };
  for (const key of COLOR_KEYS) out[key] = mood[key].clone();
  for (const key of VECTOR_KEYS) out[key] = mood[key].clone();
  return out;
}

function mixMoods(out, a, b, t) {
  for (const key of COLOR_KEYS) out[key].copy(a[key]).lerp(b[key], t);
  out.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
  out.keyPos.copy(a.keyPos).lerp(b.keyPos, t);
  out.fillPos.copy(a.fillPos).lerp(b.fillPos, t);
  for (const key in a) {
    if (typeof a[key] === 'number') out[key] = a[key] + (b[key] - a[key]) * t;
  }
  out.label = t < 0.5 ? a.label : b.label;
}

const activeMood = cloneMood(compiledMoods.dawn);
let currentMoodName = 'dawn';
let fromMood = compiledMoods.dawn;
let toMood = compiledMoods.dawn;
let moodT = 1;
let moodTransitionTime = 2.2;

function applyMoodState(state, targetName) {
  atmosphere.setPalette(state);
  water.setMood(state);
  renderer.toneMappingExposure = state.exposure;
  bloomPass.strength = state.bloomStrength;
  bloomPass.radius = state.bloomRadius;
  bloomPass.threshold = state.bloomThreshold;
  renderer.shadowMap.needsUpdate = true;
  if (targetName) {
    document.body.dataset.mood = targetName;
    hudMode.textContent = `实时渲染 · ${MOODS[targetName].label}`;
    __sceneDebug.mood = targetName;
  }
}

function syncMoodButtons() {
  for (const btn of moodButtons) {
    const on = btn.dataset.mood === currentMoodName;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  hudMode.textContent = `实时渲染 · ${MOODS[currentMoodName].label}`;
  document.body.dataset.mood = currentMoodName;
}

function setMood(name, instant = false) {
  if (!MOODS[name] || name === currentMoodName) return;
  const snapshot = cloneMood(activeMood);
  fromMood = snapshot;
  toMood = compiledMoods[name];
  currentMoodName = name;
  syncMoodButtons();
  if (instant) {
    moodT = 1;
    mixMoods(activeMood, toMood, toMood, 1);
    applyMoodState(activeMood, name);
  } else {
    moodT = 0;
  }
  __sceneDebug.mood = name;
}

for (const btn of moodButtons) {
  btn.addEventListener('click', () => setMood(btn.dataset.mood));
}

function updateMood(dt) {
  if (moodT >= 1) return;
  moodT = Math.min(1, moodT + dt / moodTransitionTime);
  const e = moodT < 0.5 ? 4 * moodT * moodT * moodT : 1 - Math.pow(-2 * moodT + 2, 3) / 2;
  mixMoods(activeMood, fromMood, toMood, e);
  applyMoodState(activeMood, currentMoodName);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function updateCamera(dt) {
  const now = performance.now();
  if (!auto.active && !auto.blending && !auto.userDisabled && !userInteracting && auto.resumeAt && now >= auto.resumeAt) {
    beginAuto(false);
  }

  if (auto.active && !auto.blending) {
    auto.time += dt;
    orbitPose(auto.time, desiredPos);
    camera.position.copy(desiredPos);
    camera.lookAt(VIEW.target);
  } else if (auto.blending) {
    auto.time += dt;
    auto.blendT += dt;
    const k = Math.min(1, auto.blendT / auto.blendDuration);
    const e = easeInOutCubic(k);
    orbitPose(auto.time, desiredPos);
    lookMatrix.lookAt(desiredPos, VIEW.target, upVector);
    desiredQuat.setFromRotationMatrix(lookMatrix);
    camera.position.lerpVectors(auto.fromPos, desiredPos, e);
    camera.quaternion.slerpQuaternions(auto.fromQuat, desiredQuat, e);
    if (k >= 1) {
      auto.blending = false;
      auto.active = true;
      controls.enabled = true;
      updateTourUI();
    }
  } else {
    controls.update();
  }
}

const sceneCounts = {
  terrain: terrain.count,
  nature: nature.count,
  water: water.count,
  clouds: atmosphere.cloudCount,
  trees: nature.treeCount,
  shrubs: nature.shrubCount,
  vines: nature.vineCount,
  flowers: nature.flowerBlocks,
};

window.__sceneDebug = {
  ready: false,
  fps: 0,
  fpsAvg: 0,
  frames: 0,
  voxelCount,
  quality: Number(qualityScale.toFixed(2)),
  mood: 'dawn',
  calls: 0,
  triangles: 0,
  counts: sceneCounts,
  setMood: (name) => setMood(name, true),
  resetCamera: () => beginAuto(true),
  getView: () => ({
    position: camera.position.toArray().map((v) => Number(v.toFixed(2))),
    target: controls.target.toArray(),
    tourOn: tourIsOn(),
  }),
  getRendererInfo: () => {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      version: gl.getParameter(gl.VERSION),
    };
  },
};

applyMoodState(activeMood, 'dawn');
syncMoodButtons();
updateTourUI();

const clock = new THREE.Clock();
let elapsed = 0;
let frames = 0;
let statFrames = 0;
let statTime = 0;
let warmTime = 0;
let lowStreak = 0;
let qualityLocked = false;
let fpsAvgAccum = 0;
let fpsAvgSamples = 0;

function frame() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;
  frames++;

  updateMood(dt);
  water.update(elapsed);
  atmosphere.update(elapsed);
  updateCamera(dt);

  renderer.info.reset();
  composer.render();

  if (frames === 4) {
    document.body.classList.add('is-loaded');
    window.__sceneDebug.ready = true;
  }

  if (rawDt < 0.25) {
    statFrames++;
    statTime += rawDt;
  }
  warmTime += dt;
  if (statTime >= 0.5) {
    const fps = statFrames / statTime;
    statFrames = 0;
    statTime = 0;
    fpsValue.textContent = String(Math.round(fps));
    window.__sceneDebug.fps = Number(fps.toFixed(1));
    fpsAvgAccum += fps;
    fpsAvgSamples++;
    window.__sceneDebug.fpsAvg = Number((fpsAvgAccum / fpsAvgSamples).toFixed(1));
    window.__sceneDebug.frames = frames;
    window.__sceneDebug.calls = renderer.info.render.calls;
    window.__sceneDebug.triangles = renderer.info.render.triangles;

    if (warmTime > 3 && !qualityLocked) {
      if (fps < 38 && qualityScale > 0.71) lowStreak++;
      else lowStreak = 0;
      if (lowStreak >= 3) {
        qualityScale = Math.max(0.7, qualityScale - 0.1);
        lowStreak = 0;
        if (qualityScale <= 0.71) qualityLocked = true;
        applySize();
        window.__sceneDebug.quality = Number(qualityScale.toFixed(2));
      }
    }
  }
}

let resizeRaf = 0;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = 0;
    applySize();
  });
});

renderer.setAnimationLoop(frame);