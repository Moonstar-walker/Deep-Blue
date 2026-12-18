import * as THREE from 'three';

function makeCanvas(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

function finishTexture(canvas, anisotropy = 4) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createVoxelTexture() {
  const [canvas, ctx] = makeCanvas(64);

  ctx.fillStyle = '#f7f6f3';
  ctx.fillRect(0, 0, 64, 64);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 130; i++) {
    const shade = rand() > 0.5 ? 255 : 70;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.02 + rand() * 0.035})`;
    const s = 2 + Math.floor(rand() * 7);
    ctx.fillRect(Math.floor(rand() * 64), Math.floor(rand() * 64), s, s);
  }

  ctx.strokeStyle = 'rgba(38, 34, 46, 0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 60, 60);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(3, 3, 58, 2);
  ctx.fillRect(3, 3, 2, 58);

  ctx.fillStyle = 'rgba(30, 28, 42, 0.12)';
  ctx.fillRect(3, 59, 58, 2);
  ctx.fillRect(59, 3, 2, 58);

  return finishTexture(canvas);
}

export function createWaterTexture() {
  const [canvas, ctx] = makeCanvas(64);

  ctx.fillStyle = '#edf9fa';
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(7, 13, 48, 6);
  ctx.fillRect(13, 39, 42, 5);

  ctx.fillStyle = 'rgba(180, 226, 235, 0.52)';
  ctx.fillRect(16, 23, 36, 3);
  ctx.fillRect(8, 50, 30, 3);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(24, 31, 28, 2);

  ctx.strokeStyle = 'rgba(38, 108, 134, 0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 61, 61);

  return finishTexture(canvas);
}

export function createSoftCircleTexture(stops = null) {
  const [canvas, ctx] = makeCanvas(128);
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  const ramp = stops || [
    [0, 1],
    [0.32, 0.62],
    [0.62, 0.22],
    [0.85, 0.05],
    [1, 0],
  ];
  for (const [offset, alpha] of ramp) {
    gradient.addColorStop(offset, `rgba(255, 255, 255, ${alpha})`);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return finishTexture(canvas);
}

export function createGlowTexture() {
  const [canvas, ctx] = makeCanvas(256);
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  const ramp = [
    [0, 0.95],
    [0.1, 0.75],
    [0.24, 0.38],
    [0.46, 0.14],
    [0.72, 0.035],
    [1, 0],
  ];
  for (const [offset, alpha] of ramp) {
    gradient.addColorStop(offset, `rgba(255, 255, 255, ${alpha})`);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return finishTexture(canvas);
}

export function createCloudSheetTexture() {
  const [canvas, ctx] = makeCanvas(512);

  let seed = 90210;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const blob = (x, y, rx, ry, alpha) => {
    ctx.save();
    ctx.translate(x * 512, y * 512);
    ctx.scale(rx * 512, ry * 512);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    gradient.addColorStop(0.45, `rgba(255, 255, 255, ${alpha * 0.62})`);
    gradient.addColorStop(0.78, `rgba(255, 255, 255, ${alpha * 0.18})`);
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < 30; i++) {
    const lane = i % 3;
    const baseY = lane === 0 ? 0.3 : lane === 1 ? 0.56 : 0.74;
    const x = 0.06 + rand() * 0.88;
    const y = baseY + (rand() - 0.5) * 0.16;
    const rx = 0.07 + rand() * 0.11;
    const ry = rx * (0.34 + rand() * 0.22);
    blob(x, y, rx, ry, 0.2 + rand() * 0.26);
  }

  return finishTexture(canvas);
}