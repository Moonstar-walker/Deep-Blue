import { ARENA_W, GROUND_Y, PHASE2_HP, LAST_SPELL_HP, BULLET_COLORS as C } from './constants.js';
import { TAU, clamp, lerp, easeInOut, easeOutCubic } from '../core/math.js';
import { drawCharacter, getEstelle, getTinted } from './sprites.js';
import { drawGlow } from './fx.js';

export class Script {
  constructor(gen) {
    this.gen = gen;
    this.wait = 0;
    this.fn = null;
    this.done = false;
  }
  update(dt) {
    let guard = 0;
    while (!this.done && guard++ < 64) {
      if (this.fn) {
        if (!this.fn(dt)) return;
        this.fn = null;
      }
      if (this.wait > 0) {
        this.wait -= dt;
        if (this.wait > 0) return;
        dt = 0;
      }
      const r = this.gen.next();
      if (r.done) { this.done = true; return; }
      const v = r.value;
      if (typeof v === 'number') {
        if (v > 0) { this.wait = v; if (dt <= 0) return; }
      } else if (typeof v === 'function') {
        this.fn = v;
        if (!this.fn(dt)) return;
        this.fn = null;
      }
    }
  }
}

const SEQ1 = ['fan', 'gears', 'dash', 'fan', 'air1', 'gears', 'dash', 'fan'];
const SEQ2 = ['spiral', 'rainDash', 'gearsLaser', 'spiral', 'air2', 'rainDash', 'gearsLaser'];
const AIR_PATTERNS = new Set(['air1', 'air2']);

export class Boss {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    const g = this.game;
    this.maxHp = g.diff.bossHp;
    this.hp = this.maxHp;
    this.x = ARENA_W - 220; this.y = GROUND_Y; this.facing = -1;
    this.state = 'idle'; this.phase = 1; this.pose = 'idle';
    this.invulnerable = true; this.airborne = false; this.contactHazard = false;
    this.co = null;
    this.seqIdx = 0; this.actIdx = 0;
    this.lastSpellDone = false; this.frenzy = false; this.tempo = 1;
    this.breakGauge = 0; this.breakResist = 0; this.breakFlash = 0;
    this.staggerTimer = 0; this.staggerMax = 1;
    this.hitFlash = 0; this.animT = 0;
    this.dashAfterimageT = 0;
    this.tellTimer = 0;
    this.dashWarn = 0; this.dashWarnT = 0;
    this._abortLoop = false;
    this._spiral = 0;
  }

  clampX(v, m = 34) { return clamp(v, m, ARENA_W - m); }

  get player() { return this.game.player; }

  // ============================== core loop / transitions ==============================
  beginIntro() {
    this.state = 'intro'; this.invulnerable = true; this.pose = 'idle';
    this.co = new Script(this.introGen());
  }

  *introGen() {
    const { fx, audio, game } = { fx: this.game.fx, audio: this.game.audio, game: this.game };
    this.x = ARENA_W - 220; this.y = GROUND_Y; this.facing = -1; this.pose = 'idle';
    yield 0.45;
    this.pose = 'cast';
    audio.clockToll(0, 1.0);
    fx.addRing(this.x, this.y - 24, 10, 70, 0.5, '#ffd75e', 2.5);
    fx.addGlowBurst?.(this.x, this.y - 24, C.gold);
    yield 0.35;
    game.onBossReveal();
    this.pose = 'idle';
    yield 2.55;
    game.onBossIntroDone();
    this.seqIdx = 0;
    this.startFightLoop();
  }

  startFightLoop() {
    this.state = 'idle'; this.invulnerable = false; this.airborne = false; this.contactHazard = false; this.pose = 'idle';
    this._abortLoop = false;
    this.co = new Script(this.loopGen());
  }

  *loopGen() {
    yield 0.25 / this.tempo;
    while (true) {
      const seq = this.phase === 1 ? SEQ1 : SEQ2;
      const name = seq[this.seqIdx % seq.length];
      this.seqIdx++;
      if (!AIR_PATTERNS.has(name)) {
        // reposition: drift toward a comfortable mid-range spot before ground attacks
        const want = clamp(this.player.x + (this.x >= this.player.x ? 150 : -150), 140, ARENA_W - 140);
        if (Math.abs(want - this.x) > 70) yield* this.glideTo(want, 0.45 / this.tempo);
        yield* this['pat_' + name]();
        if (this._abortLoop) { this._abortLoop = false; return; }
        yield 0.22 / this.tempo;
      } else {
        yield* this['pat_' + name]();
        return;
      }
    }
  }

  endWithStagger(dur) {
    this._abortLoop = true;
    this.enterStagger(dur);
  }

  enterStagger(dur) {
    this.state = 'stagger'; this.invulnerable = false; this.airborne = false; this.contactHazard = false;
    this.pose = 'stagger'; this.staggerTimer = dur; this.staggerMax = dur; this.breakGauge = 0; this.co = null;
    const { fx, audio } = this.game;
    fx.addText('破绽!', this.x, this.y - 56, '#ffe066', 14, 0.9, -30);
    fx.addRing(this.x, this.y - 18, 8, 60, 0.45, '#ffe066', 3);
    audio.stagger();
    this.game.onBossStagger();
  }

  triggerBreak() {
    this.state = 'break'; this.invulnerable = false; this.airborne = false; this.contactHazard = false;
    this.pose = 'break'; this.staggerTimer = 3.6; this.staggerMax = 3.6; this.breakGauge = 0; this.co = null;
    const { fx, audio } = this.game;
    this.game.purifyAll();
    fx.flashScreen(0.55, '#ffe9b0');
    fx.addShake(0.75);
    fx.hitstopFrames(0.12);
    fx.addText('BREAK!!', this.x, this.y - 58, '#ffb347', 18, 1.0, -26);
    fx.addRing(this.x, this.y - 20, 10, 120, 0.5, '#ffb347', 4);
    fx.addRing(this.x, this.y - 20, 4, 70, 0.35, '#ffffff', 2);
    audio.break_();
    this.game.onBossBreak();
  }

  beginPhase2() {
    this.phase = 2; this.invulnerable = true; this.state = 'transition'; this.pose = 'cast'; this.contactHazard = false;
    this.game.onPhase2Start();
    this.co = new Script(this.phase2Gen());
  }

  *phase2Gen() {
    const { fx, audio } = this.game; const game = this.game;
    yield* this.riseTo(clamp(this.x, 320, 680), 108, 0.7);
    fx.addShake(0.5);
    for (let i = 0; i < 6; i++) {
      fx.addRing(this.x, this.y - 18, 16, 150 + i * 26, 0.6, i % 2 ? C.gold : C.magenta, 3);
      yield 0.09;
    }
    audio.phaseTransition();
    yield 1.1;
    fx.flashScreen(0.75, '#ffe4c8');
    fx.addShake(0.6);
    yield* this.glideTo(ARENA_W / 2, 0.5);
    yield 0.25;
    yield* this.descendTo(GROUND_Y, 0.55);
    fx.dust(this.x, GROUND_Y, 12, 0, '#ffb3c8');
    fx.addShake(0.45);
    audio.land();
    this.airborne = false; this.invulnerable = false; this.pose = 'idle'; this.seqIdx = 0;
    game.onTransitionEnd();
    this.startFightLoop();
  }

  beginLastSpell() {
    this.invulnerable = true; this.state = 'lastspell'; this.pose = 'lastspell'; this.contactHazard = false;
    this.game.onLastSpellStart();
    this.co = new Script(this.lastSpellGen());
  }

  *lastSpellGen() {
    const { fx, audio } = this.game; const game = this.game;
    yield* this.riseTo(ARENA_W / 2, 104, 0.85);
    for (let i = 0; i < 3; i++) {
      audio.clockToll(0, 1.12 - i * 0.07);
      fx.addRing(this.x, this.y - 20, 20, 170 + i * 30, 0.7, i % 2 ? C.gold : C.violet, 4);
      fx.addShake(0.35);
      yield 0.5;
    }
    fx.flashScreen(0.85, '#fff0cc');
    fx.addShake(0.9);
    yield 0.45;
    yield* this.ls_wave1();
    yield 0.3;
    yield* this.ls_wave2();
    yield 0.3;
    yield* this.ls_wave3();
    yield 0.25;
    yield* this.ls_wave4();
    yield 0.4;
    audio.stagger();
    yield* this.descendTo(GROUND_Y, 0.85);
    fx.dust(this.x, GROUND_Y, 14, 0, '#ffe9a8');
    fx.addShake(0.5);
    audio.land();
    this.airborne = false; this.lastSpellDone = true; this.frenzy = true; this.tempo = 1.12;
    this.invulnerable = false; this.state = 'stagger'; this.pose = 'stagger';
    this.staggerTimer = 3.8; this.staggerMax = 3.8; this.co = null;
    fx.addText('破绽!', this.x, this.y - 58, '#ffe066', 16, 1.0, -28);
    game.onLastSpellEnd();
  }

  beginDeath() {
    if (this.state === 'dying' || this.state === 'dead') return;
    this.hp = 0; this.state = 'dying'; this.invulnerable = true; this.contactHazard = false;
    this.co = new Script(this.deathGen());
    this.game.onBossDeathStart();
  }

  *deathGen() {
    const { fx, audio } = this.game; const game = this.game;
    this.pose = 'hurt';
    fx.hitstopFrames(0.18);
    fx.slow(1.9, 0.28);
    fx.flashScreen(0.95, '#ffffff');
    fx.addShake(1.0);
    audio.bossDeath();
    yield 0.2;
    for (let i = 0; i < 8; i++) {
      fx.addRing(this.x, this.y - 18, 8, 110 + i * 26, 0.7 + i * 0.07, i % 2 ? C.gold : C.white, 3.5);
      fx.burst(this.x + (Math.random() - 0.5) * 30, this.y - 20 - Math.random() * 20, 18, {
        colors: ['#fff6e8', '#ffd75e', '#ff9ad5', '#9fd8ff'], s0: 50, s1: 240, life: 0.9, grav: -30, size: 2.5,
      });
      yield 0.12;
    }
    fx.addRing(this.x, this.y - 18, 30, 260, 0.9, '#fff6e8', 6);
    fx.flashScreen(0.9, '#fff4d8');
    this.pose = 'win';
    yield 0.55;
    this.state = 'dead'; this.airborne = false; this.y = GROUND_Y;
    yield 0.5;
    game.onBossDefeated();
  }

  // ============================== update ==============================
  update(dt) {
    this.animT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.4);
    this.breakFlash = Math.max(0, this.breakFlash - dt * 2.2);
    if (this.breakResist > 0) this.breakResist -= dt;
    if (this.dashWarnT > 0) this.dashWarnT = Math.max(0, this.dashWarnT - dt);
    if (this.co) {
      this.co.update(dt);
    }
    if ((this.state === 'stagger' || this.state === 'break') && this.staggerTimer > 0) {
      this.staggerTimer -= dt;
      if (this.staggerTimer <= 0) {
        if (this.state === 'break') this.breakResist = 1.1;
        this.state = 'idle'; this.pose = 'idle';
        this.startFightLoop();
      }
    }
    // face player when idle-ish on ground
    if (this.onGround && (this.state === 'idle' || this.state === 'stagger' || this.state === 'break') && this.player) {
      this.facing = this.player.x >= this.x ? 1 : -1;
    }
  }

  get onGround() { return Math.abs(this.y - GROUND_Y) < 1.5; }

  hurtbox() {
    const low = this.state === 'stagger' || this.state === 'break';
    return { x: this.x - 13, y: this.y - (low ? 40 : 48), w: 26, h: low ? 40 : 48 };
  }

  bodyBox() {
    return { x: this.x - 12, y: this.y - 40, w: 24, h: 40 };
  }

  // ============================== damage intake ==============================
  takeHit(dmg, source = 'melee') {
    if (this.state === 'intro' || this.state === 'transition' || this.state === 'lastspell' || this.state === 'dying' || this.state === 'dead') return 'immune';
    if (this.invulnerable) return 'immune';
    let d = dmg;
    const p = this.player;
    d *= 1 + p.styleRank * 0.025;
    const weak = this.state === 'stagger' || this.state === 'break';
    if (weak) d *= 1.35;
    else {
      const gain = dmg * 0.135 * (this.breakResist > 0 ? 0.35 : 1);
      const before = this.breakGauge;
      this.breakGauge = Math.min(100, this.breakGauge + gain);
      if (this.breakGauge >= 100 && before < 100) this.breakFlash = 1;
    }
    d = Math.round(d);
    this.hp = Math.max(0, this.hp - d);
    this.hitFlash = 1;
    if (this.hp <= 0) { this.beginDeath(); return 'hit'; }
    if (!weak) {
      if (this.phase === 1 && this.hp <= this.maxHp * PHASE2_HP) this.beginPhase2();
      else if (this.phase === 2 && this.hp <= this.maxHp * LAST_SPELL_HP && !this.lastSpellDone) this.beginLastSpell();
      else if (this.breakGauge >= 100 && this.breakResist <= 0) this.triggerBreak();
    }
    return { status: 'hit', dmg: d, weak };
  }

  // ============================== movement generators ==============================
  *glideTo(tx, dur) {
    const sx = this.x, sy = this.y; let t = 0;
    yield (dt) => {
      t += dt; const k = Math.min(1, t / dur); const e = easeInOut(k);
      this.x = lerp(sx, tx, e); this.y = sy;
      if (Math.random() < 0.35) this.game.fx.addAfterimage(getEstelle('float', 0), this.x, this.y, this.facing < 0 ? -1 : 1, '#d9b8ff', 0.18);
      return k >= 1;
    };
  }

  *riseTo(tx, ty, dur) {
    const sx = this.x, sy = this.y; let t = 0;
    this.pose = 'float';
    yield (dt) => {
      t += dt; const k = Math.min(1, t / dur); const e = easeOutCubic(k);
      this.x = lerp(sx, tx, e); this.y = lerp(sy, ty, e);
      if (k > 0.2) this.airborne = true;
      if (Math.random() < 0.5) this.game.fx.addAfterimage(getEstelle('float', 0), this.x, this.y, this.facing < 0 ? -1 : 1, '#c8b4ff', 0.22);
      return k >= 1;
    };
    this.airborne = true;
  }

  *descendTo(ty, dur) {
    const sy = this.y; let t = 0;
    this.pose = 'float';
    yield (dt) => {
      t += dt; const k = Math.min(1, t / dur); const e = easeInOut(k);
      this.y = lerp(sy, ty, e);
      if (Math.random() < 0.4) this.game.fx.addAfterimage(getEstelle('float', 0), this.x, this.y, this.facing < 0 ? -1 : 1, '#c8b4ff', 0.2);
      return k >= 1;
    };
    this.y = ty;
    if (ty >= GROUND_Y - 0.5) this.airborne = false;
  }

  *groundDash(tx, speed, pose = 'lunge') {
    const dir = Math.sign(tx - this.x) || this.facing;
    this.facing = dir; this.pose = pose;
    const sp = getEstelle(pose, 0);
    let ghostT = 0;
    yield (dt) => {
      this.x = clamp(this.x + dir * speed * dt, 30, ARENA_W - 30);
      ghostT -= dt;
      if (ghostT <= 0) { ghostT = 0.035; this.game.fx.addAfterimage(sp, this.x, this.y, dir < 0 ? -1 : 1, '#ff8fae', 0.24); }
      const done = (dir > 0 && this.x >= tx) || (dir < 0 && this.x <= tx);
      if (done) this.x = tx;
      return done;
    };
  }

  // ============================== bullet helpers ==============================
  fire(type, x, y, angle, speed, opts = {}) {
    const sp = this.game.diff.bulletSpeedMul;
    return this.game.bullets.spawn(Object.assign({
      type, x, y, vx: Math.cos(angle) * speed * sp, vy: Math.sin(angle) * speed * sp,
      color: opts.color || C.gold, r: opts.r ?? 4,
    }, opts, { type, color: opts.color || C.gold }));
  }

  fan(n, x, y, center, spread, speed, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = center + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
      this.fire(opts.type || 'orb', x, y, a, speed, opts);
    }
  }

  ring(n, x, y, speed, offset, opts = {}) {
    for (let i = 0; i < n; i++) this.fire(opts.type || 'orb', x, y, offset + (i / n) * TAU, speed, opts);
  }

  aimAngle(fromX, fromY) {
    const p = this.player;
    return Math.atan2((p.y - 13) - fromY, p.x - fromX);
  }

  aimFan(n, spread, speed, opts = {}, fromY = this.y - 26) {
    const fx = this.x + this.facing * 8;
    this.fan(n, fx, fromY, this.aimAngle(fx, fromY), spread, speed, opts);
  }

  laser(x, y, angle, len, width, warn, fire, opts = {}) {
    this.game.bullets.spawn(Object.assign({ type: 'laser', x, y, angle, len, width, warn, fire, dmg: 'laser', color: C.violet }, opts));
    this.game.audio.laserWarn();
  }

  marker(x, delay, opts = {}) {
    this.game.bullets.spawn(Object.assign({ type: 'marker', x, y: 0, delay, color: C.crimson, r: 5, _markR: 12 }, opts));
  }

  wave(x, dir, speed = 270, color = C.amber) {
    this.game.bullets.spawn({ type: 'wave', x, y: GROUND_Y, vx: dir * speed, color, dmg: 'wave' });
    this.game.audio.wave();
  }

  // ============================== PHASE 1 PATTERNS ==============================
  *pat_fan() {
    const { audio, fx } = this.game;
    this.pose = 'cast';
    this.facing = this.player.x >= this.x ? 1 : -1;
    for (let v = 0; v < 3; v++) {
      const ox = this.x + this.facing * 10, oy = this.y - 26;
      if (v === 0) {
        // chest-height horizontal fan: slide under it or jump over
        this.fan(5, ox, oy, this.facing > 0 ? 0 : Math.PI, 0.5, 150, { type: 'pendulum', color: C.gold, r: 4.5 });
      } else {
        this.aimFan(5 + (v === 2 ? 2 : 0), 0.62, 150 + v * 22, { type: 'pendulum', color: v === 1 ? C.cyan : C.magenta, r: 4.5 }, this.y - 24);
      }
      audio.shoot();
      fx.addRing(ox, oy, 4, 26, 0.22, C.gold, 2);
      yield 0.62 / this.tempo;
    }
    yield 0.55 / this.tempo;
    this.pose = 'idle';
  }

  *pat_gears() {
    const { audio, fx, diff } = this.game;
    this.pose = 'cast';
    const gears = [
      { x: 220, y: 142, col: C.gold, ph: 0.0 },
      { x: 500, y: 96, col: C.cyan, ph: 0.35 },
      { x: 780, y: 142, col: C.magenta, ph: 0.7 },
    ];
    for (const g of gears) {
      fx.addRing(g.x, g.y, 8, 42, 0.55, g.col, 3);
      fx.addRing(g.x, g.y, 44, 12, 0.55, g.col, 1.5);
      fx.addGlowBurst?.(g.x, g.y, g.col);
    }
    audio.tick(); audio.laserWarn();
    yield 0.55 / this.tempo;
    const pulses = diff.id === 'hell' ? 4 : 3;
    for (let k = 0; k < pulses; k++) {
      for (let gi = 0; gi < gears.length; gi++) {
        const g = gears[gi];
        fx.addRing(g.x, g.y, 10, 40, 0.25, g.col, 2.5);
        this.ring(8, g.x, g.y, 86 + k * 15, g.ph + k * 0.42 + gi * 0.13, { type: 'orb', color: g.col, r: 4.2 });
      }
      this.aimFan(3, 0.32, 146 + k * 14, { type: 'orb', color: C.crimson, r: 3.8 });
      audio.shoot(); audio.tick();
      yield 0.78 / this.tempo;
    }
    yield 0.45 / this.tempo;
    this.pose = 'idle';
  }

  *pat_dash() {
    const { audio, fx } = this.game;
    this.facing = this.player.x >= this.x ? 1 : -1;
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1) this.facing = this.player.x >= this.x ? 1 : -1;
      const dir = this.facing;
      let tx;
      if (pass === 0) tx = dir > 0 ? ARENA_W - 54 : 54;
      else tx = dir > 0 ? ARENA_W - 60 : 60;
      // telegraph
      this.pose = 'cast';
      fx.addWarnLine(this.x, this.y - 26, tx, this.y - 26, 0.55, C.crimson, 3);
      fx.addWarnRect(Math.min(this.x, tx) - 10, GROUND_Y - 34, Math.abs(tx - this.x) + 20, 34, 0.55, C.magenta);
      audio.laserWarn();
      this.dashWarn = dir; this.dashWarnT = 0.55 / this.tempo;
      yield 0.55 / this.tempo;
      // dash
      this.contactHazard = true;
      audio.dash();
      yield* this.groundDash(tx, 560);
      this.contactHazard = false;
      this.dashWarn = 0;
      // shockwaves
      this.wave(this.x - 12, -1, 250, C.amber);
      this.wave(this.x + 12, 1, 250, C.amber);
      fx.dust(this.x, GROUND_Y, 10, 0, '#ffd0d8');
      fx.addShake(0.35);
      yield 0.38 / this.tempo;
    }
    this.pose = 'idle';
    yield 0.45 / this.tempo;
  }

  *pat_air1() {
    const { fx, audio } = this.game; const game = this.game;
    this.invulnerable = true; this.airborne = true;
    yield* this.riseTo(500, 96, 0.55);
    fx.addRing(500, 96, 12, 90, 0.4, C.cyan, 2.5);
    game.onBossAir(true, '星屑钟摆');
    yield 0.35;
    // A: pendulum curtain from three emitters
    this.pose = 'cast';
    const em = [{ x: 310, y: 58, col: C.cyan, ph: 0 }, { x: 500, y: 46, col: C.gold, ph: 2.094 }, { x: 690, y: 58, col: C.magenta, ph: 4.188 }];
    fx.addRing(310, 58, 6, 26, 0.3, C.cyan, 2); fx.addRing(500, 46, 6, 26, 0.3, C.gold, 2); fx.addRing(690, 58, 6, 26, 0.3, C.magenta, 2);
    for (let tick = 0; tick < 18; tick++) {
      for (let k = 0; k < 3; k++) {
        const e = em[k];
        const a = Math.PI / 2 + Math.sin(tick * 0.4 + e.ph) * 0.82;
        this.fire('star', e.x, e.y, a, 112 + (tick % 2) * 12, { color: e.col, r: 4.2 });
      }
      if (tick % 4 === 0) audio.shoot();
      yield 0.14 / this.tempo;
    }
    yield 0.3;
    // B: mid-height horizontal laser (slide under) + aimed volleys
    this.laser(24, GROUND_Y - 64, 0, ARENA_W - 48, 16, 1.0, 0.5, { color: C.violet });
    for (let v = 0; v < 4; v++) {
      this.aimFan(5, 0.6, 150, { type: 'star', color: C.gold, r: 4.2 }, 260);
      audio.shoot();
      yield 0.72;
    }
    // C: cross rings
    audio.clockToll(0, 1.3);
    fx.addRing(500, 96, 10, 70, 0.4, C.gold, 3);
    this.ring(18, 500, 96, 104, 0.1, { type: 'orb', color: C.gold, r: 4.2 });
    yield 0.34;
    this.ring(14, 500, 96, 132, 0.36, { type: 'star', color: C.cyan, r: 4.2 });
    yield 0.85;
    // descend → stagger
    game.onBossAir(false, '');
    yield* this.descendTo(GROUND_Y, 0.5);
    fx.dust(this.x, GROUND_Y, 10, 0, '#d8e8ff');
    fx.addShake(0.45);
    audio.land();
    this.endWithStagger(2.8);
  }

  // ============================== PHASE 2 PATTERNS ==============================
  *pat_spiral() {
    const { audio, fx } = this.game;
    this.pose = 'cast';
    this.facing = this.player.x >= this.x ? 1 : -1;
    const arms = this.game.diff.id === 'hell' ? 5 : 4;
    let ang = this.aimAngle(this.x, this.y - 24) + 0.3;
    const cols = [C.cyan, C.magenta, C.gold, C.violet, C.mint];
    for (let tick = 0; tick < 28; tick++) {
      for (let k = 0; k < arms; k++) {
        const a = ang + (k / arms) * TAU;
        this.fire('orb', this.x, this.y - 24, a, 108, { color: cols[k % cols.length], r: 4 });
      }
      ang += 0.108;
      if (tick % 10 === 5) { this.aimFan(3, 0.3, 152, { type: 'orb', color: C.crimson, r: 3.8 }); audio.shoot(); }
      if (tick % 6 === 0) { fx.addRing(this.x, this.y - 24, 4, 20, 0.15, C.cyan, 1.5); audio.shoot(); }
      yield 0.08 / this.tempo;
    }
    yield 0.5 / this.tempo;
    this.pose = 'idle';
  }

  *pat_rainDash() {
    const { audio, fx } = this.game;
    // dash 1
    this.pose = 'cast';
    let dir = this.player.x >= this.x ? 1 : -1;
    this.facing = dir;
    let tx = clamp(this.x + dir * 240, 50, ARENA_W - 50);
    fx.addWarnRect(Math.min(this.x, tx) - 10, GROUND_Y - 34, Math.abs(tx - this.x) + 20, 34, 0.48, C.magenta);
    audio.laserWarn();
    this.dashWarn = dir; this.dashWarnT = 0.48 / this.tempo;
    yield 0.48 / this.tempo;
    this.contactHazard = true;
    audio.dash();
    yield* this.groundDash(tx, 600);
    this.contactHazard = false;
    this.dashWarn = 0;
    this.wave(this.x - 10, -1, 260, C.magenta);
    this.wave(this.x + 10, 1, 260, C.magenta);
    fx.dust(this.x, GROUND_Y, 8, 0, '#ffd0e8');
    // falling stars around player
    const offs = [-95, 55, -35, 120, -150, 15, 85, -65, 140, -10];
    for (let i = 0; i < 9; i++) {
      const px = clamp(this.player.x + offs[i], 30, ARENA_W - 30);
      this.marker(px, 0.72, { color: i % 2 ? C.magenta : C.crimson, _markR: 12, vy: 0 });
      audio.tick();
      yield 0.19 / this.tempo;
    }
    yield 0.35 / this.tempo;
    // dash 2
    let dir2 = this.player.x >= this.x ? 1 : -1;
    this.facing = dir2;
    tx = clamp(this.x + dir2 * 300, 46, ARENA_W - 46);
    this.pose = 'cast';
    fx.addWarnRect(Math.min(this.x, tx) - 10, GROUND_Y - 34, Math.abs(tx - this.x) + 20, 34, 0.46, C.magenta);
    audio.laserWarn();
    this.dashWarn = dir2; this.dashWarnT = 0.46 / this.tempo;
    yield 0.46 / this.tempo;
    this.contactHazard = true;
    audio.dash();
    yield* this.groundDash(tx, 620);
    this.contactHazard = false;
    this.dashWarn = 0;
    this.wave(this.x - 10, -1, 280, C.amber);
    this.wave(this.x + 10, 1, 280, C.amber);
    this.ring(12, this.x, this.y - 24, 108, 0.2, { type: 'orb', color: C.gold, r: 4 });
    audio.shoot();
    yield 0.4 / this.tempo;
    this.pose = 'idle';
    yield 0.4 / this.tempo;
  }

  *pat_gearsLaser() {
    const { audio, fx } = this.game;
    this.pose = 'cast';
    const p = this.player;
    const g1 = { x: clamp(p.x - 190, 120, 420), y: 138, col: C.gold };
    const g2 = { x: clamp(p.x + 190, 580, 880), y: 138, col: C.magenta };
    for (const g of [g1, g2]) { fx.addRing(g.x, g.y, 8, 40, 0.5, g.col, 3); fx.addRing(g.x, g.y, 42, 12, 0.5, g.col, 1.5); }
    audio.laserWarn();
    yield 0.5 / this.tempo;
    // vertical laser at player's position
    const lx = clamp(this.player.x, 40, ARENA_W - 40);
    this.laser(lx, -6, Math.PI / 2, GROUND_Y + 12, 20, 0.95, 0.42, { color: C.violet });
    fx.addWarnRect(lx - 10, GROUND_Y - 4, 20, 6, 0.95, C.violet);
    // mid horizontal laser (slide under) – staggered
    this.laser(24, GROUND_Y - 62, 0, ARENA_W - 48, 16, 1.35, 0.42, { color: C.cyan });
    for (let k = 0; k < 3; k++) {
      for (const g of [g1, g2]) {
        fx.addRing(g.x, g.y, 10, 38, 0.25, g.col, 2.2);
        this.ring(10, g.x, g.y, 88 + k * 14, k * 0.3 + (g === g1 ? 0 : 0.16), { type: 'orb', color: g.col, r: 4.2 });
      }
      audio.shoot(); audio.tick();
      yield 0.72 / this.tempo;
    }
    yield 0.5 / this.tempo;
    this.pose = 'idle';
  }

  *pat_air2() {
    const { fx, audio } = this.game; const game = this.game;
    this.invulnerable = true; this.airborne = true;
    yield* this.riseTo(ARENA_W / 2, 98, 0.55);
    fx.addRing(this.x, 98, 12, 96, 0.4, C.violet, 2.5);
    game.onBossAir(true, '天球仪 · 星环');
    yield 0.35;
    this.pose = 'cast';
    // Wave 1: counter-rotating 3-arm spirals
    let aA = 0.2, aB = 0.9;
    for (let tick = 0; tick < 25; tick++) {
      for (let k = 0; k < 3; k++) {
        this.fire('orb', this.x, this.y - 16, aA + (k / 3) * TAU, 100, { color: C.cyan, r: 4 });
        this.fire('star', this.x, this.y - 16, aB + (k / 3) * TAU, 84, { color: C.magenta, r: 4 });
      }
      aA += 0.155; aB -= 0.128;
      if (tick % 5 === 0) audio.shoot();
      yield 0.085;
    }
    yield 0.3;
    // Wave 2: star rain with gaps
    const offs = [-110, 45, -30, 120, -75, 80, -140, 10, 105, -55];
    for (let i = 0; i < 10; i++) {
      const px = clamp(this.player.x + offs[i], 30, ARENA_W - 30);
      this.marker(px, 0.74, { color: i % 2 ? C.gold : C.crimson, _markR: 12 });
      if (i % 2 === 0) audio.tick();
      yield 0.18;
    }
    yield 0.35;
    // Wave 3: laser combo
    this.laser(24, GROUND_Y - 62, 0, ARENA_W - 48, 16, 1.0, 0.45, { color: C.violet });
    yield 0.3;
    for (let k = 0; k < 2; k++) {
      const lx = clamp(this.player.x + (k === 0 ? -70 : 70), 40, ARENA_W - 40);
      this.laser(lx, -6, Math.PI / 2, GROUND_Y + 12, 18, 0.82, 0.38, { color: C.magenta });
      yield 0.62;
    }
    yield 0.55;
    // Wave 4: final rings
    audio.clockToll(0, 1.25);
    this.ring(22, this.x, this.y - 16, 86, 0.15, { type: 'orb', color: C.gold, r: 4.2 });
    yield 0.36;
    this.ring(16, this.x, this.y - 16, 126, 0.42, { type: 'star', color: C.cyan, r: 4.2 });
    yield 0.85;
    game.onBossAir(false, '');
    yield* this.descendTo(GROUND_Y, 0.55);
    fx.dust(this.x, GROUND_Y, 12, 0, '#e0d8ff');
    fx.addShake(0.45);
    audio.land();
    this.endWithStagger(3.0);
  }

  // ============================== LAST SPELL ==============================
  *ls_wave1() {
    // 星环螺旋: counter-rotating arms + aimed star fans
    const { audio, fx } = this.game;
    this.pose = 'lastspell';
    let angA = 0.1, angB = 0.5;
    const m = this.game.diff.id === 'hell' ? 4 : 3;
    for (let tick = 0; tick < 54; tick++) {
      for (let k = 0; k < m; k++) this.fire('orb', this.x, this.y - 14, angA + (k / m) * TAU, 102, { color: tick % 2 ? C.gold : C.magenta, r: 4 });
      angA += 0.128;
      if (tick % 2 === 0) {
        for (let k = 0; k < m; k++) this.fire('star', this.x, this.y - 14, angB + (k / m) * TAU, 88, { color: C.violet, r: 4.2 });
        angB -= 0.105;
      }
      if (tick % 13 === 5) { this.aimFan(5, 0.6, 150, { type: 'star', color: C.crimson, r: 4.4 }, 260); audio.shoot(); }
      if (tick % 4 === 0) audio.shoot();
      if (tick % 6 === 0) { fx.addRing(this.x, this.y - 14, 8, 56, 0.3, C.gold, 2); }
      yield 0.095;
    }
  }

  *ls_wave2() {
    // 十二时之雨: twelve clock positions each tick a 6-way burst, plus falling stars
    const { audio, fx } = this.game;
    this.pose = 'lastspell';
    const offs = [-70, 50, -20, 90, -110, 30, 70, -50, 10, 100, -90, 0];
    const cols = [C.gold, C.cyan, C.magenta];
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * TAU - Math.PI / 2;
      const ex = ARENA_W / 2 + Math.cos(a) * 250, ey = 148 + Math.sin(a) * 96;
      fx.addRing(ex, ey, 6, 34, 0.35, cols[h % 3], 2.5);
      audio.tick();
      this.ring(6, ex, ey, 104, a + 0.4 + h * 0.12, { type: 'orb', color: cols[h % 3], r: 4.2 });
      const px = clamp(this.player.x + offs[h], 30, ARENA_W - 30);
      this.marker(px, 0.85, { color: h % 2 ? C.crimson : C.magenta, _markR: 12 });
      if (h % 3 === 0) audio.shoot();
      yield 0.4;
    }
  }

  *ls_wave3() {
    // 时针·分针: sweeping vertical pairs + horizontal sweep (slide) + slow rings
    const { audio, fx } = this.game;
    this.pose = 'lastspell';
    for (let r = 0; r < 3; r++) {
      const p = this.player.x;
      const x1 = clamp(p - 82, 26, ARENA_W - 26), x2 = clamp(p + 82, 26, ARENA_W - 26);
      this.laser(x1, -6, Math.PI / 2, GROUND_Y + 12, 18, 0.85, 0.42, { color: C.violet });
      this.laser(x2, -6, Math.PI / 2, GROUND_Y + 12, 18, 0.95, 0.42, { color: C.violet });
      this.laser(24, GROUND_Y - 60, 0, ARENA_W - 48, 16, 1.3, 0.42, { color: C.cyan });
      this.ring(14, ARENA_W / 2, 92, 86 + r * 10, r * 0.5, { type: 'star', color: C.gold, r: 4.4 });
      audio.clockToll(0, 1.35);
      yield 1.75;
    }
  }

  *ls_wave4() {
    // 终焉之钟: three grand pulses then a slow final ring
    const { audio, fx, game } = this.game;
    this.pose = 'lastspell';
    for (let p = 0; p < 3; p++) {
      fx.addRing(this.x, this.y - 12, 14, 74 + p * 24, 0.5, p === 2 ? C.gold : C.magenta, 4);
      fx.addShake(0.3);
      audio.clockToll(0, 1.0 + p * 0.08);
      this.ring(18, this.x, this.y - 12, 82 + p * 12, p * 0.35, { type: 'orb', color: p === 2 ? C.gold : C.magenta, r: 5 });
      this.ring(10, this.x, this.y - 12, 62 + p * 10, p * 0.35 + 0.31, { type: 'star', color: C.cyan, r: 4.2 });
      this.aimFan(5, 0.6, 146 + p * 8, { type: 'pendulum', color: C.crimson, r: 4.4 }, 260);
      audio.shoot();
      yield 0.78;
    }
    audio.clockToll(0, 0.86);
    fx.flashScreen(0.55, '#ffe9b0');
    fx.addShake(0.7);
    this.ring(24, this.x, this.y - 12, 76, 0.2, { type: 'star', color: C.gold, r: 5 });
    yield 1.3;
  }

  // ============================== rendering ==============================
  draw(ctx, t) {
    const fx = this.game.fx;
    const airDy = this.airborne ? Math.sin(t * 2.4) * 4 : 0;
    // shadow
    const hk = clamp(1 - (GROUND_Y - this.y) / 220, 0.28, 1);
    ctx.save();
    ctx.globalAlpha = 0.34 * hk;
    ctx.fillStyle = '#0a0620';
    ctx.beginPath(); ctx.ellipse(Math.round(this.x), GROUND_Y + 2, 17 * hk + 5, 4, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // aura & orbiting gear-stars when airborne / phase 2
    const aura = this.airborne ? 1 : this.phase >= 2 ? 0.55 : 0.25;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const auraCol = this.state === 'lastspell' ? C.violet : this.phase >= 2 ? C.magenta : C.gold;
    drawGlow(ctx, auraCol, this.x, this.y - 24 + airDy, 2.6 * aura + 1.0, 0.35 * aura);
    if (this.airborne || this.state === 'lastspell') {
      const cy = this.y - 24 + airDy;
      for (let k = 0; k < 8; k++) {
        const a = t * (this.state === 'lastspell' ? 1.5 : 0.9) + (k / 8) * TAU;
        const rx = 40, ry = 15;
        const px = Math.round(this.x + Math.cos(a) * rx), py = Math.round(cy + Math.sin(a) * ry);
        ctx.fillStyle = (k % 2 ? C.gold : C.cyan);
        ctx.fillRect(px - 2, py, 5, 1); ctx.fillRect(px, py - 2, 1, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(px, py, 1, 1);
      }
      if (this.state === 'lastspell') {
        // giant clock hands behind her
        const R = 46;
        ctx.strokeStyle = 'rgba(255,214,96,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.x, cy, R, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,246,232,0.7)';
        const a1 = t * 1.2, a2 = -t * 2.1;
        ctx.beginPath(); ctx.moveTo(this.x, cy); ctx.lineTo(this.x + Math.cos(a1) * R * 0.8, cy + Math.sin(a1) * R * 0.8); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(this.x, cy); ctx.lineTo(this.x + Math.cos(a2) * R * 0.55, cy + Math.sin(a2) * R * 0.55); ctx.stroke();
      }
    }
    ctx.restore();

    const pose = this.pose;
    const frame = Math.floor(this.animT * (pose === 'idle' ? 3.0 : 7.0)) % 2;
    let sp = getEstelle(pose, frame);
    if (this.hitFlash > 0.4) sp = getTinted(sp, '#ffffff');
    else if (this.hitFlash > 0.15) sp = getTinted(sp, '#ffd7e6');
    const flip = this.facing < 0 ? -1 : 1;
    drawCharacter(ctx, sp, this.x, this.y + airDy, flip, 1);
    // stagger / break dizzy stars
    if (this.state === 'stagger' || this.state === 'break') {
      ctx.save();
      for (let k = 0; k < 3; k++) {
        const a = t * 4.5 + k * TAU / 3;
        const px = Math.round(this.x + Math.cos(a) * 16), py = Math.round(this.y + airDy - 58 + Math.sin(a) * 4);
        ctx.fillStyle = this.state === 'break' ? '#ffb347' : '#ffe066';
        ctx.fillRect(px - 2, py, 5, 1); ctx.fillRect(px, py - 2, 1, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(px, py, 1, 1);
      }
      ctx.restore();
    }
  }
}