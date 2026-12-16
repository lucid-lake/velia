# Build the sailplane and its cockpit in headless Blender, from the spec tools/gliders/sailplane_spec.mjs writes (the figures that
# constrain the shape, the wing's and the tail's surfaces sampled from the game's figures, and the numbers of the parts modelled here),
# and export two GLBs (y up, metres):
#   the airframe: the levels near (with the inside seen through the glass), mid and far, the canopy's glass at near and mid; its
#                 moving parts (the ailerons, the airbrake plates) their own nodes with the hinge as the origin and its axis in extras
#   the cockpit:  the pilot's view of the cockpit (the instrument pod and its gauges, the compass on its post, the handles, the stick,
#                 the pedals, the seat, the yaw string), loaded only for the cockpit view
# Modelled here: the fuselage as a subdivision surface on a cage through the BODY sections (a tadpole: the nose cone, the pod, the
# waist behind the wing, the boom), the canopy's opening cut in it along a swept outline (its rows follow the edge, so the cut is crisp),
# the skin made a shell (Solidify: its inside the cockpit's walls round the opening, its rim the frame's moulded lip) with bevelled
# edges and a rubber seal round the opening's edge, the glass a subdivision surface on the same edge (the yaw string and its tape laid
# on it); the wing's root fairing and the fin's fillet into the boom; the winglets,
# the gear and its doors, the cockpit's hardware; and the ambient occlusion baked on the near and mid airframe (rays against the
# airframe itself: the wing's root, the canopy's lip, the tail's junction), carried as the second UV map's u.
# A vertex carries its material (named for the game's slot, render/gliderMesh.js SLOT) and the UV map UC: the game's u and c (the
# shaders read them: the wing's span and chord, the hinge and door codes; stored with c flipped, as the glTF exporter flips v back).
# The same spec gives the same bytes: no randomness, every list in a fixed order.
#   Blender -b --factory-startup --python tools/gliders/build_sailplane.py -- <spec.json> <airframe.glb> <cockpit.glb>
import bpy, bmesh, json, sys, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index('--') + 1:]
S = json.load(open(argv[0]))
C = S['consts']
OUT_AIR, OUT_CK = argv[1], argv[2]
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

def build(name, P, parent, weld=True, pivot=None, axis=None):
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
    me.set_sharp_from_angle(angle=math.radians(SHARP_DEG))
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

# ── the fuselage, its canopy and the fairings: modelled here on the BODY sections and the CANOPY outline ──
B, CAN = C['BODY'], C['CANOPY']
ROWS = B['rows']
# the shell: its thickness inward (the frame's lip a pilot sees round the opening) and the bevel on its edges (m, segments: the
# moulded lip's rounded edge, wide enough to carry a soft highlight); the subdivision's level on the near cage; the faces of the
# shell's inside kept: round the opening, from the front frame (less ahead, hidden by the bulkhead there) back to the canopy's back
# edge, over the sills; the rubber seal along the opening's edge where the canopy sits on the frame (its radius, segments round it,
# a ring at every sealStep-th point of the edge)
SHELL = {'thickM': 0.028, 'bevelM': 0.011, 'bevelSeg': 3, 'subdiv': 1, 'ahead': 0.04, 'below': 0.01, 'sealR': 0.0035, 'sealSeg': 6, 'sealStep': 2}
FRAME = C['FRAME_CODE']
# the root fairing (m): its radius at the root chord's middle, tapering to none at the leading edge by the power taper on the chord's
# sine, never over half the room to the fuselage's top over the wing; the fin's fillet into the boom: its radius at the fin's thickest
FAIRING = {'r': 0.10, 'taper': 0.6, 'fin': 0.045}
# the baked occlusion: rays a vertex, their reach (m), the start's lift off the skin (m)
AO = {'rays': 48, 'reachM': 0.6, 'liftM': 0.003}

def body_at(z):
    """The section at z (centre y, half width, half heights over and under the centre, the power): the rows on a Catmull-Rom spline,
    the nose an ellipse ahead of the first row (render/sailplaneMesh.js bodyAt's twin)."""
    n = len(ROWS)
    if z <= ROWS[0][0]:
        k = math.sqrt(max(0.0, 1 - ((ROWS[0][0] - z) / (ROWS[0][0] - B['noseZ'])) ** 2))
        r = ROWS[0]; return (r[1], r[2] * k, r[3] * k, r[4] * k, r[5])
    i = 0
    while i < n - 2 and z > ROWS[i + 1][0]: i += 1
    t = max(0.0, min(1.0, (z - ROWS[i][0]) / (ROWS[i + 1][0] - ROWS[i][0])))
    def at(k):
        p0, p1, p2, p3 = ROWS[max(0, i - 1)][k], ROWS[i][k], ROWS[i + 1][k], ROWS[min(n - 1, i + 2)][k]
        return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
    return tuple(at(k) for k in range(1, 6))

def skin(z, phi, lift=0.0):
    """The skin's point at z round the section (phi: 0 starboard, pi/2 the top), lifted over the top by lift (the canopy's bubble)."""
    yc, a, top, low, e = body_at(z); sn = math.sin(phi)
    return [a * sp(math.cos(phi), e), yc + ((top + lift) if sn > 0 else low) * sp(sn, e), z]

def half_at(z, y):
    """The skin's half width at height y over the section at z (0 over its top or under its belly)."""
    yc, a, top, low, e = body_at(z); h = top if y > yc else low
    q = min(1.0, abs(y - yc) / h); return a * max(0.0, 1 - q ** e) ** (1 / e)

def top_at(z, x):
    """The skin's height over its centre at x across (the boom's top under the fin)."""
    yc, a, top, low, e = body_at(z); q = min(1.0, abs(x) / a)
    return yc + top * max(0.0, 1 - q ** e) ** (1 / e)

def edge_front(phi): return CAN['z0'] + CAN['sweepF'] * (1 - abs(math.sin(phi)))
def edge_back(phi): return CAN['z1'] - CAN['sweepB'] * (1 - abs(math.sin(phi)))
def bubble(t):
    """The canopy's bubble along its length (t: 0 its front edge … 1 its back): bulgeM at peakAt (render/sailplaneMesh.js bulgeAt)."""
    if t <= 0 or t >= 1: return 0.0
    k = t / CAN['peakAt'] if t < CAN['peakAt'] else (1 - t) / (1 - CAN['peakAt'])
    return CAN['bulgeM'] * math.sin(math.pi / 2 * k) ** CAN['pow']

def fuselage_cage(na, rows, hole=True):
    """The cage: na points round each ring (phi_k = 2 pi k / na: k 0 the starboard sill, na / 4 the top), rows (nA, nB, nC: the nose to
    the canopy's front edge, the opening, its back edge to the tail) whose z on the upper half follows the canopy's outline (the
    lower half and the sills take the sills'), the nose and the tail's end closed on a pole. Returns the skin (a Part, the opening left
    open when hole) and the glass's cage over the opening (a Part: u across, c along)."""
    nA, nB, nC = rows; Z0, Z1 = B['noseZ'], ROWS[-1][0]
    half = na // 2
    def zrow(j, phi):
        if j <= nA: t = j / nA; return Z0 + (edge_front(phi) - Z0) * t ** 1.5
        if j <= nA + nB: t = (j - nA) / nB; return lerp(edge_front(phi), edge_back(phi), t)
        t = (j - nA - nB) / nC; return lerp(edge_back(phi), Z1, t)
    J = nA + nB + nC
    S = Part(); ids = {}
    nose = S.pt([0.0, ROWS[0][1], Z0]); tail = S.pt([0.0, ROWS[-1][1], Z1 + 0.012])
    for j in range(1, J + 1):
        for k in range(na):
            phi = 2 * math.pi * k / na; up = k <= half
            ids[(j, k)] = S.pt(skin(zrow(j, phi if up else 0.0), phi))
    zero = (0.0, 0.0)
    for k in range(na):
        k1 = (k + 1) % na
        S.face([nose, ids[(1, k1)], ids[(1, k)]], 'sailBody', [zero] * 3)
        S.face([ids[(J, k)], ids[(J, k1)], tail], 'sailBody', [zero] * 3)
        for j in range(1, J):
            if hole and k < half and nA <= j < nA + nB: continue
            S.face([ids[(j, k)], ids[(j, k1)], ids[(j + 1, k1)], ids[(j + 1, k)]], 'sailBody', [zero] * 4)
    G = Part(); gid = {}
    for j in range(nA, nA + nB + 1):
        t = (j - nA) / nB
        for k in range(half + 1):
            phi = math.pi * k / half
            gid[(j, k)] = G.pt(skin(zrow(j, phi), phi, bubble(t)))
    for j in range(nA, nA + nB):
        for k in range(half):
            q = [(j, k), (j, k + 1), (j + 1, k + 1), (j + 1, k)]
            G.face([gid[a] for a in q], 'glass', [(b / half, (a - nA) / nB) for a, b in q])
    return S, G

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

def opening(ob):
    """The opening's edge on the skin (its open edges: the nose and the tail are closed on poles), in order round it, in the game's
    frame."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    nxt = {}
    for e in bm.edges:
        if len(e.link_faces) == 1: a, b = e.verts; nxt.setdefault(a.index, []).append(b.index); nxt.setdefault(b.index, []).append(a.index)
    co = {v.index: tuple(v.co) for v in bm.verts}; bm.free()
    start = min(nxt, key=lambda i: (co[i][1], co[i][0]))   # a fixed start: the edge's point furthest forward
    loop, prev, cur = [start], None, start
    while True:
        nb = [j for j in sorted(nxt[cur]) if j != prev]
        if not nb or nb[0] == start: break
        prev, cur = cur, nb[0]; loop.append(cur)
    return [[co[i][0], co[i][2], -co[i][1]] for i in loop]

def seal(P, loop):
    """The canopy's rubber seal: a tube round the opening's edge (slot frame, the seal's code), its rings carried along the edge
    without a twist."""
    loop = loop[::SHELL['sealStep']]; n, r, seg = len(loop), SHELL['sealR'], SHELL['sealSeg']
    tan = [norm(sub(loop[(i + 1) % n], loop[i - 1])) for i in range(n)]
    e1, _ = frame_of(tan[0]); rings = []
    for i in range(n):
        e1 = norm(sub(e1, mul(tan[i], dot(e1, tan[i])))); e2 = cross(tan[i], e1)
        rings.append(circle(loop[i], e1, e2, r, seg))
    rings.append(rings[0])
    P.ring_loft(rings, 'frame', lambda k, i: (FRAME['seal'], 0))

def shell(ob, loop):
    """The skin made a moulded shell: Solidify inward (its inside round the opening and its rim, the frame's moulded lip, in the
    frame's gelcoat: slot frame, u its code), its edges bevelled; then the inside's faces trimmed to round the opening (the rest is
    never seen). c carries each point's depth from the opening's edge (m, along the inside: the lip's rounded edge 0 … the walls
    down in the cockpit), the shader's light and grime down the walls."""
    for s in ('frame', 'frame'): ob.data.materials.append(mat(s))
    kd = KDTree(len(loop) * 4)
    for i, p in enumerate(loop):   # the edge sampled at a quarter of its spacing
        q = loop[(i + 1) % len(loop)]
        for k in range(4): kd.insert(g2b([lerp(p[j], q[j], k / 4) for j in range(3)]), i * 4 + k)
    kd.balance()
    m = ob.modifiers.new('shell', 'SOLIDIFY'); m.thickness = SHELL['thickM']; m.offset = -1.0; m.use_even_offset = True; m.use_quality_normals = True
    m.use_rim = True; m.material_offset = 1; m.material_offset_rim = 2
    b = ob.modifiers.new('lip', 'BEVEL'); b.width = SHELL['bevelM']; b.segments = SHELL['bevelSeg']; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(50); b.use_clamp_overlap = False
    apply_mods(ob)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    uvl = bm.loops.layers.uv['UC']
    drop = []
    for f in bm.faces:
        if f.material_index == 0: continue
        c = f.calc_center_median(); z, y = -c.y, c.z
        yc = body_at(z)[0]
        if f.material_index == 1 and (z < CAN['z0'] - SHELL['ahead'] or z > CAN['z1'] + 0.02 or y < yc - SHELL['below']): drop.append(f); continue
        for l in f.loops: l[uvl].uv = (FRAME['gelcoat'], 1.0 - round(kd.find(l.vert.co)[2], 4))
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.to_mesh(ob.data); bm.free()
    ob.data.set_sharp_from_angle(angle=math.radians(SHARP_DEG))

def root_fairing(P, nu, nv):
    """The wing's root fairing over and under the wing, each side: at each root chord share a quadratic curve from the wing's skin
    (R out along it) round the corner to the fuselage's side (R up it over the wing, down it under), R by the chord (FAIRING)."""
    W = C['root']; ss = W['s']; HALF = W['half']
    def wing(cj, up, x):
        rows = W['up' if up else 'low'][cj]; s = x / HALF
        k = 0
        while k < len(ss) - 2 and s > ss[k + 1]: k += 1
        t = (s - ss[k]) / (ss[k + 1] - ss[k]); return [lerp(rows[k][q], rows[k + 1][q], t) for q in range(3)]
    for up in (True, False):
        sgn = 1 if up else -1; pts = []; ucs = []
        for jj in range(nu + 1):
            c = jj / nu; cj = min(len(W['c']) - 1, round(c * (len(W['c']) - 1)))
            # the wing meets the skin at x0 (the skin's half width at the wing's point there)
            x0 = 0.3
            for _ in range(12): p = wing(cj, up, x0); x0 = half_at(p[2], p[1])
            c = W['c'][cj]; p0 = wing(cj, up, x0); yc, a, top, low, e = body_at(p0[2])
            room = (yc + top - p0[1]) / 2 if up else 1e9
            R = min(FAIRING['r'], room) * math.sin(math.pi * c) ** FAIRING['taper']
            w = wing(cj, up, x0 + R); xc = half_at(w[2], w[1]); xt = half_at(w[2], w[1] + sgn * R)
            q0, q1, q2 = (xc + R, w[1]), (xc, w[1]), (xt, w[1] + sgn * R)
            row, urow = [], []
            for ii in range(nv + 1):
                t = ii / nv; A, Bq, Cq = (1 - t) ** 2, 2 * t * (1 - t), t * t
                row.append([A * q0[0] + Bq * q1[0] + Cq * q2[0], A * q0[1] + Bq * q1[1] + Cq * q2[1], w[2]]); urow.append((0, 0))
            pts.append(row); ucs.append(urow)
        P.grid([list(r) for r in zip(*pts)], [list(r) for r in zip(*ucs)], 'sailBody', flip=up, mirror=True)

def fin_fillet(P, fin, nv):
    """The fin's fillet into the boom: round the fin's section where it leaves the boom's top, a quadratic curve from the fin's skin
    (R up it) round the corner to the boom's skin (R out to the side), R by the section's thickness there (none at its edges)."""
    pts, nu = fin['pts'], fin['nu']
    xmax = max(abs(r[0][0]) for r in pts) or 1.0
    rows = []
    for r in pts:
        cross_at = None
        for i in range(nu):
            a, b = r[i], r[i + 1]
            da, db = a[1] - top_at(a[2], a[0]), b[1] - top_at(b[2], b[0])
            if da <= 0 < db:
                t = -da / (db - da); cross_at = (i, t); break
        if cross_at is None: rows.append(None); continue
        i, t = cross_at; p = [lerp(r[i][q], r[i + 1][q], t) for q in range(3)]
        R = FAIRING['fin'] * (abs(p[0]) / xmax) ** 0.5; sx = 1 if p[0] >= 0 else -1
        up = [p[0], p[1] + R, p[2]]
        for k in range(i, nu):
            if r[k + 1][1] >= p[1] + R:
                tt = (p[1] + R - r[k][1]) / max(r[k + 1][1] - r[k][1], 1e-9); up = [lerp(r[k][q], r[k + 1][q], tt) for q in range(3)]; break
        side = [p[0] + sx * R, top_at(p[2], p[0] + sx * R), p[2]]
        rows.append([[(1 - s) ** 2 * up[q] + 2 * s * (1 - s) * p[q] + s * s * side[q] for q in range(3)] for s in (k / nv for k in range(nv + 1))])
    # the rows round the section where it leaves the boom (a closed ring: the fin's last row is its first)
    ring = [x for x in rows if x is not None]
    if len(ring) > 2:
        P.grid(ring, [[(0, 0)] * (nv + 1) for _ in ring], 'sailBody', flip=True)

def bake_ao(obs, skip=()):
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

# ── the parts modelled here ──
def winglet(P, nv, nk):
    """The winglet from the wing's last section: its leading edge bends up over WINGLET.bendM and rises to WINGLET.h, canted out
    by WINGLET.cantDeg, its chord tapering to WINGLET.tipChord and swept back by WINGLET.sweepM at its top; the section's top
    skin turns inboard. u holds the tip's span (1), c the chord share (the shader's flex carries it with the tip)."""
    W, T = C['WINGLET'], C['tip']
    le, te = T['le'], T['te']; ch0 = te[2] - le[2]
    ring = [(q[0], q[2] - le[1], j < nv / 2) for j, q in enumerate(T['rings'][str(nv)])]
    rings, ucs = [], []
    th1 = math.radians(90 - W['cantDeg'])
    for k in range(nk + 1):
        q = k / nk
        # the leading edge's path: a bend of radius bendM through th1, then straight on to the height
        arc = W['bendM'] * th1; L = arc + (W['h'] - W['bendM'] * (1 - math.cos(th1))) / math.sin(th1); s = q * L
        if s <= arc:
            th = s / W['bendM']; x, y = W['bendM'] * math.sin(th), W['bendM'] * (1 - math.cos(th))
        else:
            th = th1; x = W['bendM'] * math.sin(th1) + (s - arc) * math.cos(th1); y = W['bendM'] * (1 - math.cos(th1)) + (s - arc) * math.sin(th1)
        h = y / W['h']; chord = lerp(ch0, W['tipChord'], min(1, h) ** 0.8) * (1 - 0.35 * max(0, (q - 0.9) / 0.1) ** 2)
        o = [le[0] + x, le[1] + y, le[2] + W['sweepM'] * min(1, h) ** 1.2 + (ch0 - chord) * 0.15]
        n = [-math.sin(th), math.cos(th), 0]
        thin = 1 - max(0, (q - 0.9) / 0.1) ** 2
        rings.append([add(o, add([0, 0, c * chord], mul(n, yy * chord / ch0 * thin))) for c, yy, _ in ring])
        ucs.append([(1.0, (1 if top else -1) * c) for c, _, top in ring])
    rings_open = rings
    ids = [[P.pt(p) for p in r] for r in rings_open]
    for k in range(nk):
        for j in range(nv):
            quad = [(k, j), (k, j + 1), (k + 1, j + 1), (k + 1, j)]
            P.face([ids[a][b] for a, b in quad], 'sailWing', [ucs[a][b] for a, b in quad])
    tip = P.pt(mul([sum(p[i] for p in rings[-1]) for i in range(3)], 1 / len(rings[-1])))
    for j in range(nv):
        P.face([ids[nk][j], ids[nk][j + 1], tip], 'sailWing', [ucs[nk][j], ucs[nk][j + 1], (1.0, 0.5)])

def wheel(P, W, seg, rings):
    """A tyre (a torus round the hub) and its hub, on an axle across x; slot tyre (the shader retracts it)."""
    foot = C['WHEELS']['footY']; y = foot + W.get('rise', 0) + W['r']; o = [0, y, W['z']]; rt = W['w'] / 2
    torus(P, o, [1, 0, 0], W['r'] - rt, rt, seg, rings, 'tyre')
    for sx in (-1, 1):
        disc(P, [sx * rt * 0.7, y, W['z']], [0, 0, 1] if sx > 0 else [0, 0, -1], [0, 1, 0], (W['r'] - rt) * 0.95, (W['r'] - rt) * 0.95, seg, 'tyre')

def doors(P, which, nx, nz):
    """The gear bay's two doors under the belly, closed flush DOOR.gapM proud of the skin, each hinged at its outer edge; u the
    hinge's x, c DOOR.code plus the hinge's depth under the axis (the shader swings them open by the gear)."""
    D, G = C['DOOR'], C['SAIL_GEAR']
    half = G['door'][which]; z0 = C['WHEELS'][which]['z']; yc, a, top, low, e = body_at(z0)
    yAt = lambda x: yc - low * max(0.0, 1 - (abs(x) / a) ** e) ** (1 / e) - D['gapM']
    for sx in (-1, 1):
        hx = sx * (half[0] - D['seamM']); hy = yAt(hx)
        pts = [[[sx * lerp(D['seamM'], half[0] - D['seamM'], i / nx), yAt(lerp(D['seamM'], half[0] - D['seamM'], i / nx)), z0 + lerp(-half[1], half[1], j / nz)] for i in range(nx + 1)] for j in range(nz + 1)]
        uc = [[[hx, D['code'] - hy] for _ in range(nx + 1)] for _ in range(nz + 1)]
        P.grid(pts, uc, 'sailBody', flip=sx < 0)

def stick(P, seg, grip=True):
    st = C['SEAT']['stick']
    tube(P, [st[0], C['stickFloor'], st[2] - 0.05], st, 0.012, seg, 'frame', cap0=True)
    if grip:
        g0, g1 = [st[0], st[1] - 0.06, st[2]], [st[0], st[1] + 0.05, st[2]]
        lathe(P, g0, g1, 0.021, [[0, 0.75], [0.1, 0.95], [0.5, 1.0], [0.8, 0.98], [0.9, 0.85], [0.97, 0.5], [1, 0]], seg, 'frame', 0)

def panel_face(P):
    """The instrument pod's black face (slot panel): a fan from its foot's middle to its outline (the shroud's, in the face's plane),
    and under it the cockpit's painted steel cross tube from wall to wall (slot frame, the tube's code)."""
    Pn = C['panel']; z, y0 = Pn['z'], Pn['y0']
    c = P.pt([0, y0, z]); ids = [P.pt([x, y, z]) for x, y in Pn['outline']]
    for k in range(len(ids) - 1): P.face([c, ids[k + 1], ids[k]], 'panel', [(0, 0)] * 3)
    r = 0.012
    tube(P, [-Pn['w'], y0 - r, z + 0.01], [Pn['w'], y0 - r, z + 0.01], r, 10, 'frame', FRAME['tube'], True, True)

def gauges(P, seg):
    """Each round instrument's bezel: a black ring standing PANEL_POD.bezelM proud of the face round its glass."""
    R, Pn = C['PANEL_POD'], C['panel']
    for x, y, r in R['gauges']:
        o = [x, y, Pn['z'] + R['bezelM'] / 2]
        torus(P, o, [0, 0, 1], r + R['bezelR'], R['bezelR'], seg, 6, 'frame', 0.0)

def compass(P, seg):
    """The compass on the visor's lip: the square black housing (u 2) round the sphere's window, its back against the lip, standing
    proud of the window all round as a shade, the window's bezel and its four screws, and the sphere's dark dome toward the pilot (u, c
    across it: the shader's card band and the lubber's cross); its post from the pod's top into the housing's back."""
    K = C['COMPASS']; Pp = C['PANEL_POD']; t = math.radians(K['tiltDeg']); r = K['r']
    ax = [0, math.cos(t), math.sin(t)]; e1 = [1, 0, 0]; e2 = [0, math.sin(t), -math.cos(t)]
    hw, hh = r * K['box'], r * K['boxH']; o = [0, Pp['top'] + K['lift'], C['CANOPY']['panelZ'] + Pp['visorM'] + K['depth']]
    tube(P, add(C['compassBase'], [0, -0.01, 0]), add(o, mul(ax, -K['depth'])), K['postR'], seg, 'compass', 2.0)
    def square(d, kx=1.0, ky=1.0):
        return [add(add(o, mul(ax, -d)), add(mul(e1, kx * hw * sp(math.cos(2 * math.pi * i / seg), 8)), mul(e2, ky * hh * sp(math.sin(2 * math.pi * i / seg), 8)))) for i in range(seg)]
    # the housing: its sides from the shade's lip (proud toward the pilot) back to its closed back
    lip = -0.012
    P.ring_loft([square(lip), square(K['depth'])], 'compass', lambda k, i: (2.0, 0), False, True)
    # the shade's inner wall down to the window's bezel, the bezel in to just round the sphere
    P.ring_loft([square(lip, 0.88, 0.9), square(lip), ], 'compass', lambda k, i: (2.0, 0))
    win = [add(o, add(mul(e1, 1.04 * r * math.cos(2 * math.pi * i / seg)), mul(e2, 1.04 * r * math.sin(2 * math.pi * i / seg)))) for i in range(seg)]
    P.ring_loft([square(0.0, 0.88, 0.9), square(lip, 0.88, 0.9)], 'compass', lambda k, i: (2.0, 0))
    P.ring_loft([win, square(0.0, 0.88, 0.9)], 'compass', lambda k, i: (2.0, 0))
    # the hood: a brow across the housing's top (COMPASS.hood), wider than it, from the window's plane out past the shade's lip, its
    # corners rounded and its face's edge bevelled (the face inset by bevelM, a bevelM back from the front)
    Hd = K['hood']; hy0, hy1 = Hd['y0'] * hh, hh + Hd['rise']; bv = Hd['bevelM']
    def brow(d, inset=0.0):
        t = [2 * math.pi * i / seg for i in range(seg)]
        return [add(add(o, mul(ax, -d)), add(mul(e1, (Hd['kx'] * hw - inset) * sp(math.cos(a), Hd['round'])), mul(e2, (hy0 + hy1) / 2 + ((hy1 - hy0) / 2 - inset) * sp(math.sin(a), Hd['round']))))
                for a in t]
    P.ring_loft([brow(lip - Hd['reach'], bv), brow(lip - Hd['reach'] + bv), brow(0.0)], 'compass', lambda k, i: (2.0, 0), True, True)
    # the lamp's slot across the hood's face: a black satin recess (slot frame, satin)
    disc(P, add(o, add(mul(ax, Hd['reach'] - lip + 0.0006), mul(e2, (hy0 + hy1) / 2))), e1, e2, Hd['slot'][0] * Hd['kx'] * hw, Hd['slot'][1] * (hy1 - hy0) / 2,
         16, 'frame', lambda x, y: (FRAME['satin'], 0), ex=8)
    # the window's bezel: a round black satin ring proud of the housing's face round the sphere (COMPASS.ring)
    torus(P, add(o, mul(ax, K['ring'][1])), ax, 1.04 * r + K['ring'][0], K['ring'][1], 28, 4, 'frame', FRAME['satin'])
    for sx in (-1, 1):
        for sy in (-1, 1):
            at = add(o, add(mul(ax, 0.0006), add(mul(e1, sx * K['screw'][0] * hw), mul(e2, sy * K['screw'][0] * hh))))
            disc(P, at, e1, e2, K['screw'][1], K['screw'][1], 8, 'frame', lambda x, y: (FRAME['screw'], 0))
    # the sphere's dome: a cap of K['dome'] of its radius over the window, in rings to its pole
    nr = 4; rings = []
    for k in range(nr + 1):
        a = (math.pi / 2) * k / nr; rr = r * math.cos(a); h = K['dome'] * r * math.sin(a)
        rings.append([add(add(o, mul(ax, h)), add(mul(e1, rr * math.cos(2 * math.pi * i / seg)), mul(e2, rr * math.sin(2 * math.pi * i / seg)))) for i in range(seg)])
    uc = lambda k, i: (math.cos(2 * math.pi * i / seg) * math.cos((math.pi / 2) * k / nr), math.sin(2 * math.pi * i / seg) * math.cos((math.pi / 2) * k / nr))
    P.ring_loft(rings[:-1], 'compass', uc, False, False)
    pole = P.pt(add(o, mul(ax, K['dome'] * r)))
    for i in range(seg):
        j = (i + 1) % seg; P.face([P.pt(rings[nr - 1][i]), P.pt(rings[nr - 1][j]), pole], 'compass', [uc(nr - 1, i), uc(nr - 1, j), (0, 0)])

def knobs(P, seg):
    for k in C['KNOBS']:
        tube(P, k['from'], k['to'], k['lever'], 6, 'frame')
        d = norm(sub(k['to'], k['from'])); e = add(k['to'], mul(d, k['knob'][1]))
        lathe(P, k['to'], e, k['knob'][0], C['KNOB_SHAPE'][k['code']], seg, 'knob', C['KNOB_CODE'][k['code']])
        if k.get('tee'):   # the tow release's T: a bar across the knob's end (c 0.5: the grip's middle, its dye unrubbed)
            t = k['tee']; e1, e2 = frame_of([1, 0, 0]); code = C['KNOB_CODE'][k['code']]
            P.ring_loft([circle(add(e, [x, 0, 0]), e1, e2, t[1], seg) for x in (-t[0], t[0])], 'knob', lambda a, i: (code, 0.5), True, True)

def pedals(P):
    Pd = C['PEDALS']
    for sx in (-1, 1):
        x = sx * Pd['x']
        tube(P, [x, C['pedalFloor'], Pd['z'] + 0.04], [x, Pd['y'], Pd['z']], 0.008, 6, 'frame')
        e2 = norm([0, 1, 0.3]); disc(P, [x, Pd['y'], Pd['z']], [1, 0, 0], e2, Pd['w'] / 2, Pd['h'] / 2, 16, 'fitting', ex=5)

GLASS_AT = {}
def on_glass(glass):
    """The canopy's outer face under the yaw string and its tape (the glass as modelled, subdivided): each point of their grids (x
    across, z along) dropped onto the pane from over it and lifted off it along its normal (YAW_STRING.liftM: the wool; tapeLiftM:
    the tape over the wool's end), kept for the cockpit's model."""
    Y = C['YAW_STRING']; me = glass.data; M = glass.matrix_world
    tree = BVHTree.FromPolygons([M @ v.co for v in me.vertices], [list(p.vertices) for p in me.polygons])
    def drop(x, z, lift):
        loc, n, _, _ = tree.ray_cast(Vector(g2b([x, 2.0, z])), Vector((0, 0, -1)))
        if loc is None: raise RuntimeError(f'the yaw string off the glass at x {x}, z {z}')
        n = [n.x, n.z, -n.y]; n = mul(n, 1 if n[1] > 0 else -1)
        return add([loc.x, loc.z, -loc.y], mul(n, lift))
    z0 = C['CANOPY']['z0'] + Y['at']; tw, tl = Y['tape']
    # the wool: thinning toward its free end and bowed across as it lies (YAW_STRING.tipW, curlM)
    def wool(k, side):
        t = k / Y['n']; return drop(Y['curlM'] * t ** 1.3 + side * Y['w'] / 2 * lerp(1.0, Y['tipW'], t), z0 + Y['len'] * t, Y['liftM'])
    GLASS_AT['wool'] = [[wool(k, side) for side in (-1, 1)] for k in range(Y['n'] + 1)]
    # the tape across the wool's end: from just ahead of it (YAW_STRING.ahead of its length) back over its first centimetres
    GLASS_AT['tape'] = [[drop((i / 3 - 0.5) * 2 * tw, z0 + (j / 2 - Y['ahead']) * 2 * tl, Y['tapeLiftM']) for i in range(4)] for j in range(3)]

def yaw_string(P):
    Y = C['YAW_STRING']
    """The red wool taped on the glass ahead of the pilot: a strip lying aft on the pane (on_glass) from its taped end (u 0) to its
    free end (u 1), the shader streaming it in the airflow and swinging it with the slip; the clear tape over its end (slot frame,
    the tape's code plus its share along by YAW_STRING.tapeU; c its share across, the shader's edges and the wool under it)."""
    W = GLASS_AT['wool']; n = len(W) - 1
    ids = [(P.pt(a), P.pt(b)) for a, b in W]
    for k in range(n):
        a, b = ids[k], ids[k + 1]
        P.face([a[0], b[0], b[1], a[1]], 'wool', [(k / n, 0), ((k + 1) / n, 0), ((k + 1) / n, 0), (k / n, 0)])
    T = GLASS_AT['tape']
    P.grid(T, [[(FRAME['tape'] + Y['tapeU'] * j / (len(T) - 1), i / 3) for i in range(4)] for j in range(len(T))], 'frame')

def headrest_post(P, seg):
    """The headrest's post from the seat shell's top to the pad (slot seat, u its part)."""
    tube(P, C['post'][0], C['post'][1], C['SEAT_BACK']['post']['r'], seg, 'seat', C['SEAT_BACK']['post']['u'])

# ── the airframe ──
def airframe():
    groups = {n: group(n) for n in ('near', 'inside', 'mid', 'far', 'glass', 'glassMid')}
    parts = {}; fin = None
    for p in S['patches']:
        key = (p['lod'], p['name'])
        if key == ('near', 'fin'): fin = p
        if p['part']:
            for side in (1, -1):
                q = dict(p); q['mirror'] = False
                P = patch_part(q)
                if side < 0: P = mirror_part(P)
                piv = [side * p['part']['pivot'][0]] + p['part']['pivot'][1:]
                ax = [side * p['part']['axis'][0]] + p['part']['axis'][1:]
                build(f"{p['lod']}.{p['name']}_{'R' if side > 0 else 'L'}", P, groups[p['lod']], weld=p['weld'], pivot=piv, axis=ax)
            continue
        P = parts.setdefault(key, Part())
        P.grid(p['pts'], p['uc'], p['slot'], p['flip'], p['mirror'])
    # the parts modelled here, at their levels
    Wl = Part(); winglet(Wl, 30, 14); parts[('near', 'winglet_R')] = Wl; parts[('near', 'winglet_L')] = mirror_part(Wl)
    Wm = Part(); winglet(Wm, 12, 4); parts[('mid', 'winglet_R')] = Wm; parts[('mid', 'winglet_L')] = mirror_part(Wm)
    G = Part(); wheel(G, C['WHEELS']['main'], 24, 10); wheel(G, C['WHEELS']['nose'], 16, 8); parts[('near', 'gear')] = G
    D = Part(); doors(D, 'main', 3, 8); doors(D, 'nose', 2, 5); parts[('near', 'doors')] = D
    Rf = Part(); root_fairing(Rf, 24, 6); parts[('near', 'fairing')] = Rf
    Ff = Part(); fin_fillet(Ff, fin, 5); parts[('near', 'finFillet')] = Ff
    I = parts[('inside', 'tub')]; stick(I, 6, False)
    Pn = Part(); panel_face(Pn); parts[('inside', 'panel')] = Pn
    Ps = Part(); headrest_post(Ps, 6); parts[('inside', 'post')] = Ps
    Wf = Part(); wheel(Wf, C['WHEELS']['main'], 12, 5); parts[('mid', 'gear')] = Wf
    for (lod, name), P in sorted(parts.items()):
        build(f'{lod}.{name}', P, groups[lod], weld=name not in ('doors',))
    # the fuselage and its canopy: near (subdivided, the shell and its lip, the glass on the same edge), mid (the cage), far (closed)
    Sk, Gl = fuselage_cage(24, (10, 10, 16))
    body = build('near.fuselage', Sk, groups['near']); subdivide(body, SHELL['subdiv'])
    edge = opening(body); shell(body, edge)
    Se = Part(); seal(Se, edge); build('near.seal', Se, groups['near'])
    glass = build('glass.canopy', Gl, groups['glass']); subdivide(glass, SHELL['subdiv'])
    on_glass(glass)
    Sm, Gm = fuselage_cage(12, (4, 5, 9))
    build('mid.fuselage', Sm, groups['mid']); build('glassMid.canopy', Gm, groups['glassMid'])
    build('far.fuselage', fuselage_cage(6, (1, 1, 3), hole=False)[0], groups['far'])
    for lod in ('near', 'mid'):
        bake_ao(sorted((o for o in bpy.data.objects if o.parent == groups[lod] and o.type == 'MESH'), key=lambda o: o.name), skip=('frame',))

def cockpit():
    g = group('cockpit')
    parts = {}
    for p in S['cockpit']:
        P = parts.setdefault(p['name'], Part())
        P.grid(p['pts'], p['uc'], p['slot'], p['flip'], p['mirror'])
    Pn = Part(); panel_face(Pn); gauges(Pn, 24); parts['panel'] = Pn
    K = Part(); compass(K, 20); parts['compass'] = K
    H = Part(); knobs(H, 10); stick(H, 10); pedals(H); parts['hardware'] = H
    Ps = Part(); headrest_post(Ps, 8); parts['post'] = Ps
    Y = Part(); yaw_string(Y); parts['yaw'] = Y
    for name, P in sorted(parts.items()):
        build(f'cockpit.{name}', P, g, weld=name not in ('yaw',))

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_yup=True, export_apply=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_extras=True,
        export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False, export_attributes=False, export_vertex_color="NONE", export_image_format="NONE")

def clear():
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)

bpy.ops.wm.read_factory_settings(use_empty=True)
airframe(); export(OUT_AIR)
clear(); cockpit(); export(OUT_CK)
print('built', OUT_AIR, OUT_CK)
