import { tenderOf } from './skyActivity.js';
// The lake's moving boats as tracks for their wakes from above (render/farWake.js): every boat out on the lake (the busy lake's
// sailboats, the glass boat, the paddle-wheeler, the power traffic, the player's own) recorded as a point every FAR_WAKE.stepM m or
// stepS s, the newest FAR_WAKE.points kept (a boat that jumps more than two steps at once starts a new track). Recorded only while an eye is high (living/plugins/glider.js); a boat first seen under way
// has its track laid back FAR_WAKE.layBack steps along its heading (stopped at the shore), so its V is there at once, short and fresh.
// Nothing here allocates once a boat's track exists: the vessels' list, the tracks' points and the nearest list are reused.
//   lakeVessels(plugins, out = [], own = null) → out: [{ key, x, z, heading, v }] (the boats under way now, the player's own (own: its
//                           state { x, z, heading, u }) first; x, z its bow (the V starts there); heading: 0 north, clockwise; key: the
//                           boat's own object, 'own' for the player's)
//   const T = createWakeTracks({ depthAt })   depthAt(x, z): water depth (m; under 1 m a laid-back track stops)
//   T.update(vessels, t)   once a frame while an eye is high (t: s on the scene clock)
//   T.nearest(eyeX, eyeZ) → the tracks of the FAR_WAKE.boats boats nearest the eye ({ pts: Float32Array (x, z, t0, speed) newest
//                           first, n }; render/farWake.js packFarWake), nearest first
//   T.clear()              every track dropped (the eye came down)
import { FAR_WAKE } from '../render/farWake.js';
import { PADDLE } from '../sim/paddleWheeler.js';
import { TOUR } from '../sim/tourBoat.js';

const MOVING = 0.4;   // m/s: a boat under way
const SAIL_BOW = 3;   // m: a sailboat's stem forward of its middle (the player's and the busy lake's)
const P = FAR_WAKE.points;
export function lakeVessels(plugins, out = [], own = null) {
  let n = 0;
  const put = (key, x, z, heading, v, bow) => {
    if (!Number.isFinite(x) || !(v > MOVING)) return;
    const o = (out[n++] ??= {}); o.key = key; o.x = x + Math.sin(heading) * bow; o.z = z - Math.cos(heading) * bow; o.heading = heading; o.v = v;
  };
  if (own) put('own', own.x, own.z, own.heading, own.u ?? 0, SAIL_BOW);
  const busy = plugins.get('busy');
  if (busy?.active) for (const b of busy.liveBoats) { const q = b.phys.state; put(b, q.x, q.z, q.heading, q.u ?? 0, SAIL_BOW); }
  const tour = plugins.get('tour')?.sim;
  if (tour?.active) put(tour.boat, tour.boat.x, tour.boat.z, tour.boat.heading, tour.boat.v, TOUR.length / 2);
  const paddle = plugins.get('paddle')?.sim;
  if (paddle?.routed) put(paddle.boat, paddle.boat.x, paddle.boat.z, paddle.boat.heading, paddle.boat.v, -PADDLE.bowZ);
  const sortie = tenderOf(plugins);
  if (sortie?.on) { const b=sortie.boat; put(b,b.x,b.z,b.heading,b.v,18.28); }
  const power = plugins.get('power')?.sim;
  if (power) for (const b of power.live) put(b, b.x, b.z, b.heading, b.v, 0.42 * b.C.length);
  out.length = n;
  return out;
}

export function createWakeTracks({ depthAt = () => 50 } = {}) {
  const tracks = new Map();   // key → { pts: Float32Array(P × 4) newest first, n, seen }
  const near = [], dist = [];
  const setPt = (pts, k, x, z, t, v) => { pts[4 * k] = x; pts[4 * k + 1] = z; pts[4 * k + 2] = t; pts[4 * k + 3] = v; };
  const layBack = (tr, b, t) => {
    const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), dt = Math.min(FAR_WAKE.stepS, FAR_WAKE.stepM / b.v);
    setPt(tr.pts, 0, b.x, b.z, t, b.v); tr.n = 1;
    for (let k = 1; k <= FAR_WAKE.layBack; k++) {
      const x = b.x - fx * b.v * dt * k, z = b.z - fz * b.v * dt * k;
      if (depthAt(x, z) < 1) break;
      setPt(tr.pts, tr.n++, x, z, t - dt * k, b.v);
    }
  };
  const unseen = (tr) => { tr.seen = false; };
  const sweep = (tr, key) => { if (!tr.seen) tracks.delete(key); };
  // the nearest list, kept sorted by an insertion (the eye's point set by nearest())
  let ex = 0, ez = 0;
  const rank = (tr) => {
    const d = Math.hypot(tr.pts[0] - ex, tr.pts[1] - ez);
    let i = near.length;
    if (i >= FAR_WAKE.boats && d >= dist[i - 1]) return;
    if (i < FAR_WAKE.boats) { near.push(tr); dist.push(d); } else i--;
    while (i > 0 && dist[i - 1] > d) { near[i] = near[i - 1]; dist[i] = dist[i - 1]; i--; }
    near[i] = tr; dist[i] = d;
  };
  return {
    update(vessels, t) {
      tracks.forEach(unseen);
      for (const b of vessels) {
        let tr = tracks.get(b.key);
        if (!tr) { tracks.set(b.key, tr = { pts: new Float32Array(P * 4), n: 0, seen: true }); layBack(tr, b, t); continue; }
        tr.seen = true;
        const p = tr.pts;
        // a boat placed anew (a sim's start, a respawn) jumps: its old track would join the two places with one long, ageless segment
        if (Math.hypot(b.x - p[0], b.z - p[1]) > 2 * FAR_WAKE.stepM) { layBack(tr, b, t); continue; }
        // the newest point follows the boat until it has run a step from the one behind it, then a new point starts
        if (tr.n > 1 && Math.hypot(p[0] - p[4], p[1] - p[5]) < FAR_WAKE.stepM && t - p[6] < FAR_WAKE.stepS) setPt(p, 0, b.x, b.z, t, b.v);
        else { p.copyWithin(4, 0, 4 * (P - 1)); setPt(p, 0, b.x, b.z, t, b.v); tr.n = Math.min(tr.n + 1, P); }
      }
      tracks.forEach(sweep);
    },
    nearest(x, z) { ex = x; ez = z; near.length = 0; dist.length = 0; tracks.forEach(rank); return near; },
    clear() { tracks.clear(); },
  };
}
