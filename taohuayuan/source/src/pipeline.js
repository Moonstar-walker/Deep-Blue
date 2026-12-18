import * as THREE from 'three';

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform float uNear; uniform float uFar; uniform vec2 uTan;
float linZ(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
vec3 viewPos(vec2 uv){ float z = linZ(textureLod(tDepth, uv, 0.0).x); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

// SSAO：仅由深度重建法线，金角螺旋采样（半分辨率）
const AO_FRAG = /* glsl */ `
varying vec2 vUv;
${DEPTH}
uniform vec2 uTexel; uniform float uRadius;
void main(){
  vec3 p = viewPos(vUv);
  float z = -p.z;
  if (z > uFar * 0.9) { gl_FragColor = vec4(1.0); return; }
  vec3 pr = viewPos(vUv + vec2(uTexel.x, 0.0)); vec3 pl = viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 pu = viewPos(vUv + vec2(0.0, uTexel.y)); vec3 pd = viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl;
  vec3 dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
  vec3 n = normalize(cross(dx, dy));
  float rnd = ign(gl_FragCoord.xy);
  float occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = (fi + rnd) * 2.399963;
    float r = sqrt((fi + 0.5) / 12.0) * uRadius;
    vec2 suv = vUv + vec2(cos(a), sin(a)) * r * 0.5 / (z * uTan);
    vec3 v = viewPos(suv) - p;
    float d2 = dot(v, v);
    float f = clamp(1.0 - d2 / (uRadius * uRadius), 0.0, 1.0);
    occ += f * max(0.0, dot(v, n) - 0.03 - 0.003 * z) / (d2 + 0.02);
  }
  gl_FragColor = vec4(clamp(1.0 - occ * 0.22, 0.0, 1.0));
}`;

const AOBLUR_FRAG = /* glsl */ `
varying vec2 vUv;
${DEPTH}
uniform sampler2D tAO; uniform vec2 uDir;
void main(){
  float zc = linZ(texture2D(tDepth, vUv).x);
  float sum = texture2D(tAO, vUv).r * 0.28;
  float w = 0.28;
  for (int i = 1; i <= 3; i++) {
    float g = i == 1 ? 0.22 : i == 2 ? 0.11 : 0.03;
    for (int s = -1; s <= 1; s += 2) {
      vec2 uv = vUv + uDir * float(i * s);
      float z = linZ(textureLod(tDepth, uv, 0.0).x);
      float wt = g * max(0.0, 1.0 - abs(z - zc) / (0.05 * zc + 0.04));
      sum += textureLod(tAO, uv, 0.0).r * wt;
      w += wt;
    }
  }
  gl_FragColor = vec4(sum / w);
}`;

const COMP_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tAO; uniform float uAO;
void main(){
  vec3 c = texture2D(tColor, vUv).rgb;
  gl_FragColor = vec4(c * mix(1.0, texture2D(tAO, vUv).r, uAO), 1.0);
}`;

// 移轴景深：弥散圆由线性深度与对焦距离得出，并叠加屏幕纵向的移轴带
const DOFPRE_FRAG = /* glsl */ `
varying vec2 vUv;
${DEPTH}
uniform sampler2D tColor; uniform vec2 uTexel; uniform float uFocus; uniform float uRange; uniform float uTilt;
void main(){
  vec3 c = texture2D(tColor, vUv + uTexel * vec2(0.5, 0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, 0.5)).rgb
         + texture2D(tColor, vUv + uTexel * vec2(0.5, -0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  float z = linZ(texture2D(tDepth, vUv).x);
  float coc = abs(z - uFocus) / uRange;
  coc = max(coc, smoothstep(0.17, 0.5, abs(vUv.y - 0.5)) * uTilt);
  gl_FragColor = vec4(c * 0.25, clamp(coc, 0.0, 1.0));
}`;

const DOFBLUR_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tHalf; uniform vec2 uTexel; uniform float uMax;
void main(){
  vec4 c0 = texture2D(tHalf, vUv);
  vec3 acc = c0.rgb;
  float wsum = 1.0;
  for (int i = 0; i < 20; i++) {
    float fi = float(i) + 0.5;
    float a = fi * 2.399963;
    float rr = sqrt(fi / 20.0) * uMax;
    vec4 s = textureLod(tHalf, vUv + vec2(cos(a), sin(a)) * rr * uTexel, 0.0);
    float w = smoothstep(rr - 0.5, rr + 0.5, s.a * uMax);
    acc += s.rgb * w;
    wsum += w;
  }
  gl_FragColor = vec4(acc / wsum, 1.0);
}`;

// Bloom：半浮点 HDR 下做高阈值预筛，只有纸窗、石灯笼、流萤这类发光像素能进入泛光链
const BLOOMPRE_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor; uniform vec2 uTexel; uniform float uThreshold;
void main(){
  vec3 c = texture2D(tColor, vUv + uTexel * vec2(0.5, 0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, 0.5)).rgb
         + texture2D(tColor, vUv + uTexel * vec2(0.5, -0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  c = min(c * 0.25, vec3(12.0));
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.6, l), 1.0);
}`;

const DOWN_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor; uniform vec2 uTexel;
void main(){
  vec3 c = texture2D(tColor, vUv + uTexel * vec2(0.5, 0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, 0.5)).rgb
         + texture2D(tColor, vUv + uTexel * vec2(0.5, -0.5)).rgb + texture2D(tColor, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  gl_FragColor = vec4(c * 0.25, 1.0);
}`;

const GAUSS_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor; uniform vec2 uDir;
void main(){
  vec3 c = texture2D(tColor, vUv).rgb * 0.227;
  c += (texture2D(tColor, vUv + uDir * 1.385).rgb + texture2D(tColor, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(tColor, vUv + uDir * 3.231).rgb + texture2D(tColor, vUv - uDir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3;
uniform float uExposure; uniform float uBloom; uniform vec3 uGrade;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec3 c = texture2D(tColor, vUv).rgb;
  vec3 b = texture2D(tB1, vUv).rgb * 0.5 + texture2D(tB2, vUv).rgb * 0.32 + texture2D(tB3, vUv).rgb * 0.18;
  c += b * uBloom;
  c *= uExposure;
  vec2 q = vUv - 0.5;
  c *= mix(0.72, 1.0, smoothstep(0.84, 0.3, length(q * vec2(1.0, 1.12))));
  c = aces(c);
  c = pow(c, vec3(1.0 / 2.2));
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.08) * uGrade;
  gl_FragColor = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });

export class Pipeline {
  constructor(renderer) {
    this.r = renderer;
    this.qScene = new THREE.Scene();
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
    const ldr = { type: THREE.UnsignedByteType, depthBuffer: false };
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true });
    this.rtScene.depthTexture = new THREE.DepthTexture(4, 4);
    this.rtAO = new THREE.WebGLRenderTarget(2, 2, ldr);
    this.rtAO2 = new THREE.WebGLRenderTarget(2, 2, ldr);
    this.rtComp = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.rtHalfA = new THREE.WebGLRenderTarget(2, 2, hdr);
    this.rtHalfB = new THREE.WebGLRenderTarget(2, 2, hdr);
    this.bloom = [0, 1, 2].map(() => [new THREE.WebGLRenderTarget(2, 2, hdr), new THREE.WebGLRenderTarget(2, 2, hdr)]);
    const depthU = { tDepth: { value: null }, uNear: { value: 1 }, uFar: { value: 100 }, uTan: { value: new THREE.Vector2(1, 1) } };
    this.u = depthU;
    this.mAO = mk(AO_FRAG, { ...depthU, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.9 } });
    this.mAOBlur = mk(AOBLUR_FRAG, { ...depthU, tAO: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mComp = mk(COMP_FRAG, { tColor: { value: null }, tAO: { value: null }, uAO: { value: 1 } });
    this.mDofPre = mk(DOFPRE_FRAG, { ...depthU, tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uFocus: { value: 20 }, uRange: { value: 7 }, uTilt: { value: 1 } });
    this.mDofBlur = mk(DOFBLUR_FRAG, { tHalf: { value: null }, uTexel: { value: new THREE.Vector2() }, uMax: { value: 7 } });
    this.mBloomPre = mk(BLOOMPRE_FRAG, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.5 } });
    this.mDown = mk(DOWN_FRAG, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mGauss = mk(GAUSS_FRAG, { tColor: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mFinal = mk(FINAL_FRAG, { tColor: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, uExposure: { value: 1 }, uBloom: { value: 0.5 }, uGrade: { value: new THREE.Vector3(1, 1, 1) } });
    this.w = 4;
    this.h = 4;
  }

  setSize(w, h) {
    w = Math.max(8, Math.floor(w));
    h = Math.max(8, Math.floor(h));
    this.w = w;
    this.h = h;
    this.rtScene.setSize(w, h);
    this.rtComp.setSize(w, h);
    const hw = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    this.rtAO.setSize(hw, hh);
    this.rtAO2.setSize(hw, hh);
    this.rtHalfA.setSize(hw, hh);
    this.rtHalfB.setSize(hw, hh);
    this.bloom.forEach((p, i) => p.forEach((rt) => rt.setSize(Math.ceil(w / (4 << i)), Math.ceil(h / (4 << i)))));
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.qScene, this.qCam);
  }

  render(scene, camera, o) {
    const r = this.r;
    const { w, h } = this;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);

    const th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    this.u.uNear.value = camera.near;
    this.u.uFar.value = camera.far;
    this.u.uTan.value.set(th * camera.aspect, th);
    this.u.tDepth.value = this.rtScene.depthTexture;

    this.mAO.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.pass(this.mAO, this.rtAO);
    this.mAOBlur.uniforms.tAO.value = this.rtAO.texture;
    this.mAOBlur.uniforms.uDir.value.set(1 / this.rtAO.width, 0);
    this.pass(this.mAOBlur, this.rtAO2);
    this.mAOBlur.uniforms.tAO.value = this.rtAO2.texture;
    this.mAOBlur.uniforms.uDir.value.set(0, 1 / this.rtAO.height);
    this.pass(this.mAOBlur, this.rtAO);

    this.mComp.uniforms.tColor.value = this.rtScene.texture;
    this.mComp.uniforms.tAO.value = this.rtAO.texture;
    this.pass(this.mComp, this.rtComp);

    const du = this.mDofPre.uniforms;
    du.tColor.value = this.rtComp.texture;
    du.uTexel.value.set(1 / w, 1 / h);
    du.uFocus.value = o.focus;
    du.uRange.value = o.range;
    du.uTilt.value = o.tilt;
    this.pass(this.mDofPre, this.rtHalfA);
    const bu = this.mDofBlur.uniforms;
    bu.tHalf.value = this.rtHalfA.texture;
    bu.uTexel.value.set(1 / this.rtHalfA.width, 1 / this.rtHalfA.height);
    bu.uMax.value = o.maxCoc * (h / 900);
    this.pass(this.mDofBlur, this.rtHalfB);

    const pu = this.mBloomPre.uniforms;
    pu.tColor.value = this.rtComp.texture;
    pu.uTexel.value.set(1 / w, 1 / h);
    this.pass(this.mBloomPre, this.bloom[0][0]);
    for (let i = 0; i < 3; i++) {
      const [a, b] = this.bloom[i];
      if (i > 0) {
        this.mDown.uniforms.tColor.value = this.bloom[i - 1][0].texture;
        this.mDown.uniforms.uTexel.value.set(1 / this.bloom[i - 1][0].width, 1 / this.bloom[i - 1][0].height);
        this.pass(this.mDown, a);
      }
      this.mGauss.uniforms.tColor.value = a.texture;
      this.mGauss.uniforms.uDir.value.set(1 / a.width, 0);
      this.pass(this.mGauss, b);
      this.mGauss.uniforms.tColor.value = b.texture;
      this.mGauss.uniforms.uDir.value.set(0, 1 / a.height);
      this.pass(this.mGauss, a);
    }

    const fu = this.mFinal.uniforms;
    fu.tColor.value = this.rtHalfB.texture;
    fu.tB1.value = this.bloom[0][0].texture;
    fu.tB2.value = this.bloom[1][0].texture;
    fu.tB3.value = this.bloom[2][0].texture;
    fu.uExposure.value = o.exposure;
    fu.uBloom.value = o.bloom;
    fu.uGrade.value.set(...o.grade);
    this.pass(this.mFinal, null);
  }
}


