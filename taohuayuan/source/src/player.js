import * as THREE from 'three';
import { Pix } from './pixel.js';
import { traveler } from './textures/props.js';
import { PPU, WORLD, W_PX, H_PX, BRIDGE, HOUSES, START } from './layout.js';

const GC = 0.25;
const GX = Math.round((WORLD.x1 - WORLD.x0) / GC);
const GZ = Math.round((WORLD.z1 - WORLD.z0) / GC);

export class Player {
  constructor(walk) {
    this.walk = walk;
    const atlas = new Pix(24 * 6, 46);
    [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]].forEach(([d, f], i) => {
      const fr = traveler(d, f);
      for (let y = 0; y < 46; y++) for (let x = 0; x < 24; x++) if (fr.alpha(x, y)) atlas.set(i * 24 + x, y, fr.get(x, y));
    });
    this.tex = atlas.texture();
    this.tex.repeat.set(1 / 6, 1);
    const geo = new THREE.PlaneGeometry(1, 46 / PPU);
    geo.translate(0, 23 / PPU, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mesh.castShadow = true;
    this.pos = new THREE.Vector3(START.x, 0, START.z);
    this.face = 0;
    this.flip = 1;
    this.anim = 0;
    this.path = [];
    this.moving = false;
    this.nav = new Uint8Array(GX * GZ);
    for (let gz = 0; gz < GZ; gz++) for (let gx = 0; gx < GX; gx++) this.nav[gz * GX + gx] = this.canStand(WORLD.x0 + (gx + 0.5) * GC, WORLD.z0 + (gz + 0.5) * GC) ? 1 : 0;
    this.sync();
  }

  canStand(x, z) {
    if (x < WORLD.x0 + 0.6 || x > WORLD.x1 - 0.6 || z < WORLD.z0 + 0.6 || z > WORLD.z1 - 0.6) return false;
    if (Math.abs(x - BRIDGE.x) < BRIDGE.w / 2 - 0.1 && Math.abs(z - BRIDGE.z) < BRIDGE.len / 2 + 0.15) return true;
    for (const h of HOUSES) if (Math.abs(x - h.x) < h.w / 2 + 0.25 && Math.abs(z - h.z) < h.d / 2 + 0.2) return false;
    for (const [dx, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const px = Math.floor((x + dx - WORLD.x0) * PPU);
      const py = Math.floor((z + dz - WORLD.z0) * PPU);
      if (!this.walk[py * W_PX + px]) return false;
    }
    return true;
  }

  cell(x, z) {
    const gx = Math.min(GX - 1, Math.max(0, Math.floor((x - WORLD.x0) / GC)));
    const gz = Math.min(GZ - 1, Math.max(0, Math.floor((z - WORLD.z0) / GC)));
    return gz * GX + gx;
  }

  nearest(g) {
    const cx = g % GX;
    const cz = (g / GX) | 0;
    for (let r = 1; r <= 10; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= GX || nz >= GZ) continue;
          if (this.nav[nz * GX + nx]) return nz * GX + nx;
        }
      }
    }
    return -1;
  }

  astar(s, g) {
    const N = GX * GZ;
    const gs = new Float32Array(N).fill(1e9);
    const fs = new Float32Array(N);
    const prev = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    const gx = g % GX;
    const gz = (g / GX) | 0;
    const h = (i) => {
      const dx = Math.abs((i % GX) - gx);
      const dz = Math.abs(((i / GX) | 0) - gz);
      return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
    };
    const heap = [];
    const push = (i) => {
      heap.push(i);
      let c = heap.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (fs[heap[p]] <= fs[heap[c]]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        c = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let p = 0;
        for (;;) {
          const l = p * 2 + 1;
          const r = l + 1;
          let m = p;
          if (l < heap.length && fs[heap[l]] < fs[heap[m]]) m = l;
          if (r < heap.length && fs[heap[r]] < fs[heap[m]]) m = r;
          if (m === p) break;
          [heap[p], heap[m]] = [heap[m], heap[p]];
          p = m;
        }
      }
      return top;
    };
    gs[s] = 0;
    fs[s] = h(s);
    push(s);
    while (heap.length) {
      const cur = pop();
      if (cur === g) break;
      if (done[cur]) continue;
      done[cur] = 1;
      const cx = cur % GX;
      const cz = (cur / GX) | 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= GX || nz >= GZ) continue;
          const ni = nz * GX + nx;
          if (!this.nav[ni] || done[ni]) continue;
          if (dx && dz && (!this.nav[cz * GX + nx] || !this.nav[nz * GX + cx])) continue;
          const ng = gs[cur] + (dx && dz ? 1.4142 : 1);
          if (ng < gs[ni]) {
            gs[ni] = ng;
            prev[ni] = cur;
            fs[ni] = ng + h(ni);
            push(ni);
          }
        }
      }
    }
    if (g !== s && prev[g] < 0) return null;
    const out = [];
    for (let i = g; i !== -1; i = prev[i]) out.push([WORLD.x0 + ((i % GX) + 0.5) * GC, WORLD.z0 + (((i / GX) | 0) + 0.5) * GC]);
    return out.reverse();
  }

  clear(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (!this.canStand(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)) return false;
    }
    return true;
  }

  goTo(x, z) {
    let s = this.cell(this.pos.x, this.pos.z);
    let g = this.cell(x, z);
    if (!this.nav[s]) s = this.nearest(s);
    if (!this.nav[g]) g = this.nearest(g);
    if (s < 0 || g < 0) return false;
    const p = this.astar(s, g);
    if (!p) return false;
    const out = [];
    let a = 0;
    while (a < p.length - 1) {
      let b = p.length - 1;
      while (b > a + 1 && !this.clear(p[a], p[b])) b--;
      out.push(p[b]);
      a = b;
    }
    this.path = out;
    return true;
  }

  update(dt, ix, iz, run) {
    let dx = ix;
    let dz = iz;
    if (dx || dz) this.path.length = 0;
    else if (this.path.length) {
      const t = this.path[0];
      dx = t[0] - this.pos.x;
      dz = t[1] - this.pos.z;
      if (Math.hypot(dx, dz) < 0.12) {
        this.path.shift();
        dx = dz = 0;
      }
    }
    const len = Math.hypot(dx, dz);
    this.moving = len > 1e-4;
    if (this.moving) {
      const sp = (run ? 6.2 : 3.4) * dt;
      const mx = (dx / len) * sp;
      const mz = (dz / len) * sp;
      if (this.canStand(this.pos.x + mx, this.pos.z + mz)) {
        this.pos.x += mx;
        this.pos.z += mz;
      } else if (this.canStand(this.pos.x + mx, this.pos.z)) this.pos.x += mx;
      else if (this.canStand(this.pos.x, this.pos.z + mz)) this.pos.z += mz;
      else if (this.path.length) this.path.length = 0;
      if (Math.abs(dx) > Math.abs(dz)) {
        this.face = 2;
        this.flip = dx > 0 ? 1 : -1;
      } else this.face = dz > 0 ? 0 : 1;
      this.anim += dt * (run ? 11 : 7.5);
    } else this.anim = 0;
    this.sync();
  }

  sync() {
    this.tex.offset.x = (this.face * 2 + (this.moving ? Math.floor(this.anim) & 1 : 0)) / 6;
    this.mesh.position.set(this.pos.x, 0, this.pos.z);
    this.mesh.scale.x = this.flip;
  }
}
