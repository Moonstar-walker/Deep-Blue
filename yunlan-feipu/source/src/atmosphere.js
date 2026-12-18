import * as THREE from 'three';

export const COLOR_KEYS = [
  'skyTop',
  'skyMid',
  'skyHorizon',
  'skyBottom',
  'sunColor',
  'sunGlow',
  'sunDisc',
  'fogColor',
  'hemiSky',
  'hemiGround',
  'keyColor',
  'fillColor',
  'cloudColor',
  'mistColor',
  'backdrop1',
  'backdrop2',
  'birdColor',
  'waterEmissive',
  'fallEmissive',
];

export const VECTOR_KEYS = ['sunDir', 'keyPos', 'fillPos'];

const RAW_MOODS = {
  dawn: {
    label: '晨曦',
    skyTop: '#081f48',
    skyMid: '#2f639d',
    skyHorizon: '#f58e52',
    skyBottom: '#d4755e',
    sunColor: '#ffd08a',
    sunGlow: '#ff8a3c',
    sunDisc: '#ffc26d',
    sunDir: [-0.14, 0.06, -0.988],
    sunSize: 0.03,
    halo: 1.05,
    stars: 0.0,
    fogColor: '#d99f85',
    fogDensity: 0.0026,
    hemiSky: '#a9caf5',
    hemiGround: '#755645',
    hemiIntensity: 1.2,
    keyColor: '#ffd2a2',
    keyIntensity: 3.35,
    keyPos: [-34, 42, 32],
    fillColor: '#6e9bd9',
    fillIntensity: 0.62,
    fillPos: [32, 22, 12],
    cloudColor: '#fff2e6',
    mistColor: '#ffe1cc',
    sheetOpacity: 0.85,
    backdrop1: '#6786aa',
    backdrop2: '#879fbe',
    sunGlowOpacity: 0.4,
    birdColor: '#fff4e4',
    exposure: 1.04,
    bloomStrength: 0.34,
    bloomRadius: 0.68,
    bloomThreshold: 0.86,
    waterEmissive: '#31b8c3',
    waterEmissiveIntensity: 0.28,
    fallEmissive: '#9eecea',
    fallEmissiveIntensity: 0.44,
  },
  dusk: {
    label: '暮色',
    skyTop: '#0a0e32',
    skyMid: '#453178',
    skyHorizon: '#ff7a49',
    skyBottom: '#df5f4c',
    sunColor: '#ffc17a',
    sunGlow: '#ff6a3d',
    sunDisc: '#ffb45f',
    sunDir: [0.1, 0.055, -0.994],
    sunSize: 0.032,
    halo: 1.05,
    stars: 0.16,
    fogColor: '#ca7b6c',
    fogDensity: 0.0028,
    hemiSky: '#8077bc',
    hemiGround: '#613e50',
    hemiIntensity: 1.04,
    keyColor: '#ff9e6c',
    keyIntensity: 3.2,
    keyPos: [34, 30, 26],
    fillColor: '#6274c7',
    fillIntensity: 0.62,
    fillPos: [-28, 20, 14],
    cloudColor: '#ffd5c4',
    mistColor: '#ffbca8',
    sheetOpacity: 0.9,
    backdrop1: '#5f4478',
    backdrop2: '#80608e',
    sunGlowOpacity: 0.32,
    birdColor: '#ffd8bd',
    exposure: 1.05,
    bloomStrength: 0.42,
    bloomRadius: 0.7,
    bloomThreshold: 0.82,
    waterEmissive: '#2b94a8',
    waterEmissiveIntensity: 0.3,
    fallEmissive: '#ffc1a0',
    fallEmissiveIntensity: 0.38,
  },
  night: {
    label: '月汐',
    skyTop: '#030714',
    skyMid: '#10234d',
    skyHorizon: '#2c3f72',
    skyBottom: '#1c2c55',
    sunColor: '#b9ccff',
    sunGlow: '#5274ff',
    sunDisc: '#e2ebff',
    sunDir: [-0.1, 0.085, -0.991],
    sunSize: 0.023,
    halo: 0.8,
    stars: 1.0,
    fogColor: '#20325d',
    fogDensity: 0.0028,
    hemiSky: '#4d6ea9',
    hemiGround: '#293049',
    hemiIntensity: 1.04,
    keyColor: '#a7c1ff',
    keyIntensity: 2.2,
    keyPos: [-30, 42, 26],
    fillColor: '#5f7ec2',
    fillIntensity: 0.64,
    fillPos: [28, 20, 12],
    cloudColor: '#9fb2e2',
    mistColor: '#91aae6',
    sheetOpacity: 0.65,
    backdrop1: '#142246',
    backdrop2: '#1f315b',
    sunGlowOpacity: 0.24,
    birdColor: '#cbd7ff',
    exposure: 1.17,
    bloomStrength: 0.54,
    bloomRadius: 0.72,
    bloomThreshold: 0.78,
    waterEmissive: '#3d7fd4',
    waterEmissiveIntensity: 0.52,
    fallEmissive: '#7fbaff',
    fallEmissiveIntensity: 0.62,
  },
};

export const MOODS = RAW_MOODS;

export function compileMood(raw) {
  const mood = { ...raw };
  for (const key of COLOR_KEYS) mood[key] = new THREE.Color(raw[key]);
  for (const key of VECTOR_KEYS) mood[key] = new THREE.Vector3(...raw[key]);
  mood.sunDir.normalize();
  return mood;
}

function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y) {
  let h = Math.imul(Math.round(x * 100) | 0, 374761393) + Math.imul(Math.round(y * 100) | 0, 668265263) + 5123;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSunGlow;
  uniform vec3 uSunDisc;
  uniform float uSunSize;
  uniform float uHalo;
  uniform float uStars;
  uniform float uTime;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.085, h));
    col = mix(col, uTop, smoothstep(0.045, 0.21, h));
    col = mix(col, uBottom, smoothstep(0.0, -0.28, h));
    col = mix(col, uHorizon * 1.06, exp(-abs(h) * 36.0) * 0.24);

    vec3 sd = normalize(uSunDir);
    float c = clamp(dot(d, sd), -1.0, 1.0);
    float ang = acos(c);

    float disc = 1.0 - smoothstep(uSunSize * 0.78, uSunSize, ang);
    float halo = exp(-ang * 6.5) * 0.4 + exp(-ang * 22.0) * 0.55;
    col += uSunGlow * halo * uHalo * 0.72;
    col += uSunColor * exp(-ang * 52.0) * 0.42 * uHalo;
    col = mix(col, uSunDisc * 1.32, disc);

    vec2 fd = normalize(d.xz + vec2(1e-5));
    vec2 fs = normalize(sd.xz + vec2(1e-5));
    float az = max(dot(fd, fs), 0.0);
    col += uSunGlow * pow(az, 5.0) * exp(-abs(h) * 15.0) * 0.4 * uHalo;

    if (uStars > 0.001 && h > 0.01) {
      vec2 suv = d.xz / (0.45 + h) * 150.0;
      vec2 cell = floor(suv);
      vec2 f = fract(suv) - 0.5;
      float rnd = hash21(cell);
      float star = step(0.982, rnd) * smoothstep(0.26, 0.02, length(f));
      float twinkle = 0.72 + 0.28 * sin(uTime * (1.2 + rnd * 4.0) + rnd * 60.0);
      col += vec3(0.82, 0.9, 1.0) * star * twinkle * uStars * smoothstep(0.02, 0.22, h) * 1.5;
    }

    col += (hash21(gl_FragCoord.xy) - 0.5) * 0.012;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

const BACKDROP_VERTEX = /* glsl */ `
  varying float vY;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vY = world.y;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const BACKDROP_FRAGMENT = /* glsl */ `
  uniform vec3 uRidge;
  uniform vec3 uHaze;
  varying float vY;
  void main() {
    float t = smoothstep(0.0, 16.0, vY);
    gl_FragColor = vec4(mix(uHaze, uRidge, t), 1.0);
  }
`;

function hashUnit(seed, k) {
  let h = Math.imul((seed * 7919 + k * 104729 + 12345) | 0, 2654435761) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967295;
}

function makeRidgeGeometry(seed, width, minH, maxH, samples) {
  const peaks = [];
  const count = 4;
  for (let k = 0; k < count; k++) {
    peaks.push({
      c: 0.1 + 0.8 * ((k + 0.18 + hashUnit(seed, k) * 0.64) / count),
      h: 0.42 + 0.56 * hashUnit(seed, k + 31),
      w: 0.105 + 0.105 * hashUnit(seed, k + 67),
    });
  }

  const points = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = -width / 2 + t * width;
    const taper = Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, t))), 0.45);
    let ridge = 0.12 + 0.16 * smoothNoise(t * 7.0 + seed * 3.7, seed * 1.3 + 2.1) + 0.08 * smoothNoise(t * 16.0 + seed * 2.2, 7.7);
    for (const p of peaks) {
      const d = Math.abs(t - p.c) / p.w;
      if (d < 1) ridge = Math.max(ridge, p.h * Math.pow(1 - d, 1.25));
    }
    ridge += 0.05 * smoothNoise(t * 26.0 + seed * 4.1, 9.3) * ridge;
    points.push([x, (minH + (maxH - minH) * Math.min(1, ridge)) * taper]);
  }

  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -85);
  shape.lineTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.lineTo(width / 2, -85);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

const CLOUD_SPECS = [
  {
    x: -15.5, y: 12.2, z: 0.5, cell: 1.0, seed: 1.3, driftX: 4.0, driftZ: 1.0, freq: 0.11, phase: 0.2,
    puffs: [[-2.9, 0.0, 2.5, 2], [0.0, -0.2, 3.0, 4], [2.9, 0.1, 2.6, 3], [-0.7, 0.4, 2.2, 3], [1.4, -0.8, 1.8, 2]],
  },
  {
    x: 14.8, y: 11.8, z: -1.4, cell: 0.97, seed: 4.1, driftX: 3.7, driftZ: 0.9, freq: 0.09, phase: 2.1,
    puffs: [[-3.0, 0.2, 2.4, 3], [-0.3, 0.2, 3.1, 4], [2.5, -0.2, 2.7, 2], [0.9, 0.5, 2.1, 3], [-1.5, -0.6, 1.8, 2]],
  },
  {
    x: 0.4, y: 14.6, z: -4.1, cell: 0.92, seed: 7.7, driftX: 1.8, driftZ: 0.5, freq: 0.14, phase: 4.0,
    puffs: [[-1.9, 0.0, 1.8, 2], [0.3, 0.1, 2.2, 3], [2.2, -0.1, 1.5, 1]],
  },
  {
    x: 7.6, y: 15.8, z: -4.8, cell: 0.88, seed: 11.2, driftX: 1.6, driftZ: 0.45, freq: 0.12, phase: 1.4,
    puffs: [[-1.6, 0.1, 1.6, 2], [0.7, 0.0, 2.0, 2], [2.4, 0.1, 1.4, 1]],
  },
  {
    x: 4.7, y: 13.3, z: -2.6, cell: 0.8, seed: 14.6, driftX: 1.1, driftZ: 0.4, freq: 0.15, phase: 2.9,
    puffs: [[-0.8, 0.0, 1.2, 1], [0.6, 0.0, 1.1, 2]],
  },
  {
    x: -22, y: 8.6, z: 8.5, cell: 0.98, seed: 2.6, driftX: 3.2, driftZ: 0.9, freq: 0.13, phase: 1.2,
    puffs: [[-1.9, 0.2, 1.8, 2], [0.3, -0.1, 2.1, 3], [1.9, 0.2, 1.5, 1]],
  },
  {
    x: 23, y: 9.2, z: 8.0, cell: 0.98, seed: 5.9, driftX: 3.3, driftZ: 0.8, freq: 0.1, phase: 3.1,
    puffs: [[-1.8, -0.1, 1.5, 2], [0.1, 0.1, 2.1, 3], [1.9, -0.2, 1.7, 2]],
  },
  {
    x: -8.6, y: 20.6, z: -12.0, cell: 0.92, seed: 9.2, driftX: 2.6, driftZ: 0.8, freq: 0.08, phase: 3.3,
    puffs: [[-1.8, 0.1, 1.7, 2], [-0.1, 0.0, 2.0, 2], [1.5, 0.2, 1.4, 1]],
  },
  {
    x: 11.2, y: 21.5, z: -11.0, cell: 0.9, seed: 3.4, driftX: 2.5, driftZ: 0.7, freq: 0.07, phase: 5.0,
    puffs: [[-1.7, 0.0, 1.5, 2], [0.0, 0.1, 2.0, 2], [1.6, -0.1, 1.5, 1]],
  },
  {
    x: -17.5, y: 6.8, z: 14.5, cell: 0.96, seed: 6.8, driftX: 2.8, driftZ: 0.8, freq: 0.12, phase: 0.9,
    puffs: [[-1.4, 0.0, 1.5, 2], [0.5, 0.0, 1.7, 2], [1.6, 0.1, 1.2, 1]],
  },
  {
    x: 19.0, y: 7.2, z: 14.5, cell: 0.96, seed: 8.5, driftX: 2.8, driftZ: 0.7, freq: 0.1, phase: 2.7,
    puffs: [[-1.5, 0.1, 1.3, 1], [-0.2, 0.0, 1.8, 2], [1.4, 0.0, 1.5, 2]],
  },
];

function cloudBounds(spec) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxH = 1;
  for (const [cx, cz, r, h] of spec.puffs) {
    minX = Math.min(minX, cx - r * 1.12);
    maxX = Math.max(maxX, cx + r * 1.12);
    minZ = Math.min(minZ, cz - r * 1.12);
    maxZ = Math.max(maxZ, cz + r * 1.12);
    maxH = Math.max(maxH, h);
  }
  return { minX, maxX, minZ, maxZ, maxH };
}

export function createAtmosphere(scene, camera, textures) {
  const skyUniforms = {
    uTop: { value: new THREE.Color('#15365f') },
    uMid: { value: new THREE.Color('#5b8bb1') },
    uHorizon: { value: new THREE.Color('#ffc38f') },
    uBottom: { value: new THREE.Color('#eaa388') },
    uSunDir: { value: new THREE.Vector3(-0.58, 0.17, -0.6).normalize() },
    uSunColor: { value: new THREE.Color('#ffdcae') },
    uSunGlow: { value: new THREE.Color('#ff9955') },
    uSunDisc: { value: new THREE.Color('#fff4d8') },
    uSunSize: { value: 0.045 },
    uHalo: { value: 1.0 },
    uStars: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), skyMaterial);
  sky.scale.setScalar(420);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.name = 'sky';
  scene.add(sky);

  const glowMaterial = new THREE.SpriteMaterial({
    map: textures.glow,
    color: new THREE.Color('#ff9955'),
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
  const sunGlow = new THREE.Sprite(glowMaterial);
  sunGlow.scale.setScalar(70);
  sunGlow.renderOrder = -8;
  scene.add(sunGlow);

  scene.fog = new THREE.FogExp2(new THREE.Color('#e2af92'), 0.0042);

  const hemi = new THREE.HemisphereLight(new THREE.Color('#a6c8f2'), new THREE.Color('#735544'), 1.12);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(new THREE.Color('#ffd2a4'), 3.2);
  keyLight.position.set(-36, 44, 30);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1536, 1536);
  keyLight.shadow.camera.left = -50;
  keyLight.shadow.camera.right = 50;
  keyLight.shadow.camera.top = 52;
  keyLight.shadow.camera.bottom = -50;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 190;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.055;
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.target.position.set(0, 10, 0);
  scene.add(keyLight, keyLight.target);

  const fillLight = new THREE.DirectionalLight(new THREE.Color('#709bd8'), 0.55);
  fillLight.position.set(32, 22, 12);
  fillLight.target.position.set(0, 10, 0);
  scene.add(fillLight, fillLight.target);

  const backdropMatNear = new THREE.ShaderMaterial({
    uniforms: {
      uRidge: { value: new THREE.Color('#7890ac') },
      uHaze: { value: new THREE.Color('#e2ae92') },
    },
    vertexShader: BACKDROP_VERTEX,
    fragmentShader: BACKDROP_FRAGMENT,
    side: THREE.DoubleSide,
    fog: false,
  });
  const backdropMatFar = new THREE.ShaderMaterial({
    uniforms: {
      uRidge: { value: new THREE.Color('#97a8bf') },
      uHaze: { value: new THREE.Color('#e8b99e') },
    },
    vertexShader: BACKDROP_VERTEX,
    fragmentShader: BACKDROP_FRAGMENT,
    side: THREE.DoubleSide,
    fog: false,
  });
  const backdropCount = 9;
  for (let i = 0; i < backdropCount; i++) {
    const a = (i / backdropCount) * Math.PI * 2 + 0.2;
    const nearMesh = new THREE.Mesh(makeRidgeGeometry(i + 3, 154, 8, 28, 46), backdropMatNear);
    nearMesh.position.set(Math.cos(a) * 195, 0, Math.sin(a) * 195);
    nearMesh.lookAt(0, 0, 0);
    nearMesh.renderOrder = -6;
    scene.add(nearMesh);

    const b = a + Math.PI / backdropCount;
    const farMesh = new THREE.Mesh(makeRidgeGeometry(i + 17, 214, 14, 44, 48), backdropMatFar);
    farMesh.position.set(Math.cos(b) * 265, 0, Math.sin(b) * 265);
    farMesh.lookAt(0, 0, 0);
    farMesh.renderOrder = -7;
    scene.add(farMesh);
  }

  const cloudRng = mulberry32(77123);
  const cloudMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff1e4'),
    roughness: 1,
    metalness: 0,
    emissive: new THREE.Color('#fff1e4'),
    emissiveIntensity: 0.1,
  });
  const cloudTones = ['#ffffff', '#fbf4ef', '#e9e3ed', '#d4cfe2'].map((c) => new THREE.Color(c));
  const cloudBlocks = [];
  for (let ci = 0; ci < CLOUD_SPECS.length; ci++) {
    const spec = CLOUD_SPECS[ci];
    const cell = spec.cell;
    const bounds = cloudBounds(spec);
    for (let ix = Math.floor(bounds.minX); ix <= Math.ceil(bounds.maxX); ix++) {
      for (let iz = Math.floor(bounds.minZ); iz <= Math.ceil(bounds.maxZ); iz++) {
        let columnHeight = 0;
        for (const [cx, cz, r, h] of spec.puffs) {
          const dx = ix - cx;
          const dz = iz - cz;
          const wobble = 1 + 0.11 * Math.sin(ix * 1.9 + spec.seed) * Math.cos(iz * 1.7 - spec.seed * 0.7);
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist <= r * wobble) {
            const edge = dist / (r * wobble);
            const height = edge > 0.72 ? Math.max(1, h - 1) : h;
            if (height > columnHeight) columnHeight = height;
          }
        }
        if (columnHeight === 0) continue;

        for (let iy = 0; iy < columnHeight; iy++) {
          const lx = ix * cell + (cloudRng() - 0.5) * cell * 0.07;
          const ly = iy * cell * 0.66 + (cloudRng() - 0.5) * cell * 0.04;
          const lz = iz * cell * 0.9 + (cloudRng() - 0.5) * cell * 0.07;
          const size = cell * (0.96 + cloudRng() * 0.08);
          let toneIndex;
          if (iy === columnHeight - 1) toneIndex = cloudRng() < 0.68 ? 0 : 1;
          else if (iy === columnHeight - 2) toneIndex = 2;
          else toneIndex = 3;
          cloudBlocks.push({
            ci,
            lx,
            ly,
            lz,
            sx: size * 1.08,
            sy: size * 0.9,
            sz: size * 1.0,
            ry: (cloudRng() - 0.5) * 0.04,
            color: cloudTones[toneIndex],
          });
        }
      }
    }
  }

  const cloudMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cloudMaterial, cloudBlocks.length);
  cloudMesh.frustumCulled = false;
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;
  cloudMesh.name = 'clouds';
  for (let i = 0; i < cloudBlocks.length; i++) cloudMesh.setColorAt(i, cloudBlocks[i].color);
  cloudMesh.instanceColor.needsUpdate = true;
  scene.add(cloudMesh);

  const cloudGlows = [];
  for (const spec of CLOUD_SPECS) {
    const bounds = cloudBounds(spec);
    const glow = new THREE.SpriteMaterial({
      map: textures.soft,
      color: new THREE.Color('#fff2e6'),
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(glow);
    const baseW = (bounds.maxX - bounds.minX + 1.8) * spec.cell;
    const baseH = (bounds.maxH * 0.66 + 1.7) * spec.cell;
    sprite.scale.set(baseW, baseH, 1);
    sprite.renderOrder = 3;
    scene.add(sprite);
    cloudGlows.push({
      sprite,
      spec,
      baseW,
      baseH,
      centerX: ((bounds.minX + bounds.maxX) / 2) * spec.cell,
      centerZ: ((bounds.minZ + bounds.maxZ) / 2) * spec.cell,
      centerY: (bounds.maxH * 0.32 + 0.55) * spec.cell,
    });
  }

  const sheetGeoA = new THREE.PlaneGeometry(84, 40);
  const sheetMatA = new THREE.MeshBasicMaterial({
    map: textures.cloudSheet,
    color: new THREE.Color('#ffe2ce'),
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const sheetA = new THREE.Mesh(sheetGeoA, sheetMatA);
  sheetA.rotation.set(-Math.PI / 2, 0, 0.08);
  sheetA.position.set(0, 13.8, -4);
  sheetA.renderOrder = 2;
  scene.add(sheetA);

  const sheetTexB = textures.cloudSheet.clone();
  sheetTexB.needsUpdate = true;
  sheetTexB.offset.set(0.33, 0.21);
  sheetTexB.repeat.set(1.25, 1.25);
  const sheetMatB = new THREE.MeshBasicMaterial({
    map: sheetTexB,
    color: new THREE.Color('#ffe2ce'),
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const sheetB = new THREE.Mesh(new THREE.PlaneGeometry(62, 28), sheetMatB);
  sheetB.rotation.set(-Math.PI / 2, 0, -0.4);
  sheetB.position.set(2, 8.3, 7);
  sheetB.renderOrder = 2;
  scene.add(sheetB);

  const birdMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff3e2'),
    fog: false,
  });
  const birdSpecs = [];
  for (let i = 0; i < 7; i++) {
    birdSpecs.push({
      rx: 24 + i * 1.5 + (i % 3) * 2,
      rz: 11 + i * 1.3 + (i % 2) * 1.5,
      y: 23 + i * 1.15,
      speed: 0.1 + (i % 3) * 0.018,
      phase: i * 1.73,
      dir: i % 2 === 0 ? 1 : -1,
      size: 0.9 + (i % 4) * 0.08,
    });
  }
  const birdMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), birdMaterial, birdSpecs.length * 2);
  birdMesh.frustumCulled = false;
  birdMesh.name = 'birds';
  scene.add(birdMesh);

  const currentSunDir = new THREE.Vector3(-0.58, 0.17, -0.6).normalize();
  const dummy = new THREE.Object3D();
  const qYaw = new THREE.Quaternion();
  const qRoll = new THREE.Quaternion();
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

  const setPalette = (mood) => {
    skyUniforms.uTop.value.copy(mood.skyTop);
    skyUniforms.uMid.value.copy(mood.skyMid);
    skyUniforms.uHorizon.value.copy(mood.skyHorizon);
    skyUniforms.uBottom.value.copy(mood.skyBottom);
    skyUniforms.uSunDir.value.copy(mood.sunDir);
    skyUniforms.uSunColor.value.copy(mood.sunColor);
    skyUniforms.uSunGlow.value.copy(mood.sunGlow);
    skyUniforms.uSunDisc.value.copy(mood.sunDisc);
    skyUniforms.uSunSize.value = mood.sunSize;
    skyUniforms.uHalo.value = mood.halo;
    skyUniforms.uStars.value = mood.stars;
    currentSunDir.copy(mood.sunDir).normalize();

    scene.fog.color.copy(mood.fogColor);
    scene.fog.density = mood.fogDensity;

    hemi.color.copy(mood.hemiSky);
    hemi.groundColor.copy(mood.hemiGround);
    hemi.intensity = mood.hemiIntensity;

    keyLight.color.copy(mood.keyColor);
    keyLight.intensity = mood.keyIntensity;
    keyLight.position.copy(mood.keyPos);

    fillLight.color.copy(mood.fillColor);
    fillLight.intensity = mood.fillIntensity;
    fillLight.position.copy(mood.fillPos);

    cloudMaterial.color.copy(mood.cloudColor);
    cloudMaterial.emissive.copy(mood.cloudColor);
    cloudMaterial.emissiveIntensity = 0.12;

    backdropMatNear.uniforms.uRidge.value.copy(mood.backdrop1);
    backdropMatNear.uniforms.uHaze.value.copy(mood.fogColor).lerp(mood.skyHorizon, 0.35);
    backdropMatFar.uniforms.uRidge.value.copy(mood.backdrop2);
    backdropMatFar.uniforms.uHaze.value.copy(mood.fogColor).lerp(mood.skyHorizon, 0.5);

    for (const g of cloudGlows) {
      g.sprite.material.color.copy(mood.cloudColor);
      g.sprite.material.opacity = 0.16 * mood.sheetOpacity;
    }

    glowMaterial.color.copy(mood.sunGlow);
    glowMaterial.opacity = mood.sunGlowOpacity;

    sheetMatA.color.copy(mood.mistColor);
    sheetMatA.opacity = 0.15 * mood.sheetOpacity;
    sheetMatB.color.copy(mood.mistColor);
    sheetMatB.opacity = 0.05 * mood.sheetOpacity;

    birdMaterial.color.copy(mood.birdColor);
  };

  const update = (t) => {
    sky.position.copy(camera.position);
    skyUniforms.uTime.value = t;
    sunGlow.position.copy(camera.position).addScaledVector(currentSunDir, 310);

    for (let ci = 0; ci < CLOUD_SPECS.length; ci++) {
      const spec = CLOUD_SPECS[ci];
      spec._ox = Math.sin(t * spec.freq + spec.phase) * spec.driftX;
      spec._oz = Math.sin(t * 0.07 + spec.phase * 1.7) * spec.driftZ;
      spec._oy = Math.sin(t * 0.22 + spec.phase) * 0.35;
    }
    for (let i = 0; i < cloudBlocks.length; i++) {
      const b = cloudBlocks[i];
      const spec = CLOUD_SPECS[b.ci];
      dummy.position.set(spec.x + b.lx + spec._ox, spec.y + b.ly + spec._oy, spec.z + b.lz + spec._oz);
      dummy.rotation.set(0, b.ry, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      cloudMesh.setMatrixAt(i, dummy.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;

    for (const g of cloudGlows) {
      const spec = g.spec;
      g.sprite.position.set(
        spec.x + spec._ox + g.centerX,
        spec.y + spec._oy + g.centerY + Math.sin(t * 0.3 + spec.phase) * 0.2,
        spec.z + spec._oz + g.centerZ,
      );
      const breathe = 1 + 0.035 * Math.sin(t * 0.33 + spec.phase);
      g.sprite.scale.set(g.baseW * breathe, g.baseH * (2 - breathe), 1);
    }

    sheetA.position.x = Math.sin(t * 0.045) * 3.2;
    sheetA.position.z = -4 + Math.cos(t * 0.038) * 1.5;
    sheetA.rotation.z = 0.08 + Math.sin(t * 0.03) * 0.04;
    sheetB.position.x = 2 + Math.cos(t * 0.05 + 1.2) * 3.4;
    sheetB.position.z = 7 + Math.sin(t * 0.04 + 0.4) * 1.4;
    sheetB.rotation.z = -0.4 + Math.cos(t * 0.035) * 0.05;

    for (let i = 0; i < birdSpecs.length; i++) {
      const b = birdSpecs[i];
      const a = t * b.speed * b.dir + b.phase;
      const cx = 1 + Math.cos(a) * b.rx;
      const cz = -3 + Math.sin(a) * b.rz;
      const cy = b.y + Math.sin(t * 0.6 + b.phase) * 1.2;
      const vx = -Math.sin(a) * b.rx * b.dir;
      const vz = Math.cos(a) * b.rz * b.dir;
      const yaw = Math.atan2(vx, vz);
      const flap = Math.sin(t * 5.2 + b.phase) * 0.42;
      for (let w = 0; w < 2; w++) {
        const side = w === 0 ? -1 : 1;
        qYaw.setFromAxisAngle(axisY, yaw);
        qRoll.setFromAxisAngle(axisZ, side * flap);
        dummy.quaternion.multiplyQuaternions(qYaw, qRoll);
        dummy.position.set(
          cx + Math.cos(yaw) * side * 0.36 * b.size,
          cy + Math.sin(flap) * 0.16 * b.size,
          cz - Math.sin(yaw) * side * 0.36 * b.size,
        );
        dummy.scale.set(0.6 * b.size, 0.075, 0.34 * b.size);
        dummy.updateMatrix();
        birdMesh.setMatrixAt(i * 2 + w, dummy.matrix);
      }
    }
    birdMesh.instanceMatrix.needsUpdate = true;
  };

  return {
    sky,
    sunGlow,
    keyLight,
    fillLight,
    cloudCount: cloudBlocks.length,
    count: cloudBlocks.length + birdMesh.count,
    setPalette,
    update,
  };
}