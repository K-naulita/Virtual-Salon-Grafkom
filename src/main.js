// =============================================================
//  Virtual Try-On Salon 3D — titik masuk aplikasi
//  Alur: buat renderer, scene, kamera -> buat objek (latar, avatar, rambut, lampu)
//        -> terapkan "look" pelanggan -> jalankan loop animasi.
// =============================================================
import * as THREE from 'three';
import { Backdrop } from './backdrop.js';
import { Avatar } from './avatar.js';
import { FacePainter } from './faceTexture.js';
import { HairManager } from './hair/hairManager.js';
import { LightRig } from './lighting.js';
import { CameraRig } from './cameraRig.js';
import { scalpMask } from './shapes.js';
import { defaultLook } from './look.js';
import { HAIR_COLORS, SKIN_TONES, FACE_PRESETS, CAPES, LIGHT_PRESETS, EYE_PRESETS, IRIS_COLORS, BROW_PRESETS, NOSE_PRESETS, MOUTH_PRESETS } from './catalog.js';
import { initUI } from './ui.js';
import { FaceCam } from './faceCam.js';
import { SALON } from './config.js';

class App {
  constructor() {
    this.stage = document.getElementById('stage');
    const w = this.stage.clientWidth, h = this.stage.clientHeight;

    // ---- Renderer ----
    // antialias (MSAA) juga dibutuhkan agar tepi helai rambut halus (alpha-to-coverage)
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;   // pemetaan nada ala film
    this.renderer.shadowMap.enabled = true;
    this.stage.appendChild(this.renderer.domElement);

    // ---- Scene & kamera ----
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 60);
    this.cameraRig = new CameraRig(this.camera, this.renderer.domElement);

    // ---- Objek ----
    this.backdrop = new Backdrop(this.scene);
    this.painter = new FacePainter();                  // tekstur wajah (Canvas)
    this.avatar = new Avatar(this.painter);
    this.scene.add(this.avatar.group);
    this.hair = new HairManager(this.avatar.headGroup); // rambut ikut kepala
    this.lights = new LightRig(this.scene);
    this.faceCam = new FaceCam(this);               // mode cermin kamera (rambut dipakaikan ke wajah asli)

    this.look = defaultLook();
    this.listeners = [];
    this.clock = new THREE.Timer();

    new ResizeObserver(() => this.resize()).observe(this.stage);
    this.setupClickInfo();
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, data) { this.listeners.forEach(fn => fn(type, data)); }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.faceCam.active) this.faceCam.updateProjection();
  }

  // Kamera yang sedang dipakai menggambar: kamera salon (bisa diputar) atau kamera cermin
  get viewCamera() { return this.faceCam.active ? this.faceCam.camera : this.camera; }

  // Terapkan semua pilihan pelanggan ke model 3D
  applyLook() {
    const look = this.look;
    const hairHex = HAIR_COLORS[look.hairColor].hex;
    const skinHex = SKIN_TONES[look.skin].hex;
    this.hair.setStyle(look.style);
    this.hair.setColor(hairHex, look.ombre >= 0 ? HAIR_COLORS[look.ombre].hex : null);
    this.avatar.setSkin(skinHex);
    this.avatar.setScalp(hairHex, look.style !== 'botak');   // botak: kulit kepala = warna kulit

    // fitur wajah: ambil objek preset berdasarkan id di look
    const byId = (list, id) => list.find(x => x.id === id) || list[0];
    const feat = {
      eye: byId(EYE_PRESETS, look.eye), brow: byId(BROW_PRESETS, look.brow),
      nose: byId(NOSE_PRESETS, look.nose), mouth: byId(MOUTH_PRESETS, look.mouth),
      iris: IRIS_COLORS[look.iris] || IRIS_COLORS[0],
    };
    // bentuk 3D = preset bentuk wajah + tambahan dari hidung (nose, noseW) dan mulut (lip)
    const fs = FACE_PRESETS.find(f => f.id === look.face).shape;
    this.avatar.shape.set({
      ...fs,
      nose: Math.max(-1, Math.min(1, (fs.nose || 0) + feat.nose.geo.nose)),
      noseW: feat.nose.geo.noseW,
      lip: feat.mouth.geo.lip,
    });
    const cape = CAPES.find(c => c.id === look.cape);
    this.avatar.setCape(cape.hex, cape.motif);
    // lukis ulang tekstur wajah hanya kalau kulit atau salah satu fitur berubah
    const paintKey = [skinHex, feat.eye.id, feat.iris.hex, feat.brow.id, feat.nose.id, feat.mouth.id].join('|');
    if (this.paintedKey !== paintKey) { this.painter.paint(skinHex, feat); this.paintedKey = paintKey; }
    if (this.lightId !== look.light) {
      this.lights.setPreset(LIGHT_PRESETS.find(p => p.id === look.light), !this.lightId);
      this.lightId = look.light;
    }
  }

  // Preview warna rambut saat mouse lewat (look tidak berubah, selesai dengan endPreview)
  previewHair(idx, which = 'root') {
    if (this.look.style === 'botak') return;             // belum ada rambut, tidak ada yang dipreview
    const cur = HAIR_COLORS[this.look.hairColor].hex;
    const tip = this.look.ombre >= 0 ? HAIR_COLORS[this.look.ombre].hex : null;
    const root = which === 'root' ? HAIR_COLORS[idx].hex : cur;
    this.hair.setColor(root, which === 'tip' ? HAIR_COLORS[idx].hex : tip);
    this.avatar.setScalp(root, true);
  }
  endPreview() { this.applyLook(); }

  // Dipanggil UI: ubah look lalu terapkan
  change(fn) {
    fn(this.look);
    this.applyLook();
    this.emit('look', this.look);
  }

  // ---- Raycasting: objek apa di bawah titik layar (x, y)? ----
  castAt(x, y) {
    const el = this.renderer.domElement, r = el.getBoundingClientRect();
    this._mouse.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this._ray.setFromCamera(this._mouse, this.viewCamera);
    const hairDist = this.hair.pick(this._ray.ray);
    if (this.faceCam.active) return hairDist < Infinity ? 'hair' : null;   // mode cermin: hanya rambut
    const hit = this._ray.intersectObjects([...this.avatar.pickables, ...this.backdrop.pickables], false)[0];
    let kind = hit ? hit.object.userData.pick : null;
    if (hairDist < (hit ? hit.distance + 0.004 : Infinity)) kind = 'hair';   // rambut di depan objek lain
    // klik di kulit kepala dianggap klik rambut
    if (kind === 'face' && hit.object === this.avatar.head) {
      const local = this.avatar.headGroup.worldToLocal(hit.point.clone()).normalize();
      if (this.look.style !== 'botak' && scalpMask(local) > 0.5) kind = 'hair';
    }
    return kind;
  }

  // ---- Klik objek -> info pop-up ----
  setupClickInfo() {
    const el = this.renderer.domElement;
    this._ray = new THREE.Raycaster(); this._mouse = new THREE.Vector2();
    let down = null, lastHover = 0;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', e => {
      // bila mouse bergeser jauh berarti pengguna sedang memutar kamera, bukan klik
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      this.emit('pick', { kind: this.castAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY });
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const now = performance.now(); if (now - lastHover < 70) return; lastHover = now;
      el.style.cursor = this.castAt(e.clientX, e.clientY) ? 'pointer' : (this.faceCam.active ? 'default' : 'grab');
    });
  }

  start() {
    const loop = () => {
      this.clock.update();
      const dt = Math.min(0.05, this.clock.getDelta());
      this.cameraRig.update(dt);
      this.avatar.update(dt);
      this.faceCam.update(dt);
      this.hair.update(dt);
      this.lights.update(dt);
      this.renderer.render(this.scene, this.viewCamera);
      requestAnimationFrame(loop);
    };
    loop();
  }
}

// ---- Memulai aplikasi dengan layar loading ----
async function boot() {
  const bulbs = [...document.querySelectorAll('#loader .bulbs i')], msg = document.querySelector('#loader .msg');
  document.querySelector('#loader b').textContent = SALON.name;
  // lampu cermin menyala satu per satu mengikuti progres
  const step = (p, text) => { bulbs.forEach((b, i) => b.classList.toggle('on', (i + 1) / bulbs.length <= p + 0.001)); msg.textContent = text; };
  try {
    step(0.1, 'Menyiapkan avatar…');
    const app = new App();
    window.salonApp = app;                 // memudahkan debugging lewat Console
    step(0.3, 'Memuat latar 360°…');
    await app.backdrop.load();
    step(0.6, 'Memuat rambut…');
    app.applyLook();
    await app.hair.setStyle(app.look.style);
    initUI(app);
    app.start();
    step(1, 'Siap!');
    document.getElementById('loader').classList.add('done');
  } catch (err) {
    console.error(err);
    msg.textContent = 'Gagal memuat: ' + err.message + '. Pastikan dibuka lewat server lokal (lihat README).';
  }
}
boot();
