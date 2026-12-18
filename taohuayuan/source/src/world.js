import * as THREE from 'three';
import { PPU, WORLD, W_PX, H_PX, HOUSES, BRIDGE, PEACH, BAMBOO, MULBERRY, REEDS, ROCKS, TUFTS, BLOOMS, LANTERNS, FENCES, HAYSTACKS, JARS, PAVILION, BOAT, MOUNTAINS, MIST } from './layout.js';
import { paintGround } from './textures/ground.js';
import * as A from './textures/architecture.js';
import * as F from './textures/flora.js';
import * as P from './textures/props.js';
import { createBillboards } from './billboards.js';
import { Pix } from './pixel.js';
import { tone } from './palette.js';
import { hash2 } from './noise.js';

const rad = (d) => (d * Math.PI) / 180;

function ridgeCap(w) {
  const R = new Pix(w, 10);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < w; x++) {
      const end = x < 6 || x > w - 7;
      if (end && y > 5) continue;
      R.set(x, y, tone('indigo', 0.2 + (x % 8 === 4 ? 0.3 : 0) + (y < 2 ? 0.14 : 0), x, y, 0.3));
    }
  }
  return R;
}

export function buildWorld(scene) {
  const out = { glowMats: [], lanternMats: [], time: { value: 0 }, sparkle: { value: 1 }, walk: null, chimneys: [], groundCanvas: null };

  // ------------------------------------------------------------ 地面全景
  const ground = paintGround();
  out.walk = ground.walk;
  out.groundCanvas = ground.canvas;
  const gmat = new THREE.MeshStandardMaterial({ map: ground.map, roughness: 0.96, metalness: 0 });
  gmat.onBeforeCompile = (sh) => {
    sh.uniforms.uWater = { value: ground.mask };
    sh.uniforms.uMapSize = { value: new THREE.Vector2(W_PX, H_PX) };
    sh.uniforms.uTime = out.time;
    sh.uniforms.uSparkle = out.sparkle;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWater;\nuniform vec2 uMapSize;\nuniform float uTime;\nuniform float uSparkle;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 qUv = (floor(vMapUv * uMapSize) + 0.5) / uMapSize;
        float wet = texture2D(uWater, qUv).r;
        vec2 cell = floor(vMapUv * uMapSize / 2.0);
        float hsh = fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(uTime * 2.5) * 4.13) * 43758.5453);
        float glint = step(0.9935, hsh) * wet;
        float band = step(0.74, fract(qUv.y * uMapSize.y / 6.0 + uTime * 0.3 + sin(qUv.x * 240.0) * 0.3));
        diffuseColor.rgb *= (1.0 + band * 0.09 * wet) * mix(1.0, 0.9, wet * 0.5);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.95, 0.82) * glint * uSparkle;');
  };
  const gmesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0), gmat);
  gmesh.rotation.x = -Math.PI / 2;
  gmesh.receiveShadow = true;
  scene.add(gmesh);

  const op = new Pix(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) op.set(x, y, tone('jade', 0.16 + (hash2(x >> 1, y >> 1) - 0.5) * 0.16 + (hash2(x >> 3, y >> 3) - 0.5) * 0.14, x, y, 0.8));
  const otex = op.texture({ mip: true, repeat: true });
  otex.repeat.set(60, 60);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), new THREE.MeshLambertMaterial({ map: otex }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.03;
  outer.receiveShadow = true;
  scene.add(outer);

  // ------------------------------------------------------------ 粉墙黛瓦屋舍（面片搭建）
  for (const h of HOUSES) {
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    const w = Math.round(h.w * PPU);
    const hh = Math.round(h.h * PPU);
    const d = Math.round(h.d * PPU);
    const p = rad(h.pitch);
    const gh = (h.d / 2) * Math.tan(p);
    const ghPx = Math.round(gh * PPU);
    const front = A.frontWall(w, hh, h.kind);
    const back = A.backWall(w, hh, h.kind);
    const gable = A.gableWall(d, hh, ghPx, h.kind);
    const wall = (px, pw, ph, ry, x, y, z) => {
      const mat = new THREE.MeshLambertMaterial({ map: px.color.texture({ mip: true }), alphaTest: 0.5, emissiveMap: px.glow.texture(), emissive: new THREE.Color(0xffa94d), emissiveIntensity: 0 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      out.glowMats.push(mat);
    };
    wall(front, h.w, h.h, 0, 0, h.h / 2, h.d / 2);
    wall(back, h.w, h.h, Math.PI, 0, h.h / 2, -h.d / 2);
    wall(gable, h.d, h.h + gh, Math.PI / 2, h.w / 2, (h.h + gh) / 2, 0);
    wall(gable, h.d, h.h + gh, -Math.PI / 2, -h.w / 2, (h.h + gh) / 2, 0);
    const L = h.d / 2 / Math.cos(p) + h.ov;
    const rw = Math.round((h.w + 2 * h.ov) * PPU);
    const rh = Math.round(L * PPU);
    const rp = h.kind === 'thatch' ? A.roofThatch(rw, rh) : A.roofTiles(rw, rh);
    const rmat = new THREE.MeshStandardMaterial({ map: rp.texture({ mip: true }), alphaTest: 0.5, roughness: h.kind === 'thatch' ? 0.95 : 0.6, metalness: 0 });
    const ridgeY = h.h + gh;
    const mid = ridgeY - (L / 2) * Math.sin(p);
    const zo = (L / 2) * Math.cos(p);
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h.w + 2 * h.ov, L), rmat);
      m.position.set(0, mid, s * zo);
      m.rotation.set(-(Math.PI / 2 - p), s === 1 ? 0 : Math.PI, 0);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(h.w + 2 * h.ov, 0.44), new THREE.MeshLambertMaterial({ map: ridgeCap(Math.round((h.w + 2 * h.ov) * PPU / 2)).texture(), alphaTest: 0.5 }));
    cap.rotation.x = -Math.PI / 2;
    cap.position.y = ridgeY + 0.03;
    cap.castShadow = true;
    g.add(cap);
    scene.add(g);
    if (h.kind !== 'thatch') out.chimneys.push(new THREE.Vector3(h.x - h.w * 0.26, ridgeY + 0.25, h.z));
  }

  // ------------------------------------------------------------ 石板桥
  {
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(BRIDGE.w, BRIDGE.len), new THREE.MeshLambertMaterial({ map: A.bridgeDeck(Math.round(BRIDGE.w * PPU), Math.round(BRIDGE.len * PPU)).texture({ mip: true }) }));
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(BRIDGE.x, 0.2, BRIDGE.z);
    deck.castShadow = deck.receiveShadow = true;
    scene.add(deck);
    const sp = new Pix(8, 8);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) sp.set(x, y, tone('indigo', 0.5 + (hash2(x >> 1, y) - 0.5) * 0.3, x, y, 0.6));
    const curbMat = new THREE.MeshLambertMaterial({ map: sp.texture({ mip: true, repeat: true }) });
    for (const s of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.PlaneGeometry(BRIDGE.len, 0.34), curbMat);
      curb.rotation.y = (s * Math.PI) / 2;
      curb.position.set(BRIDGE.x + (s * BRIDGE.w) / 2, 0.37, BRIDGE.z);
      curb.castShadow = curb.receiveShadow = true;
      scene.add(curb);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(0.16, BRIDGE.len), curbMat);
      top.rotation.x = -Math.PI / 2;
      top.position.set(BRIDGE.x + (s * BRIDGE.w) / 2, 0.54, BRIDGE.z);
      scene.add(top);
    }
  }

  // ------------------------------------------------------------ 公告板：桃林、桑竹、芦苇、摆件、远山
  const bb = (pix, items, sway = 0, opt = {}) => {
    const mesh = createBillboards({ map: pix.texture(), items, sway, ...opt });
    scene.add(mesh);
    return mesh;
  };
  const fit = (pix, list) => list.map((it) => ({ x: it.x, z: it.z, w: (pix.w / PPU) * (it.s ?? 1), h: (pix.h / PPU) * (it.s ?? 1) }));

  for (let v = 0; v < 3; v++) {
    const px = F.peachTree(v);
    bb(px, fit(px, PEACH.filter((t) => t.v === v)), 0.04);
  }
  for (let v = 0; v < 2; v++) {
    const px = F.bamboo(v);
    bb(px, fit(px, BAMBOO.filter((t) => t.v === v)), 0.07);
  }
  const mul = F.mulberry();
  bb(mul, fit(mul, MULBERRY), 0.025);
  for (let v = 0; v < 2; v++) {
    const px = F.reed(v);
    bb(px, fit(px, REEDS.filter((t) => t.v === v)), 0.16);
  }
  for (let v = 0; v < 2; v++) {
    const px = F.rock(v);
    bb(px, fit(px, ROCKS.filter((t) => t.v === v)), 0);
  }
  const tuft = F.tuft();
  bb(tuft, fit(tuft, TUFTS), 0.22, { cast: false });
  for (let c = 0; c < 3; c++) bb(F.bloom(c), fit(F.bloom(c), BLOOMS.filter((t) => t.c === c)), 0.2, { cast: false });

  const lp = P.lantern();
  const lanternItems = LANTERNS.map(([x, z]) => ({ x, z, w: lp.color.w / PPU, h: lp.color.h / PPU }));
  const lm = createBillboards({ map: lp.color.texture(), glow: lp.glow.texture(), items: lanternItems, sway: 0 });
  scene.add(lm);
  out.lanternMats.push(lm.material);

  const fz = P.fence();
  const fenceItems = [];
  for (const [x0, z0, x1, z1] of FENCES) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2));
    for (let i = 0; i < n; i++) fenceItems.push({ x: x0 + ((x1 - x0) * (i + 0.5)) / n, z: z0 + ((z1 - z0) * (i + 0.5)) / n, w: fz.w / PPU, h: fz.h / PPU });
  }
  bb(fz, fenceItems, 0);
  const hay = P.haystack();
  bb(hay, fit(hay, HAYSTACKS), 0);
  const jar = P.jar();
  bb(jar, fit(jar, JARS), 0);
  const boat = P.boat();
  bb(boat, [{ x: BOAT.x, z: BOAT.z, y: 0.02, w: boat.w / PPU, h: boat.h / PPU }], 0.012);
  const pav = P.pavilion();
  bb(pav, [{ x: PAVILION.x, z: PAVILION.z, w: pav.w / PPU, h: pav.h / PPU }], 0);
  const post = P.post();
  const posts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.push({ x: BRIDGE.x + (sx * BRIDGE.w) / 2, z: BRIDGE.z + (sz * BRIDGE.len) / 2, y: 0.1, w: post.w / PPU, h: post.h / PPU });
  bb(post, posts, 0);

  for (let v = 0; v < 3; v++) {
    const mp = P.mountain(v);
    const list = MOUNTAINS.filter((m) => m.v === v).map((m) => ({ x: m.x, z: m.z, y: -0.5, w: m.w, h: m.w * (mp.h / mp.w) }));
    bb(mp, list, 0, { cast: false, receive: false });
  }
  const mist = P.mist();
  const mistMesh = createBillboards({ map: mist.texture({ mip: true, linear: true }), items: MIST.map((m) => ({ x: m.x, z: m.z, y: 0.4, w: m.w, h: m.w * (mist.h / mist.w) })), sway: 0.02, cast: false, receive: false, soft: true });
  mistMesh.renderOrder = 2;
  scene.add(mistMesh);

  return out;
}
