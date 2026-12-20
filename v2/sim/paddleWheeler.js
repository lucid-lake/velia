// The paddle-wheeler: a generic, unnamed 46 m stern-wheel excursion boat, one model for every
// paddle-wheeler on the lake. Two ways to run her:
//   routed (play): her route is a region's `traffic` row of kind 'paddle' (src/waters/<id>.json): from her home pier and back, 8 kn
//     in open water, 4 kn on the slow legs (the no-wake water: within 183 m of the shore and all of Emerald Bay), stops on the way
//     where the row names them; a row may name more laps (`laps`: Zephyr Cove's dinner run). Her day is her cast row's timetable
//     (v2/sim/lakeLife.js: `life`): she lies at her pier until a departure, runs one lap, and is home again until the next; the clock's
//     hour places her (the lap's own timetable maths: v2/sim/tourBoat.js tourPhase), so a reload at the same ?hour finds her in the
//     same place. Without a life she loops her route on the clock and the seed. A hero passes within the first minute at a start: a
//     first birth wherever she is the start's paddle-wheeler shifts her place once within the run she is on so the player meets her
//     within a minute (paddleBirthTau: cheat on when, never on motion; at her pier, or with no pass in that run, she stays where her
//     timetable has her); from there she moves as a real 300 t boat: eased speed, a slow turn on an eased helm, braking into the stop. She
//     has right of way over the lake's traffic (it yields to her) but gives way to the player (power gives way to sail:
//     PADDLE_RUN.giveWay; she reads only his track over the ground, so she keeps clear of whatever he sails or drives): when his course
//     would bring him close she bends off her route early (or slows), passes well clear, rejoins her route and makes up the time on the
//     open lake, never into shoal water or a pier; close ahead of her she slows and backs her wheel (the glass boat's yield, scaled to
//     her size), during a give-way too. The player meets a solid hull (seven heavy circles: v2/sim/channelMarks.js createMarkBodies).
//   review: ?paddle=x,z,heading[,kn] runs her straight along a heading at a set speed (the model's review row).
// Pure: no GPU (the tests drive it).
//   const S = createPaddleWheeler({ x, z, headingDeg, kn, depthAt })                       review: straight along a heading
//   const S = createPaddleWheeler({ route, laps, life, hour, seed, tauS, birth, depthAt, piers, onBump })   routed (route: paddleRoute(row),
//                                    laps: paddleLaps(row), life: lakeLife.js lifeOf(her cast row, { lapS: paddleLapS(row) }))
//   S.post(dt, player, { hour })     the boat's tick: routed, her run or stop, the give-way and the yield to the player (his physics
//                                    state: x, z, heading, and sog + cog, his track over the ground, else u + v through the water), the bump;
//                                    hour: the day clock now (unwrapped), which releases her from her pier at a departure
//   S.boat                           { x, z, heading (rad, 0 north, + clockwise), v (m/s), wheel (rad), wheelRate (rad/s), stopped,
//                                      mode ('run' | 'stop' | 'straight'), yielding (giving way or slowed for the player), lat (m: her
//                                      bend off her route, + starboard), lagS (s behind her timetable from yielding, still to make up),
//                                      yawRate (rad/s, routed), splashT, heel (rad, + starboard down), heelV,
//                                      react (null | { t0, side (her bend, + starboard), roll, stopUntil, fleeUntil }: a hit's reaction), hornT,
//                                      home (lying at her home pier between runs: no running lights, her deck lights dimmed), due (h) }
//   S.trail                          her wake's record (render/vesselWake.js): newest first every TRAIL_DT s
//   S.emitters()                     her as a wake emitter (render/vesselWake.js): the wheel's wash, the V, the stem's foam
//   S.lights(out, o, { sunElevDeg, eye, heightAt })   her nav lights as glow records (0 by day)
//   S.targets() / S.hit(id, rule, side)   Tessie's view of her (kind 'paddle': splashed only, never knocked down: v2/sim/tessieHits.js);
//                                    the hit box runs from her stem to the back of her wheel (PADDLE_HIT.fore, .aft), not about her middle;
//                                    a hit starts her reaction (PADDLE_HIT): she rolls a few degrees away from the blow and rocks back
//                                    (a damped spring: boat.heel, rad, + starboard down), her wheel stops for wheelStopS and starts again,
//                                    then she runs off at fleeKn with her course bent away from the blow (the give-way's eased bend: her own
//                                    accel and turn rate, never a jump), and her horn blasts (boat.hornT, the sound's cue)
// Frames: x east, z south (world); her own frame x starboard, y up from the waterline, z aft (the bow at −z), as every boat's.
import { GLOW_FLOATS, NAV_GLOW, navLevel, navSector } from './night.js';
import { routeLoop, pointAt, cruiseAt, tourPhase, tourTimetable, placeAt, yieldTo } from './tourBoat.js';
import { createMarkBodies } from './channelMarks.js';
import { lifeAt, nextDep } from './lakeLife.js';
import { wrap as wrapPi } from '../../src/sim/core/math.js';

const KN = 0.514444, DEG = Math.PI / 180;
// her numbers (the lake's real stern-wheelers: 40-50 m, about 9-10 m on the guards, a 1.5 m draft, 8-10 kn cruising; the wheel
// 6-7 m across turning 12-20 rpm)
export const PADDLE = Object.freeze({
  name: null,                                 // unnamed (no real boat's name or livery is drawn)
  length: 46, beam: 10.0, hullBeam: 9.2, draft: 1.5,
  bowZ: -21.5, transomZ: 17.5,                // the hull's stem and transom (her frame, m)
  wheel: Object.freeze({ z: 21.3, y: 2.35, r: 3.2, halfW: 3.5, buckets: 16, slip: 0.22 }),   // the axle (m aft, m up), the radius, half the width, the slip
  decks: Object.freeze([1.85, 4.45, 7.05]),   // the main, the second and the sun deck (m over the water)
  cruiseKn: 8,
  accelS: 45,                                 // s: the speed's time constant (a 300 t hull on one wheel)
  shoalM: 3.2, lookM: 80,                     // she eases to a stop where the water ahead (lookM) is shallower than shoalM
});
// the north shore's two-deck boat: a 64 ft 2 in (19.6 m) excursion boat
// with a 20 ft (6.1 m) beam and 38 t gross (her operator's published figures), two decks (the main deck's saloon; the top deck open,
// its pilot house and saloon forward), a decorative wheel on each quarter. [est]: the draft, the decks' heights and the wheels' size,
// from photographs' proportions. Her frame and keys as PADDLE's; wheel.x: the two wheels' offset (m to each side), halfW each wheel's
// half width
export const PADDLE_TWO = Object.freeze({
  name: null,
  length: 19.6, beam: 6.1, hullBeam: 5.8, draft: 1.0,
  bowZ: -9.8, transomZ: 9.8,
  wheel: Object.freeze({ z: 5.9, y: 1.15, r: 1.45, halfW: 0.24, x: 3.3, buckets: 12, slip: 0.3 }),
  decks: Object.freeze([1.2, 3.6]),
  cruiseKn: 8,
  accelS: 25,
  shoalM: 2.2, lookM: 50,
});
// a paddle row's boat: its variant ('2deck': PADDLE_TWO), else the 46 m boat
export const paddleDims = (variant) => (variant === '2deck' ? PADDLE_TWO : PADDLE);
// a hit by Tessie (splashed, never knocked down: a 300 t hull): the reaction the player must see
export const PADDLE_HIT = Object.freeze({
  fore: 21.5, aft: 24.5,                      // m: the hit box from her middle to the stem, and to the back of the wheel (wheel.z + r)
  heelDeg: 4,                                 // the first roll's peak, degrees (away from the blow)
  rollS: 6.5, zeta: 0.16,                     // s: her natural roll period; the damping ratio (she rocks back two or three times)
  wheelStopS: 3,                              // s: the wheel stops (the engineer's reflex), then turns again
  wheelEaseS: 0.5,                            // s: the wheel's rate eases to a stop and back up (a wheel never jumps)
  fleeS: 25, fleeKn: 10,                      // s after the restart she runs at up to fleeKn (her accel limits it)
  bendM: 45,                                  // m: her course bent away from the blow (the give-way's eased bend)
  turnDeg: 25,                                // review row (straight): she turns this far away from the blow
});
export const TRAIL_DT = 0.5;                  // s between wake samples (render/vesselWake.js VESSEL.dt)
const TRAIL_KEEP = 40;                        // s of trail kept (the wash's life)

// the review row: "x,z,heading[,kn[,2deck]]" (m, m, degrees true, knots: the cruise's 8 by default; 2deck: the two-deck boat) →
// a pose, or null (absent, 0, junk)
export function parsePaddle(v) {
  if (v == null || v === false || v === '0' || v === 'off') return null;
  const a = String(v).split(',').map((s) => parseFloat(s));
  if (a.length < 2 || !Number.isFinite(a[0]) || !Number.isFinite(a[1])) return null;
  const headingDeg = Number.isFinite(a[2]) ? a[2] : 0, kn = Number.isFinite(a[3]) ? Math.max(0, Math.min(14, a[3])) : PADDLE.cruiseKn;
  return { x: a[0], z: a[1], headingDeg, kn, ...(String(v).split(',')[4] === '2deck' ? { variant: '2deck' } : {}) };
}

// the wheel's turn rate for a speed: the buckets move aft through the water faster than she moves ahead by the slip
export const wheelRate = (v, W = PADDLE.wheel) => v / (W.r * (1 - W.slip));

// her run (routed): the timetable's speeds (open water and the slow legs), her stops (a row names its own: row.stopS), her turn, her yield to the player
export const PADDLE_RUN = Object.freeze({
  speedKn: 4, fastKn: 8,                      // the slow legs (the pier's approach, the turn off Emerald Bay), open water
  accel: 0.055, decel: 0.05, hardDecel: 3,    // m/s²: a 300 t hull on one wheel (8 kn in ≈ 75 s); × hardDecel with the wheel backed (a yield)
  slowAheadM: 600,                            // m: she eases down ahead of a slow leg (cruiseAt)
  stopS: Object.freeze({ pier: 90 }),         // s at a stop a row does not time (her pier's stop: held until her departure when she keeps a day)
  leaveM: 200,                                // m she must run from a stop before she may stop again (a one-stop route)
  yawRate: 2.6,                               // °/s at the slow legs' speed and up (a turn of ≈ 45 m radius at 4 kn, ≈ 90 m at 8 kn)
  look: 60, arriveM: 6,                       // m: the pure-pursuit point ahead; at the stop within this
  helm: Object.freeze({ gain: 0.4, helmS: 2 }),   // the turn rate asked per radian of heading error (1/s); s for her hull to take it up
  // the close-quarters yield (the glass boat's, v2/sim/tourBoat.js yieldTo, scaled to a 46 m hull: the box from her middle): she slows
  // and backs her wheel when the player is close ahead of her and no give-way is under way (a give-way's plan sets her speed)
  yield: Object.freeze({ aheadM: 230, behindM: 30, sideM: 34, sideGrow: 0.22, stopM: 58, slowM: 210, creep: 0.25, creepDeg: 40 }),
  // the give-way (a power-driven vessel keeps out of the way of a sailing vessel): while the player is within rangeM on a course that
  // would bring him within passM of her middle in aheadS, she takes early, substantial action. Every everyS she starts a search: each
  // bend off her route (lats, m, either side) at each share of her cruise (ks), run ahead over aheadS in stepS steps (her speed law,
  // the eased bend, her helm), him held on his present course (a plan that ends stopped: on to his closest approach); she steers
  // the cheapest plan that passes passM clear (cost: perM per metre of bend, slow per share of speed given up, port for a bend to
  // port, swap for changing sides); a smaller bend or more speed only once it passes holdM wider. The search runs at most planRate
  // plan steps a second of her clock, spread over the ticks (one plan at a time; she keeps her last plan until it ends), so no frame
  // pays for a whole search. She rejoins her route when his
  // course is clear of it. The bend eases in and out (latAcc, at most latRate and never steeper than bendDeg off her route); the time
  // she falls behind her timetable while she yields is made up afterwards at catchKn over her cruise on the open-water legs (the
  // slow legs are no-wake water: time lost after her last open leg stays lost, a minute or two, and her pier stop absorbs it).
  giveWay: Object.freeze({
    rangeM: 900, aheadS: 180, passM: 115, holdM: 25, everyS: 1, stepS: 1.5, planRate: 4000,
    lats: Object.freeze([0, 50, 90, 130, 180, 240, 300]), ks: Object.freeze([1, 0.6, 0.3, 0]),
    latRate: 2, bendDeg: 30, latAcc: 0.08, catchKn: 1,
    cost: Object.freeze({ perM: 0.006, slow: 3, port: 0.4, swap: 1 }),
  }),
  clear: Object.freeze({ depthM: 3.2, pierM: 35 }),   // her target point never in water under depthM + 0.5 or within pierM of a pier
  hull: Object.freeze([-19.5, -13, -6.5, 0, 6.5, 13, 19.5]), hullR: 5.2, circleKg: 45000,   // the solid hull: m forward of her middle, radius, kg each
  rode: Object.freeze({ period: 9, tau: 3, maxOff: 0.25 }),
  warp: Object.freeze({ ms: 0.25, degS: 1.2 }),   // home from a run: her lines warp her alongside her berth (m/s onto the stop, °/s onto the berth's heading: her last leg's)
  // a hero passes within the first minute at a start: a first birth wherever she is the start's paddle-wheeler, while she is out on a
  // run, places her within that run so the player meets her within withinS (the nearest pass within nearM of his reach at every speed
  // he may make); she starts at least minM off, ahead of his bow within aheadDeg preferred; no pass in that run: no shift
  birth: Object.freeze({ withinS: 60, nearM: 400, minM: 300, closeM: 100, aheadDeg: 75, viewDeg: 35, viewS: 20, viewM: 1200, speeds: Object.freeze([2, 3.25, 4.5]), stepS: 10, probeS: 10 }),
});

// which paddle row runs on a page: the start's region's own (her home pier there), else the row whose laps come nearest the start
// within her draw distance (Emerald Bay's: Zephyr Cove's boat on her bay run), else none (a start she never comes near costs nothing)
const PADDLE_SEEN_M = 7000;   // m: render/paddleWheelerMesh.js DRAW_M
export function paddleRowFor(rows, region, at = null) {
  const own = rows.find((r) => r.region === region);
  if (own || !at) return own ?? null;
  let best = null, bd = PADDLE_SEEN_M;
  for (const r of rows) for (const lap of Object.values(paddleLaps(r))) for (let i = 0; i < lap.length; i++) {
    const a = lap[i].at, b = lap[(i + 1) % lap.length].at, d = segDist(at[0], at[1], [a[0], a[1], b[0], b[1]]);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
// her route from the region row's traffic entry: [x, z] or { at: [x, z], stop, slow } → the timetable's rows ({ at, stop, fast })
export function paddleRoute(row) {
  return Object.freeze((row?.route ?? []).map((e) => { const at = Array.isArray(e) ? e : e.at; return Object.freeze({ at: Object.freeze([at[0], at[1]]), ...(e.stop ? { stop: e.stop, name: e.name ?? e.stop } : {}), fast: !e.slow }); }));
}

// her laps: 'main' (the row's route) and any the row names (`laps`), each from her home pier back to it
export const paddleLaps = (row) => Object.freeze({ main: paddleRoute(row), ...Object.fromEntries(Object.entries(row?.laps ?? {}).map(([k, route]) => [k, paddleRoute({ route })])) });
// a lap's running time (s, her pier's stop excluded): what lakeLife.js times her runs with
export function paddleLapS(row, K = paddleRunFor(row)) {
  const laps = paddleLaps(row);
  return (lap) => { const r = laps[lap] ?? laps.main; if (!(r?.length > 1)) return 0; const tt = tourTimetable(routeLoop(r), K); return tt.period - tt.rows[0].stopS; };
}
// a seeded pick in [0, 1)
const h01 = (a, b) => { let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x5bd1e995, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// the first birth: a second of her timetable such that the player, sailing his start's heading at any of the birth's speeds, passes
// within nearM of her within withinS, closing at least closeM from where she started (she comes to meet him, not away), and she is at
// least minM off at the start (never on top of him). Preferred: in the start's view in its first viewS (within viewDeg of the
// birthplace's look bearing, within viewM: the birthplace row's own line, not the camera's), then ahead of his bow. The seed picks
// among those that pass; none: null (her place stays her timetable's).
// (from, to: the seconds of her timetable she may be placed at: the lap she is on, her pier's stop excluded)
export function paddleBirthTau(birth, { seed = 1, loop, K = PADDLE_RUN, from = 0, to = null } = {}) {
  const tt = tourTimetable(loop, K), B = K.birth, h = (birth.headingDeg ?? 0) * DEG, sx = Math.sin(h), sz = -Math.cos(h);
  const viewH = birth.look ? Math.atan2(birth.look[0] - birth.x, -(birth.look[1] - birth.z)) : h;   // the birthplace's look (the start's view line)
  const ok = [];
  const last = to == null ? tt.period : to - B.withinS;   // within a run: her whole first minute inside it (never wrapped round to her pier)
  for (let tau = from; tau < last; tau += B.stepS) {
    const p0 = placeAt(tourPhase(0, seed, loop, K, tau), loop);
    if (Math.hypot(p0.x - birth.x, p0.z - birth.z) < B.minM) continue;
    let hi = 0, fore = true, view = false;
    for (let t = 0; t <= B.viewS && !view; t += B.probeS) { const p = t ? placeAt(tourPhase(0, seed, loop, K, tau + t), loop) : p0, d = Math.hypot(p.x - birth.x, p.z - birth.z); view = d <= B.viewM && Math.abs(wrapPi(Math.atan2(p.x - birth.x, -(p.z - birth.z)) - viewH)) <= B.viewDeg * DEG; }
    for (const u of B.speeds) {
      let dmin = Infinity, f = false;
      const d0 = Math.hypot(p0.x - birth.x, p0.z - birth.z);
      for (let t = B.probeS; t <= B.withinS; t += B.probeS) {
        const p = placeAt(tourPhase(0, seed, loop, K, tau + t), loop), bx = birth.x + sx * u * t, bz = birth.z + sz * u * t, d = Math.hypot(p.x - bx, p.z - bz);
        if (d <= d0 - B.closeM) dmin = Math.min(dmin, d);
        if (d <= B.nearM && Math.abs(wrapPi(Math.atan2(p.x - bx, -(p.z - bz)) - h)) <= B.aheadDeg * DEG) f = true;
      }
      hi = Math.max(hi, dmin); fore &&= f;
    }
    if (hi <= B.nearM) ok.push({ tau, fore, view });
  }
  const pool = [(o) => o.view, (o) => o.fore, () => true].map((f) => ok.filter(f)).find((q) => q.length) ?? [];
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(h01(seed, 5151) * pool.length))].tau : null;
}

// a row's own run numbers (row.stopS: its stops' times, s): PADDLE_RUN with them, or PADDLE_RUN
// a row's own run: its stops' times (stopS) and its open-water speed (fastKn: a smaller, quicker boat's; the slow legs stay 4 kn)
// variant ('2deck'): the smaller boat's solid hull (five circles over her 19.6 m, 38 t) in place of the 46 m boat's seven
export const PADDLE_TWO_HULL = Object.freeze({ hull: Object.freeze([-7, -3.5, 0, 3.5, 7]), hullR: 3.0, circleKg: 7600 });
export const paddleRunFor = (row, variant = null) => {
  const own = row?.stopS || row?.fastKn ? { ...(row.fastKn ? { fastKn: row.fastKn } : {}), stopS: Object.freeze({ ...PADDLE_RUN.stopS, ...row.stopS }) } : null;
  if (!own && variant !== '2deck') return PADDLE_RUN;
  return Object.freeze({ ...PADDLE_RUN, ...own, ...(variant === '2deck' ? PADDLE_TWO_HULL : {}) });
};

// the distance from a point to a pier segment [x0, z0, x1, z1, …]
const segDist = (px, pz, a) => { const dx = a[2] - a[0], dz = a[3] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2)); return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
export const pierDistance = (piers, x, z, reach = 400) => { let d = Infinity; for (const p of piers) { if (Math.abs(p[0] - x) > reach || Math.abs(p[1] - z) > reach) continue; d = Math.min(d, segDist(x, z, p)); } return d; };

export function createPaddleWheeler({ x = 0, z = 0, headingDeg = 0, kn = PADDLE.cruiseKn, depthAt = null, settled = true, route = null, laps = null, life = null, hour = 13, seed = 1, tauS = null, birth = null, piers = [], onBump = null, K = PADDLE_RUN, P = PADDLE } = {}) {
  const target = kn * KN;
  // settled: she is already at her speed (a review pose and a capture see her under way at once; a real start eases up)
  const boat = { x, z, heading: headingDeg * DEG, v: settled ? target : 0, wheel: 0, wheelRate: 0, stopped: false, target, mode: 'straight', yielding: false, splashT: -1e9, heel: 0, heelV: 0, react: null, hornT: -1e9, turned: 0 };
  const trail = [];
  let trailT = 0, t = 0;
  const stats = { shoal: false, steps: 0, yields: 0, giveWays: 0, stops: 0, splashes: 0, tau: null };
  // routed: her laps (each from her home pier), the one she is on; her place at this hour (her day's timetable, or the loop on the
  // clock and the seed without one), or the first birth's shifted second within the lap she is on
  const loops = route?.length > 1 ? Object.fromEntries(Object.entries(laps ?? { main: route }).map(([k, r]) => [k, routeLoop(r)])) : null;
  let loop = loops ? loops.main : null;
  let bodies = null, circles = null, holdLeft = 0, hourNow = hour;
  const pierNear = (list) => (loops ? list.filter((p) => Object.values(loops).some((L) => L.seg.some((g) => segDist(p[0], p[1], [g.a[0], g.a[1], g.b[0], g.b[1]]) < 600))) : []);
  let nearPiers = pierNear(piers);
  if (loop) {
    const st = life ? lifeAt(life, hour) : null;
    if (st) loop = loops[st.lap] ?? loops.main;
    const tt = tourTimetable(loop, K), homeS = tt.rows[0].stopS;
    // at home (between runs, at night, boarding): at her pier until her next departure; on a run: that second of the lap
    const own = st ? homeS + st.tIn : tauS, shifted = birth && (!st || st.state === 'run') ? paddleBirthTau(birth, { seed, loop, K, ...(st ? { from: homeS, to: tt.period } : {}) }) : null;
    const tau = st && st.state !== 'run' ? 1 : shifted ?? own;
    stats.tau = tau;
    const ph = tourPhase(hour, seed, loop, K, tau), stIdx = loop.stops.findIndex((q) => q.id === ph.row.stop);
    const pAt = pointAt(loop, ph.mode === 'stop' ? ph.s - 1 : ph.s), here = ph.mode === 'stop' ? { x: ph.row.at[0], z: ph.row.at[1] } : pAt;
    Object.assign(boat, { x: here.x, z: here.z, heading: Math.atan2(pAt.dx, -pAt.dz), v: ph.v, s: ph.s, mode: ph.mode, stop: ph.mode === 'stop' ? ph.row.stop : null,
      stopIdxAt: stIdx, stopIdx: (stIdx + 1) % loop.stops.length, stopLeft: ph.mode === 'stop' ? Math.max(1, ph.row.stopS - ph.tIn) : 0,
      lat: 0, latV: 0, lagS: 0, yawRate: 0, home: false, due: null });
    if (st && st.state !== 'run') holdHome(st.due, st.lap);
    circles = K.hull.map((f, i) => ({ id: `paddle:${i}`, f, x: boat.x, z: boat.z, r: K.hullR, mass: K.circleKg }));
    bodies = createMarkBodies(circles, { onBump, rode: K.rode });
  }
  // lying at her home pier until the day clock reaches `due` (h), then away on `lap`; time still owed from yielding ends there
  function holdHome(due, lap) { boat.home = true; boat.boarding = due - hourNow <= life.board; boat.due = due; boat.dueLap = lap; boat.stopLeft = Infinity; boat.lagS = 0; }
  function leaveHome() {
    const L = loops[boat.dueLap] ?? loops.main;
    if (L !== loop) { loop = L; roomOf.clear(); boat.s = 0; boat.stopIdxAt = 0; boat.stopIdx = 1 % loop.stops.length; }
    boat.home = false; boat.boarding = false; boat.due = null; boat.stopLeft = 0;
  }
  // alongside her home pier: the lines bring her onto the berth (her place at the stop, her last leg's heading), a slow warp, never a jump
  function warpAlongside(dt) {
    const st = loop.stops[0], p = pointAt(loop, st.s - 1), want = Math.atan2(p.dx, -p.dz), dx = st.at[0] - boat.x, dz = st.at[1] - boat.z, d = Math.hypot(dx, dz);
    if (d > 1e-3) { const k = Math.min(1, K.warp.ms * dt / d); boat.x += dx * k; boat.z += dz * k; }
    const e = wrapPi(want - boat.heading), r = K.warp.degS * DEG * dt;
    boat.heading = wrapPi(boat.heading + Math.max(-r, Math.min(r, e)));
  }
  const clearAt = (px, pz) => (!depthAt || depthAt(px, pz) >= K.clear.depthM + 0.5) && (!nearPiers.length || pierDistance(nearPiers, px, pz) >= K.clear.pierM);
  // the nearest distance along the loop to (x, z), searched within ±win of her own progress
  const project = (px, pz, guess, win = 40) => { let best = guess, bd = Infinity; for (let ds = -win; ds <= win; ds += 2) { const p = pointAt(loop, guess + ds), d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = guess + ds; } } const L = loop.length; return ((best % L) + L) % L; };
  const vc = K.speedKn * KN;
  // the bend's lateral rate at speed v: latRate, and never a steeper line off her route than bendDeg (slow, she bends gently)
  const latCap = (v) => Math.min(K.giveWay.latRate, Math.max(0.2, v) * Math.tan(K.giveWay.bendDeg * DEG));
  // the lateral bend toward `want` (m, + starboard of her route): its rate eased up and down at latAcc, at most latRate
  function latStep(dt, want) {
    const G = K.giveWay, e = want - boat.lat;
    // within 5 cm and slow enough to stop in one tick at latAcc: settle on it
    if (Math.abs(e) < 0.05 && Math.abs(boat.latV) <= G.latAcc * dt) { boat.lat = want; boat.latV = 0; return; }
    const vWant = Math.sign(e) * Math.min(latCap(boat.v), Math.sqrt(2 * G.latAcc * Math.abs(e)));
    boat.latV += Math.max(-G.latAcc * dt, Math.min(G.latAcc * dt, vWant - boat.latV));
    boat.lat += boat.latV * dt;
  }
  // the widest bend toward `L` (m, + starboard) that keeps her line at s in clear water all the way out from her route (10 m steps;
  // each side's clear width at each 10 m of route is kept until the next plan)
  const roomOf = new Map(), roomMax = Math.max(...K.giveWay.lats);
  function room(s, L) {
    const sg = Math.sign(L), key = Math.round(s / 10) * 2 + (sg > 0 ? 1 : 0);
    let w = roomOf.get(key);
    if (w == null) {
      const p = pointAt(loop, Math.round(s / 10) * 10);
      w = 0; while (w < roomMax && clearAt(p.x - p.dz * sg * (w + 10), p.z + p.dx * sg * (w + 10))) w += 10;
      roomOf.set(key, w);
    }
    return sg * Math.min(Math.abs(L), w);
  }
  // the player's velocity over the ground: his sog along his cog (current and leeway in), else surge u along his heading and sway v
  // to starboard (a state without a ground track)
  const velOf = (S) => {
    if (Number.isFinite(S.sog) && Number.isFinite(S.cog)) return [S.sog * Math.sin(S.cog), -S.sog * Math.cos(S.cog)];
    const h = S.heading ?? 0, u = S.u ?? 0, w = S.v ?? 0;
    return [u * Math.sin(h) + w * Math.cos(h), -u * Math.cos(h) + w * Math.sin(h)];
  };
  // one plan (bend L, share k of her cruise) run ahead from now against the player on his present course: the nearest pass (m, her
  // middle to his; cut short once it is under floor; stopped at its end: to his closest approach); the bend narrows where the water
  // does (room). planSteps counts the steps run.
  let planSteps = 0;
  function planMin(L, k, px, pz, vx, vz, floor = 0) {
    const G = K.giveWay, dt = G.stepS, segs = loop.seg, n = segs.length, len = loop.length;
    // the segment under s, walked forward from the last (s only grows within a plan)
    const seek = (c, s) => { const w = ((s % len) + len) % len; if (w < segs[c].s0) c = 0; while (c < n - 1 && w > segs[c].s0 + segs[c].L) c++; return c; };
    // her own steer, coarse: the speed law, the eased bend, the helm's pursuit of the bent point a look ahead
    let s = boat.s, lat = boat.lat, latV = boat.latV, v = boat.v, x = boat.x, z = boat.z, h = boat.heading, yr = boat.yawRate, dmin = Math.hypot(px - x, pz - z), tEnd = 0;
    let ci = seek(0, s), cl = seek(ci, s + K.look);
    for (let t = dt; t <= G.aheadS; t += dt) {
      planSteps++;
      ci = seek(ci, s); cl = seek(cl, s + K.look);
      const g = segs[ci], q = segs[cl];
      const vT = k * (g.fast ? K.fastKn : K.speedKn) * KN, dv = (vT < v ? -K.decel * (k === 0 ? K.hardDecel : 1) : K.accel) * dt;
      v = Math.max(0, dv < 0 ? Math.max(vT, v + dv) : Math.min(vT, v + dv));
      const e = L - lat, vw = Math.sign(e) * Math.min(latCap(v), Math.sqrt(2 * G.latAcc * Math.abs(e)));
      latV += Math.max(-G.latAcc * dt, Math.min(G.latAcc * dt, vw - latV)); lat += latV * dt;
      if (Math.abs(L - lat) < Math.abs(latV) * dt * 0.5) { lat = L; latV = 0; }
      const qx = (q.b[0] - q.a[0]) / q.L, qz = (q.b[1] - q.a[1]) / q.L, wl = (((s + K.look) % len) + len) % len - q.s0;
      const tx = q.a[0] + qx * wl, tz = q.a[1] + qz * wl;
      if (Math.abs(lat) > 0.5 && !clearAt(tx - qz * lat, tz + qx * lat)) { lat = room(s + K.look, lat); latV = 0; }
      const r = K.yawRate * DEG * Math.max(0.25, Math.min(1, v / vc)), eh = wrapPi(Math.atan2(tx - qz * lat - x, -(tz + qx * lat - z)) - h);
      yr += (Math.max(-r, Math.min(r, eh * K.helm.gain)) - yr) * (1 - Math.exp(-dt / K.helm.helmS));
      h = wrapPi(h + yr * dt);
      x += Math.sin(h) * v * dt; z -= Math.cos(h) * v * dt;
      const gx = (g.b[0] - g.a[0]) / g.L, gz = (g.b[1] - g.a[1]) / g.L, wi = ((s % len) + len) % len - g.s0;
      s += Math.max(0, (x - g.a[0] - gx * wi) * gx + (z - g.a[1] - gz * wi) * gz);
      dmin = Math.min(dmin, Math.hypot(px + vx * t - x, pz + vz * t - z));
      if (dmin < floor) return dmin;
      tEnd = t;
    }
    // stopped when the window ends and a slow player still closing: she lies where she stopped, him held on his course to his closest
    // approach (a stop that only looks clear inside the window never passes)
    const rx = px + vx * tEnd - x, rz = pz + vz * tEnd - z, ww = vx * vx + vz * vz;
    const tc = v > 0 || ww < 1e-9 ? 0 : -(rx * vx + rz * vz) / ww;
    return tc > 0 ? Math.min(dmin, Math.hypot(rx + vx * tc, rz + vz * tc)) : dmin;
  }
  // the give-way (K.giveWay): { on, L (the bend she steers to, m), k (the share of her cruise) }. A search starts every everyS and
  // runs its plans over the ticks within planRate (credit: the plan steps this tick may still run); she keeps gw until it ends.
  const GW_OFF = Object.freeze({ on: false, L: 0, k: 1 });
  let gw = GW_OFF, gwT = 0, search = null, credit = 0;
  // a new search (search set), or none needed (gw off)
  function startSearch(S) {
    const G = K.giveWay, was = gw;
    gw = GW_OFF;
    if (!S || boat.home) return;
    const dx = S.x - boat.x, dz = S.z - boat.z, d = Math.hypot(dx, dz), [vx, vz] = velOf(S);
    // a threat: his course against hers along her route at her cruise (her own bend left out, so the plan stays steady while she bends)
    const p = pointAt(loop, boat.s), vc0 = Math.max(boat.v, cruiseAt(loop, boat.s, K)), wx = vx - p.dx * vc0, wz = vz - p.dz * vc0, ww = wx * wx + wz * wz;
    const tc = ww < 1e-6 ? 0 : -(dx * wx + dz * wz) / ww, dc = Math.hypot(dx + wx * Math.max(0, tc), dz + wz * Math.max(0, tc));
    const threat = d < G.rangeM && tc > 0 && tc < G.aheadS && dc < G.passM;
    if (!threat && Math.abs(boat.lat) < 0.5 && was.k >= 1) return;
    if (d > G.rangeM) return;
    // the plans cheapest first: the first that passes clear is hers; none: the one that passes widest
    const C = G.cost, side = Math.sign(was.L), plans = [];
    for (const k of G.ks) for (const a of G.lats) for (const sg of a ? [1, -1] : [1]) {
      plans.push({ L: a * sg, k, cost: a * C.perM + (1 - k) * C.slow + (sg < 0 && a ? C.port : 0) + (side && a && sg !== side ? C.swap : 0) });
    }
    plans.sort((p, q) => p.cost - q.cost);
    roomOf.clear();
    search = { plans, i: 0, was, threat, pick: null, safest: null };
    gw = was;
  }
  function giveWay(dt, S) {
    const G = K.giveWay;
    gwT -= dt;
    if (search && (!S || boat.home)) search = null;
    if (!search) {
      if (gwT > 0) return gw;
      gwT = G.everyS;
      credit = 0;
      startSearch(S);
      if (!search) return gw;
    }
    // this tick's share of the search: whole plans while credit lasts, the player as he is now
    credit = Math.min(credit, 0) + G.planRate * dt;
    const Q = search, [vx, vz] = velOf(S);
    while (credit > 0 && Q.i < Q.plans.length && !Q.pick) {
      const o = Q.plans[Q.i++], need = G.passM + (Math.abs(o.L) < Math.abs(Q.was.L) || o.k > Q.was.k ? G.holdM : 0);
      planSteps = 0;
      o.m = planMin(o.L, o.k, S.x, S.z, vx, vz, Q.safest ? Math.min(need, Q.safest.m + 1) : 0);
      credit -= planSteps;
      if (o.m >= need) Q.pick = o;
      else if (!Q.safest || o.m > Q.safest.m + 1) Q.safest = o;
    }
    if (!Q.pick && Q.i < Q.plans.length) return gw;
    const pick = Q.pick ?? Q.safest;
    search = null;
    gw = { on: Q.threat || pick.L !== 0 || pick.k < 1, L: pick.L, k: pick.k };
    if (gw.on && !Q.was.on) stats.giveWays++;
    return gw;
  }
  // the routed run (the glass boat's steer: v2/sim/tourBoat.js, without her kayaks)
  function steer(dt, S) {
    if (holdLeft > 0) { holdLeft -= dt; }
    if (boat.mode === 'stop') {
      boat.v = Math.max(0, boat.v - K.decel * dt);
      if (boat.home && boat.stopIdxAt === 0) warpAlongside(dt);
      if (boat.home && hourNow >= boat.due) leaveHome();
      boat.stopLeft -= dt;
      if (boat.stopLeft <= 0) { boat.mode = 'run'; boat.s = (loop.stops[boat.stopIdxAt].s + 0.5) % loop.length; boat.stop = null; boat.away = 0; }
      return;
    }
    const nx = loop.stops[boat.stopIdx], dStop = Math.hypot(nx.at[0] - boat.x, nx.at[1] - boat.z);
    let toStop = ((nx.s - boat.s) % loop.length + loop.length) % loop.length;
    if (toStop > loop.length - 60 || dStop < 40) toStop = Math.min(toStop > loop.length - 60 ? dStop : toStop, dStop);
    if ((boat.away ?? Infinity) < K.leaveM) toStop = loop.length;   // leaving the stop she just left (a one-stop route): no brake for it
    const g = giveWay(dt, S), y = yieldTo(boat, S, K), Y = K.yield, wasY = boat.yielding;
    boat.yielding = y.slow < 1 || g.on;
    if (boat.yielding && !wasY) stats.yields++;
    let slow = y.slow;
    if (y.slow < 1 && y.off > Y.creepDeg && (y.d ?? 999) > Y.stopM) slow = Math.max(slow, Y.creep);
    if (g.on) slow = Math.min(g.k, slow);
    // a hit's reaction: the wheel stopped (she coasts on her own decel), then she runs off faster, bent away from the blow
    const R = boat.react, stopped = R && t < R.stopUntil, fleeing = R && !stopped && t < R.fleeUntil;
    const brake = Math.max(dStop > K.arriveM ? 0.3 : 0, Math.sqrt(2 * K.decel * Math.max(0, toStop - K.arriveM * 0.5)));
    const errStop = dStop < 60 ? Math.abs(wrapPi(Math.atan2(nx.at[0] - boat.x, -(nx.at[1] - boat.z)) - boat.heading)) : 0;
    const base = cruiseAt(loop, boat.s, K), G = K.giveWay;
    // time lost while yielding is made up on the open-water legs once she is clear (her timetable holds)
    const catchUp = !boat.yielding && boat.lagS > 0 && base >= K.fastKn * KN - 1e-6 ? G.catchKn * KN : 0;
    const cruise = fleeing ? Math.max(base, PADDLE_HIT.fleeKn * KN) : base + catchUp;
    const want = stopped ? 0 : Math.min(cruise * slow, brake * Math.max(0.2, Math.cos(Math.min(errStop, Math.PI / 2))));
    boat.v += Math.max(-K.decel * dt * (slow < 0.5 ? K.hardDecel : 1), Math.min(K.accel * dt, want - boat.v));
    boat.v = Math.max(0, boat.v);
    // her course bent off her route: the give-way's plan, or away from a hit while she flees; eased in and out, never into shoal water or a pier
    const latBend = fleeing && !g.on ? R.side * PADDLE_HIT.bendM : g.L;
    latStep(dt, latBend && room(boat.s + K.look * 2, room(boat.s + K.look, latBend)));
    const tp = pointAt(loop, boat.s + K.look);
    let tx = tp.x - tp.dz * boat.lat, tz = tp.z + tp.dx * boat.lat;
    if (toStop < K.look * 1.2 && Math.abs(boat.lat) < 0.5) { tx = nx.at[0]; tz = nx.at[1]; }
    if (Math.abs(boat.lat) > 0.5 && !clearAt(tx, tz)) { boat.lat *= 0.9; boat.latV = 0; tx = tp.x; tz = tp.z; }
    const wantH = Math.atan2(tx - boat.x, -(tz - boat.z)), rate = K.yawRate * DEG * Math.max(0.25, Math.min(1, boat.v / vc));
    // the helm: a turn rate asked in proportion to the heading's error (at most her rate), which her hull takes up over helmS
    const rWant = Math.max(-rate, Math.min(rate, wrapPi(wantH - boat.heading) * K.helm.gain));
    boat.yawRate += (rWant - boat.yawRate) * (1 - Math.exp(-dt / K.helm.helmS));
    boat.heading = wrapPi(boat.heading + boat.yawRate * dt);
    boat.x += Math.sin(boat.heading) * boat.v * dt; boat.z -= Math.cos(boat.heading) * boat.v * dt;
    const s0 = boat.s;
    boat.s = project(boat.x, boat.z, boat.s);
    // the seconds she is behind her timetable (her route's metres not run at her leg's cruise), counted while she yields, rejoins her
    // route, brings her speed back or makes the time up; never while she brakes into a stop (an undisturbed run brakes there too)
    const ds = ((boat.s - s0) % loop.length + loop.length) % loop.length;
    const owing = boat.yielding || (boat.lagS > 0 && (Math.abs(boat.lat) > 0.5 || boat.v < base * 0.99 || catchUp > 0));
    if (owing && brake >= base) boat.lagS = Math.max(0, boat.lagS + dt - ds / base);
    boat.away = (boat.away ?? Infinity) + boat.v * dt;   // m run since she left her last stop (a one-stop route's next stop is the one she just left)
    if (dStop < K.arriveM * 2 && boat.v < 0.4 && boat.away > K.leaveM) {
      boat.mode = 'stop'; boat.stop = nx.id; boat.stopLeft = K.stopS[nx.id] ?? 90; boat.stopIdxAt = boat.stopIdx; boat.stopIdx = (boat.stopIdx + 1) % loop.stops.length; stats.stops++;
      if (life && boat.stopIdxAt === 0) { const n = nextDep(life, hourNow); holdHome(n.dep, n.lap); }   // home from her run: at her pier till the next
    }
  }
  function post(dt, S = null, { hour: hr = null } = {}) {
    if (!(dt > 0)) return;
    t += dt; stats.steps++;
    hourNow = hr ?? hour + t / 3600;
    if (loop) {
      if (boat.home) boat.boarding = boat.due - hourNow <= life.board;
      steer(dt, S);
      // the solid hull: the circles at their stations; the player's hull against them (a heavy body: she gives almost nothing)
      const hx = Math.sin(boat.heading), hz = -Math.cos(boat.heading), bs = bodies.bodies;
      for (let i = 0; i < circles.length; i++) { const nx = boat.x + hx * circles[i].f, nz = boat.z + hz * circles[i].f; if (stats.steps === 1 || !S) { bs[i].x = nx; bs[i].z = nz; bs[i].vx = 0; bs[i].vz = 0; } bs[i].x0 = nx; bs[i].z0 = nz; }
      if (S) bodies.post(S, dt, t);
    } else {
      const R = boat.react, stopped = R && t < R.stopUntil, fleeing = R && !stopped && t < R.fleeUntil;
      // her turn away from the blow once her wheel turns again (the routed run's turn rate)
      if (R && !stopped && boat.turned < PADDLE_HIT.turnDeg * DEG && boat.v > 0.3) { const dh = Math.min(PADDLE_HIT.turnDeg * DEG - boat.turned, K.yawRate * DEG * dt); boat.heading = wrapPi(boat.heading + R.side * dh); boat.turned += dh; }
      const fx = Math.sin(boat.heading), fz = -Math.cos(boat.heading);
      // shoal water ahead: the target falls to 0 (she stops short, as a skipper would)
      let want = boat.target;
      if (stopped) want = 0; else if (fleeing) want = Math.max(want, PADDLE_HIT.fleeKn * KN);
      if (depthAt) {
        let shoal = false;
        for (let d = 10; d <= P.lookM; d += 10) if (!(depthAt(boat.x + fx * (P.length / 2 + d), boat.z + fz * (P.length / 2 + d)) > P.shoalM)) { shoal = true; break; }
        stats.shoal = shoal;
        if (shoal) want = 0;
      }
      boat.v += (want - boat.v) * (1 - Math.exp(-dt / P.accelS * (want < boat.v && !stopped ? 3 : 1)));   // a stop (the wheel backed) is quicker than a start; a stopped wheel only coasts
      if (boat.v < 0.02 && want === 0) boat.v = 0;
      boat.x += fx * boat.v * dt; boat.z += fz * boat.v * dt;
    }
    boat.stopped = boat.v === 0;
    // the wheel: its rate for her speed, eased to a stop while a hit's reaction holds it (and back up after)
    const wheelWant = boat.react && t < boat.react.stopUntil ? 0 : wheelRate(boat.v, P.wheel);
    boat.wheelRate = boat.react ? boat.wheelRate + (wheelWant - boat.wheelRate) * (1 - Math.exp(-dt / PADDLE_HIT.wheelEaseS)) : wheelWant;
    // her roll after a hit: a damped spring (her natural period, a light damping), substepped so a long frame stays stable
    if (boat.heel !== 0 || boat.heelV !== 0) {
      const w = 2 * Math.PI / PADDLE_HIT.rollS, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      for (let i = 0; i < n; i++) { boat.heelV += (-w * w * boat.heel - 2 * PADDLE_HIT.zeta * w * boat.heelV) * h; boat.heel += boat.heelV * h; }
      if (Math.abs(boat.heel) < 1e-5 && Math.abs(boat.heelV) < 1e-5) { boat.heel = 0; boat.heelV = 0; }
    }
    if (boat.react && t >= boat.react.fleeUntil) boat.react = null;
    boat.wheel = (boat.wheel + boat.wheelRate * dt) % (Math.PI * 2);
    // the trail (her wake's record): every TRAIL_DT s, aged by dt
    const fx = Math.sin(boat.heading), fz = -Math.cos(boat.heading);
    for (const p of trail) p.age += dt;
    trailT -= dt;
    if (trailT <= 0) {
      trailT += TRAIL_DT;
      trail.unshift({ age: 0, x: boat.x, z: boat.z, fx, fz, v: boat.v, churn: Math.min(1.2, boat.v / (P.cruiseKn * KN)) });
      while (trail.length && trail[trail.length - 1].age > TRAIL_KEEP) trail.pop();
    }
  }
  // her nav lights (COLREGs rule 23: a power-driven vessel over 20 m: the masthead light forward, the sidelights, the stern light):
  // the masthead on the foremast, red and green on the pilothouse's wings, the stern light over the wheel's beam
  // (the two-deck boat: the masthead on the pilot house's mast, the sidelights on its sides, the stern light on her top deck's rail aft)
  const LENS = Object.freeze(P === PADDLE ? [
    { at: [16.63, 12.32, 0], c: [1.0, 0.95, 0.85], kind: 'steaming' },
    { at: [7.0, 8.3, -2.75], c: [1.0, 0.22, 0.16], kind: 'red' },
    { at: [7.0, 8.3, 2.75], c: [0.2, 1.0, 0.45], kind: 'green' },
    { at: [-PADDLE.wheel.z + 0.2, PADDLE.wheel.y + PADDLE.wheel.r + 0.9, 0], c: [1.0, 0.95, 0.85], kind: 'stern' },
  ] : [
    { at: [4.48, 8.1, 0], c: [1.0, 0.95, 0.85], kind: 'steaming' },
    { at: [4.9, 5.0, -2.3], c: [1.0, 0.22, 0.16], kind: 'red' },
    { at: [4.9, 5.0, 2.3], c: [0.2, 1.0, 0.45], kind: 'green' },
    { at: [-P.transomZ + 0.3, P.decks[1] + 1.2, 0], c: [1.0, 0.95, 0.85], kind: 'stern' },
  ]);   // (her frame: m forward, m up, m to starboard)
  function lights(out, o, { sunElevDeg = 90, eye = [0, 0, 0], heightAt = () => 0 } = {}) {
    const level = navLevel(sunElevDeg);
    if (!(level > 0) || boat.home) return 0;   // alongside her pier she shows no running lights
    const cap = Math.floor((out.length - o) / GLOW_FLOATS), fx = Math.sin(boat.heading), fz = -Math.cos(boat.heading), y0 = heightAt(boat.x, boat.z);
    let n = 0;
    for (const L of LENS) {
      if (n >= cap) break;
      const [f, y, s] = L.at, lx = boat.x + fx * f - fz * s, lz = boat.z + fz * f + fx * s, w = o + n * GLOW_FLOATS;
      const dx = eye[0] - lx, dz = eye[2] - lz, brg = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) / DEG;
      out[w] = lx; out[w + 1] = y0 + y; out[w + 2] = lz; out[w + 3] = -NAV_GLOW.size;   // a far point light (render/night.js)
      out[w + 4] = L.c[0]; out[w + 5] = L.c[1]; out[w + 6] = L.c[2];
      out[w + 7] = NAV_GLOW.radiance * level * navSector(L.kind, brg);
      n++;
    }
    return n;
  }
  return {
    boat, trail, post, lights, stats, lenses: LENS, bodies,
    get loop() { return loop; },
    get t() { return t; },
    get routed() { return !!loop; },
    setPiers(list) { nearPiers = pierNear(list ?? []); },   // the piers (their file arrives after the start)
    timetable: () => (loop ? tourTimetable(loop, K) : null),
    get lap() { return loops ? Object.keys(loops).find((k) => loops[k] === loop) : null; },
    // Tessie's view (v2/sim/tessieHits.js kind 'paddle'): a 46 m hull is never knocked down; a hit splashes her (the spray at the jaw,
    // the passengers' shout is the RPG's later); the hit is counted
    // her hit box: the stem to the back of the wheel (the box's middle 1.5 m aft of hers), her guards' beam
    targets(id = 'paddle') {
      const H = P === PADDLE ? PADDLE_HIT : { fore: -P.bowZ, aft: P.wheel.x ? P.transomZ : P.wheel.z + P.wheel.r }, c = (H.aft - H.fore) / 2;
      return [{ id, kind: 'paddle', x: boat.x - Math.sin(boat.heading) * c, z: boat.z + Math.cos(boat.heading) * c, heading: boat.heading, u: boat.v, L: H.fore + H.aft, B: P.beam }];
    },
    // a hit (side: +1 she rolls to starboard, away from a blow on her port side): the splash's count, the roll's kick, the wheel's stop,
    // the run after, the horn; a second hit while she reacts kicks the roll again and starts the stop over
    // (flee: the side she bends her course to, + starboard: away from Tessie, who may be on the side she rolls toward)
    hit(id, rule = 'splash', side = 1, { flee = side } = {}) {
      if (rule !== 'splash' && rule !== 'soak') return false;
      const H = PADDLE_HIT, sg = side >= 0 ? 1 : -1, w = 2 * Math.PI / H.rollS, wd = w * Math.sqrt(1 - H.zeta * H.zeta);
      // the kick that peaks at heelDeg from rest: x(t) = v0/wd · e^(−ζωt) · sin(wd t), its first peak at wd t = atan(wd / ζω)
      const tp = Math.atan2(wd, H.zeta * w) / wd, v0 = H.heelDeg * DEG * wd / (Math.exp(-H.zeta * w * tp) * Math.sin(wd * tp));
      boat.heelV += sg * v0;
      boat.splashT = t; boat.hornT = t; stats.splashes++;
      boat.react = { t0: t, side: flee >= 0 ? 1 : -1, roll: sg, stopUntil: t + H.wheelStopS, fleeUntil: t + H.wheelStopS + H.fleeS };
      boat.turned = 0;
      return true;
    },
    // her as a wake emitter (render/vesselWake.js): the wheel's wash (7 m wide, white for seconds, the longest-lived), a stronger V
    // than the glass boat's (a 46 m displacement hull), the V's arms breaking white off her guards, the stem's foam
    emitters() {
      const W = P.wheel, k = P.length / PADDLE.length;
      // the wheel's wash: astern of a stern wheel, or along each quarter from the two side wheels (the screw's wash under her transom)
      const wash = W.x ? [{ x: -W.x, aft: W.z + W.r * 0.4, w: W.halfW * 2 + 0.4, foam: 0.7, life: 18 }, { x: W.x, aft: W.z + W.r * 0.4, w: W.halfW * 2 + 0.4, foam: 0.7, life: 18 }, { x: 0, aft: P.transomZ + 0.5, w: 1.6, foam: 0.9, life: 25 }]
        : [{ x: 0, aft: W.z + W.r * 0.4, w: W.halfW * 2, foam: 1.25, life: 40 }];
      return [{ id: 'paddle', trail, length: P.length * 0.85, kelvinAmp: 3.6 * Math.sqrt(k), kelvinAge: 14, arms: { foam: 0.55, w: 1.2, life: 9, x0: P.beam / 2 },
        noses: [[-P.bowZ - 0.4, 0]], noseR: 0.9 * Math.sqrt(k), noseFoam: 0.8,
        lines: [...wash, { x: -P.hullBeam / 2 + 0.3, aft: P.transomZ - 1, w: 1.2, foam: 0.35, life: 10 }, { x: P.hullBeam / 2 - 0.3, aft: P.transomZ - 1, w: 1.2, foam: 0.35, life: 10 }] }];
    },
  };
}
