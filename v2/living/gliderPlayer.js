// The glider as the played thing (the seam: engine/player.js), in its own chunk (living/gliderPlay.js). Launch puts you aloft
// beside a working thermal near your start (the sailplane: at the tow's release over the lake, sim/glider/launch.js; in the arcade near
// Lake Tahoe Airport, lined up on its runway for the winch, sim/glider/airfield.js: R or Space, or a tap, from the second launch on
// starts already flying at the release); you fly the craft
// picked on the menu card (a hang glider, a paraglider or a sailplane: one flight model, sim/glider/flight.js, a row of
// sim/glider/polars.js each; the paraglider's pilot swings under its canopy, sim/glider/swing.js; the sailplane comes to rest on a
// wingtip) through the air
// (sim/glider/lift.js, sim/thermals.js); the camera is one of the craft's views, cycled by C (sim/gliderCam.js); a landing ends
// calmly with the end card ("Landed", Launch one press away); a crash (the crowns, the ground too fast, fast water, a low stall:
// sim/glider/landing.js) shows its hit (the jointed craft and pilot moving: sim/glider/tumble.js), a slow side replay with its word and the pilot's wave (living/gliderCrash.js), then the card
// with Try again; R (Space or Enter there, the pad's A) puts you back aloft 5 s before it on the same line (sim/glider/retry.js; any
// other key or the pad's B skips the replay); the keys panel (ui/keyHelp.js) steps aside from the contact until the card goes (data-glider-show);
// T takes you back to the boat at any time.
//   const G = createGliderPlayer(ctx)   ctx (from living/plugins/glider.js): { B, height(x, z), windField, windT(), aloft(), wave(), waveDay(), hour(),
//     glideHour(h, s), sunAt(h), towns, sites (regions.js gliderSitesOf: the authored launches and landing fields), seed, render,
//     veil(op, s), dark() (the veil is down), services(), reduced(), headless, aspect(), screenH(), birds(), heli(), openMenu(), card(), wheelOpen(), played(), touch(),
//     pad(), craft(), setCraft(id), pro(), forest(), roofAt(x, z), audio(), gusts(), startCarried(), smoke(), smokePick(), setSmoke(on), film }
//     film: a film take's page (?filmcam=1): G.film(pose), G.marks(on) and G.lowPass(m) are honoured.   pro: the Sim flight is picked (the real polar,
//     flight.js; the menu card's and the craft menu's Arcade · Sim, Setup's proMode), read at each Launch and each Try again: a pick in flight is
//     said once on the skipper's line and flown from the next; off (or absent), the arcade (sim/glider/arcade.js)   wave: the wave day's weight 0..1 (sim/weatherWind.js: the lee waves
//     the air reads, eased in); waveDay: Wave is the weather (the sailplane's tow into the wave, the height tape's top); gusts: the drawn gusts'
//     uniform (render/gustDraw.js) or null; touch: the flying finger is on (feature gliderTouch); pad: the first standard-mapping gamepad or null; craft: the
//     picked craft's id (a POLARS row; else the hang glider), read at each Launch, and a change picked on the menu card relaunches when it closes; setCraft
//     saves a craft picked on the end card (the settings' glider) for the Launch it starts; forest: render/forest.js (its trees read back for the
//     crowns a wing meets: sim/glider/canopyTop.js) or null; roofAt: the roofs' top there (render/buildings.js; the replay's tripod stays
//     over them) or −Infinity; audio: the page's sound door (the crash's voices) or null; startCarried: the start a reload carried the glider
//     to (main.js reloadForPick), or null; smoke: the wingtip smoke's drawing (render/wingSmoke.js) or null; smokePick: G's choice kept
//     on this device (true, or false: off until a player turns it on, in a course too); setSmoke saves G's choice; winchedOnce,
//     setWinched: the winch launch seen once (kept); airfield(line, winch): the airfield's props for the runway in use, winch: a winch launch (render/airfieldParts.js)
//   the seam's members: active, swap(entry), back({ cut }), camera(dt, c, orbit), step(dt), pose(), view(), beds(); entering: an entry waits
//   G.views, G.setView(id)   the top bar's camera ▾ while you fly: [[id, word, icon]] (the flown craft's views) and a pick, under the dip as C
//   G.again(other)   the end card's Launch: a fresh Launch under the veil, in the craft other (an id, saved by setCraft) when given
//   G.fromStart(id)  a start picked in flight (the chart's Launch here, the menu card's Start row: ui/chart/chartLenses.js): once the card
//                    closes, under one veil, the boat moved to that start (the birthplace service's move; another level's start reloads into
//                    it, the glider carried: main.js reloadForPick) and a fresh Launch from that start's own launch in the craft picked
//                    (sim/glider/launch.js others: never a neighbouring start's slope); each Launch after it flies from there until T,
//                    which goes back to the boat at that start
//   G.retry()        Try again: back aloft on the line, 5 s before the end (sim/glider/retry.js), under a quick veil; in the flight picked
//                    now (Arcade or Sim), from the same point
//   G.flight         the flight flown: 'pro' (Sim) or 'arcade' (the keys panel's rows), null on the ground
//   G.surface(x, z)  the crowns, the ground or the lake there (m above the lake: the surface a wing meets)
//   G.sky()          the cumulus over the strong thermals round the craft while it flies (sim/thermalClouds.js; render/clouds.js air), or null
//   G.stats()   the flight, the air, the camera (the page hook, the tests, the captures; shown: where the wing was last drawn, or null;
//               eye: the last view's lens; wind: the air's horizontal wind at the craft [x, z] m/s; hour: the page's hour; craft: its
//               place, heading and bank (deg), airspeed and climb (m/s), path (the flight path's angle, deg up), agl (the feet over
//               the surface, m) and vario (the dial's, m/s)); its state
//               'launch' while an entry waits (the pipelines, the trees) or its launch is still
//               searched under the veil (no wing yet), 'winch' lined up or under the winch (winch: its state, its height over the
//               ground, the runway; held while the veil is down), else the landing's (sim/glider/landing.js)
// The flight steps in fixed 1/60 s ticks on real seconds, interpolated for the camera and the draw; the camera reads the pose of
// the last frame carried forward (placeCamera runs before the step). Every cut of the view (the entry, the exit, a relaunch, a change
// of view) happens under the veil: the keys are yours at once, the camera holds where it was until the screen is dark, and the veil lifts
// on the step after the cut, so the first frame it shows is the new view's (an entry the switch has already veiled cuts at once). Keys: A/D or ←/→ bank (a roll-rate command: let go above 10°
// and the turn holds), W/S or ↑/↓ faster and slower, C the next view, G the wingtip smoke on or off; near the ground a held S flares. A gamepad: the left stick flies,
// the right stick looks, Y the next view, Menu the menu card, d-pad up is T. A tablet (feature gliderTouch): a finger on the canvas's
// right half flies the bar (sideways banks, up is faster, down near the ground flares), a ring under it while it is down; the left half
// looks as ever. Keys, pad and finger add up (sim/gliderInput.js). While the menu card is up or the wheel is open the wing flies hands
// off. Lift shows as the circling eagle and rising motes, and on the flight dials (ui/aircraftDial.js: the moving map top-left, the
// airspeed, climb and height top-right), shown only while you fly.
import * as PRO_FLIGHT from '../sim/glider/flight.js';
import * as ARCADE_FLIGHT from '../sim/glider/arcade.js';
import { rho } from '../sim/glider/flight.js';
import { arcadeSpeeds, ARC } from '../sim/glider/arcade.js';
import { POLARS, steadyGlide, speedsOf, cdOf, G as GRAV } from '../sim/glider/polars.js';
import { createSwing } from '../sim/glider/swing.js';
import { createAir, LIFT, ARCADE_LIFT } from '../sim/glider/lift.js';
import { bestGlide, reachRing, ridgeInto, beachCells, RIDGE_WORKS_MS } from '../sim/glider/chartAir.js';
import { createTrail } from '../sim/trail.js';
import { createThermals } from '../sim/thermals.js';
import { findLaunch, LAUNCH } from '../sim/glider/launch.js';
import { hillNear, rampFor, runAt, releaseOf, HILL } from '../sim/hillLaunch.js';
import { airfieldNear, lineup, createWinch, winchFlight, AIRFIELD } from '../sim/glider/airfield.js';
import { createHandsOff, RIDGE } from '../sim/glider/ridgeLine.js';
import { createSkim } from '../sim/glider/skim.js';
import { createGoals } from '../sim/glider/goals.js';
import { BAY_PLACES } from '../sim/anchorages.js';
import { createLanding, flareStrength } from '../sim/glider/landing.js';
import { createCanopyTop } from '../sim/glider/canopyTop.js';
import { createRetryRing, restore } from '../sim/glider/retry.js';
import { createPoseRing } from '../sim/glider/replay.js';
import { createCrashShow } from './gliderCrash.js';
import { createCrashWord } from '../ui/crashWord.js';
import { createGliderCrashSound } from '../audio/gliderCrashSound.js';
import { createGliderChainSound } from '../audio/gliderChainSound.js';
import { createCover, createKindAt, fieldAt, beachAt } from '../sim/glider/cover.js';
import { createSkipperLoop } from '../sim/glider/skipperLoop.js';
import { createGliderCam, RIGS } from '../sim/gliderCam.js';
import { wingTips, SMOKE } from '../render/wingSmoke.js';
import { createKeyRamp, readGliderPad, touchFly, inFlyZone, mergeHands } from '../sim/gliderInput.js';
import { bayPlaces } from '../sim/birds.js';
import { gliderWind, createCrownSwish } from '../audio/gliderMix.js';
import { endCardModel, createEndCard } from '../ui/endCard.js';
import { mountFlightDials } from '../ui/aircraftDial.js';
import { MOTES_MAX } from '../render/glider.js';
import { CRAFTS, CRAFT_MARKS, flightOf, flightWord } from '../ui/crafts.js';
import { courseOf, nextCourse, goalOf, medalOf } from '../sim/flightCourses.js';
import { startsFor, createRingWatch } from '../sim/glider/startRings.js';
import { createRingNames } from '../ui/startRings.js';
import { createGame, newBest } from '../sim/glider/game.js';
import { createCoursePilot } from '../sim/glider/coursePilot.js';
import { createCourseAir, courseWind, easedAir } from '../sim/glider/courseAir.js';
import { createCourseHud, courseEndModel, bestKey } from '../ui/gliderGame.js';
import { pageFocus } from '../../src/ui/focusStack.js';
import { smooth } from '../../src/sim/core/math.js';
import { THERMAL_CLOUDS, pickClouds } from '../sim/thermalClouds.js';
import coverTable from '../sim/glider/cover.json' with { type: 'json' };

const DT = 1 / 60, DEG = Math.PI / 180, SMOKE_WIND_S = 8;   // the wind's mean the smoke drifts with: low-passed over 8 s
export const GLIDER_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyC', 'KeyR', 'KeyG', 'Space']);   // R: try again (crashKey); G: the wingtip smoke; Space: the arcade's brake
// every other key Sail binds: taken and dropped while you fly (the boat never hears them); T, Esc and H pass to their owners
export const GLIDER_INERT = new Set(['KeyN', 'KeyF', 'KeyY', 'KeyQ', 'KeyE', 'KeyZ', 'KeyX', 'KeyI', 'KeyJ', 'KeyM', 'KeyB', 'KeyP', 'KeyK', 'KeyU',
  'Backquote', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ShiftLeft', 'ShiftRight']);
export const PLAY = Object.freeze({ downS: 2.0, downDeg: 100,   // the paraglider down: its canopy surges on and drops to the ground ahead of the standing pilot over 2 s
  restDeg: 8,   // the sailplane at rest: it leans over the same 2 s onto its right wingtip (the main wheel and a tip on the ground)
  gearBelowM: 15, gearAboveM: 30, gearS: 1.5,   // the sailplane's wheels: down on the ground and for a landing under 15 m over land, up again over 30 m and over water, in 1.5 s
  veilOut: 0.22, veilIn: 0.4, dipOut: 0.15, dipIn: 0.25, uprightBelowM: 40, uprightAboveM: 60, uprightS: 2.5, brakeUprightS: 0.6,
  retryOut: 0.2, retryIn: 0.25, retryFromS: 0.4,   // Try again: dark in 0.2 s, aloft, the veil off in 0.25 s; R from 0.4 s after a crash
  // a course (sim/glider/game.js): a ring run's crash holds on the hit beatS, then the respawn at the last gate under the retry's quick
  // veil (about 1.5 s from the hit to flying); a proximity run's or a landing's end card endS after its crash
  // easeS: a course begun through its start ring flies from the lake's air into its own, and the clock turns to its hour, within the
  // countdown; flyOnS: its end card, the craft still aloft, gives way to free flight again
  course: Object.freeze({ beatS: 0.8, endS: 1.2, easeS: 2.5, flyOnS: 8 }),
  boatFarM: 2000, settleVeilS: 0.8, eagleOverM: 8, pendingS: 8, treesWaitS: 1.5, runOutMs2: 3,
  eagle: Object.freeze({ side: 1, bankDeg: 30, orbitM: 30, leadDeg: 30 }),   // the eagle's circle: clockwise; her 30° circle's time; 30° ahead of her (in her chase view, about 40 m from its camera: the birds' floor)
  motes: Object.freeze({ perThermal: 40, nearM: 450, upM: 40, rise: 0.9, rM: Object.freeze([8, 30]) }),
  // the arcade's lift columns drawn: the motes through 240 m of the column round the eye, out to 60 m from its core, rising at its lift,
  // seen only from in or beside the column: a mote k of its strength within fadeM[0] m of the eye, fading to none at fadeM[1] (a far
  // column's motes would be pale specks on the open sky)
  columns: Object.freeze({ perThermal: 40, upM: 240, rise: 4, rM: Object.freeze([6, 60]), fadeM: Object.freeze([50, 150]), k: 0.6 }) });
// the first flight's lines on the skipper's line (once ever each, ui/leanSkipper.js): how to bank 0.8 s after the launch, how to flare the
// first time below 40 m over land; a finger's words where the flying finger is on
export const TIPS = Object.freeze({
  bank: Object.freeze({ kind: 'tip.glider.bank', keys: 'A and D to bank. Circle where the eagle circles.', touch: 'Drag on the right to bank. Circle where the eagle circles.', afterS: 0.8 }),
  flare: Object.freeze({ kind: 'tip.glider.flare', keys: 'Near the ground, hold S to flare.', touch: 'Near the ground, drag down to flare.', belowM: 40 }),
  // after the first climb of 100 m from a ridge-line or a ramp launch: the trees are the way down to speed
  dive: Object.freeze({ kind: 'tip.glider.dive', keys: 'W to dive. The pines are below.', touch: 'Drag up to dive. The pines are below.', climbM: 100 }),
  // standing on a hill launch's ramp: how to run it (from the first time on, R or Space starts already flying)
  run: Object.freeze({ kind: 'tip.glider.run', keys: 'Run: hold W.', touch: 'Run: drag up.', again: 'Run: hold W. R or Space: already flying.', afterS: 0.8 }),
  // lined up on the runway for the winch, from the second launch on (the first is seen whole)
  winch: Object.freeze({ kind: 'tip.glider.winch', keys: 'R or Space: already flying.', touch: 'Tap: already flying.', afterS: 0.8 }),
  // a course's start ring within reach in free flight, once the bank's line has had its time
  ring: Object.freeze({ kind: 'tip.glider.ring', keys: 'Fly through a ring to start its course.', touch: 'Fly through a ring to start its course.', afterS: 5, withinM: 600 }),
  // the arcade's brake, once the bank's line has had its time (none in Sim: the real wing has no brake)
  brake: Object.freeze({ kind: 'tip.glider.brake', keys: 'Arcade: hold Space to drop.', touch: 'Arcade: hold a second finger down to drop.', afterS: 9 }),
});
// the flight picked in the air (Arcade or Sim): said once a pick, on the skipper's line, as it flies from the next launch or retry
export const modeLine = (id) => `${flightWord(id)} from the next launch or retry.`;
// the views' words and the bar's icons (ui/sail.js: a camera's id, an activity's mark, or the icon's own 24 px paths): the chase shows
// the craft's mark (ui/crafts.js CRAFT_MARKS), the pilot's eye the helm's eye; the top bar's camera ▾ lists the flown craft's rig in its order (viewsOf)
export const VIEW_ROWS = Object.freeze({
  chase: Object.freeze(['Chase', null]),
  eye: Object.freeze(['Pilot', 'helm']),
  tip: Object.freeze(['Wingtip', '<path d="M3.5 7.4 20.5 4.8"/><rect x="2" y="9.2" width="5" height="3.6" rx=".8"/><path d="M7 11h1.8M14 6.4l-2 7.6h4.4Z"/>']),
  front: Object.freeze(['Front', '<path d="M4 10C5.8 6.4 8.6 4.8 12 4.8s6.2 1.6 8 5.2"/><circle cx="12" cy="15" r="2.6"/><path d="M8.8 20.4h6.4"/>']),
  side: Object.freeze(['Side', '<path d="M5 15.6A8 4 0 1 0 8.4 9"/><path d="M8.6 6.2 8.4 9l-2.7.6"/><path d="M9.4 12.4 12 11l2.6 1.4"/>']),
});
export const viewsOf = (craft) => (RIGS[craft] ?? RIGS.hang).views.map((id) => Object.freeze([id, VIEW_ROWS[id][0], VIEW_ROWS[id][1] ?? CRAFT_MARKS[craft] ?? CRAFT_MARKS.hang]));
// the ring under the flying finger: Tessie's tablet stick's look (living/tessiePlayer.js .tp-stick), shown only while the finger is down
const RING = Object.freeze({ r: 60, knob: 28, travel: 46 });
// the arcade's dial (ui/aircraftDial.js craftRow): its floor at the slow end, its top the end of the solid arc and the heavy line (no
// caution band: the top is a cap, not a danger), the face scaled to the top, the flow's thin arc
const arcadeDial = (id) => { const A = arcadeSpeeds(id); return { stallMs: A.floorMs, smoothMs: A.topMs, vneMs: A.topMs, scale: ARCADE_SCALE[id] ?? ARCADE_SCALE.hang, flow: true }; };
const ARCADE_SCALE = Object.freeze({
  para: Object.freeze({ kn: Object.freeze({ max: 80, major: 20, minor: 5 }), kmh: Object.freeze({ max: 160, major: 40, minor: 10 }) }),
  hang: Object.freeze({ kn: Object.freeze({ max: 80, major: 20, minor: 5 }), kmh: Object.freeze({ max: 160, major: 40, minor: 10 }) }),
  sailplane: Object.freeze({ kn: Object.freeze({ max: 140, major: 20, minor: 5 }), kmh: Object.freeze({ max: 260, major: 40, minor: 10 }) }),
});
const RING_CSS = `#lk-gfly{position:fixed;z-index:3;left:0;top:0;width:${2 * RING.r}px;height:${2 * RING.r}px;margin:-${RING.r}px 0 0 -${RING.r}px;border-radius:50%;box-sizing:border-box;
  border:1.5px solid rgb(var(--lk-cream) / .55);background:rgb(var(--lk-brand-navy) / .25);pointer-events:none;opacity:0;transition:opacity 120ms linear}
#lk-gfly[data-on]{opacity:1}
#lk-gfly i{position:absolute;left:${RING.r - RING.knob}px;top:${RING.r - RING.knob}px;width:${2 * RING.knob}px;height:${2 * RING.knob}px;border-radius:50%;background:rgb(var(--lk-cream) / .85)}`;

// A film take's head on a view's eye (?filmcam=1, a pose { head }: tools/film/gliderCam.mjs HeadRig): the eye moved right, up and
// forward (m) in its own frame, then turned yaw (deg, + right), pitch (+ up) and roll (+ the right side down) about itself, its
// lens and its distance to the mark kept. → the eye drawn.
export function filmHead(eye, h) {
  const D = Math.PI / 180, p = eye.pos, t = eye.target, up0 = eye.up ?? [0, 1, 0];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, ka, b, kb) => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const d = len(sub(t, p)) || 1;
  let f = unit(sub(t, p)), r = unit(cross(f, up0)), u = cross(r, f);
  const pos = [0, 1, 2].map((j) => p[j] + r[j] * (h.right ?? 0) + u[j] * (h.up ?? 0) + f[j] * (h.fwd ?? 0));
  const y = (h.yaw ?? 0) * D, x = (h.pitch ?? 0) * D, z = (h.roll ?? 0) * D;
  [f, r] = [mix(f, Math.cos(y), r, Math.sin(y)), mix(r, Math.cos(y), f, -Math.sin(y))];
  [f, u] = [mix(f, Math.cos(x), u, Math.sin(x)), mix(u, Math.cos(x), f, -Math.sin(x))];
  u = mix(u, Math.cos(z), r, Math.sin(z));
  return { ...eye, pos, target: [pos[0] + f[0] * d, pos[1] + f[1] * d, pos[2] + f[2] * d], up: u };
}

export function createGliderPlayer(ctx) {
  const { B, height } = ctx;
  // the craft: the one picked (ctx.craft(): the menu card's craft row, the settings' glider), read at each Launch; a flight keeps its own
  let polar = POLARS.hang;
  const pick = () => { const id = ctx.craft?.(); return POLARS[id] ? id : 'hang'; };
  const groundY = (x, z) => Math.max(0, height(x, z));
  const cover = createCover(coverTable), sites = ctx.sites ?? null, groundKindAt = createKindAt({ height, cover, fields: sites?.fields });
  // a roof is a town's (render/buildings.js roofAt): the settle guard fades the wing out before it, as over a town's cover
  const kindAt = (x, z) => ((ctx.roofAt?.(x, z) ?? -Infinity) > Math.max(0, height(x, z)) + 1 ? 'town' : groundKindAt(x, z));
  const thermals = createThermals({ seed: ctx.seed ?? 1, height, anchors: bayPlaces({ heightAt: height }, ctx.seed ?? 1).thermals });
  let tReal = 0;
  const waveW = () => ctx.wave?.() ?? 0;
  // the two flights behind one seam: PRO's real polar in its real air, else the arcade's (sim/glider/arcade.js) in the arcade's air
  // (lift columns, a stronger ridge, a third of the gusts: lift.js ARCADE_LIFT); ctx.pro() is read at each Launch and flown on from there
  const airOf = (L) => createAir({ windField: ctx.windField, windT: ctx.windT, aloft: ctx.aloft, height, thermals, sun: () => ctx.sunAt(ctx.hour()), hour: ctx.hour, tReal: () => tReal, seed: ctx.seed ?? 1, wave: waveW, L });
  const airs = { pro: airOf(LIFT), arcade: airOf(ARCADE_LIFT) }, proOn = () => !!ctx.pro?.();
  let air = airs.arcade, FM = ARCADE_FLIGHT;
  const canopy = createCanopyTop({ height, cover }), trees = { v: null, busy: false };   // the crowns a wing meets (the forest's records, read back)
  const surface = (x, z) => canopy.at(x, z);   // the craft's surface under the feet: the crowns, the ground or the lake
  const land = createLanding({ height, kindAt, canopy, nearBoat: (x, z) => { const b = B.state; return !!b && Math.hypot(b.x - x, b.z - z) < polar.crash.boatM; } });
  const retries = createRetryRing(), poses = createPoseRing(), drawPose = { swing: null, brake: null }, showPose = {}, crashCam = {};
  const doc0 = ctx.headless ? null : globalThis.document ?? null;
  let crashSound = null, chainSound = null;   // made once the page's sound door is open (its voices need the context it resolves)
  // the replay's tripod keeps clear of the crowns, the ground, the lake and the roofs (render/buildings.js roofAt)
  const camSurface = (x, z) => Math.max(canopy.at(x, z), ctx.roofAt?.(x, z) ?? -Infinity);
  const show = createCrashShow({ surfaceAt: camSurface, height, word: doc0 ? createCrashWord({ doc: doc0 }) : null, sound: { play: (k) => crashSound?.play(k) } });
  // the ridge line's look-ahead: a hands-off flight in an air of its own on its own clock (the flown air and its pins' drift untouched),
  // over the crowns the wing meets (the canopy's, the forest's drawn trees); its gusts are the ones a launch's fresh air meets
  const handsOff = createHandsOff({ crownsAt: surface, groundY: (x, z) => Math.max(0, height(x, z)),
    makeAir: (clock) => createAir({ windField: ctx.windField, windT: () => ctx.windT() + clock(), aloft: ctx.aloft, height, thermals, sun: () => ctx.sunAt(ctx.hour()), hour: ctx.hour, tReal: () => tReal + clock(), seed: ctx.seed ?? 1, wave: waveW }) });
  const cams = {}, camOf = (id) => (cams[id] ??= createGliderCam(RIGS[id] ?? RIGS.hang)), ramp = createKeyRamp(), swing = createSwing();
  let cam = camOf('hang'), dialsFor = null;
  const brake = [0, 0], drawnSwing = { roll: 0, pitch: 0 };   // the paraglider's brakes as drawn (left, right: 0..1) and its canopy's swing
  const held = new Set();
  const keyCtl = { roll: 0, pitch: 0, brake: 0 }, padIn = { roll: 0, pitch: 0, brake: 0, look: null }, padPrev = [], fingerCtl = { roll: 0, pitch: 0, brake: 0 };
  let finger = null, ring = null, padLook = null;   // the flying finger { id, x0, y0, x, y, brake, brakeId (a second finger down: the brake) }; its ring; the pad's look since the last camera frame
  const S = { winch: null, active: false, pro: false, down: 0, gear: 1, craft: null, launch: null, loop: null, acc: 0, viewEdge: false, upright: 0, endShown: false, tip: 0, flareTip: false, diveTip: true, veilT: null, lift: null, holdUntil: -1, held: null, lastHeli: null, climb: 0, vario: 0, pending: null, startTo: null, start: null, carried: true,
    tFlight: 0, retryT: -Infinity, retries: 0, showing: false,
    said: null, game: null, tones: [], course: null, picked: '', beat: null, landed: null, endAt: null, auto: false, pilot: null, run: null, shown: null,
    starts: [], marks: true, ease: null, toRing: null, ringTip: false, hourBack: null };
  const prev = {}, cur = {}, drawn = {}, airRec = { wx: 0, wy: 0, wz: 0, dw: 0, dq: 0, gw: 0, near: Infinity }, ctl = { pitch: 0, roll: 0, flare: 0, brake: 0 }, camPose = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, turn: 0, bank: 0, gamma: 0, pitch: 0, airspeed: 0, vTrim: 12, vTop: 0 };
  const sound = { airspeed: 0, vTrim: 12, vTop: 0, flow: 0, vs: 10, edge: 0, core: 0, hAgl: 0, overWater: false, craft: 'hang', brake: 0, hOver: Infinity, shots: [], hiss: 0, cut: 0 };
  // the trees' top under a point (NaN where none stand), the crown swishes it gives a low pass, the feet's place for them
  const treeTop = (x, z) => { const c = canopy.at(x, z); return c > Math.max(0, height(x, z)) ? c : NaN; };
  const swish = createCrownSwish(), feet = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  // the light goals for the page's session (sim/glider/goals.js): Fannette Island, the region rows' ridge walls, the day's best height;
  // the world answers (the eagle's call, the hawks peeling off, the dial's tick, the chart's), the end card's one line
  const isle = BAY_PLACES.find((p) => p.name === 'Fannette');
  const goals = createGoals({ island: { x: isle.at[0], z: isle.at[1], topM: Math.max(0, height(isle.at[0], isle.at[1])), name: 'Fannette Island' }, ridges: sites?.ridges ?? [] });
  // a low pass flushes the jays: under FLUSH_M over the crowns, once a FLUSH_CELL m cell a minute, from the crowns ahead of the wing
  const FLUSH = Object.freeze({ overM: 15, cellM: 600, againS: 60, aheadM: 45 }), flushedAt = new Map();
  const motes = new Float32Array(MOTES_MAX * 4), cues = [], skim = createSkim();   // the thermals' motes (160 at most), then the feet's spray, or the crash's particles
  const trail = createTrail(), chartCues = [], beaches = { key: null, cells: [] };   // the flight's track and the chart's air (self.chart)
  const skyLives = [], skyRec = { clouds: [], n: 0, version: 0, x: 0, z: 0, ceilM: thermals.T.ceilM, t: -Infinity, hour: NaN, air: null };   // self.sky
  let sprayN = 0;
  const lastCam = { pos: null }, gustEye = { x: 0, y: 0, z: 0 };   // the glider's last view, held over the exit's cut; the drawn gusts' eye
  // the wingtip smoke: on as G left it (off until a player turns it on); the tips, the distance flown through the air, the wind's slow mean
  const smokeOn = () => !!ctx.smokePick?.();
  const toggleSmoke = () => ctx.setSmoke?.(!smokeOn());   // G and the craft menu's Wingtip smoke row: the other way, kept
  const smokeTips = new Float64Array(6), smokeAir = { s: 0, wx: null, wz: 0 };
  let moteN = 0, endCard = null, dials = null, filmCam = null, filmWaterM;
  // the variometer: total energy (the change of height plus V²/2g, flight.js teVario), so a zoom on a pull trades speed for height
  // without reading as lift and the needle shows the air; lagged 1 s, a real vario's time constant, so a gust's jolt does not read as lift
  const VARIO_S = 1, VARIO_K = 1 - Math.exp(-DT / VARIO_S);
  const doc = doc0;
  const svc = () => ctx.services?.() ?? null;
  // the game: the course flown (sim/flightCourses.js, game.js), its HUD (ui/gliderGame.js), its world cues (render/gates.js) and the
  // scripted pilot's hands (sim/glider/coursePilot.js: autopilot, the page test's and the captures')
  // free flight's start rings (sim/glider/startRings.js): the courses flown here in the craft flown, their names (ui/startRings.js),
  // and the watch for the craft flying through one; none during a course, nor with the marks off (self.marks). The names are words on
  // the page, so they show only over the flight itself: not under the menu card, nor over a crash's show, a landing or its end card
  const names = doc ? createRingNames({ doc }) : null, watch = createRingWatch(), NO_RINGS = Object.freeze([]), RING_VIEW = Object.freeze({ next: 0 });
  const rings = () => (S.game || !S.marks ? NO_RINGS : S.starts);
  const named = (starts) => ((land.state === 'aloft' || land.state === 'flare') && !ctx.card?.() ? starts : NO_RINGS);
  const hud = doc ? createCourseHud({ doc }) : null, courseIn = { x: 0, y: 0, z: 0, near: Infinity, hOver: 0, landed: null }, autoCtl = { pitch: 0, roll: 0, brake: 0 };

  // ---- the keys: a base layer of the focus stack while you fly ----
  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(doc?.activeElement?.tagName ?? '');
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing() || !S.active || ctx.card?.() || cardPress(e)) return false;
    if (crashKey(e)) return true;
    // on a hill launch's ramp, from the first run on: R or Space starts already flying
    if (S.run && (e.code === 'KeyR' || e.code === 'Space') && ctx.ranOnce?.()) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) release(); return true; }
    // on the runway or under the winch, from the second launch on: R or Space starts already flying, at the release
    if (S.winch && (e.code === 'KeyR' || e.code === 'Space') && ctx.winchedOnce?.()) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) skipWinch(); return true; }
    if (e.code === 'KeyR' && S.game) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) self.retry(); return true; }   // a course: Retry at any time
    if (e.code === 'KeyG') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) toggleSmoke(); return true; }   // the wingtip smoke on or off, kept
    if (GLIDER_KEYS.has(e.code)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) { held.add(e.code); if (e.code === 'KeyC') S.viewEdge = true; }
      return true;
    }
    if (GLIDER_INERT.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); return true; }
    return false;
  };
  const onKeyUp = (e) => { held.delete(e.code); };
  // Space or Enter on the end card's focused button: left untouched (not taken, nor kept inert), so the browser presses that button
  const cardPress = (e) => (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !!endCard?.isOpen && endCard.el.contains(doc?.activeElement);
  // after a crash (and on a calm end's card): R tries again from 0.4 s on; Space or Enter too (on the card's focused button the browser
  // presses it: cardPress); any other key skips the replay. T, Esc and H go on to the switch, the menu and the panel
  function crashKey(e) {
    const ended = land.state === 'crash' || land.state === 'ended';
    if (!ended || e.code === 'KeyT' || e.code === 'Escape' || e.code === 'KeyH') return false;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return true;
    crashPress(e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter' ? 'again' : 'skip');
    return true;
  }
  // a crash's buttons, the keys' and the pad's alike: 'again' tries again (from retryFromS after the contact), 'skip' ends the replay
  function crashPress(kind) {
    if (land.state !== 'crash' && land.state !== 'ended') return;
    if (kind === 'skip') show.skip();
    else if (land.state !== 'crash' || tReal - land.endT >= PLAY.retryFromS) self.retry();
  }
  const focus = doc ? pageFocus() : null;
  if (focus) focus.add({ id: 'glider', at: 'base', keys: '*', chords: true, active: () => S.active, onKey, onKeyUp, release: () => held.clear() });
  if (doc) globalThis.addEventListener('blur', () => { held.clear(); dropFinger(); });

  // ---- the tablet's flying finger: a touch that lands on the canvas's right half, taken before the page's look (nothing at rest) ----
  const handsOn = () => S.active && !ctx.card?.() && !ctx.wheelOpen?.();
  function showRing(on) {
    if (!doc) return;
    if (!ring && on) {
      if (!doc.getElementById('lk-gfly-css')) { const st = doc.createElement('style'); st.id = 'lk-gfly-css'; st.textContent = RING_CSS; doc.head.appendChild(st); }
      ring = doc.createElement('div'); ring.id = 'lk-gfly'; ring.setAttribute('aria-hidden', 'true'); ring.innerHTML = '<i></i>'; doc.body.appendChild(ring);
    }
    if (!ring) return;
    ring.toggleAttribute('data-on', on);
    if (on) { ring.style.transform = `translate(${finger.x0}px,${finger.y0}px)`; moveKnob(); }
  }
  function moveKnob() {
    let dx = finger.x - finger.x0, dy = finger.y - finger.y0; const l = Math.hypot(dx, dy);
    if (l > RING.travel) { dx *= RING.travel / l; dy *= RING.travel / l; }
    ring.firstChild.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
  }
  function dropFinger() { if (!finger) return; finger = null; showRing(false); }
  if (doc) {
    const win = globalThis;
    win.addEventListener('pointerdown', (e) => {
      // on the runway or under the winch, from the second launch on: a tap on the view starts already flying
      if (e.pointerType === 'touch' && S.winch && ctx.winchedOnce?.() && handsOn() && e.target?.tagName === 'CANVAS') { e.stopImmediatePropagation(); e.preventDefault(); skipWinch(); return; }
      // a second finger anywhere while the flying finger is down: the brake while it stays down
      if (e.pointerType === 'touch' && finger && finger.brakeId == null && e.pointerId !== finger.id && handsOn()) { e.stopImmediatePropagation(); e.preventDefault(); finger.brakeId = e.pointerId; finger.brake = true; return; }
      if (e.pointerType !== 'touch' || finger || !handsOn() || !ctx.touch?.() || e.target?.tagName !== 'CANVAS') return;
      if (!inFlyZone(e.clientX, e.clientY, win.innerWidth, win.innerHeight)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      finger = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, brake: false, brakeId: null };
      showRing(true);
    }, true);
    win.addEventListener('pointermove', (e) => { if (!finger || e.pointerId !== finger.id) return; e.stopImmediatePropagation(); finger.x = e.clientX; finger.y = e.clientY; if (ring) moveKnob(); }, true);
    for (const t of ['pointerup', 'pointercancel']) win.addEventListener(t, (e) => {
      if (finger && e.pointerId === finger.brakeId) { e.stopImmediatePropagation(); finger.brake = false; finger.brakeId = null; }
      else if (finger && e.pointerId === finger.id) { e.stopImmediatePropagation(); dropFinger(); }
    }, true);
  }
  // ---- the gamepad: polled once a frame while you fly (a page that never launches reads none); d-pad up is T, sent to the switch ----
  const padKey = (type) => { const e = new KeyboardEvent(type, { code: 'KeyT', key: 't' }); e.lkVirtual = true; globalThis.dispatchEvent(e); };
  function stepPad(dt) {
    const gp = ctx.pad?.() ?? null;
    readGliderPad(handsOn() ? gp : null, padPrev, dt, padIn);
    if (padIn.view) S.viewEdge = true;
    if (padIn.again) crashPress('again');
    if (padIn.skip) crashPress('skip');
    if (padIn.menu) ctx.openMenu?.();
    if (padIn.switchDown) padKey('keydown');
    if (padIn.switchUp) padKey('keyup');
    if (padIn.look) padLook = padLook ? [padLook[0] + padIn.look[0], padLook[1] + padIn.look[1]] : [...padIn.look];
  }

  // ---- the veil: a cut under darkness (the entry, the exit, a relaunch, a change of view); lifted (S.lift) on the step after the cut ----
  function veiled(fn, out = PLAY.veilOut, inS = PLAY.veilIn) { if (ctx.veil) { ctx.veil(1, out); S.veilT = { t: out + 0.05, fn, inS }; S.lift = null; } else fn(); }
  // the camera held on `pose` (null: the camera handed in, the boat's) until the veil is down
  function holdCam(pose, out = PLAY.veilOut) { if (!ctx.veil) return; S.holdUntil = tReal + out + 0.05; S.held = pose; }

  // ---- the goals and the world's answers ----
  function stepGoals(dt, c, hLake) {
    for (const e of goals.step(dt, { x: c.p.x, z: c.p.z, feetM: hLake, overM: sound.hOver })) {
      if (e.id === 'island') ctx.birds?.()?.call?.('eagle');
      if (e.id === 'ridge') ctx.birds?.()?.peelOff?.();
    }
    // the jays: up out of the crowns ahead, away from the track
    if (sound.hOver < FLUSH.overM && treeTop(c.p.x, c.p.z) > 0) {
      const key = `${Math.floor(c.p.x / FLUSH.cellM)},${Math.floor(c.p.z / FLUSH.cellM)}`, vx = c.v.x + c.w.x, vz = c.v.z + c.w.z, v = Math.hypot(vx, vz) || 1;
      const ax = c.p.x + (vx / v) * FLUSH.aheadM, az = c.p.z + (vz / v) * FLUSH.aheadM, top = treeTop(ax, az);
      if (top > 0 && !(tReal - (flushedAt.get(key) ?? -Infinity) < FLUSH.againS)) { flushedAt.set(key, tReal); ctx.birds?.()?.flush?.({ x: ax, y: top, z: az, ux: vx / v, uz: vz / v }); }
    }
  }

  // ---- the flight ----
  function begin(L) {
    const p = L.at.p;
    polar = L.polar;
    // the air: a course's own (L.airs, its fixed wind and hour), else the lake's
    S.pro = !!L.pro; S.said = flightOf(S.pro); FM = S.pro ? PRO_FLIGHT : ARCADE_FLIGHT; air = S.pro ? (L.airs ?? airs).pro : (L.airs ?? airs).arcade; S.ease = null;
    S.starts = startsFor(polar.id, (k) => ctx.courseHere?.(k) ?? true); watch.reset();
    // the view kept across the crafts: the same view, else the one in its place in the other craft's order
    const next = camOf(polar.id);
    if (next !== cam) { next.view(next.views.includes(cam.mode) ? cam.mode : next.views[cam.views.indexOf(cam.mode)] ?? next.views[0]); cam = next; }
    const dialKey = `${polar.id}${S.pro ? ' pro' : ''}`;
    if (doc && dialsFor !== dialKey) {
      dials?.el?.remove();
      dials = mountFlightDials({ craft: polar.id, speeds: S.pro ? speedsOf(polar) : arcadeDial(polar.id), doc, map: (cv, view) => svc()?.get?.('chart')?.chart?.drawMap?.(cv, { ...view, sea: false }) ?? null, sky: () => self.chart() });
      dialsFor = dialKey;
    }
    dials?.show(S.active);
    swing.reset(); brake[0] = 0; brake[1] = 0; S.down = 0;
    air.fresh(); air.frame(p, polar);
    air.feel(p, L.at.heading, 0, polar, airRec);
    S.craft = FM.createCraft(polar, { p, heading: L.at.heading, speedMs: L.at.speedMs, w: { x: airRec.wx, y: airRec.wy, z: airRec.wz }, gw: airRec.gw });
    FM.poseOf(S.craft, prev); FM.poseOf(S.craft, cur); Object.assign(drawn, cur); fillDrawPose();
    // a hill launch: standing at the top of its ramp until the run (hill.js); the craft waits at the lip
    S.run = L.ramp ? { ramp: L.ramp, t: 0, going: false, pose: {}, tipIn: TIPS.run.afterS } : null;
    // a winch launch: lined up on the runway until the cable is taken up; the craft waits at the release (sim/glider/airfield.js)
    S.winch = L.winch ? { W: createWinch(L.winch, height), cable: [], tipIn: TIPS.winch.afterS } : null;
    ctx.airfield?.(L.winch ?? fieldLine(), !!L.winch);   // the club's props; the truck at the far end of the runway for a winch launch, else parked (render/airfieldParts.js)
    S.launch = L; S.acc = 0; S.upright = 0; S.gear = 1; S.endShown = false; S.tip = TIPS.bank.afterS; S.brakeTip = S.pro ? -1 : TIPS.brake.afterS;
    S.flareTip = false; S.diveTip = !L.ridge && !L.ramp && !L.winch; S.climb = 0; S.vario = 0; S.viewEdge = false;
    S.tFlight = 0; S.retryT = -Infinity; sound.cut = 0; show.end(); retries.clear(); poses.clear(); retries.push(S.craft, 0);
    if (!L.keepTrail) trail.clear();   // a new flight's track (a craft switched aloft flies on along the same one)
    lastCam.pos = null;   // the view this flight has drawn: none yet (an exit before its first frame has none to hold)
    S.holdUntil = -1;   // the next frame is the flight's own view
    land.reset(); ramp.reset(); held.clear(); cam.reset(); swish.reset(); skim.reset(); sprayN = 0; goals.begin();
    // the hawks beating along the region rows' ridge wall (the birds fly one: the first) while you fly (sim/birds.js ridgeBeat)
    const wall = sites?.ridges?.[0];
    if (wall) ctx.birds?.()?.ridgeBeat?.({ path: wall.path, side: wall.side, wing: hawkWing });
    // the eagle in the launch thermal, in the chase view: guided onto the column at its height on a circle as long in time as her own
    // 30° circle, started ahead of where she will join it, so it keeps circling in her view as she climbs; kept there while you fly
    const bd = ctx.birds?.(), col = columnAt(L.eagle.y) ?? L.eagle;   // the column at the eagle's height, as it will circle it
    if (bd?.guide) {
      const E = PLAY.eagle, vt = steadyGlide(polar, polar.clTrim, rho(p.y)).speedMs, b = E.bankDeg * DEG, V = vt / Math.sqrt(Math.cos(b));
      const periodS = 2 * Math.PI * V / (GRAV * Math.tan(b)), d = Math.hypot(p.x - col.x, p.z - col.z), joinS = Math.max(0, d - E.orbitM) / vt;
      const at = Math.atan2(p.z - col.z, p.x - col.x) + E.side * (E.leadDeg * DEG - (2 * Math.PI / periodS) * joinS);
      bd.guide({ x: col.x, y: L.eagle.y, z: col.z, side: E.side, top: p.y + 150, periodS, at, lead: E.leadDeg * DEG });
      // a little higher in the same air, holding its lead on her and climbing as she climbs
      bd.setAir((y) => { const c = columnAt(y); if (c) { c.top = S.craft.p.y + PLAY.eagleOverM; c.her = { x: S.craft.p.x, z: S.craft.p.z }; c.climb = S.climb; } return c; });
    }
    // the helicopter's pass, aimed now (under the veil) at her flight as predicted: on to the column, then circling it the eagle's way
    S.lastHeli = ctx.heli?.()?.gliderPass?.({ x: p.x, y: p.y, z: p.z, headingDeg: L.at.heading / DEG, facingDeg: L.site.facingDeg, speedMs: L.at.speedMs,
      column: { x: col.x, z: col.z }, side: PLAY.eagle.side }) ?? null;
  }
  // the launch column's centre at height y (the motes' cue: its source, its drift and its lean), or null when it is not near
  function columnAt(y) {
    const p = S.craft?.p; if (!p) return null;
    const n = air.cues(p, cues, 6);
    for (let i = 0; i < n; i++) if (cues[i].launch) { const c = cues[i]; return { x: c.x + c.leanX * (y - c.y0), z: c.z + c.leanZ * (y - c.y0) }; }
    return null;
  }

  // the boat to the skipper: a beam reach back and forth from where she is (unless an autopilot other than his already has her)
  function skipper() {
    if (S.loop && B.drivenBy?.(S.loop.drive)) B.drive(null);
    S.loop = null;
    if (B.driven) return;
    const w = B.phys.state.trueWind, from = B.phys.state.heading + (w?.angle ?? 0);
    S.loop = createSkipperLoop({ B, depthAt: (x, z) => -height(x, z), windFrom: from }); B.drive(S.loop.drive);
  }
  // a start picked in flight, under the veil: the boat placed there at once (the birthplace service's move with no veil of its own), the
  // skipper's reach from there, then the Launch near her, a free flight (a course flown is left, and the menu card's pick with it; a
  // ring course's hour goes back first); a start on another level reloads the page instead (no move here)
  function startAt(id) {
    const bp = svc()?.get?.('birthplace');
    if (!S.active || !bp) return;
    bp.moveTo(id, { instant: true });
    if (bp.current !== id) return;
    S.start = id;
    endCard?.hide();
    hourHome(0); dropCourse();
    if (S.picked) { ctx.setCourse?.(''); S.picked = ''; }
    skipper();
    begin(launch());
  }
  // the start picked to launch from (S.start: a start picked in flight, or the one a reload carried the glider to), as findLaunch
  // reads it: its place, and the other starts, so its launch is its own (sim/glider/launch.js others); null: near the boat
  function startOf(id) {
    const list = id ? svc()?.get?.('birthplace')?.list?.() ?? [] : [], r = list.find((q) => q.id === id);
    return r ? { from: { x: r.x, z: r.z }, others: list.filter((q) => q !== r).map((q) => ({ x: q.x, z: q.z })) } : null;
  }

  function launch() {
    const s = B.state, hour = ctx.hour();
    const next = POLARS[pick()], st = startOf(S.start), from0 = st?.from ?? { x: s.x, z: s.z };
    // the arcade's sailplane near the airfield: lined up on its runway for the winch
    const field = next.id === 'sailplane' && !proOn() ? airfieldNear(from0.x, from0.z) : null;
    if (field) return winchLaunch(field, next, hour);
    const L = findLaunch({ from: st?.from ?? { x: s.x, z: s.z }, others: st?.others ?? null, hour, tReal, height, sunAt: (h) => ({ ...ctx.sunAt(h) }), cover, towns: ctx.towns ?? [], sites, thermals,
      windAt: (x, z) => ctx.windField.sample(x, z, ctx.windT()), side: PLAY.eagle.side, polar: next, ridge: { fly: handsOff, crownsAt: surface }, wave: !!ctx.waveDay?.() });
    if (L.hourTo != null) ctx.glideHour?.(L.hourTo, 2);
    L.polar = next; L.pro = proOn();
    // the hang glider and the paraglider from a hill launch within reach: standing at the top of the ramp the wind blows up, the craft
    // waiting at its lip (the site's air, column and eagle kept; the ridge line's pose is not flown)
    // (a start's own launch: never a ramp nearer another start than this one, as launch.js keeps every start's launch its own)
    const from = st?.from ?? { x: s.x, z: s.z }, hill = next.id !== 'sailplane' ? hillNear(sites?.hills, from.x, from.z, LAUNCH.reach[0]) : null;
    const r0 = hill?.ramps[0], ramp = hill ? rampFor(hill, ctx.windField.sample(r0.at[0], r0.at[1], ctx.windT())) : null;
    const d = (q) => Math.hypot(ramp.at[0] - q.x, ramp.at[1] - q.z);
    if (ramp && (st?.others ?? []).every((o) => d(o) > d(from))) {
      const lip = releaseOf(ramp, height);
      L.ramp = ramp; L.ridge = false;
      L.at = { p: { x: lip.feet.x, y: lip.feet.y + next.footM, z: lip.feet.z }, heading: lip.heading, speedMs: L.pro ? steadyGlide(next, next.clTrim, rho(lip.feet.y)).speedMs : arcadeSpeeds(next.id).cruiseMs };
    }
    return L;
  }

  // the winch launch from the airfield: the runway the wind blows down (a launch runs into it), the craft waiting at the release the
  // launch reaches, a thermal pinned just ahead of it with the eagle in it; before the sun is 3° up the hour glides to 17:30 first
  function winchLaunch(field, next, hour) {
    const hourTo = ctx.sunAt(hour).elevDeg < LAUNCH.darkElevDeg ? LAUNCH.darkHour : null;
    if (hourTo != null) ctx.glideHour?.(hourTo, 2);
    const mid = AIRFIELD.lengthM / 2, line = fieldLine(), end = winchFlight(line, height).end, fx = Math.sin(line.heading), fz = -Math.cos(line.heading);
    const tx = end.x + fx * mid / 4, tz = end.z + fz * mid / 4, thermalId = thermals.pin({ x: tx, z: tz, tReal });
    return { ok: true, polar: next, pro: false, hourTo, ridge: false, ramp: null, winch: line, thermalId,
      site: { id: field.id, name: field.name, slope: { x: line.at[0], z: line.at[1] }, facingDeg: line.heading / DEG, source: 'airfield' },
      at: { p: { x: end.x, y: end.y, z: end.z }, heading: line.heading, speedMs: arcadeSpeeds(next.id).cruiseMs },
      eagle: { x: tx, y: end.y + LAUNCH.eagleUpM, z: tz } };
  }

  // the runway in use now: the one the wind at the runway's middle blows down
  function fieldLine() {
    const w0 = lineup(null), wx = (w0.at[0] + w0.winch[0]) / 2, wz = (w0.at[1] + w0.winch[1]) / 2;
    return lineup(ctx.windField.sample(wx, wz, ctx.windT()));
  }

  // the entry's flight: the course picked on the menu card (the settings' gliderCourse), else a free flight from the launch
  function enter() {
    const L = launch(), c = courseOf(ctx.course?.() ?? '');
    S.picked = c?.id ?? '';
    if (c) beginCourse(c, L); else begin(L);
  }

  // ---- the course ----
  // a course from its start: the craft it allows (the one picked, else its first, saved as the pick), placed aloft at its cruise on the
  // course's start in the course's own air (sim/glider/courseAir.js: its steady wind, the page's clock turned to its hour, so the
  // pilot's medals hold); the flight's site, column and eagle kept (base: the launch of this entry, searched once), the game counting down
  const courseAirs = new Map();   // per course: its air for each flight model, made once
  const airsOf = (course) => {
    if (!courseAirs.has(course.id)) {
      const of = (L) => createCourseAir(course, { height, L, tReal: () => tReal });
      courseAirs.set(course.id, { wind: courseWind(course), pro: of(LIFT), arcade: of(ARCADE_LIFT) });
    }
    return courseAirs.get(course.id);
  };
  function beginCourse(course, base = S.launch ?? launch()) {
    if (ctx.farCourse?.(course)) return;   // over another start's detail level: the page reloads into it and flies the course there
    const id = course.crafts.includes(pick()) ? pick() : course.crafts[0];
    if (id !== pick()) ctx.setCraft?.(id);
    const next = POLARS[id], [x, y, z] = course.start.p, pro = proOn();
    const speedMs = pro ? steadyGlide(next, next.clTrim, rho(y)).speedMs : arcadeSpeeds(id).cruiseMs;
    endCard?.hide();
    ctx.glideHour?.(course.air.hour, 0);
    begin({ ...base, airs: airsOf(course), polar: next, pro, hourTo: null, keepTrail: false, ramp: null, winch: null, at: { p: { x, y, z }, heading: course.start.heading * DEG, speedMs } });
    startGame(course);
  }
  // the game's countdown in the craft flown (from: a start ring's join, sim/glider/game.js start), its HUD and its world cues
  function startGame(course, from) {
    S.game = createGame(course, { craft: polar.id }).start(from); S.tones = []; S.course = course; S.beat = null; S.landed = null; S.endAt = null;
    S.pilot = createCoursePilot(course, { surfaceAt: surface });
    hud?.show(course); ctx.gates?.()?.setCourse(S.marks ? course : null, S.game.view.next);
  }
  // the air eased from the one flown into `to` over PLAY.course.easeS (sim/glider/courseAir.js easedAir), then `to` itself
  function easeTo(to) {
    const t0 = tReal, s = PLAY.course.easeS;
    air = easedAir(air, to, () => smooth(0, s, tReal - t0)); S.ease = { at: t0 + s, to };
  }
  // a course begun through its start ring in free flight: flown on from where the craft is, no cut: the game's countdown from the gate
  // the ring joins it at, the lake's air eased into the course's own and the clock turned to its hour within the countdown, so from the
  // go the air and the light are the course's, as from its own start; the menu card's pick stays free flight. The hour it was is kept
  // for the free flight after it (flyOn)
  function joinCourse(ring) {
    const course = courseOf(ring.id), A = airsOf(course);
    endCard?.hide(); S.endShown = false;
    for (const t of Object.values(TIPS)) svc()?.get?.('hint')?.drop?.(t.kind);   // a flight tip up or waiting goes: the HUD has the top centre
    S.hourBack = ctx.hour(); ctx.glideHour?.(course.air.hour, PLAY.course.easeS);
    easeTo(S.pro ? A.pro : A.arcade); S.launch = { ...S.launch, airs: A };
    startGame(course, { next: ring.join, clock: course.joins[polar.id] ?? 0, from: ring });
  }
  // that course over (its card's Next, or the craft flown on past it): free flight again where the craft is, the lake's air and the
  // hour it was joined at eased back in, the start rings back; down or crashed, a fresh launch at that hour (again: the clock back at
  // once, as the veil comes down, so the ramp is the flight's own again)
  function flyOn() {
    endCard?.hide();
    if (land.state !== 'aloft' && land.state !== 'flare') { self.again(); return; }
    hourHome(PLAY.course.easeS);
    dropCourse(); S.endShown = false;
    easeTo(S.pro ? airs.pro : airs.arcade); S.launch = { ...S.launch, airs: null };
  }
  // the clock back to the hour a start ring's course was joined at, over s seconds (0: at once, for a cut under the veil), once: every
  // way out of that course (its card's Next, a fresh launch, another craft from the ground, the boat) leaves the day where it was
  function hourHome(s) {
    if (S.hourBack == null) return;
    ctx.glideHour?.(S.hourBack, s); S.hourBack = null;
  }
  function dropCourse() {
    if (!S.game) return;
    S.game = null; S.course = null; S.beat = null; S.endAt = null; S.pilot = null;
    hud?.hide(); ctx.gates?.()?.setCourse(null);
  }
  // the course's per-frame step: the craft's place, its nearness for the chain, its height over the surface, a touchdown; the HUD
  function stepCourse(dt, c) {
    const G = S.game, foot = polar.footM;
    if (S.beat) { courseIn.x = S.beat.r.p.x; courseIn.y = S.beat.r.p.y; courseIn.z = S.beat.r.p.z; }   // the hit's beat: the clock runs on, nothing crossed
    else { courseIn.x = c.p.x; courseIn.y = c.p.y; courseIn.z = c.p.z; }
    courseIn.near = nearOf(c); courseIn.hOver = c.p.y - foot - surface(c.p.x, c.p.z); courseIn.landed = S.landed; S.landed = null;
    // a proximity run's chain is heard: a rising tone at each step of the multiplier, a falling one when a climb breaks it
    for (const e of G.step(dt, courseIn)) if (e.type === 'chain' || e.type === 'break') {
      const m = e.type === 'chain' ? e.i : 0;
      S.tones.push(m);
      if (!chainSound && ctx.audio?.()) chainSound = createGliderChainSound({ audio: ctx.audio() });
      chainSound?.play(m);
    }
    // the end (the finish, a landing's score, or a crash's: courseDown) shows its card at once, or endS after a crash's hit
    if (G.view.state === 'end' && S.endAt == null) S.endAt = tReal + (land.state === 'crash' ? PLAY.course.endS : 0);
    if (S.endAt != null && tReal >= S.endAt && !S.endShown) courseCard();
    if (G.view.state === 'end' && S.picked === '' && land.state === 'aloft' && tReal >= S.endAt + PLAY.course.flyOnS) { flyOn(); return; }
    const v = G.view, best = (ctx.bests?.() ?? {})[bestKey(S.course.id, G.craft, flightOf(S.pro))];
    hud?.paint(v, goalOf(S.course, G.craft, best ?? null));
    ctx.gates?.()?.setNext(v.state === 'end' ? -1 : v.next, dt);   // the next gate; a passed one fades on the step
  }
  // down in a course (a crash, or any landing where a landing is not the course): a ring run holds on the hit, then flies on from the
  // last gate; the others end there (the proximity run banks its score)
  function courseDown() {
    const r = S.game.crash();
    if (r) S.beat = { t: tReal + PLAY.course.beatS, r };
  }
  function respawn(r) {
    const speedMs = S.pro ? steadyGlide(polar, polar.clTrim, rho(r.p.y)).speedMs : arcadeSpeeds(polar.id).cruiseMs;
    air.feel(r.p, r.heading, 0, polar, airRec);
    S.craft = FM.createCraft(polar, { p: { ...r.p }, heading: r.heading, speedMs, w: { x: airRec.wx, y: airRec.wy, z: airRec.wz }, gw: airRec.gw });
    S.upright = 0; S.beat = null;
    afterCut(S.craft);
  }
  // the flight picked up again after a cut (Try again, a respawn): the show, the landing and the hands cleared, the drawn pose the craft's
  function afterCut(c) {
    show.end(); sound.cut = 0; dials?.show(true);
    land.reset(); ramp.reset(); held.clear(); poses.clear(); swing.reset(); cam.reset(); watch.reset();
    S.down = 0; S.endShown = false; S.acc = 0;
    FM.poseOf(c, prev); FM.poseOf(c, cur); Object.assign(drawn, cur); fillDrawPose();
    lastCam.pos = null;
  }
  // the course's end card: the result, the medal, the best (saved when this run beat it), Retry (R) and Next
  function courseCard() {
    if (!doc || S.endShown) return;
    S.endShown = true;
    const G = S.game, v = G.view, key = bestKey(S.course.id, G.craft, flightOf(S.pro)), old = (ctx.bests?.() ?? {})[key] ?? null;
    const fresh = newBest(S.course, v, old);
    if (fresh) ctx.saveBest?.(key, v.result);
    cardOf().show(courseEndModel({ course: S.course, view: v, best: fresh ? v.result : old, fresh, mode: flightOf(S.pro), free: S.picked === '' }));
  }
  const cardOf = () => (endCard ??= createEndCard({ onAgain: (m, other) => {
    endCard.hide();
    if (m?.course) { if (other !== 'next') self.retry(); else if (S.picked === '') flyOn(); else self.startCourse(nextCourse(m.course).id); }
    else if (m?.crash && other == null) self.retry();
    else self.again(other === 'launch' ? null : other);
  }, onMenu: () => { endCard.hide(); ctx.openMenu?.(); } }));

  // a craft switched in flight (the top bar's craft button): the new craft where the old one is, on its heading at its own trim speed;
  // under RIDGE.minM over the crowns or the ground (on the approach: it would land at once) raised to LAUNCH.clearM over the ground, and
  // as high as it was from there up (a ridge line's 60 to 100 m over the crowns flies on as it was); the sailplane, a towed craft, never
  // under its tow release (LAUNCH.tow.upM over the lake). The launch's site, thermal and eagle are kept.
  function inPlace(next) {
    const c = S.craft, p = c.p, low = p.y - polar.footM - surface(p.x, p.z) < RIDGE.minM;
    const floor = Math.max(low ? groundY(p.x, p.z) + LAUNCH.clearM : -Infinity, next.id === 'sailplane' ? LAUNCH.tow.upM : 0), y = Math.max(p.y, floor);
    const pro = proOn(), speedMs = pro ? steadyGlide(next, next.clTrim, rho(y)).speedMs : arcadeSpeeds(next.id).cruiseMs;
    return { ...S.launch, polar: next, pro, hourTo: null, keepTrail: true, ramp: null, at: { p: { x: p.x, y, z: p.z }, heading: c.heading, speedMs } };
  }

  // the flight picked differs from the one flown: the skipper's line says, once a pick, that it flies from the next launch or retry
  function sayMode() {
    const want = flightOf(proOn());
    if (want === S.said) return;
    S.said = want;
    if (want !== flightOf(S.pro)) svc()?.get?.('hint')?.note?.(modeLine(want), '', null, { kind: 'glider.flight' });
  }
  // a crash's show or an end card on screen: the page's keys panel steps aside (ui/sail.js reads data-glider-show), clear of the word
  // and of the card, which stands where the panel hangs
  function markShow() {
    const on = S.active && (land.state === 'crash' || !!endCard?.isOpen);
    if (on !== S.showing) { S.showing = on; doc?.documentElement?.toggleAttribute('data-glider-show', on); }
  }
  function apply(on) {
    S.active = on;
    doc?.documentElement?.toggleAttribute('data-glider-play', on);
    markShow();
    dials?.show(on);
    if (!on) names?.paint(NO_RINGS);   // the frame paints them only while she flies
    svc()?.get?.('hint')?.away?.(on, (kind) => /(^|\.)glider(\.|$)/.test(kind ?? ''));
    svc()?.get?.('vesselPick')?.set?.(on ? 'glider' : 'halcyon', { quiet: true });
    if (!on) svc()?.get?.('calm')?.wake?.('all');
  }

  // a first-flight line on the skipper's line, in the words of the hand that flies
  // the flight's tips; none during a course (its HUD holds the top centre, and its card the course's own tip)
  const tip = (t) => { if (!S.game) svc()?.get?.('hint')?.note?.(ctx.touch?.() ? t.touch : t.keys, '', null, { kind: t.kind }); };

  function endCardShow() {
    if (!doc || S.endShown) return;
    S.endShown = true;
    const end = land.end ?? { kind: 'meadow', grade: 'clean' };
    const others = CRAFTS.filter(([id]) => id !== polar.id && POLARS[id]);   // Launch again in another craft, from the card's own buttons
    const model = endCardModel({ cause: 'glider', event: { ...end, place: placeName(), others } });
    model.log = goals.line();   // what this flight did (the island, the ridge run), in the card's own log line; never a score
    // a crash's card: Try again (the line again), its Launch a fresh launch; a calm card's: Launch, or another craft
    cardOf().show(model);
  }
  // the flow's input (sim/glider/arcade.js air.near): the feet's distance to the nearest trees, rock or water, read under the wing and
  // NEAR_M to each side of it (a cliff or a stand of pines abeam counts as one below), Infinity when none is within reach
  const FLOWS = new Set(['trees', 'rock', 'water']), NEAR_M = [0, -12, 12];
  function nearOf(c) {
    const fy = c.p.y - polar.footM, rx = Math.cos(c.heading), rz = Math.sin(c.heading);
    let best = Infinity;
    for (const o of NEAR_M) {
      const x = c.p.x + rx * o, z = c.p.z + rz * o, top = surface(x, z);
      if (fy - top > ARC.flowM) continue;
      if (!(top > Math.max(0, height(x, z)) + 1) && !FLOWS.has(kindAt(x, z))) continue;   // a crown stands there, or the ground is rock or water
      best = Math.min(best, Math.hypot(o, Math.max(0, fy - top)));
    }
    return best;
  }
  function placeName() {
    const p = S.craft?.p; if (!p) return null;
    let best = null, bd = Infinity;
    for (const t of ctx.towns ?? []) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; } }
    return best && bd < 1500 ? best.text : null;
  }

  function stepFlight(dt) {
    const c = S.craft;
    // the hands: keys ramped, the pad and the finger added; hands off under the menu card or the wheel
    const off = !!ctx.card?.() || !!ctx.wheelOpen?.();
    if (off) { held.clear(); dropFinger(); }
    ramp.step(dt, held, keyCtl);
    touchFly(finger, globalThis.innerWidth ?? 1280, globalThis.innerHeight ?? 720, fingerCtl);
    mergeHands(ctl, keyCtl, padIn, fingerCtl);
    // the scripted pilot's hands in a course, or to a start ring in free flight (the arcade's only): the page test's and the captures'
    const pilot = S.auto && !S.pro && !off ? (S.game ? S.pilot : S.toRing) : null;
    if (pilot) { pilot.control(c, S.game?.view ?? RING_VIEW, autoCtl); ctl.pitch = autoCtl.pitch; ctl.roll = autoCtl.roll; ctl.brake = autoCtl.brake; }
    if (S.ease && tReal >= S.ease.at) { air = S.ease.to; S.ease = null; }
    if (S.run) { stepRun(dt); return; }
    if (S.winch) { stepWinch(dt); return; }
    const sHeld = ctl.pitch <= -0.5;
    air.frame(c.p, polar);
    const near = S.pro ? Infinity : nearOf(c);   // the flow's input, once a frame
    S.acc = Math.min(S.acc + dt, 0.1);
    while (S.acc >= DT) {
      S.acc -= DT;
      Object.assign(prev, cur);
      air.feel(c.p, c.heading, c.bank, polar, airRec);
      airRec.near = S.pro ? Infinity : near;
      // near the ground a held S is the flare, not pitch (PRO: the assist ramps in from 1.5 m to full at 0.3 m; the arcade: full
      // under ARC.flareBelowM from the first touch of S, and its landing settles the craft)
      const hFeet = c.contact.hFeet, low = hFeet < ARC.flareBelowM;
      const pitch = low && ctl.pitch < 0 ? 0 : ctl.pitch;
      const flare = S.pro ? flareStrength(hFeet, sHeld ? -1 : 0) : low && ctl.pitch < 0 ? 1 : 0;
      const tick = { pitch, roll: ctl.roll, flare, dragCd: skim.drag, brake: ctl.brake, waterM: filmWaterM };
      if (land.state === 'crash') break;   // the crash show has the wing now
      let te = 0;   // nothing climbs on the ground or in the water
      if (land.state === 'ground' || land.state === 'stand') runOut(c);
      else if (land.state !== 'water' && land.state !== 'settle' && land.state !== 'ended') {
        const e0 = FM.energy(c); FM.stepFrame(c, tick, airRec, groundY, DT, surface); te = FM.teVario(e0, c, DT);
      }
      S.vario += (te - S.vario) * VARIO_K;
      const ev = land.step(c, DT, tReal, air.ridge);
      if (ev?.state === 'ground' && (ev.grade === 'clean' || ev.grade === 'runout')) goals.land(fieldAt(sites?.fields, c.p.x, c.p.z));
      if (ev?.state === 'settle' && ctx.veil && !S.game) ctx.veil(1, PLAY.settleVeilS);
      if (ev?.state === 'crash') { beginCrash(); break; }
      // down in a course: a landing course's touchdown is its score; anywhere else a landing is a crash's beat
      if (S.game && !S.beat && (ev?.state === 'ground' || ev?.state === 'water' || ev?.state === 'settle') && (S.game.view.state === 'run' || S.game.view.state === 'countdown')) {
        if (S.course.type === 'spot') S.landed = { vDown: Math.max(c.contact.hit, c.contact.vDown, 0), crash: ev.state !== 'ground' };
        else courseDown();
      }
      FM.poseOf(c, cur);
      if (polar.id === 'para') swing.step(DT, (cur.bank - prev.bank) / DT, (cur.airspeed - prev.airspeed) / DT);
    }
    // the brakes as drawn: a bank pulls its side, slower (S) pulls both, a flare both all the way, the arcade's brake both deep
    const both = Math.max(0, -ctl.pitch) + c.flare + (c.brake ?? 0);
    brake[0] = Math.min(1, Math.max(0, -ctl.roll) + both); brake[1] = Math.min(1, Math.max(0, ctl.roll) + both);
    // down on the ground the pilot pulls both brakes; the canopy, no longer carrying them, surges on over their head and drops ahead
    const grounded = land.state === 'ground' || land.state === 'stand' || land.state === 'ended';
    S.down = grounded ? Math.min(1, S.down + dt / PLAY.downS) : 0;
    if (grounded) { brake[0] = 1; brake[1] = 1; }
    const e = S.down * S.down * (3 - 2 * S.down);
    drawnSwing.roll = swing.roll * (1 - e); drawnSwing.pitch = swing.pitch * (1 - e) + e * PLAY.downDeg * DEG;
    FM.lerpPose(prev, cur, S.acc / DT, drawn);
    // the pilot: upright for the landing below 40 m over land, prone again over 60 m
    const hAgl = c.p.y - polar.footM - groundY(c.p.x, c.p.z), overWater = height(c.p.x, c.p.z) < 0;
    const want = !overWater && hAgl < PLAY.uprightBelowM ? 1 : hAgl > PLAY.uprightAboveM ? 0 : S.upright > 0.5 ? 1 : 0;
    // the arcade's brake stands the hang glider's pilot up into the wind (sat up, the body is the brake), quicker than a landing's turn
    const braking = polar.id === 'hang' && (c.brake ?? 0) > 0.5, upS = braking ? PLAY.brakeUprightS : PLAY.uprightS;
    S.upright += Math.max(-dt / upS, Math.min(dt / upS, (land.state === 'aloft' || land.state === 'flare' ? (braking ? 1 : want) : 1) - S.upright));
    // the sailplane's wheels: retracted in flight, lowered for the landing's last metres over land, so down on the ground there; up
    // over water at any height, a ditching included (the same hold between the two heights as the pilot's upright turn)
    const gearWant = !overWater && hAgl < PLAY.gearBelowM ? 1 : overWater || hAgl > PLAY.gearAboveM ? 0 : S.gear > 0.5 ? 1 : 0;
    S.gear += Math.max(-dt / PLAY.gearS, Math.min(dt / PLAY.gearS, gearWant - S.gear));
    // the sound's inputs
    const V = FM.airspeed(c), r = rho(c.p.y);
    sound.airspeed = V;
    if (S.pro) {
      sound.vTrim = steadyGlide(polar, polar.clTrim, r).speedMs; sound.vTop = 0; sound.flow = 0;
      sound.vs = Math.sqrt((2 * polar.massKg * GRAV) / (r * polar.areaM2 * polar.clMax * Math.max(0.3, Math.cos(c.bank))));
    } else { const A = c.speeds; sound.vTrim = A.cruiseMs; sound.vTop = A.topMs; sound.vs = A.floorMs * 0.8; sound.flow = c.flow; }   // no stall in arcade: the floor's thin rush never plays
    sound.hAgl = hAgl; sound.overWater = overWater; sound.craft = polar.id; sound.brake = polar.id === 'para' ? (brake[0] + brake[1]) / 2 : 0;
    sound.hOver = c.p.y - polar.footM - surface(c.p.x, c.p.z);
    feet.x = c.p.x; feet.y = c.p.y - polar.footM; feet.z = c.p.z; feet.vx = c.v.x + c.w.x; feet.vz = c.v.z + c.w.z;
    if (land.state === 'aloft') swish.step(dt, feet, treeTop, sound.shots); else { sound.shots.length = 0; swish.reset(); }
    // the skim: the feet's spray (after the thermals' motes) and the downwash on the lake under a low wing
    sprayN = skim.step(land.state === 'aloft' ? dt : 0, { x: feet.x, y: feet.y, z: feet.z, vx: feet.vx, vz: feet.vz, hWing: c.p.y + polar.wingUpM, water: overWater && land.state === 'aloft' }, motes, moteN * 4);
    sound.hiss = skim.hiss;
    const n = air.cues(c.p, cues, 6); let core = 0, edge = 0;
    for (let i = 0; i < n; i++) { const q = cues[i], d = Math.hypot(q.x + q.leanX * (c.p.y - q.y0) - c.p.x, q.z + q.leanZ * (c.p.y - q.y0) - c.p.z); core = Math.max(core, smooth(80, 20, d)); edge = Math.max(edge, smooth(160, 90, d) * (1 - smooth(60, 20, d))); }
    sound.core = core; sound.edge = edge;
    // the end: the card 2.2 s after it began; the wing no longer drawn once a settle or the water has faded out; a crash's card when its show says
    if (land.cardDue(tReal) && !S.endShown && !S.game) { endCardShow(); if (ctx.veil && (land.end?.grade === 'settle' || land.end?.grade === 'water')) ctx.veil(0, PLAY.veilIn); }
    if (land.state === 'crash') { show.step(dt, tReal); if (show.cardDue && !S.endShown && !S.game) endCardShow(); }
    else if (land.state === 'aloft' || land.state === 'flare') { S.tFlight += dt; retries.push(c, S.tFlight); trail.step(dt, c.p.x, c.p.z); }
    // free flight: the craft flown through a start ring begins its course
    const through = land.state === 'aloft' && !S.veilT ? watch.step(rings(), c.p) : (watch.reset(), null);
    if (through) joinCourse(through);
    if (S.game) {
      stepCourse(dt, c);
      // the hit's beat over: back at the last gate, already flying, under the retry's quick veil
      if (S.beat && tReal >= S.beat.t && !S.veilT) { const r = S.beat.r; S.beat.t = Infinity; veiled(() => respawn(r), PLAY.retryOut, PLAY.retryIn); }
    }
  }

  // the hill launch's run: standing until W (a finger's or a stick's push), then down the deck for HILL.runS; the pilot upright, the
  // hang glider carried nose up, the paraglider's canopy rising from behind over the pilot's head; at the lip the craft flies
  const RUN = Object.freeze({ goPitch: 0.5, carryDeg: 12, canopyDeg: -85, strideHz: Object.freeze([1.2, 2.6]) });   // strides a second, from the first step to the lip
  function stepRun(dt) {
    const R = S.run, c = S.craft;
    if (!R.going && ctl.pitch > RUN.goPitch) R.going = true;
    // the run's line once the veil is up, asked again each second while standing (the row may be busy; once shown it never comes back)
    if (!R.going && (R.tipIn -= dt) <= 0) { R.tipIn = 1; tip({ ...TIPS.run, keys: ctx.ranOnce?.() ? TIPS.run.again : TIPS.run.keys }); }
    if (R.going) { R.t += dt; R.phase = (R.phase ?? 0) + dt * 2 * Math.PI * (RUN.strideHz[0] + (RUN.strideHz[1] - RUN.strideHz[0]) * Math.min(1, R.t / HILL.runS)); }
    const q = runAt(R.ramp, R.t, height, R.pose);
    drawn.x = q.x; drawn.y = q.y + polar.footM; drawn.z = q.z; drawn.heading = q.heading; drawn.bank = 0; drawn.airspeed = Math.max(q.speed, 0.5);
    drawn.pitch = polar.id === 'hang' ? RUN.carryDeg * DEG * (1 - q.k * 0.5) : 0; drawn.cl = polar.clTrim; drawn.climb = 0;
    S.upright = 1; swing.reset(); drawnSwing.roll = 0; drawnSwing.pitch = polar.id === 'para' ? RUN.canopyDeg * DEG * (1 - smooth(0, 0.7, q.k)) : 0;
    brake[0] = brake[1] = polar.id === 'para' ? 0.3 * (1 - q.k) : 0;
    sound.airspeed = q.speed; sound.hAgl = 0; sound.hOver = 0; sound.craft = polar.id;
    if (q.k >= 1) release();
    else c.p.y = Math.max(c.p.y, 0);
  }
  // on the ramp: a camera behind the pilot and over the wing, looking down the deck and out over the slope it falls to
  // back: within the ground kept clear behind the deck's top (HILL.backM: no car park there)
  const RUN_CAM = Object.freeze({ back: 9, up: 3.6, ahead: 14, down: 1, fov: 60, clearM: 3 }), runCamRec = { pos: [0, 0, 0], target: [0, 0, 0], up: [0, 1, 0], fov: RUN_CAM.fov, near: 0.3 };
  function runCam() {
    const fx = Math.sin(drawn.heading), fz = -Math.cos(drawn.heading), C = RUN_CAM, R = runCamRec;
    R.pos[0] = drawn.x - fx * C.back; R.pos[2] = drawn.z - fz * C.back;
    let top = -Infinity;   // the slope behind and beside the lens (the drawn ground runs over the height a little): kept C.clearM under it
    for (const [a, b] of [[0, 0], [0, 4], [0, -4], [3, 0], [-3, 0]]) top = Math.max(top, surface(R.pos[0] - fx * a + fz * b, R.pos[2] - fz * a - fx * b));
    R.pos[1] = Math.max(drawn.y + C.up, top + C.clearM);
    R.target[0] = drawn.x + fx * C.ahead; R.target[1] = drawn.y - C.down; R.target[2] = drawn.z + fz * C.ahead;
    return R;
  }
  // off the lip: the craft that waited there flies (its poses fresh), the run seen once
  function release() {
    if (!S.run) return;
    S.run = null; ctx.setRan?.(true);
    const c = S.craft;
    land.reset(); cam.reset(); FM.poseOf(c, prev); FM.poseOf(c, cur); Object.assign(drawn, cur); S.upright = 1; S.acc = 0; retries.clear(); retries.push(c, 0);
  }

  // the winch launch: lined up, the wing on its tip, until the cable is taken up (W at once); the ground run, the climb, the release.
  // The craft rides the launch's pose (the dials, the chart, the helicopter read it); at the end of the push over it flies on its own
  const WINCH_ALPHA = 3 * DEG;   // the wing's angle of attack in the climb over its trim's (the nose a little above the path)
  function stepWinch(dt) {
    const Wn = S.winch, W = Wn.W, c = S.craft;
    if (W.state === 'wait' && ctl.pitch > RUN.goPitch) W.go();
    if (ctx.winchedOnce?.() && Wn.tipIn > 0 && (Wn.tipIn -= dt) <= 0) tip(TIPS.winch);
    const q = W.state === 'wait' && ctx.dark?.() ? W.pose : W.step(dt), trim = polar.clTrim / polar.liftSlope;   // the wait counts once the veil is up
    c.p.x = q.x; c.p.y = q.y; c.p.z = q.z; c.v.x = q.vx; c.v.y = q.vy; c.v.z = q.vz; c.heading = q.heading; c.bank = 0; if (!S.pro) c.gamma = q.gamma;
    drawn.x = q.x; drawn.y = q.y; drawn.z = q.z; drawn.heading = q.heading; drawn.bank = 0; drawn.airspeed = Math.max(q.V, 0.5); drawn.cl = polar.clTrim; drawn.climb = q.vy;
    drawn.pitch = q.gamma + trim + (W.state === 'climb' ? WINCH_ALPHA * smooth(0, 4, q.aglM) : 0);
    S.down = 1 - q.level; S.gear = q.gear; S.upright = 1; S.vario += (q.vy - S.vario) * (1 - Math.exp(-dt / VARIO_S));   // the climb on the dial
    sound.airspeed = q.V; sound.hAgl = q.aglM; sound.hOver = q.aglM; sound.craft = polar.id; sound.overWater = false;
    if (W.state === 'done') endWinch();
  }
  // R or Space from the second launch on: the whole launch run through at once, flying from its release under a quick veil
  function skipWinch() {
    if (!S.winch) return;
    veiled(() => { const W = S.winch?.W; if (!W) return; W.go(); while (W.state !== 'done') W.step(DT); stepWinch(0); cam.reset(); }, PLAY.retryOut, PLAY.retryIn);
  }
  function endWinch() {
    S.winch = null; S.down = 0; ctx.setWinched?.(true);
    const c = S.craft;
    land.reset(); FM.poseOf(c, prev); FM.poseOf(c, cur); S.acc = 0; S.tFlight = 0; retries.clear(); retries.push(c, 0);
  }
  // the winch's cable from the hook to the drum, for the drawing (world points, 3 floats each), or null
  const CABLE_N = 24, cableOut = new Float32Array((CABLE_N + 1) * 3);
  function cableNow() {
    const pts = S.winch?.W.cable(S.winch.cable, CABLE_N);
    if (!pts) return null;
    pts.forEach((p, i) => cableOut.set(p, i * 3));
    return cableOut;
  }

  // the wing for the ridge hawks: its place and ground track while it flies (they ride the wall with it), else null
  const wingAt = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  function hawkWing() {
    const c = S.craft;
    if (!S.active || !c || (land.state !== 'aloft' && land.state !== 'flare')) return null;
    wingAt.x = c.p.x; wingAt.y = c.p.y; wingAt.z = c.p.z; wingAt.vx = c.v.x + c.w.x; wingAt.vz = c.v.z + c.w.z;
    return wingAt;
  }
  // the drawing's pose from the interpolated flight pose (drawn): the crash show starts from it, so a cut (place, Try again) fills it at once
  // the airframe's attitude as drawn (rad, nose up): the paraglider hangs on its lines, drawn along the air's force on it (lift and
  // drag), which is upright in a steady glide; the sailplane's wing is rigged so its fuselage lies along the path at trim (nose down
  // faster, up slower). The drawing and the pilot's eye in the seat both ride it
  function drawnPitch() {
    const para = polar.id === 'para', cl = Math.max(drawn.cl, 0.3);
    return para ? drawn.pitch - drawn.cl / polar.liftSlope + Math.atan2(cdOf(polar, cl), cl) : polar.id === 'sailplane' ? drawn.pitch - polar.clTrim / polar.liftSlope : drawn.pitch;
  }
  function fillDrawPose() {
    const c = S.craft, V = FM.airspeed(c), n = 0.5 * rho(c.p.y) * V * V * polar.areaM2 * c.clEff / (polar.massKg * GRAV);
    const pitch = drawnPitch();
    const rest = polar.id === 'sailplane' ? S.down * S.down * (3 - 2 * S.down) * PLAY.restDeg * DEG : 0;
    Object.assign(drawPose, { craft: polar.id, x: drawn.x, y: drawn.y, z: drawn.z, heading: drawn.heading, pitch, bank: drawn.bank + rest,
      n, shift: ctl.roll, V, vario: S.vario, t: tReal, flutter: smooth(14, 22, V), upright: S.upright, swing: drawnSwing, brake, wave: 0, wash: skim.wash, gear: S.gear,
      spoiler: polar.id === 'sailplane' && !S.pro ? drawn.brake : 0,   // the sailplane's airbrakes out on the arcade's brake
      run: S.run?.going ? 1 : 0, runPhase: S.run?.phase ?? 0, cable: cableNow() });   // the pilot's stride down a launch ramp (render/gliderPilot.js runTargets)
  }
  // the wingtip smoke laid while she flies (not on a launch's ramp, a crash or the ground): each point drifts with the wind's slow mean
  // where it is laid and SMOKE.gust of the gust over it (render/wingSmoke.js)
  function stepSmoke(dt, c) {
    const sm = ctx.smoke?.();
    if (!sm) return;
    const k = 1 - Math.exp(-dt / SMOKE_WIND_S);
    if (smokeAir.wx == null) { smokeAir.wx = airRec.wx; smokeAir.wz = airRec.wz; } else { smokeAir.wx += (airRec.wx - smokeAir.wx) * k; smokeAir.wz += (airRec.wz - smokeAir.wz) * k; }
    if (!smokeOn() || S.run || S.winch || (land.state !== 'aloft' && land.state !== 'flare')) { sm.update(tReal, null); return; }
    const vh = Math.hypot(c.v.x, c.v.z) || 1;
    smokeAir.s += FM.airspeed(c) * dt;
    sm.update(tReal, { tips: wingTips(drawPose, smokeTips), s: smokeAir.s, dir: [c.v.x / vh, c.v.z / vh],
      drift: [smokeAir.wx + SMOKE.gust * (airRec.wx - smokeAir.wx), smokeAir.wz + SMOKE.gust * (airRec.wz - smokeAir.wz)] });
  }
  // the crash: the wind cuts, the show takes the wing and the camera (living/gliderCrash.js)
  function beginCrash() {
    const c = S.craft;
    if (S.game && (S.game.view.state === 'run' || S.game.view.state === 'countdown')) courseDown();
    sound.cut = 1; held.clear(); dropFinger(); dials?.show(false);   // the replay and the rest are the world's: no flight dials
    skim.reset(); sprayN = 0;   // the feet's spray and the downwash end with the flight
    show.begin({ end: land.end, pose: drawPose, vel: [c.v.x + c.w.x, c.v.y + c.w.y, c.v.z + c.w.z], ring: poses, t: tReal, cam: lastCam.pos ? lastCam : null, view: cam.mode,
      reduced: !!ctx.reduced?.(), polar, quick: !!S.game });
    if (land.end?.kind === 'trees') ctx.forest?.()?.strike?.(c.p.x, c.p.y, c.p.z);   // the struck crown shakes and its boughs bend (render/forest.js)
    // a view riding the wing holds until the dip is dark, then the hit from behind
    if ((cam.mode === 'eye' || cam.mode === 'tip') && ctx.veil && lastCam.pos) { const hold = { ...lastCam }; veiled(() => {}, PLAY.dipOut, PLAY.dipIn); holdCam(hold); }
  }
  // the crowns: the forest's trees read back whenever a place or a scatter moved them (once for the first flight, rarely after);
  // in once the read of the forest's current trees has landed (a page with no forest has none to wait for), or any read has and the
  // entry has waited PLAY.treesWaitS (a forest still streaming moves its trees again and again: the last read is near enough)
  function treesIn() {
    const F = ctx.forest?.();
    if (!F?.readTrees) return true;
    return !trees.busy && (trees.v === F.treesVersion || (trees.v != null && !!S.pending && tReal - S.pending.t >= PLAY.treesWaitS));
  }
  function readTrees() {
    if (!crashSound && ctx.audio?.()) crashSound = createGliderCrashSound({ audio: ctx.audio(), seed: ctx.seed ?? 1 });
    const F = ctx.forest?.();
    if (!F?.readTrees || trees.busy || F.treesVersion === trees.v) return;
    const v = F.treesVersion;
    trees.busy = true;
    F.readTrees().then((r) => canopy.setTrees(r), () => {}).finally(() => { trees.v = v; trees.busy = false; });
  }

  // on the ground the pilot runs it out on the pilot's feet: the ground speed falls at 3 m/s² to a stand, the air no longer carries the wing
  function runOut(c) {
    const vx = c.v.x + c.w.x, vz = c.v.z + c.w.z, gs = Math.hypot(vx, vz), k = gs > 0 ? Math.max(0, gs - PLAY.runOutMs2 * DT) / gs : 0;
    c.w.x = 0; c.w.y = 0; c.w.z = 0; c.v.x = vx * k; c.v.y = 0; c.v.z = vz * k;
    c.p.x += c.v.x * DT; c.p.z += c.v.z * DT; c.p.y = groundY(c.p.x, c.p.z) + polar.footM;
    c.contact.groundSpeed = gs * k; c.contact.hFeet = 0; c.ground = true;
  }
  // the motes: pollen and dust lifting in a slow spiral at the working thermals' bases within 450 m of the eye; in the arcade the
  // lift columns: the same motes spread through the column round the eye's height (PLAY.columns), rising fast, so the column shows
  // round a craft that is in it or beside it
  function stepMotes(eye) {
    moteN = 0;
    if (!S.craft || !eye) return;
    const M = S.pro ? PLAY.motes : PLAY.columns, n = air.cues({ x: eye[0], z: eye[2] }, cues, 4);
    for (let i = 0; i < n && moteN < 160; i++) {
      const q = cues[i], y0 = S.pro ? q.y0 : Math.max(q.y0, eye[1] - M.upM / 2);
      if (S.pro ? Math.hypot(q.x - eye[0], q.y0 - eye[1], q.z - eye[2]) > M.nearM + M.upM : Math.hypot(q.x + q.leanX * (eye[1] - q.y0) - eye[0], q.z + q.leanZ * (eye[1] - q.y0) - eye[2]) > M.fadeM[1] + M.rM[1]) continue;
      const rise = M.rise * 0.6 * q.strength * 3.0;
      for (let k = 0; k < M.perThermal && moteN < 160; k++) {
        const h = ((tReal * rise + k * 13.7 + q.phase * 40) % M.upM + M.upM) % M.upM, ang = k * 2.39996 + tReal * 0.25 * (1 + (k % 3) * 0.2), rr = M.rM[0] + (M.rM[1] - M.rM[0]) * ((k * 0.618034) % 1);
        const o = moteN * 4, lean = y0 - q.y0 + h, x = q.x + Math.cos(ang) * rr + q.leanX * lean, y = y0 + 1 + h, z = q.z + Math.sin(ang) * rr + q.leanZ * lean;
        const near = S.pro ? 1 : M.k * smooth(M.fadeM[1], M.fadeM[0], Math.hypot(x - eye[0], y - eye[1], z - eye[2]));
        if (near <= 0) continue;
        motes[o] = x; motes[o + 1] = y; motes[o + 2] = z;
        motes[o + 3] = Math.sin(Math.PI * h / M.upM) * Math.min(1, q.strength) * near;
        moteN++;
      }
    }
  }

  const self = {
    get active() { return S.active; },
    get entering() { return !!S.pending; },   // an entry waiting on the pipelines and the trees (engine/activitySwitch.js entering)
    get views() { return viewsOf(polar.id); },
    // the top bar's craft button while you fly: [[id, word, mark]] in the card's order, the craft flown, and a switch to another
    get crafts() { return CRAFTS.filter(([id]) => POLARS[id]).map(([id, word]) => [id, word, CRAFT_MARKS[id]]); },
    get craftId() { return S.active ? polar.id : null; },
    get flight() { return S.active && S.craft ? flightOf(S.pro) : null; },
    // the craft menu's Wingtip smoke row while you fly: lit while it smokes (null on the boat), a press turns it the other way (as G)
    get smoking() { return S.active ? smokeOn() : null; },
    toggleSmoke() { if (S.active) toggleSmoke(); },
    // the top bar's Conditions while a course is flown: its own steady wind { kn, fromDeg } (the air the craft flies in), else null
    get courseWind() { return S.active && S.course ? { kn: S.course.air.ms / 0.514444, fromDeg: S.course.air.fromDeg } : null; },
    // the craft id, saved as the card's pick: in a course that allows it, the course again from its start in it (as the menu card's
    // pick); else free flight: aloft, flown on from here (inPlace, in the lake's air); on the ground or in the water, a fresh Launch
    switchCraft(id) {
      if (!S.active || !S.craft || S.veilT || id === polar.id || !POLARS[id]) return false;
      ctx.setCraft?.(id);
      const up = land.state === 'aloft' || land.state === 'flare', course = S.course;
      endCard?.hide();
      if (course?.crafts.includes(id)) veiled(() => beginCourse(course));
      else if (up) veiled(() => { if (course) { hourHome(0); dropCourse(); S.launch = { ...S.launch, airs: null }; } begin(inPlace(POLARS[id])); });
      else { hourHome(0); veiled(() => { dropCourse(); begin(launch()); }); }   // the search under the veil
      return true;
    },
    setView(to) { if (S.active && to !== cam.mode && cam.views.includes(to)) veiled(() => cam.view(to), PLAY.dipOut, PLAY.dipIn); },
    dives: false,
    threat: () => null,
    bubbles: () => null,
    swap(entry = 'swap') {
      if (S.active) return { ok: false, why: 'already' };
      // the wing's pipelines still building, or the drawn trees not read back yet (the ridge line's look-ahead and its 2 min clearance
      // read the crowns: sim/glider/canopyTop.js): entered when both are in
      if (!ctx.render?.() || !treesIn()) { S.pending ??= { entry, t: tReal }; readTrees(); return { ok: false, why: 'loading' }; }
      S.pending = null;
      // the first entry after a reload that carried the glider to a start launches from that start's own launch; any later one near the boat
      S.start = S.carried ? ctx.startCarried?.() ?? null : null; S.carried = false;
      // the launch's search (the ridge line's look-ahead flies a few minutes of hands-off flight: a few hundred ms on a tablet) runs
      // under the veil, once the screen is dark; until then no wing is flown or drawn
      S.craft = null; S.launch = null; lastCam.pos = null;   // nor a view of the last flight held over the boat if you leave before it
      const out = ctx.dark?.() ? 0 : PLAY.veilOut;   // the switch's veil already down (a veiled pick): the launch at once
      holdCam(null, out);
      apply(true);
      veiled(enter, out);
      skipper();
      return { ok: true, entry };
    },
    back({ cut = false } = {}) {
      S.pending = null; S.startTo = null;   // an entry or a start still waiting is dropped, played or not
      if (!S.active) return false;
      if (S.loop) { if (B.drivenBy?.(S.loop.drive)) B.drive(null); S.loop = null; }
      ctx.birds?.()?.setAir?.(null); ctx.birds?.()?.ridgeBeat?.(null);
      ctx.heli?.()?.glider?.(null);
      thermals.clearPins();
      endCard?.hide(); show.end(); sound.cut = 0; dropCourse(); hourHome(0);
      apply(false); held.clear(); dropFinger(); padLook = null;
      // a relaunch or a change of view still under the veil is dropped with the flight; the veil it was lowering still lifts
      const falling = S.veilT != null || S.lift != null;
      S.veilT = null; S.lift = null; S.holdUntil = -1; moteN = 0;
      if (!cut && lastCam.pos) { veiled(() => {}); holdCam(lastCam); }
      else if (falling) ctx.veil?.(0, PLAY.veilIn);
      return true;
    },
    // Try again: the snapshot 5 s before the end (sim/glider/retry.js), lifted clear of the surface, the controls neutral, under a quick
    // veil; a flight with nothing kept launches afresh
    retry() {
      if (!S.active || !S.craft || S.veilT) return false;
      const other = proOn() !== S.pro;   // another flight picked since this one began: the retry flies it from the same point
      if (S.game) { const course = S.course; endCard?.hide(); veiled(() => beginCourse(course), PLAY.retryOut, PLAY.retryIn); return true; }   // a course: from its start
      const snap = retries.pick(S.tFlight, { sinceRetryS: (land.endT ?? tReal) - S.retryT });   // to the crash, not to this press (the replay and the card take seconds)
      if (!snap) return self.again();
      endCard?.hide();
      veiled(() => {
        const c = S.craft;
        restore(c, snap, surface);
        if (other) { begin(inPlace(polar)); S.retries++; return; }
        retries.cut(snap); S.tFlight = snap.tFlight; S.retryT = tReal; S.retries++;
        S.upright = c.p.y - polar.footM - groundY(c.p.x, c.p.z) < PLAY.uprightBelowM && height(c.p.x, c.p.z) >= 0 ? 1 : 0;   // the pilot as the line had them, not as the crash left them
        afterCut(c);
      }, PLAY.retryOut, PLAY.retryIn);
      return true;
    },
    surface,
    fromStart(id) {
      if (!S.active || !svc()?.get?.('birthplace')?.list?.().some((r) => r.id === id)) return { ok: false, why: 'unknown' };
      S.startTo = id;
      return { ok: true };
    },
    // a course flown from its start now (the menu card's plate as it closes, the end card's Next, the page test), saved as the pick
    startCourse(id) {
      const c = courseOf(id);
      if (!c) return false;
      ctx.setCourse?.(c.id); S.picked = c.id;
      if (!S.active || !S.craft || S.veilT) return S.active;
      veiled(() => beginCourse(c));
      return true;
    },
    // the scripted pilot's hands: in a course, and (ring: a course's id) to that course's start ring in free flight
    autopilot(on, ring = null) { S.auto = !!on; const g = on && ring ? S.starts.find((q) => q.id === ring) : null; S.toRing = g ? createCoursePilot({ type: 'ring', gates: [g] }, { surfaceAt: surface }) : null; },
    runNow() { if (S.run) S.run.going = true; },   // the run down the ramp started, as a held W starts it (the page tests, the captures)
    again(other = null) {
      if (!S.active) return false;
      if (other) ctx.setCraft?.(other);
      hourHome(0);   // a ring course's hour goes first: the search reads the lake's wind at the flight's own hour for its ramp
      veiled(() => { dropCourse(); begin(launch()); });   // the search under the veil, once the screen is dark
      return true;
    },
    step(dt) {
      if (!(dt > 0)) return;
      tReal += dt;
      if (S.lift != null) { ctx.veil?.(0, S.lift); S.lift = null; }
      if (S.veilT) { S.veilT.t -= dt; if (S.veilT.t <= 0) { const v = S.veilT; S.veilT = null; v.fn?.(); S.lift = v.inS; } }
      if (S.pending && !S.active) {
        // too late (the boat keeps her keys: a T swap waits PLAY.pendingS at most), or another pick; a menu entry (the card's go button,
        // a reload that carried the glider) waits under the switch's veil as long as the pipelines and the trees take: the player chose it
        if ((S.pending.entry !== 'menu' && tReal - S.pending.t > PLAY.pendingS) || ctx.played?.() !== 'boat') S.pending = null;
        else { readTrees(); if (ctx.render?.() && treesIn()) self.swap(S.pending.entry); }
      }
      // a start picked in flight, once the card is gone; before a craft's relaunch below, as the start's Launch flies the craft picked
      if (S.startTo && S.active && !ctx.card?.() && !S.veilT) { const id = S.startTo; S.startTo = null; veiled(() => startAt(id)); }
      if (!S.active || !S.craft) { ctx.gusts?.()?.off(); return; }   // the drawn gusts go with the glider
      readTrees();
      // another course picked on the menu card (or free flight): flown when it closes
      if ((ctx.course?.() ?? '') !== S.picked && !ctx.card?.() && !S.veilT) { const c = courseOf(ctx.course?.() ?? ''); if (c) self.startCourse(c.id); else { S.picked = ''; self.again(); } return; }
      // another craft picked on the menu card: launched when it closes (a course it flies starts again in it; one it does not: a free flight)
      if (pick() !== polar.id && !ctx.card?.() && !S.veilT) { if (S.course?.crafts.includes(pick())) self.retry(); else self.again(); return; }
      // another flight picked (Arcade or Sim): flown from the next launch or retry, said once a pick once the card is gone
      if (!ctx.card?.() && !S.veilT) sayMode();
      if (!ctx.headless) stepPad(dt);
      if (S.viewEdge) { S.viewEdge = false; const v = cam.views; self.setView(v[(v.indexOf(cam.mode) + 1) % v.length]); }
      stepFlight(dt);
      markShow();
      if (S.tip > 0 && !S.run && !S.winch) { S.tip -= dt; if (S.tip <= 0) tip(TIPS.bank); }   // the first flight's lines once flying
      if (S.brakeTip > 0 && !S.run && !S.winch) { S.brakeTip -= dt; if (S.brakeTip <= 0) tip(TIPS.brake); }
      const c = S.craft, V = FM.airspeed(c);
      if (!S.ringTip && S.tFlight >= TIPS.ring.afterS && rings().some((g) => Math.hypot(g.at[0] - c.p.x, g.at[1] - c.p.y, g.at[2] - c.p.z) < TIPS.ring.withinM)) { S.ringTip = true; tip(TIPS.ring); }
      if (!S.flareTip && !S.winch && land.state === 'aloft' && sound.hAgl < TIPS.flare.belowM && !sound.overWater) { S.flareTip = true; tip(TIPS.flare); }
      if (!S.diveTip && c.p.y - S.launch.at.p.y >= TIPS.dive.climbM) { S.diveTip = true; tip(TIPS.dive); }
      S.climb += (c.v.y + c.w.y - S.climb) * (1 - Math.exp(-dt / 10));   // her climb over the last 10 s (the helicopter's aim)
      const hLake = c.p.y - polar.footM;
      if (land.state === 'aloft' && !S.run && !S.winch) stepGoals(dt, c, hLake);
      dials?.paint({ x: c.p.x, z: c.p.z, heading: c.heading, iasMs: FM.indicated(c), heightM: hLake, groundM: groundY(c.p.x, c.p.z), climbMs: S.vario, bestM: goals.best, ticks: goals.reached, wave: !!ctx.waveDay?.(), flow: c.flow ?? 0 }, dt);
      ctx.heli?.()?.glider?.({ x: c.p.x, y: c.p.y, z: c.p.z, vx: c.v.x + c.w.x, vy: c.v.y + c.w.y, vz: c.v.z + c.w.z, wx: c.w.x, wz: c.w.z, climb: S.climb,
        headingDeg: c.heading / DEG, turnDegS: (c.kTurn ?? 1) * Math.tan(c.bank) * GRAV / Math.max(V, 1) / DEG });
      fillDrawPose();
      let pose = drawPose, nFx = moteN + sprayN;
      if (land.state === 'aloft' || land.state === 'flare') poses.push(tReal, drawPose);
      // the crash's particles alone: the thermals' pollen, held still while the replay runs back, hung over it as pale dots
      else if (land.state === 'crash') { pose = show.pose(showPose); if (pose) pose.t = tReal; nFx = show.fx(motes, 0, MOTES_MAX); }
      else if (land.state === 'ended' && (land.end?.grade === 'settle' || land.end?.grade === 'water')) pose = null;
      S.shown = pose;
      ctx.render?.()?.update(pose, motes, nFx, lastCam.pos ?? undefined, (ctx.screenH?.() ?? 720) / 2 / Math.tan(((lastCam.fov ?? 50) * DEG) / 2));
      stepSmoke(dt, c);
      // free flight's start rings and their names, from this frame's eye
      const starts = rings();
      ctx.gates?.()?.setStarts(starts);
      names?.paint(named(starts), lastCam, ctx.aspect?.() ?? 16 / 9, globalThis.innerWidth ?? 1280, globalThis.innerHeight ?? 720,
        (id) => medalOf(courseOf(id), polar.id, (ctx.bests?.() ?? {})[bestKey(id, polar.id, flightOf(S.pro))] ?? null));
      // the gusts the wing feels, drawn on the lake and the meadows from this frame's eye (render/gustDraw.js)
      const gd = ctx.gusts?.();
      if (gd) {
        const e = lastCam.pos;
        if (e) { gustEye.x = e[0]; gustEye.y = e[1]; gustEye.z = e[2]; }
        if (e && air.drawn(gustEye, gd.rows, 0)) gd.write(); else gd.off();
      }
    },
    camera(dt, c, orbit = null) {
      if (tReal < S.holdUntil) return S.held ?? c;
      if (!S.active || !S.craft) return c;
      if (padLook) { orbit = orbit ? [orbit[0] + padLook[0], orbit[1] + padLook[1]] : padLook; padLook = null; }
      if (land.state === 'crash') {
        const out = show.camera(crashCam, dt, ctx.aspect?.() ?? 16 / 9);
        stepMotes(out.pos);
        Object.assign(lastCam, out, { pos: [...out.pos], target: [...out.target], up: [...out.up] });
        return out;
      }
      if (S.run) { const out = runCam(); stepMotes(out.pos); Object.assign(lastCam, out, { pos: [...out.pos], target: [...out.target], up: [...out.up] }); return out; }
      const k = S.craft, wn = S.winch ? 0 : 1, Vg = Math.hypot(k.v.x + k.w.x * wn, k.v.y + k.w.y * wn, k.v.z + k.w.z * wn) || 1;   // under the winch: the launch's own velocity
      camPose.x = drawn.x; camPose.y = drawn.y; camPose.z = drawn.z;
      camPose.vx = k.v.x + k.w.x * wn; camPose.vy = k.v.y + k.w.y * wn; camPose.vz = k.v.z + k.w.z * wn;
      camPose.heading = drawn.heading; camPose.turn = (k.kTurn ?? 1) * Math.tan(drawn.bank) * GRAV / Math.max(drawn.airspeed, 1); camPose.bank = drawn.bank; camPose.gamma = Math.asin(Math.max(-1, Math.min(1, camPose.vy / Vg)));
      camPose.pitch = drawnPitch(); camPose.airspeed = drawn.airspeed; camPose.vTrim = sound.vTrim; camPose.vTop = sound.vTop;
      const out = cam.step(dt, camPose, orbit, { groundAt: height, crownsAt: surface, aspect: ctx.aspect?.() ?? 16 / 9, reduced: !!ctx.reduced?.() });
      stepMotes(out.pos);
      Object.assign(lastCam, out, { pos: [...out.pos], target: [...out.target], up: [...out.up] });
      return out;
    },
    // the ground point under the craft (the busy lake, the kayaks' launch), its heading and its height
    pose() { const p = S.craft?.p; return S.active && p ? { x: p.x, z: p.z, heading: S.craft.heading, alt: p.y, craft: polar.id } : null; },
    trail: () => trail.points,   // the flight's track (its lens on the chart draws it in the boat's track's place)
    // the glider's sky while it flies (render/clouds.js update's air): the cumulus over the strong thermals round the craft (sim/thermalClouds.js),
    // re-read once a real second and at once when the hour moves (a clock cut); version counts the re-reads; null on the ground
    sky() {
      const c = S.craft;
      if (!S.active || !c) return null;
      const hour = ctx.hour(), C = THERMAL_CLOUDS;
      if (tReal - skyRec.t >= C.refreshS || Math.abs(hour - skyRec.hour) >= C.hourStep || skyRec.air !== air) {
        const n = air.lives(c.p, C.reachM, skyLives, C.decayS);
        skyRec.n = pickClouds(skyLives, n, { ceilM: skyRec.ceilM, tReal }, skyRec.clouds);
        skyRec.x = c.p.x; skyRec.z = c.p.z; skyRec.t = tReal; skyRec.hour = hour; skyRec.air = air; skyRec.version++;
      }
      return skyRec;
    },
    // the glider's lens on the chart (ui/chart/flightLayer.js): the craft and its heights, its track, the air the sim holds now (the live
    // thermals within LIFT.nearM, the region rows' ridges with the wind onto each face), where it can land (the region rows' fields, the
    // beaches round its launch), its launch and the glide's reach from here; null while it does not fly
    chart() {
      const c = S.craft;
      if (!S.active || !c || (land.state !== 'aloft' && land.state !== 'flare')) return null;
      const p = c.p, hLake = p.y - polar.footM, near = (x, z, m) => Math.hypot(x - p.x, z - p.z) < m;
      const n = air.cues(p, chartCues, 8, LIFT.nearM), site = S.launch?.site ?? null;
      const wt = ctx.windT?.() ?? 0, wf = S.launch?.airs?.wind ?? ctx.windField, windAt = (x, z) => wf?.sample?.(x, z, wt) ?? null;   // a course's wind in a course
      if (site && beaches.key !== site.slope) {   // the beaches round the launch: read once a launch (a few thousand height reads)
        const cv = {};
        beaches.key = site.slope;
        beaches.cells = beachCells({ height, beachAt, urbanAt: (x, z) => cover.coverOf(x, z, cv).urban, x: site.slope.x, z: site.slope.z });
      }
      return {
        craft: polar.id, x: p.x, z: p.z, heading: c.heading, heightM: hLake, aglM: hLake - groundY(p.x, p.z), varioMs: S.vario,
        track: trail.points,
        thermals: chartCues.slice(0, n).map((q) => ({ x: q.x, z: q.z, strength: q.strength, launch: q.launch })),
        ridges: (sites?.ridges ?? []).filter((r) => r.path.some(([x, z]) => near(x, z, 8000))).map((r) => {
          const m = r.path[Math.floor((r.path.length - 1) / 2)], w = windAt(m[0], m[1]);
          const intoMs = w ? ridgeInto(r, w) : 0;
          return { id: r.id, path: r.path, side: r.side ?? 1, intoMs, works: intoMs >= RIDGE_WORKS_MS };
        }),
        fields: (sites?.fields ?? []).filter((f) => near(f.centre[0], f.centre[1], 12000)),
        beaches: beaches.cells,
        launch: site ? { x: site.slope.x, z: site.slope.z, facingDeg: site.facingDeg ?? null } : null,
        reach: reachRing({ x: p.x, z: p.z, heightM: hLake, best: bestGlide(polar, rho(p.y)), wind: { vx: airRec.wx, vz: airRec.wz } }),
      };
    },
    view() { return { view: cam.mode, state: land.state }; },
    // the page's beds: the wind at the ear is the airspeed, the boat's sounds far off, the glider's own adjust on the wind
    beds() { return S.active ? { earWind: sound.airspeed, camDistMin: PLAY.boatFarM, windAdjust: (o) => gliderWind(o, sound) } : null; },
    // a fixed pose for captures and tests: the craft at (x, y, z) heading h (rad), bank b (rad), climbing at climb m/s (its speed kept),
    // stepping on from there; a cut: the flight's kept seconds start again here. With speed (m/s) nothing of the flight before is
    // kept: that airspeed, still air to ease from, no flow, a whole tick to the next frame (a film take flown the same every run)
    place({ x, y, z, heading = 0, bank = 0, climb = 0, speed = null } = {}) {
      if (!S.craft) return false;
      S.run = null; S.winch = null;   // flying from the pose: off any ramp or runway
      if (speed != null) { const k = S.craft; k.w.x = 0; k.w.y = 0; k.w.z = 0; if (!S.pro) k.flow = 0; S.acc = 0; }
      const c = S.craft, V = speed ?? FM.airspeed(c), h = Math.sqrt(Math.max(0, V * V - climb * climb)); c.p.x = x; c.p.y = y; c.p.z = z; c.heading = heading; c.bank = bank; c.held = null; if (!S.pro) c.drop = 0;
      c.v.x = Math.sin(heading) * h; c.v.y = climb; c.v.z = -Math.cos(heading) * h;
      FM.poseOf(c, prev); FM.poseOf(c, cur); Object.assign(drawn, cur); fillDrawPose(); cam.reset(); land.reset(); S.endShown = false; watch.reset();
      show.end(); endCard?.hide(); sound.cut = 0; dials?.show(S.active); poses.clear(); retries.clear(); S.tFlight = 0; retries.push(c, 0);
      return true;
    },
    // a film take's camera (?filmcam=1; tools/film/glider.mjs): the pose { pos, target, fov, up? } is drawn in the view's place until a
    // null hands the view back (up: a camera that rolls; the world's without); a pose { head } is a pilot's head on the view's own eye
    // (filmHead); answers where the wing is drawn, its bank and its velocity over the ground, for the take's next pose
    film(pose) {
      if (ctx.film && pose !== undefined) filmCam = pose && (pose.head ? { head: { ...pose.head } } : { pos: [...pose.pos], target: [...pose.target], up: pose.up ? [...pose.up] : [0, 1, 0], fov: pose.fov, near: pose.near ?? 0.5 });
      const k = S.craft;
      if (!k) return null;
      // on the ramp the pilot's own pace down the deck; on the cable the launch's velocity; else the flight's over the ground
      const run = S.run ? (S.run.going ? drawn.airspeed : 0) : -1, wn = S.winch ? 0 : 1;
      const v = run >= 0 ? [Math.sin(drawn.heading) * run, 0, -Math.cos(drawn.heading) * run] : [k.v.x + k.w.x * wn, k.v.y + k.w.y * wn, k.v.z + k.w.z * wn];
      return { x: drawn.x, y: drawn.y, z: drawn.z, heading: drawn.heading, bank: drawn.bank, vx: v[0], vy: v[1], vz: v[2] };
    },
    // a film take's low pass: hands off, the arcade's guard keeps the craft's feet m over the lake in place of its own
    // ARC.guard.waterM (null: the game's height again)
    lowPass(m) { if (ctx.film) filmWaterM = m == null ? undefined : m + polar.footM; },
    // a film take without the courses' world marks (a course's gates, banners and target rings: render/gates.js; free flight's start
    // rings and their names, which then begin no course), or with them again; a course flies and scores on
    marks(on) { if (!ctx.film) return; S.marks = !!on; if (S.course) ctx.gates?.()?.setCourse(on ? S.course : null, Math.max(0, S.game.view.next)); },
    hold(keys) { const c = held.has('KeyC'); held.clear(); for (const k of keys ?? []) held.add(k); if (!c && held.has('KeyC')) S.viewEdge = true; },   // the page tests' and captures' hands (C pressed: the next view)
    get hands() { return { roll: +ctl.roll.toFixed(3), pitch: +ctl.pitch.toFixed(3), finger: !!finger, pad: { roll: padIn.roll, pitch: padIn.pitch } }; },   // the merged command and its sources (the page tests)
    column: (y) => columnAt(y),   // the launch column's centre at height y (where the eagle circles), or null
    get cam() { return cam; },
    get craft() { return S.craft; },
    stats() {
      const c = S.craft;
      return { active: S.active, craftId: polar.id, mode: flightOf(S.pro), arcade: S.pro || !c ? null : { brake: +c.brake.toFixed(2), flow: +c.flow.toFixed(2) }, swing: { roll: +(drawnSwing.roll / DEG).toFixed(2), pitch: +(drawnSwing.pitch / DEG).toFixed(2) }, brake: brake.map((b) => +b.toFixed(2)), state: S.pending || (S.active && !c) ? 'launch' : S.run ? (S.run.going ? 'run' : 'stand') : S.winch ? 'winch' : land.state,
        winch: S.winch ? { state: S.winch.W.state, aglM: +S.winch.W.pose.aglM.toFixed(1), runway: S.launch?.winch?.id ?? null, held: S.winch.W.state === 'wait' && !!ctx.dark?.() } : null, end: land.end, view: cam.mode, upright: +S.upright.toFixed(2), gear: +S.gear.toFixed(2), launch: S.launch ? { site: S.launch.site.source, id: S.launch.site.id, at: S.launch.at.p, heading: +S.launch.at.heading.toFixed(3), ridge: !!S.launch.ridge, ramp: S.launch.ramp?.id ?? null, runway: S.launch.winch?.id ?? null } : null,
        craft: c ? { x: +c.p.x.toFixed(1), y: +c.p.y.toFixed(1), z: +c.p.z.toFixed(1), heading: +(c.heading / DEG).toFixed(1), bank: +(c.bank / DEG).toFixed(1), airspeed: +FM.airspeed(c).toFixed(2), climb: +(c.v.y + c.w.y).toFixed(2), path: +(Math.atan2(c.v.y - (c.drop ?? 0), Math.hypot(c.v.x, c.v.z)) / DEG).toFixed(2), agl: +(c.p.y - polar.footM - surface(c.p.x, c.p.z)).toFixed(2), vario: +S.vario.toFixed(2) } : null,
        air: air.view(), wind: [+airRec.wx.toFixed(2), +airRec.wz.toFixed(2)], hour: +ctx.hour().toFixed(2),
        motes: moteN, tReal: +tReal.toFixed(2), loop: S.loop?.state ?? null, pass: S.lastHeli ? { ...S.lastHeli } : null, sound: { ...sound },
        crash: show.stats(), tFlight: +S.tFlight.toFixed(2), retries: S.retries, kept: retries.count, trees: canopy.trees,
        shown: S.shown ? { x: +S.shown.x.toFixed(1), y: +S.shown.y.toFixed(1), z: +S.shown.z.toFixed(1) } : null,
        eye: lastCam.pos ? { pos: [...lastCam.pos], target: [...lastCam.target], up: [...lastCam.up], fov: lastCam.fov } : null,
        course: S.game ? { id: S.course.id, craft: S.game.craft, beat: !!S.beat, tones: [...S.tones], joined: S.picked === '', ...S.game.view } : null, gates: ctx.gates?.()?.stats ?? null,
        starts: rings().map((g) => g.id), names: names?.stats() ?? null,
        smoke: { on: smokeOn(), ...(ctx.smoke?.()?.stats ?? {}) } };
    },
  };
  // the frame's eye taken from a camera over the view (a film take's, an air scene's: living/airScene.js): the motes placed and faded
  // round it, the gusts, the ring names and the wing's detail read from it
  self.seeFrom = (eye) => {
    if (!S.active || !S.craft || !eye?.pos) return;
    stepMotes(eye.pos);
    Object.assign(lastCam, eye, { pos: [...eye.pos], target: [...eye.target], up: [...(eye.up ?? [0, 1, 0])] });
  };
  if (ctx.film) {   // the film camera over the view: the view steps on under it, the frame's eye is the film's
    const view = self.camera;
    self.camera = (dt, c, orbit) => {
      const out = view(dt, c, orbit);
      if (!filmCam || !S.active || !S.craft) return out;
      const eye = filmCam.head ? filmHead(out, filmCam.head) : filmCam;
      self.seeFrom(eye);
      return eye;
    };
  }
  return self;
}
