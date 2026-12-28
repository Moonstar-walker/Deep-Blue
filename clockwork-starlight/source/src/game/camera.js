import { VIEW_W, VIEW_H, ARENA_W } from './constants.js';
import { clamp } from '../core/math.js';

export const ZOOM_MIN = 1.0;
export const ZOOM_MAX = 1.3;

export class Camera {
  constructor() {
    this.cx = 500; this.cy = 180; this.zoom = 1;
    this.t = 0;
    this.reset();
  }

  reset() {
    this.cx = 500; this.cy = 180; this.zoom = 1;
  }

  clampGoal(x, y, z) {
    z = clamp(z, ZOOM_MIN, ZOOM_MAX);
    const hw = VIEW_W / 2 / z, hh = VIEW_H / 2 / z;
    return {
      x: clamp(x, hw, ARENA_W - hw),
      y: clamp(y, hh, VIEW_H - hh),
      z,
    };
  }

  update(dt, gx, gy, gz, rate = 5) {
    this.t += dt;
    const g = this.clampGoal(gx, gy, gz);
    const k = 1 - Math.exp(-rate * dt);
    this.cx += (g.x - this.cx) * k;
    this.cy += (g.y - this.cy) * k;
    this.zoom += (g.z - this.zoom) * k;
    const c = this.clampGoal(this.cx, this.cy, this.zoom);
    this.cx = c.x; this.cy = c.y; this.zoom = c.z;
  }

  snap(x, y, z) {
    const g = this.clampGoal(x, y, z);
    this.cx = g.x; this.cy = g.y; this.zoom = g.z;
  }
}