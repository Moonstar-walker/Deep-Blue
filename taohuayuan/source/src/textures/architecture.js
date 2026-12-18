import { Pix } from '../pixel.js';
import { tone, rgb, scale, mix } from '../palette.js';
import { hash2, vnoise, fbm, white } from '../noise.js';

function plaster(P, x, y, h, base = 0.74) {
  let t = base + (fbm(x * 0.045 + 3.1, y * 0.045 + 1.7, 3) - 0.5) * 0.24;
  const low = h - y;
  if (low < 16) t -= (1 - low / 16) * 0.22;
  if (y < 16) t -= (1 - y / 16) * 0.34;
  if (hash2(x >> 1, 91) > 0.84 && y < 28) t -= 0.1 * (1 - y / 28);
  P.set(x, y, tone('wall', t, x, y, 0.8));
}

function plinth(P, x, y, row) {
  const bx = x + (row & 1) * 5;
  const jx = bx % 11 === 0;
  const id = hash2(Math.floor(bx / 11), row + 40);
  P.set(x, y, jx || y === row * 3 + 2 ? rgb('indigo', 1) : tone('indigo', 0.42 + id * 0.3, x, y, 0.6));
}

function lattice(P, E, x, y, w, h, seed) {
  P.rect(x, y, w, h, rgb('ochre', 1));
  P.rect(x + 1, y + 1, w - 2, h - 2, rgb('ochre', 2));
  for (let j = 2; j < h - 2; j++) {
    for (let i = 2; i < w - 2; i++) {
      const bar = (i - 2) % 5 === 0 || (j - 2) % 6 === 0;
      const paper = mix(rgb('gamboge', 3), rgb('wall', 4), 0.62 + hash2(i + seed, j) * 0.25);
      if (bar) {
        P.set(x + i, y + j, rgb('ochre', 2));
      } else {
        P.set(x + i, y + j, paper);
        E.set(x + i, y + j, [255, 255, 255]);
      }
    }
  }
  P.rect(x + 2, y + h - 3, w - 4, 1, rgb('ochre', 3));
}

function door(P, E, x, y, w, h, seed) {
  P.rect(x - 3, y - 3, w + 6, h + 3, rgb('ochre', 0));
  P.rect(x - 2, y - 2, w + 4, h + 2, rgb('ochre', 1));
  const half = w >> 1;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const leaf = i < half ? 0 : 1;
      const lx = leaf ? i - half : half - 1 - i;
      const seam = i === half - 1 || i === half;
      if (j < h * 0.46) {
        const bar = lx % 5 === 4 || j % 6 === 5 || j === 0;
        if (bar || seam) P.set(x + i, y + j, rgb('ochre', 2));
        else {
          P.set(x + i, y + j, mix(rgb('gamboge', 3), rgb('wall', 4), 0.6 + hash2(i + seed, j) * 0.25));
          E.set(x + i, y + j, [255, 255, 255]);
        }
      } else {
        const plank = lx % 6 === 5;
        P.set(x + i, y + j, seam ? rgb('ochre', 0) : tone('ochre', 0.36 + (hash2(leaf + seed, Math.floor(lx / 6)) - 0.5) * 0.2 - (plank ? 0.12 : 0), x + i, y + j, 0.5));
      }
    }
  }
  P.set(x + half - 2, y + ((h * 0.5) | 0), rgb('gamboge', 1));
  P.set(x + half + 1, y + ((h * 0.5) | 0), rgb('gamboge', 1));
  P.rect(x - 2, y + h - 3, w + 4, 3, rgb('ochre', 3));
}

function post(P, x, y0, y1) {
  for (let y = y0; y < y1; y++) {
    P.set(x, y, rgb('ochre', 1));
    P.set(x + 1, y, tone('ochre', 0.42, x + 1, y, 0.3));
    P.set(x + 2, y, tone('ochre', 0.36, x + 2, y, 0.3));
    P.set(x + 3, y, rgb('ochre', 0));
  }
}

export function frontWall(w, h, kind) {
  const P = new Pix(w, h);
  const E = new Pix(w, h);
  const seed = w * 7 + h;
  if (kind === 'thatch') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) P.set(x, y, tone('loess', 0.4 + (fbm(x * 0.07, y * 0.07, 3) - 0.5) * 0.4 + (hash2(x >> 1, y >> 1) - 0.5) * 0.1, x, y, 0.9));
    const dw = Math.round(h * 0.72);
    const dx = (w >> 1) - (dw >> 1);
    for (let y = h - dw; y < h; y++) for (let x = dx; x < dx + dw; x++) P.set(x, y, tone('ochre', 0.1 + ((x - dx) % 7 === 0 ? 0.12 : 0) + (y - (h - dw) < 3 ? 0.2 : 0), x, y, 0.4));
    P.rect(dx - 2, h - dw - 3, dw + 4, 3, rgb('ochre', 3));
    return { color: P, glow: E };
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) plaster(P, x, y, h);
  for (let y = h - 7; y < h; y++) for (let x = 0; x < w; x++) plinth(P, x, y, ((y - (h - 7)) / 3) | 0);
  const bays = kind === 'main' ? [0, 0.19, 0.39, 0.61, 0.81, 1] : [0, 0.3, 0.7, 1];
  const mid = (bays.length - 1) >> 1;
  for (let i = 0; i < bays.length; i++) {
    const x = Math.min(w - 4, Math.round(bays[i] * w));
    post(P, x, 6, h - 7);
  }
  P.rect(0, 5, w, 4, rgb('ochre', 1));
  P.rect(0, 9, w, 1, rgb('ochre', 0));
  P.rect(0, 12, w, 1, rgb('ochre', 3));
  for (let i = 0; i < bays.length - 1; i++) {
    const x0 = Math.round(bays[i] * w) + 6;
    const x1 = Math.round(bays[i + 1] * w) - 2;
    const bw = x1 - x0;
    if (i === mid) {
      const dw = Math.min(40, bw - 8);
      const dh = Math.min(48, h - 7 - 14);
      const dx = x0 + ((bw - dw) >> 1);
      door(P, E, dx, h - 7 - dh, dw, dh, seed);
      P.rect(x0 + ((bw - 26) >> 1), 14, 26, 9, rgb('indigo', 0));
      P.rect(x0 + ((bw - 26) >> 1) + 1, 15, 24, 7, rgb('indigo', 1));
      for (let k = 0; k < 4; k++) P.rect(x0 + ((bw - 26) >> 1) + 3 + k * 5, 17, 3, 3, rgb('gamboge', 2));
      if (kind === 'main') {
        for (const cx of [dx - 13, dx + dw + 6]) {
          P.rect(cx, h - 7 - dh + 2, 7, 34, rgb('cinnabar', 1));
          P.rect(cx, h - 7 - dh + 2, 1, 34, rgb('cinnabar', 2));
          for (let k = 0; k < 6; k++) P.rect(cx + 2, h - 7 - dh + 5 + k * 5, 3, 3, rgb('cinnabar', 0));
        }
      }
    } else {
      const ww = Math.min(30, bw - 6);
      lattice(P, E, x0 + ((bw - ww) >> 1), 19, ww, 26, seed + i * 13);
    }
  }
  return { color: P, glow: E };
}

export function backWall(w, h, kind) {
  const P = new Pix(w, h);
  const E = new Pix(w, h);
  if (kind === 'thatch') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) P.set(x, y, tone('loess', 0.38 + (fbm(x * 0.07, y * 0.07, 3) - 0.5) * 0.4, x, y, 0.9));
    return { color: P, glow: E };
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) plaster(P, x, y, h, 0.7);
  for (let y = h - 7; y < h; y++) for (let x = 0; x < w; x++) plinth(P, x, y, ((y - (h - 7)) / 3) | 0);
  P.rect(0, 5, w, 4, rgb('ochre', 1));
  post(P, 0, 6, h - 7);
  post(P, w - 4, 6, h - 7);
  const n = kind === 'main' ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const cx = Math.round(((i + 0.5) / n) * w);
    lattice(P, E, cx - 9, 16, 18, 16, w + i * 7);
  }
  return { color: P, glow: E };
}

export function gableWall(d, h, gh, kind) {
  const P = new Pix(d, h + gh);
  const E = new Pix(d, h + gh);
  const half = d / 2;
  for (let y = 0; y < h + gh; y++) {
    const lim = y < gh ? (y / gh) * half : half;
    for (let x = 0; x < d; x++) {
      const e = half - Math.abs(x + 0.5 - half);
      if (e > lim) continue;
      if (kind === 'thatch') P.set(x, y, tone('loess', 0.4 + (fbm(x * 0.07, y * 0.07, 3) - 0.5) * 0.4, x, y, 0.9));
      else {
        plaster(P, x, y, h + gh, 0.7);
        if ((y >= gh + 3 && y < gh + 6) || (y < gh && e > lim - 3)) P.set(x, y, tone('ochre', 0.3, x, y, 0.4));
      }
    }
  }
  if (kind !== 'thatch') {
    const cy = gh + 6;
    for (let y = h - 7; y < h; y++) for (let x = 0; x < d; x++) plinth(P, x, y, ((y - (h - 7)) / 3) | 0);
    P.rect(0, gh + 4, d, 3, rgb('ochre', 1));
    post(P, 0, gh + 6, h - 7);
    post(P, d - 4, gh + 6, h - 7);
    if (d > 90) lattice(P, E, (d >> 1) - 12, cy + 12, 24, 20, d);
  }
  return { color: P, glow: E };
}

export function roofTiles(w, h) {
  const P = new Pix(w, h);
  for (let y = 0; y < h; y++) {
    const fromEave = h - 1 - y;
    const row = Math.floor(fromEave / 7);
    const ry = fromEave % 7;
    for (let x = 0; x < w; x++) {
      const col = Math.floor(x / 6);
      let t = 0.47 + (hash2(col, row) - 0.5) * 0.24 + (vnoise(x * 0.05, y * 0.05) - 0.5) * 0.2;
      if (ry === 6) t -= 0.2;
      else if (ry === 0) t += 0.1;
      if (x % 6 === 0) t -= 0.16;
      let c = tone('indigo', t, x, y, 0.6);
      if (fbm(x * 0.06 + 9, y * 0.06, 2) > 0.63 && fromEave < h * 0.6) c = mix(c, rgb('jade', 1), 0.45);
      if (y < 6) c = tone('indigo', 0.14 + (x % 6 === 3 ? 0.34 : 0), x, y, 0.2);
      const drop = fromEave < 3 && x % 6 < 2;
      P.set(x, y, c, drop ? 0 : 255);
      if (white(x + 400, y) > 0.9972 && y > 6 && !drop) P.set(x, y, rgb('peach', 4));
    }
  }
  return P;
}

export function roofThatch(w, h) {
  const P = new Pix(w, h);
  for (let y = 0; y < h; y++) {
    const fromEave = h - 1 - y;
    for (let x = 0; x < w; x++) {
      const t = 0.52 + (hash2(x, y >> 2) - 0.5) * 0.4 + (vnoise(x * 0.3, y * 0.05) - 0.5) * 0.3 + (y % 9 === 0 ? -0.12 : 0);
      const c = tone('loess', t, x, y, 0.8);
      const ragged = fromEave < 4 && hash2(x, 5) > 0.45;
      P.set(x, y, c, ragged ? 0 : 255);
    }
  }
  return P;
}

export function bridgeDeck(w, h) {
  const P = new Pix(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const row = Math.floor(y / 12);
      const seam = y % 12 === 0 || x === (w >> 1) + (row & 1) * 4 - 2 || x === 0 || x === w - 1;
      const t = 0.6 + (hash2(row, x > w / 2 ? 1 : 2) - 0.5) * 0.3 + (white(x, y) - 0.5) * 0.08;
      P.set(x, y, seam ? rgb('indigo', 1) : tone('indigo', t, x, y, 0.6));
    }
  }
  return P;
}

