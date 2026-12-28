import {
  ARENA_W, GROUND_Y, PLAYER, COMBO, AIR_COMBO, STYLE_DECAY, STYLE_RANKS,
} from './constants.js';
import { clamp } from '../core/math.js';

const P = PLAYER;

export function applyMovement(ps, inp, dt) {
  ps.stateTime += dt;
  ps.jumpBuffer -= dt;
  ps.dashCd -= dt;
  ps.slideCd -= dt;
  if (inp.jumpP) ps.jumpBuffer = P.jumpBuffer;
  if (ps.onGround) ps.coyote = P.coyote; else ps.coyote -= dt;

  const locked = ps.state === 'dead' || ps.state === 'hurt' || ps.state === 'burst' || ps.state === 'dodge';
  const move = locked ? 0 : inp.move;

  // ---- dash start
  if (!locked && inp.dashP && ps.dashCd <= 0 && ps.state !== 'dash' && (ps.onGround || !ps.airDashUsed)) {
    const dir = inp.move !== 0 ? inp.move : ps.facing;
    ps.state = 'dash'; ps.stateTime = 0; ps.dashDir = dir; ps.facing = dir;
    ps.vx = dir * P.dashSpeed; ps.vy = 0;
    ps.dashCd = P.dashCd;
    if (!ps.onGround) ps.airDashUsed = true;
    ps.justDashed = true;
    ps.coyote = 0;
  }

  // ---- jump (with buffer + coyote + double jump)
  if (!locked && ps.state !== 'dash' && ps.jumpBuffer > 0) {
    const groundOk = ps.onGround || (ps.coyote > 0 && ps.jumpsUsed === 0);
    if (groundOk) {
      ps.vy = -P.jumpVel; ps.onGround = false; ps.coyote = 0; ps.jumpBuffer = 0; ps.jumpsUsed = 1;
      ps.state = 'jump'; ps.stateTime = 0; ps.jumpCut = false; ps.justJumped = true;
      if (ps._wasSlide) { ps.slideCd = 0.18; ps._wasSlide = false; }
    } else if (ps.jumpsUsed < 2) {
      ps.vy = -P.doubleJumpVel; ps.jumpsUsed = 2; ps.jumpBuffer = 0; ps.jumpCut = false;
      ps.state = 'jump'; ps.stateTime = 0; ps.justDoubleJumped = true;
    }
  }

  // ---- slide start (ground) or fast-fall (air)
  if (!locked && inp.down && ps.state !== 'dash') {
    if (ps.onGround && ps.slideCd <= 0 && (ps.state === 'idle' || ps.state === 'run')) {
      ps.state = 'slide'; ps.stateTime = 0;
      ps.facing = inp.move !== 0 ? inp.move : ps.facing;
      ps.vx = ps.facing * P.slideSpeed;
      ps.slideCd = P.slideCd;
      ps.justSlid = true;
    }
  }

  // ---- state movement
  if (ps.state === 'dash') {
    ps.vx = ps.dashDir * P.dashSpeed;
    ps.vy = 0;
    if (ps.stateTime >= P.dashTime) {
      ps.state = ps.onGround ? 'run' : 'fall';
      ps.stateTime = 0;
      ps.vx = ps.dashDir * P.runSpeed * 1.05;
    }
  } else if (ps.state === 'slide') {
    if (!ps.onGround || ps.stateTime >= P.slideTime) {
      ps.state = ps.onGround ? 'idle' : 'fall';
      ps.stateTime = 0; ps._wasSlide = false;
      if (ps.state === 'idle') { ps.vx *= 0.55; ps.slideCd = Math.max(ps.slideCd, 0.12); }
    } else {
      const k = ps.stateTime / P.slideTime;
      ps.vx = ps.facing * P.slideSpeed * (1 - 0.45 * k);
      ps._wasSlide = true;
      if (inp.move === -ps.facing && ps.stateTime > 0.12) { /* keep momentum */ }
    }
  } else if (ps.state === 'dodge') {
    const k = clamp(ps.stateTime / P.dodgeTime, 0, 1);
    ps.vx = ps.dodgeDir * 250 * (1 - 0.72 * k);
    if (ps.stateTime >= P.dodgeTime) {
      ps.state = ps.onGround ? 'idle' : 'fall';
      ps.stateTime = 0;
      ps.vx *= 0.4;
    }
  } else if (ps.state === 'hurt') {
    ps.vx = ps.vx * Math.pow(0.02, dt);
    if (ps.stateTime >= ps.hurtT) { ps.state = ps.onGround ? 'idle' : 'fall'; ps.stateTime = 0; }
  } else if (ps.state === 'burst') {
    ps.vx *= Math.pow(0.001, dt);
    if (ps.stateTime >= 0.34) { ps.state = ps.onGround ? 'idle' : 'fall'; ps.stateTime = 0; }
  } else if (ps.state === 'attack') {
    const target = move * 42;
    ps.vx += (target - ps.vx) * Math.min(1, dt * 18);
  } else if (ps.state === 'airattack') {
    const target = move * 150;
    ps.vx += (target - ps.vx) * Math.min(1, dt * 8);
  } else {
    const target = move * P.runSpeed;
    const acc = ps.onGround ? P.accelGround : P.accelAir;
    if (move !== 0) {
      ps.facing = move;
      if (ps.vx < target) ps.vx = Math.min(target, ps.vx + acc * dt);
      else if (ps.vx > target) ps.vx = Math.max(target, ps.vx - acc * dt);
    } else {
      const fric = ps.onGround ? P.frictionGround : P.frictionAir;
      if (ps.vx > 0) ps.vx = Math.max(0, ps.vx - fric * dt);
      else if (ps.vx < 0) ps.vx = Math.min(0, ps.vx + fric * dt);
    }
  }

  // ---- gravity
  if (ps.state === 'dash' || ps.state === 'slide') {
    ps.vy = 0;
  } else if (ps.state !== 'hurt' || !ps.onGround) {
    let g = P.gravity;
    if (ps.state === 'airattack') g *= 0.32;
    if (ps.state === 'dodge') g *= 0.85;
    if (ps.vy < 0) {
      if (inp.jumpHeld && ps.state === 'jump') g *= P.gravHoldMul;
    } else g *= P.gravFallMul;
    if (ps.state === 'hurt' && ps.onGround) g = 0;
    ps.vy += g * dt;
    if (inp.down && !ps.onGround && ps.state !== 'airattack' && ps.state !== 'dodge' && ps.vy < 420) ps.vy += 900 * dt;
    if (ps.vy > P.maxFall) ps.vy = P.maxFall;
    if (ps.vy < 0 && !inp.jumpHeld && ps.state === 'jump' && !ps.jumpCut && ps.stateTime > 0.02) {
      ps.vy *= 0.5; ps.jumpCut = true;
    }
  }

  // ---- integrate
  ps.x += ps.vx * dt;
  if (ps.x < 14) { ps.x = 14; if (ps.vx < 0) ps.vx = 0; }
  if (ps.x > ARENA_W - 14) { ps.x = ARENA_W - 14; if (ps.vx > 0) ps.vx = 0; }
  const prevGround = ps.onGround;
  ps.y += ps.vy * dt;
  if (ps.y >= GROUND_Y) {
    ps.y = GROUND_Y;
    if (!prevGround) { ps.justLanded = true; ps.jumpCut = false; }
    ps.vy = 0;
    ps.onGround = true;
    ps.jumpsUsed = 0;
    ps.airDashUsed = false;
    ps.coyote = P.coyote;
    if (ps.state === 'fall' || ps.state === 'jump') { ps.state = 'idle'; ps.stateTime = 0; }
    if (ps.state === 'airattack') { ps.state = 'idle'; ps.stateTime = 0; ps.landedCancel = true; }
    if (ps.state === 'dodge' && ps.stateTime > 0.06) { ps.state = 'idle'; ps.stateTime = 0; ps.vx *= 0.3; }
  } else {
    ps.onGround = false;
  }

  if (ps.state === 'idle' || ps.state === 'run' || ps.state === 'jump' || ps.state === 'fall') {
    if (ps.onGround) ps.state = Math.abs(ps.vx) > 24 ? 'run' : 'idle';
    else ps.state = ps.vy < -30 ? 'jump' : 'fall';
  }
}

export class Player {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 240; this.y = GROUND_Y; this.vx = 0; this.vy = 0; this.facing = 1;
    this.onGround = true; this.state = 'idle'; this.stateTime = 0;
    this.jumpsUsed = 0; this.coyote = 0; this.jumpBuffer = 0; this.jumpCut = false;
    this.dashCd = 0; this.slideCd = 0; this.airDashUsed = false; this.dashDir = 1; this.dodgeDir = -1;
    this.hp = P.maxHp; this.maxHp = P.maxHp;
    this.burst = 1; this.dodgeSlots = [P.dodgeSlots, 0]; // [available, fractional regen timer]
    this.invuln = 0; this.hurtT = 0.34;
    this.attackStep = 0; this.attackHit = false; this.airAttack = false; this.comboTimer = 0; this.attackStartTime = 0;
    this.dodgeAbsorbed = false; this.dead = false;
    this.invulnFlash = 0;
    this._wasSlide = false;
    // stats
    this.hitsTaken = 0; this.totalHits = 0; this.maxHits = 0; this.hitChain = 0; this.chainTimer = 0;
    this.style = 0; this.styleRank = 0; this.maxRank = 0; this.styleIdle = 0;
    this.dmgDealt = 0; this.burstsUsed = 0; this.perfectDodges = 0; this.grazes = 0; this.revives = 0;
    this.attackSerial = 0;
  }

  get dodgeReady() { return this.dodgeSlots[0] > 0; }
  get dodgeActive() { return this.state === 'dodge' && this.stateTime <= P.dodgeInvuln && !this.dead; }
  get invulnerable() { return this.invuln > 0 || this.dodgeActive || this.dead || this.state === 'burst'; }

  hurtCircle() {
    const low = this.state === 'slide';
    return { x: this.x, y: this.y - (low ? 5 : 13), r: 4.5 };
  }

  addStyle(pts, game) {
    if (pts <= 0) return;
    this.style = Math.min(9999, this.style + pts);
    this.styleIdle = 1.1;
    let r = 0;
    while (r + 1 < STYLE_RANKS.length && this.style >= STYLE_RANKS[r + 1].need) r++;
    if (r > this.styleRank) {
      this.styleRank = r;
      this.maxRank = Math.max(this.maxRank, r);
      game.onStyleRankUp(r);
    } else if (r < this.styleRank - 1) {
      this.styleRank = Math.max(r, 0);
    }
  }

  addBurst(v) {
    const before = this.burst;
    this.burst = Math.min(P.burstMax, this.burst + v);
    return before < 1 && this.burst >= 1;
  }

  step(dt, inp, game) {
    if (this.dead) return;
    this.invuln = Math.max(0, this.invuln - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.chainTimer = Math.max(0, this.chainTimer - dt);
    if (this.chainTimer <= 0) this.hitChain = 0;
    // dodge regen
    if (this.dodgeSlots[0] < P.dodgeSlots) {
      this.dodgeSlots[1] += dt;
      if (this.dodgeSlots[1] >= P.dodgeRegen) { this.dodgeSlots[1] = 0; this.dodgeSlots[0]++; if (this.dodgeSlots[0] >= P.dodgeSlots) this.dodgeSlots[1] = 0; }
    }
    // style decay
    this.styleIdle -= dt;
    if (this.styleIdle <= 0) {
      this.style = Math.max(0, this.style - STYLE_DECAY * dt);
      let r = 0;
      while (r + 1 < STYLE_RANKS.length && this.style >= STYLE_RANKS[r + 1].need) r++;
      this.styleRank = Math.max(0, Math.min(this.styleRank, r));
    }

    const inAttack = this.state === 'attack' || this.state === 'airattack';

    // ---- burst
    if (inp.burstP && this.burst >= 1 && this.state !== 'hurt' && this.state !== 'dodge' && this.state !== 'dash') {
      this.burst -= 1; this.burstsUsed++;
      this.state = 'burst'; this.stateTime = 0; this.invuln = Math.max(this.invuln, 0.62);
      this.attackStep = 0; this.airAttack = false;
      game.onPlayerBurst();
      return;
    }
    // ---- dodge
    if (inp.dodgeP && this.dodgeReady && this.state !== 'hurt' && this.state !== 'dodge' && this.state !== 'burst' && this.state !== 'dash') {
      this.dodgeSlots[0]--;
      this.state = 'dodge'; this.stateTime = 0;
      this.dodgeDir = inp.move !== 0 ? inp.move : -this.facing;
      this.dodgeAbsorbed = false;
      this.vy = -175; this.onGround = false; this.airDashUsed = false;
      this.attackStep = 0; this.airAttack = false;
      game.onPlayerDodge();
    }
    // ---- attack start / chain
    if (inp.attackP && !this.dodgeActive && this.state !== 'hurt' && this.state !== 'burst' && this.state !== 'dodge' && this.state !== 'dash' && this.state !== 'dead') {
      if (this.onGround) {
        if (this.state === 'attack' && !this.attackHit && this.stateTime < COMBO[this.attackStep].cancel) {
          // buffer chain handled below
        } else if (this.state !== 'attack') {
          this.startAttack(0, false, inp, game);
        }
      } else if (this.state !== 'airattack' && this.state !== 'jump' && this.state !== 'fall' && this.state !== 'attack') {
        // ignore
      }
      if (!this.onGround && this.state !== 'airattack' && this.state !== 'attack' && this.state !== 'dodge') {
        this.startAttack(0, true, inp, game);
      }
    }

    // ---- attack progression
    if (this.state === 'attack') {
      const step = COMBO[this.attackStep];
      if (inp.attackP && this.stateTime >= step.cancel && this.attackStep < COMBO.length - 1) {
        if (inp.move !== 0) this.facing = inp.move;
        this.attackStep++; this.attackHit = false; this.stateTime = 0; this.attackStartTime = 0;
        this.attackSerial++;
        game.onSlashStart(this, this.attackStep, false);
      } else if (this.stateTime >= step.dur) {
        if (inp.attack && this.attackStep < COMBO.length - 1 && this.attackStep < 2) {
          if (inp.move !== 0) this.facing = inp.move;
          this.attackStep++; this.attackHit = false; this.stateTime = 0; this.attackStartTime = 0;
          this.attackSerial++;
          game.onSlashStart(this, this.attackStep, false);
        } else {
          this.state = 'idle'; this.stateTime = 0; this.attackStep = 0;
        }
      }
      if (this.state === 'attack') {
        const st = COMBO[this.attackStep];
        if (!this.attackHit && this.stateTime >= st.active[0] && this.stateTime <= st.active[1]) {
          const hb = { x: this.x + (this.facing > 0 ? st.reach : -st.reach - st.range), y: this.y - 42, w: st.range, h: 38 };
          const res = game.playerMeleeHit(hb, st, this.facing, false, this.attackStep);
          if (res !== 'none') this.attackHit = true;
        }
      }
    } else if (this.state === 'airattack') {
      const st = AIR_COMBO[this.attackStep];
      if (this.stateTime >= st.dur) {
        this.state = 'fall'; this.stateTime = 0; this.attackStep = 0;
      } else if (!this.attackHit && this.stateTime >= st.active[0] && this.stateTime <= st.active[1]) {
        const hb = { x: this.x + (this.facing > 0 ? st.reach : -st.reach - st.range), y: this.y - 44, w: st.range, h: 42 };
        const res = game.playerMeleeHit(hb, st, this.facing, true, this.attackStep);
        if (res !== 'none') {
          this.attackHit = true;
          if (res === 'hit') { this.jumpsUsed = Math.min(this.jumpsUsed, 1); this.airDashUsed = false; }
        }
      }
      if (inp.attackP && this.attackStep === 0 && this.stateTime >= 0.12 && this.state === 'airattack') {
        this.attackStep = 1; this.attackHit = false; this.stateTime = 0; this.attackStartTime = 0; this.attackSerial++;
        game.onSlashStart(this, 1, true);
      }
    }

    // ---- movement (shared with AI simulator)
    const wasDodge = this.state === 'dodge';
    applyMovement(this, inp, dt);

    // ---- movement event feedback
    if (this.justJumped) { this.justJumped = false; game.onPlayerJump(false); }
    if (this.justDoubleJumped) { this.justDoubleJumped = false; game.onPlayerJump(true); }
    if (this.justDashed) { this.justDashed = false; game.onPlayerDash(); }
    if (this.justSlid) { this.justSlid = false; game.onPlayerSlide(); }
    if (this.justLanded) { this.justLanded = false; game.onPlayerLand(); }
    if (wasDodge && this.state !== 'dodge') this.finishDodge(game);
    if (this.landedCancel) { this.landedCancel = false; this.attackStep = 0; }
    if (this.state === 'airattack' && this.onGround) { this.state = 'idle'; this.attackStep = 0; }
  }

  startAttack(step, air, inp, game) {
    if (inp && inp.move !== 0) this.facing = inp.move;
    this.state = air ? 'airattack' : 'attack';
    this.airAttack = air;
    this.attackStep = step; this.attackHit = false; this.stateTime = 0; this.attackStartTime = 0;
    this.attackSerial++;
    game.onSlashStart(this, step, air);
    if (!air) this.vx = this.facing * 96;
  }

  // returns true if damage applied
  takeHit(dmg, srcX, game) {
    if (this.invulnerable) return false;
    this.hp -= dmg;
    this.hitsTaken++;
    this.invuln = P.invulnAfterHit;
    this.hitChain = 0; this.chainTimer = 0;
    this.style = Math.max(0, this.style * 0.55);
    let r = 0;
    while (r + 1 < STYLE_RANKS.length && this.style >= STYLE_RANKS[r + 1].need) r++;
    this.styleRank = Math.min(this.styleRank, r);
    this.burst = Math.max(0, this.burst - 0.35);
    this.state = 'hurt'; this.stateTime = 0; this.hurtT = 0.34;
    this.attackStep = 0; this.airAttack = false;
    this.vx = (this.x < srcX ? -1 : 1) * 215; this.vy = -165; this.onGround = false;
    game.onPlayerHurt(srcX);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.state = 'dead'; game.onPlayerDown(); }
    return true;
  }

  onDodgeAbsorb(game) {
    if (this.dodgeAbsorbed) return;
    this.dodgeAbsorbed = true;
  }

  finishDodge(game) {
    if (this.dodgeAbsorbed) {
      this.dodgeAbsorbed = false;
      this.perfectDodges++;
      this.dodgeSlots[0] = Math.min(P.dodgeSlots, this.dodgeSlots[0] + 1);
      this.addBurst(1.0);
      this.addStyle(480, game);
      game.onPerfectDodge();
    }
  }
}