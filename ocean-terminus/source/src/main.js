import * as THREE from 'three';
import './style.css';
import { U } from './glsl.js';
import { Environment, PRESETS, PRESET_ORDER } from './env.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { PostFX } from './post.js';
import { CameraRig, VIEWS } from './camera.js';
import { createTrain } from './train.js';
import { createStation } from './station.js';
import { createFlora } from './flora.js';
import { createFar } from './far.js';
import { createUI } from './ui.js';
import { AmbientAudio } from './audio.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(0x0a4f9e, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd6eeff, 0.00024);
const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 20000);

const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -44;
sc.right = 44;
sc.top = 44;
sc.bottom = -44;
sc.near = 1;
sc.far = 340;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
scene.add(sun);
scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
scene.add(hemi);

const env = new Environment();
const sky = createSky(scene);
const ocean = createOcean(scene);
const train = createTrain(scene);
train.holdFade = 0.5; // compile the faded material variants during the first frames instead of hitching later
const culled = [];
train.group.traverse((o) => {
  culled.push([o, o.frustumCulled]);
  o.frustumCulled = false;
});
const station = createStation(scene);
const flora = createFlora(scene, station);
const far = createFar(scene);
const post = new PostFX(renderer);
const rig = new CameraRig(camera, canvas);
rig.trainState = () => ({ z: train.state.z, dir: train.state.dir, y: train.group.position.y, speed: train.state.speed });
const audio = new AmbientAudio();

env.onEnvMap = () => {
  scene.environment = sky.updateEnvMap(renderer, env);
};
scene.environment = sky.updateEnvMap(renderer, env);

const ui = createUI({
  views: VIEWS,
  presets: PRESET_ORDER.map((name) => ({ name, label: PRESETS[name].label })),
  onView: (i) => rig.setView(i),
  onEnv: (name) => env.set(name),
  onPhoto: () => {},
  onSound: () => audio.toggle(),
});
rig.onMode = (v) => ui.setView(VIEWS.indexOf(v));

const STATUS = {
  tunnel: '隧道内待发',
  arrive: '进站中',
  depart: '驶向海天尽头',
  far: '海天交界',
  return: '返程进站',
  tunnelOut: '驶入隧道',
};

let quality = 1;
let qualityLocked = false;
let goodSeconds = 0;
let lastFps = 0;
const size = { w: 2, h: 2 };

function resize() {
  const w = Math.max(2, window.innerWidth);
  const h = Math.max(2, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  size.w = Math.max(2, Math.round(w * dpr * quality));
  size.h = Math.max(2, Math.round(h * dpr * quality));
  post.setSize(size.w, size.h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  ocean.waterMat.uniforms.tScene.value = post.sceneRT.texture;
  ocean.waterMat.uniforms.tDepth.value = post.sceneRT.depthTexture;
  ocean.waterMat.uniforms.uTexel.value.set(1 / size.w, 1 / size.h);
}
window.addEventListener('resize', resize);
resize();

const focus = new THREE.Vector3();
function applyEnv() {
  const c = env.current;
  sun.color.copy(c.sunCol);
  sun.intensity = c.sunInt;
  hemi.color.copy(c.skyAmb);
  hemi.groundColor.copy(c.groundAmb);
  hemi.intensity = c.ambInt;
  scene.environmentIntensity = c.envInt;
  scene.fog.color.copy(c.haze);
  scene.fog.density = c.fogK;
  renderer.setClearColor(c.deep, 1);
  post.strength = c.bloom;
}

let last = performance.now();
let acc = 0;
let frames = 0;
let accTime = 0;
let warmFrames = 3;

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, Math.max(0.0001, rawDt));
  U.uTime.value += dt;
  env.update(dt);
  applyEnv();
  train.update(dt, env, { h: size.h, fov: camera.fov });
  if (warmFrames > 0 && --warmFrames === 0) {
    train.holdFade = null;
    for (const [o, v] of culled) o.frustumCulled = v;
  }
  station.update(dt, env);
  rig.update(dt);
  flora.update(dt, camera, env);
  far.update(dt, camera, env);
  sky.update(camera, dt, env);
  ocean.update(camera, env);
  audio.update(dt, train.state, env, camera);
  const st = train.state;
  const dwell = st.phase === 'dwell' || st.phase === 'dwell2';
  ui.setStatus(`列车 · ${dwell ? (st.door > 0.05 ? '停靠 · 车门开启' : '停靠 · 车门关闭') : STATUS[st.phase] || ''}`, Math.abs(st.speed) > 0.3);
  ui.update(dt);

  // shadow frustum follows the subject of the shot
  focus.copy(rig.mode === 'follow' || rig.mode === 'cabin' ? train.group.position : camera.position);
  focus.x = THREE.MathUtils.clamp(focus.x, -60, 60);
  focus.z = THREE.MathUtils.clamp(focus.z, -150, 90);
  focus.y = 0;
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(env.lightDir, 170);

  renderer.shadowMap.needsUpdate = true;
  post.renderOpaque(scene, camera);
  post.composite(scene, camera);
  post.final.uniforms.uFade.value = rig.fade;
  post.finish(env.current.exposure, env.current.sat);
  if (!window.__sceneShown) {
    window.__sceneShown = true;
    document.getElementById('loading')?.remove();
  }

  if (!qualityLocked) {
    acc += rawDt;
    frames++;
    accTime += rawDt;
    if (accTime > 0.8 && U.uTime.value > 2.5) {
      const fps = frames / acc;
      lastFps = fps;
      if (fps < 36 && quality > 0.5) {
        quality = Math.max(0.5, quality - (fps < 28 ? 0.15 : 0.08));
        goodSeconds = 0;
        resize();
      } else if (fps > 55 && quality < 1) {
        goodSeconds++;
        if (goodSeconds >= 3) {
          quality = Math.min(1, quality + 0.05);
          goodSeconds = 0;
          resize();
        }
      } else {
        goodSeconds = 0;
      }
      acc = 0;
      frames = 0;
      accTime = 0;
    }
  }
}
requestAnimationFrame(frame);

window.__scene = {
  ready: true,
  info: () => ({
    quality: Number(quality.toFixed(2)),
    mode: rig.mode,
    view: rig.view,
    env: env.name,
    cam: camera.position.toArray().map((v) => Number(v.toFixed(2))),
    train: { ...train.state },
    fps: Number(lastFps.toFixed(1)),
    calls: renderer.info.render.calls,
    tris: renderer.info.render.triangles,
  }),
  setEnv: (name, instant = true) => env.set(name, instant),
  setView: (i, instant = true) => {
    rig.setView(i, instant);
    rig.snap();
  },
  setMode: (name) => rig.setMode(name),
  setQuality: (q) => {
    if (q > 0) {
      quality = q;
      qualityLocked = true;
    } else {
      qualityLocked = false;
    }
    resize();
  },
  setEnvUi: (name) => ui.setEnv(name),
  setTrain: (phase) => train.debugSet(phase),
  setClock: (t) => train.setClock(t),
  setCine: (i, u = 0) => {
    rig.setView(6, true);
    rig.cine.i = i;
    rig.cine.t = u * 12;
    rig.fade = 0;
  },
  setUI: (v) => ui.setVisible(v),
  debug: { scene, camera, rig, train, THREE },
  debugTex: (i) => sky.textures[i].image.toDataURL('image/png'),
  snap: () => rig.snap(),
  bench: (sec) =>
    new Promise((done) => {
      const times = [];
      let prev = performance.now();
      const t0 = prev;
      const tick = (now) => {
        times.push(now - prev);
        prev = now;
        if (now - t0 < sec * 1000) requestAnimationFrame(tick);
        else {
          times.sort((a, b) => a - b);
          const sum = times.reduce((a, b) => a + b, 0);
          done({ fps: (times.length * 1000) / sum, p95Ms: times[Math.floor(times.length * 0.95)], worstMs: times[times.length - 1], quality });
        }
      };
      requestAnimationFrame(tick);
    }),
};
