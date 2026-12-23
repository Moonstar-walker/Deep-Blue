import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, damp } from './util.js';
import { CAMERA_INIT, CABIN, GLOBE, HERO_TREE } from './config.js';
import { createBackdrop } from './backdrop.js';
import { createGlobe } from './globe.js';
import { createCabin } from './cabin.js';
import { createNature } from './nature.js';
import { createSnowSystem, createSmokeSystem } from './effects.js';
import { makeSnowflakeTexture, makeSmokeTexture, makeSoftDotTexture } from './textures.js';
import { snowHeightAt } from './terrain.js';

const canvas = document.getElementById('scene');
const loader = document.getElementById('loader');
const doorTip = document.getElementById('doorTip');
const doorTipText = document.getElementById('doorTipText');
const panel = document.getElementById('panel');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x9fc0da, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA_INIT.fov, window.innerWidth / window.innerHeight, 0.15, 160);

const backdrop = createBackdrop(scene, renderer);
const globe = createGlobe(scene, renderer);
const cabin = createCabin(scene, {
  snowMat: globe.snowPlainMat,
  glowTex: globe.glowTex,
  iceMat: globe.banks.iceMat,
  goldMat: globe.base.goldMat,
});
const nature = createNature(scene, { glowTex: globe.glowTex, goldMat: globe.base.goldMat });
const softDot = makeSoftDotTexture();
const snowSystem = createSnowSystem(scene, makeSnowflakeTexture(), softDot);
const smokeSystem = createSmokeSystem(scene, makeSmokeTexture(), cabin.chimneyTopWorld);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());

const state = {
  snowLevel: 1,
  windValue: 28,
  windAngle: 130,
  nightTarget: 0,
  nightMix: 0,
  autoQuality: true,
  qualityScale: 1,
  basePR: 1,
  frames: 0,
  fps: 60,
  emaFps: 60,
  time: 0,
  startTime: performance.now(),
  ready: false,
  lowWindows: 0,
  winFrames: 0,
  winTime: 0,
  hoverDoor: false,
  lastHoverCheck: 0,
  autoBlend: 1,
  interactions: 0,
};

const rig = {
  az: CAMERA_INIT.az,
  polar: CAMERA_INIT.polar,
  dist: CAMERA_INIT.dist,
  target: new THREE.Vector3(...CAMERA_INIT.target),
  azGoal: CAMERA_INIT.az,
  polarGoal: CAMERA_INIT.polar,
  distGoal: CAMERA_INIT.dist,
  targetGoal: new THREE.Vector3(...CAMERA_INIT.target),
  baseAz: CAMERA_INIT.az,
  basePolar: CAMERA_INIT.polar,
  baseDist: CAMERA_INIT.dist,
  baseTarget: new THREE.Vector3(...CAMERA_INIT.target),
  minPolar: 0.56,
  maxPolar: 1.42,
  minDist: 7.8,
  maxDist: 24.5,
};

const windDir = (deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.sin(a), z: -Math.cos(a) };
};
const windLabelFor = (deg) => {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
};
const strengthLabel = (v) => (v <= 2 ? '无风' : v <= 50 ? '微风' : '强风');
const getWindVec = () => {
  const d = windDir(state.windAngle);
  const s = Math.pow(clamp(state.windValue, 0, 100) / 100, 1.12) * 2.8;
  return { x: d.x * s, z: d.z * s, mag: s };
};
const windVec = new THREE.Vector3();

function projectWorld(v) {
  const out = v.clone().project(camera);
  return {
    x: (out.x * 0.5 + 0.5) * window.innerWidth,
    y: (-out.y * 0.5 + 0.5) * window.innerHeight,
    ndcZ: out.z,
    visible: out.z < 1 && out.z > -1,
  };
}

const _v1 = new THREE.Vector3();
function updateCameraRig(dt) {
  state.interactions += dt;
  if (state.interactions > 9.0 && !drag && pointers.size === 0) {
    rig.azGoal = rig.baseAz + Math.sin((state.time - 9.0) * 0.1) * 0.075;
  }
  rig.az = damp(rig.az, rig.azGoal, 5.2, dt);
  rig.polar = damp(rig.polar, rig.polarGoal, 5.2, dt);
  rig.dist = damp(rig.dist, rig.distGoal, 4.6, dt);
  rig.target.lerp(rig.targetGoal, 1 - Math.exp(-dt * 4.6));
  const sp = Math.sin(rig.polar);
  camera.position.set(
    rig.target.x + rig.dist * sp * Math.sin(rig.az),
    rig.target.y + rig.dist * Math.cos(rig.polar),
    rig.target.z + rig.dist * sp * Math.cos(rig.az),
  );
  camera.lookAt(rig.target);
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pickDoor(clientX, clientY) {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(cabin.group, true);
  for (const hit of hits) {
    const obj = hit.object;
    if (!obj.isMesh) continue;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (mats.every((m) => m && m.transparent && m.opacity < 0.75)) continue;
    let node = obj;
    while (node) {
      if (node === cabin.doorPivot) return [hit];
      node = node.parent;
    }
    return [];
  }
  return [];
}

function updateHover(clientX, clientY) {
  const hit = pickDoor(clientX, clientY).length > 0;
  state.hoverDoor = hit;
  if (hit && !drag) {
    canvas.classList.add('door-hover');
    doorTipText.textContent = cabin.state.doorOpen ? '点击关门' : '点击开门';
    doorTip.classList.add('show');
    doorTip.setAttribute('aria-hidden', 'false');
  } else {
    canvas.classList.remove('door-hover');
    doorTip.classList.remove('show');
    doorTip.setAttribute('aria-hidden', 'true');
  }
}
function hideHover() {
  state.hoverDoor = false;
  canvas.classList.remove('door-hover');
  doorTip.classList.remove('show');
  doorTip.setAttribute('aria-hidden', 'true');
}
function updateTipPosition() {
  if (!state.hoverDoor) return;
  const p = projectWorld(cabin.doorCenterWorld);
  doorTip.style.left = `${p.x.toFixed(1)}px`;
  doorTip.style.top = `${p.y.toFixed(1)}px`;
  doorTipText.textContent = cabin.state.doorOpen ? '点击关门' : '点击开门';
}

const pointers = new Map();
let drag = null;
let pinch = null;
let lastHoverPos = null;

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2 || e.button === 1) e.preventDefault();
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {}
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  state.interactions = 0;
  hideHover();
  if (pointers.size === 1) {
    const isPan = e.pointerType === 'mouse' && (e.button === 2 || e.button === 1 || e.shiftKey);
    drag = {
      id: e.pointerId,
      mode: isPan ? 'pan' : 'orbit',
      lastX: e.clientX,
      lastY: e.clientY,
      moved: 0,
      startT: performance.now(),
      pointerType: e.pointerType,
      button: e.button,
    };
    canvas.classList.add('dragging');
  } else if (pointers.size >= 2) {
    drag = null;
    const arr = [...pointers.values()];
    pinch = {
      dist: Math.max(10, Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y)),
      cx: (arr[0].x + arr[1].x) / 2,
      cy: (arr[0].y + arr[1].y) / 2,
    };
  }
});

function panBy(dx, dy) {
  const scale = rig.dist * 0.00125;
  const rightX = Math.cos(rig.az);
  const rightZ = -Math.sin(rig.az);
  rig.targetGoal.x = clamp(rig.targetGoal.x - rightX * dx * scale, -3.4, 3.4);
  rig.targetGoal.z = clamp(rig.targetGoal.z - rightZ * dx * scale, -3.4, 3.4);
  rig.targetGoal.y = clamp(rig.targetGoal.y + dy * scale, 3.0, 8.4);
}

canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size >= 2) {
    const arr = [...pointers.values()];
    const nd = Math.max(10, Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y));
    const ncx = (arr[0].x + arr[1].x) / 2;
    const ncy = (arr[0].y + arr[1].y) / 2;
    rig.distGoal = clamp(rig.distGoal * clamp(pinch.dist / nd, 0.82, 1.22), rig.minDist, rig.maxDist);
    panBy(ncx - pinch.cx, ncy - pinch.cy);
    pinch.dist = nd;
    pinch.cx = ncx;
    pinch.cy = ncy;
    hideHover();
    return;
  }
  if (drag && e.pointerId === drag.id) {
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.moved += Math.hypot(dx, dy);
    if (drag.moved > 3) {
      hideHover();
      if (drag.mode === 'orbit') {
        rig.azGoal -= dx * 0.0052;
        rig.polarGoal = clamp(rig.polarGoal - dy * 0.0042, rig.minPolar, rig.maxPolar);
        state.autoBlend = Math.max(0, state.autoBlend - 0.2);
      } else {
        panBy(dx, dy);
      }
    }
    return;
  }
  if (e.pointerType === 'mouse') {
    lastHoverPos = { x: e.clientX, y: e.clientY };
    updateHover(e.clientX, e.clientY);
  }
});

function endPointer(e, cancelled) {
  pointers.delete(e.pointerId);
  try {
    canvas.releasePointerCapture(e.pointerId);
  } catch {}
  if (pinch && pointers.size < 2) pinch = null;
  if (drag && e.pointerId === drag.id) {
    const d = drag;
    drag = null;
    canvas.classList.remove('dragging');
    if (!cancelled && d.moved < 6 && performance.now() - d.startT < 650 && d.button === 0) {
      if (pickDoor(e.clientX, e.clientY).length > 0) {
        cabin.toggleDoor();
        hideHover();
      }
    }
    if (e.pointerType === 'mouse') updateHover(e.clientX, e.clientY);
  }
}
canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
canvas.addEventListener('pointerleave', () => {
  if (!drag) hideHover();
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const factor = Math.exp(clamp(e.deltaY, -260, 260) * 0.0011);
    rig.distGoal = clamp(rig.distGoal * factor, rig.minDist, rig.maxDist);
    state.interactions = 0;
  },
  { passive: false },
);

function resetView() {
  rig.azGoal = rig.baseAz;
  rig.polarGoal = rig.basePolar;
  rig.distGoal = rig.baseDist;
  rig.targetGoal.copy(rig.baseTarget);
  state.interactions = 0;
}
function setCameraView(v = {}, instant = false) {
  if (v.az !== undefined) rig.azGoal = v.az;
  if (v.polar !== undefined) rig.polarGoal = clamp(v.polar, rig.minPolar, rig.maxPolar);
  if (v.dist !== undefined) rig.distGoal = clamp(v.dist, rig.minDist, rig.maxDist);
  if (v.target) {
    rig.targetGoal.set(clamp(v.target[0], -3.4, 3.4), clamp(v.target[1], 3.0, 8.4), clamp(v.target[2], -3.4, 3.4));
  }
  if (instant) {
    rig.az = rig.azGoal;
    rig.polar = rig.polarGoal;
    rig.dist = rig.distGoal;
    rig.target.copy(rig.targetGoal);
  }
  state.interactions = 0;
  state.autoBlend = 0;
}
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.code === 'KeyR') resetView();
  if (e.code === 'KeyN') setNight(state.nightTarget < 0.5, false);
});

const snowBtns = [document.getElementById('snowOff'), document.getElementById('snowLight'), document.getElementById('snowHeavy')];
const snowVal = document.getElementById('snowVal');
const snowNames = ['停雪', '小雪', '大雪'];
function setSnowLevel(lv) {
  state.snowLevel = lv;
  snowSystem.setLevel(lv);
  snowBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.snow) === lv));
  snowVal.textContent = snowNames[lv];
}
snowBtns.forEach((b) => b.addEventListener('click', () => setSnowLevel(Number(b.dataset.snow))));

const windRange = document.getElementById('windRange');
const windVal = document.getElementById('windVal');
const windChips = { 0: document.getElementById('windCalm'), 28: document.getElementById('windBreeze'), 90: document.getElementById('windStrong') };
function setWind(v) {
  state.windValue = Math.round(clamp(v, 0, 100));
  windRange.value = String(state.windValue);
  windVal.textContent = `${strengthLabel(state.windValue)} · ${state.windValue}`;
  const activePreset = state.windValue === 0 ? 0 : state.windValue === 28 ? 28 : state.windValue === 90 ? 90 : -1;
  Object.entries(windChips).forEach(([key, el]) => el.classList.toggle('active', Number(key) === activePreset));
}
windRange.addEventListener('input', () => setWind(Number(windRange.value)));
[['windCalm', 0], ['windBreeze', 28], ['windStrong', 90]].forEach(([id, v]) => {
  document.getElementById(id).addEventListener('click', () => setWind(v));
});

const dirRange = document.getElementById('dirRange');
const dirVal = document.getElementById('dirVal');
const dirArrow = document.getElementById('dirArrow');
function setWindAngle(deg) {
  state.windAngle = Math.round((((deg % 360) + 360) % 360));
  dirRange.value = String(state.windAngle);
  dirVal.textContent = `吹向${windLabelFor(state.windAngle)} · ${state.windAngle}°`;
  dirArrow.style.transform = `rotate(${state.windAngle}deg)`;
}
dirRange.addEventListener('input', () => setWindAngle(Number(dirRange.value)));

const dayBtn = document.getElementById('dayBtn');
const nightBtn = document.getElementById('nightBtn');
const timeVal = document.getElementById('timeVal');
function setNight(isNight, instant = false) {
  state.nightTarget = isNight ? 1 : 0;
  if (instant) state.nightMix = state.nightTarget;
  document.body.dataset.mode = isNight ? 'night' : 'day';
  dayBtn.classList.toggle('active', !isNight);
  nightBtn.classList.toggle('active', isNight);
  timeVal.textContent = isNight ? '夜晚 · 灯火流萤' : '白天 · 清透晴雪';
}
dayBtn.addEventListener('click', () => setNight(false));
nightBtn.addEventListener('click', () => setNight(true));

setSnowLevel(1);
setWind(28);
setWindAngle(130);
setNight(false, true);

let uPixelScale = 1400;
function applySize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rawPR = Math.min(window.devicePixelRatio || 1, 1.5);
  const budgetPR = Math.sqrt(1_750_000 / Math.max(1, w * h));
  state.basePR = Math.max(0.75, Math.min(rawPR, budgetPR));
  const pr = state.basePR * state.qualityScale;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  uPixelScale = (h * pr) * 0.5 / Math.tan((camera.fov * Math.PI) / 360);
  snowSystem.uniforms.uScale.value = uPixelScale;
  smokeSystem.uniforms.uScale.value = uPixelScale;
  nature.heroTree.bulbGlowUniforms.uScale.value = uPixelScale;
  if (w / h < 0.85) {
    rig.baseDist = CAMERA_INIT.dist * 1.28;
    if (!drag) rig.distGoal = Math.max(rig.distGoal, rig.baseDist);
  } else {
    rig.baseDist = CAMERA_INIT.dist;
  }
}
window.addEventListener('resize', () => applySize());
applySize();

const doorWallPoints = {
  door: new THREE.Vector3(),
  wall: new THREE.Vector3(),
  window: new THREE.Vector3(),
  chimney: cabin.chimneyTopWorld.clone(),
  hat: new THREE.Vector3(0.2, GLOBE.top + 1.2, 0.05),
  baseFront: new THREE.Vector3(Math.sin(CAMERA_INIT.az) * 5.3, 1.0, Math.cos(CAMERA_INIT.az) * 5.3),
  treeStar: nature.heroTree.starWorld.clone(),
  reindeer: new THREE.Vector3(-2.82, snowHeightAt(-2.82, -0.74) + 0.8, -0.74),
  interior: new THREE.Vector3(-0.45, 3.55, 0.15),
};
{
  const localWall = new THREE.Vector3(-0.3, 1.45, CABIN.d / 2 + 0.09);
  doorWallPoints.wall.copy(localWall).applyMatrix4(cabin.group.matrixWorld);
  const localWin = new THREE.Vector3(0.1, 1.2, CABIN.d / 2 + 0.15).applyMatrix4(cabin.group.matrixWorld);
  doorWallPoints.window.copy(localWin);
}

let lastT = performance.now();
let winStart = lastT;
let startAt = lastT;

function tick() {
  const now = performance.now();
  const rawDt = Math.max(0.001, (now - lastT) / 1000);
  lastT = now;
  const dt = Math.min(rawDt, 0.05);
  state.time += dt;
  const t = state.time;

  state.nightMix = clamp(state.nightMix + Math.sign(state.nightTarget - state.nightMix) * Math.min(Math.abs(state.nightTarget - state.nightMix), dt / 2.4), 0, 1);
  const n = state.nightMix;

  const wv = getWindVec();
  windVec.set(wv.x, 0, wv.z);

  updateCameraRig(dt);
  backdrop.update(dt, t, n, camera);
  globe.update(dt, t, n, _v1.set(-0.5, 0.8, 0.45).normalize());
  cabin.update(dt, t, n, windVec);
  nature.update(dt, t, n);
  snowSystem.update(dt, t, windVec, n);
  smokeSystem.update(dt, t, windVec, n);

  composer.render();

  updateTipPosition();

  state.frames++;
  state.winFrames++;
  state.winTime += rawDt;
  const inst = 1 / rawDt;
  state.emaFps = state.emaFps * 0.92 + Math.min(inst, 180) * 0.08;
  if (state.winTime >= 1.0) {
    state.fps = state.winFrames / state.winTime;
    state.winFrames = 0;
    state.winTime = 0;
    if (state.autoQuality && now - startAt > 2600) {
      if (state.fps < 32 && state.qualityScale > 0.68) {
        state.lowWindows++;
        if (state.lowWindows >= 2) {
          state.qualityScale = Math.max(0.68, state.qualityScale - 0.1);
          state.lowWindows = 0;
          applySize();
        }
      } else {
        state.lowWindows = 0;
      }
    }
  }

  if (!state.ready && state.frames >= 2) {
    state.ready = true;
    loader.classList.add('hidden');
    window.dispatchEvent(new CustomEvent('snowveil-ready'));
  }
}

renderer.setAnimationLoop(tick);

function getState() {
  const snow = snowSystem.getState();
  const smoke = smokeSystem.getState();
  const windNow = getWindVec();
  const doorWorldPos = cabin.doorPivot.getWorldPosition(new THREE.Vector3());
  return {
    ready: state.ready,
    frames: state.frames,
    fps: Number(state.fps.toFixed(1)),
    emaFps: Number(state.emaFps.toFixed(1)),
    time: Number(state.time.toFixed(2)),
    mode: document.body.dataset.mode,
    nightTarget: state.nightTarget,
    nightMix: Number(state.nightMix.toFixed(3)),
    snowLevel: state.snowLevel,
    snow,
    smoke,
    windValue: state.windValue,
    windAngle: state.windAngle,
    wind: { x: Number(windNow.x.toFixed(3)), z: Number(windNow.z.toFixed(3)) },
    door: {
      open: cabin.state.doorOpen,
      target: cabin.state.doorTarget,
      progress: Number(cabin.state.doorProgress.toFixed(3)),
      angle: Number(cabin.doorPivot.rotation.y.toFixed(3)),
      maxAngle: CABIN.door.maxAngle,
      pivotWorld: [Number(doorWorldPos.x.toFixed(3)), Number(doorWorldPos.y.toFixed(3)), Number(doorWorldPos.z.toFixed(3))],
      centerWorld: [Number(cabin.doorCenterWorld.x.toFixed(3)), Number(cabin.doorCenterWorld.y.toFixed(3)), Number(cabin.doorCenterWorld.z.toFixed(3))],
    },
    camera: {
      az: Number(rig.az.toFixed(4)),
      polar: Number(rig.polar.toFixed(4)),
      dist: Number(rig.dist.toFixed(2)),
      target: [Number(rig.target.x.toFixed(2)), Number(rig.target.y.toFixed(2)), Number(rig.target.z.toFixed(2))],
      pos: [Number(camera.position.x.toFixed(2)), Number(camera.position.y.toFixed(2)), Number(camera.position.z.toFixed(2))],
      fov: camera.fov,
    },
    qualityScale: Number(state.qualityScale.toFixed(2)),
    dpr: Number(renderer.getPixelRatio().toFixed(2)),
    renderSize: [renderer.domElement.width, renderer.domElement.height],
    counts: {
      forestTrees: nature.forest.userData.treeCount,
      forestBoughs: nature.forest.userData.boughCount,
      forestSnow: nature.forest.userData.snowCount,
      heroBulbs: 46,
      gifts: 6,
    },
    lights: {
      sun: Number(backdrop.sun.intensity.toFixed(2)),
      hemi: Number(backdrop.hemi.intensity.toFixed(2)),
      fire: Number(cabin.fireplace.fireLight.intensity.toFixed(2)),
      lantern: Number(cabin.porchLight.intensity.toFixed(2)),
      interior: Number(cabin.interiorFill.intensity.toFixed(2)),
      exposure: Number(renderer.toneMappingExposure.toFixed(3)),
      lanternEmissive: Number(cabin.lantern.glass.material.emissiveIntensity.toFixed(2)),
      starEmissive: Number(nature.heroTree.group.children.find((c) => c.name === 'starGroup')?.children[0]?.material?.emissiveIntensity ?? 0),
    },
    hoverDoor: state.hoverDoor,
    tipShown: doorTip.classList.contains('show'),
    tipText: doorTipText.textContent,
  };
}

const api = {
  getState,
  setSnowLevel,
  setWind,
  setWindAngle,
  setNight,
  resetView,
  setCameraView,
  toggleDoor: () => cabin.toggleDoor(),
  setDoor: (open, instant = false) => cabin.setDoor(open, instant),
  projectWorld: (x, y, z) => projectWorld(new THREE.Vector3(x, y, z)),
  debug: {
    scene,
    camera,
    renderer,
    composer,
    rig,
    cabin,
    globe,
    nature,
    backdrop,
    snowSystem,
    smokeSystem,
    state,
    resetView,
    setCameraView,
    setAutoQuality: (v) => {
      state.autoQuality = !!v;
    },
    points: doorWallPoints,
    getDoorScreen: () => {
      const p = new THREE.Vector3(0.22, 0.56, 0.04);
      cabin.doorPivot.localToWorld(p);
      return projectWorld(p);
    },
    getWallScreen: () => projectWorld(doorWallPoints.wall),
    probeDoorAt: (clientX, clientY) => {
      ndc.x = (clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      return raycaster
        .intersectObject(cabin.group, true)
        .filter((h) => h.object.isMesh)
        .slice(0, 6)
        .map((h) => {
          let node = h.object;
          let isDoor = false;
          let path = '';
          while (node && node !== cabin.group) {
            if (node === cabin.doorPivot) isDoor = true;
            if (node.name) path = path ? `${path}/${node.name}` : node.name;
            node = node.parent;
          }
          return { name: h.object.name || '', path, isDoor, dist: Number(h.distance.toFixed(2)), point: h.point ? [Number(h.point.x.toFixed(2)), Number(h.point.y.toFixed(2)), Number(h.point.z.toFixed(2))] : null };
        });
    },
    getHoverInfo: () => ({ hover: state.hoverDoor, cursor: canvas.className, tipShown: doorTip.classList.contains('show'), tipText: doorTipText.textContent }),
    projectLocal: (lx, ly, lz) => projectWorld(new THREE.Vector3(lx, ly, lz).applyMatrix4(cabin.group.matrixWorld)),
  },
};
window.__SNOWVEIL__ = api;