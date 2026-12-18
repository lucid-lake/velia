# Busy Sky Blender assets

Run `bash tools/sky/build.sh --review` at the root of the Velia checkout. Omit the final argument to skip stills. Tested on 3457b7aa with Blender 5.2.2, Node and Python 3. Set BLENDER to the local executable if needed. The helicopter builder checks two fresh builds against the production model. Builds stay under renders. The complete application checkout supplies the glider library, models and character rig. The final check compares all nine runtime meshes with the exports. For an intentional geometry change, review the differences before replacing the corresponding files under v2/assets/sky and running the check again.

## What opens where

- renders/sky/departure.blend contains the full-size crew, the reduced crew hidden for inspection, the departure boat and the Sierra balloon. The near root has a burn property. Envelope.near has Filling and Gathered shape keys. Set only one at a time, leaving both at zero for the upright shape. The packed bag is hidden on the deck. Hide the balloon and people when reviewing it.
- renders/sky/tour.blend contains the R44 with inspection paint, window mask and stationary blade geometry. The live blade discs and glass are hidden here. The GLB uses the named slots in v2/render/helicopterMesh.js. It is incompatible with a generic viewer expecting baked windows.
- renders/sky/liveries.blend shows the six Poppy and Cove wing studies together. Use liveries.json as colour and span inputs on the existing aircraft. It introduces no new flight meshes. The sheet is an art study, with the pilot rigs and suspension lines omitted.
- renders/balloon/sierra.blend and renders/recovery/tender.blend are the independent source models with their mid and far variants.

## Mesh handoff

GLBs use metres and Y up. The waterline is zero. Place sierra.glb and passengers.glb at (0, 1.17, 2.2) in the tender’s local frame. Deckhands are already in tender coordinates. Swap the balloon for stowed.glb at that origin for a packed sortie. The near Sierra and tender replace their first-pass equivalents. Use renders/balloon/mid.glb and far.glb, and renders/recovery/tender-mid.glb and tender-far.glb at distance. Colour is baked into COLOR_0. The balloon, tender, deck crew, basket occupants and bag each have one primitive. The reduced crew are fixed poses. The runtime supplies the pulse, wind drift, wake and inflation. Water in the Blender scenes is a neutral inspection surface.

| Geometry | Near triangles | Mid | Far |
| --- | ---: | ---: | ---: |
| Balloon with three occupants | 17,559 | 3,538 | 394 |
| Tender with two deckhands | 10,643 | 1,412 | 192 |
| R44 solid | 16,580 | 1,700 | 365 |

The R44 close blended pass adds 3,944 triangles including glass. Its shared expanded buffer totals 1,914,948 bytes. The reviewed cut adds cowling vents, seat and control details, eyewear, hair, shoes and hardware. It adjusts the exhaust, antenna roots, rear seat and rotor subdivisions. See [the runtime review](../../v2/notes/busy-sky.md) for the encounter, tier limits and tests. Close faces and fittings remain simplified.

Preserve the original character and aircraft attribution with any distribution. No reference photos are bundled.
