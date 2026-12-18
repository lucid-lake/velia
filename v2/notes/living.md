# v2 notes: The kayaks (the living lake)

Moved verbatim from `v2/README.md` on 2026-11-23 (refactor round 3 D1). The map is `v2/README.md`; the section list is `INDEX.md`.

## The kayaks (the living lake: living/kayaks.js, sim/kayaks.js, sim/lake.js, render/kayaks.js, render/kayak/*)

v1's kayakers on v2's engine, the owner's hero feature (seen close and clear from the boat; cheat on where and when,
never on motion). Every decision is v1's own pure code; only the drawing is v2's.

- **Who, where, how** (`sim/kayaks.js`, a port of v1's `src/kayaks/fleet.js` without three): v1's `planFleet` (the
  day's slots, the meetings timed from Sail's start), `kayakCount` on the day's wind (v1's `dayWind` habits, level 4 counts
  1.6 ×), the routes, the agent's hull model (`stepHull`), the minds (they see the sloop, predict her closest approach and
  give way), the contact and the wash (`kayakContact`, `wakeRock`, `drift`), the levels (`pickTier`, `capFull`, `lodFor`:
  phones get v1's low tier, 1 full paddler and 3 out), appear and leave only past 250 / 400 m from the camera.
- **The first pair** (`src/sim/kayaks/first.js placePair`): laid in the camera's view ≈ 26 m off the boat, ahead and to
  port, when play starts (a capture: after the settle, before the first frame; a live page: once the terrain is whole,
  the shore grids and the asset are in, and v1's `#lk-load` card, if any, has gone); full from the first frame they show.
  The skipper's line "Kayakers off the bow." once, through Sail's hint; "Too close" and the bump line as v1's.
- **The lake terrain** (`sim/lake.js`): v1's own builder (`src/sim/lake.js buildLakeOn`, the v2 seam: moved out of
  `src/sim/terrain.js` unchanged) over v2's height field and v1's shore-distance grids, finest first: the island and the
  bay (`island-d.lsh`, `bay-d.lsh`, 318 kB), then the lake-wide fallbacks, the basin (20 m) and the lake (64 m)
  (`basin-d.lsh`, `lake-d.lsh`, 516 kB): `terrain/levels.js SHORE_LEVELS`, streamed after the first frame, beside the
  terrain's stage 2, through `sim/shore-worker.js`; a build ships them. So the lake answers anywhere on the water, each
  grid blending into the next over 12 texels. The basin's grid was baked in its own 20 km box and reads up to 8.3 km too
  far where the nearest shore lies outside it (the north-east of the basin); `shoreSampler` eases those texels to the lake
  grid once, at build (`SHORE_REPAIR`, ≈ 87 k texels, ≈ 10 ms), so the blend never steps (v1 steps 7.4 km there). The
  tests: `kayaks.test.mjs` demands v1's `shoreDistance` to 1e-6 m over the bay and v1's island, mouth and places exactly;
  `shore-lake.test.mjs` v1's within 60 m lake-wide (0 m within 1 km of the shore), the bay unchanged and no step at a
  grid's edge.
- **The models** (`tools/v2-kayak-bake.mjs` → `assets/kayak/kayak.kyb.gz`, 1.5 MB gzip, committed; `render/kayak/asset.js`
  reads it): v1's kayak (a middle shell from v1's `buildShell` at rows 110, with v1's deck hardware and seat, 29 k
  triangles; v1's light shell past 90 m, 8 k), v1's mid-tier hull, torso, head and paddle, and the two UBC paddlers dressed
  as v1 dresses them (body with the painted clothes, PFD, hair, brows, eyes, cap, water shoes) with the held paddle: one
  24-byte vertex (snorm16 position, snorm8 normal, 4 slots, 4 weights, a material class and 3 class bytes). The bake runs
  v1's own three code in node (as `tests/kayaksLake.test.mjs` does); `--check` skins the asset against three's
  `applyBoneTransform`: within 0.7 mm.
- **The strokes** (`sim/kayak-clip.js`): v1's paddler run in node at 240 Hz per gait (rest, cruise, sprint, back, the two
  sweeps) to its steady state, its planted blade and its own pace, then one cycle at 96 phases (v1's own clip resolution):
  each of 67 slots (65 bones, the paddle, an identity) as a rotation, a translation and the figure's scale; per frame the
  phase rate and the hull's surge. Each cycle plays on a periodic C2 cubic spline through its frames (v1's `clipSpline`:
  the quaternion parts sign-aligned round the loop), so every joint's velocity and acceleration are continuous (32 frames
  played linearly judder: 19.5 hand zigzags a second in cruise, 39.8 in sprint). The bake also: makes
  each bone's roll continuous where v1's rig turned a forearm half a turn at a straight arm (a sprint's right forearm for
  4 samples, a back stroke's for 56–107: a candy-wrapper twist; no joint moves); smooths each cycle by a circular Gaussian
  (σ one frame, 2.5 for the neck and head: v1's sprint shook the head at ≈ 19 Hz) about each bone's own joint, the hands in
  the paddle's frame, each grip held at its own distance from the shaft. At run time the gaits are blended by the agent's
  weights at one phase (v1's `bakedAt` blend) about each bone's joint (a lerp of the translations blended about the kayak
  frame's origin), and in a blend each hand and its fingers are blended in the paddle's frame and put on the blended
  paddle, the arm reaching the hand by a two-bone turn (v1 solves the arms onto its blended paddle; blending the bones on
  their own let the hands leave the shaft by up to 49 cm in a cruise with a sweep). `createClips` solves the splines once
  (16 ms on the Mac). The reach solve runs in single gaits too so entering a blend cannot snap an elbow.
  Measure each limb on its own rigid transform. The blended elbow sets bend direction only, with an outward and
  downward bias when the pole approaches the wrist line. The solved forearm starts at the upper arm’s endpoint.
  Test both sides of each joint, since a hand can hold the paddle while the wrist separates from the forearm.
- **The blade held** (`sim/kayak-stroke.js`): a full kayak's stroke runs at its real speed. In the
  air the phase runs at v1's pace (the clip's rate); in the water at the pace that carries the clip's blade aft through
  the kayak frame, on the stroke's mean, at the kayak's speed plus 10 % slip (dz/dt = v · 1.1: the blade stays put in the
  world and the hull slides up to it; never under 0.3 m/s past the hull, so a start from rest slips, as v1's). The two
  blend by the blade's depth (a smoothstep from 1 cm over to 2 cm under), so the rate has no step and no lag. v1's force
  (F_peak · hold · the low-speed gain 1 + 2 (1 − v/1.15)^1.2) replaces the gait's mean force in the hull model
  (`m dv/dt = F − 7.5 v|v| − 6 v`); F_peak per gait (cruise 37.9 N, sprint 70.1, back −23.5, a sweep 11.5) is fitted
  (`tools/v2-kayak-motion.mjs --fit`) so a full kayak keeps the hull model's speeds (1.31, 2.01, −1.11, 0.86 m/s) and hands
  over to the mid tier at the same speed and phase. Its moment −F · x_blade (forward and back strokes; a sweep keeps the
  hull model's mean turn) kicks the bow 2.1–2.3° away from the blade each stroke; the hull rolls toward the blade on a
  spring (ω 6 rad/s, ζ 0.5, 0.03 rad at the full force) and dips with the pull (v1's floatFull: 3 cm, 0.01 rad per unit).
  Measured (`tools/v2-kayak-motion.mjs`): slip −9.4 to −10.2 % at 0.3, 0.6, 1.0, 1.33 and 2.0 m/s (was −394 % to +26 %),
  surge 7.2 % a stroke (v1's 7.5 %), 90 % of cruise after 4 strokes from rest.
- **The blade's wobble** (BACKLOG-v2 #45, 2026-11-14): the lock carried the blade at the stroke's mean speed, so inside a
  stroke the clip's own blade ran ahead of and behind its hold: 1.6–2.4 cm of wobble in the world (the blade's centre, after
  the steady slip's straight line) in cruise, 2.3–3.9 cm in the sprint. A per-frame lock removed it but brought back the
  sprint's catch jerks. Now the speed the pace locks to is the mean blended toward the clip's local speed (its mean over ±0.02
  of phase, floored at 0.8 of the mean) by each gait's share (`STROKE.local`: cruise, back and sweeps 1, sprint 0.25).
  Measured (`tools/v2-kayak-motion.mjs --brief --centre`; male / female): cruise 2.1 / 1.6 → 0.3 / 0.2 cm, cruise at
  0.6 m/s 2.4 / 1.7 → 0.2 / 0.2, sprint 3.9 / 2.3 → 3.3 / 1.7; the tip (without `--centre`: it also pitches about the
  centre, which no pace can hold) cruise 1.6 / 2.3 → 1.5 / 1.6 cm, sprint 5.4 / 3.5 → 4.6 / 2.9. v1's judder rule as
  played: 0 a second in cruise and the blend, sprint 0.4 / 0 (as before; ≤ 1 allowed); the slip −9.4 to −10.9 %, the hull's
  speeds 1.314 / 1.278 m/s (were 1.317 / 1.281). Test: `v2/tests/kayaks.test.mjs` "the held blade stays put" (cruise
  ≤ 1 cm, sprint ≤ 4 cm, the judder rule on the played strokes in every gait and blend).
- **The head and each paddler's own manner**: the head takes back 90 % of the hull's roll (waves,
  wash and the stroke's roll: it keeps 10 %, at the neck) and turns to the sloop (the mind's glances, v1's `setLook`, and
  the sloop watched while it is within 25 m and not more than 110° round), up to 75° each side, 40 % in the neck and 60 %
  at the head, eased in two stages (0.25 s). Each paddler (its slot's seed) strokes at its own rate (±8 %, with v1's slow
  ±4 % wander), its own reach (the upper body leant ±2.5° at the waist) and rotation (±10 % of the shaft's turn), the
  hands and the paddle moved with the body so the grips stay on the shaft; the blade's hold reads that body. The first
  pair's strokes correlate under 0.5 over 60 s (a test).
- **The drawing** (`render/kayaks.js`): `kayak-skin` (the full kayaks: the shell and the figure, 2 draws each, a 67-slot
  palette per kayak; the mid tier in one instanced draw with v1's sine-swung paddle on the paddle slot), `kayak-far` (v1's
  two camera-facing quads, one draw). Lit as the boat beside them (fix/v2-boat-kayak-light, 2026-11-18: the sun through the
  transmittance LUT × the storm cell's shade, the boat's own `BOAT_LIGHT_WGSL` ambient and night light, GGX, the water's mirror
  sky, the aerial perspective, the clouds; no terrain shadow, as the boat and the water take none: a ridge's evening shadow
  left the pair dark beside a sunlit boat), the sky light by day drawn 60 % toward its grey as the land's (`LAND_SKY.desat`;
  it replaces v1's shade-side white balance), v1's sun-side compensation softened for ACES (sat 1.8, dark 0.7), nothing below
  the kayak's own waterline (v1's opaque water), the last 2 cm into the water column. +3 pipelines (with the splash's), 0
  after the first frame.
- **The water off the blades** (`living/kayaks-splash.js`, K4): v1's splash (`src/props/paddler/splash.js`).
  At each catch (the blade's centre 3 cm under, v1's hysteresis) a burst of 4 + 10 · min(1.5, s) droplets rises off the
  water at the blade's own point (the fleet's `splash` events, world: the blade read through the float's pose); after
  each exit drips fall off the tip, following it, every 0.07 s / s for 0.7 s; s is v1's strength from the blade's speed.
  Ballistic, gone when they fall back through the water; nothing is drawn on the surface (the owner, 2026-11-07: no ring).
  Drawn as v1's pale glossy drops: camera-facing discs, opaque (depth written, before the water), lit by the kayaks' own
  shading (the far tier's module with two entry points of its own), at least 0.9 px in radius; one draw, ≤ 320 drops.

| Flag | What |
|---|---|
| `kayaks=0` (or `off`) | no kayaks (v1's kill switch); on by default |
| `layers=…,kayaks` | the profiling row: the kayaks' draws run only when listed |

### Budgets (the kayaks, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, 2560 × 1600, 60 frames, the scene pass's median, `?kayaks=0` interleaved; the GPU shared with other helpers)
In-page A/B (`renders/v2-kayaks/tmp/ab.mjs`): 24 alternating blocks of 8 frames with the kayaks' draws on and off on one
page (the harness's `__velia.kayaks.on`), the scene pass's per-frame median, 72 frames each side. The GPU was shared with
three other helpers' captures: the scene pass ran 6–13 ms where it runs ≈ 4.1 ms on a quiet GPU, so the deltas carry noise.

| Pose | Kayaks drawn | Triangles | Scene, on vs off | Cost |
|---|---|---|---|---|
| Sail start, follow camera, 15:00 (the pair at ≈ 57 m from the camera) | 2 full | 57 k | 13.35 vs 12.93 ms (an earlier run 8.18 vs 7.82) | +0.36 to +0.42 ms |
| The pair from 12 m (`v2-kayaks`'s pose, the worst case) | 2 full | 106 k | 6.20 vs 6.10 ms (earlier 5.21 vs 4.77) | +0.10 to +0.43 ms |
| 09:00 (the morning fleet) | 2 full, 2 mid, 1 far | 59 k | 8.89 vs 8.78 ms | +0.12 ms |
| A phone's shape (1170 × 2532, `terrain=phone`) | 2 full | 64 k | 3.95 vs 3.94 ms | +0.02 ms |

Before the size-on-screen LOD (`LOD_PX`: the middle shell over 260 px, the small parts over 120 px) the Sail start cost
+1.7 ms (106 k micro-triangles at 57 m). A phone's live page takes v1's low tier (1 full paddler, 3 out). The CPU: the
fleet's step ≈ 0.1 ms a frame (node, 6 kayaks), the plan 22–56 ms once when the fleet is made (after the first frame).

### What differs from v1
- The full tier's motion: v1 drives a full kayak by its live paddler (the rig's IK each step, the planted blade's drive);
  v2 plays v1's baked strokes at the kayak's real speed (the blade held on the clip's local speed in cruise, back and sweeps,
  a quarter of it in the sprint: its catch keeps 1.7–3.3 cm of wobble) and drives the hull by the stroke's own force,
  fitted to the hull model's speeds. The look at the sloop turns the neck and head only (v1 also turned the chest up to
  12°); a body's own reach and rotation turn the upper body at the waist, not the solved arms.
- The bow ripple is the kayaks' and boards' contact quad (render/paddlerContact.js: v1's 38° V from a cruise's 1.3 m/s, faded in
  with the eye's height, with the line at the hull and a hand's ring; src/core/features.js craftContact).
- Not ported yet: the headlamps and the July 4th evening's resting
  kayakers (they read v1's three-bound spectators), the notice camera (off by default in v1: Settings `kayakCam`), the
  Cruise navigator's traffic and the chart marks (`fleet.marks()` is there for them).
- The kayak's hardware shows to 90 m (v1: 60 m); its shell is a middle one (v1's near shell is 76 k triangles).

## Lake life: homes, timetables, stories (sim/lakeLife.js, the regions' `cast`)

- Every timetabled craft has a cast row in its home's region (src/waters/tahoe-emerald.json `cast`; sim/regions.js castOf): its id (the
  traffic row it drives, or `glass` for Velia Travel), `home` ({ kind: pier | berth | slip | ball | dock, at, name }), either `runs`
  (departures, each one lap; `board`: minutes at the pier before) or `out` (a power craft's hours on her loop), `night` and a one-line
  `story`. One scheduler (lifeAt) says where each is in the game's one day; the craft's own driver moves it: the paddle-wheelers
  (sim/paddleWheeler.js `life`), Velia Travel (sim/tourBoat.js `life`), the runabouts and jet skis (living/powerTraffic.js `cast`).
- At home a big boat holds her stop until the day clock (`hourUnwrapped`) reaches her next departure, so a time-lapse day sends her out
  on time and a frozen capture keeps her where her timetable put her. A run outlives the clock's hour (the clock runs faster than the
  boats): she comes home late, never cut short.
- Velia Travel: home at the Keys' lake pier (TOUR_HOME), tours 09:00, 12:45, 16:15 and a sunset run 18:45 (108 minutes each: the Keys
  to the bay at 11 kn, the bay at 4 kn, the two stops); at her berth her clear kayaks lie tied and empty (render/tourBoat.js draws no paddler) and her lights are off. Her first-birth
  shift (birthPhase from/to) stays inside the run she is on; boarding or at home she stays at the Keys. The tours are timed to keep 10
  minutes or more from both paddle-wheelers in the bay's channel (lake-life.test.mjs).
- Cost: a craft at home is not stepped; the paddle-wheeler and the glass boat are not made at a start their laps never come near (Sand
  Harbor and Incline make neither; Tahoe City makes only its own paddle-wheeler); the power craft only for their own region's start.
- Tessie's Boats guide reads the cast for its hints (living/craftFacts.js, sim/tessieGuide.js).
- Small craft and rentals, on the same scheduler. A power craft with a home runs her `way` (her cast row's water points, then the nearest
  point of her loop) out at 5 mph and back the same way when her hours end (powerTraffic.js phases home, out, loop, back); one nobody is
  near (POWER.swapM) is simply home, so a far craft costs nothing. At home she is drawn made fast at her dock or slip (bow in, not
  stepped), or by the moored fleet when her home is one of its rows (`home.moored`): that row is hidden while she is out
  (render/mooredCraft.js update `hide`, from the sim's away()), a buoy boat's ball left bare. The jet skis' hours are hire `sessions`
  (on the hour, 45 to 50 minutes), so each comes back to her dock between them. Ski Run's fishing charter (the runabout's cruiser kit)
  trolls the drop-off south of the Off Ski Run start at 2 to 3 kn, 06:00 to 11:00 and 12:00 to 16:00.
- The day boats at anchor (a traffic row's `anchor`: a runabout or the moored fleet's pontoon, kits in render/smallCraftMesh.js
  CRAFT_KITS): from a harbour off the chart (`home.kind` 'away': Incline Village for Sand Harbor, Camp Richardson for Emerald Bay) she comes
  into the region at her route's first point only out of the player's sight, runs in at 5 mph, anchors and lies to her rode swung
  downwind (sim/anchoredBoats.js SMALL_ANCHOR and swingStep: a 5:1 scope, the swing 9 to 28 m, settling over 25 s), a white riding light
  at night only; she leaves at her hour (motoring out if seen, gone if not). Not stepped past POWER.anchorStepM from the player. A row with
  a real home (Ski Run's evening boats, Zephyr Cove's rental pontoons) leaves from and returns to it. Sand Harbor: six day boats and
  three evening ones; Emerald Bay: two day boats off Vikingsholm and three sunset watchers. They need the anchoredBoats policy
  (desktop and tablet; a phone none) and do not count toward the powerBoats tier.
- The kayakers' sessions (a kayak lane's cast row, `drives: 'kayak'`, sim/paddleSessions.js): from her beach (a put-in) out to her lane,
  round it `laps` times to its far point, a rest there, on round, and back; the last rest is on the beach, where she waits until the
  fleet retires her out of sight. The fleet (sim/kayaks.js) lets a pair out only on a session (slot.out) and places it on the session's
  path at the clock (slot.at). Busiest in the calm morning and the evening, few mid-afternoon, none at night. The first birth's pair
  paddles its own lane round the birth (birthLane, unchanged). Sand Harbor's guided tour (a guide and five, `crew`) runs to Bonsai Rock
  at 09:00, 11:00, 13:30 and 18:15. Paddleboards keep their hours from their cast rows (`drives: 'sup'`), going out and coming in only
  400 m or more from the eye (sim/sup.js farFrom).
- Regatta's spectators (regatta/spectators.js): at a place race three runabouts and a pontoon lie at anchor outside its course near the
  start, drawn by the power craft's renderer in the race only (desktop and tablet), never stepped.

## The paddle-wheeler (living/paddleWheeler.js, sim/paddleWheeler.js, render/paddleWheeler.js, render/paddleWheelerMesh.js)

- The generic, unnamed 46 m stern-wheeler (three-deck variant), built by code (no asset): a white hull with a sheer and
  a dark-red boot top, guards, three decks with cabins and window bands, railings, a pilothouse with wings, twin stacks, a mast, a plain
  navy-and-cream stern flag and a dark-red stern wheel turned in the vertex shader by her speed (about 15.7 rpm at 8 kn).
- One pipeline (`paddle-solid`, boat effects' group) and one draw a frame while her level is steady. LODs by distance: near within 330 m (9,922 triangles), mid to
  1.5 km (2,500), far to 7 km (612). The lite tier (L2-L3, a phone) never takes near and stops at 3.5 km. A step between levels
  cross-fades as the sailboats' do (`lodFade`, `render/lodCut.js`): two draws for 0.5 s, a screen door handing the pixels over, no new
  step until the fade ends (a fade asked back reverses); the first frame, a camera cut or her jump over 40 m takes the level at once.
- An aft stair leads through the break in the rail to a shaded deck. A shared layout defines the canopy, seat rows and their shadows.
  The distant mesh keeps the canopy and open buckets. Mid rails lose coverage as the pixel footprint grows, so they never form solid walls.
- The glass boat has priority on the shared wake map. Otherwise the nearest moving traffic or excursion boat supplies the focus.
  Each nearby emitter contributes its youngest Kelvin samples in pairs in stable rounds, and shares the bow and wash lanes separately.
  The per-lane dropped counters measure eligible sources excluded by sharing the map after each craft’s local cap.
- Her laps: a `traffic` row of kind `paddle` (src/waters/tahoe-emerald.json, sim/regions.js trafficOf; two: Zephyr Cove's and Tahoe
  City's), each lap from her pier and back (`route`, plus named `laps`); a row may set its open-water speed (`fastKn`, else 8 kn) and
  its stops' times (`stopS`). Home from a run, her lines warp her onto her berth (PADDLE_RUN.warp: 0.25 m/s onto the stop, 1.2°/s onto
  her last leg's heading), so a live arrival lies as a birth at home does. Zephyr Cove's: Her home: alongside the pier head's outer face (the place plan's T head,
  assets/towns/place-zephyr.json), bow south, reached by a 45 m turn off the lane north of the pier. The main lap: west out of the cove,
  down the east shore, west along the south shore 175 m north of the Off Ski Run pin (1.3 km off Ski Run Marina's pier), to Emerald Bay,
  in through the entrance channel on its line (its 4 m floor; her 1.5 m draft), round west of Fannette, a turn under Vikingsholm and
  out, then back along the south shore 1.7 km off Ski Run: 38 km at 10 kn in open water (`fastKn`), about 168 minutes, two passes off Ski Run a run. Her `dinner` lap runs down the east shore to a stop off Ski Run (12118, -557: 450 m from the Off Ski Run start, 41 degrees right of the default heading, so she shows in the view's right third at 18:45; the first-minute rule may shift her within the lap but keeps her 300 to 900 m off) and home, about 111 minutes. Every leg in 4 m and 80 m off
  the shore (alongside her own pier excepted), 60 m off every start (busy-lake.test.mjs, lake-life.test.mjs); within 183 m of the shore
  and in all of Emerald Bay at 4 kn (the no-wake water). The moored pack keeps every buoy 45 m off every lap (tools/v2-moored-pack.mjs).
  Ski Run has no paddle-wheeler of its own.
- Tahoe City's (`paddle-tc`, the north shore's; the real boat runs 3.5 h to Emerald Bay, 1.5 h and 2.5 h cruises and a 3 h fireworks
  cruise from Tahoe City, four departures a day, by the operator's pages): home alongside the Lighthouse pier's head (the real boat's pier: the
  Lighthouse Shopping Center's, in the piers file from OpenStreetMap), on its lake face 7.3 m off, bow 044 along it; she comes in along
  the face from the south-west and leaves turning to starboard. Her approach (300 m) is on Tahoe City's sand shelf: 3.0 to 3.5 m on the
  region's level (the chart's lake grid reads 1.4 m there), 2.9 m or more under her route (lake-life.test.mjs). 11 kn in open water.
  Laps: `main` to Emerald Bay down the west shore (about 1.5 km off Homewood, round Rubicon), in through the channel on Zephyr Cove's
  line, a 4-minute stop off Fannette (470, -120) and out, home by the same shore (55 km, 205 minutes); `estates` down the west shore to
  a 10-minute turn off Sugar Pine Point (80 minutes); `north` along the north shore past Dollar Point to a 10-minute stop off Tahoe
  Vista (84 minutes); `fireworks` (the Fourth's evening run) first along the town's shore east of her pier, about 520 m off the Off
  Tahoe City start (kept beyond the first-minute rule's reach except there, so a first birth at 18:45 places her there, under way in
  the opening view's right third), round to the east and south to a 95-minute stop off Homewood for the sunset, then 60 minutes off the
  town (-2750, -22650: 825 m from Tahoe City's fireworks barge) through the 21:30 show, home at 22:03 (203 minutes).
- Tahoe City's day: out 09:45 (Emerald Bay, home 13:11), 14:00, 16:30 and 18:40 (boarding 20 minutes before), in Emerald Bay 11:10 to
  11:44 (Zephyr Cove's boat enters at 12:00: 14.5 minutes apart in the channel). At the Off Tahoe City start at 18:45 she is under way
  on her evening run along the town's shore, 508 to 520 m off, 15 to 22 degrees right of the opening view's middle (its right third).
- Zephyr Cove's day: her cast row (sim/lakeLife.js, below): out 11:00 and 14:30 (boarding 30 minutes before), the dinner lap 17:50; she lies at her
  pier (no running lights, her deck lights dimmed to a third) between runs and at night. A hero passes within the first minute at a
  start: a first birth at any start she is made for, while her run is out, shifts her once within that run (paddleBirthTau from/to):
  she starts 300 m off or more and comes within 400 m of the player's reach at 2, 3.25 and 4.5 m/s inside 60 s (cheat on when, never
  on motion); at her pier, or with no pass in that run (her dinner lap seen from Ski Run), she stays where her timetable has her. Moves as a 300 t boat: 0.055 m/s² up,
  0.05 down (0.15 with the wheel backed), 2.6°/s at most, braking into a stop.
- Right of way: the lake's sailboats keep clear of her (busyLake BUSY.avoid.paddleM 70 m from her middle), the glass boat yields to
  her, the runabouts and the jet ski give way (powerTraffic POWER.avoid.paddleM 75 m). She gives way to the player (power gives way to
  sail; she reads only his track over the ground, sog and cog, so whatever he sails or drives): PADDLE_RUN.giveWay. While he is within
  900 m on a course that would bring him within 115 m of her middle in the next 3 minutes, she plans ahead (her bend off her route,
  0 to 300 m either side, at full, 60 %, 30 % or no speed; him held on his course; each plan run 3 minutes ahead, and a plan that ends
  with her stopped on to his closest approach, so a stop never passes against a slow player who is still closing) and steers the cheapest
  plan that passes 115 m clear,
  early and in one smooth move: the bend eases in and out at 0.08 m/s² (at most 2 m/s across, never steeper than 30° off her route),
  her helm takes up a turn over 2 s, and she rejoins her route once his course is clear of it. The bend narrows where the water does
  (never into water under 3.7 m or within 35 m of a pier), so in narrow water (Emerald Bay's mouth, its west-end turn) she passes as
  wide as it allows and slows: there a player can still come 2 to 20 m from her hull, never touching it (closest head-on down
  her line in the west-end turn, where the channel leaves her 10 m of bend). A search runs at most 4,000 plan
  steps a second of her clock, one plan per tick at 60 fps (about 0.1 ms on the M5 Pro Mac). Close ahead of her she also slows and backs her wheel (the glass boat's yield scaled to her
  size: a 230 m box ahead, a stop 58 m from her middle), during a give-way too. The time she falls behind her timetable while she
  yields is made up at 1 kn over her cruise on the open-water legs (home within 30 s of an undisturbed run); after her last open leg
  (no-wake water) it stays lost, about 1.5 minutes, and her pier stop absorbs it. The player meets a solid hull (seven 45 t circles,
  channelMarks createMarkBodies).
- Which starts make her (sim/paddleWheeler.js paddleRowFor): her own region's; else where her laps come within her 7 km draw distance of
  the region's centre (South Lake, the bay: Zephyr Cove's, whose laps come nearest the bay's centre); else none (Sand Harbor, Incline).
  One paddle-wheeler a page: the bay's starts do not draw Tahoe City's on her Emerald Bay visit. `?paddle=0` off;
  `?paddle=x,z,heading[,kn]` still places her straight for review.
- She rides the drawn water (the mean of four points, a share of its slope), her nav lights are glow records, and the vessels' map
  (render/vesselWake.js, full tier) follows the nearest vessel to the eye: her, or a South Lake runabout nearer; it yields to the glass
  boat while the glass boat's is live.
- Tessie: kind `paddle` (sim/tessieHits.js HIT_RULE): a target, splashed only (a 46 m hull is never knocked down).
- A row's `variant: '2deck'` (Tahoe City's) draws the two-deck
  boat (render/paddleTwoMesh.js, sim PADDLE_TWO: 19.6 × 6.1 m, a black hull, the main deck's saloon, the open top deck with the pilot
  house and twin black stacks forward, the gangway boom over the bow, a decorative wheel on each quarter; near within 140 m at 5,702
  triangles, mid to 700 m at 1,544, far at 380). Her hit box, hull circles (five), lights and wash take her size. `?paddle=x,z,h,kn,2deck`
  places her for review. The pipeline's shader takes the variant's heights (render/paddleWheeler.js PADDLE_VARIANTS). Her berth at the
  Lighthouse pier keeps her quarter wheels (3.54 m out) 0.1 m clear of the head's deck (src/waters/tahoe-emerald.json, paddle-tc), so she lies alongside.

## South Lake's power traffic (living/powerTraffic.js, living/powerBoats.js, living/powerBoats-sound.js, render/smallCraft.js, render/smallCraftMesh.js, render/runaboutMesh.js)

- Two runabouts out of the Tahoe Keys and a jet ski off Ski Run, the south-lake region's `traffic` rows of kind `power` and `jetski`.
  Generic, by code: the runabout (render/runaboutMesh.js, the moored fleet's own model: the bowrider kit, or the row's `kit`, the
  wake boat; hull colour and its cove stripe from the row; a skipper at the helm, the leg down; four levels, L0 within 60 m, a phone
  never L0) and a 3.2 m sit-down ski (render/smallCraftMesh.js jetSki: a raked pointed bow, a chine and a sponson ledge, two-tone topsides,
  the hood and pedestal in the row's colour, black footwell mats, a grey rear deck, a raised bar on a steering column with grips and a
  mirror pair, a piped cushion, a grab handle, the pump's nozzle; the rider seated with bent knees, hands on the grips, an orange
  buoyancy aid and a helmet). No names or liveries.
- The runabouts idle out of the Keys' no-wake water at 5 kn (a `slow` leg), open up, rise over the hump (bow up about 7° near 11 kn)
  and plane at the lap's seeded speed (15–25 kn), banking into turns (11° at most), slowing to 12 kn for a corner sharper than 55°.
  The jet ski cruises 12–18 kn (row.kn, per lap) with a burst to 23–25 kn on a seeded quarter of her 250 m stretches (row.burst), the
  throttle eased over 2.5 s; wide S-curves ±20 m every 240 m (yaw 16°/s at most, about 7°/s in the weave), bow up about 3.5° at
  speed, rolled up to 14° into the curves, her rider leaning 0.6 × that more (the vertex shader); a rooster tail off the pump (up to
  240 droplets a second through the splash system, living/kayaks-splash.js, its own `craft-spray` pipeline; none on a phone). Her loop
  with the weave stays 80 m off the shore in 4 m of water (busy-lake.test.mjs). The runabouts: 16–23 kn and 15–22 kn.
- At Ski Run, Zephyr Cove and Tahoe City, choose a starting point on the published loop for up to one active jet ski
  and one fast runabout. Score the first 90 seconds at three sailing speeds, favouring time ahead in view and staggered
  passes within 215 m. Start at least 250 m away. Other launches keep their seeded clock unless too close at launch.
  Once moving they follow the route, even if the player changes course.
- A seed gives the ski or the runabout an 18% chance each (mutually exclusive) of a closer crossing. Only a fast crossing
  ahead of a moving, steady sloop during those 90 seconds can use a 38 m margin. At close range, forecast ten seconds
  of turning and braking to avoid stalling in the sloop's path.
- Power gives way: to the player (60 m), the paddle-wheeler (75 m), the sailboats (40 m; rule 18), the kayakers (45 m) and the boat
  earlier in the list: busyLake.js evadeHeading with no no-go cone (starboard first), plus a slow-down when a pass would still be close;
  never into water under 3 m or within 30 m of a pier. A soft hull for the player (two circles each). Out in their cast rows' hours
  (sim/lakeLife.js `out`; busiest at dusk), at most the tier's count at once; one leaves for home or comes out only 700 m or more from
  the player (POWER.swapM); none in a race. The no-wake water (within 183 m of the shore, Emerald Bay) is a `slow` leg at 4.3 kn (5 mph).
- Drawn: one pipeline (`craft-solid`, boat effects' group), an instanced draw per kind and LOD in use (at most 4). Near within 300 m
  (runabout, 1,057 triangles) and 200 m (jet ski, 2,127); far (239 and 375) to 4 km and 2.5 km (lite: half). Their wakes in the vessels'
  map (prop wash, the V, its arms heavier over the hump), their own map only when the paddle-wheeler has none. One engine voice on the
  nearest boat (synthesised, as the glass boat's outboards), silent past 600 m.
- Tiers (`src/core/features.js` powerBoats, `?power=`): full 3 (desktop, tablet L0-L1), lite 2 (the jet ski and the runabout past Ski
  Run; L2-L3), phone 1 (the jet ski), no wake map off the full tier.
- Tessie: kinds `power` (a knockdown: heeled to 38°, the engine cut, righted in 3.5 s, idling 6 s) and `jetski` (splashed only: the
  rider ducks, she slows; nobody goes in the water). With `?tessierpg=1` each counts in her bounty (`sim/tessieBounty.js`): a runabout
  knocked down 3 XP (type `runabout`), the jet ski's rider splashed 2 XP (type `jetski`), both in the South Lake set.

## The sightseeing helicopters (living/helicopters.js, living/helicopter-sound.js, sim/helicopter.js, render/helicopter.js, render/helicopterMesh.js)

Two generic Robinson R44 Raven II tour helicopters out of Lake Tahoe Airport (just past the chart's south edge), on the real
operators' tours: the Emerald Bay tour (Fallen Leaf, Cascade Lake, round the bay under the falls, home past Baldwin and Pope
beaches), the Zephyr Cove tour (over the Stateline casinos, up the east shore, back west along the whole south shore), Circle the
Lake (45 min; it leaves the mapped south half up the west shore and comes back down the east shore) and the sunset flight (the
circle's route, an hour, taking off 30 min before sunset). A flies Emerald Bay tours back to back; B Zephyr Cove, Zephyr Cove,
Circle the Lake. Departures from 09:00; a regular tour leaves only if it lands by civil dusk on the day clock; the sunset flight
once, nothing after it.

- **Reach (cheat on when).** At the start (after the menu card goes) the sim slides one helicopter's timetable so a pass flies into
  the follow camera's frame within 100 s (a berth: 150 s, after the harbour pilot has her out), readable for several seconds, from
  ≥ 1.5 km off at first (`birthShift`, the measured camera in `VIEW`, the sails' side of the frame in `SAIL_DEG`). A clock cut or a
  move re-places the fleet and shifts again. The over-water legs near the starts fly at 50 m (≈ 165 ft, bent low from the real
  500-1,500 ft) so a pass sits under the frame's top; the frame test leaves out the sails' side (`SAIL_DEG`) and the two dials
  (`HUD_DEG`). The fleet waits while the menu card is up; a marina start is timed once the harbour pilot has her out on a steady
  heading (retried every 8 s, never moving a helicopter within 3 km).
- **The look up (sim/heliGlance.js, the 'camera.sail' anchor).** A person in the cockpit hears the rotors and raises their head:
  when a pass is audible (≤ 600 m) and about 5 s from its closest point (or has just gone over within 320 m) and within the head's
  reach (±75° of the view), the follow camera's aim turns toward it (the eye stays: a head, not a crane) on a critically damped
  spring behind an eased aim (≈ 1.1 s, trailing it), follows the crossing (≥ 3.6 s, on while it still draws nearer, ≤ 7.5 s),
  then drifts back (≈ 1.5 s). Capped at 75° each way and 36° up. Never while the player steers hard, pulls a sheet or holds a
  trim key, turns the camera, sits at the helm, races, plays Tessie, under the menu card or the marina's intro, the boat turning
  fast (a tack, a gybe), or within 3 min of the last look; a camera input hands the camera back in ≈ 0.25 s. `?heliglance=0` and
  the reduced-motion preference turn it off.
- **Motion (never cheated).** Each route is a polyline with fillets sized for a 24° bank at the corner's speed, the heading eased
  along the path (a roll-in, `FLY.rollM`), the speed profile accel-limited (±1.2 m/s²) and capped by the bank (≤ 30°), the
  altitude terrain-following (≤ 5 m/s up, ≤ 4 m/s down), the bank coordinated (atan(v²κ/g)), nose down with speed, up in a flare;
  sampled every 0.5 s (`buildTracks`), flown on real seconds (the living clock).
- **The encounter (sim/heliEncounter.js; `?heli=glider[,kind[,m[,s[,side[,ahead]]]]]` or the hook `HP.encounter(o)`).** One R44
  flown at the glider on a chosen pass by her live pose, for a film take or a player who asks: `head` (from ≈ 1 km ahead, level
  40 m over the pass then diving to it over its last 350 m, closest m beside her and a little below at s, then a climbing 30° break
  away), `cross` (across her nose m ahead, its last 60° a 30° banked turn toward her: its rotor's top to her camera, then off
  climbing) and `form` (in from behind, on station m out and `ahead` m ahead by s, held 10 s with a hand-flown bob, then a diving,
  banked peel). The flag replaces her pass at Launch and starts from her first flown pose; the hook starts it at her next pose, at
  any hour. It is a point mass flown at the pass's target (re-aimed at her predicted place: round her circle at her live turn rate)
  by a damped tracker: 5.7 m/s² across at most (≈ 32°), 3 m/s² up or down, 125 kn, its bank the coordinated bank of its own lateral
  acceleration (capped 35°), nose down with speed and forward acceleration; 30 m over the ground and 15 m over the lake (4 s
  ahead). Never closer than 20 m. The formation holds in her live frame (straight or gentle turns); its join's long lead-in is in
  the frame of her heading when it started. Without the flag the player's own pass is unchanged.
- **Look.** A Robinson R44 Raven II modelled in headless Blender by script (`tools/helicopter/build.mjs`: `r44_spec.mjs` samples
  the figures in `render/helicopterMesh.js` into ring cages, `build.py` lofts them, smooths the marked ones with Catmull-Clark and
  exports `v2/assets/helicopter/r44.glb`, the same bytes each build): the tall round bubble (1.65 m over a 0.55 m belly, 1.29 m
  wide) with the twin landing lights low in its nose, the narrow mast pylon rising 0.7 m over the roof to the swashplate and the
  exposed mast, the cowl sloping back into the round tapering tail cone, the swept upper and lower fins, the stabiliser, the tail
  rotor's guard, the rotor head (swashplate, pitch links, grips: turned with the blades), skids on cross tubes that run level under
  the belly and bend down and out, antennas, the beacon. Named parts under the near, mid and far roots (`body`, `windows`,
  `main_rotor`, `rotor_hub`, `tail_rotor`, `skid_left`, `pilot_head`, …). Our shaders stay: white under a clear coat with a swept
  stripe (A deep red over navy; B the reverse), seams, handles, louvres, the engine bay's underside, grime and soot. Near (within
  250 m) the paint is open at the windows and the cabin's inside is modelled: the seats in tan leather, the floor, the console and
  panel, the pilot (navy shirt) and a passenger (red jacket) with heads, hair, headsets and microphones, arms and legs; the glass a
  clear pane drawn with the rotors (the sky and the sun mirrored by Fresnel, a light tint); seen through the far window, the hull's
  dark lining. Farther, the glass is painted on the skin over the cabin's average. LODs: near 14,658 triangles (+ 4,424 blended:
  the glass and the discs), mid 1,700 (+ 176), far 365 (+ 32); vertex data 1.8 MB. The rotors as a 60 fps camera sees them
  (1/60 s exposure): each blade sweeps a fan, its opacity the share of the exposure it covered (dense at the root's wide chord,
  faint at the tip) over a faint disc, the fans stepping 41° a frame; the tail rotor (2.4 of its own half-turns an exposure) a
  smooth disc with its blades' stripes as rings; edge on, the disc thickens (Beer's law) and mirrors the sky (Fresnel). Lamps: the
  position lights at night, the red beacon flashing whenever it flies (by day at 0.6 of its night strength), the landing lights on
  in flight.
- **Sound.** Synthesised: the 13.6 Hz blade slap, the tail rotor's 85 Hz buzz, the engine; 1/d, air absorption, Doppler (from its
  own velocity when it has one), and a stereo pan by its bearing across the camera (the view matrix's right), so a pass sweeps from
  one ear to the other.
- **Flags.** `?heli=0|1|lite|near[,m[,s]]|glider[,…]` (near: one flyby past the boat for captures; glider: the encounter),
  `?helit=s` (the fleet pre-rolled s seconds for a capture of a natural pass). A capture or an automated browser has none unless
  `?heli=` is given.

## South Lake's paddlers (the region rows' `kayaks` and `sups`; living/sup.js, sim/sup.js, sim/supPose.js, render/sup.js, render/supMesh.js)

- **The region rule.** A region row with a `level` of its own (South Lake) owns its kayakers, put-ins and paddleboards only on a page started
  in it (`busyLake.js regionLoaded(row, loaded)`; `loaded` is main.js's `levelKey`: `'bay'` or the region's id, passed through the plug-in
  context). A start in the bay makes no South Lake kayaker, no board, no pipeline and no launch spot; a row without a level lives always.
  The south region's circle is 4,800 m (it was 2,500) so Pope Beach's put-in lies in it.
- **The kayaks.** Three pairs, the existing system unchanged: `kayak-ski-run-timber` (Ski Run to Timber Cove, 1.2 km loop, 90 m or more off
  the beach, 95 m off the piers), `kayak-el-dorado` (along El Dorado Beach) and `kayak-pope` (off Pope Beach), with put-ins `timber-cove`,
  `lakeview-commons` and `pope-beach` (`launchSpots`, 7 to 15 m off the chart's shore). Lanes are checked against the south level's bed
  (4 m or more of water, 80 m off the beach, 50 m off every OSM pier, 150 m off the Ski Run start) and, past its edge (Pope), the lake chart:
  `tests/south-paddlers.test.mjs`. The bay's life rules (glass boat, boats round the start, the first pair in a minute) skip a region with a
  level of its own (`tests/busy-lake.test.mjs LIFE`).
- **The boards.** Two lanes of two off the Ski Run beach (`sups`: `sup-ski-run-beach`, 65 m or more off the beach; `sup-ski-run-marina`,
  clear of the marina pier by 50 m), `residentSups` places them by the day's clock like the kayakers (a row's `mate` a second board 9 m behind).
  Out in the hours of its cast row (they run into the evening, to 20:15 or 20:30), else 08:30 to 19:00; home in a storm. `sim/sup.js` walks each board along its lane at 0.85 m/s (a stroke every 3.1 s, the blade's side
  swapped each stroke, a balance sway of 2.3 degrees, the heading smoothed) and `sim/supPose.js` is the figure: hips, a leaning torso, legs and
  arms by two-bone IK (the hands stay on the 2.05 m paddle to 4 cm), the blade in the water at the pull and carried forward over it at the
  recovery. Tier (`features paddleboards`, `?sup=0|1|lite`): 4 boards on a desktop or a tablet at L0-L1, 2 at L2-L3, none on a phone.
- **The drawing.** `render/sup.js`: one pipeline `sup-solid` (the kayaks' lighting), five instanced draws (board, torsos, heads, 8 limb rods
  a board, paddles), each part a 3 x 4 world matrix built on the CPU from the joints on the board's pose on the drawn water; about 1.1 k
  triangles a board. Nothing under the waterline for the board and the blade. The blades splash through the kayaks' droplets: the system
  pushes its catches and exits into the kayak fleet's `splash` and `tips` lists before `kayaks-splash.js` steps.
- **The lake's sailboats drawn** (`lakePlugins.js fillLake`; 2026-11-28): the busy lake's cruising boats and the boats at anchor are one
  list in the Regatta's level of detail (`regatta/lod.js`, `v2/notes/regatta.md` § the level of detail): by their height on the screen,
  near on the boat's rival slots (the `fleetDetail` budget), the middle boat and the silhouette on the props' lake layer (bare poles at
  anchor), every change a 0.5 s crossfade, a fade out past 2.6 km. A boat at anchor beyond 72 px is no longer the full model.
- **The busy lake** keeps clear of the boards as of the kayakers (`lakePlugins.js` BUSY_LAKE: the boards' marks join `others`, `kayakM`).
- **Tessie.** A board is splashed only: `tessieHits.js` kind `'sup'` (like a kayak: `splash`, `fall` and `contact` list its id in `spooked`,
  never a target, never a hit; `holdOff` keeps her spine out of it; `SPOOKABLE` names the kinds) so the coming bounty can count it. A
  breach, a surfacing or a fall within 20 m (`HITS.spookM`; her sim's events or the played Tessie's, `tessiePlayer.js spookAt`) makes a board's
  paddler wobble for 1 s (roll up to 0.3 rad, capped at 0.42), drop to kneel over 0.8 s with the paddle across the lap, hold 3.5 to 5.5 s
  and stand over 1.4 s. Nobody falls in: the feet, knees and hips stay on the deck (`tests/south-paddlers.test.mjs`). The sonar blip and the
  hull sound treat it as a kayak (no new UI).
- **Budget** (2026-11-25, M5 Pro Mac, headless Chrome, load average about 3 from other helpers, `__velia.kayaks.sup.on` A/B, 32
  alternating blocks of 8 frames, the scene pass's median over 96 frames each side). Desktop 1280 x 720, 4 boards drawn at 20 to 150 m:
  scene 2.255 ms on, 2.240 ms off (+0.015 ms; a second run 2.248 against 2.238, +0.010), the whole frame 7.11 against 7.07 (inside the
  noise); the CPU (the fleet's step and the records' fill, 4 boards) 0.017 ms a frame; 4,344 triangles, 5 draws. The phone's shape
  (1170 x 2532, `terrain=phone`, boards forced on with `?sup=1`): scene 3.227 on, 3.222 off (+0.005 ms). The phone's policy makes no board,
  no pipeline: 0 ms. The budget is 0.2 ms on a desktop.

## The Tessie RPG is on by default (`?tessierpg=0` off)

Wherever she is playable (a desktop, a tablet) the RPG runs with no flag; `?tessierpg=0` turns it off (v2/engine/flags.js). A phone loads
none of her code (v2/tests/regatta-no-rpg.test.mjs). The sections below name `?tessierpg=1` from before the switch; it still reads on.
Level-ups that are felt (sim/tessieSkills.js): the Dash's ranks raise its speed × 1.0 → 1.3, its burst 1.8 → 3.6 s, its cooldown
4.5 → 2.5 s; her cruise grows 1.5 % a level to + 15 %. A wreck of a boat Sonar marked or Lure called in the last 30 s pays × 1.5
(sim/tessieBounty.js marked). A first wreck of each type has a short line once; a waiting point's reminder comes back at most 3 times a session.

## Tessie's Lure and Sonar (`?tessierpg=1`; sim/tessieLure.js, sim/tessieSonar.js, living/tessiePlayer.js)

- **Lure: the `curious` kind**, the opposite sign of the evade. `busyLake.lure(id, { x, z, s })`: the sailboat steers toward the ring
  for s seconds (`curiousHeading`: never inside the 50° no-go cone, never at shoal water), eases her sheets inside 60 m and luffs 25 m
  off. Order of advice: the channel, then an evade (she has seen Tessie), then curious, then the held course. A knock clears it; a
  boat that sees Tessie forgets it. `kayaks.lure(x, z, r, s)`: a kayaker who has not seen her (no watch, back strokes, paddling
  away or wariness) paddles to the ring at the cruise and stops 10 m off; her surfacing within 40 m still wins (the watch).
  `tourBoat.lure(x, z, s, r)`: underway the glass boat turns off her route at the bay's 4 kn and stops 25 m off; at a stop she holds and
  her free paddlers paddle over. Rank 4: the Halcyon's flee (`sim/tessieFlee.js` `lure`).
- **Sonar** marks every boat within the ping's range (no paddleboards): rings projected onto the water under the hulls (a pooled SVG
  layer in the play's own DOM, `.tp-world`), ticks on the SONAR dial's rim, the dial's word the range. Ranks: `sim/tessieSkills.js`.

## Tessie's skill looks (`?tessierpg=1`; living/tessiePlayer.js `SKILL_FX`, sim/tessieWaves.js, render/creature-map.js, living/tessie-fx.js `skill()`)

Each skill reads on its own; none is the old flat cream ring. The water's part rides her creature map: the sim keeps up to 10 skill
waves (`sim.wave(kind, x, z, p, life)`: `swell` one raised crest with a trough behind it and foam torn along its top, `inward` a short
ripple train closing in, `churn` a white boiling disc), two vec4 each after the waterline sections, their count in the map's `box.w`.
The map widens from 64 m while a wave runs past 23 m (`mapExtent`: its round fade starts beyond the wave; at most 192 m, 1.5 m texels).
The spray's part is her drops and mists (`plugin.skillFx(type, o)`): `boil`, `bow`, `hop`, `shimmer`, `crest`, `hull`, `column`.
Her events emitted after her frame's effects read them (`sim.consumed()`) wait for her next step, so the player's flick and slap reach
the spray and the sound (they were lost before).

- **Dash:** a boil where she kicks (churn + a low dome of spray), her V × 1.8 (`sim.wakeGain`), the bow's two sheets of spray and a
  churned trail every 0.35 s while her neck cuts the surface. No ring.
- **Lure:** three ripple trains closing in from 21 m at 7 m/s, ten fish flicking out toward her (a bright body and a plop), a school's
  shimmer for 2.6 s, her tail's flick; each lured boat gets a dashed cream line toward her on the screen, its dashes flowing in, 5 s.
- **Sonar:** one thin cream pulse (`.tp-world .sp`, its front 110° about her heading brighter, `.sa`) runs out to the range in 0.9 s,
  slow round her then racing out (r ∝ u^1.8); each mark appears as the pulse reaches it and flashes (grown from 1.8 ×, thick) 0.4 s.
  The only ring a skill draws; nothing on the water.
- **Tail Surge:** the wind-up churns at her tail; the slap's spray and mist, a swell (1.3 m, 3 m wide) rolling out from her middle at
  the ring radius over 2 s with spume thrown off its crest every 0.06 s, and a sheet of spray up each hull it reaches as it heels it.
- **Breach:** the run-up's V shows on the water over her from 6 m down (`sim.ghostWake`); the landing's tall column, its crown and
  stacked mist, a short landing swell (9 m/s to 24 m) and a churned disc.
- **Tiers** (`src/core/features.js` `tessieSkillFx`): full at L0-L1, lite at L2 (half the spray), none where she is not playable.

## Tessie's skills v2: three actives, two passives (2026-12-02; sim/tessieBounty.js, sim/tessieSkills.js, sim/tessiePounce.js)

- **The order** (the unlock order too): Dash (1), Sonar (2), Lure (3) are actives you press; Nimble (4) and Pounce (5) are passives,
  round tiles marked AUTO with no key action. Pressing 4 or 5 does nothing (no sound, no error); the first press ever says one line
  (`PASSIVE_LINE`, `tip.tessie.passive`). Alt or Ctrl + 4 or 5 still spends a point. A 22 px gap (vs 12 px) splits the two groups
  (`HUD.groupGap`, `slotBox`); a tablet's passives are 56 px. A slot not yet yours (locked, or on free tries) carries a padlock and a
  dashed frame; a passive's tile has a soft inner light that brightens while it works.
- **The save** is `_v 3`: an older save (`_v` 1, 2 or none) keeps its bounty, XP, level, sets and Dash's ranks; every other rank comes
  back as a point (`moved`), said once on the skipper's line (`MOVED_LINE`, then `clearMoved()`), and the free tries start again.
  Free tries: Sonar, Lure and Pounce (5 each); Nimble has none. The bounty's read API (state, legend, can, spend, trial, trialsLeft,
  `readRanks`) is unchanged; the skill ids are now `dash, sonar, lure, nimble, pounce`.
- **Nimble** (`NIMBLE_RANKS`, `tessiePlay.nimble()`): her turn rates, the turn's ramp and the medium's turn cap × 1.15/1.30/1.45/1.60,
  her acceleration × 1.10/1.20/1.30/1.40. Her turning circle under the water at cruise: 12.6 → 11.0 → 9.7 → 8.7 → 7.9 m.
  `C.state.tight`: she turns tighter than her base (the tile lit).
- **Pounce** (`POUNCE_RANKS`): the leap fires when the Dash runs (or ended under 0.5 s ago) and a boat (not a kayak) lies 10 m to the
  rank's reach (18/22/26/30 m) from her nose to its hull, within ±20° of her heading, closing at 8 m/s or more, her nose 10 m deep at
  most over 6 m of water: the Breach's climb and arc from where she is (`tessiePlay.leap()`, the run skipped), its landing window
  3/4/5/6 m, the beside-wave within 12 m (rank 4 knocks a boat already heeled past 12°). The slap fires when a hull lies within the
  rank's reach (8/10/12/14 m) of her back half, her nose 3 m deep at most, the boat not in the bite's ±35°, 6 m cone: her tail lifts
  0.6 s, then the Tail Surge's swell runs out 40/48/56/64 m (the knock radius = the slap's reach). One at a time, then the cooldown
  20/17/14/12 s; never a kayak, a boat in its 45 s grace, or in a race. A leap lined up turns the corners amber with a small arc. A free
  try is spent only when it fires on a boat. Tessie's Deep: Pounce 1+ gives the slap act, 3+ the breach act.
- **Sonar, made obvious** (sim/tessieSonar.js): one bright cyan ring (3 px, a soft band behind it) sweeps out over the water in 1.6 s
  (r ∝ t^1.4). Each boat it reaches: cyan corner brackets round its hull and mast, a cyan glow at its waterline, a pin with its type
  glyph and range (a small craft beside a pinned boat keeps its brackets only; pins lift clear of each other); off screen, an arrow at
  the screen's edge (the nearest 6, spread along their edge). Rank 2: an eye on a boat that has seen her; rank 3: heading dots. All fade
  over the marks' last 2 s. The dial: cyan glyphs, lit as its own ring passes, "N FOUND" in its middle. Sound: one deep ping, then a soft
  tick as the ring reaches each boat (at most 8; a small hull ticks higher). The line: "Sonar: 6 boats found for 8 s." (`tessie.sonar`,
  a MUST: the answer to the player's key). Cyan is Sonar's alone.
- **Lure, made natural** (sim/tessieLure.js, sim/curious.js `lookCourse`): curiosity, never a pull. Her tail flick leaves a boil of
  jumping fish 15 m off her middle (on the side of the nearest boat it calls), a fish every 0.9 s while anyone looks (at most 60 s).
  The rank's nearest boats (2/3/4/6) within range (120/150/180/210 m) that have not seen her each notice it after 1.5–4 s (seeded by
  id) and come over by themselves: a busy-lake sailboat bears off at most 6°/s onto the tangent of a circle of the look distance
  (60/45/35/25 m) round the boil (at most 60 s to get there), then round it for the look time (15/20/25/30 s from her first pass),
  her sheets eased (at most 50° past her trim, never past 70°) toward half her speed and never under 1.5 m/s; then her own course.
  Upwind of it: ranks 1–2 hold their course and slow to watch; ranks 3–4 tack once toward it (v1's skipper's manoeuvre). The glass
  boat leaves her route by at most 100 m and slows to 2 kn as she passes; the Halcyon's skipper at rank 4 (never from level 13); the
  kayakers paddle in to 20/16/12/10 m and drift, looking. A crew member stands in the cockpit of the two nearest lured sailboats and
  points at the boil (render/lureCrew.js: the kayaks' figure, 2 draws; they look on after you swap back). No line on the screen; the
  only cue is a "?" on their blips in the sonar dial. A boat that sees her forgets it.
- The two sections below describe the engines the passives reuse (the pressed Tail Surge and the held Breach are retired).

## Tessie's Tail Surge (`?tessierpg=1`; sim/tessieSurge.js, sim/waveRoll.js, living/tessiePlayer.js)

- **The press:** a 1.2 s wind-up (her tail's flick, the water churning at her tail), then the slap (her `slap` splash, a swell on her
  water running out to the rank's ring over 2 s: § Tessie's skill looks). Ranks: ring 40/48/56/64 m,
  knock radius 12/14/16/18 m, heel 35/38/41/45°, every 30 s (`sim/tessieSkills.js` `SURGE_RANKS`).
- **The wave** reaches each boat by its distance from her middle and heels it away from her: the full angle inside the knock radius,
  easing to 30 % of it at the ring. `busyLake.wave(id, { heel })` and the Halcyon's `B.wave({ heel })` carry the hull to that heel over
  0.5 s, hold 0.6 s and let it go over 0.9 s (`sim/waveRoll.js`: a stiff spring on the path plus the righting arm's moment; a hull
  already leaning that far gets nothing). The glass boat: her scripted roll (`tourBoat.knock(side, peakDeg)`).
- **The knock rule:** one boat (the nearest) inside the knock radius of her body (any spine frame, not only her middle) goes over
  (her knockdown, scored as wrecked) when it is already heeled past 12° by its own wind, or when it is point-blank (within 0.6 of the
  knock radius: 7.2 m at rank 1, 10.8 m at rank 4) whatever its lean; under 7.5 kn at the boat (the Light band) nothing goes over. Why
  point-blank: a boat that sees her bears away and sits upright (about 2° at 15 kn), and the lean rule alone from her middle knocked
  0 of 28 slaps at 15 kn from the surface (1 of 27 from 9 m down); now 6 of 6 within 8 m of her nose. A slap that tipped nothing says
  why once on the skipper's line ("It only heeled. …", "Light wind: …": `SURGE_LINES`).
- **The kayakers** within 20 m of her middle are splashed (one bounty splash a slap, a breach's rule) and spooked.

## Tessie's Breach (`?tessierpg=1`, phase 5; sim/tessieBreach.js, sim/tessiePlay.js `skillBreach`, living/tessiePlayer.js)

- **The hold** (key 5, or a press held on the slot; `onSlotUp` reports the lift): the target is the locked boat, else the nearest
  within 60 m in ±35° of her heading (a kayak too: she lands off it); from HIDDEN never one over water under 20 m. No target: a quiet
  no-op, nothing spent. She dives to 6 m and runs at 12 m/s at the strike spot by its near rail (the breach family's kind `skill`:
  run → climb → breach → recover). The corners sit on it and turn amber once a release lands the arc on it (`lunge.near`).
- **The launch:** the release, the spot itself reached while held (`BREACH.atK` of the release's reach), 60 m of run or 8 s. A climb at
  7 m/s, then the arc: `sim.breach({ roll: 70°, lean, B: BREACH.arc })`, 1.6 s (0.75 / 0.25 / 0.6), never faster than her run. The
  eye's knockdown ease (back 10 m, up 4 m) from the launch.
- **The fall** (`fall` with `skill: true`): within the rank's window of the hull (3/4/5/6 m, `tessieHits.fall`'s footprint) a
  knockdown, scored with skill `breach`; else within 12 m a wave heeling it to 35° away from her (`busyLake.wave`, `B.wave`, the glass
  boat's roll); rank 4: a boat already heeled past `SURGE.overDeg` (12°) goes over. Never on a kayak: the landing moves 4 m off its hull
  (`breachLanding`), a splash only. Rank 3+: the kayakers within 30 m of the splash are spooked and scored (20 m below).
- **The V:** through the run the threat's sight is 25 m (`warn`); a target that sees the run before the launch is no longer tracked:
  she runs at where it was (it bears away). A release on the amber (about 27 m out) beats it.
- **The slow clock:** 0.5x for 0.8 s (real) about the apex: `breachSlowK` scales the controller's dt and `plugin.playK` her body's
  step (living/tessie.js); never in a race, never under `?slowbreach=0`. Cooldown 60/52/45/40 s from the press.

## The lake grows wary, more targets, the sets (`?tessierpg=1`, phase 6a; sim/tessieWary.js, living/tessiePlayer.js)

- **By her level** (`waryOf(level)`): levels 1–5 keep today's sight (60 m at the surface); from 6 the threat's `seeM` is 90 m (the busy
  lake's evade reads it), `kayaks.berth(100)` turns the watch into paddling away within 100 m of her parts at the surface (only while
  she is played; 0 otherwise), and a boat's first sighting asks one of two chatter lines once ever (not under `?chatter=0`). From 13
  her Lure never turns the Halcyon (he flees at the first ring). No rival berth (phase 6b): rivals sail only in races, where she is
  never played.
- **Targets:** the boats at anchor list as kind `anchored` (`anchoredBoats.targets()`, `knock(id, side)`: over to 62°, held, righted
  on her rode; `kheel` adds to the drawn heel, 0 unless knocked) and score as `still`; a Regatta rival scores whenever a `rivals()`
  source lists it (none: rivals sail only in races); the paddle-wheeler's splash scores as `paddle` (splashed, 10 XP).
- **Sets:** the Logbook's Tessie tab groups the bounty by set (Emerald Bay: Halcyon, sailboat, glass boat, kayak pair, with no rival row since phase 6b; South Lake), each with its set row; a set completed pays
  +25 XP once and asks its legend line once on the skipper's line (`tip.tessie.legend.*`).

## Tessie's Deep carries your ranks (`?tessierpg=1` with a bounty save, phase 6b; regatta/tessieDeep.js, regatta/tessieDeepRpg.js, regatta/placeEvents.js)

- `readRanks(storage)` reads the save's ranks without writing; no save, or no flag: today's race (the same draws and events).
- The RPG's part (`regatta/tessieDeepRpg.js`: `actsOf`, `actsFrom`, and through them `sim/tessieSurge.js` and `sim/tessieBounty.js`)
  is a dynamic import made only when the flag is on and the race has her hooked; the Regatta's chunk, which a phone loads, statically
  reaches none of Tessie's sim or the RPG (`v2/tests/regatta-no-rpg.test.mjs`; her catch's roll is a copy, `DEEP.rollK`).
- `actsOf(ranks)`: Dash rank 2 a dash, Tail Surge unlocked a surge (its rank's ring), Breach unlocked a breach. Her attacks alternate
  act, today's strike, act, today's strike, cycling through the acts (at most every other attack is an act at you); an act is aimed at the player and waits (today's strike on a pick) while the player is out
  of her reach. Each act is warned for `DEEP.warnS` with the race's cues (the drone, her shape or V, the coach's line), and its spot is
  fixed at the warning, so a steer escapes it. An act waits up to 2 × `DEEP.waitS` for her last sighting to end; still far (over
  30 m) in its dive, she rises fresh 17.5 m short of the spot under the water. A wave runs out from the warned spot.
- Dash: she rises 60 m off the spot, ahead and to one side of the bow, and runs across it at the surface; then today's strike (the
  race's own catch). Surge: she surfaces 0.65 × her ring off the bow, 35° to one side; her slap's ring wave heels each racing boat it
  reaches away from her. Breach: 24 m beside the course and 10 m ahead; a heel wave to 40 m. A wave's heel is capped at 22° (`B.wave`,
  sim/waveRoll.js; the knockdown watch needs 55°) and never knocks a boat down. Every boat it reaches rolls: yours through `B.wave`, a
  rival's through its own physics (`S.wave`, the same sim/waveRoll.js); each heel is logged (`stats.heels`), and the rivals steer round
  the wave's ring.

## Tessie's strike in sight, fitted to the boat, and the look at her wreck (sim/tessieFit.js, sim/tessieFocus.js, sim/tessieRevenge.js, ui/tessieCam.js)

- **Sail, her revenge's strike** (sim/tessieRevenge.js): she stays at the surface for the whole strike, so the player sees what happens. From
  14 m off the boat (`REVENGE.rearM`) she keeps up, means to touch (no reflex duck) and rears her neck out of the water over 0.8 s, her head
  turned to the boat (`sim.rear()`: up to 70°, quickly); she closes alongside the lee rail amidships (`close`), her head comes down onto it over
  0.3 s (`bite`), and on the touch her weight on the rail rolls the boat to leeward, toward her (`B.shove`, unchanged). Her head is held on the
  rail 0.9 s or until the boat heels past 22°, then her neck lets go and she sinks away under the falling rail (`hold`). Before, she went 3 m
  down under the keel and pushed it from below: nothing of her showed at the knockdown.
- **The fit** (sim/tessieFit.js, read by `contactPoint` in sim/tessiePlay.js): her jaw meets each kind at its own freeboard (kayak 0.3 m, jet
  ski 0.5, sailboat and Halcyon 0.75, runabout 0.8, glass boat 1.0), the rail on her side raised or lowered by the boat's heel (half the beam
  × sin heel; never under 0.1 m), the paddle-wheeler on its side at the waterline (no bite on a 1.6 m rail: a slam and a splash). A kayak
  and the jet ski get a nudge: the jaw open 30–40 % (`sim.bite`'s `gapeK`) and her neck low through the strike. The knockdown ease's
  pull-back is scaled by the boat's size (`frameK`: 0.6 for a kayak, 1 for a sailboat, up to 2.5 for the paddle-wheeler). What counts
  as a hit is unchanged (sim/tessieHits.js).
- **The strike's framing** (ui/tessieCam.js `strike.back`, `strike.aimK`): through a strike the eye stands 4 m further back and the aim drops
  55 % of the way toward the struck boat, so her neck, her head and its rail are in frame together.
- **The wreck look** (sim/tessieFocus.js, living/tessiePlayer.js, ui/tessieCam.js `focus`): after any wreck she makes (a bite, a fall, the
  Breach, the Tail Surge), for 4.5 s: with no way held she turns to face the wreck (her head first, ±35°; nearer its hull than 5 m she first
  slides off along it so its keel never holds her under), she stays up beside it, and the eye eases round behind her toward it (the yaw's
  own spring, at most 40°/s, anchored at her middle) with the aim pulled 85 % onto it. Input wins at once: a look drag (the eye turns as
  dragged that same frame), any key pressed after the hit (keys held through it keep her swimming her way while the eye holds the wreck),
  the stick, a tap or click. Idle at a drift she never ducks under a hull (the hold still keeps her outside). The bounty and score stay on
  their existing surfaces; no new UI. Tests: `v2/tests/tessie-wreck-look.test.mjs`, `v2/tests/tessie-m3.test.mjs` (the strike in sight).
- **The chase eye's clearance** (ui/tessieCam.js `clear`, living/tessieHulls.js): the camera is fed every boat she can knock down and
  every hull it could sit inside: the Halcyon (only while she is a target), the busy lake's sailboats (capsized ones too), the boats at
  anchor (knocked too), the glass boat, South Lake's traffic (the paddle-wheeler, the runabouts, the moored hulls; the camera reuses her
  step's read, one frame old; craft under 5 m left out) and a race's rivals when a source lists them (none does: Tessie is not
  played in a race). A boat is struck while a knock holds it (she knocked it down within her hits' grace, a busy-lake boat or a boat at
  anchor in its own knock, the Halcyon in her own knockdown). A boat not struck only keeps the eye out of her hull and mast, however far
  the wind heels her; it is never dodged. A struck boat heeled past 25°, or going over past 20° fast enough to carry a fall ahead (her
  heel rate over 0.8 s, kept while she lies over), is down: the eye stays out of its hull and sail and off the lines to her head and her
  middle, judged both now and 2.5 s ahead. The eye moves back (along the line from her neck) and up: at most 2.5 m/s (1.5 back out),
  its rate turned at most 1.5 m/s², never further than 20 m from her neck nor higher than 8 m with the knockdown's pull-back and the
  strike's framing counted. The look tips by the angle the move changes her head's place from the eye, so her head keeps its place in
  frame. While she swims (from 1.5 m/s; once out, until she slows under 1.2 m/s, so a pace about 1.5 never steps it out and back) past
  or over a down boat, the eye also steps out to her side away from the middle of the
  wreck's hull and rig (behind her, if it stood on the wreck's side; never nearer her than the chase eye stands behind her), 2.8 m out
  or up to 8 m further, the least that keeps the wreck 5 m off the lens now and over the next 5 s, at the same rates: so the wreck never
  fills the side or the bottom of the frame at arm's length. A rig that falls onto the eye within a second of the knock is left to the
  knockdown's own pull-back (every knockdown has it).
  Tests: `v2/tests/tessie-cam-clear.test.mjs`.

## Tessie's look, round 3: one animal swimming (render/tessie.js, render/creature-map.js, living/tessie-fx.js, sim/tessie.js)

The humps read as dark keeled rocks standing in clear glass; the neck as a striped tube. Now:

- **Skin** (`SKIN`): one hide, dark olive-grey-brown, blotched (domain-warped noise, round, never banded) with sparse pale freckles,
  paler down the flanks, a pale warm throat and belly with a mottled edge (a crocodile's countershading). Rows of small keeled scutes
  down the back (seven on the trunk, three up the neck, the dorsal row the largest) and loose folds and a fine grain between them, all
  as a bump, so the wet sheen is sharp but broken by the relief (far off the unresolved relief becomes roughness). References: the
  Nile crocodile's dorsal osteoderm rows (Grigg and Kirshner, *Biology and Evolution of Crocodylians*, CSIRO Publishing, 2015); the
  mottled wet skin of the European eel and of sea snakes (*Hydrophis*); a swimming sea lion's wet sheen and the bow wave on its chest.
- **Sculpt** (`SHAPE`, `CREST`): the granite plates and flank knobs left the geometry; a soft keel (capped at 4.5 cm) and a serrated
  dorsal crest (4.5 cm teeth every 0.34 m, 2.5 cm up the neck) break the back's outline; the girth noise swells only the flanks and
  belly. The back's top stands at most 0.12 m over the model's: `sim/tessie.js heightAt` adds it (0.15 → 0.27). The head: the snout
  narrowed to 72 % at its tip, a brow over each eye, raised nostrils, a dark lip line along the jaw, a bronze iris round a slit pupil;
  the sturgeon barbels fold away.
- **Neck** (`sim/tessie.js NECK`): a sighting's neck is an S (bows back low, leans forward high, the head tipped down) and sways slowly
  (0.16 rad at the head, a 7.5 s period); played Tessie's neck is unchanged. The spine's frames keep their left vector continuous, so a
  neck leaning back past the vertical no longer flips the skin.
- **Water** (the creature map, `bodyH`): Tessie's waterline sources carry her heading and pace (`sim/tessie.js bodyCode`), and her back
  just under the surface (to 0.8 m) adds boil sources. Per texel, the nearest crossing gives a bow wave on its front face (15 cm at her
  cruise), the water wrapping round its flanks, the lee's hole behind it, a turbulent wash trailing back with streaks fixed in the
  water, a ragged collar (foam values under about 0.85, so the water's own threshold tears them into lace); over her shallow back a low
  boil and a few bubbles. The slick (the calm) no longer hugs her: it waits behind the wash. On her skin, the faces that push the
  water carry a band of froth and a sheet of water above it; `tessie-fx.js` throws a low bow spray from each crossing's lead.
- **Under the surface**: within 0.9 m of the surface her image clouds into the lake's own body (`STIR`), with bubble flecks, so the
  submerged body never stands in clear glass. Her mirror image wobbles, stretches and tears into the ripples' bands in a breeze and
  stays whole on a calm lake; the first decimetres under her waterline are left to the foam.
- **Perf** (ABBA, 1920 × 1080, load 9–10): the water-sim pass 0.49 / 0.50 → 0.58 / 0.52 ms; the scene pass unchanged (3.45 / 3.28 →
  3.44 / 3.29 ms).
- **Round 3b.** The bow spray is clear water: a drop smaller than its pixel draws as that share of it (no bright dashes), with little
  body of its own (the sky in it, a faint glint), short streaks only past a pixel of motion; fewer and smaller at a drift, a faint
  puff now and then. The collar on the water is only torn patches (the map's 0.5 m cells drew a whole one as a flat band, salmon in
  the dusk light); the froth against her is drawn on her skin. The froth band is never mirrored. The humps are long and low
  (`humpA` 0.6, `lambda` 6.8 m, `HUMP.skew` 0.65: a steeper face toward the head, a longer slope back); the flanks are drawn in above
  the waterline with a soft break down each side (`SHAPE.flankIn`, `flankBreak`); the neck tapers to 76 % under the head, bends in a
  slight S across her (`NECK.side`) and creases more at the waterline.
