import * as THREE from 'three';

// HDR pipeline: opaque scene -> half-float target with depth -> refraction pass (water reads scene colour + depth)
// -> quarter-res bloom chain -> single tone-mapping / grading pass.

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const COPY = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tDepth;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(tScene, vUv);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`;

const DOWN = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb
    + texture2D(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb
    + texture2D(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb
    + texture2D(tMap, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  if (uThreshold > 0.0) {
    float l = max(c.r, max(c.g, c.b));
    c *= smoothstep(uThreshold, uThreshold + uKnee, l);
    c = min(c, vec3(24.0));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const BLUR = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.2270270270;
  c += texture2D(tMap, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tMap, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tMap, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tMap, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom0;
uniform sampler2D tBloom1;
uniform sampler2D tBloom2;
uniform vec2 uTexel;
uniform float uBloom;
uniform float uExposure;
uniform float uSat;
uniform float uFade;
varying vec2 vUv;

vec3 fit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) {
  const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c = inM * (c / 0.6);
  c = fit(c);
  return clamp(outM * c, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
float luma(vec3 c) {
  c = c / (1.0 + c);
  return dot(c, vec3(0.299, 0.587, 0.114));
}
float dither(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5;
}

void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
#ifdef USE_FXAA
  vec3 nw = texture2D(tScene, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 ne = texture2D(tScene, vUv + vec2(1.0, -1.0) * uTexel).rgb;
  vec3 sw = texture2D(tScene, vUv + vec2(-1.0, 1.0) * uTexel).rgb;
  vec3 se = texture2D(tScene, vUv + vec2(1.0, 1.0) * uTexel).rgb;
  float lNW = luma(nw);
  float lNE = luma(ne);
  float lSW = luma(sw);
  float lSE = luma(se);
  float lM = luma(col);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), min(lSW, lSE)));
  if (lMax - lMin > max(0.03, lMax * 0.1)) {
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
    float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8.0, 8.0) * uTexel;
    vec3 a = 0.5 * (texture2D(tScene, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tScene, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
    vec3 b = a * 0.5 + 0.25 * (texture2D(tScene, vUv - dir * 0.5).rgb + texture2D(tScene, vUv + dir * 0.5).rgb);
    float lB = luma(b);
    col = (lB < lMin || lB > lMax) ? a : b;
  }
#endif
  vec3 bloom = texture2D(tBloom0, vUv).rgb * 0.5 + texture2D(tBloom1, vUv).rgb * 0.3 + texture2D(tBloom2, vUv).rgb * 0.2;
  col += bloom * uBloom;
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q, q) * 0.22;
  col = toSRGB(aces(col * uExposure));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = mix(col, vec3(1.0), uFade);
  gl_FragColor = vec4(col + dither(gl_FragCoord.xy) / 255.0, 1.0);
}`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.sceneRT = null;
    this.compRT = null;
    this.chain = [];
    this.threshold = 1.15;
    this.knee = 0.8;
    this.strength = 0.45;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.tri = new THREE.Mesh(geo, null);
    this.tri.frustumCulled = false;
    this.stage = new THREE.Scene();
    this.stage.add(this.tri);
    this.cam = new THREE.Camera();
    const make = (fragmentShader, uniforms, extra = {}) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.copy = make(COPY, { tScene: { value: null }, tDepth: { value: null } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.down = make(DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 }, uKnee: { value: 0.7 } });
    this.blur = make(BLUR, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.final = make(FINAL, {
      tScene: { value: null },
      tBloom0: { value: null },
      tBloom1: { value: null },
      tBloom2: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uBloom: { value: this.strength },
      uExposure: { value: 1 },
      uSat: { value: 1.1 },
      uFade: { value: 0 },
    });
  }

  setSize(w, h, { fxaa = true } = {}) {
    this.dispose();
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, depthTexture });
    this.compRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true });
    let lw = Math.max(2, Math.round(w / 4));
    let lh = Math.max(2, Math.round(h / 4));
    for (let i = 0; i < 3; i++) {
      const target = () => new THREE.WebGLRenderTarget(lw, lh, { type: THREE.HalfFloatType, depthBuffer: false });
      this.chain.push({ a: target(), b: target(), w: lw, h: lh });
      lw = Math.max(2, lw >> 1);
      lh = Math.max(2, lh >> 1);
    }
    this.final.defines = fxaa ? { USE_FXAA: '' } : {};
    this.final.needsUpdate = true;
  }

  dispose() {
    if (this.sceneRT) this.sceneRT.dispose();
    if (this.compRT) this.compRT.dispose();
    for (const c of this.chain) {
      c.a.dispose();
      c.b.dispose();
    }
    this.sceneRT = null;
    this.compRT = null;
    this.chain = [];
  }

  pass(material, target) {
    this.tri.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.stage, this.cam);
  }

  // pass 1: everything opaque (layer 0), with depth
  renderOpaque(scene, camera) {
    const r = this.renderer;
    camera.layers.set(0);
    r.setRenderTarget(this.sceneRT);
    r.clear(true, true, false);
    r.render(scene, camera);
  }

  // pass 2: copy colour + depth, then draw the refractive layer (layer 1)
  composite(scene, camera) {
    const r = this.renderer;
    this.copy.uniforms.tScene.value = this.sceneRT.texture;
    this.copy.uniforms.tDepth.value = this.sceneRT.depthTexture;
    r.setRenderTarget(this.compRT);
    r.clear(true, true, false);
    this.tri.material = this.copy;
    r.render(this.stage, this.cam);
    camera.layers.set(1);
    r.render(scene, camera);
    camera.layers.set(0);
  }

  // pass 3: bloom + tone mapping to the canvas
  finish(exposure, sat) {
    const r = this.renderer;
    let src = this.compRT;
    for (let i = 0; i < this.chain.length; i++) {
      const c = this.chain[i];
      this.down.uniforms.tMap.value = src.texture;
      this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.down.uniforms.uThreshold.value = i === 0 ? this.threshold : 0;
      this.down.uniforms.uKnee.value = this.knee;
      this.pass(this.down, c.a);
      this.blur.uniforms.tMap.value = c.a.texture;
      this.blur.uniforms.uDir.value.set(1 / c.w, 0);
      this.pass(this.blur, c.b);
      this.blur.uniforms.tMap.value = c.b.texture;
      this.blur.uniforms.uDir.value.set(0, 1 / c.h);
      this.pass(this.blur, c.a);
      src = c.a;
    }
    const u = this.final.uniforms;
    u.tScene.value = this.compRT.texture;
    u.tBloom0.value = this.chain[0].a.texture;
    u.tBloom1.value = this.chain[1].a.texture;
    u.tBloom2.value = this.chain[2].a.texture;
    u.uTexel.value.set(1 / this.compRT.width, 1 / this.compRT.height);
    u.uBloom.value = this.strength;
    u.uExposure.value = exposure;
    u.uSat.value = sat;
    this.pass(this.final, null);
  }
}
