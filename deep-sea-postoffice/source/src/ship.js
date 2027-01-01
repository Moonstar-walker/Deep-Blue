(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;

  const loftGeo = (x0, x1, nx, m, thRange, posFn, uvFn) => {
    const cols = nx + 1, rows = m + 1;
    const P = new Float32Array(cols * rows * 3), U = new Float32Array(cols * rows * 2);
    const idx = [];
    for (let i = 0; i < cols; i++) {
      const x = DL.lerp(x0, x1, i / nx);
      const ab = thRange(x);
      for (let j = 0; j < rows; j++) {
        const th = DL.lerp(ab[0], ab[1], j / m);
        const p = posFn(x, th);
        const k = i * rows + j;
        P[k * 3] = p[0];
        P[k * 3 + 1] = p[1];
        P[k * 3 + 2] = p[2];
        const u = uvFn(x, th);
        U[k * 2] = u[0];
        U[k * 2 + 1] = u[1];
      }
    }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < m; j++) {
        const a = i * rows + j, b = a + 1, c = a + rows, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(P, 3));
    g.setAttribute('uv', new T.BufferAttribute(U, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  const archInto = (o, w, h, y0) => {
    const r = w / 2, b = y0 + h - r;
    o.moveTo(-r, y0);
    o.lineTo(r, y0);
    o.lineTo(r, b);
    o.absarc(0, b, r, 0, Math.PI, false);
    o.lineTo(-r, y0);
  };

  DL.buildShip = function (scene, S) {
    const M = DL.M, TX = DL.TX;
    const G = new T.Group();
    scene.add(G);
    const FY = 5.6;
    const B = { group: G, FY };
    const rnd = DL.rng(808);

    const teakD = M.teakHull.clone();
    teakD.side = T.DoubleSide;
    const copperD = M.copper.clone();
    copperD.side = T.DoubleSide;
    const cutWood = DL.std({ map: DL.cloneTex(TX.woodTeak2, 0.16, 0.16), color: 0xc8b8a4, rough: 0.8, env: 0.2 });
    M.cutWood = cutWood;
    const cutWoodD = cutWood.clone();
    cutWoodD.side = T.DoubleSide;

    // ============================================================ main hull loft
    const ST = [
      [-12.2, 0.32, 8.9, 11.65],
      [-11.6, 1.15, 7.4, 11.4],
      [-10.6, 2.3, 5.2, 11.0],
      [-9.4, 3.4, 3.2, 10.75],
      [-8.2, 4.3, 2.0, 10.55],
      [-7.0, 5.0, 1.25, 10.4],
      [-5.8, 5.6, 0.85, 10.3],
      [-4.5, 5.95, 0.65, 10.2],
      [-3.0, 6.1, 0.55, 10.15],
      [-1.0, 6.15, 0.5, 10.1],
      [1.0, 6.1, 0.52, 10.1],
      [3.0, 5.95, 0.62, 10.1],
      [4.6, 5.72, 0.78, 10.12],
      [5.42, 5.5, 0.92, 10.14],
    ];
    const prof = (x) => {
      if (x <= ST[0][0]) return { w: ST[0][1], yk: ST[0][2], yt: ST[0][3] };
      for (let i = 1; i < ST.length; i++) {
        if (x <= ST[i][0]) {
          const a = ST[i - 1], b = ST[i], t = (x - a[0]) / (b[0] - a[0]);
          return { w: DL.lerp(a[1], b[1], t), yk: DL.lerp(a[2], b[2], t), yt: DL.lerp(a[3], b[3], t) };
        }
      }
      const l = ST[ST.length - 1];
      return { w: l[1], yk: l[2], yt: l[3] };
    };
    const hullPt = (x, th) => {
      const p = prof(x);
      return [x, p.yt - (p.yt - p.yk) * Math.pow(Math.sin(th), 0.6), p.w * Math.cos(th)];
    };
    const hullY = (x, za) => {
      const p = prof(x);
      const c = DL.clamp(za / p.w, 0, 1);
      return p.yt - (p.yt - p.yk) * Math.pow(Math.sqrt(1 - c * c), 0.6);
    };
    B.hullY = hullY;
    B.hullPt = hullPt;
    const thCut = (x) => Math.acos(Math.min(0.999, 4.5 / prof(x).w));

    const HX0 = -12.2, HX1 = 5.42, XCT = -5.45;
    const hullGeo = loftGeo(HX0, HX1, 110, 22, (x) => (x < XCT ? [0.03, Math.PI - 0.03] : [thCut(x), Math.PI - 0.03]), hullPt, (x, th) => [x, th * 5.4]);
    const hullMesh = new T.Mesh(hullGeo, teakD);
    G.add(hullMesh);

    // copper sheathing (lower 55%)
    const copTh = (x) => {
      const p = prof(x);
      const t = Math.pow(0.52, 1 / 0.6);
      const a = Math.asin(DL.clamp(t, 0, 1));
      const lo = x < XCT ? a : Math.max(a, thCut(x) + 0.002);
      return [lo, Math.PI - a];
    };
    const copGeo = loftGeo(HX0 + 0.04, HX1, 110, 12, copTh, hullPt, (x, th) => [x, (th - 0.3) * 5.4]);
    const copMesh = new T.Mesh(copGeo, copperD);
    copMesh.position.y = 0.02;
    G.add(copMesh);

    // copper edge bead tubes + brass cap rail
    const mkTube = (pts, r, mat, seg = 140, closed = false) => {
      const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2])), closed);
      const m = new T.Mesh(new T.TubeGeometry(curve, seg, r, 7, closed), mat);
      G.add(m);
      return m;
    };
    {
      const pA = [], pB = [];
      for (let x = HX0 + 0.1; x <= HX1 + 0.01; x += 0.5) {
        const lo = copTh(x)[0];
        pA.push(hullPt(x, lo));
        pB.push(hullPt(x, Math.PI - lo));
      }
      mkTube(pA, 0.075, M.brassOld, 160);
      mkTube(pB, 0.075, M.brassOld, 160);
      const cap = [];
      for (let x = -12.2; x <= 5.42; x += 0.55) {
        const p = prof(x);
        cap.push([x, p.yt, p.w * 0.999]);
      }
      cap.push([-12.32, 11.68, 0.05]);
      for (let x = 5.42; x >= -12.2; x -= 0.55) {
        const p = prof(x);
        cap.push([x, p.yt, -p.w * 0.999]);
      }
      cap.push([-12.32, 11.68, -0.05]);
      mkTube(cap, 0.17, M.brassOld, 260, false);
    }

    // cut fill panels
    const panelAt = (pts, mat, place) => {
      const s = new T.Shape();
      pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
      s.closePath();
      const m = new T.Mesh(new T.ShapeGeometry(s), mat);
      place(m);
      G.add(m);
      return m;
    };
    {
      // A1: left of room, above deck gap filler (z = 4.5)
      const a1 = [[-6.15, 9.92], [-5.45, 9.92], [-5.45, 5.25]];
      for (let x = -5.45; x >= -6.15; x -= 0.2) a1.push([x, Math.min(5.25, hullY(x, 4.5))]);
      a1.push([-6.15, Math.min(5.25, hullY(-6.15, 4.5))]);
      panelAt(a1, cutWood, (m) => m.position.z = 4.5);
      // A2: below floor (z = 4.5)
      const a2 = [[-5.45, 5.25], [5.42, 5.25], [5.42, 5.0]];
      for (let x = 5.42; x >= -5.45; x -= 0.4) a2.push([x, Math.min(5.25, hullY(x, 4.5))]);
      a2.push([-5.45, Math.min(5.25, hullY(-5.45, 4.5))]);
      panelAt(a2, cutWood, (m) => m.position.z = 4.5);
      // B1 / B2 at x = 5.42 (local x = -worldZ)
      const b1 = [];
      for (let z = -5.52; z <= -4.88; z += 0.16) b1.push([-z, Math.min(9.9, hullY(5.42, Math.abs(z)))]);
      b1.push([4.88, 9.9], [5.52, 9.9]);
      panelAt(b1, cutWood, (m) => { m.rotation.y = Math.PI / 2; m.position.x = 5.42; });
      const b2 = [];
      for (let z = 4.5; z >= -4.88; z -= 0.3) b2.push([-z, Math.min(5.25, hullY(5.42, Math.abs(z)))]);
      b2.push([4.88, 5.25], [-4.5, 5.25]);
      panelAt(b2, cutWood, (m) => { m.rotation.y = Math.PI / 2; m.position.x = 5.42; });
    }

    // ============================================================ bow deck
    const deckY = (x) => prof(x).yt - 0.46;
    const deckAt = (x, z) => {
      const p = prof(x);
      const k = DL.clamp(z / p.w, -0.98, 0.98);
      return deckY(x) + (1 - k * k) * 0.13;
    };
    {
      const nx = 26, m = 10;
      const P = [], U = [], idx = [];
      for (let i = 0; i <= nx; i++) {
        const x = DL.lerp(-12.0, -5.46, i / nx);
        const p = prof(x);
        const hw = Math.max(0.05, p.w - 0.42);
        for (let j = 0; j <= m; j++) {
          const z = DL.lerp(-hw, hw, j / m);
          P.push(x, deckAt(x, z) + 0.04, z);
          U.push(x, z);
        }
      }
      const rows = m + 1;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < m; j++) {
          const a = i * rows + j, b = a + 1, c = a + rows, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const deckMat = M.deck.clone();
      deckMat.side = T.DoubleSide;
      G.add(new T.Mesh(g, deckMat));
    }

    const bowX = -9.6, bowY = deckAt(bowX, 0);
    // windlass
    {
      const grp = DL.grp(G, bowX, bowY + 0.03, 0);
      for (const s of [-1, 1]) DL.G(grp, new T.BoxGeometry(0.34, 0.62, 0.26), M.woodDark, 0, 0.31, s * 0.62);
      const drum = DL.G(grp, new T.CylinderGeometry(0.3, 0.3, 1.42, 16), M.woodMid, 0, 0.68, 0);
      drum.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) {
        const cap = DL.G(grp, new T.CylinderGeometry(0.36, 0.36, 0.08, 16), M.brassOld, 0, 0.68, s * 0.74);
        cap.rotation.x = Math.PI / 2;
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.4;
          const sp = DL.G(grp, new T.CylinderGeometry(0.028, 0.028, 0.52, 6), M.iron, 0, 0.68 + Math.cos(a) * 0.26, s * 0.8);
          sp.rotation.z = -a;
          sp.position.y += Math.sin(a) * 0.0;
        }
      }
      const rope = DL.G(grp, new T.CylinderGeometry(0.33, 0.33, 0.55, 16), M.rope, 0, 0.68, 0);
      rope.rotation.x = Math.PI / 2;
    }
    // anchor
    {
      const grp = DL.grp(G, -10.75, deckAt(-10.75, 0.7) + 0.22, 0.72);
      grp.rotation.set(0.12, 0.5, 0.42);
      DL.G(grp, new T.CylinderGeometry(0.075, 0.06, 2.1, 8), M.iron, 0, 1.05, 0);
      DL.G(grp, new T.BoxGeometry(1.15, 0.1, 0.12), M.iron, 0, 1.82, 0);
      DL.G(grp, new T.SphereGeometry(0.12, 8, 6), M.iron, -0.58, 1.82, 0);
      DL.G(grp, new T.SphereGeometry(0.12, 8, 6), M.iron, 0.58, 1.82, 0);
      const arms = DL.G(grp, new T.TorusGeometry(0.72, 0.075, 8, 20, Math.PI), M.iron, 0, 0.72, 0);
      arms.rotation.z = Math.PI;
      for (const s of [-1, 1]) {
        const fl = DL.G(grp, new T.ConeGeometry(0.2, 0.42, 4), M.iron, s * 0.72, 0.86, 0);
        fl.rotation.z = s * 0.5;
        fl.scale.set(1, 1, 0.5);
      }
      const ring = DL.G(grp, new T.TorusGeometry(0.16, 0.045, 8, 16), M.brassOld, 0, 2.24, 0);
      ring.rotation.y = Math.PI / 2;
    }
    // rope coils
    {
      const grp = DL.grp(G, -7.35, deckAt(-7.35, -1.5) + 0.05, -1.5);
      [[0.46, 0.12, 0.11], [0.4, 0.22, 0.1], [0.32, 0.31, 0.09]].forEach(([R, y, t]) => {
        const tr = DL.G(grp, new T.TorusGeometry(R, t, 7, 22), M.rope, 0, y, 0);
        tr.rotation.x = Math.PI / 2;
      });
    }
    // hatch
    {
      const grp = DL.grp(G, -6.7, deckAt(-6.7, 1.4) + 0.03, 1.4);
      DL.G(grp, new T.BoxGeometry(1.9, 0.26, 1.45), M.woodMid, 0, 0.13, 0);
      DL.G(grp, new T.BoxGeometry(1.6, 0.07, 1.15), M.woodDark, 0, 0.29, 0);
      for (const s of [-1, 1]) {
        DL.G(grp, new T.BoxGeometry(0.1, 0.05, 1.22), M.brassOld, s * 0.5, 0.33, 0);
        DL.G(grp, new T.BoxGeometry(1.66, 0.05, 0.1), M.brassOld, 0, 0.335, s * 0.5);
      }
    }
    // ship bell stand
    {
      const grp = DL.grp(G, -6.15, deckAt(-6.15, -1.4) + 0.03, -1.4);
      for (const s of [-1, 1]) DL.G(grp, new T.BoxGeometry(0.14, 1.28, 0.14), M.woodDark, s * 0.36, 0.64, 0);
      DL.G(grp, new T.BoxGeometry(1.0, 0.14, 0.16), M.woodDark, 0, 1.3, 0);
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        pts.push(new T.Vector2(0.06 + Math.pow(t, 1.7) * 0.24 + Math.sin(t * 9) * 0.012, 0.42 - t * 0.44));
      }
      const bell = DL.G(grp, new T.LatheGeometry(pts, 16), M.brass, 0, 1.0, 0);
      DL.G(grp, new T.CylinderGeometry(0.02, 0.02, 0.2, 6), M.iron, 0, 1.06, 0);
      DL.G(grp, new T.SphereGeometry(0.06, 8, 6), M.iron, 0, 0.57, 0);
      const rope = DL.G(grp, new T.CylinderGeometry(0.022, 0.022, 0.62, 6), M.rope, 0.1, 0.5, 0.08);
      rope.rotation.z = 0.28;
    }
    // deck lamp post
    const deckLampPos = new T.Vector3(-7.9, 0, 3.05);
    deckLampPos.y = deckAt(-7.9, 3.05) + 0.03;
    {
      const grp = DL.grp(G, deckLampPos.x, deckLampPos.y, deckLampPos.z);
      DL.G(grp, new T.CylinderGeometry(0.2, 0.26, 0.16, 10), M.brassOld, 0, 0.08, 0);
      DL.G(grp, new T.CylinderGeometry(0.06, 0.08, 2.65, 8), M.ironDark, 0, 1.4, 0);
      const arm = DL.G(grp, new T.TorusGeometry(0.36, 0.045, 6, 16, Math.PI * 0.62), M.ironDark, -0.3, 2.72, 0);
      arm.rotation.z = -0.2;
      const lx = -0.66, ly = 2.52;
      DL.G(grp, new T.CylinderGeometry(0.012, 0.012, 0.16, 5), M.iron, lx, ly + 0.14, 0);
      DL.G(grp, new T.ConeGeometry(0.25, 0.2, 6), M.brassOld, lx, ly + 0.02, 0);
      const glassMat = new T.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb45a, emissiveIntensity: 1.3, roughness: 0.3, transparent: true, opacity: 0.55 });
      DL.G(grp, new T.CylinderGeometry(0.17, 0.2, 0.36, 6), glassMat, lx, ly - 0.24, 0);
      const bulbMat = new T.MeshBasicMaterial({ color: new T.Color('#ffe0aa') });
      DL.G(grp, new T.SphereGeometry(0.1, 10, 8), bulbMat, lx, ly - 0.25, 0);
      DL.G(grp, new T.CylinderGeometry(0.22, 0.16, 0.07, 6), M.brassOld, lx, ly - 0.44, 0);
      const glow = DL.billboard(grp, DL.glowTex([[0, 'rgba(255,225,170,1)'], [0.25, 'rgba(255,190,110,0.6)'], [0.6, 'rgba(255,150,70,0.16)'], [1, 'rgba(255,140,60,0)']]), 0xffb060, 1.9, lx, ly - 0.24, 0, { opacity: 0.7 });
      const light = new T.PointLight(0xffc27a, 9, 13, 1.7);
      light.position.set(lx, ly - 0.24, 0.1);
      grp.add(light);
      B.deckLamp = { grp, light, bulbMat, glow, glassMat, base: 9 };
    }
    // bollards
    for (const [bx, bz] of [[-11.0, 1.7], [-11.0, -1.7], [-8.4, 2.6], [-8.4, -2.9]]) {
      const grp = DL.grp(G, bx, deckAt(bx, bz) + 0.03, bz);
      DL.G(grp, new T.CylinderGeometry(0.13, 0.15, 0.44, 10), M.brassOld, 0, 0.22, 0);
      DL.G(grp, new T.SphereGeometry(0.16, 10, 8), M.brassOld, 0, 0.46, 0);
    }
    // bowsprit
    {
      const grp = DL.grp(G, -12.8, 11.98, 0);
      grp.rotation.z = 1.13;
      DL.G(grp, new T.CylinderGeometry(0.09, 0.15, 3.3, 10), M.woodMid, 0, 0, 0);
      DL.G(grp, new T.CylinderGeometry(0.17, 0.17, 0.12, 10), M.brassOld, 0, -0.5, 0);
      DL.G(grp, new T.CylinderGeometry(0.14, 0.14, 0.12, 10), M.brassOld, 0, 0.6, 0);
      DL.G(grp, new T.SphereGeometry(0.14, 10, 8), M.brassOld, 0, 1.66, 0);
      B.bowspritTip = new T.Vector3(-12.8 - Math.sin(1.13) * 1.6, 11.98 + Math.cos(1.13) * 1.6, 0);
    }

    // ============================================================ stern hull loft
    const SST = [
      [5.86, 4.42, 1.05],
      [7.0, 4.44, 0.95],
      [8.5, 4.46, 1.0],
      [10.0, 4.28, 1.25],
      [11.0, 3.9, 1.75],
      [11.7, 3.15, 2.6],
      [12.15, 1.9, 3.95],
    ];
    const sz0 = -0.7;
    const sProf = (x) => {
      if (x <= SST[0][0]) return { w: SST[0][1], yk: SST[0][2] };
      for (let i = 1; i < SST.length; i++) {
        if (x <= SST[i][0]) {
          const a = SST[i - 1], b = SST[i], t = (x - a[0]) / (b[0] - a[0]);
          return { w: DL.lerp(a[1], b[1], t), yk: DL.lerp(a[2], b[2], t) };
        }
      }
      const l = SST[SST.length - 1];
      return { w: l[1], yk: l[2] };
    };
    const sternPt = (x, th) => {
      const p = sProf(x);
      return [x, 5.6 - (5.6 - p.yk) * Math.pow(Math.sin(th), 0.62), sz0 + p.w * Math.cos(th)];
    };
    {
      const g = loftGeo(5.86, 12.15, 46, 20, () => [0.03, Math.PI - 0.03], sternPt, (x, th) => [x, th * 4.6]);
      G.add(new T.Mesh(g, teakD));
      const a = 0.34;
      const g2 = loftGeo(5.9, 12.1, 46, 10, () => [a, Math.PI - a], sternPt, (x, th) => [x, (th - 0.3) * 4.6]);
      const m2 = new T.Mesh(g2, copperD);
      m2.position.y = 0.02;
      G.add(m2);
      const t1 = [], t2 = [];
      for (let x = 5.9; x <= 12.1; x += 0.4) {
        t1.push(sternPt(x, a));
        t2.push(sternPt(x, Math.PI - a));
      }
      mkTube(t1, 0.075, M.brassOld, 80);
      mkTube(t2, 0.075, M.brassOld, 80);
    }

    // porch deck
    {
      const sh = DL.roundRect(5.9, 7.05, 1.1);
      const geo = new T.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: false, curveSegments: 10 });
      geo.rotateX(-Math.PI / 2);
      const m = new T.Mesh(geo, M.deck);
      m.position.set(8.9, 5.34, -0.05);
      G.add(m);
    }

    // railing (porch)
    const railMat = M.brassOld;
    const mkRail = (pts2) => {
      const curve3 = (y) => new T.CatmullRomCurve3(pts2.map((p) => new T.Vector3(p[0], y, p[1])));
      G.add(new T.Mesh(new T.TubeGeometry(curve3(FY + 0.94), 90, 0.055, 6), railMat));
      G.add(new T.Mesh(new T.TubeGeometry(curve3(FY + 0.5), 90, 0.034, 6), railMat));
      pts2.forEach((p, i) => {
        if (i % 2 === 0) {
          DL.G(G, new T.CylinderGeometry(0.055, 0.065, 0.96, 8), railMat, p[0], FY + 0.48, p[1]);
          DL.G(G, new T.SphereGeometry(0.075, 8, 6), M.brassBright, p[0], FY + 0.97, p[1]);
        }
      });
    };
    {
      const top = [];
      for (let x = 6.35; x <= 10.75; x += 0.55) top.push([x, 3.315]);
      for (let a = 80; a >= 0; a -= 16) top.push([10.75 + Math.cos((a * Math.PI) / 180) * 0.94, 2.375 + Math.sin((a * Math.PI) / 180) * 0.94]);
      top.push([11.69, 1.6], [11.69, 0.72]);
      mkRail(top);
      mkRail([[11.69, -1.15], [11.69, -2.475]]);
    }

    // stern bulkhead + gallery
    {
      const bw = 0.26, bh = 3.35, bd = 4.1;
      const m = new T.Mesh(new T.BoxGeometry(bw, bh, bd), DL.std({ map: DL.cloneTex(TX.woodTeak, 0.22, 0.22), color: 0xaab2a8, rough: 0.82, env: 0.25 }));
      m.position.set(11.73, 7.275, -1.5);
      G.add(m);
    }
    const GAL = { x0: 6.1, x1: 11.8, z0: -3.55, z1: 0.35, y0: 8.95, y1: 10.85 };
    {
      const galMat = DL.std({ map: DL.cloneTex(TX.woodTeak2, 0.13, 0.13), color: 0xb4b8ac, rough: 0.8, env: 0.28 });
      const w = GAL.x1 - GAL.x0, h = GAL.y1 - GAL.y0, d = GAL.z1 - GAL.z0;
      const box = new T.Mesh(new T.BoxGeometry(w, h, d), galMat);
      box.position.set((GAL.x0 + GAL.x1) / 2, (GAL.y0 + GAL.y1) / 2, (GAL.z0 + GAL.z1) / 2);
      G.add(box);
      // copper bands
      const band1 = new T.Mesh(new T.BoxGeometry(w + 0.1, 0.2, 0.1), M.copperPlain);
      band1.position.set((GAL.x0 + GAL.x1) / 2, GAL.y0 + 0.12, GAL.z1 + 0.03);
      G.add(band1);
      const band2 = new T.Mesh(new T.BoxGeometry(0.1, 0.2, d + 0.1), M.copperPlain);
      band2.position.set(GAL.x1 + 0.03, GAL.y0 + 0.12, (GAL.z0 + GAL.z1) / 2);
      G.add(band2);
      // roof
      const roof = new T.Mesh(new T.BoxGeometry(w + 0.3, 0.2, d + 0.3), DL.std({ map: DL.cloneTex(TX.woodTeak, 0.2, 0.2), color: 0x9c8f7c, rough: 0.78, env: 0.25 }));
      roof.position.set((GAL.x0 + GAL.x1) / 2 + 0.05, GAL.y1 + 0.1, (GAL.z0 + GAL.z1) / 2 + 0.08);
      G.add(roof);
      const rf2 = new T.Mesh(new T.BoxGeometry(w * 0.72, 0.24, d * 0.62), DL.std({ color: 0x3d2a1a, rough: 0.8, env: 0.2 }));
      rf2.position.set((GAL.x0 + GAL.x1) / 2, GAL.y1 + 0.3, (GAL.z0 + GAL.z1) / 2);
      G.add(rf2);
      for (const cx of [GAL.x0 + 0.15, GAL.x1 + 0.1]) {
        DL.G(G, new T.SphereGeometry(0.14, 10, 8), M.brassOld, cx, GAL.y1 + 0.24, GAL.z1 + 0.15);
        DL.G(G, new T.SphereGeometry(0.14, 10, 8), M.brassOld, cx, GAL.y1 + 0.24, GAL.z0 - 0.05);
      }
      // three arched windows on +z face
      const wGlass = new T.Shape();
      archInto(wGlass, 0.82, 1.32, 0);
      const wgGeo = new T.ShapeGeometry(wGlass, 12);
      const winGlassMat = new T.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb866, emissiveIntensity: 0.85, roughness: 0.3 });
      B.winGlassMat = winGlassMat;
      const winFrameMat = M.brassOld;
      for (const wx of [7.35, 8.95, 10.55]) {
        const cy = GAL.y0 + 0.52;
        const glass = new T.Mesh(wgGeo, winGlassMat);
        glass.position.set(wx, cy, GAL.z1 + 0.012);
        G.add(glass);
        const frame = new T.Shape();
        frame.moveTo(-0.47, -0.06);
        frame.lineTo(-0.47, 0.92);
        frame.absarc(0, 0.92, 0.47, Math.PI, 0, true);
        frame.lineTo(0.47, -0.06);
        frame.lineTo(0.38, -0.06);
        frame.lineTo(0.38, 0.92);
        frame.absarc(0, 0.92, 0.38, 0, Math.PI, false);
        frame.lineTo(-0.38, -0.06);
        frame.closePath();
        const fm = new T.Mesh(new T.ExtrudeGeometry(frame, { depth: 0.07, bevelEnabled: false, curveSegments: 10 }), winFrameMat);
        fm.position.set(wx, cy, GAL.z1 + 0.0);
        G.add(fm);
        DL.G(G, new T.BoxGeometry(0.05, 1.0, 0.05), winFrameMat, wx, cy + 0.56, GAL.z1 + 0.05);
        DL.G(G, new T.BoxGeometry(0.76, 0.05, 0.05), winFrameMat, wx, cy + 0.62, GAL.z1 + 0.05);
        DL.G(G, new T.BoxGeometry(1.1, 0.08, 0.16), M.brassOld, wx, cy - 0.1, GAL.z1 + 0.06);
        // warm glow behind window
        DL.billboard(G, DL.glowTex([[0, 'rgba(255,214,140,0.55)'], [0.5, 'rgba(255,170,90,0.2)'], [1, 'rgba(255,150,70,0)']]), 0xffb060, 1.6, wx, cy + 0.55, GAL.z1 + 0.16, { opacity: 0.5 });
      }
      // roof railing
      const rp = [];
      const ry = GAL.y1 + 0.2;
      for (let x = GAL.x0 + 0.15; x <= GAL.x1 + 0.12; x += 0.62) {
        DL.G(G, new T.CylinderGeometry(0.035, 0.04, 0.62, 6), railMat, x, ry + 0.3, GAL.z1 + 0.2);
        rp.push([x, ry + 0.62, GAL.z1 + 0.2]);
      }
      mkTube(rp, 0.045, railMat, 80);
      const rp2 = [];
      for (let z = GAL.z1 + 0.2; z >= -1.4; z -= 0.55) {
        DL.G(G, new T.CylinderGeometry(0.035, 0.04, 0.62, 6), railMat, GAL.x1 + 0.12, ry + 0.3, z);
        rp2.push([GAL.x1 + 0.12, ry + 0.62, z]);
      }
      mkTube(rp2, 0.045, railMat, 60);
      // lifebuoy on front railing
      const buoyTex = DL.tex(256, 64, (g, w, h) => {
        g.fillStyle = '#ece2cc';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#b23a2c';
        for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 10, 0, 30, h);
      });
      const buoy = new T.Mesh(new T.TorusGeometry(0.36, 0.125, 12, 28), DL.std({ map: buoyTex, rough: 0.7, env: 0.3 }));
      buoy.position.set(8.15, ry - 0.02, GAL.z1 + 0.27);
      G.add(buoy);
      const ropeLoop = new T.Mesh(new T.TorusGeometry(0.36, 0.02, 6, 26), M.rope);
      ropeLoop.position.copy(buoy.position);
      ropeLoop.position.z += 0.13;
      G.add(ropeLoop);
    }

    // name plaque on bulkhead (+x face)
    {
      const t = DL.texPlaque({
        w: 768, h: 216, seed: 31, bg: 'wood',
        lines: [
          { t: '信天翁号', size: 128, y: 86, x: 384, color: 'rgba(246,214,130,0.96)', groove: 'rgba(20,12,4,0.9)' },
          { t: 'ALBATROSS  ·  No. 7  ·  1:50', size: 30, y: 180, x: 384, font: DL.F_SONG, color: 'rgba(220,188,120,0.85)' },
        ],
      });
      const back = new T.Mesh(new T.BoxGeometry(2.42, 0.72, 0.08), M.woodDark);
      back.position.set(11.87, 8.38, -2.32);
      G.add(back);
      const pl = new T.Mesh(new T.PlaneGeometry(2.3, 0.65), DL.std({ map: t, rough: 0.6, env: 0.4 }));
      pl.position.set(11.915, 8.38, -2.32);
      pl.rotation.y = Math.PI / 2;
      G.add(pl);
    }

    // ============================================================ mailbox wall
    {
      const wall = new T.Mesh(new T.PlaneGeometry(5.5, 3.35), DL.std({ map: DL.cloneTex(TX.woodTeak, 0.5, 0.3), color: 0xa8b0a6, rough: 0.82, env: 0.25 }));
      wall.position.set(8.85, 7.275, -3.55);
      G.add(wall);
      // baseboard + cornice
      DL.G(G, new T.BoxGeometry(5.6, 0.22, 0.12), M.copperPlain, 8.85, 5.71, -3.5);
      DL.G(G, new T.BoxGeometry(5.6, 0.16, 0.16), M.brassOld, 8.85, 8.87, -3.48);
      for (const px of [6.12, 11.58]) DL.G(G, new T.BoxGeometry(0.14, 3.35, 0.12), M.copperPlain, px, 7.275, -3.5);
    }

    // mailbox crates
    const NAMES = ['给此刻的你', '给海', '给风', '给远航的水手', '给失眠的鲸', '给未来的自己', '给不会再见面的人', '给三岁的你', '给北纬三十度的春雨', '给还没出生的外甥女', '给旧地址', '给海边捡贝壳的人'];
    const crackTex = DL.tex(128, 128, (g, w, h) => {
      g.fillStyle = '#0c1a30';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(200,230,255,0.85)';
      g.lineWidth = 1.6;
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3;
        g.beginPath();
        g.moveTo(64, 64);
        g.lineTo(64 + Math.cos(a) * 20 + 8, 64 + Math.sin(a) * 20);
        g.lineTo(64 + Math.cos(a + 0.3) * 46, 64 + Math.sin(a + 0.3) * 46);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,220,160,0.35)';
      g.beginPath();
      g.arc(46, 46, 22, 0, 7);
      g.fill();
    });
    B.mailboxes = [];
    {
      const bodyGeo = (() => {
        const s = DL.roundRect(0.66, 0.82, 0.17);
        const g = new T.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 5 });
        return g;
      })();
      const plateGeo = new T.PlaneGeometry(0.5, 0.22);
      const slotGeo = new T.BoxGeometry(0.38, 0.045, 0.03);
      const slotLipGeo = new T.BoxGeometry(0.46, 0.035, 0.045);
      const ringGeo = new T.TorusGeometry(0.075, 0.024, 8, 18);
      const portGeo = new T.CircleGeometry(0.062, 16);
      const knobGeo = new T.SphereGeometry(0.046, 10, 8);
      const hgGeo = new T.CylinderGeometry(0.035, 0.035, 0.1, 8);
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 6; col++) {
          const num = row * 6 + col + 1;
          const id = (num < 10 ? '0' : '') + num;
          const cx = 6.85 + col * 0.8, cy = row === 0 ? 7.6 : 6.68;
          const grp = DL.grp(G, cx, cy, -3.55);
          const worn = [3, 9].includes(num);
          const body = DL.G(grp, bodyGeo, worn ? M.brassRust : M.brassHammer, 0, 0, 0);
          if (num === 11) body.rotation.z = 0.05;
          // inner door plate
          const dp = DL.G(grp, new T.ShapeGeometry(DL.roundRect(0.54, 0.7, 0.13)), worn ? M.brassRust : M.brassOld, 0, 0, 0.325);
          // slot
          DL.G(grp, slotGeo, M.ironDark, 0, 0.17, 0.335);
          DL.G(grp, slotLipGeo, M.brassBright, 0, 0.2, 0.335);
          // peephole
          DL.G(grp, ringGeo, M.brassBright, 0, 0.0, 0.335);
          const pg = DL.G(grp, portGeo, new T.MeshBasicMaterial({ map: crackTex }), 0, 0.0, 0.33);
          // knob + hinge
          DL.G(grp, knobGeo, M.brassBright, 0.17, -0.23, 0.35);
          const stem = DL.G(grp, hgGeo, M.brassOld, 0.17, -0.23, 0.33);
          stem.rotation.x = Math.PI / 2;
          for (const hy of [-0.24, 0.24]) DL.G(grp, hgGeo, M.brassOld, -0.28, hy, 0.32);
          // nameplate
          const plate = DL.G(grp, plateGeo, new T.MeshStandardMaterial({ map: DL.texMailPlate(id, NAMES[num - 1]), roughness: 0.28, metalness: 0.35, envMapIntensity: 0.9 }), 0, -0.11, 0.333);
          // little brass number button
          const btn = DL.G(grp, new T.CylinderGeometry(0.05, 0.05, 0.03, 10), M.brassBright, 0.17, 0.12, 0.335);
          btn.rotation.x = Math.PI / 2;
          // envelopes peeking
          if ([5, 9, 2].includes(num)) {
            const env = DL.G(grp, new T.BoxGeometry(0.26, 0.16, 0.02), M.paperOld, (num === 9 ? -0.04 : 0.03), 0.215, 0.35);
            env.rotation.z = num === 5 ? -0.08 : 0.1;
          }
          if (num === 1) {
            // red ribbon on knob + half letter from slot
            const rb1 = DL.G(grp, new T.TorusGeometry(0.07, 0.022, 6, 14), M.clothRed, 0.17, -0.23, 0.365);
            const t1 = DL.G(grp, new T.PlaneGeometry(0.05, 0.24), M.clothRed, 0.13, -0.36, 0.36);
            t1.rotation.z = 0.3;
            const t2 = DL.G(grp, new T.PlaneGeometry(0.05, 0.2), M.clothRed, 0.22, -0.34, 0.36);
            t2.rotation.z = -0.25;
            const lk = DL.G(grp, new T.BoxGeometry(0.34, 0.2, 0.015), M.paperOld, -0.02, 0.27, 0.36);
            lk.rotation.set(-0.55, 0, -0.07);
            const fold = DL.G(grp, new T.BoxGeometry(0.34, 0.1, 0.012), M.paper, -0.02, 0.345, 0.325);
            fold.rotation.set(-0.9, 0, -0.07);
          }
          B.mailboxes.push({ num, x: cx, y: cy, z: -3.22 });
        }
      }
      // puddle below mailbox 01
      const pud = new T.Mesh(new T.CircleGeometry(0.44, 24), new T.MeshPhysicalMaterial({ color: 0x0b1826, roughness: 0.03, metalness: 0.35, envMapIntensity: 2.4, transparent: true, opacity: 0.9, clearcoat: 1, clearcoatRoughness: 0.02 }));
      pud.rotation.x = -Math.PI / 2;
      pud.scale.set(1.0, 0.55, 1);
      pud.position.set(6.85, 5.61, -2.92);
      G.add(pud);
      const glint = DL.billboard(G, DL.glowTex([[0, 'rgba(255,220,170,0.8)'], [1, 'rgba(255,190,120,0)']]), 0xffc080, 0.5, 6.85, 5.64, -2.94, { opacity: 0.35, sy: 0.35 });
      B.puddleGlint = glint;
    }

    // sign above mailboxes
    {
      const t = DL.texPlaque({
        w: 768, h: 128, seed: 17, bg: 'wood',
        lines: [{ t: '邮差外出送信，请自助', size: 74, x: 384, y: 66, color: 'rgba(240,224,184,0.95)', groove: 'rgba(20,12,4,0.85)' }],
      });
      DL.G(G, new T.BoxGeometry(3.06, 0.52, 0.06), M.woodDark, 8.6, 8.32, -3.5);
      const p = DL.G(G, new T.PlaneGeometry(2.98, 0.48), DL.std({ map: t, rough: 0.7, env: 0.3 }), 8.6, 8.32, -3.465);
      for (const sx of [-1.4, 1.4]) DL.G(G, new T.SphereGeometry(0.04, 8, 6), M.brassBright, 8.6 + sx, 8.52, -3.46);
    }

    // doormat
    {
      const t = DL.tex(512, 192, (g, w, h) => {
        g.fillStyle = 'rgba(0,0,0,0)';
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#7a6238';
        g.beginPath();
        g.roundRect(6, 6, w - 12, h - 12, 40);
        g.fill();
        g.strokeStyle = 'rgba(40,28,12,0.55)';
        g.lineWidth = 5;
        for (let y = 26; y < h - 16; y += 18) {
          g.beginPath();
          g.moveTo(22, y);
          g.lineTo(w - 22, y + Math.sin(y) * 3);
          g.stroke();
        }
        g.fillStyle = 'rgba(232,214,170,0.85)';
        g.font = `bold 66px ${DL.F_KAI}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('欢 迎 回 信', w / 2, h / 2 + 4);
      });
      const m = new T.Mesh(new T.PlaneGeometry(2.2, 0.82), DL.std({ map: t, transparent: true, rough: 0.95, env: 0.1 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(8.9, 5.612, -2.92);
      G.add(m);
    }

    // postage stool + dish + sign
    {
      const grp = DL.grp(G, 6.42, FY, -2.72);
      DL.G(grp, new T.BoxGeometry(0.46, 0.42, 0.46), M.woodMid, 0, 0.21, 0);
      DL.G(grp, new T.CylinderGeometry(0.24, 0.2, 0.05, 18), M.brassOld, 0, 0.46, 0);
      const shell = DL.G(grp, new T.SphereGeometry(0.09, 10, 8), M.ceramic, 0.05, 0.51, 0.03);
      shell.scale.set(1.2, 0.6, 1.0);
      DL.G(grp, new T.CylinderGeometry(0.05, 0.05, 0.02, 12), M.brassBright, -0.08, 0.5, -0.04);
      const t = DL.texPlaque({
        w: 420, h: 240, seed: 41, bg: 'wood',
        lines: [
          { t: '邮资：', size: 58, x: 210, y: 54, color: 'rgba(238,214,150,0.92)' },
          { t: '一枚贝壳，', size: 50, x: 210, y: 120, color: 'rgba(238,214,150,0.92)' },
          { t: '或一句真心话', size: 50, x: 210, y: 182, color: 'rgba(238,214,150,0.92)' },
        ],
      });
      const bd = DL.G(G, new T.BoxGeometry(0.95, 0.54, 0.05), M.woodDark, 6.42, 6.02, -3.38);
      bd.rotation.x = -0.32;
      const pl = DL.G(G, new T.PlaneGeometry(0.9, 0.5), DL.std({ map: t, rough: 0.7, env: 0.3 }), 6.42, 6.03, -3.345);
      pl.rotation.x = -0.32;
    }

    // ============================================================ anglerfish wall lamp
    {
      const grp = DL.grp(G, 11.885, 8.22, -0.3);
      grp.rotation.y = Math.PI / 2;
      // wall bracket
      DL.G(grp, new T.CylinderGeometry(0.09, 0.09, 0.05, 12), M.brassOld, 0, 0, 0.03).rotation.x = Math.PI / 2;
      const bodyMat = DL.std({ color: 0x2f4a44, rough: 0.45, metal: 0.7, env: 0.9 });
      const body = DL.G(grp, new T.SphereGeometry(0.26, 18, 14), bodyMat, 0, 0.02, 0.26);
      body.scale.set(1.05, 0.95, 1.1);
      // lower jaw / mouth
      const mouth = DL.G(grp, new T.TorusGeometry(0.17, 0.035, 8, 18, Math.PI * 0.9), DL.std({ color: 0x1a2624, rough: 0.6, metal: 0.5 }), 0, -0.03, 0.44);
      mouth.rotation.set(0.2, 0, Math.PI + 0.32);
      for (let i = 0; i < 5; i++) {
        const a = -0.6 + i * 0.3;
        const tooth = DL.G(grp, new T.ConeGeometry(0.018, 0.07, 5), M.ceramic, Math.sin(a) * 0.17, -0.07 + Math.cos(a) * 0.02, 0.49 - Math.abs(Math.sin(a)) * 0.05);
        tooth.rotation.x = Math.PI;
      }
      DL.G(grp, new T.SphereGeometry(0.07, 12, 10), M.ceramic, 0.135, 0.08, 0.44);
      DL.G(grp, new T.SphereGeometry(0.036, 10, 8), M.ironDark, 0.16, 0.09, 0.49);
      // fins
      for (const s of [-1, 1]) {
        const fin = DL.G(grp, new T.ConeGeometry(0.1, 0.26, 6), bodyMat, s * 0.25, 0.05, 0.1);
        fin.rotation.z = s * 1.1;
        fin.scale.set(1, 1, 0.3);
      }
      // lure stalk
      const curve = new T.CatmullRomCurve3([new T.Vector3(0, 0.2, 0.2), new T.Vector3(0, 0.5, 0.3), new T.Vector3(0, 0.64, 0.52), new T.Vector3(0, 0.5, 0.72)]);
      DL.G(grp, new T.TubeGeometry(curve, 18, 0.026, 6), bodyMat, 0, 0, 0);
      const bulbMat = new T.MeshBasicMaterial({ color: new T.Color('#5a4024') });
      const bulbGlass = DL.G(grp, new T.SphereGeometry(0.105, 14, 10), new T.MeshPhysicalMaterial({ color: 0xffe6c0, roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1 }), 0, 0.475, 0.745);
      DL.G(grp, new T.SphereGeometry(0.06, 10, 8), bulbMat, 0, 0.475, 0.745);
      const glow = DL.billboard(grp, DL.glowTex([[0, 'rgba(255,230,180,1)'], [0.22, 'rgba(255,195,120,0.65)'], [0.55, 'rgba(255,150,70,0.2)'], [1, 'rgba(255,140,60,0)']]), 0xffb060, 2.0, 0, 0.475, 0.78, { opacity: 0 });
      const light = new T.PointLight(0xffb060, 0, 8, 1.8);
      light.position.set(0, 0.48, 0.9);
      grp.add(light);
      B.angler = { grp, bulbMat, glow, light, lit: 0.25, target: 0.25, blink: 0, blinksLeft: 0 };
    }

    // ============================================================ shell chime
    {
      const pivot = DL.grp(G, 8.55, 8.93, -0.05);
      DL.G(pivot, new T.CylinderGeometry(0.02, 0.02, 0.22, 6), M.rope, -0.42, -0.11, 0);
      DL.G(pivot, new T.CylinderGeometry(0.02, 0.02, 0.22, 6), M.rope, 0.42, -0.11, 0);
      DL.G(pivot, new T.CylinderGeometry(0.045, 0.055, 1.18, 7), M.woodPale, 0, -0.26, 0).rotation.z = Math.PI / 2;
      const strings = [];
      const xs = [-0.44, -0.15, 0.15, 0.44];
      const lens = [0.42, 0.58, 0.5, 0.66];
      const shellMat = DL.std({ color: 0xf0dcc8, rough: 0.35, env: 0.6 });
      const shellMat2 = DL.std({ color: 0xf2c4c8, rough: 0.35, env: 0.6 });
      const plateTex = (txt) => DL.texPlaque({ w: 128, h: 128, seed: 7, lines: [{ t: txt, size: 88, x: 64, y: 66, font: DL.F_SONG, color: 'rgba(60,36,8,0.92)', engrave: false }] });
      const plateFace = (txt) => DL.std({ map: DL.texPlaque({ w: 128, h: 128, seed: 7, lines: [{ t: txt, size: 84, x: 64, y: 66, font: DL.F_SONG, color: 'rgba(60,36,8,0.92)', engrave: false }] }), rough: 0.4, metal: 0.6, env: 0.8 });
      const plateGeoS = new T.BoxGeometry(0.2, 0.2, 0.018), plateGeoL = new T.BoxGeometry(0.3, 0.2, 0.018);
      const mkPlate = (parent, txt, geo, x, y) => {
        const fm = plateFace(txt);
        return DL.G(parent, geo, [M.brassOld, M.brassOld, M.brassOld, M.brassOld, fm, fm], x, y, 0);
      };
      xs.forEach((sx, i) => {
        const sg = DL.grp(pivot, sx, -0.3, 0);
        DL.G(sg, new T.CylinderGeometry(0.011, 0.011, lens[i], 5), M.rope, 0, -lens[i] / 2, 0);
        if (i === 0) mkPlate(sg, 'T', plateGeoS, 0, -lens[i] - 0.1);
        else if (i === 1) {
          mkPlate(sg, 'O', plateGeoS, 0, -lens[i] - 0.1);
          mkPlate(sg, 'Y', plateGeoS, 0.01, -lens[i] - 0.4);
        } else if (i === 2) mkPlate(sg, 'O', plateGeoS, 0, -lens[i] - 0.1);
        else {
          mkPlate(sg, 'U', plateGeoS, 0, -lens[i] - 0.1);
        }
        const nSh = i === 1 || i === 3 ? 2 : 1;
        for (let k = 0; k < nSh; k++) {
          const yy = -lens[i] - 0.1;
          const sh = DL.G(sg, new T.SphereGeometry(0.075, 10, 8), k % 2 ? shellMat2 : shellMat, (i % 2 ? 0.1 : -0.1), yy, 0.014 * (k + 1));
          sh.scale.set(1.0, 1.35, 0.55);
          sh.rotation.z = Math.sin(i * 2.1 + k * 1.7) * 0.4;
        }
        strings.push({ sg, ph: i * 1.3, w: 1.2 + i * 0.12 });
      });
      B.chime = { pivot, strings, sway: 0, active: 0 };
    }

    // ============================================================ net of floats on porch railing
    {
      const grp = DL.grp(G, 10.62, FY + 0.98, 3.36);
      const R = 0.3;
      const loop = DL.G(grp, new T.TorusGeometry(0.28, 0.025, 6, 16), M.rope, 0, -0.32, 0);
      loop.rotation.x = Math.PI / 2;
      const fl = [[0, -0.52, 0, 0.2, M.glassGreen], [0.16, -0.44, 0.05, 0.16, M.glassCup], [-0.15, -0.42, -0.04, 0.18, M.ceramicBlue]];
      for (const [x, y, z, r, mat] of fl) DL.G(grp, new T.SphereGeometry(r, 14, 10), mat, x, y, z);
      // net arcs
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        const arc = DL.G(grp, new T.TorusGeometry(R, 0.014, 5, 14, Math.PI), M.rope, 0, -0.26, 0);
        arc.rotation.set(0, (a), Math.PI);
      }
    }

    // ============================================================ copper arch gate (stern bulkhead +x face)
    {
      const grp = DL.grp(G, 11.885, FY, -0.3);
      grp.rotation.y = Math.PI / 2;
      // pilasters
      for (const s of [-1, 1]) {
        DL.G(grp, new T.CylinderGeometry(0.1, 0.115, 1.76, 12), M.copperPlain, s * 0.7, 0.88, 0.06);
        DL.G(grp, new T.BoxGeometry(0.3, 0.14, 0.26), M.brassOld, s * 0.7, 0.07, 0.1);
        DL.G(grp, new T.CylinderGeometry(0.13, 0.13, 0.08, 12), M.brassOld, s * 0.7, 1.78, 0.06);
      }
      const arch = DL.G(grp, new T.TorusGeometry(0.7, 0.1, 10, 26, Math.PI), M.copperPlain, 0, 1.76, 0.06);
      // door
      const ds = new T.Shape();
      archInto(ds, 1.32, 2.42, 0);
      const doorMat = DL.std({ color: 0x21403f, rough: 0.55, env: 0.35 });
      const door = DL.G(grp, new T.ExtrudeGeometry(ds, { depth: 0.08, bevelEnabled: false, curveSegments: 12 }), doorMat, 0, 0.04, 0.02);
      // door planks
      for (let i = -2; i <= 2; i++) DL.G(grp, new T.BoxGeometry(0.012, i === 0 ? 2.3 : 0, 0.012), M.woodDark, i * 0.22, 0.04, 0.105);
      // straps + ring
      DL.G(grp, new T.BoxGeometry(1.3, 0.08, 0.03), M.brassOld, 0, 0.6, 0.12);
      DL.G(grp, new T.BoxGeometry(1.3, 0.08, 0.03), M.brassOld, 0, 1.5, 0.12);
      const ring = DL.G(grp, new T.TorusGeometry(0.1, 0.022, 8, 18), M.brassBright, 0.42, 1.02, 0.13);
      DL.G(grp, new T.SphereGeometry(0.05, 8, 6), M.brassBright, 0.42, 1.14, 0.12);
      // porthole in door
      const ph = DL.G(grp, new T.TorusGeometry(0.18, 0.04, 8, 20), M.brassBright, 0, 1.36, 0.12);
      DL.G(grp, new T.CircleGeometry(0.16, 20), new T.MeshStandardMaterial({ color: 0xffdfae, emissive: 0xffa858, emissiveIntensity: 0.6, roughness: 0.2 }), 0, 1.36, 0.115);
      // keystone + threshold
      DL.G(grp, new T.BoxGeometry(0.24, 0.32, 0.2), M.brassOld, 0, 2.54, 0.08);
      DL.G(grp, new T.BoxGeometry(1.95, 0.12, 0.45), M.copperPlain, 0, 0.02, 0.16);
      // plaque above arch
      const t = DL.texPlaque({
        w: 820, h: 190, seed: 23,
        lines: [
          { t: '潮汐邮局 · 夜间受理', size: 88, x: 410, y: 74, color: 'rgba(255,238,196,0.96)', groove: 'rgba(30,18,6,0.9)' },
          { t: 'TIDE POST OFFICE  ·  NIGHT SHIFT', size: 30, x: 410, y: 150, font: DL.F_SONG, color: 'rgba(255,232,180,0.85)' },
        ],
      });
      DL.G(grp, new T.BoxGeometry(2.3, 0.58, 0.07), M.brassOld, 0, 2.98, 0.03);
      DL.G(grp, new T.PlaneGeometry(2.22, 0.52), DL.std({ map: t, rough: 0.38, metal: 0.7, env: 0.8, emissive: 0x33240c, emissiveIntensity: 0.25, emissiveMap: t }), 0, 2.98, 0.07);
    }

    // ============================================================ walkway
    {
      const wk = new T.Group();
      G.add(wk);
      const plankMatA = DL.std({ map: DL.cloneTex(TX.woodTeak2, 0.32, 0.32), color: 0xb8b0a0, rough: 0.84, env: 0.22 });
      const plankMatB = DL.std({ map: DL.cloneTex(TX.woodTeak, 0.3, 0.3), color: 0x9c9484, rough: 0.86, env: 0.2 });
      const zc = -0.3;
      for (let i = 0; i < 15; i++) {
        const x = 12.02 + i * 0.39;
        const pl = new T.Mesh(new T.BoxGeometry(0.34, 0.13, 2.42), i % 2 ? plankMatA : plankMatB);
        pl.position.set(x, 5.5 + (i % 3 === 0 ? 0.012 : 0), zc + Math.sin(i * 2.1) * 0.02);
        pl.rotation.y = Math.sin(i * 1.7) * 0.03;
        wk.add(pl);
      }
      for (const bz of [-1.28, 0.68]) DL.G(wk, new T.BoxGeometry(5.9, 0.16, 0.16), M.woodDark, 14.85, 5.38, bz);
      const postXs = [12.35, 13.75, 15.15, 16.55, 17.62];
      B.walkwayLantern = null;
      for (const px of postXs) {
        for (const pz of [-1.32, 0.72]) {
          DL.G(wk, new T.CylinderGeometry(0.085, 0.1, 4.95, 8), M.copperPlain, px, 3.02, pz);
          DL.G(wk, new T.CylinderGeometry(0.06, 0.06, 0.95, 7), M.woodMid, px, 6.0, pz);
          DL.G(wk, new T.SphereGeometry(0.08, 8, 6), M.brassOld, px, 6.5, pz);
        }
      }
      // rope rails
      for (const pz of [-1.32, 0.72]) {
        for (let i = 0; i < postXs.length - 1; i++) {
          const x0 = postXs[i], x1 = postXs[i + 1];
          const pts = [new T.Vector3(x0, 6.42, pz), new T.Vector3((x0 + x1) / 2, 6.22, pz), new T.Vector3(x1, 6.42, pz)];
          wk.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 12, 0.035, 5), M.rope));
        }
      }
      // diagonal braces
      for (const px of [13.75, 16.55]) {
        for (const s of [-1, 1]) {
          const br = DL.G(wk, new T.BoxGeometry(0.1, 3.2, 0.1), M.woodDark, px, 3.4, -0.3 + s * 1.05);
          br.rotation.x = s * 0.52;
        }
      }
      // end lantern post
      DL.G(wk, new T.CylinderGeometry(0.055, 0.07, 1.45, 8), M.ironDark, 17.62, 6.3, 1.25);
      DL.G(wk, new T.TorusGeometry(0.12, 0.025, 6, 14), M.ironDark, 17.62, 7.0, 1.25).rotation.x = Math.PI / 2;
      const jarGlass = new T.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb45a, emissiveIntensity: 1.2, roughness: 0.3, transparent: true, opacity: 0.5 });
      DL.G(wk, new T.CylinderGeometry(0.14, 0.15, 0.32, 10), jarGlass, 17.62, 6.94, 1.25);
      DL.G(wk, new T.CylinderGeometry(0.17, 0.17, 0.05, 10), M.brassOld, 17.62, 7.11, 1.25);
      const coreMat = new T.MeshBasicMaterial({ color: new T.Color('#ffd9a0') });
      DL.G(wk, new T.SphereGeometry(0.075, 8, 6), coreMat, 17.62, 6.92, 1.25);
      DL.billboard(wk, DL.glowTex([[0, 'rgba(255,226,170,1)'], [0.3, 'rgba(255,190,110,0.5)'], [1, 'rgba(255,150,70,0)']]), 0xffb060, 1.6, 17.62, 6.93, 1.25, { opacity: 0.55 });
      const l2 = new T.PointLight(0xffb45a, 5, 9, 2);
      l2.position.set(17.62, 6.9, 1.25);
      wk.add(l2);
      B.walkwayLantern = { light: l2, coreMat, base: 5 };
      // arrow sign
      const t = DL.texPlaque({
        w: 512, h: 150, seed: 53, bg: 'wood',
        lines: [{ t: '潮汐邮局 →', size: 92, x: 256, y: 80, color: 'rgba(240,222,180,0.95)', groove: 'rgba(18,10,4,0.85)' }],
      });
      const sg = DL.grp(wk, 12.42, 6.98, 1.0, -0.14);
      DL.G(sg, new T.CylinderGeometry(0.055, 0.065, 1.4, 7), M.woodMid, -0.38, -0.68, -0.04);
      DL.G(sg, new T.BoxGeometry(1.46, 0.46, 0.06), M.woodDark, 0.14, 0, 0);
      DL.G(sg, new T.PlaneGeometry(1.4, 0.41), DL.std({ map: t, rough: 0.72, env: 0.3 }), 0.14, 0, 0.035);
      // landing
      DL.G(wk, new T.BoxGeometry(1.5, 0.15, 3.1), plankMatB, 18.05, 5.42, -0.25);
    }

    // ============================================================ update
    B.update = function (dt, t, S) {
      // deck lamp flicker is subtle; mood dims interior lamps
      const dim = S ? S.lampDim : 1;
      const k = 0.9 + 0.1 * Math.sin(t * 5.1) + 0.04 * Math.sin(t * 13.7);
      B.deckLamp.light.intensity = B.deckLamp.base * k * dim;
      B.deckLamp.bulbMat.color.setRGB(1.0 * k, 0.85 * k, 0.62 * k);
      B.deckLamp.glow.material.opacity = 0.62 * k * dim;

      // angler lamp
      const A = B.angler;
      A.blink -= dt;
      if (A.blinksLeft > 0 && A.blink <= 0) {
        A.blink = 0.26;
        A.blinksLeft--;
        A.blinkOn = !A.blinkOn;
      }
      const baseT = A.target;
      let goal = baseT * (1 + 0.06 * Math.sin(t * 2.3));
      if (A.blinksLeft > 0 || (A.blink > 0 && A.blinkOn)) goal = A.blinkOn ? 1.0 : 0.04;
      A.lit = DL.damp(A.lit, goal, 16, dt);
      const lk = A.lit;
      A.light.intensity = 4.6 * lk * dim;
      A.glow.material.opacity = 0.85 * lk;
      A.glow.scale.setScalar(0.8 + 1.4 * lk);
      A.bulbMat.color.setRGB(0.25 + 0.75 * lk, 0.2 + 0.64 * lk, 0.12 + 0.4 * lk);

      // chime sway
      const C = B.chime;
      C.active = Math.max(0, C.active - dt);
      const sw = Math.sin(t * 0.9) * 0.03 + (C.active > 0 ? Math.sin(t * 5.2) * 0.16 * Math.min(1, C.active) : 0);
      C.sway = DL.damp(C.sway, sw, 3, dt);
      C.pivot.rotation.z = C.sway;
      C.pivot.rotation.x = Math.sin(t * 0.7 + 1.0) * 0.02 + (C.active > 0 ? Math.cos(t * 4.3) * 0.08 * Math.min(1, C.active) : 0);
      for (const s of C.strings) s.sg.rotation.z = Math.sin(t * s.w + s.ph) * 0.06 + C.sway * 2.2;
    };
    return B;
  };
})();
