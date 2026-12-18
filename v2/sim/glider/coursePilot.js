// The courses' scripted pilot: a pure controller that flies the glider (sim/glider/glide.js) through a course of
// sim/flightCourses.js as the game (sim/glider/game.js) sees it, and the flight it drives off the page. Its results set the medals
// (tools/v2-glider-course-pars.mjs → sim/flightCoursePars.json), the tests prove with it that every course can be flown with every craft it allows,
// and the page's hook flies a course with it (living/gliderPlayer.js autopilot: the page test, the captures).
//   const P = createCoursePilot(course, { surfaceAt })   surfaceAt(x, z): the crowns, the ground or the lake (m over the lake)
//   P.control(c, view, out) → out { pitch, roll, brake }   c: the glide.js craft; view: the game's view (its next gate)
//   flyCourse(course, craft, { height, surfaceAt, nearAt, landing, maxS, ring, clock }) → { result, view, s, crashes, track }   in the course's own
//     air (sim/glider/courseAir.js, the page's air during a course) at 1/60 s from the course's start (ring: from its start ring, as a
//     free flight begins it, joined at the ring's gate with the clock at its go: clock, else the course's joins), over the crowns: landing a
//     sim/glider/landing.js machine (the crash lines); a ring run's crash respawns at the last gate as the game says; track: the craft's
//     place every 0.25 s and at the end
//   stillWorld({ height, cover }) → { surfaceAt, nearAt, landing() }   the world off the page: the crowns where the cover's forest
//     stands (canopyTop's fallback: no drawn trees read), a proximity run's nearness by the played thing's rule (trees, rock or water
//     within GAME.nearM under the feet), a fresh landing machine on that ground
// The pilot: ring, it aims at a point on the next gate's axis before it (PILOT.leadK of the way in, at most leadM), straight at the
// gate inside PILOT.lastM, a little under its centre (PILOT.lowK of its radius: the craft sinks on through it); prox, to the start banner, then along the stretch to the end banner with its feet PILOT.skimM over the surface ahead (its
// clearance PILOT.skimClearM; a span over PILOT.spanM adds spanK of the rest to both, so a long wing's tips clear a slope abeam); spot, to
// an approach point PILOT.spot.outM before the target on its line (overK of the craft's hands-off glide angle over the target, a
// spiral first where it is too high to make it), then down the line aimed at the
// target itself, the descent tool held while the line is steeper than the hands-off glide, S held in the last PLAY.flareBelowM (the
// flare). Every path is raised to keep PILOT.clearM over the ground or the crowns (PILOT.waterM over the lake), read every PILOT.stepM
// out to PILOT.aheadS s of flight; a path steeper than the dive holds the descent tool (glide.js DESCENT: airbrakes, a drogue, big
// ears), if PILOT.brakeOverM or more over the surface; the bank never brings the low tip within PILOT.tipM of it. The stick reads as
// glide.js's: 0 the hands-off glide, +1 the craft's dive, −1 its zoom.
import * as GLIDE from './glide.js';
import { trimMs } from './glide.js';
import { createGame, GAME } from './game.js';
import { flareStrength } from './landing.js';
import { startRingOf } from '../flightCourses.js';
import { createCanopyTop } from './canopyTop.js';
import { createKindAt } from './cover.js';
import { createLanding } from './landing.js';
import { createCourseAir } from './courseAir.js';
import { POLARS } from './polars.js';
import { wrap } from '../../../src/sim/core/math.js';

const DEG = Math.PI / 180, DT = 1 / 60, FLARE_M = 3;   // FLARE_M: living/gliderPlayer.js PLAY.flareBelowM
export const PILOT = Object.freeze({ leadK: 0.4, leadM: 90, lastM: 45, rollK: 2.5, tipM: 4, brakeOverM: 40, lowK: 0.2, clearM: 14, waterM: 6, aheadS: 3, stepM: 6, skimM: 7, skimClearM: 6, spanM: 10, spanK: 0.8,
  steepK: Object.freeze({ para: 0.3, hang: 0.5, sailplane: 0.8 }),   // the steepest straight line the pilot counts on (drop over distance)
  spot: Object.freeze({ outM: 250, minM: 80, reachK: 1.15, overM: 4, overK: 1.3, slackM: 25, aimM: 30, spiralM: 30, floatS: 1.8, riseM: 30 }) });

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
    const max = Math.asin(Math.max(0.05, Math.min(1, over / (c.polar.spanM / 2)))) / (c.assist.bankDeg * DEG);
    const track = Math.atan2(c.v.x + c.w.x, -(c.v.z + c.w.z));   // the ground track: in a wind the craft crabs onto its line
    out.roll = Math.max(-Math.min(1, max), Math.min(Math.min(1, max), wrap(Math.atan2(x - c.p.x, -(z - c.p.z)) - track) * PILOT.rollK));
  };
  // the stick for path g: the hands-off glide at 0, the full dive and the full zoom at ±1; the descent tool where g is steeper than
  // the dive, or steeper than the path flown with the wing already at its fastest (the paraglider on its bar, a craft near its top
  // speed), never near the crowns
  const pitchFor = (c, g, out) => {
    const gl = c.trimGamma, dive = -c.assist.diveDeg * DEG, now = Math.asin(Math.max(-1, Math.min(1, c.v.y / Math.max(GLIDE.airspeed(c), 1))));
    out.pitch = g <= gl ? Math.min(1, (g - gl) / (dive - gl)) : -Math.min(1, (g - gl) / (c.assist.zoomDeg * DEG - gl));
    const fastest = c.cl <= c.assist.clMin * 1.05 || GLIDE.indicated(c) >= 0.85 * c.topMs, steep = g < dive + 2 * DEG || (fastest && g < now - 2 * DEG);
    out.brake = steep && c.p.y - c.polar.footM - surfaceAt(c.p.x, c.p.z) > PILOT.brakeOverM ? 1 : 0;
  };
  return {
    control(c, view, out) {
      const foot = c.polar.footM, V = GLIDE.airspeed(c);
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
        // too high to reach the start banner low down the steepest line it flies straight: the spiral first (spot's rule)
        const by = surfaceAt(b0.at[0], b0.at[1]) + PILOT.skimM + pad + foot;
        if (view.next === 0 && c.p.y - by > d * PILOT.steepK[c.polar.id] + PILOT.spot.spiralM && c.p.y - foot - surfaceAt(c.p.x, c.p.z) > PILOT.brakeOverM) { out.roll = 1; out.pitch = 1; out.brake = 1; return out; }
        pitchFor(c, view.next === 0 ? pathTo(c, foot, y, d, V) : pathTo(c, foot, y, a, V, PILOT.skimClearM + pad), out);
      } else {
        const t = course.target, h = (t.approach ?? 0) * DEG, ux = Math.sin(h), uz = -Math.cos(h), ty = surfaceAt(t.at[0], t.at[1]);
        // the approach's length: outM, shorter (to minM) where a craft low on its way in cannot glide to that point at the line's
        // height; the approach point's height: the line in from it at overK of the craft's hands-off glide angle over the target
        const k = Math.tan(-c.trimGamma), lineY = (o) => ty + foot + PILOT.spot.overM + o * k * PILOT.spot.overK;
        let outM = PILOT.spot.outM;
        while (outM > PILOT.spot.minM && c.p.y - Math.hypot(t.at[0] - ux * outM - c.p.x, t.at[1] - uz * outM - c.p.z) * k * PILOT.spot.reachK < lineY(outM)) outM -= 10;
        const ax = t.at[0] - ux * outM, az = t.at[1] - uz * outM;
        const along = (c.p.x - ax) * ux + (c.p.z - az) * uz, across = (c.p.x - ax) * uz - (c.p.z - az) * ux, onLine = along > -PILOT.spot.slackM && along < outM + PILOT.spot.slackM && Math.abs(across) < PILOT.spot.slackM * 2;
        const left = Math.hypot(t.at[0] - c.p.x, t.at[1] - c.p.z), hOver = c.p.y - foot - surfaceAt(c.p.x, c.p.z);
        if (!onLine) {
          const dA = Math.hypot(ax - c.p.x, az - c.p.z), ay = lineY(outM);
          // too high to make the approach point down the steepest line the craft flies straight (PILOT.steepK): the spiral (full
          // bank, the nose down, the tool out) until it fits, as a pilot spirals down over the field
          if (c.p.y - ay > dA * PILOT.steepK[c.polar.id] + PILOT.spot.spiralM && hOver > PILOT.brakeOverM) { out.roll = 1; out.pitch = 1; out.brake = 1; return out; }
          steer(c, ax, az, out);
          pitchFor(c, pathTo(c, foot, ay, dA, V), out);
          // far above the line in: the descent tool too, the path no steeper than the dive (the tool steepens it)
          if (Math.atan2(ay - c.p.y, Math.max(dA, 1)) < c.trimGamma * 2 && hOver > PILOT.brakeOverM) out.brake = 1;
          return out;
        }
        const on = Math.min(along + PILOT.spot.aimM, outM + 40);   // a point on the line aimM ahead of the craft's place along it
        steer(c, ax + ux * on, az + uz * on, out);
        // the last metres: S held, the flare (a soft touchdown, as a player lands)
        if (c.contact.hFeet < FLARE_M) { out.pitch = -1; out.brake = 0; return out; }
        // down the line at a point short of the target by the float the flare carries over level ground (none where the ground rises
        // into the target, which ends the float); the descent tool while that line is steeper than the path flown (above the line)
        const rise = ty - surfaceAt(t.at[0] - ux * PILOT.spot.riseM, t.at[1] - uz * PILOT.spot.riseM), short = rise > 2 ? 0 : V * PILOT.spot.floatS;
        const g = Math.atan2(ty + foot - c.p.y, Math.max(left - short, 10)), now = Math.asin(Math.max(-1, Math.min(1, c.v.y / Math.max(V, 1))));
        pitchFor(c, g, out);
        out.brake = g < now - 1 * DEG && hOver > 2 * FLARE_M ? 1 : 0;
      }
      return out;
    },
  };
}

export function flyCourse(course, craft, { height, surfaceAt, nearAt, landing, maxS = 300, ring = false, clock = null }) {
  const from = ring ? startRingOf(course) : null, groundY = (x, z) => Math.max(0, height(x, z)), DEGH = (from ?? course.start).heading * DEG, sp = from?.at ?? course.start.p;
  let t = 0, crashes = 0;
  const air = createCourseAir(course, { height, tReal: () => t }), rec = {};
  // a craft placed in the air there (as the page's begin and respawn: the air felt, the craft at the wind's pace)
  const make = (p, h) => { air.frame(p); air.feel(p, h, 0, POLARS[craft], rec);
    return GLIDE.createCraft(craft, { p, heading: h, speedMs: trimMs(craft, p.y), w: { x: rec.wx, y: rec.wy, z: rec.wz } }); };
  let c = make({ x: sp[0], y: sp[1], z: sp[2] }, DEGH);
  const game = createGame(course, { craft }).start(from ? { next: from.join, clock: clock ?? course.joins[craft] ?? 0, from } : {}), pilot = createCoursePilot(course, { surfaceAt }), ctl = { pitch: 0, roll: 0, brake: 0 }, hands = { pitch: 0, roll: 0, brake: 0, flare: 0 };
  const s = { x: 0, y: 0, z: 0, near: Infinity, hOver: 0, landed: null }, track = [];
  landing.reset();
  while (t < maxS && game.view.state !== 'end') {
    pilot.control(c, game.view, ctl);
    const foot = c.polar.footM, low = c.contact.hFeet < FLARE_M && ctl.pitch < 0;   // the page's hands: S held low is the flare
    hands.pitch = low ? 0 : ctl.pitch; hands.roll = ctl.roll; hands.brake = ctl.brake; hands.flare = flareStrength(c.contact.hFeet, ctl.pitch <= -0.5 ? -1 : 0);
    air.frame(c.p, c.polar); air.feel(c.p, c.heading, c.bank, c.polar, rec);
    GLIDE.stepFrame(c, hands, rec, groundY, DT, surfaceAt);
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
    if (y - top > GAME.nearM || (!(top > Math.max(0, height(x, z)) + 1) && !FLOWS.has(kindAt(x, z)))) return Infinity;
    return Math.max(0, y - top);
  };
  return { surfaceAt, nearAt, landing: () => createLanding({ height, kindAt, canopy }) };
}
