# v2 notes: Plan (the chart's routing)

## "Where to?" (2026-11-25: ui/chart/mapUx.js, ui/chart/liveChart.js `whereTo`, `closeCard`)

The map's top bar is the way to pick a destination, with no new element or words. Owner, 2026-11-25: "the bar only keeps these two ...
a sailor should always be able to find the birthplace to explore, and anchorages to rest"; "on the map you can show other stuff when zoomed
in; no need to remove them".

**Always visible:** birthplaces and anchorages draw at every zoom, the overview and the home card's chart too (`KINDS.anchorage` is zoom
class A like the pin: the glyph and its tap never drop; the anchorage's name stays class B and drops when the view is wide or crowded).
Every other point (named places, hunts' corners, buoys, channel, barges, Tessie's water) is unchanged: it appears as you zoom in.

**The bar is exactly Birthplaces · Anchorages** (Regatta adds Races; no All, no Marks, no Wildlife, no Your wake chip). A tap on a chip shows
that kind alone (it lights) AND opens the EXISTING card of the nearest point, **Sail here** first (`nearestOf`: nearest to the boat; on the
start screen the current start; else the map's centre; the point she is at and a pin past the paper are left out; a point out of view is
glided to). One more tap on Sail here sails there. A second tap on the same chip is the next nearest (wraps). **The normal view returns when
the card closes** (Esc, a tap on the water, the card's own close, Sail here): `closeCard` calls `uxApi.cardClosed()`. At the start screen
and in Cruise the card keeps its own first action (Set as target / Anchor here), as Sail here is Sail's only; Races opens a race pin's own
card (Race here). The phone keeps its round Layers button; it opens the same two chips (two chips do not fit inline beside the zoom buttons
and the Coach's tooltip).

The wake is always drawn; The chart keeps the last 3 voyages; Setup has no Forget.
Tests: `v2/tests/map-ux.test.mjs` (the bar by mode, only three kinds in a chip, no point removed, pin and glyph shown and hit at every zoom,
`nearestOf`), `v2/tests/pages/mapUx.page.mjs` (the chips, the overview, the card, the cycle, the close by Esc and by the water, the wake,
the phone), `mapCard.page.mjs` (the Regatta bar; the view returns after the card).

## The map moves at its edge (2026-11-28: ui/chart/edgePan.js, ui/chart/liveChart.js, ui/chart/mapUx.js; src/core/features.js chartEdgePan)

When the mouse rests at the map's boundary, the map moves that way, as a strategy game's map does. Drag, the wheel about the cursor,
the keys and the chips are unchanged. A desktop with a mouse or trackpad only (`chartEdgePan`: input not touch, form desktop; a finger
has no hover, a tablet's map takes a finger's targets). No URL flag.

- **The band:** 32 px inside each edge of the free map. Deeper is faster: linear from 30 % of full speed at the band's inner line to
  900 px/s at the very edge; the corners combine.
- **The delay:** 0.15 s in a band before it moves, then a 0.25 s ramp to full speed, so a pointer passing through a band on its way to
  a control or the panel moves nothing.
- **Armed by a move:** after the pointer has moved 6 px on the map (or crossed its middle) since it came onto the map or last pressed.
  A menu opened with the pointer resting at an edge, or a click on a pin near the edge (its card opens there), does not scroll until
  the hand moves again. (The first version armed only from the middle: a hand coming in from outside the window never armed.)
- **Resting:** the frame loop steps the pan every frame, so a pointer that stops in a band keeps the map moving.
- **Outside the window:** a pointer that leaves the window past an edge of the map (the band it left through, else the nearest edge
  within 120 px for a fast flick) keeps the map moving that way at full speed, as a strategy game's map does, until the pointer comes
  back into the window anywhere. (The first version stopped on leaving the canvas, and a hand thrown at the edge usually overshoots
  out of a window that is not fullscreen.)
- **Stops at once** when the pointer is on a control, a card, the panel, the plate or the lake fact, comes back into the window, a
  button is held or pressed (a drag, a pinch, a click), Esc is pressed, the window loses focus or is hidden, or the map reaches the
  paper's edge.
- **The west edge** is the always-open panel's right edge (the chart's left inset, 300 px): its band runs 32 px into the map from there,
  with the same delay and arming, so a hand crossing it on its way to the panel moves nothing. The window's left edge is the panel's,
  so leaving the window there pans nothing.
- **The cue:** while the map moves, a small cream chevron with a navy outline is the cursor, pointing to the edge; the cursor's reading
  hides. No new element.
- **The crosshair's lines are gone:** the full-width hairlines, their edge ticks, the ring and the eased lag (they sat in the bands
  and trailed a map moving under a still pointer). The reading stays beside the pointer with no lag (bearing and distance from the
  boat over the position; within 22 px it reads that point); the system crosshair stays the pointer at rest.

Tests: `v2/tests/edge-pan.test.mjs` (the bands, the delay and ramp, the arming, the stops, the panel open and out, the cue, the policy),
`v2/tests/map-ux.test.mjs` (where the reading sits), `v2/tests/pages/mapUx.page.mjs` (none beside the open panel or over a chip; east at
the right edge after the delay with the chevron; west at the panel's edge; a hand crossing to the panel moves nothing; the reading; none on the
phone), `sailHere.page.mjs` (the panel stays open at 300 px).

## Sail here from the chart (2026-11-25: ui/chart/liveChart.js, ui/sail.js, ui/chart/mapBoat.js)

Plan is not a mode and adds no UI: it is the live map's routing in Sail, in the chart page's own design (its base map and engraved
style, its card, its controls, the panel's navy, cream and amber). A click on open water, or on a place, opens the map's existing
one-action card with **Sail here** first (Set as target after it; on a finger device Sail here takes Set as target's place on the water's card, so the card fits the phone's box): it sets Sail's mark and puts NAV on it (`chartTarget.sailHere`:
the mark's 2 m rule, then `navToMark`), and the boat sails there under the open map, routed by NAV's own pilot (`sim/autoNav.js`:
the navigator on the whole-lake chart, off land and shoal). A double-click on the map's water is its shortcut. Esc or Resume returns
to the lake at once with NAV still on; a hand on the helm takes over, as NAV does. The chart's one-time hint now teaches it
("Click the water to sail there · scroll to zoom"; a finger: "Tap the water…"). Cruise keeps its one mark (Set as target only).

**The boat on the map** is the cockpit Coach's own drawing: `src/ui/captainView.js coachBoat({ svg, scale, coach, … })`, the group
the Coach dial draws inside its ring, laid on the map by `ui/chart/mapBoat.js` (turned to her heading on the map, words upright,
a small navy chip under her: point of sail, SPEED, WIND (no action words, no tack chip, no "feels N", owner 2026-11-25); 70–130 px by zoom, words at 11 px, the chip down to its first row
under 80 px; port and starboard muted for the map, `--lk-map-port` / `--lk-map-stbd`), in place of the chart's sloop glyph
(`chart.setOwnBoat(false)`). `setMapBoat(factory)` swaps the drawing in one place.

**The left panel** is always open (2026-11-28; the dock that slid it out in the menu, `panelDock.js`, is gone), at its narrow 300 px at every window size (was `clamp(300px, 26vw, 360px)`: 300 px was its narrow-window floor); the phone card unchanged.

Not built (phase 1's first draft, removed on the owner's ruling: no new bars, plates, rails or panels; no extra step): multi-corner
passages, the ×4–×60 rate and its auto-slow, arrival-time labels, a Plan mode row, the lightened photo. They are in the branch's
history (56b5105) if ever asked for.

Tests: `v2/tests/sail-here.test.mjs` (the card's action through the services, no Plan row, the boat's size and its
one drawing), `v2/tests/pages/sailHere.page.mjs` (one tap sails; Sail here engages NAV and she closes on the target under the open
map; the Coach's boat on the map; the panel stays open; the double-click; Esc keeps NAV; no Plan element exists).

## The route on the map (2026-12-03: ui/chart/routeLabels.js, ui/chart/routeMap.js, ui/chart/liveChart.js, ui/dialsV2.js)

The route lives on the map, not in the menu card. Each stop is a numbered pin; stops whose pins would overlap at this zoom merge into
one badge ("3–5"; under 15 px apart they merge, past 21 px they split, between the two the last frame's answer holds), and a tap on the
badge zooms in until they split. Each leg carries one label in the chart's quiet name style (small caps, one ink by the ground, a faint
rim): the full "0.75 nm · 045°" turned with the leg and set just off its line, else the short "0.75 nm", else level beside the leg's
middle, else none. The fit is the leg's own straight run on screen (the planner's bends split it; a run off the map's edge counts only
what shows), so the labels keep one size at every zoom. The next leg to sail is laid out before the chart's names and always keeps a
label; the other legs go longest first after the names, never over a start's name, a major name, a pin, the pill or the controls, and
off the other legs' dashed lines where they have another spot; a minor name under one gives way. Stops whose pins would overlap merge
even when apart in route order (a route that comes back past a stop: "2,5"). A label shows once its leg has 8 px more room than it needs and goes once it has 8 px less, keeps its
side, and fades over 0.15 s, so a pinch never flickers. A slim pill at the bottom middle of the map, only while a route exists, holds
the totals ("4 stops · 1.85 nm"), Sail route (while planned) and Clear; on a narrow map it moves left of the scale. On touch it is
compact: "4 · 1.85 nm" and two 44 px icon buttons (their words kept as accessible names). Where the bottom middle would cover the boat
(her glyph and words), the next leg's line, a pin, the wind or the scale, it takes the spot along the foot or the top that covers least.
Keys on its buttons are theirs: the map's row walk and row cards answer keys on the map alone. A tap on a stop's
pin opens its card (its leg in, Remove stop); a tap on a leg or its label opens the leg's card. While a route is sailed, the Chart dial's
foot row is the next leg alone: "Leg 3", its distance and bearing.

Tests: `v2/tests/route-labels.test.mjs` (full, short, beside and none by screen length; the next leg always; no overlaps; minor names
covered; the hysteresis band; merge and split by zoom; the pill's totals; the dial's row), `v2/tests/pages/mapUx.page.mjs` (no route
list in the card; the pill; Space on its focused Sail route; the labels clear of names, pins, the pill and the controls; the badge far out, its tap splits it; Remove
stop from a pin; Clear).

