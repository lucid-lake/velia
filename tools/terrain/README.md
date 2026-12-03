# The terrain and ground bakes

The tools that turn public US data into the files under `terrain/` and `v2/photo/`. They run offline, on a
developer's machine; the game only reads their output. Every input is public domain (`ATTRIBUTION.md`).

| Tool | Reads | Writes |
|---|---|---|
| `tools/terrain/fetch_tahoe.sh` | USGS 3DEP elevation, USGS DDS-55 bathymetry, NLCD 2021, the 3DEP lidar points over Fannette Island | `.cache/terrain/raw/` |
| `tools/terrain/build_tahoe.py` | `.cache/terrain/raw/` | `terrain/tahoe.json` and `terrain/<level>-{h,d,c}.lsh` |
| `tools/terrain/carve_channel.mjs` | `terrain/bay-h.lsh`, `basin-h.lsh` | the same files, Emerald Bay's entrance channel carved in (run after `build_tahoe.py`) |
| `tools/terrain/build_far.py` | USGS 3DEP elevation at 50 m and NLCD 2021 over 160 x 44 km round the lake (fetched into `.cache/terrain/raw/far/`) | `.cache/terrain/far/`: the chart's far ground's true heights and cover, which `tools/v2-chart-bake.mjs` paints into `v2/assets/chart/far-*.webp` |
| `tools/terrain/phone_terrain.mjs` | `terrain/tahoe.json` | `terrain/tahoe-phone.json`, the phone height grids |
| `tools/ground/fetch_naip.py` | the NAIP Plus image service | `.cache/naip/raw/` |
| `tools/ground/build_naip.py` | `.cache/naip/raw/`, `terrain/*.lsh` (the de-lighting DEM) | `terrain/naip/albedo-*.webp`, `naip.json` |
| `tools/v2-photo-tiles.mjs` | `terrain/naip/albedo-*.webp` | `v2/photo/<set>/<level>/<tx>-<ty>.webp`, `manifest.json` |
| `tools/v2-shore-bake.mjs` | `terrain/*.lsh` (`--region <id>`: a region level's grids in the bay's slot) | `v2/assets/shore/shore.vsf.gz` (`shore-<level dir>.vsf.gz` for a region) |

Helpers: `tools/ground/naip_frame.py` (the world frame and the NAIP boxes), `naip_warp.py` (NAIP tiles to a world
raster), `lsh.py` (reads the `.lsh` grids), `tools/terrain/fetch_island_lidar.py` (the island's lidar points).

## Setup

Python 3.12 or newer, in a venv at the repo root (git-ignored):

```sh
python3 -m venv .venv
.venv/bin/pip install -r tools/terrain/requirements.txt
```

The shell script takes `PYTHON=<path to python>` to use another interpreter. The node tools need only the repo's own
`npm ci`; `v2-photo-tiles.mjs` drives a local Chrome (`LAKESHORE_CHROME` overrides its path).

Downloads go to `.cache/` (git-ignored, a few hundred MB). The fetches are free, need no key and skip files already there.

## The format

A `.lsh` file is a gzip of a 2-D predicted `uint16` grid (left + up - up-left, mod 2^16), the high bytes plane then
the low bytes plane. Heights: `y = -600 + 0.05 q` metres above the lake. Shore distance: `(q - 32768) * 0.5` metres,
negative on the water. Cover: plain `uint8` classes, gzip (`build_tahoe.py` `NLCD_MAP`). The world frame: a transverse
Mercator on Fannette Island's summit, x east, z south, y up from the lake surface (`src/sim/geo.js`).

## Region levels

A region level is one fine grid over a shore away from Emerald Bay, built alone into `terrain/<region>/`, in the
lake-wide frame and codes. The page fetches it in place of the bay's only when the player starts at a birthplace in that region
(the region row's `level` in `src/waters/<lake>.json`; `v2/terrain/region.js`, `v2/notes/terrain.md` § Region levels).
Today there are four: `south` (South Lake Tahoe, Camp Richardson to Stateline), `rubicon`, `tahoecity` and `incline` (below):

| | Desktop | Phone |
|---|---|---|
| Box (texel edges, world m) | x 6,992 to 14,512, z -1,504 to 3,008 | the same |
| Heights | `south-h.lsh`, 4 m, 1880 x 1128 | `south-h2.lsh`, 8 m (2 x 2 block means) |
| Shore distance | `south-d.lsh`, 4 m | `south-d2.lsh`, 8 m |
| Cover (NLCD) | `south-c.lsh`, 8 m | the same file |
| Photo (NAIP 2022) | `photo/full/south/<tx>-<ty>.webp`, 4 m, 256 px tiles | `photo/phone/south/…`, 8 m |
| Manifests | `south.json`, `photo/manifest.json` | `south-phone.json`, `photo/manifest.json` |

The heights come from the 3DEP 1 m lidar (a Gaussian of 1.6 m, read at the texel centres). The bed comes from DDS-55
by the bay's seamless rule (`build_tahoe.py` `seamless_bed`): the survey's cells are kept exactly, and its gaps (45 % of
the box's water, up to 1.6 km off the shore) take a harmonic (Laplace) fill between the surveyed depths and a 1:6 shelf
off the shore, feathered on the filled side of the coverage edge, in place of the nearest surveyed depth's fans. Within
200 m of the box's edge the bed eases into the lake-wide one, so it meets the 10 m and 32 m levels round it
(`v2/tests/south-terrain.test.mjs`).

The pin "Off Ski Run": world (11,800, -875), 22.85 m deep, 1.28 km north-west of Ski Run Marina's pier, with open water
east of it (deeper than 3 m for 1.2 km on heading 95 degrees). Rebuild it:

```sh
TAHOE_SETS="south bathy nlcd" bash tools/terrain/fetch_tahoe.sh                     # 1 m lidar, about 180 MB
.venv/bin/python -I tools/terrain/build_tahoe.py --region south                      # terrain/south/*.lsh, *.json
.venv/bin/python -I tools/ground/fetch_naip.py --out .cache/naip/raw --levels south  # NAIP at 2 m, about 45 MB
.venv/bin/python -I tools/ground/build_naip.py --raw .cache/naip/raw --work .cache/naip/work --out .cache/naip/out --levels south
node tools/v2-photo-tiles.mjs --region south                                          # terrain/south/photo/
```

The second, `rubicon` (Rubicon Point and the D.L. Bliss cliffs on the west shore, the tahoe-west region's start), is built the
same way over world x -900 to 1,700, z -6,300 to -3,700 (650 x 650 at 4 m; desktop 319 kB of grids and 109 kB of photo,
phone 112 kB and 35 kB). Its pin "Rubicon Point" sits at (680, -4900), 223 m deep, 216 m off the shore and 300 m from the light
on the cliff (render/lighthouse.js):

```sh
TAHOE_SETS="rubicon" bash tools/terrain/fetch_tahoe.sh                               # 1 m lidar, about 44 MB
.venv/bin/python -I tools/terrain/build_tahoe.py --region rubicon
.venv/bin/python -I tools/ground/fetch_naip.py --out .cache/naip/raw --levels rubicon
.venv/bin/python -I tools/ground/build_naip.py --raw .cache/naip/raw --work .cache/naip/work --out .cache/naip/out --levels rubicon
node tools/v2-photo-tiles.mjs --region rubicon
node tools/v2-shore-bake.mjs --region tahoe-west                                     # v2/assets/shore/shore-rubicon.vsf.gz
```

The north shore's two (the whole-lake map, 2026-12-02), by the same rules: `tahoecity` (Tahoe City's sandy shelf and town, world
x -4,600 to -1,400, z -25,000 to -22,400; 800 x 650 at 4 m; desktop 343 kB of grids and 180 kB of photo, phone 120 kB and 50 kB;
the pin "Off Tahoe City" at (-2,400, -23,500), 8 m deep) and `incline` (Incline Village's shore and the drop off it, world x 11,000
to 14,600, z -33,000 to -30,400; 900 x 650; desktop 451 kB and 230 kB, phone 155 kB and 70 kB; the pin "Off Incline Village" at
(12,500, -31,100), 103 m deep, Diamond Peak ahead):

```sh
TAHOE_SETS="tahoecity incline" bash tools/terrain/fetch_tahoe.sh                     # 1 m lidar, about 108 MB
.venv/bin/python -I tools/terrain/build_tahoe.py --region tahoecity                  # and --region incline
.venv/bin/python -I tools/ground/fetch_naip.py --out .cache/naip/raw --levels tahoecity,incline
.venv/bin/python -I tools/ground/build_naip.py --raw .cache/naip/raw --work .cache/naip/work --out .cache/naip/out --levels tahoecity,incline
node tools/v2-photo-tiles.mjs --region tahoecity                                      # and --region incline
node tools/v2-shore-bake.mjs --region tahoe-city                                      # and --region incline-village
```

The full-size albedo files stay in `.cache/naip/out/` (git-ignored); only the tiles are committed. The build is
deterministic for the same downloads (gzip with no timestamp; the WebP tiles from the same Chrome).
