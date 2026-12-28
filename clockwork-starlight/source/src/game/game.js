import {
  VIEW_W, VIEW_H, ARENA_W, GROUND_Y, PLAYER, DIFFICULTY, STYLE_RANKS,
} from './constants.js';
import { clamp, lerp, rectsOverlap, TAU } from '../core/math.js';
import { Background } from './background.js';
import { BulletPool } from './bullets.js';
import { Fx, drawGlow } from './fx.js';
import { Player } from './player.js';
import { Boss } from './boss.js';
import { Camera } from './camera.js';
import { AutoPilot } from './ai.js';
import { UI } from './ui.js';
import { drawCharacter, getLumi } from './sprites.js';

const EMPTY_INPUT = {
  move: 0, down: false, jumpHeld: false, jumpP: false, attack: false, attackP: false,
  dashP: false, burstP: false, dodgeP: false,
};

export class Game {
  constructor(canvas, input, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.input = input;
    this.audio = audio;
    this.diff = Object.assign({}, DIFFICULTY.normal);
    this.bg = new Background();
    this.bullets = new BulletPool();
    this.fx = new Fx();
    this.player = new Player();
    this.boss = new Boss(this);
    this.cam = new Camera();
    this.auto = new AutoPilot(this);
    this.ui = new UI(this);

    this.state = 'title';
    this.pausedFrom = 'fight';
    this.diff = Object.assign({}, DIFFICULTY.normal);
    this.autoOn = false;
    this.elapsed = 0;
    this.stateT = 0;
    this.animT = 0;
    this.ghostT = 0;
    this.grazeSfxT = 0;
    this.bossLagHp = this.boss.hp;
    this.bossLagDelay = 0;
    this.ending = null;
    this.endTimer = 0;
    this.endShown = false;
    this._lastHitDmg = 0;
    this.lastTs = 0;
    this.frames = 0;
    this.fps = 60;
    this._fpsAcc = 0; this._fpsN = 0;
    this.debug = false;
    this.loop = this.loop.bind(this);
    this.ui.showTitle();
    requestAnimationFrame(this.loop);
  }

  // ============================== flow control ==============================
  startRun(diffId, auto) {
    this.diff = Object.assign({}, DIFFICULTY[diffId]);
    this.autoOn = !!auto;
    this.state = 'intro';
    this.stateT = 0;
    this.ending = null; this.endTimer = 0; this.endShown = false;
    this.elapsed = 0;
    this.ghostT = 0;
    this.fx = new Fx();
    this.bullets.clear();
    this.player.reset();
    this.boss.reset();
    this.bossLagHp = this.boss.hp;
    this.bossLagDelay = 0;
    this.auto.reset();
    this.cam.reset();
    this.audio.setDuck(1, 0.05);
    this.audio.setLayers({ base: 1, phase2: 0, lastspell: 0 }, 0.25);
    this.bg.setMood(0, true); this.bg.finale = 0; this.bg.flashClock = 0;
    this.ui.hideResult(); this.ui.hideTitle(); this.ui.showHud(diffId, this.autoOn);
    this.ui.setPhase(1); this.ui.setWarning(false); this.ui.hideBanner(true); this.ui.hideCutin(true);
    this.ui.showPause(false);
    this.boss.beginIntro();
    this.cam.snap(500, 180, 1.0);
  }

  restart() {
    this.startRun(this.diff.id, this.autoOn);
  }

  backToTitle() {
    this.state = 'title';
    this.ending = null; this.endShown = false;
    this.bullets.clear();
    this.fx = new Fx();
    this.player.reset();
    this.boss.reset();
    this.cam.reset();
    this.bg.setMood(0, true); this.bg.finale = 0; this.bg.flashClock = 0;
    this.audio.setDuck(1, 0.05);
    this.audio.setLayers({ base: 1, phase2: 0, lastspell: 0 }, 0.3);
    this.ui.hideCutin(true);
    this.ui.hideBanner(true);
    this.ui.setWarning(false);
    this.ui.showPause(false);
    this.ui.showTitle();
  }

  togglePause() {
    if (this.state === 'fight' || this.state === 'intro') {
      this.pausedFrom = this.state;
      this.state = 'paused';
      this.ui.showPause(true);
      this.audio.setDuck(0.3, 0.08);
      this.audio.uiMove();
    } else if (this.state === 'paused') {
      this.state = this.pausedFrom;
      this.ui.showPause(false);
      this.audio.setDuck(1, 0.1);
      this.audio.uiConfirm();
    }
  }

  toggleAuto() {
    if (!['intro', 'fight', 'paused'].includes(this.state)) return;
    this.autoOn = !this.autoOn;
    this.auto.reset();
    this.ui.setAuto(this.autoOn);
    this.ui.toast(this.autoOn ? 'AI 托管已开启 — 自动识弹演示' : 'AI 托管已关闭 — 手动操作');
    this.audio.uiMove();
  }

  toggleMute() {
    const m = this.audio.toggleMute();
    this.ui.setMuted(m);
    this.ui.toast(m ? '已静音 (M)' : '声音已开启 (M)');
  }

  controlLocked() {
    return this.state !== 'fight' || !!this.ending || this.player.dead;
  }

  mapInput(raw) {
    return {
      move: (raw.right ? 1 : 0) - (raw.left ? 1 : 0),
      down: raw.down,
      jumpHeld: raw.jump || raw.up,
      jumpP: raw.jumpP,
      attack: raw.attack,
      attackP: raw.attackP,
      dashP: raw.dashP,
      burstP: raw.burstP,
      dodgeP: raw.dodgeP,
    };
  }

  // ============================== main loop ==============================
  loop(ts) {
    requestAnimationFrame(this.loop);
    const now = ts / 1000;
    let dtReal = this.lastTs > 0 ? now - this.lastTs : 1 / 60;
    this.lastTs = now;
    if (dtReal > 0.06) dtReal = 0.06;
    this.frames++;
    this._fpsAcc += dtReal; this._fpsN++;
    if (this._fpsAcc >= 0.5) { this.fps = this._fpsN / this._fpsAcc; this._fpsAcc = 0; this._fpsN = 0; }
    this.animT += dtReal;
    this.update(dtReal);
    this.render();
    this.input.clearEdges();
  }

  update(dtReal) {
    const inp = this.input;
    if (inp.pressed('mute')) this.toggleMute();

    if (this.state === 'title') {
      if (inp.pressed('left') || inp.pressed('right')) {
        this.ui.selectedDiff = this.ui.selectedDiff === 'normal' ? 'hell' : 'normal';
        this.audio.init(); this.audio.uiMove();
        this.ui.refreshTitle();
      }
      if (inp.pressed('confirm')) { this.audio.init(); this.audio.uiConfirm(); this.startRun(this.ui.selectedDiff, false); return; }
      if (inp.pressed('auto')) { this.audio.init(); this.audio.uiConfirm(); this.startRun(this.ui.selectedDiff, true); return; }
      this.boss.update(dtReal);
      this.bg.update(dtReal);
      this.fx.update(dtReal);
      this.updateCamera(dtReal);
      this.ui.update(dtReal, this.state);
      return;
    }

    if (this.state === 'paused') {
      if (inp.pressed('pause') || inp.pressed('confirm')) this.togglePause();
      else if (inp.pressed('restart')) { this.audio.uiConfirm(); this.restart(); }
      else if (inp.pressed('auto')) this.toggleAuto();
      this.ui.update(dtReal, this.state);
      return;
    }

    if (this.state === 'result') {
      if (inp.pressed('restart') || inp.pressed('confirm')) { this.audio.uiConfirm(); this.restart(); return; }
      if (inp.pressed('pause')) { this.audio.uiBack(); this.backToTitle(); return; }
      this.boss.update(dtReal);
      this.bg.update(dtReal);
      this.fx.update(dtReal);
      this.updateCamera(dtReal);
      this.ui.update(dtReal, this.state);
      return;
    }

    // intro / fight
    if (inp.pressed('pause')) { this.togglePause(); return; }
    if (inp.pressed('auto')) this.toggleAuto();
    this.stateT += dtReal;

    let scale = 1;
    if (this.fx.hitstop > 0) {
      this.fx.hitstop = Math.max(0, this.fx.hitstop - dtReal);
      scale = 0;
    } else if (this.fx.slowmo > 0) {
      this.fx.slowmo = Math.max(0, this.fx.slowmo - dtReal);
      scale = this.fx.slowmoScale;
    }
    const dt = dtReal * scale;
    if (dt > 0) {
      if (this.state === 'fight') {
        this.elapsed += this.ending ? 0 : dt;
        let pin;
        if (this.autoOn) pin = this.auto.think(dt);
        else pin = this.mapInput(this.input.snapshot());
        if (this.controlLocked()) pin = EMPTY_INPUT;
        this.player.step(dt, pin, this);
        this.updatePlayerFx(dt);
      }
      this.boss.update(dt);
      this.bullets.update(dt, (b) => this.onMarkerConvert(b));
      if (this.state === 'fight') this.collisions(dt);
      this.fx.update(dt);
      this.bg.update(dt);
      this.updateBossLag(dt);
    }
    if (this.ending && !this.endShown) {
      this.endTimer -= dtReal;
      if (this.endTimer <= 0) this.showResult();
    }
    this.updateCamera(dtReal);
    this.ui.update(dtReal, this.state);
  }

  updateCamera(dtReal) {
    const [x, y, z, rate] = this.cameraGoal();
    this.cam.update(dtReal, x, y, z, rate);
  }

  cameraGoal() {
    const p = this.player, boss = this.boss, t = this.bg.t;
    if (this.state === 'title') return [500 + Math.sin(t * 0.17) * 130, 180, 1.0, 2.2];
    if (this.state === 'intro') {
      if (this.stateT < 1.75) return [clamp(boss.x - 150, 320, 680), 170, 1.24, 5.5];
      return [500, 180, 1.0, 3.0];
    }
    if (this.ending === 'win') return [clamp((p.x + boss.x) / 2, 320, 680), 172, 1.14, 2.2];
    if (this.ending === 'defeat') return [clamp(p.x, 320, 680), 178, 1.16, 2.4];
    if (boss.state === 'lastspell') return [500, 168, 1.08, 2.6];
    if (boss.state === 'transition') return [clamp(boss.x, 320, 680), 158, 1.16, 2.8];
    if (boss.airborne) return [clamp(lerp(p.x, boss.x, 0.45), 320, 680), 166, 1.05, 3.4];
    if (boss.state === 'break' || boss.state === 'stagger') {
      return [clamp((p.x + boss.x) / 2, 320, 680), 180, 1.07, 4.5];
    }
    return [clamp(p.x * 0.62 + boss.x * 0.38, 320, 680), 180, 1.0, 4.0];
  }

  // ============================== per-step systems ==============================
  updatePlayerFx(dt) {
    const p = this.player, fx = this.fx;
    this.ghostT -= dt;
    if (this.ghostT <= 0) {
      const st = p.state;
      let color = null, life = 0.16, interval = 0.05;
      if (st === 'dash') { color = '#9fd8ff'; interval = 0.028; }
      else if (st === 'dodge') { color = '#ffe9a8'; interval = 0.04; life = 0.2; }
      else if (st === 'burst') { color = '#9ff0ff'; interval = 0.04; }
      else if (st === 'slide') { color = '#bfe9ff'; interval = 0.065; life = 0.2; }
      else if (st === 'airattack') { color = '#ffe9a8'; interval = 0.05; }
      if (color) {
        this.ghostT = interval;
        const pose = this.playerPose(p);
        fx.addAfterimage(getLumi(pose.name, pose.frame), p.x, p.y, p.facing < 0 ? -1 : 1, color, life);
      } else {
        this.ghostT = 0.02;
      }
    }
  }

  updateBossLag(dt) {
    if (this.boss.hp >= this.bossLagHp) { this.bossLagHp = this.boss.hp; this.bossLagDelay = 0.55; }
    else if (this.bossLagDelay > 0) this.bossLagDelay -= dt;
    else this.bossLagHp = Math.max(this.boss.hp, this.bossLagHp - this.boss.maxHp * 0.3 * dt);
  }

  onMarkerConvert(b) {
    this.audio.shoot();
    this.fx.addRing(b.x, -4, 4, 24, 0.22, b.color, 2.5);
  }

  collisions(dt) {
    const p = this.player, boss = this.boss, bl = this.bullets;
    const pc = p.hurtCircle();
    const dmg = this.diff.playerDmg;
    const active = bl.active;
    for (let i = active.length - 1; i >= 0; i--) {
      const b = active[i];
      if (!b) continue;
      if (b.type === 'laser') {
        if (!b._fired && b.t >= b.warn) {
          b._fired = true;
          this.audio.laserFire();
          this.fx.addShake(0.14);
          drawLaserFx(this.fx, b, 510);
        }
        continue;
      }
      if (b.type === 'marker') continue;
      if (!b.graze && bl.near(b, pc.x, pc.y, PLAYER.grazeRadius)) {
        b.graze = true;
        p.grazes++;
        p.addStyle(14, this);
        p.addBurst(0.03);
        this.grazeSfxT -= 1;
        if (this.grazeSfxT <= 0) { this.grazeSfxT = 5; this.audio.graze(); }
        if (b.type !== 'wave') {
          this.fx.spawn({ x: b.x, y: b.y, life: 0.22, size: 1.5, color: '#ffffff', kind: 1, vy: -24, add: true, drag: 0.9 });
        }
      }
      if (bl.hits(b, pc.x, pc.y, pc.r + 0.25)) {
        if (p.dodgeActive) {
          p.onDodgeAbsorb(this);
          this.removeBulletAt(i, true, true);
          p.addStyle(30, this);
          this.fx.addRing(pc.x, pc.y, 8, 46, 0.28, '#9ff0ff', 2.5);
          continue;
        }
        if (p.invulnerable) continue;
        const d = dmg[b.dmg] ?? dmg.bullet;
        const srcX = (b.type === 'wave' || b.type === 'laser') ? boss.x : b.x;
        const hx = b.type === 'laser' ? pc.x : b.x, hy = b.type === 'laser' ? pc.y : b.y;
        this.removeBulletAt(i, false, false);
        this.hitPlayer(d, srcX, hx, hy);
        if (p.dead) break;
        if (i > active.length) i = active.length;
      }
    }
    if (!p.dead && boss.contactHazard && !p.invulnerable) {
      const bb = boss.bodyBox();
      const low = p.state === 'slide';
      const pr = { x: p.x - 6, y: p.y - (low ? 10 : 24), w: 12, h: low ? 10 : 24 };
      if (rectsOverlap(bb, pr)) this.hitPlayer(dmg.dash, boss.x, p.x, p.y - 14);
    }
  }

  removeBulletAt(i, purify, absorbed) {
    const active = this.bullets.active;
    const b = active[i];
    if (!b) return;
    if (purify) this.fx.purify(b.x, b.y, b.color || '#fff6e8', this.player.x, this.player.y - 14);
    else this.fx.burst(b.x, b.y, 4, { colors: [b.color || '#fff6e8', '#ffffff'], s0: 30, s1: 110, life: 0.3, size: 1.6, grav: 0 });
    b.alive = false;
    const last = active.pop();
    if (i < active.length) active[i] = last;
    if (absorbed) this.audio.tick();
  }

  hitPlayer(dmg, srcX, hx, hy) {
    const p = this.player;
    if (p.invulnerable || p.dead) return;
    if (this.autoOn) dmg = Math.max(1, Math.round(dmg * 0.8));
    this._lastHitDmg = dmg;
    this.hitPos = { x: hx, y: hy };
    p.takeHit(dmg, srcX, this);
  }

  onPlayerHurt(srcX) {
    const p = this.player;
    const hp = this.hitPos || { x: p.x, y: p.y - 14 };
    this.fx.flashScreen(0.3, '#ff4d6d');
    this.fx.addShake(0.82);
    this.fx.hitstopFrames(0.09);
    this.fx.burst(p.x, p.y - 14, 16, { colors: ['#ff6b8a', '#ffffff', '#ffd0d8'], s0: 70, s1: 220, life: 0.5, size: 2.2, grav: 160 });
    this.fx.addRing(hp.x, hp.y, 6, 54, 0.32, '#ff4d6d', 3);
    this.fx.addText('-' + Math.round(this._lastHitDmg), p.x, p.y - 40, '#ff6b8a', 12, 0.8, -44);
    this.audio.hurt();
    this.auto.reset();
  }

  onPlayerDown() {
    const p = this.player;
    if (this.autoOn && this.diff.autoRevives > 0 && !this.ending) {
      this.diff.autoRevives -= 1;
      p.revives += 1;
      p.dead = false; p.dead = false;
      p.hp = Math.round(p.maxHp * 0.65);
      p.state = 'idle'; p.stateTime = 0; p.vx = 0; p.vy = 0; p.invuln = 2.4;
      p.y = GROUND_Y; p.onGround = true; p.facing = 1;
      this.purifyAll(false);
      this.fx.flashScreen(0.72, '#fff6e8');
      this.fx.addRing(p.x, p.y - 14, 10, 140, 0.6, '#ffd75e', 4);
      this.fx.addText('星之加护 · 复归', p.x, p.y - 58, '#ffd75e', 14, 1.3, -26);
      this.audio.revive();
      this.audio.setDuck(1, 0.2);
      this.auto.reset();
      this.ui.banner('星之加护', 'STARLIGHT REVIVE — 剩余复归 ' + this.diff.autoRevives, '#ffd75e', 1.7);
      return;
    }
    this.ending = 'defeat';
    this.endTimer = 1.7; this.endShown = false;
    this.fx.slow(1.5, 0.25);
    this.fx.flashScreen(0.5, '#ff4d6d');
    this.fx.addShake(0.9);
    this.audio.playerDeath();
    this.audio.setDuck(0.5, 0.4);
    this.audio.setLayers({ base: 0.18, phase2: 0.18, lastspell: 0.18 }, 0.9);
    this.ui.setWarning(false);
    this.ui.banner('星陨', 'LUMI DOWN — 时间被夺走了', '#ff6b8a', 2.2);
  }

  // ============================== player handlers ==============================
  playerMeleeHit(hb, st, facing, air, step) {
    const boss = this.boss;
    const hurt = boss.hurtbox();
    if (!rectsOverlap(hb, hurt)) return 'none';
    const res = boss.takeHit(st.dmg, air ? 'air' : 'melee');
    if (res === 'immune') {
      this.audio.hitImmune();
      this.fx.addText('免疫', boss.x, boss.y - 58, '#cfd8ff', 9, 0.45, -30);
      this.fx.addRing(boss.x, boss.y - 24, 4, 26, 0.2, '#cfd8ff', 1.5);
      return 'immune';
    }
    if (res && res.status === 'hit') {
      const weak = res.weak;
      const hx = boss.x + (facing > 0 ? -12 : 12) + (Math.random() - 0.5) * 8;
      const hy = clamp(hb.y + hb.h * 0.5, boss.y - 46, boss.y - 12);
      this.fx.hitSpark(hx, hy, facing, weak ? '#ffe066' : '#ffe9a8', !!st.finisher);
      this.fx.hitstopFrames(st.hitstop);
      this.fx.addShake(st.shake / 10);
      this.fx.addText(String(res.dmg), hx + (Math.random() - 0.5) * 10, hy - 12, weak ? '#ffe066' : (st.finisher ? '#ffd75e' : '#fff6e8'), st.finisher ? 13 : 10, 0.55, -48);
      if (st.finisher) {
        this.fx.speedlines = Math.max(this.fx.speedlines, 0.45);
        this.fx.addRing(hx, hy, 6, 42, 0.26, '#ffe9a8', 3);
      }
      this.audio.hit(!!st.finisher);
      const p = this.player;
      p.totalHits++; p.hitChain++; p.chainTimer = 1.4;
      p.maxHits = Math.max(p.maxHits, p.hitChain);
      p.dmgDealt += res.dmg;
      p.addStyle(st.style * (weak ? 1.5 : 1), this);
      p.addBurst(st.kb * 0.085);
      return 'hit';
    }
    return 'none';
  }

  onSlashStart(p, step, air) {
    this.audio.slash(step);
    this.fx.addSlash(p.x + p.facing * 22, p.y - 26, p.facing, step, (step === 2 || air) ? '#ffe9a8' : '#bfe9ff', air);
    if (step === 2) this.fx.speedlines = Math.max(this.fx.speedlines, 0.32);
  }

  onPlayerJump(isDouble) {
    const p = this.player;
    if (isDouble) {
      this.audio.doubleJump();
      this.fx.addRing(p.x, p.y - 2, 4, 26, 0.22, '#bfe9ff', 2);
      this.fx.dust(p.x, p.y, 4, 0, '#d8e8ff');
    } else {
      this.audio.jump();
      this.fx.dust(p.x, p.y, 3, 0, '#d8e8ff');
    }
  }

  onPlayerDash() {
    const p = this.player;
    this.audio.dash();
    this.fx.dust(p.x, p.y, 6, -p.facing, '#cfe8ff');
  }

  onPlayerSlide() {
    const p = this.player;
    this.audio.slide();
    this.fx.dust(p.x, p.y, 5, -p.facing, '#d8e8ff');
  }

  onPlayerLand() {
    const p = this.player;
    this.audio.land();
    this.fx.dust(p.x, p.y, 4, 0, '#d8e8ff');
  }

  onPlayerDodge() {
    const p = this.player;
    this.audio.dash();
    this.fx.addRing(p.x, p.y - 10, 5, 24, 0.2, '#ffe066', 2);
    this.fx.dust(p.x, p.y, 4, p.facing, '#ffe9a8');
  }

  onPerfectDodge() {
    const p = this.player;
    this.audio.perfect();
    this.fx.flashScreen(0.22, '#bff4ff');
    this.fx.hitstopFrames(0.06);
    this.fx.addShake(0.25);
    this.fx.addRing(p.x, p.y - 14, 8, 86, 0.4, '#9ff0ff', 3);
    this.fx.addRing(p.x, p.y - 14, 4, 52, 0.3, '#ffffff', 2);
    this.fx.addText('PERFECT!', p.x, p.y - 46, '#9ff0ff', 13, 0.85, -30);
    this.fx.addText('+充能 +闪避格', p.x, p.y - 62, '#ffe066', 8, 0.85, -22);
  }

  onPlayerBurst() {
    const p = this.player, boss = this.boss;
    this.audio.burst();
    this.fx.addRing(p.x, p.y - 14, 12, PLAYER.burstRadius, 0.42, '#9ff0ff', 4);
    this.fx.addRing(p.x, p.y - 14, 6, PLAYER.burstRadius * 0.7, 0.3, '#ffffff', 2.5);
    this.fx.flashScreen(0.26, '#c8f6ff');
    this.fx.addShake(0.55);
    this.fx.hitstopFrames(0.05);
    this.fx.speedlines = Math.max(this.fx.speedlines, 0.6);
    this.fx.burst(p.x, p.y - 14, 26, { colors: ['#7ff0ff', '#b07bff', '#ffffff', '#ffd75e'], s0: 90, s1: 320, life: 0.55, size: 2.4, grav: 0 });
    let cleared = 0;
    const active = this.bullets.active;
    for (let i = active.length - 1; i >= 0; i--) {
      const b = active[i];
      const dd = Math.hypot(b.x - p.x, b.y - (p.y - 14));
      if (dd <= PLAYER.burstRadius + (b.r || 0)) {
        if (cleared < 46) this.fx.purify(b.x, b.y, b.color || '#ffffff', p.x, p.y - 14);
        b.alive = false;
        const last = active.pop();
        if (i < active.length) active[i] = last;
        cleared++;
      }
    }
    if (cleared) {
      p.addStyle(cleared * 22, this);
      p.addBurst(cleared * 0.02);
      this.fx.addText('消弹 ×' + cleared, p.x, p.y - 54, '#9ff0ff', 11, 0.75, -34);
    }
    const bh = boss.hurtbox();
    const bcx = bh.x + bh.w / 2, bcy = bh.y + bh.h / 2;
    const bd = Math.hypot(bcx - p.x, bcy - (p.y - 14));
    if (bd < PLAYER.burstRadius + 18) {
      const res = boss.takeHit(PLAYER.burstDamage, 'burst');
      if (res && res.status === 'hit') {
        this.fx.addRing(bcx, bcy, 10, 72, 0.35, '#9ff0ff', 4);
        this.fx.hitSpark(bcx, bcy, bcx >= p.x ? 1 : -1, '#9ff0ff', true);
        this.fx.addText(String(res.dmg), bcx, bcy - 26, '#9ff0ff', 14, 0.7, -40);
        this.fx.hitstopFrames(0.06);
        this.fx.addShake(0.5);
        p.dmgDealt += res.dmg;
        p.addStyle(260, this);
        p.totalHits++; p.hitChain++; p.chainTimer = 1.4;
        p.maxHits = Math.max(p.maxHits, p.hitChain);
        this.audio.hit(true);
      } else if (res === 'immune') {
        this.audio.hitImmune();
      }
    }
  }

  onStyleRankUp(r) {
    const p = this.player, rank = STYLE_RANKS[r];
    this.audio.styleUp(r);
    this.fx.addText(rank.name + ' RANK', p.x, p.y - 58, rank.color, 16, 0.95, -36);
    this.fx.addRing(p.x, p.y - 20, 10, 74, 0.4, rank.color, 3);
    if (r >= 5) this.fx.flashScreen(0.16, rank.color);
  }

  // ============================== boss handlers ==============================
  onBossReveal() {
    this.ui.showCutin(2.8);
    this.fx.flashScreen(0.35, '#ffe4c8');
    this.bg.flashClock = 0.7;
    this.fx.addShake(0.3);
    this.audio.clockToll(0, 0.92);
  }

  onBossIntroDone() {
    this.ui.hideCutin(false);
    this.state = 'fight';
    this.stateT = 0;
    this.audio.uiConfirm();
    this.fx.flashScreen(0.22, '#fff6e8');
  }

  onBossAir(active, name) {
    if (active) {
      this.ui.banner(name, '升空演出 · 不可击破', '#ffd75e', 1.7, '击破无效 — 完整应对后她将落地露出破绽');
      this.ui.setWarning(true, 'WARNING');
      this.audio.clockToll(0, 1.15);
      this.bg.flashClock = 0.5;
    } else {
      this.ui.setWarning(false);
    }
  }

  onBossStagger() {
    this.ui.banner('破绽!', 'OPPORTUNITY — 贴身倾泻输出', '#ffe066', 1.3);
    this.fx.flashScreen(0.2, '#ffe066');
  }

  onBossBreak() {
    this.ui.banner('BREAK!!', '破防 · 星屑崩解 · 伤害提升', '#ffb347', 1.3);
  }

  purifyAll(withSound = true) {
    const list = this.bullets.active;
    let n = 0;
    for (const b of list) {
      if (n < 70) this.fx.purify(b.x, b.y, b.color || '#fff6e8', 500, 70 + Math.random() * 40);
      n++;
    }
    this.bullets.clear();
    if (withSound) {
      this.audio.purify();
      this.fx.addShake(0.3);
      this.fx.addRing(500, 150, 20, 280, 0.55, '#fff6e8', 4);
    }
    if (n > 8) this.fx.addText('净化 ×' + n, 500, 110, '#fff6e8', 12, 0.85, -22);
  }

  onPhase2Start() {
    this.purifyAll(true);
    this.fx.flashScreen(0.9, '#ffe4c8');
    this.fx.addShake(0.85);
    this.fx.speedlines = 0.9;
    this.ui.setPhase(2);
    this.ui.banner('PHASE 2', '星辰齿轮 · 逆行之刻', '#ff8fae', 2.4, '天幕翻转为绯红暮色 — 终幕演出 · 不可击破');
    this.audio.setLayers({ base: 1, phase2: 1, lastspell: 0 }, 0.5);
    this.audio.setDuck(0.35, 0.1);
    this.bg.setMood(1);
    this.bg.flashClock = 1;
    this.auto.reset();
  }

  onTransitionEnd() {
    this.audio.setDuck(1, 0.35);
    this.auto.reset();
  }

  onLastSpellStart() {
    this.purifyAll(false);
    this.fx.flashScreen(0.9, '#e8dcff');
    this.fx.addShake(0.9);
    this.fx.speedlines = 1.0;
    this.ui.setPhase('last');
    this.ui.banner('LAST SPELL', '「星辰与钟表的终焉」', '#d9b8ff', 3.0, '终幕弹幕 — 不可击破 · 撑过它，破绽就在眼前');
    this.ui.setWarning(true, 'LAST SPELL');
    this.audio.lastSpell();
    this.audio.setLayers({ base: 1, phase2: 1, lastspell: 1 }, 0.45);
    this.audio.setDuck(0.32, 0.12);
    this.bg.setMood(2);
    this.bg.flashClock = 1;
    this.auto.reset();
  }

  onLastSpellEnd() {
    this.ui.setWarning(false);
    this.ui.setPhase(2.5);
    this.audio.setDuck(1, 0.35);
    this.bg.setMood(1);
    this.fx.flashScreen(0.3, '#ffe9b0');
    this.auto.reset();
  }

  onBossDeathStart() {
    this.purifyAll(false);
    this.audio.setLayers({ base: 0, phase2: 0, lastspell: 0 }, 2.2);
    this.audio.setDuck(1, 0.3);
    this.bg.finale = 1.0;
    this.bg.setMood(3);
    this.ui.setWarning(false);
    this.ui.banner('终焉', '星辰坠落，钟声止息', '#fff0c0', 2.8);
    this.fx.speedlines = 0.85;
    this.fx.addShake(0.7);
    this.auto.reset();
  }

  onBossDefeated() {
    this.ending = 'win';
    this.endTimer = 1.5; this.endShown = false;
    this.audio.win();
    this.fx.flashScreen(0.65, '#fff6e8');
    this.bg.finale = 1;
    this.bg.setMood(3);
    this.auto.reset();
  }

  showResult() {
    const p = this.player;
    const win = this.ending === 'win';
    let grade = 'C';
    if (win) {
      const score = p.maxRank * 22 + Math.max(0, 60 - p.hitsTaken * 8) + (p.revives === 0 ? 10 : 0) + Math.max(0, 22 - this.elapsed * 0.2);
      grade = score >= 150 ? 'SSS' : score >= 125 ? 'S' : score >= 95 ? 'A' : score >= 65 ? 'B' : 'C';
    }
    const data = {
      win, diff: this.diff.id, auto: this.autoOn, time: this.elapsed,
      maxRankName: STYLE_RANKS[p.maxRank].name, maxHits: p.maxHits, hitsTaken: p.hitsTaken,
      perfectDodges: p.perfectDodges, burstsUsed: p.burstsUsed, dmgDealt: Math.round(p.dmgDealt),
      revives: p.revives, grade, bossHpPct: Math.round(this.boss.hp / this.boss.maxHp * 100),
    };
    this.state = 'result';
    this.endShown = true;
    this.ui.setTouchVisible(false);
    this.ui.showResult(data);
    if (win) {
      this.ui.saveBest(this.diff.id, data);
      this.audio.setDuck(1, 0.2);
    }
  }

  // ============================== rendering ==============================
  playerPose(p) {
    const t = this.animT;
    if (p.dead) return { name: 'hurt', frame: 0 };
    switch (p.state) {
      case 'hurt': return { name: 'hurt', frame: Math.floor(p.stateTime * 14) % 2 };
      case 'burst': return { name: 'burst', frame: Math.floor(p.stateTime * 14) % 2 };
      case 'dodge': return { name: 'dodge', frame: Math.floor(p.stateTime * 16) % 2 };
      case 'slide': return { name: 'slide', frame: Math.floor(p.stateTime * 18) % 2 };
      case 'airattack': return { name: 'air', frame: Math.floor(p.stateTime * 16) % 2 };
      case 'attack': {
        const names = ['attack', 'attack1', 'attack2'];
        return { name: names[p.attackStep] || 'attack', frame: Math.floor(p.stateTime * 18) % 2 };
      }
      case 'dash': return { name: 'run', frame: Math.floor(t * 20) % 4 };
      case 'jump': case 'fall': return { name: p.vy < 0 ? 'jump' : 'fall', frame: Math.floor(t * 6) % 2 };
      case 'run': return { name: 'run', frame: Math.floor(t * 13) % 4 };
      case 'dead': return { name: 'hurt', frame: 0 };
      default:
        if (this.ending === 'win') return { name: 'happy', frame: Math.floor(t * 4) % 2 };
        return { name: 'idle', frame: Math.floor(t * 3.2) % 2 };
    }
  }

  drawPlayer(ctx) {
    const p = this.player, t = this.animT;
    const hk = clamp(1 - (GROUND_Y - p.y) / 150, 0.35, 1);
    ctx.save();
    ctx.globalAlpha = 0.36 * hk;
    ctx.fillStyle = '#0a0620';
    ctx.beginPath(); ctx.ellipse(Math.round(p.x), GROUND_Y + 2, 11 * hk + 3, 3, 0, 0, TAU); ctx.fill();
    ctx.restore();
    const pose = this.playerPose(p);
    const sp = getLumi(pose.name, pose.frame);
    let alpha = 1;
    if (p.invuln > 0 && !p.dead && p.state !== 'dodge') alpha = Math.sin(t * 46) > 0 ? 0.35 : 1;
    if (p.dead && this.ending === 'defeat') alpha = 0.85;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, p.state === 'burst' ? '#9ff0ff' : '#9fd8ff', p.x, p.y - 16, 1.5, 0.2);
    ctx.restore();
    drawCharacter(ctx, sp, p.x, p.y, p.facing < 0 ? -1 : 1, alpha);
    // tiny hitbox core indicator
    const pc = p.hurtCircle();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, '#9ff0ff', pc.x, pc.y, 0.55, 0.55);
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(pc.x) - 1, Math.round(pc.y) - 1, 2, 2);
    ctx.restore();
  }

  render() {
    const ctx = this.ctx, cam = this.cam, fx = this.fx, bg = this.bg;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    bg.drawSky(ctx, cam);
    bg.drawFar(ctx, cam);
    bg.drawMid(ctx, cam);
    bg.drawStage(ctx, cam);
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.cx + fx.shakeX, -cam.cy + fx.shakeY);
    bg.drawGround(ctx, cam);
    fx.drawBack(ctx);
    this.boss.draw(ctx, bg.t);
    this.drawPlayer(ctx);
    this.bullets.draw(ctx, bg.t);
    fx.draw(ctx);
    fx.drawTexts(ctx);
    ctx.restore();
    bg.drawMotes(ctx, cam, true);
    fx.drawOverlay(ctx);
  }
}

function drawLaserFx(fx, b, len) {
  const ex = b.x + Math.cos(b.angle) * b.len, ey = b.y + Math.sin(b.angle) * b.len;
  const mx = (b.x + ex) * 0.5, my = (b.y + ey) * 0.5;
  fx.addRing(b.x, b.y, 6, 34, 0.22, b.color, 3);
  fx.addRing(ex, ey, 6, 34, 0.22, b.color, 3);
  fx.addRing(mx, my, 8, 46, 0.25, b.color, 2, true, 0.5);
}