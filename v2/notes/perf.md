# v2 notes: Budgets and MSAA

Moved verbatim from `v2/README.md` on 2026-11-23 (refactor round 3 D1). The map is `v2/README.md`; the section list is `INDEX.md`.


## The air pack and the air budget (2026-12-13: living/airPack.js, airScene.js, plugins/glider.js; ui/airLoading.js; engine/quality.js; tools/air-pack.mjs, air-budget.mjs)

Air mode (the glider) is allowed its own load, behind a loading screen, in exchange for frame targets.

- **The air pack** is the glider's chunk and the files only it imports. Sail and a phone never fetch it. `loadAirPack` imports it and
  tries again after 0.5, 1.5 and 4 s when the line drops (a chunk error); any other error is final. `tools/air-pack.mjs` reads a build's
  chunk graph and sums the pack's files: the target 12 MB, the ceiling 25 MB (the gate's `air-pack` lane fails over it). On the first
  build: 5 files, 0.40 MB raw, 0.12 MB brotli.
- **Launch timing** runs on the production bundle. Run `npm run build:v2` followed by
  `LAKESHORE_STRICT=1 node tools/dist-smoke.mjs dist-v2 --air` on a quiet GPU. The first launch uses a fresh
  browser context with caching enabled. Both launches use the same 50 Mbit/s link and end when the veil lifts.
  The repeat must show zero transferred bytes for the flight chunk and models. Vite development reloads can
  revalidate every module, so they only cover behavior and recovery. The release gate and merges selecting
  `airPack.page` run both checks.
- **The air drape** (the aerial photo, `terrain.md`) is not in the pack: it streams after the glider is ready and never holds a
  frame. Its whole set is about 80 MB on disk (the ceiling `DRAPE.bytes`), but a flight fetches only the tiles its windows hold:
  the basin's 20 m tier first (24 tiles), then the windows round the eye ring by ring, the rest as the flight goes. On the GPU the
  drape is one array of fixed size (`drapeGpuBytes`: 626 MB, the base photo's two layers and the five tiers' windows with their
  mips), freed when air mode is left; a tile that leaves a window is cleared and its place reused.
- **The loading screen** sits inside the page's veil, which a glider pick lowers over the boat (engine/activitySwitch.js `covered`): the
  voyage line of the boot on the menu's navy, its caption (the chunk, the wing's compiles counted, the treetops, the launch; "The line
  dropped" while it retries), the bar of the boot (ui/loadBar.js, compositor-driven, never still). A pick whose pack is already in is
  over before 250 ms and shows only the veil. The compiles run there, paced, before the first frame of the glider (on a held-compiler
  page they ran under the home card already: `pipes.held`).
- **Leaving air mode** gives the wing's GPU buffers back (render/glider.js `free`: the meshes, the wires, the instance, the motes, the
  pilot's); its pipelines stay. The next pick makes them again on its first frame.
- **The air scenes** (`?airscene=forest|lake|emerald|town`, with the scene's own start and hour: `airQuery`): the forest at 100 m
  oblique at golden hour, the lake from 800 m on the west shelf at noon, Emerald Bay from 300 m at golden hour, South Lake Tahoe and
  Stateline from 600 m. Each is a level path at the scene's speed; the craft flies it and the camera is the path's eye. They are the
  golden frames `v2-air-*` and the budget's paths.
- **The budget harness** (`node tools/air-budget.mjs [--browser safari] [--off forest]`) serves the build with the frame recorder of the
  Safari profile as the first script, flies each scene 30 s and reports the median, the 95th percentile and the frames over 33 and
  100 ms. `--off` flies the same path again with those scene draws dropped (`__velia.setLayers`), then all again: a layer's cost is the
  difference. `--gpu` asks the page for its GPU timer (`?gputime=1`) and adds the GPU's work a frame (median, p25, mean); with
  `--off` a last run flips the layers every 400 ms and books the work to each side, the A/B under the same GPU clocks: a layer's
  cost under the display's 60 Hz cap, which the frame intervals cannot show.
  `v2/tests/pages/airFrames.page.mjs` fails a scene with a frame over 100 ms once it has loaded.
- **The quality ladder's air steps** (`createAirSteps`, the page's `AIR_STEPS`): a from-above layer registers the one thing it can give
  up (in order: the cars, the far forest's texture, the canopy map's size, the buildings' range, the tree density). Two slow windows
  give up the next live one before a level; back at the top level the calm takes them back in the reverse order.

- **The towns' land-use map** (render/towns.js `loadLand`, `dropLand`, towns/format.js `RASTER.TOWN` and `joinMasks`, towns/wgsl.js;
  the bake tools/v2-town-bake.mjs from data/geo/south-town.json): South Lake Tahoe and Stateline at 4 m a texel (9.7 × 10.9 km), byte 0
  the streets', the runway's and the taxiways' share of the texel, byte 1 the paving's (car parks, the apron, a commercial block's
  footprint and 9 m round its walls; a house's footprint at `TOWN_FOOT`, 0.3: kept out, never painted). Each texel is the mean of 4 × 4
  samples whose own shares are exact (a road's by its distance to the line, a ring's by its area), so an edge's coverage runs smooth
  along it. 1.27 MB gzip, 17.6 MB on the GPU joined after the towns' mask (27.1 MB in all in air mode, 9.5 MB in Sail). Fetched with
  the first glider made (a phone never: no far towns) and at each entry to air mode, streamed in at 1 MB a frame and bound whole; a
  capture primes it. Air mode left drops it: the base mask streams back in, is bound, and the joined buffer is destroyed 1 s later
  (the file's bytes stay in memory for the next entry). Sail never fetches it (`townLand` page test).
- **What it does**: the ground paints the streets in aged asphalt and the lots in grey paving (read by the pixel's short footprint,
  so a street seen along its length from a wing keeps its width; near the eye, where a texel spans more than a pixel, level 0 read by
  the cubic B-spline, 16 texels, its 0.5 line a pixel-wide ramp: a kerb wanders about 0.05 m round its true line, bilinear's 0.15 m;
  the plain mean once a texel is under a pixel), the runway's markings in the shader (towns/format.js `RUNWAY`); the terrain's later
  layers (the cover's forest floor, the air floor, the low shore's grade, the far canopy) keep off paving (`twPaved`); the forest keeps
  off a car park and every footprint by the raw share (`twKeepOut`, the JS twin `keepOut`).

## Safari: MSAA, compiles and the measured quirks (2026-12-12: engine/msaaProbe.js, engine/loadQuirks.js; main.js, src/core/features.js)

Measured on an M5 Pro, Safari 27.2 against Chrome 158, one production build, 1440 × 928 at DPR 2.

- **Safari shades every sample at 4x MSAA.** A blended full-screen draw: 12 ms at 1x and 44 to 53 ms at 4x in Safari; 10 and 9.4 ms
  in Chrome. A shader with no inputs at all costs the same 4x: no WGSL construct causes it, and none avoids it. The scene at L0 MSAA 4
  ran 118 ms a frame (the water most of it); the ladder then dropped Safari to L1 at 0.6x or L2.
- `engine/msaaProbe.js` times that draw at 1x and 4x on the page's own device (about 15 ms of GPU work in Chrome, 60 ms in Safari)
  and keeps the fastest run of each (work queued ahead of a run pulls the ratio toward 1). A clear reading is stored per GPU:
  per-sample (3 or more) for 14 days, per-pixel (under 1.5) for 1 day; a reading between is used for that load only. At 2 or more
  the profile's `msaa-per-sample` quirk is set and `sceneMsaa` draws every level at 1x: one sample count, so no second count's
  pipelines are built and no MSAA switch happens in play. Safari then holds L0 at 5.3 Mpx and 60 fps. Never in a capture, on a phone (it starts at 1x) or with `?msaa=`.
- **Safari's compiles hold the page's thread when its shader cache is cold.** The first frame's set took 18 to 20 s, and after it
  each batch of four froze every frame for 1 to 4 s (about 70 s of compiles in all). With a warm cache none of it shows.
  `createHeldWatch` (engine/loadQuirks.js) reads a frame interval over 600 ms while the build runs as the `held-compiler` quirk:
  `compileCover` then keeps the home card up until every group of the order is built (the glider's too, via its `pipes.held`
  anchor), with the card's ceiling at 120 s, and the ladder holds its settle meanwhile (the compile frames read 200 ms). The card's
  shader count and its bar read the same groups as its wait (`coverGroups`, `coverCount`), and the shaders then take 80 % of the
  bar (`coverWeights`, ui/loadLines.js; the bar's glide follows the raised ceiling), so a cold card counts its compiles to the end
  instead of standing at N/N. `v2/tests/pages/compileCover.page.mjs` checks both quirks on the live page (forced by `?profile=quirks:`).
  One lane or four: the same total; four keeps it as it was.
- The instruments' canvas uploads cost 1.6 ms a call in Safari while its GPU was saturated at 4x; at 1x they cost 0.45 ms a call.

## The post anti-aliasing (2026-12-17: render/resolve.js, render/smaa.js, engine/frame.js; main.js, src/core/features.js)

- **The tone resolve** (`hdrResolve`): where the scene draws at 4x (L0-L1, a desktop or a tablet, not the msaa-per-sample path) and
  the frame is at most 3.4 Mpx, the scene pass stores its 4 samples (storeOp 'store', no hardware resolve) and the `resolve` pass
  averages them weighted by 1 / (1 + max channel x exposure) into the resolve target every later pass reads. A larger desk frame
  (DESK_MAXPX) keeps the hardware resolve. ?hdrresolve=0 is the A/B.
- **SMAA 1x** (`postAA`): where the scene draws at one sample (an iPad at Battery, the msaa-per-sample desk, any L2-L3) the composite
  writes the 'ldr' target (the swap chain's format) and the `smaa` pass (edges, weights, blend) writes the swap chain. Luma edges at
  0.1, 16 search steps, corner rounding 25 %, no diagonal search. The blend never darkens a highlight (every channel at or over
  0.8): the dusk path's sparks at Battery keep their count (265 of 2-60 px against 276 with ?postaa=0; 215 when the blend dimmed them). The tables: the 1x orthogonal 80 x 80 part of the area table and
  the 66 x 33 search table (render/smaaTex.js, 20 KB of base64). A phone only with ?postaa=1; ?postaa=0 is the A/B.
- **Cost**, own-share GPU medians (headless Chrome, M5 Pro, ski-run 13:00, 240 frames a run, ABBA; load average 10-15 from other
  work): the resolve pass 0.09 ms at 1280 x 720 and 0.22-0.31 ms at 1920 x 1080; the scene pass's stored samples add about
  0.35 ms at 1080p (9.56 against 9.91 ms, 8 runs, inside the noise). SMAA 0.08 ms at 1280 x 720, 0.12 ms at 1920 x 1080. The
  composite unchanged (0.05 and 0.10 ms). A phone's frame graph has neither pass.
- **The grade LUT at 16-bit float** was measured and not taken: a clear dusk sky (ski-run 20:12, 1920 x 1080, ?dither=0) has the
  same plateaus with the 17^3 LUT at rgba8unorm and at rgba16float (mean run 4.21 against 4.23 px, 22 steps a column in both,
  sky pixels at most 1 level apart); the steps are the 8-bit output's, which the dither breaks.

## The chart following the boat (2026-12-04: ui/chart/chartFollow.js, liveChart.js, windStreaks.js, engine/frameDriver.js)

The in-play chart used to redraw and lay its names out on every frame while it followed her, and the Wind row's grid sampled
640 points every 0.5 s in one slice. Now one policy (`chartFollow.js` `FOLLOW`) decides: between redraws the drawn layer (the
chart's canvas and the streaks' over it) slides by the view's offset (a CSS translate); a redraw comes when that offset or the
boat's own motion on screen passes 0.5 px or she turns 0.02 rad, at most 10 and at least 4 times a second; the names keep
their layout and slide with the map until it has moved 24 px, at most twice a second. The wind grid is sampled again only when
the view moves 20 px, zooms or resizes, or the wind at three of its sampled nodes changes 1 m/s, in slices of 0.5 ms. Where its nodes
are over 500 m apart, only a node with water within one node spacing takes a sample (about 170 of the 640 over the whole lake), and
the three nodes' mean wind must change (a gust is smaller than a node there). A cold sample gives way between terrain tiles once its
slice has run 3 ms (12 ms until the first field has a dozen nodes; `WindField.sampleWithin`), so no slice builds a dozen tiles at once;
the first fill takes a slice on every frame, later ones on the streaks' frames; the streaks run at
20 to 30 Hz by their drift on screen (`loopHz`). The chart's loop and the streaks' run on the page's frame driver
(`display`), so a page test measures them on the test clock. The chart's labels (the knots, the scale, the title block) are
sprites: a text draw on the chart's own canvas costs 3 to 7 ms now and then. The host's size is read after a ResizeObserver
says it changed, the touch policy at most twice a second, the edge pan's only while a pointer is on the map.

Measured with `liveChart.page.mjs`'s follow cases (30 s of test frames at 30 fps under NAV, 5.6 kn, the chart open in play,
1280 × 720), ABBA at load 8 to 21 on the M5 Pro Mac:

| | Before (game speed 1 · 2) | After (game speed 1 · 2) |
|---|---|---|
| Redraws | 900 · 900 | 116 · 117–119 |
| Name layouts | 900 · 900 | 2 · 3 |
| Name builds, row builds | 1, 1 | 1, 1 |
| Chart frame p95 | 1.2–1.3 · 4.3–4.4 ms | 0.5–0.6 · 0.5 ms |
| Draw p95 | 0.7–0.9 ms | 0.7 ms |
| Wind samples | 37 760 · 37 760 (59 fields) | 5 760 · 10 880 (9 · 17 fields: gusts) |
| Longest wind slice | 8.5–9.4 ms | 0.5–0.8 ms |
| Streak frames | 900 (30 Hz) | 900 (30 Hz at 17–20 kn) |
| Chart hidden, 10 s | 0 work | 0 work |

A cold sample can still run past its slice: `src/sim/wind.js` builds a lee tile the first time a 5° bin is read in a tile
(2 to 30 ms for one sample, mostly at the chart's first fill). The page test gates the slices' p95, not their maximum.

## Look trims from the performance round (2026-11-29: render/night.js, ui/chart/liveChart.js, ui/chart/mapScreen.js)

Three trims the 2026-11-28 round found, each a slight look change. Measured on the M5 Pro Mac, headless Chrome, the built page,
3024 x 1720 (1512 x 860 at DPR 2), `?gputime=1&gov=0`, ABBA page loads against main, load average named (it swung 3-50).

**The entrance map glides at 'medium' filtering.** The loading card's map zooms into the pin for 0.9 s while the card fades; a
zoomed-in crop was filtered 'high' every frame of it. Now `chart.setView({ smoothing: 'medium' })` (the entrance's zoom-in only,
`ZOOM_IN_SMOOTHING`) holds 'medium' while that glide runs; the frame it settles on is drawn 'high' again (`stats().smoothing`).
Slow frames (> 20 ms) in the 1.2 s after ENTER, a fresh context per load: quiet (load 5-18) main 19 / 25 / 24 / 23, the trim
0 / 0 / 23 / 21 (the last two at the load's peak); busy (load 14-44) main 24-26 (median 25), the trim 1-27 (median 17); again at load 6-7: main 23-26, the trim 0-8 (median 8). The
median frame interval over the zoom 33.3 -> 16.7 ms both times; the scene's GPU work meanwhile 26.8 -> 17.8 ms (the 2D canvas
shares the GPU). The map canvas mid-zoom (350 ms in): 26.9 % of pixels differ, by 2.0 levels on average, 0.8 % by more than 8.

**No town streak in the first 20 m from the eye** (`STREAK_NEAR`: `nearM` 20, `fadeM` 6, `nearK` 0.5; `streakCut`,
`streakFade`). The strip starts at the cut and the light fades in over the next 6 m (no start line). In the follow camera the
eye is 11 m behind the boat's centre, so the cut ends about 3 m past the bow. A close, high lamp whose bright part is nearer keeps
it: the cut is never past half its mirror point. The nav lights and the race marks keep their whole streak.

**The south's facade lamps merged for the streaks** (`STREAK_MERGE`: one lamp a 15 m x 15 m x 13 m cell; `streakLamps`).
855 lamps -> 401, each standing for m lamps (its colour's luminance: the mean colour at unit luminance x m), at their mean place
and mean switch-on elevation, merged only with lamps of the same size. The shader (mode 4, its own small list and draw) gives a
merged lamp m x the intensity and keeps the cut and the soft shoulder per lamp, so it is exactly m lamps at one point: the total
light is kept (tests/night.test.mjs: energy and summed intensity to 1 %). The lamps on the shore are still drawn one by one.

| Ski Run 21:00, GPU work (median of loads) | main | after | per pair |
|---|---|---|---|
| final, 6 rounds, load 12-25 | 38.1 ms | **13.9 ms** | -19.4 |
| first, 4 rounds, load 18 -> 7 | 49.0 | 22.8 | -25.1 |

The split (one round-robin of 10 builds, 4 rounds, load 3-50; GPU ms, then the look against main at 3024 x 1720: pixels
changed, by more than 8 levels, the largest change):

| build | GPU | look |
|---|---|---|
| main | 43.1 | – |
| cut 10 m | 25.5 | 1.9 %, 0 %, 4 |
| cut 15 m | 18.7 | 3.9 %, 0.5 %, 37 |
| **cut 20 m** | 14.5 | 5.6 %, 1.1 %, 44 |
| cut 30 m | 18.0 | 7.7 %, 1.7 %, 120 |
| merge 15 x 13 m only | 31.5 | 4.0 %, 0 % (0.1 % over 2), 20 |
| merge 25 x 19 m only | 23.4 | 5.1 %, 0.07 %, 46 |
| **cut 20 + merge 15 (shipped)** | 12.6 | 7.2 %, 1.1 %, 43 (mean 4.4 levels; mean luma 43.44 -> 43.28) |
| cut 20 + merge 25 | 12.7 | 7.7 %, 1.1 %, 46 |

20 m is the knee (30 m buys nothing more and starts to show); past the cut the merge adds about 2 ms, and a bigger cell saves
nothing more for more change. What changes: the faint near tail of the hotel's reflection under the boom ends a little further
out. The marina at 20:30: 11.0 -> 10.9 ms, 0 pixels differ (the sun at -0.9 deg, no streak in view). Ski Run at 20:12 (the sun at
+2.1 deg, the south's lamps switching on): 0.8 % of pixels by up to 19 levels (the merged lamps' mean switch-on). One draw more.

## Performance round (2026-11-28: render/night.js, engine/governor.js, main.js)

Measured on the M5 Pro Mac, headless Chrome, the built page (`npm run build:v2` served as a visitor sees it), 3024 x 1720 (a
14-inch MacBook's full window at DPR 2) and 3840 x 2160 (a desk page's 8.3 Mpx cap), `?gputime=1&gov=0`, ABBA page loads with the
load average named.

**The night streaks were the one big cost.** Each town lamp's glitter streak was one quad from about 4 m off the bow to the
shore, up to 40 m wide near the eye. Off Ski Run after sunset 660 of them overlapped into 200 screens of fragments a frame:
40-46 ms of GPU work at 3024 x 1720 (16-23 fps; 59 ms at 3840 x 2160), against 8-10 ms in daylight. Almost all of it was
rasterising and blending zeros (a constant fragment cost 31 ms, a discarding one 33 ms). Now the drawn strip is only the part of
the quad the fragment can light (its 6-sigma cut across the column, with the pixel's footprint), three cross-sections drawn
indexed (6 vertices, as the quad), and the fragment rebuilds the quad's own uv, so the light is the same pixel for pixel (float
noise: 0.38 % of pixels by 1-2 levels at Ski Run 21:00). Ski Run 21:00: 44.2 -> 27.9 ms quiet; 74.5 -> 49.9 ms under another
browser's load. `streakCover`/`streakStrip` are the JS twins (tests/night.test.mjs checks the cover and the near-end width).

**The governor (engine/governor.js).** A window's cost and interval are means without the samples over 3x the window's median
(hitches: a pipeline built, a texture landed, a GC). The page holds its cuts (`hold()`) with the loading card up, for
`GOV_SETTLE_MS` (3 s) after the card lifts or a pipeline is built, and while the terrain and the models stream; raises still
count. Without a GPU timer the pixel share is null (it was booked as 0 ms: `null >= 0` is true), so the 75 % rule applies. On a
desk trace with a 150 ms stall every fifth frame for 12 s the old governor cut to 0.60x and took 21 s to come back; the new one
holds 1x. `gov.state()` adds `held` and `heldWins`.

## Wall-time budgets in the tests (2026-11-25)

A time limit in a fast test reads the machine's load as much as the code (load average 20-45 on this Mac failed the forest pick, the long-route planner and the wind texture with the code unchanged). So every wall-clock limit goes through `budget(value, limit, what, unit)` in `tests/helpers/budget.mjs`: the test's correctness part always runs; the limit asserts only with `LAKESHORE_STRICT=1` (run it on a quiet machine: `LAKESHORE_STRICT=1 npm run test:v2`); otherwise one line (`time: ...` or `over budget, not gated: ...`) is logged so drift stays visible. A budget about work done is a count, asserted always (the forest pick: 1000 < box tests < 5500; 3982 on the desktop set on 2026-11-25). `tests/budget-lint.test.mjs` fails a test file that asserts on a clock read, or times with `bestOf` without importing `budget`. The page suite has the same switch (`--strict`).

## The system stats (ui/perfHud.js; its button and plate in ui/keyHelp.js; main.js)

The stats button (a small bar chart, directly above the keys panel's H button, the same glass) opens the numbers in the keys panel's
place and style, one panel at a time, no key, only where the keys panel is (a desktop keyboard; never a phone or a capture). Rows: FPS
over the last ~1 s; the frame's mean interval; the worst interval of the last 5 s; GPU time where the device has the timer; the level
and the governor's scale ("L1 · 0.85×"); draws; triangles; the GPU memory tally (engine/device.js); the device (the adapter, short).
**Closed, it costs nothing**: `tick` returns at once (no meter, no read, no paint). Open, the frame feeds a ring of twenty 250 ms
buckets (typed arrays, no allocation; a fresh ring at each open) and the text is rebuilt at 3 Hz, each cell written only on a change.
The open frame's part measured 0.009-0.015 ms on the M5 Pro Mac (the old overlay's meter, the same code). Tests:
`v2/tests/perf-hud.test.mjs`, `v2/tests/keyHelp.test.mjs`, `v2/tests/pages/perfHud.page.mjs`.

**Colours (2026-11-25; `PERF_LEVELS` in ui/perfHud.js).** Three calm levels, never flashing: cream (normal), amber (watch), a soft
coral rgb(240 140 120) (a problem; not the port red). An amber or coral value starts with a small ▲ (colour-blind safe). A line
changes colour only once its new level has held 1 s (a value at a threshold keeps its colour).

| Line | Cream | Amber | Coral |
|---|---|---|---|
| FPS (and the frame) | ≥ 50 fps | 30–50 fps | < 30 fps |
| Worst frame (5 s) | ≤ 50 ms | 50–100 ms | > 100 ms (a stutter) |
| Quality | L0 at 1.00×, or a level the player or URL holds | the governor lowered the level or the scale | L3, or scale < 0.7× |
| Draws | ≤ 400 | > 400, or a pipeline built after the load settled (the count held 10 s), for 5 s | > 700 |
| Triangles | ≤ 6 M | > 6 M | > 10 M |
| GPU memory | ≤ 1.5 GB | > 1.5 GB | > 2.5 GB |
| GPU time (where the device has the timer) | ≤ 16.7 ms | > 16.7 ms | > 33 ms |

Typical today (M5 Pro Mac, headless Chrome, load average about 15; Sail at 13:00 at 1280 × 720 and 1920 × 1080, and Regatta): 52–60
fps with a busy machine's dips, the worst frame 18–35 ms once loaded (110–320 ms in the first 10 s of the load), L0 at 1.00×,
194–248 draws, 1.1–2.0 M triangles, 233 pipelines (settled about 10 s after the first frame), 706–783 MB. All cream; no threshold
needed moving.

## MSAA live (BACKLOG-v2 #31, 2026-11-14: engine/pipelines.js, frame.js, quality.js, diag.js; main.js, render/forest.js)

Before: MSAA sized every scene pipeline, so a ladder step across L1 ↔ L2 listed "MSAA" as pending until the next load
(a phone that settled from L1 to L2 kept MSAA 4 all session). Now the ladder moves MSAA live, both ways, with no hitch.

**The design: the second set built async in the background, the switch only once it is built.**
- **The registry holds each scene pipeline per sample count** (`createPipelineRegistry(device, { msaa, counts })`). A
  pipeline whose `multisample.count` is the start count is declared at every count (the descriptor copied, the count
  moved, alpha to coverage only above 1). The two whose shader or layout changes with the count are declared as a function
  of it: the forest's cards (alpha to coverage vs a plain cut) and the bow tonemap (it reads the multisampled depth or
  not; its bind group layout per count). Every shader module is made at load; only the pipelines wait.
- **The load builds the start count only** (`buildAll`): 82 pipelines as before (44 render, 38 compute). 35 are per count.
- **`buildCount(n)`** builds the other count's 35 with `createRenderPipelineAsync`, the one build allowed after the first
  frame. Nothing waits on it: the frame keeps drawing with the active set. A live page starts it once the ladder's settle
  is in (≈ 6 s); a step whose count is not built starts it at once (a pinned page, Setup's hold). A capture and a URL
  `?msaa=` declare one count (the goldens build exactly what they did).
- **The rule stands:** `use(n)` (the registry's active count) is refused, loud and counted as late, unless every scene
  pipeline at `n` is built; `get()` of an unbuilt set throws as before. No shader is built synchronously in play.
- **The switch** (`createMsaaSwitch` in quality.js, pure; `msaaSwitch` at the top of `drawFrame`): on every level step the
  level's count is wanted; once `ready(n)`, between two frames, the registry moves to `n` and the frame graph remakes its
  targets at `n` at the backing's size (`graph.setMsaa`, the composite's bind group with them). That frame's scene pass
  clears and draws every pixel, so no frame shows stale targets and none is skipped. The governor's windows restart (its
  scale kept); the ladder's own hysteresis (two slow windows at the floor down, 60 calm windows up, 10 s cooldown, twice
  the calm after a failed step up) decides the steps.
- Rejected: **both sets at load** (+35 pipelines before the first frame: +20 to +40 ms on a warm shader cache, ≈ +0.5 s on
  a cold one, for a switch most sessions never make); **building on demand only** (the switch would wait ≈ 0.5 s on a cold
  cache at the moment the ladder needs it, a struggling phone first).
- `__velia.quality.state.msaa`: `{ now, want, counts, ready, background, switches }`; each switch records `ms` (the targets
  remade), `cpuMs` (its whole frame), `dtMs` (its rAF interval), `gpuMs` (its GPU work, by its timestamps' tag) and
  `gpuBeforeMs`. `__velia.quality.prebuild()` builds the other set now. The panel's DPR line reads "MSAA 4 → 1 (building)"
  while a set builds; `stats().pipelines` adds `perCount`, `counts`, `background`.

**Costs (the M5 Pro Mac, headless Chrome; "Mac" 1440 × 900 at DPR 2, 2332 × 1458 = 3.4 Mpx, pinned L0; "phone" 390 × 844 at
DPR 3, 569 × 1231 = 0.70 Mpx, pinned L2; a fresh browser per load, 3 loads; the phone profile is the Mac's GPU at a phone's
size, not a phone):**

| | Mac | phone profile |
|---|---|---|
| Load: pipelines built before the first frame, before → after | 82 → 82 | 82 → 82 |
| Load: pipeline build ms, before (3 loads) | 868 / 2232 / 84 | 885 / 83 / 82 |
| Load: pipeline build ms, after | 87 / 121 / 131 | 120 / 90 / 127 |
| Load: first frame ms, before (3 loads) | 1712 / 3046 / 832 | 1661 / 837 / 807 |
| Load: first frame ms, after | 868 / 1061 / 1412 | 1367 / 832 / 1479 |
| Load: both sets at load (rejected), build ms | 729 / 157 / 146 | 109 / 103 / 93 |
| Background build of the other set (35 pipelines) | 496–505 ms first seen, 7–10 ms warm | 460 ms first seen, 7 ms warm |
| Worst frame interval while it builds | 16.8 ms (47 frames) | 16.8 ms |
| GPU memory (the tally), MSAA 4 → 1 | 700 → 558 MB | 274 → 244 MB |
| Steady GPU work, MSAA 4 (3 loads, median and range) | 7.03 (5.56–8.12) ms | 2.95 (2.14–3.58) ms |
| Steady GPU work, MSAA 1 | 5.67 (4.90–5.87) ms | 1.62 (1.22–1.95) ms |

The switch frame (`msaaLive.page.mjs`, 1280 × 720 at L0 ↔ L2): the targets remade in 0.0–0.2 ms, the whole frame 1.3–1.6 ms
of CPU, its interval 16.6–16.7 ms; its GPU work 4.56 ms going 4 → 1 (the frame before 5.37 ms at L0's pixels) and 3.42 ms
going 1 → 4 (the frame before 1.94 ms). Load times swing with Chrome's and Metal's shader caches (the first load that meets a
shader compiles it, 0.9–2.2 s; later loads read it back in ≈ 85 ms): the load is unchanged by this work within that noise
(the same 82 pipelines; 2 extra shader modules made, not compiled into pipelines). The tally counts textures and buffers,
not the driver's pipeline objects; the second set's pipelines are not in it.

Tests: `v2/tests/pipelines.test.mjs` (per-count declare, the start count at load, `buildCount` after seal, `use` refused
until built, a failed background build loud), `quality.test.mjs` (the ladder steps L1 → L2 → L1 across MSAA through the
switch, its hysteresis), `pages/msaaLive.page.mjs` (the live page: background build and two live switches with no frame
over 50 ms and none lost, a step before its set is built, the ladder's own prebuild, a capture with one count),
`pages/diagQuality.page.mjs` (a live step to L2 now lands MSAA 1).

## Budgets (the speed pass, measured 2026-11-13 evening on the M5 Pro Mac, headless Chrome)
Goal: 2560 × 1600 at or under 8.3 ms at every main pose, no visible look change; phone-shaped frames well
under 16.7 ms. **Met at every pose.** Method: `tools/v2-perf.mjs`, one page on main (7be7b754, served from an exported
copy) and one on this branch in the same browser, the same pose, 5 rounds of 240 frames each, the pages interleaved ABBA;
the per-pass medians of each round, then the median of the rounds and their range. The GPU was shared with other sessions
(load average 4–6, one other Chrome rendering): a single page drifted 15 → 45 ms within an hour, so the per-round
difference is the honest number. `?maxpx=5e6` so 2560 × 1600 is native.

| Pose (2560 × 1600, against main 7be7b754) | main | this branch | Δ per round (range) | this branch alone (one page) |
|---|---|---|---|---|
| Sail start (follow camera, 13:00, wind 3) | 15.55 ms (15.02–16.13) | **5.26 ms** (5.14–5.35) | −10.28 (−9.88 to −10.87) | 6.73 (5.76–7.40) |
| cam A, 13:00 | 10.77 (10.49–11.02) | **4.10** (4.05–4.22) | −6.66 | 5.08 |
| cam B, 13:00 | 8.98 (8.21–9.75) | **3.70** (3.23–3.84) | −5.18 | 4.16 |
| cam I, the island, 13:00 | 10.09 (8.28–10.35) | **4.02** (3.44–4.13) | −5.97 | 4.32 |
| follow camera, 18:45 | 17.33 (16.45–19.13) | **6.36** (5.87–6.56) | −11.42 | 6.63 |
| night, 21:36 | 12.25 (12.01–12.88) | **4.74** (4.58–5.12) | −7.56 | 5.22 |
| storm peak (150 s) | 14.12 (13.22–14.88) | **5.13** (4.83–5.43) | −8.70 | 8.03 before its own lever |
| rainbow (240 s: the bow shows, the depth is stored) | 13.54 (10.79–18.93) | **6.34** (6.22–11.2) | −6.98 | – |

**On the new trees (main f3a29fa9 merged in, 19:40, 3 rounds, the same method):** Sail start 17.51 → **6.16 ms**
(Δ −11.39, −10.95 to −11.63); cam A 12.44 → 4.37; cam B 8.88 → 3.40; cam I 9.17 → 3.59; 18:45 16.07 → 5.29; night 11.13
→ 4.09; storm peak 13.86 → 4.50; rainbow 12.26 → 5.86. This branch alone (one page, 5 rounds): 5.53 / 4.63 / 3.68 / 3.98 /
5.96 / 4.69 / 4.46 / 5.62 ms. The new forest by `--layers` on this branch: 0.35 ms at cam A, 0.50 at cam B, 0.29 at
18:45, under the noise at the Sail start (the old cards were ≈ 1.0 ms). 1280 × 720 against the new main: Sail start 11.12
→ 5.60 (a loaded run; 2.9 alone), cam A 5.75 → 2.38, cam B 4.66 → 2.31, cam I 4.13 → 2.11, 18:45 7.30 → 3.03, night 5.18
→ 2.37, storm 5.57 → 2.46, rainbow 5.31 → 3.45. Phone tier: 390 × 844 3.51 → **1.70 ms**; 780 × 1688 6.76 → **2.66 ms**.
Captures against the new main: 0.0004–0.18 % of pixels, ≤ 5 levels, 0 over the goldens' threshold.

| Pose (1280 × 720, before the merge) | main | this branch | Δ |
|---|---|---|---|
| Sail start | 6.56 (6.13–6.82) | **2.90** (2.69–2.94) | −3.67 |
| cam A / cam B / cam I | 4.79 / 4.33 / 4.58 | **2.43 / 3.51 / 3.53** | −2.35 / −1.02 / −1.15 |
| follow 18:45 / night / storm / rainbow | 7.50 / 5.68 / 6.27 / 4.82 | **3.33 / 2.89 / 3.76 / 3.48** | −4.18 / −2.85 / −3.25 / −1.35 |

Phone tier (`terrain=phone&touch=1`, the Sail start): 390 × 844 **3.42 ms** (2.79–3.87) against main's 5.12 (3.05–5.21);
780 × 1688 (a DPR-2 phone's backing) **2.92 ms** (2.63–3.16) against 6.57 (6.01–8.07). The Mac's GPU time; a phone's GPU
at 4–6 × slower puts these at ≈ 12–18 ms, so 16.7 ms holds at 390 × 844 and needs a phone measurement at full DPR.
Draw calls unchanged (38 at the Sail start); pipelines +1 compute (`cloud-blend`), 0 after the first frame.

**Where the time went (main, `--layers`: the scene's draws dropped one at a time in place, `__velia.setLayers`):** the
water's fragment was 60–70 % of the frame at every pose (Sail start: 12.2 of 18.0 ms), the terrain 0.2–1.9, the forest
≈ 1.0, the boat 0.2–0.8, everything else under the noise; the compute passes 1.4 ms in all (water-sim 0.9). Inside the
water (`?wx=` ablations on a scratch copy): the height lookup 37 %, the mirror's cloud taps 28 %, the anisotropic slope
sample 8 %, MSAA 4 12 %. And one cost no shader showed: the scene's multisampled depth written out of tile memory every
frame for the storm grade (it appeared as the composite pass's time: 6.9 of 15.6 ms).

| Lever (one commit each) | Saving (interleaved, the GPU's load at the time) | Look |
|---|---|---|
| `terrainHeight` unrolled: one bilinear function a slot, no switch inside the level loop (every user: the water, the terrain's vertex, the shadow, the mirror) | −24 % of the Sail start (41.5 → 31.4 ms under load) | 0.0008 % of pixels, 1 level (fma order) |
| the cloud key's cross-fade blended once a frame into a fourth layer (`cloud-blend`, after the march); every reader fetches one layer | −4.8 to −5.0 ms at the Sail start and 18:45 (−17 to −20 %); the blend itself ≈ 0.13 ms | ≤ 0.18 % of pixels (storm), 1 level: f16 rounding |
| the mirror's 5 cloud taps read by azimuth and elevation (`cloudAtUE`: no cos, sin, asin, atan2 a tap) | −0.8 ms | ≤ 0.008 %, ≤ 3 levels |
| the scene's depth stored only under a storm (`depthStore`: 'discard' otherwise) | −8.9 ms at the Sail start (21.9 → 10.6), −3.9 cam B | 0 px |
| the FFT's 8 stages an axis in workgroup memory (2 dispatches for 16) | water-sim 0.89 → 0.45 ms; −0.57 frame, −0.25 phone | 0 px (the readback too) |
| under a storm, the depth stored and read only while the bow shows (no bow: every bow term is 0) | −2.7 ms at the storm peak | 0 px (storm, rainbow) |

Tried and dropped (no saving, reverted): the terrain material's level loop unrolled the same way (0 px, no change); a
per-256 m-cell top-of-ground buffer to skip the water's height lookup where the lake is surely deeper than 60 m (the
Sail start, cam A and 18:45 look at Emerald Bay, shallower than that: no change); the height in the vertex stage (no
change, and 0.02–0.32 % of pixels moved).

**The goldens:** `npm run goldens:v2` passes against the blessed set with no re-bless (the largest, v2-morning 0.081 % and
v2-sail-13 0.077 %, are main's own drift against the references: this branch differs from main at those poses by ≤ 0.007 %
of pixels, ≤ 3 levels); `--twice` 0 px on all 23. **The flicker metric** (`tools/v2-flicker.mjs`, the M5c fixed pose,
main → this branch, tstd / jump): 13:00 1280 × 720 10.595 / 2.687 % → 10.594 / 2.686 %; 13:00 390 × 844 11.744 / 2.630 %
→ 11.743 / 2.628 %; 18:45 1280 × 720 27.482 / 6.452 % → 27.481 / 6.451 %; 18:45 390 × 844 19.378 / 5.735 % → 19.377 /
5.733 %: unchanged (the reflection's filtering was not touched).

**Hitches** (`tools/v2-hitch.mjs`: a live page at 2560 × 1600, `?gov=0`, a visitor's browser with the card up, the birds
on; 2 runs each; headless Chrome paces rAF on a timer, so the GPU and CPU columns carry the hitches):

| Moment | rAF worst | long tasks | CPU frame worst | GPU frame worst / median, this branch | main |
|---|---|---|---|---|---|
| ENTER, the first 300 frames | 16.8 ms | 0 | 2.5–2.8 ms | 7.0–10.2 / 6.2–6.9 ms | 15.9–19.2 / 14.0–16.5 |
| the cockpit folds (120 frames) | 16.8 | 0 | 1.1–1.2 | 7.2–8.6 / 6.4–7.6 | 15.5–19.5 / 14.7–18.3 |
| it unfolds | 16.8 | 0 | 1.2–1.3 | 7.1–8.7 / 6.3–7.3 | 15.3–19.5 / 14.0–16.0 |
| the view to the helm | 16.8 | 0 | 1.4 | 8.6–11.4 / 6.3–7.7 | 15.1–19.9 / 11.3–17.4 |
| back to the follow camera | 16.8 | 0 | 1.1 | 7.1–9.4 / 6.5–8.1 | 15.3–22.0 / 14.4–17.2 |

No frame over 33 ms, no long task, no pipeline built after the first frame. (The live page draws the cockpit too, which
the headless table does not.)

**The governor and the render scale (not used for the numbers above):** a retina MacBook's backing (e.g. 3024 × 1964 =
5.9 Mpx) is already capped at 3.4 Mpx by `?maxpx`'s default (≈ 0.76 of native a side), and the governor starts at scale 1
and cuts only on slow windows. Nothing was changed there. With the cuts above, native 2560 × 1600 (4.1 Mpx) fits the 120 Hz
budget, so the cap could rise toward native; the cost scales with pixels (≈ 0.75 ms a Mpx at the Sail start now: 2.90 ms at 0.92 Mpx, 5.26 at 4.1).

**Levers left, each a visible change (measured, not taken):** anisotropy 8 → 4 on the water's slopes −0.8 to −1.2 ms
(0.11–0.59 % of pixels over the goldens' threshold: grazing water), 8 → 2 −1.7 to −2.0 ms (0.4–2.2 %); MSAA 1 −0.8 to
−1.4 ms (0.25–0.42 %: edges and the rigging); the mirror's land taps 5 → 1 −0.7 ms and cloud taps 5 → 1 −2.2 ms (the
flicker returns: M5c's 1-tap 12.4 / 6.2 %); a coarser water mesh (K 110) −0.6 ms. The storm's bow frames still store the
multisampled depth (the rainbow pose 6.3 ms): a single-sample distance written beside the colour would take ≈ 1 ms more.

## Budgets (M3b, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, 60 frames, per-pass medians, two runs)
The boat's cost is v1's models (`?models=1`, the default) against M3's procedural hull (`?models=0`) at the same poses: the
follow camera at 13:00, v1's `cockpit-astern` close shot (the boat fills the frame: the worst case) and the 21 kn heeled
quarter view. Passes: boat-shadow, water-sim, sky-lut, aerial, scene, composite (the tile GPU books part of the scene's
fragments to composite: read scene + composite together). Run noise on the totals ≈ ±0.5 ms (the M3 note).

| Budget | M3b (models) | M3 (procedural hull, same night) | v1 (same pose) |
|---|---|---|---|
| GPU 1280 × 720, follow 13:00 | **2.56 / 2.61 ms** (shadow 0.10–0.11, scene + composite 1.60–1.62) | 2.29 / 2.74 ms (shadow 0.08–0.09, scene + composite 1.28–1.64) | 16.2 ms, 306 draws, 4.42 M tris |
| GPU 1280 × 720, close shot | **2.98 / 3.04 ms** (shadow 0.12–0.15, scene + composite 1.98–2.00) | 2.81 / 3.01 ms (1.55–1.71) | 13.0 ms, 315 draws, 4.43 M tris |
| GPU 1280 × 720, 21 kn quarter | **2.41 / 2.45 ms** | 2.64 / 3.36 ms | 20.6 ms, 211 draws |
| GPU 2560 × 1600 (`maxpx=5e6`), follow | **5.29 / 5.29 ms** | 4.98 / 5.37 ms | – |
| GPU 2560 × 1600, close shot | **6.17 / 6.46 ms** (scene + composite 5.17–5.26) | 3.86 / 4.94 ms | – |
| GPU 2560 × 1600, 21 kn quarter | **4.80 / 6.00 ms** | 4.21 / 4.80 ms | – |
| GPU phone 390 × 844 with the hands | **1.77 ms** | 2.13 ms (M3's table) | 8.8 ms |
| Boat triangles / draw calls (whole frame) | **76.5 k** follow (far LOD), **105.4 k** close (near LOD + cabin), 80.0 k quarter; frame draws 26 / 30 / 28 | 31.7 k; 19 draws | 4.4 M tris, 265–315 draws |
| Model bytes | **770,033 B** on the wire (gzip of the quantized copies; 1,801,844 B quantized; v1's 3,105,324 B raw: 24.8 %): hull 227,329, cockpit 421,277, hardware 80,136, wheel 41,291; max position error 0.068 mm | 0 (procedural) | 3.1 MB (+ KTX2 twins) |
| JS | `index-*.js` 292.0 kB raw, **109.8 kB gzip** (+8.4 kB: the loader, the material WGSL, the GPU side); the boat worker 15.5 kB raw / 6.4 kB gzip, fetched after the first frame | 101.4 kB gzip | 607 KB gzip |
| First load to a sailing boat | **1.51 MB** (1.40 MB terrain + 109.8 kB JS + 1 kB HTML): the models are not in it | 1.50 MB | ≈ 12 MB |
| Worst frame while the models stream (live, `tools/v2-stream.mjs`, 3 runs dev + 2 runs build) | **17.5–27.1 ms rAF interval**, worst CPU frame 1.8–2.9 ms, upload slice ≤ 1.3 ms, 12 upload frames, 0 long tasks, 0 pipelines after the first frame (24 at load; 27 with M5a's clouds) | ≤ 18.6 ms | – |
| First frame → the whole boat | **0.69–0.70 s** resident (worker: fetch, build 37–39 ms, image decode 43–46 ms; then 12 slices), + the 0.5 s dissolve | – (in the first frame) | the boat waits for its GLBs before ready |

## Budgets (M3, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, 60 frames, per-pass medians)
The boat's cost is read at one pose (the follow camera's eye at 13:00, pinned with `?campos/camlook`) with and without
the boat (`?boat=0`). Run-to-run noise on this GPU is ≈ ±0.5 ms on the totals (passes the boat never touches moved as
much between runs), so the per-pass deltas are the honest number: the shadow pass 0.07–0.12 ms, the scene's draws
+0.07 (2560 × 1600) to +0.5 ms (720p).

| Budget | Target | M3 measured | M2 (same night) | v1 (same pose) |
|---|---|---|---|---|
| GPU 1280 × 720, the follow camera 13:00 / 20:00 / 21 kn heeled | +1.5 ms over M2 | **2.74 / 3.03 / 3.46 ms** (boat-shadow 0.10, water-sim 0.72, sky-lut 0.05, aerial 0.18, scene 0.82, composite 0.71 at 13:00); the same pose with `?boat=0` 2.20 ms, with the boat 3.74 ms in another run (noise: its composite alone moved 0.63 → 1.08) | 1.81–1.90 ms (cam A/B) | 15.8 / – / 17.1 ms (4.4 M triangles, 265 draw calls) |
| GPU 2560 × 1600 (`?maxpx=5e6`), the same pose | +1.5 ms | **5.15 ms** with the boat, 4.81 without (+0.34: shadow 0.10, scene +0.00, the rest noise) | 3.51–3.85 ms | – |
| GPU phone-shaped 390 × 844 with the hands | – | **2.13 ms** (0.38 M triangles) | 1.34–1.38 ms | 8.8 ms |
| CPU sim a frame (the physics ticks, the float, the hands, the camera) | ≤ 2 ms on a phone | **0.1 ms p50, 0.2–0.3 ms max** on the Mac (the node test: 0.02 ms a frame on a flat sea; a 20 s settle 25 ms); a phone at 4–6× the Mac ≈ 0.5–1.5 ms | – | 3.4–3.7 ms whole-frame CPU p50 |
| CPU a frame, whole page | – | p50 0.7–0.8 ms, p95 1.0–1.2 ms (the sail refill ≈ 0.4 ms when the trim moves; the ribbons 0.05 ms; the model records) | p50 0.1 ms | p50 3.7 ms |
| First load to a sailing boat | ≤ 2 MB | **1.50 MB**: 1.40 MB terrain stage 0 (6 grids + 2 manifests) + 101 kB JS gzip + 1 kB HTML; the boat is in the first frame (no asset: procedural). The phone set's stage 1 (1.14 MB) streams after it | 1.40 + 45 kB | ≈ 12 MB desktop / 3.5 MB phone |
| JS | (M2 noted ≤ 80 KB) | `dist-v2/assets/index-*.js` 266.1 kB raw, **101.4 kB gzip** + the worker 1.8 kB: +56 kB gzip for v1's physics (src/sim/boat.js and its chain, the vessel profile), the spars and rig geometry, the wind field's full WindField, the hull builder | 122.8 / 44.8 kB | 1.98 MB / 607 KB |
| Worst frame in the first 300 after the boat appears (live page, `tools/v2-stream.mjs`, 3 runs full + 2 phone set) | ≤ 33 ms | **≤ 18.6 ms rAF interval** (16.7–18.6), worst CPU frame 1.4–1.7 ms, 0 long tasks after the first frame; first frame 110–113 ms from main.js's start, 156–162 ms from navigation | ≤ 28 ms | 120–280 ms stops (fixed earlier) |
| Pipelines after the first frame | 0 | **0** (20 built at load) | 0 (15) | 49 → 0 |
| Sailing parity, 60 s, v1's film contract on both (`tools/v2-sail-compare.mjs`: 16:00, 6 m/s from 200, the pilot on 251°) | – | max diff **heading 0.47°, speed 1.22 kn (mean 0.34), heel 1.2° (mean 0.25°), TWS 0.4 kn, position 5.3 m**; at 80 s v1 5.37 kn / 249.95° / 12.8° vs v2 5.47 kn / 250.24° / 13.1° | – | – |

## Budgets (M2, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, 60 frames, per-pass medians)
The M1 baseline was re-measured the same night on the same machine (its code extracted at ebd9a3b), so the deltas compare
like with like. Apple's tile-based GPU attributes part of the scene's fragment work to the next pass's timestamps, so
read the totals; the per-pass split is indicative.

| Budget | Target | M2 measured | M1 (same night) | v1 (same pose) |
|---|---|---|---|---|
| GPU 1280 × 720 | +2 ms over M1 | **1.81–1.90 ms** (cam A 1.90: water-sim 0.63, sky-lut 0.07, aerial 0.12, scene 0.58, composite 0.50; cam B 1.81; cam B 20:00 1.84; 21 kn 1.77) | 1.10–1.20 ms | 10.8–15.4 ms (cam A/B 13:00 and 20:00) |
| GPU 2560 × 1600 (`?maxpx=5e6`) | +2 ms; total ≪ 8.3 ms | **3.51–3.85 ms** (cam B / cam A) | 1.92 ms | – |
| GPU phone-shaped 390 × 844 | – | **1.34–1.38 ms** (0.36 M triangles) | 0.95 ms | 6.65 ms (cam B) |
| Terrain bytes before the first frame | ≤ 1.5 MB | **1.40 MB** (6 grids + 2 manifests); the rest streams: 11.11 MB desktop, 2.54 MB phone | – | ≈ 12 MB desktop / 3.5 MB phone before ready |
| Worst frame while streaming (live page, `tools/v2-stream.mjs`, 3 runs dev + 3 runs build) | no frame over 33 ms | **≤ 28 ms rAF interval** (17–20 typical in headless Chrome's 60 Hz loop), worst CPU frame 0.6–1.0 ms, main thread per landing ≤ 10 ms, 0 long tasks after the first frame; the stream ends ≈ 0.6 s after the first frame on localhost | – | 120–280 ms stops (fixed earlier) |
| Pipelines after the first frame | 0 | **0** (15 built at load) | 0 (10) | 49 → 0 |
| First frame | – | 104–143 ms from navigation (build and dev, localhost), stage 0 decoded in the worker during the pipeline build | 76–130 ms | – |
| JS at first load | ≤ 80 KB gzip | `dist-v2/assets/index-*.js` 122.8 kB raw, **44.8 kB gzip** + the worker 1.8 kB (+ index.html 1.9 / 1.0 kB); 0 dependencies | 75.6 / 29.6 kB | 1.98 MB / 607 KB |
| `dist-v2/` | no v1 assets | 12 MB: 11.1 MB terrain grids (both sets' heights, the cover grids), 125 kB JS | 77 kB | 216.8 MB |
| CPU a frame | – | p50 0.1 ms, p95 0.2–0.3 ms (the CDLOD selection included) | p50 0.1 ms | p50 2.0–2.2 ms |
| GPU memory, terrain | – | ≈ 130 MB desktop (heights 26 MB, normal + albedo maps 104 MB), ≈ 28 MB on the phone set | – | – |

## Removing repeated frame work

- Projecting cockpit controls consumes the latest pose. Rebuild world transforms once after a pose change. Keep the pending model upload until the renderer writes the buffer. A projection must never acknowledge that upload.
- Read the observed CSS height once during frame preparation. Boat detail and fleet level of detail use CSS pixels even when the backing buffer shrinks. Live feature queries evaluate the requested policy. Profile changes and mount transitions still refresh the published attributes.
- In the water vertex stage the original grid coordinates supply a single bed sample for damping, shore waves and visibility. A blocked ray stays blocked. The fragment stage keeps its own depth for the shelf, and the underwater path reads wave folds only when whitecaps can contribute.
- Forest elevation ranges survive camera movement. New source lists and terrain bounds merges invalidate them. Camera culling and distance tests still run every frame. The tree shader checks coverage after all texture gradients are available and before lighting.
- Wind direction and fill continue to evolve offscreen. A padded box around each swivel covers the full windsock. Only visible socks need new vertex positions. These meshes have no independent shadow pass.
- Boat ribbons keep side and index buffers until a line length or the number of lines changes. The model upload ends at the last occupied rival slot. Retained slots can leave holes during a fleet transition.

For comparisons use the same build settings, seed, backing size, graphics level and camera. Alternate the order of builds. Record CPU median and p95 separately from GPU work. Use the pass's own time for attribution because GPU intervals can overlap. Check forest streaming, cockpit picking after resizing, night reflections, underwater whitecaps and a turn back toward the launch.
