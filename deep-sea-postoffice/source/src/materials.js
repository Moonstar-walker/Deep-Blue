(function () {
  const DL = (window.DL = window.DL || {});
  const T = THREE;
  const M = (DL.M = {});
  const TX = (DL.TX = {});

  const clone = (t, rx, ry) => {
    const c = t.clone();
    c.needsUpdate = true;
    c.wrapS = c.wrapT = T.RepeatWrapping;
    c.repeat.set(rx, ry);
    return c;
  };
  DL.cloneTex = clone;

  DL.buildEnv = function (renderer) {
    const env = new T.Scene();
    const mat = new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: {},
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD;
        void main(){
          vec3 d = normalize(vD);
          vec3 top = vec3(0.36, 0.30, 0.52);
          vec3 hor = vec3(0.15, 0.18, 0.34);
          vec3 bot = vec3(0.025, 0.04, 0.08);
          vec3 c = mix(hor, top, smoothstep(0.0, 0.8, d.y));
          c = mix(c, bot, smoothstep(0.0, -0.8, d.y));
          vec3 warm = normalize(vec3(0.55, 0.45, 0.55));
          vec3 warm2 = normalize(vec3(-0.6, 0.35, -0.5));
          vec3 cool = normalize(vec3(0.1, 0.85, -0.4));
          c += vec3(1.6, 0.9, 0.45) * pow(max(dot(d, warm), 0.0), 18.0);
          c += vec3(1.1, 0.55, 0.28) * pow(max(dot(d, warm2), 0.0), 26.0);
          c += vec3(0.45, 0.6, 1.0) * pow(max(dot(d, cool), 0.0), 8.0) * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    env.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), mat));
    const pmrem = new T.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(env, 0.03);
    pmrem.dispose();
    env.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    return rt.texture;
  };

  DL.std = function (o) {
    const m = new T.MeshStandardMaterial({
      color: o.color ?? 0xffffff,
      roughness: o.rough ?? 0.7,
      metalness: o.metal ?? 0.0,
      map: o.map || null,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.emissiveIntensity ?? 1,
      transparent: o.opacity !== undefined && o.opacity < 1,
      opacity: o.opacity ?? 1,
      side: o.side ?? T.FrontSide,
      flatShading: o.flat ?? false,
      depthWrite: o.depthWrite ?? true,
      alphaTest: o.alphaTest ?? 0,
      envMapIntensity: o.env ?? 0.45,
    });
    if (o.emissiveMap) m.emissiveMap = o.emissiveMap;
    if (o.map && o.emissiveMap === undefined && o.emissiveFromMap) {
      m.emissiveMap = o.map;
      m.emissive = new T.Color(o.color ?? 0xffffff);
    }
    return m;
  };

  DL.initMaterials = function (renderer) {
    TX.woodTeak = DL.texWood({ base: '#5e3f25', dark: '#22130a', light: '#96704a', planks: 8, seed: 11, bleach: 26 });
    TX.woodTeak2 = DL.texWood({ base: '#69482a', dark: '#2a180c', light: '#9c7650', planks: 6, seed: 23, bleach: 18 });
    TX.walnut = DL.texWood({ w: 512, h: 256, base: '#4a2c18', dark: '#1c0f07', light: '#7e5533', planks: 14, seed: 5 });
    TX.deck = DL.texDeck();
    TX.copper = DL.texCopper();
    TX.brushed = DL.texBrushed();
    TX.hammered = DL.texHammered();
    TX.sand = DL.texSand();
    TX.kelp = DL.texKelp();
    TX.whale = DL.texWhale();
    TX.coral = DL.texCoralCrust();
    TX.moon = DL.texMoonDisk();
    TX.feather = DL.texFeather();
    TX.portGlass = DL.texPortholeGlass();

    M.walnut = DL.std({ map: clone(TX.walnut, 1, 1), rough: 0.46, env: 0.5 });
    M.walnut.map.repeat.set(0.055, 0.055);
    M.teak = DL.std({ map: clone(TX.woodTeak, 0.12, 0.12), rough: 0.82, env: 0.25 });
    M.teak2 = DL.std({ map: clone(TX.woodTeak2, 0.22, 0.22), rough: 0.8, env: 0.25 });
    M.teakHull = DL.std({ map: clone(TX.woodTeak, 0.085, 0.085), rough: 0.85, env: 0.22, color: 0xb9c2bd });
    M.deck = DL.std({ map: clone(TX.deck, 0.085, 0.085), rough: 0.62, env: 0.35 });
    M.deckDark = DL.std({ map: clone(TX.deck, 0.12, 0.12), rough: 0.8, env: 0.2, color: 0x6e5c4a });
    M.woodDark = DL.std({ color: 0x33200f, rough: 0.78, env: 0.25 });
    M.woodMid = DL.std({ color: 0x6a4626, rough: 0.7, env: 0.3 });
    M.woodLight = DL.std({ color: 0x9a6b3d, rough: 0.66, env: 0.3 });
    M.woodPale = DL.std({ color: 0xb08a5c, rough: 0.72, env: 0.25 });
    M.copper = DL.std({ map: clone(TX.copper, 0.07, 0.09), rough: 0.55, metal: 0.85, env: 0.9 });
    M.copperPatch = DL.std({ map: clone(TX.copper, 0.28, 0.3), rough: 0.4, metal: 0.9, env: 1.0, color: 0xffc58a });
    M.copperPlain = DL.std({ color: 0x9a5c32, rough: 0.5, metal: 0.88, env: 0.9 });
    M.brass = DL.std({ map: TX.brushed, color: 0xd2a55a, rough: 0.34, metal: 0.94, env: 1.05 });
    M.brassOld = DL.std({ map: TX.brushed, color: 0x9c7a45, rough: 0.52, metal: 0.86, env: 0.85 });
    M.brassBright = DL.std({ color: 0xf0c878, rough: 0.22, metal: 1.0, env: 1.25 });
    M.brassHammer = DL.std({ map: clone(TX.hammered, 0.8, 0.8), color: 0xe0b266, rough: 0.42, metal: 0.92, env: 1.0 });
    M.brassRust = DL.std({ map: clone(TX.hammered, 0.6, 0.6), color: 0x9aa07a, rough: 0.62, metal: 0.7, env: 0.7 });
    M.iron = DL.std({ color: 0x24252a, rough: 0.62, metal: 0.5, env: 0.5 });
    M.ironDark = DL.std({ color: 0x141519, rough: 0.82, metal: 0.3, env: 0.35 });
    M.steel = DL.std({ color: 0x9aa6b0, rough: 0.38, metal: 0.9, env: 0.9 });
    M.silver = DL.std({ color: 0xd8dde4, rough: 0.3, metal: 0.95, env: 1.0 });
    M.glass = new T.MeshPhysicalMaterial({
      color: 0xbfe0ee, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.26, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.08, side: T.DoubleSide, depthWrite: false,
    });
    M.glassCup = new T.MeshPhysicalMaterial({
      color: 0xd8eef2, roughness: 0.12, metalness: 0.0, transparent: true, opacity: 0.4, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.1, side: T.DoubleSide, depthWrite: false,
    });
    M.glassInk = new T.MeshPhysicalMaterial({
      color: 0x9fc0c8, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.35, envMapIntensity: 1.8, clearcoat: 1, side: T.DoubleSide, depthWrite: false,
    });
    M.glassGreen = new T.MeshPhysicalMaterial({ color: 0x2c5a48, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.72, envMapIntensity: 1.5, clearcoat: 1, side: T.DoubleSide });
    M.ceramic = DL.std({ color: 0xe6e0d2, rough: 0.3, env: 0.6 });
    M.ceramicBlue = DL.std({ color: 0x9fb6c8, rough: 0.28, env: 0.6 });
    M.ceramicWarm = DL.std({ color: 0xf0e6d2, rough: 0.35, env: 0.6 });
    M.leatherGreen = DL.std({ color: 0x1d4a37, rough: 0.62, env: 0.3 });
    M.leatherBrown = DL.std({ color: 0x5a3a22, rough: 0.7, env: 0.3 });
    M.clothIndigo = DL.std({ color: 0x263a66, rough: 0.92, env: 0.15 });
    M.clothRed = DL.std({ color: 0x8e3b34, rough: 0.92, env: 0.15 });
    M.clothCream = DL.std({ color: 0xd8cdb6, rough: 0.95, env: 0.12 });
    M.clothNavy = DL.std({ color: 0x1b2a4e, rough: 0.9, env: 0.15 });
    M.clothPlaid = DL.std({ map: DL.tex(128, 128, (g, w, h) => {
      g.fillStyle = '#b8a48c'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(150,60,52,0.55)'; for (let i = 0; i < w; i += 32) { g.fillRect(i, 0, 14, h); g.fillRect(0, i, w, 14); }
      g.fillStyle = 'rgba(40,60,90,0.35)'; for (let i = 16; i < w; i += 32) { g.fillRect(i, 0, 3, h); g.fillRect(0, i, w, 3); }
    }, { repeat: [3, 3] }), rough: 0.95, env: 0.1 });
    M.knit = DL.std({ color: 0xb9a88c, rough: 0.96, env: 0.1 });
    M.canvas = DL.std({ color: 0x9a8a6a, rough: 0.92, env: 0.15 });
    M.canvasDark = DL.std({ color: 0x5a5546, rough: 0.92, env: 0.15 });
    M.paper = DL.std({ color: 0xe6dcc2, rough: 0.88, env: 0.15 });
    M.paperOld = DL.std({ color: 0xd6c49c, rough: 0.9, env: 0.12 });
    M.feather = new T.MeshStandardMaterial({ map: TX.feather, transparent: true, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.6, metalness: 0.05, envMapIntensity: 0.6, color: 0xe6e8ee });
    M.rope = DL.std({ color: 0x8a7752, rough: 0.95, env: 0.1 });
    M.ropeDark = DL.std({ color: 0x4a3c26, rough: 0.95, env: 0.1 });
    M.waxRed = DL.std({ color: 0xb8432f, rough: 0.32, env: 0.7 });
    M.waxWhite = DL.std({ color: 0xe8e2d2, rough: 0.45, env: 0.5 });
    M.waxGreen = DL.std({ color: 0x2f5a48, rough: 0.4, env: 0.5 });
    M.bread = DL.std({ color: 0xb8b08a, rough: 0.95, env: 0.1 });
    M.orange = DL.std({ color: 0xe08a3a, rough: 0.85, env: 0.15 });
    M.honey = new T.MeshPhysicalMaterial({ color: 0xd99a3a, roughness: 0.15, transparent: true, opacity: 0.85, emissive: 0x6a3a08, emissiveIntensity: 0.5, clearcoat: 1, side: T.DoubleSide });
    M.cork = DL.std({ color: 0xa8835a, rough: 0.95, env: 0.1 });

    // self-lit helpers
    M.bulb = DL.std({ color: 0xfff0cc, emissive: 0xffd28a, emissiveIntensity: 2.2, rough: 0.3, env: 0.6 });
    M.windowGlass = new T.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb866, emissiveIntensity: 0.85, roughness: 0.35, transparent: true, opacity: 0.92, map: TX.portGlass });
    M.lampCore = DL.std({ color: 0xffe6b8, emissive: 0xffc070, emissiveIntensity: 3.0, rough: 0.4 });
  };
})();
