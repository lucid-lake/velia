// The route's line on the live chart: from the boat through each waypoint, every leg along the planner's own bends round land and
// shoal (src/sail/passagePlan.js createPlanner's plan.legs[k].path, the navigator's findPath; null where the straight line is clear).
// The leg from the boat starts at her place and joins its bend path at the segment she is nearest (the plan is at most a few seconds
// old). With NAV on the route, the leg to the active waypoint is the pilot's own line (sim/autoNav.js line, drawn as navLine), so the
// route's line starts at that waypoint. A bend path is used only when its ends meet the leg's ends (a path from a stale plan is not).
//   routeLine(boat | null, { pts: [{ x, z }], active, leg, paths: [[[x, z], ...] | null] (per waypoint: the leg into it) }, navLine)
//     → [[x, z], ...]
const END_M = 60;   // m: a bend path's end this close to its waypoint (PLAN.arriveM's order) belongs to that leg
const near = (p, x, z, m = END_M) => Math.hypot(p[0] - x, p[1] - z) <= m;

// the path from her place: her, then the path on from the far end of the segment she is nearest
function fromHere(P, s) {
  let k = 1, best = Infinity;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((s.x - a[0]) * dx + (s.z - a[1]) * dz) / L)), d = Math.hypot(a[0] + dx * u - s.x, a[1] + dz * u - s.z);
    if (d < best) { best = d; k = i; }
  }
  return [[s.x, s.z], ...P.slice(k)];
}

export function routeLine(boat, rt, navLine = null) {
  const pts = rt?.pts ?? [], from = rt?.active ? Math.max(0, rt.leg ?? 0) : 0, paths = rt?.paths ?? [];
  const out = [];
  const add = (q) => { const e = out[out.length - 1]; if (!e || Math.hypot(e[0] - q[0], e[1] - q[1]) > 0.5) out.push([q[0], q[1]]); };
  for (let i = from; i < pts.length; i++) {
    const w = pts[i], P = paths[i];
    const fits = P && P.length > 1 && near(P[P.length - 1], w.x, w.z);
    if (i === from) {
      if (rt?.active && navLine && navLine.length > 1) { add([w.x, w.z]); continue; }   // NAV's own line draws this leg
      if (boat) (fits ? fromHere(P, boat) : [[boat.x, boat.z]]).forEach(add);
    } else if (fits && near(P[0], pts[i - 1].x, pts[i - 1].z)) P.forEach(add);
    add([w.x, w.z]);
  }
  return out;
}
