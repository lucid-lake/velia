// The south shore's power traffic (South Lake's birthplace, phase C): two runabouts out of the Tahoe Keys and a jet ski off Ski Run,
// on the busy lake's rules (v2/living/busyLake.js: region rows, device tiers, the avoidance's evadeHeading). Their routes are the
// south-lake region's `traffic` rows of kind 'power' and 'jetski' (src/waters/<id>.json; v2/sim/regions.js trafficOf): closed loops,
// each leg in 4 m of water and 80 m off the shore (v2/tests/busy-lake.test.mjs). Generic boats by code, no names or liveries.
//   runabout  a 6.6 m bowrider: idles out of the Keys' no-wake water at 5 kn (a `slow` leg), opens the throttle, rises over the hump
//             (her bow up about 7° near 11 kn) and planes at the lap's speed (row.kn, 15–23 kn: seeded per lap); she banks into her turns
//             and slows for the sharp ones (a planing hull's turn: about 12°/s at speed).
//   jet ski   a 3.2 m sit-down ski at a recreational pace: cruising 12–18 kn (row.kn, seeded per lap), now and then a burst to 23–25 kn
//             (row.burst: [lo, hi, share of 250 m stretches]), wide S-curves either side of her loop (row.weave: amplitude m, wavelength m:
//             a turn of about 70 m radius, 7°/s), the speed eased (never a step); she rides bow-up at speed and rolls into the curves, her
//             rider leaning with her, a rooster tail of spray off the pump (roosterTail: droplets for the splash system); her loop stays
//             off the swimmers' beaches (80 m off the shore, 4 m of water, the weave included).
// Where each is when a page opens comes from the day's clock and the seed (a seeded offset run at her mean speed), so a reload at the
// same ?hour and ?seed finds them in the same places. At a sailing start, phase at most one runabout and
// one ski for a pass along the reach. They steer their own routes from then on. Power gives way: each keeps clear
// of the player, the paddle-wheeler (she has right of way), the sailboats (power gives way to sail) and the kayakers: an evasion turn
// (busyLake.js evadeHeading, no no-go cone for an engine) and a slow-down when a pass would still be close, never into shoal water
// or a pier. The player meets a soft hull (two circles each: v2/sim/channelMarks.js createMarkBodies). Each is out in her cast row's
// hours (v2/sim/lakeLife.js: a home, her hours out or hire sessions, a story; busiest at dusk), running her way from home to her
// loop and back (one nobody is near, swapM, is simply home), at most the tier's count at once; a day boat comes in, anchors on her rode
// (v2/sim/anchoredBoats.js SMALL_ANCHOR) and leaves at her hour; they stand down in a race. Tessie (v2/sim/tessieHits.js): a runabout may be knocked down (heeled hard, the engine cut, she
// rights and goes on); the jet ski's rider is splashed only (he ducks and slows; nobody goes in the water).
// Pure: no DOM, no GPU, no Math.random, no wall clock (the seed, the hour and the sim clock only).
//   const T = createPowerTraffic({ rows, cast, seed, hour, birth, depthAt, piers, tier, anchored, onBump })   cast: the cast rows (castOf: their hours out);
//                                               anchored: the day boats at anchor come (src/core/features.js anchoredBoats)
//   T.post(S, dt, t, { hour, race, others, windFromDeg })   the tick (sea.addPost); others: [{ x, z, heading, u, m }] kept clear of (the paddle-
//                                               wheeler's m is her length, the sailboats', the kayakers')
//   T.boats → [{ id, kind, x, z, heading, v, heel, trim, plane, live, docked, phase, duck, row }]   T.live → the boats out now;
//   T.drawn → out, or made fast at a dock of their own;  T.away() → the homes (moored rows) of the craft out;  T.lights(out, o, o2) → riding lights
//   T.targets() → Tessie's entries;  T.hit(id, rule, side) → bool;  T.emitters(focus) → their wakes (render/vesselWake.js)
import { routeLoop, pointAt } from '../sim/tourBoat.js';
import { createMarkBodies } from '../sim/channelMarks.js';
import { pierDistance } from '../sim/paddleWheeler.js';
import { evadeHeading, hash01 } from './busyLake.js';
import { lifeOf, outAt } from '../sim/lakeLife.js';
import { swingStep, smallSwingRadius, SMALL_ANCHOR, ridingLight } from '../sim/anchoredBoats.js';
import { navLevel, GLOW_FLOATS } from '../sim/night.js';
import { castOf } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { wrap } from '../../src/sim/core/math.js';

const DEG = Math.PI / 180, KN = 0.514444;
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// slowKn: the no-wake speed, 5 mph (4.3 kn): within 600 ft (183 m) of the shore and in Emerald Bay every leg is `slow`
// (v2/tests/lake-life.test.mjs checks the routes); swapM: a craft leaves for home or comes out only this far from the player
// wayLook: m, her look ahead on her way to and from her berth (a fairway's tight turns); anchorStepM: a boat at anchor farther than this
// from the player is not stepped; kits: a kit's own hull (the charter's cruiser, the rentals' and day boats' pontoon)
export const POWER = Object.freeze({
  swapM: 700, wayLook: 14, anchorStepM: 2500,
  power: Object.freeze({ length: 6.6, beam: 2.5, slowKn: 4.3, accel: 1.1, decel: 1.4, yawFast: 12, yawSlow: 18, bankDeg: 11, bankK: 0.95, look: 34,
    trimHumpDeg: 7, trimPlaneDeg: 2.6, humpKn: 11, planeKn: 17, hull: Object.freeze([[1.7, 1.25], [-1.7, 1.25]]), circleKg: 900 }),
  jetski: Object.freeze({ length: 3.2, beam: 1.2, slowKn: 4.3, accel: 0.9, decel: 0.8, ease: 2.5, yawFast: 14, yawSlow: 20, bankDeg: 14, bankK: 1.3, lean: 0.6, look: 24,
    trimHumpDeg: 5.5, trimPlaneDeg: 3.5, humpKn: 9, planeKn: 14, hull: Object.freeze([[0.7, 0.75], [-0.8, 0.75]]), circleKg: 380 }),
  // the jet ski's rooster tail off the pump (droplets for the splash system, living/kayaks-splash.js): per second at full rate, from k 0 at
  // fromKn to 1 at fullKn; the throw aft and up (m/s, at k 1), the droplets' size (m) and life (s)
  rooster: Object.freeze({ perS: 240, fromKn: 7, fullKn: 24, aft: Object.freeze([0.4, 2.4]), up: Object.freeze([3.0, 5.4]), side: 0.28,
    size: Object.freeze([0.003, 0.009]), life: 1.15, at: Object.freeze([1.62, 0.12]) }),
  sharpDeg: 55, sharpAheadM: 70, sharpKn: 12,   // a turn of more than sharpDeg in the next sharpAheadM: down to sharpKn
  avoid: Object.freeze({ everyS: 0.25, aheadS: 20, rangeM: 450, playerM: 60, paddleM: 75, boatM: 40, kayakM: 45, holdS: 4, stepDeg: 10, maxDeg: 80, noGoDeg: -1, slowS: 10 }),
  clear: Object.freeze({ depthM: 3.0, pierM: 30, lookM: [20, 60, 110] }),
  // One-time phase on the existing route. Leave space at launch and between passes.
  birth: Object.freeze({
    withinS: 90, nearM: 215, minM: 250, closeM: 80, speeds: Object.freeze([2, 3.25, 4.5]), stepM: 35, probeS: 5,
    boldShare: 0.18, crossingM: 38, passM: 110, viewM: 260, viewS: 10,
  }),
  // Tessie: a runabout knocked down heels to peakDeg over upS, cut engine, righted over rightS, idles holdS; the jet ski's rider ducks duckS
  knock: Object.freeze({ peakDeg: 38, upS: 0.5, rightS: 3.5, holdS: 6 }), duckS: 2.2,
  // a runabout is rocked: heel to rockDeg, engine stopped, a drift, then
  // idling away from her at idleKn until she is clearM off (then she planes again)
  // the peak heel (clip-judged cap): a runabout 22 degrees
  rock: Object.freeze({ upS: 0.6, rightS: 2.6, holdS: 3.0, idleKn: 5, clearM: 80, rockDeg: 22 }),
  kits: Object.freeze({
    cruiser: Object.freeze({ length: 8.8, beam: 2.95, accel: 0.8, decel: 1.1, yawFast: 9, yawSlow: 14, hull: Object.freeze([[2.4, 1.4], [-2.2, 1.4]]), circleKg: 2200 }),
    pontoon: Object.freeze({ length: 7.2, beam: 2.55, accel: 0.7, decel: 1.0, yawFast: 9, yawSlow: 15, bankDeg: 3, trimHumpDeg: 2, trimPlaneDeg: 1, humpKn: 9, planeKn: 16, hull: Object.freeze([[1.9, 1.3], [-1.9, 1.3]]), circleKg: 1100 }),
  }),
  tiers: Object.freeze({ full: 3, lite: 2, off: 0 }),   // boats out at once (prio order; the jet ski and the near runabout first)
  trailDt: 0.25, trailKeep: 24,
});

// a row's loop for the timetable: [x, z] or { at, slow } → { at, fast } (tourBoat.js routeLoop's shape: fast = not slow)
// a craft's home start: a row's own home; else the Tahoe City boats (tc-); else a row in a region outside South Lake's (Emerald Bay, Sand
// Harbor...) is that region's, so it never counts toward South Lake; the rest (no region, South Lake, Zephyr Cove) is South Lake's
const SOUTH_REGIONS = ['south-lake', 'zephyr-cove'];
export const homeOf = (row) => row.home ?? (String(row.id).startsWith('tc-') ? 'tahoe-city' : row.region && !SOUTH_REGIONS.includes(row.region) ? row.region : 'south');
export const loopOfRow = (row) => routeLoop((row.route ?? []).map((e) => (Array.isArray(e) ? { at: e, fast: true } : { at: e.at, fast: !e.slow })));
const meanKn = (row) => (row.kn ? (row.kn[0] + row.kn[1]) / 2 : 18);
// the place on her loop at the clock: a seeded offset run at her mean speed since midnight (deterministic per hour and seed)
export const clockS = (row, loop, seed, hour) => (((hash01(seed, strHash(row.id)) * loop.length + hour * 3600 * meanKn(row) * KN * 0.8) % loop.length) + loop.length) % loop.length;
function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
// the weave's offset (m, to starboard of her loop) at s along it
const weaveAt = (row, s) => (row.weave ? row.weave[0] * Math.sin(2 * Math.PI * s / row.weave[1]) : 0);
// the point she aims at s along her loop (the weave applied)
export function aimAt(row, loop, s) { const p = pointAt(loop, s), w = weaveAt(row, s); return { x: p.x - p.dz * w, z: p.z + p.dx * w, dx: p.dx, dz: p.dz }; }

// an open path (her way from home out to her loop, a day boat's way in to her anchor): at(s) clamped to its ends → { x, z, dx, dz }
export function openPath(pts) {
  const P = pts.map((p) => [p[0], p[1]]).filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.5), cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const length = cum[cum.length - 1];
  function at(s0) {
    const s = Math.max(0, Math.min(length, s0));
    let i = 0; while (i < P.length - 2 && cum[i + 1] < s) i++;
    const a = P[i], b = P[Math.min(i + 1, P.length - 1)], L = Math.max(1e-9, cum[Math.min(i + 1, P.length - 1)] - cum[i]), f = Math.min(1, (s - cum[i]) / L);
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L };
  }
  return { pts: P, length, at, reversed: () => openPath(P.slice().reverse()), before: (s) => P.filter((_, i) => cum[i] < s) };
}
// the nearest s on a loop to a point (her join: where her way from home meets her loop)
export function nearestS(loop, x, z, step = 5) { let best = 0, bd = Infinity; for (let s = 0; s < loop.length; s += step) { const p = pointAt(loop, s), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = s; } } return best; }
// a power craft's way out: her home, her cast row's way points, the point of her loop nearest the last of them (null: no home)
export function wayOut(row, c) {
  if (!c?.home?.at || row.anchor) return null;
  const loop = loopOfRow(row), pts = [c.home.at, ...(c.way ?? [])], last = pts[pts.length - 1], js = nearestS(loop, last[0], last[1]), j = pointAt(loop, js);
  return { path: openPath([...pts, [j.x, j.z]]), joinS: js };
}
// a day boat's way in to her anchor (her row's route, the region's edge first, the anchor last) and out again, on past the edge
export function wayIn(row) { const pts = (row.route ?? []).map((e) => (Array.isArray(e) ? e : e.at)); return openPath([...pts, row.anchor]); }

// Score legal starting points once. Prefer a visible approach ahead of the
// bow, with room to pass even if the skipper holds the initial course.
// The seeded windows separate the ski and launch. No live player tracking.
export function birthS(row, loop, birth, { seed = 1, K = POWER, knots = meanKn(row), bold = false, early = false } = {}) {
  const B = K.birth, h = (birth.headingDeg ?? 0) * DEG, sx = Math.sin(h), sz = -Math.cos(h);
  const ski = row.kind === 'jetski';
  const offset = ski ? (bold ? 46 : 25) : (bold ? 72 : 54);
  const targetS = (early ? 26 : offset) + 16 * hash01(seed, strHash(row.id) + 99);
  const u = knots * KN;
  let best = Infinity, phase = null;
  for (let s = 0; s < loop.length; s += B.stepM) {
    const p0 = aimAt(row, loop, s), d0 = Math.hypot(p0.x - birth.x, p0.z - birth.z);
    if (d0 < B.minM || d0 > u * B.withinS + B.nearM) continue;
    let worst = 0;
    for (const speed of B.speeds) {
      let nearest = Infinity, when = 0, ahead = 0;
      for (let t = B.probeS; t <= B.withinS; t += B.probeS) {
        const p = aimAt(row, loop, s + u * t);
        const x = p.x - birth.x - sx * speed * t, z = p.z - birth.z - sz * speed * t;
        const d = Math.hypot(x, z);
        if (d < nearest) { nearest = d; when = t; }
        if (d < B.viewM && x * sx + z * sz > 0.72 * d) ahead += B.probeS;
      }
      if (nearest > B.nearM || nearest > d0 - B.closeM) { worst = Infinity; break; }
      // In metres of score, missing the view costs twice as much per second
      // as being early or late. Score the least favourable sailing speed.
      const miss = Math.abs(nearest - (bold ? B.crossingM : B.passM));
      const score = (bold ? 1.6 : 1) * miss + 3 * Math.abs(when - targetS) + 6 * Math.max(0, B.viewS - ahead);
      worst = Math.max(worst, score);
      if (worst >= best) break;
    }
    if (worst < best) { best = worst; phase = s; }
  }
  return phase;
}

const ESCAPE_TURNS = [0, 35, -35, 70, -70, 105, -105];
const ESCAPE_THROTTLES = [1, 0.1];

// evadeHeading tests straight courses. At close range a planing hull can
// take several seconds to reach one. Check the turn it can actually make,
// including the risk of braking to a stop in front of the player.
function turnGap(b, heading, speed, traffic) {
  const dt = 0.5, C = b.C, rate = C.yawFast * DEG;
  let x = b.x, z = b.z, v = b.v, h = b.heading, yaw = b.yawRate, gap = Infinity;
  for (let i = 1; i <= 20; i++) {
    v += Math.max(-C.decel * dt, Math.min(C.accel * dt, speed - v));
    const want = Math.max(-rate, Math.min(rate, wrap(heading - h) * 1.6));
    yaw += (want - yaw) * 0.75;
    h += yaw * dt;
    x += Math.sin(h) * v * dt; z -= Math.cos(h) * v * dt;
    for (const o of traffic) {
      const d = (o.u ?? 0) * i * dt;
      gap = Math.min(gap, Math.hypot(x - o.x - Math.sin(o.heading) * d, z - o.z + Math.cos(o.heading) * d) / o.m);
    }
  }
  return gap;
}

// the rooster tail (the jet ski): droplets thrown aft and up off her pump this step, by her speed; spawn(x, y, z, vx, vy, vz, size,
// life, water) is the splash system's (living/kayaks-splash.js createSplashSim); rnd a seeded generator. Returns the count thrown.
export function roosterTail(b, dt, rnd, spawn, water = 0, K = POWER) {
  const R = K.rooster, kn = b.v / KN, k = smooth(R.fromKn, R.fullKn, kn);
  if (!(k > 0) || b.knockT != null) return 0;
  b.roosterAcc = (b.roosterAcc ?? 0) + R.perS * k * dt;
  const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), sx = -fz, sz = fx;
  const px = b.x - fx * R.at[0], pz = b.z - fz * R.at[0];
  let n = 0;
  while (b.roosterAcc >= 1) {
    b.roosterAcc -= 1; n++;
    const aft = (R.aft[0] + (R.aft[1] - R.aft[0]) * rnd()) * (0.5 + 0.5 * k), up = (R.up[0] + (R.up[1] - R.up[0]) * rnd()) * (0.45 + 0.55 * k), side = (rnd() - 0.5) * 2 * R.side;
    const vx = fx * (b.v * 0.12 - aft) + sx * side, vz = fz * (b.v * 0.12 - aft) + sz * side;
    spawn(px, water + R.at[1], pz, vx, up, vz, R.size[0] + (R.size[1] - R.size[0]) * rnd(), R.life, water);
  }
  return n;
}

// a craft's phase in her day: 'home' (at her berth: not stepped), 'out' (her way from home to her loop), 'loop', 'back' (her way home);
// a day boat's: 'away' (beyond the region: nothing), 'in' (her way in to her anchor), 'anchored' (on her rode), 'leave' (her way out)
const AWAY = new Set(['home', 'away']);
export function createPowerTraffic({ rows = [], cast = castOf(CURRENT_WATERS), seed = 1, hour = 13, birth = null, depthAt = () => 20, piers: piers0 = [], tier = 'full', anchored = true, onBump = null, K = POWER } = {}) {
  const cap = K.tiers[tier] ?? K.tiers.full;
  let piers = piers0;
  // the day boats at anchor come only where the device draws boats at anchor (src/core/features.js anchoredBoats); the moving craft by the tier
  const list = rows.filter((r) => (r.kind === 'power' || r.kind === 'jetski') && (!r.anchor || anchored)).slice().sort((a, b) => (a.prio ?? 0) - (b.prio ?? 0) || (a.id < b.id ? -1 : 1));
  const stats = { evades: 0, slows: 0, shore: 0, knocks: 0, splashes: 0, contacts: 0, stepUs: 0, births: 0, trips: 0 };
  const nearPiers = (loop) => piers.filter((p) => loop.seg.some((g) => { const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dz) / L2)); return Math.hypot(p[0] - g.a[0] - dx * t, p[1] - g.a[1] - dz * t) < 500; }));
  const castById = new Map(cast.map((c) => [c.id, c])), lives = new Map(cast.map((c) => [c.id, lifeOf(c)]));
  const dayH = (h) => ((h % 24) + 24) % 24;
  const windowAt = (b, hr) => { const h = dayH(hr); return b.life?.out.find(([a, e]) => h >= a && h < e) ?? null; };
  const wantOut = (b, hr) => !!b.life && outAt(b.life, hr);
  const slowV = (b) => b.C.slowKn * KN;
  const boats = list.map((row, i) => {
    const C = row.length || row.beam || row.kit ? { ...K[row.kind], ...(row.length ? { length: row.length } : {}), ...(row.beam ? { beam: row.beam } : {}), ...(row.kit && K.kits[row.kit] ? K.kits[row.kit] : {}) } : K[row.kind];   // a row may name its own hull (the wake boat's, a kit's)
    const c = castById.get(row.id) ?? null, anchor = row.anchor ?? null, homeReal = !!c?.home && c.home.kind !== 'away', loop = anchor ? null : loopOfRow(row), way = anchor ? null : wayOut(row, c), inPath = anchor ? wayIn(row) : null;
    const b = { id: row.id, kind: row.kind, row, C, loop, i, s: 0, x: 0, z: 0, heading: 0, v: 0, yawRate: 0, heel: 0, trim: 0, plane: 0, phase: anchor ? 'away' : 'home', anchor, home: c?.home ?? null, homeReal,
      way, inPath, path: null, joinS: way?.joinS ?? 0, toJoin: false, swing: { theta: null, heading: 0 },
      lap: 0, lapKn: null, live: false, docked: false, life: lives.get(row.id) ?? null, evade: null, evadeUntil: -1, avoidT: (i * 0.07) % K.avoid.everyS, slowK: 1, knockT: null, knockSide: 0, knockRule: 'knock', idleOff: false, duckT: null, duck: 0,
      trail: [], trailT: 0, piers: nearPiers(loop ?? routeLoop((row.route ?? []).map((e) => ({ at: Array.isArray(e) ? e : e.at, fast: false })).concat([{ at: anchor ?? [0, 0], fast: false }]))), bodies: null, circles: null, born: false, boldLeft: 0 };
    b.lapKn = row.kn ? row.kn[0] + (row.kn[1] - row.kn[0]) * hash01(seed, strHash(row.id) + 1) : 18;
    b.circles = C.hull.map(([f, r], k) => ({ id: `${row.id}:${k}`, f, x: 0, z: 0, r, mass: C.circleKg }));
    b.bodies = createMarkBodies(b.circles, { onBump, rode: { period: 4, tau: 1.2, maxOff: 0.4 } });
    return b;
  });
  // One rider or driver at most takes a tighter crossing on the first reach.
  // Pick once, independent of frame rate, and never redirect anyone to chase.
  const placed = new Set();
  const draw = hash01(seed, 997);
  const boldKind = draw < K.birth.boldShare ? 'jetski' : draw < 2 * K.birth.boldShare ? 'power' : null;
  // the first look: each where the clock has her, at most the tier's count out (table order: the jet ski and the near runabout first)
  { let n = 0; for (const b of boats) { placeAtClock(b, hour, true); if (!b.anchor && b.live && ++n > cap) setPhase(b, 'home'); } }
  // her place at the clock (a page opening, or the clock moved while nobody saw her)
  function placeAtClock(b, hr, first = false) {
    const w = windowAt(b, hr), tIn = w ? (dayH(hr) - w[0]) * 3600 : 0;
    if (b.anchor) {
      const tr = b.inPath.length / slowV(b);
      if (!w) return setPhase(b, 'away');
      if (tIn < tr) { setPhase(b, 'in', b.inPath, tIn * slowV(b)); return; }
      setPhase(b, 'anchored');
      const a = b.anchor; b.x = a[0]; b.z = a[1]; b.snap = true;   // she has lain there a while: her first swing places her on it
      return;
    }
    if (!w) return setPhase(b, 'home');
    const tr = b.way ? b.way.path.length / slowV(b) : 0;
    if (b.way && tIn < tr && !(first && birth)) { setPhase(b, 'out', b.way.path, tIn * slowV(b)); return; }
    let s = clockS(b.row, b.loop, seed, hr);
    if (first && birth && (b.kind === 'jetski' || b.row.kn?.[0] > K.power.slowKn)) {
      const bold = b.kind === boldKind, early = b.kind === 'power' && boldKind === 'jetski';
      const pass = placed.has(b.kind) ? null : birthS(b.row, b.loop, birth, { seed, K, knots: b.lapKn, bold, early });
      if (pass != null) {
        s = pass; b.born = true; stats.births++; placed.add(b.kind);
        b.boldLeft = bold ? K.birth.withinS : 0;
      } else {
        // A second launch stays on its clock unless it would start too close.
        for (let back = 0; back < b.loop.length; back += K.birth.stepM) {
          const p = aimAt(b.row, b.loop, s);
          if (Math.hypot(p.x - birth.x, p.z - birth.z) >= K.birth.minM) break;
          s = (s - K.birth.stepM + b.loop.length) % b.loop.length;
        }
      }
    }
    if (!b.born && b.way && first && birth && tIn < tr) { setPhase(b, 'out', b.way.path, tIn * slowV(b)); return; }
    setPhase(b, 'loop', null, s);
  }
  // keep: a craft already under way changes phase where she is (her way meets her loop, she turns for home): no jump
  function setPhase(b, phase, path = null, s = 0, keep = false) {
    if (phase !== 'loop') b.boldLeft = 0;
    b.phase = phase; b.path = path; b.s = s; b.toJoin = false; b.evade = null;
    if (keep) { b.live = true; b.docked = false; return; }
    if (phase === 'home') {
      const h = b.home?.at, w0 = b.way?.path.pts[1];
      b.x = h ? h[0] : b.x; b.z = h ? h[1] : b.z; b.v = 0; b.yawRate = 0; b.heel = 0; b.trim = 0; b.plane = 0;
      if (h && w0) b.heading = Math.atan2(h[0] - w0[0], -(h[1] - w0[1]));   // bow in at her slip or dock (her way out astern)
    } else if (phase === 'loop') {
      const p = aimAt(b.row, b.loop, s), q = aimAt(b.row, b.loop, s + 3), seg = b.loop.seg.find((g) => s >= g.s0 && s <= g.s0 + g.L) ?? b.loop.seg[0];
      b.x = p.x; b.z = p.z; b.heading = Math.atan2(q.x - p.x, -(q.z - p.z)); b.v = (seg.fast ? meanKn(b.row) : b.C.slowKn) * KN;
    } else if (path) {
      const p = path.at(s), q = path.at(s + 3);
      b.x = p.x; b.z = p.z; b.heading = Math.atan2(q.x - p.x, -(q.z - p.z)) || b.heading; b.v = s > 0 ? slowV(b) : 0;
    } else if (phase === 'anchored') { b.v = 0; b.swing.theta = null; }
    else if (phase === 'away' && b.homeReal) {   // a day boat with a berth of her own lies there, bow in (her way in astern)
      const h = b.home.at, w0 = b.inPath.pts[1]; b.x = h[0]; b.z = h[1]; b.v = 0; b.yawRate = 0; b.heel = 0; b.trim = 0; b.plane = 0;
      if (w0) b.heading = Math.atan2(h[0] - w0[0], -(h[1] - w0[1]));
    }
    b.live = !AWAY.has(phase);
    b.docked = (phase === 'home' || (phase === 'away' && b.homeReal)) && !!b.home && (b.home.kind === 'dock' || b.home.kind === 'slip') && !b.home.moored;
    for (const c0 of b.circles) { c0.x = b.x; c0.z = b.z; }
  }
  // who is out: each craft by her own hours; a moving craft leaves home only while the tier has room (table order); she runs her way
  // out and her way home in sight, but one nobody is near (swapM) is simply at home (or out of the region) when her hours end, and a
  // day boat comes into the region at its edge only out of the player's sight
  function schedule(hr, race, S) {
    let n = 0;
    for (const b of boats) if (!b.anchor && b.live) n++;
    const far = (x, z) => !S || Math.hypot(x - S.x, z - S.z) > K.swapM;
    for (const b of boats) {
      const want = wantOut(b, hr);
      if (b.anchor) {
        if (want && b.phase === 'away' && (b.homeReal || far(b.inPath.pts[0][0], b.inPath.pts[0][1]))) { setPhase(b, 'in', b.inPath, 0); stats.trips++; }
        else if (!want && (b.phase === 'in' || b.phase === 'anchored')) {
          if (far(b.x, b.z)) setPhase(b, 'away');
          else { const back = openPath([[b.x, b.z], ...b.inPath.pts.slice(0, -1).reverse(), ...(b.homeReal ? [] : edgeBeyond(b.inPath))]); setPhase(b, 'leave', back, 0); }
        } else if (b.phase === 'in' && b.s >= b.path.length - 1.5 && b.v < 0.5) { setPhase(b, 'anchored'); b.snap = false; }
        else if (b.phase === 'leave' && (b.homeReal ? b.s >= b.path.length - 1.5 && b.v < 0.6 : b.s >= b.path.length - 2 || far(b.x, b.z))) setPhase(b, 'away');
        continue;
      }
      if (want && b.phase === 'home' && n < cap && !race) {
        if (b.way) setPhase(b, 'out', b.way.path, 0); else if (far(b.x, b.z)) placeAtClock(b, hr);
        if (b.live) { n++; stats.trips++; }
      } else if (!want && b.phase !== 'home') {
        if (!b.way || far(b.x, b.z)) { setPhase(b, 'home'); n--; }
        else if (b.phase === 'out') setPhase(b, 'back', openPath([[b.x, b.z], ...b.path.before(b.s).reverse()]), 0, true);   // she turns back where she is
        else if (b.phase === 'loop') b.toJoin = true;
      }
      if (b.anchor) continue;
      if (b.phase === 'out' && b.s >= b.path.length - 3) setPhase(b, 'loop', null, b.joinS, true);
      else if (b.phase === 'loop' && b.toJoin && ((b.joinS - b.s) % b.loop.length + b.loop.length) % b.loop.length < 30) setPhase(b, 'back', openPath([[b.x, b.z], ...b.way.path.reversed().pts]), 0, true);
      else if (b.phase === 'back' && b.s >= b.path.length - 1.5 && b.v < 0.6) { setPhase(b, 'home'); n--; }
    }
  }
  // a day boat's way out runs on past the region's edge (1.5 km on the way she came in), so she leaves the region under way
  function edgeBeyond(path) { const [a, b] = path.pts, L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [[a[0] + (a[0] - b[0]) / L * 1500, a[1] + (a[1] - b[1]) / L * 1500]]; }
  let ticks = 0;
  const clearOf = (b) => (h, _secs, st) => { for (const d of K.clear.lookM) { const x = st.x + Math.sin(h) * d, z = st.z - Math.cos(h) * d; if (depthAt(x, z) < K.clear.depthM || (b.piers.length && pierDistance(b.piers, x, z, 200) < K.clear.pierM)) return false; } return true; };
  const threats = [];
  const onPath = (b) => b.phase !== 'loop';
  // the point she aims at: on her loop (the weave in it), or on her way (a shorter look: a marina's fairway)
  const aimOf = (b, ahead) => (onPath(b) ? b.path.at(b.s + Math.min(ahead, K.wayLook)) : aimAt(b.row, b.loop, b.s + ahead));
  // the speed she wants at s: the lap's on a fast leg, 5 kn on a slow one (eased down 60 m ahead of it); down for a sharp turn ahead;
  // on her way 5 mph, easing to a stop at its end (her berth, her anchor)
  function wantV(b) {
    if (onPath(b)) {
      const left = b.path.length - b.s, stopAt = b.phase === 'back' || b.phase === 'in' || (b.phase === 'leave' && b.homeReal);
      return stopAt ? Math.min(slowV(b), Math.max(0, left - 1) * 0.12) : slowV(b);
    }
    const seg = b.loop.seg.find((g) => b.s >= g.s0 && b.s <= g.s0 + g.L) ?? b.loop.seg[0];
    let v = (seg.fast ? b.lapKn : b.C.slowKn) * KN;
    // a burst now and then (the jet ski): a seeded share of her 250 m stretches at row.burst's speed, the next lap a new draw
    const bu = b.row.burst; if (bu && seg.fast) { const ch = Math.floor(b.s / 250), h = strHash(b.row.id) + ch * 13 + 5; if (hash01(seed + b.lap * 7, h) < bu[2]) v = (bu[0] + (bu[1] - bu[0]) * hash01(seed + b.lap * 7, h + 1)) * KN; }
    const ahead = b.loop.seg.find((g) => { const ds = ((g.s0 - b.s) % b.loop.length + b.loop.length) % b.loop.length; return ds > 0 && ds < 80; });
    if (ahead && !ahead.fast) v = Math.min(v, b.C.slowKn * KN + 0.6);
    // a sharp corner ahead: the heading change over the next sharpAheadM
    const p0 = pointAt(b.loop, b.s), p1 = pointAt(b.loop, b.s + K.sharpAheadM);
    if (Math.abs(wrap(Math.atan2(p1.dx, -p1.dz) - Math.atan2(p0.dx, -p0.dz))) > K.sharpDeg * DEG && !b.row.weave) v = Math.min(v, K.sharpKn * KN);
    return v;
  }
  // at anchor: her middle swung downwind of the anchor on her rode (v2/sim/anchoredBoats.js, a runabout's or a pontoon's scope), the bow
  // to the anchor; she settles there from where she stopped (the rode paying out), never a jump
  function anchorStep(b, dt, t, windFromDeg) {
    const kind = b.row.kit === 'pontoon' ? 'pontoon' : 'runabout', a = b.anchor, r = smallSwingRadius(kind, depthAt(a[0], a[1]));
    swingStep(b.swing, { phase: hash01(seed, strHash(b.id) + 3) }, dt, t, windFromDeg(a[0], a[1]));
    const tx = a[0] + Math.sin(b.swing.theta) * r, tz = a[1] - Math.cos(b.swing.theta) * r, k = b.snap ? 1 : 1 - Math.exp(-dt / SMALL_ANCHOR.settleS);
    b.snap = false;
    b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.heading = wrap(b.heading + wrap(b.swing.heading - b.heading) * k);
    b.v = 0; b.heel *= 1 - k; b.trim *= 1 - k; b.plane = 0;
  }
  function step(b, dt, S, othersNow, t, windFromDeg) {
    const C = b.C, st = b;
    if (b.boldLeft > 0) b.boldLeft = Math.max(0, b.boldLeft - dt);
    // Tessie's knockdown (a runabout): heeled hard, the engine cut, righted, a few seconds at idle
    if (b.knockT != null) {
      b.knockT += dt; const rocked = b.knockRule !== 'knock', k = rocked ? { ...K.rock, peakDeg: K.rock.rockDeg } : K.knock, u = b.knockT;
      const peak = k.peakDeg * DEG * b.knockSide;
      b.heel = u < k.upS ? peak * smooth(0, k.upS, u) : peak * Math.max(0, 1 - (u - k.upS) / k.rightS) ** 2 * Math.cos(Math.min(1, (u - k.upS) / k.rightS) * Math.PI * 1.5);
      b.v = Math.max(0, b.v - 3 * dt);
      if (u > k.upS + k.rightS + k.holdS) { b.knockT = null; b.heel = 0; if (rocked) b.idleOff = true; }
      b.x += Math.sin(b.heading) * b.v * dt; b.z -= Math.cos(b.heading) * b.v * dt;
      return;
    }
    if (b.duckT != null) { b.duckT += dt; b.duck = Math.sin(Math.min(1, b.duckT / K.duckS) * Math.PI); if (b.duckT > K.duckS) { b.duckT = null; b.duck = 0; } }
    if (b.phase === 'anchored') { anchorStep(b, dt, t, windFromDeg); return; }
    // the avoidance, a few times a second: the player, the paddle-wheeler, the sailboats and the kayakers (others), the other power boats
    b.avoidT -= dt;
    if (b.avoidT <= 0) {
      b.avoidT = K.avoid.everyS; threats.length = 0;
      const A = K.avoid, near = (o) => Math.abs(o.x - b.x) < A.rangeM && Math.abs(o.z - b.z) < A.rangeM;
      if (S && near(S)) {
        // Only accept a smaller gap on a fast, transverse pass ahead of a
        // moving sloop. A turn into traffic restores the normal give-way rule.
        const h = S.heading ?? 0, u = Math.max(0, S.u ?? 0);
        const crossing = b.boldLeft > 0 && b.v > 5 && u > 1 && Math.abs(S.yawRate ?? 0) < 0.05
          && Math.abs(Math.sin(b.heading - h)) > 0.55 && (b.x - S.x) * Math.sin(h) - (b.z - S.z) * Math.cos(h) > 0;
        threats.push({ x: S.x, z: S.z, heading: h, u, m: crossing ? K.birth.crossingM : A.playerM });
      }
      // the moored hulls, the balls and a craft at anchor are what she threads past on her way to and from her own berth: kept clear on her loop
      for (const o of othersNow) if (near(o) && !(onPath(b) && o.u === 0)) threats.push(o);
      for (const o of boats) if (o !== b && o.live && near(o) && (o.i < b.i || o.phase === 'anchored') && !(onPath(b) && o.phase === 'anchored')) threats.push({ x: o.x, z: o.z, heading: o.heading, u: o.v, m: A.boatM, boat: true });   // the later in the list gives way
      const a0 = aimOf(b, C.look), want = Math.atan2(a0.x - b.x, -(a0.z - b.z));
      // an engine has no no-go cone; a 'wind' on her port beam makes the search turn to starboard first (the power-driven habit)
      let h = threats.length && !onPath(b) ? evadeHeading({ x: b.x, z: b.z, heading: b.heading, u: b.v }, want, threats, want - Math.PI / 2, clearOf(b), A) : null;
      if (h != null) { if (b.evade == null) stats.evades++; b.evade = h; b.evadeUntil = t + A.holdS; } else if (t > b.evadeUntil) b.evade = null;
      // still close on the course she steers: slow (an engine can stop), down to a crawl when the pass is under half the margin
      let k = 1;
      for (const o of threats) {
        const hh = b.evade ?? want, vx = Math.sin(o.heading) * o.u - Math.sin(hh) * b.v, vz = -Math.cos(o.heading) * o.u + Math.cos(hh) * b.v, px = o.x - b.x, pz = o.z - b.z, vv = vx * vx + vz * vz;
        const tc = vv < 1e-6 ? 0 : Math.max(0, Math.min(A.slowS, -(px * vx + pz * vz) / vv)), d = Math.hypot(px + vx * tc, pz + vz * tc), dNow = Math.hypot(px, pz);
        if (d < o.m && tc < A.slowS) k = Math.min(k, Math.max(0.08, (d / o.m) * (tc / A.slowS) + 0.15));
        if (dNow < o.m * 0.9) k = Math.min(k, Math.max(0.05, dNow / o.m - 0.4));
      }
      if (S && !onPath(b) && Math.hypot(b.x - S.x, b.z - S.z) < 170 && b.v > 0.5) {
        const course = b.evade ?? want, v = wantV(b);
        let best = turnGap(b, course, v * k, threats);
        if (best < 0.85) {
          // Prefer maintaining speed if the turn already clears every hull.
          const clear = clearOf(b);
          for (const turn of ESCAPE_TURNS) {
            if (best >= 0.95) break;
            const dir = b.heading + turn * DEG;
            if (!clear(dir, 0, b)) continue;
            for (const throttle of ESCAPE_THROTTLES) {
              const margin = Math.min(1, turnGap(b, dir, v * throttle, threats));
              if (margin > best + 0.05) {
                best = margin; b.evade = dir; b.evadeUntil = t + A.everyS; k = throttle;
              }
            }
          }
        }
      }
      if (k < 1 && b.slowK >= 1) stats.slows++;
      b.slowK = k;
    }
    // the heading she steers: the evasion, else the pursuit point on her loop (the weave in it) or her way
    const aim = aimOf(b, C.look);
    const hw = b.evade ?? Math.atan2(aim.x - b.x, -(aim.z - b.z));
    if (!onPath(b) && !clearOf(b)(b.heading, 0, st)) stats.shore++;   // her bow at shoal water or a pier inside the look (a count: her route keeps her off)
    let vT = wantV(b) * b.slowK;
    // a rocked boat idles away from her until she is clear, then planes again
    if (b.idleOff) { if (S && Math.hypot(S.x - b.x, S.z - b.z) < K.rock.clearM) vT = Math.min(vT, K.rock.idleKn * KN); else b.idleOff = false; }
    if (C.ease) { b.vEase = (b.vEase ?? b.v) + (vT - (b.vEase ?? b.v)) * (1 - Math.exp(-dt / C.ease)); vT = b.slowK < 1 ? Math.min(vT, b.vEase) : b.vEase; }   // the throttle eased (no step in speed); a give-way slows at once
    b.v += Math.max(-C.decel * dt, Math.min(C.accel * dt * (b.v < C.humpKn * KN ? 0.75 : 1), vT - b.v));   // slower through the hump
    b.v = Math.max(0, b.v);
    // the turn: a planing hull's rate (yawFast at speed, yawSlow slower), eased (no snap); at a crawl in a fairway she still answers the helm
    const vk = b.v / KN, rateMax = (vk > 12 ? C.yawFast : C.yawSlow + (C.yawFast - C.yawSlow) * vk / 12) * DEG * Math.min(1, (onPath(b) ? 0.6 : 0.3) + b.v / 3);
    const err = wrap(hw - b.heading), rWant = Math.max(-rateMax, Math.min(rateMax, err * 1.6));
    b.yawRate += (rWant - b.yawRate) * (1 - Math.exp(-dt / 0.35));
    b.heading = wrap(b.heading + b.yawRate * dt);
    b.x += Math.sin(b.heading) * b.v * dt; b.z -= Math.cos(b.heading) * b.v * dt;
    // her progress: the nearest point ahead of her last (on her way: clamped to its ends; on her loop: wrapped, a lap counted)
    let best = b.s, bd = Infinity;
    for (let ds = -10; ds <= 40; ds += 2) { const p = onPath(b) ? b.path.at(b.s + ds) : pointAt(b.loop, b.s + ds), d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; best = b.s + ds; } }
    if (onPath(b)) b.s = Math.max(b.s, Math.min(b.path.length, best));
    else {
      const L = b.loop.length, ns = ((best % L) + L) % L;
      if (ns < b.s - L / 2) { b.lap++; b.lapKn = b.row.kn ? b.row.kn[0] + (b.row.kn[1] - b.row.kn[0]) * hash01(seed + b.lap, strHash(b.row.id) + 1) : b.lapKn; }
      b.s = ns;
    }
    // the ride: the bank into the turn (+ starboard down: turning to starboard banks her that way), the bow up over the hump, the plane
    const bank = Math.max(-C.bankDeg, Math.min(C.bankDeg, b.yawRate / DEG * b.v * C.bankK * 0.1)) * DEG;
    b.heel += (bank - b.heel) * (1 - Math.exp(-dt / 0.4));
    b.plane = smooth(C.humpKn * 0.75, C.planeKn, vk);
    const hump = smooth(C.slowKn, C.humpKn, vk) * (1 - smooth(C.humpKn, C.planeKn + 3, vk));
    const trimT = (C.trimHumpDeg * hump + C.trimPlaneDeg * b.plane * (1 - hump) + 0.6 * smooth(1, C.slowKn, vk) * (1 - b.plane)) * DEG;
    b.trim += (trimT - b.trim) * (1 - Math.exp(-dt / 0.6));
    b.lean = (C.lean ?? 0) * b.heel;   // the rider leans into the curve with her (a share more than the hull's roll, in the shader)
  }
  function record(b, dt) {
    for (const p of b.trail) p.age += dt;
    b.trailT -= dt;
    if (b.trailT <= 0) {
      b.trailT += K.trailDt;
      const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), vk = b.v / KN;
      // the churn: the prop's (or the pump's) wash by the throttle, heaviest climbing the hump
      const churn = 0.5 * smooth(1, 6, vk) + 0.7 * smooth(b.C.slowKn, b.C.humpKn, vk) * (1 - 0.4 * b.plane);
      b.trail.unshift({ age: 0, x: b.x, z: b.z, fx, fz, v: b.v, churn });
      while (b.trail.length && b.trail[b.trail.length - 1].age > K.trailKeep) b.trail.pop();
    }
  }
  let raceNow = false;
  function post(S, dt, t = 0, { hour: hr = 13, race = false, others = [], windFromDeg = () => 270 } = {}) {
    if (!(dt > 0)) return;
    const t0 = globalThis.performance?.now?.() ?? 0;
    ticks++;
    raceNow = race;
    if (!race) schedule(hr, race, S);
    for (const b of boats) {
      if (!b.live || race) continue;
      // a boat at anchor far from the player is not stepped (nobody sees her swing): her swing takes its place when he comes near
      if (b.phase === 'anchored' && S && Math.hypot(S.x - b.x, S.z - b.z) > K.anchorStepM) continue;
      step(b, dt, S, others, t, windFromDeg);
      if (b.phase !== 'anchored') record(b, dt);
      // the soft hull: the player's hull against her circles
      const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), bs = b.bodies.bodies;
      for (let k = 0; k < b.circles.length; k++) { const nx = b.x + fx * b.circles[k].f, nz = b.z + fz * b.circles[k].f; if (ticks === 1 || !S) { bs[k].x = nx; bs[k].z = nz; bs[k].vx = 0; bs[k].vz = 0; } bs[k].x0 = nx; bs[k].z0 = nz; }
      if (S && Math.abs(S.x - b.x) < 20 && Math.abs(S.z - b.z) < 20) { const c0 = b.bodies.stats.contacts; b.bodies.post(S, dt, t); stats.contacts += b.bodies.stats.contacts - c0; }
    }
    const t1 = globalThis.performance?.now?.() ?? 0;
    stats.stepUs = stats.stepUs * 0.95 + (t1 - t0) * 1000 * 0.05;
  }
  return {
    boats, stats, post, K,
    get live() { return raceNow ? [] : boats.filter((b) => b.live); },
    // what is drawn: the craft out, and those at a dock or a slip of their own with no moored boat there (made fast, bow in; the moored
    // fleet draws a craft whose home is one of its rows)
    get drawn() { return raceNow ? [] : boats.filter((b) => b.live || b.docked); },
    // the craft away from a home that is a moored row (its boat is hidden there while she is out: one boat, never two)
    away() { return boats.filter((b) => b.home?.moored && b.phase !== 'home' && b.phase !== 'away').map((b) => b.home.at); },
    setPiers(list) { piers = list ?? []; for (const b of boats) b.piers = nearPiers(b.loop ?? routeLoop(b.inPath.pts.map((p) => ({ at: p, fast: false })))); },   // the piers (their file arrives after the start)
    // the riding lights of the boats at anchor (an all-round white light on her pole, COLREGs rule 30), by the night's ramp (0 by day)
    lights(out, o, { sunElevDeg = 90, heightAt = () => 0 } = {}) {
      const level = navLevel(sunElevDeg); if (!(level > 0) || raceNow) return 0;
      const capN = Math.floor((out.length - o) / GLOW_FLOATS); let n = 0;
      for (const b of boats) {
        if (n >= capN || b.phase !== 'anchored') continue;
        const kind = b.row.kit === 'pontoon' ? 'pontoon' : 'runabout';
        ridingLight(out, o + n * GLOW_FLOATS, b.x, heightAt(b.x, b.z) + SMALL_ANCHOR[kind].lightY, b.z, level); n++;
      }
      return n;
    },
    // Tessie's view (v2/sim/tessieHits.js kinds 'power' and 'jetski')
    targets() { const out = []; for (const b of boats) if (b.live && !raceNow) out.push({ id: b.id, kind: b.kind, home: homeOf(b.row), x: b.x, z: b.z, heading: b.heading, u: b.v, L: b.C.length, B: b.C.beam }); return out; },
    // a hit: 'knock' a runabout (heeled, righted); 'splash' the jet ski's rider (he ducks; never in the water)
    hit(id, rule = 'splash', side = 1) {
      const b = boats.find((o) => o.id === id && o.live); if (!b) return false;
      if (rule === 'knock' && b.kind === 'power') { b.knockT = 0; b.knockSide = side >= 0 ? 1 : -1; b.knockRule = 'knock'; b.evade = null; stats.knocks++; return true; }
      // a runabout is rocked (22 deg); water over the low side, engine stopped, a drift, then she idles off
      if (rule === 'rock' && b.kind === 'power') {
        b.knockT = 0; b.knockSide = side >= 0 ? 1 : -1; b.knockRule = rule; b.evade = null; b.idleOff = false; stats.knocks++; return true;
      }
      if (rule === 'splash') { b.duckT = 0; b.v *= 0.55; stats.splashes++; return true; }
      return false;
    },
    // their wakes (render/vesselWake.js emitters): the live boats under way within the vessels' map of the focus
    emitters(near = () => true) {
      const out = [];
      for (const b of boats) {
        if (!b.live || raceNow || b.phase === 'anchored' || !near(b)) continue;
        const pw = b.kind === 'power', L = b.C.length;
        out.push({ id: b.id, trail: b.trail, length: L, kelvinAmp: pw ? 1.5 : 0.7, kelvinAge: pw ? 10 : 6,
          arms: { foam: (pw ? 0.75 : 0.5) * (0.4 + 0.6 * (1 - b.plane * 0.5)), w: pw ? 0.9 : 0.5, life: pw ? 8 : 5, x0: b.C.beam / 2 },
          noses: [[L * 0.42, 0]], noseR: pw ? 0.45 : 0.3, noseFoam: 0.5 + 0.5 * b.plane,
          lines: [{ x: 0, aft: L * 0.5 + 0.3, w: pw ? 1.3 : 0.7, foam: pw ? 1.3 : 1.1, life: pw ? 24 : 14 }] });
      }
      return out;
    },
  };
}
