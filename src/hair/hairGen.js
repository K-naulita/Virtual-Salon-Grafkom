// Penumbuhan helai PEMANDU (guide) rambut — "grooming" prosedural.
// 1) Akar diambil dari kulit kepala (sampel Fibonacci + garis rambut).
// 2) Helai pemandu ditumbuhkan langkah demi langkah: arah sisir, gravitasi,
//    lalu tumbukan dengan kepala, leher, bahu (elipsoid/silinder).
// 3) hairMesh.js mengubah setiap pemandu menjadi satu GUMPALAN rambut (mesh padat),
//    dan semua gumpalan dikelompokkan per BAGIAN rambut (depan, atas, kiri, ...).
import * as THREE from 'three';
import { headSurface, hairlineThreshold, HAIR_COLLIDER, collideHair, ellipsoidNormal, smoothstep } from '../shapes.js';
import { rng } from '../textures.js';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

function tangentProject(v, n) { return v.addScaledVector(n, -v.dot(n)); }

// ------------------------------------------------------------------
//  Definisi gaya. Setiap gaya memberi parameter + fungsi arah/berhenti.
// ------------------------------------------------------------------
// Sapuan ke samping dari belahan memudar di bagian belakang kepala, supaya rambut
// jatuh lurus menutup tengah belakang (tidak ada celah/"gundul").
const backFade = (d) => 0.1 + 0.9 * smoothstep(-0.7, -0.05, d.z);

export const STYLE_DEFS = {
  // Rambut panjang curly: dasar seperti 'straight' (belahan tengah, jatuh ke dada), tetapi setiap gumpalan
  // dibengkokkan menjadi SPIRAL (`wave.spiral`). Fase spiral dibuat mirip untuk akar yang bertetangga
  // (`wave.coherent`) supaya terbentuk ikal-ikal yang searah, bukan sekadar kusut acak. Volume lebih besar
  // karena rambut ikal mengembang menjauhi kepala.
  curly: {
    guides: 760, lockK: 2.3, tipStep: 0.07, pts: 80, step: 0.006,
    part: 0.0, lift: 0.16, gravity: 1.3, volume: 0.011, clump: 0.6, hang: 0.1,
    length: () => 0.6,
    flow: (d, side) => new THREE.Vector3(side * 0.9 * backFade(d), -0.2, -0.35 * smoothstep(0.2, -0.6, d.z)),
    stop: (p, d, r) => p.y < -0.30 - r * 0.07 - 0.05 * smoothstep(0.2, -0.6, d.z),
    wave: { amp: 0.0145, freq: 82, spiral: true, coherent: true, start: 0.04 },
  },
  bob: {
    guides: 680, lockK: 2.3, tipStep: 0.07, pts: 18, step: 0.006,
    part: 0.0, lift: 0.12, gravity: 1.5, volume: 0.006, clump: 0.55, hang: 0.12,
    length: () => 0.32,
    flow: (d, side) => new THREE.Vector3(side * 0.8 * backFade(d), -0.2, -0.45 * smoothstep(0.2, -0.6, d.z)),
    stop: (p, d, r) => p.y < -0.072 - 0.022 * smoothstep(-0.5, 0.6, d.z) + r * 0.006,
    curlIn: 0.018,
  },
  layer: {
    guides: 760, lockK: 2.3, tipStep: 0.14, pts: 26, step: 0.006,
    part: 0.0, lift: 0.14, gravity: 1.6, volume: 0.0075, clump: 0.6, hang: 0.14,
    length: () => 0.5,
    bangs: (d, thr) => d.z > 0.6 && d.y < thr + 0.22,
    flow(d, side, bang) {
      if (bang) return new THREE.Vector3(side * 0.9, -0.6, 0.35);
      return new THREE.Vector3(side * 0.85 * backFade(d), -0.2, -0.4 * smoothstep(0.2, -0.6, d.z));
    },
    stop(p, d, r, bang) {
      if (bang) return p.y < -0.025 - r * 0.03;
      return p.y < -0.19 - r * 0.09 - 0.05 * smoothstep(0.3, -0.6, d.z);
    },
    wave: { amp: 0.004, freq: 30 }, curlOut: 0.006,
  },
  straight: {
    guides: 760, lockK: 2.3, tipStep: 0.07, pts: 28, step: 0.006,
    part: 0.0, lift: 0.12, gravity: 1.8, volume: 0.0065, clump: 0.65, hang: 0.16,
    length: () => 0.62,
    flow: (d, side) => new THREE.Vector3(side * 0.9 * backFade(d), -0.2, -0.35 * smoothstep(0.2, -0.6, d.z)),
    stop: (p, d, r) => p.y < -0.33 - r * 0.035 - 0.05 * smoothstep(0.2, -0.6, d.z),
  },
  ponytail: {
    guides: 640, lockK: 2.1, tipStep: 0.08, pts: 30, step: 0.006,
    part: 0.0, lift: 0.08, gravity: 0, volume: 0.0032, clump: 0.5,
    gather: new THREE.Vector3(0, 0.062, -0.1),
    tail: { length: 0.3, gravity: 3.2, spread: 0.024, wave: 0.005 },
    length: () => 0.5,
  },
};

// ------------------------------------------------------------------
//  Akar rambut
// ------------------------------------------------------------------
export function scalpRoots(count, filter, r) {
  const out = [];
  const total = count * 4;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < total && out.length < count * 1.6; i++) {
    const y = 1 - (i + 0.5) / total * 2;
    const rad = Math.sqrt(1 - y * y), th = golden * i;
    const d = new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    const thr = hairlineThreshold(d);
    if (d.y < thr + 0.015) continue;
    if (filter && !filter(d)) continue;
    out.push({ d, thr });
  }
  // acak lalu ambil sejumlah count
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, count);
}

// ------------------------------------------------------------------
//  Penumbuhan helai pemandu
// ------------------------------------------------------------------
export function growGuide(S, root, r) {
  const { d, thr } = root;
  const p0 = headSurface(d, new THREE.Vector3());
  const n = ellipsoidNormal(p0, HAIR_COLLIDER.c, HAIR_COLLIDER.r);
  p0.addScaledVector(n, 0.0015);
  // jarak helai dari kepala: akar yang lebih TINGGI berada di lapisan lebih LUAR, seperti rambut
  // asli (rambut dari puncak menutupi rambut dari bawah). Urutan lapisan yang konsisten membuat
  // gumpalan saling menumpuk rapi, tidak saling menembus secara acak.
  const rLayer = r();       // tetap memakai satu angka acak (urutan acak gaya lain tidak berubah)
  const layer = root.layer ?? (S.layerFn ? S.layerFn(d, rLayer) : 0.2 + 0.2 * smoothstep(-0.5, 1.0, d.y) + 0.15 * rLayer);   // v16: hampir rata
  const off = 0.0025 + S.volume * layer;
  const side = Math.abs(d.x * 0.078 - S.part) < 0.002 ? (r() < 0.5 ? -1 : 1) : Math.sign(d.x * 0.078 - S.part);
  const bang = S.bangs ? S.bangs(d, thr) : false;
  const allowFace = !!(S.allowFaceIf && S.allowFaceIf(d));
  // acak "berlapis": panjang ujung jatuh ke 3 tingkat (+ sedikit jitter) agar ujung
  // rambut rapi membentuk layer, bukan bergerigi acak
  const tier = Math.floor(r() * 3), rnd = (tier + 0.5 + (r() - 0.5) * 0.7) / 3;

  const pts = [p0.clone()];
  const spread = [1];
  const p = p0.clone();
  const nn = new THREE.Vector3();

  // ---- ponytail: rambut disisir menuju titik kumpul, lalu menjadi ekor ----
  if (S.gather || S.gathers) {
    // satu titik kumpul (ponytail) atau dua (pigtails: dipilih menurut sisi akar, sedikit diacak di garis belahan)
    const gi = S.gathers ? ((d.x + (r() - 0.5) * 0.012) >= 0 ? 0 : 1) : 0;
    const G = S.gathers ? S.gathers[gi] : S.gather;
    let dir = n.clone();
    const startDist = p.distanceTo(G);
    for (let i = 0; i < 160; i++) {
      ellipsoidNormal(p, HAIR_COLLIDER.c, HAIR_COLLIDER.r, nn);
      const toG = tangentProject(G.clone().sub(p), nn).normalize();
      dir.multiplyScalar(0.25).add(toG).normalize();
      if (i < 2) dir.addScaledVector(nn, 0.6).normalize();
      p.addScaledVector(dir, S.step);
      // rambut yang disisir ketat menempel di kepala: titik ditarik kembali ke permukaan
      // (tanpa ini langkah lurus di permukaan cembung membuat helai makin menjauh dari kepala)
      snapToCollider(p, 0.0027 + (off - 0.0025) * 0.35 * smoothstep(0, 0.35, p.distanceTo(G) / startDist));
      pts.push(p.clone());
      spread.push(Math.max(0.12, p.distanceTo(G) / startDist));
      if (p.distanceTo(G) < 0.012) break;
    }
    if (S.tail) {
      const T = S.tail;
      const nG = G.clone().sub(HAIR_COLLIDER.c).normalize();
      const q = G.clone().addScaledVector(nG, 0.008);
      const jitter = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(T.spread);
      q.add(jitter);
      const sgn = G.x < 0 ? -1 : 1;
      let dir2 = T.dir
        ? new THREE.Vector3(T.dir.x * sgn, T.dir.y, T.dir.z).add(new THREE.Vector3(jitter.x * 12, jitter.y * 10, jitter.z * 12)).normalize()
        : nG.clone().multiplyScalar(0.9).add(new THREE.Vector3(jitter.x * 25, 0.12 + jitter.y * 15, 0)).normalize();
      const L = T.length * (0.75 + 0.25 * r());
      const steps = Math.ceil(L / S.step);
      const tailFrom = pts.length;                 // indeks titik pertama bagian ekor
      pts.push(q.clone()); spread.push(0.15);
      for (let i = 0; i < steps; i++) {
        dir2.addScaledVector(DOWN, T.gravity * S.step * 12).normalize();
        q.addScaledVector(dir2, S.step);
        collideHair(q, 0.006 + rnd * 0.01, { allowFace: false });
        const t = i / steps;
        pts.push(q.clone()); spread.push(0.15 + 0.85 * smoothstep(0, 0.5, t));
      }
      return { pts, spread, rnd, bang, off, allowFace: true, tailFrom, gi };
    }
    return { pts, spread, rnd, bang, off, allowFace: true };
  }

  // ---- gaya terurai ----
  const flow = S.flow(d, side, bang).normalize();
  let dir = tangentProject(flow.clone(), n).normalize().multiplyScalar(1 - S.lift).addScaledVector(n, S.lift).normalize();
  const L = S.length(d, r);
  const maxSteps = Math.ceil(L / S.step);
  for (let i = 0; i < maxSteps; i++) {
    dir.addScaledVector(DOWN, S.gravity * S.step * 12).normalize();
    // helai di bawah garis telinga jatuh menggantung (momentum menyamping teredam)
    if (S.hang && p.y < 0.02) { dir.x *= 1 - S.hang; dir.z *= 1 - S.hang * 0.6; dir.normalize(); }
    // arah sisir tetap berpengaruh di awal helai
    if (i < 6) dir.addScaledVector(flow, 0.08).normalize();
    // "hug": helai ditekan agar menempel mengikuti bentuk kepala (rambut pendek & dekat akar)
    const hug = S.hug ?? (i < 6 ? 0.45 : 0);
    if (hug > 0) {
      ellipsoidNormal(p, HAIR_COLLIDER.c, HAIR_COLLIDER.r, nn);
      const dn = dir.dot(nn);
      if (dn > 0 && i > 0) dir.addScaledVector(nn, -dn * hug).normalize();
    }
    const prev = p.clone();
    p.addScaledVector(dir, S.step);
    // rampOff: jarak dari kepala naik BERTAHAP dari lapisan topi (2,5 mm) ke offset penuh, supaya
    // pangkal gumpalan tidak "melompat" naik (anak tangga yang tampak sebagai serpihan di pangkal helai)
    const offI = S.rampOff ? 0.0025 + (off - 0.0025) * smoothstep(0, S.rampOff, i + 1) : off;
    const hit = collideHair(p, offI, { allowFace });
    if (hit) dir.copy(p).sub(prev).normalize();
    pts.push(p.clone()); spread.push(1);
    if (S.stop && S.stop(p, d, rnd, bang)) break;
  }
  return { pts, spread, rnd, bang, off, allowFace };
}

// Letakkan titik tepat di permukaan elipsoid kepala + offset (dorong keluar ATAU tarik masuk)
function snapToCollider(p, off) {
  const c = HAIR_COLLIDER.c, r = HAIR_COLLIDER.r;
  const q = new THREE.Vector3((p.x - c.x) / (r.x + off), (p.y - c.y) / (r.y + off), (p.z - c.z) / (r.z + off));
  q.normalize();
  p.set(c.x + q.x * (r.x + off), c.y + q.y * (r.y + off), c.z + q.z * (r.z + off));
}

// Sampel ulang kurva berdasarkan panjang busur menjadi M titik
export function resample(pts, spread, M, tailFrom = -1) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = L[L.length - 1] || 1e-6;
  const tailS = tailFrom > 0 ? L[tailFrom] : Infinity;   // jarak busur awal ekor
  const out = [], sp = [], tail = [];
  let j = 0;
  for (let k = 0; k < M; k++) {
    const s = (k / (M - 1)) * total;
    while (j < L.length - 2 && L[j + 1] < s) j++;
    const t = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]);
    out.push(pts[j].clone().lerp(pts[Math.min(j + 1, pts.length - 1)], Math.min(1, Math.max(0, t))));
    sp.push(spread[j] + (spread[Math.min(j + 1, spread.length - 1)] - spread[j]) * t);
    tail.push(s >= tailS);
  }
  return { pts: out, spread: sp, length: total, tail };
}

// ------------------------------------------------------------------
//  Bagian rambut (sectioning ala salon). Setiap helai/lock masuk ke bagian
//  berdasarkan letak akarnya di kulit kepala (arah d dari pusat kepala).
//  Kepala menghadap +z; sisi kiri avatar ada di +x.
// ------------------------------------------------------------------
export const HAIR_PARTS = [
  { id: 'depan', name: 'Poni / depan', desc: 'Rambut dari garis rambut depan. Bagian ini membingkai wajah.' },
  { id: 'atas', name: 'Atas (mahkota)', desc: 'Puncak kepala. Mengatur volume dan arah belahan.' },
  { id: 'kiri', name: 'Samping kiri', desc: 'Sisi kiri di sekitar telinga.' },
  { id: 'kanan', name: 'Samping kanan', desc: 'Sisi kanan di sekitar telinga.' },
  { id: 'belakang', name: 'Belakang', desc: 'Bagian belakang kepala sampai tengkuk.' },
  { id: 'ekor', name: 'Ekor kuda', desc: 'Rambut yang sudah diikat menjadi ekor.' },
];
export function partOfRoot(d) {
  if (d.z > 0.5 && d.y < 0.88) return 'depan';
  if (d.y > 0.72) return 'atas';
  if (d.x > 0.38) return 'kiri';
  if (d.x < -0.38) return 'kanan';
  return 'belakang';
}

// Penyederhanaan kurva Douglas-Peucker: kembalikan indeks titik yang dipertahankan
export function douglasPeucker(P, eps) {
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const line = new THREE.Line3(), tmp = new THREE.Vector3();
  const rec = (a, b) => {
    if (b <= a + 1) return;
    line.set(P[a], P[b]);
    let best = -1, bd = 0;
    for (let i = a + 1; i < b; i++) { line.closestPointToPoint(P[i], true, tmp); const d = tmp.distanceTo(P[i]); if (d > bd) { bd = d; best = i; } }
    if (bd > eps) { keep[best] = 1; rec(a, best); rec(best, b); }
  };
  rec(0, P.length - 1);
  const out = []; for (let i = 0; i < P.length; i++) if (keep[i]) out.push(i);
  return out;
}

// Penghalusan Laplacian: titik tengah ditarik ke rata-rata tetangga (akar & ujung tetap),
// lalu ditumbukkan lagi supaya tidak menembus kepala/bahu.
export function smoothCurve(pts, passes) {
  const n = pts.length, tmp = pts.map(p => p.clone());
  for (let k = 0; k < passes; k++) {
    for (let i = 1; i < n - 1; i++) tmp[i].copy(pts[i]).multiplyScalar(0.5).addScaledVector(pts[i - 1], 0.25).addScaledVector(pts[i + 1], 0.25);
    for (let i = 1; i < n - 1; i++) pts[i].copy(tmp[i]);
  }
  for (let i = 1; i < n; i++) collideHair(pts[i], 0.004, { allowFace: true });
}

export function applyWave(pts, w, phase, length, startT = 0.12) {
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  const base = pts.map(p => p.clone());
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    s += base[i].distanceTo(base[i - 1]);
    const t = i / (pts.length - 1);
    T.subVectors(base[Math.min(i + 1, pts.length - 1)], base[i - 1]).normalize();
    N.subVectors(base[i], HAIR_COLLIDER.c).normalize();
    B.crossVectors(T, N).normalize();
    const k = smoothstep(startT, startT + 0.3, t) * w.amp;
    pts[i].addScaledVector(B, Math.sin(phase + s * w.freq) * k);
    if (w.helix) pts[i].addScaledVector(N, Math.abs(Math.cos(phase + s * w.freq)) * k * w.helix);
    if (w.spiral) pts[i].addScaledVector(N, Math.cos(phase + s * w.freq) * k);   // spiral: sinus di B + cosinus di N = ikal melingkar
  }
  for (let i = 1; i < pts.length; i++) collideHair(pts[i], 0.004, { allowFace: false });
}

export function applyEndCurl(pts, amt) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    if (t < 0.75) continue;
    const k = ((t - 0.75) / 0.25) ** 2 * amt;
    const p = pts[i];
    const h = new THREE.Vector3(-p.x, 0, -0.01 - p.z); h.y = 0; h.normalize();
    p.addScaledVector(h, k);
    p.y += Math.abs(k) * 0.35;
  }
}


// Ikal ujung ekor kuncir: 45% terakhir ekor melengkung keluar (sgn = +1 sisi +x, -1 sisi -x) dan sedikit naik,
// seperti ujung rambut yang di-curling. amt = jarak geser maksimum di ujung (meter).
export function applyTailCurl(pts, tailFlags, sgn, amt) {
  const i0 = tailFlags.indexOf(true);
  if (i0 < 0) return;
  const n = pts.length;
  for (let i = i0; i < n; i++) {
    const t = (i - i0) / Math.max(1, n - 1 - i0);
    if (t < 0.55) continue;
    const k = ((t - 0.55) / 0.45) ** 1.6 * amt;
    pts[i].x += sgn * k;
    pts[i].y += k * 0.55;
    pts[i].z -= k * 0.1;
  }
  for (let i = 1; i < n; i++) collideHair(pts[i], 0.004, { allowFace: false });
}
