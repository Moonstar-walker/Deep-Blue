import { ARENA_W, GROUND_Y, PLAYER } from './constants.js';
import { applyMovement } from './player.js';
import { clamp, pointSegDist } from '../core/math.js';

const H = 0.62;
const STEP = 1 / 60;
const STEPS = Math.ceil(H / STEP);
const HIT_R = 4.6;

function snapshot(p) {
  return {
    x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, onGround: p.onGround, state: p.state, stateTime: p.stateTime,
    jumpsUsed: p.jumpsUsed, coyote: p.coyote, jumpBuffer: p.jumpBuffer, jumpCut: p.jumpCut, dashCd: p.dashCd,
    slideCd: p.slideCd, airDashUsed: p.airDashUsed, dashDir: p.dashDir, dodgeDir: p.dodgeDir, hurtT: p.hurtT, _wasSlide: p._wasSlide,
  };
}

function schedule(type, dir, t, first) {
  const inp = { move: dir, down: false, jumpHeld: false, jumpP: false, dashP: false, dodgeP: false, burstP: false };
  if (type === 'jump') { if (first) inp.jumpP = true; inp.jumpHeld = t < 0.32; }
  else if (type === 'djump') { if (first || Math.abs(t - 0.2) < STEP * 0.55) inp.jumpP = true; inp.jumpHeld = t < 0.5; }
  else if (type === 'slide') { inp.down = true; }
  else if (type === 'dash') { if (first) inp.dashP = true; }
  else if (type === 'dodge') { if (first) inp.dodgeP = true; inp.move = 0; }
  else if (type === 'burst') { if (first) inp.burstP = true; inp.move = 0; }
  else if (type === 'idle') inp.move = 0;
  return inp;
}

export class AutoPilot {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.plan = null;
    this.replanT = 0;
    this.atkTimer = 0;
    this.urgentT = 0;
    this.plans = 0;
    this.hitsSaved = 0;
  }

  bossVulnerable() {
    const b = this.game.boss;
    return !b.invulnerable && b.onGround && b.hp > 0 && !['intro', 'transition', 'lastspell', 'dying', 'dead'].includes(b.state);
  }

  buildThreats() {
    const out = { lin: [], lasers: [], waves: [], lunge: null, burstNear: 0, total: 0 };
    const p = this.game.player;
    const boss = this.game.boss;
    if (boss.contactHazard) out.lunge = { x: boss.x, dir: boss.facing, speed: 600, t0: 0 };
    else if (boss.dashWarn) out.lunge = { x: boss.x, dir: boss.dashWarn, speed: 600, t0: Math.max(0, boss.dashWarnT || 0) };
    const list = this.game.bullets.active;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.type === 'laser') {
        const t1 = b.warn + b.fire - b.t;
        if (t1 < -0.01) continue;
        out.lasers.push({
          x1: b.x, y1: b.y, x2: b.x + Math.cos(b.angle) * b.len, y2: b.y + Math.sin(b.angle) * b.len,
          hw: b.width * 0.5, t0: Math.max(0, b.warn - b.t), t1,
        });
      } else if (b.type === 'wave') {
        out.waves.push({ x: b.x, vx: b.vx });
      } else if (b.type === 'marker') {
        out.lin.push({ x: b._bx, y: -8, vx: b.vx || 0, vy: b._fallV, ax: 0, ay: 0, r: 5, t0: Math.max(0.001, b.delay - b.t) });
        out.total++;
      } else {
        const waiting = b.t < b.delay;
        const t0 = waiting ? b.delay - b.t : 0;
        if (t0 > H) continue;
        const x = waiting ? b._bx : b.x, y = waiting ? b._by : b.y;
        if (x < -60 || x > ARENA_W + 60) continue;
        out.lin.push({ x, y, vx: b.vx, vy: b.vy, ax: b.ax, ay: b.ay + b.grav, r: b.r, t0 });
        out.total++;
        if (Math.hypot(x - p.x, y - p.y) < PLAYER.burstRadius + 10) out.burstNear++;
      }
    }
    return out;
  }

  hazardScore(prims, cx, cy, ts, forDodge) {
    let risk = 0, hit = false;
    for (let i = 0; i < prims.lin.length; i++) {
      const pr = prims.lin[i];
      const tt = ts - pr.t0;
      if (tt < 0) continue;
      const ex = pr.x + pr.vx * tt + 0.5 * pr.ax * tt * tt;
      const ey = pr.y + pr.vy * tt + 0.5 * pr.ay * tt * tt;
      if (ey > GROUND_Y + 14 || ey < -40) continue;
      if (ex < -20 || ex > ARENA_W + 20) continue;
      const dx = cx - ex, dy = cy - ey;
      const d2 = dx * dx + dy * dy;
      const hr = pr.r + HIT_R;
      if (d2 < hr * hr) { hit = true; if (!forDodge) return { hit: true, risk: 999 }; }
      else if (d2 < (hr + 16) * (hr + 16)) {
        const k = 1 - (Math.sqrt(d2) - hr) / 16;
        risk += k * k * 1.0;
      }
    }
    for (let i = 0; i < prims.lasers.length; i++) {
      const l = prims.lasers[i];
      if (ts < l.t0 - 0.02 || ts > l.t1 + 0.02) continue;
      const d = pointSegDist(cx, cy, l.x1, l.y1, l.x2, l.y2) - l.hw - HIT_R;
      if (d < 0) { hit = true; if (!forDodge) return { hit: true, risk: 999 }; }
      else if (d < 16) { const k = 1 - d / 16; risk += k * k * 2.5; }
    }
    if (cy > GROUND_Y - 26) {
      for (let i = 0; i < prims.waves.length; i++) {
        const w = prims.waves[i];
        const ex = w.x + w.vx * ts;
        const dx = cx - ex, dy = cy - (GROUND_Y - 8);
        const d = Math.hypot(dx, dy) - 9 - HIT_R;
        if (d < 0) { hit = true; if (!forDodge) return { hit: true, risk: 999 }; }
        else if (d < 14) { const k = 1 - d / 14; risk += k * k * 2.0; }
      }
    }
    if (prims.lunge && cy > GROUND_Y - 58) {
      const L = prims.lunge;
      const tt = ts - L.t0;
      if (tt >= 0) {
        const bx = clamp(L.x + L.dir * L.speed * tt, 30, ARENA_W - 30);
        const dx = Math.abs(cx - bx);
        if (dx < 22) { hit = true; if (!forDodge) return { hit: true, risk: 999 }; }
        else if (dx < 46) { const k = 1 - (dx - 22) / 24; risk += k * k * 3.2; }
      }
    }
    return { hit, risk };
  }

  burstClearsAt(cx, cy, prims) {
    let n = 0;
    for (let i = 0; i < prims.lin.length; i++) {
      const pr = prims.lin[i];
      const tt = pr.t0 + 0.06;
      const ex = pr.x + pr.vx * tt + 0.5 * pr.ax * tt * tt;
      const ey = pr.y + pr.vy * tt + 0.5 * pr.ay * tt * tt;
      if (Math.hypot(cx - ex, cy - ey) <= PLAYER.burstRadius - 4) n++;
    }
    return n;
  }

  simulate(c, prims, ctx) {
    const s = snapshot(ctx.p);
    let score = 0, threat = 0, hit = false;
    const offense = ctx.offense;
    for (let i = 1; i <= STEPS; i++) {
      const t = (i - 1) * STEP;
      const inp = schedule(c.type, c.dir, t, i === 1);
      applyMovement(s, inp, STEP);
      if (c.type === 'burst') continue;
      const ts = i * STEP;
      if (c.type === 'dodge' && ts <= 0.29) continue;
      if (s.state === 'dodge' && s.stateTime <= 0.27) continue;
      const cy = s.y - (s.state === 'slide' ? 5 : 13);
      const hz = this.hazardScore(prims, s.x, cy, ts, false);
      if (hz.hit) { hit = true; score += 6000; break; }
      threat += hz.risk;
    }
    if (c.type === 'burst') {
      const startCy = ctx.p.y - (ctx.p.state === 'slide' ? 5 : 13);
      const cleared = this.burstClearsAt(ctx.p.x, startCy, prims);
      let b = 100 - Math.min(130, cleared * 13);
      if (ctx.weak && ctx.distBoss < 135) b -= 380;
      if (ctx.scared) b -= 60;
      score += b;
      return { score, hit: false, cleared };
    }
    if (!hit) {
      const endX = s.x;
      score += threat * (ctx.scared ? 1.6 : 1.15);
      score += Math.abs(endX - ctx.goalX) * (offense ? (ctx.scared ? 0.09 : 0.17) : 0.04);
      if (offense && !s.onGround) score += 2.2;
      if (endX < 26 || endX > ARENA_W - 26) score += 2.5;
    }
    if (c.type === 'dodge') score += 5;
    if (c.type === 'dash') score += 0.3;
    if (c.type === 'slide' && !ctx.p.onGround) score += 0.5;
    return { score, hit };
  }

  choosePlan() {
    const g = this.game, p = g.player, boss = g.boss;
    const prims = this.buildThreats();
    const vuln = this.bossVulnerable();
    const weak = boss.state === 'stagger' || boss.state === 'break';
    const offense = vuln;
    const side = p.x < boss.x ? -1 : 1;
    const casting = boss.pose === 'cast' && !weak;
    const hold = casting ? 46 : 24;
    let goalX;
    if (offense) goalX = clamp(boss.x + side * hold, 22, ARENA_W - 22);
    else goalX = clamp(boss.x + (p.x <= boss.x ? -1 : 1) * 190, 44, ARENA_W - 44);
    const distBoss = Math.hypot(boss.x - p.x, (boss.y - 22) - (p.y - 14));
    const cands = [
      { type: 'idle', dir: 0 }, { type: 'jump', dir: 0 },
      { type: 'run', dir: -1 }, { type: 'run', dir: 1 },
      { type: 'jump', dir: -1 }, { type: 'jump', dir: 1 },
      { type: 'djump', dir: -1 }, { type: 'djump', dir: 1 },
      { type: 'slide', dir: -1 }, { type: 'slide', dir: 1 },
      { type: 'dash', dir: -1 }, { type: 'dash', dir: 1 },
    ];
    const canDodge = p.dodgeReady && p.state !== 'dodge' && p.state !== 'hurt' && p.state !== 'burst';
    if (canDodge) cands.push({ type: 'dodge', dir: 0 });
    if (p.burst >= 1 && p.state !== 'hurt' && p.state !== 'dodge' && p.state !== 'burst') cands.push({ type: 'burst', dir: 0 });
    const ctx = { p, goalX, offense, weak, casting, hold, distBoss, scared: p.hp <= 26 };
    let best = null, bestScore = Infinity;
    const dbg = [];
    for (const c of cands) {
      const r = this.simulate(c, prims, ctx);
      dbg.push([c.type + (c.dir || ''), Math.round(r.score), r.hit ? 1 : 0]);
      if (r.score < bestScore) { bestScore = r.score; best = c; }
    }
    this.lastScores = dbg;
    this.lastCtx = { goalX: Math.round(goalX), offense, weak, distBoss: Math.round(distBoss), prims: prims.lin.length + '/' + prims.lasers.length + '/' + prims.waves.length + (prims.lunge ? ' L' : '') };
    this.plan = { type: best.type, dir: best.dir, age: 0, f1: false, f2: false };
    this.replanT = 0.105;
    this.plans++;
    this.lastPrims = prims;
  }

  quickDanger() {
    const p = this.game.player;
    const prims = this.lastPrims || this.buildThreats();
    for (let ts = 0.02; ts <= 0.16; ts += 0.035) {
      const cy = p.y - (p.state === 'slide' ? 5 : 13);
      const px = p.x + p.vx * ts;
      const hz = this.hazardScore(prims, px, cy, ts, false);
      if (hz.hit) return true;
    }
    return false;
  }

  think(dt) {
    const g = this.game, p = g.player;
    const inp = { move: 0, down: false, jumpHeld: false, jumpP: false, attack: false, attackP: false, dashP: false, burstP: false, dodgeP: false };
    if (p.dead || g.controlLocked()) return inp;
    this.replanT -= dt;
    this.atkTimer -= dt;
    if (this.plan && this.replanT > 0.035 && this.quickDanger()) { this.replanT = 0; this.hitsSaved++; }
    if (!this.plan || this.replanT <= 0) this.choosePlan();
    const plan = this.plan;
    const t = plan.age;
    plan.age += dt;
    const first = !plan.f1;
    if (first) plan.f1 = true;
    const fr = schedule(plan.type, plan.dir, t, first);
    if (plan.type === 'djump' && !first && !plan.f2 && plan.age >= 0.2) { fr.jumpP = true; plan.f2 = true; }
    Object.assign(inp, fr);

    // ---- offense
    const boss = g.boss;
    const canHit = this.bossVulnerable();
    if (canHit) {
      const dx = boss.x - p.x, dy = Math.abs((boss.y - 26) - (p.y - 16));
      const weak = boss.state === 'stagger' || boss.state === 'break';
      const hold = (boss.pose === 'cast' && !weak) ? 46 : 24;
      const pure = plan.type === 'idle' || plan.type === 'run';
      if (Math.abs(dx) < 62 && dy < 46) {
        const s = dx > 0 ? 1 : -1;
        if (pure) {
          if (p.facing !== s && Math.abs(dx) > 4) inp.move = s;
          else if (Math.abs(dx) > hold + 6 && (plan.type === 'idle' || plan.dir === s)) inp.move = s;
          else if (plan.type === 'idle' && Math.abs(dx) < hold - 14) inp.move = -s;
        }
        inp.attack = true;
        if (this.atkTimer <= 0) { inp.attackP = true; this.atkTimer = 0.135; }
      } else {
        this.atkTimer = Math.min(this.atkTimer, 0.02);
      }
    } else {
      this.atkTimer = 0;
    }
    return inp;
  }
}