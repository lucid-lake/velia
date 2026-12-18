# Build the free-flight crafts in headless Blender, from the spec tools/gliders/free_spec.mjs writes (the sail's, the canopy's and the
# helmet's surfaces sampled from the game's figures, and the figures of the parts modelled here), and export each as a GLB (y up,
# metres) with the groups the game draws: near, proxy (the pilot's stand-in, drawn while the figure is not), mid and far.
#   the hang glider: the sail (its batten pockets raised over the top surface), the nose cone and the keel pocket as smooth cloth
#     bodies, the keel, the control frame's streamlined downtubes and basetube (aerofoil sections, end plugs, the moulded corner
#     brackets and the apex bracket with their bolts), the hang strap, the carabiner and the suspension straps, the harness's pod as
#     one cloth bag over the posed figure (spanning its hollows, its rings blended smooth along it; its folds, zips and webbing are the
#     shader's, which moves its skin), the helmet
#   the paraglider: the canopy, the risers as flat webbing with their steel maillons, the seated harness fitted round the seated
#     figure (one padded shell from the back protector's rolled top, its pillow webbed, round under the seat to its rolled front, its
#     walls wrapping the hips; the airbag a rounded cushion under the seat and behind the hips; the leg loops on each thigh's own
#     outline, the back's straps on over the shoulders, the chest and side straps, the carabiners), the helmet
# Each face carries its material (named for the game's slot, render/gliderMesh.js SLOT) and the UV map UC (the game's u and c); the
# near level's ambient occlusion is baked (rays against the craft itself) into the second UV map's u.
# The same spec gives the same bytes: no randomness, every list in a fixed order.
#   Blender -b --factory-startup --python tools/gliders/build_free.py -- <hang|para> <spec.json> <out.glb>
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
    """Flat webbing along the points (w wide across, t thick along up: its face lies on a body whose outward normal is up); each
    corner's c its side across it (−1, 1), so the shader rolls the edges."""
    rings = []
    for i, p in enumerate(pts):
        d = norm(sub(pts[min(i + 1, len(pts) - 1)], pts[max(i - 1, 0)])); nrm = norm(sub(up(p, i), mul(d, dot(up(p, i), d)))); x = cross(d, nrm)
        rings.append([add(p, add(mul(x, sx * w / 2), mul(nrm, sy * t / 2))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    P.ring_loft(rings, slot, lambda k, i: (u, (-1, 1, 1, -1)[i]), True, True)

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
        # Stainless clevis pin, keeper and collar at the lower side-wire anchor.
        b = base(s)
        pin = add(b, [s * 0.044, 0.009, 0])
        tube(Fr, add(pin, [-s * 0.014, 0, 0]), add(pin, [s * 0.012, 0, 0]), 0.007, 8, 'fitting', cap1=True)
        torus(Fr, add(pin, [s * 0.008, 0.012, 0]), [0, 0, 1], 0.012, 0.0015, 10, 4, 'fitting')
        # The moulded end of the bar wraps a short way onto the foil.
        for d in (0.058, 0.081):
            a = add(b, [-s * d, 0, 0])
            streamlined(Fr, a, add(a, [-s * 0.009, 0, 0]), [q + 0.002 for q in F['bt']], 12, 'fitting')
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

# ── the paraglider ──
def para():
    groups = {n: group(n) for n in ('near', 'proxy', 'mid', 'far')}
    parts = patches(groups)
    PA, HS = C['PARA'], C['HARNESS_SIDE']; lean = math.radians(C['leanDeg'])
    up, back = [0, math.cos(lean), math.sin(lean)], [0, -math.sin(lean), math.cos(lean)]
    spine = lambda t, off: [0, up[1] * t + back[1] * off, up[2] * t + back[2] * off]
    cara = lambda sg: [sg * 0.19, PA['pivot'][1], PA['pivot'][2]]

    # the harness's shell (its walls wrap each hip from the back to the seat's front and rise toward the carabiners): a U of padded
    # cloth swept along the body's side line from the shoulder blades down the back, round under the seat
    # and forward under the thighs, its floor what the pilot rests on, its walls standing up round the body, its rim rolled; each
    # station: its point (y, z) on the line, the floor's half width, the walls' height in from it, the padding's thickness and the
    # pillow its outside swells by across the middle (the back protector's foam over the spine, flat at the seat)
    # (both ends rounded shut: the padding's two faces drawn together over a half round, never a cut edge or a flat cap; its front: the
    # seat's cushion kept thick to behind the knees, rolled down and tucked back under the seat, so the thighs rest on a rounded
    # bolster that clears them and the calves hanging past it)
    SHELL = [((0.48, 0.35), 0.11, 0.0, 0.03, 0.01), ((0.34, 0.30), 0.13, 0.0, 0.05, 0.035), ((0.12, 0.16), 0.205, 0.17, 0.05, 0.045),
             ((-0.04, 0.13), 0.20, 0.20, 0.045, 0.03), ((-0.13, 0.06), 0.205, 0.19, 0.04, 0.008), ((-0.15, -0.06), 0.205, 0.14, 0.035, 0.0),
             ((-0.15, -0.17), 0.215, 0.05, 0.035, 0.0), ((-0.16, -0.235), 0.205, 0.02, 0.034, 0.0), ((-0.19, -0.256), 0.18, 0.0, 0.03, 0.0),
             ((-0.225, -0.24), 0.14, 0.0, 0.012, 0.0)]
    def shell_at(k):   # the stations blended smooth along the line (k: 0 … len − 1): y, z, half width, walls, padding, pillow
        n = len(SHELL); i = min(n - 2, int(k)); f = k - i
        def cr(get):
            p0, p1, p2, p3 = (get(SHELL[max(0, min(n - 1, j))]) for j in (i - 1, i, i + 1, i + 2))
            return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3)
        return cr(lambda q: q[0][0]), cr(lambda q: q[0][1]), cr(lambda q: q[1]), cr(lambda q: q[2]), cr(lambda q: q[3]), max(0.0, cr(lambda q: q[4]))
    def shell_tan(k):   # the unit direction along the line (y, z) at k: down the back, forward under the seat, round its front
        K = len(SHELL) - 1; y1, z1 = shell_at(min(K, k + 0.05))[:2]; y0, z0 = shell_at(max(0, k - 0.05))[:2]
        l = math.hypot(y1 - y0, z1 - z0) or 1
        return (y1 - y0) / l, (z1 - z0) / l
    def shell_in(k):   # the unit direction in toward the body (y, z) at k
        y, z = shell_at(k)[:2]; ty, tz = shell_tan(k); iy, iz = -tz, ty
        return (iy, iz) if iy * (0.15 - y) + iz * (-0.05 - z) >= 0 else (-iy, -iz)
    def shell_out(x, w, t, pad):   # the outside's depth under the line at x across it (the padding and its pillow, fullest mid-back)
        return t + (0.008 + pad) * math.sin(math.pi * min(1.0, max(0.0, (x + w + t) / (2 * (w + t))))) ** 0.7
    def shell_section(k, m):
        """The U across the line at k (x across, d in toward the body), each point with the middle of the padding it lies on and half
        that padding's thickness: the inner face (the right wall's top down, round its corner, across the floor, up the left wall), the
        left rim's half round, the outer face back (the inner moved out by the padding: the walls t, the floor its pillow too), the right
        rim's half round."""
        y, z, w, h, t, pad = shell_at(k); rc = min(0.015, w / 4); H = max(h, rc)
        inner = [(w, H + (rc - H) * j / (m - 1), -1.0, 0.0) for j in range(m - 1)]
        for j in range(m + 1):
            a = -math.pi / 2 * j / m; inner.append((w - rc + rc * math.cos(a), rc + rc * math.sin(a), -math.cos(a), -math.sin(a)))
        for j in range(1, m):
            x = (w - rc) * (1 - j / m); inner.append((x, -0.004 * math.sin(math.pi / 2 * j / m), 0.0, 1.0))
        inner += [(0.0, -0.004, 0.0, 1.0)] + [(-x, d, -nx, nd) for x, d, nx, nd in reversed(inner)]
        pairs = []
        for x, d, nx, nd in inner:
            th = t + (shell_out(x, w, t, pad) - t) * max(0.0, nd)
            pairs.append(((x, d), (x - nx * th, d - nd * th), th / 2))
        rim = lambda sg, a: ((sg * (w + t / 2) + t / 2 * math.cos(a), H + t / 2 * math.sin(a)), (sg * (w + t / 2), H), t / 2)
        out = [(p, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), r) for p, q, r in pairs]
        out += [rim(-1, math.pi * j / m) for j in range(1, m)]
        out += [(q, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), r) for p, q, r in reversed(pairs)]
        out += [rim(1, math.pi * j / m) for j in range(1, m)]
        return out
    def shell(P, seg, near):
        per = 2 if near else 1; K = (len(SHELL) - 1) * per; m = 3 if near else 2; E = 2
        def ring(k, a=0.0, sg=0):   # the section at k in the craft's frame; a: how far round its end's half round (0 … π/2), sg: the way out
            y, z = shell_at(k)[:2]; iy, iz = shell_in(k); ty, tz = shell_tan(k); c, s = math.cos(a), math.sin(a)
            pts = []
            for (x, d), (mx, md), r in shell_section(k, m):
                x, d = mx + (x - mx) * c, md + (d - md) * c
                pts.append([x, y + iy * d + sg * ty * r * s, z + iz * d + sg * tz * r * s])
            return pts
        ends = lambda k, sg: [ring(k, math.pi / 2 * e / E, sg) for e in range(1, E + 1)]
        P.ring_loft(ends(0, -1)[::-1] + [ring(q / per) for q in range(K + 1)] + ends(len(SHELL) - 1, 1), 'pod')

    def risers(P, seg, maillons):
        """Two flat webbings a side from the carabiner to the lines (the front A, the rear C with the brake's pulley), each with its
        steel maillon at the top (u: the riser's maillon code, the shader's steel; they swing with the risers)."""
        for sg in (1, -1):
            for dz in (-0.025, 0.02):
                t = [sg * PA['riserTop'][0], PA['riserTop'][1], PA['riserTop'][2] + dz]
                a = [sg * 0.19, PA['pivot'][1] + 0.04, dz * 0.4]
                pts = [[a[k] + (t[k] - a[k]) * q / 4 for k in range(3)] for q in range(5)]
                if seg > 4: strap(P, pts, 0.025, 0.004, 'riser', lambda p, i: [0, 0, 1])
                else: tube(P, a, t, 0.008, seg, 'riser')
                if maillons:
                    # an oval steel link, its long axis up the riser, the lines' loops over its top
                    o = [t[0], t[1] + 0.009, t[2]]
                    ring = [[o[0] + 0.009 * math.cos(2 * math.pi * i / 10), o[1] + 0.021 * math.sin(2 * math.pi * i / 10), o[2]] for i in range(11)]
                    for i in range(10): tube(P, ring[i], ring[i + 1], 0.0028, 5, 'riser', u=2)
            # the brake's pulley on the rear riser, under the lines' maillon
            tp = [sg * PA['riserTop'][0], PA['riserTop'][1] - 0.06, PA['riserTop'][2] + 0.032]
            if maillons: block(P, tp, [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.006, 0.014, 0.012], 'riser', rows=2, n=8)

    # the airbag's outline from the side (z aft, m): its low and high edge (y) and its half width at each station; the high edge runs
    # inside the shell's floor and back, the low edge bulges under the seat; both close round in its back end over the hips' height
    AIRBAG = [(-0.25, -0.175, -0.165, 0.07), (-0.19, -0.235, -0.16, 0.14), (-0.09, -0.295, -0.155, 0.185), (0.03, -0.32, -0.13, 0.20),
              (0.14, -0.305, -0.06, 0.205), (0.22, -0.255, 0.0, 0.195), (0.27, -0.185, 0.03, 0.175), (0.295, -0.11, 0.025, 0.14),
              (0.305, -0.06, -0.005, 0.09), (0.307, -0.04, -0.025, 0.04)]
    def airbag():
        return [{'z': z, 'y': (lo + hi) / 2, 'a': a, 'b': (hi - lo) / 2, 'e': 2.6 if 0 < i < len(AIRBAG) - 2 else 2.2} for i, (z, lo, hi, a) in enumerate(AIRBAG)]

    def harness(P, seg, near):
        """The seated harness: one padded cloth shell the pilot sits in (shell()), the airbag under the seat (slot chute),
        the back protector's webbing, the leg loops round the thighs, the shoulder straps over to the carabiners, the side straps up from the hips, the
        chest strap and its buckle, the carabiners."""
        shell(P, seg, near)
        if near:
            # the leg loops: webbing flush round each thigh (C['LOOP']: its line round the thigh's own outline, render/glider.js shades it as the harness's)
            for sg in (1, -1):
                c = [sg * HS['loop']['c'][0], HS['loop']['c'][1]]; ring = [[sg * p[0], p[1], p[2]] for p in C['LOOP']['line']]
                strap(P, ring + ring[:1], C['LOOP']['w'], 0.004, 'strap', lambda p, i: [p[0] - c[0], p[1] - c[1], 0])
        # the airbag: one rounded cushion of cloth under the seat and behind the hips (its upper face tucked into the shell's floor and
        # back, so it grows out of the harness as one piece), fullest under the hips, its back end a dome that ends at the hips' height
        # (AIRBAG: its outline seen from the side, each station's z, its low and high y and its half width; its panels' seams the
        # shader's soft grooves: render/glider.js PARA_HARNESS; up close 14 sides round, smooth shaded)
        smooth_loft(P, airbag(), seg - 2 if near else seg, 2 if near else 1, 'chute')
        if near:
            # the back protector's webbing: each a strap up the back over its pillow from the hips, over the rolled top and on over the
            # shoulder to the carabiner as one piece (the shoulder strap); the side straps rise from the hips to the carabiners
            for sg in (1, -1):
                ks = [3.3 - 3.15 * q / 9 for q in range(10)]; pts, ups = [], []
                for k in ks:
                    y, z, w, h, t, pad = shell_at(k); iy, iz = shell_in(k); x = sg * 0.105
                    d = -(shell_out(x, w, t, pad) + 0.005); pts.append([x, y + iy * d, z + iz * d]); ups.append([0, -iy, -iz])
                y, z, w, h, t, pad = shell_at(0); iy, iz = shell_in(0); ty, tz = shell_tan(0); d = -shell_out(sg * 0.11, w, t, pad) / 2; r = shell_out(sg * 0.11, w, t, pad) / 2 + 0.003
                pts.append([sg * 0.11, y + iy * d - ty * r, z + iz * d - tz * r]); ups.append([0, -ty, -tz])
                pts += [[sg * 0.15, 0.52, 0.06], [sg * 0.17, 0.46, 0.0], [sg * 0.185, 0.38, 0.0], cara(sg)]; ups += [[0, 1, 0.2]] + [[0, 0.4, -1]] * 3
                strap(P, pts, 0.042, 0.005, 'strap', lambda p, i: ups[i])
        for sg in (1, -1):
            if near:
                strap(P, [[sg * 0.19, -0.10, 0.10], [sg * 0.2, 0.08, 0.06], cara(sg)], 0.04, 0.006, 'strap', lambda p, i: [sg, 0, 0])
                o = cara(sg); ring = [[o[0], o[1] + 0.045 * math.sin(2 * math.pi * i / 10), o[2] + 0.025 * math.cos(2 * math.pi * i / 10)] for i in range(11)]
                for i in range(10): tube(P, ring[i], ring[i + 1], 0.005, 6, 'fitting')
                # Sleeve on the forward gate. Follow the chord of the two adjoining links.
                tube(P, ring[4], ring[6], 0.009, 8, 'fitting')
            else:
                tp = spine(0.47, 0.10); tp[0] = sg * 0.11; sh = [sg * 0.17, 0.46, 0.0]
                tube(P, tp, sh, 0.014, 4, 'strap'); tube(P, sh, cara(sg), 0.014, 4, 'strap'); tube(P, [sg * 0.19, -0.10, 0.10], cara(sg), 0.013, 4, 'strap')
                tube(P, [cara(sg)[0], cara(sg)[1] - 0.04, 0], [cara(sg)[0], cara(sg)[1] + 0.05, 0], 0.012, 4, 'fitting')
        y = PA['pivot'][1] - 0.02
        if near:
            strap(P, [[-0.17, y, 0], [-0.1, y, -0.06], [0, y + 0.004, -0.085], [0.1, y, -0.06], [0.17, y, 0]], 0.03, 0.005, 'strap', lambda p, i: [p[0], 0, -0.1])
            block(P, [0, y + 0.004, -0.091], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.024, 0.018, 0.006], 'fitting')
        else: tube(P, [-0.17, y, 0], [0.17, y, 0], 0.012, 4, 'strap')

    def body(P, seg):
        """The stand-in pilot (the figure's asset still streaming, and the mid level): the torso, the arms to the toggles, the legs."""
        tube(P, spine(0.02, 0.0), spine(0.44, 0.02), 0.13, seg, 'sleeve')
        for sg in (1, -1):
            sh = [sg * 0.19] + spine(0.44, 0)[1:]; hand = [sg * 0.25, 0.50, -0.10]; el = [sg * 0.32, 0.26, 0.04]
            tube(P, sh, el, 0.047, seg, 'sleeve'); tube(P, el, hand, 0.04, seg, 'sleeve')
            hip = [sg * 0.10, 0, -0.02]; knee = [sg * 0.11, -0.05, -0.44]; ankle = [sg * 0.12, -0.48, -0.48]
            tube(P, hip, knee, 0.072, seg, 'trouser'); tube(P, knee, ankle, 0.052, seg, 'trouser')
            tube(P, [ankle[0], ankle[1] - 0.03, ankle[2] + 0.04], [ankle[0], ankle[1] - 0.05, ankle[2] - 0.16], 0.045, seg, 'shoe')

    Rn = Part(); risers(Rn, 6, True); parts[('near', 'risers')] = Rn
    Hn = Part(); harness(Hn, 16, True); parts[('near', 'harness')] = Hn
    Px = Part(); body(Px, 8); parts[('proxy', 'body')] = Px
    Hm = Part(); harness(Hm, 6, False); body(Hm, 4); parts[('mid', 'harness')] = Hm
    Ff = Part(); tube(Ff, [0, -0.2, 0], [0, 0.6, 0.1], 0.18, 4, 'pod'); parts[('far', 'pilot')] = Ff
    # the harness is soft goods: its padding's rolled rims and its webbing's edges shade round (no edge split under 100°), never a hard
    # plastic lip
    for (lod, name), P in sorted(parts.items()): sharpen_folds(build(f'{lod}.{name}', P, groups[lod], sharp=100 if name == 'harness' else SHARP_DEG))
    bake_near(groups, skip=('cell', 'cellUnder'))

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

def bake_near(groups, skip=()):
    """The near level's occlusion, the helmet left out (it is drawn in the head's own frame, not where it sits in the craft's)."""
    bake_ao(sorted((o for o in bpy.data.objects if o.parent == groups['near'] and o.type == 'MESH' and o.name != 'near.helmet'), key=lambda o: o.name), AO, skip=skip)

bpy.ops.wm.read_factory_settings(use_empty=True)
{'hang': hang, 'para': para}[KIND]()
export(OUT)
print('built', KIND, OUT)
