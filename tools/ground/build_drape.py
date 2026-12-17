#!/usr/bin/env python3
"""NAIP -> the air drape (v2/photo/air/: the glider's ground as the real aerial photo, render/ground.js loadDrape).

    .venv/bin/python -I tools/ground/fetch_naip.py --out <raw> --air                         the imagery (public domain, ATTRIBUTION.md)
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --flights                    each quarter quad's flight and the seams' bands
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --work <cache> --out v2/photo/air [--tiers t0,...]
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --work <cache> --measure     the grade's numbers (below)
    .venv/bin/python -I tools/ground/build_drape.py --raw <raw> --work <cache> --offset      the photo against the height map's shore (SHIFT)

The drape is a pyramid of tiers (naip_frame.py AIR_TIERS, finest first: 0.6 m, the imagery's own, over Emerald Bay, the airport and the
hill launches; 1 m along the west and south shores; 2.5 m round the rest of the shore; 5 m over the whole basin; 20 m, the whole basin in
one layer, on the wire first). Every tier is one grid of 512 px tiles from the rim box's north-west corner; a tier holds a tile wherever
its boxes or a finer tier's reach land, so the page can always fall from a fine tile to the tier under it. Per tier, in blocks of 8 x 8
tiles with a margin for the filters:
  1. merge and warp the 4 bands (R G B NIR, UTM 10N) of every fetched file at the tier's source resolution into the world frame at the
     tier's texel, area-averaged (0.6 m and 1 m from 0.6 m, 2.5 m from 1.25 m, 5 m from 5 m), moved by SHIFT onto the game's height
     map: the photo's waterline lay 5.1 m south-east of the DEM's shore (--offset: along the lake's shore the waterline is found on
     each point's normal in the near infrared, and one offset plus the lake's lower level that summer is fitted to them all)
  2. the cars out: on paving (a 5 m neighbourhood with no vegetation, grey, mid-bright, even over 11 m) a texel far from its
     neighbourhood's median takes it
  3. the lake out: on Lake Tahoe (lsh.lake: the low valleys past the rim are land) the game's DEM under 0.15 m, or the photo's own
     water under 4 m over the lake (the shallows on the DEM's beach: dark in the near infrared, or greener than it, as clear water
     over sand is), grown by 3 m (the mixed texels of the waterline), takes the shore's colour: the nearest land's, smoothed over
     12 m along the shore and flat past 60 m (the game draws the water; no blue fringe in the mips, no streak of one shore texel
     drawn out over the bed); a tile with no ground over the bed's shallows is not written
  3b. the flights matched: NAIP is a mosaic of quarter quads (3.75' cells, its seams along their edges), each from one flight; a cell
     flown on another day differs in light, haze and exposure. --flights asks the service which flight each cell is (its identify, at
     the cell's centre) and fetches both flights' rasters alone over a 1 km band across a seam between two (they overlap there), into
     <raw>/index-air.json: seams_of finds where the mosaic really switches. NAIP is also flown state by state: the mosaic switches to
     Nevada's flight along the state line, across the cells (state_line finds it in the mosaic). Each zone (a cell's side of that
     line) of another flight is then matched to the bay's flight by three things both hold (anchors, gathered over the 2.5 m tier's
     boxes and kept in <work>/match.json; a zone past them takes its flight's pooled curve): the land's dark end, the forest's crowns and the paving's grey; a tone curve of two
     straight parts per channel, the first from the dark end to the crowns, the second on to the paving. Feathered over 8 m across
     a seam, over 120 m between two zones of one flight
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
from naip_frame import LEVELS, REGION_LEVELS, AIR_NEAR, AIR_SHORE, AIR_TIERS, AIR_TILE, PROJ, REPO, utm_bbox
from build_naip import srgb2lin, lin2srgb, lum, smooth, sun_vec, cast_shadow, STRENGTH, SUN

TILE = AIR_TILE
TIERS = {T['name']: T for T in AIR_TIERS}
RIM = LEVELS['airrim']
EDGE, RIM_EDGE = 200.0, 1500.0   # m: a tier's soft edge inside its boxes' outline; the whole drape's at the rim box's (the far land's look past it)
BLOCK = 8                        # tiles a side of a block
MARGIN = 260.0                   # m round a block: the filters' reach (the cast shadow of a 640 m wall at the capture sun)

def grid(tier, x0, z0, w, h):
    """a world rectangle on a tier's texels (its north-west corner, w x h texels): what the build's steps work on"""
    t = TIERS[tier]['texel']
    return dict(tier=tier, texel=t, src=TIERS[tier]['src'], x0=x0, z0=z0, x1=x0 + w * t, z1=z0 + h * t, w=w, h=h)
def box_grid(tier, name):
    """a fetch box (naip_frame.py LEVELS) on a tier's texels"""
    L = LEVELS[name]; t = TIERS[tier]['texel']
    return grid(tier, L['x0'], L['z0'], int(round((L['x1'] - L['x0']) / t)), int(round((L['z1'] - L['z0']) / t)))
def axes(G, k=1):
    """a grid's texel centres (every k-th): xs, zs"""
    t = G['texel'] * k
    return G['x0'] + (np.arange(G['w'] // k) + 0.5) * t, G['z0'] + (np.arange(G['h'] // k) + 0.5) * t

# the grade (linear light): --measure over the bay's land puts the drape's de-lit median luminance on the game's photo's at a gain of
# 0.205 (0.1018 → 0.0209); from the air that read dull, dark and cool against the photo itself;
# at 0.55 level ground under the game's noon sun is as bright on screen as
# the tiles themselves (the west shore from 300 m: the frame's mean 81.9, the tiles' 82.4; at 0.36 it read 68.1); the white balance a little warmer, toward the game's
# mean colour (0.91, 1, 0.81 of the drape's), the chroma × 1.08 (the game's air greys it)
GRADE = dict(gain=0.55, wb=(0.98, 1.0, 0.92), sat=1.08)
# the photo on the height map (--offset): the photo's waterline lies SHIFT (x east, z south; metres) off the DEM's shore, the fit pooled
# over the levels with a shore on every side (the bay, the west shore, the two round them: 3,328 points, each level within 1.3 m of it)
SHIFT = (3.1, 4.0)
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

def warp(raw, G, shift=SHIFT):
    """the fetched files at the grid's source resolution that touch it, merged and area-averaged into the world frame, the photo moved
    back by shift: float [4, h, w] (R, G, B, NIR in sRGB levels; 0 where no file reaches)"""
    texel = G['texel']; w, h = G['w'], G['h']
    e0, n0, e1, n1 = utm_bbox(G, 4 * texel + 10)
    files = []
    for f in sorted(glob.glob(os.path.join(raw, f"naip_air*_{G['src']}_*.tif"))):
        with rasterio.open(f) as s:
            b = s.bounds
            if b.right > e0 and b.left < e1 and b.top > n0 and b.bottom < n1: files.append(f)
    dst = np.zeros((4, h, w), np.float32)
    if not files: return dst
    srcs = [rasterio.open(f) for f in files]
    arr, tr = merge(srcs, bounds=(e0, n0, e1, n1), nodata=0)
    crs = srcs[0].crs
    for s in srcs: s.close()
    # north-up in the world frame: row j at northing -(z0 + (j + .5) texel); the texel at world (x, z) reads the photo at (x, z) + shift
    dtr = Affine(texel, 0, G['x0'] + shift[0], 0, -texel, -(G['z0'] + shift[1]))
    for b in range(4):
        reproject(arr[b].astype(np.float32), dst[b], src_transform=tr, src_crs=crs, dst_transform=dtr, dst_crs=PROJ, resampling=Resampling.average, src_nodata=0)
    return dst

def grid_cache(raw, work, G, shift=SHIFT):
    """a grid's warp, kept in <work> (the grids the matching reads: the state line's box, the basin)"""
    cache = os.path.join(work, f"drape_{G['tier']}_{G['x0']:.0f}_{G['z0']:.0f}_{G['w']}x{G['h']}_{shift[0]:+.1f}_{shift[1]:+.1f}.npy")
    if os.path.exists(cache): return np.load(cache)
    d = warp(raw, G, shift); np.save(cache, d); return d

def grid_dem(lv, G, k=1):
    """the game's height map at a grid's texel centres (every k-th)"""
    return lsh.composite(lv, *axes(G, k)).astype(np.float32)

def shore_points(d, dem, texel):
    """the photo's waterline against the height map's shore: along the lake's shore (the DEM's 0 m line, on a slope over 0.08), each
    point's normal toward the water and where on it (-25 to 25 m) the near infrared goes dark for good. → rows (nx, nz, 1 / slope)
    and the waterline's place d (m), for the fit d = offset . n + drop / slope (the lake stood lower that summer)"""
    nir = ndimage.gaussian_filter(d[3], 1.5 / texel); hole = (d[:3].max(0) <= 0).astype(np.float32)
    gz, gx = np.gradient(ndimage.gaussian_filter(dem, 4 / texel), texel); sl = np.hypot(gx, gz)
    lab, n = ndimage.label(ndimage.binary_opening(dem < 0.0, iterations=int(6 / texel)))
    if n == 0: return np.zeros((0, 3)), np.zeros(0)
    lake = lab == 1 + int(np.argmax(ndimage.sum(lab > 0, lab, range(1, n + 1))))   # (the lake itself, not a pond)
    jj, ii = np.nonzero(lake & ~ndimage.binary_erosion(lake)); jj, ii = jj[::3], ii[::3]
    s = sl[jj, ii]; ok = s > 0.08; jj, ii, s = jj[ok], ii[ok], s[ok]
    nx, nz = -gx[jj, ii] / s, -gz[jj, ii] / s
    T = np.arange(-25, 25.01, 0.5)
    P = np.stack([ndimage.map_coordinates(nir, [jj + nz * a / texel, ii + nx * a / texel], order=1, mode='nearest') for a in T], 1)
    H = np.stack([ndimage.map_coordinates(hole, [jj + nz * a / texel, ii + nx * a / texel], order=1, mode='nearest') for a in T], 1).max(1)
    lo, hi = np.percentile(P, 10, axis=1), np.percentile(P, 90, axis=1)
    stay = np.flip(np.cumprod(np.flip(P < ((lo + hi) / 2)[:, None], 1), 1), 1)   # dark from here to the water's end of the line
    first = np.argmax(stay, 1)
    good = (hi - lo > 35) & (lo < 40) & (H < 0.01) & stay.any(1) & (first > 2) & (first < len(T) - 2)   # bright land, dark water, no gap
    return np.stack([nx, nz, 1 / s], 1)[good], T[first][good] - 0.25

def shore_fit(A, y):
    """→ (dx, dz, the lake's drop, the residual's median): least squares, the worst fifth of the points dropped (four rounds)"""
    keep = np.ones(len(y), bool)
    for _ in range(4):
        sol = np.linalg.lstsq(A[keep], y[keep], rcond=None)[0]; r = np.abs(y - A @ sol); keep = r <= np.percentile(r, 80)
    return float(sol[0]), float(sol[1]), float(sol[2]), float(np.median(r[keep]))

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
    flights: each flight's raster alone over a 1 km band across it (exportImage with the raster locked), for seams_of()"""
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
    # every seam between two flights: both flights' rasters over the same band across it (each locked in turn), for seams_of()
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

OFFSET_BOXES = (('airbay', 't1'), ('airwest', 't1'), ('airnw', 't2'), ('airsw', 't2'), ('airsouth', 't2'), ('airstate', 't2'))   # --offset: the boxes with a long shore, each on a tier its fetch feeds
STATE = dict(box='airstate', tier='t2', corner=(39.0, -120.0), south=(35.0, -114.633), reach=800.0, turn=2.0, win=16)   # the oblique California-Nevada line: from its corner in the lake toward its end at the Colorado; the search (m, degrees, texels)
FROM_LL = Transformer.from_crs('EPSG:4326', PROJ, always_xy=True)

def state_line(raw, work, lv):
    """NAIP is flown state by state, and the mosaic switches from California's flight to Nevada's along the state line, across the
    quarter quads (above Stateline, through the forest). The line as the mosaic draws it: from the surveyed corner and bearing, the
    offset (within STATE.reach) and turn (within STATE.turn) at which the blue's share of the colour (the haze: what differs most
    between the flights) steps most from one side to the other, summed along the line over STATE.box's land.
    → (x0, z0, dx/dz): south of the corner (z > z0) Nevada is where x > x0 + dx/dz (z - z0)"""
    L = box_grid(STATE['tier'], STATE['box']); texel = L['texel']
    d = grid_cache(raw, work, L); dem = grid_dem(lv, L)
    ok = (dem > 2.0) & (d[:3].max(0) > 0)
    b = ndimage.uniform_filter(np.where(ok, d[2] / (d[:3].sum(0) + 1.0), 0), (9, 1)); n = ndimage.uniform_filter(ok.astype(np.float32), (9, 1))
    W = STATE['win']; h, w = b.shape
    cb, cn = np.cumsum(np.pad(b, ((0, 0), (1, 0))), 1), np.cumsum(np.pad(n, ((0, 0), (1, 0))), 1)
    ks = np.arange(W, w - W)
    nl, nr = cn[:, ks] - cn[:, ks - W], cn[:, ks + W] - cn[:, ks]
    step = np.where((nl > W / 2) & (nr > W / 2), (cb[:, ks + W] - cb[:, ks]) / np.maximum(nr, 1e-6) - (cb[:, ks] - cb[:, ks - W]) / np.maximum(nl, 1e-6), 0)   # [row, column - W]: east less west
    (xc, yc), (xs, ys) = FROM_LL.transform(STATE['corner'][1], STATE['corner'][0]), FROM_LL.transform(STATE['south'][1], STATE['south'][0])
    zc = -yc; bearing = math.atan2(xs - xc, -ys - zc)   # the line's direction: dx/dz = its tangent (z south)
    rows = np.arange(h); zs = L['z0'] + (rows + 0.5) * texel
    best = None
    for da in np.arange(-STATE['turn'], STATE['turn'] + 0.01, 0.25):
        t = math.tan(bearing + math.radians(da))
        for off in np.arange(-STATE['reach'], STATE['reach'] + 0.1, 2.5):
            k = np.round((xc + off + t * (zs - zc) - L['x0']) / texel - 0.5).astype(int) - W
            m = (k >= 0) & (k < len(ks))
            if m.sum() < 200: continue
            v = float(step[rows[m], k[m]].sum())
            if best is None or v > best[0]: best = (v, xc + off, t, int(m.sum()))
    if best is None or best[0] / best[3] < 0.01: sys.exit('the state line: no step found in the mosaic')
    return best[1], zc, best[2]

def in_nevada(line, x, z, ci):
    """Nevada's side of the state line: east of the oblique line (state_line) south of its corner in the lake; north of it the line
    runs due north along the quarter quads' own edge, so there it is the cells east of the corner's (ci: a point's cell, moved to
    where the mosaic's seam really runs)"""
    return np.where(z > line[1], x > line[0] + line[2] * (z - line[1]), ci >= math.floor(STATE['corner'][1] / QQ + 1e-9))

def zones(G, seams, line, k=1):
    """each texel's quarter-quad cell (lon, lat indices; every k-th texel), the seams between California's flights moved to where they
    run, and whether it lies on Nevada's side of the state line"""
    X, Z = np.meshgrid(*axes(G, k))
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
    return ci, cj, in_nevada(line, X, Z, ci)

def zone_flights(fl, line):
    """→ (a zone's flight: (cell i, cell j, Nevada's side) → date, Nevada's flight): a cell is named by the flight at its centre; its
    texels on the other side of the state line are Nevada's flight, or the flight of the nearest cell whose centre is California's"""
    def centre(c): x, y = FROM_LL.transform((c[0] + 0.5) * QQ, (c[1] + 0.5) * QQ); return x, -y
    nv = {c: bool(in_nevada(line, *centre(c), c[0])) for c in fl}
    dates = [fl[c] for c in fl if nv[c]]; nevada = max(set(dates), key=dates.count) if dates else None
    ca = [c for c in fl if not nv[c]]
    def of(key):
        c = (key[0], key[1])
        if key[2]: return nevada or fl.get(c)
        if c in fl and not nv[c]: return fl[c]
        return fl[min(ca, key=lambda q: (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2)] if ca else fl.get(c)
    return of, nevada

ANCHOR = dict(dark=0.5, veg=0.3, crown=35, land=3.0, few=(20000, 3000), gain=(0.3, 1.8))   # the dark end (percentile); the forest: NDVI over veg once the haze is out, land m over the lake; the crowns' percentile; the least forest and paving texels a zone is fitted on; the gains' bounds

def paving(d):
    """grey, mid-bright, unvegetated ground (sRGB levels [4, h, w]): the roads, the lots, the roofs' gravel"""
    L = d[:3].mean(0); ndvi = (d[3] - d[0]) / (d[3] + d[0] + 1.0)
    return (ndvi < CARS['ndvi']) & (d[:3].max(0) - d[:3].min(0) < CARS['chroma']) & (L > 60) & (L < 170)

def anchors(raw, work, lv, grids, fl, seams, line, ref):
    """one tone curve per channel (linear light, two straight parts) for every zone (a cell's side of the state line) of a flight other
    than ref, onto ref's flight, from three things every zone holds. Over the grids (the 2.5 m tier's boxes, every second texel)
    each zone's land is gathered. Its dark end (the deep shade: the 0.5th percentile of each band) against the reference flight's is the haze; with that
    out, the forest is the land with a near-infrared NDVI over ANCHOR.veg (as raw, a hazy flight's NDVI falls and only its lawns
    pass). Up to the crowns (the forest's 35th percentile: under the lawns and meadows a town adds) each channel runs straight from
    the dark end to the crowns, both landing on the reference's: the forest keeps its depth and its green. Past the crowns red and
    blue turn toward the paving, which keeps the reference paving's grey at the brightness green's line gives it (one straight line
    through the forest turned the roads green; one through the crowns and the paving took the shade to black). A zone with too
    little forest, or a part past the gains' bounds, takes its flight's pooled fit; one with too little paving, or paving
    that gives no second part within the bounds (a wooded slope), its own first part and the pooled second.
    → {zone: (gain [3], offset [3], the gain past the knee less the gain [3], the knee [3])} and under ('pool', a flight) its pooled
    fit, the reference's dark end [3]"""
    of, _ = zone_flights(fl, line)
    S = {}
    for G in grids:
        d = grid_cache(raw, work, G)[:, ::2, ::2]; dem = grid_dem(lv, G, 2); ci, cj, nv = zones(G, seams, line, 2)
        land = (dem > ANCHOR['land']) & (d[:3].max(0) > 0); pave = land & paving(d); lin = srgb2lin(d)
        key = ((ci - ci.min()) * 2000 + (cj - cj.min()) * 2 + nv).astype(np.int32) + 1
        for n, sl in enumerate(ndimage.find_objects(key), 1):   # a zone at a time, inside its own box
            if sl is None: continue
            m = key[sl] == n; j0, i0 = np.argwhere(m)[0]; z = (int(ci[sl][j0, i0]), int(cj[sl][j0, i0]), bool(nv[sl][j0, i0]))
            if of(z): e = S.setdefault(z, ([], [])); e[0].append(lin[(slice(None), *sl)][:, m & land[sl]]); e[1].append(lin[(slice(None, 3), *sl)][:, m & pave[sl]])
    S = {z: (np.concatenate(a, 1), np.concatenate(p, 1)) for z, (a, p) in S.items()}
    flights = sorted(set(of(z) for z in S))
    pool = {f: (np.concatenate([S[z][0] for z in S if of(z) == f], 1), np.concatenate([S[z][1] for z in S if of(z) == f], 1)) for f in flights}
    def forest(a, dark0=None):   # → (the land's dark end [4], the forest's samples [3, n] with the haze against dark0 out)
        dark = np.percentile(a, ANCHOR['dark'], axis=1)
        c = a - (dark - (dark if dark0 is None else dark0))[:, None]
        return dark, a[:3, (c[3] - c[0]) / (c[3] + c[0] + 1e-3) > ANCHOR['veg']]
    D0, v0 = forest(pool[ref][0])
    V, P = np.percentile(v0, ANCHOR['crown'], axis=1), np.median(pool[ref][1], 1)
    def fit(a, p, past=None):   # → the zone's curve, or None where it holds too little forest or a part leaves the gains' bounds; past: the gains past the knee for a zone whose paving is too little or gives none within the bounds
        if a.shape[1] < ANCHOR['few'][0]: return None   # (a zone of open water or of the low valleys: no land gathered)
        dark, v = forest(a, D0)
        if v.shape[1] < ANCHOR['few'][0] or (past is None and p.shape[1] < ANCHOR['few'][1]): return None
        vm = np.percentile(v, ANCHOR['crown'], axis=1)
        g = (V - D0[:3]) / np.maximum(vm - dark[:3], 1e-4); o = V - g * vm
        lo_, hi_ = ANCHOR['gain']; hi = None
        if p.shape[1] >= ANCHOR['few'][1]:
            pm = np.median(p, 1)
            k = (g[1] * pm[1] + o[1]) / P[1]   # the paving's brightness here, of the reference's (green's line carried on)
            hi = (k * P - V) / np.maximum(pm - vm, 1e-4); hi[1] = g[1]
            if hi.min() < lo_ or hi.max() > hi_: hi = None
        hi = past if hi is None else hi
        if hi is None or g.min() < lo_ or g.max() > hi_: return None
        return g, o, hi - g, vm
    pooled = {f: fit(*pool[f]) for f in flights if f != ref}
    def of_zone(z):
        a, p = S[z]; q = pooled[of(z)]
        return fit(a, p, q and q[0] + q[2]) or q
    # (a zone no grid reaches, the far high ground, takes its flight's pooled fit: ('pool', the flight))
    return {**{('pool', f): q for f, q in pooled.items() if q}, **{z: of_zone(z) for z in S if of(z) != ref and of_zone(z)}}, D0[:3]

IDENT = (np.ones(3), np.zeros(3), np.zeros(3), np.zeros(3))   # a zone of the reference flight: as flown

def anchor_fields(G, fl, seams, line, A, k=1):
    """the zones' curves as fields over a grid ([4, 3, h, w]: gain, offset, the gain's change past the knee, the knee): feathered over
    120 m between two zones of one flight (their seam is not found, and their curves differ little), then over 8 m across the seams
    between flights (found: a wider feather left a band half corrected along them); made at every k-th texel and spread to them all"""
    texel = G['texel'] * k; ci, cj, nv = zones(G, seams, line, k); of, _ = zone_flights(fl, line)
    X = np.zeros((4, 3) + ci.shape, np.float32); F = np.full(ci.shape, -1, np.int16)
    dates = sorted(set(fl.values()))
    for z in set(zip(ci.ravel().tolist(), cj.ravel().tolist(), nv.ravel().tolist())):
        m = (ci == z[0]) & (cj == z[1]) & (nv == z[2])
        for i, v in enumerate(A.get(z) or A.get(('pool', of(z))) or IDENT): X[i][:, m] = np.asarray(v, np.float32)[:, None]
        if of(z): F[m] = dates.index(of(z))
    for f in range(len(dates)):
        m = F == f
        if not m.any() or np.unique(ci[m] * 100000 + cj[m]).size < 2: continue   # (one cell: nothing to feather)
        wm = np.maximum(ndimage.gaussian_filter(m.astype(np.float32), 60.0 / texel), 1e-6)
        for i in range(4):
            for ch in range(3): X[i, ch][m] = (ndimage.gaussian_filter(X[i, ch] * m, 60.0 / texel) / wm)[m]
    for i in range(4):
        for ch in range(3): X[i, ch] = ndimage.gaussian_filter(X[i, ch], 4.0 / texel)
    return X if k == 1 else np.stack([np.stack([ndimage.zoom(X[i, ch], (G['h'] / X.shape[2], G['w'] / X.shape[3]), order=1) for ch in range(3)]) for i in range(4)])

def decar(d, texel):
    """the cars out: on paving, a texel far from its neighbourhood's median takes the median (d: [4, h, w] float, sRGB levels); under
    1 m a texel the median is taken on every second texel (a car is 2 m wide) and spread"""
    f = 2 if texel < 1 else 1
    k = max(3, int(round(CARS['win'] / (texel * f))) | 1)
    med = np.stack([ndimage.median_filter(d[b, ::f, ::f], size=k) for b in range(4)])
    if f > 1: med = np.repeat(np.repeat(med, f, axis=1), f, axis=2)[:, :d.shape[1], :d.shape[2]]
    ndvi = (med[3] - med[0]) / (med[3] + med[0] + 1.0)
    L = med[:3].mean(0); chroma = med[:3].max(0) - med[:3].min(0)
    kf = max(3, int(round(CARS['flat'] / texel)) | 1)
    sd = np.sqrt(np.maximum(ndimage.uniform_filter(L * L, kf) - ndimage.uniform_filter(L, kf) ** 2, 0))   # paving is even over 11 m; granite is not
    pave = (ndvi < CARS['ndvi']) & (chroma < CARS['chroma']) & (L > CARS['lum'][0]) & (L < CARS['lum'][1]) & (sd < CARS['std'])
    car = ndimage.binary_dilation(pave & (np.abs(d[:3] - med[:3]).max(0) > CARS['dev']), iterations=1) & pave
    d[:, car] = med[:, car]
    return float(car.mean())

WATER = dict(low=4.0, nir=45, ndvi=-0.02, ndwi=0.15, grow=3.0, smooth=12.0, flat=60.0)   # the photo's water under low m over the lake; the fill (m)

def process(raw, G, lv, fl=None, seams=(), line=None, A=None, dark=None, d=None):
    """a grid's photo with the cars and the lake out, the flights matched and the light taken out (linear), the land mask, the DEM (off
    the lake never under its level); d: its warp, when it is already made"""
    texel = G['texel']; h, w = G['h'], G['w']
    d = warp(raw, G) if d is None else d
    dem = grid_dem(lv, G)
    hole = d[:3].max(0) <= 0
    cars = decar(d, texel)
    nir, red = d[3], d[0]
    ndvi = (nir - red) / (nir + red + 1.0); ndwi = (d[1] - nir) / (d[1] + nir + 1.0)
    lake = lsh.lake(lv, *axes(G))   # (the valleys past the rim lie under the lake's level: land)
    wet = (dem < WATER['low']) & (((ndvi < WATER['ndvi']) & (nir < WATER['nir'])) | (ndwi > WATER['ndwi']))   # the photo's own water on the DEM's beach
    water = lake & ((dem < 0.15) | ndimage.binary_dilation(wet, iterations=max(1, round(WATER['grow'] / texel))) & (dem < WATER['low'])) | hole
    rgb = srgb2lin(np.clip(d[:3], 0, 255))
    if A is not None:   # the flights matched (anchors)
        Gn, O, dG, K = anchor_fields(G, fl, seams, line, A, max(1, int(round(2.0 / texel))))   # (the fields at about 2 m: their finest feather is 8 m)
        y = rgb * Gn + O + dG * np.maximum(rgb - K, 0)
        # a matched texel under twice the reference's dark end eases to it (a toe): shade deeper than its zone's dark end keeps
        # its steps and never reaches black
        T = np.maximum(2.0 * dark, 1e-3)[:, None, None].astype(np.float32)
        rgb = np.where((y < T) & (np.abs(O).sum(0) > 1e-6)[None], T * np.exp(np.minimum(y, T) / T - 1.0), np.maximum(y, 0))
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

def fill_water(rgb, land, texel):
    """the water takes the shore's colour: the nearest land texel's, smoothed over WATER.smooth along the shore (one texel's colour
    is not drawn out into a streak over the bed) and easing to the shore's mean by WATER.flat from the land"""
    if land.all() or not land.any(): return rgb
    dist, idx = ndimage.distance_transform_edt(~land, return_indices=True)
    near = rgb[:, idx[0], idx[1]]
    edge = land & ndimage.binary_dilation(~land, iterations=2)
    mean = rgb[:, edge].mean(1) if edge.any() else rgb[:, land].mean(1)
    soft = np.stack([ndimage.gaussian_filter(near[c], WATER['smooth'] / texel) for c in range(3)])
    far = smooth(0.3 * WATER['flat'], WATER['flat'], dist * texel)
    fill = soft * (1 - far) + mean[:, None, None] * far
    k = smooth(0.0, 2.0, dist * texel)   # (the first 2 m ease from the land's own texels)
    return np.where(land, rgb, near * (1 - k) + fill * k)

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

def build_tier(raw, work, out, name, lv, M, part=(0, 1)):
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
            rgb, land, dem, info = process(raw, grid(name, x0, z0, w, h), lv, **M)
            if not land.any(): continue
            g = lin2srgb(fill_water(grade(rgb), land, t)) * 255.0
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
    ap.add_argument('--offset', action='store_true', help='the photo against the height map\'s shore: each box as fetched and as built (SHIFT), and the pooled fit')
    ap.add_argument('--flights', action='store_true', help='ask the service for each quarter quad\'s flight (<raw>/index-air.json)')
    ap.add_argument('--preview', help='a JPEG of the whole basin from the 20 m tier\'s mean (the review sheet)')
    a = ap.parse_args()
    if a.flights: print(json.dumps(ask_flights(a.raw), indent=1)); sys.exit(0)
    os.makedirs(a.work, exist_ok=True)
    man, lv = lsh.load(os.path.join(REPO, 'terrain'), REGION_LEVELS)
    if a.offset:
        pool = []
        for name, tier in OFFSET_BOXES:
            G = box_grid(tier, name); dem = grid_dem(lv, G); row = dict(box=name)
            for what, sh in (('fetched', (0.0, 0.0)), ('built', SHIFT)):
                A, y = shore_points(grid_cache(a.raw, a.work, G, sh), dem, G['texel'])
                if len(y) < 200: row[what] = dict(points=len(y)); continue
                dx, dz, drop, res = shore_fit(A, y); row[what] = dict(points=len(y), dx=round(dx, 2), dz=round(dz, 2), drop=round(drop, 2), residual=round(res, 2))
                if what == 'fetched' and res < 1.5 and len(y) >= 400: pool.append((A, y))   # a long shore, a tight fit
            print(json.dumps(row), flush=True)
        if pool:
            A, y = np.concatenate([p[0] for p in pool]), np.concatenate([p[1] for p in pool])
            dx, dz, drop, res = shore_fit(A, y)
            print(json.dumps(dict(pooled=dict(boxes=len(pool), points=len(y), dx=round(dx, 2), dz=round(dz, 2), drop=round(drop, 2), residual=round(res, 2)), SHIFT=SHIFT)))
        sys.exit(0)
    if a.measure:   # the bay's land: the de-lit drape (the 1 m tier) against the game's photo, at the photo's 2 m
        B = LEVELS['airbay']
        rgb, land, dem, info = process(a.raw, box_grid('t1', 'airbay'), lv)
        k = 2; h, w = rgb.shape[1] // k * k, rgb.shape[2] // k * k
        r2 = rgb[:, :h, :w].reshape(3, h // k, k, w // k, k).mean(axis=(2, 4)); l2 = land[:h, :w].reshape(h // k, k, w // k, k).all(axis=(1, 3))
        b = base_photo((B['x0'], B['z0'], B['x1'], B['z1'])); hh, ww = min(b.shape[1], r2.shape[1]), min(b.shape[2], r2.shape[2])
        r2, b, l2 = r2[:, :hh, :ww], b[:, :hh, :ww], l2[:hh, :ww] & (dem[:hh * k:k, :ww * k:k] > 2.0)
        md, mb = float(np.median(lum(r2)[l2])), float(np.median(lum(b)[l2]))
        cd, cb = r2[:, l2].mean(1), b[:, l2].mean(1)
        print(json.dumps(dict(median_drape=md, median_game=mb, gain=mb / md, mean_drape=cd.tolist(), mean_game=cb.tolist(),
                              wb=((cb / cb[1]) / (cd / cd[1])).tolist(), **info)))
        sys.exit(0)
    fl = flights_of(a.raw)
    lon0, lat0 = TO_LL.transform(0.0, 0.0)   # the reference: the flight over Fannette Island (the grade's bay)
    ref = fl[(math.floor(lon0 / QQ), math.floor(lat0 / QQ))]
    seams = seams_of(a.raw)
    # the matching, made once for every tier's run (<work>/match.json): the state line, each zone's curve, the reference's dark end
    match_p = os.path.join(a.work, 'match.json')
    if not os.path.exists(match_p):
        line = state_line(a.raw, a.work, lv)
        A, dark = anchors(a.raw, a.work, lv, [box_grid('t2', n) for n in AIR_NEAR + AIR_SHORE], fl, seams, line, ref)
        r64 = lambda v, n: np.round(np.asarray(v, np.float64), n).tolist()
        of, nevada = zone_flights(fl, line)
        curve = lambda f, g, o, dg, k: dict(flight=f, gain=r64(g, 3), offset=r64(o, 4), gainPast=r64(g + dg, 3), knee=r64(k, 4))
        matched = {f"{z[0]},{z[1]},{'nv' if z[2] else 'ca'}": curve(of(z), *A[z]) for z in sorted(z for z in A if z[0] != 'pool')}
        pooled = {z[1]: curve(z[1], *A[z]) for z in A if z[0] == 'pool'}
        tmp = match_p + f'.{os.getpid()}'; json.dump(dict(line=r64(line, 4), nevada=nevada, dark=r64(dark, 6), matched=matched, pooled=pooled), open(tmp, 'w'), indent=1); os.replace(tmp, match_p)
    MJ = json.load(open(match_p)); line = tuple(MJ['line'])
    back = lambda z: (np.array(z['gain']), np.array(z['offset']), np.array(z['gainPast']) - np.array(z['gain']), np.array(z['knee']))
    A = {**{(int(k.split(',')[0]), int(k.split(',')[1]), k.endswith(',nv')): back(z) for k, z in MJ['matched'].items()}, **{('pool', f): back(z) for f, z in MJ['pooled'].items()}}
    print('the state line', line, 'Nevada', MJ['nevada'], 'the dark end', MJ['dark'], len(A), 'zones matched to', ref, flush=True)
    M = dict(fl=fl, seams=seams, line=line, A=A, dark=np.array(MJ['dark']))
    part = tuple(map(int, a.part.split('/')))
    for name in filter(None, a.tiers.split(',')):   # (--tiers '': the manifest alone, from the records in <work>)
        if part[1] == 1:   # (a whole run starts the tier clean)
            shutil.rmtree(os.path.join(a.out, name), ignore_errors=True)
            for f in glob.glob(os.path.join(a.work, f'tier_{name}.*.json')): os.remove(f)
        rec = mean_tier(a.work, a.out, name) if 'from' in TIERS[name] else build_tier(a.raw, a.work, a.out, name, lv, M, part)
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
                shift=SHIFT, stateLine=list(line), matched=MJ['matched'], pooled=MJ['pooled'],
                grade=GRADE, sun=SUN, strength=STRENGTH, tiers=recs, bytes=sum(r['bytes'] for r in recs))
    tmp = os.path.join(a.out, 'manifest.json.part'); json.dump(meta, open(tmp, 'w'), indent=1); os.replace(tmp, os.path.join(a.out, 'manifest.json'))
    print('drape', f"{meta['bytes'] / 1e6:.2f} MB", len(recs), 'tiers')
