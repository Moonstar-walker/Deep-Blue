import * as THREE from 'three';
import { GLOBE } from './config.js';
import { clamp, lerp, smoothstep, mulberry32 } from './util.js';
import { groundHeightFast } from './terrain.js';
import { makeSnowflakeTexture, makeSmokeTexture } from './textures.js';

const SNOW_POOL = 900;
const SMOKE_POOL = 44;
const _center = new THREE.Vector3(0, GLOBE.cy, 0);

export function createSnowSystem(scene, snowTex, softDotTex) {
  const rand = mulberry32(20261225);
  const positions = new Float32Array(SNOW_POOL * 3);
  const params = new Float32Array(SNOW_POOL * 3);
  for (let i = 0; i < SNOW_POOL; i++) positions[i * 3 + 1] = -100;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aParams', new THREE.BufferAttribute(params, 3));
  geo.boundingSphere = new THREE.Sphere(_center.clone(), GLOBE.R + 1);

  const uniforms = {
    uTex: { value: snowTex },
    uNight: { value: 0 },
    uScale: { value: 1400 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aParams;
      uniform float uScale;
      varying float vAlpha;
      varying float vAngle;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vAlpha = aParams.y;
        vAngle = aParams.z;
        float sz = aParams.x * uScale / max(0.1, -mv.z);
        gl_PointSize = clamp(sz, 1.5, 64.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform float uNight;
      varying float vAlpha;
      varying float vAngle;
      void main() {
        float c = cos(vAngle);
        float s = sin(vAngle);
        vec2 p = gl_PointCoord - 0.5;
        vec2 r = vec2(c * p.x + s * p.y, -s * p.x + c * p.y) + 0.5;
        if (r.x < 0.0 || r.x > 1.0 || r.y < 0.0 || r.y > 1.0) discard;
        vec4 t = texture2D(uTex, r);
        float a = t.a * vAlpha;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(1.0, 1.0, 1.0), vec3(0.8, 0.88, 1.0), uNight);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.name = 'snowParticles';
  scene.add(points);

  const particles = [];
  for (let i = 0; i < SNOW_POOL; i++) {
    particles.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, fall: 0.5, swayPhase: 0, swayAmp: 0.2, size: 0.1, alpha: 0, fade: 0, angle: 0, rotSpeed: 0.5, landing: 0, seed: rand() });
  }
  const state = {
    level: 1,
    activeCount: 0,
    maxRadius: 0,
    emitted: 0,
    accumulator: 0,
    avgWindX: 0,
    avgWindZ: 0,
    insideViolations: 0,
  };
  const targetFor = (lv) => (lv === 0 ? 0 : lv === 1 ? 235 : 760);
  const maxR = GLOBE.R - 0.34;

  const sphereDist = (x, y, z) => Math.hypot(x, y - GLOBE.cy, z);

  const spawnPos = (p) => {
    for (let attempt = 0; attempt < 18; attempt++) {
      const x = (rand() * 2 - 1) * (GLOBE.R - 0.8);
      const z = (rand() * 2 - 1) * (GLOBE.R - 0.8);
      const y = 3.0 + rand() * 6.2;
      const dx = x;
      const dy = y - GLOBE.cy;
      const dz = z;
      const d = Math.hypot(dx, dy, dz);
      if (d > maxR - 0.1) continue;
      if (y < groundHeightFast(x, z) + 0.35) continue;
      p.x = x;
      p.y = y;
      p.z = z;
      return true;
    }
    p.x = 0;
    p.y = GLOBE.cy + 1.5;
    p.z = 0;
    return true;
  };

  const activate = (p) => {
    spawnPos(p);
    p.active = true;
    p.landing = 0;
    p.size = 0.055 + Math.pow(rand(), 1.5) * 0.125;
    p.alpha = 0;
    p.fade = 0.6 + rand() * 0.75;
    p.fall = 0.5 + rand() * 0.48;
    p.swayPhase = rand() * 6.28;
    p.swayAmp = 0.12 + rand() * 0.22;
    p.angle = rand() * 6.28;
    p.rotSpeed = (rand() - 0.5) * 1.9;
    p.seed = rand();
    p.vx = 0;
    p.vy = -p.fall;
    p.vz = 0;
    state.emitted++;
  };

  const setLevel = (lv) => {
    state.level = clamp(lv, 0, 2);
  };

  const prewarm = () => {
    const target = Math.floor(targetFor(1) * 0.8);
    for (let i = 0; i < target; i++) activate(particles[i]);
    for (let i = 0; i < target; i++) {
      const p = particles[i];
      p.alpha = p.fade * 0.8;
      p.angle = rand() * 6.28;
    }
  };
  prewarm();

  let lastWindX = 0;
  let lastWindZ = 0;
  let windSmoothX = 0;
  let windSmoothZ = 0;

  const update = (dt, t, windVec, nightMix) => {
    uniforms.uNight.value = nightMix;
    lastWindX = windVec.x;
    lastWindZ = windVec.z;
    windSmoothX += (windVec.x - windSmoothX) * (1 - Math.exp(-dt * 2.2));
    windSmoothZ += (windVec.z - windSmoothZ) * (1 - Math.exp(-dt * 2.2));
    const windMag = Math.hypot(windSmoothX, windSmoothZ);
    state.avgWindX = windSmoothX;
    state.avgWindZ = windSmoothZ;

    const target = targetFor(state.level);
    let activeCount = 0;
    for (let i = 0; i < SNOW_POOL; i++) if (particles[i].active) activeCount++;
    let maxRadius = 0;
    let visibleCount = 0;
    let alphaSum = 0;
    let velSumX = 0;
    let velSumZ = 0;
    let velCount = 0;
    if (target > activeCount) {
      const rate = state.level === 2 ? 170 : 90;
      state.accumulator += rate * dt;
      let tries = 0;
      while (state.accumulator >= 1 && activeCount < target && tries < 12) {
        let spawned = false;
        for (let i = 0; i < SNOW_POOL; i++) {
          if (!particles[i].active) {
            activate(particles[i]);
            activeCount++;
            state.accumulator -= 1;
            spawned = true;
            break;
          }
        }
        if (!spawned) {
          state.accumulator = 0;
          break;
        }
        tries++;
      }
      if (state.accumulator > 4) state.accumulator = 4;
    } else {
      state.accumulator = 0;
    }

    activeCount = 0;
    for (let i = 0; i < SNOW_POOL; i++) {
      const p = particles[i];
      const i3 = i * 3;
      if (!p.active) {
        params[i3 + 1] = 0;
        params[i3] = 0;
        positions[i3 + 1] = -100;
        continue;
      }
      activeCount++;
      if (p.landing > 0) {
        p.landing -= dt;
        p.fade = 0.2;
        p.alpha = Math.max(0, p.alpha - dt * p.fade * 4.6);
        if (p.landing <= 0 || p.alpha <= 0.01) {
          p.active = false;
          params[i3 + 1] = 0;
          positions[i3 + 1] = -100;
          continue;
        }
      } else {
        const gust = Math.sin(t * 0.7 + p.seed * 6.28) * 0.12;
        const turb = Math.sin(t * 1.6 + p.swayPhase) * p.swayAmp * (0.5 + windMag * 0.9);
        const targetVx = windSmoothX * (1.35 + p.seed * 0.75) + gust + turb * 0.55;
        const targetVz = windSmoothZ * (1.35 + p.seed * 0.75) + Math.cos(t * 1.25 + p.swayPhase * 1.7) * p.swayAmp * 0.6;
        p.vx += (targetVx - p.vx) * (1 - Math.exp(-dt * 1.8));
        p.vz += (targetVz - p.vz) * (1 - Math.exp(-dt * 1.8));
        p.angle += p.rotSpeed * dt * (1 + windMag * 0.8);
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y -= p.fall * dt * (1 + windMag * 0.1);

        const dx = p.x;
        const dy = p.y - GLOBE.cy;
        const dz = p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > maxR) {
          const k = maxR / dist;
          p.x = dx * k;
          p.y = GLOBE.cy + dy * k;
          p.z = dz * k;
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const vn = p.vx * nx + p.vy * ny + p.vz * nz;
          if (vn > 0) {
            p.vx -= vn * nx;
            p.vy -= vn * ny;
            p.vz -= vn * nz;
          }
          p.vx *= 0.92;
          p.vz *= 0.92;
        }
        const gy = groundHeightFast(p.x, p.z) + 0.045;
        if (p.y <= gy) {
          p.y = gy;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
          p.landing = 0.24;
        } else if (p.y < gy + 0.75) {
          p.alpha = Math.min(p.alpha, 0.35 + (p.y - gy) * 0.85);
        }
        p.alpha = Math.min(p.fade, p.alpha + dt * 2.2);
        if (p.landing <= 0) {
          velSumX += p.vx;
          velSumZ += p.vz;
          velCount++;
        }
      }
      const d = sphereDist(p.x, p.y, p.z);
      if (d > maxRadius) maxRadius = d;
      if (d > maxR + 0.001) state.insideViolations++;
      positions[i3] = p.x;
      positions[i3 + 1] = p.y;
      positions[i3 + 2] = p.z;
      params[i3] = p.size;
      params[i3 + 1] = p.alpha;
      params[i3 + 2] = p.angle;
      if (p.alpha > 0.02) {
        visibleCount++;
        alphaSum += p.alpha;
      }
    }
    state.activeCount = activeCount;
    state.visibleCount = visibleCount;
    state.maxRadius = maxRadius;
    state.avgVelocityX = velCount ? velSumX / velCount : 0;
    state.avgVelocityZ = velCount ? velSumZ / velCount : 0;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aParams.needsUpdate = true;
  };

  return {
    points,
    uniforms,
    setLevel,
    update,
    getState: () => ({
      level: state.level,
      activeCount: state.activeCount,
      visibleCount: state.visibleCount,
      target: targetFor(state.level),
      maxRadius: Number(state.maxRadius.toFixed(3)),
      limitRadius: Number(maxR.toFixed(3)),
      insideViolations: state.insideViolations,
      emitted: state.emitted,
      windX: Number(windSmoothX.toFixed(3)),
      windZ: Number(windSmoothZ.toFixed(3)),
      avgVelocityX: Number((state.avgVelocityX || 0).toFixed(3)),
      avgVelocityZ: Number((state.avgVelocityZ || 0).toFixed(3)),
    }),
    particles,
  };
}

export function createSmokeSystem(scene, smokeTex, chimneyTop) {
  const rand = mulberry32(7331);
  const positions = new Float32Array(SMOKE_POOL * 3);
  const params = new Float32Array(SMOKE_POOL * 3);
  for (let i = 0; i < SMOKE_POOL; i++) positions[i * 3 + 1] = -100;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aParams', new THREE.BufferAttribute(params, 3));
  geo.boundingSphere = new THREE.Sphere(_center.clone(), GLOBE.R + 1);

  const uniforms = {
    uTex: { value: smokeTex },
    uNight: { value: 0 },
    uScale: { value: 1400 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aParams;
      uniform float uScale;
      varying float vAlpha;
      varying float vAngle;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vAlpha = aParams.y;
        vAngle = aParams.z;
        float sz = aParams.x * uScale / max(0.1, -mv.z);
        gl_PointSize = clamp(sz, 2.0, 240.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform float uNight;
      varying float vAlpha;
      varying float vAngle;
      void main() {
        float c = cos(vAngle);
        float s = sin(vAngle);
        vec2 p = gl_PointCoord - 0.5;
        vec2 r = vec2(c * p.x + s * p.y, -s * p.x + c * p.y) + 0.5;
        if (r.x < 0.0 || r.x > 1.0 || r.y < 0.0 || r.y > 1.0) discard;
        float a = texture2D(uTex, r).a * vAlpha;
        if (a < 0.006) discard;
        vec3 col = mix(vec3(0.98, 0.97, 0.95), vec3(0.72, 0.78, 0.94), uNight * 0.6);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.name = 'chimneySmoke';
  scene.add(points);

  const puffs = [];
  for (let i = 0; i < SMOKE_POOL; i++) {
    puffs.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 3.6, size0: 0.14, size1: 0.72, rot: 0, rotSpeed: 0.2, seed: rand(), baseAlpha: 0.5, driftX: 0, driftZ: 0, startX: 0, startZ: 0 });
  }
  const state = { emitted: 0, accumulator: 0, activeCount: 0, avgDriftX: 0, avgDriftZ: 0 };
  const maxR = GLOBE.R - 0.48;

  const emit = (windVec) => {
    let p = null;
    for (let i = 0; i < SMOKE_POOL; i++) {
      if (!puffs[i].active) {
        p = puffs[i];
        break;
      }
    }
    if (!p) return;
    p.active = true;
    p.life = 0;
    p.maxLife = 3.6 + rand() * 1.3;
    const jx = (rand() - 0.5) * 0.05;
    const jz = (rand() - 0.5) * 0.05;
    p.startX = chimneyTop.x + jx;
    p.startZ = chimneyTop.z + jz;
    p.x = p.startX;
    p.y = chimneyTop.y + rand() * 0.03;
    p.z = p.startZ;
    p.vy = 0.32 + rand() * 0.17;
    p.vx = 0;
    p.vz = 0;
    p.size0 = 0.085 + rand() * 0.045;
    p.size1 = 0.38 + rand() * 0.2;
    p.rot = rand() * 6.28;
    p.rotSpeed = (rand() - 0.5) * 0.45;
    p.seed = rand();
    p.baseAlpha = 0.28 + rand() * 0.13;
    p.driftX = 0;
    p.driftZ = 0;
    state.emitted++;
  };

  for (let i = 0; i < 20; i++) {
    emit(new THREE.Vector3(0.3, 0, 0.2));
    const p = puffs[i];
    const age = 0.25 + (i / 20) * 3.4;
    p.life = age;
    p.y += age * 0.4;
    p.x += age * 0.28;
    p.z += age * 0.18;
    p.driftX = p.x - p.startX;
    p.driftZ = p.z - p.startZ;
    if (p.life >= p.maxLife) p.active = false;
  }

  const update = (dt, t, windVec, nightMix) => {
    uniforms.uNight.value = nightMix;
    state.accumulator += dt * 6.2;
    let guard = 0;
    while (state.accumulator >= 1 && guard < 3) {
      emit(windVec);
      state.accumulator -= 1;
      guard++;
    }
    if (state.accumulator > 2) state.accumulator = 2;

    let activeCount = 0;
    let driftSumX = 0;
    let driftSumZ = 0;
    for (let i = 0; i < SMOKE_POOL; i++) {
      const p = puffs[i];
      const i3 = i * 3;
      if (!p.active) {
        params[i3 + 1] = 0;
        positions[i3 + 1] = -100;
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        params[i3 + 1] = 0;
        positions[i3 + 1] = -100;
        continue;
      }
      activeCount++;
      const targetVx = windVec.x * (0.55 + p.seed * 0.35) + Math.sin(t * 1.1 + p.seed * 7) * 0.05;
      const targetVz = windVec.z * (0.55 + p.seed * 0.35) + Math.cos(t * 0.9 + p.seed * 5) * 0.05;
      p.vx += (targetVx - p.vx) * (1 - Math.exp(-dt * 1.35));
      p.vz += (targetVz - p.vz) * (1 - Math.exp(-dt * 1.35));
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt;
      p.vy *= 1 - dt * 0.08;
      p.rot += p.rotSpeed * dt;
      const dx = p.x;
      const dy = p.y - GLOBE.cy;
      const dz = p.z;
      const dist = Math.hypot(dx, dy, dz);
      let edgeFade = 1;
      if (dist > maxR) {
        const k = maxR / dist;
        p.x = dx * k;
        p.y = GLOBE.cy + dy * k;
        p.z = dz * k;
        edgeFade = 0.25;
      }
      const k = p.life / p.maxLife;
      const grow = 1 - Math.pow(1 - k, 2.1);
      const size = lerp(p.size0, p.size1, grow);
      let alpha = p.baseAlpha * smoothstep(0, 0.14, k) * (1 - smoothstep(0.52, 1.0, k)) * edgeFade;
      const nearGlass = smoothstep(GLOBE.R - 1.0, GLOBE.R - 0.2, dist);
      alpha *= 1 - nearGlass * 0.85;
      p.driftX = p.x - p.startX;
      p.driftZ = p.z - p.startZ;
      driftSumX += p.driftX;
      driftSumZ += p.driftZ;
      positions[i3] = p.x;
      positions[i3 + 1] = p.y;
      positions[i3 + 2] = p.z;
      params[i3] = size;
      params[i3 + 1] = alpha;
      params[i3 + 2] = p.rot;
    }
    state.activeCount = activeCount;
    state.avgDriftX = activeCount ? driftSumX / activeCount : 0;
    state.avgDriftZ = activeCount ? driftSumZ / activeCount : 0;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aParams.needsUpdate = true;
  };

  return {
    points,
    uniforms,
    update,
    getState: () => ({
      activeCount: state.activeCount,
      emitted: state.emitted,
      avgDriftX: Number(state.avgDriftX.toFixed(3)),
      avgDriftZ: Number(state.avgDriftZ.toFixed(3)),
      maxRadius: Number(maxR.toFixed(3)),
    }),
  };
}