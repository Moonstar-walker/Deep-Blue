import * as THREE from 'three';

// Uniforms shared by every custom shader and by the patched standard materials.
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0.35) },
  uSunDir: { value: new THREE.Vector3(0.5, 0.7, -0.5).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
  uSunVis: { value: 1 },
  uGlow: { value: new THREE.Color(1, 0.9, 0.7) },
  uZenith: { value: new THREE.Color('#1e6fe6') },
  uHorizon: { value: new THREE.Color('#a6dcff') },
  uHaze: { value: new THREE.Color('#d9f0ff') },
  uCloudLit: { value: new THREE.Color('#ffffff') },
  uCloudShade: { value: new THREE.Color('#b4cdea') },
  uCloud: { value: 0.44 },
  uStars: { value: 0 },
  uMoonDir: { value: new THREE.Vector3(-0.45, 0.62, -0.64).normalize() },
  uDeep: { value: new THREE.Color('#0a4a9a') },
  uShallow: { value: new THREE.Color('#45d6dc') },
  uAbsorb: { value: new THREE.Vector3(0.34, 0.08, 0.055) },
  uFogK: { value: 0.00026 },
  uRain: { value: 0 },
  uLights: { value: 0 },
  // x: train centre z, y: speed (m/s, signed), z: half length, w: unused
  uTrain: { value: new THREE.Vector4(0, 0, 24, 0) },
};

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return s / 0.9375;
}
`;

export const SKY = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uGlow;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloud;
uniform float uTime;
uniform vec2 uWind;
vec3 skyBase(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, pow(y, 0.45));
  float sd = max(dot(d, uSunDir), 0.0);
  c += uGlow * (pow(sd, 5.0) * 0.22 + pow(sd, 36.0) * 0.45);
  c = mix(c, uHaze, pow(1.0 - y, 12.0));
  return c;
}
vec2 cloudUV(vec3 d) {
  return d.xz / (d.y + 0.2) * 0.5 + uWind * uTime * 0.004;
}
// soft high cloud layer; returns coverage and writes the lit amount
float cloudLayer(vec3 d, out float lit) {
  vec2 uv = cloudUV(d);
  float e = fbm(uv) + 0.16 * fbm(uv * 2.9 + 5.0) - 0.04;
  float cover = 1.0 - uCloud;
  float m = smoothstep(cover, cover + 0.09, e);
  vec2 sdir = normalize(uSunDir.xz + vec2(1e-4)) * 0.1;
  float e2 = fbm(uv + sdir) + 0.16 * fbm((uv + sdir) * 2.9 + 5.0) - 0.04;
  lit = clamp((e - e2) * 5.0 + 0.6, 0.0, 1.0);
  return m * smoothstep(0.02, 0.16, d.y);
}
vec3 skyColor(vec3 d) {
  vec3 c = skyBase(d);
  float lit;
  float m = cloudLayer(d, lit);
  return mix(c, mix(uCloudShade, uCloudLit, lit), m * 0.92);
}
// cheap variant for reflections: one noise layer, no shading
vec3 skyReflect(vec3 d) {
  vec3 c = skyBase(d);
  vec2 uv = cloudUV(d);
  float n = vnoise(uv * 1.3 + 2.0) * 0.65 + vnoise(uv * 2.7 + 5.0) * 0.35;
  float m = smoothstep(1.0 - uCloud + 0.1, 1.0 - uCloud + 0.3, n) * smoothstep(0.02, 0.2, d.y);
  return mix(c, mix(uCloudShade, uCloudLit, 0.7), m * 0.7);
}
`;

export const CAUSTIC = /* glsl */ `
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.28318530718, 6.28318530718) - 250.0;
  vec2 i = p;
  float c = 1.0;
  const float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}
`;

const WATER_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vWaveN;
varying vec4 vClip;
void addWave(vec2 p, vec2 dir, float amp, float len, float speed, inout vec3 disp, inout vec2 slope) {
  float k = 6.28318 / len;
  float ph = k * dot(dir, p) - speed * k * uTime;
  float s = sin(ph);
  float c = cos(ph);
  disp.xz += dir * (c * amp * 0.6);
  disp.y += s * amp;
  slope += dir * (k * amp * c);
}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 p = wp.xz;
  float fade = exp(-distance(p, cameraPosition.xz) / 260.0);
  vec3 disp = vec3(0.0);
  vec2 slope = vec2(0.0);
  addWave(p, normalize(vec2(0.8, 0.6)), 0.045, 9.0, 1.6, disp, slope);
  addWave(p, normalize(vec2(-0.5, 0.86)), 0.035, 6.1, 1.3, disp, slope);
  addWave(p, normalize(vec2(0.2, -0.98)), 0.028, 4.3, 1.1, disp, slope);
  addWave(p, normalize(vec2(-0.93, -0.36)), 0.02, 2.9, 0.9, disp, slope);
  wp.xyz += disp * fade;
  vWorld = wp.xyz;
  vWaveN = normalize(vec3(-slope.x * fade, 1.0, -slope.y * fade));
  vClip = projectionMatrix * viewMatrix * wp;
  gl_Position = vClip;
}
`;

const WATER_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uFogK;
uniform float uRain;
uniform float uSunVis;
uniform vec3 uMoonDir;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uAbsorb;
uniform vec3 uAmbient;
uniform vec4 uTrain;
varying vec3 vWorld;
varying vec3 vWaveN;
varying vec4 vClip;
${NOISE}
${SKY}
vec2 gradNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = hash22(i) * 2.0 - 1.0;
  vec2 gb = hash22(i + vec2(1.0, 0.0)) * 2.0 - 1.0;
  vec2 gc = hash22(i + vec2(0.0, 1.0)) * 2.0 - 1.0;
  vec2 gd = hash22(i + vec2(1.0, 1.0)) * 2.0 - 1.0;
  float va = dot(ga, f);
  float vb = dot(gb, f - vec2(1.0, 0.0));
  float vc = dot(gc, f - vec2(0.0, 1.0));
  float vd = dot(gd, f - vec2(1.0, 1.0));
  float k = va - vb - vc + vd;
  return ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va);
}
float linDepth(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}
vec2 rainRipple(vec2 p, float t) {
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 h = hash22(cell);
  float ph = fract(t * (0.7 + h.y * 0.5) + h.x * 7.0);
  vec2 c = (h - 0.5) * 0.55;
  vec2 dv = f - c;
  float d = length(dv);
  float r = ph * 0.42;
  float ring = sin((d - r) * 46.0) * smoothstep(0.07, 0.0, abs(d - r)) * (1.0 - ph);
  return dv / max(d, 1e-3) * ring;
}
void main() {
  vec2 suv = gl_FragCoord.xy * uTexel;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float t = uTime;
  vec2 p = vWorld.xz;
  float foot = dist * 0.0011;                                   // approximate pixel footprint in metres
  float f1 = 1.0 - smoothstep(0.1, 0.42, foot * 0.55);
  float f2 = 1.0 - smoothstep(0.1, 0.42, foot * 1.7);
  float f3 = 1.0 - smoothstep(0.1, 0.42, foot * 4.6);
  float f4 = 1.0 - smoothstep(0.1, 0.42, foot * 0.13);
  vec2 g = gradNoise(p * 0.55 + vec2(t * 0.28, t * 0.17)) * 0.42 * f1;
  g += gradNoise(p * 1.7 - vec2(t * 0.36, t * 0.29)) * 0.3 * f2;
  g += gradNoise(p * 4.6 + vec2(t * 0.5, -t * 0.42)) * 0.2 * f3;
  g += gradNoise(p * 0.13 + vec2(-t * 0.05, t * 0.04)) * 0.22 * f4;
  float chop = 0.34;
  if (uRain > 0.001) {
    float rf = 1.0 / (1.0 + dist * 0.03);
    vec2 rr = rainRipple(p * 2.6, t) + rainRipple(p * 3.7 + 11.3, t * 1.13);
    g += rr * 0.55 * uRain * rf;
  }
  // train wake: ripples and foam behind the moving train
  float wakeFoam = 0.0;
  if (abs(uTrain.y) > 0.01 && p.y < 30.0) {
    float dir = sign(uTrain.y);
    float sp = clamp(abs(uTrain.y) / 14.0, 0.0, 1.0);
    float behind = (p.y - uTrain.y) * dir - uTrain.z;          // metres behind the tail
    float lat = abs(p.x);
    float inSea = smoothstep(-34.0, -46.0, p.y);
    float along = smoothstep(-2.0, 1.0, behind) * exp(-max(behind, 0.0) / 26.0);
    float side = smoothstep(-0.2, 0.8, behind);
    float halfW = 1.5 + max(behind, 0.0) * 0.085;
    float inside = smoothstep(halfW + 0.5, halfW - 0.6, lat);
    float fn = vnoise(p * 3.2 + vec2(0.0, t * 2.0)) * 0.6 + vnoise(p * 7.5 - vec2(t, t * 3.0)) * 0.4;
    wakeFoam = sp * inSea * along * inside * smoothstep(0.35, 0.75, fn + 0.35 * exp(-max(behind, 0.0) / 8.0));
    float arm = smoothstep(0.7, 0.0, abs(lat - (1.55 + max(behind, 0.0) * 0.2))) * exp(-max(behind, 0.0) / 34.0) * side;
    wakeFoam += sp * inSea * arm * smoothstep(0.4, 0.8, fn) * 0.9;
    g += vec2(sign(p.x), 0.0) * sin(lat * 5.0 - t * 6.0) * 0.25 * sp * inSea * along * inside;
  }
  vec3 N = normalize(vec3(vWaveN.x - g.x * chop, vWaveN.y, vWaveN.z - g.y * chop));
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  fres = min(fres, 0.72);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.03;
  R = normalize(R);
  vec3 refl = skyReflect(R);
  // sun and moon glitter
  float sd = max(dot(R, uSunDir), 0.0);
  float md = max(dot(R, uMoonDir), 0.0);
  float gfade = 1.0 / (1.0 + dist * 0.035);
  float glint = 0.0;
  if (sd > 0.35 || md > 0.35) glint = vnoise(p * 7.0 + t * 1.3) * 0.6 + vnoise(p * 17.0 - t * 2.1) * 0.4;
  vec3 spec = uSunCol * (pow(sd, 700.0) * 22.0 + pow(sd, 110.0) * 0.5 * smoothstep(0.5, 0.8, glint) * gfade) * uSunVis;
  spec += vec3(0.75, 0.85, 1.0) * (pow(md, 500.0) * 4.0 + pow(md, 80.0) * 0.14 * smoothstep(0.5, 0.8, glint) * gfade) * (1.0 - uSunVis);
  // refraction through the surface
  float dWater = linDepth(gl_FragCoord.z);
  vec2 off = N.xz * 0.045 / (1.0 + dist * 0.05) * (0.35 + 0.65 * smoothstep(0.0, 0.6, ndv));
  vec2 ruv = clamp(suv + off, vec2(0.001), vec2(0.999));
  float dScene = linDepth(texture2D(tDepth, ruv).r);
  if (dScene < dWater) {
    ruv = suv;
    dScene = linDepth(texture2D(tDepth, suv).r);
  }
  float thick = max(dScene - dWater, 0.0);
  vec3 scene = texture2D(tScene, ruv).rgb;
  float vd = thick * max(V.y, 0.2);
  vec3 trans = exp(-thick * uAbsorb * 0.9);
  vec3 body = mix(uShallow, uDeep, 1.0 - exp(-vd * 0.22)) * uAmbient;
  vec3 refr = scene * trans + body * (1.0 - trans);
  // subsurface glow on wave crests
  refr += uShallow * uAmbient * 0.22 * pow(max(dot(V, -uSunDir) * 0.5 + 0.5, 0.0), 3.0) * smoothstep(0.0, 0.25, vWorld.y + 0.02);
  vec3 col = mix(refr, refl, fres) + spec;
  // shore foam and wake foam
  float foam = wakeFoam;
  if (thick < 0.32) {
    float fn2 = vnoise(p * 2.3 + vec2(t * 0.25, -t * 0.2)) * 0.6 + vnoise(p * 6.5 - vec2(t * 0.4)) * 0.4;
    foam = clamp(foam + smoothstep(0.3, 0.03, thick) * smoothstep(0.45, 0.75, fn2 + 0.25 * sin(thick * 18.0 - t * 1.6)) * 0.85, 0.0, 1.0);
  }
  col = mix(col, (uAmbient * 0.75 + uSunCol * 0.42 * uSunVis) * vec3(0.96, 0.98, 1.0), foam);
  // distance haze toward the horizon
  float fog = 1.0 - exp(-dist * uFogK * 1.15);
  col = mix(col, uHaze, fog * 0.9);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uNear: { value: 0.3 },
      uFar: { value: 20000 },
      uAmbient: { value: new THREE.Color(1, 1, 1) },
      uTime: U.uTime,
      uWind: U.uWind,
      uSunDir: U.uSunDir,
      uSunCol: U.uSunCol,
      uSunVis: U.uSunVis,
      uGlow: U.uGlow,
      uZenith: U.uZenith,
      uHorizon: U.uHorizon,
      uHaze: U.uHaze,
      uCloudLit: U.uCloudLit,
      uCloudShade: U.uCloudShade,
      uCloud: U.uCloud,
      uMoonDir: U.uMoonDir,
      uDeep: U.uDeep,
      uShallow: U.uShallow,
      uAbsorb: U.uAbsorb,
      uFogK: U.uFogK,
      uRain: U.uRain,
      uTrain: U.uTrain,
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
  });
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const SKY_FRAG = /* glsl */ `
uniform float uStars;
uniform float uSunVis;
uniform vec3 uMoonDir;
varying vec3 vDir;
${NOISE}
${SKY}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyColor(d);
  float sd = dot(d, uSunDir);
  c += uSunCol * (smoothstep(0.99955, 0.99985, sd) * 9.0 + pow(max(sd, 0.0), 900.0) * 2.2) * uSunVis * step(-0.02, d.y);
  float md = dot(d, uMoonDir);
  float moon = smoothstep(0.99925, 0.9996, md);
  c += vec3(1.0, 0.97, 0.88) * (moon * 2.6 + pow(max(md, 0.0), 300.0) * 0.25) * uStars * step(0.0, d.y);
  if (uStars > 0.01) {
    vec3 sp = d * 190.0;
    vec3 ip = floor(sp);
    vec3 fp = fract(sp) - 0.5;
    float h = hash13(ip);
    float s = step(0.972, h) * smoothstep(0.32, 0.0, length(fp));
    float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 3.0) + h * 90.0);
    c += vec3(0.9, 0.95, 1.0) * s * tw * uStars * smoothstep(0.02, 0.25, d.y) * 2.4;
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: U.uTime,
      uWind: U.uWind,
      uSunDir: U.uSunDir,
      uSunCol: U.uSunCol,
      uSunVis: U.uSunVis,
      uGlow: U.uGlow,
      uZenith: U.uZenith,
      uHorizon: U.uHorizon,
      uHaze: U.uHaze,
      uCloudLit: U.uCloudLit,
      uCloudShade: U.uCloudShade,
      uCloud: U.uCloud,
      uStars: U.uStars,
      uMoonDir: U.uMoonDir,
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
  });
}

// Adds wet darkening and animated caustics below the water line to a standard material.
export function patchUnderwater(mat, { ripple = false, detail = false } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = U.uTime;
    shader.uniforms.uSunCol = U.uSunCol;
    shader.uniforms.uSunVis = U.uSunVis;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wp_ = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
        #endif
        vWPos = (modelMatrix * wp_).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        uniform float uTime;
        uniform vec3 uSunCol;
        uniform float uSunVis;
        ${NOISE}
        ${CAUSTIC}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${detail ? 'diffuseColor.rgb *= 0.84 + 0.2 * vnoise(vWPos.xz * 0.45) + 0.08 * vnoise(vWPos.xz * 3.1) + 0.14 * vnoise(vWPos.xz * 0.05);' : ''}
        float wet_ = smoothstep(-0.04, 0.14, vWPos.y);
        diffuseColor.rgb *= mix(0.66, 1.0, wet_);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          ripple
            ? `if (vWPos.y < 0.05) {
                vec2 q_ = vWPos.xz;
                float ph_ = q_.x * 4.2 + sin(q_.y * 0.9 + vnoise(q_ * 0.3) * 3.0) * 1.6;
                float dx_ = cos(ph_) * 4.2 * 0.016 + (vnoise(q_ * 9.0) - 0.5) * 0.12;
                float dz_ = cos(ph_) * cos(q_.y * 0.9) * 0.9 * 1.6 * 0.016;
                vec3 wn_ = vec3(-dx_, 0.0, -dz_) * smoothstep(0.05, -0.3, vWPos.y);
                normal = normalize(normal + (viewMatrix * vec4(wn_, 0.0)).xyz);
              }`
            : ''
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (vWPos.y < 0.0) {
          float dep_ = -vWPos.y;
          float c_ = caustic(vWPos.xz * 0.42, uTime * 0.55);
          totalEmissiveRadiance += diffuseColor.rgb * uSunCol * c_ * 0.75 * uSunVis * smoothstep(0.0, 0.3, dep_) * exp(-dep_ * 0.3);
        }`,
      );
  };
  mat.customProgramCacheKey = () => `uw-${ripple ? 1 : 0}-${detail ? 1 : 0}`;
  return mat;
}
