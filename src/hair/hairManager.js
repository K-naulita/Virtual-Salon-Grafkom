// Mengelola rambut yang sedang dipakai avatar.
// Setiap gaya disimpan sebagai satu file glTF biner (assets/hair/<gaya>.glb) yang berisi
// beberapa MESH PADAT, satu per BAGIAN rambut (depan, atas, kiri, kanan, belakang, ekor).
// File dibuat oleh tools/bake-hair.mjs dari hairMesh.js (dikuantisasi + dikompresi Meshopt),
// lalu dimuat dengan GLTFLoader + MeshoptDecoder. Semua bagian berbagi satu material
// sehingga warna/gradasi cukup diatur sekali.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createHairMaterial, createHairUniforms } from './hairMaterial.js';
import { generateHairMesh, HAIR_PARTS } from './hairMesh.js';
import { STYLE_DEFS } from './hairGen.js';
import { HAIR_COLLIDER } from '../shapes.js';

export { HAIR_PARTS };

export class HairManager {
  constructor(parent) {
    this.uniforms = createHairUniforms();          // dipakai bersama semua bagian
    this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    this.cache = new Map();                         // id gaya -> { parts: [...] }
    this.holder = new THREE.Group();                // wadah rambut (animasi ganti gaya)
    parent.add(this.holder);
    this.parts = [];                                // bagian gaya yang sedang tampil
    this.style = null;
    this.anim = 1;
    this.cover = 1;                                 // skala tambahan (mode cermin: rambut sedikit lebih besar)
    this.material = createHairMaterial(this.uniforms).material;   // satu material untuk semua bagian
    this.ties = this.makeHairTies();
  }

  // Ikat rambut untuk gaya yang punya titik kumpul di STYLE_DEFS (ponytail)
  makeHairTies() {
    const ties = {};
    const make = (G) => {
      const axis = G.clone().sub(HAIR_COLLIDER.c).normalize();
      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.0125, 0.0038, 12, 32),
        new THREE.MeshPhysicalMaterial({ color: '#c2405a', roughness: 0.35, clearcoat: 0.6 }));
      tie.position.copy(G).addScaledVector(axis, 0.01);
      tie.lookAt(tie.position.clone().add(axis));
      tie.castShadow = true;
      tie.visible = false;
      this.holder.add(tie);
      return tie;
    };
    for (const [id, S] of Object.entries(STYLE_DEFS)) {
      if (S.gather || S.gathers) ties[id] = (S.gathers || [S.gather]).map(make);
    }
    return ties;
  }

  // Buat satu mesh bagian dari geometri (dari GLB atau hasil generate cadangan)
  makePart(id, geometry, posScale) {
    const material = this.material;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'rambut-' + id;
    mesh.scale.setScalar(posScale);
    mesh.castShadow = true; mesh.receiveShadow = false;   // v16: tanpa bayangan-diri -> garis antar-mesh hilang
    mesh.frustumCulled = true;                     // bagian di luar layar tidak digambar
    mesh.userData = { pick: 'hair', part: id };
    return { id, mesh, material, verts: geometry.getAttribute('position').count };
  }

  // Muat satu gaya (hasilnya disimpan di cache)
  async load(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    if (id === 'botak') {                           // botak: tidak ada file rambut
      const empty = { parts: [] };
      this.cache.set(id, empty);
      return empty;
    }
    let parts = [];
    try {
      if (new URLSearchParams(location.search).has('gen')) throw new Error('mode ?gen: buat langsung');
      const gltf = await this.loader.loadAsync(`assets/hair/${id}.glb`);
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry;
        // atribut kustom glTF -> nama atribut yang dipakai shader
        g.setAttribute('aTangent', g.getAttribute('_hairtangent'));
        g.setAttribute('aHair', g.getAttribute('_hair'));
        g.setAttribute('aAO', g.getAttribute('_ao'));
        g.setAttribute('aShellN', g.getAttribute('_shellnormal'));
        const ex = o.userData;                       // extras glTF: bagian & skala kuantisasi
        parts.push(this.makePart(ex.part, g, ex.posScale || 1));
      });
    } catch (err) {
      // cadangan bila file .glb tidak bisa dimuat: buat rambut langsung di browser
      console.warn('GLB gagal dimuat, rambut dibuat di browser:', err);
      parts = generateHairMesh(id).parts.map(p => this.makePart(p.id, p.geometry, 1));
    }
    const order = HAIR_PARTS.map(p => p.id);
    parts.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const data = { parts };
    this.cache.set(id, data);
    return data;
  }

  async setStyle(id) {
    if (this.style === id) return;
    this.wanted = id;
    const data = await this.load(id);
    if (this.wanted !== id) return;          // pengguna sudah memilih gaya lain
    for (const p of this.parts) this.holder.remove(p.mesh);
    this.parts = data.parts;
    for (const p of this.parts) this.holder.add(p.mesh);
    for (const [sid, list] of Object.entries(this.ties)) for (const t of list) t.visible = sid === id;
    this.style = id;
    this.anim = 0;                            // mulai animasi muncul
  }

  // Mode cermin: rambut sedikit diperbesar supaya rambut asli pengguna lebih tertutup
  setCover(k) {
    this.cover = k;
    if (this.anim >= 1) this.holder.scale.setScalar(k);
  }

  setColor(hex, tipHex = null) {
    this.uniforms.uRoot.value.set(hex);
    this.uniforms.uOmbre.value = tipHex ? 1 : 0;
    if (tipHex) this.uniforms.uTip.value.set(tipHex);
  }

  // Jarak titik rambut terdekat yang dilalui sinar (Infinity bila tidak kena).
  // Rambut berupa mesh padat, jadi cukup raycast biasa ke segitiga mesh.
  pick(rayWorld) {
    this.raycaster = this.raycaster || new THREE.Raycaster();
    this.raycaster.ray.copy(rayWorld);
    const hit = this.raycaster.intersectObjects(this.parts.map(p => p.mesh), false)[0];
    return hit ? hit.distance : Infinity;
  }

  // Animasi ganti gaya (sedikit membesar saat muncul)
  update(dt) {
    if (this.anim >= 1) return;
    this.anim = Math.min(1, this.anim + dt / 0.5);
    const e = 1 - Math.pow(1 - this.anim, 3);         // ease-out cubic
    this.holder.scale.setScalar(this.cover * (0.94 + 0.06 * e));
    this.holder.position.y = (1 - e) * 0.02;
  }
}
