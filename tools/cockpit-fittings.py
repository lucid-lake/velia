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
turn('blade', [(14, 40), (16, 60), (15, 74), (12, 103), (10, 148), (9, 200),
               (8, 250), (8, 300), (10, 338), (14, 359), (13, 380)])
turn('band', [(19, -8), (29, -6), (31, -4), (31, 4), (29, 6), (19, 8)])
turn('ferrule', [(18, -5), (25, -4), (27, -2), (27, 2), (25, 4), (18, 5)])
turn('grip', [(14, -42), (21, -40), (22, -36), (19, -32), (18, -22),
              (20, 15), (20, 28), (22, 32), (22, 37), (19, 43), (12, 44), (1, 44)])
turn('bat', [(9, 65), (14, 68), (16, 72), (16, 78), (14, 81),
             (15, 84), (18, 99), (17, 105), (13, 110), (7, 112), (1, 112)])
# The throttle's palm rest runs athwartships. Turn the end ferrules outward
# on both ends, with the shoulders tucked under the rubber.
turn('palm', [(15, -66), (29, -64), (34, -59), (35, -54), (33, -39),
              (36, -15), (37, 0), (36, 15), (33, 39), (35, 54),
              (34, 59), (29, 64), (15, 66)])
turn('cap', [(20, 58), (31, 62), (32, 65), (31, 69), (26, 71), (23, 70),
             (20, 70), (16, 72), (1, 73)])
turn('throttle', [(17, 98), (18, 120), (16, 126), (12, 130), (10, 210),
                  (12, 279), (15, 303), (22, 313), (24, 318), (21, 338)])
turn('boot', [(22, 70), (22, 96), (20, 100), (21, 104), (20, 109), (15, 112)])
out = Path('v2/render/cockpit/fittings.json').resolve()
out.write_text(json.dumps(profiles) + '\n', encoding='utf-8')
if '--' in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--') + 1])
