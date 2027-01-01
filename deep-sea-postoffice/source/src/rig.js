(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;
  const clamp = DL.clamp;

  DL.Rig = class Rig {
    constructor(camera, dom) {
      this.camera = camera;
      this.dom = dom;
      this.home = { tx: 0.6, ty: 12.6, tz: 0.4, yaw: 0.62, pitch: 0.36, dist: 64, fov: 30 };
      this.cur = Object.assign({}, this.home);
      this.goal = Object.assign({}, this.home);
      this.minPitch = -0.14;
      this.maxPitch = 1.34;
      this.minDist = 1.8;
      this.maxDist = 100;
      this.limits = { x0: -23, x1: 23, y0: -2, y1: 31, z0: -23, z1: 23 };
      this.enabled = false;
      this.autoRotate = true;
      this.idle = 0;
      this.flying = null;
      this.spinV = 0;
      this.pointers = new Map();
      this.drag = null;
      this.pinch = null;
      this.lastMoveT = 0;
      this.onUserDown = null;
      this.onUserMove = null;
      this.locked = false;
      this.bind();
    }

    bind() {
      const el = this.dom;
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('pointerdown', (e) => {
        if (e.target !== el && e.target.tagName !== 'CANVAS') return;
        el.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.idle = 0;
        clearTimeout(this._tapTimer);
        this._downInfo = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button, shift: e.shiftKey, moved: false };
        if (this.pointers.size === 2) {
          const pts = [...this.pointers.values()];
          this.pinch = {
            d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
            cx: (pts[0].x + pts[1].x) / 2,
            cy: (pts[0].y + pts[1].y) / 2,
          };
          this.drag = null;
          this.flying = null;
        } else if (this.pointers.size === 1) {
          const pan = e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey;
          this.drag = { mode: pan ? 'pan' : 'rot', x: e.clientX, y: e.clientY, id: e.pointerId };
          this.spinV = 0;
          this.flying = null;
        }
        if (this.onUserDown) this.onUserDown(e);
      });
      el.addEventListener('pointermove', (e) => {
        if (!this.pointers.has(e.pointerId)) return;
        const prev = this.pointers.get(e.pointerId);
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        prev.x = e.clientX;
        prev.y = e.clientY;
        if (this._downInfo && Math.hypot(e.clientX - this._downInfo.x, e.clientY - this._downInfo.y) > 5) this._downInfo.moved = true;
        if (!this.enabled) return;
        if (this.pointers.size === 2 && this.pinch) {
          const pts = [...this.pointers.values()];
          const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const cx = (pts[0].x + pts[1].x) / 2;
          const cy = (pts[0].y + pts[1].y) / 2;
          if (this.pinch.d > 0) {
            this.goal.dist = clamp((this.goal.dist * this.pinch.d) / Math.max(1, d), this.minDist, this.maxDist);
          }
          this.panBy(cx - this.pinch.cx, cy - this.pinch.cy);
          this.pinch = { d, cx, cy };
          this.idle = 0;
        } else if (this.drag && this.drag.id === e.pointerId) {
          if (this.drag.mode === 'pan') this.panBy(dx, dy);
          else {
            const ky = -dx * 0.0052;
            const kp = dy * 0.0042;
            this.goal.yaw += ky;
            this.goal.pitch = clamp(this.goal.pitch + kp, this.minPitch, this.maxPitch);
            const now = performance.now();
            const dtm = Math.max(8, now - this.lastMoveT);
            this.lastMoveT = now;
            this.spinV = this.spinV * 0.6 + (ky / dtm) * 16.7 * 0.4;
          }
          this.idle = 0;
        }
        if (this.onUserMove) this.onUserMove(e);
      });
      const end = (e) => {
        if (!this.pointers.has(e.pointerId)) return;
        this.pointers.delete(e.pointerId);
        if (this.pointers.size < 2) this.pinch = null;
        if (this.pointers.size === 1) {
          const p = [...this.pointers.values()][0];
          this.drag = { mode: 'rot', x: p.x, y: p.y, id: [...this.pointers.keys()][0] };
        } else if (this.pointers.size === 0) {
          if (this.drag && e.type === 'pointerup' && this._downInfo && !this._downInfo.moved && performance.now() - this._downInfo.t < 350) {
            if (this.onClick) this.onClick(e);
          }
          this.drag = null;
        }
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          if (!this.enabled) return;
          this.flying = null;
          this.goal.dist = clamp(this.goal.dist * Math.exp(e.deltaY * 0.0011), this.minDist, this.maxDist);
          this.idle = 0;
          if (this.onUserMove) this.onUserMove(e);
        },
        { passive: false },
      );
      el.addEventListener('dblclick', (e) => {
        if (this.onReset) this.onReset();
      });
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' && this.onReset) this.onReset();
      });
    }

    panBy(dx, dy) {
      const s = this.goal.dist * 0.00155;
      const yaw = this.goal.yaw;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      this.goal.tx = clamp(this.goal.tx - rx * dx * s + fx * dy * s, this.limits.x0, this.limits.x1);
      this.goal.tz = clamp(this.goal.tz - rz * dx * s + fz * dy * s, this.limits.z0, this.limits.z1);
      this.goal.ty = clamp(this.goal.ty + dy * s * 0.75, this.limits.y0, this.limits.y1);
    }

    flyTo(view, dur = 1.5, snap = false) {
      const to = Object.assign({}, this.goal, view);
      to.pitch = clamp(to.pitch, this.minPitch, this.maxPitch);
      to.dist = clamp(to.dist, this.minDist, this.maxDist);
      to.fov = to.fov || 30;
      if (snap) {
        Object.assign(this.cur, to);
        Object.assign(this.goal, to);
        this.flying = null;
        return;
      }
      this.flying = { t: 0, dur, from: Object.assign({}, this.cur), to };
      this.spinV = 0;
    }

    reset(dur = 1.6) {
      this.flyTo(Object.assign({}, this.home, { fov: 30 }), dur);
    }

    update(dt) {
      if (this.flying) {
        const f = this.flying;
        f.t += dt;
        const u = Math.min(1, f.t / f.dur);
        const e = DL.easeInOut(u);
        for (const k of ['tx', 'ty', 'tz', 'yaw', 'pitch', 'dist', 'fov']) {
          this.cur[k] = f.from[k] + (f.to[k] - f.from[k]) * e;
        }
        if (u >= 1) {
          Object.assign(this.goal, f.to);
          this.flying = null;
        }
      } else {
        if (this.enabled && !this.drag && this.pointers.size === 0 && Math.abs(this.spinV) > 0.0002) {
          this.goal.yaw += this.spinV * dt * 4.2;
          this.spinV *= Math.exp(-dt * 3.6);
          this.idle = 0;
        }
        if (this.enabled && this.autoRotate && this.pointers.size === 0 && this.idle > 5) this.goal.yaw += dt * 0.036;
        this.idle += dt;
        const k = 1 - Math.exp(-dt * 7.5);
        for (const key of ['tx', 'ty', 'tz', 'yaw', 'pitch', 'dist', 'fov']) {
          this.cur[key] += (this.goal[key] - this.cur[key]) * k;
        }
      }
      const c = this.cur;
      const cp = Math.cos(c.pitch);
      this.camera.position.set(c.tx + c.dist * Math.sin(c.yaw) * cp, c.ty + c.dist * Math.sin(c.pitch), c.tz + c.dist * Math.cos(c.yaw) * cp);
      this.camera.lookAt(c.tx, c.ty, c.tz);
      if (Math.abs(this.camera.fov - c.fov) > 0.01) {
        this.camera.fov = c.fov;
        this.camera.updateProjectionMatrix();
      }
    }
  };
})();
