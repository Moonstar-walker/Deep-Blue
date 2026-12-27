/* =========================================================================
 *  程序化低多边形 / 复古像素几何：九大建筑风貌 + 兵种 + 资源地物
 *  所有几何体合并为少量 BufferGeometry，供 InstancedMesh 批量渲染。
 * ========================================================================= */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, UNITS, CIVS } from '../data/gameData';

const _c = new THREE.Color();
export function paint(g: THREE.BufferGeometry, color: string | number): THREE.BufferGeometry {
  _c.set(color as any);
  const n = g.attributes.position.count; const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export interface Palette { wall: string; wall2: string; roof: string; roof2: string; wood: string; stone: string; trim: string; plaster: string }
export const PALETTES: Record<string, Palette> = {
  west: { wall: '#e9dfc8', wall2: '#c9bca0', roof: '#5b6f8f', roof2: '#435470', wood: '#6b4a32', stone: '#9c968c', trim: '#c29a57', plaster: '#f1e9d6' },
  central: { wall: '#d2c8b4', wall2: '#a89d89', roof: '#8f3d33', roof2: '#6f2d26', wood: '#5b3d2b', stone: '#8f8c84', trim: '#c29a57', plaster: '#e2d8c4' },
  east: { wall: '#e4d8c0', wall2: '#c2b397', roof: '#a5503a', roof2: '#803c2a', wood: '#5c3d28', stone: '#96908a', trim: '#cfa65a', plaster: '#efe6d3' },
  north: { wall: '#74573f', wall2: '#5a4231', roof: '#3e4b5e', roof2: '#2d3846', wood: '#4a3526', stone: '#80808a', trim: '#b58c55', plaster: '#8a6a4d' },
  eastAsia: { wall: '#f0e8d8', wall2: '#d6ccb8', roof: '#3e4a5b', roof2: '#2e3846', wood: '#8f3b2e', stone: '#8f9298', trim: '#cfa65a', plaster: '#f6f0e2' },
  southeastAsia: { wall: '#d9bb8c', wall2: '#b99a6e', roof: '#c87c2c', roof2: '#9c5d1f', wood: '#6d4a2a', stone: '#918c82', trim: '#ffd166', plaster: '#e4caa0' },
  middleEast: { wall: '#e7d4ab', wall2: '#c9b385', roof: '#2f8f9d', roof2: '#237380', wood: '#7a5a38', stone: '#b9a780', trim: '#e3bb4f', plaster: '#f2e4c4' },
  africa: { wall: '#b97d4d', wall2: '#96603a', roof: '#bf9f5c', roof2: '#917841', wood: '#5a3a22', stone: '#8d8676', trim: '#e6c05a', plaster: '#c99060' },
  southAmerica: { wall: '#bbb09b', wall2: '#9b8f7b', roof: '#7f6c57', roof2: '#645341', wood: '#6c4a2d', stone: '#8f8d86', trim: '#dcab45', plaster: '#cfc4ae' },
  steppe: { wall: '#dbcfb6', wall2: '#bfb295', roof: '#c9bda0', roof2: '#a99c80', wood: '#6b4d32', stone: '#8d867a', trim: '#dcab45', plaster: '#ece2cc' },
};
export function archOfCiv(civ: string): string { return CIVS[civ]?.arch || 'west'; }

/** 合并式几何构建器 */
export class GB {
  bodies: THREE.BufferGeometry[] = [];
  accents: THREE.BufferGeometry[] = [];
  private push(g: THREE.BufferGeometry, color: string, accent: boolean, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    paint(g, color);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    (accent ? this.accents : this.bodies).push(g);
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, o: { a?: boolean; rx?: number; ry?: number; rz?: number } = {}) {
    this.push(new THREE.BoxGeometry(w, h, d), color, !!o.a, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0);
  }
  cyl(rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, color: string, o: { a?: boolean; rx?: number; ry?: number; rz?: number } = {}) {
    this.push(new THREE.CylinderGeometry(rt, rb, h, seg), color, !!o.a, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0);
  }
  cone(r: number, h: number, seg: number, x: number, y: number, z: number, color: string, o: { a?: boolean; rx?: number; ry?: number; rz?: number } = {}) {
    this.push(new THREE.ConeGeometry(r, h, seg), color, !!o.a, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0);
  }
  dome(r: number, x: number, y: number, z: number, color: string, o: { a?: boolean } = {}) {
    const g = new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    this.push(g, color, !!o.a, x, y, z);
  }
  /** 屋脊沿 X 的双坡屋顶 */
  roofX(w: number, d: number, rh: number, y: number, color: string, o: { ov?: number; a?: boolean; t?: number } = {}) {
    const ov = o.ov ?? 0.14; const half = d / 2 + ov; const len = Math.hypot(half, rh); const ang = Math.atan2(rh, half);
    const th = o.t ?? 0.09;
    this.box(w + ov * 2, th, len, 0, y + rh / 2, d / 4, color, { a: o.a, rx: ang });
    this.box(w + ov * 2, th, len, 0, y + rh / 2, -d / 4, color, { a: o.a, rx: -ang });
    this.box(w + ov * 2 + 0.04, th + 0.02, 0.14, 0, y + rh + 0.02, 0, color, { a: o.a });
  }
  /** 屋脊沿 Z 的双坡屋顶 */
  roofZ(w: number, d: number, rh: number, y: number, color: string, o: { ov?: number; a?: boolean; t?: number } = {}) {
    const ov = o.ov ?? 0.14; const half = w / 2 + ov; const len = Math.hypot(half, rh); const ang = Math.atan2(rh, half);
    const th = o.t ?? 0.09;
    this.box(len, th, d + ov * 2, w / 4, y + rh / 2, 0, color, { a: o.a, rz: -ang });
    this.box(len, th, d + ov * 2, -w / 4, y + rh / 2, 0, color, { a: o.a, rz: ang });
    this.box(0.14, th + 0.02, d + ov * 2 + 0.04, 0, y + rh + 0.02, 0, color, { a: o.a });
  }
  /** 层叠屋檐（东亚 / 东南亚 / 穹顶等风格化） */
  pyramid(w: number, d: number, h: number, y: number, color: string, o: { a?: boolean; steps?: number; shrink?: number; slab?: number } = {}) {
    const steps = o.steps ?? 3; const shrink = o.shrink ?? 0.26; const slab = o.slab ?? 0.12;
    let cw = w, cd = d;
    for (let i = 0; i < steps; i++) {
      const sh = h / steps;
      this.box(cw, slab, cd, 0, y + sh * (i + 0.6), 0, color, { a: o.a });
      const iw = cw * (1 - shrink), id = cd * (1 - shrink);
      this.box(iw, sh - slab * 0.4, id, 0, y + sh * i + (sh - slab * 0.4) / 2, 0, color, { a: o.a });
      cw *= (1 - shrink * 1.05); cd *= (1 - shrink * 1.05);
    }
    this.box(cw * 0.5, slab * 1.4, cd * 0.5, 0, y + h + 0.03, 0, color, { a: o.a });
  }
  build(): { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null } {
    const body = this.bodies.length ? mergeGeometries(this.bodies, false) : null;
    const accent = this.accents.length ? mergeGeometries(this.accents, false) : null;
    for (const g of this.bodies) g.dispose(); for (const g of this.accents) g.dispose();
    if (body) body.computeBoundingSphere(); if (accent) accent.computeBoundingSphere();
    return { body, accent };
  }
}
function finish(gb: GB): { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null } { return gb.build(); }
function flag(gb: GB, x: number, y: number, z: number, color: string, h = 1.0, s = 1) {
  gb.box(0.05 * s, h, 0.05 * s, x, y + h / 2, z, '#6b4a32');
  gb.box(0.42 * s, 0.26 * s, 0.04 * s, x + 0.24 * s, y + h - 0.15 * s, z, color, { a: true });
}

/* =====================================================================
 *  建筑几何
 * ===================================================================== */
export function makeBuildingGeo(type: string, arch: string, variant = ''): { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null } {
  const P = PALETTES[arch] || PALETTES.west;
  const def = BUILDINGS[type]; const gb = new GB();
  const [fw, fd] = def ? def.size : [1, 1];
  const w = Math.max(0.8, fw * 0.8), d = Math.max(0.8, fd * 0.8);
  const isEast = arch === 'eastAsia' || arch === 'southeastAsia';
  const isME = arch === 'middleEast' || arch === 'africa';
  const isTent = arch === 'steppe' || arch === 'southAmerica';
  // 根据风格切换屋顶色（九大风貌差异）
  const roofCol = P.roof;
  const roofStone = arch === 'central' ? P.stone : roofCol;

  switch (type) {
    case 'farm': {
      gb.box(fw - 0.12, 0.08, fd - 0.12, 0, 0.04, 0, '#6f5334');
      for (let i = 0; i < 5; i++) {
        const z = (i - 2) * (fd - 0.5) / 5;
        if (variant === 'depleted') gb.box(fw - 0.5, 0.05, 0.18, 0, 0.09, z, '#86694a');
        else { gb.box(fw - 0.5, 0.16, 0.24, 0, 0.16, z, arch === 'eastAsia' ? '#7fae4a' : '#94b04a'); gb.box(fw - 0.6, 0.08, 0.12, 0, 0.26, z, '#c9a64a'); }
      }
      break;
    }
    case 'house': {
      gb.box(w * 0.88, 0.14, d * 0.88, 0, 0.07, 0, P.stone);
      if (isTent) {
        gb.cyl(w * 0.42, w * 0.46, 1.15, 10, 0, 0.68, 0, P.plaster);
        gb.cone(w * 0.5, 0.8, 10, 0, 1.65, 0, P.roof, { a: false });
        gb.box(0.36, 0.62, 0.08, 0, 0.5, d * 0.4, P.wood);
        gb.box(0.06, 0.5, 0.06, 0, 2.05, 0, P.wood); gb.box(0.32, 0.2, 0.04, 0.18, 2.2, 0, P.trim, { a: true });
      } else {
        gb.box(w * 0.82, 1.15, d * 0.82, 0, 0.7, 0, arch === 'north' || arch === 'east' ? P.wall : P.plaster);
        gb.box(w * 0.84, 0.28, d * 0.84, 0, 0.28, 0, P.wall2);
        gb.box(0.42, 0.66, 0.1, 0, 0.45, d * 0.41, P.wood);
        gb.box(0.3, 0.34, 0.06, w * 0.24, 0.85, d * 0.42, '#5b7f9c');
        gb.box(w * 0.86, 0.06, d * 0.86, 0, 1.32, 0, P.wood);
        gb.roofX(w * 0.92, d * 0.92, isEast ? 0.55 : 0.8, 1.34, roofCol);
        gb.box(0.28, 0.9, 0.28, w * 0.26, 1.75, -d * 0.18, P.stone);
        if (isME) gb.dome(w * 0.22, 0, 1.44, 0, P.roof2);
      }
      break;
    }
    case 'tc': {
      gb.box(w * 1.02, 0.28, d * 1.02, 0, 0.14, 0, P.stone);
      gb.box(w * 0.9, 0.18, d * 0.9, 0, 0.36, 0, P.wall2);
      gb.box(w * 0.74, 1.5, d * 0.68, -w * 0.05, 1.2, 0, P.plaster);
      gb.box(w * 0.76, 0.22, d * 0.7, -w * 0.05, 0.55, 0, P.wall2);
      for (const sx of [-0.28, -0.05, 0.18]) gb.box(0.1, 1.35, 0.1, w * (sx - 0.05), 1.2, d * 0.35, P.wood);
      gb.box(0.5, 0.82, 0.12, -w * 0.05, 0.85, d * 0.35, P.wood);
      gb.box(0.34, 0.4, 0.06, w * 0.16, 1.38, d * 0.36, '#5b7f9c');
      if (isEast) {
        gb.pyramid(w * 1.02, d * 0.96, 1.05, 1.95, roofStone, { steps: 2, shrink: 0.2 });
      } else if (isME) {
        gb.box(w * 0.8, 0.3, d * 0.74, -w * 0.05, 2.05, 0, P.wall2);
        gb.dome(w * 0.3, -w * 0.16, 2.2, 0, P.roof); gb.dome(w * 0.2, w * 0.12, 2.2, 0, P.roof2);
        gb.cyl(0.16, 0.2, 1.9, 8, w * 0.38, 1.55, -d * 0.34, P.plaster); gb.cone(0.26, 0.5, 8, w * 0.38, 2.75, -d * 0.34, P.trim);
      } else if (isTent) {
        gb.pyramid(w * 0.86, d * 0.82, 0.9, 1.95, P.roof, { steps: 2 });
      } else {
        gb.roofX(w * 0.86, d * 0.82, 0.95, 1.95, roofCol);
        gb.roofZ(w * 0.36, d * 0.42, 0.55, 1.3, roofCol, { ov: 0.1 });
      }
      // 侧塔楼
      const tx = -w * 0.38, tz = d * 0.3;
      gb.box(0.9, 2.9, 0.9, tx, 1.45, tz, P.stone);
      gb.box(1.04, 0.16, 1.04, tx, 2.9, tz, P.wall2);
      for (const [cx, cz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) gb.box(0.18, 0.22, 0.18, tx + cx, 3.1, tz + cz, P.stone);
      if (isEast) gb.cone(0.72, 0.8, 4, tx, 3.4, tz, roofStone, { ry: Math.PI / 4 }); else gb.cone(0.66, 1.05, 8, tx, 3.6, tz, roofCol);
      flag(gb, tx, 3.9, tz, '', 0.01, 0.01);
      gb.box(0.04, 1.25, 0.04, tx, 4.9, tz, P.wood); gb.box(0.44, 0.3, 0.05, tx + 0.25, 5.3, tz, '#fff', { a: true });
      // 台阶
      gb.box(1.1, 0.16, 0.34, -w * 0.05, 0.08, d * 0.5 + 0.15, P.stone);
      break;
    }
    case 'barracks': {
      gb.box(w, 0.16, d, 0, 0.08, 0, P.stone);
      gb.box(w * 0.86, 1.1, d * 0.7, 0, 0.68, -d * 0.05, P.wall);
      gb.box(0.48, 0.72, 0.1, 0, 0.5, d * 0.31, P.wood);
      gb.roofX(w * 0.94, d * 0.8, 0.7, 1.24, roofCol);
      gb.box(0.34, 0.95, 0.34, -w * 0.3, 1.5, -d * 0.14, P.stone);
      flag(gb, w * 0.3, 0.2, d * 0.36, '', 1.5); flag(gb, -w * 0.3, 0.2, d * 0.36, '', 1.3);
      // 兵器架
      for (let i = 0; i < 3; i++) gb.box(0.04, 0.95, 0.04, w * 0.18 + i * 0.14, 0.5, d * 0.4, P.wood, { rz: 0.12 });
      gb.box(w * 0.32, 0.05, 0.05, w * 0.26, 0.75, d * 0.4, P.wood);
      break;
    }
    case 'archeryRange': {
      gb.box(w, 0.1, d, 0, 0.05, 0, P.wall2);
      for (const [px, pz] of [[-w * 0.4, -d * 0.36], [w * 0.4, -d * 0.36], [-w * 0.4, d * 0.28], [w * 0.4, d * 0.28]]) gb.box(0.12, 1.3, 0.12, px, 0.65, pz, P.wood);
      gb.box(w * 0.96, 0.1, d * 0.78, 0, 1.34, -d * 0.04, P.roof, { rx: 0.12 });
      gb.box(w * 0.9, 0.08, 0.12, 0, 1.25, d * 0.3, P.wood);
      gb.cyl(0.26, 0.26, 0.08, 10, w * 0.2, 0.7, d * 0.26, '#e8e0c8', { rx: Math.PI / 2 }); gb.cyl(0.16, 0.16, 0.1, 10, w * 0.2, 0.7, d * 0.26, '#c44638', { rx: Math.PI / 2 });
      gb.cyl(0.26, 0.26, 0.08, 10, -w * 0.14, 0.55, d * 0.3, '#e8e0c8', { rx: Math.PI / 2 }); gb.cyl(0.16, 0.16, 0.1, 10, -w * 0.14, 0.55, d * 0.3, '#c44638', { rx: Math.PI / 2 });
      flag(gb, w * 0.42, 0.1, -d * 0.36, '', 1.7);
      break;
    }
    case 'stable': {
      gb.box(w, 0.12, d, 0, 0.06, 0, P.wall2);
      gb.box(w * 0.82, 1.0, d * 0.55, 0, 0.62, -d * 0.12, P.wall);
      gb.roofX(w * 0.94, d * 0.82, 0.62, 1.15, roofCol);
      for (let i = 0; i < 3; i++) gb.box(0.08, 0.62, 0.08, -w * 0.36 + i * w * 0.36, 0.36, d * 0.44, P.wood);
      gb.box(w * 0.94, 0.07, 0.07, 0, 0.6, d * 0.44, P.wood); gb.box(w * 0.94, 0.07, 0.07, 0, 0.34, d * 0.44, P.wood);
      gb.box(w * 0.34, 0.34, 0.38, -w * 0.24, 0.24, d * 0.2, '#c9a64a');
      gb.box(0.42, 0.5, 0.1, 0, 0.46, d * 0.17, P.wood);
      flag(gb, w * 0.42, 0.1, -d * 0.36, '', 1.6);
      break;
    }
    case 'blacksmith': {
      gb.box(w * 0.9, 1.15, d * 0.82, -w * 0.04, 0.68, 0, arch === 'central' || arch === 'north' ? P.wall2 : P.wall);
      gb.roofX(w * 0.98, d * 0.9, 0.85, 1.26, roofCol);
      gb.box(0.42, 1.7, 0.42, w * 0.28, 1.6, -d * 0.2, P.stone);
      gb.box(0.3, 0.5, 0.08, -w * 0.18, 0.62, d * 0.42, '#3a2a22');
      gb.box(0.42, 0.2, 0.24, -w * 0.18, 0.2, d * 0.52, '#4a4a52');
      gb.box(0.14, 0.16, 0.3, -w * 0.18, 0.36, d * 0.52, '#2c2c32');
      gb.box(0.16, 0.05, 0.05, w * 0.1, 0.45, d * 0.5, P.wood, { rz: 0.4 });
      flag(gb, -w * 0.4, 0.2, d * 0.4, '', 1.3);
      break;
    }
    case 'market': {
      gb.box(w, 0.12, d, 0, 0.06, 0, P.wall2);
      const cols = ['#c4463a', '#d8a33e', '#3f8f7a'];
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * w * 0.3;
        for (const [dx, dz] of [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]]) gb.box(0.07, 0.9, 0.07, x + dx, 0.45, dz, P.wood);
        gb.box(0.9, 0.08, 0.82, x, 0.94, 0, cols[i], { rx: 0.14, a: i === 1 });
        gb.box(0.72, 0.22, 0.5, x, 0.36, 0.05, P.wood);
        gb.box(0.18, 0.16, 0.18, x - 0.2, 0.55, 0.1, i === 0 ? '#c4463a' : '#d8a33e'); gb.box(0.16, 0.16, 0.16, x + 0.2, 0.55, -0.08, '#7fae4a');
      }
      gb.box(0.5, 0.4, 0.5, w * 0.38, 0.2, d * 0.34, '#b58a54');
      break;
    }
    case 'mill': {
      gb.box(w * 0.86, 0.2, d * 0.86, 0, 0.1, 0, P.stone);
      if (arch === 'eastAsia' || arch === 'southeastAsia') {
        gb.box(w * 0.62, 1.0, d * 0.56, 0, 0.7, 0, P.plaster); gb.roofX(w * 0.9, d * 0.8, 0.7, 1.2, roofCol);
        gb.cyl(0.5, 0.5, 0.14, 12, w * 0.34, 0.42, d * 0.24, P.wood, { rx: Math.PI / 2 });
        gb.box(0.1, 0.7, 0.1, w * 0.34, 0.42, d * 0.24, P.wood, { rz: 0.7 });
      } else {
        gb.cyl(w * 0.3, w * 0.36, 1.6, 8, 0, 0.9, 0, P.plaster);
        gb.cyl(w * 0.36, w * 0.36, 0.18, 8, 0, 1.78, 0, P.wood);
        gb.cone(w * 0.32, 0.9, 8, 0, 2.3, 0, roofCol);
        gb.box(0.5, 0.65, 0.08, 0, 0.5, w * 0.3, P.wood);
        // 风车叶片
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; gb.box(0.12, 1.0, 0.05, Math.sin(a) * 0.55, 1.75 + Math.cos(a) * 0.55, w * 0.36 + 0.06, P.wood, { rz: -a }); gb.box(0.2, 0.6, 0.04, Math.sin(a) * 0.7, 1.75 + Math.cos(a) * 0.7, w * 0.36 + 0.09, '#efe6d0', { rz: -a, a: true }); }
        gb.box(0.1, 0.1, 0.3, 0, 1.75, w * 0.36, P.wood);
      }
      break;
    }
    case 'lumberCamp': {
      gb.box(w * 0.9, 0.1, d * 0.9, 0, 0.05, 0, P.wall2);
      gb.box(w * 0.52, 0.9, d * 0.52, -w * 0.16, 0.55, -d * 0.12, P.wood);
      gb.roofX(w * 0.68, d * 0.66, 0.45, 1.02, roofStone, { ov: 0.08 });
      for (let i = 0; i < 3; i++) gb.cyl(0.13, 0.13, w * 0.55, 7, w * 0.2, 0.15 + (i % 2) * 0.16, d * 0.1 + i * 0.26, i % 2 ? '#8a5e3a' : '#6b4a32', { rz: Math.PI / 2 });
      gb.box(0.5, 0.07, 0.5, w * 0.25, 0.55, -d * 0.24, P.wood);
      flag(gb, -w * 0.4, 0.1, d * 0.4, '', 1.2);
      break;
    }
    case 'miningCamp': {
      gb.box(w * 0.9, 0.1, d * 0.9, 0, 0.05, 0, P.wall2);
      gb.box(w * 0.5, 0.85, d * 0.5, -w * 0.18, 0.52, -d * 0.14, P.wall);
      gb.roofX(w * 0.66, d * 0.64, 0.45, 0.98, roofStone, { ov: 0.08 });
      gb.box(0.62, 0.3, 0.44, w * 0.2, 0.25, d * 0.14, '#5a5f68');
      gb.cyl(0.13, 0.13, 0.08, 8, w * 0.2 - 0.2, 0.14, d * 0.14 + 0.24, '#3a3a40', { rx: Math.PI / 2 }); gb.cyl(0.13, 0.13, 0.08, 8, w * 0.2 + 0.2, 0.14, d * 0.14 + 0.24, '#3a3a40', { rx: Math.PI / 2 });
      gb.cone(0.28, 0.3, 6, w * 0.2, 0.52, d * 0.14, P.trim); gb.cone(0.22, 0.26, 6, w * 0.34, 0.48, d * 0.2, '#c9ccd2');
      flag(gb, -w * 0.4, 0.1, d * 0.4, '', 1.2);
      break;
    }
    case 'dock': {
      gb.box(w, 0.16, d, 0, 0.3, 0, P.wood);
      for (const [px, pz] of [[-w * 0.42, -d * 0.42], [w * 0.42, -d * 0.42], [-w * 0.42, d * 0.42], [w * 0.42, d * 0.42], [0, -d * 0.42], [0, d * 0.42]]) gb.cyl(0.09, 0.1, 1.1, 6, px, 0.15, pz, '#4a3526');
      gb.box(w * 0.55, 0.9, d * 0.4, -w * 0.16, 0.85, 0, P.wood); gb.roofX(w * 0.62, d * 0.5, 0.4, 1.3, roofStone, { ov: 0.06 });
      gb.box(0.08, 1.7, 0.08, w * 0.3, 1.1, d * 0.28, P.wood); gb.box(0.8, 0.07, 0.07, w * 0.3 + 0.35, 1.9, d * 0.28, P.wood, { rz: 0.32 });
      gb.box(0.04, 0.9, 0.04, w * 0.3 + 0.7, 1.45, d * 0.28, P.wood);
      flag(gb, -w * 0.4, 0.3, -d * 0.4, '', 1.5);
      gb.box(0.8, 0.3, 0.36, w * 0.1, 0.36, -d * 0.28, '#7a5a3a'); gb.box(0.1, 0.9, 0.1, w * 0.1, 0.9, -d * 0.28, P.wood); gb.box(0.5, 0.5, 0.05, w * 0.1 + 0.2, 1.05, -d * 0.28, '#efe6d0', { a: true });
      break;
    }
    case 'palisaadewall': break;
    case 'palisadeWall': {
      for (let i = 0; i < 3; i++) {
        const z = (i - 1) * 0.3;
        gb.cyl(0.1, 0.13, 1.25 - (i === 1 ? 0 : 0.1), 6, 0, 0.62, z, i % 2 ? '#7a5436' : '#6b4a32');
        gb.cone(0.12, 0.28, 6, 0, 1.36 - (i === 1 ? 0 : 0.1), z, '#8a6240');
      }
      gb.box(0.95, 0.1, 0.1, 0, 0.82, 0, '#5a3e2a'); gb.box(0.95, 0.1, 0.1, 0, 0.38, 0, '#5a3e2a');
      break;
    }
    case 'stoneWall': {
      gb.box(0.94, 1.45, 0.94, 0, 0.72, 0, P.stone);
      gb.box(0.98, 0.14, 0.98, 0, 1.44, 0, P.wall2);
      for (const [cx, cz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) gb.box(0.24, 0.26, 0.24, cx, 1.62, cz, P.stone);
      gb.box(0.94, 0.16, 0.94, 0, 0.08, 0, '#6e6c66');
      break;
    }
    case 'palisadeGate': case 'stoneGate': {
      const isStone = type === 'stoneGate'; const mat = isStone ? P.stone : '#6b4a32'; const isOpen = variant === 'open';
      gb.box(0.4, 1.7, 1.0, 1.62, 0.85, 0, mat); gb.box(0.4, 1.7, 1.0, -1.62, 0.85, 0, mat);
      gb.box(3.7, 0.34, 1.0, 0, 1.9, 0, isStone ? P.wall2 : '#7a5436');
      if (isStone) { gb.box(0.5, 0.22, 1.05, 1.62, 1.9, 0, P.stone); gb.box(0.5, 0.22, 1.05, -1.62, 1.9, 0, P.stone); gb.box(1.4, 0.46, 0.9, 0, 2.3, 0, P.wall2); }
      if (!isOpen) {
        for (let i = 0; i < 4; i++) gb.box(0.14, 1.5, 0.16, -1.05 + i * 0.7, 0.8, 0, isStone ? '#6c6c72' : '#8a6240');
        gb.box(3.1, 0.14, 0.2, 0, 1.25, 0, isStone ? '#5b5b60' : '#6b4a32'); gb.box(3.1, 0.14, 0.2, 0, 0.55, 0, isStone ? '#5b5b60' : '#6b4a32');
      }
      break;
    }
    case 'watchTower': {
      gb.box(1.0, 0.26, 1.0, 0, 0.13, 0, '#6e6c66');
      gb.box(0.78, 2.15, 0.78, 0, 1.3, 0, P.stone);
      gb.box(0.8, 0.18, 0.8, 0, 0.92, 0, P.wall2);
      gb.box(1.04, 0.16, 1.04, 0, 2.42, 0, P.wall2);
      for (const [cx, cz] of [[-0.44, -0.44], [0.44, -0.44], [-0.44, 0.44], [0.44, 0.44]]) gb.box(0.18, 0.34, 0.18, cx, 2.6, cz, P.stone);
      gb.box(0.3, 0.56, 0.06, 0, 1.7, 0.39, '#2f2a26');
      if (isEast) gb.pyramid(1.16, 1.16, 0.5, 2.7, roofStone, { steps: 2, shrink: 0.3 }); else gb.cone(0.78, 0.95, 4, 0, 3.25, 0, roofCol, { ry: Math.PI / 4 });
      flag(gb, 0.24, 2.85, -0.24, '', 1.0, 0.9);
      break;
    }
    case 'monastery': {
      gb.box(w * 0.94, 0.16, d * 0.94, 0, 0.08, 0, P.stone);
      gb.box(w * 0.66, 1.3, d * 0.62, -w * 0.08, 0.8, 0, P.plaster);
      gb.roofX(w * 0.76, d * 0.72, 0.72, 1.44, roofCol);
      gb.box(0.95, 2.55, 0.95, w * 0.3, 1.45, d * 0.08, P.wall);
      gb.roofZ(w * 0.42, d * 0.34, 0.42, 1.4, roofStone, { ov: 0.06 });
      if (isEast) gb.pyramid(1.15, 1.15, 0.7, 2.76, roofStone, { steps: 2, shrink: 0.3 }); else gb.cone(0.68, 1.15, 8, w * 0.3, 3.4, d * 0.08, roofCol);
      gb.box(0.46, 0.8, 0.08, -w * 0.08, 0.56, d * 0.32, P.wood);
      gb.cyl(0.1, 0.1, 0.05, 8, -w * 0.08, 1.35, d * 0.34, P.trim, { rx: Math.PI / 2 });
      gb.box(0.06, 0.42, 0.08, w * 0.3, 4.05, d * 0.08, P.trim, { a: true }); gb.box(0.26, 0.06, 0.08, w * 0.3, 4.05, d * 0.08, P.trim, { a: true });
      break;
    }
    case 'university': {
      gb.box(w * 0.96, 0.18, d * 0.96, 0, 0.09, 0, P.stone);
      gb.box(w * 0.82, 1.5, d * 0.62, 0, 0.95, -d * 0.06, P.wall);
      gb.box(w * 0.86, 0.16, d * 0.66, 0, 1.76, -d * 0.06, P.wall2);
      for (let i = 0; i < 4; i++) gb.cyl(0.1, 0.1, 1.3, 8, (-1.5 + i) * w * 0.2, 0.86, d * 0.28, P.plaster);
      gb.box(w * 0.86, 0.14, d * 0.18, 0, 1.56, d * 0.28, P.trim);
      if (isME) gb.dome(w * 0.3, 0, 1.86, -d * 0.05, P.roof); else gb.roofX(w * 0.9, d * 0.7, 0.7, 1.86, roofCol);
      gb.roofZ(w * 0.44, d * 0.4, 0.5, 2.2, roofStone, { ov: 0.06 });
      for (let i = 0; i < 3; i++) gb.box(0.8, 0.2, 0.4, -w * 0.05, 0.1 - i * 0.0, d * 0.46 + 0.16 + i * 0.2, P.stone);
      flag(gb, w * 0.38, 2.5, -d * 0.24, '', 0.9);
      break;
    }
    case 'siegeWorkshop': {
      gb.box(w, 0.1, d, 0, 0.05, 0, P.wall2);
      for (const [px, pz] of [[-w * 0.4, -d * 0.38], [w * 0.4, -d * 0.38], [-w * 0.4, d * 0.32], [w * 0.4, d * 0.32]]) gb.box(0.14, 1.55, 0.14, px, 0.78, pz, P.wood);
      gb.box(w * 0.98, 0.1, d * 0.86, 0, 1.6, -d * 0.04, P.roof, { rx: 0.1 });
      gb.cyl(0.36, 0.36, 0.14, 10, w * 0.22, 0.42, d * 0.16, P.wood, { rx: Math.PI / 2 }); gb.box(0.06, 0.72, 0.06, w * 0.22, 0.42, d * 0.16, P.stone);
      gb.cyl(0.26, 0.26, 0.12, 10, -w * 0.2, 0.32, d * 0.2, P.wood, { rx: Math.PI / 2 });
      gb.box(w * 0.5, 0.3, 0.5, -w * 0.12, 0.25, -d * 0.16, '#8a6240'); gb.box(0.14, 0.7, 0.14, w * 0.26, 1.1, -d * 0.28, P.stone); gb.box(0.42, 0.34, 0.42, w * 0.26, 1.55, -d * 0.28, '#4a4a52');
      flag(gb, -w * 0.42, 0.2, d * 0.36, '', 1.7);
      break;
    }
    case 'castle': {
      gb.box(w * 1.0, 0.3, d * 1.0, 0, 0.15, 0, '#6c6a66');
      gb.box(w * 0.7, 2.5, d * 0.7, 0, 1.55, 0, P.stone);
      gb.box(w * 0.74, 0.24, d * 0.74, 0, 2.75, 0, P.wall2);
      for (let i = 0; i < 5; i++) { const t = (i - 2) * 0.24; gb.box(0.26, 0.3, 0.26, t * w * 0.86 / 1.0 * 0.96, 2.98, d * 0.35, P.stone); gb.box(0.26, 0.3, 0.26, t * w * 0.86 * 0.96, 2.98, -d * 0.35, P.stone); }
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const tx = sx * w * 0.41, tz = sz * d * 0.41;
        gb.cyl(0.62, 0.68, 3.3, 10, tx, 1.75, tz, P.stone);
        gb.cyl(0.72, 0.72, 0.22, 10, tx, 3.42, tz, P.wall2);
        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; gb.box(0.22, 0.26, 0.22, tx + Math.cos(a) * 0.6, 3.66, tz + Math.sin(a) * 0.6, P.stone); }
        if (isEast) gb.cone(0.8, 0.9, 4, tx, 4.05, tz, roofStone, { ry: Math.PI / 4 }); else gb.cone(0.72, 1.15, 10, tx, 4.25, tz, roofCol);
        flag(gb, tx, 4.7, tz, '', 0.9, 0.9);
      }
      gb.box(w * 0.42, 0.5, d * 0.42, 0, 3.25, 0, P.wall2);
      gb.box(w * 0.46, 0.22, d * 0.46, 0, 3.46, 0, P.stone);
      if (isEast) gb.pyramid(w * 0.52, d * 0.52, 0.75, 3.55, roofStone, { steps: 2, shrink: 0.3 }); else gb.roofZ(w * 0.36, d * 0.36, 0.55, 3.55, roofCol, { ov: 0.1 });
      gb.box(0.72, 1.15, 0.16, 0, 0.86, d * 0.35, '#2d2926'); gb.box(0.9, 0.2, 0.22, 0, 1.5, d * 0.36, P.trim);
      gb.box(0.3, 0.52, 0.08, 0, 1.95, d * 0.36, '#2a2624'); gb.box(0.28, 0.5, 0.08, w * 0.2, 1.8, d * 0.36, '#2a2624'); gb.box(0.28, 0.5, 0.08, -w * 0.2, 1.8, d * 0.36, '#2a2624');
      break;
    }
    case 'wonder': {
      const big = 2.2;
      gb.box(w * 1.02, 0.26, d * 1.02, 0, 0.13, 0, '#7a7770');
      gb.box(w * 0.86, 0.28, d * 0.86, 0, 0.4, 0, P.wall2);
      gb.box(w * 0.7, 0.28, d * 0.7, 0, 0.68, 0, P.stone);
      if (isEast) {
        gb.box(w * 0.52, 1.35, d * 0.52, 0, 1.48, 0, P.plaster);
        gb.pyramid(w * 0.86, d * 0.86, 0.8, 2.16, roofStone, { steps: 2, shrink: 0.2 });
        gb.box(w * 0.38, 1.1, d * 0.38, 0, 3.4, 0, P.plaster);
        gb.pyramid(w * 0.66, d * 0.66, 0.7, 3.96, roofStone, { steps: 2, shrink: 0.22 });
        gb.box(w * 0.24, 0.9, d * 0.24, 0, 5.1, 0, P.plaster);
        gb.pyramid(w * 0.5, d * 0.5, 0.7, 5.56, roofStone, { steps: 2, shrink: 0.25 });
        gb.cyl(0.07, 0.07, 1.2, 6, 0, 6.8, 0, P.trim, { a: true }); gb.dome(0.2, 0, 6.35, 0, P.trim, { a: true });
      } else if (isME) {
        gb.box(w * 0.56, 1.7, d * 0.56, 0, 1.65, 0, P.plaster);
        gb.dome(w * 0.3, 0, 2.5, 0, P.roof); gb.cyl(0.08, 0.08, 0.7, 6, 0, 3.75, 0, P.trim, { a: true });
        gb.dome(w * 0.16, w * 0.26, 2.2, d * 0.18, P.roof2); gb.dome(w * 0.16, -w * 0.26, 2.2, -d * 0.18, P.roof2);
        for (const [mx, mz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { gb.cyl(0.16, 0.22, 3.3, 8, mx * w * 0.36, 1.85, mz * d * 0.36, P.plaster); gb.cone(0.24, 0.6, 8, mx * w * 0.36, 3.8, mz * d * 0.36, P.trim); }
      } else {
        gb.box(w * 0.5, 2.1, d * 0.52, 0, 1.85, 0, P.plaster);
        gb.roofX(w * 0.6, d * 0.58, big, 2.9, roofCol);
        for (const sx of [-1, 1]) {
          gb.box(0.95, 3.0, 0.95, sx * w * 0.3, 1.7, d * 0.28, P.wall);
          gb.cone(0.72, 2.3, 4, sx * w * 0.3, 4.4, d * 0.28, roofCol, { ry: Math.PI / 4 });
          gb.box(0.06, 0.5, 0.06, sx * w * 0.3, 5.75, d * 0.28, P.trim, { a: true });
        }
        gb.roofZ(w * 0.5, d * 0.3, 1.1, 3.65, roofCol, { ov: 0.08 });
        gb.cyl(0.08, 0.08, 0.9, 6, 0, 5.0, 0, P.trim, { a: true });
      }
      flag(gb, w * 0.44, 0.9, d * 0.42, '', 2.4, 1.3);
      break;
    }
    default: {
      gb.box(w * 0.8, 1.2, d * 0.8, 0, 0.6, 0, P.wall);
      gb.roofX(w, d, 0.6, 1.2, roofCol);
    }
  }
  return finish(gb);
}

/* =====================================================================
 *  兵种几何
 * ===================================================================== */
function humanoid(gb: GB, leg: string, skin = '#e0b48a', scale = 1, hat = '') {
  const s = scale;
  gb.box(0.12 * s, 0.26 * s, 0.14 * s, -0.08 * s, 0.13 * s, 0, leg); gb.box(0.12 * s, 0.26 * s, 0.14 * s, 0.08 * s, 0.13 * s, 0, leg);
  gb.box(0.3 * s, 0.34 * s, 0.22 * s, 0, 0.44 * s, 0, '#c9c2b4');           // 躯干底色
  gb.box(0.32 * s, 0.2 * s, 0.24 * s, 0, 0.5 * s, 0, '#ffffff', { a: true }); // 阵营色外衣
  gb.box(0.22 * s, 0.22 * s, 0.2 * s, 0, 0.74 * s, 0, skin);
  if (hat) gb.box(0.26 * s, 0.12 * s, 0.24 * s, 0, 0.86 * s, 0, hat);
}
function horse(gb: GB, color: string, rider = true, cap = ''): void {
  gb.box(0.78, 0.34, 0.32, 0, 0.52, 0, color);
  gb.box(0.2, 0.46, 0.22, 0.4, 0.72, 0, color, { rz: -0.45 });
  gb.box(0.3, 0.2, 0.18, 0.56, 0.94, 0, color);
  for (const [lx, lz] of [[-0.28, -0.11], [-0.28, 0.11], [0.28, -0.11], [0.28, 0.11]]) gb.box(0.1, 0.42, 0.1, lx, 0.21, lz, color);
  gb.box(0.08, 0.42, 0.08, -0.42, 0.62, 0, '#3a2a1c', { rz: 0.5 });
  if (rider) {
    gb.box(0.26, 0.34, 0.22, 0, 0.9, 0, '#ffffff', { a: true });
    gb.box(0.2, 0.2, 0.18, 0, 1.16, 0, '#e0b48a');
    if (cap) gb.cyl(0.14, 0.16, 0.12, 8, 0, 1.3, 0, cap);
  }
}
export function makeUnitGeo(type: string): { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null } {
  const def = UNITS[type]; const gb = new GB();
  if (!def) { gb.box(0.3, 0.4, 0.3, 0, 0.2, 0, '#ccc'); return finish(gb); }
  const id = def.id; const cls = def.cls; const hero = !!def.hero;
  switch (id) {
    case 'villager': {
      humanoid(gb, '#7a5a3a', '#e0b48a', 0.92, '#b58a54');
      gb.box(0.05, 0.5, 0.05, 0.2, 0.5, 0.06, '#8a6240', { rz: -0.25 }); gb.box(0.14, 0.08, 0.06, 0.26, 0.75, 0.06, '#9c9ca4', { rz: -0.25 });
      break;
    }
    case 'king': case 'monk': {
      humanoid(gb, '#5a4a3a', '#e0b48a', 0.95, '');
      gb.box(0.36, 0.55, 0.28, 0, 0.36, 0, id === 'monk' ? '#8a6a4a' : '#333333'); gb.box(0.34, 0.24, 0.26, 0, 0.52, 0, '#ffffff', { a: true });
      gb.cyl(0.15, 0.17, 0.16, 8, 0, 0.92, 0, '#e3bb4f'); gb.box(0.06, 0.24, 0.06, 0.22, 0.5, 0.12, '#cfa65a');
      break;
    }
    case 'tradeCart': {
      gb.box(0.68, 0.3, 0.46, 0, 0.42, 0, '#8a6240'); gb.box(0.5, 0.22, 0.34, 0, 0.66, 0, '#efe6d0', { a: true });
      gb.cyl(0.2, 0.2, 0.08, 10, -0.22, 0.2, 0.27, '#5a3e2a', { rx: Math.PI / 2 }); gb.cyl(0.2, 0.2, 0.08, 10, 0.22, 0.2, 0.27, '#5a3e2a', { rx: Math.PI / 2 });
      gb.cyl(0.2, 0.2, 0.48, 10, 0, 0.2, 0, '#3a3a40', { rx: Math.PI / 2 });
      gb.box(0.16, 0.34, 0.2, 0.5, 0.5, 0, '#d8b48a'); gb.box(0.22, 0.18, 0.18, 0.62, 0.7, 0, '#d8b48a');
      break;
    }
    case 'fishingShip': case 'tradeCog': case 'transportShip': case 'galley': case 'fireShip': case 'fastFireShip': case 'demolitionShip': case 'heavyDemoShip': case 'cannonGalleon': case 'warGalley': {
      const isBig = id === 'cannonGalleon' || id === 'transportShip';
      const L = isBig ? 1.5 : 1.25, Wd = isBig ? 0.62 : 0.48;
      gb.box(L, 0.3, Wd, 0, 0.26, 0, '#7a5434');
      gb.box(L * 0.32, 0.24, Wd * 0.7, L * 0.52, 0.4, 0, '#8a6240', { rz: -0.3 });
      gb.box(L * 0.2, 0.26, Wd * 0.6, -L * 0.5, 0.42, 0, '#6b4a32', { rz: 0.35 });
      gb.box(L * 0.86, 0.08, Wd * 0.86, 0, 0.12, 0, '#5a3e2a');
      gb.box(0.07, 1.2, 0.07, 0, 1.0, 0, '#5a3e2a');
      gb.box(0.52, 0.72, 0.05, 0.14, 1.2, 0, '#ffffff', { a: true });
      if (id === 'galley' || id === 'warGalley') { gb.box(0.6, 0.14, 0.08, L * 0.62, 0.46, 0, '#9c9ca4', { rz: -0.35 }); gb.box(0.5, 0.26, 0.14, 0, 0.46, 0, '#8a6240'); for (let i = 0; i < 3; i++) gb.box(0.05, 0.05, 0.9, -0.4 + i * 0.4, 0.3, 0, '#5a3e2a'); }
      if (id === 'fireShip' || id === 'fastFireShip') { gb.box(0.34, 0.26, 0.3, L * 0.46, 0.56, 0, '#b0402a'); gb.cone(0.2, 0.42, 6, L * 0.46, 0.86, 0, '#f0a030'); }
      if (id === 'demolitionShip' || id === 'heavyDemoShip') { gb.cyl(0.22, 0.22, 0.5, 8, 0.1, 0.56, 0, '#5a4432', { rz: Math.PI / 2 }); gb.box(0.12, 0.12, 0.56, 0.1, 0.8, 0, '#3a3a40'); }
      if (id === 'fishingShip') { gb.box(0.36, 0.08, 0.08, -0.4, 0.9, 0.1, '#5a3e2a', { rz: 0.8 }); gb.box(0.3, 0.3, 0.3, -0.2, 0.4, 0, '#c9b48a'); }
      if (id === 'tradeCog') { gb.box(0.35, 0.26, 0.34, -0.2, 0.52, 0, '#d8a33e'); gb.box(0.3, 0.24, 0.3, 0.2, 0.6, 0, '#b06a45'); }
      if (id === 'transportShip') { gb.box(0.6, 0.34, 0.44, -0.1, 0.62, 0, '#b58a54'); gb.box(0.2, 0.2, 0.3, 0.42, 0.6, 0, '#d8a33e'); }
      if (id === 'cannonGalleon') { gb.box(0.5, 0.2, 0.22, 0.3, 0.62, 0.14, '#3a3a42'); gb.box(0.3, 0.16, 0.16, 0.62, 0.72, 0.14, '#2c2c32', { rz: -0.2 }); gb.cyl(0.17, 0.17, 0.1, 8, 0.62, 0.76, 0.14, '#2c2c32', { rz: Math.PI / 2 }); }
      break;
    }
    case 'trebuchet': {
      gb.box(0.2, 0.22, 0.7, -0.28, 0.2, 0, '#7a5434'); gb.box(0.2, 0.22, 0.7, 0.28, 0.2, 0, '#7a5434');
      gb.box(0.1, 1.2, 0.1, 0, 0.8, 0.1, '#6b4a32'); gb.box(0.1, 1.2, 0.1, 0, 0.8, -0.1, '#6b4a32');
      gb.box(0.9, 0.1, 0.8, 0, 1.38, 0, '#7a5434');
      gb.box(1.5, 0.1, 0.1, -0.15, 1.35, 0, '#8a6240', { rz: 0.42 });
      gb.box(0.34, 0.34, 0.36, -0.62, 1.0, 0, '#5a5f68'); gb.box(0.08, 0.34, 0.08, 0.62, 1.72, 0, '#5a3e2a');
      gb.box(0.04, 0.5, 0.04, 0.4, 1.86, 0, '#ffffff', { a: true });
      for (const [wx, wz] of [[-0.28, -0.3], [-0.28, 0.3], [0.28, -0.3], [0.28, 0.3]]) gb.cyl(0.16, 0.16, 0.1, 8, wx, 0.16, wz, '#5a3e2a', { rx: Math.PI / 2 });
      break;
    }
    case 'batteringRam': case 'heavyRam': {
      gb.box(0.95, 0.26, 0.62, 0, 0.4, 0, '#7a5434');
      for (const [wx, wz] of [[-0.32, -0.3], [-0.32, 0.3], [0.32, -0.3], [0.32, 0.3]]) gb.cyl(0.17, 0.17, 0.1, 8, wx, 0.18, wz, '#4a3a2a', { rx: Math.PI / 2 });
      gb.cyl(0.11, 0.13, 1.15, 8, 0.15, 0.62, 0, '#8a6240', { rz: Math.PI / 2 }); gb.cyl(0.17, 0.17, 0.18, 8, 0.7, 0.62, 0, '#9c9ca4', { rz: Math.PI / 2 });
      gb.box(1.1, 0.08, 0.72, 0, 1.02, 0, '#8a6240'); gb.box(1.1, 0.08, 0.06, 0, 0.92, -0.32, '#ffffff', { a: true });
      for (const px of [-0.45, 0.45]) for (const pz of [-0.3, 0.3]) gb.box(0.07, 0.62, 0.07, px, 0.7, pz, '#6b4a32');
      break;
    }
    case 'mangonel': case 'onager': {
      gb.box(0.86, 0.2, 0.56, 0, 0.32, 0, '#7a5434');
      for (const [wx, wz] of [[-0.3, -0.28], [-0.3, 0.28], [0.3, -0.28], [0.3, 0.28]]) gb.cyl(0.15, 0.15, 0.1, 8, wx, 0.15, wz, '#5a3e2a', { rx: Math.PI / 2 });
      gb.box(0.1, 1.05, 0.1, -0.1, 0.9, -0.16, '#6b4a32'); gb.box(0.1, 1.05, 0.1, -0.1, 0.9, 0.16, '#6b4a32');
      gb.box(1.1, 0.09, 0.09, 0.12, 1.28, 0, '#8a6240', { rz: -0.7 }); gb.cyl(0.17, 0.14, 0.24, 8, 0.55, 1.55, 0, '#5a5f68'); gb.box(0.06, 0.8, 0.06, -0.42, 1.0, 0, '#5a3e2a', { rz: 0.2 });
      break;
    }
    case 'scorpion': case 'heavyScorpion': {
      gb.box(0.78, 0.18, 0.5, 0, 0.3, 0, '#7a5434');
      for (const [wx, wz] of [[-0.26, -0.25], [-0.26, 0.25], [0.26, -0.25], [0.26, 0.25]]) gb.cyl(0.14, 0.14, 0.1, 8, wx, 0.14, wz, '#5a3e2a', { rx: Math.PI / 2 });
      gb.box(0.08, 0.5, 0.08, 0, 0.58, 0, '#6b4a32'); gb.box(0.7, 0.08, 0.5, 0, 0.84, 0, '#8a6240'); gb.box(0.7, 0.06, 0.06, 0.28, 0.9, 0.18, '#ffffff', { a: true });
      gb.box(0.75, 0.06, 0.06, 0.22, 0.92, 0, '#3a3a40'); gb.box(0.06, 0.06, 0.78, 0.34, 0.94, 0, '#6b4a32');
      break;
    }
    case 'kona': case 'eliteKona': {
      horse(gb, '#6b4a32', true, '#d8a33e'); gb.box(0.06, 0.9, 0.06, 0.36, 1.05, 0.18, '#8a6240', { rz: -0.4 }); gb.box(0.22, 0.2, 0.06, 0.5, 1.36, 0.18, '#d8a33e', { rz: 0.3 });
      break;
    }
    case 'slingerRider': case 'eliteSlingerRider': {
      horse(gb, '#8a6a4a', true, '#5a3e2a'); gb.box(0.04, 0.42, 0.04, 0.12, 1.18, 0.24, '#5a3e2a', { rz: 0.7 }); gb.box(0.16, 0.06, 0.06, 0.24, 1.38, 0.24, '#5a3e2a');
      break;
    }
    case 'richard': case 'jadwiga': case 'jogaila': case 'vytautas': {
      horse(gb, '#b8b4ac', true, hero ? '#e3bb4f' : '#9c9ca4');
      gb.box(0.06, 1.25, 0.06, 0.42, 1.1, 0.16, '#8a6240', { rz: -0.75 }); gb.cone(0.08, 0.3, 4, 0.88, 1.52, 0.16, '#d8d8de', { rz: -0.75 });
      gb.box(0.34, 0.5, 0.06, -0.28, 1.0, -0.2, '#ffffff', { a: true });
      gb.box(0.2, 0.1, 0.22, 0, 1.42, 0, '#e3bb4f'); break;
    }
    case 'leloi': case 'wangjian': {
      humanoid(gb, '#4a3a2a', '#e0b48a', 1.15, hero ? '#e3bb4f' : '#4a4a52');
      gb.box(0.36, 0.3, 0.22, 0, 0.56, 0, '#ffffff', { a: true });
      gb.box(0.06, 1.05, 0.06, 0.3, 0.75, 0.12, '#8a6240', { rz: -0.25 }); gb.box(0.24, 0.08, 0.06, 0.42, 1.25, 0.12, '#d8d8de', { rz: -0.25 });
      gb.box(0.34, 0.56, 0.06, -0.2, 0.62, 0.16, '#b08d57');
      break;
    }
    case 'mongke': {
      horse(gb, '#7a5a3a', true, '#e3bb4f'); gb.box(0.05, 0.8, 0.05, 0.36, 1.2, 0.16, '#8a6240', { rz: -1.0 }); gb.box(0.32, 0.5, 0.06, -0.26, 1.0, -0.2, '#ffffff', { a: true });
      break;
    }
  }
  if (gb.bodies.length === 0) {
    if (id === 'warElephant' || id === 'eliteElephant' || id === 'warElephantP' || id === 'eliteWarElephantP') {
      const col = '#9a9aa2';
      gb.box(1.0, 0.62, 0.62, 0, 0.78, 0, col);
      for (const [lx, lz] of [[-0.34, -0.22], [-0.34, 0.22], [0.34, -0.22], [0.34, 0.22]]) gb.box(0.2, 0.52, 0.2, lx, 0.26, lz, col);
      gb.box(0.34, 0.44, 0.42, 0.56, 0.88, 0, col); gb.box(0.16, 0.52, 0.16, 0.76, 0.56, 0, col, { rz: 0.25 });
      gb.box(0.06, 0.06, 0.08, 0.74, 0.88, -0.2, '#f2ead2'); gb.box(0.06, 0.06, 0.08, 0.74, 0.88, 0.2, '#f2ead2');
      gb.box(0.62, 0.18, 0.56, -0.04, 1.2, 0, '#b08d57'); gb.box(0.4, 0.34, 0.44, -0.04, 1.44, 0, '#ffffff', { a: true }); gb.box(0.18, 0.2, 0.18, -0.04, 1.68, 0, '#e0b48a');
      gb.box(0.5, 0.08, 0.64, -0.04, 1.1, 0, '#ffffff', { a: true });
    } else if (id === 'camel' || id === 'heavyCamel' || id === 'mamluk' || id === 'eliteMamluk') {
      const col = '#c9a36a';
      gb.box(0.78, 0.32, 0.3, 0, 0.58, 0, col); gb.cone(0.2, 0.3, 6, 0, 0.9, 0, col);
      gb.box(0.18, 0.5, 0.18, 0.42, 0.82, 0, col, { rz: -0.35 }); gb.box(0.28, 0.18, 0.16, 0.58, 1.06, 0, col);
      for (const [lx, lz] of [[-0.28, -0.1], [-0.28, 0.1], [0.28, -0.1], [0.28, 0.1]]) gb.box(0.09, 0.48, 0.09, lx, 0.24, lz, col);
      gb.box(0.26, 0.34, 0.22, 0, 1.0, 0, '#ffffff', { a: true }); gb.box(0.2, 0.2, 0.18, 0, 1.26, 0, '#e0b48a'); gb.cyl(0.15, 0.18, 0.16, 8, 0, 1.4, 0, id.includes('Mamluk') ? '#d8c8a0' : '#b08d57');
      gb.box(0.06, 0.8, 0.06, 0.44, 1.15, 0.14, '#8a6240', { rz: -0.5 }); gb.box(0.2, 0.07, 0.06, 0.72, 1.35, 0.14, '#d8d8de', { rz: -0.5 });
    } else if (id === 'scout' || id === 'lightCavalry' || id === 'knight' || id === 'paladin' || id === 'cavArcher' || id === 'heavyCavArcher' || id === 'mangudai' || id === 'eliteMangudai' || id === 'kona') {
      const col = id === 'knight' || id === 'paladin' ? '#d8d2c4' : id === 'mangudai' || id === 'eliteMangudai' ? '#6a5a4a' : '#7a5a3a';
      horse(gb, col, true, id === 'knight' || id === 'paladin' ? '#b8bcc4' : '');
      if (id === 'mangudai' || id === 'eliteMangudai' || id === 'cavArcher' || id === 'heavyCavArcher') { gb.box(0.05, 0.56, 0.05, 0.3, 1.14, 0.2, '#6b4a32', { rz: 0.9 }); gb.box(0.05, 0.5, 0.05, 0.06, 1.2, 0.24, '#8a6240', { rz: 0.2 }); }
      if (id === 'knight' || id === 'paladin') { gb.box(0.06, 1.1, 0.06, 0.4, 1.05, 0.16, '#8a6240', { rz: -0.7 }); gb.box(0.32, 0.44, 0.06, -0.24, 0.95, 0.16, '#e3bb4f', { a: true }); }
      if (id === 'scout' || id === 'lightCavalry') { gb.box(0.28, 0.2, 0.3, 0, 0.9, 0, '#8a6240'); }
    } else if (cls === 'infantry') {
      humanoid(gb, '#5a4634', '#e0b48a', 0.95, id.includes('Teutonic') ? '#8f9298' : id.includes('Samurai') ? '#3a3a40' : '#8f9298');
      const wpn = '#9c9ca4';
      if (id === 'teutonicKnight' || id === 'eliteTeutonicKnight') { gb.box(0.34, 0.36, 0.26, 0, 0.5, 0, '#c9ccd2'); gb.box(0.3, 0.2, 0.24, 0, 0.5, 0, '#ffffff', { a: true }); gb.box(0.03, 1.1, 0.03, 0.22, 0.85, 0.14, wpn); gb.box(0.04, 0.24, 0.6, 0.42, 0.95, 0, '#3a3a40', { ry: Math.PI / 2 }); }
      else if (id === 'obuch' || id === 'eliteObuch') { gb.box(0.08, 0.7, 0.08, 0.24, 0.7, 0.12, '#8a6240'); gb.box(0.3, 0.26, 0.2, 0.32, 1.15, 0.12, '#6b6b72'); }
      else if (id === 'shotelWarrior' || id === 'eliteShotelWarrior') { gb.box(0.04, 0.8, 0.16, 0.24, 0.72, 0.12, '#d0d0d6', { rz: 0.5 }); gb.box(0.3, 0.4, 0.06, 0.14, 0.62, 0.16, '#b08040'); }
      else if (id === 'jomsviking' || id === 'eliteJomsviking') { gb.box(0.06, 0.95, 0.06, 0.24, 0.72, 0.12, '#8a6240', { rz: -0.2 }); gb.box(0.3, 0.26, 0.06, 0.38, 1.05, 0.12, '#9c9ca4', { rz: -0.2 }); gb.cyl(0.16, 0.16, 0.08, 8, -0.26, 0.6, 0.14, '#c4463a', { rx: Math.PI / 2 }); }
      else { gb.box(0.05, 0.72, 0.05, 0.24, 0.62, 0.12, '#8a6240', { rz: -0.15 }); gb.box(0.05, 0.62, 0.05, 0.32, 1.0, 0.12, id.includes('spear') || id.includes('halberd') || id.includes('mithridat') ? wpn : wpn, { rz: -0.15 }); gb.box(0.32, 0.42, 0.06, -0.18, 0.56, 0.14, '#ffffff', { a: true }); gb.box(0.34, 0.1, 0.28, 0, 0.22, 0, '#ffffff', { a: true }); }
    } else if (cls === 'archer') {
      humanoid(gb, '#5a4634', '#e0b48a', 0.92, id.includes('Chu') ? '#3a3a40' : '');
      gb.box(0.05, 0.62, 0.05, 0.22, 0.7, 0.14, '#8a6240', { rz: 0.25 }); gb.box(0.04, 0.66, 0.04, 0.2, 0.72, 0.16, '#d8c8a0', { rz: 0.25 });
      gb.box(0.3, 0.4, 0.06, -0.16, 0.56, 0.14, '#ffffff', { a: true });
      if (id === 'handCannoneer') { gb.box(0.1, 0.1, 0.6, 0.26, 0.62, 0.2, '#3a3a40'); gb.box(0.12, 0.14, 0.26, 0.26, 0.72, 0.26, '#8a6240'); }
      if (id === 'zhentianlei') { gb.cyl(0.11, 0.11, 0.14, 8, 0.28, 0.78, 0.2, '#4a4a52'); gb.box(0.05, 0.05, 0.3, 0.3, 0.92, 0.2, '#f0a030'); }
      if (id === 'rattanArcher' || id === 'eliteRattanArcher') { gb.cyl(0.17, 0.17, 0.08, 8, -0.2, 0.6, 0.12, '#d8b06a', { rx: Math.PI / 2 }); }
      if (id === 'longbowman' || id === 'eliteLongbowman') { gb.box(0.05, 0.95, 0.05, 0.24, 0.76, 0.14, '#b58a54', { rz: 0.2 }); }
    } else if (cls === 'siege') {
      gb.box(0.8, 0.5, 0.6, 0, 0.35, 0, '#8a6240');
    } else {
      humanoid(gb, '#5a4634', '#e0b48a', 0.92, '');
    }
  }
  if (hero) { gb.box(0.18, 0.1, 0.18, 0, (cls === 'cavalry' || cls === 'camel' ? 1.48 : 0.98), 0, '#e3bb4f', { a: true }); }
  return finish(gb);
}

/* =====================================================================
 *  资源地物几何
 * ===================================================================== */
export function makeResourceGeo(kind: string): { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null } {
  const gb = new GB();
  switch (kind) {
    case 'tree': {
      gb.cyl(0.13, 0.2, 0.95, 6, 0, 0.48, 0, '#6b4a32');
      gb.cone(0.62, 0.95, 7, 0, 1.25, 0, '#3f7a3a'); gb.cone(0.5, 0.8, 7, 0, 1.7, 0, '#4f8f42'); gb.cone(0.34, 0.62, 7, 0, 2.08, 0, '#5fa04c');
      break;
    }
    case 'berry': {
      gb.cyl(0.07, 0.09, 0.3, 5, 0, 0.15, 0, '#6b4a32');
      gb.dome(0.42, 0, 0.28, 0, '#3f7a4a'); gb.box(0.12, 0.12, 0.12, 0.2, 0.5, 0.14, '#d8404a'); gb.box(0.1, 0.1, 0.1, -0.18, 0.55, 0.1, '#e05a5a'); gb.box(0.1, 0.1, 0.1, 0.02, 0.46, -0.22, '#c43040');
      break;
    }
    case 'gold': case 'stone': {
      const base = kind === 'gold' ? '#8f8a80' : '#9c9c9a'; const ore = kind === 'gold' ? '#e3bb4f' : '#c9ccd2';
      gb.box(0.62, 0.42, 0.56, 0, 0.21, 0, base, { ry: 0.3 });
      gb.box(0.4, 0.3, 0.38, 0.16, 0.45, -0.08, base, { ry: 0.7 });
      gb.box(0.28, 0.22, 0.28, -0.2, 0.42, 0.12, ore, { ry: 0.2 }); gb.box(0.2, 0.16, 0.2, 0.18, 0.64, -0.1, ore, { ry: 0.6 }); gb.box(0.16, 0.12, 0.16, -0.18, 0.15, -0.26, ore);
      break;
    }
    case 'sheep': {
      gb.box(0.4, 0.3, 0.3, 0, 0.32, 0, '#eee9dc'); gb.box(0.2, 0.2, 0.2, 0.26, 0.42, 0, '#3a3530');
      for (const [lx, lz] of [[-0.13, -0.09], [-0.13, 0.09], [0.13, -0.09], [0.13, 0.09]]) gb.box(0.06, 0.2, 0.06, lx, 0.1, lz, '#3a3530');
      break;
    }
    case 'boar': {
      gb.box(0.55, 0.38, 0.34, 0, 0.36, 0, '#5a4638'); gb.box(0.26, 0.26, 0.24, 0.34, 0.38, 0, '#4a382c'); gb.box(0.05, 0.08, 0.05, 0.46, 0.46, -0.08, '#e8e0d0'); gb.box(0.05, 0.08, 0.05, 0.46, 0.46, 0.08, '#e8e0d0');
      for (const [lx, lz] of [[-0.18, -0.1], [-0.18, 0.1], [0.18, -0.1], [0.18, 0.1]]) gb.box(0.09, 0.22, 0.09, lx, 0.11, lz, '#3a2c22');
      break;
    }
    case 'deer': {
      gb.box(0.46, 0.28, 0.24, 0, 0.44, 0, '#a87a52'); gb.box(0.12, 0.4, 0.12, 0.28, 0.66, 0, '#a87a52', { rz: -0.3 }); gb.box(0.2, 0.14, 0.14, 0.4, 0.86, 0, '#b88a62');
      gb.box(0.03, 0.3, 0.03, 0.36, 1.02, -0.06, '#6b4a32', { rz: 0.3 }); gb.box(0.03, 0.3, 0.03, 0.36, 1.02, 0.06, '#6b4a32', { rz: -0.3 });
      for (const [lx, lz] of [[-0.16, -0.08], [-0.16, 0.08], [0.16, -0.08], [0.16, 0.08]]) gb.box(0.06, 0.32, 0.06, lx, 0.16, lz, '#8a6240');
      break;
    }
    case 'fish': {
      gb.box(0.34, 0.08, 0.12, 0, 0.03, 0, '#5a8fa0', { ry: 0.4 }); gb.box(0.12, 0.04, 0.2, 0.2, 0.03, 0, '#7ab0c0', { ry: 0.4 });
      break;
    }
    case 'relic': {
      gb.box(0.36, 0.26, 0.28, 0, 0.13, 0, '#b08d57'); gb.box(0.38, 0.08, 0.3, 0, 0.3, 0, '#e3bb4f');
      gb.box(0.2, 0.2, 0.2, 0, 0.4, 0, '#f6e6a8', { a: true }); gb.cone(0.06, 0.16, 4, 0, 0.58, 0, '#e3bb4f');
      break;
    }
  }
  return finish(gb);
}