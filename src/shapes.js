// Bentuk analitik yang dipakai bersama oleh kepala, jubah, dan generator rambut.
// Semua satuan meter, koordinat lokal kepala (pusat kepala di 0,0,0; wajah ke +Z).
import * as THREE from 'three';

export const HEAD_R = { x: 0.078, y: 0.106, z: 0.094 };
export const HEAD_CENTER_Y = 1.30;        // tinggi pusat kepala di dunia (pelanggan duduk)

// Elipsoid tumbukan untuk rambut (sedikit lebih besar dari tengkorak)
export const HAIR_COLLIDER = {
  c: new THREE.Vector3(0, 0.004, -0.008),
  r: new THREE.Vector3(0.0835, 0.1115, 0.1035),
};
// Bahu / badan (jubah mengikuti elipsoid ini)
export const BODY = {
  c: new THREE.Vector3(0, -0.45, -0.005),
  r: new THREE.Vector3(0.215, 0.31, 0.128),
};
export const NECK = { r: 0.039, z: -0.014, top: -0.04, bottom: -0.22 };

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));

// Permukaan kepala: arah satuan d -> posisi. Elipsoid yang dideformasi
// (rahang menyempit, tengkorak belakang, wajah lebih datar, hidung, bibir, dagu, pipi).
// Parameter bentuk wajah (semua 0 = bentuk dasar). Rentang wajar -1..1.
//   jaw: lebar rahang, chin: panjang/maju dagu, cheek: pipi berisi,
//   nose: besar hidung, long: panjang wajah bagian bawah,
//   noseW: lebar cuping hidung, lip: ketebalan bibir
export const SHAPE_KEYS = ['jaw', 'chin', 'cheek', 'nose', 'long', 'noseW', 'lip'];
const ZERO = { jaw: 0, chin: 0, cheek: 0, nose: 0, long: 0, noseW: 0, lip: 0 };

export function headSurface(d, out = new THREE.Vector3(), S = ZERO) {
  const x = d.x, y = d.y, z = d.z;
  let px = x * HEAD_R.x, py = y * HEAD_R.y, pz = z * HEAD_R.z;

  const low = smoothstep(0.05, -0.95, y);            // 0 di atas, 1 di dagu
  px *= 1 - (0.30 - 0.19 * S.jaw) * low * low;         // rahang menyempit (dapat diubah)
  if (S.long) py *= 1 + 0.11 * S.long * smoothstep(0.0, -0.9, y);
  if (S.cheek) px *= 1 + 0.075 * S.cheek * Math.exp(-(((y + 0.22) / 0.3) ** 2)) * smoothstep(-0.3, 0.4, z);
  if (S.chin) { const c = smoothstep(-0.6, -1.0, y) * smoothstep(0.2, 0.8, z); py -= 0.012 * S.chin * c; pz += 0.005 * S.chin * c; }
  if (z < 0) pz *= 1 + 0.10 * smoothstep(0, -0.8, z) * smoothstep(-0.6, 0.3, y); // tengkorak belakang
  if (z < 0) pz *= 1 - 0.38 * smoothstep(-0.15, -0.9, y);                         // tengkuk
  px *= 1 - 0.05 * smoothstep(0.15, 0.7, y) * (1 - Math.abs(z));                 // pelipis
  const front = smoothstep(0.35, 0.95, z);
  pz -= 0.011 * front * (1 - 0.4 * low);               // bidang wajah lebih datar
  if (z > 0) pz += 0.006 * smoothstep(-0.55, -0.95, y) * smoothstep(0.3, 0.9, z); // dagu maju

  // fitur wajah (dalam meter, ditimbang ke arah depan)
  const f2 = smoothstep(0.45, 0.9, z);
  if (f2 > 0) {
    let h = 0;
    // hidung: punggung hidung tumbuh ke ujung
    const ny = py;
    const k = smoothstep(0.014, -0.031, ny) ;          // 0 di pangkal, 1 di ujung
    const cut = 1 - smoothstep(-0.031, -0.041, ny);      // potong di bawah ujung
    const top = smoothstep(0.03, 0.012, ny);
    // (proporsi sedikit "stilisasi": hidung kecil, mata besar, pipi berisi, dagu lembut)
    const w = (0.005 + 0.0045 * k) * (1 + 0.25 * S.nose) * (1 + 0.45 * S.noseW);
    h += (0.003 + 0.011 * k * k) * (1 + 0.6 * S.nose) * cut * top * Math.exp(-((px / w) ** 2));
    // cuping hidung (makin lebar kalau noseW naik)
    const cx = 0.0105 * (1 + 0.55 * S.noseW), cw = 0.0058 * (1 + 0.3 * S.noseW);
    h += 0.004 * gauss(px, py, cx, -0.035, cw, 0.005);
    h += 0.004 * gauss(px, py, -cx, -0.035, cw, 0.005);
    // rongga mata (lebih lebar & dangkal untuk mata yang lebih besar)
    h -= 0.0052 * gauss(px, py, 0.032, 0.004, 0.018, 0.012);
    h -= 0.0052 * gauss(px, py, -0.032, 0.004, 0.018, 0.012);
    // bola mata sedikit menonjol di tengah rongga
    h += 0.0028 * gauss(px, py, 0.032, 0.003, 0.0125, 0.008);
    h += 0.0028 * gauss(px, py, -0.032, 0.003, 0.0125, 0.008);
    // alis / tulang dahi (halus)
    h += 0.0022 * gauss(px, py, 0.03, 0.024, 0.022, 0.007);
    h += 0.0022 * gauss(px, py, -0.03, 0.024, 0.022, 0.007);
    // pipi: berisi dan membulat (apple cheeks)
    h += 0.006 * (1 + S.cheek) * gauss(px, py, 0.043, -0.024, 0.02, 0.019);
    h += 0.006 * (1 + S.cheek) * gauss(px, py, -0.043, -0.024, 0.02, 0.019);
    // bibir (lebih mungil, bibir bawah penuh)
    const L = 1 + 0.8 * S.lip, Ly = 1 + 0.25 * S.lip;    // bibir tebal/tipis
    h += 0.0045 * L * gauss(px, py, 0, -0.0535, 0.0135, 0.0052 * Ly);
    h += 0.0052 * L * gauss(px, py, 0, -0.0655, 0.012, 0.0058 * Ly);
    h -= 0.0018 * gauss(px, py, 0, -0.0595, 0.014, 0.0016);
    h -= 0.0012 * gauss(px, py, 0, -0.045, 0.004, 0.004); // philtrum
    // dagu (membulat lembut)
    h += 0.0038 * (1 + 0.8 * S.chin) * gauss(px, py, 0, -0.092, 0.019, 0.011);
    h -= 0.0015 * gauss(px, py, 0, -0.078, 0.014, 0.004);
    pz += h * f2;
  }
  return out.set(px, py, pz);
}

// Pemetaan UV planar dari depan (proyeksi ortografis) untuk tekstur wajah.
export const FACE_UV = { size: 0.2, cy: -0.005 };
export function faceUV(px, py) {
  return [0.5 + px / FACE_UV.size, 0.5 + (py - FACE_UV.cy) / FACE_UV.size];
}
// posisi lokal (m) -> piksel kanvas tekstur wajah (1024)
export function faceToCanvas(px, py, N = 1024) {
  const [u, v] = faceUV(px, py);
  return [u * N, (1 - v) * N];
}

// Garis rambut: ambang d.y sebagai fungsi azimut
export function hairlineThreshold(d) {
  const hl = Math.hypot(d.x, d.z);
  const f = hl < 1e-5 ? 0 : d.z / hl;                 // 1 depan, -1 belakang
  let thr = f >= 0 ? 0.03 + 0.40 * Math.pow(f, 1.3) : 0.03 + 0.60 * f;
  const e = 1 - smoothstep(0.0, 0.42, Math.abs(f));    // zona telinga
  thr = thr * (1 - e) + Math.max(thr, 0.25) * e;
  return thr;
}
export function scalpMask(d) {
  const thr = hairlineThreshold(d);
  return smoothstep(thr - 0.05, thr + 0.03, d.y);
}

// Dorong titik keluar dari elipsoid (diperbesar offset). Mengembalikan true bila tertumbuk.
const _q = new THREE.Vector3();
export function pushOutEllipsoid(p, c, r, off) {
  _q.set((p.x - c.x) / (r.x + off), (p.y - c.y) / (r.y + off), (p.z - c.z) / (r.z + off));
  const l = _q.length();
  if (l < 1) {
    _q.multiplyScalar(1 / Math.max(l, 1e-6));
    p.set(c.x + _q.x * (r.x + off), c.y + _q.y * (r.y + off), c.z + _q.z * (r.z + off));
    return true;
  }
  return false;
}
export function ellipsoidNormal(p, c, r, out = new THREE.Vector3()) {
  return out.set((p.x - c.x) / (r.x * r.x), (p.y - c.y) / (r.y * r.y), (p.z - c.z) / (r.z * r.z)).normalize();
}

// Tumbukan lengkap untuk satu titik rambut
export function collideHair(p, off, opts = {}) {
  let hit = pushOutEllipsoid(p, HAIR_COLLIDER.c, HAIR_COLLIDER.r, off);
  // leher (silinder)
  if (p.y < NECK.top && p.y > NECK.bottom) {
    const dx = p.x, dz = p.z - NECK.z, l = Math.hypot(dx, dz), R = NECK.r + off;
    if (l < R) { const s = R / Math.max(l, 1e-6); p.x = dx * s; p.z = NECK.z + dz * s; hit = true; }
  }
  // bahu
  if (p.y < -0.12) hit = pushOutEllipsoid(p, BODY.c, BODY.r, off + 0.004) || hit;
  // jaga wajah tetap terlihat: batas berbentuk V terbalik (helai depan meluncur
  // menyamping melewati pelipis seperti poni tirai, bukan menumpuk di dahi)
  if (!opts.allowFace && p.z > 0.01 && p.y < 0.06 && p.y > -0.17) {
    const lim = Math.min(0.074, 0.012 + Math.max(0, 0.056 - p.y) * 1.25) + off * 0.5;
    if (Math.abs(p.x) < lim) { p.x = Math.sign(p.x || 1) * lim; hit = true; }
  }
  return hit;
}
