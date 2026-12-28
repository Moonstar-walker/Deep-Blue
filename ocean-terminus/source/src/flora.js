import * as THREE from 'three';
import { U } from './glsl.js';
import { groundHeight } from './ocean.js';
import { rng } from './sky.js';

const PY = 1.45;

function growTree(r, height, spread, lean) {
  const branches = [];
  const tips = [];
  const grow = (start, dir, len, rad, depth) => {
    const pts = [start.clone()];
    const d = dir.clone();
    let p = start.clone();
    const n = 4;
    for (let i = 0; i < n; i++) {
      d.x += (r() - 0.5) * 0.34;
      d.z += (r() - 0.5) * 0.34;
      d.y += depth === 0 ? 0.05 : depth === 1 ? 0.02 : -0.05 + (r() - 0.5) * 0.15;
      d.normalize();
      p = p.clone().addScaledVector(d, len / n);
      pts.push(p);
    }
    branches.push({ pts, r0: rad, r1: rad * 0.5 });
    if (depth >= 2) {
      tips.push(p.clone(), pts[2].clone(), pts[3].clone());
      return;
    }
    const kids = depth === 0 ? 3 + Math.floor(r() * 2) : 2 + Math.floor(r() * 2);
    const base = depth === 0 ? 0.55 + r() * 0.2 : 0.45 + r() * 0.3;
    for (let k = 0; k < kids; k++) {
      const t = base + (1 - base) * (k / Math.max(1, kids - 1)) * (0.6 + r() * 0.4);
      const sp = pts[Math.min(n, Math.max(1, Math.round(t * n)))];
      const ang = (k / kids) * Math.PI * 2 + r() * 1.2;
      const out = depth === 0 ? spread * (0.55 + r() * 0.4) : spread * 0.42 * (0.6 + r() * 0.6);
      const nd = new THREE.Vector3(Math.cos(ang) * out, (depth === 0 ? 0.8 : 0.42) * (0.6 + r() * 0.7), Math.sin(ang) * out).normalize();
      grow(sp, nd, len * 0.62 * (0.8 + r() * 0.4), rad * 0.55, depth + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(lean[0], 1, lean[1]).normalize(), height * 0.5, 0.2 + height * 0.016, 0);
  return { branches, tips };
}

function branchGeometry(branches) {
  const pos = [];
  const nor = [];
  const idx = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3(1, 0, 0);
  const segs = 8;
  const sides = 6;
  for (const b of branches) {
    const curve = new THREE.CatmullRomCurve3(b.pts);
    const base = pos.length / 3;
    const n1 = new THREE.Vector3();
    const n2 = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const c = curve.getPoint(t);
      const tan = curve.getTangent(t);
      n1.crossVectors(tan, Math.abs(tan.y) > 0.9 ? side : up).normalize();
      n2.crossVectors(tan, n1).normalize();
      const rad = b.r0 + (b.r1 - b.r0) * t;
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const dx = n1.x * Math.cos(a) + n2.x * Math.sin(a);
        const dy = n1.y * Math.cos(a) + n2.y * Math.sin(a);
        const dz = n1.z * Math.cos(a) + n2.z * Math.sin(a);
        pos.push(c.x + dx * rad, c.y + dy * rad, c.z + dz * rad);
        nor.push(dx, dy, dz);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let s = 0; s < sides; s++) {
        const a = base + i * sides + s;
        const b2 = base + i * sides + ((s + 1) % sides);
        const c = base + (i + 1) * sides + ((s + 1) % sides);
        const d = base + (i + 1) * sides + s;
        idx.push(a, b2, c, a, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}

// cluster of blossoms (or leaves) on a transparent card
function foliageTexture(kind, seed) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext('2d');
  const r = rng(seed);
  const n = kind === 'sakura' ? 64 : 80;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.2832;
    const d = Math.sqrt(r()) * 106;
    const x = 128 + Math.cos(a) * d;
    const y = 128 + Math.sin(a) * d;
    if (kind === 'sakura') {
      const s = 9 + r() * 7;
      const rot = r() * 6.2832;
      g.fillStyle = ['#ffe6ee', '#ffd3e2', '#ffc4d9', '#fff2f6', '#ffb8d0'][Math.floor(r() * 5)];
      for (let k = 0; k < 5; k++) {
        const pa = rot + k * 1.2566;
        g.beginPath();
        g.ellipse(x + Math.cos(pa) * s * 0.55, y + Math.sin(pa) * s * 0.55, s * 0.56, s * 0.38, pa, 0, 6.2832);
        g.fill();
      }
      g.fillStyle = '#ef86ac';
      g.beginPath();
      g.arc(x, y, s * 0.2, 0, 6.2832);
      g.fill();
    } else {
      const s = 10 + r() * 9;
      const rot = r() * 6.2832;
      g.fillStyle = ['#6fb04e', '#5a9a45', '#86c05c', '#4f8f44', '#9bd070'][Math.floor(r() * 5)];
      g.beginPath();
      g.ellipse(x, y, s, s * 0.5, rot, 0, 6.2832);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFlora(scene, station) {
  const r = rng(777);
  const group = new THREE.Group();
  scene.add(group);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const lift = { value: 0.16 };

  // ---------------------------------------------------------------- trees
  const bark = [];
  const cards = { sakura: [], green: [] };
  const pink = ['#ffffff', '#fff0f5', '#ffe4ee', '#ffd6e4', '#ffeef3'];
  const green = ['#ffffff', '#eef7e6', '#e2f0d8', '#f4faee'];
  const addTree = (x, z, height, spread, lean, kind) => {
    const y = groundHeight(x, z);
    if (y < 0.7) return;
    const tree = growTree(r, height, spread, lean);
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const b of tree.branches) bark.push({ pts: b.pts.map((p) => p.clone().add(new THREE.Vector3(x, y, z))), r0: b.r0, r1: b.r1 });
    for (const t of tree.tips) {
      cx += t.x;
      cy += t.y;
      cz += t.z;
    }
    cx = x + cx / tree.tips.length;
    cy = y + cy / tree.tips.length;
    cz = z + cz / tree.tips.length;
    const pal = kind === 'sakura' ? pink : green;
    const count = kind === 'sakura' ? 26 : 14;
    const size = kind === 'sakura' ? [0.62, 1.1] : [0.9, 1.5];
    for (const tip of tree.tips) {
      for (let k = 0; k < count; k++) {
        const a = r() * Math.PI * 2;
        const b = Math.acos(2 * r() - 1);
        const d = 0.25 + r() * (kind === 'sakura' ? 1.15 : 1.0);
        const qx = tip.x + x + Math.sin(b) * Math.cos(a) * d;
        const qy = tip.y + y + Math.cos(b) * d * 0.8;
        const qz = tip.z + z + Math.sin(b) * Math.sin(a) * d;
        if (kind === 'sakura' && Math.hypot(qx - 4.8, qz - 31) < 6.5) continue;
        cards[kind].push([qx, qy, qz, cx, cy, cz, size[0] + r() * (size[1] - size[0]), pal[Math.floor(r() * pal.length)]]);
      }
    }
  };
  const sakura = [
    [12.8, 23, 7.2, 5.6, [-0.5, -0.05]],
    [10.2, -32.5, 6.4, 5.0, [-0.3, 0.1]],
    [-7.5, 8, 6.0, 4.6, [0.2, 0]],
    [-8.5, -21, 5.6, 4.4, [0.25, 0.1]],
    [22.5, 12, 6.2, 4.8, [0, 0]],
    [23.5, -7, 5.8, 4.6, [0, 0]],
    [-9, 68, 6.0, 4.8, [0.1, -0.1]],
    [10, 64, 6.4, 5.0, [-0.1, -0.1]],
    [31, 30, 5.6, 4.4, [0, 0]],
    [-22, 40, 5.4, 4.2, [0, 0]],
    [34, -18, 5.2, 4.0, [0, 0]],
    [-18, -8, 5.0, 4.0, [0, 0]],
  ];
  for (const s of sakura) addTree(s[0], s[1], s[2], s[3], s[4], 'sakura');
  for (let i = 0; i < 40; i++) {
    const x = 6 + (r() - 0.5) * 124;
    const z = 128 + (r() - 0.5) * 92;
    if (Math.abs(x) < 6 || groundHeight(x, z) < 2.2) continue;
    addTree(x, z, 4.2 + r() * 2.4, 3.2 + r() * 1.6, [0, 0], r() < 0.3 ? 'sakura' : 'green');
  }
  const barkMesh = new THREE.Mesh(branchGeometry(bark), new THREE.MeshStandardMaterial({ color: '#4d382e', roughness: 0.92, side: THREE.DoubleSide }));
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  group.add(barkMesh);
  const cardGeo = new THREE.PlaneGeometry(1, 1);
  for (const p of station.planters) {
    for (let k = 0; k < 30; k++) {
      cards.green.push([p.x + (r() - 0.5) * (p.w + 0.24), p.y + 0.06 + r() * 0.3, p.z + (r() - 0.5) * p.d, p.x, p.y - 0.6, p.z, 0.42 + r() * 0.3, green[Math.floor(r() * green.length)]]);
    }
  }
  for (const kind of ['sakura', 'green']) {
    const list = cards[kind];
    const geo = cardGeo.clone();
    const centers = new Float32Array(list.length * 3);
    const mat = new THREE.MeshStandardMaterial({ map: foliageTexture(kind, kind === 'sakura' ? 5 : 9), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = U.uTime;
      shader.uniforms.uLift = lift;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute vec3 aCenter;')
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 objectNormal = vec3(normal);
          #ifdef USE_INSTANCING
            objectNormal = normalize(normalize(instanceMatrix[3].xyz - aCenter) + (mat3(instanceMatrix) * normal) * 0.3);
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 ip_ = instanceMatrix[3].xyz;
            float sw_ = sin(uTime * 1.3 + ip_.x * 0.7 + ip_.z * 0.9) * 0.6 + sin(uTime * 2.9 + ip_.y * 2.0 + ip_.x) * 0.25;
            transformed.x += sw_ * 0.06;
            transformed.z += sw_ * 0.035;
          #endif`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLift;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n vec3 normal = normalize(vNormal);\n vec3 nonPerturbedNormal = normal;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uLift;');
    };
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((c, i) => {
      dummy.position.set(c[0], c[1], c[2]);
      dummy.rotation.set(r() * 6.2832, r() * 6.2832, r() * 6.2832);
      dummy.scale.setScalar(c[6]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(c[7]));
      centers.set([c[3], c[4], c[5]], i * 3);
    });
    geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3));
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);

  // ---------------------------------------------------------------- grass
  const blocked = (x, z) => (x > 1.2 && x < 8.8 && z > -29.5 && z < 35.5) || (x > 8.4 && x < 19.8 && z > -9.3 && z < 21.3) || Math.abs(x) < 3.9 || (x > -6.6 && x < 6.6 && z > 82 && z < 88);
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.36, 0.55, 0, 0.36, 0.55, 0, 0, 1, 0], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.55, 1, 0.55, 0.5, 1], 2));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const grassMat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = U.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vH;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vH = uv.y;
        #ifdef USE_INSTANCING
          vec3 gp_ = instanceMatrix[3].xyz;
          float gw_ = sin(uTime * 1.7 + gp_.x * 0.33 + gp_.z * 0.27) * 0.6 + sin(uTime * 2.9 + gp_.x * 0.9 + gp_.z * 0.5) * 0.3;
          transformed.x += gw_ * 0.34 * uv.y * uv.y;
          transformed.z += gw_ * 0.2 * uv.y * uv.y;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.78, 1.22, vH);');
  };
  const grassSpots = [];
  const tryGrass = (x, z, hMin) => {
    if (blocked(x, z)) return;
    const y = groundHeight(x, z);
    if (y < hMin) return;
    grassSpots.push([x, y, z]);
  };
  for (let i = 0; i < 60000 && grassSpots.length < 30000; i++) {
    const a = r() * Math.PI * 2;
    const rad = 3 + 95 * Math.pow(r(), 1.5);
    tryGrass(8 + Math.cos(a) * rad, 12 + Math.sin(a) * rad * 1.15, 0.82);
  }
  for (let i = 0; i < 16000 && grassSpots.length < 36000; i++) tryGrass(-72 + r() * 160, 70 + r() * 116, 1.4);
  const grass = new THREE.InstancedMesh(blade, grassMat, grassSpots.length);
  const grassCols = ['#a6de6c', '#93d15c', '#b7e87c', '#86c654', '#c3ee8a'];
  grassSpots.forEach((g, i) => {
    const h = 0.2 + r() * 0.3;
    dummy.position.set(g[0], g[1] - 0.02, g[2]);
    dummy.rotation.set(0, r() * Math.PI, 0);
    dummy.scale.set(0.06 + r() * 0.05, h, 1);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    grass.setColorAt(i, color.set(grassCols[Math.floor(r() * grassCols.length)]));
  });
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  group.add(grass);

  // ---------------------------------------------------------------- flowers
  const flowerGeo = new THREE.SphereGeometry(0.05, 6, 4);
  const flowers = [];
  const flowerCols = ['#ffffff', '#ffe36a', '#ff9ec4', '#8fb8ff', '#c79bff', '#ffb37a'];
  for (let c = 0; c < 90; c++) {
    const a = r() * Math.PI * 2;
    const rad = 4 + 60 * Math.pow(r(), 1.3);
    const cx = 8 + Math.cos(a) * rad;
    const cz = 12 + Math.sin(a) * rad * 1.15;
    if (blocked(cx, cz) || groundHeight(cx, cz) < 0.85) continue;
    const col = flowerCols[Math.floor(r() * flowerCols.length)];
    const n = 10 + Math.floor(r() * 26);
    const rr = 0.5 + r() * 1.7;
    for (let k = 0; k < n; k++) {
      const x = cx + (r() - 0.5) * 2 * rr;
      const z = cz + (r() - 0.5) * 2 * rr;
      if (blocked(x, z)) continue;
      const y = groundHeight(x, z);
      if (y < 0.8) continue;
      flowers.push([x, y + 0.14 + r() * 0.2, z, 0.8 + r() * 0.8, col]);
    }
  }
  const puffGeo = new THREE.SphereGeometry(1, 8, 6);
  for (const p of station.planters) {
    for (let k = 0; k < 44; k++) {
      const x = p.x + (r() - 0.5) * p.w;
      const z = p.z + (r() - 0.5) * p.d;
      flowers.push([x, p.y + 0.2 + r() * 0.26, z, 1.0 + r() * 0.9, ['#ff9ec4', '#8fb8ff', '#c79bff', '#ffffff', '#ffb3d1'][Math.floor(r() * 5)]]);
    }
  }
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), flowers.length);
  flowers.forEach((f, i) => {
    dummy.position.set(f[0], f[1], f[2]);
    dummy.scale.setScalar(f[3]);
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(i, dummy.matrix);
    flowerMesh.setColorAt(i, color.set(f[4]));
  });
  dummy.scale.set(1, 1, 1);
  flowerMesh.frustumCulled = false;
  group.add(flowerMesh);

  // ---------------------------------------------------------------- petals lying on the platform and floating on the water
  const flat = new THREE.PlaneGeometry(0.055, 0.04);
  flat.rotateX(-Math.PI / 2);
  const lying = [];
  for (let i = 0; i < 900; i++) lying.push([1.7 + r() * 6.6, PY + 0.008 + r() * 0.004, -27 + r() * 60]);
  for (let i = 0; i < 700; i++) {
    const a = r() * Math.PI * 2;
    const s = 1.08 + r() * 0.75;
    const x = 10 + Math.cos(a) * 40 * s;
    const z = 18 + Math.sin(a) * 62 * s;
    if (groundHeight(x, z) > -0.04 || Math.abs(x) < 2.6) continue;
    lying.push([x, 0.03, z]);
  }
  const lyingMesh = new THREE.InstancedMesh(flat, new THREE.MeshLambertMaterial({ color: '#ffffff' }), lying.length);
  lying.forEach((p, i) => {
    dummy.position.set(p[0], p[1], p[2]);
    dummy.rotation.set(0, r() * 6.28, 0);
    dummy.scale.setScalar(0.8 + r() * 0.7);
    dummy.updateMatrix();
    lyingMesh.setMatrixAt(i, dummy.matrix);
    lyingMesh.setColorAt(i, color.set(pink[Math.floor(r() * pink.length)]));
  });
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  lyingMesh.frustumCulled = false;
  group.add(lyingMesh);

  // ---------------------------------------------------------------- falling petals
  const PN = 1100;
  const seeds = new Float32Array(PN * 4);
  for (let i = 0; i < PN * 4; i++) seeds[i] = r();
  const petalGeo = new THREE.InstancedBufferGeometry();
  petalGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.03, 0, -0.021, 0.03, 0, -0.021, 0.03, 0, 0.021, -0.03, 0, 0.021], 3));
  petalGeo.setIndex([0, 1, 2, 0, 2, 3]);
  petalGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  petalGeo.instanceCount = PN;
  const tint = { value: new THREE.Color(1, 1, 1) };
  const petalMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uWind: U.uWind, uTint: tint },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec2 uWind;
      varying float vAlpha;
      varying float vShade;
      void main() {
        float life = 9.0 + aSeed.w * 7.0;
        float t = mod(uTime + aSeed.w * 37.0, life) / life;
        vec3 p = vec3(6.0 + (aSeed.x - 0.5) * 78.0, mix(10.0, -0.3, t), 4.0 + (aSeed.z - 0.5) * 96.0);
        p.x += sin(uTime * 0.7 + aSeed.x * 40.0) * 1.3 + uWind.x * t * 16.0;
        p.z += cos(uTime * 0.55 + aSeed.z * 40.0) * 1.3 + uWind.y * t * 16.0;
        float a = uTime * (2.0 + aSeed.w * 3.0) + aSeed.x * 30.0;
        vec3 q = position * (1.0 + aSeed.w);
        float ca = cos(a), sa = sin(a);
        q = vec3(q.x, q.y * ca - q.z * sa, q.y * sa + q.z * ca);
        float cb = cos(a * 0.63), sb = sin(a * 0.63);
        q = vec3(q.x * cb + q.z * sb, q.y, -q.x * sb + q.z * cb);
        vShade = 0.82 + 0.18 * ca;
        vAlpha = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.88, 1.0, t)) * step(0.0, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uTint; varying float vAlpha; varying float vShade; void main() { gl_FragColor = vec4(uTint * mix(vec3(1.0, 0.78, 0.86), vec3(1.0, 0.92, 0.95), vShade), vAlpha); }',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const petals = new THREE.Mesh(petalGeo, petalMat);
  petals.frustumCulled = false;
  petals.renderOrder = 4;
  group.add(petals);

  // ---------------------------------------------------------------- rain
  const RN = 5200;
  const rSeed = new Float32Array(RN * 2 * 3);
  const rEnd = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) {
    const a = r();
    const b = r();
    const c = r();
    for (let k = 0; k < 2; k++) {
      rSeed.set([a, b, c], (i * 2 + k) * 3);
      rEnd[i * 2 + k] = k;
    }
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 2 * 3), 3));
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rSeed, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rEnd, 1));
  const rainMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uWind: U.uWind, uRain: U.uRain, uTint: tint },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      attribute float aEnd;
      uniform float uTime;
      uniform float uRain;
      uniform vec2 uWind;
      varying float vAlpha;
      void main() {
        vec3 box = vec3(46.0, 26.0, 46.0);
        vec3 p = aSeed * box;
        p.y -= uTime * 23.0;
        p.xz += uWind * uTime * 2.5;
        p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
        p.y += 9.0;
        p += aEnd * vec3(uWind.x * 0.045, -0.6, uWind.y * 0.045);
        vAlpha = uRain * (0.16 + 0.26 * aSeed.x) * step(0.0, p.y) * (0.35 + 0.65 * aEnd);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uTint; varying float vAlpha; void main() { gl_FragColor = vec4(mix(vec3(0.82, 0.88, 0.95), uTint, 0.5), vAlpha); }',
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.visible = false;
  rain.renderOrder = 6;
  group.add(rain);

  return {
    update(dt, camera, env) {
      const c = env.current;
      tint.value.copy(c.skyAmb).multiplyScalar(0.62 * c.ambInt).add(color.copy(c.sunCol).multiplyScalar(0.3 * c.sunInt));
      lift.value = 0.16 * (1 - 0.75 * c.lights);
      rain.visible = c.rain > 0.01;
    },
  };
}
