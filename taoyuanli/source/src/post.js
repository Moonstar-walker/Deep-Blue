import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SSAO_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uNear: { value: 1 },
    uFar: { value: 500 },
    uTanHalfFov: { value: 0.2 },
    uAspect: { value: 1.6 },
    uProj: { value: new THREE.Matrix4() },
    uRadius: { value: 1.7 },
    uIntensity: { value: 0.92 },
    uBias: { value: 0.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uTexel;
    uniform float uNear;
    uniform float uFar;
    uniform float uTanHalfFov;
    uniform float uAspect;
    uniform mat4 uProj;
    uniform float uRadius;
    uniform float uIntensity;
    uniform float uBias;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float linearDepth(float d) {
      return (uNear * uFar) / (uFar - d * (uFar - uNear));
    }

    vec3 viewPos(vec2 uv, float d) {
      float lin = linearDepth(d);
      float x = (uv.x * 2.0 - 1.0) * lin * uTanHalfFov * uAspect;
      float y = (uv.y * 2.0 - 1.0) * lin * uTanHalfFov;
      return vec3(x, y, -lin);
    }

    void main() {
      vec4 scene = texture2D(tDiffuse, vUv);
      float d = texture2D(tDepth, vUv).x;
      if (d > 0.99995) {
        gl_FragColor = scene;
        return;
      }
      vec3 p = viewPos(vUv, d);
      float dL = texture2D(tDepth, vUv - vec2(uTexel.x * 2.0, 0.0)).x;
      float dR = texture2D(tDepth, vUv + vec2(uTexel.x * 2.0, 0.0)).x;
      float dD = texture2D(tDepth, vUv - vec2(0.0, uTexel.y * 2.0)).x;
      float dU = texture2D(tDepth, vUv + vec2(0.0, uTexel.y * 2.0)).x;
      vec3 pL = viewPos(vUv - vec2(uTexel.x * 2.0, 0.0), dL);
      vec3 pR = viewPos(vUv + vec2(uTexel.x * 2.0, 0.0), dR);
      vec3 pD = viewPos(vUv - vec2(0.0, uTexel.y * 2.0), dD);
      vec3 pU = viewPos(vUv + vec2(0.0, uTexel.y * 2.0), dU);
      if (abs(pL.z - p.z) > uRadius * 4.0 || dL > 0.99995) pL = p + vec3(-0.12, 0.0, 0.0);
      if (abs(pR.z - p.z) > uRadius * 4.0 || dR > 0.99995) pR = p + vec3(0.12, 0.0, 0.0);
      if (abs(pD.z - p.z) > uRadius * 4.0 || dD > 0.99995) pD = p + vec3(0.0, -0.12, 0.0);
      if (abs(pU.z - p.z) > uRadius * 4.0 || dU > 0.99995) pU = p + vec3(0.0, 0.12, 0.0);
      vec3 n = normalize(cross(pR - pL, pU - pD));
      if (n.z < 0.0) n = -n;

      vec3 tangent = cross(n, vec3(0.0, 1.0, 0.0));
      if (length(tangent) < 0.05) tangent = cross(n, vec3(1.0, 0.0, 0.0));
      tangent = normalize(tangent);
      vec3 bitangent = cross(n, tangent);

      float rot = hash12(gl_FragCoord.xy) * 6.2831853;
      float occ = 0.0;
      const int SAMPLES = 8;
      for (int i = 0; i < SAMPLES; i++) {
        float fi = float(i);
        float a = rot + fi * 2.3999632;
        float r = sqrt((fi + 0.5) / float(SAMPLES));
        float nx = cos(a) * r;
        float ny = sin(a) * r;
        float nz = sqrt(max(0.08, 1.0 - r * r * 0.85));
        vec3 sdir = normalize(tangent * nx + bitangent * ny + n * nz);
        vec3 sp = p + sdir * (uRadius * (0.4 + 0.6 * r));
        vec4 clip = uProj * vec4(sp, 1.0);
        vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
        if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
        float sd = texture2D(tDepth, suv).x;
        if (sd > 0.99995) continue;
        float sLin = linearDepth(sd);
        float sViewZ = -sLin;
        float range = smoothstep(0.0, 1.0, uRadius / max(0.001, abs(p.z - sViewZ)));
        if (sViewZ > sp.z + uBias) occ += range;
      }
      float ao = 1.0 - (occ / float(SAMPLES)) * uIntensity;
      ao = clamp(ao, 0.5, 1.0);
      gl_FragColor = vec4(scene.rgb * ao, scene.a);
    }
  `,
};

const DOF_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uDir: { value: new THREE.Vector2(0, 1) },
    uFocus: { value: 0.52 },
    uBand: { value: 0.16 },
    uFalloff: { value: 0.27 },
    uMaxBlur: { value: 4.8 },
    uTilt: { value: 0.035 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform vec2 uDir;
    uniform float uFocus;
    uniform float uBand;
    uniform float uFalloff;
    uniform float uMaxBlur;
    uniform float uTilt;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      float dist = abs((uv.y - uFocus) + (uv.x - 0.5) * uTilt);
      float blur = smoothstep(uBand, uBand + uFalloff, dist) * uMaxBlur;
      if (blur < 0.22) {
        gl_FragColor = vec4(texture2D(tDiffuse, uv).rgb, 1.0);
        return;
      }
      vec2 stp = uDir * uTexel * blur * 1.05;
      vec3 col = texture2D(tDiffuse, uv).rgb * 0.28;
      col += texture2D(tDiffuse, uv + stp * 1.25).rgb * 0.24;
      col += texture2D(tDiffuse, uv - stp * 1.25).rgb * 0.24;
      col += texture2D(tDiffuse, uv + stp * 2.9).rgb * 0.12;
      col += texture2D(tDiffuse, uv - stp * 2.9).rgb * 0.12;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const BLOOM_COMPOSITE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tBloom: { value: null },
    uBloom: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tBloom;
    uniform float uBloom;
    varying vec2 vUv;
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      vec3 glow = texture2D(tBloom, vUv).rgb;
      vec3 col = base + max(glow, vec3(0.0)) * uBloom;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uNight: { value: 0 },
    uVignette: { value: 0.3 },
    uAspect: { value: 1.6 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uNight;
    uniform float uVignette;
    uniform float uAspect;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col = max(col, vec3(0.0));

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, mix(1.07, 1.03, uNight));

      vec2 q = vUv - 0.5;
      q.x *= uAspect / 1.6;
      float v = smoothstep(0.92, 0.34, length(q * vec2(1.0, 1.18)));
      col *= mix(1.0, 1.0 - uVignette, 1.0 - v);

      col = mix(col, col * vec3(1.035, 0.995, 0.95), (1.0 - uNight) * 0.45);
      col = mix(col, col * vec3(0.93, 0.985, 1.09), uNight * 0.55);

      col += (hash12(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * 0.016;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

const BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uDir: { value: new THREE.Vector2(1, 0) },
    uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uDir;
    uniform vec2 uTexel;
    varying vec2 vUv;

    void main() {
      vec2 stepv = uDir * uTexel * 1.65;
      vec3 c = texture2D(tDiffuse, vUv).rgb * 0.19648255;
      c += texture2D(tDiffuse, vUv + stepv * 1.0).rgb * 0.29690696;
      c += texture2D(tDiffuse, vUv - stepv * 1.0).rgb * 0.29690696;
      c += texture2D(tDiffuse, vUv + stepv * 2.2).rgb * 0.09447039;
      c += texture2D(tDiffuse, vUv - stepv * 2.2).rgb * 0.09447039;
      c += texture2D(tDiffuse, vUv + stepv * 3.6).rgb * 0.01038136;
      c += texture2D(tDiffuse, vUv - stepv * 3.6).rgb * 0.01038136;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export class PostPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.night = 0;
    this.bloomStrength = 0;

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ssaoPass = new ShaderPass(SSAO_SHADER);
    this.composer.addPass(this.ssaoPass);

    this.dofV = new ShaderPass(DOF_SHADER);
    this.dofV.uniforms.uDir.value.set(0, 1);
    this.composer.addPass(this.dofV);

    this.dofH = new ShaderPass(DOF_SHADER);
    this.dofH.uniforms.uDir.value.set(1, 0);
    this.composer.addPass(this.dofH);

    this.gradePass = new ShaderPass(GRADE_SHADER);
    this.composer.addPass(this.gradePass);
    this.finalPass = new ShaderPass(BLOOM_COMPOSITE_SHADER);
    this.composer.addPass(this.finalPass);
    this.composer.addPass(new OutputPass());

    this.glowScene = new THREE.Scene();
    this.glowScene.background = new THREE.Color(0x000000);
    this.glowRT = new THREE.WebGLRenderTarget(2, 2, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.glowA = this.glowRT.clone();
    this.glowB = this.glowRT.clone();
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(BLUR_SHADER.uniforms),
      vertexShader: BLUR_SHADER.vertexShader,
      fragmentShader: BLUR_SHADER.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.blurQuad = new FullScreenQuad(this.blurMat);
    this.depthTexture = null;
    this.bloomOn = false;
  }

  setSize(width, height, dpr) {
    const rw = Math.max(2, Math.floor(width * dpr));
    const rh = Math.max(2, Math.floor(height * dpr));
    const c = this.camera;

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    const depth = new THREE.DepthTexture(rw, rh);
    depth.type = THREE.UnsignedIntType;
    depth.minFilter = THREE.NearestFilter;
    depth.magFilter = THREE.NearestFilter;
    this.composer.renderTarget2.depthTexture = depth;
    this.composer.renderTarget2.dispose();
    this.depthTexture = depth;

    const s = this.ssaoPass.uniforms;
    s.tDepth.value = depth;
    s.uTexel.value.set(1 / rw, 1 / rh);
    s.uNear.value = c.near;
    s.uFar.value = c.far;
    s.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(c.fov * 0.5));
    s.uAspect.value = rw / rh;
    s.uProj.value.copy(c.projectionMatrix);

    for (const p of [this.dofV, this.dofH]) {
      p.uniforms.uTexel.value.set(1 / rw, 1 / rh);
      p.uniforms.uMaxBlur.value = 4.9 * (rh / 900);
      p.uniforms.uFocus.value = 0.525;
      p.uniforms.uBand.value = 0.155;
      p.uniforms.uFalloff.value = 0.27;
      p.uniforms.uTilt.value = 0.03;
    }

    this.gradePass.uniforms.uAspect.value = rw / rh;

    const gw = Math.max(2, Math.floor(rw * 0.5));
    const gh = Math.max(2, Math.floor(rh * 0.5));
    this.glowRT.setSize(gw, gh);
    this.glowA.setSize(gw, gh);
    this.glowB.setSize(gw, gh);
    this.blurMat.uniforms.uTexel.value.set(1 / gw, 1 / gh);
  }

  update(camera, time, night, bloomStrength) {
    this.night = night;
    this.bloomStrength = bloomStrength;
    const s = this.ssaoPass.uniforms;
    s.uNear.value = camera.near;
    s.uFar.value = camera.far;
    s.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    s.uProj.value.copy(camera.projectionMatrix);
    s.uIntensity.value = 0.9 + night * 0.05;
    this.gradePass.uniforms.uNight.value = night;
    this.gradePass.uniforms.uTime.value = time;
    this.finalPass.uniforms.uBloom.value = bloomStrength;
    this.finalPass.uniforms.tBloom.value = this.glowB.texture;
  }

  renderGlow(camera) {
    if (this.bloomStrength <= 0.002) {
      this.bloomOn = false;
      this.finalPass.uniforms.tBloom.value = this.glowB.texture;
      return;
    }
    this.bloomOn = true;
    const r = this.renderer;
    const prevAutoClear = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(this.glowRT);
    r.setClearColor(0x000000, 1);
    r.clear(true, false, false);
    r.render(this.glowScene, camera);

    r.setRenderTarget(this.glowA);
    this.blurMat.uniforms.tDiffuse.value = this.glowRT.texture;
    this.blurMat.uniforms.uDir.value.set(1, 0);
    this.blurQuad.render(r);

    r.setRenderTarget(this.glowB);
    this.blurMat.uniforms.tDiffuse.value = this.glowA.texture;
    this.blurMat.uniforms.uDir.value.set(0, 1);
    this.blurQuad.render(r);

    r.setRenderTarget(null);
    r.autoClear = prevAutoClear;
    this.finalPass.uniforms.tBloom.value = this.glowB.texture;
  }

  render(delta) {
    this.composer.render(delta);
  }
}