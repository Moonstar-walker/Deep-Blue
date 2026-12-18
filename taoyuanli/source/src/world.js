import * as THREE from 'three';
import {
  BRIDGE,
  BRIDGE as BRIDGE_DATA,
  FIELDS,
  HOUSES,
  LANTERNS,
  LAYOUT,
  PROPS,
  WORLD,
  bridgeDeckY,
  waterDepth,
} from './layout.js';
import {
  C,
  clamp,
  easeInOut,
  hash2,
  lerp,
  mulberry32,
} from './util.js';
import {
  buildShadeGrid,
  makeEarthSideTexture,
  makeFieldTexture,
  makeGroundTextures,
  makePlinthTextures,
  makePlinthTopTexture,
} from './textures/ground.js';
import {
  makeBambooTexture,
  makeBushTexture,
  makeClickMarkerTexture,
  makeCloudStripTexture,
  makeFireflyDotTexture,
  makeGlowTexture,
  makeLotusTexture,
  makeMountainTexture,
  makePeachTexture,
  makePetalTexture,
  makePropTexture,
  makeReedTexture,
  makeRockTexture,
} from './textures/flora.js';
import {
  makeBridgeTextures,
  makeColumnTexture,
  makeHouseTextures,
  makeLanternTextures,
  makeRidgeOrnamentTexture,
  makeRidgeTexture,
  makeStepTexture,
} from './textures/architecture.js';
import { makeBlobShadowTexture, makeTravelerTextures } from './textures/character.js';

const BACKDROP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const BACKDROP_FRAG = /* glsl */ `
  uniform vec3 uDayTop;
  uniform vec3 uDayMid;
  uniform vec3 uDayBot;
  uniform vec3 uNightTop;
  uniform vec3 uNightMid;
  uniform vec3 uNightBot;
  uniform float uNight;
  uniform float uTime;
  uniform float uAspect;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    float y = vUv.y;
    vec2 ap = vec2(vUv.x * uAspect, vUv.y);
    vec3 day = mix(uDayBot, uDayMid, smoothstep(0.0, 0.52, y));
    day = mix(day, uDayTop, smoothstep(0.42, 1.0, y));

    float wash = vnoise(vec2(ap.x * 2.4 + uTime * 0.008, y * 9.0)) * 0.6 + vnoise(vec2(ap.x * 5.1 - 3.0, y * 18.0)) * 0.4;
    day += (wash - 0.5) * 0.035 * smoothstep(0.18, 0.85, y);

    vec2 sunQ = (ap - vec2(uAspect * 0.72, 0.73));
    float sunD = length(sunQ);
    float sunHalo = exp(-sunD * 5.5) * 0.28 + smoothstep(0.048, 0.028, sunD) * 0.95;
    day += vec3(1.0, 0.72, 0.38) * sunHalo * 0.55;

    vec3 night = mix(uNightBot, uNightMid, smoothstep(0.0, 0.52, y));
    night = mix(night, uNightTop, smoothstep(0.4, 1.0, y));
    vec2 sgrid = vec2(ap.x * 150.0, y * 92.0);
    vec2 sid = floor(sgrid);
    vec2 sf = fract(sgrid) - 0.5;
    float sr = hash21(sid);
    float star = smoothstep(0.2, 0.02, length(sf)) * step(0.978, sr) * (0.55 + 0.45 * sin(uTime * (1.0 + sr * 3.0) + sr * 42.0));
    star *= smoothstep(0.22, 0.62, y);
    night += vec3(0.72, 0.82, 1.0) * star * 0.9;

    vec2 moonQ = (ap - vec2(uAspect * 0.74, 0.74));
    float moonD = length(moonQ);
    night += vec3(0.55, 0.7, 1.0) * exp(-moonD * 8.5) * 0.22;
    night = mix(night, vec3(0.82, 0.88, 1.0), smoothstep(0.043, 0.034, moonD));

    vec3 col = mix(day, night, uNight);
    col += (hash21(gl_FragCoord.xy + floor(uTime * 9.0)) - 0.5) * 0.015;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

function houseToWorld(h, lx, ly, lz) {
  const c = Math.cos(h.rot);
  const s = Math.sin(h.rot);
  return { x: h.x + lx * c + lz * s, y: ly, z: h.z - lx * s + lz * c };
}

function makeBillboardMaterial(map, alphaTest = 0.45) {
  return new THREE.MeshLambertMaterial({
    map,
    alphaTest,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
  });
}

function repeatTexture(baseTex, repeatX, repeatY) {
  const tex = baseTex.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createWorld(scene, camera, glowScene) {
  const tStart = performance.now();
  const timeMarks = [];
  const mark = (name) => timeMarks.push([name, Math.round(performance.now() - tStart)]);
  const rand = mulberry32(20260321);
  const skyglowTex = makeGlowTexture();
  const unitBillboard = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const billboards = [];
  const halos = [];
  const fireflies = [];
  const dynamic = {};

  scene.fog = new THREE.FogExp2(0xd7dfd0, 0.0016);
  scene.background = new THREE.Color(0xd7dfd0);

  const backdropUniforms = {
    uDayTop: { value: new THREE.Color('#74a3bb') },
    uDayMid: { value: new THREE.Color('#c2d7cd') },
    uDayBot: { value: new THREE.Color('#f2e4c8') },
    uNightTop: { value: new THREE.Color('#061126') },
    uNightMid: { value: new THREE.Color('#152a4c') },
    uNightBot: { value: new THREE.Color('#35415f') },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uAspect: { value: 1.6 },
  };
  const backdropMat = new THREE.ShaderMaterial({
    uniforms: backdropUniforms,
    vertexShader: BACKDROP_VERT,
    fragmentShader: BACKDROP_FRAG,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  const backdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMat);
  backdropMesh.frustumCulled = false;
  backdropMesh.renderOrder = -1000;
  scene.add(backdropMesh);

  const hemi = new THREE.HemisphereLight(0xd5ebff, 0x8e8164, 1.12);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe2ae, 3.1);
  sun.position.set(-34, 62, 34);
  sun.target.position.set(0, 1.5, -2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -48;
  sun.shadow.camera.right = 48;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -46;
  sun.shadow.camera.near = 6;
  sun.shadow.camera.far = 190;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.055;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0xc8e4dc, 0.48);
  fill.position.set(38, 28, 22);
  fill.target.position.set(0, 1, -2);
  scene.add(fill, fill.target);

  const addBillboard = (map, x, y, z, w, h, options = {}) => {
    const mat = options.material || makeBillboardMaterial(map, options.alphaTest ?? 0.45);
    const mesh = new THREE.Mesh(unitBillboard, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(options.flip ? -w : w, h, 1);
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.userData.sway = options.sway || 0;
    mesh.userData.baseX = x;
    mesh.userData.phase = options.phase || 0;
    scene.add(mesh);
    billboards.push(mesh);
    return mesh;
  };

  const addHalo = (spec) => {
    const mat = new THREE.SpriteMaterial({
      map: skyglowTex,
      color: new THREE.Color(spec.color || '#ffb757'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(spec.x, spec.y, spec.z);
    sprite.scale.set(spec.sx, spec.sy, 1);
    sprite.visible = false;
    glowScene.add(sprite);
    halos.push({ sprite, baseOpacity: spec.opacity ?? 0.7, phase: spec.phase ?? rand() * 6.28, flicker: spec.flicker ?? 0.06 });
  };

  // --- ground & water ---
  const groundTextures = makeGroundTextures();
  mark('ground');
  const groundMat = new THREE.MeshLambertMaterial({ map: groundTextures.ground });
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.W, WORLD.D), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  groundMesh.name = 'ground';
  scene.add(groundMesh);

  const sparkleTex = groundTextures.sparkle;
  sparkleTex.repeat.set(11, 8.5);
  const waterMat = new THREE.MeshLambertMaterial({
    map: groundTextures.water,
    alphaTest: 0.45,
    emissive: new THREE.Color(0x8fd9d8),
    emissiveIntensity: 0.24,
    emissiveMap: sparkleTex,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.W, WORLD.D), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = 0.045;
  waterMesh.receiveShadow = true;
  waterMesh.name = 'water';
  scene.add(waterMesh);
  dynamic.sparkleTex = sparkleTex;
  dynamic.waterMat = waterMat;

  // --- plinth & earth sides ---
  const earthFrontWaterU = (-33.5 - WORLD.X0) / WORLD.W;
  const earthFront = makeEarthSideTexture(704, 11, earthFrontWaterU);
  const earthBack = makeEarthSideTexture(704, 12, null);
  const earthLeft = makeEarthSideTexture(528, 13, null);
  const earthRight = makeEarthSideTexture(528, 14, null);
  const earthHeight = 3.2;
  mark('earth');
  const earthMat = (map) => new THREE.MeshLambertMaterial({ map });
  const addQuad = (w, h, map, x, y, z, rotY = 0, mat = null) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat || earthMat(map));
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    scene.add(mesh);
    return mesh;
  };
  addQuad(WORLD.W, earthHeight, earthFront, 0, -earthHeight / 2, WORLD.D / 2, 0);
  addQuad(WORLD.W, earthHeight, earthBack, 0, -earthHeight / 2, -WORLD.D / 2, Math.PI);
  addQuad(WORLD.D, earthHeight, earthLeft, -WORLD.W / 2, -earthHeight / 2, 0, -Math.PI / 2);
  addQuad(WORLD.D, earthHeight, earthRight, WORLD.W / 2, -earthHeight / 2, 0, Math.PI / 2);

  const plinthTex = makePlinthTextures();
  const plinthTop = makePlinthTopTexture();
  const plinthW = WORLD.W + 3.2;
  const plinthD = WORLD.D + 3.2;
  const plinthH = 1.65;
  mark('plinth');
  const plinthTopY = -earthHeight;
  const topRim = new THREE.Mesh(new THREE.PlaneGeometry(plinthW, plinthD), new THREE.MeshLambertMaterial({ map: plinthTop }));
  topRim.rotation.x = -Math.PI / 2;
  topRim.position.y = plinthTopY - 0.005;
  topRim.receiveShadow = true;
  scene.add(topRim);
  const plinthMat = (map) => new THREE.MeshLambertMaterial({ map });
  addQuad(plinthW, plinthH, null, 0, plinthTopY - plinthH / 2, plinthD / 2, 0, plinthMat(plinthTex.front));
  addQuad(plinthW, plinthH, null, 0, plinthTopY - plinthH / 2, -plinthD / 2, Math.PI, plinthMat(plinthTex.back));
  addQuad(plinthD, plinthH, null, -plinthW / 2, plinthTopY - plinthH / 2, 0, -Math.PI / 2, plinthMat(plinthTex.sideL));
  addQuad(plinthD, plinthH, null, plinthW / 2, plinthTopY - plinthH / 2, 0, Math.PI / 2, plinthMat(plinthTex.sideR));
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xc29a58 });
  addQuad(plinthW + 0.02, 0.12, null, 0, plinthTopY - 0.12, plinthD / 2 + 0.02, 0, trimMat);
  addQuad(plinthW + 0.02, 0.12, null, 0, plinthTopY - 0.12, -plinthD / 2 - 0.02, Math.PI, trimMat);
  addQuad(plinthD + 0.02, 0.12, null, -plinthW / 2 - 0.02, plinthTopY - 0.12, 0, -Math.PI / 2, trimMat);
  addQuad(plinthD + 0.02, 0.12, null, plinthW / 2 + 0.02, plinthTopY - 0.12, 0, Math.PI / 2, trimMat);

  // --- fields ---
  FIELDS.forEach((field, i) => {
    const texInfo = makeFieldTexture(field);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(field.x1 - field.x0 - 0.24, field.z1 - field.z0 - 0.24),
      new THREE.MeshLambertMaterial({ map: texInfo.texture }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((field.x0 + field.x1) / 2, 0.07 + i * 0.004, (field.z0 + field.z1) / 2);
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // --- architecture ---
  mark('fields');
  const stepTex = makeStepTexture();
  const ridgeTex = makeRidgeTexture();
  const ornamentTex = makeRidgeOrnamentTexture();
  const columnTex = makeColumnTexture();
  const lanternTex = makeLanternTextures();
  const columnMat = new THREE.MeshLambertMaterial({ map: columnTex, alphaTest: 0.4, side: THREE.DoubleSide, transparent: false });
  const ornamentMat = new THREE.MeshLambertMaterial({ map: ornamentTex, alphaTest: 0.4, side: THREE.DoubleSide, transparent: false });
  const ridgeMatBase = new THREE.MeshLambertMaterial({ map: ridgeTex });
  const windowMaterials = [];
  const lanternLitMats = [];
  const houseTextures = {};

  for (const h of HOUSES) {
    const tex = makeHouseTextures(h);
    houseTextures[h.id] = tex;
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.rot;
    scene.add(g);

    const wallMat = (map) => new THREE.MeshLambertMaterial({ map });
    const frontMat = wallMat(tex.front.texture);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(h.w, h.wallH), frontMat);
    front.position.set(0, h.wallH / 2, h.d / 2 + 0.02);
    front.castShadow = true;
    front.receiveShadow = true;
    g.add(front);

    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(h.d, h.wallH), wallMat(tex.sideL));
    sideL.position.set(-h.w / 2, h.wallH / 2, 0);
    sideL.rotation.y = -Math.PI / 2;
    sideL.castShadow = true;
    sideL.receiveShadow = true;
    g.add(sideL);

    const sideR = new THREE.Mesh(new THREE.PlaneGeometry(h.d, h.wallH), wallMat(tex.sideR));
    sideR.position.set(h.w / 2, h.wallH / 2, 0);
    sideR.rotation.y = Math.PI / 2;
    sideR.castShadow = true;
    sideR.receiveShadow = true;
    g.add(sideR);

    const back = new THREE.Mesh(new THREE.PlaneGeometry(h.w, h.wallH), wallMat(tex.back));
    back.position.set(0, h.wallH / 2, -h.d / 2 - 0.02);
    back.rotation.y = Math.PI;
    back.castShadow = true;
    back.receiveShadow = true;
    g.add(back);

    // gables
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-h.d / 2, 0);
    gableShape.lineTo(h.d / 2, 0);
    gableShape.lineTo(0, h.roofH);
    gableShape.closePath();
    const gableGeo = new THREE.ShapeGeometry(gableShape);
    const posAttr = gableGeo.attributes.position;
    const uvAttr = gableGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(i, posAttr.getX(i) / h.d + 0.5, posAttr.getY(i) / h.roofH);
    }
    uvAttr.needsUpdate = true;
    const gableMat = new THREE.MeshLambertMaterial({ map: tex.gable, side: THREE.DoubleSide });
    const gableL = new THREE.Mesh(gableGeo, gableMat);
    gableL.position.set(-h.w / 2 - 0.01, h.wallH, 0);
    gableL.rotation.y = -Math.PI / 2;
    gableL.castShadow = true;
    g.add(gableL);
    const gableR = new THREE.Mesh(gableGeo, gableMat);
    gableR.position.set(h.w / 2 + 0.01, h.wallH, 0);
    gableR.rotation.y = Math.PI / 2;
    gableR.castShadow = true;
    g.add(gableR);

    // roof
    const roofW = h.w + 2.8;
    const run = h.d / 2 + 1.3;
    const slope = Math.hypot(run, h.roofH);
    const roofGeo = new THREE.PlaneGeometry(roofW, slope);
    const roofMat = new THREE.MeshLambertMaterial({ map: tex.roof.texture, side: THREE.DoubleSide });
    const angle = Math.atan2(run, h.roofH);
    const roofFront = new THREE.Mesh(roofGeo, roofMat);
    roofFront.position.set(0, h.wallH + (h.roofH - 0.35) / 2, run / 2);
    roofFront.rotation.x = -angle;
    roofFront.castShadow = true;
    roofFront.receiveShadow = true;
    g.add(roofFront);
    const roofBackWrap = new THREE.Group();
    roofBackWrap.rotation.y = Math.PI;
    const roofBack = new THREE.Mesh(roofGeo, roofMat);
    roofBack.position.set(0, h.wallH + (h.roofH - 0.35) / 2, run / 2);
    roofBack.rotation.x = -angle;
    roofBack.castShadow = true;
    roofBack.receiveShadow = true;
    roofBackWrap.add(roofBack);
    g.add(roofBackWrap);

    const ridgeY = h.wallH + h.roofH + 0.16;
    const ridgeTop = new THREE.Mesh(new THREE.PlaneGeometry(roofW + 0.1, 0.72), ridgeMatBase);
    ridgeTop.rotation.x = -Math.PI / 2;
    ridgeTop.position.set(0, ridgeY + 0.05, 0);
    ridgeTop.castShadow = true;
    g.add(ridgeTop);
    const ridgeF = new THREE.Mesh(new THREE.PlaneGeometry(roofW + 0.1, 0.32), ridgeMatBase);
    ridgeF.position.set(0, ridgeY - 0.1, 0.33);
    g.add(ridgeF);
    const ridgeB = new THREE.Mesh(new THREE.PlaneGeometry(roofW + 0.1, 0.32), ridgeMatBase);
    ridgeB.position.set(0, ridgeY - 0.1, -0.33);
    ridgeB.rotation.y = Math.PI;
    g.add(ridgeB);
    for (const side of [-1, 1]) {
      const ox = side * (roofW / 2 - 0.15);
      const ornF = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.6), ornamentMat);
      ornF.position.set(ox, ridgeY + 0.72, 0.02);
      ornF.scale.x = side > 0 ? -1 : 1;
      g.add(ornF);
      const ornS = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.6), ornamentMat);
      ornS.position.set(ox, ridgeY + 0.72, 0.02);
      ornS.rotation.y = Math.PI / 2;
      ornS.scale.x = side > 0 ? 1 : -1;
      g.add(ornS);
    }

    // stone plinth & front step
    const slabTex = repeatTexture(stepTex, Math.max(2, h.w / 3.2), Math.max(2, h.d / 3.2));
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(h.w + 1.5, h.d + 1.5), new THREE.MeshLambertMaterial({ map: slabTex }));
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(0, 0.075, 0.1);
    slab.receiveShadow = true;
    g.add(slab);
    const stepTexture = repeatTexture(stepTex, 2.4, 0.8);
    const frontStep = new THREE.Mesh(new THREE.PlaneGeometry(h.w * 0.46, 1.0), new THREE.MeshLambertMaterial({ map: stepTexture }));
    frontStep.rotation.x = -Math.PI / 2;
    frontStep.position.set(0, 0.055, h.d / 2 + 1.25);
    frontStep.receiveShadow = true;
    g.add(frontStep);

    // veranda columns
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.PlaneGeometry(1.5, h.wallH * 1.02), columnMat);
      col.position.set(sx * (h.w / 2 - 0.5), h.wallH * 0.51 + 0.06, h.d / 2 + 0.62);
      col.castShadow = true;
      g.add(col);
    }

    // lit window overlays + halos
    tex.front.overlays.forEach((ov, idx) => {
      const mat = new THREE.MeshBasicMaterial({ map: ov.texture, transparent: true, opacity: 0, depthWrite: false, toneMapped: true });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(ov.w * h.w, ov.h * h.wallH), mat);
      const lx = (ov.u - 0.5) * h.w;
      const ly = h.wallH / 2 + (ov.v - 0.5) * h.wallH;
      plane.position.set(lx, ly, h.d / 2 + 0.07);
      plane.renderOrder = 2;
      g.add(plane);
      windowMaterials.push({ mat, seed: ov.seed });
      const wp = houseToWorld(h, lx, ly, h.d / 2 + 1.05);
      addHalo({
        x: wp.x,
        y: wp.y,
        z: wp.z,
        sx: Math.max(2.4, ov.w * h.w * 1.55),
        sy: Math.max(2.0, ov.h * h.wallH * 1.55),
        color: idx % 2 === 0 ? '#ffb44e' : '#ffc15c',
        opacity: 0.62,
      });
    });

    // hanging lanterns
    if (h.lanterns) {
      for (const sx of [-1, 1]) {
        const lx = sx * h.w * 0.105;
        const ly = h.wallH - 1.35;
        const lz = h.d / 2 + 0.9;
        const redMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.55), new THREE.MeshLambertMaterial({ map: lanternTex.red, alphaTest: 0.4, side: THREE.DoubleSide }));
        redMesh.position.set(lx, ly, lz);
        g.add(redMesh);
        const litMat = new THREE.MeshBasicMaterial({ map: lanternTex.lit, alphaTest: 0.4, transparent: true, opacity: 0, depthWrite: false });
        const litMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.6), litMat);
        litMesh.position.set(lx, ly, lz + 0.025);
        litMesh.renderOrder = 3;
        g.add(litMesh);
        lanternLitMats.push(litMat);
        const wp = houseToWorld(h, lx, ly, lz + 0.45);
        addHalo({ x: wp.x, y: wp.y, z: wp.z, sx: 4.3, sy: 4.6, color: '#ff8e3d', opacity: 0.68, flicker: 0.08 });
      }
    }
  }

  // --- bridge ---
  mark('houses');
  const bridgeTex = makeBridgeTextures();
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(BRIDGE.x, 0, BRIDGE.z);
  bridgeGroup.rotation.y = BRIDGE.rot;
  scene.add(bridgeGroup);
  const bridgeHalfL = BRIDGE.length / 2;
  const deckGeoUnit = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const railGeoUnit = new THREE.PlaneGeometry(1, 1);
  const deckTex = bridgeTex.deck.clone();
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
  deckTex.needsUpdate = true;
  const railTex = bridgeTex.rail.clone();
  railTex.wrapS = railTex.wrapT = THREE.RepeatWrapping;
  railTex.needsUpdate = true;
  const localDeckY = (lx) => {
    const c = Math.cos(BRIDGE.rot);
    const s = Math.sin(BRIDGE.rot);
    return bridgeDeckY(BRIDGE.x + lx * c, BRIDGE.z - lx * s);
  };
  const BRIDGE_SEGS = 10;
  const segLen = BRIDGE.length / BRIDGE_SEGS;
  for (let i = 0; i < BRIDGE_SEGS; i++) {
    const x0 = -bridgeHalfL + i * segLen;
    const x1 = x0 + segLen;
    const xc = (x0 + x1) / 2;
    const y0 = localDeckY(x0);
    const y1 = localDeckY(x1);
    const yc = (y0 + y1) / 2;
    const ang = Math.atan2(y1 - y0, segLen);
    const dt = deckTex.clone();
    dt.repeat.set(segLen / 1.6, 1);
    dt.needsUpdate = true;
    const deck = new THREE.Mesh(deckGeoUnit, new THREE.MeshLambertMaterial({ map: dt, side: THREE.DoubleSide }));
    deck.scale.set(segLen + 0.04, 1, BRIDGE.width);
    deck.position.set(xc, yc - 0.02, 0);
    deck.rotation.z = ang;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridgeGroup.add(deck);
    for (const side of [-1, 1]) {
      const rt = railTex.clone();
      rt.repeat.set(segLen / 1.6, 1);
      rt.needsUpdate = true;
      const rail = new THREE.Mesh(railGeoUnit, new THREE.MeshLambertMaterial({ map: rt, alphaTest: 0.4, side: THREE.DoubleSide, transparent: false }));
      rail.scale.set(segLen + 0.04, 1.15, 1);
      rail.position.set(xc, yc + 0.54, side * (BRIDGE.width / 2 - 0.07));
      rail.rotation.z = ang;
      rail.castShadow = true;
      bridgeGroup.add(rail);
    }
  }

  // --- flora billboards ---
  mark('bridge');
  const peachTex = [0, 1, 2].map((v) => makePeachTexture(v));
  for (const t of LAYOUT.peachTrees) {
    const height = 8.7 * t.scale;
    const width = height * (64 / 88);
    addBillboard(peachTex[t.variant], t.x, 0, t.z, width, height, { flip: t.flip, phase: rand() * 6.28 });
  }
  const bambooTex = [0, 1, 2].map((v) => makeBambooTexture(v));
  for (const b of LAYOUT.bamboos) {
    const height = 10.4 * b.scale;
    const width = height * (40 / 112);
    addBillboard(bambooTex[b.variant], b.x, 0, b.z, width, height, { flip: b.flip, phase: rand() * 6.28 });
  }
  const bushTex = [0, 1].map((v) => makeBushTexture(v));
  for (const b of LAYOUT.bushes) {
    const height = 2.8 * b.scale;
    addBillboard(bushTex[b.variant], b.x, 0, b.z, height * (44 / 36), height, { flip: b.flip, phase: rand() * 6.28, castShadow: true });
  }
  const reedTex = [0, 1].map((v) => makeReedTexture(v));
  for (const r of LAYOUT.reeds) {
    const height = 3.0 * r.scale;
    addBillboard(reedTex[r.variant], r.x, -0.05, r.z, height * (24 / 48), height, { flip: r.flip, alphaTest: 0.35, castShadow: false, phase: rand() * 6.28 });
  }
  const rockTex = [0, 1].map((v) => makeRockTexture(v));
  for (const r of LAYOUT.rocks) {
    const height = 1.55 * r.scale;
    addBillboard(rockTex[r.variant], r.x, 0, r.z, height * (30 / 22), height, { flip: r.flip, phase: 0 });
  }
  const lotusTex = [0, 1].map((v) => makeLotusTexture(v));
  for (const l of LAYOUT.lotus) {
    const height = 1.75 * l.scale;
    addBillboard(lotusTex[l.variant], l.x, 0.1, l.z, height * (34 / 28), height, { flip: l.flip, alphaTest: 0.35, castShadow: false });
  }
  const propTable = makePropTexture('table');
  const propWell = makePropTexture('well');
  for (const p of PROPS) {
    const map = p.type === 'well' ? propWell : propTable;
    const height = (p.type === 'well' ? 3.1 : 2.5) * p.s;
    const width = height * (44 / (p.type === 'well' ? 40 : 34));
    addBillboard(map, p.x, 0, p.z, width, height, { phase: 0 });
  }

  // --- stone lanterns ---
  const lanternStoneTex = makeStoneLanternTexture();
  const stoneLanternGlowTex = makeLanternGlowTexture();
  for (const l of LANTERNS) {
    const h = 2.75 * l.s;
    const w = h * (20 / 44);
    addBillboard(lanternStoneTex, l.x, 0, l.z, w, h, { alphaTest: 0.4, phase: 0 });
    const glowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82 * l.s, 0.82 * l.s),
      new THREE.MeshBasicMaterial({ map: stoneLanternGlowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    glowPlane.position.set(l.x, h * 0.73, l.z + 0.05);
    glowPlane.renderOrder = 3;
    scene.add(glowPlane);
    lanternLitMats.push(glowPlane.material);
    addHalo({ x: l.x, y: h * 0.72, z: l.z + 0.25, sx: 3.4 * l.s, sy: 3.2 * l.s, color: '#ffb04a', opacity: 0.6, flicker: 0.09 });
  }

  // --- distant mountains ---
  mark('flora');
  const mountainSpecs = [
    { x: -12, z: -49, y: -8, w: 112, h: 36, tone: 'far', seed: 5, peaks: [{ c: 0.16, h: 0.62, w: 0.2 }, { c: 0.45, h: 0.95, w: 0.2 }, { c: 0.8, h: 0.68, w: 0.24 }], order: -32, nightTint: 0xa9b8d8 },
    { x: 36, z: -50, y: -8, w: 88, h: 31, tone: 'far', seed: 8, peaks: [{ c: 0.26, h: 0.66, w: 0.22 }, { c: 0.6, h: 0.86, w: 0.22 }, { c: 0.86, h: 0.55, w: 0.18 }], order: -31, nightTint: 0xa9b8d8 },
    { x: -35, z: -44, y: -7, w: 82, h: 33, tone: 'mid', seed: 12, peaks: [{ c: 0.28, h: 0.8, w: 0.22 }, { c: 0.62, h: 0.92, w: 0.2 }, { c: 0.86, h: 0.5, w: 0.2 }], order: -27, nightTint: 0x8a9ec8 },
    { x: 27, z: -45, y: -7, w: 86, h: 32, tone: 'mid', seed: 15, peaks: [{ c: 0.14, h: 0.5, w: 0.2 }, { c: 0.44, h: 0.9, w: 0.22 }, { c: 0.76, h: 0.72, w: 0.22 }], order: -26, nightTint: 0x8a9ec8 },
    { x: -27, z: -39.5, y: -6, w: 74, h: 28, tone: 'near', seed: 21, peaks: [{ c: 0.3, h: 0.82, w: 0.22 }, { c: 0.68, h: 0.62, w: 0.24 }], pagoda: { u: 0.34 }, order: -22, nightTint: 0x6f84b0 },
    { x: 29, z: -40, y: -6, w: 72, h: 27, tone: 'near', seed: 24, peaks: [{ c: 0.32, h: 0.66, w: 0.22 }, { c: 0.68, h: 0.84, w: 0.22 }], order: -21, nightTint: 0x6f84b0 },
    { x: 1, z: -41.5, y: -6, w: 82, h: 21, tone: 'near', seed: 28, peaks: [{ c: 0.3, h: 0.6, w: 0.3 }, { c: 0.68, h: 0.7, w: 0.28 }], order: -20, nightTint: 0x6f84b0 },
  ];
  const mountainMats = [];
  for (const m of mountainSpecs) {
    const aspect = m.w / m.h;
    const tex = makeMountainTexture({
      w: 280,
      h: Math.round(280 / aspect),
      seed: m.seed,
      tone: m.tone,
      peaks: m.peaks,
      pagoda: m.pagoda || null,
      density: m.tone === 'far' ? 0.5 : 1,
    });
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      color: 0xffffff,
    });
    const mesh = new THREE.Mesh(unitBillboard, mat);
    mesh.position.set(m.x, m.y, m.z);
    mesh.scale.set(m.w, m.h, 1);
    mesh.renderOrder = m.order;
    mesh.frustumCulled = false;
    scene.add(mesh);
    billboards.push(mesh);
    mountainMats.push({ mat, nightTint: new THREE.Color(m.nightTint), dayTint: new THREE.Color(0xffffff) });
  }

  // --- mist / cloud strips ---
  mark('mountains');
  const cloudStrips = [];
  const cloudSpecs = [
    { x: -30, y: 6, z: -40, w: 62, h: 13, seed: 1, amp: 4.5, speed: 0.055, phase: 0.2, opacity: 0.8 },
    { x: 24, y: 10, z: -42, w: 72, h: 14, seed: 2, amp: 5.5, speed: 0.045, phase: 2.3, opacity: 0.78 },
    { x: -2, y: 14, z: -46, w: 66, h: 13, seed: 3, amp: 6.0, speed: 0.038, phase: 4.1, opacity: 0.68 },
    { x: 38, y: 3, z: -36, w: 48, h: 11, seed: 4, amp: 3.8, speed: 0.06, phase: 5.2, opacity: 0.66 },
  ];
  for (const c of cloudSpecs) {
    const tex = makeCloudStripTexture(c.seed);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: c.opacity, color: 0xffffff, fog: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(unitBillboard, mat);
    mesh.position.set(c.x, c.y, c.z);
    mesh.scale.set(c.w, c.h, 1);
    mesh.renderOrder = -14;
    mesh.frustumCulled = false;
    scene.add(mesh);
    cloudStrips.push({ mesh, mat, ...c });
  }

  // --- petals ---
  const petalTex = makePetalTexture();
  const PETAL_COUNT = 220;
  const petalGeo = new THREE.PlaneGeometry(0.5, 0.42);
  const petalMat = new THREE.MeshBasicMaterial({
    map: petalTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    transparent: false,
  });
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petalMesh.frustumCulled = false;
  petalMesh.castShadow = false;
  petalMesh.renderOrder = 5;
  scene.add(petalMesh);
  const petalColors = ['#ffffff', '#ffeef1', '#ffd4de', '#ffbfd0', '#f6a8bc'].map((c) => new THREE.Color(c));
  const petalData = [];
  const spawnPetal = (p, initial) => {
    const nearTree = rand() < 0.58 && LAYOUT.peachTrees.length > 0;
    if (nearTree) {
      const tr = LAYOUT.peachTrees[Math.floor(rand() * LAYOUT.peachTrees.length)];
      p.x = tr.x + (rand() - 0.5) * 9.5;
      p.z = tr.z + (rand() - 0.5) * 8.0;
      p.y = initial ? 0.6 + rand() * 10.0 : 8.5 + rand() * 6.5;
    } else {
      p.x = -28 + rand() * 52;
      p.z = -16 + rand() * 42;
      p.y = initial ? 0.5 + rand() * 11.5 : 10 + rand() * 7.5;
    }
    p.fall = 0.5 + rand() * 0.5;
    p.sway = 0.28 + rand() * 0.35;
    p.phase = rand() * 6.28;
    p.spin = (rand() - 0.5) * 2.4;
    p.ang = rand() * 6.28;
    p.size = 0.78 + rand() * 0.46;
  };
  for (let i = 0; i < PETAL_COUNT; i++) {
    const p = { x: 0, y: 0, z: 0, fall: 0.7, sway: 0.4, phase: 0, spin: 0.5, ang: 0, size: 1, drift: 0.3 + rand() * 0.35, vz: 0.12 + rand() * 0.28 };
    spawnPetal(p, true);
    petalData.push(p);
    petalMesh.setColorAt(i, petalColors[Math.floor(rand() * petalColors.length)]);
  }
  petalMesh.instanceColor.needsUpdate = true;
  dynamic.petalMesh = petalMesh;
  dynamic.petalMat = petalMat;
  dynamic.petalData = petalData;
  dynamic.spawnPetal = spawnPetal;

  // --- fireflies ---
  const fireflyDotTex = makeFireflyDotTexture();
  const fireflyAnchors = [
    [-15.5, 1.6, 8.5], [-19.5, 1.9, 3.0], [-11.6, 1.3, 5.2], [-22.4, 1.5, 5.8], [-8.0, 1.4, 0.8],
    [-16.8, 1.8, 0.4], [-24.6, 1.7, 11.8], [-5.8, 1.5, -4.2], [3.5, 1.8, -7.5], [11.4, 1.4, -5.4],
    [17.6, 1.2, -16.5], [7.8, 1.6, -3.4], [-2.0, 1.7, 17.2], [-7.0, 1.4, 24.0], [5.2, 1.8, 22.0],
    [-27.8, 1.6, -10.0], [-31.4, 1.9, -18.4], [13.2, 1.5, 10.8], [25.8, 1.3, 12.4], [8.6, 1.5, 11.2],
    [-11.5, 1.7, -4.6], [21.6, 1.4, -3.8], [-30.0, 1.6, 16.5], [30.4, 1.4, 24.2],
  ];
  for (let i = 0; i < fireflyAnchors.length; i++) {
    const [ax, ay, az] = fireflyAnchors[i];
    const mat = new THREE.SpriteMaterial({
      map: fireflyDotTex,
      color: 0xe6ff96,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(0.62);
    sprite.visible = false;
    scene.add(sprite);
    const gmat = new THREE.SpriteMaterial({
      map: skyglowTex,
      color: new THREE.Color('#d9ff7a'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const glow = new THREE.Sprite(gmat);
    glow.scale.setScalar(2.6);
    glow.visible = false;
    glowScene.add(glow);
    fireflies.push({
      sprite,
      glow,
      anchor: new THREE.Vector3(ax, ay, az),
      phase: rand() * 6.28,
      speed: 0.35 + rand() * 0.45,
      rx: 1.4 + rand() * 2.2,
      rz: 1.2 + rand() * 2.0,
      ry: 0.4 + rand() * 0.7,
      scale: 0.8 + rand() * 0.45,
    });
  }

  // --- player ---
  const travelerTextures = makeTravelerTextures();
  const playerGeo = new THREE.PlaneGeometry(1.86, 2.64).translate(0, 1.32, 0);
  const playerMat = new THREE.MeshLambertMaterial({
    map: travelerTextures.down[0],
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    transparent: false,
  });
  const playerMesh = new THREE.Mesh(playerGeo, playerMat);
  playerMesh.castShadow = true;
  playerMesh.frustumCulled = false;
  scene.add(playerMesh);
  const blobShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 1.05),
    new THREE.MeshBasicMaterial({ map: makeBlobShadowTexture(), transparent: true, opacity: 0.62, depthWrite: false, color: 0x000000 }),
  );
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.renderOrder = 1;
  scene.add(blobShadow);
  dynamic.travelerTextures = travelerTextures;
  dynamic.playerMesh = playerMesh;
  dynamic.playerMat = playerMat;
  dynamic.blobShadow = blobShadow;
  dynamic.currentPlayerKey = '';
  dynamic.playerPos = new THREE.Vector3(LAYOUT.playerStart.x, 0, LAYOUT.playerStart.z);

  // --- click marker ---
  const markerMat = new THREE.MeshBasicMaterial({
    map: makeClickMarkerTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const marker = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), markerMat);
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.1;
  marker.renderOrder = 4;
  marker.visible = false;
  scene.add(marker);
  dynamic.marker = marker;
  dynamic.markerMat = markerMat;
  dynamic.markerTime = 0;
  dynamic.markerActive = false;

  const dummy = new THREE.Object3D();
  const tmpQ = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const glowZAxis = new THREE.Vector3(0, 0, 1);
  const daySunPos = new THREE.Vector3(-34, 62, 34);
  const nightSunPos = new THREE.Vector3(30, 54, 28);
  const daySunCol = new THREE.Color('#ffe2ae');
  const nightSunCol = new THREE.Color('#bacdf6');
  const dayHemiSky = new THREE.Color('#d5ebff');
  const nightHemiSky = new THREE.Color('#7e9acb');
  const dayHemiGround = new THREE.Color('#8e8164');
  const nightHemiGround = new THREE.Color('#3a4254');
  const dayFillCol = new THREE.Color('#c8e4dc');
  const nightFillCol = new THREE.Color('#7d95c8');
  const dayFog = new THREE.Color('#d7dfd0');
  const nightFog = new THREE.Color('#182747');
  const dayWaterEm = new THREE.Color('#8fd9d8');
  const nightWaterEm = new THREE.Color('#5f90d0');
  const dayWaterCol = new THREE.Color('#ffffff');
  const nightWaterCol = new THREE.Color('#b4c4e2');
  const dayCloudTint = new THREE.Color('#ffffff');
  const nightCloudTint = new THREE.Color('#a6b8de');
  const dayPetalTint = new THREE.Color('#ffffff');
  const nightPetalTint = new THREE.Color('#ddd6ec');
  const tmpColor = new THREE.Color();
  let waterFlowTime = 0;

  function setPlayerState(state, t) {
    const { x, y, z, dir, step, moving } = state;
    const key = `${dir}_${step}`;
    if (dynamic.currentPlayerKey !== key) {
      dynamic.currentPlayerKey = key;
      playerMat.map = travelerTextures[dir][step];
      playerMat.needsUpdate = true;
    }
    const bob = moving ? Math.abs(Math.sin(t * 9.5)) * 0.11 : Math.sin(t * 1.8) * 0.025;
    playerMesh.position.set(x, y + 0.05 + bob, z);
    playerMesh.quaternion.copy(camera.quaternion);
    blobShadow.position.set(x, y + 0.06, z);
    dynamic.playerPos.set(x, y, z);
    const nearFactor = clamp(1 - Math.hypot(camera.position.x - x, camera.position.z - z) / 110, 0, 1);
    blobShadow.material.opacity = 0.56 + nearFactor * 0.15;
  }

  function showMarker(x, z) {
    dynamic.marker.position.set(x, 0.11, z);
    dynamic.markerActive = true;
    dynamic.markerTime = 0;
    dynamic.marker.visible = true;
    dynamic.markerMat.opacity = 0.95;
  }

  function applyTime(night, t) {
    const n = clamp(night, 0, 1);
    sun.color.copy(daySunCol).lerp(nightSunCol, n);
    sun.intensity = lerp(3.1, 1.82, n);
    sun.position.copy(daySunPos).lerp(nightSunPos, n);
    hemi.color.copy(dayHemiSky).lerp(nightHemiSky, n);
    hemi.groundColor.copy(dayHemiGround).lerp(nightHemiGround, n);
    hemi.intensity = lerp(1.12, 0.74, n);
    fill.color.copy(dayFillCol).lerp(nightFillCol, n);
    fill.intensity = lerp(0.48, 0.52, n);
    fill.position.set(lerp(38, -26, n), lerp(28, 32, n), 22);

    scene.fog.color.copy(dayFog).lerp(nightFog, n);
    scene.fog.density = lerp(0.00155, 0.0019, n);
    scene.background.copy(dayFog).lerp(nightFog, n);
    backdropUniforms.uNight.value = n;
    backdropUniforms.uTime.value = t;

    waterMat.color.copy(dayWaterCol).lerp(nightWaterCol, n);
    waterMat.emissive.copy(dayWaterEm).lerp(nightWaterEm, n);
    waterMat.emissiveIntensity = lerp(0.24, 0.34, n);

    const glowK = easeInOut(clamp(n, 0, 1));
    for (const wm of windowMaterials) wm.mat.opacity = glowK;
    for (const lm of lanternLitMats) lm.opacity = glowK;

    for (const mm of mountainMats) mm.mat.color.copy(mm.dayTint).lerp(mm.nightTint, n);
    for (const cs of cloudStrips) {
      cs.mat.color.copy(dayCloudTint).lerp(nightCloudTint, n);
      cs.mat.opacity = cs.opacity * lerp(1, 0.72, n);
    }
    petalMat.color.copy(dayPetalTint).lerp(nightPetalTint, n);
  }

  function update(t, dt, night, cameraObj) {
    const cam = cameraObj || camera;
    for (let i = 0; i < billboards.length; i++) billboards[i].quaternion.copy(cam.quaternion);

    // clouds drift
    for (const c of cloudStrips) {
      c.mesh.position.x = c.x + Math.sin(t * c.speed + c.phase) * c.amp;
      c.mesh.position.y = c.y + Math.sin(t * c.speed * 1.7 + c.phase) * 0.6;
    }

    // water sparkle flow
    waterFlowTime += dt;
    sparkleTex.offset.x = waterFlowTime * (0.018 + night * 0.012);
    sparkleTex.offset.y = -waterFlowTime * 0.044;

    // petals
    for (let i = 0; i < PETAL_COUNT; i++) {
      const p = petalData[i];
      const wind = 0.52 + Math.sin(t * 0.8 + p.phase) * p.sway;
      p.x += wind * dt;
      p.y -= (p.fall + Math.sin(t * 1.3 + p.phase) * 0.12) * dt;
      p.z += p.vz * dt + Math.cos(t * 0.65 + p.phase) * 0.22 * dt;
      p.ang += p.spin * dt;
      if (p.y < 0.22 || p.x > 42 || p.z > 32 || p.x < -42 || p.z < -31) spawnPetal(p, false);
      dummy.position.set(p.x, p.y, p.z);
      tmpQ.setFromAxisAngle(zAxis, p.ang);
      dummy.quaternion.copy(cam.quaternion).multiply(tmpQ);
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      petalMesh.setMatrixAt(i, dummy.matrix);
    }
    petalMesh.instanceMatrix.needsUpdate = true;

    // marker fade
    if (dynamic.markerActive) {
      dynamic.markerTime += dt;
      const k = dynamic.markerTime / 0.85;
      if (k >= 1) {
        dynamic.markerActive = false;
        dynamic.marker.visible = false;
      } else {
        const s = 0.7 + k * 0.65 + Math.sin(k * 12) * 0.05;
        dynamic.marker.scale.setScalar(s);
        dynamic.marker.rotation.z = k * 0.7;
        dynamic.markerMat.opacity = (1 - k) * 0.95;
      }
    }

    // halos & fireflies
    const n = clamp(night, 0, 1);
    for (const h of halos) {
      const flick = 1 + Math.sin(t * 5.2 + h.phase) * h.flicker + Math.sin(t * 11.3 + h.phase * 2.0) * h.flicker * 0.4;
      h.sprite.material.opacity = n * h.baseOpacity * flick;
      h.sprite.visible = n > 0.006;
    }
    for (const f of fireflies) {
      const tt = t * f.speed + f.phase;
      const x = f.anchor.x + Math.sin(tt) * f.rx + Math.sin(tt * 2.3 + 1.0) * 0.55;
      const y = f.anchor.y + Math.sin(tt * 1.7 + 0.6) * f.ry;
      const z = f.anchor.z + Math.cos(tt * 0.85) * f.rz;
      const blink = Math.pow(0.5 + 0.5 * Math.sin(t * 3.1 + f.phase * 2.2), 2.0);
      f.sprite.position.set(x, y, z);
      f.glow.position.set(x, y, z);
      const vis = n > 0.008;
      f.sprite.visible = vis;
      f.glow.visible = vis;
      f.sprite.material.opacity = n * (0.22 + blink * 0.7);
      f.sprite.scale.setScalar(0.44 * f.scale + blink * 0.1);
      f.glow.material.opacity = n * (0.08 + blink * 0.36);
      f.glow.scale.setScalar((1.5 + blink * 0.85) * f.scale);
    }
  }

  // initial static orientation
  mark('rest');
  applyTime(0, 0);
  update(0, 0, 0, camera);

  return {
    update,
    applyTime,
    setPlayerState,
    showMarker,
    billboards,
    halos,
    fireflies,
    glowTex: skyglowTex,
    backdropUniforms,
    dynamic,
    timings: timeMarks,
  };
}

function makeStoneLanternTexture() {
  const { canvas, ctx } = document.createElement('canvas').getContext('2d') ? (() => {
    const c = document.createElement('canvas');
    c.width = 20;
    c.height = 44;
    return { canvas: c, ctx: c.getContext('2d') };
  })() : null;
  const fill = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  fill(4, 40, 12, 4, C.stoneDark);
  fill(5, 39, 10, 1, C.stoneLight);
  fill(8, 28, 4, 11, C.stone);
  fill(9, 28, 1, 11, C.stoneLight);
  fill(6, 25, 8, 3, C.stoneDark);
  fill(5, 16, 10, 9, C.stone);
  fill(6, 17, 3, 7, C.stoneLight);
  fill(14, 17, 1, 7, C.stoneDark);
  fill(8, 18, 4, 5, '#3b3835');
  fill(9, 19, 2, 3, '#6a5f50');
  fill(3, 12, 14, 4, C.stoneDark);
  fill(4, 11, 12, 1, C.stoneLight);
  fill(2, 11, 2, 1, C.stoneDark);
  fill(16, 11, 2, 1, C.stoneDark);
  fill(7, 7, 6, 5, C.stone);
  fill(8, 6, 4, 1, C.stoneDark);
  fill(9, 4, 2, 2, C.stoneLight);
  fill(4, 6, 2, 2, C.roofMoss);
  fill(14, 29, 2, 3, '#5b775e');
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLanternGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 7.5;
      const a = clamp(1 - d, 0, 1);
      const i = (y * 16 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 196;
      img.data[i + 2] = 96;
      img.data[i + 3] = Math.round(a * a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}