(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;

  DL.buildSea = function (scene, S, ship) {
    const M = DL.M, TX = DL.TX;
    const G = new T.Group();
    scene.add(G);
    const B = { group: G };
    const rnd = DL.rng(5150);

    // ------------------------------------------------------------ seabed
    const sandH = (x, z) => {
      let h = 0.6 + 0.3 * Math.sin(x * 0.21 + 0.7) * Math.cos(z * 0.17 + 0.3) + 0.2 * Math.sin(x * 0.43 + z * 0.31) + 0.1 * Math.sin(x * 0.9 - z * 0.7 + 1.2);
      const ds = Math.max(Math.abs(x + 0.8) / 13.2, Math.abs(z + 0.1) / 7.6);
      h = DL.lerp(0.4, h, DL.smooth(0.72, 1.06, ds));
      const de = Math.max(Math.abs(x), Math.abs(z));
      h += DL.smooth(15.0, 18.8, de) * 0.55;
      return Math.max(0.2, h);
    };
    B.sandH = sandH;
    {
      const N = 86, SX = 37.7, x0 = -SX / 2, z0 = -SX / 2;
      const P = [], U = [], C = [], idx = [];
      for (let j = 0; j <= N; j++)
        for (let i = 0; i <= N; i++) {
          const x = x0 + (i / N) * SX, z = z0 + (j / N) * SX;
          const y = sandH(x, z);
          P.push(x, y, z);
          U.push(i / N, j / N);
          const shade = 0.78 + 0.16 * Math.sin(x * 0.5 + z * 0.4) + (y - 0.5) * 0.14;
          C.push(shade, shade * 0.97, shade * 0.9);
        }
      const R = N + 1;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const a = j * R + i, b = a + 1, c = a + R, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const sandMat = DL.std({ map: DL.cloneTex(TX.sand, 5, 5), color: 0xc9c0a4, rough: 0.96, env: 0.1, vertexColors: true });
      const sand = new T.Mesh(g, sandMat);
      G.add(sand);
    }

    // ------------------------------------------------------------ scattered shells & starfish
    {
      const starShape = new T.Shape();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? 0.11 : 0.3, a = (i / 10) * 6.283;
        if (i === 0) starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      starShape.closePath();
      const sg = new T.ExtrudeGeometry(starShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
      sg.rotateX(-Math.PI / 2);
      const sCols = [0xd9703c, 0xc9536a, 0xe0a04a, 0x9a5ab0];
      const spots = [[4.5, 9.5], [-6.5, 8.2], [9.5, 6.5], [-1.5, 11.5], [14.5, 4.2], [-10.5, 11.0], [2.2, 14.0], [12.8, -5.5], [-3.2, -8.2], [15.2, -8.8], [-15.2, 5.5], [6.8, 4.6]];
      spots.forEach(([x, z], i) => {
        const m = new T.Mesh(sg, DL.std({ color: sCols[i % 4], rough: 0.8, env: 0.15 }));
        m.position.set(x, sandH(x, z) + 0.01, z);
        m.rotation.y = rnd() * 6;
        m.scale.setScalar(0.8 + rnd() * 0.8);
        G.add(m);
      });
      // shells
      const shellGeo = new T.SphereGeometry(0.16, 12, 8, 0, 6.283, 0, Math.PI * 0.5);
      shellGeo.scale(1, 0.42, 1.25);
      for (let i = 0; i < 26; i++) {
        const x = DL.rr(rnd, -17, 17), z = DL.rr(rnd, -16, 17);
        if (Math.abs(x + 1) < 12 && Math.abs(z) < 6) continue;
        const m = new T.Mesh(shellGeo, DL.std({ color: [0xe8dcc6, 0xf0c8c4, 0xd9d2c0][i % 3], rough: 0.5, env: 0.4 }));
        m.position.set(x, sandH(x, z) + 0.02, z);
        m.rotation.set(DL.rr(rnd, -0.3, 0.3), rnd() * 6, DL.rr(rnd, -0.3, 0.3));
        m.scale.setScalar(DL.rr(rnd, 0.5, 1.1));
        G.add(m);
      }
    }

    // ------------------------------------------------------------ rocks + corals + sponges + fans
    const rockMat = DL.std({ color: 0x4c5560, rough: 0.92, env: 0.15, flat: true });
    const rockMat2 = DL.std({ color: 0x3d4650, rough: 0.95, env: 0.12, flat: true });
    const mkRock = (x, z, r, col2) => {
      const g = new T.IcosahedronGeometry(r, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + (Math.sin(p.getX(i) * 3.1 + i) * 0.5 + Math.sin(p.getZ(i) * 4.3 + i * 2.0) * 0.5) * 0.16;
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      const m = new T.Mesh(g, col2 ? rockMat2 : rockMat);
      m.position.set(x, sandH(x, z) + r * 0.28, z);
      m.rotation.y = rnd() * 6;
      G.add(m);
      return m;
    };
    const rockSpots = [[-13.6, 10.2, 1.9], [-11.4, 12.4, 1.1], [8.4, 11.8, 2.1], [10.6, 10.4, 1.2], [13.0, 9.6, 1.5], [-15.8, -5.5, 2.2], [-14.2, 13.6, 0.9], [5.6, 14.6, 1.4], [-5.6, 13.4, 1.0], [15.6, -6.0, 1.7], [14.2, 15.2, 1.3], [-16.6, 8.0, 1.1], [1.0, -13.5, 1.8], [-6.5, -14.0, 1.3], [8.0, -12.6, 1.2], [-17.2, 15.5, 1.4], [17.4, 9.5, 1.0], [-2.0, 16.5, 1.2]];
    rockSpots.forEach(([x, z, r], i) => mkRock(x, z, r, i % 2 === 0));

    // branch coral builder
    const branchCoral = (x, z, scale, col) => {
      const g = DL.grp(G, x, sandH(x, z) - 0.05, z);
      const mat = DL.std({ color: col, rough: 0.75, env: 0.2, emissive: col, emissiveIntensity: 0.08 });
      const grow = (px, py, pz, len, rad, ang, tilt, depth) => {
        const c = DL.G(g, new T.CylinderGeometry(rad * 0.62, rad, len, 6), mat, px + Math.cos(ang) * Math.sin(tilt) * len * 0.5, py + Math.cos(tilt) * len * 0.5, pz + Math.sin(ang) * Math.sin(tilt) * len * 0.5);
        c.rotation.order = 'YXZ';
        c.rotation.y = -ang;
        c.rotation.z = tilt;
        const nx = px + Math.cos(ang) * Math.sin(tilt) * len, ny = py + Math.cos(tilt) * len, nz = pz + Math.sin(ang) * Math.sin(tilt) * len;
        if (depth > 0) {
          const nb = 2 + (rnd() < 0.4 ? 1 : 0);
          for (let i = 0; i < nb; i++) grow(nx, ny, nz, len * DL.rr(rnd, 0.62, 0.8), rad * 0.68, ang + DL.rr(rnd, -1.0, 1.0), tilt + DL.rr(rnd, 0.25, 0.65), depth - 1);
        } else {
          DL.G(g, new T.SphereGeometry(rad * 0.7, 6, 5), mat, nx, ny, nz);
        }
      };
      for (let i = 0; i < 3; i++) grow(0, 0, 0, 0.9 * scale, 0.12 * scale, (i / 3) * 6.28 + rnd(), DL.rr(rnd, 0.2, 0.55), 2);
      return g;
    };
    B.corals = [];
    const coralSpots = [
      [-14.0, 8.0, 1.2, 0xe0708a], [-12.2, 11.2, 0.9, 0xf0a050], [7.4, 12.6, 1.2, 0xd85a6a], [9.8, 8.6, 1.0, 0xf2b060],
      [12.0, 12.0, 1.1, 0xb06ad0], [-15.5, 12.0, 0.85, 0xe88aa0], [4.2, 13.6, 0.8, 0xf0a050], [-4.8, 11.0, 1.0, 0xd85a6a],
      [14.6, -4.6, 1.3, 0xe0708a], [-16.2, -2.2, 1.0, 0xf0a050], [1.8, -11.6, 1.1, 0xb06ad0], [-8.2, -11.8, 1.0, 0xe88aa0],
    ];
    coralSpots.forEach(([x, z, s, c]) => {
      branchCoral(x, z, s, c);
      mkRock(x + 0.5, z + 0.3, 0.55 + s * 0.3, rnd() < 0.5);
    });
    // brain corals
    const brainMat = DL.std({ color: 0xd9a05a, rough: 0.7, env: 0.2, flat: true });
    [[-9.2, 10.2, 0.8], [6.2, 9.6, 0.95], [-2.6, 13.0, 0.6], [11.6, 13.4, 0.7], [-13.4, 5.8, 0.6]].forEach(([x, z, r]) => {
      const g = new T.IcosahedronGeometry(r, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + 0.09 * Math.sin(p.getX(i) * 14 + p.getZ(i) * 11) + 0.05 * Math.sin(p.getY(i) * 17);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.62, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      const m = new T.Mesh(g, DL.std({ color: [0xd9854a, 0xb86a8a, 0xc9a05a][Math.floor(rnd() * 3)], rough: 0.72, env: 0.2, flat: true }));
      m.position.set(x, sandH(x, z) + r * 0.2, z);
      G.add(m);
      B.corals.push({ m, ph: rnd() * 6 });
    });

    // tube sponges
    const spongeCols = [0x9a5ac0, 0xe09a4a, 0xd86a6a];
    const spongeSpots = [[-10.8, 9.0, 1.0], [8.0, 10.4, 0.9], [13.2, 11.2, 1.1], [-15.0, 6.8, 0.8], [2.6, 12.4, 0.7], [11.8, -7.4, 0.9]];
    spongeSpots.forEach(([x, z, s], k) => {
      const g = DL.grp(G, x, sandH(x, z) - 0.05, z);
      const col = spongeCols[k % 3];
      const mat = DL.std({ color: col, rough: 0.8, env: 0.15 });
      const dark = DL.std({ color: 0x1a1420, rough: 0.9, env: 0.05 });
      for (let i = 0; i < 5; i++) {
        const h = DL.rr(rnd, 0.5, 1.3) * s, r = DL.rr(rnd, 0.1, 0.17) * s;
        const ox = DL.rr(rnd, -0.25, 0.25) * s, oz = DL.rr(rnd, -0.25, 0.25) * s;
        const t = DL.G(g, new T.CylinderGeometry(r, r * 0.7, h, 10, 1, true), mat, ox, h * 0.5, oz);
        t.rotation.set(DL.rr(rnd, -0.15, 0.15), 0, DL.rr(rnd, -0.15, 0.15));
        DL.G(g, new T.CircleGeometry(r * 0.85, 10), dark, ox, h * 0.97, oz).rotation.x = -Math.PI / 2;
      }
    });

    // sea fans (gorgonian)
    const fanTex = DL.tex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(232,120,150,0.95)';
      g.lineCap = 'round';
      const rec = (x, y, a, len, wd, d) => {
        if (d <= 0) return;
        const nx = x + Math.cos(a) * len, ny = y - Math.sin(a) * len;
        g.lineWidth = wd;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        rec(nx, ny, a - DL.rr(rnd, 0.25, 0.55), len * 0.78, wd * 0.72, d - 1);
        rec(nx, ny, a + DL.rr(rnd, 0.25, 0.55), len * 0.78, wd * 0.72, d - 1);
      };
      rec(128, 250, Math.PI / 2, 62, 11, 6);
    });
    const fanMat = new T.MeshBasicMaterial({ map: fanTex, transparent: true, alphaTest: 0.25, side: T.DoubleSide, color: 0xffffff });
    [[-13.2, 9.0, 1.5, 0.5], [6.6, 11.6, 1.3, 1.9], [12.6, 10.2, 1.6, 2.6], [-15.2, 11.4, 1.1, 0.9], [11.0, -8.4, 1.4, 2.2], [-8.6, -11.2, 1.3, 0.3]].forEach(([x, z, s, ry], i) => {
      const m = new T.Mesh(new T.PlaneGeometry(s, s), fanMat);
      m.position.set(x, sandH(x, z) + s * 0.46, z);
      m.rotation.y = ry;
      G.add(m);
      B.corals.push({ m, ph: i * 1.7, fan: true });
    });

    // sea anemones on sand
    const anemCols = [0xff8fa3, 0xf0b860, 0xc98aff];
    [[-8.2, 9.4, 0.8], [5.0, 14.4, 0.7], [10.2, 11.2, 0.9], [-14.4, 7.4, 0.7], [13.6, 8.0, 0.8]].forEach(([x, z, s], k) => {
      const g = DL.grp(G, x, sandH(x, z), z);
      const col = anemCols[k % 3];
      const mat = DL.std({ color: col, rough: 0.6, env: 0.3, emissive: col, emissiveIntensity: 0.18 });
      DL.G(g, new T.CylinderGeometry(0.2 * s, 0.26 * s, 0.22 * s, 12), DL.std({ color: 0x8a6a6a, rough: 0.8, env: 0.1 }), 0, 0.11 * s, 0);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.28 + k;
        const t = DL.G(g, new T.ConeGeometry(0.04 * s, 0.5 * s, 5), mat, Math.cos(a) * 0.13 * s, 0.42 * s, Math.sin(a) * 0.13 * s);
        t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      }
      B.corals.push({ m: g, ph: k * 1.3, seaAnemone: true });
    });

    // ------------------------------------------------------------ kelp forest (instanced blades, GLSL sway)
    {
      const blade = new T.PlaneGeometry(1, 1, 1, 8);
      blade.translate(0, 0.5, 0);
      const kelpMat = new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: false,
        alphaTest: 0.35,
        uniforms: { uTime: { value: 0 }, uMap: { value: TX.kelp }, uCol: { value: new T.Color('#c8d48a') } },
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv; varying float vShade;
          void main(){
            vUv = uv;
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            float h = position.y;
            float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
            float amp = 0.5 + 0.5 * sin(ph * 3.1);
            wp.x += (sin(uTime * 0.7 + ph + h * 2.4) * 0.5 + sin(uTime * 0.37 + ph * 1.7) * 0.3) * h * h * (0.5 + amp);
            wp.z += (cos(uTime * 0.58 + ph * 1.3 + h * 1.9) * 0.4) * h * h * (0.5 + amp);
            vShade = 0.55 + 0.45 * h + 0.12 * sin(uTime * 0.9 + ph);
            vec4 mv = viewMatrix * modelMatrix * wp;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform vec3 uCol;
          varying vec2 vUv; varying float vShade;
          void main(){
            vec4 t = texture2D(uMap, vUv);
            if (t.a < 0.3) discard;
            vec3 c = t.rgb * uCol * vShade;
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      const positions = [];
      // dense forest behind the ship
      for (let i = 0; i < 150; i++) {
        const x = DL.rr(rnd, -17.5, 17.5);
        const z = DL.rr(rnd, -15.8, -7.4);
        if (x > 11 && z > -2) continue;
        positions.push([x, z, DL.rr(rnd, 2.6, 8.6), DL.rr(rnd, 0.42, 0.85), rnd() * 3.1]);
      }
      // left & right fringes + front scatter
      for (let i = 0; i < 46; i++) {
        const side = rnd() < 0.5 ? -1 : 1;
        const x = side * DL.rr(rnd, 14.2, 17.8), z = DL.rr(rnd, -6.5, 8.0);
        if (Math.abs(z + 0.3) < 2.2 && x > 10) continue;
        positions.push([x, z, DL.rr(rnd, 1.8, 5.6), DL.rr(rnd, 0.36, 0.7), rnd() * 3.1]);
      }
      for (let i = 0; i < 22; i++) {
        const x = DL.rr(rnd, -8, 9), z = DL.rr(rnd, 12.8, 17.6);
        positions.push([x, z, DL.rr(rnd, 1.4, 3.6), DL.rr(rnd, 0.32, 0.6), rnd() * 3.1]);
      }
      const im = new T.InstancedMesh(blade, kelpMat, positions.length);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), e = new T.Euler();
      positions.forEach(([x, z, h, w, ry], i) => {
        p.set(x, sandH(x, z) - 0.15, z);
        e.set(0, ry, DL.rr(rnd, -0.08, 0.08));
        q.setFromEuler(e);
        s.set(w, h, w);
        m4.compose(p, q, s);
        im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
      G.add(im);
      B.kelpMat = kelpMat;
    }

    // ------------------------------------------------------------ sea pen meadow (instanced feathers)
    {
      const penTex = DL.tex(64, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.strokeStyle = 'rgba(240,236,214,0.95)';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(32, 254);
        g.lineTo(32, 40);
        g.stroke();
        g.lineWidth = 2.2;
        g.strokeStyle = 'rgba(244,240,220,0.8)';
        for (let y = 230; y > 20; y -= 9) {
          const l = 26 * Math.sin(((y - 10) / 230) * Math.PI) * (0.7 + 0.3 * Math.sin(y * 0.2));
          g.beginPath();
          g.moveTo(32, y);
          g.quadraticCurveTo(32 + l * 0.6, y - 8, 32 + l, y - 20);
          g.moveTo(32, y);
          g.quadraticCurveTo(32 - l * 0.6, y - 8, 32 - l, y - 20);
          g.stroke();
        }
      });
      const blade = new T.PlaneGeometry(1, 1, 1, 5);
      blade.translate(0, 0.5, 0);
      const penMat = new T.ShaderMaterial({
        side: T.DoubleSide,
        alphaTest: 0.25,
        uniforms: { uTime: { value: 0 }, uMap: { value: penTex } },
        vertexShader: /* glsl */ `
          uniform float uTime; varying vec2 vUv;
          void main(){
            vUv = uv;
            vec4 wp = instanceMatrix * vec4(position, 1.0);
            float h = position.y;
            float ph = instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.5;
            wp.x += sin(uTime * 1.1 + ph + h * 3.0) * 0.16 * h;
            wp.z += cos(uTime * 0.9 + ph * 1.2 + h * 2.2) * 0.12 * h;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * wp;
          }`,
        fragmentShader: `uniform sampler2D uMap; varying vec2 vUv;
          void main(){ vec4 t = texture2D(uMap, vUv); if(t.a < 0.2) discard; gl_FragColor = vec4(t.rgb * (0.7 + 0.3 * vUv.y), 1.0); }`,
      });
      const pts = [];
      for (let i = 0; i < 90; i++) {
        const x = DL.rr(rnd, 3.5, 14.0), z = DL.rr(rnd, 7.6, 15.8);
        if (x > 10.6 && z < 2.2) continue;
        pts.push([x, z, DL.rr(rnd, 0.5, 1.15), DL.rr(rnd, 0.2, 0.36)]);
      }
      for (let i = 0; i < 40; i++) pts.push([DL.rr(rnd, -16.2, -11.5), DL.rr(rnd, 4.5, 13.5), DL.rr(rnd, 0.45, 1.0), DL.rr(rnd, 0.2, 0.34)]);
      const im = new T.InstancedMesh(blade, penMat, pts.length);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), e = new T.Euler();
      pts.forEach(([x, z, h, w], i) => {
        p.set(x, sandH(x, z) - 0.05, z);
        e.set(0, rnd() * 6.28, DL.rr(rnd, -0.1, 0.1));
        q.setFromEuler(e);
        s.set(w, h, w);
        m4.compose(p, q, s);
        im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
      G.add(im);
      B.penMat = penMat;
    }

    // ------------------------------------------------------------ grass tufts
    {
      const blade = new T.PlaneGeometry(1, 1, 1, 3);
      blade.translate(0, 0.5, 0);
      const mat = new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `uniform float uTime; varying float vH;
          void main(){ vH = position.y; vec4 wp = instanceMatrix * vec4(position, 1.0);
            float ph = instanceMatrix[3].x * 0.8 + instanceMatrix[3].z * 0.7;
            wp.x += sin(uTime * 1.4 + ph + position.y * 2.0) * 0.1 * position.y; wp.z += cos(uTime * 1.1 + ph) * 0.08 * position.y;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * wp; }`,
        fragmentShader: `varying float vH; void main(){ gl_FragColor = vec4(mix(vec3(0.16,0.30,0.18), vec3(0.42,0.58,0.32), vH), 1.0); }`,
      });
      const pts = [];
      for (let i = 0; i < 260; i++) {
        const x = DL.rr(rnd, -17.5, 17.5), z = DL.rr(rnd, -17.5, 17.5);
        if (Math.abs(x + 0.8) < 12.8 && Math.abs(z + 0.1) < 6.8) continue;
        if (x > 10.8 && x < 18.2 && Math.abs(z + 0.3) < 1.8) continue;
        pts.push([x, z]);
      }
      const im = new T.InstancedMesh(blade, mat, pts.length * 3);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), e = new T.Euler();
      let k = 0;
      for (const [x, z] of pts) {
        for (let j = 0; j < 3; j++) {
          p.set(x + DL.rr(rnd, -0.08, 0.08), sandH(x, z) - 0.03, z + DL.rr(rnd, -0.08, 0.08));
          e.set(DL.rr(rnd, -0.2, 0.2), rnd() * 3.14, DL.rr(rnd, -0.2, 0.2));
          q.setFromEuler(e);
          s.set(DL.rr(rnd, 0.25, 0.5), DL.rr(rnd, 0.24, 0.62), 1);
          m4.compose(p, q, s);
          im.setMatrixAt(k++, m4);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      G.add(im);
      B.grassMat = mat;
    }

    // ------------------------------------------------------------ barnacles on the hull
    if (ship && ship.hullPt) {
      const pts = [];
      const tryAdd = (x, th) => {
        const p = ship.hullPt(x, th);
        if (p[2] > 4.45 && x > -5.45) return;
        if (p[1] > 5.2 || p[1] < 0.8) return;
        pts.push(p);
      };
      for (let i = 0; i < 70; i++) {
        const x = DL.rr(rnd, -11.5, 5.0);
        const side = rnd() < 0.72 ? 1 : -1;
        const th = DL.rr(rnd, 0.55, 1.0);
        tryAdd(x, side > 0 ? th : Math.PI - th);
      }
      const im = new T.InstancedMesh(new T.ConeGeometry(0.075, 0.11, 7), DL.std({ color: 0xcfc8b4, rough: 0.85, env: 0.1, flat: true }), pts.length);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
      const up = new T.Vector3(0, 1, 0), dir = new T.Vector3();
      pts.forEach((pt, i) => {
        p.set(pt[0], pt[1], pt[2]);
        dir.set(rnd() - 0.5, rnd() * 0.4, pt[2] > 0 ? 1 : -1).normalize();
        q.setFromUnitVectors(up, dir);
        const sc = DL.rr(rnd, 0.6, 1.6);
        s.set(sc, sc, sc);
        m4.compose(p, q, s);
        im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
      G.add(im);
    }

    // ------------------------------------------------------------ fish schools
    const mkFish = (bodyCol, eyeCol, emissive = 0x000000, emInt = 0) => {
      const g = new T.Group();
      const mat = DL.std({ color: bodyCol, rough: 0.35, metal: 0.65, env: 0.8, emissive, emissiveIntensity: emInt });
      const b = new T.Mesh(new T.SphereGeometry(0.08, 8, 6), mat);
      b.scale.set(2.1, 0.78, 0.42);
      g.add(b);
      const tl = new T.Mesh(new T.ConeGeometry(0.07, 0.13, 4), mat);
      tl.rotation.z = Math.PI / 2;
      tl.scale.set(1.2, 1, 0.3);
      tl.position.x = -0.2;
      g.add(tl);
      const eyeM = new T.MeshBasicMaterial({ color: eyeCol });
      for (const s of [-1, 1]) {
        const e = new T.Mesh(new T.SphereGeometry(0.018, 6, 5), eyeM);
        e.position.set(0.11, 0.018, s * 0.032);
        g.add(e);
      }
      return g;
    };
    // golden-eye schools (2)
    B.schools = [];
    const schoolDefs = [
      { n: 16, R: 7.6, w: 0.16, cx: -2.5, cy: 12.6, cz: 4.2, tz: 0.72, ph: 0.3, col: 0xd98a4a },
      { n: 14, R: 6.2, w: -0.21, cx: 6.0, cy: 8.6, cz: -1.0, tz: 0.8, ph: 2.1, col: 0xe0a050 },
    ];
    schoolDefs.forEach((sd) => {
      const mem = [];
      for (let i = 0; i < sd.n; i++) {
        const f = mkFish(sd.col, 0xffd04a, 0x3a1c04, 0.4);
        f.scale.setScalar(DL.rr(rnd, 1.2, 1.9));
        G.add(f);
        mem.push({ f, ox: DL.rr(rnd, -1.6, 1.6), oy: DL.rr(rnd, -0.55, 0.55), oz: DL.rr(rnd, -1.3, 1.3), ph: rnd() * 6.28, sp: DL.rr(rnd, 2.6, 4.2) });
      }
      B.schools.push({ sd, mem });
    });
    // silver ribbon school
    {
      const mem = [];
      for (let i = 0; i < 15; i++) {
        const f = mkFish(0xcfe0ea, 0xffffff, 0x7fa8c8, 0.35);
        f.scale.setScalar(DL.rr(rnd, 0.9, 1.3));
        G.add(f);
        mem.push({ f, i });
      }
      B.ribbon = { mem, cx: 0, cy: 11.2, cz: 5.6 };
    }

    // ------------------------------------------------------------ moon jellies
    B.jellies = [];
    {
      const defs = [[10.5, 17.4, -3.4, 1.0], [-13.2, 19.2, -2.0, 1.25], [6.2, 21.6, 5.4, 0.9], [-8.0, 14.2, 7.4, 1.1], [13.6, 12.6, 1.6, 0.85], [-15.2, 11.4, 4.2, 0.95], [1.2, 19.8, 9.6, 0.8]];
      defs.forEach(([x, y, z, s], k) => {
        const g = DL.grp(G, x, y, z);
        const bellMat = new T.MeshPhysicalMaterial({ color: 0xcfe0ff, roughness: 0.22, transparent: true, opacity: 0.36, emissive: 0x7fa8ff, emissiveIntensity: 0.3, side: T.DoubleSide, clearcoat: 1, depthWrite: false, envMapIntensity: 1.2 });
        const bell = DL.G(g, new T.SphereGeometry(0.55 * s, 22, 12, 0, 6.283, 0, Math.PI * 0.56), bellMat, 0, 0, 0);
        bell.scale.set(1, 0.82, 1);
        const inner = DL.G(g, new T.SphereGeometry(0.2 * s, 12, 8), new T.MeshBasicMaterial({ color: 0xffc8dc, transparent: true, opacity: 0.55 }), 0, 0.08 * s, 0);
        inner.scale.set(1, 0.7, 1);
        const tMat = new T.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
        const tents = [];
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * 6.283 + k;
          const pts = [];
          for (let j = 0; j <= 5; j++) {
            const t = j / 5;
            pts.push(new T.Vector3(Math.cos(a) * 0.16 * s * (1 + t * 0.6) + Math.sin(t * 4 + i) * 0.05, -0.28 * s - t * (0.9 + (i % 2) * 0.35) * s, Math.sin(a) * 0.16 * s * (1 + t * 0.6)));
          }
          const tg = DL.G(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 12, 0.016 * s, 5), tMat, 0, 0, 0);
          tents.push(tg);
        }
        const glow = DL.billboard(g, DL.glowTex([[0, 'rgba(190,220,255,0.8)'], [0.4, 'rgba(120,170,255,0.3)'], [1, 'rgba(90,140,255,0)']]), 0x9fc4ff, 2.6 * s, 0, 0.05, 0, { opacity: 0.4 });
        B.jellies.push({ g, bell, bellMat, tents, glow, x, y, z, s, ph: k * 1.9, inner });
      });
    }

    // ------------------------------------------------------------ ctenophores (comb jellies)
    B.cteno = [];
    {
      const combTex = DL.tex(128, 128, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        for (let i = 0; i < 10; i++) {
          const x = (i / 10) * w + 4;
          const gr = g.createLinearGradient(x - 5, 0, x + 5, 0);
          gr.addColorStop(0, 'rgba(120,255,220,0)');
          gr.addColorStop(0.35, 'rgba(110,255,230,0.8)');
          gr.addColorStop(0.5, 'rgba(255,160,240,0.95)');
          gr.addColorStop(0.65, 'rgba(140,190,255,0.8)');
          gr.addColorStop(1, 'rgba(120,200,255,0)');
          g.fillStyle = gr;
          g.fillRect(x - 5, 0, 10, h);
        }
        g.globalCompositeOperation = 'destination-in';
        const vg = g.createLinearGradient(0, 0, 0, h);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(0.25, 'rgba(0,0,0,1)');
        vg.addColorStop(0.75, 'rgba(0,0,0,1)');
        vg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = vg;
        g.fillRect(0, 0, w, h);
      });
      [[-4.2, 16.4, 3.2, 0.75], [9.0, 19.0, 6.4, 0.6], [-11.5, 15.0, -0.5, 0.68], [4.4, 13.0, 9.8, 0.5]].forEach(([x, y, z, s], k) => {
        const mat = new T.MeshBasicMaterial({ map: combTex, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, color: 0xffffff });
        const m = new T.Mesh(new T.SphereGeometry(0.42 * s, 18, 12), mat);
        m.scale.set(1, 1.3, 1);
        m.position.set(x, y, z);
        G.add(m);
        B.cteno.push({ m, mat, x, y, z, ph: k * 2.2 });
      });
    }

    // ------------------------------------------------------------ sea snow
    {
      const n = 700;
      const P = new Float32Array(n * 3), A = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        P[i * 3] = DL.rr(rnd, -19, 19);
        P[i * 3 + 1] = DL.rr(rnd, 0.5, 30);
        P[i * 3 + 2] = DL.rr(rnd, -19, 19);
        A[i * 3] = rnd() * 6.28;
        A[i * 3 + 1] = DL.rr(rnd, 0.16, 0.5);
        A[i * 3 + 2] = DL.rr(rnd, 1.4, 4.0);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(P, 3));
      geo.setAttribute('aInfo', new T.BufferAttribute(A, 3));
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uCol: { value: new T.Color('#d8e6f2') }, uOp: { value: 0.55 } },
        vertexShader: `attribute vec3 aInfo; uniform float uTime; varying float vA;
          void main(){
            vec3 p = position;
            float y = mod(p.y - uTime * aInfo.y, 30.0) + 0.4;
            p.y = y;
            p.x += sin(uTime * 0.2 + aInfo.x + y * 0.4) * 1.6;
            p.z += cos(uTime * 0.17 + aInfo.x * 1.3 + y * 0.3) * 1.3;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = aInfo.z * (110.0 / -mv.z);
            vA = smoothstep(0.4, 2.0, y) * smoothstep(30.0, 27.0, y) * (0.55 + 0.45 * sin(uTime * 0.8 + aInfo.x * 4.0));
          }`,
        fragmentShader: `uniform vec3 uCol; uniform float uOp; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d); gl_FragColor = vec4(uCol, a * a * vA * uOp); }`,
      });
      const pts = new T.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 4;
      G.add(pts);
      B.snowMat = mat;
    }

    // ------------------------------------------------------------ bubbles
    {
      const ring = DL.ringTex('205,235,255', 0.22);
      const vents = [[6.4, 8.8], [-9.6, 7.2], [14.6, -3.4], [-13.8, -8.4], [2.6, 12.8], [15.4, 12.8], [-6.5, 15.5]];
      B.bubbles = [];
      for (const [vx, vz] of vents) {
        const gy = sandH(vx, vz);
        const per = 5;
        for (let i = 0; i < per; i++) {
          const sp = new T.Sprite(new T.SpriteMaterial({ map: ring, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, color: 0xd8ecff }));
          G.add(sp);
          B.bubbles.push({ sp, vx, vz, gy, t: i / per, dur: DL.rr(rnd, 6, 10), ph: rnd() * 6.28, sz: DL.rr(rnd, 0.16, 0.42) });
        }
      }
    }

    // ------------------------------------------------------------ noctiluca (glow plankton)
    {
      const n = 380;
      const P = new Float32Array(n * 3), A = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const near = rnd() < 0.62;
        P[i * 3] = DL.rr(rnd, -18, 18);
        P[i * 3 + 1] = near ? DL.rr(rnd, 0.7, 7) : DL.rr(rnd, 2, 26);
        P[i * 3 + 2] = DL.rr(rnd, -18, 18);
        A[i * 3] = rnd() * 6.28;
        A[i * 3 + 1] = DL.rr(rnd, 0.6, 2.4);
        A[i * 3 + 2] = DL.rr(rnd, 2.0, 5.5);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(P, 3));
      geo.setAttribute('aInfo', new T.BufferAttribute(A, 3));
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uGlow: { value: 1.0 }, uCol: { value: new T.Color('#58d8ff') } },
        vertexShader: `attribute vec3 aInfo; uniform float uTime; varying float vA;
          void main(){
            vec3 p = position;
            p.x += sin(uTime * 0.25 + aInfo.x) * 0.7;
            p.y += sin(uTime * 0.2 + aInfo.x * 2.0) * 0.5;
            p.z += cos(uTime * 0.22 + aInfo.x * 1.4) * 0.7;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float tw = 0.5 + 0.5 * sin(uTime * aInfo.y + aInfo.x * 3.0);
            vA = 0.25 + 0.75 * tw * tw;
            gl_PointSize = aInfo.z * (180.0 / -mv.z);
          }`,
        fragmentShader: `uniform vec3 uCol; uniform float uGlow; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uCol * (1.0 + vA), a * a * vA * uGlow); }`,
      });
      const pts = new T.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 5;
      G.add(pts);
      B.planMat = mat;
    }

    // ------------------------------------------------------------ sand-buried relics
    {
      // brass ship lamp half-buried, still faintly lit
      const lg = DL.grp(G, -3.6, sandH(-3.6, 10.4) - 0.12, 10.4, 0.7);
      lg.rotation.set(0.35, 0.7, 0.4);
      DL.G(lg, new T.CylinderGeometry(0.42, 0.46, 0.1, 14), M.brassOld, 0, 0.05, 0);
      DL.G(lg, new T.CylinderGeometry(0.32, 0.36, 0.5, 12), new T.MeshStandardMaterial({ color: 0xffdfae, emissive: 0xffa858, emissiveIntensity: 0.75, roughness: 0.4, transparent: true, opacity: 0.7 }), 0, 0.36, 0);
      DL.G(lg, new T.SphereGeometry(0.16, 10, 8), new T.MeshBasicMaterial({ color: 0xffc887 }), 0, 0.34, 0);
      DL.G(lg, new T.ConeGeometry(0.42, 0.35, 12), M.brassOld, 0, 0.78, 0);
      DL.G(lg, new T.TorusGeometry(0.42, 0.04, 6, 16), M.brassOld, 0, 0.1, 0).rotation.x = Math.PI / 2;
      DL.billboard(lg, DL.glowTex([[0, 'rgba(255,214,150,0.8)'], [0.4, 'rgba(255,170,90,0.3)'], [1, 'rgba(255,140,60,0)']]), 0xffb060, 2.4, 0, 0.42, 0, { opacity: 0.5 });
      B.sandLampGlow = lg;

      // drift bottle
      const bg = DL.grp(G, 11.6, sandH(11.6, 8.4) + 0.12, 8.4, 0.9);
      bg.rotation.set(0.1, 0.4, 1.25);
      DL.G(bg, new T.CylinderGeometry(0.12, 0.14, 0.7, 14), M.glassGreen, 0, 0, 0);
      DL.G(bg, new T.CylinderGeometry(0.055, 0.12, 0.22, 14), M.glassGreen, 0, 0.45, 0);
      DL.G(bg, new T.CylinderGeometry(0.045, 0.055, 0.1, 10), M.cork, 0, 0.6, 0);
      DL.G(bg, new T.CylinderGeometry(0.045, 0.045, 0.45, 8), M.paperOld, 0, -0.02, 0);

      // half anchor
      const ag = DL.grp(G, -12.4, sandH(-12.4, 9.2) + 0.25, 9.2, 0.8);
      ag.rotation.set(0.3, 0.5, 0.95);
      DL.G(ag, new T.CylinderGeometry(0.1, 0.08, 2.8, 8), M.iron, 0, 1.4, 0);
      DL.G(ag, new T.BoxGeometry(1.5, 0.13, 0.16), M.iron, 0, 2.42, 0);
      const arms = DL.G(ag, new T.TorusGeometry(0.95, 0.1, 8, 20, Math.PI), M.iron, 0, 0.95, 0);
      arms.rotation.z = Math.PI;
      for (const s of [-1, 1]) {
        const fl = DL.G(ag, new T.ConeGeometry(0.26, 0.55, 4), M.iron, s * 0.95, 1.14, 0);
        fl.rotation.z = s * 0.5;
        fl.scale.set(1, 1, 0.5);
      }
      DL.G(ag, new T.TorusGeometry(0.2, 0.055, 8, 16), M.brassOld, 0, 2.95, 0).rotation.y = Math.PI / 2;

      // wooden crate, half open
      const cg = DL.grp(G, 13.0, sandH(13.0, 3.4) + 0.38, 3.4, 0.5);
      cg.rotation.set(0.1, 0.5, 0.08);
      DL.G(cg, new T.BoxGeometry(1.15, 0.8, 0.9), M.teak2, 0, 0, 0);
      for (const s of [-0.4, 0.4]) {
        DL.G(cg, new T.BoxGeometry(0.1, 0.84, 0.94), M.brassOld, s, 0, 0);
        DL.G(cg, new T.BoxGeometry(0.9, 0.1, 0.94), M.brassOld, 0, 0.36, 0).rotation.y = 0;
      }
      const lid = DL.G(cg, new T.BoxGeometry(1.2, 0.08, 0.92), M.teak, 0.1, 0.52, -0.5);
      lid.rotation.set(-0.9, 0, 0.1);
      for (let i = 0; i < 5; i++) {
        const coin = DL.G(cg, new T.CylinderGeometry(0.09, 0.09, 0.03, 12), M.brassBright, DL.rr(rnd, -0.35, 0.35), 0.41, DL.rr(rnd, -0.3, 0.3));
        coin.rotation.set(DL.rr(rnd, -0.3, 0.3), rnd() * 3, DL.rr(rnd, -0.3, 0.3));
      }
      DL.G(cg, new T.TorusGeometry(0.16, 0.035, 6, 16), M.rope, 0.3, 0.45, 0.2).rotation.x = Math.PI / 2;
      DL.POS = DL.POS || {};
      DL.POS.crate = [13.0, sandH(13.0, 3.4) + 0.9, 3.4];
      DL.POS.driftBottle = [11.6, sandH(11.6, 8.4) + 0.3, 8.4];
      DL.POS.halfAnchor = [-12.4, sandH(-12.4, 9.2) + 1.2, 9.2];
      DL.POS.sandLamp = [-3.6, sandH(-3.6, 10.4) + 0.4, 10.4];
    }

    // ------------------------------------------------------------ the whale
    {
      const wg = new T.Group();
      G.add(wg);
      const wMat = DL.std({ map: TX.whale, color: 0xdfe8ee, rough: 0.5, metal: 0.05, env: 0.5 });
      const bellyMat = DL.std({ color: 0x93a6b5, rough: 0.6, env: 0.3 });
      const body = DL.G(wg, new T.SphereGeometry(1, 28, 18), wMat, 0.4, 0, 0);
      body.scale.set(7.4, 2.5, 2.75);
      const head = DL.G(wg, new T.SphereGeometry(2.1, 22, 14), wMat, 5.6, 0.1, 0);
      head.scale.set(1.35, 0.92, 1.02);
      const jaw = DL.G(wg, new T.SphereGeometry(1.6, 18, 12), bellyMat, 5.3, -0.95, 0);
      jaw.scale.set(1.55, 0.5, 0.95);
      for (let i = 0; i < 5; i++) {
        const pl = DL.G(wg, new T.BoxGeometry(4.6 - i * 0.3, 0.05, 0.07), bellyMat, 3.6 + i * 0.25, -1.42 + i * 0.24, 0);
        pl.scale.set(1, 1, 1);
      }
      for (const s of [-1, 1]) {
        DL.G(wg, new T.SphereGeometry(0.16, 10, 8), new T.MeshBasicMaterial({ color: 0xbfe8ff }), 6.75, 0.05, s * 1.72);
        const fp = DL.G(wg, new T.ConeGeometry(0.62, 3.0, 6), wMat, 2.4, -1.2, s * 2.55);
        fp.rotation.set(s * 1.15, 0, 0.75);
        fp.scale.set(1, 1, 0.25);
      }
      const dorsal = DL.G(wg, new T.ConeGeometry(0.5, 1.2, 6), wMat, -1.2, 2.5, 0);
      dorsal.scale.set(0.5, 1, 1);
      dorsal.rotation.z = -0.5;
      const tail = DL.grp(wg, -6.2, 0.2, 0);
      const stock = DL.G(tail, new T.CylinderGeometry(0.5, 0.95, 3.6, 14), wMat, -1.5, 0.1, 0);
      stock.rotation.z = -Math.PI / 2 + 0.06;
      stock.scale.set(1, 1, 1.25);
      for (const s of [-1, 1]) {
        const fg = new T.ConeGeometry(1.25, 2.9, 5);
        fg.rotateX(Math.PI / 2);
        fg.scale(1, 0.16, 1);
        const fl = DL.G(tail, fg, wMat, -3.4, 0.25, s * 1.15);
        fl.rotation.x = s * 0.5;
        fl.rotation.y = s * 0.35;
      }
      wg.visible = false;
      B.whale = { g: wg, tail, t: 0, dur: 44, active: false, x0: -39, x1: 39, z: -9.8, y: 16.8, u: 0, sung: false };
      B.startWhale = function (dur) {
        const W = B.whale;
        W.active = true;
        W.t = 0;
        W.dur = dur || 44;
        W.sung = false;
        W.g.visible = true;
      };
    }

    // ============================================================ update
    B.update = function (dt, t, S) {
      const m = S ? S.m : [1, 0, 0];
      // shaders
      B.kelpMat.uniforms.uTime.value = t;
      B.penMat.uniforms.uTime.value = t;
      B.grassMat.uniforms.uTime.value = t;
      B.snowMat.uniforms.uTime.value = t;
      B.planMat.uniforms.uTime.value = t;
      B.planMat.uniforms.uGlow.value = 0.22 + 0.42 * m[0] + 0.55 * m[1] + 1.5 * m[2];

      // corals soft sway
      for (const c of B.corals) {
        if (c.fan) {
          c.m.rotation.z = Math.sin(t * 0.8 + c.ph) * 0.07;
        } else if (c.seaAnemone) {
          c.m.rotation.z = Math.sin(t * 0.9 + c.ph) * 0.06;
          c.m.rotation.x = Math.cos(t * 0.7 + c.ph) * 0.05;
        }
      }

      // schools
      for (const sc of B.schools) {
        const sd = sc.sd;
        const a = t * sd.w + sd.ph;
        const cx = sd.cx + Math.cos(a) * sd.R, cz = sd.cz + Math.sin(a) * sd.R * sd.tz, cy = sd.cy + Math.sin(a * 2.0) * 1.1;
        const tx = -Math.sin(a) * sd.R, tz = Math.cos(a) * sd.R * sd.tz;
        const head = Math.atan2(tz, tx);
        for (const f of sc.mem) {
          const wob = t * f.sp + f.ph;
          const px = cx + f.ox * Math.cos(head) - f.oz * Math.sin(head) + Math.sin(wob) * 0.12;
          const pz = cz + f.ox * Math.sin(head) + f.oz * Math.cos(head) + Math.cos(wob * 0.8) * 0.12;
          const py = cy + f.oy + Math.sin(wob * 1.3) * 0.1;
          f.f.position.set(px, py, pz);
          f.f.rotation.y = -head + Math.sin(wob) * 0.25;
          f.f.rotation.z = Math.cos(wob * 1.3) * 0.12;
        }
      }
      // ribbon
      {
        const R = B.ribbon;
        const drift = t * 0.5;
        R.cx = ((drift + 20) % 40) - 20;
        for (const f of R.mem) {
          const x = R.cx - 4.5 + f.i * 0.62;
          const z = R.cz + Math.sin(f.i * 0.55 + t * 0.7) * 1.1;
          const y = R.cy + Math.sin(f.i * 0.8 + t * 1.0) * 0.5;
          f.f.position.set(x, y, z);
          f.f.rotation.y = 0.15 * Math.cos(f.i * 0.55 + t * 0.7);
          f.f.rotation.z = 0.25 * Math.cos(f.i * 0.8 + t * 1.0);
        }
      }
      // jellies
      const jb = 1 + (m[1] * 0.55 + m[2] * 0.2);
      for (const j of B.jellies) {
        const a = t * 0.16 + j.ph;
        j.g.position.set(j.x + Math.sin(a) * 1.4 + Math.sin(t * 0.3 + j.ph) * 0.5, j.y + Math.sin(t * 0.24 + j.ph) * 1.7 + Math.sin(t * 0.6 + j.ph) * 0.25, j.z + Math.cos(a * 0.8) * 1.3);
        const pulse = 1 + 0.13 * Math.sin(t * 1.25 + j.ph * 2.0);
        j.bell.scale.set(1 + 0.06 * Math.sin(t * 1.25 + j.ph * 2.0 + 1.2), 0.82 * pulse, 1 + 0.06 * Math.sin(t * 1.25 + j.ph * 2.0 + 1.2));
        j.g.rotation.y = t * 0.12 + j.ph;
        j.bellMat.emissiveIntensity = (0.26 + 0.1 * Math.sin(t * 1.25 + j.ph)) * jb;
        j.glow.material.opacity = 0.32 * jb * (0.8 + 0.2 * Math.sin(t * 1.25 + j.ph));
        j.glow.scale.setScalar(2.4 * j.s * (0.9 + 0.12 * Math.sin(t * 1.25 + j.ph)));
        for (let i = 0; i < j.tents.length; i++) j.tents[i].rotation.z = Math.sin(t * 0.9 + i + j.ph) * 0.16;
      }
      // ctenophores
      const cb = 0.5 + 0.35 * m[1] + 0.5 * m[2] + 0.2 * m[0];
      for (const c of B.cteno) {
        c.m.position.set(c.x + Math.sin(t * 0.18 + c.ph) * 1.5, c.y + Math.sin(t * 0.27 + c.ph) * 1.1, c.z + Math.cos(t * 0.15 + c.ph) * 1.2);
        c.m.rotation.y = t * 0.45 + c.ph;
        c.m.rotation.z = 0.25 + Math.sin(t * 0.3 + c.ph) * 0.15;
        c.mat.opacity = Math.min(1, 0.5 + cb * 0.45) * (0.8 + 0.2 * Math.sin(t * 2.1 + c.ph));
        c.mat.color.setRGB(0.8 + 0.1 * Math.sin(t * 1.7 + c.ph), 0.9, 1.0);
      }
      // bubbles
      for (const b of B.bubbles) {
        b.t += dt / b.dur;
        if (b.t > 1) b.t -= 1;
        const k = b.t;
        const y = b.gy + k * (29 - b.gy);
        b.sp.position.set(b.vx + Math.sin(t * 1.3 + b.ph + k * 9) * 0.22 * (1 + k), y, b.vz + Math.cos(t * 1.1 + b.ph + k * 7) * 0.22 * (1 + k));
        const sc = b.sz * (0.6 + k * 1.1);
        b.sp.scale.set(sc, sc, 1);
        b.sp.material.opacity = 0.5 * Math.min(1, k * 8) * (1 - k * 0.75);
      }
      // whale
      const W = B.whale;
      if (W.active) {
        W.t += dt;
        W.u = W.t / W.dur;
        if (W.u >= 1) {
          W.active = false;
          W.g.visible = false;
          W.u = 0;
        } else {
          const u = W.u;
          const x = DL.lerp(W.x0, W.x1, u);
          W.g.position.set(x, W.y + Math.sin(u * Math.PI * 2) * 0.9 + Math.sin(t * 0.4) * 0.2, W.z + Math.sin(u * Math.PI * 3) * 0.6);
          W.g.rotation.y = Math.sin(u * Math.PI * 5) * 0.05;
          W.g.rotation.z = Math.cos(u * Math.PI * 4) * 0.035;
          W.tail.rotation.z = Math.sin(t * 1.05) * 0.14 + Math.sin(t * 0.52) * 0.05;
          if (S) {
            const pass = DL.smooth(0.22, 0.42, u) * (1 - DL.smooth(0.6, 0.8, u));
            S.whalePass = pass;
          }
        }
      } else if (S) {
        S.whalePass = DL.damp(S.whalePass || 0, 0, 1.2, dt);
      }
    };
    return B;
  };
})();
