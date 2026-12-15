// Katalog pilihan yang muncul di panel.
import { STYLE_PRICES } from './config.js';

// 5 gaya rambut umum
export const STYLES = [
  { id: 'botak', name: 'Botak', desc: 'Tanpa rambut. Ini kondisi awal sebelum memilih gaya.' },
  { id: 'curly', name: 'Panjang Curly', desc: 'Rambut panjang ikal spiral dengan belahan tengah, bervolume dan jatuh sampai dada.' },
  { id: 'bob', name: 'Bob', desc: 'Bob sejajar dagu dengan ujung melengkung ke dalam.' },
  { id: 'layer', name: 'Layer Sebahu', desc: 'Layer sebahu dengan poni tirai yang membingkai wajah.' },
  { id: 'straight', name: 'Panjang Lurus', desc: 'Rambut panjang lurus dengan belahan tengah.' },
  { id: 'ponytail', name: 'Ponytail', desc: 'Kuncir kuda tinggi, rambut disisir rapi ke belakang.' },
].map(s => ({ ...s, price: STYLE_PRICES[s.id] }));

export const HAIR_COLORS = [
  { name: 'Hitam Natural', hex: '#1c1613' },
  { name: 'Cokelat Tua', hex: '#3a2418' },
  { name: 'Cokelat Kopi', hex: '#5c3b26' },
  { name: 'Karamel', hex: '#8c5a30' },
  { name: 'Madu', hex: '#b67c3e' },
  { name: 'Pirang Abu', hex: '#b9a582' },
  { name: 'Mahoni', hex: '#6e2318' },
  { name: 'Burgundy', hex: '#5b1a2d' },
  { name: 'Copper', hex: '#b5532a' },
  { name: 'Platinum', hex: '#e4dccb' },
  { name: 'Silver Abu', hex: '#9c9ca2' },
  { name: 'Rose Gold', hex: '#c98a86' },
  { name: 'Lavender', hex: '#8f7bb8' },
  { name: 'Biru Midnight', hex: '#22305a' },
  { name: 'Auburn', hex: '#8f3b27' },
];

// 35 warna kulit, 5 kelompok x 7 (mengacu palet warna kulit manusia)
export const SKIN_TONES = [
  { name: 'Sangat terang 1', group: 'Sangat terang', hex: '#f7e6d7' },
  { name: 'Sangat terang 2', group: 'Sangat terang', hex: '#f2dfcf' },
  { name: 'Sangat terang 3', group: 'Sangat terang', hex: '#eed6c2' },
  { name: 'Sangat terang 4', group: 'Sangat terang', hex: '#eacbb4' },
  { name: 'Sangat terang 5', group: 'Sangat terang', hex: '#e6c2a6' },
  { name: 'Sangat terang 6', group: 'Sangat terang', hex: '#e1b895' },
  { name: 'Sangat terang 7', group: 'Sangat terang', hex: '#dbac88' },
  { name: 'Terang 1', group: 'Terang', hex: '#f1d2b6' },
  { name: 'Terang 2', group: 'Terang', hex: '#ebc6a6' },
  { name: 'Terang 3', group: 'Terang', hex: '#e6bb97' },
  { name: 'Terang 4', group: 'Terang', hex: '#e0b18a' },
  { name: 'Terang 5', group: 'Terang', hex: '#d9a67d' },
  { name: 'Terang 6', group: 'Terang', hex: '#d49b6f' },
  { name: 'Terang 7', group: 'Terang', hex: '#c89263' },
  { name: 'Sedang 1', group: 'Sedang', hex: '#d8a47a' },
  { name: 'Sedang 2', group: 'Sedang', hex: '#cc956e' },
  { name: 'Sedang 3', group: 'Sedang', hex: '#c48a63' },
  { name: 'Sedang 4', group: 'Sedang', hex: '#bc7f58' },
  { name: 'Sedang 5', group: 'Sedang', hex: '#b4754f' },
  { name: 'Sedang 6', group: 'Sedang', hex: '#a86b45' },
  { name: 'Sedang 7', group: 'Sedang', hex: '#9d613e' },
  { name: 'Sawo 1', group: 'Sawo', hex: '#a66a44' },
  { name: 'Sawo 2', group: 'Sawo', hex: '#9a5f3d' },
  { name: 'Sawo 3', group: 'Sawo', hex: '#8e5536' },
  { name: 'Sawo 4', group: 'Sawo', hex: '#804b2f' },
  { name: 'Sawo 5', group: 'Sawo', hex: '#744027' },
  { name: 'Sawo 6', group: 'Sawo', hex: '#64361f' },
  { name: 'Sawo 7', group: 'Sawo', hex: '#572e18' },
  { name: 'Gelap 1', group: 'Gelap', hex: '#4f2d1f' },
  { name: 'Gelap 2', group: 'Gelap', hex: '#452718' },
  { name: 'Gelap 3', group: 'Gelap', hex: '#3a2114' },
  { name: 'Gelap 4', group: 'Gelap', hex: '#301b11' },
  { name: 'Gelap 5', group: 'Gelap', hex: '#26150e' },
  { name: 'Gelap 6', group: 'Gelap', hex: '#1c0f0a' },
  { name: 'Gelap 7', group: 'Gelap', hex: '#120a07' },
];

// Preset bentuk wajah = kombinasi bobot blend shape (lihat faceShape.js)
export const FACE_PRESETS = [
  { id: 'oval', name: 'Oval', shape: { jaw: -0.1, chin: 0.05, cheek: 0.15, long: 0.2 } },
  { id: 'bulat', name: 'Bulat', shape: { jaw: 0.6, chin: -0.45, cheek: 0.9, long: -0.6 } },
  { id: 'hati', name: 'Hati', shape: { jaw: -0.9, chin: 0.7, cheek: 0.45, long: 0.2 } },
  { id: 'kotak', name: 'Kotak', shape: { jaw: 0.9, chin: -0.25, cheek: 0.2, long: -0.15 } },
  { id: 'panjang', name: 'Panjang', shape: { jaw: 0.1, chin: 0.35, cheek: -0.45, long: 0.95 } },
  { id: 'berlian', name: 'Berlian', shape: { jaw: -0.7, chin: 0.45, cheek: 1.0, nose: 0.2, long: 0.3 } },
];

// ---------- Preset fitur wajah ----------
// Mata, alis, hidung, mulut dilukis di tekstur wajah (faceTexture.js) memakai parameter
// di bawah ini. Hidung dan mulut juga punya 'geo' = bobot blend shape tambahan (noseW, lip)
// supaya bentuk 3D-nya ikut berubah, bukan cuma lukisan.

// Mata. w = setengah lebar, h = tinggi bukaan, tilt = sudut luar naik(+)/turun(-),
// ir = jari-jari iris, crease = lipatan kelopak, wing = eyeliner ekor, lash = kerapatan bulu mata
export const EYE_PRESETS = [
  { id: 'natural', name: 'Natural', w: 64, h: 26, tilt: 0, ir: 25, crease: 1, wing: 0, lash: 1, line: 6 },
  { id: 'bulat', name: 'Bulat Besar', w: 60, h: 34, tilt: 0, ir: 30, crease: 0.8, wing: 0, lash: 1.15, line: 5 },
  { id: 'sipit', name: 'Sipit', w: 68, h: 17, tilt: 3, ir: 22, crease: 0, wing: 0, lash: 0.8, line: 6.5 },
  { id: 'kucing', name: 'Cat Eye', w: 70, h: 24, tilt: 12, ir: 24, crease: 0.7, wing: 1, lash: 1, line: 7 },
  { id: 'sendu', name: 'Sendu', w: 66, h: 27, tilt: -9, ir: 25, crease: 0.9, wing: 0, lash: 1, line: 5.5 },
  { id: 'tajam', name: 'Tajam', w: 66, h: 20, tilt: 7, ir: 22, crease: 0.4, wing: 0.35, lash: 0.9, line: 7 },
];

export const IRIS_COLORS = [
  { name: 'Cokelat', hex: '#5a3a22' },
  { name: 'Hitam', hex: '#2f2622' },
  { name: 'Hazel', hex: '#8a6a2e' },
  { name: 'Abu-abu', hex: '#78808a' },
  { name: 'Biru', hex: '#3f6fa3' },
  { name: 'Hijau', hex: '#4a7a4f' },
];

// Alis. arch = lengkung, tail = ekor turun, slope = ujung luar naik(+)/turun(-), off = geser vertikal,
// thick/hair/count = tebal garis, panjang helai, jumlah helai, base = bayangan dasar (alis tebal)
const BROW0 = { inner: 70, len: 150, arch: 26, tail: 60, slope: 0, off: 0, thick: 2.4, hair: 1, count: 70, alpha: 1, base: 0 };
export const BROW_PRESETS = [
  { id: 'natural', name: 'Natural', ...BROW0 },
  { id: 'lurus', name: 'Lurus', ...BROW0, arch: 4, tail: 0, off: -14, thick: 2.8 },
  { id: 'lengkung', name: 'Melengkung', ...BROW0, arch: 42, tail: 80, off: -2 },
  { id: 'tebal', name: 'Tebal', ...BROW0, arch: 20, thick: 3.6, hair: 1.2, count: 110, base: 11 },
  { id: 'tipis', name: 'Tipis', ...BROW0, arch: 30, tail: 70, thick: 1.7, hair: 0.9, count: 55, alpha: 0.65 },
  { id: 'naik', name: 'Naik Tegas', ...BROW0, arch: 18, tail: 20, slope: 22, off: 6, thick: 2.9 },
  { id: 'sendu', name: 'Sendu', ...BROW0, arch: 14, tail: 0, slope: -16, off: -4 },
];

// Hidung. flare = jarak lubang hidung, nw/nh = ukuran lubang, wingW/tip = garis cuping,
// geo.nose = besar/tinggi (3D), geo.noseW = lebar cuping (3D)
const NOSE0 = { flare: 17, nw: 9, nh: 5, wingW: 40, tip: 12, wingA: 0.35, sideX: 34, sideA: 0.22, tipWarm: 0.15 };
export const NOSE_PRESETS = [
  { id: 'natural', name: 'Natural', ...NOSE0, geo: { nose: 0, noseW: 0 } },
  { id: 'mancung', name: 'Mancung', ...NOSE0, flare: 13, nw: 7, nh: 4.5, wingW: 33, tip: 10, wingA: 0.3, sideX: 27, sideA: 0.34, geo: { nose: 0.8, noseW: -0.35 } },
  { id: 'lancip', name: 'Lancip', ...NOSE0, flare: 12, nw: 6, nh: 4, wingW: 30, tip: 9, wingA: 0.28, sideX: 25, sideA: 0.3, geo: { nose: 0.5, noseW: -0.65 } },
  { id: 'mungil', name: 'Mungil', ...NOSE0, flare: 13, nw: 7, nh: 4, wingW: 32, tip: 10, wingA: 0.25, sideA: 0.15, geo: { nose: -0.7, noseW: -0.4 } },
  { id: 'bulat', name: 'Ujung Bulat', ...NOSE0, flare: 19, nw: 11, nh: 6, wingW: 44, tip: 14, wingA: 0.4, tipWarm: 0.28, geo: { nose: 0.25, noseW: 0.35 } },
  { id: 'lebar', name: 'Lebar', ...NOSE0, flare: 24, nw: 12, nh: 6, wingW: 52, tip: 16, wingA: 0.4, sideX: 42, geo: { nose: 0.1, noseW: 0.9 } },
];

// Mulut. w = setengah lebar, up/lo = tebal bibir atas/bawah, smile = sudut naik(+)/turun(-),
// open = bukaan (tampak gigi), cupid = lekuk bibir atas, c0/c1 = warna bibir, geo.lip = ketebalan 3D
const MOUTH0 = { w: 116, up: 1.1, lo: 1.15, smile: 6, open: 0, cupid: 1, c0: '#c45f69', c1: '#de8487' };
export const MOUTH_PRESETS = [
  { id: 'natural', name: 'Natural', ...MOUTH0, geo: { lip: 0 } },
  { id: 'tipis', name: 'Tipis', ...MOUTH0, w: 110, up: 0.62, lo: 0.62, cupid: 0.8, c0: '#b97b78', c1: '#c88a84', geo: { lip: -0.55 } },
  { id: 'penuh', name: 'Penuh', ...MOUTH0, w: 118, up: 1.35, lo: 1.45, cupid: 1.2, c0: '#b25c64', c1: '#c8707a', geo: { lip: 0.8 } },
  { id: 'senyum', name: 'Senyum', ...MOUTH0, w: 124, smile: 15, up: 0.95, lo: 0.95, geo: { lip: 0 } },
  { id: 'lebar', name: 'Senyum Lebar', ...MOUTH0, w: 134, smile: 20, open: 30, up: 0.9, geo: { lip: 0.1 } },
  { id: 'mungil', name: 'Mungil', ...MOUTH0, w: 86, up: 1.15, lo: 1.2, cupid: 1.1, geo: { lip: 0.3 } },
  { id: 'manyun', name: 'Manyun', ...MOUTH0, w: 108, smile: -12, lo: 1.35, geo: { lip: 0.2 } },
  { id: 'merah', name: 'Lipstik Merah', ...MOUTH0, up: 1.1, lo: 1.1, c0: '#a8161f', c1: '#c4222e', geo: { lip: 0.3 } },
];

// Jubah salon: 2 pilihan
export const CAPES = [
  { id: 'hitam', name: 'Hitam Polos', hex: '#1f1d22', motif: 'polos' },
  { id: 'batik', name: 'Batik Kawung', hex: '#6a2433', motif: 'kawung' },
];

// 2 preset cahaya. k = suhu warna (Kelvin), i = intensitas, az/el = arah (derajat)
export const LIGHT_PRESETS = [
  {
    id: 'hangat', name: 'Salon Hangat',
    key: { k: 3300, i: 2.7, az: 35, el: 38 },
    fill: { k: 4200, i: 0.75, az: -50, el: 12 },
    rim: { k: 5000, i: 2.0, az: 160, el: 35 },
    hemi: 0.45, env: 0.55,
  },
  {
    id: 'studio', name: 'Studio Terang',
    key: { k: 5600, i: 3.1, az: 30, el: 32 },
    fill: { k: 5800, i: 1.3, az: -45, el: 10 },
    rim: { k: 6800, i: 2.8, az: -165, el: 40 },
    hemi: 0.35, env: 0.75,
  },
];

export const CAMERA_PRESETS = [
  { id: 'depan', name: 'Depan', az: 0, el: 6, dist: 1.4 },
  { id: 'samping', name: 'Samping', az: 90, el: 6, dist: 1.4 },
  { id: 'belakang', name: 'Belakang', az: 180, el: 10, dist: 1.45 },
  { id: 'atas', name: '3/4', az: 38, el: 22, dist: 1.5 },
];
