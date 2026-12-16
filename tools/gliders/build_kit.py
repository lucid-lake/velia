# Build the glider pilots' flying kit in headless Blender, over the figure's own body (tools/gliders/kit_spec.mjs writes it: the
# kayakers' male figure in its bind frame, a T pose, y up, the arms along x, m): the jacket, a shell of cloth standing off the torso and
# the arms (its sleeves to the wrists, smoothed over the body's small forms, creased at the elbows and the waist, its hem, its cuffs
# and its stand-up collar turned in to the body so every edge shows the cloth's thickness), and the gloves, close leather shells
# over the hands with a gauntlet over the jacket's cuff, its edge turned in. Writes the shells (each point, its normal, the body point
# under it whose bones it rides, its kit code, the triangles) for kit_spec.mjs packKit. The same spec gives the same bytes.
#   Blender -b --factory-startup --python tools/gliders/build_kit.py -- <spec.json> <out.json>
import bpy, bmesh, json, sys, math
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index('--') + 1:]
S, OUT = json.load(open(argv[0])), argv[1]
C, B = S['consts'], S['body']
JACKET, GLOVE = 0, 1
# the jacket's stand-off from the skin (m: over the torso, along the sleeves, at the cuffs), the folds' depth, the collar's height
# and the hems' turned-in depth short of the skin; the glove's stand-off over the hand and its gauntlet's over the jacket's cuff; the
# share of the body's triangles each shell keeps (the jacket's, the gloves')
FIT = {'torso': 0.017, 'sleeve': 0.016, 'cuff': 0.019, 'fold': 0.0045, 'collar': 0.038, 'turn': 0.003, 'hand': 0.0025, 'gauntlet': 0.006, 'clear': 0.009,
       'keep': (0.4, 1.0)}

pts = [Vector(B['p'][i:i + 3]) for i in range(0, len(B['p']), 3)]
nrm = [Vector(B['n'][i:i + 3]).normalized() for i in range(0, len(B['n']), 3)]
tris = [tuple(B['tri'][i:i + 3]) for i in range(0, len(B['tri']), 3)]
skin = B['skin']
tris = [t for t in tris if all(skin[i] for i in t)]   # the body's own skin (not its buoyancy aid, hair, eyes or shoes)
tree = BVHTree.FromPolygons(pts, tris)
kd = KDTree(len(pts))
for i, p in enumerate(pts):
    if skin[i]: kd.insert(p, i)
kd.balance()

cuff = C['cuff']
neck = lambda x: C['neck']['y'] + C['neck']['rise'] * max(abs(x) - C['neck']['x0'], 0.0)
in_jacket = lambda p: p.y >= C['hem'] and abs(p.x) <= cuff and p.y <= neck(p.x)
glove0 = cuff - 0.05
in_glove = lambda p: p.y > C['glove']['y'] and abs(p.x) >= glove0

def shell(test, ratio):
    """The body's triangles inside a region (all three points in it), welded, as a new mesh cut to ratio of its triangles (Blender's collapse
    decimation: the cloth needs no more than the body's large forms), each point mapped to the body point nearest it."""
    bm = bmesh.new(); vmap = {}
    for t in tris:
        if not all(test(pts[i]) for i in t): continue
        vs = []
        for i in t:
            if i not in vmap: vmap[i] = bm.verts.new(pts[i])
            vs.append(vmap[i])
        try: bm.faces.new(vs)
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)   # the body's islands (split at its texture seams) joined: one cloth
    me = bpy.data.meshes.new('shell'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('shell', me); bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('cut', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = ratio; m.use_symmetry = True; m.symmetry_axis = 'X'
    dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new(); bm.from_object(ob, dg)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    bm.verts.index_update()
    src = {v: kd.find(v.co)[1] for v in bm.verts}
    # its faces turned to face out of the body (the figure's normals' side)
    bm.normal_update()
    if sum(v.normal.dot(nrm[src[v]]) for v in bm.verts) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    return bm, src

def standoff(p, kind):
    """How far the cloth stands off the skin at the bind point p."""
    ax = abs(p.x)
    if kind == GLOVE:
        k = min(1.0, max(0.0, (cuff + 0.02 - ax) / 0.07))   # 1 over the jacket's cuff … 0 on the hand
        return FIT['hand'] + k * (FIT['cuff'] + FIT['gauntlet'] - FIT['hand'])
    arm = min(1.0, max(0.0, (ax - 0.2) / 0.06))
    return FIT['torso'] + arm * (FIT['sleeve'] - FIT['torso'] + (FIT['cuff'] - FIT['sleeve']) * min(1.0, max(0.0, (ax - cuff + 0.2) / 0.2)))

def fold(p):
    """The cloth's folds (m out along the normal): sharp creases between broad crowns, across the inside of each elbow and round the
    waist, a long drape down the sleeves and the back."""
    ax = abs(p.x)
    elbow = math.exp(-((ax - 0.46) / 0.06) ** 2)
    waist = math.exp(-((p.y - (C['hem'] + 0.09)) / 0.06) ** 2) * (1 if ax < 0.22 else 0)
    shoulder = math.exp(-((ax - 0.2) / 0.05) ** 2)
    q = Vector((p.x * 9.0, p.y * 9.0, p.z * 9.0))
    crease = 2.0 * abs(noise.noise(Vector((ax * 38.0 + 3.1 * noise.noise(q), p.y * 6.0, p.z * 6.0)))) - 0.45
    drape = 2.0 * abs(noise.noise(Vector((ax * 5.0, p.y * 30.0, p.z * 30.0 + 1.7)))) - 0.45
    return FIT['fold'] * (crease * (elbow + 0.8 * waist + 0.4 * shoulder) + 0.5 * drape * (1 - elbow) * (0.3 + 0.7 * (ax > 0.22)))

def build(test, kind):
    bm, src = shell(test, FIT['keep'][kind])
    base = {v: v.co.copy() for v in bm.verts}
    for v in bm.verts: v.co = base[v] + v.normal * (standoff(base[v], kind) + (fold(base[v]) if kind == JACKET else 0.0))
    # the jacket's cloth spans the body's small forms: smoothed, each pass held at its stand-off's least clearance off the skin (the
    # gloves keep the hand's own form)
    for _ in range(10 if kind == JACKET else 0):
        new = {}
        for v in bm.verts:
            if v.is_boundary or not v.link_edges: new[v] = v.co.copy(); continue
            avg = sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges)
            new[v] = v.co.lerp(avg, 0.5)
        for v, co in new.items():
            hit, hn, _, d = tree.find_nearest(co)
            want = standoff(base[v], kind) * 0.9
            if hit is not None and d < want:
                out = (co - hit); out = out.normalized() if out.length > 1e-9 else hn
                if out.dot(hn) < 0: out = hn
                co = hit + out * want
            v.co = co
    if kind == JACKET:   # the folds again over the smoothed cloth
        bm.normal_update()
        for v in bm.verts: v.co = v.co + v.normal * fold(base[v]) * 0.6
    # every edge of the cloth turned in to the skin: a band from the edge in along the body to just off it (the collar first up)
    bm.normal_update()
    loops = boundary_loops(bm)
    for loop in loops:
        # the band runs the loop against the way the cloth's face along it does, so it faces out as the cloth does
        e = next(e for e in loop[0].link_edges if e.other_vert(loop[0]) is loop[1])
        if any(l.vert is loop[0] and l.link_loop_next.vert is loop[1] for l in e.link_faces[0].loops): loop = loop[::-1]
        c = sum((v.co for v in loop), Vector()) / len(loop)
        is_neck = kind == JACKET and c.y > C['hem'] + 0.3 and abs(c.x) < 0.2
        rings = [loop]
        if is_neck:
            up = []
            for v in loop:
                q = v.co + Vector((0.0, FIT['collar'], 0.0)); q.x = c.x + (q.x - c.x) * 0.9; q.z = c.z + (q.z - c.z) * 0.9
                w = bm.verts.new(q); src[w] = src[v]; base[w] = base[v]; up.append(w)
            rings.append(up)
        inner = []
        for v in rings[-1]:
            hit, hn, _, d = tree.find_nearest(v.co)
            q = hit + hn * FIT['turn'] if hit is not None else v.co - v.normal * FIT['clear']
            w = bm.verts.new(q); src[w] = src[v]; base[w] = base[v]; inner.append(w)
        rings.append(inner)
        n = len(loop)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                try: bm.faces.new([a[i], a[j], b[j], b[i]])
                except ValueError: pass
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='FIXED', ngon_method='BEAUTY')
    bm.normal_update(); bm.verts.index_update()
    return bm, src

def boundary_loops(bm):
    """The mesh's open edges as closed loops of points, each in order round it (a fixed order: by the lowest body point's index)."""
    edges = [e for e in bm.edges if e.is_boundary]
    nxt = {}
    for e in edges:
        a, b = e.verts
        nxt.setdefault(a, []).append(b); nxt.setdefault(b, []).append(a)
    seen, loops = set(), []
    for start in sorted(nxt, key=lambda v: (round(v.co.y, 5), round(v.co.x, 5), round(v.co.z, 5))):
        if start in seen or len(nxt[start]) != 2: continue
        loop, prev, cur = [start], None, start; seen.add(start)
        while True:
            cand = [w for w in nxt[cur] if w is not prev]
            if not cand: break
            w = cand[0]
            if w is start: break
            if w in seen or len(nxt[w]) != 2: loop = None; break
            loop.append(w); seen.add(w); prev, cur = cur, w
        if loop and len(loop) >= 8: loops.append(loop)
    return loops

out = {'p': [], 'n': [], 'src': [], 'cls': [], 'tri': []}
for test, kind in ((in_jacket, JACKET), (in_glove, GLOVE)):
    bm, src = build(test, kind)
    o = len(out['src'])
    for v in bm.verts:
        out['p'] += [round(x, 5) for x in v.co]; out['n'] += [round(x, 4) for x in v.normal]
        out['src'].append(src[v] if v in src else kd.find(v.co)[1]); out['cls'].append(kind)
    for f in bm.faces: out['tri'] += [o + v.index for v in f.verts]
    bm.free()
json.dump(out, open(OUT, 'w'))
print('kit', len(out['src']), 'points', len(out['tri']) // 3, 'triangles')
