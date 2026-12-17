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
  3a. the other lakes: water in the photo off Lake Tahoe on ground the DEM holds flat (Fallen Leaf, Cascade, Marlette: the lidar's
     lake surfaces), over POND.area, holes filled, grown by 3 m, takes one still colour (POND.rgb), so no flight's glare or seam lies on
     it (the terrain's own pond, under no drape, is the cover's coarse class: green blotches over the water)
  3b. the flights matched: NAIP is a mosaic of quarter quads (3.75' cells, its seams along their edges), each from one flight; a cell
     flown on another day differs in light, haze and exposure. --flights asks the service which flight each cell is (its identify, at
     the cell's centre) and fetches both flights' rasters alone over a 1 km band across a seam between two (they overlap there), into
     <raw>/index-air.json: seams_of finds, texel by texel, which raster the mosaic holds in each band. NAIP is also flown state by
     state: the mosaic switches to Nevada's flight along the state line, across the cells (state_line finds it in the mosaic). Each
     flight is matched to the bay's by the pairs' bands (pair_curves: the same ground as both flew it, quantile against quantile; a
     tone curve of two straight parts per channel, kept in <work>/match.json), feathered over 8 m across a seam; what is left at a
     seam is levelled, in tone and in haze, over about a kilometre each side (level_field)
  4. light: the broad slope's shading at the capture sun taken out at build_naip.py's strength (the DEM seen at 12 m or more), the cast
     terrain shadow lifted (the 0.6 m and 1 m tiers); the crowns, their shade and the gaps between stay as flown
  5. grade: one white balance for every tier and the chroma x GRADE.sat (no oversaturated photo look; the game's air adds the haze);
     GRADE.gain (the bay's land median matched to the game's ground photo, v2/photo/full/bay, by --measure) is applied by the shader
     (terrain/photo.js DRAPE.albedo), so the tiles keep the photo's own brightness and their dark crowns keep their steps in 8 bits
  6. the tier's edge: its weight falls to nothing over EDGE m inside its boxes' outline (RIM_EDGE m at the rim box's: the far land's own look past it), carried in the
     tiles' alpha, the colour straight; the page premultiplies as it decodes (its mips and its bilinear reads then never mix in an
     unlanded neighbour's black)
  7. 512 px sRGB WebP tiles (no alpha plane where a tile is whole), the manifest with every tile's bytes; the 20 m tier is the 4 x 4
     mean of the 5 m tier's texels (premultiplied, then straight again), kept in <work> by the 5 m tier's run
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
from naip_frame import LEVELS, REGION_LEVELS, AIR_TIERS, AIR_TILE, PROJ, REPO, TO_UTM, utm_bbox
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
SEAM = dict(win=7, island=3, other=65)   # the seam's mask: a texel's side by the majority over win x win texels (2.5 m), islands under island texels opened out; other: the mosaic's mean difference (the sum of its 3 bands' levels) from a flight's raster past which it is not that raster

def seams_of(raw, src):
    """where the mosaic really switches flights at each seam between two (the rasters overlap, so it may sit a few hundred metres off the
    cell's edge, and it runs in steps: a jog of 200 m along a raster's own footprint): over each pair's band (--flights), the mosaic as
    fetched at the source resolution src (the service mosaics each resolution on its own: at 5 m the switch runs elsewhere than at
    1.25 m) is compared with each flight's raster alone, texel by texel (2.5 m), and each texel takes the side whose raster it is (the
    majority over SEAM.win texels, small islands out). A line fitted through the band put a jog's corner on the wrong side: the other
    flight's photo, matched as this one's, showed as a grey block 240 x 150 m on the north shore.
    → [(axis 'lon' | 'lat', the edge's index, the row's or column's cell index, the mask: dict(side: uint8 [h, w] in the band's own
    UTM raster, 0 the first flight (west, south), 1 the second, 255 neither; tr: its transform))]"""
    out = []
    for P in json.load(open(os.path.join(raw, 'index-air.json')))['pairs']:
        ax, e, c = P['axis'], P['edge'], P['cell']
        with rasterio.open(os.path.join(raw, P['a']['file'])) as A, rasterio.open(os.path.join(raw, P['b']['file'])) as B:
            xa, xb, tr, bounds, shape = A.read(), B.read(), A.transform, A.bounds, A.shape
        files = []
        for r in [src] + [r for r in ('0.6m', '1.25m', '5.0m') if r != src]:   # (src's own first: past its boxes the next)
            for f in sorted(glob.glob(os.path.join(raw, f'naip_air*_{r}_*.tif'))):
                with rasterio.open(f) as s_: fb = s_.bounds
                if fb.right > bounds.left and fb.left < bounds.right and fb.top > bounds.bottom and fb.bottom < bounds.top: files.append(f)
        if not files: continue
        srcs = [rasterio.open(f) for f in files]
        m, mtr = merge(srcs, bounds=tuple(bounds), res=abs(tr.a), nodata=0)
        for s_ in srcs: s_.close()
        h, w = min(shape[0], m.shape[1]), min(shape[1], m.shape[2])
        M, xa, xb = m[:3, :h, :w].astype(np.float32), xa[:3, :h, :w].astype(np.float32), xb[:3, :h, :w].astype(np.float32)
        hm, va, vb = M.min(0) > 0, xa.min(0) > 0, xb.min(0) > 0
        ok = hm & (va | vb); k = SEAM['win']
        da, db = (ndimage.uniform_filter(np.abs(M - x).sum(0), k) for x in (xa, xb))   # (the mosaic against each raster, over a few texels)
        # where both rasters reach, the nearer; where one does, it unless the mosaic is not it (another raster of the other flight lies
        # there: the band's own raster of a flight ends partway along it)
        isb = np.where(va & vb, db < da, np.where(va, da > SEAM['other'], db <= SEAM['other'])).astype(np.float32)
        isb = ndimage.uniform_filter(isb * ok, k) / np.maximum(ndimage.uniform_filter(ok.astype(np.float32), k), 1e-6) > 0.5
        isb = ndimage.binary_closing(ndimage.binary_opening(isb, iterations=SEAM['island']), iterations=SEAM['island'])
        side = np.full(shape, 255, np.uint8); side[:h, :w] = np.where(ok, isb, 255)
        out.append((ax, e, c, dict(side=side, tr=tr)))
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
    """each texel's quarter-quad cell (lon, lat indices; every k-th texel), the seams between flights where the mosaic runs them
    (seams: the grid's source resolution's, seams_of), and whether it lies on Nevada's side of the state line (state_line)"""
    X, Z = np.meshgrid(*axes(G, k))
    lon, lat = TO_LL.transform(X, -Z)
    ci, cj = np.floor(lon / QQ).astype(int), np.floor(lat / QQ).astype(int)
    E = N = None
    for ax, e, c, S in seams:   # inside a seam's band each texel takes the side whose raster the mosaic holds there (seams_of)
        near = (np.abs(lon / QQ - e) * QQ * M_LON < 700) & (cj == c) if ax == 'lon' else (np.abs(lat / QQ - e) * QQ * M_LAT < 700) & (ci == c)
        if not near.any(): continue
        if E is None: E, N = TO_UTM.transform(X, -Z)
        col = np.floor((E[near] - S['tr'].c) / S['tr'].a).astype(int); row = np.floor((N[near] - S['tr'].f) / S['tr'].e).astype(int)
        h, w = S['side'].shape; inb = (col >= 0) & (col < w) & (row >= 0) & (row < h)
        v = np.full(col.shape, 255, np.uint8); v[inb] = S['side'][row[inb], col[inb]]
        known = v != 255; idx = tuple(a[known] for a in np.nonzero(near))
        (ci if ax == 'lon' else cj)[idx] = np.where(v[known] == 1, e, e - 1)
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

PAIR = dict(q=(1, 3, 10, 25, 40, 55, 70, 85, 95, 99), knee=40, dark=0.5, gain=(0.2, 3.0), few=20000)   # the quantiles (%) a curve is fitted on, its knee's; the reference's dark end (%); the gains' bounds; the least land texels a pair is fitted on

def pair_land(x):
    """the land of a flight's raster over a pair's band (sRGB levels [4, h, w]): photo, not water (dark in the near infrared, or
    greener than it), not snow or a clipped roof"""
    nir, red = x[3], x[0]
    ndvi = (nir - red) / (nir + red + 1.0); ndwi = (x[1] - nir) / (x[1] + nir + 1.0)
    return (x[:3].min(0) > 0) & ~(((ndvi < WATER['ndvi']) & (nir < WATER['nir'])) | (ndwi > WATER['ndwi'])) & (x[:3].max(0) < 250)

def curve_fit(s, d):
    """a tone curve of two straight parts per channel (linear light) from matching quantiles s -> d ([3, len(PAIR.q)]): least squares
    up to the knee, then a second slope from the knee's own point on → (gain [3], offset [3], the gain past the knee less the gain [3],
    the knee [3])"""
    q = np.array(PAIR['q']); lo, hi = q <= PAIR['knee'], q >= PAIR['knee']
    g, o, dg, K = (np.zeros(3) for _ in range(4))
    for c in range(3):
        g[c], o[c] = np.polyfit(s[c, lo], d[c, lo], 1)
        K[c] = s[c, q == PAIR['knee']][0]; yk = g[c] * K[c] + o[c]
        ds = s[c, hi] - K[c]; gp = float(np.dot(ds, d[c, hi] - yk) / max(np.dot(ds, ds), 1e-12))
        dg[c] = gp - g[c]
    return g, o, dg, K

def curve_apply(C, x):
    """a curve (curve_fit) on values x [3, ...] (linear)"""
    g, o, dg, K = (np.asarray(v, np.float64).reshape((3,) + (1,) * (x.ndim - 1)) for v in C)
    return x * g + o + dg * np.maximum(x - K, 0)

def pair_curves(raw, fl, ref):
    """every flight's tone curve onto the reference's (ref: the bay's flight), from the pairs' bands (--flights): over a band both
    flights' rasters hold the same ground on their own days, so each texel of land in both is one sample of the same place as each
    flew it, and their quantiles map one flight onto the other (Nevada's flight is 2 to 4 times as bright as California's over the same
    forest: the haze and the exposure). A flight with no pair with the reference is chained through one that has (its quantiles carried
    on through that flight's curve). Matching by the land each zone holds (its forest's crowns, its paving) fitted the zones' own
    ground, which differs across the state line (Nevada's open, granite slopes against California's closed forest), and left a step
    of 2 in brightness along it.
    → ({flight: (gain [3], offset [3], the gain past the knee less the gain [3], the knee [3])}, the reference's dark end [3])"""
    S = {}
    for P in json.load(open(os.path.join(raw, 'index-air.json')))['pairs']:
        with rasterio.open(os.path.join(raw, P['a']['file'])) as A, rasterio.open(os.path.join(raw, P['b']['file'])) as B: xa, xb = A.read().astype(np.float32), B.read().astype(np.float32)
        h, w = min(xa.shape[1], xb.shape[1]), min(xa.shape[2], xb.shape[2]); xa, xb = xa[:, :h, :w], xb[:, :h, :w]
        m = pair_land(xa) & pair_land(xb)
        S.setdefault((P['a']['date'], P['b']['date']), []).append((srgb2lin(xa[:3, m]), srgb2lin(xb[:3, m])))
    E = {}
    for (fa, fb), L in S.items():
        sa, sb = np.concatenate([l[0] for l in L], 1), np.concatenate([l[1] for l in L], 1)
        if sa.shape[1] < PAIR['few']: continue
        qa, qb = np.percentile(sa, PAIR['q'], axis=1).T, np.percentile(sb, PAIR['q'], axis=1).T
        E.setdefault(fa, []).append((fb, qa, qb, sa)); E.setdefault(fb, []).append((fa, qb, qa, sb))
    if ref not in E: sys.exit(f'no pair with the reference flight {ref}')
    dark = np.percentile(np.concatenate([e[3] for e in E[ref]], 1), PAIR['dark'], axis=1)
    out = {ref: IDENT}; todo = [ref]
    while todo:   # breadth first from the reference: each flight's curve through the pair nearest it
        k = todo.pop(0)
        for n, qk, qn, _ in E[k]:
            if n in out: continue
            C = curve_fit(qn, curve_apply(out[k], qk))
            lo_, hi_ = PAIR['gain']
            if min(C[0].min(), (C[0] + C[2]).min()) < lo_ or max(C[0].max(), (C[0] + C[2]).max()) > hi_: sys.exit(f'{n} onto {ref}: gains {C[0]}, past the knee {C[0] + C[2]}')
            out[n] = C; todo.append(n)
    missing = sorted(set(fl.values()) - set(out))
    if missing: sys.exit(f'no pair chain to the reference for {missing}')
    return out, dark

IDENT = (np.ones(3), np.zeros(3), np.zeros(3), np.zeros(3))   # a zone of the reference flight: as flown

LEVEL = dict(texel=20.0, keep=40.0, sigma=400.0, gain=(0.5, 2.0))   # the seams' levelling: the grid it is measured on and the one it is kept on (m), the reach of each side's mean (m), the contrast gain's bounds

def flight_of(fl, line, ci, cj, nv):
    """each texel's flight as an index into sorted(set(fl.values())) (-1: none), from its zone (zones)"""
    of, _ = zone_flights(fl, line); dates = sorted(set(fl.values()))
    F = np.full(ci.shape, -1, np.int16)
    for z in set(zip(ci.ravel().tolist(), cj.ravel().tolist(), nv.ravel().tolist())):
        if of(z): F[(ci == z[0]) & (cj == z[1]) & (nv == z[2])] = dates.index(of(z))
    return F

def level_field(raw, work, lv, fl, seams, line, A):
    """what the flights' curves leave at their seams levelled out: the curves are one per flight, fitted on the pairs' bands, and a flight
    still differs across a seam elsewhere (its haze over another valley, the time of day along its line: above Stateline Nevada's flight
    is half as bright again as California's beside it and flatter). Over the whole rim at LEVEL.texel (the photo at 5 m, area-averaged,
    its curves applied) each flight's land near each point (its own texels within LEVEL.sigma: their mean and spread, per channel)
    against all the land there gives an affine change, the spread's ratio as the gain: it is none deep inside a flight's ground and
    takes each side at a seam to the land's mean and contrast there, falling off over about twice LEVEL.sigma, so the seam's step and
    its change of haze are gone and the far ground keeps its own tone. (A ratio of the means alone left the hazy side's flat crowns
    against the clear side's deep ones: a straight line across the forest.)
    → dict(x0, z0, texel, gain, offset: float32 [flights, 3, h, w] at LEVEL.keep) (kept in <work>/level.npz)"""
    cache = os.path.join(work, 'level.npz')
    if os.path.exists(cache): z = np.load(cache); return dict(x0=float(z['x0']), z0=float(z['z0']), texel=float(z['texel']), gain=z['gain'], offset=z['offset'])
    t = LEVEL['texel']; w, h = int(round((RIM['x1'] - RIM['x0']) / t)), int(round((RIM['z1'] - RIM['z0']) / t))
    G = dict(tier='level', texel=t, src='5.0m', x0=RIM['x0'], z0=RIM['z0'], x1=RIM['x0'] + w * t, z1=RIM['z0'] + h * t, w=w, h=h)
    d = warp(raw, G); dem = grid_dem(lv, G); lake = lsh.lake(lv, *axes(G))
    ci, cj, nv = zones(G, seams('5.0m'), line); F = flight_of(fl, line, ci, cj, nv)
    nir, red = d[3], d[0]; ndvi = (nir - red) / (nir + red + 1.0); ndwi = (d[1] - nir) / (d[1] + nir + 1.0)
    land = (d[:3].min(0) > 0) & ~lake & (dem > 2.0) & ~(((ndvi < WATER['ndvi']) & (nir < WATER['nir'])) | (ndwi > WATER['ndwi'])) & (F >= 0)
    dates = sorted(set(fl.values())); rgb = srgb2lin(np.clip(d[:3], 0, 255))
    for i, f in enumerate(dates):
        m = F == i
        if m.any(): rgb[:, m] = curve_apply(A.get(f, IDENT), rgb[:, m])
    sg = LEVEL['sigma'] / t; blur = lambda a: ndimage.gaussian_filter(a.astype(np.float32), sg, mode='constant')
    def stats(m):   # → the weight, the mean [3], the spread [3] of rgb over m near each texel
        wm = blur(m); M = np.stack([blur(rgb[c] * m) for c in range(3)]) / np.maximum(wm, 1e-9)
        S = np.sqrt(np.maximum(np.stack([blur(rgb[c] ** 2 * m) for c in range(3)]) / np.maximum(wm, 1e-9) - M * M, 1e-12))
        return wm, M, S
    wl, MT, ST = stats(land)
    q = int(round(LEVEL['keep'] / t)); hk, wk = h // q, w // q
    down = lambda a: a[..., :hk * q, :wk * q].reshape(a.shape[:-2] + (hk, q, wk, q)).mean(axis=(-3, -1))
    gain = np.ones((len(dates), 3, hk, wk), np.float32); off = np.zeros((len(dates), 3, hk, wk), np.float32)
    for i in range(len(dates)):
        m = land & (F == i)
        if not m.any(): continue
        wm, M, S = stats(m)
        g = np.clip(ST / S, *LEVEL['gain']); o = MT - g * M
        k = smooth(0.02, 0.1, wm) * smooth(0.02, 0.1, wl)   # (none where the flight or the land is too thin to have a mean)
        gain[i] = down(1.0 + (g - 1.0) * k); off[i] = down(o * k)
    np.savez(cache, x0=G['x0'], z0=G['z0'], texel=q * t, gain=gain, offset=off)
    return dict(x0=G['x0'], z0=G['z0'], texel=q * t, gain=gain, offset=off)

def flight_fields(G, fl, seams, line, A, L=None, k=1):
    """each texel's flight's curve (pair_curves), then its seams' levelling (level_field, L), as fields over a grid ([4, 3, h, w]: gain,
    offset, the gain's change past the knee, the knee), feathered over 8 m across the seams between flights (seams_of: found to the
    texel; a wider feather left a band half corrected along them); made at every k-th texel and spread to them all"""
    texel = G['texel'] * k; ci, cj, nv = zones(G, seams(G['src']), line, k); F = flight_of(fl, line, ci, cj, nv)
    dates = sorted(set(fl.values())); X = np.zeros((4, 3) + ci.shape, np.float32)
    if L is not None:
        xs, zs = axes(G, k); fx = (xs - L['x0']) / L['texel'] - 0.5; fz = (zs - L['z0']) / L['texel'] - 0.5
        FZ, FX = np.meshgrid(fz, fx, indexing='ij')
    for i in [-1] + list(range(len(dates))):
        m = F == i
        if not m.any(): continue
        C = A.get(dates[i], IDENT) if i >= 0 else IDENT
        for j, v in enumerate(C): X[j][:, m] = np.asarray(v, np.float32)[:, None]
        if L is not None and i >= 0:   # the levelling after the curve: g (curve) + o, so the curve's gain, offset and change past the knee times g, o added
            for ch in range(3):
                g = ndimage.map_coordinates(L['gain'][i, ch], [FZ[m], FX[m]], order=1, mode='nearest')
                o = ndimage.map_coordinates(L['offset'][i, ch], [FZ[m], FX[m]], order=1, mode='nearest')
                for j in range(3): X[j, ch][m] *= g
                X[1, ch][m] += o
    for j in range(4):
        for ch in range(3): X[j, ch] = ndimage.gaussian_filter(X[j, ch], 4.0 / texel)
    return X if k == 1 else np.stack([np.stack([ndimage.zoom(X[j, ch], (G['h'] / X.shape[2], G['w'] / X.shape[3]), order=1) for ch in range(3)]) for j in range(4)])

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
POND = dict(win=15.0, flat=0.25, area=2e4, open=2.0, rgb=(10, 44, 50), edge=1.5)   # the other lakes: the DEM within flat m over win m, the photo's water, over area m^2 (opened by open m: no shaded gully); their one colour (sRGB levels, graded: Fallen Leaf's deep water as flown, its red lifted off 0) and its soft edge (m)

def process(raw, G, lv, fl=None, seams=(), line=None, A=None, L=None, dark=None, d=None):
    """a grid's photo with the cars and the lake out, the flights matched and the light taken out (linear), the land mask, the DEM (off
    the lake never under its level), its numbers, the other lakes' mask (no weight in any tier); d: its warp, when it is already made"""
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
    # the other lakes (Fallen Leaf, Cascade, Marlette): the photo's water where the DEM holds a lake's flat surface, off Lake Tahoe
    kw = max(3, int(round(POND['win'] / texel)) | 1)
    flat = ndimage.maximum_filter(dem, kw) - ndimage.minimum_filter(dem, kw) < POND['flat']
    pw = ndimage.binary_opening(~lake & flat & (((ndvi < WATER['ndvi']) & (nir < WATER['nir'])) | (ndwi > WATER['ndwi'])), iterations=max(1, round(POND['open'] / texel)))
    lab, n = ndimage.label(pw)
    big = np.zeros(n + 1, bool)
    if n: big[1:] = ndimage.sum(pw, lab, range(1, n + 1)) * texel * texel >= POND['area']
    pond = ndimage.binary_dilation(ndimage.binary_fill_holes(big[lab]), iterations=max(1, round(WATER['grow'] / texel))) & ~lake   # (a dark or glaring patch inside one is water too)
    water |= pond
    rgb = srgb2lin(np.clip(d[:3], 0, 255))
    if A is not None:   # the flights matched (pair_curves)
        Gn, O, dG, K = flight_fields(G, fl, seams, line, A, L, max(1, int(round(2.0 / texel))))   # (the fields at about 2 m: their finest feather is 8 m)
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
    return rgb, ~water, np.where(lake, dem, np.maximum(dem, 0.0)), dict(cars=cars, water=float(water.mean()), ponds=float(pond.mean())), pond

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

def save_tile(rgb, a8, path, q):
    """one tile: its sRGB bytes [3, TILE, TILE], straight (not premultiplied), and its alpha in its own lossless plane; no alpha plane
    where it is whole → the file's bytes. The page premultiplies as it decodes (terrain/ground-worker.js premul): a colour stored
    premultiplied in the lossy plane came back divided by an alpha under 0.1, its error of a few levels grown tenfold into white, lime
    and orange texels along a tier's outline"""
    rgb = np.ascontiguousarray(np.moveaxis(rgb, 0, -1))
    if a8.min() == 255: Image.fromarray(rgb, 'RGB').save(path, 'WEBP', quality=q, method=6)
    else: Image.fromarray(np.dstack([rgb, a8]), 'RGBA').save(path, 'WEBP', quality=q, method=6, alpha_quality=100)   # (the colour under alpha 0 is free: the page multiplies it out)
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
            rgb, land, dem, info, pond = process(raw, grid(name, x0, z0, w, h), lv, **M)
            if not land.any(): continue
            g = lin2srgb(fill_water(grade(rgb), land, t)) * 255.0
            if pond.any():   # the other lakes: one still colour, no flight's glare or seam on them
                kp = np.clip(ndimage.gaussian_filter(pond.astype(np.float32), POND['edge'] / t), 0, 1) * pond
                g = g * (1 - kp) + np.array(POND['rgb'], np.float32)[:, None, None] * kp
            a = weight_of(name, x0 + (np.arange(w) + 0.5) * t, z0 + (np.arange(h) + 0.5) * t)
            for j in range(ny):
                for i in range(nx):
                    sl = (slice(m + j * TILE, m + (j + 1) * TILE), slice(m + i * TILE, m + (i + 1) * TILE))
                    a8 = np.clip(a[sl] * 255 + 0.5, 0, 255).astype(np.uint8)
                    if not nb[j, i] or a8.max() == 0 or dem[sl].max() < -0.5: continue   # (no ground over the bed's shallows)
                    files[f'{bx + i}-{by + j}'] = save_tile(np.clip(g[(slice(None), *sl)] + 0.5, 0, 255).astype(np.uint8), a8, os.path.join(folder, f'{bx + i}-{by + j}.webp'), T['q'])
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
            files[f'{tx}-{ty}'] = save_tile(np.clip(c[:3] / np.maximum(c[3] / 255.0, 1e-6) + 0.5, 0, 255).astype(np.uint8), a8, os.path.join(folder, f'{tx}-{ty}.webp'), T['q'])   # (the mean premultiplied, the tile straight)
    rec = dict(name=name, texel=T['texel'], cols=cols, rows=rows, q=T['q'], files=files)
    json.dump(rec, open(os.path.join(work, f'tier_{name}.0.json'), 'w'))
    return rec

def drape_out(out):
    '''the tiers' folder, which a whole run empties tier by tier: refused unless it is a drape folder (its path ends in photo/air, or
    it holds an earlier build's manifest.json), so an empty or mistyped --out never deletes a folder named like a tier elsewhere'''
    if not out or not out.strip(): return None
    d = os.path.abspath(out)
    return d if d.replace(os.sep, '/').endswith('/photo/air') or os.path.isfile(os.path.join(d, 'manifest.json')) else None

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
    if not a.work or not a.work.strip(): ap.error('--work: give the cache folder')
    if not (a.offset or a.measure):
        if not drape_out(a.out): ap.error(f'--out {a.out!r}: give the drape folder (v2/photo/air, or one holding a manifest.json)')
        a.out = drape_out(a.out)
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
        rgb, land, dem, info, _ = process(a.raw, box_grid('t1', 'airbay'), lv)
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
    seam_cache = {}
    seams = lambda src: seam_cache[src] if src in seam_cache else seam_cache.setdefault(src, seams_of(a.raw, src))   # (each source resolution's, once)
    # the matching, made once for every tier's run (<work>/match.json): the state line, each flight's curve, the reference's dark end
    match_p = os.path.join(a.work, 'match.json')
    if not os.path.exists(match_p) or 'flights' not in json.load(open(match_p)):
        line = state_line(a.raw, a.work, lv)
        A, dark = pair_curves(a.raw, fl, ref)
        r64 = lambda v, n: np.round(np.asarray(v, np.float64), n).tolist()
        _, nevada = zone_flights(fl, line)
        curve = lambda g, o, dg, k: dict(gain=r64(g, 3), offset=r64(o, 4), gainPast=r64(g + dg, 3), knee=r64(k, 4))
        tmp = match_p + f'.{os.getpid()}'; json.dump(dict(line=r64(line, 4), nevada=nevada, ref=ref, dark=r64(dark, 6), flights={f: curve(*A[f]) for f in sorted(A)}), open(tmp, 'w'), indent=1); os.replace(tmp, match_p)
    MJ = json.load(open(match_p)); line = tuple(MJ['line'])
    A = {f: (np.array(z['gain']), np.array(z['offset']), np.array(z['gainPast']) - np.array(z['gain']), np.array(z['knee'])) for f, z in MJ['flights'].items()}
    print('the state line', line, 'Nevada', MJ['nevada'], 'the dark end', MJ['dark'], len(A), 'flights matched to', ref, flush=True)
    M = dict(fl=fl, seams=seams, line=line, A=A, L=level_field(a.raw, a.work, lv, fl, seams, line, A), dark=np.array(MJ['dark']))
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
                x0=RIM['x0'], z0=RIM['z0'], x1=RIM['x1'], z1=RIM['z1'], edge=EDGE, rimEdge=RIM_EDGE, alpha='straight',
                shift=SHIFT, stateLine=MJ['line'], matched=MJ['flights'],
                grade=GRADE, sun=SUN, strength=STRENGTH, tiers=recs, bytes=sum(r['bytes'] for r in recs))
    tmp = os.path.join(a.out, 'manifest.json.part'); json.dump(meta, open(tmp, 'w'), indent=1); os.replace(tmp, os.path.join(a.out, 'manifest.json'))
    print('drape', f"{meta['bytes'] / 1e6:.2f} MB", len(recs), 'tiers')
