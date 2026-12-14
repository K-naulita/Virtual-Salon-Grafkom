// Rambut sebagai MESH PADAT (bukan helai satu per satu).
//
// Setiap gaya terdiri dari:
//   1. "Topi" (cap): kulit tipis mengikuti bentuk kepala di area tumbuh rambut. Menutup
//      kulit kepala sehingga tidak pernah ada celah/gundul di antara gumpalan.
//   2. Ratusan GUMPALAN (clump): setiap helai pemandu (hairGen.js) menjadi satu tabung pipih
//      yang lebar di tengah dan meruncing di ujung, seperti segenggam rambut yang disisir.
//      Gumpalan yang berdekatan saling menumpuk, sehingga terlihat sebagai satu massa rambut
//      yang rapi (gaya "sculpted hair" pada game/animasi), bukan ribuan garis.
// Detail helai halus TIDAK dibuat dari geometri, melainkan dari shader (tekstur serat +
// kilau anisotropik Kajiya-Kay) -> ringan tetapi tetap terlihat seperti rambut.
//
// Gumpalan & topi dikelompokkan per BAGIAN rambut (depan, atas, kiri, kanan, belakang, ekor),
// satu geometri per bagian, supaya setiap bagian bisa disorot.
import * as THREE from 'three';
import { headSurface, hairlineThreshold, HAIR_COLLIDER, BODY, collideHair, ellipsoidNormal, smoothstep } from '../shapes.js';
import { rng } from '../textures.js';
import { STYLE_DEFS, HAIR_PARTS, partOfRoot, growGuide, scalpRoots, resample, smoothCurve, applyWave, applyEndCurl, applyTailCurl } from './hairGen.js';

export { HAIR_PARTS, partOfRoot };

// Parameter mesh per gaya:
//   n: jumlah gumpalan, w: lebar (kali jarak antar-akar), th: ketebalan relatif lebar,
//   tip: mulai meruncing (0..1 panjang), cap: jarak topi dari kulit kepala (m)
const MESH_DEFS = {
  // helai halus untuk semua gaya (v15b): jumlah dibatasi supaya file tetap ringan
  bob: { n: 200, w: 1.05, th: 0.18, tip: 0.62, tipSharp: 0.75, capMinY: -0.045, cap: 0.003, strands: { n: 1000, width: [0.0012, 0.0022], jitter: 0.25, pts: 12, minY: -0.45 } },
  layer: { n: 220, w: 1.0, th: 0.18, tip: 0.45, cap: 0.003, strands: { n: 1000, width: [0.0012, 0.0022], jitter: 0.25, pts: 14, minY: -0.45 } },
  straight: { n: 220, w: 1.0, th: 0.17, tip: 0.62, cap: 0.003, strands: { n: 1000, width: [0.0012, 0.0022], jitter: 0.25, pts: 14, minY: -0.45 } },
  // curly: gumpalan lebih sedikit tapi tebal; helai halus ikut berspiral (lihat bagian strands)
  curly: { n: 100, w: 1.3, th: 0.22, tip: 0.5, cap: 0.003, strands: { n: 380, width: [0.0016, 0.0026], jitter: 0.3, pts: 40, minY: -0.45 } },
  ponytail: { n: 190, w: 1.05, th: 0.3, headTh: 0.16, tip: 0.6, cap: 0.0022, strands: { n: 800, width: [0.0012, 0.002], jitter: 0.2, pts: 14, minY: -0.3 } },
};
// Fase spiral yang berubah pelan menurut letak akar: akar bertetangga -> ikal searah (ringlet), plus sedikit acak
const coherentPhase = (d, r) => (d.x * 9 + d.z * 7 + d.y * 5) + r() * 1.2;
const RING = 8;                  // jumlah titik pada penampang gumpalan
const UP = new THREE.Vector3(0, 1, 0);

// Akar tersebar merata (spiral Fibonacci) + satu baris akar tepat di garis rambut
// supaya garis rambut terlihat rapi.
function evenRoots(n, r) {
  const out = [];
  const total = Math.round(n * 2.25), golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < total; i++) {
    const y = 1 - (i + 0.5) / total * 2, rad = Math.sqrt(1 - y * y), th = golden * i;
    const d = new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    const thr = hairlineThreshold(d);
    if (d.y > thr + 0.05) out.push({ d, thr });   // v16b: akar jauh di atas tepi topi -> tepi garis rambut dibentuk topi yang halus
  }
  const rowN = Math.round(Math.sqrt(n) * 7);   // v16b: baris akar garis rambut dirapatkan -> tepi bawah lurus
  for (let i = 0; i < rowN; i++) {
    const az = (i + 0.5) / rowN * Math.PI * 2 + (r() - 0.5) * 0.05;
    // cari ketinggian garis rambut pada azimut ini
    const d = new THREE.Vector3();
    let lo = -0.9, hi = 0.99;
    for (let k = 0; k < 18; k++) {
      const y = (lo + hi) / 2, rad = Math.sqrt(1 - y * y);
      d.set(Math.sin(az) * rad, y, Math.cos(az) * rad);
      if (y > hairlineThreshold(d) + 0.02) hi = y; else lo = y;
    }
    const y = hi, rad = Math.sqrt(1 - y * y);
    d.set(Math.sin(az) * rad, y, Math.cos(az) * rad);
    out.push({ d: d.clone(), thr: hairlineThreshold(d) });
  }
  return out;
}

// Normal "permukaan" di titik rambut: dari kepala, dan di area bahu dari badan
const _b = new THREE.Vector3();
function surfaceNormal(p, out) {
  out.subVectors(p, HAIR_COLLIDER.c).normalize();
  const kb = smoothstep(-0.08, -0.2, p.y);
  if (kb > 0) out.lerp(ellipsoidNormal(p, BODY.c, BODY.r, _b), kb).normalize();
  return out;
}

// Penampung geometri satu bagian
function makeBuilder() {
  return { pos: [], nor: [], sn: [], tan: [], hair: [], ao: [], idx: [] };
}
function finish(b) {
  const g = new THREE.BufferGeometry();
  const n = b.pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('aShellN', new THREE.Float32BufferAttribute(b.sn, 3));
  g.setAttribute('aTangent', new THREE.Float32BufferAttribute(b.tan, 3));
  g.setAttribute('aHair', new THREE.Float32BufferAttribute(b.hair, 3));
  g.setAttribute('aAO', new THREE.Float32BufferAttribute(b.ao, 1));
  g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// ------------------------------------------------------------------
//  Gumpalan: tabung pipih mengikuti kurva pemandu
// ------------------------------------------------------------------
// P: titik kurva, ts: posisi tiap titik (0 akar .. 1 ujung) pada helai utuh,
// hw: setengah lebar, ht: setengah tebal, spread: faktor lebar per titik (ponytail)
// Opsi o (semuanya opsional):
//   tipSharp: seberapa runcing ujung (0.9 = ujung 10% lebar tengah, 0.97 = nyaris jarum, 0.6 = ujung tumpul)
//   tp:       kelengkungan runcing (makin kecil, makin cepat menyempit)
//   ar:       kegelapan AO sisi bawah penampang (0 = rata, default 0.5 * nb)
function addClump(b, P, ts, spread, hw, ht, tipStart, rnd, depthAO, rootLen = 0.18, nb = 0.6, o = {}) {
  const tipSharp = o.tipSharp ?? 0.9, tp = o.tp ?? 1.1, ar = o.ar ?? 0.5 * nb;
  const M = P.length, base = b.pos.length / 3;
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), SN = new THREE.Vector3();
  const prevB = new THREE.Vector3();
  const c = new THREE.Vector3(), q = new THREE.Vector3(), nE = new THREE.Vector3();
  for (let i = 0; i < M; i++) {
    const t = ts[i];
    T.subVectors(P[Math.min(i + 1, M - 1)], P[Math.max(i - 1, 0)]).normalize();
    surfaceNormal(P[i], N);
    SN.copy(N);                                  // normal permukaan murni (sama untuk gumpalan yang bertetangga)
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(T, N).normalize();
    // jaga orientasi penampang tetap konsisten (tidak terpilin)
    if (i > 0 && B.dot(prevB) < 0) { B.negate(); N.negate(); }
    prevB.copy(B);
    // profil lebar: sedikit sempit di akar, penuh di tengah, runcing di ujung
    // akar menipis & "tenggelam" ke topi -> pangkal gumpalan tidak terlihat seperti sisik
    const rootW = 0.95 + 0.05 * smoothstep(0.0, rootLen, t), rootH = 0.2 + 0.8 * smoothstep(0.0, rootLen * 1.2, t);
    const k = smoothstep(tipStart, 1.0, t);
    const w = hw * rootW * (1 - tipSharp * Math.pow(k, tp)) * spread[i];
    const h = ht * rootH * (1 - Math.min(0.9, tipSharp * 0.9) * Math.pow(k, 0.8)) * Math.max(0.55, spread[i]);
    // pusat penampang sedikit diangkat dari permukaan supaya sisi dalam menempel kepala
    c.copy(P[i]).addScaledVector(N, h * 0.55 - 0.0015 * (1 - smoothstep(0.0, rootLen, t)));
    for (let j = 0; j < RING; j++) {
      const a = (j / RING) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // penampang "lensa": sisi kiri-kanan menipis (tepi gumpalan tidak tumpul)
      const lens = Math.pow(Math.abs(sa), 0.8) * Math.sign(sa);
      q.copy(c).addScaledVector(B, w * ca).addScaledVector(N, h * lens);
      b.pos.push(q.x, q.y, q.z);
      // normal elips, dicampur dengan normal permukaan di sisi luar -> semua gumpalan
      // diterangi seperti satu permukaan rambut yang halus (rapi, tidak seperti spageti)
      nE.copy(B).multiplyScalar(ca / Math.max(w, 1e-5)).addScaledVector(N, sa / Math.max(h, 1e-5)).normalize();
      nE.lerp(N, o.flatN ? nb : nb * smoothstep(-0.3, 0.6, sa)).normalize();   // flatN: normal seluruh keliling = normal permukaan (tepi gumpalan tidak tampak)
      b.nor.push(nE.x, nE.y, nE.z);
      b.sn.push(SN.x, SN.y, SN.z);           // normal "cangkang" halus (untuk kilau yang menyatu)
      b.tan.push(T.x, T.y, T.z);
      b.hair.push(t, rnd, j / RING);
      // AO: sisi dalam (menghadap kepala) & dekat akar lebih gelap, gumpalan lapisan bawah lebih gelap
      const ao = (1 - ar + ar * smoothstep(-0.7, 0.5, sa)) * (0.72 + 0.28 * smoothstep(0.0, 0.25, t)) * depthAO;
      b.ao.push(ao);
    }
  }
  // ujung: satu titik penutup
  const tipP = P[M - 1].clone().addScaledVector(T, hw * 0.25);
  b.pos.push(tipP.x, tipP.y, tipP.z);
  b.nor.push(N.x, N.y, N.z); b.sn.push(SN.x, SN.y, SN.z); b.tan.push(T.x, T.y, T.z); b.hair.push(1, rnd, 0); b.ao.push(depthAO * 0.9);
  const tipI = base + M * RING;
  for (let i = 0; i < M - 1; i++) {
    for (let j = 0; j < RING; j++) {
      const a = base + i * RING + j, b2 = base + i * RING + (j + 1) % RING;
      const c2 = a + RING, d2 = b2 + RING;
      b.idx.push(a, c2, b2, b2, c2, d2);
    }
  }
  for (let j = 0; j < RING; j++) b.idx.push(base + (M - 1) * RING + j, tipI, base + (M - 1) * RING + (j + 1) % RING);
}

// ------------------------------------------------------------------
//  Topi: kulit tipis di atas kulit kepala (area tumbuh rambut)
// ------------------------------------------------------------------
function addCap(builders, off, rnd, minY = -Infinity) {
  const LAT = 96, LON = 288;   // v16b: grid lebih rapat -> tepi garis rambut tidak bergerigi
  const verts = [];             // per titik grid: {p, n, d, ok}
  const p = new THREE.Vector3(), n = new THREE.Vector3(), T = new THREE.Vector3();
  // tinggi garis rambut (sedikit di atasnya) per azimut, dicari dengan bisection
  const edgeY = (th) => {
    let lo = -0.95, hi = 0.999;
    const d = new THREE.Vector3();
    for (let k = 0; k < 20; k++) {
      const y = (lo + hi) / 2, rad = Math.sqrt(1 - y * y);
      d.set(rad * Math.sin(th), y, rad * Math.cos(th));
      if (y > hairlineThreshold(d) + 0.04) hi = y; else lo = y;
    }
    return hi;
  };
  for (let i = 0; i <= LAT; i++) {
    const phi = (i / LAT) * Math.PI;
    for (let j = 0; j < LON; j++) {
      const th = (j / LON) * Math.PI * 2;
      const d = new THREE.Vector3(Math.sin(phi) * Math.sin(th), Math.cos(phi), Math.sin(phi) * Math.cos(th));
      const ok = d.y > hairlineThreshold(d) + 0.04;
      // titik di luar area rambut "ditarik" tepat ke garis rambut -> tepi topi halus, tidak bergerigi
      if (!ok) { const y = edgeY(th), rad = Math.sqrt(1 - y * y); d.set(rad * Math.sin(th), y, rad * Math.cos(th)); }
      headSurface(d, p);
      ellipsoidNormal(p, HAIR_COLLIDER.c, HAIR_COLLIDER.r, n);
      verts.push({ p: p.clone().addScaledVector(n, off), n: n.clone(), d, ok, uv: j / LON });
    }
  }
  const map = new Map();          // (bagian, indeks grid) -> indeks vertex di builder bagian
  const vid = (part, k) => {
    const key = part + ':' + k;
    if (map.has(key)) return map.get(key);
    const b = builders[part], v = verts[k], i = b.pos.length / 3;
    b.pos.push(v.p.x, v.p.y, v.p.z);
    b.nor.push(v.n.x, v.n.y, v.n.z);
    b.sn.push(v.n.x, v.n.y, v.n.z);
    // arah sisir pada topi: ke bawah-belakang mengikuti kepala
    T.set(0, -1, -0.6).addScaledVector(v.n, -new THREE.Vector3(0, -1, -0.6).dot(v.n));
    if (T.lengthSq() < 1e-6) T.set(0, 0, -1);
    T.normalize();
    b.tan.push(T.x, T.y, T.z);
    b.hair.push(0.03, rnd, v.uv * 6);
    b.ao.push(0.93);   // v16b: topi tidak lebih gelap dari rambut di atasnya
    map.set(key, i);
    return i;
  };
  const at = (i, j) => i * LON + (j % LON);
  const cd = new THREE.Vector3();
  for (let i = 0; i < LAT; i++) {
    for (let j = 0; j < LON; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (!q.some(k => verts[k].ok)) continue; if (q.some(k => verts[k].p.y < minY)) continue;          // minimal satu sudut di area rambut
      cd.set(0, 0, 0); q.forEach(k => cd.add(verts[k].d)); cd.normalize();
      const part = partOfRoot(cd);
      const [a, b2, c, d] = q.map(k => vid(part, k));
      builders[part].idx.push(a, b2, c, a, c, d);
    }
  }
}

// ------------------------------------------------------------------
//  Penghalusan arah sisir antar-gumpalan
// ------------------------------------------------------------------
// Kilau Kajiya-Kay bergantung pada arah helai (tangent). Kalau tiap gumpalan memakai arahnya
// sendiri, pita kilau "patah" di setiap tepi gumpalan dan rambut tampak bertambal-tambal.
// Di sini arah setiap titik dirata-rata dengan titik lain dalam radius R (spatial hash),
// sehingga kilau mengalir mulus seperti pada satu permukaan rambut yang disisir rapi.
function smoothTangents(builders, R) {
  const all = [];
  for (const b of builders) for (let i = 0; i < b.pos.length / 3; i++) all.push([b, i]);
  const key = (x, y, z) => `${Math.floor(x / R)},${Math.floor(y / R)},${Math.floor(z / R)}`;
  const grid = new Map();
  for (const [b, i] of all) {
    const k = key(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([b, i]);
  }
  const out = new Map(all.length ? builders.map(b => [b, new Float32Array(b.tan.length)]) : []);
  for (const [b, i] of all) {
    const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2];
    const cx = Math.floor(x / R), cy = Math.floor(y / R), cz = Math.floor(z / R);
    let tx = 0, ty = 0, tz = 0;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let e = -1; e <= 1; e++) {
      const cell = grid.get(`${cx + a},${cy + c},${cz + e}`);
      if (!cell) continue;
      for (const [b2, j] of cell) {
        const dx = b2.pos[j * 3] - x, dy = b2.pos[j * 3 + 1] - y, dz = b2.pos[j * 3 + 2] - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > R * R) continue;
        const w = 1 - d2 / (R * R);
        tx += b2.tan[j * 3] * w; ty += b2.tan[j * 3 + 1] * w; tz += b2.tan[j * 3 + 2] * w;
      }
    }
    const l = Math.hypot(tx, ty, tz) || 1;
    const o = out.get(b);
    o[i * 3] = tx / l; o[i * 3 + 1] = ty / l; o[i * 3 + 2] = tz / l;
  }
  for (const b of builders) b.tan = Array.from(out.get(b));
}

// ------------------------------------------------------------------
//  Gaya lengkap -> { parts: [{ id, geometry }] }
// ------------------------------------------------------------------
// record (opsional): bila diberikan, semua spesifikasi gumpalan + topi dicatat ke sana
// (dipakai tools/export-guides.mjs untuk dikirim ke Blender, lihat blender/build_hair.py).
export function generateHairMesh(styleId, record = null) {
  const S = STYLE_DEFS[styleId], D = MESH_DEFS[styleId];
  const r = rng(4321 + styleId.length * 131);
  const builders = Object.fromEntries(HAIR_PARTS.map(p => [p.id, makeBuilder()]));
  addCap(builders, D.cap, 0.5, D.capMinY ?? -Infinity);   // v16d: topi tidak turun melewati ujung rambut (bob)
  if (record) {
    record.cap = Object.fromEntries(Object.entries(builders).filter(([, b]) => b.idx.length)
      .map(([id, b]) => [id, { pos: b.pos.slice(), nor: b.nor.slice(), sn: b.sn.slice(), tan: b.tan.slice(), hair: b.hair.slice(), ao: b.ao.slice(), idx: b.idx.slice() }]));
    record.clumps = [];
  }
  // satu gumpalan: dicatat (bila record) lalu dibangun di JS (jalur cadangan ?gen)
  const clump = (part, P, ts, spread, hw, ht, tipStart, rnd, depthAO, rootLen, nb, o = {}) => {
    if (record) record.clumps.push({ part, P: P.map(v => [v.x, v.y, v.z]), ts, spread, hw, ht, tipStart, rnd, depthAO, rootLen, nb, ...o });
    addClump(builders[part], P, ts, spread, hw, ht, tipStart, rnd, depthAO, rootLen, nb, o);
  };

  const roots = evenRoots(D.n, r);
  const spacing = Math.sqrt(0.052 / roots.length);
  const M = Math.max(6, Math.round(S.pts * 0.8));          // jumlah cincin per gumpalan
  const clumps = [];
  let ci = 0;
  for (const root of roots) {
    const gRaw = growGuide(S, root, r);
    const g = resample(gRaw.pts, gRaw.spread, gRaw.tailFrom ? Math.max(M, 26) : M, gRaw.tailFrom);
    if (g.length < (S.minLen ?? 0.004)) continue;     // buang gumpalan yang terlalu pendek (jadi serpihan)
    smoothCurve(g.pts, S.smooth ?? 3);
    if (S.wave) applyWave(g.pts, S.wave, S.wave.coherent ? coherentPhase(root.d, r) : r() * 6.28, g.length, S.wave.start ?? 0.12);
    if (S.curlIn || S.curlOut) applyEndCurl(g.pts, S.curlIn || -S.curlOut);
    if (S.tail && S.tail.wave) applyWave(g.pts, { amp: S.tail.wave, freq: 22 }, r() * 6.28, g.length, 0.55);
    if (S.tail && S.tail.curl) applyTailCurl(g.pts, g.tail, gRaw.gi === 1 ? -1 : 1, S.tail.curl);
    // gaya dengan faceFree (pixie): poni boleh menjuntai di dahi sampai ujungnya
    for (let i = 1; i < g.pts.length; i++) collideHair(g.pts[i], 0.0035, { allowFace: gRaw.allowFace && (S.faceFree || i / g.pts.length < 0.6) });
    const ts = g.pts.map((_, i) => i / (g.pts.length - 1));
    const rootPart = partOfRoot(root.d);
    // lebar sedikit acak; gumpalan di lapisan bawah (offset kecil) dibuat lebih gelap
    const isBang = !!D.bangW && partOfRoot(root.d) === 'depan' && root.d.z > 0.5;
    // jalur belahan tengah bagian belakang (kuncir dua): gumpalan dari dua sisi saling bersilang, jadi dilewati;
    // topi + helai halus menutupinya sehingga belahan tampak sebagai satu garis bersih
    if (D.skipCenter && Math.abs(root.d.x) < D.skipCenter && root.d.z < 0.15) continue;
    // area pusaran di puncak kiri: gumpalan lebar dilewati, cukup tertutup helai halus + topi (tidak bertumpuk)
    if (D.skipCrown && root.d.x > 0.2 && root.d.y > 0.65 && root.d.z < 0.35) continue;
    // poni tipis: sebagian gumpalan dilewati (hash deterministik) sehingga ada celah antar-helai
    if (isBang && D.bangKeep != null && ((++ci * 0.6180339887) % 1) > D.bangKeep) continue;
    const hw = spacing * D.w * (0.85 + 0.3 * r()) * (isBang ? D.bangW : 1);
    const aoMin = D.aoMin ?? 1.0;   // v16: tanpa perbedaan gelap-terang antar lapisan
    const depthAO = aoMin + (1 - aoMin) * Math.min(1, gRaw.off / (S.volume + 0.0025));
    clumps.push({ g, ts, rootPart, hw, depthAO, rnd: r(), isBang });
  }
  for (const c of clumps) {
    const { g, ts, rootPart, hw, depthAO, rnd, isBang } = c;
    const sp = g.spread.map(s => Math.max(0.3, s));
    const tailI = g.tail.indexOf(true);
    if (tailI > 0) {
      // ponytail: potong di titik ikatan -> bagian kepala + bagian 'ekor' (berbagi satu titik)
      const head = g.pts.slice(0, tailI + 1), tail = g.pts.slice(tailI);
      // bagian kepala: pipih & lebar, menempel kulit kepala menuju ikatan
      clump(rootPart, head, ts.slice(0, tailI + 1).map(t => t * 0.3), sp.slice(0, tailI + 1).map(s => Math.max(0.55, s)), hw, hw * D.headTh, 0.99, rnd, depthAO, 0.05, 0.8);
      const tt = tail.map((_, i) => i / (tail.length - 1));
      clump('ekor', tail, tt, tt.map(t => 0.55 + 0.45 * smoothstep(0, 0.4, t)), hw * 0.9 * (D.tailW ?? 1), hw * 0.9 * (D.tailW ?? 1) * D.th, D.tip, rnd, depthAO, 0.1, D.nb ?? 0.7);
    } else {
      const bt = isBang && D.bangTip;
      clump(rootPart, g.pts, ts, sp, hw, hw * D.th, bt ? 0.1 : D.tip, rnd, depthAO, D.rootLen ?? 0.18, D.nb ?? 0.7,
        { tipSharp: bt ? bt.sharp : D.tipSharp, tp: bt ? bt.pow : D.tipPow, ar: D.ar, flatN: D.flatN });
    }
  }

  // ---- helai poni halus (wisps): tipis, runcing, menyebar seperti kipas, di lapisan paling luar ----
  // Memakai generator yang sama (growGuide) dengan arah poni diberi sudut acak. Celah di antara
  // helai memperlihatkan dahi, sehingga poni tidak terlihat seperti satu gumpalan.
  if (D.wisps) {
    const W = D.wisps, rw = rng(9001);
    const UPV = new THREE.Vector3(0, 1, 0);
    const S2 = {
      ...S,
      length: (d, rr) => W.len[0] + rr() * (W.len[1] - W.len[0]),
      flow: () => new THREE.Vector3(-0.9, -0.3 - rw() * 0.35, 0.5).applyAxisAngle(UPV, (rw() - 0.5) * W.fan),
      stop: (p, d, rn) => d.z > 0.35 && p.y < W.stopY[0] + (W.stopY[1] - W.stopY[0]) * rn,
    };
    const wr = scalpRoots(W.n, d => d.z > 0.45 && d.y < hairlineThreshold(d) + 0.3, rw);
    for (const root of wr) {
      root.layer = 1.0 + 0.25 * rw();                // lapisan luar, di atas gumpalan poni
      const gRaw = growGuide(S2, root, rw);
      const g = resample(gRaw.pts, gRaw.spread, 9, -1);
      if (g.length < 0.012) continue;
      smoothCurve(g.pts, 4);
      for (let i = 1; i < g.pts.length; i++) collideHair(g.pts[i], 0.0035, { allowFace: true });
      const ts = g.pts.map((_, i) => i / (g.pts.length - 1));
      const hw = W.width[0] + (W.width[1] - W.width[0]) * rw();
      clump(partOfRoot(root.d), g.pts, ts, ts.map(() => 1), hw, hw * 0.55, 0.1, rw(), 1.0, 0.12, 1.0, { tipSharp: 0.97, tp: 0.9, ar: D.ar });
    }
  }

  // ---- helai halus satu-satu (strands): menutupi tepi gumpalan sehingga permukaan terlihat seperti
  // rambut sungguhan, bukan susunan genting. Berlaku untuk semua gaya (pixie memakai panjang sendiri,
  // gaya lain memakai panjang & arah gayanya + sedikit acak) ----
  if (D.strands) {
    const T = D.strands, rs = rng(4242);
    const S3 = {
      ...S,
      ...(T.len ? { length: (d, rr) => T.len[0] + rr() * (T.len[1] - T.len[0]) } : {}),
      flow: (d, side, bang) => S.flow
        ? S.flow(d, side, bang).add(new THREE.Vector3((rs() - 0.5), (rs() - 0.5), (rs() - 0.5)).multiplyScalar(T.jitter)).normalize()
        : new THREE.Vector3(0, -1, 0),
    };
    const sr = scalpRoots(T.n, d => d.y > (T.minY ?? -0.25), rs);
    const Ms = T.pts ?? 9;
    for (const root of sr) {
      root.layer = 1.3 + 0.4 * rs();   // v16: helai berada di atas permukaan gumpalan (gumpalan sekarang rata)
      const gRaw = growGuide(S3, root, rs);
      const g = resample(gRaw.pts, gRaw.spread, gRaw.tailFrom ? Math.max(Ms, 20) : Ms, gRaw.tailFrom);
      if (g.length < 0.02) continue;
      smoothCurve(g.pts, 5);
      if (S.wave && S.wave.spiral) applyWave(g.pts, { ...S.wave, amp: S.wave.amp * 0.8 }, S.wave.coherent ? coherentPhase(root.d, rs) : rs() * 6.28, g.length, S.wave.start ?? 0.12);
      if (S.tail && S.tail.wave) applyWave(g.pts, { amp: S.tail.wave, freq: 22 }, rs() * 6.28, g.length, 0.55);
      if (S.tail && S.tail.curl) applyTailCurl(g.pts, g.tail, gRaw.gi === 1 ? -1 : 1, S.tail.curl);
      for (let i = 1; i < g.pts.length; i++) collideHair(g.pts[i], 0.0035, { allowFace: gRaw.allowFace });
      const hw = T.width[0] + (T.width[1] - T.width[0]) * rs();
      const part = partOfRoot(root.d);
      const opt = { tipSharp: 0.97, tp: 0.9, ar: 0.04, flatN: true };
      const tailI = g.tail.indexOf(true);
      const seg = (pts, partName) => {
        const ts = pts.map((_, i) => i / (pts.length - 1));
        clump(partName, pts, ts, ts.map(() => 1), hw, hw * 0.6, 0.15, rs(), 1.0, 0.12, 1.0, opt);
      };
      if (tailI > 0) { seg(g.pts.slice(0, tailI + 1), part); seg(g.pts.slice(tailI), 'ekor'); }
      else seg(g.pts, part);
    }
  }
  smoothTangents(Object.values(builders), 0.012);
  const parts = HAIR_PARTS
    .filter(p => builders[p.id].idx.length)
    .map(p => ({ id: p.id, geometry: finish(builders[p.id]) }));
  return { parts };
}
