"""Blender background script. Export one meridian per turned part, in mm.
Run from the repo root with blender -b --factory-startup -P tools/cockpit-fittings.py.
Pass -- path.blend to keep the full-size inspection meshes.
"""
import json
import math
import sys
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
profiles = {}


def turn(name, section):
    rings = 32
    verts, faces = [], []
    for i in range(rings):
        angle = math.tau * i / rings
        for radius, height in section:
            verts.append((radius * math.cos(angle), radius * math.sin(angle), height))
    stride = len(section)
    for i in range(rings):
        for k in range(stride - 1):
            a = i * stride + k
            b = (i + 1) % rings * stride + k
            faces.append((a, b, b + 1, a + 1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location.x = len(profiles) * .065
    obj.scale = (.001,) * 3
    for poly in mesh.polygons:
        poly.use_smooth = True
    profiles[name] = [[r, h, round(mesh.vertices[i].normal.x, 5), round(mesh.vertices[i].normal.z, 5)]
                      for i, (r, h) in enumerate(section)]


# Open ends bury into the leather or shaft. The groove takes a dark gasket.
turn('fairlead', [(43, -6), (43, 4), (40, 8), (35, 8), (32, 11), (27, 15), (16, 15), (12, 11), (12, 0)])
turn('socket', [(8, 302), (13, 304), (15, 308), (15, 316), (13, 318),
                (13, 321), (15, 323), (16, 352), (20, 361), (20, 373), (12, 381)])
turn('band', [(16, -9), (21, -8), (22, -5), (22, 5), (21, 8), (16, 9)])
turn('grip', [(14, -42), (21, -40), (22, -36), (19, -32), (18, -22),
              (20, 15), (20, 28), (22, 32), (22, 37), (19, 43), (12, 44), (1, 44)])
turn('bat', [(9, 65), (14, 68), (16, 72), (16, 78), (14, 81),
             (15, 84), (18, 99), (17, 105), (13, 110), (7, 112), (1, 112)])
out = Path('v2/render/cockpit/fittings.json').resolve()
out.write_text(json.dumps(profiles) + '\n', encoding='utf-8')
if '--' in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--') + 1])
