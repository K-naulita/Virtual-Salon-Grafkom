"""Bangun rambut di BLENDER dan simpan sebagai blender/hair.blend.

Dijalankan dengan salah satu cara (hasilnya sama):
    pip install bpy numpy scipy      # Blender sebagai modul Python, sekali saja
    python3 blender/build_hair.py

    blender -b -P blender/build_hair.py        # bila Blender (aplikasi) sudah terpasang

Masukan : blender/guides/<gaya>.json   (dibuat oleh `npm run guides`)
Keluaran: blender/hair.blend           (5 collection: HAIR_curly, HAIR_bob, ... + REFERENSI)

Isi tiap collection = satu OBJEK MESH per bagian rambut (depan, atas, kiri, kanan, belakang,
ekor), bernama hair_<gaya>_<bagian>. Setiap mesh membawa atribut titik (lihat Spreadsheet
editor di Blender) yang dibaca shader rambut di Three.js:
    _HAIRTANGENT   arah helai (untuk kilau Kajiya-Kay)         vektor, koordinat glTF (Y atas)
    _SHELLNORMAL   normal permukaan rambut secara keseluruhan  vektor, koordinat glTF
    _HAIR          (t akar->ujung, acak per gumpalan, posisi melingkar)
    _AO            bayangan ambien
Normal tampilan disimpan sebagai custom normal. Posisi memakai koordinat Blender (Z atas,
wajah menghadap -Y = tampak "depan" di Numpad 1); exporter glTF memutarnya ke Y atas.

Bagian "gumpalan" di sini adalah port dari addClump() di src/hair/hairMesh.js: tabung
pipih berpenampang lensa yang meruncing di ujung. Ubah RING / lebar / runcing di bawah
lalu jalankan ulang untuk memodelkan ulang semua gaya.
"""
import json
import math
import os
import sys

import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
STYLES = ['curly', 'bob', 'layer', 'straight', 'ponytail']
PARTS = ['depan', 'atas', 'kiri', 'kanan', 'belakang', 'ekor']
RING = 8                      # jumlah titik pada penampang gumpalan
TANGENT_SMOOTH_R = 0.012      # radius perataan arah sisir antar-gumpalan (m)

# Elipsoid kepala (tumbukan) dan badan, sama dengan src/shapes.js. Satuan meter, koordinat glTF.
HEAD_C = np.array([0, 0.004, -0.008]); HEAD_R = np.array([0.0835, 0.1115, 0.1035])
BODY_C = np.array([0, -0.45, -0.005]); BODY_R = np.array([0.215, 0.31, 0.128])
NECK_R, NECK_Z = 0.039, -0.014


# ------------------------------------------------------------------ util
def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def ellipsoid_normal(p, c, r):
    return unit((p - c) / (r * r))


def surface_normal(p):
    """Normal permukaan di titik rambut: dari kepala, dan di area bahu dari badan."""
    out = unit(p - HEAD_C)
    kb = smoothstep(-0.08, -0.2, p[1])
    if kb > 0:
        out = unit(out + (ellipsoid_normal(p, BODY_C, BODY_R) - out) * kb)
    return out


def to_blender(a):
    """glTF/Three (x, y, z) -> Blender (x, -z, y). Rotasi murni, urutan sisi segitiga tetap."""
    a = np.asarray(a, dtype=np.float64).reshape(-1, 3)
    return np.stack([a[:, 0], -a[:, 2], a[:, 1]], axis=1)


class Part:
    """Penampung geometri satu bagian rambut."""
    def __init__(self):
        self.pos, self.nor, self.sn, self.tan, self.hair, self.ao, self.idx = [], [], [], [], [], [], []

    @property
    def n(self):
        return len(self.pos)


# ------------------------------------------------------------------ gumpalan
def add_clump(b, P, ts, spread, hw, ht, tip_start, rnd, depth_ao, root_len, nb, tip_sharp=0.9, tp=1.1, ar=None, flat_n=False):
    """Tabung pipih mengikuti kurva pemandu P (port addClump di hairMesh.js).

    tip_sharp: seberapa runcing ujung (0.9 = 10% lebar tengah, 0.97 = nyaris jarum, 0.6 = tumpul)
    tp: kelengkungan runcing; ar: gelap AO sisi bawah penampang (default 0.5 * nb)
    """
    P = np.asarray(P, dtype=np.float64)
    M = len(P)
    base = b.n
    ang = np.arange(RING) / RING * 2 * math.pi
    ca, sa = np.cos(ang), np.sin(ang)
    lens = np.abs(sa) ** 0.8 * np.sign(sa)
    prev_B = np.zeros(3)
    ar = 0.5 * nb if ar is None else ar
    for i in range(M):
        t = ts[i]
        T = unit(P[min(i + 1, M - 1)] - P[max(i - 1, 0)])
        N = surface_normal(P[i])
        SN = N.copy()
        N = unit(N - T * np.dot(N, T))
        B = unit(np.cross(T, N))
        if i > 0 and np.dot(B, prev_B) < 0:      # jaga penampang tidak terpilin
            B, N = -B, -N
        prev_B = B
        root_w = 0.6 + 0.4 * smoothstep(0.0, root_len, t)
        root_h = 0.2 + 0.8 * smoothstep(0.0, root_len * 1.2, t)
        k = smoothstep(tip_start, 1.0, t)
        w = hw * root_w * (1 - tip_sharp * k ** tp) * spread[i]
        h = ht * root_h * (1 - min(0.9, tip_sharp * 0.9) * k ** 0.8) * max(0.55, spread[i])
        c = P[i] + N * (h * 0.55 - 0.0015 * (1 - smoothstep(0.0, root_len, t)))
        q = c + np.outer(ca, B) * w + np.outer(lens, N) * h                     # (RING, 3)
        nE = np.outer(ca, B) / max(w, 1e-5) + np.outer(sa, N) / max(h, 1e-5)
        nE /= np.linalg.norm(nE, axis=1, keepdims=True)
        mix = np.array([nb if flat_n else nb * smoothstep(-0.3, 0.6, s) for s in sa])[:, None]
        nE = nE + (N[None, :] - nE) * mix
        nE /= np.linalg.norm(nE, axis=1, keepdims=True)
        ao = [(1 - ar + ar * smoothstep(-0.7, 0.5, s)) * (0.72 + 0.28 * smoothstep(0.0, 0.25, t)) * depth_ao for s in sa]
        for j in range(RING):
            b.pos.append(q[j]); b.nor.append(nE[j]); b.sn.append(SN); b.tan.append(T)
            b.hair.append((t, rnd, j / RING)); b.ao.append(ao[j])
    # ujung: satu titik penutup
    b.pos.append(P[M - 1] + T * hw * 0.25); b.nor.append(N); b.sn.append(SN); b.tan.append(T)
    b.hair.append((1.0, rnd, 0.0)); b.ao.append(depth_ao * 0.9)
    tip_i = base + M * RING
    for i in range(M - 1):
        for j in range(RING):
            a = base + i * RING + j
            b2 = base + i * RING + (j + 1) % RING
            c2, d2 = a + RING, b2 + RING
            b.idx += [a, c2, b2, b2, c2, d2]
    for j in range(RING):
        b.idx += [base + (M - 1) * RING + j, tip_i, base + (M - 1) * RING + (j + 1) % RING]


def smooth_tangents(parts, R):
    """Rata-ratakan arah sisir antar titik berdekatan supaya kilau mengalir mulus."""
    allpos = np.vstack([np.asarray(p.pos) for p in parts])
    alltan = np.vstack([np.asarray(p.tan) for p in parts])
    tree = cKDTree(allpos)
    out = np.zeros_like(alltan)
    CH = 8000
    for s in range(0, len(allpos), CH):
        sub = cKDTree(allpos[s:s + CH])
        d = sub.sparse_distance_matrix(tree, R, output_type='coo_matrix')
        w = 1.0 - (d.data ** 2) / (R * R)
        # titik dengan jarak 0 tidak tersimpan di matriks sparse -> tambahkan diagonal (bobot 1)
        rows = np.concatenate([d.row, np.arange(len(allpos[s:s + CH]))])
        cols = np.concatenate([d.col, np.arange(s, s + len(allpos[s:s + CH]))])
        wts = np.concatenate([w, np.ones(len(allpos[s:s + CH]))])
        W = coo_matrix((wts, (rows, cols)), shape=(len(allpos[s:s + CH]), len(allpos))).tocsr()
        out[s:s + CH] = W @ alltan
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    o = 0
    for p in parts:
        p.tan = list(out[o:o + p.n]); o += p.n


# ------------------------------------------------------------------ Blender
def make_mesh_object(name, part, style, part_id, coll):
    pos = to_blender(part.pos)
    nor = to_blender(part.nor)
    n = part.n
    tris = np.asarray(part.idx, dtype=np.int64).reshape(-1, 3)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(pos.tolist(), [], tris.tolist())
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.normals_split_custom_set_from_vertices(nor.tolist())

    def attr(nm, typ, arr):
        a = mesh.attributes.new(name=nm, type=typ, domain='POINT')
        a.data.foreach_set('vector' if typ == 'FLOAT_VECTOR' else 'value', np.asarray(arr, dtype=np.float32).ravel())
    attr('_HAIRTANGENT', 'FLOAT_VECTOR', np.asarray(part.tan))
    attr('_SHELLNORMAL', 'FLOAT_VECTOR', np.asarray(part.sn))
    attr('_HAIR', 'FLOAT_VECTOR', np.asarray(part.hair))
    attr('_AO', 'FLOAT', np.asarray(part.ao))
    obj = bpy.data.objects.new(name, mesh)
    obj['style'] = style           # keluar sebagai extras glTF
    obj['part'] = part_id
    coll.objects.link(obj)
    return obj


def add_reference(scene_coll):
    """Kepala, leher, dan badan sebagai acuan visual (tidak diekspor)."""
    ref = bpy.data.collections.new('REFERENSI')
    scene_coll.children.link(ref)
    mat = bpy.data.materials.new('kulit-acuan')
    mat.diffuse_color = (0.86, 0.69, 0.56, 1)
    mat2 = bpy.data.materials.new('jubah-acuan')
    mat2.diffuse_color = (0.12, 0.11, 0.13, 1)

    def ellipsoid(name, c, r, material):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=1.0)
        o = bpy.context.active_object
        o.name = name
        o.scale = (r[0], r[2], r[1])                       # glTF (x,y,z) -> Blender (x, z, y) untuk skala
        o.location = (c[0], -c[2], c[1])
        o.data.materials.append(material)
        for col in o.users_collection:
            col.objects.unlink(o)
        ref.objects.link(o)
        o.display_type = 'SOLID'
        o.lock_location = o.lock_rotation = o.lock_scale = (True, True, True)
        return o
    ellipsoid('ref_kepala', HEAD_C, HEAD_R * 0.985, mat)
    ellipsoid('ref_badan', BODY_C, BODY_R, mat2)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=NECK_R, depth=0.2, location=(0, -NECK_Z, -0.13))
    neck = bpy.context.active_object
    neck.name = 'ref_leher'
    neck.data.materials.append(mat)
    for col in neck.users_collection:
        col.objects.unlink(neck)
    ref.objects.link(neck)
    return ref


def build_style(style, scene_coll):
    with open(os.path.join(HERE, 'guides', style + '.json')) as f:
        spec = json.load(f)
    parts = {pid: Part() for pid in PARTS}
    # 1) topi (kulit tipis di kulit kepala), data siap dari generator
    for pid, c in spec['cap'].items():
        b = parts[pid]
        n = len(c['pos']) // 3
        b.pos = list(np.asarray(c['pos']).reshape(-1, 3)); b.nor = list(np.asarray(c['nor']).reshape(-1, 3))
        b.sn = list(np.asarray(c['sn']).reshape(-1, 3)); b.tan = list(np.asarray(c['tan']).reshape(-1, 3))
        b.hair = list(np.asarray(c['hair']).reshape(-1, 3)); b.ao = list(c['ao']); b.idx = list(c['idx'])
    # 2) gumpalan, satu per kurva pemandu
    for c in spec['clumps']:
        add_clump(parts[c['part']], c['P'], c['ts'], c['spread'], c['hw'], c['ht'],
                  c['tipStart'], c['rnd'], c['depthAO'], c['rootLen'], c['nb'],
                  c.get('tipSharp', 0.9), c.get('tp', 1.1), c.get('ar'), c.get('flatN', False))
    used = [p for pid in PARTS for p in [parts[pid]] if p.idx]
    smooth_tangents(used, TANGENT_SMOOTH_R)
    coll = bpy.data.collections.new('HAIR_' + style)
    scene_coll.children.link(coll)
    stats = {}
    for pid in PARTS:
        if not parts[pid].idx:
            continue
        make_mesh_object(f'hair_{style}_{pid}', parts[pid], style, pid, coll)
        stats[pid] = parts[pid].n
    return stats


def main(argv):
    only = [a for a in argv if a in STYLES] or STYLES
    out = os.path.join(HERE, 'hair.blend')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene_coll = bpy.context.scene.collection
    bpy.context.scene.unit_settings.system = 'METRIC'
    for style in only:
        st = build_style(style, scene_coll)
        print(f'{style}: {sum(st.values())} titik', st)
    add_reference(scene_coll)
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
    print('tersimpan:', out)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
