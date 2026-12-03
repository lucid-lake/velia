// The July 4th show's launch site (owner, 2026-11-18, after the A/B: "B at 1,000 m outside the mouth, plus the fireworks
// scene starting with the boat facing the mouth"). One URL row tunes the distance (v2/engine/flags.js fwsited):
//   mouth  the two barges out on the big lake, fwsited m (1,000 by default) past the mouth on the bay's axis: the
//          line from the start through the channel's lake end (v2/terrain/channel.js), so the start looks out through the
//          mouth at them. Each barge's long axis square to that line, the pair SPREAD_M apart across it (the line between
//          them); the patrol boats on the start's side. Clear of the channel and its marks (> 900 m at 1,000 m)
// The fireworks scene faces the show (owner, 2026-11-18): a Sail page opened in the show's window, or a cut (the Fireworks
// pick) landing in it, turns the boat to face the barges where she is (from the start: about 60°, the mouth dead ahead), so
// the show is in the default Boat view from the first second. Cheat on where, not on motion: the turn is part of the cut.
// Pure (no DOM): the plug-in (living/fireworksPlugin.js), main.js, the tools (tools/fireworks/site_*.mjs), the tests.
//   fireworksSite(flags) → { id, d, barges, centre: [x, z], toward: [x, z] }
//   inShowScene(hour, pinned) → true inside the show's window (a minute before the first shell to the show's end)
//   facingShow(site, x, z) → the heading (deg) from (x, z) to the show's middle
//   showStartHeading(site, x, z, windFromDeg) → the heading the fireworks scene gives the boat (facing the show, SHOW_VIEW.offsetDeg off)
import { SHOW_START_HOUR, SHOW_LENGTH } from '../../src/fireworks/show.js';
const SHOW_GAME_RATE = 4;   // show s a game s (sim/fireworks.js SHOW_GAME_RATE; not imported: this module stays free of the show's code)
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { CHANNEL } from '../terrain/channel.js';
import { lonLatToWorld } from '../../src/sim/geo.js';
import { MARINA_ROUTE } from './sailOut.js';
import { regionsOf } from './regions.js';

export const SITE = Object.freeze({ dDefault: 1000, dMin: 300, dMax: 2500, spreadM: 160 });
export const SCENE = Object.freeze({ preS: 60, postS: 120, gameRate: 4 });   // v1's window: 4 game s a show s (sim/fireworks.js showTimeAt)

function mouthBarges(d = SITE.dDefault, { start = CURRENT_WATERS.start, pts = CHANNEL.pts, spreadM = SITE.spreadM } = {}) {
  const S = [start.x, start.z], E = pts.at(-1);
  const dx = E[0] - S[0], dz = E[1] - S[1], L = Math.hypot(dx, dz), u = [dx / L, dz / L];
  const c = [E[0] + u[0] * d, E[1] + u[1] * d];
  const bearing = ((Math.atan2(u[0], -u[1]) * 180 / Math.PI) + 360) % 360, a = bearing * Math.PI / 180;
  const axis = [Math.cos(a), Math.sin(a)];   // the viewer's right (stage.js bargesWorld's convention)
  return [-1, 1].map((s) => {
    const x = c[0] + axis[0] * s * spreadM / 2, z = c[1] + axis[1] * s * spreadM / 2;
    return { x, z, axis, bearing, d: Math.hypot(x - S[0], z - S[1]), toward: S };
  });
}

export function fireworksSite(flags = {}) {
  const raw = Number.isFinite(flags.fwsited) ? flags.fwsited : SITE.dDefault;
  const d = Math.min(SITE.dMax, Math.max(SITE.dMin, raw));
  const barges = mouthBarges(d);
  const centre = [barges.reduce((s, b) => s + b.x, 0) / barges.length, barges.reduce((s, b) => s + b.z, 0) / barges.length];
  const st = CURRENT_WATERS.start;
  return { id: 'mouth', d, barges, centre, toward: [st.x, st.z] };
}

// the show's window on the day clock: from a minute (show s) before the first shell to two after the finale (v1's 4 game s a
// show s); pinned (?fwt): always
export function inShowScene(hour, pinned = false) {
  if (pinned) return true;
  if (hour == null || !Number.isFinite(hour)) return false;
  const h = ((hour % 24) + 24) % 24, t = ((h - SHOW_START_HOUR) * 3600) / SCENE.gameRate;
  return t >= -SCENE.preS && t < SHOW_LENGTH + SCENE.postS;
}
export const facingShow = (site, x, z) => ((Math.atan2(site.centre[0] - x, -(site.centre[1] - z)) * 180 / Math.PI) + 360) % 360;

// The show beside the mast (owner, 2026-11-18, filming the week-3 video: "the mast and mainsail sit dead in front of the show and
// hide its middle"): the fireworks scene turns her to face the show SHOW_VIEW.offsetDeg off, so in the default Boat view (the
// follow camera dead astern) the bursts stand clear to one side of the mast with the boat in frame. To starboard by default (the show
// on her port bow: from the start about 77.5°, the show left of the mast; 18°: the finale's 550 px spread stays in frame, clear of the mast, the shoal off the start further ahead that way); the other
// side when that heading is within SHOW_VIEW.ironsDeg of the wind and the other is not (never a start in irons: either side under
// it, the one further off the wind). windFromDeg: the true wind's direction (from) at her place; null keeps starboard
export const SHOW_VIEW = Object.freeze({ offsetDeg: 18, ironsDeg: 50 });
const offWind = (h, from) => Math.abs(((h - from + 540) % 360) - 180);
export function showStartHeading(site, x, z, windFromDeg = null) {
  const f = facingShow(site, x, z), wrap = (h) => ((h % 360) + 360) % 360;
  const a = wrap(f + SHOW_VIEW.offsetDeg), b = wrap(f - SHOW_VIEW.offsetDeg);
  if (windFromDeg == null || !Number.isFinite(windFromDeg)) return a;
  const ta = offWind(a, windFromDeg), tb = offWind(b, windFromDeg);
  if (ta >= SHOW_VIEW.ironsDeg || ta >= tb) return a;
  return b;
}

// The show's own start in deep water (fix/v2-fireworks-view-clouds, round 2; coordinator 2026-11-18: "start the show in deep water
// rather than hold the shoal assist off"): the general start (1200, −1050) looks at the show over the 1–3 m shelf toward the mouth,
// so the shoal assist bore her away from it about 10 s in. A page opened in the show's window (Sail, no ?start) starts here instead,
// 437 m north-west of the start, past the mouth's site only: 16.6 m or more for 500 m ahead along the show heading (77.4°: the show's
// first 60 s at Sail's 2x game speed is about 370 m, plus the assist's 8 s look ahead) and 9.6 m (8 m under the 1.6 m keel) for 60 m
// all round; both barges' bursts at 150 and 300 m clear of the land and the island (renders/fireworks-view/search.mjs, the
// occluder's own rays); the show 1.96 km off (was 1.65; a spot 230 m out met 300 m ahead but reached 6 m by 60 s). The bay's old
// site keeps the start. The Fireworks pick still turns her where she is (no move)
export const SHOW_START = Object.freeze({ x: 825, z: -825 });
export const showStartPose = (site) => (site?.id === 'mouth' ? { x: SHOW_START.x, z: SHOW_START.z } : null);

// South Lake's own July 4th show ("Lights on the Lake", the real one: barges anchored off Stateline, about 21:45 to 22:05;
// Visit Lake Tahoe's listing and South Tahoe Now, 2018-07-05 and 2023-05-16), the second site beside the mouth's. No public
// source gives the barges' coordinates, so the middle is on the California-Nevada line's run into the lake, 38.9700 N,
// 119.9557 W: about 450 m off Lakeside Beach and Edgewood's shore (over the 256 m a 12" shell keeps from a crowd, NFPA
// 1123's 70 ft an inch), both barges in 11.6 m or more of water (the props 8.6 m or more) on the south shelf, where it
// starts to drop; about 1.25 km from Lakeside Marina's mouth on 344 deg, 590 m or more from the marina's way out and 600 m or
// more from the paddle-wheeler's route. The pair SOUTH.spreadM apart, each barge's
// long axis square to the line from the marina's mouth (its viewer: the patrol boats on that side). Its own seed and a
// start SOUTH.offsetS show s after the mouth's (15 show s is 21:45 on the day clock's 4 game s a show s: the real show's
// 21:45), so the two never burst in step and their finales do not land together.
//   southSite() → { id: 'south', barges, centre, toward, offsetS, seedOffset }
//   fireworksSites(flags) → [the mouth's site, South Lake's (unless ?fwsouth=0)]: the plug-in's sites, in barge order
export const SOUTH = Object.freeze({ lat: 38.9700, lon: -119.9557, spreadM: 160, offsetS: 15, seedOffset: 50000 });
export function southSite({ S = SOUTH, from = MARINA_ROUTE.entrance } = {}) {
  const c = lonLatToWorld(S.lon, S.lat);
  const dx = c[0] - from[0], dz = c[1] - from[1], L = Math.hypot(dx, dz);
  const bearing = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360, a = bearing * Math.PI / 180;
  const axis = [Math.cos(a), Math.sin(a)];   // the viewer's right, as the mouth's
  const toward = [from[0], from[1]];
  const barges = [-1, 1].map((s) => {
    const x = c[0] + axis[0] * s * S.spreadM / 2, z = c[1] + axis[1] * s * S.spreadM / 2;
    return { x, z, axis, bearing, d: Math.hypot(x - from[0], z - from[1]), toward };
  });
  return { id: 'south', d: L, bearing, barges, centre: [c[0], c[1]], toward, offsetS: S.offsetS, seedOffset: S.seedOffset };
}
// each show's crowd (its cheer and murmur: src/fireworks/sound.js crowd), [x, y, z] on its own shore
export const MOUTH_CROWD = null;   // the mouth's: sound.js CHEER.pos (the state park's beach), filled by the plug-in
export const SOUTH_CROWD = Object.freeze([12990, 2, -1350]);   // Lakeside Beach by Stateline

// The north shore's July 4th shows, as data and placement, each on its own barge off its own beach. Public sources
// name the beach but no coordinates and no barge count beyond "a barge", so each barge is put at the nearest water at least 200 m
// off the beach (the lake file's grids; the 12" shell's distance from a crowd is 256 m), in 5 m of water or more off Tahoe City's
// shallow shelf and 10 m or more elsewhere:
//   Tahoe City     the Tahoe City Downtown Association's show off Commons Beach, 21:30 (held 2026; a 2022 drone show was grounded
//                  by wind); watched from Commons Beach, the Lakeside Trail and the state recreation area
//   Incline        the Incline Village show off Incline and Ski beaches (the 2025 barge sank the night before; 2026 unconfirmed)
// The game runs all of them on the same evening, each at its real start on the day clock (start: startOffsetS turns it into show s,
// negative before the clock's own 21:44). A north show plays only where the map holds it (siteInMap: a region
// of the region table covers its barges), or with ?fwnorth=1 (forced: the tests and the evidence); ?fwnorth=0 never.
export const NORTH_SHOWS = Object.freeze([
  Object.freeze({ id: 'tahoe-city', name: 'Tahoe City', lat: 39.1642, lon: -120.1386, crowd: Object.freeze([-3572, 2, -23796]), start: '21:30', status: 'held', seedOffset: 60000 }),
  Object.freeze({ id: 'incline', name: 'Incline Village', lat: 39.2377, lon: -119.9491, crowd: Object.freeze([13207, 2, -31689]), start: '21:30', status: 'unconfirmed', seedOffset: 80000 }),
]);
// Kings Beach (listed "no event" for 2026) is not a current show, so it is not here
// a show's own clock: its real start on the day clock as show s from the show clock's 21:44 (4 game s a show s: SHOW_GAME_RATE), so
// 21:45 is 15 and 21:30 is -210: a show that starts before the clock's own plays out in the clock's pre-window
export function startOffsetS(start) {
  const [h, m] = String(start).split(':').map(Number);
  return Math.round(((h + m / 60 - SHOW_START_HOUR) * 3600) / SHOW_GAME_RATE);
}
// a show's start as the day clock's words ("21:45")
export const startWords = (site) => site.start ?? '21:44';
// The fireworks' places on the chart: one per show, at its barges' middle, with the note's words (the real start time)
export const showPlaces = (sites) => sites.map((s) => ({ id: s.id, x: s.centre[0], z: s.centre[1], text: `Fireworks \u00b7 4 Jul, ${startWords(s)}` }));
// one barge, its long axis square to the line from its beach (the crowd), the patrol boats on the beach's side
export function northSite(row) {
  const [x, z] = lonLatToWorld(row.lon, row.lat), from = [row.crowd[0], row.crowd[2]];
  const dx = x - from[0], dz = z - from[1], bearing = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360, a = bearing * Math.PI / 180;
  const axis = [Math.cos(a), Math.sin(a)], toward = from;
  return { id: row.id, name: row.name, d: Math.hypot(dx, dz), bearing, barges: [{ x, z, axis, bearing, d: Math.hypot(dx, dz), toward }], centre: [x, z], toward,
    offsetS: startOffsetS(row.start), seedOffset: row.seedOffset, crowd: row.crowd, start: row.start, status: row.status, north: true };
}
// the map holds a point when a region of the region table (src/waters/<id>.json regions: the traffic's circle, centre and radiusM)
// covers it: the birthplace regions are the playable world
export function siteInMap(site, waters = CURRENT_WATERS) {
  const regions = regionsOf(waters);
  return site.barges.every((b) => regions.some((r) => r.centre && r.radiusM && Math.hypot(b.x - r.centre[0], b.z - r.centre[1]) <= r.radiusM));
}
export const northOn = (flags = {}) => (flags.fwnorth === '1' || flags.fwnorth === 1 || flags.fwnorth === true ? 'force' : flags.fwnorth === '0' || flags.fwnorth === 0 || flags.fwnorth === false ? 'off' : 'auto');
export function northSites(flags = {}, waters = CURRENT_WATERS) {
  const mode = northOn(flags);
  if (mode === 'off') return [];
  const all = NORTH_SHOWS.map(northSite);
  return mode === 'force' ? all : all.filter((s) => siteInMap(s, waters));
}
export function fireworksSites(flags = {}, { waters = CURRENT_WATERS } = {}) {
  const mouth = { ...fireworksSite(flags), offsetS: 0, seedOffset: 0, crowd: MOUTH_CROWD, start: '21:44' };
  for (const b of mouth.barges) b.toward ??= mouth.toward;
  const south = flags.fwsouth === false ? [] : [{ ...southSite(), crowd: SOUTH_CROWD, start: '21:45' }];
  return [mouth, ...south, ...northSites(flags, waters)];
}
// the nearest show to (x, z): the Fireworks pick's facing, Cruise's aim
export const nearestSite = (sites, x, z) => sites.reduce((m, s) => { const d = Math.hypot(s.centre[0] - x, s.centre[1] - z); return d < m.d ? { s, d } : m; }, { s: sites[0], d: Infinity });

// The paddle-wheeler's fireworks cruise (the real excursion boats run July 4th fireworks cruises: the M.S. Dixie II from Zephyr
// Cove 19:00-22:00, others from the south shore's marinas): on the show's evening she leaves her route and holds on the lake side of
// South Lake's barges, PADDLE_CRUISE.holdM off their middle on holdDeg (true), facing the show, clear of the spectators' fleet ring,
// the barges' fallout ring and the marina's way out; back on her route after. Her evening: the barges' (20:30-23:30 on the day clock).
export const PADDLE_CRUISE = Object.freeze({ holdM: 1150, holdDeg: 330, hours: Object.freeze([20.5, 23.5]) });
export function paddleHold(site = southSite(), C = PADDLE_CRUISE) {
  const a = C.holdDeg * Math.PI / 180, x = site.centre[0] + Math.sin(a) * C.holdM, z = site.centre[1] - Math.cos(a) * C.holdM;
  return { x, z, headingDeg: facingShow(site, x, z) };
}
export const paddleCruiseOn = (hour, C = PADDLE_CRUISE) => Number.isFinite(hour) && ((hour % 24) + 24) % 24 > C.hours[0] && ((hour % 24) + 24) % 24 < C.hours[1];
