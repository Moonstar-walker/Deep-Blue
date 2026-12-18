import * as THREE from 'three';
import { createWorld } from './world.js';
import { PostPipeline } from './post.js';
import { BRIDGE, LAYOUT, bridgeDeckY, canWalk, nearestWalkable, onBridge } from './layout.js';
import { clamp, easeInOut, lerp, makePixelText, tintPixelText } from './util.js';

const canvas = document.getElementById('scene');
const timeLabel = document.getElementById('timeLabel');
const timeBtn = document.getElementById('timeBtn');
const resetBtn = document.getElementById('resetBtn');
const loader = document.getElementById('loader');

function paintTitle() {
  const target = document.getElementById('titleCanvas');
  const mask = makePixelText('桃源里', {
    fontSize: 24,
    fontWeight: 900,
    fontFamily: '"STZhongsong", "Songti SC", "SimSun", serif',
    spacing: 5,
    threshold: 118,
    pad: 6,
  });
  const tinted = tintPixelText(mask, '#fff2d6');
  const scale = 2;
  target.width = mask.width * scale;
  target.height = mask.height * scale;
  const ctx = target.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tinted, 0, 0, target.width, target.height);
}
paintTitle();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  stencil: false,
  depth: true,
  powerPreference: 'high-performance',
});
renderer.setClearColor(0x0c1119, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const FOV = 26;
const camera = new THREE.PerspectiveCamera(FOV, 16 / 10, 2.0, 420);

const post = new PostPipeline(renderer, scene, camera);
const world = createWorld(scene, camera, post.glowScene);

const BASE_AZ = 0.035;
const BASE_POLAR = 1.02;
const BASE_RADIUS = 158;
const BASE_TARGET = new THREE.Vector3(0, 2.4, -2.6);
const rig = {
  baseAz: BASE_AZ,
  basePolar: BASE_POLAR,
  baseRadius: BASE_RADIUS,
  az: BASE_AZ,
  azGoal: BASE_AZ,
  polar: BASE_POLAR,
  polarGoal: BASE_POLAR,
  radius: BASE_RADIUS + 14,
  radiusGoal: BASE_RADIUS,
  target: BASE_TARGET.clone(),
  targetGoal: BASE_TARGET.clone(),
  minRadius: 46,
  maxRadius: 180,
  minPolar: 0.8,
  maxPolar: 1.17,
  azLimit: 0.62,
};

let sizeW = 1;
let sizeH = 1;
let dpr = 1;
let qualityScale = 1;
const PIXEL_BUDGET = 1.72e6;

function baseDprFor(w, h) {
  const native = window.devicePixelRatio || 1;
  const budgetDpr = Math.sqrt(PIXEL_BUDGET / Math.max(1, w * h));
  return clamp(Math.min(native, 1.5, budgetDpr), 0.7, 1.5);
}

function applySize() {
  sizeW = Math.max(1, window.innerWidth);
  sizeH = Math.max(1, window.innerHeight);
  const base = baseDprFor(sizeW, sizeH);
  dpr = clamp(base * qualityScale, 0.62, 1.6);
  renderer.setPixelRatio(dpr);
  renderer.setSize(sizeW, sizeH, false);
  camera.aspect = sizeW / sizeH;
  camera.updateProjectionMatrix();
  post.setSize(sizeW, sizeH, dpr);
  world.backdropUniforms.uAspect.value = sizeW / sizeH;
}
applySize();
window.addEventListener('resize', applySize);

const keys = new Set();
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let moveTarget = null;
let elapsed = 0;
let lastInteract = -10;

const player = {
  x: LAYOUT.playerStart.x,
  z: LAYOUT.playerStart.z,
  y: 0,
  dir: 'down',
  step: 0,
  moving: false,
  animT: 0,
};

let rawNight = 0;
let nightTarget = 0;
let nightMix = 0;
let customView = null;
let lastShadowSig = '';
let lastShadowTime = -10;

function syncTimeUI() {
  const isNight = nightTarget > 0.5;
  document.body.dataset.mode = isNight ? 'night' : 'day';
  if (timeLabel) timeLabel.textContent = isNight ? '夜 · 流萤灯火' : '昼 · 落英缤纷';
  if (timeBtn) timeBtn.textContent = isNight ? '迎晨' : '入夜';
}

function toggleTime(instant = false) {
  nightTarget = nightTarget > 0.5 ? 0 : 1;
  if (instant) {
    rawNight = nightTarget;
    nightMix = easeInOut(rawNight);
  }
  syncTimeUI();
}

function resetView() {
  customView = null;
  rig.azGoal = rig.baseAz;
  rig.polarGoal = rig.basePolar;
  rig.radiusGoal = rig.baseRadius;
  lastInteract = -10;
}

function setDirFromVector(dx, dz) {
  if (Math.abs(dx) > Math.abs(dz) + 0.05) player.dir = dx < 0 ? 'left' : 'right';
  else if (Math.abs(dz) > 0.01) player.dir = dz < 0 ? 'up' : 'down';
}

function tryMove(dx, dz) {
  let moved = false;
  const nx = player.x + dx;
  if (canWalk(nx, player.z)) {
    player.x = nx;
    moved = true;
  }
  const nz = player.z + dz;
  if (canWalk(player.x, nz)) {
    player.z = nz;
    moved = true;
  }
  return moved;
}

function updatePlayer(dt) {
  const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const kz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const speed = 5.4;
  player.moving = false;
  if (kx !== 0 || kz !== 0) {
    moveTarget = null;
    const len = Math.hypot(kx, kz);
    const dx = kx / len;
    const dz = kz / len;
    setDirFromVector(dx, dz);
    if (tryMove(dx * speed * dt, dz * speed * dt)) player.moving = true;
  } else if (moveTarget) {
    const tx = moveTarget.x - player.x;
    const tz = moveTarget.z - player.z;
    const dist = Math.hypot(tx, tz);
    if (dist < 0.16) {
      moveTarget = null;
    } else {
      const dx = tx / dist;
      const dz = tz / dist;
      setDirFromVector(dx, dz);
      const stepLen = Math.min(dist, speed * dt);
      if (tryMove(dx * stepLen, dz * stepLen)) player.moving = true;
      else moveTarget = null;
    }
  }
  if (player.moving) {
    player.animT += dt * 8.8;
    player.step = Math.floor(player.animT) % 2;
  } else {
    player.animT = 0;
    player.step = 0;
  }
  const groundY = onBridge(player.x, player.z, 0.14) ? bridgeDeckY(player.x, player.z) : 0;
  player.y = lerp(player.y, groundY, 1 - Math.exp(-dt * 14));
}

function updateNight(dt) {
  if (rawNight !== nightTarget) {
    const stepAmt = dt / 2.2;
    if (rawNight < nightTarget) rawNight = Math.min(nightTarget, rawNight + stepAmt);
    else rawNight = Math.max(nightTarget, rawNight - stepAmt);
  }
  nightMix = easeInOut(rawNight);
}

function updateRig(dt, t) {
  if (customView) {
    rig.azGoal = customView.az;
    rig.polarGoal = customView.polar;
    rig.radiusGoal = customView.radius;
    rig.targetGoal.copy(customView.target);
  } else {
    const idle = t - lastInteract;
    if (idle > 5.0) {
      rig.azGoal = rig.baseAz + Math.sin(t * 0.11) * 0.072;
      rig.polarGoal += (rig.basePolar - rig.polarGoal) * (1 - Math.exp(-dt * 0.6));
    }
    const tx = BASE_TARGET.x + clamp(player.x * 0.13, -2.8, 2.8);
    const tz = BASE_TARGET.z + clamp((player.z - 8) * 0.1, -2.2, 2.2);
    rig.targetGoal.set(tx, BASE_TARGET.y, tz);
  }
  rig.az += (rig.azGoal - rig.az) * (1 - Math.exp(-dt * 6.0));
  rig.polar += (rig.polarGoal - rig.polar) * (1 - Math.exp(-dt * 6.0));
  rig.radius += (rig.radiusGoal - rig.radius) * (1 - Math.exp(-dt * 5.0));
  rig.az = clamp(rig.az, rig.baseAz - rig.azLimit - (customView ? 10 : 0), rig.baseAz + rig.azLimit + (customView ? 10 : 0));
  rig.polar = clamp(rig.polar, customView ? 0.3 : rig.minPolar, customView ? 1.5 : rig.maxPolar);
  rig.radius = clamp(rig.radius, customView ? 14 : rig.minRadius, Math.max(rig.maxRadius, customView ? 240 : 0));
  rig.target.lerp(rig.targetGoal, 1 - Math.exp(-dt * 2.4));

  const sinP = Math.sin(rig.polar);
  const cosP = Math.cos(rig.polar);
  camera.position.set(
    rig.target.x + rig.radius * sinP * Math.sin(rig.az),
    rig.target.y + rig.radius * cosP,
    rig.target.z + rig.radius * sinP * Math.cos(rig.az),
  );
  camera.lookAt(rig.target);
}

function handleClick(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const o = raycaster.ray.origin;
  const d = raycaster.ray.direction;
  if (d.y >= -0.0001) return;
  const tHit = -o.y / d.y;
  if (tHit <= 0) return;
  const px = o.x + d.x * tHit;
  const pz = o.z + d.z * tHit;
  if (px < -43 || px > 43 || pz < -32 || pz > 32) return;
  const dest = nearestWalkable(px, pz);
  moveTarget = { x: dest.x, z: dest.z };
  world.showMarker(dest.x, dest.z);
}

const pointer = { down: false, id: -1, lastX: 0, lastY: 0, downX: 0, downY: 0, moved: 0, downTime: 0 };

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  pointer.down = true;
  pointer.id = e.pointerId;
  pointer.lastX = e.clientX;
  pointer.lastY = e.clientY;
  pointer.downX = e.clientX;
  pointer.downY = e.clientY;
  pointer.moved = 0;
  pointer.downTime = performance.now();
  lastInteract = elapsed;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {
    /* ignore */
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointer.down || e.pointerId !== pointer.id) return;
  const dx = e.clientX - pointer.lastX;
  const dy = e.clientY - pointer.lastY;
  pointer.lastX = e.clientX;
  pointer.lastY = e.clientY;
  pointer.moved += Math.abs(dx) + Math.abs(dy);
  if (pointer.moved > 6) {
    if (customView) {
      customView = null;
      rig.azGoal = rig.az;
      rig.polarGoal = clamp(rig.polar, rig.minPolar, rig.maxPolar);
      rig.radiusGoal = clamp(rig.radius, rig.minRadius, rig.maxRadius);
    }
    rig.azGoal = clamp(rig.azGoal - dx * 0.0031, rig.baseAz - rig.azLimit, rig.baseAz + rig.azLimit);
    rig.polarGoal = clamp(rig.polarGoal - dy * 0.0021, rig.minPolar, rig.maxPolar);
    lastInteract = elapsed;
  }
});

function endPointer(e, cancelled) {
  if (!pointer.down || e.pointerId !== pointer.id) return;
  pointer.down = false;
  const dtMs = performance.now() - pointer.downTime;
  if (!cancelled && pointer.moved <= 6 && dtMs < 650) handleClick(e.clientX, e.clientY);
  try {
    canvas.releasePointerCapture(e.pointerId);
  } catch (err) {
    /* ignore */
  }
}
canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (customView) {
      customView = null;
      rig.azGoal = clamp(rig.az, rig.baseAz - rig.azLimit, rig.baseAz + rig.azLimit);
      rig.polarGoal = clamp(rig.polar, rig.minPolar, rig.maxPolar);
      rig.radiusGoal = clamp(rig.radius, rig.minRadius, rig.maxRadius);
    }
    const factor = Math.exp(clamp(e.deltaY, -240, 240) * 0.0011);
    rig.radiusGoal = clamp(rig.radiusGoal * factor, rig.minRadius, rig.maxRadius);
    lastInteract = elapsed;
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyN') {
    e.preventDefault();
    toggleTime();
    return;
  }
  if (e.code === 'Space') {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
    e.preventDefault();
    toggleTime();
    return;
  }
  if (e.code === 'KeyR' || e.code === 'Home') {
    e.preventDefault();
    resetView();
    return;
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});
window.addEventListener('blur', () => keys.clear());

if (timeBtn) {
  timeBtn.addEventListener('click', () => {
    toggleTime();
    timeBtn.blur();
  });
}
if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    resetView();
    resetBtn.blur();
  });
}

// --- render loop ---
let lastTime = performance.now();
let frames = 0;
let ready = false;
let fps = 60;
let emaFps = 60;
let winTime = 0;
let winFrames = 0;
let lowWindows = 0;
let startedAt = performance.now();
let autoQuality = true;

function tick(now) {
  requestAnimationFrame(tick);
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(0.05, Math.max(0.0008, rawDt));
  elapsed += dt;
  renderer.info.reset();

  updatePlayer(dt);
  updateNight(dt);
  updateRig(dt, elapsed);
  camera.updateMatrixWorld();

  world.applyTime(nightMix, elapsed);
  world.setPlayerState(
    { x: player.x, y: player.y, z: player.z, dir: player.dir, step: player.step, moving: player.moving },
    elapsed,
  );
  world.update(elapsed, dt, nightMix, camera);

  renderer.toneMappingExposure = lerp(1.0, 1.16, nightMix);
  post.update(camera, elapsed, nightMix, nightMix * 0.8);

  const sig = `${rig.az.toFixed(2)}_${rig.polar.toFixed(2)}_${rig.radius.toFixed(0)}_${rig.target.x.toFixed(1)}_${rig.target.z.toFixed(1)}_${player.x.toFixed(1)}_${player.z.toFixed(1)}_${nightMix.toFixed(2)}`;
  if (sig !== lastShadowSig && (elapsed - lastShadowTime) > 0.085) {
    renderer.shadowMap.needsUpdate = true;
    lastShadowSig = sig;
    lastShadowTime = elapsed;
  }

  post.renderGlow(camera);
  post.render(dt);

  frames++;
  if (!ready && frames >= 3) {
    ready = true;
    if (loader) {
      loader.classList.add('hide');
      setTimeout(() => {
        if (loader) loader.style.display = 'none';
      }, 700);
    }
    if (window.__TAOYUAN__) window.__TAOYUAN__.ready = true;
  }

  const inst = rawDt > 0.0001 ? 1 / rawDt : 60;
  emaFps = emaFps * 0.92 + Math.min(inst, 240) * 0.08;
  winTime += rawDt;
  winFrames++;
  if (winTime >= 1.0) {
    fps = winFrames / winTime;
    const warming = (now - startedAt) < 2600;
    if (autoQuality && !warming && ready && document.visibilityState === 'visible') {
      if (fps < 33 && qualityScale > 0.68) lowWindows++;
      else lowWindows = Math.max(0, lowWindows - 1);
      if (lowWindows >= 2) {
        qualityScale = Math.max(0.68, qualityScale * 0.88);
        applySize();
        lowWindows = 0;
      }
    }
    winTime = 0;
    winFrames = 0;
  }
}

const api = {
  ready: false,
  toggleTime,
  setNight(on, instant = false) {
    const target = on ? 1 : 0;
    if (nightTarget !== target) toggleTime(instant);
    else if (instant) {
      rawNight = target;
      nightMix = easeInOut(rawNight);
    }
  },
  resetView,
  setView(view = {}) {
    const x = view.x ?? 0;
    const y = view.y ?? 2.4;
    const z = view.z ?? -2.6;
    const az = view.az ?? rig.baseAz;
    const polar = view.polar ?? rig.basePolar;
    const radius = view.radius ?? rig.baseRadius;
    customView = { target: new THREE.Vector3(x, y, z), az, polar, radius };
    rig.azGoal = az;
    rig.polarGoal = polar;
    rig.radiusGoal = radius;
    rig.targetGoal.set(x, y, z);
    rig.target.set(x, y, z);
  },
  moveTo(x, z) {
    const p = nearestWalkable(x, z);
    moveTarget = { x: p.x, z: p.z };
    world.showMarker(p.x, p.z);
    return p;
  },
  teleport(x, z) {
    const p = nearestWalkable(x, z);
    player.x = p.x;
    player.z = p.z;
    moveTarget = null;
    player.y = onBridge(player.x, player.z, 0.14) ? bridgeDeckY(player.x, player.z) : 0;
    return p;
  },
  getState() {
    return {
      ready,
      fps,
      emaFps,
      frames,
      elapsed,
      dpr,
      qualityScale,
      night: nightMix,
      nightTarget,
      mode: nightTarget > 0.5 ? 'night' : 'day',
      player: { x: player.x, y: player.y, z: player.z, dir: player.dir, step: player.step, moving: player.moving },
      camera: { az: rig.az, polar: rig.polar, radius: rig.radius, x: camera.position.x, y: camera.position.y, z: camera.position.z },
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures,
      geometries: renderer.info.memory.geometries,
      bridge: { x: BRIDGE.x, z: BRIDGE.z },
      billboards: world.billboards.length,
      halos: world.halos.length,
      fireflies: world.fireflies.length,
    };
  },
  debug: {
    scene,
    camera,
    renderer,
    world,
    rig,
    player,
    post,
    project(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, visible: v.z < 1 };
    },
    setAutoQuality(v) {
      autoQuality = !!v;
    },
    setQuality(v) {
      qualityScale = clamp(Number(v) || 1, 0.4, 1.5);
      applySize();
    },
  },
};
window.__TAOYUAN__ = api;

syncTimeUI();
requestAnimationFrame((t) => {
  lastTime = t;
  startedAt = performance.now();
  requestAnimationFrame(tick);
});