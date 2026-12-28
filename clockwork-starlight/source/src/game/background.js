import { VIEW_W, VIEW_H, ARENA_W, GROUND_Y } from './constants.js';
import { TAU, clamp, lerp, mulberry32, hexToRgb, rgbToStr } from '../core/math.js';

const PALETTES = {
  0: { // starry twilight (title / phase 1)
    skyTop: [24, 18, 66], skyMid: [72, 40, 118], skyBot: [178, 88, 142],
    far: [40, 27, 88], far2: [56, 37, 108], mid: [60, 40, 116], midD: [34, 23, 76],
    gTop: [132, 114, 196], gBody: [78, 64, 132], gDeep: [42, 32, 84],
    accent: [255, 214, 96], glow: [255, 160, 214], star: [255, 246, 232], haze: [255, 196, 220],
  },
  1: { // crimson dusk (phase 2)
    skyTop: [38, 12, 56], skyMid: [112, 28, 78], skyBot: [222, 92, 118],
    far: [58, 20, 68], far2: [84, 30, 88], mid: [92, 34, 92], midD: [50, 18, 58],
    gTop: [190, 118, 156], gBody: [110, 62, 106], gDeep: [58, 28, 62],
    accent: [255, 176, 80], glow: [255, 110, 160], star: [255, 236, 226], haze: [255, 140, 150],
  },
  2: { // astral eclipse (last spell)
    skyTop: [6, 6, 34], skyMid: [24, 18, 86], skyBot: [84, 44, 160],
    far: [16, 14, 58], far2: [30, 24, 92], mid: [36, 30, 108], midD: [16, 14, 62],
    gTop: [136, 132, 226], gBody: [66, 62, 148], gDeep: [28, 26, 82],
    accent: [255, 222, 120], glow: [170, 140, 255], star: [255, 250, 240], haze: [140, 120, 255],
  },
  3: { // golden starlight finale
    skyTop: [36, 26, 82], skyMid: [128, 76, 148], skyBot: [255, 208, 140],
    far: [64, 42, 108], far2: [92, 58, 126], mid: [108, 68, 138], midD: [56, 36, 90],
    gTop: [214, 184, 236], gBody: [128, 104, 176], gDeep: [66, 52, 110],
    accent: [255, 232, 150], glow: [255, 224, 170], star: [255, 252, 244], haze: [255, 214, 160],
  },
};

function mixPal(a, b, t) {
  const out = {};
  for (const k of Object.keys(a)) {
    const A = a[k], B = b[k];
    out[k] = [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
  }
  return out;
}
const css = (rgb, a = 1) => rgbToStr(rgb[0], rgb[1], rgb[2], a);
const dark = (rgb, f) => [rgb[0] * f, rgb[1] * f, rgb[2] * f];

const gearCache = new Map();
function gearSprite(r, teeth, hole, col, colD, colL) {
  const key = [r, teeth, hole, col, colD, colL].join('|');
  if (gearCache.has(key)) return gearCache.get(key);
  const s = Math.ceil(r * 2 + 10);
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const c = cv.getContext('2d');
  c.translate(s / 2, s / 2);
  const outer = r, inner = r * 0.82, th = (Math.PI * 2) / teeth;
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = i * th;
    const pts = [
      [a, inner], [a + th * 0.14, outer], [a + th * 0.44, outer], [a + th * 0.58, inner],
    ];
    for (const [ang, rad] of pts) {
      const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad;
      if (i === 0 && ang === a) c.moveTo(x, y); else c.lineTo(x, y);
    }
  }
  c.closePath();
  c.fill();
  c.fillStyle = colD;
  c.beginPath(); c.arc(0, 0, inner * 0.62, 0, TAU); c.fill();
  c.fillStyle = col;
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + 0.3;
    c.fillRect(Math.cos(a) * inner * 0.48 - 2.5, Math.sin(a) * inner * 0.48 - 1.2, 6, 3);
  }
  c.fillStyle = colL;
  c.beginPath(); c.arc(0, 0, hole, 0, TAU); c.fill();
  c.fillStyle = colD;
  c.beginPath(); c.arc(0, 0, hole * 0.55, 0, TAU); c.fill();
  gearCache.set(key, cv);
  return cv;
}

export class Background {
  constructor() {
    const rnd = mulberry32(77123);
    this.stars = [];
    for (let i = 0; i < 190; i++) {
      this.stars.push({ x: rnd() * VIEW_W, y: rnd() * 240, s: rnd() < 0.2 ? 2 : 1, ph: rnd() * TAU, sp: 0.6 + rnd() * 2.2, big: rnd() < 0.1 });
    }
    this.mood = 2.2;
    this.moodTarget = 0;
    this.t = 0;
    this.gearAngles = [0, 0, 0, 0, 0, 0, 0];
    this.shooting = { t: 2.5, x: 0, y: 0, vx: 0, vy: 0 };
    this.finale = 0;
    this.flashClock = 0;
    this.motes = [];
    for (let i = 0; i < 34; i++) {
      this.motes.push({ x: rnd() * 760, y: rnd() * 360, sp: 4 + rnd() * 12, ph: rnd() * TAU, s: rnd() < 0.3 ? 2 : 1, layer: rnd() < 0.5 ? 0.6 : 1.25 });
    }
    this.spires = [];
    for (let i = 0; i < 16; i++) {
      this.spires.push({ x: i * 68 + rnd() * 24, w: 14 + rnd() * 22, h: 70 + rnd() * 95, roof: 20 + rnd() * 34, clock: rnd() < 0.25, win: rnd() });
    }
    this.midGears = [
      { x: 96, y: 72, r: 58, teeth: 14, sp: 0.22 },
      { x: 214, y: 156, r: 36, teeth: 10, sp: -0.36 },
      { x: 372, y: 42, r: 44, teeth: 12, sp: 0.3 },
      { x: 668, y: 58, r: 70, teeth: 16, sp: -0.2 },
      { x: 812, y: 148, r: 46, teeth: 12, sp: 0.32 },
      { x: 944, y: 64, r: 54, teeth: 14, sp: -0.24 },
    ];
  }

  setMood(m, instant = false) {
    this.moodTarget = m;
    if (instant) this.mood = m;
  }

  update(dt) {
    this.t += dt;
    this.mood += (this.moodTarget - this.mood) * (1 - Math.exp(-dt * 1.6));
    const speed = 1 + clamp(this.mood, 0, 3) * 0.35;
    for (let i = 0; i < this.midGears.length; i++) this.gearAngles[i] += this.midGears[i].sp * dt * speed;
    this.shooting.t -= dt;
    if (this.shooting.t <= 0) {
      this.shooting.t = 2.8 + Math.random() * 4.5;
      this.shooting.x = 80 + Math.random() * 480;
      this.shooting.y = 10 + Math.random() * 100;
      const a = 0.5 + Math.random() * 0.4;
      this.shooting.vx = Math.cos(a) * 320; this.shooting.vy = Math.sin(a) * 320;
      this.shooting.life = 0.7;
    }
    if (this.shooting.life > 0) {
      this.shooting.life -= dt;
      this.shooting.x += this.shooting.vx * dt;
      this.shooting.y += this.shooting.vy * dt;
    }
    this.finale = Math.max(0, this.finale - dt * 0.35);
    this.flashClock = Math.max(0, this.flashClock - dt * 1.2);
  }

  palette() {
    const m = clamp(this.mood, 0, 3);
    const i0 = Math.floor(m), i1 = Math.min(3, i0 + 1);
    return mixPal(PALETTES[i0], PALETTES[i1], m - i0);
  }

  // ---------------- sky ----------------
  drawSky(ctx, cam, opts = {}) {
    const P = this.palette();
    const t = this.t;
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, css(P.skyTop));
    g.addColorStop(0.52, css(P.skyMid));
    g.addColorStop(0.86, css(P.skyBot));
    g.addColorStop(1, css(mixPal(P, PALETTES[3], 0.15).skyBot));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (this.finale > 0.01) {
      ctx.fillStyle = css([255, 236, 190], this.finale * 0.35);
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // nebula bands
    const nebAlpha = 0.1 + clamp(this.mood, 0, 2) * 0.04;
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 190 - cam.cx * 0.05 + t * (3 + i)) % (VIEW_W + 260)) - 130;
      const cy = 60 + i * 34;
      const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 150);
      rg.addColorStop(0, css(P.haze, nebAlpha * 1.3));
      rg.addColorStop(1, css(P.haze, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(cx - 150, cy - 150, 300, 300);
    }
    ctx.restore();
    // stars
    for (const s of this.stars) {
      const tw = 0.45 + 0.55 * Math.sin(t * s.sp + s.ph);
      const sx = (s.x - cam.cx * 0.03 + VIEW_W) % VIEW_W;
      ctx.fillStyle = css(P.star, 0.35 + tw * 0.65);
      const sz = s.big && tw > 0.7 ? 2 : s.s;
      ctx.fillRect(Math.round(sx), Math.round(s.y), sz, sz);
      if (s.big && tw > 0.86) {
        ctx.fillRect(Math.round(sx) - 2, Math.round(s.y) + 0, 6, 1);
        ctx.fillRect(Math.round(sx) + 0, Math.round(s.y) - 2, 1, 6);
      }
    }
    // shooting star
    if (this.shooting.life > 0) {
      const s = this.shooting;
      ctx.strokeStyle = css(P.star, clamp(s.life * 1.6, 0, 0.9));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.11, s.y - s.vy * 0.11);
      ctx.stroke();
    }
    // giant astral clock (appears from phase 2, dominant in last spell)
    const clkA = clamp((this.mood - 0.55) / 1.0, 0, 1) * 0.9 + this.flashClock * 0.2;
    const cx = VIEW_W / 2 - (cam.cx - VIEW_W / 2) * 0.12, cy = 112;
    if (clkA > 0.02) this.drawAstralClock(ctx, cx, cy, 118, clkA, P, false);
    // moon (fades out as the clock takes over)
    const moonA = clamp(1 - (this.mood - 0.3) * 0.85, 0, 1) * (opts.moonA ?? 1);
    if (moonA > 0.01) this.drawMoon(ctx, 506 - (cam.cx - VIEW_W / 2) * 0.06, 78, 34, moonA, P);
    // horizon haze
    const hz = ctx.createLinearGradient(0, 170, 0, 300);
    hz.addColorStop(0, css(P.haze, 0));
    hz.addColorStop(1, css(P.haze, 0.28));
    ctx.fillStyle = hz;
    ctx.fillRect(0, 170, VIEW_W, 130);
  }

  drawMoon(ctx, x, y, r, a, P) {
    ctx.save();
    ctx.globalAlpha = a;
    const halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.6);
    halo.addColorStop(0, 'rgba(255,244,220,0.42)');
    halo.addColorStop(0.5, 'rgba(255,220,190,0.14)');
    halo.addColorStop(1, 'rgba(255,220,190,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f3ddc0';
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.2, r * 0.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.28, r * 0.15, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.12, y - r * 0.42, r * 0.1, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.25, r * 0.52, Math.PI * 0.9, Math.PI * 1.6); ctx.arc(x, y, r * 1.02, Math.PI * 1.5, Math.PI * 1.82, true); ctx.fill();
    ctx.restore();
  }

  drawAstralClock(ctx, cx, cy, R, alpha, P, solid) {
    const t = this.t;
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 1.9);
    halo.addColorStop(0, css(P.glow, 0.32));
    halo.addColorStop(1, css(P.glow, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(-R * 1.9, -R * 1.9, R * 3.8, R * 3.8);
    ctx.globalCompositeOperation = 'source-over';
    // outer rings
    ctx.strokeStyle = css(P.accent, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = css(P.star, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.86, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R * 1.1, 0, TAU); ctx.stroke();
    // hour ticks (12 big, 60 small)
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU - Math.PI / 2;
      const big = i % 5 === 0;
      const r0 = R * (big ? 0.84 : 0.9), r1 = R * 0.96;
      ctx.strokeStyle = big ? css(P.accent, 0.95) : css(P.star, 0.4);
      ctx.lineWidth = big ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    // zodiac inner ring (rotates)
    ctx.save();
    ctx.rotate(t * 0.12);
    ctx.strokeStyle = css(P.accent, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.66, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.fillStyle = css(P.glow, 0.8);
      const rr = R * 0.58;
      ctx.fillRect(Math.round(Math.cos(a) * rr) - 1, Math.round(Math.sin(a) * rr) - 1, 3, 3);
      ctx.fillRect(Math.round(Math.cos(a) * rr) - 3, Math.round(Math.sin(a) * rr) - 3, 7, 1);
      ctx.fillRect(Math.round(Math.cos(a) * rr) - 3, Math.round(Math.sin(a) * rr) - 3, 1, 7);
    }
    ctx.restore();
    // hands
    const minA = t * 0.55 - Math.PI / 2;
    const hrA = t * 0.046 - Math.PI / 2;
    ctx.strokeStyle = css(P.star, 0.8);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(hrA) * R * 0.46, Math.sin(hrA) * R * 0.46); ctx.stroke();
    ctx.strokeStyle = css(P.accent, 0.95);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(minA) * R * 0.74, Math.sin(minA) * R * 0.74); ctx.stroke();
    ctx.fillStyle = css(P.accent, 1);
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = css(P.star, 1);
    ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill();
    if (this.mood > 1.4) {
      // star ring sparks
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const a = t * 0.3 + i * TAU / 8;
        const rr = R * 1.02;
        ctx.fillStyle = css(P.star, 0.55 + 0.4 * Math.sin(t * 3 + i));
        const x = Math.round(Math.cos(a) * rr), y = Math.round(Math.sin(a) * rr);
        ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x, y - 3, 1, 7);
      }
    }
    ctx.restore();
  }

  // ---------------- far skyline ----------------
  drawFar(ctx, cam) {
    const P = this.palette();
    const ox = (cam.cx - VIEW_W / 2) * 0.16;
    const baseY = GROUND_Y - 10;
    const wrap = 1088;
    for (let rep = -1; rep <= 1; rep++) {
      for (let i = 0; i < this.spires.length; i++) {
        const s = this.spires[i];
        const x = Math.round(s.x - ox + rep * wrap);
        if (x < -80 || x > VIEW_W + 80) continue;
        const top = baseY - s.h;
        ctx.fillStyle = css(P.far);
        ctx.fillRect(x, top, s.w, s.h);
        ctx.beginPath();
        ctx.moveTo(x - 3, top);
        ctx.lineTo(x + s.w / 2, top - s.roof);
        ctx.lineTo(x + s.w + 3, top);
        ctx.closePath();
        ctx.fill();
        if (i % 3 === 0) {
          ctx.fillRect(x + s.w * 0.3, top - s.roof * 0.8, 4, s.roof * 0.9);
        }
        // lit windows
        ctx.fillStyle = css(P.accent, 0.35 + 0.25 * Math.sin(this.t * 1.4 + s.win * 9));
        for (let k = 0; k < 3; k++) {
          if ((i + k) % 2 === 0) ctx.fillRect(x + 5 + (k % 2) * 9, top + 14 + k * 16, 3, 5);
        }
        if (s.clock) {
          ctx.fillStyle = css(P.glow, 0.85);
          ctx.beginPath(); ctx.arc(x + s.w / 2, top + 22, 7, 0, TAU); ctx.fill();
          ctx.fillStyle = css(P.far);
          ctx.fillRect(x + s.w / 2 - 1, top + 17, 2, 6);
          ctx.fillRect(x + s.w / 2, top + 21, 4, 1);
        }
      }
      // floating cog-towers
      for (let i = 0; i < 3; i++) {
        const x = Math.round(i * 360 + 140 - ox * 1.2 + rep * wrap);
        const y = 128 + i * 26 + Math.sin(this.t * 0.7 + i) * 4;
        const gs = gearSprite(26 + i * 6, 10 + i * 2, 8, css(dark(P.far2, 1.05)), css(dark(P.far2, 0.75)), css(P.far2));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(this.t * (0.14 + i * 0.05) * (i % 2 ? -1 : 1));
        ctx.drawImage(gs, -gs.width / 2, -gs.height / 2);
        ctx.restore();
        ctx.fillStyle = css(P.far2, 0.9);
        ctx.fillRect(x - 20, y + 26, 40, 9);
      }
    }
  }

  // ---------------- mid gears & horizon wall ----------------
  drawMid(ctx, cam) {
    const P = this.palette();
    const ox = (cam.cx - VIEW_W / 2) * 0.42;
    const wrap = 1120;
    // giant gears
    for (let i = 0; i < this.midGears.length; i++) {
      const g = this.midGears[i];
      for (let rep = -1; rep <= 1; rep++) {
        const x = Math.round(g.x - ox + rep * wrap);
        if (x < -120 || x > VIEW_W + 120) continue;
        const gs = gearSprite(g.r, g.teeth, Math.round(g.r * 0.2), css(dark(P.mid, 1.0), 0.85), css(P.midD, 0.9), css(P.midD, 0.95));
        ctx.save();
        ctx.translate(x, Math.round(g.y));
        ctx.rotate(this.gearAngles[i]);
        ctx.drawImage(gs, -gs.width / 2, -gs.height / 2);
        ctx.restore();
      }
    }
    // distant hills glow silhouette
    ctx.fillStyle = css(dark(P.far2, 0.92), 0.85);
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= VIEW_W; x += 32) {
      const wx = x + ox;
      const y = GROUND_Y - 52 - Math.sin(wx * 0.012) * 16 - Math.sin(wx * 0.031) * 9;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  // ---------------- near stage: giant clock wall, arches, lanterns (drawn in world space, parallax 0.82) ----------------
  drawStage(ctx, cam) {
    const P = this.palette();
    const par = 0.82;
    const ox = (cam.cx - VIEW_W / 2) * par;
    const baseY = GROUND_Y;
    const wallTop = 214;
    const colSpacing = 168;
    const startCol = Math.floor((ox - 100) / colSpacing);
    const endCol = Math.ceil((ox + VIEW_W + 100) / colSpacing);
    // wall base
    ctx.fillStyle = css(P.midD, 0.88);
    ctx.fillRect(0, wallTop + 36, VIEW_W, baseY - wallTop - 36);
    ctx.fillStyle = css(P.mid, 0.5);
    ctx.fillRect(0, baseY - 26, VIEW_W, 6);
    // arches & columns
    for (let i = startCol; i <= endCol; i++) {
      const x = Math.round(i * colSpacing - ox);
      // column
      const cw = 26;
      const grad = ctx.createLinearGradient(x, 0, x + cw, 0);
      grad.addColorStop(0, css(P.midD, 0.95));
      grad.addColorStop(0.45, css(P.mid, 0.95));
      grad.addColorStop(1, css(dark(P.midD, 0.8), 0.95));
      ctx.fillStyle = grad;
      ctx.fillRect(x - cw / 2, wallTop + 8, cw, baseY - wallTop - 8);
      ctx.fillStyle = css(P.accent, 0.55);
      ctx.fillRect(x - cw / 2 - 3, wallTop + 4, cw + 6, 5);
      ctx.fillRect(x - cw / 2 - 4, baseY - 8, cw + 8, 6);
      ctx.fillStyle = css(P.midD, 0.7);
      ctx.fillRect(x - 2, wallTop + 16, 4, baseY - wallTop - 30);
      // arch to next column
      const nx = x + colSpacing;
      ctx.strokeStyle = css(P.mid, 0.95);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(x + colSpacing / 2, wallTop + 26, colSpacing / 2 - 4, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = css(P.accent, 0.4);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + colSpacing / 2, wallTop + 26, colSpacing / 2 - 9, Math.PI, 0);
      ctx.stroke();
      // hanging lantern between columns
      const lx = x + colSpacing / 2, ly = wallTop + 40 + Math.sin(this.t * 1.2 + i) * 3;
      ctx.strokeStyle = css(P.accent, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lx, wallTop + 12); ctx.lineTo(lx, ly); ctx.stroke();
      const lg = ctx.createRadialGradient(lx, ly + 4, 1, lx, ly + 4, 26);
      lg.addColorStop(0, css(P.accent, 0.75));
      lg.addColorStop(0.4, css(P.glow, 0.28));
      lg.addColorStop(1, css(P.glow, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = lg;
      ctx.fillRect(lx - 26, ly - 22, 52, 52);
      ctx.restore();
      ctx.fillStyle = css(P.accent, 0.95);
      ctx.fillRect(lx - 2, ly, 4, 7);
      ctx.fillStyle = '#fff6e8';
      ctx.fillRect(lx - 1, ly + 2, 2, 3);
    }
    // balustrade rail along the horizon
    ctx.fillStyle = css(P.midD, 0.95);
    ctx.fillRect(0, baseY - 34, VIEW_W, 5);
    for (let x = -Math.round(ox % 16); x < VIEW_W; x += 16) {
      ctx.fillStyle = css(P.mid, 0.85);
      ctx.fillRect(x, baseY - 29, 5, 22);
    }
    ctx.fillStyle = css(P.midD, 0.95);
    ctx.fillRect(0, baseY - 10, VIEW_W, 10);
    // side arcades / clock pillars at arena ends
    for (let rep = -1; rep <= 1; rep += 2) {
      const px = (rep < 0 ? -6 : ARENA_W + 6) - ox;
      if (px < -70 || px > VIEW_W + 70) continue;
      const grad = ctx.createLinearGradient(0, 120, 0, baseY);
      grad.addColorStop(0, css(P.mid));
      grad.addColorStop(1, css(P.midD));
      ctx.fillStyle = grad;
      ctx.fillRect(px - 24, 96, 48, baseY - 96);
      ctx.fillStyle = css(P.accent, 0.7);
      ctx.fillRect(px - 30, 100, 60, 6);
      ctx.fillRect(px - 30, 124, 60, 4);
      ctx.fillRect(px - 28, baseY - 14, 56, 10);
      // pillar clock
      ctx.fillStyle = css(P.accent, 0.85);
      ctx.beginPath(); ctx.arc(px, 164, 16, 0, TAU); ctx.fill();
      ctx.fillStyle = css(P.midD);
      ctx.beginPath(); ctx.arc(px, 164, 12, 0, TAU); ctx.fill();
      ctx.strokeStyle = css(P.accent, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, 164); ctx.lineTo(px, 156); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, 164); ctx.lineTo(px + 6, 166); ctx.stroke();
      ctx.fillStyle = css(P.glow, 0.85);
      ctx.fillRect(px - 3, 136, 6, 6);
    }
  }

  // ---------------- ground (world space) ----------------
  drawGround(ctx, cam) {
    const P = this.palette();
    const y = GROUND_Y;
    const x0 = cam.cx - VIEW_W / 2 - 20, x1 = cam.cx + VIEW_W / 2 + 20;
    // body
    const g = ctx.createLinearGradient(0, y, 0, VIEW_H);
    g.addColorStop(0, css(P.gBody));
    g.addColorStop(1, css(P.gDeep));
    ctx.fillStyle = g;
    ctx.fillRect(x0, y, x1 - x0, VIEW_H - y);
    // top slab + gold inlay
    ctx.fillStyle = css(P.gTop);
    ctx.fillRect(x0, y, x1 - x0, 5);
    ctx.fillStyle = css(P.accent, 0.85);
    ctx.fillRect(x0, y + 5, x1 - x0, 1);
    // tile lines
    const tile = 44;
    ctx.fillStyle = css(P.gDeep, 0.55);
    for (let row = 0; row < 4; row++) {
      const yy = y + 12 + row * 12;
      ctx.fillRect(x0, yy, x1 - x0, 1);
    }
    const off = Math.floor(x0 / tile) * tile;
    for (let tx = off; tx < x1 + tile; tx += tile) {
      for (let row = 0; row < 4; row++) {
        const sx = tx + (row % 2) * (tile / 2);
        const yy = y + 6 + row * 12;
        ctx.fillRect(sx, yy, 1, 12);
      }
    }
    // highlight tiles
    for (let tx = off; tx < x1 + tile; tx += tile) {
      const sx = tx + 10;
      ctx.fillStyle = css(P.gTop, 0.22);
      ctx.fillRect(sx, y + 8, 12, 2);
      ctx.fillStyle = css(P.gDeep, 0.35);
      ctx.fillRect(sx + 22, y + 21, 16, 2);
    }
    // center star-clock emblem inlay
    const ex = ARENA_W / 2;
    ctx.save();
    ctx.translate(Math.round(ex), y + 34);
    ctx.strokeStyle = css(P.accent, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = css(P.accent, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 54, 10, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = css(P.accent, 0.65);
    ctx.fillRect(-2, -12, 4, 24);
    ctx.fillRect(-12, -2, 24, 4);
    ctx.restore();
    // pulsing edge glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 + 0.1 * Math.sin(this.t * 2.2);
    ctx.fillStyle = css(P.glow);
    ctx.fillRect(x0, y - 1, x1 - x0, 2);
    ctx.restore();
    // side pillars base world space
    for (const px of [-4, ARENA_W + 4]) {
      ctx.fillStyle = css(P.midD);
      ctx.fillRect(px - 28, y - 6, 56, 12);
      ctx.fillStyle = css(P.accent, 0.6);
      ctx.fillRect(px - 28, y - 6, 56, 2);
    }
  }

  drawMotes(ctx, cam, front = false) {
    const P = this.palette();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      const isFront = m.layer > 1;
      if (isFront !== front) continue;
      const wrapW = VIEW_W + 120;
      const x = ((m.x - this.t * m.sp - cam.cx * m.layer * 0.5) % wrapW + wrapW) % wrapW - 60;
      const y = ((m.y - this.t * m.sp * 0.45) % 400 + 400) % 400 - 20;
      const a = 0.25 + 0.35 * Math.sin(this.t * 1.8 + m.ph);
      ctx.fillStyle = css(isFront ? P.glow : P.star, Math.max(0, a) * (isFront ? 0.8 : 0.6));
      const s = m.s * (isFront ? 2 : 1);
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
    ctx.restore();
  }
}