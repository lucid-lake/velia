# Spending a skill point on the ability bar: how other games do it

Surveyed 2026-12-02. Only what a source states is marked "sourced"; the rest is marked "from memory, unverified".

| Game | Indicator form and place | Click target / keyboard | Gone when | Source |
|---|---|---|---|---|
| League of Legends | A row of arrows above each ability slot on the HUD (sourced); colour not stated (from memory: a gold up-arrow / plus) | Click the arrow above the slot; Ctrl + Q/W/E/R (sourced) | Points spent ("while available") | https://wiki.leagueoflegends.com/en-us/Ability (accessed 2026-12-02) |
| Dota 2 | Ctrl + the ability key spends a point (sourced); a Learn Ability key plus the ability key is the two-step option (sourced); the small gold plus/arrow over the ability icon is from memory, unverified | Click the indicator, or Ctrl + key | No points left | https://steamcommunity.com/app/570/discussions/0/598198356164633375 (accessed 2026-12-02) |
| Deadlock | Unspent points shown under the ability icons; available upgrades highlighted purple (a forum report) | Click the slot; refund within 10 s | Points spent | https://deadlock.wiki/Ability_point (accessed 2026-12-02) |
| Smite | Level-up by pressing F1 to F4 for the ability after choosing it (sourced); no HUD button confirmed | F1-F4 | Points spent | https://gamepressure.com/smite/controls/z87179 (accessed 2026-12-02) |
| Path of Exile | A level-up icon at the right of the screen when a gem can level; greyed if requirements are missing; an "all" button when several can (sourced) | Click the icon | Gem levelled | https://www.poewiki.net/wiki/Gems (accessed 2026-12-02) |
| Last Epoch | An "Available Points" indicator on the skills window (sourced) | Click in the tree | Points spent | https://lastepoch.fandom.com/wiki/File:SkillsWindow.png (accessed 2026-12-02) |
| World of Warcraft | Talent window shows points per tree (sourced); no action-bar glow for unspent points found | Talent window | Points spent | https://worldofwarcraft.blizzard.com/en-us/news/23865972/let-your-new-talents-shine-in-dragonflight (accessed 2026-12-02) |
| Diablo IV, Genshin, mobile RPGs | No source found for an action-bar indicator; Genshin shows needed materials under the talent text | n/a | n/a | https://www.windowscentral.com/diablo-iv-everything-we-know-about-new-skill-system (accessed 2026-12-02) |

Common pattern (LoL, Dota, Deadlock): a small indicator on or above each ability that can take a point, a click on it spends the point, Ctrl + the ability key does the same, and it goes away when the points are gone. The ability's own key always casts.

## What Tessie does

- A small amber up-chevron above each growable slot (navy chevron, navy edge, no new bar). 44 px touch target by an invisible pad on touch.
- Click or tap spends the point. Enter on the focused chevron does too (aria-label "Grow Lure").
- Alt (Option) + the slot's number, or Ctrl + the number, spends a point. Not Shift (Dash), not T (activity switch). Browsers keep Ctrl+digit for tabs on Windows and Linux and a page cannot stop that, so the pointer path is the main one.
- The slot and its number key always fire the skill. The amber halo stays on growable slots.
- The chevrons stay until the points are spent and return on the next level. A spent point flashes the slot once.
