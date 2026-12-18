// 国风色带：每条色带由暗到亮排列，所有像素贴图都通过「连续色调 + 有序抖动 → 色带取色」生成。
export const RAMP = {
  peach: ['#8a2f52', '#c0507a', '#e57fa3', '#f4a6c0', '#ffc9da', '#ffe6ee'],
  jade: ['#234a3a', '#35684a', '#4f8a58', '#73a968', '#9cc682', '#c6e0a8'],
  indigo: ['#1e2a36', '#2e3e4d', '#41566a', '#5a7388', '#7c97a8', '#a9c0cc'],
  ochre: ['#3d271c', '#5a3a28', '#7a5236', '#9c6f48', '#bd9466', '#dcc09a'],
  wall: ['#b0a996', '#cbc4b2', '#e2dccb', '#f1ecdd', '#fbf8ee'],
  loess: ['#8c7350', '#a98d62', '#c4a878', '#d9c092', '#ead8b0'],
  water: ['#1d4a5c', '#2a6a7c', '#3d8c9a', '#62b0b4', '#98d2cc', '#cfeee2'],
  cinnabar: ['#7a1f1a', '#b8352b', '#d8483c', '#ee7a66'],
  gamboge: ['#b8862a', '#e0aa3a', '#f2c14e', '#f9dc86'],
  moon: ['#8fa3b8', '#b9c8d6', '#dfeaf2', '#f6fbff'],
};

export const hexToRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const RAMP_RGB = Object.fromEntries(Object.entries(RAMP).map(([k, v]) => [k, v.map(hexToRgb)]));
export const rgb = (name, i) => RAMP_RGB[name][i];

export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

// tone 0..1 → 色带上的离散色，抖动幅度 spread 以「色带格数」为单位
export function tone(name, t, x, y, spread = 0.9) {
  const r = RAMP_RGB[name];
  const n = r.length - 1;
  const v = Math.min(0.9999, Math.max(0, t + ((bayer(x, y) - 0.5) * spread) / n));
  return r[Math.floor(v * r.length)];
}

