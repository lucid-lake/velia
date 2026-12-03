#!/usr/bin/env python3
"""The chart's far ground (the wide map, phase 2): the country round the lake, 160 km wide, for the chart's far sheet
(v2/ui/chart/ground.js FAR; baked into WebPs by tools/v2-chart-bake.mjs).

Fetches (public domain, free, no key; idempotent: skips files present) into .cache/terrain/raw/far/:
  USGS 3DEP Bare Earth DEM, exportImage in UTM 10N (EPSG:26910) at 50 m, tiles of at most 2000 px a side
  NLCD 2021 land cover (MRLC WCS, Albers EPSG:5070, 30 m) over the same box
Builds into .cache/terrain/far/ (git-ignored; the bake reads them):
  far-h.f32   true heights in m over the lake's surface (terrain/tahoe.json y0), float32, row-major, w x h
  far-c.u8    cover classes (build_tahoe.py NLCD_MAP: 1 water, 2 urban, 3 open, 4 rock, 5 forest, 6 shrub, 7 grass, 8 wet, 9 snow)
  far.json    { box, mpp, w, h, sources }
The grid is the world frame's (the game's transverse Mercator, x east, z south), sampled per texel centre: heights bilinear,
cover nearest. Unlike the game's grids nothing is clamped: land under the lake's surface (Carson Valley, Truckee) keeps its height.
  .venv/bin/python -I tools/terrain/build_far.py [--fetch-only] [--mpp 48]
With --patches: the ski resorts' sharp ground (v2/ui/chart/pistesData.js PISTE_BAKE boxes plus PATCH_MARGIN, 3DEP at 10 m in UTM
tiles, sampled to PATCH_MPP on the world grid, the cover from the far fetch's NLCD) into .cache/terrain/far/patch-<id>-{h.f32,c.u8,.json}.
"""
import argparse, glob, json, os, subprocess, sys
import numpy as np
import rasterio
from rasterio.merge import merge
from pyproj import Transformer
from scipy import ndimage

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MAN = json.load(open(os.path.join(REPO, 'terrain', 'tahoe.json')))
PROJ, Y0 = MAN['proj'], MAN['y0']
NLCD_MAP = {11: 1, 12: 9, 21: 3, 22: 2, 23: 2, 24: 2, 31: 4, 41: 5, 42: 5, 43: 5, 51: 6, 52: 6, 71: 7, 72: 7, 73: 7, 74: 7,
            81: 7, 82: 7, 90: 8, 95: 8}
SVC = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
WCS = 'https://www.mrlc.gov/geoserver/mrlc_download/wcs?service=WCS&version=2.0.1&request=GetCoverage&format=image/geotiff'


def box_of(mpp):
    """the far sheet's world box (ground.js FAR): x -80 to 80 km, z -36 to 8 km, whole texels from its west and north edges"""
    x0, z0 = -80000, -36000
    w, h = int(round(160000 / mpp)), int(round(44000 / mpp))
    return {'x0': x0, 'z0': z0, 'x1': x0 + w * mpp, 'z1': z0 + h * mpp}, w, h


def corners(box, margin, to_crs):
    """the box (world m) plus a margin, as a bounding box in to_crs (its edges sampled: the projections bend)"""
    t = Transformer.from_crs(PROJ, to_crs, always_xy=True)
    xs = np.linspace(box['x0'] - margin, box['x1'] + margin, 41)
    zs = np.linspace(box['z0'] - margin, box['z1'] + margin, 41)
    X, Z = np.meshgrid(xs, zs)
    edge = np.zeros_like(X, bool); edge[0, :] = edge[-1, :] = edge[:, 0] = edge[:, -1] = True
    E, N = t.transform(X[edge], -Z[edge])
    return min(E), min(N), max(E), max(N)


def curl(url, out):
    if os.path.exists(out) and os.path.getsize(out) > 0:
        return
    print('fetch', os.path.basename(out), flush=True)
    subprocess.run(['curl', '-sf', '--retry', '4', '--retry-delay', '5', '-m', '900', '-o', out + '.part', url], check=True)
    os.replace(out + '.part', out)


def fetch(raw, box):
    os.makedirs(raw, exist_ok=True)
    px, T = 50, 2000
    e0, n0, e1, n1 = corners(box, 2000, 'EPSG:26910')
    e0, n0 = int(e0 // px * px), int(n0 // px * px); e1, n1 = int(-(-e1 // px) * px), int(-(-n1 // px) * px)
    step = T * px
    for n in range(n0, n1, step):
        for e in range(e0, e1, step):
            ee, nn = min(e + step, e1), min(n + step, n1)
            w, h = (ee - e) // px, (nn - n) // px
            curl(f'{SVC}?bbox={e},{n},{ee},{nn}&bboxSR=26910&imageSR=26910&size={w},{h}&format=tiff&pixelType=F32&noData=-9999'
                 f'&interpolation=RSP_BilinearInterpolation&f=image', os.path.join(raw, f'dem50m_far_{e}_{n}.tif'))
    a0, b0, a1, b1 = corners(box, 2000, 'EPSG:5070')
    curl(f'{WCS}&subset=X({int(a0)},{int(a1)})&subset=Y({int(b0)},{int(b1)})&coverageid=mrlc_download__NLCD_2021_Land_Cover_L48',
         os.path.join(raw, 'nlcd_far_land_cover.tif'))
    return {'dem': f'{SVC} (exportImage, UTM 10N, 50 m, bbox {e0},{n0},{e1},{n1})',
            'nlcd': f'{WCS} (NLCD_2021_Land_Cover_L48, Albers, bbox {int(a0)},{int(b0)},{int(a1)},{int(b1)})'}


def build(raw, out, box, w, h, mpp, sources):
    os.makedirs(out, exist_ok=True)
    tiles = [rasterio.open(f) for f in sorted(glob.glob(os.path.join(raw, 'dem50m_far_*.tif')))]
    dem, T = merge(tiles, nodata=-9999)
    dem = dem[0].astype(np.float64)
    bad = dem <= -9000
    if bad.any():   # holes (none expected): the nearest valid height
        idx = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
        dem = dem[tuple(idx)]
    xs = box['x0'] + (np.arange(w) + 0.5) * mpp
    zs = box['z0'] + (np.arange(h) + 0.5) * mpp
    X, Z = np.meshgrid(xs, zs)
    E, N = Transformer.from_crs(PROJ, 'EPSG:26910', always_xy=True).transform(X, -Z)
    col, row = (E - T.c) / T.a - 0.5, (N - T.f) / T.e - 0.5
    hgt = ndimage.map_coordinates(dem, [row, col], order=1, mode='nearest') - Y0
    nl = rasterio.open(os.path.join(raw, 'nlcd_far_land_cover.tif'))
    A, B = Transformer.from_crs(PROJ, nl.crs, always_xy=True).transform(X, -Z)
    band, Tn = nl.read(1), nl.transform
    ci = np.clip(((A - Tn.c) / Tn.a).astype(int), 0, band.shape[1] - 1)
    ri = np.clip(((B - Tn.f) / Tn.e).astype(int), 0, band.shape[0] - 1)
    lut = np.zeros(256, np.uint8)
    for k, v in NLCD_MAP.items():
        lut[k] = v
    cls = lut[band[ri, ci]]
    hgt.astype('<f4').tofile(os.path.join(out, 'far-h.f32'))
    cls.astype(np.uint8).tofile(os.path.join(out, 'far-c.u8'))
    json.dump({'box': box, 'mpp': mpp, 'w': w, 'h': h, 'y0': Y0, 'sources': sources}, open(os.path.join(out, 'far.json'), 'w'), indent=1)
    names = ['-', 'water', 'urban', 'open', 'rock', 'forest', 'shrub', 'grass', 'wet', 'snow']
    print(f'far {w}x{h} @ {mpp} m: h {hgt.min():.0f}..{hgt.max():.0f} m over the lake, under it {np.mean(hgt < 0):.0%}; ' +
          ', '.join(f'{n} {np.mean(cls == i):.0%}' for i, n in enumerate(names) if np.mean(cls == i) > 0.005))


PATCH_MPP, PATCH_MARGIN = 12, 700


def patches(raw, out):
    import re
    text = open(os.path.join(REPO, 'v2', 'ui', 'chart', 'pistesData.js')).read()
    bake = json.loads(re.search(r'PISTE_BAKE = (\{.*\});', text).group(1))
    nl = rasterio.open(os.path.join(raw, 'nlcd_far_land_cover.tif'))
    lut = np.zeros(256, np.uint8)
    for k, v in NLCD_MAP.items():
        lut[k] = v
    for r in bake['resorts']:
        B, m = r['box'], PATCH_MARGIN
        x0, z0 = (B['x0'] - m) // PATCH_MPP * PATCH_MPP, (B['z0'] - m) // PATCH_MPP * PATCH_MPP
        w, h = int(-(-(B['x1'] + m - x0) // PATCH_MPP)), int(-(-(B['z1'] + m - z0) // PATCH_MPP))
        box = {'x0': x0, 'z0': z0, 'x1': x0 + w * PATCH_MPP, 'z1': z0 + h * PATCH_MPP}
        e0, n0, e1, n1 = corners(box, 300, 'EPSG:26910')
        e0, n0, e1, n1 = int(e0 // 10 * 10), int(n0 // 10 * 10), int(-(-e1 // 10) * 10), int(-(-n1 // 10) * 10)
        tif = os.path.join(raw, f'dem10m_patch_{r["id"]}.tif')
        curl(f'{SVC}?bbox={e0},{n0},{e1},{n1}&bboxSR=26910&imageSR=26910&size={(e1 - e0) // 10},{(n1 - n0) // 10}&format=tiff&pixelType=F32'
             f'&noData=-9999&interpolation=RSP_BilinearInterpolation&f=image', tif)
        src = rasterio.open(tif); dem = src.read(1).astype(np.float64); T = src.transform
        xs = box['x0'] + (np.arange(w) + 0.5) * PATCH_MPP; zs = box['z0'] + (np.arange(h) + 0.5) * PATCH_MPP
        X, Z = np.meshgrid(xs, zs)
        E, N = Transformer.from_crs(PROJ, 'EPSG:26910', always_xy=True).transform(X, -Z)
        hgt = ndimage.map_coordinates(dem, [(N - T.f) / T.e - 0.5, (E - T.c) / T.a - 0.5], order=1, mode='nearest') - Y0
        A, Bn = Transformer.from_crs(PROJ, nl.crs, always_xy=True).transform(X, -Z)
        band, Tn = nl.read(1), nl.transform
        cls = lut[band[np.clip(((Bn - Tn.f) / Tn.e).astype(int), 0, band.shape[0] - 1), np.clip(((A - Tn.c) / Tn.a).astype(int), 0, band.shape[1] - 1)]]
        hgt.astype('<f4').tofile(os.path.join(out, f'patch-{r["id"]}-h.f32')); cls.astype(np.uint8).tofile(os.path.join(out, f'patch-{r["id"]}-c.u8'))
        json.dump({'id': r['id'], 'box': box, 'mpp': PATCH_MPP, 'w': w, 'h': h, 'dem': f'{SVC} (UTM 10N, 10 m, bbox {e0},{n0},{e1},{n1})'},
                  open(os.path.join(out, f'patch-{r["id"]}.json'), 'w'))
        print(f'patch {r["id"]}: {w}x{h} @ {PATCH_MPP} m, h {hgt.min():.0f}..{hgt.max():.0f} m')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', default=os.path.join(REPO, '.cache', 'terrain', 'raw', 'far'))
    ap.add_argument('--out', default=os.path.join(REPO, '.cache', 'terrain', 'far'))
    ap.add_argument('--mpp', type=float, default=48)
    ap.add_argument('--fetch-only', action='store_true')
    ap.add_argument('--patches', action='store_true', help='the ski resorts\' sharp ground only')
    a = ap.parse_args()
    if a.patches:
        return patches(a.raw, a.out)
    box, w, h = box_of(a.mpp)
    sources = fetch(a.raw, box)
    if not a.fetch_only:
        build(a.raw, a.out, box, w, h, a.mpp, sources)


if __name__ == '__main__':
    sys.exit(main())
