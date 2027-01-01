(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;
  DL.POS = DL.POS || {};

  DL.buildInterior = function (scene, S) {
    const M = DL.M, TX = DL.TX;
    const FY = 5.6;
    const rnd = DL.rng(4321);
    const G = new T.Group();
    scene.add(G);
    const B = { group: G, FY, TOP: 6.64 };
    DL.POS = DL.POS || {};

    const texFloor = DL.texWood({ base: '#80582f', dark: '#33200e', light: '#b98f58', planks: 12, seed: 71, w: 1024, h: 1024, bleach: 12 });
    texFloor.repeat.set(0.06, 0.06);
    texFloor.rotation = Math.PI / 2;
    texFloor.center.set(0.5, 0.5);
    const floorMat = DL.std({ map: texFloor, rough: 0.58, env: 0.35 });
    const roomWallMat = DL.std({ map: DL.cloneTex(TX.woodTeak, 0.085, 0.085), color: 0xb6ad9c, rough: 0.84, env: 0.22 });
    const shellMat = DL.std({ color: 0x4a3320, rough: 0.8, env: 0.2 });

    // ======================================================== room shell
    {
      // floor slab
      const slab = DL.G(G, new T.BoxGeometry(10.8, 0.35, 9.4), shellMat, 0, FY - 0.175, -0.2);
      // interior floor top
      const fg = new T.PlaneGeometry(10.4, 9.0, 1, 1);
      fg.rotateX(-Math.PI / 2);
      const floor = new T.Mesh(fg, floorMat);
      floor.position.set(0.2, FY + 0.002, 0.0);
      G.add(floor);
      // brass trims on cut edges
      DL.G(G, new T.BoxGeometry(0.06, 0.07, 9.42), M.brassOld, 5.4, FY - 0.035, -0.2);
      DL.G(G, new T.BoxGeometry(10.82, 0.07, 0.06), M.brassOld, 0, FY - 0.035, 4.5);
      DL.G(G, new T.BoxGeometry(0.06, 0.07, 9.42), M.brassOld, 5.4, FY - 0.31, -0.2);

      // left wall
      DL.G(G, new T.BoxGeometry(0.4, 3.6, 9.4), roomWallMat, -5.2, FY + 1.8, -0.2);
      // back wall
      DL.G(G, new T.BoxGeometry(10.4, 3.6, 0.4), roomWallMat, 0.2, FY + 1.8, -4.7);
      // wall caps (top) + vertical edge trims at cut
      DL.G(G, new T.BoxGeometry(0.44, 0.07, 9.44), M.brassOld, -5.2, FY + 3.63, -0.2);
      DL.G(G, new T.BoxGeometry(10.84, 0.07, 0.44), M.brassOld, 0, FY + 3.63, -4.7);
      DL.G(G, new T.BoxGeometry(0.07, 3.66, 0.07), M.brassOld, -4.99, FY + 1.8, 4.49);
      DL.G(G, new T.BoxGeometry(0.07, 3.66, 0.07), M.brassOld, 5.39, FY + 1.8, -4.49);
      // skirting boards
      DL.G(G, new T.BoxGeometry(0.05, 0.16, 9.0), M.woodDark, -4.98, FY + 0.08, 0);
      DL.G(G, new T.BoxGeometry(10.4, 0.16, 0.05), M.woodDark, 0.2, FY + 0.08, -4.48);
      // cornice
      DL.G(G, new T.BoxGeometry(0.09, 0.1, 9.0), M.woodDark, -4.96, FY + 3.5, 0);
      DL.G(G, new T.BoxGeometry(10.4, 0.1, 0.09), M.woodDark, 0.2, FY + 3.5, -4.46);
      // wainscot rail (back wall)
      DL.G(G, new T.BoxGeometry(5.6, 0.05, 0.04), M.woodMid, -1.4, FY + 0.95, -4.47);
      // ceiling beams (arched ribs)
      for (const rx of [-3.3, -0.3, 2.7]) {
        const s = new T.Shape();
        const pts = [];
        for (let i = 0; i <= 20; i++) {
          const z = -4.5 + (i / 20) * 9.0;
          const y = 9.42 - 0.3 * Math.pow(z / 4.5, 2) + 0.12;
          pts.push([-z, y]);
        }
        s.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i <= 20; i++) s.lineTo(pts[i][0], pts[i][1]);
        for (let i = 20; i >= 0; i--) s.lineTo(pts[i][0], pts[i][1] - 0.3);
        s.closePath();
        const geo = new T.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false });
        const rib = new T.Mesh(geo, M.woodDark);
        rib.rotation.y = Math.PI / 2;
        rib.position.x = rx + 0.12;
        G.add(rib);
        // brass brackets at both ends
        for (const bz of [-4.42, 4.36]) {
          DL.G(G, new T.BoxGeometry(0.3, 0.18, 0.1), M.brassOld, rx, 9.22 - 0.3 * Math.pow(bz / 4.5, 2) * 0.5, bz);
        }
      }
      // rug
      const rugTex = DL.tex(512, 512, (g, w, h) => {
        const cx = w / 2;
        const cols = ['#243a63', '#b06a3c', '#d6c7a8', '#7c3f3a', '#3f5a54', '#c99a56', '#2b2f58', '#8f5a44'];
        g.fillStyle = cols[0];
        g.fillRect(0, 0, w, h);
        for (let i = 14; i > 0; i--) {
          g.fillStyle = cols[i % cols.length];
          g.beginPath();
          g.arc(cx, cx, (i / 14) * 250, 0, 7);
          g.fill();
          g.strokeStyle = 'rgba(20,14,10,0.35)';
          g.lineWidth = 3;
          g.stroke();
        }
        g.strokeStyle = 'rgba(0,0,0,0.25)';
        for (let a = 0; a < 64; a++) {
          const t = (a / 64) * 6.283;
          g.beginPath();
          g.moveTo(cx + Math.cos(t) * 40, cx + Math.sin(t) * 40);
          g.lineTo(cx + Math.cos(t) * 250, cx + Math.sin(t) * 250);
          g.stroke();
        }
      });
      const rug = new T.Mesh(new T.CircleGeometry(1.05, 40), DL.std({ map: rugTex, rough: 0.95, env: 0.08 }));
      rug.rotation.x = -Math.PI / 2;
      rug.rotation.z = 0.4;
      rug.position.set(-1.9, FY + 0.008, 0.9);
      G.add(rug);
    }

    // ======================================================== pigeonhole wall
    {
      const x0 = -3.4, cw = 0.675, cols = 8, rows = 6, y0 = 6.1, chh = 0.45, depth = 0.28, zBack = -4.49, zMid = -4.36;
      const wAll = cols * cw, hAll = rows * chh;
      const cx0 = x0 + wAll / 2, cy0 = y0 + hAll / 2;
      // frame back
      DL.G(G, new T.BoxGeometry(wAll + 0.24, hAll + 0.24, 0.08), M.woodDark, cx0, cy0, zBack - 0.01);
      // outer frame
      DL.G(G, new T.BoxGeometry(wAll + 0.3, 0.1, depth + 0.06), M.woodMid, cx0, y0 - 0.03, zBack + depth / 2 + 0.02);
      DL.G(G, new T.BoxGeometry(wAll + 0.3, 0.1, depth + 0.06), M.woodMid, cx0, y0 + hAll + 0.03, zBack + depth / 2 + 0.02);
      for (const sx of [x0 - 0.06, x0 + wAll + 0.06]) DL.G(G, new T.BoxGeometry(0.1, hAll + 0.16, depth + 0.06), M.woodMid, sx, cy0, zBack + depth / 2 + 0.02);
      // dividers
      for (let j = 1; j < rows; j++) DL.G(G, new T.BoxGeometry(wAll, 0.04, depth), M.woodMid, cx0, y0 + j * chh, zBack + depth / 2);
      for (let i = 1; i < cols; i++) DL.G(G, new T.BoxGeometry(0.04, hAll, depth), M.woodMid, x0 + i * cw, cy0, zBack + depth / 2);
      // inner back shadow
      DL.G(G, new T.PlaneGeometry(wAll, hAll), DL.std({ color: 0x241509, rough: 0.9, env: 0.08 }), cx0, cy0, zBack + 0.005);

      const LABELS = ['给过去', '给春天', '给雨', '给凌晨三点', '给海', '给风', '给妈妈', '给十七岁', '给远方', '给鲸', '给旧梦', '给冬天', '给未来', '给昨天', '给月亮', '给明天', '给山', '给雪', '给夏天', '给猫', '给外婆', '给海浪', '给星星', '给秋天', '给海鸥', '给船', '给灯', '给潮水', '给南方', '给岛', '给鱼', '给云', '给树', '给花', '给路', '给信', '给夜', '给晨', '给梦', '给河', '给桥', '给门', '给窗', '给茶', '给歌', '给酒', '给某某', '给再见'];
      const rnd = DL.rng(1234);
      B.cells = [];
      B.amberCell = null;
      let idx = 0;
      const envMats = [M.paper, M.paperOld, DL.std({ color: 0xc9d4d2, rough: 0.85, env: 0.12 })];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const cx = x0 + (i + 0.5) * cw, cy = y0 + (j + 0.5) * chh;
          // label card
          const lb = DL.texSmallLabel(LABELS[idx], { seed: idx + 3, size: 36 });
          const card = DL.G(G, new T.PlaneGeometry(0.42, 0.105), new T.MeshStandardMaterial({ map: lb, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.6 }), cx, y0 + j * chh + 0.09, zBack + 0.255 + 0.001);
          card.rotation.x = -0.62;
          // contents
          const kind = rnd();
          const cz = zBack + 0.13 + rnd() * 0.05;
          if (kind < 0.42) {
            const n = 2 + Math.floor(rnd() * 3);
            for (let k = 0; k < n; k++) {
              const e = DL.G(G, new T.BoxGeometry(0.3 + rnd() * 0.08, 0.16 + rnd() * 0.06, 0.025), envMats[k % 3], cx + DL.rr(rnd, -0.05, 0.05), cy - 0.12 + k * 0.055, cz - k * 0.025);
              e.rotation.set(-0.9 + DL.rr(rnd, -0.1, 0.1), 0, DL.rr(rnd, -0.15, 0.15));
            }
          } else if (kind < 0.56) {
            const e = DL.G(G, new T.BoxGeometry(0.32, 0.2, 0.03), envMats[Math.floor(rnd() * 3)], cx, cy - 0.02, cz);
            e.rotation.set(-0.15, 0.04, DL.rr(rnd, -0.2, 0.2));
          } else if (kind < 0.68) {
            const roll = DL.G(G, new T.CylinderGeometry(0.045, 0.045, 0.24, 8), envMats[1], cx + DL.rr(rnd, -0.1, 0.1), cy - 0.05, cz);
            roll.rotation.z = Math.PI / 2 + DL.rr(rnd, -0.2, 0.2);
            roll.rotation.y = DL.rr(rnd, -0.3, 0.3);
          } else if (kind < 0.78) {
            const p = DL.G(G, new T.BoxGeometry(0.24, 0.2, 0.18), M.ropeDark, cx, cy - 0.08, cz);
            p.rotation.y = DL.rr(rnd, -0.3, 0.3);
            DL.G(G, new T.BoxGeometry(0.02, 0.22, 0.19), M.rope, cx, cy - 0.08, cz);
          } else if (kind < 0.86) {
            const s1 = DL.G(G, new T.BoxGeometry(0.3, 0.2, 0.05), envMats[0], cx - 0.05, cy - 0.1, cz);
            const s2 = DL.G(G, new T.BoxGeometry(0.24, 0.15, 0.05), envMats[2], cx + 0.09, cy - 0.12, cz + 0.04);
            s2.rotation.z = 0.2;
          }
          B.cells.push({ i, j, x: cx, y: cy, z: zBack + 0.2 });
          if (i === 2 && j === 4) B.amberCell = { x: cx, y: cy, z: zBack + 0.1 };
          idx++;
        }
      }
      // amber cell lamp glow
      const ac = B.amberCell;
      const bulb = DL.G(G, new T.SphereGeometry(0.055, 10, 8), new T.MeshBasicMaterial({ color: new T.Color('#ffcf8a') }), ac.x, ac.y + 0.1, ac.z + 0.02);
      const glow = DL.billboard(G, DL.glowTex([[0, 'rgba(255,214,150,0.95)'], [0.3, 'rgba(255,170,90,0.5)'], [1, 'rgba(255,140,60,0)']]), 0xffb060, 0.95, ac.x, ac.y + 0.04, ac.z + 0.08, { opacity: 0.75 });
      const acLight = new T.PointLight(0xffb060, 1.3, 2.6, 2);
      acLight.position.set(ac.x, ac.y + 0.05, ac.z + 0.25);
      G.add(acLight);
      B.amberLamp = { bulb, glow, light: acLight };

      // things on top of pigeonholes
      const ty = y0 + hAll + 0.08;
      const par1 = DL.G(G, new T.BoxGeometry(0.42, 0.26, 0.3), DL.std({ color: 0xa98f66, rough: 0.9, env: 0.1 }), -2.7, ty + 0.13, -4.32);
      par1.rotation.y = 0.12;
      DL.G(G, new T.BoxGeometry(0.43, 0.02, 0.06), M.rope, -2.7, ty + 0.13, -4.32);
      DL.G(G, new T.BoxGeometry(0.06, 0.27, 0.31), M.rope, -2.7, ty + 0.13, -4.32);
      const par2 = DL.G(G, new T.BoxGeometry(0.34, 0.2, 0.26), DL.std({ color: 0x8f7a5a, rough: 0.9, env: 0.1 }), -2.22, ty + 0.1, -4.34);
      par2.rotation.y = -0.2;
      const roll = DL.G(G, new T.CylinderGeometry(0.07, 0.07, 0.55, 10), M.paperOld, -1.5, ty + 0.07, -4.33);
      roll.rotation.z = Math.PI / 2;
      const roll2 = DL.G(G, new T.CylinderGeometry(0.055, 0.055, 0.4, 10), M.paper, -1.68, ty + 0.16, -4.3);
      roll2.rotation.z = Math.PI / 2 - 0.15;
      // spool + small jar on the right side top
      DL.G(G, new T.CylinderGeometry(0.05, 0.05, 0.14, 10), M.rope, 1.45, ty + 0.07, -4.33);
      DL.G(G, new T.CylinderGeometry(0.075, 0.075, 0.17, 12), M.glassCup, 1.75, ty + 0.085, -4.34);
    }

    // brass slide chute from sorting shelf to basket
    {
      const pts = [
        new T.Vector3(1.62, 6.1, -4.2),
        new T.Vector3(1.66, 6.04, -3.92),
        new T.Vector3(1.62, 5.86, -3.6),
        new T.Vector3(1.5, 5.74, -3.35),
      ];
      const curve = new T.CatmullRomCurve3(pts);
      const N = 22, W = 0.15, AP = 5;
      const P = [], U = [], idx = [];
      const fr = curve.computeFrenetFrames(N, false);
      for (let i = 0; i <= N; i++) {
        const p = curve.getPoint(i / N);
        const n = fr.normals[i], b = fr.binormals[i];
        for (let k = 0; k < AP; k++) {
          const u = (k / (AP - 1)) * 2 - 1;
          const w = u * W, bend = (1 - u * u) * 0.035;
          P.push(p.x + b.x * w + n.x * bend, p.y + b.y * w + n.y * bend + 0.04, p.z + b.z * w + n.z * bend);
          U.push(i / N * 2, u + 0.5);
        }
      }
      for (let i = 0; i < N; i++)
        for (let k = 0; k < AP - 1; k++) {
          const a = i * AP + k, b = a + 1, c = a + AP, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new T.Mesh(g, M.brass.clone());
      m.material.side = T.DoubleSide;
      G.add(m);
      const chLetter = new T.Mesh(new T.BoxGeometry(0.24, 0.014, 0.16), M.paper);
      chLetter.visible = false;
      G.add(chLetter);
      B.chute = { curve, letter: chLetter, t: -1 };
      DL.POS.pigeon = [-0.7, 7.6, -4.2];
      // support brackets
      DL.G(G, new T.BoxGeometry(0.04, 0.5, 0.04), M.brassOld, 1.88, 6.15, -3.8);
      // wicker basket at bottom
      const bg = DL.grp(G, 1.52, 5.6, -3.22);
      const bowl = DL.G(bg, new T.CylinderGeometry(0.3, 0.24, 0.3, 16, 1, true), DL.std({ map: DL.tex(128, 64, (g, w, h) => {
        g.fillStyle = '#8a6c3c'; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(40,26,10,0.6)'; g.lineWidth = 3;
        for (let y = 8; y < h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        g.fillStyle = 'rgba(220,190,130,0.25)';
        for (let x = 6; x < w; x += 14) g.fillRect(x, 0, 5, h);
      }, { repeat: [3, 1] }), rough: 0.92, env: 0.1, side: T.DoubleSide }), 0, 0.15, 0);
      DL.G(bg, new T.CircleGeometry(0.24, 16), DL.std({ color: 0x33240f, rough: 0.9, env: 0.1 }), 0, 0.02, 0).rotation.x = -Math.PI / 2;
      const rim = DL.G(bg, new T.TorusGeometry(0.3, 0.025, 6, 20), M.rope, 0, 0.3, 0);
      rim.rotation.x = Math.PI / 2;
      for (let k = 0; k < 4; k++) {
        const l = DL.G(bg, new T.BoxGeometry(0.2, 0.12, 0.03), k % 2 ? M.paperOld : M.paper, DL.rr(rnd, -0.1, 0.1), 0.2 + k * 0.02, DL.rr(rnd, -0.1, 0.1));
        l.rotation.set(DL.rr(rnd, -1.2, -0.6), rnd() * 3, DL.rr(rnd, -0.4, 0.4));
      }
    }

    // ======================================================== tide clock + chart on back wall
    {
      const cx = 2.95, cy = 7.8, cz = -4.42;
      const tk = DL.grp(G, cx, cy, cz);
      const frame = DL.G(tk, new T.TorusGeometry(0.62, 0.085, 12, 36), M.brassOld, 0, 0, 0.02);
      const back = DL.G(tk, new T.CylinderGeometry(0.62, 0.62, 0.06, 32), M.woodDark, 0, 0, 0);
      back.rotation.x = Math.PI / 2;
      const face = DL.G(tk, new T.CircleGeometry(0.6, 40), DL.std({ map: DL.texTideClock(), rough: 0.55, env: 0.3, emissive: 0x1a1006, emissiveIntensity: 0.3 }), 0, 0, 0.035);
      const glass = DL.G(tk, new T.CircleGeometry(0.6, 36), M.glass, 0, 0, 0.075);
      // moon window
      const moonBack = DL.G(tk, new T.CircleGeometry(0.15, 20), DL.std({ color: 0x0a1226, rough: 0.3, env: 0.4 }), 0, 0.33, 0.04);
      const moon = DL.G(tk, new T.CircleGeometry(0.11, 20), new T.MeshBasicMaterial({ map: TX.moon }), 0.03, 0.34, 0.045);
      DL.G(tk, new T.TorusGeometry(0.15, 0.022, 6, 20), M.brassBright, 0, 0.33, 0.05);
      // hands
      const hourP = DL.grp(tk, 0, 0, 0.06);
      const hh = DL.G(hourP, new T.BoxGeometry(0.035, 0.3, 0.012), M.brassBright, 0, 0.13, 0);
      const tideP = DL.grp(tk, 0, 0, 0.07);
      const th = DL.G(tideP, new T.BoxGeometry(0.03, 0.5, 0.014), M.brassBright, 0, 0.22, 0);
      const tip = DL.G(tideP, new T.ConeGeometry(0.055, 0.13, 4), new T.MeshBasicMaterial({ color: 0x8fd8ff }), 0, 0.5, 0);
      tip.rotation.y = Math.PI / 4;
      DL.G(tk, new T.SphereGeometry(0.045, 10, 8), M.brassOld, 0, 0, 0.085);
      tideP.rotation.z = -0.5;
      hourP.rotation.z = 0.9;
      B.clock = { tideP, hourP, moon, base: -0.5 };
      DL.POS.clock = [cx, cy, cz + 0.15];

      // wind chart
      const chx = 4.12, chy = 7.52;
      const mapTex = DL.texMap();
      const cg = DL.grp(G, chx, chy, -4.48);
      DL.G(cg, new T.PlaneGeometry(1.5, 1.21), DL.std({ map: mapTex, rough: 0.85, env: 0.15 }), 0, 0, 0.012);
      DL.G(cg, new T.BoxGeometry(1.6, 0.05, 0.05), M.woodMid, 0, 0.63, 0.02);
      DL.G(cg, new T.BoxGeometry(1.6, 0.05, 0.05), M.woodMid, 0, -0.63, 0.02);
      for (const sx of [-0.78, 0.78]) DL.G(cg, new T.BoxGeometry(0.05, 1.31, 0.05), M.woodMid, sx, 0, 0.02);
      for (const [sx, sy] of [[-0.7, 0.55], [0.7, 0.55], [-0.7, -0.55], [0.7, -0.55]]) DL.G(cg, new T.SphereGeometry(0.035, 8, 6), M.brassBright, sx, sy, 0.045);
      DL.POS.chart = [chx, chy, -4.3];
    }

    // ======================================================== counter
    const CX = 4.3, CZ = 0.4, TOP = 6.64;
    {
      const cabinet = DL.G(G, new T.BoxGeometry(0.62, 0.9, 3.06), DL.std({ map: DL.cloneTex(TX.woodTeak, 0.28, 0.26), color: 0xa89c88, rough: 0.8, env: 0.25 }), CX, FY + 0.5, CZ);
      // front frames (customer side, -x)
      for (const z of [-1.18, -0.4, 0.4, 1.2, 1.98]) DL.G(G, new T.BoxGeometry(0.04, 0.86, 0.075), M.woodMid, CX - 0.32, FY + 0.5, z);
      for (const z of [-0.79, 0.0, 0.8, 1.6]) DL.G(G, new T.BoxGeometry(0.024, 0.62, 0.6), M.woodDark, CX - 0.315, FY + 0.52, z);
      // countertop
      const topMat = DL.std({ map: DL.cloneTex(TX.walnut, 1.4, 0.35), color: 0xb08a62, rough: 0.36, env: 0.6 });
      DL.G(G, new T.BoxGeometry(0.84, 0.075, 3.34), topMat, CX, TOP - 0.0375, CZ);
      DL.G(G, new T.BoxGeometry(0.04, 0.055, 3.36), M.brassOld, CX - 0.41, TOP - 0.035, CZ);
      DL.G(G, new T.BoxGeometry(0.86, 0.05, 0.04), M.brassOld, CX, TOP - 0.04, CZ - 1.67);
      DL.G(G, new T.BoxGeometry(0.86, 0.05, 0.04), M.brassOld, CX, TOP - 0.04, CZ + 1.67);
      DL.G(G, new T.BoxGeometry(0.03, 0.13, 3.06), M.brassOld, CX - 0.315, FY + 0.055, CZ);
      // under-counter shelf (staff side)
      DL.G(G, new T.BoxGeometry(0.3, 0.04, 2.9), M.woodMid, CX + 0.2, FY + 0.32, CZ);
      DL.G(G, new T.BoxGeometry(0.36, 0.26, 0.42), M.ropeDark, CX + 0.2, FY + 0.47, CZ - 0.9);
      DL.G(G, new T.CylinderGeometry(0.09, 0.09, 0.6, 10), M.paperOld, CX + 0.2, FY + 0.42, CZ + 0.6).rotation.x = Math.PI / 2;
      // stool on customer side
      const sg = DL.grp(G, 3.5, FY, 1.5);
      DL.G(sg, new T.CylinderGeometry(0.3, 0.28, 0.07, 18), M.woodMid, 0, 0.72, 0);
      DL.G(sg, new T.CylinderGeometry(0.25, 0.25, 0.1, 18), M.clothIndigo, 0, 0.81, 0);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 6.283 + 0.5;
        DL.G(sg, new T.CylinderGeometry(0.035, 0.04, 0.72, 6), M.woodDark, Math.cos(a) * 0.22, 0.36, Math.sin(a) * 0.22);
      }
      DL.G(sg, new T.TorusGeometry(0.2, 0.018, 5, 16), M.woodDark, 0, 0.3, 0).rotation.x = Math.PI / 2;
      // postman cap resting on stool
      const cap = DL.grp(sg, 0.02, 0.87, 0.02, 0.3);
      DL.G(cap, new T.SphereGeometry(0.15, 14, 10), M.clothNavy, 0, 0.05, 0).scale.set(1.1, 0.62, 1.1);
      DL.G(cap, new T.CylinderGeometry(0.135, 0.135, 0.015, 14), M.brassOld, 0, 0.04, 0.12).rotation.x = -0.25;
      DL.G(cap, new T.BoxGeometry(0.46, 0.012, 0.017), M.clothNavy, 0, 0.055, 0.13).rotation.x = 0.1;
      DL.G(cap, new T.SphereGeometry(0.02, 8, 6), M.brassBright, 0, 0.11, 0.1);
      // enamel mug + satchel + letters on floor near counter
      const mug = DL.grp(G, 4.05, FY, 2.35);
      DL.G(mug, new T.CylinderGeometry(0.085, 0.075, 0.2, 14), M.ceramic, 0, 0.1, 0);
      DL.G(mug, new T.TorusGeometry(0.055, 0.014, 5, 12, Math.PI), M.ceramic, 0.09, 0.1, 0);
      DL.G(mug, new T.CylinderGeometry(0.078, 0.078, 0.01, 14), M.clothIndigo, 0, 0.2, 0);
      const bag = DL.grp(G, 4.15, FY, -1.75, 0.5);
      DL.G(bag, new T.BoxGeometry(0.28, 0.34, 0.52), M.leatherBrown, 0, 0.17, 0);
      const flap = DL.G(bag, new T.BoxGeometry(0.3, 0.2, 0.53), M.leatherBrown, 0.005, 0.22, 0);
      flap.rotation.z = -0.15;
      DL.G(bag, new T.BoxGeometry(0.05, 0.2, 0.2), M.woodDark, 0.02, 0.36, 0);
      DL.G(bag, new T.TorusGeometry(0.12, 0.022, 6, 16, Math.PI), M.leatherBrown, 0, 0.42, 0).rotation.y = Math.PI / 2;
      // a couple of envelopes spilled from satchel
      const env1 = DL.G(G, new T.BoxGeometry(0.26, 0.02, 0.18), M.paper, 3.82, FY + 0.02, -1.55);
      env1.rotation.y = 0.5;
      const env2 = DL.G(G, new T.BoxGeometry(0.26, 0.02, 0.18), M.paperOld, 3.76, FY + 0.03, -1.3);
      env2.rotation.y = -0.3;
      DL.POS.stool = [3.55, 6.45, 1.55];
    }

    // -------------------------------------------------------- counter props
    // brass hand bell
    {
      const g = DL.grp(G, CX - 0.08, TOP, CZ - 1.08);
      DL.G(g, new T.CylinderGeometry(0.115, 0.13, 0.035, 18), M.woodDark, 0, 0.018, 0);
      DL.G(g, new T.CylinderGeometry(0.04, 0.05, 0.06, 10), M.brassOld, 0, 0.06, 0);
      const dome = DL.G(g, new T.SphereGeometry(0.1, 18, 12, 0, 6.283, 0, Math.PI * 0.55), M.brassBright, 0, 0.085, 0);
      dome.scale.set(1.05, 0.95, 1.05);
      const rim = DL.G(g, new T.TorusGeometry(0.1, 0.014, 6, 20), M.brassBright, 0, 0.088, 0);
      rim.rotation.x = Math.PI / 2;
      DL.G(g, new T.CylinderGeometry(0.012, 0.012, 0.1, 6), M.brassOld, 0, 0.2, 0);
      const knob = DL.G(g, new T.SphereGeometry(0.035, 10, 8), M.woodDark, 0, 0.265, 0);
      const lever = DL.G(g, new T.BoxGeometry(0.03, 0.02, 0.13), M.brassOld, 0.015, 0.24, 0.06);
      B.bell = { g, knob, lever, ring: 0 };
      DL.POS.bell = [CX - 0.08, TOP + 0.15, CZ - 1.08];
    }
    // ledger
    {
      const t = DL.texLedger();
      const g = DL.grp(G, CX + 0.08, TOP + 0.02, CZ - 0.62);
      g.rotation.y = -0.12;
      DL.G(g, new T.PlaneGeometry(0.88, 0.56), DL.std({ map: t, rough: 0.85, env: 0.12 }), 0, 0.012, 0).rotation.x = -Math.PI / 2;
      DL.G(g, new T.BoxGeometry(0.92, 0.03, 0.6), DL.std({ color: 0x5a2a22, rough: 0.7, env: 0.25 }), 0, 0, 0);
      DL.G(g, new T.CylinderGeometry(0.012, 0.012, 0.32, 6), M.brassBright, -0.32, 0.045, 0.1).rotation.z = Math.PI / 2 - 0.2;
    }
    // nautilus lamp
    {
      const g = DL.grp(G, CX - 0.05, TOP, CZ - 0.05);
      DL.G(g, new T.CylinderGeometry(0.17, 0.2, 0.05, 18), M.woodDark, 0, 0.025, 0);
      // spiral shell tube
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const th = (i / 60) * 4.6;
        const r = 0.02 + 0.022 * Math.exp(0.52 * th);
        pts.push(new T.Vector3(Math.cos(th) * r, 0.22 + Math.sin(th) * r * 0.24 + th * 0.012, Math.sin(th) * r));
      }
      const curve = new T.CatmullRomCurve3(pts);
      const shellTex = DL.tex(128, 256, (g2, w, h) => {
        g2.fillStyle = '#f4e4c8';
        g2.fillRect(0, 0, w, h);
        g2.fillStyle = 'rgba(140,84,40,0.75)';
        for (let y = 0; y < h; y += 22) g2.fillRect(0, y + Math.sin(y * 0.3) * 3, w, 7);
        g2.fillStyle = 'rgba(255,250,235,0.5)';
        for (let y = 0; y < h; y += 22) g2.fillRect(0, y + 11, w, 3);
      });
      const tubeGeo = new T.TubeGeometry(curve, 70, 0.085, 10, false);
      const tube = new T.Mesh(tubeGeo, DL.std({ map: shellTex, color: 0xfff2dc, rough: 0.3, env: 0.7 }));
      g.add(tube);
      // opening / lens facing camera side
      const lensMat = new T.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffb060, emissiveIntensity: 2.4, roughness: 0.2 });
      const lens = DL.G(g, new T.CircleGeometry(0.075, 18), lensMat, 0.14, 0.2, 0.02);
      lens.rotation.y = 0.9;
      const coreG = DL.billboard(g, DL.glowTex([[0, 'rgba(255,230,180,1)'], [0.25, 'rgba(255,190,110,0.6)'], [0.6, 'rgba(255,150,70,0.18)'], [1, 'rgba(255,140,60,0)']]), 0xffb060, 0.9, 0.16, 0.2, 0.06, { opacity: 0.5 });
      // inner spiral glow row
      const glowPts = [];
      for (let i = 0; i < 22; i++) {
        const p = curve.getPoint(0.42 + (i / 22) * 0.5);
        glowPts.push(new T.Vector3(p.x, p.y, p.z + 0.075));
      }
      const gg = new T.BufferGeometry().setFromPoints(glowPts);
      const beadsMat = new T.PointsMaterial({ color: 0xffd9a0, size: 0.055, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
      const beads = new T.Points(gg, beadsMat);
      g.add(beads);
      const light = new T.PointLight(0xffb460, 3.2, 4.2, 1.8);
      light.position.set(0.2, 0.26, 0.1);
      g.add(light);
      B.nautilus = { g, lensMat, coreG, light, beadsMat, base: 2.8, lit: 1, target: 1 };
      DL.POS.nautilus = [CX - 0.05, TOP + 0.28, CZ - 0.05];
    }
    // postmark + ink pad + stamped letter
    {
      const g = DL.grp(G, CX + 0.02, TOP, CZ + 0.52);
      // ink pad
      DL.G(g, new T.CylinderGeometry(0.16, 0.16, 0.035, 20), M.brassOld, -0.16, 0.02, 0.02);
      const padMat = new T.MeshStandardMaterial({ color: 0x9fe4ff, emissive: 0x3f9cff, emissiveIntensity: 1.5, roughness: 0.4 });
      const pad = DL.G(g, new T.CircleGeometry(0.13, 20), padMat, -0.16, 0.0395, 0.02);
      pad.rotation.x = -Math.PI / 2;
      DL.billboard(g, DL.glowTex([[0, 'rgba(160,225,255,0.85)'], [0.4, 'rgba(90,170,255,0.35)'], [1, 'rgba(60,120,255,0)']]), 0x6fb8ff, 0.65, -0.16, 0.08, 0.02, { opacity: 0.65 });
      // stamp
      const st = DL.grp(g, 0.14, 0.04, -0.04);
      st.rotation.set(0.08, 0.5, 0.06);
      const handlePts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        handlePts.push(new T.Vector2(t < 0.55 ? 0.028 + Math.sin(t / 0.55 * Math.PI) * 0.0 + (t / 0.55) * 0.02 : 0.048 - (t - 0.55) / 0.45 * 0.02 + Math.sin((t - 0.55) / 0.45 * Math.PI) * 0.075, 0.26 + t * 0.26));
      }
      DL.G(st, new T.LatheGeometry(handlePts, 14), M.woodMid, 0, 0, 0);
      DL.G(st, new T.CylinderGeometry(0.022, 0.028, 0.12, 10), M.brassOld, 0, 0.2, 0);
      DL.G(st, new T.CylinderGeometry(0.115, 0.12, 0.07, 22), M.brassOld, 0, 0.12, 0);
      const pm = DL.texPostmark();
      const face = DL.G(st, new T.CircleGeometry(0.112, 26), new T.MeshStandardMaterial({ map: pm, emissive: 0x7fd4ff, emissiveIntensity: 1.1, emissiveMap: pm, roughness: 0.4, metalness: 0.3 }), 0, 0.084, 0);
      face.rotation.x = Math.PI / 2;
      // stamped paper
      const paperT = DL.tex(360, 460, (g2, w, h) => {
        g2.fillStyle = '#e4e6dc';
        g2.fillRect(0, 0, w, h);
        g2.fillStyle = 'rgba(40,52,86,0.85)';
        g2.font = `26px ${DL.F_KAI}`;
        ['见字如面。', '今晚的海很安静，', '连鲸都放轻了脚步。', '你那边呢？'].forEach((ln, i) => g2.fillText(ln, 34, 90 + i * 52));
        g2.save();
        g2.translate(230, 360);
        g2.rotate(-0.2);
        g2.globalAlpha = 0.85;
        g2.strokeStyle = '#58c8ff';
        g2.lineWidth = 5;
        g2.beginPath();
        g2.arc(0, 0, 54, 0, 7);
        g2.stroke();
        g2.beginPath();
        g2.arc(0, 0, 34, 0, 7);
        g2.stroke();
        g2.font = `bold 20px ${DL.F_KAI}`;
        g2.fillStyle = '#58c8ff';
        g2.textAlign = 'center';
        g2.fillText('潮汐邮局', 0, -6);
        g2.fillText('夜班', 0, 18);
        g2.restore();
      });
      const sp = DL.G(g, new T.BoxGeometry(0.3, 0.008, 0.38), M.paper, 0.02, 0.005, 0.34);
      sp.rotation.y = 0.25;
      const spTop = DL.G(G, new T.PlaneGeometry(0.29, 0.37), DL.std({ map: paperT, rough: 0.85, env: 0.1 }), CX + 0.05, TOP + 0.012, CZ + 0.86);
      spTop.rotation.set(-Math.PI / 2, 0.25, 0);
      B.postmark = { g, st, padMat, t: -1, flash: 0 };
      DL.POS.postmark = [CX + 0.1, TOP + 0.2, CZ + 0.5];
    }
    // letter scale
    {
      const g = DL.grp(G, CX + 0.02, TOP, CZ + 1.22);
      g.rotation.y = 0.32;
      DL.G(g, new T.BoxGeometry(0.32, 0.035, 0.24), M.brassOld, 0, 0.018, 0);
      DL.G(g, new T.CylinderGeometry(0.022, 0.026, 0.62, 10), M.brass, 0, 0.33, 0);
      DL.G(g, new T.SphereGeometry(0.04, 10, 8), M.brass, 0, 0.16, 0);
      DL.G(g, new T.SphereGeometry(0.045, 10, 8), M.brass, 0, 0.64, 0);
      const beam = DL.grp(g, 0, 0.64, 0);
      DL.G(beam, new T.BoxGeometry(1.0, 0.028, 0.04), M.brass, 0, 0, 0);
      DL.G(beam, new T.ConeGeometry(0.04, 0.09, 4), M.brassBright, 0, 0, 0.02).rotation.x = -Math.PI / 2;
      // sliding weight on right
      const wt = DL.G(beam, new T.CylinderGeometry(0.05, 0.05, 0.06, 12), M.brassOld, 0.36, -0.02, 0);
      wt.rotation.z = Math.PI / 2;
      // pan assembly (child of beam, counter-rotated)
      const pan = DL.grp(beam, -0.48, 0, 0);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 6.283;
        const ch = DL.G(pan, new T.CylinderGeometry(0.008, 0.008, 0.24, 5), M.brassBright, Math.cos(a) * 0.06, -0.12, Math.sin(a) * 0.06);
        ch.rotation.z = Math.cos(a) * 0.34;
        ch.rotation.x = -Math.sin(a) * 0.34;
      }
      // shell dish
      const dish = new T.Mesh(new T.SphereGeometry(0.19, 20, 10, 0, 6.283, Math.PI * 0.5, Math.PI * 0.5), M.brassBright.clone());
      dish.material.side = T.DoubleSide;
      dish.scale.set(1, 0.42, 1);
      dish.position.y = -0.26;
      pan.add(dish);
      // letter on the dish
      const let1 = DL.G(pan, new T.BoxGeometry(0.24, 0.02, 0.16), M.paper, 0.005, -0.245, 0);
      let1.rotation.y = 0.3;
      const let2 = DL.G(pan, new T.BoxGeometry(0.2, 0.02, 0.14), M.paperOld, -0.02, -0.225, 0.02);
      let2.rotation.y = -0.2;
      // little fish-shaped brass weight hooked on the beam's right end
      const fish = DL.grp(beam, 0.47, -0.06, 0);
      DL.G(fish, new T.SphereGeometry(0.05, 10, 8), M.brassBright, 0, 0, 0).scale.set(1.5, 0.8, 0.5);
      const fh = DL.G(fish, new T.ConeGeometry(0.045, 0.07, 4), M.brassBright, 0.09, 0, 0);
      fh.rotation.z = -Math.PI / 2;
      fh.scale.set(0.6, 1, 0.5);
      B.scale = { g, beam, pan, fish, tilt: 0.04, vel: 0 };
      DL.POS.scale = [CX + 0.02, TOP + 0.66, CZ + 1.22];
    }
    // stamp book + magnifier
    {
      const g = DL.grp(G, CX - 0.06, TOP, CZ + 1.72, -0.18);
      const ts = DL.texStampSheet();
      DL.G(g, new T.BoxGeometry(0.44, 0.03, 0.58), M.leatherBrown, 0, 0.015, 0);
      DL.G(g, new T.PlaneGeometry(0.4, 0.52), DL.std({ map: ts, rough: 0.55, env: 0.2 }), 0, 0.033, 0).rotation.x = -Math.PI / 2;
      // magnifier
      const mg = DL.grp(g, 0.34, 0.05, 0.12, 0.5);
      DL.G(mg, new T.TorusGeometry(0.085, 0.014, 6, 20), M.brassBright, 0, 0, 0).rotation.x = Math.PI / 2;
      DL.G(mg, new T.CircleGeometry(0.082, 20), M.glass, 0, 0, 0).rotation.x = -Math.PI / 2;
      DL.G(mg, new T.CylinderGeometry(0.014, 0.018, 0.16, 8), M.woodDark, 0.15, 0, 0).rotation.z = Math.PI / 2 - 0.2;
      DL.POS.stamps = [CX - 0.06, TOP + 0.1, CZ + 1.72];
    }
    // abacus on staff corner
    {
      const g = DL.grp(G, CX + 0.26, TOP + 0.03, CZ - 1.5, 0.25);
      DL.G(g, new T.BoxGeometry(0.42, 0.04, 0.26), M.woodDark, 0, 0, 0);
      for (const sz of [-0.11, 0.11]) DL.G(g, new T.BoxGeometry(0.46, 0.075, 0.035), M.woodMid, 0, 0, sz);
      for (const sx of [-0.2, 0.2]) DL.G(g, new T.BoxGeometry(0.035, 0.075, 0.26), M.woodMid, sx, 0, 0);
      B.abacus = { beads: [] };
      for (let r = 0; r < 5; r++) {
        const rx = -0.15 + r * 0.075;
        DL.G(g, new T.CylinderGeometry(0.007, 0.007, 0.23, 5), M.brassOld, rx, 0.02, 0).rotation.x = Math.PI / 2;
        const nb = 4;
        const off = DL.rr(rnd, -0.02, 0.02);
        for (let k = 0; k < nb; k++) {
          const bead = DL.G(g, new T.CylinderGeometry(0.03, 0.03, 0.022, 10), M.brassBright, rx, 0.045, -0.09 + k * 0.058 + off);
          bead.rotation.x = Math.PI / 2;
          B.abacus.beads.push({ m: bead, base: bead.position.z, r });
        }
      }
      DL.G(g, new T.BoxGeometry(0.46, 0.05, 0.05), M.woodMid, 0, 0.03, -0.02);
    }

    // ======================================================== jellyfish lamp
    {
      const g = DL.grp(G, CX - 0.05, 8.46, CZ + 0.1);
      DL.G(g, new T.CylinderGeometry(0.075, 0.075, 0.12, 10), M.brassOld, 0, 0.68, 0);
      DL.G(g, new T.CylinderGeometry(0.018, 0.018, 0.62, 6), M.brassOld, 0, 0.39, 0);
      const bellPts = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        bellPts.push(new T.Vector2(0.02 + Math.sin(t * Math.PI * 0.62) * 0.46, 0.2 - t * 0.66 - Math.pow(t, 3) * 0.05));
      }
      const bellMat = new T.MeshPhysicalMaterial({ color: 0xffcdb8, roughness: 0.28, transparent: true, opacity: 0.62, emissive: 0xff8a5e, emissiveIntensity: 0.55, side: T.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 1.0, depthWrite: false });
      const bell = new T.Mesh(new T.LatheGeometry(bellPts, 28), bellMat);
      g.add(bell);
      const rim = new T.Mesh(new T.TorusGeometry(0.47, 0.022, 6, 30), new T.MeshStandardMaterial({ color: 0xffe0c8, emissive: 0xffa070, emissiveIntensity: 0.9, roughness: 0.4 }));
      rim.position.y = 0.2 - 0.66;
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(1, 1, 0.72);
      g.add(rim);
      const coreMat = new T.MeshBasicMaterial({ color: new T.Color('#ffe6c0') });
      DL.G(g, new T.SphereGeometry(0.21, 16, 12), coreMat, 0, -0.14, 0);
      const glow = DL.billboard(g, DL.glowTex([[0, 'rgba(255,230,190,0.95)'], [0.25, 'rgba(255,190,130,0.55)'], [0.6, 'rgba(255,140,80,0.16)'], [1, 'rgba(255,120,60,0)']]), 0xffb070, 3.0, 0, -0.14, 0, { opacity: 0.55 });
      const glow2 = DL.billboard(g, DL.glowTex([[0, 'rgba(255,240,220,0.9)'], [0.5, 'rgba(255,200,150,0.25)'], [1, 'rgba(255,170,110,0)']]), 0xffe0c0, 1.2, 0, -0.14, 0, { opacity: 0.8 });
      // tentacles
      const tentMat = new T.MeshBasicMaterial({ color: new T.Color('#ffd0a8'), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
      const tents = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283 + 0.2;
        const rr = i < 6 ? 0.36 : 0.16;
        const len = i < 6 ? 0.85 + (i % 3) * 0.14 : 1.12;
        const px = Math.cos(a) * rr, pz = Math.sin(a) * rr * 0.75;
        const pts = [];
        for (let k = 0; k <= 7; k++) {
          const t = k / 7;
          pts.push(new T.Vector3(px * (1 + t * 0.35) + Math.sin(t * 3 + i) * 0.06, -0.46 - t * len, pz * (1 + t * 0.35) + Math.cos(t * 2.4 + i) * 0.05));
        }
        const tg = DL.G(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 18, i < 6 ? 0.011 : 0.022, 5), tentMat, 0, 0, 0);
        tents.push({ tg, ph: i * 0.9, base: pts[0].clone() });
      }
      const light = new T.PointLight(0xffb46a, 10.5, 9.5, 1.6);
      light.position.set(0, -0.2, 0);
      g.add(light);
      B.jelly = { g, bell, bellMat, coreMat, glow, glow2, light, tents, base: 10.5, boost: 0, lit: 0.92 };
      DL.POS.jelly = [CX - 0.05, 8.32, CZ + 0.1];
    }

    // ======================================================== floor porthole
    {
      const px = 1.5, pz = 1.55;
      const g = DL.grp(G, px, FY + 0.002, pz);
      const ring = DL.G(g, new T.TorusGeometry(0.56, 0.055, 10, 40), M.brassOld, 0, 0.02, 0);
      ring.rotation.x = Math.PI / 2;
      const ring2 = DL.G(g, new T.TorusGeometry(0.48, 0.022, 8, 36), M.brassBright, 0, 0.035, 0);
      ring2.rotation.x = Math.PI / 2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283;
        DL.G(g, new T.SphereGeometry(0.035, 8, 6), M.brassBright, Math.cos(a) * 0.585, 0.045, Math.sin(a) * 0.585);
      }
      const cav = DL.G(g, new T.CircleGeometry(0.52, 36), new T.MeshBasicMaterial({ color: 0x04101c }), 0, -0.008, 0);
      cav.rotation.x = -Math.PI / 2;
      const glass = DL.G(g, new T.CircleGeometry(0.5, 36), new T.MeshPhysicalMaterial({ color: 0xbfe6f2, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 2.0, clearcoat: 1 }), 0, 0.03, 0);
      glass.rotation.x = -Math.PI / 2;
      const glow = DL.billboard(g, DL.glowTex([[0, 'rgba(140,220,255,0.7)'], [0.5, 'rgba(70,150,230,0.25)'], [1, 'rgba(40,100,200,0)']]), 0x6fb8ff, 1.3, 0, 0.012, 0, { opacity: 0.5, sy: 1 });
      const fish = [];
      const fishMat = new T.MeshBasicMaterial({ color: 0x9fe2ff });
      for (let i = 0; i < 3; i++) {
        const fg = new T.Group();
        const b = DL.G(fg, new T.ConeGeometry(0.05, 0.18, 6), fishMat, 0, 0, 0);
        b.rotation.x = Math.PI / 2;
        b.scale.set(0.55, 1, 1);
        const tl = DL.G(fg, new T.ConeGeometry(0.05, 0.09, 4), fishMat, 0, 0, 0.11);
        tl.rotation.x = -Math.PI / 2;
        tl.scale.set(0.3, 1, 1);
        fg.position.y = 0.018;
        g.add(fg);
        fish.push({ fg, r: 0.2 + i * 0.09, sp: 0.5 + i * 0.22, ph: i * 2.3 });
      }
      B.floorPort = { g, fish, glow, spin: 0, boost: 0 };
      DL.POS.floorPort = [px, FY + 0.1, pz];
    }

    // ======================================================== part 2 (desk / bench / tea corner / music box / strings)
    if (DL.buildInterior2) DL.buildInterior2(G, B);

    // ======================================================== update
    B.update = function (dt, t, S) {
      const dim = S ? S.lampDim : 1;
      // jelly breathing
      const J = B.jelly;
      const br = 1 + 0.07 * Math.sin(t * 1.15) + J.boost * 0.5 * Math.max(0, Math.sin(t * 2.2));
      const pulse = 0.86 + 0.14 * Math.sin(t * 1.15 - 0.6) + J.boost * 0.4 * Math.max(0, Math.sin(t * 2.2));
      J.bell.scale.set(1 + (br - 1) * 0.5, br, 1 + (br - 1) * 0.5);
      const jk = pulse * (0.55 + 0.45 * J.lit) * dim;
      J.light.intensity = J.base * jk;
      J.bellMat.emissiveIntensity = 0.24 + 0.36 * jk;
      J.coreMat.color.setRGB(0.96 * jk, 0.78 * jk, 0.56 * jk);
      J.glow.material.opacity = 0.4 * jk;
      J.glow2.material.opacity = 0.4 * jk;
      J.glow.scale.setScalar(2.3 + 0.4 * jk);
      for (const tn of J.tents) {
        tn.tg.rotation.z = Math.sin(t * 0.8 + tn.ph) * 0.09;
        tn.tg.rotation.x = Math.cos(t * 0.65 + tn.ph * 1.3) * 0.08;
      }
      // amber lamp flicker
      const af = 0.9 + 0.1 * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 9.7);
      B.amberLamp.glow.material.opacity = 0.7 * af * dim;
      B.amberLamp.light.intensity = 1.3 * af * dim;
      // clock
      B.clock.tideP.rotation.z = B.clock.base + Math.sin(t * 0.35) * 0.05;
      B.clock.hourP.rotation.z = 0.9 - t * 0.02;
      B.clock.moon.rotation.z = t * 0.05;
      // floor port fish
      B.floorPort.boost = Math.max(0, (B.floorPort.boost || 0) - dt * 0.5);
      B.floorPort.spin += dt * B.floorPort.boost * 2.8;
      for (const f of B.floorPort.fish) {
        const a = t * f.sp + f.ph + B.floorPort.spin;
        f.fg.position.x = Math.cos(a) * f.r;
        f.fg.position.z = Math.sin(a) * f.r;
        f.fg.rotation.y = -a + Math.PI / 2;
      }
      B.floorPort.glow.material.opacity = 0.4 + 0.15 * Math.sin(t * 0.7) + B.floorPort.boost * 0.45;
      // bell wobble
      if (B.bell) {
        const bl = B.bell;
        bl.ring = Math.max(0, bl.ring - dt);
        bl.g.rotation.z = bl.ring > 0 ? Math.sin(t * 34) * 0.12 * Math.min(1, bl.ring * 2) : 0;
        bl.lever.rotation.x = bl.ring > 0 ? Math.sin(t * 30) * 0.3 * Math.min(1, bl.ring * 2) : 0;
      }
      // nautilus
      const N = B.nautilus;
      N.lit = DL.damp(N.lit, N.target, 3, dt);
      const nf = N.lit * (0.95 + 0.05 * Math.sin(t * 2.7));
      N.light.intensity = N.base * nf * dim;
      N.lensMat.emissiveIntensity = 1.5 * nf;
      N.coreG.material.opacity = 0.55 * nf;
      N.beadsMat.opacity = 0.8 * nf;
      // scale beam
      const SC = B.scale;
      SC.tilt = DL.damp(SC.tilt, SC.targetTilt ?? 0.045 + Math.sin(t * 0.5) * 0.012, 3.2, dt);
      SC.beam.rotation.z = SC.tilt + (SC.kick ? Math.sin(t * 7) * 0.09 * SC.kick : 0);
      if (SC.kick) SC.kick = Math.max(0, SC.kick - dt * 0.5);
      SC.pan.rotation.z = -SC.beam.rotation.z;
      SC.fish.rotation.z = Math.sin(t * 2.6) * 0.12;
      // postmark stamp
      const PM = B.postmark;
      if (PM.t >= 0) {
        PM.t += dt;
        const ptt = PM.t;
        PM.st.position.y = 0.04 + Math.max(0, 1 - Math.abs(ptt - 0.42) / 0.3) * 0.34;
        PM.st.rotation.z = 0.06 + Math.sin(ptt * 3.0) * 0.04 * (ptt < 0.42 ? 1 : 0.2);
        if (ptt > 0.42 && PM.flash <= 0) PM.flash = 0.6;
        if (ptt > 1.0) {
          PM.t = -1;
          PM.st.position.y = 0.04;
          PM.st.rotation.z = 0.06;
        }
      }
      PM.flash = Math.max(0, PM.flash - dt);
      PM.padMat.emissiveIntensity = 1.5 + PM.flash * 5.0 * (0.6 + 0.4 * Math.sin(t * 30));
      // chute letter run
      if (B.chute && B.chute.t >= -10) {
        const C = B.chute;
        if (C.t >= -1) {
          C.t += dt;
          C.letter.visible = true;
          if (C.t < 0) {
            const k = DL.clamp((C.t + 0.55) / 0.55, 0, 1);
            C.letter.position.set(1.62 + k * 0.02, 6.34, -4.32 + k * 0.1);
            C.letter.rotation.set(-0.2 * k, 0.1 * k, 0);
          } else {
            const u = DL.clamp(C.t / 1.35, 0, 1);
            const p = C.curve.getPoint(u);
            C.letter.position.set(p.x, p.y + 0.08, p.z);
            C.letter.rotation.set(0.1 + u * 0.35, 0.2 + u * 1.4, Math.sin(u * 9.5) * 0.25);
            if (u >= 1) {
              C.t = -100;
              C.letter.visible = false;
            }
          }
        }
      }
      if (B.update2) B.update2(dt, t, S);
    };
    return B;
  };
})();
