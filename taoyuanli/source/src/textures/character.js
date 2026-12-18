import { C, makeCanvas, pixelTexture, px, rect } from '../util.js';

const ROBE = { dark: '#254853', base: '#356875', light: '#4f8992', pale: '#7cb1ad' };
const STRAW = { dark: '#8e6a3c', base: '#c79e59', light: '#eccb83', pale: '#fff0b6' };
const SKIN = { dark: '#c99672', base: '#edc6a2', light: '#ffe1c2' };
const HAIR = { dark: '#181c22', base: '#282d35', light: '#434954' };
const TRIM = { base: '#e9d7b0', dark: '#b79762' };
const SASH = { base: '#d0953f', dark: '#9c652d', light: '#efc36d' };
const BOOT = { base: '#2d3038', light: '#4d535b' };

function drawLegs(ctx, dir, step) {
  const stride = step === 0 ? 0 : 1;
  if (dir === 'left' || dir === 'right') {
    rect(ctx, 9 - stride, 27, 4, 5, BOOT.base);
    rect(ctx, 9 - stride, 27, 2, 2, ROBE.dark);
    rect(ctx, 7 - stride * 2, 31, 6, 2, BOOT.base);
    px(ctx, 8 - stride * 2, 31, BOOT.light);
    rect(ctx, 12 + stride, 27, 4, 5, BOOT.base);
    rect(ctx, 12 + stride, 27, 2, 2, ROBE.dark);
    rect(ctx, 11 + stride * 2, 31, 6, 2, BOOT.base);
    px(ctx, 12 + stride * 2, 31, BOOT.light);
  } else {
    const l = dir === 'down' ? -stride : stride;
    rect(ctx, 8, 27 + Math.max(0, l), 4, 5 - Math.max(0, l), BOOT.base);
    rect(ctx, 8, 27, 4, 1, ROBE.dark);
    rect(ctx, 7, 32 - Math.max(0, l * -1), 6, 2, BOOT.base);
    px(ctx, 8, 32 - Math.max(0, l * -1), BOOT.light);
    rect(ctx, 13, 27 + Math.max(0, -l), 4, 5 - Math.max(0, -l), BOOT.base);
    rect(ctx, 13, 27, 4, 1, ROBE.dark);
    rect(ctx, 12, 32 - Math.max(0, l), 6, 2, BOOT.base);
    px(ctx, 13, 32 - Math.max(0, l), BOOT.light);
  }
}

function drawRobe(ctx, dir, step) {
  const armSwing = step === 0 ? 0 : 1;
  const isSide = dir === 'left' || dir === 'right';
  if (isSide) {
    rect(ctx, 9, 18, 9, 10, ROBE.base);
    rect(ctx, 8, 25, 11, 3, ROBE.base);
    rect(ctx, 8, 27, 11, 1, TRIM.dark);
    rect(ctx, 9, 18, 2, 10, ROBE.light);
    rect(ctx, 16, 19, 2, 9, ROBE.dark);
    rect(ctx, 11, 18, 5, 6, ROBE.light);
    rect(ctx, 13, 18, 2, 7, ROBE.dark);
    // arm
    const ax = 12 + armSwing;
    rect(ctx, ax, 14, 3, 7, ROBE.dark);
    rect(ctx, ax, 14, 2, 6, ROBE.light);
    rect(ctx, ax, 20, 2, 2, SKIN.base);
    rect(ctx, 8, 18, 2, 6, ROBE.dark);
    rect(ctx, 8, 22, 2, 2, SKIN.dark);
  } else {
    rect(ctx, 7, 19, 10, 9, ROBE.base);
    rect(ctx, 6, 25, 12, 3, ROBE.base);
    rect(ctx, 6, 27, 12, 1, TRIM.dark);
    rect(ctx, 7, 19, 2, 9, ROBE.light);
    rect(ctx, 15, 19, 2, 9, ROBE.dark);
    rect(ctx, 11, 20, 2, 8, ROBE.dark);
    rect(ctx, 8, 21, 1, 6, ROBE.light);
    if (dir === 'down') {
      rect(ctx, 9, 13, 2, 5, TRIM.base);
      rect(ctx, 13, 13, 2, 5, TRIM.base);
      rect(ctx, 11, 14, 2, 4, ROBE.pale);
      rect(ctx, 11, 17, 2, 2, TRIM.dark);
      // arms
      rect(ctx, 5, 14 + (step ? 1 : 0), 2, 6, ROBE.light);
      rect(ctx, 5, 19 + (step ? 1 : 0), 2, 2, SKIN.base);
      rect(ctx, 17, 14 + (step ? 0 : 1), 2, 6, ROBE.dark);
      rect(ctx, 17, 19 + (step ? 0 : 1), 2, 2, SKIN.base);
    } else {
      rect(ctx, 9, 13, 6, 3, TRIM.dark);
      rect(ctx, 10, 14, 4, 2, ROBE.light);
      rect(ctx, 5, 14 + (step ? 0 : 1), 2, 6, ROBE.dark);
      rect(ctx, 5, 19 + (step ? 0 : 1), 2, 2, SKIN.dark);
      rect(ctx, 17, 14 + (step ? 1 : 0), 2, 6, ROBE.base);
      rect(ctx, 17, 19 + (step ? 1 : 0), 2, 2, SKIN.dark);
    }
  }
  rect(ctx, 6, 17, 12, 2, SASH.base);
  rect(ctx, 6, 17, 12, 1, SASH.light);
  rect(ctx, 6, 19, 12, 1, SASH.dark);
  if (dir === 'down' || isSide) {
    rect(ctx, 15, 19, 2, 4, SASH.dark);
    px(ctx, 15, 23, SASH.light);
  }
  rect(ctx, 15, 13, 2, 2, C.peachMid);
  px(ctx, 16, 12, C.peachLight);
  px(ctx, 14, 14, C.peachDeep);
}

function drawHead(ctx, dir) {
  const isBack = dir === 'up';
  const isSide = dir === 'left' || dir === 'right';
  if (isSide) {
    rect(ctx, 9, 7, 9, 8, SKIN.base);
    rect(ctx, 10, 8, 7, 4, SKIN.light);
    rect(ctx, 15, 7, 3, 8, SKIN.base);
    rect(ctx, 8, 6, 8, 4, HAIR.base);
    rect(ctx, 8, 9, 3, 5, HAIR.dark);
    rect(ctx, 9, 5, 6, 2, HAIR.light);
    rect(ctx, 17, 8, 1, 4, SKIN.light);
    px(ctx, 17, 11, SKIN.dark);
    rect(ctx, 14, 10, 2, 1, HAIR.dark);
    px(ctx, 14, 11, SKIN.dark);
    rect(ctx, 13, 13, 2, 1, '#c98d7e');
    if (!isBack) px(ctx, 15, 12, SKIN.dark);
    rect(ctx, 6, 10, 3, 3, HAIR.dark);
  } else if (isBack) {
    rect(ctx, 8, 7, 9, 8, HAIR.base);
    rect(ctx, 9, 8, 7, 5, HAIR.dark);
    rect(ctx, 10, 5, 5, 3, HAIR.light);
    rect(ctx, 7, 12, 2, 3, SKIN.dark);
    rect(ctx, 16, 12, 2, 3, SKIN.dark);
    px(ctx, 11, 9, HAIR.light);
    px(ctx, 14, 10, HAIR.light);
  } else {
    rect(ctx, 8, 7, 9, 8, SKIN.base);
    rect(ctx, 9, 8, 7, 5, SKIN.light);
    rect(ctx, 7, 9, 2, 4, HAIR.dark);
    rect(ctx, 17, 9, 1, 4, HAIR.base);
    rect(ctx, 8, 6, 9, 3, HAIR.base);
    rect(ctx, 9, 5, 7, 2, HAIR.light);
    rect(ctx, 10, 10, 2, 1, HAIR.dark);
    rect(ctx, 14, 10, 2, 1, HAIR.dark);
    px(ctx, 11, 11, '#6e5144');
    px(ctx, 15, 11, '#6e5144');
    px(ctx, 12, 13, '#c98d7e');
    rect(ctx, 9, 12, 1, 1, '#e7b293');
    rect(ctx, 16, 12, 1, 1, '#e7b293');
  }
  // conical bamboo hat
  rect(ctx, 10, 1, 4, 1, STRAW.light);
  rect(ctx, 8, 2, 8, 1, STRAW.light);
  rect(ctx, 5, 3, 14, 2, STRAW.base);
  rect(ctx, 3, 5, 18, 2, STRAW.base);
  rect(ctx, 2, 7, 20, 1, STRAW.dark);
  rect(ctx, 4, 6, 16, 1, STRAW.light);
  rect(ctx, 2, 7, 6, 1, STRAW.base);
  rect(ctx, 9, 2, 4, 1, STRAW.pale);
  rect(ctx, 6, 4, 5, 1, STRAW.pale);
  px(ctx, 17, 5, STRAW.dark);
  px(ctx, 7, 6, STRAW.dark);
  if (isSide) {
    rect(ctx, 1, 6, 3, 2, STRAW.dark);
    px(ctx, 2, 5, STRAW.light);
  }
}

function drawTraveler(ctx, dir, step) {
  if (dir === 'right') {
    ctx.save();
    ctx.translate(24, 0);
    ctx.scale(-1, 1);
    drawLegs(ctx, 'left', step);
    drawRobe(ctx, 'left', step);
    drawHead(ctx, 'left');
    ctx.restore();
    return;
  }
  drawLegs(ctx, dir, step);
  drawRobe(ctx, dir, step);
  drawHead(ctx, dir);
}

export function makeTravelerTextures() {
  const dirs = ['down', 'up', 'left', 'right'];
  const frames = {};
  for (const dir of dirs) {
    frames[dir] = [0, 1].map((step) => {
      const { canvas, ctx } = makeCanvas(24, 34);
      drawTraveler(ctx, dir, step);
      return pixelTexture(canvas);
    });
  }
  return frames;
}

export function makeBlobShadowTexture() {
  const { canvas, ctx } = makeCanvas(32, 20);
  const img = ctx.createImageData(32, 20);
  const d = img.data;
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x - 15.5) / 14;
      const dy = (y - 9.5) / 8;
      const a = Math.max(0, 1 - (dx * dx + dy * dy));
      const i = (y * 32 + x) * 4;
      d[i] = 16;
      d[i + 1] = 24;
      d[i + 2] = 22;
      d[i + 3] = Math.round(a * a * 150);
    }
  }
  ctx.putImageData(img, 0, 0);
  return pixelTexture(canvas);
}