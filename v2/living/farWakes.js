// The lake's moving boats as tracks for their long wakes from above (render/farWake.js): every boat out on the lake (the busy lake's
// sailboats, the glass boat, the paddle-wheeler, the power traffic) recorded as a point every FAR_WAKE.stepM m or stepS s, the newest
// FAR_WAKE.points kept. A boat first seen under way has its track laid back along its heading at its speed (stopped at the shore), so
// its wake is there at once, never growing from nothing in view.
//   lakeVessels(plugins, out = [], own = null) → out: [{ id, x, z, heading, v }] (the boats under way now, the player's own (own: its
//                           state { x, z, heading, u }) first; heading: 0 north, clockwise)
//   const T = createWakeTracks({ depthAt })   depthAt(x, z): water depth (m; under 1 m a laid-back track stops)
//   T.update(vessels, t)   once a frame (t: s on the scene clock)
//   T.nearest(eyeX, eyeZ, t) → tracks of the FAR_WAKE.boats nearest boats: each [[x, z, age s, speed m/s], …] newest first, the boat's own
//                           pose first (render/farWake.js packFarWake)
import { FAR_WAKE } from '../render/farWake.js';

const MOVING = 0.4;   // m/s: a boat under way
export function lakeVessels(plugins, out = [], own = null) {
  out.length = 0;
  const put = (id, x, z, heading, v) => { if (Number.isFinite(x) && v > MOVING) out.push({ id, x, z, heading, v }); };
  if (own) put('own', own.x, own.z, own.heading, Math.max(0, own.u ?? 0));
  const busy = plugins.get('busy');
  if (busy?.active) for (const b of busy.liveBoats) { const q = b.phys.state; put(`busy:${b.id}`, q.x, q.z, q.heading, Math.max(0, q.u ?? 0)); }
  const tour = plugins.get('tour')?.sim;
  if (tour?.active) put('tour', tour.boat.x, tour.boat.z, tour.boat.heading, tour.boat.v);
  const paddle = plugins.get('paddle')?.sim;
  if (paddle?.routed) put('paddle', paddle.boat.x, paddle.boat.z, paddle.boat.heading, paddle.boat.v);
  const power = plugins.get('power')?.sim;
  if (power) for (const b of power.live) put(`power:${b.id}`, b.x, b.z, b.heading, b.v);
  return out;
}

export function createWakeTracks({ depthAt = () => 50 } = {}) {
  const tracks = new Map();   // id → { pts: [[x, z, t, v]] newest first, seen }
  const layBack = (b, t) => {
    const pts = [[b.x, b.z, t, b.v]], fx = Math.sin(b.heading), fz = -Math.cos(b.heading);
    const dt = Math.min(FAR_WAKE.stepS, FAR_WAKE.stepM / b.v);
    for (let k = 1; k < FAR_WAKE.points; k++) {
      const x = b.x - fx * b.v * dt * k, z = b.z - fz * b.v * dt * k;
      if (depthAt(x, z) < 1) break;
      pts.push([x, z, t - dt * k, b.v]);
    }
    return pts;
  };
  return {
    update(vessels, t) {
      for (const tr of tracks.values()) tr.seen = false;
      for (const b of vessels) {
        let tr = tracks.get(b.id);
        if (!tr) { tracks.set(b.id, tr = { pts: layBack(b, t), seen: true }); continue; }
        tr.seen = true;
        const p = tr.pts;
        if (p.length > 1 && Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) < FAR_WAKE.stepM && t - p[1][2] < FAR_WAKE.stepS) p[0] = [b.x, b.z, t, b.v];
        else { p.unshift([b.x, b.z, t, b.v]); if (p.length > FAR_WAKE.points) p.length = FAR_WAKE.points; }
      }
      for (const [id, tr] of tracks) if (!tr.seen) tracks.delete(id);
    },
    nearest(ex, ez, t) {
      const list = [...tracks.values()].map((tr) => ({ tr, d: Math.hypot(tr.pts[0][0] - ex, tr.pts[0][1] - ez) })).sort((a, b) => a.d - b.d).slice(0, FAR_WAKE.boats);
      return list.map(({ tr }) => tr.pts.map(([x, z, t0, v]) => [x, z, Math.max(0, t - t0), v]));
    },
  };
}
