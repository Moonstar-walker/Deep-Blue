(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;

  const VERT = /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const DOWN = /* glsl */ `
    uniform sampler2D tMap;
    uniform vec2 uTexel;
    uniform float uThreshold;
    uniform float uKnee;
    varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tMap, vUv + uTexel * vec2(-1.0, -1.0)).rgb
             + texture2D(tMap, vUv + uTexel * vec2( 1.0, -1.0)).rgb
             + texture2D(tMap, vUv + uTexel * vec2(-1.0,  1.0)).rgb
             + texture2D(tMap, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
      c *= 0.25;
      if (uThreshold > 0.0) {
        float l = max(c.r, max(c.g, c.b));
        c *= smoothstep(uThreshold, uThreshold + uKnee, l);
        c = min(c, vec3(16.0));
      }
      gl_FragColor = vec4(c, 1.0);
    }
  `;

  const BLUR = /* glsl */ `
    uniform sampler2D tMap;
    uniform vec2 uDir;
    varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tMap, vUv).rgb * 0.2270270270;
      c += texture2D(tMap, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
      c += texture2D(tMap, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
      c += texture2D(tMap, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
      c += texture2D(tMap, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
      gl_FragColor = vec4(c, 1.0);
    }
  `;

  const FINAL = /* glsl */ `
    uniform sampler2D tScene;
    uniform sampler2D tBloom0;
    uniform sampler2D tBloom1;
    uniform sampler2D tBloom2;
    uniform vec2 uTexel;
    uniform float uBloom;
    uniform float uExposure;
    uniform float uSat;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    uniform float uFade;
    uniform vec3 uTint;
    uniform vec3 uLift;
    uniform vec3 uShadows;
    varying vec2 vUv;

    vec3 fit(vec3 v){
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }
    vec3 aces(vec3 c){
      const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      c = inM * (c / 0.62);
      c = fit(c);
      return clamp(outM * c, 0.0, 1.0);
    }
    vec3 toSRGB(vec3 c){
      return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
    }
    float grainNoise(vec2 p){
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5;
    }
    void main(){
      vec3 col = texture2D(tScene, vUv).rgb;
      vec3 bloom = texture2D(tBloom0, vUv).rgb * 0.5 + texture2D(tBloom1, vUv).rgb * 0.32 + texture2D(tBloom2, vUv).rgb * 0.22;
      col += bloom * uBloom;
      col *= uExposure;
      col *= uTint;
      col += uShadows * (1.0 - smoothstep(0.0, 0.35, dot(col, vec3(0.3333))));
      col += uLift;
      vec3 tm = toSRGB(aces(col));
      float l = dot(tm, vec3(0.2126, 0.7152, 0.0722));
      tm = mix(vec3(l), tm, uSat);
      vec2 q = vUv - 0.5;
      float vg = smoothstep(0.86, 0.28, length(q * vec2(1.08, 1.0)));
      tm *= mix(1.0 - uVignette, 1.0, vg);
      // subtle cool-shadow / warm-highlight split tone
      float lum = dot(tm, vec3(0.2126, 0.7152, 0.0722));
      tm += vec3(-0.010, 0.004, 0.020) * (1.0 - smoothstep(0.0, 0.45, lum)) * uVignette * 1.6;
      tm += (grainNoise(gl_FragCoord.xy + fract(uTime) * 97.0)) * uGrain;
      tm = mix(tm, vec3(0.016, 0.030, 0.058), uFade);
      gl_FragColor = vec4(max(tm, 0.0), 1.0);
    }
  `;

  DL.PostFX = class PostFX {
    constructor(renderer) {
      this.renderer = renderer;
      this.sceneRT = null;
      this.chain = [];
      this.threshold = 1.02;
      this.knee = 0.72;
      this.uniforms = {
        bloom: 0.62,
        exposure: 1.0,
        sat: 1.08,
        vignette: 0.5,
        grain: 0.022,
        fade: 0,
        tint: [1, 1, 1],
        lift: [0, 0, 0],
        shadows: [0, 0, 0],
      };
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
      this.tri = new T.Mesh(geo, null);
      this.tri.frustumCulled = false;
      this.stage = new T.Scene();
      this.stage.add(this.tri);
      this.cam = new T.Camera();
      const make = (fragmentShader, uniforms) =>
        new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
      this.down = make(DOWN, { tMap: { value: null }, uTexel: { value: new T.Vector2() }, uThreshold: { value: 0 }, uKnee: { value: 0.7 } });
      this.blur = make(BLUR, { tMap: { value: null }, uDir: { value: new T.Vector2() } });
      this.final = make(FINAL, {
        tScene: { value: null },
        tBloom0: { value: null },
        tBloom1: { value: null },
        tBloom2: { value: null },
        uTexel: { value: new T.Vector2() },
        uBloom: { value: 0.62 },
        uExposure: { value: 1 },
        uSat: { value: 1.08 },
        uVignette: { value: 0.5 },
        uGrain: { value: 0.022 },
        uTime: { value: 0 },
        uFade: { value: 0 },
        uTint: { value: new T.Vector3(1, 1, 1) },
        uLift: { value: new T.Vector3(0, 0, 0) },
        uShadows: { value: new T.Vector3(0, 0, 0) },
      });
    }

    setSize(w, h, samples = 4) {
      this.dispose();
      this.sceneRT = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: true, samples });
      let lw = Math.max(2, Math.round(w / 4));
      let lh = Math.max(2, Math.round(h / 4));
      for (let i = 0; i < 3; i++) {
        const target = () => new T.WebGLRenderTarget(lw, lh, { type: T.HalfFloatType, depthBuffer: false });
        this.chain.push({ a: target(), b: target(), w: lw, h: lh });
        lw = Math.max(2, lw >> 1);
        lh = Math.max(2, lh >> 1);
      }
    }

    dispose() {
      if (this.sceneRT) this.sceneRT.dispose();
      for (const c of this.chain) {
        c.a.dispose();
        c.b.dispose();
      }
      this.sceneRT = null;
      this.chain = [];
    }

    pass(material, target) {
      this.tri.material = material;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.stage, this.cam);
    }

    render(scene, camera, time) {
      const r = this.renderer;
      r.setRenderTarget(this.sceneRT);
      r.clear(true, true, false);
      r.render(scene, camera);
      let src = this.sceneRT;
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
      const p = this.uniforms;
      u.tScene.value = this.sceneRT.texture;
      u.tBloom0.value = this.chain[0].a.texture;
      u.tBloom1.value = this.chain[1].a.texture;
      u.tBloom2.value = this.chain[2].a.texture;
      u.uTexel.value.set(1 / this.sceneRT.width, 1 / this.sceneRT.height);
      u.uBloom.value = p.bloom;
      u.uExposure.value = p.exposure;
      u.uSat.value = p.sat;
      u.uVignette.value = p.vignette;
      u.uGrain.value = p.grain;
      u.uTime.value = time;
      u.uFade.value = p.fade;
      u.uTint.value.set(p.tint[0], p.tint[1], p.tint[2]);
      u.uLift.value.set(p.lift[0], p.lift[1], p.lift[2]);
      u.uShadows.value.set(p.shadows[0], p.shadows[1], p.shadows[2]);
      this.pass(this.final, null);
    }
  };
})();
