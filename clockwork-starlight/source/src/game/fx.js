import { TAU, clamp, hexToRgb, lerp } from '../core/math.js';
import { getTinted } from './sprites.js';

const glowCache = new Map();
export function glowSprite(color, size = 32) {
  const key = color + ':' + size;
  if (glowCache.has(key)) return glowCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const [r, g, b] = hexToRgb(color);
  const grd = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, `rgba(255,255,255,0.95)`);
  grd.addColorStop(0.25, `rgba(${r},${g},${b},0.75)`);
  grd.addColorStop(0.6, `rgba(${r},${g},${b},0.28)`);
  grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
  c.fillStyle = grd;
  c.fillRect(0, 0, size, size);
  glowCache.set(key, cv);
  return cv;
}

export function drawGlow(ctx, color, x, y, scale = 1, alpha = 1) {
  const g = glowSprite(color, 32);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= alpha;
  ctx.drawImage(g, Math.round(x - 16 * scale), Math.round(y - 16 * scale), Math.round(32 * scale), Math.round(32 * scale));
  ctx.restore();
}

export class Fx {
  constructor() {
    this.parts = [];
    this.texts = [];
    this.rings = [];
    this.slashes = [];
    this.warns = [];
    this.after = [];
    this.flash = 0;
    this.flashColor = '#ffffff';
    this.shakeX = 0;
    this.shakeY = 0;
    this.trauma = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.slowmoScale = 1;
    this.speedlines = 0;
  }

  // ---------- particles ----------
  spawn(o) {
    if (this.parts.length > 900) this.parts.shift();
    this.parts.push({
      x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, life: o.life || 0.5, max: o.life || 0.5,
      size: o.size || 2, color: o.color || '#fff', grav: o.grav || 0, drag: o.drag ?? 0.9,
      add: o.add !== false, kind: o.kind || 0, rot: o.rot || Math.random() * TAU, vr: o.vr || 0,
      tx: o.tx, ty: o.ty, ease: o.ease || 0, stretch: o.stretch || 1,
    });
  }

  burst(x, y, n, o = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU;
    const s0 = o.s0 ?? 40, s1 = o.s1 ?? 160;
    const cols = o.colors || ['#fff6e8', '#ffd75e'];
    for (let i = 0; i < n; i++) {
      const a = a0 + Math.random() * (a1 - a0);
      const sp = s0 + Math.random() * (s1 - s0);
      this.spawn({
        x: x + (Math.random() - 0.5) * (o.jitter || 4), y: y + (Math.random() - 0.5) * (o.jitter || 4),
        vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
        life: (o.life || 0.5) * (0.6 + Math.random() * 0.8), size: (o.size || 2) * (0.6 + Math.random() * 0.9),
        color: cols[(Math.random() * cols.length) | 0], grav: o.grav ?? 120, drag: o.drag ?? 0.9,
        add: o.add !== false, kind: o.kind ?? (Math.random() < 0.35 ? 1 : 0), vr: (Math.random() - 0.5) * 8,
      });
    }
  }

  hitSpark(x, y, dirX, color = '#ffe9a8', heavy = false) {
    const n = heavy ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const a = (dirX >= 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 2.2;
      const sp = (heavy ? 130 : 85) + Math.random() * (heavy ? 230 : 140);
      this.spawn({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.22 + Math.random() * 0.3,
        size: heavy ? 2 + Math.random() * 2 : 1 + Math.random() * 2, color: Math.random() < 0.5 ? color : '#ffffff',
        kind: Math.random() < 0.5 ? 2 : 1, drag: 0.88, grav: 260, stretch: heavy ? 2.4 : 1.8, add: true,
      });
    }
    this.addRing(x, y, 3, heavy ? 26 : 16, heavy ? 0.24 : 0.16, color, heavy ? 2.5 : 1.5);
  }

  dust(x, y, n = 4, dir = 0, color = '#cfc4ff') {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 8, y: y - Math.random() * 2, vx: dir * (10 + Math.random() * 35) + (Math.random() - 0.5) * 30,
        vy: -8 - Math.random() * 24, life: 0.25 + Math.random() * 0.25, size: 1 + Math.random() * 2, color,
        grav: -10, drag: 0.9, add: false, kind: 0,
      });
    }
  }

  purify(x, y, color, tx, ty) {
    this.spawn({ x, y, tx, ty, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40, life: 0.55 + Math.random() * 0.35, size: 1.5 + Math.random() * 1.5, color, kind: 4, add: true, ease: 2.2 });
    this.spawn({ x, y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, life: 0.3 + Math.random() * 0.25, size: 1 + Math.random() * 2, color: '#ffffff', kind: 1, drag: 0.9, add: true });
  }

  addText(text, x, y, color = '#fff6e8', size = 10, life = 0.65, vy = -46) {
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({ text, x, y, color, size, life, max: life, vy });
  }

  addRing(x, y, r0, r1, life, color = '#fff6e8', width = 2, add = true, yScale = 1) {
    this.rings.push({ x, y, r0, r1, life, max: life, color, width, add, yScale });
  }

  addSlash(x, y, facing, step = 0, color = '#bfe9ff', air = false) {
    this.slashes.push({ x, y, facing, step, color, air, life: 0.18, max: 0.18, r: step === 2 ? 44 : 36 });
  }

  addWarnLine(x1, y1, x2, y2, life, color = '#ff6fc8', width = 2) {
    this.warns.push({ x1, y1, x2, y2, life, max: life, color, width });
  }

  addWarnRect(x, y, w, h, life, color = '#ff6fc8') {
    this.warns.push({ rect: true, x, y, w, h, life, max: life, color, width: 2 });
  }

  addAfterimage(sp, x, y, flip, color = '#9fd8ff', life = 0.22, offsetY = 0) {
    if (this.after.length > 24) this.after.shift();
    this.after.push({ cv: getTinted(sp, color), x, y: y + offsetY, flip, life, max: life });
  }

  addShake(t, dx = 0, dy = 0) {
    this.trauma = Math.min(1, this.trauma + t);
  }

  hitstopFrames(t) {
    this.hitstop = Math.max(this.hitstop, t);
  }

  flashScreen(v = 0.6, color = '#ffffff') {
    this.flash = Math.max(this.flash, v);
    this.flashColor = color;
  }

  slow(t, scale = 0.25) {
    this.slowmo = Math.max(this.slowmo, t);
    this.slowmoScale = scale;
  }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const sh = this.trauma * this.trauma * 9;
    this.shakeX = (Math.random() * 2 - 1) * sh;
    this.shakeY = (Math.random() * 2 - 1) * sh * 0.75;
    this.flash = Math.max(0, this.flash - dt * 2.8);
    this.speedlines = Math.max(0, this.speedlines - dt * 2.2);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      if (p.kind === 4) {
        const k = 1 - p.life / p.max;
        const e = k * k;
        const px = p.x, py = p.y;
        p.x = lerp(px, p.tx, Math.min(1, dt * (2 + e * p.ease * 3)));
        p.y = lerp(py, p.ty, Math.min(1, dt * (2 + e * p.ease * 3)));
        continue;
      }
      p.vy += p.grav * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.9, dt * 60);
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.warns.length - 1; i >= 0; i--) {
      const w = this.warns[i];
      w.life -= dt;
      if (w.life <= 0) this.warns.splice(i, 1);
    }
    for (let i = this.after.length - 1; i >= 0; i--) {
      const a = this.after[i];
      a.life -= dt;
      if (a.life <= 0) this.after.splice(i, 1);
    }
  }

  drawBack(ctx) {
    for (const a of this.after) {
      const k = a.life / a.max;
      ctx.save();
      ctx.globalAlpha = 0.55 * k;
      ctx.translate(Math.round(a.x), Math.round(a.y));
      if (a.flip < 0) ctx.scale(-1, 1);
      ctx.drawImage(a.cv.cv, -a.cv.ax, -a.cv.ay);
      ctx.restore();
    }
  }

  draw(ctx) {
    // telegraph warning lines / rects
    for (const w of this.warns) {
      const k = w.life / w.max;
      const blink = 0.4 + 0.5 * Math.abs(Math.sin(w.life * 26));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.35 + 0.55 * (1 - k)) * blink;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = w.width + 1;
      ctx.setLineDash([8, 6]);
      if (w.rect) {
        ctx.strokeRect(Math.round(w.x), Math.round(w.y), Math.round(w.w), Math.round(w.h));
      } else {
        ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }
    // rings
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const rad = lerp(r.r0, r.r1, 1 - Math.pow(1 - k, 2.2));
      const a = (1 - k) * 0.9;
      ctx.save();
      if (r.add) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.width * (1 - k * 0.6));
      ctx.beginPath();
      ctx.ellipse(Math.round(r.x), Math.round(r.y), Math.max(1, rad), Math.max(1, rad * r.yScale), 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // slashes
    for (const s of this.slashes) {
      const k = 1 - s.life / s.max;
      const a = 1 - k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(Math.round(s.x), Math.round(s.y));
      ctx.scale(s.facing, 1);
      const a0 = s.air ? -1.5 : -1.15;
      const sweep = s.air ? 1.6 : 1.9;
      const cur = a0 + sweep * Math.min(1, k * 2.2);
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.step === 2 ? 5 : 3.5;
      ctx.beginPath();
      ctx.arc(0, s.air ? 0 : -4, s.r, cur - 0.9, cur + 0.15);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = s.step === 2 ? 2 : 1.5;
      ctx.beginPath();
      ctx.arc(0, s.air ? 0 : -4, s.r - 2, cur - 0.7, cur);
      ctx.stroke();
      ctx.restore();
    }
    // particles (non-additive first)
    for (let pass = 0; pass < 2; pass++) {
      for (const p of this.parts) {
        if ((pass === 0) === p.add) continue;
        const k = clamp(p.life / p.max, 0, 1);
        ctx.save();
        if (p.add) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, k * 2.2);
        if (p.kind === 0) {
          ctx.fillStyle = p.color;
          const s = Math.max(1, Math.round(p.size * (0.5 + k * 0.5)));
          ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        } else if (p.kind === 1) {
          ctx.fillStyle = p.color;
          const s = Math.max(1, Math.round(p.size));
          const x = Math.round(p.x), y = Math.round(p.y);
          const big = s >= 3;
          ctx.fillRect(x - s * (big ? 2 : 1), y, s * (big ? 5 : 3), s);
          ctx.fillRect(x, y - s * (big ? 2 : 1), s, s * (big ? 5 : 3));
          if (big || p.add === false) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, s, s); }
        } else if (p.kind === 2) {
          const len = p.stretch;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, Math.round(p.size));
          ctx.beginPath();
          ctx.moveTo(Math.round(p.x), Math.round(p.y));
          ctx.lineTo(Math.round(p.x - p.vx * dtLen(len)), Math.round(p.y - p.vy * dtLen(len)));
          ctx.stroke();
        } else if (p.kind === 4) {
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        }
        ctx.restore();
      }
    }
  }

  drawTexts(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      const k = t.life / t.max;
      const pop = t.life > t.max - 0.08 ? 1.25 : 1.0;
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.font = `bold ${Math.round(t.size * pop)}px "Courier New", "Microsoft YaHei", monospace`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(18,12,40,0.92)';
      ctx.strokeText(t.text, Math.round(t.x), Math.round(t.y));
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.round(t.x), Math.round(t.y));
    }
    ctx.restore();
  }

  drawOverlay(ctx) {
    if (this.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, 640, 360);
      ctx.restore();
    }
    if (this.speedlines > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.55, this.speedlines * 0.55);
      ctx.fillStyle = '#fff6e8';
      for (let i = 0; i < 26; i++) {
        const y = (i * 53 + ((performance.now() * 0.6) % 360)) % 360;
        const w = 40 + ((i * 37) % 90);
        const x = i % 2 === 0 ? 0 : 640 - w * this.speedlines;
        ctx.fillRect(x, Math.floor(y / 3) * 3, w * this.speedlines, 1);
      }
      ctx.restore();
    }
  }
}

function dtLen(stretch) {
  return stretch * 0.012;
}