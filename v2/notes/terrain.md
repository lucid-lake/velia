# v2 notes: Terrain, forest, shallows, island ground, lake-bed edges, shore, towns

Moved verbatim from `v2/README.md` on 2026-11-23 (refactor round 3 D1). The map is `v2/README.md`; the section list is `INDEX.md`.

## The terrain (render/terrain.js, terrain/*)

**On the wire (2026-12-01):** v2 fetches each grid (heights, cover, shore distance; the lake's and the regions') as `.lsz` (`terrain/pack.js`): the `.lsh`'s codes, lossless, range-coded with neighbour contexts, about a third fewer bytes. The build packs them from the `.lsh` (`v2/vite.config.js`; the dev server on request); the worker and the shore decoders read either by the first four bytes (`decode.js` `decodeGrid16`); `?terrainpack=0` fetches the `.lsh`.

**Data:** v1's grids unchanged (`terrain/tahoe.json`, `tahoe-phone.json`, the `.lsh` files): the same world frame (x east,
y up, z south, metres, Fannette Island's summit at the origin, y = 0 the lake surface at 1,897.89 m NAVD88) and the same
codes, so the boat, the marks and the cameras line up with v1. Five nested, world-anchored grids round Emerald Bay, each a
GPU "slot" (`r16uint` codes): island 1 m, bay 2 m, basin 10 m, lake 32 m, ring 96 m (to ±49.1 km); three NLCD cover grids
(`r8uint`): bay 4 m, basin 10 m, lake 32 m. The shore-distance grids are not in the stream: the living lake fetches four
of them (island, bay, basin, lake: `SHORE_LEVELS`, 835 kB) after the first frame (`v2/notes/living.md`).

**Region levels (owner, 2026-11-24: every birthplace outside the bay loads when it is selected; `terrain/region.js`):** a
region row of the lake profile may declare `level: { dir, full, phone, photo }` (South Lake: `terrain/south/`, 4 m on a desktop,
8 m on a phone, its 8 m cover, its shore distance and its NAIP photo tiles; `tools/terrain/README.md` § Region levels). The page
fetches it only when it starts at one of that region's birthplaces (`startRegionLevel`: not for a URL pose, Regatta, or the
fireworks evening's own start). It fills the bay's slot in stage 0 (`streamPlan(..., region)`: the variant's own grid, no second
fetch), the bay's cover slot, the bay's shore level (`shoreManifest`, repaired like the basin's: it was baked inside its own box)
and photo layer 0 (`render/ground.js` `region`); the bay's 2.66 MB heights and 2.28 MB photo are not fetched. The coarser levels
and the island stay. A level need not be nested in the next: the sampler walks the held levels finest first, so the south
level's last 12 texels blend into the basin where the basin covers it and into the lake level past x 10,235
(`tests/region-level.test.mjs`: no step in the heights or the shore distance across its edges). A start in the bay or elsewhere
fetches none of a region's files; a home-card pick of another level's birthplace only selects it (its card, no move, no reload); its start (Sail from here, a double click, Set sail) reloads the page once, and the new load enters the mode there at once with the card's hour, weather and wind (`main.js` levelModes.handOff, PICK_KEY; `tests/pages/pickReload.page.mjs`); no mid-sail swap (the hook is
in `terrain/region.js`). Load at a Ski Run start: desktop 2.26 MB of `terrain/south/`, a phone 0.76 MB
(`tests/pages/southStart.page.mjs`). The bay-only layers follow the level since the South Lake look round (below, § South Lake's
look); the lidar trees alone stay the bay's. The drawn chart does: its sheets past the bay (`ui/chart/ground.js` SHEETS, `tools/v2-chart-bake.mjs`) are baked
from the lake's grids with this level set in, the lake's overview (16 m a pixel, 145 kB by day) shipped with the bay's ground, the
south's detail (6.25 m, 67 kB) fetched only when the chart comes close to it or the start is there (`tests/chart-all-births.test.mjs`).

**Streaming (a level clipmap, not tiles):** the data are already a clipmap: five nested grids, finest round the bay where
every camera starts. Re-cutting them into tiles would need a new build step and a second 12 MB copy, for no gain at
Tahoe's size (10.1 MB in all). So each slot streams whole, coarse to fine, from the phone set's grids to the full set's:

| Stage | Grids | Bytes |
|---|---|---|
| 0 · before the first frame | ring 384 m, lake 128 m, bay 4 m, island 1 m (heights); bay and lake cover; the two manifests | **1.40 MB** (1,396,762 B) |
| 1 · after the first frame | basin 20 m + its 10 m cover (Tallac, the walls round the bay) | 1.14 MB (the phone set ends here: 2.54 MB) |
| 2 · desktop | bay 2 m, basin 10 m, lake 32 m, ring 96 m | 8.58 MB (11.11 MB in all) |

A worker fetches, inflates, unpredicts and bounds each grid (bay-h's 5 M texels take ≈ 30 ms: never on the main thread).
The page makes a new texture, uploads ≤ 1 MB a frame into it, and swaps it in only when whole (the old one keeps
drawing until then); landing a grid costs the main thread ≤ 10 ms (the bounds merge), a swap ≤ 0.4 ms. Captures
(`?headless`) take every stage before the first frame, so goldens are deterministic.

**Heights on the GPU = v1's `heightAt`:** the WGSL `terrainHeight` walks the held slots finest first with v1's clamped
bilinear on the raw codes and v1's 12-texel smoothstep blend into the next level (`src/sim/terrain-data.js` makeSampler).
`terrain/sample.js` is its JS twin; the tests hold the twin to v1's `heightAt` (≤ 1e-6 m at 4,000+ points, both sets);
in the browser a compute probe samples 256 fixed points on the GPU after the stream and compares: **max 1.4 mm** (f32).

**Mesh: CDLOD** (Strugar 2009, from the paper): a quadtree over 131,072 m, 128 m leaves, every node a 64 × 64-cell grid
(a level-l cell is 2 · 2^l m: 2 m at the leaf); level l covers out to 256 · 2^l m from the eye. The CPU picks node
quadrants per frame (frustum + distance, ≈ 80–160 quadrants, ≤ 0.1 ms, no allocation) and writes their (x0, z0, level,
cell) into one storage buffer; the GPU builds every vertex (one 33 × 33 patch, one instanced draw, ≈ 0.3 M terrain
triangles at 1280 × 720). The far 14 % of each level's range morphs odd vertices onto the next level's grid. Distances
are horizontal in the selection and the morph alike, which makes the seams provable: a shared edge lies in [R_l,
R_l + √2·S_l], so morph ≥ 0.854 keeps the fine side fully morphed and the coarse side unmorphed there (0.86; the LOD test
checks it on every seam of real selections and fails at 0.75). Picked over M1's exponential grid (its isotropic density
spends the same vertices behind the camera as in front, and cannot follow the data's levels) and over geometry
clipmaps (per-ring index buffers, seam stitching, no frustum culling per block). Nodes wholly deeper than 60 m are not
drawn: the water's own body is opaque there (below), so Tahoe's deep floor costs nothing. Back faces are culled.

**Shading:** baked per grid on the GPU when it lands (`BAKE_WGSL`, one dispatch; again for every held grid when a cover
grid lands): the normal and a cavity term (`rgba8snorm`) and the ground's albedo (`rgba8unorm`, stored as its square root
so the dark canopy keeps fine steps) from v1's coverAt rules (`src/sim/terrain.js`): NLCD classes (their 4–32 m edges
warped by value noise so a boundary reads as a stand's edge, not a staircase), granite past ≈ 40°, the season's snow for
the map's day (2026-07-04: the line at 3,000 m, north faces 300 m lower, none on slopes past 45°: Tallac's north bowls),
beaches on low gentle ground at the water, the bed's sand and silt; developed classes mostly kept canopy (NLCD's 30 m
cells draw a road 30–60 m wide). The fragment reads the two maps from the finest level whose texel is at least a third of
its footprint (the five levels are the maps' mip chain: far ground never sparkles), and lights them with the M1 sun
through the transmittance LUT at the point's altitude (the peaks keep the sun longer) plus the sky's hemisphere, then
the aerial perspective. Per-pixel cover and snow logic cost 2.8 ms at 2560 × 1600 under MSAA 4; the bake moved it out
of the frame. The albedos are v1's material families without its photo (canopy 0.022 / 0.036 / 0.021, granite 0.20,
manzanita, meadow fresh → straw by the season, decomposed-granite sand, snow 0.8).

**The aerial perspective** (Hillaire 2020 § 5.4, `render/sky.js` AERIAL_WGSL): 32 × 32 view rays × 32 slices, quadratic in
distance to 64 km, the same medium, sun and multiple-scattering term as the sky-view; terrain and water read in-scatter
and transmittance at their screen position and distance. It replaces M1's exponential fog.

**Shadows and the ground photo:** built in M5c (§ The clear shallows and the island ground): a sun shadow map over the bay
(the plan's heightfield horizon march was dropped for a depth map the terrain's own patches draw: one pipeline, the same
geometry as the scene's, amortised) and v1's NAIP as 256² tiles, as proposed, with the region level at 32 m in place of
a basin level.

## South Lake's look (2026-11-25: the layers follow the start's level)

Off Ski Run on a summer afternoon: Heavenly forested, the town in trees, the runs as clearings, a sand beach with a clear bed,
rocks where the shore is rock. Nothing new is fetched for a start in the bay (`tests/south-look.test.mjs`, the page test
`southStart`); the bay's constants, text and goldens are unchanged. Keyed by the level key (`terrain/region.js levelKeyOfBirth`:
the region's id, or `bay`):

- **The rules' forest region** (`forest/lod.js REGIONS`, `forestRegion(levelKey, variant)`): a south start scatters the rules'
  trees over x 6,656 to 17,152, z −6,144 to 5,888 (41 × 47 tiles, the bay's count) in place of the bay's region: Camp
  Richardson's east edge to Heavenly's summit. On a desktop the south's cells are 9.14 m (28 a tile, 1.96 × the slots, a 24 MB
  instance buffer, 1.51 M slots in the one-off scatter): Heavenly's face is the hero view at 1.5–4 km, where 12.8 m cells read
  as dots on a green wall; a phone keeps 20 a tile. The canopy grid (`forest/canopy.js gridOf(variant, R)`) and the tile picker
  take the same region; `scatterWgsl(R)` and `scatterSlot(ci, cj, ctx, R)` read it. The lidar crowns stay the bay's (the 2022
  Sierra lidar EPT covers the south box: 7 nodes at depth 3; a south pack is a later bake, a few hundred MB of points).
- **The ski runs** (`towns/wgsl.js townsPaint`): summer clearings, not painted lines: a dry mountain meadow low (grass gone to
  straw, greener in the swales), thin soil over decomposed granite from ≈ 650 m above the lake with the grass in patches, worn
  dirt in patches, the last snow only 60–200 m above the season's line, old and grey, in patches; the mark's share takes a 30 m
  noise, so the edge is ragged, and the keep-out's thinning leaves the edge trees: a run reads as a glade. The same paint draws
  Hwy 89's channel in the bay (the road and the cut are untouched).
- **Homewood's and Diamond Peak's stand** (`towns/format.js SKI_FOREST`, `skiForest` in `towns/wgsl.js`): both stand outside
  every forest box, where the far canopy is the blanket from the cover's forest share, and the 30 m land cover and the 32 m photo
  read their mixed fir and pine as brush, so the runs showed as stripes on bare hills. Inside two boxes (to the lake at Homewood,
  a 1.4 km warped rim) the share is raised to 0.95 before the runs' paint cuts it, and the canopy keeps the ground the cards'
  distance curve would take (no cards stand there). `skiForest` (once a pixel) returns the stand's weight (the runs' edge, the
  cards) and its tone weight (`skiToneW`: a box row's `out` m of fade past the rim and its `toneK` cap; Diamond Peak, among pale
  hills, 2.4 km and 0.5, so it reads as darker hills, not a rectangle); the tone weight blends the canopy's cover itself (a slant
  view saturates the cover from a modest share). The canopy there is broken like a real one (`clump`): crowns at 8 m, clumps at
  30 m, stands and glades at 130 m, each faded to its mean by the pixel's footprint (`fade`; a 10-frame yaw pan at Homewood 3 km
  shows no more frame-to-frame change than main), thinner on steep faces, closed and darker in the bake's gullies, granite
  outcrops on its ridges (`rock`), the ground between the crowns duff (`floor`). The runs there are meadow, not bare rock (no
  granite lift), their paint × `SKI_RUN.shade` by the tone weight (a muted green-tan a step lighter than the stand) over a
  narrower edge ramp (`SKI_RUN.edge`). Shader-only: no buffer, both variants; Heavenly and every start are outside both weights
  (`v2/tests/towns.test.mjs`).
- **The rocks' box** (`terrain/rocks-rules.js ROCK_BOXES`, `rocksFor(levelKey)` → `{ box, cols, slots, inland, wgsl }`): the
  shore rocks, the slope rocks and the bed's stones (`render/rocks.js bedGridsFor(box)`, `bedWindow(discs, grids, box)`) run
  over the south level's box (530 k slots, the bay's 315 k; the bed's 6.65 M, the bay's 2.6 M; one-off scatters). The south
  shore is sand on the build's 1:6 shelf, which the bay's band rule reads as a rocky shore, so on the south level a shore rock
  and an emergent block stand only where the land 12 m uphill climbs at least `SHORE_INLAND` 0.09 (a rocky point, the walls
  toward Stateline), never under a flat beach or lawn; the bay's text has no such rule (inland 0). The bed's painted and 3D
  stones keep the slope rule (sand flats with scattered stones off the town's beach).
- **The shore-break field** (`tools/v2-shore-bake.mjs --region south-lake` → `v2/assets/shore/shore-south.vsf.gz`, 1.18 MB
  gzip; `render/shore.js shoreFile(levelKey)`, `shoreCap`): the south level composed into the bay's slot (as the page holds it;
  `src/sim/terrain-data.js loadTerrain(…, { manifest })`), baked over x 7,008 to 14,496, z −1,504 to 3,008 at 2 m texels:
  2,866 kept tiles (the Keys' canals and the marshes count as shore), 9,718 spray emitters, 5.9 MB of words, so its buffer
  is 8 MB (the bay's 4). A south start fetches it in place of the bay's `shore.vsf.gz`; the bay start never requests it.
- **Load at a Ski Run start:** +1.18 MB (the field) after the first frame; 0 bytes of new data for the bay. GPU memory: the
  forest's instance buffer 24 MB (the bay's 12), the shore buffer 8 MB (4), the bed scatter's groups ≈ 2.5 MB.
- **Cost** (`v2-perf.mjs`, main 44b8731 against the branch, the Ski Run pose at 15:00, 4 rounds × 120 frames, three look
  rounds on the GPU at once, load average 24–29, so noise ≈ ±5 ms on the totals): desktop 2560 × 1600 the forest pass
  0.05 → 0.25 ms, the scene pass 15.4 → 15.2 ms (own medians), triangles 715 k → 785 k; the phone set at 390 × 844 the forest
  pass 0.00 → 0.07 ms, the scene pass 2.07 → 2.78 ms (the first trees the south has had on a phone), the total 7.1 → 7.3 ms.

## The forest (M5b: render/forest.js, forest/*)

Tahoe's forest as v1 shows it, at a fraction of its cost: v1's real lidar crowns round Emerald Bay, the rules' trees
round them out to v1's rule region (≈ 5–6 km from the bay), and past that the terrain's canopy colour (v1's far map).

**Data (`forest/format.js`, `tools/v2-forest-pack.mjs`):** the placement is v1's own: the pack tool runs
`src/trees-scatter.js scatterTrees()` over the bay box with v1's treetops (USGS 3DEP CA_SierraNevada_5_2022, public
domain) and keeps what v1 draws: 99,818 trees (a crown on land ≥ 1 m above the lake and ≥ 2 m from the shore, never on
snow, a beach or water, ≥ 3.5 m; the species from the spot and the crown's slimness; 5 % snags) and 581,292 shrubs (the
NAIP brush class at v1's drawn height). Re-packed per 64 m tile: positions on a 0.25 m lattice, sorted and delta-coded,
stored as planes (key hi, key lo, height, radius, layer), gzip. **trees 313 kB (3.1 B a tree), shrubs 966 kB**, from v1's
5.65 MB (3.2 MB gzip; 20.1 MB with the canopy rasters, which v2 does not need). The phone set takes the trees only. The
files stream after the first frame (a worker inflates and decodes; ≤ 1 MB of slices a frame after the terrain's).
Cut against v1: the canopy rasters (the terrain's cover grids carry the far forest), the shrubs on a phone, positions
quantised from 0.1 to 0.25 m, logs and boulders (v1's scatter lists).

**The rules' trees (`forest/scatter.js`, on the GPU):** round the box, one candidate per 12.8 m cell (20 × 20 cells a
256 m tile, 41 × 47 tiles over v1's TREE_RULES.region, a fixed slot a cell), from the same cover grids and heights the
terrain's bake reads: the cover's forest share (developed classes partly canopy, as the terrain's albedo), a grove field,
none on cliffs (the terrain's granite ramp), snow (the season's line), beaches, water, under 2.5 m or past a ragged
treeline; heights from the lidar's spread (median ≈ 13 m), species by elevation (v1's bands). Re-run at every height or
cover swap. `scatterSlot()` is its JS twin for the tests.

**Variety (2026-12-03, `forest/variety.js`):** the slopes read as one cloned stand (every rule tree the same few models on an
even grain). Public sources on the Tahoe Basin's forest (USFS Tahoe NF plants page; NRCS ecological site F022AE025CA; Taylor
2004, USFS Treesearch 25888): Jeffrey pine with white fir low and dry, red fir higher, lodgepole dense on wet meadow edges,
aspen along creeks and meadows (riparian, clonal groves), granite breaking the canopy, openings and snags. So, after the
scatter's own pick (a separate step, so a region's own stand rules merge cleanly):
- the rules' trees only: **openings** (a 520 m + 130 m noise; `gaps` 0.55 of the stand out in the open patches) and the
  stand's **grain** (45 m, `clump` 0.25); **granite** on slopes 0.42–0.85 m/m where a 90 m outcrop noise says so (`rock`
  0.75); **lodgepole on the wet shore** (`lodgeShore` 0.35 under `shoreM` 25 m above the lake); **aspen** in groves on wet
  ground (wetland and meadow cover, the low shore band under `aspenM` 60 m, a gentle slope; `aspen` 0: off unless a region
  asks); `snagExtra` (0) past the 3 % every stand has; **stand age** (`hStand` ± 22 % heights by a 300 m noise). Openings and
  granite thin only dense stands (× smoothstep of the slot's keep share: a slope already sparse keeps its trees); 86 % of
  the old slots stay trees (the bay's region: 1,999 of 2,321 sampled).
- every tree (lidar and rules, card and near mesh alike): a **lean** (up to 0.05 m/m, cubed: most stems straight) and the
  **crown's width** ± 14 %.
- the **stand's tone** (`TONE`: a 380 m and a 95 m noise, hue ± 7 % olive ↔ blue-green, value ± 12 %) on the cards, the near
  meshes and the far canopy alike (one rule through the hand-off); past the canopy grid the blanket loses the same granite
  breaks (`canopyRock`).
- **The aspen** (`forest/trees.js buildAspen`, atlas layer 13, data layer 7: `ASPEN_DATA`): a white stem with dark eyes, a
  narrow oval crown of 150 leaf clusters on 11 rising limbs, leaves 2.8 × the pine's albedo (a pale gold-green). The atlas
  bakes one more layer (14).
- **A region's knobs:** `REGIONS[key].variety = { aspen: 0.4, rock: 1, gaps: 0.3, ... }` (forest/lod.js) merges over
  `VARIETY` (`varietyOf`); the scatter and the draw read the start's region. The stand's tone is shared (not per region).
- **Rubicon Point** (`REGIONS['tahoe-west']`: the bay's box and rules) sets `hStand: 0, lean: 0.02`: its near slope keeps its heights.

**The cards (T5, 2026-11-13: Cold Smoke's trees in summer):** 7 trees (Jeffrey pine, lodgepole, white
fir, red fir, incense cedar, a snag, a manzanita) built as meshes on the CPU at load (`forest/trees.js`, ported from Cold
Smoke's `14_trees.js`, MIT): a tree is put together, not carved: a leaning stem and its boughs in tiers (the red fir 115,
the white fir 101, the cedar 89, the Jeffrey pine 80, the lodgepole 66), each bough a parabolic spine that rises and
droops (Cold Smoke's droop d0 → d1 per species; the pine's upper boughs turn up). On each bough a sheet whose needles
are cut out per pixel in the bake: the firs a flat spray (branchlets every 0.115 m with wavy sides and a second, finer
set across them) and a hanging curtain of strands; the cedar two sprays rolled up on edge (fans); the Jeffrey pine bare
boughs (bark) with 5–8 clusters of needles (five sheets through a point, each cut into shoots of needles) from 0.4 L to
the tip; the lodgepole a brushy spray on the outer 60 % and a tuft; the snag a bleached stem with broken stubs; the
manzanita 110 cupped leaf sheets (small ovals cut per pixel) on 15 red stems. No snow: it is July. The meshes: 0.7–7.8 k
triangles a tree, 29.3 k in all, 2.2 MB of buffers (destroyed after the bake), 12–18 ms on the CPU.
**The bake (`TREE_BAKE_WGSL`, `CARD_DOWN_WGSL`, `CARD_DILATE_WGSL`):** each tree drawn into its atlas layer, a row of 12
frames a render pass, at 2 × (3072 × 512, two colour targets + depth), then each texel the share of its 2 × 2 the tree
fills, then the outline grown 6 texels with an alpha that falls 0.07 a texel (Cold Smoke's dilation: the outline moves
from one frame to the next instead of doubling), then the mips (alpha a mean, the channels weighted by it). 12 azimuths ×
3 elevations (0°, 30°, 60°) at 128 × 256 (64 × 128 on the phone set), as before. **The atlas keeps what the tree is, not
how it was lit:** A = the true normal (the sheet's own normal, turned to the viewer through its face, plus Cold Smoke's
needle facets; no crown-ball bend) + the alpha; B = the depth toward the viewer from the card's plane, the crown's own
ao × open sky (it scales the sky's light only), the needles' tone, bark. No colour is baked. On a live page a layer a
frame (7 frames) on the frame's encoder after its passes, then the mips; a capture primes it all. Desktop atlas 1536 ×
768 × 7, 2 × rgba8 with mips ≈ 88 MB (phone ≈ 22 MB), unchanged; the bake's own textures (≈ 28 MB) and the meshes'
buffers live only until the mips are submitted. v1's SDF bake (`CARD_BAKE_WGSL`) is gone.

**A card:** faces the camera in the tree's own unit frame (scaled by the lidar's height and 1.35 × its crown radius, the
segmentation runs small against the canopy-height model's 71 % cover; yawed by a hash of its position, tinted ± 10 % by
another), sized to the crown cylinder's projection; each pixel samples the baked frames round the view (2 azimuths × 2
elevations; the raised row only when the view is raised, so a boat view reads 4 texels, not 8), mixes their alphas and
cuts at 0.6 (alpha to coverage under MSAA 4), then lights the pixel here, Cold Smoke's needle light in M1's units: the
species' albedo by the tone (or its bark); the sun wrapped (N·L + 0.45)/1.45 through the transmittance LUT at the
pixel's height; the crown's own shade worked out from where the pixel stands (the depth puts it back on the tree: the
far side of the crown from the sun in shade, less so at its thin top, Cold Smoke's `ownS`); the terrain's sun shadow
read at that point, not the card's plane; the sky's irradiance by the crown's ao (never on the sun: v1's two sky terms
since the terrain shadow fix, § The land's sky light); a rim of a low sun behind; the light through the needles (a warm green, toward a sun behind the tree); then
the aerial perspective and M5a's clouds in front of it (the terrain's rule).
**Wind sway: not done.** The plan (T6): Cold Smoke's stem bend on the card's top vertices from the one wind
module (gust bands ≈ 140 m apart moving downwind, `0.075 · amp · q²` along and across the wind), a few vertex ops; it
needs the wind field in the forest's uniform and a pinned clock so the goldens stay deterministic.

**LOD and culling (`forest/lod.js`):** per frame the CPU picks the tiles in range and in the frustum (lidar 64 m tiles,
region 256 m tiles; ≈ 4.6 k box tests, ≤ 0.15 ms; the boxes from the terrain's bounds grid) and writes their (first,
count, source) records. The `forest` compute pass: the one-offs due (bake, mips, place, scatter), a reset of the indirect
arguments, the cull (a workgroup a tile; distance thinning: past `thin` a tree is kept when its hash < (thin / d)² and
drawn up to 2 × wider, faded to nothing from `fade` to `far`; shrubs to `shrubFar`; a card under 0.8 px is dropped; the
frustum; the guard) in a fixed order: count (a workgroup a tile) → scan (one workgroup: each tile's first slot, the total,
the clamp to the visible cap) → write (each survivor at its tile's first slot + its rank), so the draw order and the
image never depend on which workgroup ran first (an atomic append left 2–6 px between runs).
Desktop: thin 2.5 km, fade 6 km, far 8 km, shrubs 450 m, cap 262,144; phone: 1.2 / 3.5 / 4.5 km, no shrubs, 65,536.
The scene draws them after the terrain with one `drawIndirect` (4 vertices a card, the count never leaves the GPU).

**The ground under them (render/terrain.js):** the bake stores the forest's share of each texel's albedo in the albedo
map's alpha; the draw swaps that share from the canopy's far colour to the forest floor by `forestNear(d)`, the share of
ground the cards still cover at that distance (the same curve as the cull's), so the slopes keep their tone from the boat
to the far shore and no green stands where the cover says rock. Once a pixel spans several crowns and their gaps (its footprint
1.5 to 6 m, `FLOOR_PHOTO`), that floor is the aerial photo's own colour where it has landed: the stand's crowns, its shade and the
ground between as the camera saw them, so a wooded ridge 1 to 4 km off a wing reads as forest, not as specks on a sunlit grey duff
(the open ground keeps the understory). The aerial photo above Zephyr Cove (NAIP 2022, the level's 4 m tiles) and the land cover
(NLCD 2021: 88.5 % forest, 5.7 % shrub, no bare rock or grass on the hills east of the cove) show a closed stand with darker
drainages and no pale openings tens of metres across; so the start's clearings were dropped (the cover's shrub and grass cells
thin the stand), its outcrops stand only on faces past 17-31 deg (`OUTCROP_STEEP`), and Zephyr Cove's granite breaks keep the
default slope band (`tests/pages/forestAbove.page.mjs`).

**Placement and the guard:** a lidar crown's ground is the drawn height (the place pass, at every height swap); one
under 1 m (v1's LIDAR_LAND.minY) is dropped, so a shore crown on the phone set's coarser heights never stands in the
lake. The cull counts any drawn tree under 1 m in `stats().forest.guard` (0 in every capture). The node tests hold the
packed crowns to v1's heightAt (none in the lake), the rules' twin to the real grids (none in the lake, on snow, past
the treeline, on cliffs; < 1 % on bare-rock cover), the tile pick to completeness (every crown in view and range).

**Determinism:** u32 hashes of positions and cells, no Math.random; the cull writes in a fixed order (above);
`goldens:v2 -- --twice` 12 frames 0 px (2026-11-13).

### Budgets (M5b, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, 60 frames, per-pass medians, 2 runs each; `?forest=0` is the same build without it)
First pass 2 runs with an atomic append; the fixed-order cull (count, scan, write) re-measured once after it: forest pass
0.11–0.14 ms, Sail 2560 × 1600 +0.9 ms that run, cam A +1.3 ms, phone +0.05 ms. Apple's tile GPU books part of the scene's fragment work under the next pass (composite), so the honest forest cost is
the change in scene + composite + the forest pass. Run noise on the totals ≈ ±0.5 ms.

| View | Size | forest pass | scene + composite, off → on | forest's cost | visible cards | GPU total off → on |
|---|---|---|---|---|---|---|
| Sail start 13:00 (follow camera) | 2560 × 1600 | 0.05–0.07 ms | 5.38–5.51 → 5.39–5.77 ms | **≈ +0.2 ms** | 23.6 k | 6.84–7.39 → 6.74–7.48 ms |
| v1's cam A 13:00 (the bay from above, the worst) | 2560 × 1600 | 0.07 | 3.83–4.08 → 5.01–5.06 | **≈ +1.2 ms** | 43.3 k | 5.20–5.64 → 6.42–6.92 |
| v1's cam B 13:00 | 2560 × 1600 | 0.03–0.07 | 3.20–3.43 → 4.04–4.07 | **≈ +0.8 ms** | 39.0 k | 5.13–5.19 → 5.27–5.34 |
| Sail start 13:00 | 1280 × 720 | 0.05 | 1.53–1.62 → 1.86–2.02 | ≈ +0.4 ms | 24.6 k | 2.65–2.79 → 3.40–3.99 |
| phone set, 16:00 with the hands | 390 × 844 | 0.01–0.04 | 0.59 → 0.68–0.74 | **≈ +0.15 ms** | 3.4 k | 1.69 → 1.72–1.98 |

Targets: ≤ 1.5 ms at 2560 × 1600, ≤ 0.8 ms at 390 × 844 for a Sail view. v1's forest: 1.8 ms at 720p (shared GPU),
its whole frame 12–16 ms at the same poses (4.0–4.6 M triangles, 166–198 draws); v2's forest is one dispatch set and one
draw, ≤ 87 k triangles. CPU: the tile pick ≤ 0.15 ms (the node test: ≤ 0.5 ms with margin). Pipelines: 9 more (36 at load
with the clouds and M3b's models), 0 after the first frame. Bytes: 0 at first load (the files stream after the first frame: 313 kB trees +
966 kB shrubs; the phone set the trees only); JS +14.7 kB gzip (108.7 → 123.4 kB, mostly WGSL text) + the forest worker 1.9 kB; first load ≈ 1.53 MB (≤ 2 MB); the one-offs
on a live page: a bake layer a frame for 7 frames, then the mips, the place and the scatter on swap frames.

### Budgets (T5 trees, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, the GPU shared with other helpers)
`node tools/v2-ab-forest.mjs`: one page per build (main 416bd807 served from an exported copy, and this branch), the
cards' draw switched off and on in place (`__velia.setForestDraw`), 40 frames each, each frame's own GPU total, the
builds interleaved round by round; the forest's cost = the median of on − off; the change = the median of the rounds'
after − before.

| View | Size | forest before | forest after | change | cards |
|---|---|---|---|---|---|
| Sail start 13:00 (follow camera), 5 rounds | 2560 × 1600 | 0.93 ms | 0.78 ms | **−0.08 ms** | 23.1 k |
| v1's cam A 13:00 (the worst), 7 rounds | 2560 × 1600 | 1.28 | 1.22 | **−0.03** | 43.3 k |
| phone set 16:00, 7 rounds | 390 × 844 | 0.11 | 0.20 | **+0.09** (limit +0.1) | 3.3 k |

The raised row's 4 reads are skipped in every boat view (its weight is 0); the lighting adds ALU (≈ the same as the
reads saved). A first cam A run before that skip read +0.69 ms (4 rounds, noisy). Atlas memory unchanged (88 MB
desktop, 22 MB phone); the bake's transient ≈ 28 MB + 2.2 MB of mesh buffers, freed after the mips' submit. Pipelines:
+2 at load (the bake is a render pipeline plus the down and dilate passes, the SDF compute bake gone), 0 after the first
frame. JS: `index-*.js` 794.1 → 812.0 kB (300.4 → 307.2 kB gzip, +6.9 kB: the tree builder and the WGSL). The bake on
a live page: 3 render passes + 4 small dispatches a frame for 7 frames.

### The near trees (LOD0: forest/near.js, render/forest.js NEAR_*, forest/trees.js lod0; 2026-12-02)

Within about 30–60 m the cards read as game assets: a 20 m fir 40 m off stands about 600 px tall on a 1600 px screen, so its
128 × 256 frame is magnified 2–5 ×, the boughs read as stacked flat plates and the pine's limbs as crosses (the view sits
between two photographs). Three ways were weighed: a sharper atlas (4 × the texels: about 1.4 GB, and still frozen between
photographs), impostors with depth (parallax, but the same frozen view and a heavier bake), and **the real meshes** (picked:
the bake already builds every tree's mesh at load; kept and drawn, a near tree stands in true 3D, sky between its boughs, its
needles cut at the screen's own resolution, the boughs moving in the wind).

- **The switch is by size on the screen**, not distance, **and the hand-over is in time** (`nearHand`, the cull's `nearJoin`):
  a tree whose height covers more than 580 px turns to its mesh, under the band's middle (530 px) back to its card, and inside
  the band it keeps its side; the turn is a 0.4 s dissolve (`NEAR_FADE_S`), the cull keeping each tree's weight by its instance
  (`forest-near-hand`, 16 B a tree, a desktop's only). A tree new to the band, or any tree in a capture, takes its side at once.
  In the dissolve the mesh comes in whole while the card stays whole, then the card goes (`nearShares`): one of the two always
  whole. A dissolve by size alone left a still camera parked in the band with half of each: two needle masks sharing each
  pixel's samples with the sky between them, a see-through blue-grey ghost of the crown (an old Jeffrey pine over Vikingsholm's
  roof from the beach). A telephoto camera gets meshes 200 m off, a wide view only its nearest trees; the governor's render
  scale shrinks every tree's pixels too. Per level (`nearAt`): L0 the band, L1 × 1.35, none from L2.
- **An open crown on a card** (`SHAPES` `open`): the card's own shade puts the far side of a crown in shade, right for a closed
  fir or a young pine; the old Jeffrey pine's few heavy limbs far apart let a third of the sun through to its far clumps
  (`open: 0.35`), which read near black against the sky without it (0.5 flattened the Sand Harbor shore's crowns).
- **The meshes (lod0, `buildTree(layer, shape, true)`):** the card's own boughs (the same draws of the tree's RNG, so one
  outline), built finer: a fir's or a cedar's bough a thin limb with branchlet sprays along both sides, alternating, out and
  forward, drooping, a lower, shorter set under them (layered sprays with sky between; the cedar's on edge); a pine's bough
  side twigs ending in their own tufts. 0.7–27.0 k triangles a tree (a fir 18.8–27.0 k, a Jeffrey pine 6.4–8.9 k), 13 trees 11.3 MB
  of vertex and index buffers plus 2.1 MB of masks, built once at load (about 70 ms on the CPU).
- **The pipeline:** the cull's write pass appends every kept tree over the band's foot to a near list (its key: the layer, its
  distance, the card's slot) and clears bit 23 of the card's record (the card fades as the mesh comes in, and is not drawn once
  wholly the mesh); one workgroup sorts the keys (bitonic, 2,048) and writes a `drawIndexedIndirect` a layer (the vertex index
  names the layer: firstInstance stays 0). The needles' masks for the tufts and the branchlets are baked once into two small
  textures (`TUFT_TEX` 512², `BRANCHLET_TEX` 256 × 512, four variants in the channels, each mip cut at its own pixel width by
  the same rules as the bake). A **depth pass** cuts them (alpha to coverage, sharpened to the pixel), a **shading pass** lights
  what it kept (depth equal: each pixel once). The light is the cards' (`treeColor`, one function), with the crown's own light
  toward the sun marched through the species' envelope per vertex (Beer–Lambert, a pine's open crown lets more through) in
  place of the card's worked-out shade, the bough's ao, the needles' facets per vertex, the stem's plates in relief with dark
  fissures, the boughs a greyer wood than the stem, dead boughs grey; the terrain's shadow one tap.
- **Wind:** the card's trunk bend (forest/sway.js, so mesh and card lean as one), then each bough's own bob out along it (its
  seed's phase) and the tufts' shiver, from the one wind at the root.
- **Policy** (`src/core/features.js nearTrees`, fixed): meshes on a desktop or a tablet at L0–L1 and in captures; the cards
  alone on a phone and at L2–L3 (nothing built: no meshes, no textures, no pipelines). `?neartrees=0|1`;
  `__velia.setNearTrees(on)` turns them off and on in place (the A/B); `stats().forest.near` = { trees, wanted, tris }.
- **Budgets** (M5 Pro Mac, headless Chrome, 2560 × 1600 unless named, in-page A/B: the meshes off and on in place, 6–8 rounds ×
  30–40 frames, the median of the rounds' differences; the GPU shared with other helpers, load average 8–11, so ± 1–2 ms):
  | View | near trees | their triangles | GPU frame, off → on | change |
  |---|---|---|---|---|
  | marina start (the default start, 17:30) | 21 | 197 k | 21.9 → 23.1 ms | **+1.3 ms** (spread 0.8–2.1) |
  | Emerald Bay start (13:00, from the boat) | 0 | 0 | 30.1 → 30.4 | +0.2 (noise; nothing meshed) |
  | the same marina start at 1280 × 720 | 0 | 0 | 8.8 → 8.8 | +0.1 |
  | among the island's trees (35, 8, 75; 22° lens) | 50 | 400 k | 16.4 → 20.5 | **+4.2** |
  | telephoto at the shore pines (16° lens, the worst) | 56 | 449 k | 12.0 → 24.1 | **+12.1** |

  The forest pass (the cull, the near list, the sort) +0.04 ms. The cost is the foliage's fill, not its vertices: opaque meshes
  cost nothing measurable, the alpha-cut sheets most (the depth pass cuts every sheet behind the first; the shading pass lights
  each pixel once). The phone and L2–L3 pay nothing (nothing built). Before the depth pass, the tuft and branchlet masks and
  the size band the island view cost +11 ms and the telephoto +31 ms.
- **The pines' needles and the trees' value from the air.** A pine's cluster of needles was one star of long needles from a point
  on each of its five sheets: close up a pom-pom, a fan of spikes. `tuftCut` now lays `TUFT.shoots` shoots across a sheet from
  their own points, each a brush of needles slanting forward along it, dense at its axis and ragged at its sides (the bake and the
  near trees' mask share it); the cluster's middle keeps `TUFT.core` of its light (`tuftCore`), a sheet's upper corners more sky
  and crown light than its lower ones (forest/trees.js), a fir's spray is dark along its twig (`NEAR_LIGHT.twig`) and uneven from
  sheet to sheet (`grain`, the vertex's facets). From the air the trees stood 1.8 to 2.2 x brighter than on the boat (`ABOVE.value`
  2.2, set for the painted canopy surface): pale, milky sage crowns over the aerial photo's dark stand. The value is 1.3 now (the
  photo's own crowns are the measure), a low sun's lift on the needles only (below), and the firs' needles lost their
  teal (blue under 0.8 of green). References (looked at, not shipped): Wikimedia Commons `File:Lake_Tahoe_pines.jpg` (CC BY 2.0),
  `File:Pinus_jeffreyi_foliage_cones.jpg` (CC BY 2.0), `File:Abies_concolor_Yosemite_NP.jpg` (CC BY-SA 3.0): dark green masses of
  needle brushes, lit on top, deep shade inside, a clean grey-brown stem. `v2/tests/pages/nearPines.page.mjs` holds the pale and the
  teal share of two air views behind Zephyr Cove's beach.
- Not done: the near trees cast no shadow of their own on the ground (the terrain's map is 2.4 m a texel); the shrub keeps its
  card until it is very close; the near trees' colour is the cards' (the owner's round-2 palette).

## The forest from the air (air mode only: render/forest.js ABOVE, render/canopyMap.js, render/airFloor.js, forest/scatter.js AIR_FILL)

The world was built for an eye 2 m over the water; from a wing the trees leaned, stood alone on a flat floor and the far land was a
blurred photo. Everything here runs only while the glider flies (`update(..., { air })`, the terrain's `TU.cmap2.x`): Sail draws
what it drew before, byte for byte.

- **The canopy surface and the cards' reach** (forest/lod.js `AIR_CARDS`, `AIR_VIEW`, `airViewK`, `airReach`; render/terrain.js
  `airAt`, the canopy blanket). From a wing the cards' rounded crowns seen from above read as lumpy broccoli, while the ground
  under them (the aerial photo, or the terrain's own canopy lit by its slope) reads calm and real. So from the air the forest a player
  looks down on is that surface, and the trees seen from the side are cards: each tree's weight is the view's angle to its foot
  (`airViewK`: the sine of the angle under the eye, 0 at 0.07 or less, 1 at 0.2 or more, smooth), and its reach falls by that weight
  from the ground's (thin 2,500, fade 6,000, far 8,000 m) to fade 140 and far 240 m. The cull reads it per tree, the terrain's floor
  ↔ canopy blend per pixel (`airAt`, the same rule: `TU.forest.w` is 2 while the glider flies), and the picker skips a tile every
  tree of which is seen from above past 240 m. A tree's weight moves only as the angle to it does, so no climb or descent moves one
  edge across the whole land: the eye's height over the ground once set one reach for every tree (25 to 80 m), and a descent over
  Emerald Bay swept the cards' edge from 240 m to 8 km across the west wall in 2 s (the ring take's 18.7 to 20.7 s). A wall above
  the eye, a skyline and a shore seen from a low glide keep the ground's cards; the slopes under a high eye are the photo.
  A tree whose side still stands tall in the view (its height across the line of sight over its distance 0.04 to 0.08 rad, about
  40 to 80 px at 1080p; `AIR_VIEW.side`) stays a tree, unless the view is steep (`AIR_VIEW.top`: the sine 0.5 to 0.8): a stand beside
  and ahead of a low wing keeps its trees; straight down the photo is the stand. The terrain's `airAt` assumes a tree of `hRef` 18 m.
- **No tree appears or goes at once in flight** (forest/lod.js `AIR_FADE`, `airFadeStep`; render/forest.js `decide`). The cull keeps a
  tree when its hash is under the rule's share, so a rule the eye's move carries across a tree flipped it in one frame: in the ring
  take 205 such pops in 79 s (102 of 20 px or more), whole pines beside the pilot over the launch slope. In flight each tree has a
  state (the near hand-over's buffer, after its records): its share eases toward its target over 1.5 s (the card dissolves by it,
  in sevenths in bits 29-31 of its record, the widening in 24-28), and within 0.04 of its hash either side of the rule's share the
  target stays where it was, so an edge the eye keeps crossing never flickers. A state lasts 120 frames out of the pick; a tree new to
  the cull (its tile just come into the view at its edge), a capture and air mode's first 90 frames take the rule at once. A tree
  fading stays a card (no near mesh). The picker skips a tile seen wholly from above only 90 m past the air reach and with 30 m of
  the eye's fall to spare, so no tree still fading loses its tile.
  The surface draws no crown at any height. Where no aerial photo lies over it (past the drape below, before a tile lands, or on a
  device that has no drape) it is a calm tone, as the far mountains are: the terrain's own slope under the sun (the canopy grid's
  8 m slopes are left out of the normal in the air), the forest's dark olive on it, varied by the stand's 230 m tone and the
  stands' own (`standTone`) only; the 14 m and 45 m grain, the thin-cover darkening on the 8 m grid and the ski stands' 8 m crown
  noise are off in the air (`airK` in render/terrain.js). Near the eye its value is the canopy's own from above (× 1.2, as dark as the aerial photo's stand; up to
  1.8 × more under a low sun), none of that past 350 to 900 m, and an olive cast (red and blue over green, the orthomosaic's, none
  past 1.5 to 4 km: the far hills keep their look). Under the cards it is a dark plain bed (× 0.75) over 0.65 of a closed stand, the
  cards' duff in the rest and where the stand is open; a card lying flat is 0.8 × its width (`ABOVE.spread`). No small pines are
  painted on the granite either. `forestBoughs` measures it with the drape off: no structure at a crown's scale. The
  yard trees round the houses keep the ground's reach from the air (`SOURCE.yard`, `yardL`): a cabin stands in its pines, never a
  dark box on the canopy.
  The far ground does not rise by the canopy's height from the air (`CANOPY.lift`: seen from above its 8 m grid made bumps and walls
  that stretched the crowns). At 300 m straight down the frame draws no card (main: about 3,500); at the Emerald Bay chase none.

- **The top view.** Each tree's mesh is photographed once more, straight down, into a tile of its own (the top texture: a tile a
  tree, 3 MB, not a 90° row of 12 identical frames). From 65° to 75° of view elevation the card turns from facing the eye to lying
  flat on the crown, and the frames are picked by the card's own elevation, blending the 60° row into the top: a tree seen from
  above shows its round crown. Looking steeply down (the view's pitch past 60° to 80°), the cards seen from 30° to 50° lie flat too,
  so the tall trees at the frame's edges show crowns, not sides stretched outward. The top tile is read at its own size (`ABOVE.bias` 0).
  A conifer's top tile is not the mesh's photograph (seen straight down, its boughs read as a spiky star with a saw-tooth fringe): once
  the bake is in, `TOP_CROWN_WGSL` writes a crown over it as a real conifer's from a drone: a cone off the leader (`ABOVE.cone`), lit
  on the sun's side and in shade on the far one, its bough tiers as 11 spokes round the leader (`spokes`) with deep shade between them
  (`spokeDark`) and their tips past a lopsided outline (`spokeRag`, `lop`), ragged with needles (`fringe`) and the needles' fine grain on
  its face (`tuft`, `needle`, `tuftDark`). Round clumps, each a lit dome (the shape before), read as broccoli from the air. The
  mips carry it, so a far crown is its mean, never a shimmer, and the draw reads one texture (no per-pixel crown in the fragment). Snags,
  shrubs and broadleaves keep the mesh's view. The cone is lit across by the sun (`ABOVE.lit`: 0.45 on the far side to 1.35 on the
  sun's, a gradient with its slope). A tile narrower than the spokes' reach holds a smaller crown, never one
  cut straight at its side; the grain's noise reads two lattices turned 37° apart (one read as square blocks on a crown 30 m below).
  Looking straight down, the near meshes' band is 7 × bigger on the screen (`ABOVE.nearUp`): a mesh's crown from above is its boughs'
  star, so the rounded cards hold the view down to a few tens of metres.
  Each crown from above has its own value (× 1.3, ± 15 %: a dark crown among the aerial photo's own) and olive cast (at least 0.6 of the way to olive: the sky's blue on the needles' tops read teal); the near
  meshes take the same grade (`topTone`), and the cards and meshes keep 0.65 of it from the side. Under a low sun (its sine 0.1 to
  0.35, `ABOVE.liftSun`) the needles' sky light is lifted up to 3 × and their sun 1.8 × (`ABOVE.lift`): the stand's own shade takes most
  of a grazing sun, so the shade side reads a dark green, not black, while a lit side stays a warm olive. The whole light lifted 5.4 ×
  made pale sage crowns and lime fans over the aerial photo's dark stand at 20:00 (the pines 1.7 to 2 × the photo's value under them),
  and stems and snags pale poles; the stems keep their own light, and a stand's shadow line takes a bare stem's sun up to a sine of 0.6
  (`TREE_LIGHT.stemSun`; the needles' to 0.2). `nearPines` holds the dusk value and lime share, `forestBoughs` the 19:00 value (0.75 to
  1.05 of the photo's own) and the pale poles. `v2/tests/forest-above.test.mjs`:
  straight down at 100 and 300 m over the bay's densest lidar stand, every tree's drawn axis within 0.13° of the view (it leaned up
  to 30°), and the flat turn never steps (under 0.01 a 0.05° step).
- **The canopy map** (render/canopyMap.js): round the eye, 1,024² texels (512² at L2-L3: features.js `canopyMap`), 1 m a texel up to
  about 275 m over the ground, 2 m to about 550 m, 4 m above (`aglScale`, with a margin each way). Every tree the forest holds is drawn into it
  as its crown's shade straight down and its shadow along the sun (a cone from the crown's base to its top, the stem; softer and
  thinner away from the crown, its edge ragged like a crown's, dappled by the light between the branches), blended by adding (the
  target saturates: overlapping shadows build up into solid shade, never a comb of parallel streaks at a low sun), then packed into a
  buffer the terrain reads (its fragment's 16 sampled textures are taken). A shadow reaches at most 3.5 × its tree's height (a sun 16°
  up); a lower sun's shadows stop growing. Past a texel of footprint the terrain reads it across the pixel, twice as wide along the
  sun. Under a sun below about 20°, or once a pixel spans two map texels, the terrain takes the stand's mean shadow instead
  (`cmapShadow`: the canopy grid's cover read along the sun, its lit share (1 − cover)^(1 + 0.153 · cot(sun) · top)) inside a stand,
  and on open ground only where it is darker: every shadow is as long under a low sun, and the lit gaps between their rows ran
  hundreds of metres along it, a comb. `v2/tests/pages/forestComb.page.mjs` reads the floor's light across and along the sun at 300 and
  800 m, 19:00 (2.26 and 1.90 without it, 1.10 and 0.98 with it; under 1.3). Re-made when the eye moves an eighth of its extent, the sun moves 0.012 m a metre of height or the trees do: the draws over 12
  frames (the graph pass `canopy-map`), the pack into the buffer's other half, then the terrain fades from the old map to the new over
  16 frames (each read in its own window), so a new window, texel or sun never steps the floor's shade. The terrain lights the floor by
  it and dims the sky under a crown. `v2/tests/pages/canopyMap.page.mjs`: a lone pine's shadow tip within 1 m of the sun's point at
  65°, 35° and 18°, of the capped reach at 8°, and two overlapping shadows add; `v2/tests/canopy-map-fade.test.mjs`: the fade.
- **Density under the eye**: the cull keeps by the crown's footprint too (`AIR_THIN`: 6 px or more is never thinned); the fill
  scatters the rules again on a grid twice as fine in 4 × 4 region tiles round the eye (young trees of 5 m and up, a fifth of the
  slots: small crowns read as a field of round dots from the air; none at Sand Harbor),
  shown within 320 m of the eye (past the cards' air reach) (each axis, thinned by their hash over its outer 40 %: a square that stays inside the window, moved
  64 m at a time, so a move adds or drops no tree). The card cap was never reached.
- **The open ground** (render/terrain.js, `AIR_FLOOR.open`): inside the map's window the photo's pale sand and granite between the stands is
  graded to a forest floor: warm duff × 0.5 in patches of 3 to 12 m (noise at 11, 3.4 and 1.1 m; its mean once a pixel spans 6 to 16 m), not
  on cliffs steeper than 0.6 to 1.0, beaches or snow. The pale share of the 100 m frame fell from 12.5 % to 6.7 %.
- **The floor** (render/airFloor.js), inside the map's window: duff, manzanita, boulders and fallen logs under the stand (where the
  canopy grid's cover says the drawn trees stand or the cover calls the ground forest; once a pixel spans several crowns the photo's
  closed stand returns, as off the map; the boulders and the logs lit on the sun's side, each with its shadow); dry meadow, bare patches and a path in the clearings; small pines with their
  shadows along the joints of the sloping granite. Each fades to its mean as a pixel grows past it. In the stand the gaps between the
  crowns hold the understory and the lower crowns (`AIR_FLOOR.under`: a dark conifer green over 0.6 of the floor while a pixel is under
  0.1 m, all of it past 0.6 m), so from 300 m up the stand reads closed, not as crowns on a speckled floor; the duff is not worked out
  where the understory covers it.
- **The far forest**: the air drape (below) over the whole basin; past it the canopy surface's calm tone (above).
- **The air drape** (render/ground.js `loadDrape`, `steerDrape`, `dropDrape`; terrain/photo.js `DRAPE`; render/terrain.js `drapeAt`,
  `DRAPE_LOOK`; tools/ground/build_drape.py → `v2/photo/air/`). From a wing the procedural ground (the crowns, the floor) read as a
  game's; a flight sim drapes the real aerial photo, so the forest seen from height is the photograph. The drape is NAIP 2022 (USDA
  FSA, public domain; fetched with `fetch_naip.py --air`, no key) over the whole basin the glider can reach, a pyramid of five tiers
  (tools/ground/naip_frame.py `AIR_TIERS`): the imagery's own 0.6 m over Emerald Bay and its walls (the Narrows, Fannette, the west
  wall's pines), Lake Tahoe Airport and the hill launches above Stateline and Zephyr Cove; 1 m (from 0.6 m) along the west shore to
  Rubicon and the south shore, South Lake Tahoe and Stateline; 2.5 m (from 1.25 m) round the rest of the shore and its slopes (Tallac,
  Meeks Bay, Homewood, Tahoe City, Kings Beach, Incline, Sand Harbor, Glenbrook, Zephyr Cove); 5 m over the whole basin box; and 20 m,
  the 5 m tier's 4 × 4 mean, the whole basin in 24 tiles. Every tier is one grid of 512 px tiles from the box's north-west corner
  and holds a tile wherever its ground or a finer tier's reaches land, so a fine tile always has a coarser one under it.
  The build works in blocks of 8 × 8 tiles with a 260 m margin: it area-averages the four bands into the world frame and moves
  the photo onto the height map: its waterline lay 5.1 m south-east of the DEM's shore (`--offset`: along the lake's shore the
  waterline is found on each point's normal in the near infrared; one offset and the lake's lower level that summer are fitted to
  the points of the boxes with a shore on every side; `SHIFT` = 3.1 m east, 4.0 m south). It takes the cars out on paving (a texel
  far from its 5 m median where the ground is grey, unvegetated and even over 11 m) and the lake (on Lake Tahoe itself, `lsh.lake`:
  the valleys past the rim lie lower than the lake and are land; the game's DEM under 0.15 m, or the photo's own water under 4 m,
  dark in the near infrared or greener than it, grown by 3 m: the shore's colour, the nearest land's smoothed over 12 m and flat
  past 60 m, so no shore texel is drawn out into a streak; a tile with no ground is not written), takes out the broad slope's
  shading at the capture sun as build_naip.py does (the crowns' own shade stays), and matches the flights. NAIP is a mosaic of
  quarter quads, each of one flight, and it is flown state by state: Nevada's flight meets California's along the state line,
  across the quads (`state_line` finds the line in the mosaic by the step in the blue's share). Where two flights meet, `--flights`
  fetched each one's raster alone over a 1 km band; `seams_of` marks, texel by texel, which of them the mosaic holds there (the
  service mosaics each resolution on its own, so each tier's source resolution has its own marks), so a jog in a seam lands on the
  right side (a line through the band put a jog's corner of Nevada's photo on California's side: a grey block on the north shore).
  Each flight gets a tone curve per channel onto the bay's flight from those bands (`pair_curves`: the same ground as both flew it,
  quantile against quantile, two straight parts; a flight with no band beside the bay's is chained through one that has): Nevada's
  flight is 2 to 4 times as bright as California's over the same forest. A matched texel under twice the reference's dark end
  eases to it. Feathered over 8 m across a seam; what a flight's one curve leaves at a seam is levelled (`level_field`, measured
  at 20 m: each side's land mean and spread within 400 m against all the land's there, an affine change per channel, so each side
  meets the other in tone and in haze, and the far ground keeps its own; a ratio of the means alone left the hazy side's flat crowns
  against the clear side's deep ones, a straight line across the forest above Stateline). The other lakes (Fallen Leaf, Cascade, Marlette: the photo's water on ground the DEM holds flat, over
  2 ha) take one still deep colour, so no flight's glare or seam lies on them.
  It then grades once for all tiers: a white balance a little warmer (toward the game's photo), the chroma × 1.08 (the
  game's air greys it). The tiles keep the photo's own brightness (the dark crowns keep their steps in 8 bits); the shader's gain
  `DRAPE.albedo` (0.55: under the game's noon sun level ground is as bright on screen as the tiles; the bay's land median on the
  game's photo is 0.205, which read dull, dark and cool from the air) makes them albedo. A tier's weight falls to nothing over
  200 m inside its boxes' outline (1.5 km at the basin box's own edge: the far land past it keeps its look) in the tiles' alpha, in
  its own lossless plane, the colour straight (the manifest's `alpha`); the page premultiplies as it decodes (terrain/premultiply.js:
  the worker's 2D canvas holds colour premultiplied in 8 bits, so a tile stored premultiplied came back in coarse steps, divided by
  an alpha under a tenth into white, lime and orange texels along a tier's outline).
  On air mode's entry (a desktop's full set only: a phone never flies, Sail never fetches it) a second photo array is made, 4096²
  texels a layer: the base's two layers copied in and a layer a tier (626 MB with its mips, fixed: `drapeGpuBytes`). A tier's layer is
  a window of 8 × 8 tiles round the eye's aim (2.5 km across at 0.6 m, 4.1 km at 1 m, 10 km at 2.5 m, 20 km at 5 m; the 20 m tier fits
  whole and never moves); a tile's place is its index modulo 8, so the shader's read wraps and the window moves by whole tiles. The
  stream (six fetches in flight, two tiles a frame, their mips baked) takes the 20 m tier first (the whole basin has a photo within its
  few files), then ring by ring from the aim (1,024 texels of each tier's own a ring, the coarser tier first in a ring), so the
  ground under the eye sharpens through every tier before the far ground starts. Each frame `steerDrape` moves the aim ahead of the
  eye by 20 s of the flight's mean velocity (over 20 s, so a thermal's circles average out; at most a quarter of a window) and a
  window follows once the aim is a tile off its middle: the tiles that leave are cleared on the GPU (a blank tile copied
  over, the mips re-baked) and their places go to the ones that enter. A capture primes the windows round its eye. Air mode left
  binds the base again, turns the drape's records off and frees the array a second later.
  In the terrain's fragment (`drapeTier`: the window's box, the wrapped read, the colour over its alpha, the weight falling over
  128 texels at the window's edge; `drapeAt`: the tiers finest first, each over the coarser), where the drape has landed it is the
  albedo after every paint (the towns', the shore's, the air floor's), the detail layers' grain riding on it near the eye. The read
  is anisotropic (the pixel's two steps over the ground as the sampler's gradients, 16 taps at most), so a wing's low, flat look
  keeps the photo's sharpness across the view. Under one texel across a pixel the photo gets its fine structure back
  (render/drapeFine.js: the texel widened against its local mean, and a four-octave grain below the texel whose swing is a share
  of the photo's local luminance, less on ground with no green; the colour stays the photo's; nothing is added past one texel a
  pixel). A face steeper than about 27° is read across its stretch times up to 3 (whole past 48°), so a crown and its shadow,
  drawn out by the vertical projection into a streak down the face, read as the face's mean colour under the same grain, at the photo's own texel; the air floor's terms and the canopy surface are not drawn under it; the
  stand's shade (the canopy grid's, the canopy map's) keeps 0.15 of its darkening under a high sun and 0.8 under a low one, and the
  sky is not dimmed under the crowns (the photo holds its own shade). The build took 0.6 of the slope's shading at the photo's sun
  out of the tiles, so a draped face turned from the sun takes the sun's cosine at the power 0.6 of its ratio to level ground's
  (`DRAPE_RELIGHT.slope`: under the photo's own sun a slope is as bright as it was flown; the whole cosine again darkened a stand on
  a 37° slope by a further fifth), and a face turned to the sun keeps its whole cosine. On a steep face the detail's side
  projections repeat tile after tile, which read from above as a weave over the photo: that grain leaves the drape as a pixel grows
  from 0.2 to 0.35 m (`DRAPE_RELIGHT.weave`). The cards stay only near the eye (the air reach above). Sail draws as before.
- **No pop**: `v2/tests/pages/forestDescent.page.mjs`, a live descent from 800 m to 20 m over the crowns, at 1,280 × 720 on 2 × 2 px
  blocks (at most 0.3 % of the frame at once).
- **The ladder's air steps** (engine/quality.js): `canopyMap` (its texel doubled) and `treeDensity` (the fill and the footprint off).
- **Measuring the parts**: `?layers=` (and `tools/air-budget.mjs --off`) names `canopymap` (the map's rebuilds and the terrain's read),
  `airfloor` (the floor's terms) and `airdensity` (the fill and the footprint's thinning) apart from `forest` (the cards).

 render/bed.js, ground.js, shadow.js, rocks.js; terrain/photo.js, rocks-rules.js)

The owner on the island comparison (v1's cam I at 13:00, 2026-11-13): "the clear water transition part, the clear water
stone part, the island texture get worse a lot." v1 is the reference for the shallows, the bed, the stones and the island
ground; **v2's deep water and exposure stay as they are** (owner, 2026-11-13: "I like the new deep water color, I think it
is more real than v1"), so every M5c term eases to v2's own numbers past the shelf.

**The bed through the water (render/bed.js, in the terrain pass):** v1's clarity bed (`src/waters/clarity.js`), ported to
WGSL on the bed geometry the terrain already draws, with v1's numbers imported from `src/waters/clarity-optics.js` (BED,
CAUSTIC_LINE, IMAGE_SCATTER, DIRECT_SHARE): pale decomposed-granite sand with two sets of small wave ripples on a domain
warp in patches of the wave-washed shallows; rounded granite boulders (6.5 m cells, 0.9–2.6 m, to 7–13 m deep) and
cobbles (1.7 m cells, to 1.5–6 m), one jittered candidate a cell a layer, each lit by the refracted sun on its own normal
with a contact shade and a cast shadow, about one in five lichen-dark, a brown-green film on their tops in the shallows;
two drifting Worley caustic nets on a moving warp, read through a flat surface (per-pixel slope jitters them into speckle),
sharp in 1–4 m and gone by 8 m, with a mean of exactly 1 (`causticMean`: no light added), at 0.2 of their full contrast
(v1's 0.3 under v1's AgX); the sun's direct share (0.75) carries the stones' shading and the caustics, the sky's part the
contact shade. **The refraction wobble:** the detail is read at the bed point the view reaches through a calmed surface
normal (the four FFT slope cascades, sampled where the eye ray crosses the surface, × WOBBLE 0.06) against the flat one,
so the stones sway with the waves as v1's do; the same slopes give the surface's roughness (the mips' second moments),
which blurs the detail away (NEAR_BLUR 0.6 m of footprint + blur) and dims the caustics. The image fades with the path up
to the eye (IMAGE_SCATTER 0.1 /m; a boulder at half the rate); the mean light still comes through (T), so the hue runs
sand → turquoise → navy by depth as before. The terrain's shadow map darkens the sun's share on the bed (the island's lee
on the shelf at a low sun).

**The transition from the shelf to the deep (round 2, owner 2026-11-13: "still below the bar, especially the transition
from deep to clear"):** v1's column is `src/water.js` L1: the view refracted through the rippled surface, the bed's
depth read where that ray lands (one fixed-point step), the path down the refracted sun and up the refracted view,
Beer–Lambert per channel, `E · (A · T + R∞ · (1 − T))` with A the constant sand (BED.mean) at every depth, the depth map
clamped at 60 m, then × WATER_LOOK (shelf (0.62, 1.85, 1.12) → deep (0.5, 2.6, 3.2) over 6–16 m of bed depth) and
× (1 − F). Three things made v2's band switch instead of glow: (1) M2's bed albedo went sand → silt (0.46 → 0.20) over
4–25 m, so the light still coming off a 10–25 m bed was a third of v1's; v1's luminous band over the drop-off is that
transmitted sand light (A · T, blue T ≈ 0.28 at 16 m), lifted by its deep tint; (2) the first round's SHELF tint darkened
the shallows and ended at 20 m, flattening the band further; (3) the bed is geometry, so the depth the optics used was
exact at every pixel, while v1's sways with the waves. Now: the bed's albedo under the column is v1's sand everywhere
(the bake's noise shade kept); the depth the column uses, `depOpt`, is the bed's depth where the view refracted through
the full rippled normal lands, from the bed's own slope (the baked normal) along that shift (one slope tap where the
pixel cannot resolve the bed, the four cascades where it can), clamped at 60 m as v1's; and v1's WATER_LOOK applied
relative to its deep value (TINT_SHELF = shelf / deep, 1 from 16 m down), so the shelf and the drop-off take v1's turn
and **the deep body stays v2's own** (the owner's navy): the blend to v2's deep is WATER_LOOK's own 6–16 m band, with
nothing changed past 16 m, and the surface's Fresnel, glint and foam untouched. One constant is fitted, not ported:
v1's light entering the water is its horizon sky's colour (`E = horizon × 0.9 + sun × 0.08`, blue-white, in v1's HDR
scale under v1's AgX) and v2's is the physical sun + sky irradiance (white; the deep body is calibrated on it), so v1's
ratio under v2's light turned the shelf sand-yellow (cam I's near shore (125, 140, 96) against v1's (15, 102, 98));
`ENTER` (0.032, 0.54, 1.04) is that balance, set on cam I's samples (the hue first, then × 0.8 for the level): the
shelf then reads near v1's (4, 83, 105), the near shore near (15, 102, 98) (the sampled rows are).
The cost of the port is kept inside the budget by reach, not by the model: the bed's detail resolves to 0.4 m of blur
(v1's 0.6; past it the stones are under a pixel at 2560 × 1600), the cobbles only under 0.12 m, the second caustic net
only under 0.25 m (v1's phone path), and the depth's wave sway only where the bed slopes, within 30 m of depth and 2 m
of footprint; `?bed=0` draws the plain column (the A/B).
**Round 3 (owner: "from this view [cam I] you can clearly see the sharp lines in the water").** Two lines, two causes,
found by switching layers: (1) straight lines across the shallows were the detail's own edge: v1 blends the detailed bed
into the plain column by wNear (`mix(legacy, nearCol, wNear)`); the port had gated the branch by wNear but not blended by
it, so the footprint's contour (a straight line on screen) drew where the detail switched off; now blended, and the
second caustic net fades in over 0.18–0.25 m of blur instead of switching. (2) The hard diagonal turquoise/navy edge on
the left is the shelf's lip seen at grazing: the rays past it clear the shelf (−5 m) and meet the bed again 230–450 m
away in the bay's channel at 21–49 m (traced with the CPU twin: `renders/m5c/selcheck3.mjs`), so the line is a true
horizon of the bathymetry, not a data seam (the lidar shelf and the 1998 bathymetry join there in a 2 m step, but the
step is behind the lip). It reads hard in v2 and soft in v1 because of the water past it: at that grazing angle the
surface is mostly reflection and the little bed share is the water's own body; v1's channel there is (18, 99, 126)
(its body × its deep tint (0.5, 2.6, 3.2)), v2's (17, 32, 85) (the owner's navy, under the far shore's dark mirror).
The shelf and the lip now match v1 (shelf v1 (47, 118, 136) / v2 (24, 83, 95); lip (16, 99, 110) / (30, 75, 90)); the
mid water 16–35 m keeps v1's luminous blue in the bed term (TINT_MID (0.9, 1.35, 2.1), eased to 1 over 35–55 m inside
the surface's own 40–60 m hand-over, so the open lake is untouched), which softens the plateaus in the looking-down
view but moves the channel pixel by only 3 levels: at grazing the pixel is the surface's, not the bed's. Softening the
lip further means a brighter mid-deep body or mirror in the surface (render/water.js), which is outside the bed and
would move the deep-water look the owner kept; left as a decision for the owner (the edge transect:
`renders/m5c/transect-camI-edge.png`, the crops: `stack2-camI-edge-crop.jpg`).
**The island slope (owner: "is that real and close to the real island?").** The mauve, mottled slope was the detail's
grain applied per channel (the granite tile's pink veins tinted the photo); v1 rides the layers' grain on the photo as
a luminance ratio only (`detail` in terrain-mesh.js, clamped 0.4–1.8). Ported, with v1's triplanar side projections on
cliffs (slope past 23–32°: the x and z projections replace the top-down tap, weighted by the normal), so a steep face
shows granite grain at its own scale rather than the stretched top-down texels; the dark blotches that remain are the
photo's own crown shadows, which v1 shows too (`stack2-island-slope-crop.jpg`). The photo's colour is v1's file (the 2 m
level is the 1 m file's downsample, checked texel for texel at six island points); the warmer cast against v1 is v2's
lighting (the physical sun on the west face at 13:00, no AgX), not a decode error (the same cubic sRGB decode as the
tiles' encoder's inverse within 0.3 %).
**Round 4 (owner, 2026-11-13: "brighter mid water"; reverted the same day in M5d, below: seen on v2 the owner found the
colour "not real and uncomfortable to the eye", and the navy ruling now covers all water past the shelf).** Water 20–50 m deep near the shelves and drop-offs now takes
v1's luminous blue in both places it is drawn: the bed pass's column (render/bed.js) and the surface's own body
(render/water.js, the one term touched there: `body = … × RINF × mix(1, TINT_MID, smoothstep(8, 26, depth)) × mix(1,
1 / TINT_MID, smoothstep(45, 60, depth))`; its normals, mirror taps, Fresnel and glint are main's). The tint, TINT_MID
(0.9, 4.0, 3.0), is v1's body over v2's at the looking-down pose's mid water (v1 (0, 32–48, 109–133) against v2 before
(8, 17–26, 64–74)); it rises over 8–26 m of bed depth, overlapping the shelf tint's 6–16 m ease (a first cut that
started at 12 m left a dark trough between the two), holds to 45 m and eases to 1 by 60 m, where the terrain stops
drawing and the body stands alone. **Where the hand-over lands:** 45–60 m of depth, inside the surface's own 40–60 m
bed → body blend, so the two curves meet without a seam; past 60 m nothing changed: the open-lake frames (cam L and cam
M, before against after) are identical pixel for pixel over the near and mid water (rows 60–100 % of the frame: 0 px
differ; the differing band at 45–60 % is the far shore's land and shallows). At cam I the channel past the lip reads
(17, 42, 114) against v1's (18, 99, 126) and v2 before's (17, 32, 85) (the looking-down mid water (3, 35, 138) against
v1's (0, 32, 109)): the blue is v1's; the green that remains short is
the mirror, not the body (v1's channel reflects its pale horizon sky, v2's the far shore's dark forest at that grazing
angle), and a body tint that closed it (green × 20) turned the looking-down mid water cyan (4, 112, 158 against v1's
0, 32, 109), so the body follows v1 from above and the lip at cam I is left as soft as the body can make it.
The transects (`renders/m5c/transect-camI.png`, `transect-down.png`: RGB along a line from the sand to the deep, v1 thick,
v2 after thin, v2 before dotted, the sampled colours as three swatch rows) show v1's blue hump over the drop-off, v2
after following it, and v2 before dropping to the navy in a step. **The hard edge** was never the 1998 bathymetry:
Fannette's shelf really drops from −6 to −58 m in 40 m (`terrain.field.height` along cam I's line), and v1's 4 m depth
map draws the same cliff; the edge was the column's light, above. (Later the same day, § The lake bed's straight edges: the drop is the survey's and stays; its two
creases, 5 m and 40 m off the shore, were the build's ramp, now rounded; and the hard line a low eye saw was v2 drawing the
bed along the straight ray, now refracted.)

**The ground photo (terrain/photo.js, render/ground.js, tools/v2-photo-tiles.mjs):** v1's NAIP albedo (de-lit and graded by
v1's build, public domain) as 256² WebP tiles: the full set is the bay at 2 m (2816 × 1792 px: 77 tiles, 2.18 MB) and the
region at 32 m (1280 × 1920: 40 tiles, 1.42 MB), **3.60 MB in all**; the phone set the bay at 4 m (24 tiles, 0.71 MB) and
the region at 64 m (12, 0.41 MB), 1.13 MB. Chrome cuts and encodes them (quality 0.84, no new dependency); the manifest
holds every tile's bytes (the photo test demands them). **Never in the first load:** a live page starts the stream after
the first frame, the bay's tiles nearest the eye first, then the region's nearest first (`streamOrder`; six fetches in
flight; a worker decodes; the frame uploads ≤ 1 MB, four tiles, after the terrain's and the forest's slices); a capture
primes every tile before its first frame. On the GPU one rgba8 array texture with a full mip chain (the bay on layer 0,
the region on layer 1; 2816 × 1920 × 2: 29 MB with mips; the phone set 7 MB); each tile lands with `writeTexture` and
re-bakes its mips over its own 256-aligned footprint (an aligned box filter never reads across a tile, so an unlanded
neighbour cannot darken it; the top mips that mix tiles re-bake as each lands). An unlanded texel is 0: the shader reads
the alpha as the landed flag (v1's class alpha is ≥ 64 everywhere) and as v1's class index on the bay level (forest,
brush, bare: `naipClass`), which steers the detail layers. The photo is the albedo above the water's edge where it has
landed, the finer level over the coarser (a 200 m soft edge), at the pixel's footprint's mip, never on snow; the class
albedo stays under it and past the region's box (the far ring). Under the forest's cards the floor swap (M5b) now uses
the photo's forest class where it has landed.

**The detail set (render/ground.js, DETAIL_READ in terrain.js):** v1's two strips as they are (`terrain/ground/albedo.webp`
512² × 6 sRGB, `pack.webp` 256² × 6: the normal in R, G and the height in B; ambientCG CC0, 0.47 MB, fetched after the
first frame, the pack drawn at 2×) in one 512² × 12 array texture with mips; the terrain's draw turns the grain on only once
both strips and their mips are in. v1's layer rules cut to what the pixel knows: cliffs (slope past ≈ 20°) and the photo's
bare rock → granite slabs (a 90 m noise picks slabs over decomposed granite); gentle bare ground and brush → decomposed
granite; the forest's share → needle duff; low gentle ground at the water → sand; brush on gentle ground → grass; the
season's snow. The two heaviest layers blend by height (Mishkinis); each is anti-tiled with two taps on a 3-tile cell noise
(Quilez); the grain rides on the photo's colour as the albedo over the layer's mean (its last mip: no manifest), so the
photo keeps its tone and the ground gains its grit within 350–700 m; the pack's normal bends the baked normal within
150–350 m. Not ported from v1: the triplanar cliffs, the 27 m macro tap, the canopy raster's duff.

**The boulders (terrain/rocks-rules.js, render/rocks.js):** v1's shore boulders (`src/landmarks.js`: a jittered grid over
the bay kept on the shore band, never on a beach, about half the band, 0.25–1.25 m, sunk 0.35 r) and the rules' rocks on
the slopes (`src/trees-scatter.js`: granite among the brush on steeper open ground), as one GPU scatter over the bay's 2 m
grid box (one candidate per 8 m cell: 315 k cells, from the same heights and cover the terrain bakes, re-run at every
grid swap; the placed rocks packed into one list, ≈ 6.5 k). Without v1's shore-distance grid the band is by height and
slope: −1.5 to +3 m, above 0.8 m only where the ground climbs (the bay's flat head is not shore rock), no beach, 55 % of
the band, 0.3–1.2 m; the slope rocks on 20–50° ground under 60 % forest, not snow, 8 %, 0.5–1.6 m. A rock's centre sits
(0.35 + 0.4 · slope) r under the ground, so a rock on a steep face never floats downhill (the test holds the ground above
the rock's bottom under its centre and its footprint, on the real grids). Per frame a cull (the frustum, 2.5 km, ≥ 0.7 px)
appends the visible into one `drawIndexedIndirect` of v1's lumped icosahedron (42 vertices, 80 faces, squashed 1.15 ×
0.7 × 1), lit as the terrain (the M1 sun through the transmittance LUT, the sky, the terrain shadow, the aerial
perspective, the clouds), v1's two granite tones by a noise lifted to the clarity bed's weathered granite, wet and dark in
the wash; below the waterline the rock is seen through the water column with the bed's own K, R∞ and up-share (no seam at
the surface). The rocks receive the shadow and do not cast: a 1 m rock in a 2.4 m texel map shadowed itself.

**The terrain's sun shadow (render/shadow.js, shadow-read.js):** one 2048² `depth32float` map from the sun over ±2.5 km
round a point 700 m before the eye (2.4 m texels), 7 km deep along the sun, snapped to texels in the light's frame; the
terrain's own CDLOD patches drawn by a second selection against the light's box (so a ridge outside the view still casts
into it; the camera's LOD and morph, so the geometry is the drawn one); a 4-tap PCF read with a slope-scaled bias (3 m
at the vertical, more on a glancing face) in the terrain (land and bed), the forest cards (the card's centre) and the
boulders. Drawn on the first frame, then every 4th live frame or when the sun turned 0.1°, the box's centre moved 400 m
or a grid swapped; the record the readers use is written only with the map, so the two always agree. `?tshadow=0` leaves
the map empty (the A/B), `=2` draws it every frame (the budget's measure). Not read by the water's mirror of the land yet
(the reflected walls stay sunlit at dusk).

**Determinism:** the scatter and the cull append with atomics (the forest's fixed order was not needed: the boulders are
opaque and depth-tested, so their order never changes a pixel); the bed's detail and the tiles' content are hashes and
files; `goldens:v2 -- --twice` 0 px (below).

**The Emerald Bay photos (2026-11-18; awaiting the owner's eyes).** The bed's look moved from v1's to the
owner's photos of the bay: `PHOTO_LOOK` in `render/bed.js` greens the shelf tint (× 1.12 on green), holds it to 9 m
(the ease to v2's navy now 9–16 m, was WATER_LOOK's 6–16 m) and makes the boulders mossy green-teal granite
(`SILT` and the navy past 16 m unchanged). `BIG` is the desktop's big-boulder bed (`src/core/features.js` bedBoulders: a
desktop and a tablet at L0–L1 'full', a phone and L2–L3 'lite'; `?boulders=`): two packed layers on the rocky
(sloping) shallows, drawn to a 1.1 m footprint (the sand's small detail still ends at NEAR_BLUR), compiled into the
terrain's draw (`bedWgsl({ big })`, no new pipeline or texture). Both paths carry the boulders' mean tone past their
detail (`bedMeanAlbedo`, its JS twin `bedMean`), so the rocky shallows keep a darker green band from afar.

### Budgets (M5c, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, 60 frames, per-pass medians; "before" is main at f8426e3 served beside it, the same poses)
Run noise on the totals ≈ ±0.3 ms. The shadow map is drawn on the first frame and every 4th after (its pass reads 0.08 ms
in these captures; 0.46–0.52 ms on the frames that draw it, `?tshadow=2`); a live page pays ≈ 0.12 ms a frame for it.

| View | Size | GPU before → after | M5c's cost | v1 at the same pose | notes |
|---|---|---|---|---|---|
| v1's cam I 13:00 (the island, the shelf) | 2560 × 1600 | 4.07 → 5.41 ms (paired, round 4 on main 35b4b692; the GPU shared with another helper all afternoon) | **+1.35 ms** | 32.7 ms | the shelf's detail and caustics over a third of the frame, 396 boulders |
| Sail start 13:00 (follow camera) | 2560 × 1600 | 7.30 → 8.91–9.00 ms (two paired runs, round 4, shared GPU; 6.35 → 7.62–7.75, +1.2–1.4, on the quiet machine in round 2) | **+1.6–1.7 ms** | 52.2 ms | the whole bay's bed under the surface: the slope read is gated to where the bed resolves (2.2 ms without the gate); round 2's column port first read +1.8, then the reach trims above |
| v1's cam A 13:00 | 2560 × 1600 | 6.61 → 7.01 ms (paired, round 4) | +0.4 ms | 38.8 ms | 766 boulders |
| Sail start 18:45 (the shadows) | 2560 × 1600 | 7.41–7.47 → 9.22–9.45 ms (two paired runs, round 4) | +1.8–2.0 ms | 18.2 ms at 1280 × 720 | the north shore and the island's lee in the map's shadow |
| phone set, 16:00 with the hands | 390 × 844 | 2.25 → 2.61 ms (paired, round 4) | **+0.36 ms** | | the phone tile set (1.1 MB), 117 boulders |

Targets: ≤ +1.5 ms at 2560 × 1600 in cam I and the Sail start (met, the Sail start at the limit), ≤ +0.6 ms at 390 × 844
(met). Pipelines: +9 (45 in a capture, 50 on a live Sail page with M4's cockpit), 0 after the first frame. Bytes: the first
load unchanged (1,396,762 B of grids + the manifests ≈ 1.40 MB; no tile, strip or rock data in it); after the first frame
the full photo set 3.60 MB (117 tiles) + the detail strips 0.47 MB, the phone set 1.13 MB + 0.47 MB; the boulders are
scattered on the GPU (0 bytes). The build: `dist-v2/assets/index-*.js` 474.8 kB (175.9 kB gzip, with M4's UI; M5c's part
is WGSL text) + the Sail chunk 285.5 kB (98.3 kB gzip), the ground worker 0.6 kB; `dist-v2/photo/` 5.0 MB on disk (both
sets, streamed per set), `dist-v2/terrain/ground/` 0.47 MB; 23 MB in all with the grids. No frame over 33 ms while the tiles stream (the frame uploads ≤ 1 MB: four tiles and
their mip bakes). CPU: the shadow's second selection ≤ 0.1 ms on its draw frames; the boulders' and the photo's per-frame
work is one small uniform write each. v1's frame at these poses is 32–52 ms at 2560 × 1600 (its full page).

### The granite blocks of Fannette's shelf (render/shelfBlocks.js)

Inside one zone (a disc of 165 m over Fannette Island and its shallow shelf; its edge runs through water too deep for stones)
the bed's stones are jointed granite blocks, not domes. Outside the zone every number is as before.

- **Shape.** A block is the unit ball cut by eleven planes: four near-upright sides at the block's own turn, a tilted flat top,
  four corner breaks, two breaks across the top. Each stone draws its planes from an 8-bit seed (the stretch and the tone the 3D
  record already packs), so the painted stone (`shelfBlock`, read from above: outline, flat top, bevels, its own cast shadow) and
  its 3D twin (the vertex cut `bkCut`) are the same block. The cut never passes the ball, so a 3D stone's top keeps the keel
  clearance. The fragment takes the normal of the plane the pixel lies nearest (`blockFace`): straight, slightly worn edges
  whatever the mesh's resolution.
- **Placing.** The same four painted layers and the waterline layer. A stone keeps its cell with the share `shelfKeep` gives
  (a two-scale value noise: clusters with open sand between), shrunk by its own share (0.35 to 1), nearly always kept in the
  wash (under 0.8 m of water). No stacking in the zone (a block's top is flat and lower than a dome's). Round the island the
  waterline layer seeds almost every cell (`BED3D.emerge.isleFloor`), its stones stand from 0.85 m under the water to 0.5 m up
  the shore (`isleH`), each with its own height (`SHELF.tall`). The shore band's rounded lumps are not drawn in the zone.
- **Granite.** Each block grey, white or buff, with joints (a dark line, a shade apart on its two sides), a mottle and three
  octaves of grain that fade where a pixel no longer resolves them. Over the water the rock darkens softly toward the wash
  (wet, olive-grey at the surface). Under it a tan periphyton film lies on the faces that look up, thinning with depth.
- **Tests:** `v2/tests/shelf-blocks.test.mjs` (the zone on the real heights, the planes, the cut inside the ball, the shared text).

## The lake bed's straight edges (fix(terrain) + fix(v2), 2026-11-13: tools/terrain/build_tahoe.py, render/bed.js, terrain.js)

The owner, 2026-11-13: "For the underwater part, is the terrain the same for v1 vs v2? I feel the lake bed is not real.
From the shore I can see some sharp lines where it suddenly goes deep, like a straight-line edge."

**Same data: yes.** v1 and v2 read the same grids (`terrain/*.lsh`), the same sampler (v2's `terrainHeight` is v1's
`heightAt`, held to it at 4,000+ points by `terrain-data.test.mjs`, 1.4 mm on the GPU), the same frame. The lines were two
things: a v2 optics fault (most of what a player sees) and three survey artefacts in the shared bed (both engines).

**The edges, found on the bed (top-down depth map of the bay from the grids, a Hough search for straight creases in water
under 30 m: `renders/bedseams/edges.py`, the marked map `renders/bedseams/depth-marked.png`):**

| Edge | Class | Length (m of detected segments) | Before → after | What was done |
|---|---|---|---|---|
| v2's lip horizon: the straight eye ray runs on under the surface past a shelf's lip and draws the deep floor hundreds of metres on, a hard navy line along every lip in view (Fannette's shelves, the north shore, the start) | (d) optics, v2 only | every lip in view (screen lines 300–900 px long at 1280 × 720) | hard line → v1's soft turn | the column's depth and the detail are read where the refracted ray lands (below) |
| The 1998 survey's coverage edge 40–60 m off the north shore and north-west of Fannette: the gap filled with the edge's depth held flat, then the shelf ramp met it in a step | (b) survey | 3,107 → 0 | steps of 4.7 m between 2 m neighbours → 1.24 m | the edge's depths carried smoothly across the gap (Laplace) under the 1:6 shelf, the join feathered |
| Voronoi fans on the bay mouth's sill (the survey missed it: each gap cell took its nearest surveyed depth) | (b) survey | 468 → 0 | bends, 99th percentile 0.375 → 0.175 m per 2 m | the same smooth carry, a 4 m smoothing over the gap |
| The shore ramp's two creases, 5 m and 40 m off every shore (a straight mix of the 1:6 shelf into the survey): each lip an offset copy of the shoreline | (b) survey + shore merge | 1,897 → 1,419 | what is left: rounded bends at 20–30 m of depth, under the navy | the ramp's ends rounded (C1), its outer end wandering 48–64 m along the shore, never steeper than before |
| Fannette's flanks (from the shelf to the 55 m floor in about 40 m), the bay's south-east wall, the survey's own slopes | (a) real | 2,760 → 2,539 | kept; steepest slope 2.0 → 1.9 | none (the island's steepest part stays the first build's) |
| Nested grids: island 1 m / bay 2 m at the island box (±191.5 m) | (c) | 0 | ≤ 0.10 m across the box edge, both builds | none needed |
| Nested grids: bay 2 m / basin 10 m at the bay box's north edge (z = −1,791 m, the lake shore 500 m north of the mouth) | (c) | (outside the bay) | 2.88 → 2.49 m, inside the 24 m blend | none (outside the playable shallows) |
| CDLOD level seams, the 60 m clamp, the shelf tint's 6–16 m band, the depth sway | (c)/(d) | none found | smooth by construction (the LOD test proves the morph) | none |

**The v2 fix (render/bed.js `bedRadiance`, render/terrain.js `bedHeightAt`):** the terrain pass rasterises the bed along
the straight eye ray, but the water bends that ray down (49° from the vertical at grazing). From a low eye the straight ray
crossed a 1–4 m shelf and met the bed far beyond its lip, so the pixel took the deep floor's colour: a hard navy line
exactly where the lip is, straight where the lip is straight. v1 reads the bed where the refracted ray lands (src/water.js
dBed). Now so does v2: the depth under the surface crossing, then at the refracted landing (one fixed-point step, two
height reads of the bay level, the one height slot the fragment stage reads: one more sampled texture there, 14 of 16;
ultra M2: a storage buffer now, § The caustics on the bed);
the detail and the caustics are read at that landing, and the pixel's footprint is taken along the refracted path (the
detail fades with the distance to the bed the eye sees, not along the lip the straight ray passes). Outside the bay level
(the open lake) it keeps the drawn point. The deep body, the reflections and the shelf tint are untouched: the navy past
the shelf stays, no mid water is brighter, the reflections are the surface's own.

**The shared data fix (tools/terrain/build_tahoe.py `seamless_bed`; `--legacy-bed` rebuilds the first build's bed):** the
same sources and the same 1:6 shelf, joined smoothly. In a coverage gap the survey's edge depths are carried across by the
harmonic surface (Laplace's equation, solved exactly on each level's grid, level into the shore) in place of the nearest
one, never deeper than the shelf (a soft maximum), smoothed by 4 m; the join of the survey and a gap is feathered (a 6 m
Gaussian eased out over 24 m); the shore ramp's two ends are rounded and its outer end wanders 48–64 m along the shore, so
it is never steeper than before. The wash (under 8 m off the shore, eased in by 16 m) keeps the first build's bed: the
beaches, rocks and shoals the grounding, the sounder and the assist were tuned on. Only in a box round Emerald Bay (x
−1,400 to 2,700 m, z −2,100 to 1,000 m), eased out over 400 m: the rest of the lake is the first build's to the bit (the
harbour's piers and moorings were laid out on it). Only water cells change (land, the shore-distance and the cover grids
are byte-identical); a rebuild with the old rules reproduces the committed grids byte for byte. The phone set is re-made
by `tools/terrain/phone_terrain.mjs`, the towns' piers on their pilings by `tools/v2-towns-pack.mjs`.
`v2/tests/bed-seams.test.mjs` holds it: across 67 transects of the old seams no step over 1.6 m between neighbours 2 m
apart (the first build: 4.7 m), the sill's bends under 0.2 m at the 99th percentile (0.375), and Fannette's east flank still
falling from the shelf to the floor within 50 m.

**What else moved with the bed:** v1's wind reads the bed's gradient in its valley analysis (src/sim/wind.js
valleyPoint), so the wind over the bay changes slightly with any bed change, and with it Cruise's voyages: the pinned
fixtures were re-recorded on this branch (`tests/fixtures/wind-modifiers.json`, the terrain case only; `sim-cruise.json`;
`sim-snapshots.json`, Cruise only; the other modes are unchanged to the bit), and the chart card's map
(`brand/chart-bay.svg`) re-drawn. One moved Cruise voyage sent the island camera's glide through a pine's crown between
two 10 m path samples (a latent sampling gap): `src/modes/chill/cameras.js` now samples flights every 4 m.

**Cost** (`tools/v2-perf.mjs`, main against this branch, interleaved, 4 rounds, the GPU shared with other helpers):
the scene pass +0.3–0.6 ms at 2560 × 1600 (the Sail start, cam I; two height reads per bed pixel, the detail where the
refracted bed resolves it), +0.03 ms on the 390 × 844 phone frame. Pipelines and bytes unchanged.

**Open (slow lane):** `tests/slow/ground.slow.mjs` fails 2 cases of the assist at one beach on the north-west shore
(−158, −316), the old survey seam's corner: at −35° 6 kn wind ahead and −70° 8 kn the boat touches. The beach is the same
one main picks; its approach is now 0.6 m shallower 24 m out (5.0 against 5.6 m), where the seam's step was smoothed. A
standalone re-run of the same 45 approaches with the target's normal rounded to two decimals passes all on both grids, so
these are marginal runs of the assist on a gentle shoal. The fast suite's grounding, sounder and assist tests pass. Left
for the integrator: accept, or tune the assist's lookahead on gentle shoals (outside this item's files).

The proof: `renders/bedseams/final/stack-*.jpg` (v1 | v2 before | v2 after, 960 wide: Fannette south-west, north and east,
the start west and north-east, the edges marked), `renders/bedseams/depth-marked.png`.

## The island and the shore, round 5 (M5d, 2026-11-13: render/water.js, terrain.js, forest.js, bed.js)

**The owner's ruling first (2026-11-13, on round 4's "brighter mid water", seen on v2: "it is now close to v1 version,
but I do not like that color, it is not real and uncomfortable to the eye").** Most of Emerald Bay is under 60 m deep,
so round 4's TINT_MID had turned the whole bay toward v1's bright blue, not only the shelf edge. **The navy ruling now
covers all water deeper than the shelf (past about 16 m, where the shelf tint ends), in the bay as in the open lake**
. TINT_MID is removed from the bed pass's column and the surface's body, and the plain
column's bed albedo goes back to M2's silt past the shelf (`bed.js` SILT: v1's sand to 12 m, silt by 25 m; round 2's
constant sand had lifted a 20–40 m bed's transmitted light into that blue). Proof against 35b4b692 (the last sha before
round 4; both captures 1280 × 720, sRGB means over 13 × 13 px): the Sail start's mid water 26,33,79 against 22,30,77,
near 3,13,70 against 3,13,69, left 19,28,74 against 17,27,74; cam M mid 70,81,110 against 76,85,113, near 46,55,90
against 49,56,90; cam B mid 77,91,117 against 85,97,121; cam I past the lip 42,58,101 against 36,52,97 (round 4 had it
at 36,65,140). The shelf keeps round 2's approved look (cam I shelf 40,108,116, the near shore 18,105,102: both as main).
The cam I edge may now be softened only through the surface's reflection and the shelf's own 0–16 m band.

**1. The shelf edge at cam I: what the mirror holds there, measured.** A temporary debug switch (gone again) wrote the
water shader's terms as pictures: the mirror alone, the land's share in it, the sky alone, the Fresnel, √σ², n·v
(read back through the inverse of the tonemap, with a constant 0.1 frame as the calibration). At the water past the
lip (40–70 m off, a 9–15° depression, n·v 0.16–0.27, rms slope 0.06–0.09) **the mirror is the sky, not the far shore:
the land's share is 0** there in v2 as in v1 (the far shore at that azimuth is low; v1's trace finds sky and keeps its
probe), and the Fresnel is v1's own rule to three decimals (0.17–0.29). So the edge was never the mirror's land, and
the mirror of v2's deeper, physical sky at 10–15° over the navy body is what the owner now asks for. What the round
changed in the reflection, as a port of v1's softness: (a) **the horizon lift only within the horizon band:** the
sparkle fix lifted every reflected ray by 1.5√σ² (≈ 8° at the lip), which pushed rays that a true mirror sends into the
bay's walls up into the sky; now the lift fades to nothing by 3√σ² of elevation, so the land stands in the mirror where
v1's trace shows it; (b) **the mirrored land's haze is v1's:** the march's hit colour takes v2's own air over the
mirrored path (the medium's extinction at the lake's altitude, the horizon sky as the in-scattered light, the same
medium as the terrain's aerial perspective) and then v1's `hazeM` 9 km (`water-aa.js` MIRROR_HAZE_M, tested: 2 km
20 % sky, 10 km 67 %, 30 km 96 %), in place of M2's ad-hoc 30 km mix, so a far shore mirrors broad, soft and pale and
the ridge line in the water is never darker than the land above it. The body and the shelf band are unchanged by this
item. The flicker metric after (below) is at or under M5c's.

**2. The island slope.** v1's slope reads as pale, cool lichen-grey granite with 1–2 m knobs; v2's read browner and
smooth. Two causes, measured on the same photo texels: (a) **v1's granite relief was never ported:** `terrain-mesh.js`
normalNode bends the rock's normal within 500 m by the gradient of a 3-D noise (flatter along y: the joints of sheeted
granite), which is the knobbly, jointed look; now in the terrain fragment on the rock share (cliffs and the photo's bare
class), `RELIEF` 150–500 m, gain 0.2 (v1's 0.32 on a Perlin gradient; the value noise's gradient runs steeper); a branch,
so forest and far ground pay nothing. (b) **The tone map:** over the rock pixels of cam I's slope crop (43 k px) v1's
mean is (100, 101, 89) sRGB at saturation 0.34, v2's was (88, 84, 68) at 0.51: the same NAIP texels, darker, redder and
more saturated under v2's physical sun and ACES fit than under v1's AgX. As the sail cloth's `CLOTH_AMB`, this is a
local material match, not a grade: `ROCK_LOOK` (1.35, 1.56, 1.76) lifts the photo's bare rock toward v1's samples
(fitted twice: the first ratio, then re-measured with the relief in: 98,98,88 at 0.33), on the rock share only, never
the forest floor, the beaches or the snow, and only on a granite face past 31-42 deg (`ROCK_LIFT_FACE`) or, 300-500 m over the
lake and higher, on a face past 14-27 deg (`ROCK_LIFT_HIGH`: the west shore's peaks, whose bare slabs the face rule alone left
20 levels darker than v1's, terrainShadow's sunlit granite): on gentler, lower ground the photo's bare texels are soil, dry brush
and talus, and lifted they read from a wing as blue-white patches of old snow (forestAbove holds both). After: the slope's rock mean (98, 98, 88) at saturation 0.33 against v1's
(100, 101, 89) at 0.34 (`renders/m5d/crop-slope-r2.jpg`). Still v1's and not ours: the lidar brush's olive mat on the
island's gentler ground and the crown shadows the photo carries read greener in v1; a mauve shoulder at the knob's left
is the photo's own veins.

**3. The shrubs.** v2's manzanita was a smooth dome at half v1's leaf colour (0.050, 0.068, 0.030 against species.js
0.105, 0.138, 0.066), lit flat. Ported from v1's `tree-gen.js` shape 'shrub' and `textures.js` leafCard: the mound is a
flattened ellipsoid with 7 branch clumps round it and a flat skirt at the ground (its rim dips under the ground, so no
flat edge shows on a slope), smooth-joined, the surface ragged at three leaf-clump scales so the sun rakes it and the
hollows show the dark inside; v1's leaf rule for the colour (grey-olive, value 0.55–1.3 per clump, a dusty grey that
lifts red and blue), the shade from the field itself (an SDF occlusion at two radii, and dark at the skirt: v1 bakes its
mound dark at the root so it sits in its own shade), more of its own normal than a tree's (the clumps shade one by one);
the shrub's card is sunk 0.08 m, not a trunk's 0.25 m, so the skirt lies on the ground; the size variety is the lidar's
(heights 0.7–1.6 m, radii 0.7–1.9 m over the pack). The leaf albedo is set at the level v1's shaded cards read on screen
(0.046, 0.064, 0.028: cam I's v1 shrubs 46,56,34; v1's full value read 96,113,85 under v2's light). All of it is in the
one-off bake (then `CARD_BAKE_WGSL`; since T5 the shrub is 110 leaf sheets on red stems, § The forest): the per-frame cost, the card count and the LOD are M5b's. Still v1's: the ragged
leaf-card silhouette (ours is a smooth-edged mound at the frame's resolution).

**4. The boat's shadow on the bed:** not done. The terrain's fragment already samples 16 textures (the limit; ultra M2's freed slot went to the caustics), so the
boat's 2048² shadow map cannot join it; drawing the hull into the terrain's own shadow map (2.4 m texels, every 4th
frame) would give a blocky blob that jumps at 15 Hz. The honest road is a second, small map round the boat read in the
bed pass in place of one of the detail strips' bindings, which is a later item.

### Flicker and budgets (M5d, measured 2026-11-13 on the M5 Pro Mac, headless Chrome; the GPU was shared with other helpers' jobs that afternoon, so the pairs are back to back and the totals carry noise)
**The flicker metric** (`tools/v2-flicker.mjs`, the M5c pose and settings; "main" is 79839dc0 measured the same hour from a
copy of it, since M5c's table was taken before rounds 2–4 moved the water band):

| Pose | v1 tstd / jump | main (79839dc0) | M5d after | the same without the horizon-band lift |
|---|---|---|---|---|
| 13:00, 1280 × 720 | 7.9 / 2.25 % | 7.59 / 2.14 % | **7.87 / 1.87 %** | 9.00 / 2.78 % |
| 18:45, 1280 × 720 | 17.4 / 4.00 % | 16.41 / 3.89 % | **16.62 / 3.38 %** | 17.17 / 3.72 % |
| 13:00, 390 × 844 | 9.0 / 3.34 % | (M5c: 10.3 / 3.15 %) | **8.59 / 2.22 %** | – |
| 18:45, 390 × 844 | 8.0 / 1.50 % | (M5c: 14.5 / 5.11 %) | **13.88 / 4.09 %** | – |

The share of > 20-level jumps falls at every pose; the mean temporal std is within 0.3 of main's at 1280 × 720 (the
hazed, paler mirror of the far shore moves with the waves a little more than the dark one did) and well under M5c's
on the phone frame. The lift change is kept on these numbers.

**The budgets** (paired captures, before = main 79839dc0 served beside this branch, after = this branch, back to back,
two rounds; frame-total medians over 60 frames; `?maxpx=5e6` at 2560 × 1600; the totals are ≈ 3 ms over the README's
earlier figures because the GPU was shared that hour, the pairs are what count):

| View | Size | run 1 before → after | run 2 before → after | M5d's cost |
|---|---|---|---|---|
| Sail start 13:00 (follow camera) | 2560 × 1600 | 12.21 → 12.04 (−0.17) | 12.84 → 11.43 (−1.41) | **≤ 0: cost-neutral or better** (the mid tint's two smoothsteps and its 1/tint gone from the bed and the body; the relief is a branch the bay's bed and far ground never take) |
| v1's cam I 13:00 | 2560 × 1600 | 6.97 → 6.74 (−0.23) | 6.77 → 7.02 (+0.25) | 0 ± 0.25 (the relief's 8 noise reads on the island's rock within 500 m) |
| v1's cam A 13:00 | 2560 × 1600 | 8.18 → 8.93 (+0.75) | 8.97 → 8.11 (−0.86) | noise (the two runs disagree in sign) |
| Sail start 18:45 | 2560 × 1600 | 10.61 → 10.73 (+0.11) | 10.46 → 10.26 (−0.20) | 0 ± 0.2 |
| phone set 16:00 with the hands | 390 × 844 | 2.54 → 2.56 (+0.02) | 2.56 → 2.51 (−0.05) | **≤ +0.05** (the +0.2 ms limit) |

Pipelines: none added (the relief and the rock look are in the terrain draw, the shrub in the card bake, the haze in the
mirror march); 0 after the first frame. Bytes: none (no asset; the shrub is baked). The build: `index-*.js` 489.1 kB
(181.4 kB gzip, +5.5 kB: the relief's noise and the comments in the WGSL), the Sail chunk unchanged, the scrub clean.
Gates: v1 `node --test tests/` 1580/1580, v1 goldens 16/16 (nothing blessed); `npm run test:v2` 168/168 (+3 suites'
worth: the mirror haze, the silt ease, the ground look and the shrub shape); the 15 v2 goldens re-blessed on the
branch for the owner (every frame has water or the island in it), `--twice` 0 px on every frame.

## The towns (10a, trimmed by the owner 2026-11-13: render/towns.js, towns/format.js, towns/wgsl.js)

**Scope (owner, 2026-11-13: "trim towns and add the pier"):** what Sail sees from Emerald Bay and its mouth. The piers and
breakwaters near the shore as simple meshes in v1's places (the priority); Hwy 89's cut on the bay's walls and the ski runs
on the far slopes as colour in the terrain's shading, the forest kept off them. **The towns' buildings wait for Sail to
reach the open lake**; the night lights (§ The night) already show the towns.

**Data (`tools/v2-towns-pack.mjs` → `v2/assets/towns/`, 193.5 kB + 150.6 kB gzip, streamed after the first frame):** v1's
own layouts on v1's terrain (`makeTerrain`: the heights v2 draws). Inside the shoreline module's region (the bay and its
mouth to 6 km east) v1 draws its OSM piers through `src/shoreline.js`: a 0.3 m deck at 1.4 m on pilings every 3 m both
sides, from the bed to the deck; outside it the towns' deck segments (`src/towns.js` dMat: piers, marina outlines,
breakwaters). v1's hashed boathouses (on about 40 % of those piers) and its disused light tower on the bay's north point are
not packed: no source shows either (the real light is Rubicon Point's, `render/lighthouse.js`). Emerald Bay's own 15 piers
(`towns/format.js isEmeraldPier`: west of x 2,500) are the emerald place's (`render/places.js`, `tools/v2-places-bake.mjs
emeraldPlan`: planks on stringers on capped bents of log piles; the Boat Camp's loading pier with its bull rails,
Vikingsholm's old pier worn, the private piers from Eagle Point south with their cleats and ladders). The pack writes two
meshes (v1's box and its 6-sided piling) and 2,274 instances (a 3 × 4 affine and an sRGB tint each, sorted by 1 km chunk). The marks: v1's `L.fine` (2.5 m over the bay's walls: the asphalt and the cut's scar) and the
coarse mask's ski channel (25 m: the runs and the lift lines), each cropped to its marked cells, with their 2 × 2 mean
pyramids: 9.51 MB, one storage buffer on the GPU.

**The shore's draw (`render/towns.js`):** one pipeline (`towns-shore`), the two meshes in one vertex buffer, the instances
as a second (per-instance) buffer. Per frame the CPU picks each mesh's chunks in its range and the frustum and merges
neighbours (desktop: decks 16 km, pilings 1.5 km; the phone about half): 2–5 draws from the bay, a few hundred instances. Lit as the boulders: the sun through the transmittance LUT
at the point's height, the terrain's shadow, the sky's hemisphere, the night's land light, the aerial perspective, the
clouds in front; under the waterline through the water column with the bed's numbers (the pilings and the breakwaters'
toes go down into the clear water). **The material (#41b, 2026-11-14):** v1's `MeshStandardMaterial` under v1's light,
with v1's roughness per instance (the pack's material byte, `towns/format.js matByte`: decks 0.9, pilings 0.85, the towns'
decks and breakwaters 0.75 with metalness 0.1): the sun (diffuse and its GGX lobe), the sky's image-based diffuse (five sky-LUT taps round
the normal, v1's environment map) plus the atmosphere light's sky irradiance ((1 + n·up) / 2 of the level ground's, v1's
`AtmosphereLight`), and the sky's reflection through three's split sum (`DFGApprox`). `LOOK` scales them to v1's as
measured by switching v1's terms (its walls and roofs black: the reflection alone reads 1,9,26 and 153,146,142 at the pier
pose, where v2's GGX on its LUT gives 3,4,7 and 109,105,101): the sky's diffuse × 1.5, its reflection × 2, the sun's lobe
× 2. The 2026-11-13 lift (the sky × 1.6 and a warm bounce 0.18) read the walls brown where v1's are a sky-lit blue grey.
At the pier pose (`campos=398,3,-622`, 13:00) the shaded wall reads 37,42,45 (v1 35,43,52; was 19,12,10), the roof
168,170,164 (v1 170,169,163; was 39,59,45); the same wall from the north-west at 1.5 m 70,65,61 (v1 87,73,72). Toward dusk
v2's camera exposes up to 2× v1's (`sim/exposure.js` against v1's flat exposure above the sun's 8.5°), so a sky-lit
wall reads lighter than v1's there (18:45 at the pier pose: 62,62,57 against v1's 27,27,32; was 11,7,7).

**The marks (`towns/wgsl.js`):** the terrain's draw binds the buffer as a read-only storage buffer (binding `B.towns`: no
sampled texture, so the fragment stage's 15 of 16 stay as they were). `townsPaint` runs after the photo and before the
detail's grain and the forest floor: v1's ski-run summer meadow (grass and wildflowers, thin soil over decomposed granite
from 600 m up, the last snow near the season's line, longer on north faces), the asphalt's grey, the cut as a shift of the
ground's own colour toward weathered DG; each mark takes its share of the forest floor. The reader blends two levels of
the pyramid by the pixel's footprint (the far runs never sparkle); a pixel outside every raster pays one bounds test.
**The forest's keep-out (render/forest.js):** the place pass (the lidar crowns and shrubs) and the rules' scatter read the
same buffer: v1's `keepOut` (a run over 0.6, the road or the cut over 0.3) and the runs' thinning (`treeDensity`). v2's
cards draw a crown at 1.35 × its radius, so the road and the cut are also tested at four points 1.1 × the crown's radius
out (`KEEP.reach`): a crown whose edge would close v1's corridor stands back. The page test reads the forest's buffer back:
411 lidar trees and 5,384 shrubs dropped along Hwy 89 at cam A, none kept on a mark.

**The night:** v1's pier-head lights (lights.bin, the same layout) stand on the shipped decks (the node test: all of them
within 2 m).

### Budgets (10a, measured 2026-11-13 on the M5 Pro Mac, headless Chrome; `tools/v2-ab-towns.mjs`, in-page A/B: the shore's draw, the paint and the keep-out off and on in place, 5 rounds × 90 frames, median of the rounds' differences; the GPU shared with other helpers)

| View | Size | frame total, change | scene | shore | cards off → on |
|---|---|---|---|---|---|
| Sail start 13:00 (follow camera) | 2560 × 1600 | **+0.00 ms** (5.3–6.3 ms frames) | −0.02 | 5 draws, 42 instances | 21,991 → 21,729 |
| v1's cam A 13:00 | 2560 × 1600 | **+0.05 ms** | +0.08 | 5 draws, 42 | 43,295 → 43,150 |
| v1's far-shore pose (cam B 10:00) | 2560 × 1600 | **+0.05 ms** | +0.05 | 5 draws, 68 | 38,960 → 38,852 |
| phone set 16:00 with the hands | 780 × 1688 | **+0.05 ms** (limit +0.15) | +0.04 | 2 draws, 4 | 3,197 → 3,164 |

Pipelines: +1 at load (69 in all), 0 after the first frame. Bytes: 0 before the first frame; 344 kB after it (193.5 kB
shore + 150.6 kB mask, gzip; a host that sends them with Content-Encoding gzip is read as it is). GPU memory: the mask
9.51 MB, the shore 0.7 MB. JS: render/towns.js, towns/format.js and towns/wgsl.js.

### What differs from v1
- No buildings, no coarse roads, lawns or lots (the owner's trim); the forest's keep-out has no footprints (v1's +3 m round
  each building) and no towns' thinning of built ground.
- A breakwater's toe goes down to the bed (v1's box floats 0.9 m over the water: through Tahoe's clear water from the boat
  it read as a hovering slab); 90 deck segments that OSM tags as piers on ground over 8 m above the lake (inland
  boardwalks) are left out (v1 floats a deck 1.2 m over the hillside there).
- **The shore's shadow (#41, 2026-11-14):** the decks and breakwaters cast into the
  terrain's sun shadow map (`towns.shadowCaster`, a depth-only pipeline drawn only when that map re-draws: every 4th frame
  live, once in a capture; the chunks in the light's 5 km box). The pilings (0.25 m, which would shadow themselves in the map's 2.4 m
  texel, as the boulders) do not cast. Read where the map is already read: the bed through the clear water and the shore's
  own faces. Limits: the map's 2.4 m texel and 3 m bias keep a 2 m deck's shadow soft, and a
  deck less than about 3 m (along the sun) over the bed casts none; the water's surface reads no shadow (as before).
  Cost (in-page A/B, `hook.setTownsShadow`, the map forced to re-draw every frame, 5 rounds × 90 frames, the GPU shared):
  the shadow pass +0.01 ms at 2560 × 1600 (the Sail start and the pier pose, 5 draws) and +0.009 ms on the phone set;
  live it re-draws every 4th frame. Pipelines +1 at load, none after the first frame.
- **In the water's mirror (#41c, 2026-11-14; `render/towns.js` MIRROR, SHORE_MIRROR_WGSL, MIRROR_READ_WGSL):** the land's
  mirror (256 azimuths × 16 bins) puts a 1.4 m deck 100 m off under one bin, so the shore has a mirror of its own, made
  the same way (the scene from the camera's mirror point under the surface, by azimuth and elevation: exact for calm water
  at any distance) but finer and analytic: 1024 azimuths × 128 bins packed toward the horizon up to 60°, one compute
  dispatch in the aerial pass after the land's (`towns-mirror`: a workgroup a column, a thread a bin). The shore as
  boxes: every deck, breakwater and piling of the pack (the places' piers are not in it); the 256 nearest (pilings within 300 m, the rest within 2.5 km of their edge) re-picked
  after 20 m of travel into one storage buffer (`pickMirror`: arrays made at load, one writeBuffer; nothing allocated a
  frame). A column keeps the ≤ 32 boxes whose footprint it sees (each with its share of the column's azimuth, unless the
  terrain stands over the line from the water to its top); each bin casts 4 rays over its elevation span against them,
  the nearest 3 hits composited front to back by those shares: an edge fades as the camera moves, never flips a texel.
  Each hit is lit as the draw (`SHORE_LIGHT_WGSL`, the terrain shadow map's level read) seen along the mirrored ray and
  hazed as the land's mirror. The map is a storage buffer (the water's fragment stage already binds WebGPU's 16 sampled
  textures): a count word, one head a column (its top bin + 1), two words a texel (rgba16f premultiplied). The water
  reads it after the land at the land's taps, bilinear by hand, over the land by its alpha (the same rough-sea share);
  a pixel whose two columns are empty reads three words; the count 0 (nothing near, or `hook.setTownsMirror(false)`)
  skips it, and those frames are unchanged to the pixel. **Clear and steady:** the shore's ray leaves the footprint's
  normal with its slope × 0.12 (`MIRROR.damp`, as v1's reflections damp the waves' bend) and its taps spread 0.35 of the
  land's (`MIRROR.spread`): a pier mirrors as one soft shape that sways with the swell. In the 6 s film past the
  boathouse (`renders/v2-pier-mirror/`) the reflection's pixels change 3.7 levels a frame against the open water's 4.9.
  **Different from v1:** v1's mirror is screen-space (only what the frame shows, faded at its edges); v2's shows the
  undersides and what stands off screen, as a mirror does. Where the reflected background is the bay's dark wall the
  boathouse's reflection is low in contrast (a grey wall against a dark forest), and v2's navy water reflects less sky at
  a grazing angle than v1's, so the reflection reads quieter than v1's against open sky.
  **Cost** (`tools/v2-ab-mirror.mjs`: the mirror off and on in place, ABBA, 90 frames a run, GPU timestamps, the median
  of the rounds; the GPU shared): the aerial pass +0.012 ms at the pier pose at 2560 × 1600 (+0.006 to +0.029 over runs;
  68 proxies), +0.006 to +0.026 at the Sail start (32); the water's read in the scene pass +0.014 ms at the pier pose, at
  the Sail start inside the pass's run-to-run noise (−0.06 to +0.15). Phone set (390 × 844 at 1.5×, L2, the lite water):
  aerial +0.015, scene +0.009. Pipelines +1 at load (78), none after the first frame; GPU memory 1.05 MB (the map) +
  16 kB (the proxies).
- The harbour's boats stay deleted, as in v1.
- The cut reads thinner than v1's at the bay's walls: v2's slopes carry the photo and denser cards; the corridor is v1's.

## The buildings (Phase B of the South Lake birthplace: render/buildings.js, towns/buildings.js, tools/v2-buildings-pack.mjs)

OpenStreetMap's footprints (`data/geo/tahoe-towns.json`, ODbL: each an oriented box with its eaves' height from
`building:levels` or `height`, else a default by type, a ridge height, a kind, and a facade on the Stateline high-rises,
whose towers' floors come from public sources) drawn as boxes with gables, plus the south shore's landmarks as boxes in the
same records. Desktop and tablet only: `src/core/features.js` `buildings` (off on a phone; `?buildings=0|1`).

- **One draw.** One unit mesh (a box with a ridge along its length: 18 triangles), one pipeline, one `drawIndexed` a frame.
  The records sit in 1 km chunks in two classes: the buildings draw within 4 km of the eye, the landmarks (the high-rises,
  anything 40 m or taller, the gondola's terminals, pylons and cables) within 16 km, so a 60 m tower never pops in at 4 km.
  The chunks in range and in the frustum are kept; their records' indices go to a list (rewritten only when the kept set
  changes) and the vertex stage reads each instance through it.
- **Grounded on the drawn terrain.** A compute pass (in the forest pass, one thread a kept box) samples the terrain's own
  height function (`TERRAIN_HEIGHT`: the finest held level, so the coarse levels today and the south level once it is in)
  at the box's four corners and gives its foot and eaves by v1's rule: the walls from below the low corner (at most 6 m under
  the mean ground, 0.5 m under) to `h` over the mean, up to 4 m more uphill. `groundBox` is the CPU's twin; the page test
  reads the GPU's numbers back and matches them to 0.000 m on the page's drawn ground. A pylon's foot is grounded and its
  head absolute; a cable span, a cabin and a boat are absolute.
- **The look.** Lit as the piers are (`SHORE_LIGHT_WGSL`: the sun through the transmittance, the terrain's shadow, the sky's
  diffuse and reflection, roughness 0.85; the aerial perspective; the clouds in front). No texture: v1's earth-tone walls and
  roofs (the basin's design standards), the high-rises' four facades, a window grid on the low, mid- and high-rise boxes
  (3 m × 3.2 m cells, dark glass by day, filtered to its mean under a few pixels). At night a share of the windows is lit
  (low 0.3, mid 0.4, high-rise 0.7 at three times the radiance: the brighter facades), and `v2/assets/night/lights-south.bin`
  (871 glows: the towers' facades and a lamp every 10 m along the marina's docks) joins the lake's lights in the same draw.
- **The landmarks.** The Stateline high-rises are OSM's footprints with the data's towers (18 and 19 floors: 59.5 m and 63 m;
  two more at 50 m; no names, no signs). The gondola follows OSM's aerialway from the shore at Stateline to the summit (3.7
  km): 16 pylons every ~220 m, raised until both cables clear the ground by 10 m (18–36 m over their feet), two 0.5 m cables
  6 m apart (one sheared box a span), a cabin every 110 m under each, a terminal at each end. The marina's boats lie bow-on in
  the slips along OSM's docks inside the marina's ring, where the water is 1.2 m deep and no other dock or boat is in the way
  (39 boats: hull, cabin, a mast on 40 %).
- **The south shore's houses (2026-12-02):** mostly one storey under a dominant steep roof, as the real Lakeside Park block is and
  as the Tourist Core plan asks (roofs 5:12 to 12:12, the sloped roof at least 40 % of a one- to three-storey building's height).
  OSM has no levels here, so the pack (`tools/v2-buildings-pack.mjs` `houseShape`, RULES.house) redoes the towns tool's storey
  roll for the south box: walls 3.2 m, two storeys (6.1 m) only on a footprint over 150 m² wide enough to carry the roof, a
  share of 0.3 of those (11 % of the houses); the pitch 8/12 to 12/12, raised until the roof is 45 % of the height; a narrow
  cabin's walls come down to 2.6 m instead of a roof over 12/12. The draw's pitch spread is ±5 % (was −25 to +35 %).
- **Under the pines (2026-12-02):** three to six trees round every house (`yardTrees`, HOUSE.treeN), one or two at a big lot's
  edge, 20–35 m (Jeffrey pine 24–43 m), 1.5–6 m out from the walls so the crowns reach over the eaves, none inside another
  footprint; about 26,000 on the south shore (the forest's yard slots raised 16,384 → 32,768). A house has no yard ring: it
  stands on the terrain's own ground (a ring drawn over it read as a model's plinth from the air); a big block's lot ring stays. The terrain's low-shore grade reads a dark green in the photo as the pines' canopy
  (needle duff and grit under it), not a lawn: NAIP 2022 shows the lawns behind the marina only as bright, smooth patches
  (render/terrain.js `canopy`; inside the buildings' south box only, so the bay keeps its approved shore). The marina's own pines are 20–35 m too.
- **The strip's other types (2026-12-02):** `data/geo/lakeside-types.json` (OSM's motels, hotels and apartments near the marina by
  their centres, ODbL, no names) styles each footprint holding one (`typeAt`, `typeShape`, RULES.types; the facade byte's STYLE):
  47 + 5 1960s motel blocks (one or two storeys of 2.9 m, a 4/12 roof, no wing or chimney, a door and a slider every 3.6 m bay, an
  exterior walkway's slab, shadow and railing on the upper floor), the 2013 three-storey timber hotel's two buildings (51 × 23 m,
  storeys of 3.1 m, a granite ground storey, balconies, a 9/12 roof), 11 1970s condo buildings (two or three storeys, 10/12
  gables, decks, a fin every two bays). The casinos and the 9-storey resort keep their towers (the towns data, 31–63 m).
- **Lakeside houses (2026-12-02):** a south-shore house with the lake within 150 m (1,044 of them; `lakeward`, RULES.lakeside: the
  nearest water over 24 bearings) is turned to face it: its −z wall, or its −x end where the lake lies off the end (the facade
  byte's LAKE_FACING and LAKE_END; the yaw flipped by half a turn, the footprint unchanged). It gets a deck on that side (block 4:
  2.4 m deep, its top at the floor, a railing with pickets cut in the fragment stage, 20 triangles; the far mesh keeps the deck),
  tall lake glass on that wall (and a tall window up into the gable on a lake end), eaves of 0.95 m and rakes of 0.6 m (were
  0.55 and 0.35), a standing-seam roof on 65 % with two rows of snow guards over the eave.
- **Houses in the forest (2026-12-10):** a building outside the surveyed towns with at least 20 of the lidar's crowns of 8 m or
  more within 40 m (RULES.forest; all 52 in Emerald Bay's box: its private houses, the park's entrance station, Eagle Point's
  homes) is a house in the forest (the facade byte's IN_FOREST; a big 'low' footprint there a house under an 8/12 roof). It takes
  the canopy's light (HOUSE.forest: half the sky, tinted to the stand's shade), a shake roof (no metal) toward a dark needle-strewn
  tone, walls a step darker and the sky's reflection at 0.35: under open-sky light with a sky-bright metal roof these read as pale
  grey boxes behind the trees. Vikingsholm's visitor centre (OSM way 855154112) is the landmark's duplex (tools/vikingsholm.mjs),
  so its OSM box is a speck under the ground (RULES.landmarkOwn).
- **Vikingsholm from its photos (tools/vikingsholm.mjs):** the east wing to the lake in pale granite under a hipped roof of shakes
  (kind 11: courses, each shake its own tone) with dormers, three arched doors and two arched windows with carved sunburst fans,
  the carved oriel; the square tower north with its timber storey of windows, the round turret south with its corbelled band and
  cone; the north and south wings in dark timber between carved posts under living sod (a lumpy grid off its planes, kind 9's grass
  and straw, tussocks a metre or two across, the fringe over the eaves), red brick chimneys. The north wing's range runs on past the
  square tower, set back from its face, its long wall and its turf to the lake: the one sod roof the lake photos show, and the turf
  a player sees from the beach and the bay. The west wing's barge boards cross at its gable peaks and end in carved dragon heads
  turned out (the sod-roof photo): each one board 0.12 m thick cut to an outline (`DRAGON`: a neck with a saw-toothed crest, a
  curled snout over open jaws, a brow and a horn swept back), a painted eye standing proud on each side. No lake photo shows a
  dragon head, and the east wing hides the west wing from the water: no player view from the lake or the beach shows them.
  Far off, the granite and the shakes weather (render/landmarks.js `weathered`: patches and streaks round `WEATHER_FAR`, 0.38 of
  their albedo), so the house sits in its trees as a grey under their shade; at 0.74 it was the brightest thing on the shore
  from the bay's head, a pale pink-grey. The grounds: the sand path from the doors across the lawn (kind 10, the beach's
  own tan), its rows fixed by its length, on past the fence and the beach's sand line (where the ground photo's lawn gives way to
  the sand, about 18 m up from the water) and narrowing to a point 2.5 m onto the sand; the split-rail fence with its gap.
  Fifteen trees from the photos (old Jeffrey pines in front of the lake face, data layer 10, their crowns from half their height
  over the roofs; young pines, firs and a cedar by the wings) and eight manzanita shrubs at the walls' foot (layer 6) go to the
  forest's yard as given (`fixed`: no thinning or variety; forest/variety.js yardVary). The old pines stand 7 m and more out from
  the walls: the forest's far card draws a trunk a few metres behind itself, and nearer a wall cut the trunk off at a beach
  player's distance. The north range's vent is a squat red-painted box with dark louvres low on its lake slope, the tall brick
  chimney behind it; the carved work is a dark red-brown stain. About 4,170 triangles; a phone (src/core/features.js
  landmarkDetail) leaves the `fine` parts out (frames, carvings, fringe, fence) and draws about 2,160.
- **Walls in the TRPA's colours (2026-12-02):** every house and block wall from the TRPA's approved chart (Colors of the Lake
  Tahoe Landscape, 2013: olives, ochres, browns, rusts, dark greens; no white, cream or grey): `WALLS` and `BIG` in
  towns/buildings.js, the marina's sidings in render/harbour.js (the kiosk olive, the grey stain brown, the grey-green forest
  green). The houses' shader keeps the chip's hue (desaturated 8 %, was 25 %: a desaturated chip read greige) and darkens it in the
  sun (× 0.62–0.87). The hotel's ground storey a warm weathered granite in coursed blocks (a pale stone read as a white band).
- **Load: two sets, per region.** `lake` (25.7 kB gzip, 2,036 records: Emerald Bay's own buildings within 4 km of its
  regions, every big building round the lake, footprint ≥ 600 m² or a mid- or high-rise, and the gondola) loads after the
  first frame on every desktop start; `south` (61.9 kB gzip, 5,852 records: the south shore's other buildings and the marina's
  boats) and its lights (10.5 kB) load only for a start or a birthplace move inside the south box (x 6,000–19,000, z −6,000–4,500).
  The whole lake's footprints in one set would be about 220 kB for every start; the other shores' 12,909 small houses are
  left out until their regions get birthplaces.
- **Budgets** (2026-11-24, M5 Pro Mac, headless Chrome, 2560 × 1600, in-page ABBA: `?buildings` off and on in place, 10 rounds
  × 150 frames, the median of the rounds' differences; the GPU shared with other helpers, load average 12.6–20.4): at the
  Ski Run pin (1,496 boxes kept, 36 chunks) the scene pass +0.02 to +0.03 ms and the grounding +0.007 to +0.009 ms; in
  Emerald Bay (17 boxes) within the noise. Pipelines +2 at load, none after the first frame.
- **Emerald Bay's goldens** (not re-blessed): all pass at their 0.1 % tolerance. A start in the bay loads the lake set only
  (7–132 boxes kept by the goldens' cameras). With the buildings off and on in the same capture, the pixels they change sit
  only in the far-shore bands where a building stands: cam A 123 px, cam B 244, dusk 202, cam B at dusk 237, Sail 13:00 33,
  the rainbow 490, the binoculars 3,049 (magnified), the night 52, the birds 576; the other frames none.

- **The conifers, round 2 (2026-12-02, the whole lake; render/forest.js SHAPES, TREE_LIGHT; forest/trees.js):** needles darker and
  greyer (Jeffrey pine a dark grey-green, the firs a dark blue-green, the cedar no longer yellow-green), the per-tree hue never toward
  yellow and its value ± 12 %, the light through the needles less yellow, the lit side and tips quieter, the crown's inside darker;
  plated bark in the bake (plates split by dark fissures; the pine's cinnamon, the red fir's redder); the firs half again as many
  boughs, narrower sprays, tier jitter near half a tier, more missing boughs, half again the droop, longer curtains; the incense cedar
  a ragged column; the pines more open; a few dead lower boughs in weathered dark wood on every live tree. The bake's meshes grow
  (a fir about 4.7k triangles); the frame pass is unchanged within noise.
- **Lawns (2026-12-02, the whole lake; render/terrain.js):** a lawn on the low shore takes a mown green of its own (uneven at 1–5 m,
  dry straw patches at about 10 m, worn spots, needle litter under the trees, 30 % of the photo's own light), not the photo's grain;
  no sand ripples or swash on it; the photo's boats and concrete smeared on the bank east of Lakeside Marina's basin are lawn
  (NAIP). Under the town's pines the forest floor's own detail (duff, needles), not a flat brown.
- **Big blocks, round 2 (2026-12-02):** the typed blocks clad (hotel and condo board and batten, a batten every 0.32 m and its
  shadow line; the motels' panel siding, grooves every 0.2 m and a joint every 1.22 m), floor trim lines with their shadow,
  deeper balcony shadows, rain stains under the sills, broad weathering darker at the ground and under the eave; the other big
  blocks the same board and batten and weathering, × 0.52 in value (a block read cream in a low sun), the coping and soffit dark;
  the rusts and the ochre a step darker and browner (salmon in a low sun); a typed block's walls from the chart's darker chips;
  a footprint over 90 × 30 m keeps its block (a shopping block held a motel's point); the foundations' stone and the blinds darker.

## The harbour in detail (docking phase 1: render/harbour.js, render/harbourMesh.js, assets/towns/harbour.json)

The game's harbour is **Lakeside Marina**, 4041 Lakeshore Blvd, South Lake Tahoe (from 2026-11-27; v1's invented basin by
Camp Richardson is gone from v2: the real Camp Richardson has a long pier and a buoy field). Its plan (`node tools/v2-harbour-bake.mjs`,
`--check` in the tests) is measured from public-domain USGS NAIP orthoimagery (The National Map's NAIP Plus service, scene
m_3811901_nw_11_060_20220813, flown 2022-08-13, 0.6 m) in the map's own frame: a walled basin of about 45 m a side standing out from the
shore, a freestanding steel sheet-pile wall off its north-west corner kinked at its head, the entrance between it and the north dock
facing north, a floating north dock from the beach and a central main dock with fingers, small-boat rows off the west wall and the east
bulkhead (30 slips at 5 m, fingers 6.5 m: real boats there are 16–23 ft), two alongside berths on the north dock (hers the first: bow
into the basin, port side to), the fuel berth and kiosk at the north dock's beach end, the ramp at the north-east corner, and the old
Lakeside Pier's pilings in a line outside. Every v2 bake that read v1's harbourLayout reads this plan now: the tackle's piers, the
towns (no harbour mesh; OSM's docks inside the marina's box left out), the buildings' marina boats (none there), the logbook's
harbour find, Cruise's chart, the landmarks' flags (v1's harbour's two are gone).
- Two levels: the tier's mesh within 3 km (src/core/features.js harbourDetail: full on a desktop, lite on a phone or at L2–L3) and the
  lite mesh beyond, out to 25 km (a phone: lite to 12 km), the old towns' harbour ranges: the only harbour drawn.
- Floating docks: a composite deck (the boards are the shader's), a dark rub rail, the float's body to 0.35 m under the water, 0.45 m
  of freeboard; gangways with handrails; round piles with caps, their tops varied, the wet band and growth at the waterline.
- Cast-aluminium horn cleats (0.28 m) on every finger; pedestals; corner bumpers; her own white braided lines while tied up
  (dynamicHarbour); the neighbours' lines (four of the fleet's sloops on the main dock's deep slips: the small-boat rows
  stay empty, the sloop overhangs their fingers and two rows of her would close the 9 m fairway).
- Sheet-pile walls with a walking cap; a light on each entrance head (red on the freestanding wall, green on the north wall). The
  steel is drawn 3 m down, silted under the water: drawn to the 9 m bed it read as a dark box through the clear water.
- No bright walls or white trim (2026-12-02, the owner: bright white trim and bright walls read as a game and a toy): every
  building's walls in dark, muted natural stains at about Munsell value 3 to 4.5 (the TRPA scenic review's colour matrix scores
  white and light, value 7+, as the highest contrast and dark browns, greens and greys as the lowest: TRPA Appendix H, Visual
  Assessment for Scenic Review, draft 2023-07-31); trim a weathered grey-brown (sRGB 0x584f44), worn through to the wood in
  patches; window sashes dark bronze; railings, poles, pedestals, pumps, bumpers and the fuel canopy chalked greys, never white;
  corner boards 14 cm (were 20). render/buildings.js the same: trim[0] grey-brown, the walls desaturated a quarter and darker.
- Houses pass 2 (2026-12-02): the window glass keeps its low roughness again (each pane its own reflection, stronger toward the top);
  trim 0x4a4239 (casings no longer go beige in full sun); the fuel canopy's fascia a sun-faded navy with grime runs, its posts dull
  galvanised with rust at the foot; soil, needles and moss in tongues where the walls meet the lawn; the roof deck bent a little per
  bundle and sagging between the rafters (low-frequency relief that survives the distance). The foundation plantings are mixed:
  one to three shrub cards of 0.35 to 1.3 m with gaps, now and then a young white fir (1.8 to 3.2 m).
- The walls up close (2026-12-02): on the full tier the piles' pans are geometry (harbourMesh.js SHEET: a trapezoid every 0.6 m,
  0.16 m deep, from 0.9 m under the water to the cap; flat and silted below, flat on the lite tier); the dark coating worn to rust
  in narrow runs from the cap, the lake's pale ring 0.2 to 0.45 m over the water, the wet band and an algae film at the line. The
  cap's top edges chamfered 4 cm; cast concrete poured in 3 m bays each its own grey, speckle, runoff and rust bleed down its faces,
  chips, lichen; cast-iron bollards every 10 m on the walking cap. Cost: +5.2k triangles on the full tier (55.3k), lite +40.
- Piles as logs (2026-12-02): every timber pile a little out of round, tapered and leaning, each its own (harbourMesh.js logPile);
  checks up the grain, a faint pale ring over the water; the dock piles' caps chalked and grimed. The old pier's pilings weathered
  silver with ragged broken tops and end grain (the end grain on the full tier only).
- The rental craft, real not toy (2026-12-02; render/rentalCraft.js): the sit-on-top kayaks are lofted from real sections, 3.5 by
  0.79 m (Ocean Kayak's Malibu 11.5, 11 ft 5 in by 31 in: https://www.rei.com/product/233365/old-town-ocean-kayak-malibu-115-sit-on-top-kayak-with-paddle):
  a flat rockered bottom, a firm chine, the sheer and the well's rim as creases (doubled points), a moulded seat well with its leg
  channel (darker in its own occlusion, sand in it, three scupper holes), a rear tank well laced with bungee, carry toggles. Ten on
  two timber racks (4×4 posts on skids, doubled 2×6 arms either side of the posts, carpet pads, cap rails; three tiers of two, some
  slots out on rental, the upper ones mostly hull up), five lying side by side on the sand bows to the water (one hull up), paddles
  leaning on a rack, one along a deck, one on the sand. Four pedal boats in a row along the shore, 2.44 by 1.65 m (Sun Dolphin's
  Sun Slider, 96 by 65 in: https://www.homedepot.com/p/Sun-Dolphin-5-Person-Pedal-Boat-With-Canopy-71551/204684717): twin sponsons
  under a tunnel, a cockpit tub, two moulded seats, the console, the steering lever, the wheel's housing (they overlapped in a chain
  before). The plastic: sun-faded real colours, chalked paler on the faces to the sky, grime on the flanks, scratches and a worn keel,
  sand on the low hull. Each craft sits on the beach's own ground (the plan's rentGround, a 2 m grid in cm), pitched and rolled to it,
  and casts a contact shade (render/harbour.js fsShade: a soft occlusion where it meets the sand and its sun shadow, the footprint
  swept away from the sun between its underside and its top; one extra draw over a 2 m grid, multiplied into the ground; the terrain's
  2.4 m sun map is too coarse for a kayak). The fuel pumps: a plinth, an enamelled cabinet with panel seams, a faded maroon band, a
  label and grade buttons, rust and grime from the foot, a dark head with its display windows, a holster and a hanging hose. The patio
  umbrellas: eight ribs with the canvas faceted between them, a valance, the underside, a finial; sun-faded canvas. Racks, the sand
  row and the paddles are full tier only; the pedal boats are on both (a coarser loft on the lite tier).
- The shore, from the same image (footprints and roof colours; walls, storeys and trim are ours): the dark hip roof (about 26 × 16 m)
  as the beach grill's one-storey pavilion (8/12 hip, eaves 1.0 m, a glass lake end onto a railed patio with tables and umbrellas;
  it was a two-storey lodge with a balcony until 2026-12-02: no source shows one), the brown-roofed marina office (one storey,
  9/12) with its porch, the grey roof at the basin's corner as the restrooms and snack bar (10 × 8 m, 9/12; was a 4 × 3 m pump
  house: NAIP shows a roof of about 10 m there), the Beach Patio and Grill's order window
  with tables and umbrellas on a deck, the gravel lane with angled parking (15 cars, a phone 8), four paths, two kayak racks, five
  kayaks and four pedal boats on the sand, 29 pines (the forest's own, through setYard with the buildings' yards). OSM's footprints in the shore box
  are left out of the buildings pack; v1's pier-head lights in the marina box out of the lights pack. No club building: it is a marina.
- The shore buildings take the houses' craft (render/buildings.js): board-and-batten (the lodge, the grill) or lap siding (the office,
  the pump house) with relief in the normal, fieldstone foundations dark at the ground, corner boards, cased windows with sills and a
  dark room behind the glass, steep shingle or standing-seam roofs with relief, a fieldstone chimney on the lodge, timber railings
  with balusters, a stoop at each door.
  Duff discs under the shore's pines.
- Weathered, not model-village (2026-12-02): each house's vertices carry its ground and eave line (harbourMesh.js TAG: two spare
  bytes; an end wall or gable flags its ridge negative), so the shader lays the soil and rain splash up the walls with a ragged top,
  drip streaks from the eave, the eave's occlusion and its cast shadow on the long walls (0.8 m over the sun's tangent: the shadow
  map is too coarse for it). Roofs show their age at every distance (broad faded patches, runoff streaks, shingle bundles each a
  little off, needle drifts, dirt toward the eave, a ridge cap); siding in runs of boards each its own stain; trim an aged warm
  white. Geometry: a gutter on each eave with two downspouts and kick-outs; a bark-mulch drip bed round each building on the
  plan's ring of ground heights (`ring`, one every 2 m at 0.9 m out); no foundation shrubs (the forest's shrub cards
  read as soft green mounds against the walls; the first 1.5 m round a building is kept free of plants, as the basin's
  defensible-space practice). The fuel canopy's fascia and posts are a weathered dark umber; the trim a darker grey-brown. Cost: full tier 36.9k to 50.1k triangles (+384 kB vertex
  data), lite 14.1k to 14.9k; the plan +540 B; the scene pass +0.05 ms in an ABBA at the slip (noise level, load 8.5).

## The other places in detail (render/places.js, render/placeMesh.js, assets/towns/place-*.json)

Zephyr Cove's beach, pier and resort buildings and Tahoe City's marina and Commons Beach are built with the harbour's own kit
(`harbourMesh.js` `KIT`, `packSink`) and drawn through the harbour's pipeline: `createHarbour` owns a `createPlaces`, so the page's
calls (update, draw, the shadow caster, prime, settled) cover them with no wiring of their own. Each place is one static mesh with its
own origin uniform. Its plan (`node tools/v2-places-bake.mjs`, `--check` in the tests) bakes every object's ground from the region's
4 m level; the page fetches it only within 6.5 km of the place's box.
- **Three index ranges, one mesh.** First what casts into the terrain's sun map (the buildings, the decks), then what is seen from far
  (framing, piles, rails, floats), then the beach gear and the rental craft. Within 1.4 km all of it is drawn; out to 6 km the first
  two ranges; nothing beyond. The lite tier (a phone) thins the cloth's rings, drops the chairs' frames and the balusters.
- **The beach gear** replaces the instanced prisms on sticks (a gable prism over a pile read as a toy): a family's spot is an
  umbrella with chairs, towels and a cooler, a 3 m pop-up canopy over chairs, or towels alone. The umbrella: a two-part pole with its
  tilt joint, eight ribs, the cloth domed over them and pulled in between, a valance, its underside; it leans toward the afternoon
  sun. The chair: an aluminium frame, hardwood arms, a sling. Towels lie on the sand as they were dropped: 2 cm of terry with a ridge across it, a corner folded back on some, a third
  kicked into a heap at one end, turned any way within 40 degrees; a tote or a cooler beside them. Spots sit in bunches of one to five at varied depths up the beach, then open sand (Zephyr: about 100 along 800 m, thicker
  by the pier, was 360 prisms on a grid); each stands on its own baked patch of the sand (nine heights on a 3 m grid).
- **Cloth** (part `cloth`, `harbour.js` `CLOTH_HEX`): sixteen sun-faded colours, none white, none saturated; every other panel in
  canvas on a striped one; faded most where the sun lands, the weave, the belly between two ribs, a seam over each rib, grime at
  the rim. A canopy's shaded side glows in its own colour (the sun through the cloth, `LOOK.clothPass`).
- **Slip boats lie in clear water** (`sim/slipFit.js`, run by `tools/v2-moored-pack.mjs` on Tahoe City's rows): each hull box (length by
  beam, the outboard's room astern) is moved sideways, then along her length, off every deck, finger, walkway, breakwater strip and the
  fuel dock; a boat floating more than 0.8 m off the dock she lies by is brought in to a fender's width; one with no clear water, or
  more than 1.2 m from every dock, is dropped. `places.test.mjs` checks the shipped rows.
- **The aspens at the two places** (`forest/trees.js` `PLACE_ASPEN_BOXES`): inside those boxes the draw's `treeOf` swaps the aspen for
  `aspen-place` (a lobed crown, grey-green leaves); every aspen elsewhere is the plain one, mesh and colour as before.
- **Cast shadows** (`places.js` `place-cast`): the terrain's sun map (2.4 m a texel) cannot hold a 2 m umbrella. Each prop leaves
  its outline with every vertex's height over its group's ground plane; the vertex stage slides it down the sun's way onto that
  plane (0.08 m over it); the fragment takes up to 0.66 of the sun's share off the sand by the vertex's weight (cloth stops 0.8 of
  it and feathers to nothing over 0.1 m at its rim; the terrain's shadow and the overcast take the sun away first). The draw
  writes depth, so two outlines over the same sand darken it once.
- **Zephyr Cove's pier** (OSM's way, 106 m): planks across a 4.2 m walk on five stringers with deep rim joists, a 30 cm cap across each
  bent of three weathered log piles (bents 4.4 m apart, never quite evenly driven; the bed from the level), X-braced in deeper
  water, a timber railing down the north side and bull rails on blocks, every fourth bent a pair of mooring posts, lamp posts, a
  plank ramp down to the sand; the head (24 by 9 m) on its own piles with a railing, the cruises' ticket office (7.6 by 4.2 m, its
  counter and awning), benches; a floating dock off the south side down a gangway. A plank boardwalk joins the store, the shack
  and the pier's ramp. The towns pack leaves that pier out (`ZEPHYR_PIER`); the cove's other piers keep the pack's look.
- **Zephyr's buildings** (the 2022 aerial's roofs): the marina's store (brown lap siding, a 9/12 shingle roof, a glazed lake gable
  onto a railed deck with two tables) and the rental shack (board and batten, an order window under an awning), with the harbour's
  weathering and drip beds. The rental corner is a public beach's, not a showroom's (`rentalCraft` with the plan's `worn`, the
  racks' own `colours`, each pedal boat's `turn`): hard-used colours (`CRAFT.worn`: the colour half gone), the kayaks on the sand
  each a little off its neighbour, two hull up, the second rack askew of the first. The buildings set no longer holds those two.
- **The beach's crowd**: a smooth 0 to 1 along the shore (about 90 m a swell, each beach its own) sets how thick the camps lie:
  a crowd has a camp every few metres up to three rows deep, then comes a stretch with a towel or two. About the same count as
  an even spread (Zephyr 96 spots), never the same spacing.
- **Tahoe City Marina**: OSM draws each dock as one outline with every finger a wedge or a spike off it. The bake turns each wedge
  (two edges of 3 to 12 m under 44 degrees apart, or a square end under 1.8 m) into a 1.1 m finger along its middle line and fills
  what is left as the walkway (ear clipping). A dock is its boards, a timber waler round its frame (timber code 6: weathered
  grey-brown, a bolt every 1.2 m, damp toward the water) and the floats' dark tubs set in under it (`dockRun`): from a boat's
  deck it has a side. Guide piles stand off about one finger's end in five and in the walkways' corners (never out in a slip),
  0.37 to 0.53 m logs with their tops anywhere over 1.5 m, two in five weathered silver, about half capped; cleats and black
  corner rollers at the fingers' ends, power pedestals and dock boxes on the walkways; the breakwater a concrete attenuator.
- **Its fuel dock**: a 24 by 9 m float joined to the outer dock by a walkway and a ramp plate; a pump island under a low
  hip-roofed canopy (two dispensers at 1.5 m on a kerb, each with its hose mast and a long hose loop, bollards, a hose reel, an
  extinguisher cabinet, a drum), the attendant's kiosk (counter, awning), a store shed, a price board on a post, grey dock
  boxes, a bench, a bin, rubber fender strips down the fuelling faces, cleats, a railing on the dock side.
- **Its waterfront buildings** (`lodges`, the plan's `buildings`: OSM's seven footprints behind the marina, each a plan of
  wings, `tools/v2-places-bake.mjs` `lodgeWings`): two storeys of dark-stained wood under steep gables on a stone foot, cross
  gables with glazed ends toward the lake, a low shopfront wing, railed decks with tables, first-floor balconies on posts, stone
  chimneys; green metal on the two the aerial shows green (roof code 3). Styles: barn, row, court, lodge. Their records stay
  in the buildings sets as specks far under the ground, so every other record keeps its index (its hashed colours and yard).
- **The moored fleet there** (`boatLook.js` `BOAT_WEAR`, `mooredFleet.js` `marinaMix`): inside the two places' boxes a boat
  carries wear (0.45 to 1, her own): chalked and yellowed gelcoat, runs of grime under the rub rail, a film over the waterline,
  a faded stripe, a bleached and water-stained cover, greyed vinyl and a scuffed liner; her outboard is drawn at 0.74 of the
  mesh about its clamp with a charcoal or grey cowl. Tahoe City's slips take more boats under covers and more coloured hulls
  (tan, a faded blue-grey, oxblood), and each lies wholly in her slip's clear water (bow to the walkway, 0.45 m off it; her
  outboard clear astern; shortened, moved along the slip, or left out). Elsewhere the newer fleet: wear 0.28 to 0.62, so no boat
  is showroom white.
- **The moored boats sit in the water** (`runaboutShade.js` `SUBMERGED`, `mooredCraft.js` `MOORED_SHADE`): the hull, a sloop's fin
  keel and spade rudder, the drive's leg and the pontoon's tubes are drawn under the waterline, seen through the lake (the red lost
  first, the water's blue-green in-scatter in its place, no gloss); every other part is cut 4 cm under it. Within 300 m of the eye,
  over a bed 0.3 to 16 m down, each boat's plan drops along the sun onto the bed as a soft shade (the terrain's 2.4 m shadow map
  cannot hold a hull), fainter and softer the deeper the bed; one 2-triangle draw per group. The scene has no refraction, so the
  submerged parts and the shade are raised to their apparent depth (Snell at a flat surface: 0.75 of it looking down, less the flatter
  the view, `apparentK`), and the sun's ray to the bed is bent at the surface: she sits in the water and her shade lies under her.
- **The moored boats' contact with the surface** (`mooredCraft.js` `MOORED_CONTACT`, desktop and tablet): after the water, one quad
  per boat within 220 m, laid on her waterline by the eye's ray: a dark line where hull meets water, the skylight her flare takes off
  the water beside her, her topsides in the surface by Fresnel (marched across her plan, `WATERPLANES`; fading up her side and
  broken by the wavelets: a contact, not a mirror), a slow ring of ripples. The hull's lower topsides mirror the near water, not the
  sky, so they darken toward the wet band and its scum line.
- **A level change cross-fades** (`mooredCraft.js` `MOORED_FADE`): 0.5 s, both levels drawn with a screen-door dither, opaque; an old
  L0 is drawn only while the L0s stay within the cap of six.
- **The aspens** (only Tahoe City's rules grow them): grey-green leaves about 1.1 x the pine's needles; the crown is six loose
  masses of leaves up the stem, each on its own side of it, the stem and the sky between them, the top a narrow spire (one oval
  of leaves on a stem read as a lollipop).
- **The worn boat's shapes and shade** (`mooredCraft.js`, only where the wear is over 0): the outboard's cowl is drawn in toward a
  taller crown tipped forward (a moulded hood, satin paint, a decal band, the split line; the mid section painted, not chromed);
  a cover bellies between its screen, its pole and its rails, with sewn seams, a hem with snaps and a dried puddle's ring in each
  belly; the gelcoat keeps an uneven sheen (chalked matte to a soft gloss); what lies under the sheer in the well takes less sky
  (`WELL_TOP`); the vinyl pleated and yellowed, the screen crazed.
- **The boat shapes** (`render/boatShapes.js`): the moored sloops are the Catalina
  28 Mk II the player sails (the regatta mid boat's hull, deck, dodger and spars from `src/sim/boat/dims.js`, drawn at her own 8.64 m,
  the main under its cover, the genoa furled, the fin and rudder, trunk windows and rub rail; the standing rigging, pulpits, lifelines,
  winches and cleats at L0; no outboard), and the pontoons (moored, rentals and day boats) a 23 ft tri-toon (three 25 in tubes, a
  7.06 × 2.59 m deck, the fence, lounges, the helm, the bimini up on most, a runabout's outboard tilted up when moored). Both take the
  runabouts' four levels and L0 cap (`bandedKind`); their budgets are locked in `SHAPE_LOD` (Catalina 4,000 / 1,200 / 300 / 40, built
  2,500 / 1,137 / 90 / 20; tri-toon 7,000 / 1,750 / 400 / 40, built 4,148 / 890 / 188 / 20 moored). The pack's per-start triangle
  check counts them (`tools/v2-moored-pack.mjs startTriangles`).
- **A waterfront building's ground** (the plan's `yard`, `tools/v2-places-bake.mjs` `yardOf`): the terrain's heights on a 5 m grid
  round the footprint; loose overlapping patches of mown lawn toward the lake (part path, code 3) and of gravel behind, laid a
  hand over those heights; a drip bed round each wing (its `ring`); a painted sign on two posts by three of the lawns and two at
  Zephyr (part `sign`: a routed border and two lines of letter-like marks, no words or names).
- **The lots' cars** at both places: dark, dusty colours (a white or a blue box in a row glowed through the pines); Zephyr's lots
  0.55 full.
- **The paddle-wheeler's white** is the lake's gelcoat at a working boat's wear (`render/boatLook.js`, `paddleWheeler.js`
  `PADDLE_WEAR`), the same from every water.
- **Cost** (the triangles of the full tier): Zephyr about 84k (15k in the far range), Tahoe City about 113k (53k far); the plans
  12 kB and 51 kB before gzip. In-page ABBA at 2560 x 1600 on the M5 Pro Mac (headless Chrome, the places' draws off and on in
  place, 6 rounds of 120 frames, the load average 11 to 36 with other work on the GPU): +0.11 ms at Zephyr's start, +0.86 ms and
  -1.28 ms at two Tahoe City poses, each inside its rounds' spread (about 2 to 6 ms): within the noise.

## The low shore's ground (render/terrain.js, the whole lake)

The photo's "bare" class on low flat shore ground (under about 7 degrees and 12 m over the lake) and on a beach's bank at the water
(under about 3 m, short of a cliff, where the photo is light) is sand, dirt or a lawn, not rock: no granite slabs, relief, close-rock
detail or the rock's pale lichen lift there (together they read as frost). There the photo is graded: sand to a decomposed-granite tan
from its brightness, lawns to a summer green, the blown-out edge capped, the sheen cut. Checked against the bay's NAIP (beach about
178, 167, 141). Every shore of the lake changes a little: the goldens' shore bands.
- Lit as the shore, with the houses' rules (the sky toward neutral; the night's ambient trimmed to 0.25, the windows and lamps lit).
- Full tier about 25k triangles, lite about 10k, one draw; the plan 11 kB.
- The beach up close (2026-12-02): within 250 m wind ripples in patches (a warped field, filtered away as they shrink), trampled
  and damp patches, pebbles within 60 m; at every distance the swash band (to 0.4 to 0.6 m over the lake, its top ragged) darker
  and glossy with a thin drift line along its top. Every beach of the lake changes (goldens: v2-shallow 0.17 %).

## The meadows' ground layer (render/meadow.js)

- Where: NLCD's grass and herbaceous wetland (classes 7 and 8), baked into each level's map in the normal's y channel (a ground
  normal points up, so the draw rebuilds y from x and z: terrain.js mSample, Mat.g), and the ski runs; gated in the draw off the
  forest's share, the cliffs, the snow, the beach and its bank, the lawns and grey ground (rock, roads). Off on a phone
  (src/core/features.js meadowGround; ?meadow=0 or 1).
- What: three kinds by a wetness field (wet sod, moist bunchgrass, dry turf; cured to straw by the season), ez-tree's patch mask as
  soil gaps, the tufts' and hummocks' mottle faded by the pixel's footprint, the panicles' tan from low, a sheen along the wind and
  gust bands travelling downwind at 0.8 of the wind's speed (Frame.wind), a backlight against a low sun. No texture, no draw.
- Judged on the air scene `meadow` (the Upper Truckee marsh from 150 m) and its golden v2-air-meadow.
