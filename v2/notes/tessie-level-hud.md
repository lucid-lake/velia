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

The sonar sits on Sail's chart dial itself (2026-12-02, second pass): the chartplotter's `drawMap(canvas, { x, z, heading, size })` draws the small round chart as Sail's glance does (north-up, the ground, the contours, the shore, the marks, the anchorages, the landmarks, the place line from a glance of its own, `mapGlance`, so Sail's zoom steps are untouched) with no boat layer, at the sonar's own zoom (`HUD.sonar.mapRimM`, 430 m to the rim, closer in than Sail's smallest 1.6 km: a ping's 300 m ring at 70 % of the radius, the 160 m ring at 37 %, so the glyphs spread out at their true bearings), and returns the scale, her mark's spot (where Sail's boat mark is), the place line and the depth under her. The sonar fits that map (`sonarFrame`, `framePt`): its range ring, cone, ping wave and glyphs at their true radii and bearings (as a radar overlay on a chartplotter), her mark turning with her heading, the amber N fixed at the top, the bow and the 50 / 100 m rings left off. The foot reads as Sail's: the place line ("Off Fannette") over DPT. SONAR or HIDDEN sits at the top; a ping's N FOUND takes the top on a small dark plate and its range sits on its ring's east edge. Without a chart (tests, a page with no Sail) the sonar is the plain glass, heading-up, as before.

## Her dive dial: how depth gauges show depth

Surveyed 2026-12-02.

| Source | What it shows | Cue taken |
|---|---|---|
| Analog scuba depth gauges (Scubapro U-Line, Seac Console 2, Mares capillary) | A round scale 0 to about 60 m with a needle, and a max-depth needle the main needle pushes and leaves at the deepest point (sourced: retailer listings) | A round scale read at a glance; a second mark on the same scale |
| Silent Hunter's depth gauge | A needle gauge with a red mark at the boat's rated depth (MaxDepth or test depth; the community sources disagree which) (sourced: SUBSIM forum) | A limit drawn on the scale itself, not in words |
| Subnautica | A depth readout with the compass at the top centre; older versions turned it yellow at 100 m and red at 200 m (sourced: Subnautica wiki, mod docs) | Depth and heading read together |

Sources (accessed 2026-12-02): https://www.scuba.com/collections/scuba-gauges-compasses/products/scubapro-2-gauge-console-pressure-and-depth-gauge-imperial, https://www.scuba.com/products/seac-console-2-pressure-depth-gauge, https://www.subsim.com/radioroom/showthread.php?p=2378556, https://subnautica.fandom.com/wiki/Depth_Levels, https://www.nexusmods.com/subnautica/mods/78/

### The professional pass (2026-12-02)

Surveyed again, for a dial that reads like a real dive instrument rather than a game widget.

| Source | What it shows | Cue taken |
|---|---|---|
| Shearwater Teric (manual, Big layout) | Depth large in the top row with the ascent rate beside it; MAX and AVG depth of the dive; "Big" layout trades data for large characters (sourced: Teric operating manual excerpt, divernet review) | Depth in large tabular digits, the ascent rate next to it, the dive's MAX kept |
| Garmin Descent (Mk2 and later manuals) | A gauge screen with the dive stopwatch and the rate of ascent or descent; ascent colour-coded under 7.9 m/min, 7.9 to 10.1, over 10.1; a dive compass with a set heading (sourced: Garmin manuals) | A three-step rate bar, the last step lit as a warning; heading on the same instrument |
| Bourdon and capillary depth gauges | A bourdon tube turns a needle over a round scale; a capillary gauge reads finest in the shallows; analogue gauges often carry a drag (max) pointer (sourced: Wikipedia "Depth gauge", scuba-info) | A sweeping needle over a fine 0 to 20 m scale, a max index |
| Atlantic 41 (submarine game, devlog) | Moved from a digital depth in tens of metres to a gauge close to the real one, at some cost in readability (sourced: devlog "First Blood") | A real gauge face, kept readable by a digital window |
| Subnautica | Depth always on the HUD, apart from the oxygen meter; colour changes at depth thresholds (sourced: Subnautica wiki, mod docs) | The hidden-depth band as the one coloured threshold |

Not verified for this pass (no first-hand source found today): Silent Hunter's and UBOAT's gauge faces, Barotrauma's navigation terminal, DAVE THE DIVER's HUD. They are not cited as evidence.

Sources (accessed 2026-12-02): https://manualshive.com/en/manual/shearwater/teric/1255153?page=20, https://divernet.com/scuba-gear/shearwater-teric/, https://www8.garmin.com/manuals-apac/webhelp/descentmk2/EN-SG/GUID-F35118E7-EF87-4627-B963-AE9D5A73B0DF-4144.html, https://www8.garmin.com/manuals-apac/webhelp/fenix9/EN-SG/GUID-E044ED67-56AF-475C-8584-ECCFA23469A8-7110.html, https://en.wikipedia.org/wiki/Depth_gauge, https://scuba-info.com/depth-gauges.html, https://stephanrewind.itch.io/atlantic-41/devlog/789676/first-blood, https://subnautica.fandom.com/wiki/Depth_Levels

What the dial does (`DIVE`, `diveReading`, `diveDialSvg`, `paintDive`):
- A bourdon gauge's face on her compass bezel: a 270° scale, 0 m at the lower left through 10 m at the top to 20 m at the lower right; a fine tick each metre, a heavy tick each 5 m with its number inside.
- A sweeping needle (amber, cream tail, cream hub) at her depth, a thin amber trace from 0 m to it.
- The HIDDEN band: a thin amber arc inside the ticks from 8 m down, bright while she is hidden.
- The floor: a cream index outside the scale at the water's depth under her, the scale past it dark (no room to dive there), and "FLOOR 14 m" over the hub ("FLOOR 20+ m" past the scale).
- MAX: an amber hollow index inside the scale at the dive's deepest point, cleared when she surfaces (under 0.3 m).
- The window under the hub: her depth in large tabular digits and the ascent / descent bar (three cells up, three down; full at 1.2 m/s, the third cell amber).
- Her word (SURFACE, AWASH, DIVE, DEEP; HIDDEN in amber) over the hub.
- Her heading: the bezel's ticks turn under a small fixed ▲, with Sail's amber circled N riding upright on the rim.
- The speed chevrons under the window (amber on the dash).
