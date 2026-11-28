"""Bake the crew's tack crossing from motion capture (Blender, headless): BVH in, a compact clip for the v2 figure out.

    Blender -b --factory-startup --python tools/crew-clip-bake.py -- --bvh <dir> --out v2/assets/crew/tack-cross.json
                                                                       [--start rail|winch] [--cross walk|sneak] [--debug <dir>] [--root <repo>]

Two clips: --start rail (the default, tack-cross.json): from her port seat to the starboard seat; --start winch
(winch-cross.json): from the port seat aft of the port winch, facing forward, where she has just trimmed the new sheet
(render/boat/crew.js stationPose 'winch', WINCHAT), to the starboard seat: she comes forward clear of the wheel as she gets up,
then crosses.

The takes (CMU Graphics Lab Motion Capture Database, subject 143; ASF/AMC turned into BVH by tools/asfamc-to-bvh.py):
  143_18 "Sit Down And Get Up": the get-up (S1) and the sit-down (S3); 143_29 "Pacing" (S2, the default --cross walk): from
  standing, steps facing her way and a step-turn at the end of the leg, upright (the trunk about 5-9 deg off vertical), its travel
  across scaled to the cockpit (x 0.98); 143_41 "Sneak" (--cross sneak, the first bake's): a crouched sidestep facing the bow, the
  waist bent about 35 deg, short even steps (it read as a crab).
The steps:
  1. import each BVH (bpy.ops.import_anim.bvh) and read every bone's turn from its rest pose in the world (Y up) at each frame;
  2. retarget to the v2 figure (the kayakers' figure, v2/assets/kayak/kayak.kyb.gz, read here: its bones, parents and bind
     joints): each of our bones takes its source bone's world turn, corrected by the shortest turn from our bind direction to the
     source's rest direction (both skeletons stand in a T-pose facing +z with their left at +x); the joints come from our own
     bone lengths (forward kinematics), so the figure keeps her proportions;
  3. fit to the Halcyon's cockpit (HULL frame: x starboard, y up from the waterline, z aft; the numbers measured from
     models/boat/*.glb, see COCKPIT): she starts seated on the port seat facing inboard and ends seated on the starboard seat
     (the procedural seated pose's hips and feet at both ends, render/boat/crew.js), the get-up's and the sit-down's hip heights
     remapped from the take's chair to the boat's higher seat, the sidestep crouched on the sole across the cockpit's forward
     end under the boom;
  4. splice: S1 (turned to face inboard), S2 (the walk: already facing her way; its step-turn ends facing port, her back to the
     new seat), S3; per-bone slerp in the crossfades (the sneak: a crossfade turning her to face the bow, S2, one turning her to
     face port);
  5. feet: a contact schedule (planted at the seats, the take's own contacts, one foot at a time; the walk: never a step back
     against her way, the last plant lands turned as far as a swing turns it and pivots on the deck to her seat's way); each
     planted foot locked to one place on the sole, swings eased between with a lift; the legs solved to it (the walk: the knee
     over the toes);
  6. hands: her forward hand on the sprayhood's aft hoop (its edge measured from cockpit.glb dodger_trim) where it is in reach:
     only its low starboard end, as she turns and sits (see holds()); the arm solved to the grip, eased in and out;
  7. write per-bone world turns (quaternions, int16) and the pelvis's place (mm) at 30 Hz, the contacts and the holds.
Nothing from the takes is run: the BVH files are read as data by Blender's importer.
"""
import base64
import gzip
import json
import math
import os
import struct
import sys

import bpy
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(k, d=None):
    return argv[argv.index(k) + 1] if k in argv else d

ROOT = arg('--root', os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
BVH_DIR = arg('--bvh')
OUT = arg('--out', os.path.join(ROOT, 'v2/assets/crew/' + ('winch-cross' if arg('--start', 'rail') == 'winch' else 'tack-cross') + '.json'))
DEBUG = arg('--debug')
FPS = 30.0
SEX = 'female'
SCALE = float(arg('--scale', '0.9351806640625'))   # the figure's bake scale (render/figureRig.js rig.scale('female'); the clip test checks it)

# the cockpit (HULL frame, m), measured from models/boat/cockpit.glb + hull.glb by raycasts (see the spike note): the sole (teak,
# 0.49) between the seats; the seat cushions' top 1.06 at |x| 0.80-1.20 for z 1.45-1.92 (aft of 1.95 the footwell widens to |x|
# 0.95); the sprayhood's aft hoop (dodger_trim) at z 1.39, its edge rising from y 1.06 at |x| 1.25 to 2.31 on the centreline.
# The procedural seated pose (render/boat/crew.js HALCYON + CREW.crew): hips at (s 1.02, 1.05 + 0.10, 2.0), feet at (s 0.52,
# z 2.0 -+ 0.13), the ankle's plant 0.085 x scale over the sole.
COCKPIT = dict(sole=0.49, seatHip=1.15, hipX=1.02, railZ=2.0, footX=0.52, footDz=0.13, crossZ=1.62, hoopZ=1.39,
               hoop=[(1.25, 1.06), (1.10, 1.70), (0.90, 2.05), (0.60, 2.23), (0.30, 2.30), (0.0, 2.31)])
PLANT_Y = COCKPIT['sole'] + 0.085 * SCALE
# where she starts (the port side; HULL frame): the rail seat (CREW.crew), or the winch station (crew.js stationPose 'winch' for
# w = -1: hips at (w 1.0, seat + hipY - 0.02, 2.3), feet round (w 0.6, 2.33) 0.13 m apart across their way, toes at winchFA)
START = arg('--start', 'rail')
# the crossing's middle: 'walk' (the default; 143_29 "Pacing": from standing, steps facing her way, a step-turn at the end, upright)
# or 'sneak' (the first bake's: 143_41 "Sneak", a crouched sidestep facing the bow, the waist bent about 35 deg)
CROSS = arg('--cross', 'walk')
# the get-up's facing (the take's yaw; it faces -x): inboard from the rail seat; from the winch (the walk) toward where she goes,
# forward and inboard (WINCHAT's 20 deg inboard of the bow), so she rises facing her way and turns into the walk across
UP_YAW = math.atan2(-math.cos(math.radians(20)), -math.sin(math.radians(20))) if (START == 'winch' and CROSS == 'walk') else math.pi
WALK_A, WALK_B = float(arg('--walk-a', '0.72')), float(arg('--walk-b', '2.35'))
WALK_SPEED = float(arg('--walk-speed', '1.0'))
if START == 'winch':
    # (crew.js WINCHAT: on the side seat aft of the drum, facing forward a little inboard: hips (w 1.12, seat + hipY - 0.02, 3.05),
    # feet round (w 0.82, 2.65) 0.11 m either side, toes 5 deg inboard of the bow: clear of the helmsman's feet)
    S0 = dict(name='winch-cross', hipX=1.12, seatHip=1.13, z=3.05, footX=0.82, footZ=2.65, footHalf=0.11,
              footYaw=math.atan2(-math.cos(math.radians(5)), math.sin(math.radians(5))), crossZ=1.9)
else:
    S0 = dict(name='tack-cross', hipX=COCKPIT['hipX'], seatHip=COCKPIT['seatHip'], z=COCKPIT['railZ'], footX=COCKPIT['footX'], footZ=COCKPIT['railZ'],
              footHalf=COCKPIT['footDz'], footYaw=0.0, crossZ=COCKPIT['crossZ'])

def hoop_y(x):
    ax, pts = abs(x), COCKPIT['hoop']
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x1 <= ax <= x0:
            return y0 + (y1 - y0) * (ax - x0) / (x1 - x0)
    return pts[-1][1] if ax < pts[-1][0] else pts[0][1]

# ---------------------------------------------------------------- the figure (KYB1: 'KYB1', u32 json bytes, the JSON)
def load_figure():
    raw = open(os.path.join(ROOT, 'v2/assets/kayak/kayak.kyb.gz'), 'rb').read()
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    assert raw[:4] == b'KYB1'
    n = struct.unpack('<I', raw[4:8])[0]
    J = json.loads(raw[8:8 + n].decode('utf8'))
    f = J['figures'][SEX]
    return J['bones'], f['parents'], np.array(f['joints'], dtype=float)

BONES, PARENTS, BIND = load_figure()
BI = {b: i for i, b in enumerate(BONES)}
# the clip's bones (the chains the figure rig reads: torso, head, arms to the wrist, legs to the toes) and their source bones
MAP = {
    'pelvis': 'root', 'spine_01': 'lowerback', 'spine_02': 'upperback', 'spine_03': 'thorax', 'neck_01': 'lowerneck', 'Head': 'head',
    'clavicle_l': 'lclavicle', 'upperarm_l': 'lhumerus', 'lowerarm_l': 'lradius', 'hand_l': 'lwrist',
    'clavicle_r': 'rclavicle', 'upperarm_r': 'rhumerus', 'lowerarm_r': 'rradius', 'hand_r': 'rwrist',
    'thigh_l': 'lfemur', 'calf_l': 'ltibia', 'foot_l': 'lfoot', 'ball_l': 'ltoes',
    'thigh_r': 'rfemur', 'calf_r': 'rtibia', 'foot_r': 'rfoot', 'ball_r': 'rtoes',
}
CLIP_BONES = list(MAP.keys())
CHILD = {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'Head',
         'clavicle_l': 'upperarm_l', 'upperarm_l': 'lowerarm_l', 'lowerarm_l': 'hand_l', 'hand_l': 'middle_01_l',
         'clavicle_r': 'upperarm_r', 'upperarm_r': 'lowerarm_r', 'lowerarm_r': 'hand_r', 'hand_r': 'middle_01_r',
         'thigh_l': 'calf_l', 'calf_l': 'foot_l', 'foot_l': 'ball_l', 'ball_l': 'ball_leaf_l',
         'thigh_r': 'calf_r', 'calf_r': 'foot_r', 'foot_r': 'ball_r', 'ball_r': 'ball_leaf_r'}
# FK order: parents before children (within the clip's bones; the pelvis's parent is the root at the origin)
def fk_order():
    out, seen = [], set()
    def put(b):
        if b in seen:
            return
        p = BONES[PARENTS[BI[b]]]
        if p in MAP:
            put(p)
        seen.add(b); out.append(b)
    for b in CLIP_BONES:
        put(b)
    return out
ORDER = fk_order()

# ---------------------------------------------------------------- small rotation helpers (3 x 3, column vectors)
def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v
def arc(a, b):
    """the shortest rotation taking unit a onto unit b"""
    a, b = unit(a), unit(b)
    v, c = np.cross(a, b), float(np.dot(a, b))
    if c < -0.999999:
        p = unit(np.cross(a, [1, 0, 0] if abs(a[0]) < 0.9 else [0, 1, 0]))
        return 2 * np.outer(p, p) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def roty(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def ortho(R):
    U, _, Vt = np.linalg.svd(R)
    M = U @ Vt
    if np.linalg.det(M) < 0:
        U[:, -1] *= -1; M = U @ Vt
    return M
def quat(R):
    R = ortho(R); t = np.trace(R)
    if t > 0:
        s = math.sqrt(t + 1) * 2; w = s / 4; x = (R[2, 1] - R[1, 2]) / s; y = (R[0, 2] - R[2, 0]) / s; z = (R[1, 0] - R[0, 1]) / s
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]:
        s = math.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; w = (R[2, 1] - R[1, 2]) / s; x = s / 4; y = (R[0, 1] + R[1, 0]) / s; z = (R[0, 2] + R[2, 0]) / s
    elif R[1, 1] > R[2, 2]:
        s = math.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; w = (R[0, 2] - R[2, 0]) / s; x = (R[0, 1] + R[1, 0]) / s; y = s / 4; z = (R[1, 2] + R[2, 1]) / s
    else:
        s = math.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; w = (R[1, 0] - R[0, 1]) / s; x = (R[0, 2] + R[2, 0]) / s; y = (R[1, 2] + R[2, 1]) / s; z = s / 4
    q = np.array([w, x, y, z]); return q / np.linalg.norm(q)
def qmat(q):
    w, x, y, z = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])
def slerp(q0, q1, t):
    d = float(np.dot(q0, q1))
    if d < 0:
        q1, d = -q1, -d
    if d > 0.9995:
        q = q0 + (q1 - q0) * t; return q / np.linalg.norm(q)
    a = math.acos(d); return (math.sin((1 - t) * a) * q0 + math.sin(t * a) * q1) / math.sin(a)
def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- 1. the takes (Blender's BVH importer)
K = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)   # BVH (Y up) -> Blender (Z up): (x, y, z) -> (x, -z, y)
SRC_REST = {}

def read_take(name):
    """{frame: {source bone: world turn from rest (Y up)}, hips (m)} at the take's 120 Hz"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_anim.bvh(filepath=os.path.join(BVH_DIR, name + '.bvh'), axis_forward='-Z', axis_up='Y', global_scale=1.0,
                            rotate_mode='NATIVE', use_fps_scale=False, update_scene_fps=False, update_scene_duration=True)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    act = arm.animation_data.action
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    names = [b.name for b in arm.pose.bones]
    rest = {n: np.array(arm.data.bones[n].matrix_local.to_3x3()) for n in names}
    rest_head = {n: K.T @ np.array(arm.data.bones[n].head_local) for n in names}
    rest_tail = {n: K.T @ np.array(arm.data.bones[n].tail_local) for n in names}
    for n in names:
        SRC_REST.setdefault(n, (rest_head[n], rest_tail[n]))
    G, hip, feet = [], [], []
    sc = bpy.context.scene
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        row = {}
        for pb in arm.pose.bones:
            M = np.array(pb.matrix.to_3x3()) @ np.linalg.inv(rest[pb.name])
            row[pb.name] = K.T @ M @ K
        G.append(row)
        hip.append(K.T @ np.array(arm.pose.bones['root'].head))
        feet.append([K.T @ np.array(arm.pose.bones['lfoot'].head), K.T @ np.array(arm.pose.bones['rfoot'].head)])
    print(f'{name}: {len(G)} frames {f0}-{f1}')
    feet = np.array(feet)   # [frame][l, r][xyz]: the ankles
    return {'G': G, 'hip': np.array(hip), 'feet': feet.mean(axis=1), 'ankles': feet}

# the source bones' rest directions: the ASF's (the BVH child offset); a bone whose child sits at its start (the root's) has none
def src_dir(n):
    kids = {'lhumerus': 'lradius', 'lradius': 'lwrist', 'lwrist': 'lhand', 'rhumerus': 'rradius', 'rradius': 'rwrist', 'rwrist': 'rhand',
            'lfemur': 'ltibia', 'ltibia': 'lfoot', 'lfoot': 'ltoes', 'rfemur': 'rtibia', 'rtibia': 'rfoot', 'rfoot': 'rtoes',
            'lowerback': 'upperback', 'upperback': 'thorax', 'thorax': 'lowerneck', 'lowerneck': 'upperneck', 'lclavicle': 'lhumerus', 'rclavicle': 'rhumerus'}
    if n in kids:
        return unit(SRC_REST[kids[n]][0] - SRC_REST[n][0])
    if n in ('ltoes', 'rtoes'):
        return np.array([0.0, 0.0, 1.0])
    return None

def correction(b):
    """the turn from our bind direction to the source's rest direction (identity for the pelvis and the head)"""
    sd = src_dir(MAP[b])
    if sd is None or b not in CHILD:
        return np.eye(3)
    return arc(BIND[BI[CHILD[b]]] - BIND[BI[b]], sd)

# ---------------------------------------------------------------- 2. retarget one take frame to our bones
def retarget(take, i, A):
    g = take['G'][i]
    return {b: g[MAP[b]] @ A[b] for b in CLIP_BONES}

def fk(R, hip):
    """joints (HULL m) from per-bone world turns and the pelvis joint's place"""
    P = {'pelvis': np.array(hip, dtype=float)}
    for b in ORDER:
        if b == 'pelvis':
            continue
        p = BONES[PARENTS[BI[b]]]
        P[b] = P[p] + SCALE * R[p] @ (BIND[BI[b]] - BIND[BI[p]])
    for b in ('ball_leaf_l', 'ball_leaf_r', 'middle_01_l', 'middle_01_r'):
        p = BONES[PARENTS[BI[b]]]
        P[b] = P[p] + SCALE * R[p] @ (BIND[BI[b]] - BIND[BI[p]])
    return P

# ---------------------------------------------------------------- 3a. the take's legs joined (the winch's longer walk)
# 143_29 "Pacing": legs (take s, the take's own yaw so each walks -x like the first): the start and two steps (0.72-1.55, the right
# foot mid-swing at the end), the second leg's steady walk (2.82-3.42, the right foot mid-swing at both ends), the third leg's
# steady walk and its step-turn (4.68-5.6); each join is a 0.1 s crossfade at the same point of the gait
WALK_LEGS = [(0.72, 1.55, 0.0), (2.82, 3.42, math.pi), (4.68, 5.6, 0.0)]

def join_legs(tk, legs, ov=0.1):
    """a take of the legs back to back, each turned by its yaw and moved on so the hips run on; joins crossfaded over ov s"""
    G, hip, ank = [], [], []
    n_ov = int(round(ov * 120))
    for k, (a, b, yaw) in enumerate(legs):
        Ry = roty(yaw); i0 = int(round(a * 120)) - (n_ov if k else 0); i1 = int(round(b * 120))
        rows = [{n: Ry @ m for n, m in tk['G'][i].items()} for i in range(i0, i1 + 1)]
        hp = [Ry @ tk['hip'][i] for i in range(i0, i1 + 1)]; an = [[Ry @ tk['ankles'][i][f] for f in range(2)] for i in range(i0, i1 + 1)]
        if not k:
            G, hip, ank = rows, hp, an; continue
        # the overlap: the new leg's first n_ov frames over the last n_ov kept; its places moved so the hips meet mid-overlap
        m = n_ov // 2; off = hip[len(hip) - n_ov + m] - hp[m]; off[1] = 0.0
        hp = [h + off for h in hp]; an = [[x + off for x in fr] for fr in an]
        for j in range(n_ov):
            w = smooth(0, n_ov - 1, j); i = len(G) - n_ov + j
            G[i] = {n: qmat(slerp(quat(G[i][n]), quat(rows[j][n]), w)) for n in G[i]}
            hip[i] = hip[i] * (1 - w) + hp[j] * w; ank[i] = [ank[i][f] * (1 - w) + an[j][f] * w for f in range(2)]
        G += rows[n_ov:]; hip += hp[n_ov:]; ank += an[n_ov:]
    ank = np.array(ank)
    print(f'joined legs: {len(G)} frames, {len(G) / 120:.2f} s, hips {np.linalg.norm((hip[-1] - hip[0])[[0, 2]]):.2f} m')
    return {'G': G, 'hip': np.array(hip), 'feet': ank.mean(axis=1), 'ankles': ank, 'dur': (len(G) - 1) / 120.0}

# ---------------------------------------------------------------- 3-4. the segments, placed in the cockpit, and the splice
def run():
    t18 = read_take('143_18')
    t41 = read_take('143_41') if CROSS == 'sneak' else None
    t29 = read_take('143_29') if CROSS == 'walk' else None
    if t29 is not None and START == 'winch':
        # (from the winch the way is longer, forward then across: three of the take's legs joined at the same point of the gait,
        # so she takes more steps of a natural length rather than the first leg's few, stretched)
        t29 = join_legs(t29, WALK_LEGS)
    A = {b: correction(b) for b in CLIP_BONES}
    C, S = COCKPIT, SCALE
    # S1: the get-up (143_18, 2.35-3.05 s); the take faces -x: turned 180 deg to face +x (inboard from the port seat)
    # S2: the sidestep (143_41, 0.55 s on, faces -z, steps to +x: as is); S3: the sit-down (143_18, 0.55-1.55 s, faces -x: as is)
    segs = [
        dict(take=t18, a=2.2, b=3.05, speed=0.95, yaw=UP_YAW, kind='up'),
        dict(take=t41, a=0.55, b=None, speed=0.85, yaw=0.0, kind='side') if CROSS == 'sneak' else
        dict(take=t29, a=WALK_A if START != 'winch' else 0.0, b=WALK_B if START != 'winch' else t29['dur'], speed=WALK_SPEED, yaw=math.pi, kind='walk'),
        dict(take=t18, a=0.55, b=1.7, speed=0.85, yaw=0.0, kind='down'),   # (a little slower than the take's chair: she backs onto a seat on a moving boat)
    ]
    XF = 0.45   # s: each crossfade (the turn)
    seat_h = lambda tk, t: tk['hip'][int(round(t * 120))][1]

    def place_up_down(sg, start):
        """S1/S3 hips: the seated end at the procedural seat, the take's rise remapped to the boat's seat height"""
        tk, Ry = sg['take'], roty(sg['yaw'])
        seatT = sg['a'] if start else sg['b']
        h0 = tk['hip'][int(round(seatT * 120))]
        y_seat, y_stand = h0[1], 0.88
        s = -1 if start else 1
        A0 = S0 if start else dict(hipX=C['hipX'], seatHip=C['seatHip'], z=C['railZ'], footX=C['footX'])
        anchor = np.array([s * A0['hipX'], A0['seatHip'], A0['z']])
        k_y = (C['sole'] + y_stand - A0['seatHip']) / (y_stand - y_seat)
        # the rise's travel over the feet scaled to the boat's seat: the take's seated and standing hips over its feet against ours
        standT = sg['b'] if start else sg['a']
        i_seat, i_stand = int(round(seatT * 120)), int(round(standT * 120))
        f_ = lambda i: abs(tk['hip'][i][0] - tk['feet'][i][0])
        k_x = (A0['hipX'] - A0['footX'] - f_(i_stand)) / max(0.05, f_(i_seat) - f_(i_stand))
        print(f"  {sg['kind']}: take hips over feet seated {f_(i_seat):.2f} m, standing {f_(i_stand):.2f} m; travel x {k_x:.2f}, height x {k_y:.2f}")
        fc = Ry @ np.array([-1.0, 0.0, 0.0])   # the way she faces (the take faces -x)
        def hip(t):
            d = Ry @ (tk['hip'][int(round(t * 120))] - h0); d[1] = 0.0
            al = float(np.dot(d, fc))   # the rise's travel over her feet (along her facing) scaled to the boat's seat; the rest 0.4
            out = anchor + fc * (al * k_x) + (d - fc * al) * 0.4
            out[1] = A0['seatHip'] + (tk['hip'][int(round(t * 120))][1] - y_seat) * k_y
            return out
        return hip
    hips = [place_up_down(segs[0], True), None, place_up_down(segs[2], False)]
    up_end = hips[0](segs[0]['b'])
    down_start = hips[2](segs[2]['a'])
    # S2: the sidestep's span: from the get-up's standing hips to the sit-down's, over the crossfades' middles
    tk = segs[1]['take']; i0 = int(round(segs[1]['a'] * 120)); x0 = tk['hip'][i0][0]; h00 = tk['hip'][i0]
    # (the sidestep's length found by a few passes: as long as the hips' blended path needs to reach the new seat)
    # (the walk: the take's whole span, start to the turn, its travel across scaled by k, found by the same passes: the steps
    # stay the take's own, a little shorter or longer)
    extra, kw = 0.0, 1.0
    for _pass in range(8):
        need = (down_start[0] - up_end[0]) + extra
        if CROSS == 'sneak':
            i1 = i0
            while tk['hip'][i1][0] - x0 < need and i1 < len(tk['hip']) - 1:
                i1 += 1
            segs[1]['b'] = i1 / 120.0
            def hip2(t):
                h = tk['hip'][int(round(t * 120))]
                return np.array([up_end[0] + (h[0] - x0), C['sole'] + h[1] - 0.02, S0['crossZ'] + (h[2] - tk['hip'][i0][2]) * 0.5])
        else:
            def hip2(t, kw=kw):
                h = tk['hip'][int(round(t * 120))]; d = roty(segs[1]['yaw']) @ (h - h00)
                return np.array([up_end[0] + d[0] * kw, C['sole'] + h[1] - 0.02, S0['crossZ'] + d[2] * 0.5])
        hips[1] = hip2
        # the output timeline: each segment's span in clip time, overlapping by the crossfade
        t, spans = 0.0, []
        for k, sg in enumerate(segs):
            d = (sg['b'] - sg['a']) / sg['speed']
            spans.append((t, t + d)); t += d - (XF if k < len(segs) - 1 else 0)
        T = spans[-1][1]
        N = int(round(T * FPS)) + 1
        print('segments (take s):', [(round(s['a'], 2), round(s['b'], 2)) for s in segs], 'clip spans:', [(round(a, 2), round(b, 2)) for a, b in spans], f'T {T:.2f} s, {N} frames')

        def seg_pose(k, tc):
            sg = segs[k]; a0, a1 = spans[k]
            tt = sg['a'] + (min(max(tc, a0), a1) - a0) * sg['speed']
            i = int(round(tt * 120)); Ry = roty(sg['yaw'])
            R = {b: Ry @ m for b, m in retarget(sg['take'], i, A).items()}
            return R, hips[k](tt)

        frames = []
        for n in range(N):
            tc = n / FPS
            k = max(i for i, (a, b) in enumerate(spans) if tc >= a - 1e-9) if tc > 0 else 0
            R, h = seg_pose(k, tc)
            w = 0.0
            if k + 1 < len(spans) and tc > spans[k + 1][0]:
                pass
            # in a crossfade: this segment's end with the next one's start
            if k > 0 and tc < spans[k - 1][1]:
                Rp, hp = seg_pose(k - 1, tc)
                w = smooth(spans[k][0], spans[k - 1][1], tc)
                R = {b: qmat(slerp(quat(Rp[b]), quat(R[b]), w)) for b in CLIP_BONES}
                h = hp + (h - hp) * w
            frames.append({'t': tc, 'R': R, 'hip': np.array(h), 'seg': k, 'w': w})
        # the hips across the deck (x, z) through the crossfades: the two segments' velocities blended, not their places (a place
        # blend adds the gap between them to the travel: in the second turn she slid toward her new seat at 2 m/s while turning her
        # back to it); the path then ends short of the seat by about that gap, which the sidestep takes up (a slightly longer stride)
        if '--placeblend' not in argv:
            def seg_hip(k, tc):
                return seg_pose(k, tc)[1]
            P = [frames[0]['hip'].copy()]
            for n in range(1, N):
                tc, tp = frames[n]['t'], frames[n - 1]['t']
                k = frames[n]['seg']; v = seg_hip(k, tc) - seg_hip(k, tp)
                if k > 0 and tc < spans[k - 1][1]:
                    # (in the second turn the sidestep's speed hands over to the sit-down's in its first 0.2 s: she slows as she
                    # turns, so she never backs toward her seat at a walk)
                    w = smooth(spans[k][0], spans[k - 1][1], tc) if k == 1 else smooth(spans[k][0], spans[k][0] + 0.2, tc)
                    v = (seg_hip(k - 1, tc) - seg_hip(k - 1, tp)) * (1 - w) + v * w
                q = P[-1] + v; q[1] = frames[n]['hip'][1]; P.append(q)
            err = frames[-1]['hip'] - P[-1]
            for n in range(N):
                e = smooth(spans[1][0], spans[1][1], frames[n]['t'])
                # (along the boat: from the winch she comes forward as she gets up and in her first steps, clear of the wheel, then
                # crosses; elsewhere spread over the middle as across)
                ez = smooth(0.15, spans[1][0] + 1.0, frames[n]['t']) if START == 'winch' else e
                frames[n]['hip'] = np.array([P[n][0] + err[0] * e, frames[n]['hip'][1], P[n][2] + err[2] * ez])
            print(f'  hips by velocity through the turns (sidestep {need:.2f} m): the path ends {err[0]:+.2f} m across, {err[2]:+.2f} m along')
            if abs(err[0]) < 0.02:
                break
            extra += err[0]   # (a longer sidestep from the take, not a stretched one)
            if CROSS == 'walk':
                walked = hip2(segs[1]['b'])[0] - up_end[0]
                kw = kw * (walked + err[0]) / walked if abs(walked) > 1e-6 else kw
                print(f'  walk travel x {kw:.3f}')
        else:
            break
    # the sidestep's contacts from the take itself (an ankle slow on the floor: under 0.3 m/s, within 3 cm of its lowest), in clip time
    sg = segs[1]; tk = sg['take']; ia, ib = int(round(sg['a'] * 120)), int(round(sg['b'] * 120))
    contacts = [[], []]
    for f in range(2):
        an = tk['ankles'][:, f, :]; low = an[ia:ib + 1, 1].min(); run_ = None
        for i in range(ia, ib + 1):
            v = np.linalg.norm((an[min(i + 3, len(an) - 1)] - an[max(i - 3, 0)])[[0, 2]]) * 120 / 6
            on = an[i, 1] < low + 0.03 and v < 0.3
            if on and run_ is None:
                run_ = [i, i]
            elif on:
                run_[1] = i
            if (not on or i == ib) and run_ is not None:
                if run_[1] - run_[0] >= 6:
                    contacts[f].append([spans[1][0] + (run_[0] / 120 - sg['a']) / sg['speed'], spans[1][0] + (run_[1] / 120 - sg['a']) / sg['speed']])
                run_ = None
    print('sidestep contacts (clip s):', [[[round(a, 2), round(b, 2)] for a, b in c] for c in contacts])
    return frames, spans, segs, T, contacts

# ---------------------------------------------------------------- 5. the feet: contacts and swings
def foot_yaw(R):
    d = R @ np.array([0.0, 0.0, 1.0]); return math.atan2(d[2], d[0])

def schedule(frames, spans, contacts):
    """per foot: plants [(t0, t1, x, z, yaw)] in clip time"""
    C = COCKPIT
    T = frames[-1]['t']
    seat = lambda s, f: (s * C['footX'], C['railZ'] + (-1 if f == 0 else 1) * C['footDz'] * (1 if s < 0 else -1), 0.0 if s < 0 else math.pi)
    # (the seated feet: at port facing +x her left foot is forward (-z); at starboard facing -x her left foot is aft (+z))
    def start_feet(f):   # the start's stance (port): round its centre, apart across the toes' way (the left foot to the toes' left)
        a, k = S0['footYaw'], (-1 if f == 0 else 1) * S0['footHalf']
        return (-S0['footX'] - math.sin(a) * k, S0['footZ'] + math.cos(a) * k, a)
    # the sidestep's own contacts (S2's frames outside the crossfades): a foot low and slow is planted
    plants = [[], []]
    for f, nm in enumerate(['foot_l', 'foot_r']):
        for t0, t1 in contacts[f]:
            idx = [i for i, fr in enumerate(frames) if t0 - 1e-6 <= fr['t'] <= t1 + 1e-6]
            if not idx:
                continue
            pos = [fk(frames[i]['R'], frames[i]['hip'])[nm] for i in idx]
            x = float(np.mean([p[0] for p in pos])); z = float(np.mean([p[2] for p in pos]))
            yaw = float(np.mean([foot_yaw(frames[i]['R'][nm]) for i in idx]))
            plants[f].append([t0, t1, x, z, yaw])
    # the seats and the turns: planted on the port seat's feet, then the sidestep's own contacts (the turns' pivot steps among
    # them), then the starboard seat's feet; a contact within 12 cm of the plant before it is the same plant (no shuffle in place);
    # every swing at least 0.16 s; never both feet in the air (a later swing waits for the other foot to land)
    out = []
    e0, s1 = spans[0][1] - 0.3, spans[2][0] + 0.3   # off the port seat's stance as she turns; on the starboard seat's as she sits
    for f in range(2):
        x, z, yaw = start_feet(f); xs, zs, yaws = seat(1, f)
        M = [[0.0, e0, x, z, yaw]]
        arrive = None
        for p in [list(q) for q in plants[f]]:
            p[2] = min(p[2], xs)   # (a foot stops at the new seat's front, as she backs onto it: never a step up onto the cushion)
            gx, gz = xs - x, zs - z; gl = math.hypot(gx, gz) or 1.0
            if CROSS == 'walk' and ((p[2] - M[-1][2]) * gx + (p[3] - M[-1][3]) * gz) / gl < -0.08:   # (along her way: start to seat; a step to the side is no step back)
                continue   # (the walk: never a step back against her way: the take's standing start sits inside the get-up)
            if math.hypot(p[2] - xs, p[3] - zs) < 0.15 and p[0] > spans[1][0] + 0.5:
                arrive = p[0]; arrive_yaw = p[4]; break   # (a step to her new seat's stance: it stays there; she arrives with that foot early)
            if p[1] <= M[-1][1] - 1e-6 and math.hypot(p[2] - M[-1][2], p[3] - M[-1][3]) < 0.15:
                continue
            if math.hypot(p[2] - M[-1][2], p[3] - M[-1][3]) < 0.15:
                M[-1][1] = max(M[-1][1], p[1]); continue
            p[0] = max(p[0], M[-1][1] + 0.16); p[1] = max(p[1], p[0] + 0.08)
            if p[1] > s1 - 0.16:
                p[1] = s1 - 0.16
                if p[1] < p[0] + 0.06:
                    continue
            M.append(p)
        last = [min(s1, arrive) if arrive is not None else s1, T + 1, xs, zs, yaws]
        if CROSS == 'walk' and arrive is not None and abs(math.atan2(math.sin(yaws - arrive_yaw), math.cos(yaws - arrive_yaw))) > 0.2:
            # (the walk's step-turn: the foot lands turned as far as the take turned it, then pivots on the deck to her seat's way as
            # the body comes round: [.., yaw on landing, yaw after, the pivot's start and end])
            # (the swing turns the toes at most 1.5 rad, about a pelvis's turn in the swing's time; the rest is the pivot)
            y0 = M[-1][4]; ay = y0 + max(-1.5, min(1.5, math.atan2(math.sin(arrive_yaw - y0), math.cos(arrive_yaw - y0))))
            last = [last[0], T + 1, xs, zs, ay, yaws, last[0] + 0.08, last[0] + 0.5]
        if math.hypot(M[-1][2] - xs, M[-1][3] - zs) < 0.15 and len(M) > 1:
            M[-1][1] = T + 1; M[-1][2], M[-1][3], M[-1][4] = xs, zs, yaws
        else:
            M.append(last)
        out.append(M)
    for _round in range(4):   # (fix the swings; a plant the fixes squeeze to nothing is dropped and the swings fixed again)
      for _ in range(20):
        changed = False
        for f in range(2):
            M = out[f]
            for i in range(len(M) - 1):
                if M[i + 1][0] - M[i][1] < 0.16:   # too short a swing: lift earlier
                    M[i][1] = M[i + 1][0] - 0.16; changed = True
        # both feet up: the later lift waits for the other's landing
        sw = [[(out[f][i][1], out[f][i + 1][0], f, i) for i in range(len(out[f]) - 1)] for f in range(2)]
        for a0, a1, fa, ia in sw[0]:
            for b0, b1, fb, ib in sw[1]:
                if a0 < b1 - 1e-6 and b0 < a1 - 1e-6:
                    late = (fa, ia, b1) if a0 >= b0 else (fb, ib, a1)
                    f_, i_, land = late
                    out[f_][i_][1] = land + 0.02
                    if out[f_][i_ + 1][0] < out[f_][i_][1] + 0.16:
                        out[f_][i_ + 1][0] = out[f_][i_][1] + 0.16
                    changed = True
        if not changed:
            break
      bad = False
      for f in range(2):
          keep = [out[f][0]] + [p for p in out[f][1:-1] if p[1] - p[0] >= 0.06] + [out[f][-1]]
          bad = bad or len(keep) != len(out[f]); out[f] = keep
      if not bad:
          break
    return out

def plant_yaw(p, t):
    """a planted foot's toes' way at t: its own, or pivoting on the deck from one way to the next (p[5] after, over p[6]-p[7])"""
    if len(p) < 8:
        return p[4]
    return p[4] + math.atan2(math.sin(p[5] - p[4]), math.cos(p[5] - p[4])) * smooth(p[6], p[7], t)

def foot_at(plants, t):
    """(x, y, z, yaw, planted) for a foot at clip time t from its plants"""
    for i, p in enumerate(plants):
        if p[0] <= t <= p[1]:
            return p[2], PLANT_Y, p[3], plant_yaw(p, t), True
        if i + 1 < len(plants) and p[1] < t < plants[i + 1][0]:
            q = plants[i + 1]; u = (t - p[1]) / (q[0] - p[1]); e = smooth(0.0, 1.0, u)
            L = math.hypot(q[2] - p[2], q[3] - p[3])
            lift = (0.04 + 0.06 * min(1.0, L / 0.35)) * math.sin(math.pi * u) ** 0.8
            y0 = plant_yaw(p, p[1]); dy = math.atan2(math.sin(q[4] - y0), math.cos(q[4] - y0))
            return p[2] + (q[2] - p[2]) * e, PLANT_Y + lift, p[3] + (q[3] - p[3]) * e, y0 + dy * e, False
    p = plants[0] if t < plants[0][0] else plants[-1]
    return p[2], PLANT_Y, p[3], plant_yaw(p, t), True

# ---------------------------------------------------------------- two-bone IK on our bones
def solve_chain(R, P, a, b, c, target, pole_pt):
    """turn bones a (root) and b (middle) so that joint c lands on target, the middle joint toward pole_pt; returns the new R"""
    A_, B_, C_ = P[a], P[b], P[c]
    l1, l2 = np.linalg.norm(B_ - A_), np.linalg.norm(C_ - B_)
    t = target - A_; D = np.linalg.norm(t); n = t / max(D, 1e-9)
    d = min(max(D, abs(l1 - l2) + 1e-3), l1 + l2 - 1e-4)
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); h = math.sqrt(max(0.0, l1 * l1 - x * x))
    p = pole_pt - A_; p = p - n * np.dot(p, n)
    if np.linalg.norm(p) < 1e-6:
        p = np.cross(n, [0, 1, 0])
    p = unit(p)
    mid = A_ + n * x + p * h; end = A_ + n * d
    R = dict(R)
    R[a] = arc(B_ - A_, mid - A_) @ R[a]
    cur_b_dir = arc(B_ - A_, mid - A_) @ (C_ - B_)   # the forearm/shin carried by the root's turn
    R[b] = arc(cur_b_dir, end - mid) @ arc(B_ - A_, mid - A_) @ R[b]
    return R

def flat_foot(yaw):
    """the foot's world turn flat on the sole, its toes at yaw (x-z), from the bind (toes +z, up +y)"""
    toe = np.array([math.cos(yaw), 0.0, math.sin(yaw)]); right = np.array([-toe[2], 0.0, toe[0]])
    # bind frame columns: right of the toes (-x for the bind), up, toes
    Fp = np.column_stack([right, [0, 1, 0], toe]); Fb = np.column_stack([[-1, 0, 0], [0, 1, 0], [0, 0, 1]])
    return Fp @ Fb.T

# ---------------------------------------------------------------- 6. the hands on the sprayhood's hoop
def holds(spans, T):
    """[(hand, t0, t1, grip x)]: her hand on the sprayhood's aft hoop where it is in her reach (the hoop at z 1.39 is 0.45-0.6 m
    forward of her shoulders on the seats and 1.8-2.3 m high mid-cockpit: out of this figure's reach as she crosses). Only the
    low starboard end of the hoop is used: her forward (right) hand takes it as she turns and sits on the new high side. (A left
    hand on the port end as she rises was tried: it is in reach for under 0.3 s, inside the blend from the procedural seat, and its
    quick grab and release read as a flick)"""
    return [('r', spans[2][1] - 0.8, spans[2][1] - 0.45, 1.12)]   # (let go before she is down: the hand back to her lap unhurried)

def grip_at(hand, x0, P, k_slide):
    """the grip on the hoop's edge for this frame: from x0 toward beside its shoulder (k_slide: how far it has slid; 0: fixed)"""
    C = COCKPIT
    sh = P[f'upperarm_{hand}']
    xs = sh[0] + (-0.25 if hand == 'l' else 0.25)
    x = x0 + (xs - x0) * k_slide
    x = max(-1.1, min(1.1, x))
    return np.array([x, hoop_y(x) - 0.03, C['hoopZ'] + 0.04])

def arm_len(P, hand):
    return np.linalg.norm(P[f'lowerarm_{hand}'] - P[f'upperarm_{hand}']) + np.linalg.norm(P[f'hand_{hand}'] - P[f'lowerarm_{hand}'])

def wrist_for(g, sh, P):
    """the wrist for a hand closed on the grip g: the hand's length (7 cm) short of it toward the shoulder"""
    return g - 0.07 * unit(g - sh)

def hold_weights(frames, H):
    """each hand's weight on the hoop a frame: in its window, eased in and out, and only where the wrist's place is within 96 % of
    the arm (the hoop is high and forward of her seat); smoothed over 0.2 s"""
    out = {}
    for hand, t0, t1, x0 in H:
        raw = []
        for fr in frames:
            t = fr['t']; P = fk(fr['R'], fr['hip'])
            g = grip_at(hand, x0, P, 0.0); w = wrist_for(g, P[f'upperarm_{hand}'], P)
            r = np.linalg.norm(w - P[f'upperarm_{hand}']) / arm_len(P, hand)
            raw.append(smooth(t0 - 0.3, t0 + 0.05, t) * (1 - smooth(t1 - 0.05, t1 + 0.4, t)) * (1 - smooth(0.93, 1.0, r)))
        raw = np.array(raw); ker = np.exp(-0.5 * (np.arange(-6, 7) / 3.5) ** 2); ker /= ker.sum()
        sm = np.convolve(np.pad(raw, 6, mode='edge'), ker, mode='valid')
        out[hand] = np.minimum(sm, raw + 0.15)
        if DEBUG:
            print(f'  hold {hand}:', ' '.join(f'{v:.2f}' for v in out[hand][::3]))
    return out

def bake():
    frames, spans, segs, T, contacts = run()
    plants = schedule(frames, spans, contacts)
    H = holds(spans, T)
    for f in range(2):
        print('foot', 'lr'[f], [[round(v, 2) for v in p] for p in plants[f]])
    out_q, out_hip, contact, held = [], [], [], []
    if '--noholds' in argv:
        H = []
    KH = hold_weights(frames, H)
    for fi, fr in enumerate(frames):
        R, hip, t = fr['R'], fr['hip'], fr['t']
        # the pelvis's height kept so the legs reach the plants (no hyperextension when standing on a lower sole)
        P = fk(R, hip)
        cflag = []
        for f, (th, ca, ft, ba) in enumerate([('thigh_l', 'calf_l', 'foot_l', 'ball_l'), ('thigh_r', 'calf_r', 'foot_r', 'ball_r')]):
            x, y, z, yaw, planted = foot_at(plants[f], t)
            target = np.array([x, y, z])
            reach = np.linalg.norm(P[ca] - P[th]) + np.linalg.norm(P[ft] - P[ca])
            if np.linalg.norm(target - P[th]) > 0.98 * reach:   # too far: drop the hips a little (a knee never locks)
                hip = hip - np.array([0, np.linalg.norm(target - P[th]) - 0.98 * reach, 0]); P = fk(R, hip)
            cflag.append(1 if planted else 0)
        for f, (th, ca, ft, ba) in enumerate([('thigh_l', 'calf_l', 'foot_l', 'ball_l'), ('thigh_r', 'calf_r', 'foot_r', 'ball_r')]):
            x, y, z, yaw, planted = foot_at(plants[f], t)
            pole = P[ca] + (P[ca] - (P[th] + P[ft]) / 2) * 2
            if CROSS == 'walk':   # (the knee over the toes: a walking leg is nearly straight, and the take's knee alone swings round it)
                pole = (P[th] + target) / 2 + 0.5 * np.array([math.cos(yaw), 0.0, math.sin(yaw)]) + (P[ca] - (P[th] + P[ft]) / 2)
            R = solve_chain(R, P, th, ca, ft, np.array([x, y, z]), pole)
            R[ft] = flat_foot(yaw); R[ba] = R[ft]
            P = fk(R, hip)
        hflag = [0, 0]
        for hand, t0, t1, x0 in H:
            k = KH[hand][fi]
            if k <= 1e-3:
                continue
            ua, la, hd = f'upperarm_{hand}', f'lowerarm_{hand}', f'hand_{hand}'
            g = grip_at(hand, x0, P, 0.0)
            wt = wrist_for(g, P[ua], P)
            tgt = P[hd] + (wt - P[hd]) * k
            # the elbow the natural way for a hand on a rail overhead: down, out of its own side, a little back (the chest's frame)
            ch = R['spine_03']; right = ch @ np.array([-1.0, 0, 0]); upc = ch @ np.array([0, 1.0, 0]); fwc = np.cross(upc, right)
            outw = -right if hand == 'l' else right
            pole = (P[ua] + P[hd]) / 2 + 0.5 * unit(0.55 * outw - 0.8 * upc - 0.25 * fwc)
            R = solve_chain(R, P, ua, la, hd, tgt, pole)
            P = fk(R, hip)
            if k > 0.9:
                hflag['lr'.index(hand)] = 1
        fr['R'], fr['hip'] = R, hip
        out_q.append([quat(R[b]) for b in CLIP_BONES]); out_hip.append(hip); contact.append(cflag); held.append(hflag)
    # quaternion signs continuous frame to frame (slerp then takes the short way)
    for i in range(1, len(out_q)):
        for j in range(len(CLIP_BONES)):
            if np.dot(out_q[i][j], out_q[i - 1][j]) < 0:
                out_q[i][j] = -out_q[i][j]
    q16 = np.round(np.array(out_q).reshape(-1) * 32767).astype('<i2')
    h16 = np.round(np.array(out_hip).reshape(-1) * 1000).astype('<i2')
    clip = {
        'version': 1, 'name': S0['name'], 'start': START, 'fps': FPS, 'frames': len(frames), 'duration': round(frames[-1]['t'], 4),
        'scale': SCALE, 'sex': SEX, 'from': -1,
        'about': ('The crew crossing the cockpit in a tack, port seat to starboard seat' if START == 'rail' else 'The crew getting up from the port winch, where she trimmed the new sheet in a tack, and crossing to the starboard seat') + ' (mirror it for the other tack). Per-bone world turns from the bind (HULL frame: x starboard, y up, z aft) and the pelvis joint (mm). Retargeted from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), subject 143, takes 143_18 and ' + ('143_29' if CROSS == 'walk' else '143_41') + ', by tools/crew-clip-bake.py.',
        'bones': CLIP_BONES,
        'q': base64.b64encode(q16.tobytes()).decode('ascii'),
        'hip': base64.b64encode(h16.tobytes()).decode('ascii'),
        'contact': [''.join(str(c[f]) for c in contact) for f in range(2)],
        'hold': [''.join(str(h[f]) for h in held) for f in range(2)],
        'grips': [round(float(x0), 3) for _, _, _, x0 in H],
        # each foot's plants [t0, t1, x, z, toes' yaw (, yaw after a pivot on the deck, the pivot's start, end)] (s, m, rad; HULL frame): the player pins a planted ankle exactly there (frames
        # in between are interpolated, and a slerped leg drifts a millimetre or two off its plant)
        'plants': [[[round(min(float(p[0]), frames[-1]['t']), 4), round(min(float(p[1]), frames[-1]['t']), 4), round(float(p[2]), 4), round(float(p[3]), 4), round(float(p[4]), 4)] + [round(float(v), 4) for v in p[5:8]] for p in plants[f]] for f in range(2)],
        # each hand's hold on the sprayhood's hoop [hand (0 left, 1 right), t0, t1] (fully on its grip between)
        'holds': [['lr'.index(h), round(t0 + 0.05, 4), round(t1 - 0.05, 4)] for h, t0, t1, _ in H],
        'phases': {'up': [0, round(spans[0][1], 3)], 'turn1': [round(spans[1][0], 3), round(spans[0][1], 3)], 'side': [round(spans[1][0], 3), round(spans[1][1], 3)], 'turn2': [round(spans[2][0], 3), round(spans[1][1], 3)], 'down': [round(spans[2][0], 3), round(spans[2][1], 3)]},
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(clip, f, separators=(',', ':'))
    print(f'wrote {OUT}: {os.path.getsize(OUT)} bytes, {len(frames)} frames, {clip["duration"]} s')
    if DEBUG:
        os.makedirs(DEBUG, exist_ok=True)
        dump = [{k: [round(float(v), 4) for v in p] for k, p in fk(fr['R'], fr['hip']).items()} for fr in frames]
        with open(os.path.join(DEBUG, 'joints.json'), 'w') as f:
            json.dump({'t': [fr['t'] for fr in frames], 'joints': dump, 'plants': plants}, f)

bake()
