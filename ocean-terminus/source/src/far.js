import * as THREE from 'three';
import { U } from './glsl.js';
import { rng } from './sky.js';

function hullGeometry() {
  const pos = [];
  const idx = [];
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = -1 + (2 * i) / N;
    const hw = 1.15 * (1 - Math.pow(Math.abs(t), 2.3));
    const dep = 0.55 * (1 - Math.pow(Math.abs(t), 2));
    const sheer = 0.55 + 0.22 * t * t;
    const pts = [[-hw, sheer], [-hw * 0.86, 0.12], [0, -dep], [hw * 0.86, 0.12], [hw, sheer]];
    for (const p of pts) pos.push(p[0], p[1], t * 3.4);
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < 4; j++) {
      const a = i * 5 + j;
      const b = a + 1;
      const c = a + 5;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    // deck
    const a = i * 5;
    idx.push(a, a + 5, a + 4, a + 4, a + 5, a + 9);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createFar(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const r = rng(31337);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  const color = new THREE.Color();

  // ---------------------------------------------------------------- lighthouse
  const LX = -180;
  const LZ = -460;
  const lh = new THREE.Group();
  lh.position.set(LX, 0, LZ);
  group.add(lh);
  const moundGeo = new THREE.IcosahedronGeometry(1, 5);
  const mp = moundGeo.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i);
    const y = mp.getY(i);
    const z = mp.getZ(i);
    const n = 1 + 0.16 * Math.sin(x * 4.1 + z * 2.3) * Math.cos(y * 3.7 + x) + 0.1 * Math.sin(z * 7.3 + x * 5.1);
    mp.setXYZ(i, x * n * 27, Math.max(-0.3, y * n * 9), z * n * 22);
  }
  moundGeo.computeVertexNormals();
  const mound = new THREE.Mesh(moundGeo, std({ color: '#8c877f', roughness: 0.95, flatShading: true }));
  mound.position.y = -1.5;
  lh.add(mound);
  const bandTex = (() => {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#fbf8f0';
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = '#d8483c';
    g.fillRect(0, 78, 64, 46);
    g.fillRect(0, 168, 64, 40);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.3, 24, 28, 1), std({ map: bandTex, roughness: 0.6 }));
  tower.position.y = 5.5 + 12;
  lh.add(tower);
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.0, 0.35, 28), std({ color: '#3c4a52', roughness: 0.6 }));
  gallery.position.y = 29.6;
  lh.add(gallery);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.05, 6, 32), std({ color: '#3c4a52' }));
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 30.7;
  lh.add(rail);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff3c8', emissive: '#ffe9a8', emissiveIntensity: 0.3, roughness: 0.2 });
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 14), lampMat);
  lantern.position.y = 31.1;
  lh.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.9, 14), std({ color: '#c8402f', roughness: 0.5 }));
  cap.position.y = 33.35;
  lh.add(cap);
  const house = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 5.5), std({ color: '#fbf8f0', roughness: 0.7 }));
  house.position.set(7.5, 7, 2);
  house.rotation.y = 0.4;
  lh.add(house);
  const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.4, 4), std({ color: '#c8402f', roughness: 0.6 }));
  houseRoof.position.set(7.5, 10.2, 2);
  houseRoof.rotation.y = 0.4 + Math.PI / 4;
  houseRoof.scale.set(1.1, 1, 0.85);
  lh.add(houseRoof);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#fff2c4') } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv; void main() { float a = pow(vUv.y, 1.3) * (1.0 - smoothstep(0.93, 1.0, vUv.y)) * uOpacity; gl_FragColor = vec4(uColor * a, a); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const beams = new THREE.Group();
  beams.position.y = 31.1;
  for (const dir of [1, -1]) {
    const cone = new THREE.CylinderGeometry(0.6, 15, 260, 18, 1, true);
    cone.translate(0, -130, 0);
    cone.rotateZ((dir * Math.PI) / 2);
    const m = new THREE.Mesh(cone, beamMat);
    m.frustumCulled = false;
    beams.add(m);
  }
  lh.add(beams);

  // ---------------------------------------------------------------- islands
  const island = (x, z, rx, ry, rz, seed) => {
    const N = 56;
    const geo = new THREE.PlaneGeometry(2, 2, N, N);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 3);
    const sand = new THREE.Color('#e6d6a8');
    const grass = new THREE.Color('#78b860');
    const dark = new THREE.Color('#4f9050');
    const rock = new THREE.Color('#aaa394');
    const rr = rng(Math.floor(seed * 1000));
    const lobes = [[0, 0, 1, 1]];
    for (let k = 0; k < 3; k++) lobes.push([(rr() - 0.5) * 1.1, (rr() - 0.5) * 1.1, 0.3 + rr() * 0.3, 0.5 + rr() * 0.5]);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const v = p.getZ(i);
      const rad = Math.hypot(u, v);
      const base = Math.pow(Math.max(0, 1 - rad * rad), 1.6);
      let lobe = 0;
      for (const [lx, lz, lw, lh] of lobes) lobe = Math.max(lobe, lh * Math.max(0, 1 - Math.pow(Math.hypot(u - lx, v - lz) / lw, 2)));
      const n = 1 + 0.14 * Math.sin(u * 5 + seed) * Math.cos(v * 4.3 + seed * 2) + 0.06 * Math.sin(u * 11 + v * 9 + seed);
      const h = base * (0.4 + 0.6 * lobe) * ry * n;
      p.setXYZ(i, u * rx, h - 0.8, v * rz);
      const f = h / ry;
      if (f < 0.035) color.copy(sand);
      else if (f < 0.13) color.copy(rock).lerp(grass, (f - 0.035) / 0.095);
      else color.copy(grass).lerp(dark, Math.min(1, (f - 0.13) * 1.8 + 0.25 * Math.sin(u * 9 + v * 7 + seed)));
      col[i * 3] = color.r;
      col[i * 3 + 1] = color.g;
      col[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, std({ vertexColors: true, roughness: 1 }));
    m.position.set(x, 0, z);
    m.rotation.y = seed;
    group.add(m);
  };
  island(760, -1650, 330, 150, 210, 1.3);
  island(-1150, -980, 260, 95, 190, 2.9);
  island(1650, -520, 380, 120, 240, 4.4);
  island(-640, -2500, 420, 190, 260, 5.8);
  island(300, 1750, 300, 110, 220, 7.1);

  // ---------------------------------------------------------------- sailboats
  const hullGeo = hullGeometry();
  const hullMat = std({ color: '#fbf8f0', roughness: 0.5, side: THREE.DoubleSide });
  const sailMat = std({ color: '#fffaf0', roughness: 0.9, side: THREE.DoubleSide });
  const mastMat = std({ color: '#7a5a3c', roughness: 0.7 });
  const boats = [];
  const boat = (cx, cz, radius, speed, phase, sail) => {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.scale.setScalar(1.5);
    g.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 11, 8), mastMat);
    mast.position.set(0, 6.2, 0.4);
    g.add(mast);
    const main = new THREE.BufferGeometry();
    main.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0.3, 0, 11.4, 0.35, 0.5, 1.7, -4.4, 0, 1.6, 0.3, 0.5, 1.7, -4.4, 0.12, 1.9, -2.0], 3));
    main.computeVertexNormals();
    g.add(new THREE.Mesh(main, sailMat));
    const jib = new THREE.BufferGeometry();
    jib.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.5, 0.6, 0, 10.2, 0.45, -0.35, 1.4, 4.9, 0, 1.5, 0.6, -0.35, 1.4, 4.9, -0.1, 1.6, 2.7], 3));
    jib.computeVertexNormals();
    g.add(new THREE.Mesh(jib, sailMat));
    if (sail) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.16, 10.3), std({ color: sail, roughness: 0.5 }));
      stripe.position.y = 0.75;
      g.add(stripe);
    }
    group.add(g);
    boats.push({ g, cx, cz, radius, speed, phase });
  };
  boat(150, -300, 90, 0.022, 0.4, '#2f7fb8');
  boat(-95, -640, 130, -0.016, 2.1, '#d8483c');
  boat(420, -980, 180, 0.012, 4.0, '#2f9a7a');

  // ---------------------------------------------------------------- seabirds
  const BN = 54;
  const bCenter = new Float32Array(BN * 3);
  const bParam = new Float32Array(BN * 4);
  const flocks = [
    [-40, 24, -70, 46, 0.2],
    [70, 34, -190, 70, -0.14],
    [10, 52, 70, 60, 0.17],
  ];
  for (let i = 0; i < BN; i++) {
    const f = flocks[i % flocks.length];
    bCenter.set([f[0] + (r() - 0.5) * 26, f[1] + (r() - 0.5) * 12, f[2] + (r() - 0.5) * 26], i * 3);
    bParam.set([f[3] * (0.75 + r() * 0.5), f[4] * (0.85 + r() * 0.3), r() * 6.283, 0.8 + r() * 0.5], i * 4);
  }
  const birdGeo = new THREE.InstancedBufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.32, -1.15, 0, -0.1, 0, 0, -0.28, 0, 0, 0.32, 0, 0, -0.28, 1.15, 0, -0.1], 3));
  birdGeo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(bCenter, 3));
  birdGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(bParam, 4));
  birdGeo.instanceCount = BN;
  const tint = { value: new THREE.Color(1, 1, 1) };
  const birdMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uTint: tint },
    vertexShader: /* glsl */ `
      attribute vec3 aCenter;
      attribute vec4 aParam;
      uniform float uTime;
      varying float vW;
      void main() {
        float a = uTime * aParam.y + aParam.z;
        vec3 c = aCenter + vec3(cos(a) * aParam.x, sin(a * 1.7 + aParam.z) * 3.0, sin(a) * aParam.x);
        float dir = sign(aParam.y);
        vec3 fwd = vec3(-sin(a) * dir, 0.0, cos(a) * dir);
        vec3 right = vec3(fwd.z, 0.0, -fwd.x);
        vec3 q = position * aParam.w;
        float flap = sin(uTime * 6.5 + aParam.z * 9.0);
        q.y += abs(q.x) * flap * 0.55;
        vW = abs(position.x);
        vec3 p = c + right * q.x + vec3(0.0, q.y, 0.0) + fwd * q.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uTint; varying float vW; void main() { gl_FragColor = vec4(uTint * mix(vec3(1.0), vec3(0.42, 0.45, 0.5), smoothstep(0.55, 1.0, vW)), 1.0); }',
    side: THREE.DoubleSide,
    fog: false,
  });
  const birds = new THREE.Mesh(birdGeo, birdMat);
  birds.frustumCulled = false;
  group.add(birds);

  return {
    update(dt, camera, env) {
      const L = env.current.lights;
      lampMat.emissiveIntensity = 0.3 + 4.5 * L;
      beamMat.uniforms.uOpacity.value = 0.13 * L;
      beams.visible = L > 0.05;
      beams.rotation.y += dt * 0.42;
      const t = U.uTime.value;
      for (const b of boats) {
        const a = b.phase + t * b.speed;
        b.g.position.set(b.cx + Math.cos(a) * b.radius, Math.sin(t * 0.8 + b.phase) * 0.12, b.cz + Math.sin(a) * b.radius);
        b.g.rotation.set(Math.sin(t * 0.7 + b.phase) * 0.04, -a + (b.speed > 0 ? Math.PI : 0), Math.sin(t * 0.9 + b.phase * 2) * 0.06);
      }
      const c = env.current;
      tint.value.copy(c.skyAmb).multiplyScalar(0.8 * c.ambInt).add(color.copy(c.sunCol).multiplyScalar(0.3 * c.sunInt));
    },
  };
}
