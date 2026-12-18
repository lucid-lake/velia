# v2 notes: Water colour, surface, reflection, caustics, breakers, wake

Moved verbatim from `v2/README.md` on 2026-11-23 (refactor round 3 D1). The map is `v2/README.md`; the section list is `INDEX.md`.

## The lake from above (2026-12-16: render/waterAir.js, farWake.js, water.js; living/farWakes.js, plugins/glider.js)

The water was built for an eye 2 m over it. From a glider at 300 to 1500 m the lake read as one dark navy, the sun's path a speckle of
coarse facets, nothing varying at the 100 m to 2 km scale, and no wake beyond the boat-centred maps. Each layer here fades in with the
eye's height over the lake (`AIR_WATER.eye`: nothing under 40 m, all of it from 160 m; the eye's y, the lake at y = 0), so a boat's eye
evaluates none of it (one uniform branch) and Sail's frames hold (`v2/tests/pages/waterAir.page.mjs`: 0 pixels at the Sail golden's
pose; the goldens sail-13, night, storm and Sand Harbor against main: pixelmatch 0, at most 5 pixels one level apart, the shader's
rounding). The phone's lite water has none of it.

- **The body from above** (`airTint`, `airColumn`, `awCover`, water.js `colLift`): from above most of what the eye sees is the
  column's light, not the mirror, and v2's R∞ (0.0009, 0.0084, 0.0625) reads a purple navy there (2, 18, 78 in sRGB at 300 m, where the
  real aerials read 3, 85, 139). The column takes a tint at every depth, green lifted most, a deeper cobalt over the basin (60 to 300
  m). The bed's own column (render/bed.js: R∞ over 1 − e^(−K path) down the refracted sun and up the refracted view, × the shelf's teal
  tint, which turns to v2's navy between 11 and 19 m) is lifted to the cobalt wherever it is darker (`colLift`, the same path), so the
  shelf turns into the cobalt with no dark band. The first cut lifted the bed's column only from 8 m and never past the shelf tint: the
  bed at 11 to 25 m (its tint already navy, the lift not yet in) read as a dark navy outline round every shelf from 800 and 1500 m.
  The body is laid over the bed past the shelf tint's band (`awCover`, 60 % by 19 m).
- **The tone from above** (`airToneOf`): a sailor reads gusts on the water as darker patches and slicks as silvery. The roughness
  multiplier (the field's and the wakes') sets the water's brightness from above, ±20 % at full swing (rough darker), on the body and
  the mirror both: at a noon view down from 800 m the Fresnel is a few per cent and the mirror's blur alone left the open water one
  flat blue (its 16 px blocks swing 1.5 levels; 2.3 now, `waterAir.page.mjs`).
- **The gust patches from above** (render/windWater.js `gustAir`): the gust look's crisp contour was filtered by the pixel, a fraction of
  a metre from 300 m, so the patches' edges in the sun's glitter read as hard cut-out shapes. From above the contour eases over 60 m
  (`AIR_WATER.gustEdgeM`) and the weight is one read of the ratio (no downwind read for the fresh front, no 9 m rag: near-eye details),
  which costs less than the near one it replaces.
- **The sun's glitter from above** (water.js, the glint): the facet gathering (render/water-surface.js `sunSpark`) is for an eye near
  the water; from 300 m a pixel is 0.4 m and the facets millimetres, so from above it is off (`awK` 1, a uniform branch). The path's
  texture is the resolved waves' own: the 12 and 2.1 m tiles' slopes at the pixel, sharpened over the lobe's core by `sparkWave`
  (its D over its peak, 0.02 to 0.15), with the slope variance the pixel cannot resolve in the lobe's width (LEAN, `water-aa.js`). It
  moves only with the waves. A cell hash on the lobe (a spark per pixel-sized cell, redrawn 2.5 times a second) read as pixel specks
  with a diagonal moiré from 300 m and was removed; a sparkle term from above, if one comes back, must converge with the footprint
  (N facets in the footprint, variance about 1/N, seeded in world space, no clock but the waves).
- **Slicks and lanes** (`airField`, `airRough`, `airSheen`): low in contrast so the lake stays calm. Irregular slicks and cat's paws (a
  1.1 km noise warped ± 600 m by a 2.6 km one) carry 70 % of the field; faint lanes along the local wind (one octave, 170 m across, 650
  m along, cross-faded between fixed directions 10° apart as `render/spume.js` does) the rest, faded toward a grazing view (where
  foreshortening packs them into stripes: the 1500 m horizon); the patches fade there too, a little higher (view height 0.15 to 0.5):
  packed toward the 1500 m horizon they read as soft dark blobs. The field scales the short tiles' slope variance (0.25 × in a glassy
  slick to 2 × in a lane), so the Fresnel, the mirror's blur and the glint follow it; it drifts with the near lanes' drift
  (`F.spume.zw`). Every noise is on the pixel: the vertex stage's far cells are hundreds of metres, and a kilometre noise interpolated
  over them drew hard-edged pale patches in Emerald Bay.
- **The boats' wakes from above** (`farWake.js`, `living/farWakes.js`): each boat under way (the busy lake, the glass boat, the
  paddle-wheeler, the power traffic, the player's own) recorded from its bow every 25 m or 20 s, 16 points, the nearest 8 drawn,
  only while an eye is high (dropped as it comes down; a boat first seen under way laid back 3 steps; a boat that jumps more than 50 m
  starts a new track, else one long ageless segment drew a bar). Each draws a Kelvin V on the 19.5° cusp lines for any speed over
  0.8 m/s, widening and fading over 35 s, broken into short crests; a slick as strong as the boat is fast; a powered boat's wash from
  its stern, its beam wide and spreading 0.3 m a second. The white (the bow's on the arms, 6 s, and the wash, 6 s) is foam, not a
  tint: a crest noise of two octaves (6 and 1.8 m) fixed to the water sets where it holds, and as the white's strength fades it shrinks
  to the crests and goes (a threshold), so the arms and the wash break into patches along their length and fade with age. The first
  cut drew the white as a tint (airbrushed stripes) with a pale line down the slick for 90 s, and the boat-centred wake maps' Kelvin
  crests and foam drew on top: from above their crests read as dark ruled lines inside the V and their foam as a hard pale strip down
  the middle. From above (the eye's share) the maps' crests and foam now give way to these. A 40 m noise fixed to the water breaks the
  slick and the arms as they age (whole at the hull, broken from a minute). One 2.2 KB uniform (binding 19), zero while no eye is
  high; the recorder allocates nothing once a boat's track exists.

**The tiling check:** 300 m straight down over the west shelf (0.43 m a pixel), the high-passed luminance's autocorrelation at the
tiles' periods: 12 m 0.038, 24 m 0.024, 85 m 0.021 (main 0.022, 0.014, 0.010; a repeat would read 0.3 and up).

**The cost:** `node tools/air-budget.mjs --scenes emerald,lake --off airwater --gpu --headless --seconds 15` (1440 × 900 at DPR 2, the
M5 Pro, headless Chrome; the layer flipped every 400 ms in one page, its GPU work booked to each side), mean / p25. The tablet tier
(`--quality 2`, load 4–6, two runs): Emerald Bay −0.27 / 0.00 and 0.02 / −0.03 ms, the lake 0.03 / −0.01 and 0.10 / 0.02 ms. L0 (load
4–7 with one spike to 24, three runs): the lake 0.32 / 0.31, 0.29 / 0.30, 0.34 / 0.32 ms; Emerald Bay 0.87 / 0.59, 0.40 / 0.51, 0.37 /
0.46 ms, and the build before this round's fixes, run the same way beside it, −0.11 / −0.13 and 0.42 / 0.51 ms: the GPU's clock swings the
frame from 13 to 28 ms between runs, so Emerald Bay's 0.4 ms row is not resolved at this load. From above the glint skips the facet
gathering, which pays for most of the slicks' noise on the pixel. A boat's eye (the Sail start at 13:00, L0, three A B B A cycles at
load 4–6, main against this build): −0.24 ms median, −0.18 ms p25. After the glitter and the foam (the same command on Emerald Bay,
runs L0, L2, L0, L2, L2, L0 at load 42–86, the lowest this Mac gave that hour), mean / p25: L0 0.00 / 0.05, 0.55 / 0.50, 0.15 / 0.54
ms; L2 −0.32 / −0.08, −0.19 / 0.01, 0.23 / 0.01 ms. L2 sits in the noise under the 0.4 ms row; L0 straddles it (the means under, two
p25s over), not clearly over, so the layer is not trimmed; a quiet run decides.

## The clear-water round (2026-12-02: render/bed.js, rocks.js, water.js, water-surface.js, wake.js, web-ocean/foamMap.js, sky.js, terrain.js)

Six shared looks, each changed in place (the FFT water, the column optics, the mirror and the foam stay; the deep water past 19 m is
untouched by day).

- **The shallows:** the bed through the column already carried Tahoe's absorption (K = 0.33, 0.089, 0.032 /m). The teal band was
  short: it held to 9 m and turned navy by 16 m. It now holds to 11 m and turns by 19 m (`PHOTO_LOOK.shelfM`, `deepM`), Tahoe's
  ~20 m Secchi depth: turquoise over sand at 1–5 m, emerald-teal to about 12 m, navy by 20 m. Where a shelf is steep (a 1:6
  fill drops to 10 m within 60 m of the beach) the band stays narrow: that is the level's bed, not the optics.
- **The bed's stones:** every painted stone wore the same dark green-teal periphyton film, so through the shallows the packed
  boulders read as round dark discs. `graniteAlbedo` (shared by the painted bed and the 3D stones): bare wet granite near the
  sand's level, grey to buff, a patchy olive film on the tops of about a third, one in sixteen a little darker (one in seven fully dark read as dark discs on the pale bed); the far mean (`ROCK_MEAN`)
  follows. The painted outline takes a third of its radius from three planes at the stone's own angle (rounded corners, never a
  circle). Packing and depths are unchanged.
- **The whitecaps:** past a few tens of metres the drawn pattern fades to its mean, so the cover became a function of the density
  alone, which rises over a narrow band of the fold: hard-edged white slabs. `CAP_BREAK`: the density × (0.1 + 1.8 × a streak
  field along the wind; mean 1, so the area holds), the streaks 3.2 m along, 0.55 m across, on fixed directions 10° apart
  cross-faded by the wind (no swing about the origin), faded to their mean once a pixel spans their width; where the pattern has
  faded the cover takes its expected share at that density (a soft ramp) in place of the mean's threshold (`capCoverSoft`). The
  remembered foam's decay 0.22 → 0.4 /s (half-life 1.7 s): short-lived caps.
- **The wake:** v1's lanes over a bias drew a solid white slab behind the stern. The churned water's foam is now the whitecaps'
  pattern (a sheet with holes and bubbles) torn by the lanes, eroded as the strip weakens (`WAKE_FOAM.thr`: about a third covered
  at the transom, a sixth by 0.8, nothing under 0.45), thin foam partly see-through. The Kelvin ripples and the slick are unchanged.
- **Gusts over the shallows:** a gust's dark patch (it mirrors less) let the dim grazing bed through, a round dark disc on the
  sand; over water under 3 m it keeps 10 % of its look, full again past 18 m (`SHALLOW_GUST`; the bed fix round: 30 % under 2 m to 12 m still drew dark blotches over a 3-7 m harbour floor).
- **No round patches on the bed (follow-up):** the painted stones' rims wander by a value-noise warp at their own scale and take half
  their outline from three planes (`BIG_SHAPE`); their sun shadow takes the same outline; the contact shade is a tight line
  (rho² 1.6, was a 2.4 halo round every stone); sparse ragged dark outcrops on rocky shores (`BED_OUTCROP`: three octaves of value
  noise through a narrow threshold, fading out 8-14 m); the bake's own shade on the bed held to ±8 % (`BED_SHADE`, was ±30 %).
- **The far ridges:** `LAND_HAZE` (sky.js landHaze, in aerialLand): a share of the horizon sky as drawn (its low sun's band and glow
  too) by the distance past 1.5 km (e-folding 18 km), thinner with the land's height (scale height 1.5 km), × (1 + 1.0 lobe)
  toward a low sun (a golden-hour gain on the whole sky, tried at 0.3 and 0.8, greyed the sunlit ridges opposite it), at most 0.55; none nearer than 1.5 km, none under the storm.
- **The golden hour's water:** two causes. The mirror showed the sky without the low sun's band and glow (the sky draw lays DUSK on;
  `skyRadianceMirror` did not), and the mirrored forest was lit by the slope's cosine alone, so a sunlit ridge stood black in the
  water under its own gold. The mirror's sky now takes `duskGlow`, and the mirrored forest's crowns catch a low sun face-on
  (`REFLECT.crown`: the lit share (1 + cos phase) / 2 × 4 under the sun's 6–22°, never under the slope's term). Deep water facing a
  dark forested shore stays dark by physics: the body's light falls with the sun's height.

## The caustics on the bed (ultra M2, BACKLOG-v2 #56, 2026-11-14: render/caustics.js, bed.js, terrain.js; tools/v2-caustics.mjs)

The second of the four Ultra-Water milestones: the sun's caustics, ported from Ultra-Water's
`src/water/Caustics.js` (Humpalumps/Ultra-Water@ce9248f, MIT, notice in `src/waters/ultra/LICENSE`), in place of M5c's
two drifting Worley nets.

**Step 1, the texture room (0 px).** The terrain's fragment stage sampled 16 textures, WebGPU's limit (6 sky, 5 baked maps,
the photo, the detail set, the water's slopes, the shadow map, and the bay's heights for the bed's refracted depth). The
bay slot's r16uint codes now reach the fragment as a storage buffer: at the slot's swap the GPU copies its texture into it
(`copyTextureToBuffer`, rows padded to 256 bytes, two codes a word; the bay grids' rows are 22 and 11 × 256 bytes, so no
padding), and `bedHeightAt` reads it term for term as it read the texture (`BED_HEIGHT_WGSL`). The texture reaches the
vertex stage only; the fragment samples 15, and the 16th is the caustics' array. Proof: `runBedProbe` compares every texel
of the live buffer with the texture on the GPU and the bilinear heights at 256 probe points bit for bit
(`v2/tests/pages/bedPack.page.mjs`); `v2/tests/terrain-pack.test.mjs` packs both real bay grids as the copy lays them out
and reads every code back; the goldens at the packing commit: 25 of 26 at 0 px, `--twice` 26 at 0 px (v2-hud-calm fails
the same 36,970 px on main 187b08a5 itself: the cockpit change's reference, re-blessed on another branch).

**Step 2, the splat.** Each frame with the sun up, a grid over one tile of a slope cascade is refracted through the drawn
slopes (a cubic B-spline of the slope mip, Ultra's) onto planes at three depths; each landed triangle adds its undisturbed
area over its landed area (the fragment's |det| of the old position's derivatives, clamped at 16) to that depth's channel,
4× multisampled so the fold slivers add by coverage, then resolved, and a compute pass makes the mip chain. Mean 1 by
construction (the tile's energy is its area): it multiplies the sun's share of the bed's light and adds none. The flat
water's landing is taken off, so the bed looks it up at the sun's entry point (the bed point moved back up the refracted
sun) through the cascades' warp, as the surface reads them. **Two cascades, not Ultra's one:** Ultra's ocean has 2–14 m
waves steep enough to focus a crisp net in a few metres; the lake's 12 m tile at wind 2–3 focuses 10–40 m down, so alone
it drew broad, soft bands on the 1–6 m shelf (`renders/ultra-m2/q-dg.jpg`). The net a Tahoe shallow shows is the ripples',
so layer 0 is the 12 m cascade at Ultra's 1.5 / 4 / 10 m (the bands, the deep light) and layer 1 the 2.1 m cascade at
0.6 / 1.5 / 4 m (the fine net), multiplied on the bed (independent patterns: the product keeps the mean 1). One rgba16float
array, 512² a layer (2.3 cm and 4 mm texels), margins sized for slopes to 0.25 with the sun 20° up (Ultra's 6–8 cells were
for its own demo; `caustics.test.mjs` checks them).

**On the bed (bed.js):** `causticStrength` eases them in over the first 1.5 m (none at the waterline, Ultra's), keeps
them to 10 m, eases them out by 22 m; the ripples' layer fades over 4–9 m; the sun's height scales them (none below 1°,
`smoothstep(0.02, 0.4, sin elevation)`: about an eighth at 6°, full from 24°), and nothing is splatted or read with the sun
down. Each layer is read at the pixel's blur (its footprint plus the rough surface's) or the sun disc's at that depth
(0.0068 m a metre), whichever is wider, so far water reads the mean and nothing aliases. The contrast fades with the bed
image's own scatter (IMAGE_SCATTER), and it applies to the plain column's sun share as well as the detailed bed, blended by
the same wNear, so no contour marks where the detail ends. Rocks take them as the sand does (the Worley nets were halved
on rocks and on a rough surface; the splat already knows the roughness).

The terrain and 3D stones pass the blur in metres. Only `causticMip` converts it to a mip level for each tile.
Passing a logarithm here used to drop the pixel footprint for every sub-metre sample. The shelf shadow tap follows
the refracted ray to `solarEntry` and returns to the original receiver as detail fades. `bedLightAt` limits the
focused part to the visible direct light. A fully shaded patch retains diffuse sky alone. No extra shadow taps.

**Which look:** v1's caustics are the same Worley nets v2 drew (src/waters/clarity.js, cell 1.3 m, gain 0.3: a polygon
net, even, like a pool's); Ultra's are physical, thin filaments. On our bed the physical ones read better and more real:
they gather into bright lines and dark cells that move with the waves, broken by the 12 m bands, where v1's net is one
even mesh. So v2 matches Ultra's method at its physical contrast (gain 1), not v1's net.

**Phone path** (the water's lite row, L2 and L3): layer 0 alone (its 2.1 m cascade holds no ripples there) into a 256²
array, at the sim's half rate (after the split step's second half); the bed skips the ripples' tap (bed2.x 0).

**Budgets** (`tools/v2-caustics.mjs ab`: the splat and the bed's taps off and on in place, A B B A rounds of 90 frames,
median of the rounds' differences; the M5 Pro Mac, headless Chrome, the GPU shared with other helpers): cam I at
2560 × 1600: the caustics pass 0.118 ms, the scene +0.043 ms, the frame +0.137 ms (budget 0.2). Phone L2 (569 × 1231): the
pass 0.043 ms an update, 0.022 ms a frame at the half rate, the scene +0.063 ms (noise ± 0.07), about 0.09 ms a frame
(budget 0.15). The old Worley nets on main measured +0.006 ms (noise). Pipelines: 2 more, built at load; 0 after the first
frame; nothing allocated in the frame.

**Not in M2:** the caustics on the boat's hull and the rocks' sides (the bed only), the boat's shadow on the bed (the
texture slot it needs is now the caustics'; a later item can pack the photo and detail arrays to free another), the sea
field's per-point gain (the bed reads the boat's sea, as its slopes already did).

## The water's colour and the shore (render/water.js)

The owner on M1 (2026-11-12): "the water looks pretty good (ignore the color)". The motion and detail are M1's,
untouched (the FFT, the cascades, the mesh, the roughness, the glint, the foam). The colour now comes from depth:
- **The bed through the water column** is drawn by the terrain pass (it knows the bed): its sand lit by the sun and the
  sky that reach it, attenuated per channel along the refracted view up and the refracted sun down, plus the water's own
  backscatter: `L = 0.54 · E/π · (A·T + R∞·(1 − T))`, `T = exp(−K·path)`, Tahoe's K = (0.33, 0.089, 0.032) /m and
  backscatter b (`src/sim/water-spectrum.js` WATER_K, WATER_B: Secchi 19 m), R∞ = b / 2K = (0.0009, 0.0084, 0.0625): v1's
  clarity optics. Over 1–5 m of sand that is the turquoise / emerald of Emerald Bay's shelves (cam I), over depth the navy.
- **The surface** is blended premultiplied over that bed: it adds its Fresnel share of the sky (or the land: below), the
  glint and the foam, and lets 1 − F of the bed through; the air's transmittance and in-scatter apply to both.
- **Deep water:** past 40 m the water's own body (the bed's limit at depth, the same numbers, so no seam) takes over, opaque
  by 60 m; the terrain draws no node wholly below 60 m.
- **The soft shore:** the surface fades in over its first 0.35 m of water (its depth from the terrain heights), so the
  waterline is soft and moves with the waves; reversed float depth keeps it free of z-fighting at any range.
- **The land in the water:** a flat mirror shows the scene from the camera's mirror point under the surface; one march per
  azimuth from that point (a ray at elevation e crosses the surface at t = eye / tan e; the first ground above it after
  that is its hit) gives the reflected skyline exactly, at any distance. 256 azimuths × 16 bins, re-made every frame in
  the aerial pass (one workgroup an azimuth, one thread a step: 0.5 ms as a serial march, ≈ 0.08 ms parallel). The bay's
  dark walls in the water are most of why Emerald Bay reads navy, not sky-blue, from cam A. A rough sea scatters it (to
  60 % past a slope variance of 0.03).

**Why the noon water read pale sky-blue, and the lever (decided):** not the grade, the exposure, plus the body colour.
M1's body albedo (0.010, 0.040, 0.095) was cyan; Tahoe's measured optics give R∞ above, a dark ultramarine. And M1 set
exposure 6 = factor 1 on a sky-and-water frame: with sunlit ground in it, an 18 % grey card under the noon sun hit the
tonemap at 0.92 (sRGB 0.80), so everything was ≈ 4× over, the sky pale and the lake sky-blue. `sim/exposure.js` now
exposes for sunlit ground ("sunny 16": that grey card at 0.24, sRGB ≈ 0.53), which turns the sky deep blue and the deep
lake navy with no grade at all, and adapts partially toward dusk (×√(light ratio), 3× at the sun's +3°, at most 5×). The
check against the brand's sampled lake (#183461 noon, #101F3B evening): v2's noon water near the camera reads
(23, 50, 106) against (24, 52, 97) (golden `v2-noon`), its 20:00 water (14, 23, 43) against (16, 31, 59) (`v2-cam-b-dusk`). A
colour grade would shift the sky and the land with the water; it stays a later, taste-only step (v1's AgX look), never
the lever for the lake's hue. (Since the frame look the day follows v1's camera and exposure, the water past the shelf held at this exposure: § The whole frame's look.)

## The water's reflection and its filtering (M5c, 2026-11-13: render/water.js, render/water-aa.js)

The owner on M4's water (2026-11-13): "small white dots like pattern constantly flashing and ppl will get dizzy", against
v1's broad, soft patches of sky; the same day, binding: "I like the new deep water color, I think it is more real than
v1." The deep body colour, the bed and the exposure are untouched; only the surface's normals, roughness, mirror and glint
changed.

**The cause (measured, not assumed):** a pixel of mid-distance water covers many ripples, and M1–M4 shaded it with one
normal and one reflected ray. The ray's elevation moved by ±2√σ² (≈ ±11° at a slope variance of 0.01) from pixel to pixel
and frame to frame, and the two things it read are hard-edged: the land's ridge line in the mirror (`terrain.js` REFLECT,
0 or 1 per bin) and the clouds' key. A `land.a` debug still was a binary black-and-white speckle over the whole mid
distance. Ablations at the fixed follow pose, 13:00, 1280 × 720 (`tools/v2-flicker.mjs`, the metric below): the glint off
changed nothing (tstd 13.6 vs 13.5: the sun glint was not it at noon); a constant mirror colour took tstd to 4.8 and the
jump share from 9 % to 0.06 %; the sky LUT alone (no clouds, the land blurred) 4.2 and 0.007 %. So the flicker was the
mirror's lookup, not the body, the Fresnel or the foam. The mips' slope variance (M2) did exist but fed only the sky's lift
and the GGX α²: with one ray per pixel it could not help.

**The fix (LEAN / Toksvig style, v1's rules where v1 had them; the maths in `render/water-aa.js`, tested):**
- **The roughness is the footprint's.** The anisotropic slope sample picks its mip from the footprint's minor axis (the
  detail); at grazing ratios past 8 : 1 its second moments miss most of the spread along the view. The moments are read
  again at the level whose texel covers the footprint's major axis (`footprintLod`), plus a screen-space term from the
  slope's finite differences (Kaplanyan 2016, halved, capped at 0.02), plus M1's floor.
- **The mirror's ray leaves the footprint's mean normal** (that coarse level's first moments); the facets' spread goes into
  the roughness, not into the ray, so the mirror no longer re-rolls each frame. The glint keeps the pixel's own normal, so
  the glitter path still glitters.
- **The mirror is averaged over the facets' spread:** the clouds' key and the land's ridge line read at 5 taps up and down
  the reflected elevation (offsets ±1.6, ±0.8, 0 × 2√σ², weights 0.1 / 0.25 / 0.3 / 0.25 / 0.1; the sky LUT is smooth and
  reads once). Where a ray straddled the ridge, the pixel now shows the mean of land and sky: a soft patch.
- **The Fresnel is averaged over the unresolved facets** (v1's rough Fresnel: Schlick at `nv + 0.9 √σ²`). A rough pixel at
  grazing mirrors less than its mean normal says; near water, facing the eye, barely moves (< 0.003 at nv 0.9).
- **The glint is v1's:** a Beckmann lobe (its tails fall off exponentially; GGX's long tails, tried first, washed the whole
  sea round the path into a milky gradient) over a total mean-square slope never under half the clean sea's Cox–Munk
  value for the wind (0.5 × (0.003 + 0.00512 U), U ≥ 1.5 m/s: a glitter path stays broad from the sub-pixel ripples),
  Schlick on the half vector, capped at 40, then rolled off softly toward 4 × the sky's luminance round the sun
  (L' = L / (1 + L / 2 cap): identity when dim, never above 2 cap). No one facet blows a pixel to white.

**The flicker metric** (`tools/v2-flicker.mjs`: 30 consecutive frames 1/60 s apart at one pose on a private Vite, the water
band 26–98 % of the height less the hull's box; `tstd` the mean per-pixel temporal standard deviation of luminance in 8-bit
levels, `jump` the share of pixels whose frame-to-frame change exceeds 20 levels, averaged over the 29 pairs; v1 stepped by
`core.setTime` with a rAF between renders). The fixed pose is the follow camera's at 13:00 (`campos=1183.55,12.09,-1047.06&
camlook=1137.46,2.16,-1030.41&camfov=41.35`, `wind=2`), the same on v1 (`mode=sail&settle=20&birds=0&hud=0`) and v2:

| Pose | v1 tstd / jump | v2 before | v2 after |
|---|---|---|---|
| 13:00, 1280 × 720 | 7.9 / 2.25 % | 14.0 / 7.46 % | 8.4 / 2.49 % |
| 13:00, 390 × 844 | 9.0 / 3.34 % | 14.7 / 7.71 % | 10.3 / 3.15 % |
| 18:45, 1280 × 720 | 17.4 / 4.00 % | 20.3 / 6.30 % | 14.7 / 3.44 % |
| 18:45, 390 × 844 | 8.0 / 1.50 % | 21.9 / 9.84 % | 14.5 / 5.11 % |

What remains is the waves' own motion over 1/60 s and the glitter path's twinkle (v1 has both; v1's 18:45 portrait frame
shows less of the path). Pipelines: none added. The goldens were re-blessed (every frame has water in it), `--twice` 0 px
on every scene frame. Stills and the before/after film: 2026-11-13 11:10.

### Budgets (M5c, measured 2026-11-13 on the M5 Pro Mac, headless Chrome, the follow camera at 13:00, `?maxpx=5e6`, 60 frames, frame-total medians, before and after interleaved)
| Frame | Before (M4 + forest) | After | Δ |
|---|---|---|---|
| 2560 × 1600 total GPU, 6 interleaved pairs | 8.87–9.59 ms (median 9.37) | 9.90–11.1 ms (median 10.17) | **+0.6 to +1.0 ms** (the +0.3 ms target missed; the integrator's soft ceiling of ≈ +0.6 met at the low end only) |
| the cost's source (one pair each) | 1 cloud tap: 9.28 · 3 taps: 9.24 · 5 taps: 9.90 (same run's before 8.87) | | the clouds' key (2048 × 512 × 3 layers rgba16float) read 2 × 5 times: cache misses up the elevation axis |
| flicker by cloud taps, 13:00 1280 × 720 | 1 tap 12.4 / 6.2 % · 3 taps 9.5 / 3.9 % · **5 taps 8.4 / 2.5 %** (v1 7.9 / 2.25 %) | | 5 taps kept: no flicker comes first (the integrator, 2026-11-13); 3 taps is the one-line fallback (`MIRROR_TAPS.cloud`) at ≈ +0.4 ms |
| 1280 × 720 total GPU | 3.3 ms | 3.6–4.4 ms | per-pass timestamps on this GPU move the untouched composite pass with the scene (+0.3–0.5): the frame total is the honest number |

**The speed pass (2026-11-13) took most of this cost back with no look change:** the cross-fade is blended once a frame into the key's fourth layer (one fetch a tap, not two) and the taps read by azimuth and elevation (no trig a tap): § Budgets (the speed pass). A cheaper road still, if more must go: a mip chain (or an elevation-blurred copy) of the clouds' key,
re-made when a layer's bake completes, read once at the level of the spread (two fetches for ten); one pipeline at load.

### The far water's shimmer (fix(v2), 2026-11-13: render/water.js mirrorBlur, water-aa.js cloudTapGrad, clouds.js KEY_MIP_WGSL)

The owner, 2026-11-13, on the follow camera over open water: "it seems we have two types of water. Above this boundary,
the upper part water, the reflection is bouncing." Calm broad patches near the boat, a shimmer past a line in the middle
distance.

**The cause (measured, not assumed).** `tools/v2-flicker.mjs --bands n` reports the metric per band of screen rows (the
far water at the top). At the follow camera at 13:00 (1280 × 720) the share of > 20-level jumps was 0.3–0.6 % at the
horizon, 2.3 % at 34–38 % of the height, 4.6–5.4 % over 42–58 %, then falling to 0.7 % at the bottom: the "two types".
Ablations at the same pose, one term at a time (temporary switches, removed): the glint off, the Fresnel or the whole
shading off the footprint's mean normal, the screen-space term off, the land off in the mirror: each left the far bands at
4–5 %. A constant mirror took them to 0.0 %; **the clouds off in the mirror alone took every band to 0.0–0.4 %.** The clouds'
key packs v = sqrt(e / 90°) toward the horizon, and M5c's five taps read it at level 0, spaced 0.8 × 2√σ² apart. Far
water mirrors the sky a few degrees up, where the key holds 15 rows a degree and the spread is wide: the taps sat tens of
rows apart, five point samples of cloud edges finer than their spacing, each flipping between cloud and gap as the waves
moved the ray. Near the boat the ray looks high (8 rows a degree) and the spread is small, so the taps sat within a row
or two: calm. The line is where the spacing outgrew a row. A 33-tap Gaussian over the same spread (a debug run) took the
far bands to 0.0–0.4 % with the band means unchanged: the taps' undersampling, not the mirror's content, was the shimmer.

**The fix.** The key's blended layer (the speed pass's fourth layer, the frame's cross-fade) gets a mip chain
(`render/clouds.js` KEY_MIP_WGSL: 2 × 2 means of the premultiplied light and the transmittance, down to one row: 10 levels
at 2048 × 512, 9 on a phone), re-made every frame in the cloud-key pass right after the blend (the blend changes each
frame). Each mirror tap reads it by gradient over its share of the spread (`water-aa.js` cloudTapGrad, `cloud-read.js`
cloudAtUEGrad, on the speed pass's direct azimuth and elevation reads): dv the key rows the tap's interval
[e − 0.4 dE, e + 0.4 dE] covers, du the same angle in azimuth; the view sampler is now `mipmapFilter: 'linear'` and
`maxAnisotropy: 4` (`render/sky.js`; every other read through it is an explicit level 0 of a one-level texture, so
nothing else changes), so the azimuth stays sharper than the elevation where the packing stretches the rows. Near the
eye the spread is under a texel: level 0, the same reading as before. The level rises smoothly with distance (tested: no
step of half a level along a view line), so there is no new seam. The deep navy, the bed, the glint, the land's taps and
M5c's ray and roughness are untouched; the band means move by at most 1 level.

**Per band, before → after** (on main at f19f40d3, the speed pass; "before" is main's level-0 taps, the same pixels as
main; the follow camera, `hour=…&wind=2`, 30 frames 1/60 s apart, the water band 26–98 % of the height less the hull's
box; tstd levels / jump share). Before the speed pass the same table read the same to 0.1 level:

| Band (top = far) | 13:00 1280×720 before | after | 13:00 2560×1600 before | after | 18:45 1280×720 before | after | 18:45 2560×1600 before | after |
|---|---|---|---|---|---|---|---|---|
| 26–30 % | 4.7 / 0.34 % | 2.8 / 0.34 % | 5.8 / 0.40 % | 3.3 / 0.36 % | 4.7 / 0.20 % | 3.0 / 0.15 % | 7.2 / 0.38 % | 4.8 / 0.16 % |
| 30–34 % | 7.7 / 0.60 % | 4.0 / 0.31 % | 9.0 / 1.04 % | 5.4 / 0.34 % | 10.4 / 1.11 % | 7.2 / 0.14 % | 12.6 / 1.65 % | 9.6 / 0.18 % |
| 34–38 % | 11.2 / 2.29 % | 6.4 / 0.36 % | 10.7 / 2.22 % | 7.7 / 0.38 % | 14.3 / 2.96 % | 10.9 / 0.23 % | 15.7 / 3.18 % | 13.2 / 0.35 % |
| 38–42 % | 11.4 / 3.46 % | 7.1 / 0.25 % | 10.9 / 2.60 % | 8.5 / 0.24 % | 16.3 / 4.46 % | 13.5 / 0.53 % | 18.0 / 4.63 % | 16.0 / 0.80 % |
| 42–46 % | 11.6 / 4.63 % | 8.0 / 0.00 % | 11.1 / 2.54 % | 9.3 / 0.00 % | 18.3 / 5.59 % | 16.0 / 0.98 % | 20.1 / 5.81 % | 18.6 / 1.54 % |
| 46–50 % | 12.1 / 5.27 % | 9.0 / 0.35 % | 11.7 / 2.84 % | 10.3 / 0.30 % | 19.7 / 7.03 % | 17.8 / 2.18 % | 21.5 / 6.73 % | 20.3 / 2.64 % |
| 50–54 % | 12.0 / 5.38 % | 9.3 / 0.36 % | 11.8 / 2.70 % | 10.5 / 0.33 % | 21.4 / 8.14 % | 19.5 / 2.71 % | 22.5 / 6.83 % | 21.4 / 2.98 % |
| 54–58 % | 11.6 / 4.90 % | 9.2 / 0.02 % | 11.3 / 2.24 % | 10.2 / 0.08 % | 22.0 / 8.34 % | 20.4 / 2.86 % | 23.4 / 6.31 % | 22.4 / 3.19 % |
| 58–62 % | 11.0 / 4.47 % | 8.8 / 0.04 % | 10.4 / 1.71 % | 9.5 / 0.07 % | 21.9 / 7.34 % | 20.5 / 2.93 % | 22.9 / 5.24 % | 22.2 / 3.18 % |
| 62–66 % | 10.8 / 4.20 % | 8.9 / 0.07 % | 10.2 / 1.43 % | 9.4 / 0.07 % | 20.7 / 6.87 % | 19.5 / 2.76 % | 21.7 / 4.75 % | 21.1 / 3.14 % |
| 66–70 % | 9.8 / 3.18 % | 8.1 / 0.05 % | 9.2 / 1.02 % | 8.4 / 0.05 % | 21.4 / 6.85 % | 20.4 / 3.72 % | 21.8 / 5.17 % | 21.4 / 3.99 % |
| 70–74 % | 9.2 / 2.64 % | 7.7 / 0.03 % | 8.9 / 0.73 % | 8.2 / 0.02 % | 24.4 / 7.04 % | 23.5 / 4.38 % | 24.6 / 5.60 % | 24.1 / 4.61 % |
| 74–78 % | 8.6 / 2.17 % | 7.3 / 0.14 % | 8.3 / 0.57 % | 7.7 / 0.10 % | 23.5 / 6.42 % | 22.7 / 4.21 % | 23.6 / 5.13 % | 23.1 / 4.39 % |
| 78–82 % | 7.6 / 1.63 % | 6.4 / 0.02 % | 7.3 / 0.35 % | 6.7 / 0.01 % | 23.3 / 6.37 % | 22.7 / 5.09 % | 23.3 / 5.52 % | 23.1 / 5.00 % |
| 82–86 % | 7.0 / 1.26 % | 6.0 / 0.03 % | 6.9 / 0.26 % | 6.4 / 0.04 % | 24.0 / 6.54 % | 23.5 / 5.49 % | 24.3 / 6.10 % | 24.0 / 5.68 % |
| 86–90 % | 7.0 / 1.21 % | 6.0 / 0.08 % | 6.8 / 0.26 % | 6.3 / 0.04 % | 24.9 / 6.80 % | 24.5 / 6.01 % | 24.7 / 6.14 % | 24.5 / 5.90 % |
| 90–94 % | 6.7 / 0.83 % | 5.8 / 0.08 % | 6.8 / 0.21 % | 6.3 / 0.08 % | 24.9 / 6.74 % | 24.6 / 6.01 % | 25.8 / 6.42 % | 25.5 / 6.08 % |
| 94–98 % | 6.3 / 0.67 % | 5.7 / 0.17 % | 6.1 / 0.26 % | 5.7 / 0.18 % | 24.2 / 6.49 % | 23.9 / 6.23 % | 24.6 / 6.26 % | 24.4 / 6.16 % |
| **all** | **9.2 / 2.68 %** | **6.9 / 0.16 %** | **9.1 / 1.30 %** | **7.7 / 0.16 %** | **19.7 / 5.69 %** | **18.1 / 3.03 %** | **20.7 / 4.98 %** | **19.6 / 3.21 %** |
| mean luma | 55.22 | 55.17 | 56.66 | 56.8 | 95.44 | 96.57 | 90.91 | 91.89 |

The fixed open-water pose (`campos=3204.22,12.31,-4611.49&camlook=3220.95,1.99,-4657.47&camfov=40.78&boat=0&kayaks=0`,
19 bands over 22–98 %, measured before the speed pass): all bands 13:00 1280 × 720 17.0 / 5.62 % → 15.5 / 0.80 %; 13:00 2560 × 1600 19.8 / 4.00 % → 18.8 /
0.93 %; 18:45 1280 × 720 19.2 / 3.41 % → 18.5 / 1.45 %; 18:45 2560 × 1600 22.8 / 3.09 % → 22.2 / 1.80 %; no band rose. What
remains is the waves' own motion (large, slow patches near the eye) and the dusk glitter path (the 18:45 near bands, 5–6 %,
as before; v1 has it too).

**Budget** (in-page A/B on the speed pass: one headless page at 2560 × 1600, `?maxpx=5e6`, main's level-0 taps without
the chain and the filtered taps with it switched in place by a temporary uniform, 90 frames each, 6 alternated rounds,
medians): 13:00 frame total +0.03 ms (scene −0.03, the cloud-key pass +0.02: the chain); 18:45 −0.12 ms (scene −0.17,
cloud-key +0.01). Frames of about 5 ms; within the +0.2 ms budget. Before the speed pass the filtered taps saved 0.5–0.9 ms
of scene time, because the old 5 taps × 2 layers missed the cache up the key's elevation axis; the speed pass's single
blended layer took most of that saving itself. Pipelines: +1 compute at load
(`cloud-key-mip`), 0 after the first frame (`stats().pipelines.afterFirstFrame` 0).

## The water's surface (#56 M1, 2026-11-14: render/water-surface.js, render/water.js, sim/spectrum.js FADES, sim/seaField.js)

The owner, 2026-11-14: "our water wave for v2 is not at Ultra-Water level"; "even in the deep water area, v1's wave pattern
looks more real. No need to change the water colour." Widened the same day to port the rest of Ultra-Water (MIT) in four
milestones; M1 is the surface. The plan and its measurements:. The body colour, the
navy past the shelf and the absorption are untouched; the reflections stay broad and steady; v1's short-wave fades are the
owner's accepted shimmer. `?m1=0` is the water before (M5c's fades, recovery and shading), the A/B. Live, `water.m1 = false`
turns the shading off and `water.m1bits = n` keeps only the parts in n (`render/water-surface.js` SURF_BITS).

**What changed:**
1. **v1's short-wave fades** (`sim/spectrum.js` FADES.v1: 0.012 m on the 600 / 85 / 12 m tiles, 0.015 m on the 2.1 m tile, for
   M5c's 0.025 / 0.05). The h0 table only: nothing a frame; the Hs gain keeps the sea's height (tested).
2. **v1's slope gain** (`src/water.js` BAY_SLOPE = 2). v2's one FFT sums the lake's and the bay's sims, so the gain is the same
   energy: √(1 + (k² − 1) × the bay's share of the tile here) (`sim/seaField.js` seaGainsShare, per vertex): on the 85 m tile
   k = 2 (v1's), on the 12 m tile k = 1.5 (v1's 2 there added a quarter to the follow camera's jumps: 60 frames, the fades
   alone 3.45 %, 2 / 2 4.33 %, 2 / 1.5 3.73 %; `water.m1reach = [1e9, 1e9, 2, 2]` draws v1's). 1 on the open lake. Its reach is 2 m of the footprint's minor axis on both tiles (`SURF.boostReach`, the axis the anisotropic sample resolves): past it the waves are unresolved and, seen from the air, the doubled slope's tail tipped single pixels to grazing (a pale speckle over the bay's patches). A boat's eye keeps all of it about 750 m out and some to 1.5 km, so Sail's starts are unchanged (0 pixels moved at Sand Harbor 15:00). Shading only: the pixel's normal (the Fresnel and the glint) and the roughness;
   heights, the CPU surface and the boat are untouched. **Not on the mirror's mean ray** (bit `boostMirror`, off by default):
   with it the reflection's lookups swung with the doubled slope and the jumps at the 12 m start pose rose 0.53 % → 1.86 %;
   without it 0.54 %. The broad, steady mirror keeps its ray; the faces still turn light and dark through the Fresnel.
3. **Dark troughs, bright faces:** v1's modulation transfer (the long waves pile the 12 m and 2.1 m tiles' ripples on their
   crests: × clamp(1 + 2.2 η / Hs, 0.35, 2.2), η from the displacement reads the foam already made, Hs each tile's at the boat
   × its gain here); v1's Smith masking on the mirror (Beckmann Λ, floored at 0.45); the mirror's ray off the pixel's own
   normal where the footprint resolves the ripples (under 2–12 cm; a facet whose own ray dips under the horizon keeps the mean
   ray, or it mirrored the far beach's sand as a tan fleck).
4. **Gust patches and v1's two fine gust ripples: not here.** The spume and wind helper is porting the gust patches (W1); it
   had not merged to main when M1 was built, so they stay with it (v1's two fine ripples are part of its gust look).
5. **Ultra's whitecap foam** (its `bakeTextures.js` FOAM and `OceanSurface.js` foam block, GLSL to WGSL): the lace / billow
   texture baked by a compute pass on the first frame into one more layer of the slope array (256²: the water's fragment stage
   is at WebGPU's 16 sampled textures; a 17th texture failed the pipeline), Ultra's erosion (cover = smoothstep(1.05 − d,
   1.3 − d, pattern) √d: young foam solid, ageing foam thinning to lace), the billows' bump and crease shade, thin foam tinted
   by the water under it, the sun through thin foam, the bubble sheen. The whitecaps keep their own light (under the frame
   **Since 2026-12-01 the whitecaps' pattern is drawn, not read** (`FOAM_PROC_WGSL`, after web-ocean-3d's `FoamPattern.ts`,
   MIT): a domain-warped sheet with ragged holes (0.4 m, broken again at 15 cm) and bubble discs at 15, 5 and 2 cm over a 1 m
   density, in world metres on an integer hash; each scale fades to its mean by the pixel's footprint (sheets 0.06–0.18 m,
   15 cm 0.025–0.07 m, 5/2 cm 0.008–0.022 m), so far caps are the pattern's average; remapped (0.085, 1.3) onto the bake's
   coverage curve (`v2/tests/foam-proc.test.mjs`). Relief = the pattern (holes shaded), slope from screen derivatives, capped.
   The bake stays: the aged foam's streaks, the storm's warp, the shore's foam and the spray mist still read it.
   look's water keep the old flat foam read tan). **Coverage is v1's rule:** v2's fixed onset (J < 0.45) was never reached on
   the lake (the 12 m tile's turbulence stays over 0.6 at wind 4: no whitecaps at any wind). M1 takes v1's: the fold threshold
   J0 is the turbulence's quantile at 0.4 × Monahan & O'Muircheartaigh's W = 3.84e-6 U^3.41 (the CPU's readback of the 12 m
   tile, every 30th read, eased by half), none under 4 m/s of wind, all from 8 (v1's onset). The density is
   (J0 − turbulence) / 0.05, and under M1 the turbulence recovers at 0.1 / s (Ultra's 0.7 suits an ocean whose folds run 0.8
   deep; the lake's run 0.1), so a cap erodes from solid to lace in about half a second. At wind 4 (the follow camera, 13:00)
   0.6 % of the open water's pixels read white (v1 0.1 %: thin streaks; 1.0 × W drew 3.2 %).
   **The turbulence is the 12 m cell's, steepened by the long waves** (`capDensity`, `SURF.longK` 0.25): jS + 0.25 (jL − 1),
   jS the 12 m tile's fold through its world cells, jL the 600 and 85 m tiles'. The long tiles' folds once capped by themselves
   under the same J0: their folds are metres wide and last as long as a crest passes, so at 16 kn they drew 10 m solid white
   slabs with holes, steady in every frame of the Sand Harbor low chase (largest white piece 2,129 px; now about 190 px). The
   foam map's injection (`v2/render/web-ocean/foamMap.js`) takes the same rule. The share the slabs drew goes back to the
   12 m cells (`SURF.foldShare` 0.17 → 0.065): at 13:00, 15.4 kn on the open lake the caps cover 1.67 % of the water over 3 s
   (main 1.60 % with the slabs; 0.28 % without them at the old share), as many small caps instead of a few slabs.
6. **Ultra's crest subsurface** (its k1): 1.6 × the crest's height × (sun · −view)^4 × ((1 − n · sun) / 2)^3, the height as
   η / Hs × 3 m (a lake's crest is a tenth of Ultra's ocean's), × (1 + 2.2 where the crest folds: v1's thin-crest gain), in the
   body's own colour per unit light, against the sun only.
7. **Ultra's glint:** its height-correlated Smith visibility and Schlick over the same slope variance (the mips' moments, the
   screen-space spread, the Cox–Munk floor), α floored at 0.015, rolled off toward 4 × the sky as before; the distribution
   stays v1's Beckmann: Ultra's GGX tails greyed the whole noon sea round the path (the follow camera's near deep water left the
   navy, hue −79° → −84°, `frameLook.page.mjs` failed). Its facet glitter
   (Poisson counts per cell, mean 1) with **the twinkle smoothed**: 0.4 draws a second (Ultra 3), crossfaded, the count's ratio
   capped at 3 (Ultra 300), cells of 4 footprints and up (Ultra 2), weight 0.35 (Ultra 0.6), from 4 m to 30 m out.
   **A cell's count shows in proportion to its mean under 6 facets** (`SURF.glitterFull`, 2026-12-08). A cell is 8 to 16
   footprints along the view and many more across it at a grazing look: a flat block on screen. In the broad low-sun glint
   (09:00 over the marina's, Zephyr Cove's, Ski Run's and Sand Harbor's shallows; the dusk path's edges) a cell expected under
   one facet, so most drew empty (the glint × 0.65) and a few lit (× 1.7, the cap): a patchwork of pale and dim tiles, 4 to
   8 m in the world, fixed to it, redrawn every 2.5 s, and the glint's mean fell to about 0.75. Now no cell spreads the glint
   more than a 6-facet cell does (about 0.075 from cell to cell) and the mean stays 1 (`v2/tests/glint-tiles.test.mjs` on
   the JS twins; `waterSurface.page.mjs`: the 09:00 marina frame with and without the glitter, pixels moved over 6 levels
   1.6 % → 0.001 %). The dusk path's broad edges draw smoother and a little brighter (their dim tiles gone).

   **The sun's glint is gathered into facets** (`sunSpark`, `sparkWave`, `SURF.spark`; the glitter above is now the moon's). The
   lobe's mean over a pixel in a broad low-sun path is 4 to 25 times the roll-off's knee, while a near pixel there expects 0.1 to
   1 facet. Rolled off as a mean, the whole path sat at the roll-off's ceiling: one flat, blown-out white sheet (55,000 px Off
   Fannette at 18:45). Now a world cell of 4 to 8 footprints (turned 0.55 rad off the world's axes) is lit softly with the chance
   a facet falls in it (1 − e^−λ) and holds one spot anywhere in it; a pixel reads its cell and the 3 nearest, so the sparks
   scatter as a Poisson field. One spot a cell held off its edges read as a dot grid in rows: its spacing's spectrum peaked at
   about 600 at the cell's period, now about 10, as noise does. Each spot carries the cell's light × a long-tailed weight
   ((−ln u)^1.5 / Γ(2.5): the 90th percentile spark about 10 × the median's), a radius of 0.10 to 0.26 cell, drawn out along the
   view up to 1.5 × at a grazing look, and lives on its own clock (0.8 / s ± 40 %, rising and fading as 2 sin²), drawing a new
   place as it fades out. The sparks follow the waves: the broad lobe is turned into one 0.55 × as narrow over the pixel's own
   normal, rescaled by the two lobes' means over the resolved slopes (`sparkWave`), so the light sits on the faces turned to the
   sun and the far band breaks into the waves' crests and troughs instead of a smooth cream sheet. A cell expecting 3 to 20
   facets fills evenly. The mean over cells stays the lobe's (`v2/tests/sun-spark.test.mjs`, with the lattice test). Off Fannette
   at 18:45 the path's mean is 4.5 % (High) to 6 % (Battery) under the one-spot cells', its white 2.6 % of the water (3.3 %).

**The phone path** (L2, L3: the lite water) takes all of it, the sun's facets too, but the moon's glitter and the foam
pattern's coarse tap (one tap for two).

**Spectra** ('s method, `node tools/v2-water-m1.mjs spectra`; 1280 × 720, the same crops; v1 / before / after):

| Pose, band | finest octave share | rows share, two finest octaves | patchiness |
|---|---|---|---|
| deep water, 1.6 m eye (cam B), near | 24.3 / 3.0 / 5.4 % (fades alone 9.9 %, all but the slope gain 11.9 %) | 0.67–0.85 / 0.98–0.97 / 0.96–0.97 | 0.28 / 0.82 / 0.65 |
| the same, far | 14.3 / 18.2 / 21.1 % | 0.68–0.67 / 1.00–0.99 / 0.98–0.98 | 0.36 / 0.34 / 0.28 |
| deep bay, 4 m eye, near | 14.2 / 12.1 / 14.7 % | 0.91–0.90 / 0.99–0.99 / 0.93–0.95 | 0.63 / 0.55 / 0.38 |
| deep bay, 12 m eye, near | 16.2 / 16.5 / 18.9 % | 0.91–0.93 / 0.97–0.99 / 0.92–0.95 | 0.61 / 0.72 / 0.57 |
| deep bay, 12 m eye, mid | 23.0 / 32.5 / 27.3 % | 0.85–0.95 / 0.95–0.98 / 0.94–0.96 | 0.37 / 0.50 / 0.55 |

Read: the fades bring back the fine ripples (the 1.6 m eye's finest share 3.0 → 9.9 % with the fades alone); the slope gain
then adds the long waves' light and dark, whose energy sits in the coarse octaves, so the fine share there falls back to 5.4 %
while the fine energy itself stays. The rows share (streaks) falls everywhere (0.97–1.00 → 0.92–0.98), not to v1's 0.67–0.85.

**Flicker** (`tools/v2-flicker.mjs`, 3 s: 180 frames at 60 Hz, 1280 × 720; tstd levels / the share of > 20-level jumps):

| Pose | v1 | before (?m1=0) | after |
|---|---|---|---|
| start-fixed (12 m eye, deep bay) | 17.6 / 4.54 % | 19.4 / 0.53 % | 19.5 / 0.73 % |
| start-low-b (4 m eye, deep bay) | 24.1 / 5.93 % | 23.8 / 1.47 % | 21.6 / 2.39 % |
| the follow camera, 13:00 | 10.5 / 1.62 % | 18.9 / 3.49 % | 19.6 / 5.90 % |
| the follow camera, 18:45 | 8.2 / 0.52 % | 38.9 / 9.14 % | 45.4 / 13.29 % |

Most of the rise is the fades the owner accepted (60-frame runs, before → the fades alone → all of M1: start-low-b 1.45 →
1.99 → 2.31 %, the follow camera at 13:00 ≈ 3.5 → 3.45 → 4.63 %, at 18:45 8.28 → 11.23 → 12.05 %): the shading parts add 7–34 %
over the fades alone. Against before, M1 as a whole: +37 %, +62 %, +69 %, +45 % (measured the fades' own rise at
+50 % and +60 % on the frame before the frame look); at the deep-bay poses it stays far under v1's. At the follow camera v2 was already over v1 before M1
(the frame look's exposure; v1's dusk follow camera is calm at 0.52 %): M1 does not cause that and does not fix it. Ablations (60 frames, jumps; measured with Ultra's GGX lobe before the Beckmann switch where marked *): at start-fixed every
part but the mirror gain 0.54 %*, the fades alone 0.53 %, v1's gain on the mirror's ray too 1.86 %*, the masking off 2.83 %*;
at the follow camera the masking off 7.2 %* (it halves the grazing glints' jumps), the glitter or the foam off no change; at
start-low-b the glint, glitter, slope gain or MTF off each within 0.3 points. Ultra's GGX tails had flattered the metric
(start-low-b 1.61 %, the follow camera 4.84 %) by greying the whole sea; they broke the navy and are out.

**The water's colour.** Where the eye sees the water's body (the deep bay from 12 m, the follow camera at noon) the median
open-water sRGB moves by at most 3 levels a channel (0, 55, 111 vs 0, 58, 111; 0, 55, 113 vs 0, 57, 112; the frame look's navy box 1, 44, 88 vs 1, 44, 89: tested,
`v2/tests/pages/waterSurface.page.mjs`). At a sailor's eye height the water is mostly mirror and M1 changes the mirror on
purpose: at a 1.6 m eye the water reads 7–17 levels darker (median 33, 64, 94 vs 50, 75, 101; at 4 m 32, 73, 111 vs 40, 79, 115; v1
8, 26, 52 and 15, 68, 114), toward v1's darker grazing water: v1's masking and the darker troughs. The bit `mask` is the
switch if the owner wants the old tone there.

**Budget** (`tools/v2-ab-m1.mjs`: one headless page, M1's shading off and on in place, 6 A B B A rounds of 90 frames, medians of
the rounds' differences; the GPU shared with other helpers' goldens and page suites): the Sail start's follow camera at
2560 × 1600 scene +0.024 ms (10 rounds; +0.038 in an earlier 6-round run); wind 4 there (foam on screen) scene +0.11 to
+0.14 ms in two runs (−0.04 in a third: the composite pass, which M1 does not touch, moved as much, so the GPU's sharing is in
these numbers); the phone path L2 (569 × 1231) scene +0.008 ms and −0.011 ms in two runs. Budget 0.25 ms
Mac, 0.2 ms phone. The fades cost nothing a frame. Pipelines: +1 compute at load (`water-foam-bake`), 0 after the first frame;
no allocation a frame (the uniform is 48 B, the threshold's 4096 samples a preallocated array sorted in place).

**Pictures** (git-ignored, `renders/ultra-m1/`): `stacks/*.jpg` (v1 / Ultra's demo / before / after, 960 wide: deep-1m6,
deep-12m, deep-4m, shore (the owner's helm pose), golden-crests, golden-helm, whitecaps-w4, whitecaps-w4-fixed, noon-follow),
`clip-deep-v1-vs-m1.mp4` (10 s, the deep water at a 1.6 m eye, v1 | after). Tools: `tools/v2-water-m1.mjs` (shots, stacks,
spectra), `tools/v2-ab-m1.mjs`, `tools/v2-flicker.mjs --m1bits / --m1reach`.

## The crest glow and the wave body (2026-11-24: render/water-surface.js SURF.crest, SURF.jelly; render/water.js)

Ported from web-ocean-3d (https://github.com/2600th/web-ocean-3d @ 9a165f2, MIT, `LICENSES/web-ocean-3d-MIT.txt`): its
`src/ocean/OceanMaterial.ts` constants (lines 1020-1097), its scattering (2709-2851) and its body and crest blend (3405-3478),
TSL to WGSL. Their crest glow is their own rewrite (Noniv/web-ocean's crest term is a pow-4 lobe, the same as Ultra's k1).
`?crest=0` puts Ultra's k1 back; `?jelly=0` the body before. Bits `crest` and `jelly` in SURF_BITS.

**What the "jelly" is in their water.** Not their spectrum (JONSWAP, as ours) and not their refraction. It is four body terms:
the body's light follows the swell's facing to the sun (`SWELL_RELIEF` 4, centred on the sun's height, on the swell cascade
only, so the body has the big waves' shape and none of the ripples'); troughs darker and faces lighter by height over Hs
(`BODY_TROUGH_CONTRAST` 0.3); the thin upper water carries skylight sideways whatever the sun does (`crestGlow` 0.55 × height²);
and a crest blend after Sea of Thieves (SIGGRAPH 2018) that takes a crest seen toward the light to the scatter hue at the sky's
brightness, over the mirror as well as the body (`CREST_BLEND` 0.6). Together they read as a lit, translucent volume.

**The crest glow.** A Henyey-Greenstein lobe (g 0.72, normalised to peak 1) × a wrapped away-from-sun term (0.45) × Beer-Lambert
through the water the light crossed (0.22 m at the crest to 4.2 m down the face, by the wave's height over the sea's Hs here) ×
the crest's share of the wave × v1's thin-crest gain, in the sun's light (`sunPerp`: none at night, shaded by a storm cell).
Tahoe's own K, and a blue-cyan scatter hue (0.16, 0.64, 0.95), not their teal; the deep navy stays the trough's colour.

**Steady by construction.** Every input is smooth: the long tiles' height (eta), the footprint's mean normal (the mirror's own
steady `slC`), the view and the sun. Wind-driven: none under 1.5 m/s of local wind, full from 7. The lobe puts the glow on low sun
behind the crests at dawn and dusk; at noon the sun sits 70° off the view and the face turns toward it, so the glow is gone and
only the body terms remain (soft).

**The crest's hue at a low sun (fix, 2026-12-16).** The crest blend takes a crest to the scatter hue at the mirror's brightness. Under
a rose or gold sky the day's blue-cyan hue read as blue flecks over the near water (the afterglow at 20:35, 15 m up: 7.0 % of the
near water cyan-blue). With the sun low (`duskW`, none over 12°) the blend goes to the sky's own colour through the thin crest
(the mirror's `skyR` × e^(−K 0.22 m)) instead: 0.6 %, the troughs still navy. Noon is unchanged (`waterSurface.page.mjs`).

**Checks** (the M5 Pro Mac, headless Chrome; `?crest=0&jelly=0` as before):
- Flicker (60 frames, 1280 × 720): dusk into the sun (19:36, cam B, 8 m/s) tstd 13.25 → 13.72 levels, jumps 4.16 → 4.09 %; the
  noon follow camera 11.54 → 11.45, 0.47 → 0.46 %.
- Cost (interleaved ABBA, 120 frames a round, GPU timer medians, main 29bdca6 vs the branch): 2560 × 1600 at 19:36 wind 8,
  6 rounds, 18.67 → 18.90 ms (+0.22); at 13:00 wind level 2, 4 rounds, +0.23; phone L2 (844 × 390 at DPR 3, the lite water),
  6 rounds, 2.82 → 2.86 ms (+0.03). Pipelines 0 added. A first build that carried its own long-wave slope through the
  shader and read the sky LUT again cost +0.7 to +0.9 ms at 2560: register pressure, not the terms' work.
- The phone takes the same terms (all ALU, no texture read).

## A storm's breaking crests (render/water-surface.js stormCapDensity, crestStretch; render/web-ocean/foamMap.js; render/water.js)

Under a storm the whitecaps break along the crests and live in the foam map. The map's injection reads the 12 m tile's folds
through fold cells drawn out `stretch` × along the crests (crestStretch: the across-wind part of the point shrunk), under J0 raised
by `shift`, weighted by smoothstep(z0, z1, η / Hs) of the 85 and 12 m waves (stormCapDensity; `SURF.stormCrest` [0.28, 0.58,
0.085, 3]), mixed in by the storm's outflow (`F.storm.x × F.front.w`, 0 on a fair day). So a cap is a short white line on a crest,
never in a trough. The 600 m swell is left out of η: it is damped apart under 14 m; the 85 and 12 m tiles take the same chop
calm, so the fs's per-point gains cancel in the ratio but for the bay's share.

On the detail water (a desktop or a tablet at L0-L1) the fs draws a storm's caps from the map alone: the bare folds live a
fraction of a second each and flickered as glitter far off. A cap's density is smoothstep(0.2, 1, 1.2 × the remembered foam) ×
(0.55 settled to 0.85 fresh) (`STORM_WATER.capMem`, `capDens`): under 1, so the lace's holes always show, and falling with the
map's 1.7 s half-life, so it erodes from the edge in over about 4 s. It erodes on the baked lace at 0.35 per m (the shore's
white-water rule; far off the lace's mips keep it an even sheen, never specks), and its storm light takes the lace's own relief.
With no map (the lite water, L2-L3) the caps stay few, on the big crests (`STORM_WATER.capKeep`). The marbled residue, the wave
height, the lanes and the streaks are unchanged. Real whitecaps: Monahan & O'Muircheartaigh 1980 (W = 3.84e-6 U^3.41: 2.3 % at the
storm's 12.8 m/s); a bright breaking stage A of under a second, then a decaying stage B of seconds (Monahan & Woolf 1989); 0.2-10.4 s
per event at sea (Callaghan et al. 2012); force 6 "white foam crests more extensive everywhere", streaks along the wind only from
force 7 (the Beaufort scale's sea criteria, WMO).

- Zephyr Cove, the default storm (wind level 3, the sea's wind 12.8 m/s, W 2.3 %), the follow frame, boat box out, 3 frames 1 s
  apart from 6 s: water lifted over 30 levels by the foam 2.71 % before (nearly all the residue) → 4.16 % (1.8 × W; the caps
  0.63 × W); of the water lifted over 70 levels (the caps), 0.84 is still so 0.1 s later (before: 0.67, the bare folds); 22:00,
  lifted over 10 levels (the water's luma about 1): 0.03 % → 1.58 % (`v2/tests/pages/stormCrests.page.mjs`). A calm day draws the
  same frame as before. The rules' twins: `v2/tests/storm-crests.test.mjs`.
- Cost (M5 Pro, headless Chrome, ABBA, the default storm): desktop 1280 × 720, L0, load 3.9-4.6, 10 rounds: the foam map
  (water-sim) +0.064 ms, the scene less its composite +0.007 ms. The phone policy (lite water, no map) 844 × 390 at DPR 3, load
  10-13, 16 rounds: total +0.013 ms, scene +0.006 ms.

## A storm's crest spray (sim/crestSpray.js, render/crestSpray.js, living/plugins/crestSpray.js)

Under a storm (from 8 m/s of the sea's wind, full by 12) or in a gale with no storm (14 to 19 m/s) the breaking caps throw
white spray that lifts off the crest, is carried a few metres downwind and falls back into the sea within a second or two. It
is thrown from the caps the water draws: the foam map (above), never a crest test of its own. An emitter is a 3 m cell of a
world grid within 45 m of the eye (its spray fading out from 18 m: far off a puff is a soft dot over a thin cap); each of its
64 slots is thrown once per 1.6 s from its own random point of the cell, and throws only where the map holds a solid cap
breaking now (freshness over 0.55 to 0.9, foam over 0.4 to 0.8: the water draws a thin cap from about 0.17) and the bed leaves
the chop undamped. So the spray is where the caps are, in proportion to them, and stops as a cap stops breaking while the cap
itself fades on the water for seconds. A puff is a soft white cloud of drops (0.2 m at
the throw, 0.9 m at the end, drawn out 1.6 x along the wind as seen), densest as it leaves the cap; it rises 0.15 to 0.55 m on
sin(pi u^0.6) of its 0.9 to 1.5 s flight, is carried at 1.2 m/s plus 0.2 of the wind (about 3 m at the default storm) and comes
down onto the water under it then (the wave moves on under a puff in flight). Lit as the shore's spray; under a storm 1.2 x the
overcast's grey (the caps are 0.75).

Where: a desktop or a tablet whose water keeps the foam map (`crestSpray` policy and waterDetail); none on a phone, none while
the water draws its lite path, none under Reduced Motion. `?crestspray=0` is the A/B; `__velia.crestSpray.on` switches it in a page.

- Zephyr Cove, the default storm, 15:00, from 6 s (`v2/tests/pages/crestSpray.page.mjs`): the spray covers about 1 % of the
  water below the horizon band; 0.86 of it lies within 24 px of a drawn cap; 0.90 of it is spray again 0.1 s later. Night (22:00):
  a faint lift of about 13 levels over caps of about 10.
- Cost (M5 Pro, headless Chrome, ABBA in one server, `?crestspray=0` against the default, rounds of 120 frames): desktop
  1280 x 720, L0, three runs at load 2.9 to 3.8 (10, 10 and 16 rounds): the toss (water-sim) +0.02 to +0.04 ms, the scene +0.04
  to +0.08 ms, the frame total's median +0.03 to +0.13 ms. The phone policy (844 x 390 at DPR 3, L2): nothing built (no foam
  map, no spray), the passes' deltas the noise, under 0.03 ms.

## The wind lanes held in the water (2026-11-24: render/spume.js laneAt, spLane, laneDrift; render/water.js foam streaks)

**The fault:** fine streaks slid across the water much faster than the waves, "like another plane under the boat", now and then.
They were v1's wind lanes (2.2 m across, 30 m along: they roughen the short ripples and the mirror), and, on aged foam, the
foam map's streaks. Both laid their pattern along the wind by turning world coordinates to it about a fixed point (the lanes
the bay centre, the streaks the world's origin), so when the wind turned by dθ a lane at the boat moved sideways by its
distance from that point × dθ; and the lanes' drift was t × U, so a gust (dU) slid them by t × dU, t being seconds since
load. Measured on the JS twin with the page's own wind at the boat (`windField.sample`, a 0.6°/s shift at wind 9, the
Sail start 565 m from the anchor, 0.1 s pairs): the lanes moved 5.5–6 m/s across the wind and 20–50 m/s along it; 5 km
out, 45–60 and over 100 m/s. Their own drift is 0.03 × U = 0.38 m/s; the sea's peak waves run 4–6 m/s.
**The fix:** each lane set lies along a fixed direction, 10° apart (`SPUME.binDeg`), and the local wind cross-fades the
nearest two (the blend keeps the variance; only across the middle 30 % of each bin, `SPUME.binFade`, so one set is
evaluated over most of a turn and each lies within 3.5° of the wind), so a turn fades one set into the next in place; the drift is the frame's own
integral of 0.03 × the wind (`laneDrift`, `F.spume.zw`), shared by the foam streaks (the foam map drifts at the same 3 %).
After: 0 m/s across, ≤ 0.5 m/s along (the measure's step), at the start and 5 km out. The lanes still lie within 4° of the
wind and stay 30 : 1 stretched (`v2/tests/spume.test.mjs`); the new test fails on the old lanes.

**Off by default (owner, 2026-11-26):** the wind lanes, the aged foam's streaks and the spray mist are off. The owner: the layer "seems detached
from the water waves below, more like wind lines", clearest in the storm. A/B first: `?lanes=0` (lanes off, streaks on) and
`?lanes=streaks0` (both off); the lanes changed the normal-wind frame 2.8 of 255 and the storm's 0.09, the spray mist (`?spray=0`)
the storm's 1.4, so the mist is the layer that most reads as "wind lines" in the storm, and it went off too (`?spray=1` restores it, at any quality level; `mistFlagOf`, `sim/mist.js`). The spume stripes are unchanged. The code stays intact: `?lanes=on` (or `1`) restores the lanes and streaks (`render/windWater.js lanesMode`, the BITS lanes and
streaks); the JS twin and its tests (`spume.test.mjs`) still run the lanes as when on. Off, the ripples keep their mean roughness
(the lane's signed mean is 0; its positive part's mean, `LANE.meanPos` 0.205, stands in for the darkening and the spume).

## The spray mist (storm round 2, 2026-11-24: sim/mist.js, render/mist.js, render/water.js)
In a strong local wind (from 11 m/s, full by 16 m/s: Beaufort 6 to 7, "airborne spray", spindrift past 8) and under the storm's
outflow (0.7 of it from 5–9 m/s of local wind, whatever the day's wind), a fine mist streams off the crests downwind, low over the
water. Folded into the water's fragment, after the aerial read: no pass, no pipeline, no texture.
- **The one wind:** the onset reads the local wind the whitecaps read (`windLocal`, with the storm's foam boost); a gust (the local
  wind over its surroundings, plus the gust patch's weight) makes it up to × 2.4 denser; the wisps drift at half the eye's wind
  under the outflow (`mistDrift`, integrated on the scene clock: `F.mist.zw`), the desktop's second layer at 0.72, so they cross
  and evolve and run far ahead of the waves.
- **The pattern:** the baked foam lace (the slope array's last layer) read at mip 3, where its cells blur into soft blobs, 34 m
  along the wind × 5.5 m across (21 × 3.6 m for the second layer), thresholded into wisps; along the wind's two nearest fixed
  directions 10° apart (the lanes' bins: no sideways sweep on a shift); far, the level follows the footprint and the wisps fade
  to their mean (no sparkle). Denser over the big waves' crests (0.55 of it). One layer on the lite water.
- **The look:** 1 − exp(−density × 0.2 / (|V.y| + 0.3)), at most 0.25 of a pixel: between the wisps the navy stays navy. Its
  light: the sky's and a forward lobe of the sun (bright looking into it), the overcast's grey in the storm.
- **The ladder:** `LEVELS[].mist` 1, 1, 0.5, 0 (L0–L3: half on L2, none on L3); none under Reduced Motion on a live page;
  `?spraymist=0` off (the A/B), `=1` on at any level. A phone has no storm, so on a phone it shows only in a strong fair wind.
- Tests: `v2/tests/storm-track.test.mjs` (none under the onset, the storm's share, the gust; the drift along the wind; the
  ladder, Reduced Motion, the flag; the WGSL takes the JS numbers).

## The swell on the bed it feels (2026-12-08: v2/sim/seaField.js swellDepth, SWELL_FEEL, gainsOver; render/water.js seaFeel)

The long swell's damping (the 600 m tile, `DAMP.swell` 2-14 m) reads the bed's mean over a disc of 16 m (8 taps on a golden-angle
spiral, each clamped to 2-14 m), the disc grown to 1.5 cells where the mesh is coarser; the chop keeps the point's depth, and the
swell dies at the waterline with it. Read at one point, the swell switched from about 60 % to 10 % across Sand Harbor's survey
edge, where the bed drops 4 to 14 m within one 4 m texel along 2 km of shore: a hard seam in the waves between the turquoise
shallows and the deep, and a coarse cell's vertices sliding over that step as the eye moved switched the whole cell. The swell's
gain now moves at most 0.055 a metre over the region (0.224 before; `v2/tests/water-seam.test.mjs`). Land and water past 100 m
read no taps. The phone's lite water keeps the point's depth (its frame time first); the CPU surface follows the drawn variant.
Cost on the M5 Pro, Sand Harbor 18:45, headless, ABBA ×2 at load 16-20: the scene pass 4.45 → 4.87 ms, the frame median
13.4 → 14.0 ms. The bed itself no longer steps there: the 1998 survey's depth wins where it has soundings, and the shallower
fill beside it (the 1:40 shelf, the aerial's sand flats) takes the survey's depth and fades back to its own over 60 m
(tools/terrain/build_tahoe.py `survey_wins`, a screened harmonic of the difference, zero at the shore; the shallows under 2 m
within 30 m of the shore keep their depth). The largest step between neighbouring texels 2-22 m deep is 3.0 m (8.85 m before;
the survey's own steepest there 2.55 m; `v2/tests/sandharbor-bed.test.mjs`), and one point's depth moves the swell's gain at
most 0.041 a metre; the disc still guards any other step.

## The real sea (2026-11-27: v2/sim/spectrum.js SEA_STATES.real, seaWeights st.law; v2/sim/seaField.js; ?sea=)

**The ask:** the Boat view is now a close chase camera (about 1.15 hull lengths astern, 2.7 m up), so the sea no longer needs
its far-camera exaggeration in normal weather or the storm. The row `real` is the default; `?sea=big` is the sea before it,
byte for byte (the A/B).

**The exaggeration removed** (each a factor on the drawn Hs; they multiplied):
- `V1_SEA.hsGain` 1.3 (v1's HS_GAIN) on both sims' targets;
- SEA_FEEL (`V1_SEA.feelLake` 1.3, `feelBay` 2.5) on the place weights, in `seaWeights`, the field's `pointWeights` and its WGSL;
- the `big` row: the lake's Hs × 1.4 and the bay's × 1.6, the spectrum's shape at 60 and 20 km of fetch (the real sims': 25
  and 6 km), the lake's swell clamp(0.18 + 0.055 U, 0.25, 0.9) m at 40 m and the bay's clamp(0.1 + 0.03 U, 0.15, 0.45) m at 30 m;
- v1's tile mix (the 600 m tile × m³, the 85 m × m^1.6, the 12 m × (1 + 0.7 (1 − m))): not a boost, but it put the sea at
  0.6–1.04 × the law (low at 6–15 km of fetch); the real sea's weights split the law's Hs by energy between the two shapes instead.

All in, the default sea is 2.2–2.5 × smaller on the open lake and 4.7–5.8 × smaller in Emerald Bay than `big`. Kept: the fetch map, the
bay's share, the mouth's swell on a rough day, the shallows' damping, the storm's sea (`sim/stormSea.js`: the day's wind ×
1.4, about the outflow's own gain of 1.4–1.55, over the spot's fetch along the day's wind). The storm's whitecap share × 2 went too
(`STORM_SEA.caps` 0): the caps are the fair day's Monahan law at the storm's own wind.
No camera or view scales a height: none was found.

**The law:** JONSWAP's fetch-limited growth (Hasselmann et al. 1973), g Hs / U10² = 1.6e-3 (g F / U10²)^½ (`hsLaw`), capped at
the fully developed sea; the peak from `jonswapParams`. The drawn Hs at the boat is the law's at its fetch within 4 % (tested,
3–15 m/s, 0.5–20 km). The fetch map caps at 20 km; Tahoe is 35 km by 19 km, so the longest fetch is up to about 30 km.

| Wind | Emerald Bay (1.5 km) | Bay mouth (4 km) | Open lake (20 km) |
|---|---|---|---|
| 2.8 m/s (wind 1) | 0.06 m (big 0.33) | 0.09 m (0.31) | 0.17 m (0.59) |
| 5.1 m/s (wind 2) | 0.10 m (0.55) | 0.16 m (0.86) | 0.37 m (0.84) |
| 7.7 m/s (wind 3) | 0.15 m (0.80) | 0.25 m (1.26) | 0.56 m (1.22) |
| 10.8 m/s (wind 4) | 0.21 m (1.11) | 0.35 m (1.73) | 0.78 m (1.67) |
| 15 m/s (a storm's wind) | 0.30 m (1.48) | 0.49 m (2.31) | 1.08 m (2.24) |

The check against the lake: NWS Reno's Lake Wind Advisories for Tahoe forecast waves of 2–4 ft (0.6–1.2 m) for south-west
winds of 10–20 mph gusting 35 mph, and 2–5 ft for 20–25 mph gusting 50 mph (product of 2025-03-26). The law gives 0.65–1.3 m
at 9–15 m/s over 20–30 km. Short fetches are smaller still (Roberts et al. 2019, Water Resources Research: more than 3,000 h a
year of sediment-stirring waves on Tahoe's north and east shores, fewer than 500 on the south and west, under the prevailing
south-westerly).

**The boat** floats on the drawn sea, so her heave and pitch follow it (the page, 30 s after a 20 s settle, big → real):
Sail start wind 2: Hs 0.51 → 0.09 m, heave sd 0.055 → 0.004 m, pitch sd 1.59° → 0.25°; wind 4: Hs 1.08 → 0.21 m, heave sd
0.160 → 0.014 m, pitch sd 2.24° → 0.52°; open lake 7 m/s: Hs 0.64 → 0.38 m, heave sd 0.111 → 0.055 m, pitch sd 1.38° → 0.92°;
the storm at Emerald Bay's mouth: Hs 0.68 → 0.13 m, heave sd 0.086 → 0.016 m. The physics' heel, the speed and the
knockdowns do not move (heel max 19.0 → 19.5° in the storm, speed 3.20 → 3.23 m/s, no knockdowns either way).

**The look:** the open lake still reads alive at wind 4 (chop and whitecaps). Emerald Bay at wind 2 is nearly glassy, and the
storm's spot off the bay's mouth (1 km of fetch along the day's wind) reads almost flat: its crests no longer fold, so
the whitecaps mostly go. A real storm sea needs the open lake's fetch, so the storm moved, not the heights (below).

**The storm's place (same day: `sim/stormSea.js` STORM_PLACE).** A storm is a weather state: it runs wherever the player is (its
cell starts at the eye), and its heights stay real everywhere. Since 2026-12-01 the Weather menu's Storm never moves the boat: picked
in Emerald Bay it builds over her there (wind, sky, rain, lightning), and the bay's short fetch gives a small, real sea; no open-lake
sea is faked in a bay (`tests/pages/stormHere.page.mjs`). The 2026-11-27 move to the open lake is gone. The spot at (11000, −19000),
468 m deep, with 16–22 km of fetch for a day's wind from 180° to 250°, stays for the fixed poses:
- the storm golden (`v2-storm`), the stormWater page and `tools/v2-storm.mjs` (follow, dusk). The rainbow golden, cam E
  (stormMouth) and the cell's cam L poses stay: they frame the sky and the mouth, not the sea.
At the spot at 18:25 the day's wind is from 200°: at wind 2 the storm's sea wind is 8.8 m/s, Hs 0.63 m; at wind 3 (the
default) about 12 m/s, Hs about 0.9 m: NWS Reno's 2–4 ft. From the default close view the wind-3 storm reads as one (a dark,
steep sea, whitecaps, rain); wind 2 reads rough but milder. stormWater's navy lock still holds there (6, 15, 24 against v1's
5, 8, 17). windWater's local-wind whitecap check moved to the same spot at wind 2: at wind 3 the gusts and lulls stay over the
caps' 4–8 m/s onset (0.008 % of the water changes), at wind 2 they cross it (2.2 %).

## The sea state: a bigger, longer sea (2026-11-24: v2/sim/spectrum.js SEA_STATES, seaRows; ?sea=)

*Superseded as the default by the real sea above (2026-11-27); `?sea=big` keeps it.*

**The ask:** waves as big as web-ocean-3d's, at least on the open lake, bigger in the bay too, and a boat that clearly rides up
and down. v1's sea is a lake's physical fetch-limited sea (the fetch law × 1.3, its JONSWAP peak from the fetch), short and
low for a 7.3 m waterline: at 7 m/s Hs 0.73 m, Tp 3.3 s on the open lake, 0.41 m and 2.1 s in Emerald Bay. The competitor's
default sea (web-ocean-3d `DEFAULT_UI_STATE` 11 m/s, `peakWavelength` 40 m, gamma 3; its JONSWAP with `youngSeaGain`,
integrated) is Hs 1.49 m, Tp 5.1 s; its 9 m/s, 34 m preset 1.22 m, 4.7 s. The owner's goal wins over the lake's physics here.

**What changed (the row `big`, the default; `?sea=v1` is the sea before, byte for byte):** v1's place weights stay (the fetch
map, the bay's share, SEA_FEEL, the shallows' calm), so the sea still differs by place; only the two sims' tables change.
- The lake's wind sea takes the spectrum shape of a 60 km fetch (Tp × 1.33) and 1.4 × its Hs; a long-crested swell rides on
  the lake's table along the wind, Hs = clamp(0.18 + 0.055 U, 0.25, 0.9) m, peak 40 m (5.1 s), gamma 3.3. It lives in the
  600 m tile, so the open lake gets all of it, a bay's lee little (v1's m³ on that tile) and the shallows none (v1's damping
  under 14 m).
- The bay's wind sea takes a 20 km shape (Tp × 1.5) and 1.6 × its Hs, with its own shorter swell (clamp(0.1 + 0.03 U, 0.15,
  0.45) m, peak 30 m, inside the bay sim's 85 m band): waves the hull rides over rather than bridges.
- The two rows of each table are one build (power spectra add: buildH0 sums the rows on the same draws, no extra cost); the
  swell's scale makes the rows' variances stand as their Hs², and each table's gain takes the pair to its combined target.
- The shore's trains take the bay sea's period (shoreParams `shapeKm`: the 20 km shape) and the spray its Hs, so the shore
  break grows with the sea; their amplitude already reads the drawn sea's Hs.

Hs and Tp of the composed table at the boat (4σ over the displacement tiles; Tp the energy peak of its 1-D spectrum), v1 → big:

| Wind | Emerald Bay (fetch 1.5 km) | Bay mouth (4 km) | Open lake (20 km) |
|---|---|---|---|
| 3 m/s | 0.17 m, 1.6 s → **0.35 m, 2.4 s** | 0.19 m, 1.6 s → **0.38 m, 2.4 s** | 0.33 m, 2.6 s → **0.64 m, 4.9 s** |
| 5 m/s | 0.29 m, 1.8 s → **0.54 m, 2.7 s** | 0.45 m, 1.8 s → **0.85 m, 2.7 s** | 0.54 m, 3.0 s → **0.83 m, 4.0 s** |
| 7 m/s | 0.41 m, 2.1 s → **0.74 m, 3.1 s** | 0.63 m, 2.1 s → **1.15 m, 3.2 s** | 0.73 m, 3.3 s → **1.12 m, 4.5 s** |
| 9 m/s | 0.52 m, 2.4 s → **0.93 m, 3.4 s** | 0.82 m, 2.4 s → **1.46 m, 3.4 s** | 0.93 m, 3.6 s → **1.41 m, 4.9 s** |
| 11 m/s | 0.64 m, 2.4 s → **1.13 m, 3.6 s** | 1.00 m, 2.4 s → **1.76 m, 3.6 s** | 1.12 m, 4.0 s → **1.70 m, 5.2 s** |

**The boat feels it** (the page's own sail, 60 s after a 20 s settle, the pilot on and the crew's trim, `?sea=v1` → default; heave
from the float, pitch and the waves' roll in degrees, sd / max):

| Where, wind | Drawn Hs at the boat | Heave sd / max (m) | Pitch sd / max | Waves' roll max | Heel max (physics) | Knockdowns (warnings) | Speed |
|---|---|---|---|---|---|---|---|
| Sail start, the default wind (level 3) | 0.38 → 0.67 m | 0.037 / 0.105 → 0.080 / 0.226 | 0.99 / 3.0° → 1.23 / 4.1° | 4.9 → 6.4° | 8.6 → 8.7° | 0 (0) → 0 (0) | 3.98 → 3.99 m/s |
| Sail start, level 4 | 0.52 → 0.91 m | 0.069 / 0.201 → 0.142 / 0.427 | 1.27 / 4.8° → 1.41 / 4.3° | 4.9 → 6.1° | 46.6 → 46.6° | 0 (4) → 0 (4) | 3.07 → 3.06 m/s |
| Open lake (20 km fetch), 7 m/s, broad reach | 0.74 → 1.12 m | 0.132 / 0.439 → 0.218 / 0.608 | 2.28 / 7.2° → 2.71 / 7.7° | 6.0 → 6.2° | 2.4 → 2.5° | 0 → 0 | 3.08 → 3.06 m/s |
| Open lake, 10 m/s, beam reach | 1.05 → 1.60 m | 0.210 / 0.807 → 0.359 / 1.20 | 2.33 / 7.1° → 2.64 / 7.8° | 11.5 → 12.8° | 23.1 → 21.9° | 0 → 0 | 3.39 → 3.33 m/s |

The heave about doubles; pitch grows less (the hull already followed v1's 85 m tile's slopes; the swell's are gentler); the
physics' heel, the knockdown watch and the speed do not move (the waves' roll is drawn on top of the heel and never feeds the
watch; the surge from the slopes averages out). The kayaks at the kayaks golden's start (60 s, 14 out): levels 3 and 4,
v1 0 and 1 capsizes (an Eskimo roll), the big sea 0 and 0, no contacts. The cameras: the Boat view follows only the slow part
of the heave (tau 2.5 s, the bob capped at 0.18 m) and never the pitch or roll; since 2026-11-25 it also reads the speed, the surf cue,
the heading and the lean's heel slow (v2/sim/boat.js CAM_SLOW: 3, 3, 2 and 2 s critically damped low-passes): the raw speed surged
±0.7 m/s with each wave and pumped the speed camera's lens 0.4–0.8° at the waves' period, so the sky far from the frame's centre
shook 4–6 px at 720p while the horizon held (the owner's "shaking sky"; v2/tests/follow-steady.test.mjs, v2/tests/pages/skySteady.page.mjs); since 2026-11-25 the Helm view holds the
horizon as a sailor's eye does (v2/sim/steadyCamera.js HelmHorizonCamera, replacing the auto-steady that kept 30–60 % of the
hull's heel and pitch): the view keeps 20 % of the hull's pitch and 15 % of its heel, each low-passed over 2.5 s, and the eye's
wave bob is taken out to ± 0.15 m; the cockpit, rigid with the hull, heels and pitches in the frame against the still horizon,
and a gust's heel leans the cockpit, not the world. On the live page at 16 kn of wind (16 s, 1280 × 720, the trend out) the
horizon's height went from sd 3.05 px (pp 12.8) to 0.38 px (pp 1.8) on the open lake and 2.62 → 0.20 px in Emerald Bay, the
view's roll from sd 0.76° (pp 2.7°) to 0.15° (pp 0.65°) and 0.65° → 0.18°, while the bow still moves 46–58 px on screen
(v2/tests/helm-horizon.test.mjs); Reduce Motion holds it steadier
still (8 % and 6 % over 3.5 s, the bob out to ± 0.22 m). The phone draws the same sea (the lite water
skips only the 2.1 m ripples).

**The settle (fix, same day):** a capture's 20 s settle runs the boat's clock ahead of the waves', so she sailed over one held
moment of the sea; on the big sea's back slopes the surge held her astern (−1.7 m/s at the first frame). The settle now skips
the sea's surge and orbital current (v2/sim/boat.js `settle`); the moving sea meets her at the first frame.

## The shore: breakers, swash, wet sand, spray (#56 M3, 2026-11-14: sim/shoreField.js, render/shore.js, render/water.js; tools/v2-shore-bake.mjs)

Ultra-Water's shore (MIT, Humpalumps; `src/water/shoreMap.js`, `OceanSurface.js` SHORE_GLSL / shoreWaves / SWASH_GLSL, `Spray.js`),
ported to v2 on a lake's numbers. `?shore=0` is the water before (the A/B); `__velia.shore.on` switches it in place.

**The bake (offline, deterministic).** `node tools/v2-shore-bake.mjs` samples v1's heights (= v2's `terrainHeight`) at 2 m over the
bay's 2 m box (x −2304…3328, z −1792…1792 m: 2816 × 1792 texels), then Ultra's steps on that grid: the exact distance transform
(Felzenszwalb), islets under 256 m² flooded, the travel time τ from the waterline by fast sweeping (first-order Godunov, seeded at
the bilinear waterline, signed on land), two box blurs, the front's direction −∇τ, its coherence and curvature, and the ray tube's
amplitude exp(G/2) marched offshore. Two differences from Ultra's ocean: **two travel times**, for fronts of speed √(g min(d, D))
with D = 0.35 m and 2.5 m (a lake's wind waves, Tp 1.2–3 s, feel the bed only in the last metres; the shader mixes the two by the
wave's own period so the offshore wavelength is the deep-water one); and the bed's slope β (over ≈ 6 m) for the breaker's type
and the run-up. Kept only in 32 m tiles that hold ground between −3.6 and +1.25 m: 1,362 tiles of 19,712 (1.39 km²). The file
`v2/assets/shore/shore.vsf.gz` (every plane 2-D predicted in its tile, gzip 9): **650 kB**; streamed after the first frame (a capture
primes it), one storage buffer on the GPU (2.94 MB: the water's fragment stage is at 16 sampled textures). Re-run the bake after any
change to the bed; `--check` compares a re-bake with the committed file byte for byte.

**The breakers (the water's vertex and fragment stages).** Two trains (Ultra's: the second at 0.45 of the amplitude, 1.28 × the
frequency) at phase ω(τ + t) plus a noise along the coast, the local wavenumber ω / √(g min(d, g/ω²)); Tp from the wind's fetch
(JONSWAP), the amplitude the significant wave of the drawn sea here (the FFT tiles' Hs at the boat × the sea field's gain, before
the depth's calm, × 0.5) × the coast's exposure to the wind (a lee shore keeps 0.12: a lake's lee shore laps) × slow sets (0.55–1) ×
the ray tube × Green's law from 0.06 L0. Capped at **a ≤ 0.42 d**; breaking where the free wave reaches 0.85–1.25 of that limit
(the sections early or late each cycle: peeling), the breaker's type by the surf similarity ξ = β / √(H / L0) (Battjes 1974):
spilling on a flat beach, Ultra's plunging lean for 0.5 < ξ < 3.3, surging on rock (no whitewater). Ultra's Gerstner push with its
pinch budget (no fold), the lip's glow against the sun. The FFT's chop still dies under 2 m (v1's calm); the trains fade in shoreward
of 3.5 m. Vertices take the displacement where a cell resolves the wave; past that the fragment's slopes carry it and an
unresolved slope becomes roughness (steady, no flicker). **A calm day laps:** the whitewater fades in over 3.2–5.2 m/s of wind and
needs a 5–10 cm amplitude, so wind 1 gives none anywhere (tested); wind 4 on an exposed beach gives a shore break.

**The foam** is M1's: the breakers' whitewater riding shoreward with the bore (Ultra's two-phase flow map), the lace left in the
surf zone drifting in, the swash's bore line and the waterline's edge, all on M1's baked foam pattern and its shading, so the shore's
foam and the whitecaps match. **The swash and the wet sand:** the water's mesh is lifted onto the sand where the run-up reaches
(Stockdon et al. 2006 eq. 19 × 0.75: a typical swash, 2–60 cm), the film runs up in 30 % of the period and drains in 70 % (Ultra's
profile, its bore line on the way up); behind it the sand darkens (× 0.58, a film of water; glossy just after the backwash) and dries
over 5 s. The terrain pass is untouched: the darkening is the water's premultiplied alpha over the drawn sand. **The spray:**
Ultra's stateless breaker spray from emitters baked in the surf zone of gentle, clean beaches (25,039; the loader jitters one a
marked texel), only from 8.5 m/s of wind (full at 12) on breaking crests over 9 cm, within 160 m, the nearest 32 tiles (≤ 12,288
billboards; ≈ 200–330 at the head beach at wind 4); one pipeline, built at load, not drawn otherwise.

**Cost.** The CPU picks the kept tiles in range (1.4 km) and in the frustum each frame (≈ 0.05 ms, no allocation) and writes the
params (640 B); with none, the on word is 0 and both stages skip the whole shore in one uniform branch: **0 ms off-shore**. A pixel
off the band (deeper than 3.5 m, or land over 1.2 m) skips it on its depth. The phone's lite water draws one train, no lean, lace or
spray. The numbers: § Budgets below. New pipelines: 1 (the spray), at load; nothing built after the first frame.

**Not done (M4 or later):** the boat does not feel the trains (the keel draws 1.6 m; the breakers stand in 0.1–0.6 m of water); the
terrain's own wet-sand albedo (the water's alpha darkens it instead); the open lake's shores outside the bay's box.

### Budgets (#56 M3, measured 2026-11-14 on the M5 Pro Mac, headless Chrome, `tools/v2-ab-shore.mjs`: the shore off and on in place, 6 A B B A rounds of 90 frames, the median difference; the GPU shared, ≈ ±0.2 ms of noise: the composite, which the shore never touches, moved by as much)
| Pose | Size | off → on (frame) | scene pass Δ | Budget |
|---|---|---|---|---|
| the head beach, wind 4 onshore, 45 m off (spray on) | 2560 × 1600 | 13.44 → 13.99 ms | **+0.21 ms** | ≤ 0.9 ms |
| the Sail start (follow camera, shores far) | 2560 × 1600 | 15.38 → 15.14 ms | +0.17 ms | ≤ 0.9 ms |
| phone L2 (lite), the head beach | 569 × 1231 | 2.24 → 2.25 ms | **+0.016 ms** | ≤ 0.3 ms |
| phone L2, the Sail start | 569 × 1231 | 5.09 → 5.54 ms | +0.09 ms (noise: the composite +0.06) | ≤ 0.3 ms |
| the open lake (no kept tile within 1.4 km in view) | any | the on word 0 | 0 (one uniform branch) | 0 |

The field's buffer: 4 MiB made at load (2.94 MB of it filled when the file lands); the CPU's tile pick ≤ 0.05 ms a frame.

## The wake and the spray (render/wake.js, sim/wake.js, sim/spray.js)

v1's wake (`src/boat/wake.js`, `src/water.js` § M10) and bow spray (`src/boat/spray.js`) on v2's engine. The physics is
the shared sim's as it is (`src/sim/boat/wakePhysics.js`: the Kelvin laws, `TRAIL_DT` 0.25 s, `TRAIL_N` 96, the CPU
impulse sum the test compares with); the drawing is ported to WGSL.
- **The track** (`sim/wake.js createWakeTrack`): v1's `update` and `pushImpulse`: every 0.25 s of sim time the transom's
  point, its time, its speed and heading and the impulse's strength (v1's `amp · (U/3)²`, nothing under 0.6 m/s). The shared
  ride steps it (`src/sim/boat/ride.js` calls `wake.update` as v1's does: `createBoatSim({ wake, makeSpray })`), so a
  capture's 20 s settle fills it on the sim clock. `pack()` writes the transom now and the impulses newest first, relative
  to the boat (f32 keeps millimetres), into a buffer made once.
- **The Kelvin map**: as v1's, a boat-centred f16 map (height, ∂h/∂x, ∂h/∂z) recomputed every frame from the
  track: each impulse a stern trough and a bow crest one waterline length ahead, `η = ±amp·τ·dt/r² · exp(−k·rc) · cos(k·r)`,
  `k = gτ²/4r²` (rc 0.8 m, r0 0.6 m). Its stationary phase is the Kelvin pattern: the transverse waves at 2πU²/g, the
  divergent crests, the 19.47° arms, bent on a turning track. 256² over 128 m (0.5 m: v1's 512² was 0.25 m; the hull's
  cutoff leaves nothing under ≈ 2.5 m, so 5 texels a wave), 192² on the phone set. One compute dispatch; the 97 points
  read once a workgroup into shared memory.
- **The foam map**, made from the same track instead of v1's feedback map: v1 stamps the transom's swept segment and a bow
  band each frame, decays (foam 6 s, the disturbed water 14 s) and blurs (5 taps: σ² grows 0.09 m²/s). v2 evaluates that
  history directly: at each texel the nearest segment of the transom's path, its age, and a band across it blurred by a
  Gaussian (σ² = 0.2² + 0.09 × age m²), decayed at v1's 6 s (foam) and 14 s (the slick). The band was fitted to v1's own
  foam map, read back from its GPU at the Sail start (2.95 m/s): along the track 1.00 / 0.92 / 0.81 / 0.73 / 0.51 at
  0.5 / 2 / 4 / 6 / 10 m, across it 5 m aft 0.75 / 0.59 / 0.25 / 0.055 at 0 / 0.5 / 1 / 1.5 m; the fit is a foam band
  0.27 of the beam each side (0.85 m), the slick 0.35 (1.1 m), and nothing beside it (v1's bow band leaves none behind
  the transom in that map); the test holds the twin to v1's numbers within 0.07 along and 0.1 across. No history, so
  no 1,200 GPU passes in a capture's settle, no smear as the map scrolls, the same frame at any frame rate. 512² over
  256 m (0.5 m, v1's), 384² on the phone; texels outside the strip's box (from the CPU) write 0 at once.
- **Snapped**: both maps sit on whole texels of a world grid (a field recomputed on a moving grid crawled).
- **The water's read** (`render/water.js`, its wake block; group 2, bindings 8–9, after the night's 4–7: the two maps in one storage buffer, four f16 a texel, read with a bilinear tap by hand, because the water's fragment stage already samples 16 textures, WebGPU's limit): the Kelvin slope bends the normal and
  the mirror's ray (the slope fades out between a 0.6 and 2 m footprint, before it aliases); the slick (v1's `slickAt`,
  its edge torn by noise along the track) damps the short cascades' ripples by v1's share (`gustResponse` of 5, 0.9, 0.2 m;
  none on the 600 m swell), so the trail reads as a calm lane; the strip as v1's `foamVisible` (lanes 0.6 × 7 m, a speckle,
  thresholded by the strength: churned white at the transom, lanes, then specks, ragged edges; MaterialX's 2-D Perlin
  noise, which v1's TSL `mx_noise_float` is); the bow wave's white roll analytic from the boat's pose
  (v1's `kelvinAt`), from 1.3 m/s, full by 3, on the hull mesh's own waterline plan (`BOW_FIT`: the half-breadth rises as
  1 - (1 - x)² from the stem; v1's sqrt plan stood 0.2-0.25 m off her forward sections, and the roll read as a glow apart from her with a
  dark gap); below it, from 0.6 m/s, the slow bow's lace (`BOW_LOW`): torn tufts in a band 0.4 m wide at the stem, 0.14 m at 26 % of
  her length, at most 0.42, handing over to the roll by 1.3 m/s, so the white at her bow has no speed gap between the contact ring
  (render/heroContact.js) and the roll. The lace, the bow's peel and the lee lanes read their noise in the water's own frame: a
  point's distance aft of her stem minus the distance she has moved along her heading (`sim/wake.js createTravel`, summed on the CPU
  each frame, the uniform's `dims.w`), so a tuft stays put as she passes and nothing jumps when she speeds up (a speed x time term
  moved every tuft by t x dU). The slick is read only where the trail is (v1 read its noise everywhere: with no rough water its torn
  edge alone lifted calm patches up to 14 % over the whole lake). The wake's foam is v1's albedo 0.9 under the sky and the sun, shaded by the normal (the
  whitecaps keep v2's 0.55). Without a wake (`?boat=0`) the same functions return nothing; with `?nowake=1` the maps run
  and read as off.
- **The lanes' frame** (fix(v2), 2026-11-27: `sim/wake.js createLaneFrame`, `render/wake.js wakeLanes`): the strip's lanes and
  the slick's torn edge are noise along and across the track. v1's formula took `dot(xz, heading)` on the world position, so the
  frame turned about the world origin: 11.8 km out (South Lake) a heading wobble of 0.002° a frame moved the lanes 0.4 m, and the
  strip behind the stern re-shuffled every frame (a phone at 30 fps showed a flashing grey wedge). The frame now turns about the
  boat: the offset from her in the heading's frame plus an origin that follows her own moves (`WakeU.lane`), so the foam stays in
  the water on a straight course and a turn swings a point only by its distance from her; a jump past `WAKE.maxSegM` restarts it.
  Measured on the phone profile (L2, MSAA 1, 844 × 390 at DPR 3, 30 fps, 7–9 kn under the gennaker), the mean frame-to-frame luma
  change in a box on the strip: 48.3 → 26.7 at South Lake (open water beside it 11.0); unchanged near the origin (20.1 → 20.5).
  The rest is the strip's real motion and the phone path's half-rate water step (`levers.simEvery`: 23.6 with the sim at full rate).
  `tests/wake-lanes.test.mjs`.
- **The spray** (`sim/spray.js`, v1's flight line for line, v1's seeded generator: nothing under 15 kn, a burst when the
  bow drops, a slam's sheet and a surf's low sheet from v1's thrill cues, the drops dragged toward the deck wind): 640
  drops, uploaded only when the flight changed, drawn only when some are in the air: thin streaks along the motion relative
  to the boat (v1's `SPRAY_LOOK`: never wider than 0.008 rad, never longer than 0.25 rad, faded near the eye), lit by the
  frame's sky and sun with the backlit glint, blended after the sky (they write no depth).
- **What differs from v1**: the foam map computed rather than accumulated (the test checks the decays and the widths);
  the slick only on the trail; the prop wash drawn along the prop point's history (§ The engine and the ground tackle); the Kelvin
  map at 0.5 m instead of 0.25 m; the wake's height is not drawn into the mesh (v1 neither: slope only; only the player's hull lifts
  and dips the mesh at her side: the boat note's § The water at her hull); the boat is not in the
  water's mirror (M3's limit, as before). Heel moves nothing in v1's wake either; speed scales every part (the impulses
  with U², the transom's stamp from 0.6 to 3 m/s, the roll from 1.3 to 3 m/s, the spray from 15 kn).
- **URL rows**: v1's `?nowake=1` and its knobs `?wake_amp= ?wake_rc= ?wake_r0= ?wake_bow=` (v1's table, read through
  `SHARED`). `__velia.wake` exposes the track, the spray and the stats (points, map sizes, drops in the air, uploads).
- **Pipelines**: +3 (the two maps' compute pipelines, the spray's draw), built at load; 0 after the first frame. The two
  dispatches run at the end of the `water-sim` pass (nine of the frame graph's ten timed passes are used; the tenth stays free).

### Budgets and checks (the wake, measured 2026-11-13 on the M5 Pro Mac, headless Chrome)
The GPU was shared with three other helpers' captures all afternoon (frame totals 12–30 ms where M5d read 5–9 ms), so
the A/B runs in one page: the wake on and off (`__velia.wake.set`, off = `?nowake=1`'s frame) in alternating 40-frame
blocks, 16 pairs, the median of the paired differences of the per-frame GPU times.

| Budget | Target | Measured |
|---|---|---|
| GPU 2560 × 1600 (`maxpx=5e6`), the Sail start at 13:00 | ≤ +0.6 ms | **+0.36 ms** frame total (water-sim +0.19: the two maps); on main's parity sea, night and storm; the run before them read +0.30 |
| GPU 390 × 844, the phone set (192² / 384² maps) with the hands | ≤ +0.3 ms | **+0.03 ms** frame total (water-sim +0.09); the run before read +0.19 |
| Pipelines | 0 after the first frame | +3 at load, **0** after the first frame |
| Sampled textures | WebGPU's 16 a stage | **0** added: the water's fragment stage was full with the night's maps, so the two maps live in one storage buffer (four f16 a texel) read with a bilinear tap by hand |
| Allocation a frame | none | the points, the uniform and the spray's drops packed into arrays made once; `writeBuffer` with offsets |
| CPU | – | the track's step and pack: 97 points; the spray's flight: 640 drops (v1's loop) only while any are in the air |
| Flicker (`tools/v2-flicker.mjs`, the follow pose, the water band outside the boat's column) | no regression | on the parity sea, 13:00 **9.33 / 3.02 %** vs 9.32 / 3.02 % with `?nowake=1` (before it: 7.39 / 2.23 % vs 7.41 / 2.23 %; 18:45 15.17 / 4.18 % vs 15.20 / 4.18 %) |
| Determinism | `--twice` 0 px | **0 px** on all 24 frames (after main's film-clock fix) |
| Bundle | – | `index-*.js` 513.2 kB raw / 188.4 kB gzip with the front door's chunk (the wake's modules ≈ 25 kB source) |

Goldens re-blessed on the wake branch over main's (the boat's frames, for the owner to judge): `v2-sail-13`,
`v2-sail-20`, `v2-sail-wind`, `v2-sail-phone` (the Kelvin crests move the mirror's cloud patches round the boat: 13 % of
its pixels), `v2-hud-full`, `v2-hud-calm`, `v2-home`, `v2-storm`, `v2-rainbow` (the strip behind the boat); the other
15 unchanged.

**The strip's visible length** (after the sailing parity, both boats 5.7 kn at the 13:00 start): with v1's map and
v1's `foamVisible` exactly, v2's white strip ended ≈ 3 m behind the transom where v1's reads white for ≈ 10 m. v1's foam
colour sits far above white in its HDR, so its thin partial foam reads as solid. A bias of 0.6 on the threshold
(`WAKE_FOAM.bias`, fitted on the above-stern and 21 kn frames) gives v2's strip v1's length; past ≈ 10 m v1's trail is
its slick reflecting bright cloud, not foam.
