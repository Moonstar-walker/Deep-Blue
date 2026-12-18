import * as THREE from 'three';

// 公告板：一张像素贴图 + 许多实例。顶点着色器里让每个面片绕 Y 轴始终朝向相机，
// 因此它既是「纸片」，又能正常受光并投射/接收阴影。
const geo = new THREE.PlaneGeometry(1, 1);
geo.translate(0, 0.5, 0);

const timeUniforms = new Set();

export function createBillboards({ map, glow = null, items, sway = 0, cast = true, receive = true, emissive = 0xffb45a, soft = false }) {
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: soft ? 0.01 : 0.5, side: THREE.DoubleSide });
  if (soft) {
    mat.transparent = true;
    mat.depthWrite = false;
  }
  if (glow) {
    mat.emissiveMap = glow;
    mat.emissive = new THREE.Color(emissive);
    mat.emissiveIntensity = 0;
  }
  const uniforms = { uTime: { value: 0 }, uSway: { value: sway } };
  timeUniforms.add(uniforms.uTime);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uSway = uniforms.uSway;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime;\nuniform float uSway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 bbCenter = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 toCam = cameraPosition - bbCenter;
          toCam.y = 0.0;
          toCam = normalize(toCam);
          vec3 bbRight = vec3(toCam.z, 0.0, -toCam.x);
          float sw = sin(uTime * 1.25 + aPhase) * uSway * position.y * position.y;
          transformed = bbRight * (position.x + sw) + vec3(0.0, position.y, sw * 0.6);
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => 'bb';
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const phase = new Float32Array(items.length);
  const col = new THREE.Color();
  items.forEach((it, i) => {
    m.compose(new THREE.Vector3(it.x, it.y ?? -0.04, it.z), q, new THREE.Vector3(it.w, it.h, 1));
    mesh.setMatrixAt(i, m);
    phase[i] = (it.x * 3.7 + it.z * 5.3) % 6.283;
    if (it.tint !== undefined) mesh.setColorAt(i, col.setHex(it.tint));
  });
  mesh.geometry = geo.clone();
  mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.frustumCulled = false;
  return mesh;
}

export function tickBillboards(t) {
  for (const u of timeUniforms) u.value = t;
}
