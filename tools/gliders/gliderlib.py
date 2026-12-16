# The gliders' Blender helpers (tools/gliders/build_*.py import them): a mesh in the making in the game's frame (Part), its pieces
# (tubes, lathes, tori, discs), the Blender objects built from it (each face's material named for the game's slot, the UV map UC: the
# game's u and c, c flipped as the glTF exporter flips v back), Catmull-Clark applied, the ambient occlusion baked into the UV map AO's
# u, the GLB export (y up, metres, the moving parts' axes in extras). No randomness: the same input gives the same bytes.
import bpy, bmesh, math
from mathutils.bvhtree import BVHTree

SHARP_DEG = 38

def g2b(p):   # the game's frame (x starboard, y up, z aft) to Blender's (z up, the nose toward +y)
    return (p[0], -p[2], p[1])

def add(a, b): return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
def sub(a, b): return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
def mul(a, k): return [a[0] * k, a[1] * k, a[2] * k]
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def norm(a):
    l = math.sqrt(dot(a, a)) or 1.0
    return [a[0] / l, a[1] / l, a[2] / l]
def lerp(a, b, t): return a + (b - a) * t
def sp(v, e): return math.copysign(abs(v) ** (2 / e), v)

class Part:
    """A mesh in the making, in the game's frame: its points, and faces (point indices, slot, a [u, c] per corner)."""
    def __init__(self): self.v, self.f = [], []
    def pt(self, p): self.v.append(list(p)); return len(self.v) - 1
    def face(self, idx, slot, uc): self.f.append((list(idx), slot, [list(q) for q in uc]))
    def grid(self, pts, uc, slot, flip=False, mirror=False):
        for side in ([1, -1] if mirror else [1]):
            nv, nu = len(pts) - 1, len(pts[0]) - 1
            ids = [[self.pt([side * p[0], p[1], p[2]]) for p in row] for row in pts]
            for j in range(nv):
                for i in range(nu):
                    q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                    if flip != (side < 0): q = q[::-1]
                    self.face([ids[b][a] for a, b in q], slot, [[uc[b][a][0] * side, uc[b][a][1]] for a, b in q])
    def ring_loft(self, rings, slot, uc=lambda k, i: (0, 0), close0=False, close1=False):
        """Rings of equal length (each a closed loop of points), lofted in order; the ends closed by a fan."""
        n = len(rings[0]); ids = [[self.pt(p) for p in r] for r in rings]
        for k in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                self.face([ids[k][i], ids[k][j], ids[k + 1][j], ids[k + 1][i]], slot, [uc(k, i), uc(k, j), uc(k + 1, j), uc(k + 1, i)])
        for at, end in ((0, close0), (len(rings) - 1, close1)):
            if not end: continue
            c = self.pt(mul([sum(p[q] for p in rings[at]) for q in range(3)], 1 / n))
            for i in range(n):
                j = (i + 1) % n
                tri = [ids[at][i], ids[at][j], c] if at else [ids[at][j], ids[at][i], c]
                self.face(tri, slot, [uc(at, i), uc(at, j), uc(at, i)])

def frame_of(ax):
    """Two unit vectors across the axis ax."""
    u = norm(cross(ax, [0, 1, 0] if abs(ax[1]) < 0.9 else [1, 0, 0]))
    return u, cross(ax, u)

def circle(o, u, w, r, n, ry=None):
    ry = r if ry is None else ry
    return [add(o, add(mul(u, r * math.cos(2 * math.pi * i / n)), mul(w, ry * math.sin(2 * math.pi * i / n)))) for i in range(n)]

def tube(P, a, b, r, seg, slot, u=0.0, cap0=False, cap1=False, r1=None):
    ax = norm(sub(b, a)); e1, e2 = frame_of(ax)
    P.ring_loft([circle(a, e1, e2, r, seg), circle(b, e1, e2, r if r1 is None else r1, seg)], slot, lambda k, i: (u, k), cap0, cap1)

def lathe(P, a, b, r, prof, seg, slot, code):
    """A knob turned from a to b by its profile ([share of the length, share of the radius]); u its colour code, c the share along."""
    ax = norm(sub(b, a)); L = math.sqrt(dot(sub(b, a), sub(b, a))); e1, e2 = frame_of(ax)
    rings = [circle(add(a, mul(ax, s * L)), e1, e2, q * r, seg) for s, q in prof]
    P.ring_loft(rings, slot, lambda k, i: (code, prof[k][0]), False, False)

def torus(P, o, ax, R, r, nu, nv, slot, u=0.0):
    e1, e2 = frame_of(ax); rings = []
    for k in range(nu):
        t = 2 * math.pi * k / nu; d = add(mul(e1, math.cos(t)), mul(e2, math.sin(t)))
        rings.append(circle(add(o, mul(d, R)), d, ax, r, nv))
    rings.append(rings[0])
    P.ring_loft(rings, slot, lambda k, i: (u, 0))

def disc(P, o, e1, e2, rx, ry, n, slot, uc=lambda x, y: (0, 0), ex=2.0):
    """A flat superellipse disc (rx, ry its half sizes) facing cross(e1, e2)."""
    c = P.pt(o); ids = []; pts = []
    for i in range(n):
        t = 2 * math.pi * i / n; x, y = sp(math.cos(t), ex), sp(math.sin(t), ex)
        pts.append((x, y)); ids.append(P.pt(add(o, add(mul(e1, rx * x), mul(e2, ry * y)))))
    for i in range(n):
        j = (i + 1) % n
        P.face([c, ids[i], ids[j]], slot, [uc(0, 0), uc(*pts[i]), uc(*pts[j])])

# ── Blender objects ──
MATS = {}
def mat(slot):
    if slot not in MATS:
        m = bpy.data.materials.get(slot) or bpy.data.materials.new(slot)
        MATS[slot] = m
    return MATS[slot]

def build(name, P, parent, weld=True, pivot=None, axis=None, sharp=SHARP_DEG):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    origin = pivot or [0, 0, 0]
    vs = [bm.verts.new(g2b(sub(p, origin))) for p in P.v]
    bm.verts.index_update()
    slots = sorted({s for _, s, _ in P.f})
    uvl = bm.loops.layers.uv.new('UC')
    for idx, s, uc in P.f:
        if len(set(idx)) < len(idx): continue
        try: f = bm.faces.new([vs[i] for i in idx])
        except ValueError: continue
        f.material_index = slots.index(s); f.smooth = True
        for loop, q in zip(f.loops, uc): loop[uvl].uv = (q[0], 1.0 - q[1])
    if weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    bm.to_mesh(me); bm.free()
    for s in slots: me.materials.append(mat(s))
    me.set_sharp_from_angle(angle=math.radians(sharp))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = g2b(origin)
    ob.parent = parent
    if axis is not None: ob['axis'] = [round(x, 5) for x in axis]
    return ob

def group(name):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    return e

def patch_part(p):
    P = Part(); P.grid(p['pts'], p['uc'], p['slot'], p['flip'], p['mirror']); return P

def mirror_part(P):
    Q = Part(); Q.v = [[-p[0], p[1], p[2]] for p in P.v]
    Q.f = [(idx[::-1], s, [[-q[0], q[1]] for q in uc[::-1]]) for idx, s, uc in P.f]
    return Q

def subdivide(ob, level):
    """Catmull-Clark on the object, its open edges smoothed as curves (so the skin's edge and the glass's, on the same cage points,
    meet), applied."""
    m = ob.modifiers.new('subdiv', 'SUBSURF'); m.levels = level; m.render_levels = level
    m.boundary_smooth = 'ALL'; m.uv_smooth = 'NONE'; m.use_limit_surface = True
    apply_mods(ob)

def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data; ob.modifiers.clear(); ob.data = me; bpy.data.meshes.remove(old)


def bake_ao(obs, AO, skip=()):
    """Ambient occlusion at every vertex of obs (all but the materials in skip): AO['rays'] cosine-spread rays over its normal's
    hemisphere on its open side against all of obs, the share that escape within reachM (quantised to 1/255), written to the UV map
    AO's u."""
    polys, verts = [], []
    for ob in obs:
        M = ob.matrix_world; base = len(verts)
        verts.extend(M @ v.co for v in ob.data.vertices); polys.extend([base + i for i in p.vertices] for p in ob.data.polygons)
    tree = BVHTree.FromPolygons(verts, polys)
    n = AO['rays']; golden = math.pi * (3 - math.sqrt(5))
    dirs = [(math.sqrt((i + 0.5) / n) * math.cos(golden * i), math.sqrt((i + 0.5) / n) * math.sin(golden * i), math.sqrt(1 - (i + 0.5) / n)) for i in range(n)]
    for ob in obs:
        me = ob.data; M = ob.matrix_world; N3 = M.to_3x3().inverted().transposed()
        keep = {i for i, m in enumerate(me.materials) if m.name not in skip}
        on = [False] * len(me.vertices)
        for p in me.polygons:
            if p.material_index in keep:
                for i in p.vertices: on[i] = True
        ao = [1.0] * len(me.vertices)
        for v in me.vertices:
            if not on[v.index]: continue
            # the open side of the skin (a patch's winding may face in: the shader draws both faces): the hemisphere more rays escape
            best = 0
            for sgn in (1, -1):
                nrm = (N3 @ v.normal).normalized() * sgn; o = M @ v.co + nrm * AO['liftM']
                t1 = nrm.orthogonal().normalized(); t2 = nrm.cross(t1)
                best = max(best, sum(1 for dx, dy, dz in dirs if tree.ray_cast(o, t1 * dx + t2 * dy + nrm * dz, AO['reachM'])[0] is None))
            ao[v.index] = round(255 * best / n) / 255
        uv = me.uv_layers.get('AO') or me.uv_layers.new(name='AO')
        for l in me.loops: uv.data[l.index].uv = (ao[l.vertex_index], 0.0)


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_yup=True, export_apply=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_extras=True,
        export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False, export_attributes=False, export_vertex_color="NONE", export_image_format="NONE")

def clear():
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)

