import {
  C,
  cellNoise,
  clamp,
  fbm,
  hash2,
  makeCanvas,
  makeRamp,
  mixRgb,
  pixelDisc,
  pixelEllipse,
  pixelLine,
  pixelTexture,
  px,
  rect,
  rgbOf,
  valueNoise,
} from '../util.js';
import {
  COURT,
  FIELDS,
  HOUSES,
  LAYOUT,
  POND,
  WORLD,
  courtyardSdf,
  fieldAt,
  pathSdf,
  waterDepth,
  waterTintAt,
} from '../layout.js';

const mixTo = mixRgb;

function rampRgb(hexes, steps = 64) {
  const stops = hexes.map(rgbOf);
  const lut = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / (steps - 1)) * (stops.length - 1);
    const i0 = Math.min(stops.length - 2, Math.floor(t));
    lut.push(mixRgb(stops[i0], stops[i0 + 1], t - i0));
  }
  return lut;
}

const LUT = {
  grass: rampRgb([C.grassDeep, C.grassDark, C.grass, C.grassMid, C.grassLight, C.grassPale]),
  grassSun: rampRgb(['#4a7446', '#638c4d', '#82a65a', '#a4be68', '#c6cf7c']),
  bank: rampRgb(['#4f5149', '#6f6a58', '#93866b', '#b09c7a', '#c4b08a']),
  path: rampRgb([C.pathDark, C.path, C.pathLight, C.pathPale]),
  soil: rampRgb([C.soilDark, C.soil, C.soilLight, '#b1885c']),
  water: rampRgb([C.waterDeep, C.water, C.waterMid, C.waterLight, C.waterPale]),
  bed: rampRgb(['#183b47', '#214c58', '#2a5b65']),
  stone: rampRgb([C.stoneDark, C.stone, C.stoneLight, C.stonePale]),
  moss: rampRgb(['#3e6246', '#527a4c', '#6d9356']),
};

const at = (lut, t) => lut[Math.max(0, Math.min(lut.length - 1, Math.floor(clamp(t) * (lut.length - 1))))];

export function buildShadeGrid() {
  const gw = 180;
  const gh = 134;
  const grid = new Float32Array(gw * gh);
  const mark = (wx, wz, radius, strength) => {
    const cx = ((wx + 44) / 88) * gw;
    const cz = ((wz + 33) / 66) * gh;
    const rx = (radius / 88) * gw;
    const rz = (radius / 66) * gh;
    const x0 = Math.max(0, Math.floor(cx - rx * 1.5));
    const x1 = Math.min(gw - 1, Math.ceil(cx + rx * 1.5));
    const z0 = Math.max(0, Math.floor(cz - rz * 1.5));
    const z1 = Math.min(gh - 1, Math.ceil(cz + rz * 1.5));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const dz = (z - cz) / rz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 2.25) continue;
        const v = Math.exp(-d2 * 1.6) * strength;
        const i = z * gw + x;
        if (v > grid[i]) grid[i] = v;
      }
    }
  };
  for (const t of LAYOUT.peachTrees) mark(t.x, t.z, 2.9 * t.scale, 0.2);
  for (const b of LAYOUT.bamboos) mark(b.x, b.z, 1.7, 0.14);
  for (const h of HOUSES) mark(h.x, h.z + 0.4, Math.max(h.w, h.d) * 0.62, 0.24);
  mark(6, -6, 10.5, -0.12);
  return { grid, gw, gh };
}

export function makeGroundTextures() {
  const { CW, CH, PPM, X0, Z0 } = WORLD;
  const { canvas: gCanvas, ctx: gCtx } = makeCanvas(CW, CH);
  const { canvas: wCanvas, ctx: wCtx } = makeCanvas(CW, CH);
  const gImg = gCtx.createImageData(CW, CH);
  const wImg = wCtx.createImageData(CW, CH);
  const gd = gImg.data;
  const wdArr = wImg.data;

  const shade = buildShadeGrid();
  const shadeAt = (x, z) => {
    const gx = clamp(Math.floor(((x + 44) / 88) * shade.gw), 0, shade.gw - 1);
    const gz = clamp(Math.floor(((z + 33) / 66) * shade.gh), 0, shade.gh - 1);
    return shade.grid[gz * shade.gw + gx];
  };

  const darken = (c, k) => [c[0] * (1 - k), c[1] * (1 - k), c[2] * (1 - k)];
  const mixTo = mixRgb;
  const RGB = {
    waterPale: rgbOf(C.waterPale),
    foam: rgbOf(C.foam),
    sparkle: rgbOf(C.sparkle),
    mortar: rgbOf(C.mortar),
    greenMortar: rgbOf('#4d6f4a'),
    soilLight: rgbOf(C.soilLight),
    wetMud: rgbOf('#44534f'),
    grassDeep: rgbOf(C.grassDeep),
    grassYellow: rgbOf(C.grassYellow),
  };

  for (let cy = 0; cy < CH; cy++) {
    const z = Z0 + (cy + 0.5) / PPM;
    for (let cx = 0; cx < CW; cx++) {
      const x = X0 + (cx + 0.5) / PPM;
      const idx = (cy * CW + cx) * 4;
      const wd = waterDepth(x, z);
      const coarse = valueNoise(x * 1.25, z * 1.25, 301);
      const fine = hash2(cx, cy, 17);
      const nBig = fbm(x * 0.115 + 3.1, z * 0.115 - 1.9, 9, 4);
      const nMid = valueNoise(x * 0.52 + 1.3, z * 0.52 - 4.2, 12);

      if (wd > 0.03) {
        gd[idx] = 26;
        gd[idx + 1] = 58;
        gd[idx + 2] = 66;
        gd[idx + 3] = 255;

        const depthN = clamp(wd / 2.2);
        const flow = waterTintAt(x, z);
        const wave = Math.sin((x * 1.15 + z * 0.85) * 2.2 + fbm(x * 0.45, z * 0.45, 51, 3) * 6 + flow.t * 18);
        let t = 0.18 + depthN * 0.44 + wave * 0.12 + (nMid - 0.5) * 0.22 + (fine - 0.5) * 0.13;
        let c = at(LUT.water, clamp(t, 0, 1));
        if (wd < 0.46) {
          const k = clamp(1 - wd / 0.46);
          if (fine < 0.42 + k * 0.35) c = mixTo(c, RGB.waterPale, 0.55 + k * 0.3);
          if (wd < 0.14 && fine > 0.35) c = RGB.foam;
        }
        if (flow.side === 0 && flow.dist < 1.8 && coarse > 0.7 && fine > 0.55) c = mixTo(c, RGB.sparkle, 0.5);
        wdArr[idx] = c[0];
        wdArr[idx + 1] = c[1];
        wdArr[idx + 2] = c[2];
        wdArr[idx + 3] = 255;
        continue;
      }

      wdArr[idx + 3] = 0;
      const ps = pathSdf(x, z);
      const cs = courtyardSdf(x, z);
      const field = fieldAt(x, z, 0.48);
      const sh = shadeAt(x, z);

      let col;
      if (ps < 0 && wd < -0.18) {
        const peb = cellNoise(x * 2.5 + 4, z * 2.5 - 2, 63);
        let t = 0.42 + (nMid - 0.5) * 0.42 + (fine - 0.5) * 0.18;
        if (peb.d1 < 0.25) {
          if (peb.id > 0.66) t = 0.82 + (fine - 0.5) * 0.12;
          else if (peb.id < 0.26) t = 0.12 + fine * 0.12;
          else t = 0.52 + fine * 0.2;
        }
        col = at(LUT.path, t);
        const edge = clamp(-ps / 0.32);
        if (edge < 0.55 && fine > edge * 1.6) {
          col = at(LUT.grass, 0.45 + (nMid - 0.5) * 0.5);
        }
        col = darken(col, 0.08 + Math.max(0, sh) * 0.2);
      } else if (cs < 0 && wd < -0.18) {
        const rowH = 0.9;
        const colW = 1.48;
        const row = Math.floor((z - COURT.z0 + 10.6) / rowH);
        const off = row % 2 === 0 ? 0 : colW * 0.5;
        const gx = (x + off) / colW;
        const colId = Math.floor(gx);
        const fx = gx - colId;
        const fz = (z - COURT.z0 + 10.6) / rowH - row;
        const edgeFade = clamp(-cs / 0.36);
        if (edgeFade < 0.5 && fine > edgeFade * 1.8) {
          col = at(LUT.grass, 0.42 + (nMid - 0.5) * 0.45);
        } else if (fx < 0.065 || fz < 0.085 || fx > 0.985) {
          col = mixTo(RGB.mortar, RGB.greenMortar, coarse * 0.35);
        } else {
          const th = hash2(colId, row, 73);
          let t = 0.34 + th * 0.35 + (nMid - 0.5) * 0.2 + (fine - 0.5) * 0.08;
          const cr = cellNoise(x * 1.1, z * 1.1, 77);
          if (cr.d1 < 0.08) t -= 0.16;
          col = at(LUT.stone, clamp(t, 0, 1));
          if (fz > 0.86 || fx < 0.14) col = darken(col, 0.12);
          if ((fx < 0.18 || fz < 0.19) && valueNoise(x * 2.4, z * 2.4, 81) > 0.66) {
            col = mixTo(col, at(LUT.moss, 0.4 + coarse * 0.4), 0.5);
          }
          col = darken(col, 0.03 + Math.max(0, sh) * 0.2);
        }
      } else if (field) {
        const row = Math.floor((z - field.z0) * 1.15);
        const furrow = 0.5 + 0.5 * Math.sin((z - field.z0) * 7.2 + field.seed);
        let t = 0.36 + furrow * 0.25 + (fine - 0.5) * 0.22 + (nMid - 0.5) * 0.18;
        if (field.type === 'rice') t = 0.3 + (coarse - 0.5) * 0.4 + (fine - 0.5) * 0.16;
        col = at(LUT.soil, clamp(t, 0, 1));
        if ((row & 1) === 0 && coarse > 0.5) col = mixTo(col, RGB.soilLight, 0.2);
        const edge = 0.5 - Math.min(x - field.x0, field.x1 - x, z - field.z0, field.z1 - z);
        if (edge > 0.18) col = at(LUT.soil, 0.55 + coarse * 0.35);
      } else if (wd > -0.74) {
        const k = clamp((wd + 0.74) / 0.74);
        const peb = cellNoise(x * 2.2 - 3, z * 2.2 + 8, 47);
        let t = 0.3 + (1 - k) * 0.35 + (nMid - 0.5) * 0.3 + (fine - 0.5) * 0.12;
        if (peb.d1 < 0.3) {
          if (peb.id > 0.62) t = 0.72 + fine * 0.2;
          else if (peb.id < 0.34) t = 0.16 + fine * 0.12;
        }
        col = at(LUT.bank, clamp(t, 0, 1));
        if (k < 0.35 && fine > k * 2.4 + 0.28) col = at(LUT.grass, 0.45 + nMid * 0.35);
        if (wd > -0.12) col = mixTo(col, RGB.wetMud, 0.35);
        col = darken(col, 0.06 + Math.max(0, sh) * 0.2);
      } else {
        const patch = valueNoise(x * 0.24 + 9.3, z * 0.24 - 2.6, 131);
        const t = clamp(0.36 + (nBig - 0.5) * 0.58 + (nMid - 0.5) * 0.42 + (fine - 0.5) * 0.26 - patch * 0.3, 0, 1);
        col = patch > 0.58 ? at(LUT.grassSun, clamp(t + 0.08, 0, 1)) : at(LUT.grass, t);
        const cl = cellNoise(x * 1.5 + 2, z * 1.5 - 6, 141);
        if (cl.d1 < 0.16) col = mixTo(col, RGB.grassDeep, 0.28);
        if (patch > 0.64 && fine > 0.86) col = RGB.grassYellow;
        col = darken(col, Math.max(0, sh) * 0.85);
      }
      col = darken(col, (fine - 0.5) * 0.05);
      gd[idx] = col[0];
      gd[idx + 1] = col[1];
      gd[idx + 2] = col[2];
      gd[idx + 3] = 255;
    }
  }

  gCtx.putImageData(gImg, 0, 0);
  wCtx.putImageData(wImg, 0, 0);

  const toPx = (x, z) => [(x - X0) * PPM, (z - Z0) * PPM];
  const isPlainGrass = (x, z) => waterDepth(x, z) < -0.85 && pathSdf(x, z) > 0.4 && courtyardSdf(x, z) > 0.5 && !fieldAt(x, z, 0.7);

  const rng = mulberry32Local(20260321);
  for (let i = 0; i < 5200; i++) {
    const x = -44 + rng() * 88;
    const z = -33 + rng() * 66;
    if (!isPlainGrass(x, z)) continue;
    const [cx, cy] = toPx(x, z);
    const blade = rng();
    const col = blade > 0.86 ? C.grassPale : blade > 0.62 ? C.grassLight : blade > 0.3 ? C.grassYellow : C.grassDeep;
    px(gCtx, cx, cy, col);
    if (blade > 0.55) px(gCtx, cx, cy - 1, col);
    if (blade > 0.84) px(gCtx, cx + 1, cy - 1, col);
  }

  const flowerCols = [C.white, C.goldLight, C.peachLight, C.peachMid, '#cfdcf0', C.gold];
  for (let i = 0; i < 900; i++) {
    const x = -42 + rng() * 84;
    const z = -31 + rng() * 62;
    if (!isPlainGrass(x, z)) continue;
    const [cx, cy] = toPx(x, z);
    const col = flowerCols[Math.floor(rng() * flowerCols.length)];
    const big = rng() > 0.62;
    px(gCtx, cx, cy, col);
    if (big) {
      px(gCtx, cx + 1, cy, col);
      px(gCtx, cx, cy + 1, col);
      px(gCtx, cx + 1, cy + 1, C.white);
      px(gCtx, cx, cy - 1, C.grassDeep);
    }
  }

  const petalCols = [C.peachPale, C.peachLight, C.peachMid, C.peach, C.white];
  const scatterPetals = (x, z, radius, count) => {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * radius;
      const pxw = x + Math.cos(a) * r;
      const pzw = z + Math.sin(a) * r;
      if (waterDepth(pxw, pzw) > -0.3 || courtyardSdf(pxw, pzw) < 0.2 || fieldAt(pxw, pzw, 0.15)) continue;
      const [cx, cy] = toPx(pxw, pzw);
      const col = petalCols[Math.floor(rng() * petalCols.length)];
      px(gCtx, cx, cy, col);
      if (rng() > 0.55) px(gCtx, cx + 1, cy, col);
      if (rng() > 0.8) px(gCtx, cx, cy + 1, col);
    }
  };
  for (const tr of LAYOUT.peachTrees) scatterPetals(tr.x + 0.6, tr.z + 0.8, 3.6 * tr.scale, 44);
  for (let i = 0; i < 260; i++) scatterPetals(-30 + rng() * 58, -16 + rng() * 44, 2.0, 2);

  gCtx.save();
  gCtx.beginPath();
  gCtx.rect(0, 0, CW, CH);
  gCtx.clip();

  wCtx.save();
  const padCols = [C.leafDeep, C.leafDark, C.leaf, C.leafLight, C.leafLime];
  const lotusSpots = [
    [-18.8, 3.6, 14, true],
    [-16.4, 6.8, 12, false],
    [-13.2, 4.4, 11, true],
    [-19.8, 7.0, 10, false],
    [-12.6, 7.6, 9, false],
    [-15.2, 2.2, 8, false],
    [-20.2, 5.4, 9, false],
    [-14.2, 1.8, 7, false],
    [-10.4, 5.6, 8, true],
  ];
  for (const [lx, lz, rr, flower] of lotusSpots) {
    const [cx, cy] = toPx(lx, lz);
    pixelDisc(wCtx, cx, cy, rr + 1, C.leafDeep);
    pixelDisc(wCtx, cx, cy, rr, C.leaf);
    pixelDisc(wCtx, cx - 1, cy - 1, rr - 2, C.leafLight);
    pixelDisc(wCtx, cx - rr * 0.3, cy - rr * 0.35, Math.max(2, rr - 5), C.leafLime);
    wCtx.clearRect(cx - 1, cy - rr * 0.45, 4, rr * 0.9);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + lx;
      px(wCtx, cx + Math.cos(a) * rr * 0.65, cy + Math.sin(a) * rr * 0.65, C.leafLight);
    }
    if (flower) {
      const fx = cx + 3;
      const fy = cy - 3;
      pixelLine(wCtx, fx, fy + 6, fx, fy + 2, C.leafDark, 1);
      pixelDisc(wCtx, fx, fy, 4, C.peachDeep);
      pixelDisc(wCtx, fx, fy, 3, C.peachMid);
      pixelDisc(wCtx, fx, fy, 1, C.goldLight);
      px(wCtx, fx - 4, fy, C.peachLight);
      px(wCtx, fx + 4, fy, C.peachLight);
      px(wCtx, fx, fy - 4, C.peachPale);
      px(wCtx, fx, fy + 4, C.peachLight);
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = POND.x + (rng() * 2 - 1) * (POND.rx + 0.2);
    const z = POND.z + (rng() * 2 - 1) * (POND.rz + 0.2);
    if (waterDepth(x, z) < 0.25) continue;
    const [cx, cy] = toPx(x, z);
    const len = 2 + Math.floor(rng() * 4);
    rect(wCtx, cx, cy, len, 1, rng() > 0.5 ? C.foam : C.waterPale);
  }
  wCtx.restore();

  return {
    ground: pixelTexture(gCanvas),
    water: pixelTexture(wCanvas),
    sparkle: makeSparkleTexture(),
    lotusSpots,
  };
}

function mulberry32Local(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSparkleTexture() {
  const { canvas, ctx } = makeCanvas(72, 72);
  const img = ctx.createImageData(72, 72);
  const rng = mulberry32Local(778);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = 0;
    img.data[i + 1] = 0;
    img.data[i + 2] = 0;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tones = ['#ffffff', '#eafff8', '#cdeee6', '#fff4cf', '#a9d8dd'];
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(rng() * 72);
    const y = Math.floor(rng() * 72);
    const c = tones[Math.floor(rng() * tones.length)];
    const w = rng() > 0.72 ? 2 + Math.floor(rng() * 3) : 1;
    rect(ctx, x, y, w, 1, c);
    if (rng() > 0.86) {
      px(ctx, x + 1, y - 1, c);
      px(ctx, x + 1, y + 1, '#b7dedb');
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(rng() * 68) + 2;
    const y = Math.floor(rng() * 68) + 2;
    rect(ctx, x, y, 5, 1, '#f8fff9');
    rect(ctx, x + 2, y - 2, 1, 5, '#f8fffa');
    px(ctx, x, y, '#fff2c4');
  }
  return pixelTexture(canvas, { repeat: true });
}

export function makeFieldTexture(field) {
  const ppu = 10;
  const w = Math.round((field.x1 - field.x0) * ppu);
  const h = Math.round((field.z1 - field.z0) * ppu);
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = mulberry32Local(field.seed * 97 + 3);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const border = 5;

  for (let py = 0; py < h; py++) {
    const v = py / h;
    for (let pxI = 0; pxI < w; pxI++) {
      const u = pxI / w;
      const i = (py * w + pxI) * 4;
      const edge = Math.min(pxI, py, w - 1 - pxI, h - 1 - py);
      const n = valueNoise(pxI * 0.13, py * 0.13, field.seed) * 0.5 + hash2(pxI, py, field.seed) * 0.5;
      let c;
      if (edge < border) {
        const ridge = 0.38 + (edge / border) * 0.28 + (n - 0.5) * 0.35;
        c = at(LUT.soil, clamp(ridge, 0, 1));
        if (edge === 0) c = at(LUT.moss, 0.35 + n * 0.3);
        else if (edge === 1 && n > 0.55) c = mixRgb(c, at(LUT.moss, 0.5), 0.4);
        else if (edge === border - 1) c = [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72];
      } else if (field.type === 'rice') {
        const row = Math.floor((py - border) / 8);
        const inRow = (py - border) % 8;
        const waterBand = inRow > 3 ? 0.5 : 0.1;
        let t = 0.2 + waterBand + (n - 0.5) * 0.25;
        c = at(LUT.water, clamp(t, 0, 1));
        if (inRow <= 1) c = mixTo(c, rgbOf(C.waterDeep), 0.5);
        if (inRow >= 5 && hash2(pxI, py, 5) > 0.8) c = mixTo(c, rgbOf(C.waterPale), 0.25);
      } else if (field.type === 'rape') {
        let t = 0.33 + ((py % 9) < 3 ? 0.22 : 0) + (n - 0.5) * 0.3;
        c = at(LUT.soil, clamp(t, 0, 1));
      } else {
        const furrow = Math.sin((py - border) * 0.78) * 0.5 + 0.5;
        let t = 0.2 + furrow * 0.42 + (n - 0.5) * 0.24;
        c = at(LUT.soil, clamp(t, 0, 1));
        if (pxI < border + 2 || pxI > w - border - 2) c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
      }
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  if (field.type === 'rice') {
    const rowGap = 8;
    for (let row = 0; row * rowGap + border < h - border - 2; row++) {
      const baseY = border + row * rowGap + 2;
      const offset = row % 2 === 0 ? 0 : 3;
      for (let x = border + 2 + offset; x < w - border - 1; x += 6) {
        if (rng() < 0.08) continue;
        const hgt = 2 + Math.floor(rng() * 2);
        const col = rng() > 0.62 ? C.grassPale : rng() > 0.34 ? C.grassLight : C.grassYellow;
        const dark = rng() > 0.5 ? C.grassDark : C.grassMid;
        rect(ctx, x, baseY + 1 - hgt, 1, hgt + 1, dark);
        px(ctx, x, baseY - hgt, col);
        px(ctx, x + 1, baseY, dark);
        if (rng() > 0.55) px(ctx, x - 1, baseY - 1, col);
        if (rng() > 0.72) px(ctx, x + 1, baseY - hgt + 1, C.grassLight);
        if (rng() > 0.94) px(ctx, x + 2, baseY, C.white);
      }
    }
  } else if (field.type === 'rape') {
    const rowGap = 9;
    for (let row = 0; row * rowGap + border < h - border - 3; row++) {
      const baseY = border + row * rowGap + 4;
      for (let x = border + 2 + (row % 2) * 3; x < w - border - 2; x += 6) {
        const big = rng() > 0.25;
        const col = rng() > 0.6 ? C.goldLight : rng() > 0.3 ? '#f2c64f' : '#dba33a';
        rect(ctx, x, baseY, 1, 2 + Math.floor(rng() * 2), rng() > 0.5 ? C.grassDark : C.leafDark);
        px(ctx, x - 1, baseY, C.leaf);
        if (big) {
          rect(ctx, x - 1, baseY - 2, 3, 2, col);
          px(ctx, x, baseY - 3, C.goldPale);
          px(ctx, x + 2, baseY - 1, '#d99a32');
          px(ctx, x - 2, baseY - 1, col);
        } else {
          px(ctx, x, baseY - 1, col);
          px(ctx, x + 1, baseY - 2, C.goldLight);
        }
        if (rng() > 0.86) px(ctx, x + 3, baseY - 2, C.leafLight);
      }
    }
  } else {
    for (let row = 0; row * 10 + border + 4 < h - border - 1; row++) {
      const baseY = border + row * 10 + 5;
      const cabb = row % 2 === 0;
      for (let x = border + 4 + (row % 2) * 3; x < w - border - 3; x += 8) {
        if (cabb) {
          pixelDisc(ctx, x, baseY, 3, C.leafDeep);
          pixelDisc(ctx, x - 1, baseY - 1, 2, C.leaf);
          px(ctx, x - 1, baseY - 2, C.leafLight);
          px(ctx, x + 1, baseY - 1, C.leafLight);
          px(ctx, x, baseY, '#d6df9f');
          px(ctx, x, baseY + 2, C.leafDark);
        } else {
          px(ctx, x, baseY - 2, C.leafLight);
          px(ctx, x - 1, baseY - 1, C.leaf);
          px(ctx, x + 1, baseY - 1, C.leafLight);
          px(ctx, x, baseY - 1, C.leafDark);
          px(ctx, x, baseY, C.white);
          px(ctx, x + 1, baseY + 1, C.peachLight);
          px(ctx, x - 1, baseY + 1, C.white);
          px(ctx, x, baseY + 2, '#d8c9a9');
        }
      }
    }
  }

  ctx.fillStyle = 'rgba(20,25,20,0.25)';
  ctx.fillRect(0, 0, w, 1);
  ctx.fillRect(0, h - 1, w, 1);
  return { texture: pixelTexture(canvas), width: w / ppu, height: h / ppu, ppu };
}

export function makeEarthSideTexture(widthPx, seed, waterU = null) {
  const h = 52;
  const { canvas, ctx } = makeCanvas(widthPx, h);
  const img = ctx.createImageData(widthPx, h);
  const d = img.data;
  const ramps = {
    top: rampRgb(['#3f4d34', '#4f5a3b', '#5a5d42']),
    clay: rampRgb(['#6b4935', '#8a5c3d', '#a87549', '#bb8c5e']),
    pale: rampRgb(['#b68e67', '#caa57d', '#d8bc96']),
    rock: rampRgb(['#46525c', '#5b6970', '#748084', '#90968f']),
    deep: rampRgb(['#2e3b45', '#3d4b54', '#4e5c62']),
  };
  const rng = mulberry32Local(seed);
  for (let x = 0; x < widthPx; x++) {
    const wob = fbm(x * 0.018 + seed, seed * 0.7, seed, 3) * 8 - 4 + Math.sin(x * 0.045 + seed) * 2.2;
    for (let y = 0; y < h; y++) {
      const yy = y + wob;
      const n = hash2(x, y, seed) * 0.45 + valueNoise(x * 0.12, y * 0.3, seed + 4) * 0.55;
      let c;
      if (yy < 8) c = at(ramps.top, 0.35 + n * 0.45);
      else if (yy < 20) c = at(ramps.clay, 0.28 + n * 0.5 + ((yy - 8) / 12) * 0.15);
      else if (yy < 28) c = at(ramps.pale, 0.25 + n * 0.5);
      else if (yy < 43) c = at(ramps.rock, 0.22 + n * 0.55);
      else c = at(ramps.deep, 0.2 + n * 0.45);
      if (y < 2) c = at(ramps.top, 0.2 + n * 0.3);
      if (n > 0.82 && y > 10) c = mixTo(c, rgbOf('#c5bca4'), 0.32);
      const i = (y * widthPx + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < widthPx / 12; i++) {
    const x = Math.floor(rng() * widthPx);
    const y0 = 2 + Math.floor(rng() * 7);
    const len = 4 + Math.floor(rng() * 10);
    for (let k = 0; k < len; k++) {
      const pxw = x + Math.round(Math.sin(k * 0.8 + i) * 1.5);
      px(ctx, pxw, y0 + k, k < len * 0.6 ? '#5a4432' : '#3d312a');
      if (rng() > 0.75) px(ctx, pxw + 1, y0 + k, '#8a6b4d');
    }
  }
  for (let i = 0; i < widthPx / 9; i++) {
    const x = Math.floor(rng() * widthPx);
    const y = 12 + Math.floor(rng() * 33);
    const c = rng() > 0.5 ? '#8c877a' : '#b2a793';
    rect(ctx, x, y, 2 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 2), c);
    px(ctx, x + 1, y + 1, '#333f47');
  }
  if (waterU !== null) {
    const wx = Math.round(waterU * widthPx);
    const halfW = Math.round(widthPx * 0.018);
    for (let y = 0; y < 36; y++) {
      const ww = Math.round(halfW * (1 - y / 48) + Math.sin(y * 0.6) * 1.2);
      for (let dx = -ww; dx <= ww; dx++) {
        if (hash2(wx + dx, y, 881) < 0.08) continue;
        const t = 0.35 + (dx / ww + 1) * 0.16 + (y / 36) * 0.2 + (hash2(dx, y, 883) - 0.5) * 0.15;
        let c = at(LUT.water, clamp(t, 0, 1));
        if (Math.abs(dx) > ww - 2) c = rgbOf(C.foam);
        else if (rng() > 0.92) c = rgbOf(C.sparkle);
        px(ctx, wx + dx, y, `rgb(${c[0]},${c[1]},${c[2]})`);
      }
    }
    for (let dx = -halfW - 3; dx <= halfW + 3; dx++) {
      if (rng() > 0.45) px(ctx, wx + dx, 35 + Math.floor(rng() * 3), C.foam);
    }
  }
  return pixelTexture(canvas);
}

export function makePlinthTextures() {
  const makeWood = (w, h, seed) => {
    const { canvas, ctx } = makeCanvas(w, h);
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const ramp = rampRgb(['#241612', '#39231a', '#4e2f21', '#67412c', '#7f5337']);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const grain = Math.sin(y * 0.42 + fbm(x * 0.012, y * 0.09, seed, 3) * 10) * 0.5 + 0.5;
        let t = 0.26 + grain * 0.26 + (valueNoise(x * 0.04, y * 0.2, seed) - 0.5) * 0.18;
        t += (1 - y / h) * 0.16;
        const c = at(ramp, clamp(t, 0, 1));
        const i = (y * w + x) * 4;
        d[i] = c[0];
        d[i + 1] = c[1];
        d[i + 2] = c[2];
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas, ctx };
  };

  const front = makeWood(728, 64, 11);
  const fc = front.ctx;
  rect(fc, 0, 0, 728, 2, '#b48d55');
  rect(fc, 0, 2, 728, 1, '#6f5238');
  rect(fc, 0, 61, 728, 3, '#1c110e');
  rect(fc, 6, 6, 716, 1, '#8a6644');
  rect(fc, 6, 54, 716, 1, '#2b1c16');
  for (const [x, y] of [[14, 12], [708, 12], [14, 48], [708, 48], [26, 30], [696, 30]]) {
    pixelDisc(fc, x, y, 2, C.brass);
    px(fc, x - 1, y - 1, '#fff0bf');
    px(fc, x + 1, y + 1, '#86632e');
  }
  rect(fc, 292, 10, 144, 42, '#2b1712');
  rect(fc, 294, 12, 140, 38, '#41241a');
  rect(fc, 297, 15, 134, 32, '#1d282a');
  rect(fc, 298, 16, 132, 1, '#8d6c43');
  rect(fc, 298, 46, 132, 1, '#8d6c43');
  pixelDisc(fc, 422, 31, 8, C.red);
  rect(fc, 419, 26, 7, 11, C.red);
  const text = makePixelTextLocal('桃源里', 22, 120);
  fc.drawImage(tintLocal(text, C.goldLight), 328, 18);
  return {
    front: pixelTexture(front.canvas),
    back: pixelTexture(makeWood(728, 64, 12).canvas),
    sideL: pixelTexture(makeWood(552, 64, 13).canvas),
    sideR: pixelTexture(makeWood(552, 64, 14).canvas),
  };
}

function makePixelTextLocal(text, fontSize, threshold) {
  const { canvas, ctx } = makeCanvas(180, 40);
  ctx.font = `700 ${fontSize}px "STZhongsong", "Songti SC", "SimSun", serif`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000';
  ctx.fillText(text, 2, 2);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const a = img.data[i + 3];
    img.data[i] = 255;
    img.data[i + 1] = 255;
    img.data[i + 2] = 255;
    img.data[i + 3] = a >= threshold ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function tintLocal(textCanvas, color) {
  const { canvas, ctx } = makeCanvas(textCanvas.width, textCanvas.height);
  ctx.drawImage(textCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export function makePlinthTopTexture() {
  const { canvas, ctx } = makeCanvas(364, 276);
  const img = ctx.createImageData(364, 276);
  const d = img.data;
  const ramp = rampRgb(['#20130f', '#322018', '#472a1d', '#5c3927', '#6f4730']);
  for (let y = 0; y < 276; y++) {
    for (let x = 0; x < 364; x++) {
      const grain = Math.sin(x * 0.19 + fbm(x * 0.025, y * 0.035, 31, 3) * 9) * 0.5 + 0.5;
      const c = at(ramp, clamp(0.3 + grain * 0.3 + (valueNoise(x * 0.05, y * 0.06, 32) - 0.5) * 0.2, 0, 1));
      const i = (y * 364 + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = '#b08a4f';
  ctx.lineWidth = 1;
  ctx.strokeRect(3.5, 3.5, 357, 269);
  ctx.strokeStyle = 'rgba(30,18,12,0.8)';
  ctx.strokeRect(6.5, 6.5, 351, 263);
  return pixelTexture(canvas);
}

export function fieldTextureFor(field) {
  return makeFieldTexture(FIELDS.find((f) => f.id === field.id) || field);
}

export { at as rampLookup, LUT as GROUND_LUT };