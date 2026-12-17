"""The world frame and the three NAIP levels, shared by fetch_naip.py and build_naip.py (keep in step with
src/geo.js and terrain/tahoe.json: the bay, basin and lake levels' outer edges)."""
import os, re
from pyproj import Transformer

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
_s = open(os.path.join(REPO, 'src', 'waters', 'tahoe-emerald.json')).read()   # the lake profile's origin (src/sim/geo.js reads it)
LAT0 = float(re.search(r'"lat":\s*([-\d.]+)', _s).group(1)); LON0 = float(re.search(r'"lon":\s*([-\d.]+)', _s).group(1))
PROJ = f'+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs'
TO_UTM = Transformer.from_crs(PROJ, 'EPSG:26910', always_xy=True)

# level: outer edge rectangle in world metres (x east, z south = -northing): x0, z0, x1, z1 (texel EDGES, not centres)
LEVELS = {
    'bay':   dict(x0=-2304.0, z0=-1792.0, x1=3328.0, z1=1792.0),          # bay level: 2 m texels x0 -2303, 2816 x 1792
    'basin': dict(x0=-10240.0, z0=-10240.0, x1=10240.0, z1=10240.0),      # basin level: 10 m texels, 2048 square
    'region': dict(x0=-14000.0, z0=-46000.0, x1=26960.0, z1=15440.0),     # the lake level's box (32 m texels, 1280 x 1920), whole lake and its rim
    'lake':  dict(x0=-14000.0, z0=-46000.0, x1=26960.0, z1=15440.0),
    'south': dict(x0=6992.0, z0=-1504.0, x1=14512.0, z1=3008.0),          # the south region level (terrain/south/south.json): 4 m texels, 1880 x 1128
    'rubicon': dict(x0=-900.0, z0=-6300.0, x1=1700.0, z1=-3700.0),        # the Rubicon region level (terrain/rubicon/rubicon.json): 4 m texels, 650 x 650
    'tahoecity': dict(x0=-4600.0, z0=-25000.0, x1=-1400.0, z1=-22400.0),  # the Tahoe City region level (terrain/tahoecity): 4 m texels, 800 x 650
    'incline': dict(x0=11000.0, z0=-33000.0, x1=14600.0, z1=-30400.0),    # the Incline Village region level (terrain/incline): 4 m texels, 900 x 650
    'sandharbor': dict(x0=13000.0, z0=-28400.0, x1=15600.0, z1=-25800.0),   # the Sand Harbor region level (terrain/sandharbor): 4 m texels, 650 x 650
    'zephyr': dict(x0=11000.0, z0=-8400.0, x1=16600.0, z1=-4400.0),       # the Zephyr Cove region level (terrain/zephyr): 4 m texels, 1400 x 1000
    # the air drape (tools/ground/build_drape.py, terrain/photo.js DRAPE): the glider's ground from above, the real photo near full
    # resolution; each box at most 2816 x 1920 texels (the photo array's layer), neighbours overlapping by 400 m (each level's 200 m soft
    # edge fades inside its neighbour, which is whole there: no dip); fetched over the first boxes (fetch_naip.py), built from every level's files
    'airbay': dict(x0=-1500.0, z0=-1000.0, x1=1316.0, z1=920.0),        # Emerald Bay and its walls, 1 m
    'airwest': dict(x0=-1200.0, z0=-2520.0, x1=1616.0, z1=-600.0),      # the west shore's forest north of the bay, 1 m
    'airnw': dict(x0=-3000.0, z0=-5000.0, x1=4040.0, z1=-200.0),        # the west shore to Rubicon and the bay's north ridges, 2.5 m
    'airsw': dict(x0=-3000.0, z0=-600.0, x1=4040.0, z1=4200.0),         # the bay's south ridges, Cascade Lake, Baldwin Beach, 2.5 m
    'airsouth': dict(x0=3640.0, z0=-400.0, x1=10680.0, z1=4400.0),      # Camp Richardson to South Lake Tahoe, Fallen Leaf's north end, 2.5 m
    'airport': dict(x0=3890.0, z0=4000.0, x1=10930.0, z1=8800.0),       # Lake Tahoe Airport, Tallac, Meyers' north, 2.5 m
    'airstate': dict(x0=10280.0, z0=-2600.0, x1=17320.0, z1=2200.0),    # Stateline, Heavenly's base, the hill above Stateline, 2.5 m
    'airzephyr': dict(x0=12000.0, z0=-8400.0, x1=19040.0, z1=-3600.0),  # Zephyr Cove, the launch slope above it and the ridge behind, 2.5 m
}
# the region levels: their DEM comes from terrain/<name>/<name>.json, laid over the lake-wide levels (lsh.load)
REGION_LEVELS = ('south', 'rubicon', 'tahoecity', 'incline', 'sandharbor', 'zephyr')
AIR_LEVELS = ('airbay', 'airwest', 'airnw', 'airsw', 'airsouth', 'airport', 'airstate', 'airzephyr')

def utm_bbox(L, margin=0.0):
    """Envelope in UTM 10N (EPSG:26910) of a world rectangle, plus a margin (m)."""
    pts = [(L['x0'], L['z0']), (L['x1'], L['z0']), (L['x1'], L['z1']), (L['x0'], L['z1'])]
    # world (x, z) -> tmerc easting x, northing -z
    u = [TO_UTM.transform(x, -z) for x, z in pts]
    xs = [p[0] for p in u]; ys = [p[1] for p in u]
    return min(xs) - margin, min(ys) - margin, max(xs) + margin, max(ys) + margin
