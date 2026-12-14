// Tekstur wajah avatar dilukis dengan Canvas 2D (1024x1024) lalu dipakai sebagai
// CanvasTexture. Posisi mata, hidung, dan bibir dihitung dari geometri kepala lewat
// faceToCanvas() sehingga lukisan pas dengan bentuk 3D (pemetaan UV planar dari depan).
// Selain warna (map), dibuat juga roughness map: bibir dan mata lebih mengilap.
import * as THREE from 'three';
import { faceToCanvas } from './shapes.js';
import { makeCanvas } from './textures.js';
import { EYE_PRESETS, BROW_PRESETS, NOSE_PRESETS, MOUTH_PRESETS, IRIS_COLORS } from './catalog.js';

export const N = 1024;
// Gaya wajah sedikit diilustrasikan (tidak terlalu realistis, tidak terlalu kartun):
const EYE_K = 1.38;     // mata lebih besar
const NOSE_K = 0.8;     // hidung lebih kecil
const MOUTH_K = 0.8;    // mulut lebih mungil
// Titik acuan template (dalam piksel kanvas), diturunkan dari geometri kepala
export const TEMPLATE = (() => {
  const [lx, ly] = faceToCanvas(-0.032, 0.0035, N);
  const [rx, ry] = faceToCanvas(0.032, 0.0035, N);
  const [mx, my] = faceToCanvas(0, -0.0595, N);
  const [bx, by] = faceToCanvas(0, 0.0215, N);
  const [nx, ny] = faceToCanvas(0, -0.033, N);
  return { eyeL: [lx, ly], eyeR: [rx, ry], mouth: [mx, my], brow: by, nose: [nx, ny] };
})();

function hexA(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}
function shade(hex, k) {
  const c = new THREE.Color(hex); c.multiplyScalar(k);
  return '#' + c.getHexString();
}

function lighten(hex, k) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color('#ffffff'), k);
  return '#' + c.getHexString();
}

export class FacePainter {
  constructor() {
    this.canvas = makeCanvas(N);
    this.ctx = this.canvas.getContext('2d');
    this.rough = makeCanvas(256);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.roughTexture = new THREE.CanvasTexture(this.rough);
  }

  // Lukis ulang seluruh wajah dengan warna kulit tertentu
  // f = { eye, brow, nose, mouth, iris } berisi objek preset dari catalog.js
  // (kalau kosong dipakai preset pertama = Natural)
  paint(skinHex, f = {}) {
    const ctx = this.ctx;
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, N, N);
    this.paintDefaultFace(skinHex, {
      eye: f.eye || EYE_PRESETS[0],
      brow: f.brow || BROW_PRESETS[0],
      nose: f.nose || NOSE_PRESETS[0],
      mouth: f.mouth || MOUTH_PRESETS[0],
      iris: f.iris || IRIS_COLORS[0],
    });
    this.paintRoughness();
    this.texture.needsUpdate = true;
    this.roughTexture.needsUpdate = true;
  }

  paintDefaultFace(skin, f) {
    const ctx = this.ctx, T = TEMPLATE;
    const { eye, brow, nose, mouth, iris } = f;
    // gradasi lembut (sedikit "stilisasi" seperti ilustrasi): tanpa bayangan gelap yang keras
    const soft = (x, y, rx, ry, color) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill(); ctx.restore();
    };
    const dark = shade(skin, 0.75), blush = '#f0707a', shadow = '#a8625c';
    for (const [ex, ey, s] of [[T.eyeL[0], T.eyeL[1], -1], [T.eyeR[0], T.eyeR[1], 1]]) {
      soft(ex + s * 8, ey - 34, 105, 46, hexA(shadow, 0.2));                 // eyeshadow hangat di kelopak
      soft(ex, ey + 44, 82, 28, hexA(lighten(skin, 0.35), 0.28));            // bawah mata lebih cerah
      soft(ex + s * 34, ey + 96, 70, 46, hexA(blush, 0.24));                 // blush pipi
    }
    soft(T.nose[0] - nose.sideX * NOSE_K, T.nose[1] - 40, 26, 80, hexA(dark, nose.sideA * 0.45));
    soft(T.nose[0] + nose.sideX * NOSE_K, T.nose[1] - 40, 26, 80, hexA(dark, nose.sideA * 0.45));
    soft(T.nose[0], T.nose[1] - 30, 9, 55, 'rgba(255,248,240,0.16)');        // kilau batang hidung
    soft(T.nose[0], T.nose[1] + 6, 22, 15, hexA(blush, 0.12 + nose.tipWarm * 0.5));
    soft(T.mouth[0], T.mouth[1] + 56, 56, 20, hexA(dark, 0.14));             // lekuk bawah bibir
    soft(N / 2, T.brow - 70, 130, 60, 'rgba(255,250,244,0.08)');             // dahi sedikit bercahaya

    // urutan lukis: alis -> mata -> hidung -> mulut
    for (const [ex, s] of [[T.eyeL[0], -1], [T.eyeR[0], 1]]) this.paintBrow(ex, T.brow, s, brow);
    for (const [ex, ey, s] of [[T.eyeL[0], T.eyeL[1], -1], [T.eyeR[0], T.eyeR[1], 1]]) this.paintEye(ex, ey, s, eye, iris.hex, skin);
    this.paintNose(skin, nose);
    this.paintMouth(mouth, skin);
  }

  // ---------- alis: bentuk dasar lembut yang meruncing + goresan helai halus ----------
  paintBrow(ex, by, s, b) {
    const ctx = this.ctx;
    const col = '66,44,34';
    const pt = t => [
      ex - s * b.inner + s * t * b.len,
      by + 22 + b.off - Math.sin(t * Math.PI * 0.85) * b.arch - t * b.slope + (t > 0.8 ? (t - 0.8) * b.tail : 0),
    ];
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // dasar alis: pita yang tebal di pangkal dan meruncing di ujung
    const base = Math.max(b.base, 15) * (b.alpha < 1 ? 0.75 : 1);
    for (let k = 0; k < 24; k++) {
      const t0 = k / 24, t1 = (k + 1) / 24;
      const [x0, y0] = pt(0.02 + t0 * 0.96), [x1, y1] = pt(0.02 + t1 * 0.96);
      ctx.strokeStyle = `rgba(${col},${(0.55 * b.alpha * (1 - 0.3 * t0)).toFixed(3)})`;
      ctx.lineWidth = base * (1.0 - 0.7 * t0);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    // helai halus di atasnya
    ctx.lineWidth = b.thick * 0.85;
    for (let k = 0; k < b.count; k++) {
      const t = k / (b.count - 1);
      const [x, y] = pt(t);
      const len = (9 + 7 * Math.sin(t * Math.PI)) * b.hair;
      ctx.strokeStyle = `rgba(${col},${Math.min(1, (0.35 + 0.25 * Math.sin(t * Math.PI)) * b.alpha)})`;
      ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + s * len * 0.8, y - len * 0.3); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- mata (s = -1 kiri kanvas, +1 kanan; sudut dalam menghadap hidung) ----------
  // Ukuran dikali EYE_K: mata sedikit lebih besar dari proporsi realistis (gaya ilustrasi).
  paintEye(ex, ey, s, e0, irisHex, skin) {
    const ctx = this.ctx;
    const e = { ...e0, w: e0.w * EYE_K, h: e0.h * EYE_K, ir: e0.ir * EYE_K * 1.08 };
    const { w, h, tilt } = e;
    const k = w / 64;
    const inner = ex - s * w * 0.92, outer = ex + s * w;
    const oy = ey - 6 - tilt;                     // tinggi sudut luar
    // kontur atas melengkung tinggi, bawah lebih datar
    const top = [ex - s * 34 * k, ey - h * 1.4, ex + s * 34 * k, ey - h * 1.32 - tilt * 0.7];
    const bot = [ex + s * 32 * k, ey + h * 0.9 - tilt * 0.4, ex - s * 30 * k, ey + h * 0.85];
    const lid = new Path2D();
    lid.moveTo(inner, ey + 4);
    lid.bezierCurveTo(...top, outer, oy);
    lid.bezierCurveTo(...bot, inner, ey + 4);

    // lipatan kelopak lembut (hilang untuk mata sipit)
    if (e.crease > 0) {
      const ch = Math.max(h, 24);
      ctx.strokeStyle = hexA(shade(skin, 0.6), 0.3 * e.crease); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(inner + s * 16, ey - h * 0.95);
      ctx.bezierCurveTo(ex - s * 22 * k, ey - ch * 1.95, ex + s * 34 * k, ey - ch * 1.85 - tilt * 0.7, outer + s * 2, oy - 14);
      ctx.stroke();
    }

    ctx.save(); ctx.clip(lid);
    ctx.fillStyle = '#f7f3ef'; ctx.fillRect(ex - 140, ey - 90, 280, 180);
    const g0 = ctx.createLinearGradient(0, ey - h * 1.3, 0, ey + h);
    g0.addColorStop(0, 'rgba(110,70,60,0.45)'); g0.addColorStop(0.45, 'rgba(0,0,0,0)');
    ctx.fillStyle = g0; ctx.fillRect(ex - 140, ey - 90, 280, 180);

    // iris besar: tepi gelap, bagian bawah lebih terang (kesan "berbinar")
    const ix = ex + s * 3, iy = ey - 2, ir = e.ir;
    const gi = ctx.createRadialGradient(ix, iy, 2, ix, iy, ir);
    gi.addColorStop(0, shade(irisHex, 0.45)); gi.addColorStop(0.3, irisHex);
    gi.addColorStop(0.62, lighten(irisHex, 0.2)); gi.addColorStop(0.84, shade(irisHex, 0.7)); gi.addColorStop(1, shade(irisHex, 0.25));
    ctx.fillStyle = gi; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, 7); ctx.fill();
    const gl = ctx.createLinearGradient(0, iy - ir, 0, iy + ir);
    gl.addColorStop(0, 'rgba(0,0,0,0.35)'); gl.addColorStop(0.5, 'rgba(0,0,0,0)'); gl.addColorStop(1, hexA(lighten(irisHex, 0.5), 0.35));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, 7); ctx.fill();
    ctx.fillStyle = '#0b0605'; ctx.beginPath(); ctx.arc(ix, iy, ir * 0.42, 0, 7); ctx.fill();
    // pantulan cahaya (catchlight): satu besar, satu kecil
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.ellipse(ix + s * ir * 0.3, iy - ir * 0.38, ir * 0.26, ir * 0.22, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(ix - s * ir * 0.34, iy + ir * 0.36, ir * 0.11, 0, 7); ctx.fill();
    ctx.restore();

    // garis bulu mata atas tebal (+ eyeliner ekor kalau wing > 0)
    ctx.strokeStyle = '#1b110d'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = e.line * 1.5;
    ctx.beginPath(); ctx.moveTo(inner + s * 6, ey + 1);
    ctx.bezierCurveTo(...top, outer, oy);
    ctx.lineTo(outer + s * (10 + e.wing * 26), oy - 8 - e.wing * 14); ctx.stroke();
    // bulu mata melengkung, makin panjang ke arah luar
    // bulu mata: helai meruncing (diisi), melengkung ke luar, makin panjang ke sudut luar
    ctx.fillStyle = '#1b110d';
    const nLash = Math.round(9 * e.lash);
    for (let i = 0; i < nLash; i++) {
      const t = 0.42 + i / (nLash - 1) * 0.58;
      const x = inner + (outer - inner) * t, y = ey - h * 1.12 * Math.sin(t * Math.PI) + 2 - tilt * t * 0.8;
      const L = (9 + t * 15) * e.lash, wB = 4.2 - t;
      const tx = x + s * L * 0.95, ty = y - L * 0.95;
      ctx.beginPath();
      ctx.moveTo(x - s * wB, y + 1);
      ctx.quadraticCurveTo(x - s * wB * 0.2, y - L * 0.75, tx, ty);
      ctx.quadraticCurveTo(x + s * wB * 0.8, y - L * 0.5, x + s * wB, y + 1);
      ctx.closePath(); ctx.fill();
    }
    // garis kelopak bawah tipis + bulu mata bawah halus di sisi luar
    ctx.strokeStyle = 'rgba(70,45,36,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(inner + s * 14, ey + 8);
    ctx.bezierCurveTo(ex - s * 30 * k, ey + h * 1.0, ex + s * 30 * k, ey + h * 0.95 - tilt * 0.4, outer, oy + 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,26,20,0.45)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const t = 0.6 + i * 0.11;
      const x = inner + (outer - inner) * t, y = ey + h * 0.9 * Math.sin(t * Math.PI) + 6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 4, y + 7); ctx.stroke();
    }
  }

  // ---------- hidung (kecil, garis tipis) ----------
  paintNose(skin, n) {
    const ctx = this.ctx, T = TEMPLATE, K = NOSE_K;
    ctx.fillStyle = hexA(shade(skin, 0.5), 0.4);
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(T.nose[0] + s * n.flare * K, T.nose[1] + 20, n.nw * K, n.nh * K, s * 0.4, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = hexA(shade(skin, 0.62), n.wingA * 0.7); ctx.lineWidth = 2.5;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(T.nose[0] + s * n.wingW * K, T.nose[1] + 8);
      ctx.quadraticCurveTo(T.nose[0] + s * n.wingW * K * 0.75, T.nose[1] + 27, T.nose[0] + s * n.tip * K, T.nose[1] + 27); ctx.stroke();
    }
  }

  // ---------- mulut ----------
  paintMouth(m0, skin = '#dca783') {
    const ctx = this.ctx, T = TEMPLATE;
    // warna bibir sedikit dicampur dengan warna kulit yang digelapkan -> tetap natural di semua warna kulit
    const lip = c => { const a = new THREE.Color(c), k = new THREE.Color(skin).multiplyScalar(0.72); return '#' + a.lerp(k, 0.3).getHexString(); };
    const m = { ...m0, w: (m0.w ?? 116) * MOUTH_K, c0: lip(m0.c0), c1: lip(m0.c1) };
    const [mx, my] = T.mouth;
    const lips = lipPaths(T.mouth, m);
    if (lips.inner) {     // mulut terbuka: rongga gelap, gigi, lidah
      ctx.save(); ctx.clip(lips.inner);
      ctx.fillStyle = '#4a1a1e'; ctx.fillRect(mx - 180, my - 20, 360, 120);
      const tg = ctx.createLinearGradient(0, my, 0, my + m.open * 0.8);
      tg.addColorStop(0, '#fbf8f4'); tg.addColorStop(1, '#e6ded6');
      ctx.fillStyle = tg; ctx.fillRect(mx - m.w, my - 2, m.w * 2, m.open * 0.72);
      ctx.fillStyle = '#c56266'; ctx.beginPath(); ctx.ellipse(mx, my + m.open + 10, m.w * 0.42, m.open * 0.38, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    const lg = ctx.createLinearGradient(0, my - 30, 0, my + 40);
    lg.addColorStop(0, m.c0); lg.addColorStop(1, m.c1);
    ctx.fillStyle = lg; ctx.fill(lips.upper); ctx.fill(lips.lower);
    // kilau bibir bawah
    ctx.save(); ctx.clip(lips.lower);
    const hg = ctx.createRadialGradient(mx, my + 22, 2, mx, my + 22, m.w * 0.5);
    hg.addColorStop(0, 'rgba(255,255,255,0.22)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg; ctx.fillRect(mx - m.w, my, m.w * 2, 60);
    ctx.restore();
    ctx.strokeStyle = 'rgba(110,40,45,0.55)'; ctx.lineWidth = 2.5;
    ctx.stroke(lips.line);
  }

  paintRoughness() {
    const c = this.rough.getContext('2d'), k = 256 / N, T = TEMPLATE;
    c.fillStyle = 'rgb(160,160,160)'; c.fillRect(0, 0, 256, 256);
    const blob = (x, y, rx, ry, v) => {
      c.save(); c.translate(x * k, y * k); c.scale(1, ry / rx);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, rx * k);
      g.addColorStop(0, `rgba(${v},${v},${v},1)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx * k, 0, 7); c.fill(); c.restore();
    };
    blob(T.nose[0], T.nose[1], 40, 50, 115);         // T-zone
    blob(N / 2, T.brow - 80, 120, 60, 130);
    blob(T.eyeL[0], T.eyeL[1], 60, 22, 40);          // mata basah
    blob(T.eyeR[0], T.eyeR[1], 60, 22, 40);
    blob(T.mouth[0], T.mouth[1], 110, 40, 95);
  }
}

// Bentuk bibir dari parameter mulut m (lihat MOUTH_PRESETS). Tanpa m = bibir natural.
export function lipPaths([mx, my], m = {}) {
  const w = m.w ?? 116, u = m.up ?? 1, l = m.lo ?? 1, sm = m.smile ?? 0, op = m.open ?? 0, cup = m.cupid ?? 1;
  const cy = my - sm;                    // tinggi sudut mulut (senyum = naik)
  const dip = my - 30 * u + 8 * cup;     // lekuk tengah bibir atas
  const upper = new Path2D();
  upper.moveTo(mx - w, cy);
  upper.bezierCurveTo(mx - w * 0.6, my - 22 * u - sm * 0.4, mx - w * 0.35, my - 34 * u, mx - w * 0.12, my - 30 * u);
  upper.quadraticCurveTo(mx, dip, mx + w * 0.12, my - 30 * u);
  upper.bezierCurveTo(mx + w * 0.35, my - 34 * u, mx + w * 0.6, my - 22 * u - sm * 0.4, mx + w, cy);
  upper.bezierCurveTo(mx + w * 0.5, my + 3, mx - w * 0.5, my + 3, mx - w, cy);
  const lower = new Path2D();
  lower.moveTo(mx - w * 0.96, cy + 1);
  lower.bezierCurveTo(mx - w * 0.5, my + 6 + op, mx + w * 0.5, my + 6 + op, mx + w * 0.96, cy + 1);
  lower.bezierCurveTo(mx + w * 0.6, my + 44 * l + op * 1.3, mx - w * 0.6, my + 44 * l + op * 1.3, mx - w * 0.96, cy + 1);
  const line = new Path2D();
  line.moveTo(mx - w, cy); line.bezierCurveTo(mx - w * 0.5, my + 4, mx + w * 0.5, my + 4, mx + w, cy);
  let inner = null;
  if (op > 0) {                          // celah antara bibir atas dan bawah
    inner = new Path2D();
    inner.moveTo(mx - w, cy);
    inner.bezierCurveTo(mx - w * 0.5, my + 3, mx + w * 0.5, my + 3, mx + w, cy);
    inner.lineTo(mx + w * 0.96, cy + 1);
    inner.bezierCurveTo(mx + w * 0.5, my + 6 + op, mx - w * 0.5, my + 6 + op, mx - w * 0.96, cy + 1);
    inner.closePath();
  }
  return { upper, lower, line, inner };
}
