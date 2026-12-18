import * as THREE from 'three';
import { Pix } from './pixel.js';
import { rgb, bayer } from './palette.js';
import { rng } from './noise.js';
import { REEDS, PEACH, BAMBOO, POND } from './layout.js';

const QUAD = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);

function instanced(count, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(QUAD, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size, data] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(data ?? new Float32Array(count * size), size));
  g.instanceCount = count;
  return g;
}

function puff() {
  const P = new Pix(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 7.5;
      if (d < 0.62 || (d < 0.98 && bayer(x, y) > (d - 0.62) / 0.36)) P.set(x, y, d < 0.4 ? rgb('moon', 3) : rgb('moon', 2));
    }
  }
  return P.texture();
}

export function createParticles(scene, chimneys) {
  const r = rng(4242);
  const u = { time: { value: 0 }, center: { value: new THREE.Vector3() } };

  // ------------------------------------------------------------ 落英缤纷：围绕镜头目标循环飘落的像素花瓣
  const PN = 320;
  const seed = new Float32Array(PN * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = r();
  const lin = (c) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
  const petals = new THREE.Mesh(
    instanced(PN, [['aSeed', 4, seed]]),
    new THREE.ShaderMaterial({
      uniforms: { uTime: u.time, uCenter: u.center, uBox: { value: new THREE.Vector3(40, 6.5, 30) }, uSize: { value: 0.07 }, uAmount: { value: 1 }, uLight: { value: new THREE.Color(1, 1, 1) }, uColA: { value: lin(rgb('peach', 3)) }, uColB: { value: lin(rgb('peach', 2)) } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime; uniform vec3 uCenter; uniform vec3 uBox; uniform float uSize; uniform float uAmount;
        varying float vFlip; varying float vShow;
        void main(){
          vec3 p = aSeed.xyz * uBox;
          p.y -= uTime * (0.42 + aSeed.w * 0.55);
          p.x += uTime * 0.55 + sin(uTime * (0.5 + aSeed.w) + aSeed.x * 40.0) * 0.7;
          p.z += cos(uTime * 0.45 + aSeed.z * 30.0) * 0.6 + uTime * 0.12;
          p = mod(p - uCenter + uBox * 0.5, uBox) - uBox * 0.5 + uCenter;
          p.y = mod(p.y, uBox.y);
          float flip = cos(uTime * (2.0 + aSeed.w * 3.0) + aSeed.y * 50.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * uSize * (0.75 + aSeed.w * 0.6) * vec2(0.3 + 0.7 * abs(flip), 1.0);
          gl_Position = projectionMatrix * mv;
          vFlip = flip;
          vShow = step(fract(aSeed.y * 7.31), uAmount) * step(9.0, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; uniform vec3 uColA; uniform vec3 uColB;
        varying float vFlip; varying float vShow;
        void main(){
          if (vShow < 0.5) discard;
          gl_FragColor = vec4((vFlip > 0.0 ? uColA : uColB) * uLight, 1.0);
        }`,
    }),
  );
  petals.frustumCulled = false;
  scene.add(petals);

  // ------------------------------------------------------------ 流萤：夜间在芦苇、桃林与竹林间明灭
  const FN = 260;
  const fbase = new Float32Array(FN * 3);
  const fseed = new Float32Array(FN * 4);
  for (let i = 0; i < FN; i++) {
    const k = i % 10;
    let x;
    let z;
    if (k < 4 && REEDS.length) {
      const q = REEDS[(r() * REEDS.length) | 0];
      x = q.x + (r() - 0.5) * 2.4;
      z = q.z + (r() - 0.5) * 2.4;
    } else if (k < 8) {
      const q = PEACH[(r() * PEACH.length) | 0];
      x = q.x + (r() - 0.5) * 3;
      z = q.z + (r() - 0.5) * 3;
    } else if (BAMBOO.length) {
      const q = BAMBOO[(r() * BAMBOO.length) | 0];
      x = q.x + (r() - 0.5) * 2;
      z = q.z + (r() - 0.5) * 2;
    } else {
      x = POND.x + (r() - 0.5) * 10;
      z = POND.z + (r() - 0.5) * 8;
    }
    fbase[i * 3] = x;
    fbase[i * 3 + 1] = 0;
    fbase[i * 3 + 2] = z;
    for (let j = 0; j < 4; j++) fseed[i * 4 + j] = r();
  }
  const flies = new THREE.Mesh(
    instanced(FN, [['aBase', 3, fbase], ['aSeed', 4, fseed]]),
    new THREE.ShaderMaterial({
      uniforms: { uTime: u.time, uAmount: { value: 0 }, uSize: { value: 0.085 }, uColor: { value: new THREE.Color(5.2, 6.4, 2.0) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aBase; attribute vec4 aSeed;
        uniform float uTime; uniform float uAmount; uniform float uSize;
        varying float vGlow;
        void main(){
          float t = uTime * (0.25 + aSeed.x * 0.3);
          vec3 p = aBase;
          p.x += sin(t * 1.3 + aSeed.y * 20.0) * 1.1 + sin(t * 0.7 + aSeed.z * 9.0) * 0.5;
          p.z += cos(t * 1.1 + aSeed.z * 17.0) * 1.1;
          p.y = 0.35 + aSeed.w * 1.5 + sin(t * 2.0 + aSeed.x * 30.0) * 0.25;
          float pulse = pow(max(0.0, sin(uTime * (1.1 + aSeed.y * 1.6) + aSeed.x * 60.0)), 5.0);
          vGlow = pulse * uAmount * step(aSeed.z, uAmount * 1.2);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * uSize * (0.55 + pulse * 0.7);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vGlow;
        void main(){ gl_FragColor = vec4(uColor * vGlow, 1.0); }`,
    }),
  );
  flies.frustumCulled = false;
  scene.add(flies);

  // ------------------------------------------------------------ 炊烟：黄昏与夜间自屋脊升起
  const per = 10;
  const SN = chimneys.length * per;
  const sbase = new Float32Array(SN * 3);
  const sidx = new Float32Array(SN);
  chimneys.forEach((c, ci) => {
    for (let i = 0; i < per; i++) {
      sbase[(ci * per + i) * 3] = c.x;
      sbase[(ci * per + i) * 3 + 1] = c.y;
      sbase[(ci * per + i) * 3 + 2] = c.z;
      sidx[ci * per + i] = i / per;
    }
  });
  const smoke = new THREE.Mesh(
    instanced(SN, [['aBase', 3, sbase], ['aIdx', 1, sidx]]),
    new THREE.ShaderMaterial({
      uniforms: { uTime: u.time, uAmount: { value: 0 }, uMap: { value: puff() }, uLight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec3 aBase; attribute float aIdx;
        uniform float uTime;
        varying float vLife; varying vec2 vUv;
        void main(){
          float life = fract(uTime * 0.11 + aIdx);
          vec3 p = aBase + vec3(life * 1.8 + sin(life * 6.0 + aIdx * 40.0) * 0.16, life * 3.6, -life * 0.5);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * (0.4 + life * 1.0);
          gl_Position = projectionMatrix * mv;
          vLife = life; vUv = position.xy + 0.5;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uAmount; uniform vec3 uLight;
        varying float vLife; varying vec2 vUv;
        void main(){
          if (vLife > uAmount * 1.25 || texture2D(uMap, vUv).a < 0.5) discard;
          gl_FragColor = vec4(mix(vec3(0.92), vec3(0.62), vLife) * uLight, 1.0);
        }`,
    }),
  );
  smoke.frustumCulled = false;
  scene.add(smoke);

  return {
    update(time, center, L) {
      u.time.value = time;
      u.center.value.copy(center);
      const n = L.night;
      petals.material.uniforms.uAmount.value = 1 - 0.72 * n;
      petals.material.uniforms.uLight.value.copy(L.sun).multiplyScalar(0.22 * L.sunI + 0.42).lerp(new THREE.Color(0.2, 0.25, 0.42), n * 0.8);
      flies.material.uniforms.uAmount.value = THREE.MathUtils.smoothstep(n, 0.55, 1);
      smoke.material.uniforms.uAmount.value = THREE.MathUtils.smoothstep(n, 0.25, 0.7);
      smoke.material.uniforms.uLight.value.copy(L.sky).multiplyScalar(0.3).add(new THREE.Color().copy(L.sun).multiplyScalar(0.5)).multiplyScalar(0.55 * L.hemiI + 0.3);
    },
  };
}

