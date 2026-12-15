// Ekspor spesifikasi rambut (gumpalan + topi) ke JSON untuk Blender.
//
//   npm run guides   ->  blender/guides/<gaya>.json
//
// Generator groom (hair/hairGen.js + hair/hairMesh.js) menumbuhkan kurva pemandu dan
// memutuskan lebar, ujung, dan bagian tiap gumpalan. Di sini hasilnya hanya DICATAT,
// belum dijadikan mesh: mesh dibangun di Blender oleh blender/build_hair.py.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHairMesh } from '../src/hair/hairMesh.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, '..', 'blender', 'guides');
fs.mkdirSync(outDir, { recursive: true });
const r5 = (k, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);   // 6 desimal cukup (mikrometer)

for (const id of ['curly', 'bob', 'layer', 'straight', 'ponytail']) {
  const rec = {};
  generateHairMesh(id, rec);
  fs.writeFileSync(path.join(outDir, id + '.json'), JSON.stringify({ style: id, ...rec }, r5));
  console.log(id, 'gumpalan:', rec.clumps.length, 'bagian topi:', Object.keys(rec.cap).join(','));
}
