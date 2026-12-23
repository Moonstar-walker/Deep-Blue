import * as THREE from 'three';
import { makeCanvas, canvasTexture, mulberry32, fbm, hash2, lerp, clamp } from './util.js';

function wavyStroke(ctx, x0, y0, x1, y1, amp, freq, phase, color, width) {
  ctx.beginPath();
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(x0, x1, t) + Math.sin(t * freq + phase) * amp;
    const y = lerp(y0, y1, t);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function makeBarkTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c3a27';
  ctx.fillRect(0, 0, 256, 256);
  const dark = new THREE.Color('#35201a');
  const light = new THREE.Color('#86593c');
  const tmp = new THREE.Color();
  for (let x = 0; x < 256; x += 2) {
    for (let y = 0; y < 256; y += 4) {
      const n = fbm(x * 0.06 + 3.2, y * 0.018, 3, 9);
      const ridge = Math.sin(x * 0.21 + Math.sin(y * 0.04 + x * 0.02) * 1.7) * 0.5 + 0.5;
      const k = clamp(n * 0.55 + ridge * 0.45, 0, 1);
      tmp.copy(dark).lerp(light, k);
      ctx.fillStyle = `rgb(${(tmp.r * 255) | 0},${(tmp.g * 255) | 0},${(tmp.b * 255) | 0})`;
      ctx.fillRect(x, y, 2, 4);
    }
  }
  const rand = mulberry32(41);
  for (let i = 0; i < 34; i++) {
    const x = rand() * 256;
    wavyStroke(ctx, x, rand() * 256, x + (rand() - 0.5) * 14, rand() * 256 + 60, 2.5 + rand() * 2.5, 0.08 + rand() * 0.05, rand() * 6, 'rgba(28,15,11,0.45)', 1 + rand() * 2.2);
  }
  for (let i = 0; i < 24; i++) {
    const x = rand() * 256;
    wavyStroke(ctx, x, rand() * 256, x + (rand() - 0.5) * 10, rand() * 256 + 50, 2 + rand() * 2, 0.07, rand() * 6, 'rgba(215,165,116,0.22)', 1 + rand() * 1.2);
  }
  for (let i = 0; i < 5; i++) {
    const x = 20 + rand() * 216;
    const y = 20 + rand() * 216;
    for (let r = 12; r > 0; r -= 2.5) {
      ctx.strokeStyle = `rgba(35,19,14,${0.18 + (12 - r) * 0.025})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.62, r, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

export function makeLogEndTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.save();
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createRadialGradient(58, 56, 4, 64, 64, 62);
  g.addColorStop(0, '#f4d29c');
  g.addColorStop(0.45, '#e2b77c');
  g.addColorStop(0.83, '#c6965c');
  g.addColorStop(0.93, '#8a5c3b');
  g.addColorStop(1, '#4a2d1f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const rand = mulberry32(11);
  for (let i = 0; i < 10; i++) {
    const r = 6 + i * 5.2 + rand() * 2.2;
    ctx.strokeStyle = `rgba(112,70,40,${0.34 - i * 0.015})`;
    ctx.lineWidth = 1.3 + rand() * 0.8;
    ctx.beginPath();
    ctx.ellipse(62 + rand() * 4 - 2, 64 + rand() * 4 - 2, r * (0.92 + rand() * 0.12), r * (0.88 + rand() * 0.14), rand() * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2;
    const r0 = 6 + rand() * 8;
    const r1 = 26 + rand() * 30;
    ctx.strokeStyle = `rgba(84,48,28,${0.36 + rand() * 0.2})`;
    ctx.lineWidth = 1 + rand() * 1.2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
    ctx.lineTo(64 + Math.cos(a + 0.14) * r1, 64 + Math.sin(a + 0.14) * r1);
    ctx.stroke();
  }
  const speck = mulberry32(13);
  for (let i = 0; i < 90; i++) {
    const a = speck() * Math.PI * 2;
    const r = Math.sqrt(speck()) * 58;
    ctx.fillStyle = `rgba(255,236,200,${0.05 + speck() * 0.09})`;
    ctx.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.4, 1.4);
  }
  ctx.restore();
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const r = 59 + rand() * 2.5;
    ctx.fillStyle = i % 3 === 0 ? '#3d2419' : '#543426';
    ctx.beginPath();
    ctx.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 4.5 + rand() * 2.5, 3 + rand() * 2, a, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(c, { repeat: [1, 1], wrap: THREE.ClampToEdgeWrapping });
}

export function makeRoofTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#243f36';
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(57);
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const offset = r % 2 === 0 ? 0 : -18;
    for (let i = -1; i < 8; i++) {
      const x = i * 36 + offset + (rand() - 0.5) * 2;
      const hueShift = rand();
      const base = new THREE.Color().setHSL(0.43 + (rand() - 0.5) * 0.025, 0.25 + rand() * 0.08, 0.19 + hueShift * 0.09);
      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(x + 1, y + 1, 34, rh - 2);
      ctx.fillStyle = 'rgba(9,20,17,0.5)';
      ctx.fillRect(x, y + rh - 3.5, 36, 3.5);
      ctx.fillStyle = 'rgba(160,198,178,0.12)';
      ctx.fillRect(x + 1, y + 1, 34, 2);
      ctx.fillStyle = 'rgba(6,16,13,0.38)';
      ctx.fillRect(x, y, 2, rh);
      ctx.fillStyle = 'rgba(180,212,192,0.08)';
      ctx.fillRect(x + 17, y + 4, 1.2, rh - 8);
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = `rgba(12,26,21,${0.12 + rand() * 0.14})`;
        ctx.fillRect(x + 4 + rand() * 26, y + 5 + rand() * (rh - 10), 1 + rand() * 1.5, 3 + rand() * 4);
      }
    }
  }
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(168,198,176,${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 256, 3 + rand() * 6, 1.5 + rand() * 2.5, rand(), 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

export function makeWoodPlankTexture(base = '#8a5a3c', dark = '#5d3a27', light = '#b07c52') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 5;
  const rh = 256 / rows;
  const rand = mulberry32(83);
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const tone = 0.88 + rand() * 0.22;
    ctx.fillStyle = `rgba(255,255,255,${(tone - 1) * 0.5 + 0.02})`;
    ctx.fillRect(0, y, 256, rh);
    for (let i = 0; i < 26; i++) {
      const yy = y + 4 + rand() * (rh - 8);
      ctx.strokeStyle = rand() > 0.45 ? `${dark}88` : `${light}55`;
      ctx.lineWidth = 0.6 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(rand() * 60 - 30, yy);
      for (let x = 20; x <= 280; x += 20) {
        const wy = yy + Math.sin(x * 0.035 + r * 1.7 + i) * 1.9 + (rand() - 0.5) * 1.2;
        ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,16,10,0.55)';
    ctx.fillRect(0, y + rh - 2, 256, 2);
    ctx.fillStyle = 'rgba(255,230,200,0.14)';
    ctx.fillRect(0, y + 1, 256, 1.2);
    const split = Math.floor(rand() * 4);
    for (let s = 0; s < split; s++) {
      const x = rand() * 256;
      ctx.fillStyle = 'rgba(28,15,10,0.42)';
      ctx.fillRect(x, y, 2, rh - 2);
    }
    if (rand() > 0.35) {
      const kx = 30 + rand() * 196;
      const ky = y + rh * (0.35 + rand() * 0.3);
      ctx.strokeStyle = 'rgba(50,28,16,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(kx, ky, 7, 3.2, 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(42,23,13,0.45)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 3.2, 1.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

export function makeBrickTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8b8a4';
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(97);
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const bw = 44;
    const offset = r % 2 === 0 ? 0 : -bw / 2;
    for (let i = -1; i < 7; i++) {
      const x = i * bw + offset + 2.2;
      const hue = 12 + rand() * 12;
      const sat = 18 + rand() * 14;
      const lit = 36 + rand() * 16;
      ctx.fillStyle = `hsl(${hue}, ${sat}%, ${lit}%)`;
      ctx.fillRect(x, y + 2.2, bw - 4.2, rh - 4.2);
      const grad = ctx.createLinearGradient(x, y, x + bw, y + rh);
      grad.addColorStop(0, 'rgba(255,235,215,0.14)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(20,10,8,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y + 2.2, bw - 4.2, rh - 4.2);
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(20,10,8,0.14)' : 'rgba(255,230,210,0.12)';
        ctx.fillRect(x + rand() * (bw - 8), y + 4 + rand() * (rh - 10), 2 + rand() * 5, 1 + rand() * 2);
      }
    }
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

export function makeStoneTexture(tone = '#8d8780') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, 128, 128);
  const base = new THREE.Color(tone);
  const dark = base.clone().multiplyScalar(0.55);
  const light = base.clone().multiplyScalar(1.32);
  const tmp = new THREE.Color();
  for (let x = 0; x < 128; x += 2) {
    for (let y = 0; y < 128; y += 2) {
      const n = fbm(x * 0.06, y * 0.06, 3, 33);
      tmp.copy(dark).lerp(light, n);
      ctx.fillStyle = `rgb(${(tmp.r * 255) | 0},${(tmp.g * 255) | 0},${(tmp.b * 255) | 0})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const rand = mulberry32(31);
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = `rgba(30,28,30,${0.12 + rand() * 0.15})`;
    ctx.lineWidth = 0.8 + rand();
    ctx.beginPath();
    let x = rand() * 128;
    let y = rand() * 128;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rand() - 0.5) * 26;
      y += rand() * 12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

export function makeSnowTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f9ff';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const n = fbm(x * 0.035, y * 0.035, 3, 13);
      const fine = hash2(x, y, 3);
      const n2 = fbm(x * 0.14 + 3, y * 0.14, 2, 17);
      let r = 247 - n * 13 - n2 * 6;
      let g = 250 - n * 9 - n2 * 5;
      let b = 255 - n * 4 - n2 * 3;
      if (fine > 0.994) {
        r = 255;
        g = 255;
        b = 255;
      } else if (fine < 0.008) {
        r -= 14;
        g -= 8;
        b -= 2;
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(c, { repeat: [3.4, 3.4] });
}

export function makeFrostBumpTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const v = 128 + (fbm(x * 0.07, y * 0.07, 3, 51) - 0.5) * 150;
      const i = (y * 128 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = clamp(v, 0, 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(c, { repeat: [3.4, 3.4], srgb: false });
}

export function makeCarpetTexture() {
  const c = makeCanvas(512, 384);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#621927';
  ctx.fillRect(0, 0, 512, 384);

  const drawStar = (cx, cy, r, points, inner, color, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = rot + (i * Math.PI) / points;
      const rr = i % 2 === 0 ? r : r * inner;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  const border = 26;
  ctx.strokeStyle = '#e9d5ae';
  ctx.lineWidth = 7;
  ctx.strokeRect(12, 12, 488, 360);
  ctx.strokeStyle = '#c49a54';
  ctx.lineWidth = 3;
  ctx.strokeRect(23, 23, 466, 338);
  ctx.fillStyle = '#23453a';
  ctx.fillRect(30, 30, 452, 324);
  ctx.fillStyle = '#6a1d2b';
  ctx.fillRect(44, 44, 424, 296);

  ctx.save();
  ctx.beginPath();
  ctx.rect(44, 44, 424, 296);
  ctx.clip();

  ctx.strokeStyle = 'rgba(235, 212, 172, 0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(62, 62, 388, 260);
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(196, 154, 84, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(74, 74, 364, 236);

  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    const x = 74 + t * 364;
    ctx.fillStyle = i % 2 === 0 ? '#e5cfaa' : '#c49a54';
    ctx.save();
    ctx.translate(x, 74);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
    ctx.save();
    ctx.translate(x, 310);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }

  drawStar(256, 192, 88, 12, 0.46, '#e8d3ad');
  drawStar(256, 192, 88, 12, 0.4, '#c99d56', 0.13);
  drawStar(256, 192, 58, 8, 0.5, '#6a1d2b');
  drawStar(256, 192, 40, 8, 0.48, '#e8d3ad');
  drawStar(256, 192, 18, 6, 0.5, '#2a5142');

  drawStar(128, 192, 52, 8, 0.5, '#e4cda4');
  drawStar(128, 192, 36, 8, 0.48, '#2a5142');
  drawStar(128, 192, 14, 6, 0.5, '#c99d56');
  drawStar(384, 192, 52, 8, 0.5, '#e4cda4');
  drawStar(384, 192, 36, 8, 0.48, '#2a5142');
  drawStar(384, 192, 14, 6, 0.5, '#c99d56');

  const corners = [
    [108, 106],
    [404, 106],
    [108, 278],
    [404, 278],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy] = corners[i];
    ctx.strokeStyle = '#c89e58';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.stroke();
    drawStar(cx, cy, 13, 6, 0.45, '#e6d0a8', i * 0.6);
  }
  ctx.restore();

  const rand = mulberry32(5);
  for (let i = 0; i < 7000; i++) {
    const x = rand() * 512;
    const y = rand() * 384;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,205,0.045)' : 'rgba(20,8,12,0.06)';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  return canvasTexture(c, { repeat: [1, 1], wrap: THREE.ClampToEdgeWrapping });
}

export function makeGlowTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,244,214,0.85)');
  g.addColorStop(0.45, 'rgba(255,214,150,0.32)');
  g.addColorStop(0.75, 'rgba(255,190,120,0.08)');
  g.addColorStop(1, 'rgba(255,180,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = canvasTexture(c, { wrap: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  return t;
}

export function makeFlameTexture() {
  const c = makeCanvas(128, 192);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 192);
  const grad = ctx.createRadialGradient(64, 132, 4, 64, 112, 92);
  grad.addColorStop(0, 'rgba(255,252,232,1)');
  grad.addColorStop(0.22, 'rgba(255,232,150,0.98)');
  grad.addColorStop(0.5, 'rgba(255,158,58,0.9)');
  grad.addColorStop(0.78, 'rgba(238,84,28,0.48)');
  grad.addColorStop(1, 'rgba(200,40,10,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.bezierCurveTo(84, 58, 112, 88, 104, 130);
  ctx.bezierCurveTo(98, 166, 78, 184, 64, 186);
  ctx.bezierCurveTo(48, 184, 26, 166, 22, 132);
  ctx.bezierCurveTo(18, 102, 44, 84, 48, 58);
  ctx.bezierCurveTo(52, 68, 58, 42, 64, 12);
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  const cut = ctx.createRadialGradient(52, 84, 2, 52, 92, 28);
  cut.addColorStop(0, 'rgba(0,0,0,0.5)');
  cut.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cut;
  ctx.beginPath();
  ctx.ellipse(44, 108, 22, 42, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  return canvasTexture(c, { wrap: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}

export function makeSnowflakeTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  const halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  halo.addColorStop(0, 'rgba(255,255,255,0.85)');
  halo.addColorStop(0.35, 'rgba(244,250,255,0.35)');
  halo.addColorStop(1, 'rgba(240,248,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.97)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.1;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(32 + ca * 3, 32 + sa * 3);
    ctx.lineTo(32 + ca * 23, 32 + sa * 23);
    ctx.stroke();
    for (const d of [13, 18]) {
      const bx = 32 + ca * d;
      const by = 32 + sa * d;
      for (const s of [-1, 1]) {
        const ba = a + s * 0.65;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * 6, by + Math.sin(ba) * 6);
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  ctx.arc(32, 32, 4.2, 0, Math.PI * 2);
  ctx.fill();
  return canvasTexture(c, { wrap: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}

export function makeSoftDotTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return canvasTexture(c, { wrap: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}

export function makeSmokeTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const rand = mulberry32(733);
  for (let i = 0; i < 16; i++) {
    const x = 34 + rand() * 60;
    const y = 34 + rand() * 60;
    const r = 16 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,252,246,0.36)');
    g.addColorStop(0.6, 'rgba(248,246,244,0.14)');
    g.addColorStop(1, 'rgba(244,244,246,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const halo = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  halo.addColorStop(0, 'rgba(255,253,248,0.4)');
  halo.addColorStop(0.7, 'rgba(246,246,248,0.16)');
  halo.addColorStop(1, 'rgba(240,242,248,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  return canvasTexture(c, { wrap: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
}

export function makeTableTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eef4f8';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const n = fbm(x * 0.024, y * 0.024, 3, 71);
      const v = 236 + n * 16;
      d[i] = v - 4;
      d[i + 1] = v - 1;
      d[i + 2] = v + 2;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rand = mulberry32(17);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 0.5 + rand() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(c, { repeat: [6, 6] });
}

export function makePlaqueTexture() {
  const c = makeCanvas(512, 192);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 512, 192);
  g.addColorStop(0, '#6e5224');
  g.addColorStop(0.28, '#b58e4b');
  g.addColorStop(0.5, '#e2c17e');
  g.addColorStop(0.72, '#b28a47');
  g.addColorStop(1, '#664b20');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = 'rgba(52,34,12,0.85)';
  ctx.lineWidth = 7;
  ctx.strokeRect(12, 12, 488, 168);
  ctx.strokeStyle = 'rgba(255,235,185,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 152);
  ctx.fillStyle = 'rgba(48,30,10,0.78)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 42px Georgia, "Times New Roman", serif';
  ctx.fillText('SNOWVEIL', 256, 86);
  ctx.font = '500 20px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(58,36,12,0.72)';
  ctx.fillText('·  GLASS  OF  WINTER  ·', 256, 134);
  const drawStar = (cx, cy, r, color) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.4;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  drawStar(92, 96, 19, 'rgba(66,42,14,0.65)');
  drawStar(420, 96, 19, 'rgba(66,42,14,0.65)');
  return canvasTexture(c, { repeat: [1, 1], wrap: THREE.ClampToEdgeWrapping });
}

export function makeGiftPatternTexture(style = 'dots') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  if (style === 'dots') {
    ctx.fillStyle = '#f4e7cf';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#9c2b33';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const ox = y % 2 === 0 ? 0 : 8;
        ctx.beginPath();
        ctx.arc(x * 16 + 8 + ox, y * 16 + 8, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === 'stripes') {
    ctx.fillStyle = '#254c3f';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#ead9b8';
    for (let i = -8; i < 16; i++) {
      ctx.save();
      ctx.translate(i * 16, 0);
      ctx.rotate(-0.5);
      ctx.fillRect(0, -40, 5, 220);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#6d1e2c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(224,190,126,0.88)';
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const cx = x * 32 + (y % 2 === 0 ? 16 : 32) + 0;
        const cy = y * 32 + 16;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
        ctx.restore();
      }
    }
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

export function makeEquirectEnvironment(renderer) {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#6f9dcc');
  sky.addColorStop(0.3, '#a9c8e4');
  sky.addColorStop(0.48, '#e9e7e3');
  sky.addColorStop(0.56, '#fbe6cd');
  sky.addColorStop(0.68, '#dbe5ec');
  sky.addColorStop(0.86, '#eef2f5');
  sky.addColorStop(1, '#c9d7e4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  const sun = ctx.createRadialGradient(280, 170, 2, 280, 170, 160);
  sun.addColorStop(0, 'rgba(255,248,224,0.98)');
  sun.addColorStop(0.18, 'rgba(255,232,188,0.75)');
  sun.addColorStop(0.5, 'rgba(255,214,170,0.24)');
  sun.addColorStop(1, 'rgba(255,204,160,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(80, 0, 420, 360);

  const win = ctx.createRadialGradient(760, 220, 4, 760, 220, 130);
  win.addColorStop(0, 'rgba(255,250,238,0.9)');
  win.addColorStop(0.4, 'rgba(255,242,220,0.36)');
  win.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.fillStyle = win;
  ctx.fillRect(600, 60, 340, 320);

  ctx.fillStyle = 'rgba(120,145,170,0.22)';
  for (let i = 0; i < 9; i++) {
    const x = (i * 131 + 40) % 1024;
    const y = 300 + (i % 3) * 14;
    ctx.beginPath();
    ctx.ellipse(x, y, 150, 22 + (i % 2) * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const bounce = ctx.createLinearGradient(0, 300, 0, 512);
  bounce.addColorStop(0, 'rgba(255,250,242,0)');
  bounce.addColorStop(0.6, 'rgba(255,246,234,0.26)');
  bounce.addColorStop(1, 'rgba(245,235,224,0.42)');
  ctx.fillStyle = bounce;
  ctx.fillRect(0, 290, 1024, 222);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  return env;
}