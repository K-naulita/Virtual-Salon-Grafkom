// Pencahayaan tiga titik:
//   key  = lampu utama (menghasilkan bayangan)
//   fill = lampu pengisi dari sisi berlawanan (melembutkan bayangan)
//   rim  = lampu dari belakang (garis cahaya di tepi rambut)
// ditambah HemisphereLight (cahaya langit/lantai) dan environment map dari panorama.
// Ganti preset = semua nilai diinterpolasi selama 0,9 detik.
import * as THREE from 'three';
import { HEAD_CENTER_Y } from './shapes.js';

// Suhu warna (Kelvin) -> warna RGB (pendekatan Tanner Helland)
export function kelvinToColor(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); }
  if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.52 * Math.log(t - 10) - 305.04;
  const c = v => Math.min(255, Math.max(0, v)) / 255;
  return new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}

const target = new THREE.Vector3(0, HEAD_CENTER_Y, 0);

export class LightRig {
  constructor(scene) {
    this.scene = scene;
    this.key = new THREE.DirectionalLight();
    this.fill = new THREE.DirectionalLight();
    this.rim = new THREE.DirectionalLight();
    for (const l of [this.key, this.fill, this.rim]) {
      l.target.position.copy(target);
      scene.add(l, l.target);
    }
    this.hemi = new THREE.HemisphereLight('#ffe9d6', '#4a3328', 0.4);
    scene.add(this.hemi);

    // bayangan hanya dari lampu utama
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    const cam = this.key.shadow.camera;
    cam.left = -1.1; cam.right = 1.1; cam.top = 0.8; cam.bottom = -1.8; cam.near = 0.5; cam.far = 9;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.012;

    this.from = null; this.to = null; this.t = 1;
  }

  // Ubah preset dari catalog.js menjadi angka-angka yang bisa diinterpolasi
  resolve(p) {
    const L = d => ({ color: kelvinToColor(d.k), i: d.i, az: d.az, el: d.el });
    return { key: L(p.key), fill: L(p.fill), rim: L(p.rim), hemi: p.hemi, env: p.env };
  }

  setPreset(p, instant = false) {
    const next = this.resolve(p);
    if (instant || !this.cur) { this.cur = next; this.t = 1; this.apply(next); return; }
    this.from = this.cur; this.to = next; this.t = 0;
  }

  update(dt) {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + dt / 0.9);
    const e = this.t * this.t * (3 - 2 * this.t);          // smoothstep
    const a = this.from, b = this.to;
    const mixLight = (x, y) => ({
      color: x.color.clone().lerp(y.color, e),
      i: x.i + (y.i - x.i) * e, az: x.az + (y.az - x.az) * e, el: x.el + (y.el - x.el) * e,
    });
    this.cur = {
      key: mixLight(a.key, b.key), fill: mixLight(a.fill, b.fill), rim: mixLight(a.rim, b.rim),
      hemi: a.hemi + (b.hemi - a.hemi) * e, env: a.env + (b.env - a.env) * e,
    };
    this.apply(this.cur);
  }

  apply(c) {
    const place = (light, s) => {
      light.color.copy(s.color);
      light.intensity = s.i;
      // posisi lampu dari sudut azimut & elevasi (koordinat bola, jarak 4 m dari kepala)
      const az = THREE.MathUtils.degToRad(s.az), el = THREE.MathUtils.degToRad(s.el);
      light.position.set(
        target.x + Math.sin(az) * Math.cos(el) * 4,
        target.y + Math.sin(el) * 4,
        target.z + Math.cos(az) * Math.cos(el) * 4);
    };
    place(this.key, c.key); place(this.fill, c.fill); place(this.rim, c.rim);
    this.hemi.intensity = c.hemi;
    this.scene.environmentIntensity = c.env;
  }
}
