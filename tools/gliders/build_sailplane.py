# Build the sailplane and its cockpit in headless Blender, from the spec tools/gliders/sailplane_spec.mjs writes (the airframe's
# surfaces sampled from the game's own figures, and the numbers of the parts modelled here), and export two GLBs (y up, metres):
#   the airframe: the levels near (with the inside seen through the glass), mid and far, the canopy's glass at near and mid; its
#                 moving parts (the ailerons, the airbrake plates) their own nodes with the hinge as the origin and its axis in extras
#   the cockpit:  the pilot's view of the cockpit (the instrument pod and its gauges, the compass on its post, the handles, the stick,
#                 the pedals, the seat, the yaw string), loaded only for the cockpit view
# A vertex carries its material (named for the game's slot, render/gliderMesh.js SLOT) and the UV map UC: the game's u and c (the
# shaders read them: the wing's span and chord, the hinge and door codes; stored with c flipped, as the glTF exporter flips v back).
# The same spec gives the same bytes: no randomness, every list in a fixed order.
#   Blender -b --factory-startup --python tools/gliders/build_sailplane.py -- <spec.json> <airframe.glb> <cockpit.glb>
import bpy, bmesh, json, sys, math
from mathutils import Vector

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

def sweep(P, path, r, seg, slot, u=0.0):
    """A round tube along a polyline, its rings carried by parallel transport (no twist)."""
    t0 = norm(sub(path[1], path[0])); e1, e2 = frame_of(t0); rings = []
    for k, p in enumerate(path):
        t = norm(sub(path[min(k + 1, len(path) - 1)], path[max(k - 1, 0)]))
        e1 = norm(sub(e1, mul(t, dot(e1, t)))); e2 = cross(t, e1)
        rings.append(circle(p, e1, e2, r, seg))
    P.ring_loft(rings, slot, lambda k, i: (u, 0), True, True)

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
    D, G, B = C['DOOR'], C['SAIL_GEAR'], C['BODY']
    half = G['door'][which]; z0 = C['WHEELS'][which]['z']; sec = C['bellySec'][which]
    yAt = lambda x: sec['yc'] - sec['low'] * max(0.0, 1 - (abs(x) / sec['a']) ** B['e']) ** (1 / B['e']) - D['gapM']
    for sx in (-1, 1):
        hx = sx * (half[0] - D['seamM']); hy = yAt(hx)
        pts = [[[sx * lerp(D['seamM'], half[0] - D['seamM'], i / nx), yAt(lerp(D['seamM'], half[0] - D['seamM'], i / nx)), z0 + lerp(-half[1], half[1], j / nz)] for i in range(nx + 1)] for j in range(nz + 1)]
        uc = [[[hx, D['code'] - hy] for _ in range(nx + 1)] for _ in range(nz + 1)]
        P.grid(pts, uc, 'sailBody', flip=sx < 0)

def frame_rails(P, seg):
    for rail in C['sills'] + [C['bow']]: sweep(P, rail, C['SILL']['frameR'], seg, 'frame', 1.0)

def stick(P, seg, grip=True):
    st = C['SEAT']['stick']
    tube(P, [st[0], C['stickFloor'], st[2] - 0.05], st, 0.012, seg, 'frame', cap0=True)
    if grip:
        g0, g1 = [st[0], st[1] - 0.06, st[2]], [st[0], st[1] + 0.05, st[2]]
        lathe(P, g0, g1, 0.021, [[0, 0.75], [0.1, 0.95], [0.5, 1.0], [0.8, 0.98], [0.9, 0.85], [0.97, 0.5], [1, 0]], seg, 'frame', 0)

def panel_face(P):
    """The instrument pod's black face (slot panel): a fan from its foot's middle to its outline (the shroud's, in the face's plane),
    and under it the cockpit's white cross tube from wall to wall (slot frame, u 1: the gelcoat)."""
    Pn = C['panel']; z, y0 = Pn['z'], Pn['y0']
    c = P.pt([0, y0, z]); ids = [P.pt([x, y, z]) for x, y in Pn['outline']]
    for k in range(len(ids) - 1): P.face([c, ids[k + 1], ids[k]], 'panel', [(0, 0)] * 3)
    r = 0.012
    tube(P, [-Pn['w'], y0 - r, z + 0.01], [Pn['w'], y0 - r, z + 0.01], r, 10, 'frame', 1.0, True, True)

def gauges(P, seg):
    """Each round instrument's bezel: a black ring standing PANEL_POD.bezelM proud of the face round its glass."""
    R, Pn = C['PANEL_POD'], C['panel']
    for x, y, r in R['gauges']:
        o = [x, y, Pn['z'] + R['bezelM'] / 2]
        torus(P, o, [0, 0, 1], r + R['bezelR'], R['bezelR'], seg, 6, 'frame', 0.0)

def compass(P, seg):
    """The compass on its post over the pod: the post from the pod's top, the black housing (u 2) with its bezel round the bowl, and the domed face
    toward the pilot (u, c across it: the shader's card)."""
    K = C['COMPASS']; base = C['compassBase']; t = math.radians(K['tiltDeg'])
    top = add(base, [0, K['postM'], 0])
    tube(P, add(base, [0, -0.01, 0]), top, K['postR'], seg, 'compass', 2.0)
    ax = [0, math.cos(t), math.sin(t)]; o = add(top, mul(ax, K['r'] * 0.3))
    e1 = [1, 0, 0]; e2 = [0, math.sin(t), -math.cos(t)]
    # the housing: a squared box round the bowl, open toward the pilot
    hw = K['r'] * K['box']; rings = []
    for d in (0.0, K['depth']):
        rings.append([add(add(o, mul(ax, -d)), add(mul(e1, hw * sp(math.cos(2 * math.pi * i / seg), 6)), mul(e2, hw * sp(math.sin(2 * math.pi * i / seg), 6)))) for i in range(seg)])
    P.ring_loft(rings, 'compass', lambda k, i: (2.0, 0), False, True)
    # its front: a flat black bezel from the housing's square edge in to just round the bowl's rim (its own edge, so the dome keeps
    # its normals), facing the pilot
    P.ring_loft([rings[0], [add(o, add(mul(e1, 1.03 * K['r'] * math.cos(2 * math.pi * i / seg)), mul(e2, 1.03 * K['r'] * math.sin(2 * math.pi * i / seg)))) for i in range(seg)]],
        'compass', lambda k, i: (2.0, 0))
    # the domed glass over the card
    n = seg; ids = [P.pt(add(o, mul(ax, K['r'] * 0.45)))]
    for i in range(n):
        a = 2 * math.pi * i / n
        ids.append(P.pt(add(o, add(mul(e1, K['r'] * math.cos(a)), mul(e2, K['r'] * math.sin(a))))))
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * ((i + 1) % n) / n
        P.face([ids[0], ids[1 + i], ids[1 + (i + 1) % n]], 'compass', [(0, 0), (math.cos(a0), math.sin(a0)), (math.cos(a1), math.sin(a1))])

def knobs(P, seg):
    for k in C['KNOBS']:
        tube(P, k['from'], k['to'], k['lever'], 6, 'frame')
        d = norm(sub(k['to'], k['from'])); e = add(k['to'], mul(d, k['knob'][1]))
        lathe(P, k['to'], e, k['knob'][0], C['KNOB_SHAPE'][k['code']], seg, 'knob', C['KNOB_CODE'][k['code']])
        if k.get('tee'):   # the tow release's T: a bar across the knob's end
            t = k['tee']; e1, e2 = frame_of([1, 0, 0]); code = C['KNOB_CODE'][k['code']]
            P.ring_loft([circle(add(e, [x, 0, 0]), e1, e2, t[1], seg) for x in (-t[0], t[0])], 'knob', lambda a, i: (code, 1.0), True, True)

def pedals(P):
    Pd = C['PEDALS']
    for sx in (-1, 1):
        x = sx * Pd['x']
        tube(P, [x, C['pedalFloor'], Pd['z'] + 0.04], [x, Pd['y'], Pd['z']], 0.008, 6, 'frame')
        e2 = norm([0, 1, 0.3]); disc(P, [x, Pd['y'], Pd['z']], [1, 0, 0], e2, Pd['w'] / 2, Pd['h'] / 2, 16, 'fitting', ex=5)

def yaw_string(P):
    """The red wool on the glass ahead of the pilot: a strip lying aft along the pane from its taped end (u 0) to its free end
    (u 1); the shader streams it in the airflow and swings it with the slip."""
    Y = C['YAW_STRING']; L = C['yaw']; n = len(L) - 1; up = [0, 1, 0]
    ids = []
    for k, p in enumerate(L):
        ids.append((P.pt(add(p, [-Y['w'] / 2, 0, 0])), P.pt(add(p, [Y['w'] / 2, 0, 0]))))
    for k in range(n):
        a, b = ids[k], ids[k + 1]
        P.face([a[0], b[0], b[1], a[1]], 'wool', [(k / n, 0), ((k + 1) / n, 0), ((k + 1) / n, 0), (k / n, 0)])
    # the tape over its end
    p = L[0]; tw = Y['tapeM']
    P.face([P.pt(add(p, [-tw, 0.0005, -tw])), P.pt(add(p, [-tw, 0.0005, tw])), P.pt(add(p, [tw, 0.0005, tw])), P.pt(add(p, [tw, 0.0005, -tw]))], 'frame', [(0, 0)] * 4)

def headrest_post(P, seg):
    """The headrest's post from the seat shell's top to the pad (slot seat, u its part)."""
    tube(P, C['post'][0], C['post'][1], C['SEAT_BACK']['post']['r'], seg, 'seat', C['SEAT_BACK']['post']['u'])

# ── the airframe ──
def airframe():
    groups = {n: group(n) for n in ('near', 'inside', 'mid', 'far', 'glass', 'glassMid')}
    parts = {}
    for p in S['patches']:
        key = (p['lod'], p['name'])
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
    F = Part(); frame_rails(F, 8); parts[('near', 'frame')] = F
    I = parts[('inside', 'tub')]; stick(I, 6, False)
    Pn = Part(); panel_face(Pn); parts[('inside', 'panel')] = Pn
    Ps = Part(); headrest_post(Ps, 6); parts[('inside', 'post')] = Ps
    Wf = Part(); wheel(Wf, C['WHEELS']['main'], 12, 5); parts[('mid', 'gear')] = Wf
    for (lod, name), P in sorted(parts.items()):
        build(f'{lod}.{name}', P, groups[lod], weld=name not in ('doors',))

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
