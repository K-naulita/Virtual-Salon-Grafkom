// Mode kamera "CERMIN": video kamera tampil penuh sebagai latar, avatar disembunyikan, dan
// hanya RAMBUT 3D yang dipakaikan ke kepala pengguna (seperti filter AR).
//
//  [kamera depan] -> <video> -> VideoTexture -> latar scene (di-crop "cover" + dicerminkan)
//                         |
//                         +-> MediaPipe Face Mesh (478 titik wajah 3D, di-host sendiri)
//                               -> sumbu kepala (pipi kanan-kiri, dahi-dagu)  => ROTASI
//                               -> lebar & panjang wajah dalam piksel         => JARAK + SKALA
//                               -> titik pangkal hidung (di antara mata)      => POSISI
//
// Triknya: kepala avatar TIDAK digerakkan. Yang dipindah adalah KAMERA 3D, yaitu diletakkan
// relatif terhadap kepala avatar persis seperti kamera laptop relatif terhadap kepala pengguna.
// Hasilnya rambut (anak dari kepala avatar) jatuh tepat di kepala pengguna pada video.
//
// Supaya rambut belakang tidak menutupi wajah, kepala, telinga, leher, dan jubah avatar tetap
// digambar tetapi hanya ke depth buffer (colorWrite: false) -> menjadi "penghalang tak terlihat"
// (occluder). Lebar kepala disesuaikan dengan perbandingan lebar/panjang wajah pengguna, sehingga
// rambut ikut menempel ke bentuk rahang dan pipi pengguna tanpa perlu memilih preset wajah.
import * as THREE from 'three';

const MP = 'vendor/mediapipe/face_mesh/';
const HFOV = 60;          // perkiraan sudut pandang horizontal webcam laptop (derajat)
const COVER = 1.1;        // rambut sedikit diperbesar di mode cermin agar rambut asli lebih tertutup
const NECK_OCC = 1.45;    // penghalang leher dibuat lebih tebal: menutup rambut tengkuk di balik rahang & leher asli
// indeks titik MediaPipe yang dipakai
const HAIRLINE_Y = 0.055;   // tinggi garis rambut depan model (sudah dikali COVER)
const HAIR_ABOVE = 1.7;     // garis rambut asli kira-kira 1,7x lebih tinggi dari titik 10 (dihitung dari pangkal hidung)
const LM = { cheekR: 234, cheekL: 454, brow: 10, chin: 152, bridge: 168 };

export class FaceCam {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.status = 'mati';
    this.onStatus = null;
    this.video = document.createElement('video');
    this.video.muted = true; this.video.playsInline = true;
    this.texture = new THREE.VideoTexture(this.video);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.01, 30);
    this.camera.matrixAutoUpdate = false;
    this.occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });   // hanya menulis depth
    // "Topeng" tak terlihat seukuran wajah, sedikit di depan telinga. Rambut samping/tengkuk yang
    // letaknya di belakang wajah asli tidak boleh muncul di pipi, walaupun bentuk wajah pengguna
    // berbeda dengan kepala avatar. Poni (di depan dahi) tetap terlihat karena berada di depannya.
    this.faceDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.occluderMat);
    this.faceDisc.scale.set(0.068, 0.078, 1);
    this.faceDisc.position.set(0, -0.04, 0.02);
    this.faceDisc.renderOrder = -1;
    this.faceDisc.visible = false;
    app.avatar.headGroup.add(this.faceDisc);
    this.pose = null;            // pose kepala hasil pelacakan (sudah dihaluskan)
    this.sampler = document.createElement('canvas');
    this.sampler.width = 160; this.sampler.height = 120;
  }

  setStatus(s) { this.status = s; this.onStatus && this.onStatus(s); }

  // ---------- nyalakan / matikan ----------
  async start() {
    if (this.active) return;
    this.setStatus('meminta izin kamera…');
    if (!window.isSecureContext || !navigator.mediaDevices) {
      this.setStatus('kamera hanya jalan di http://localhost atau https. Buka lewat http://localhost:8000, bukan lewat alamat IP atau file://');
      throw new Error('insecure context');
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      const n = e && e.name;
      this.setStatus(n === 'NotAllowedError' ? 'izin kamera diblokir: klik ikon gembok/kamera di sebelah alamat browser, ubah Kamera ke Izinkan, lalu muat ulang halaman'
        : n === 'NotFoundError' ? 'kamera tidak ditemukan di perangkat ini'
        : n === 'NotReadableError' ? 'kamera sedang dipakai aplikasi lain (Zoom, Meet, aplikasi Kamera). Tutup dulu lalu coba lagi'
        : 'kamera tidak bisa dibuka (' + (n || 'error') + ')');
      throw e;
    }
    this.video.srcObject = this.stream;
    await this.video.play();
    this.active = true; this.darkCount = 0; this.pose = null;
    this.enterMirror();
    this.setStatus('memuat pelacak wajah…');
    this.loop();
    try {
      await this.loadTracker();
      if (!this.darkCount) this.setStatus('mencari wajah… hadapkan wajah ke kamera');
    } catch {
      this.tracker = null;
      this.setStatus('pelacak wajah gagal dimuat, rambut tidak bisa dipasang');
    }
  }

  stop() {
    this.active = false;
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.exitMirror();
    this.setStatus('mati');
  }

  // ---------- ganti tampilan: salon 3D <-> cermin ----------
  enterMirror() {
    const app = this.app, av = app.avatar;
    this.saved = {
      background: app.scene.background,
      backdrop: app.backdrop.group.visible,
      headScale: av.headGroup.scale.clone(),
      headRot: av.headGroup.rotation.clone(),
      materials: [],
    };
    app.scene.background = this.texture;       // video jadi latar (lihat updateProjection)
    app.backdrop.group.visible = false;        // latar 360°, kursi, bayangan lantai
    // kepala, telinga, leher, jubah: tetap ada tetapi hanya sebagai penghalang tak terlihat
    const hairObjs = new Set();
    app.hair.holder.traverse(o => hairObjs.add(o));      // rambut (anak kepala) tidak ikut diganti
    av.group.traverse(o => {
      if (!o.isMesh || hairObjs.has(o) || o === this.faceDisc) return;
      this.saved.materials.push([o, o.material, o.renderOrder, o.castShadow]);
      o.material = this.occluderMat;
      o.renderOrder = -1;                      // digambar duluan, sebelum rambut
      o.castShadow = false;
    });
    av.idle = false;
    av.headGroup.rotation.set(0, 0, 0);
    av.neck.scale.set(NECK_OCC, 1, NECK_OCC);
    app.hair.setCover(COVER);
    this.faceDisc.visible = true;
    app.hair.holder.visible = false;           // muncul setelah wajah ditemukan
    app.cameraRig.controls.enabled = false;
    document.body.classList.add('mirror-on');
    this.updateProjection();
  }

  exitMirror() {
    const app = this.app, av = app.avatar, s = this.saved;
    if (!s) return;
    app.scene.background = s.background;
    app.backdrop.group.visible = s.backdrop;
    for (const [o, m, r, c] of s.materials) { o.material = m; o.renderOrder = r; o.castShadow = c; }
    av.headGroup.scale.copy(s.headScale);
    av.headGroup.rotation.copy(s.headRot);
    av.neck.scale.set(1, 1, 1);
    av.idle = true;
    app.hair.setCover(1);
    app.hair.uniforms.uMirror.value = 0;
    this.faceDisc.visible = false;
    app.hair.holder.visible = true;
    app.cameraRig.controls.enabled = true;
    document.body.classList.remove('mirror-on');
    this.saved = null;
  }

  // ---------- proyeksi kamera 3D = proyeksi webcam, dipotong seperti CSS "object-fit: cover" ----------
  updateProjection() {
    const W = this.video.videoWidth || 1280, H = this.video.videoHeight || 720;
    const el = this.app.renderer.domElement, cw = el.clientWidth || 1, ch = el.clientHeight || 1;
    this.f = (W / 2) / Math.tan(THREE.MathUtils.degToRad(HFOV / 2));          // fokus (piksel)
    const cam = this.camera;
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan((H / 2) / this.f));
    cam.aspect = W / H;
    // bagian video yang terlihat di kanvas (cover)
    const sc = Math.max(cw / W, ch / H), vw = cw / sc, vh = ch / sc;
    const ox = (W - vw) / 2, oy = (H - vh) / 2;
    cam.setViewOffset(W, H, ox, oy, vw, vh);
    cam.updateProjectionMatrix();
    // latar video dengan potongan yang sama, dicerminkan horizontal (seperti cermin)
    const t = this.texture;
    t.repeat.set(-vw / W, vh / H);
    t.offset.set(1 - ox / W, oy / H);
    t.needsUpdate = false;
    this.vw = W; this.vh = H;
  }

  // ---------- pelacak wajah (MediaPipe Face Mesh, file di vendor/) ----------
  async loadTracker() {
    if (this.tracker) return;
    if (!window.FaceMesh) await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = MP + 'face_mesh.js'; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    const fm = new window.FaceMesh({ locateFile: f => MP + f });
    fm.setOptions({ maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5, selfieMode: false });
    fm.onResults(r => this.onResults(r));
    await fm.initialize();
    this.tracker = fm;
  }

  async loop() {
    let lastCheck = 0;
    while (this.active) {
      if (this.tracker && this.video.readyState >= 2) {
        try { await this.tracker.send({ image: this.video }); } catch { /* abaikan satu frame */ }
      }
      const now = performance.now();
      if (now - lastCheck > 800) { lastCheck = now; this.checkFrame(); }
      await new Promise(r => requestAnimationFrame(r));
    }
  }

  // Ukuran kepala avatar (dihitung dari geometri kepala yang sedang dipakai)
  measureAvatar() {
    const pos = this.app.avatar.head.geometry.attributes.position;
    const eyeY = 0.0035;                        // tinggi mata avatar (lihat TEMPLATE di faceTexture.js)
    let chinY = Infinity, chinZ = 0, maxX = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) < 0.01 && pos.getZ(i) > 0.04 && pos.getY(i) < chinY) { chinY = pos.getY(i); chinZ = pos.getZ(i); }
    }
    let bridgeZ = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
      if (Math.abs(y - eyeY) < 0.008) {
        if (z > -0.01) maxX = Math.max(maxX, Math.abs(x));
        if (Math.abs(x) < 0.006) bridgeZ = Math.max(bridgeZ, z);
      }
    }
    const anchor = new THREE.Vector3(0, eyeY, bridgeZ);           // pangkal hidung avatar (titik 168)
    const chin = new THREE.Vector3(0, chinY, chinZ);              // ujung dagu avatar (titik 152)
    // sumbu wajah avatar dibuat dengan cara yang SAMA seperti sumbu wajah pengguna (lihat onResults),
    // karena garis pangkal hidung–dagu tidak tegak lurus: wajah sedikit miring ke depan di bagian dagu
    const ax = new THREE.Vector3(1, 0, 0), ay = anchor.clone().sub(chin);
    const az = new THREE.Vector3().crossVectors(ax, ay).normalize();
    this.av = {
      width: maxX * 2 * 0.95,                         // lebar wajah di garis mata (titik 234–454)
      eyeToChin: ay.length(),                         // pangkal hidung -> dagu (titik 168–152)
      anchor,
      basisInv: new THREE.Matrix4().makeBasis(ax, new THREE.Vector3().crossVectors(az, ax), az).invert(),
    };
  }

  // ---------- hasil pelacak -> pose kepala ----------
  onResults(r) {
    const L = r.multiFaceLandmarks && r.multiFaceLandmarks[0];
    if (!L) {
      if (this.active && !this.darkCount && this.pose) this.setStatus('wajah tidak terlihat: hadapkan wajah ke kamera');
      return;
    }
    if (!this.av) this.measureAvatar();
    const W = this.vw, H = this.vh, f = this.f;
    // titik di ruang gambar TERCERMIN (x' = 1 - x), dalam piksel; z MediaPipe berskala sama dengan x
    const P = i => new THREE.Vector3((1 - L[i].x) * W, L[i].y * H, L[i].z * W);
    // vektor arah di ruang kamera (x kanan, y atas, z ke arah penonton)
    const dir = (a, b) => { const d = P(a).sub(P(b)); return new THREE.Vector3(d.x, -d.y, -d.z); };
    const xs = dir(LM.cheekR, LM.cheekL);          // pipi kiri layar -> kanan layar  = sumbu +x kepala
    const ys = dir(LM.bridge, LM.chin);            // dagu -> pangkal hidung          = sumbu +y kepala
    const wPx = xs.length(), hPx = ys.length();
    // titik 10 berada di dahi atas, sedikit DI BAWAH garis rambut asli
    const forehead = dir(LM.brow, LM.bridge).length() / hPx;
    const lift = THREE.MathUtils.clamp(this.av.anchor.y + forehead * HAIR_ABOVE * this.av.eyeToChin - HAIRLINE_Y, 0, 0.04);
    const x = xs.normalize();
    const z = new THREE.Vector3().crossVectors(x, ys).normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    // rotasi kepala = (sumbu wajah pengguna di kamera) · (sumbu wajah avatar di ruang lokal)^-1
    const R = new THREE.Matrix4().makeBasis(x, y, z).multiply(this.av.basisInv);
    // jarak dari kamera: panjang pangkal hidung–dagu avatar dibandingkan panjangnya di gambar
    const dist = f * this.av.eyeToChin / hPx;
    // lebar kepala menyesuaikan perbandingan lebar/panjang wajah pengguna (bentuk rahang & pipi)
    const sx = THREE.MathUtils.clamp((wPx / hPx) / (this.av.width / this.av.eyeToChin), 0.82, 1.25);
    // posisi pangkal hidung di ruang kamera
    const b = P(LM.bridge);
    const pos = new THREE.Vector3((b.x - W / 2) / f * dist, -(b.y - H / 2) / f * dist, -dist);
    const q = new THREE.Quaternion().setFromRotationMatrix(R);
    // haluskan agar rambut tidak bergetar
    const k = 0.5;
    if (!this.pose) {
      this.pose = { q, pos, sx, lift };
      this.app.hair.holder.visible = true;
      this.setStatus('wajah terlacak: rambut terpasang');
    } else {
      this.pose.q.slerp(q, k);
      this.pose.pos.lerp(pos, k);
      this.pose.sx += (sx - this.pose.sx) * k * 0.3;
      this.pose.lift += (lift - this.pose.lift) * k * 0.3;
      if (!this.status.startsWith('wajah terlacak')) this.setStatus('wajah terlacak: rambut terpasang');
    }
  }

  // Dipanggil setiap frame: letakkan kamera 3D relatif terhadap kepala avatar
  update() {
    if (!this.active || !this.pose) return;
    const hg = this.app.avatar.headGroup, p = this.pose;
    hg.scale.set(p.sx, 1, 1);
    hg.rotation.set(0, 0, 0);
    hg.updateMatrixWorld(true);
    const u = this.app.hair.uniforms;
    u.uMirror.value = 1;
    u.uLift.value = p.lift;
    hg.getWorldPosition(u.uHeadPos.value);
    // kepala di ruang kamera: T(pos - R·S·anchor) · R · S
    const anchor = this.av.anchor.clone().multiply(hg.scale).applyQuaternion(p.q);
    const headInCam = new THREE.Matrix4().compose(p.pos.clone().sub(anchor), p.q, new THREE.Vector3(1, 1, 1));
    // kamera di dunia = (kepala di dunia, tanpa skala) · (kepala di ruang kamera)^-1
    const headWorld = new THREE.Matrix4().compose(hg.getWorldPosition(new THREE.Vector3()), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    const camWorld = headWorld.multiply(headInCam.invert());
    this.camera.matrix.copy(camWorld);
    this.camera.matrix.decompose(this.camera.position, this.camera.quaternion, this.camera.scale);
    this.camera.updateMatrixWorld(true);
  }

  // Cek apakah kamera benar-benar mengirim gambar. Banyak laptop (mis. HP) punya penutup kamera
  // atau tombol privasi di keyboard: izin diberikan, tapi gambarnya hitam semua.
  checkFrame() {
    if (this.video.readyState < 2 || !this.video.videoWidth) {
      this.darkCount = (this.darkCount || 0) + 1;
      if (this.darkCount >= 4) this.setStatus('kamera belum mengirim gambar. Tutup aplikasi lain yang memakai kamera (Zoom/Teams/Kamera), lalu nyalakan ulang');
      return;
    }
    if (this.vw !== this.video.videoWidth || this.vh !== this.video.videoHeight) this.updateProjection();
    const c = this.sampler.getContext('2d', { willReadFrequently: true }), W = c.canvas.width, H = c.canvas.height;
    c.drawImage(this.video, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 16) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    const mean = sum / (d.length / 16);
    if (mean < 8) {
      this.darkCount = (this.darkCount || 0) + 1;
      if (this.darkCount >= 3) this.setStatus('gambar kamera HITAM: buka penutup/geser slider kamera di atas layar, atau tekan tombol kamera di keyboard (di HP biasanya F10/ikon kamera)');
    } else if (this.darkCount) {
      this.darkCount = 0;
      this.setStatus(this.pose ? 'wajah terlacak: rambut terpasang' : 'mencari wajah… hadapkan wajah ke kamera');
    }
  }
}
