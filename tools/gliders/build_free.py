# Build the free-flight crafts in headless Blender, from the spec tools/gliders/free_spec.mjs writes (the sail's and the helmet's
# surfaces sampled from the game's figures, and the figures of the parts modelled here), and export each as a GLB (y up, metres) with
# the groups the game draws: near, proxy (the pilot's stand-in, drawn while the figure is not), mid and far.
#   the hang glider: the sail (its batten pockets raised over the top surface), the nose cone and the keel pocket as smooth cloth
#     bodies, the keel, the control frame's streamlined downtubes and basetube (aerofoil sections, end plugs, the moulded corner
#     brackets and the apex bracket with their bolts), the hang strap, the carabiner and the suspension straps, the harness's pod as
#     one cloth bag over the posed figure (spanning its hollows, its rings blended smooth along it; its folds, zips and webbing are the
#     shader's, which moves its skin), the helmet
# Each face carries its material (named for the game's slot, render/gliderMesh.js SLOT) and the UV map UC (the game's u and c); the
# near level's ambient occlusion is baked (rays against the craft itself) into the second UV map's u.
# The same spec gives the same bytes: no randomness, every list in a fixed order.
#   Blender -b --factory-startup --python tools/gliders/build_free.py -- hang <spec.json> <out.glb>
import bpy, bmesh, json, sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gliderlib import *

argv = sys.argv[sys.argv.index('--') + 1:]
KIND, S, OUT = argv[0], json.load(open(argv[1])), argv[2]
C = S['consts']
AO = {'rays': 40, 'reachM': 0.5, 'liftM': 0.002}

def surf_ring(o, e1, e2, a, b, n, e=2.0, phase=0.0):
    """A superellipse ring round o (half sizes a along e1, b along e2, power e)."""
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n + phase
        out.append(add(o, add(mul(e1, a * sp(math.cos(t), e)), mul(e2, b * sp(math.sin(t), e)))))
    return out

def cap(P, o, ring, slot, out_dir, uc=(0, 0)):
    """A fan closing a ring on the point o (the plug's centre on the tube's axis)."""
    c = P.pt(o); ids = [P.pt(p) for p in ring]; n = len(ids)
    for i in range(n):
        j = (i + 1) % n
        a, b = ids[i], ids[j]
        nrm = cross(sub(ring[i], o), sub(ring[j], o))
        tri = [a, b, c] if dot(nrm, out_dir) > 0 else [b, a, c]
        P.face(tri, slot, [uc, uc, uc])

def aerofoil(n, a, b):
    """A streamlined tube's section: its chord 2a along e1 (the leading edge at −a, rounded; the trailing edge at +a, fine), its
    thickness 2b; n points round it, cosine-spaced to both edges."""
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n; c = (1 - math.cos(t)) / 2                      # 0 the leading edge … 1 the trailing edge … 0
        th = 5 * 0.2 * (0.2969 * math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4) / 0.1   # NACA 00xx, 1 at its fullest
        out.append((-a + 2 * a * c, b * th * (1 if t < math.pi else -1)))
    return out

def streamlined(P, a0, b0, half, seg, slot, plug_slot=None, fore=(0, 0, -1), along=1):
    """A streamlined tube from a0 to b0 (half: its section's half chord and half thickness), its chord along fore (the flight), in
    along lengths (rings between them carry the baked occlusion down the tube), each end closed by its moulded plug (a fan on the
    axis point)."""
    ax = norm(sub(b0, a0)); e1 = norm(sub(fore, mul(ax, dot(fore, ax)))); e1 = mul(e1, -1); e2 = cross(ax, e1)
    sec = aerofoil(seg, half[0], half[1])
    ring = lambda o: [add(o, add(mul(e1, x + 0.3 * half[0]), mul(e2, y))) for x, y in sec]
    rings = [ring([a0[k] + (b0[k] - a0[k]) * q / along for k in range(3)]) for q in range(along + 1)]
    r0, r1 = rings[0], rings[-1]
    P.ring_loft(rings, slot)
    if plug_slot:
        cap(P, a0, r0, plug_slot, mul(ax, -1)); cap(P, b0, r1, plug_slot, ax)

def bolt(P, o, ax, r, h, slot):
    """A hex bolt head standing h proud along ax, r across its flats' corners."""
    e1, e2 = frame_of(ax); top = add(o, mul(ax, h))
    r0 = circle(o, e1, e2, r, 6); r1 = circle(top, e1, e2, r, 6)
    P.ring_loft([r0, r1], slot); cap(P, top, r1, slot, ax)

def block(P, o, ex, ey, ez, half, slot, e=6.0, rows=4, n=16):
    """A moulded block (a rounded box: superellipse sections along ez) centred on o, half sizes half (along ex, ey, ez)."""
    rings = []
    for k in range(rows + 1):
        t = -1 + 2 * k / rows; s = max(0.0, 1 - abs(t) ** e) ** (1 / e)
        rings.append(surf_ring(add(o, mul(ez, half[2] * t)), ex, ey, half[0] * max(s, 0.25), half[1] * max(s, 0.25), n, e))
    P.ring_loft(rings, slot, close0=True, close1=True)

def strap(P, pts, w, t, slot, up, u=0.0):
    """Flat webbing along the points (w wide across, t thick along up: its face lies on a body whose outward normal is up)."""
    rings = []
    for i, p in enumerate(pts):
        d = norm(sub(pts[min(i + 1, len(pts) - 1)], pts[max(i - 1, 0)])); nrm = norm(sub(up(p, i), mul(d, dot(up(p, i), d)))); x = cross(d, nrm)
        rings.append([add(p, add(mul(x, sx * w / 2), mul(nrm, sy * t / 2))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    P.ring_loft(rings, slot, lambda k, i: (u, 0), True, True)

def catmull(rows, t):
    """The stations' values blended smooth at t (0 … len − 1) along them (a Catmull-Rom spline, the ends held)."""
    n = len(rows); i = min(n - 2, int(math.floor(t))); f = t - i
    p0, p1, p2, p3 = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(n - 1, i + 2)]
    return {k: 0.5 * (2 * p1.get(k, 0) + (-p0.get(k, 0) + p2.get(k, 0)) * f + (2 * p0.get(k, 0) - 5 * p1.get(k, 0) + 4 * p2.get(k, 0) - p3.get(k, 0)) * f * f
                     + (-p0.get(k, 0) + 3 * p1.get(k, 0) - 3 * p2.get(k, 0) + p3.get(k, 0)) * f ** 3) for k in ('x', 'y', 'a', 'b', 'e', 'g', 'z')}

def loft_ring(st, n):
    """A station's ring (render/gliderMesh.js meshBuilder loft's rule): a superellipse, its underside drawn up along the middle by g."""
    out = []; e = st['e'] or 2.5
    for i in range(n):
        t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t)
        x = st['a'] * sp(c, e); g = st['g'] * max(0.0, -s) * math.exp(-((x / (0.4 * st['a'])) ** 2)) if st['a'] > 0 else 0.0
        out.append([st['x'] + x, st['y'] + st['b'] * sp(s, e) + g, st['z']])
    return out

def round_u(i, n):
    """A ring point's place round the body (loft_ring's i of n): its angle from the top's centre line as a share of a half turn,
    signed by its side (0 the top, 0.5 the flank, ±1 the belly's centre)."""
    d = (2 * math.pi * i / n - math.pi / 2 + math.pi) % (2 * math.pi) - math.pi
    return -d / math.pi

def smooth_loft(P, stations, n, per, slot, slot_at=None, uv=False):
    """A cloth body through the stations (each { z, y, a, b, e, g }), per rows a gap on a smooth spline, closed at both ends; slot_at(k,
    i) picks a face's slot by the station k its row starts from. uv: each corner's u its place round the body (round_u; a face across
    the belly's centre line unwrapped past 1, so its seams and panels run along the cloth and never across a face) and c its row's
    share of the length; else (0, 0)."""
    S0 = [dict(st, x=st.get('x', 0), g=st.get('g', 0), e=st.get('e', 2.5)) for st in stations]
    rows = [catmull(S0, k / per) for k in range((len(S0) - 1) * per + 1)]
    rings = [loft_ring(r, n) for r in rows]; ids = [[P.pt(p) for p in r] for r in rings]; K = len(rings) - 1
    def uc(k, i, j):
        if not uv: return (0, 0)
        a, b = round_u(i, n), round_u(j, n)
        if abs(a - b) > 1: a, b = (a + 2 if a < 0 else a), (b + 2 if b < 0 else b)
        return (a, k / K)
    for k in range(K):
        for i in range(n):
            j = (i + 1) % n; s = slot_at(k // per, i) if slot_at else slot
            ui, uj = uc(k, i, j), uc(k, j, i)
            P.face([ids[k][i], ids[k][j], ids[k + 1][j], ids[k + 1][i]], s, [ui, uj, (uj[0], (k + 1) / K if uv else 0), (ui[0], (k + 1) / K if uv else 0)])
    for at, d in ((0, -1), (K, 1)):
        c = P.pt(mul([sum(p[q] for p in rings[at]) for q in range(3)], 1 / n))
        for i in range(n):
            j = (i + 1) % n; ui, uj = uc(at, i, j), uc(at, j, i)
            P.face([ids[at][j], ids[at][i], c] if d < 0 else [ids[at][i], ids[at][j], c], slot, [uj, ui, ui] if d < 0 else [ui, uj, ui])

def pod_envelope(stations):
    """The harness pod's cloth as one bag over the posed figure's stations: at each station the outline of its neighbours' (its top,
    its belly and its width the fullest of the three), so the cloth spans the waist and the backs of the knees as a pod's does instead
    of pinching into each hollow (a stack of segments); the ends and the tail kept as they are."""
    out = []
    for i, st in enumerate(stations):
        if i < 2 or i >= len(stations) - 3: out.append(dict(st)); continue
        nb = stations[i - 1:i + 2]
        top = max(q['y'] + q['b'] for q in nb); low = min(q['y'] - q['b'] for q in nb)
        out.append(dict(st, y=(top + low) / 2, b=(top - low) / 2, a=max(q['a'] for q in nb)))
    return out

def patches(groups):
    parts = {}
    for p in S['patches']:
        Q = parts.setdefault((p['lod'], p['name']), Part())
        Q.grid(p['pts'], p['uc'], p['slot'], p['flip'], p['mirror'])
    return parts

def limbs(P, seg):
    for s, a, b, ra, rb in C['limbs']: tube(P, a, b, (ra + rb) / 2, seg, s)

# ── the hang glider ──
def hang():
    H, F = C['HANG'], C['FRAME']
    groups = {n: group(n) for n in ('near', 'proxy', 'mid', 'far')}
    parts = patches(groups)
    top = lambda s: [s * F['top'][0], F['top'][1], F['top'][2]]
    base = lambda s: [s * F['base'][0], F['base'][1], F['base'][2]]
    keel = ([0, H['keelY'] - 0.02, H['noseZ'] + 0.02], [0, H['keelY'] - 0.02, H['noseZ'] + H['keelM']])
    # ── near: the frame ──
    Fr = Part()
    kz = lambda q: [0, keel[0][1], keel[0][2] + (keel[1][2] - keel[0][2]) * q / 6]
    for q in range(6): tube(Fr, kz(q), kz(q + 1), 0.026, 16, 'tube', cap0=q == 0, cap1=q == 5)
    tube(Fr, [0, H['keelY'] - 0.03, H['noseZ'] - 0.02], [0, H['keelY'] - 0.03, H['noseZ'] + 0.12], 0.026, 12, 'fitting', cap0=True, cap1=True, r1=0.012)
    for s in (1, -1):
        streamlined(Fr, top(s), base(s), F['dt'], 16, 'tube', 'fitting', along=4)
    streamlined(Fr, base(-1), base(1), F['bt'], 16, 'carbon', along=4)
    for s in (1, -1):
        b = base(s); ax = [s, 0, 0]
        cap(Fr, b, [add(b, [0, y, x]) for x, y in [(xx + 0.3 * F['bt'][0], yy) for xx, yy in aerofoil(16, F['bt'][0], F['bt'][1])]], 'fitting', ax)
        # the corner bracket: a moulded block round the junction, its two bolts through the downtube and the basetube
        block(Fr, [s * (F['base'][0] + 0.004), F['base'][1] + 0.005, F['base'][2]], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.042, 0.03, 0.026], 'fitting')
        for o, ax2 in (([s * (F['base'][0] + 0.004), F['base'][1] + 0.005, F['base'][2] - 0.026], [0, 0, -1]), ([s * (F['base'][0] + 0.004), F['base'][1] + 0.005, F['base'][2] + 0.026], [0, 0, 1])):
            bolt(Fr, o, ax2, 0.007, 0.005, 'fitting')
    # the apex bracket under the keel: its block, the side plates down to the downtubes' tops, the bolt through them
    block(Fr, [0, H['keelY'] - 0.05, -0.02], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.04, 0.03, 0.1], 'fitting')
    for s in (1, -1):
        t = top(s); block(Fr, [s * 0.035, (t[1] + H['keelY'] - 0.05) / 2, t[2]], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.006, 0.035, 0.03], 'fitting')
        bolt(Fr, [s * 0.041, (t[1] + H['keelY'] - 0.05) / 2, t[2]], [s, 0, 0], 0.008, 0.006, 'fitting')
    parts[('near', 'frame')] = Fr
    # ── near: the nose cone and the keel pocket, cloth bodies ──
    Cl = Part()
    smooth_loft(Cl, [{'z': H['noseZ'] + r[0], 'y': H['keelY'] + r[1], 'a': r[2], 'b': r[3], 'e': 2.2} for r in C['NOSE']], 16, 3, 'dacronLE')
    smooth_loft(Cl, [{'z': r[0], 'y': H['keelY'] + r[1], 'a': r[2], 'b': r[3], 'e': 2.4} for r in C['KEEL_POCKET']], 12, 3, 'dacronTE')
    parts[('near', 'cloth')] = Cl
    # ── near: the harness ──
    Pd = Part(); n = C['POD_ROUND']
    smooth_loft(Pd, pod_envelope(C['POD']), n, C['POD_SUB'], 'pod', lambda k, i: 'chute' if 2 <= k <= 3 and 16 * n <= i * 24 <= 20 * n else 'pod', uv=True)
    parts[('near', 'pod')] = Pd
    # the hang: the main strap and its slack backup from the hang loop to the carabiner over the pilot's back, the carabiner, the
    # harness's four suspension straps from it to the pod's shoulders and hips
    K = C['HANG_PT']['carabiner']; Hs = Part(); top0 = [0, H['keelY'] - 0.07, 0.0]
    up_x = lambda p, i: [1, 0, 0]
    strap(Hs, [[0.006, top0[1], top0[2]], [0.006, K[1] + 0.03, K[2]]], 0.025, 0.003, 'strap', up_x)
    slack = [-0.014, (top0[1] + K[1]) / 2, K[2] + 0.05]
    strap(Hs, [[-0.012, top0[1], top0[2]], slack, [-0.012, K[1] + 0.03, K[2]]], 0.025, 0.003, 'strap', up_x)
    rk = [[K[0], K[1] + 0.035 * math.cos(2 * math.pi * i / 12), K[2] + 0.022 * math.sin(2 * math.pi * i / 12)] for i in range(13)]
    for i in range(12): tube(Hs, rk[i], rk[i + 1], 0.0055, 6, 'carabiner')
    for end in C['HANG_PT']['suspension']:
        for sx in (1, -1): strap(Hs, [[0.004 * sx, K[1] - 0.03, K[2]], [sx * end[0], end[1], end[2]]], 0.022, 0.003, 'strap', lambda p, i: [0, 0, 1])
    parts[('near', 'hang')] = Hs
    # ── proxy ──
    Px = Part(); limbs(Px, 8); parts[('proxy', 'limbs')] = Px
    # ── mid ──
    Fm = Part(); tube(Fm, keel[0], keel[1], 0.026, 4, 'tube')
    for s in (1, -1): streamlined(Fm, top(s), base(s), F['dt'], 4, 'tube')
    streamlined(Fm, base(-1), base(1), F['bt'], 4, 'carbon')
    smooth_loft(Fm, [st for k, st in enumerate(pod_envelope(C['POD'])) if k % 2 == 0 or k == len(C['POD']) - 1], 8, 1, 'pod', uv=True)
    limbs(Fm, 4); parts[('mid', 'frame')] = Fm
    # ── far ──
    Ff = Part()
    for s in (1, -1): tube(Ff, top(s), base(s), F['dt'][0], 3, 'tube')
    tube(Ff, base(-1), base(1), F['bt'][0], 3, 'carbon')
    smooth_loft(Ff, [C['POD'][1], C['POD'][5], C['POD'][9], C['POD'][13]], 4, 1, 'pod', uv=True)
    parts[('far', 'frame')] = Ff
    for (lod, name), P in sorted(parts.items()): sharpen_folds(build(f'{lod}.{name}', P, groups[lod]))
    bake_near(groups)

def sharpen_folds(ob):
    """Each triangle whose smooth normal turns against it (a sliver of a folded quad, a fold folded back) keeps its own normal: its edges
    marked sharp, so every triangle faces the way its vertices' normals point (the shader lights the front face)."""
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='FIXED', ngon_method='BEAUTY')   # the triangles drawn, so each one is checked
    bm.to_mesh(me); bm.free()
    for _ in range(3):
        cn = me.corner_normals; bad = set()
        for p in me.polygons:
            if any(p.normal.dot(cn[i].vector) < 0.05 for i in p.loop_indices): bad.update(p.edge_keys)
        if not bad: return
        sharp = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
        for e in me.edges:
            if e.key in bad: sharp.data[e.index].value = True
        me.update()

def bake_near(groups):
    """The near level's occlusion, the helmet left out (it is drawn in the head's own frame, not where it sits in the craft's)."""
    bake_ao(sorted((o for o in bpy.data.objects if o.parent == groups['near'] and o.type == 'MESH' and o.name != 'near.helmet'), key=lambda o: o.name), AO)

bpy.ops.wm.read_factory_settings(use_empty=True)
{'hang': hang}[KIND]()
export(OUT)
print('built', KIND, OUT)
