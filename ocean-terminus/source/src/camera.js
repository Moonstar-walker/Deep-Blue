import * as THREE from 'three';
import { groundHeight } from './ocean.js';

export const VIEWS = [
  { name: '全景', mode: 'orbit', target: [2, 1.5, -40], yaw: -0.396, pitch: 0.1015, dist: 93.7, fov: 45 },
  { name: '站台', mode: 'orbit', target: [1.2, 2.3, -30], yaw: 0.059, pitch: 0.0065, dist: 61.1, fov: 40 },
  { name: '列车', mode: 'follow', fov: 44 },
  { name: '车厢', mode: 'cabin', fov: 60 },
  { name: '鸟瞰', mode: 'orbit', target: [0, 0, -40], yaw: 0.55, pitch: 0.5, dist: 170, fov: 40 },
  { name: '灯塔', mode: 'orbit', target: [-120, 12, -450], yaw: 1.94, pitch: 0.012, dist: 193, fov: 38 },
  { name: '运镜', mode: 'cine', fov: 44 },
  { name: '漫步', mode: 'walk', fov: 62 },
];

const PLATFORM = { x0: 1.5, x1: 7.6, z0: -28, z1: 34, y: 1.45 };

function walkHeight(x, z) {
  if (x > PLATFORM.x0 && x < PLATFORM.x1 && z > PLATFORM.z0 && z < PLATFORM.z1) return PLATFORM.y;
  return Math.max(groundHeight(x, z), 0.15);
}

const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));

const SHOTS = [
  { dur: 11, fn: (u, tr, p, l) => { p.set(4.8 + u * 0.6, 2.25 + u * 0.4, 31 - u * 12); l.set(0.4, 2.4, -46); } },
  { dur: 11, fn: (u, tr, p, l) => { p.set(3.4, 0.75 + u * 0.3, -37 - u * 7); l.set(-0.4, 2.2 + u * 0.6, -100 - u * 60); } },
  { dur: 12, fn: (u, tr, p, l) => { p.set(-8.5, 1.5 + u * 1.5, tr.z + 12 - u * 8); l.set(0, 2.3, tr.z - 6); } },
  { dur: 12, fn: (u, tr, p, l) => { const a = 0.25 + u * 0.5; p.set(Math.sin(a) * 110, 7 + u * 48, -22 + Math.cos(a) * 110); l.set(0, 2, -34); } },
  { dur: 12, fn: (u, tr, p, l) => { p.set(5.4 - u * 0.9, 2.0 + u * 0.5, -26.5 + u * 2); l.set(1.0, 2.6, 20); } },
  { dur: 12, fn: (u, tr, p, l) => { p.set(62 - u * 22, 13 + u * 2, -522 + u * 34); l.set(-120, 12, -450); } },
  { dur: 12, fn: (u, tr, p, l) => { p.set(-0.55, tr.y + 2.35, tr.z - 1.75 + u * 0.3); l.set(-34, 1.5, tr.z - 14 - u * 8); } },
];

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.mode = 'orbit';
    this.view = 0;
    this.target = new THREE.Vector3(2, 1.5, -40);
    this.yaw = -0.396;
    this.pitch = 0.1015;
    this.dist = 93.7;
    this.fov = 45;
    this.goal = { target: this.target.clone(), yaw: this.yaw, pitch: this.pitch, dist: this.dist, fov: 45 };
    this.followOffset = 0;
    this.cabinYaw = -1.82;
    this.cabinPitch = -0.03;
    this.cabinGoal = { yaw: -1.82, pitch: -0.03 };
    this.walk = { pos: new THREE.Vector3(4.4, PLATFORM.y, 10), yaw: Math.PI, pitch: -0.02, keys: {}, bob: 0 };
    this.cine = { i: 0, t: 0, fade: 0 };
    this.idle = 0;
    this.autoRotate = true;
    this.trainState = () => ({ z: 0, dir: -1, y: 0.45, speed: 0 });
    this.onMode = null;
    this.fade = 0;
    this.tmpP = new THREE.Vector3();
    this.tmpL = new THREE.Vector3();
    this.bind();
  }

  bind() {
    const el = this.dom;
    let drag = null;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
      this.idle = 0;
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      this.idle = 0;
      if (this.mode === 'orbit' || this.mode === 'follow') {
        if (drag.pan && this.mode === 'orbit') {
          const s = this.dist * 0.0016;
          const cy = Math.cos(this.yaw);
          const sy = Math.sin(this.yaw);
          this.goal.target.x -= (dx * cy - dy * sy) * s;
          this.goal.target.z -= (-dx * sy - dy * cy) * s;
        } else {
          this.goal.yaw -= dx * 0.005;
          if (this.mode === 'follow') this.followOffset -= dx * 0.005;
          this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + dy * 0.004, 0.012, 1.45);
        }
      } else if (this.mode === 'cabin') {
        this.cabinGoal.yaw -= dx * 0.004;
        this.cabinGoal.pitch = THREE.MathUtils.clamp(this.cabinGoal.pitch - dy * 0.003, -0.7, 0.6);
      } else if (this.mode === 'walk') {
        this.walk.yaw -= dx * 0.0035;
        this.walk.pitch = THREE.MathUtils.clamp(this.walk.pitch - dy * 0.003, -0.9, 0.9);
      }
    });
    const end = (e) => {
      if (drag && drag.id === e.pointerId) drag = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.mode === 'orbit' || this.mode === 'follow') {
          this.goal.dist = THREE.MathUtils.clamp(this.goal.dist * Math.exp(e.deltaY * 0.0011), 3, 900);
          this.idle = 0;
        }
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      this.walk.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.walk.keys[e.code] = false;
    });
  }

  setView(i, instant = false) {
    const v = VIEWS[i];
    if (!v) return;
    this.view = i;
    this.mode = v.mode;
    this.fade = 0;
    if (v.mode === 'orbit') {
      this.goal.target.set(v.target[0], v.target[1], v.target[2]);
      this.goal.yaw = v.yaw;
      this.goal.pitch = v.pitch;
      this.goal.dist = v.dist;
      this.goal.fov = v.fov;
      if (instant) {
        this.target.copy(this.goal.target);
        this.yaw = v.yaw;
        this.pitch = v.pitch;
        this.dist = v.dist;
        this.fov = v.fov;
      }
    } else if (v.mode === 'follow') {
      this.followOffset = -0.6;
      this.goal.dist = 25;
      this.goal.pitch = 0.13;
      this.goal.fov = v.fov;
      if (instant) {
        this.dist = 25;
        this.pitch = 0.13;
        this.fov = v.fov;
        const tr = this.trainState();
        this.yaw = (tr.dir > 0 ? Math.PI : 0) + this.followOffset;
      }
    } else if (v.mode === 'cabin') {
      this.goal.fov = v.fov;
      this.cabinGoal.yaw = -1.82;
      this.cabinGoal.pitch = -0.03;
      if (instant) {
        this.fov = v.fov;
        this.cabinYaw = -1.82;
        this.cabinPitch = -0.03;
      }
    } else if (v.mode === 'cine') {
      this.goal.fov = v.fov;
      this.cine.i = 0;
      this.cine.t = 0;
      if (instant) this.fov = v.fov;
    } else if (v.mode === 'walk') {
      this.goal.fov = v.fov;
      if (instant) this.fov = v.fov;
    }
    if (this.onMode) this.onMode(v);
  }

  setMode(name) {
    const i = VIEWS.findIndex((v) => v.mode === name || v.name === name);
    if (i >= 0) this.setView(i);
  }

  snap() {
    this.target.copy(this.goal.target);
    this.yaw = this.goal.yaw;
    this.pitch = this.goal.pitch;
    this.dist = this.goal.dist;
    this.fov = this.goal.fov;
    this.cabinYaw = this.cabinGoal.yaw;
    this.cabinPitch = this.cabinGoal.pitch;
  }

  update(dt) {
    const cam = this.camera;
    const k = 1 - Math.exp(-dt * 5.5);
    this.fov += (this.goal.fov - this.fov) * k;
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
    this.fade = Math.max(0, this.fade - dt * 1.6);
    const tr = this.trainState();
    if (this.mode === 'orbit' || this.mode === 'follow') {
      this.idle += dt;
      if (this.mode === 'follow') {
        const base = tr.dir > 0 ? Math.PI : 0;
        this.goal.target.set(0, 2.4 + tr.y, tr.z + tr.dir * 3);
        let dy = base + this.followOffset - this.goal.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.goal.yaw += dy * (1 - Math.exp(-dt * 1.6));
      } else if (this.autoRotate && this.idle > 6) {
        this.goal.yaw += dt * 0.035;
      }
      this.yaw += (this.goal.yaw - this.yaw) * k;
      this.pitch += (this.goal.pitch - this.pitch) * k;
      this.dist += (this.goal.dist - this.dist) * k;
      this.target.lerp(this.goal.target, this.mode === 'follow' ? 1 - Math.exp(-dt * 9) : k);
      const cp = Math.cos(this.pitch);
      cam.position.set(this.target.x + this.dist * Math.sin(this.yaw) * cp, this.target.y + this.dist * Math.sin(this.pitch), this.target.z + this.dist * Math.cos(this.yaw) * cp);
      if (cam.position.y < 0.55) cam.position.y = 0.55;
      cam.lookAt(this.target);
    } else if (this.mode === 'cabin') {
      this.cabinYaw += (this.cabinGoal.yaw - this.cabinYaw) * k;
      this.cabinPitch += (this.cabinGoal.pitch - this.cabinPitch) * k;
      cam.position.set(-0.55, tr.y + 2.35, tr.z - 1.75);
      const cp = Math.cos(this.cabinPitch);
      this.tmpL.set(cam.position.x + Math.sin(this.cabinYaw) * cp, cam.position.y + Math.sin(this.cabinPitch), cam.position.z + Math.cos(this.cabinYaw) * cp);
      cam.lookAt(this.tmpL);
    } else if (this.mode === 'walk') {
      const w = this.walk;
      const sp = (w.keys.ShiftLeft || w.keys.ShiftRight ? 5.2 : 2.4) * dt;
      let mx = 0;
      let mz = 0;
      if (w.keys.KeyW || w.keys.ArrowUp) mz -= 1;
      if (w.keys.KeyS || w.keys.ArrowDown) mz += 1;
      if (w.keys.KeyA || w.keys.ArrowLeft) mx -= 1;
      if (w.keys.KeyD || w.keys.ArrowRight) mx += 1;
      if (mx || mz) {
        const l = Math.hypot(mx, mz);
        const sy = Math.sin(w.yaw);
        const cy = Math.cos(w.yaw);
        w.pos.x += ((mx * cy + mz * sy) / l) * sp;
        w.pos.z += ((-mx * sy + mz * cy) / l) * sp;
        w.bob += dt * 9;
      }
      w.pos.x = THREE.MathUtils.clamp(w.pos.x, -34, 52);
      w.pos.z = THREE.MathUtils.clamp(w.pos.z, -40, 78);
      const gy = walkHeight(w.pos.x, w.pos.z);
      w.pos.y += (gy - w.pos.y) * (1 - Math.exp(-dt * 10));
      cam.position.set(w.pos.x, w.pos.y + 1.66 + Math.sin(w.bob) * 0.018, w.pos.z);
      const cp = Math.cos(w.pitch);
      this.tmpL.set(cam.position.x + Math.sin(w.yaw) * cp, cam.position.y + Math.sin(w.pitch), cam.position.z + Math.cos(w.yaw) * cp);
      cam.lookAt(this.tmpL);
    } else if (this.mode === 'cine') {
      const c = this.cine;
      const shot = SHOTS[c.i % SHOTS.length];
      c.t += dt;
      const u = c.t / shot.dur;
      shot.fn(ease(u), tr, this.tmpP, this.tmpL);
      if (this.tmpP.y < 0.5) this.tmpP.y = 0.5;
      cam.position.copy(this.tmpP);
      cam.lookAt(this.tmpL);
      if (u >= 1) {
        c.i = (c.i + 1) % SHOTS.length;
        c.t = 0;
        this.fade = 0.28;
      }
    }
  }
}
