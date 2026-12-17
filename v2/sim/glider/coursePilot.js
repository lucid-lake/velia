// The courses' scripted pilot: a pure controller that flies the arcade craft (sim/glider/arcade.js) through a course of
// sim/flightCourses.js as the game (sim/glider/game.js) sees it, and the flight it drives off the page. Its results set the medals
// (tools/v2-glider-course-pars.mjs → sim/flightCoursePars.json), the tests prove with it that every course can be flown with every craft it allows,
// and the page's hook flies a course with it (living/gliderPlayer.js autopilot: the page test, the captures).
//   const P = createCoursePilot(course, { surfaceAt })   surfaceAt(x, z): the crowns, the ground or the lake (m over the lake)
//   P.control(c, view, out) → out { pitch, roll, brake }   c: the arcade craft; view: the game's view (its next gate)
//   flyCourse(course, craft, { height, surfaceAt, nearAt, landing, maxS, ring, clock }) → { result, view, s, crashes, track }   in the course's own
//     air (sim/glider/courseAir.js, the page's air during a course) at 1/60 s from the course's start (ring: from its start ring, as a
//     free flight begins it, joined at the ring's gate with the clock at its go: clock, else the course's joins), over the crowns: landing a
//     sim/glider/landing.js machine (the crash lines); a ring run's crash respawns at the last gate as the game says; track: the craft's
//     place every 0.25 s and at the end
//   stillWorld({ height, cover }) → { surfaceAt, nearAt, landing() }   the world off the page: the crowns where the cover's forest
//     stands (canopyTop's fallback: no drawn trees read), the flow's nearness by the played thing's rule (trees, rock or water within
//     ARC.flowM under the feet), a fresh landing machine on that ground
// The pilot: ring, it aims at a point on the next gate's axis before it (PILOT.leadK of the way in, at most leadM), straight at the
// gate inside PILOT.lastM, through the ring's lower half (PILOT.lowK of its radius under the centre: low, so the flow keeps its speed); prox, to the start banner, then along the stretch to the end banner with its feet PILOT.skimM over the surface ahead (its
// clearance PILOT.skimClearM; a span over PILOT.spanM adds spanK of the rest to both, so a long wing's tips clear a slope abeam); spot, to
// an approach point PILOT.spot.outM before the target on its line (PILOT.spot.overM over the target), then down the line, the brake
// held once the float of the arcade's landing (sim/glider/arcade.js settle: its sink at the craft's touchdown speed) reaches the
// target. Every path is raised to keep PILOT.clearM over the ground or the crowns (PILOT.waterM over the lake), read every PILOT.stepM
// out to PILOT.aheadS s of flight; a path steeper than the dive holds the brake, if PILOT.brakeOverM or more over the surface;
// the bank never brings the low tip within PILOT.tipM of it.
import * as ARCADE from './arcade.js';
import { ARC, arcadeSpeeds } from './arcade.js';
import { createGame } from './game.js';
import { startRingOf } from '../flightCourses.js';
import { createCanopyTop } from './canopyTop.js';
import { createKindAt } from './cover.js';
import { createLanding } from './landing.js';
import { createCourseAir } from './courseAir.js';
import { POLARS } from './polars.js';
import { wrap } from '../../../src/sim/core/math.js';

const DEG = Math.PI / 180, DT = 1 / 60;
export const PILOT = Object.freeze({ leadK: 0.4, leadM: 90, lastM: 45, rollK: 2.5, tipM: 4, brakeOverM: 40, lowK: 0.45, clearM: 14, waterM: 6, aheadS: 3, stepM: 6, skimM: 7, skimClearM: 6, spanM: 10, spanK: 0.8,
  spot: Object.freeze({ outM: 250, overM: 4, armM: 4, slackM: 25, steepDeg: 15, aimM: 30 }) });

export function createCoursePilot(course, { surfaceAt }) {
  const T = course.type;
  // the path (rad) that reaches height y at horizontal distance d, raised to clear the surface ahead
  const pathTo = (c, foot, y, d, V, clear = PILOT.clearM) => {
    let g = Math.atan2(y - c.p.y, Math.max(d, 1));
    const ux = Math.sin(c.heading), uz = -Math.cos(c.heading);
    // every PILOT.stepM out to aheadS of flight (a lone tall crown between two reads is still seen)
    for (let a = 10, end = Math.max(V * PILOT.aheadS, 30); a <= end; a += PILOT.stepM) {
      const top = surfaceAt(c.p.x + ux * a, c.p.z + uz * a), need = top + (top > 0.5 ? clear : PILOT.waterM) + foot;
      g = Math.max(g, Math.atan2(need - c.p.y, a));
    }
    return g;
  };
  // the bank toward (x, z), never so steep that the low tip comes within PILOT.tipM of the crowns or the ground under the craft
  const steer = (c, x, z, out) => {
    const over = c.p.y - c.polar.footM + c.polar.wingUpM - surfaceAt(c.p.x, c.p.z) - PILOT.tipM;
    const max = Math.asin(Math.max(0.05, Math.min(1, over / (c.polar.spanM / 2)))) / (ARC.bankDeg * DEG);
    const track = Math.atan2(c.v.x + c.w.x, -(c.v.z + c.w.z));   // the ground track: in a wind the craft crabs onto its line
    out.roll = Math.max(-Math.min(1, max), Math.min(Math.min(1, max), wrap(Math.atan2(x - c.p.x, -(z - c.p.z)) - track) * PILOT.rollK));
  };
  // the stick for path g: the hands-off glide at 0, the full dive and the full pull at ±1; the brake where g is steeper than the dive
  const pitchFor = (c, g, out) => {
    const gl = -c.speeds.glideRad;
    out.pitch = g <= gl ? Math.min(1, (g - gl) / (-ARC.downDeg * DEG - gl)) : -Math.min(1, (g - gl) / (ARC.upDeg * DEG - gl));
    out.brake = g < -ARC.downDeg * DEG + 2 * DEG && c.p.y - c.polar.footM - surfaceAt(c.p.x, c.p.z) > PILOT.brakeOverM ? 1 : 0;   // never the deep drop near the crowns
  };
  return {
    control(c, view, out) {
      const foot = c.polar.footM, V = ARCADE.airspeed(c);
      out.brake = 0;
      if (T === 'ring') {
        const g = course.gates[Math.min(view.next, course.gates.length - 1)], h = g.heading * DEG, ux = Math.sin(h), uz = -Math.cos(h);
        const dx = g.at[0] - c.p.x, dz = g.at[2] - c.p.z, d = Math.hypot(dx, dz), lead = d < PILOT.lastM ? 0 : Math.min(PILOT.leadM, d * PILOT.leadK);
        const ax = g.at[0] - ux * lead, az = g.at[2] - uz * lead;
        steer(c, ax, az, out);
        pitchFor(c, pathTo(c, foot, g.at[1] - g.r * PILOT.lowK, d, V), out);
      } else if (T === 'prox') {
        const [b0, b1] = course.banners, to = view.next === 0 ? b0 : b1;
        steer(c, to.at[0], to.at[1], out);
        const ux = Math.sin(c.heading), uz = -Math.cos(c.heading), a = Math.max(V * 1.5, 25);
        const pad = Math.max(0, c.polar.spanM - PILOT.spanM) * PILOT.spanK, y = surfaceAt(c.p.x + ux * a, c.p.z + uz * a) + PILOT.skimM + pad + foot;
        const d = Math.hypot(to.at[0] - c.p.x, to.at[1] - c.p.z);
        pitchFor(c, view.next === 0 ? pathTo(c, foot, y, d, V) : pathTo(c, foot, y, a, V, PILOT.skimClearM + pad), out);
      } else {
        const t = course.target, h = (t.approach ?? 0) * DEG, ux = Math.sin(h), uz = -Math.cos(h), ty = surfaceAt(t.at[0], t.at[1]);
        const ax = t.at[0] - ux * PILOT.spot.outM, az = t.at[1] - uz * PILOT.spot.outM;
        const along = (c.p.x - ax) * ux + (c.p.z - az) * uz, across = (c.p.x - ax) * uz - (c.p.z - az) * ux, onLine = along > -PILOT.spot.slackM && along < PILOT.spot.outM + PILOT.spot.slackM && Math.abs(across) < PILOT.spot.slackM * 2;
        const left = Math.hypot(t.at[0] - c.p.x, t.at[1] - c.p.z), hOver = c.p.y - foot - surfaceAt(c.p.x, c.p.z);
        if (!onLine) {
          steer(c, ax, az, out);
          const dA = Math.hypot(ax - c.p.x, az - c.p.z), g = Math.atan2(ty + PILOT.spot.overM + foot - c.p.y, Math.max(dA, 1));
          // far above the line in: the brake alone, the nose level (the arcade's drop at its floor speed), else the path to the point
          if (g < -PILOT.spot.steepDeg * DEG && hOver > ARC.settle.topM + PILOT.spot.overM) { out.pitch = 0; out.brake = 1; } else pitchFor(c, pathTo(c, foot, ty + PILOT.spot.overM + foot, dA, V), out);
          return out;
        }
        const on = Math.min(along + PILOT.spot.aimM, PILOT.spot.outM + 40);   // a point on the line aimM ahead of the craft's place along it
        steer(c, ax + ux * on, az + uz * on, out);
        // the float from here once armed (arcade settle): its sink at the touchdown speed over the target's height, and the speed it
        // still has to bleed (over the settle's tau)
        const float = Math.max(0, c.p.y - foot - ty) / ARC.settle.sinkMs * c.speeds.touchMs + Math.max(0, V - c.speeds.touchMs) * ARC.settle.tauS;
        // the float reaches the target: the brake, and S held in the last ARC.flareBelowM (the flare: a soft touchdown, as a player lands)
        if (float >= left && hOver < ARC.settle.topM) { out.pitch = c.contact.hFeet < ARC.flareBelowM ? -1 : 0; out.brake = 1; return out; }
        const g = Math.atan2(ty + PILOT.spot.armM + foot - c.p.y, Math.max(left - float, 10));
        pitchFor(c, V > c.speeds.cruiseMs ? Math.max(g, 0) : g, out);
      }
      return out;
    },
  };
}

export function flyCourse(course, craft, { height, surfaceAt, nearAt, landing, maxS = 300, ring = false, clock = null }) {
  const from = ring ? startRingOf(course) : null, groundY = (x, z) => Math.max(0, height(x, z)), DEGH = (from ?? course.start).heading * DEG, sp = from?.at ?? course.start.p;
  let t = 0, crashes = 0;
  const air = createCourseAir(course, { height, tReal: () => t }), rec = { near: Infinity };
  // a craft placed in the air there (as the page's begin and respawn: the air felt, the craft at the wind's pace)
  const make = (p, h) => { air.frame(p); air.feel(p, h, 0, POLARS[craft], rec);
    return ARCADE.createCraft(craft, { p, heading: h, speedMs: arcadeSpeeds(craft).cruiseMs, w: { x: rec.wx, y: rec.wy, z: rec.wz } }); };
  let c = make({ x: sp[0], y: sp[1], z: sp[2] }, DEGH);
  const game = createGame(course, { craft }).start(from ? { next: from.join, clock: clock ?? course.joins[craft] ?? 0, from } : {}), pilot = createCoursePilot(course, { surfaceAt }), ctl = { pitch: 0, roll: 0, brake: 0 }, hands = { pitch: 0, roll: 0, brake: 0, flare: 0 };
  const s = { x: 0, y: 0, z: 0, near: Infinity, hOver: 0, landed: null }, track = [];
  landing.reset();
  while (t < maxS && game.view.state !== 'end') {
    pilot.control(c, game.view, ctl);
    const foot = c.polar.footM, low = c.contact.hFeet < ARC.flareBelowM && ctl.pitch < 0;   // the page's hands: S held low is the flare
    hands.pitch = low ? 0 : ctl.pitch; hands.roll = ctl.roll; hands.brake = ctl.brake; hands.flare = low ? 1 : 0;
    air.frame(c.p, c.polar); air.feel(c.p, c.heading, c.bank, c.polar, rec);
    rec.near = nearAt(c.p.x, c.p.y - foot, c.p.z);
    ARCADE.stepFrame(c, hands, rec, groundY, DT, surfaceAt);
    t += DT;
    const e = landing.step(c, DT, t);
    s.x = c.p.x; s.y = c.p.y; s.z = c.p.z; s.near = nearAt(c.p.x, c.p.y - foot, c.p.z); s.hOver = c.p.y - foot - surfaceAt(c.p.x, c.p.z);
    s.landed = e && (e.state === 'ground' || e.state === 'water' || e.state === 'crash' || e.state === 'settle') ? { vDown: Math.max(c.contact.hit, c.contact.vDown, 0), crash: e.state !== 'ground' } : null;
    if (Math.round(t * 60) % 15 === 0) track.push([+c.p.x.toFixed(1), +c.p.y.toFixed(1), +c.p.z.toFixed(1)]);
    if (e?.state === 'crash' && course.type !== 'spot') {
      crashes++;
      const r = game.crash();
      if (r) { c = make(r.p, r.heading); landing.reset(); }
      continue;
    }
    game.step(DT, s);
    if (s.landed && course.type !== 'spot') break;   // down outside a landing course: the run is over (a ring or a stretch never lands)
  }
  track.push([+c.p.x.toFixed(1), +c.p.y.toFixed(1), +c.p.z.toFixed(1)]);
  return { result: game.view.result, view: game.view, s: t, crashes, track };
}

export function stillWorld({ height, cover }) {
  const canopy = createCanopyTop({ height, cover }), kindAt = createKindAt({ height, cover }), surfaceAt = (x, z) => canopy.at(x, z);
  const FLOWS = new Set(['trees', 'rock', 'water']);
  const nearAt = (x, y, z) => {
    const top = surfaceAt(x, z);
    if (y - top > ARC.flowM || (!(top > Math.max(0, height(x, z)) + 1) && !FLOWS.has(kindAt(x, z)))) return Infinity;
    return Math.max(0, y - top);
  };
  return { surfaceAt, nearAt, landing: () => createLanding({ height, kindAt, canopy }) };
}
