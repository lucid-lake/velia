#!/usr/bin/env python3
"""The chart's ski runs and lifts (v2/ui/chart/pistes.js): OpenStreetMap's downhill pistes (piste:type=downhill, coloured by
piste:difficulty) and aerialways round each resort inside the chart's drawn range (the lake sheet and the far ground: ground.js FAR).

Fetches (Overpass API, OpenStreetMap data, ODbL; cached in .cache/osm/, refetched with --fetch), one box a resort round its centre
(world m, the game's transverse Mercator), then writes:
  v2/assets/chart/pistes.json   the geometry: per resort its runs [difficulty, x0, z0, dx, dz, ...] and lifts [x0, z0, dx, dz, ...],
                                world m rounded to 1 m, simplified (Douglas-Peucker, TOL m); fetched by the chart only near a resort
  v2/ui/chart/pistesData.js     PISTE_BAKE: each resort's id, name, label spot, box, counts; the file's sha-256 and bytes
  .venv/bin/python -I tools/v2-chart-pistes.py [--fetch]      (--check: exit 1 if the committed files differ from a rebuild)
Difficulty: novice, easy -> 0 (green); intermediate -> 1 (blue); advanced -> 2 (black); expert, freeride, extreme -> 3 (double black);
none -> 4 (a plain run); + 8 off-piste (piste:grooming=backcountry, or freeride / extreme: drawn dashed); + 16 a run's area (any closed
way: drawn as a faint fill, never an outline). Lifts: every aerialway but a station or a zip line.
"""
import argparse, hashlib, json, math, os, subprocess, sys, time
from pyproj import Transformer

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PROJ = json.load(open(os.path.join(REPO, 'terrain', 'tahoe.json')))['proj']
TO_W = Transformer.from_crs('EPSG:4326', PROJ, always_xy=True)
TO_LL = Transformer.from_crs(PROJ, 'EPSG:4326', always_xy=True)
CACHE = os.path.join(REPO, '.cache', 'osm')
ASSET = os.path.join(REPO, 'v2', 'assets', 'chart', 'pistes.json')
DATA = os.path.join(REPO, 'v2', 'ui', 'chart', 'pistesData.js')
OVERPASS = 'https://overpass-api.de/api/interpreter'
TOL = 4.0
# the resorts inside the chart's range (OSM landuse=winter_sports, their centres in the world frame): id, label, its OSM area, the
# label's spot (world m, on the resort's upper mountain), the fetch box's half-size (m) round that spot
RESORTS = [
    ('heavenly', 'Heavenly', 'relation/12152028', (16338, 1507), 5500),
    ('homewood', 'Homewood', 'relation/8391726', (-6312, -13680), 3000),
    ('diamond-peak', 'Diamond Peak', 'way/467831000', (16095, -33382), 2500),
    ('palisades', 'Palisades Tahoe', 'relation/13336421', (-13094, -26483), 3500),
    ('alpine', 'Alpine Meadows', 'relation/6704136', (-11856, -21967), 3000),
    ('northstar', 'Northstar', 'relation/7095958', (-3685, -33688), 3000),
]
DIFF = {'novice': 0, 'easy': 0, 'intermediate': 1, 'advanced': 2, 'expert': 3, 'freeride': 3, 'extreme': 3}
NO_LIFT = {'station', 'zip_line', 'goods', 'pylon'}


def bbox_ll(cx, cz, r):
    lons, lats = TO_LL.transform([cx - r, cx + r, cx - r, cx + r], [-(cz - r), -(cz - r), -(cz + r), -(cz + r)])
    return min(lats), min(lons), max(lats), max(lons)


def fetch(rid, cx, cz, r, force):
    out = os.path.join(CACHE, f'pistes-{rid}.json')
    if os.path.exists(out) and not force:
        return json.load(open(out))
    s, w, n, e = bbox_ll(cx, cz, r)
    q = f'[out:json][timeout:90];(way["piste:type"="downhill"]({s},{w},{n},{e});way["aerialway"]({s},{w},{n},{e}););out tags geom;'
    wait = 20
    for _ in range(7):
        r_ = subprocess.run(['curl', '-s', '-A', 'chart-pistes-build/1.0', '-m', '150', '--data-urlencode', f'data={q}', OVERPASS], capture_output=True)
        try:
            d = json.loads(r_.stdout)
            os.makedirs(CACHE, exist_ok=True)
            json.dump(d, open(out, 'w'))
            print(f'{rid}: {len(d["elements"])} ways (OSM base {d.get("osm3s", {}).get("timestamp_osm_base")})', flush=True)
            return d
        except Exception:
            print(f'{rid}: overpass busy, retry in {wait} s', flush=True)
            time.sleep(wait); wait *= 2
    raise SystemExit(f'{rid}: overpass gave no answer')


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


def build(force):
    # every way once: fetched by each resort's box, given to the nearest resort (its label spot) whose box holds the way's middle
    ways = {}
    for rid, name, osm, (cx, cz), r in RESORTS:
        for e in fetch(rid, cx, cz, r, force)['elements']:
            ways[e['id']] = e
    bases = {rid: fetch(rid, cx, cz, r, False).get('osm3s', {}).get('timestamp_osm_base', '') for rid, name, osm, (cx, cz), r in RESORTS}
    own = {rid: {'runs': [], 'lifts': []} for rid, *_ in RESORTS}
    for wid in sorted(ways):
        e = ways[wid]; g, t = e.get('geometry'), e.get('tags', {})
        if not g or len(g) < 2:
            continue
        xs, ys = TO_W.transform([p['lon'] for p in g], [p['lat'] for p in g])
        pts = [(x, -y) for x, y in zip(xs, ys)]
        mx, mz = pts[len(pts) // 2]
        near = [(math.hypot(mx - cx, mz - cz), rid) for rid, name, osm, (cx, cz), r in RESORTS if abs(mx - cx) <= r and abs(mz - cz) <= r]
        if not near:
            continue
        rid = min(near)[1]
        pts = simplify(pts, TOL)
        if t.get('piste:type') == 'downhill':
            code = DIFF.get(t.get('piste:difficulty', ''), 4)
            if t.get('piste:grooming') == 'backcountry' or t.get('piste:difficulty') in ('freeride', 'extreme'):
                code |= 8
            if g[0] == g[-1]:   # a closed run is an area (a bowl, a learning area), with or without area=yes
                code |= 16
            own[rid]['runs'].append([code] + flat(pts))
        elif t.get('aerialway') and t['aerialway'] not in NO_LIFT:
            own[rid]['lifts'].append(flat(pts))
    resorts, bake = [], []
    for rid, name, osm, (cx, cz), r in RESORTS:
        runs, lifts = own[rid]['runs'], own[rid]['lifts']
        resorts.append({'id': rid, 'runs': runs, 'lifts': lifts})
        P = []
        for f, o in [(f, 1) for f in runs] + [(f, 0) for f in lifts]:
            x, z = f[o], f[o + 1]; P.append((x, z))
            for k in range(o + 2, len(f), 2):
                x += f[k]; z += f[k + 1]; P.append((x, z))
        box = {'x0': min(p[0] for p in P), 'z0': min(p[1] for p in P), 'x1': max(p[0] for p in P), 'z1': max(p[1] for p in P)}
        bake.append({'id': rid, 'name': name, 'osm': osm, 'x': cx, 'z': cz, 'box': box, 'runs': len(runs), 'lifts': len(lifts), 'osmBase': bases[rid]})
        print(f'{name}: {len(runs)} runs, {len(lifts)} lifts; box x {box["x0"]}..{box["x1"]}, z {box["z0"]}..{box["z1"]}')
    body = json.dumps({'v': 1, 'resorts': resorts}, separators=(',', ':')).encode()
    meta = {'resorts': bake, 'sha': hashlib.sha256(body).hexdigest(), 'bytes': len(body)}
    text = ('// The chart\'s ski runs and lifts (tools/v2-chart-pistes.py, OpenStreetMap data, ODbL). Do not edit by hand. Per resort: id,\n'
            '// name, OSM area, label spot (world m), the box of its runs and lifts, their counts and the OSM data\'s date; the geometry file\'s\n'
            '// (v2/assets/chart/pistes.json) sha-256 and bytes.\n'
            f'export const PISTE_BAKE = {json.dumps(meta, separators=(",", ":"))};\n')
    return body, text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    body, text = build(a.fetch and not a.check)
    if a.check:
        ok = os.path.exists(ASSET) and open(ASSET, 'rb').read() == body and open(DATA).read() == text
        print('pistes current' if ok else 'pistes stale: .venv/bin/python -I tools/v2-chart-pistes.py')
        return 0 if ok else 1
    open(ASSET, 'wb').write(body); open(DATA, 'w').write(text)
    print(f'wrote {ASSET}: {len(body)} B')


if __name__ == '__main__':
    sys.exit(main())
