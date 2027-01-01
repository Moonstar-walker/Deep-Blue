(function () {
  'use strict';
  const DL = window.DL;
  const T = THREE;
  const $ = (s) => document.querySelector(s);
  const hasDoc = typeof document !== 'undefined';

  // ------------------------------------------------------------------ mood tables
  const MOOD_RAW = [
    {
      hemiSky: 0x6a4a9a, hemiGnd: 0x1c1a30, hemiInt: 0.66,
      dir: 0xffb070, dirInt: 1.8, fillInt: 0.34, roomFill: 4.4,
      fog: 0x1b2248, fogD: 0.0062,
      expo: 1.02, bloom: 0.66, sat: 1.08,
      tint: [1.04, 0.99, 0.94], lift: [0.005, 0.003, 0.0], shadows: [0.014, 0.007, 0.004],
      domeTop: 0x1b2552, domeBot: 0x04060e, domeAcc: 0x5a3c6c,
      wTop: 0x7c5894, wMid: 0x2e3476, wBot: 0x070c1e, wGlow: 0xf5a45e, wGlowAmt: 1.0,
      skyA: 0x262058, skyB: 0x6b4a86, sun: 0xffb070, sunAmt: 1.35,
      shaft: 0xffb070, shaftInt: 1.05, glass: 0x86c6e6,
      dust: 0xffd9a0, dustOp: 0.5,
      lampDim: 1.0, winInt: 0.9, whaleDur: 46, whaleEvery: 52,
    },
    {
      hemiSky: 0x4c62a2, hemiGnd: 0x0c1424, hemiInt: 0.6,
      dir: 0xb9d0ff, dirInt: 1.5, fillInt: 0.3, roomFill: 4.0,
      fog: 0x101c3c, fogD: 0.0058,
      expo: 1.0, bloom: 0.7, sat: 1.02,
      tint: [0.94, 0.98, 1.08], lift: [0.0, 0.004, 0.014], shadows: [0.0, 0.004, 0.018],
      domeTop: 0x16244e, domeBot: 0x03060f, domeAcc: 0x3a5c9e,
      wTop: 0x4c6cb2, wMid: 0x1a2c66, wBot: 0x050b1c, wGlow: 0x9fc4ff, wGlowAmt: 0.95,
      skyA: 0x1c2a5e, skyB: 0x8fb2e6, sun: 0xcfe2ff, sunAmt: 1.25,
      shaft: 0xbcd4ff, shaftInt: 0.9, glass: 0x9fd4f0,
      dust: 0xd8e6ff, dustOp: 0.46,
      lampDim: 0.92, winInt: 0.72, whaleDur: 36, whaleEvery: 30,
    },
    {
      hemiSky: 0x2c3c74, hemiGnd: 0x060c1a, hemiInt: 0.46,
      dir: 0x6f8fd0, dirInt: 1.02, fillInt: 0.22, roomFill: 3.8,
      fog: 0x081226, fogD: 0.0086,
      expo: 0.95, bloom: 0.78, sat: 1.05,
      tint: [0.88, 0.95, 1.12], lift: [0.0, 0.002, 0.02], shadows: [0.0, 0.002, 0.022],
      domeTop: 0x0e1a3c, domeBot: 0x020510, domeAcc: 0x28407c,
      wTop: 0x2c4488, wMid: 0x121e50, wBot: 0x030816, wGlow: 0x6f9fe8, wGlowAmt: 0.72,
      skyA: 0x121c44, skyB: 0x4a6ab8, sun: 0x9fc0ff, sunAmt: 0.7,
      shaft: 0x6f9fe8, shaftInt: 0.62, glass: 0x6fa8d8,
      dust: 0xb8d4ff, dustOp: 0.42,
      lampDim: 0.82, winInt: 0.55, whaleDur: 50, whaleEvery: 70,
    },
  ];
  const COLOR_KEYS = new Set(['hemiSky', 'hemiGnd', 'dir', 'fog', 'domeTop', 'domeBot', 'domeAcc', 'wTop', 'wMid', 'wBot', 'wGlow', 'skyA', 'skyB', 'sun', 'shaft', 'glass', 'dust']);
  const MOODS = MOOD_RAW.map((m) => {
    const o = {};
    for (const k in m) {
      const v = m[k];
      if (COLOR_KEYS.has(k)) o[k] = new T.Color(v);
      else if (Array.isArray(v)) o[k] = v.slice();
      else o[k] = v;
    }
    return o;
  });
  const MOOD_NAMES = ['琥珀暮潮', '月升潮', '蓝调静潮'];
  const MOOD_TOASTS = ['琥珀暮潮 —— 海水像被一盏灯轻轻温过。', '月升潮 —— 银蓝色的光，鲸会来得更勤。', '蓝调静潮 —— 最深、最静，夜光藻从沙底浮起来。'];

  // ------------------------------------------------------------------ app state
  const S = { t: 0, mood: 0, m: [1, 0, 0], lampDim: 1, whalePass: 0, started: false };
  const app = {
    active: null, hoverId: null, markersOn: true, autoOn: true, soundOn: true,
    whaleTimer: 16, anglerSeen: false, anNear: 0, anHold: 0, anArmed: true, clockKick: 0,
    fade: 1, pend: [], fx: null, manual: false, timeScale: 1, lockDpr: false, headless: false,
  };

  // shared per-frame temp
  const _c1 = new T.Color(), _c2 = new T.Color(), _v = new T.Vector3(), _v2 = new T.Vector3();
  function mixC(key, out) {
    out.setRGB(0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const w = S.m[i];
      if (w < 1e-4) continue;
      const c = MOODS[i][key];
      out.r += c.r * w;
      out.g += c.g * w;
      out.b += c.b * w;
    }
    return out;
  }
  function mixN(key) {
    return MOODS[0][key] * S.m[0] + MOODS[1][key] * S.m[1] + MOODS[2][key] * S.m[2];
  }
  function mixA(key, k) {
    return MOODS[0][key][k] * S.m[0] + MOODS[1][key][k] * S.m[1] + MOODS[2][key][k] * S.m[2];
  }

  let renderer, scene, camera, rig, post, ui, audio, base, ship, interior, sea;
  let hemi, sun, fill, roomFill;
  let POIMK, markerSprites = {}, raycaster;
  let fxGroup, fxPaper, fxAura, fxTrail, pillar, pillarMat;
  const _ndc = new T.Vector2();
  const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _s = new T.Vector3();

  // ------------------------------------------------------------------ boot helpers
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  function initRenderer() {
    const canvas = $('#stage');
    const shotMode = /[?&]shot=1/.test(location.search) || navigator.webdriver === true;
    renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, preserveDrawingBuffer: shotMode, powerPreference: 'high-performance' });
    renderer.setClearColor(0x040812, 1);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene();
    scene.fog = new T.FogExp2(0x1b2248, 0.0062);
    camera = new T.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.25, 520);
    camera.position.set(12, 50, 70);
  }

  function initLights() {
    hemi = new T.HemisphereLight(0x6a4a9a, 0x1c1a30, 0.66);
    scene.add(hemi);
    sun = new T.DirectionalLight(0xffb070, 1.8);
    sun.position.set(16, 46, 30);
    sun.target.position.set(0, 8, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -31;
    sc.right = 31;
    sc.top = 33;
    sc.bottom = -27;
    sc.near = 4;
    sc.far = 130;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.05;
    sc.updateProjectionMatrix();
    scene.add(sun);
    scene.add(sun.target);
    fill = new T.DirectionalLight(0x4a6ab0, 0.34);
    fill.position.set(-26, 22, -20);
    scene.add(fill);
    roomFill = new T.PointLight(0xffc890, 4.6, 12, 1.7);
    roomFill.position.set(0.6, 8.9, -0.4);
    scene.add(roomFill);
  }

  function applyShadows(root) {
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const m = o.material;
      if (!m || Array.isArray(m)) return;
      const noCast = m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial || m.blending === T.AdditiveBlending || m.depthWrite === false || m.isSpriteMaterial;
      o.castShadow = !noCast;
      o.receiveShadow = !(m.isShaderMaterial || m.isMeshBasicMaterial || m.blending === T.AdditiveBlending);
    });
  }

  // ------------------------------------------------------------------ markers
  function mkMarkerTex(label) {
    return DL.tex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath();
      g.arc(64, 64, 44, 0, 6.3);
      g.fillStyle = 'rgba(10,17,32,0.58)';
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(246,196,128,0.96)';
      g.stroke();
      g.beginPath();
      g.arc(64, 64, 53, 0, 6.3);
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(246,196,128,0.4)';
      g.stroke();
      const isNum = /^[0-9]+$/.test(label);
      g.fillStyle = '#ffe6bc';
      g.font = isNum ? 'bold 46px Georgia, "Times New Roman", serif' : 'bold 46px "Segoe UI Symbol", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, 64, 68);
    });
  }

  function initMarkers() {
    POIMK = new T.Group();
    scene.add(POIMK);
    raycaster = new T.Raycaster();
    DL.POIS.forEach((p) => {
      const mat = new T.SpriteMaterial({ map: mkMarkerTex(p.num), transparent: true, depthWrite: false, opacity: 0.62, toneMapped: false });
      const sp = new T.Sprite(mat);
      sp.position.set(p.at[0], p.at[1], p.at[2]);
      const baseScale = p.mk || 0.95;
      sp.userData = { id: p.id, baseScale, px: 40 * baseScale, cur: 1, tgt: 1 };
      sp.scale.set(baseScale, baseScale, 1);
      sp.renderOrder = 18;
      POIMK.add(sp);
      markerSprites[p.id] = sp;
    });
  }

  // ------------------------------------------------------------------ send-letter fx
  function initFx() {
    fxGroup = new T.Group();
    fxGroup.visible = false;
    scene.add(fxGroup);
    fxPaper = new T.Mesh(new T.PlaneGeometry(0.52, 0.36), new T.MeshBasicMaterial({ color: 0xfff1d4, side: T.DoubleSide, transparent: true, opacity: 0.96, toneMapped: false, fog: false }));
    fxGroup.add(fxPaper);
    fxAura = DL.billboard(fxGroup, DL.glowTex([[0, 'rgba(255,236,200,0.95)'], [0.35, 'rgba(255,190,110,0.45)'], [1, 'rgba(255,150,70,0)']]), 0xffc070, 2.4, 0, 0, 0, { opacity: 0.75 });
    fxTrail = new T.Sprite(new T.SpriteMaterial({ map: DL.streakTex(), color: 0xffc070, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    fxTrail.scale.set(0.7, 3.4, 1);
    fxTrail.position.set(0, -1.6, 0);
    fxGroup.add(fxTrail);

    const ptex = DL.tex(64, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(255,220,170,0)');
      gr.addColorStop(0.35, 'rgba(255,220,170,0.55)');
      gr.addColorStop(0.5, 'rgba(255,244,224,1)');
      gr.addColorStop(0.65, 'rgba(255,220,170,0.55)');
      gr.addColorStop(1, 'rgba(255,220,170,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in';
      const vg = g.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.08, 'rgba(0,0,0,1)');
      vg.addColorStop(0.82, 'rgba(0,0,0,0.75)');
      vg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
    });
    pillarMat = new T.MeshBasicMaterial({ map: ptex, color: 0xffd090, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false, fog: false });
    pillar = new T.Mesh(new T.PlaneGeometry(3.0, 26), pillarMat);
    pillar.position.set(0, 17.4, 0);
    pillar.visible = false;
    pillar.renderOrder = 6;
    scene.add(pillar);
  }

  const LETTER_TARGETS = { sea: [-2.6, 1.8], age3: [0.4, -3.0], future: [3.0, 2.8] };

  function launchLetter(L) {
    const tgt = LETTER_TARGETS[L.id] || [0.5, 1.5];
    const tx = tgt[0] + (Math.random() - 0.5) * 0.6, tz = tgt[1] + (Math.random() - 0.5) * 0.6;
    const pts = [
      new T.Vector3(4.36, 7.2, 0.8),
      new T.Vector3(4.05, 8.5, 0.95),
      new T.Vector3(2.9, 11.8, 1.3),
      new T.Vector3(1.6, 17.5, 1.0),
      new T.Vector3(tx * 0.8 + 0.4, 23.6, tz * 0.7),
      new T.Vector3(tx, 28.2, tz),
      new T.Vector3(tx, 30.15, tz),
    ];
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal');
    app.fx = { t: 0, dur: 3.1, curve, tx, tz, L, arrived: false, pillar: 0 };
    fxGroup.visible = true;
    fxPaper.material.color.set(L.id === 'sea' ? 0xd9ecff : L.id === 'age3' ? 0xfff1d4 : 0xffe6ec);
    pillar.position.x = tx;
    pillar.position.z = tz;
    pillar.visible = true;
    pillar.rotation.y = app.camYaw || 0.62;
    ui.toast('信从柜台浮起来了……', 1800);
  }

  function stepFx(dt) {
    const f = app.fx;
    if (!f) {
      if (pillar.visible) {
        pillarMat.opacity = Math.max(0, pillarMat.opacity - dt * 0.6);
        if (pillarMat.opacity <= 0.01) pillar.visible = false;
      }
      return;
    }
    f.t += dt;
    const u = Math.min(1, f.t / f.dur);
    const p = f.curve.getPoint(u);
    fxGroup.position.copy(p);
    fxGroup.rotation.y = Math.sin(f.t * 2.4) * 0.5 + u * 3.0;
    fxGroup.rotation.z = Math.sin(f.t * 3.1) * 0.25;
    fxGroup.rotation.x = Math.sin(f.t * 1.9) * 0.2;
    const grow = 1 + DL.smooth(0.5, 1.0, u) * 0.9;
    fxPaper.scale.setScalar(grow);
    fxAura.scale.set(2.2 + Math.sin(f.t * 9) * 0.25, 2.2 + Math.sin(f.t * 9) * 0.25, 1);
    fxTrail.material.opacity = 0.55 * (1 - u * 0.6);
    // pillar reacts
    const pu = Math.max(0, 1 - Math.abs(u - 0.72) / 0.4);
    f.pillar = Math.max(f.pillar, pu);
    pillarMat.opacity = Math.min(1, f.pillar * 0.75 + Math.sin(f.t * 12) * 0.03 * f.pillar);
    pillar.scale.set(0.8 + f.pillar * 0.5, 1, 1);
    // arrival
    if (!f.arrived && u >= 0.985) {
      f.arrived = true;
      fxGroup.visible = false;
      base.addLamp(f.tx, f.tz, { ph: Math.random() * 6.28, sp: 0.5, amp: 0.55, bright: 1 });
      if (audio) audio.ui('letter');
      ui.toast(f.L.toast, 4200);
      app.fx = null;
      f.pillar = 1.2;
      app.pillarFade = 1.2;
      return;
    }
    if (app.pillarFade !== undefined && app.pillarFade > 0) {
      // handled in the branch above when fx ends
    }
  }

  // ------------------------------------------------------------------ POI actions
  function startMusicBox() {
    const MB = interior.musicbox;
    MB.playing = 26;
    if (audio) audio.musicboxStart(true);
    ui.toast('八音盒转起来了 —— 八个乐句，有一两个音跑调了半分。', 3400);
  }

  function stopMusicBox(silent) {
    const MB = interior.musicbox;
    MB.playing = 0;
    if (audio) audio.musicboxStop();
    if (!silent) ui.toast('八音盒停了，发条还留着半圈。', 2200);
  }

  function enterPOI(id, opts) {
    const P = DL.POI_MAP[id];
    const pos = P.at;
    if (id === 'lamp-chime') {
      ship.chime.active = 2.8;
      ship.angler.target = 0.78;
      if (audio) audio.chime(pos);
    } else if (id === 'jelly-lamp') {
      interior.jelly.boost = 1.0;
      if (audio) {
        audio.bubble(pos, 1.6);
        app.pend.push({ t: 0.22, fn: () => audio.bubble(pos, 1.3) });
      }
    } else if (id === 'nautilus') {
      interior.nautilus.target = 1.3;
      if (audio) audio.ui('click');
    } else if (id === 'postmark') {
      interior.postmark.t = 0;
      app.pend.push({ t: 0.44, fn: () => audio && audio.postmark(DL.POS.postmark) });
    } else if (id === 'letter-inks') {
      if (audio) audio.quill(DL.POS.letterDesk || pos);
    } else if (id === 'anemone') {
      interior.anemone.target = 1;
      app.anHold = 5.4;
      app.anArmed = false;
      if (audio) audio.bubble(pos, 1.0);
    } else if (id === 'wax-seal') {
      interior.wax.t = 0;
      if (audio) audio.ui('click');
    } else if (id === 'scale-stamps') {
      interior.scale.kick = 1;
      if (audio) audio.scale(DL.POS.scale);
    } else if (id === 'pigeonholes') {
      if (interior.chute) interior.chute.t = -0.55;
      app.pend.push({ t: 1.15, fn: () => audio && audio.chute(DL.POS.pigeon) });
      if (audio) audio.ui('click');
    } else if (id === 'bench-musicbox') {
      if (interior.musicbox.playing > 0) stopMusicBox();
      else startMusicBox();
    } else if (id === 'kettle') {
      interior.kettle.blow = 4.2;
      if (audio) audio.kettleBlow(DL.POS.kettle);
    } else if (id === 'floor-port') {
      interior.floorPort.boost = 1.0;
      if (audio) audio.bubble(DL.POS.floorPort, 1.4);
    } else if (id === 'tide-clock') {
      app.clockKick = 1.7;
      if (audio) audio.bell(DL.POS.clock);
    } else if (id === 'mailboxes') {
      if (audio) audio.mailbox(pos);
      app.pend.push({ t: 0.32, fn: () => audio && audio.mailbox([8.2, 7.0, -3.6]) });
      app.pend.push({ t: 0.7, fn: () => audio && audio.mailbox([9.5, 6.7, -3.6]) });
    } else if (id === 'whale') {
      sea.startWhale(38);
      app.whaleTimer = Math.max(app.whaleTimer, 34);
      ship.chime.active = Math.max(ship.chime.active, 1.6);
      if (audio) audio.ui('click');
      ui.toast('—— 你听见远处的海水让开了一条路 ——', 3200);
    } else if (id === 'send-letter') {
      if (!opts || !opts.noModal) ui.openModal();
    } else if (id === 'tides') {
      if (audio) audio.ui('click');
    }
  }

  function leavePOI(id) {
    if (!id) return;
    if (id === 'lamp-chime') ship.angler.target = 0.25;
    else if (id === 'nautilus') interior.nautilus.target = 1.0;
    else if (id === 'anemone') {
      app.anHold = 0;
      interior.anemone.target = 0;
    } else if (id === 'bench-musicbox') stopMusicBox(true);
    else if (id === 'wax-seal') interior.wax.t = -1;
  }

  function activate(id, opts) {
    const P = DL.POI_MAP[id];
    if (!P) return;
    if (app.active === id && id !== 'send-letter' && id !== 'tides') {
      app.reset();
      return;
    }
    const prev = app.active;
    if (prev && prev !== id) leavePOI(prev);
    app.active = id;
    app.hoverId = null;
    rig.flyTo(Object.assign({}, P.view), 1.5);
    ui.setActive(P);
    ui.setManual(true);
    enterPOI(id, opts);
    if (audio && id !== 'lamp-chime' && id !== 'postmark' && id !== 'scale-stamps' && id !== 'floor-port' && id !== 'tide-clock' && id !== 'letter-inks' && id !== 'kettle' && id !== 'pigeonholes') audio.ui('open');
  }

  function reset() {
    const prev = app.active;
    app.active = null;
    leavePOI(prev);
    ui.setActive(null);
    rig.reset(1.6);
    if (audio) audio.ui('back');
  }

  function setMood(i, silent) {
    i = DL.clamp(i | 0, 0, 2);
    ui.setMood(i);
    if (i === S.mood && S.started) return;
    S.mood = i;
    if (!silent) {
      ui.toast(MOOD_TOASTS[i], 2800);
      if (audio) audio.ui('click');
    }
    app.whaleTimer = Math.min(app.whaleTimer, i === 1 ? 5 : 18);
  }

  function start() {
    if (S.started) return;
    S.started = true;
    const rootEl = $('#app');
    if (rootEl) rootEl.classList.remove('pre');
    ui.hideIntro();
    if (audio) {
      audio.init();
      audio.resume();
      audio.setEnabled(app.soundOn);
      audio.ui('open');
    }
    rig.flyTo(Object.assign({}, rig.home, { fov: 30 }), 3.4);
    app.fade = 1;
    ui.toast('夜班开始 —— 慢慢看，这座邮局今晚只为你亮灯。', 4200);
    app.whaleTimer = 12;
  }

  function soundLetter(id) {
    const L = DL.LETTERS.find((x) => x.id === id);
    ui.closeModal();
    if (!L) return;
    if (app.active !== 'send-letter') {
      const prev = app.active;
      if (prev) leavePOI(prev);
      app.active = 'send-letter';
      rig.flyTo(Object.assign({}, DL.POI_MAP['send-letter'].view), 1.5);
      ui.setActive(DL.POI_MAP['send-letter']);
      ui.setManual(true);
    }
    launchLetter(L);
  }

  // ------------------------------------------------------------------ per-frame step
  function step(dt, silent) {
    S.t += dt;
    // mood weights
    for (let i = 0; i < 3; i++) S.m[i] = DL.damp(S.m[i], i === S.mood ? 1 : 0, 1.45, dt);
    const sm = S.m[0] + S.m[1] + S.m[2] || 1;
    S.m[0] /= sm;
    S.m[1] /= sm;
    S.m[2] /= sm;

    rig.update(dt);
    app.camYaw = rig.cur.yaw;

    const baseDim = mixN('lampDim');
    S.lampDim = baseDim * (1 - 0.36 * S.whalePass);
    if (interior) interior.jelly.base = 12.2 * (0.95 + 0.1 * S.m[1] + 0.06 * S.m[2]);

    if (sea) sea.update(dt, S.t, S);

    // whale scheduling + song
    if (S.started && sea) {
      app.whaleTimer -= dt;
      if (app.whaleTimer <= 0 && !sea.whale.active) {
        const md = MOODS[S.mood];
        sea.startWhale(md.whaleDur);
        app.whaleTimer = md.whaleEvery * (0.8 + Math.random() * 0.4);
      }
      const W = sea.whale;
      if (W.active && !W.sung && W.u > 0.3) {
        W.sung = true;
        if (!silent && audio) audio.whaleSong([0, 16.8, -9.8]);
        if (!silent) ui.toast('—— 鲸歌过境 · 三声吟唱 ——', 5200);
        app.pend.push({ t: 0.9, fn: () => !silent && ship.chime.active === 0 && (ship.chime.active = 1.8) });
      }
    }

    base.update(dt, S.t);
    ship.update(dt, S.t, S);
    interior.update(dt, S.t, S);

    // ---- post-interior overrides / triggers
    // tide clock kick
    if (app.clockKick > 0) {
      app.clockKick = Math.max(0, app.clockKick - dt);
      const k = app.clockKick;
      interior.clock.tideP.rotation.z += Math.sin(k * 15) * 0.55 * k;
      interior.clock.hourP.rotation.z += 0.5 * k * k;
      interior.clock.moon.rotation.z += k * 0.6;
    }

    // anemone proximity rule
    {
      const AN = interior.anemone;
      const ap = DL.POS.anemone;
      _v.set(ap[0], ap[1], ap[2]);
      const d = camera.position.distanceTo(_v);
      const near = S.started && d < 5.6;
      if (near) {
        app.anNear += dt;
        if (app.anNear > 1.5 && app.anArmed && app.anHold <= 0) {
          AN.target = 1;
          app.anHold = 4.2;
          app.anArmed = false;
        }
      } else {
        app.anNear = Math.max(0, app.anNear - dt * 1.5);
        if (app.anNear <= 0.02 && app.anHold <= 0) app.anArmed = true;
      }
      if (app.anHold > 0) {
        app.anHold -= dt;
        AN.target = 1;
        if (app.anHold <= 0) {
          app.anHold = 0;
          AN.target = 0;
        }
      } else if (!near || app.anNear < 0.2) {
        AN.target = 0;
      }
    }

    // angler lamp greets the camera near the porch
    if (S.started && !app.anglerSeen) {
      _v.set(11.5, 8.4, -0.1);
      if (camera.position.distanceTo(_v) < 15.5) {
        app.anglerSeen = true;
        ship.angler.blinksLeft = 4;
        ship.angler.blink = 0.18;
        ship.angler.blinkOn = false;
      }
    }

    // music box lifetime
    {
      const MB = interior.musicbox;
      if (MB.playing > 0) {
        MB.playing -= dt;
        if (MB.playing <= 0) {
          MB.playing = 0;
          if (audio) audio.musicboxStop();
        }
      }
    }

    // pending timers
    for (let i = app.pend.length - 1; i >= 0; i--) {
      const p = app.pend[i];
      p.t -= dt;
      if (p.t <= 0) {
        app.pend.splice(i, 1);
        if (!silent) p.fn();
      }
    }

    // markers
    if (POIMK) {
      const kScr = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, window.innerHeight);
      for (const id in markerSprites) {
        const sp = markerSprites[id];
        const ud = sp.userData;
        const tgt = id === app.hoverId ? 1.5 : 1;
        ud.cur = DL.damp(ud.cur, tgt, 10, dt);
        const sc = DL.clamp(ud.px * ud.cur * (1 + 0.05 * Math.sin(S.t * 3 + ud.px)) * kScr * camera.position.distanceTo(sp.position), 0.5, 3.4);
        sp.scale.set(sc, sc, 1);
        const opTgt = id === app.hoverId ? 1.0 : 0.72;
        sp.material.opacity = DL.damp(sp.material.opacity, opTgt, 10, dt);
      }
      POIMK.visible = app.markersOn && !app.active;
    }

    stepFx(dt);

    // fade-in after start
    if (app.fade > 0) app.fade = Math.max(0, app.fade - dt / 1.9);

    applyMood();

    if (audio) {
      audio.setCam(camera.position);
      audio.whaleLevel = S.whalePass;
      if (!silent && S.started) audio.update(dt, S.t, null);
      if (audio.droneGain) {
        const g = 0.3 + 0.06 * S.m[1] + 0.08 * S.m[2];
        audio.droneGain.gain.value = DL.damp(audio.droneGain.gain.value, g, 1.5, dt);
      }
    }
  }

  function applyMood() {
    hemi.intensity = mixN('hemiInt');
    mixC('hemiSky', hemi.color);
    mixC('hemiGnd', hemi.groundColor);
    sun.intensity = mixN('dirInt');
    mixC('dir', sun.color);
    fill.intensity = mixN('fillInt');
    roomFill.intensity = mixN('roomFill') * (0.85 + 0.15 * S.lampDim);
    scene.fog.density = mixN('fogD');
    mixC('fog', scene.fog.color);

    const domeU = base.domeMat.uniforms;
    mixC('domeTop', domeU.uTop.value);
    mixC('domeBot', domeU.uBot.value);
    mixC('domeAcc', domeU.uAcc.value);

    const wu = base.waterUniforms;
    mixC('wTop', wu.uTop.value);
    mixC('wMid', wu.uMid.value);
    mixC('wBot', wu.uBot.value);
    mixC('wGlow', wu.uGlow.value);
    wu.uGlowAmt.value = mixN('wGlowAmt');

    const su = base.surfMat.uniforms;
    mixC('skyA', su.uSkyA.value);
    mixC('skyB', su.uSkyB.value);
    mixC('sun', su.uSun.value);
    su.uSunAmt.value = mixN('sunAmt');

    const shu = base.shaftMat.uniforms;
    mixC('shaft', shu.uCol.value);
    shu.uInt.value = mixN('shaftInt');

    mixC('glass', base.glassMat.uniforms.uCol.value);
    mixC('dust', base.dustMat.uniforms.uCol.value);
    base.dustMat.uniforms.uOp.value = mixN('dustOp');

    const pu = post.uniforms;
    pu.exposure = mixN('expo');
    pu.bloom = mixN('bloom');
    pu.sat = mixN('sat');
    pu.vignette = 0.5;
    pu.grain = 0.022;
    for (let k = 0; k < 3; k++) {
      pu.tint[k] = mixA('tint', k);
      pu.lift[k] = mixA('lift', k);
      pu.shadows[k] = mixA('shadows', k);
    }
    pu.fade = app.fade;
    ship.winGlassMat.emissiveIntensity = mixN('winInt');
  }

  // ------------------------------------------------------------------ render + loop
  function render() {
    post.render(scene, camera, S.t);
  }

  let resScale = 1, perfAcc = 0, perfN = 0, perfCool = 0;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * resScale;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (rig && rig.home) rig.home.dist = 84 * DL.clamp(1.05 / Math.max(0.3, w / h), 1, 1.85);
    const pw = Math.max(2, Math.floor(w * dpr)), ph = Math.max(2, Math.floor(h * dpr));
    post.setSize(pw, ph, 4);
  }

  let lastNow = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (app.manual) {
      lastNow = now;
      return;
    }
    if (!lastNow) lastNow = now;
    let dt = (now - lastNow) / 1000;
    lastNow = now;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0.0005) dt = 0.0005;
    if (!app.headless) {
      step(dt * app.timeScale, false);
      render();
    }
    // adaptive pixel ratio
    if (!app.lockDpr && document.visibilityState === 'visible') {
      perfAcc += dt;
      perfN++;
      if (perfN >= 45) {
        const avg = perfAcc / perfN;
        perfAcc = 0;
        perfN = 0;
        if (perfCool > 0) perfCool--;
        else if (avg > 0.036 && resScale > 0.55) {
          resScale = Math.max(0.55, resScale - 0.15);
          perfCool = 2;
          resize();
        } else if (avg < 0.019 && resScale < 1) {
          resScale = Math.min(1, resScale + 0.1);
          perfCool = 2;
          resize();
        }
      }
    }
  }

  // ------------------------------------------------------------------ init
  async function init() {
    initRenderer();
    ui = new DL.UI({
      start: () => start(),
      poi: (id) => activate(id),
      hover: (id) => {
        app.hoverId = id;
      },
      reset: () => reset(),
      mood: (i) => setMood(i, false),
      auto: () => {
        app.autoOn = !app.autoOn;
        rig.autoRotate = app.autoOn;
        ui.setToggle('tb-auto', app.autoOn);
        if (audio) audio.ui('click');
      },
      sound: () => {
        app.soundOn = !app.soundOn;
        ui.setToggle('tb-sound', app.soundOn);
        if (audio) {
          audio.setEnabled(app.soundOn);
          if (app.soundOn) audio.ui('click');
        }
      },
      markers: () => {
        app.markersOn = !app.markersOn;
        ui.setToggle('tb-mark', app.markersOn);
        if (audio) audio.ui('click');
      },
      openModal: () => ui.openModal(),
      modalClose: () => ui.closeModal(),
      sendLetter: (id) => soundLetter(id),
      again: (id) => enterPOI(id, { noModal: true }),
    });

    ui.setProgress(0.05);
    await nextFrame();

    DL.initMaterials(renderer);
    ui.setProgress(0.22);
    await nextFrame();

    const env = DL.buildEnv(renderer);
    scene.environment = env;
    ui.setProgress(0.32);
    await nextFrame();

    base = DL.buildBase(scene, S);
    ui.setProgress(0.44);
    await nextFrame();

    ship = DL.buildShip(scene, S);
    ui.setProgress(0.56);
    await nextFrame();

    interior = DL.buildInterior(scene, S);
    ui.setProgress(0.68);
    await nextFrame();

    sea = DL.buildSea(scene, S, ship);
    ui.setProgress(0.8);
    await nextFrame();

    DL.POS = DL.POS || {};
    DL.POS.letterDesk = [-4.5, 6.9, -1.6];

    initLights();
    applyShadows(ship.group);
    applyShadows(interior.group);
    applyShadows(base.group);
    applyShadows(sea.group);
    // sand receives shadow but is big; keep water floor from casting
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    post = new DL.PostFX(renderer);
    post.uniforms.fade = 1;

    camera.position.set(0.6 + 84 * Math.sin(2.3) * Math.cos(0.46), 13 + 84 * Math.sin(0.46), 0.4 + 84 * Math.cos(2.3) * Math.cos(0.46));
    camera.lookAt(0.6, 13, 0.4);
    rig = new DL.Rig(camera, $('#stage'));
    rig.home = Object.assign(rig.home, { tx: 2.0, ty: 12.2, tz: -0.7, yaw: 0.62, pitch: 0.34, dist: 84, fov: 30 });
    rig.cur = { tx: 0.6, ty: 13.0, tz: 0.4, yaw: 2.3, pitch: 0.46, dist: 84, fov: 30 };
    rig.goal = Object.assign({}, rig.cur);
    rig.enabled = true;
    rig.autoRotate = true;
    rig.minDist = 2.2;
    rig.maxDist = 140;
    rig.maxPitch = 1.25;
    rig.onClick = (e) => {
      if (!S.started) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(POIMK.visible ? POIMK.children : [], false);
      if (hits.length) activate(hits[0].object.userData.id);
    };
    rig.onReset = () => {
      if (S.started) reset();
    };

    audio = new DL.AudioSys();
    DL.audioRef = audio;

    initMarkers();
    initFx();

    resize();
    window.addEventListener('resize', () => {
      clearTimeout(resize._t);
      resize._t = setTimeout(resize, 120);
    });

    ui.setMood(0);
    ui.setToggle('tb-auto', true);
    ui.setToggle('tb-sound', true);
    ui.setToggle('tb-mark', true);

    // warm up: let lamps pop in, textures upload, first frames settle
    app.manual = true;
    for (let i = 0; i < 70; i++) step(1 / 30, true);
    render();
    ui.setProgress(1);
    await nextFrame();
    render();
    ui.hideLoader();
    ui.showIntro();
    app.fade = 0;
    app.manual = false;
    lastNow = 0;
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ test / debug hooks
  window.__app = {
    manual: false, S, app, MOODS,
    get rig() { return rig; },
    get camera() { return camera; },
    get scene() { return scene; },
    get renderer() { return renderer; },
    get post() { return post; },
    get base() { return base; },
    get ship() { return ship; },
    get interior() { return interior; },
    get sea() { return sea; },
    get ui() { return ui; },
    get audio() { return audio; },
    tick(dt = 1 / 30, n = 1) {
      for (let i = 0; i < n; i++) step(dt, true);
      render();
    },
    render() {
      render();
    },
    start() {
      start();
    },
    activate(id, opts) {
      activate(id, opts);
    },
    reset() {
      reset();
    },
    setMood(i) {
      setMood(i, true);
      app.manual = true;
      for (let k = 0; k < 150; k++) step(1 / 30, true);
      render();
    },
    hover(id) {
      app.hoverId = id;
    },
    focus(id) {
      if (!this._rigReady && rig) this._rigReady = true;
      const P = DL.POI_MAP[id];
      if (P) rig.flyTo(Object.assign({}, P.view), 0.01, true);
      rig.update(0);
      step(1 / 30, true);
      render();
    },
    ready: false,
  };

  function showFatal(err) {
    window.__fatal = String((err && err.message) || err);
    const ld = document.getElementById('loader');
    if (ld) {
      const sub = ld.querySelector('.ld-sub');
      if (sub) sub.textContent = '点灯失败：' + (err && err.message ? err.message : err);
    }
    console.error(err);
  }

  if (hasDoc) {
    window.addEventListener('error', (e) => {
      if (!window.__app || !window.__app.ready) showFatal(e.error || e.message);
    });
    init()
      .then(() => {
        window.__app.ready = true;
      })
      .catch((err) => showFatal(err));
  }
})();
