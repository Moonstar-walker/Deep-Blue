import * as THREE from 'three';
import { lerp, clamp, smoothstep, makeCanvas, canvasTexture, mulberry32 } from './util.js';
import { makeTableTexture, makeSoftDotTexture, makeEquirectEnvironment } from './textures.js';

function makeSkyShader() {
  const uniforms = {
    uNight: { value: 0 },
    uTime: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(-0.15, -0.08, -0.985).normalize() },
    uSunDir: { value: new THREE.Vector3(-0.55, -0.08, -0.83).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform float uTime;
      uniform vec3 uMoonDir;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 345.45));
        p += dot(p, p + 34.345);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float cloudFbm(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          s += vnoise(p) * a;
          p = p * 2.03 + vec2(1.7, -0.9);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

        vec3 dayTop = vec3(0.2, 0.45, 0.8);
        vec3 dayMid = vec3(0.54, 0.76, 0.92);
        vec3 dayHor = vec3(0.97, 0.89, 0.77);
        vec3 dayBlue = vec3(0.42, 0.68, 0.92);
        vec3 dayCol = mix(dayHor, dayMid, smoothstep(0.44, 0.62, h));
        dayCol = mix(dayCol, dayTop, smoothstep(0.6, 0.98, h));

        vec3 nightTop = vec3(0.016, 0.034, 0.092);
        vec3 nightMid = vec3(0.06, 0.104, 0.23);
        vec3 nightHor = vec3(0.23, 0.21, 0.38);
        vec3 nightCol = mix(nightHor, nightMid, smoothstep(0.43, 0.65, h));
        nightCol = mix(nightCol, nightTop, smoothstep(0.62, 0.98, h));

        float lowK = smoothstep(0.48, 0.16, h);
        vec3 dayLow = mix(dayHor, dayBlue, lowK);
        vec3 nightLow = mix(nightHor, vec3(0.05, 0.07, 0.17), lowK);
        dayCol = mix(dayCol, dayLow, smoothstep(0.505, 0.44, h));
        nightCol = mix(nightCol, nightLow, smoothstep(0.505, 0.44, h));

        float soft = cloudFbm(vec2(atan(d.z, d.x) * 1.2 + 3.4, d.y * 3.0 + 1.3));
        dayCol = mix(dayCol, vec3(0.9, 0.95, 0.99), smoothstep(0.42, 0.74, soft) * lowK * 0.32);
        nightCol = mix(nightCol, vec3(0.16, 0.2, 0.38), smoothstep(0.45, 0.76, soft) * lowK * 0.35);

        vec3 col = mix(dayCol, nightCol, uNight);

        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        vec3 sunGlow = vec3(1.0, 0.86, 0.62) * pow(sunAmt, 7.0) * 0.28 + vec3(1.0, 0.92, 0.78) * pow(sunAmt, 90.0) * 0.55;
        col += sunGlow * (1.0 - uNight) * smoothstep(0.18, 0.55, h);

        vec2 cuv = vec2(atan(d.z, d.x) * 0.9 + uTime * 0.004, d.y * 2.6);
        float cl = cloudFbm(cuv * vec2(2.4, 2.0) + vec2(3.1, 1.4));
        cl = smoothstep(0.5, 0.78, cl) * smoothstep(0.04, 0.32, d.y) * (1.0 - smoothstep(0.64, 0.95, d.y));
        vec3 cloudDay = mix(vec3(1.0, 0.96, 0.9), vec3(1.0, 1.0, 1.0), 0.5);
        vec3 cloudNight = vec3(0.22, 0.26, 0.44);
        col = mix(col, mix(cloudDay, cloudNight, uNight), cl * mix(0.42, 0.26, uNight));

        vec3 moonDir = normalize(uMoonDir);
        float moonDot = dot(d, moonDir);
        float moonDisc = smoothstep(0.9969, 0.9978, moonDot);
        float moonGlow = pow(max(moonDot, 0.0), 26.0) * 0.26 + pow(max(moonDot, 0.0), 180.0) * 0.3;
        float crater = cloudFbm(d.xy * 46.0 + d.z * 21.0 + 7.3);
        vec3 moonCol = mix(vec3(0.97, 0.95, 0.88), vec3(0.8, 0.8, 0.72), smoothstep(0.42, 0.7, crater) * 0.55);
        moonCol *= 0.96 - smoothstep(0.9978, 0.9969, moonDot) * 0.08;
        col += vec3(0.55, 0.62, 0.95) * moonGlow * uNight;
        col = mix(col, moonCol, moonDisc * uNight);

        if (uNight > 0.01) {
          vec3 sp = d * 140.0;
          vec3 cell = floor(sp);
          float rnd = hash31(cell);
          vec3 f = fract(sp) - 0.5;
          float star = step(0.9945, rnd) * smoothstep(0.42, 0.06, length(f));
          float tw = 0.62 + 0.38 * sin(uTime * (1.2 + rnd * 9.0) + rnd * 60.0);
          float densityFade = smoothstep(0.2, 0.44, h);
          vec3 starCol = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.92, 0.78), hash31(cell + 3.1));
          col += starCol * star * tw * densityFade * uNight * 1.15;
          float band = exp(-pow(d.y * 3.4 + d.x * 1.2 - 0.25, 2.0)) * 0.055 * uNight;
          col += vec3(0.36, 0.46, 0.82) * band * smoothstep(0.3, 0.8, h) * smoothstep(0.5, 0.15, h);
        }

        float paper = hash21(gl_FragCoord.xy * 0.5) - 0.5;
        col += paper * 0.012;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mat, uniforms };
}

export function createBackdrop(scene, renderer) {
  scene.environment = makeEquirectEnvironment(renderer);
  scene.environmentIntensity = 0.55;

  const sky = makeSkyShader();
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), sky.mat);
  skyMesh.name = 'sky';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  const alphaC = makeCanvas(256, 256);
  const actx = alphaC.getContext('2d');
  const ag = actx.createRadialGradient(128, 128, 24, 128, 128, 126);
  ag.addColorStop(0, '#f2f2f2');
  ag.addColorStop(0.44, '#d8d8d8');
  ag.addColorStop(0.66, '#8c8c8c');
  ag.addColorStop(0.84, '#303030');
  ag.addColorStop(1, '#000000');
  actx.fillStyle = ag;
  actx.fillRect(0, 0, 256, 256);
  const tableAlpha = canvasTexture(alphaC, { wrap: THREE.ClampToEdgeWrapping });

  const tableTex = makeTableTexture();
  const tableMat = new THREE.MeshStandardMaterial({
    map: tableTex,
    alphaMap: tableAlpha,
    color: 0xe9f1f7,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.25,
    transparent: true,
    depthWrite: false,
  });
  tableMat.alphaTest = 0.004;
  const table = new THREE.Mesh(new THREE.CircleGeometry(17.5, 80), tableMat);
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.002;
  table.receiveShadow = true;
  table.renderOrder = -2;
  table.name = 'tabletop';
  scene.add(table);

  const shadowC = makeCanvas(256, 256);
  const sctx = shadowC.getContext('2d');
  const sg = sctx.createRadialGradient(128, 128, 30, 128, 128, 124);
  sg.addColorStop(0, 'rgba(8,14,30,0.5)');
  sg.addColorStop(0.5, 'rgba(10,16,34,0.28)');
  sg.addColorStop(0.8, 'rgba(10,16,34,0.08)');
  sg.addColorStop(1, 'rgba(10,16,34,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 256, 256);
  const contactTex = canvasTexture(shadowC, { wrap: THREE.ClampToEdgeWrapping });
  const contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.75, depthWrite: false });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.6), contactMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.003;
  contact.renderOrder = -1;
  scene.add(contact);

  const hemi = new THREE.HemisphereLight(0xdcebff, 0xd6c7b6, 1.0);
  hemi.position.set(0, 20, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d2, 3.0);
  sun.position.set(-6.5, 12.5, 8.0);
  sun.target.position.set(0, 4.2, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -7.4;
  sun.shadow.camera.right = 7.4;
  sun.shadow.camera.top = 8.2;
  sun.shadow.camera.bottom = -6.6;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 32;
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 2.6;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0xd4e6ff, 0.52);
  fill.position.set(7, 5, -6);
  fill.target.position.set(0, 4, 0);
  scene.add(fill, fill.target);

  // soft bokeh sprites in the far background
  const softDot = makeSoftDotTexture();
  const bokehs = [];
  const rand = mulberry32(777);
  const bokehGroup = new THREE.Group();
  bokehGroup.name = 'bokeh';
  const paletteDay = [new THREE.Color('#fff2d6'), new THREE.Color('#e8f3ff'), new THREE.Color('#ffe4c4')];
  const paletteNight = [new THREE.Color('#ffd28a'), new THREE.Color('#9fbcff'), new THREE.Color('#ffe7c0')];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rand() * 0.4;
    const rr = 24 + rand() * 10;
    const y = 2.5 + rand() * 15;
    const mat = new THREE.SpriteMaterial({ map: softDot, color: paletteDay[i % 3].clone(), transparent: true, opacity: 0.07 + rand() * 0.05, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const s = 2.2 + rand() * 3.8;
    sp.scale.set(s, s, 1);
    sp.userData = { dayCol: paletteDay[i % 3], nightCol: paletteNight[i % 3], base: 0.05 + rand() * 0.05, phase: rand() * 6.28 };
    sp.renderOrder = -5;
    bokehGroup.add(sp);
    bokehs.push(sp);
  }
  scene.add(bokehGroup);

  const daySun = new THREE.Color('#fff0d2');
  const nightSun = new THREE.Color('#a8c0ff');
  const dayHemiSky = new THREE.Color('#dcebff');
  const nightHemiSky = new THREE.Color('#5068a8');
  const dayHemiGround = new THREE.Color('#d6c7b6');
  const nightHemiGround = new THREE.Color('#2a304c');
  const dayFill = new THREE.Color('#d4e6ff');
  const nightFill = new THREE.Color('#7389cc');
  const dayTable = new THREE.Color('#dce8f3');
  const nightTable = new THREE.Color('#283657');
  const daySunPos = new THREE.Vector3(-6.5, 12.5, 8.0);
  const nightSunPos = new THREE.Vector3(5.6, 13.6, -4.2);

  const update = (dt, t, nightMix, camera) => {
    sky.uniforms.uNight.value = nightMix;
    sky.uniforms.uTime.value = t;
    sun.color.copy(daySun).lerp(nightSun, nightMix);
    sun.intensity = lerp(2.98, 1.78, nightMix);
    sun.position.copy(daySunPos).lerp(nightSunPos, nightMix);
    hemi.color.copy(dayHemiSky).lerp(nightHemiSky, nightMix);
    hemi.groundColor.copy(dayHemiGround).lerp(nightHemiGround, nightMix);
    hemi.intensity = lerp(0.94, 0.64, nightMix);
    fill.color.copy(dayFill).lerp(nightFill, nightMix);
    fill.intensity = lerp(0.5, 0.32, nightMix);
    fill.position.set(lerp(7, -5.5, nightMix), 5, lerp(-6, 5, nightMix));
    tableMat.color.copy(dayTable).lerp(nightTable, nightMix);
    contactMat.opacity = lerp(0.82, 0.72, nightMix);
    scene.environmentIntensity = lerp(0.58, 0.3, nightMix);
    renderer.toneMappingExposure = lerp(0.98, 1.14, nightMix);
    for (const b of bokehs) {
      b.material.opacity = b.userData.base * lerp(1.0, 2.0, nightMix) * (0.88 + 0.12 * Math.sin(t * 0.5 + b.userData.phase));
      b.material.color.copy(b.userData.dayCol).lerp(b.userData.nightCol, nightMix);
    }
    if (camera) skyMesh.position.copy(camera.position);
  };

  return { sky, skyMesh, table, tableMat, contact, hemi, sun, fill, bokehs, update, makeSoftDot: () => softDot };
}