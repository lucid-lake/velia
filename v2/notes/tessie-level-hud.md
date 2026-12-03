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
