import { ARENA_W, GROUND_Y, BULLET_COLORS } from './constants.js';
import { TAU, clamp, pointSegDist } from '../core/math.js';
import { drawGlow } from './fx.js';

const MAX_BULLETS = 900;

export class BulletPool {
  constructor() {
    this.pool = [];
    for (let i = 0; i < MAX_BULLETS; i++) {
      this.pool.push({
        alive: false, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, grav: 0, type: 'orb', color: '#ffd75e',
        r: 4, t: 0, delay: 0, life: 9, rot: 0, vr: 0, sway: 0, swayFreq: 5, swayPhase: 0, swayDir: 0,
        warn: 0, fire: 0, len: 0, width: 0, angle: 0, dmg: 'bullet', graze: false, dead: false, bounces: 0,
        _bx: 0, _by: 0, _opx: 0, _opy: 0, _fallV: 0, _markR: 10, _isFalling: false,
      });
    }
    this.active = [];
    this.shootSfx = 0;
  }

  spawn(o) {
    let b = null;
    if (this.active.length >= MAX_BULLETS) {
      b = this.active.shift();
    } else {
      for (let i = 0; i < this.pool.length; i++) {
        if (!this.pool[i].alive) { b = this.pool[i]; break; }
      }
    }
    if (!b) return null;
    b.alive = true; b.dead = false;
    b.x = o.x; b.y = o.y; b.vx = o.vx || 0; b.vy = o.vy || 0; b.ax = o.ax || 0; b.ay = o.ay || 0; b.grav = o.grav || 0;
    b.type = o.type || 'orb'; b.color = o.color || BULLET_COLORS.gold;
    b.r = o.r ?? 4; b.t = 0; b.delay = o.delay || 0; b.life = o.life ?? 10; b.rot = o.rot || 0; b.vr = o.vr || 0;
    b.sway = o.sway || 0; b.swayFreq = o.swayFreq || 5; b.swayPhase = o.swayPhase || 0;
    b.warn = o.warn || 0; b.fire = o.fire || 0; b.len = o.len || 0; b.width = o.width || 6; b.angle = o.angle || 0;
    b.dmg = o.dmg || 'bullet'; b.graze = false; b.bounces = o.bounces || 0;
    b._bx = b.x; b._by = b.y; b._opx = b.x; b._opy = b.y;
    b._fallV = o.fallSpeed || 330; b._markR = o.markR || 11; b._isFalling = false;
    b._gravityTarget = o.gravityTarget ?? null;
    this.active.push(b);
    return b;
  }

  clear(purifyFn) {
    for (const b of this.active) {
      b.alive = false;
      if (purifyFn) purifyFn(b);
    }
    this.active.length = 0;
  }

  update(dt, onConvert) {
    const list = this.active;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.t += dt;
      let cull = false;
      if (b.type === 'marker') {
        if (b.t >= b.delay) {
          // convert into falling star
          b.type = 'star'; b.t = 0; b.x = b._bx; b.y = -8; b.vx = b.vx || 0; b.vy = b._fallV; b.r = 5; b.life = 6; b.dmg = 'heavy';
          if (onConvert) onConvert(b);
        }
      } else if (b.type === 'laser') {
        if (b.t >= b.warn + b.fire + 0.22) cull = true;
      } else if (b.type === 'wave') {
        b.x += b.vx * dt;
        if (b.x < -30 || b.x > ARENA_W + 30) cull = true;
      } else {
        if (b.t < b.delay) { /* frozen */ } else {
          b.vy += b.grav * dt;
          b.vx += b.ax * dt; b.vy += b.ay * dt;
          const pvx = b.vx, pvy = b.vy;
          if (b.sway > 0) {
            const sp = Math.hypot(b.vx, b.vy) || 1;
            const nx = -b.vy / sp, ny = b.vx / sp;
            const s = Math.sin(b.t * b.swayFreq + b.swayPhase) * b.sway;
            b.x = b._bx + b.vx * (b.t - b.delay) + nx * s;
            b.y = b._by + b.vy * (b.t - b.delay) + ny * s + 0.5 * b.grav * (b.t - b.delay) ** 2;
          } else {
            b.x += b.vx * dt; b.y += b.vy * dt;
          }
          b.rot += b.vr * dt;
          if (b.t > b.delay + b.life) cull = true;
          if (b.x < -36 || b.x > ARENA_W + 36 || b.y < -70 || b.y > GROUND_Y + 34) cull = true;
        }
      }
      if (cull) {
        b.alive = false;
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  }

  laserDamageCheck(b, px, py, pr) {
    if (b.type !== 'laser') return false;
    if (b.t < b.warn || b.t > b.warn + b.fire) return false;
    const x2 = b.x + Math.cos(b.angle) * b.len, y2 = b.y + Math.sin(b.angle) * b.len;
    return pointSegDist(px, py, b.x, b.y, x2, y2) < b.width * 0.5 + pr;
  }

  hits(b, px, py, pr) {
    if (!b.alive) return false;
    if (b.type === 'laser') return this.laserDamageCheck(b, px, py, pr);
    if (b.type === 'marker') return false;
    if (b.type === 'wave') {
      return Math.hypot(px - b.x, py - (GROUND_Y - 8)) < 9 + pr && py > GROUND_Y - 20;
    }
    if (b.t < b.delay) return false;
    const dx = px - b.x, dy = py - b.y;
    const rr = b.r + pr;
    return dx * dx + dy * dy < rr * rr;
  }

  near(b, px, py, extra) {
    if (!b.alive || b.type === 'marker' || b.type === 'laser' || b.t < b.delay) return false;
    const rr = b.r + extra;
    return Math.hypot(px - b.x, py - b.y) < rr;
  }

  draw(ctx, time) {
    const add = (on) => { ctx.globalCompositeOperation = on ? 'lighter' : 'source-over'; };
    for (const b of this.active) {
      const col = b.color;
      if (b.type === 'marker') {
        const k = clamp(b.t / b.delay, 0, 1);
        const blink = 0.45 + 0.45 * Math.sin(time * 22 + b._bx);
        ctx.save();
        add(false);
        ctx.strokeStyle = col; ctx.globalAlpha = 0.35 + 0.4 * k;
        ctx.lineWidth = 1;
        const x = Math.round(b._bx);
        for (let y = 6; y < GROUND_Y; y += 10) {
          ctx.fillStyle = col; ctx.globalAlpha = 0.14 * k + 0.06;
          ctx.fillRect(x, y, 1, 5);
        }
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 1, b._markR * (0.5 + k * 0.5), 4 * (0.5 + k * 0.5), 0, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#fff6e8'; ctx.globalAlpha = 0.5 + 0.4 * blink;
        ctx.fillRect(x - 1, GROUND_Y, 2, 2);
        ctx.restore();
        continue;
      }
      if (b.type === 'laser') {
        const x2 = b.x + Math.cos(b.angle) * b.len, y2 = b.y + Math.sin(b.angle) * b.len;
        ctx.save();
        if (b.t < b.warn) {
          const k = b.t / b.warn;
          const blink = 0.35 + 0.45 * Math.abs(Math.sin(b.t * 26 + 1));
          ctx.globalAlpha = blink;
          ctx.strokeStyle = col; ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 5]);
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.5 + 0.4 * k;
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#fff6e8';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(x2, y2); ctx.stroke();
          add(true);
          drawGlow(ctx, col, b.x, b.y, 0.8 + k, 0.9);
          drawGlow(ctx, col, x2, y2, 0.8 + k, 0.9);
        } else if (b.t < b.warn + b.fire) {
          const ft = b.t - b.warn;
          const grow = Math.min(1, ft / 0.06);
          const fade = Math.min(1, (b.warn + b.fire - b.t) / 0.1);
          const w = b.width * grow;
          ctx.globalAlpha = 0.55 * fade;
          ctx.lineCap = 'butt';
          add(true);
          ctx.strokeStyle = col; ctx.lineWidth = w * 2.4;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.globalAlpha = 0.9 * fade; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.globalAlpha = 0.95 * fade; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w * 0.38);
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(x2, y2); ctx.stroke();
          add(false);
          drawGlow(ctx, col, b.x, b.y, 1.4, fade);
          drawGlow(ctx, col, x2, y2, 1.4, fade);
        } else {
          const ft = (b.t - b.warn - b.fire) / 0.22;
          ctx.globalAlpha = (1 - ft) * 0.6;
          add(true);
          ctx.strokeStyle = '#fff6e8'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(x2, y2); ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (b.type === 'wave') {
        ctx.save();
        const x = Math.round(b.x), dir = Math.sign(b.vx) || 1;
        add(true);
        drawGlow(ctx, col, x, GROUND_Y - 8, 1.6, 0.9);
        add(false);
        ctx.fillStyle = col;
        // crescent-ish pixel wave: stacked columns
        const cols = [[-10, 3, 6], [-7, 5, 11], [-4, 6, 16], [0, 7, 20], [3, 6, 15], [6, 4, 9], [9, 3, 5]];
        for (const [dx, w, h] of cols) {
          ctx.fillRect(x + dx * dir - Math.floor(w / 2), GROUND_Y - h + 2, w, h);
        }
        ctx.fillStyle = '#fff6e8';
        ctx.fillRect(x - 2 * dir - 1, GROUND_Y - 15, 3, 12);
        ctx.fillRect(x - 6 * dir - 1, GROUND_Y - 9, 2, 7);
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = col;
        ctx.fillRect(x - 20 * dir, GROUND_Y - 4, 22, 3);
        ctx.restore();
        continue;
      }
      if (b.t < b.delay) continue;
      // linear / star / orb / pendulum
      ctx.save();
      add(true);
      const gsize = Math.max(0.8, b.r * 0.52);
      drawGlow(ctx, col, b.x, b.y, gsize, 0.9);
      add(false);
      const x = Math.round(b.x), y = Math.round(b.y), r = b.r;
      if (b.type === 'star') {
        const s = Math.max(2, Math.round(r * 0.72));
        const big = s * 2;
        // trailing sparkle
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = col;
        ctx.fillRect(x - 1 - Math.round(clamp(b.vx * 0.02, -8, 8)), y - 1 - Math.round(clamp(b.vy * 0.02, -8, 8)), 2, 2);
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.fillRect(x - big, y - Math.floor(s / 2), big * 2 + s, s);
        ctx.fillRect(x - Math.floor(s / 2), y - big, s, big * 2 + s);
        ctx.fillStyle = '#ffffff';
        const c = Math.max(2, s - 1);
        ctx.fillRect(x - Math.floor(c / 2), y - Math.floor(c / 2), c, c);
        ctx.fillRect(x - Math.floor(s / 2), y - Math.floor(s / 2) - 1, s, 1);
      } else if (b.type === 'pendulum') {
        // elongated pendulum blade with trailing streak
        const ang = Math.atan2(b.vy, b.vx);
        const tx = x - Math.round(Math.cos(ang) * r * 0.1), ty = y - Math.round(Math.sin(ang) * r * 0.1);
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, r * 0.6);
        ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * r * 2.6, y - Math.sin(ang) * r * 2.6); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.fillRect(x - Math.floor(r * 0.5), y - Math.floor(r * 0.5), Math.ceil(r), Math.ceil(r));
        ctx.fillRect(x - Math.ceil(r * 1.05), y - 1, Math.ceil(r * 2.1), 3);
        ctx.fillStyle = '#fff6e8';
        ctx.fillRect(x - 2, y - 2, 4, 4);
      } else {
        // orb: pixel disc
        const rr = Math.max(2, Math.round(r));
        ctx.fillStyle = col;
        ctx.fillRect(x - rr, y - rr + 2, rr * 2, rr * 2 - 4);
        ctx.fillRect(x - rr + 2, y - rr, rr * 2 - 4, rr * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - Math.max(1, rr - 3), y - Math.max(1, rr - 3), Math.max(2, (rr - 3) * 2), Math.max(2, (rr - 3) * 2));
        ctx.fillRect(x - rr, y - rr + 2, 2, 2);
      }
      ctx.restore();
    }
  }
}