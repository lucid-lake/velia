// The paddle-wheeler's plug-in for v2/main.js (src/core/features.js paddleWheeler): the sim (v2/sim/paddleWheeler.js) on her cast row's
// day (v2/sim/lakeLife.js: cast), her drawing
// (v2/render/paddleWheeler.js: one pipeline, one draw while her level is steady, two while it cross-fades), the vessels' wake map (render/vesselWake.js, the full tier only: hers, or the
// South Lake runabouts' when one of them is nearer the eye: living/powerBoats.js wakeEmitters) and her nav lights in the night's glow
// records. In play she runs her traffic row's laps from her home pier on her timetable (the far LOD is a few hundred triangles; the
// model is built by code, no fetch); a first birth at the start shifts her once within the run she is on so the player meets her
// within a minute (when that run passes the start). ?paddle=x,z,heading[,kn] places her straight along a heading instead (the model's review row).
//   const PW = createPaddlePlugin({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, flags, tier, wake, row, cast })
//   PW.attach({ depthAt, hour, seed, birth, onBump })   once the boat exists;   PW.post(dt, player, hour)   the boat's tick (hour: the day
//   clock, unwrapped)
//   PW.fill(eye, sunElevDeg, { heightAt, race, wakeBusy, extra, dt })   once a frame (extra(eye): the runabouts' wakes; dt: the frame's time, s);   PW.runWater(pass, c)
//   PW.draw(pass, c)   PW.drawContact(pass, c) (after the water)   PW.lights(out, o, opts)   PW.stats()
import { createPaddleWheeler, parsePaddle, paddleRoute, paddleRunFor, paddleLaps, paddleLapS, paddleDims } from '../sim/paddleWheeler.js';
import { lifeOf } from '../sim/lakeLife.js';
import { createPaddleRender } from '../render/paddleWheeler.js';
import { createVesselWake, VESSEL } from '../render/vesselWake.js';

const WAKE_M = 1500;   // m: her wake's map is written while she is this near the eye

// The glass boat has first claim. Otherwise keep both sets of near-field
// emitters on one map when the focus crosses between the two hulls.
// The map clips individual sources against its own snapped bounds.
export function sharedWakeFocus(boat, eye, power) {
  if (!boat) return power ? 'power' : null;
  const d = Math.hypot(boat.x - eye[0], boat.z - eye[2]);
  if (power && power.d < d) return 'power';
  return d < WAKE_M ? 'paddle' : null;
}

export function createPaddlePlugin({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, flags = {}, tier = 'full', wake = null, row = null, cast = null }) {
  const pose = parsePaddle(flags.paddle), route = pose ? null : paddleRoute(row);
  if (!pose && !(route?.length > 1)) return null;   // no placement and no route: no boat
  // her boat: the row's own variant (the north shore's two-deck boat), else the 46 m boat
  const variant = (pose ? pose.variant : row?.variant) === '2deck' ? '2deck' : '3deck', dims = paddleDims(variant);
  const R = createPaddleRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier, variant });
  const VW = tier === 'full' ? createVesselWake({ device, reg, wake, name: 'paddle-wake' }) : null;
  let S = null, lastEye = [0, 0, 0], simT = 0, active = true, wakeOf = null;
  const self = {
    on: true,   // the harness's A/B (hook.paddle.on)
    get sim() { return S; }, render: R, pose, route, variant, hasWake: !!VW,
    attach({ depthAt = null, hour = 13, seed = 1, birth = null, onBump = null } = {}) {
      S = pose ? createPaddleWheeler({ x: pose.x, z: pose.z, headingDeg: pose.headingDeg, kn: pose.kn, depthAt, P: dims }) : createPaddleWheeler({ route, laps: paddleLaps(row), life: cast ? lifeOf(cast, { lapS: paddleLapS(row) }) : null, hour, seed, birth, depthAt, onBump, K: paddleRunFor(row, variant), P: dims });
      if (!pose) import('../assets/towns/piers.json').then((m) => S.setPiers?.((m.default ?? m).piers ?? [])).catch(() => {});   // the piers she keeps off
      return self;
    },
    post(dt, player = null, hour = null) { if (S) { simT += dt; S.post(dt, player, { hour }); } },
    // wakeBusy: another boat holds the vessels' map this frame (the glass boat near the eye): hers stands down (one map on the page)
    fill(eye, sunElevDeg, { heightAt, race = false, wakeBusy = false, extra = null, dt = 0, head = null } = {}) {
      lastEye = eye; active = !race && self.on;
      const boat = active ? S?.boat : null;
      if (VW) {
        const power = race || wakeBusy ? null : extra?.(eye);
        wakeOf = wakeBusy ? null : sharedWakeFocus(boat, eye, power);
        if (wakeBusy) VW.pause();
        else if (!wakeOf) VW.update(null, null);
        else {
          const focus = wakeOf === 'power' ? power.focus :
            { x: boat.x, z: boat.z, fx: Math.sin(boat.heading), fz: -Math.cos(boat.heading) };
          const nearby = boat && power && Math.max(Math.abs(boat.x - power.focus.x),
            Math.abs(boat.z - power.focus.z)) < VESSEL.extent + 72;
          const emitters = nearby ? power.emitters.concat(S.emitters()) :
            wakeOf === 'power' ? power.emitters : S.emitters();
          VW.update(emitters, focus, simT);
        }
      }
      if (!boat) { R.update(null); return; }
      R.update(S, { eye, heightAt, sunElevDeg, dt, head });
    },
    runWater(pass, c) { VW?.run(pass, c); },
    draw(pass, c) { if (S && active) R.draw(pass, c); },
    drawContact(pass, c) { if (S && active) R.drawContact(pass, c); },   // after the water: her contact line, rest ring, bow wave and wash
    lights(out, o, opts) { return S && active ? S.lights(out, o, { ...opts, eye: lastEye }) : 0; },
    get wakeStats() { return VW?.stats ?? null; },
    stats() { return S ? { tier, variant, routed: !!S.routed, mode: S.boat.mode, home: !!S.boat.home, lap: S.lap, x: Math.round(S.boat.x), z: Math.round(S.boat.z), headingDeg: +(S.boat.heading * 180 / Math.PI).toFixed(1), v: +S.boat.v.toFixed(2), wheelRpm: +(S.boat.wheelRate * 60 / (2 * Math.PI)).toFixed(1), yielding: !!S.boat.yielding, tau: S.stats.tau, shoal: S.stats.shoal, wakeOf, render: { ...R.stats }, wake: VW?.stats ? { ...VW.stats } : null } : null; },
  };
  return self;
}
