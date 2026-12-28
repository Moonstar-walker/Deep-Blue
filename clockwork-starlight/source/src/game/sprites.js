// Procedural kawaii pixel-art sprites: Lumi (player) & Estelle Chronos (boss). All pixels are hand-placed primitives.

const LC = {
  hairL: '#f4efff', hairM: '#cfc0f7', hairD: '#a48fe0', hairW: '#ffffff',
  skin: '#ffe7d6', skinS: '#f2bda6', blush: '#ff9db0',
  eye: '#4c3cd2', eyeL: '#8d82ff', mouth: '#c95f7a',
  dress: '#fdfbff', dressS: '#d5dbf6', blue: '#86bbff', blueD: '#5b8fe0', navy: '#3a3f80',
  red: '#ff6d8f', redD: '#d84a70', gold: '#ffd45e', goldD: '#d99a2b',
  boot: '#5d4a9c', bootD: '#3f3372',
};
const EC = {
  hairL: '#ffe8ab', hairM: '#e7b76c', hairD: '#bd8642', hairW: '#fff6d8',
  skin: '#ffe4d4', skinS: '#f0b6a2', blush: '#ff9db0',
  eye: '#e03662', eyeL: '#ff8fae', mouth: '#c2476a',
  wine: '#6e2044', wineD: '#43132c', wineL: '#93305c', black: '#261a30',
  white: '#fff7ec', whiteS: '#e2d2d6', gold: '#ffd45e', goldD: '#c98f2e',
  hat: '#5a1a36', hatL: '#84294f', boot: '#3f1430',
};

function R(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

const cache = new Map();
function sprite(key, w, h, ax, ay, fn) {
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.save();
  c.translate(ax, ay);
  fn(c);
  c.restore();
  const sp = { cv, ax, ay, w, h };
  cache.set(key, sp);
  return sp;
}

function drawSprite(ctx, sp, x, y, flip = 1, alpha = 1, tint = null) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(Math.round(x), Math.round(y));
  if (flip < 0) ctx.scale(-1, 1);
  ctx.drawImage(sp.cv, -sp.ax, -sp.ay);
  if (tint) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tint;
    ctx.fillRect(-sp.ax, -sp.ay, sp.w, sp.h);
  }
  ctx.restore();
}

// ============================================================ LUMI (PLAYER)
function lumiTail(c, dir, phase, lift, len = 8, colA = LC.hairL, colB = LC.hairM, colC = LC.hairD) {
  const bx = dir * 10, by = -37 + lift;
  for (let i = 0; i < len; i++) {
    const sway = Math.sin(i * 0.72 + phase) * 2.1 + i * 0.45;
    const xx = bx + dir * sway;
    const yy = by + i * 3.1;
    const col = i >= len - 2 ? colC : (i % 2 === 0 ? colA : colB);
    R(c, xx - 2, yy, 4, 4, col);
    if (i === 1) R(c, xx - 2, yy, 4, 2, LC.red);
    if (i === 2) R(c, xx - 2, yy, 4, 1, LC.redD);
  }
}

function lumiLeg(c, x, top, bootY, mode) {
  // mode: 0 normal, 1 forward, 2 back-kick, 3 tucked
  if (mode === 0) {
    R(c, x, top, 3, 5, LC.skin);
    R(c, x - 1, bootY, 4, 6, LC.boot);
    R(c, x - 1, bootY + 4, 4, 2, LC.bootD);
    R(c, x - 1, bootY, 4, 1, LC.hairL);
  } else if (mode === 1) {
    R(c, x + 1, top, 3, 4, LC.skin);
    R(c, x + 2, bootY + 1, 5, 5, LC.boot);
    R(c, x + 2, bootY + 5, 5, 1, LC.bootD);
    R(c, x + 2, bootY + 1, 5, 1, LC.hairL);
  } else if (mode === 2) {
    R(c, x - 1, top + 1, 3, 4, LC.skin);
    R(c, x - 3, bootY, 4, 4, LC.boot);
    R(c, x - 3, bootY + 3, 4, 1, LC.bootD);
  } else {
    R(c, x, top + 1, 3, 3, LC.skin);
    R(c, x, bootY + 2, 4, 4, LC.boot);
    R(c, x, bootY + 5, 4, 1, LC.bootD);
  }
}

function lumiBody(c, o) {
  const { armL = 0, armR = 0, skirtDx = 0, bob = 0, lean = 0 } = o;
  const y = bob, x = lean;
  // skirt
  R(c, -10 + skirtDx, -12 + y, 20, 2, LC.blue);
  R(c, -10 + skirtDx, -10 + y, 20, 1, LC.gold);
  R(c, -9 + skirtDx, -9 + y, 18, 1, LC.dress);
  R(c, -9 + skirtDx, -14 + y, 18, 2, LC.dressS);
  R(c, -8 + skirtDx, -17 + y, 16, 3, LC.dress);
  R(c, -6 + skirtDx, -20 + y, 12, 3, LC.dress);
  R(c, -9 + skirtDx, -12 + y, 2, 2, LC.blueD);
  R(c, 3 + skirtDx, -16 + y, 3, 2, LC.dressS);
  // torso
  R(c, -5 + x, -27 + y, 10, 7, LC.dress);
  R(c, -5 + x, -27 + y, 10, 2, LC.navy);
  R(c, -5 + x, -22 + y, 10, 1, LC.dressS);
  R(c, -1 + x, -25 + y, 2, 3, LC.red);
  R(c, -3 + x, -24 + y, 2, 2, LC.redD);
  R(c, 1 + x, -24 + y, 2, 2, LC.redD);
  R(c, 2 + x, -27 + y, 1, 1, LC.gold);
  // arms
  const aL = armL, aR = armR;
  R(c, -8 + x + aL, -26 + y, 3, 5, LC.dress);
  R(c, -8 + x + aL * 2, -22 + y + Math.abs(aL), 3, 3, LC.skin);
  R(c, 5 + x + aR, -26 + y, 3, 5, LC.dress);
  R(c, 5 + x + aR * 2, -22 + y + Math.abs(aR), 3, 3, LC.skin);
}

function lumiHead(c, o) {
  const { dy = 0, dx = 0, eyes = 'open', phase = 0 } = o;
  const y = dy, x = dx;
  // back hair
  R(c, -9 + x, -43 + y, 18, 6, LC.hairL);
  R(c, -10 + x, -41 + y, 2, 11, LC.hairM);
  R(c, 8 + x, -41 + y, 2, 11, LC.hairM);
  // face
  R(c, -7 + x, -40 + y, 14, 12, LC.skin);
  R(c, -6 + x, -41 + y, 12, 1, LC.skin);
  R(c, -5 + x, -29 + y, 10, 1, LC.skinS);
  R(c, -7 + x, -33 + y, 1, 2, LC.skinS);
  // side locks
  R(c, -9 + x, -38 + y, 2, 9, LC.hairL);
  R(c, 7 + x, -38 + y, 2, 9, LC.hairL);
  R(c, -9 + x, -30 + y, 2, 2, LC.hairM);
  R(c, 7 + x, -30 + y, 2, 2, LC.hairM);
  // bangs
  R(c, -8 + x, -42 + y, 16, 3, LC.hairL);
  R(c, -8 + x, -39 + y, 3, 2, LC.hairL);
  R(c, -4 + x, -39 + y, 2, 3, LC.hairL);
  R(c, 0 + x, -39 + y, 3, 2, LC.hairL);
  R(c, 4 + x, -39 + y, 2, 3, LC.hairL);
  R(c, 6 + x, -39 + y, 2, 2, LC.hairL);
  R(c, -6 + x, -42 + y, 1, 1, LC.hairW);
  R(c, -5 + x, -42 + y, 2, 1, LC.hairW);
  R(c, -8 + x, -40 + y, 1, 2, LC.hairM);
  // star hairpin
  R(c, 5 + x, -44 + y, 1, 5, LC.gold);
  R(c, 3 + x, -42 + y, 5, 1, LC.gold);
  R(c, 5 + x, -42 + y, 1, 1, LC.hairW);
  R(c, 4 + x, -43 + y, 1, 1, LC.goldD);
  // eyes
  if (eyes === 'open' || eyes === 'fierce') {
    R(c, -5 + x, -36 + y, 3, 4, LC.eye);
    R(c, 2 + x, -36 + y, 3, 4, LC.eye);
    R(c, -5 + x, -33 + y, 3, 1, LC.eyeL);
    R(c, 2 + x, -33 + y, 3, 1, LC.eyeL);
    R(c, -5 + x, -36 + y, 1, 1, LC.hairW);
    R(c, 2 + x, -36 + y, 1, 1, LC.hairW);
    if (eyes === 'fierce') {
      R(c, -6 + x, -37 + y, 4, 1, LC.hairD);
      R(c, 2 + x, -37 + y, 4, 1, LC.hairD);
    }
  } else if (eyes === 'closed') {
    R(c, -5 + x, -34 + y, 3, 1, LC.eye);
    R(c, 2 + x, -34 + y, 3, 1, LC.eye);
  } else if (eyes === 'hurt') {
    R(c, -5 + x, -36 + y, 1, 1, LC.eye); R(c, -4 + x, -35 + y, 1, 1, LC.eye); R(c, -3 + x, -36 + y, 1, 1, LC.eye);
    R(c, 2 + x, -36 + y, 1, 1, LC.eye); R(c, 3 + x, -35 + y, 1, 1, LC.eye); R(c, 4 + x, -36 + y, 1, 1, LC.eye);
  } else if (eyes === 'happy') {
    R(c, -5 + x, -34 + y, 1, 1, LC.eye); R(c, -4 + x, -35 + y, 1, 1, LC.eye); R(c, -3 + x, -34 + y, 1, 1, LC.eye);
    R(c, 2 + x, -34 + y, 1, 1, LC.eye); R(c, 3 + x, -35 + y, 1, 1, LC.eye); R(c, 4 + x, -34 + y, 1, 1, LC.eye);
  }
  // blush & mouth
  R(c, -7 + x, -33 + y, 2, 1, LC.blush);
  R(c, 5 + x, -33 + y, 2, 1, LC.blush);
  if (eyes === 'hurt') R(c, -1 + x, -31 + y, 2, 2, LC.mouth);
  else R(c, -1 + x, -32 + y, 2, 1, LC.mouth);
}

function lumiDraw(c, pose, f) {
  const bob = f % 2;
  if (pose === 'idle') {
    lumiTail(c, -1, f * 0.9, bob, 8);
    lumiTail(c, 1, 1.2 + f * 0.9, bob, 6);
    lumiLeg(c, -5, -12, -7, 0); lumiLeg(c, 2, -12, -7, 0);
    lumiBody(c, { bob, armL: 0, armR: 0 });
    lumiHead(c, { dy: bob, phase: f });
    return;
  }
  if (pose === 'run') {
    const ph = f * 1.7;
    const front = f % 2 === 0;
    lumiTail(c, -1, ph, -1, 8, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, ph + 1.3, -2, 6, LC.hairM, LC.hairL, LC.hairD);
    if (front) { lumiLeg(c, 1, -12, -8, 1); lumiLeg(c, -5, -12, -7, 2); }
    else { lumiLeg(c, -4, -12, -7, 1); lumiLeg(c, 1, -11, -9, 2); }
    lumiBody(c, { bob: front ? 0 : 1, lean: 1, skirtDx: -1, armL: front ? 1 : -1, armR: front ? -1 : 1 });
    lumiHead(c, { dy: front ? 0 : 1, dx: 1, eyes: 'open' });
    return;
  }
  if (pose === 'jump') {
    lumiTail(c, -1, 0.6, 3, 8, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, 1.8, 3, 6, LC.hairM, LC.hairL, LC.hairD);
    lumiLeg(c, -5, -12, -9, 3); lumiLeg(c, 2, -11, -8, 1);
    lumiBody(c, { armL: 2, armR: 2 });
    lumiHead(c, { dy: -1, eyes: 'open' });
    return;
  }
  if (pose === 'fall') {
    lumiTail(c, -1, 2.2, -3, 8, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, 3.4, -3, 6, LC.hairM, LC.hairL, LC.hairD);
    lumiLeg(c, -6, -12, -7, 0); lumiLeg(c, 3, -12, -7, 1);
    lumiBody(c, { armL: 2, armR: 2 });
    lumiHead(c, { dy: 0, eyes: 'open' });
    return;
  }
  if (pose === 'attack' || pose === 'attack1' || pose === 'attack2') {
    const lunge = pose === 'attack2' ? 2 : 1;
    lumiTail(c, -1, 1.0 + f, -1, 8, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, 2.2 + f, -1, 6, LC.hairM, LC.hairL, LC.hairD);
    lumiLeg(c, -5, -12, -7, 2); lumiLeg(c, 2, -12, -7, 1);
    lumiBody(c, { lean: lunge, skirtDx: lunge, armL: 1, armR: 2 });
    lumiHead(c, { dx: lunge, dy: 0, eyes: 'fierce' });
    // extended arm + wand
    R(c, 7 + lunge, -25, 5, 3, LC.dress);
    R(c, 12 + lunge, -25, 3, 3, LC.skin);
    R(c, 14 + lunge, -29, 2, 8, LC.gold);
    R(c, 13 + lunge, -31, 4, 4, LC.hairW);
    R(c, 14 + lunge, -30, 2, 2, LC.gold);
    return;
  }
  if (pose === 'air') {
    lumiTail(c, -1, 1.6, -2, 8, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, 2.8, -2, 6, LC.hairM, LC.hairL, LC.hairD);
    lumiLeg(c, -5, -11, -9, 3); lumiLeg(c, 3, -12, -8, 1);
    lumiBody(c, { lean: 1, armL: 1, armR: 1, skirtDx: 0 });
    lumiHead(c, { dx: 1, eyes: 'fierce' });
    R(c, 7, -22, 5, 3, LC.dress);
    R(c, 12, -18, 3, 3, LC.skin);
    R(c, 13, -24, 2, 8, LC.gold);
    R(c, 12, -27, 4, 4, LC.hairW);
    return;
  }
  if (pose === 'dodge') {
    lumiTail(c, -1, 2.4, 4, 7, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, 3.2, 4, 5, LC.hairM, LC.hairL, LC.hairD);
    lumiLeg(c, -3, -11, -10, 3); lumiLeg(c, 1, -11, -10, 3);
    lumiBody(c, { bob: 2, armL: 1, armR: 1 });
    lumiHead(c, { dy: 2, eyes: 'closed' });
    return;
  }
  if (pose === 'hurt') {
    lumiTail(c, -1, 3.4, 2, 8, LC.hairM, LC.hairL, LC.hairD);
    lumiTail(c, 1, 4.2, 2, 6, LC.hairM, LC.hairL, LC.hairD);
    lumiLeg(c, -6, -12, -7, 2); lumiLeg(c, 3, -12, -7, 1);
    lumiBody(c, { lean: -2, armL: 2, armR: 2 });
    lumiHead(c, { dx: -2, dy: 1, eyes: 'hurt' });
    return;
  }
  if (pose === 'burst') {
    lumiTail(c, -1, 0.2, 5, 8, LC.hairL, LC.hairW, LC.hairD);
    lumiTail(c, 1, 0.6, 5, 6, LC.hairL, LC.hairW, LC.hairD);
    lumiLeg(c, -5, -12, -7, 0); lumiLeg(c, 2, -12, -7, 0);
    lumiBody(c, { armL: 3, armR: 3 });
    lumiHead(c, { dy: -1, eyes: 'happy' });
    R(c, -12, -34, 2, 8, LC.hairL); R(c, -13, -35, 4, 4, LC.hairW); R(c, -12, -32, 2, 2, LC.gold);
    R(c, 10, -34, 2, 8, LC.hairL); R(c, 9, -35, 4, 4, LC.hairW); R(c, 10, -32, 2, 2, LC.gold);
    return;
  }
  if (pose === 'happy') {
    lumiTail(c, -1, 0.4, 3, 8);
    lumiTail(c, 1, 1.0, 3, 6);
    lumiLeg(c, -5, -12, -7, 0); lumiLeg(c, 2, -12, -7, 0);
    lumiBody(c, { bob: 0, armL: 1, armR: 2 });
    lumiHead(c, { eyes: 'happy' });
    return;
  }
}

function lumiSlide(c, f) {
  const ph = f * 0.8;
  // trailing twin tails
  for (let i = 0; i < 7; i++) {
    const xx = -8 - i * 2.6;
    const yy = -21 + Math.sin(i * 0.8 + ph) * 1.5 - i * 0.3;
    R(c, xx, yy, 4, 4, i >= 5 ? LC.hairD : (i % 2 ? LC.hairL : LC.hairM));
  }
  // extended legs forward
  R(c, 2, -9, 7, 4, LC.skin);
  R(c, 8, -10, 7, 6, LC.boot);
  R(c, 13, -10, 3, 2, LC.hairL);
  R(c, 8, -5, 7, 1, LC.bootD);
  R(c, 0, -8, 7, 4, LC.skin);
  R(c, 5, -7, 7, 5, LC.boot);
  R(c, 5, -3, 7, 1, LC.bootD);
  // skirt
  R(c, -9, -15, 18, 3, LC.blue);
  R(c, -7, -18, 15, 3, LC.dress);
  R(c, -9, -12, 18, 1, LC.gold);
  R(c, -10, -11, 14, 2, LC.dressS);
  // torso leaning back
  R(c, -8, -24, 10, 7, LC.dress);
  R(c, -8, -24, 10, 2, LC.navy);
  R(c, -5, -22, 2, 3, LC.red);
  // arm back on ground
  R(c, -11, -19, 5, 3, LC.dress);
  R(c, -13, -17, 3, 3, LC.skin);
  // head
  R(c, -6, -37, 14, 11, LC.skin);
  R(c, -7, -40, 15, 4, LC.hairL);
  R(c, -7, -36, 2, 8, LC.hairM);
  R(c, 6, -36, 2, 7, LC.hairL);
  R(c, -4, -36, 2, 3, LC.hairL);
  R(c, 0, -36, 2, 3, LC.hairL);
  R(c, 4, -36, 2, 2, LC.hairL);
  R(c, 1, -33, 3, 4, LC.eye); R(c, 4, -33, 3, 4, LC.eye);
  R(c, 1, -30, 3, 1, LC.eyeL); R(c, 4, -30, 3, 1, LC.eyeL);
  R(c, 1, -33, 1, 1, LC.hairW); R(c, 4, -33, 1, 1, LC.hairW);
  R(c, 6, -30, 2, 1, LC.blush);
  R(c, 4, -29, 2, 1, LC.mouth);
  R(c, 4, -41, 1, 5, LC.gold); R(c, 2, -39, 5, 1, LC.gold);
}

export function getLumi(pose, frame = 0) {
  const isSheet = ['idle', 'run', 'jump', 'fall', 'attack', 'attack1', 'attack2', 'air', 'dodge', 'hurt', 'burst', 'happy'];
  const f = frame | 0;
  const key = 'lumi:' + pose + ':' + (pose === 'slide' ? f % 2 : pose === 'run' ? f % 4 : f % 2);
  return sprite(key, 64, 64, 26, 52, (c) => {
    if (pose === 'slide') lumiSlide(c, f % 2);
    else if (isSheet) lumiDraw(c, pose, pose === 'run' ? f % 4 : f % 2);
  });
}

// ============================================================ ESTELLE (BOSS)
function estelleHairBack(c, phase, lift, len = 9) {
  // long wavy hair mass behind body
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < len; i++) {
      const sway = Math.sin(i * 0.62 + phase + (side > 0 ? 1.4 : 0)) * 2.0 + i * 0.36;
      const xx = side * (11 + sway + i * 0.25);
      const yy = -44 + lift + i * 3.3;
      R(c, xx - 2, yy, 5, 4, i % 3 === 0 ? EC.hairL : (i % 3 === 1 ? EC.hairM : EC.hairD));
    }
  }
  R(c, -11, -47 + lift, 22, 8, EC.hairM);
  R(c, -9, -49 + lift, 18, 4, EC.hairL);
}

function estelleLegs(c, mode, bob = 0) {
  if (mode === 'stand') {
    R(c, -5, -14 + bob, 4, 8, EC.black);
    R(c, 1, -14 + bob, 4, 8, EC.black);
    R(c, -6, -6 + bob, 5, 6, EC.boot); R(c, -6, -1 + bob, 5, 1, EC.goldD); R(c, -5, -4 + bob, 2, 2, EC.gold);
    R(c, 1, -6 + bob, 5, 6, EC.boot); R(c, 1, -1 + bob, 5, 1, EC.goldD); R(c, 3, -4 + bob, 2, 2, EC.gold);
  } else if (mode === 'dangle') {
    R(c, -6, -14 + bob, 4, 7, EC.black);
    R(c, 2, -15 + bob, 4, 7, EC.black);
    R(c, -7, -8 + bob, 5, 5, EC.boot); R(c, -7, -4 + bob, 5, 1, EC.goldD);
    R(c, 1, -9 + bob, 5, 5, EC.boot); R(c, 1, -5 + bob, 5, 1, EC.goldD);
  } else if (mode === 'kneel') {
    R(c, -8, -8, 7, 4, EC.black);
    R(c, -11, -5, 6, 4, EC.boot); R(c, -11, -2, 6, 1, EC.goldD);
    R(c, 1, -11, 4, 7, EC.black);
    R(c, 0, -5, 6, 5, EC.boot); R(c, 0, -1, 6, 1, EC.goldD);
  }
}

function estelleSkirt(c, bob = 0, flare = 0) {
  const y = bob;
  R(c, -10 - flare, -11 + y, 20 + flare * 2, 3, EC.white);
  R(c, -11 - flare, -13 + y, 22 + flare * 2, 2, EC.wine);
  R(c, -9 - flare, -16 + y, 18 + flare * 2, 3, EC.wineD);
  R(c, -12 - flare, -10 + y, 3, 2, EC.whiteS);
  R(c, 9 + flare, -10 + y, 3, 2, EC.whiteS);
  R(c, -7 - flare, -19 + y, 14 + flare * 2, 3, EC.wine);
  R(c, -5, -25 + y, 10, 6, EC.wineD);
  R(c, -4, -21 + y, 8, 3, EC.wine);
  // gold trim + star
  R(c, -10 - flare, -13 + y, 20 + flare * 2, 1, EC.gold);
  R(c, -1, -17 + y, 2, 5, EC.gold); R(c, -2, -15 + y, 4, 1, EC.gold);
  R(c, 0, -15 + y, 1, 1, EC.hairW);
  // front vine
  R(c, -3, -13 + y, 1, 3, EC.goldD); R(c, 2, -13 + y, 1, 3, EC.goldD);
}

function estelleTorso(c, o) {
  const { bob = 0, armL = 0, armR = 0 } = o;
  const y = bob;
  R(c, -5, -32 + y, 10, 7, EC.wineD);
  R(c, -4, -32 + y, 8, 5, EC.wine);
  R(c, -5, -32 + y, 10, 1, EC.white);
  R(c, -1, -31 + y, 2, 3, EC.gold);
  R(c, 0, -30 + y, 1, 1, EC.hairW);
  R(c, -5, -27 + y, 10, 1, EC.gold);
  // arms: armL/armR: 0 down, 1 slightly out, 2 raised up, 3 spread
  const arms = [[-1, armL], [1, armR]];
  for (const [side, a] of arms) {
    const bx = side * 6;
    if (a === 0) {
      R(c, bx - 2, -31 + y, 4, 5, EC.wine); R(c, bx - 1, -26 + y, 3, 4, EC.skin); R(c, bx - 2, -26 + y, 4, 1, EC.white); R(c, bx - 1, -22 + y, 3, 2, EC.skin);
    } else if (a === 1) {
      R(c, bx + side * 1 - 2, -31 + y, 4, 4, EC.wine); R(c, bx + side * 3 - 1, -29 + y, 4, 3, EC.skin); R(c, bx + side * 5 - 1, -29 + y, 2, 3, EC.skin);
    } else if (a === 2) {
      R(c, bx + side * 2 - 2, -35 + y, 4, 5, EC.wine); R(c, bx + side * 3 - 1, -39 + y, 3, 5, EC.skin); R(c, bx + side * 3 - 2, -34 + y, 5, 1, EC.white); R(c, bx + side * 3 - 1, -42 + y, 3, 3, EC.skin);
    } else {
      R(c, bx + side * 3 - 2, -33 + y, 5, 3, EC.wine); R(c, bx + side * 7 - 1, -33 + y, 4, 3, EC.skin); R(c, bx + side * 10, -34 + y, 2, 4, EC.skin);
    }
  }
}

function estelleHead(c, o) {
  const { bob = 0, eyes = 'open', dx = 0 } = o;
  const y = bob, x = dx;
  R(c, -7 + x, -45 + y, 14, 12, EC.skin);
  R(c, -6 + x, -46 + y, 12, 1, EC.skin);
  R(c, -5 + x, -34 + y, 10, 1, EC.skinS);
  R(c, -7 + x, -38 + y, 1, 3, EC.skinS);
  // hair bangs & side locks
  R(c, -8 + x, -47 + y, 16, 3, EC.hairL);
  R(c, -9 + x, -45 + y, 2, 13, EC.hairL);
  R(c, 7 + x, -45 + y, 2, 15, EC.hairL);
  R(c, -9 + x, -34 + y, 2, 2, EC.hairM);
  R(c, 7 + x, -32 + y, 2, 2, EC.hairM);
  R(c, -8 + x, -44 + y, 3, 3, EC.hairL);
  R(c, -4 + x, -44 + y, 3, 2, EC.hairM);
  R(c, -1 + x, -44 + y, 2, 3, EC.hairL);
  R(c, 2 + x, -44 + y, 3, 2, EC.hairL);
  R(c, 5 + x, -44 + y, 3, 3, EC.hairL);
  R(c, -5 + x, -47 + y, 3, 1, EC.hairW);
  R(c, 2 + x, -47 + y, 2, 1, EC.hairW);
  R(c, -8 + x, -44 + y, 1, 3, EC.hairM);
  // eyes
  if (eyes === 'open' || eyes === 'cast') {
    R(c, -6 + x, -42 + y, 4, 5, EC.hairD);
    R(c, 2 + x, -42 + y, 4, 5, EC.hairD);
    R(c, -5 + x, -41 + y, 3, 4, EC.eye);
    R(c, 2 + x, -41 + y, 3, 4, EC.eye);
    R(c, -5 + x, -38 + y, 3, 1, EC.eyeL);
    R(c, 2 + x, -38 + y, 3, 1, EC.eyeL);
    R(c, -5 + x, -41 + y, 1, 1, EC.hairW);
    R(c, 2 + x, -41 + y, 1, 1, EC.hairW);
    if (eyes === 'cast') { R(c, -5 + x, -41 + y, 2, 2, EC.gold); R(c, 2 + x, -41 + y, 2, 2, EC.gold); }
  } else if (eyes === 'closed') {
    R(c, -5 + x, -39 + y, 3, 1, EC.hairD);
    R(c, 2 + x, -39 + y, 3, 1, EC.hairD);
  } else if (eyes === 'hurt') {
    R(c, -6 + x, -41 + y, 1, 1, EC.hairD); R(c, -5 + x, -40 + y, 2, 1, EC.hairD); R(c, -3 + x, -41 + y, 1, 1, EC.hairD);
    R(c, 2 + x, -41 + y, 1, 1, EC.hairD); R(c, 2 + x, -40 + y, 2, 1, EC.hairD); R(c, 4 + x, -41 + y, 1, 1, EC.hairD);
  }
  R(c, -7 + x, -38 + y, 2, 1, EC.blush);
  R(c, 5 + x, -38 + y, 2, 1, EC.blush);
  if (eyes === 'hurt' || eyes === 'closed') R(c, -1 + x, -36 + y, 2, 1, EC.mouth);
  else { R(c, -2 + x, -37 + y, 4, 1, EC.mouth); R(c, -1 + x, -36 + y, 2, 1, EC.mouth); }
}

function estelleHat(c, bob = 0, glow = 0) {
  // skewed tilted mini top hat with clock face
  const y = -47 + bob;
  for (let r = 0; r < 11; r++) {
    const shift = Math.round(r * 0.42);
    const col = r === 0 || r === 10 ? (r === 0 ? EC.hatL : EC.hat) : (r === 1 ? EC.gold : (r % 2 ? EC.hat : EC.hatL));
    R(c, -6 + shift, y - r, 12, 1, col);
  }
  R(c, -12, y, 24, 2, EC.hat);
  R(c, -12, y + 2, 24, 1, EC.goldD);
  R(c, -11, y, 3, 1, EC.hatL);
  R(c, 8, y, 3, 1, EC.hatL);
  // band
  R(c, -6, y - 3, 12, 1, EC.gold);
  // clock face emblem
  R(c, -1, y - 8, 6, 6, EC.gold);
  R(c, 0, y - 7, 4, 4, EC.white);
  R(c, 1, y - 7, 1, 3, EC.wineD);
  R(c, 2, y - 5, 2, 1, EC.wineD);
  R(c, 1, y - 9, 1, 1, EC.gold);
  // star charm
  R(c, 11, y - 4, 1, 5, EC.gold);
  R(c, 9, y - 2, 5, 1, EC.gold);
  if (glow > 0) { R(c, 9, y - 4, 5, 5, EC.gold); R(c, 11, y - 2, 1, 1, EC.hairW); }
}

function estelleDraw(c, pose, f) {
  const bob = f % 2;
  if (pose === 'idle') {
    estelleHairBack(c, f * 0.8, bob, 9);
    estelleLegs(c, 'stand', bob);
    estelleSkirt(c, bob, 0);
    estelleTorso(c, { bob, armL: 0, armR: 0 });
    estelleHead(c, { bob, eyes: (f % 4 === 3) ? 'closed' : 'open' });
    estelleHat(c, bob, 0);
    return;
  }
  if (pose === 'float') {
    estelleHairBack(c, 0.7 + f * 0.8, 2 + bob, 10);
    estelleLegs(c, 'dangle', 1 + bob);
    estelleSkirt(c, 2 + bob, 1);
    estelleTorso(c, { bob: 2 + bob, armL: 3, armR: 3 });
    estelleHead(c, { bob: 2 + bob, eyes: 'open' });
    estelleHat(c, 2 + bob, 1);
    return;
  }
  if (pose === 'cast') {
    estelleHairBack(c, 1.2 + f * 0.9, 1, 10);
    estelleLegs(c, 'dangle', 1);
    estelleSkirt(c, 1, 2);
    estelleTorso(c, { bob: 1, armL: 2, armR: 3 });
    estelleHead(c, { bob: 1, eyes: 'cast' });
    estelleHat(c, 1, 1);
    // orbiting magic orb above raised hand
    R(c, 13, -46, 4, 4, EC.gold); R(c, 14, -45, 2, 2, EC.hairW);
    R(c, 11, -48, 1, 8, EC.goldD);
    return;
  }
  if (pose === 'lunge') {
    estelleHairBack(c, 2.6 + f * 1.1, 0, 10);
    R(c, -7, -14, 4, 8, EC.black); R(c, -9, -6, 5, 6, EC.boot); R(c, -9, -1, 5, 1, EC.goldD);
    R(c, 4, -13, 4, 7, EC.black); R(c, 6, -7, 6, 5, EC.boot); R(c, 6, -3, 6, 1, EC.goldD);
    estelleSkirt(c, 0, 1);
    estelleTorso(c, { bob: 0, armL: 1, armR: 3 });
    estelleHead(c, { dx: 2, bob: 0, eyes: 'open' });
    estelleHat(c, 0, 1);
    R(c, 15, -30, 4, 4, EC.gold); R(c, 16, -29, 2, 2, EC.hairW);
    return;
  }
  if (pose === 'stagger' || pose === 'break') {
    estelleHairBack(c, 3.3 + f * 0.6, 3, 9);
    estelleLegs(c, 'kneel', 0);
    estelleSkirt(c, 3, 0);
    estelleTorso(c, { bob: 3, armL: 0, armR: 0 });
    estelleHead(c, { bob: 4, dx: 1, eyes: 'hurt' });
    estelleHat(c, 4, 0);
    if (pose === 'break') { R(c, -14, -44, 2, 2, EC.gold); R(c, 13, -40, 2, 2, EC.gold); R(c, -10, -52, 2, 2, EC.gold); }
    return;
  }
  if (pose === 'hurt') {
    estelleHairBack(c, 4.0, 2, 9);
    estelleLegs(c, 'stand', 0);
    estelleSkirt(c, 0, 1);
    estelleTorso(c, { bob: 0, armL: 2, armR: 2 });
    estelleHead(c, { dx: -2, bob: 1, eyes: 'hurt' });
    estelleHat(c, 1, 0);
    return;
  }
  if (pose === 'lastspell') {
    estelleHairBack(c, 0.4 + f * 1.2, 3, 11);
    estelleLegs(c, 'dangle', 2);
    estelleSkirt(c, 2, 3);
    estelleTorso(c, { bob: 2, armL: 3, armR: 3 });
    estelleHead(c, { bob: 2, eyes: 'cast' });
    estelleHat(c, 2, 1);
    // halo clock ring behind
    R(c, -22, -44, 3, 16, EC.gold); R(c, 19, -44, 3, 16, EC.gold);
    R(c, -20, -49, 40, 3, EC.gold); R(c, -20, -27, 40, 3, EC.gold);
    R(c, -24, -38, 4, 4, EC.hairW); R(c, 20, -38, 4, 4, EC.hairW);
    R(c, -2, -54, 4, 4, EC.hairW); R(c, 10, -22, 4, 4, EC.hairW);
    return;
  }
  if (pose === 'win') {
    estelleHairBack(c, 1.0, 1, 9);
    estelleLegs(c, 'stand', 0);
    estelleSkirt(c, 0, 0);
    estelleTorso(c, { bob: 0, armL: 0, armR: 0 });
    estelleHead(c, { bob: 0, eyes: 'closed' });
    estelleHat(c, 0, 0);
    return;
  }
}

export function getEstelle(pose, frame = 0) {
  const f = frame | 0;
  const key = 'est:' + pose + ':' + (f % 2);
  return sprite(key, 80, 88, 36, 76, (c) => estelleDraw(c, pose, f % 2));
}

export function drawCharacter(ctx, sp, x, y, flip = 1, alpha = 1) {
  drawSprite(ctx, sp, x, y, flip, alpha);
}

export function getTinted(sp, color) {
  const key = 'tint:' + color + ':' + sp.w + 'x' + sp.h + ':' + sp.cv.__id;
  if (!sp.cv.__id) sp.cv.__id = Math.random().toString(36).slice(2);
  const k = 'tint:' + color + ':' + sp.cv.__id;
  if (cache.has(k)) return cache.get(k);
  const cv = document.createElement('canvas');
  cv.width = sp.w; cv.height = sp.h;
  const c = cv.getContext('2d');
  c.drawImage(sp.cv, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, sp.w, sp.h);
  const out = { cv, ax: sp.ax, ay: sp.ay, w: sp.w, h: sp.h };
  cache.set(k, out);
  return out;
}