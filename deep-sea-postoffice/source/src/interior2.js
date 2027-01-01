(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;
  DL.POS = DL.POS || {};

  DL.buildInterior2 = function (G, B) {
    const M = DL.M, TX = DL.TX;
    const FY = 5.6;
    const rnd = DL.rng(2468);

    const flat = (parent, tex, w, h, x, y, z, ry = 0, opts = {}) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), DL.std({ map: tex, rough: 0.85, env: 0.12, ...opts }));
      m.rotation.order = 'YXZ';
      m.rotation.y = Math.PI / 2 + ry;
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };

    // =================================================== writing desk group
    const DX = -4.6, DZ = -1.64, DTOP = 6.648;
    {
      // desk top + apron + legs
      DL.G(G, new T.BoxGeometry(0.74, 0.055, 2.0), DL.std({ map: DL.cloneTex(TX.walnut, 0.5, 1.6), color: 0xa8845c, rough: 0.42, env: 0.5 }), DX, DTOP - 0.0275, DZ);
      DL.G(G, new T.BoxGeometry(0.62, 0.16, 1.86), M.woodMid, DX, DTOP - 0.135, DZ);
      for (const dz of [-0.45, 0.45]) {
        DL.G(G, new T.PlaneGeometry(0.84, 0.12), M.woodDark, DX + 0.31, DTOP - 0.135, DZ + dz).rotation.y = Math.PI / 2;
        DL.G(G, new T.SphereGeometry(0.026, 8, 6), M.brassBright, DX + 0.34, DTOP - 0.135, DZ + dz);
      }
      for (const [lx, lz] of [[DX - 0.31, DZ - 0.92], [DX - 0.31, DZ + 0.92], [DX + 0.31, DZ - 0.92], [DX + 0.31, DZ + 0.92]]) {
        DL.G(G, new T.BoxGeometry(0.07, 0.95, 0.07), M.woodDark, lx, FY + 0.475, lz);
      }
      DL.G(G, new T.BoxGeometry(0.04, 0.06, 1.86), M.woodDark, DX - 0.31, FY + 0.2, DZ);

      // porthole on left wall
      const px = -4.985, py = 7.62, pz = DZ;
      const portTex = DL.tex(256, 256, (g, w, h) => {
        const gr = g.createRadialGradient(w * 0.46, h * 0.44, 6, w * 0.5, h * 0.5, w * 0.56);
        gr.addColorStop(0, '#fff0c8');
        gr.addColorStop(0.22, '#ffc27a');
        gr.addColorStop(0.5, '#c9743e');
        gr.addColorStop(0.75, '#3f6f86');
        gr.addColorStop(1, '#12283e');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        // sand floor
        g.fillStyle = 'rgba(224,196,140,0.85)';
        g.beginPath();
        g.moveTo(0, h * 0.72);
        for (let x = 0; x <= w; x += 12) g.lineTo(x, h * 0.72 + Math.sin(x * 0.045) * 10 + Math.sin(x * 0.02 + 1) * 6);
        g.lineTo(w, h);
        g.lineTo(0, h);
        g.fill();
        // starfish silhouette
        g.fillStyle = 'rgba(160,62,48,0.9)';
        const sx = w * 0.62, sy = h * 0.8;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 ? 7 : 19, a = (i / 10) * 6.283 - 1.2;
          g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.8);
        }
        g.closePath();
        g.fill();
        // bubbles
        g.strokeStyle = 'rgba(230,246,255,0.6)';
        g.lineWidth = 1.6;
        for (const [bx, by, br] of [[70, 150, 5], [88, 120, 3], [58, 100, 4], [180, 84, 3.5], [150, 60, 2.5]]) {
          g.beginPath();
          g.arc(bx, by, br, 0, 7);
          g.stroke();
        }
        // window grime
        const eg = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.52);
        eg.addColorStop(0, 'rgba(0,0,0,0)');
        eg.addColorStop(1, 'rgba(4,10,20,0.72)');
        g.fillStyle = eg;
        g.fillRect(0, 0, w, h);
      });
      const view = DL.G(G, new T.CircleGeometry(0.38, 36), new T.MeshBasicMaterial({ map: portTex }), px + 0.015, py, pz);
      view.rotation.y = Math.PI / 2;
      const frame = DL.G(G, new T.TorusGeometry(0.42, 0.075, 12, 36), M.brassOld, px + 0.03, py, pz);
      frame.rotation.y = Math.PI / 2;
      const inner = DL.G(G, new T.TorusGeometry(0.345, 0.022, 8, 32), M.brassBright, px + 0.045, py, pz);
      inner.rotation.y = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + 0.39;
        DL.G(G, new T.SphereGeometry(0.032, 8, 6), M.brassBright, px + 0.07, py + Math.sin(a) * 0.42, pz + Math.cos(a) * 0.42);
      }
      const glass = DL.G(G, new T.CircleGeometry(0.38, 32), new T.MeshPhysicalMaterial({ color: 0xcfe6f2, roughness: 0.05, transparent: true, opacity: 0.18, envMapIntensity: 2.0, clearcoat: 1 }), px + 0.06, py, pz);
      glass.rotation.y = Math.PI / 2;
      DL.billboard(G, DL.glowTex([[0, 'rgba(255,214,150,0.55)'], [0.4, 'rgba(255,170,100,0.22)'], [1, 'rgba(255,140,70,0)']]), 0xffb070, 1.9, px + 0.2, py, pz, { opacity: 0.5 });
      const pl = new T.PointLight(0xffb66a, 3.6, 5.0, 1.8);
      pl.position.set(px + 0.35, py, pz);
      G.add(pl);
      B.portLight = pl;
      B.portBase = 3.6;
      DL.POS.porthole = [px + 0.2, py, pz];

      // window sill
      DL.G(G, new T.BoxGeometry(0.3, 0.055, 1.24), M.woodMid, -4.84, 7.13, pz);
      const SY = 7.16;
      DL.G(G, new T.BoxGeometry(0.04, 0.016, 0.48), M.brassBright, -4.84, SY + 0.008, -2.08).rotation.y = 0.1;
      // magnifier
      const mg = DL.grp(G, -4.8, SY + 0.02, -1.5, 0.5);
      DL.G(mg, new T.TorusGeometry(0.065, 0.014, 6, 18), M.brassBright, 0, 0, 0).rotation.x = Math.PI / 2;
      DL.G(mg, new T.CircleGeometry(0.062, 18), M.glass, 0, 0, 0).rotation.x = -Math.PI / 2;
      DL.G(mg, new T.CylinderGeometry(0.013, 0.017, 0.14, 8), M.woodDark, 0.12, 0, 0).rotation.z = Math.PI / 2;
      // scissors
      const sc = DL.grp(G, -4.83, SY + 0.016, -1.23, 0.35);
      for (const s of [-1, 1]) {
        const b = DL.G(sc, new T.BoxGeometry(0.014, 0.008, 0.21), M.steel, s * 0.008, 0, -0.06);
        b.rotation.y = s * 0.1;
        const rg = DL.G(sc, new T.TorusGeometry(0.032, 0.008, 6, 14), M.brassOld, s * 0.026, 0, 0.075);
        rg.rotation.x = Math.PI / 2 + 0;
      }
      // blue glass block
      DL.G(G, new T.BoxGeometry(0.1, 0.11, 0.075), new T.MeshPhysicalMaterial({ color: 0x2a4eb0, roughness: 0.08, transparent: true, opacity: 0.78, emissive: 0x14285e, emissiveIntensity: 0.6, clearcoat: 1, envMapIntensity: 1.6 }), -4.86, SY + 0.056, -1.88);
      DL.G(G, new T.SphereGeometry(0.035, 10, 8), M.orange, -4.86, SY + 0.035, -1.88).scale.set(1, 0.5, 1);

      // half-finished letter
      const halfTex = DL.texHandPaper('见字如面。\n今晚的海很安静，\n连鲸都放轻了脚步。\n我想告诉你——', { w: 520, h: 640, size: 40, lh: 78, x: 54, y: 70, aged: true, seed: 44 });
      flat(G, halfTex, 0.44, 0.54, -4.64, DTOP + 0.004, -2.3, 0.06);
      // wet ink gleam
      DL.billboard(G, DL.glowTex([[0, 'rgba(140,190,255,0.75)'], [1, 'rgba(120,170,255,0)']]), 0x8fb8ff, 0.16, -4.6, DTOP + 0.03, -2.09, { opacity: 0.4, sy: 0.5 });
      // ink bottles
      const inks = [['夜海蓝', '#16246a', 0x18246a], ['琥珀棕', '#7a4218', 0x7a4218], ['星砂银', '#9aa2b0', 0xa8aeb8]];
      const bz = [-1.76, -1.54, -1.32];
      const bx = [-4.88, -4.82, -4.88];
      inks.forEach(([name, css, col], i) => {
        const g = DL.grp(G, bx[i], DTOP, bz[i]);
        DL.G(g, new T.CylinderGeometry(0.07, 0.078, 0.13, 14), M.glassInk, 0, 0.065, 0);
        DL.G(g, new T.CylinderGeometry(0.062, 0.068, 0.085, 14), DL.std({ color: col, rough: 0.2, env: 0.6, emissive: col, emissiveIntensity: 0.25 }), 0, 0.052, 0);
        DL.G(g, new T.CylinderGeometry(0.032, 0.04, 0.05, 10), M.glassInk, 0, 0.15, 0);
        DL.G(g, new T.CylinderGeometry(0.038, 0.038, 0.035, 10), M.woodDark, 0, 0.185, 0);
        const lb = DL.G(g, new T.PlaneGeometry(0.105, 0.062), DL.std({ map: DL.texInkLabel(name, css), rough: 0.7, env: 0.2 }), 0.082, 0.07, 0);
        lb.rotation.y = Math.PI / 2 - 0.25;
      });
      // quill standing in first bottle
      const quill = DL.grp(G, -4.87, DTOP + 0.08, -1.76);
      quill.rotation.set(0.12, 0.2, -0.3);
      DL.G(quill, new T.CylinderGeometry(0.008, 0.011, 0.66, 6), M.ceramic, 0, 0.33, 0);
      const f1 = DL.G(quill, new T.PlaneGeometry(0.17, 0.58), M.feather, 0.035, 0.5, 0);
      f1.rotation.y = Math.PI / 2;
      f1.rotation.z = 0.08;
      const f2 = DL.G(quill, new T.PlaneGeometry(0.11, 0.3), M.feather, 0.03, 0.28, 0);
      f2.rotation.y = Math.PI / 2;
      f2.rotation.z = 0.1;
      // fountain pen
      const pen = DL.grp(G, -4.46, DTOP + 0.028, -2.02, 0.55);
      DL.G(pen, new T.CylinderGeometry(0.024, 0.022, 0.3, 10), DL.std({ color: 0x1f4a3a, rough: 0.3, env: 0.6 }), 0, 0, 0).rotation.z = Math.PI / 2;
      DL.G(pen, new T.TorusGeometry(0.025, 0.007, 6, 14), M.brassBright, 0.05, 0, 0).rotation.y = Math.PI / 2;
      DL.G(pen, new T.ConeGeometry(0.022, 0.09, 8), M.brassBright, -0.2, 0, 0).rotation.z = Math.PI / 2;
      DL.G(pen, new T.CylinderGeometry(0.025, 0.025, 0.01, 10), M.brassBright, 0.16, 0, 0).rotation.z = Math.PI / 2;
      // flower press book
      DL.G(G, new T.BoxGeometry(0.36, 0.06, 0.46), M.leatherGreen, -4.62, DTOP + 0.032, -0.9).rotation.y = 0.08;
      const sprig = DL.grp(G, -4.62, DTOP + 0.07, -0.9, 0.08);
      for (let i = 0; i < 4; i++) {
        const lf = DL.G(sprig, new T.SphereGeometry(0.04, 6, 5), DL.std({ color: 0xc98a9a, rough: 0.8, env: 0.1 }), 0, 0.004, -0.06 + i * 0.04);
        lf.scale.set(0.5, 0.3, 1.0);
        lf.rotation.y = i % 2 ? 0.5 : -0.5;
      }
      // half-folded paper boat
      const boat = DL.grp(G, -4.44, DTOP + 0.03, -2.56, 0.5);
      const paperM = M.paper.clone();
      paperM.side = T.DoubleSide;
      const h1 = DL.G(boat, new T.PlaneGeometry(0.26, 0.11), paperM, 0.045, 0.03, 0);
      h1.rotation.set(0, Math.PI / 2, -1.0);
      const h2 = DL.G(boat, new T.PlaneGeometry(0.26, 0.11), paperM, -0.045, 0.03, 0);
      h2.rotation.set(0, Math.PI / 2, 1.0);
      const sail = DL.G(boat, new T.ConeGeometry(0.075, 0.15, 3), paperM, 0, 0.12, 0);
      sail.scale.set(0.55, 1, 1);

      // ------ wax seal set
      const wx = -4.36, wz = -1.14;
      const wg = DL.grp(G, wx, DTOP, wz);
      DL.G(wg, new T.CylinderGeometry(0.105, 0.115, 0.022, 20), M.brassOld, 0, 0.011, 0);
      DL.G(wg, new T.CylinderGeometry(0.15, 0.155, 0.012, 20), M.brassOld, 0.02, 0.006, -0.02);
      DL.G(wg, new T.CylinderGeometry(0.042, 0.046, 0.2, 14), M.waxWhite, 0.02, 0.12, -0.02);
      const flameMat = new T.MeshBasicMaterial({ color: new T.Color('#ffdca6') });
      const flame = DL.G(wg, new T.ConeGeometry(0.026, 0.085, 8), flameMat, 0.02, 0.27, -0.02);
      flame.position.y = 0.265;
      const fGlow = DL.billboard(wg, DL.glowTex([[0, 'rgba(255,225,170,1)'], [0.3, 'rgba(255,180,100,0.55)'], [1, 'rgba(255,140,60,0)']]), 0xffa050, 0.75, 0.02, 0.27, -0.02, { opacity: 0.75 });
      const fLight = new T.PointLight(0xffa050, 1.8, 2.8, 2);
      fLight.position.set(0.02, 0.34, 0.02);
      wg.add(fLight);
      // melting spoon (resting across, tilt on activation)
      const spoon = DL.grp(wg, 0.1, 0.16, 0.06, 0.5);
      const cup = new T.Mesh(new T.SphereGeometry(0.052, 12, 8, 0, 6.283, Math.PI * 0.5, Math.PI * 0.5), M.copperPlain.clone());
      cup.material.side = T.DoubleSide;
      cup.scale.set(1, 0.6, 1);
      cup.position.set(-0.07, 0, 0);
      spoon.add(cup);
      DL.G(spoon, new T.BoxGeometry(0.2, 0.01, 0.02), M.copperPlain, 0.07, 0.01, 0).rotation.z = 0.28;
      DL.G(spoon, new T.BoxGeometry(0.1, 0.016, 0.03), M.woodDark, 0.2, 0.04, 0);
      // wax sticks
      [[M.waxRed, 0.02], [M.waxGreen, -0.04], [M.waxWhite, 0.07]].forEach(([m, dy], i) => {
        const st = DL.G(wg, new T.BoxGeometry(0.11, 0.018, 0.024), m, -0.08 - i * 0.012, 0.012 + i * 0.014, 0.1 + i * 0.028);
        st.rotation.y = 0.2 + i * 0.35;
      });
      // seal stamp
      const seal = DL.grp(wg, 0.12, 0.02, -0.12, 0.6);
      DL.G(seal, new T.CylinderGeometry(0.045, 0.048, 0.09, 16), M.brassBright, 0, 0.045, 0);
      DL.G(seal, new T.TorusGeometry(0.022, 0.01, 6, 12), M.brassBright, 0, 0.1, 0);
      DL.G(seal, new T.SphereGeometry(0.036, 12, 10), M.woodDark, 0, 0.145, 0);
      // sealed envelope
      const envg = DL.grp(wg, -0.09, 0.012, -0.14, -0.35);
      DL.G(envg, new T.BoxGeometry(0.27, 0.01, 0.185), M.paperOld, 0, 0.005, 0);
      DL.G(envg, new T.BoxGeometry(0.27, 0.012, 0.02), M.paper, 0, 0.008, -0.082).rotation.x = 0.25;
      const blob = DL.G(envg, new T.SphereGeometry(0.04, 12, 8), M.waxRed, 0, 0.014, 0.01);
      blob.scale.set(1, 0.36, 1);
      // falling wax drop (hidden)
      const drop = DL.G(wg, new T.SphereGeometry(0.02, 8, 6), new T.MeshBasicMaterial({ color: new T.Color('#ff7a50') }), 0, 0, 0);
      drop.scale.setScalar(0.001);
      B.wax = { wg, flame, flameMat, fGlow, fLight, spoon, drop, seal, blob, base: 1.8, t: -1, dropY: DTOP, sealBaseY: seal.position.y };
      DL.POS.wax = [wx, DTOP + 0.2, wz];
    }

    // =================================================== bench group
    {
      const bx = -4.72, bz0 = 0.35, bz1 = 2.45, bzc = (bz0 + bz1) / 2, bl = bz1 - bz0;
      DL.G(G, new T.BoxGeometry(0.54, 0.07, bl), M.woodMid, bx, 6.06, bzc);
      DL.G(G, new T.BoxGeometry(0.06, 0.62, bl), M.woodMid, -4.955, 6.46, bzc);
      for (const ez of [bz0 + 0.04, bz1 - 0.04]) {
        DL.G(G, new T.BoxGeometry(0.5, 0.06, 0.08), M.woodMid, bx - 0.02, 6.42, ez);
        DL.G(G, new T.BoxGeometry(0.06, 0.38, 0.06), M.woodDark, bx + 0.2, 6.24, ez);
      }
      for (const lz of [bz0 + 0.06, bz1 - 0.06]) {
        DL.G(G, new T.BoxGeometry(0.06, 0.44, 0.06), M.woodDark, bx - 0.22, 5.82, lz);
        DL.G(G, new T.BoxGeometry(0.06, 0.44, 0.06), M.woodDark, bx + 0.22, 5.82, lz);
      }
      DL.G(G, new T.BoxGeometry(0.46, 0.04, bl - 0.3), M.woodDark, bx, 5.78, bzc);
      // cushions
      DL.G(G, new T.BoxGeometry(0.42, 0.1, 0.4), M.clothPlaid, bx, 6.245, 0.86).rotation.y = 0.05;
      DL.G(G, new T.BoxGeometry(0.42, 0.1, 0.4), M.clothIndigo, bx, 6.245, 1.74);
      DL.G(G, new T.BoxGeometry(0.08, 0.34, 0.4), M.clothPlaid, -4.9, 6.44, 0.86).rotation.z = -0.18;
      DL.G(G, new T.BoxGeometry(0.08, 0.34, 0.4), M.clothIndigo, -4.9, 6.44, 1.74).rotation.z = -0.18;
      // shawl draped over armrest + hanging
      DL.G(G, new T.BoxGeometry(0.46, 0.045, 0.26), M.clothCream, bx - 0.02, 6.475, bz0 + 0.12);
      DL.G(G, new T.BoxGeometry(0.045, 0.4, 0.26), M.clothCream, bx + 0.22, 6.27, bz0 + 0.12);
      DL.G(G, new T.BoxGeometry(0.05, 0.05, 0.28), M.clothCream, -4.955, 6.75, bz0 + 0.12);
      // yarn ball + trailing thread
      const yb = DL.G(G, new T.SphereGeometry(0.1, 12, 10), M.knit, bx + 0.06, 6.295 + 0.1, 1.28);
      [[0.02, 0.2, -0.5], [-0.1, 0.3, 0.3]].forEach(([ry2, rs, rz2]) => {
        const band = DL.G(yb, new T.TorusGeometry(0.1, 0.012, 5, 16), M.clothCream, 0, 0, 0);
        band.rotation.set(rz2, ry2, rs);
      });
      const threadCurve = new T.CatmullRomCurve3([new T.Vector3(bx + 0.06, 6.31, 1.38), new T.Vector3(bx + 0.02, 6.22, 1.7), new T.Vector3(bx + 0.06, 6.26, 1.95), new T.Vector3(bx + 0.02, 6.32, 2.08)]);
      DL.G(G, new T.TubeGeometry(threadCurve, 14, 0.012, 5), M.clothCream, 0, 0, 0);
      // sewing basket
      const sb = DL.grp(G, -4.66, 6.2, 2.12);
      DL.G(sb, new T.CylinderGeometry(0.17, 0.14, 0.16, 16, 1, true), DL.std({ color: 0x8f7a52, rough: 0.92, env: 0.1, side: T.DoubleSide }), 0, 0.08, 0);
      DL.G(sb, new T.CircleGeometry(0.14, 16), M.woodDark, 0, 0.01, 0).rotation.x = -Math.PI / 2;
      DL.G(sb, new T.TorusGeometry(0.17, 0.02, 6, 18), M.rope, 0, 0.16, 0).rotation.x = Math.PI / 2;
      DL.G(sb, new T.SphereGeometry(0.055, 10, 8), M.clothRed, 0.04, 0.15, 0.02);
      DL.G(sb, new T.CylinderGeometry(0.03, 0.03, 0.07, 10), M.clothCream, -0.06, 0.12, -0.04);
      DL.G(sb, new T.CylinderGeometry(0.03, 0.03, 0.07, 10), M.clothIndigo, -0.02, 0.12, 0.07);
      DL.G(sb, new T.CylinderGeometry(0.005, 0.005, 0.22, 5), M.silver, 0.09, 0.2, -0.05).rotation.z = 0.35;
      // umbrella leaning in corner
      const um = DL.grp(G, -4.83, 6.05, 2.55);
      um.rotation.set(0.1, 0.3, -0.16);
      const umMat = DL.std({ color: 0xa8482e, rough: 0.72, env: 0.2 });
      DL.G(um, new T.ConeGeometry(0.085, 1.05, 12), umMat, 0, 0.62, 0);
      for (const yy of [0.3, 0.66, 0.96]) DL.G(um, new T.TorusGeometry(0.083 * (1 - yy / 1.6), 0.012, 5, 14), M.woodDark, 0, yy, 0).rotation.x = Math.PI / 2;
      DL.G(um, new T.ConeGeometry(0.022, 0.1, 8), M.brassOld, 0, 1.19, 0);
      DL.G(um, new T.CylinderGeometry(0.024, 0.028, 0.24, 8), M.woodDark, 0, 0.06, 0);
      // letter waiting for its owner
      const waitTex = DL.tex(256, 180, (g, w, h) => {
        g.fillStyle = '#e2d8bc';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(120,100,70,0.5)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(w / 2, h * 0.55);
        g.lineTo(w, 0);
        g.stroke();
        g.fillStyle = 'rgba(36,40,70,0.88)';
        g.font = `bold 28px ${DL.F_KAI}`;
        g.textAlign = 'center';
        g.fillText('致 还没回来的人', w / 2, 128);
        g.font = `18px ${DL.F_KAI}`;
        g.fillText('邮局代收 · 等你来取', w / 2, 158);
      });
      const wl = DL.G(G, new T.PlaneGeometry(0.3, 0.21), DL.std({ map: waitTex, rough: 0.8, env: 0.15 }), -4.86, 6.355, 1.32);
      wl.rotation.set(-0.22, Math.PI / 2 - 0.12, 0);
      // newspaper
      const npTex = DL.texNewspaper();
      flat(G, npTex, 0.42, 0.52, -4.7, 6.2, 2.24, -0.25, { roughness: 0.9 });
      // postman satchel? (already at counter) skip
      DL.POS.bench = [bx, 6.5, 1.4];
    }

    // =================================================== lost & found cubbies
    {
      const ux = -4.86, uz = 3.62, uy = 7.32;
      DL.G(G, new T.BoxGeometry(0.03, 0.94, 1.1), M.woodDark, -4.985, uy, uz);
      const ug = DL.grp(G, ux, uy, uz);
      const W = 1.06, H = 0.9, cells = 2, rows = 3, cw = W / cells, ch = H / rows;
      for (const y of [-H / 2, -H / 2 + ch, -H / 2 + 2 * ch, H / 2]) DL.G(ug, new T.BoxGeometry(0.22, 0.035, W + 0.06), M.woodMid, 0, y, 0);
      for (const z of [-W / 2, 0, W / 2]) DL.G(ug, new T.BoxGeometry(0.22, H, 0.035), M.woodMid, 0, 0, z);
      const lostItems = ['一只手套', '一把钥匙', '半张照片', '一颗弹珠', '一枚顶针', '一个小铃铛'];
      const photoTex = DL.tex(128, 128, (g, w, h) => {
        g.fillStyle = '#cdbb9a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(60,72,86,0.7)';
        g.fillRect(10, 12, w - 20, h - 40);
        g.fillStyle = 'rgba(230,214,180,0.9)';
        g.beginPath();
        g.arc(50, 54, 12, 0, 7);
        g.fill();
        g.fillRect(40, 66, 22, 26);
        g.beginPath();
        g.arc(84, 60, 9, 0, 7);
        g.fill();
        g.fillRect(76, 68, 18, 24);
        g.fillStyle = 'rgba(240,228,200,0.92)';
        g.beginPath();
        g.moveTo(w, 0);
        g.lineTo(w - 34, 30);
        g.lineTo(w - 12, 52);
        g.lineTo(w - 40, 80);
        g.lineTo(w, 96);
        g.fill();
      });
      let k = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cells; c++) {
          const cz = -W / 2 + (c + 0.5) * cw, cy = -H / 2 + (r + 0.5) * ch;
          const cg = DL.grp(ug, 0, cy, cz);
          const lb = DL.G(cg, new T.PlaneGeometry(0.36, 0.09), new T.MeshStandardMaterial({ map: DL.texSmallLabel('失物 ' + (k + 1), { seed: 90 + k, size: 38 }), roughness: 0.5, metalness: 0.3, envMapIntensity: 0.6 }), 0.108, -ch / 2 + 0.07, 0);
          lb.rotation.y = Math.PI / 2;
          const itemMat = M.ironDark;
          if (k === 0) {
            DL.G(cg, new T.SphereGeometry(0.05, 10, 8), M.knit, 0, 0.02, -0.02).scale.set(1, 1.1, 0.9);
            DL.G(cg, new T.BoxGeometry(0.05, 0.1, 0.06), M.knit, 0, 0.05, 0.03);
          } else if (k === 1) {
            const key = DL.grp(cg, 0, 0.02, 0, 0.4);
            DL.G(key, new T.TorusGeometry(0.035, 0.012, 6, 14), M.brassOld, 0, 0, -0.06).rotation.y = Math.PI / 2;
            DL.G(key, new T.BoxGeometry(0.016, 0.016, 0.12), M.brassOld, 0, 0, 0.02);
            DL.G(key, new T.BoxGeometry(0.016, 0.04, 0.02), M.brassOld, 0, -0.02, 0.06);
            DL.G(key, new T.BoxGeometry(0.016, 0.03, 0.02), M.brassOld, 0, -0.015, 0.025);
          } else if (k === 2) {
            const ph = DL.G(cg, new T.PlaneGeometry(0.14, 0.14), DL.std({ map: photoTex, rough: 0.8, env: 0.15 }), 0.01, 0.0, 0);
            ph.rotation.set(-0.2, Math.PI / 2, 0.1);
          } else if (k === 3) {
            DL.G(cg, new T.SphereGeometry(0.035, 12, 10), new T.MeshPhysicalMaterial({ color: 0x4f8fd0, roughness: 0.05, transparent: true, opacity: 0.8, clearcoat: 1, envMapIntensity: 1.6 }), 0, 0.0, 0);
          } else if (k === 4) {
            DL.G(cg, new T.CylinderGeometry(0.03, 0.036, 0.06, 12), M.brassOld, 0, 0.0, 0);
          } else {
            DL.G(cg, new T.SphereGeometry(0.04, 12, 10), M.brassOld, 0, 0.0, 0);
            DL.G(cg, new T.TorusGeometry(0.016, 0.006, 5, 10), M.brassBright, 0, 0.05, 0);
            DL.G(cg, new T.SphereGeometry(0.014, 8, 6), M.brassBright, 0, -0.035, 0);
          }
          k++;
        }
      }
      // small brass plate above cubbies
      const t = DL.texPlaque({ w: 384, h: 96, seed: 61, lines: [{ t: '失 物 招 领', size: 58, x: 192, y: 50, color: 'rgba(255,236,190,0.94)' }] });
      const pl = DL.G(G, new T.PlaneGeometry(0.86, 0.21), DL.std({ map: t, rough: 0.4, metal: 0.7, env: 0.8 }), -4.8, 7.94, uz);
      pl.rotation.y = Math.PI / 2;
      DL.POS.lost = [ux, uy, uz];
    }

    // =================================================== low table + music box + anemone
    {
      const tx = -4.24, tz = 2.98, ttop = 6.02;
      DL.G(G, new T.BoxGeometry(0.78, 0.06, 0.74), M.woodMid, tx, ttop - 0.03, tz);
      for (const [lx, lz] of [[-0.32, -0.3], [-0.32, 0.3], [0.32, -0.3], [0.32, 0.3]]) DL.G(G, new T.BoxGeometry(0.055, 0.39, 0.055), M.woodDark, tx + lx, FY + 0.195, tz + lz);
      DL.G(G, new T.BoxGeometry(0.6, 0.04, 0.04), M.woodDark, tx, FY + 0.12, tz);

      // music box
      const mb = DL.grp(G, -4.32, ttop, 2.82, 0.14);
      DL.G(mb, new T.BoxGeometry(0.38, 0.15, 0.27), DL.std({ map: DL.cloneTex(TX.walnut, 0.4, 0.3), color: 0xa07248, rough: 0.4, env: 0.5 }), 0, 0.075, 0);
      DL.G(mb, new T.BoxGeometry(0.39, 0.03, 0.28), M.woodDark, 0, 0.165, 0);
      for (const [cx, cz] of [[-0.185, -0.13], [0.185, -0.13], [-0.185, 0.13], [0.185, 0.13]]) DL.G(mb, new T.BoxGeometry(0.03, 0.16, 0.03), M.brassOld, cx, 0.075, cz);
      const inlay = DL.tex(128, 96, (g, w, h) => {
        g.fillStyle = '#4a2e1a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#e2b872';
        g.lineWidth = 3;
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const th = i * 0.32;
          const r = 4 + 1.6 * Math.exp(0.27 * th);
          const x = w * 0.46 + Math.cos(th) * r, y = h * 0.52 + Math.sin(th) * r;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      });
      const il = DL.G(mb, new T.PlaneGeometry(0.3, 0.19), DL.std({ map: inlay, rough: 0.45, env: 0.4 }), 0, 0.182, 0);
      il.rotation.x = -Math.PI / 2;
      // crank
      const crank = DL.grp(mb, 0.19, 0.08, 0.04);
      DL.G(crank, new T.CylinderGeometry(0.012, 0.012, 0.07, 6), M.brassBright, 0.035, 0, 0).rotation.z = Math.PI / 2;
      DL.G(crank, new T.BoxGeometry(0.018, 0.055, 0.018), M.brassBright, 0.075, 0.02, 0);
      DL.G(crank, new T.CylinderGeometry(0.02, 0.02, 0.05, 8), M.woodDark, 0.075, 0.045, 0).rotation.x = Math.PI / 2;
      // keyhole + lid seam
      DL.G(mb, new T.SphereGeometry(0.012, 6, 5), M.brassBright, 0, 0.12, 0.137);
      B.musicbox = { mb, crank, playing: 0, crankA: 0, notes: [], noteT: 0 };
      DL.POS.musicbox = [-4.32, ttop + 0.2, 2.82];
      {
        const noteTex = DL.tex(64, 64, (g) => {
          g.clearRect(0, 0, 64, 64);
          g.fillStyle = '#ffe4b0';
          g.beginPath();
          g.ellipse(22, 46, 11, 8, -0.42, 0, 6.3);
          g.fill();
          g.fillRect(30, 12, 5, 36);
          g.beginPath();
          g.moveTo(35, 12);
          g.quadraticCurveTo(54, 16, 51, 34);
          g.quadraticCurveTo(48, 23, 35, 23);
          g.fill();
        });
        const nrnd = DL.rng(888);
        for (let i = 0; i < 8; i++) {
          const sp = DL.billboard(G, noteTex, 0xffe4b0, 0.24, -4.32, ttop + 0.35, 2.82, { opacity: 0, sx: 0.8 });
          B.musicbox.notes.push({ sp, t: 1, ox: DL.rr(nrnd, -0.12, 0.12), oz: DL.rr(nrnd, -0.1, 0.1), ph: nrnd() * 6.28, spd: DL.rr(nrnd, 0.3, 0.42) });
        }
        B.musicbox.pos = [-4.32, ttop + 0.32, 2.82];
      }

      // cookies plate
      const ck = DL.grp(G, -3.98, ttop, 2.76);
      DL.G(ck, new T.CylinderGeometry(0.105, 0.085, 0.018, 18), M.ceramic, 0, 0.009, 0);
      for (const [x, y, z, r] of [[-0.03, 0.028, 0, 0.2], [0.035, 0.028, 0.03, -0.4], [0.0, 0.048, -0.02, 0.9]]) {
        const c = DL.G(ck, new T.CylinderGeometry(0.048, 0.048, 0.018, 12), M.bread, x, y, z);
        c.rotation.z = r * 0.15;
        for (let k = 0; k < 3; k++) DL.G(c, new T.SphereGeometry(0.007, 5, 4), M.woodDark, Math.cos(k * 2.1) * 0.022, 0.01, Math.sin(k * 2.1) * 0.022);
      }

      // anemone (夜合海葵花)
      const ax = -4.04, az = 3.14, ay = ttop + 0.1;
      DL.G(G, new T.CylinderGeometry(0.075, 0.055, 0.1, 14), M.ceramicBlue, ax, ttop + 0.05, az);
      DL.G(G, new T.TorusGeometry(0.075, 0.012, 6, 16), M.ceramic, ax, ttop + 0.1, az).rotation.x = Math.PI / 2;
      const ag = DL.grp(G, ax, ay + 0.01, az);
      const petalMat = new T.MeshPhysicalMaterial({ color: 0xff9fb2, roughness: 0.32, transparent: true, opacity: 0.82, emissive: 0xff6f8c, emissiveIntensity: 0.22, side: T.DoubleSide, clearcoat: 0.6, envMapIntensity: 0.8, depthWrite: false });
      const petalGeo = new T.SphereGeometry(0.03, 8, 6);
      const petals = [];
      const mkRing = (n, r0, len, aOpen, aClose, off) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 + off;
          const pv = DL.grp(ag, 0, 0, 0);
          pv.rotation.y = -a;
          const p = DL.G(pv, petalGeo, petalMat, r0 + len * 0.5, 0, 0);
          p.scale.set(len / 0.06 * 1.25, 0.55, 0.16);
          petals.push({ pv, aOpen, aClose, ph: i });
        }
      };
      mkRing(9, 0.035, 0.155, 0.28, 1.28, 0);
      mkRing(9, 0.02, 0.115, 0.72, 1.42, 0.35);
      DL.G(ag, new T.SphereGeometry(0.035, 10, 8), new T.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xffb060, emissiveIntensity: 0.9, roughness: 0.4 }), 0, 0.02, 0);
      const aeGlow = DL.billboard(ag, DL.glowTex([[0, 'rgba(255,190,200,0.8)'], [0.5, 'rgba(255,130,150,0.3)'], [1, 'rgba(255,110,130,0)']]), 0xff8fa3, 0.55, 0, 0.06, 0, { opacity: 0.4 });
      B.anemone = { ag, petals, close: 0, target: 0, hold: 0, near: 0, glow: aeGlow, petalMat };
      DL.POS.anemone = [ax, ay + 0.1, az];
    }

    // =================================================== tea corner
    {
      const stx = -4.7, stz = -4.13;
      DL.G(G, new T.BoxGeometry(0.52, 0.5, 0.48), M.ironDark, stx, FY + 0.25, stz);
      for (const [lx, lz] of [[-0.21, -0.19], [0.21, -0.19], [-0.21, 0.19], [0.21, 0.19]]) DL.G(G, new T.BoxGeometry(0.06, 0.1, 0.06), M.iron, stx + lx, FY + 0.05, stz + lz);
      // stove top plate + fire door
      DL.G(G, new T.BoxGeometry(0.56, 0.04, 0.52), M.iron, stx, FY + 0.52, stz);
      DL.G(G, new T.BoxGeometry(0.02, 0.18, 0.26), M.iron, stx + 0.265, FY + 0.28, stz).rotation.z = 0;
      DL.G(G, new T.BoxGeometry(0.03, 0.13, 0.2), new T.MeshBasicMaterial({ color: new T.Color('#ff8a3a') }), stx + 0.263, FY + 0.27, stz);
      const emberG = DL.billboard(G, DL.glowTex([[0, 'rgba(255,170,90,0.95)'], [0.4, 'rgba(255,110,40,0.45)'], [1, 'rgba(255,80,20,0)']]), 0xff7a30, 0.95, stx + 0.33, FY + 0.27, stz, { opacity: 0.7 });
      const fireLight = new T.PointLight(0xff7a30, 2.6, 3.8, 1.8);
      fireLight.position.set(stx + 0.42, FY + 0.3, stz + 0.15);
      G.add(fireLight);
      // pipe
      DL.G(G, new T.CylinderGeometry(0.055, 0.055, 3.1, 10), M.iron, -4.86, FY + 2.06, -4.35);
      DL.G(G, new T.TorusGeometry(0.08, 0.055, 6, 12, Math.PI / 2), M.iron, -4.86, FY + 0.56, -4.27).rotation.y = Math.PI / 2;
      DL.G(G, new T.CylinderGeometry(0.08, 0.08, 0.05, 10), M.iron, -4.86, FY + 0.54, -4.35);
      // kettle
      const kg = DL.grp(G, stx + 0.04, FY + 0.54, stz + 0.02);
      const kb = DL.G(kg, new T.SphereGeometry(0.165, 20, 14), M.copperPatch, 0, 0.13, 0);
      kb.scale.set(1.05, 0.82, 1.05);
      DL.G(kg, new T.CylinderGeometry(0.075, 0.085, 0.03, 14), M.copperPlain, 0, 0.27, 0);
      DL.G(kg, new T.SphereGeometry(0.028, 10, 8), M.woodDark, 0, 0.3, 0);
      const spCurve = new T.CatmullRomCurve3([new T.Vector3(0.13, 0.13, 0.05), new T.Vector3(0.2, 0.18, 0.07), new T.Vector3(0.26, 0.29, 0.09), new T.Vector3(0.3, 0.36, 0.1)]);
      DL.G(kg, new T.TubeGeometry(spCurve, 14, 0.03, 8), M.copperPlain, 0, 0, 0);
      DL.G(kg, new T.TorusGeometry(0.035, 0.018, 6, 12), M.copperPlain, 0.3, 0.36, 0.1);
      // whale-tail spout flukes
      for (const s of [-1, 1]) {
        const fl = DL.G(kg, new T.ConeGeometry(0.045, 0.1, 6), M.brassBright, 0.3 + s * 0.035, 0.4, 0.1);
        fl.rotation.z = s * -0.85;
        fl.scale.set(1, 1, 0.32);
      }
      // handle
      const hd = DL.G(kg, new T.TorusGeometry(0.13, 0.018, 8, 18, Math.PI), M.copperPlain, 0, 0.2, 0);
      hd.rotation.y = Math.PI / 2;
      DL.G(kg, new T.CylinderGeometry(0.024, 0.024, 0.12, 8), M.woodDark, 0, 0.34, -0.02).rotation.x = 0;
      const spoutTip = new T.Vector3(stx + 0.04 + 0.3, FY + 0.54 + 0.4, stz + 0.02 + 0.1);
      B.kettle = { kg, spoutTip, puffs: [], rings: [], fireLight, emberG, base: 2.6 };
      // steam puff pool
      const puffTex = DL.glowTex([[0, 'rgba(240,244,250,0.85)'], [0.5, 'rgba(220,230,245,0.3)'], [1, 'rgba(210,225,245,0)']]);
      for (let i = 0; i < 7; i++) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: puffTex, transparent: true, opacity: 0, depthWrite: false, color: 0xe8eef8 }));
        sp.scale.setScalar(0.2);
        G.add(sp);
        B.kettle.puffs.push({ sp, t: i / 7, dur: DL.rr(rnd, 2.2, 3.2), drift: DL.rr(rnd, -0.1, 0.1) });
      }
      const ringTex = DL.ringTex('235,244,255', 0.2);
      for (let i = 0; i < 3; i++) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: ringTex, transparent: true, opacity: 0, depthWrite: false, color: 0xdcecff, blending: T.AdditiveBlending }));
        sp.scale.setScalar(0.2);
        G.add(sp);
        B.kettle.rings.push({ sp, t: i / 3, dur: 2.8, ph: i * 2.1 });
      }
      DL.POS.kettle = [stx + 0.04, FY + 0.8, stz + 0.02];

      // coal bucket
      const cb = DL.grp(G, -4.28, FY, -3.66);
      DL.G(cb, new T.CylinderGeometry(0.15, 0.13, 0.3, 14, 1, true), M.iron.clone(), 0, 0.15, 0).material.side = T.DoubleSide;
      DL.G(cb, new T.CylinderGeometry(0.13, 0.13, 0.02, 14), M.ironDark, 0, 0.01, 0);
      DL.G(cb, new T.TorusGeometry(0.15, 0.014, 6, 16), M.iron, 0, 0.3, 0).rotation.x = Math.PI / 2;
      DL.G(cb, new T.TorusGeometry(0.15, 0.012, 5, 14, Math.PI), M.iron, 0, 0.3, 0).rotation.y = 0.4;
      for (let i = 0; i < 5; i++) {
        const c = DL.G(cb, new T.IcosahedronGeometry(0.055, 0), M.ironDark, DL.rr(rnd, -0.07, 0.07), 0.29 + rnd() * 0.05, DL.rr(rnd, -0.07, 0.07));
        c.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      }

      // tea shelves on back wall
      const shx = -3.95;
      for (const sy of [7.1, 7.62]) {
        DL.G(G, new T.BoxGeometry(1.06, 0.04, 0.2), M.woodMid, shx, sy, -4.4);
        for (const bx of [-0.42, 0, 0.42]) DL.G(G, new T.BoxGeometry(0.04, 0.14, 0.12), M.woodDark, shx + bx, sy - 0.09, -4.44);
      }
      // tea tin
      const tin = DL.grp(G, -4.32, 7.12, -4.4);
      DL.G(tin, new T.CylinderGeometry(0.085, 0.085, 0.2, 16), DL.std({ color: 0x2f6a66, rough: 0.45, env: 0.5 }), 0, 0.1, 0);
      DL.G(tin, new T.CylinderGeometry(0.09, 0.09, 0.03, 16), M.brassOld, 0, 0.21, 0);
      const tinTex = DL.texTextCard([{ t: '海带茶', size: 60, y: 78 }, { t: '安神', size: 44, y: 148, color: 'rgba(240,214,150,0.9)' }], { w: 200, h: 220, bg: '#e6dcc2' });
      DL.G(tin, new T.PlaneGeometry(0.13, 0.14), DL.std({ map: tinTex, rough: 0.6, env: 0.2 }), 0, 0.1, 0.087);
      // teapot + cups on lower shelf
      const tp = DL.grp(G, -4.02, 7.12, -4.4);
      DL.G(tp, new T.SphereGeometry(0.1, 16, 12), M.ceramicBlue, 0, 0.095, 0).scale.set(1, 0.9, 1);
      DL.G(tp, new T.CylinderGeometry(0.05, 0.06, 0.025, 12), M.ceramicBlue, 0, 0.19, 0);
      DL.G(tp, new T.SphereGeometry(0.022, 8, 6), M.ceramicBlue, 0, 0.215, 0);
      DL.G(tp, new T.ConeGeometry(0.026, 0.1, 8), M.ceramicBlue, 0.11, 0.12, 0).rotation.z = -0.8;
      DL.G(tp, new T.TorusGeometry(0.055, 0.014, 6, 14, Math.PI * 1.2), M.ceramicBlue, -0.1, 0.1, 0).rotation.z = 1.2;
      for (let i = 0; i < 3; i++) {
        const cup = DL.grp(G, -3.74, 7.12 + (i === 2 ? 0.05 : i * 0.0), -4.4 + (i === 1 ? 0.13 : 0), 0.4 * i);
        DL.G(cup, new T.CylinderGeometry(0.045, 0.03, 0.055, 12), M.ceramic, 0, 0.028, 0);
        DL.G(cup, new T.CylinderGeometry(0.036, 0.036, 0.006, 12), DL.std({ color: 0x9a6a2a, rough: 0.3, env: 0.5 }), 0, 0.05, 0);
      }
      // upper shelf: honey jar + bowl stack + small honey dipper
      const hj = DL.grp(G, -4.3, 7.64, -4.4);
      DL.G(hj, new T.SphereGeometry(0.075, 14, 10), M.honey, 0, 0.07, 0);
      DL.G(hj, new T.CylinderGeometry(0.03, 0.035, 0.05, 10), M.glassInk, 0, 0.15, 0);
      DL.G(hj, new T.CylinderGeometry(0.035, 0.035, 0.03, 10), M.cork, 0, 0.185, 0);
      for (let i = 0; i < 3; i++) {
        const bw = DL.G(G, new T.SphereGeometry(0.085, 14, 8, 0, 6.283, Math.PI * 0.5, Math.PI * 0.5), M.ceramic, -3.96, 7.66 + i * 0.03, -4.4);
        bw.scale.set(1, 0.5, 1);
      }
      DL.G(G, new T.CylinderGeometry(0.05, 0.045, 0.16, 12), DL.std({ color: 0x8a5a30, rough: 0.6, env: 0.3 }), -3.72, 7.72, -4.42);
      DL.G(G, new T.BoxGeometry(0.16, 0.02, 0.2), M.clothPlaid, -3.72, 7.64, -4.36);
    }

    // =================================================== hanging dried kelp bundle
    {
      const g = DL.grp(G, -1.95, 9.15, -4.05);
      DL.G(g, new T.CylinderGeometry(0.012, 0.012, 0.35, 5), M.rope, 0, -0.17, 0);
      const kMat = DL.std({ color: 0x6a7a34, rough: 0.85, env: 0.1, side: T.DoubleSide });
      for (let i = 0; i < 4; i++) {
        const k = DL.G(g, new T.PlaneGeometry(0.1, 0.72 + i * 0.08), kMat, -0.07 + i * 0.045, -0.7 - i * 0.03, 0.03 * Math.sin(i * 2));
        k.rotation.y = 0.6 + i * 0.5;
        k.rotation.z = 0.05 * (i - 1.5);
      }
      B.kelpBundle = g;
    }

    // =================================================== 7 float string lights
    {
      const pts = [new T.Vector3(-4.98, 9.05, -2.1), new T.Vector3(-2.4, 8.72, -1.5), new T.Vector3(0.2, 8.62, -0.4), new T.Vector3(2.6, 8.74, 0.9), new T.Vector3(4.95, 9.08, 2.3)];
      const curve = new T.CatmullRomCurve3(pts);
      DL.G(G, new T.TubeGeometry(curve, 40, 0.012, 5), M.ironDark, 0, 0, 0);
      const glowT = DL.glowTex([[0, 'rgba(255,225,180,0.95)'], [0.3, 'rgba(255,185,110,0.5)'], [0.65, 'rgba(255,150,70,0.12)'], [1, 'rgba(255,140,60,0)']]);
      B.strings = [];
      const ts = [0.1, 0.22, 0.34, 0.47, 0.6, 0.73, 0.88];
      ts.forEach((u, i) => {
        const p = curve.getPoint(u);
        const g = DL.grp(G, p.x, p.y, p.z);
        const len = 0.22 + (i % 3) * 0.12;
        DL.G(g, new T.CylinderGeometry(0.008, 0.008, len, 5), M.ironDark, 0, -len / 2, 0);
        DL.G(g, new T.ConeGeometry(0.05, 0.06, 8), M.brassOld, 0, -len - 0.01, 0);
        const bm = new T.MeshStandardMaterial({ color: 0xffe8c8, emissive: 0xffc27a, emissiveIntensity: 2.0, roughness: 0.5 });
        DL.G(g, new T.SphereGeometry(0.115, 12, 10), bm, 0, -len - 0.12, 0);
        const gl = DL.billboard(g, glowT, 0xffb870, 0.95, 0, -len - 0.12, 0, { opacity: 0.6 });
        B.strings.push({ g, bm, gl, ph: i * 1.37, base: p.clone(), len });
      });
    }

    // =================================================== update2
    B.update2 = function (dt, t, S) {
      const dim = S ? S.lampDim : 1;
      // ---- wax seal animation
      const W = B.wax;
      const fl = 0.88 + 0.12 * Math.sin(t * 7.1 + Math.sin(t * 3.3) * 1.5);
      let wf = 1;
      if (W.t >= 0) {
        W.t += dt;
        if (W.t < 0.6) wf = 1 + W.t * 1.2;
        else if (W.t < 1.8) {
          wf = 2.2;
          W.spoon.rotation.z = -0.35 * DL.smooth(0.6, 1.2, W.t);
          if (W.t > 1.25) {
            const k = DL.seg(W.t, 1.25, 1.85);
            W.drop.position.set(0.02, 0.24 - k * 0.2, -0.1);
            W.drop.scale.setScalar(0.02);
          }
        } else if (W.t < 3.4) {
          wf = 1.5;
          W.drop.scale.setScalar(0.0001);
          W.blob.scale.set(1 + 0.25 * Math.sin(DL.seg(W.t, 1.8, 2.2) * Math.PI), 0.36, 1 + 0.25 * Math.sin(DL.seg(W.t, 1.8, 2.2) * Math.PI));
          const k = DL.seg(W.t, 2.1, 2.7);
          W.seal.position.y = W.sealBaseY + Math.sin(k * Math.PI) * 0.16 + DL.smooth(2.5, 3.2, W.t) * 0.0;
          W.spoon.rotation.z = -0.35 * (1 - DL.smooth(2.0, 2.8, W.t));
        } else {
          W.t = -1;
          W.spoon.rotation.z = 0;
          W.seal.position.y = W.sealBaseY;
          W.drop.scale.setScalar(0.0001);
        }
      }
      W.spoon.rotation.z = W.spoon.rotation.z || 0;
      const kf = fl * wf * (0.6 + 0.4 * dim);
      W.fLight.intensity = W.base * kf;
      W.fGlow.material.opacity = 0.62 * kf;
      W.fGlow.scale.setScalar(0.6 + 0.3 * kf);
      W.flame.scale.set(1 + 0.06 * Math.sin(t * 11), 1 + 0.14 * Math.sin(t * 9.3) * fl, 1);
      W.flameMat.color.setRGB(1, 0.84 + 0.06 * Math.sin(t * 12), 0.6);

      // ---- music box
      const MB = B.musicbox;
      if (MB.playing > 0) {
        MB.crankA += dt * 2.4;
        MB.crank.rotation.x = MB.crankA;
        MB.noteT -= dt;
        if (MB.noteT <= 0) {
          MB.noteT = 0.42;
          const n = MB.notes.find((q) => q.t >= 1);
          if (n) n.t = 0;
        }
      } else {
        MB.crank.rotation.x = DL.damp(MB.crank.rotation.x % 6.283, 0, 2, dt);
      }
      for (const n of MB.notes) {
        if (n.t >= 1) {
          n.sp.material.opacity = 0;
          continue;
        }
        n.t += dt * n.spd;
        const k = n.t;
        const x = MB.pos[0] + n.ox + Math.sin(k * 5.2 + n.ph) * 0.16;
        const y = MB.pos[1] + k * 0.85 + Math.sin(k * 9 + n.ph) * 0.03;
        const z = MB.pos[2] + n.oz + Math.cos(k * 4.1 + n.ph) * 0.1;
        n.sp.position.set(x, y, z);
        const sc = 0.22 * (0.7 + 0.5 * Math.min(1, k * 4));
        n.sp.scale.set(sc * 0.8, sc, 1);
        n.sp.material.opacity = Math.sin(Math.min(1, k * 1.05) * Math.PI) * 0.9;
      }

      // ---- anemone
      const AN = B.anemone;
      const kc = DL.damp(AN.close, AN.target, AN.target > AN.close ? 2.2 : 0.75, dt);
      AN.close = kc;
      for (const p of AN.petals) {
        const ang = DL.lerp(p.aOpen, p.aClose, kc);
        p.pv.rotation.z = ang + (kc < 0.1 ? Math.sin(t * 0.9 + p.ph) * 0.025 : 0);
      }
      AN.glow.material.opacity = 0.42 * (1 - kc * 0.7) + 0.08 * Math.sin(t * 1.4);
      AN.petalMat.emissiveIntensity = 0.22 + (1 - kc) * 0.16;

      // ---- kettle steam
      const K = B.kettle;
      K.blow = Math.max(0, (K.blow || 0) - dt);
      const blowK = 1 + Math.min(1, K.blow) * 1.6;
      const ff = 0.8 + 0.2 * Math.sin(t * 8.3 + Math.sin(t * 4.1)) * Math.sin(t * 2.7);
      K.fireLight.intensity = K.base * ff * dim * (1 + Math.min(1, K.blow) * 0.4);
      K.emberG.material.opacity = 0.55 * ff;
      for (const p of K.puffs) {
        p.t += (dt / p.dur) * blowK;
        if (p.t > 1) p.t -= 1;
        const k = p.t;
        p.sp.position.set(K.spoutTip.x + k * 0.34 + Math.sin(t * 1.3 + k * 6) * 0.05, K.spoutTip.y + k * 0.6, K.spoutTip.z + k * 0.16 + Math.cos(t * 1.1 + k * 5) * 0.04);
        const sc = (0.12 + k * 0.42) * (1 + Math.min(1, K.blow) * 0.45);
        p.sp.scale.set(sc, sc, 1);
        p.sp.material.opacity = Math.min(1, Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.42 * (0.5 + 0.5 * dim) * (1 + Math.min(1, K.blow) * 0.7));
      }
      for (const r of K.rings) {
        r.t += (dt / r.dur) * blowK;
        if (r.t > 1) r.t -= 1;
        const k = r.t;
        r.sp.position.set(K.spoutTip.x + 0.1 + k * 0.5, K.spoutTip.y + 0.08 + k * 0.75, K.spoutTip.z + 0.04 + k * 0.2);
        const sc = 0.12 + k * 0.5;
        r.sp.scale.set(sc, sc, 1);
        r.sp.material.opacity = (1 - k) * 0.5 * (0.6 + 0.4 * dim) * Math.min(1, k * 5);
      }

      // ---- string lights sway & flicker
      for (const s of B.strings) {
        s.g.rotation.z = Math.sin(t * 0.7 + s.ph) * 0.05;
        s.g.rotation.x = Math.cos(t * 0.55 + s.ph * 1.4) * 0.04;
        const f = 0.88 + 0.12 * Math.sin(t * 1.9 + s.ph * 2.0) * Math.sin(t * 0.7 + s.ph);
        s.bm.emissiveIntensity = 2.0 * f * (0.55 + 0.45 * dim);
        s.gl.material.opacity = 0.55 * f * (0.55 + 0.45 * dim);
      }
      // kelp bundle sway
      if (B.kelpBundle) B.kelpBundle.rotation.z = Math.sin(t * 0.8) * 0.03;
      // porthole glimmer
      if (B.portLight) B.portLight.intensity = B.portBase * (0.92 + 0.08 * Math.sin(t * 1.7)) * (0.7 + 0.3 * dim);
    };
  };
})();
