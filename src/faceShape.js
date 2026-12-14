// Bentuk wajah dengan BLEND SHAPE (morph).
//   posisi vertex = posisi dasar + Σ (bobot_k × Δ_k)
// Δ_k ("arah perubahan") dihitung sekali: permukaan kepala dengan parameter k = 1
// dikurangi permukaan dasar. Preset Oval/Bulat/Hati hanyalah kumpulan bobot.
// UV tidak diubah, jadi tekstur wajah ikut bergerak bersama vertex.
import * as THREE from 'three';
import { headSurface, SHAPE_KEYS } from './shapes.js';

const ZERO = Object.fromEntries(SHAPE_KEYS.map(k => [k, 0]));

export class FaceShape {
  constructor(mesh) {
    this.mesh = mesh;
    const geo = mesh.geometry;
    const n = geo.attributes.position.count;
    const dirs = geo.userData.dirs;                 // arah asli tiap vertex (dari avatar.js)
    this.base = new Float32Array(geo.attributes.position.array);
    this.deltas = {};
    const d = new THREE.Vector3(), p = new THREE.Vector3();
    for (const k of SHAPE_KEYS) {
      const delta = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        d.set(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]);
        headSurface(d, p, { ...ZERO, [k]: 1 });
        delta[i * 3] = p.x - this.base[i * 3];
        delta[i * 3 + 1] = p.y - this.base[i * 3 + 1];
        delta[i * 3 + 2] = p.z - this.base[i * 3 + 2];
      }
      this.deltas[k] = delta;
    }
    // animasi perpindahan antar-preset
    this.current = { ...ZERO };
    this.target = { ...ZERO };
  }

  // Ganti preset (perubahan dianimasikan oleh update())
  set(weights) {
    this.target = { ...ZERO, ...weights };
  }

  update(dt) {
    let changed = false;
    for (const k of SHAPE_KEYS) {
      const diff = this.target[k] - this.current[k];
      if (Math.abs(diff) > 1e-4) {
        this.current[k] += diff * Math.min(1, dt * 8);   // mendekati target secara halus
        changed = true;
      }
    }
    if (changed) this.apply();
  }

  apply() {
    const pos = this.mesh.geometry.attributes.position;
    const P = pos.array;
    P.set(this.base);
    for (const k of SHAPE_KEYS) {
      const w = this.current[k];
      if (!w) continue;
      const D = this.deltas[k];
      for (let i = 0; i < P.length; i++) P[i] += w * D[i];
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();     // normal dihitung ulang agar shading benar
    this.mesh.geometry.computeBoundingSphere();
  }
}
