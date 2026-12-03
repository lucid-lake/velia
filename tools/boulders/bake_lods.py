# Bake the granite boulders' LODs from Poly Haven's CC0 scans (Namaqualand boulders 02-06, glTF 1k) in headless Blender:
# join the scan, scale it to a unit horizontal radius with its origin at the base's centre, decimate it to three triangle budgets,
# and write positions, smooth normals, UVs and triangle indices per LOD as JSON for tools/boulders/pack.mjs.
#   Blender -b --python tools/boulders/bake_lods.py -- <scan dir> <out dir>
import bpy, sys, os, json, glob, bmesh
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
BUDGETS = (2400, 600, 160)
os.makedirs(OUT, exist_ok=True)
for d in sorted(glob.glob(os.path.join(SRC, 'namaqualand_boulder_0*'))):
    name = os.path.basename(d)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glob.glob(os.path.join(d, '*.gltf'))[0])
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Blender is z-up; the game is y-up: x stays, game y = blender z, game z = -blender y
    vs = [v.co for v in ob.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2
    r = max(mx.x - mn.x, mx.y - mn.y) / 2
    for v in ob.data.vertices: v.co = Vector(((v.co.x - cx) / r, (v.co.y - cy) / r, (v.co.z - mn.z) / r))
    tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    lods = []
    for budget in BUDGETS:
        dup = ob.copy(); dup.data = ob.data.copy(); bpy.context.collection.objects.link(dup)
        m = dup.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, budget / tris0)
        bpy.context.view_layer.objects.active = dup
        bpy.ops.object.modifier_apply(modifier='d')
        me = dup.data; me.calc_loop_triangles()
        for p in me.polygons: p.use_smooth = True
        uvl = me.uv_layers.active.data
        key = {}; pos = []; nrm = []; uv = []; idx = []
        for t in me.loop_triangles:
            for li in t.loops:
                vi = me.loops[li].vertex_index; u = tuple(round(c, 5) for c in uvl[li].uv); k = (vi, u)
                if k not in key:
                    key[k] = len(pos) // 3; co = me.vertices[vi].co; n = me.vertices[vi].normal
                    pos += [round(co.x, 5), round(co.z, 5), round(-co.y, 5)]; nrm += [round(n.x, 4), round(n.z, 4), round(-n.y, 4)]; uv += [u[0], 1 - u[1]]
                idx.append(key[k])
        lods.append({ 'tris': len(idx) // 3, 'pos': pos, 'nrm': nrm, 'uv': uv, 'idx': idx })
    height = (mx.z - mn.z) / r
    json.dump({ 'name': name, 'height': round(height, 4), 'source_tris': tris0, 'lods': lods }, open(os.path.join(OUT, name + '.json'), 'w'))
    print(name, 'height', round(height, 3), 'tris', tris0, [l['tris'] for l in lods])
