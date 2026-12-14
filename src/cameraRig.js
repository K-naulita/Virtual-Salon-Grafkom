// Kontrol kamera: orbit 360°, zoom 0,9–1,55 m, preset bertransisi halus,
// putar otomatis yang berhenti saat pengguna menyeret, dan pembatas agar
// kamera tetap fokus ke kepala (avatar hanya kepala + jubah, tanpa badan/kaki,
// jadi kamera tidak boleh mundur atau digeser terlalu jauh).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HEAD_CENTER_Y } from './shapes.js';

export const CAM_TARGET = new THREE.Vector3(0, HEAD_CENTER_Y - 0.03, 0);
export const CAM_DEFAULT = { az: 0, el: 6, dist: 1.4 };   // tampilan awal: kepala + bahu, tidak terlalu dekat
const MIN_DIST = 0.9, MAX_DIST = 1.55;                     // zoom terdekat (detail rambut) / terjauh

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, dom);
    const c = this.controls;
    c.target.copy(CAM_TARGET);
    c.enableDamping = true; c.dampingFactor = 0.08;
    c.minDistance = MIN_DIST; c.maxDistance = MAX_DIST;
    c.minPolarAngle = THREE.MathUtils.degToRad(62);      // paling tinggi ±28° di atas garis mata (tidak bisa melihat dari atas)
    c.maxPolarAngle = THREE.MathUtils.degToRad(94);      // tidak bisa melihat dari bawah (ujung jubah)
    c.enablePan = true; c.screenSpacePanning = true; c.panSpeed = 0.5;
    c.rotateSpeed = 0.8; c.zoomSpeed = 0.9;
    c.autoRotateSpeed = 0.9;
    c.addEventListener('start', () => { this.tween = null; if (c.autoRotate) { c.autoRotate = false; this.onAutoStop && this.onAutoStop(); } });
    this.tween = null;
    this.setPreset(CAM_DEFAULT, true);
  }

  sphericalFor(p) {
    const s = new THREE.Spherical(p.dist, THREE.MathUtils.degToRad(90 - p.el), THREE.MathUtils.degToRad(p.az));
    return s;
  }

  setPreset(p, instant = false) {
    const to = this.sphericalFor(p);
    if (instant) {
      this.camera.position.setFromSpherical(to).add(CAM_TARGET);
      this.controls.target.copy(CAM_TARGET);
      this.controls.update();
      return;
    }
    const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    // ambil jalur sudut terpendek
    let dTheta = to.theta - from.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    this.tween = { from, to: new THREE.Spherical(to.radius, to.phi, from.theta + dTheta), t: 0, tFrom: this.controls.target.clone() };
  }

  zoom(f) {
    const c = this.controls, off = this.camera.position.clone().sub(c.target);
    const d = THREE.MathUtils.clamp(off.length() * f, c.minDistance, c.maxDistance);
    off.setLength(d); this.camera.position.copy(c.target).add(off);
  }

  update(dt) {
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / 0.9);
      const e = tw.t < 0.5 ? 4 * tw.t ** 3 : 1 - (-2 * tw.t + 2) ** 3 / 2;
      const s = new THREE.Spherical(
        THREE.MathUtils.lerp(tw.from.radius, tw.to.radius, e),
        THREE.MathUtils.lerp(tw.from.phi, tw.to.phi, e),
        THREE.MathUtils.lerp(tw.from.theta, tw.to.theta, e));
      this.controls.target.lerpVectors(tw.tFrom, CAM_TARGET, e);
      this.camera.position.setFromSpherical(s).add(this.controls.target);
      if (tw.t >= 1) this.tween = null;
    }
    this.controls.update(dt);
    this.clampToRoom();
  }

  // Batasi geser (pan) supaya titik fokus tetap di sekitar kepala, jadi bagian bawah
  // jubah dan kursi tidak bisa diintip dengan menggeser kamera ke bawah.
  clampToRoom() {
    const cam = this.camera.position, tg = this.controls.target;
    tg.x = THREE.MathUtils.clamp(tg.x, -0.15, 0.15);
    tg.y = THREE.MathUtils.clamp(tg.y, CAM_TARGET.y - 0.08, CAM_TARGET.y + 0.1);
    tg.z = THREE.MathUtils.clamp(tg.z, -0.15, 0.15);
    if (cam.y < 0.3) cam.y = 0.3;
  }
}
