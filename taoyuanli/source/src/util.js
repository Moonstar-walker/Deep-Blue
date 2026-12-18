import * as THREE from 'three';

export const C = {
  grassDeep: '#2f5a43',
  grassDark: '#3f6b45',
  grass: '#547f49',
  grassMid: '#67924f',
  grassLight: '#84aa5a',
  grassPale: '#a9c46c',
  grassYellow: '#c7cc76',
  soilDark: '#4a3428',
  soil: '#6d4b34',
  soilLight: '#936741',
  pathDark: '#74553c',
  path: '#9c744d',
  pathLight: '#c09663',
  pathPale: '#dbb782',
  stoneDark: '#474f50',
  stone: '#6d7470',
  stoneLight: '#969a8e',
  stonePale: '#bfc0ae',
  mortar: '#3e4748',
  waterDeep: '#1c4658',
  water: '#2b6578',
  waterMid: '#3f8396',
  waterLight: '#66abb1',
  waterPale: '#9bd1c9',
  foam: '#d8efe4',
  sparkle: '#f4fff7',
  woodDark: '#43291f',
  wood: '#6a432f',
  woodLight: '#94623e',
  woodPale: '#c08b58',
  roofDark: '#1d2a33',
  roof: '#2f434d',
  roofMid: '#425b64',
  roofLight: '#607b80',
  roofPale: '#8ba1a1',
  roofMoss: '#5b775e',
  wall: '#efe7d8',
  wallWarm: '#f8f0e2',
  wallShade: '#ddd3c0',
  wallDeep: '#c4b9a6',
  wallStain: '#a89f8e',
  peachDark: '#8d3e56',
  peachDeep: '#b9536d',
  peach: '#de7891',
  peachMid: '#f19bb0',
  peachLight: '#ffc3d1',
  peachPale: '#ffedf0',
  leafDeep: '#234739',
  leafDark: '#315a45',
  leaf: '#467653',
  leafLight: '#6c9a62',
  leafLime: '#98bd72',
  bambooDark: '#27543f',
  bamboo: '#437658',
  bambooLight: '#76a56a',
  bambooPale: '#b4ce8c',
  gold: '#e2ae45',
  goldLight: '#ffe285',
  goldPale: '#fff2b4',
  red: '#b43e2f',
  redLight: '#de6648',
  brass: '#d9b25a',
  white: '#fbf6ea',
  ink: '#1e2528',
  mist: '#dfe8dd',
};

export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export function valueNoise(x, y, seed = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm(x, y, seed = 0, octaves = 4) {
  let sum = 0;
  let norm = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq + i * 17.3, y * freq - i * 9.1, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export function cellNoise(x, y, seed = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const px = cx + 0.15 + hash2(cx, cy, seed) * 0.7;
      const py = cy + 0.15 + hash2(cx, cy, seed + 97) * 0.7;
      const dx = px - x;
      const dy = py - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash2(cx, cy, seed + 211);
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return { d1, d2, id };
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function rgbOf(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function hexOf(r, g, b) {
  const to = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function shadeRgb(c, amount) {
  if (amount >= 0) return [c[0] + (255 - c[0]) * amount, c[1] + (255 - c[1]) * amount, c[2] + (255 - c[2]) * amount];
  return [c[0] * (1 + amount), c[1] * (1 + amount), c[2] * (1 + amount)];
}

export function makeRamp(hexList, steps = 96) {
  const stops = hexList.map(rgbOf);
  const lut = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / (steps - 1)) * (stops.length - 1);
    const i0 = Math.min(stops.length - 2, Math.floor(t));
    const c = mixRgb(stops[i0], stops[i0 + 1], t - i0);
    lut.push(hexOf(c[0], c[1], c[2]));
  }
  return lut;
}

export function rampAt(lut, t) {
  return lut[Math.max(0, Math.min(lut.length - 1, Math.floor(clamp(t) * (lut.length - 1))))];
}

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export function pixelTexture(canvas, options = {}) {
  const { repeat = false, srgb = true } = options;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

export function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function pixelLine(ctx, x0, y0, x1, y1, color, thick = 1) {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx - dy;
  while (true) {
    rect(ctx, x, y, thick, thick, color);
    if (x === tx && y === ty) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

export function pixelDisc(ctx, cx, cy, r, color) {
  const c = Math.round(cx);
  const cc = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.6));
    ctx.fillRect(c - span, cc + dy, span * 2 + 1, 1);
  }
}

export function pixelEllipse(ctx, cx, cy, rx, ry, color) {
  const c = Math.round(cx);
  const cc = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const k = 1 - (dy * dy) / (ry * ry + 0.001);
    if (k < 0) continue;
    const span = Math.round(rx * Math.sqrt(k));
    ctx.fillRect(c - span, cc + dy, span * 2 + 1, 1);
  }
}

export function makePixelText(text, options = {}) {
  const {
    fontSize = 24,
    fontWeight = 700,
    fontFamily = '"STZhongsong", "Songti SC", "SimSun", serif',
    threshold = 110,
    pad = 4,
    spacing = 0,
  } = options;
  const probe = makeCanvas(8, 8).ctx;
  const font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  probe.font = font;
  const chars = [...text];
  const widths = chars.map((ch) => Math.ceil(probe.measureText(ch).width));
  const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * spacing;
  const { canvas, ctx } = makeCanvas(totalW + pad * 2, fontSize + pad * 2 + 6);
  ctx.font = font;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000';
  let x = pad;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, pad);
    x += widths[i] + spacing;
  });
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

export function tintPixelText(textCanvas, color) {
  const { canvas, ctx } = makeCanvas(textCanvas.width, textCanvas.height);
  ctx.drawImage(textCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}