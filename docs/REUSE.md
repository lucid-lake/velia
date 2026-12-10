# Reusing the data and code

You are welcome to lift pieces of Velia into your own work. This page says what each piece is, where it lives, its licence and how easy it is to take out. Some pieces are ready to copy. Some need extracting from our own formats. Some are open to read but tied into the game.

## The licences in one paragraph

The code is MIT (`LICENSE`). Data derived from OpenStreetMap stays under the Open Database License 1.0 (`data/geo/NOTICE-ODbL.md`), and so does anything you adapt from it. Other third-party data, sounds, models, fonts and textures keep their own licences: `ATTRIBUTION.md` lists each one and `LICENSES/` holds the texts. The AI-made music and some AI-made images are excluded from MIT and are not licensed for separate reuse (`NOTICE.md` § AI-generated files lists them). The names "Velia" and "Lucid Lake" and their logos are trademarks and are not licensed: a fork takes another name and replaces the logos (`NOTICE.md` § Trademarks). So "everything is MIT" is wrong; "the code is MIT, data and art licences vary" is right.

How easy:

- **Ready**: copy the files; no or one import.
- **Needs extracting**: the data is there, but in our own format; read it with our decoder and write your own export.
- **Open to read**: tied into the game; read it and port what you need. Nothing is packaged as a library: `package.json` is private and needs Node 26.

## Data

| Asset | Where | Licence and attribution | How easy |
|---|---|---|---|
| Lake Tahoe terrain and lake bed: height, shore-distance and land-cover grids; five nested levels, from 1 m round Fannette Island to 96 m round the lake, plus finer levels round the starts; 86 MB with the aerials and forest maps | `terrain/*.lsh` with the manifest `terrain/tahoe.json`; the levels round the starts in `terrain/<region>/` (each with its own manifest); the scripts that rebuild it in `tools/terrain/` (its `README.md` and `requirements.txt`) | Public domain: USGS DDS-55 bathymetry, USGS 3DEP elevation, NLCD 2021; credit the USGS. The bed is a smoothed 1998 survey: not for navigation | Needs extracting (see below) |
| Aerial colour of the ground | `terrain/naip/` | Public domain, NAIP 2022; credit "USDA FSA" | Needs extracting: de-lit tiles in the game's world frame (`tools/ground/build_naip.py`) |
| Chart depth and seamarks: contours, soundings, marks and hazards in one binary | `v2/assets/chart/sailor.bin`; the marks' source `data/geo/tahoe-seamarks.json` | Depth: public domain (USGS). Marks: ODbL 1.0, © OpenStreetMap contributors and OpenSeaMap. Also holds 1,062 mooring buoys from the Tahoe Regional Planning Agency's 2016 survey, no licence stated: not cleared for reuse (below) | Needs extracting: the binary's layout is defined by its reader, `v2/ui/chart/sailorData.js`. The JSON is ready |
| Rivers, creeks and marshes | `v2/ui/chart/riversData.js` | Public domain (USGS National Hydrography Dataset) | Ready as data: plain arrays in world metres, described at the top of the file |
| Towns, roads and night lights | `data/geo/tahoe-towns.json`, `v2/assets/towns/`, `v2/assets/night/lights.bin` | ODbL 1.0, © OpenStreetMap contributors; adapted versions stay ODbL | Needs extracting. The JSON is ready; the binaries are defined by their readers |

Mooring buoy positions (`data/geo/*-moorings.json`) come from a public 2016 survey whose service states no licence (`ATTRIBUTION.md`). Treat them as not cleared for reuse.

### Reading the `.lsh` terrain

The `.lsh` format has no written spec and no GeoTIFF or PNG export. The readers are the reference:

- `v2/terrain/decode.js` (JavaScript, no DOM; imports only `v2/terrain/pack.js`): `decodeGrid16()` returns a `Uint16Array`.
- `tools/ground/lsh.py` (Python with numpy and scipy): `load()` reads the manifest and every level.

In short: a height or distance file is a gzip of a `w × h` uint16 grid, 2-D predicted (left + up − up-left, mod 2^16), stored as the high-byte plane then the low-byte plane. A cover file is a gzip of uint8 class ids. `terrain/tahoe.json` gives each level's size, step and origin in the game's world frame (metres), and the height scale: metres = `height.offset + height.step × value`. To get a GeoTIFF, decode with one of the readers and write it out with your own tool, using the projection and origin in the manifest.

## Code

| Asset | Where | Licence and attribution | How easy |
|---|---|---|---|
| Terrain codec: a lossless range coder for height and cover grids | `v2/terrain/pack.js` (encoder and decoder), `v2/terrain/decode.js` | MIT; the method follows the public-domain LZMA SDK range coder | Ready: `pack.js` has no imports |
| Code-built craft: a glass-bottom tour pontoon with clear kayaks, runabouts, a paddle-wheeler, small craft, paddleboards, a barge, helicopters | `v2/render/*Mesh.js`, `v2/render/loft.js` | MIT | Ready to read and adapt. They are not drop-in models: each builds plain vertex arrays (position, normal, material slot), with no glTF export, so you write your own shader or exporter. `tourBoatMesh.js` and `loft.js` have no imports; `smallCraftMesh.js` pulls in traffic code |
| Figure IK rig: two-bone limbs, flat feet, baked grip | `v2/render/figureRig.js` | MIT. The bodies it poses are Quaternius's Universal Base Characters and "Man" (CC0, `models/paddler/`) | Ready: no imports. The kayak clips use our own `.kyb` format, decoded by `v2/render/kayak/asset.js` |
| FFT ocean spectrum: JONSWAP with a cos-2s spread and capillary dispersion, deterministic | `v2/sim/spectrum.js` | MIT, ported from Ultra-Water (Humpalumps); keep its notice with the code (`src/waters/ultra/LICENSE`) | Ready: no imports |
| Foam and caustics | `v2/render/water-surface.js`, `v2/render/caustics.js` | MIT; credits Ultra-Water, web-ocean-3d and Abyssal Garden, whose notices travel with the code (`v2/render/LICENSE-*.txt`, `LICENSES/`) | Needs extracting: `caustics.js` imports `spectrum.js` and a shared maths file; `water-surface.js` a shared maths file and its anti-aliasing helper |
| Water and sky renderers (WebGPU, WGSL) | `v2/render/water.js`, `v2/render/sky.js` | MIT; the sky is written from a published paper (Hillaire 2020) | Open to read: tied into the engine's frame graph |
| Sailing physics, racing rules, crew seamanship (anchor, moor) | `src/sim/boat.js`, `src/sim/sail/`, `src/sim/race/`, `v2/sim/seaCrew.js`, `v2/sim/seamanship.js` | MIT | Open to read, not packaged: `v2/` imports `src/` throughout |
| Keyboard focus stack: layered key and pointer ownership with modal layers | `src/ui/focusStack.js` | MIT | Ready: one import |
| Lake-life scheduler: timetables, homes, night state | `v2/sim/lakeLife.js` | MIT | Ready: one import |

## Models, art and sound

| Asset | Where | Licence and attribution | How easy |
|---|---|---|---|
| The sloop: hull, cockpit, hardware and wheel | `models/boat/*.glb`, their metadata in `models/boat/*.json`, textures in `models/boat/tex/` | MIT | Ready as files. The Blender scripts that made them are not in the repo, so there is no editable source |
| Sound pack: lake, wind, rain, birds, boat and control sounds | `audio/` (not `audio/music/`) | CC0 or public domain, each with its source in `ATTRIBUTION.md`; the VHF and skipper voices are made with Kokoro-82M (Apache-2.0) | Ready |
| Granite boulders: five scanned boulders at three detail levels | `v2/assets/boulders/`, built by `tools/boulders/` | CC0 (Poly Haven, Namaqualand Boulder 02 to 06) | Needs extracting: packed in our own format (`granite.gbm.gz`, read by `v2/render/granite.js`). The originals are easier to get from Poly Haven |
| Ground textures: granite, talus, duff, sand; the close rock (`rock-albedo.webp`, `rock-pack.webp`) | `terrain/ground/` | CC0: ambientCG; the close rock is Poly Haven's Rock Face 03 by Dario Barresi and Rico Cilliers | Ready as images: graded tiles stacked in one atlas. The originals are on ambientCG and Poly Haven |

## Not reusable

- The AI-made music in `audio/music/` and the AI-made images listed in `NOTICE.md`: excluded from MIT, no separate licence.
- The Velia and Lucid Lake names, the sloop and peak marks, the wordmarks and the app icons in `brand/`: trademarks.

## Credit

Keep the licence notice of whatever you take: `LICENSE` for our code, the notice beside a ported file, and the ODbL credit "© OpenStreetMap contributors" for map data. A link back to this repository is welcome but not required by MIT.

## Contributing

Issues are welcome: bugs, a device where the game will not start, a sailing detail that is wrong. Pull requests are by invitation for now: open an issue first and we will say whether we can take it. See `CONTRIBUTING.md`.
