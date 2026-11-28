#!/usr/bin/env python3
"""Convert an Acclaim ASF/AMC motion (the CMU Graphics Lab Motion Capture Database's format) into a BVH, in metres.

Pure Python (no numpy, no imports beyond the standard library): the input files are only read as text, nothing in them is run.

    python3 -I tools/asfamc-to-bvh.py <subject.asf> <take.amc> <out.bvh> [--every 1]

The ASF's convention (the CMU tools' and the Acclaim spec's): each bone has a rest direction and length in the world frame and an
`axis` (Euler angles, order XYZ: the bone's local frame); an AMC frame gives each bone's rotation M about its own axes. The bone's
world rotation is G = G_parent * C * M * C^-1 (C the axis rotation, both as Rz Ry Rx for XYZ), so G is each bone's turn from the
rest pose in the world frame. In the BVH each ASF bone is a joint at the bone's start, with the parent bone's rest vector as its
OFFSET; its channels carry the local turn G_parent^-1 * G as Z, X, Y Euler angles. The root is a joint at the root's position.
Lengths: the ASF's units (length 0.45, inches) to metres: x (1 / 0.45) * 2.54 / 100 (the database's FAQ).
"""
import math
import sys


def rx(a):
    c, s = math.cos(a), math.sin(a)
    return [[1, 0, 0], [0, c, -s], [0, s, c]]


def ry(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, 0, s], [0, 1, 0], [-s, 0, c]]


def rz(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def mm(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def tr(a):
    return [[a[j][i] for j in range(3)] for i in range(3)]


def mv(a, v):
    return [sum(a[i][k] * v[k] for k in range(3)) for i in range(3)]


I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]


def euler(order, angles):
    """the rotation for Euler angles (deg) applied in `order` about static axes: XYZ -> Rz Ry Rx"""
    m = I3
    for ax, a in zip(order, angles):
        r = {'X': rx, 'Y': ry, 'Z': rz}[ax](math.radians(a))
        m = mm(r, m)
    return m


def zxy(m):
    """Z, X, Y Euler angles (deg) of m = Rz Rx Ry"""
    x = math.asin(max(-1.0, min(1.0, m[2][1])))
    y = math.atan2(-m[2][0], m[2][2])
    z = math.atan2(-m[0][1], m[1][1])
    return [math.degrees(z), math.degrees(x), math.degrees(y)]


def parse_asf(path):
    lines = [l.strip() for l in open(path, encoding='latin-1') if l.strip() and not l.strip().startswith('#')]
    bones, hier, i, length = {}, {}, 0, 1.0
    root = {'order': ['TX', 'TY', 'TZ', 'RX', 'RY', 'RZ'], 'axis': 'XYZ'}
    while i < len(lines):
        l = lines[i]
        if l.startswith(':units'):
            i += 1
            while i < len(lines) and not lines[i].startswith(':'):
                k = lines[i].split()
                if k[0] == 'length':
                    length = float(k[1])
                i += 1
            continue
        if l.startswith(':root'):
            i += 1
            while i < len(lines) and not lines[i].startswith(':'):
                k = lines[i].split()
                if k[0] == 'order':
                    root['order'] = [x.upper() for x in k[1:]]
                if k[0] == 'axis':
                    root['axis'] = k[1].upper()
                i += 1
            continue
        if l.startswith(':bonedata'):
            i += 1
            while i < len(lines) and not lines[i].startswith(':'):
                if lines[i] == 'begin':
                    b = {'dof': []}
                    i += 1
                    while lines[i] != 'end':
                        k = lines[i].split()
                        if k[0] == 'name':
                            b['name'] = k[1]
                        elif k[0] == 'direction':
                            b['dir'] = [float(x) for x in k[1:4]]
                        elif k[0] == 'length':
                            b['len'] = float(k[1])
                        elif k[0] == 'axis':
                            b['axis'] = [float(x) for x in k[1:4]]
                            b['axisOrder'] = k[4].upper()
                        elif k[0] == 'dof':
                            b['dof'] = [x.lower() for x in k[1:]]
                        i += 1
                    bones[b['name']] = b
                i += 1
            continue
        if l.startswith(':hierarchy'):
            i += 1
            while i < len(lines) and not lines[i].startswith(':'):
                k = lines[i].split()
                if k[0] not in ('begin', 'end'):
                    hier[k[0]] = k[1:]
                i += 1
            continue
        i += 1
    scale = (1.0 / length) * 2.54 / 100.0
    for b in bones.values():
        b['C'] = euler(b['axisOrder'], b['axis'])
        b['Ci'] = tr(b['C'])
        b['vec'] = [d * b['len'] * scale for d in b['dir']]
    parent = {c: p for p, cs in hier.items() for c in cs}
    return {'bones': bones, 'hier': hier, 'parent': parent, 'root': root, 'scale': scale}


def parse_amc(path):
    frames, cur = [], None
    for l in open(path, encoding='latin-1'):
        l = l.strip()
        if not l or l.startswith('#') or l.startswith(':'):
            continue
        k = l.split()
        if len(k) == 1 and k[0].isdigit():
            cur = {}
            frames.append(cur)
            continue
        if cur is not None:
            cur[k[0]] = [float(x) for x in k[1:]]
    return frames


def order_of(asf):
    """bones depth first from the root's children"""
    out = []

    def walk(n):
        for c in asf['hier'].get(n, []):
            out.append(c)
            walk(c)
    walk('root')
    return out


def globals_of(asf, fr):
    """each bone's world rotation G (and the root's) and the root's position (m) for one AMC frame"""
    R = asf['root']
    vals = fr['root']
    t, a = [0, 0, 0], {}
    for ch, v in zip(R['order'], vals):
        if ch.startswith('T'):
            t['XYZ'.index(ch[1])] = v * asf['scale']
        else:
            a[ch[1]] = v
    G = {'root': euler(R['axis'], [a.get(c, 0) for c in R['axis']])}
    for n in order_of(asf):
        b = asf['bones'][n]
        v = fr.get(n, [])
        ang = {'X': 0.0, 'Y': 0.0, 'Z': 0.0}
        for d, x in zip(b['dof'], v):
            ang[d[1].upper()] = x
        M = euler('XYZ', [ang['X'], ang['Y'], ang['Z']])
        L = mm(mm(b['C'], M), b['Ci'])
        G[n] = mm(G[asf['parent'][n]], L)
    return G, t


def write_bvh(asf, frames, out, every=1, fps=120.0):
    bones, parent = asf['bones'], asf['parent']
    order = ['root'] + order_of(asf)
    lines = ['HIERARCHY']

    def node(n, depth):
        pad = '  ' * depth
        if n == 'root':
            lines.append('ROOT root')
            lines.append('{')
            lines.append('  OFFSET 0.000000 0.000000 0.000000')
            lines.append('  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation')
        else:
            p = parent[n]
            off = bones[p]['vec'] if p != 'root' else [0, 0, 0]
            lines.append(f'{pad}JOINT {n}')
            lines.append(pad + '{')
            lines.append(f'{pad}  OFFSET {off[0]:.6f} {off[1]:.6f} {off[2]:.6f}')
            lines.append(f'{pad}  CHANNELS 3 Zrotation Xrotation Yrotation')
        kids = asf['hier'].get(n, [])
        for c in kids:
            node(c, depth + 1)
        if not kids and n != 'root':
            v = bones[n]['vec']
            lines.append(f'{pad}  End Site')
            lines.append(pad + '  {')
            lines.append(f'{pad}    OFFSET {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}')
            lines.append(pad + '  }')
        lines.append(pad + '}')
    node('root', 0)
    sel = frames[::every]
    lines.append('MOTION')
    lines.append(f'Frames: {len(sel)}')
    lines.append(f'Frame Time: {every / fps:.8f}')
    for fr in sel:
        G, t = globals_of(asf, fr)
        row = [t[0], t[1], t[2]] + zxy(G['root'])
        for n in order[1:]:
            row += zxy(mm(tr(G[parent[n]]), G[n]))
        lines.append(' '.join(f'{x:.5f}' for x in row))
    with open(out, 'w') as f:
        f.write('\n'.join(lines) + '\n')
    return len(sel)


if __name__ == '__main__':
    args = sys.argv[1:]
    every = 1
    if '--every' in args:
        i = args.index('--every')
        every = int(args[i + 1])
        del args[i:i + 2]
    if len(args) != 3:
        sys.exit(__doc__)
    asf = parse_asf(args[0])
    n = write_bvh(asf, parse_amc(args[1]), args[2], every)
    print(f'{args[2]}: {n} frames, {len(asf["bones"])} bones')
