import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, patchUnderwater } from './glsl.js';
import { railY, groundHeight } from './ocean.js';
import { box, cyl, tube } from './train.js';
import { rng } from './sky.js';

const PY = 1.45; // platform level
const FONT = '"Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';

function tex(w, h, draw, repeat) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 8;
  return t;
}

// box whose texture coordinates follow its real size, so tiled materials keep one scale everywhere
function wbox(w, h, d, x, y, z, s = 1, rx = 0, ry = 0, rz = 0) {
  const g = box(w, h, d, 0, 0, 0, rx, ry, rz);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * dims[f][0] * s, uv.getY(i) * dims[f][1] * s);
    }
  }
  g.translate(x, y, z);
  return g;
}
const mergeAll = (list) => mergeGeometries(list.some((g) => !g.index) ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list, false);

function sweep(profile, stations, cx) {
  const n = profile.length;
  const pos = [];
  const idx = [];
  for (const z of stations) {
    const y = railY(z);
    for (const [px, py] of profile) pos.push(cx + px, y + py, z);
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      const c = (i + 1) * n + ((j + 1) % n);
      const d = (i + 1) * n + j;
      idx.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// hip roof with a slightly sagging profile and raised corners, built from four separately oriented slopes
function hipRoof({ cx, cz, hx, hz, y0, H, lift = 0.12, uv = 0.8, na = 14, nb = 26 }) {
  const k = hz / hx;
  const h = (t, u, v) => y0 + H * (0.42 * t + 0.58 * t * t) + lift * Math.pow(Math.abs(u * v), 4);
  const pos = [];
  const uvs = [];
  const idx = [];
  const patch = (fn, swap, flip) => {
    const base = pos.length / 3;
    for (let j = 0; j <= nb; j++) {
      for (let i = 0; i <= na; i++) {
        const [u, v] = fn(i / na, -1 + (2 * j) / nb);
        const uu = Math.max(-1, Math.min(1, u));
        const t = Math.max(0, Math.min(1 - Math.abs(uu), (1 - Math.abs(v)) * k));
        const x = cx + uu * hx;
        const z = cz + v * hz;
        pos.push(x, h(t, uu, v), z);
        uvs.push((swap ? z : x) * uv, (swap ? x : z) * uv);
      }
    }
    for (let j = 0; j < nb; j++) {
      for (let i = 0; i < na; i++) {
        const a = base + j * (na + 1) + i;
        const b = a + 1;
        const c = a + na + 1;
        const d = c + 1;
        if (flip) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
  };
  patch((a, b) => [-1 + a, b * (1 - a / k)], true, false);
  patch((a, b) => [1 - a, b * (1 - a / k)], true, true);
  patch((a, b) => [b * (1 - a * k), -1 + a], false, false);
  patch((a, b) => [b * (1 - a * k), 1 - a], false, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const point = (s, su, sv) => {
    const u = su * s;
    const v = sv * (1 - 1 / k + s / k);
    return [cx + u * hx, h(1 - s, u, v), cz + v * hz];
  };
  return { geo, point };
}

function textures() {
  const T = {};
  T.tiles = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9c2b4';
    g.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const v = 200 + Math.floor(r() * 20);
        g.fillStyle = `rgb(${v + 8},${v + 3},${v - 8})`;
        g.fillRect(x * 64 + 1.5, y * 64 + 1.5, 61, 61);
      }
    }
    for (let i = 0; i < 1200; i++) {
      g.fillStyle = `rgba(90,80,70,${r() * 0.07})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
  }, [1, 1]);
  T.stone = tex(512, 256, (g, w, h) => {
    g.fillStyle = '#6f6b64';
    g.fillRect(0, 0, w, h);
    const r = rng(9);
    const rows = 4;
    const rh = h / rows;
    for (let y = 0; y < rows; y++) {
      let x = -((y % 2) * 46);
      while (x < w) {
        const bw = 74 + r() * 78;
        const v = 150 + Math.floor(r() * 44);
        g.fillStyle = `rgb(${v},${v - 3},${v - 10})`;
        g.fillRect(x + 2, y * rh + 2, bw - 4, rh - 4);
        x += bw;
      }
    }
  }, [1, 1]);
  T.wood = tex(256, 256, (g, w, h) => {
    const r = rng(21);
    for (let x = 0; x < w; x += 32) {
      const v = 92 + Math.floor(r() * 22);
      g.fillStyle = `rgb(${v + 18},${v - 6},${v - 26})`;
      g.fillRect(x, 0, 32, h);
      g.fillStyle = 'rgba(30,18,10,0.55)';
      g.fillRect(x, 0, 2, h);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = `rgba(40,24,14,${0.05 + r() * 0.1})`;
        g.fillRect(x + 3 + r() * 26, 0, 1, h);
      }
    }
  }, [1, 1]);
  T.boards = tex(256, 256, (g, w, h) => {
    const r = rng(31);
    for (let y = 0; y < h; y += 32) {
      const v = 222 + Math.floor(r() * 16);
      g.fillStyle = `rgb(${v},${v - 8},${v - 26})`;
      g.fillRect(0, y, w, 32);
      g.fillStyle = 'rgba(120,96,70,0.5)';
      g.fillRect(0, y, w, 1.5);
    }
  }, [1, 1]);
  T.roof = tex(256, 256, (g, w, h) => {
    const rows = 8;
    const rh = h / rows;
    for (let y = 0; y < rows; y++) {
      const gr = g.createLinearGradient(0, y * rh, 0, (y + 1) * rh);
      gr.addColorStop(0, '#5b93a0');
      gr.addColorStop(0.7, '#3d7686');
      gr.addColorStop(1, '#214c5a');
      g.fillStyle = gr;
      g.fillRect(0, y * rh, w, rh);
      g.strokeStyle = 'rgba(18,48,60,0.45)';
      for (let x = (y % 2) * 16; x < w; x += 32) {
        g.beginPath();
        g.moveTo(x, y * rh);
        g.lineTo(x, (y + 1) * rh);
        g.stroke();
      }
    }
  }, [1, 1]);
  T.corr = tex(64, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#6fa7b3');
    gr.addColorStop(0.5, '#4f8a98');
    gr.addColorStop(1, '#6fa7b3');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }, [1, 1]);
  T.tactile = tex(64, 64, (g, w, h) => {
    g.fillStyle = '#f2c230';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fbe07a';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.beginPath();
      g.arc(x * 16 + 8, y * 16 + 8, 4.5, 0, 6.2832);
      g.fill();
    }
  }, [1, 1]);
  T.stripes = tex(64, 64, (g, w, h) => {
    g.fillStyle = '#f6efdc';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f8a6c';
    g.fillRect(0, 0, w, h / 2);
  }, [1, 1]);
  T.sign = tex(1024, 336, (g, w, h) => {
    g.fillStyle = '#fbf8ee';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f7a6c';
    g.fillRect(0, h - 74, w, 74);
    g.fillStyle = '#1f7a6c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 44px ${FONT}`;
    g.fillText('う み の し ゅ う て ん', w / 2, 44);
    g.fillStyle = '#1c2a30';
    g.font = `800 132px ${FONT}`;
    g.fillText('海之終站', w / 2, 158);
    g.fillStyle = '#fbf8ee';
    g.font = `600 40px ${FONT}`;
    g.fillText('◀  しおみだい', 190, h - 36);
    g.fillText('うみのはて  ▶', w - 190, h - 36);
    g.strokeStyle = '#1f7a6c';
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
  });
  T.gable = tex(256, 768, (g, w, h) => {
    g.fillStyle = '#6d4a33';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3e2818';
    g.lineWidth = 12;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#fbf3df';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 150px ${FONT}`;
    ['海', '之', '終', '站'].forEach((ch, i) => g.fillText(ch, w / 2, 112 + i * 180));
  });
  const poster = (seed, title, sub, c1, c2) =>
    tex(384, 544, (g, w, h) => {
      const r = rng(seed);
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, c1);
      sky.addColorStop(0.62, c2);
      sky.addColorStop(0.63, '#2b8fc0');
      sky.addColorStop(1, '#0f5f9c');
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff6d8';
      g.beginPath();
      g.arc(w * 0.68, h * 0.36, 54, 0, 6.2832);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 7; i++) {
        const cx = r() * w;
        const cy = h * (0.12 + r() * 0.25);
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.arc(cx + (r() - 0.5) * 90, cy + (r() - 0.5) * 26, 16 + r() * 16, 0, 6.2832);
          g.fill();
        }
      }
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        const y = h * (0.7 + i * 0.032);
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 3);
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = `800 92px ${FONT}`;
      g.fillText(title, w / 2, h * 0.5);
      g.font = `600 30px ${FONT}`;
      g.fillText(sub, w / 2, h * 0.585);
      g.strokeStyle = '#fbf8ee';
      g.lineWidth = 16;
      g.strokeRect(8, 8, w - 16, h - 16);
    });
  T.poster1 = poster(1, '海へ', 'THE OCEAN TERMINUS', '#2f7fe0', '#a8dcff');
  T.poster2 = poster(2, '夏列車', 'うみのはて行き', '#f08a5a', '#ffd9a0');
  T.poster3 = poster(3, '灯台', 'しおみだい岬', '#5a6fd0', '#f3b6c8');
  T.vending = tex(256, 512, (g, w, h) => {
    g.fillStyle = '#f4f7f8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#dfeef4';
    g.fillRect(14, 16, w - 28, 300);
    const r = rng(77);
    const cols = ['#e94f4f', '#f2a23a', '#f5d142', '#4fb36a', '#3d8fe0', '#8a5fd0', '#f08fb0', '#ffffff'];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 6; x++) {
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(24 + x * 36, 26 + y * 72, 26, 52);
        g.fillStyle = '#2b3a40';
        g.fillRect(24 + x * 36, 82 + y * 72, 26, 6);
      }
    }
    g.fillStyle = '#2b3a40';
    g.fillRect(40, 340, 176, 40);
    g.fillStyle = '#9fb4bc';
    g.fillRect(30, 420, w - 60, 60);
  });
  T.menu = tex(256, 384, (g, w, h) => {
    g.fillStyle = '#2c3a36';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9a36a';
    g.lineWidth = 8;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#fbf3df';
    g.textAlign = 'center';
    g.font = `800 54px ${FONT}`;
    g.fillText('珈琲', w / 2, 78);
    g.font = `600 28px ${FONT}`;
    ['ブレンド　450', 'カフェオレ　520', 'クリームソーダ', '　　580', 'かき氷　　400'].forEach((s, i) => g.fillText(s, w / 2, 150 + i * 44));
  });
  T.pool = tex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  return T;
}

function drawClock(g, hour) {
  const w = 256;
  g.fillStyle = '#fbf8ee';
  g.beginPath();
  g.arc(w / 2, w / 2, 122, 0, 6.2832);
  g.fill();
  g.strokeStyle = '#1c2a30';
  g.lineWidth = 9;
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.lineWidth = i % 3 === 0 ? 7 : 3;
    g.beginPath();
    g.moveTo(w / 2 + Math.sin(a) * 96, w / 2 - Math.cos(a) * 96);
    g.lineTo(w / 2 + Math.sin(a) * 110, w / 2 - Math.cos(a) * 110);
    g.stroke();
  }
  const hand = (a, len, lw, col) => {
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(w / 2, w / 2);
    g.lineTo(w / 2 + Math.sin(a) * len, w / 2 - Math.cos(a) * len);
    g.stroke();
  };
  const h = hour % 12;
  const m = (hour * 60) % 60;
  hand((h / 12) * Math.PI * 2, 58, 9, '#1c2a30');
  hand((m / 60) * Math.PI * 2, 88, 6, '#1c2a30');
  hand(((hour * 3600) % 60 / 60) * Math.PI * 2, 96, 2.5, '#d0483a');
  g.fillStyle = '#d0483a';
  g.beginPath();
  g.arc(w / 2, w / 2, 7, 0, 6.2832);
  g.fill();
}

export function createStation(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const r = rng(424242);
  const T = textures();
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o });
  const M = {
    rail: patchUnderwater(std({ color: '#8d9297', metalness: 0.85, roughness: 0.38 })),
    sleeper: patchUnderwater(std({ color: '#b8b2a6', roughness: 0.92 })),
    ballast: patchUnderwater(std({ color: '#9a938a', roughness: 1 }), { detail: true }),
    pole: patchUnderwater(std({ color: '#6c7d78', metalness: 0.45, roughness: 0.6 })),
    footing: patchUnderwater(std({ color: '#b3aea4', roughness: 0.9 })),
    ceramic: std({ color: '#f2efe6', roughness: 0.3 }),
    concrete: std({ color: '#c2bdb2' }),
    tiles: std({ map: T.tiles, roughness: 0.78 }),
    stone: std({ map: T.stone, roughness: 0.9 }),
    stoneLight: std({ color: '#c9c4b8', roughness: 0.85 }),
    tactile: std({ map: T.tactile, roughness: 0.7 }),
    white: std({ color: '#f6f4ec', roughness: 0.6 }),
    steelGreen: std({ color: '#2f5f57', metalness: 0.35, roughness: 0.5 }),
    canopyTop: std({ map: T.corr, roughness: 0.5, metalness: 0.2 }),
    boards: std({ map: T.boards, roughness: 0.8, emissive: '#ffd9a0', emissiveIntensity: 0 }),
    wood: std({ map: T.wood, roughness: 0.75 }),
    woodLight: std({ color: '#c79a66', roughness: 0.7 }),
    woodFloor: std({ color: '#a8825a', roughness: 0.6 }),
    plaster: std({ color: '#f4ecda', roughness: 0.9 }),
    interior: std({ color: '#f1e3c6', roughness: 0.9, emissive: '#ffb96a', emissiveIntensity: 0.12 }),
    roofTile: std({ map: T.roof, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide }),
    roofRidge: std({ color: '#2a5a68', roughness: 0.5, metalness: 0.2 }),
    glassLit: std({ color: '#2f4750', roughness: 0.12, metalness: 0.25, emissive: '#ffc57a', emissiveIntensity: 0 }),
    doorGlass: std({ color: '#3b525a', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.55 }),
    awning: std({ map: T.stripes, roughness: 0.85, side: THREE.DoubleSide }),
    sign: std({ map: T.sign, roughness: 0.5, emissive: '#ffffff', emissiveMap: T.sign, emissiveIntensity: 0 }),
    gable: std({ map: T.gable, roughness: 0.7 }),
    poster1: std({ map: T.poster1, roughness: 0.6 }),
    poster2: std({ map: T.poster2, roughness: 0.6 }),
    poster3: std({ map: T.poster3, roughness: 0.6 }),
    vending: std({ map: T.vending, roughness: 0.4, emissive: '#ffffff', emissiveMap: T.vending, emissiveIntensity: 0 }),
    menu: std({ map: T.menu, roughness: 0.7 }),
    lampShade: std({ color: '#2a4a44', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }),
    bulb: std({ color: '#fff6dd', emissive: '#ffd9a0', emissiveIntensity: 0.4 }),
    lantern: std({ color: '#e8503a', roughness: 0.6, emissive: '#ff6a3a', emissiveIntensity: 0 }),
    black: new THREE.MeshBasicMaterial({ color: 0x05070a, fog: false }),
    tunnelDark: std({ color: '#1b1d20', roughness: 1 }),
    suitcase: std({ color: '#2f8f9a', roughness: 0.45 }),
    soil: std({ color: '#5a4634', roughness: 1 }),
    cup: std({ color: '#fbf8ee', roughness: 0.4 }),
    paper: std({ color: '#ffd9e2', roughness: 0.9, side: THREE.DoubleSide }),
    chime: new THREE.MeshPhysicalMaterial({ color: '#c8ecff', transparent: true, opacity: 0.5, roughness: 0.05, depthWrite: false }),
    pool: new THREE.MeshBasicMaterial({ map: T.pool, color: '#ffc98a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }),
    wire: new THREE.LineBasicMaterial({ color: '#2e3338' }),
  };
  const acc = {};
  const add = (key, ...geos) => {
    (acc[key] = acc[key] || []).push(...geos);
  };

  // ---------------------------------------------------------------- railway
  const st = [140, 84, -30];
  for (let z = -33; z >= -57; z -= 3) st.push(z);
  const railProfile = [[-0.07, -0.155], [0.07, -0.155], [0.07, -0.135], [0.009, -0.125], [0.009, -0.05], [0.035, -0.04], [0.035, 0], [-0.035, 0], [-0.035, -0.04], [-0.009, -0.05], [-0.009, -0.125], [-0.07, -0.135]];
  const railSt = [...st, -60, -700, -2700];
  add('rail', sweep(railProfile, railSt, -0.7175), sweep(railProfile, railSt, 0.7175));
  add('ballast', sweep([[-2.1, -0.52], [2.1, -0.52], [1.55, -0.33], [-1.55, -0.33]], [...st, -60, -700], 0));
  const sleeperGeo = new THREE.BoxGeometry(2.5, 0.17, 0.24);
  const sleepers = [];
  for (let z = 138; z > -1100; z -= 0.62) sleepers.push(z);
  const sleeperMesh = new THREE.InstancedMesh(sleeperGeo, M.sleeper, sleepers.length);
  const dummy = new THREE.Object3D();
  sleepers.forEach((z, i) => {
    dummy.position.set(0, railY(z) - 0.24, z);
    dummy.rotation.set(0, (r() - 0.5) * 0.02, 0);
    dummy.updateMatrix();
    sleeperMesh.setMatrixAt(i, dummy.matrix);
  });
  sleeperMesh.receiveShadow = true;
  group.add(sleeperMesh);

  // ---------------------------------------------------------------- catenary
  const px = -2.9;
  const poleZ = [];
  for (let z = 60; z >= -700; z -= 40) poleZ.push(z);
  const wirePts = [];
  for (const z of poleZ) {
    const gy = Math.max(groundHeight(px, z), -0.62);
    const top = railY(z) + 7.1;
    add('pole', box(0.2, top - gy, 0.2, px, (top + gy) / 2, z));
    if (gy < 0) add('footing', box(0.8, 1.5, 0.8, px, -0.2, z));
    else add('footing', box(0.5, 0.5, 0.5, px, gy + 0.1, z));
    add('pole', tube([px, top - 0.7, z], [0.5, top - 0.7, z], 0.035), tube([px, top - 2.5, z], [-0.5, top - 0.7, z], 0.03), tube([0, top - 0.7, z], [0, railY(z) + 5.12, z], 0.018));
    add('ceramic', cyl(0.06, 0.22, px + 0.32, top - 0.7, z, 'x', 10), cyl(0.06, 0.22, -0.22, top - 0.7, z, 'x', 10));
  }
  for (let i = 0; i < poleZ.length - 1; i++) {
    const za = poleZ[i];
    const zb = poleZ[i + 1];
    if (za > -220) add('pole', tube([0, railY(za) + 5.0, za], [0, railY(zb) + 5.0, zb], 0.012, 6));
    else wirePts.push(0, railY(za) + 5.0, za, 0, railY(zb) + 5.0, zb);
    const n = 10;
    for (let k = 0; k < n; k++) {
      const s0 = k / n;
      const s1 = (k + 1) / n;
      const sag = (s) => 6.4 - 0.9 * (1 - (2 * s - 1) * (2 * s - 1));
      const z0 = za + (zb - za) * s0;
      const z1 = za + (zb - za) * s1;
      wirePts.push(0, railY(z0) + sag(s0), z0, 0, railY(z1) + sag(s1), z1);
      if (k > 0) wirePts.push(0, railY(z0) + sag(s0), z0, 0, railY(z0) + 5.0, z0);
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
  group.add(new THREE.LineSegments(wireGeo, M.wire));

  // ---------------------------------------------------------------- platform
  const PX0 = 1.5;
  const PX1 = 7.6;
  const PZ0 = -28;
  const PZ1 = 34;
  const pw = PX1 - PX0;
  const pl = PZ1 - PZ0;
  add('concrete', box(pw, 1.33, pl, (PX0 + PX1) / 2, PY - 0.7, (PZ0 + PZ1) / 2));
  add('tiles', wbox(pw, 0.02, pl, (PX0 + PX1) / 2, PY - 0.01, (PZ0 + PZ1) / 2, 0.625));
  add('concrete', box(1.0, 1.33, 28, 8.1, PY - 0.7, 6));
  add('tiles', wbox(1.0, 0.02, 28, 8.1, PY - 0.01, 6, 0.625));
  add('white', box(0.1, 0.008, pl, 1.66, PY + 0.004, (PZ0 + PZ1) / 2));
  add('tactile', wbox(0.3, 0.01, pl, 2.1, PY + 0.005, (PZ0 + PZ1) / 2, 3.3));
  const facing = new THREE.PlaneGeometry(pl, 1.25);
  facing.rotateY(-Math.PI / 2);
  facing.translate(PX0 - 0.012, PY - 0.625, (PZ0 + PZ1) / 2);
  const fuv = facing.attributes.uv;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * (pl / 2.4), fuv.getY(i) * (1.25 / 1.2));
  add('stone', facing);
  add('concrete', box(pw, 0.2, 3.6, (PX0 + PX1) / 2, PY - 0.3, PZ0 - 1.75, -0.1137), box(pw, 0.2, 3.6, (PX0 + PX1) / 2, PY - 0.3, PZ1 + 1.75, 0.1137));
  // fences: platform ends and the open back edge
  const fence = (x0, z0, x1, z1, y) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 1.6));
    for (let i = 0; i <= n; i++) add('white', cyl(0.03, 1.05, x0 + ((x1 - x0) * i) / n, y + 0.525, z0 + ((z1 - z0) * i) / n, 'y', 8));
    for (const h of [0.45, 0.95]) add('white', tube([x0, y + h, z0], [x1, y + h, z1], 0.022, 6));
  };
  fence(2.5, PZ0 + 0.25, PX1 - 0.1, PZ0 + 0.25, PY);
  fence(PX1 - 0.1, PZ0 + 0.25, PX1 - 0.1, -8.6, PY);
  fence(PX1 - 0.1, 20.6, PX1 - 0.1, PZ1 - 0.1, PY);
  fence(PX1 - 0.1, PZ1 - 0.1, 2.5, PZ1 - 0.1, PY);

  // ---------------------------------------------------------------- canopy
  const COLX = 6.6;
  const cols = [];
  for (let z = -24; z <= 30.1; z += 6) cols.push(z);
  const pools = [];
  for (const z of cols) {
    add('steelGreen', box(0.18, 2.85, 0.18, COLX, PY + 1.425, z), box(0.36, 0.03, 0.36, COLX, PY + 0.015, z), box(0.3, 0.03, 0.3, COLX, PY + 2.86, z));
    add('steelGreen', tube([2.0, 4.22, z], [7.9, 4.22, z], 0.035), tube([1.85, 4.37, z], [4.9, 4.96, z], 0.03), tube([7.95, 4.37, z], [4.9, 4.96, z], 0.03));
    for (const x of [2.9, 3.9, 4.9, 5.9, 6.9]) {
      const top = x <= 4.9 ? 4.37 + ((x - 1.85) / 3.05) * 0.59 : 4.37 + ((7.95 - x) / 3.05) * 0.59;
      add('steelGreen', tube([x, 4.22, z], [x, top, z], 0.016, 6));
    }
    add('steelGreen', tube([COLX, 3.55, z], [COLX - 0.62, 3.95, z], 0.022, 6), tube([COLX - 0.62, 3.95, z], [COLX - 1.05, 4.2, z], 0.022, 6), tube([COLX, 3.55, z], [COLX + 0.5, 3.95, z], 0.022, 6), tube([COLX + 0.5, 3.95, z], [COLX + 0.85, 4.2, z], 0.022, 6));
    add('steelGreen', tube([4.9, 4.22, z], [4.9, 3.88, z], 0.012, 6));
    const shade = new THREE.CylinderGeometry(0.03, 0.2, 0.14, 18, 1, true);
    shade.translate(4.9, 3.82, z);
    add('lampShade', shade);
    const bulb = new THREE.SphereGeometry(0.07, 12, 8);
    bulb.translate(4.9, 3.76, z);
    add('bulb', bulb);
    const pool = new THREE.PlaneGeometry(4.6, 4.6);
    pool.rotateX(-Math.PI / 2);
    pool.translate(4.6, PY + 0.012, z);
    pools.push(pool);
  }
  add('steelGreen', box(0.1, 0.14, 56, 2.1, 4.28, 3), box(0.1, 0.14, 56, 7.75, 4.28, 3), box(0.1, 0.16, 56, 4.9, 4.92, 3), box(0.06, 0.06, 56, 3.35, 4.64, 3), box(0.06, 0.06, 56, 6.45, 4.64, 3));
  const slope = Math.atan2(0.6, 3.05);
  const slen = Math.hypot(3.05, 0.6) + 0.12;
  add('canopyTop', wbox(slen, 0.04, 58.5, 3.32, 4.675, 3, 2, 0, 0, slope), wbox(slen, 0.04, 58.5, 6.43, 4.675, 3, 2, 0, 0, -slope));
  add('boards', wbox(slen - 0.05, 0.02, 58.3, 3.32, 4.64, 3, 0.8, 0, 0, slope), wbox(slen - 0.05, 0.02, 58.3, 6.43, 4.64, 3, 0.8, 0, 0, -slope));
  add('white', box(0.03, 0.2, 58.5, 1.7, 4.33, 3), box(0.03, 0.2, 58.5, 8.02, 4.33, 3), box(0.26, 0.05, 58.6, 4.9, 5.0, 3));

  // hanging station signs
  for (const z of [6, -18]) {
    add('sign', box(1.9, 0.62, 0.05, 3.5, 3.55, z));
    add('steelGreen', tube([2.75, 4.22, z], [2.75, 3.86, z], 0.012, 6), tube([4.25, 4.22, z], [4.25, 3.86, z], 0.012, 6));
    add('white', box(1.96, 0.68, 0.03, 3.5, 3.55, z));
  }
  // clock
  const clockCv = document.createElement('canvas');
  clockCv.width = 256;
  clockCv.height = 256;
  const clockCtx = clockCv.getContext('2d');
  drawClock(clockCtx, 15.2);
  const clockTex = new THREE.CanvasTexture(clockCv);
  clockTex.colorSpace = THREE.SRGBColorSpace;
  const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.4, emissive: '#ffffff', emissiveMap: clockTex, emissiveIntensity: 0 });
  add('steelGreen', box(0.7, 0.7, 0.16, 3.5, 3.6, 12), tube([3.5, 4.22, 12], [3.5, 3.95, 12], 0.02, 6));
  for (const dz of [0.085, -0.085]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.31, 32), clockMat);
    face.position.set(3.5, 3.6, 12 + dz);
    if (dz < 0) face.rotation.y = Math.PI;
    group.add(face);
  }

  // benches, planters, luggage
  const bench = (x, z) => {
    for (const dx of [-0.15, 0, 0.15]) add('woodLight', box(0.12, 0.03, 1.7, x + dx, PY + 0.45, z));
    for (const dy of [0.68, 0.86]) add('woodLight', box(0.03, 0.12, 1.7, x + 0.26, PY + dy, z));
    for (const dz of [-0.7, 0.7]) add('steelGreen', box(0.44, 0.45, 0.05, x, PY + 0.225, z + dz), box(0.05, 0.5, 0.05, x + 0.26, PY + 0.7, z + dz));
  };
  bench(6.75, 15);
  bench(6.75, 3);
  bench(6.75, -15);
  const planters = [];
  for (const z of [21, 9, -3, -21]) {
    add('wood', wbox(0.5, 0.42, 1.8, 7.1, PY + 0.21, z, 1.2));
    add('soil', box(0.42, 0.02, 1.72, 7.1, PY + 0.415, z));
    planters.push({ x: 7.1, y: PY + 0.42, z, w: 0.38, d: 1.66 });
  }
  add('suitcase', box(0.26, 0.6, 0.44, 6.55, PY + 0.33, 0.9), box(0.2, 0.34, 0.3, 6.5, PY + 0.17, 0.3));
  add('steelGreen', tube([6.55, PY + 0.63, 0.78], [6.55, PY + 0.9, 0.78], 0.012, 6), tube([6.55, PY + 0.63, 1.02], [6.55, PY + 0.9, 1.02], 0.012, 6), tube([6.55, PY + 0.9, 0.78], [6.55, PY + 0.9, 1.02], 0.012, 6));

  // ---------------------------------------------------------------- station building
  const BX0 = 8.6;
  const BX1 = 18.6;
  const BZ0 = -8;
  const BZ1 = 20;
  const BY1 = 4.45;
  const WT = 0.16;
  add('concrete', box(10.3, 0.42, 28.3, 13.6, 1.24, 6));
  add('woodFloor', box(9.84, 0.02, 27.84, 13.6, 1.46, 6));
  add('plaster', box(WT, 3.0, 28, BX1 - WT / 2, 2.95, 6), box(10, 3.0, WT, 13.6, 2.95, BZ0 + WT / 2), box(10, 3.0, WT, 13.6, 2.95, BZ1 - WT / 2));
  add('interior', box(0.02, 2.9, 27.7, BX1 - WT - 0.01, 2.95, 6), box(9.7, 2.9, 0.02, 13.6, 2.95, BZ0 + WT + 0.01), box(9.7, 2.9, 0.02, 13.6, 2.95, BZ1 - WT - 0.01), box(9.84, 0.04, 27.84, 13.6, 4.38, 6));
  // facade panels with openings
  const openings = [
    { z0: -7.6, z1: -5.6, y0: 2.15, y1: 3.45, kind: 'coffee' },
    { z0: -4.75, z1: -2.85, y0: 2.3, y1: 3.6, kind: 'window' },
    { z0: -1.95, z1: -0.05, y0: 2.3, y1: 3.6, kind: 'window' },
    { z0: 3.4, z1: 5.8, y0: PY, y1: 3.85, kind: 'door' },
    { z0: 6.45, z1: 8.35, y0: 2.3, y1: 3.6, kind: 'window' },
    { z0: 9.25, z1: 11.15, y0: 2.3, y1: 3.6, kind: 'window' },
    { z0: 12.05, z1: 13.95, y0: 2.3, y1: 3.6, kind: 'window' },
    { z0: 14.85, z1: 16.75, y0: 2.3, y1: 3.6, kind: 'window' },
  ];
  const panel = (z0, z1, y0, y1) => {
    add('plaster', box(WT, y1 - y0, z1 - z0, BX0 + WT / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    if (y0 <= PY + 1e-3) add('wood', wbox(0.035, 1.0, z1 - z0, BX0 - 0.0175, PY + 0.5, (z0 + z1) / 2, 1.25));
  };
  let cursor = BZ0;
  for (const o of openings) {
    panel(cursor, o.z0, PY, BY1);
    if (o.y0 > PY) panel(o.z0, o.z1, PY, o.y0);
    panel(o.z0, o.z1, o.y1, BY1);
    cursor = o.z1;
    const zc = (o.z0 + o.z1) / 2;
    const w = o.z1 - o.z0;
    const h = o.y1 - o.y0;
    if (o.kind === 'window') {
      add('glassLit', box(0.02, h, w, BX0 + 0.06, (o.y0 + o.y1) / 2, zc));
      add('wood', box(0.1, 0.07, w + 0.14, BX0 + 0.02, o.y0 - 0.035, zc), box(0.1, 0.07, w + 0.14, BX0 + 0.02, o.y1 + 0.035, zc), box(0.1, h, 0.07, BX0 + 0.02, (o.y0 + o.y1) / 2, o.z0 - 0.035), box(0.1, h, 0.07, BX0 + 0.02, (o.y0 + o.y1) / 2, o.z1 + 0.035));
      add('woodLight', box(0.05, h, 0.04, BX0 + 0.03, (o.y0 + o.y1) / 2, zc), box(0.05, 0.04, w, BX0 + 0.03, o.y0 + h * 0.62, zc));
    } else if (o.kind === 'door') {
      add('wood', box(0.2, h, 0.12, BX0 + 0.05, (o.y0 + o.y1) / 2, o.z0 - 0.06), box(0.2, h, 0.12, BX0 + 0.05, (o.y0 + o.y1) / 2, o.z1 + 0.06), box(0.2, 0.14, w + 0.24, BX0 + 0.05, o.y1 + 0.07, zc));
      for (const s of [-1, 1]) {
        const dz = zc + s * (w / 2 + 0.52);
        add('wood', box(0.05, 2.3, 1.15, BX0 - 0.03, PY + 1.15, dz), box(0.06, 0.1, 1.15, BX0 - 0.035, PY + 2.28, dz), box(0.06, 0.1, 1.15, BX0 - 0.035, PY + 0.95, dz), box(0.06, 0.1, 1.15, BX0 - 0.035, PY + 0.1, dz));
        add('doorGlass', box(0.02, 1.2, 1.0, BX0 - 0.03, PY + 1.62, dz));
      }
    } else if (o.kind === 'coffee') {
      add('woodLight', box(0.46, 0.05, w + 0.3, BX0 - 0.2, o.y0 - 0.025, zc), box(0.6, 1.0, 2.6, 10.5, 1.95, zc), box(0.3, 0.04, 2.6, 10.5, 2.9, zc));
      add('wood', box(0.12, 0.07, w + 0.14, BX0 + 0.02, o.y1 + 0.035, zc), box(0.12, h, 0.07, BX0 + 0.02, (o.y0 + o.y1) / 2, o.z0 - 0.035), box(0.12, h, 0.07, BX0 + 0.02, (o.y0 + o.y1) / 2, o.z1 + 0.035));
      add('awning', wbox(1.0, 0.03, w + 0.6, BX0 - 0.46, 3.72, zc, 2, 0, 0, 0.42));
      add('cup', cyl(0.045, 0.1, BX0 - 0.2, o.y0 + 0.05, zc - 0.5, 'y', 12), cyl(0.045, 0.1, BX0 - 0.26, o.y0 + 0.05, zc - 0.25, 'y', 12), cyl(0.06, 0.16, BX0 - 0.15, o.y0 + 0.08, zc + 0.55, 'y', 12));
      add('bulb', (() => {
        const s = new THREE.SphereGeometry(0.08, 12, 8);
        s.translate(9.6, 3.5, zc - 0.5);
        return s;
      })(), (() => {
        const s = new THREE.SphereGeometry(0.08, 12, 8);
        s.translate(9.6, 3.5, zc + 0.5);
        return s;
      })());
      add('steelGreen', box(0.4, 0.5, 0.5, 10.5, 2.2, zc + 0.6));
      // standing menu board
      add('woodLight', box(0.03, 0.9, 0.56, 7.72, PY + 0.44, -4.9, 0, 0, 0.16), box(0.03, 0.9, 0.56, 7.95, PY + 0.44, -4.9, 0, 0, -0.16));
      const menu = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.75), M.menu);
      menu.position.set(7.69, PY + 0.47, -4.9);
      menu.rotation.set(0, -Math.PI / 2, 0);
      menu.rotateX(-0.16);
      group.add(menu);
    }
  }
  panel(cursor, BZ1, PY, BY1);
  // timber posts and top beam on the facade
  for (let z = BZ0; z <= BZ1 + 0.01; z += 2.8) add('wood', box(0.2, 3.0, 0.18, BX0 - 0.04, 2.95, z));
  add('wood', box(0.2, 0.24, 28.2, BX0 - 0.04, 4.33, 6));
  // wainscot on the other three walls
  add('wood', wbox(0.035, 1.0, 28, BX1 + 0.0175, PY + 0.5, 6, 1.25), wbox(10, 1.0, 0.035, 13.6, PY + 0.5, BZ0 - 0.0175, 1.25), wbox(10, 1.0, 0.035, 13.6, PY + 0.5, BZ1 + 0.0175, 1.25));
  // windows on the gable ends and the back
  const sideWin = (x, y, z, w, h, ry) => {
    const g = new THREE.Group();
    const pane = box(0.02, h, w, 0, 0, 0);
    const fr = [box(0.1, 0.07, w + 0.14, 0, -h / 2 - 0.035, 0), box(0.1, 0.07, w + 0.14, 0, h / 2 + 0.035, 0), box(0.1, h, 0.07, 0, 0, -w / 2 - 0.035), box(0.1, h, 0.07, 0, 0, w / 2 + 0.035), box(0.05, h, 0.04, 0, 0, 0), box(0.05, 0.04, w, 0, h * 0.12, 0)];
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    pane.applyMatrix4(m);
    fr.forEach((f) => f.applyMatrix4(m));
    add('glassLit', pane);
    add('wood', ...fr);
    void g;
  };
  for (const x of [11.2, 16.0]) {
    sideWin(x, 2.95, BZ1 + 0.01, 1.9, 1.3, Math.PI / 2);
    sideWin(x, 2.95, BZ0 - 0.01, 1.9, 1.3, Math.PI / 2);
  }
  for (const z of [-3, 6, 15]) sideWin(BX1 + 0.01, 2.95, z, 1.9, 1.3, 0);
  const gable = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.86), M.gable);
  gable.position.set(13.6, 2.75, BZ1 + 0.03);
  group.add(gable);
  // posters, ticket counter, waiting room
  [['poster1', 1.0], ['poster2', 1.8], ['poster3', 2.6]].forEach(([key, z]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.88), M[key]);
    p.position.set(BX0 - 0.04, 3.0, z);
    p.rotation.y = -Math.PI / 2;
    group.add(p);
    add('woodLight', box(0.02, 0.94, 0.68, BX0 - 0.025, 3.0, z));
  });
  add('woodLight', box(0.6, 1.05, 3.2, 17.7, 1.98, 11.5), box(0.5, 0.06, 3.2, 17.7, 2.54, 11.5));
  add('glassLit', box(0.02, 1.0, 2.6, 17.85, 3.1, 11.5));
  add('woodLight', box(0.5, 0.42, 2.2, 14.5, PY + 0.21, 14.5), box(0.5, 0.42, 2.2, 14.5, PY + 0.21, 1.5));
  add('interior', box(0.08, 2.9, 7.0, 12.0, 2.95, -4.4));
  for (const z of [-3.5, 4.6, 12.5]) {
    const l = box(1.2, 0.04, 0.5, 13.6, 4.34, z);
    add('bulb', l);
  }
  // vending machine
  add('white', box(0.72, 1.83, 1.0, 8.1, PY + 0.915, 18.6));
  const vend = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.78), M.vending);
  vend.position.set(7.735, PY + 0.915, 18.6);
  vend.rotation.y = -Math.PI / 2;
  group.add(vend);
  // roof
  const roof = hipRoof({ cx: 13.6, cz: 6, hx: 5.95, hz: 15.1, y0: 4.5, H: 2.9 });
  const roofMesh = new THREE.Mesh(roof.geo, M.roofTile);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);
  add('wood', box(0.34, 0.26, 18.7, 13.6, 7.46, 6), box(0.5, 0.5, 0.22, 13.6, 7.5, 15.4), box(0.5, 0.5, 0.22, 13.6, 7.5, -3.4));
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const a = roof.point(i / 8, su, sv);
        const b = roof.point((i + 1) / 8, su, sv);
        add('roofRidge', tube([a[0], a[1] + 0.07, a[2]], [b[0], b[1] + 0.07, b[2]], 0.13, 6));
      }
    }
  }
  add('white', box(0.05, 0.26, 30.3, 7.64, 4.42, 6), box(0.05, 0.26, 30.3, 19.56, 4.42, 6), box(11.96, 0.26, 0.05, 13.6, 4.42, -9.1), box(11.96, 0.26, 0.05, 13.6, 4.42, 21.1));

  // ---------------------------------------------------------------- tunnel portal
  const shape = new THREE.Shape();
  shape.moveTo(-6, 0);
  shape.lineTo(6, 0);
  shape.lineTo(6, 7.7);
  shape.lineTo(-6, 7.7);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-2.5, 0);
  hole.lineTo(-2.5, 3.4);
  hole.absarc(0, 3.4, 2.5, Math.PI, 0, true);
  hole.lineTo(2.5, 0);
  hole.closePath();
  shape.holes.push(hole);
  const portal = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false, curveSegments: 20 });
  const puv = portal.attributes.uv;
  for (let i = 0; i < puv.count; i++) puv.setXY(i, puv.getX(i) / 2.4, puv.getY(i) / 1.2);
  portal.translate(0, 0.15, 84);
  add('stone', portal);
  for (let k = 0; k < 14; k++) {
    const th = (Math.PI * (k + 0.5)) / 14;
    add('stoneLight', box(0.34, 0.56, 0.24, 2.74 * Math.cos(th), 0.15 + 3.4 + 2.74 * Math.sin(th), 83.94, 0, 0, th - Math.PI / 2));
  }
  for (const sx of [-2.74, 2.74]) add('stoneLight', box(0.56, 3.4, 0.24, sx, 1.85, 83.94));
  add('stoneLight', box(1.9, 0.6, 0.16, 0, 6.75, 83.94));
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.6), M.black);
  dark.position.set(0, 3.45, 84.7);
  dark.rotation.y = Math.PI;
  group.add(dark);
  add('tunnelDark', box(5.8, 6.6, 3.4, 0, 3.45, 86.5));

  // ---------------------------------------------------------------- cutting walls and fences
  add('stone', wbox(0.36, 1.1, 112, -2.62, 0.65, 28, 1 / 2.4), wbox(0.36, 1.1, 49.5, 2.62, 0.65, 59.25, 1 / 2.4));
  add('concrete', box(0.46, 0.08, 112, -2.62, 1.24, 28), box(0.46, 0.08, 49.5, 2.62, 1.24, 59.25));
  fence(-2.62, -28, -2.62, 83.5, 1.28);
  fence(2.62, 35, 2.62, 83.5, 1.28);

  // ---------------------------------------------------------------- lanterns and wind chimes
  for (const z of [-15, -3, 9, 21]) {
    const body = new THREE.SphereGeometry(0.17, 16, 12);
    body.scale(1, 1.25, 1);
    body.translate(2.35, 3.72, z);
    add('lantern', body);
    add('steelGreen', cyl(0.09, 0.05, 2.35, 3.95, z, 'y', 12), cyl(0.09, 0.05, 2.35, 3.49, z, 'y', 12), tube([2.35, 4.22, z], [2.35, 3.97, z], 0.008, 5));
  }
  const chimes = [];
  for (const z of [-21, -9, 3, 15, 27]) {
    const g = new THREE.Group();
    g.position.set(2.05, 4.2, z);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.chime);
    bell.position.y = -0.26;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.22), M.paper);
    strip.position.y = -0.5;
    const cord = new THREE.Mesh(cyl(0.003, 0.4, 0, -0.2, 0, 'y', 4), M.steelGreen);
    g.add(bell, strip, cord);
    group.add(g);
    chimes.push(g);
  }

  // ---------------------------------------------------------------- shore rocks
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i);
    const y = rp.getY(i);
    const z = rp.getZ(i);
    const n = 1 + 0.28 * Math.sin(x * 5.1 + y * 3.3) * Math.cos(z * 4.7 + x * 2.1) + 0.14 * Math.sin(z * 9.3 + y * 7.7);
    rp.setXYZ(i, x * n, y * n * 0.72, z * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = patchUnderwater(std({ color: '#8f8a82', roughness: 0.92, flatShading: true }));
  const rocks = [];
  const shore = (cx, cz, rx, rz, count, skipIsland) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (r() - 0.5) * 0.05;
      let s = 1.22;
      let h = groundHeight(cx + Math.cos(a) * rx * s, cz + Math.sin(a) * rz * s);
      if (h > 0.05) continue;
      while (s > 0.5 && h < 0.02) {
        s -= 0.01;
        h = groundHeight(cx + Math.cos(a) * rx * s, cz + Math.sin(a) * rz * s);
      }
      if (s <= 0.5) continue;
      const x = cx + Math.cos(a) * rx * (s + 0.01);
      const z = cz + Math.sin(a) * rz * (s + 0.01);
      if (skipIsland && Math.hypot((x - 10) / 40, (z - 18) / 62) < 1.12) continue;
      if (Math.abs(x) < 4.2) continue;
      const sc = 0.45 + r() * 0.75;
      rocks.push([x, h - 0.12 * sc, z, sc * (0.8 + r() * 0.6), sc * (0.7 + r() * 0.5), sc * (0.8 + r() * 0.6), r() * 6.28]);
    }
  };
  shore(10, 18, 40, 62, 240, false);
  shore(6, 128, 80, 62, 300, true);
  for (const [cx, cz] of [[-40, -24], [-46, 8], [36, -52], [22, -66], [-24, -62], [56, -30], [-58, -50]]) {
    for (let k = 0; k < 4; k++) {
      const sc = 0.7 + r() * 1.5;
      rocks.push([cx + (r() - 0.5) * 6, -0.35 - r() * 0.5, cz + (r() - 0.5) * 6, sc * (0.9 + r() * 0.5), sc * (0.8 + r() * 0.6), sc * (0.9 + r() * 0.5), r() * 6.28]);
    }
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  rocks.forEach((q, i) => {
    dummy.position.set(q[0], q[1], q[2]);
    dummy.rotation.set(0, q[6], 0);
    dummy.scale.set(q[3], q[4], q[5]);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // ---------------------------------------------------------------- assemble
  for (const key of Object.keys(acc)) {
    const mesh = new THREE.Mesh(mergeAll(acc[key]), M[key]);
    const noShadow = key === 'pool' || key === 'bulb' || key === 'black' || key === 'tunnelDark' || key === 'glassLit' || key === 'doorGlass';
    mesh.castShadow = !noShadow;
    mesh.receiveShadow = key !== 'bulb' && key !== 'lantern' && key !== 'black';
    group.add(mesh);
  }
  const poolMesh = new THREE.Mesh(mergeAll(pools), M.pool);
  poolMesh.renderOrder = 2;
  group.add(poolMesh);

  let lastClock = -1;
  return {
    planters,
    update(dt, env) {
      const L = env.current.lights;
      M.glassLit.emissiveIntensity = 1.9 * L;
      M.doorGlass.emissiveIntensity = 0.9 * L;
      M.interior.emissiveIntensity = 0.1 + 0.75 * L;
      M.bulb.emissiveIntensity = 0.35 + 3.4 * L;
      M.lantern.emissiveIntensity = 0.05 + 1.5 * L;
      M.boards.emissiveIntensity = 0.13 * L;
      M.vending.emissiveIntensity = 0.9 * L;
      M.sign.emissiveIntensity = 0.5 * L;
      clockMat.emissiveIntensity = 0.7 * L;
      M.pool.opacity = 0.5 * L;
      const hour = env.current.hour;
      const minute = Math.floor(hour * 60);
      if (minute !== lastClock) {
        lastClock = minute;
        drawClock(clockCtx, hour);
        clockTex.needsUpdate = true;
      }
      const t = U.uTime.value;
      chimes.forEach((c, i) => {
        c.rotation.z = Math.sin(t * 1.7 + i * 1.9) * 0.2 + Math.sin(t * 0.55 + i) * 0.12;
        c.rotation.x = Math.sin(t * 1.3 + i * 0.7) * 0.14;
      });
    },
  };
}
