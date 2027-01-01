(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;

  const F_KAI = '"KaiTi","STKaiti","Kaiti SC","楷体","SimSun",serif';
  const F_SONG = '"Songti SC","SimSun","STSong",serif';
  const F_HEI = '"Microsoft YaHei","PingFang SC","Heiti SC",sans-serif';
  DL.F_KAI = F_KAI;
  DL.F_SONG = F_SONG;
  DL.F_HEI = F_HEI;

  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
  };
  const toTex = (c, repeat, linear) => {
    const t = new T.CanvasTexture(c);
    t.colorSpace = linear ? T.NoColorSpace : T.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    t.needsUpdate = true;
    return t;
  };
  const speck = (g, w, h, rnd, n, colors, a0 = 0.05, a1 = 0.16) => {
    for (let i = 0; i < n; i++) {
      g.globalAlpha = DL.rr(rnd, a0, a1);
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      const r = DL.rr(rnd, 0.5, 2.2);
      g.fillRect(rnd() * w, rnd() * h, r, r);
    }
    g.globalAlpha = 1;
  };

  // ---------------------------------------------------------------- wood
  DL.texWood = function (o = {}) {
    const w = o.w || 512, h = o.h || 512;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(o.seed || 1);
    const base = o.base || '#7a5433', dark = o.dark || '#3a2412', light = o.light || '#a67a4a';
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const planks = o.planks ?? 8;
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * ph;
      const tone = DL.rr(rnd, -14, 14);
      g.fillStyle = `rgba(${tone > 0 ? 255 : 0},${tone > 0 ? 220 : 0},${tone > 0 ? 160 : 0},${Math.abs(tone) / 170})`;
      g.fillRect(0, y0, w, ph);
      for (let k = 0; k < 26; k++) {
        const yy = y0 + rnd() * ph;
        g.strokeStyle = rnd() < 0.55 ? dark : light;
        g.globalAlpha = DL.rr(rnd, 0.06, 0.3);
        g.lineWidth = DL.rr(rnd, 0.5, 2.2);
        g.beginPath();
        const amp = DL.rr(rnd, 0.5, 3.5), ph2 = rnd() * 6, fr = DL.rr(rnd, 0.004, 0.012);
        g.moveTo(0, yy);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, yy + Math.sin(x * fr + ph2) * amp);
        g.stroke();
      }
      g.globalAlpha = 1;
      // seam
      g.fillStyle = 'rgba(12,8,5,0.82)';
      g.fillRect(0, y0 + ph - 2, w, 2.6);
      g.fillStyle = 'rgba(255,235,200,0.07)';
      g.fillRect(0, y0, w, 2);
      // butt joints
      const jx = rnd() * w;
      g.fillStyle = 'rgba(12,8,5,0.7)';
      g.fillRect(jx, y0, 2, ph);
      // knots
      if (rnd() < 0.4) {
        const kx = rnd() * w, ky = y0 + ph * DL.rr(rnd, 0.3, 0.7);
        for (let r = 10; r > 0; r -= 2) {
          g.strokeStyle = `rgba(30,16,8,${0.1 + (10 - r) * 0.03})`;
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(kx, ky, r * 1.4, r * 0.75, 0.2, 0, 7);
          g.stroke();
        }
      }
      if (o.nails) {
        for (let k = 0; k < 2; k++) {
          const nx = 14 + k * (w - 28) + DL.rr(rnd, -6, 6), ny = y0 + ph * (k ? 0.32 : 0.68);
          g.fillStyle = '#2a1a10';
          g.beginPath();
          g.arc(nx, ny, 3.2, 0, 7);
          g.fill();
          g.fillStyle = 'rgba(180,120,70,0.5)';
          g.beginPath();
          g.arc(nx - 0.8, ny - 0.8, 1.2, 0, 7);
          g.fill();
        }
      }
    }
    if (o.bleach) {
      for (let i = 0; i < o.bleach; i++) {
        g.fillStyle = `rgba(196,204,190,${DL.rr(rnd, 0.03, 0.09)})`;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, DL.rr(rnd, 20, 90), DL.rr(rnd, 6, 24), rnd(), 0, 7);
        g.fill();
      }
    }
    speck(g, w, h, rnd, 700, ['#000', '#fff', '#5a3a20'], 0.02, 0.08);
    return toTex(c, o.repeat);
  };

  DL.texDeck = function () {
    const w = 1024, h = 1024;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(77);
    g.fillStyle = '#4b3220';
    g.fillRect(0, 0, w, h);
    const cols = 16, pw = w / cols;
    for (let i = 0; i < cols; i++) {
      const x0 = i * pw;
      const tone = DL.rr(rnd, -16, 18);
      g.fillStyle = `rgba(${tone > 0 ? 220 : 0},${tone > 0 ? 170 : 0},${tone > 0 ? 110 : 0},${Math.abs(tone) / 150})`;
      g.fillRect(x0, 0, pw, h);
      for (let k = 0; k < 34; k++) {
        g.strokeStyle = rnd() < 0.6 ? '#2a1a0e' : '#8a6238';
        g.globalAlpha = DL.rr(rnd, 0.05, 0.24);
        g.lineWidth = DL.rr(rnd, 0.5, 1.8);
        const xx = x0 + rnd() * pw;
        g.beginPath();
        g.moveTo(xx, 0);
        const ph = rnd() * 9, amp = DL.rr(rnd, 0.5, 2.5);
        for (let y = 0; y <= h; y += 24) g.lineTo(xx + Math.sin(y * 0.01 + ph) * amp, y);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(8,6,4,0.85)';
      g.fillRect(x0 - 1.5, 0, 3, h);
      const jy = Math.floor(rnd() * 4) * 256 + 64;
      g.fillStyle = 'rgba(8,6,4,0.8)';
      g.fillRect(x0, jy, pw, 3);
      for (const ny of [jy + 14, jy - 12]) {
        g.fillStyle = '#c9a35a';
        g.beginPath();
        g.arc(x0 + pw / 2 + DL.rr(rnd, -8, 8), ny, 3, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(40,24,10,0.7)';
        g.beginPath();
        g.arc(x0 + pw / 2, ny + 1, 1.4, 0, 7);
        g.fill();
      }
    }
    // worn bright path & stains
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(150,120,84,${DL.rr(rnd, 0.04, 0.1)})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, DL.rr(rnd, 30, 120), DL.rr(rnd, 16, 60), rnd(), 0, 7);
      g.fill();
    }
    speck(g, w, h, rnd, 900, ['#000', '#d9b98a'], 0.02, 0.08);
    return toTex(c, [1, 1]);
  };

  // ---------------------------------------------------------------- copper / brass
  DL.texCopper = function () {
    const w = 1024, h = 512;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(9);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#8a5228');
    grd.addColorStop(0.45, '#b56f3c');
    grd.addColorStop(1, '#7c4a26');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    // plate seams (vertical copper sheets)
    for (let x = 0; x < w; x += 128) {
      g.fillStyle = 'rgba(20,10,4,0.55)';
      g.fillRect(x, 0, 3, h);
      g.fillStyle = 'rgba(255,190,120,0.12)';
      g.fillRect(x + 3, 0, 3, h);
    }
    for (let y = 64; y < h; y += 128) {
      g.fillStyle = 'rgba(20,10,4,0.4)';
      g.fillRect(0, y, w, 3);
    }
    // patina blotches
    const pat = ['rgba(78,158,143,', 'rgba(103,186,168,', 'rgba(46,96,92,', 'rgba(190,220,205,'];
    for (let i = 0; i < 150; i++) {
      const x = rnd() * w, y = rnd() * h, r = DL.rr(rnd, 6, 70);
      const col = pat[Math.floor(rnd() * pat.length)];
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col + DL.rr(rnd, 0.25, 0.6) + ')');
      gr.addColorStop(0.7, col + '0.14)');
      gr.addColorStop(1, col + '0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // dark oxide blotches
    for (let i = 0; i < 80; i++) {
      const x = rnd() * w, y = rnd() * h, r = DL.rr(rnd, 10, 60);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(46,30,22,0.42)');
      gr.addColorStop(1, 'rgba(40,26,20,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // scratches
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(255,214,160,${DL.rr(rnd, 0.12, 0.4)})`;
      g.lineWidth = DL.rr(rnd, 0.5, 1.4);
      g.beginPath();
      const x = rnd() * w, y = rnd() * h, l = DL.rr(rnd, 20, 120);
      g.moveTo(x, y);
      g.lineTo(x + l, y + DL.rr(rnd, -10, 10));
      g.stroke();
    }
    speck(g, w, h, rnd, 1200, ['#e8b98a', '#2a1b12', '#bfe5d8'], 0.03, 0.12);
    return toTex(c, [1, 1]);
  };

  DL.texBrushed = function (base = '#c79a4f', dark = '#6e4a1c') {
    const [c, g] = mk(256, 256);
    const rnd = DL.rng(31);
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
      g.strokeStyle = rnd() < 0.5 ? dark : '#ffe0a0';
      g.globalAlpha = DL.rr(rnd, 0.03, 0.13);
      g.lineWidth = DL.rr(rnd, 0.4, 1.3);
      const y = rnd() * 256, x = rnd() * 256, l = DL.rr(rnd, 20, 120);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + l, y + DL.rr(rnd, -1, 1));
      g.stroke();
    }
    g.globalAlpha = 1;
    return toTex(c, [1, 1]);
  };

  // hammered brass (mailbox doors)
  DL.texHammered = function () {
    const [c, g] = mk(256, 256);
    const rnd = DL.rng(5);
    g.fillStyle = '#c69a52';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = DL.rr(rnd, 5, 13);
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,232,182,0.35)');
      gr.addColorStop(0.7, 'rgba(160,110,50,0.12)');
      gr.addColorStop(1, 'rgba(60,36,12,0.28)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = DL.rr(rnd, 8, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rnd() < 0.6 ? 'rgba(78,158,143,0.4)' : 'rgba(52,34,18,0.45)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return toTex(c, [1, 1]);
  };

  // ---------------------------------------------------------------- generic engraved plaque
  // opts: w,h, bg ('brass'|'wood'|'darkbrass'|'brasspat'), lines: [{t, size, x, y, align, script, color, rot}], inset, radius
  DL.texPlaque = function (o) {
    const w = o.w || 512, h = o.h || 160;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(o.seed || 3);
    if (o.bg === 'wood') {
      g.fillStyle = '#5a3c22';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = `rgba(${rnd() < 0.5 ? '25,14,6' : '150,110,70'},${DL.rr(rnd, 0.06, 0.2)})`;
        g.lineWidth = DL.rr(rnd, 0.6, 2);
        const y = rnd() * h;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 24) g.lineTo(x, y + Math.sin(x * 0.01 + y) * DL.rr(rnd, 0.5, 2.5));
        g.stroke();
      }
    } else if (o.bg === 'pat') {
      g.fillStyle = '#b78d4a';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        const x = rnd() * w, y = rnd() * h, r = DL.rr(rnd, 6, 30);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, rnd() < 0.6 ? 'rgba(78,158,143,0.4)' : 'rgba(56,36,16,0.4)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    } else {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#b98a44');
      gr.addColorStop(0.35, '#e2ba74');
      gr.addColorStop(0.55, '#c59a52');
      gr.addColorStop(1, '#8f6a32');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        g.strokeStyle = `rgba(${rnd() < 0.5 ? '90,60,20' : '255,230,180'},${DL.rr(rnd, 0.03, 0.1)})`;
        g.lineWidth = 1;
        const y = rnd() * h;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + DL.rr(rnd, -1.5, 1.5));
        g.stroke();
      }
    }
    if (o.inset) {
      g.strokeStyle = 'rgba(40,24,8,0.55)';
      g.lineWidth = Math.max(2, h * 0.03);
      g.beginPath();
      g.roundRect(w * 0.04, h * 0.08, w * 0.92, h * 0.84, Math.min(w, h) * 0.08);
      g.stroke();
      g.strokeStyle = 'rgba(255,232,180,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(w * 0.04 + 2, h * 0.08 + 2, w * 0.92, h * 0.84, Math.min(w, h) * 0.08);
      g.stroke();
    }
    for (const L of o.lines || []) {
      const size = L.size || h * 0.5;
      g.font = `${L.weight || 'bold'} ${size}px ${L.font || DL.F_KAI}`;
      g.textAlign = L.align || 'center';
      g.textBaseline = 'middle';
      const x = L.x ?? w / 2, y = L.y ?? h / 2;
      g.save();
      g.translate(x, y);
      if (L.rot) g.rotate(L.rot);
      if (L.engrave !== false) {
        g.fillStyle = L.groove || 'rgba(34,20,8,0.82)';
        if (L.script) {
          g.save();
          g.translate(size * 0.045, size * 0.05);
          g.fillText(L.t, 0, 0);
          g.restore();
        } else g.fillText(L.t, size * 0.02, size * 0.045);
      }
      g.fillStyle = L.color || 'rgba(255,232,178,0.95)';
      if (L.script) {
        g.save();
        g.transform(1, 0, -0.16, 1, 0, 0);
        g.fillText(L.t, 0, 0);
        g.restore();
      } else g.fillText(L.t, 0, 0);
      if (L.stroke) {
        g.strokeStyle = L.stroke;
        g.lineWidth = 1.2;
        if (L.script) {
          g.save();
          g.transform(1, 0, -0.16, 1, 0, 0);
          g.strokeText(L.t, 0, 0);
          g.restore();
        } else g.strokeText(L.t, 0, 0);
      }
      g.restore();
    }
    if (o.patina) {
      for (let i = 0; i < o.patina; i++) {
        const x = rnd() * w, y = rnd() * h, r = DL.rr(rnd, 4, 16);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(66,120,104,0.5)');
        gr.addColorStop(1, 'rgba(66,120,104,0)');
        g.fillStyle = gr;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    }
    return toTex(c);
  };

  // ---------------------------------------------------------------- specific signs / papers
  DL.texNameplate = () =>
    DL.texPlaque({
      w: 1024,
      h: 232,
      seed: 12,
      inset: true,
      patina: 8,
      lines: [
        { t: '深海邮局 · 大肥鱼的夜班', size: 104, y: 98, x: 500, color: 'rgba(255,236,190,0.96)', groove: 'rgba(30,18,6,0.9)' },
        { t: '1:50 · 夜班限定', size: 38, y: 190, x: 930, align: 'right', font: DL.F_SONG, color: 'rgba(255,232,180,0.85)' },
      ],
    });

  DL.texRuler = () =>
    DL.tex(
      128,
      1024,
      (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, '#8a6a34');
        gr.addColorStop(0.4, '#dcb672');
        gr.addColorStop(0.6, '#cfa65c');
        gr.addColorStop(1, '#7c5c2c');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        const top = 70, bot = 990;
        g.strokeStyle = 'rgba(30,18,6,0.9)';
        g.fillStyle = 'rgba(28,16,6,0.92)';
        for (let i = 0; i <= 200; i++) {
          const y = bot - ((bot - top) * i) / 200;
          const len = i % 50 === 0 ? 46 : i % 10 === 0 ? 30 : i % 5 === 0 ? 20 : 11;
          g.lineWidth = i % 50 === 0 ? 3 : 1.4;
          g.beginPath();
          g.moveTo(w - 6, y);
          g.lineTo(w - 6 - len, y);
          g.stroke();
          if (i % 50 === 0) {
            g.font = `bold 26px ${DL.F_SONG}`;
            g.textAlign = 'right';
            g.textBaseline = 'middle';
            g.fillText(i + ' m', w - 58, y);
          }
        }
      },
      {},
    );

  DL.texLedger = () => {
    const w = 1024, h = 640;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(21);
    g.fillStyle = '#e7d7b4';
    g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(120,90,50,0.35)');
    gr.addColorStop(0.06, 'rgba(120,90,50,0)');
    gr.addColorStop(0.5, 'rgba(90,66,36,0.42)');
    gr.addColorStop(0.54, 'rgba(120,90,50,0)');
    gr.addColorStop(0.94, 'rgba(120,90,50,0)');
    gr.addColorStop(1, 'rgba(110,82,46,0.32)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(150,110,60,${DL.rr(rnd, 0.04, 0.12)})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, DL.rr(rnd, 18, 80), DL.rr(rnd, 10, 40), rnd(), 0, 7);
      g.fill();
    }
    g.strokeStyle = 'rgba(40,60,110,0.62)';
    g.fillStyle = 'rgba(34,52,100,0.86)';
    // left page table
    const lx = 56, lw = 410;
    g.lineWidth = 2;
    for (let r = 0; r < 9; r++) {
      const y = 96 + r * 54;
      g.beginPath();
      g.moveTo(lx, y);
      g.lineTo(lx + lw, y);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(lx, 78);
    g.lineTo(lx + lw, 78);
    g.stroke();
    for (const fx of [0, 96, 206, 296, lw]) {
      g.beginPath();
      g.moveTo(lx + fx, 78);
      g.lineTo(lx + fx, 96 + 8 * 54);
      g.stroke();
    }
    g.font = `24px ${DL.F_KAI}`;
    g.fillText('日期', lx + 10, 72);
    g.fillText('收件人', lx + 104, 72);
    g.fillText('重量', lx + 212, 72);
    g.fillText('潮位', lx + 300, 72);
    g.font = `20px ${DL.F_KAI}`;
    const names = ['给海', '给风', '给三岁的你', '给旧地址', '给失眠的鲸', '给远航的水手', '给未来的自己'];
    const tides = ['高', '中', '低', '高', '中', '高', '低'];
    for (let r = 0; r < 8; r++) {
      g.save();
      g.translate(lx + 6, 96 + r * 54 + 34);
      g.rotate(DL.rr(rnd, -0.02, 0.02));
      g.fillText(['冬月廿二', '冬月廿六', '冬月廿九', '腊月初一', '腊月初三', '腊月初六', '腊月初八', '腊月初九'][r], 0, 0);
      g.restore();
      g.save();
      g.translate(lx + 100, 96 + r * 54 + 34);
      g.rotate(DL.rr(rnd, -0.02, 0.02));
      g.fillText(names[r], 0, 0);
      g.restore();
      g.fillText([18, 22, 9, 31, 14, 26, 20, 17][r] + ' 克', lx + 212, 96 + r * 54 + 34);
      g.fillText(tides[r], lx + 304, 96 + r * 54 + 34);
    }
    // ink blot
    const gr2 = g.createRadialGradient(430, 470, 0, 430, 470, 34);
    gr2.addColorStop(0, 'rgba(16,26,70,0.75)');
    gr2.addColorStop(0.6, 'rgba(20,34,88,0.35)');
    gr2.addColorStop(1, 'rgba(20,34,88,0)');
    g.fillStyle = gr2;
    g.fillRect(380, 420, 100, 100);
    // right page: latest entry
    g.save();
    g.translate(556, 150);
    g.rotate(-0.013);
    g.font = `bold 44px ${DL.F_KAI}`;
    g.fillStyle = 'rgba(28,44,96,0.92)';
    g.fillText('腊月初十 · 第 01 号信箱', 0, 0);
    g.font = `36px ${DL.F_KAI}`;
    g.fillText('二十二克（含一颗眼泪的咸味）', 0, 62);
    g.fillText('潮位：高', 0, 120);
    g.fillText('值班人：', 0, 196);
    g.restore();
    // fish doodle
    g.save();
    g.translate(850, 322);
    g.strokeStyle = 'rgba(28,44,96,0.92)';
    g.lineWidth = 4.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(20, -26, 62, -22, 78, 0);
    g.bezierCurveTo(62, 22, 20, 26, 0, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-24, -20);
    g.lineTo(-16, 0);
    g.lineTo(-24, 20);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(56, -4, 4.5, 0, 7);
    g.fillStyle = 'rgba(28,44,96,0.92)';
    g.fill();
    g.restore();
    for (let r = 0; r < 6; r++) {
      g.strokeStyle = 'rgba(40,60,110,0.22)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(556, 400 + r * 40);
      g.lineTo(980, 400 + r * 40);
      g.stroke();
    }
    // pressed kelp bookmark strip
    g.fillStyle = 'rgba(74,94,42,0.8)';
    g.beginPath();
    g.moveTo(512, 40);
    g.bezierCurveTo(500, 200, 528, 380, 506, 610);
    g.bezierCurveTo(492, 400, 486, 200, 498, 40);
    g.closePath();
    g.fill();
    // aged edges
    const eg = g.createLinearGradient(0, 0, 0, h);
    eg.addColorStop(0, 'rgba(96,66,30,0.4)');
    eg.addColorStop(0.08, 'rgba(96,66,30,0)');
    eg.addColorStop(0.92, 'rgba(96,66,30,0)');
    eg.addColorStop(1, 'rgba(96,66,30,0.42)');
    g.fillStyle = eg;
    g.fillRect(0, 0, w, h);
    speck(g, w, h, rnd, 500, ['#7a5a30', '#fff6dd'], 0.03, 0.1);
    return toTex(c);
  };

  DL.texHandPaper = (text, o = {}) => {
    const w = o.w || 640, h = o.h || 460;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(o.seed || 33);
    g.fillStyle = o.bg || '#dde3dc';
    g.fillRect(0, 0, w, h);
    // fibers
    for (let i = 0; i < 420; i++) {
      g.strokeStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '90,110,110'},${DL.rr(rnd, 0.05, 0.22)})`;
      g.lineWidth = DL.rr(rnd, 0.4, 1.2);
      const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = DL.rr(rnd, 3, 16);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5 - 3, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    // watermark wave
    g.strokeStyle = 'rgba(120,140,150,0.22)';
    g.lineWidth = 7;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      for (let x = w * 0.2; x <= w * 0.8; x += 8) {
        const y = h * 0.68 + k * 16 + Math.sin(x * 0.05 + k) * 8;
        if (x === w * 0.2) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    if (text) {
      g.fillStyle = 'rgba(20,32,74,0.9)';
      g.font = `${o.size || 34}px ${DL.F_KAI}`;
      g.textBaseline = 'top';
      const lines = text.split('\n');
      lines.forEach((ln, i) => g.fillText(ln, o.x ?? 56, (o.y ?? 64) + i * (o.lh || 52)));
    }
    if (o.aged) {
      const eg = g.createLinearGradient(0, 0, w, 0);
      eg.addColorStop(0, 'rgba(120,96,56,0.35)');
      eg.addColorStop(0.07, 'rgba(120,96,56,0)');
      eg.addColorStop(0.93, 'rgba(120,96,56,0)');
      eg.addColorStop(1, 'rgba(120,96,56,0.35)');
      g.fillStyle = eg;
      g.fillRect(0, 0, w, h);
    }
    speck(g, w, h, rnd, 260, ['#8a8f80', '#ffffff'], 0.02, 0.08);
    return toTex(c);
  };

  DL.texNewspaper = () => {
    const w = 512, h = 640;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(88);
    g.fillStyle = '#d9cfb2';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = `rgba(140,110,60,${DL.rr(rnd, 0.04, 0.1)})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, DL.rr(rnd, 20, 90), DL.rr(rnd, 12, 50), rnd(), 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(26,34,58,0.92)';
    g.textAlign = 'center';
    g.font = `bold 74px ${DL.F_SONG}`;
    g.fillText('海底晚报', w / 2, 92);
    g.fillRect(24, 110, w - 48, 4);
    g.fillRect(24, 118, w - 48, 1.5);
    g.font = `20px ${DL.F_SONG}`;
    g.textAlign = 'left';
    g.fillText('第 4096 期 · 潮汐历 腊月初十', 26, 142);
    g.textAlign = 'right';
    g.fillText('今日四版', w - 26, 142);
    g.fillRect(24, 152, w - 48, 1.5);
    g.textAlign = 'center';
    g.font = `bold 62px ${DL.F_KAI}`;
    g.fillText('今夜有鲸经过', w / 2, 232);
    g.font = `24px ${DL.F_KAI}`;
    g.fillText('—— 请关小灯，慢慢看 ——', w / 2, 270);
    // whale tail sketch in blue ink
    g.save();
    g.translate(w / 2, 392);
    g.strokeStyle = 'rgba(30,70,140,0.85)';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-8, 96);
    g.bezierCurveTo(-4, 40, -8, 16, -4, 0);
    g.bezierCurveTo(-40, -10, -84, -44, -92, -74);
    g.bezierCurveTo(-60, -62, -24, -40, -6, -22);
    g.bezierCurveTo(-4, -46, -12, -62, -6, -70);
    g.moveTo(0, 0);
    g.bezierCurveTo(22, -26, 50, -52, 84, -62);
    g.bezierCurveTo(74, -34, 46, -8, 8, 4);
    g.bezierCurveTo(14, -18, 10, -40, 12, -58);
    g.stroke();
    g.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const a = -1.2 + i * 0.28;
      g.beginPath();
      g.moveTo(Math.sin(a) * 14, 6 + Math.cos(a) * 6);
      g.quadraticCurveTo(Math.sin(a) * 52, 24 + Math.cos(a) * 26, Math.sin(a) * 80, 18 + Math.cos(a) * 44);
      g.stroke();
    }
    g.restore();
    g.textAlign = 'left';
    g.fillStyle = 'rgba(40,40,44,0.72)';
    g.font = `17px ${DL.F_SONG}`;
    const col = ['今晚约亥时，一头蓝鲸将自西', '向东经过邮局后方的深水。它经', '过时，屋里的铜壶会轻轻发颤，', '灯水母会多眨几次眼。请不要惊', '动它，也请把灯留着。', '', '鲸歌有三个音，低得几乎听不', '见，却能让整间邮局记住很久。'];
    col.forEach((ln, i) => g.fillText(ln, 36, 486 + i * 19));
    g.fillStyle = 'rgba(30,40,70,0.8)';
    g.fillRect(300, 464, 180, 2);
    g.font = `bold 21px ${DL.F_KAI}`;
    g.fillText('中缝小天气', 304, 492);
    g.font = `18px ${DL.F_KAI}`;
    g.fillText('明日潮位：偏高', 304, 520);
    g.fillText('有零星气泡雨', 304, 544);
    g.fillText('海雪：缓，转西南', 304, 568);
    speck(g, w, h, rnd, 400, ['#7a6a48', '#fff2c8'], 0.03, 0.1);
    return toTex(c);
  };

  DL.texStampSheet = () => {
    const w = 512, h = 512;
    const [c, g] = mk(w, h);
    g.fillStyle = '#e9dcc0';
    g.fillRect(0, 0, w, h);
    const cols = 4, rows = 4, cw = w / cols, ch = h / rows;
    const cols2 = ['#27406e', '#7a3b5c', '#2f6a6a', '#8a5a2a', '#3c3f78', '#6a4a86'];
    const motif = ['moon', 'crab', 'tail', 'boat', 'lamp', 'star', 'shell', 'fish'];
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const x = k * cw + 12, y = r * ch + 12, ww = cw - 24, hh = ch - 24;
        if (r === rows - 1 && k === 0) {
          // torn stamp corner (white edge)
          g.fillStyle = '#f6efe0';
          g.fillRect(x, y, ww, hh);
          g.strokeStyle = 'rgba(150,130,90,0.6)';
          g.setLineDash([4, 5]);
          g.strokeRect(x + 3, y + 3, ww - 6, hh - 6);
          g.setLineDash([]);
          g.fillStyle = 'rgba(120,150,180,0.18)';
          g.fillRect(x, y, ww, hh * 0.35);
          continue;
        }
        const col = cols2[(r * cols + k) % cols2.length];
        const gr = g.createLinearGradient(x, y, x + ww, y + hh);
        gr.addColorStop(0, col);
        gr.addColorStop(1, '#16213f');
        g.fillStyle = gr;
        g.fillRect(x, y, ww, hh);
        g.fillStyle = 'rgba(255,236,190,0.88)';
        const cx = x + ww / 2, cy = y + hh / 2, m = motif[(r * cols + k) % motif.length];
        if (m === 'moon') {
          g.beginPath();
          g.arc(cx, cy - 6, 24, 0, 7);
          g.fill();
          g.fillStyle = col;
          g.beginPath();
          g.arc(cx + 11, cy - 12, 20, 0, 7);
          g.fill();
          g.strokeStyle = 'rgba(255,236,190,0.8)';
          g.lineWidth = 3;
          for (let i = 0; i < 3; i++) {
            g.beginPath();
            g.moveTo(x + 12, y + hh - 26 + i * 8);
            g.quadraticCurveTo(cx, y + hh - 34 + i * 8, x + ww - 12, y + hh - 26 + i * 8);
            g.stroke();
          }
        } else if (m === 'crab') {
          g.beginPath();
          g.ellipse(cx, cy, 22, 15, 0, 0, 7);
          g.fill();
          g.strokeStyle = 'rgba(255,236,190,0.88)';
          g.lineWidth = 4;
          for (const s of [-1, 1]) {
            g.beginPath();
            g.moveTo(cx + s * 18, cy - 6);
            g.lineTo(cx + s * 30, cy - 20);
            g.stroke();
            g.beginPath();
            g.arc(cx + s * 32, cy - 24, 7, 0, 7);
            g.stroke();
            for (let j = 0; j < 3; j++) {
              g.beginPath();
              g.moveTo(cx + s * 14, cy + 8);
              g.lineTo(cx + s * 30, cy + 18 + j * 3);
              g.stroke();
            }
          }
        } else if (m === 'tail') {
          g.beginPath();
          g.moveTo(cx, cy + 26);
          g.bezierCurveTo(cx - 4, cy, cx - 26, cy - 12, cx - 34, cy - 28);
          g.bezierCurveTo(cx - 14, cy - 20, cx - 4, cy - 6, cx, cy - 14);
          g.bezierCurveTo(cx + 8, cy - 8, cx + 20, cy - 22, cx + 34, cy - 28);
          g.bezierCurveTo(cx + 26, cy - 8, cx + 6, cy + 4, cx, cy + 26);
          g.fill();
        } else if (m === 'boat') {
          g.beginPath();
          g.moveTo(cx - 34, cy + 4);
          g.lineTo(cx + 34, cy + 4);
          g.lineTo(cx + 20, cy + 22);
          g.lineTo(cx - 20, cy + 22);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(cx, cy + 2);
          g.lineTo(cx, cy - 34);
          g.lineTo(cx + 26, cy + 2);
          g.closePath();
          g.fill();
        } else if (m === 'lamp') {
          g.fillRect(cx - 4, cy - 32, 8, 16);
          g.beginPath();
          g.arc(cx, cy + 2, 22, 0, 7);
          g.fill();
          g.fillStyle = col;
          g.beginPath();
          g.arc(cx - 7, cy - 3, 5, 0, 7);
          g.fill();
          g.fillStyle = 'rgba(255,236,190,0.88)';
          for (let i = 0; i < 4; i++) {
            g.beginPath();
            g.arc(cx - 22 + i * 15, cy + 34, 3, 0, 7);
            g.fill();
          }
        } else if (m === 'star') {
          g.beginPath();
          for (let i = 0; i < 10; i++) {
            const rr = i % 2 ? 9 : 26, a = (Math.PI * i) / 5 - Math.PI / 2;
            g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
          }
          g.closePath();
          g.fill();
        } else if (m === 'shell') {
          g.beginPath();
          g.moveTo(cx, cy + 24);
          for (let i = 0; i <= 12; i++) {
            const a = Math.PI + (i / 12) * Math.PI;
            g.lineTo(cx + Math.cos(a) * 30, cy + 12 + Math.sin(a) * 34);
          }
          g.closePath();
          g.fill();
        } else {
          g.beginPath();
          g.ellipse(cx - 6, cy, 24, 13, 0, 0, 7);
          g.fill();
          g.beginPath();
          g.moveTo(cx + 16, cy);
          g.lineTo(cx + 32, cy - 12);
          g.lineTo(cx + 32, cy + 12);
          g.closePath();
          g.fill();
        }
        // perforation
        g.strokeStyle = 'rgba(255,252,240,0.85)';
        g.setLineDash([2, 5]);
        g.lineWidth = 2;
        g.strokeRect(x - 1, y - 1, ww + 2, hh + 2);
        g.setLineDash([]);
      }
    }
    return toTex(c);
  };

  DL.texMap = () => {
    const w = 768, h = 620;
    const [c, g] = mk(w, h);
    const rnd = DL.rng(44);
    g.fillStyle = '#d9c48f';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '120,88,40' : '245,226,180'},${DL.rr(rnd, 0.04, 0.12)})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, DL.rr(rnd, 30, 120), DL.rr(rnd, 16, 60), rnd(), 0, 7);
      g.fill();
    }
    // sea lines
    g.strokeStyle = 'rgba(70,96,120,0.25)';
    g.lineWidth = 1.2;
    for (let y = 40; y < h; y += 46) {
      g.beginPath();
      for (let x = 20; x <= w - 20; x += 12) g.lineTo(x, y + Math.sin(x * 0.02 + y) * 5);
      g.stroke();
    }
    // landmass blobs
    const blob = (cx, cy, r, rot) => {
      g.fillStyle = 'rgba(150,128,86,0.65)';
      g.strokeStyle = 'rgba(70,50,26,0.7)';
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * 6.283;
        const rr = r * (0.72 + 0.3 * Math.sin(a * 3 + rot) * Math.cos(a * 2 + rot * 2));
        const x = cx + Math.cos(a) * rr * 1.35, y = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fill();
      g.stroke();
    };
    blob(150, 150, 66, 0.4);
    blob(640, 470, 76, 1.2);
    blob(560, 130, 44, 2.1);
    blob(190, 470, 48, 0.9);
    g.fillStyle = 'rgba(60,40,20,0.7)';
    g.font = `20px ${DL.F_KAI}`;
    g.fillText('北 纬 三 十 度', 96, 140);
    g.fillText('信 风 群 岛', 580, 486);
    // current arrows
    g.strokeStyle = 'rgba(36,70,120,0.6)';
    g.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) {
      const x = 230 + i * 62, y = 300 + Math.sin(i * 1.3) * 60;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 26, y - 22, x + 52, y + 6);
      g.stroke();
      g.beginPath();
      g.moveTo(x + 52, y + 6);
      g.lineTo(x + 40, y + 2);
      g.moveTo(x + 52, y + 6);
      g.lineTo(x + 44, y + 16);
      g.stroke();
    }
    // compass
    g.save();
    g.translate(96, 300);
    g.strokeStyle = 'rgba(50,34,16,0.8)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, 0, 36, 0, 7);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const l = i % 2 ? 20 : 34;
      g.beginPath();
      g.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      g.stroke();
    }
    g.fillStyle = 'rgba(50,34,16,0.85)';
    g.font = `20px ${DL.F_SONG}`;
    g.fillText('北', -10, -46);
    g.restore();
    // threads connecting pins
    const pins = [
      [300, 170], [360, 230], [430, 200], [470, 300], [390, 360], [320, 420], [250, 330], [520, 220],
    ];
    const colors = ['#c0392b', '#e0a030', '#2f8f7f', '#e8e2d0', '#33559a'];
    for (let i = 0; i < pins.length; i++) {
      const a = pins[i], b = pins[(i * 3 + 2) % pins.length];
      g.strokeStyle = colors[i % colors.length];
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.quadraticCurveTo((a[0] + b[0]) / 2 + 20, (a[1] + b[1]) / 2 - 26, b[0], b[1]);
      g.stroke();
    }
    for (const p of pins) {
      g.fillStyle = '#b98d3e';
      g.beginPath();
      g.arc(p[0], p[1], 6.5, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,240,190,0.8)';
      g.beginPath();
      g.arc(p[0] - 2, p[1] - 2, 2.4, 0, 7);
      g.fill();
    }
    // pinned labels
    const labs = ['给海', '给风', '给失眠的鲸', '给旧地址', '给三岁的你'];
    pins.forEach((p, i) => {
      if (i >= labs.length) return;
      g.save();
      g.translate(p[0] + 12, p[1] + 10);
      g.rotate(DL.rr(rnd, -0.12, 0.12));
      g.fillStyle = 'rgba(246,238,214,0.92)';
      g.fillRect(0, 0, 76, 26);
      g.strokeStyle = 'rgba(90,70,40,0.5)';
      g.strokeRect(0, 0, 76, 26);
      g.fillStyle = 'rgba(40,30,18,0.9)';
      g.font = `17px ${DL.F_KAI}`;
      g.fillText(labs[i], 5, 19);
      g.restore();
    });
    g.fillStyle = 'rgba(70,30,24,0.82)';
    g.font = `22px ${DL.F_KAI}`;
    g.save();
    g.translate(32, h - 34);
    g.rotate(-0.015);
    g.fillText('海流改道，请走第 3 个邮筒。', 0, 0);
    g.restore();
    speck(g, w, h, rnd, 380, ['#6a5430', '#fff2cc'], 0.03, 0.1);
    return toTex(c);
  };

  DL.texPostmark = () => {
    const [c, g] = mk(512, 512);
    g.clearRect(0, 0, 512, 512);
    const cx = 256, cy = 256;
    g.strokeStyle = 'rgba(150,220,255,0.95)';
    g.fillStyle = 'rgba(150,220,255,0.95)';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(cx, cy, 226, 0, 7);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, cy, 150, 0, 7);
    g.stroke();
    // outer text along arc
    const text = '潮汐邮局 · 潮汐邮局 · 潮汐邮局 · ';
    g.font = `bold 44px ${DL.F_KAI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < text.length; i++) {
      const a = -Math.PI / 2 + ((i - text.length / 2 + 0.5) / text.length) * Math.PI * 1.86;
      g.save();
      g.translate(cx + Math.cos(a) * 188, cy + Math.sin(a) * 188);
      g.rotate(a + Math.PI / 2);
      g.fillText(text[i], 0, 0);
      g.restore();
    }
    // wave lines
    g.lineWidth = 6;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      for (let x = cx - 110; x <= cx + 110; x += 8) g.lineTo(x, cy + 36 + k * 22 + Math.sin(x * 0.08 + k) * 9);
      g.stroke();
    }
    // fish silhouette
    g.beginPath();
    g.ellipse(cx - 6, cy - 24, 56, 28, 0, 0, 7);
    g.fill();
    g.beginPath();
    g.moveTo(cx + 40, cy - 24);
    g.lineTo(cx + 86, cy - 52);
    g.lineTo(cx + 74, cy - 24);
    g.lineTo(cx + 86, cy + 4);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(10,20,40,0.9)';
    g.beginPath();
    g.arc(cx - 34, cy - 30, 7, 0, 7);
    g.fill();
    // small stars
    const rnd = DL.rng(6);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(190,235,255,${DL.rr(rnd, 0.3, 0.9)})`;
      const a = rnd() * 6.28, r = DL.rr(rnd, 160, 230);
      g.beginPath();
      g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, DL.rr(rnd, 1, 3.2), 0, 7);
      g.fill();
    }
    return toTex(c);
  };

  DL.texTideClock = () => {
    const s = 512;
    const [c, g] = mk(s, s);
    const cx = s / 2, cy = s / 2;
    const gr = g.createRadialGradient(cx - 50, cy - 60, 20, cx, cy, 250);
    gr.addColorStop(0, '#6a4a2c');
    gr.addColorStop(1, '#3a2616');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, 250, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(240,214,150,0.75)';
    g.fillStyle = 'rgba(245,226,180,0.92)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, 228, 0, 7);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 132, 0, 7);
    g.stroke();
    const rnd = DL.rng(15);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * 182, y = cy + Math.sin(a) * 182;
      g.save();
      g.translate(x, y);
      g.rotate(a + Math.PI / 2);
      g.fillStyle = 'rgba(245,226,180,0.9)';
      if (i % 3 === 0) {
        // little fish
        g.beginPath();
        g.ellipse(-2, 0, 13, 7, 0, 0, 7);
        g.fill();
        g.beginPath();
        g.moveTo(9, 0);
        g.lineTo(20, -8);
        g.lineTo(17, 0);
        g.lineTo(20, 8);
        g.fill();
      } else if (i % 3 === 1) {
        // shell
        g.beginPath();
        g.arc(0, 4, 13, Math.PI, 0);
        g.closePath();
        g.fill();
      } else {
        // star
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const rr = k % 2 ? 5 : 12, aa = (k * Math.PI) / 5;
          g.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
        }
        g.closePath();
        g.fill();
      }
      g.restore();
      // tick marks
      g.strokeStyle = 'rgba(240,220,170,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a + 0.26) * 224, cy + Math.sin(a + 0.26) * 224);
      g.lineTo(cx + Math.cos(a + 0.26) * 210, cy + Math.sin(a + 0.26) * 210);
      g.stroke();
    }
    g.fillStyle = 'rgba(240,220,170,0.8)';
    g.font = `26px ${DL.F_KAI}`;
    g.textAlign = 'center';
    g.fillText('潮 汐 钟', cx, cy + 108);
    speck(g, s, s, rnd, 500, ['#1a0e06', '#c9a05a'], 0.04, 0.12);
    return toTex(c);
  };

  DL.texMoonDisk = () => {
    const [c, g] = mk(128, 128);
    const gr = g.createRadialGradient(70, 50, 4, 64, 64, 60);
    gr.addColorStop(0, '#f1ead0');
    gr.addColorStop(0.7, '#c9c2a4');
    gr.addColorStop(1, '#8a8468');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(64, 64, 58, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(120,112,90,0.4)';
    for (const [x, y, r] of [[44, 48, 10], [78, 72, 14], [58, 86, 7], [86, 44, 6]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    return toTex(c);
  };

  DL.texPortholeGlass = () => {
    const s = 256;
    const [c, g] = mk(s, s);
    const gr = g.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,214,150,0.30)');
    gr.addColorStop(0.72, 'rgba(255,196,120,0.22)');
    gr.addColorStop(0.9, 'rgba(210,230,235,0.30)');
    gr.addColorStop(1, 'rgba(160,200,215,0.42)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    const rnd = DL.rng(7);
    // condensation droplets at edge
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.28, r = DL.rr(rnd, 96, 122);
      const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
      g.fillStyle = 'rgba(230,245,255,0.55)';
      g.beginPath();
      g.arc(x, y, DL.rr(rnd, 1.5, 4), 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath();
      g.arc(x - 1, y - 1, 1, 0, 7);
      g.fill();
    }
    // faint scratch
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(140, 58);
    g.lineTo(214, 112);
    g.stroke();
    return toTex(c);
  };

  DL.texFeather = () => {
    const [c, g] = mk(128, 512);
    g.clearRect(0, 0, 128, 512);
    g.strokeStyle = 'rgba(226,228,232,0.95)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(64, 508);
    g.lineTo(64, 16);
    g.stroke();
    const rnd = DL.rng(51);
    for (let i = 0; i < 120; i++) {
      const t = i / 120;
      const y = 480 - t * 450;
      const len = 16 + Math.sin(t * Math.PI) * 46;
      const a = 0.35 + (1 - t) * 0.35 + (rnd() - 0.5) * 0.1;
      for (const s of [-1, 1]) {
        g.strokeStyle = `rgba(${228 + Math.floor(rnd() * 20)},${232 + Math.floor(rnd() * 18)},${238},${0.55 + rnd() * 0.4})`;
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(64, y);
        g.quadraticCurveTo(64 + s * len * 0.6, y - len * 0.35 * a, 64 + s * len, y - len * 0.9 * a);
        g.stroke();
      }
    }
    // blue ink stain at tip
    g.fillStyle = 'rgba(30,60,150,0.75)';
    g.beginPath();
    g.ellipse(64, 496, 6, 18, 0, 0, 7);
    g.fill();
    return toTex(c);
  };

  DL.texKelp = () => {
    const [c, g] = mk(64, 256);
    g.clearRect(0, 0, 64, 256);
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#8a9a3a');
    gr.addColorStop(0.5, '#5f7a2e');
    gr.addColorStop(1, '#3f5a24');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(32, 2);
    g.bezierCurveTo(58, 60, 10, 120, 40, 190);
    g.bezierCurveTo(50, 224, 36, 244, 32, 254);
    g.bezierCurveTo(22, 230, 8, 196, 22, 150);
    g.bezierCurveTo(36, 110, 6, 60, 32, 2);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(190,200,110,0.35)';
    for (let i = 0; i < 12; i++) {
      g.beginPath();
      g.arc(32 + Math.sin(i * 1.7) * 8, 20 + i * 19, 2.6, 0, 7);
      g.fill();
    }
    g.strokeStyle = 'rgba(40,56,20,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(32, 4);
    g.bezierCurveTo(50, 70, 18, 130, 34, 200);
    g.stroke();
    return toTex(c);
  };

  DL.texSand = () => {
    const s = 512;
    const [c, g] = mk(s, s);
    const rnd = DL.rng(19);
    g.fillStyle = '#8d8468';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '60,54,38' : '210,196,160'},${DL.rr(rnd, 0.04, 0.15)})`;
      g.beginPath();
      g.ellipse(rnd() * s, rnd() * s, DL.rr(rnd, 20, 90), DL.rr(rnd, 6, 20), rnd() * 0.4 - 0.2, 0, 7);
      g.fill();
    }
    // ripples
    for (let k = 0; k < 22; k++) {
      const y = k * 24 + 10;
      g.strokeStyle = `rgba(214,200,164,${DL.rr(rnd, 0.10, 0.24)})`;
      g.lineWidth = DL.rr(rnd, 3, 7);
      g.beginPath();
      for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.02 + k * 1.3) * 8 + Math.sin(x * 0.05 + k) * 3);
      g.stroke();
      g.strokeStyle = 'rgba(52,46,32,0.18)';
      g.lineWidth = 3;
      g.beginPath();
      for (let x = 0; x <= s; x += 16) g.lineTo(x, y + 8 + Math.sin(x * 0.02 + k * 1.3) * 8);
      g.stroke();
    }
    speck(g, s, s, rnd, 1800, ['#3a3424', '#f0e4c0', '#b09a70'], 0.05, 0.2);
    return toTex(c, [1, 1]);
  };

  DL.texWhale = () => {
    const [c, g] = mk(512, 256);
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#35465a');
    gr.addColorStop(0.55, '#4a5f76');
    gr.addColorStop(0.8, '#7c8ea0');
    gr.addColorStop(1, '#9fb0be');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 256);
    const rnd = DL.rng(61);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '20,28,40' : '160,180,200'},${DL.rr(rnd, 0.05, 0.16)})`;
      g.beginPath();
      g.ellipse(rnd() * 512, rnd() * 256, DL.rr(rnd, 8, 50), DL.rr(rnd, 4, 16), 0, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(206,214,200,${DL.rr(rnd, 0.2, 0.5)})`;
      g.beginPath();
      g.arc(rnd() * 512, rnd() * 120, DL.rr(rnd, 1, 4), 0, 7);
      g.fill();
    }
    return toTex(c);
  };

  DL.texCoralCrust = () => {
    const [c, g] = mk(128, 128);
    g.clearRect(0, 0, 128, 128);
    const rnd = DL.rng(13);
    for (let i = 0; i < 30; i++) {
      const x = 64 + DL.rr(rnd, -34, 34), y = 64 + DL.rr(rnd, -34, 34), r = DL.rr(rnd, 8, 30);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rnd() < 0.5 ? '232,132,150' : '214,110,132'},${DL.rr(rnd, 0.25, 0.6)})`);
      gr.addColorStop(1, 'rgba(214,110,132,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    return toTex(c);
  };

  DL.texSmallLabel = (text, o = {}) =>
    DL.texPlaque({
      w: 256,
      h: 64,
      seed: (o.seed || 1) + text.length,
      bg: o.bg || 'brass',
      lines: [{ t: text, size: o.size || 34, x: 128, y: 33, font: DL.F_KAI, color: 'rgba(255,236,190,0.94)' }],
    });

  DL.texMailPlate = (num, name) =>
    DL.tex(
      256,
      112,
      (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#f3e9e6');
        gr.addColorStop(0.3, '#c9dcea');
        gr.addColorStop(0.5, '#f6e3ea');
        gr.addColorStop(0.72, '#d5ead9');
        gr.addColorStop(1, '#e9dfe8');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(40,44,60,0.86)';
        g.font = `bold 30px ${DL.F_SONG}`;
        g.textAlign = 'center';
        g.fillText(num, 34, 42);
        g.font = `26px ${DL.F_KAI}`;
        g.fillText(name, w / 2 + 14, 42);
        g.font = `18px ${DL.F_KAI}`;
        g.fillStyle = 'rgba(60,70,96,0.7)';
        g.fillText('TIDE POST', w / 2 + 14, 78);
        g.strokeStyle = 'rgba(90,100,130,0.5)';
        g.lineWidth = 3;
        g.strokeRect(3, 3, w - 6, h - 6);
      },
      {},
    );

  DL.texInkLabel = (name, color) =>
    DL.tex(200, 120, (g, w, h) => {
      g.fillStyle = '#e8dfc8';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(110,90,60,0.6)';
      g.lineWidth = 4;
      g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = color;
      g.font = `bold 44px ${DL.F_KAI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, w / 2, h / 2 + 4);
    });

  DL.texTextCard = (lines, o = {}) => {
    const w = o.w || 512, h = o.h || 256;
    const [c, g] = mk(w, h);
    g.fillStyle = o.bg || '#e9e1cc';
    g.fillRect(0, 0, w, h);
    const rnd = DL.rng(o.seed || 5);
    speck(g, w, h, rnd, 200, ['#7a6a48', '#fff6dd'], 0.03, 0.1);
    g.fillStyle = o.color || 'rgba(34,40,60,0.9)';
    g.textAlign = o.align || 'center';
    g.textBaseline = 'middle';
    lines.forEach((L) => {
      g.font = `${L.weight || 'bold'} ${L.size || 40}px ${L.font || DL.F_KAI}`;
      g.fillStyle = L.color || o.color || 'rgba(34,40,60,0.9)';
      g.fillText(L.t, L.x ?? w / 2, L.y ?? h / 2);
    });
    return toTex(c);
  };
})();
