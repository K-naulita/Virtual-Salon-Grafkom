# Virtual Try-On Salon 3D

Aplikasi web 3D untuk mencoba gaya rambut, warna, dan wajah pada avatar sebelum datang ke salon. Pelanggan melihat estimasi biaya yang berubah mengikuti pilihannya, lalu mengirim booking ke WhatsApp salon. Rambut 3D juga bisa langsung dipasang di kepala pengguna lewat kamera.

Proyek akhir mata kuliah Grafika Komputer (Kelas E, Kelompok 4), Institut Teknologi Sepuluh Nopember, 2026. Tema: memanfaatkan grafika komputer untuk memberi nilai tambah pada usaha UMKM. Mitra: Salon Ayu, Surabaya.

- **Demo online:** https://k-naulita.github.io/Virtual-Salon-Grafkom/
- **Video presentasi:** https://its.id/m/VideoDemoFPGrafkom_VirtualSalon
- **Repositori:** https://github.com/K-naulita/Virtual-Salon-Grafkom

Aplikasi berjalan di browser tanpa instalasi, tanpa akun, dan tanpa proses build. Dosen pengampu: Wijayanti Nurul Khotimah, S.Kom., M.Sc., Ph.D.

## Masalah dan solusi

Pelanggan salon sering ragu memilih potongan atau warna rambut karena sulit membayangkan hasilnya, dan baru tahu biayanya setelah sampai di salon. Aplikasi ini menjawab keduanya: pelanggan mencoba gaya pada avatar yang bisa diputar 360°, melihat rincian biaya seperti nota, lalu booking lewat WhatsApp, cara yang memang dipakai salon untuk menerima janji.

## Fitur

| Fitur | Keterangan |
|---|---|
| Gaya rambut | Botak (kondisi awal), Panjang Curly, Bob, Layer Sebahu, Panjang Lurus, dan Ponytail. Model dimuat hanya saat dipilih |
| Warna rambut | 15 warna, dengan pratinjau langsung saat kursor melewati warna |
| Gradasi (ombre) | Pilih warna ujung, warna berubah halus dari tengah rambut ke ujung |
| Warna kulit | 35 warna dalam 5 kelompok (Sangat terang, Terang, Sedang, Sawo, Gelap) |
| Bentuk wajah | 6 preset: Oval, Bulat, Hati, Kotak, Panjang, Berlian. Perubahan dianimasikan |
| Fitur wajah | Mata (6 bentuk dan 6 warna iris), alis (7), hidung (6), mulut (8) |
| Acak | Tombol dadu "Acak gaya" dan "Acak wajah" (warna kulit tidak ikut diacak) |
| Jubah salon | Hitam Polos atau Batik Kawung |
| Cahaya | Salon Hangat dan Studio Terang, berpindah dengan transisi halus |
| Kamera | Orbit 360°, zoom, 4 sudut cepat (Depan, Samping, Belakang, 3/4), putar otomatis |
| Coba di wajahmu | Mode cermin: video kamera tampil penuh dan rambut 3D menempel di kepala pengguna |
| Klik objek | Klik rambut, wajah, atau jubah di avatar untuk langsung membuka pilihan yang sesuai |
| Estimasi biaya | Total dihitung otomatis dan rinciannya tampil seperti nota |
| Booking WhatsApp | Pesan terisi otomatis dengan pilihan, total biaya, nama, dan jadwal |
| Halaman Tentang proyek | Pop-up ringkasan proyek (ikon amplop di kanan atas) |
| Tampilan HP | Panel pindah ke bawah dan bisa digeser |

### Kontrol

| Aksi | Mouse / keyboard | Layar sentuh |
|---|---|---|
| Putar kamera | Seret | Seret |
| Zoom | Scroll, atau tombol + dan − | Cubit |
| Kembali ke tampilan depan | Klik ganda | Tombol "Depan" |
| Ganti gaya rambut | Panah kiri dan kanan | Pilih kartu gaya |
| Ganti warna rambut | Panah atas dan bawah (di luar panel) | Pilih warna |
| Mulai dari awal | Tombol reset di kanan atas | Sama |

Kamera orbit dibatasi (zoom 0,9 sampai 1,55 m, sudut atas dan bawah terbatas) karena avatar hanya terdiri dari kepala dan jubah, tanpa badan dan kaki.

## Harga

Harga mengacu pada daftar harga salon UMKM dan sudah dicocokkan lewat percakapan dengan pemilik Salon Ayu. Semuanya ada di `src/config.js`.

| Komponen | Harga |
|---|---|
| Potong dan styling | Ponytail Rp20.000, Straight Rp25.000, Bob Rp30.000, Layer Rp35.000, Curly Rp45.000 (ada pengikalan) |
| Pewarnaan (bila bukan Hitam Natural) | Pendek Rp100.000 (Bob), medium Rp120.000 (Layer), panjang Rp200.000 (Curly, Straight, Ponytail) |
| Gradasi warna | Rp200.000 |

Nama salon, kota, dan nomor WhatsApp di `config.js` masih data contoh. Ganti dengan data asli sebelum dipakai mitra.

## Menjalankan

Buka lewat server lokal, **bukan** dengan klik dua kali `index.html`:

```bash
python -m http.server 8000      # lalu buka http://localhost:8000
# atau
npx serve .
```

Mode kamera hanya jalan di `localhost` atau HTTPS. Video diproses di perangkat dan tidak dikirim ke mana pun.

Semua pustaka (Three.js dan MediaPipe) sudah ada di folder `vendor/`, jadi tidak perlu `npm install` hanya untuk menjalankan aplikasi.

## Konsep grafika yang diterapkan

| Konsep | Implementasi | Berkas |
|---|---|---|
| Transformasi dan kontrol kamera | Hierarki kepala dan rambut, animasi bentuk wajah, OrbitControls dengan batas sudut dan jarak, preset sudut dengan koordinat bola dan easing | `cameraRig.js`, `avatar.js`, `hair/hairManager.js` |
| Pencahayaan dan shading | Lampu tiga titik (key, fill, rim), hemisphere, environment map dari panorama, shadow map, tone mapping ACES, shader rambut Kajiya-Kay, kulit PBR dengan sheen | `lighting.js`, `hair/hairMaterial.js`, `avatar.js` |
| Pemetaan tekstur | UV planar untuk tekstur wajah dari Canvas, normal map pori kulit dan kain, motif batik prosedural, panorama equirectangular, video kamera sebagai latar | `faceTexture.js`, `textures.js`, `backdrop.js` |
| Interaktif | Raycasting pada rambut, wajah, dan jubah, pelacakan wajah MediaPipe, panel pilihan, estimasi biaya, booking WhatsApp | `main.js`, `ui.js`, `faceCam.js` |
| Model 3D glTF | Rambut disimpan sebagai `.glb` (kuantisasi + Meshopt) dan dimuat dengan `GLTFLoader` | `hair/hairManager.js` |

### Rambut

Setiap gaya adalah beberapa mesh padat (bukan lembaran transparan), satu mesh per bagian (depan, atas, kiri, kanan, belakang, dan ekor untuk Ponytail). Semua bagian memakai satu material.

- **Topi kulit kepala:** kulit tipis mengikuti bentuk kepala di area tumbuh rambut, supaya tidak ada celah.
- **Gumpalan (clump):** tiap kurva pemandu (arah sisir, gravitasi, tumbukan dengan kepala dan bahu) menjadi tabung pipih yang lebar di tengah dan runcing di ujung.
- **Helai halus (strands):** ditambahkan di lapisan terluar supaya permukaan tampak halus.
- **Shader:** gradasi warna akar ke ujung dan kilau anisotropik Kajiya-Kay mengikuti arah sisir. Normal diperhalus ke normal "cangkang" rambut supaya pita kilau mengalir mulus.
- **Atribut titik:** `_HAIRTANGENT`, `_SHELLNORMAL`, `_HAIR`, dan `_AO` dibaca shader dari file `.glb`.

Ukuran hasil kompresi:

| Gaya | Vertex | Ukuran (Meshopt) |
|---|---:|---:|
| Panjang Curly | 228.369 | 3,02 MB |
| Bob | 146.665 | 1,86 MB |
| Layer Sebahu | 185.529 | 2,33 MB |
| Panjang Lurus | 188.273 | 2,37 MB |
| Ponytail | 216.616 | 2,80 MB |
| **Total** | **965.452** | **12,38 MB** |

### Mode cermin kamera ("Coba di wajahmu")

Seperti filter AR: avatar disembunyikan, video kamera tampil penuh, dan hanya rambut 3D yang dipasang di kepala pengguna (`faceCam.js`).

1. **Pelacakan wajah.** MediaPipe Face Mesh memberi 478 titik wajah dalam 3D.
2. **Pose kepala.** Rotasi dari titik tepi pipi (234 dan 454) dan garis dagu ke pangkal hidung (152 ke 168). Jarak dari panjang pangkal hidung sampai dagu dengan rumus kamera lubang jarum. Posisi dari proyeksi balik titik pangkal hidung.
3. **Lebar wajah.** Rasio lebar dan panjang wajah pengguna dibandingkan dengan avatar, lalu kepala (dan rambut yang menempel) dilebarkan atau disempitkan.
4. **Kamera 3D yang dipindah, bukan kepala.** Kamera Three.js diletakkan terhadap kepala avatar seperti webcam terhadap kepala pengguna. Proyeksinya disamakan dengan webcam (sudut pandang sekitar 60°) dan dipotong seperti `object-fit: cover`, sama dengan latar video.
5. **Occluder.** Kepala, telinga, leher, jubah, dan topeng seukuran wajah digambar hanya ke depth buffer (`colorWrite: false`). Rambut belakang jadi tertutup kepala asli pengguna, sedangkan poni dan rambut di depan bahu tetap terlihat.
6. **Menutup rambut asli.** Rambut diperbesar 10% di mode ini.
7. **Penghalusan.** Posisi dan rotasi dihaluskan (lerp dan slerp) supaya rambut tidak bergetar.

Batasan: rambut asli yang lebih tebal atau panjang dari rambut virtual (atau hijab) masih bisa terlihat di pinggir, sudut pandang webcam hanya diperkirakan, dan saat menoleh jauh ke samping posisi rambut kurang tepat karena titik wajah di sisi yang menjauh tidak terlihat kamera.

Bila kamera gagal menyala, aplikasi menjelaskan sebabnya: izin diblokir, kamera tidak ada, dipakai aplikasi lain, atau halaman bukan HTTPS.

## Membuat ulang model rambut (opsional)

File rambut yang dipakai aplikasi sudah ada di `assets/hair/`. Bagian ini hanya perlu bila ingin mengubah bentuk rambut.

```
hair/hairGen.js + hairMesh.js  -> npm run guides              -> blender/guides/<gaya>.json
blender/build_hair.py          -> python3 blender/build_hair.py  -> blender/hair.blend
blender/export_glb.py          -> python3 blender/export_glb.py  -> blender/out/<gaya>.glb
tools/bake-hair.mjs            -> npm run bake                -> assets/hair/<gaya>.glb
```

- Persiapan: `npm install` dan `pip install bpy numpy scipy` (atau pakai Blender 4.2 ke atas: `blender -b -P blender/build_hair.py`).
- `npm run hair` menjalankan keempat langkah sekaligus.
- `blender/hair.blend` dan `blender/out/` dihasilkan oleh skrip di atas, jadi tidak ikut tersimpan di repositori.
- **Panjang Curly** dibuat langsung oleh generator JavaScript tanpa Blender: `node tools/bake-hair.mjs curly`. Gaya lain dibaca dari `blender/out/`.
- Laporan ukuran dan jumlah vertex tersimpan di `tools/bake-report.json`.
- Saat mengubah mesh di Blender, nama objek harus tetap `hair_<gaya>_<bagian>` dan atribut `_HAIR*`, `_AO`, `_SHELLNORMAL` jangan dihapus.

## Struktur folder

```
index.html, css/style.css     halaman utama dan gaya antarmuka
laporan.html, css/laporan.css halaman Tentang proyek (pop-up)
src/                          kode aplikasi (penjelasan di PANDUAN_KODE.md)
  main.js                     renderer, scene, applyLook(), raycasting, loop animasi
  ui.js, look.js              panel, nota, booking, dan data pilihan pelanggan
  catalog.js, config.js       daftar pilihan dan data salon (nama, WhatsApp, harga)
  avatar.js, shapes.js        kepala, telinga, leher, jubah, bentuk wajah
  faceTexture.js, faceShape.js tekstur wajah (Canvas) dan preset bentuk wajah
  textures.js, backdrop.js    tekstur prosedural, panorama 360°, kursi
  lighting.js, cameraRig.js   lampu dan kontrol kamera
  faceCam.js                  mode cermin kamera
  hair/                       pemuat rambut, shader Kajiya-Kay, generator rambut
assets/hair/*.glb             5 model rambut (Meshopt)
assets/thumbs/                gambar katalog gaya dan fitur wajah
assets/bg/                    panorama salon 360°
assets/fonts/                 Plus Jakarta Sans, Fraunces, IBM Plex Mono
assets/nav/                   tangkapan layar untuk halaman Tentang proyek
blender/                      skrip pembuat dan pengekspor rambut, guide JSON
tools/                        ekspor guide dan bake (kompresi) rambut
vendor/three/                 Three.js r187
vendor/mediapipe/             MediaPipe Face Mesh
```

Baru pertama membaca kodenya? Mulai dari [PANDUAN_KODE.md](PANDUAN_KODE.md).

## Tim

| Anggota | NRP | Tanggung jawab utama |
|---|---|---|
| Kartika Nana Naulita | 5025241021 | Shader rambut, Ponytail, kulit, pencahayaan, environment map, mulut, MediaPipe dan mode cermin, kamera, repositori, README, demo publik |
| Safa Mashita | 5025241022 | Kepala, telinga, Panjang Curly, jubah, kursi, tekstur kain, hidung, batik, rail kategori, gaya dan warna rambut, video demo |
| Devina Balqis Aurora | 5025241034 | Bob, bentuk wajah, alis, thumbnail, latar video, bayangan lantai, font, panel, klik objek, estimasi biaya, booking WhatsApp, halaman Tentang proyek |
| Via Hana Nurma Putri | 5025241048 | Layer Sebahu, Panjang Lurus, occluder, mata dan iris, panorama, leher, loading, sambutan, tampilan HP, acak wajah, reset, laporan akhir |

## Pendekatan AMT

- **Amati:** contoh Three.js (scene, kamera, OrbitControls, GLTFLoader), repositori referensi dari petunjuk tugas, dan aplikasi virtual try-on.
- **Tiru:** struktur scene, kamera, dan renderer, OrbitControls, pemuatan model glTF, info pop-up saat klik objek.
- **Modifikasi:** domain salon UMKM (harga mitra, booking WhatsApp), avatar dengan preset wajah, rambut berupa mesh padat dengan shader Kajiya-Kay, mode cermin kamera, motif batik kawung.

## Penggunaan AI

Kode aplikasi (termasuk generator rambut dan alat bake) didrafkan dengan bantuan Claude (Anthropic), lalu dimodifikasi dan diperiksa tim. Model rambut dan shadernya paling banyak dibantu AI. Panorama salon pastel dibuat dengan tool AI Claude. Rincian per objek, termasuk sumber dan prompt, ada di laporan akhir (Tabel 3.1).

## Lisensi dan aset

- Panorama salon pastel: dibuat dengan tool AI, sesuai ketentuan tool tersebut.
- Plus Jakarta Sans, Fraunces, dan IBM Plex Mono dari [Fontsource](https://fontsource.org), SIL OFL 1.1.
- Three.js © mrdoob dan kontributor (MIT).
- MediaPipe Face Mesh © Google (Apache-2.0).
- Avatar, kursi, jubah, dan tekstur lain dibuat dengan kode.

## Referensi

- Kajiya, J. T., & Kay, T. L. (1989). Rendering fur with three dimensional textures. *ACM SIGGRAPH Computer Graphics, 23*(3), 271 sampai 280.
- Kartynnik, Y., Ablavatski, A., Grishchenko, I., & Grundmann, M. (2019). Real-time facial surface geometry from monocular video on mobile GPUs. *arXiv*:1907.06724.
- [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html), Khronos Group.
- [meshoptimizer](https://github.com/zeux/meshoptimizer).
