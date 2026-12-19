# Busy Sky on July 4

## Where to look

| Start | Set the clock | What to watch |
| --- | --- | --- |
| Fannette Island, free flight | 15:00, wind 2 | Run off the slope. Watch the outboard wing, then the higher crossing pilot. |
| Off Ski Run, Sail | 06:18, 1.5 m/s from 235° | Watch to starboard. The basket comes clear of the recovery boat, which turns downwind. |
| Lakeside Marina | Same dawn | Let the harbour pilot clear the entrance. The balloon lifts to port after the boat clears the pilings. |
| Zephyr Cove | 15:00 | Watch for the sightseeing tour. The optional film encounter can frame the near R44 more tightly. |

Desktop uses the helicopter feature's graphics tier. The browser tests need `?heli=1` for ambient traffic. The capture overrides `?heli=near` and `?heli=glider` isolate the helicopter. A phone gets the existing off tier. A sailing race suppresses the layer. Glider courses keep the pilots. No new end-of-day show is scheduled. The July 4 fireworks keep their own interval.

## Flight and drawing

- On entry, `living/gliderPlayer.js` supplies the visible eagle cue, player, craft and terrain to `sim/glider/companions.js`. Each pilot has separate controls, flight state and air cache. Free flight shares the thermal field. Scored flights use a private copy of the course air per companion. Ring entry and fly-on blend the pilots’ wind over the same interval as the player’s. Search, probe, circling, yielding and departure use the pilot's filtered energy change, wind, local terrain and crossing traffic. The pilots cannot affect the player's controls. The winch launch waits for release.
- Two gliders fit full quality and one fits lite. Full quality packs the near and mid ranges together. Aircraft switch to the near range within 80 m and back beyond 95 m. Lines use the blended rotor pass with pixel coverage at close range, up to one additional draw per wing. The line count is separate from the opaque instance count. `render/skyTraffic.js` uses the already decoded wing. Red and blue club markings distinguish pilots. Leaving flight releases the additional wing buffers. The renderer packs colour into the existing material lane of the opaque helicopter pipeline. No extra pipeline or reflection pass is needed.
- `render/helicopter.js` reads the Blender model. A failed fetch takes the procedural fallback. The rotor, glass, cabin, sound and film encounter share the tour pose. Build instructions are in `tools/sky/README.md`.
- `sim/balloon.js` tests two deep-water approaches and the available morning. Failure before release leaves the bag on deck. The recovery boat follows the wind-driven basket. Power traffic sees the hull, which writes to existing wake systems. A missed approach gives the boat more time. After two denied approaches near shore the pilot looks for a low-gradient bank and the tender stays offshore.
- The clear-weather morning is one sortie. The boat and balloon use independent distance levels. Mid and far balloon exports each contain two meshes. Preserve the gondola when changing the exporter. The light and sound follow the burner pulse. Deckhands and passengers use fixed poses at close range.

## Ownership and limits

The helicopter plug-in supplies the existing clock and draw passes. `living/skyActivity.js` owns one dawn sortie and the current club flight. Power avoidance, wakes and audio read that scene. Only the renderer owns buffers. A new aircraft should publish a pose through the living layer and keep its navigation in simulation code. An aircraft with a new drawing requirement should budget that requirement explicitly.

- **Time and weather.** The dawn window lives in `sim/balloon.js`. The living adapter retires a sortie when the clock leaves that window. A later dawn starts from a fresh wind and depth forecast. Races suppress ambient work. The tender measures deck error after both positions advance.
- **Pilot control.** Companion physics uses fixed 60 Hz steps. A hill launch starts the approach as the player begins running. Pilot profiles set the decision cadence and lift thresholds. Conflicts use relative vertical and horizontal motion. The nearest predicted threat determines the escape direction when both sides have terrain clearance.
- **GPU ownership.** Each loaded mesh belongs to one flight or sortie. On replacement the renderer cancels pending requests and destroys resident buffers. A late response must still own its cache entry before upload. A failed asset has at most three attempts per sortie. Telemetry keeps the last eight errors.
- **Capacity.** `SKY_LAYOUT` defines four tour slots, two wings and four sortie draws. The stride and write offsets derive from this definition. Excess draws increment `traffic.dropped`. The maximum-scene test checks that tour data survives a full frame and an extra pilot. Before raising the cap, check simultaneous detail levels, mobile policy and matched frame times.

## Reproduction

Run at the project root with dependencies available.

```sh
node tools/helicopter/build.mjs --check
node --test v2/tests/busy-sky.test.mjs v2/tests/sky-lifetime.test.mjs v2/tests/slow/busy-sky.slow.mjs
npm run test:pages:v2 -- busySky heliEncounter photobook
python3 -B tools/loading_shell.py --check
node tools/stills/air_thumbs.mjs --check
npm run build:v2
```

The page test compares a matching start with and without the added traffic. Tours run on both. The page test resets CPU samples after warmup and measures six seconds of play. The 12-seed sweep uses a flat meadow and a forward cone. It measures simulated separation and opportunity to see a peer. Occlusion and composition need the actual lake.

## Prints

| ID | Photobook | Loading |
| --- | --- | --- |
| skyturn | Emerald Bay, banking toward Fannette Island | Hang glider and desktop |
| skylift | South Lake, first lift off Ski Run | Desktop |
| skycross | Zephyr Cove, R44 over the ridge | Photobook only |

These are in-game photographs using the existing film controls. The R44 was framed during a requested encounter. The three rows keep the shipped 1920 download until their corresponding 3840 wallpapers are available on the configured host. Clear each row's `localOnly` only after verifying that file. No signature or phone loading slot changed.

## Remaining review

The deck landing and diversion are simplified. Drift forecasts use two wind samples. A flat shore is assessed during a diversion and has no guaranteed clear site in arbitrary weather. The landing check does not classify buildings or trees. Inflation compresses the production envelope above the skirt. The Blender study's full cloth deformation, animated handling by the deck crew and a dedicated reflection are outside this pass. The optional fixed-wing airport traffic remains deferred. Review long flights, adverse weather, the turn into dusk and GPU timings on target hardware before release.

## Local review on 18 December 2026

Chrome WebGPU, 1280 × 720, high quality, seed 1. The controls keep both tours enabled. One matched run on the test clock gave the following results. Each run resets counters after warmup and samples six seconds. Both routes stayed within the instance budget with zero dropped records. Differences this small varied across runs, so the figures do not establish a speedup.

| Route | Control CPU p95 | Traffic CPU p95 | Extra calls | Extra triangles | Traffic mesh bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fannette free flight | 6.7 ms | 6.8 ms | 2 | 1,744 | 146,496 |
| Ski Run dawn | 3.8 ms | 3.4 ms | 2 | 4,950 | 415,800 |

The first dawn version drew 28,202 triangles at the normal departure distance. After moving the near threshold inward, the mid export needed both its envelope and basket retained. The final count above includes both. Close views still use 28,202 triangles. The wing buffers returned to zero after leaving flight. GPU timestamps were unavailable. This comparison does not bound total GPU memory, GPU time, or worst-case stalls.

The automatic marina exit reached the climb at the 56-second sample, drift at 95, recovery at 123 and gathering on the deck at 146. The pilot waits while the dock camera faces down. The requested R44 encounter reached 27 m and passed the near-model and banking checks. The phone and desktop Photobook checks passed. The flat-meadow sweep passed all three craft tests. The first sweep had pilots yielding before the lift. The ramp now uses a lower outbound line than a tow release to keep the lead wing in view.

## Architecture review

Keep the current fleet cap until GPU timing is available. Adding another aircraft type requires a slot budget, a representative route where the player can see it, and a repeat of the matched runs with all slots occupied. Check buffer release and a delayed model response across a scene change. A renderer failure must leave navigation and avoidance intact.

After the refactor, 649 targeted regression tests, 11 WebGPU traffic checks and six R44 encounter checks passed. The production build emitted the R44 and all three detail levels for both balloon and tender. The existing duplicate tokens stylesheet and large bundle warnings remain.

## Player visibility and the second camera review

Use ordinary starts, menus, HUD and chase views to decide where to spend detail. At Ski Run the same morning balloon sits on the right of the sailor’s mast and to the left of Tessie’s head. The two boats in the world must stay independent. At a switch, the active player can initiate a nearby departure, but an existing recovery boat keeps its location. A submerged player cannot request a new tour sight line. The first daytime tour uses the surface swimmer’s heading and lens when she starts at the surface. From comparable tracks prefer a pass inside 52 seconds and at least 20 projected pixels at 720p. Existing courses, flight hours, berth exits and offscreen approach rules still apply.

At the Fannette ramp the first wing departs along the open side. On an airborne start it begins 32 m ahead and 13 m to one side. It banks away after a short straight leg. A second pilot approaches on a diagonal later in the flight. Both go on to seek lift independently. Neither follows the camera. Weather, steering, a collision risk or terrain can change either path.

The close pilot predicts conflicts at 23 m until the aircraft separate by 65 m. It then uses the ordinary 55 m margin. These are steering thresholds. An abrupt turn can bring the aircraft closer. The flat-meadow sweep checks actual minimum separation over 150 seconds across 12 seeds per aircraft. The first meeting should reach 20–50 m without changing the player's physics or the course clock.

The page test samples the ordinary opening camera six seconds into play. It checks projected position and approximate size. Inspect the real frame too. These estimates cannot detect an edge-on wing, tree cover or a sail crossing the line of sight.

For a future activity picker, call the helicopter plug-in’s locations() on demand. It returns copies of the currently active club wings, tender, unfolded balloon and tour aircraft, including metre positions, headings in radians and activity phase. A balloon position is its basket. IDs are local to the current scene. Resolve the location again before acting. Birds retain their own simulation. No picker, teleport, extra aircraft or new camera control is enabled by this change.

The recovery skipper steers toward the projected hull centre on the drift line. Yaw acceleration is limited, with differential thrust available on a reversal. At the same dawn lens, the older boat repeatedly turned across the camera. The new sample spans about 1.4 degrees from seconds 1 to 4.5. The graphics pass separates the sewn envelope from hull paint, roof shade and glass, reduces hard highlights on the R44 and corrects the direction of the tail fan on the bird rig. The cabin and deck crew remain simplified at close range. The hull still lacks a dedicated reflected image.
