#!/usr/bin/env python3
"""NAIP -> the air drape (v2/photo/air/: the glider's ground as the real aerial photo, render/ground.js loadDrape).

    .venv/bin/python -I tools/ground/fetch_naip.py --out <raw> --air                         the imagery (public domain, ATTRIBUTION.md)
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --flights                    each quarter quad's flight and the seams' bands
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --work <cache> --out v2/photo/air [--tiers t0,...]
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --work <cache> --measure     the grade's numbers (below)

The drape is a pyramid of tiers (naip_frame.py AIR_TIERS, finest first: 0.6 m, the imagery's own, over Emerald Bay, the airport and the
hill launches; 1 m along the west and south shores; 2.5 m round the rest of the shore; 5 m over the whole basin; 20 m, the whole basin in
one layer, on the wire first). Every tier is one grid of 512 px tiles from the rim box's north-west corner; a tier holds a tile wherever
its boxes or a finer tier's reach land, so the page can always fall from a fine tile to the tier under it. Per tier, in blocks of 8 x 8
tiles with a margin for the filters:
  1. merge and warp the 4 bands (R G B NIR, UTM 10N) of every fetched file at the tier's source resolution into the world frame at the
     tier's texel, area-averaged (0.6 m and 1 m from 0.6 m, 2.5 m from 1.25 m, 5 m from 5 m)
  2. the cars out: on paving (a 5 m neighbourhood with no vegetation, grey, mid-bright, even over 11 m) a texel far from its
     neighbourhood's median takes it
  3. the lake out: on Lake Tahoe (lsh.lake: the low valleys past the rim are land) the game's DEM under 0.15 m, or a dark,
     non-vegetated texel in the near infrared under 4 m over the lake (the photo's shallows on the DEM's beach), takes the nearest land colour (the game draws the water; no blue fringe in the mips); a tile with no
     ground over the bed's shallows is not written
  3b. the flights matched: NAIP is a mosaic of quarter quads (3.75' cells, its seams along their edges), each from one flight; a cell
     flown on another day differs in light and haze. --flights asks the service which flight each cell is (its identify, at the
     cell's centre) and fetches both flights' rasters alone over a 1 km band across every seam between two (they overlap there), into
     <raw>/index-air.json; one affine map per flight and channel in linear light, fitted on that same ground and composed onto the
     bay's flight, evens them where the mosaic really switches (feathered over 8 m), so no straight seam crosses the ground
  4. light: the broad slope's shading at the capture sun taken out at build_naip.py's strength (the DEM seen at 12 m or more), the cast
     terrain shadow lifted (the 0.6 m and 1 m tiers); the crowns, their shade and the gaps between stay as flown
  5. grade: one white balance for every tier and the chroma x GRADE.sat (no oversaturated photo look; the game's air adds the haze);
     GRADE.gain (the bay's land median matched to the game's ground photo, v2/photo/full/bay, by --measure) is applied by the shader
     (terrain/photo.js DRAPE.albedo), so the tiles keep the photo's own brightness and their dark crowns keep their steps in 8 bits
  6. the tier's edge: its weight falls to nothing over EDGE m inside its boxes' outline (RIM_EDGE m at the rim box's: the far land's own look past it), carried in the
     tiles' alpha with the colour premultiplied (the page's mips and its bilinear reads then never mix in an unlanded neighbour's black)
  7. 512 px sRGB WebP tiles (no alpha plane where a tile is whole), the manifest with every tile's bytes; the 20 m tier is the 4 x 4
     mean of the 5 m tier's texels (premultiplied), kept in <work> by the 5 m tier's run
"""
import argparse, glob, json, math, os, shutil, sys, time
import numpy as np
from scipy import ndimage
from PIL import Image
import rasterio
from rasterio.merge import merge
from rasterio.warp import reproject, Resampling
from rasterio.transform import Affine
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lsh
from pyproj import Transformer
from naip_frame import LEVELS, REGION_LEVELS, AIR_TIERS, AIR_TILE, PROJ, REPO, utm_bbox
from build_naip import srgb2lin, lin2srgb, lum, smooth, sun_vec, cast_shadow, STRENGTH, SUN

TILE = AIR_TILE
TIERS = {T['name']: T for T in AIR_TIERS}
RIM = LEVELS['airrim']
EDGE, RIM_EDGE = 200.0, 1500.0   # m: a tier's soft edge inside its boxes' outline; the whole drape's at the rim box's (the far land's look past it)
BLOCK = 8                        # tiles a side of a block
MARGIN = 260.0                   # m round a block: the filters' reach (the cast shadow of a 640 m wall at the capture sun)
# the grade (linear light): --measure over the bay's land puts the drape's de-lit median luminance on the game's photo's at a gain of
# 0.205 (0.1018 → 0.0209); from the air that read dull, dark and cool against the photo itself (the game's own canopy from above was
# lifted 3 × near the eye: render/airFloor.js AIR_FLOOR.gain, where no photo lies), so the gain is 0.36; the white balance a little warmer, toward the game's
# mean colour (0.91, 1, 0.81 of the drape's), the chroma × 1.08 (the game's air greys it)
GRADE = dict(gain=0.36, wb=(0.98, 1.0, 0.92), sat=1.08)
CARS = dict(win=5.0, flat=11.0, std=9.0, dev=26, chroma=26, lum=(40, 150), ndvi=0.05)   # metres; sRGB levels; the paving test
SERVICE = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer'
QQ = 3.75 / 60   # a quarter quad's side (degrees)
TO_LL = Transformer.from_crs(PROJ, 'EPSG:4326', always_xy=True)


def cover(name):
    """a tier's boxes and every finer tier's"""
    out = []
    for T in AIR_TIERS:
        out += list(T['boxes'])
        if T['name'] == name: return out

def grid_of(name):
    t = TIERS[name]['texel']
    return math.ceil((RIM['x1'] - RIM['x0']) / (TILE * t) - 1e-9), math.ceil((RIM['z1'] - RIM['z0']) / (TILE * t) - 1e-9)

def weight_of(name, xs, zs):
    """the tier's weight at world xs x zs: 1 inside its boxes' outline, to 0 over EDGE m at it (RIM_EDGE m at the rim box's)"""
    def inside(b): return np.minimum.outer(np.minimum(zs - b[1], b[3] - zs), np.minimum(xs - b[0], b[2] - xs))
    d = np.maximum.reduce([inside(b) for b in cover(name)])
    r = inside((RIM['x0'], RIM['z0'], RIM['x1'], RIM['z1']))
    return (smooth(0.0, EDGE, d) * smooth(0.0, RIM_EDGE, r)).astype(np.float32)

def warp(raw, name, x0, z0, w, h):
    """the fetched files at the tier's source resolution that touch a world rectangle (its north-west corner, w x h texels), merged
    and area-averaged into the world frame: float [4, h, w] (R, G, B, NIR in sRGB levels; 0 where no file reaches)"""
    T = TIERS[name]; texel = T['texel']
    e0, n0, e1, n1 = utm_bbox(dict(x0=x0, z0=z0, x1=x0 + w * texel, z1=z0 + h * texel), 4 * texel)
    files = []
    for f in sorted(glob.glob(os.path.join(raw, f"naip_air*_{T['src']}_*.tif"))):
        with rasterio.open(f) as s:
            b = s.bounds
            if b.right > e0 and b.left < e1 and b.top > n0 and b.bottom < n1: files.append(f)
    dst = np.zeros((4, h, w), np.float32)
    if not files: return dst
    srcs = [rasterio.open(f) for f in files]
    arr, tr = merge(srcs, bounds=(e0, n0, e1, n1), nodata=0)
    crs = srcs[0].crs
    for s in srcs: s.close()
    dtr = Affine(texel, 0, x0, 0, -texel, -z0)   # north-up in the world frame: row j at northing -(z0 + (j + .5) texel)
    for b in range(4):
        reproject(arr[b].astype(np.float32), dst[b], src_transform=tr, src_crs=crs, dst_transform=dtr, dst_crs=PROJ, resampling=Resampling.average, src_nodata=0)
    return dst

def cells_of(xs, zs):
    """each point's quarter-quad cell (lon, lat indices) over world xs x zs"""
    X, Z = np.meshgrid(xs, zs)
    lon, lat = TO_LL.transform(X, -Z)
    return np.floor(lon / QQ).astype(int), np.floor(lat / QQ).astype(int)

def flights_of(raw):
    """{cell (i, j): flight date} from <raw>/index-air.json (--flights)"""
    f = os.path.join(raw, 'index-air.json')
    if not os.path.exists(f): sys.exit(f'{f}: run --flights first')
    return {tuple(map(int, k.split(','))): v['date'] for k, v in json.load(open(f))['cells'].items()}

def ask_flights(raw):
    """each quarter-quad cell over the drape's rim box: its flight (the service's identify at the cell's centre); every seam between two
    flights: each flight's raster alone over a 1 km band across it (exportImage with the raster locked), for balance()"""
    import urllib.parse, urllib.request, datetime
    from concurrent.futures import ThreadPoolExecutor
    ci, cj = cells_of(np.arange(RIM['x0'], RIM['x1'] + 1, 100.0), np.arange(RIM['z0'], RIM['z1'] + 1, 100.0))
    cells = set(zip(ci.ravel().tolist(), cj.ravel().tolist()))
    to_utm = Transformer.from_crs('EPSG:4326', 'EPSG:26910', always_xy=True)
    def one(c):
        e, n = to_utm.transform((c[0] + 0.5) * QQ, (c[1] + 0.5) * QQ)
        q = dict(f='json', geometry=json.dumps({'x': e, 'y': n, 'spatialReference': {'wkid': 26910}}), geometryType='esriGeometryPoint',
                 returnGeometry='false', returnCatalogItems='true', returnPixelValues='false')
        for k in range(4):
            try:
                d = json.load(urllib.request.urlopen(SERVICE + '/identify?' + urllib.parse.urlencode(q), timeout=180))
                for f in d.get('catalogItems', {}).get('features', []):
                    at = f['attributes']
                    if at.get('Category') == 1:
                        return c, dict(name=at['Name'], date=datetime.datetime.fromtimestamp(at['acquisition_date'] / 1000, datetime.UTC).date().isoformat())
                return c, None
            except Exception as ex: print('  retry', c, ex, flush=True); time.sleep(10 * (k + 1))
        sys.exit(f'identify failed at {c}')
    idx = os.path.join(raw, 'index-air.json')
    known = json.load(open(idx))['cells'] if os.path.exists(idx) else {}   # (a cell asked before keeps its answer)
    todo = [c for c in sorted(cells) if f'{c[0]},{c[1]}' not in known]
    with ThreadPoolExecutor(2) as ex: got = {**{tuple(map(int, k.split(','))): v for k, v in known.items()}, **dict(ex.map(one, todo))}
    fl = {c: v['date'] for c, v in got.items() if v}
    # every seam between two flights: both flights' rasters over the same band across it (each locked in turn), for balance()
    def rasters(e, n):
        q = dict(f='json', geometry=json.dumps({'x': e, 'y': n, 'spatialReference': {'wkid': 26910}}), geometryType='esriGeometryPoint',
                 returnGeometry='false', returnCatalogItems='true', returnPixelValues='false')
        for k in range(4):
            try: d = json.load(urllib.request.urlopen(SERVICE + '/identify?' + urllib.parse.urlencode(q), timeout=180)); break
            except Exception as ex: print('  retry identify', ex, flush=True); time.sleep(10 * (k + 1))
        else: sys.exit('identify failed at a seam')
        return [(f['attributes']['OBJECTID'], datetime.datetime.fromtimestamp(f['attributes']['acquisition_date'] / 1000, datetime.UTC).date().isoformat())
                for f in d['catalogItems']['features'] if f['attributes'].get('Category') == 1]
    def band(P):
        ax, e, c, fa, fb = P
        if ax == 'lon': lo, hi, la0, la1 = e * QQ - 500 / M_LON, e * QQ + 500 / M_LON, c * QQ, (c + 1) * QQ
        else: la0, la1, lo, hi = e * QQ - 500 / M_LAT, e * QQ + 500 / M_LAT, c * QQ, (c + 1) * QQ
        xs, ys = to_utm.transform([lo, hi, lo, hi], [la0, la0, la1, la1])
        e0, e1, n0, n1 = min(xs), max(xs), min(ys), max(ys)
        em, nm = to_utm.transform((lo + hi) / 2, (la0 + la1) / 2)
        rs = rasters(em, nm); out = {}
        for side, f in (('a', fa), ('b', fb)):
            rid = next((r for r, d in rs if d == f), None)
            if rid is None: return None
            name = f'pair_{ax}_{e}_{c}_{side}_{f}.tif'; out[side] = dict(date=f, raster=rid, file=name)
            if os.path.exists(os.path.join(raw, name)): continue   # (fetched by an earlier run)
            w, h = round((e1 - e0) / 2.5), round((n1 - n0) / 2.5)
            q = dict(bbox=f'{e0},{n0},{e1},{n1}', bboxSR=26910, imageSR=26910, size=f'{w},{h}', format='tiff', pixelType='U8', bandIds='0,1,2,3',
                     interpolation='RSP_BilinearInterpolation', mosaicRule=json.dumps({'mosaicMethod': 'esriMosaicLockRaster', 'lockRasterIds': [rid]}), f='image')
            for k in range(4):
                try:
                    with urllib.request.urlopen(SERVICE + '/exportImage?' + urllib.parse.urlencode(q), timeout=600) as r: data = r.read()
                    if data[:4] not in (b'II*\x00', b'MM\x00*'): raise RuntimeError(data[:200])
                    open(os.path.join(raw, name), 'wb').write(data); break
                except Exception as ex: print('  retry', name, ex, flush=True); time.sleep(10 * (k + 1))
            else: sys.exit(f'export failed: {name}')
        return dict(axis=ax, edge=e, cell=c, **out)
    seams = [('lon', i + 1, j, f, fl[(i + 1, j)]) for (i, j), f in fl.items() if fl.get((i + 1, j), f) != f] + \
            [('lat', j + 1, i, f, fl[(i, j + 1)]) for (i, j), f in fl.items() if fl.get((i, j + 1), f) != f]
    with ThreadPoolExecutor(2) as ex: pairs = [p for p in ex.map(band, seams) if p]
    out = dict(service=SERVICE, fetched=datetime.date.today().isoformat(), cells={f'{c[0]},{c[1]}': v for c, v in got.items() if v}, pairs=pairs)
    json.dump(out, open(os.path.join(raw, 'index-air.json'), 'w'), indent=1)
    return out

M_LON, M_LAT = 86600.0, 111000.0   # metres a degree of longitude and of latitude at the lake
SEG = 80   # a seam's split every 80 texels (200 m) along it

def seams_of(raw):
    """where the mosaic really switches flights at each seam between two (the rasters overlap, so it may sit a few hundred metres off the
    cell's edge): over each pair's band (--flights), the fetched mosaic is compared with each flight's raster alone, and the seam is the
    column (row, for a seam along a parallel) that best splits the band into the first flight's and the second's. → [(axis 'lon' | 'lat', the
    edge's index, the row's or column's cell index, [(the latitude or longitude along it, the shift in metres)])]"""
    to_ll = Transformer.from_crs('EPSG:26910', 'EPSG:4326', always_xy=True)
    out = []
    for P in json.load(open(os.path.join(raw, 'index-air.json')))['pairs']:
        ax, e, c = P['axis'], P['edge'], P['cell']
        with rasterio.open(os.path.join(raw, P['a']['file'])) as A, rasterio.open(os.path.join(raw, P['b']['file'])) as B:
            xa, xb, tr, bounds, shape = A.read(), B.read(), A.transform, A.bounds, A.shape
        files = [f for r in ('1.25m', '5.0m') for f in sorted(glob.glob(os.path.join(raw, f'naip_air*_{r}_*.tif')))]   # (the finer first)
        srcs = [rasterio.open(f) for f in files]
        m, mtr = merge(srcs, bounds=tuple(bounds), res=abs(tr.a), nodata=0)
        for s_ in srcs: s_.close()
        h, w = min(shape[0], m.shape[1]), min(shape[1], m.shape[2])
        M, xa, xb = m[:3, :h, :w].astype(np.float32), xa[:3, :h, :w].astype(np.float32), xb[:3, :h, :w].astype(np.float32)
        ok = (M.min(0) > 0) & (xa.min(0) > 0) & (xb.min(0) > 0)
        va, vb = (M.min(0) > 0) & (xa.min(0) > 0), (M.min(0) > 0) & (xb.min(0) > 0)
        isb = ((np.abs(M - xb).sum(0) < np.abs(M - xa).sum(0)) & ok) | (vb & ~va)   # (past the first flight's raster: the second's)
        ok = ok | (va ^ vb)
        if ax == 'lat': isb, ok = isb.T[:, ::-1], ok.T[:, ::-1]   # rows along the seam, columns across it (south to north)
        pts = []
        for r0 in range(0, isb.shape[0], SEG):   # the seam wanders: a split every SEG texels along it
            frac = isb[r0:r0 + SEG].sum(0) / np.maximum(ok[r0:r0 + SEG].sum(0), 1)
            lo = np.concatenate([[0], np.cumsum(frac < 0.5)]); hi = np.concatenate([np.cumsum((frac >= 0.5)[::-1])[::-1], [0]])
            k = int(np.argmax(lo + hi))   # the split with the most columns on their own side
            r = min(r0 + SEG // 2, isb.shape[0] - 1)
            if ax == 'lon': lon, lat = to_ll.transform(tr.c + k * tr.a, tr.f + tr.e * r); pts.append((lat, (lon - e * QQ) * M_LON))
            else: lon, lat = to_ll.transform(tr.c + tr.a * r, tr.f + tr.e * (h - k)); pts.append((lon, (lat - e * QQ) * M_LAT))
        pts.sort()
        out.append((ax, e, c, [(round(float(a), 6), round(float(b), 1)) for a, b in pts]))
    return out

def flight_labels(xs, zs, fl, seams):
    """each point's flight over world xs x zs (an index into the sorted flight dates): its cell's, the seams moved to where they run"""
    X, Z = np.meshgrid(xs, zs)
    lon, lat = TO_LL.transform(X, -Z)
    ci, cj = np.floor(lon / QQ).astype(int), np.floor(lat / QQ).astype(int)
    for ax, e, c, pts in seams:   # the band between the edge and the real seam takes the other side's cell
        sh = np.interp(lat if ax == 'lon' else lon, [p[0] for p in pts], [p[1] for p in pts])
        if ax == 'lon':
            off = (lon / QQ - e) * QQ * M_LON; row = cj == c
            ci[row & (off >= sh) & (off < 0)] = e; ci[row & (off >= 0) & (off < sh)] = e - 1
        else:
            off = (lat / QQ - e) * QQ * M_LAT; col = ci == c
            cj[col & (off >= sh) & (off < 0)] = e; cj[col & (off >= 0) & (off < sh)] = e - 1
    dates = sorted(set(fl.values()))
    lab = np.full(ci.shape, -1, np.int16)
    for (i, j), f in fl.items(): lab[(ci == i) & (cj == j)] = dates.index(f)
    return lab, dates

def balance(raw, ref):
    """one affine map per flight and channel (linear light) onto the flight ref: each pair of flights meeting at a seam was fetched
    whole over the same 1 km band across it (--flights: the service's rasters overlap there), so the map is a least-squares fit on the
    same ground in both (water, gaps and the worst 5 % of residuals out); maps compose along the pairs to ref. → {date: (gain, offset)}"""
    pairs = json.load(open(os.path.join(raw, 'index-air.json')))['pairs']
    fits = {}   # (date a, date b) → (g [3], o [3]): a = g b + o
    for P in pairs:
        with rasterio.open(os.path.join(raw, P['a']['file'])) as A, rasterio.open(os.path.join(raw, P['b']['file'])) as B:
            xa, xb = A.read().astype(np.float32), B.read().astype(np.float32)
        ok = (xa[:3].min(0) > 0) & (xb[:3].min(0) > 0) & (xa[3] > 40) & (xb[3] > 40)
        if ok.sum() < 1000: continue   # (a band over open water: no ground the two flights share)
        ya, yb = srgb2lin(xa[:3])[:, ok], srgb2lin(xb[:3])[:, ok]
        g, o = np.ones(3), np.zeros(3)
        for c in range(3):
            keep = np.ones(ya.shape[1], bool)
            for _ in range(2):
                M = np.stack([yb[c, keep], np.ones(keep.sum())], 1); g[c], o[c] = np.linalg.lstsq(M, ya[c, keep], rcond=None)[0]
                r = np.abs(ya[c] - (g[c] * yb[c] + o[c])); keep = r <= np.percentile(r, 95)
        k = (P['a']['date'], P['b']['date'])
        fits.setdefault(k, []).append((g, o, int(ok.sum())))
    def mean(fs): n = sum(f[2] for f in fs); return sum(f[0] * f[2] for f in fs) / n, sum(f[1] * f[2] for f in fs) / n
    edge = {}   # x: [(y, g, o)]: x = g y + o
    for (a, b), fs in fits.items():
        g, o = mean(fs); edge.setdefault(a, []).append((b, g, o)); edge.setdefault(b, []).append((a, 1 / g, -o / g))
    out, todo = {ref: (np.ones(3), np.zeros(3))}, [ref]   # T_x: ref = g x + o
    while todo:
        a = todo.pop(0); ga, oa = out[a]
        for b, g, o in edge.get(a, []):
            if b not in out: out[b] = (ga * g, ga * o + oa); todo.append(b)
    return out

def decar(d, texel):
    """the cars out: on paving, a texel far from its neighbourhood's median takes the median (d: [4, h, w] float, sRGB levels)"""
    k = max(3, int(round(CARS['win'] / texel)) | 1)
    med = np.stack([ndimage.median_filter(d[b], size=k) for b in range(4)])
    ndvi = (med[3] - med[0]) / (med[3] + med[0] + 1.0)
    L = med[:3].mean(0); chroma = med[:3].max(0) - med[:3].min(0)
    kf = max(3, int(round(CARS['flat'] / texel)) | 1)
    sd = np.sqrt(np.maximum(ndimage.uniform_filter(L * L, kf) - ndimage.uniform_filter(L, kf) ** 2, 0))   # paving is even over 11 m; granite is not
    pave = (ndvi < CARS['ndvi']) & (chroma < CARS['chroma']) & (L > CARS['lum'][0]) & (L < CARS['lum'][1]) & (sd < CARS['std'])
    car = ndimage.binary_dilation(pave & (np.abs(d[:3] - med[:3]).max(0) > CARS['dev']), iterations=1) & pave
    d[:, car] = med[:, car]
    return float(car.mean())

def process(raw, name, x0, z0, w, h, lv, gains=None, fl=None, seams=()):
    """a world rectangle of a tier (its north-west corner, w x h texels): the photo with the cars and the lake out, the flights matched
    and the light taken out (linear), the land mask, the DEM (off the lake never under its level)"""
    texel = TIERS[name]['texel']
    d = warp(raw, name, x0, z0, w, h)
    xs = x0 + (np.arange(w) + 0.5) * texel; zs = z0 + (np.arange(h) + 0.5) * texel
    dem = lsh.composite(lv, xs, zs).astype(np.float32)
    hole = d[:3].max(0) <= 0
    cars = decar(d, texel)
    nir, red = d[3], d[0]
    ndvi = (nir - red) / (nir + red + 1.0)
    lake = lsh.lake(lv, xs, zs)   # (the valleys past the rim lie under the lake's level: land)
    water = (lake & ((dem < 0.15) | ((dem < 4.0) & (ndvi < -0.02) & (nir < 45)))) | hole
    rgb = srgb2lin(np.clip(d[:3], 0, 255))
    if gains:   # the flights matched (balance)
        lab, dates = flight_labels(xs, zs, fl, seams)
        G = np.ones((3, h, w), np.float32); O = np.zeros((3, h, w), np.float32)
        for i, f in enumerate(dates):
            g, o = gains.get(f, (np.ones(3), np.zeros(3))); m = lab == i
            G[:, m] = np.asarray(g, np.float32)[:, None]; O[:, m] = np.asarray(o, np.float32)[:, None]
        sg = 4.0 / texel   # feathered over about 8 m (a wider feather left a band half corrected along it)
        G = np.stack([ndimage.gaussian_filter(G[c], sg) for c in range(3)]); O = np.stack([ndimage.gaussian_filter(O[c], sg) for c in range(3)])
        rgb = np.maximum(rgb * G + O, 0)
    # light: the broad slope's shading at the capture sun out (build_naip.py's), the cast terrain shadow lifted on the finest tiers
    dsm = ndimage.gaussian_filter(dem, max(1.0, 12.0 / texel))
    gz, gx = np.gradient(dsm, texel)
    s = sun_vec(); nl = np.sqrt(gx * gx + 1 + gz * gz)
    lam = np.maximum((-gx * s[0] + s[1] - gz * s[2]) / nl, 0.05) / s[1]
    gain = np.clip(1.0 / (1.0 + STRENGTH * (lam - 1.0)), 0.6, 1.6)
    if texel <= 2:   # (marched on the DEM at about its own 2.4 m, then spread to the texels)
        k = max(1, int(round(2.4 / texel))); sh = cast_shadow(np.ascontiguousarray(dem[::k, ::k]), texel * k, 2.5 * MARGIN)
        gain *= 1.0 + 0.45 * ndimage.zoom(sh, (h / sh.shape[0], w / sh.shape[1]), order=1)
    rgb *= gain[None]
    return rgb, ~water, np.where(lake, dem, np.maximum(dem, 0.0)), dict(cars=cars, water=float(water.mean()))

def grade(rgb):
    out = rgb * np.array(GRADE['wb'], np.float32)[:, None, None]
    Lg = lum(out)
    return np.maximum(Lg[None] + (out - Lg[None]) * GRADE['sat'], 0)

def fill_water(rgb, land):
    if land.all() or not land.any(): return rgb
    idx = ndimage.distance_transform_edt(~land, return_distances=False, return_indices=True)
    return rgb[:, idx[0], idx[1]]

def base_photo(b):
    """the game's ground photo (v2/photo/full/bay, 2 m) over a world box, linear"""
    man = json.load(open(os.path.join(REPO, 'v2/photo/manifest.json')))['sets']['full']['levels']['bay']
    big = np.zeros((man['h'], man['w'], 3), np.uint8)
    for f in glob.glob(os.path.join(REPO, 'v2/photo/full/bay/*.webp')):
        tx, ty = map(int, os.path.basename(f)[:-5].split('-'))
        im = np.asarray(Image.open(f).convert('RGB')); big[ty * 256:ty * 256 + im.shape[0], tx * 256:tx * 256 + im.shape[1]] = im
    i0 = int((b[0] - man['x0']) / man['texel']); j0 = int((b[1] - man['z0']) / man['texel'])
    i1 = int((b[2] - man['x0']) / man['texel']); j1 = int((b[3] - man['z0']) / man['texel'])
    return srgb2lin(np.moveaxis(big[max(j0, 0):j1, max(i0, 0):i1], -1, 0).astype(np.float32))

def save_tile(pm, a8, path, q):
    """one tile: premultiplied sRGB bytes [3, TILE, TILE] and its alpha; no alpha plane where it is whole → the file's bytes"""
    rgb = np.ascontiguousarray(np.moveaxis(pm, 0, -1))
    if a8.min() == 255: Image.fromarray(rgb, 'RGB').save(path, 'WEBP', quality=q, method=6)
    else: Image.fromarray(np.dstack([rgb, a8]), 'RGBA').save(path, 'WEBP', quality=q, method=6, exact=True, alpha_quality=100)
    return os.path.getsize(path)

def build_tier(raw, work, out, name, lv, gains, fl, seams, part=(0, 1)):
    """every tile of a tier → <out>/<name>/<tx>-<ty>.webp and its record (<work>/tier_<name>.<k>.json; part (k, n): only every n-th
    block, from the k-th, so n runs share a tier); the 5 m tier leaves its 4 x 4 mean (premultiplied sRGB levels and alpha, float) in
    <work> for the 20 m tier"""
    T = TIERS[name]; t = T['texel']; cols, rows = grid_of(name); S = TILE * t
    folder = os.path.join(out, name); os.makedirs(folder, exist_ok=True)
    boxes = cover(name)
    need = np.zeros((rows, cols), bool)
    for b in boxes:
        need[max(0, int(math.floor((b[1] - RIM['z0']) / S))):int(math.ceil((b[3] - RIM['z0']) / S)), max(0, int(math.floor((b[0] - RIM['x0']) / S))):int(math.ceil((b[2] - RIM['x0']) / S))] = True
    files = {}; q4 = np.zeros((4, rows * TILE // 4, cols * TILE // 4), np.float32) if name == 't3' else None
    m = int(math.ceil(MARGIN / t)); nth = -1
    for by in range(0, rows, BLOCK):
        for bx in range(0, cols, BLOCK):
            nb = need[by:by + BLOCK, bx:bx + BLOCK]
            if not nb.any(): continue
            nth += 1
            if nth % part[1] != part[0]: continue
            ny, nx = nb.shape; w, h = nx * TILE + 2 * m, ny * TILE + 2 * m
            x0, z0 = RIM['x0'] + bx * S - m * t, RIM['z0'] + by * S - m * t
            rgb, land, dem, info = process(raw, name, x0, z0, w, h, lv, gains, fl, seams)
            if not land.any(): continue
            g = lin2srgb(fill_water(grade(rgb), land)) * 255.0
            a = weight_of(name, x0 + (np.arange(w) + 0.5) * t, z0 + (np.arange(h) + 0.5) * t)
            for j in range(ny):
                for i in range(nx):
                    sl = (slice(m + j * TILE, m + (j + 1) * TILE), slice(m + i * TILE, m + (i + 1) * TILE))
                    a8 = np.clip(a[sl] * 255 + 0.5, 0, 255).astype(np.uint8)
                    if not nb[j, i] or a8.max() == 0 or dem[sl].max() < -0.5: continue   # (no ground over the bed's shallows)
                    pm = np.clip(g[(slice(None), *sl)] * (a8 / 255.0) + 0.5, 0, 255).astype(np.uint8)
                    files[f'{bx + i}-{by + j}'] = save_tile(pm, a8, os.path.join(folder, f'{bx + i}-{by + j}.webp'), T['q'])
                    if q4 is not None:
                        k = TILE // 4; pa = np.concatenate([g[(slice(None), *sl)] * a[sl], a[sl][None] * 255.0])
                        q4[:, (by + j) * k:(by + j + 1) * k, (bx + i) * k:(bx + i + 1) * k] = pa.reshape(4, k, 4, k, 4).mean(axis=(2, 4))
            print(f'  {name} block {bx},{by}: {len(files)} tiles, {sum(files.values()) / 1e6:.2f} MB', flush=True)
    if q4 is not None: assert part[1] == 1; np.save(os.path.join(work, 'drape_t3_quarter.npy'), q4)
    rec = dict(name=name, texel=t, cols=cols, rows=rows, q=T['q'], files=files)
    json.dump(rec, open(os.path.join(work, f'tier_{name}.{part[0]}.json'), 'w'))
    return rec

def mean_tier(work, out, name):
    """the tier that is the 4 x 4 mean of another (its 'from'): the kept mean cut into tiles"""
    T = TIERS[name]; src = TIERS[T['from']]
    assert abs(T['texel'] - 4 * src['texel']) < 1e-9
    q4 = np.load(os.path.join(work, f"drape_{T['from']}_quarter.npy"))
    cols, rows = grid_of(name); folder = os.path.join(out, name); os.makedirs(folder, exist_ok=True)
    files = {}
    for ty in range(rows):
        for tx in range(cols):
            c = np.zeros((4, TILE, TILE), np.float32); part = q4[:, ty * TILE:(ty + 1) * TILE, tx * TILE:(tx + 1) * TILE]; c[:, :part.shape[1], :part.shape[2]] = part
            a8 = np.clip(c[3] + 0.5, 0, 255).astype(np.uint8)
            if a8.max() == 0: continue
            files[f'{tx}-{ty}'] = save_tile(np.clip(c[:3] + 0.5, 0, 255).astype(np.uint8), a8, os.path.join(folder, f'{tx}-{ty}.webp'), T['q'])
    rec = dict(name=name, texel=T['texel'], cols=cols, rows=rows, q=T['q'], files=files)
    json.dump(rec, open(os.path.join(work, f'tier_{name}.0.json'), 'w'))
    return rec

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', required=True); ap.add_argument('--work'); ap.add_argument('--out')
    ap.add_argument('--tiers', default=','.join(TIERS)); ap.add_argument('--part', default='0/1', help='k/n: every n-th block from the k-th (n runs share a tier; clear <out>/<tier> and <work>/tier_<tier>.* first)')
    ap.add_argument('--measure', action='store_true')
    ap.add_argument('--flights', action='store_true', help='ask the service for each quarter quad\'s flight (<raw>/index-air.json)')
    ap.add_argument('--preview', help='a JPEG of the whole basin from the 20 m tier\'s mean (the review sheet)')
    a = ap.parse_args()
    if a.flights: print(json.dumps(ask_flights(a.raw), indent=1)); sys.exit(0)
    os.makedirs(a.work, exist_ok=True)
    man, lv = lsh.load(os.path.join(REPO, 'terrain'), REGION_LEVELS)
    if a.measure:   # the bay's land: the de-lit drape (the 1 m tier) against the game's photo, at the photo's 2 m
        B = LEVELS['airbay']; bb = (B['x0'], B['z0'], B['x1'], B['z1'])
        rgb, land, dem, info = process(a.raw, 't1', B['x0'], B['z0'], int(B['x1'] - B['x0']), int(B['z1'] - B['z0']), lv)
        k = 2; h, w = rgb.shape[1] // k * k, rgb.shape[2] // k * k
        r2 = rgb[:, :h, :w].reshape(3, h // k, k, w // k, k).mean(axis=(2, 4)); l2 = land[:h, :w].reshape(h // k, k, w // k, k).all(axis=(1, 3))
        b = base_photo(bb); hh, ww = min(b.shape[1], r2.shape[1]), min(b.shape[2], r2.shape[2])
        r2, b, l2 = r2[:, :hh, :ww], b[:, :hh, :ww], l2[:hh, :ww] & (dem[:hh * k:k, :ww * k:k] > 2.0)
        md, mb = float(np.median(lum(r2)[l2])), float(np.median(lum(b)[l2]))
        cd, cb = r2[:, l2].mean(1), b[:, l2].mean(1)
        print(json.dumps(dict(median_drape=md, median_game=mb, gain=mb / md, mean_drape=cd.tolist(), mean_game=cb.tolist(),
                              wb=((cb / cb[1]) / (cd / cd[1])).tolist(), **info)))
        sys.exit(0)
    fl = flights_of(a.raw)
    lon0, lat0 = TO_LL.transform(0.0, 0.0)   # the reference: the flight over Fannette Island (the grade's bay)
    ref = fl[(math.floor(lon0 / QQ), math.floor(lat0 / QQ))]
    gains = balance(a.raw, ref)
    seams = seams_of(a.raw)
    print('flights matched to', ref, {f: [np.round(g, 3).tolist(), np.round(o, 4).tolist()] for f, (g, o) in gains.items()}, 'seams', len(seams), flush=True)
    part = tuple(map(int, a.part.split('/')))
    for name in a.tiers.split(','):
        if part[1] == 1:   # (a whole run starts the tier clean)
            shutil.rmtree(os.path.join(a.out, name), ignore_errors=True)
            for f in glob.glob(os.path.join(a.work, f'tier_{name}.*.json')): os.remove(f)
        rec = mean_tier(a.work, a.out, name) if 'from' in TIERS[name] else build_tier(a.raw, a.work, a.out, name, lv, gains, fl, seams, part)
        print(name, f"{len(rec['files'])} tiles at {rec['texel']} m", f"{sum(rec['files'].values()) / 1e6:.2f} MB", flush=True)
    if a.preview:
        q4 = np.load(os.path.join(a.work, 'drape_t3_quarter.npy')); os.makedirs(os.path.dirname(a.preview) or '.', exist_ok=True)
        Image.fromarray(np.ascontiguousarray(np.moveaxis(np.clip(q4[:3] + 0.5, 0, 255).astype(np.uint8), 0, -1)), 'RGB').save(a.preview, quality=88)
    # the manifest: every tier built so far (each run leaves its record in <work>, a part's beside the others'), finest first
    recs = []
    for n in TIERS:
        parts = [json.load(open(p)) for p in sorted(glob.glob(os.path.join(a.work, f'tier_{n}.*.json')))]
        if not parts: continue
        files = dict(sorted(((k, v) for P in parts for k, v in P['files'].items()), key=lambda kv: tuple(map(int, kv[0].split('-')))[::-1]))
        recs.append(dict(name=n, texel=parts[0]['texel'], cols=parts[0]['cols'], rows=parts[0]['rows'], q=parts[0]['q'], tiles=len(files), bytes=sum(files.values()), files=files))
    meta = dict(source='USDA FSA NAIP 2022 (public domain), USGS National Map NAIP Plus ImageServer (exportImage, UTM 10N)', service=SERVICE,
                fetched=[json.load(open(os.path.join(a.raw, 'index-air.json'))).get('fetched')], flights=sorted(set(fl.values())), tile=TILE,
                x0=RIM['x0'], z0=RIM['z0'], x1=RIM['x1'], z1=RIM['z1'], edge=EDGE, rimEdge=RIM_EDGE,
                grade=GRADE, sun=SUN, strength=STRENGTH, tiers=recs, bytes=sum(r['bytes'] for r in recs))
    tmp = os.path.join(a.out, 'manifest.json.part'); json.dump(meta, open(tmp, 'w'), indent=1); os.replace(tmp, os.path.join(a.out, 'manifest.json'))
    print('drape', f"{meta['bytes'] / 1e6:.2f} MB", len(recs), 'tiers')
