# v2 notes: The boat, v1's models, parity with v1, motion, engine and ground tackle

Moved verbatim from `v2/README.md` on 2026-11-23 (refactor round 3 D1). The map is `v2/README.md`; the section list is `INDEX.md`.

## The boat (M3)
**The sim** (`v2/sim/boat.js`): v1's `BoatPhysics` built as the sloop's craft builds it, stepped on v1's fixed-step
accumulator at 1/60 s from the clock's 1/120 s steps (whole ticks, the remainder carried), its env v1's: `windAt` from the
WindField, `sea` the float's last reading (the surge, the slam), `waveAt` from the readback surface, `ext`/`post` the
bottom (`src/sim/boat/ground.js` over `terrain.field.height`: the keel meets the real bed and shore). The hull float
(`BoatOnWater` → `HullFloat`, 21 waterplane patches) reads `water.heightAt(x, z)` = the drawn surface's readback (the
85 m cascade's 21 m window and the 600 m's 150 m window now sit on the boat, the mesh on the eye); heave, pitch and the
waves' roll go onto the drawn pose as v1's `ride.step`. The wind is v1's `WindField` on the day's base at the scene's
hour (`?wind=` its level, `?windspeed/?winddir` a steady base), `setTerrain` over `terrain.field.height` (it asks for a
height function only; the wind's `roughMul` has no cover or shore distance here, as v1 has when those grids are absent).
The hands follow `src/controllers/sail.js`: the helm at `helmTau` while a key is down, let go and the pilot
(`Helm.toHeading`, `pilotHeading`) holds the course; the sheet is `HandSheets` (it stays where it is left; the start's
ease until the first pull), the winch slower under load (`winchRate`). Start: v1's Sail start (1200, −1050), 251°,
2.75 m/s; `?start=x,z`, `?heading=`, `?settle=` as v1's capture rows.

**The drawing** (`v2/render/boat.js`, `boat/mesh.js`, `boat/hullShape.js`): the hull and deck are v1's Blender build's
own lines (`blender/m1_hull.py`: the sheer, the plan, the superellipse bilge, the raked transom, the cambered deck with
the T cockpit well and the trunk) evaluated in JS at 81 stations, the band colours from the art bible (antifouling, the
boot band, the tide line, the two pinstripes, white topsides, non-skid), a fin keel and a spade rudder; the mast, boom,
spreaders and fittings are v1's `spars.js` arrays as they are; the sails are v1's `rig.js` surfaces (`mainPoint`,
`jibPoint`: the camber, the twist, the shrouds the cloth bears on) on v1's grids (40 × 64, 32 × 56), refilled on the CPU
only when the trim moves, the luff flutter on the GPU (v1's wave). The cloth shader is v1's `sails.js` in WGSL: cream
Dacron, the crosscut seams, tapes, corner patches and batten pockets as layers, the sun through the cloth from behind
(τ 0.22 × 0.45 per layer), a two-sided normal with the camber amplified. The lines and the standing rigging are
screen-space ribbons at least a pixel wide, their alpha the true coverage (v1's `lines.js` rule), under MSAA 4. Every
surface is lit by the M1 sun through the transmittance LUT, the sky's irradiance by the hemisphere it sees plus the
sky's own radiance in its facing direction for a sideways surface (a sail edge-on to the sun stays cream), the lake's
upwelling, the boat's own shadow map (4-tap PCF) and the aerial perspective. **Below the hull's own waterline nothing
is drawn** (the solid fragment shader discards it, a 2 cm blend into the water column's colour at the line): v1's water
is opaque and hides everything under it; v2's surface blends only its Fresnel share over what is below, assuming that
was drawn through the water column (the terrain's bed), so a hull drawn plainly showed its keel and rudder as a dark fin
wherever the lake is under 40 m deep, and a hull-coloured column still read darker than the sand-lit water beside it.
Draw order: terrain → boat → water → sky. **Not in M3:** the boat in the water's mirror (the land only), the wake and the bow spray
(since added: § The wake and the spray), the cockpit's interior and its 3D controls, the helmsman, the rudder's turn (M4+).

**The hands and the camera:** `v2/sim/controls.js` + `v2/ui/touch.js`: A/D or ←/→ steer, W/S or ↑/↓ the sheets (v1's
keys, held); a phone (a coarse pointer, or `?touch=1`) gets a helm strip (drag the knob from where the finger lands;
let go and the pilot holds) and IN / EASE buttons, navy and cream, above the phone's own swipe band; a drag on the water
orbits v1's follow camera, the wheel zooms; an upright phone uses v1's portrait lead. `?cam=` or `?campos=` pins a
viewpoint instead (the M2 goldens).

## v1's models (M3b)
The owner on M3 (2026-11-13): "The boat compared to v1 missing lots of details." v2 now draws v1's own GLBs.

**Reader** (`engine/gltf.js`, ≈ 6 KB source): the GLB container, accessors of every component type (normalized integers
dequantized; strided views), `KHR_mesh_quantization`, node TRS / matrices composed down the tree, the materials' PBR factors and
texture slots (`KHR_materials_clearcoat`, `KHR_materials_sheen`, `EXT_texture_webp`), the images as bytes. An unknown required
extension is refused. No decoder dependency.

**Compression** (`tools/build/glb-pack.mjs`, node only): still standard glTF 2.0. Positions as normalized int16 in a per-mesh
cube (the cube's offset and uniform scale on a new `#q` child node that carries the mesh, first among the children, so every
named node keeps its frame and the draw order holds); normals int8; COLOR_0 uint8; texture coordinates float, and only where a
material reads them (a texture, or v1's procedural teak); COLOR_1 dropped (v1's materials read COLOR_0 only: the cockpit's baked
AO there never reached v1's screen). Then gzip -9: 3.11 MB → 0.77 MB. Meshopt would reach ≈ 0.4–0.5 MB but needs a decoder;
quantization + the browser's own `DecompressionStream` needs none. A host that already sends it with Content-Encoding gzip
(vite preview does) is detected by the magic bytes.

**The build** (`render/boat/models.js`, pure; in a worker): v1's sockets (`src/boat/Boat.js`: hull and cockpit at the heel pivot,
the hardware at `[0, HULL.freeboard, 0]`, the stowed anchor moved to `HULL.anchorPin`, the wheel at the profile's `sockets.wheel`
turning `−rudderAngle × 4` about z, the traveller car sliding `x0 + travellerCarX(boom)` on the crowned track `trackY`), v1's
throttle stand-in (Boat.js's placeholder pod, lever and knob at `HULL.throttle`), and v1's material rules: `hullMaterials.js`
(the suffix stripped; gelcoat, non-skid, antifouling, stainless, teak, acrylic, aluminium, near_chrome, gelcoat_plain swapped;
a white-COLOR_0 gelcoat or non-skid scaled to 0.68 / 0.56), `cockpitLook.js` (the turned wheel stainless; the clear dodger vinyl
at 10 %; the dodger's side panels split by face normal and centre into smoked vinyl at 22 %; the cabin unlit behind its depth-only
portal), `canvas.js` (the variant's canvas and trim colours faded 14 % toward warm grey on the dodger, cushions, the bimini's boot,
the piping; the shade's tint). Everything merges into one vertex set (position, normal, uv, colour, material id) with index
ranges: cabin, portal, always, detail (v1's small-parts LOD: hidden past 24 ± 1 m), near / far (the cockpit's LOD at 15 m ± 5 %),
wheel, traveller, glass. 85.8 k triangles, 84 k vertices, 36 materials, 7 images.

**The shading** (`render/boatModels.js`): v1's TSL materials ported to WGSL on a hashed gradient noise (an integer hash, not
sin(), so 70 cycles a metre keep their pattern): the gelcoat's ivory, wear, chalk, yellowing by the waterline and the transom,
the scum line, the tannin streaks under the stanchions, the fender scuffs, the hull-deck joint grime, the print-through in the
clear coat; the non-skid's diamonds with v1's ≈ 2 px fade into roughness; the mottled antifouling; the tea-stained stainless; the
laid teak from the UVs. The glTF materials as they are: base colour × COLOR_0 × the base texture (an sRGB array), roughness and
metal × their texture, the normal map on a cotangent frame from the derivatives, the clear coat as a second lobe. Two texture
arrays at 1024 × 512 with full mips (colour 4 layers, data 3), the mips made by `createImageBitmap` resizes in the worker.
Two-sided (cull none, the normal turned to the camera). The waterline rule holds (nothing drawn below the hull frame's y = −2 cm);
every opaque part casts into the boat's 2048² shadow map (the LOD's choice, the wheel, the car).

**Streaming and the swap:** a live page draws M3's procedural hull in its first frame (same Blender lines, so the same
silhouette); `models.start()` begins with the first frame; the worker returns the arrays and bitmaps transferred; each frame then
uploads one ≤ 1 MB slice or one image with its mips (never in a frame that pumps the terrain). When all is resident, v1's models
dissolve in over 0.5 s with a per-pixel screen door while the M3 hull dissolves out with the complementary mask (both drawn for
those 30 frames), so the detail arrives without a pop and without a half-built boat. A capture (`?headless`) loads everything
before its first frame and starts with the models (deterministic: `goldens:v2 --twice` 0 px). Pipelines: 4 more, built at load
(24 in all before the clouds, 27 with them), none after the first frame. If the models fail, the M3 hull stays (the error in `__velia.errors`).

**The sails' cloth (M3b, owner 2026-11-13 on cmp-wind21: "v2 sail material, light reflection, shade pattern are more like
metal, while V1 give you the fabric feel"):** the cloth shader is now v1's `sails.js` clothMaterial term for term:
MeshStandard at roughness 0.72, metal 0 (a full GGX lobe at f0 0.04 plus the sky's blurred mirror; Lambert diffuse); v1's
shading normal (the camber amplified 0.6, a 1.6 mm plain weave faded under a pixel, soft 0.2–0.5 m crinkles along v1's
`tangentU` (now filled by `fillSail`), the flutter's slope along the chord); the sun through the cloth on the geometry's normal
(v1's normalWorld, not the camber-shaded one: that put a hard dark band across every panel), τ 0.22 × 0.45 per layer; v1's
layers (seams, tapes, patches, battens, the reef bands and reef points) and the furling jib's UV strip on the leech and foot.
v1 lights the cloth with the atmosphere light's indirect sky irradiance and the sky environment map besides; v2 adds both,
and then puts the cloth's sky light where v1 shows it (`CLOTH_AMB` k 2.3, pulled 45 % toward neutral): v1's AgX tone map
lifts and desaturates a sail's shade side that v2's ACES fit left dark and blue. Mid-panel samples, sRGB, v1 / v2 before /
v2 after: 21 kn jib 168,176,184 / 153,159,161 / 192,197,200; 21 kn main (shade side) 159,172,184 / 74,85,107 / 150,159,174;
follow 13:00 155,169,181 / 91,107,123 / 136,149,162; back-lit 16:00 183,184,188 / 140,147,152 / 181,187,192; 18:45
188,179,172 / 192,189,179 / 215,214,211 (v2's dusk exposure adaptation lifts the whole frame; the cloth reads cooler than v1's).
**#37 (2026-11-14): the lift fades where the sun shines through.** Measured by switching each term off on both apps (v1's
`transmit` 0 in a scratch copy; v2's terms in place): v1's back-lit cloth is mostly the sun through it (the 18:45 follow:
196,186,178 with it, 108,127,142 without; the 21 kn jib 181,183,186 / 122,148,166), while v2's `CLOTH_AMB` lift made the
sky term carry it (v2's 18:45 sky term alone 187,197,201: cool and bright). The lift belongs to a dark shade side, so it
now fades with the back light: k × (1 − 0.95 · back^1.25) (`CLOTH_AMB.back`). Noon's sunlit side has back 0 and is
unchanged. Sail-mask medians (each app's own mask: v2's `?boatdebug=1` frame, v1's sails hidden in place), v1 / v2 before /
v2 after: 18:45 follow 196,186,178 / 219,218,214 / 197,186,164; 21 kn jib 170,176,184 / 180,186,193 / 173,180,183 (by fifths of its height,
top to foot, +26 +14 +10 +7 +5 before, +17 +6 +3 +2 −1 after); 21 kn main (shade side) 163,173,183 / 157,166,179 / 153,162,175; follow 13:00 (sunlit) 225,220,216 /
211,210,208 / 211,210,208. No exposure or grade change; no cost (one `pow` a cloth pixel).

**Still different from v1's boat:** v1's helmsman (`src/boat/crew.js`, seen past 25 m) is not drawn (v2 has its own crew: § The crew); the burgee, telltales and nav
lights (`details-mesh.js`), the bulkhead and the binoculars are not ported; the canvas's sheen lobe, the wheel's anisotropy and three's environment map are approximated by the
sky's mirror and a GGX lobe; v1's teak "trodden" and stainless noise read the hardware's own frame (v2 reads the hull frame: a
0.95 m shift in a random pattern); the rudder and keel are M3's foils (v1's are box stand-ins; both under the water, never drawn).
v1's dropboards and the smoked dome end opaque in v1 (applyHullMaterials swaps cockpitLook's transparent clones back to acrylic),
and v2 matches that.

### The race look (2026-11-25: render/boat/models.js, render/boatModels.js, render/boat.js, render/boat/mesh.js, render/sailArt.js)
The owner: "the sail boat itself: make it more appealing and more race boat vibe". The hull, rig and sail numbers are untouched (the
physics and the GLB geometry are the same); the look is paint, cloth and colour.

**The hull livery** (`boat/models.js hullSkin`, `KIND.livery`; `boatModels.js livery()`): hull.glb's gelcoat is split at build time into
the deck and the hull's own skin (a triangle whose centroid lies under the sheer line plus 3 cm, side-facing, outward or the transom:
the trunk sides sit over the sheer, the well walls face inward, the companionway face is forward of the stern), the skin on its own
material `hull_livery` (a vertex shared with the deck is written twice: the material is flat per triangle) with its depth under the
Blender build's own sheer line (`hullShape.js sheer`) baked into uv.x, so the stripes follow the sheer exactly. The worker needs
`HULL.loa, lwl, beam, transomZ` for that (main.js passes them; a partial dims throws: it once made every face "skin" and the sheer NaN).
The shader paints v1's gelcoat first, then on the skin's side faces: a cream boot top 2.8–11.8 cm over the waterline (the antifouling
ends at 3 cm), the topsides in the boat's colour from there to the sheer (`M.p.w`, the tint path the rivals already had: the player's
`PLAYER_HULL` #1E2A4D on her hull and model slots, `pose.hullTint` overrides it; 0 keeps the white gelcoat with its weathering: the
Regatta fleet stays white, the owner's 2026-11-18 ruling), at a race hull's gloss (rough 0.10, coat 0.78) and without the cruiser's
yellowing, scum, streaks and scuffs; a gold cove line 30 mm wide 19 cm under the sheer and a cream pinstripe 11 mm at 24.8 cm; every
edge 6 mm soft. The M3 procedural hull (the first live frame, the mirrors) takes the same tint through `topsides()` from 0.118 up to
0.90 (it has no sheer datum: its trunk starts over 0.93); the lite boats' band starts at the boot top too. The transom name is gold
leaf with a navy shadow (the navy vinyl vanished on the navy hull). Anchored and busy-lake boats (`tint`) take the same livery.

**The sails:** the player's cloth is a silver laminate (`sailArt.js CLOTH_KIND.silver`, linear 0.40, 0.425, 0.46; τ 0.10; rough 0.40;
the grey's dark scrim threads every 9 cm), the number navy, the rose in the compass gold; the jib takes the boat's cloth as well (its
record carries the same code, no print; every rival's jib matches her main now). Laminates get tri-radial seams: tapes fanning from
the clew over the lower sail and from the head above (12 mm at 3 m, a soft pixel line at the follow camera, gone past 5 cm a pixel),
and a graphite UV strip in place of the canvas one. **The spars** are carbon (`mesh.js carbonSpars`: v1's aluminium vertex colour
→ a clear-coated near-black dielectric, rough 0.30; the fittings, track, steel and boots keep theirs; v2 only, `src/boat/spars.js`
untouched). **The lines:** the jib sheets and the jib halyard navy, the main halyard brass, the topping lift graphite, the sheets cream
(`mesh.js ROPE`). Not changed: the hull's lines (no plumb bow: the GLB and the physics share the shape), the deck's cream, the
dodger and the lazy bag (the owner's cockpit).

### Halcyon's loose ropes (2026-12-02: render/boat/deckRopes.js, render/boat.js SOLID_WGSL's rope branch)
The owner: "on a real boat, there are ropes everywhere hang on the floor or other places ... the rope materials need to be real". These
are on the player's boat only (`player: true` solids, which the rivals' draws skip). The survey's sources are in ATTRIBUTION.md (§ Halcyon's loose ropes).

**What is laid:** real swept tubes in the HULL frame, drawn on the keel's record (Mroot, no tint, no dissolve).
- **The jib sheets** (12 mm) take three wraps on each primary's drum (r 0.055, y 1.26–1.33), go up through the self-tailer's jaws and out of the
  stripper. They cross the coaming, the aft seat and its sloped front, and end in a loose heap on the sole: x 0.52–0.94, z 2.92–3.48. That
  is aft of the crew's winch-seat feet (z 2.65) and clear of the helmsman (|x| ≤ 0.3).
- **The halyards** take two wraps on the cabin-top winches, then hang as a 6-loop coil down the cabin's aft face.
- **The control lines** (reef 1 and vang starboard, reef 2 and outhaul port) run from the organisers into clutches 2 and 3. Their tails
  lie in small piles between the handrail and the winch.
- **The mainsheet's tail** runs off the traveller car's cam to a pile on the hatch. Its leg is refilled when the car moves 1 cm.
- **The docklines** (rounds 2 and 3, so the close chase camera sees rope) are coiled down on both stern corner seats.
  - A spare coil hangs on the port pushpit's top rail.
  - A dockline is coiled and hung on the backstay, at 1.78 m behind the helmsman, with two turns round the wire.
  - Two navy fenders hang on the starboard pushpit, inboard over the stern seat, each on a line tied with two turns round the
    top rail.
- **The furling line** runs from the drum along the port side deck to a small cam cleat at the coaming's forward end. Its tail is
  flaked on the side deck.

**The heaps** (round 3, `fallPile`) are a rope paid out from above and left to fall. Round 2's `dropPath`, steered back to a centre,
read as a flower.
- The rope falls in loops round a landing point, and that point drifts slowly as the pile grows: a random walk, nudged back
  harder the further it strays, leaning to the side the fall lands on.
- The drift moves the landing point under the loops; it is not a pull on the heading, so nothing radiates from a centre.
- Each loop's radius wanders on its own (log-radius noise, 1.05–5 diameters, never tighter than 4 diameters).
- The hand flips about every 1.8 m (figure-8s), and now and then a stretch falls straight.
- A crossing rests on the rope under it, settled to at most about 2–3 layers (`layPath` maxLift: a tower coil was possible).
- The starboard tail's loose end wanders aft across the sole behind the helmsman.
- The docklines are flat over-under coils (`flatCoil2d`) on the stern corner seats.

**The contact shade:** a soft band 2.6 cm either side of every laid stretch, darkest at the rope (0.62) and fading as a strand lifts
off. It is drawn multiplied over the deck after v1's models (`boat-rope-contact`: the solid's vertex stage, no depth written).
Bands overlap, so a dense heap darkens its own floor. The vertex colour adds rope-on-rope occlusion.

**Surfaces:** probed from v1's GLBs on a 2 cm grid.
- Heights: the sole 0.490, the aft seats 0.983–0.989, the stern corner seats 0.890.
- Shapes: the cabin top's crown, the seat front's slope, the cabin's aft face.
- `tests/deck-ropes.test.mjs` checks every point against the GLBs' up-facing surfaces (none inside, laid points within 11.5 mm).
  It also checks the feet's clearance, the hardware each line runs through, the bend radius, the triangles' winding, the car's
  leg and the policy.
- Round 1 saw the sole's ropes "sink" about 1 cm into the teak from above but not from a grazing view. The cause was the winding:
  the solid pipeline culls back faces, and the tubes were wound clockwise. Only their far, inside half was drawn, and from above
  that half lies below the teak. The test now checks that every triangle faces out, and the ropes lie at the GLB's true heights.

**The look:** the vertex carries mr = (−(1 + s), kind + 0.9 t); a negative metalness flags the rope branch.
- The cover is a 16-carrier 2-over-2 twill, 4.2 cm a turn, with one fleck carrier each way in the code's colour.
- The relief comes from Mikkelsen's surface gradient off the screen derivatives (no texture, no tangent frame). It fades to the mean
  colour once a strand spans a pixel.
- Roughness 0.82 with next to no sky mirror. A grazing mirror made the thin tubes read as white wire.
- A fibre-fuzz rim, sun fade and handling dirt in patches along the length, the ends whipped black, and a contact shade in the vertex colour.

**Policy** (round 2 adds one pipeline, `boat-rope-contact`, built at load where the ropes are on): `src/core/features.js deckRopes`, flag `?ropes=off|lite|full`.
- Full on a desktop or a tablet: 8 sides, 2 cm steps.
- Lite on a phone: 5 sides, 3.5 cm steps, no organiser runs, no furling line, no docklines, shorter heaps.
- Drawn only inside the models' detail distance (24 m). The ropes cast into the boat's shadow map and are left out of the mirrors.

**Cost** (round 3):
- Full: 71,900 triangles for the ropes, fenders and cleat, plus a 21,500-triangle contact shade. That is 2.91 MB of GPU buffers,
  built once at load in about 160 ms on the CPU (under load).
- Inside 24 m the ropes draw in the scene and the shadow map, and the shade draws in the scene only: about +165,000 triangles,
  5 draws and 1 pipeline.
- Lite: 11,700 triangles plus a 6,100-triangle shade (0.57 MB).
- No texture or asset bytes. Past 24 m: nothing.
- GPU time at 1600 × 900, headless, round 1 off / round 3 on: follow 11.34 / 11.67 ms, helm 11.36 / 10.80 ms. That is within the
  run-to-run noise under load (8–11); an ABBA run on a quiet machine is still owed.

### The broken water at her lee bow (render/wake.js BOW_PEEL; src/core/features.js brokenWater)
Seen from the default Chase view (the close chase, about 10 m astern and 3 m up). The sails are as they were before the 2026-12-05
sail-wear change: that wear and the leech's flutter were reversed on request (2026-12-06), and only the water stayed.
- **The broken water:** the bow wave's crest peels off the lee shoulder and runs aft and out past the quarter as torn tufts
  (`BOW_PEEL`, from the hull's speed and the speed feel's lee foam; the windward one 12 %), and the churned strip and the lee foam
  are aerated (`wakeAir`: bubbles at two scales near the eye, the mean far off) instead of solid white sheets.
- **Cost:** no new draw, texture, buffer or pipeline; shader code only, compiled only where the feature is on. A phone (and
  `?profile=form:phone`) compiles exactly the old WGSL. `?brokenwater=0|1`. Tests: `tests/broken-water.test.mjs`.

### Her contact with the water (render/heroContact.js, render/boatContact.js; living/plugins/heroContact.js; src/core/features.js heroContact)
The background craft's contact quad on the player's sloop, so her hull sits in the lake at every speed: the dark line at her waterline
(at least 2 px), the shade her flare takes off the water beside her and a broken ripple ring. One instanced quad, drawn first after the
water (beside the moored fleet's contact), blended, depth-tested, no depth written; no texture, no pass of its own.
- **Her record** (`heroContactInto`, a frame after the boat's update): her waterline's centre on the mean of the drawn water's 5 x 3
  patch under her; shifted to lee by `heelShift` x sin(heel) (her flared topsides widen the lee waterline: 5 cm at 7° on the hull
  mesh); half beam 1.25 m and half length LWL/2 - 0.15 m, fitted to the drawn hull's edge from a low Chase view (the full 3.63 m drew
  the line out past her counter at the transom); the plan draws in aft to 0.85 x the half beam at the transom (`stern`, from 0.64 of her
  length), as the hull's waterline does (1.35 m at its widest, 1.11-1.16 m at the transom): a full-beam stern left a dark tick of line
  past the transom's corner. The other craft keep a full-beam stern.
- **Speed capped at 1.0 m/s:** the contact's own bow arms and quarter wash stay near zero (k <= 0.045), so they never double the wake
  map's bow roll and foam strip. The line and the shade stay on at every speed.
- **No soft rest ring:** the fleet's rest ring (0.4 m value-noise blobs 0.18-0.6 m off the side) read on her as pale-grey smudges
  spaced along her length in a 7 kn breeze at slow speed (review r4). Her quad draws none; the water's own lace (below) is hers, and
  her rings from her bob move on a calm lake.
- **Her line and shade** (`HERO_CONTACT.look`, render/boatContact.js `hero`): the line x 0.70 (the fleet's 0.62), the shade x 0.55 over
  1.1 m (the fleet's 0.42 over 0.7 m), up to 35 % deeper on her side away from a low sun and lighter on the sun's side; the line's width
  wavers with her live waterline's lap (render/boat/meniscus.js), so the water side moves with the hull side. No reflection of her.
- **Policy:** on for every device (a phone too: she is in every Chase frame); `?contact=0` for before and after captures. It draws once
  the boat effects' pipelines are built, in a race too, never with the eye under the water. Tests: `tests/hero-contact.test.mjs`.
- **Cost** (M5 Pro Mac, headless Chrome, `?gov=0`, 6 ABBA rounds of 240 frames against main, load average 3.3-4.3; one draw more):
  1280 x 720 High, the low close view +0.07 ms (0.02 to 0.09), the default Chase at 18:45 +0.14 ms (0.04 to 0.18; its scene pass
  +0.04 ms); Battery +0.05 ms (0.03 to 0.10); the phone profile (844 x 390, Battery, DPR 1) +0.02 ms (0.00 to 0.02).

### The other craft's contact with the water (render/boatContact.js CONTACT_LOOKS; render/rivalContact.js, render/paddlerContact.js; src/core/features.js craftContact)
Every other hull on the lake shares the contact quad, each kind with its own look (widths and terms) and one instanced draw:
- **The power craft** (`BOAT_CONTACT`; render/smallCraft.js, the committee boat): planing, the soft band beside her chines deepens and
  widens with her speed (x 1.5, over 1.8 x the width) while the line keeps its width (a wider line drew her wetted plan's corners as a
  hard outline); the bow's white roll tears into a spray sheet streaming aft along her keel's line, a hand off her side.
- **The paddle-wheeler** (`paddle`): her shade over 1.6 m, a ring 0.3-1.1 m out, the lace stronger (2.2) in a band 2.2 x the player's,
  and a light wet line at her foot (`wet`: the sky in the meniscus and the film on her boot top, 7 cm or 1.6 px, lit as the foam is,
  broken by the ripples' noise), the dark tuck just outside it: on her dark-red boot top over dusk water the dark line alone read as
  nothing at 1x. Why hers did not show: the quad drew (a test paint covered her side), but its look was a runabout's: a 2 px dark line on her dark-red boot top and a
  30 % darkening of the dusk water over 0.7 m, so 161 pixels changed at the review frame; and past about 100 m the quad's fixed 3 m reach
  was under a pixel, so a far hull's line had nothing to draw on.
- **Every look:** the quad reaches at least `floorPx` (4) pixels of the water out from her plan at any range (`reachOf`, from the
  pixels per metre outward at her centre, at most 60 m); the foam's edge keeps the look's own reach, so arms never grow with distance.
  In a breeze each hull bigger than a kayak has the player's crisp broken lace at her side (render/boat/hullRim.js heroLace, its band and
  pieces scaled by `laceM`), none on a glassy lake, giving way to the bow wave as she gathers way.
- **The sloops on the rival slots** (`sloop`; render/rivalContact.js; living/plugins/rivalContact.js): Regatta's near rivals, the busy
  lake's boats and the boats at anchor. Each record is her waterline's centre on the mean of her own 5 x 3 patch (render/boat.js
  `eachRival`), shifted to lee by her heel, on the player's plan; her speed from her moves (settling over 0.6 s; a jump over 8 m is a new
  placement). They have no wake map, so her bow wave and quarter wash are the quad's own.
- **The kayaks and paddleboards** (`small`; render/paddlerContact.js, made in living/kayaks.js): a dark tuck and shade under their low
  rails (line 0.75 over 5 cm or 2.5 px, shade 0.45 over 0.35 m: a board on bright shallow water showed no change before), a hand's ring,
  and v1's bow ripple: a V at 38° each side from a cruise's 1.3 m/s as short wavelets, 1.7 a metre, each crest tipped back off the arm's
  line and torn by its own grain (one even arm read as a floating white bar), faded in between 8° and 18° of the eye's elevation. Their
  plan is their mesh's waterline (`PADDLER_PLAN`): the kayak's from 1.33 m ahead of its origin to 1.47 m aft at its draft, the board's
  from 1.49 m ahead to its tail, each out to its rail and centred aft of the hull's origin (a centred plan to the stem laid the line and
  shade under the bow raised on its rocker: a dark tab ahead of it; a plan inside the board's round rail hid its line), drawn in aft to
  0.35 of its beam; past the plan's ends the line and shade fade within 6 cm (`endM`: the line's pixel floor, foreshortened along the
  view, drew a dark tab off the board's tail). A test lays both plans on the meshes' waterlines. Every kayak (full, mid and far) and board in one draw; a page test reads its records and draw
  (`tests/pages/craftContact.page.mjs`).
- **The glass boat's logs** (`logs`; render/tourBoat.js): one record a log, from the nose cone's foot to the tail's cap. Her mirror is
  broken by the ripples: at the surface point each facet tips the reflected ray by twice its slope along the view (`RIPPLE`: three short
  trains about the wind's travel, 0.012 rad of slope on a glassy lake to 0.09 at 7 m/s), so the ray meets her that much higher or lower
  (the tilt times the gap to her side) and her name breaks into bands. Across the view the same facet sends the ray sideways by twice its
  slope times the ray's elevation there (`ripLat`, in the mirror's vertex stage), so her posts, in 0.25 m lengths on the high mesh
  (render/tourBoatMesh.js `POST_STEP_M`), kink at each joint; between the joints a post's fragment whose own shift parts from its joints'
  by 1.5-4 radii fades out (`POST_BREAK`; 3-8 read as long slanted strokes), so her posts' image breaks into tilted dashes, never a straight rule.
- **The moored fleet** (render/mooredCraft.js fsContact): under a high sun (`highSun`, sin of the elevation 0.5-0.9) the line widens
  to 4.5 x (0.54 m) and darkens by half (at most 0.9), the shade deepens by 80 % (at most 0.85) over 1.8 x the width, and her topsides'
  image gives way to both (`aRl`: past the line, and at noon under her shade). Why noon read weak: seen from above, her flare hides the
  water at her side, so a 0.26 m line lay under her hull, and her white image over the shade beside it washed it out. Everything the
  quad draws stays inside it: the shade's fall-off is at most 0.4 of the reach (`aoReach`) and all of it fades to none from 0.6 of the
  reach to its edge (`rim`; a ball's noon shade ran past its 0.8 m quad and the quad's edge cut a dark square on the water). The fleet is not drawn in a race; the start area's boats
  are the committee boat and the rivals, which share the quads above.
- **Phone:** none of these craft are on a phone but Regatta's one near rival, and `craftContact` is off there; the power craft and the
  paddle-wheeler keep their own tiers (no contact on a phone). Tests: `tests/craft-contact.test.mjs`.
- **Cost** (M5 Pro Mac, headless Chrome, `?gov=0&quality=0`, 1280 x 720, 10 ABBA rounds of 240 frames, load average 4-15): Regatta's
  start with five rivals +0.07 ms (-0.44 to 0.64) against `?craftcontact=0`; the kayaks -0.04 ms (noisy, -8.6 to 8.3); against the
  commit before: the glass boat +0.18 ms (-0.96 to 4.89), the paddle-wheeler +0.05 ms, a planing runabout 0.00 ms, the moored fleet at
  noon -0.02 ms; the phone profile (844 x 390, Battery) at two starts +0.01 and -0.01 ms (-0.07 to 0.04). With the wet line, the
  wavelets, the noon line and the broken posts, against main (8 rounds, load average 4-13): the paddle-wheeler at dusk -0.02 ms, the
  kayaks +0.11 ms (-0.05 to 0.43), the moored fleet at noon +0.01 ms, the glass boat +0.65 ms in total (-0.52 to 4.31; her scene pass
  +0.20 ms, the rest drift in passes she does not touch); the phone profile at South Lake and Zephyr Cove +0.01 and +0.02 ms (at most
  0.06).

### The water at her hull (render/boat/hullRim.js; render/water.js; render/heroContact.js RINGS; sim/idleBob.js)
The water side of her waterline, so she sits in the lake and not on it. One plan and one height law, read by every draw that meets
her waterline: the water's vertex and fragment stages, the hull's `waterAt` and her contact quad, so they never part.
- **Her record in the frame** (`F.hero`, the frame block's last vec4: x, z, heading, on): her contact record's plan centre (to lee by
  her heel), filled at `fill.living`, written by main.js with the frame. Off (0) without her, without the water or the boat effects,
  or with `?contact=0`: the water and every hull compile to the same maths and read 0 there.
- **The rim** (`HULL_RIM`, `rimAt`): the water's vertex stage lifts the surface 4 cm against her side, held flat 0.15 m either side of
  her plan's edge (the plan sits within that of the drawn hull, so the cut where the water meets her stays on one height), back on the
  sea 1.4 m out; under her middle (0.6-1.0 m inside her plan) it sinks 4 cm (hidden by her hull). The mesh near her is 0.5-1 m a cell
  at Chase distance, so the narrow lip (2 cm over 0.12 m) is slope only, in the fragment (`heroRimSlope`: the plan's gradient by
  central differences × the rim's and the lip's slopes), bending the water's normal and its mirror's ray at her side. `waterAt`
  adds `heroRim` (the hull's livery, its keel's under-water share), and her contact quad's ray meets the water at her waterline plus
  the lift.
- **The band and the lace** (`HULL_BAND`): in the water's own light (never a sprite over it), the water against her is up to 28 %
  darker, falling off over 0.45 m. The lace is crisp, thin and broken: thin lines where a 6.5 /m noise crosses its middle (half width
  0.055 in the noise's units, 60 % of it solid, so a line ends in under 5 mm), cut into short pieces by a 17 /m noise, thinning to
  nothing 0.56 m out. A line thinner than the pixel's footprint widens to it and fades, keeping its mean (no sparkle far off). Its
  share is gated by the wind: none up to 1.5 m/s (a hull at rest on still water stirs no foam: her dark tuck and rings are the
  rest look the r4 review kept), rising to 0.7 by 6 m/s, in short pieces (the fine noise over 0.58: a breeze never rules a white collar). It is white water in
  its own light, as the whitecaps are (under the exposure keep it read as tan flecks); in her shade it is grey. Its hash has no sine:
  at the lake's world coordinates (1e5 cells out) a GPU sine is no hash, and the lace before this never drew. Phone: off
  (`src/core/features.js heroLace`, `?lace=1` on, `?lace=0` off).
- **The idle bob** (sim/idleBob.js): the drawn pose heaves up to 2.6 cm and pitches up to 0.29° on two slow sines each (periods 2.7-5.9 s),
  fading out between 0.8 and 2.5 m/s. The physics never sees it.
- **Her rings** (`RINGS`, `createRings`): each time her waterline's speed against the mean drawn water peaks (her bob, or a wave
  ridden out of step), a front leaves her side at 0.4 m/s for 3.5 s, dark on its crest with a faint sky light just outside, broken by
  the noise; four kept in her contact record (age, strength). The fronts are in her frame, so they fade out between 0.3 and 0.9 m/s
  (under way they would ride along with her). On calm water they are what moves off her side.
- **Tests:** `tests/hull-rim.test.mjs` (the WGSL's own lines against the JS twins; the end-to-end bob in the boat sim).
- **Cost** (M5 Pro Mac, headless Chrome, `?gov=0`, 16 ABBA rounds of 240 frames against the commit before it, load average
  2.5-6): Battery at the low rest view +0.18 ms (0.13 to 0.21); the phone profile (844 x 390, Battery) +0.05 ms at rest (0.03 to 0.10)
  and +0.05 ms at 1.2 m/s (0.02 to 0.08); High's ranges were noise (scene pass +0.06 to +0.08 ms). The water reads her plan only
  within her reach (a select runs both arms in WGSL: it read the plan on every water pixel and cost twice as much). On every device.

### Her waterline on the hull (render/boatModels.js livery, HULL_WATERLINE; render/boat/models.js hullSkin)
The race livery carries the lake fleet's waterline (render/boatLook.js blWaterline), so the cream boot top does not meet the water at a
hard edge. Her rivals share it (the same hull).
- **The wet band:** 12-20 cm (BOAT_LOOK.wetM, a ragged top along her), by the hull frame's height; darker low down (x 0.5 at its foot,
  x 0.63 at its top), glossy on the boot top.
- **The live waterline** (render/boat/meniscus.js, `heroLap`): the water never meets her at a ruler-straight edge. Per fragment the
  line sits over the drawn water (`waterAt`) by a lap of three ripples in the water's own frame (1.1, 0.7 and 0.45 m long, at three
  quarters of their deep-water speed), half height 3 cm on a calm lake and up to 8 cm by 8 m/s of true wind (`F.wind.x`), on average
  a third of that over the surface (the meniscus climbs). Under the line the lake's own colour (the sky at the water's Fresnel over the
  deep's light, x 0.6 for her shade and the line beside her); just over it a wet strip 5 cm tall plus 0.6 x the lap, its top ragged
  (two noises along her), x 0.2 and glossy (it mirrors the lake, not the pale horizon sky); the pale boot top shows only over it.
  No film on a face looking down (the counter's overhang). On the gloss topsides a normal facing away from the eye (a smooth normal
  at her silhouette) is bent back to grazing before shading: its Fresnel mirrored the sky as 1-2 px pale flecks along the counter.
- **The contact tone:** on the live line: x 0.28 there, gone by 5 cm or 2.5 pixels, whichever is taller; plus the dark water's soft
  shade on her lowest topsides (x 0.65 at the line, falling off over 9 cm). Under the drawn water it fades out within 3 cm (the
  underwater medium shades what is below).
- **The counter:** the stern overhang's downward faces (aft of z 3.3 m, -0.08 to 0.5 m over her waterline) are hull skin, and the
  topsides' colour takes every face but an upward one, so the counter is navy, not a pale faceted wedge of gelcoat under the transom.
  "Upward" reads the face's own normal, not the one turned to the eye: the counter's faces seen from behind at her silhouette left
  pale flecks along its edge.
- **Cost** (M5 Pro Mac, headless Chrome, `?gov=0`, ABBA against main with the contact quad, the wet band and the slow lace,
  12-16 rounds, load average 4-22 from other work: the High numbers were noise, ranges of ±3-5 ms): Battery +0.20 ms (0.08 to 0.23,
  load 4.7); the phone profile at rest +0.05 ms (scene pass +0.02), slow +0.12 ms (-0.12 to 0.32; scene pass +0.04). Shader maths
  only. **The phone keeps the line on the drawn water** (`src/core/features.js heroLap`, `?lap=1` on, `?lap=0` off): no lap, wet
  strip or film there (render/boatModels.js `LIVE_OFF` swaps their sines and noise reads out of the hull's shader); with the lace off
  too (heroLace), the whole branch against main on the phone profile, 24 ABBA rounds at load 3.5-6: +0.08 ms at rest (scene pass
  +0.03) and +0.08 ms at 1.2 m/s (scene pass +0.02), under the 0.1 ms a phone feature may take.
- **Shader maths** on the hull's livery fragments (the patch read is uniforms; the lap is three sines). Tests:
  `tests/hull-waterline.test.mjs`; `tests/hull-water-shader.test.mjs` runs the generated WGSL's own lines against the JS twins
  (`tests/helpers/wgslEval.mjs`), so the shader cannot drift from them.

### The boom and the stowed main (2026-11-29: render/boat/boomBag.js, render/boat/mesh.js, render/boat.js)
With the sails down (the marina start, motoring out) the boom and the bag fill much of the Boat view at 14-16 m, so they carry real
detail. v1's lazy bag (`src/boat/spars-detail.js lazyBag`, two flat open panels) is no longer drawn by v2; v1 is unchanged.

**The bag** (`boomBag.js bagMesh`): a stack pack in the boat's canvas (`canvas.json`, toast by default: the dodger's colour, faded as
`models.js canvasColours`; real boats match the two), with the trim's navy on the foot's binding, a thin binding on the top edges and
the D-rings' reinforcing patches. Shut over the flaked main it is a loaf 0.34 m over the boom's top at its tallest (a third aft, where
the slides and the head stack), 0.17 m a side, gathered to the boom at both ends; its top edges meet under a canvas zip flap with the
dark teeth beside it. The cloth is displaced along its normal by the flaked main: soft lumps (0.47 m and 0.81 m periods), creases
where it over-packs, the sail's three battens as straight ridges along the boom, the bag's own stiffening batten under the top edge,
tension creases fanning down from each D-ring and the canvas's small wrinkles; vertical seams about a metre apart; the folds' valleys
darkened in the vertex colour. The top edge sags 14 mm between the lazy jacks shut, 36 mm open. Roughness 0.97 and over is the solid
shader's fabric (`render/boat.js solidCol`): next to no sky mirror and a weaker sun lobe (the bag read white-blue at a grazing angle).

**The hoist and the drop:** `bagOpen(furl)` unzips it over the first 12 % of the hoist (furl 0.995 to 0.88: about 1 s of the crew's
8 s), the sides flaring out and up to the jacks; the topology is fixed, so `refillBag` rewrites only positions and normals (2 ms on the
CPU) when the open amount moves by 1/24. The main is not drawn while furl is over 0.975 (it is the flaked cloth inside the shut bag);
it shows from there with its head about 0.5 m up at the mast, rising out of the opening bag. The drop runs the same in reverse. The
lazy jacks end on the bag's D-rings shut or open (`bagTop`, the line set held 3 cm inside the main's belly). A tied-in reef's roll
rides on the shut bag's top edge (`reefBundle(main, open)`). Two reef pennants run from the end cap's sheaves up the leech to their
cringles (navy, grey-blue). The near rivals keep an open bag of their own (their sails are set).

**The boom amidships** (`boat/drawnTrim.js` rule 3, `stowedK`): with the main down or stowed (under engine, at the slip, at anchor,
on a mooring) the drawn boom sits on the centreline, the sheet hauled in; it eases there as the furl goes 0.15 → 0.85 and back out
only as the main goes up and draws. The physics' boom is untouched. A near rival at anchor (`pose.bare`) has her boom amidships
and a shut bag (`bag-rival-shut`). **Readable at 15 m:** fold relief up to about 2.5 cm with its shade baked darker (to 0.66), seams
0.42 of the canvas with a groove, the zip's teeth bare beside the flap's trim edge, D-ring patches 0.15 m long, the lazy jacks pale
grey (5/16 in). **Colour:** `?bag=canvas` (default, the dodger's toast) or `?bag=navy` (#1F2A48, a near-black binding): navy reads
crisper on the cream deck and matches the hull.

**The boom's fine parts** (`boomDetail`, the boom mesh's indices after `coreCount`): the reefing horns at the gooseneck, the pins'
heads and split ring, the bag's bolt-rope slots, cheek plates at the line exits, three line saddles, a second mainsheet block on its
own bail 0.32 m aft with a becket, the vang's fork and clevis pin, the end cap's sheaves in their slots, the topping lift's shackle
and the preventer bail. They and the bag's D-rings draw only inside the models' detail distance (24 ± 1 m) and where
`src/core/features.js boomDetail` allows them (a phone: off; `?boomdetail=0|1`). They cast no shadow.

**Cost:** the boom 2,896 → 3,208 triangles (1,456 core + 1,752 detail; v1's bag's 1,440 gone), the bag 8,276 (outer 4,400, inner
2,640 drawn only while open, flap and zip 660, D-rings 576): shut at the marina +5,600 triangles drawn, sailing +10,300. No new
pipeline, texture or asset bytes (all built in code); the bag's two vertex sets (the player's and the rivals') 0.62 MB of GPU
buffers; the bag adds one draw a boat (two while it is shut: the outer face, then the flap and zip).

### The instruments (M4: render/boat/instruments.js, render/boatInstruments.js)
v1's `src/boat/instruments.js` on the world boat: the compass card (a 0.072 m disc at HULL (0, 1.305, 2.45), canvas north
held on world north: three's `rotation.x = −90°`, `rotation.z = heading`) with the lubber line on its aft edge, and the
0.12 × 0.06 m pod on the pedestal guard's rail at (0, 1.335, 2.33), leaning 25°, in its 22 mm bezel: the apparent wind's
needle and the boat's speed to a tenth of a knot. The faces are v1's canvas code unchanged (cream on navy; Jost falls back
to Helvetica Neue: the v2 page loads no Jost, and a late font load would break the captures' determinism), redrawn at most
10× a second and only when the needle moves 1.5° or the damped speed 0.08 kn (1 s lag, 2.5 s in the groove), then uploaded
with their mips (canvas downscales). The card is v1's MeshStandard (roughness 0.85) with its red night emissive; the pod's
face v1's MeshBasic × `faceGain` (nightLight.js), the night set by night; v2's exposure compensation is the exposure factor
at a high sun over the frame's. The face's level is v1's scene unit in v2's scale × `FACE_ONSCREEN` 3.0 (the pedestal shot:
numeral peak sRGB 229 vs v1's 240). Drawn after v1's models once the swap is done (they carry the pedestal), in three more
Model slots; no shadow cast. **As v1:** the dome is opaque acrylic, so the card is drawn but hidden by it (v1's too); the
lubber line on the aft edge sits over the reciprocal of the heading (v1's plain card, not a front-reading one); the pro
trend chevron is off (v1's `pro` setting has no v2 row). Cost: +4 calls, +0.03 ms on the scene pass at 2560 × 1600 in the
pedestal shot (2.458 vs 2.428 ms median, two runs each).

**The VHF set (#35, 2026-11-14).** v1's `src/boat/vhf.js` createVhf on the same path, a fourth slot (`SLOT.vhf`): the set at
HULL (0.172, 1.268, 2.322) on the pedestal guard, starboard of the pod, tilted 22° up and aft toward the helm (v1's
`rotation.x = −22°`: `vhfLocal`), 0.112 × 0.064 × 0.05 m. The body (0x1b1e22, roughness 0.55) and the steel strap under it
(0x9aa0a6, metal 0.9, roughness 0.35) are two boxes in the instruments' solid mesh, one draw on `boat-solid`; the face is a
0.1075 × 0.0589 m quad 0.6 mm proud of the body on `boat-instrument` (kind 1: v1's MeshBasic × `faceGain`), with its own
320 × 184 texture (v1's canvas size, full mips by canvas downscales) and bind group on the same layout. The face is v1's own
drawing: `src/boat/vhfFace.js` (VHF, lcdView, drawFace) is the set's pure half, moved out of vhf.js unchanged and re-exported
there (a seam; v1's behaviour and goldens unchanged). **The LCD** is driven by v2's radio (`ui/captain.js createLcd`: v1's
captainTools.update tail and createVhf().update's gate): the channel (16, WX 1), RX while the radio speaks or chatters, and
the spoken words as a 14-character window that follows the voice's token (`plan.charAt`), re-made at most 10 Hz (an RX change at
once) and only redrawn when the view changes (`captain.lcd.n`; main.js passes it to `boat.update`). A capture (no captain) shows
v1's idle face, 16. Night: v1's set has no night palette; the face holds its on-screen level × 0.16 (`faceGain`), as v1's.
**The face's level:** v1's AgX lifts the pale LCD and the grey face more than v2's ACES at the pod's unit, so the face takes
`VHF_FACE_K` 2.2 × the pod's gain: the LCD's glass in the close-up at 13:00 reads sRGB 228/231/217 vs v1's 233/234/220 (it was
194/201/176 at the pod's gain); the grey face stays darker than v1's (27/32/39 vs 48/63/74: the toe of the curve), and at
21:36 the LCD reads 123/132/102 vs v1's 160/164/146. **Placement checked against v1's own three model** (`v2/tests/vhf-set.test.mjs`:
the face's four corners and both boxes' sixteen corners within 1e-6 m in the HULL frame, the materials) and frame for frame on
the LCD (the same radio state through v1's gate and v2's: the same key every frame). `?shot=vhf` is a v2-only close shot
(`sim/shots.js`). **Cost:** +2 draws (the face, the boxes), 0 pipelines (`boat-instrument` and `boat-solid` exist), one
320 × 184 texture (≈ 315 kB with mips); a redraw (drawFace + 9 mip levels uploaded) 0.3 ms CPU median, 0.6 ms max, at most 10 a second while the words scroll, none while idle. GPU, ABBA in place (`tools/v2-ab-vhf.mjs`, the draws
switched off and on in one page, 5 rounds × 90 frames, the median of on − off; M5 Pro, headless Chrome, 2026-11-14): the scene pass (where the draws are) +0.0035 ms in the helm view at
2560 × 1600 (9 rounds × 120 frames; +0.0125 in a first 5-round run), −0.0175 ms in the set's close-up at 2560 × 1600 (the set
filling the frame: noise), −0.0025 ms on the phone path (L2, 390 × 844 at 3×; +0.0185 in the first run). The frame totals
moved −0.07 to +0.11 ms between runs, other passes' noise on a shared GPU. All under the 0.05 ms budget.
Stills and the clip: `tools/v2-vhf-shots.mjs`, `tools/v2-vhf-clip.mjs` (renders/v2-vhf-set/). **Not ported:** v1's helmPick
click on the set (it asks for the forecast; v2 has no helm pick yet: O and the Pro panel do it).

## The crew (2026-11-26: render/boat/crew.js, render/boatCrew.js, living/crew.js)

A helmsman and one crew on the player's boat, the kayakers' figure (render/figureRig.js) on their skin pipeline: two indexed draws,
posed in the HULL frame and carried by the hull's matrix (`boat.crewFrame`), so they heel, pitch and heave with her. Every mode the
boat sails (Sail, Cruise, Regatta); the rivals and the lake's boats have none.
- **Lit as she is at night**: the crew's skin draws bind the hull's Shadow record (`crewFrame.lights`) at `@group(2) @binding(5)`
  (`render/kayaks.js` COMMON `aboard`), so her nav lenses (`navLightWgsl`, one function for hull and crew) and her own deck light
  (`BOAT_LIGHT.own`, its share in `nav[3].w`) reach them as they reach her. Every other skin figure binds the kayaks' all-zero
  record (`share.afloat`) and takes none, bit for bit as before. By day both terms are 0.
- **Balance is dynamic** (round 2, 2026-11-27): each chest is an actively balanced pendulum on its hips. Its lean in the world,
  across and fore-and-aft, is a spring-damper (`BAL`: helmsman ω 4.6 rad/s, ζ 0.42; crew ω 3.8, ζ 0.5) toward the share of the heel
  and pitch a sailor takes out (helmsman 78 % / 60 %, seated crew 50 % / 40 %), pushed by what the hips feel: the roll's
  acceleration, a turn's lateral pull (u × yaw rate), the surge. So the chest lags a roll, catches up, overshoots a little and
  settles. The pelvis takes a share of the chest's lean against the boat (helmsman 45 %, seated 15 %: her hips ride the seat) and
  the spine bends over three segments between (render/figureRig.js `pelvisUp`); the head holds the horizon on a faster, better
  damped loop (ω 8, ζ 0.75; `headUp`); a standing helmsman's knees take the heave (ω 7). Idle life: breathing (1.1° at 4.3 s), a
  weight shift every 4.7–5.9 s, a glance at the sails or under the boom. All deterministic (`createBoatCrew({ idle: false })` for
  clean steps in tests).
- **The helmsman** stands behind the wheel, stance wide (±0.22 m), knees flexed, his weight on the low foot (the hips 7 cm to
  leeward at 20° of heel), his hands on the rim where the wheel's turn (4 × the rudder) carries them; a hand that has followed it 30°
  lets go and grips again 18° short (0.32 s, one hand at a time; past 52° the rim slips through the holding hand); his shoulders
  turn with a hand carried past the wheel's top (up to 20°), and a hand carried low draws his chest over (7°). When she rolls
  (≥ 4–18°/s) he firms on the wheel: pulled in 4 cm, lower, elbows out, leaning to it.
- **The crew** sits on the windward seat facing inboard and leans out over the coaming past 12–22° of windward heel (the aft hand on
  its top). She works (round 3): her stations are the rail (the windward seat) and the winch (the aft end of a seat, turned to that
  side's primary winch, `COCKPIT.winch`: the working jib sheet's on the leeward side, as the lines are led). When the player trims
  (the sheets' angle moving over 3°/s for 0.6 s; not in her first 5 s back on the rail, nor heeled past 18° or rolling) she goes to the leeward winch, cranks the handle round the drum's top (≈ 1 turn a
  second) and tails the sheet hand over hand while the trim goes on, rests a hand on it 2.5 s, then back to the rail. In a tack
  (the drawn boom across ± 4°) she slides aft on her own seat to the new leeward winch (the side she was on), tails the new sheet
  1.8 s, then scrambles to the new windward rail; caught at the old leeward winch she lets the old sheet fly first (0.5 s). The
  scramble (2.4 s, Catmull-Rom through its keys: no stop at a key): the trailing hand on a real handhold as she rises (the sprayhood's
  aft frame low on its side, `cockpit.glb dodger_trim`, 1.62 m up, under the boom; from the winch, the seat's edge), the body pitched
  forward low under the boom with the weight leading, forward of the wheel's pedestal first when it starts or ends at a winch, the
  lead hand to the new seat's edge, then the new side's frame as she sits, two long steps and a settling one (each foot lifted in its
  own window, along while it is up, set down in place; never both up, never dragged), and a small bounce on landing.
- **The least turn** (2026-11-28, render/boat/crew.js `TURN`; the old crossings and the authored motion-capture clips went with their flags):
  she turned 612–625° in a tack (the walk aft to her winch faced aft and came round the long way, 303° and 134° of it on the
  spot; off the winch she turned to face her way across, then 189° back round to sit). Coaching for crews on small boats says
  cross facing forward, step sideways, freeze on the new side (less pirouetting). Now her facing goes the short way between
  stations: inboard on her seat, forward at the winch (70°), across facing the bow in side steps (the lead foot on the side she
  goes, the trailing one closing up, never crossing: `LT_GAP` 0.17 m), the last 110° as she backs onto the new seat: 189° a tack,
  191° a gybe, 161° seat to seat, no move over 110°, no turn back over 12°, under 30° on the spot. To the far winch she walks
  across facing her way, side steps aft along the far side facing its coaming and turns as she sits (110°). The rise and the
  sit lean over her feet, the push and the walk along her travel. Her winch arrival keeps its timing (0.95 s after the bow is
  through the wind); the trip to the far winch is 3.3 s (was 3.0). Checked by `tests/crew-turn.test.mjs` (fails on the old
  crossings: 625°, a 303° move, 134° on the spot).
- **The arms move like a person's** (2026-11-27, render/figureRig.js `ARM`; before, the arms bent behind the body, twisted like a
  wrapper and passed through it). The choreography asks for a wrist, an elbow's way in the CHEST's frame (`elbowLocal` [out, up, fwd]: a hint)
  and a palm's way (`palm`: the grip's surface); the rig makes it human. The wrist's target is kept out of the torso's capsule
  (radius 0.11 m about pelvis–neck) and the thighs' (0.075 m, from a quarter down the thigh), its chord from the shoulder too (a hand
  asked across the body goes round the front, over a thigh), and within the shoulder's reach (behind the frontal plane at most 0.45
  level, 0.75 down, 0.1 raised; across the body 0.75 low, 0.97 raised or forward: drawn toward the rest way by bisection). The
  clavicle swings its end up to 5 cm toward a far target. The two-bone chain keeps the elbow's bend in 8–145° (never straight, never
  hyperextended). Then the elbow's place on its circle round the shoulder–wrist line is the least-wrong one: the upper arm's twist
  about itself in a swing-twist split (neutral: hanging, the elbow back; ±95°), the shoulder cone again, the elbow and the forearm
  clear of the body, weighed with the distance from the hinted way (0.5/rad) and from last frame's (0.15/rad, `elbowPrev`: no flip
  between two near-equal ways); the hinted way itself costs nothing when right, else 8 samples and a ternary refinement. The hand:
  the palm turned toward the grip about the forearm within ±110°, 40 % of it on the forearm bone and the rest at the wrist (no one
  joint candy-wraps), then the wrist bent up to 70° so the palm lies on the grip (a hand flat on a winch top). The targets are eased
  in boat/crew.js (`ARMS`: a critically damped spring, ω 32 rad/s the helmsman, 26 the crew; the elbows' ways over 0.12 s), the
  free hands rest on the thighs (along the thigh, 18 cm from the hip), the scramble turns to where it goes first (its facing over u
  0.05–0.6) and lands with a hand on the seat beside the hip. Checked by `tests/crew-arms.test.mjs` through every behaviour: the
  angles read from the posed bones; the test fails on the rig before (9 of 11).
- **The kit** (2026-12-02, fix/crew-cloth; was a coated shell over graphite salopettes, which read as rubber leggings with sun hot
  spots): what a crew wears on a 28 ft sloop on the lake in July at 15-17 kn. **Him:** a long-sleeved UPF sun tee in a muted
  orange-red (#A3412A, sleeves pushed to mid-forearm) worn untucked, black deck shorts (#222428, the tights' colour) with the hem 7 cm above the
  knee and a slight flare over black full-length base-layer tights (#222428, a matte knit, rough 0.85, into the shoe), brown leather
  deck shoes. **Her:** the same tee in mustard (#B38A2A, to the wrist) tucked into loose high-waisted navy sailing trousers (#2E3A55)
  cut just over the ankle, pale canvas deck shoes. Both keep their dark navy caps (#1D2433, now matte cotton) and the buoyancy aid
  in the signal colour (#B8492C, #C99A2C). No pure red or green (port and
  starboard). References (read, not copied): Helly Hansen HP Racing Deck Shorts
  (https://hellyhansen.com.au/products/hp-racing-deck-shorts), Gill Women's UV Tec Long Sleeve Tee
  (https://www.gillmarine.com/products/womens-uv-tec-long-sleeve-tee-navy), Musto Women's Evolution Performance Trousers 2.0
  (https://www.force4.co.uk/item/Musto/Womens-Evolution-Performance-Trousers/29U).
  - **Cut** (`render/kayaks.js` kitMask/kitPuff, `CREW_LOOKS.cut`): each garment's edge is a plane in the figure's T-pose bind frame
    (the shirt's hem, the cuff's |x|, the leg's hem, the knee, the elbow; `INS[5..9].w`; a base layer's hem in `INS[10].w`, its colour in the spare `INS[12]`). The vertex shader pushes the skin out
    along its normal where cloth hangs (`KIT_PUFF`: sleeves 6-14 mm, the shirt 20 mm over the waistband and gone under the vest's
    hem, shorts 12 → 30 mm toward the hem, trousers 11 → 26 mm below the knee) and bridges the seat's cleft and the crotch
    (`KIT_BRIDGE`, its normals turned flat), so the cloth reads as one surface. Rig, IK, poses and motion unchanged.
  - **Materials** (all figures on the skin pipeline, kayakers too: `shadeM(…, fabric, skin)`): cloth rough 0.9, its sun highlight
    × 0.15 and sky mirror × 0.08, a soft pale sheen at the grazing edge, dark cloth lifted to albedo ≥ 0.045, a fine weave mottle
    faded under a pixel; the kit adds folds by the surface-gradient bump (drape down the leg, creases at the knee and elbow, a
    gather at the shirt's hem; a few mm, faded with the pixel footprint), paler worn edges at the hems and cuffs and the hem's
    shadow on the skin. Skin rough 0.55 with wrap light (0.45) and a warm terminator, its highlight × 0.6 and f0 × 0.7. The
    buoyancy aid's nylon rough 0.72-0.82, fabric 0.6 (a little more sheen than the cotton). Caps cotton twill (rough 0.9).
  - Checked at 13:00 from behind, a noon 3/4, 19:36 and 21:36 (no glow, no black at night).
- **The two are a couple** (render/boat/crewCouple.js: one small pure director between the two minds; crewMind.js takes its cues;
  crew.js poses them). What it adds, on top of each one's own attention:
  - **She stays on the high side.** The trip to the leeward winch is for a real jib trim only: the jib sheet alone (never the main's)
    coming in over 3°/s for 0.6 s by the player's hand (`jibHand`: R/F taken over), or more than 10° in one run of the crew's own
    trim, under 12° of heel, no gust within 3 s. At the winch a gust, a roll or 15° of heel sends her back up at once; 12 s there at
    most. Her seat's fore-and-aft rule has a wide band (aft past 130° of apparent wind, back under 90°), holds 20 s and waits out a called manoeuvre.
  - **The call.** The game's own tack or gybe (the assist key, Space, the pilot's turn toward a mark: `call`) is the helm's call: his
    eyes go to her at once (0.6 s), hers to him 0.35 s later, and she gets up 0.3 s after the call, not on a guess from the bow's
    swing; he then looks where he turns (75° to windward) for a tack, at the boom through a gybe. With no call, only a helm past 0.4
    with the bow inside 24° of the apparent wind is a tack coming; his look at her then comes as the bow goes through.
  - **Room.** As she passes within 1.1 m in front of him he comes up off the wheel (6°), his hips 7 cm back, his eyes on her; beside him
    (the walk to her winch), 4 cm to the other side. His small business waits while she moves.
  - **The boom in a gybe.** A boom swinging faster than 1.2 rad/s and within 0.5 s of the centreline (or just past it): both heads go
    down, his knees 8 cm, her chest forward on her seat. Only with the wind abaft 100°: a tack's boom, however fast it flogs, is no duck
    (the first takes ducked both through every tack).
  - **The look.** After she sits down from a tack or a gybe (1.1 s after), after a gust ridden out (the heel 6° over its 5 s mean past
    14°, then 4° back off its peak and within 3° of where it began), after the gennaker is set and after the ball is picked up: they look at each other, the one
    0.8–1.4 s, the other's eyes round 0.4–0.9 s later. On a quiet reach one such look every 40–90 s (the first after 9–16 s). Her
    point at a gust or a boat: he looks at her after it, she at him as her arm comes down. Nothing else: no touch, no wave.
  - **Never twins.** A gust or a boat is seen by one of them first (hers 65 % of the time) and by the other 0.4–0.9 s later; in a
    look round, the two never turn to the same thing within 0.35 s. His look round is his own (the bow 36 %, the jib 30 %, upwind 18 %,
    the main 16 %) and a moving sheet does not hold his eyes as it holds hers.
  - **He lives while the player steers.** His business runs with the helm under 0.45 and moving slower than 0.5/s, through a sea's slams, waiting only
    for a hard roll, a gust on him, a look between the two, her point, and 6 s after her arm goes up at the ball (his hand to his cap a second after her arm read as an echo) (it needed the helm amidships and no firming before: in 6 m/s of wind the slams kept him firm for
    minutes and he never moved): besides the cap, the hand by his thigh, the shift and the wake, a
    hand on his hip with the elbow out for 5–12 s (the leeward one; the steering hand never regrips meanwhile), his weight on one leg
    for 6–11 s (hips 7.5 cm over, the other foot 6 cm ahead), a look up the main's leech, a look over the windward shoulder. His
    windward foot stands 6 cm ahead of the other: never a square stance.
  - **The gennaker by hand** (`WATCH` 'haul'). When the crew's hoist is 3.2 s away (`hoist.inS`, from sim/gennakerCrew.js's
    own clock; the hoist's timing is untouched) she walks to the forward end of the footwell, to starboard, facing the bow, and hauls
    the halyard hand over hand at the cabin top's halyard winch (cockpit.json `winch_halyard_S`, under the sprayhood's aft edge) at
    1.1 pulls a second for each hand while the hoist runs (each pull ends by her ribs, the elbow driven back), her back rocking 14° and her
    shoulders turning 16° with each hand, her hips 3.5 cm down and 5 cm back as her weight comes on the rope, the outboard foot 14 cm
    back (review round: 3 short pulls a second with square shoulders read as two people standing with their elbows out); he glances up at it; then her seat, then the look. The same
    for the douse. If the player heads up before the hoist she stands by, then goes back to her seat.
  - **Coming up to a ball** (MOOR, `WATCH` 'look'). She no longer sits on the engine seat with her back to it: she stands forward in
    the footwell on her own side facing the bow, the outboard foot 14 cm back, the outboard hand down by her hip in quiet water and on the sprayhood's
    frame, 8 cm under her shoulder, when the boat throws her (held on the frame all the way in, the arm stood out from her side for 45 s: a wave, from astern), the other on the cabin top's edge, her weight going from foot
    to foot, her head on the ball, her chest forward over the cabin top as the ball comes inside 14 m (9° at 5 m), up again as it is made; the arm on the ball's side points at it (inside 18 m all the way; farther, 2.6 s every 6–9 s; never at a ball
    abaft her, never more than 60° off the bow: her head and chest turn the rest, so her two arms never stand out level), and goes straight up for 1.6 s when the pennant is aboard. He looks at the ball, and at her every 6–10 s. Then the
    look, then her engine seat. ANCHOR has no such lookout yet (the drop spot is not told to the figures).
  - **A second settle.** 0.6–1.2 s after she sits a smaller one follows the landing's bounce (the chest sways, the hips lift 2 cm). In a
    long sit she changes her seat now and then (`lean`: up out of the hike a moment; flat, forward toward her knees).
  - **Not done, with the reason:** he does not handle the main sheet in a gybe (this boat's traveller is on the cabin top, out of the
    helm's reach); he does not sit to windward (his 80 kg would move 0.9 m: a physics change); after the hoist she does not go to the
    leeward winch for the gennaker's sheet; no hand on a shoulder, no bottle, no boat hook on the bow. The roll's copy of her place
    (sim/crewWeight.js) is unchanged: it has no winch trip, no halyard and no lookout, so for those seconds she is drawn up to 1 m
    inboard of where the roll counts her.
  - **Checks:** `tests/crew-couple.test.mjs` (a 2-minute reach with a wandering helm: 0 crossings; a gust: she stays, and leaves the
    winch within 2.2 s; the call's order; his room and no touch; the look within 3 s of her landing; 5 minutes of gusts and boats
    with no twin look; his business and his steering hand; the gybe's duck; the hoist by hand and the stand-down; the lookout, the
    point within 20° of the ball, the arm up; read from astern: no duck in a tack with a flogging boom, the point inside 62° of the bow, the
    frame hand under her shoulder, none of his business in the 5 s after the ball is made; the same from the same inputs); `tests/pages/crewCouple.page.mjs` on the live page (both aboard, no job told while she simply
    sails, M: her lookout and his eyes on the ball, then her engine seat).
- **Hold on:** past 30° of heel, or a roll faster than 30°/s past 12° (a strike), both grip with effort: the crew's hands on the
  coaming top drawn in, elbows bent and out, her hips pulled toward it and the chest hunched to the grip, harder as she rolls; both
  take less of the heel out (they ride the boat's frame), then let go over 1.4 s once she is up.
- **Clocks:** the people move on the living clock (the kayakers' rule: real time live, not Sail's 2 ×); what they answer (the boom,
  the heel, the wheel) is the boat's. The first 1.5 s puts them straight on the right side (a start, a capture).
- **Hidden** in the Helm view (its blend past half), from an eye within 10 m of the hull (nearer than the Boat view's closest zoom, 1.5
  hull lengths: no faces up close), and past 160 m (lite: 90 m). Policy:
  `src/core/features.js crew` (full at L0–L1, the core LOD only at L2–L3, none on a phone; `?crew=0|1|lite`).
- **Cost** (M5 Pro, headless, the Boat view at 13:00): +40,238 triangles and +2 draws at full detail; GPU within the run-to-run noise
  (ABBA ×2 under a load average of 7–9); CPU ≈ 16 µs a frame (the balance, the choreography and two rig poses, node) before the
  human arms, ≈ 50 µs after (two poses 17 → 45 µs: the elbow's search when a hint is not right; node, M5 Pro).
- **Checks:** `tests/boat-crew.test.mjs` (a roll step: the chest lags, overshoots ≤ 15 % of the roll and settles; the seated crew
  compensates 35–65 % of the heel, the helmsman 65–92 %; the side after a tack and a gybe, no joint through the boom, wheel, coaming, sole or hull,
  the two apart, feet stepped, hands on the turning rim, the hold, the hike, hidden in the Helm view, deterministic);
  `tests/crew-arms.test.mjs` (every behaviour at 60 Hz: elbow bend 7–148°, upper-arm twist ≤ 107°, the shoulder's reach, hands and
  elbows out of the torso and the thighs, the palm's turn split, no elbow flip or jump over 0.35 m between frames; a palm asked for
  turns the hand with the forearm's share; a hand asked for inside the body lands a human place).

## The close chase camera's detail (2026-11-27: render/kayaks.js, render/boatCrew.js, render/boatModels.js, boat/models.js)

The default Boat view sits about 1.15 hull lengths astern, 2.7 m up: her transom about 335 px wide at 1280 × 720, a pixel about
6 mm on her stern. An audit from there (noon in a level-3 wind, 19:00, a beam reach heeled, the marina slip; 1920 × 1080 crops of
the transom, cockpit, rig, sails and crew) ranked the faults a picky player sees first; the top four are fixed here, the rest left as
they were (the sail cloth, the stainless rails, the wake's meeting with the hull and the teak sole all held up at this distance).
1. **The crew read as bare-armed figurines.** The kayakers' figure wears a tee and shorts; from 10 m two sailors in a vest with bare
   arms and legs looked like toys. `KIT.sailing` (`render/kayaks.js`; an instance asks for it in the hull colour's spare alpha,
   `INS[4].w`, so kayakers draw bit for bit as before) paints a long-sleeved shell over the arm bones and salopettes over the leg
   bones by the vertex's slot weights (`KIT_SLOTS`: the clavicles, upper and lower arms; the thighs and calves; the hands, face and
   neck stay skin). No rig, IK or animation file changed. (Replaced on 2026-12-02 by summer clothes: § The crew, The kit.)
2. **The transom's name vanished in her own shadow.** Pure-metal gold (metal 0.9) mirrored the horizon sky and read as a dull olive on
   the navy; its navy drop shadow did nothing on a navy hull. `NAME_LOOK` (`boat/models.js`): a warm gold leaf at half metal (the
   diffuse term carries the colour in shade, rough 0.28) over a cream drop shadow, the sign painter's transom lettering.
3. **The stern bolster read as a braided rope.** The pushpit's full-beam canvas bolster (`cushions`, the weave colour and normal maps,
   160 repeats along it) kept its tile pattern through every mip, since a repeat (16 mm) is wider than a pixel; from the chase camera
   it was a diagonal braid, at the golden hour a zebra bar across the helmsman. `texFar` (`render/boatModels.js`, `TEX_FADE_UV`
   0.03–0.12 tiles a pixel) fades every GLB texture to its tile mean (the 1 × 1 mip) and its normal map to flat by the pixel's UV
   footprint; the helm view keeps the weave. The same for two procedural grains: the stainless tea stain (4 mm spots on a 14 mm
   lattice) fades to its mean past `STAIN_FADE_M` 1.2–3.5 mm a pixel, the teak grain (6 mm and 22 mm lines across the plank) past a
   third of a plank a pixel.
4. **The gloss topsides reflected a flat horizon.** The reflection vector's `max(R.y, 0.02)` clamp had the navy hull mirror the
   horizon sky everywhere; from astern a gloss hull mirrors the water below the horizon. The knockdown's lake term (`lakeR`, `lakeC`:
   the sky at the water's Fresnel over the deep's light) now runs on the livery's topsides upright too (`Surf.lake`); the knockdown's
   roughness and coat changes stay gated by `M.q.x`.
- **Not changed, with the reason:** the swim ladder stands in the walk-through transom from the platform to the sole (y 0.30–1.12,
  never in the water: a stowed ladder, as hardware.glb models it); a first pass hid it under way and was reverted. The crew's kit
  colours stay the owner's (the orange-red and mustard shells; the PFD a shade apart).
- **Cost** (M5 Pro, headless, the Boat view at 13:00, 60 frames, ABBA against main under a load average of 7–8): the same 106 calls
  and 1.67 M triangles (no new geometry); GPU median 9.6 / 9.8 ms against 9.6 / 13.1 ms, the scene pass 3.3 ms on both. Phones: no
  crew (the feature row), the texture fade is three mixes a textured pixel.
- **Checks:** `tests/boat-close-detail.test.mjs` (the kit's slot table and weights: sleeves, trousers, a bare hand, head and chest;
  the lettering's gold at half metal over a light outline; the stain fade's window under one cycle). Goldens that show the boat
  from the Boat view change (the kit, the name, the bolster) and are listed, not blessed, in the round's log.

## The buoyancy aid hugs the body (2026-11-28: tools/v2-kayak-pfd.mjs, v2/assets/kayak/kayak.kyb.gz)

Every person on the water near the camera wears the kayakers' figure and its vest: the sloop's crew, the kayakers, the
paddleboarders and the skippers drawn as the figure (the far paddleboarders' code torso, `render/supMesh.js`, is a few pixels and
was left). The bake (v1's `figure.js` buildPfd) stood the vest 5–8 cm off the chest and back: each ring took the widest body point
in a wide angular window, was low-passed and lifted until nothing poked out, and was held up between rings by the raw maximum. Above
the chest, where the body falls back to the collarbones, the rings kept the chest's radius up to the collar, a shelf 9–13 cm in
front of the throat; the shoulder straps arced over the shoulder in a hoop.
- **The refit** (`node tools/v2-kayak-pfd.mjs [--check]`, in place in the asset; same vertex count and format, the size within 1 %):
  each panel vertex moves along its own ray from the torso's axis (its angle kept, so the zip, the quilting and the hem stay) to
  the body's convex outline in its horizontal slice (a panel bridges the hollows: between the breasts, over the sternum), eased
  over 1 cm vertically, plus a thin even foam (`FOAM`: 1.3 cm front and back, 0.8 cm at the sides). The shoulder straps lie on the
  shoulders as flat bands (0.35 as thick, 1.6 as wide as the tube), the side webbing across the gap on the panels' rays. Each vertex
  takes the bones and weights of the skin under it (no neck or head share: the head's look does not drag the vest), so it rides the
  shoulder blades and the chest. Then, through the kayakers' strokes and the crew's behaviours (tack, gybe, hike, the 55° hold,
  the winch, the wheel, the authored crossings), any vertex that comes within 4 mm of the skin is pushed out by the shortfall,
  spread over 4 cm, at most 2.5 cm.
- **Checks:** `tests/pfd-fit.test.mjs` (at the bind the panels' median 1.2 cm over the skin, the front's top band and the straps
  within 2.5 cm; through every stroke no vertex over 7 mm into the skin). `--check` prints the heights over the skin through 492
  poses a figure: before min −1.7 cm, median 5.8 cm; after min −0.6 cm (one edge vertex at the helmsman's armhole in a tack),
  median 1.2 cm.
- **Left:** the back's armhole edge stands up to 3 cm off the shoulder blade where the crew's poses pushed it; the crew's vest is a
  shade apart from their shell, so slim it reads mostly by its zip, quilting and straps.

## The helm seen, and the lights at night (2026-11-26: boat/models.js, sim/wake.js, sim/night.js, render/night.js)

- **The wheel's turn:** the king spoke's whipping (`WHEEL_MARK`: matte tan leather #8E6A44 over 12° of the black leather rim's top
  (8 cm), a 20.5 mm tube just proud of the 18 mm leather; 176 triangles in the wheel's own range) turns with the wheel (4 × the
  rudder): a Turk's-head tone in the Helm view, not a cream glare; from the Boat view the helmsman's hands carry the turn (§ The crew).
- **The rudder:** M3's foil under the hull at `HULL.rudderZ`, turned about its stock (it was already drawn); a spade rudder 0.8 m
  forward of the transom, so from astern and above the hull hides it and from the quarter it shows through the water. No stock
  shows above the water on this hull (it rises inside her), so none is drawn.
- **The helm on the wake:** `WAKE.helmM` (1.2 m × sin(rudder) × the stamp's speed share) moves the transom's point now across the track
  toward the rudder's trailing edge (+ rudder: to port), so the strip's first metre bends with the helm (25°: ≈ 0.5 m); the older
  points never move and the Kelvin impulses are unchanged (point 0 carries none). `tests/wake-helm.test.mjs`.
- **The nav lights:** COLREGs' sectors as before (each sidelight 112.5° from dead ahead, the sternlight the 135° astern, a 2° fade)
  and on from sunset (`navLevel`); a fifth slot, the masthead (steaming) light on the mast's forward face 5.4 m above the step,
  white over the forward 225°, lit only while the engine drives her (`navMode`: on, in gear, turning; rule 25(e)); at anchor the
  all-round white alone. The halo (mode 1) keeps its hot core (smaller: r² × 400) and adds the lens' own colour in a soft ring
  (`NAV_HALO`: 0.09 HDR at full on, the hue squared, r² × 2.5) at a level the tone curve keeps: the red read pink and the green
  mint, both now read red and green. The glass boat's lights, the race marks and the riding lights share the halo. The lights'
  streaks on the water are the glows' own (`GLOW_STREAK.navGain`). `tests/nav-lights-sectors.test.mjs`.

## Parity with v1: the helm view's look, the game speed, the wind and the sea (2026-11-13)
The owner, playing local v2 beside v1: "In helm view, unlike v1, I can no longer use mouse to update view" and "under the
same wind, I feel the speed is slower and the tide is not big enough as v1" (the tide: the waves).

**The helm view's look** (`ui/touch.js`, `sim/controls.js` `routeLook`, `sim/boat.js` `camera()`, `ui/m4.js`): v2 sent every
drag to the follow camera, in both views, so the helm camera (v1's `src/sim/boat/helmCamera.js`, already shared) never got a
look. Now v1's deck (`src/deck/index.js`) exactly: a press is a click until it travels 5 px (v1's `Press`), then a drag that
carries its travel so far; any mouse button drags (no context menu); 0.005 rad/px round, 0.004 up; the follow camera takes the
look only in the follow view, the helm camera only in the helm view (also while the move to it runs); a held drag reaches the
camera as [0, 0], so the helm camera's spring back (3 s, then 1.2 s back to the bow; a look past 12° up stays) waits while a
hand is on it; v1's limits (±120°, −40° … +70°); the wheel zooms by v1's exp(deltaY × 0.001) (the follow camera's distance,
the helm view's lens 30–70°; it was v2's own clamped 0.0015); two fingers look and pinch (v1's `TwoFinger`,
`src/ui/touchLook.js`). The cockpit's controls are DOM above the canvas, so a press on the wheel or a winch never reaches the
look (v1's hit-testing). One finger on the water is v1's since #2 (§ The phone's controls: the tiller and the rope; it no
longer looks). Not ported: v1's 3D picking of the world boat's parts in the helm view (`helmPick`: the winches, the sheet's tail, the
wheel) and the click on the water that sets a course. Tests: `tests/helm-look.test.mjs`, `tests/pages/helmLook.page.mjs`.

**Why the boat felt slow:**
1. **The game speed.** v1's Sail runs its sim, the wind, the water and the scene clock at 2 × real time (`DEFAULT_SPEED`,
   `controllers/sail.js timeScale`; "no fast-forward in Day Sail"); v2 ran them at 1 ×, so the boat crossed the water and the
   waves moved at half v1's rate. Now `engine/flags.js GAME_SPEED` (`?speed=`, 2 by default): the live clock and the film
   clock advance dt × speed; the hands keep the frame's real dt (`B.step(simDt, hands, handDt)`, as v1); the level change blows
   in over `LEVEL_BLOW.overS` × speed of sim time; the stall cap scales with it. Captures step the clock themselves.
2. **The wind.** v2's WindField had the day and the level only; v1's Sail passes the first gust line ahead of the start, the
   readable shifts and the gust cells (`src/sail/options.js`). `sim/wind.js sailWindOptions` mirrors it (held to v1's own
   function by `tests/sea-parity.test.mjs`): the true wind at the boat rose from 4.8–20.5 kn to v1's 4.8–28.9 kn.

**Why the sea read small:** v2's one sim was a 20 km fetch's sea scaled to the bare fetch law and spread over the whole lake;
at the start, in Emerald Bay, it drew long, low swell (λ 8–23 m, steepness 0.023–0.052) where v1 draws its bay sim's short,
steep chop (λ 3.5–10 m, steepness 0.034–0.084) at 2.5 × the law. Now `sim/spectrum.js` ports v1's sea term for term:
v1's two FFT sims (the lake: a 25 km fetch, Hs gain 1.3 × the law at 25 km; the bay: 6 km, its own seed, 1.3 × the law at 6 km),
SEA_FEEL (× 1.3 lake, × 2.5 bay), the per-point mix by the fetch (m, beta, sB, the 600 m tile × m³, the 85 m × m^1.6, the 12 m
× the chop term, the open lake's swell through the mouth on a rough day), summed into one h0 table (two independent Gaussian
fields add, so the sum of the two tables is the two sims' sum in distribution) and weighted at the boat's point
(`seaWeights`, `seaTables`, `composeSea`). The wind it reads is v1's (`windField.base.speedMs`, its listener on the boat on a
live page, as `controllers/sail.js`); the fetch is traced upwind on v2's heights (`fetchAt`: within 1 % of v1's shore-map fetch
at the start, the bay, the mouth and the open lake; the shore bisected to 1 cm so it is continuous in the point, traced every 30th frame on a fixed cadence). The tables rebuild when the wind moves 0.5 m/s or 0.6°; between, the Hs law
and the fetch's weights re-compose (≈ 3 ms). The boat feels v1's sea through v1's filters: the float's Smith depth and the hull's
filter (`sim/surface.js weightsFor`, v1's per-tile k and fades, the bay's share per tile; v1 never reads the bay's 12 m tile on the
CPU); `waterFor.waveAt` is v1's unit normal. Not ported: the per-pixel mix (v2's whole lake carries the boat's sea; v1's open lake
past the mouth builds bigger in the distance), the depth damping (v1's long tile dies under 14 m, its chop under 2 m), BAY_SLOPE
(v1 draws the bay's slopes × 2: a shading term), v1's orbital current on the hull (`orbitAt`), the readback's carry-forward,
v1's short-wave fades 0.012 / 0.015 (v2 keeps 0.025 / 0.05: the M5c flicker ruling). (The day clock runs since 2026-11-13: § The
day clock and the keys panel.)

**The numbers** (`tools/v2-sea-compare.mjs`, headless, v1's Sail start, seed 1, the 20 s settle, the film contract's helm on
the start heading; sail: 60 s of sim, means over 10–60 s, σ over the 60 s; sea: the boat held at the start, the drawn surface
40 s at the start point, Welch peak period; v1 / v2 before / v2 after):

| hour L | SOG kn | heel ° | TWS kn | pitch σ ° | heave σ cm | Hs m | λp m | Hs/λp |
|---|---|---|---|---|---|---|---|---|
| 13 L1 | 1.13 / 1.30 / 1.10 | 0.1 / 0.4 / 0.1 | 4.81 / 4.83 / 4.81 | 0.16 / 1.13 / 0.27 | 0.4 / 4.1 / 0.5 | 0.125 / 0.216 / 0.137 | 3.5 / 8.5 / 3.9 | .036 / .026 / .035 |
| 13 L2 | 5.93 / 4.54 / 5.82 | 14.6 / 8.4 / 14.6 | 10.05 / 8.51 / 10.11 | 0.36 / 1.63 / 0.61 | 1.1 / 7.6 / 2.0 | 0.195 / 0.394 / 0.225 | 5.7 / 12.5 / 5.2 | .034 / .031 / .043 |
| 13 L3 | 6.50 / 5.78 / 6.47 | 16.6 / 11.9 / 17.0 | 14.87 / 11.78 / 14.97 | 0.88 / 2.72 / 1.08 | 2.5 / 13.3 / 4.3 | 0.433 / 0.658 / 0.446 | 8.9 / 16.9 / 4.4 | .049 / .039 / .102 |
| 13 L4 | 6.29 / 5.99 / 6.36 | 21.3 / 17.3 / 21.6 | 21.24 / 15.29 / 21.33 | 1.44 / 3.03 / 1.75 | 4.4 / 17.8 / 6.4 | 0.654 / 1.094 / 0.492 | 10.2 / 23.1 / 12.2 | .064 / .047 / .041 |
| 16 L1 | 2.40 / 3.27 / 2.44 | 2.2 / 3.2 / 2.3 | 5.54 / 4.80 / 5.52 | 0.24 / 0.74 / 0.40 | 1.0 / 3.1 / 1.3 | 0.186 / 0.205 / 0.199 | 4.4 / 9.1 / 4.8 | .042 / .023 / .041 |
| 16 L2 | 5.80 / 4.68 / 5.92 | 10.3 / 8.4 / 10.6 | 9.57 / 7.31 / 9.60 | 0.44 / 1.59 / 0.84 | 1.3 / 6.7 / 3.2 | 0.358 / 0.352 / 0.384 | 6.1 / 12.1 / 7.5 | .059 / .029 / .052 |
| 16 L3 | 6.44 / 6.17 / 6.54 | 19.2 / 17.9 / 19.7 | 16.22 / 12.78 / 16.26 | 1.01 / 2.66 / 1.26 | 3.1 / 13.6 / 5.0 | 0.436 / 0.553 / 0.493 | 9.1 / 16.7 / 9.6 | .048 / .033 / .052 |
| 16 L4 | 6.29 / 6.01 / 6.51 | 24.9 / 20.7 / 25.0 | 28.86 / 20.51 / 28.92 | 1.61 / 2.99 / 1.82 | 5.6 / 18.4 / 8.7 | 0.856 / 1.013 / 0.794 | 10.2 / 19.6 / 11.4 | .084 / .052 / .069 |

Tolerance met: TWS within 0.1 kn; SOG within 0.25 kn (≤ 3.5 %; 0.1 kn at six of eight); heel within 0.5°. The sea's single-point
40 s estimates carry ± 15 % sampling noise: Hs within 15 % at seven of eight (L4 13:00 −25 %), λp v1's short bay sea at seven
of eight (13 L3's peak landed on a neighbouring bin). Left: the hull's pitch and heave are 1.2–2 × v1's (v1's were 0.3–0.5 × in
the before's long swell: v2's was 2–10 ×); the float's inputs match, so the rest is v1's depth damping, its readback carried
forward and its orbital current, not ported. In node, `tests/sea-parity.test.mjs` sails v2's boat against v1's own hull frame
and film step on the same wind and sea for 40 s: SOG, heel, heading, the true wind, pitch and heave agree to ≤ 0.05 kn / 0.2°.
Captures: `renders/parity/stack/stack-v1-over-v2-L2.jpg`, `-L4.jpg` (v1 over v2, the follow camera at 13:00),
`stack-v1-before-after-L*.jpg`, `renders/parity/helm-film.mp4` (10 s, 960 × 540, the helm view dragged round).

## The boat's motion and the sea across the lake (#21, #25, 2026-11-14: sim/surface.js, sim/seaField.js, sim/boat.js, sim/spectrum.js, render/water.js)
(This replaces the "Not ported" list of § Parity with v1 above: the depth damping, the carry-forward, the orbital current and the
per-pixel mix are in; BAY_SLOPE and v1's short-wave fades are still not.)

**v1's recipe, as found** (src/sim/waters/ultra/surface.js, src/water.js `ultraSurface`/`orbitAt`/`ultraDamp`/`mulOf`,
src/waters/ultra/gpuBridge.js, src/sim/boat/ride.js):
1. **The shallow-water calming** (`cascadeDamp`, the shader's `ultraDamp`): the 600 m tile × smoothstep(2, 14, depth), the 85, 12
   and 2.1 m tiles × smoothstep(−0.4, 2, depth), on the drawn surface and on the CPU surface the hull reads; the folds' foam fades
   with them (`mix(1, J, damp)`).
2. **The readback carried forward**: the CPU keeps the last two reads; `heightAt(x, z, t)` moves the newest along their trend to
   the float's time, at most 0.1 s (none when both reads share a time: a capture's settle).
3. **The wave push on the hull**: `orbitAt` = the time derivative of the choppy displacement between the two reads, at the hull's
   weights (filter half the hull, Smith at the canoe body's draft) → `ride.currentAt` → the physics' `env.currentAt`.
4. Two more found on the way: **v1's GPU read-back carries the 600 m tile and the two 85 m tiles only** (`pushWindow` layers 0, 1,
   4), so v1's hull never feels a 12 m tile; and **v1's sea runs downwind** (the bridge aims the spectrum at the travel + 180°, its
   fix of 2026-10-30): v2's ran into the wind (tools/v2-sea-dir.mjs at level 4 on the open lake: v1 to 0°, v2 before to 214°, v2
   after to 14°, under a 26° travel).

**v2 now:** `sim/surface.js` keeps two reads (two 1.18 MB buffers made once, swapped on adopt) and gives `heightAt(x, z, { t })`
(the carry-forward), `velocityAt` (the orbital velocity) and `setGains` (the drawn surface's per-point gains, below); the hull's
view drops the 12 m tile (`HULL_TILE12 = 0`; the drawn surface keeps it). `sim/boat.js waterFor(heightAt, { velocityAt, now })`:
`now` is the page's scene clock (the one the reads are stamped with; the boat's own clock runs a capture's settle ahead of it),
`orbitAt` feeds the ride's `currentAt`. `sim/spectrum.js spectrumFor` aims the spectrum at the travel + π.

**The sea across the lake** (`sim/seaField.js`): a 128² r16float fetch map over a 40 km square (312 m cells), traced upwind on a 512²
land mask from the terrain's CPU twin (13–20 ms in node; a live page spreads it over about 60 frames at `SEA_BUDGET` 8192 units a
frame; a capture traces it in the frame), rebuilt when the wind's direction moves 2° (v1's `setFetch`) and once the terrain's full
grids are in; plus a 64-byte uniform each frame. The water's vertex shader reads the depth (`terrainHeight`, which the lite water
already read) and the map, and makes each cascade's gain: v1's per-point weights at the point (`pointWeights`, v1's `mulOf` + `bayCpu`)
against v1's at the boat with the map's fetch there, energy-matched per tile (the tile carries both sims: the lake's and the bay's
energies from the tables, `tileEnergies`), capped at 20, × the depth's calm; the slopes take the same gains in the fragment (a
varying). At the boat the gain is exactly 1, so the near water keeps the size the owner tuned; the CPU surface applies the same
gains (`gainsAt`), so the hull floats on what is drawn. No allocation a frame, no new pipeline (two bindings in the draw group
at load, `SEA_BINDING` 10 and 11). Seen from the Sail start (level 4, noon) the open lake's long tile is 4–7 × the bay's and its
85 and 12 m tiles 0.7–1.1 ×: v1's mix makes the open lake bigger in the long swell, not in the chop, so at noon the far water's
shading barely moves; the shallows calm visibly. The map's 312 m cells are coarse for Emerald Bay (1 km wide): its fetch there
is a blend; the reference at the boat hides that near her. `seaField.off` (and `tools/v2-ab-sea.mjs`) is the A/B switch.

**The numbers** (`tools/v2-motion-compare.mjs`, headless, seed 1, 13:00, v1's film contract on the start heading, 60 s after a 5 s
lead-in, the float's pitch, heave and wave roll every 1/30 s; RMS / peak, ratio to v1 in brackets; the open lake: start 3000, −3500,
290°; the shallow approach: 1235, −1015, 135°, over the Emerald Bay shelf from 16 to 5 m):

| case | lvl | quantity | v1 RMS / peak | v2-before RMS / peak (ratio) | v2-after RMS / peak (ratio) |
|---|---|---|---|---|---|
| open | L2 | pitch ° | 0.80 / 2.55 | 0.83 / 2.24 (1.04 / 0.88) | 0.90 / 3.15 (1.12 / 1.23) |
| open | L2 | heave cm | 3.39 / 9.36 | 3.71 / 10.78 (1.09 / 1.15) | 3.43 / 11.13 (1.01 / 1.19) |
| open | L2 | roll ° | 1.10 / 2.66 | 1.10 / 3.31 (1.01 / 1.24) | 1.15 / 3.04 (1.04 / 1.14) |
| open | L4 | pitch ° | 2.23 / 7.49 | 2.11 / 6.48 (0.94 / 0.87) | 2.04 / 5.71 (0.91 / 0.76) |
| open | L4 | heave cm | 12.51 / 45.66 | 11.33 / 31.83 (0.91 / 0.70) | 11.44 / 31.36 (0.92 / 0.69) |
| open | L4 | roll ° | 2.45 / 7.80 | 3.42 / 10.00 (1.40 / 1.28) | 2.91 / 7.77 (1.19 / 1.00) |
| shallow | L2 | pitch ° | 0.41 / 1.39 | 0.39 / 1.48 (0.96 / 1.07) | 0.48 / 1.40 (1.18 / 1.01) |
| shallow | L2 | heave cm | 1.45 / 4.60 | 1.58 / 5.29 (1.09 / 1.15) | 1.72 / 5.87 (1.19 / 1.28) |
| shallow | L2 | roll ° | 0.42 / 1.43 | 0.47 / 1.25 (1.14 / 0.87) | 0.42 / 1.17 (1.00 / 0.82) |
| shallow | L4 | pitch ° | 1.06 / 3.01 | 1.07 / 4.00 (1.01 / 1.33) | 1.29 / 4.51 (1.22 / 1.50) |
| shallow | L4 | heave cm | 4.63 / 14.97 | 5.13 / 14.54 (1.11 / 0.97) | 5.91 / 17.73 (1.27 / 1.18) |
| shallow | L4 | roll ° | 1.21 / 3.87 | 1.35 / 3.83 (1.12 / 0.99) | 1.14 / 3.51 (0.94 / 0.91) |

**v1's own reference was wrong before.** v1's CPU windows follow the camera (the 85 m tiles' 64 m square) and its film contract
never moves the camera, so in `tools/v2-sea-compare.mjs` the boat sailed out of the window within seconds (56–70 % of the samples)
and v1's float felt the 600 m tile alone: the "1.2–2 ×" of § Parity was mostly that. The harness now puts v1's camera on the boat
(v1's live follow camera keeps her 18–25 m from the window's centre, inside it). With it, v2 before was already within ±15 % of v1
in 9 of 12 RMS cells; the outliers were the level-4 roll on the open lake (1.40 ×, the upwind sea) and two heaves. After: RMS within
±15 % in 9 of 12 cells; the open lake's level-4 roll 1.40 → 1.19 ×; the shallow approach reads 1.18–1.27 × in pitch and heave at
both levels (the downwind sea now meets the boat on her bow there, as v1's does). A 60 s single-seed record carries about ±15 %
sampling noise (§ Parity), so these cells are at the noise floor; the node test is the lock.

**The lock** (`tests/boat-motion.test.mjs`): v1's hull frame on v1's read-back surface and v2's boat on v2's, fed the same
synthetic sea as the GPU would (a read every 1/30 s, a frame late, choppy trains in the 600 and 85 m tiles, a frozen chop in the
12 m tile only v2's window carries) over a shelf from 22 to 3 m and in deep water: pitch, heave and roll RMS over 60 s agree to
1.000; the band is ±15 %. Without the recipe v2's shallow-water heave reads 1.18 × (the test fails); with the 12 m tile felt, the
roll reads 1.22 ×. `tests/sea-field.test.mjs`: the map against the exact trace, the weights against `seaWeights`, the gains, the
damping, a live page's spread build byte for byte. `tests/spectrum.test.mjs`: the energy sits against the travel.

**GPU cost** (`tools/v2-ab-sea.mjs`, in-page A B B A, 6 rounds × 90 frames, GPU timestamps, the median of the rounds' on − off):

| pose | frame off → on, ms | scene pass Δ | water-sim Δ | frame Δ |
|---|---|---|---|---|
| Mac, the Sail start's follow camera, 2560 × 1600 (L0, the full water) | 9.724 → 9.741 | −0.021 | −0.002 | −0.008 |
| Mac, cam B (the far shore), 2560 × 1600 | 6.079 → 6.035 | +0.005 | −0.001 | −0.044 |
| phone L2 (the lite water, the coarse grid), 569 × 1231 | 3.556 → 3.174 | −0.168 | −0.044 | −0.511 |
| phone L3, 456 × 987 | 2.769 → 2.586 | −0.055 | −0.036 | −0.266 |

No cost resolves: the Mac's deltas sit inside ±0.03 ms (budget 0.2 ms); the phone path's frames swing 1.8–4.3 ms round to round
(its split sim step), so its negative medians are noise, under the 0.3 ms budget either way. The added work is one `terrainHeight`
a vertex on the full water (the lite water read it already), one map sample and about 30 ALU a vertex, a vec4 + vec2 varying, four
multiplies a cascade a pixel; on the CPU, the 64-byte uniform and `gainsAt` in the float's patches.

**The look** (`renders/v2-motion-waves/`, the owner sees them before any merge): `follow-L3|L4-*.png` (the follow camera at noon),
`far-L3|L4-*.png` (cam E: out of the mouth to the open lake), `bay-L3|L4-*.png` (cam A: the sheltered bay), each `-v1`, `-v2-before`,
`-v2-after`; `contact-sheet.jpg` (rows in that order; columns v1 | before | after); `motion-*.mp4` (10 s, v1 | v2 before | v2
after, the same follow camera). No wind level 5 exists (levels 1–4, `src/sim/wind.js WIND_LEVELS`): the frames use 3 and 4.


## The engine and the ground tackle (#8, #14, 2026-11-14: sim/seamanship.js, ui/seamanship.js, audio/engine.js, render/exhaust.js)

v1's auxiliary and v1's anchor, mooring and dock, as v1's Sail wires them (`src/sail/seamanship.js`), on v2's sim. The physics was
already shared (`src/sim/boat/engine.js` inside BoatPhysics); what v2 lacked was v1's wiring, the parts you see and the sound.
- **The pure half** (`v2/sim/seamanship.js`): v1's createSeamanship line for line where it touches no three or DOM. `B.step`
  calls its `pre(dt)` before the hands (the engine's lever into `ctl.throttle`, the crew's furl while held, the arrival, the stop at
  N by state, the engine's first words, the nudge, the sunrise) and its `post(dt)` after the ride (the exhaust's clots, the anchor's
  drop on its socket, the rode's points, the chain's speed). The actions are v1's: `engine`, `lever`, `step(±1)`, `neutral`,
  `anchor` (drop under 1 kn in 3–20 m, else the skipper says why; J again weighs), `lines` (a mooring ball, else tie up alongside a
  pier within 1 m when stopped; again lets go), `sails`, `sunrise`. The tackle is v1's `createTackle` on the boat's env through v1's
  `tackleEnv` (the bottom's hooks while free). On the anchor or the lines the helm goes amidships and she swings (controllers/sail.js:
  `v2/sim/boat.js hands()`). The piers v1 collides with and ties up to are v1's own `piersFrom` on v1's layouts, baked once
  (`tools/v2-tackle-bake.mjs` → `v2/assets/towns/piers.json`, 3,552 rectangles, 173 kB, its own chunk after the first frame; the test
  demands the bake's bytes). v1 has no mooring balls; v2 has the Boat Camp's 22 and the moored fleet's empty buoys (each
  source lays its own live ball objects in the world's ball registry, `sim/ballRegistry.js` `lay`, a grid by place and the only index
  of balls: the crew, the traffic and Tessie read balls there; `mooredBodies.near` answers hulls only; the tackle picks one up within 6 m
  of the bow under 0.8 m/s), and boats at anchor in the bay's anchorages on desktop and tablet (`sim/anchoredBoats.js`). The hulls the
  crew keeps clear of are read live (`sim/moorings.js worldHulls`: each body set's `near(x, z, r, out)`, the moored fleet's and the
  boats at anchor where they lie, on a ball and in a slip too); the crew's pier look is the tackle's `piersNear` (its boxes first).
  "Alongside" is one rule, `sim/moorings.js alongside` (the tackle's pier gap under 15 m): the show's docking and the control hints.
- **The crew on a press (ANCHOR and MOOR, `sim/seaCrew.js`):** both are always pressable at any speed; the press loads the crew's module
  (`loadCrewModule`, a dynamic import: nothing of it loads or runs while she simply sails; its tick returns at once unless the crew is
  bringing her in, then it looks round 4 times a second). MOOR: the free balls in sight round the bow (the registry's cells near her;
  a ball behind a hull or the land is not in sight): one within 60 m, or a pier within 25 m, the crew drops the sails, rounds her up and
  backs her way off if she is fast, then brings her in (`sim/moorAssist.js`); farther, within 800 m, the skipper names the nearest by
  distance and bearing; none, "No free ball in sight"; on the way her ball taken (she goes for the next or gives her back), a nearer one
  clear, or drifted off her way: she plans again (her own ball stays hers while it is free and no land hides it, even carried past 60 m
  as her way comes off). The crew's time for a way in grows with its length (120 s up to 30 m, the rest at half the 0.9 m/s crawl: a
  ball dead downwind is reached by turning below it to come up head to wind). ANCHOR: the bottom under the bow and round her swing (scope 3, 4 or 5 : 1 by the wind
  on the 45 m rode, never under 3 : 1, so at most about 14 m deep (`ANCHORING.minScope`, `sea.deepest`: the press and the crew's stop
  check the same limit, so she never lets go deeper after carrying on while they stop her); the shore all round the swing; a drop-off downwind; other hulls and
  balls in it): a good spot, she lets go (or the crew stops her first); too deep or shallow, the nearest good depth found on rays round
  her; no room, the reason. The charted anchorages are the chart's hints only.
- **The anchor seen (2026-11-17, owner: "I have never seen the anchor work once"):** `anchor` no longer refuses for speed: the crew
  rounds her up head to wind (`sea.rounding` read by `hands()`), the sails down, the engine started and astern until her way is under
  0.3 m/s, then N and the drop under 1 kn ("Rounding up to anchor"); after the drop the crew backs her down (full astern while the
  chain lies slack, slow astern once it pulls, N once it bites). Too deep, the crew names a good depth round her (above; the chart's
  anchorages, `sim/anchorages.json` from `tools/v2-anchorage-bake.mjs`, are hints on the chart). v2's anchor falls at 1.6 m/s
  and the chain runs at 1.2 m/s (`ANCHORING`, `anchorNumbers`; v1 0.8 both; `A: ANCHOR` gives v1's). `sea.drain()` hands the page the
  events (letgo, splash, break) for `render/anchorSplash.js` (the kayaks' droplets under 'anchor-splash') and `audio/anchorSound.js`
  (the clunk, the chain's synthesised rattle, the recorded splash on the engine's bus); `sea.camera` eases the Boat view toward the bow
  for about 4 s (none with `reduced()`: the OS's Reduce Motion); "Anchor's holding." once the rode is taut and still,
  "We're dragging." if it moves after that (`SEA_NOTES` in `ui/seamanship.js`). The rode draws as its links' width (22 mm) with the
  telltales' 2.2 px floor. The chart draws the anchorages (`src/ui/chartplotter.js` `anchorages`, `onAnchorage`); a tap sets Sail's
  mark, so AUTO's target. Film: `tools/v2-anchor-film.mjs`. Tests: `v2/tests/anchor-seen.test.mjs`.
  Round 2 (owner: "Do another round"): full astern at once, the drop as her way comes off, 2 m/s chain, 3 : 1 scope, a 1.5 s set
  (`ANCHORING`): 14.6 s of real play to "Anchor's holding." over 10 m. The bow look runs while the crew stops her and the anchor falls,
  and ends at the splash (`ANCHORING.bow.splashOutS`, 3 s, the turn still capped at 12°/s); a hand on the camera or the helm takes it at
  once, before the splash too (`sea.looked()` from `sim/boat.js camera()`: a drag, the wheel's zoom, a steering key, the wheel; the
  Boat view takes the eye on screen as its own, `takeView`, and the bow's share goes over `yieldS`, 0.5 s, fast at first); a view change
  drops it at once; no wide arrival shot after it. Tests: `v2/tests/anchor-seen.test.mjs`, `v2/tests/pages/anchorCamera.page.mjs`. The rode is the whole chain
  (its catenary for the pull, then along the bottom). `pose.anchorLight` lights `render/night.js`'s fourth nav slot at the masthead
  (`v2/sim/night.js navLights({ anchored, mastHead })`, rule 30). Weighing (`startWeigh`/`stepWeigh`): the crew steers for the
  anchor and motors slow ahead so the windlass (1.2 m/s, `haulN` 450) hauls slack chain, then restores the sails or the idling engine
  and says "Anchor's up."; the rode's pull is capped (`maxN`, a near-vertical all-chain rode blew up a tick). The lines are voiced:
  `tools/v2-sea-lines.mjs` + `tools/v2-sea-voice.py` (tools/skipper_voice.py's Kokoro pipeline) into `audio/skipper-v2/`, played
  by a second skipperVoice (`ui/sail.js`).
  The voice speaks a line only once the skipper's row shows its words (`createShownVoice`: a line the row drops is never voiced), and
  the anchor lines carry explicit kinds for the lean skipper (`SEA_KINDS`: `sea.dragging` must; `sea.holding` a tip
  once ever; `sea.rounding`, `sea.up`, `sea.anchorage` chatter): `v2/ui/leanSkipper.js` LEAN_CLASS needs `'sea.holding': TIP`.
- **The live half** (`v2/ui/seamanship.js`, mounted by `ui/sail.js`): v1's keys (I the engine, + − a notch, held a notch every 0.3 s,
  0 N, J the anchor, U the lines, Y the sails: `src/sail/keys.js` KEY), the dock rows the cockpit's panel reads (SAILS, ANCHOR with its
  chain progress, the engine, MOOR always (the cockpit's toggle, else the small push), DAWN at anchor after dark), the skipper's lines (`src/ui/skipper.js`
  NOTES, a finger's wording on a touch screen), the sunrise veil, and the `seamanship` service (v1's logbook reads `anchoredNow`:
  "at anchor" is recorded by v1's discoveries.js; the VHF reads it too). The throttle column calls the actions, as v1's station does.
  The 3D cockpit's key, lever, ANCHOR rocker and MOOR/DAWN cap draw from the same states (`ui.cockpitStates`).
- **The parts you see:** the anchor (hardware.glb's plough) has its own range and slot (`render/boat/models.js` 'anchor',
  `render/boat.js` SLOT.anchor): lowered along the hull's −y as the chain runs out, its waterline cut moved with it, hidden 1 m under
  (v1's socket rule); the rode is a ribbon from the roller toward the anchor (v1's 12 points and steepness, cut at the waterline: v2's
  water is clear, v1's hid the rest), v1's dark chain colour; the wet exhaust (`render/exhaust.js`): v1's clots
  (`src/boat/exhaustSim.js`) as camera-facing soft discs, v1's colour lit by the frame's sky and sun, blended after the spray.
- **The prop wash** (`v2/sim/wake.js` PROP, `render/wake.js` foam pass, marked `#14`): v1 stamps a disc (1 − smoothstep(0.5, 1.4, r))
  × the churn (|thrust| / 1,450 N while the engine turns; 0.25 + 0.75 × it) into its feedback foam map, 1.2 m aft of the transom
  going ahead, 1.5 m forward of it astern, foam × 0.55 and the slick × 1. v2's foam map has no history, so each track point carries
  its moment's churn and offset (a third vec4 a point) and the foam pass draws v1's stamp along the prop point's path, decayed at
  v1's 6 s and 14 s. With the engine off the term is 0 and every golden frame is unchanged.
- **The sound** (`v2/audio/engine.js`): v1's `src/engineAudio.js` as it is (engine_idle, engine_run, chain_run; its synthesised
  beat, wet exhaust and starter) on v1's effects bus of the music's core (`music.core.attach(fn, 'effects')`, as v1's audio.attach),
  so Settings' sound and effects and M act on it as in v1; with no music (`?music=0`) it joins the beds' boat input (`bedsLive.attach`).
  The shallow-water assist gets the seamanship as v1's (it stands down at anchor, on the lines and coming alongside) and J aground
  kedges off through its `kedge` (v1's hooks.kedge). `dist-v2/audio/boat/` gains the three files (Opus and AAC).
- **Proof:** `node tools/v2-engine-film.mjs` (the film), `node tools/v2-engine-compare.mjs` (v1 vs v2 motoring on the two
  headless pages, v1's film contract on both), `node tools/v2-anchor-trace.mjs` (the hold, v1's tackle on v1's physics vs v2's
  wiring on v2's boat), `node tools/v2-engine-stack.mjs` (v1 over v2 at the same pose). Tests: `v2/tests/seamanship.test.mjs`,
  `v2/tests/pages/seamanship.page.mjs`.
- **The hold** (`renders/engine-v2/anchor-trace.json`, 11.3 m at the Sail start, 5 : 1 = the rode's 45 m, the sails down, from
  rest at 251°, 400 s): in 15 kn from 160° both creep 1.71 m while the anchor sets (v1 1.712 m, v2 1.707 m), then hold (0 m more);
  both swing to 160.8° and lie at 201 N; the headings stay within 0.7° of each other all the way. In 20 kn (the drag limit at this
  scope is 21.5 kn, v1's dragWindMs) both creep 5.5 m (v1 5.481, v2 5.500) and hold at 357 N.
- **Motoring** (`renders/engine-v2/compare.json`, v1's Sail start after its 20 s settle under sail, 2 m/s of wind from 200°, the key
  and FULL AHEAD, 30 s, v1's film contract on both headless pages): speed within 0.076 kn (3.2 → 6.0 kn), heading within 0.02°,
  rpm equal (2,813 → 3,000), thrust within 6 N, positions 0.43 m apart at the end.
- **CPU:** the seamanship's pre 0.3 µs and post 1.9 µs a frame (node, 70 clots in the air); nothing allocated a frame (the rode's
  points reused). Pipelines: +1 (the exhaust), built at load; 0 after the first frame. With the engine off nothing new is drawn and
  the foam pass skips the wash.

**Seams in src/ (v1's behaviour unchanged; v1's tests and goldens green):** `src/sail/seamanshipRules.js` (SEA, ICONS, EngineNudge,
nextSunrise moved out of seamanship.js, re-exported there), `src/boat/exhaustSim.js` (the exhaust's flight moved out of exhaust.js,
which draws the same arrays; checked bit for bit against the old module over 600 frames), `src/sim/sail/tackleEnv.js` (tackleEnv
moved out of the Simulation, re-exported there, so v2 never reaches the craft registry).

**What differs from v1:** the cockpit.glb's gear lever, throttle and key on the pedestal don't move (v2 draws v1's models as one
merged set; the 3D cockpit's lever and key do), and the helm view has no pick on them (the throttle column and the keys work in both
views); the rode is cut at the waterline; no fenders and no dock lines drawn (the tackle works: MOOR, tie up, let go); no control
click on a lever notch (v1's sfx cue: v2's sfx sits inside the recorded half); the arrival's wide shot hands back on a key, a press or
the wheel as v1's.

### Open (from M2)
- Open from M2: the water's depth damping the FFT's shallow waves; the boat in the mirror (none, or a screen-space pass).
