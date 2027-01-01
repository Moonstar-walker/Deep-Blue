(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;

  const addMat = (opts) =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      ...opts,
    });

  DL.buildBase = function (scene, S) {
    const M = DL.M, TX = DL.TX;
    const G = new T.Group();
    scene.add(G);
    const B = { group: G, lamps: [] };

    // ------------------------------------------------------ backdrop dome
    const domeMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: new T.Color('#131d3a') }, uBot: { value: new T.Color('#03050b') }, uAcc: { value: new T.Color('#2a3a66') }, uTime: { value: 0 } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uBot, uAcc; uniform float uTime;
        varying vec3 vD;
        ${DL.GLSL.noise}
        void main(){
          vec3 d = normalize(vD);
          float h = d.y * 0.5 + 0.5;
          vec3 c = mix(uBot, uTop, smoothstep(0.18, 0.95, h));
          float r = length(d.xz);
          c += uAcc * exp(-r * r * 4.5) * smoothstep(-0.55, 0.25, d.y) * 0.85;
          float n = fbm(d.xy * 2.4 + vec2(uTime * 0.006, 0.0));
          c *= 0.88 + 0.24 * n;
          float grain = hash21(gl_FragCoord.xy * 0.7 + 3.1) - 0.5;
          c += grain * 0.012;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new T.Mesh(new T.SphereGeometry(230, 32, 20), domeMat);
    dome.renderOrder = -20;
    G.add(dome);
    B.domeMat = domeMat;

    // ------------------------------------------------------ plinth
    const half = 23, thick = 3.4;
    const shape = DL.roundRect(half * 2 - 0.7, half * 2 - 0.7, 0.6);
    const plinthGeo = new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.36, bevelSize: 0.36, bevelSegments: 4, curveSegments: 8 });
    plinthGeo.rotateX(-Math.PI / 2);
    plinthGeo.computeBoundingBox();
    const bb = plinthGeo.boundingBox;
    const scx = (half * 2) / (bb.max.x - bb.min.x);
    plinthGeo.scale(scx, 1, scx);
    plinthGeo.computeBoundingBox();
    const b2 = plinthGeo.boundingBox;
    plinthGeo.translate(0, -b2.max.y, 0);
    const plinth = new T.Mesh(plinthGeo, M.walnut);
    G.add(plinth);
    const bottomY = plinthGeo.boundingBox.min.y;

    // velvet pad
    const pad = new T.Mesh(new T.BoxGeometry(half * 2 - 1.4, 0.42, half * 2 - 1.4), DL.std({ color: 0x121116, rough: 1, env: 0.05 }));
    pad.position.y = bottomY - 0.2;
    G.add(pad);

    // brass corner brackets
    const br = M.brassOld;
    const vH = 3.15, vW = 3.5;
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const [sx, sz] of corners) {
      const cap = new T.Mesh(new T.BoxGeometry(vW + 0.1, 0.09, vW + 0.1), M.brassOld);
      cap.position.set(sx * (half - vW / 2 + 0.06), 0.045, sz * (half - vW / 2 + 0.06));
      G.add(cap);
      const px = new T.Mesh(new T.BoxGeometry(0.08, vH, vW), br);
      px.position.set(sx * (half + 0.03), -vH / 2 + 0.04, sz * (half - vW / 2));
      G.add(px);
      const pz = new T.Mesh(new T.BoxGeometry(vW, vH, 0.08), br);
      pz.position.set(sx * (half - vW / 2), -vH / 2 + 0.04, sz * (half + 0.03));
      G.add(pz);
      const screwGeo = new T.CylinderGeometry(0.11, 0.11, 0.06, 10);
      for (const dy of [-0.55, -vH + 0.6]) {
        const s1 = new T.Mesh(screwGeo, M.brassBright);
        s1.rotation.z = Math.PI / 2;
        s1.position.set(sx * (half + 0.085), dy, sz * (half - vW / 2 + 0.9));
        G.add(s1);
        const s2 = new T.Mesh(screwGeo, M.brassBright);
        s2.rotation.x = Math.PI / 2;
        s2.position.set(sx * (half - vW / 2 + 0.9), dy, sz * (half + 0.085));
        G.add(s2);
      }
    }

    // nameplate
    const npShape = DL.roundRect(12.2, 2.4, 0.16);
    const npGeo = new T.ExtrudeGeometry(npShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
    const np = new T.Mesh(npGeo, M.brassOld);
    np.position.set(0, -1.72, half + 0.02);
    G.add(np);
    const npTex = DL.texNameplate();
    const npFace = new T.Mesh(new T.PlaneGeometry(11.7, 2.14), DL.std({ map: npTex, color: 0xffffff, rough: 0.36, metal: 0.75, env: 0.9, emissive: 0x3a2a10, emissiveIntensity: 0.25, emissiveMap: npTex }));
    npFace.position.set(0, -1.72, half + 0.2);
    G.add(npFace);
    for (const [dx, dy] of [[-5.7, -0.82], [5.7, -0.82], [-5.7, 0.82], [5.7, 0.82]]) {
      const sc = new T.Mesh(new T.SphereGeometry(0.09, 10, 8), M.brassBright);
      sc.position.set(dx, -1.72 + dy, half + 0.19);
      G.add(sc);
    }

    // depth ruler at left-front corner
    const ruler = new T.Group();
    ruler.position.set(-20.75, 0, 20.75);
    ruler.rotation.y = Math.PI / 4;
    G.add(ruler);
    const foot = new T.Mesh(new T.BoxGeometry(1.5, 0.1, 1.0), M.brassOld);
    foot.position.y = 0.05;
    ruler.add(foot);
    const post = new T.Mesh(new T.BoxGeometry(0.56, 14.2, 0.2), M.brassOld);
    post.position.y = 7.15;
    ruler.add(post);
    const face = new T.Mesh(new T.PlaneGeometry(0.54, 14.2), DL.std({ map: DL.texRuler(), rough: 0.4, metal: 0.6, env: 0.8, emissive: 0x2a1c08, emissiveIntensity: 0.3 }));
    face.position.set(0, 7.15, 0.102);
    ruler.add(face);
    const fin = new T.Mesh(new T.SphereGeometry(0.24, 14, 10), M.brassBright);
    fin.position.y = 14.42;
    ruler.add(fin);
    const mkPtr = (y, l) => {
      const p = new T.Mesh(new T.BoxGeometry(0.1, 0.08, l), M.brassBright);
      p.position.set(0, y, 0.1 + l / 2);
      ruler.add(p);
      return p;
    };
    mkPtr(13.95, 0.34);
    const pin = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), M.brassBright);
    pin.position.set(0, 13.95, 0.56);
    ruler.add(pin);
    B.rulerPtrY = 13.95;

    // ------------------------------------------------------ water inner walls
    const waterUniforms = {
      uTime: { value: 0 },
      uTop: { value: new T.Color('#6a4a8e') },
      uMid: { value: new T.Color('#243070') },
      uBot: { value: new T.Color('#060c1e') },
      uGlow: { value: new T.Color('#f2a65a') },
      uGlowAmt: { value: 1.0 },
    };
    const backMat = new T.ShaderMaterial({
      side: T.FrontSide,
      depthWrite: false,
      uniforms: waterUniforms,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uGlowAmt; uniform vec3 uTop, uMid, uBot, uGlow;
        varying vec3 vW;
        ${DL.GLSL.noise}
        void main(){
          float y = clamp(vW.y / 30.0, 0.0, 1.0);
          vec3 c = mix(uBot, uMid, smoothstep(0.0, 0.6, y));
          c = mix(c, uTop, smoothstep(0.5, 1.0, y));
          float n = fbm(vW.xz * 0.055 + vec2(uTime * 0.013, vW.y * 0.06));
          float n2 = fbm(vW.xz * 0.16 - vec2(vW.y * 0.05, uTime * 0.02) + 7.3);
          c *= 0.82 + 0.3 * n2;
          c += uGlow * (n - 0.45) * 0.12 * uGlowAmt * (0.4 + y);
          float pool = exp(-(vW.x * vW.x + vW.z * vW.z) / 160.0) * (0.3 + 0.7 * y * y);
          c += uGlow * pool * 0.55 * uGlowAmt;
          float ang = atan(vW.x, vW.z);
          float rays = pow(0.5 + 0.5 * sin(ang * 16.0 + n * 3.0 + uTime * 0.08), 6.0);
          c += uGlow * rays * smoothstep(0.2, 1.0, y) * 0.07 * uGlowAmt;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const wg = new T.PlaneGeometry(38, 30);
    const wpos = [
      [-18.97, 15, 0, Math.PI / 2], [18.97, 15, 0, -Math.PI / 2],
      [0, 15, -18.97, 0], [0, 15, 18.97, Math.PI],
    ];
    for (const [x, y, z, ry] of wpos) {
      const w = new T.Mesh(wg, backMat);
      w.position.set(x, y, z);
      w.rotation.y = ry;
      w.renderOrder = -10;
      G.add(w);
    }
    const wfloor = new T.Mesh(new T.PlaneGeometry(38, 38), DL.std({ color: 0x0a1020, rough: 1, env: 0.05 }));
    wfloor.rotation.x = -Math.PI / 2;
    wfloor.position.y = 0.02;
    G.add(wfloor);
    B.backMat = backMat;
    B.waterUniforms = waterUniforms;

    // ------------------------------------------------------ glass faces
    const glassUniforms = { uTime: { value: 0 }, uCol: { value: new T.Color('#7fc8e8') }, uCol2: { value: new T.Color('#e6f6ff') }, uW: { value: 38 }, uH: { value: 30 } };
    const glassMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: glassUniforms,
      vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uW, uH; uniform vec3 uCol, uCol2;
        varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          vec3 N = normalize(vN);
          float fres = pow(1.0 - abs(dot(N, V)), 3.0);
          float ex = min(vUv.x, 1.0 - vUv.x) * uW;
          float ey = min(vUv.y, 1.0 - vUv.y) * uH;
          float e = min(ex, ey);
          float rim = smoothstep(0.85, 0.0, e);
          float inner = smoothstep(3.0, 0.0, e) * 0.22;
          float s = fract((vUv.x * 0.035 + vUv.y * 0.02) - uTime * 0.012 + 0.3);
          float band = smoothstep(0.035, 0.0, abs(s - 0.5));
          float sweep = band * (0.3 + 0.7 * fres);
          vec3 col = mix(uCol, uCol2, fres);
          col += vec3(0.75, 0.9, 1.0) * sweep * 0.55;
          float a = 0.03 + fres * 0.14 + rim * 0.6 + inner * 0.45 + sweep * 0.07;
          gl_FragColor = vec4(col * (0.55 + rim * 0.8 + sweep), clamp(a, 0.0, 0.92));
        }`,
    });
    const gw = 38, gh = 30;
    const gp = new T.PlaneGeometry(gw, gh);
    const gpos = [
      [-19.02, 15, 0, Math.PI / 2], [19.02, 15, 0, -Math.PI / 2],
      [0, 15, -19.02, 0], [0, 15, 19.02, Math.PI],
    ];
    for (const [x, y, z, ry] of gpos) {
      const m = new T.Mesh(gp, glassMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.renderOrder = 8;
      G.add(m);
    }
    B.glassMat = glassMat;

    // static micro bubbles along glass
    {
      const n = 170;
      const im = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), new T.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.42, depthWrite: false, blending: T.AdditiveBlending }), n);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
      const rnd = DL.rng(101);
      for (let i = 0; i < n; i++) {
        const side = Math.floor(rnd() * 4);
        const t = DL.rr(rnd, -18.4, 18.4), y = DL.rr(rnd, 0.8, 28.8), off = 18.55 + rnd() * 0.3;
        if (side === 0) p.set(-off, y, t);
        else if (side === 1) p.set(off, y, t);
        else if (side === 2) p.set(t, y, -off);
        else p.set(t, y, off);
        const r = DL.rr(rnd, 0.035, 0.12);
        s.set(r, r, r);
        m4.compose(p, q, s);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
      im.renderOrder = 7;
      G.add(im);
    }

    // ------------------------------------------------------ water surface
    const surfGeo = new T.PlaneGeometry(37.9, 37.9, 64, 64);
    {
      const pos = surfGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, Math.sin(x * 0.45 + y * 0.2) * 0.06 + Math.sin(y * 0.5 - x * 0.15) * 0.05 + Math.sin(x * 0.9) * 0.025);
      }
    }
    const surfMat = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uSkyA: { value: new T.Color('#3a2c66') },
        uSkyB: { value: new T.Color('#c0788a') },
        uSun: { value: new T.Color('#ffb070') },
        uSunAmt: { value: 1.0 },
      },
      vertexShader: `varying vec3 vW; varying vec2 vUv;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uSunAmt; uniform vec3 uSkyA, uSkyB, uSun;
        varying vec3 vW; varying vec2 vUv;
        ${DL.GLSL.noise}
        float wave(vec2 p){ return fbm(p * 0.16 + vec2(uTime * 0.03, 0.0)) + 0.55 * fbm(p * 0.42 - vec2(0.0, uTime * 0.045)) + 0.25 * sin(p.x * 0.6 + p.y * 0.35 + uTime * 0.5); }
        void main(){
          vec2 p = vW.xz;
          float e = 0.25;
          float h0 = wave(p), hx = wave(p + vec2(e, 0.0)), hz = wave(p + vec2(0.0, e));
          vec3 N = normalize(vec3((h0 - hx) * 2.4, 1.0, (h0 - hz) * 2.4));
          vec3 V = normalize(cameraPosition - vW);
          vec3 R = reflect(-V, N);
          float ry = clamp(R.y, 0.0, 1.0);
          vec3 sky = mix(uSkyB, uSkyA, pow(ry, 0.55));
          vec3 L = normalize(vec3(-0.35, 0.5, -0.78));
          float dl = max(dot(R, L), 0.0);
          float gl = pow(dl, 90.0) * 2.4 + pow(dl, 10.0) * 0.4;
          float sp = step(0.975, hash21(floor(p * 7.0) + floor(uTime * 2.5))) * pow(ry, 2.0);
          vec3 col = sky;
          col += uSun * (gl * 0.55 + sp * 0.55) * uSunAmt;
          // horizon glow toward far side
          col += uSun * 0.10 * uSunAmt * smoothstep(-14.0, -19.0, p.y) * (0.6 + 0.4 * h0);
          // crest highlight
          col += uSkyB * 0.12 * (h0 - 0.6);
          float fres = 0.35 + 0.65 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
          col = mix(uSkyA * 0.5 + uSkyB * 0.15, col, fres);
          // soft edge falloff to meet glass
          vec2 ed = abs(vUv - 0.5) * 2.0;
          float edge = smoothstep(1.0, 0.96, max(ed.x, ed.y));
          col = mix(uSkyB * 0.35, col, edge);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const surf = new T.Mesh(surfGeo, surfMat);
    surf.rotation.x = -Math.PI / 2;
    surf.position.y = 30.0;
    G.add(surf);
    B.surfMat = surfMat;

    // ------------------------------------------------------ light shafts
    const shaftUniforms = { uTime: { value: 0 }, uInt: { value: 1.0 }, uCol: { value: new T.Color('#ffb878') } };
    const shaftMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: shaftUniforms,
      vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uInt; uniform vec3 uCol;
        varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        ${DL.GLSL.noise}
        void main(){
          float edge = smoothstep(0.0, 0.42, vUv.x) * smoothstep(1.0, 0.58, vUv.x);
          float vert = pow(smoothstep(0.0, 0.9, vUv.y), 1.5) * (0.35 + 0.65 * smoothstep(1.0, 0.86, vUv.y));
          float s = 0.62 + 0.38 * sin(vUv.x * 21.0 + uTime * 0.25 + sin(vUv.x * 6.0 + uTime * 0.13) * 2.2);
          s *= 0.78 + 0.22 * sin(vUv.x * 53.0 - uTime * 0.33);
          float n = fbm(vec2(vUv.x * 3.0, vUv.y * 2.0 - uTime * 0.04));
          float a = edge * vert * s * (0.65 + 0.5 * n) * uInt * 0.2;
          vec3 V = normalize(cameraPosition - vW);
          float f = abs(dot(normalize(vN), V));
          a *= 0.25 + 0.75 * smoothstep(0.0, 0.6, f);
          gl_FragColor = vec4(uCol * a * (1.2 + s), a);
        }`,
    });
    const shafts = new T.Group();
    G.add(shafts);
    const shaftDefs = [
      [-9.5, 5, 8.2, 0.3, -0.2], [-3.5, -4, 10.5, 0.2, -0.16], [3.5, 6.5, 7.0, 0.3, -0.24],
      [9.0, -3, 8.8, 0.18, -0.15], [1.0, -10, 6.2, 0.12, -0.2], [-11.5, -7, 6.5, 0.5, -0.18], [12.6, 8.5, 5.2, 0.42, -0.22],
    ];
    for (const [x, z, w, rw, rz] of shaftDefs) {
      const m = new T.Mesh(new T.PlaneGeometry(w, 31), shaftMat);
      m.position.set(x, 15.0, z);
      m.rotation.order = 'YXZ';
      m.rotation.y = rw;
      m.rotation.z = rz;
      m.renderOrder = 3;
      shafts.add(m);
    }
    B.shaftMat = shaftMat;
    B.shafts = shafts;

    // ------------------------------------------------------ surface floating lamps
    const lampGlowTex = DL.glowTex([[0, 'rgba(255,236,205,1)'], [0.22, 'rgba(255,205,140,0.62)'], [0.55, 'rgba(255,160,80,0.2)'], [1, 'rgba(255,140,60,0)']]);
    const lampCoreGeo = new T.SphereGeometry(0.2, 12, 8);
    B.addLamp = function (x, z, o = {}) {
      const g = new T.Group();
      g.position.set(x, 30.05, z);
      const coreMat = new T.MeshBasicMaterial({ color: new T.Color('#ffe2b0') });
      const core = new T.Mesh(lampCoreGeo, coreMat);
      g.add(core);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: lampGlowTex, color: 0xffb45a, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(2.4);
      g.add(halo);
      const halo2 = new T.Sprite(new T.SpriteMaterial({ map: lampGlowTex, color: 0xffe6c0, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }));
      halo2.scale.setScalar(0.9);
      g.add(halo2);
      const refl = new T.Sprite(new T.SpriteMaterial({ map: DL.streakTex(), color: 0xffb060, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
      refl.scale.set(0.7, 3.4, 1);
      refl.position.set(0, 0.06, 0);
      g.add(refl);
      const l = { g, core, coreMat, halo, halo2, refl, baseX: x, baseZ: z, ph: o.ph ?? Math.random() * 6.28, sp: o.sp ?? DL.rr(Math.random, 0.35, 0.75), amp: o.amp ?? 0.5, bright: o.bright ?? 1, born: S.t };
      B.lamps.push(l);
      G.add(g);
      return l;
    };
    const seedRnd = DL.rng(303);
    const initLamps = [[-13.2, -8.5, 0.9], [-8.0, 10.5, 0.7], [-2.5, -13.0, 0.55], [4.0, 11.5, 1.0], [11.0, -9.0, 0.85], [9.5, 3.5, 0.45], [-14.5, 4.0, 0.8], [-4.5, 4.5, 1.0]];
    for (const [x, z, b] of initLamps) B.addLamp(x, z, { ph: seedRnd() * 6.28, sp: DL.rr(seedRnd, 0.35, 0.75), amp: DL.rr(seedRnd, 0.3, 0.7), bright: b });

    // ------------------------------------------------------ floating dust
    {
      const n = 260;
      const pos = new Float32Array(n * 3), aPh = new Float32Array(n), aSp = new Float32Array(n), aSz = new Float32Array(n);
      const rnd = DL.rng(404);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = DL.rr(rnd, -21, 21);
        pos[i * 3 + 1] = DL.rr(rnd, 0, 36);
        pos[i * 3 + 2] = DL.rr(rnd, -21, 21);
        aPh[i] = rnd() * 6.28;
        aSp[i] = DL.rr(rnd, 0.3, 0.9);
        aSz[i] = DL.rr(rnd, 1.6, 4.2);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('aPh', new T.BufferAttribute(aPh, 1));
      geo.setAttribute('aSp', new T.BufferAttribute(aSp, 1));
      geo.setAttribute('aSz', new T.BufferAttribute(aSz, 1));
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uCol: { value: new T.Color('#ffd9a0') }, uOp: { value: 0.5 } },
        vertexShader: `attribute float aPh, aSp, aSz; uniform float uTime; varying float vA;
          void main(){
            vec3 p = position;
            p.y = mod(p.y + uTime * 0.22 * aSp, 36.0) + 0.5;
            p.x += sin(uTime * 0.13 * aSp + aPh) * 1.4;
            p.z += cos(uTime * 0.11 * aSp + aPh * 1.7) * 1.4;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = aSz * (220.0 / -mv.z);
            vA = smoothstep(0.0, 3.0, p.y) * smoothstep(36.0, 30.0, p.y);
          }`,
        fragmentShader: `uniform vec3 uCol; uniform float uOp; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uCol, a * a * vA * uOp); }`,
      });
      const pts = new T.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 9;
      G.add(pts);
      B.dustMat = mat;
    }

    B.update = function (dt, t) {
      domeMat.uniforms.uTime.value = t;
      waterUniforms.uTime.value = t;
      glassUniforms.uTime.value = t;
      surfMat.uniforms.uTime.value = t;
      shaftUniforms.uTime.value = t;
      B.dustMat.uniforms.uTime.value = t;
      for (const l of B.lamps) {
        const age = Math.max(0, t - l.born);
        const pop = Math.min(1, age / 0.8);
        const bob = Math.sin(t * l.sp + l.ph) * 0.07;
        const cx = Math.cos(t * 0.045 * l.sp + l.ph) * l.amp, cz = Math.sin(t * 0.04 * l.sp + l.ph * 1.3) * l.amp;
        l.g.position.set(l.baseX + cx, 30.05 + bob, l.baseZ + cz);
        const fl = 0.86 + 0.14 * Math.sin(t * 2.1 + l.ph * 3.0) + 0.05 * Math.sin(t * 7.3 + l.ph);
        const k = l.bright * fl * pop;
        l.halo.material.opacity = 0.55 * k;
        l.halo.scale.setScalar(2.0 + 0.5 * k);
        l.halo2.material.opacity = 0.8 * k;
        l.refl.material.opacity = 0.42 * k;
        l.refl.scale.set(0.6 + 0.2 * k, 2.6 + 1.4 * k, 1);
        l.coreMat.color.setRGB(1.0 * k, 0.84 * k, 0.62 * k);
      }
    };
    return B;
  };
})();
