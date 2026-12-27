/* =========================================================================
 *  等距 2:1 正交渲染器：地形 / 水面 / 战争迷雾 / 实例化建筑·单位·地物 / 相机交互
 * ========================================================================= */
import * as THREE from 'three';
import { Engine, Unit, Building, ResourceNode } from '../core/engine';
import { BUILDINGS, UNITS } from '../data/gameData';
import { makeBuildingGeo, makeUnitGeo, makeResourceGeo, archOfCiv, GB, paint } from './geo';

const AZ = Math.PI / 4;
const EL = Math.PI / 6;
const DIR = new THREE.Vector3(Math.cos(EL) * Math.cos(AZ), Math.sin(EL), Math.cos(EL) * Math.sin(AZ));
const RIGHT = new THREE.Vector3(Math.sin(AZ), 0, -Math.cos(AZ));
const FWD = new THREE.Vector3(-Math.cos(AZ), 0, -Math.sin(AZ));
const ELEV_H = 0.32;
const WATER_Y = 0.16;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();

export interface PickResult {
  x: number; z: number; tx: number; tz: number;
  unitId: number; buildingId: number; resId: number;
}
export interface CmdInfo {
  button: number; shift: boolean; ctrl: boolean; x: number; z: number; tx: number; tz: number;
  unitId: number; buildingId: number; resId: number;
}

class Batch {
  mesh: THREE.InstancedMesh; cap: number; n = 0;
  constructor(private scene: THREE.Scene, public geo: THREE.BufferGeometry, public mat: THREE.Material, cap: number, private cast: boolean) {
    this.cap = cap; this.mesh = this.make(cap); scene.add(this.mesh);
  }
  private make(cap: number) {
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.count = 0; m.frustumCulled = false; m.castShadow = this.cast; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  }
  reset() { this.n = 0; }
  push() {
    if (this.n >= this.cap) this.grow();
    this.mesh.setMatrixAt(this.n++, _m);
  }
  setColor(c: THREE.Color) {
    if (!this.mesh.instanceColor) { this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); }
    this.mesh.setColorAt(this.n - 1, c);
  }
  private grow() {
    const nc = this.cap * 2; const old = this.mesh;
    const nm = this.make(nc);
    for (let i = 0; i < this.n; i++) { old.getMatrixAt(i, _m); nm.setMatrixAt(i, _m); }
    if (old.instanceColor) { if (!nm.instanceColor) nm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nc * 3).fill(1), 3); for (let i = 0; i < this.n * 3; i++) nm.instanceColor.array[i] = old.instanceColor.array[i]; }
    this.scene.remove(old); old.dispose();
    this.mesh = nm; this.cap = nc; this.scene.add(nm);
  }
  finish() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

function hash2(x: number, z: number) {
  let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; h = h ^ (h >> 16);
  return ((h >>> 0) % 10000) / 10000;
}

export class IsoRenderer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.OrthographicCamera;
  overlay: HTMLCanvasElement; octx: CanvasRenderingContext2D;
  engine: Engine | null = null;
  target = new THREE.Vector3(30, 0, 30);
  zoom = 1; viewSize = 22;
  cssW = 1; cssH = 1; dpr = 1;
  selection = new Set<number>();
  hover: PickResult | null = null;
  // 建造预览
  placeType: string | null = null; placeRot = 0; placeTx = 0; placeTz = 0; placeValid = false;
  // 回调
  onSelect?: (ids: number[], shift: boolean) => void;
  onCommand?: (c: CmdInfo) => void;
  onPlacementClick?: (tx: number, tz: number, rot: number, valid: boolean, shift: boolean) => void;
  onPlacementCancel?: () => void;
  onHoverChange?: (h: PickResult | null) => void;
  // 灯光
  private sun = new THREE.DirectionalLight(0xfff2dc, 1.4);
  private hemi = new THREE.HemisphereLight(0xcfe3ff, 0x8a7a5c, 0.62);
  private amb = new THREE.AmbientLight(0xffffff, 0.2);
  private skyDay = new THREE.Color('#7fb0d6'); private skyNight = new THREE.Color('#0b1424');
  private voidMat = new THREE.MeshBasicMaterial({ color: 0x1d2735 });
  // 静态场景
  private terrain: THREE.Mesh | null = null;
  private water: THREE.Mesh | null = null; private waterMat: THREE.ShaderMaterial | null = null;
  private fogMesh: THREE.Mesh | null = null; private fogPos: Float32Array | null = null; private fogCol: Float32Array | null = null; private fogRange: Int32Array | null = null;
  private mapW = 0; private mapH = 0;
  private lastVer = -1; private lastFogNight = -1; private resDirty = true;
  // 材质 / 几何缓存
  private matBody = new THREE.MeshLambertMaterial({ vertexColors: true });
  private matAccentCache = new Map<string, THREE.MeshLambertMaterial>();
  private geoCache = new Map<string, { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null }>();
  private batches = new Map<string, Batch>();
  private hiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false });
  private ringMat = new THREE.MeshBasicMaterial({ color: 0x8cff7a, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
  private ringMesh: THREE.InstancedMesh;
  private hoverRing: THREE.Mesh;
  private tileHi: THREE.InstancedMesh;
  private arrowMat = new THREE.MeshBasicMaterial({ color: 0x2c2620 });
  private fireMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  private stoneMat = new THREE.MeshBasicMaterial({ color: 0x7a7468 });
  private projArrow: THREE.InstancedMesh; private projStone: THREE.InstancedMesh; private projFire: THREE.InstancedMesh;
  private resT = 0;
  // 输入状态
  private pointers = new Map<number, { x: number; y: number; sx: number; sy: number; btn: number }>();
  private dragMode: 'none' | 'select' | 'pan' | 'pinch' = 'none';
  private dragStart = { x: 0, y: 0 }; private dragMoved = false; private downTarget: PickResult | null = null;
  private pinchDist = 0; private pinchMid = { x: 0, y: 0 }; private shiftDown = false; private spaceDown = false;
  private keys = new Set<string>(); private pointerCss = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private disposed = false;
  private selBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private lastClickT = 0; private lastClickId = -1;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
    this.overlay = overlay; this.octx = overlay.getContext('2d')!;
    this.scene.background = this.skyDay.clone();
    const voidPlane = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), this.voidMat);
    voidPlane.rotation.x = -Math.PI / 2; voidPlane.position.y = -2.6; voidPlane.matrixAutoUpdate = false; voidPlane.updateMatrix(); this.scene.add(voidPlane);
    // 灯光
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.scene.add(this.hemi); this.scene.add(this.amb);
    // 选择环
    const rg = new THREE.RingGeometry(0.42, 0.54, 20); rg.rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.InstancedMesh(rg, this.ringMat, 96); this.ringMesh.count = 0; this.ringMesh.frustumCulled = false; this.ringMesh.renderOrder = 5; this.scene.add(this.ringMesh);
    this.hoverRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.hoverRing.visible = false; this.hoverRing.renderOrder = 6; this.scene.add(this.hoverRing);
    // 格子高亮
    const hg = new THREE.BoxGeometry(0.96, 0.05, 0.96);
    this.tileHi = new THREE.InstancedMesh(hg, this.hiMat, 400); this.tileHi.count = 0; this.tileHi.frustumCulled = false; this.tileHi.renderOrder = 4;
    this.tileHi.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3).fill(1), 3);
    this.scene.add(this.tileHi);
    // 投射物
    const ag = new THREE.BoxGeometry(0.07, 0.07, 0.56);
    this.projArrow = new THREE.InstancedMesh(ag, this.arrowMat, 160); this.projArrow.count = 0; this.projArrow.frustumCulled = false; this.scene.add(this.projArrow);
    const sg = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    this.projStone = new THREE.InstancedMesh(sg, this.stoneMat, 96); this.projStone.count = 0; this.projStone.frustumCulled = false; this.scene.add(this.projStone);
    this.projFire = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.34), this.fireMat, 96); this.projFire.count = 0; this.projFire.frustumCulled = false; this.scene.add(this.projFire);
    this.bindEvents(canvas);
    this.resize();
  }

  /* ------------------------------ 引擎绑定 ------------------------------ */
  setEngine(eng: Engine) {
    this.engine = eng;
    this.clearScene();
    this.buildStatic(eng);
    this.lastVer = -1; this.lastFogNight = -1; this.resDirty = true;
    this.selection.clear();
    const s = eng.opts.mode === 'campaign' ? (eng as any).camp : null;
    if (eng.opts.mode === 'campaign') {
      // 初始镜头：玩家城镇中心
      let cx = eng.map.w / 2, cz = eng.map.h / 2;
      for (const b of eng.buildings.values()) { if (b.owner === 0 && b.type === 'tc') { cx = b.tx + b.w / 2; cz = b.tz + b.h / 2; break; } }
      this.centerOn(cx, cz);
    } else {
      let cx = eng.map.w / 2, cz = eng.map.h / 2;
      for (const b of eng.buildings.values()) { if (b.owner === 0 && b.type === 'tc') { cx = b.tx + b.w / 2; cz = b.tz + b.h / 2; break; } }
      this.centerOn(cx, cz);
    }
    this.zoom = eng.map.w >= 160 ? 0.72 : eng.map.w >= 128 ? 0.9 : 1.05;
    this.updateCamera();
  }
  private clearScene() {
    for (const b of this.batches.values()) { this.scene.remove(b.mesh); b.mesh.dispose(); }
    this.batches.clear();
    const disposeMesh = (m: THREE.Mesh | null) => { if (!m) return; this.scene.remove(m); m.geometry.dispose(); };
    disposeMesh(this.terrain); disposeMesh(this.water); disposeMesh(this.fogMesh);
    this.terrain = null; this.water = null; this.waterMat = null; this.fogMesh = null; this.fogPos = null; this.fogCol = null; this.fogRange = null;
  }
  dispose() {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown); window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.clearScene(); this.renderer.dispose();
  }
  private onResize = () => this.resize();
  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    this.cssW = Math.max(1, w); this.cssH = Math.max(1, h);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.cssW, this.cssH, false);
    this.overlay.width = Math.round(this.cssW * Math.min(this.dpr, 1.5)); this.overlay.height = Math.round(this.cssH * Math.min(this.dpr, 1.5));
    this.overlay.style.width = this.cssW + 'px'; this.overlay.style.height = this.cssH + 'px';
    this.updateCamera();
  }
  centerOn(x: number, z: number) { this.target.set(x, 0, z); this.clampTarget(); this.updateCamera(); }
  private clampTarget() {
    if (!this.engine) return;
    const w = this.engine.map.w, h = this.engine.map.h;
    this.target.x = Math.max(2.5, Math.min(w - 2.5, this.target.x)); this.target.z = Math.max(2.5, Math.min(h - 2.5, this.target.z));
  }
  updateCamera() {
    const aspect = this.cssW / this.cssH;
    const halfH = (this.viewSize / 2) / this.zoom; const halfW = halfH * aspect;
    const c = this.camera; c.left = -halfW; c.right = halfW; c.top = halfH; c.bottom = -halfH;
    c.position.copy(this.target).addScaledVector(DIR, 80); c.lookAt(this.target);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  tileH(x: number, z: number, e?: Engine): number {
    const eng = e || this.engine; if (!eng) return 0;
    const fx = Math.floor(x), fz = Math.floor(z);
    if (!eng.inb(fx, fz)) return 0;
    const ti = eng.idx(fx, fz); const t = eng.map.terrain[ti];
    if (t === 4 || t === 5) return WATER_Y;
    return eng.map.elev[ti] * ELEV_H;
  }

  /* ------------------------------ 静态场景构建 ------------------------------ */
  private buildStatic(eng: Engine) {
    const w = eng.map.w, h = eng.map.h; this.mapW = w; this.mapH = h;
    const ter = eng.map.terrain, ele = eng.map.elev;
    const pos: number[] = [], col: number[] = [];
    const wpos: number[] = [], wuv: number[] = [], wsh: number[] = [];
    const fpos: number[] = []; const fcol: number[] = []; const fogRange: number[] = [];
    const quad = (arr: number[], a: number[], b: number[], c: number[], d: number[], r: number, g: number, bl: number) => {
      arr.push(...a, ...b, ...c, ...a, ...c, ...d);
    };
    const quadC = (arr: number[], ca: number[], a: number[], b: number[], c: number[], d: number[], r: number, g: number, bl: number) => {
      arr.push(r, g, bl, r, g, bl, r, g, bl, r, g, bl, r, g, bl, r, g, bl);
    };
    const PAL: Record<number, [number, number, number]> = {
      0: [0.29, 0.50, 0.20], 1: [0.56, 0.45, 0.29], 2: [0.76, 0.66, 0.42], 3: [0.35, 0.30, 0.19], 6: [0.45, 0.43, 0.39],
    };
    const nh = (x: number, z: number): number => {
      if (x < 0 || z < 0 || x >= w || z >= h) return -1;
      const ti = z * w + x; const t = ter[ti]; if (t === 4 || t === 5) return 0; return ele[ti] * ELEV_H;
    };
    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        const ti = z * w + x; const t = ter[ti];
        const topY = (t === 4 || t === 5) ? 0.16 : ele[ti] * ELEV_H;
        if (t === 4 || t === 5) {
          // 水面（瓦片 x 覆盖世界 [x, x+1)）
          const y = WATER_Y; const x0 = x, x1 = x + 1, z0 = z, z1 = z + 1;
          wpos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
          for (let k = 0; k < 6; k++) { wuv.push(x, z); wsh.push(t === 5 ? 1 : 0); }
        } else {
          const p = PAL[t] || PAL[0];
          const nz = 0.9 + hash2(x, z) * 0.2;
          const et = 1 + ele[ti] * 0.045;
          const r = p[0] * nz * et, g = p[1] * nz * et, b = p[2] * nz * et;
          const x0 = x, x1 = x + 1, z0 = z, z1 = z + 1;
          quad(pos, [x0, topY, z0], [x0, topY, z1], [x1, topY, z1], [x1, topY, z0], r, g, b);
          quadC(col, [], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], r, g, b);
          // 裙边（高差 / 地图边缘）
          const skirtCol = [p[0] * 0.55, p[1] * 0.55, p[2] * 0.55];
          const edge = (nx: number, nzz: number, ax: number, az: number, bx: number, bz: number) => {
            let nH = nh(nx, nzz); if (nH < 0) nH = topY - 1.4;
            if (nH < topY - 0.001) {
              const yb = Math.max(nH, topY - 2.2);
              quad(pos, [ax, topY, az], [bx, topY, bz], [bx, yb, bz], [ax, yb, az], skirtCol[0], skirtCol[1], skirtCol[2]);
              quadC(col, [], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], skirtCol[0], skirtCol[1], skirtCol[2]);
            }
          };
          edge(x, z - 1, x0, z0, x1, z0);
          edge(x + 1, z, x1, z0, x1, z1);
          edge(x, z + 1, x1, z1, x0, z1);
          edge(x - 1, z, x0, z1, x0, z0);
        }
        // 迷雾覆盖层四边形
        const fy = (t === 4 || t === 5) ? WATER_Y + 0.09 : topY + 0.07;
        const fx0 = x, fx1 = x + 1, fz0 = z, fz1 = z + 1;
        const fStart = fpos.length / 3;
        _m.identity();
        fpos.push(fx0, fy, fz0, fx0, fy, fz1, fx1, fy, fz1, fx0, fy, fz0, fx1, fy, fz1, fx1, fy, fz0);
        const FOG_O = 0.16, fgy: number[] = [fx0, fz0, fx1, fz0, fx1, fz1, fx0, fz1];
        const fWall = (nx: number, nzz: number, ax: number, az: number, bx: number, bz: number) => {
          let ny: number;
          if (nx < 0 || nzz < 0 || nx >= w || nzz >= h) ny = fy - 1.6;
          else { const nt = ter[nzz * w + nx]; ny = ((nt === 4 || nt === 5) ? 0.16 : ele[nzz * w + nx] * ELEV_H) + 0.07; }
          const ox = ax + FOG_O, oz = az + FOG_O, px = bx + FOG_O, pz = bz + FOG_O;
          if (ny < fy - 0.001) {
            const yt = fy + 0.16, yb = Math.max(ny - 0.04, fy - 2.4);
            fpos.push(ox, yt, oz, px, yt, pz, px, yb, pz, ox, yt, oz, px, yb, pz, ox, yb, oz);
          } else if (ny > fy + 0.001) {
            const yt = ny + 0.16, yb = fy - 0.04;
            fpos.push(ox, yb, oz, px, yb, pz, px, yt, pz, ox, yb, oz, px, yt, pz, ox, yt, oz);
          }
        };
        fWall(x, z - 1, fgy[0], fgy[1], fgy[2], fgy[3]);
        fWall(x + 1, z, fgy[2], fgy[3], fgy[4], fgy[5]);
        fWall(x, z + 1, fgy[4], fgy[5], fgy[6], fgy[7]);
        fWall(x - 1, z, fgy[6], fgy[7], fgy[0], fgy[1]);
        const fCnt = fpos.length / 3 - fStart;
        fogRange.push(fStart, fCnt);
        for (let k = 0; k < fCnt; k++) fcol.push(0.01, 0.02, 0.04, 0.94);
      }
    }
    // 地形网格
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    tg.computeVertexNormals();
    const tm = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.terrain = new THREE.Mesh(tg, tm); this.terrain.receiveShadow = true; this.terrain.matrixAutoUpdate = false; this.scene.add(this.terrain);
    // 水面网格
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
    wg.setAttribute('aXZ', new THREE.Float32BufferAttribute(wuv, 2));
    wg.setAttribute('aSh', new THREE.Float32BufferAttribute(wsh, 1));
    this.waterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: `attribute vec2 aXZ; attribute float aSh; varying vec2 vXZ; varying float vSh;
        void main(){ vXZ = aXZ; vSh = aSh; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uNight; varying vec2 vXZ; varying float vSh;
        void main(){
          float t = uTime;
          float wave = sin(vXZ.x * 1.4 + t * 1.1) * 0.5 + sin(vXZ.y * 1.9 - t * 0.85) * 0.5;
          float diag = sin((vXZ.x + vXZ.y) * 2.8 + t * 1.6 + wave * 0.6);
          float spark = smoothstep(0.72, 0.98, sin(vXZ.x * 3.3 + t * 2.1) * 0.5 + sin(vXZ.y * 2.9 - t * 1.7) * 0.5 + diag * 0.25);
          vec3 deep = mix(vec3(0.045, 0.17, 0.24), vec3(0.02, 0.07, 0.13), uNight);
          vec3 shallow = mix(vec3(0.11, 0.33, 0.38), vec3(0.05, 0.15, 0.20), uNight);
          vec3 col = mix(deep, shallow, vSh);
          col += vec3(0.05, 0.09, 0.10) * wave * 0.5;
          col += mix(vec3(0.55, 0.68, 0.72), vec3(0.35, 0.45, 0.7), uNight) * spark * 0.32;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.water = new THREE.Mesh(wg, this.waterMat); this.water.matrixAutoUpdate = false; this.water.renderOrder = 1; this.scene.add(this.water);
    // 迷雾网格
    const fg = new THREE.BufferGeometry();
    this.fogPos = new Float32Array(fpos);
    fg.setAttribute('position', new THREE.BufferAttribute(this.fogPos, 3));
    this.fogCol = new Float32Array(fcol);
    fg.setAttribute('color', new THREE.BufferAttribute(this.fogCol, 4));
    const fm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.fogRange = new Int32Array(fogRange);
    this.fogMesh = new THREE.Mesh(fg, fm); this.fogMesh.renderOrder = 2; this.fogMesh.matrixAutoUpdate = false; this.scene.add(this.fogMesh);
    this.syncFog(true);
  }
  private syncFog(force = false) {
    const eng = this.engine; if (!eng || !this.fogCol || !this.fogMesh) return;
    if (!force && eng.nightFactor === this.lastFogNight && !eng.fogDirty) return;
    this.lastFogNight = eng.nightFactor;
    const w = this.mapW, h = this.mapH; const col = this.fogCol; const vis = eng.fogForHuman; const ex = eng.exploredForHuman;
    for (let i = 0; i < w * h; i++) {
      let r = 0.012, g = 0.018, b = 0.035, a = 0.978;
      if (!vis) { a = 0; }
      else if (vis[i] === 2) { a = 0; }
      else if (ex && ex[i] === 1) { r = 0.02; g = 0.03; b = 0.06; a = 0.52; }
      const base = this.fogRange ? this.fogRange[i * 2] * 4 : i * 24;
      const cnt = this.fogRange ? this.fogRange[i * 2 + 1] : 6;
      for (let v = 0; v < cnt; v++) { col[base + v * 4] = r; col[base + v * 4 + 1] = g; col[base + v * 4 + 2] = b; col[base + v * 4 + 3] = a; }
    }
    const attr = this.fogMesh.geometry.attributes.color as THREE.BufferAttribute; attr.needsUpdate = true;
    this.fogMesh.geometry.computeBoundingSphere();
  }

  /* ------------------------------ 批次工具 ------------------------------ */
  private accentMat(color: string): THREE.MeshLambertMaterial {
    let m = this.matAccentCache.get(color);
    if (!m) { m = new THREE.MeshLambertMaterial({ vertexColors: true, color }); this.matAccentCache.set(color, m); }
    return m;
  }
  private getGeo(key: string, make: () => { body: THREE.BufferGeometry | null; accent: THREE.BufferGeometry | null }) {
    let g = this.geoCache.get(key); if (!g) { g = make(); this.geoCache.set(key, g); } return g;
  }
  private batch(key: string, geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, cast = true): Batch {
    let b = this.batches.get(key); if (!b) { b = new Batch(this.scene, geo, mat, cap, cast); this.batches.set(key, b); }
    return b;
  }

  /* ------------------------------ 建筑同步 ------------------------------ */
  private footprintTiles(type: string, tx: number, tz: number, rot = 0): Array<[number, number]> {
    const def = BUILDINGS[type]; if (!def) return [];
    const [w, h] = rot === 1 ? [def.size[1], def.size[0]] : def.size;
    const out: Array<[number, number]> = [];
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) out.push([tx + dx, tz + dz]);
    return out;
  }
  private syncBuildings() {
    const eng = this.engine!;
    const startN = new Map<Batch, number>();
    for (const b of this.batches.values()) if (b.n > 0) startN.set(b, b.n);
    // 建筑组批次重置（键前缀 'b|'）
    for (const [k, b] of this.batches) if (k.startsWith('b|')) b.reset();
    for (const b of eng.buildings.values()) {
      if (b.dead) continue;
      if (!eng.isBuildingVisible(b)) continue;
      const pl = eng.players[b.owner]; if (!pl) continue;
      const arch = archOfCiv(pl.civ);
      let variant = '';
      if (b.type === 'farm') variant = b.depleted ? 'depleted' : '';
      else if (BUILDINGS[b.type]?.gate) variant = b.gateOpen ? 'open' : 'closed';
      const gkey = `b:${b.type}|${arch}|${variant}`;
      const geo = this.getGeo(gkey, () => makeBuildingGeo(b.type, arch, variant));
      const cx = b.tx + b.w / 2, cz = b.tz + b.h / 2;
      let gy = this.tileH(cx, cz);
      // 建筑底部取占地最高地形，避免埋入坡里
      let gmax = gy;
      for (let dz = 0; dz < b.h; dz += Math.max(1, b.h - 1)) for (let dx = 0; dx < b.w; dx += Math.max(1, b.w - 1)) gmax = Math.max(gmax, this.tileH(b.tx + dx, b.tz + dz));
      gy = gmax;
      let sx = 1, sy = 1, sz = 1;
      if (!b.done) { const p = Math.max(0.08, Math.min(1, b.progress)); sy = 0.22 + 0.78 * p; sx = sz = 0.72 + 0.28 * p; }
      if (b.type === 'watchTower') sy *= 1 + (pl.age - 1) * 0.14;
      if (b.type === 'castle') sy *= 1 + (pl.age - 1) * 0.07;
      _q.setFromEuler(_e.set(0, 0, 0)); _p.set(cx, gy, cz); _s.set(sx, sy, sz);
      _m.compose(_p, _q, _s);
      if (geo.body) {
        const bt = this.batch(`b|${gkey}`, geo.body, this.matBody, b.type.startsWith('palisade') || b.type.startsWith('stone') ? 64 : 12, true);
        bt.push();
      }
      if (geo.accent) {
        const bt = this.batch(`b|${gkey}|${pl.color}`, geo.accent, this.accentMat(pl.color), 12, true);
        bt.push();
      }
    }
    // 批次计数：被重置的与已有内容
    for (const [k, b] of this.batches) {
      if (k.startsWith('b|')) b.finish();
    }
    void startN;
  }

  /* ------------------------------ 单位同步 ------------------------------ */
  private syncUnits() {
    const eng = this.engine!;
    for (const [k, b] of this.batches) if (k.startsWith('u|')) b.reset();
    for (const u of eng.units.values()) {
      if (u.garrisonRef || u.boardRef) continue;
      if (u.dead && u.deathT > 0.6) continue;
      if (!eng.isUnitVisible(u)) continue;
      const ukey = `u:${u.type}`;
      const geo = this.getGeo(ukey, () => makeUnitGeo(u.type));
      const pl = eng.players[u.owner]; const color = pl ? pl.color : '#cccccc';
      const gy = this.tileH(u.x, u.z);
      const isShip = UNITS[u.type]?.cls === 'ship';
      const isBig = u.type.includes('Elephant') || u.type === 'elephant' || u.type.includes('trebuchet');
      let sc = u.hero ? 1.14 : 1;
      if (isShip) sc = 1.2; if (u.type === 'warElephant' || u.type === 'eliteElephant' || u.type === 'warElephantP' || u.type === 'eliteWarElephantP') sc = 1.05;
      let lunge = 0;
      if (u.attackAnim > 0) lunge = Math.sin(Math.min(1, (0.35 - u.attackAnim) / 0.35) * Math.PI) * 0.16;
      const bob = (u.state === 'move' || u.state === 'attackMove' || u.state === 'patrol') && !isShip ? Math.abs(Math.sin(u.animT * 9)) * 0.035 : 0;
      const fx = Math.cos(u.facing), fz = Math.sin(u.facing);
      const px = u.x + fx * lunge, pz = u.z + fz * lunge;
      let sy = sc;
      if (u.dead) { sy = sc * Math.max(0.02, 1 - u.deathT / 0.6); }
      if (u.type === 'trebuchet' && u.packed) { sy *= 0.78; }
      _q.setFromEuler(_e.set(0, -u.facing, 0)); _p.set(px, gy + (isShip ? 0.02 : bob), pz); _s.set(sc, sy, sc);
      _m.compose(_p, _q, _s);
      if (geo.body) {
        const cap = isShip ? 16 : 40;
        const bt = this.batch(`u|${ukey}`, geo.body, this.matBody, cap, !isShip);
        bt.push();
      }
      if (geo.accent) {
        const bt = this.batch(`u|${ukey}|${color}`, geo.accent, this.accentMat(color), 24, !isShip);
        bt.push();
      }
    }
    for (const [k, b] of this.batches) if (k.startsWith('u|')) b.finish();
  }

  /* ------------------------------ 地物同步 ------------------------------ */
  private syncResources() {
    const eng = this.engine!;
    for (const [k, b] of this.batches) if (k.startsWith('r|')) b.reset();
    for (const r of eng.resources) {
      if (!r.alive) continue;
      const vis = r.type === 'fish' ? eng.isTileVisible(r.x, r.z) : eng.isTileExplored(r.x, r.z);
      if (!vis) continue;
      const kind = r.type === 'relic' ? 'relic' : r.type;
      const geo = this.getGeo(`r:${kind}`, () => makeResourceGeo(kind));
      if (!geo.body) continue;
      const gy = r.type === 'fish' ? WATER_Y - 0.04 : this.tileH(r.x + 0.5, r.z + 0.5);
      const h1 = hash2(r.id * 7 + 3, r.id * 13 + 1), h2 = hash2(r.id * 17 + 5, r.id * 3 + 11);
      let sc = 0.85 + h1 * 0.4;
      if (r.type === 'gold' || r.type === 'stone') sc = 0.55 + 0.55 * Math.max(0.15, r.amount / r.max);
      if (r.type === 'relic') sc = 1.25;
      let y = gy;
      if (r.type === 'tree') y = gy - 0.04;
      _q.setFromEuler(_e.set(0, h2 * Math.PI * 2, 0)); _p.set(r.x + 0.5, y, r.z + 0.5); _s.set(sc, r.type === 'tree' ? (0.9 + h1 * 0.35) : sc, sc);
      if (r.type === 'fish') { _q.setFromEuler(_e.set(0, (h2 - 0.5) * 1.2, 0)); _s.set(0.8, 0.8, 0.8); _p.y = WATER_Y - 0.05; _p.x += (h1 - 0.5) * 0.3; _p.z += (h2 - 0.5) * 0.3; }
      _m.compose(_p, _q, _s);
      const bt = this.batch(`r|${kind}`, geo.body, this.matBody, r.type === 'tree' ? 900 : r.type === 'gold' || r.type === 'stone' ? 120 : 80, r.type !== 'fish');
      bt.push();
    }
    for (const [k, b] of this.batches) if (k.startsWith('r|')) b.finish();
  }

  /* ------------------------------ 投射物 / 高亮 / 选择环 ------------------------------ */
  private syncProjectiles() {
    const eng = this.engine!;
    let na = 0, ns = 0, nf = 0;
    const heavy = new Set(['treb', 'cannon', 'bomb', 'stone', 'mangonel', 'onager', 'rock', 'boulder']);
    const fireKinds = new Set(['cannon', 'bomb', 'fire']);
    const zAxis = new THREE.Vector3(0, 0, 1);
    for (const p of eng.projectiles) {
      if (p.x === undefined) continue;
      const kind = p.kind || 'arrow';
      _v.set(p.ex - p.sx, p.ey - p.sy, p.ez - p.sz);
      const len = _v.length() || 1; _v.multiplyScalar(1 / len);
      _q.setFromUnitVectors(zAxis, _v);
      let scale = 1;
      if (heavy.has(kind)) scale = kind === 'treb' || kind === 'cannon' ? 1.6 : 1.1;
      _p.set(p.x, p.y + (heavy.has(kind) ? 0.25 : 0.1), p.z);
      _s.set(scale, scale, heavy.has(kind) ? scale : 1.4);
      _m.compose(_p, _q, _s);
      if (fireKinds.has(kind)) { if (nf < 96) this.projFire.setMatrixAt(nf++, _m); }
      else if (heavy.has(kind)) { if (ns < 96) this.projStone.setMatrixAt(ns++, _m); }
      else { if (na < 160) this.projArrow.setMatrixAt(na++, _m); }
    }
    this.projArrow.count = na; this.projArrow.instanceMatrix.needsUpdate = true;
    this.projStone.count = ns; this.projStone.instanceMatrix.needsUpdate = true;
    this.projFire.count = nf; this.projFire.instanceMatrix.needsUpdate = true;
  }
  private syncHighlights(time: number) {
    const eng = this.engine!;
    // 选择环
    let n = 0;
    const pushRing = (x: number, y: number, z: number, s: number) => {
      if (n >= 96) return;
      _q.identity(); _p.set(x, y + 0.08, z); _s.set(s, 1, s); _m.compose(_p, _q, _s);
      this.ringMesh.setMatrixAt(n++, _m);
    };
    for (const id of this.selection) {
      const u = eng.units.get(id);
      if (u && !u.dead && !u.garrisonRef && !u.boardRef && eng.isUnitVisible(u)) {
        pushRing(u.x, this.tileH(u.x, u.z), u.z, u.hero ? 1.25 : UNITS[u.type]?.cls === 'ship' ? 1.35 : UNITS[u.type]?.cls === 'cavalry' ? 1.25 : (u.type.includes('Elephant') ? 1.6 : 1));
      }
    }
    if (this.hover && this.hover.unitId >= 0 && !this.selection.has(this.hover.unitId)) {
      const u = eng.units.get(this.hover.unitId);
      if (u && !u.dead) {
        const ring = this.hoverRing; const s = u.hero ? 1.25 : 1; const y = this.tileH(u.x, u.z);
        ring.position.set(u.x, y + 0.09, u.z); ring.scale.set(s, 1, s); ring.visible = true;
      } else this.hoverRing.visible = false;
    } else if (this.hover && this.hover.resId >= 0) {
      const r = eng.resources[this.hover.resId];
      if (r && r.alive) { const y = this.tileH(r.x + 0.5, r.z + 0.5); const s = r.type === 'tree' ? 0.8 : 0.95; this.hoverRing.position.set(r.x + 0.5, y + 0.09, r.z + 0.5); this.hoverRing.scale.set(s, 1, s); this.hoverRing.visible = true; }
      else this.hoverRing.visible = false;
    } else this.hoverRing.visible = false;
    this.ringMesh.count = n; this.ringMesh.instanceMatrix.needsUpdate = true;
    // 格子高亮
    let hn = 0; const setHi = (x: number, z: number, r: number, g: number, b: number, a: number) => {
      if (hn >= 400) return;
      const y = this.tileH(x + 0.5, z + 0.5) + 0.1;
      _q.identity(); _p.set(x + 0.5, y, z + 0.5); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
      this.tileHi.setMatrixAt(hn, _m); _c.setRGB(r, g, b); this.tileHi.setColorAt(hn, _c); hn++;
    };
    // 选中建筑
    for (const id of this.selection) {
      const b = eng.buildings.get(id);
      if (b && !b.dead && eng.isBuildingVisible(b)) for (const [tx, tz] of this.footprintTiles(b.type, b.tx, b.tz, b.buildRot === 1 ? 1 : 0)) setHi(tx, tz, 0.45, 0.85, 1.0, 0.35);
    }
    // 悬停建筑
    if (this.hover && this.hover.buildingId >= 0) {
      const b = eng.buildings.get(this.hover.buildingId);
      if (b && !b.dead && eng.isBuildingVisible(b)) for (const [tx, tz] of this.footprintTiles(b.type, b.tx, b.tz, b.buildRot === 1 ? 1 : 0)) setHi(tx, tz, 1, 1, 1, 0.3);
    }
    // 建造预览
    if (this.placeType) {
      const tiles = this.footprintTiles(this.placeType, this.placeTx, this.placeTz, this.placeRot);
      const pulse = 0.35 + Math.sin(time * 5) * 0.1;
      for (const [tx, tz] of tiles) {
        if (this.placeValid) setHi(tx, tz, 0.4, 1.0, 0.5, pulse);
        else setHi(tx, tz, 1.0, 0.32, 0.28, pulse);
      }
    }
    this.tileHi.count = hn;
    this.tileHi.instanceMatrix.needsUpdate = true; if (this.tileHi.instanceColor) this.tileHi.instanceColor.needsUpdate = true;
  }

  /* ------------------------------ 2D 覆盖层 ------------------------------ */
  project(x: number, y: number, z: number): { x: number; y: number } {
    _v.set(x, y, z).project(this.camera);
    return { x: (_v.x * 0.5 + 0.5) * this.cssW, y: (-_v.y * 0.5 + 0.5) * this.cssH };
  }
  private drawOverlay() {
    const ctx = this.octx; const eng = this.engine; if (!eng) return;
    const sx = this.overlay.width / this.cssW, sy = this.overlay.height / this.cssH;
    ctx.setTransform(sx, 0, 0, sy, 0, 0); ctx.clearRect(0, 0, this.cssW, this.cssH);
    const bar = (x: number, y: number, w: number, h: number, frac: number, color: string, bg = 'rgba(10,12,16,0.72)') => {
      ctx.fillStyle = bg; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = color; ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
    };
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    // 单位血条
    for (const u of eng.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || !eng.isUnitVisible(u)) continue;
      const sel = this.selection.has(u.id);
      const st = eng.getUnitStats(u.owner, u.type);
      const hurt = eng.tickCount - u.lastHitTick < 40 && eng.tickCount >= u.lastHitTick;
      if (!sel && !hurt) continue;
      const gy = this.tileH(u.x, u.z);
      const p = this.project(u.x, gy + (UNITS[u.type]?.cls === 'ship' ? 1.7 : u.hero ? 1.6 : 1.15), u.z);
      const w = sel ? 34 : 26, h = sel ? 4 : 3;
      const frac = u.hp / Math.max(1, st.maxHp);
      bar(p.x, p.y, w, h, frac, frac > 0.55 ? '#5fe06a' : frac > 0.28 ? '#f0c040' : '#f05a4a');
      if (sel && (u.state === 'gather' || u.state === 'build' || u.state === 'repair')) bar(p.x, p.y - 6, 34, 3, u.carry > 0 ? Math.min(1, u.carry / 12) : Math.max(0, Math.min(1, u.gatherTimer)), '#7fd7ff');
    }
    // 建筑血条 / 进度
    for (const b of eng.buildings.values()) {
      if (b.dead || !eng.isBuildingVisible(b)) continue;
      const sel = this.selection.has(b.id);
      const hurt = eng.tickCount - b.lastHitTick < 60 && eng.tickCount >= b.lastHitTick;
      const building = !b.done;
      if (!sel && !hurt && !building) continue;
      const st = eng.getBuildingStats(b.owner, b);
      const cx = b.tx + b.w / 2, cz = b.tz + b.h / 2; const gy = this.tileH(cx, cz);
      const ph = b.type === 'wonder' ? 6.0 : b.type === 'tc' ? 4.6 : b.type === 'castle' ? 5.2 : b.type === 'watchTower' ? 3.6 : 2.2;
      const p = this.project(cx, gy + ph, cz);
      const w = Math.max(34, Math.min(84, b.w * 14));
      const frac = b.done ? b.hp / Math.max(1, st.maxHp) : b.progress;
      bar(p.x, p.y, w, 4, frac, b.done ? (frac > 0.55 ? '#5fe06a' : frac > 0.28 ? '#f0c040' : '#f05a4a') : '#7fd7ff');
      if (sel) {
        ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 3;
        ctx.fillText(BUILDINGS[b.type]?.name || b.type, p.x, p.y - 5);
        ctx.shadowBlur = 0;
      }
    }
    // 框选矩形
    if (this.dragMode === 'select' && this.dragMoved) {
      const x0 = Math.min(this.dragStart.x, this.pointerCss.x), x1 = Math.max(this.dragStart.x, this.pointerCss.x);
      const y0 = Math.min(this.dragStart.y, this.pointerCss.y), y1 = Math.max(this.dragStart.y, this.pointerCss.y);
      ctx.fillStyle = 'rgba(120,200,255,0.12)'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.strokeStyle = 'rgba(150,220,255,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0, y1 - y0);
    }
  }

  /* ------------------------------ 拾取 ------------------------------ */
  screenRay(cx: number, cy: number): THREE.Ray {
    const ndc = new THREE.Vector2((cx / this.cssW) * 2 - 1, -(cy / this.cssH) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray;
  }
  pickGround(cx: number, cy: number): { x: number; z: number } | null {
    const ray = this.screenRay(cx, cy);
    if (Math.abs(ray.direction.y) < 1e-5) return null;
    let t = -ray.origin.y / ray.direction.y;
    let px = ray.origin.x + ray.direction.x * t, pz = ray.origin.z + ray.direction.z * t;
    for (let i = 0; i < 3; i++) {
      const h = this.engine ? this.tileH(px, pz) : 0;
      t = (h - ray.origin.y) / ray.direction.y;
      px = ray.origin.x + ray.direction.x * t; pz = ray.origin.z + ray.direction.z * t;
    }
    return { x: px, z: pz };
  }
  pick(cx: number, cy: number): PickResult | null {
    const eng = this.engine; if (!eng) return null;
    const g = this.pickGround(cx, cy); if (!g) return null;
    const tx = Math.floor(g.x), tz = Math.floor(g.z);
    const res: PickResult = { x: g.x, z: g.z, tx, tz, unitId: -1, buildingId: -1, resId: -1 };
    // 单位：屏幕距离
    let bestD = 22, bestId = -1;
    for (const u of eng.units.values()) {
      if (u.dead || u.garrisonRef || u.boardRef || !eng.isUnitVisible(u)) continue;
      const ship = UNITS[u.type]?.cls === 'ship';
      const gy = this.tileH(u.x, u.z);
      const p = this.project(u.x, gy + (ship ? 0.7 : u.hero ? 0.8 : 0.5), u.z);
      const d = Math.hypot(p.x - cx, p.y - cy) - (ship ? 8 : 0) - (u.hero ? 3 : 0);
      if (d < bestD) { bestD = d; bestId = u.id; }
    }
    if (bestId >= 0) { res.unitId = bestId; return res; }
    // 建筑
    if (eng.inb(tx, tz)) {
      const bi = eng.map.bldAt[eng.idx(tx, tz)];
      if (bi >= 0) {
        const b = eng.buildings.get(bi);
        if (b && !b.dead && eng.isBuildingVisible(b)) { res.buildingId = b.id; return res; }
      }
      const ri = eng.map.resAt[eng.idx(tx, tz)];
      if (ri >= 0) {
        const r = eng.resources[ri];
        if (r && r.alive && eng.isTileExplored(r.x, r.z)) { res.resId = r.id; return res; }
      }
    }
    return res;
  }

  /* ------------------------------ 输入与相机交互 ------------------------------ */
  private bindEvents(canvas: HTMLCanvasElement) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }
  private cssPos(e: PointerEvent | WheelEvent | MouseEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  private onDown = (e: PointerEvent) => {
    const pos = this.cssPos(e); this.pointerCss = pos;
    if (!this.engine) return;
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: pos.x, sy: pos.y, btn: e.button });
    this.shiftDown = e.shiftKey;
    if (this.pointers.size === 2) {
      const pts = [...this.pointers.values()];
      this.dragMode = 'pinch'; this.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.pinchMid = { x: (pts[0].sx + pts[1].sx) / 2, y: (pts[0].sy + pts[1].sy) / 2 };
      this.dragMoved = true; return;
    }
    this.dragStart = pos; this.dragMoved = false;
    this.downTarget = this.pick(pos.x, pos.y);
    if (e.button === 1 || e.button === 2 || this.spaceDown || e.pointerType === 'touch') this.dragMode = 'pan';
    else this.dragMode = 'select';
    if (this.spaceDown && e.button === 0) e.preventDefault();
  };
  private onMove = (e: PointerEvent) => {
    const pos = this.cssPos(e); this.pointerCss = pos;
    const p0 = this.pointers.get(e.pointerId);
    if (!this.engine) { if (p0) { p0.x = e.clientX; p0.y = e.clientY; p0.sx = pos.x; p0.sy = pos.y; } return; }
    if (this.dragMode === 'pinch' && this.pointers.size === 2) {
      if (p0) { p0.x = e.clientX; p0.y = e.clientY; p0.sx = pos.x; p0.sy = pos.y; }
      const pts = [...this.pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].sx + pts[1].sx) / 2, y: (pts[0].sy + pts[1].sy) / 2 };
      const dxm = mid.x - this.pinchMid.x, dym = mid.y - this.pinchMid.y;
      if (this.pinchDist > 0) this.zoomAt(mid.x, mid.y, d / this.pinchDist);
      this.panScreen(dxm, dym);
      this.pinchDist = d; this.pinchMid = mid; return;
    }
    if (this.dragMode === 'pan' && p0) {
      const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
      this.panScreen(dx, dy);
      p0.x = e.clientX; p0.y = e.clientY; p0.sx = pos.x; p0.sy = pos.y;
      if (Math.hypot(pos.x - this.dragStart.x, pos.y - this.dragStart.y) > 4) this.dragMoved = true;
      return;
    }
    if (p0) { p0.x = e.clientX; p0.y = e.clientY; p0.sx = pos.x; p0.sy = pos.y; }
    if (this.dragMode === 'select') {
      if (Math.hypot(pos.x - this.dragStart.x, pos.y - this.dragStart.y) > 5) this.dragMoved = true;
      return;
    }
    // 悬停
    const h = this.pick(pos.x, pos.y);
    const changed = (h?.unitId ?? -1) !== (this.hover?.unitId ?? -1) || (h?.buildingId ?? -1) !== (this.hover?.buildingId ?? -1) || (h?.resId ?? -1) !== (this.hover?.resId ?? -1);
    this.hover = h; if (changed) this.onHoverChange?.(h);
    // 建造预览位置
    if (this.placeType) {
      const g = this.pickGround(pos.x, pos.y);
      if (g) {
        const def = BUILDINGS[this.placeType]; const rot = this.placeRot === 1 ? 1 : 0;
        const sw = rot === 1 ? def.size[1] : def.size[0], sh = rot === 1 ? def.size[0] : def.size[1];
        const tx = Math.round(g.x - sw / 2), tz = Math.round(g.z - sh / 2);
        if (tx !== this.placeTx || tz !== this.placeTz) {
          this.placeTx = tx; this.placeTz = tz;
          this.placeValid = this.engine.canPlaceBuilding(0, this.placeType, tx, tz, rot, true).ok;
        }
      }
    }
    this.updateCursor();
  };
  private updateCursor() {
    const el = this.renderer.domElement;
    let cur = 'default';
    if (this.dragMode === 'pan' || this.spaceDown) cur = 'grabbing';
    else if (this.placeType) cur = this.placeValid ? 'crosshair' : 'not-allowed';
    else if (this.hover && this.hover.unitId >= 0) {
      const u = this.engine?.units.get(this.hover.unitId);
      if (u && u.owner === 0) cur = 'pointer';
    } else if (this.hover && this.hover.buildingId >= 0) cur = 'pointer';
    else if (this.hover && this.hover.resId >= 0) cur = 'pointer';
    if (el.style.cursor !== cur) el.style.cursor = cur;
  }
  private onUp = (e: PointerEvent) => {
    const pos = this.cssPos(e); this.pointerCss = pos;
    const wasMode = this.dragMode; const moved = this.dragMoved; const target = this.downTarget;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) { this.dragMode = 'none'; } else if (this.pointers.size === 1) { this.dragMode = 'pan'; const p = [...this.pointers.values()][0]; p.x = p.sx; }
    if (!this.engine || e.button === 1) { this.dragMoved = false; return; }
    const eng = this.engine;
    // 建造模式点击
    if (this.placeType) {
      if (e.button === 0) {
        const g = this.pickGround(pos.x, pos.y);
        if (g) {
          const def = BUILDINGS[this.placeType]; const rot = this.placeRot === 1 ? 1 : 0;
          const sw = rot === 1 ? def.size[1] : def.size[0], sh = rot === 1 ? def.size[0] : def.size[1];
          const tx = Math.round(g.x - sw / 2), tz = Math.round(g.z - sh / 2);
          const ok = eng.canPlaceBuilding(0, this.placeType, tx, tz, rot, true).ok;
          this.placeTx = tx; this.placeTz = tz; this.placeValid = ok;
          if (ok) this.onPlacementClick?.(tx, tz, rot, true, e.shiftKey || this.shiftDown);
        }
      } else if (e.button === 2 && !moved) this.onPlacementCancel?.();
      this.dragMoved = false; return;
    }
    if (e.button === 2) {
      if (!moved && target) this.onCommand?.({ button: 2, shift: this.shiftDown || e.shiftKey, ctrl: e.ctrlKey || e.metaKey || (this.engine as any).__hudAttackMove === true, x: target.x, z: target.z, tx: target.tx, tz: target.tz, unitId: target.unitId, buildingId: target.buildingId, resId: target.resId });
      this.dragMoved = false; return;
    }
    if (e.button !== 0) { this.dragMoved = false; return; }
    if (moved && wasMode === 'select') {
      const x0 = Math.min(this.dragStart.x, pos.x), x1 = Math.max(this.dragStart.x, pos.x);
      const y0 = Math.min(this.dragStart.y, pos.y), y1 = Math.max(this.dragStart.y, pos.y);
      if (x1 - x0 > 6 && y1 - y0 > 6) {
        const ids: number[] = [];
        for (const u of eng.units.values()) {
          if (u.dead || u.owner !== 0 || u.garrisonRef || u.boardRef) continue;
          const gy = this.tileH(u.x, u.z); const p = this.project(u.x, gy + 0.5, u.z);
          if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) ids.push(u.id);
        }
        if (ids.length) this.onSelect?.(ids, e.shiftKey || this.shiftDown);
        else if (!(e.shiftKey || this.shiftDown)) this.onSelect?.([], false);
      }
      this.dragMoved = false; return;
    }
    if (moved) { this.dragMoved = false; return; }
    // 点击
    const h = this.pick(pos.x, pos.y);
    let ids: number[] = [];
    if (h) {
      if (h.unitId >= 0) ids = [h.unitId];
      else if (h.buildingId >= 0) ids = [h.buildingId];
    }
    if (ids.length && ids[0] === this.lastClickId && performance.now() - this.lastClickT < 320) {
      // 双击：选中屏幕内同类全部
      const u0 = eng.units.get(ids[0]);
      if (u0 && u0.owner === 0) {
        const all: number[] = [];
        for (const u of eng.units.values()) { if (!u.dead && u.owner === 0 && u.type === u0.type && !u.garrisonRef && !u.boardRef) { const p = this.project(u.x, this.tileH(u.x, u.z) + 0.5, u.z); if (p.x >= 0 && p.x <= this.cssW && p.y >= 0 && p.y <= this.cssH) all.push(u.id); } }
        this.onSelect?.(all.length ? all : ids, e.shiftKey || this.shiftDown);
      } else this.onSelect?.(ids, e.shiftKey || this.shiftDown);
    } else this.onSelect?.(ids, e.shiftKey || this.shiftDown);
    this.lastClickId = ids[0] ?? -1; this.lastClickT = performance.now();
    this.dragMoved = false;
  };
  private onLeave = () => { this.hover = null; this.onHoverChange?.(null); };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const pos = this.cssPos(e);
    const factor = Math.exp(-e.deltaY * 0.0012);
    this.zoomAt(pos.x, pos.y, factor);
  };
  private panScreen(dx: number, dy: number) {
    const halfH = (this.viewSize / 2) / this.zoom; const upp = (halfH * 2) / this.cssH;
    this.target.addScaledVector(RIGHT, -dx * upp);
    this.target.addScaledVector(FWD, -dy * upp);
    this.clampTarget(); this.updateCamera();
  }
  private zoomAt(px: number, py: number, factor: number) {
    const before = this.pickGround(px, py);
    this.zoom = Math.max(0.55, Math.min(2.4, this.zoom * factor));
    this.updateCamera();
    if (before) {
      const after = this.pickGround(px, py);
      if (after) { this.target.x += before.x - after.x; this.target.z += before.z - after.z; this.clampTarget(); this.updateCamera(); }
    }
  }
  private onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    this.keys.add(e.code); if (e.code === 'Space') { this.spaceDown = true; }
    if (e.key === 'Shift') this.shiftDown = true;
    if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoomAt(this.cssW / 2, this.cssH / 2, 1.15);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoomAt(this.cssW / 2, this.cssH / 2, 1 / 1.15);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code); if (e.code === 'Space') this.spaceDown = false; if (e.key === 'Shift') this.shiftDown = false;
  };
  private updateKeys(dt: number) {
    if (!this.engine) return;
    let dx = 0, dz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (dx || dz) {
      const sp = 26 / this.zoom * dt * 1.6;
      this.target.addScaledVector(RIGHT, dx * sp); this.target.addScaledVector(FWD, dz * sp);
      this.clampTarget(); this.updateCamera();
    }
  }
  setPlacement(type: string | null, rot = 0) {
    this.placeType = type;
    const wallish = !!type && (type === 'stoneWall' || type === 'palisadeWall' || type === 'stoneGate' || type === 'palisadeGate');
    this.placeRot = wallish ? 1 : 0;
    if (rot) this.placeRot = rot;
    this.placeValid = false; this.updateCursor();
  }
  togglePlaceRot() {
    if (!this.placeType) return;
    this.placeRot = this.placeRot === 1 ? 0 : 1; this.placeValid = false;
  }
  dragModeActive(): boolean { return this.dragMode !== 'none'; }
  detachEngine() {
    this.engine = null; this.selection.clear(); this.hover = null; this.placeType = null; this.clearScene();
    this.octx.clearRect(0, 0, this.overlay.width, this.overlay.height);
  }

  /* ------------------------------ 帧更新 ------------------------------ */
  setNightColors(nf: number) {
    // nf: 0 白昼 → 1 深夜
    const L = (a: number, b: number) => a + (b - a) * nf;
    this.sun.intensity = L(1.45, 0.52);
    _c.set('#fff2dc').lerp(_c2.set('#9db4ff'), nf); this.sun.color.copy(_c);
    this.hemi.intensity = L(0.52, 0.44);
    _c.set('#cfe3ff').lerp(_c2.set('#4a5f9a'), nf); (this.hemi.color as THREE.Color).copy(_c);
    _c.set('#8a7a5c').lerp(_c2.set('#1c2438'), nf); (this.hemi.groundColor as THREE.Color).copy(_c);
    this.amb.intensity = L(0.16, 0.14);
    _c.copy(this.skyDay).lerp(this.skyNight, nf); (this.scene.background as THREE.Color).copy(_c);
    _c.set('#1d2735').lerp(_c2.set('#070b12'), nf); this.voidMat.color.copy(_c);
    if (this.waterMat) this.waterMat.uniforms.uNight.value = nf;
    this.renderer.toneMappingExposure = L(1.06, 1.0);
  }
  render(dt: number, time: number) {
    if (this.disposed || !this.engine) return;
    const eng = this.engine;
    this.updateKeys(dt);
    // 太阳跟随镜头
    this.sun.position.set(this.target.x + 26, 44, this.target.z + 18);
    this.sun.target.position.set(this.target.x, 0, this.target.z);
    this.sun.target.updateMatrixWorld();
    this.setNightColors(eng.nightFactor);
    if (this.waterMat) this.waterMat.uniforms.uTime.value = time;
    // 迷雾同步（引擎侧清理 fogDirty 后无法观察，按节流 + 昼夜变化强制刷新）
    this.fogT += dt;
    if (this.forceFog || this.lastFogNight !== eng.nightFactor || this.fogT > 0.22) { this.fogT = 0; this.syncFog(true); this.forceFog = false; }
    // 地图变化检测
    if (eng.map.version !== this.lastVer) { this.lastVer = eng.map.version; this.resDirty = true; }
    this.resT += dt; if (this.resT > 0.5) { this.resT = 0; this.resDirty = true; }
    this.syncBuildings();
    this.syncUnits();
    if (this.resDirty) { this.syncResources(); this.resDirty = false; }
    this.syncProjectiles();
    this.syncHighlights(time);
    this.updateCursor();
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay();
  }
  private forceFog = true;
  private fogT = 0;
  refreshFog() { this.forceFog = true; }
}