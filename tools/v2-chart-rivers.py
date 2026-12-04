#!/usr/bin/env python3
"""The chart's rivers, creeks and marshes (v2/ui/chart/rivers.js): the USGS National Hydrography Dataset (public domain) inside the
chart's extent (ground.js EXTENT): every named stream (NHD flowline, FType 460 StreamRiver; its artificial paths, FType 558, run
through the lake and the Keys' lagoons and are left out) and every swamp or marsh (NHD waterbody, FType 466: the Truckee Marsh at South Lake Tahoe and the small ones
round the lake).

Fetches (USGS TNM, hydro.nationalmap.gov NHD MapServer, GeoJSON in WGS 84; cached in .cache/nhd/, refetched with --fetch), projects
to the world frame (the game's transverse Mercator, terrain/tahoe.json), clips to the extent, simplifies (Douglas-Peucker, TOL m),
rounds to 1 m and writes
  v2/ui/chart/riversData.js   RIVER_BAKE: lines [river 1 | creek 0, x0, z0, dx, dz, ...], marshes [x0, z0, dx, dz, ...] (closed
                              rings), the source and its date
  .venv/bin/python -I tools/v2-chart-rivers.py [--fetch]      (--check: exit 1 if the committed file differs from a rebuild)
"""
import argparse, json, math, os, subprocess, sys

from pyproj import Transformer

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PROJ = json.load(open(os.path.join(REPO, 'terrain', 'tahoe.json')))['proj']
TO_W = Transformer.from_crs('EPSG:4326', PROJ, always_xy=True)
CACHE = os.path.join(REPO, '.cache', 'nhd')
DATA = os.path.join(REPO, 'v2', 'ui', 'chart', 'riversData.js')
NHD = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer'
EXTENT = {'x0': -6800, 'z0': -35200, 'x1': 16000, 'z1': 7100}   # ground.js EXTENT.box (world m)
BBOX = '-120.18,38.89,-119.915,39.272'   # the extent in lon, lat (west, south, east, north), a little over it
TOL = 4.0
QUERIES = {
    'streams': (6, "ftype=460 AND gnis_name IS NOT NULL", 'gnis_name,lengthkm,ftype'),
    'marsh': (12, 'ftype=466', 'gnis_name,areasqkm,ftype'),
}


def fetch(name, force):
    out = os.path.join(CACHE, f'{name}.json')
    if os.path.exists(out) and not force:
        return json.load(open(out))
    layer, where, fields = QUERIES[name]
    args = ['curl', '-s', '-m', '180', '-A', 'chart-rivers-build/1.0', '-G', f'{NHD}/{layer}/query']
    for k, v in [('where', where), ('geometry', BBOX), ('geometryType', 'esriGeometryEnvelope'), ('inSR', '4326'), ('outSR', '4326'),
                 ('outFields', fields), ('f', 'geojson')]:
        args += ['--data-urlencode', f'{k}={v}']
    for _ in range(5):
        r = subprocess.run(args, capture_output=True)
        try:
            d = json.loads(r.stdout)
            if 'features' not in d:
                raise ValueError(d)
            os.makedirs(CACHE, exist_ok=True)
            json.dump(d, open(out, 'w'))
            print(f'{name}: {len(d["features"])} features', flush=True)
            return d
        except Exception:
            print(f'{name}: the NHD service gave no answer, retrying', flush=True)
    raise SystemExit(f'{name}: no answer from {NHD}')


def simplify(pts, tol):
    if len(pts) < 3:
        return pts
    (x0, z0), (x1, z1) = pts[0], pts[-1]
    dx, dz = x1 - x0, z1 - z0; L = math.hypot(dx, dz) or 1e-9
    i, dm = 0, -1
    for k in range(1, len(pts) - 1):
        d = abs((pts[k][0] - x0) * dz - (pts[k][1] - z0) * dx) / L
        if d > dm: i, dm = k, d
    if dm <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[:i + 1], tol)[:-1] + simplify(pts[i:], tol)


def flat(pts):
    q = [(round(x), round(z)) for x, z in pts]
    out = [q[0][0], q[0][1]]
    for a, b in zip(q, q[1:]):
        out += [b[0] - a[0], b[1] - a[1]]
    return out


def world(coords):
    xs, ys = TO_W.transform([c[0] for c in coords], [c[1] for c in coords])
    return [(x, -y) for x, y in zip(xs, ys)]


inside = lambda p: EXTENT['x0'] <= p[0] <= EXTENT['x1'] and EXTENT['z0'] <= p[1] <= EXTENT['z1']


def runs(pts):
    """the parts of a line inside the extent (a line that leaves and comes back is two)"""
    out, cur = [], []
    for p in pts:
        if inside(p):
            cur.append(p)
        else:
            if len(cur) > 1: out.append(cur)
            cur = []
    if len(cur) > 1: out.append(cur)
    return out


def build(force):
    lines = []
    for q in ('streams',):
        for f in sorted(fetch(q, force)['features'], key=lambda f: json.dumps(f['geometry']['coordinates'])):
            g, name = f['geometry'], f['properties'].get('gnis_name') or ''
            parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
            for part in parts:
                for r in runs(world(part)):
                    lines.append([1 if name.endswith('River') else 0] + flat(simplify(r, TOL)))
    marshes = []
    for f in sorted(fetch('marsh', force)['features'], key=lambda f: json.dumps(f['geometry']['coordinates'])):
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            ring = world(poly[0])
            if not all(inside(p) for p in ring):
                continue
            k = max(range(len(ring)), key=lambda i: math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]))   # a closed ring: two halves
            s = simplify(ring[:k + 1], TOL / 2)[:-1] + simplify(ring[k:], TOL / 2)
            if len(s) >= 4:
                marshes.append(flat(s))
    meta = {'source': 'USGS National Hydrography Dataset (NHD), hydro.nationalmap.gov', 'read': '2026-12-04', 'tol': TOL,
            'lines': lines, 'marshes': marshes}
    def rows(arrs):   # one array a row, its numbers wrapped under 150 characters
        out = []
        for a in arrs:
            line, parts = '  [', []
            for k, n in enumerate(a):
                t = str(n) + (',' if k < len(a) - 1 else '')
                if len(line) + len(t) > 148: parts.append(line); line = '   '
                line += t
            parts.append(line + '],')
            out += parts
        return '\n'.join(out)
    head = {k: meta[k] for k in ('source', 'read', 'tol')}
    text = ('// The chart\'s rivers, creeks and marshes (tools/v2-chart-rivers.py, USGS National Hydrography Dataset, public domain). Do not\n'
            '// edit by hand. lines: [1 river | 0 creek, x0, z0, dx, dz, ...] in world m; marshes: closed rings [x0, z0, dx, dz, ...].\n'
            f'const lines = [\n{rows(lines)}\n];\nconst marshes = [\n{rows(marshes)}\n];\n'
            f'export const RIVER_BAKE = {{ source: {json.dumps(head["source"])}, read: {json.dumps(head["read"])}, tol: {head["tol"]:g}, lines, marshes }};\n')
    print(f'{len(lines)} lines ({sum(1 for l in lines if l[0])} river), {len(marshes)} marshes, {len(text)} bytes')
    return text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    text = build(a.fetch)
    if a.check:
        ok = os.path.exists(DATA) and open(DATA).read() == text
        print('rivers: fresh' if ok else 'rivers: stale (run tools/v2-chart-rivers.py)')
        sys.exit(0 if ok else 1)
    open(DATA, 'w').write(text)
    print(f'wrote {os.path.relpath(DATA, REPO)}')


if __name__ == '__main__':
    main()
