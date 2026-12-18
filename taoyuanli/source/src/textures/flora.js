import * as THREE from 'three';
import {
  C,
  cellNoise,
  clamp,
  fbm,
  hash2,
  lerp,
  makeCanvas,
  mulberry32,
  pixelDisc,
  pixelEllipse,
  pixelLine,
  pixelTexture,
  px,
  rect,
  rgbOf,
  valueNoise,
} from '../util.js';

function makeRgbRamp(hexes, steps = 64) {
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

function atLocal(lut, t) {
  return lut[Math.max(0, Math.min(lut.length - 1, Math.floor(clamp(t) * (lut.length - 1))))];
}

function roundDisc(ctx, cx, cy, r, color) {
  const R = Math.max(1, Math.round(r));
  const c = Math.round(cx);
  const cc = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -R; dy <= R; dy++) {
    const span = Math.round(Math.sqrt(Math.max(0, R * R - dy * dy + R * 0.5)));
    ctx.fillRect(c - span, cc + dy, span * 2 + 1, 1);
  }
}

function drawLimb(ctx, pts, w0, w1, rng, colors = ['#493027', '#654635', '#8d6447']) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segs.push({ x: pts[i][0], y: pts[i][1], dx, dy, len, start: total });
    total += len;
  }
  for (let d = 0; d <= total; d += 0.8) {
    let s = segs[segs.length - 1];
    for (const seg of segs) {
      if (d <= seg.start + seg.len) {
        s = seg;
        break;
      }
    }
    const k = clamp((d - s.start) / s.len, 0, 1);
    const x = s.x + s.dx * k;
    const y = s.y + s.dy * k;
    const w = lerp(w0, w1, d / total);
    roundDisc(ctx, x, y, w * 0.5, colors[1]);
    if ((Math.floor(d) + Math.floor(rng() * 4)) % 3 === 0) px(ctx, x - w * 0.3, y - 0.6, colors[2]);
    if (Math.floor(d) % 7 === 0) px(ctx, x + w * 0.35, y + 0.4, colors[0]);
  }
}

function drawLeafBlade(ctx, x, y, ang, len, color, thick = 1) {
  const ex = x + Math.cos(ang) * len;
  const ey = y + Math.sin(ang) * len;
  pixelLine(ctx, x, y, ex, ey, color, thick);
  if (thick > 1) {
    pixelLine(ctx, x + Math.cos(ang + 1.57) * 0.8, y + Math.sin(ang + 1.57) * 0.8, ex, ey, color, 1);
  }
}

function leafFan(ctx, x, y, baseAng, count, len, rng, colors, spread = 0.42) {
  for (let i = 0; i < count; i++) {
    const ang = baseAng + (i - (count - 1) / 2) * spread + (rng() - 0.5) * 0.16;
    const l = len * (0.72 + rng() * 0.42);
    const c = colors[Math.floor(rng() * colors.length)];
    drawLeafBlade(ctx, x + (rng() - 0.5) * 1.2, y + (rng() - 0.5) * 1.2, ang, l, c, l > 8 ? 2 : 1);
    if (l > 6) px(ctx, x + Math.cos(ang) * l * 0.55, y + Math.sin(ang) * l * 0.55 - 1, colors[colors.length - 1]);
  }
}

export function makePeachTexture(variant = 0) {
  const W = 64;
  const H = 88;
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = mulberry32(7100 + variant * 113);
  const seed = 31 + variant * 57;
  const bark = ['#432b24', '#5e4132', '#896246'];
  const pinkRamps = [
    makeRgbRamp(['#70324a', '#943f5b', '#b95672', '#dc7992', '#f29eb1', '#ffc5d3', '#ffedf0'], 96),
    makeRgbRamp(['#87465e', '#ad5870', '#d17a90', '#eda3b4', '#fbcdd7', '#fff0f2', '#fffaf8'], 96),
    makeRgbRamp(['#622a41', '#873750', '#ac4964', '#cd647e', '#e98aa0', '#f8b3c4', '#ffdbe3'], 96),
  ];
  const ramp = pinkRamps[variant % 3];
  const leaves = ['#26493c', '#3a6550', '#5a8463', '#86a975'];

  if (variant === 2) {
    drawLimb(ctx, [[36, 87], [35, 78], [33, 68], [27, 59]], 7, 4, rng, bark);
    drawLimb(ctx, [[33, 68], [25, 55], [16, 45], [11, 34]], 3.4, 1.5, rng, bark);
    drawLimb(ctx, [[34, 65], [42, 52], [50, 43], [54, 31]], 3.2, 1.4, rng, bark);
    drawLimb(ctx, [[29, 59], [27, 43], [24, 27]], 2.6, 1.2, rng, bark);
    drawLimb(ctx, [[24, 63], [15, 55], [9, 48]], 2.4, 1, rng, bark);
    drawLimb(ctx, [[39, 59], [47, 55], [55, 51]], 2.2, 1, rng, bark);
    roundDisc(ctx, 26, 86, 4, bark[1]);
    roundDisc(ctx, 35, 86, 4, bark[1]);
    px(ctx, 24, 85, bark[2]);
    px(ctx, 37, 84, bark[0]);
  } else {
    drawLimb(ctx, [[32, 87], [31, 79], [30, 70], [31, 59]], 7, 4, rng, bark);
    drawLimb(ctx, [[30, 69], [23, 58], [16, 49], [11, 37]], 3.4, 1.5, rng, bark);
    drawLimb(ctx, [[31, 66], [39, 56], [47, 46], [53, 34]], 3.3, 1.5, rng, bark);
    drawLimb(ctx, [[31, 62], [30, 48], [30, 36], [33, 24]], 2.8, 1.3, rng, bark);
    drawLimb(ctx, [[26, 61], [19, 48], [18, 38]], 2.1, 1, rng, bark);
    drawLimb(ctx, [[36, 60], [42, 46], [44, 33]], 2.1, 1, rng, bark);
    drawLimb(ctx, [[31, 69], [39, 63], [47, 58]], 2.0, 0.9, rng, bark);
    roundDisc(ctx, 29, 86, 4, bark[1]);
    roundDisc(ctx, 35, 86, 4, bark[1]);
    px(ctx, 27, 84, bark[2]);
    px(ctx, 37, 84, bark[0]);
  }

  const layouts = [
    [
      [32, 22, 15], [18, 29, 12], [46, 28, 13], [12, 42, 10], [51, 42, 10], [24, 46, 12],
      [41, 47, 12], [32, 36, 14], [16, 56, 7], [47, 55, 7], [31, 12, 9], [43, 13, 7],
    ],
    [
      [33, 24, 15], [18, 31, 12], [48, 30, 12], [13, 44, 10], [52, 43, 10], [27, 47, 11],
      [44, 46, 11], [34, 36, 14], [19, 56, 7], [49, 54, 7], [29, 13, 9], [45, 16, 8],
    ],
    [
      [28, 22, 14], [15, 31, 11], [42, 25, 13], [10, 43, 10], [47, 39, 11], [21, 45, 12],
      [38, 46, 12], [28, 35, 14], [14, 55, 7], [43, 54, 8], [26, 12, 8], [40, 13, 8],
    ],
  ];
  let lobes = layouts[variant % 3];
  if (variant === 0) lobes = lobes.map(([x, y, r], i) => [x + Math.round((hash2(i, 2, seed) - 0.5) * 3), y + Math.round((hash2(i, 5, seed) - 0.5) * 3), r]);
  if (variant === 1) lobes = lobes.map(([x, y, r], i) => [x + Math.round((hash2(i, 8, seed) - 0.5) * 3), y + Math.round((hash2(i, 11, seed) - 0.5) * 3), r]);

  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;

  for (let y = 4; y < 70; y++) {
    for (let x = 3; x < W - 3; x++) {
      let f = -9;
      for (const [cx, cy, r] of lobes) {
        const dx = x - cx;
        const dy = (y - cy) * 1.04;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const v = 1 - dist / r;
        if (v > f) f = v;
      }
      const nEdge = (valueNoise(x * 0.23 + seed, y * 0.23 - seed, 5) - 0.5) * 0.7;
      const cell = cellNoise(x * 0.34 + seed, y * 0.34 - seed, 9);
      const field = f + nEdge + (cell.d1 - 0.3) * 0.34;
      if (field < 0.035) continue;

      const nSoft = valueNoise(x * 0.17 + 11.3, y * 0.17 + 2.6, seed + 17);
      const nFine = hash2(x, y, seed + 29);
      const leafNoise = valueNoise(x * 0.29 + 4.1, y * 0.29 + 9.2, seed + 41);
      let b = 0.42 + field * 0.3 + (nSoft - 0.5) * 0.55 + (30 - x) * 0.0036 + (34 - y) * 0.0028 + (nFine - 0.5) * 0.16;
      let col;
      if (field < 0.2 && (leafNoise > 0.66 || cell.id > 0.82)) {
        col = leaves[Math.floor(hash2(x, y, seed + 51) * leaves.length)];
      } else {
        col = atLocal(ramp, b);
        if (leafNoise > 0.63 && field < 0.55 && cell.d2 - cell.d1 < 0.08) {
          col = leaves[1 + (Math.floor(cell.id * 3) % 3)];
        } else if (nFine > 0.955 && field > 0.2) {
          col = rgbOf(variant === 1 ? '#fffdf8' : '#fff3f3');
        } else if (nFine < 0.07) {
          col = rgbOf('#d16a84');
        }
      }
      const i = (y * W + x) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 16; i++) {
    const x = 5 + Math.floor(rng() * 54);
    const y = 60 + Math.floor(rng() * 24);
    if ((x < 28 || x > 37) && i % 2 === 0) {
      px(ctx, x, y, i % 3 === 0 ? C.peachPale : i % 3 === 1 ? C.peachMid : C.peachLight);
      if (rng() > 0.6) px(ctx, x + 1, y, C.peachLight);
    }
  }
  for (let i = 0; i < 12; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const bx = 32 + side * (16 + Math.floor(rng() * 15));
    const by = 18 + Math.floor(rng() * 34);
    if (hash2(i, 3, seed) > 0.42) {
      px(ctx, bx, by, C.peachMid);
      px(ctx, bx + 1, by, C.peachLight);
    }
  }
  return pixelTexture(canvas);
}

export function makeBambooTexture(variant = 0) {
  const W = 40;
  const H = 112;
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = mulberry32(8200 + variant * 71);
  const seed = 61 + variant * 23;
  const leafCols = [C.leafDeep, C.bambooDark, C.leafDark, C.bamboo, C.leaf, C.bambooLight, C.leafLight, C.bambooPale];
  const stalks = [
    { x: 11, top: 20 + (variant === 1 ? 6 : 0), lean: variant === 2 ? -0.05 : 0.05, seg: 13 },
    { x: 21, top: 8 + variant * 2, lean: variant === 1 ? -0.035 : 0.025, seg: 14 },
    { x: 29, top: 16 + (variant === 2 ? 0 : 5), lean: 0.04, seg: 12 },
  ];
  if (variant !== 2) stalks.push({ x: 16, top: 34, lean: -0.04, seg: 11 });

  for (const [si, st] of stalks.entries()) {
    const nodes = [];
    for (let y = H - 1; y >= st.top; y--) {
      const k = (H - y) / (H - st.top);
      const x = st.x + st.lean * (H - y) + Math.sin(y * 0.085 + si * 1.7 + variant) * 1.2;
      const shade = (hash2(y, si, seed) - 0.5) * 0.2;
      const mid = atLocal(makeRgbRamp(['#1f4738', '#2e5d46', '#437658', '#639368', '#8db57a']), 0.42 + k * 0.2 + shade);
      px(ctx, x, y, `rgb(${mid[0] + 22},${mid[1] + 24},${mid[2] + 16})`);
      px(ctx, x + 1, y, `rgb(${mid[0]},${mid[1]},${mid[2]})`);
      px(ctx, x + 2, y, `rgb(${Math.max(0, mid[0] - 25)},${Math.max(0, mid[1] - 22)},${Math.max(0, mid[2] - 18)})`);
      if ((H - y) % st.seg === 0) {
        px(ctx, x - 1, y, C.bambooPale);
        px(ctx, x, y, '#203f34');
        px(ctx, x + 1, y, '#1b372d');
        px(ctx, x + 2, y, '#203f34');
        px(ctx, x + 3, y, C.bambooDark);
        nodes.push({ x: x + 1, y });
      }
    }
    for (const node of nodes) {
      const k = (H - node.y) / (H - st.top);
      if (k < 0.3) {
        leafFan(ctx, node.x, node.y, -0.25 + (si % 2 === 0 ? 0.1 : -0.1), 3, 9 + k * 8, rng, leafCols, 0.34);
      } else if (rng() > 0.32) {
        const side = rng() > 0.5 ? 1 : -1;
        leafFan(ctx, node.x, node.y, side > 0 ? 0.5 : Math.PI - 0.5, 3 + Math.floor(rng() * 2), 6 + rng() * 6, rng, leafCols, 0.38);
      }
    }
    leafFan(ctx, st.x + st.lean * (H - st.top) + Math.sin(st.top * 0.085 + si * 1.7 + variant) * 1.2, st.top + 2, -Math.PI / 2, 4, 10 + rng() * 4, rng, leafCols, 0.4);
  }

  for (let i = 0; i < 12; i++) {
    const x = 9 + Math.floor(rng() * 22);
    const y = 107 + Math.floor(rng() * 5);
    px(ctx, x, y, i % 3 === 0 ? C.leafLime : i % 3 === 1 ? C.leafDark : C.bamboo);
    if (rng() > 0.5) px(ctx, x, y - 1, C.leaf);
  }
  return pixelTexture(canvas);
}

export function makeBushTexture(variant = 0) {
  const W = 44;
  const H = 36;
  const { canvas, ctx } = makeCanvas(W, H);
  const seed = 510 + variant * 67;
  const ramp = makeRgbRamp(['#1c3b31', '#28503c', '#396a4a', '#518356', '#76a365', '#a2c07a'], 64);
  const lobes = variant === 0
    ? [[22, 24, 13], [12, 23, 9], [32, 22, 10], [18, 15, 9], [28, 14, 8]]
    : [[22, 25, 12], [11, 25, 8], [33, 24, 9], [17, 16, 8], [29, 16, 8]];
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 4; y < 35; y++) {
    for (let x = 2; x < W - 2; x++) {
      let f = -9;
      for (const [cx, cy, r] of lobes) {
        const v = 1 - Math.hypot(x - cx, (y - cy) * 1.15) / r;
        if (v > f) f = v;
      }
      const n = (valueNoise(x * 0.3 + seed, y * 0.3 - seed, seed) - 0.5) * 0.55 + (cellNoise(x * 0.42, y * 0.42, seed).d1 - 0.3) * 0.32;
      const field = f + n;
      if (field < 0.04) continue;
      let b = 0.34 + field * 0.34 + (valueNoise(x * 0.2, y * 0.2, seed + 5) - 0.5) * 0.42 + (16 - x) * 0.006 + (14 - y) * 0.005 + (hash2(x, y, seed) - 0.5) * 0.16;
      let col = atLocal(ramp, b);
      if (hash2(x, y, seed + 9) > 0.955) col = rgbOf(variant === 0 ? C.peachLight : C.white);
      const i = (y * W + x) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const berries = variant === 0
    ? [[13, 22, 4], [28, 19, 5], [22, 13, 3], [33, 26, 3], [17, 28, 2]]
    : [[11, 19, 3], [25, 24, 6], [32, 18, 4], [17, 27, 3], [30, 29, 2]];
  for (const [bx, by, count] of berries) {
    for (let i = 0; i < count; i++) {
      const x = bx + Math.floor(hash2(i, bx, seed + 3) * 6) - 2;
      const y = by + Math.floor(hash2(i, by, seed + 7) * 5) - 2;
      rect(ctx, x, y, 2, 2, i % 3 === 0 ? '#5b2a5e' : i % 3 === 1 ? '#843f7a' : '#b35b93');
      px(ctx, x, y, '#e29dc1');
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = 3 + Math.floor(hash2(i, 1, seed + 13) * 37);
    const y = 5 + Math.floor(hash2(i, 2, seed + 17) * 17);
    if (hash2(x, y, seed) > 0.02) px(ctx, x, y, i % 2 === 0 ? '#cfe29f' : '#8fba76');
  }
  return pixelTexture(canvas);
}

export function makeReedTexture(variant = 0) {
  const W = 24;
  const H = 48;
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = mulberry32(9300 + variant * 43);
  const seed = 71 + variant * 13;
  const stems = ['#4f7048', '#69864f', '#7f9558', '#3f6043'];
  const plumes = ['#e9d6b0', '#d6bb90', '#c5a376', '#f4e8ca'];
  for (let s = 0; s < 6; s++) {
    const bx = 5 + Math.floor(rng() * 14);
    const top = 8 + Math.floor(rng() * 15);
    const lean = (hash2(s, variant, seed) - 0.5) * 0.28;
    for (let y = 47; y >= top; y--) {
      const k = (47 - y) / (47 - top);
      const x = bx + lean * (47 - y) * 0.55 + Math.sin(y * 0.14 + s) * 0.8;
      px(ctx, x, y, stems[s % stems.length]);
      if (y > 28 && y % 5 === 0) px(ctx, x + 1, y, stems[(s + 1) % stems.length]);
    }
    const tx = bx + lean * (47 - top) * 0.55;
    const dir = lean >= 0 ? 1 : -1;
    for (let i = 0; i < 8; i++) {
      const yy = top + i * 1.4;
      const spread = Math.sin((i / 8) * Math.PI) * 3.2;
      for (let j = -Math.round(spread); j <= Math.round(spread); j++) {
        if (hash2(Math.round(tx + j), Math.round(yy), seed + s) > 0.32) {
          px(ctx, tx + j + dir * (i > 5 ? 1 : 0), yy, plumes[(Math.abs(j) + i) % plumes.length]);
        }
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const bx = 3 + Math.floor(rng() * 18);
    const ang = (i % 2 === 0 ? -0.62 : Math.PI + 0.62) + (rng() - 0.5) * 0.5;
    const len = 7 + rng() * 8;
    drawLeafBlade(ctx, bx, 45 - rng() * 10, ang, len, i % 2 === 0 ? '#4c7449' : '#789558', 1);
  }
  for (let x = 3; x < 21; x++) {
    if (hash2(x, 2, seed) > 0.35) px(ctx, x, 47, x % 2 === 0 ? '#3f6043' : '#69864f');
    if (hash2(x, 3, seed) > 0.6) px(ctx, x, 46, '#52754a');
  }
  return pixelTexture(canvas);
}

export function makeRockTexture(variant = 0) {
  const W = 30;
  const H = 22;
  const { canvas, ctx } = makeCanvas(W, H);
  const seed = 640 + variant * 37;
  const ramp = makeRgbRamp(['#343f46', '#4a575d', '#647174', '#83908d', '#a6afa3', '#c3c6b2'], 64);
  const lobes = variant === 0 ? [[15, 13, 11, 8], [9, 15, 7, 5], [22, 15, 7, 5]] : [[14, 14, 10, 7], [21, 13, 7, 6], [8, 16, 6, 4]];
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 5; y < 22; y++) {
    for (let x = 2; x < W - 1; x++) {
      let f = -9;
      for (const [cx, cy, rx, ry] of lobes) {
        const v = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (v > f) f = v;
      }
      const field = f + (valueNoise(x * 0.36 + seed, y * 0.36, seed) - 0.5) * 0.3;
      if (field < 0.02) continue;
      const n = valueNoise(x * 0.25 + 2, y * 0.25 + 7, seed + 3);
      let b = 0.34 + field * 0.24 + (10 - y) * 0.026 + (14 - x) * 0.008 + (n - 0.5) * 0.4 + (hash2(x, y, seed) - 0.5) * 0.14;
      let col = atLocal(ramp, b);
      if (hash2(x, y, seed + 8) > 0.93) col = rgbOf('#d5d8c6');
      const i = (y * W + x) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  for (const [mx, my, mw] of [[8, 14, 7], [17, 11, 6], [20, 16, 4]]) {
    for (let i = 0; i < mw; i++) {
      const x = mx + i;
      const y = my + Math.round(Math.sin(i * 0.9 + variant) * 2);
      px(ctx, x, y, i % 2 === 0 ? '#5d7c54' : '#7b9b63');
      if (i % 2 === 0) px(ctx, x, y + 1, '#3d6047');
    }
  }
  pixelLine(ctx, 12, 9, 16, 15, '#3c474d', 1);
  pixelLine(ctx, 16, 15, 20, 16, '#39444a', 1);
  for (let i = 0; i < 8; i++) {
    const x = 6 + Math.floor(hash2(i, 2, seed) * 18);
    px(ctx, x, 20 + Math.floor(hash2(i, 4, seed) * 2), i % 2 === 0 ? '#52754a' : '#6b8c56');
  }
  return pixelTexture(canvas);
}

export function makeLotusTexture(variant = 0) {
  const W = 34;
  const H = 28;
  const { canvas, ctx } = makeCanvas(W, H);
  const pads = variant === 0
    ? [[11, 20, 10, 5], [24, 22, 8, 4]]
    : [[13, 21, 9, 5], [26, 20, 7, 4]];
  for (const [pxc, pyc, rx, ry] of pads) {
    pixelEllipse(ctx, pxc, pyc + 1, rx + 1, ry + 1, '#214b3d');
    pixelEllipse(ctx, pxc, pyc, rx, ry, '#3d7552');
    pixelEllipse(ctx, pxc - 1, pyc - 1, rx - 2, Math.max(1, ry - 2), '#5f9464');
    pixelEllipse(ctx, pxc - 2, pyc - 1, Math.max(1, rx - 5), Math.max(1, ry - 3), '#8ab675');
    ctx.clearRect(pxc + 1, pyc - ry + 1, 4, Math.max(2, ry - 1));
    for (let i = -rx + 2; i <= rx - 2; i += 3) px(ctx, pxc + i, pyc + 1, '#356b4d');
  }
  const flower = (fx, fy, big) => {
    pixelLine(ctx, fx, fy + 10, fx - 1, fy + 3, '#3f6e4f', 1);
    const petals = big
      ? [[0, -7], [-4, -3], [4, -3], [-6, 1], [6, 1], [-2, 2], [2, 2], [0, -3]]
      : [[0, -5], [-3, -2], [3, -2], [-4, 1], [4, 1]];
    petals.forEach(([dx, dy], i) => {
      const c = i % 4 === 0 ? '#fff0f2' : i % 4 === 1 ? '#ffc9d5' : i % 4 === 2 ? '#f395ab' : '#dc7490';
      pixelDisc(ctx, fx + dx, fy + dy, big ? 2 : 1, c);
    });
    pixelDisc(ctx, fx, fy, 2, '#ffe38c');
    px(ctx, fx, fy, '#d99b3e');
  };
  if (variant === 0) {
    flower(18, 12, true);
    pixelEllipse(ctx, 29, 10, 2, 4, '#f3a4b5');
    pixelLine(ctx, 29, 14, 28, 24, '#417452', 1);
    px(ctx, 29, 8, '#ffd8df');
  } else {
    flower(23, 11, true);
    flower(8, 10, false);
  }
  return pixelTexture(canvas);
}

const MOUNTAIN_PALETTES = {
  far: {
    ridge: ['#93adbc', '#a6bdc4', '#bed0cb'],
    body: ['#7d9bb0', '#94afba', '#aec4c2', '#c6d8d0', '#d9e5dd'],
    shadow: '#67859e',
    light: '#c8d8cd',
    mist: '#e9efe7',
    accent: '#587890',
    blossom: '#f3c4cc',
    vip: true,
  },
  mid: {
    ridge: ['#4f7b80', '#618e88', '#7da599'],
    body: ['#3f6970', '#547f82', '#719a93', '#91b4a4', '#b2cbb7'],
    shadow: '#2e525d',
    light: '#b6c9a6',
    mist: '#e0e9de',
    accent: '#395e66',
    blossom: '#f1b4c1',
    vip: false,
  },
  near: {
    ridge: ['#335c61', '#42706a', '#598873'],
    body: ['#2b5259', '#3a6562', '#537f6c', '#759c7b', '#98b58f'],
    shadow: '#203e47',
    light: '#b1c593',
    mist: '#d7e2d5',
    accent: '#2a4a52',
    blossom: '#eea1b3',
    vip: true,
  },
};

export function makeMountainTexture(options) {
  const { w = 280, h = 132, seed = 1, tone = 'mid', peaks = [], pagoda = null, density = 1 } = options;
  const pal = MOUNTAIN_PALETTES[tone];
  const { canvas, ctx } = makeCanvas(w, h);
  const bodyRamp = makeRgbRamp(pal.body, 128);
  const ridgeRamp = makeRgbRamp(pal.ridge, 64);
  const blossomRgb = rgbOf(pal.blossom);
  const img = ctx.createImageData(w, h);
  const d = img.data;

  const profile = (x) => {
    const u = clamp(x / (w - 1), 0, 1);
    let top = 0.15 + 0.07 * valueNoise(u * 7 + seed * 3.1, seed, seed);
    for (const pk of peaks) {
      const t = Math.abs(u - pk.c) / pk.w;
      if (t < 1) top = Math.max(top, pk.h * Math.pow(1 - t, 1.22));
    }
    top += 0.035 * (fbm(u * 9 + seed, seed * 1.7, seed + 2, 3) - 0.5) * 2;
    const edge = clamp(Math.min(u, 1 - u) / 0.15);
    top *= edge * edge * (3 - 2 * edge);
    return clamp(top, 0, 0.96);
  };
  const ridgeHeights = new Float32Array(w);
  for (let x = 0; x < w; x++) ridgeHeights[x] = (1 - profile(x)) * (h - 1);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ry = ridgeHeights[x];
      const slope = (ridgeHeights[Math.min(w - 1, x + 4)] || ry) - (ridgeHeights[Math.max(0, x - 4)] || ry);
      if (y < ry) continue;
      const t = (y - ry) / Math.max(1, h - ry);
      const n1 = valueNoise(x * 0.085 + seed * 2, y * 0.11 - seed, seed + 9);
      const n2 = valueNoise(x * 0.26 + 3, y * 0.13 + 5, seed + 17);
      const cun = Math.abs(valueNoise(x * 0.55 + n1 * 2, y * 0.11, seed + 23) - 0.5) * 2;
      const lit = clamp(0.5 + slope * 0.035 + (n1 - 0.5) * 0.36 + cun * 0.1, 0, 1);
      let b = 0.14 + (1 - t) * 0.72 + (lit - 0.5) * 0.35 + (n2 - 0.5) * 0.2;
      let c = atLocal(bodyRamp, clamp(b, 0, 1));
      if (t < 0.14) {
        const topC = atLocal(ridgeRamp, clamp(0.25 + lit * 0.65, 0, 1));
        c = [
          c[0] + (topC[0] - c[0]) * (1 - t / 0.14) * 0.7,
          c[1] + (topC[1] - c[1]) * (1 - t / 0.14) * 0.7,
          c[2] + (topC[2] - c[2]) * (1 - t / 0.14) * 0.7,
        ];
      }
      if (slope > 1.8 && t < 0.55) c = [c[0] + 20, c[1] + 19, c[2] + 12];
      const isBlossom = (tone !== 'far' || (seed % 3 === 0)) && t > 0.22 && t < 0.72 && cellNoise(x * 0.17 + seed, y * 0.24, seed + 31).id > 0.8 && hash2(x, y, seed + 37) > 0.34;
      if (isBlossom) {
        c = [c[0] * 0.35 + blossomRgb[0] * 0.65, c[1] * 0.35 + blossomRgb[1] * 0.65, c[2] * 0.35 + blossomRgb[2] * 0.65];
      }
      const hole = hash2(x, y, seed + 41);
      const uu = clamp(x / (w - 1), 0, 1);
      if (t > 0.52) {
        const mistK = clamp((t - 0.52) / 0.48);
        const wisp = clamp((fbm(x * 0.03 + seed, y * 0.12, seed + 47, 3) - 0.4) * 2.4, 0, 1) * mistK;
        const mistRgb = rgbOf(pal.mist);
        const mk = clamp(wisp * 0.85 + mistK * 0.48 + mistK * mistK * 0.25, 0, 1);
        c = [c[0] + (mistRgb[0] - c[0]) * mk, c[1] + (mistRgb[1] - c[1]) * mk, c[2] + (mistRgb[2] - c[2]) * mk];
      }
      let alpha = 255;
      if (t > 0.62) {
        const k = clamp((t - 0.62) / 0.38);
        alpha = Math.round(255 * (1 - k * k));
      }
      const edgeFade = clamp(Math.min(uu, 1 - uu) / 0.07);
      alpha = Math.round(alpha * edgeFade * edgeFade * (3 - 2 * edgeFade));
      if (hole > 0.985 && y > ry + 2) alpha = Math.min(alpha, 150);
      if (alpha <= 0) continue;
      const i = (y * w + x) * 4;
      d[i] = clamp(c[0], 0, 255);
      d[i + 1] = clamp(c[1], 0, 255);
      d[i + 2] = clamp(c[2], 0, 255);
      d[i + 3] = alpha;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let x = 0; x < w; x++) {
    const ry = Math.round(ridgeHeights[x]);
    if (ry > h * 0.86) continue;
    if (x % 3 === 0 && hash2(x, 7, seed) > 0.45) {
      px(ctx, x, ry, atLocal(ridgeRamp, 0.7));
      if (hash2(x, 9, seed) > 0.68) {
        px(ctx, x - 1, ry + 1, pal.accent);
        px(ctx, x, ry + 1, pal.accent);
        px(ctx, x + 1, ry + 1, pal.accent);
        px(ctx, x, ry - 1, pal.accent);
        px(ctx, x, ry - 2, pal.accent);
      }
    }
  }

  if (pagoda) {
    const gx = Math.round(pagoda.u * w);
    const gy = Math.round(ridgeHeights[Math.min(w - 1, gx)]) + 7;
    const ink = pal.accent;
    const dark = paletteDark(pal.accent);
    for (let floor = 0; floor < 3; floor++) {
      const fy = gy - 4 - floor * 6;
      const rw = 7 - floor * 2;
      rect(ctx, gx - rw, fy, rw * 2, 2, ink);
      rect(ctx, gx - rw + 2, fy + 2, rw * 2 - 4, 3, dark);
      rect(ctx, gx - 1, fy + 2, 2, 2, pal.mist);
      rect(ctx, gx - rw - 1, fy - 1, 3, 1, ink);
      rect(ctx, gx + rw - 2, fy - 1, 3, 1, ink);
    }
    rect(ctx, gx - 1, gy - 22, 2, 5, ink);
    px(ctx, gx, gy - 23, pal.light);
  }

  for (let i = 0; i < Math.round(12 * density); i++) {
    const bx = Math.floor(hash2(i, 4, seed + 53) * (w - 20)) + 8;
    const by = Math.min(h - 4, Math.round(ridgeHeights[bx] + 6 + hash2(i, 6, seed + 59) * 34));
    const bh = Math.round(ridgeHeights[bx] + 6 + ((h - 1) - ridgeHeights[bx]) * 0.55);
    if (by > bh) continue;
    const s = 2 + Math.floor(hash2(i, 8, seed + 61) * 3);
    rect(ctx, bx, by, s * 2, 1, pal.blossom);
    px(ctx, bx + 1, by - 1, '#ffe6ea');
    px(ctx, bx + s + 1, by + 1, pal.accent);
  }

  const tex = pixelTexture(canvas);
  tex.premultiplyAlpha = false;
  return tex;
}

function paletteDark(hex) {
  const c = rgbOf(hex);
  return `rgb(${Math.round(c[0] * 0.72)},${Math.round(c[1] * 0.72)},${Math.round(c[2] * 0.72)})`;
}

export function makeCloudStripTexture(seed = 1) {
  const W = 140;
  const H = 28;
  const { canvas, ctx } = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const rng = mulberry32(seed * 991 + 17);
  const blobs = [];
  for (let i = 0; i < 8; i++) {
    blobs.push({ x: 0.12 + rng() * 0.76, y: 0.35 + rng() * 0.35, rx: 0.09 + rng() * 0.13, ry: 0.16 + rng() * 0.16, a: 0.3 + rng() * 0.35 });
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      let a = 0;
      for (const b of blobs) {
        const dx = (u - b.x) / b.rx;
        const dy = (v - b.y) / b.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) a += (1 - d2) * (1 - d2) * b.a;
      }
      a *= clamp(fbm(x * 0.06 + seed, y * 0.11, seed + 5, 3) * 1.8, 0.15, 1.3);
      if (a < 0.05) continue;
      const shade = clamp(0.72 + (v - 0.5) * -0.5 + (valueNoise(x * 0.1, y * 0.2, seed) - 0.5) * 0.3, 0.45, 1.15);
      const r = Math.round(255 * shade);
      const g = Math.round(252 * shade);
      const bcol = Math.round(246 * shade);
      const i = (y * W + x) * 4;
      d[i] = Math.min(255, r);
      d[i + 1] = Math.min(255, g);
      d[i + 2] = Math.min(255, bcol);
      d[i + 3] = Math.round(clamp(a * 1.35, 0, 0.72) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return pixelTexture(canvas);
}

export function makePetalTexture() {
  const { canvas, ctx } = makeCanvas(12, 12);
  const rows = [
    '....XX......',
    '...XXXX.....',
    '..XXXXXX....',
    '.XXXXXXXX...',
    '.XXXXXXXX...',
    '..XXXXXXX...',
    '...XXXXX....',
    '....XXX.....',
    '.....X......',
  ];
  const cols = ['#fff4f4', '#ffe0e6', '#ffc5d2', '#f4a5b8', '#e58ca3'];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== 'X') return;
      const idx = Math.min(cols.length - 1, Math.floor((y / rows.length) * cols.length + (x % 3 === 0 ? 0.3 : 0)));
      px(ctx, x + 1, y + 1, cols[idx]);
    });
  });
  px(ctx, 4, 3, '#ffffff');
  px(ctx, 4, 4, '#fff6f6');
  return pixelTexture(canvas);
}

export function makeFireflyDotTexture() {
  const { canvas, ctx } = makeCanvas(9, 9);
  pixelDisc(ctx, 4, 4, 4, 'rgba(210,255,130,0.18)');
  pixelDisc(ctx, 4, 4, 3, 'rgba(225,255,140,0.45)');
  pixelDisc(ctx, 4, 4, 2, '#ecff9a');
  px(ctx, 4, 4, '#ffffff');
  px(ctx, 3, 3, '#ffffff');
  return pixelTexture(canvas);
}

export function makeGlowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.38, 'rgba(255,255,255,0.38)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.12)');
  g.addColorStop(0.84, 'rgba(255,255,255,0.025)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function makeClickMarkerTexture() {
  const { canvas, ctx } = makeCanvas(40, 40);
  const c = 20;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x = Math.round(c + Math.cos(a) * 14);
    const y = Math.round(c + Math.sin(a) * 14);
    rect(ctx, x - 1, y - 1, 3, 3, i % 4 === 0 ? '#fff3cf' : '#ffd27d');
    if (i % 3 === 0) px(ctx, Math.round(c + Math.cos(a) * 10), Math.round(c + Math.sin(a) * 10), '#ffffff');
  }
  for (const [dx, dy] of [[0, -5], [5, 0], [0, 5], [-5, 0]]) rect(ctx, c + dx - 1, c + dy - 1, 3, 3, '#fff4cf');
  return pixelTexture(canvas);
}

export function makePropTexture(type = 'table') {
  const W = 44;
  const H = type === 'well' ? 40 : 34;
  const { canvas, ctx } = makeCanvas(W, H);
  if (type === 'well') {
    pixelDisc(ctx, 22, 32, 0, 'rgba(0,0,0,0)');
    pixelEllipse(ctx, 22, 32, 17, 6, '#343f43');
    pixelEllipse(ctx, 22, 24, 16, 8, '#48565b');
    pixelEllipse(ctx, 22, 22, 15, 7, '#6c7a7b');
    pixelEllipse(ctx, 22, 20, 12, 5, '#97a19b');
    pixelEllipse(ctx, 22, 20, 8, 3, '#2a4a57');
    pixelEllipse(ctx, 20, 19, 4, 2, '#486d7b');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = 22 + Math.cos(a) * 15;
      const y = 24 + Math.sin(a) * 8;
      px(ctx, x, y, i % 3 === 0 ? '#b5b6a5' : '#3e4a4e');
      if (i % 2 === 0) px(ctx, x, y + 2, '#3d494d');
    }
    rect(ctx, 7, 7, 3, 14, C.wood);
    rect(ctx, 34, 7, 3, 14, C.wood);
    rect(ctx, 5, 6, 34, 3, C.woodDark);
    rect(ctx, 6, 5, 32, 1, C.woodLight);
    rect(ctx, 19, 9, 6, 5, C.woodLight);
    rect(ctx, 20, 10, 4, 3, '#2e4438');
    pixelLine(ctx, 22, 12, 22, 20, '#c39c5d', 1);
    px(ctx, 29, 15, '#5d7c54');
  } else {
    pixelEllipse(ctx, 22, 31, 17, 3, 'rgba(20,25,20,0.35)');
    pixelEllipse(ctx, 22, 16, 15, 6, '#394449');
    pixelEllipse(ctx, 22, 14, 15, 6, '#7f8a85');
    pixelEllipse(ctx, 22, 12, 14, 6, '#aab0a5');
    pixelEllipse(ctx, 20, 11, 9, 3, '#c5c8b8');
    rect(ctx, 10, 17, 4, 13, '#59646a');
    rect(ctx, 30, 17, 4, 13, '#59646a');
    rect(ctx, 16, 18, 4, 12, '#4a555b');
    rect(ctx, 25, 18, 4, 12, '#4a555b');
    rect(ctx, 8, 29, 7, 2, '#69757a');
    rect(ctx, 29, 29, 7, 2, '#69757a');
    pixelEllipse(ctx, 13, 25, 4, 2, '#5f6b70');
    pixelEllipse(ctx, 31, 25, 4, 2, '#5f6b70');
    pixelEllipse(ctx, 13, 23, 4, 2, '#8d9790');
    pixelEllipse(ctx, 31, 23, 4, 2, '#8d9790');
    rect(ctx, 19, 6, 6, 3, '#c9b075');
    rect(ctx, 20, 5, 4, 1, '#f1dfa4');
    px(ctx, 22, 3, 'rgba(240,225,190,0.5)');
  }
  return pixelTexture(canvas);
}