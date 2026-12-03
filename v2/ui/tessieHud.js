// Play as Tessie, her HUD as a family of instruments (owner, 2026-11-20: "keep the depth dial; a sonar dial for nearby
// boats; a skill dial for the dash as the first slot of a skills row; her keys on the right edge in Sail's legend style"). Cockpit
// instruments, calm: navy glass at 72 %, a cream 2 px bezel, cream ink, amber only while something is lit (the dash, the lock); no flash,
// no pulse; the only motion a ping's one wave on the SONAR dial and a cooling slot's wipe (THE ICONS, THE PING below). The pure parts (the layout, the sonar's blips, the legend's levels, the ring) are exported for the tests; the DOM
// is built by mountHud into the play's own layer (#lk-tplay, living/tessiePlayer.js) and painted each frame.
//   DEPTH  (kept: living/tessiePlayer.js .tp-dial) the top-right spot (a tablet: stacked under the sonar)
//   SONAR  the top-left spot (2026-12-02: the dials swapped), over Sail's chart map at the sonar's own scale and turn (the chartplotter's
//          drawMap: Sail's map drawing, her heading up, the sonar's range at its 54 px ring, a ping's while it lasts; Sail's light
//          scrims), an amber N riding the rim, the place line and DPT in its foot as Sail's chart dial, SONAR or HIDDEN at the top, a
//          ping's N FOUND on a plate at the top and its range on the ring's west edge; without a chart, the plain glass. The sonar: boats round her, her heading up, 160 m at the rim, faint rings at 50 and 100 m, the ±35°
//          lock cone a faint wedge; each boat a glyph by its type (SONAR_GLYPH: a sailboat a hull triangle along its heading, a runabout
//          an arrowhead, a jet ski an open chevron, a kayak or a board a slim dash, the glass boat a long bar, the paddle-wheeler a block,
//          your Halcyon an outlined triangle in a ring; shape and size, never colour), the corners' boat at full ink (the others at 60 %),
//          a boat that has seen her a tick at its tail; on hover a small key of the glyphs on the dial (the RPG adds each one's XP);
//          HIDDEN under her mark deeper than 8 m (no boat can see her), SONAR otherwise. Updated at 10 Hz, at most 12 blips
//   SKILLS bottom centre: one slot per skill (v2/sim/tessieSkills.js SKILLS order), then quiet empty slots to four; the DASH slot's ring
//          full cream when ready, emptying in amber while it runs, refilling in dim cream as it cools, brightening once when ready again;
//          "Lv 1" at its lower right, "DASH ⇧" under it; a tablet taps it to dash
//   KEYS   the right edge above the sonar: Sail's key legend itself (the UI audit, owner 2026-11-21: src/ui/keyLegend.js's classes and CSS,
//          lk-keys lk-edgepair six: its ink 60 % / 15 % learned, the --lk-mx margin, the edge foot (raised clear of the sonar), its one cap,
//          SPC): Swim, Bite, Up / Down, View, Halcyon only (the skills' keys are on their slots; no level line, no title); each line
//          dims after 3 uses and never hides; Setup › key hints off hides it, as Sail's; a desktop 1100 px wide or more only;
//   LEVEL  the Tessie RPG (rpg): the action-bar pattern: a 6 px XP bar just over the skills row, as wide as the row, a round level badge
//          ("LV" over the number) at its left with the bar through its middle (xpLayout); the points waiting an amber count on the badge;
//          "7 / 25 XP" under the badge on hover, on a tap, and for 2.5 s after a gain (the fill flashing amber then); a new level pulses
//          the badge once (hud.level(bounty.legend()))
//   SKILLS v2 (rpg): Dash, Sonar, Lure (actives: rounded squares with their key) then Nimble, Pounce (passives: round tiles, an AUTO tag in
//          the key's place, no key action) after a 22 px gap (slotBox); a slot not yet yours carries a padlock and a dashed frame; a
//          passive at work (states.nimble.on) brightens its inner light and ring
//   THE RPG, phase 2 (rpg): five slots (v2/sim/tessieBounty.js SKILL_ORDER), each with four 4 px
//          rank pips at its foot (filled cream 90 % to its rank, empty outlined 28 %) in place of the "Lv 1" tag; a locked skill keeps the
//          empty slot's look (its glyph at 25 %, no pips, its number key); the slots a point can go to carry a soft steady amber halo and a small amber up-chevron button above it (hud.grow(ids), onGrow(id))
//          (hud.halo(ids)); the legend keeps its five lines (hud.ranks(ranks, trials)). The free trials: a locked skill
//          with uses left shows its glyph at 60 % and the uses left in the pips' place; at 0 the locked look
//   THE RPG, phase 3 (rpg): a Sonar ping marks the boats within its range: while the marks last, a short cream tick on the SONAR
//          dial's rim at each marked boat's bearing and the dial's word reads the ping's range ("480 M"; HIDDEN still wins); a free trial's
//          slot shows its ring while the skill runs and cools (the trial count stays in the pips' place)
//   THE ICONS (the RTS pass): each slot is a rounded-square tile of one family (a navy ground lit from the upper left, a bevel, a
//          3 px frame that carries the state) with one bold cream silhouette, outlined in navy, that says what the skill does: the
//          Dash a dart with three speed streaks (horizontal), the Lure a hook with a glint (a vertical curl), the Sonar a fan of three
//          radial, never a broadcast fan), the Tail Surge a breaking wave (a low heavy curl), the Breach her neck rising out of a splash
//          (vertical). The frame tells the state: ready a full cream frame; running an amber frame emptying (the figure amber);
//          cooling a dim frame refilling and a navy wipe over the tile shrinking clockwise from twelve; locked the tile and figure
//          dimmed, no frame; pickable the steady amber halo. The skill's name under every tile, a locked one's dimmed
//   THE PING ON THE DIAL: while a ping's marks last the SONAR dial rescales to the ping's range: each marked boat a blip at its true
//          bearing and range, its glyph by type (SONAR_GLYPH, as the plain dial), a ring at half the range and the
//          rim labelled in metres, one ping wave out from her (0.9 s; none under reduced motion) that lights each blip as it passes,
//          the blips fading as the marks run out; a marked boat that has run past the range sits on the rim as a tick
import { SLOT_COUNT, slotLabel } from '../sim/tessieSkills.js';
import { BOUNTY, BOUNTY_KIND } from '../sim/tessieBounty.js';
import { dialSpotCss, dialSpotsPx } from './activityDials.js';
import { CAP_RULE, capFace, ensureLegendStyle } from '../../src/ui/keyLegend.js';
export { CAP_RULE };
export const HUD = Object.freeze({
  margin: 22, dial: 132, slot: 64, gap: 12, slots: 4, legendGap: 22,   // legendGap: the legend's foot this far over the sonar's top
  groupGap: 22, split: 3,   // skills v2: a 22 px gap (vs 12) splits the three actives from the two passives (the RPG's five slots)
  narrow: Object.freeze({ width: 1100, dial: 112, slot: 56 }),
  tablet: Object.freeze({ dial: 104, inset: 16, slot: 72, pslot: 56, stickShare: 0.4, buttonsW: 236, d: 200 }),   // pslot: a passive's tile (no tap target)   // d: a tablet's --lk-d (px)   // the stick owns the left 40 %, the buttons (Bite and ▲ ▼) about 236 px on the right
  sonar: Object.freeze({ rangeM: 160, rings: Object.freeze([50, 100]), max: 12, hz: 10, coneDeg: 35, foundHiddenY: 36 }),   // foundHiddenY: a ping's N FOUND plate under the HIDDEN word over the map (the word sits 16.5 to 26 in the 132 box)
  ping: Object.freeze({ waveS: 1.6, max: 16, fadeMin: 0.35, R: 54, minPx: 11 }),   // minPx: two blips never closer than this (a pile spreads)   // the ping on the dial: the wave's run, the blips at most, the faintest a blip fades to, the rim (px of 132)
  xp: Object.freeze({ badge: 36, h: 6, lift: 9, gap: 10, tuck: 14, gainS: 2.5, narrow: Object.freeze({ badge: 32, h: 6, lift: 8, gap: 8, tuck: 12 }), tablet: Object.freeze({ badge: 40, h: 7, lift: 9, gap: 10, tuck: 14 }) }),   // the RPG's badge and bar (xpLayout); gainS: the numbers stay this long after a gain
  learnAt: 3,   // uses before a line dims (Sail's LEARN_AT); the ink is Sail's (keyLegend.js OPACITY)
  storeKey: 'lakeshore.tessie.keys.v1',
});
// her keys, in the legend's order: only the keys nothing else on screen shows (the skills' number keys and the Dash's Shift are on
// their slots, so they have no line)
export const LEGEND = Object.freeze([
  Object.freeze({ id: 'swim', word: 'Swim', caps: Object.freeze(['W', 'A', 'S', 'D']), codes: Object.freeze(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) }),
  Object.freeze({ id: 'bite', word: 'Bite', caps: Object.freeze(['Space', 'click']), sep: '/', codes: Object.freeze(['Space']) }),   // or a left click on the water (living/tessiePlayer.js createClickBite)
  Object.freeze({ id: 'updown', word: 'Up / Down', caps: Object.freeze(['E', 'Q']), codes: Object.freeze(['KeyE', 'KeyQ']) }),
  Object.freeze({ id: 'view', word: 'View', caps: Object.freeze(['C']), codes: Object.freeze(['KeyC']) }),
  Object.freeze({ id: 'boat', word: 'Halcyon', caps: Object.freeze(['T']), codes: Object.freeze(['KeyT']), switch: true }),   // back to your boat: its name, as the top bar's switch; T is the activity switch's (engine/activitySwitch.js: a tap, back to Sail)
]);
// the RPG's skills after the dash, in their slots' order (skills v2): the actives Sonar and Lure (keys 2, 3), then the passives Nimble
// and Pounce (round tiles marked AUTO, no key)
export const RPG_SKILLS = Object.freeze([
  Object.freeze({ id: 'sonar', name: 'Sonar', short: 'SONAR', word: 'Sonar', caps: Object.freeze(['2']), codes: Object.freeze(['Digit2']), slot: 2 }),
  Object.freeze({ id: 'lure', name: 'Lure', short: 'LURE', word: 'Lure', caps: Object.freeze(['3']), codes: Object.freeze(['Digit3']), slot: 3 }),
  Object.freeze({ id: 'nimble', name: 'Nimble', short: 'NIMBLE', word: 'Nimble', caps: Object.freeze([]), codes: Object.freeze([]), slot: 4, passive: true }),
  Object.freeze({ id: 'pounce', name: 'Pounce', short: 'POUNCE', word: 'Pounce', caps: Object.freeze([]), codes: Object.freeze([]), slot: 5, passive: true }),
]);
// the RPG's legend: the same lines (each skill's number key is on its slot)
export const RPG_LEGEND = LEGEND;
// a slot pip row's state (pure): rank → four pips, true = filled; a locked skill (rank 0) shows none
export const pipsOf = (rank) => (rank > 0 ? [0, 1, 2, 3].map((i) => i < rank) : []);
// a slot's state (pure): 'unlocked' (pips), 'trial' (locked, free uses left: glyph 60 %, the count), 'locked' (glyph 25 %)
export const slotState = (rank = 0, trials = 0) => (rank > 0 ? 'unlocked' : trials > 0 ? 'trial' : 'locked');
export const slotGlyph = (state) => (state === 'locked' ? 0.25 : state === 'trial' ? 0.6 : 1);
const DEG = Math.PI / 180;
import { wrap } from '../../src/sim/core/math.js';

// a line with [K] key marks as the skipper's line draws it (src/ui/controlsHint.js CAP: class "cap", "wide" past two characters)
export const capLine = (text) => String(text ?? '').replace(/\[([^\]]{1,5})\]/g, (_, k) => { const f = capFace(k); return `<span class="cap${f.length > 2 ? ' wide' : ''}" data-k="${f}">${f}</span>`; });

// where each instrument stands (px, CSS from the frame's edges): w, h the viewport; tablet: a touch layout; barB: the top bar's foot
export function hudLayout({ w = 1280, h = 720, tablet = false, barB = 58, slots = HUD.slots } = {}) {
  const H = HUD;
  const split = slots > H.split + 1 ? H.split : null, extra = split ? H.groupGap - H.gap : 0;   // skills v2: the passives after a wider gap
  if (tablet) {
    const T = H.tablet, n = slots, pslot = split ? T.pslot : T.slot, row = (split ?? n) * T.slot + (n - (split ?? n)) * pslot + (n - 1) * H.gap + extra;
    const free0 = w * T.stickShare, free1 = w - T.buttonsW, cx = (free0 + free1) / 2;   // the free band between the stick's zone and the buttons
    const skills = { left: Math.round(cx - row / 2), bottom: H.margin, slot: T.slot, pslot, gap: H.gap, width: row, split, extra }, D = dialSpotsPx({ w, h, d: T.d, capTop: barB, tablet: true });
    return { tablet: true, sonar: { spot: 'left', left: D.left.x, top: D.left.y, size: D.size }, depth: { spot: 'right', left: D.right.x, top: D.right.y, size: D.size },
      skills, xp: xpLayout(skills, H.xp.tablet), legend: { show: false } };
  }
  const narrow = w < H.narrow.width, dial = narrow ? H.narrow.dial : H.dial, slot = narrow ? H.narrow.slot : H.slot, row = slots * slot + (slots - 1) * H.gap + extra;
  const skills = { left: Math.round((w - row) / 2), bottom: H.margin, slot, pslot: slot, gap: H.gap, width: row, split, extra }, D = dialSpotsPx({ w, h, capTop: barB });
  return { tablet: false, sonar: { spot: 'left', left: D.left.x, top: D.left.y, size: D.size }, depth: { spot: 'right', left: D.right.x, top: D.right.y, size: D.size },
    skills, xp: xpLayout(skills, narrow ? H.xp.narrow : H.xp), legend: { show: !narrow, minBottom: H.margin } };   // the edge foot (--lk-edge-foot); both dials are up in their top corners
}

// a slot's left edge and width in the row (pure; i from 0): the passives after the wider gap, each its own size (a tablet's smaller)
export function slotBox(skills, i) {
  const sp = skills.split, passive = sp != null && i >= sp, n0 = passive ? sp : i;
  const left = skills.left + n0 * (skills.slot + skills.gap) + (passive ? (i - sp) * ((skills.pslot ?? skills.slot) + skills.gap) + skills.extra : 0);
  return { left, size: passive ? skills.pslot ?? skills.slot : skills.slot, passive };
}
// the RPG's level badge and XP bar over the skills row (pure; the action-bar pattern): the bar a thin strip just over the slots, as wide
// as the row and tucked under the badge, the badge (a round bezel, "LV" over the number) at the row's left with the bar through its
// middle; growBottom: the chevrons' foot, clear above the bar
export function xpLayout(skills, X = HUD.xp) {
  const barB = skills.bottom + skills.slot + X.lift;
  return { badge: { left: skills.left - X.badge - X.gap, bottom: Math.round(barB + X.h / 2 - X.badge / 2), size: X.badge },
    bar: { left: skills.left - X.tuck, bottom: barB, width: skills.width + X.tuck, h: X.h }, growBottom: barB + X.h + 5 };
}
// the XP bar's reading (pure) from the bounty's legend ({ level, k, xp, at, next, points }): the share, the XP inside this level and
// the level's need ("7 / 25 XP"; "MAX" at the top level), the points waiting, a label for assistive tech
export function xpBar({ level = 1, k = 0, xp = 0, at = 0, next = null, points = 0 } = {}) {
  const max = next == null, have = Math.max(0, Math.round(xp - at)), need = max ? 0 : Math.max(1, Math.round(next - at));
  const share = max ? 1 : Math.min(1, Math.max(0, Number.isFinite(k) ? k : have / need)), p = Math.max(0, points | 0);
  const text = max ? 'MAX' : `${have} / ${need} XP`;
  return { level, k: share, have, need, max, points: p, text, label: `Level ${level}, ${max ? 'top level' : text}${p ? `, ${p} point${p > 1 ? 's' : ''} to spend` : ''}` };
}

// the two dials' spots (2026-12-02: swapped): the SONAR in the left corner over Sail's chart ground, the dive dial in the right
export const HUD_SPOTS = Object.freeze({ left: '.tp-sonar.tp-rd', right: '.tp-dial.tp-rd' });
// the sonar over Sail's chart dial (pure): the map is the chart's own glance (its scale, north-up, her mark where Sail's boat mark is);
// the sonar fits the map: its frame (the 132 box, her at 66, 66, her heading up, the range at the 54 px ring) is placed on the map at
// her mark (cx, cy), turned by her heading when the map is north-up (rot, deg), scaled so the range sits at its true radius (k).
// m: drawMap's answer ({ rimM, up, ox, oy, size }), rangeM: the sonar's range (a ping's while it lasts), psi: her heading (rad)
export const SONAR_BOX = Object.freeze({ c: 66, ring: 54 });
export function sonarFrame(m, rangeM = HUD.sonar.rangeM, psi = 0) {
  const B = SONAR_BOX.c * 2 / m.size;
  return { cx: m.ox * B, cy: m.oy * B, k: (SONAR_BOX.c * rangeM) / (SONAR_BOX.ring * m.rimM), rot: m.up === 'north' ? psi / DEG : 0 };
}
// a point of the sonar's own frame on the map (pure); no frame: the point itself
export function framePt(f, x, y) {
  if (!f) return [x, y];
  const a = f.rot * DEG, c = Math.cos(a), s = Math.sin(a), dx = x - SONAR_BOX.c, dy = y - SONAR_BOX.c;
  return [f.cx + f.k * (dx * c - dy * s), f.cy + f.k * (dx * s + dy * c)];
}
// Sail's chart dial's depth reading (a tenth of a metre in the shallows)
export const depthText = (m) => (m < 10 ? m.toFixed(1) : String(Math.round(m)));

// the sonar's blips (pure): her { x, z, psi }, the boats ({ id, kind, x, z, heading }), her heading up; each blip { id, kind, u, v (−1…1,
// v up = ahead), rot (rad: its heading about hers), target (the corners' boat), lock (the locked one), seen (it has seen her) } within
// rangeM, the nearest `max`
export function sonarBlips(her, list = [], { rangeM = HUD.sonar.rangeM, max = HUD.sonar.max, targetId = null, lockId = null, seen = () => false } = {}) {
  if (!her) return [];
  const c = Math.cos(her.psi), s = Math.sin(her.psi), out = [];
  for (const b of list) {
    const dx = b.x - her.x, dz = b.z - her.z, d = Math.hypot(dx, dz);
    if (!(d <= rangeM)) continue;
    // into her frame: ahead = (sin ψ, −cos ψ), right = (cos ψ, sin ψ)
    const ahead = dx * s - dz * c, right = dx * c + dz * s;
    out.push({ id: b.id, kind: b.kind, d, u: right / rangeM, v: ahead / rangeM, rot: wrap((b.heading ?? 0) - her.psi), target: b.id === targetId, lock: b.id === lockId, seen: !!seen(b, d) });
  }
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, max);
}

// the legend's levels (pure): counts { id: uses } → [{ id, word, caps, level ('full' | 'learned') }]; a learned line stays (never hidden)
export function legendLevels(counts = {}, lines = LEGEND) {
  return lines.map((l) => ({ ...l, level: (counts[l.id] ?? 0) >= HUD.learnAt ? 'learned' : 'full' }));
}
// is her legend on screen (pure): she is played, the layout has room (a desktop 1100 px or wider), Setup › key hints is on (Sail's rule)
export const legendVisible = ({ shown = false, layout = null, keyHints = true } = {}) => !!shown && !!layout?.legend?.show && keyHints !== false;
export const legendLineOf = (code, lines = LEGEND) => lines.find((l) => l.codes.includes(code))?.id ?? null;

// a skill slot's look (pure) for its state ({ phase, k }): the ring's share and its ink
export function slotLook(state) {
  if (!state) return { ring: 0, ink: 'empty', glyph: 0.28 };
  if (state.phase === 'active') return { ring: state.k, ink: 'amber', glyph: 1 };
  if (state.phase === 'cool') return { ring: state.k, ink: 'cool', glyph: 0.85, wipe: 1 - state.k };   // the wipe: the share still to recharge
  return { ring: 1, ink: 'ready', glyph: 1 };
}

// the cooldown's wipe over a 64 px tile (pure): a navy wedge from the recharged share's edge clockwise round to twelve; '' when
// nothing is left (share 0), the whole tile at 1
export function wipePath(share = 0) {
  const w = Math.min(1, Math.max(0, +share || 0)); if (w <= 0.001) return '';
  if (w >= 0.999) return 'M-4 -4H68V68H-4Z';
  const R = 46, a = (1 - w) * 2 * Math.PI, x = 32 + R * Math.sin(a), y = 32 - R * Math.cos(a);
  return `M32 32L${x.toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${w > 0.5 ? 1 : 0} 1 32 ${32 - R}Z`;
}
// the wipe's leading edge (pure): the clock hand from the tile's centre to its edge, [x, y] of its far end; null with no wipe
export function wipeHand(share = 0) {
  const w = Math.min(1, Math.max(0, +share || 0)); if (w <= 0.001 || w >= 0.999) return null;
  const a = (1 - w) * 2 * Math.PI; return [+(32 + 46 * Math.sin(a)).toFixed(2), +(32 - 46 * Math.cos(a)).toFixed(2)];
}
// a boat's glyph on both sonar dials by its kind (the hits' kinds): one shape per vessel type, read by its outline, never by colour
// (colour-blind safe), sized by the vessel (scale s): a sailboat a hull triangle along its heading, a runabout a filled arrowhead, a
// jet ski a small open chevron, a kayak a slim dash, a paddleboard a shorter one, the glass boat a long rounded bar, the paddle-
// wheeler a big block, your Halcyon an outlined triangle in a ring; name: the hover label; hollow: drawn as an outline
export const SONAR_GLYPH = Object.freeze({
  sail: Object.freeze({ shape: 'tri', s: 1, name: 'Sailboat' }), rival: Object.freeze({ shape: 'tri', s: 1, name: 'Regatta rival' }),
  anchored: Object.freeze({ shape: 'tri', s: 0.85, name: 'Boat at anchor' }), halcyon: Object.freeze({ shape: 'ring', s: 1, name: 'Your Halcyon' }),
  power: Object.freeze({ shape: 'arrow', s: 1, name: 'Runabout' }), jetski: Object.freeze({ shape: 'chev', s: 0.85, name: 'Jet ski' }),
  kayak: Object.freeze({ shape: 'lens', s: 0.9, name: 'Kayak' }), sup: Object.freeze({ shape: 'lens', s: 0.7, name: 'Paddleboard' }),
  glass: Object.freeze({ shape: 'bar', s: 1.15, name: 'Glass boat' }), paddle: Object.freeze({ shape: 'block', s: 1.25, name: 'Paddle-wheeler' }),
});
export const BLIP_SHAPE = Object.freeze(Object.fromEntries(Object.entries(SONAR_GLYPH).map(([k, g]) => [k, g.shape])));
const HOLLOW = new Set(['ring', 'chev']);
// a kind's glyph (pure): { shape, s, name, hollow, xp (the bounty's XP for a wreck of it; null: no bounty) }; an unknown kind a sailboat
export function blipGlyph(kind) {
  const g = SONAR_GLYPH[kind] ?? SONAR_GLYPH.sail, xp = BOUNTY.xp[BOUNTY_KIND[kind]] ?? null;
  return { shape: g.shape, s: g.s, name: g.name, hollow: HOLLOW.has(g.shape), xp };
}
// a blip's hover label (pure): its name, and the bounty's XP for it when the RPG scores it
export const blipLabel = (kind, rpg = false) => { const g = blipGlyph(kind); return rpg && g.xp ? `${g.name} · ${g.xp} XP` : g.name; };
// the sonar's key (pure): the kinds on the dial now → one row each { kind, shape, s, hollow, label }, in SONAR_GLYPH's order, one row
// per glyph (a sailboat and a rival share the triangle: the first name wins)
export function sonarKey(kinds = [], rpg = false) {
  const have = new Set(kinds), seen = new Set(), out = [];
  for (const k of Object.keys(SONAR_GLYPH)) { if (!have.has(k)) continue; const g = blipGlyph(k), id = `${g.shape}:${g.s}`; if (seen.has(id)) continue; seen.add(id); out.push({ kind: k, shape: g.shape, s: g.s, hollow: g.hollow, label: blipLabel(k, rpg) }); }
  return out;
}
const BLIP_D = Object.freeze({ tri: 'M0 -6.5L4.2 5H-4.2Z', otri: 'M0 -6.5L4.2 5H-4.2Z', ring: 'M0 -4.6L3 3.4H-3Z M8 0A8 8 0 1 0 -8 0A8 8 0 1 0 8 0Z', arrow: 'M0 -7L4.6 5.5L0 2.6L-4.6 5.5Z', chev: 'M-4.4 4.4L0 -4.6L4.4 4.4', lens: 'M0 -6.5Q2.8 0 0 6.5Q-2.8 0 0 -6.5Z',
  bar: 'M-2.4 -6H2.4A2.4 2.4 0 0 1 4.8 -3.6V3.6A2.4 2.4 0 0 1 2.4 6H-2.4A2.4 2.4 0 0 1 -4.8 3.6V-3.6A2.4 2.4 0 0 1 -2.4 -6Z', block: 'M-5 -7H5V7H-5Z M-5 -1H5V1H-5Z', diamond: 'M0 -4.6L3.4 0L0 4.6L-3.4 0Z' });
export const blipPath = (shape) => BLIP_D[shape] ?? BLIP_D.tri;
// the ping on the dial (pure): her { x, z, psi }, the boats, the ping { rangeM, at, until, has(id) }, t (her clock), reduced (no
// wave: every blip at once) → each marked boat { id, kind, shape, x, y (px on the 132 dial), rot (deg), d, out (past the range: on
// the rim), on (the wave has reached it), op (its ink: 1 at the ping, fading to fadeMin as the marks run out) }, nearest first
export function pingBlips(her, boats = [], ping = null, t = 0, { reduced = false, max = HUD.ping.max } = {}) {
  if (!her || !ping || !(ping.rangeM > 0)) return [];
  const P = HUD.ping, has = typeof ping.has === 'function' ? ping.has : () => true;
  const at = ping.at ?? t, until = ping.until ?? t + 1, age = t - at;
  const left = Math.min(1, Math.max(0, (until - t) / Math.max(1e-6, until - at))), op = +(P.fadeMin + (1 - P.fadeMin) * left).toFixed(3);
  const c = Math.cos(her.psi), sn = Math.sin(her.psi), out = [];
  for (const b of boats) {
    if (!has(b.id)) continue;
    const dx = b.x - her.x, dz = b.z - her.z, d = Math.hypot(dx, dz), ahead = dx * sn - dz * c, right = dx * c + dz * sn;   // her frame, as sonarBlips
    const k = d / ping.rangeM, r = Math.min(1, k) * P.R, ux = d > 0 ? right / d : 0, vy = d > 0 ? ahead / d : 0;
    out.push({ id: b.id, kind: b.kind, shape: BLIP_SHAPE[b.kind] ?? 'tri', s: blipGlyph(b.kind).s, d, x: +(66 + ux * r).toFixed(2), y: +(66 - vy * r).toFixed(2), rot: Math.round(wrap((b.heading ?? 0) - her.psi) / DEG),
      out: k > 1, on: reduced || age >= P.waveS * Math.min(1, k), op });
  }
  out.sort((p, q) => p.d - q.d);
  const shown = out.slice(0, max);
  spread(shown.filter((b) => !b.out), P.minPx, P.R);
  return shown;
}
// blips that would pile up pushed apart to at least min px (pure, deterministic, a few relaxation passes); each keeps its true spot as
// tx, ty and stays inside the rim
function spread(list, min, R) {
  for (const b of list) { b.tx = b.x; b.ty = b.y; }
  for (let it = 0; it < 8; it++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 1e-3) { const ang = j * 2.39996; dx = Math.cos(ang); dy = Math.sin(ang); d = 0; } else { dx /= d; dy /= d; }   // a coincident pair splits along a golden-angle bearing
      const push = (min - d) / 2;
      a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push; moved = true;
    }
    for (const b of list) { const rx = b.x - 66, ry = b.y - 66, r = Math.hypot(rx, ry); if (r > R) { b.x = 66 + rx * R / r; b.y = 66 + ry * R / r; } }
    if (!moved) break;
  }
  for (const b of list) { b.x = +b.x.toFixed(2); b.y = +b.y.toFixed(2); }
}

const LOCKED_LOOK = Object.freeze({ ring: 0, ink: 'empty', glyph: slotGlyph('locked') }), TRIAL_LOOK = Object.freeze({ ring: 0, ink: 'empty', glyph: slotGlyph('trial') }), READY = Object.freeze({ phase: 'ready' });
const HUD_CSS = `${dialSpotCss({ scope: '#lk-tplay', left: HUD_SPOTS.left, right: HUD_SPOTS.right, sizeVar: '--tp-dd', tablet: ':root.lk-tablet #lk-tplay' })}
#lk-tplay .tp-rd{position:absolute;box-sizing:border-box;border-radius:50%;background:var(--lk-glass-dense,rgb(var(--lk-brand-navy) / .93));-webkit-backdrop-filter:var(--lk-glass-blur);backdrop-filter:var(--lk-glass-blur);border:var(--lk-line,1px) solid var(--lk-glass-edge,rgb(var(--lk-cream) / .25));box-shadow:var(--lk-glass-shadow);container-type:size}
#lk-tplay .tp-rd::before{content:'';position:absolute;inset:0;border-radius:50%;background:url(/brand/dial/dial-glass.webp) center/cover;opacity:.13;mix-blend-mode:screen;pointer-events:none}
#lk-tplay .tp-rd svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#lk-tplay .tp-rd .ring{fill:none;stroke:rgb(var(--lk-cream) / .7);stroke-width:1.6}
#lk-tplay .tp-rd .tick{fill:none;stroke:rgb(var(--lk-cream) / .85);stroke-width:1.7;stroke-linecap:round}
#lk-tplay .tp-rd .bow{fill:rgb(var(--lk-cream) / .9);stroke:none}
#lk-tplay .tp-dial .nn circle{fill:rgb(var(--lk-brand-navy));stroke:rgb(var(--lk-amber,240 172 64));stroke-width:1.2}
#lk-tplay .tp-dial .nn text{font:800 7.2px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-amber,240 172 64));text-anchor:middle}
#lk-tplay .tp-dial .face{fill:url(#tpd-face)}
#lk-tplay .tp-dial .tk{fill:none;stroke:rgb(var(--lk-cream) / .35);stroke-width:.9}
#lk-tplay .tp-dial .hb{fill:none;stroke:rgb(var(--lk-amber,240 172 64) / .38);stroke-width:1.6}
#lk-tplay .tp-dial[data-hidden] .hb{stroke:rgb(var(--lk-amber,240 172 64) / .95)}
#lk-tplay .tp-dial .rock{fill:none;stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:7.5}
#lk-tplay .tp-dial .st1{fill:none;stroke:rgb(var(--lk-cream) / .8);stroke-width:1}
#lk-tplay .tp-dial .st5{fill:none;stroke:rgb(var(--lk-cream));stroke-width:1.9}
#lk-tplay .tp-dial .sl{font:600 7px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream) / .9);text-anchor:middle;font-variant-numeric:tabular-nums}
#lk-tplay .tp-dial .fl{fill:none;stroke:rgb(var(--lk-amber,240 172 64) / .9);stroke-width:1.6;stroke-linecap:round}
#lk-tplay .tp-dial .fx path{fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy));stroke-width:.8;stroke-linejoin:round}
#lk-tplay .tp-dial .mx path{fill:none;stroke:rgb(var(--lk-amber,240 172 64));stroke-width:1.1;stroke-linejoin:round}
#lk-tplay .tp-dial .nd .nb{fill:rgb(var(--lk-amber,240 172 64));stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:.8;stroke-linejoin:round}
#lk-tplay .tp-dial .nd .nt{fill:rgb(var(--lk-cream) / .9)}
#lk-tplay .tp-dial .hub{fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy));stroke-width:1.2}
#lk-tplay .tp-dial .hub2{fill:rgb(var(--lk-brand-navy))}
#lk-tplay .tp-dial .w{font:700 6.2px/1 var(--lk-ui,system-ui);letter-spacing:.2em;fill:rgb(var(--lk-cream) / .92);text-anchor:middle}
#lk-tplay .tp-dial[data-hidden] .w{fill:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-dial .win{fill:rgb(4 10 18 / .72);stroke:rgb(var(--lk-cream) / .4);stroke-width:.7}
#lk-tplay .tp-dial .m{font:600 14px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream));text-anchor:end;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
#lk-tplay .tp-dial .mu{font:500 6.4px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream) / .75)}
#lk-tplay .tp-dial .ar{display:none}
#lk-tplay .tp-dial .fm{font:500 5.8px/1 var(--lk-ui,system-ui);letter-spacing:.06em;fill:rgb(var(--lk-cream) / .78);text-anchor:middle;font-variant-numeric:tabular-nums}
#lk-tplay .tp-dial .rt rect{fill:rgb(var(--lk-cream) / .14)}
#lk-tplay .tp-dial .rt rect[data-on]{fill:rgb(var(--lk-cream) / .95)}
#lk-tplay .tp-dial .rt rect[data-on][data-hi]{fill:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-dial .rt line{stroke:rgb(var(--lk-cream) / .5);stroke-width:.6}
#lk-tplay .tp-dial .chev path{fill:none;stroke:rgb(var(--lk-cream) / .92);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;opacity:.18;transition:opacity .4s ease,stroke .4s ease}
#lk-tplay .tp-dial .chev path[data-on]{opacity:1}
#lk-tplay .tp-dial .chev[data-dash] path[data-on]{stroke:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-sonar .sw{position:absolute;left:0;right:0;top:63.6%;text-align:center;font:600 8.3cqw/1 var(--lk-ui,system-ui);letter-spacing:.16em;opacity:.8}
#lk-tplay .tp-sonar[data-ping] .bow{display:none}
#lk-tplay .tp-sonar[data-hidden] .me{opacity:.45}
#lk-tplay .tp-sonar .bl{fill:rgb(var(--lk-cream) / .6);stroke:none}
#lk-tplay .tp-sonar .bl.o{fill:none;stroke:rgb(var(--lk-cream) / .75);stroke-width:1.5;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}
#lk-tplay .tp-sonar .bl[data-t]{fill:rgb(var(--lk-cream) / .95)}
#lk-tplay .tp-sonar .bl.o[data-t]{fill:none;stroke:rgb(var(--lk-cream) / .95)}
#lk-tplay .tp-sonar .lk{fill:none;stroke:rgb(var(--lk-amber,240 172 64));stroke-width:1.5}
#lk-tplay .tp-sonar .rm{stroke:rgb(var(--lk-cream) / .9);stroke-width:2.2;stroke-linecap:round}
#lk-tplay .tp-sonar .mp{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;z-index:-1;pointer-events:none;display:none}
#lk-tplay .tp-sonar[data-map] .mp{display:block}
#lk-tplay .tp-sonar .scw{position:absolute;inset:0;border-radius:50%;overflow:hidden;z-index:-1;pointer-events:none;display:none}
#lk-tplay .tp-sonar[data-map] .scw{display:block}
#lk-tplay .tp-sonar .sc{position:absolute;left:0;right:0}
#lk-tplay .tp-sonar .sc.t{top:10%;height:22%;background:linear-gradient(rgb(var(--lk-brand-navy) / .82) 0 45%,transparent)}
#lk-tplay .tp-sonar .sc.b{bottom:10%;height:30%;background:linear-gradient(0deg,rgb(var(--lk-brand-navy) / .82) 0 55%,transparent)}
#lk-tplay .tp-sonar[data-map] :is(.bls,.pbs,.mk){filter:drop-shadow(0 0 1.1px rgb(var(--lk-brand-navy) / .95))}
#lk-tplay .tp-sonar .nn,#lk-tplay .tp-sonar .rr,#lk-tplay .tp-sonar .tp,#lk-tplay .tp-sonar .inr{display:none}
#lk-tplay .tp-sonar[data-map] .nn{display:inline}
#lk-tplay .tp-sonar[data-map][data-ping] .tp{display:inline}
#lk-tplay .tp-sonar[data-map] .ov *{vector-effect:non-scaling-stroke}
#lk-tplay .tp-sonar .rr{fill:none;stroke:rgb(104 228 240 / .8);stroke-width:1.3}
#lk-tplay .tp-sonar .tp{fill:rgb(var(--lk-brand-navy) / .8)}
#lk-tplay .tp-sonar[data-map] .sw{top:12.5%;font-size:7cqw}
#lk-tplay .tp-sonar[data-map] .inr{display:flex}
#lk-tplay .tp-sonar .inr{position:absolute;left:0;right:0;bottom:10%;flex-direction:column;align-items:center;gap:.18em;pointer-events:none;font-variant-numeric:tabular-nums;z-index:1}
#lk-tplay .tp-sonar .rw{display:flex;align-items:baseline;gap:.4em;line-height:1.05;white-space:nowrap}
#lk-tplay .tp-sonar .rw i{font-style:normal;font-weight:var(--lk-medium);font-size:var(--lk-fs-caption);letter-spacing:var(--lk-track-caps);color:var(--lk-ink)}
#lk-tplay .tp-sonar .rw b{font-weight:var(--lk-medium);font-size:var(--lk-fs-caption);color:var(--lk-ink)}
#lk-tplay .tp-sonar .rw.pl b{font-size:var(--lk-fs-label);font-weight:var(--lk-semibold,600);letter-spacing:.01em}
#lk-tplay .tp-sonar .rw small{font-size:var(--lk-fs-caption);font-weight:var(--lk-medium);margin-left:.15em;color:var(--lk-ink-soft)}
#lk-tplay .tp-sonar .nn circle{fill:rgb(var(--lk-brand-navy));stroke:rgb(var(--lk-amber,240 172 64));stroke-width:1.2}
#lk-tplay .tp-sonar .nn text{font:800 7.2px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-amber,240 172 64));text-anchor:middle}
#lk-tplay .tp-skills{position:absolute;bottom:22px;display:flex;gap:12px;align-items:flex-start}
#lk-tplay .tp-slot{all:unset;box-sizing:border-box;position:relative;width:64px;height:64px;flex:none;border-radius:14px;color:var(--lk-ink,#f3ecdc)}
#lk-tplay .tp-slot svg{width:100%;height:100%;overflow:visible}
#lk-tplay .tp-slot.empty{border:1.5px solid rgb(var(--lk-cream) / .28);background:rgb(var(--lk-brand-navy) / .35)}
#lk-tplay .tp-slot .bg{fill:rgb(var(--lk-brand-navy) / .86)}
#lk-tplay .tp-slot .base{fill:none;stroke:rgb(var(--lk-cream) / .22);stroke-width:3}
#lk-tplay .tp-slot .cd{fill:rgb(var(--lk-brand-navy) / .74)}
#lk-tplay .tp-slot .ch{stroke:rgb(var(--lk-cream) / .55);stroke-width:1.2;stroke-linecap:round}
#lk-tplay .tp-slot .gl .f{fill:rgb(var(--lk-cream) / .96);stroke:rgb(var(--lk-brand-navy) / .95);stroke-width:2.6;stroke-linejoin:round;paint-order:stroke}
#lk-tplay .tp-slot .gl .d{fill:rgb(var(--lk-brand-navy))}
#lk-tplay .tp-slot .gl .so{fill:none;stroke:rgb(var(--lk-brand-navy) / .95);stroke-width:8.4;stroke-linecap:round;stroke-linejoin:round}
#lk-tplay .tp-slot .gl .s{fill:none;stroke:rgb(var(--lk-cream) / .96);stroke-width:4.6;stroke-linecap:round;stroke-linejoin:round}
#lk-tplay .tp-slot[data-ink=amber] .gl .f{fill:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-slot[data-ink=amber] .gl .s{stroke:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-slot .rg{fill:none;stroke-width:3;stroke-linecap:round;transition:stroke .3s ease,stroke-opacity .3s ease}
#lk-tplay .tp-slot[data-ink=ready] .rg{stroke:rgb(var(--lk-cream));stroke-opacity:.9}
#lk-tplay .tp-slot[data-ink=amber] .rg{stroke:rgb(var(--lk-amber,240 172 64));stroke-opacity:1;transition:none}
#lk-tplay .tp-slot[data-ink=cool] .rg{stroke:rgb(var(--lk-cream));stroke-opacity:.55;transition:none}
#lk-tplay .tp-slot .gl{transition:opacity .3s ease}
#lk-tplay .tp-slot .lv{position:absolute;right:-4px;bottom:-2px;padding:1px 4px;border-radius:6px;background:rgb(var(--lk-brand-navy) / .85);border:1px solid rgb(var(--lk-cream) / .45);font:600 10px/1.2 var(--lk-ui,system-ui);letter-spacing:.04em}
#lk-tplay .tp-slot .nm{position:absolute;left:50%;top:calc(100% + 5px);transform:translateX(-50%);white-space:nowrap;font:700 11px/1 var(--lk-ui,system-ui);letter-spacing:.12em;color:rgb(var(--lk-cream) / .95);text-shadow:0 1px 2px rgb(var(--lk-brand-navy) / .95),0 0 6px rgb(var(--lk-brand-navy) / .8);pointer-events:none}
#lk-tplay .tp-skills[data-tablet] .tp-slot .nm{font-size:12px}
#lk-tplay .tp-slot.sk{pointer-events:auto;cursor:pointer;touch-action:none}
#lk-tplay .tp-slot.sk:hover .rg{stroke-opacity:1}
#lk-tplay .tp-slot.empty{pointer-events:auto;cursor:default}
#lk-tplay .tp-slot.empty:hover{border-color:rgb(var(--lk-cream) / .4)}
#lk-tplay .tp-slot .kn{position:absolute;left:-3px;top:-3px;padding:0 4px;border-radius:6px;background:rgb(var(--lk-brand-navy) / .85);border:1px solid rgb(var(--lk-cream) / .4);font:600 10px/1.3 var(--lk-ui,system-ui);letter-spacing:.04em;pointer-events:none}
#lk-tplay .tp-slot.empty .kn{background:none;border-color:transparent;opacity:.4}
#lk-tplay .tp-lv{position:absolute;pointer-events:auto;--bd:36px}
#lk-tplay .tp-lv[hidden]{display:none}
#lk-tplay .tp-lv .bar{position:absolute;box-sizing:border-box;border-radius:3px;background:rgb(var(--lk-brand-navy) / .72);border:1px solid rgb(var(--lk-cream) / .55);overflow:hidden;box-shadow:0 1px 3px rgb(0 0 0 / .35)}
#lk-tplay .tp-lv .fl{position:absolute;left:0;top:0;bottom:0;width:0;background:rgb(var(--lk-cream) / .92);transition:width .6s cubic-bezier(.3,.7,.3,1),background-color 1.2s ease}
#lk-tplay .tp-lv[data-gain] .fl{background:rgb(var(--lk-amber,240 172 64));transition:width .6s cubic-bezier(.3,.7,.3,1),background-color 0s}
#lk-tplay .tp-lv[data-reset] .fl{transition:none}
#lk-tplay .tp-lv .tk{position:absolute;inset:0;z-index:1;background:repeating-linear-gradient(90deg,transparent 0 calc(25% - 1px),rgb(var(--lk-brand-navy) / .55) calc(25% - 1px) 25%)}
#lk-tplay .tp-lv .bd{position:absolute;left:0;bottom:0;width:var(--bd);height:var(--bd);box-sizing:border-box;border-radius:50%;background:rgb(var(--lk-brand-navy) / .9);border:2px solid rgb(var(--lk-cream) / .9);display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 1px 4px rgb(0 0 0 / .45);color:rgb(var(--lk-cream))}
#lk-tplay .tp-lv .lw{font:700 7.5px/1 var(--lk-ui,system-ui);letter-spacing:.14em;opacity:.78;margin:1px 0 1px .14em}
#lk-tplay .tp-lv .ln{font:700 15px/1 var(--lk-ui,system-ui);font-variant-numeric:tabular-nums}
#lk-tplay .tp-lv .pt{position:absolute;right:-7px;top:-6px;min-width:17px;height:17px;box-sizing:border-box;padding:0 4px;border-radius:9px;background:rgb(var(--lk-amber,240 172 64));color:rgb(var(--lk-brand-navy));border:1.5px solid rgb(var(--lk-brand-navy));font:800 10px/14px var(--lk-ui,system-ui);text-align:center}
#lk-tplay .tp-lv .pt:empty{display:none}
#lk-tplay .tp-lv .nx{position:absolute;right:calc(100% - var(--bd));top:calc(100% + 3px);white-space:nowrap;font:600 10px/1 var(--lk-ui,system-ui);letter-spacing:.04em;font-variant-numeric:tabular-nums;color:rgb(var(--lk-cream) / .95);text-shadow:0 1px 2px rgb(var(--lk-brand-navy) / .95),0 0 6px rgb(var(--lk-brand-navy) / .8);opacity:0;transition:opacity .25s ease;pointer-events:none}
#lk-tplay .tp-lv[data-edge] .nx{right:auto;left:0}
#lk-tplay .tp-lv:hover .nx,#lk-tplay .tp-lv[data-open] .nx,#lk-tplay .tp-lv[data-gain] .nx{opacity:1}
#lk-tplay .tp-lv[data-up] .bd{animation:tp-lvup 1.4s ease-out}
@keyframes tp-lvup{0%{border-color:rgb(var(--lk-amber,240 172 64));box-shadow:0 0 0 0 rgb(var(--lk-amber,240 172 64) / .9)}35%{transform:scale(1.18);box-shadow:0 0 0 9px rgb(var(--lk-amber,240 172 64) / .35)}100%{transform:scale(1);box-shadow:0 0 0 16px rgb(var(--lk-amber,240 172 64) / 0)}}
#lk-tplay .tp-sonar .sk{position:absolute;left:calc(100% + 10px);bottom:6px;display:none;grid-template-columns:14px auto;gap:3px 6px;align-items:center;padding:6px 8px;border-radius:8px;background:rgb(var(--lk-brand-navy) / .88);border:1px solid rgb(var(--lk-cream) / .35);font:600 11px/1 var(--lk-ui,system-ui);letter-spacing:.02em;white-space:nowrap;pointer-events:none;color:rgb(var(--lk-cream) / .95)}
#lk-tplay .tp-sonar .sk{bottom:auto;top:6px}
#lk-tplay .tp-sonar:hover .sk:not(:empty),#lk-tplay .tp-sonar[data-key] .sk:not(:empty){display:grid}
#lk-tplay .tp-sonar .sk svg{width:14px;height:14px;overflow:visible}
#lk-tplay .tp-sonar .sk .bl{fill:rgb(var(--lk-cream) / .95)}
#lk-tplay .tp-sonar .sk .bl.o{fill:none;stroke:rgb(var(--lk-cream) / .95)}
#lk-tplay .tp-slot .pp{position:absolute;left:50%;bottom:9px;transform:translateX(-50%);display:flex;gap:3px;pointer-events:none}
#lk-tplay .tp-slot .pp b{width:4px;height:4px;box-sizing:border-box;border-radius:50%;border:1px solid rgb(var(--lk-cream) / .28)}
#lk-tplay .tp-slot .pp b.on{background:rgb(var(--lk-cream) / .9);border-color:transparent}
#lk-tplay .tp-slot.locked .bg{fill:rgb(var(--lk-brand-navy) / .5)}
#lk-tplay .tp-slot.locked .lt,#lk-tplay .tp-slot.locked .bv,#lk-tplay .tp-slot.locked:not([data-busy]) .cd,#lk-tplay .tp-slot.locked:not([data-busy]) .ch{display:none}
#lk-tplay .tp-slot.locked .base{stroke:rgb(var(--lk-cream) / .2);stroke-width:1.5;stroke-dasharray:4 3}
#lk-tplay .tp-slot.locked .rg,#lk-tplay .tp-slot.locked .pp{display:none}
#lk-tplay .tp-slot.locked .nm{opacity:.5}
#lk-tplay .tp-slot .tr{display:none;position:absolute;left:50%;bottom:6px;transform:translateX(-50%);font:600 10px/1 var(--lk-ui,system-ui);letter-spacing:.04em;color:rgb(var(--lk-cream) / .9);pointer-events:none}
#lk-tplay .tp-slot.locked.trial .tr{display:block}
#lk-tplay .tp-slot.locked.trial[data-busy] .rg{display:inline}
#lk-tplay .tp-slot.locked .kn{background:none;border-color:transparent;opacity:.4}
#lk-tplay .tp-slot[data-halo]{box-shadow:0 0 0 2px rgb(var(--lk-brand-navy) / .55),0 0 0 4px rgb(var(--lk-amber,240 172 64) / .55),0 0 14px 5px rgb(var(--lk-amber,240 172 64) / .28)}   /* a navy hairline keeps the amber apart from the cream ring */
#lk-tplay .tp-slot{transition:box-shadow .4s ease}
#lk-tplay .tp-grow{all:unset;box-sizing:border-box;position:absolute;width:28px;height:22px;border-radius:8px;background:rgb(var(--lk-amber,240 172 64));color:rgb(var(--lk-brand-navy));border:2px solid rgb(var(--lk-brand-navy));display:flex;align-items:center;justify-content:center;cursor:pointer;pointer-events:auto;touch-action:none;z-index:2;box-shadow:0 1px 4px rgb(0 0 0 / .45)}
#lk-tplay .tp-grow svg{width:16px;height:16px}
#lk-tplay .tp-grow[hidden]{display:none}
#lk-tplay .tp-grow::after{content:"";position:absolute;inset:-11px -8px}
#lk-tplay .tp-grow:hover{background:rgb(var(--lk-cream))}
#lk-tplay .tp-grow:focus-visible{outline:2px solid rgb(var(--lk-cream));outline-offset:2px}
#lk-tplay .tp-skills[data-tablet] ~ .tp-grow{width:32px;height:26px}
#lk-tplay .tp-skills[data-tablet] ~ .tp-grow::after{inset:-9px -6px}
#lk-tplay .tp-slot[data-grew]{animation:tp-grew .7s ease-out}
@keyframes tp-grew{0%{box-shadow:0 0 0 3px rgb(var(--lk-amber,240 172 64)),0 0 22px 9px rgb(var(--lk-amber,240 172 64) / .7)}100%{box-shadow:0 0 0 0 rgb(var(--lk-amber,240 172 64) / 0)}}
#lk-tplay .tp-sonar .pr,#lk-tplay .tp-sonar .hm,#lk-tplay .tp-sonar[data-ping] .r0,#lk-tplay .tp-sonar[data-ping] .cone,#lk-tplay .tp-sonar[data-ping] .me{display:none}
#lk-tplay .tp-sonar[data-ping] .hm{display:inline}
#lk-tplay .tp-sonar .hm circle{fill:rgb(var(--lk-brand-navy) / .85);stroke:rgb(var(--lk-cream) / .6);stroke-width:1}
#lk-tplay .tp-sonar .hm path{fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy));stroke-width:1;stroke-linejoin:round}
#lk-tplay .tp-sonar .hm .ht{fill:none;stroke:rgb(var(--lk-cream) / .95);stroke-width:2.4;stroke-linecap:round}
#lk-tplay .tp-sonar[data-ping] .pr{display:inline}
#lk-tplay .tp-sonar[data-ping]:not([data-hidden]) .sw{visibility:hidden}   /* the rim's own label says the range */
#lk-tplay .tp-sonar .prc{display:none}
#lk-tplay .tp-sonar[data-ping] .prc{display:inline}
#lk-tplay .tp-sonar .prc{fill:none;stroke:rgb(var(--lk-cream) / .3);stroke-width:1;stroke-dasharray:2 3}
#lk-tplay .tp-sonar .pr text{font:700 10px/1 var(--lk-ui,system-ui);letter-spacing:.04em;fill:rgb(var(--lk-cream) / .85);stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:3;paint-order:stroke;text-anchor:middle}
#lk-tplay .tp-sonar .pb{fill:rgb(104 228 240);stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:1.2;paint-order:stroke;transition:opacity .25s ease}
#lk-tplay .tp-sonar .pb.o{fill:none;stroke:rgb(104 228 240);stroke-width:1.7;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}
#lk-tplay .tp-sonar .pq{font:800 8px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:2.4;paint-order:stroke;text-anchor:middle}
#lk-tplay .tp-sonar .pr text.fd{font:800 8.6px/1 var(--lk-ui,system-ui);letter-spacing:.12em;fill:rgb(104 228 240);stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:3;paint-order:stroke}
#lk-tplay .tp-sonar .pr text.l1{font-size:7px;text-anchor:start;fill:rgb(var(--lk-cream) / .6)}
#lk-tplay .tp-sonar .rm{stroke:rgb(104 228 240)}
#lk-tplay .tp-sonar .pw{fill:rgb(104 228 240 / .06);stroke:rgb(104 228 240);stroke-width:2;transform-box:fill-box;transform-origin:center;transform:scale(0);opacity:0;animation:tp-ping 1.6s cubic-bezier(.35,.4,.55,1) forwards}
#lk-tplay .tp-sonar .pw.e{stroke-width:1;animation-delay:.22s}
@keyframes tp-ping{0%{transform:scale(.04);opacity:1}80%{opacity:.75}100%{transform:scale(1);opacity:0}}
#lk-tplay .tp-slot.passive{border-radius:50%;cursor:default}
#lk-tplay .tp-slot.passive.sk{cursor:default}
#lk-tplay .tp-slot.passive .in{opacity:.45;transition:opacity .25s ease}
#lk-tplay .tp-slot.passive[data-on] .in{opacity:1}
#lk-tplay .tp-slot.passive[data-on] .rg{stroke-opacity:1;stroke-width:3.6}
#lk-tplay .tp-slot.passive[data-on]:not([data-halo]){box-shadow:0 0 12px 3px rgb(var(--lk-cream) / .38)}
#lk-tplay .tp-slot.passive.locked .in{display:none}
#lk-tplay .tp-slot .au{position:absolute;left:50%;top:-7px;transform:translateX(-50%);padding:1px 4px 0;border-radius:6px;background:rgb(var(--lk-brand-navy) / .9);border:1px solid rgb(var(--lk-cream) / .5);font:700 8.5px/1.25 var(--lk-ui,system-ui);letter-spacing:.12em;color:rgb(var(--lk-cream) / .92);pointer-events:none}
#lk-tplay .tp-slot.passive.locked .au{opacity:.55}
#lk-tplay .tp-slot .pl{display:none;position:absolute;right:-5px;top:-5px;width:17px;height:17px;box-sizing:border-box;border-radius:50%;background:rgb(var(--lk-brand-navy) / .95);border:1px solid rgb(var(--lk-cream) / .55);color:rgb(var(--lk-cream) / .9);align-items:center;justify-content:center;pointer-events:none}
#lk-tplay .tp-slot .pl svg{width:9px;height:10.5px}
#lk-tplay .tp-slot.locked .pl{display:flex}
#lk-tplay .tp-slot.passive .pl{right:-3px;top:-3px}
#lk-tplay .tp-slot.locked:not(.trial) .base{stroke:rgb(var(--lk-cream) / .32)}
#lk-tplay .tp-slot.locked.trial .base{stroke:rgb(var(--lk-cream) / .5);stroke-dasharray:5 3}
@media (prefers-reduced-motion:reduce){#lk-tplay .tp-slot[data-grew],#lk-tplay .tp-lv[data-up] .bd{animation:none}#lk-tplay .tp-lv .fl{transition:none}#lk-tplay .tp-slot .rg{transition:none}#lk-tplay .tp-sonar .pw{display:none}}`;

// the five icons (the RTS pass: one bold silhouette each, a distinct shape language, cream on the lit navy tile, a navy outline):
// .f a filled figure, .d a navy detail, .so/.s a thick line's navy outline and its cream body. 64 px grid; the figure keeps clear of
// the frame (3 px) and of the pips (y 51 to 55)
export const ICONS = Object.freeze({
  // her head and neck stretched forward, lunging right, three speed streaks trailing: horizontal, forward ("Tessie dashes")
  dash: '<rect class="f" x="10" y="25.4" width="12" height="4.2" rx="2.1"/><rect class="f" x="6" y="30.8" width="16" height="4.2" rx="2.1"/><rect class="f" x="11" y="36.2" width="10" height="4.2" rx="2.1"/>'
    + '<path class="f" d="M24 36C30 32 36 28.5 42 26.6C46 25.4 50.5 25.4 53.6 27.4C56.2 29 56.2 32.2 53.6 33.8C50.6 35.6 46.4 35.4 42.4 35C36.2 34.6 30.4 36.6 25.2 40.4Z"/><circle class="d" cx="50" cy="29" r="1.6"/><path class="d" d="M47.5 32.6h6" style="stroke:rgb(var(--lk-brand-navy));stroke-width:1;stroke-linecap:round"/>',
  // a radar scope: the ring, a sweep wedge from its centre and two blips (a scope, not a broadcast): radial
  sonar: '<circle class="so" cx="32" cy="29" r="17" style="stroke-width:7"/><circle class="s" cx="32" cy="29" r="17" style="stroke-width:3.6"/>'
    + '<path class="f" d="M32 29L32 14.5A14.5 14.5 0 0 1 44.56 21.75Z"/><circle class="f" cx="32" cy="29" r="2.6"/><circle class="f" cx="23.5" cy="35" r="2.8"/><circle class="f" cx="39.5" cy="37" r="2.3"/>',
  // a hook with its eye and barb, a glint by it: the bait (a vertical curl)
  lure: '<path class="so" d="M38 14.5V35a8 8 0 0 1-16 0v-4.5M22 30.5l4.6 4.4"/><circle class="so" cx="38" cy="11" r="3.4"/>'
    + '<path class="s" d="M38 14.5V35a8 8 0 0 1-16 0v-4.5M22 30.5l4.6 4.4"/><circle class="s" cx="38" cy="11" r="3.4" style="stroke-width:3.2"/>'
    + '<path class="f" d="M20 10l1.8 4.9L26.7 16.7l-4.9 1.8L20 23.4l-1.8-4.9L13.3 16.7l4.9-1.8Z"/>',
  // a tight turn: a thick U-turn arrow curling back on itself (round: a passive), a speed streak by it ("she turns tighter")
  nimble: '<path class="so" d="M21 48V30a11 11 0 0 1 22 0v5"/><path class="s" d="M21 48V30a11 11 0 0 1 22 0v5"/>'
    + '<path class="f" d="M34.6 33.5H51.4L43 45Z"/><rect class="f" x="9" y="22" width="7" height="3.6" rx="1.8"/><rect class="f" x="7" y="28.5" width="9" height="3.6" rx="1.8"/>',
  // her neck arched in a leap, her head coming down at the water, a splash where she left it ("she pounces")
  pounce: '<rect class="f" x="8" y="44" width="48" height="4.2" rx="2.1"/><path class="f" d="M12 45C13.5 31 22 19.5 34 15.5C40.5 13.4 48 14.2 51.6 18.6C54 21.6 52.6 25.4 49 25.6C46.4 25.8 44.8 24 42.6 22.6C36.6 19.2 27.4 27 25.4 45Z"/>'
    + '<circle class="d" cx="47.2" cy="18.6" r="1.5"/><circle class="f" cx="9.5" cy="37" r="2"/><circle class="f" cx="29.5" cy="38.5" r="1.7"/><path class="f" d="M52 44.5C51.2 40.8 52.6 37.4 55.4 35.6C55 38.6 55.6 41.6 57 44.5Z"/>',
});
// the tile's frame: a rounded square from twelve o'clock, clockwise (the state ring runs along it: pathLength 100); a passive's a circle
const FRAME = 'M32 2H50A12 12 0 0 1 62 14V50A12 12 0 0 1 50 62H14A12 12 0 0 1 2 50V14A12 12 0 0 1 14 2Z';
const RING_FRAME = 'M32 2A30 30 0 1 1 32 62A30 30 0 1 1 32 2Z';
// the padlock on a slot not yet yours (skills v2: active or passive, locked or on free tries)
export const PADLOCK = '<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M3.3 6.4V4.4a2.7 2.7 0 0 1 5.4 0v2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="1.4" y="6.2" width="9.2" height="7" rx="1.7" fill="currentColor"/></svg>';
const CREAM = (a) => `stop-color:rgb(var(--lk-cream));stop-opacity:${a}`;
// one tile: the lit ground, the figure, the cooldown wipe, the bevel, the frame and its state ring
export const tileSvg = (id, round = false) => (round ? roundTile(id) : `<svg viewBox="0 0 64 64"><defs><radialGradient id="tpl-${id}" cx=".38" cy=".32" r=".78"><stop offset="0" style="${CREAM(0.22)}"/><stop offset=".55" style="${CREAM(0.05)}"/><stop offset="1" style="${CREAM(0)}"/></radialGradient>`
  + `<linearGradient id="tpv-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="${CREAM(0.55)}"/><stop offset=".45" style="${CREAM(0.06)}"/><stop offset="1" style="stop-color:#000;stop-opacity:.5"/></linearGradient>`
  + `<clipPath id="tpc-${id}"><rect x="3" y="3" width="58" height="58" rx="11"/></clipPath></defs>`
  + `<rect class="bg" x="3" y="3" width="58" height="58" rx="11"/><rect class="lt" x="3" y="3" width="58" height="58" rx="11" fill="url(#tpl-${id})"/>`
  + `<g class="gl">${ICONS[id] ?? ''}</g><path class="cd" clip-path="url(#tpc-${id})" d=""/><line class="ch" clip-path="url(#tpc-${id})" x1="32" y1="32" x2="32" y2="32"/>`
  + `<rect class="bv" x="5" y="5" width="54" height="54" rx="9" fill="none" stroke="url(#tpv-${id})" stroke-width="1.4"/>`
  + `<path class="base" d="${FRAME}"/><path class="rg" d="${FRAME}" pathLength="100" stroke-dasharray="100 100"/></svg>`);
// a passive's tile: the same family, round (the shape says "it works on its own"), a soft inner light (.in) that brightens while it works
const roundTile = (id) => `<svg viewBox="0 0 64 64"><defs><radialGradient id="tpl-${id}" cx=".38" cy=".32" r=".78"><stop offset="0" style="${CREAM(0.22)}"/><stop offset=".55" style="${CREAM(0.05)}"/><stop offset="1" style="${CREAM(0)}"/></radialGradient>`
  + `<radialGradient id="tpi-${id}" cx=".5" cy=".5" r=".5"><stop offset=".55" style="${CREAM(0)}"/><stop offset="1" style="${CREAM(0.3)}"/></radialGradient>`
  + `<linearGradient id="tpv-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="${CREAM(0.55)}"/><stop offset=".45" style="${CREAM(0.06)}"/><stop offset="1" style="stop-color:#000;stop-opacity:.5"/></linearGradient>`
  + `<clipPath id="tpc-${id}"><circle cx="32" cy="32" r="29"/></clipPath></defs>`
  + `<circle class="bg" cx="32" cy="32" r="29"/><circle class="lt" cx="32" cy="32" r="29" fill="url(#tpl-${id})"/><circle class="in" cx="32" cy="32" r="29" fill="url(#tpi-${id})"/>`
  + `<g class="gl">${ICONS[id] ?? ''}</g><path class="cd" clip-path="url(#tpc-${id})" d=""/><line class="ch" clip-path="url(#tpc-${id})" x1="32" y1="32" x2="32" y2="32"/>`
  + `<circle class="bv" cx="32" cy="32" r="27" fill="none" stroke="url(#tpv-${id})" stroke-width="1.4"/>`
  + `<path class="base" d="${RING_FRAME}"/><path class="rg" d="${RING_FRAME}" pathLength="100" stroke-dasharray="100 100"/></svg>`;
const SONAR_SVG = (cone) => `<canvas class="mp"></canvas><i class="scw"><i class="sc t"></i><i class="sc b"></i></i><svg viewBox="0 0 132 132"><circle class="ring" cx="66" cy="66" r="63.9"/><path class="tick" d="${TICKS()}"/><g class="nn" transform="translate(66 7.4)"><circle r="5.2"/><text y="2.7">N</text></g><path class="bow" d="${BOW}"/>
<g class="ov"><circle class="r0" cx="66" cy="66" r="${(54 * 50 / 160).toFixed(1)}" fill="none" stroke-width="1" style="stroke:rgb(var(--lk-cream) / .14)"/><circle class="r0" cx="66" cy="66" r="${(54 * 100 / 160).toFixed(1)}" fill="none" stroke-width="1" style="stroke:rgb(var(--lk-cream) / .14)"/>
<path class="cone" d="M66 66L${(66 + 54 * Math.sin(cone)).toFixed(1)} ${(66 - 54 * Math.cos(cone)).toFixed(1)}A54 54 0 0 0 ${(66 - 54 * Math.sin(cone)).toFixed(1)} ${(66 - 54 * Math.cos(cone)).toFixed(1)}Z" style="fill:rgb(var(--lk-cream) / .06)"/>
<circle class="rr" cx="66" cy="66" r="54"/><circle class="prc" cx="66" cy="66" r="27"/><g class="pwg"></g></g><g class="mk"><path class="me" d="M66 59l4 10h-8z" style="fill:rgb(var(--lk-cream) / .95)"/><g class="hm"><circle cx="66" cy="66" r="8"/><path d="M66 58.5L71 71L66 68L61 71Z"/><path class="ht" d="M66 8.5V16"/></g></g><g class="rim"></g><g class="bls"></g><g class="pbs"></g><g class="pr"><rect class="tp tp1" rx="3"/><rect class="tp tp2" rx="3"/><text class="l1" x="99" y="69"></text><text class="l2" x="66" y="123.5"></text><text class="fd" x="66" y="88"></text></g></svg><b class="sw">SONAR</b><div class="inr"><div class="rw pl"><b class="place"></b></div><div class="rw s"><i>DPT</i><b><span class="dep">0</span><small>m</small></b></div></div><div class="sk"></div>`;

// ---- her dive dial (the right dial, 2026-12-02): a professional depth instrument in the activities' frame ----
// A bourdon depth gauge's face (its references: the Tessie HUD note, § Her dive dial) on her compass bezel. The bezel's ticks
// turn with her heading under a small fixed ▲ and carry Sail's amber circled N, upright. The face: a 270° scale, 0 m at the lower left,
// 20 m at the lower right, through the top, a fine tick each metre and a heavy one each 5 m with its number; the HIDDEN band (8 m and
// deeper: no boat can see her) a thin amber arc inside the ticks, bright while she is hidden; a sweeping needle (amber, a cream tail,
// a cream hub) with a thin amber trace from 0 m to her depth; the floor under her a cream index outside the scale, the scale past it
// dark (no water there); the dive's deepest point an amber hollow index inside it (a dive computer's MAX, cleared at the surface).
// Above the hub her word (SURFACE, AWASH, DIVE, DEEP; HIDDEN wins) and "FLOOR 34 m"; below it a dark window, a dive computer's: her
// depth in large tabular digits and the ascent / descent bar (three cells up, three down, the last amber: as fast as she climbs or
// sinks); the speed chevrons under the window
export const DIVE = Object.freeze({ maxM: 20, hiddenM: 8, r: 47, a0: 225, sweep: 270, labels: Object.freeze([0, 5, 10, 15, 20]), rateMax: 1.2, rateSegs: 3, surfaceM: 0.3 });
// a depth's point on the scale (pure): m → [x, y] in the 132 box at radius r
export const diveAt = (m, r = DIVE.r) => { const u = Math.min(1, Math.max(0, m / DIVE.maxM)), a = (DIVE.a0 + DIVE.sweep * u) * DEG; return [+(66 + r * Math.sin(a)).toFixed(2), +(66 - r * Math.cos(a)).toFixed(2)]; };
// an arc along the scale from m0 to m1 (pure): an SVG path
export function diveArc(m0, m1, r = DIVE.r) {
  const a = Math.min(m0, m1), b = Math.max(m0, m1, a + 1e-3), [x0, y0] = diveAt(a, r), [x1, y1] = diveAt(b, r), large = ((Math.min(b, DIVE.maxM) - Math.max(0, a)) / DIVE.maxM) * DIVE.sweep > 180 ? 1 : 0;
  return `M${x0} ${y0}A${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}
// the dial's reading (pure): her nose's depth (m), the water under her (m; null unknown), hidden, her word, heading psi (rad, clockwise
// from north), climb (m/s, + sinking) → { k (her share of the scale), word, num, floorM, floorK (null past the scale), floorText,
// north (deg: the bezel's turn), arrow ('▲' | '▼' | '') }
export function diveReading({ nose = 0, floor = null, hidden = false, word = 'SURFACE', psi = 0, climb = 0, arrowV = 0.2 } = {}) {
  const n = Math.max(0, +nose || 0), f = Number.isFinite(floor) && floor > 0 ? floor : null;
  return { k: Math.min(1, n / DIVE.maxM), word: hidden ? 'HIDDEN' : word, num: n.toFixed(n < 10 ? 1 : 0), floorM: f, floorK: f != null && f < DIVE.maxM ? f / DIVE.maxM : null,
    floorText: f == null ? '' : f > DIVE.maxM ? `floor ${DIVE.maxM}+ m` : `floor ${f.toFixed(f < 10 ? 1 : 0)} m`, north: Math.round(-wrap(psi) / DEG), arrow: climb < -arrowV ? '▲' : climb > arrowV ? '▼' : '',
    depthM: n, rate: Math.max(-1, Math.min(1, -(+climb || 0) / DIVE.rateMax)) };
}
const TICKS = (r0 = 63.9, rMin = 60.2, rMaj = 57.3) => Array.from({ length: 36 }, (_, i) => i).filter((i) => i).map((i) => { const a = i * 10 * DEG, r1 = i % 3 ? rMin : rMaj; return `M${(66 + Math.sin(a) * r0).toFixed(1)} ${(66 - Math.cos(a) * r0).toFixed(1)}L${(66 + Math.sin(a) * r1).toFixed(1)} ${(66 - Math.cos(a) * r1).toFixed(1)}`; }).join('');
const BOW = 'M66 6.6L61.8 15.2H70.2Z';   // Sail's Coach's bow, in the 132 box
const NOTCH = 'M66 2.6L62.4 8.6H69.6Z';   // the dive dial's lubber mark: a small bow at the rim, so the bezel's N reads under it
// the scale's engineered ticks: every metre a fine tick, every 5 m a heavy one (a bourdon gauge's dial)
const scaleTicks = (step, r0, r1) => Array.from({ length: DIVE.maxM / step + 1 }, (_, i) => { const m = i * step, [x0, y0] = diveAt(m, r0), [x1, y1] = diveAt(m, r1); return `M${x0} ${y0}L${x1} ${y1}`; }).join('');
const TRI_IN = 'M0 -3.4L2.6 1.6H-2.6Z';   // an index pointing in to the scale (the floor), drawn at the scale's angle
const RATE = { x: 82.6, y0: 102, h: 2.2, gap: 0.7, w: 3.6 };   // the ascent / descent bar in the depth window: three cells up, three down
// the dive dial's SVG (the 132 box; its frame is the .tp-rd glass, as Sail's dials)
export const diveDialSvg = () => `<svg viewBox="0 0 132 132"><defs><radialGradient id="tpd-face" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="rgb(255 255 255 / .05)"/><stop offset="1" stop-color="rgb(0 0 0 / .18)"/></radialGradient></defs>
<circle class="face" cx="66" cy="66" r="56.6"/><circle class="ring" cx="66" cy="66" r="63.9"/>
<g class="cmp"><path class="tick" d="${TICKS()}"/></g><g class="nn" transform="translate(66 7.4)"><circle r="5.2"/><text y="2.7">N</text></g><path class="bow" d="${NOTCH}"/>
<path class="tk" d="${diveArc(0, DIVE.maxM)}"/><path class="hb" d="${diveArc(DIVE.hiddenM, DIVE.maxM, 49.8)}"/><path class="rock" d=""/>
<path class="st1" d="${scaleTicks(1, 43.6, 47)}"/><path class="st5" d="${scaleTicks(5, 41.4, 47.6)}"/>
${DIVE.labels.map((m) => { const [x, y] = diveAt(m, 34.6); return `<text class="sl" x="${x}" y="${(y + 2.5).toFixed(2)}">${m}</text>`; }).join('')}
<path class="fl" d=""/><g class="fx" visibility="hidden"><path d="${TRI_IN}"/></g><g class="mx" visibility="hidden"><path d="M0 3.2L2.4 -1.4H-2.4Z"/></g>
<text class="w" x="66" y="42.5">SURFACE</text><text class="fm" x="66" y="51"></text>
<rect class="win" x="44" y="92.5" width="44" height="19" rx="3"/><text class="m" x="${RATE.x - 7.4}" y="107.2"><tspan class="mv">0.0</tspan></text><text class="mu" x="${RATE.x - 6.6}" y="107.2">m</text><text class="ar" x="0" y="0"></text>
<g class="rt">${[3, 2, 1].map((i) => `<rect data-up="${i}" x="${RATE.x}" y="${(RATE.y0 - i * (RATE.h + RATE.gap) + RATE.gap / 2 - 0.3).toFixed(2)}" width="${RATE.w}" height="${RATE.h}" rx=".6"/>`).join('')}<line x1="${RATE.x - 1}" y1="${RATE.y0}" x2="${RATE.x + RATE.w + 1}" y2="${RATE.y0}"/>${[1, 2, 3].map((i) => `<rect data-dn="${i}" x="${RATE.x}" y="${(RATE.y0 + (i - 1) * (RATE.h + RATE.gap) + RATE.gap / 2 + 0.3).toFixed(2)}" width="${RATE.w}" height="${RATE.h}" rx=".6"/>`).join('')}</g>
<g class="nd" transform="rotate(${DIVE.a0} 66 66)"><path class="nt" d="M64.7 66L65.4 74H66.6L67.3 66Z"/><path class="nb" d="M66 20.5L67.7 63.5L66 70L64.3 63.5Z"/></g><circle class="hub" cx="66" cy="66" r="4.2"/><circle class="hub2" cx="66" cy="66" r="1.3"/>
<g class="chev"><path d="M58.5 114.2l2.7 2.7-2.7 2.7"/><path d="M64.5 114.2l2.7 2.7-2.7 2.7"/><path d="M70.5 114.2l2.7 2.7-2.7 2.7"/></g></svg>`;
// paint the dive dial (el: the .tp-dial) from a reading (diveReading) and the speed chevrons (on: [bool × 3], dash: amber); only the
// parts that changed are written
export function paintDive(el, R, { on = [false, false, false], dash = false } = {}) {
  if (!el || !R) return false;
  const q = (s) => el.querySelector?.(s) ?? null, set = (e, a, v) => { if (typeof e?.getAttribute === 'function' && e.getAttribute(a) !== v) e.setAttribute(a, v); }, txt = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
  const ang = (m) => (DIVE.a0 + DIVE.sweep * Math.min(1, Math.max(0, m / DIVE.maxM))).toFixed(1);
  const d = R.depthM ?? R.k * DIVE.maxM;
  set(q('.fl'), 'd', d > 0.05 ? diveArc(0, Math.min(DIVE.maxM, d)) : '');
  set(q('.nd'), 'transform', `rotate(${ang(d)} 66 66)`);   // the needle sweeps the scale
  set(q('.rock'), 'd', R.floorK == null ? '' : diveArc(R.floorK * DIVE.maxM, DIVE.maxM));
  // the floor under her: a cream index outside the scale (past it the scale is dark: no water there)
  { const fx = q('.fx'); if (R.floorK == null) set(fx, 'visibility', 'hidden'); else { const [x, y] = diveAt(R.floorM, 53.4); set(fx, 'transform', `translate(${x} ${y}) rotate(${ang(R.floorM)})`); set(fx, 'visibility', 'visible'); } }
  // the dive's deepest point (a dive computer's MAX): an amber hollow index inside the scale, cleared at the surface
  { let mx = +(el.dataset?.max || 0); mx = d < DIVE.surfaceM ? 0 : Math.max(mx, d); if (el.dataset) el.dataset.max = mx.toFixed(1);
    const g = q('.mx'); if (mx < 0.5) set(g, 'visibility', 'hidden'); else { const [x, y] = diveAt(mx, 39.2); set(g, 'transform', `translate(${x} ${y}) rotate(${ang(mx)})`); set(g, 'visibility', 'visible'); } }
  // the ascent / descent bar: cells lit by the rate (+ up), the last one amber
  { const n = Math.ceil(Math.abs(R.rate ?? 0) * DIVE.rateSegs - 0.15), up = (R.rate ?? 0) > 0;
    el.querySelectorAll?.('.rt rect').forEach((c) => { const u = +(c.getAttribute('data-up') ?? 0), w = +(c.getAttribute('data-dn') ?? 0), lit = up ? u > 0 && u <= n : w > 0 && w <= n;
      c.toggleAttribute?.('data-on', lit); c.toggleAttribute?.('data-hi', lit && (u || w) === DIVE.rateSegs); }); }
  set(q('.cmp'), 'transform', `rotate(${R.north} 66 66)`);
  { const a = R.north * DEG; set(q('.nn'), 'transform', `translate(${(66 + 58.6 * Math.sin(a)).toFixed(2)} ${(66 - 58.6 * Math.cos(a)).toFixed(2)})`); }   // the N rides the bezel, upright
  txt(q('.w'), R.word); txt(q('.mv'), R.num); txt(q('.ar'), R.arrow); txt(q('.fm'), R.floorText ? R.floorText.replace(/^floor/, 'FLOOR') : '');
  el.toggleAttribute?.('data-hidden', R.word === 'HIDDEN');
  const ch = q('.chev'); if (ch?.toggleAttribute) { ch.toggleAttribute('data-dash', !!dash); ch.querySelectorAll('path').forEach((p, i) => p.toggleAttribute('data-on', !!on[i])); }
  if (el.dataset) Object.assign(el.dataset, { depth: R.num, word: R.word, floor: R.floorM == null ? '' : String(Math.round(R.floorM)), north: String(R.north) });
  return true;
}

// the DOM: the sonar, the skills row, the legend, made in the play's layer; returns { paint(frame), place(layout), count(code), el }
export function mountHud({ root, doc = globalThis.document, skills = [], storage = null, onSlot = null, onSlotUp = null, onGrow = null, keyHints = () => true, rpg = false, reduced = () => false, map = null } = {}) {
  if (!root || !doc) return null;
  if (!doc.getElementById('lk-thud-css')) { const st = doc.createElement('style'); st.id = 'lk-thud-css'; st.textContent = HUD_CSS; doc.head.appendChild(st); }
  const sonar = doc.createElement('div'); sonar.className = 'tp-sonar tp-rd tp-hud'; sonar.setAttribute('aria-hidden', 'true'); sonar.innerHTML = SONAR_SVG(HUD.sonar.coneDeg * DEG);
  const row = doc.createElement('div'); row.className = 'tp-skills tp-hud';
  const circ = 100;   // the frame's pathLength
  const slot = (sk, n) => sk
    ? `<button type="button" class="tp-slot sk" data-skill="${sk.id}" aria-label="${sk.name}, key ${slotLabel(sk.slot ?? 1)}" tabindex="-1">${tileSvg(sk.id)}<i class="lv">Lv ${sk.level}</i><i class="kn">${slotLabel(sk.slot ?? 1)}</i><b class="nm">${sk.name.toUpperCase()}</b></button>`
    : `<i class="tp-slot empty" data-slot="${n}" aria-hidden="true"><i class="kn">${n}</i></i>`;
  // the RPG: every slot is a skill, locked until a point opens it (hud.ranks); the pips in place of the level tag
  // skills v2: a passive is a round tile with an AUTO tag in the key's place (no key; a press does nothing), the first one after the
  // wider gap; a slot not yet yours (locked, or on free tries) carries a padlock and a dashed frame
  const rpgSlot = (sk) => sk.passive
    ? `<button type="button" class="tp-slot sk passive locked" data-skill="${sk.id}" data-rank="0" aria-label="${sk.name}, works on its own" tabindex="-1">${tileSvg(sk.id, true)}<i class="pp">${pipsOf(4).map(() => '<b></b>').join('')}</i><i class="tr"></i><i class="au">AUTO</i><i class="pl">${PADLOCK}</i><b class="nm">${sk.short}</b></button>`
    : `<button type="button" class="tp-slot sk${sk.id === 'dash' ? '' : ' locked'}" data-skill="${sk.id}" data-rank="${sk.id === 'dash' ? 1 : 0}" aria-label="${sk.name}, key ${slotLabel(sk.slot)}" tabindex="-1">${tileSvg(sk.id)}<i class="pp">${pipsOf(4).map(() => '<b></b>').join('')}</i><i class="tr"></i><i class="kn">${slotLabel(sk.slot)}</i><i class="pl">${PADLOCK}</i><b class="nm">${sk.short}</b></button>`;
  // a skill sits in its own slot (its `slot`, else the next free one); the rest are reserved
  const bySlot = {}; skills.forEach((sk, i) => { bySlot[sk.slot ?? i + 1] = sk; });
  const dashRow = bySlot[1] ?? { id: 'dash', name: 'Dash', slot: 1 };
  row.innerHTML = rpg ? [{ ...dashRow, short: 'DASH' }, ...RPG_SKILLS].map(rpgSlot).join('')
    : Array.from({ length: SLOT_COUNT }, (_, i) => slot(bySlot[i + 1], i + 1)).join('');
  const lines = rpg ? RPG_LEGEND : LEGEND;
  ensureLegendStyle(doc);   // Sail's legend: the edge pair, the rows, the cap
  const legend = doc.createElement('div'); legend.className = 'lk-keys lk-edgepair right six tp-keys tp-hud'; legend.setAttribute('aria-hidden', 'true');
  const cap = (k) => { const f = capFace(k); return `<span class="cap${f.length > 2 ? ' wide' : ''}">${f}</span>`; };
  legend.innerHTML = lines.map((l) => `<div class="kl" data-id="${l.id}"><span class="caps">${l.caps.map(cap).join(l.sep ? `<span class="sep">${l.sep}</span>` : '')}</span><span class="w">${l.word}</span></div>`).join('');
  // the RPG's level badge and XP bar over the skills row (xpLayout, xpBar)
  let xpEl = null;
  if (rpg) {
    xpEl = doc.createElement('div'); xpEl.className = 'tp-lv tp-hud'; xpEl.setAttribute('role', 'img'); xpEl.dataset.level = '1';
    xpEl.innerHTML = '<i class="bar"><b class="fl"></b><i class="tk"></i></i><b class="bd"><i class="lw">LV</i><i class="ln">1</i><i class="pt"></i></b><i class="nx"></i>';
    // a tap shows the numbers until the next tap (a tablet has no hover)
    xpEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.pointerType !== 'mouse') xpEl.toggleAttribute('data-open'); });
  }
  root.append(sonar, row, legend, ...(xpEl ? [xpEl] : []));
  // the RPG's grow chevron: one small button per skill, a sibling of its slot (a button may not hold a button), shown while a point can go there
  const growBtns = {};
  if (rpg) {
    [{ ...dashRow, short: 'DASH' }, ...RPG_SKILLS].forEach((sk) => {
      const g = doc.createElement('button'); g.type = 'button'; g.className = 'tp-grow tp-hud'; g.hidden = true; g.dataset.grow = sk.id;
      g.setAttribute('aria-label', `Grow ${sk.name}`); g.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13l6-7 6 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      g.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      g.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onGrow?.(sk.id); });
      growBtns[sk.id] = g; root.appendChild(g);
    });
  }
  for (const b of row.querySelectorAll('.tp-slot.sk')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture?.(e.pointerId); } catch { /* a synthetic or gone pointer: the press still counts */ } onSlot?.(b.dataset.skill); });
    // the press lifted (onSlotUp: the RPG's Breach is held on its slot and launches on the release)
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => { e.stopPropagation(); onSlotUp?.(b.dataset.skill); });
  }
  let counts = {}; try { counts = JSON.parse(storage?.getItem(HUD.storeKey) ?? '{}') ?? {}; } catch { counts = {}; }
  let lastBlips = 0, lay = null, shown = false, pingAt = null, pingRange = null, lastXp = null, gainT = null, upT = null, keyIds = '';
  const px = (v) => (v == null ? '' : `${Math.round(v)}px`);
  // the sonar over Sail's chart dial (sonarFrame): the chart's map, her mark where Sail's boat mark is, the place line and DPT in its foot
  const mapCv = sonar.querySelector('.mp'), ov = sonar.querySelector('.ov'), mk = sonar.querySelector('.mk'), placeEl = sonar.querySelector('.place'), depEl = sonar.querySelector('.dep');
  let mf = null;
  const f1 = (v) => v.toFixed(2);
  // the map at the sonar's own scale and turn (its range at the 54 px ring, her heading up, centred), as the sonar always was
  function paintMap(her, rangeM) {
    let m = null;
    const size = sonar.clientWidth;
    if (map && her && size > 0) { try { m = map(mapCv, { x: her.x, z: her.z, heading: her.psi, size, rimM: rangeM * SONAR_BOX.c / SONAR_BOX.ring, up: 'head', at: 0.5 }) || null; } catch { m = null; } }
    const ok = !!m && m.rimM > 0;
    if (sonar.hasAttribute('data-map') !== ok) sonar.toggleAttribute('data-map', ok);
    mf = ok ? sonarFrame(m, rangeM, her.psi) : null;
    ov.setAttribute('transform', mf ? `translate(${f1(mf.cx)} ${f1(mf.cy)}) rotate(${f1(mf.rot)}) scale(${mf.k.toFixed(4)}) translate(-66 -66)` : '');
    mk.setAttribute('transform', mf ? `translate(${f1(mf.cx)} ${f1(mf.cy)}) rotate(${f1(mf.rot)}) translate(-66 -66)` : '');
    if (ok) { const a = -her.psi; sonar.querySelector('.nn').setAttribute('transform', `translate(${(66 + 58.6 * Math.sin(a)).toFixed(2)} ${(66 - 58.6 * Math.cos(a)).toFixed(2)})`); }   // north on the rim, upright
    if (!ok) return;
    sonar.dataset.mapM = String(Math.round(m.rimM)); sonar.dataset.rangeM = String(Math.round(rangeM)); sonar.dataset.up = m.up;
    const pl = m.place ?? '', dp = depthText(m.depthM ?? 0);
    if (placeEl.textContent !== pl) placeEl.textContent = pl;
    if (depEl.textContent !== dp) depEl.textContent = dp;
  }
  // a tick just outside the range ring at a point of it (the sonar's frame: 55 to 62 px; over the map: 1 to 7 px out from its true radius)
  function rimTick(x, y) {
    const [px, py] = framePt(mf, x, y), cx = mf ? mf.cx : 66, cy = mf ? mf.cy : 66, dx = px - cx, dy = py - cy, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    const b = mf ? 7 : 8;
    return `x1="${(px + ux).toFixed(1)}" y1="${(py + uy).toFixed(1)}" x2="${(px + ux * b).toFixed(1)}" y2="${(py + uy * b).toFixed(1)}"`;
  }
  // a label on a small dark plate (the ping's words over the map)
  function plate(rect, text, x, y, anchor, fs) {
    const w = text.textContent.length * fs * 0.68 + 6, h = fs + 4, x0 = anchor === 'start' ? x - 3 : anchor === 'end' ? x - w + 3 : x - w / 2;
    text.setAttribute('x', f1(x)); text.setAttribute('y', f1(y)); text.style.textAnchor = anchor;
    rect.setAttribute('x', f1(x0)); rect.setAttribute('y', f1(y - fs * 0.86)); rect.setAttribute('width', f1(w)); rect.setAttribute('height', f1(h));
  }
  const api = {
    el: { sonar, row, legend, xp: xpEl },
    get counts() { return { ...counts }; },
    // a key used while she is played (one count per press): its line learns
    count(code) { const id = legendLineOf(code, lines); if (!id) return; counts[id] = Math.min(99, (counts[id] ?? 0) + 1); try { storage?.setItem(HUD.storeKey, JSON.stringify(counts)); } catch { /* memory only */ } },
    place(L, depthEl = null) {
      lay = L;
      const put = (el, p) => { el.style.left = px(p.left); el.style.right = px(p.right); el.style.top = px(p.top); el.style.bottom = px(p.bottom); if (p.size) { el.style.width = px(p.size); el.style.height = px(p.size); } };
      // the two dials stand in every activity's spots (ui/activityDials.js, the CSS above): no inline place
      for (const e of [depthEl, sonar]) if (e) for (const k of ['left', 'right', 'top', 'bottom', 'width', 'height']) e.style[k] = '';
      row.style.left = px(L.skills.left); row.style.bottom = px(L.skills.bottom); row.style.gap = px(L.skills.gap);
      row.toggleAttribute('data-tablet', !!L.tablet);
      Object.values(growBtns).forEach((g, i) => { const w = L.tablet ? 32 : 28, bx = slotBox(L.skills, i); g.style.left = `${Math.round(bx.left + (bx.size - w) / 2)}px`; g.style.bottom = `${Math.round(L.xp && xpEl ? L.xp.growBottom : L.skills.bottom + L.skills.slot + 6)}px`; });
      [...row.querySelectorAll('.tp-slot')].forEach((s, i) => { const bx = slotBox(L.skills, i); s.style.width = px(bx.size); s.style.height = px(bx.size); s.style.marginLeft = L.skills.split != null && i === L.skills.split ? px(L.skills.extra) : ''; s.style.marginTop = bx.size < L.skills.slot ? px(L.skills.slot - bx.size) : ''; });
      if (xpEl && L.xp) {
        const X = L.xp, right = X.bar.left + X.bar.width, bar = xpEl.querySelector('.bar');
        Object.assign(xpEl.style, { left: px(X.badge.left), bottom: px(X.badge.bottom), width: px(right - X.badge.left), height: px(X.badge.size) });
        xpEl.style.setProperty('--bd', px(X.badge.size));
        xpEl.toggleAttribute('data-edge', X.badge.left < 72);   // too near the frame's left edge for the numbers to run left of the badge: they start at it
        Object.assign(bar.style, { left: px(X.bar.left - X.badge.left), bottom: px(X.bar.bottom - X.badge.bottom), width: px(X.bar.width), height: px(X.bar.h) });
      }
      if (L.legend.show) legend.style.bottom = `max(var(--lk-edge-foot), ${px(L.legend.minBottom)})`;
      api.legendOn();
    },
    // each frame: t (s), skill states by id, the sonar's input (her, the boats, the corners' and the locked ids, seen(b, d)), hidden
    // ping (the RPG's Sonar, while its marks last): { rangeM, marks: [{ a }] (a: rad clockwise from her heading), at, until (s, her
    // clock), has(id) (the boat is marked) }: the dial rescales to its range and draws the marked boats (pingBlips)
    paint({ t = 0, states = {}, her = null, boats = [], targetId = null, lockId = null, seen = () => false, hidden = false, ping = null, curious = () => false } = {}) {
      for (const s of row.querySelectorAll('.tp-slot.sk')) {
        // the RPG: a locked slot keeps the empty slot's look (its glyph at 25 %); an unlocked skill with no state yet reads ready;
        // a free trial running or cooling shows its ring as an unlocked one would
        const st = states[s.dataset.skill], trial = s.classList.contains('trial'), busy = trial && !!st && st.phase !== 'ready';
        const on = !!st?.on && !s.classList.contains('locked'); if (s.hasAttribute('data-on') !== on) s.toggleAttribute('data-on', on);   // a passive at work (Nimble turning tighter than her base)
        if (s.hasAttribute('data-busy') !== busy) s.toggleAttribute('data-busy', busy);
        const look = s.classList.contains('locked') ? (busy ? slotLook(st) : trial ? TRIAL_LOOK : LOCKED_LOOK) : slotLook(st ?? (rpg ? READY : null));
        if (s.dataset.ink !== look.ink) s.dataset.ink = look.ink;
        s.querySelector('.rg').setAttribute('stroke-dasharray', `${(circ * look.ring).toFixed(1)} ${circ.toFixed(1)}`);
        s.querySelector('.gl').style.opacity = String(look.glyph);
        const cd = s.querySelector('.cd'), wd = look.wipe ? wipePath(look.wipe) : ''; if (cd && cd.getAttribute('d') !== wd) cd.setAttribute('d', wd);   // the cooldown's wipe
        const ch = s.querySelector('.ch'), hd = look.wipe ? wipeHand(look.wipe) : null; if (ch) { ch.setAttribute('x2', hd ? hd[0] : 32); ch.setAttribute('y2', hd ? hd[1] : 32); }   // and its hand
      }
      const lv = legendLevels(counts, lines);
      for (const k of legend.querySelectorAll('.kl')) k.classList.toggle('learned', lv.find((l) => l.id === k.dataset.id)?.level === 'learned');
      api.legendOn();
      sonar.toggleAttribute('data-hidden', !!hidden); const sw = sonar.querySelector('.sw'); const word = hidden ? 'HIDDEN' : ping ? `${Math.round(ping.rangeM)} M` : 'SONAR'; if (sw.textContent !== word) sw.textContent = word;
      if (t - lastBlips < 1 / HUD.sonar.hz && t >= lastBlips) return;
      lastBlips = t;
      const R = 54, g = sonar.querySelector('.bls'), pinged = !!ping && typeof ping.has === 'function';
      sonar.toggleAttribute('data-ping', pinged);
      paintMap(her, pinged ? ping.rangeM : HUD.sonar.rangeM);
      g.innerHTML = pinged ? '' : sonarBlips(her, boats, { targetId, lockId, seen }).map((b) => {
        const [x, y] = framePt(mf, 66 + b.u * R, 66 - b.v * R), r = (b.rot / DEG + (mf?.rot ?? 0)).toFixed(0), tg = b.target ? ' data-t=""' : '';
        const G = blipGlyph(b.kind), at = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r})`;
        const shape = `<path class="bl${G.hollow ? ' o' : ''}"${tg} data-shape="${G.shape}" d="${blipPath(G.shape)}" transform="${at} scale(${G.s})"/>`;
        const tick = b.seen ? `<path d="M0 7v3" stroke-width="1.2" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r})" style="stroke:rgb(var(--lk-cream) / .8)"/>` : '';
        const ring = b.lock ? `<circle class="lk" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${G.shape === 'ring' ? 11 : 7}"/>` : '';
        const q = curious(b.id) ? `<text class="pq" x="${(x + 7).toFixed(1)}" y="${(y - 5).toFixed(1)}">?</text>` : '';   // skills v2's Lure: a curious boat's "?"
        return `<g data-id="${b.id}" data-kind="${b.kind}"${q ? ' data-curious=""' : ''}>${shape}${tick}${ring}${q}</g>`;
      }).join('');
      sonar.dataset.blips = String(g.childElementCount);
      // the ping on the dial: the rings and their labels at its range, the wave once per ping, a blip per marked boat (type-coded,
      // lit as the wave reaches it, fading with the marks); a marked boat past the range a tick on the rim
      const pb = sonar.querySelector('.pbs'), rim = sonar.querySelector('.rim');
      let rimTicks = '', P = [];
      if (pinged) {
        if (pingRange !== ping.rangeM) { pingRange = ping.rangeM; sonar.querySelector('.pr .l1').textContent = String(Math.round(ping.rangeM / 2)); sonar.querySelector('.pr .l2').textContent = `${Math.round(ping.rangeM)} m`; }
        { const fd = sonar.querySelector('.pr .fd'), w = `${ping.found ?? 0} FOUND`; if (fd.textContent !== w) fd.textContent = w; }   // skills v2: how many the ping found
        { const fd = sonar.querySelector('.pr .fd'), l2 = sonar.querySelector('.pr .l2');   // over the map: N FOUND at the top inside the rim (under HIDDEN when she is hidden, never over it), the range on its ring's west edge (the half range's label is on the east), each on a plate
          if (mf) { plate(sonar.querySelector('.tp1'), fd, 66, hidden ? HUD.sonar.foundHiddenY : 25.5, 'middle', 8.6); plate(sonar.querySelector('.tp2'), l2, mf.cx - mf.k * R + 2, mf.cy + 3.5, 'start', 10); }
          else { fd.setAttribute('x', '66'); fd.setAttribute('y', '88'); fd.style.textAnchor = ''; l2.setAttribute('x', '66'); l2.setAttribute('y', '123.5'); l2.style.textAnchor = ''; } }
        let rm = false; try { rm = !!reduced(); } catch { /* */ }
        if (pingAt !== ping.at) { pingAt = ping.at; sonar.querySelector('.pwg').innerHTML = rm ? '' : '<circle class="pw" cx="66" cy="66" r="54"/><circle class="pw e" cx="66" cy="66" r="54"/>'; }
        P = pingBlips(her, boats, ping, t, { reduced: rm });
        pb.innerHTML = P.map((b) => { const [bx, by] = framePt(mf, b.x, b.y), rt = (b.rot + (mf?.rot ?? 0)).toFixed(0); return b.out
          ? `<line class="rm" data-id="${b.id}" ${rimTick(66 + (b.x - 66) * 54 / R, 66 + (b.y - 66) * 54 / R)} style="opacity:${b.on ? b.op : 0}"/>`
          : `<path class="pb${HOLLOW.has(b.shape) ? ' o' : ''}" data-id="${b.id}" data-shape="${b.shape}" data-tx="${b.tx}" data-ty="${b.ty}" d="${blipPath(b.shape)}" transform="translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${rt}) scale(${b.s})" style="opacity:${b.on ? b.op : 0}"/>${curious(b.id) ? `<text class="pq" x="${(bx + 7).toFixed(1)}" y="${(by - 5).toFixed(1)}">?</text>` : ''}`; }).join('');
        sonar.dataset.pinged = String(P.filter((b) => !b.out).length);
        sonar.dataset.lit = String(P.filter((b) => b.on).length);
        rimTicks = String(P.filter((b) => b.out).length);
      } else {
        if (pingAt != null) { pingAt = null; pingRange = null; sonar.querySelector('.pwg').innerHTML = ''; }
        if (pb.childElementCount) pb.innerHTML = '';
        sonar.dataset.pinged = '0'; sonar.dataset.lit = '0';
        // an older caller's ping (no has): a tick at each marked boat's bearing
        const marks = ping?.marks ?? [];
        rim.innerHTML = marks.map((m) => `<line class="rm" ${rimTick(66 + 54 * Math.sin(m.a), 66 - 54 * Math.cos(m.a))}/>`).join('');
        rimTicks = String(marks.length);
      }
      if (pinged && rim.childElementCount) rim.innerHTML = '';
      sonar.dataset.rim = rimTicks;
      // the key (shown on hover): one row per glyph on the dial now
      const kinds = pinged ? P.filter((b) => !b.out).map((b) => b.kind) : [...g.children].map((e) => e.dataset.kind);
      const K = sonarKey(kinds, rpg), kid = K.map((r) => r.kind).join();
      if (kid !== keyIds) { keyIds = kid; sonar.querySelector('.sk').innerHTML = K.map((r) => `<svg viewBox="-9 -9 18 18"><path class="bl${r.hollow ? ' o' : ''}" d="${blipPath(r.shape)}" transform="scale(${r.s})"/></svg><span>${r.label}</span>`).join(''); }
    },
    show(on) { shown = !!on; const els = [sonar, row, ...(xpEl ? [xpEl] : [])]; for (const e of [...els, legend]) e.toggleAttribute('data-off', !on); for (const e of els) e.hidden = !on; api.legendOn(); },
    // the legend shows while she is played, on a wide desktop, with Setup › key hints on (Sail's legend's own setting)
    legendOn() { let hints = true; try { hints = keyHints() !== false; } catch { /* */ } const on = legendVisible({ shown, layout: lay, keyHints: hints }); legend.hidden = !on; legend.classList.toggle('on', on); return on; },
    get layout() { return lay; },
    // the RPG's level badge and XP bar (rpg only), from the bounty's legend ({ level, k, xp, at, next, points }): the badge's number,
    // the fill at the share of this level, the points waiting on the badge; a gain flashes the fill amber and shows the numbers
    // (HUD.xp.gainS); a new level pulses the badge once and the fill starts again from the left
    level(v = {}) {
      if (!xpEl) return false;
      const X = xpBar(v), fl = xpEl.querySelector('.fl'), prev = lastXp; lastXp = { level: X.level, have: X.have, k: X.k };
      const up = !!prev && X.level > prev.level, gain = !!prev && (up || X.have > prev.have);
      if (up) { xpEl.setAttribute('data-reset', ''); fl.style.width = '0%'; void fl.offsetWidth; xpEl.removeAttribute('data-reset'); }
      fl.style.width = `${(X.k * 100).toFixed(1)}%`;
      xpEl.querySelector('.ln').textContent = String(X.level);
      xpEl.querySelector('.pt').textContent = X.points ? String(X.points) : '';
      xpEl.querySelector('.nx').textContent = X.text;
      xpEl.setAttribute('aria-label', X.label);
      xpEl.dataset.level = String(X.level); xpEl.dataset.k = X.k.toFixed(3); xpEl.dataset.points = String(X.points);
      if (gain) { xpEl.setAttribute('data-gain', ''); clearTimeout(gainT); gainT = setTimeout(() => xpEl.removeAttribute('data-gain'), HUD.xp.gainS * 1000); }
      if (up) { xpEl.removeAttribute('data-up'); void xpEl.offsetWidth; xpEl.setAttribute('data-up', ''); clearTimeout(upT); upT = setTimeout(() => xpEl.removeAttribute('data-up'), 1500); }
      return true;
    },
    // the RPG: each skill's rank ({ dash: 1, lure: 0 … }): the pips filled to it, a locked slot's look at 0
    // trials: the free uses left of each locked skill ({ lure: 5 … })
    ranks(ranks = {}, trials = {}) {
      if (!rpg) return false;
      for (const s of row.querySelectorAll('.tp-slot.sk')) {
        const id = s.dataset.skill, r = Math.max(0, Math.min(4, ranks[id] ?? (id === 'dash' ? 1 : 0))), n = r === 0 ? Math.max(0, trials[id] ?? 0) : 0;
        const key = `${r}:${n}`; if (s.dataset.look === key) continue;
        s.dataset.look = key; s.dataset.rank = String(r); s.dataset.trials = String(n);
        const st = slotState(r, n); s.classList.toggle('locked', st !== 'unlocked'); s.classList.toggle('trial', st === 'trial');
        s.querySelector('.tr').textContent = n > 0 ? String(n) : '';
        const on = pipsOf(r); s.querySelectorAll('.pp b').forEach((b, i) => b.classList.toggle('on', !!on[i]));
      }
      return true;
    },
    // the RPG: the slots a point can go to now carry the soft amber halo (steady: no pulse)
    halo(ids = []) {
      if (!rpg) return false;
      for (const s of row.querySelectorAll('.tp-slot.sk')) s.toggleAttribute('data-halo', ids.includes(s.dataset.skill));
      return true;
    },
    // the chevrons: shown on the slots a point can go to, hidden once the points are spent
    grow(ids = []) {
      if (!rpg) return false;
      for (const [id, g] of Object.entries(growBtns)) g.hidden = !ids.includes(id);
      return true;
    },
    // a point just spent on a slot: its glow flashes once (no bar, no pop-up)
    grew(id) {
      const s = row.querySelector(`.tp-slot[data-skill="${id}"]`); if (!s) return false;
      s.removeAttribute('data-grew'); void s.offsetWidth; s.setAttribute('data-grew', '');
      setTimeout(() => s.removeAttribute('data-grew'), 800);
      return true;
    },
  };
  return api;
}
