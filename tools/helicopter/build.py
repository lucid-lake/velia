# The sightseeing helicopter (an R44 Raven II) built in headless Blender from its spec (tools/helicopter/r44_spec.mjs, written to
# JSON by tools/helicopter/build.mjs): each patch's rings lofted (its ends closed where marked), its normals made to face out, the
# marked ones smoothed (Catmull-Clark), every part a named object under its level's root (near, mid, far), each face's material named
# for the game's slot (v2/render/helicopterMesh.js SLOT); exported as a GLB (y up, metres). No randomness: the same spec gives the
# same bytes.
#   Blender -b --factory-startup --python tools/helicopter/build.py -- <spec.json> <out.glb>
import bpy, bmesh, json, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'gliders'))
from gliderlib import Part, build, group, subdivide, export, clear

argv = sys.argv[sys.argv.index('--') + 1:]
S, OUT = json.load(open(argv[0])), argv[1]

def outward(ob):
    """The faces' normals made consistent and facing out (a closed part); open ones as lofted."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    if all(e.is_manifold for e in bm.edges): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()

clear()
roots = {n: group(n) for n in ('near', 'mid', 'far')}
for p in S['patches']:
    P = Part()
    P.ring_loft(p['rings'], p['slot'], close0=p['close0'], close1=p['close1'])
    ob = build(f"{p['name']}.{p['lod']}", P, roots[p['lod']])
    outward(ob)
    if p['subdiv']: subdivide(ob, p['subdiv'])
export(OUT)
