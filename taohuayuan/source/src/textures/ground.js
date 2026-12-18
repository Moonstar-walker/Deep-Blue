import * as THREE from 'three';
import { Pix } from '../pixel.js';
import { tone, rgb, scale, bayer } from '../palette.js';
import { hash2, vnoise, fbm, worley, white, rng } from '../noise.js';
import { PPU, WORLD, W_PX, H_PX, waterSd, pathSd, YARDS, FIELDS, HOUSES, PEACH, LOTUS, STREAM_ROCKS } from '../layout.js';

function grass(px, py, x, z) {
  let t = 0.5 + (fbm(x * 0.33, z * 0.33, 3) - 0.5) * 0.62 + (vnoise(px * 0.35, py * 0.35) - 0.5) * 0.16;
  const [d, id] = worley(x * 1.5, z * 1.5);
  if (d < 0.17 && id > 0.55) t += 0.15;
  if (d < 0.1 && id < 0.25) t -= 0.15;
  const h = white(px, py);
  if (h > 0.9968) return rgb('moon', 3);
  if (h > 0.9948) return rgb('gamboge', 2);
  if (h > 0.9928) return rgb('peach', 4);
  return tone('jade', t, px, py, 1.0);
}

export function paintGround() {
  const C = new Pix(W_PX, H_PX);
  const M = new Pix(W_PX, H_PX);
  const walk = new Uint8Array(W_PX * H_PX);
  const solid = new Uint8Array(W_PX * H_PX); // 1 = 可落花的陆地
  const toPx = (x) => Math.round((x - WORLD.x0) * PPU);
  const toPy = (z) => Math.round((z - WORLD.z0) * PPU);

  for (let py = 0; py < H_PX; py++) {
    const z = WORLD.z0 + (py + 0.5) / PPU;
    for (let px = 0; px < W_PX; px++) {
      const x = WORLD.x0 + (px + 0.5) / PPU;
      const sd = waterSd(x, z);
      let c;
      let wet = 0;
      let ok = 1;
      let g = null;
      const G = () => g || (g = grass(px, py, x, z));
      if (sd < 0) {
        const depth = Math.min(1, -sd / 1.1);
        let t = 0.84 - 0.56 * depth + (vnoise(px * 0.09, py * 0.09) - 0.5) * 0.14;
        if (vnoise(px * 0.07, py * 0.8) > 0.7) t += 0.11;
        c = tone('water', t, px, py, 0.9);
        if (sd > -0.07 && bayer(px, py) > -sd / 0.07) c = rgb('moon', 3);
        wet = 128 + depth * 127;
        ok = 0;
      } else if (sd > -0.5 && sd <= 0) {
        const k = -sd / 0.5;
        const t = 0.66 + (hash2(px >> 1, py >> 1) - 0.5) * 0.36 - k * 0.16;
        c = tone('loess', t, px, py, 0.9);
        if (hash2(px, py) > 0.94) c = rgb('indigo', 3 + ((hash2(px + 3, py) * 3) | 0));
        if (bayer(px, py) < (0.55 - k) * 1.25) c = G();
        wet = 46 * (1 - k);
      } else {
        let hit = false;
        for (const f of FIELDS) {
          if (x < f.x0 || x > f.x0 + f.w || z < f.z0 || z > f.z0 + f.d) continue;
          hit = true;
          const u = px - toPx(f.x0);
          const v = py - toPy(f.z0);
          const w = Math.round(f.w * PPU);
          const d = Math.round(f.d * PPU);
          const edge = Math.min(u, v, w - 1 - u, d - 1 - v);
          ok = 0;
          if (edge < 3) {
            c = bayer(px, py) < 0.45 ? G() : tone('loess', 0.55 + (white(px, py) - 0.5) * 0.3, px, py, 0.8);
          } else {
            const rv = (v - 3) % 7;
            const inRow = rv < 4;
            const h = white(px, py);
            if (f.crop === 'rice') {
              c = tone('water', 0.6 + (h - 0.5) * 0.12, px, py, 0.7);
              if (inRow && u % 4 < 2) c = tone('jade', 0.72 + h * 0.22, px, py, 0.5);
              if (rv < 1 && u % 4 === 0) c = rgb('jade', 1);
            } else if (f.crop === 'rape') {
              c = tone('loess', 0.34 + h * 0.12, px, py, 0.7);
              if (inRow) c = h > 0.42 ? rgb('gamboge', 2 + ((h * 7) & 1)) : tone('jade', 0.42 + h * 0.2, px, py, 0.5);
            } else {
              c = tone('loess', 0.36 + h * 0.14, px, py, 0.7);
              if (inRow && u % 5 < 3) c = tone('jade', 0.26 + h * 0.26, px, py, 0.5);
              if (rv === 0 && u % 5 === 1) c = rgb('jade', 4);
            }
          }
          break;
        }
        if (!hit) {
          for (const y of YARDS) {
            if (x < y.x0 || x > y.x1 || z < y.z0 || z > y.z1) continue;
            hit = true;
            const u = px - toPx(y.x0);
            const v = py - toPy(y.z0);
            const row = Math.floor(v / 9);
            const uu = u + (row & 1) * 7;
            const edge = Math.min(u, v, (y.x1 - y.x0) * PPU - 1 - u, (y.z1 - y.z0) * PPU - 1 - v);
            if (uu % 14 === 0 || v % 9 === 0) c = rgb('indigo', 2);
            else c = tone('indigo', 0.74 + (hash2(Math.floor(uu / 14) + row * 31, row) - 0.5) * 0.32 + (white(px, py) - 0.5) * 0.08, px, py, 0.6);
            if (edge < 4 && bayer(px, py) > edge / 4) c = G();
            break;
          }
        }
        if (!hit) {
          const d = pathSd(x, z) * PPU + (vnoise(px * 0.21, py * 0.21) - 0.5) * 5;
          solid[py * W_PX + px] = 1;
          if (d < 0) {
            const t = 0.62 + (fbm(x * 0.9, z * 0.9, 2) - 0.5) * 0.42 + 0.1;
            c = tone('loess', t, px, py, 1.0);
            if (white(px, py) > 0.986) c = rgb('indigo', 4);
            if (d > -2.5 && bayer(px, py) > -d / 2.5) c = G();
          } else c = G();
        }
      }
      const eb = Math.min(x - WORLD.x0, WORLD.x1 - x, z - WORLD.z0, WORLD.z1 - z);
      if (eb < 3.5 && bayer(px, py) < (1 - eb / 3.5) * 1.1) c = scale(c, 0.6);
      C.set(px, py, c);
      M.set(px, py, [wet, wet, wet]);
      walk[py * W_PX + px] = ok;
    }
  }

  // 门前石阶
  for (const h of HOUSES) {
    const cx = toPx(h.x);
    const y0 = toPy(h.z + h.d / 2);
    for (let j = 0; j < 9; j++) {
      for (let i = -22; i < 22; i++) {
        const slab = (i + 22) % 11 === 0 || j === 0 || j === 8;
        C.set(cx + i, y0 + j, slab ? rgb('indigo', 3) : tone('indigo', 0.82 + (hash2(Math.floor((i + 22) / 11), j) - 0.5) * 0.2, cx + i, y0 + j, 0.5));
        solid[(y0 + j) * W_PX + cx + i] = 0;
      }
    }
  }

  // 荷叶与荷花
  for (const l of LOTUS) {
    const cx = toPx(l.x);
    const cy = toPy(l.z);
    const rad = Math.max(4, Math.round(l.r * PPU));
    for (let j = -rad; j <= rad; j++) {
      for (let i = -rad; i <= rad; i++) {
        const dd = Math.hypot(i, j);
        if (dd > rad) continue;
        if (i > 0 && Math.abs(j) < 1.5 && dd > rad * 0.35) continue;
        const ang = Math.atan2(j, i);
        const vein = Math.abs(Math.sin(ang * 4)) < 0.18;
        const t = dd > rad - 1.4 ? 0.5 : vein ? 0.62 : 0.36 + (1 - dd / rad) * 0.12;
        C.set(cx + i, cy + j, tone('jade', t, cx + i, cy + j, 0.6));
        if (dd > rad - 1.6) M.set(cx + i, cy + j, [70, 70, 70]);
      }
    }
    if (l.flower) {
      const fx = cx + ((rad * 0.5) | 0);
      const fy = cy - ((rad * 0.4) | 0);
      for (const [dx, dy, k] of [[-2, 0, 3], [2, 0, 3], [-1, -1, 4], [1, -1, 4], [0, -2, 5], [0, 1, 2], [-3, -1, 4], [3, -1, 4]]) C.set(fx + dx, fy + dy, rgb('peach', k));
      C.set(fx, fy, rgb('gamboge', 2));
      M.set(fx, fy, [70, 70, 70]);
    }
  }

  // 溪中石
  for (const [x, z, s] of STREAM_ROCKS) {
    const cx = toPx(x);
    const cy = toPy(z);
    const rad = Math.round(s * PPU * 0.42);
    for (let j = -rad - 3; j <= rad + 3; j++) {
      for (let i = -rad - 3; i <= rad + 3; i++) {
        const dd = Math.hypot(i, j * 1.25);
        if (dd <= rad) C.set(cx + i, cy + j, tone('indigo', 0.5 + (-j / rad) * 0.3 + (white(cx + i, cy + j) - 0.5) * 0.2, cx + i, cy + j, 0.7));
        else if (dd <= rad + 2.4 && bayer(cx + i, cy + j) > (dd - rad) / 2.4) C.set(cx + i, cy + j, rgb('moon', 3));
        if (dd <= rad) M.set(cx + i, cy + j, [60, 60, 60]);
      }
    }
  }

  // 落英：桃树下与水面上的花瓣
  const r = rng(77);
  const petal = (x, z, force) => {
    const px = toPx(x);
    const py = toPy(z);
    if (px < 0 || py < 0 || px >= W_PX || py >= H_PX) return;
    if (!force && !solid[py * W_PX + px]) return;
    const k = (r() * 3) | 0;
    C.set(px, py, rgb('peach', 3 + k));
    if (r() < 0.3) C.set(px + 1, py, rgb('peach', 4));
  };
  for (const t of PEACH) {
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.pow(r(), 0.7) * 2.1 * t.s;
      if (r() < 1.15 - d / (2.1 * t.s)) petal(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d * 0.8, false);
    }
  }
  for (let i = 0; i < 2600; i++) {
    const x = WORLD.x0 + 1 + r() * (WORLD.x1 - WORLD.x0 - 2);
    const z = WORLD.z0 + 1 + r() * (WORLD.z1 - WORLD.z0 - 2);
    const sd = waterSd(x, z);
    if (sd < -0.06 && sd > -1.3) petal(x, z, true);
  }

  const map = C.texture({ mip: true });
  const mask = M.texture({ linear: true });
  mask.colorSpace = THREE.NoColorSpace;
  return { map, mask, walk, canvas: C.canvas() };
}
