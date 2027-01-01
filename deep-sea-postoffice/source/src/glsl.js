(function () {
  const DL = (window.DL = window.DL || {});

  // shared GLSL chunks
  DL.GLSL = {
    noise: /* glsl */ `
      float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
      float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
        for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = m * p; a *= 0.5; }
        return v;
      }
      float vnoise3(vec3 p){
        vec3 i = floor(p), f = fract(p);
        vec3 u = f * f * (3.0 - 2.0 * f);
        float n000 = hash21(i.xy + i.z * 17.13), n100 = hash21(i.xy + vec2(1.0, 0.0) + i.z * 17.13);
        float n010 = hash21(i.xy + vec2(0.0, 1.0) + i.z * 17.13), n110 = hash21(i.xy + vec2(1.0, 1.0) + i.z * 17.13);
        float n001 = hash21(i.xy + (i.z + 1.0) * 17.13), n101 = hash21(i.xy + vec2(1.0, 0.0) + (i.z + 1.0) * 17.13);
        float n011 = hash21(i.xy + vec2(0.0, 1.0) + (i.z + 1.0) * 17.13), n111 = hash21(i.xy + vec2(1.0, 1.0) + (i.z + 1.0) * 17.13);
        return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y), mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
      }
    `,
  };

  // convenience: additive billboarded quad shader factory (for shafts, glows, beams)
  DL.additiveMat = function (opts) {
    const T = THREE;
    return new T.ShaderMaterial({
      uniforms: Object.assign(
        {
          uColor: { value: new T.Color(opts.color ?? 0xffd9a0) },
          uOpacity: { value: opts.opacity ?? 1 },
          uTime: { value: 0 },
        },
        opts.uniforms || {},
      ),
      vertexShader:
        opts.vertexShader ||
        /* glsl */ `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: opts.fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: opts.blending ?? T.AdditiveBlending,
      side: opts.side ?? T.DoubleSide,
      toneMapped: false,
    });
  };
})();
