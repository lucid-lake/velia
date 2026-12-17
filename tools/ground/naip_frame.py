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
    # the air drape's fetch boxes (tools/ground/build_drape.py, terrain/photo.js DRAPE): the glider's ground from above, the real photo.
    # Each is fetched at the resolutions AIR_FETCH names (fetch_naip.py --air); the drape's tiers (AIR_TIERS) are built from every file
    # at a tier's source resolution, whatever box it was fetched for
    'airbay': dict(x0=-1500.0, z0=-1000.0, x1=1316.0, z1=920.0),        # Emerald Bay and its walls
    'airwest': dict(x0=-1200.0, z0=-2520.0, x1=1616.0, z1=-600.0),      # the west shore's forest north of the bay
    'airnw': dict(x0=-3000.0, z0=-5000.0, x1=4040.0, z1=-200.0),        # the west shore to Rubicon and the bay's north ridges
    'airsw': dict(x0=-3000.0, z0=-600.0, x1=4040.0, z1=4200.0),         # the bay's south ridges, Cascade Lake, Baldwin Beach
    'airsouth': dict(x0=3640.0, z0=-400.0, x1=10680.0, z1=4400.0),      # Camp Richardson to South Lake Tahoe, Fallen Leaf's north end
    'airport': dict(x0=3890.0, z0=4000.0, x1=10930.0, z1=8800.0),       # Lake Tahoe Airport, Tallac's foot, Meyers' north
    'airstate': dict(x0=10280.0, z0=-2600.0, x1=17320.0, z1=2200.0),    # Stateline, Heavenly's base, the hill above Stateline
    'airzslope': dict(x0=13535.0, z0=-7425.0, x1=15135.0, z1=-5825.0),  # the launch slope above Zephyr Cove
    # the rest of the lake's shore and its slopes (14.08 x 9.6 km each), clockwise from the south-west
    'airtallac': dict(x0=-10040.0, z0=2800.0, x1=4040.0, z1=12400.0),       # Mount Tallac, Fallen Leaf Lake, Desolation's peaks
    'airmeeks': dict(x0=-11400.0, z0=-11200.0, x1=2680.0, z1=-1600.0),      # Meeks Bay, Sugar Pine Point, the crest west of Rubicon
    'airhomewood': dict(x0=-11400.0, z0=-20400.0, x1=2680.0, z1=-10800.0),  # Homewood, Blackwood Canyon, Twin Peaks
    'airtahoecity': dict(x0=-10400.0, z0=-29600.0, x1=3680.0, z1=-20000.0), # Tahoe City, the Truckee's outlet, Carnelian Bay
    'airincline': dict(x0=3000.0, z0=-39600.0, x1=17080.0, z1=-30000.0),    # Kings Beach, Crystal Bay, Incline Village, the slopes under Mount Rose
    'airsand': dict(x0=9200.0, z0=-30400.0, x1=23280.0, z1=-20800.0),       # Sand Harbor, Marlette Lake, the east shore's north
    'aireast': dict(x0=9200.0, z0=-21200.0, x1=23280.0, z1=-11600.0),       # Glenbrook, Spooner Summit
    'airzephyr': dict(x0=9200.0, z0=-12000.0, x1=23280.0, z1=-2400.0),      # Cave Rock, Zephyr Cove, Kingsbury
    'airrim': dict(x0=-14000.0, z0=-46000.0, x1=26960.0, z1=15440.0),       # the whole lake and its rim (the region photo's box)
}
# the region levels: their DEM comes from terrain/<name>/<name>.json, laid over the lake-wide levels (lsh.load)
REGION_LEVELS = ('south', 'rubicon', 'tahoecity', 'incline', 'sandharbor', 'zephyr')
AIR_NEAR = ('airnw', 'airsw', 'airsouth', 'airport', 'airstate')
AIR_SHORE = ('airtallac', 'airmeeks', 'airhomewood', 'airtahoecity', 'airincline', 'airsand', 'aireast', 'airzephyr')
# what fetch_naip.py --air asks for: (box, metres a pixel); 0.6 m is the imagery's own
AIR_FETCH = tuple((n, 0.6) for n in ('airbay', 'airwest', 'airzslope') + AIR_NEAR) + tuple((n, 1.25) for n in AIR_NEAR + AIR_SHORE) + (('airrim', 5.0),)
_box = lambda n: tuple(LEVELS[n][k] for k in ('x0', 'z0', 'x1', 'z1'))
# the drape's tiers, finest first: one tile grid each from the rim box's north-west corner (AIR_TILE texels a tile), holding tiles where
# its boxes (and every finer tier's) reach: x0, z0, x1, z1 in world m. src: the fetched files it is averaged from; q: its WebP quality;
# from: the tier it is the box mean of instead (the coarsest: the whole basin in one layer, on the wire first)
AIR_TIERS = (
    dict(name='t0', texel=0.6, src='0.6m', q=82, boxes=(_box('airbay'), _box('airwest'),          # Emerald Bay, its walls, the Narrows, Fannette, the west wall's pines
                                                         (8200.0, 4800.0, 10000.0, 8500.0),     # Lake Tahoe Airport
                                                         (14200.0, -475.0, 15800.0, 1125.0),    # the hill above Stateline
                                                         _box('airzslope'))),
    dict(name='t1', texel=1.0, src='0.6m', q=76, boxes=tuple(_box(n) for n in AIR_NEAR)),     # the west and south shores, South Lake Tahoe, Stateline
    dict(name='t2', texel=2.5, src='1.25m', q=68, boxes=tuple(_box(n) for n in AIR_SHORE)),   # the rest of the shore and its slopes
    dict(name='t3', texel=5.0, src='5.0m', q=80, boxes=(_box('airrim'),)),                    # the far high ground
    dict(name='t4', texel=20.0, q=84, boxes=(_box('airrim'),), **{'from': 't3'}),
)
AIR_TILE = 512

def utm_bbox(L, margin=0.0):
    """Envelope in UTM 10N (EPSG:26910) of a world rectangle, plus a margin (m)."""
    pts = [(L['x0'], L['z0']), (L['x1'], L['z0']), (L['x1'], L['z1']), (L['x0'], L['z1'])]
    # world (x, z) -> tmerc easting x, northing -z
    u = [TO_UTM.transform(x, -z) for x, z in pts]
    xs = [p[0] for p in u]; ys = [p[1] for p in u]
    return min(xs) - margin, min(ys) - margin, max(xs) + margin, max(ys) + margin
