"""Ekspor rambut dari blender/hair.blend ke blender/out/<gaya>.glb memakai exporter glTF Blender.

    python3 blender/export_glb.py            # semua gaya
    python3 blender/export_glb.py bob        # satu gaya
    blender -b blender/hair.blend -P blender/export_glb.py     # bila memakai aplikasi Blender

Setelah ini jalankan `npm run bake` (tools/bake-hair.mjs): file Blender dikuantisasi dan
dikompres Meshopt menjadi assets/hair/<gaya>.glb yang dimuat aplikasi.

Yang diekspor: hanya objek di collection HAIR_<gaya> (acuan kepala/badan tidak ikut).
Atribut titik _HAIRTANGENT, _SHELLNORMAL, _HAIR, _AO ikut sebagai atribut glTF kustom.
Properti objek 'style' dan 'part' ikut sebagai extras (dibaca hairManager.js).
Jadi setelah memahat/memindah titik di Blender, atribut di titik itu tetap terbawa.
"""
import os
import sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
STYLES = ['curly', 'bob', 'layer', 'straight', 'ponytail']


def export_style(style):
    coll = bpy.data.collections.get('HAIR_' + style)
    if coll is None:
        print('lewati (collection tidak ada):', style)
        return
    bpy.ops.object.select_all(action='DESELECT') if bpy.context.object else None
    for o in bpy.context.scene.objects:
        o.select_set(False)
    objs = [o for o in coll.objects if o.type == 'MESH']
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    out = os.path.join(HERE, 'out')
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, style + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_yup=True, export_apply=False,
        export_normals=True, export_tangents=False, export_texcoords=False,
        export_attributes=True, export_extras=True,
        export_materials='NONE', export_vertex_color='NONE',
        export_cameras=False, export_lights=False, export_animations=False, export_skins=False,
        export_draco_mesh_compression_enable=False)
    print(f'{style}: {len(objs)} mesh -> {path} ({os.path.getsize(path)/1024:.0f} KB)')


def main(argv):
    if not any(c.name.startswith('HAIR_') for c in bpy.data.collections):
        bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'hair.blend'))
    for s in [a for a in argv if a in STYLES] or STYLES:
        export_style(s)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
