// The live chart (Phase 2a): one chart component, 2D canvas only (no WebGPU pipeline, nothing for the
// build gate), at three sizes: the card's map, the full-window menu map and the in-play chart. The ground is Emerald Bay as a sunlit
// chart (v2/ui/chart/ground.js: depth tones, soft relief in granite and sage, sand, the channel lighter, Fannette Island; the same by day
// and by night); the names are set into the land and the water (Jost small caps letter-spaced 0.14 em, no chips), each in navy with a
// cream outline on light ground or cream with a navy outline on deep water (the ink picked from the ground's tone under the name),
// fading in and out by three zoom classes; zoom is continuous (the wheel about the pointer, a pinch, + and −, the 1 · 2 · 3 bookmarks),
// a drag pans (and un-follows the boat; the ⌖ chip, Home or a double-tap re-centres); hover or focus lifts a name and rings its point; a
// click, a tap or Enter selects it: a small glass card with its name, one line and one action (Sail from here · Set as target · Start nearby and sail here · Anchor
// here · Start a race here), wired to the page's services. The boat, her track and the wind (one quiet arrow) are drawn over it all.
// Cost: the dynamic layer under 1.5 ms a frame while open at 1280 × 720 (stats()), nothing while hidden (no frame loop).
//
// API (Phase 2a; the Phase 2b panel, the entrance zoom-in, the in-game menu's glass and the phone layout build on it):
//   const chart = createChart({
//     el,                      the host element (sized by its owner; the chart fills it)
//     size: 'card' | 'menu' | 'play',    the zoom range, the name classes, whether the view follows the boat (chartModel.js SIZES)
//     mode: 'entrance' | 'play' | 'hub', which action a point offers (chartModel.js actionFor)
//     services,                the page's service registry (get(name)): 'birthplace' (the pins, Sail from here: pick() at the entrance,
//                              moveTo() in play), 'chartTarget' ({ set(p), anchor(p) }: Set as target, Anchor here), 'chart' (its
//                              course.lay(kind): Start a race here)
//     sources: { boat, track, wind, anchorages, aids, places, areas, channel, barges, raceMarks, racePins },   getters, each optional:
//                              boat() → { x, z, heading, sog, cog, trueWind: { angle, speed } } | null; track() → [{ x, z }];
//                              wind() → { fromRad, kn } | null (default: the boat's true wind); the rest as buildPois' src
//     actions,                 optional overrides of the default service calls: { sail(row), target(row, aim), anchor(row, aim), race(row) }
//                              → { ok, why? } or its promise
//     ground: { heightAt, ready, live },  a desktop's live bake from the terrain (live true; ready() once the full grids are in); without
//                              it, the shipped WebP (the phones; every device's first paint); heightAt also picks each name's ink
//     insets: { left, right, top, bottom },   px the owner covers (2b's panel: left 320): re-centring keeps the boat in what is left
//     touch: () => bool, reduced: () => bool,  a finger device (44 px targets, hit radius 24 px, names A and B); reduced motion (no glides)
//     hint: { seen(): bool, done(): void, sailSeen(): bool, sailDone() },   sailSeen/sailDone: the in-play line teaching Sail here, once;   the one-time line near the zoom buttons ("Scroll to zoom · drag to move"; "Pinch…" on a finger): shown on the first
//                              open while !seen(), marked done at once, fades after 4 s or on the first zoom or drag
//     view: { center: { x, z }, mpp },        the first view (default: the boat, else the whole bay)
//     ux: null | { wake, layers, cursor }, the mock (mapUx.js): the cursor's reading, the layer toggles, your
//                              wake (a createWakeStore); null (the default) leaves the chart exactly as it was
//     edgePan: () => bool,     the map moves while a mouse rests at its edge (edgePan.js; src/core/features.js chartEdgePan: a desktop
//                              with a mouse or trackpad); the west band starts at the left inset (the panel's edge); a pointer
//                              that leaves the window past an edge keeps it moving until it comes back
//   });
//   chart.on('select' | 'action' | 'hover' | 'view' | 'close' | 'mark' | 'boat', fn) → off()
//       water: a single tap on empty water with no card open (the menu closes on it); select: the row (or null when the card closes); action: { row, action, result }; hover: the row or null; view: { cx, cz, mpp,
//       following }; close: Esc with no card open (the owner closes the chart); mark: { x, z } (a double-tap on the water: Sail's mark)
//   chart.focus(id)                 glide to a point (a row id, e.g. 'bp-tessie', or a birthplace id) and open its card
//   chart.select(id | null)         open or close a point's card where it is
//   chart.setView({ center, mpp, animate, duration, smoothing })   center { x, z }; mpp metres per pixel (1.2 a cove … 6.5 the whole bay); duration s;
//                                   smoothing: the ground's image filtering while it glides ('medium': the entrance's zoom-in; 'high' again once it settles)
//   chart.setGlass(a)               the ground at opacity a (0.9: the menu over the live lake; the host blurs what is behind, mapScreen.js)
//   chart.recentre()                follow the boat again (0.4 s glide)
//   chart.show(on), chart.setMode(mode), chart.setInsets(insets), chart.resize()
//   chart.state, chart.stats(), chart.toClient(x, z), chart.marks() (the shown names' and points' boxes, client px), chart.destroy()
import { TOKENS, UI, ensureTokens } from '../../../src/ui/tokens.js';
import { GROUND, SHEETS, PALETTE, GROUND_INK, EXTENT, WIDE, FAR, groundSteps, groundSize, groundLum, inkFor, NAME_EVEN_C } from './ground.js';
import { createNameGround, createCtlKeep } from './nameRoom.js';   // a name's ground (its ink, an even spot) and the controls' room
import { GROUND_BAKE } from './groundData.js';
import { SHEET_BAKE, WIDE_BAKE, FAR_BAKE, SEAM_BAKE, PATCH_BAKE } from './sheetData.js';
import { PISTE_BAKE } from './pistesData.js';
import { sharedSailor, SAILOR_URL, sailorWanted, wantKey, drawSailorGround, soundingsIn, soundingSprite, markBoxes, SAILOR } from './sailor.js';   // Depth and Marks: contours, soundings, the 5 mph line, marks
import { PISTE, pistesWanted, decodePistes, drawPistes, resortLabels, onLand, fullGround } from './pistes.js';   // the resorts' runs and lifts, their names
import { feature } from '../../../src/core/features.js';   // lakeHalf: a phone frees the sheets the view has left
import { REFUSALS } from '../birthplaceCard.js';
import { drawTessieGlyph, tessieGlyphWidth } from './tessieGlyph.js';
import { nameSprite } from './nameSprite.js';   // each name drawn once into its sprite
import { drawHarbourGlyph, harbourRingR } from './harbourGlyph.js';   // the harbour's pin: a mooring cleat in a ring (the start tied up in a slip)
import { SIZES, BOOKMARKS, INK, HIT_PX, ACTION_WORDS, namesFor, chartView, zoomAbout, panBy, clampView, zoomRange, centreFor, classVisible,
  fadeTo, buildPois, aimOf, poiShown, hitTest, nearestStart, walkOrder, layoutLabels, ease, sheetWanted, pastExtent, boatMark, FAR_NAMES, STATE_LINE, FAR_NAME_MPP, namesNear, placeLabels, pinSpots, shortName } from './chartModel.js';
import { mountMapUx, drawWake, nearestOf, UX } from './mapUx.js';   // with ux (the mock): the cursor's reading, the layers, your wake
import { createEdgePan, createKeyPan, keyPanHandlers, edgeCursor, leaveSide, EDGE } from './edgePan.js';
import { LENSES, lensRows, sightingNotes, OVERVIEW_MPP } from './chartLenses.js';   // the activity's lens on the one chart: its pins, pills, mark and verb
import { routeLine } from '../routeLine.js';   // the route's line: each leg along the planner's bends round land and shoal   // the map moves while a mouse rests at its edge

const GROUND_URL = new URL('../../assets/chart/emerald-bay-sunlit.webp', import.meta.url).href;
// the sheets past the bay (ground.js SHEETS), drawn under the bay's ground: the lake's at once, the south's when sheetWanted says
const SHEET_URLS = Object.freeze({
  lake: new URL('../../assets/chart/lake-sunlit.webp', import.meta.url).href,
  south: new URL('../../assets/chart/south-sunlit.webp', import.meta.url).href,
  rubicon: new URL('../../assets/chart/rubicon-sunlit.webp', import.meta.url).href,
  north: new URL('../../assets/chart/north-sunlit.webp', import.meta.url).href,
  tahoecity: new URL('../../assets/chart/tahoecity-sunlit.webp', import.meta.url).href,
  incline: new URL('../../assets/chart/incline-sunlit.webp', import.meta.url).href,
});
// the far ground past the extent (src/core/features.js chartFarGround): a desktop the 160 km far ground at 48 m (ground.js FAR), a
// tablet the same at 96 m, a phone the lake grid's 128 m copy (ground.js WIDE)
const WIDE_URLS = Object.freeze({
  full: new URL('../../assets/chart/far-sunlit.webp', import.meta.url).href,
  mid: new URL('../../assets/chart/far-tablet-sunlit.webp', import.meta.url).href,
  lite: new URL('../../assets/chart/wide-phone-sunlit.webp', import.meta.url).href,
});
const PISTES_URL = new URL('../../assets/chart/pistes.json', import.meta.url).href;
// the seam bands (ground.js SEAM: the far ground fading over the sheets at the extent's west and east edges), fetched with the far ground
const SEAM_URLS = Object.freeze({
  e: new URL('../../assets/chart/far-seam-e-sunlit.webp', import.meta.url).href,
  w: new URL('../../assets/chart/far-seam-w-sunlit.webp', import.meta.url).href,
});
// each resort's sharp ground (12 m: ground.js finishPatch), fetched once the view rests near that resort at the runs' zoom
const PATCH_URLS = Object.freeze({
  heavenly: new URL('../../assets/chart/patch-heavenly-sunlit.webp', import.meta.url).href,
  homewood: new URL('../../assets/chart/patch-homewood-sunlit.webp', import.meta.url).href,
  'diamond-peak': new URL('../../assets/chart/patch-diamond-peak-sunlit.webp', import.meta.url).href,
  palisades: new URL('../../assets/chart/patch-palisades-sunlit.webp', import.meta.url).href,
  alpine: new URL('../../assets/chart/patch-alpine-sunlit.webp', import.meta.url).href,
  northstar: new URL('../../assets/chart/patch-northstar-sunlit.webp', import.meta.url).href,
});
const PATCH_MPP = 24;   // the patches drawn at this zoom or closer (twice their 12 m)   // the runs and lifts (pistes.js), fetched near a resort
const FAR_INK = 0.72;   // the far ground's names: quieter than the lake's own
const WIDE_REST_MS = 600;   // the far ground's fetch waits for the view to rest past the extent this long
const NAVY = GROUND_INK.dark, CREAM = GROUND_INK.light, SAND = Object.freeze([228, 218, 198]);   // SAND: the menu card's paper (past the chart's edge)
const WHITE = Object.freeze([255, 255, 255]), LAKE_INK = Object.freeze({ ink: WHITE, halo: NAVY });   // the lake's name: plain white, a soft navy shadow (no rim)
const WATER_WORDS = Object.freeze({ planRoute: 'Plan route', addStop: 'Add stop', makeDest: 'Make this the destination', newDest: 'New destination', removeStop: 'Remove stop', endRoute: 'End route', legStop: 'Add stop here', skipTo: 'Skip to this leg', sailHere: 'Sail here', waterTarget: 'Set as target', waypoint: 'Add waypoint', setCourse: 'Sail route', sailRoute: 'Sail route', clearRoute: 'Clear route', clearTarget: 'Clear target' });
const NOTE_INK = 0.8;   // a sighting's note: quieter than a name (0.92), a pencilled line on the chart
const HARBOUR_PX = 16;   // the harbour pin's cleat, px (its ring 9.5 px: the birthplace pin's reach and a little more, a phone's too)
export const CHART_TIMING = Object.freeze({ zoomS: 0.25, glideS: 0.4, focusS: 0.5, hz: 10, sliceMs: 4, tapPx: 6, dblMs: 320, trackMin: 20 });

const CSS = `
.lkc{position:relative;overflow:hidden;background:rgb(228 218 198);touch-action:none;user-select:none;-webkit-user-select:none;outline:none;-webkit-tap-highlight-color:transparent}
.lkc>canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* the chart's own controls and cards in the menu card's colours, by day and by night (the night's red inks are not the chart's): the
   paper (#E4DAC6) with a navy hairline and navy ink for a control, the amber fill with navy ink for what is primary or chosen */
.lkc,:root[data-lk-theme=night] .lkc{--lk-cream:28 35 64;--lk-brand-navy:228 218 198;--lk-amber:247 192 96;--lk-ink:rgb(28 35 64 / .96);--lk-ink-soft:rgb(28 35 64 / .86);
  --lk-ink-faint:rgb(28 35 64 / .82);--lk-rest:rgb(28 35 64 / .78);--lk-hair:rgb(28 35 64 / .5);--lk-glass:rgb(228 218 198 / .92);--lk-glass-dense:rgb(228 218 198 / .96);
  --lk-glass-edge:rgb(28 35 64 / .4);--lk-shade:60 48 28}
.lkc .lkc-card .go.go,.lkc .lkc-card .go.go:hover,.lkc .lkc-card .go.go:focus-visible{color:#1c2340;background:rgb(247 192 96);border-color:rgb(28 35 64 / .55)}
.lkc .lkc-card .go.go:hover{background:rgb(236 174 66)}
.lkc .lkc-card .go.go:focus-visible{outline:2px solid #1c2340;outline-offset:2px}
.lkc .lkc-card .say.say{color:#6f4800}   /* a refusal: the amber's dark brown on the paper (5.8:1) */
.lkc .lkp-boat{--lk-cream:239 230 210;--lk-brand-navy:28 35 64}   /* the boat drawn on the water keeps her cream on a navy rim */
.lkc[data-glass]{background:transparent}
.lkc:focus-visible{box-shadow:inset 0 0 0 2px rgb(var(--lk-cream) / .42)}
.lkc .lkc-card{position:absolute;z-index:2;box-sizing:border-box;width:220px;display:flex;flex-direction:column;gap:7px;padding:12px 14px 14px;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:var(--lk-line,1px) solid var(--lk-glass-edge);border-radius:14px;box-shadow:0 6px 24px rgb(var(--lk-shade) / .5)}
.lkc .lkc-card[hidden]{display:none}
.lkc .lkc-card[data-first=startNear]{width:256px}
.lkc .lkc-card .t{font:500 15px/1.2 var(--lk-font);letter-spacing:.02em}
.lkc .lkc-card .w{font:400 15px/1.3 var(--lk-ui);color:var(--lk-ink-soft)}
.lkc .lkc-card .w:empty{display:none}
.lkc .lkc-card .go{appearance:none;align-self:flex-start;min-height:32px;font:500 15px/1 var(--lk-ui);color:rgb(var(--lk-amber));background:none;
  border:1px solid rgb(var(--lk-amber) / .95);border-radius:999px;padding:0 1em;cursor:pointer;letter-spacing:.01em}
.lkc .lkc-card .go[hidden]{display:none}
.lkc .lkc-card .go:hover,.lkc .lkc-card .go:focus-visible{background:rgb(var(--lk-amber) / .14);outline:none}
.lkc .lkc-card .say{font:italic 400 15px/1.3 var(--lk-ui);color:rgb(var(--lk-amber))}
.lkc .lkc-card .say:empty{display:none}
.lkc[data-touch] .lkc-card .go{min-height:44px}
.lkc .lkc-card .more{display:flex;flex-wrap:wrap;gap:2px 14px}
.lkc .lkc-card .more:empty{display:none}
.lkc .lkc-card .more button{appearance:none;background:none;border:0;padding:0;min-height:28px;cursor:pointer;font:500 15px/1 var(--lk-ui);color:var(--lk-ink-soft);
  text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgb(var(--lk-cream) / .35)}
.lkc .lkc-card .more button:hover,.lkc .lkc-card .more button:focus-visible{color:var(--lk-ink);outline:none;text-decoration-color:rgb(var(--lk-cream) / .8)}
.lkc[data-touch] .lkc-card .more button{min-height:44px}
.lkc>canvas{cursor:crosshair}
.lkc[data-drag]>canvas{cursor:grabbing}
.lkc .lkc-ctl{position:absolute;z-index:1;right:16px;bottom:52px;display:flex;flex-direction:column;align-items:center;gap:8px}
.lkc .lkc-zb{width:32px;height:32px;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;font:400 20px/1 var(--lk-ui);
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:50%}
.lkc .lkc-zb:hover,.lkc .lkc-zb:focus-visible{border-color:rgb(var(--lk-cream) / .6);outline:none}
.lkc[data-touch] .lkc-zb{width:44px;height:44px;font-size:24px}
.lkc .lkc-hint{position:absolute;z-index:1;right:64px;bottom:40px;white-space:nowrap;pointer-events:none;font:italic 400 15px/1 var(--lk-font);letter-spacing:.03em;
  color:rgb(28 35 64);text-shadow:0 0 1px rgb(239 230 210),0 0 2px rgb(239 230 210),0 0 4px rgb(239 230 210 / .95),0 0 7px rgb(239 230 210 / .8);opacity:0;transition:opacity .6s var(--lk-ease)}
.lkc .lkc-hint[data-on]{opacity:1}
.lkc[data-touch] .lkc-hint{bottom:18px}
.lkc .lkc-rc{position:static;width:32px;height:32px;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:50%}
.lkc .lkc-rc[hidden]{display:none}
.lkc .lkc-rc svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6}
.lkc .lkc-rc:hover,.lkc .lkc-rc:focus-visible{border-color:rgb(var(--lk-cream) / .6);outline:none}
.lkc[data-touch] .lkc-rc{width:44px;height:44px}
/* the controls (the layers switch, + and −, the recentre chip) take the colour of what is under them: navy glass and cream over the water,
   the chart's sand and navy over the land and the paper past the chart's edge (tintCtl: a depth read under each, a few a second) */
.lkc .lkc-ctl>[data-under=water]{color:rgb(239 230 210);background:rgb(28 35 64 / .9);border-color:rgb(239 230 210 / .3)}
.lkc .lkc-ctl>button[data-under=water]:is(:hover,:focus-visible){border-color:rgb(239 230 210 / .75)}
.lkc .lkc-ctl>[data-under=land]{color:#1c2340;background:rgb(228 218 198 / .96);border-color:rgb(28 35 64 / .35)}
.lkc .lkc-ctl>button[data-under=land]:is(:hover,:focus-visible){border-color:rgb(28 35 64 / .75)}
.lkc .lkc-ctl>*{transition:color .25s,background-color .25s,border-color .25s}
/* the lit choice: the thumb takes the ink (cream on navy, navy on sand), its icon the ground's colour */
.lkc .lkc-ctl>.lkc-lsw[data-under=water] button[aria-checked=true]{color:#1c2340}
.lkc .lkc-ctl>.lkc-lsw[data-under=land] button[aria-checked=true]{color:rgb(239 230 210)}
`;
const RC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;width:18px;height:18px"><circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>';

import { clampT as clamp } from '../../../src/sim/core/math.js';
const rgba = (c, a) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${(+a).toFixed(3)})`;
const now = () => performance.now();
const canvas2d = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

// the default service calls behind the four actions; mode() reads where the chart is open
// two track points further apart than she can sail between samples (a point every 1.5 s, thinned to one per 20 m): a jump, not a passage
export const TRACK_JUMP_M = 250;
export const trackJump = (a, b) => Math.hypot(b.x - a.x, b.z - a.z) > TRACK_JUMP_M;

export function chartActions(services, mode = () => 'play') {
  const get = (n) => services?.get?.(n) ?? null;
  const spot = (row, aim) => (row.kind === 'water' || !aim ? { x: row.x, z: row.z } : { ...aim, name: row.name });   // a place: the water by it (its aim)
  return {
    async sail(row) {
      const s = get('birthplace');
      if (!s) return { ok: false, why: 'unknown' };
      if (mode() === 'entrance') return s.pick(row.ref) ? { ok: true, picked: row.ref } : { ok: false, why: 'unknown' };
      return (await s.moveTo(row.ref)) ?? { ok: false, why: 'unknown' };
    },
    // the entrance (no boat yet): the start nearest the spot, picked and started as Sail from here; the chart keeps the spot as its one
    // pending destination, and the map screen runs Sail here to it once she is in play (mapScreen.js takeDest)
    async startNear(row, aim) {
      const s = get('birthplace'), b = nearestStart(s?.list?.() ?? [], aim ?? row);
      if (!b) return { ok: false, why: 'unknown' };
      const r = await this.sail({ id: `bp-${b.id}`, ref: b.id, kind: 'birthplace' });
      return r?.ok ? { ...r, ok: true, picked: b.id } : (r ?? { ok: false, why: 'unknown' });
    },
    target(row, aim) { const t = get('chartTarget'); return t?.set ? (t.set({ ...aim, name: row.name }) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    anchor(row, aim) { const t = get('chartTarget'); return t?.anchor ? (t.anchor({ ...aim, name: row.name }) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    async raceHere(row) { const f = get('raceHere'); return f ? ((await f(row.ref)) ?? { ok: true }) : { ok: false, why: 'unknown' }; },   // a place race's pin: the page's raceHere(id) → R.racePlace(id)
    // Tessie's lens: "Dive in here" on a deep start (her way in from the chart, at that start); the boat's card goes back to the boat;
    async swim(row) { const t = get('tessiePlay'); return t?.fromChart ? ((await t.fromChart(row?.ref)) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    backToBoat() { const t = get('tessiePlay'); if (!t?.back) return { ok: false, why: 'unknown' }; t.back(); return { ok: true }; },
    async beTessie(row) { const t = get('tessiePlay'); return t?.fromChart ? ((await t.fromChart(row?.ref)) ?? { ok: true }) : { ok: false, why: 'unknown' }; },   // play as Tessie: the veil, the boat moved to the flagged pin's water, then you are her there
    race() { const c = get('chart')?.course; if (!c?.lay) return { ok: false, why: 'unknown' }; c.lay('windward-leeward'); return { ok: true }; },
    // the open water's card (sail.js's chartTarget: the checks and their plain refusals are its own)
    // Sail here (the chart's routing, 2026-11-25): the target and the pilot on it at once, the chart left open (sail.js chartTarget.sailHere)
    sailHere(row, aim) { const t = get('chartTarget'); const p = row.kind === 'water' ? { x: row.x, z: row.z } : { ...aim, name: row.name }; return t?.sailHere ? (t.sailHere(p) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    waterTarget(row) { const t = get('chartTarget'); return t?.setWater ? t.setWater({ x: row.x, z: row.z }) : { ok: false, why: 'unknown' }; },
    waypoint(row) { const t = get('chartTarget'); return t?.addWaypoint ? t.addWaypoint({ x: row.x, z: row.z }) : { ok: false, why: 'unknown' }; },
    setCourse() { const t = get('chartTarget'); return t?.setCourse ? t.setCourse() : { ok: false, why: 'unknown' }; },
    clearRoute() { const t = get('chartTarget'); return t?.clearRoute ? t.clearRoute() : { ok: false, why: 'unknown' }; },
    // the route, Google-Maps-like (owner, 2026-12-01)
    planRoute(row, aim) { const t = get('chartTarget'); return t?.planRoute ? t.planRoute(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    addStop(row, aim) { const t = get('chartTarget'); return t?.addStop ? t.addStop(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    makeDest(row, aim) { const t = get('chartTarget'); return t?.addWaypoint ? t.addWaypoint(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    newDest(row, aim) { const t = get('chartTarget'); return t?.newDestination ? t.newDestination(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    removeStop(row) { const t = get('chartTarget'); return t?.removeStop ? t.removeStop(row.index) : { ok: false, why: 'unknown' }; },
    endRoute() { const t = get('chartTarget'); return t?.endRoute ? t.endRoute() : { ok: false, why: 'unknown' }; },
    legStop(row) { const t = get('chartTarget'); return t?.addStop ? t.addStop({ x: row.x, z: row.z }, row.index) : { ok: false, why: 'unknown' }; },
    skipTo(row) { const t = get('chartTarget'); return t?.skipTo ? t.skipTo(row.index) : { ok: false, why: 'unknown' }; },
    sailRoute() { const t = get('chartTarget'); return t?.sailRoute ? t.sailRoute() : { ok: false, why: 'unknown' }; },
    clearTarget() { const t = get('chartTarget'); return t?.clearTarget ? t.clearTarget() : { ok: false, why: 'unknown' }; },
  };
}

// the sloop's outline about (0, 0), bow up, k px a unit (the player's mark and, at 0.7, the quiet second mark)
function sloopPath(g, k) {
  g.beginPath(); g.moveTo(0, -7.5 * k); g.bezierCurveTo(3.6 * k, -3.5 * k, 3.4 * k, 3 * k, 2.4 * k, 5.5 * k); g.lineTo(-2.4 * k, 5.5 * k); g.bezierCurveTo(-3.4 * k, 3 * k, -3.6 * k, -3.5 * k, 0, -7.5 * k); g.closePath();
}
// Tessie from above about (0, 0), head up: a head dot and three humps trailing behind it on her spine, about the sloop's length, amber
// over the same dark under-stroke (a top view that turns with her heading; no ring, no notch)
export function drawTessieTop(g, k, bg, A) {
  const spine = () => { g.beginPath(); g.moveTo(0, -6.5 * k); g.quadraticCurveTo(0.9 * k, -1 * k, 0, 7.5 * k); };
  const humps = [[-1.6, 1.9, 1.25], [2.3, 1.7, 1.1], [5.6, 1.35, 0.95]];
  spine(); g.lineCap = 'round'; g.strokeStyle = rgba(bg, 0.85); g.lineWidth = 3.4; g.stroke();
  for (const [y, w, hh] of humps) { g.beginPath(); g.ellipse(0.3 * k, y * k, w * k, hh * k * 1.25, 0, 0, Math.PI * 2); g.lineWidth = 3.2; g.stroke(); }
  g.beginPath(); g.arc(0, -6.6 * k, 1.7 * k, 0, Math.PI * 2); g.lineWidth = 3.2; g.stroke();
  spine(); g.strokeStyle = A(0.95); g.lineWidth = 1.2; g.stroke();
  for (const [y, w, hh] of humps) { g.beginPath(); g.ellipse(0.3 * k, y * k, w * k, hh * k * 1.25, 0, 0, Math.PI * 2); g.fillStyle = A(0.35); g.fill(); g.strokeStyle = A(1); g.lineWidth = 1.4; g.stroke(); }
  g.beginPath(); g.arc(0, -6.6 * k, 1.7 * k, 0, Math.PI * 2); g.fillStyle = A(1); g.fill();
}

export function createChart({ hint = null, el, size = 'play', mode = 'play', services = null, sources = {}, actions = null, ground = {}, insets = {},
  touch: touchRead = () => false, reduced = () => false, view: view0 = null, ux = null, edgePan = () => false } = {}) {
  if (!el) throw new Error('createChart: an el is needed');
  let touchReads = 0;
  const touch = () => { touchReads++; return touchRead(); };   // counted: a draw reads it once at most (stats().touchReadsMax, a work count)
  ensureTokens();
  if (!document.getElementById('lk-livechart-css')) { const st = document.createElement('style'); st.id = 'lk-livechart-css'; st.textContent = CSS; document.head.appendChild(st); }
  el.classList.add('lkc');
  el.tabIndex = 0;
  el.setAttribute('role', 'application');
  el.setAttribute('aria-label', 'Chart of Emerald Bay and South Lake: drag, W A S D or the arrow keys to pan, wheel or plus and minus to zoom, Tab walks the places, Enter opens one');
  const cv = document.createElement('canvas'); el.appendChild(cv);
  const card = document.createElement('div'); card.className = 'lkc-card'; card.hidden = true; card.setAttribute('role', 'dialog');
  card.innerHTML = '<b class="t"></b><span class="w"></span><button type="button" class="go"></button><span class="more"></span><i class="say" role="status" aria-live="polite"></i>';
  el.appendChild(card);
  const rc = document.createElement('button'); rc.type = 'button'; rc.className = 'lkc-rc'; rc.hidden = true; rc.innerHTML = RC_SVG;
  rc.title = 'Back to the boat (Home)'; rc.setAttribute('aria-label', 'Back to the boat');
  const zb = (txt, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lkc-zb'; b.textContent = txt; b.setAttribute('aria-label', label); b.title = label; return b; };
  const zin = zb('+', 'Zoom in'), zout = zb('\u2212', 'Zoom out');
  const ctl = document.createElement('div'); ctl.className = 'lkc-ctl'; ctl.append(zin, zout, rc); el.appendChild(ctl);   // + and − stacked over the recentre chip (bottom right)
  const hintEl = document.createElement('p'); hintEl.className = 'lkc-hint'; hintEl.setAttribute('role', 'status'); el.appendChild(hintEl);
  const cardT = card.querySelector('.t'), cardW = card.querySelector('.w'), cardGo = card.querySelector('.go'), cardSay = card.querySelector('.say'), cardMore = card.querySelector('.more');

  let S = SIZES[size] ?? SIZES.play, curMode = mode, ins = { left: 0, right: 0, top: 0, bottom: 0, ...insets };
  const freeIns = () => (size === 'play' ? null : ins);   // the menu's and the entrance's clamp hold the free part (past the panel) inside the extent
  const listeners = new Map();
  const emit = (type, e) => { for (const fn of [...(listeners.get(type) ?? [])]) { try { fn(e); } catch (err) { console.error(err); } } };
  const act = { ...chartActions(services, () => curMode), ...(actions ?? {}) };
  const WORDS = { ...ACTION_WORDS, ...WATER_WORDS };
  const src = (k, d) => { try { return sources[k]?.() ?? d; } catch { return d; } };
  const boat = () => boatMark(src('boat', null));   // past the paper: at its edge toward her (chartModel.js boatMark)
  // the lens (chartLenses.js): which pins, pills, mark and verb this activity's chart has; Sail's is the chart as it was
  let lens = LENSES.sail;
  // the player's mark: the played thing ({ x, z, heading, depth }) while the lens draws it (Tessie's), else the boat; the boat then a quiet second mark
  const player = () => { if (lens.glyph === 'sloop') return null; const p = src('player', null); return p && Number.isFinite(p.x) ? boatMark(p) : null; };
  const who = () => player() ?? boat();
  const secondOn = () => !!lens.second && !!player();
  const maxClass = (t = touch()) => (t && S.maxClass === 'C' ? 'B' : S.maxClass);

  // ---- the size and the view ----
  let W = 0, H = 0, dpr = 1;
  let view = { cx: 700, cz: -500, mpp: 6.5 }, following = S.follow, anim = null, dirty = true;
  const visView = () => chartView({ ...view, w: W, h: H });
  function layout() {
    const w = el.clientWidth || 1, h = el.clientHeight || 1, d = Math.min(2, globalThis.devicePixelRatio || 1);
    if (w === W && h === H && d === dpr) return false;
    W = w; H = h; dpr = d; touchAt = -Infinity; cv.width = Math.round(w * d); cv.height = Math.round(h * d); sprites.clear(); dirty = true;
    view = clampView(view, { w: W, h: H, size, insets: freeIns(), pan: PAN });
    return true;
  }
  const sprites = new Map();
  let glass = 1;   // glass: the ground's opacity (1 opaque; 0.9 over the live lake,: the host blurs what is behind)
  function setViewNow(v, { user = false } = {}) {
    view = clampView(v, { w: W, h: H, size, insets: freeIns(), pan: PAN }); dirty = true;
    if (user && following) following = false;
    emit('view', { ...view, following });
  }
  // glide to v over s seconds (reduced motion: at once)
  function glide(v, s = CHART_TIMING.zoomS, smoothing = null) {
    const to = clampView(v, { w: W, h: H, size, insets: freeIns(), pan: PAN });
    if (reduced() || s <= 0 || !W) { setViewNow(to); anim = null; return; }
    anim = { from: { ...view }, to, t0: now(), dur: s * 1000, smoothing };
    dirty = true;
  }
  function stepAnim() {
    if (!anim) return false;
    const k = ease(clamp((now() - anim.t0) / anim.dur, 0, 1)), f = anim.from, t = anim.to;
    // zoom in log space, the centre so the zoom's own fixed point stays (a plain lerp of both reads well at these spans)
    const mpp = Math.exp(Math.log(f.mpp) + (Math.log(t.mpp) - Math.log(f.mpp)) * k);
    view = clampView({ cx: f.cx + (t.cx - f.cx) * k, cz: f.cz + (t.cz - f.cz) * k, mpp }, { w: W, h: H, size, insets: freeIns(), pan: PAN });
    if (k >= 1) { anim = null; emit('view', { ...view, following }); }
    dirty = true;
    return true;
  }
  const followTarget = (mpp = view.mpp) => { const b = who(); return b ? { ...centreFor(b.x, b.z, mpp, ins), mpp } : null; };

  // ---- the ground: the shipped WebP at once; a desktop's live bake swaps in when its slices finish ----
  let img = null, live = null;
  const bakeMs = { ms: 0, slices: 0, maxSliceMs: 0 };
  let baking = false, destroyed = false;
  function loadImg() {
    if (img || typeof Image === 'undefined') return;
    const im = new Image(); im.decoding = 'async'; im.src = GROUND_URL;
    img = im; im.onload = () => { dirty = true; };
  }
  function bakeLive() {
    if (live || baking || !ground?.live || !ground.heightAt || !(ground.ready?.() ?? true)) return;
    const { w, h } = groundSize(GROUND.liveMpp), c = canvas2d(w, h), g = c.getContext('2d'), id = g.createImageData(w, h);
    const it = groundSteps({ heightAt: ground.heightAt, mpp: GROUND.liveMpp, palette: PALETTE, out: id.data, rowsPerStep: 4 });
    const t0 = now();
    baking = true;
    const run = () => {
      if (destroyed) return;
      const t = now();
      let done = false;
      while (now() - t < CHART_TIMING.sliceMs) { if (it.next().done) { done = true; break; } }
      bakeMs.slices++; bakeMs.maxSliceMs = Math.max(bakeMs.maxSliceMs, now() - t);
      if (done) { g.putImageData(id, 0, 0); live = c; bakeMs.ms = now() - t0; baking = false; dirty = true; return; }
      setTimeout(run, 0);
    };
    setTimeout(run, 0);
  }
  // the sheets: { [id]: image }, each fetched once (a lazy sheet only when wanted)
  const sheetImgs = Object.fromEntries(Object.keys(SHEETS).map((id) => [id, null]));
  function loadSheet(id) {
    if (sheetImgs[id] || typeof Image === 'undefined') return;
    const im = new Image(); im.decoding = 'async'; im.src = SHEET_URLS[id];
    sheetImgs[id] = im; im.onload = () => { dirty = true; };
  }
  const sheetOf = (id) => { const im = sheetImgs[id]; return im?.complete && im.naturalWidth ? im : null; };
  const litAt = () => { const r = rows.find((q) => q.kind === 'birthplace' && q.lit); return r ? (r.at ? { x: r.at[0], z: r.at[1] } : { x: r.x, z: r.z }) : null; };
  // the whole lake (src/core/features.js lakeHalf): a phone frees a detail sheet the view has left (its image dropped; the browser's
  // cache keeps the file for a later return); a tablet or a desktop keeps every sheet it fetched
  const oneHalf = feature('lakeHalf').tier === 'one';
  // the far ground: fetched once, when the view has rested past the extent for WIDE_REST_MS (no glide): the mount's view and the
  // entrance's zoom-in start at the whole extent, and must not fetch it in the first paint
  let wideImg = null, wideSince = -1, wideAt = null;
  const wideTier = ['lite', 'mid'].includes(feature('chartFarGround').tier) ? feature('chartFarGround').tier : 'full';
  const wideBake = wideTier === 'lite' ? WIDE_BAKE?.phone : FAR_BAKE?.[wideTier];
  const wideOf = () => (wideImg?.complete && wideImg.naturalWidth ? wideImg : null);
  // the resorts' runs and lifts: fetched once the view has rested near a resort at PISTE.loadMpp (WIDE_REST_MS, as the far ground);
  // never on a phone (about 13 kB compressed: the resorts' names alone there)
  let pistes = null, pistesAsked = false, pistesSince = -1, pistesDrawn = 0;
  const imgOf = (im) => (im?.complete && im.naturalWidth ? im : null);
  const newImg = (url) => { const im = new Image(); im.decoding = 'async'; im.src = url; im.onload = () => { dirty = true; }; return im; };
  const seamImgs = {}, patchImgs = {};
  const pistesOn = wideTier !== 'lite', pisteBoxes = Object.fromEntries((PISTE_BAKE?.resorts ?? []).map((r) => [r.id, r.box]));
  // the pan's box: on a device with the far ground the view may pan over every resort's runs (Heavenly's and Diamond Peak's Nevada
  // sides, Palisades and Alpine Meadows west of the extent) at the zooms that show them; the zoom range stays the extent's; a phone
  // keeps the extent
  // (east and west only: north and south the far ground ends with the extent's strip, so the pan keeps the extent's)
  const PAN = pistesOn ? Object.values(pisteBoxes).reduce((b, B) => ({ ...b, x0: Math.min(b.x0, B.x0 - 600), x1: Math.max(b.x1, B.x1 + 600) }), { ...EXTENT.box }) : null;
  const farNamesOn = () => wideTier !== 'lite' && !!wideOf() && view.mpp >= FAR_NAME_MPP;
  function wantSheets() {
    const v = { ...view }, lit = litAt();
    if (!wideImg && wideBake && typeof Image !== 'undefined') {
      if (anim || !pastExtent(v, W, H, freeIns())) wideSince = -1;
      else if (wideSince < 0) wideSince = now();
    }
    if (pistesOn && !pistesAsked && typeof fetch === 'function') {
      if (anim || !pistesWanted(v, W, H, PISTE_BAKE)) pistesSince = -1;
      else if (pistesSince < 0) pistesSince = now();
      else if (now() - pistesSince >= WIDE_REST_MS) {
        pistesAsked = true;
        fetch(PISTES_URL).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) { pistes = decodePistes(j); dirty = true; } }).catch(() => {});
      }
    }
    // a resort's patch: once its runs are asked for and the view rests over it at their zoom
    if (pistesAsked && !anim && v.mpp <= PISTE.loadMpp && PATCH_BAKE) {
      const hw = (W / 2) * v.mpp, hh = (H / 2) * v.mpp;
      for (const [id, P2] of Object.entries(PATCH_BAKE)) {
        if (patchImgs[id] || !PATCH_URLS[id]) continue;
        const B = P2.box;
        if (B.x1 > v.cx - hw && B.x0 < v.cx + hw && B.z1 > v.cz - hh && B.z0 < v.cz + hh) patchImgs[id] = newImg(PATCH_URLS[id]);
      }
    }
    if (!wideImg && wideSince >= 0 && now() - wideSince >= WIDE_REST_MS) {
      wideAt = { cx: view.cx, cz: view.cz, mpp: view.mpp, w: W, h: H, t: Math.round(now()) };
      wideImg = new Image(); wideImg.decoding = 'async'; wideImg.src = WIDE_URLS[wideTier]; wideImg.onload = () => { dirty = true; };
      if (wideTier !== 'lite' && SEAM_BAKE) for (const s of ['e', 'w']) seamImgs[s] = newImg(SEAM_URLS[s]);
    }
    for (const S of Object.values(SHEETS)) {
      if (sheetWanted(S, v, { w: W, h: H, lit })) loadSheet(S.id);
      else if (oneHalf && S.lazy && sheetImgs[S.id]) { sheetImgs[S.id] = null; dirty = true; }
    }
  }
  const groundOf = () => (live ? { src: live, mpp: GROUND.liveMpp, kind: 'live' } : img?.complete && img.naturalWidth ? { src: img, mpp: GROUND_BAKE.mpp, kind: 'webp' } : null);

  // ---- the inks: picked from the ground's tone under a mark (ground.js groundLum over the terrain's heights), never read back from
  // the canvas. Without a height field (a test's bare chart) every mark takes the navy ink on its cream outline, which reads anywhere
  const heightAt = typeof ground?.heightAt === 'function' ? ground.heightAt : null;
  const lumAtWorld = (x, z) => { if (!heightAt) return null; let h; try { h = heightAt(x, z); } catch { return null; } return Number.isFinite(h) ? groundLum(h) : null; };
  const INK_DARK = Object.freeze({ ink: NAVY, halo: CREAM });
  // the mean luminance over n sample points (px, py: css px of the view) → its ink pair
  let inkWhole = true;   // the last inkOver read every point (else it is not kept)
  function inkOver(pts, v) {
    let s = 0, k = 0;
    for (const [px, py] of pts) { const [x, z] = v.toWorld(px, py); const L = lumAtWorld(x, z); if (L != null) { s += L; k++; } }
    stats.inkSamples += pts.length; inkWhole = k === pts.length;
    return k ? inkFor(s / k) : INK_DARK;
  }
  // a sounding: its ink from its own depth (no lookup), drawn once into a small sprite (the numeral on its outline) and kept
  const soundSprites = new Map();
  function soundSprite(d) {
    const key = `${d}|${dpr}`;
    let s = soundSprites.get(key);
    if (s) return s;
    const k = inkFor(groundLum(-d)), font = `italic 400 11px ${UI}`, m = canvas2d(1, 1).getContext('2d'); m.font = font;
    const w = Math.ceil(m.measureText(d).width) + 6, h = 16, cv = canvas2d(Math.ceil(w * dpr), Math.ceil(h * dpr)), g = cv.getContext('2d');
    g.scale(dpr, dpr); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 2.6;
    g.strokeStyle = rgba(k.halo, INK.soundingHalo); g.strokeText(d, w / 2, h / 2); g.fillStyle = rgba(k.ink, INK.sounding); g.fillText(d, w / 2, h / 2);
    s = { cv, w, h }; soundSprites.set(key, s); if (soundSprites.size > 400) soundSprites.delete(soundSprites.keys().next().value);
    return s;
  }
  const sailSprites = new Map();
  function sailSprite(dm) {
    const key = `${dm}|${dpr}|${touchNow ? 1 : 0}`;
    let s = sailSprites.get(key);
    if (!s) { s = soundingSprite(dm, { dpr, canvas2d, touch: touchNow, alpha: INK.sounding, haloA: INK.soundingHalo }); sailSprites.set(key, s); if (sailSprites.size > 600) sailSprites.delete(sailSprites.keys().next().value); }
    return s;
  }
  // a point's ink, kept per point (its ground does not move)
  const poiInk = new Map();
  function inkForPoi(r, x, y, v) {
    const key = `${r.id}|${r.x}|${r.z}`, k0 = poiInk.get(key);
    if (k0) return k0;
    const k = inkOver([[x, y]], v);
    if (inkWhole) { if (poiInk.size > 400) poiInk.clear(); poiInk.set(key, k); }
    return k;
  }

  // ---- the points of interest and the names ----
  let rows = [];
  function refreshRows() {
    const bp = services?.get?.('birthplace');
    const list = bp ? bp.list().filter((r) => !r.locked) : [];
    rows = buildPois({ birthplaces: list, current: bp?.current ?? null, anchorages: src('anchorages', []), aids: src('aids', []), places: src('places', []),
      areas: src('areas', []), beTessie: !!src('beTessie', false), channel: src('channel', null), barges: src('barges', []), raceMarks: src('raceMarks', []), racePins: src('racePins', []), corners: curMode === 'entrance' ? [] : src('corners', []) }, { mode: curMode });   // the hunts' corners in play and the hub, not at the entrance (no lake yet)
    uxApi?.setRaces?.(rows.some((r) => r.kind === 'racePin'));   //: the Races layer is in the bar only while the page has pins (Regatta)
    if (lens !== LENSES.sail) {
      const depth = sources.depth ? (x, z) => { const k = `${Math.round(x)}|${Math.round(z)}`; let d = depthMemo.get(k); if (d === undefined) { try { d = sources.depth(x, z); } catch { d = null; } if (depthMemo.size > 400) depthMemo.clear(); depthMemo.set(k, d); } return d; } : null;
      const env = { depth, deepM: src('deepM', 10) };
      rows = lensRows(rows, lens, env, curMode)
        .map((r) => (r.kind === 'birthplace' ? { ...r, mark: '', line: depth ? `${Math.round(depth(r.at ? r.at[0] : r.x, r.at ? r.at[1] : r.z))} m of water.` : r.line } : r));
      const b = secondOn() ? boat() : null;
      if (b) rows.push({ id: 'second', kind: 'second', x: b.x, z: b.z, heading: b.heading ?? 0, name: 'The boat', line: '', zoomClass: 'A', action: lens.actions('second', curMode) ?? null });
    }
    if (uxApi) rows = rows.filter((r) => r.lit || r.kind === 'second' || uxApi.visible(r)).map((r) => (uxApi.picked?.(r) ? { ...r, picked: true } : r));   // the layers (with ux); a lit point (the chosen pin, the cue) always shows
    // Tessie's sightings: notes written on the chart, never a point (no ring, no hover, no card, no hit: a tap there is the map's);
    // her lens only, hidden while another chip shows its kind alone
    notes = lens.id === 'tessie' && (!uxApi || uxApi.notesOn?.() !== false) ? sightingNotes(src('seen', [])) : [];
  }
  let notes = [];
  const depthMemo = new Map();
  const sailHereOn = () => { const ct = services?.get?.('chartTarget'); return curMode === 'play' && lens.routes && !!ct?.sailHere && ct.mode?.() !== 'cruise'; };   // Sail here: Sail only (Cruise keeps its one mark)
  let ownBoat = true;   // the sloop glyph; setOwnBoat(false) while the Coach's boat is laid over the map (sail.js, mapBoat.js)
  // the entrance's one pending destination ({ id, x, z, name }): an anchorage's or a place's card opened before the boat exists; a start
  // picked after it carries it into play (takeDest); another such card replaces it, closing its own card drops it
  let pendingDest = null;
  const destOf = (r) => { const a = aimOf(r, null); return { id: r.id, x: a.x, z: a.z, name: r.name }; };
  let waterRow = null;   // the open water's card (a click or a tap on the water in play): Set as target, Add waypoint (owner, 2026-11-18)
  const rowById = (id) => (id === 'water' ? waterRow : rows.find((r) => r.id === id || r.ref === id) ?? null);
  // a point's name: its own label in NAMES when it has one (the area, the places), else set off its mark (a pin's)
  const LABEL_OF = { 'pl-vikingsholm': 'n-vikingsholm', 'pl-falls': 'n-falls', 'pl-fannette': 'n-fannette' };
  const POI_OF = Object.fromEntries(Object.entries(LABEL_OF).map(([k, n]) => [n, k]));   // a label id → its point (the inverse)
  function names() {
    const vv = visView(), overview = size !== 'play' && vv.mpp > OVERVIEW_MPP;
    const out = namesFor(rows.filter((r) => r.kind === 'birthplace')).map((n) => ({ ...n }));
    // the whole lake: each start named by its place (Tahoe City, Sand Harbor, Zephyr Cove; one name for a place's starts: Emerald Bay,
    // South Lake Tahoe), set off the place's pins, before every other name; the place's static name gives way to it
    if (overview) {
      const pl = placeLabels(rows, vv.mpp, (r) => (r.harbour ? Math.ceil(harbourRingR(HARBOUR_PX)) : lens.id === 'tessie' ? 10 : 8)), have = new Set(pl.map((n) => n.text));
      for (let i = out.length - 1; i >= 0; i--) if (have.has(out[i].text)) out.splice(i, 1);
      out.push(...pl);
    }
    for (const r of rows) {
      if (LABEL_OF[r.id]) continue;
      if (overview && r.kind === 'birthplace') continue;
      // a pin's name: class A at the entrance (the pins are what the first view is for: every birthplace, so the far zoom keeps them), the
      // lit one first; in play and the hub class B but the lit one
      // its name off its own mark: 5 px past it to the side, a line's half height and the layout's pad past it above and below (her dive
      // spot's ring and the harbour's are wider)
      if (r.kind === 'birthplace') { const k = lens.id === 'tessie' || r.harbour ? 10 : 8, o = k + 5 + (lens.id === 'tessie' ? 1 : 0), oy = k + 17;
        // closer in, its own name with its activity's logo after it: Tessie's on her water (Off Fannette), else the sloop's; her
        // lens's pins carry her logo in their ring
        out.push({ id: `n-${r.id}`, text: r.name, mark: lens.id === 'tessie' ? '' : r.mark ? 'Tessie' : 'Sail', x: r.x, z: r.z, cls: r.lit || curMode === 'entrance' || lens.id === 'tessie' ? 'A' : 'B', pri: r.lit ? -2 : curMode === 'entrance' ? -1.5 : 0, kind: 'water', must: true, short: shortName(r.name), dx: o, dy: 0, align: 'left', poi: r.id, altPx: pinSpots(o, oy) }); }   // a pin's name: right, else its other sides and further out; it moves a lesser name off before it shortens
      else if (r.kind === 'anchorage') out.push({ id: `n-${r.id}`, text: r.name, x: r.x, z: r.z, cls: r.picked ? 'A' : 'B', kind: 'water', dx: 11, dy: 0, align: 'left', poi: r.id });
      else if (r.kind === 'racePin') out.push({ id: `n-${r.id}`, text: r.name, x: r.x, z: r.z, cls: 'A', kind: 'water', dx: 14, dy: 0, align: 'left', poi: r.id, altPx: [[0, 20, 'center'], [0, -20, 'center'], [-14, 0, 'right']] });
      else if (r.kind === 'place') out.push({ id: `n-${r.id}`, text: r.name, x: r.x, z: r.z, cls: r.zoomClass, kind: 'land', dx: 9, dy: 0, align: 'left', poi: r.id });
    }
    // the far ground's names (a desktop's or a tablet's far ground, drawn; the whole-lake zooms only) and the resorts' (the overview
    // and closer): each only while its spot lies in the view or within NEAR_PX of it; one name a place (the chart's own "Diamond Peak"
    // stands where it shows)
    if (farNamesOn()) for (const n of namesNear(FAR_NAMES, vv, W, H)) out.push({ ...n });
    const rn = namesNear(resortLabels(PISTE_BAKE, vv.mpp, { box: wideOf() && wideBake?.box ? fullGround(wideBake.box, wideTier === 'lite' ? WIDE.fadeM : FAR.fadeM) : EXTENT.box, fs: fontSize({ cls: 'A' }) }), vv, W, H);   // a tick on each spot
    if (rn.length) { const have = new Set(out.filter((n) => classVisible(n.cls, vv.mpp)).map((n) => String(n.text).toLowerCase())); for (const n of rn) if (!have.has(n.text.toLowerCase())) out.push(n); }
    // a sighting's note: set off up and to the right of its spot (else the other corners), a dashed hairline back to the spot
    for (const t of notes) out.push({ id: `n-${t.id}`, text: t.text, x: t.x, z: t.z, cls: 'A', pri: -1, kind: 'water', note: true, dx: 20, dy: -18, align: 'left', altPx: [[20, 18, 'left'], [-20, -18, 'right'], [-20, 18, 'right']] });
    return out;
  }
  const alphas = new Map();   // name id → its alpha now (the 0.2 s fades)
  const poiAlpha = new Map();   // point id → its alpha now (the same fades); the first draw starts each at its target
  let poiFading = false, firstPoiDraw = true;
  let hover = null, focusId = null, selId = null;
  const hot = (id) => id && (id === hover || id === focusId || id === selId);

  // ---- drawing ----
  const stats = { draws: 0, groundDraws: 0, groundMs: [], sailorMs: [], numMs: [], sailorWork: null, soundStamps: 0, soundStampsMax: 0, ms: [], max: 0, touchMax: 0, touchSum: 0, smoothing: null, inkSamples: 0 };   // inkSamples: the height reads the inks took (a work count)   // smoothing: the last ground raster's image filtering
  const { inkForBox, evenSpot } = createNameGround(lumAtWorld, stats);   // a name's ink, and how well one ink reads at a spot
  const drawn = { notes: [], pois: [], labels: [], ground: 'none', wide: false, stateLine: false, sheets: [], navLine: [], routeLine: [], lay: [], nById: new Map() };
  const P = [0, 0];
  // touch() is a live feature read (features.js publishes every policy on each call: 0.1 ms or more under load; about 80 reads a draw
  // pushed the draw past 1.5 ms). The draw reads it at most twice a second (and at once after show or a resize: touchAt = -Infinity);
  // the names' sizes, sprite keys, classes and the boat use that one answer
  let touchNow = false, touchAt = -Infinity;
  const ctlKeep = createCtlKeep(ctl, () => `${W}|${H}|${touchNow ? 1 : 0}|${el.dataset && 'touch' in el.dataset ? 1 : 0}`);   // no name under the controls
  function fontSize(n) {
    const t = touchNow;
    if (n.lake) return t ? 20 : 22;   // the lake's own name: the one large water name
    if (n.id === 'n-bay') return t ? 13 : 12;
    return n.cls === 'A' ? (t ? 13 : 12) : n.cls === 'B' ? (t ? 12 : 11) : (t ? 12 : 10.5);   // a real chart's land names: small, the map is the picture
  }
  function spriteOf(n, ink, halo = CREAM, strong = false) {
    const key = `${n.id}|${n.text}|${n.mark ?? ''}|${n.peak ?? ''}|${dpr}|${ink.join(',')}|${halo.join(',')}|${touchNow ? 1 : 0}|${strong ? 1 : 0}`;
    let s = sprites.get(key);
    if (!s) { s = nameSprite(n.text, { fs: fontSize(n), mark: n.mark ?? '', italic: !!n.note, ink, dpr, halo, plain: !!n.note, peak: n.peak ?? '', lake: !!n.lake, strong }); sprites.set(key, s); if (sprites.size > 200) sprites.delete(sprites.keys().next().value); }
    return s;
  }
  function drawGround(g, v, w = W, h = H) {   // w × h css px: the kept layer's size (the view plus its margin)
    if (glass < 1) g.clearRect(0, 0, w, h);
    g.fillStyle = rgba(SAND, glass); g.fillRect(0, 0, w, h);   // past the chart's edge: the menu card's paper
    let kind = 'none';
    const sheets = [];
    // one raster over its box at mpp m a pixel: the visible part only (a cove's zoom draws a small crop, scaled)
    const raster = (src, B, mpp) => {
      const k = mpp / v.mpp;
      const [wx0, wz0] = v.toWorld(0, 0), [wx1, wz1] = v.toWorld(w, h);
      const sx0 = clamp((wx0 - B.x0) / mpp - 1, 0, src.width), sy0 = clamp((wz0 - B.z0) / mpp - 1, 0, src.height);
      const sx1 = clamp((wx1 - B.x0) / mpp + 1, 0, src.width), sy1 = clamp((wz1 - B.z0) / mpp + 1, 0, src.height);
      if (sx1 - sx0 < 1 || sy1 - sy0 < 1) return false;
      v.toPx(B.x0 + sx0 * mpp, B.z0 + sy0 * mpp, P);
      g.globalAlpha = glass;
      // a zoomed-in crop is filtered 'high' (a scaled-up raster stays smooth), except during a glide that asks for less: the
      // entrance's zoom-in redrew 'high' every frame of its 0.9 s (+9.5 ms a frame at 3024 x 1720, 16-19 slow frames as the
      // card opened); it glides at 'medium' and the frame it settles on is drawn 'high' (stepAnim clears anim first)
      const q = k > 1.5 ? (anim?.smoothing ?? 'high') : 'medium';
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = q; stats.smoothing = q;
      g.drawImage(src, sx0, sy0, sx1 - sx0, sy1 - sy0, P[0], P[1], (sx1 - sx0) * k, (sy1 - sy0) * k);
      g.globalAlpha = 1;
      return true;
    };
    // past the extent: the far ground, muted and faded into the paper (baked so), under everything and outside the extent's clip
    const wi = wideOf();
    drawn.wide = !!(wi && raster(wi, wideBake.box, wideBake.mpp));
    const farLine = drawn.wide && wideTier !== 'lite' && v.mpp >= FAR_NAME_MPP;
    // every other raster (the bay's ground, the sheets) is cropped to the extent's rectangle
    g.save(); g.beginPath();
    { const E = EXTENT.box; v.toPx(E.x0, E.z0, P); const ex = P[0], ez = P[1]; v.toPx(E.x1, E.z1, P); g.rect(ex, ez, P[0] - ex, P[1] - ez); }
    g.clip();
    // the sheets past the bay first (the lake's overview, then the south's detail), the bay's own ground over them
    for (const S of Object.values(SHEETS)) { const im = sheetOf(S.id); if (im && raster(im, S.box, S.mpp)) sheets.push(S.id); }
    const gd = groundOf();
    if (gd) { kind = gd.kind; raster(gd.src, GROUND.box, gd.mpp); }
    // the seam: the far ground fading in over the sheets' last SEAM.m at the extent's west and east edges (no step at any zoom)
    let seams = 0;
    if (drawn.wide) for (const s of ['e', 'w']) { const im = imgOf(seamImgs[s]), b = SEAM_BAKE?.[s]; if (im && b && raster(im, b.box, b.mpp)) seams++; }
    g.restore();
    drawn.seams = seams;
    // the resorts' sharp ground over everything below (its edges and Tahoe's water clear), close enough to show it
    let patches = 0;
    if (v.mpp <= PATCH_MPP) for (const [id, b] of Object.entries(PATCH_BAKE ?? {})) { const im = imgOf(patchImgs[id]); if (im && raster(im, b.box, b.mpp)) patches++; }
    drawn.patches = patches;
    drawn.sheets = sheets;
    // the sailor layers: contours, the 5 mph line, moorings, rocks and marks, over the ground and under the runs, names and pins
    { const sw = sailorWant(v.mpp), t = now(); drawn.sailor = sw ? drawSailorGround(g, v, w, h, sailorStore.data, sw, { glass, touch: touchNow }) : null; if (sw) { stats.sailorMs.push(now() - t); if (stats.sailorMs.length > 60) stats.sailorMs.shift(); stats.sailorWork = drawn.sailor; } }
    // the resorts' runs and lifts (close enough to read), under the state line, the names and the pins
    pistesDrawn = pistes && v.mpp <= PISTE.runMpp ? drawPistes(g, v, pistes, { w, h, glass, boxes: pisteBoxes }) : 0;
    // the California-Nevada line over the whole overview: a fine dashed navy line, quiet (under the names and the pins)
    if (farLine) {
      g.save(); g.beginPath();
      STATE_LINE.forEach(([x, z], i) => { v.toPx(x, z, P); if (i) g.lineTo(P[0], P[1]); else g.moveTo(P[0], P[1]); });
      g.setLineDash([5, 4]); g.lineWidth = 1; g.strokeStyle = rgba(NAVY, 0.42 * glass); g.stroke(); g.restore();
    }
    drawn.stateLine = farLine;
    if (kind === 'none' && sheets.length) kind = 'sheet';
    drawn.ground = kind;
    if (kind === 'none') { g.font = `400 15px ${UI}`; g.textAlign = 'center'; g.fillStyle = rgba(NAVY, 0.8); g.fillText('charting…', w / 2, h / 2); }
  }
  // the ground layer, kept: the rasters are drawn into a layer GROUND_MARGIN css px wider than the view on every side and
  // copied 1:1 (at whole device pixels), so a follow or a drag inside the margin moves the copy and draws no raster. They are
  // drawn again only when the zoom, the size, the glass, the loaded images or the glide's filtering change, or the view leaves the
  // margin. The 'high' filtered crop of a zoomed-in sheet cost the GPU about 55 ms a
  // redraw at 3456 x 2000: the menu and the first card, redrawn for her mark, ran at 13-15 fps and clicks waited on it
  // the sailor layers (sailor.js): the Depth and Marks rows of the layer switch (mapUx.js); a bare chart (no ux) draws none. The file
  // is fetched once, after the first paint
  const sailorStore = sharedSailor(SAILOR_URL);
  sailorStore.watch(() => { dirty = true; });
  const sailorLayers = () => uxApi?.sailor ?? null;
  let swMemo = { mpp: -1, touch: null, depth: null, marks: null, out: null };   // the table's answer kept while its inputs stand (a draw asks several times)
  const sailorWant = (mpp = view.mpp) => {
    const L = sailorLayers();
    if (!L || !sailorStore.data) return null;
    if (swMemo.mpp !== mpp || swMemo.touch !== touchNow || swMemo.depth !== L.depth || swMemo.marks !== L.marks) { const out = sailorWanted(mpp, L, touchNow); out.key = wantKey(out); swMemo = { mpp, touch: touchNow, depth: L.depth, marks: L.marks, out }; }
    return swMemo.out;
  };
  const GROUND_MARGIN = 96;
  let groundLayer = null, groundView = null, groundKey = '';
  const LT = [0, 0];
  function paintGround(g, v) {
    const ready = Object.values(SHEETS).map((S) => (sheetOf(S.id) ? 1 : 0)).join('') + (wideOf() ? 'w' : '') + (pistes ? 'p' : '') + Object.values(seamImgs).filter(imgOf).length + Object.keys(patchImgs).filter((k) => imgOf(patchImgs[k])).join('') + (groundOf()?.kind ?? '-');
    const sw = sailorWant(v.mpp), key = `${v.mpp}|${W}|${H}|${dpr}|${glass}|${anim?.smoothing ?? ''}|${ready}|${sw ? `${sw.key}${sailorStore.version}` : ''}`;
    const m = GROUND_MARGIN, lw = Math.round((W + 2 * m) * dpr), lh = Math.round((H + 2 * m) * dpr);
    let ox = 0, oy = 0;
    if (groundView) { v.toPx(...groundView.toWorld(0, 0, LT), LT); ox = Math.round(LT[0] * dpr); oy = Math.round(LT[1] * dpr); }
    const covers = groundView && ox <= 0 && oy <= 0 && ox + lw >= cv.width && oy + lh >= cv.height;
    if (!groundLayer || !covers || key !== groundKey) {
      if (!groundLayer) groundLayer = canvas2d(lw, lh);
      else if (groundLayer.width !== lw || groundLayer.height !== lh) { groundLayer.width = lw; groundLayer.height = lh; }
      groundView = chartView({ cx: v.cx, cz: v.cz, mpp: v.mpp, w: lw / dpr, h: lh / dpr });
      const lg = groundLayer.getContext('2d');
      lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lw, lh); lg.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gt = now();
      drawGround(lg, groundView, lw / dpr, lh / dpr);
      groundKey = key; stats.groundDraws++; stats.groundMs.push(now() - gt); if (stats.groundMs.length > 60) stats.groundMs.shift();
      v.toPx(...groundView.toWorld(0, 0, LT), LT); ox = Math.round(LT[0] * dpr); oy = Math.round(LT[1] * dpr);
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(groundLayer, ox, oy); g.restore();
  }
  // K: the ground's ink pair under the point (the anchorage symbol, a place's square, an area's ring: drawn in it on its casing)
  function drawPoi(g, r, x, y, I, A, bg, lifted, K = INK_DARK) {
    const cased = (a, lw) => { g.save(); g.strokeStyle = rgba(K.halo, 0.75 * a); g.lineWidth = lw + 2; g.stroke(); g.restore(); g.strokeStyle = rgba(K.ink, a); g.lineWidth = lw; g.stroke(); };
    g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    switch (r.kind) {
      case 'birthplace': {   // a small compass-point mark; the chosen one brass with a filled heart
        const c = r.lit ? A : I;
        if (r.harbour) { drawHarbourGlyph(g, x, y, HARBOUR_PX, c(0.95), rgba(bg, 0.55)); break; }   // the harbour (a berth start): the cleat in its ring
        if (lens.id === 'tessie') {   // her dive spot: her small logo in a ring (the chosen one amber)
          g.beginPath(); g.arc(x, y, 9.5, 0, Math.PI * 2); g.fillStyle = rgba(bg, 0.62); g.fill(); g.lineWidth = 1.3; g.strokeStyle = c(0.95); g.stroke();
          drawTessieGlyph(g, x - tessieGlyphWidth(7.5) / 2, y + 3.9, 7.5, c(0.98), 1.2);
          break;
        }
        g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fillStyle = rgba(bg, 0.55); g.fill();
        g.lineWidth = 1.3; g.strokeStyle = c(0.95); g.beginPath(); g.arc(x, y, 4.6, 0, Math.PI * 2); g.stroke();
        g.beginPath(); for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(x + dx * 4.6, y + dy * 4.6); g.lineTo(x + dx * 8, y + dy * 8); } g.lineWidth = 1; g.stroke();
        g.beginPath(); g.arc(x, y, r.lit ? 2.4 : 1.6, 0, Math.PI * 2); g.fillStyle = c(0.95); g.fill();
        break;
      }
      case 'anchorage': {   // a chart's anchorage symbol, in the ink; lit (the anchorage cue): a size up with a fine amber ring
        // a size up at the overview, where the glyph is the only mark; a little smaller close in; at the entrance quieter than the starts
        // (smaller, dimmer: the start is the task there), full strength in play
        const mpp = visView().mpp, quiet = curMode === 'entrance' && !r.lit;
        const s = (r.lit ? 6.8 : mpp > 6 ? 6.6 : mpp < 2.5 ? 4.6 : 5.2) * (quiet ? 0.78 : 1);
        if (r.lit) { g.beginPath(); g.arc(x, y, s * 1.25 + 2.5, 0, Math.PI * 2); g.lineWidth = 1.2; g.strokeStyle = A(0.9); g.stroke(); }
        g.beginPath();
        g.arc(x, y - s * 0.74, s * 0.2, 0, Math.PI * 2); g.moveTo(x, y - s * 0.54); g.lineTo(x, y + s * 0.74);
        g.moveTo(x - s * 0.42, y - s * 0.3); g.lineTo(x + s * 0.42, y - s * 0.3);
        g.moveTo(x - s * 0.68, y + s * 0.18); g.quadraticCurveTo(x - s * 0.52, y + s * 0.84, x, y + s * 0.74); g.quadraticCurveTo(x + s * 0.52, y + s * 0.84, x + s * 0.68, y + s * 0.18);
        cased(quiet ? 0.6 : 0.95, s > 6 ? 1.3 : 1.1);
        break;
      }
      case 'buoy': {   // the lateral buoys in port red and starboard green, the no-wake buoy cream: a small leaning body on a ring
        const col = r.colour === 'red' ? TOKENS.port : r.colour === 'green' ? TOKENS.stbd : TOKENS.cream;
        g.beginPath(); g.moveTo(x + 0.6, y); g.lineTo(x + 3.6, y - 6.5); g.lineTo(x + 5.2, y - 5.8); g.lineTo(x + 2.4, y + 0.4); g.closePath();
        g.fillStyle = rgba(col, 0.9); g.fill();
        g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fillStyle = rgba(bg, 0.9); g.fill(); g.strokeStyle = I(0.8); g.lineWidth = 0.8; g.stroke();
        break;
      }
      case 'racePin': {   // a numbered brass ring on the navy, the number in the ring; lifted: a cream fill
        g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fillStyle = rgba(bg, lifted ? 0.95 : 0.82); g.fill();
        g.strokeStyle = rgba([201, 162, 75], 0.96); g.lineWidth = 1.6; g.stroke();
        g.font = `500 12px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = rgba([201, 162, 75], 1); g.fillText(String(r.no ?? ''), x, y + 0.5); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        break;
      }
      case 'corner': {   // a hunt's corner: a small brass diamond, open until found, filled once found
        const s = 4.6, br = [201, 162, 75];
        g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath();
        g.fillStyle = r.found ? rgba(br, 0.95) : rgba(bg, 0.6); g.fill(); g.strokeStyle = rgba(br, r.found ? 1 : 0.9); g.lineWidth = 1.2; g.stroke();
        break;
      }
      case 'second': {   // the boat while you are Tessie: the sloop's outline at 0.7 size, quiet ink, no vector
        g.save(); g.translate(x, y); g.rotate(r.heading ?? 0);
        sloopPath(g, (touchNow ? 1.5 : 1.3) * 0.7);
        g.strokeStyle = rgba(bg, 0.5); g.lineWidth = 3; g.stroke(); g.strokeStyle = I(0.55); g.lineWidth = 1.3; g.stroke();
        g.restore();
        break;
      }
      case 'raceMark': { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fillStyle = rgba([255, 106, 26], 0.95); g.fill(); g.strokeStyle = rgba(bg, 0.9); g.lineWidth = 1; g.stroke(); break; }
      case 'area': if (!lifted) return; g.beginPath(); g.arc(x, y, Math.max(10, r.r / visView().mpp), 0, Math.PI * 2); g.setLineDash([3, 4]); cased(0.6, 1); g.setLineDash([]); return;
      case 'channel': if (!lifted) return; break;
      default: { g.beginPath(); g.rect(x - 1.6, y - 1.6, 3.2, 3.2); cased(0.85, 1); }
    }
    if (lifted) { g.beginPath(); g.arc(x, y, r.kind === 'birthplace' ? (r.harbour ? harbourRingR(HARBOUR_PX) + 2.5 : lens.id === 'tessie' ? 13 : 11.5) : r.kind === 'racePin' ? 13 : 9.5, 0, Math.PI * 2); g.strokeStyle = rgba(TOKENS.amber, 0.95); g.lineWidth = 1.1; g.stroke(); }
  }
  // the scale bar's length in nautical miles (the nearest of ¼, ½, 1 … to 110 px) and its place, with north beside it, bottom-right
  function scaleGeo(mpp) {
    const nmM = 1852, opts = [0.1, 0.25, 0.5, 1], target = 110 * mpp, nm = opts.reduce((a, o) => (Math.abs(o * nmM - target) < Math.abs(a * nmM - target) ? o : a), opts[0]);
    const bar = (nm * nmM) / mpp, x1 = W - ins.right - 18, x0 = x1 - bar, y = H - ins.bottom - 20;
    return { nm, x0, x1, y, nx: x0 - 70 };
  }
  // the soundings to set: the bay's, then each loaded detail sheet's (the numerals as strings), rebuilt only when a sheet comes in
  let sndKey = null, sndList = [];
  function soundingList() {
    const lazy = Object.values(SHEETS).filter((S) => S.lazy && sheetOf(S.id)), key = lazy.map((S) => S.id).join(',');
    if (key !== sndKey) { sndKey = key; sndList = [...GROUND_BAKE.soundings, ...lazy.flatMap((S) => SHEET_BAKE[S.id]?.soundings ?? [])].map(([x, z, d]) => [x, z, String(d)]); }
    return sndList;
  }
  // a note's hairline: a fine dashed line from its spot (a small cross, not a ring) to the note's near edge, in the note's ink on its outline
  function drawNoteLeader(g, v, n, L, k, a) {
    v.toPx(n.x, n.z, P);
    const sx = P[0], sy = P[1], al = L.align ?? n.align, ex = al === 'right' ? L.x + 2 : L.x - 2, ey = L.y + (L.y < sy ? L.h * 0.3 : -L.h * 0.3);
    const path = () => { g.beginPath(); g.moveTo(sx - 2.6, sy - 2.6); g.lineTo(sx + 2.6, sy + 2.6); g.moveTo(sx + 2.6, sy - 2.6); g.lineTo(sx - 2.6, sy + 2.6); };
    g.save(); g.globalAlpha = a * NOTE_INK; g.lineCap = 'round';
    g.setLineDash([2, 3]); g.beginPath(); g.moveTo(sx + (ex > sx ? 4 : -4), sy + (ey > sy ? 4 : -4)); g.lineTo(ex, ey);
    g.strokeStyle = rgba(k.halo, 0.55); g.lineWidth = 2.6; g.stroke(); g.strokeStyle = rgba(k.ink, 0.9); g.lineWidth = 1; g.stroke();
    g.setLineDash([]); path(); g.strokeStyle = rgba(k.halo, 0.6); g.lineWidth = 3; g.stroke(); path(); g.strokeStyle = rgba(k.ink, 0.95); g.lineWidth = 1.2; g.stroke();
    g.restore();
  }
  let lastT = now();
  function draw(dt, t0 = now()) {
    const v = visView(), g = cv.getContext('2d'), reads0 = touchReads;
    if (t0 - touchAt >= 500) { touchNow = !!touch(); touchAt = t0; }
    // the inks: the cream on a navy disc or edge (the pins, the route, the track: drawn the same on any ground); the names, the soundings,
    // the wind and the scale in the ink their ground picks (inkFor*), each on an outline of the other; the amber for a lit state
    const ink = CREAM, amber = TOKENS.amber, bg = NAVY;
    const I = (a) => rgba(ink, Math.min(1, a)), A = (a) => rgba(amber, a);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintGround(g, v);
    if (stats.draws >= 1 && sailorLayers()) sailorStore.ask();
    const mpp = v.mpp, mc = maxClass(touchNow), inView = (x, z, pad = 40) => { v.toPx(x, z, P); return P[0] > -pad && P[0] < W + pad && P[1] > -pad && P[1] < H + pad; };

    // your wake (with ux): every water sailed on this device, a faint broad band under today's track
    if (uxApi?.wakeOn()) drawWake(g, v, uxApi.wake.voyages, { rgba, ink, deep: bg, mpp });
    // her track: a thin cream line on a navy edge, fading over the last CHART_TIMING.trackMin minutes of points (oldest faintest)
    const tr = src('track', []);
    if (tr.length > 1) {
      const n = tr.length, keep = Math.min(n, Math.round(CHART_TIMING.trackMin * 60 / 1.5)), parts = 4;
      g.lineWidth = 1.2; g.setLineDash([]);
      for (let p = 0; p < parts; p++) {
        const a0 = n - keep + Math.floor((keep * p) / parts), a1 = n - keep + Math.floor((keep * (p + 1)) / parts);
        if (a1 - a0 < 1) continue;
        g.beginPath(); v.toPx(tr[Math.max(0, a0 - 1)].x, tr[Math.max(0, a0 - 1)].z, P); g.moveTo(P[0], P[1]);
        for (let i = a0; i < a1; i++) {   // a jump (a new start, a move by the storm) breaks the line: no stroke across water she never sailed
          const q = tr[Math.max(0, i - 1)]; v.toPx(tr[i].x, tr[i].z, P);
          if (trackJump(q, tr[i])) g.moveTo(P[0], P[1]); else g.lineTo(P[0], P[1]);
        }
        const ta = 0.18 + 0.5 * ((p + 1) / parts);
        g.strokeStyle = rgba(bg, 0.5 * ta); g.lineWidth = 3.2; g.stroke(); g.strokeStyle = I(ta + 0.15); g.lineWidth = 1.2; g.stroke();
      }
    }
    // the passage plan's route (dashed ink: from the boat, through each waypoint, numbered) and Sail's mark (a brass ring: the beacon)
    const rt = src('route', null), bNow = boat();
    drawn.routeLine = [];
    if (rt?.pts?.length) {
      const pts = rt.pts, from = rt.active ? Math.max(0, rt.leg ?? 0) : 0, line = routeLine(bNow, rt, src('navLine', null));   // each leg round land (the planner's bends)
      drawn.routeLine = line;
      g.save(); g.beginPath();
      line.forEach((q, i) => { v.toPx(q[0], q[1], P); if (i) g.lineTo(P[0], P[1]); else g.moveTo(P[0], P[1]); });
      g.lineWidth = 3.6; g.strokeStyle = rgba(bg, 0.6); g.stroke();   // the navy edge under the dash
      g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = I(0.92); g.stroke(); g.restore();
      g.font = `500 11px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      pts.forEach((w, i) => {
        v.toPx(w.x, w.z, P);
        g.beginPath(); g.arc(P[0], P[1], 7, 0, Math.PI * 2); g.fillStyle = rgba(bg, i < from ? 0.5 : 0.85); g.fill(); g.lineWidth = 1.2; g.strokeStyle = I(i < from ? 0.4 : 0.9); g.stroke();
        g.fillStyle = I(i < from ? 0.5 : 0.95); g.fillText(String(i + 1), P[0], P[1] + 0.5);
      });
    }
    // the pilot's line to the target while NAV sails her there: the route's own dashed ink, from the boat through the planner's bends round land
    const navPts = src('navLine', null);
    drawn.navLine = navPts && navPts.length > 1 ? navPts.map((q) => [q[0], q[1]]) : [];
    if (drawn.navLine.length) {
      g.save(); g.beginPath();
      navPts.forEach((q, i) => { v.toPx(q[0], q[1], P); if (i) g.lineTo(P[0], P[1]); else g.moveTo(P[0], P[1]); });
      g.lineWidth = 3.6; g.strokeStyle = rgba(bg, 0.6); g.stroke();
      g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = I(0.92); g.stroke(); g.restore();
    }
    const mk = src('mark', null);
    if (mk && Number.isFinite(mk.x)) {
      v.toPx(mk.x, mk.z, P);
      g.beginPath(); g.arc(P[0], P[1], 8, 0, Math.PI * 2); g.fillStyle = rgba(bg, 0.55); g.fill(); g.lineWidth = 1.4; g.strokeStyle = A(0.95); g.stroke();
      g.beginPath(); g.arc(P[0], P[1], 2.6, 0, Math.PI * 2); g.fillStyle = A(0.95); g.fill();
      g.beginPath(); g.arc(P[0], P[1], 12.5, 0, Math.PI * 2); g.lineWidth = 1; g.strokeStyle = A(0.4); g.stroke();
    }
    // the points
    // a point fades in and out with its zoom class as the names do (0.2 s): the anchorages arrive at the middle zoom
    const pois = [], keep = [];
    poiFading = false;
    for (const r of rows) {
      const want = poiShown(r, mpp, mc) ? 1 : 0, a0 = poiAlpha.get(r.id) ?? (firstPoiDraw ? want : 0), pa = reduced() ? want : fadeTo(a0, want, dt);
      poiAlpha.set(r.id, pa);
      if (pa !== want) poiFading = true;
      if (pa <= 0 || !inView(r.x, r.z)) continue;
      const x = P[0], y = P[1];
      if (pa < 1) g.globalAlpha = pa;
      const K = r.kind === 'anchorage' || r.kind === 'area' || !({ birthplace: 1, buoy: 1, racePin: 1, corner: 1, raceMark: 1, channel: 1, second: 1 })[r.kind] ? inkForPoi(r, x, y, v) : INK_DARK;
      drawPoi(g, r, x, y, I, A, bg, hot(r.id), K);
      g.globalAlpha = 1;
      if (!want) continue;   // fading out: drawn, but no longer a point (no hit, no room kept)
      pois.push({ id: r.id, kind: r.kind, px: +x.toFixed(1), py: +y.toFixed(1), ...(r.mark ? { mark: r.mark } : {}) });
      const kr = r.harbour ? Math.ceil(harbourRingR(HARBOUR_PX)) : r.kind === 'birthplace' && lens.id === 'tessie' ? 10 : { birthplace: 8, anchorage: 6, place: 4, buoy: 5, raceMark: 5, barge: 6, racePin: 10, corner: 5, second: 8 }[r.kind];   // a point's own mark, kept clear of names
      if (kr && !LABEL_OF[r.id]) keep.push([x - kr, y - kr, x + kr, y + kr]);   // a place with its own name nearby (the island): its name may pass close
    }
    drawn.pois = pois;
    firstPoiDraw = false;
    for (const t of notes) if (inView(t.x, t.z, 0)) keep.push([P[0] - 4, P[1] - 4, P[0] + 4, P[1] + 4]);   // a note's spot (its small cross)
    // the boat reserves no room: names, pins and anchorages keep their own spots; she and her words are drawn light over them
    const b = who(), pl = player();
    // the scale and north (bottom-right, drawn last) keep their corner clear of names too
    const sc = scaleGeo(mpp);
    keep.push([sc.nx - 12, sc.y - 32, sc.x1 + 4, sc.y + 6]);
    const tn0 = now();
    { const sw = sailorWant(mpp); if (sw) keep.push(...markBoxes(sailorStore.data, v, W, H, sw)); }   // a mark's box: no name over it
    let numMs = now() - tn0;
    keep.push(...ctlKeep());   // the control column's buttons (the layers switch, + and −, the recentre chip): no name under them
    // the names: laid out by class, then nearest the centre; each fades to its target over 0.2 s; a lifted name at 94 %
    const nl = names(), nById = new Map(nl.map((n) => [n.id, n])), rowOf = new Map(rows.map((r) => [r.id, r])), meas = (n) => { const s = spriteOf(n, NAVY); return { w: s.w, h: s.h }; };
    // left: past the panel; clear: a resort's name on land; even: a pin's name where one ink reads on all the ground under it
    const lay = layoutLabels(nl, (x, z, o) => v.toPx(x, z, o), meas, { w: W, h: H, left: ins.left, mpp, maxClass: mc, keep, cx: v.cx, cz: v.cz,
      clear: heightAt && onLand(heightAt, v), even: heightAt && ((n, b, p) => evenSpot(n, b, p, v)), evenMin: NAME_EVEN_C });
    // the soundings, the closest zoom only: italic numerals in their depth's ink on a soft outline, never under a name or a point (a sounding inside
    // "Fannette Island" or "Emerald Bay" garbled both, 2026-11-18)
    const sailorSnd = !!(sailorWant(mpp) && sailorLayers()?.depth);   // the sailor soundings replace the bake's once their file is in
    if (!sailorSnd && classVisible('C', mpp, mc) && !touchNow) {
      const boxes = keep.slice();
      for (const L of lay) {
        if (!L.shown || !Number.isFinite(L.x)) continue;
        const n = nById.get(L.id), al = L.align ?? n?.align, x0 = al === 'left' ? 0 : al === 'right' ? -L.w : -L.w / 2, a = ((n?.angle ?? 0) * Math.PI) / 180;
        const cs = Math.cos(a), sn = Math.sin(a), pts = [[x0, -L.h / 2], [x0 + L.w, -L.h / 2], [x0, L.h / 2], [x0 + L.w, L.h / 2]].map(([px, py]) => [L.x + px * cs - py * sn, L.y + px * sn + py * cs]);
        boxes.push([Math.min(...pts.map((q) => q[0])) - 6, Math.min(...pts.map((q) => q[1])) - 4, Math.max(...pts.map((q) => q[0])) + 6, Math.max(...pts.map((q) => q[1])) + 4]);
      }
      for (const [x, z, d] of soundingList()) {
        if (!inView(x, z, 10)) continue;
        const sx = P[0], sy = P[1];
        if (boxes.some((bx) => sx + 8 > bx[0] && sx - 8 < bx[2] && sy + 6 > bx[1] && sy - 6 < bx[3])) continue;
        const s = soundSprite(d); g.drawImage(s.cv, sx - s.w / 2, sy - s.h / 2, s.w, s.h);
      }
    }
    // the sailor soundings (Depth on): the shallowest point of each cell, whole metres, a small decimal under 10 m; the ring tier at B too
    const tn1 = now();
    { const sw = sailorWant(mpp), L = sailorLayers(); stats.soundStamps = 0;
      if (sw && L?.depth && !(sw.soundings === 'all' && !classVisible('C', mpp, mc))) {
        const boxes = keep.slice();
        for (const L2 of lay) {
          if (!L2.shown || !Number.isFinite(L2.x)) continue;
          const n = nById.get(L2.id), al = L2.align ?? n?.align, x0 = al === 'left' ? 0 : al === 'right' ? -L2.w : -L2.w / 2;
          boxes.push([L2.x + x0 - 6, L2.y - L2.h / 2 - 4, L2.x + x0 + L2.w + 6, L2.y + L2.h / 2 + 4]);
        }
        const cand = soundingsIn(sailorStore.data, v, W, H, sw.soundings).sort((p, q) => (q.must - p.must) || p.dm - q.dm), placed = [];   // the forced one first, then the shallowest
        for (const sd of cand) {
          if (stats.soundStamps >= SAILOR.maxSoundings) break;
          v.toPx(sd.x, sd.z, P);
          const sx = P[0], sy = P[1];
          if (!sd.must && boxes.some((bx) => sx + 8 > bx[0] && sx - 8 < bx[2] && sy + 6 > bx[1] && sy - 6 < bx[3])) continue;
          if (placed.some((q) => Math.abs(q[0] - sx) < 26 && Math.abs(q[1] - sy) < 13)) continue;   // two numerals never touch
          placed.push([sx, sy]);
          const s = sailSprite(sd.dm); g.drawImage(s.cv, sx - s.w / 2, sy - s.h / 2, s.w, s.h); stats.soundStamps++;
        }
        stats.soundStampsMax = Math.max(stats.soundStampsMax, stats.soundStamps);
      }
    }
    numMs += now() - tn1; stats.numMs.push(numMs); if (stats.numMs.length > 300) stats.numMs.shift();   // the sailor numerals and boxes: stats().numMs*
    let fading = false;
    const out = [];
    for (const L of lay) {
      const n0 = nById.get(L.id), n = L.text ? { ...n0, text: L.text } : n0, poiId = n.poi ?? POI_OF[n.id], lit = !!n.lit || !!(n.poi && rowOf.get(n.poi)?.lit);
      const lifted = poiId ? hot(poiId) : !!n.pois?.some(hot);
      const target = L.shown || lifted ? 1 : 0, a0 = alphas.get(L.id) ?? 0, a = reduced() ? target : fadeTo(a0, target, dt);
      if (a !== target) fading = true;
      alphas.set(L.id, a);
      const row = { id: L.id, shown: L.shown, alpha: +a.toFixed(3), x: Math.round(L.x), y: Math.round(L.y), w: Math.round(L.w), h: Math.round(L.h) };
      out.push(row);
      if (a <= 0.003 || !Number.isFinite(L.x)) continue;
      const k = n.lake ? LAKE_INK : inkForBox(L, n, v), s = spriteOf(n.resort ? { ...n, peak: L.align === 'right' ? 'r' : 'l' } : n, k.ink, k.halo, lit), base = (n.note ? NOTE_INK : lifted || lit ? INK.lifted : INK[n.kind === 'land' ? 'land' : 'water']) * (n.far ? FAR_INK : 1);
      if (n.note) drawNoteLeader(g, v, n, L, k, a);
      row.ink = k.ink === NAVY ? 'navy' : k.ink === CREAM ? 'cream' : k.ink === WHITE ? 'white' : 'amber'; row.align = L.align ?? n.align ?? 'center'; row.angle = n.angle ?? 0;   // the ink it took (a probe's contrast check)
      g.save(); g.globalAlpha = a * base;
      g.translate(L.x, L.y); if (n.angle) g.rotate((n.angle * Math.PI) / 180);
      const al = L.align ?? n.align; g.drawImage(s.cv, al === 'left' ? 0 : al === 'right' ? -s.w : -s.w / 2, -s.h / 2, s.w, s.h);
      g.restore();
    }
    // a lifted point with no name of its own on the chart (a buoy, the channel, a race mark): its name beside it at 94 % while lifted
    for (const r of rows) {
      if (!hot(r.id) || LABEL_OF[r.id] || nl.some((n) => n.poi === r.id)) continue;
      if (!inView(r.x, r.z, 0)) continue;
      const n = { id: `n-${r.id}`, text: r.name, cls: 'C', kind: r.kind === 'channel' || r.kind === 'buoy' ? 'water' : 'land' }, px = P[0], py = P[1];
      const s0 = spriteOf(n, NAVY), k = inkForBox({ x: px + 12, y: py, w: s0.w, h: s0.h, align: 'left' }, { ...n, x: r.x, z: r.z }, v), s = spriteOf(n, k.ink, k.halo);
      g.globalAlpha = INK.lifted; g.drawImage(s.cv, px + 12, py - s.h / 2, s.w, s.h); g.globalAlpha = 1;
      out.push({ id: n.id, shown: true, alpha: 1 });
    }
    drawn.labels = out; drawn.lay = lay; drawn.nById = nById;
    drawn.notes = notes.map((t) => { const l = out.find((o) => o.id === `n-${t.id}`); v.toPx(t.x, t.z, P); return { id: t.id, text: t.text, px: +P[0].toFixed(1), py: +P[1].toFixed(1), shown: !!l?.shown && (l.alpha ?? 0) > 0 }; });
    // the boat: the sloop in binnacle amber on a dark under-stroke, the one-minute vector ahead (both only while the map's boat layer is off)
    if (b) {
      v.toPx(b.x, b.z, P);
      const hd = b.heading ?? 0, [hx, hy] = v.dirPx(hd), [cx, cy] = v.dirPx(b.cog ?? hd), vv = ((b.sog ?? 0) * 60) / mpp;
      if (vv > 3 && ownBoat && lens.vector && !pl) { g.beginPath(); g.moveTo(P[0], P[1]); g.lineTo(P[0] + cx * vv, P[1] + cy * vv); g.strokeStyle = rgba(bg, 0.7); g.lineWidth = 3.4; g.stroke(); g.strokeStyle = A(0.9); g.lineWidth = 1.4; g.stroke(); }
      if (pl) { g.save(); g.translate(P[0], P[1]); g.rotate(Math.atan2(hx, -hy)); drawTessieTop(g, touchNow ? 1.5 : 1.3, bg, A); g.restore(); }   // Tessie from above, turning with her heading
      else if (ownBoat) { g.save(); g.translate(P[0], P[1]); g.rotate(Math.atan2(hx, -hy));
      const k = touchNow ? 1.5 : 1.3;
      sloopPath(g, k);
      g.strokeStyle = rgba(bg, 0.85); g.lineWidth = 3.6; g.stroke(); g.fillStyle = A(0.3); g.fill(); g.strokeStyle = A(1); g.lineWidth = 1.6; g.stroke();
      g.restore(); }   // ownBoat false: the map's boat layer (mapBoat.js) draws her, her heading and her wake instead
      if (b.far) { g.font = `500 11px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const ty = P[1] < H / 2 ? P[1] + 26 : P[1] - 26; g.lineWidth = 3; g.strokeStyle = rgba(bg, 0.85); g.strokeText(`${b.km} km ${b.dir} ›`, P[0], ty); g.fillStyle = A(0.95); g.fillText(`${b.km} km ${b.dir} ›`, P[0], ty); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }   // past the chart's edge: how far, which way
    }
    // the wind: one quiet arrow in the top-left corner (past the owner's inset), the knots beside it in tabular numerals at 60 %
    const tw = lens.wind ? b?.trueWind : null, wind = lens.wind ? (src('wind', null) ?? (tw ? { fromRad: (b.heading ?? 0) + tw.angle, kn: tw.speed / 0.514444 } : null)) : null;
    if (wind) {
      const ax = ins.left + 30, ay = ins.top + 30, [ux, uy] = v.dirPx(wind.fromRad), L2 = 18;
      const bx = ax + ux * L2 / 2, by = ay + uy * L2 / 2, hx = ax - ux * L2 / 2, hy = ay - uy * L2 / 2, px = -uy, py = ux;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(hx, hy); g.moveTo(hx + ux * 4.5 + px * 3.2, hy + uy * 4.5 + py * 3.2); g.lineTo(hx, hy); g.lineTo(hx + ux * 4.5 - px * 3.2, hy + uy * 4.5 - py * 3.2);
      const k = inkOver([[ax - 8, ay - 8], [ax + 8, ay + 8], [ax + 28, ay], [ax + 48, ay]], v);
      g.lineJoin = 'round'; g.strokeStyle = rgba(k.halo, 0.8); g.lineWidth = 3.5; g.stroke(); g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = 1.5; g.stroke();
      g.font = `500 13px ${UI}`; g.textAlign = 'left'; g.textBaseline = 'middle'; const kt = `${Math.round(wind.kn)} kn`;
      g.lineWidth = 3; g.strokeStyle = rgba(k.halo, GROUND_INK.haloA); g.strokeText(kt, ax + 18, ay + 0.5); g.fillStyle = rgba(k.ink, 0.95); g.fillText(kt, ax + 18, ay + 0.5);
    }
    // the scale in nautical miles and north, bottom-right
    {
      const { nm, x0, x1, y, nx } = sc, k = inkOver([[nx, y - 14], [x0 - 24, y - 4], [x0, y - 2], [(x0 + x1) / 2, y - 2], [x1, y - 2]], v);
      const line = () => { g.lineJoin = 'round'; g.strokeStyle = rgba(k.halo, 0.8); g.lineWidth = 3.4; g.stroke(); g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = 1.2; g.stroke(); };
      const text = (t, x, ty) => { g.lineWidth = 3; g.strokeStyle = rgba(k.halo, GROUND_INK.haloA); g.strokeText(t, x, ty); g.fillStyle = rgba(k.ink, 0.95); g.fillText(t, x, ty); };
      g.beginPath(); g.moveTo(x0, y - 5); g.lineTo(x0, y); g.lineTo(x1, y); g.lineTo(x1, y - 5); line();
      g.font = `500 12px ${UI}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
      text(`${nm === 0.25 ? '¼' : nm === 0.5 ? '½' : nm} nm`, x0 - 8, y + 1);
      const ny = y;
      g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx, ny - 14); g.moveTo(nx - 3.5, ny - 9); g.lineTo(nx, ny - 14); g.lineTo(nx + 3.5, ny - 9); line();
      g.textAlign = 'center'; text('N', nx, ny - 18);
    }
    const ms = now() - t0;
    stats.touchMax = Math.max(stats.touchMax, touchReads - reads0); stats.touchSum += touchReads - reads0;
    stats.draws++; stats.ms.push(ms); if (stats.ms.length > 300) stats.ms.shift(); stats.max = Math.max(stats.max, ms);
    return fading || poiFading;
  }

  // ---- the card ----
  let busy = false;
  function placeCard() {
    if (card.hidden) return;
    const r = rowById(selId);
    if (!r) { closeCard(); return; }
    const v = visView(); v.toPx(r.x, r.z, P);
    const cw = card.offsetWidth || 220, ch = card.offsetHeight || 110, b = who();
    let x = P[0] + 14, y = clamp(P[1] - 20, 8, Math.max(8, H - ch - 8));
    const covers = (xx) => { if (!b) return false; const q = v.toPx(b.x, b.z, [0, 0]); return q[0] > xx - 12 && q[0] < xx + cw + 12 && q[1] > y - 12 && q[1] < y + ch + 12; };
    if (x + cw > W - ins.right - 8 || covers(x)) x = P[0] - 14 - cw;
    if (x < ins.left + 8) x = Math.min(W - cw - 8, P[0] + 14);
    card.style.left = `${Math.round(x)}px`; card.style.top = `${Math.round(y)}px`;
  }
  // a place's card in play offers Sail here before Set as target (Sail only: the chart's routing; Cruise and the entrance as before)
  // sailFirst ("where to?", a chip's nearest point): Sail here leads whatever the card's first action was (Anchor here, Sail from here)
  // Sail's route actions by state (owner, 2026-12-01, map-app-like): no route, Sail here · Plan route; a planned route, Add stop · Make
  // this the destination; sailing (a route under way, or the Sail-here mark), Add stop · New destination
  const routeActs = () => {
    const rt = src('route', null), mk = src('mark', null), has = !!rt?.pts?.length, going = has ? !!rt.active : !!(mk && Number.isFinite(mk.x));
    return going ? ['addStop', 'newDest'] : has ? ['addStop', 'makeDest'] : ['sailHere', 'planRoute'];
  };
  const actsOf = (r, sailFirst = false) => {
    const a = r.actions ?? (r.action ? [r.action] : []);
    if (r.kind === 'water' || !sailHereOn() || !(sailFirst || a[0] === 'target')) return null;   // null: the row's own actions
    return [...routeActs(), ...a.filter((x) => x !== 'sailHere' && x !== 'target')];   // Sail: the route's actions replace Set as target
  };
  function openCard(r0, sailFirst = false, via = null) {   // via 'chip': opened by a top chip, a look only (the start screen does not pick it)
    const a0 = actsOf(r0, sailFirst), r = a0 ? { ...r0, action: null, actions: a0 } : r0;
    selId = r.id; focusId = r.id;
    if (curMode === 'entrance' && r.kind !== 'birthplace') pendingDest = (r.action ?? r.actions?.[0]) === 'startNear' ? destOf(r) : null;
    cardT.textContent = r.name; cardW.textContent = r.line ?? ''; cardSay.textContent = '';
    const first = r.action ?? r.actions?.[0] ?? null;
    cardGo.hidden = !first; cardGo.textContent = first ? WORDS[first] : ''; cardGo.dataset.act = first ?? ''; card.dataset.first = first ?? '';   // the entrance's Start nearby and sail here: a wider card, the button on one line
    cardMore.replaceChildren(...(r.actions ?? []).slice(1).map((a) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.act = a; b.textContent = WORDS[a]; return b; }));
    card.setAttribute('aria-label', r.name); card.hidden = false; dirty = true;
    placeCard();
    if (first) cardGo.focus({ preventScroll: true });
    emit('select', via ? { ...r, via } : r);
  }
  // "where to?" (mapUx.js's Places and Anchorages chips): the nth nearest point of these kinds to the boat (the start screen: the current
  // start; else the map's centre) opens its own card with Sail here first; a point out of view is glided to, as chart.focus does. kinds null: close.
  function whereTo(kinds, n = 0, sailFirst = true) {
    if (!kinds) { closeCard(); return false; }
    refreshRows();
    const b = who(), at = litAt(), ref = b ? { x: b.x, z: b.z } : at ?? { x: view.cx, z: view.cz };
    const r = nearestOf(rows, kinds, ref, n, n > 0 ? selId : null);   // a later tap never reopens the card open now
    if (!r) { closeCard(); return false; }
    const q = visView().toPx(r.x, r.z, [0, 0]);
    if (q[0] < ins.left + 40 || q[0] > W - ins.right - 40 || q[1] < 60 || q[1] > H - 60) { following = false; glide({ ...centreFor(r.x, r.z, view.mpp, ins), mpp: view.mpp }, CHART_TIMING.focusS); }
    openCard(r, sailFirst, 'chip');
    return true;
  }
  function closeCard() {
    if (card.hidden) return;
    if (pendingDest && selId === pendingDest.id) pendingDest = null;
    card.hidden = true; selId = null; waterRow = null; dirty = true;
    uxApi?.cardClosed?.();   // a chip's view of one kind ends with its card (Esc, a tap on the water, the card's own close)
    if (card.contains(document.activeElement)) el.focus({ preventScroll: true });
    emit('select', null);
  }
  async function runAction(r, which = null) {
    const action = which ?? r?.action ?? r?.actions?.[0];
    if (!action || busy) return null;
    busy = true;
    const b = boat(), aim = aimOf(r, b);
    let result;
    const slow = setTimeout(() => { cardSay.textContent = 'One moment\u2026'; }, 300);   // the passage plan's chart may still be loading
    try { result = await act[action](r, aim); } catch { result = { ok: false, why: 'unknown' }; }
    clearTimeout(slow); cardSay.textContent = '';
    busy = false;
    result = result ?? { ok: false, why: 'unknown' };
    emit('action', { row: r, action, result });
    if (result.ok) { closeCard(); if (action === 'startNear') pendingDest = destOf(r); refreshRows(); dirty = true; } else cardSay.textContent = result.text ?? REFUSALS[result.why] ?? REFUSALS.unknown;
    return result;
  }
  // a route's pin or leg under the pointer (owner, 2026-12-01): a stop, Remove stop; the destination, End route (planned: Sail route
  // first); a leg ("Leg N · bearing · nm"), Add stop here, and on a leg still ahead while sailing, Skip to this leg
  function routeCard(rt, px, py, x, z) {
    const v = visView(), P = [0, 0], pts = rt.pts, n = pts.length, from = rt.active ? Math.max(0, rt.leg ?? 0) : 0, hit = touch() ? 22 : 12;
    const ends = [];
    for (let i = from; i < n; i++) { v.toPx(pts[i].x, pts[i].z, P); if (Math.hypot(P[0] - px, P[1] - py) <= hit) {
      const last = i === n - 1;
      waterRow = { id: 'water', kind: 'water', x: pts[i].x, z: pts[i].z, index: i, name: last ? 'Destination' : `Stop ${i + 1}`, line: pts[i].name ?? '',
        actions: last ? (rt.active ? ['endRoute'] : ['sailRoute', 'endRoute']) : (rt.active ? ['removeStop'] : ['sailRoute', 'removeStop']) };
      openCard(waterRow); return true; } }
    const b = boat(); let prev = b ? [b.x, b.z] : null;   // the drawn line starts at the boat, planned or sailing
    for (let i = from; i < n; i++) {
      if (prev) {
        const A = v.toPx(prev[0], prev[1], [0, 0]), B = v.toPx(pts[i].x, pts[i].z, [0, 0]), dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((px - A[0]) * dx + (py - A[1]) * dy) / L2));
        if (Math.hypot(A[0] + t * dx - px, A[1] + t * dy - py) <= hit * 0.7) {
          const ex = pts[i].x - prev[0], ez = pts[i].z - prev[1], brg = Math.round((Math.atan2(ex, -ez) * 180 / Math.PI + 360) % 360), nm = Math.hypot(ex, ez) / 1852;
          const ahead = rt.active && i > from;
          waterRow = { id: 'water', kind: 'water', x, z, index: i, name: `Leg ${i + 1}`, line: `${String(brg).padStart(3, '0')}\u00b0T \u00b7 ${nm.toFixed(nm < 10 ? 2 : 1)} nm`,
            actions: ahead ? ['legStop', 'skipTo'] : ['legStop'] };
          openCard(waterRow); return true;
        }
      }
      prev = [pts[i].x, pts[i].z];
    }
    return false;
  }
  // the open water's card (owner, 2026-11-18: "I can no longer set a target on the map"): its depth in the line; Set as target (Sail's
  // mark: the beacon, NAV), Add waypoint (the passage plan), and with a route Set course and Clear route. In play only.
  function openWater(px, py) {
    const ct = services?.get?.('chartTarget');
    if (curMode !== 'play' || !ct?.setWater) return false;
    // a tap on the target itself: its own card, Clear target (as a tap on the mark let it go on the old chart)
    const mk = src('mark', null), mq = mk && Number.isFinite(mk.x) ? visView().toPx(mk.x, mk.z, [0, 0]) : null;
    if (mq && Math.hypot(mq[0] - px, mq[1] - py) <= (touch() ? 24 : 16)) {
      waterRow = { id: 'water', kind: 'water', x: mk.x, z: mk.z, name: 'Your target', line: '', actions: ['clearTarget'] };
      openCard(waterRow);
      return true;
    }
    const [x, z] = visView().toWorld(px, py), d = ct.depth?.(x, z), rt = src('route', null);
    if (sailHereOn() && rt?.pts?.length && routeCard(rt, px, py, x, z)) return true;
    const land = Number.isFinite(d) && d <= 0, shoal = Number.isFinite(d) && d > 0 && d < 2;
    // Cruise: its navigator's one mark (no route). Sail (owner, 2026-12-01, Google-Maps-like): no route, Sail here · Plan route;
    // a planned route, Add stop · Make this the destination; sailing (a route under way or the Sail-here mark), Add stop · New destination
    const acts = sailHereOn() ? routeActs() : lens.routes ? ['waterTarget'] : [];   // Cruise: its navigator's one mark (no route); Tessie: the depth only
    const thin = !lens.routes && Number.isFinite(d) && d > 0 && d < src('deepM', 10) ? ' Too shallow for her.' : '';
    waterRow = { id: 'water', kind: 'water', x, z, name: land ? 'The shore' : shoal ? 'Shallows' : 'Open water',
      line: !Number.isFinite(d) ? '' : land ? 'Dry land.' : `${d < 10 ? d.toFixed(1) : Math.round(d)} m of water.${thin}`, actions: acts };
    openCard(waterRow);
    return true;
  }
  cardGo.addEventListener('click', (e) => { e.stopPropagation(); runAction(rowById(selId), cardGo.dataset.act || null); });
  cardMore.addEventListener('click', (e) => { const a = e.target?.dataset?.act; if (!a) return; e.stopPropagation(); runAction(rowById(selId), a); });
  for (const ty of ['pointerdown', 'pointerup', 'click', 'wheel', 'dblclick']) card.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' });

  // ---- input ----
  const hitR = () => (touch() ? HIT_PX.touch : uxApi ? UX.snapPx : HIT_PX.mouse);   // with ux: a click takes the point the reading snapped to
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // the boat on the play map: a press on her resumes sailing from where she is (the page's close, as Esc); a pointer cursor over her
  const boatHit = (px, py) => { const b = curMode === 'play' ? who() : null; if (!b || !Number.isFinite(b.x)) return false; const q = visView().toPx(b.x, b.z, [0, 0]); return Math.hypot(q[0] - px, q[1] - py) <= (touch() ? 34 : 26); };
  const rowHitR = (row) => (row.kind === 'anchorage' ? HIT_PX.anchorage[touch() ? 'touch' : 'mouse'] : null);   // the anchorage: about its glyph, the same px at every zoom
  const hitAt = (px, py) => hitTest(rows, (x, z, o) => visView().toPx(x, z, o), px, py, hitR(), view.mpp, maxClass(), rowHitR);
  function setHover(r) { const id = r?.id ?? null; if (id === hover) return; hover = id; cv.style.cursor = id ? 'pointer' : ''; dirty = true; emit('hover', r ?? null); }
  const fingers = new Map();
  let press = null, pinch = null, lastTap = null, lastPin = null;
  function onDown(e) {
    e.stopPropagation();   // the page's own outside-click rules never see a press on the chart
    if (e.button != null && e.button > 0) return;
    el.focus({ preventScroll: true });
    try { cv.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], [px, py] = local({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 });
      pinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, v0: { ...view }, px, py }; press = null; anim = null; return;
    }
    const [px, py] = local(e);
    press = { id: e.pointerId, px, py, cx: e.clientX, cy: e.clientY, v0: { ...view }, moved: false, type: e.pointerType };
  }
  function onMove(e) {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size >= 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, [px, py] = local({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 });
      const z = zoomAbout({ ...pinch.v0, w: W, h: H }, pinch.px, pinch.py, pinch.v0.mpp * (pinch.d0 / d));
      setViewNow(panBy({ ...z, w: W, h: H }, px - pinch.px, py - pinch.py), { user: true }); hideHint();
      return;
    }
    if (press && e.pointerId === press.id) {
      if (!press.moved && Math.hypot(e.clientX - press.cx, e.clientY - press.cy) > CHART_TIMING.tapPx) { press.moved = true; anim = null; setHover(null); el.setAttribute('data-drag', ''); hideHint(); }
      if (press.moved) setViewNow(panBy(press.v0, e.clientX - press.cx, e.clientY - press.cy), { user: true });
      return;
    }
    if (e.pointerType !== 'touch') { const [px, py] = local(e), onBoat = boatHit(px, py); ptrAt = { x: px, y: py }; ptrOut = null; if (edgeDir) return; setHover(onBoat ? null : hitAt(px, py)); if (onBoat) cv.style.cursor = 'pointer'; }
  }
  function onUp(e) {
    fingers.delete(e.pointerId); el.removeAttribute('data-drag');
    if (pinch) { if (fingers.size < 2) pinch = null; press = null; return; }
    if (!press || e.pointerId !== press.id) return;
    const p = press; press = null;
    if (p.moved) return;
    if (boatHit(p.px, p.py)) { lastTap = null; lastPin = null; emit('boat', null); return; }   // her own press: resume from where she is
    const r = hitAt(p.px, p.py);
    if (r) {
      // a double click or double tap on a pin that offers Sail from here is that action; a single one selects and opens the card (owner, 2026-11-19)
      const t2 = now(), twice = lastPin && lastPin.id === r.id && t2 - lastPin.t < CHART_TIMING.dblMs;
      lastTap = null; lastPin = twice ? null : { id: r.id, t: t2 };
      if (twice && (r.action ?? r.actions?.[0]) === 'sail') { if (card.hidden || selId !== r.id) openCard(r); runAction(r, 'sail'); return; }
      openCard(r); return;
    }
    if (!card.hidden) { closeCard(); lastTap = null; return; }
    const t = now();
    if (lastTap && t - lastTap.t < CHART_TIMING.dblMs && Math.hypot(lastTap.px - p.px, lastTap.py - p.py) < 24) {
      lastTap = null;
      const base = anim?.to ?? view; following = false; glide(zoomAbout({ ...base, w: W, h: H }, p.px, p.py, base.mpp / 2));   // a double click zooms in, as every map (owner, 2026-12-01)
      return;
    }
    lastTap = { t, px: p.px, py: p.py };
    setTimeout(() => { if (lastTap && lastTap.t === t && card.hidden && !destroyed) { lastTap = null; if (!openWater(p.px, p.py)) emit('water', null); } }, CHART_TIMING.dblMs + 30);   // a single tap on empty water: in play its card (Set as target, Add waypoint); else 'water'
  }
  function onWheel(e) {
    e.preventDefault(); e.stopPropagation(); hideHint();
    const [px, py] = local(e), base = anim?.to ?? view;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const mpp = base.mpp * Math.pow(2, clamp(dy, -240, 240) * 0.004);
    const from = anim ? { ...anim.to, w: W, h: H } : { ...view, w: W, h: H };
    following = false;
    glide(zoomAbout(from, px, py, mpp));
  }
  const PAN_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.code, handled = () => { e.preventDefault(); e.stopPropagation(); };
    if (k === 'Escape') { if (!card.hidden) { handled(); closeCard(); } else emit('close', null); return; }
    if (PAN_KEYS[k]) { handled(); const [dx, dy] = PAN_KEYS[k], f = e.shiftKey ? 0.5 : 0.1, base = anim?.to ?? view; following = false; glide({ cx: base.cx + dx * f * W * base.mpp, cz: base.cz + dy * f * H * base.mpp, mpp: base.mpp }); return; }
    if (k === 'Equal' || k === 'NumpadAdd' || k === 'Minus' || k === 'NumpadSubtract') {
      handled(); const base = anim?.to ?? view, inn = k === 'Equal' || k === 'NumpadAdd';
      glide(zoomAbout({ ...base, w: W, h: H }, W / 2, H / 2, base.mpp * (inn ? 1 / 1.5 : 1.5))); return;
    }
    if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3') { handled(); const mpp = BOOKMARKS[+k.slice(5) - 1], base = anim?.to ?? view; glide(zoomAbout({ ...base, w: W, h: H }, W / 2, H / 2, mpp)); return; }
    if (k === 'Home') { handled(); recentre(); return; }
    if (k === 'Tab') {
      const order = walkOrder(rows, view.cx, view.cz, view.mpp, maxClass());
      if (!order.length) return;
      const i = order.findIndex((r) => r.id === focusId), n = i + (e.shiftKey ? -1 : 1);
      if (i >= 0 && (n < 0 || n >= order.length)) { focusId = null; dirty = true; return; }   // past the ends: the page's own Tab
      handled(); focusId = order[i < 0 ? (e.shiftKey ? order.length - 1 : 0) : n].id; dirty = true; emit('hover', rowById(focusId));
      return;
    }
    if ((k === 'Enter' || k === 'Space' || k === 'NumpadEnter') && focusId && card.hidden) { handled(); const r = rowById(focusId); if (r) openCard(r); }
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    // out of the window (no element under it) past an edge: the map keeps moving that way until it comes back in (edgePan.js leaveSide)
    if (e.relatedTarget == null && !press && !pinch) { const [px, py] = local(e); ptrOut = leaveSide(px, py, { w: W - ins.right, h: H, left: ins.left }); }
    else ptrOut = null;
    ptrAt = null; if (!press) setHover(null);
  });
  // the west band over the panel (owner, 2026-12-01: "move to the left of the menu card should also trigger map move"): the window's own
  // left edge, EDGE.bandPx wide, counts as the map's west edge; out past it, the map keeps moving west until the mouse comes back
  const westBand = (e) => { const r = el.getBoundingClientRect?.(); return !!r && e.clientX - r.left <= EDGE.bandPx && e.clientY >= r.top && e.clientY <= r.bottom; };
  const onWinMove = (e) => { if (e.pointerType === 'touch') return; ptrWest = !press && !pinch && !el.hidden && westBand(e); };
  const onWinOut = (e) => { if (e.relatedTarget == null && e.pointerType !== 'touch' && !press && !pinch && westBand(e)) ptrWest = true; };
  globalThis.addEventListener?.('pointermove', onWinMove, true);
  globalThis.document?.addEventListener?.('pointerout', onWinOut, true);
  const onBlur = () => { ptrAt = null; ptrOut = null; ptrWest = false; keyPan?.clear(); };   // the window lost focus or was hidden: the edge pan stops
  const onBack = () => { ptrOut = null; };   // the pointer came back into the window (anywhere), or pressed
  const onEsc = (e) => { if (e.key === 'Escape') { ptrOut = null; ptrWest = false; } };
  const onVis = () => { if (globalThis.document?.hidden) onBlur(); };
  globalThis.addEventListener?.('blur', onBlur);
  globalThis.addEventListener?.('pointerover', onBack, true);
  globalThis.addEventListener?.('pointerdown', onBack, true);
  globalThis.addEventListener?.('keydown', onEsc, true);
  globalThis.document?.addEventListener?.('visibilitychange', onVis);
  cv.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('keydown', onKey);
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  rc.addEventListener('pointerdown', (e) => e.stopPropagation());
  rc.addEventListener('click', (e) => { e.stopPropagation(); recentre(); });

  function recentre() {
    const t = followTarget(view.mpp);
    following = true;
    if (t) glide(t, CHART_TIMING.glideS);
    dirty = true;
  }

  // ---- the edge pan (edgePan.js): a mouse resting in a band at the free map's edge moves the map, after a short delay ----
  const edge = createEdgePan();
  let ptrAt = null, ptrOut = null, ptrWest = false, edgeDir = null;   // ptrWest: the mouse at the window's left edge over the panel (or gone out past it): the map moves west (owner, 2026-12-01)   // ptrAt: the mouse on the map's canvas (px), null off it; ptrOut: { sx, sy } the side it left the window by; edgeDir: the direction the map moves now
  function setEdge(dir) {
    if (dir === edgeDir) return;
    edgeDir = dir;
    if (dir) { el.dataset.edge = dir; setHover(null); cv.style.cursor = edgeCursor(dir); hideHint(); }
    else { delete el.dataset.edge; cv.style.cursor = ''; }
  }
  function stepEdge(dt) {
    const on = shown && !destroyed && !!edgePan() && !touch() && W > 0;
    const v = edge.step(dt, { x: ptrAt?.x ?? null, y: ptrAt?.y ?? null, out: ptrOut ?? (ptrWest && !ptrAt ? { sx: -1, sy: 0 } : null), w: W - ins.right, h: H, left: ins.left, held: !!press || !!pinch, on });
    if (!v.dir) { setEdge(null); return; }
    const before = view;
    anim = null; following = false;
    setViewNow(panBy(view, -v.vx * dt, -v.vy * dt), { user: true });
    setEdge(Math.abs(view.cx - before.cx) + Math.abs(view.cz - before.cz) > 1e-6 || dt === 0 ? v.dir : null);   // the paper's edge: nothing moves, no cue
  }
  // ---- the keys (edgePan.js createKeyPan): W A S D or the arrows, held, move the map while the map screen is open (the menu's and the
  // entrance's chart; the in-play chart leaves them to the helm). One key map a screen: while it is open those keys are the map's, so the
  // boat's and Tessie's never hear them (stopped in the window's capture phase); their release passes (a key held before stays honest)
  const keyPan = createKeyPan();
  const keyPanOn = () => shown && !destroyed && size !== 'play' && W > 0;
  const { down: onPanDown, up: onPanUp } = keyPanHandlers(keyPan, keyPanOn, { moved: () => hideHint() });
  globalThis.addEventListener?.('keydown', onPanDown, true);
  globalThis.addEventListener?.('keyup', onPanUp, true);
  function stepKeys(dt) {
    const v = keyPan.step(dt, { on: keyPanOn() });
    if (!v.dir) return;
    anim = null; following = false;
    setViewNow(panBy(view, -v.vx * dt, -v.vy * dt), { user: true });   // clamped to the extent as a drag is
  }

  // ---- the frame loop: only while shown ----
  let shown = false, raf = 0, since = 1;
  function frame() {
    raf = 0;
    if (!shown || destroyed) return;
    const t = now(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t; since += dt;
    if (layout()) placeCard();
    loadImg(); wantSheets(); bakeLive();
    const animating = stepAnim();
    stepEdge(dt);
    stepKeys(dt);
    if (following && !animating && !press && !pinch) { const f = followTarget(); if (f && (Math.abs(f.cx - view.cx) > 0.01 || Math.abs(f.cz - view.cz) > 0.01)) { view = clampView(f, { w: W, h: H, size, insets: freeIns(), pan: PAN }); dirty = true; } }
    const rcWant = !following && !!who();
    if (rc.hidden === rcWant) rc.hidden = !rcWant;
    if (dirty || animating || fadingNow || (who() && since >= 1 / CHART_TIMING.hz)) { since = 0; dirty = false; const t0 = now(); refreshRows(); fadingNow = draw(dt, t0); placeCard(); }   // the frame's whole cost (the points, the draw) in stats()
    if (t - tintAt >= CTL_TINT_MS) tintCtl(t);
    raf = requestAnimationFrame(frame);
  }
  // ---- the controls' tint: land or water under each round button (the chart's depth source, a few reads), at most every
  // CTL_TINT_MS and only when the view or the column moved; never inside the draw ----
  const CTL_TINT_MS = 200;
  let tintAt = -Infinity, tintKey = '';
  const pastPaper = (x, z) => { const E = EXTENT.box; return x < E.x0 || x > E.x1 || z < E.z0 || z > E.z1; };
  function underAt(x, z) {
    if (pastPaper(x, z)) return 'land';   // past the extent: the far ground and the paper's sand (the whole lake lies inside it)
    let d = null; try { d = sources.depth?.(x, z); } catch { d = null; }
    return Number.isFinite(d) && d <= 0 ? 'land' : 'water';
  }
  // each round button's centre in the chart's px: read from the layout only when the size or the column's buttons change (no layout
  // read on the other ticks)
  let ctlPts = [], ctlPosKey = '';
  function ctlCentres() {
    const bs = [...ctl.children].filter((b) => b.tagName === 'BUTTON' || b.classList.contains('lkc-lsw'));
    const key = `${W}|${H}|${bs.map((b) => (b.hidden ? 0 : 1)).join('')}`;
    if (key !== ctlPosKey) {
      ctlPosKey = key;
      ctlPts = bs.filter((b) => !b.hidden).map((b) => ({ b, x: ctl.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y: ctl.offsetTop + b.offsetTop + b.offsetHeight / 2 }));
    }
    return ctlPts;
  }
  function tintCtl(t = now(), force = false) {
    tintAt = t;
    const pts = ctlCentres();
    const key = `${view.cx.toFixed(1)}|${view.cz.toFixed(1)}|${view.mpp.toFixed(3)}|${ctlPosKey}`;
    if (!force && key === tintKey) return;
    tintKey = key;
    const v = visView(), P = [0, 0];
    for (const p of pts) {
      const u = underAt(...v.toWorld(p.x, p.y, P));
      if (p.b.dataset.under !== u) p.b.dataset.under = u;
    }
  }

  let fadingNow = false;
  function show(on) {
    on = !!on;
    if (on === shown) return;
    shown = on; keyPan.clear();
    uxApi?.show(on);
    if (on) {
      lastT = now(); touchAt = -Infinity; layout(); refreshRows();
      if (S.follow && following) { const f = followTarget(); if (f) view = clampView(f, { w: W, h: H, size, insets: freeIns(), pan: PAN }); }
      dirty = true; tintAt = -Infinity; tintKey = ''; ctlPosKey = ''; raf = requestAnimationFrame(frame); showHint();
    } else { hideHint(); if (raf) cancelAnimationFrame(raf); raf = 0; closeCard(); setHover(null); focusId = null; press = null; pinch = null; fingers.clear(); ptrAt = null; ptrOut = null; edge.reset(); setEdge(null); }
  }

  // the zoom pair and the one-time hint (owner, 2026-11-18: help users who do not know the map scrolls and drags)
  let hintT = 0;
  function hideHint() { clearTimeout(hintT); hintEl.removeAttribute('data-on'); }
  function showHint() {
    if (!hint) return;
    // in play, once: the chart's routing taught in the same line (2026-11-25: Sail here); elsewhere the zoom line, once, as before
    const sail = curMode === 'play' && sailHereOn() && hint.sailSeen && !hint.sailSeen();
    if (!sail && (curMode === 'play' && sailHereOn() ? true : hint.seen?.())) return;
    if (sail) { hintEl.textContent = touch() ? 'Tap the water to sail there \u00b7 pinch to zoom' : 'Click the water to sail there \u00b7 scroll to zoom'; hint.sailDone?.(); hint.done?.(); }
    else { hintEl.textContent = touch() ? 'Pinch to zoom \u00b7 drag to move' : 'Scroll to zoom \u00b7 drag to move'; hint.done?.(); }
    hintEl.setAttribute('data-on', ''); clearTimeout(hintT); hintT = setTimeout(hideHint, 4000);
  }
  const stepZoom = (f) => { hideHint(); const base = anim?.to ?? view, cx = (W + ins.left - ins.right) / 2; glide(zoomAbout({ ...base, w: W, h: H }, cx, H / 2, base.mpp * f)); };
  zin.addEventListener('click', (e) => { e.stopPropagation(); stepZoom(1 / 1.5); });
  zout.addEventListener('click', (e) => { e.stopPropagation(); stepZoom(1.5); });
  for (const b of [zin, zout]) for (const ty of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) b.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' });

  // the first view: the caller's, else the boat, else the whole bay
  layout();
  {
    const b = boat(), r = zoomRange(W, H, size, undefined, freeIns());
    if (view0?.center) view = clampView({ cx: view0.center.x, cz: view0.center.z, mpp: view0.mpp ?? r.max }, { w: W, h: H, size, insets: freeIns(), pan: PAN });
    else if (b && S.follow) view = clampView({ ...centreFor(b.x, b.z, Math.min(3.2, r.max), ins), mpp: Math.min(3.2, r.max) }, { w: W, h: H, size, insets: freeIns(), pan: PAN });
    else view = clampView({ cx: 700, cz: -560, mpp: r.max }, { w: W, h: H, size, insets: freeIns(), pan: PAN });
  }
  if (touch()) el.dataset.touch = ''; else delete el.dataset.touch;
  // the mock (ux): mounted only when asked; reads the chart through these few calls
  let uxApi = null, uxTimer = 0;
  if (ux) {
    uxApi = mountMapUx({ el, ctl, rgba, uiFont: UI, touch, reduced, insets: () => ins, boat, panning: () => !!edgeDir, cardOpen: () => !card.hidden, toWorld: (px, py) => visView().toWorld(px, py), points: () => drawn.pois,
      ink: () => CREAM, halo: () => NAVY, hover: () => {}, redraw: () => { refreshRows(); dirty = true; }, whereTo,
      // Sightings: her notes alone; one out of view is glided to (no card: a note is not a point)
      showNotes: () => { refreshRows(); dirty = true; const t = notes[0]; if (!t) return; const q = visView().toPx(t.x, t.z, [0, 0]); if (q[0] < ins.left + 40 || q[0] > W - ins.right - 40 || q[1] < 60 || q[1] > H - 60) { following = false; glide({ ...centreFor(t.x, t.z, view.mpp, ins), mpp: view.mpp }, CHART_TIMING.focusS); } },
      closeCard: () => closeCard(), legendMark }, ux);   // legendMark: the layers switch's icons: each kind's mark as the chart draws it
    uxApi.setPills?.(lens.pills);
    uxApi.setInset(ins.left);
    if (ux.wake) { let ver = -1; uxTimer = setInterval(() => { if (shown && ux.wake.version !== ver) { ver = ux.wake.version; dirty = true; } }, 1000); }
  }
  refreshRows();

  // a legend row's mark at (x, y) on a small canvas, in the chart's own drawing (navy disc, cream ink, amber for you)
  function legendMark(g, id, x, y) {
    const I = (a) => rgba(NAVY, a), A = (a) => rgba([196, 128, 20], a), bg = SAND, row = { id: 'lg', x: 0, z: 0 };   // on the legend's paper: navy ink, the amber darkened to read on it
    g.save();
    if (id === 'you-sloop') { g.translate(x, y); sloopPath(g, 1.15); g.strokeStyle = rgba(NAVY, 0.85); g.lineWidth = 3.4; g.stroke(); g.fillStyle = A(0.3); g.fill(); g.strokeStyle = A(1); g.lineWidth = 1.5; g.stroke(); }
    else if (id === 'you-tessie') { g.translate(x, y); drawTessieTop(g, 1.15, NAVY, (a) => rgba(TOKENS.amber, a)); }
    else if (id === 'seen') {   // the note's mark: the small cross and its dashed hairline (the row's words are in the note's italic)
      g.lineCap = 'round'; g.strokeStyle = rgba(NAVY, 0.85); g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(x - 7.6, y + 2.4); g.lineTo(x - 2.4, y + 7.6); g.moveTo(x - 2.4, y + 2.4); g.lineTo(x - 7.6, y + 7.6); g.stroke();
      g.setLineDash([2, 2.5]); g.beginPath(); g.moveTo(x - 1, y + 1); g.lineTo(x + 8, y - 8); g.stroke(); g.setLineDash([]);
    }
    else if (id === 'depth') {   // Depth: a contour's bends, the keel line dotted over a solid one
      g.lineCap = 'round'; g.lineWidth = 1.3; g.strokeStyle = rgba(NAVY, 0.9);
      g.beginPath(); g.moveTo(x - 9, y + 5); g.bezierCurveTo(x - 5, y - 1, x + 1, y + 7, x + 9, y + 1); g.stroke();
      g.setLineDash([0.1, 3]); g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 9, y - 2); g.bezierCurveTo(x - 5, y - 8, x + 1, y, x + 9, y - 6); g.stroke(); g.setLineDash([]);
    }
    else if (id === 'marks') {   // Marks: the lateral buoy's leaning body on its ring
      g.fillStyle = rgba(NAVY, 0.95); g.beginPath(); g.moveTo(x - 2, y + 7); g.lineTo(x + 3, y - 8); g.lineTo(x + 6.5, y - 6.6); g.lineTo(x + 1.6, y + 7.4); g.closePath(); g.fill();
      g.strokeStyle = rgba(NAVY, 0.95); g.lineWidth = 1.4; g.beginPath(); g.arc(x - 3, y + 7.5, 2.6, 0, Math.PI * 2); g.stroke();
    }
    else {
      const kind = id === 'dive' ? 'birthplace' : id, was = lens;
      if (id === 'dive') lens = LENSES.tessie; else if (id === 'birthplace') lens = LENSES.sail;
      drawPoi(g, { ...row, kind, r: 0, ref: 'boat', heading: 0, colour: 'green', no: 1 }, x, y, I, A, bg, false);
      lens = was;
    }
    g.restore();
  }

  const api = {
    el,
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type)?.delete(fn); },
    focus(id) {
      refreshRows();
      const r = rowById(id);
      if (!r) return false;
      following = false;
      const mpp = Math.min(view.mpp, r.zoomClass === 'C' ? 2.4 : r.zoomClass === 'B' ? 5 : view.mpp);
      glide({ ...centreFor(r.x, r.z, mpp, ins), mpp }, CHART_TIMING.focusS);
      openCard(r);
      return true;
    },
    layersEsc: () => !!uxApi?.escape?.(),   // the layers switch takes Esc first when it has focus and a layer lit (mapScreen.js escTaken)
    select(id) { if (id == null) { closeCard(); return true; } refreshRows(); const r = rowById(id); if (!r) return false; openCard(r); return true; },
    setView({ center = null, mpp = null, animate = true, duration = null, smoothing = null } = {}) {   // duration: seconds of the glide (default 0.25; the entrance's zoom-in is 0.9); smoothing: the ground's filtering while it glides
      following = false;
      const to = { cx: center?.x ?? view.cx, cz: center?.z ?? view.cz, mpp: mpp ?? view.mpp };
      if (animate) glide(to, duration ?? CHART_TIMING.zoomS, smoothing); else setViewNow(to);
    },
    setOwnBoat(on) { ownBoat = !!on; dirty = true; },
    // the activity's lens (chartLenses.js): its pins, pills, mark and verb; the map screen glides to its frame
    setLens(l) {
      const next = l ?? LENSES.sail; if (next === lens) return;
      lens = next; closeCard(); if (!lens.routes) hideHint(); uxApi?.setPills?.(lens.pills); refreshRows(); dirty = true;   // her lens: Sail's one-time line ('Click the water to sail there') goes with Sail's lens
      rc.title = lens.glyph === 'tessie' ? 'Back to Tessie (Home)' : 'Back to the boat (Home)'; rc.setAttribute('aria-label', lens.glyph === 'tessie' ? 'Back to Tessie' : 'Back to the boat');
    },
    get lens() { return lens; },
    setGlass(a = 1) { glass = clamp(+a || 0, 0.5, 1); el.toggleAttribute('data-glass', glass < 1); dirty = true; },   // the ground at this opacity (the host's CSS blurs the lake behind it)
    get following() { return following; },
    recentre,
    show,
    setMode(m) { curMode = m; refreshRows(); closeCard(); if (m !== 'entrance') pendingDest = null; dirty = true; },
    carryDest(d) { pendingDest = d && Number.isFinite(d.x) ? { id: null, x: d.x, z: d.z, name: d.name ?? '' } : null; },   // carried across a start's reload (mapScreen.js)
    peekDest() { return pendingDest ? { x: pendingDest.x, z: pendingDest.z, name: pendingDest.name } : null; },
    takeDest() { const d = pendingDest; pendingDest = null; return d ? { x: d.x, z: d.z, name: d.name } : null; },   // the entrance's pending destination, once: the map screen's Sail here when she is in play
    setSize(s) { size = s; S = SIZES[s] ?? SIZES.play; view = clampView(view, { w: W, h: H, size, insets: freeIns(), pan: PAN }); dirty = true; },
    setInsets(o = {}) { ins = { ...ins, ...o }; uxApi?.setInset(ins.left); dirty = true; },
    get ux() { return uxApi; },
    resize() { layout(); placeCard(); dirty = true; },
    runAction: (id) => runAction(rowById(id) ?? rowById(selId)),
    // what the map shows that the boat's words must not cover: each shown name's box and each point's mark, in client px [x0, y0, x1, y1]
    // (built only when asked: the map boat's layer reads it a frame, the draw never does)
    marks() {
      const out = [], r = cv.getBoundingClientRect(), ox = r.left, oy = r.top;
      for (const L of drawn.lay) {
        if (!L.shown || !Number.isFinite(L.x) || (alphas.get(L.id) ?? 0) < 0.3) continue;
        const n = drawn.nById.get(L.id), al = L.align ?? n?.align, x0 = al === 'left' ? 0 : al === 'right' ? -L.w : -L.w / 2, a = ((n?.angle ?? 0) * Math.PI) / 180;
        const cs = Math.cos(a), sn = Math.sin(a);
        let mx0 = Infinity, my0 = Infinity, mx1 = -Infinity, my1 = -Infinity;
        for (const [px, py] of [[x0, -L.h / 2], [x0 + L.w, -L.h / 2], [x0, L.h / 2], [x0 + L.w, L.h / 2]]) {
          const qx = L.x + px * cs - py * sn, qy = L.y + px * sn + py * cs;
          mx0 = Math.min(mx0, qx); my0 = Math.min(my0, qy); mx1 = Math.max(mx1, qx); my1 = Math.max(my1, qy);
        }
        out.push([ox + mx0, oy + my0, ox + mx1, oy + my1]);
      }
      for (const p of drawn.pois) out.push([ox + p.px - 9, oy + p.py - 9, ox + p.px + 9, oy + p.py + 9]);
      return out;
    },
    boatMark: (b) => boatMark(b),   // the boat as the chart draws her (past the paper: at its edge); the map's boat layer reads it
    toClient(x, z) { const r = cv.getBoundingClientRect(), q = visView().toPx(x, z); return { x: r.left + q[0], y: r.top + q[1] }; },
    get shown() { return shown; },
    openWater: (x, z) => { const q = visView().toPx(x, z); return openWater(q[0], q[1]); },   // a test's and a probe's way to the water card
    get state() {
      return { lens: lens.id, overview: size !== 'play' && view.mpp > OVERVIEW_MPP, legend: null, notes: drawn.notes.map((t) => ({ ...t })), pendingDest: pendingDest ? { ...pendingDest } : null, water: waterRow ? { x: +waterRow.x.toFixed(1), z: +waterRow.z.toFixed(1), actions: [...waterRow.actions] } : null, size, mode: curMode, view: { ...view }, following, hover, focus: focusId, selected: selId, card: card.hidden ? null : { name: cardT.textContent, action: cardGo.hidden ? null : cardGo.textContent, say: cardSay.textContent },
        ground: drawn.ground, sheets: [...drawn.sheets], sheetsLoaded: Object.keys(SHEETS).filter((id) => !!sheetImgs[id]), wide: { tier: wideTier, fetched: !!wideImg, at: wideAt, drawn: drawn.wide, bytes: wideBake?.bytes ?? 0, stateLine: drawn.stateLine, pistes: { on: pistesOn, asked: pistesAsked, loaded: !!pistes, drawn: pistesDrawn, patches: Object.keys(patchImgs), patchesDrawn: drawn.patches ?? 0 }, seams: drawn.seams ?? 0, names: drawn.labels.filter((l) => l.id.startsWith('f-') && l.shown).map((l) => l.id) }, live: !!live, pois: drawn.pois.map((p) => ({ ...p })), labels: drawn.labels.map((l) => ({ ...l })), w: W, h: H, insets: { ...ins }, zoom: zoomRange(W, H, size, undefined, freeIns()),
        edge: { on: !!edgePan() && !touch(), dir: edgeDir, armed: edge.armed, pointer: ptrAt ? { ...ptrAt } : null, out: ptrOut ? { ...ptrOut } : null } };
    },
    stats() {
      const a = [...stats.ms].sort((x, y) => x - y), pct = (p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);
      return { navLine: drawn.navLine, routeLine: drawn.routeLine, draws: stats.draws, groundDraws: stats.groundDraws, drawMsMean: +(a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)).toFixed(3), drawMsP95: +pct(0.95).toFixed(3), drawMsMax: +stats.max.toFixed(3), touchReadsMax: stats.touchMax, touchReads: stats.touchSum, smoothing: stats.smoothing,
        inkSamples: stats.inkSamples, groundMsMax: +Math.max(0, ...stats.groundMs).toFixed(2), groundMsLast: +(stats.groundMs.at(-1) ?? 0).toFixed(2), numMsMean: +(stats.numMs.reduce((s, x) => s + x, 0) / Math.max(1, stats.numMs.length)).toFixed(3), numMsMax: +Math.max(0, ...stats.numMs).toFixed(3), sailorMsMax: +Math.max(0, ...stats.sailorMs).toFixed(2), sailorMsLast: +(stats.sailorMs.at(-1) ?? 0).toFixed(2), sailor: { asked: sailorStore.asked, loaded: !!sailorStore.data, bytes: sailorStore.bytes, layers: sailorLayers(), work: stats.sailorWork, soundStamps: stats.soundStamps, soundStampsMax: stats.soundStampsMax }, bake: { ms: +bakeMs.ms.toFixed(1), slices: bakeMs.slices, maxSliceMs: +bakeMs.maxSliceMs.toFixed(2) } };
    },
    destroy() {
      destroyed = true; show(false);
      el.removeEventListener('keydown', onKey); globalThis.removeEventListener?.('keydown', onPanDown, true); globalThis.removeEventListener?.('keyup', onPanUp, true); globalThis.removeEventListener?.('blur', onBlur); globalThis.removeEventListener?.('pointermove', onWinMove, true); globalThis.document?.removeEventListener?.('pointerout', onWinOut, true); globalThis.removeEventListener?.('pointerover', onBack, true); globalThis.removeEventListener?.('pointerdown', onBack, true); globalThis.removeEventListener?.('keydown', onEsc, true); globalThis.document?.removeEventListener?.('visibilitychange', onVis);
      clearInterval(uxTimer); uxApi?.destroy(); cv.remove(); card.remove(); rc.remove(); el.classList.remove('lkc'); el.removeAttribute('tabindex'); listeners.clear();
    },
  };
  return api;
}
