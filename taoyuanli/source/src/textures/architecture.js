import {
  C,
  cellNoise,
  clamp,
  fbm,
  hash2,
  makeCanvas,
  mulberry32,
  pixelDisc,
  pixelLine,
  pixelTexture,
  px,
  rect,
  rgbOf,
  valueNoise,
} from '../util.js';

function rgbRamp(hexes, steps = 64) {
  const stops = hexes.map(rgbOf);
  const lut = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / (steps - 1)) * (stops.length - 1);
    const i0 = Math.min(stops.length - 2, Math.floor(t));
    const a = stops[i0];
    const b = stops[i0 + 1];
    lut.push([a[0] + (b[0] - a[0]) * (t - i0), a[1] + (b[1] - a[1]) * (t - i0), a[2] + (b[2] - a[2]) * (t - i0)]);
  }
  return lut;
}
const pickRgb = (lut, t) => lut[Math.max(0, Math.min(lut.length - 1, Math.floor(clamp(t) * (lut.length - 1))))];

const plasterRamp = rgbRamp([C.wallDeep, C.wallShade, C.wall, C.wallWarm, '#fffaf0']);
const stoneRamp = rgbRamp([C.stoneDark, C.stone, C.stoneLight, C.stonePale, '#d6d4c0']);
const woodRamp = rgbRamp([C.woodDark, C.wood, C.woodLight, C.woodPale]);
const roofRamp = rgbRamp([C.roofDark, C.roof, C.roofMid, C.roofLight, C.roofPale]);
const mossRamp = rgbRamp(['#3e6048', '#52754d', '#6d8e58', '#91a967']);

function fillPlaster(ctx, w, h, seed) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n1 = fbm(x * 0.045 + seed, y * 0.06 - seed, seed, 3);
      const n2 = valueNoise(x * 0.16 + 3, y * 0.2 + 7, seed + 3);
      const streak = valueNoise(x * 0.34 + 11, y * 0.028 + seed, seed + 7);
      let t = 0.58 + (n1 - 0.5) * 0.38 + (n2 - 0.5) * 0.2 + (y / h) * 0.05;
      if (streak > 0.63) t -= (streak - 0.63) * 1.45;
      if (y > h * 0.78) t -= ((y / h - 0.78) / 0.22) * 0.22;
      const c = pickRgb(plasterRamp, clamp(t, 0, 1));
      const i = (y * w + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawWoodPost(ctx, x, y0, y1, w = 4) {
  rect(ctx, x, y0, w, y1 - y0, C.woodDark);
  rect(ctx, x + 1, y0, w - 2, y1 - y0, C.wood);
  rect(ctx, x + 1, y0, 1, y1 - y0, C.woodLight);
  if (w >= 4) px(ctx, x + w - 2, Math.round((y0 + y1) / 2), C.woodDark);
}

function drawStoneBase(ctx, w, h, seed) {
  const top = Math.round(h * 0.8);
  rect(ctx, 0, top, w, h - top, C.mortar);
  const rows = 2;
  const rowH = Math.round((h - top) / rows);
  for (let r = 0; r < rows; r++) {
    const y = top + r * rowH;
    const shift = r % 2 === 0 ? 0 : -14;
    for (let x = shift; x < w; ) {
      const bw = 22 + Math.floor(hash2(Math.floor(x / 7), r, seed) * 18);
      const t = 0.36 + hash2(Math.floor(x / 5) + 3, r, seed + 2) * 0.4 + (valueNoise(x * 0.2, y * 0.2, seed) - 0.5) * 0.3;
      const c = pickRgb(stoneRamp, clamp(t, 0, 1));
      const col = `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
      const x0 = Math.max(0, x);
      const x1 = Math.min(w, x + bw - 1);
      if (x1 > x0) {
        rect(ctx, x0, y + 1, x1 - x0, rowH - 2, col);
        rect(ctx, x0, y + 1, x1 - x0, 1, `rgb(${Math.min(255, c[0] + 32)},${Math.min(255, c[1] + 32)},${Math.min(255, c[2] + 28)})`);
        rect(ctx, x0, y + rowH - 2, x1 - x0, 1, `rgb(${Math.round(c[0] * 0.66)},${Math.round(c[1] * 0.66)},${Math.round(c[2] * 0.66)})`);
      }
      x += bw;
    }
    rect(ctx, 0, y, w, 1, C.mortar);
  }
  rect(ctx, 0, top, w, 2, C.woodDark);
  for (let x = 3; x < w - 3; x += 9) {
    if (hash2(x, seed, 19) > 0.45) {
      const c = pickRgb(mossRamp, 0.3 + hash2(x, seed, 23) * 0.5);
      px(ctx, x, top - 1, `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`);
      px(ctx, x + 1, top, `rgb(${Math.round(c[0] * 0.8)},${Math.round(c[1] * 0.8)},${Math.round(c[2] * 0.8)})`);
    }
  }
}

function drawWindowPixels(ctx, x, y, w, h, lit, seed = 1) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.max(10, Math.round(w));
  h = Math.max(10, Math.round(h));
  rect(ctx, x, y, w, h, C.woodDark);
  rect(ctx, x + 1, y + 1, w - 2, 1, C.woodLight);
  rect(ctx, x + 1, y + 1, 1, h - 2, C.woodLight);
  rect(ctx, x + w - 2, y + 1, 2, h - 2, C.wood);
  const ix = x + 3;
  const iy = y + 3;
  const iw = w - 6;
  const ih = h - 6;
  if (lit) {
    const g = ctx.createLinearGradient(0, iy, 0, iy + ih);
    g.addColorStop(0, '#ffe9b4');
    g.addColorStop(0.45, '#ffd485');
    g.addColorStop(1, '#f2b55a');
    ctx.fillStyle = g;
    ctx.fillRect(ix, iy, iw, ih);
    for (let i = 0; i < 9; i++) {
      const rx = ix + 2 + Math.floor(hash2(i, seed, 111) * (iw - 6));
      const ry = iy + 2 + Math.floor(hash2(i, seed, 113) * (ih - 8));
      rect(ctx, rx, ry, 2 + (i % 2), 2, i % 3 === 0 ? '#fff3c9' : '#ffdf9a');
    }
    const potX = ix + Math.floor(iw * 0.62);
    const potY = iy + ih - 4;
    rect(ctx, potX, potY, 5, 4, '#c58a43');
    rect(ctx, potX - 1, potY, 7, 1, '#8d5a2d');
    rect(ctx, potX + 2, potY - 5, 1, 5, '#77532e');
    px(ctx, potX + 1, potY - 6, '#8f6334');
    px(ctx, potX + 3, potY - 5, '#8f6334');
    px(ctx, potX + 4, potY - 4, '#9d6d3a');
    px(ctx, potX + 1, potY - 4, '#9d6d3a');
  } else {
    rect(ctx, ix, iy, iw, ih, '#b8a789');
    rect(ctx, ix + 1, iy + 1, iw - 2, ih - 2, '#cdbb9b');
    for (let yy = iy; yy < iy + ih; yy += 3) {
      for (let xx = ix; xx < ix + iw; xx += 3) {
        if (hash2(xx, yy, seed + 5) > 0.62) px(ctx, xx, yy, '#dbc9a8');
      }
    }
    rect(ctx, ix, iy, iw, 2, '#7c7f78');
  }
  // inner border and lattice
  rect(ctx, ix, iy, iw, 1, C.woodDark);
  rect(ctx, ix, iy + ih - 1, iw, 1, C.woodDark);
  rect(ctx, ix, iy, 1, ih, C.woodDark);
  rect(ctx, ix + iw - 1, iy, 1, ih, C.woodDark);

  const cols = Math.max(2, Math.round(iw / 7.5));
  const rows = Math.max(2, Math.round(ih / 8.5));
  for (let i = 1; i < cols; i++) {
    const bx = ix + Math.round((iw * i) / cols) - 1;
    rect(ctx, bx, iy, 2, ih, C.woodDark);
    if (i === 1 || i === cols - 1) px(ctx, bx, iy + 2, C.woodLight);
  }
  for (let j = 1; j < rows; j++) {
    const by = iy + Math.round((ih * j) / rows) - 1;
    rect(ctx, ix, by, iw, 2, C.woodDark);
    px(ctx, ix + 2, by, C.woodLight);
  }
  rect(ctx, ix + Math.floor(iw / 2) - 1, iy, 1, ih, '#36221b');
  if (w > 34 && h > 30) {
    const mx = ix + Math.floor(iw / 2);
    const my = iy + Math.floor(ih / 2);
    for (let k = -3; k <= 3; k++) {
      px(ctx, mx + k, my - Math.abs(k) + 2, C.woodDark);
      px(ctx, mx + k, my + Math.abs(k) - 2, C.woodDark);
    }
    px(ctx, mx, my, C.woodLight);
  }
}

export function makeLitWindowTexture(pxW, pxH, seed) {
  const { canvas, ctx } = makeCanvas(pxW, pxH);
  drawWindowPixels(ctx, 0, 0, pxW, pxH, true, seed);
  return { canvas, texture: pixelTexture(canvas) };
}

function drawDoor(ctx, cx, top, w, bottom, seed) {
  cx = Math.round(cx);
  top = Math.round(top);
  bottom = Math.round(bottom);
  w = Math.round(w);
  const x = cx - Math.floor(w / 2);
  rect(ctx, x - 3, top - 3, w + 6, bottom - top + 3, C.woodDark);
  rect(ctx, x - 3, top - 3, w + 6, 3, C.woodLight);
  rect(ctx, x - 2, top - 1, 1, bottom - top, C.woodLight);
  const leafW = Math.floor((w - 1) / 2);
  for (let side = 0; side < 2; side++) {
    const lx = x + side * (leafW + 1);
    rect(ctx, lx, top, leafW, bottom - top, side === 0 ? C.wood : '#5e3c2b');
    for (let pxI = lx + 3; pxI < lx + leafW; pxI += 5) rect(ctx, pxI, top + 4, 1, bottom - top - 8, '#4a2c20');
    rect(ctx, lx + 1, top + 2, 1, bottom - top - 4, '#a6764d');
    rect(ctx, lx + 2, top + 4, leafW - 4, 1, C.woodDark);
    rect(ctx, lx + 2, top + Math.round((bottom - top) * 0.42), leafW - 4, 2, C.woodDark);
    rect(ctx, lx + 2, bottom - 6, leafW - 4, 1, C.woodDark);
    const studCols = Math.max(1, Math.floor(leafW / 10));
    for (let c = 0; c < studCols; c++) {
      for (let r = 0; r < 4; r++) {
        const sx = lx + 4 + Math.round((c * (leafW - 8)) / Math.max(1, studCols - 1 || 1));
        const sy = top + 8 + r * Math.round((bottom - top - 18) / 3);
        px(ctx, sx, sy, C.brass);
        px(ctx, sx, sy - 1, '#f6df9b');
        px(ctx, sx + 1, sy, '#896737');
      }
    }
  }
  rect(ctx, cx, top, 1, bottom - top, '#2a1a14');
  const dy = top + Math.round((bottom - top) * 0.22);
  rect(ctx, cx - 1, dy, 2, 2, C.brass);
  rect(ctx, cx - 3, dy + 2, 2, 6, C.red);
  rect(ctx, cx + 2, dy + 2, 2, 6, C.red);
  px(ctx, cx - 3, dy + 8, C.goldLight);
  px(ctx, cx + 3, dy + 8, C.goldLight);
  rect(ctx, x - 2, bottom - 2, w + 4, 3, '#7f8580');
  rect(ctx, x - 2, bottom - 2, w + 4, 1, '#b6b6a8');
  if (hash2(cx, seed, 27) > 0.4) {
    rect(ctx, cx - 2, top + 6, 4, 4, C.red);
    px(ctx, cx - 1, top + 7, C.goldLight);
    px(ctx, cx, top + 7, C.goldLight);
  }
}

export function makeFrontWall(house) {
  const PPU = 16;
  const wpx = Math.round(house.w * PPU);
  const hpx = Math.round(house.wallH * PPU);
  const { canvas, ctx } = makeCanvas(wpx, hpx);
  const seed = house.seed;
  fillPlaster(ctx, wpx, hpx, seed);
  drawStoneBase(ctx, wpx, hpx, seed);
  const stoneTop = Math.round(hpx * 0.8);

  const bayW = wpx / house.bays;
  const beamH = Math.max(5, Math.round(hpx * 0.085));
  rect(ctx, 0, 0, wpx, beamH, C.woodDark);
  rect(ctx, 0, 1, wpx, Math.max(2, beamH - 4), C.wood);
  rect(ctx, 0, 1, wpx, 1, C.woodLight);
  rect(ctx, 0, beamH, wpx, 2, '#2e1d17');
  rect(ctx, 0, Math.round(hpx * 0.145), wpx, 2, C.woodDark);
  rect(ctx, 0, stoneTop - 3, wpx, 3, C.woodDark);

  const postW = Math.max(4, Math.round(wpx * 0.018));
  for (let i = 0; i <= house.bays; i++) {
    const x = Math.round((i / house.bays) * (wpx - postW));
    drawWoodPost(ctx, x, beamH, stoneTop, postW);
    const bx = Math.round((i / house.bays) * (wpx - 8));
    rect(ctx, bx - 2, beamH - 2, 12, 3, C.woodLight);
    rect(ctx, bx, beamH + 1, 8, 2, C.woodDark);
    px(ctx, bx + 1, beamH + 1, C.woodPale);
  }

  const overlays = [];
  house.windows.forEach((win, wi) => {
    const ww = Math.round(win.w * wpx);
    const wh = Math.round(win.h * hpx);
    const x = Math.round(win.u * wpx - ww / 2);
    const y = Math.round((1 - win.v) * hpx - wh / 2);
    drawWindowPixels(ctx, x, y, ww, wh, false, seed + wi * 7);
    rect(ctx, x - 3, y + wh, ww + 6, 2, C.woodDark);
    rect(ctx, x - 3, y + wh, ww + 6, 1, C.woodLight);
    const lit = makeLitWindowTexture(ww, wh, seed + wi * 7);
    overlays.push({ texture: lit.texture, u: win.u, v: win.v, w: win.w, h: win.h, pxW: ww, pxH: wh, seed: seed + wi });
  });

  if (house.bays === 5) {
    const sideWinW = Math.round(wpx * 0.071);
    const sideWinH = Math.round(hpx * 0.2);
    for (const u of [0.1, 0.9]) {
      const x = Math.round(u * wpx - sideWinW / 2);
      const y = Math.round((1 - 0.54) * hpx - sideWinH / 2);
      drawWindowPixels(ctx, x, y, sideWinW, sideWinH, false, seed + 41 + u * 100);
      rect(ctx, x - 2, y + sideWinH, sideWinW + 4, 1, C.woodLight);
    }
  }

  const doorW = Math.round(Math.min(bayW * 0.66, 40));
  const doorTop = Math.round(hpx * 0.22);
  drawDoor(ctx, wpx / 2, doorTop, doorW, stoneTop + 1, seed);
  rect(ctx, wpx / 2 - Math.round(bayW * 0.4), doorTop - 8, Math.round(bayW * 0.8), 2, C.woodDark);
  rect(ctx, wpx / 2 - Math.round(bayW * 0.4), doorTop - 8, Math.round(bayW * 0.8), 1, C.woodLight);

  const rng = mulberry32(seed * 7 + 13);
  for (let i = 0; i < 8; i++) {
    let x = 6 + Math.floor(rng() * (wpx - 12));
    let y = Math.floor(hpx * 0.25 + rng() * hpx * 0.42);
    if (Math.abs(x - wpx / 2) < doorW * 0.8) continue;
    const len = 3 + Math.floor(rng() * 7);
    for (let k = 0; k < len; k++) {
      x += rng() > 0.5 ? 1 : 0;
      y += rng() > 0.3 ? 1 : 0;
      px(ctx, x, y, '#b9af9c');
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = Math.floor(rng() * wpx);
    const y = stoneTop - 1 - Math.floor(rng() * 3);
    if (rng() > 0.5) px(ctx, x, y, '#5f7d57');
  }
  return { texture: pixelTexture(canvas), overlays, canvas, wpx, hpx };
}

export function makeSideWall(house, side = 'left') {
  const PPU = 16;
  const wpx = Math.round(house.d * PPU);
  const hpx = Math.round(house.wallH * PPU);
  const { canvas, ctx } = makeCanvas(wpx, hpx);
  const seed = house.seed + (side === 'left' ? 51 : 67);
  fillPlaster(ctx, wpx, hpx, seed);
  drawStoneBase(ctx, wpx, hpx, seed);
  const stoneTop = Math.round(hpx * 0.8);
  const beamH = Math.max(5, Math.round(hpx * 0.085));
  rect(ctx, 0, 0, wpx, beamH, C.woodDark);
  rect(ctx, 0, 1, wpx, Math.max(2, beamH - 4), C.wood);
  rect(ctx, 0, 1, wpx, 1, C.woodLight);
  rect(ctx, 0, stoneTop - 3, wpx, 3, C.woodDark);
  const postW = Math.max(4, Math.round(wpx * 0.03));
  for (const x of [0, Math.round(wpx - postW)]) drawWoodPost(ctx, x, beamH, stoneTop, postW);
  const midX = Math.round(wpx * 0.5);
  rect(ctx, midX, beamH, 1, hpx * 0.15, '#c4baa6');
  if (side === 'left') {
    const ww = Math.round(wpx * 0.2);
    const wh = Math.round(hpx * 0.25);
    const x = Math.round(wpx * 0.5 - ww / 2);
    const y = Math.round((1 - 0.55) * hpx - wh / 2);
    drawWindowPixels(ctx, x, y, ww, wh, false, seed + 5);
    rect(ctx, x - 2, y + wh, ww + 4, 1, C.woodLight);
  } else {
    const sw = Math.round(Math.min(wpx * 0.42, hpx * 0.5));
    const sh = Math.round(hpx * 0.24);
    const x = Math.round(wpx * 0.28);
    const y = Math.round((1 - 0.55) * hpx - sh / 2);
    rect(ctx, x - 2, y - 2, sw + 4, sh + 4, C.woodDark);
    rect(ctx, x, y, sw, sh, '#b9a98c');
    for (let k = 0; k < sw; k += 4) rect(ctx, x + k, y, 1, sh, C.wood);
    for (let k = 0; k < sh; k += 4) rect(ctx, x, y + k, sw, 1, C.wood);
    rect(ctx, x - 2, y + sh + 2, sw + 4, 1, C.woodLight);
  }
  const rng = mulberry32(seed + 31);
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(rng() * wpx);
    px(ctx, x, stoneTop - 1, rng() > 0.5 ? '#5f7d57' : '#7b9665');
  }
  return pixelTexture(canvas);
}

export function makeBackWall(house) {
  const PPU = 14;
  const wpx = Math.round(house.w * PPU);
  const hpx = Math.round(house.wallH * PPU);
  const { canvas, ctx } = makeCanvas(wpx, hpx);
  const seed = house.seed + 83;
  fillPlaster(ctx, wpx, hpx, seed);
  drawStoneBase(ctx, wpx, hpx, seed);
  const stoneTop = Math.round(hpx * 0.8);
  const beamH = Math.max(5, Math.round(hpx * 0.085));
  rect(ctx, 0, 0, wpx, beamH, C.woodDark);
  rect(ctx, 0, 1, wpx, Math.max(2, beamH - 4), C.wood);
  rect(ctx, 0, stoneTop - 3, wpx, 3, C.woodDark);
  for (let i = 0; i <= house.bays; i += 2) drawWoodPost(ctx, Math.round((i / house.bays) * (wpx - 4)), beamH, stoneTop, 4);
  const ww = Math.round(wpx * 0.12);
  const wh = Math.round(hpx * 0.18);
  drawWindowPixels(ctx, Math.round(wpx * 0.5 - ww / 2), Math.round(hpx * 0.42), ww, wh, false, seed + 3);
  return pixelTexture(canvas);
}

export function makeGableTexture(house) {
  const { canvas, ctx } = makeCanvas(128, 64);
  const seed = house.seed + 91;
  fillPlaster(ctx, 128, 64, seed);
  rect(ctx, 0, 58, 128, 6, C.woodDark);
  rect(ctx, 0, 58, 128, 2, C.wood);
  rect(ctx, 60, 10, 8, 50, C.woodDark);
  rect(ctx, 62, 10, 3, 50, C.wood);
  for (let i = 0; i < 24; i++) {
    rect(ctx, 64 - Math.round(i * 2.2), 14 + i * 1.85, 4, 3, C.woodDark);
    rect(ctx, 64 + Math.round(i * 2.2), 14 + i * 1.85, 4, 3, C.woodDark);
  }
  const rng = mulberry32(seed + 3);
  for (let i = 0; i < 9; i++) px(ctx, Math.floor(rng() * 128), Math.floor(rng() * 50), '#bfb5a2');
  return pixelTexture(canvas);
}

export function makeRoofTexture(house) {
  const PPU_H = 14;
  const PPU_V = 13;
  const roofW = house.w + 2.8;
  const slope = Math.hypot(house.d / 2 + 1.3, house.roofH);
  const wpx = Math.round(roofW * PPU_H);
  const hpx = Math.round(slope * PPU_V);
  const { canvas, ctx } = makeCanvas(wpx, hpx);
  const seed = house.seed + 121;
  const img = ctx.createImageData(wpx, hpx);
  const d = img.data;
  const colW = 11;
  const rowH = 9;
  for (let y = 0; y < hpx; y++) {
    const row = Math.floor(y / rowH);
    const cy = y % rowH;
    for (let x = 0; x < wpx; x++) {
      const col = Math.floor(x / colW);
      const off = row % 2 === 0 ? 0 : 5;
      const cx = (x + off) % colW;
      const n = valueNoise(x * 0.12 + seed, y * 0.16, seed);
      const h = hash2(col, row, seed + 5);
      let t = 0.28 + h * 0.2 + (n - 0.5) * 0.26 + (1 - y / hpx) * 0.1;
      if (cx <= 1) t += 0.26;
      else if (cx >= 7 && cx <= 9) t -= 0.2;
      if (cy === 0) t += 0.14;
      else if (cy >= 7) t -= 0.22;
      else if (cy === 6 && cx >= 2 && cx <= 6) t += 0.1;
      const c = pickRgb(roofRamp, clamp(t, 0, 1));
      const cn = cellNoise(x * 0.11 + 4, y * 0.15 - 2, seed + 9);
      let out = c;
      if (cn.d1 < 0.2 && cn.id > 0.72) out = pickRgb(mossRamp, 0.28 + (cn.id - 0.72) * 1.8);
      else if (cn.id > 0.86 && hash2(x, y, seed + 11) > 0.82) out = [c[0] + 14, c[1] + 14, c[2] + 10];
      const i = (y * wpx + x) * 4;
      d[i] = out[0];
      d[i + 1] = out[1];
      d[i + 2] = out[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let x = 0; x < wpx; x += colW) {
    for (let y = rowH - 2; y < hpx; y += rowH) {
      px(ctx, x + 2, y, C.roofPale);
      px(ctx, x + 3, y - 1, C.roofLight);
      px(ctx, x + 4, y - 1, C.roofMid);
      px(ctx, x + 8, y, C.roofDark);
      px(ctx, x + 9, y + 1, C.roofDark);
    }
  }
  const eaveY = hpx - 7;
  for (let x = 0; x < wpx; x++) {
    const k = Math.floor(x / 8);
    const lx = x % 8;
    if (lx >= 1 && lx <= 6) {
      px(ctx, x, eaveY, lx === 2 || lx === 5 ? C.roofLight : C.roofMid);
      px(ctx, x, eaveY + 1, lx === 3 ? C.roofPale : C.roofMid);
      px(ctx, x, eaveY + 2, lx >= 2 && lx <= 5 ? C.roofLight : C.roofDark);
      px(ctx, x, eaveY + 3, C.roofDark);
      if (lx === 3) px(ctx, x, eaveY + 2, C.roofPale);
    } else {
      px(ctx, x, eaveY, C.roofDark);
      px(ctx, x, eaveY + 1, C.roofDark);
    }
  }
  return { texture: pixelTexture(canvas), wpx, hpx, slope };
}

export function makeRidgeTexture() {
  const { canvas, ctx } = makeCanvas(128, 16);
  rect(ctx, 0, 0, 128, 16, C.roofDark);
  rect(ctx, 0, 2, 128, 3, C.roof);
  rect(ctx, 0, 2, 128, 1, C.roofLight);
  rect(ctx, 0, 8, 128, 5, C.roofMid);
  rect(ctx, 0, 13, 128, 3, C.roofDark);
  for (let x = 2; x < 128; x += 8) {
    rect(ctx, x, 5, 3, 3, C.roofDark);
    px(ctx, x + 1, 5, C.roofPale);
    px(ctx, x + 5, 10, C.roofPale);
    px(ctx, x + 6, 11, C.roofLight);
  }
  return pixelTexture(canvas);
}

export function makeRidgeOrnamentTexture() {
  const { canvas, ctx } = makeCanvas(22, 28);
  rect(ctx, 4, 24, 14, 4, C.roofDark);
  rect(ctx, 6, 23, 10, 2, C.roofMid);
  for (let i = 0; i < 14; i++) {
    const x = 8 + Math.round(Math.sin((i / 13) * Math.PI) * 2.5 * -1) + Math.floor(i * 0.42);
    const y = 23 - i;
    rect(ctx, x, y, 4, 2, i < 5 ? C.roof : C.roofDark);
    px(ctx, x, y, i > 3 ? C.roofLight : C.roofMid);
  }
  rect(ctx, 17, 9, 3, 3, C.roofMid);
  px(ctx, 19, 8, C.roofPale);
  px(ctx, 18, 12, C.roofDark);
  rect(ctx, 9, 17, 2, 2, C.roofLight);
  return pixelTexture(canvas);
}

export function makeColumnTexture() {
  const { canvas, ctx } = makeCanvas(22, 100);
  rect(ctx, 8, 16, 5, 72, C.woodDark);
  rect(ctx, 9, 16, 3, 72, C.wood);
  rect(ctx, 9, 16, 1, 72, C.woodLight);
  rect(ctx, 12, 16, 1, 72, '#38221a');
  for (let y = 28; y < 86; y += 16) px(ctx, 10, y, C.woodDark);
  rect(ctx, 6, 12, 9, 4, C.woodDark);
  rect(ctx, 5, 10, 12, 2, C.woodLight);
  rect(ctx, 3, 15, 6, 3, C.woodDark);
  rect(ctx, 13, 15, 6, 3, C.woodDark);
  rect(ctx, 4, 15, 4, 1, C.wood);
  rect(ctx, 14, 15, 4, 1, C.wood);
  rect(ctx, 4, 24, 13, 3, C.woodDark);
  rect(ctx, 4, 24, 13, 1, C.woodLight);
  rect(ctx, 6, 88, 9, 5, C.stone);
  rect(ctx, 5, 92, 11, 5, C.stoneDark);
  rect(ctx, 6, 88, 8, 1, C.stoneLight);
  rect(ctx, 5, 96, 13, 3, C.stone);
  return pixelTexture(canvas);
}

export function makeLanternTextures() {
  const draw = (lit) => {
    const { canvas, ctx } = makeCanvas(18, 30);
    const body = lit ? '#ff9c4a' : '#9d3f2e';
    const bodyLight = lit ? '#ffd47c' : '#c96645';
    const bodyDark = lit ? '#d85b2c' : '#742b25';
    rect(ctx, 7, 1, 4, 3, C.woodDark);
    rect(ctx, 8, 1, 2, 2, C.brass);
    rect(ctx, 5, 4, 8, 2, C.brass);
    rect(ctx, 6, 4, 6, 1, C.goldLight);
    pixelEllipseLocal(ctx, 9, 12, 6, 7, bodyDark);
    pixelEllipseLocal(ctx, 9, 12, 5, 7, body);
    pixelEllipseLocal(ctx, 8, 11, 3, 5, bodyLight);
    rect(ctx, 6, 5, 1, 14, bodyDark);
    rect(ctx, 9, 5, 1, 14, bodyDark);
    rect(ctx, 12, 5, 1, 14, bodyDark);
    rect(ctx, 5, 18, 8, 2, C.brass);
    rect(ctx, 6, 18, 6, 1, C.goldLight);
    rect(ctx, 8, 20, 2, 2, C.redLight);
    for (let y = 22; y < 29; y++) {
      px(ctx, 8 + Math.round(Math.sin(y) * 0.7), y, lit ? '#ffd27c' : '#b58d55');
      px(ctx, 9 + Math.round(Math.sin(y + 1) * 0.7), y, lit ? '#e9a64e' : '#8e6a42');
    }
    if (lit) {
      px(ctx, 7, 9, '#fff2c2');
      px(ctx, 7, 10, '#fff2c2');
      px(ctx, 8, 8, '#ffe29a');
    }
    return pixelTexture(canvas);
  };
  return { red: draw(false), lit: draw(true) };
}

function pixelEllipseLocal(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const k = 1 - (dy * dy) / (ry * ry + 0.001);
    if (k < 0) continue;
    const span = Math.round(rx * Math.sqrt(k));
    ctx.fillRect(Math.round(cx) - span, Math.round(cy) + dy, span * 2 + 1, 1);
  }
}

export function makeBridgeTextures() {
  const deck = makeCanvas(96, 40);
  const ctx = deck.ctx;
  const img = ctx.createImageData(96, 40);
  const d = img.data;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 96; x++) {
      const plank = Math.floor(x / 8);
      const lx = x % 8;
      const n = valueNoise(x * 0.2, y * 0.22, 53 + plank);
      let t = 0.45 + (hash2(plank, 3, 57) - 0.5) * 0.25 + (n - 0.5) * 0.28 + (y < 3 ? 0.18 : 0) - (y > 36 ? 0.2 : 0);
      if (lx === 0) t = 0.12;
      else if (lx === 1) t += 0.14;
      else if (lx === 7) t -= 0.18;
      const c = pickRgb(woodRamp, clamp(t, 0, 1));
      const i = (y * 96 + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  for (let x = 4; x < 96; x += 8) {
    px(ctx, x + 2, 6, '#c8b184');
    px(ctx, x + 2, 6, '#d7c08f');
    px(ctx, x + 3, 33, '#3c281f');
  }
  rect(ctx, 0, 0, 96, 2, C.woodPale);
  rect(ctx, 0, 0, 96, 1, '#ead2a0');
  rect(ctx, 0, 38, 96, 2, C.woodDark);
  rect(ctx, 0, 37, 96, 1, C.wood);

  const rail = makeCanvas(96, 30);
  const rc = rail.ctx;
  for (let x = 0; x < 96; x += 16) {
    rect(rc, x + 2, 2, 3, 28, C.woodDark);
    rect(rc, x + 3, 2, 1, 28, C.woodLight);
    rect(rc, x + 1, 1, 5, 2, C.wood);
    px(rc, x + 3, 1, C.woodPale);
    rect(rc, x, 9, 5, 2, C.woodDark);
    rect(rc, x + 1, 9, 3, 1, C.woodLight);
  }
  rect(rc, 0, 5, 96, 3, C.woodDark);
  rect(rc, 0, 5, 96, 1, C.woodLight);
  rect(rc, 0, 5, 96, 1, C.woodPale);
  rect(rc, 0, 23, 96, 2, C.woodDark);
  rect(rc, 0, 23, 96, 1, C.wood);
  for (let x = 4; x < 96; x += 16) {
    for (let k = 0; k < 8; k++) {
      px(rc, x + 3 + k, 12 + k, C.wood);
      px(rc, x + 12 - k, 12 + k, C.woodDark);
      px(rc, x + 3 + k, 20 - k, C.woodLight);
    }
  }
  return { deck: pixelTexture(deck.canvas), rail: pixelTexture(rail.canvas) };
}

export function makeStepTexture() {
  const { canvas, ctx } = makeCanvas(64, 24);
  const img = ctx.createImageData(64, 24);
  const d = img.data;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 64; x++) {
      const row = Math.floor(y / 8);
      const off = row % 2 === 0 ? 0 : 7;
      const cid = Math.floor((x + off) / 14);
      const lx = (x + off) % 14;
      const ly = y % 8;
      let t = 0.45 + (hash2(cid, row, 87) - 0.5) * 0.3 + (valueNoise(x * 0.3, y * 0.3, 89) - 0.5) * 0.25 + (ly < 2 ? 0.16 : 0) - (ly > 6 ? 0.16 : 0);
      if (lx === 0 || ly === 0) t = 0.15;
      const c = pickRgb(stoneRamp, clamp(t, 0, 1));
      const i = (y * 64 + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return pixelTexture(canvas);
}

export function makeHouseTextures(house) {
  const front = makeFrontWall(house);
  const sideL = makeSideWall(house, 'left');
  const sideR = makeSideWall(house, 'right');
  const back = makeBackWall(house);
  const gable = makeGableTexture(house);
  const roof = makeRoofTexture(house);
  return { front, sideL, sideR, back, gable, roof };
}