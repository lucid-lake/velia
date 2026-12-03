# Tessie's level badge, XP bar and sonar glyphs: how other games show level and XP

Surveyed 2026-12-02. Only what a source states is marked "sourced"; the rest is marked "from memory, unverified".

| Game | Level shown | XP shown | Numbers | Source |
|---|---|---|---|---|
| World of Warcraft | Level number at the player portrait (from memory) | A thin bar showing current XP and the XP to the next level (sourced); on the interface bar along the bottom until patch 10.0.0, then moved off it (sourced) | On hover (from memory) | https://warcraft.wiki.gg/wiki/Experience_Bar, https://warcraft.wiki.gg/wiki/Interface_Bar (accessed 2026-12-02) |
| Diablo IV | Current level on the XP bar (sourced) | XP bar with the skill bar along the bottom (sourced) | Hover the bar for the XP still needed (sourced) | https://www.gamepressure.com/diablo-iv/interface/z0109a5, https://www.purediablo.com/diablo4/HUD (accessed 2026-12-02) |
| League of Legends / Dota 2 | Level number on the champion portrait (from memory, unverified) | A ring round the portrait fills toward the next level (from memory, unverified); XP earned by play, levels at set thresholds (sourced) | None on the HUD (from memory) | https://wiki.leagueoflegends.com/en-us/Champion_level (accessed 2026-12-02) |
| Genshin Impact, Hades, mobile RPGs | A level badge by the name or portrait (from memory, unverified) | A short bar or a ring by the badge (from memory, unverified) | In the menu (from memory) | none found |

Common pattern: a thin XP bar next to the action bar, a level number at its start (a badge or the portrait), the exact numbers on hover. Points waiting to spend sit on or above the abilities (`tessie-skill-points.md`).

## What Tessie does (the RPG, v2/ui/tessieHud.js)

- **The bar:** 6 px (7 px on touch), directly over the skills row, as wide as the row. Navy track, cream fill, faint quarter ticks. It fills smoothly (0.6 s); a gain flashes the fill amber and fades back to cream (1.2 s).
- **The badge:** a round navy disc with a cream bezel at the row's left, "LV" over the number, the bar running through its middle (Diablo's badge-on-bar). A new level pulses it once in amber; the bar starts again from the left. No pulse under reduced motion.
- **Points waiting:** an amber count on the badge's corner; the ▲ chevrons over the slots (moved up clear of the bar) stay the way to spend them.
- **Numbers:** "7 / 25 XP" (XP inside this level / the level's need; "MAX" at level 20) under the badge on hover, on a tap (touch), and for 2.5 s after any gain. The aria label reads "Level 4, 7 / 25 XP, 2 points to spend".
- The key legend shows no level and no title: its old "Tessie · Lv N" line and 2 px fill are gone (the bar carries them, on every layout). It lists only the keys nothing else on screen shows: Swim (W A S D), Bite (Space or click), Up / Down (E Q), View (C), Halcyon (T). The Dash's 1 / ⇧ and the skills' 2 to 5 are on their slots, so they have no lines.
- The numbers sit right-aligned under the badge, clear of the first slot; a badge within 72 px of the frame's left edge starts them at the badge instead, so they never leave the screen.
- Pure parts: `xpLayout(skills)`, `xpBar(bounty.legend())`; `legend()` now carries `points`.

## The sonar's glyphs

One glyph per vessel type on both dials (the plain 160 m dial and the ping's), told apart by shape and size, never by colour alone (colour-blind safe). The corners' boat stays at full ink, the rest at 60 %.

| Kind | Glyph | Size |
|---|---|---|
| Sailboat, Regatta rival | filled hull triangle along its heading | 1 |
| Boat at anchor | filled triangle | 0.85 |
| Your Halcyon | outlined triangle in a ring | 1 |
| Runabout | filled arrowhead (heading) | 1 |
| Jet ski | open chevron (heading) | 0.85 |
| Kayak / paddleboard | slim dash | 0.9 / 0.7 |
| Glass boat | long rounded bar | 1.15 |
| Paddle-wheeler | big block | 1.25 |

Hovering the sonar shows a small key of the glyphs on the dial now; in the RPG each row carries the XP that type pays (`BOUNTY.xp`). `SONAR_GLYPH`, `blipGlyph`, `blipLabel`, `sonarKey` are the pure parts.

## Every activity's two dials (v2/ui/activityDials.js)

One pair of spots for every activity, read by Sail (`ui/dialsSky.js`, its Chart and Coach) and Tessie (`ui/tessieHud.js`): under the top bar, 0.8 x `--lk-d` each (176 px at 1280 x 720, 264 at 1920 x 1080), 16 px from the edges and the safe areas; a tablet stacks the right dial under the left one. The left dial is Sail's Chart and her sonar, the right one Sail's Coach and her dive dial with her heading (swapped 2026-12-02: the sonar went left so it sits where the chart sits). Both of hers wear Sail's frame: the dense navy glass, the hairline edge, the glass texture, the cream ring and 10° ticks, the bow ▲ at the top.

The sonar's ground is Sail's chart (2026-12-02): the chartplotter's `drawMap(canvas, view)` draws the small chart's own base (depth bands, contours, shore, the dusk palette) into a canvas under the sonar's SVG. `sonarMapView(her, rangeM, size)` gives the view: centred on her, her heading up (as the blips), the sonar's range at the blips' 54 px ring of the 132 box (160 m; a ping's range while it lasts), so every glyph sits on its own water. Sail's glance is north-up at 1.6 to 12.8 km; the sonar keeps its heading-up 160 m frame instead, because a map at another scale or turn would put the boats on the wrong water. A soft navy vignette and a 1 px navy halo keep the cream glyphs and the cyan ping legible; an amber N rides the rim. Sail's place line is left off: the foot already holds SONAR, HIDDEN or the ping's range. Without a chart (tests, a page with no Sail) the sonar is the plain glass, as before. A new activity places its pair with `dialSpotCss({ scope, left, right })`; `dialSpotsPx` gives the same spots in px for layout checks. Sail's CSS is byte for byte what it was.

## Her dive dial: how depth gauges show depth

Surveyed 2026-12-02.

| Source | What it shows | Cue taken |
|---|---|---|
| Analog scuba depth gauges (Scubapro U-Line, Seac Console 2, Mares capillary) | A round scale 0 to about 60 m with a needle, and a max-depth needle the main needle pushes and leaves at the deepest point (sourced: retailer listings) | A round scale read at a glance; a second mark on the same scale |
| Silent Hunter's depth gauge | A needle gauge with a red mark at the boat's rated depth (MaxDepth or test depth; the community sources disagree which) (sourced: SUBSIM forum) | A limit drawn on the scale itself, not in words |
| Subnautica | A depth readout with the compass at the top centre; older versions turned it yellow at 100 m and red at 200 m (sourced: Subnautica wiki, mod docs) | Depth and heading read together |

Sources (accessed 2026-12-02): https://www.scuba.com/collections/scuba-gauges-compasses/products/scubapro-2-gauge-console-pressure-and-depth-gauge-imperial, https://www.scuba.com/products/seac-console-2-pressure-depth-gauge, https://www.subsim.com/radioroom/showthread.php?p=2378556, https://subnautica.fandom.com/wiki/Depth_Levels, https://www.nexusmods.com/subnautica/mods/78/

What the dial does (`DIVE`, `diveReading`, `diveDialSvg`, `paintDive`):
- A 270° scale, 0 m at the lower left through 10 m at the top to 20 m at the lower right, numbered every 5 m inside the track.
- Her depth: an amber arc from 0 m ending in an amber dot (the live value), the number large in the middle with ▲ or ▼ while she climbs or sinks, her word over it (SURFACE, AWASH, DIVE, DEEP; HIDDEN in amber).
- The HIDDEN band: a dashed arc outside the scale from 8 m down (no boat can see her there).
- The floor: a cream bar across the scale at the water's depth under her, the scale past it dimmed (no room to dive there), and "floor 14 m" under her depth ("floor 20+ m" past the scale): how much water is below.
- Her heading: the bezel's ticks turn under a small fixed ▲, with Sail's amber circled N riding upright on the rim.
- The speed chevrons stay in the foot (amber on the dash).
