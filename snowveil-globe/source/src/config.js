export const GLOBE = {
  R: 4.95,
  cy: 5.55,
  top: 10.5,
  bottom: 0.6,
  baseTop: 2.55,
  snowBase: 2.62,
  terrainR: 4.12,
  rimR: 3.95,
};

export const CABIN = {
  x: -0.55,
  z: -0.15,
  yaw: 0.12,
  w: 2.6,
  d: 2.1,
  wallH: 1.62,
  floorY: 0.18,
  roofH: 1.12,
  overhangX: 0.22,
  overhangZ: 0.26,
  logR: 0.074,
  rowGap: 0.146,
  door: { cx: 0.68, w: 0.6, h: 1.0, hingeX: 0.38, maxAngle: 1.62 },
  frontWin: { cx: -0.54, w: 1.04, y0: 0.7, y1: 1.4 },
  sideWin: { cz: -0.02, w: 1.14, y0: 0.62, y1: 1.4 },
  leftWin: { cz: 0.0, w: 0.58, y0: 0.86, y1: 1.32 },
  chimney: { x: -0.55, z: -0.42, w: 0.4, d: 0.36, bottomY: 2.05, topY: 3.38 },
  porch: { x0: 0.08, x1: 1.16, z0: 1.05, z1: 1.64, y: 0.16 },
};

export const HERO_TREE = { x: 1.45, z: 1.3, height: 2.18, radius: 0.8 };

export const REINDEER = { x: -2.82, z: -0.74, yaw: 0.08 };

export const RIVER = {
  surfaceY: 2.44,
  points: [
    [1.0, -3.74],
    [1.46, -2.64],
    [1.93, -1.46],
    [2.26, -0.26],
    [2.42, 0.94],
    [2.26, 2.04],
    [1.38, 3.04],
    [0.5, 3.66],
  ],
};

export const WOODPILE = { x: -3.04, z: 1.16, yaw: 0.52 };

export const CAMERA_INIT = {
  az: 0.45,
  polar: 1.12,
  dist: 25.2,
  target: [0.25, 5.5, 0.0],
  fov: 38,
};