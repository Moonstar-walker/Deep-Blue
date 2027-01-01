(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;
  DL.T = T;

  DL.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  DL.lerp = (a, b, t) => a + (b - a) * t;
  DL.smooth = (a, b, v) => {
    const t = DL.clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  DL.easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  DL.easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  DL.damp = (cur, goal, lambda, dt) => cur + (goal - cur) * (1 - Math.exp(-lambda * dt));
  DL.seg = (t, a, b) => DL.clamp((t - a) / (b - a), 0, 1);

  DL.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  DL.rr = (rnd, a, b) => a + (b - a) * rnd();

  // ------------------------------------------------------------------ canvas textures
  DL.tex = function (w, h, draw, opts = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = opts.linear ? T.NoColorSpace : T.SRGBColorSpace;
    t.anisotropy = opts.aniso || 4;
    if (opts.repeat) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(opts.repeat[0], opts.repeat[1]);
    }
    t.needsUpdate = true;
    return t;
  };

  // soft radial glow sprite
  DL.glowTex = function (stops, size = 128) {
    return DL.tex(
      size,
      size,
      (g, w, h) => {
        const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        for (const [p, c] of stops) gr.addColorStop(p, c);
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      },
      { linear: false },
    );
  };

  // vertical streak glow (for lamp reflections / light shafts on water)
  DL.streakTex = function (color = '255,220,160') {
    return DL.tex(64, 256, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, h * 0.55);
      gr.addColorStop(0, `rgba(${color},0.95)`);
      gr.addColorStop(0.25, `rgba(${color},0.42)`);
      gr.addColorStop(0.6, `rgba(${color},0.10)`);
      gr.addColorStop(1, `rgba(${color},0)`);
      g.save();
      g.translate(w / 2, h / 2);
      g.scale(0.34, 1);
      g.translate(-w / 2, -h / 2);
      g.fillStyle = gr;
      g.fillRect(-w, -h, w * 3, h * 3);
      g.restore();
    });
  };

  // soft ring (bubbles / steam rings)
  DL.ringTex = function (color = '255,255,255', thick = 0.16) {
    return DL.tex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, `rgba(${color},0)`);
      gr.addColorStop(1 - thick - 0.1, `rgba(${color},0)`);
      gr.addColorStop(1 - thick * 0.72, `rgba(${color},0.85)`);
      gr.addColorStop(1 - thick * 0.3, `rgba(${color},0.5)`);
      gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
  };

  // soft round particle (dust / snow)
  DL.dotTex = function (soft = 0.5) {
    return DL.tex(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(soft * 0.5, 'rgba(255,255,255,0.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
  };

  // generic fbm value noise into a tileable-ish 256 canvas (returns luminance 0..255)
  DL.makeNoiseData = function (size, seed, octaves = 4, base = 4) {
    const rnd = DL.rng(seed);
    const grids = [];
    for (let o = 0; o < octaves; o++) {
      const n = base << o;
      const arr = new Float32Array(n * n);
      for (let i = 0; i < arr.length; i++) arr[i] = rnd();
      grids.push({ n, arr });
    }
    const out = new Float32Array(size * size);
    const sm = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let v = 0, amp = 0.5, sum = 0;
        for (let o = 0; o < octaves; o++) {
          const { n, arr } = grids[o];
          const fx = (x / size) * n, fy = (y / size) * n;
          const ix = Math.floor(fx), iy = Math.floor(fy);
          const tx = sm(fx - ix), ty = sm(fy - iy);
          const x0 = ix % n, x1 = (ix + 1) % n, y0 = iy % n, y1 = (iy + 1) % n;
          const a = arr[y0 * n + x0], b = arr[y0 * n + x1], c = arr[y1 * n + x0], d = arr[y1 * n + x1];
          v += (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) * amp;
          sum += amp;
          amp *= 0.5;
        }
        out[y * size + x] = v / sum;
      }
    }
    return out;
  };

  DL.dataTex = function (arr, size, opts = {}) {
    const t = new T.DataTexture(arr, size, size, T.RedFormat, opts.type || T.UnsignedByteType);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  };

  // ------------------------------------------------------------------ tiny mesh helpers
  DL.G = function (parent, geo, mat, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (parent) parent.add(m);
    return m;
  };
  DL.grp = function (parent, x = 0, y = 0, z = 0, ry = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    if (parent) parent.add(g);
    return g;
  };
  DL.plane = (w, h, ws = 1, hs = 1) => new T.PlaneGeometry(w, h, ws, hs);
  DL.box = (w, h, d) => new T.BoxGeometry(w, h, d);

  // rounded-rect shape (for extrusions: plaques, base, etc.)
  DL.roundRect = function (w, h, r) {
    const s = new T.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  };

  DL.billboard = function (parent, tex, color, size, x, y, z, opts = {}) {
    const mat = new T.SpriteMaterial({
      map: tex,
      color: color,
      transparent: true,
      opacity: opts.opacity ?? 1,
      depthWrite: false,
      blending: opts.blending ?? T.AdditiveBlending,
      fog: false,
      toneMapped: false,
    });
    const s = new T.Sprite(mat);
    s.position.set(x, y, z);
    s.scale.set(size * (opts.sx || 1), size * (opts.sy || 1), 1);
    if (parent) parent.add(s);
    return s;
  };

  // sets renderOrder & disables raycast cost for decorative things
  DL.deco = function (obj) {
    obj.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    return obj;
  };
})();
