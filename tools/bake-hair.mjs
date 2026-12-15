// Bake rambut: baca .glb hasil BLENDER (blender/out/<gaya>.glb), lalu simpan sebagai glTF
// biner terkuantisasi + terkompresi Meshopt ke assets/hair/<gaya>.glb (dipakai aplikasi).
//
//   python3 blender/build_hair.py     (membuat blender/hair.blend)
//   python3 blender/export_glb.py     (Blender -> blender/out/*.glb)
//   npm install                       (sekali)
//   npm run bake                      -> assets/hair/<gaya>.glb + tools/bake-report.json
//   (atau `npm run hair` untuk seluruh rangkaian)
//
// Kuantisasi manual (KHR_mesh_quantization):
//   POSITION      int16 ter-normalisasi, posisi / POS_SCALE  (skala seragam di node)
//   NORMAL        int8  ter-normalisasi
//   _HAIRTANGENT  int8  ter-normalisasi (arah sisir, untuk kilau Kajiya-Kay)
//   _SHELLNORMAL  int8  ter-normalisasi (normal permukaan rambut keseluruhan, untuk kilau)
//   _HAIR         uint16 ter-normalisasi: (t akar->ujung, acak per gumpalan, posisi melingkar)
//   _AO           uint8 ter-normalisasi (bayangan ambien)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { generateHairMesh } from '../src/hair/hairMesh.js';

export const POS_SCALE = 0.6;      // semua titik rambut berada dalam ±0,6 m dari pusat kepala

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, '..', 'assets', 'hair');
const srcDir = path.join(here, '..', 'blender', 'out');
fs.mkdirSync(outDir, { recursive: true });
const STYLES = ['curly', 'bob', 'layer', 'straight', 'ponytail'];
// Gaya yang dibuat langsung oleh generator JS (src/hair/hairMesh.js), tanpa Blender:
//   node tools/bake-hair.mjs curly
// Gaya lain tetap dibaca dari blender/out/<gaya>.glb. Nama gaya di argumen = hanya bake gaya itu.
const FROM_JS = new Set(['curly']);
const ONLY = process.argv.slice(2);

const q = (v, max) => Math.max(-max, Math.min(max, Math.round(v * max)));

// Satu file .glb per gaya, berisi beberapa mesh: satu mesh per BAGIAN rambut
// (depan, atas, kiri, kanan, belakang, ekor). Nama node: hair_<gaya>_<bagian>.
function toDocument(id, data, { quantized }) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  if (quantized) doc.createExtension(KHRMeshQuantization).setRequired(true);
  for (const part of data.parts) {
    const node = partNode(doc, buffer, `${id}_${part.id}`, part.geometry, quantized);
    node.setExtras({ style: id, part: part.id, posScale: quantized ? POS_SCALE : 1 });
    scene.addChild(node);
  }
  return doc;
}

function partNode(doc, buffer, name, g, quantized) {
  const n = g.attributes.position.count;
  const attr = (nm, array, type) => doc.createAccessor(nm).setArray(array).setType(type).setBuffer(buffer);
  const P = g.attributes.position.array, N = g.attributes.normal.array, T = g.attributes.aTangent.array;
  const S = g.attributes.aHair.array, A = g.attributes.aAO.array, SN = g.attributes.aShellN.array;
  const prim = doc.createPrimitive();
  if (quantized) {
    const pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), tan = new Int8Array(n * 3), sn = new Int8Array(n * 3);
    const st = new Uint16Array(n * 3), ao = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = q(P[i * 3 + k] / POS_SCALE, 32767);
        nor[i * 3 + k] = q(N[i * 3 + k], 127);
        tan[i * 3 + k] = q(T[i * 3 + k], 127);
        sn[i * 3 + k] = q(SN[i * 3 + k], 127);
      }
      for (let k = 0; k < 3; k++) st[i * 3 + k] = Math.round(Math.min(1, Math.max(0, S[i * 3 + k])) * 65535);
      ao[i] = Math.round(Math.min(1, A[i]) * 255);
    }
    prim.setAttribute('POSITION', attr('pos', pos, 'VEC3').setNormalized(true))
      .setAttribute('NORMAL', attr('nor', nor, 'VEC3').setNormalized(true))
      .setAttribute('_HAIRTANGENT', attr('tan', tan, 'VEC3').setNormalized(true))
      .setAttribute('_SHELLNORMAL', attr('sn', sn, 'VEC3').setNormalized(true))
      .setAttribute('_HAIR', attr('st', st, 'VEC3').setNormalized(true))
      .setAttribute('_AO', attr('ao', ao, 'SCALAR').setNormalized(true));
  } else {
    prim.setAttribute('POSITION', attr('pos', new Float32Array(P), 'VEC3'))
      .setAttribute('NORMAL', attr('nor', new Float32Array(N), 'VEC3'))
      .setAttribute('_HAIRTANGENT', attr('tan', new Float32Array(T), 'VEC3'))
      .setAttribute('_SHELLNORMAL', attr('sn', new Float32Array(SN), 'VEC3'))
      .setAttribute('_HAIR', attr('st', new Float32Array(S), 'VEC3'))
      .setAttribute('_AO', attr('ao', new Float32Array(A), 'SCALAR'));
  }
  const idx = g.index.array;
  prim.setIndices(attr('idx', n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 'SCALAR'));
  const node = doc.createNode('hair_' + name).setMesh(doc.createMesh('hair_' + name).addPrimitive(prim));
  if (quantized) node.setScale([POS_SCALE, POS_SCALE, POS_SCALE]);
  return node;
}

// Baca .glb dari Blender -> { parts: [{ id, geometry }] } dengan bentuk yang dipakai toDocument()
const arr = (a) => ({ array: a.getArray(), count: a.getCount() });
function readBlenderGlb(buf, io) {
  return io.readBinary(buf).then((doc) => {
    const parts = [];
    for (const node of doc.getRoot().listNodes()) {
      const prim = node.getMesh().listPrimitives()[0];
      const ex = node.getExtras();
      const a = (n) => prim.getAttribute(n);
      parts.push({
        id: ex.part,
        geometry: {
          attributes: {
            position: arr(a('POSITION')), normal: arr(a('NORMAL')),
            aTangent: arr(a('_HAIRTANGENT')), aShellN: arr(a('_SHELLNORMAL')),
            aHair: arr(a('_HAIR')), aAO: arr(a('_AO')),
          },
          index: { array: prim.getIndices().getArray(), count: prim.getIndices().getCount() },
        },
      });
    }
    return { parts };
  });
}

const vcount = (d) => d.parts.reduce((s, p) => s + p.geometry.attributes.position.count, 0);

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const gz = (b) => zlib.gzipSync(b, { level: 9 }).length;
const kb = (b) => +(b / 1024).toFixed(1);
const report = [];

const reportPath = path.join(here, 'bake-report.json');
const oldReport = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : [];

for (const id of STYLES) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  const src = path.join(srcDir, id + '.glb');
  let data, srcBuf = null;
  if (FROM_JS.has(id)) {
    data = generateHairMesh(id);                 // dibangun langsung oleh generator JS
  } else {
    if (!fs.existsSync(src)) { console.warn('lewati', id, '(jalankan blender/export_glb.py dulu)'); continue; }
    srcBuf = fs.readFileSync(src);
    data = await readBlenderGlb(srcBuf, io);
  }

  // kuantisasi + Meshopt (DIPAKAI aplikasi)
  const qDoc = toDocument(id, data, { quantized: true });
  await qDoc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
  qDoc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const meshopt = await io.writeBinary(qDoc);
  fs.writeFileSync(path.join(outDir, id + '.glb'), meshopt);

  const row = {
    gaya: id,
    sumber: srcBuf ? 'Blender ' + path.relative(path.join(here, '..'), src).replaceAll('\\', '/') : 'generator JS src/hair/hairMesh.js',
    vertex: vcount(data),
    bagian: Object.fromEntries(data.parts.map(p => [p.id, p.geometry.attributes.position.count])),
    segitiga: data.parts.reduce((s, p) => s + p.geometry.index.count / 3, 0),
    kbDariBlender: srcBuf ? kb(srcBuf.byteLength) : null,
    kbMeshopt: kb(meshopt.byteLength), kbMeshoptGzip: kb(gz(meshopt)),
  };
  report.push(row);
  console.log(row);
}
// gabungkan dengan laporan lama (gaya yang tidak di-bake sekarang tetap tercatat)
const merged = STYLES.map(id => report.find(r => r.gaya === id) || oldReport.find(r => r.gaya === id)).filter(Boolean);
fs.writeFileSync(reportPath, JSON.stringify(merged, null, 2));
