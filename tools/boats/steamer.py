"""Build the excursion boat's fittings. Run blender -b -t 2 -P tools/boats/steamer.py
from the repository root. The local mesh uses X across, Y forward, Z up.
Export indexed faces in game metres. Repeated parts are placed by the boat builder.
"""
import bpy
import json
from math import sin, cos, pi
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path('v2/render/steamerParts.js')
pieces = {}

def part(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    assert not mesh.validate()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.calc_loop_triangles()
    points = [[round(c, 4) for c in (v.co.x, v.co.z, -v.co.y)] for v in mesh.vertices]
    pieces[name] = [points, [list(t.vertices) for t in mesh.loop_triangles]]

# The openwork finial, repeated round each stack. Split shoulders and
# flared points leave daylight between adjacent tines.
part('finial', [(x, y, h) for h, y, w in [(0,.49,.094),(.29,.555,.042),(.49,.60,.085),(.6,.63,.012)]
                for x in (-w,w)], [(i,i+1,i+3,i+2) for i in (0,2,4)])

# Cambered pilothouse cap with two overhanging curved gables.
arc = [(x, .53*(1-(x/2.62)**2)) for x in [i*2.62/6 for i in range(-6,7)]]
part('capRoof', [(x,y,h) for x,h in arc for y in (-2.19,2.19)],
     [(i,i+1,i+3,i+2) for i in range(0,24,2)])
part('gable', [(x,0,z) for x,h in arc for z in (h,h+.103)],
     [(i,i+1,i+3,i+2) for i in range(0,24,2)])

# Shallow steel boarding bridge. The floor, side channels and knuckles
# share the same incline. Fit inside the vessel's existing contact envelope.
part('bridge', [(x,y,h+y*.31) for y in (0,3.35)
                for x,h in [(-1.36,.16),(-1.36,-.14),(1.36,-.14),(1.36,.16)]],
     [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(0,3,2,1),(4,5,6,7)])

# Broad shoulders, narrower waist and slightly forward neck. Local +Y is
# the passenger's gaze. The underside is hidden by the trousers.
def body(name, rings, sides):
    vs = [(w*cos(i*2*pi/sides), y+d*sin(i*2*pi/sides), z)
          for z,w,d,y in rings for i in range(sides)]
    faces = []
    for j in range(len(rings)-1):
        for i in range(sides):
            a = j*sides+i
            b = j*sides+(i+1)%sides
            faces.append((a,b,b+sides,a+sides))
    part(name,vs,faces+[tuple(range(len(vs)-sides,len(vs)))])
body('jacket',[(.81,.18,.134,0),(1.34,.235,.142,.045),(1.43,.089,.089,.076)],6)
body('head',[(1.395,.071,.08,.092),(1.55,.118,.125,.094),(1.682,.09,.103,.075)],6)

with out.open('w') as f:
    f.write('// Generated in Blender by tools/boats/steamer.py. Each part is [positions, triangles].\n')
    for name, groups in pieces.items():
        f.write('export const '+name+' = [\n')
        for group in groups:
            f.write('  [\n')
            for i in range(0,len(group),4):
                f.write('    '+', '.join(json.dumps(a,separators=(',',':')) for a in group[i:i+4])+',\n')
            f.write('  ],\n')
        f.write('];\n')
