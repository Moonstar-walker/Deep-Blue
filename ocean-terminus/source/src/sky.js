import * as THREE from 'three';
import { U, createSkyMaterial } from './glsl.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cumulusTexture(seed) {
  const W = 1024;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const r = rng(seed);
  const puffs = [];
  const add = (x, y, rad) => puffs.push([x * W, y * H, rad * H]);
  const nb = 7;
  for (let i = 0; i < nb; i++) {
    const u = i / (nb - 1);
    add(0.16 + 0.68 * u + (r() - 0.5) * 0.03, 0.8 + (r() - 0.5) * 0.02, 0.095 + r() * 0.03);
  }
  const tower = (cx, half, layers, y0, span) => {
    for (let l = 0; l < layers; l++) {
      const y = y0 - l * (span / layers);
      const n = Math.max(2, Math.round(half * 34));
      for (let k = 0; k < n; k++) add(cx + (r() - 0.5) * 2 * half, y + (r() - 0.5) * 0.045, 0.06 + r() * 0.04);
      half *= 0.8 + r() * 0.08;
      cx += (r() - 0.5) * 0.05;
    }
  };
  tower(0.38 + r() * 0.24, 0.17 + r() * 0.04, 5 + Math.floor(r() * 2), 0.69, 0.5);
  tower(0.22 + r() * 0.08, 0.09, 3, 0.67, 0.26);
  tower(0.7 + r() * 0.08, 0.09, 3, 0.67, 0.3);
  puffs.sort((a, b) => b[1] - a[1]);
  // solid silhouette
  g.fillStyle = '#ffffff';
  for (const [x, y, rad] of puffs) {
    g.beginPath();
    g.arc(x, y, rad, 0, 6.2832);
    g.fill();
  }
  // billow shading: only the lower part of every puff falls into shadow (the texture stores lit amount)
  g.globalCompositeOperation = 'source-atop';
  for (const [x, y, rad] of puffs) {
    const gr = g.createRadialGradient(x, y - rad * 0.7, rad * 0.25, x, y - rad * 0.35, rad * 1.45);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0)');
    gr.addColorStop(0.76, 'rgba(0,0,0,0.3)');
    gr.addColorStop(1, 'rgba(0,0,0,0.7)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad * 1.02, 0, 6.2832);
    g.fill();
  }
  // re-light the crown of every puff so the billows read as one soft mass
  for (const [x, y, rad] of puffs) {
    const gr = g.createRadialGradient(x, y - rad * 0.45, 0, x, y - rad * 0.3, rad * 0.95);
    gr.addColorStop(0, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad, 0, 6.2832);
    g.fill();
  }
  const lg = g.createLinearGradient(0, H * 0.3, 0, H * 0.95);
  lg.addColorStop(0, 'rgba(0,0,0,0)');
  lg.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  lg.addColorStop(1, 'rgba(0,0,0,0.7)');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  const bg = g.createLinearGradient(0, H * 0.85, 0, H * 0.94);
  bg.addColorStop(0, 'rgba(0,0,0,0)');
  bg.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = bg;
  g.fillRect(0, H * 0.85, W, H * 0.15);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const og = out.getContext('2d');
  og.filter = 'blur(1.6px)';
  og.drawImage(cv, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.anisotropy = 4;
  return tex;
}

function ridgeTexture(seed) {
  const W = 2048;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const r = rng(seed);
  const layers = [
    { base: 0.5, amp: 0.3, col: [205, 222, 242], f: 0.0022 },
    { base: 0.66, amp: 0.22, col: [186, 208, 236], f: 0.0034 },
    { base: 0.82, amp: 0.14, col: [166, 194, 228], f: 0.0052 },
  ];
  layers.forEach((L, li) => {
    const ph = [r() * 100, r() * 100, r() * 100, r() * 100];
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const u = (x / W) * Math.PI * 2;
      const n =
        Math.sin(u * 3 + ph[0]) * 0.5 + Math.sin(u * 7 + ph[1]) * 0.28 + Math.sin(u * 17 + ph[2]) * 0.14 + Math.sin(u * 41 + ph[3]) * 0.06 + Math.sin(u * 89 + ph[1]) * 0.03;
      const y = H * (L.base - L.amp * (0.5 + 0.5 * n));
      g.lineTo(x, y);
    }
    g.lineTo(W, H);
    g.closePath();
    const gr = g.createLinearGradient(0, H * (L.base - L.amp), 0, H);
    const [cr, cg, cb] = L.col;
    gr.addColorStop(0, `rgb(${cr},${cg},${cb})`);
    gr.addColorStop(0.7, `rgb(${cr + 8},${cg + 6},${cb + 2})`);
    gr.addColorStop(1, `rgb(${cr + 14},${cg + 10},${cb + 4})`);
    g.fillStyle = gr;
    g.fill();
    void li;
  });
  g.globalCompositeOperation = 'destination-out';
  const fade = g.createLinearGradient(0, H * 0.86, 0, H * 0.99);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade;
  g.fillRect(0, H * 0.86, W, H * 0.14);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function createSky(scene) {
  const group = new THREE.Group();
  const skyMat = createSkyMaterial();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  // distant pale-blue ridges
  const ridgeMat = new THREE.MeshBasicMaterial({ map: ridgeTexture(77), transparent: true, depthWrite: false, fog: false, side: THREE.BackSide });
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(7800, 7800, 620, 96, 1, true), ridgeMat);
  ridge.position.y = 290;
  ridge.renderOrder = -8;
  group.add(ridge);

  // towering cumulus: the texture stores lit amount (white = lit, dark = shaded)
  const r = rng(20260618);
  const textures = [cumulusTexture(11), cumulusTexture(29), cumulusTexture(47), cumulusTexture(83)];
  const cloudUniforms = { uCloudLit: U.uCloudLit, uCloudShade: U.uCloudShade, uOpacity: { value: 1 } };
  const cloudMats = textures.map(
    (tex) =>
      new THREE.ShaderMaterial({
        uniforms: { map: { value: tex }, ...cloudUniforms },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform sampler2D map; uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform float uOpacity; varying vec2 vUv; void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(mix(uCloudShade, uCloudLit, t.r), t.a * uOpacity); }',
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
  );
  const clouds = [];
  const place = (azDeg, dist, base, width, texIdx, flip) => {
    const a = THREE.MathUtils.degToRad(azDeg);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cloudMats[texIdx % cloudMats.length]);
    const w = width;
    const h = w * 0.5;
    m.scale.set(flip ? -w : w, h, 1);
    m.position.set(Math.sin(a) * dist, base + h * 0.46, -Math.cos(a) * dist);
    m.renderOrder = -6;
    m.userData.speed = 0.6 + r() * 0.8;
    m.userData.az = a;
    m.userData.dist = dist;
    group.add(m);
    clouds.push(m);
  };
  place(9, 6600, 300, 3000, 0, false);
  place(-34, 7200, 320, 2600, 1, true);
  place(50, 6400, 280, 2800, 2, false);
  place(-70, 6800, 300, 3000, 3, false);
  place(96, 7000, 280, 2600, 1, false);
  place(-108, 6600, 300, 2800, 0, true);
  place(140, 7200, 280, 3000, 2, true);
  place(-150, 6800, 300, 2600, 3, true);
  place(182, 7000, 280, 3200, 0, false);
  scene.add(group);

  const pmrem = { gen: null, rt: null };
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyMat);
  envScene.add(envDome);
  const envSea = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: 0x2a6fb0 }));
  envSea.rotation.x = -Math.PI / 2;
  envSea.position.y = -0.5;
  envScene.add(envSea);

  return {
    group,
    clouds,
    textures,
    cloudMats,
    update(camera, dt, env) {
      group.position.set(camera.position.x, 0, camera.position.z);
      dome.position.y = camera.position.y;
      for (const c of clouds) {
        c.userData.az += (dt * c.userData.speed) / c.userData.dist;
        const a = c.userData.az;
        c.position.x = Math.sin(a) * c.userData.dist;
        c.position.z = -Math.cos(a) * c.userData.dist;
        c.lookAt(camera.position.x, c.position.y, camera.position.z);
      }
      cloudUniforms.uOpacity.value = 1 - 0.85 * env.current.rain;
      ridgeMat.color.copy(env.current.haze).multiplyScalar(0.93);
      ridgeMat.opacity = 0.9;
      ridge.rotation.y += dt * 0.0006;
    },
    updateEnvMap(renderer, env) {
      if (!pmrem.gen) pmrem.gen = new THREE.PMREMGenerator(renderer);
      envSea.material.color.copy(env.current.deep).lerp(env.current.horizon, 0.45);
      const rt = pmrem.gen.fromScene(envScene, 0.03);
      if (pmrem.rt) pmrem.rt.dispose();
      pmrem.rt = rt;
      return rt.texture;
    },
  };
}
