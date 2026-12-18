import { Pix } from '../pixel.js';
import { tone, rgb, mix, bayer } from '../palette.js';
import { hash2, vnoise, fbm, white, rng } from '../noise.js';

export function lantern() {
  const W = 22;
  const H = 40;
  const P = new Pix(W, H);
  const E = new Pix(W, H);
  const st = (x, y, w, h, k) => P.rect(x, y, w, h, rgb('indigo', k));
  st(4, 34, 14, 5, 2);
  st(4, 34, 14, 1, 3);
  st(8, 25, 6, 9, 3);
  st(12, 25, 2, 9, 2);
  st(5, 22, 12, 3, 2);
  st(5, 22, 12, 1, 3);
  st(5, 11, 12, 11, 1);
  for (let y = 13; y < 20; y++) {
    for (let x = 7; x < 15; x++) {
      P.set(x, y, mix(rgb('gamboge', 3), rgb('wall', 4), 0.4));
      E.set(x, y, [255, 255, 255]);
    }
  }
  st(10, 13, 2, 7, 1);
  for (let y = 6; y < 11; y++) {
    const half = 4 + (y - 6) * 2;
    for (let x = 11 - half; x < 11 + half; x++) P.set(x, y, y === 10 ? rgb('indigo', 0) : tone('indigo', 0.3 + (10 - y) * 0.05, x, y, 0.3));
  }
  st(1, 8, 2, 1, 1);
  st(19, 8, 2, 1, 1);
  st(10, 3, 2, 3, 2);
  st(9, 5, 4, 1, 3);
  return { color: P, glow: E };
}

export function fence() {
  const W = 48;
  const H = 26;
  const P = new Pix(W, H);
  for (let i = 0; i < 8; i++) {
    const x = i * 6 + 1;
    const h = 17 + ((hash2(i, 3) * 7) | 0);
    for (let y = H - 1; y >= H - h; y--) {
      for (let k = 0; k < 3; k++) {
        const node = (H - y) % 8 === 0;
        P.set(x + k, y, tone('loess', 0.56 + (k === 0 ? 0.16 : k === 2 ? -0.14 : 0) - (node ? 0.2 : 0) + (y > H - 4 ? -0.2 : 0), x + k, y, 0.4));
      }
    }
  }
  for (const y of [H - 8, H - 16]) for (let x = 0; x < W; x++) P.set(x, y, tone('loess', 0.4, x, y, 0.3));
  for (let i = 0; i < 8; i++) for (const y of [H - 9, H - 17]) P.set(i * 6 + 2, y, rgb('ochre', 1));
  return P;
}

export function boat() {
  const W = 76;
  const H = 28;
  const P = new Pix(W, H);
  for (let x = 2; x < W - 2; x++) {
    const k = (x - 2) / (W - 5);
    const lift = Math.pow(Math.abs(k - 0.5) * 2, 2.6) * 9;
    const top = 10 - lift * 0.75;
    const bot = 21 - lift;
    for (let y = Math.round(top); y <= Math.round(bot); y++) {
      const edge = y <= top + 1;
      const plank = (y - 10) % 4 === 0;
      P.set(x, y, edge ? rgb('ochre', 4) : tone('ochre', 0.4 - (plank ? 0.12 : 0) + (y > bot - 2 ? -0.1 : 0), x, y, 0.5));
    }
  }
  for (let i = 0; i < 24; i++) P.set(58 - i, 14 + i * 0.5, i % 6 === 5 ? rgb('ochre', 0) : rgb('ochre', 3));
  for (let y = 3; y < 21; y++) P.set(22, y, y % 5 === 0 ? rgb('ochre', 0) : rgb('ochre', 2));
  P.rect(19, 15, 7, 2, rgb('ochre', 3));
  return P;
}

export function haystack() {
  const W = 46;
  const H = 48;
  const P = new Pix(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - 22.5) / 22;
      const ny = (y - 30) / 28;
      const d = nx * nx * (1 + Math.max(0, -ny) * 0.5) + ny * ny * (ny < 0 ? 1.05 : 0.16);
      if (d > 1) continue;
      const light = 0.5 - nx * 0.3 - ny * 0.45;
      const t = 0.42 + light * 0.5 + (hash2(x, y >> 2) - 0.5) * 0.32 + (y % 7 === 0 ? -0.1 : 0);
      P.set(x, y, tone('gamboge', t, x, y, 0.9));
    }
  }
  return P;
}

export function jar() {
  const W = 18;
  const H = 20;
  const P = new Pix(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ny = (y - 10) / 9;
      const half = 4 + Math.sqrt(Math.max(0, 1 - ny * ny)) * 4.6;
      if (Math.abs(x - 8.5) > half) continue;
      if (y < 3) {
        if (Math.abs(x - 8.5) < 5) P.set(x, y, rgb('water', 4));
        continue;
      }
      P.set(x, y, tone('indigo', 0.3 + (8 - x) * 0.05 + (x < 5 ? 0.2 : 0), x, y, 0.4));
    }
  }
  P.rect(4, 2, 10, 1, rgb('indigo', 1));
  return P;
}

export function pavilion() {
  const W = 108;
  const H = 120;
  const P = new Pix(W, H);
  P.rect(8, 110, 92, 8, rgb('indigo', 2));
  P.rect(8, 110, 92, 1, rgb('indigo', 4));
  P.rect(12, 116, 84, 2, rgb('indigo', 1));
  for (let y = 108; y < 110; y++) for (let x = 14; x < 94; x++) P.set(x, y, x % 12 === 0 ? rgb('indigo', 1) : rgb('indigo', 3));
  for (const x of [22, 82]) {
    for (let y = 60; y < 110; y++) {
      P.set(x, y, rgb('cinnabar', 0));
      P.set(x + 1, y, rgb('cinnabar', 1));
      P.set(x + 2, y, rgb('cinnabar', 1));
      P.set(x + 3, y, rgb('cinnabar', 0));
    }
  }
  for (const x of [38, 66]) for (let y = 62; y < 110; y++) P.set(x, y, rgb('cinnabar', 0));
  for (let x = 26; x < 82; x++) {
    P.set(x, 98, rgb('ochre', 3));
    P.set(x, 99, rgb('ochre', 2));
    if ((x - 26) % 8 < 6) P.set(x, 101, rgb('ochre', 1));
  }
  P.rect(48, 96, 12, 2, rgb('indigo', 4));
  P.rect(50, 98, 2, 11, rgb('indigo', 3));
  P.rect(56, 98, 2, 11, rgb('indigo', 3));
  for (let x = 0; x < W; x++) {
    const a = Math.abs(x - 54) / 54;
    const eave = 60 - 15 * Math.pow(a, 2.6);
    const top = 22 + Math.max(0, Math.abs(x - 54) - 22) * 0.62 - (Math.abs(x - 54) > 30 ? 0 : 0);
    for (let y = Math.round(top); y <= Math.round(eave); y++) {
      const ry = (y - 22) % 6;
      const seam = x % 6 === 0;
      let t = 0.44 + (hash2(Math.floor(x / 6), Math.floor(y / 6)) - 0.5) * 0.22 + (ry === 0 ? 0.1 : ry === 5 ? -0.18 : 0) - (seam ? 0.14 : 0);
      if (y >= eave - 1) t += 0.16;
      P.set(x, y, tone('indigo', t, x, y, 0.6));
    }
    for (let y = Math.round(eave) + 1; y <= Math.round(eave) + 2; y++) if (a < 0.96) P.set(x, y, rgb('indigo', 0));
  }
  P.rect(30, 20, 48, 3, rgb('indigo', 0));
  P.rect(28, 18, 4, 2, rgb('indigo', 0));
  P.rect(76, 18, 4, 2, rgb('indigo', 0));
  P.rect(52, 11, 4, 9, rgb('gamboge', 1));
  P.rect(53, 9, 2, 3, rgb('gamboge', 2));
  P.rect(44, 62, 20, 7, rgb('indigo', 0));
  for (let k = 0; k < 3; k++) P.rect(47 + k * 5, 64, 3, 3, rgb('gamboge', 2));
  return P;
}

export function post() {
  const W = 10;
  const H = 24;
  const P = new Pix(W, H);
  P.rect(1, 2, 8, 4, rgb('indigo', 3));
  P.rect(1, 2, 8, 1, rgb('indigo', 4));
  P.rect(2, 6, 6, 17, rgb('indigo', 2));
  P.rect(3, 6, 2, 17, rgb('indigo', 3));
  P.rect(2, 21, 6, 2, rgb('indigo', 1));
  return P;
}

// 像素旅人：斗笠 + 月白长衫 + 靛青腰带。dir: 0 正面 / 1 背面 / 2 侧面；frame: 0 / 1 迈步
export function traveler(dir, frame) {
  const W = 24;
  const H = 46;
  const P = new Pix(W, H);
  const skin = [238, 204, 168];
  const skinD = [206, 166, 132];
  const hair = rgb('indigo', 0);
  const robe = rgb('moon', 3);
  const robeD = rgb('moon', 1);
  const sash = rgb('indigo', 3);
  const hat = rgb('gamboge', 2);
  const hatL = rgb('gamboge', 3);
  const hatD = rgb('gamboge', 0);
  const pants = rgb('indigo', 2);
  const shoe = rgb('ochre', 0);
  const lift = frame ? 2 : 0;
  if (dir === 2) {
    P.rect(10 + lift, 35, 3, 8, pants);
    P.rect(11 - lift, 35, 3, 8, rgb('indigo', 1));
    P.rect(10 + lift, 43, 4, 2, shoe);
    P.rect(11 - lift, 43, 4, 2, shoe);
  } else {
    P.rect(8, 35, 3, 8 - lift, pants);
    P.rect(13, 35, 3, 8 - (frame ? 0 : 0), rgb('indigo', 1));
    P.rect(8, 43 - lift, 3, 2, shoe);
    P.rect(13, 43, 3, 2, shoe);
  }
  for (let y = 20; y < 36; y++) {
    for (let x = 7; x < 17; x++) {
      const fold = (x + (y >> 1)) % 4 === 0;
      P.set(x, y, x >= 14 ? robeD : fold && y > 30 ? robeD : robe);
    }
  }
  P.rect(7, 28, 10, 2, sash);
  P.set(12, 30, sash);
  P.set(12, 31, sash);
  const swing = frame ? 1 : -1;
  if (dir === 2) {
    P.rect(11 + swing, 21, 3, 10, robe);
    P.set(11 + swing, 31, skin);
  } else {
    P.rect(5, 21 + (frame ? 1 : 0), 2, 9, robeD);
    P.rect(17, 21 + (frame ? 0 : 1), 2, 9, robeD);
    P.set(5, 30 + (frame ? 1 : 0), skin);
    P.set(6, 30 + (frame ? 1 : 0), skin);
    P.set(17, 30 + (frame ? 0 : 1), skin);
    P.set(18, 30 + (frame ? 0 : 1), skin);
  }
  for (let y = 12; y < 20; y++) {
    for (let x = 8; x < 16; x++) {
      let c = skin;
      if (dir === 1) c = hair;
      else if (dir === 2) c = x < 12 ? hair : skin;
      else if (y < 14) c = hair;
      if (c === skin && (x === 15 || y === 19) && dir === 0) c = skinD;
      P.set(x, y, c);
    }
  }
  if (dir === 0) {
    P.set(10, 16, hair);
    P.set(13, 16, hair);
  }
  if (dir === 1) P.rect(8, 22, 8, 9, rgb('ochre', 2));
  if (dir === 1) P.rect(8, 22, 8, 1, rgb('ochre', 3));
  const hatRows = [[11, 12], [10, 13], [8, 15], [6, 17], [4, 19], [3, 20], [3, 20]];
  for (let k = 0; k < hatRows.length; k++) {
    const [x0, x1] = hatRows[k];
    for (let x = x0; x <= x1; x++) P.set(x, 5 + k, k === 6 ? hatD : x < 11 ? hatL : (x + k) % 3 === 0 ? hatD : hat);
  }
  return P;
}

// 远山：两重山脊 + 山脚水汽抖动消散
export function mountain(variant) {
  const W = 384;
  const H = 150;
  const P = new Pix(W, H);
  const off = variant * 37.7;
  const h1 = (x) => 14 + 92 * fbm(x * 0.0115 + off, 0.5, 4);
  const h2 = (x) => h1(x) + 16 + 34 * fbm(x * 0.021 + off + 9, 2.5, 3);
  for (let x = 0; x < W; x++) {
    const a = h1(x);
    const b = h2(x);
    for (let y = Math.floor(a); y < H; y++) {
      let t;
      if (y < b) {
        t = 0.84 - (y - a) * 0.0022 + (vnoise(x * 0.25, y * 0.04) - 0.5) * 0.1;
        if (y - a < 2) t -= 0.12;
      } else {
        t = 0.5 - (y - b) * 0.002 + (vnoise(x * 0.3 + 7, y * 0.05) - 0.5) * 0.16 + (fbm(x * 0.05, y * 0.02 + off, 2) - 0.5) * 0.2;
        if (y - b < 2) t -= 0.16;
      }
      if (y > H - 50 && bayer(x, y) < (y - (H - 50)) / 50) continue;
      P.set(x, y, tone('indigo', t, x, y, 0.9));
    }
    if (hash2(x, variant + 5) > 0.45) {
      const y0 = Math.floor(b);
      const th = 2 + ((hash2(x >> 1, 9) * 3) | 0);
      for (let k = 1; k <= th; k++) P.set(x, y0 - k, k === th ? rgb('jade', 2) : rgb('jade', 0));
    }
  }
  return P;
}

// 雾带：半透明柔边，贴在场地边缘
export function mist() {
  const W = 256;
  const H = 48;
  const P = new Pix(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const env = Math.pow(Math.sin((Math.PI * x) / W) * Math.sin((Math.PI * y) / H), 1.3);
      const a = (fbm(x * 0.028 + 5, y * 0.11, 3) * 1.5 - 0.12) * env;
      const k = Math.min(1, Math.max(0, a / 0.55));
      if (k <= 0.02) continue;
      P.set(x, y, rgb('moon', 3), Math.round(255 * k * k * (3 - 2 * k) * 0.85));
    }
  }
  return P;
}
