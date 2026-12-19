# v2 notes: UI, clock, nav, plan, front door, launch gate, logbook, first sail, binoculars

Moved verbatim from `v2/README.md` on 2026-11-23 (refactor round 3 D1). The map is `v2/README.md`; the section list is `INDEX.md`.

## Setup (#9, 2026-11-14; one page, no tabs since 2026-12-03: ui/setup.js, ui/retiredSettings.js; hooks in front.js, sail.js, sim/boat.js, main.js quality.pin)

Setup keeps one row, on one page with no tab strip: **quality** (Auto, High, Battery; Battery stores `low`). Larger text stays at
the default size and Tessie's invert is off (a stored value of either is ignored: nothing reads it). `removeRows` takes every other
row, the tab strip and the other panels off the card (v1's page at `/classic/` is untouched); a quality change acts at once
(`applySetup`, `main.js quality.pin`). `v2/tests/setup-dedupe.test.mjs` checks the card keeps only `quality`;
`v2/tests/pages/setup.page.mjs` reads the page at 1280 x 720, 844 x 390 and 390 x 844 and presses the row.
The URL's own rows still win at the start (`?pilot=`, `?hand=`, `?shoal=`, `?words=`, `?quality=`, `?boatcam=`, `?musicpick=`).

| Was | v2 now |
|---|---|
| crew trims | on from the start (`assists.crewTrim` default true in `sim/boat.js`); the player's first W/S takes the main for the voyage (`takeOver`, no hand-back on idle time); a fresh start (`B.place`) gives it back; `?hand=1` keeps the sheets by hand. `v2/tests/crew-trim-default.test.mjs` |
| shallow water | always on, Pro too (`?shoal=` for tests) |
| your wake, forget | no button; the chart keeps the last 3 voyages (`ui/chart/mapUx.js` wake store) |
| steady hands | on except in a race, Pro on or off (`ui/steadyHands.js` steadyOn); `?pilot=` pins it |
| hints, words, button tips, skipper's voice | always on; the skill model quiets a learned line; `?words=` stays |
| crew's net, gennaker, your sailing | no rows: a taken sheet stays with the player; the gennaker is auto; the skill model learns the player, PRO is "I race" |
| key hints | no row: the keys panel (H or its tab) shows the keys; a stored off starts it closed, once |
| sound, music, effects, music pick, boat radio | no rows: Conditions › Sound has mute (saved: `saveMute` in `ui/settingsStore.js`), play, next, volume; music always shuffles (`pickStore: null`); the buses are on; the boat's radio is off |
| display, HUD, language | always auto, auto, English |
| boat camera, performance stats | always close (`?boatcam=far` stays, no stored choice); the stats button above the keys panel's H |
| larger text, Tessie's invert | the default text size; invert off (no row, no stored key) |
| race level | the race hub's aids dial |
| quality | kept; a v1 `balanced` reads as Auto |

**Stored values.** The store `lakeshore.settings.v1` is shared with `/classic/`, so nothing is cleared. `ui/retiredSettings.js`
`v2Settings` (the page's one store, `ui/settingsStore.js`) reads only the retired keys the shared `src/` code still reads (`RETIRED_KEYS`: `crewTrim`, `edgeInstruments`, `keyHints`, `hud`, `music`, `profile`) as v2's value, so an old "off" cannot switch a rule off or silence v2 with no switch left. v2's own code holds the other values as constants. The shim has a delete condition in its header. `sound` is still read as
stored (Conditions' mute writes it). `v2/tests/setup-dedupe.test.mjs`, `conditions-mute.test.mjs`.

**Pages over the live lake (ui/lakePage.js, ui/chart/mapScreen.js, main.js, ui/sail.js; feature `setupScene`).** On a desktop and
a tablet every Help page on the card (Setup, Keys, What's new, Credits, About and its Send feedback) and the books that open in their
place (the Photobook, the Logbook) show the live lake beside them, not the chart, so a change is seen at once and the boat is in view.
One path for all of them: a book opens with `openOver(id, box)` (`#lk-load[data-over=<id>]`, the Menu card steps aside); `lakePageWanted`
says when a page is over the lake; the map screen then fades the chart out (0.35 s), stops its frame loop and sets `<html data-lake-page>`
(nothing blurs the lake). The camera turns about its own eye (eased, a cut under Reduce Motion) so the boat sits in the middle of what
the page leaves (`frameRight`: the open book's right edge, else the card's; `lakeShift`: none when the page leaves under 34 % of the
width); the eye, the boat and the sim are untouched, and the game runs on behind the page exactly as under the Menu. At home the top bar
and the cockpit step aside as in the Menu (`cardUp` in sail.js). A page takes Setup's place (`pagePlace`: Setup's card's left edge, its
right edge kept left of 70 % of the width less 16 px): the Photobook fills that place's height; the Logbook keeps its proportion there
(a spread at 1280 x 720, its type scaled with its width; one page on a tablet) and opens there in play too, the boat framed beside it,
so it has one look: navy pages with cream ink. A phone's pages fill the screen, so the lake stays paused under them (`setupScene` off:
no extra frames). No URL flag.


## The UI (M4: ui/*, render/cockpit.js, render/cockpit/*)
v2 plays like v1's Sail with v1's UI: the same top bar, the same cream 3D cockpit with its dials and controls, the same
skipper's line and hints, the same helm view, the same keys. **v1's DOM UI runs as it is** (three-free modules imported from
`src/`; the guard pins them, § Shared modules): `ui/viewSwitch.js` (the bar: Menu, Boat | Helm, Music, Full, Setup, the wind
picker, the ship's clock), `ui/calmHud.js` (Full, Calm, Instruments, Clear, the fold, H), `ui/controlsHint.js` with the sloop's
skills and words (the skipper's line under the bar), `ui/captainView.js` (the wind dial) and `ui/chartplotter.js` (the small
chart; mounted once the terrain is whole), the station's `controlPanel.js`, `throttleLever.js`, `tackButton.js`, `proRecess.js`,
`trimPanel.js`, `foldButton.js`, `dialFaces.js`, `helmInput.js`, `helmLayout.js`, `helmStyle.js`.

| File | What |
|---|---|
| `ui/m4.js` | main.js's plug-in (marked M4 blocks): the cockpit's pipelines before the first frame, the views (also for a headless `?view=helm`), the UI chunk loaded beside the first frame (`import('./sail.js')`), the station's hands around the boat's step, `?filmui=1` |
| `ui/sail.js` | what v1's deck, controllers/sail.js, stations/sloop/index.js and shell.js mount on a Sail page, wired to v2's sim and the shared WindField (services registry: `src/sim/core/services.js`) |
| `ui/station.js` | v1's `helmStation.js` in its cockpit form, without three: the same DOM, gestures, let fly, readouts, instruments' raised views, fold mark; `cockpitRects()` the hit layer from the rig (pure; within 2 px of v1's rects, `tests/station.test.mjs`) |
| `ui/views.js` | the follow and helm views and v1's ≈ 1 s move (`HelmCamera`, `ViewBlend`, `blendPose`); `main.js` now takes the pose's `up` (the helm view's horizon tilts) |
| `ui/keys.js` | the UI's keys (C the view, Space the round key, P Photo, 1–5 the points of sail; H is the keys panel's, M the seamanship's moor; no gybe or chart key), held to v1's KEYMAP |
| `ui/nav.js` | the nav column on the left edge: v1's `navColumn.js` and its `passage` service as v1's shell wires them (§ The nav column) |
| `ui/plan.js`, `ui/planChart.js`, `ui/lakeBox.js` | the passage plan on the enlarged chart: v1's planner and course as v1's attachChart wires them, on the whole-lake chart from the baked grid `ui/planChart.bin` (the bay level v1's navigator chart; § The passage plan) |
| `render/cockpit.js` | the cockpit on the GPU (below) |
| `render/cockpit/asset.js` | the CKB1 reader (gzip, the JSON, the planar vertex streams, the atlas PNG, the PRO cover's frames), `composeNodes` |
| `render/cockpit/switches.js` | the toggles seated as a boat's switch panel: each bat, its nut, boot and shadow 25 mm higher, its word 85 mm lower on REEF's word's line, DAWN's cap placard at 0.8 so ANCHOR's lit bat clears it (`seatSwitches`, in `render/cockpit.js editCockpit`) |
| `render/cockpit/rig.js` | v1's cockpit3d.js `set()` on the baked nodes (toggles, key, needle, lever, TACK, MOOR, BINOS / VHF, PRO cover and cars, the fold's tip and sink, the faces' backlight, the night labels), the wheel and the winches as helmStation turns them, the compass card, the camera (v1's `cockpitView`), the projections |
| `tools/v2-cockpit-bake.mjs` | the bake: v1's own Sail page in headless Chrome, its cockpit serialized (237 nodes, 146 draws, 58,627 triangles, 60 materials, a 2048² atlas of the engraved words, the compass card, the blob shadows and the sole's AO) → `assets/cockpit/{desktop,phone}.ckb.gz` (1.13 MB, 1.06 MB; committed; re-run after any change to v1's cockpit) |
| `tools/v2-ui-film.mjs` | a film of the live UI with scripted hands on the film clock |

**The cockpit's drawing.** No pass and no target of its own: it draws first in the scene pass with its own camera (v1's
full-frame 50° lens, the `cockpitView` solve that lands the hub at 99.6 % and the cap's lip at 89 % of the height) and its depth
squeezed into the reversed-depth band [0.99, 1] (nearer than anything the world draws past 0.505 m), so the terrain, the water,
the forest and the sky behind it fail the depth test and are never shaded; its glass, dome, engraved words and soft shadows go
last in the same pass, blended. Lit as v1's look/cockpit-light: the world's sun and sky only (`BOAT_HEAD`'s `sunPerp`,
`ambientAt`, `skyRadiance`, `ggxSpec`), the light turned by the heading as v1's root turns, no lamp of its own; the backlit parts
(the faces, the lit amber, the words' floor) in screen terms (÷ the exposure). v1's cockpit materials (`cockpitMaterials.js`) in
WGSL: the satin gelcoat with the shell's own occlusion from its `sh` attribute, the teak cap and the caulked sole with its baked
AO map, brushed stainless, powder coat, the smoked glass's salt haze, the braided sheets; the glTF wheel's materials as they are.
The two dial faces are v1's `dialFaces.js` canvases (drawn from the wind dial's SVG and the small chart's canvas), uploaded only
when redrawn (≈ 4 Hz, ≤ 10 Hz while trimming). Pipelines: +4 (opaque, blended, blended with depth, blended with a depth bias),
41 in all, 0 after the first frame.

**Seams in src/ (v1's behaviour byte for byte):** one. `src/stations/sloop/cockpitView.js` holds cockpit3d.js's pure head
unchanged (`COCKPIT`, `COCKPIT_PHONE`, `cockpitConsts`, `LABEL_MODES`, `labelConsts`, `cockpitView`); cockpit3d.js imports
and re-exports it (`tests/cockpit-rig.test.mjs` checks the objects are the same). Copied, not imported (their modules import
three): helmStation.js's `WHEEL_PAD` and `WINCHES` and its cockpit-form logic (`ui/station.js`), deck.js's camera chain
(`ui/views.js`), cockpitMaterials.js's shading (WGSL), v1's helm rules for the wheel, the winches and the Tack assist
(`sim/boat.js station()`, with v1's `LetFly` for a click on a winch: the sheet thrown off, a second click grinds it in).

**The hands:** the wheel (a drag about the hub, a scroll, ← → when focused), each winch (crank, drag, scroll, the ▲ ▼ steps;
the main's sheet through `HandSheets.nudge`, the jib's on `ctl.jibTrim` inside `jibTrimRange`), TACK and Space (v1's
`TackAssist` through `pads.ext`), the throttle lever and the key (v1's notches and auto-start on `phys.engine`), SAILS (the
crew's furl) and REEF, PRO and its four sliders (the traveller, the jib lead, the vang, the backstay onto `ctl`), the fold
mark, the bottom strip and H, the instruments' raised views, C and the bar's Boat | Helm, 1–4 and the bar's wind picker
(`WindField.setLevel`, blown in over 25 s). A phone held sideways gets the phone bake and v1's thumb-slide steering zone.

**Photobook downloads:** the buttons save the full files from the wallpaper host named at build by `VITE_WALLPAPER_BASE` (no trailing slash); until it is set they save the 1920 file the page ships. `node tools/stills/wallpaper_host.mjs <dir>` lists the files the host must hold (3840 x 2160 for each picture, 1290 x 2796 where a row has `phoneFile`) and which a folder lacks; `--cors` prints the bucket's CORS rules (`tools/stills/wallpaper-host-cors.json`: GET and HEAD for the site's origin). A touch device fetches the file into a blob so the share sheet can save it inside the tap, and a desktop does the same for a file on another host: both need those rules. A host with none still works, as the button then opens the file in a new tab. Set `phoneFile` on a row only after its portrait file is on the host.

**Budgets (2026-11-13, M5 Pro, headless Chrome, 2560 × 1600, live page, `?gputime=1&gov=0`):** the cockpit's GPU cost,
interleaved A/B in one page (shown | hidden every 2 s, 3 windows each, per-frame totals): +0.13 ms total, +0.05 ms in the scene
pass (its 146 draws cost about what the world it hides would have). Worst frame while the cockpit folds and rises and the view
switches there and back: 19.8 ms. Pipelines after the first frame: 0. JS gzip: the first-load chunk 133.9 → 156.5 kB (+22.6 kB:
the cockpit's renderer, rig and reader, the views, the pedestal instruments, v1's LetFly); v1's UI is its own chunk loaded after the first
frame (98.3 kB gzip + 5.4 kB CSS); the cockpit asset 1.13 MB (desktop) or 1.06 MB (phone), fetched beside the first frame.
Layout reads: none in v2's own code; v1's calmHud reads the bar's box each frame while a pointer is over the page, so v2 runs
`calm.update` first in the frame, before any DOM write (a read on a clean layout forces none).

**Still different from v1's UI:** (the home card, the loading reel, the first visit, the Menu card and Setup: § The front door
below) the Music menu drives v1's beds (§ The music) (the binoculars and the VHF: § The binoculars and the VHF; the clock menu: § The day clock and the keys panel); the anchor and MOOR need v1's ground tackle (the switch is drawn, a press says
so); an upright phone draws v1's grid form since #2 (§ The phone's controls);
the cockpit is
drawn at the scene's resolution (v1's crisp second canvas on dense phones is not ported: left, #46).
**SAILS in the key's recess, MOOR · ANCHOR · REEF, the engine's start / stop on the lever, and the control hints (2026-11-28;
`ui/controlHints.js`; they replace the UP · ANCHOR · MOOR rotary of the same morning):** the engine key and its dial are gone
(`COCKPIT.engineOnLever` in the bake); the start / stop is a stainless push-button with a black rubber cap on the throttle lever's box,
facing the helmsman (a modern engine's start / stop pad beside its lever), its ring amber while the engine runs, the cap dipped 6 mm
while it cranks; it sits high on the box's face (0.66 of its height, R 0.026 m) so its 44 px hit cell is whole on a 720 px screen; the hit
layer's `key` anchor stands a little above it and the throttle column's own rect ends above it (`ui/station.js`); I stays.
**The switch panel is one continuous recess** (owner, 2026-11-28: "one continuous panel like the pro panel, not two pieces"; never a
cream gap between two switches): SAILS · MOOR · ANCHOR · REEF in one black recess `[1.01, 2.29]` m: the three toggles at one pitch (0.28 m: 1.19,
1.47, 1.75; about 40 px apart at 1280 × 720), REEF's rotary at 2.12 with its ring of glyphs tightened to 0.13 m (`COCKPIT.reefRing`) so its A
stands off ANCHOR's placard by the same clear space the placards keep between them, the same margin at both ends, the toggles at one
height and size, their placards on one baseline: a **MOOR toggle** of SAILS' kind (the dock's `moor` row, and the M key: down, the crew's look round on the press, `sim/seaCrew.js`, and
the assisted moor, `sim/moorAssist.js`: a free ball in sight within 60 m or a pier within 25 m, at any speed, the crew slows her and brings
her in on the engine and the helm and the tackle picks up the pennant or makes the lines fast (`MOOR_V2`: 6 m hook; `DOCK_V2`: 3 m lines);
a hand on the helm or the lever stops them; farther, the skipper names the nearest free ball, or "No free ball in sight"; up, let go, or
cast off in the slip; no lamp asks for it; lit while the crew brings her in and while she is made fast; a phone's flat controls
always show a Moor pill left of "⋯", as the anchor's control. Every MOOR surface reads one spec, `ui/seamanship.js moorSpecOf` (lit,
press): the cockpit's rocker, the grid's push, the flat pill and the upright phone's Moor cell), the plain **ANCHOR toggle** with its lamp as before the rotary (J's rule: lit while the anchor is out or she is on
a ball), the REEF rotary unchanged. The cap's push-button is DAWN's alone. The cockpit's cells come from the bake's own `t:` anchors
(`ui/station.js cockpitRects`), so a toggle added to the bake's row gets its cell; `controlPanel.js COCKPIT_ONLY` holds the MOOR rocker
cell (the grid and the phone keep their small MOOR push). **Each bat stands above its word:** a panel toggle over its engraved word, never across it, thrown on or off, at desktop and iPad sizes (`render/cockpit/switches.js`; the throw `rig.js TOGGLE_THROW`, 30° up from the panel's normal when on, 12° down when off; `tests/cockpit-switches.test.mjs` fails when a bat's screen box meets any word's). **The control hints:** each frame `createControlHints().step()` reads the
seamanship and says which switch is wanted and when the skipper's line should name it. **The hinted switch glows so it is seen at 1×:**
its lamp wears the cue material, which breathes between `CUE_GLOW` and the lit lamp's full amber at 1 Hz (a raised cosine; under Reduce
Motion a steady 0.85), and its placard word glows the lamp's amber with it (the day map's cream letters lit in `HINT_INK`, `HINT_WORD` × the pulse; the
engine's button ring the same); it clears when the hint does (`render/cockpit/rig.js`). The line comes once per situation after its wait, with a 90 s cooldown before the same situation
says it again, never in a race or while a pilot drives, nor within 15 m of a pier (ANCHOR and MOOR have none: they are always pressable
and the crew looks round on the press, so nothing scans for balls or anchorages while she sails): the sails down and
out of the harbour basin for 8 s "Clear of the harbour — flip SAILS to hoist"; drifting under 0.4 m/s with the sails down and no engine
for 12 s "No way on — start the engine on the lever, or flip SAILS" (SAILS and the engine's ring glow). The lines are text only (no
clips), classed TIP with a LEAN_REPEAT row (60 s, 8 a session). The bakes carry one more placard word (MOOR: a day and a night texture, about 16 KB gzipped):
desktop 58,261 tris, gz 1,244,894 B (`v2/tests/cockpit-asset.test.mjs` GZ_MAX 1,250,000); the pill table (`ui/controlTips.js`) names the
MOOR switch and the engine button. Brief: research 108 (private). `tools/v2-cockpit-bake.mjs` re-bakes the three assets.
**#46 (2026-11-14):** the night words switch on: v2/ui/sail.js runs v1's theme (`src/ui/theme.js`, since M5e) on the running
clock; checked on live pages (21:36 frozen, and 18:45 run at `?timerate=300` into 22:05: `data-lk-theme=night`, the cockpit's
label materials on their night maps, SAILS / ANCHOR / REEF / PRO in the night red); the note here was stale. **An ultrawide's
coaming:** v1 rebuilds the shell at hw = 3.3 × aspect / (16:9); v2 now ships a third bake, `wide.ckb.gz` (1920 × 720, hw 4.95,
1.13 MB, `tools/v2-cockpit-bake.mjs --only wide`; the desktop and phone bakes re-run byte for byte), loaded for a desktop wider
than `WIDE_AT` = 2.05:1 (`render/cockpit.js cockpitBake`, at load). Its ends leave the frame at 2.1:1, 21:9 (2560 × 1080) and
8:3; 32:9 still shows them (a bake at 32:9 would cover it), and from 16:9 to 2.05:1 the desktop bake still shows its ends a
little (the wide bake there pushes the dials onto the screen's edges).

**Deliberately unlike v1 (owner, 2026-11-14; BACKLOG-v2 #60, #61):**
- **The throttle's word only when touched** ("This ugly FULL AHEAD yellow text should not always be on; the moment it is touched
  is enough"). v1 keeps the lever's one lit word (SLOW AHEAD … FULL ASTERN, NEUTRAL) on beside the knob for as long as the engine
  runs, with no timer. v2 (`ui/throttleWord.js`, wired in `ui/sail.js`) lights it on the player's own touch only: + − (held: while
  held), 0, a drag, tap, scroll or arrow key on the lever. It holds 1.5 s after the last touch, then fades in 0.4 s. Cruise's
  driver, the anchor and the engine's auto-start and auto-stop never wake it. v1's word, text and colour are untouched.
- **The cockpit shown whole or gone whole** ("completely show or completely disappear"). v1's Calm HUD left it half dropped: a
  winch peek (a luffing or stalled sail, a flying sheet, the ease hint) sank it only to the cap with the wheel faded, and a phone
  kept a faint wheel at 0.35. v2's `ui/station.js` (`cockpitTarget`) drives the 3D cockpit from one value, 1 while the dashboard
  is up and the cockpit not folded, else 0, eased over the fold's 0.4 s (the slide and the fade together). The peeks' DOM pieces
  (a winch's leaf, readout and steps; the throttle column) hide with it (`COCKPIT_WHOLE_CSS`). The idle, the fold, H, the helm
  view and the presets still hide it as before. Tests: `v2/tests/throttleWord.test.mjs`, `v2/tests/pages/throttleWord.page.mjs`
  (fails on the old code), `v2/tests/pages/calmHud.page.mjs` (now expects no peek).

## The dials as modules (2026-11-24: ui/dials.js, ui/station.js moduleFrame, render/cockpit/rig.js inst.plain, src/ui/captainView.js, src/ui/pointOfSail.js)
The chart dial (`src/ui/chartplotter.js .small`) and the wind dial (`src/ui/captainView.js .lk-cv`) are 2D modules of their own, the
default (`?dials=cockpit`: the old dials in the coaming's ends with their raised views, for one release; `?dials=top` stays).
- **Where:** desktop and tablet, bottom-left (chart) and bottom-right (wind) at the size the old dials rose to on hover (0.8 × `--lk-d`:
  176 px at 1280 × 720, 264 px at 1920 × 1080), each centred over its coaming end (`moduleFrame`: the faces' centres from the rig at
  rest, so a folded cockpit leaves them in place), 12 px over the bottom margin (clear of the fold tabs); the edge columns (the key
  legend, the nav column) stand 12 px above them (`--lk-edge-foot`); the helm view keeps their size; a tablet (no cockpit) keeps the
  wind module left of the sheet buttons (`ui/touch.js`). A phone keeps `ui/flat.js`'s compact corners under the top bar; a tap
  enlarges the wind dial (with its point of sail) and "⋯" steps out until a second tap.
- **When:** the mode table's `dials` key (`engine/modes.js showsDials`: Sail and Regatta on, Cruise off); Calm's idle dims them to
  0.45 and never hides them (`lk-dm-dim`; Calm's own rule that hid the chart's layer is overridden); Clear and a played thing (the
  played seam: Tessie) hide them (`lk-dm-off`); the pucks are gone.
- **The cockpit's faces** are plain dark glass (`inst.plain`: the face material's colour scale 0); nothing is shown twice. A thin
  crescent of that glass shows under each module's foot while the cockpit is up (kept: it reads as the module's housing).
- **The wind dial:** the no-go wedge about the true wind, a fixed half-angle `CAPTAIN.wedgeDeg` 42° (`src/ui/captainView.js
  createNogoWedge`: the wind's direction on the water eased with a 2.5 s time constant, her own turn moves it at once; the same
  under engine or with the sails down; the apparent-wind wedge with the leeway term ran to 90–180° near a stop or astern); the
  point of sail under the readings from the true wind with 3° of hysteresis (In irons < 40°, Close-hauled, Close reach, Beam reach, Broad reach, Running > 150°); a faint ring of those sectors about
  the true wind for a New player only (the bow's sector brighter). v1 keeps its wedge about the true wind (the options are off there).
- **The Chart at a glance (2026-11-28, `ui/chart/chartGlance.js`, the chartplotter's `glance` option):** the dial answers which way
  she heads and where she is in one look. North-up by default (players know the lake's outline north-up; `?chartup=head` keeps the
  heading-up card and its lubber mark): an amber N on a disc in the band at the top, the boat mark 1.9 × the old sloop (31 px long at
  176 px) in amber with a short amber heading line (0.34 × the radius) from her bow. The zoom steps between 1600, 3200, 6400 and
  12 800 m to the rim: the smallest whose inner 70 % holds the nearest land and a landmark (a birthplace or an anchorage past 250 m;
  the land only in a race), probed on 24 bearings each 40 m she moves; a step in waits until both fit in 55 %. The range ring is the
  scale label (½, 1, 2, 4 nm). The foot says where she IS: a birthplace within 320 m ("Lakeside Marina", "Off Fannette"), Emerald
  Bay inside the bay, "Mid-lake" past 1.5 km from every shore, "Off <point>" within 900 m of a named point, else the region
  ("South Lake Tahoe"). Three short lines at most: HDG, the place, then the depth (small; a set mark's row takes its place, and the
  depth comes back with the sounder's alarm). The nearest-anchorage row and its dashed line are gone (the anchorages stay on the
  map); the line still points to a set mark. A phone's compact dial keeps north, the boat mark and the zoom, not the place line.
  Tests: `v2/tests/chart-glance.test.mjs`, `v2/tests/pages/dialModules.page.mjs`.
- Tests: `v2/tests/dials.test.mjs`, `v2/tests/pages/dialModules.page.mjs`.

**The trimmed coaming and the dials in the sky (owner, 2026-11-27; the default; `?cockpit=wide` the old coaming for one release):** the two dial pods, BINOS and VHF leave the 3D cockpit. `render/cockpit/lens.js dropConsoleTools` hides the two buttons and their words and folds their bezels; `render/cockpit/trim.js` ends the cockpit at the console's outer corner with the original finish: the front coaming is cut clean at 2.22 m out (the last station where it is still its own box, the cap level at 0.40 m), everything outboard folds away (the side panels with the cap's rise to 0.81 m, the tall walls, the sole beyond), and the coaming's own cross-sections (its teak cap with its rounded edge, the cream under it) are swept on: a short straight run, a quarter turn aft round a vertical axis, then closed with their own face. No hump, nothing outboard; both sides mirrored. **The binoculars** (`lens.js addLens`), 1.8 x a real pair, lie straight on the deck the winches stand on (nothing under them), between the jib winch and the wheel, as far from the centreline as the throttle lever's ball (mirrored): the big objectives forward, the barrels tapering to the small eyepieces and their rubber eyecups aft, toward the helm. **The peek:** each small eyepiece's glass (`lens_peek`, the cockpit shader's `peek` kind) shows the frame's centre at a 3.5 x narrower field (`PEEK`), with a vignette and a faint sheen; the cockpit's own small pass after the scene (`ck-peek`, main.js) filters that crop into a 96 x 96 texture every frame and the cockpit samples it a frame later (no second render; measured 0.02 ms of GPU time at 1920 x 1080, 0.01 ms at 1280 x 720, the pass's own share on the M5 Pro). The binoculars take the old button's roles (the eyecups light amber while the glasses are up, the armour glows under the pointer, the hit cell's anchor on them), so a click or B raises the glasses. **The VHF has no player control** (owner, 2026-11-27): no button, no PRO cell, no trim-panel switch, no Conditions-sheet VHF, no drawer cell, no Locker row, no key; `ui/captain.js` is always on (a stored `vhf` off is ignored) and speaks by itself. The dials stand in the sky under the bar (`ui/dialsSky.js`): the Chart top-left and the Coach top-right, mirrored, at 0.8 × `--lk-d`; the Pro panel steps inward beside the Chart and the performance panel beside the Coach, a third of a dial below the dials' top (clear of the skipper's line), so no combination overlaps; a tablet stacks the dials on the left; a phone is unchanged. Tests: `v2/tests/cockpitTrim.test.mjs`, `v2/tests/captain.test.mjs`, `v2/tests/pages/dialModules.page.mjs`, `captain.page.mjs`.

**The two-boats cues (owner, 2026-11-27: "how can we visually not confuse ppl there are two boats and you are actually control the boat in front of you"):** cause and effect is already one state: the cockpit's wheel (`wheelAngle`), her rudder and her wheel (4 x, `render/boat.js`) all read `phys.state.rudderAngle` in the same frame, a winch's sheet moves her boom, the throttle her speed and wake; the close chase (`sim/camTilt.js BOAT_VIEW_CLOSE`, `sim/boat.js`) brings the chase to 1.15 hull lengths, 7° down, its yaw on her heading (0.25 s), so her transom spans about 335 px at 1280 × 720 and her turn reads at once. **It is the default Boat view in Sail and Regatta since 2026-11-27** (owner: "camera view use new view as default but give me a toggle to switch back if needed"); Regatta's chase is the same follow camera (its pre-start, beat and fly-over cameras are overlays on it and are unchanged); Cruise keeps v1's pose. `?boatcam=far` (no Setup row) is the view before (`BOAT_VIEW`). `?boatcam=close|far` wins for the start of a page. The close chase's speed camera widens the lens only (`speedDropK` 0: the far view's 0.6 m eye drop, 10 m from her, swung the horizon 0.75 px in a 5 s swell; `v2/tests/follow-steady.test.mjs` checks both views); its yaw follow waits while a hold has the chase off (the start's hero glance, `?camyaw`), under the anchor's bow look (its cap went 14 to 12°/s: the close chase reached 15.6°/s as she rounded up), and after a drag until the chase or the phone's recentre brings the view within 2° of her heading (a drag's look is never snapped back). In the marina the Boat view (close or far) becomes the marina view automatically (2026-11-28, after the sail-out's chase came in to 5.7 m of her and the crew went at the turn for the gap; a first try, the far view in the basin, stood 35 m off across the freestanding wall). Tied up, inside the berth's basin or within 25 m of it (`sea.berthed`, `sea.inBasin`, `sea.basin`; `camTilt.js BOAT_MARINA`, `marinaPick`, `marinaStep`, `marinaPose`) the eye stands 14 m from her, looking down from 22°, on her side of every wall: over the basin's water or a dock, never across or by a breakwater, never over land, with a clear line to her deck and cockpit (`marinaOk`). It takes the bearing nearest astern of her that passes, swinging round her (45°/s at most, eased) only over fair ground; where none can be reached it rises and looks further down (up to 80°, near the west arm on some winds). Clear of the gap it eases into the chosen view over 4 s (the hand-off about 33 m past the entrance), and back the same way; the Setup choice is unchanged. The wall rule (`wallRise`) lifts the eye, up to 6 m, so her sheer shows over a breakwater's 1.4 m crest; it never pulls the eye in (it used to, to 15 % of its distance). The eye's guard (`CAM_GUARD`, `guardPose`, last before the tilt) keeps every Boat-view pose at least 10.3 m from her middle, outside her hull and past the crew's 10 m on-board cut (`render/boat/crew.js crewShown`). Tests: `v2/tests/sail-out.test.mjs` (the eye along the whole exit: line of sight, hull width, guard), `v2/tests/cam-tilt.test.mjs`, `v2/tests/pages/sailOut.page.mjs`, (its page test went with the row). The golden frames that frame a sky or a show (`v2-sail-wind`, `v2-fireworks`, `v2-storm`, `v2-rainbow`) are pinned to `?boatcam=far`; the default-view frames follow the close chase. Tests: , `v2/tests/cam-tilt.test.mjs`, (its page test went with the row). (The cockpit's shared roll was tried behind a flag and dropped on 2026-11-27: the cockpit stays level.) One name: her transom carries "Halcyon" in gold italic on navy (`models/boat/hull.glb` name_letters); the console's nameplate (`render/cockpit/plate.js`, shader kind `plate`) carries it in the same colours on the PRO recess's closed cover, and leaves while PRO opens. The once-ever line "That's her ahead — the Halcyon. You're at her helm." is a lean-skipper TIP (`tip.helm.halcyon`, asked from `ui/sail.js` with the cockpit up; it waits for the first sail's intro). Tests: `v2/tests/pages/twoBoats.page.mjs`, `v2/tests/cockpitTrim.test.mjs`.

**The Coach's boat, shared (2026-11-25):** `src/ui/captainView.js coachBoat({ svg, scale, coach, rows })` draws the boat group (the wedge, the plan, the arrow, the words) into any 100-unit SVG; the cockpit's dial mounts it inside its ring and adds its own hit strokes; the live map lays the same group turned to her heading (`v2/ui/chart/mapBoat.js`, `v2/notes/plan.md`). The plan's size is per drawing (the dial's three sizes, the map's own).

## The day clock and the keys panel (2026-11-13: engine/clock.js, engine/flags.js clockParams, ui/dayClock.js, ui/sail.js)
The owner, 2026-11-13: "clock + legend" (v1's first-sail hint lines are not wanted in v2). BACKLOG-v2 #10 and #3.

**The day clock runs as v1's Sail.** A live page starts at `?hour` (v1 Sail's 18:45, `SAIL_HOUR`, when absent) and runs v1's day clock
(`src/sim/timeOfDay.js dayClockSchedule`, integrated into v1's `RateTable`): `DEFAULT_TIMERATE` = 10 game s per sim s by day, so
1 game hour per 3 real minutes at the 2 × game speed; golden hour and twilight at 0.6 × (the sun between −6° and +10°); the
deep night (under −12°) at the day's rate in Sail (owner, 2026-11-15: `engine/clock.js sailSchedule`, v1's table with
`nightMult` 1; about 19 real minutes under −12°, not 5), so Sail never says "The night passes…". Cruise keeps v1's 4 × night
(`cruise/plan.js cruiseSchedule`), without that line. The one night line is v1's night-sky sighting, "The stars come out…"
(`ui/dayClock.js starsCue`: v1's night-moment rule, the Milky Way's level at 0.8 or more for 6 s, deck coverage at most 0.6, no
storm; once a night), in Sail's bar line and Cruise's quiet line. The hour on v2's clock equals v1's `TimeOfDay` on that
table to 1e-9 h over two game days (`v2/tests/day-clock.test.mjs`). **The night wind (owner, 2026-11-15):** Sail sets
`WindField.nightHold` (`src/sim/wind.js heldHour`; v1 never sets it): the level's floor stays whole all evening and night
and the evening's own wind holds (about 195°), so the lake never goes flat while the player sails; at dawn (sun −12° to −6°)
it veers into the morning's wind; Cruise clears it (v1's calm night drainage).

| URL | clockMode | the hour |
|---|---|---|
| live, no `?timerate` | `day` | v1's schedule from `?hour` (18:45 when absent) |
| live, `?clock=flat` | `rate` | v1's constant 10 game s per sim s, from `?hour` |
| live, `?timerate=r` | `rate` | constant r (v1: an explicit rate has no schedule); with `?hour` it starts there |
| live, `?timerate=0` | `frozen` | stays at `?hour` |
| `?filmui=1&hour=h` | `frozen` | the film clock steps a pinned scene: the goldens' live hud frames keep 15:00 (no `?hour`: the day clock on the film clock) |
| `?headless=1` | `frozen` | every capture and golden; `?filmrate=r` (a film) runs it at constant r |

The `?hour` row matches v1 (owner, 2026-11-14, BACKLOG-v2 #36: "match v1: the clock runs from that hour"; v1's `timeParams`:
`?mode=sail&hour=13` reads 13:10 after 30 real s). It runs on the sim clock, never the wall clock: the URL contract's "no wall
clock in the scene" holds, and every capture, golden and film stays deterministic.

**The clock's API** (`engine/clock.js`; the VHF, the logbook, the fireworks and the wind's day read the time only through it;
`__velia.clock` on the page): `t`, `dt`, `steps`; `hour` and `hourAt(t)` in [0, 24); `hourUnwrapped` and `hourUnwrappedAt(t)`
(monotonic across midnight: the wind's day); `rate` and `rateAt(t)` (game s per sim s); `running`; `mode` (`day` | `rate` |
`frozen`); `cuts`; `setHour(h, t)` (a cut, the schedule runs on from it; `onCut(fn)` → unsubscribe); `setRate(r, t)` (a
constant pace from t); `resume(t)` (back to the clock's own pace). The hour is a pure function of sim time
and that history, so a capture stays deterministic. `stats().clock` carries `{ mode, rate, running, cuts, hourUnwrapped }`.

**What follows the hour, every frame:** the sun (`sim/sun.js`), the sky-view LUT and the aerial froxels (re-made every frame),
the cloud key (a band of rows a frame, cross-faded over 1 s), the terrain's sun shadow (re-drawn every 4th frame or on a 0.1°
turn), the exposure, the night's levels (airglow, stars, the Milky Way, the moon, the towns' and the boat's lights; the night's
data now fetched once the terrain's stream is done when the clock runs, so dusk never waits on a load), the theme
(`data-lk-theme`, v1's −1° / +1° switch), the storm's arc, the kayaks' evening and the fireworks (their show starts at 21:44).
The wind's day follows the clock (`WindField.setClock(clock.hourUnwrappedAt)`, as v1's core); a frozen capture keeps its own.

**The top bar's clock and time menu** (`ui/dayClock.js`): v1's `timeMenu.js` as it is on v2's clock: Dawn 05:36 · Midday 13:00 ·
Golden hour 19:15 · Night 22:30 · Fireworks, each a forward cut (`hourJump`) under a short fade (owner, 2026-11-18: 0.35 s to
dark on the sunrise's veil, the cut, one dark frame, 0.45 s back; `dc.step(dt)` each frame in every mode; an instant cut under
reduced motion). Its feature row (Fireworks) comes from
`src/features/timeRows.js`, the features list's new pure half (the one `src/` seam: `src/features/index.js` spreads it into its
row, `tests/features.test.mjs` holds the two lists to the same objects; v1's behaviour is unchanged). v2 does not run v1's
fireworks evening (`src/fireworks/evening.js`: no hints, no time-lapse, no show pace; owner, 2026-11-15): the Fireworks row is
a cut to 10 game s before the show, and the chart keeps its "Fireworks" mark at the viewing spot from 20:15 until the show is over.

**A sunset flash, fixed at its source** (`render/sky.js` TRANSMITTANCE_WGSL). With the sun moving, the boat, the cockpit and the
forest flashed warm for 1–2 film frames at ≈ 20:33 (the sun at −1.39°, 0.01° over the dip at the lake's 1.9 km). The
transmittance bake stopped each ray at the ground, and the tangent column (x = 1) met the ground or not by f32 rounding: half
the air, twice the light just before the sun set. The table's rays never meet the ground (every reader has its own planet
test), so the bake now marches each one to the top of the air. Only the last column changes; the light now falls monotonically to
the dip (`renders/clock/hours-quad.jpg` before, `hours-quad-fixed.jpg` after: 20:32:17, 20:32:32, 20:32:47, 20:33:01).
**The shadows to −2°** (`render/shadow.js` SHADOW_OFF_Y, `render/boat.js`). The terrain's sun shadow and the boat's own map turned off
under +0.57° (the sun's y 0.01), but the sun lights a surface down to the dip (−1.4° at the lake, −1.8° from the bay's highest
ground). On a setting sun every ridge and wall lit at once at 20:21 and the cockpit lost its shade: both maps now stay on until the
sun is 2° down, when no surface sees it (`renders/clock/hours-shadow.jpg`: +1.1°, +0.3°, −0.5°, −1.2°). No golden sits in that
band (the frames at those hours are 0 px moved).

**The keys panel** (`ui/keyHelp.js`, mounted by `ui/sail.js`; it replaced v1's key legend on v2, which v1 keeps): the keys for what is
on top of the focus stack, on the right edge. One navy glass plate (`--lk-glass`, 15 px caps, words at 84 % ink, caps at 94 %) of at
most nine rows hanging from a fixed top, and a 36 px glass button on the screen's right edge above the plate's top: × while open, H while
closed, the same spot. H (a focus-stack global: over every card, never typed into a field, no repeat, no chord, no pad or dock key) or a
click on the tab opens and closes it; the tab is out of the Tab order, so Space stays the round key. Rows by context, each a Keys page
row by id (`ui/keyMap.js` `KEY_PANEL`): the boat (W S, Space, C, TARGET (the double-click on the water, `KEY_MARK`: a mouse cap "2×"); B, I, J lit by the moments of `src/ui/moments.js` `readMoments`, M moor always;
then the Pro row R F, always shown, its PRO tag lit while Pro is on), Cruise, Tessie, the glider (its flight keys, then three tip rows
on reading its flight dial: full-width lines, no caps), the Menu's map and the binoculars. No row says Esc closes: every card closes on
Esc, so a card with no keys of its own (the T wheel only once drawn) has no rows and the plate and its button step out of its way. Independent of the cockpit: the fold, Clear, the Calm fade and the helm view never move it.
Out of the way while loading, on the first card and on a page over the live lake (Setup, Keys, the Logbook: the boat beside the card).
Open on the first visit, then as left (`lakeshore.keyhelp.v1`; a stored key hints off starts it closed once). Where a keyboard is the
hand (`src/core/features.js` `keyHelp`, live; `?keyhelp=0|1`; off in a capture). H no longer folds the cockpit on v2 (`calmHud.js`
`foldKey: false`); the fold tabs do. Tests: `v2/tests/keyHelp.test.mjs`, `v2/tests/pages/keyHelp.page.mjs`.

**The flight dials (`ui/aircraftDial.js`):** while the glider flies it owns both dial spots (Sail's Chart and Coach are off, as for
Tessie): top-left the moving map (Sail's chart drawn round the wing by `drawMap`, heading up, a 3 km rim, north riding the rim, the place
name in the foot), top-right the flight instrument, one round face read at 176 px: a light aircraft's airspeed indicator (indicated
airspeed in knots, 0 at the lower left over 260°; the normal range a solid cream arc from the stall, the caution range dashed, the
never-exceed speed a heavy radial line), a glider's variometer arc over the hub (total energy, so a pull-up's zoom is not lift; lagged 1 s; zero at the top, climb clockwise, ±5 m/s; amber in lift), the
rate in figures just under the hub, where the speed needle never passes in flight (the unit's word over the hub), and an altimeter
window at the foot (height above the lake; height over the ground under it). Amber lights only a range the needle is in that needs care
(the caution band, the margin over the stall) and lift, so the tip reads "Keep the speed needle on the solid arc". A craft is a row of
`AIRCRAFT` (its face: scales per unit, the vario's end, the map's rim) plus its indicated speeds from its own flight model
(`sim/glider/polars.js` `speedsOf`; `flight.js` `indicated`), so a helicopter is a new row and its own speeds. A tablet stacks the instrument under the map; Calm never dims
them (its idle rule reads the boat's dash, away all flight); T back to the boat hides them. Tests: `v2/tests/aircraftDial.test.mjs`,
`v2/tests/pages/gliderDial.page.mjs`.

**The chart follows the activity (`ui/chart/chartLenses.js` `LENSES.glider`, `ui/chart/flightLayer.js`, `sim/glider/chartAir.js`).**
The menu's chart takes the lens of who you are (`mapScreen.js` toMenu: the played seam's id), and the panel's pick changes it at once
both ways (`vesselPick`). Sail's own layers (the route, its pins and pill, the pilot's line, Sail's mark, your wake, the boat's track,
the wind's knots, the map boat with her speed) are Sail's lens only (`routes`, `wind`); Tessie's lens and the glider's draw their
player's own track (`sources.trail`: `sim/trail.js`, recorded by the played thing) and their own mark. The glider's lens: the flown
craft's top view in amber (`ui/crafts.js` `CRAFT_MARKS`), the hero: about twice the sloop's length on a soft navy halo, so it reads over
the lift and any ground; its height over the lake and the ground and its climb beside it ("427 m · 48 m AGL · +1.3 m/s", where Sail's
map boat reads her knots: under the mark, else over it, right of it, left of it or a corner round it, the first spot whose words touch
no drawn box (the air, the launch and its word, the mark, the boat's quiet mark, the chart's corners), no shown name and no line of
its own (the reach's ring, its track); else the first clear of the boxes and names; else of the boxes, and a name it still touches
gives way. It is placed after the names are laid out, so a moving craft lays none out;
the soundings keep clear of it; `flightLayer.js` `flightOverNames`, `flightTag`), and its air from the
played glider's `chart()`: the live thermals the air holds (rising air, not pins: a soft cream glow the core's size fading to its edge,
two thin rings in it and a small chevron rising at its middle), the region rows' ridge walls (a band out over the face while the wind blows onto it at 3 m/s
or more, else a dashed crest), the authored fields and the beaches round the launch that a touchdown grades sand (a sand-dotted shore: cream dots on a navy edge, a 5 px
gap at most, drawn after the names: the dotting breaks under a name, the heights, a point or a button), the launch's ramp ("Launch"
right of it, else left, and gone where both would touch the craft's mark or a button or leave the free chart), and the glide's reach to the lake's level (the craft's best glide from its polar, the ring carried downwind by the air at
the wing over the glide's time). The menu opens on it at 6 m a pixel. At the entrance its starts read "Launch near here"; in flight
each start reads "Launch here" (its pin's card, or the menu card's Start row, which opens that card): the menu closes and, under one veil,
the boat is placed at that start and the craft picked on the card launches from that start's own launch (`living/gliderPlayer.js` `fromStart`;
`sim/glider/launch.js` `others`: a launch nearer that start than any other, 1.2 km clear of another start's authored launch, so Off Fannette
flies the north wall of Emerald Bay and the narrows its own headland; a start on another level reloads into it with the glider carried, and
its first Launch is that start's own). Its card shows the glider's mark beside the pin and no water line. There is no Sail verb, the places keep their cards, the boat is a quiet second mark ("Back to
the boat": the activity switch's leave, the boat at the start last picked). The flight dials' map draws the same air in small over the chart without the sailor's marks (`drawMap` `sea: false`).
Tests: `v2/tests/glider-chart.test.mjs`, `v2/tests/chart-lenses.test.mjs`, `v2/tests/glider-starts.test.mjs`, `v2/tests/pages/chartActivity.page.mjs`,
`v2/tests/pages/gliderStarts.page.mjs`.

**The gliders: the hang glider, the sailplane and the paraglider.** The menu card's activities stand in one row of three equal
columns (SAIL | TESSIE | GLIDER: the cartouche over the name, the italic line a hover title; four or more fold into two ruled columns;
`ui/chart/panelPlan.js` `legendHtml`, `FOLD_AT`), the chosen one's strip under the whole row. With Glider picked the strip holds the
crafts, HANG GLIDER · SAILPLANE · PARAGLIDER (the two heroes first), three equal columns like the activities' but smaller: each its
icon in a small cartouche over its name, the chosen one's cartouche amber (`ui/activityArt.js` `CRAFT_ICONS`: the delta with its A-frame
and the prone pilot, the sailplane from above with its long wing and T-tail, the arched canopy with its lines and the seated pilot;
`ui/crafts.js` `CRAFTS`, `craftsHtml`), and the Glider cartouche draws the craft picked (`ui/activityArt.js`
`craftArt`: the paraglider's canopy, the sailplane's long wing, else the delta). A press saves the settings' `glider` (`hang` | `para` |
`sailplane`, the sailplane on a first visit); the next Launch flies it, T and the wheel fly the last picked, the end card's Launch
re-flies it and its other buttons fly each other craft (saved: "Launch · Sailplane · Paraglider · Menu"), and a change made on the card
in flight relaunches when the card closes (`living/gliderPlayer.js`).
**The option row and the starts on the card.** An activity's options sit under the legend as one segmented control, so they read as
choices of that activity and not as more activities: a rounded box on a navy hairline, three equal cells parted by hairlines, each a small
borderless icon over its word (`ui/activityArt.js` `optionIcon`; Sail's `MODE_ICONS`: a sloop under sail for Just sail, a compass with a
course across it for Cruise, a race mark on its start line for Regatta; the glider's `CRAFT_ICONS`), the chosen cell amber, and a caret on
its top edge under the chosen activity's column (`--lk-notch`, `data-opts`; Tessie has no options and keeps her caption). The starts are
listed on the card as tiles (`ui/chart/panelPlates.js` `startsHtml`: the start's pin, its name over its shore, the chosen one on an amber
wash with its pin's head amber; a pick selects its pin on the map), only those the activity and mode can use (`panelPlan.js` `startRows`,
the mode table's rows): Sail's home mode every start; Cruise every start but the harbour's slip; a race one fixed line (its race sets the
start); Tessie the starts in 10 m of water or more; the glider's Free flight every start, indented under its tile; a course none. Past the
card's room the start tiles scroll inside their own area (`fitLists`, down to one tile), then the course tiles (down to two), so the go
button, the page links and the foot stay on the card at 1280 x 720 in every activity and mode; never the page. The Start plate is gone.
**The courses on the card** (an event list, as racing and flight games show their events: a tile each with its type, place, medal and
best; `ui/chart/panelPlates.js` `coursesHtml`, mounted by `panelPlan.js`): under the crafts, a head (COURSES), then a tile per course
in `sim/flightCourses.js` order and Free flight last. A tile: its ring (amber when chosen, on a soft amber wash), its name, its kind and
the shore of its start in italic ("Ring run · Emerald Bay"; a craft it does not allow: the crafts it does), its best and medal at the
right (one set per course and craft: `ui/gliderGame.js` `bestKey`). A course's tile is its place: a pick selects its start's pin on the map (`birthplace.pick`; one on another level is saved
and the page reloads into it on Launch), and the Start row shows only under Free flight, indented as its own line. The go button names
the pick (Fly The Narrows; Free flight: Launch; in flight Resume, or the new pick's word: `vesselPick.go`, `.changed`). First launch opens
the sailplane cockpit in Free flight. Saved selections take precedence. Selecting an incompatible aircraft returns to Free flight.
Choosing a course selects a compatible aircraft before launch. The camera stays under manual control after the first view change.
The arrows walk each radio group and pick. Tests: `v2/tests/panel-plates.test.mjs`, `glider-menu.test.mjs`, `menu-legend.test.mjs`,
`v2/tests/pages/gliderMenu.page.mjs`, `menuLegend.page.mjs`, `gliderCourse.page.mjs`.
While you fly, the top bar's sub-mode slot holds the craft control (`ui/topBar.js` `craft`, wired in `ui/sail.js` from the played thing's
`crafts`, `craftId` and `switchCraft`), the camera ▾'s kind (`ui/barPick.js`): the craft flown, its mark (`ui/crafts.js` `CRAFT_MARKS`: each craft's own,
the hang glider's a plan view, so it never repeats the activity's glider beside it), its word on the cream pill ("Hang glider") and a ▾;
its menu lists the three crafts in the card's order, the flown one lit, and a row flies that craft, saved as the card's pick. Aloft the
new craft takes over under the veil
where the old one is, on its heading at its own trim speed, never under 150 m over the ground below (`LAUNCH.clearM`) and the sailplane
never under its tow release (850 m over the lake, `LAUNCH.tow.upM`), the launch's thermal and eagle kept; on the ground or in the lake
the pick is a fresh Launch in that craft. No key (keys stay for what a pilot needs mid-flight). The camera ▾ wears the camera icon
whatever the view (the views' paint repaints only the button's hidden view icon). Tests: `v2/tests/glider-views.test.mjs`,
`v2/tests/pages/gliderCraftBar.page.mjs`.
Each craft has its own views, cycled by C (and the top bar's camera ▾ in the same order), each change under the dip, the view kept
across a relaunch, T and the other craft (the same view, else the one in its place; `sim/gliderCam.js` `RIGS`, `living/gliderPlayer.js`
`viewsOf`): the hang glider's and the sailplane's Chase · Pilot · Wingtip · Side, the paraglider's Chase · Wingtip · Front ·
Side (each frames its canopy and its pilot together; from the seat the canopy is overhead, so it has no pilot's eye). Wingtip:
a camera fixed out on the tip looking in at the pilot (the sailplane's: on the tip's top, along the wing at the cockpit), riding the
bank with the horizon near level (30 % of the bank, at most 10°). Front: ahead and to the side, looking back. Side: a slow
three-quarter orbit (55° to 125° off the nose and back over 60 s, about 4°/s at most; held at 70° under Reduce Motion); front and side
pull in toward the craft when a hill would come between. The views outside the pod keep 3 m over land and 1.5 m over the lake and clear of the wing (`wingClear`); front and side take no roll. Tests: `v2/tests/glider-views.test.mjs`,
`v2/tests/pages/gliderViews.page.mjs`. The sailplane: its rig `GCAM_SAIL` (the chase 22 m back and low, the whole span and the T-tail
in the frame). One flight model, one row of `sim/glider/polars.js` each: the paraglider's EN-B polar (trim 40.6 km/h at the
lake, best glide 8.5, minimum sink 1.20 m/s; A/D one brake, S both, W the bar), a 200–300 m launch band (`sim/glider/launch.js`), its
chase 24 m back (`sim/gliderCam.js` `GCAM_PARA`), a lower rush and the brakes' flutter (`audio/gliderMix.js` `VOICES`), its dial face to
40 kn with a canopy mark and Vne at the bar's end. The canopy (`render/paraMesh.js`'s figures, the Blender model `v2/assets/gliders/para.glb`
(`tools/gliders/build_free.py`): 45 cells bulging between their ribs on an arc, thinning and pulled taut toward the tips, the risers, the
seated harness fitted round the seated figure (`tools/gliders/seated_figure.mjs`) as one padded navy shell (its back protector's
top rolled shut, the seat's front a rolled bolster clear of the thighs and the calves), its dark webbing (the leg loops flush round each
thigh, the back's straps running on over the shoulders) with its matte airbag a rounded cushion under the seat and behind the hips; 198 lines from the risers drawn by code; the kayakers' figure
seated with its hands on the toggles, in the flying kit Blender builds over it, `tools/gliders/build_kit.py`: a jacket with its collar
and cuffs, gloves with gauntlets) swings 7.5 m over the pilot
(`sim/glider/swing.js`, drawn only), bends its trailing edge with each brake, and drops to the ground ahead of the standing pilot after
a landing. Tests: `v2/tests/para-flight.test.mjs`, `para-mesh.test.mjs`, `glider-player.test.mjs`, `v2/tests/pages/gliderPara.page.mjs`.
The sailplane: a single-seat glass club sailplane's polar (XCSoar's club two-seater points at its 26 kg/m²: trim 80.7 km/h at the lake,
best glide 32.6, minimum sink 0.72 m/s, W full 161 km/h; a heavier roll, τ 0.8 s and 17°/s; a 45° bank), so the energy game is the flight
model's own: a pull at 150 km/h zooms it about 60 m back to 80. The normal free-flight tow releases 850–950 m over lake level.
The ridge approach aims through a broad, drifting column with a shore in view. Both a straight glide and a circling flight must
clear the terrain for two minutes, with a 60 m climb in the turn. Otherwise the tow releases over the lake.
The airfield winch and wave release have their own heights. Its chase sits 22 m
back and its pilot's eye under the canopy (`GCAM_SAIL`), its sound a hiss over the canopy (brighter, quieter, a third of the buffet), its
dial face to 140 kn (260 km/h) with a plan-view mark. The airframe is a Blender model built by script (`tools/gliders/build.mjs` runs
`build_sailplane.py` headless on the figures of `render/sailplaneMesh.js`; `--check` builds twice and compares the bytes with the
checked-in `v2/assets/gliders/sailplane.glb`). Blender models the fuselage on the `BODY` sections (a tadpole: the nose cone, the full pod
under the wing, a sharp waist behind it into the slim boom) as a subdivision surface, the canopy's opening cut along its swept outline
(`CANOPY`: the windscreen's lower corners `sweepF` aft of its top), the skin made a moulded shell whose bevelled lip is the canopy's frame,
the glass on the same edge, the wing's root fairing and the fin's fillet into the boom, and bakes the ambient occlusion on the near and
mid levels (the root, the lip, the tail's junction: each vertex's tenth float, `render/gliderMesh.js` VF; the sky's light and the polish's
mirror take it). With them: the double-tapered 15 m wing with its winglets that bends up with the load, the ailerons and airbrake plates
as their own nodes on their hinges, the T-tail and its bullet, the wheels and their doors, three levels and the inside seen through the
glass; the kayakers' figure semi-reclined in a cap; white gelcoat. From the seat (the eye 0.28 m over the axis, pitched 6° down, a 60°
lens: since 2026-12-15, was 13° and 70°) the cockpit model (`sailplane-cockpit.glb`, fetched only the first time the eye sits in the
cockpit and drawn in the inside's place) shows the cockpit of the reference photo: the canopy frame's arch round a club sailplane's
narrow instrument pod sitting low ahead of the knees (`PANEL_POD`, `podAt`: its black face with three round instruments in thin bezels, the
airspeed on the flight's airspeed, the vario on the total-energy climb, the altimeter on the height, each on its own scale (`PANEL.dials`:
major and fine graduations, a figure at each major, the airspeed's green and yellow arcs, a tapered white needle on a black hub cap); the
small black limits card with its red band and white keyline, the labels and a warning card, their print in lines of words; the radio's
grey daylight LCD in its faceplate; the matte black paint chipped through in one or two patches (`PANEL.wear`: a few crisp pale flakes
and a few scratches); a flocked shroud forward to the bulkhead under the frame), the compass's dark sphere behind a round bezel ring in its
square black housing (a screw in each corner, a rounded, bevelled hood across its top: `COMPASS.hood`, `COMPASS.ring`) on the visor's lip, its lower part over the
panel's top and the arch running behind its middle, the grey painted cross tube under the pod and the saturated yellow T of the tow
release, the stick, the airbrake's blue and the trim's green levers, the pedals, the grey tub in the cockpit's shade (`TUB.open`), dark
in the footwell and darker down into the floor (`TUB.low`); the frame round the opening the fuselage's own moulded lip (`FRAME_CODE`,
`FRAME_LOOK`: a thick edge, 25 mm across, of aged off-white gelcoat under the acrylic, rounded over its thickness by Blender's bevel,
matte with a weak sheen, a grime line by the seal, grime streaks and chips along the lip, the wall under it the cockpit's grey, darker
the deeper it runs; a dark rubber seal where the glass sits on it, the glass's black band along the sills only a seal's width from
the seat, `SAIL_GLASS.frameIn`); the red yaw string taped on the outside of the windscreen on its centre line, a 4.5 mm strand of wool
thinning to its free end and leaning as wool lies, its frosted tape tab showing over the compass's hood from the seat (the wool's red
under it), so the wool runs from the tab up the windscreen as in the photo (Blender lays both on the modelled glass; `render/yawString.js`: it streams aft in the airflow and its free end swings with the slip along the pane's curve; at rest with no
air, after a jump in the attitude and once another craft is flown), and the glass seen from inside (whichever way the eye looks from
the seat: the cockpit faintly mirrored at a grazing angle, the sun's haze through the pane, the sky's soft sheen where the bubble turns
away, taken on the bubble's smooth surface, `glassN`, so no rings of sheen show over the sky; a few bugs on the windscreen,
`SAIL_GLASS.bugs`). The eye in the pilot's own head draws the figure without its head and neck (`render/gliderPilot.js` `eyeInHead`), so a glance
round shows the wing, never the face or the cap. The nose falls away under the canopy's front frame (its deck drops 0.09 m in the 0.45 m
ahead of the frame, hidden from the eye by the frame's arch) and the wing roots sit 0.6 m behind the pilot's eyes, so a forward look shows
neither (as in the glider itself); a drag to the side shows the wing; the canopy is its own see-through pass (`render/glider.js` `glider-glass`). It lands on its wheel and comes to
rest on a wingtip. Tests: `v2/tests/sailplane-flight.test.mjs`, `sailplane-mesh.test.mjs`, `glider-player.test.mjs`,
`v2/tests/pages/gliderSail.page.mjs`.

**Low flying, the crash and Try again.** The trees are a surface: the crowns a wing meets are the forest's own records, read back from
the GPU whenever a place or scatter moves them (`render/forest.js` `readTrees`, `sim/glider/canopyTop.js`: each crown its card's outline
from the side, the cover's forest standing 16 m where no record is indexed). The settle guard stays for a town and its roofs only
(`render/buildings.js` `roofAt`). A contact past the craft's crash lines (`sim/glider/polars.js` `crash`: any crown at a flying speed; the
ground over 5 m/s down or into a slope over 4 m/s; rock over 2.5 m/s; the water over 3 m/s down or 10 m/s over it, never within 30 m of
a boat) is a crash, its cause the low stall (a break in the last 4 s: the break drops the nose about 20° and the low wing 15°, 10–14 m
lost, `flight.js`), the lee (the row's `lee.s`, 5 s, of the ridge's sink) or its surface (`sim/glider/landing.js`). The show (`living/gliderCrash.js`): the
hit moves as a small jointed simulation from the contact's speed and attitude (`sim/glider/tumble.js`: the wing's halves and tips, the
frame, the lines, a pilot of about ten parts with joint limits; gravity, drag, the branches' drag and catch, the lake's buoyancy, the
ground's friction; 120 Hz, seeded by the contact's place). In a crown the part that met it is caught and a tip yaws the wing round it, a
hard-struck leading edge folds up and stays bent (`render/glider.js` `HANG_FOLD`), the pilot ends hanging; the sailplane's struck
tip yaws the airframe round it, then (with the fuselage in or just over the crowns) its outer panel tears off at the joint and stays
in the crown while the fuselage slides on down through the boughs at about 3 m/s (`sim/glider/tumble.js` `SAIL_SHED`, drawn by the
wing's vertices outboard of the joint); the paraglider's canopy
deflates and lies over the crown, the lake or the ground (`PARA_COLLAPSE`); a shallow fast arrival skips once on the lake; the ground
takes the first blow and the craft slides and tumbles a few metres. Every part is at rest within about 2.5 s and 5 m (of a caught tip);
the pilot then sits up or hangs upright. The wind cuts to silence (`audio/gliderMix.js` `cut`), branch cracks, a thud or the splash
(`audio/gliderCrashSound.js`) and a burst of brown-green needles and small twigs thrown out of the crown, dust, or a few soft
grey-blue drops (`sim/glider/crashFx.js`, the motes' pipeline: the splash's foam one thin lacy sheet on the lake whose edge spreads
as a ring to 7 m over 5 s, `FOAM_SHEET`), with dust or spray again where each part strikes along the slide; the struck crown shakes and
two or three of its boughs stay bent down (`render/forest.js` `CROWN_HIT`, `BOUGH_BENT`); at 0.6 s the last 1 s and 1.4 s of the
hit at a third of their speed from a tripod beside the line that never moves (`sim/glider/replay.js` `sideCamera`: clear of the
crowns, the ground, the lake and the roofs, every point of the line in sight), the word across the screen in the brand's type
(`ui/crashWord.js`: In the pines, Splashdown, Hard landing, Sink behind the ridge, always on one line); the keys panel steps aside
from the contact until the card goes (`data-glider-show`; a calm end's card too); any key or the pad's B skips it; Reduce Motion cuts
plainly to the still tripod. Then the craft settling, the pilot waving at 2 s (`render/gliderPilot.js` `waveTargets`), the card at 2.6 s: the word,
one line with the sim's numbers, one tip, Try again (first), Launch, Menu (`ui/endCard.js` `crashEndModel`). A hang glider or a
paraglider into the crowns over 80 km/h shows no rest: the replay ends before the contact and the card comes over the place. R (from 0.4 s),
Space or Enter, or the pad's A (from 0.4 s too): aloft in 0.25 s, 5 s back on the same line, lifted to 30 m over the crowns or the lake,
the controls neutral; a second crash within 10 s of the last retry (counted to the crash, not to the press) goes 10 s back at 50 m (`sim/glider/retry.js`). Tests: `glider-landing`, `glider-canopy`,
`glider-retry`, `glider-crash` (a fuzz of 200 crashes: the camera never under the crowns or the ground, each hit at rest within 5 m),
`glider-tumble` (each craft into a crown, the lake and the ground at its cruise and top speed; seeded; the beats), `glider-player.test.mjs`,
`v2/tests/pages/gliderCrash.page.mjs`.

**The system stats** (`ui/perfHud.js`, its button and plate in `ui/keyHelp.js`, the numbers from `main.js`): a second glass button
directly above H, the same size and style (a small bar chart; "System stats"), opens the performance numbers in the keys panel's place
and glass, as rows like the keys panel's (the label on the left, the value in a cap): FPS, frame, worst (5 s), GPU time (where the
device has the timer), quality, draws, triangles, memory, device. One panel at a time: opening one closes the other; the open panel's
button shows ×, the other its icon; both closed, both icons. No key. The area remembers keys, stats or neither (`lakeshore.keyhelp.v1`
`{ panel }`). Only where the keys panel is (no phone, no tablet without a keyboard, no capture). The numbers are sampled only while the
panel is open and on screen: closed, `tick` returns at once. Tests: `v2/tests/perf-hud.test.mjs`, `v2/tests/keyHelp.test.mjs`,
`v2/tests/pages/perfHud.page.mjs`.

**Proof** (2026-11-13, the M5 Pro Mac, headless Chrome): `renders/clock/v2-clock-golden-dusk-helm.mp4` (15 s, 960 × 540, the
helm view, `tools/v2-film.mjs --timerate 440`: 19:06 → 20:56, golden hour into dusk), `renders/clock/v2-clock-golden-dusk.mp4`
(the follow camera, 19:00 → 21:00). The frame-time trace (`tools/v2-clock-trace.mjs`, a live page at 1920 × 1080, `?gov=0`,
every frame for 120 s; `renders/clock/trace/trace.png`, `trace.json`):

| run | hours (sun) | frames | worst rAF interval | worst CPU frame | worst GPU frame | frames over 33 ms | long tasks |
|---|---|---|---|---|---|---|---|
| `?hour=20&timerate=25`, the sea built in the frame (before) | 20:03 → 21:43 (+3.6° → −12.3°) | 7,139 | 133.3 ms | 91.7 ms | 40.3 ms | 23 | 20 (≤ 95 ms) |
| the same, the sea built in a worker (after) | 20:03 → 21:43 (+3.6° → −12.3°) | 7,201 | 16.8 ms | 9.4 ms | 13.9 ms | **0** | 0 |
| the same, final (the shadows kept to −2°), run 1 | 20:03 → 21:43 | 7,196 | 33.4 ms | 7.8 ms | 42.7 ms | 2 (GPU) | 0 |
| the same, final, run 2 | 20:03 → 21:43 | 7,197 | 66.7 ms | 63.3 ms | 23.8 ms | 1 (CPU) | 1 (66 ms) |
| the same page with the clock frozen (`?timerate=0`), the machine's floor | 20:00 | 7,200 | 16.8 ms | 5.9 ms | 15.5 ms | 0 | 0 |
| v1's day clock from 21:00 on July 4th (the evening's lapse to 21:44), after | 21:01 → 21:45 (−5.9° → −12.6°) | 7,201 | 16.8 ms | 6.1 ms | 17.1 ms | **0** | 0 |

The final runs' few frames are not the clock's: run 1's two are inside one second (16.4–17.5 s) when every GPU frame rose from 5 to
15–25 ms (other sessions' Chrome and renders shared the GPU at 525 % CPU); run 2's is one 66 ms long task at 2.3 s that no other
run shows, and `water.setWind` timed in place over 40 s never took over 7 ms (`renders/clock/trace/trace-run1.json`, `-run2.json`).
The hitches were the sea: with the wind's day on the clock, the evening's fade moves the wind past the sea's table key
(0.5 m/s or 0.6°) every few seconds, and each new pair of v1's lake and bay tables took 60–90 ms on the main thread. A live page
now builds them in a worker (`sim/sea-worker.js`, one job at a time, the newest key wins) and re-composes the old pair meanwhile
(scaled by the tables' own speed); the first build, every capture and the film clock stay in the frame (deterministic). The theme
flips to night at 20:31 (the sun at −1.06°). The sky-view and aerial LUTs (every frame), the cloud key (a band of rows a frame)
and the terrain shadow (every 4th frame or 0.1°) showed no cost above the noise on a sun moving 50 game s per real s.
Tests: `v2/tests/day-clock.test.mjs` (v1's schedule and rate, the start hour, fixed time under `?hour` and in captures, the cuts,
the menu, the night-sky line, the fireworks as a time event, Sail's night clock and wind), `v2/tests/pages/dayClock.page.mjs` (the running clock, the bar, a menu pick, the
sun and the theme, `?hour` frozen, the legend's lines, learning, the helm view and Setup's switch).

## The nav column (2026-11-13: ui/nav.js, ui/sail.js)
The owner, 2026-11-13: "In v1 desktop on the left side screen we have the pro data, on the right side we have the keys info, can
we bring them back in v2?" The right side is the keys panel (above); this is the left. **v1's `src/ui/navColumn.js` and
`src/ui/passage.js` run as they are** (three-free with `edgeStyle.js`; no `src/` edit), wired by `ui/nav.js` as v1's `shell.js`
wires them: the `passage` service first, then the column; `ui/sail.js` calls `update()` each frame.
v1's rules: **empty for a regular player** (Pro off, no mark); Pro on (the PRO recess, the trim panel, `?pro=1`)
brings COG · TWS · TWA | VMG · HEEL · RUD; a mark brings the passage block (MARK, DTW, BTW, TTG, XTE); the nav column follows Pro (Setup has no row), `?navcol=0|1`; kept in the helm view and Instruments, gone under Clear,
the menu, the logbook, the big chart, the keys list and the binoculars; fades with the Calm dashboard (calmHud.js's CSS). The
numbers are v2's boat state (`B.phys.state`: v1's BoatPhysics, so the same fields: `cog`, `sog`, `trueWind`, `heel`,
`rudderAngle`). Two hooks in `ui/sail.js`: the chart service gets v1's `state` getter (the passage reads Sail Pro's waypoint
from it), and `setPro` reaches the chart (`cp.setPro`, as v1's `attachChart`), so a Pro click on the enlarged chart sets a waypoint.

**Proof** (headless Chrome, the film clock): `renders/navcol/navcol-v1-over-v2.jpg` (v1's hud-full pose with `pro=1`, v1 over v2:
the column at the same box, 41, 372, 117 × 228 px; COG 254°, TWS 5.7 kn, HEEL 2° S, RUD 2° P on both; TWA 66° / 65° and VMG
1.3 / 1.4 kn differ by one step: the two engines' seas move the boat a little differently in 13 s), `renders/navcol/navcol-v2-sailing.mp4`
(8 s, 960 × 540: the column through a tack, COG 224° → 177°, TWA 23° P → 16° S). `tools/v2-navcol-shots.mjs` makes both.
Tests: `v2/tests/nav-column.test.mjs` (v2's boat sailed 20 s, then the same state through v2's wiring and v1's shell wiring: the
same rows and strings, row for row, through 10 s of a tack; the strings are the state's own numbers and `passageTo`'s; the show and
hide rules), `v2/tests/pages/navColumn.page.mjs` (live: empty by default, Pro, COG against the boat's course while it turns, the
helm view, Clear, a chart waypoint, always, off, `?navcol=0|1`).

**The passage plan** (2026-11-14): v2's enlarged chart now plans routes as v1's does, so the passage block shows "WP 1 · 3"
for a route (§ The passage plan); the older Pro waypoint click gives way to the plan's taps, as on v1. Cruise's rows (MARK, DTW, TTG with your mark, coming and going with the bar) are v1's (§ Cruise); School
and Regatta (their rows and the Regatta right edge) wait for those modes on v2.

## The passage plan (2026-11-14: ui/plan.js, ui/planChart.js, ui/planChart.bin, ui/sail.js)
, every default): the enlarged chart is the planner, with no mode to enter.
**v1's three-free modules run as they are**, wired as v1's `src/sail/chart.js` attachChart wires them for Sail (`plan: true`):
`src/sail/passagePlan.js` (the `course` service: the route, Set course, the legs, arrival within 40 m; the planner: each tap
checked by the navigator's own rules, the route layer, the skipper's lines, the first-time line under `lakeshore.passage.v1`),
`src/sail/passageSheet.js` (the sheet beside the chart), `src/ui/passage.js` (the nav column's passage block, fed by the course),
the chartplotter's plan layer (rings, legs, the A* bends, laylines, barbs, Set course · Clear) and `?route=x,z;x,z` (v1's row).
A click on the water appends a waypoint; a ring click removes it, a drag moves it, a leg's dot inserts one; Set course (or Enter)
starts the guidance: the column shows MARK "WP 1 · 3", DTW, BTW, TTG, XTE (with Pro off too), the skipper calls each leg and
"Waypoint 1 astern", the last arrival clears it. The column steps aside under the enlarged chart (v1's cover) and returns when it
closes.

**The chart the planner reads.** v1 builds the navigator's chart (`buildChart`, `src/sim/modes/chill/navigator.js`) from
`terrain.shoreDistance` and `terrain.heightAt` at the nodes of its 10 m grid (301 × 381 over the bay and the water off its mouth).
`tools/v2-plan-bake.mjs` samples v1's own terrain there once, in node, into `ui/planChart.bin` (91,038 bytes: gzip of the two
float32 fields as byte planes; `--check`). The shore field is clamped to −40 … +240 m, where no chart function a plan reads changes
(the margins saturate at 183 m of shore, comfort at 170 m; on land only the sign is read; the field moves at most 14.2 m between
nodes); the depth is exact. `ui/planChart.js` builds `buildChart` as it is from that grid and v1's page chart objects (the piers,
moorings, buoys and harbour: `cruise/chartWorld.json`, the rows Cruise charts), no lanes (v1's game has no paddlewheeler). It loads
with the planner's chunk when the small chart mounts (after the first frame; a `?filmui=1` page waits for it before its film);
a tap before it lands is kept and played in order.

**The whole lake (2026-11-16, the whole-lake chart).** The chart now covers all of Lake Tahoe. `tools/v2-plan-bake.mjs` bakes two
levels into `ui/planChart.bin` (172,523 bytes, 2.84 MB inflated): the bay level above, unchanged (so every plan inside the bay is
v1's, cell for cell), and a lake level over `ui/lakeBox.js` (x −5800 … 15400, z −33000 … 3200) at 40 m (531 × 906 nodes; int16:
the shore in 0.1 m steps, the depth in 0.05 m steps clamped at 25 m, where fixedAt and comfort have saturated). `planChart()`
returns one chart in buildChart's shape: the bay level's numbers inside the bay's region, the lake level's outside it, the fixed
objects stamped on both (the harbour, 5 km east of the bay, is on the chart now), and the lake's box as its region, so
checkDestination says "off my chart" only past the box and "dry land" for a shore inside it. The navigator's `findPath` calls the
chart's own `route(a, b)` (one line in v1's navigator; v1's charts have none): both ends in the bay, v1's 20 m A*; else A* on the
lake's 40 m grid (the same block and cost rule, heuristic weight 1.5), its open-water runs pulled straight, then any bay part
re-planned on the bay level; two ends in separate water (the bay inside its bar and the open lake) are refused at once by the
grid's water pieces. **The entrance channel (owner decision 2026-11-16).** The 1998 survey leaves the bar at the mouth 0.3–1.5 m deep (its deepest
crossing 1.15 m) and the keel draws 1.6 m, so the boat grounded on it under full power. `terrain/channel.js` (`v2/terrain/`) is the
one source: the widest line through the mouth (118 m off the shore at its narrowest), 509 m from the bay's basin to the lake's
drop-off, a 36 m floor 4 m under the July surface (y = 0), 22 m smoothstep sides (at most 17°) into the bar; the bed is the deeper
of the trough and the survey. `tools/terrain/carve_channel.mjs` carves it into `terrain/bay-h.lsh` (2 m; 5,668 texels) and
`basin-h.lsh` (10 m; 227 texels), idempotent with `--check`; `tools/terrain/phone_terrain.mjs` remakes the phone grids from them; the
lake (32 m) and ring grids keep the survey (coarser than the trough; the bay's grid covers the mouth at every stream stage). So the
physics bottom, the water's shading and caustics, the shore field (`tools/v2-shore-bake.mjs`, re-baked) and the chart
(`tools/v2-plan-bake.mjs`, re-baked) all read the same bed. On the chart the channel is a lane: on its floor the depth rule is the
keel's (draft + 1 m = 2.6 m) instead of open water's 6 m, its nodes are passable on the lake grid, and a route through it is laid
on its line; the navigator's beat and gybes have no room in 36 m, so AUTO and Cruise steer down the line while in it
(`sim/channelHelm.js`) and hand back to the navigator at its end. Sail's start to the east shore: out of the bay in about 5 min.
One chart a page
(`loadPlanChart()`, memoised): the planner, AUTO (`sim/autoNav.js` `{ chart }`, no wait for the heights any more) and Cruise
(`cruise/voyage.js` `{ chart }`) share it. Timings (Chrome on the M-series Mac, a private Vite): fetch + inflate + decode 9 ms, build 16 ms, the
lake grid and its water pieces 14 ms (once, on the first route), a 28 km route to the north shore 0.6 ms (median of 5); at a 4× CPU
throttle 32, 49 and 47 ms and a route 2–5 ms; at 6× 49, 73 and 71 ms and a route 3–9 ms; a sweep of 150 random cross-lake pairs found 149 (one end in cut-off water), none nearer the shore than 103 m or over
water shallower than 8 m, at most 4 % longer than the straight line.
**The enlarged chart over the lake** (`src/ui/chartplotter.js` `{ lake, mark }`, v2 only): two more zooms (9.6 and 19.2 km
half-heights; the wheel, or a two-finger pinch on a finger) over a coarse base of the terrain (`LAKE_CHART`, 40 m grid, 30 m per
px), built after the bay's base; their view stays on the lake's box (the widest shows the whole lake). Sail's double-tap mark is
drawn on the chart (an amber ring and dot, a dotted line from the boat) while no Cruise mark is set. Tests: `tests/lakeChart.test.mjs`
(routes to the south, east and north shores; the checks; AUTO 4 min to the east shore; a beat upwind; Cruise's far mark), the page
tests `chartUi` (the lake zooms, a far waypoint, Sail's mark on the chart, Cruise's far mark) and `autoTarget` (a far mark on a
desktop and on a phone; past the bar: "no safe way", once).

**Cruise:** the course steps aside (suspended: the column shows Cruise's mark), the route leaves the chart, and a tap on the chart
does nothing; Sail brings the course back.

**Proof** (headless Chrome, the film clock): `renders/plan/plan-v1-over-v2.jpg` (v1 over v2, the same three clicks on the
enlarged chart and Set course, the boat at the same start: the same legs on both, 230° 0.64 nm beat · 2 tacks, 050° 0.42 nm run, 217° 0.28 nm beat · 1 tack, the same notes and the bend south off the shore; the minutes differ by 0.2–0.4 min because the leg's wind is each page's own 60 s mean at its boat), `renders/plan/plan-v2-film.mp4` (10 s, 960 × 540: the chart opens, three clicks,
Set course at 3.0 s, the chart closes at 3.7 s; the column shows WP 1 · 3 with DTW 0.03 nm, then WP 2 · 3 at 9.0 s as the boat passes waypoint 1, 70 m ahead of her at the start; `renders/plan/film-sheet.jpg`). `tools/v2-plan-shots.mjs` makes both.
Tests: `v2/tests/plan.test.mjs` (the bake current; the chart's A* grid equal to v1's cell for cell, the margins, comfort, depth
and the shore's sign at 30,000 points; v1's createPlanner on v1's terrain and v2's on the bake: the same three taps give the same
route, legs (bearings, distances, the bend round the island, point of sail, tacks, minutes), notes, sheet rows and lines; refusals;
Set course, WP 1 · 3, the leg advancing within 40 m, the last arrival, Clear; the first-time line once; an early tap; Cruise),
`v2/tests/pages/passagePlan.page.mjs` (live: the first-time line, three real clicks, the sheet, the tools row, dry land refused,
Set course, the column after the chart closes, arrival WP 2 · 3, Clear).

**src/ edits:** none. The guard's shared list gains `src/sail/chart.js` (its `parseRoute`), `src/sail/passagePlan.js` and
`src/sail/passageSheet.js`. **Different from v1:** v2's chart still draws no place names, piers or harbour (it never had them), so
a click on a name is a plain waypoint (v1 snaps it to the place and names the leg); v1's Cruise sails a route with its navigator
(Cruise on v2 keeps its one double-tap mark); the barbs read v2's wind field as v1's read its own.

## The front door (2026-11-13: ui/loading.js, ui/noReel.js, ui/frontPlan.js, ui/front.js, ui/settingsStore.js)
v2 opens as v1 does, without v1's attract reel (owner, 2026-11-13: "merge front door, no reel"; v1 keeps its own): v1's loading
screen (the Lucid Lake mark, the voyage bar with the sailor's status line, the stage captions), the mark thinning onto v1's first
still (the golden still, the shell's first paint) in the first fraction of a second so the screen is never blank, then the live
lake: v1's navy N3 home card over the live lake for a returning visitor and every page of its Help sheet (Setup, Keys, What's new, Credits, Contact, Support, About,
feedback), the welcome, the in-play Menu card (Esc, the bar's Menu, Resume) and the bar's Setup; then Sail. **No staged first
minute** (owner, 2026-11-13: "in v1 we have a first min feature, it is very computing heavy, in v2 we do not need that"; v1 keeps
`src/ui/firstVisit.js` and `firstStage.js` unchanged): a first visit gets the same door as a returning one (§ The first visit).
**v1's DOM modules run as they are**; the loading shell is v1's markup and CSS, written into `v2/index.html` between the
`lk-load` markers by `tools/loading_shell.py` (the same source as `index.html`; `--check` covers all three pages).

| File | What |
|---|---|
| `ui/loading.js` | the first module (before main.js, as v1's): `installLoading` with v1's gate rule, `home: true`, no v1 boat prefetch, and `noReel.js` as its reel |
| `ui/noReel.js` | stands in for attractReel's api: no video element, no film fetch, no Skip, sound chip or caption (removed from the DOM), the mark thinned at 150 ms (0.6 s fade), `data-reel-end=live` when the card goes live (v1's cross-fade into the live lake), for a first visit too (no `data-first` dissolve) |
| `ui/frontPlan.js` | pure: `frontGate` (v1's auto-install gate), `BOOT_STAGES` (v2's boot → v1's loading stages), `pickStates`, `SOON` |
| `ui/front.js` | its own chunk after the first frame: `createHome` wired to v2 (the settings, the wind level, Pro, the HUD, the keys page, the feedback scene), the "soon" picks, the desktop note |
| `ui/settingsStore.js` | the page's one v1 settings store (format 2), shared by the card and Sail's Calm HUD |

**Boot.** main.js (marked "front door") tells the loading screen v2's steps as v1's stages (the same boot for a first visit:
no first-visit decision, no pinned start): `gpu` (the
device), `terrain` (the first grids asked for), `water` (every pipeline built), `sky` (the LUTs baked),
`boat`, `frame` (the first live frame), then `ready()` once the first view is drawn (below). No WebGPU: the launch gate's page (§ The launch gate: it links the classic Velia,
`/classic/`) and the loading card steps aside (v1 shows its fail state, as v1 falls back to WebGL2). `ui/m4.js` loads `front.js` and the settings store beside `sail.js`
(the card never waits for Sail's UI) and makes the card Sail's `menu` service; the camera is the views' chain alone (no opening
camera).

**No pop-in after the card (2026-11-28: engine/firstView.js).** A player who sailed the moment the card went live saw the boat and the
land first, then the forest (+1.3–2.7 s), the rocks (+2.8–4.6 s), the marina's docks, the landmarks and the buildings (+5.7–8.2 s) and the
crew last (+7.1–8.7 s; built page, a fresh browser, a desktop): the card's `ready()` came at the first frame, while the deferred pipeline
groups and the after-first-frame loads were still landing. Now main.js calls `ready()` only when the first view's gate opens: every
pipeline group the first view draws (all of the build order but the night, a storm, the fireworks, a race, the sweep and the view under
the water, each joining when its moment is now), the stream's end (the whole grids and her models), the forest, the photo ground (every
tile), the towns, the landmarks (the tea house, the Rubicon light), the buildings, the shore field, the marina's levels for the eye
(`render/harbour.js settled`), the crew aboard (its figure asset in) and the kayak fleet made. A ceiling of 22 s after the first frame
(`?viewwait=`, a row in `engine/flags.js`; 0 lifts at the first frame as before) lifts it anyway and warns with the late loaders' names;
`stats().firstView` and the load report's fact `firstView` give each loader's ms. The voyage bar keeps moving through the wait: from the
first frame it glides at an even pace toward 0.99, arriving at the ceiling, and each loader that lands pushes it ahead (`ui/loadBar.js`
`view`); no new element. The build order puts the crew's figures (`kayaks`)
right after her models, then the towns (the marina) and the craft (`boatfx`): the people and the marina land early, not last. A phone's
card waits for the assets it draws (it fetches no crew code), not for its pipelines: its modes stay dimmed under the build card until
every pipeline is built (engine/buildGate.js), so Sail still starts on a whole scene. Tests: `tests/first-view.test.mjs`, `tests/pages/noPopIn.page.mjs` (Sail pressed the moment the card is live at
the marina and Off Fannette on a desktop and the marina on a phone: nothing new drawn for 6 s after the lift).

**The last stretch, measured and counted (2026-12-02).** On a first visit to a new origin (no shader cache; a page served from
localhost hid it, its compiled shaders cached from earlier runs) the card sat at "8/11" until the 22 s ceiling: the forest had landed,
and the deferred pipelines, the ground photo and the shore field waited behind one compile, the bed rocks' `bedCount`, which Metal took
over five minutes to build (every group after `rocks` in the build order waited with it, the night's and the modes' too). Fixes: the bed
scatter samples the terrain through one call site (`render/rocks.js heights4`) and the shore's blocks run in their own kernels
(`bedCountE`, `bedWriteE`; the same stones in the same order), about 0.5 s each cold; a desktop compiles four pipelines at once after the
first frame (`src/core/features.js pipelineLanes`; iOS WebKit one); the forest, the ground photo and the shore field download from the
first frame instead of after their own pipeline group (the ground's upload waits for its one mip pipeline, second in the build order).
The caption names each pending check in turn with its own count (`ui/loadLines.js viewItemLine`: "The ground photo · 34/80 tiles ·
8/11", "The surf · 0.6/1.1 MB · 7/11", "The shaders · 74/118 compiled · 10/11"; `engine/fetchBytes.js` counts the downloads), and the
bar gives each check its measured share of the wait (`VIEW_WEIGHTS`), a pending one moving by its count. Tests: `tests/first-view.test.mjs`,
`tests/load-lines.test.mjs`, `tests/pipelines.test.mjs` (lanes).

**The modes:** the mode pill keeps its three equal cells; Sail and Cruise play (Cruise since
BACKLOG-v2 #11: § Cruise; the card's pick, the welcome's "Just enjoy the view" and a page opened with `?mode=cruise` enter it);
Regatta stays in its cell, disabled, with v1's own quiet italic "soon" (the shell's `.lk-pick small` style, v1's "Regatta
soon", like the lake and boat pages' "Soon" tiles and the language row's "(soon)"); with no film there is never a strip, the card
itself stands over the lake. School has no pick in v1: hidden. The idle attract is v1's (45 s untouched on the card: the card
slides aside and Cruise plays; a touch brings the card and the plan back; off in automated browsers and under `?attract=0`).

**The settings v2 applies:** the one Setup row (quality) acts: § Setup. LOG
opens v1's logbook (§ The logbook).

**The first visit (owner, 2026-11-13: no staged minute in v2):** a new visitor (no stored settings) gets the returning visit's
door: the mark over the golden still, then the home card over the live lake, then Sail on ENTER. What v1 shows a new visitor
outside its stage stays: v1's welcome on the card ("How do you sail?", then for New "How would you like to start?", where Cruise
is "soon"; Esc takes New and Sail), decided by `home.js` from the store's `welcomed`. Removed from v2's bundle: `firstStage.js`
(the director, the opening camera, the HUD hold, the hint hush, the shallows moment, the osprey and eagle beats, the VHF advisory,
the storm beat), `stagedStart` and its pinned start (the granite shelf, 080°, 2.1 m/s), m4's `setIntro` camera hook, the birds' and
the storm's hand-off to the stage (main.js's camera shim, front.js's `core` registry), the loading's `data-first` dissolve and the
film clock's wait for the stage, and the kayaks' 20 s placement retries (they were for the intro camera; the first pair is laid
once at the start of play, as v1's `layFirst`). Kept: v2's kayak first pair, the birds and the storm, which never needed the
stage. `?first=1` (v1's force) is just the card in v2. JS gzip (`npm run build:v2`, gzip -9, the same build before and after): 489.5 → 483.2 kB in all
(−6.3 kB); the entry chunk 286.7 → 285.9 kB (−0.8), the `front` chunk 28.6 → 24.2 kB (−4.4), and Sail's lazy chunks re-split
(`services` + `skipper` 11.1 kB → `keysContent` + `words` 9.2 kB; `sail` and `skills` +0.9 kB).

**Timing with no reel:** v2's first frame lands ≈ 0.5–1.1 s after navigation (warm, M5 Pro, a loaded machine); the card
goes live ≈ 1.4 s after it (v1's 1 s minimum after the first paint and the bar's last ease); nothing waits on a film clock. A first
visit is the same (no staged minute in v2).

**Seams in src/ (v1's behaviour byte for byte, v1's tests and goldens unchanged):** `src/modes/rows.js` (new: the registry's rows
without their chunks; `registry.js` builds each row as rows.js's row plus its `load`, the same keys in the same order;
`modeNames.js`, `home.js`'s picks and `loading.js`'s card looks read rows.js; `tools/loading_shell.py` reads it);
`src/features/setup.js` (new: the features' Setup rows and `shown`; `features/index.js` spreads each into its row; `home.js` reads
`featureSettings` from it); `src/ui/loading.js` `installLoading({ prefetch })` (default true, v1 unchanged; v2 passes false: its
boat models are its own packed files). `v2/tests/front-door.test.mjs` checks each seam against the old objects.

**Assets:** the vite config serves and copies `brand/favicon.svg`, `brand/stills/load-<id>-*.webp` for the ids in `LOAD_STILLS` only (one per load: `v2/ui/loadStills.js`; the stills at the wallpaper bar: the Emerald Bay six and a signature for each other start; the other files stay in the repo, unserved and unbuilt),
`brand/card/*.webp` and `brand/lucidlake/lucidlake-g1-*.webp`; no mp4. The glider's air loading screen (`v2/ui/airLoading.js` AIR_STILLS) shows one glider print per craft behind its bar and courses: a 64 x 36 copy inlined in `v2/ui/airStillThumbs.js` (written by `node tools/stills/air_thumbs.mjs`) paints on the veil's first frame, the turn's own file fades in once decoded, and both go with the veil. `dist-v2/` is 24 MB.

**Budgets (2026-11-13, M5 Pro, the same build before and after):** first-load JS (the entry chunk) 181.5 → 191.4 kB gzip
(+9.9 kB: v1's loading.js, attractReel.js, attractStrip.js, deferLoad.js, frontPlan.js, firstVisit.js, the mode names);
`index.html` 1.05 → 16.65 kB gzip (+15.6 kB: v1's inline shell, its CSS, tokens and SVGs, as v1's index.html carries it): the card
and loading on the first load **25.5 kB gzip** (target ≤ 40). Lazy, after the first frame: `front` 28.9 kB gzip, `settingsStore`
0.95 kB, and a shared `services` chunk 10.5 kB that Sail's UI chunk gave up (sail 98.3 → 90.1 kB). v1's attractReel.js and attractStrip.js still ride in the entry chunk
(loading.js imports them; unused on v2, no fetch). Pipelines after the first
frame: 0 (the front door draws nothing on the GPU).

**Tests:** `v2/tests/front-door.test.mjs` (the seams, the boot stages, the gate, no staged start, the card's soon picks, m4's
camera as the views' chain alone, the settings store); `v2/tests/pages/home.page.mjs` (v1's menu.page.mjs and solaria.page.mjs on
the real v2 page, plus a first visit forced as v1's `?first=1`: the welcome, Esc, ENTER) and `loading.page.mjs` (the stages, the
bar, the mark thinning onto the still, no video, no film fetch, no Skip or sound chip, the card over the live lake, the card live
within 3 s of the first frame, automation, a new visitor's first visit: the card with the welcome, no dissolve, no stage, Sail's
own start, the welcome's picks then ENTER; no WebGPU). Golden: `v2-home` (v1's home pose: a fresh browser's welcome on the card
over the live lake, 90 frames of the film clock); `v2-first-visit` (the staged minute) is gone.

**The source link (2026-11-24: ui/source.js).** v2's card has no language chip (English only, no row; v1's card
keeps its chip). The card's foot carries one GitHub link to the repo instead, written into v2/index.html by tools/loading_shell.py:
the GitHub mark (an inline SVG in the text's ink) and the word "GitHub", label "Velia on GitHub", a new tab. Its place in each layout:
the desktop and tablet panel's foot reads Support Velia | GitHub | v0.8 | About (14 px type and mark, hairline dividers, 40 px rows,
44 px on touch: ui/chart/panelPlan.js); the desktop card before the panel mounts puts it first in the right group, 28 px with a 44 px
hit; the phone card lists it in the ⋯ menu between Support Velia and About (44 px rows, the 14 px mark where Support has its brass
dot: ui/phoneCard.js). Help › About adds "Velia is open source (MIT)." and the repo's address under the studio line (ui/aboutPage.js).
Tests: v2/tests/source-link.test.mjs; the panel's foot in pages/mapCard.page.mjs.

## The launch gate (2026-11-14: start.js, engine/gpuCheck.js, engine/bootFail.js, engine/bootFetch.js, engine/device.js, sim/steadyCamera.js, ui/seaText.js; tools/build/base-path.mjs, site.mjs)

Once this merges, v2 is the public Velia (velia.lucidlakelabs.com) and v1, frozen, is the classic page at `/classic/`.
Screens for the owner: `renders/launch-gate/` (desktop 1280 × 720 and phone 390 × 844 upright).

**The WebGPU check.** `index.html` loads v1's loading screen, then `start.js` (not `main.js`). `start.js` runs
`engine/gpuCheck.js checkGpu`: `navigator.gpu`, then `requestAdapter` (the device's options). A slow answer is still waiting, not
"no WebGPU": at 5 s (`GATE_SLOW_MS`) the loading caption says "Your browser · starting graphics" and the gate keeps waiting; it
gives up only at 30 s (`GATE_GIVE_UP_MS`). A pass hands
the adapter to `main.js` (`globalThis.__veliaGate`, read once by `device.js`) and imports it; `main.js` is a lazy chunk now
(323 kB gzip), so a browser without WebGPU fetches only the page and the loading screen's JS (17.7 + 19.3 kB gzip), never the
engine or an asset. **One failure path** (`engine/bootFail.js fail({ stage, kind, err })`): one table (`FAIL_KINDS`) maps each kind
to its card, its `load_fail` (stage, why, err, the gate's probe) and its resume rule; the gate, the engine's chunk, the card's UI
chunks, the device, the boot and the frame loop all call it, and `createDevice` returns a reason and draws nothing. Only no API and
a null adapter show the page as "nogpu" (counted `unsupported`); a requestAdapter throw, the give-up, a device that fails after the
gate passed, a refused pipeline, a boot throw and the frame loop's end show it as "failed", with **Reload** above the classic
link; the frame loop's end (throws, or the device lost after the first frame) saves the pick, mode and hour first, so Reload comes
back there. A code chunk reloads once, then shows the menu card's Couldn't-load line. The page (`#nogpu`): the golden still
under a navy veil, the navy card's double rule, VELIA in Jost, "This browser can't draw the lake", one line, **Play the classic
version** (`/classic/`, a plain link: no redirect), "Or open Velia in" (Chrome or Edge; Chrome on Android 12+; Safari 26 on Mac,
iPhone, iPad; Firefox 141+ Windows, 147+ Mac; sources) and the reason in small print.

**Boot fetches ride out a drop** (`engine/bootFetch.js`). The terrain's two manifests (`main.js`) and the terrain worker's grids
(`terrain/worker.js`) are the files the first frame cannot start without. A "Failed to fetch", a 5xx or a response not started in
15 s is tried again after 0.5, 1.5 and 4 s (3 retries); any 4xx fails at once. A retry that runs past 3 s puts one quiet caption
line up, "The connection · trying again" (`ui/loadLines.js NET_WAIT_LINE`), and the stage's own line comes back when the file
lands. When every retry fails, the boot fails as before (`start:manifests`), and `load_fail`'s err ends "(3 retries)".
Tests: `v2/tests/boot-fetch.test.mjs`, `v2/tests/pages/bootFetch.page.mjs`.

**The sea-sickness watermark** (owner, 2026-11-14: "add it to the loading page as a watermark"): `#lk-sea` in `index.html`, after
v1's shell markers, "Velia moves like a real boat. If you feel sea-sick, take a break." (words also
in `ui/seaText.js SEA_TEXT`). Every load, from the first paint, while the loading screen is up (`data-state=company`); 13 px,
cream at 62 %, no box, no tap; at the foot centred on a wide screen, at the head under 1000 px (the brand block fills a phone's
foot); hidden on captures and the WebGPU page. The home card has no plate.

**The helm camera's steadiness** (owner, 2026-11-19: no Calm camera setting; `sim/steadyCamera.js`, `ui/views.js`). The Helm view
blends from the game's own camera in calm water (heel and pitch cancel 0.4, smoothing 0.1 s, all the heave) to a steadier one in
rough water (0.7, 0.35 s, half the heave). The signal is the boat's measured heel + pitch RATE (RMS of the drawn pose's roll and
pitch speed over about 4 s, deg/s; 3 is calm, 9 is rough, a smoothstep between): a steady heel from the wind has no rate, and the
rate tracks what shakes the horizon, not the wind or a wave height the hull does not follow. The blend eases in over 2.5 s and out
over 6 s, so it never pops. The Boat view is untouched. The steady-horizon switch is gone: this is the steady horizon, always on. **Reduce Motion**
(the OS's `prefers-reduced-motion`, `reducedNow()`, read live) holds the old Calm values in both views: heel and pitch cancel 0.85
over 0.5 s, 35 % of the heave, no surf breath in the Boat view; it is the one accessibility signal (the speed camera, the trim
nudge, the menu drift, the Regatta course preview's drift, the cockpit's glide and the short arrival read it). No setting, no stored key (an old
`velia.calmcam.v1` is ignored), no flag, no `B.calm`. Tests: `v2/tests/launch-gate.test.mjs`; evidence: `tools/v2-steady-helm.mjs`.

**No classic row on the cards** (owner, 2026-11-15: drop the classic row unless needed; supersedes 2026-11-14's row on the
home card and the in-play Menu card). The classic Velia is linked only where it is needed: the no-WebGPU page's button
(`start.js`) and About's line.

**The in-play Menu card has no Resume step** (owner, 2026-11-15; `ui/menuCard.js`): a tap on Cruise, Sail or Regatta enters
that mode and closes the card; a tap on the current mode, Esc, the × at the card's top-right or a tap on the world outside the
card go back to the game. The ENTER pill (it read Resume in play) is hidden there; the keyboard starts on the lit mode. The
home card keeps ENTER: a tap on a mode already enters it there (home.js createEnter), and ENTER is the keyboard's first stop.

**About** gets one line: "Velia draws the lake with WebGPU. For other browsers there is the classic Velia." and the link.

**The share card.** `index.html` carries v1's description, og and twitter tags; the build ships `brand/social/velia-share.jpg`.
The robots noindex meta stays in v2's own source and `dist-v2/`; the switch build drops it (below).

## The short arrival (2026-11-27: ui/arrival.js; it replaced the cinematic intro)

The cinematic intro (2026-11-18: 2.39:1 letterbox bars, the composite's lens look, the top bar and the cockpit staged in after 5 s)
is gone, with its code (`ui/cinematicIntro.js`, the lens look in `render/bloom.js` and `render/shaders.js`, the Post uniform's `c`
row), its feature row (`cinematicIntro`) and its flag (`?cinema=`); it had no Setup row. In its place, on the first Sail or Cruise of
a page load from the home card, the camera eases from a slightly wider view of the start (the eye 60 % further back from her and
2.2 m higher, the aim and the lens the view's own) into the Boat view (the close chase) over 2.6 s, a quintic ease. Nothing else
changes: the HUD and the cockpit are up from the first frame, the skipper's first line no longer waits, the controls work at once (a
first throttle touch at the marina casts off during it). Any key, click, touch or wheel ends it at once: the next frame is the Boat
view, no ease out. It takes the start's camera: the hero glance's hold (`birthCam`) gives way to it. Where: every live page, a phone
too (a camera ease only, no DOM, no pass; the boat frames clear of the thumb rings); never Regatta (a first Regatta spends it), a later
mode switch, Reduce Motion, a capture, `?headless=1` or an automated browser (`src/core/features.js arrival`; `?arrival=1` turns it on
there, `=0` off). Tests: `v2/tests/arrival.test.mjs`, `v2/tests/pages/arrival.page.mjs`.

## The marina's opening fly-over (2026-11-29: ui/marinaIntro.js)

At a start tied up in Lakeside Marina's slip (the first visit's start) the arrival takes another form: the first look at the lake is a
fly-over of the marina, as a racing game shows its track before the start, so the player sees the layout and can plan the way out
before taking the helm. The camera is never still until it lands (a still first frame read as a frozen game). **The opening:** the eye
130 m from an aim over the basin's north half, 48° down (97 m up, 137 m from her: inside the crew's 160 m draw, so nothing appears on
the way down), south-south-east of the aim (bearing 150°), looking up the route out; it orbits clockwise at 6°/s from the first moments
(a sin² ease in over 0.6 s, under the home card's fade). Her berth, the gap between the walls, the free wall's head, the moored boats and
the open water beyond stay in a 16:9 or 4:3 frame through the first 3.5 s, the way out reading bottom to top. **The path:** from 2.5 s the
descent's smooth trapezoid (sin² ramps over 35 % at each end) carries the aim from the basin to her, the rest of the bearing clockwise
round to the marina view astern of her (148° in all with the orbit's 40°), the elevation down to 12° and the distance in to 14 m on a log
scale; the orbit eases out over the last 2 s. One clock, 9 s in all, no cut; it starts the orbit gently and lands at rest with bounded
acceleration; the live Boat view is the end point every frame. **The player never waits:** any key, click, touch or wheel speeds the
clock (eased over 0.5 s) so the rest takes about 2 s; the input still reaches the game (the first throttle touch casts off). **The
pilot** may cast off from 3 s (she backs out as the camera comes down, the same time to sailing as the arrival's start), or at the
first input. **When:** where the arrival plays (`src/core/features.js arrival`), the first Sail of a page load from the slip; never
Cruise or Regatta, a later Start again or the marina pin, Reduce Motion, a capture or an automated browser (`?arrival=1` turns it on
there). The camera is on the opening pose from the first frame behind the cards (armed), so the loading card's gate
(engine/firstView.js) checks that eye; a page with no card (a film) plays it at its first frame. Tests: `v2/tests/marina-intro.test.mjs`,
`v2/tests/pages/marinaIntro.page.mjs`.

## The logbook (fix(v2): LOG, 2026-11-13: ui/logbook.js, ui/logbookWorld.json)
Owner, 2026-11-13: "click Log button nothing happen". The cause: v2 had no logbook, so the front door passed v1's home card
`can.logbook: () => false` and no `go.logbook`; v1's card then paints LOG italic with its own "in Sail" title and a click returns.
Now **v1's Sail logbook runs as it is**: `src/sail/logbook.js` (attachLogbook: the page `src/ui/logbook.js`, its chart, the finds'
rules `discoveries.js`, the find line, the challenges) is three-free, so `ui/logbook.js` hands it a core made of v2's parts and it
records on v2 exactly what it records on v1: today's line (the boat's position and speed every 1.5 s of sim time; the chart page's
"today · n nm"; kept as the faint last sail on pagehide), the places and moments (the narrows, the island, the waterfall, the house,
the harbour, the light, the ruin by the camera's middle band; the first gust, the first tack, round the island, past sunset;
aground from the ground's mode turning 'aground'), each with its picture (the frame just drawn, grabbed in the render's own task:
main.js calls `m4.afterFrame(canvas)` after `graph.render`; v1's worker treats it), the first find said in the skipper's line,
the seamanship page (the skills' margin notes, signed; the challenges' bests), the sailor's words. **The same store** as v1
(`lakeshore.logbook.v1`, `lakeshore.challenges.v1`; the skills and words keep theirs), so one origin's log is one log;
`?logbook=reset`, `?challenges=reset`, `?once=0` as v1's. Live pages only: a headless capture and a `?filmui=1` page (the goldens' hud frames) never build it (its chunk landing mid-film moved the boat's readback timing: `v2-hud-calm` 0.29 %).

**Where LOG is:** the home card's LOG (the card closes first, then the logbook opens at 700 ms, v1's shell), the in-play Menu
card's LOG (60 ms), L (the logbook's own key) toggles; Esc or a press outside closes it and the Menu card stays down (`escFirst`).
The top bar and the cockpit step aside under it (v1's `switchShown` and the station's `dashHidden`; the 3D cockpit's draw follows
the station's hidden state, `rig.show(shown)`, so it is not drawn under the logbook, the Menu card or the keys list, as v1's hud
slot); the Calm HUD already read it.
`front.js logLinks(getUi)` holds the card's `go`, `can` and `escFirst`; LOG is lit once the logbook's chunk is up (≈ the UI's
chunk, after the first frame), until then v1's italic "in Sail".

**The world it reads:** v1 builds the lake's landmarks, the traced shoreline and the harbour's plan at boot from its terrain module
(a top-level fetch of v1's grids that v2 never loads). `tools/v2-logbook-bake.mjs` bakes v1's own results once into
`ui/logbookWorld.json` (46 kB, 794 shore points at the chart's 20 m step; re-run after a terrain, shoreline or harbour change;
`--check`); the heights and the line of sight read v2's terrain (`terrain.field.height`). The camera is m4's last pose (its
quaternion from the forward; v1 turns it back). The binoculars' sight finds read `captainTools.aim` as v1's (§ The binoculars
and the VHF). **Not on v2 yet** (each is v1's and checks for its system): the far sails (no traffic), the Milky Way (no milkyway aim), the
postcards' sounds and the page turn (no audio); the July 4th show's and a kayak bump's tiles show on v1's rules and fill when
v2's fireworks and kayaks provide v1's services. **The small chart draws today's track (#44, 2026-11-14):** `ui/sail.js` hands the
chartplotter v1's `attachChart` track (`src/sail/chart.js`): the logbook's line (`services.get('logbook').track`: a point every 1.5 s of
sim time, `{ x, z, v, t }`, thinned to one per 20 m once past 1,200 points, v1's `TRACK_S`, `TRACK_MAX`, `THIN_M`) plus the boat now;
`src/ui/chartplotter.js` draws it as on v1 (a hairline, 1.1 px on the small chart and 1.3 px on the big one, cream at 0.36 where the
boat was slow and 0.62 where it was faster than 2.4 m/s; no fade on the chart: the logbook page's own chart draws the same line
with its speed glow and its fade-in as it opens, already v1's).
None on a `?filmui=1` film (no logbook there), so the hud goldens hold.

**src/ edits:** none. The guard's shared list gains `src/sail/logbook.js` and what it reaches (`src/ui/logbook.js`,
`logbookChart.js`, `src/sail/discoveries.js`, `findLine.js`, `challenges.js`, `src/day.js`, `src/fireworks/share.js`,
`src/shoreline-layout.js`, `src/harbour-layout.js`). **Tests:** `v2/tests/logbook.test.mjs` (the bake is current; v1's chart and
places from it equal v1's; the quaternion; aground; a scripted sail on a small DOM records the narrows, the first tack and
aground with hour, place and picture in v1's key and format, the line, the first find said, the last sail on pagehide),
`v2/tests/logbook-card.test.mjs` (LOG on v1's real card: "in Sail" until the logbook is up, then lit; from home and from the
in-play Menu it closes the card and opens the logbook; Esc first), `v2/tests/pages/logbook.page.mjs` (the real page: LOG lit,
a click opens the card over the live lake, Esc, L, the Menu's LOG, the line after a short sail, the save, headless has none).

## The first sail's lines and the island goal (#4, 2026-11-14: ui/firstSail.js, src/ui/firstSailGuide.js)
v1's first-sail layer, not a staged first minute (the owner ruled out the stage and a reel for v2, 2026-11-13). v1's
`src/ui/firstSail.js` reached three (its island beacon, a three sprite, fetched with a dynamic `import('three/webgpu')`), so its
three-free half moved to `src/ui/firstSailGuide.js` with v1's behaviour unchanged: the rules (`createFirstSail`, `TIMING`), the
chips' DOM and CSS, the update; v1's `firstSail.js` keeps the beacon and the staged visit's timing and passes them in through a
`beacon` hook. `ui/firstSail.js` mounts the same guide on v2's Sail UI (m4.js: once the UI and the settings are in; updated in
`beforeStep`; not on a `?filmui=1` film).
- **The lines** (v1's `profile.js LINES`, once per welcome: `introShown`): New "Drag the wheel to steer — the crew handles the
  sails.", I sail "Scroll or drag the winches to trim.", I race "The Regatta is on the home card — try it on Hard." It goes through
  the hint row (`controlsHint.note`, no key) 1.5 s into the first quiet sail (the card gone, no logbook open) and clears on the
  hint row's own rule: 7 s, or sooner if another status line takes the row (on a phone the Calm HUD's one-time "Tap to show the
  helm" does at its first fade, 5 s idle: on v1 too). The pro offer.
- **No goal** (owner ruling 2026-11-16): v1's "Sail to Fannette Island" chip, its arrow and distance, and the
  arrival line and next suggestion that follow the island are not set on v2, desktop or phone: `ui/firstSail.js` passes
  `goal: false` to the guide. v1 keeps its goal. The waymark beacon, chart marks and Cruise destinations are separate.
- **Setup's hints row** hides the hint row (`setup.js`, v1's `setHints`), so no line shows; as on v1 the line still counts as said.
- **Cruise**: a New player is offered "Take the helm" after 60 s; its press switches to Sail through the page's modes
  (`switchMode` → `main.js modes.go`).
- Placement matches v1 to the pixel at 1280 × 720 (line 387, 62, 506 × 26; chip 517, 98, 247 × 26), 844 × 390 and 390 × 844:
  `renders/v2-hints-track/` (`v1-*.png`, `v2-*.png`).
**Tests:** `v2/tests/pages/firstSail.page.mjs` (the line after ENTER, its place, `introShown`, no goal chip, the
7 s clear, hints off in Setup, none on a film; with #44's track); `tests/firstVisit.test.mjs` (v1's rules, unchanged). The guard's
shared list gains `src/ui/firstSailGuide.js`.

## The binoculars and the VHF (#5, #6, 2026-11-13: ui/captain.js)
v1's captain's two tools on v2, as `src/sail/captainTools.js` runs them on v1 (that module reaches three through the VHF set's
3D model and the craft registry, so `ui/captain.js` is its logic on v1's own three-free modules, imported as they are).

**The binoculars:** v1's `Binoculars` (`src/boat/binoculars.js`: the 6.5° field of 7 × 50 glasses at the sloop's helm eye, the
0.45 s raise and 0.3 s lowering, the aim held in the world, 12 % of the boat's roll and pitch, the hand sway, the skipper's step to
the side, the 14 m near plane, the 0.7 s focus pull) and `blendPose` (the field on a log scale), v1's lens mask
(`src/ui/binocularsView.js`: the figure-eight, the darkened rim and its colour fringe, the CSS blur on the page's canvas for the
focus pull) and v1's HUD (`src/ui/binocularsHud.js`: the compass, the mil reticle, the rangefinder on v2's heights, 7×50 and the
focus, the sun's glare; it reads a three camera, so `cameraShim` turns v2's pose into `matrixWorld` and `position`). **Driven by
v2's camera chain:** `m4.camera` runs the views (follow | helm | the move) and hands their pose to `captain.camera` as the
"normal" the glasses rise from; main.js draws the result at its field and near plane (no pass, no pipeline of its own). **The
hands, v1's rules:** B or the PRO recess's BINOS (the dock's `binoculars`) latches them up and again lowers them; a click on the
water lowers them; the mouse aims with no drag (0.005 / 0.004 rad a pixel ÷ 7), a drag or one finger aims too (`m4.takeLook` in
main.js's readHands: the views get no look or zoom while they are up); Escape lowers them and leaves the Menu card down (#34, v1's shell:
front.js `logLinks` escFirst names the raised glasses, so v1's card lets that press through); the Menu card (by its button) or the
logbook coming up lowers them too. While up: the top bar and the 3D cockpit step aside
(sail.js `dashHidden`, the station's hidden state: the cockpit is not drawn), the skipper's line and the wind dial hide,
`<html>.lk-bino-up`. BINOS lights while they are up. **Sightings:** the logbook (ui/logbook.js) reads `captainTools.aim` and a
real clock (`controls.feel.t`), so v1's sight finds record on v2 as on v1 (§ The logbook). v1's binocular sightings are the
landmarks and the far sails; v2 has no traffic yet, so no far sails; v1 records no kayak or bird by the glasses (the kayak's
entry is a bump), so neither does v2. `?bino=1` raises them from the start, `?bino=228.4,1` aims them at a bearing and pitch
(degrees), `?bino=0` builds them lowered on a `?filmui=1` page (the film tool).

**The VHF:** v1's radio (`src/vhf/radio.js`: the clips laid end to end, band-passed 350–2,800 Hz with the presence lift, the soft
clip, the hiss and the squelch's open and tail, the wordless chatter), forecast (`src/vhf/forecast.js`) and harbour master
(`src/vhf/harbourMaster.js`), on captainTools' schedule: on by default (Settings `vhf`, saved); the forecast by itself 20 s into
a sail (one time step of the bay's wind a frame, ≈ 10 frames, then played); O asks for it now, O again returns to 16; the harbour
master's calls on v2's true wind (the gust warning after the 40 s warm-up, an advisory day; never over the forecast, 60 s apart);
the harbour's chatter within 700 m of the entrance (the logbook's baked harbour); the Pro panel's VHF (the recess's dome in the
cockpit form, the trim panel's push-button otherwise) turns the radio off and on and lights while on. `?hm=0`, `?chatter=0`, `?fv`
as v1's. **The forecast reads v2's state:** the WindField the boat sails in (its day, level, gusts, shifts, advisory) at `B.t`; the
waves' fetch from v2's heights (`shoreFromHeights`: v1's `fetchTrace` within 30 m of v1's shore-distance grid every 45°). v2's live
day clock is frozen today (timerate 0): forecast.js's `timeAtHour` then bisected out to ≈ 10^13 s and the gust cells there crashed
the page on O; `forecastWind` gives it the same field on a 1 h / h clock from now (the field itself once the day clock runs). **The
sound:** v2's page AudioContext (engine/audio.js, made in the first gesture), the radio on its own gain node into the page's
master (`radioAudio`: eased in over 30 ms when the context comes; a stop eases the bus out over ≈ 60 ms before v1's stop, so a
second O or the VHF button never clicks; the other sounds keep their own nodes). **Loading:** `captain.js` is its own chunk after
Sail's UI (after the first frame); the radio is made only while it is on (the clip table `forecast.json`, 3.4 kB); the sprite
(`forecast.opus` 238 kB, or `forecast.m4a` 864 kB where Opus will not decode) is fetched and decoded on the first play only. A
headless capture builds none of it.

**For the audio-compression item (#7a):** the VHF ships 1,105,118 B on disk (`forecast.opus` 238,170 B: Opus 16 kb/s mono 48 kHz,
118.3 s; `forecast.m4a` 863,540 B: AAC-LC 57 kb/s mono, the twin for Safari before 18.4; `forecast.json` 3,408 B); a browser fetches
one sprite. Decoded, the sprite is 118.3 s × 48 kHz × 4 B = 22.7 MB of PCM for the session. Options, not done (each is a re-encode or
a re-render, not trivial or lossless): the m4a at HE-AAC ≈ 24 kb/s mono (≈ 0.36 MB) or AAC-LC 32 kb/s (≈ 0.48 MB), best from
`tools/vhf_voice.py`'s own render rather than from the Opus; the sprite at 24 kHz (the radio's filter ends at 2.8 kHz: half the PCM,
11.4 MB); or split by clip family so a session decodes only what it plays. The skipper's voice (`audio/skipper/`, 49 lines: 0.82 MB
Opus + 1.1 MB AAC ≈ 1.9 MB) is not played on v2 yet.

**Seams in src/:** one since #35: `src/boat/vhfFace.js`, the VHF set's pure half (its numbers, `lcdView`, `drawFace`), moved out of `src/boat/vhf.js` unchanged and re-exported there. The guard's shared list gains `src/boat/binoculars.js`, `src/boat/helmCamera.js` (a re-export of the
sim's), `src/ui/binocularsView.js`, `src/ui/binocularsHud.js`, `src/vhf/radio.js`, `forecast.js`, `harbourMaster.js`, and what the
forecast reaches: `src/wind.js`, `src/timeOfDay.js` (re-exports of the sim's). Copied, not imported: captainTools.js's schedule and
its two constants (`AUTO_FORECAST_S`, `CHATTER`; the test holds them to v1's).

**Budgets (2026-11-13, M5 Pro, headless Chrome, the GPU shared with other helpers; `tools/v2-bino-bench.mjs`, 2332 × 1458
backing, 5 rounds alternated in one page, 120 frames each):** the glasses raised toward the island and the ruin (the forest and
the terrain at 2.4 km through 6.5°) 3.38 ms GPU median against the follow view's 4.79 ms (the scene pass 1.84 vs 3.32 ms: the
cockpit is not drawn and the narrow field culls most of the world); CPU frame p50 0.7 vs 0.8 ms. Pipelines after the first frame: 0.
The radio's frame with no job: under 50 µs (the test); a forecast step: the test's median under 8 ms. JS (`npm run build:v2`): before the first frame only the hooks in m4.js and
main.js and the `bino` row (under 1.6 kB gzip even as source with its comments); the `captain` chunk 26.8 kB (12.0 kB gzip) after
Sail's UI; the logbook's baked world (19.0 kB gzip) is now a chunk shared by the logbook and the captain (the harbour's entrance),
not new bytes.

**Tests:** `v2/tests/captain.test.mjs` (v1's numbers; v1's binocular tests on v2's chain: the raise to 6.5° at the sloop's helm
eye, the lowering back to the views' own pose, the aim held through a 90° tack and the waves, the focus pull; the drag routed to
the aim only while up; the HUD's camera shim; v1's sight finds from `captain.aim` on v2's world; the keys; the radio's schedule on
v2's state: the forecast by itself at 20 s over ≈ 10 frames, the same words as v1's forecast, back to 16, off, a capture, the
VHF saved off (no radio, no fetch); the harbour master's gust call waiting for the forecast; the chatter near the entrance only;
Settings `vhf`; the frozen clock; every token's clip in the shipped sprite; the bus's eases; the CPU), `v2/tests/pages/captain.page.mjs`
(the real page: nothing from audio/vhf/ before the first frame; B, the mask and HUD, the cockpit and bar aside, the mouse's aim, a
click lowers, BINOS and its light, the Menu card; 0 pipelines after the first frame; O plays the forecast through the page's sound,
the sprite fetched then; the Pro panel's VHF off (saved) and on; headless builds none). Golden `v2-binoculars` (a `?filmui=1` page,
4 s, `?bino=228.4,1`: raised toward Fannette Island).

**What differs from v1:** the VHF set on the pedestal came with #35 (§ The instruments: v1's set and its LCD, driven by
`captain.lcd`), but not v1's click on it in the helm view (no helm pick on v2); no terrain detail where the glasses look (v1's `lodFocus`; v2's CDLOD has no focus input); no far sails (no traffic); the gamepad's
stick click is not wired (v2 has no gamepad yet); with the day clock
frozen, the forecast's trend reads the field on a 1 h / h clock. **The near plane over the water (#33, both apps: `src/boat/binoculars.js` `nearOverWater`):** a raise from a view that looks down
(the follow camera, the helm view) used to cut the near water with the 14 m near plane and show the lake bed. The near plane now
comes in to 0.7 of where the frame's bottom edge meets the water (0.4 m under the eye for a crest; never under 1 m), in the raised
pose and in the blend once it passes focusAt; a level aim (down less than ≈ 3°) keeps v1's 14 m, so the rig stays clear and the
golden `v2-binoculars` (aimed 1° up) is unchanged.

## Sail's three cameras (ui/views.js, sim/actionCam.js, ui/sail.js, render/shaders.js lensUv)

Chase (the follow view: the close chase, or the far view by `?boatcam=far`; `?boatcam=close|far`, no stored choice), Helm (the cockpit eye) and Action. C steps Chase → Helm → Action → Chase; the top bar's
camera is Cruise's drop-down (the camera on screen on the button, the three under it), on a phone too. `?view=helm|action` opens
there; any other view is Chase. **Action** is a sports camera on a rigid pole about 2.7 m off her leeward stern quarter, 1.2 m up,
looking forward over the cabin top so the sail towers and the crew and the wake show: it rides her heel, pitch and heave (smoothed
0.12 s, no shake), takes the leeward side from the true wind and, once the wind is 12° across after a tack or gybe, swings round
her transom to the new quarter in 1.6 s; never under 0.6 m over her heave. Its lens is a mild fisheye in the composite (k 0.13: the
corners stay, the middle 13 % larger), none under the binoculars. A move into or out of Action is 1.1 s, eased from the pose on
screen (a capture or a test with the dip off; the player's pick dips, below); Action counts as no helm view (the cockpit stays as on Chase). The crew's on-board cut is 4 m under it (10 m otherwise:
`render/boat/crew.js CREW_NEAR`); knocked down past 45° it cuts to Chase, as Helm does; the drag looks round (60°, back after 3 s).
Tests: `v2/tests/action-cam.test.mjs`, `v2/tests/pages/topBar.page.mjs`.

**The pick's dip cut** (`ui/camDip.js`; `ui/views.js` setDip, `ui/m4.js`, `cruise/index.js` pick). On a live page the player's pick
of camera (the bar's menu, C, Cruise's pad) never flies the eye: the 3D view fades to dark over 0.15 s on the sunrise veil's twin layer (z 9:
over the canvas, under the bar and the HUD at 10; its own element, so a dip never cuts short a sunrise or birthplace fade), the camera cuts to the new camera's settled pose on the fully dark frame (the
helm and pulpit cameras reset, the speed camera set to its amount: `B.settleCam`), and the view fades back in over 0.25 s. The
pick shows on the bar at once (`views.view`); `views.shown` is the camera on screen. Rapid picks retarget (the newest wins; a pick
back fades in with no cut; a pick during the fade in dips again from the darkness on screen). Reduce Motion: a plain cut. The
frame does nothing when no dip runs (the veil is written only on a change). Not dipped, on purpose: the knockdown's cut to Chase
(already a cut), the Sail ⇄ Cruise hand-over's ease, Auto's own moves and the director's cuts, the start's opening shots, Tessie's
glide and veil, the birthplace and time-pick veils, the anchor's arrival, the marina and dock looks, the speed camera, the trim
nudge, the drag and the wheel. A capture (`?headless`, `?view=`) never picks, so it never dips. Tests: `v2/tests/cam-dip.test.mjs`,
`v2/tests/pages/camDip.page.mjs`.

## The bar's grouped controls (ui/barPick.js, ui/topBar.js, ui/activityWheel.js)

The activity, the sub-mode, the craft and the camera are one kind of control: a glyph, the current pick on a cream pill, a ▾, in one
bordered navy group (CSS `.xt.grp` in `ui/topBar.js`; the camera keeps its camera glyph, the others wear the current pick's mark), with
the same height, padding and type; a press opens the camera menu's own rows (`.lk-timepick`) under it, the current row lit amber.
Activity (every bar): the activities this device offers (`engine/activities.js` `listed`; a phone lists Sail alone and shows no control);
a row is `activities.pick(id)`, a slot of the wheel, refused in a race, under the card and while T is held. T keeps its tap (the last
two) and its hold (the wheel). Sub-mode (Sail's and Cruise's bars, a tablet and a desktop: `extraModes`): Just sail · Cruise, the bar's own
mode and its swap partner; a row of the other switches in place, as the old Cruise toggle did (`modeSwitch.swap`). Regatta is not listed:
a race starts from the menu card or a race pin, and the control is not shown in one. Craft (while you fly, in the sub-mode's place): the
three crafts. Keys: Enter on the control opens its menu on the lit row, the arrows move, Enter picks (the keys then go back to the boat),
Esc closes it back to the control; one bar menu at a time. Tests: `v2/tests/pages/gliderCraftBar.page.mjs`, `activityWheel.page.mjs`,
`topBar.page.mjs`, `modeSwitch.page.mjs`.

## Cruise's five cameras and Photo on the bar (cruise/cameras.js, cruise/voyage.js, ui/topBar.js)

Cruise's camera drop-down lists Auto · Cinematic · Chase · Helm · Action, nothing else (no Glasses, no Photo, no Above). Auto is
the director's cut among Chase, Cinematic and Action (Action only by its breeze and heel thresholds), never Helm; Cinematic is the
director's shots alone; Chase, Helm and Action hold. C loops the five. Photo sits on the top bar right after Full, in
Full's style (an icon and the word), on a phone too (after Menu there, where Full is hidden); the activity control follows it.
Tests: `v2/tests/cruise.test.mjs`, `v2/tests/top-bar.test.mjs`, `v2/tests/pages/topBar.page.mjs`, `v2/tests/pages/cruise.page.mjs`.
