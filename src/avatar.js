// Avatar: kepala prosedural (UV planar buatan sendiri), telinga, leher, dan jubah salon.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { headSurface, faceUV, scalpMask, smoothstep, BODY, NECK, HEAD_CENTER_Y } from './shapes.js';
import { skinPoreNormal, capeTextures, weaveNormal } from './textures.js';
import { FaceShape } from './faceShape.js';

// ---------- Material kulit dengan pencampuran wajah/kulit dan kulit kepala ----------
export function createSkinMaterial(faceTex, roughTex) {
  const mat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    roughnessMap: roughTex,
    roughness: 1.0,
    metalness: 0,
    normalMap: skinPoreNormal(),
    normalScale: new THREE.Vector2(0.18, 0.18),
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#ff9a85'),
    clearcoat: 0.04, clearcoatRoughness: 0.5,
  });
  mat.userData.uniforms = {
    uSkin: { value: new THREE.Color('#e0b090') },
    uScalpColor: { value: new THREE.Color('#1c1613') },
    uScalpAmt: { value: 1 },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aFront; attribute float aScalp;
varying float vFront; varying float vScalp; varying vec3 vLocal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFront = aFront; vScalp = aScalp; vLocal = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSkin; uniform vec3 uScalpColor; uniform float uScalpAmt;
varying float vFront; varying float vScalp; varying vec3 vLocal;
float hash3(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
// bagian belakang kepala tidak memakai proyeksi wajah (mencegah wajah "tercermin")
diffuseColor.rgb = mix(uSkin, diffuseColor.rgb, vFront);
// kulit kepala di bawah rambut diberi warna akar rambut (dengan butiran halus)
float grain = hash3(floor(vLocal * 2600.0));
vec3 scalp = uScalpColor * mix(0.55, 0.95, grain);
diffuseColor.rgb = mix(diffuseColor.rgb, scalp, vScalp * uScalpAmt);`);
  };
  mat.customProgramCacheKey = () => 'skin-v6';
  return mat;
}

function zeroAttrs(geo, front = 0) {
  const n = geo.attributes.position.count;
  geo.setAttribute('aFront', new THREE.Float32BufferAttribute(new Float32Array(n).fill(front), 1));
  geo.setAttribute('aScalp', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).fill(0.02), 2));
}

export function buildHeadGeometry(segW = 160, segH = 120) {
  let g = new THREE.SphereGeometry(1, segW, segH);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5);
  const pos = g.attributes.position, n = pos.count;
  const uv = new Float32Array(n * 2), front = new Float32Array(n), scalp = new Float32Array(n);
  const dirs = new Float32Array(n * 3);
  const d = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    dirs[i * 3] = d.x; dirs[i * 3 + 1] = d.y; dirs[i * 3 + 2] = d.z;
    headSurface(d, p);
    pos.setXYZ(i, p.x, p.y, p.z);
    const [u, v] = faceUV(p.x, p.y);
    uv[i * 2] = u; uv[i * 2 + 1] = v;
    front[i] = smoothstep(0.12, 0.5, d.z);
    scalp[i] = scalpMask(d);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFront', new THREE.Float32BufferAttribute(front, 1));
  g.setAttribute('aScalp', new THREE.Float32BufferAttribute(scalp, 1));
  g.computeVertexNormals();
  g.userData.dirs = dirs;          // arah asli tiap vertex (untuk blend shape wajah)
  return g;
}

function earGeometry(sign) {
  // telinga: elipsoid pipih dengan heliks (torus) di tepinya
  const g = new THREE.SphereGeometry(1, 24, 16);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // cekungan di sisi luar
    const outer = v.x * sign > 0 ? 1 : 0;
    const dish = outer * Math.max(0, 1 - (v.y * v.y + v.z * v.z) * 1.6) * 0.6;
    p.setXYZ(i, (v.x - sign * dish) * 0.0085, v.y * 0.03 * (v.y < 0 ? 0.85 : 1), v.z * 0.019);
  }
  g.computeVertexNormals();
  zeroAttrs(g, 0);
  return g;
}

// ---------- Jubah salon: menutupi badan yang DUDUK di kursi ----------
// Bagian atas mengikuti elipsoid bahu. Di bawah dada, sisi depan maju ke atas pangkuan
// (paha mendatar di dudukan kursi) lalu jatuh menutupi lutut sampai dekat kaki, sedangkan sisi
// belakang bersandar ke sandaran kursi. Jadi dari samping terlihat bentuk orang duduk berjubah.
// Penampang tiap ketinggian: lebar rx, jarak depan zF, jarak belakang zB dari pusat badan.
function capeGeometry() {
  const rings = 90, seg = 128;
  const pos = [], uv = [], idx = [];
  const yTop = -0.115, yEq = BODY.c.y, yBot = -1.0;   // y lokal kepala; dunia = HEAD_CENTER_Y + y
  const ySeat = -0.72;                                 // tinggi dudukan kursi (dunia 0,58 m)
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const y = yTop + (yBot - yTop) * t;
    let rx, zF, zB;
    if (y >= yEq) {
      const k = Math.sqrt(Math.max(0, 1 - ((y - BODY.c.y) / BODY.r.y) ** 2));
      rx = Math.max(NECK.r + 0.012, BODY.r.x * k + 0.004);
      zF = zB = Math.max(NECK.r + 0.012, BODY.r.z * k + 0.004);
    } else {
      const r0 = BODY.r.z + 0.004;
      const lap = ss(yEq - 0.04, ySeat + 0.03, y);          // 0 di dada -> 1 di pangkuan
      const shin = ss(ySeat - 0.01, ySeat - 0.09, y);        // di bawah dudukan: bagian tulang kering
      rx = (BODY.r.x + 0.004) * (1 + 0.25 * lap) * (1 - 0.2 * shin);
      zF = r0 + (0.42 - r0) * lap;                           // depan maju sampai lutut, lalu jatuh lurus
      zB = r0 + (0.19 - r0) * lap;                           // belakang bersandar ke sandaran kursi
      zB = zB + (-0.2 - zB) * shin;                          // di bawah dudukan: hanya kaki (di depan kursi)
    }
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const pleat = 1 + 0.035 * Math.max(0, (yEq + 0.05 - y)) * 4 * Math.sin(a * 22 + Math.sin(a * 5) * 1.5);
      const rz = c >= 0 ? zF : zB;
      pos.push(Math.sin(a) * rx * pleat, y, BODY.c.z + c * rz * pleat);
      uv.push(i / seg, 1 - t);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Avatar {
  constructor(painter) {
    this.group = new THREE.Group();
    this.group.name = 'avatar';
    this.headGroup = new THREE.Group();            // pivot kepala (rambut ikut)
    this.headGroup.position.y = HEAD_CENTER_Y;
    this.group.add(this.headGroup);

    this.skinMat = createSkinMaterial(painter.texture, painter.roughTexture);
    this.head = new THREE.Mesh(buildHeadGeometry(), this.skinMat);
    this.head.name = 'head'; this.head.userData.pick = 'face';
    this.head.castShadow = true; this.head.receiveShadow = true;
    this.headGroup.add(this.head);
    this.shape = new FaceShape(this.head);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(earGeometry(s), this.skinMat);
      ear.position.set(s * 0.0745, -0.006, -0.006);
      ear.rotation.set(0, s * 0.25, s * -0.08);
      ear.castShadow = ear.receiveShadow = true;
      ear.userData.pick = 'face';
      this.headGroup.add(ear);
    }

    const neckG = new THREE.CylinderGeometry(NECK.r - 0.002, NECK.r + 0.006, 0.2, 48, 1, true);
    zeroAttrs(neckG, 0);
    const neck = new THREE.Mesh(neckG, this.skinMat);
    neck.position.set(0, HEAD_CENTER_Y - 0.13, NECK.z);
    neck.castShadow = neck.receiveShadow = true;
    neck.userData.pick = 'face';
    this.group.add(neck);
    this.neck = neck;

    this.capeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.62, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'),
      normalMap: weaveNormal(), normalScale: new THREE.Vector2(0.25, 0.25), side: THREE.DoubleSide,
    });
    this.cape = new THREE.Mesh(capeGeometry(), this.capeMat);
    this.cape.position.y = HEAD_CENTER_Y;
    this.cape.castShadow = this.cape.receiveShadow = true;
    this.cape.userData.pick = 'cape';
    this.group.add(this.cape);
    // kerah
    const collar = new THREE.Mesh(new THREE.TorusGeometry(NECK.r + 0.012, 0.006, 12, 64), this.capeMat);
    collar.rotation.x = Math.PI / 2; collar.scale.set(1, 1.0, 1);
    collar.position.set(0, HEAD_CENTER_Y - 0.115, NECK.z + 0.004);
    collar.userData.pick = 'cape';
    this.group.add(collar);
    this._capeKey = '';
    // objek yang bisa diklik untuk info
    this.pickables = [];
    this.group.traverse(o => { if (o.isMesh && o.userData.pick) this.pickables.push(o); });
    this.time = 0;
  }

  setSkin(hex) { this.skinMat.userData.uniforms.uSkin.value.set(hex); }
  setScalp(hex, hasHair = true) {
    this.skinMat.userData.uniforms.uScalpColor.value.set(hex);
    this.skinMat.userData.uniforms.uScalpAmt.value = hasHair ? 1 : 0;
  }
  setCape(hex, motif) {
    const key = hex + motif;
    if (key === this._capeKey) return;
    this._capeKey = key;
    if (this.capeMat.map) this.capeMat.map.dispose();
    this.capeMat.map = capeTextures(hex, motif);
    this.capeMat.needsUpdate = true;
  }
  update(dt) {
    this.time += dt;
    this.shape.update(dt);
    const t = this.time;
    // napas & gerak kepala halus (animasi idle); dimatikan saat mode cermin kamera
    if (this.idle !== false) {
      this.headGroup.rotation.y = Math.sin(t * 0.35) * 0.035;
      this.headGroup.rotation.x = Math.sin(t * 0.27 + 1) * 0.012;
    }
    const b = 1 + Math.sin(t * 1.6) * 0.004;
    this.cape.scale.set(b, 1, b);
  }
}
