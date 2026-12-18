import { Pix } from '../pixel.js';
import { tone, rgb, mix } from '../palette.js';
import { hash2, vnoise, fbm, worley, white, rng } from '../noise.js';

function limb(P, x0, y0, x1, y1, r0, r1, t) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const r = r0 + (r1 - r0) * k;
    const cx = x0 + (x1 - x0) * k;
    const cy = y0 + (y1 - y0) * k;
    for (let j = -Math.ceil(r); j <= Math.ceil(r); j++) {
      for (let i2 = -Math.ceil(r); i2 <= Math.ceil(r); i2++) {
        if (i2 * i2 + j * j > r * r) continue;
        const lit = (-i2 - j) / (r * 1.6);
        P.set(cx + i2, cy + j, tone('ochre', t + lit * 0.2, cx + i2, cy + j, 0.5));
      }
    }
  }
}

// 桃树：虬曲的赭色枝干 + 成簇的桃粉花团，花团内部按受光方向做明暗抖动
export function peachTree(variant) {
  const W = 128;
  const H = 122;
  const P = new Pix(W, H);
  const r = rng(101 + variant * 17);
  const lean = [0, -7, 6][variant];
  const bx = W / 2;
  const by = H - 2;
  const tx = bx + lean;
  const ty = 74;
  const clusters = [];
  const n = 8 + variant;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.05 + 0.9 * (i / (n - 1))) + (r() - 0.5) * 0.25;
    const len = 26 + r() * 20;
    clusters.push([Math.min(W - 25, Math.max(25, tx + Math.cos(a) * len * 1.25)), ty + Math.sin(a) * len * 0.8 - 4, 13 + r() * 8]);
  }
  clusters.push([tx, ty - 24, 18], [tx - 7, ty - 8, 14], [tx + 8, ty - 10, 13], [tx - 24, ty + 2, 11], [tx + 25, ty + 3, 11], [tx + 14, ty + 13, 8]);
  for (const c of clusters) limb(P, tx, ty, c[0], c[1], 2.2, 0.8, 0.3);
  limb(P, bx, by, tx, ty, 4.8, 3.0, 0.34);
  limb(P, bx - 3, by, bx + 2, by - 6, 3.4, 1.6, 0.3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let best = -1;
      let bestD = 1e9;
      let cl = null;
      for (const c of clusters) {
        const d = Math.hypot(x - c[0], (y - c[1]) * 1.12) / c[2];
        if (d < bestD) {
          bestD = d;
          best = d;
          cl = c;
        }
      }
      const edge = 1 + (vnoise(x * 0.45, y * 0.45) - 0.5) * 0.5;
      if (best > edge) continue;
      const light = 0.5 + ((cl[0] - x) * 0.8 + (cl[1] - y) * 1.0) / (cl[2] * 2.0);
      let t = 0.22 + light * 0.62 + (white(x, y) - 0.5) * 0.3 - best * 0.1;
      let c = tone('peach', t, x, y, 1.0);
      const leaf = vnoise(x * 0.33 + 5, y * 0.33);
      if (leaf > 0.74 && light < 0.6) c = tone('jade', 0.3 + (leaf - 0.74) * 2 + light * 0.2, x, y, 0.6);
      if (white(x + 9, y + 4) > 0.965) c = rgb('peach', 5);
      P.set(x, y, c);
    }
  }
  for (let i = 0; i < 9; i++) P.set(bx - 7 + r() * 14, H - 1 - r() * 3, rgb('jade', 3 + ((r() * 2) | 0)));
  return P;
}

// 翠竹：数竿竹节 + 顶部披垂的竹叶
export function bamboo(variant) {
  const W = 72;
  const H = 150;
  const P = new Pix(W, H);
  const r = rng(211 + variant * 29);
  const stalks = [];
  for (let i = 0; i < 6 + variant; i++) stalks.push({ x: 14 + r() * 44, lean: (r() - 0.5) * 16, top: 26 + r() * 46, w: r() < 0.5 ? 2 : 3 });
  for (const s of stalks) {
    const y0 = H - 2;
    const y1 = s.top;
    for (let y = y0; y >= y1; y--) {
      const k = (y0 - y) / (y0 - y1);
      const cx = s.x + s.lean * k * k;
      const node = (y0 - y) % 10 === 0;
      for (let i = 0; i < s.w; i++) {
        const t = node ? 0.2 : 0.48 + (i === 0 ? 0.16 : i === s.w - 1 ? -0.14 : 0);
        P.set(cx + i, y, tone('jade', t, cx + i, y, 0.4));
      }
      if (k > 0.28 && (y0 - y) % 5 === 0) {
        const dir = hash2(s.x | 0, y) > 0.5 ? 1 : -1;
        const len = 6 + hash2(y, s.x | 0) * 9;
        for (let j = 0; j < len; j++) {
          const lx = cx + dir * j;
          const ly = y - j * 0.35 + (j > len * 0.6 ? (j - len * 0.6) * 0.9 : 0);
          const lt = 0.36 + hash2(lx | 0, ly | 0) * 0.5;
          if (j % 3 !== 2) P.set(lx, ly, tone('jade', lt, lx, ly, 0.6));
          if (j % 4 === 1) P.set(lx, ly + 1, tone('jade', lt - 0.16, lx, ly, 0.6));
        }
      }
    }
  }
  for (let i = 0; i < 10; i++) P.set(10 + r() * 52, H - 1 - r() * 3, rgb('jade', 2 + ((r() * 3) | 0)));
  return P;
}

// 桑树：矮壮树干 + 浓密圆润的树冠，夹着零星桑葚
export function mulberry() {
  const W = 92;
  const H = 92;
  const P = new Pix(W, H);
  const r = rng(307);
  limb(P, 46, H - 2, 45, 52, 5.2, 3.4, 0.3);
  limb(P, 45, 56, 28, 38, 2.6, 1.2, 0.28);
  limb(P, 45, 54, 62, 36, 2.6, 1.2, 0.28);
  const blobs = [[46, 26, 23], [27, 36, 18], [64, 36, 18], [36, 18, 15], [58, 20, 15], [46, 40, 17]];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let bd = 1e9;
      let bl = null;
      for (const b of blobs) {
        const d = Math.hypot(x - b[0], y - b[1]) / b[2];
        if (d < bd) {
          bd = d;
          bl = b;
        }
      }
      if (bd > 1 + (vnoise(x * 0.5, y * 0.5) - 0.5) * 0.36) continue;
      const [wd, id] = worley(x * 0.21, y * 0.21);
      const light = 0.5 + ((bl[0] - x) * 0.7 + (bl[1] - y)) / (bl[2] * 2.2);
      let t = 0.2 + light * 0.5 + (id - 0.5) * 0.3 - (wd < 0.3 ? 0.14 : 0);
      let c = tone('jade', t, x, y, 0.9);
      if (white(x + 3, y + 8) > 0.985) c = rgb('indigo', 0);
      P.set(x, y, c);
    }
  }
  for (let i = 0; i < 8; i++) P.set(36 + r() * 20, H - 1 - r() * 3, rgb('jade', 2));
  return P;
}

export function reed(variant) {
  const W = 22;
  const H = 42;
  const P = new Pix(W, H);
  const r = rng(401 + variant * 13);
  const n = 6 + variant;
  for (let i = 0; i < n; i++) {
    const x0 = 5 + r() * 12;
    const top = 4 + r() * 16;
    const lean = (r() - 0.5) * 9;
    for (let y = H - 1; y >= top; y--) {
      const k = (H - 1 - y) / (H - 1 - top);
      const x = x0 + lean * k * k;
      P.set(x, y, tone('jade', 0.4 + k * 0.3 + (r() - 0.5) * 0.1, x, y, 0.4));
      if (k > 0.72) P.set(x + (lean > 0 ? 1 : -1), y, tone('loess', 0.6 + k * 0.3, x, y, 0.4));
      if (k > 0.82 && y % 2 === 0) P.set(x, y - 1, rgb('loess', 4));
    }
  }
  return P;
}

export function tuft() {
  const W = 18;
  const H = 12;
  const P = new Pix(W, H);
  const r = rng(503);
  for (let i = 0; i < 9; i++) {
    const x0 = 2 + r() * 14;
    const h = 4 + r() * 7;
    const lean = (r() - 0.5) * 4;
    for (let j = 0; j < h; j++) P.set(x0 + (lean * j) / h, H - 1 - j, tone('jade', 0.4 + (j / h) * 0.45 + (r() - 0.5) * 0.15, x0, H - 1 - j, 0.4));
  }
  return P;
}

export function bloom(c) {
  const W = 18;
  const H = 14;
  const P = new Pix(W, H);
  const r = rng(601 + c * 7);
  const cols = [rgb('moon', 3), rgb('peach', 4), rgb('gamboge', 2)];
  for (let i = 0; i < 5; i++) {
    const x0 = 2 + r() * 13;
    const h = 5 + r() * 7;
    for (let j = 0; j < h; j++) P.set(x0, H - 1 - j, tone('jade', 0.42 + (j / h) * 0.3, x0, j, 0.4));
    const col = cols[c];
    P.set(x0, H - 1 - h, col);
    P.set(x0 - 1, H - 1 - h, col);
    P.set(x0 + 1, H - 1 - h, col);
    P.set(x0, H - 2 - h, col);
    P.set(x0, H - h, cols[c === 2 ? 0 : 2]);
  }
  return P;
}

export function rock(variant) {
  const W = variant ? 50 : 30;
  const H = variant ? 32 : 22;
  const P = new Pix(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - W / 2) / (W / 2);
      const ny = (y - H * 0.58) / (H * 0.58);
      const d = nx * nx + ny * ny * (ny < 0 ? 1.15 : 2.4);
      if (d > 0.86 + (fbm(x * 0.16 + variant * 9, y * 0.16, 2) - 0.5) * 0.5) continue;
      if (y > H - 3) continue;
      const light = 0.5 - nx * 0.25 - ny * 0.5;
      const [wd, id] = worley(x * 0.22, y * 0.22);
      let t = 0.3 + light * 0.5 + (id - 0.5) * 0.18 - (wd < 0.18 ? 0.12 : 0);
      let c2 = tone('indigo', t, x, y, 0.8);
      if (fbm(x * 0.2 + 3, y * 0.2, 2) > 0.62 && y < H * 0.5) c2 = mix(c2, rgb('jade', 2), 0.5);
      P.set(x, y, c2);
    }
  }
  return P;
}
