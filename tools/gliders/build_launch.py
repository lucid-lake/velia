# Build the hill launch's props in headless Blender, from the spec tools/gliders/launch_spec.mjs writes, and export them as one GLB
# (y up, metres) with a group a piece the game places (render/launchSite.js):
#   ramp     the timber deck in its own frame (its top's middle at the origin, falling deg down toward −z over m of ground): boards across it
#            with a finger's gap, each its own tone of weathered timber and a few mm off its neighbours' ends; three joists under them;
#            a fascia board each side and across the lip; a rail each side (posts every few m, a top rail and a mid rail)
#   post     a square timber post 1 m tall (the game scales it to the slope); footing: its concrete pad; beam: a 1 m brace along x
#   pole     the windsock's galvanised mast on its footing, its swivel collar at the top
#   sock     the swivel's arm and the hoop, and the cloth cone flown toward −z from the hoop: bands of orange and white, rings at
#            the bands' seams (the game bends and fills it from the wind: render/launchSite.js sockPose)
#   carA..C  the cars on their wheels (the tyres' bottoms at y 0, the nose toward −z): each body lofted from sections along it (the
#            sill, the door, the belt, the side glass, the roof's edge, the roof or the hood), the wheel arches cut into its sill
#            round each wheel, glass in the side windows between the pillars and in the windshield and the tailgate's window, black
#            cladding low on an estate's and an SUV's flanks; four tyres with alloy rims, head and tail lamps, mirrors, roof rails and
#            two crossbars; on the estate's bars a hang glider's bag, by the SUV's tailgate a paraglider's rucksack
# Each face carries its material (the name the game's LAUNCH_LOOK colours) and the UV map UC (unused: 0); the ambient occlusion
# (rays against the piece itself) is baked into the second UV map's u. The same spec gives the same bytes: no randomness (the
# boards' tones and offsets come from a fixed hash), every list in a fixed order.
#   Blender -b --factory-startup --python tools/gliders/build_launch.py -- <spec.json> <out.glb>
import bpy, json, sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gliderlib import *

argv = sys.argv[sys.argv.index('--') + 1:]
S, OUT = json.load(open(argv[0])), argv[1]
C = S['consts']
AO = {'rays': 32, 'reachM': 0.6, 'liftM': 0.003}
Z = (0, 0)

def hsh(i, k=0):   # a fixed hash in 0..1
    x = math.sin(i * 127.1 + k * 311.7) * 43758.5453
    return x - math.floor(x)

def ring(P, *a):
    """gliderlib's torus, its faces turned to face out (its own wind inward)"""
    n0 = len(P.f); torus(P, *a)
    P.f[n0:] = [(idx[::-1], s, uc[::-1]) for idx, s, uc in P.f[n0:]]

def box(P, c, ex, ey, ez, slot):
    """A box round c, its half axes ex, ey, ez (game frame vectors), its faces outward."""
    corner = lambda a, b, d: add(c, add(mul(ex, a), add(mul(ey, b), mul(ez, d))))
    ids = {}
    for a in (-1, 1):
        for b in (-1, 1):
            for d in (-1, 1): ids[(a, b, d)] = P.pt(corner(a, b, d))
    for axis in range(3):
        for sgn in (-1, 1):
            q = []
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]; k[axis] = sgn; k[(axis + 1) % 3] = u; k[(axis + 2) % 3] = v
                q.append(ids[tuple(k)])
            if sgn < 0: q = q[::-1]
            P.face(q, slot, [Z, Z, Z, Z])

def seg_box(P, a, b, w, h, slot, up=(0, 1, 0)):
    """A beam from a to b: w wide across, h deep along up (kept square to the run)."""
    d = sub(b, a); L = math.sqrt(dot(d, d)); ax = mul(d, 1 / L)
    side = norm(cross(ax, up)); u = cross(side, ax)
    box(P, mul(add(a, b), 0.5), mul(ax, L / 2), mul(u, h / 2), mul(side, w / 2), slot)

# ── the ramp ──
def ramp():
    D, R = C['deck'], C['ramp']; t = math.radians(R['deg']); L = R['m'] / math.cos(t)   # m: the deck's run over the ground
    fwd = [0, -math.sin(t), -math.cos(t)]; nrm = [0, math.cos(t), -math.sin(t)]   # down the deck; the deck's up
    at = lambda s, x, h: add(add(mul(fwd, s), [x, 0, 0]), mul(nrm, h))
    P = Part(); pitch = D['boardM'] + D['gapM']; n = int(L / pitch)
    tones = ['timberA', 'timberB', 'timberC']
    for i in range(n):
        s0 = i * pitch + D['gapM'] / 2; s = s0 + D['boardM'] / 2
        jitter = (hsh(i, 1) - 0.5) * 0.03; w = D['halfW'] - 0.004 * hsh(i, 2)
        box(P, at(s, jitter, -D['thickM'] / 2), mul(fwd, D['boardM'] / 2), mul(nrm, D['thickM'] / 2), [w, 0, 0], tones[int(hsh(i, 3) * 3) % 3])
    jw, jh = D['joist']
    for x in D['joists']:
        box(P, at(L / 2, x, -D['thickM'] - jh / 2), mul(fwd, L / 2), mul(nrm, jh / 2), [jw / 2, 0, 0], 'timberDark')
    fw, fh = D['fascia']
    for sgn in (-1, 1):
        box(P, at(L / 2, sgn * (D['halfW'] + fw / 2), -fh / 2 + 0.01), mul(fwd, L / 2 + fw), mul(nrm, fh / 2), [fw / 2, 0, 0], 'timberDark')
    box(P, at(L + fw / 2, 0, -fh / 2 + 0.01), mul(fwd, fw / 2), mul(nrm, fh / 2), [D['halfW'] + fw, 0, 0], 'timberDark')   # the lip's board
    # the rails: posts upright (plumb, not square to the deck), the rails along the deck's slope at their heights over it
    Rl = C['deck']['rail']; n_post = max(1, round(L / Rl['every']))
    for k in range(n_post + 1):
        s = 0.05 + (L - 0.1) * k / n_post
        for sgn in (-1, 1):
            foot = at(s, sgn * Rl['x'], -fh + 0.02); top = add(at(s, sgn * Rl['x'], 0), [0, Rl['top'], 0])
            box(P, mul(add(foot, top), 0.5), [Rl['post'] / 2, 0, 0], [0, (top[1] - foot[1]) / 2, 0], [0, 0, Rl['post'] / 2], 'timberDark')
    for sgn in (-1, 1):
        for hh, w, d in ((Rl['top'] + 0.02, 0.12, 0.04), (Rl['mid'], 0.1, 0.03)):
            a = add(at(0, sgn * Rl['x'], 0), [0, hh, 0]); b = add(at(L, sgn * Rl['x'], 0), [0, hh, 0])
            if w == 0.12: seg_box(P, a, b, w, d, 'timberA', up=(0, 1, 0))
            else: seg_box(P, add(a, [sgn * (Rl['post'] / 2 + 0.012), 0, 0]), add(b, [sgn * (Rl['post'] / 2 + 0.012), 0, 0]), 0.025, w, 'timberA', up=(0, 1, 0))
    return [P]

def post():
    W = C['post']['w']; P = Part()
    box(P, [0, 0.5, 0], [W / 2, 0, 0], [0, 0.5, 0], [0, 0, W / 2], 'timberDark')
    return [P]

def footing():
    f, h = C['post']['foot']; P = Part()
    box(P, [0, h / 2 - h * 0.6, 0], [f, 0, 0], [0, h / 2, 0], [0, 0, f], 'concrete')
    return [P]

def beam():
    t, d = C['post']['brace']; P = Part()
    box(P, [0.5, 0, 0], [0.5, 0, 0], [0, d / 2, 0], [0, 0, t / 2], 'timberDark')
    return [P]

# ── the windsock ──
def pole():
    K = C['sock']; P = Part(); H = K['poleH']
    tube(P, [0, -0.3, 0], [0, H - 0.05, 0], K['poleR'], 12, 'steel', cap1=True)
    tube(P, [0, H - 0.12, 0], [0, H + 0.02, 0], K['poleR'] * 1.7, 12, 'steel', cap0=True, cap1=True)   # the swivel's collar
    box(P, [0, -0.05, 0], [0.22, 0, 0], [0, 0.1, 0], [0, 0, 0.22], 'concrete')
    return [P]

def sock():
    K = C['sock']; P = Part(); arm, L, n = K['armM'], K['L'], K['around']
    rings = []; nb = K['bands'] * K['perBand']
    for k in range(nb + 1):
        s = k / nb; r = K['r0'] + (K['r1'] - K['r0']) * s
        rings.append(circle([0, 0, -arm - L * s], [1, 0, 0], [0, 1, 0], r, n))
    ids = [[P.pt(p) for p in r] for r in rings]
    for k in range(nb):
        band = 'sockOrange' if (k // K['perBand']) % 2 == 0 else 'sockWhite'
        for i in range(n):
            j = (i + 1) % n
            P.face([ids[k][i], ids[k + 1][i], ids[k + 1][j], ids[k][j]], band, [Z, Z, Z, Z])
    Q = Part()   # the hoop (a steel ring round the mouth) and the arm from the swivel to its top and its bottom
    ring(Q, [0, 0, -arm], [0, 0, 1], K['r0'] + 0.006, 0.009, 20, 6, 'steel')
    tube(Q, [0, 0, 0], [0, K['r0'], -arm], 0.012, 6, 'steel')
    tube(Q, [0, 0, 0], [0, -K['r0'], -arm], 0.012, 6, 'steel')
    return [P, Q]

# ── the cars ──
def car(c):
    P = Part(); L, hw, R = c['L'], c['halfW'], c['wheelR']
    axles = [c['front'], c['front'] + c['wheelbase']]
    sill = 0.24 if c['clad'] else 0.2
    arch = R + 0.06
    def y0(d):   # the body's bottom: the sill, cut up round each wheel's arch
        y = sill + (0.12 if d < 0.25 or d > L - 0.3 else 0) * 0.5
        for a in axles:
            dd = abs(d - a)
            if dd < arch: y = max(y, R + math.sqrt(arch * arch - dd * dd) * 0.98)
        return y
    def top(d):   # the hood, the windshield, the roof, the tailgate's window and the tail
        if d < 0.12: return c['hood'] - 0.22 + 0.22 * math.sqrt(d / 0.12)
        if d < c['cowl']: return c['hood'] + 0.04 * (d - 0.12) / (c['cowl'] - 0.12)
        if d < c['wsTop']: u = (d - c['cowl']) / (c['wsTop'] - c['cowl']); return c['hood'] + 0.04 + (c['roof'] - c['hood'] - 0.04) * (math.sin(u * math.pi / 2) ** 0.8)
        if d < c['roofEnd']: u = (d - c['wsTop']) / (c['roofEnd'] - c['wsTop']); return c['roof'] + 0.025 * math.sin(u * math.pi) - 0.03 * u
        u = (d - c['roofEnd']) / (L - c['roofEnd']); return c['roof'] - 0.03 - (c['roof'] - c['belt'] - 0.08) * (u ** 1.4)
    def belt(d): return c['belt'] + 0.04 * d / L if d > c['cowl'] - 0.1 else min(top(d) - 0.05, c['belt'])
    def width(d):   # the plan's rounded nose and tail
        e = min(d / 0.45, (L - d) / 0.35, 1.0); return hw * (0.86 + 0.14 * math.sqrt(max(e, 0)))
    green = lambda d: c['cowl'] < d < L - 0.02 and top(d) - belt(d) > 0.12
    ds = sorted(set([round(x * 0.1, 4) for x in range(int(L * 10) + 1)] + [L] + [round(a + o, 4) for a in axles for o in (-arch, -arch * 0.6, 0, arch * 0.6, arch)]
              + [c['cowl'], c['wsTop'], c['roofEnd']] + [round(p + o, 4) for p in c['pillars'] for o in (-0.05, 0.05)]))
    ds = [d for d in ds if 0 <= d <= L]
    rings = []
    for d in ds:
        w, yb, yt, b0 = width(d), belt(d), top(d), y0(d)
        wt = w - (c['tumble'] if green(d) else 0.05)
        z = -L / 2 + d
        half = [(0, b0), (w - 0.07, b0), (w, b0 + 0.07), (w, b0 + (yb - b0) * 0.5), (w - 0.012, yb), (wt, yt - 0.06), (wt - 0.08, yt), (0, yt + 0.01)]
        right = [[x, y, z] for x, y in half]; left = [[-x, y, z] for x, y in half[-2:0:-1]]
        rings.append(right + left)
    segs = len(rings[0])
    ids = [[P.pt(p) for p in r] for r in rings]
    def slot_of(k, i, dm):
        j = i if i < 7 else segs - 1 - i   # the right half's segment the left's mirrors (0 bottom … 6 the roof's middle)
        if j == 0: return 'trim'
        if j == 1: return 'trim' if c['clad'] else c['paint']
        if j == 4 and green(dm) and c['cowl'] + 0.08 < dm < c['roofEnd'] - 0.08 and all(abs(dm - p) > 0.05 for p in c['pillars']): return 'glass'
        if j == 6 and green(dm) and (dm < c['wsTop'] - 0.03 or dm > c['roofEnd'] + 0.03): return 'glass'
        return c['paint']
    for k in range(len(rings) - 1):
        dm = (ds[k] + ds[k + 1]) / 2
        for i in range(segs):
            j = (i + 1) % segs
            P.face([ids[k][i], ids[k][j], ids[k + 1][j], ids[k + 1][i]], slot_of(k, i, dm), [Z, Z, Z, Z])
    # the nose and the tail rounded over two rings drawn in toward each end's middle, then closed
    for at, end in ((0, -1), (len(rings) - 1, 1)):
        r = rings[at]; cen = mul([sum(p[q] for p in r) for q in range(3)], 1 / segs); prev = ids[at]
        for k, (out, kk) in enumerate(((0.045, 0.86), (0.075, 0.5))):
            ring2 = [[cen[0] + (p[0] - cen[0]) * kk, cen[1] + (p[1] - cen[1]) * (0.5 + 0.5 * kk), p[2] + end * out] for p in r]
            nxt = [P.pt(p) for p in ring2]
            for i in range(segs):
                j = (i + 1) % segs
                q = [prev[i], prev[j], nxt[j], nxt[i]] if end > 0 else [prev[j], prev[i], nxt[i], nxt[j]]
                P.face(q, 'trim' if k == 0 and (i == 0 or i == segs - 1 or i in (1, segs - 2)) else c['paint'], [Z, Z, Z, Z])
            prev = nxt
        cc = P.pt([cen[0], cen[1], cen[2] + end * 0.085])
        for i in range(segs):
            j = (i + 1) % segs
            tri = [prev[i], prev[j], cc] if end > 0 else [prev[j], prev[i], cc]
            P.face(tri, c['paint'], [Z, Z, Z])
    Q = Part()   # the wheels, the lamps, the mirrors, the rails and bars, what it carries
    for a in axles:
        for sgn in (-1, 1):
            o = [sgn * (hw - c['inset']), R, -L / 2 + a]
            ring(Q, o, [1, 0, 0], R - 0.1, 0.1, 20, 6, 'tyre')
            disc(Q, add(o, [sgn * 0.085, 0, 0]), *(([0, 1, 0], [0, 0, 1]) if sgn > 0 else ([0, 0, 1], [0, 1, 0])), R - 0.12, R - 0.12, 20, 'rim')
    yl = c['hood'] - 0.3
    box(Q, [0, c['hood'] - 0.33, -L / 2 - 0.0], [0.42 * hw, 0, 0], [0, 0.09, 0], [0, 0, 0.04], 'trim')   # the grille
    for sgn in (-1, 1):
        box(Q, [sgn * (0.86 * hw - 0.2), yl, -L / 2 + 0.0], [0.15, 0, 0], [0, 0.045, 0], [0, 0, 0.04], 'lamp')
        box(Q, [sgn * (0.86 * hw - 0.16), c['belt'] - 0.06, L / 2 + 0.0], [0.12, 0, 0], [0, 0.05, 0], [0, 0, 0.04], 'tail')
        box(Q, [sgn * (hw + 0.07), c['belt'] + 0.06, -L / 2 + c['cowl'] + 0.12], [0.08, 0, 0], [0, 0.06, 0], [0, 0, 0.04], c['paint'])
        rx = sgn * (hw - c['tumble'] - 0.08)
        seg_box(Q, [rx, c['roof'] + 0.06, -L / 2 + c['wsTop'] + 0.1], [rx, c['roof'] + 0.04, -L / 2 + c['roofEnd'] - 0.05], 0.035, 0.03, 'rack')
    bars = [-L / 2 + c['wsTop'] + 0.45, -L / 2 + c['roofEnd'] - 0.4]
    for z in bars:
        seg_box(Q, [-(hw - c['tumble']), c['roof'] + 0.1, z], [hw - c['tumble'], c['roof'] + 0.1, z], 0.06, 0.03, 'rack')
    if c['carry'] == 'bag':   # a hang glider's bag: 5.6 m long, over both ends of the car, strapped on the bars
        tube(Q, [0.12, c['roof'] + 0.24, -2.9], [0.12, c['roof'] + 0.24, 2.7], 0.11, 12, 'bag', cap0=True, cap1=True)
        for z in bars: ring(Q, [0.12, c['roof'] + 0.24, z], [0, 0, 1], 0.115, 0.012, 12, 4, 'rack')
    if c['carry'] == 'pack':   # a paraglider's rucksack stood by the tailgate
        P2 = Part(); rings = []
        for k, (y, a, b) in enumerate(((0.0, 0.2, 0.13), (0.08, 0.26, 0.19), (0.45, 0.27, 0.2), (0.72, 0.24, 0.18), (0.8, 0.15, 0.1))):
            rings.append(circle([0.45, y + 0.01, L / 2 + 0.45], [1, 0, 0], [0, 0, 1], a, 12, b))
        P2.ring_loft(rings, 'pack', close0=True, close1=True)
        return [P, Q, P2]
    return [P, Q]

def bake_face_ao(obs, AO):
    """Ambient occlusion at every corner of every face (its face's normal, not the vertex's: a board's top corner looks up, not out
    into its neighbour), the share of AO['rays'] cosine-spread rays that escape within reachM, quantised to 1/255, into the UV map AO's u."""
    from mathutils.bvhtree import BVHTree
    polys, verts = [], []
    for ob in obs:
        M = ob.matrix_world; base = len(verts)
        verts.extend(M @ v.co for v in ob.data.vertices); polys.extend([base + i for i in p.vertices] for p in ob.data.polygons)
    tree = BVHTree.FromPolygons(verts, polys)
    n = AO['rays']; golden = math.pi * (3 - math.sqrt(5))
    dirs = [(math.sqrt((i + 0.5) / n) * math.cos(golden * i), math.sqrt((i + 0.5) / n) * math.sin(golden * i), math.sqrt(1 - (i + 0.5) / n)) for i in range(n)]
    for ob in obs:
        me = ob.data; M = ob.matrix_world; N3 = M.to_3x3().inverted().transposed()
        uv = me.uv_layers.get('AO') or me.uv_layers.new(name='AO')
        for p in me.polygons:
            nrm = (N3 @ p.normal).normalized(); t1 = nrm.orthogonal().normalized(); t2 = nrm.cross(t1)
            for li in p.loop_indices:
                co = M @ me.vertices[me.loops[li].vertex_index].co
                o = co + (M @ p.center - co) * 0.02 + nrm * AO['liftM']
                k = sum(1 for dx, dy, dz in dirs if tree.ray_cast(o, t1 * dx + t2 * dy + nrm * dz, AO['reachM'])[0] is None)
                uv.data[li].uv = (round(255 * k / n) / 255, 0.0)

GROUPS = [('ramp', ramp), ('post', post), ('footing', footing), ('beam', beam), ('pole', pole), ('sock', sock)] + [(c['id'], (lambda c=c: car(c))) for c in C['cars']]
clear()
obs = []
for name, make in GROUPS:
    g = group(name)
    mine = [build(f'{name}-{i}', P, g, sharp=30) for i, P in enumerate(make())]
    bake_face_ao(mine, AO)
    obs += mine
export(OUT)
