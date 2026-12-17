#!/usr/bin/env python3
"""NAIP -> the air drape (v2/photo/air/: the glider's ground as the real aerial photo, render/ground.js loadDrape).

    .venv/bin/python -I tools/ground/build_drape.py --raw <fetched tiles> --work <cache> --out v2/photo/air [--levels airbay,...] [--q 82]
    .venv/bin/python -I tools/ground/build_drape.py --raw <fetched tiles> --work <cache> --measure     the grade's numbers (below)

The raw tiles are fetch_naip.py's (--levels airbay,airwest at 0.6 m, airnw,airsw,airsouth,airport,airstate at 1.25 m; public domain,
ATTRIBUTION.md); every file at a level's source resolution feeds it, so neighbouring boxes overlap. Per level (naip_frame.py LEVELS,
finest first):
  1. merge and warp the 4 bands (R G B NIR, UTM 10N) to the world frame at the level's texel, area-averaged (1 m from 0.6 m, 2.5 m from 1.25 m)
  2. the cars out: on paving (a 5 m neighbourhood with no vegetation, grey, mid-bright, even over 11 m) a texel far from its
     neighbourhood's median takes it
  3. the lake out: the game's DEM under 0.15 m, or a dark, non-vegetated texel in the near infrared under 4 m over the lake (the photo's
     shallows on the DEM's beach), takes the nearest land colour (the game draws the water; no blue fringe in the mips)
  3b. the flights matched: NAIP is a mosaic of quarter quads (3.75' cells, its seams along their edges), each from one flight; a cell
     flown on another day differs in light and haze. --flights asks the service which flight each cell is (its identify, at the
     cell's centre) and fetches both flights' rasters alone over a 1 km band across every seam between two (they overlap there), into
     <raw>/index-air.json; one affine map per flight and channel in linear light, fitted on that same ground and composed onto the
     bay's flight, evens them where the mosaic really switches (feathered over 8 m), so no straight seam crosses the ground
  4. light: the broad slope's shading at the capture sun taken out at build_naip.py's strength (the DEM seen at 12 m or more), the cast
     terrain shadow lifted (1 m levels); the crowns, their shade and the gaps between stay as flown
  5. grade: one white balance for every level and the chroma x GRADE.sat (no oversaturated photo look; the game's air adds the haze);
     GRADE.gain (the bay's land median matched to the game's ground photo, v2/photo/full/bay, by --measure) is applied by the shader
     (terrain/photo.js DRAPE.albedo), so the tiles keep the photo's own brightness and their dark crowns keep their steps in 8 bits
  6. 256 px sRGB WebP tiles (no alpha: the decoder's 255 is the shader's landed flag), the manifest with every tile's bytes
"""
import argparse, glob, json, math, os, sys, time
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
from naip_frame import LEVELS, AIR_LEVELS, PROJ, REPO, utm_bbox
from build_naip import srgb2lin, lin2srgb, lum, smooth, sun_vec, cast_shadow, STRENGTH, SUN

TEXEL = {'airbay': 1.0, 'airwest': 1.0, 'airnw': 2.5, 'airsw': 2.5, 'airsouth': 2.5, 'airport': 2.5, 'airstate': 2.5}
SOURCE = {1.0: '0.6m', 2.5: '1.25m'}   # the fetched files each texel is built from
TILE = 256
# the grade (linear light): --measure over the bay's land puts the drape's de-lit median luminance on the game's photo's at a gain of
# 0.205 (0.1018 → 0.0209); from the air that read dull, dark and cool against the photo itself (the game's own canopy from above was
# lifted 3 × near the eye: render/airFloor.js AIR_FLOOR.gain); at 0.55 level ground under the game's noon sun is as bright on screen as
# the tiles themselves (the west shore from 300 m: the frame's mean 81.9, the tiles' 82.4; at 0.36 it read 68.1); the white balance a little warmer, toward the game's
# mean colour (0.91, 1, 0.81 of the drape's), the chroma × 1.08 (the game's air greys it)
GRADE = dict(gain=0.55, wb=(0.98, 1.0, 0.92), sat=1.08)
CARS = dict(win=5.0, flat=11.0, std=9.0, dev=26, chroma=26, lum=(40, 150), ndvi=0.05)   # metres; sRGB levels; the paving test
SERVICE = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer'
QQ = 3.75 / 60   # a quarter quad's side (degrees)
TO_LL = Transformer.from_crs(PROJ, 'EPSG:4326', always_xy=True)

def warp(raw, name, texel):
    """the fetched tiles at the texel's source resolution that touch a level's box, merged and area-averaged into the world frame:
    float [4, h, w] (R, G, B, NIR in sRGB levels; 0 where no tile reaches), and the number of files"""
    L = LEVELS[name]
    e0, n0, e1, n1 = utm_bbox(L, 4 * texel)
    files = []
    for f in sorted(glob.glob(os.path.join(raw, f'naip_air*_{SOURCE[texel]}_*.tif'))):
        with rasterio.open(f) as s:
            b = s.bounds
            if b.right > e0 and b.left < e1 and b.top > n0 and b.bottom < n1: files.append(f)
    if not files: sys.exit(f'{name}: no {SOURCE[texel]} tiles in {raw}')
    srcs = [rasterio.open(f) for f in files]
    arr, tr = merge(srcs, bounds=(e0, n0, e1, n1), nodata=0)
    crs = srcs[0].crs
    for s in srcs: s.close()
    w = int(round((L['x1'] - L['x0']) / texel)); h = int(round((L['z1'] - L['z0']) / texel))
    dst = np.zeros((4, h, w), np.float32)
    dtr = Affine(texel, 0, L['x0'], 0, -texel, -L['z0'])   # north-up in the world frame: row j at northing -(z0 + (j + .5) texel)
    for b in range(4):
        reproject(arr[b].astype(np.float32), dst[b], src_transform=tr, src_crs=crs, dst_transform=dtr, dst_crs=PROJ, resampling=Resampling.average, src_nodata=0)
    return dst, len(files)

def level_cache(raw, work, name):
    texel = TEXEL[name]; cache = os.path.join(work, f'drape_{name}_{texel:g}m.npy')
    if os.path.exists(cache): return np.load(cache)
    d, _ = warp(raw, name, texel); np.save(cache, d); return d

def cells_of(name, k=1):
    """each texel's quarter-quad cell (lon, lat indices), at every k-th texel"""
    L = LEVELS[name]; t = TEXEL[name] * k
    w = int(round((L['x1'] - L['x0']) / t)); h = int(round((L['z1'] - L['z0']) / t))
    X, Z = np.meshgrid(L['x0'] + (np.arange(w) + 0.5) * t, L['z0'] + (np.arange(h) + 0.5) * t)
    lon, lat = TO_LL.transform(X, -Z)
    fx, fy = lon / QQ, lat / QQ
    return np.floor(fx).astype(int), np.floor(fy).astype(int)

def flights_of(raw):
    """{cell (i, j): flight date} from <raw>/index-air.json (--flights)"""
    f = os.path.join(raw, 'index-air.json')
    if not os.path.exists(f): sys.exit(f'{f}: run --flights first')
    return {tuple(map(int, k.split(','))): v['date'] for k, v in json.load(open(f))['cells'].items()}

def ask_flights(raw):
    """each quarter-quad cell over the drape's levels: its flight (the service's identify at the cell's centre); every seam between two
    flights: each flight's raster alone over a 1 km band across it (exportImage with the raster locked), for balance()"""
    import urllib.parse, urllib.request, datetime
    from concurrent.futures import ThreadPoolExecutor
    cells = set()
    for name in AIR_LEVELS:
        ci, cj = cells_of(name, 16); cells |= set(zip(ci.ravel().tolist(), cj.ravel().tolist()))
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
            name = f'pair_{ax}_{e}_{c}_{side}_{f}.tif'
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
            out[side] = dict(date=f, raster=rid, file=name)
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
        files = [f for f in sorted(glob.glob(os.path.join(raw, 'naip_air*_1.25m_*.tif')))]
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

def flight_labels(name, fl, seams, k=1):
    """each texel's flight (an index into the sorted flight dates): its cell's, the seams moved to where they run"""
    L = LEVELS[name]; t = TEXEL[name] * k
    w = int(round((L['x1'] - L['x0']) / t)); h = int(round((L['z1'] - L['z0']) / t))
    X, Z = np.meshgrid(L['x0'] + (np.arange(w) + 0.5) * t, L['z0'] + (np.arange(h) + 0.5) * t)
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

def process(raw, work, name, lv, gains=None, fl=None, seams=()):
    texel = TEXEL[name]; L = LEVELS[name]
    d = level_cache(raw, work, name)
    h, w = d.shape[1:]
    xs = L['x0'] + (np.arange(w) + 0.5) * texel; zs = L['z0'] + (np.arange(h) + 0.5) * texel
    dem = lsh.composite(lv, xs, zs).astype(np.float32)
    hole = d[:3].max(0) <= 0
    cars = decar(d, texel)
    nir, red = d[3], d[0]
    ndvi = (nir - red) / (nir + red + 1.0)
    water = (dem < 0.15) | ((dem < 4.0) & (ndvi < -0.02) & (nir < 45)) | hole
    rgb = srgb2lin(np.clip(d[:3], 0, 255))
    if gains:   # the flights matched (balance)
        lab, dates = flight_labels(name, fl, seams)
        G = np.ones((3, h, w), np.float32); O = np.zeros((3, h, w), np.float32)
        for i, f in enumerate(dates):
            g, o = gains.get(f, (np.ones(3), np.zeros(3))); m = lab == i
            G[:, m] = np.asarray(g, np.float32)[:, None]; O[:, m] = np.asarray(o, np.float32)[:, None]
        sg = 4.0 / texel   # feathered over about 8 m (a wider feather left a band half corrected along it)
        G = np.stack([ndimage.gaussian_filter(G[c], sg) for c in range(3)]); O = np.stack([ndimage.gaussian_filter(O[c], sg) for c in range(3)])
        rgb = np.maximum(rgb * G + O, 0)
    # light: the broad slope's shading at the capture sun out (build_naip.py's), the cast terrain shadow lifted on the 1 m levels
    dsm = ndimage.gaussian_filter(dem, max(1.0, 12.0 / texel))
    gz, gx = np.gradient(dsm, texel)
    s = sun_vec(); nl = np.sqrt(gx * gx + 1 + gz * gz)
    lam = np.maximum((-gx * s[0] + s[1] - gz * s[2]) / nl, 0.05) / s[1]
    gain = np.clip(1.0 / (1.0 + STRENGTH * (lam - 1.0)), 0.6, 1.6)
    if texel <= 2: gain *= 1.0 + 0.45 * cast_shadow(dem, texel)
    rgb *= gain[None]
    land = ~water
    return rgb, land, dem, dict(cars=cars, water=float(water.mean()))

def grade(rgb):
    out = rgb * np.array(GRADE['wb'], np.float32)[:, None, None]
    Lg = lum(out)
    return np.maximum(Lg[None] + (out - Lg[None]) * GRADE['sat'], 0)

def fill_water(rgb, land):
    if land.all() or not land.any(): return rgb
    idx = ndimage.distance_transform_edt(~land, return_distances=False, return_indices=True)
    return rgb[:, idx[0], idx[1]]

def base_photo(name):
    """the game's ground photo (v2/photo/full/bay, 2 m) over a level's box, linear; None outside the bay"""
    man = json.load(open(os.path.join(REPO, 'v2/photo/manifest.json')))['sets']['full']['levels']['bay']
    L = LEVELS[name]
    big = np.zeros((man['h'], man['w'], 3), np.uint8)
    for f in glob.glob(os.path.join(REPO, 'v2/photo/full/bay/*.webp')):
        tx, ty = map(int, os.path.basename(f)[:-5].split('-'))
        im = np.asarray(Image.open(f).convert('RGB')); big[ty * TILE:ty * TILE + im.shape[0], tx * TILE:tx * TILE + im.shape[1]] = im
    i0 = int((L['x0'] - man['x0']) / man['texel']); j0 = int((L['z0'] - man['z0']) / man['texel'])
    i1 = int((L['x1'] - man['x0']) / man['texel']); j1 = int((L['z1'] - man['z0']) / man['texel'])
    return srgb2lin(np.moveaxis(big[max(j0, 0):j1, max(i0, 0):i1], -1, 0).astype(np.float32))

def save_tiles(rgb_lin, out, name, q):
    a = np.clip(lin2srgb(rgb_lin) * 255 + 0.5, 0, 255).astype(np.uint8)
    h, w = a.shape[1:]; files = {}; total = 0
    os.makedirs(os.path.join(out, name), exist_ok=True)
    for ty in range(math.ceil(h / TILE)):
        for tx in range(math.ceil(w / TILE)):
            t = np.ascontiguousarray(np.moveaxis(a[:, ty * TILE:(ty + 1) * TILE, tx * TILE:(tx + 1) * TILE], 0, -1))
            p = os.path.join(out, name, f'{tx}-{ty}.webp')
            Image.fromarray(t, 'RGB').save(p, 'WEBP', quality=q, method=6)
            files[f'{tx}-{ty}'] = n = os.path.getsize(p); total += n
    return files, total

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', required=True); ap.add_argument('--work', required=True); ap.add_argument('--out')
    ap.add_argument('--levels', default=','.join(AIR_LEVELS)); ap.add_argument('--q', type=int, default=90)
    ap.add_argument('--measure', action='store_true')
    ap.add_argument('--flights', action='store_true', help='ask the service for each quarter quad\'s flight (<raw>/index-air.json)')
    ap.add_argument('--preview', help='a folder for one downsampled JPEG of each graded level (the review sheets)')
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    man, lv = lsh.load(os.path.join(REPO, 'terrain'), ('south',))
    if a.flights: print(json.dumps(ask_flights(a.raw), indent=1)); sys.exit(0)
    if a.measure:   # the bay's land: the de-lit drape against the game's photo, at the photo's 2 m
        rgb, land, dem, info = process(a.raw, a.work, 'airbay', lv)
        k = 2; h, w = rgb.shape[1] // k * k, rgb.shape[2] // k * k
        r2 = rgb[:, :h, :w].reshape(3, h // k, k, w // k, k).mean(axis=(2, 4)); l2 = land[:h, :w].reshape(h // k, k, w // k, k).all(axis=(1, 3))
        b = base_photo('airbay'); hh, ww = min(b.shape[1], r2.shape[1]), min(b.shape[2], r2.shape[2])
        r2, b, l2 = r2[:, :hh, :ww], b[:, :hh, :ww], l2[:hh, :ww] & (dem[:hh * k:k, :ww * k:k] > 2.0)
        md, mb = float(np.median(lum(r2)[l2])), float(np.median(lum(b)[l2]))
        cd, cb = r2[:, l2].mean(1), b[:, l2].mean(1)
        print(json.dumps(dict(median_drape=md, median_game=mb, gain=mb / md, mean_drape=cd.tolist(), mean_game=cb.tolist(),
                              wb=((cb / cb[1]) / (cd / cd[1])).tolist(), **info)))
        sys.exit(0)
    meta_p = os.path.join(a.out, 'manifest.json')
    old = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
    levels = {L['name']: L for L in old.get('levels', [])}
    fl = flights_of(a.raw)
    lon0, lat0 = TO_LL.transform(0.0, 0.0)   # the reference: the flight over Fannette Island (the grade's bay)
    ref = fl[(math.floor(lon0 / QQ), math.floor(lat0 / QQ))]
    gains = balance(a.raw, ref)
    seams = seams_of(a.raw)
    print('flights matched to', ref, {f: [np.round(g, 3).tolist(), np.round(o, 4).tolist()] for f, (g, o) in gains.items()}, 'seams', seams, flush=True)
    for name in a.levels.split(','):
        rgb, land, dem, info = process(a.raw, a.work, name, lv, gains, fl, seams)
        g = fill_water(grade(rgb), land)
        if a.preview:
            os.makedirs(a.preview, exist_ok=True); k = 4 if TEXEL[name] < 2 else 2
            pv = np.clip(lin2srgb(g[:, ::k, ::k]) * 255 + 0.5, 0, 255).astype(np.uint8)
            Image.fromarray(np.ascontiguousarray(np.moveaxis(pv, 0, -1)), 'RGB').save(os.path.join(a.preview, f'{name}.jpg'), quality=88)
        files, total = save_tiles(g, a.out, name, a.q)
        L = LEVELS[name]; t = TEXEL[name]; w = int(round((L['x1'] - L['x0']) / t)); h = int(round((L['z1'] - L['z0']) / t))
        levels[name] = dict(name=name, texel=t, x0=L['x0'], z0=L['z0'], w=w, h=h, cols=math.ceil(w / TILE), rows=math.ceil(h / TILE),
                            tiles=len(files), bytes=total, cars=round(info['cars'], 5), water=round(info['water'], 4), files=files)
        print(name, f'{w}x{h} at {t} m', f'{total / 1e6:.2f} MB', f"cars {info['cars'] * 100:.2f} %", flush=True)
    order = [n for n in AIR_LEVELS if n in levels]
    idx = [os.path.join(a.raw, 'index-air.json')]
    flights = sorted(set(fl.values()))
    meta = dict(source='USDA FSA NAIP 2022 (public domain), USGS National Map NAIP Plus ImageServer (exportImage, UTM 10N)', service=SERVICE,
                fetched=sorted({json.load(open(f)).get('fetched') for f in idx}), flights=flights, tile=TILE, quality=a.q,
                grade=GRADE, sun=SUN, strength=STRENGTH, levels=[levels[n] for n in order], bytes=sum(levels[n]['bytes'] for n in order))
    json.dump(meta, open(meta_p, 'w'), indent=1)
    print('drape', f"{meta['bytes'] / 1e6:.2f} MB", len(order), 'levels')
