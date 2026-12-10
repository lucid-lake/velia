// The hulls Tessie's chase camera keeps clear of (ui/tessieCam.js clearance): every boat she can knock down and every hull the eye could
// sit inside. The Halcyon (only while she is a target: drawn and sailed), the busy lake's sailboats (capsized ones too), the boats at
// anchor (knocked or not), the glass boat, South Lake's traffic (the paddle-wheeler, the runabouts, the moored hulls; the entries the
// page reads once a frame, the small craft under minL m left out) and a race's rivals whenever a source lists them.
// A boat is struck while a knock holds it: one she knocked down within her hits' grace (struck(id)), a busy-lake boat or a boat at
// anchor in its own knock (a capsized one stays in it), the Halcyon in her own knockdown. Only a struck boat can be down (the camera's
// rule); a heel from the wind alone, however far, never makes one. A struck boat heeling past CAM_FALL.fromDeg and still going over
// carries the end its fall is heading for (heelTo: her heel now plus her heel rate over leadS, at most 90°, kept while she stays over),
// so the eye moves as the rig starts down and stays put while it falls; a knock that never lays her past fromDeg gets none. A boat
// missing from a frame's list starts afresh when it comes back (no rate from a stale heel). Pooled rows, no per-frame allocation.
//   const camHulls = createCamHulls({ B, halcyon, struck, busy, anchored, tour, traffic, rivals, hull, glass });
//   camHulls(dt) → [{ x, z, heading, heel, heelTo, L, B, rig, struck }]
import { ANCHORED } from '../sim/anchoredBoats.js';

const DEG = Math.PI / 180;
export const CAM_FALL = Object.freeze({ fromDeg: 20, rateDeg: 15, leadS: 0.8, minL: 5 });

export function createCamHulls({ B, halcyon = () => false, struck = () => false, busy = () => null, anchored = () => null, tour = () => null, traffic = () => [],
  rivals = () => null, hull, glass = hull }) {
  const K = CAM_FALL, rows = [], list = [], falls = new Map();
  let tick = 0;
  const add = (x, z, heading, heel, heelTo, L, Bm, rig, hit = false) => {
    const r = rows[list.length] ??= { x: 0, z: 0, heading: 0, heel: 0, heelTo: null, L: 0, B: 0, rig: false, struck: false };
    r.x = x; r.z = z; r.heading = heading ?? 0; r.heel = heel; r.heelTo = heelTo; r.L = L; r.B = Bm; r.rig = rig; r.struck = hit;
    list.push(r);
  };
  // the end of a struck boat's fall (rad, signed as the heel), or null while she is upright, righting or not struck
  const fall = (id, heel, hit, dt) => {
    let f = falls.get(id);
    if (!f) falls.set(id, f = { heel, to: null, seen: tick });
    const rate = dt > 0 ? (heel - f.heel) / dt : 0, a = Math.abs(heel);
    f.heel = heel; f.seen = tick;
    if (!hit || a < K.fromDeg * DEG) f.to = null;
    else if (Math.sign(rate) === Math.sign(heel) && Math.abs(rate) >= K.rateDeg * DEG) {
      const to = Math.min(Math.PI / 2, a + Math.abs(rate) * K.leadS);
      f.to = Math.sign(heel) * (f.to != null && Math.sign(f.to) === Math.sign(heel) ? Math.max(Math.abs(f.to), to) : to);
    }
    return f.to;
  };
  const sail = (id, x, z, heading, heel, hit, L, Bm, dt) => add(x, z, heading, heel, fall(id, heel, hit, dt), L, Bm, true, hit);
  return function camHulls(dt = 0) {
    tick++;
    list.length = 0;
    const s = B.state;
    if (s && halcyon()) sail('halcyon', s.x, s.z, s.heading, s.heel ?? 0, struck('halcyon') || !!B.knockdown?.active, hull.L, hull.B, dt);
    const L = busy();
    if (L?.active) for (const b of L.liveBoats) { const q = b.phys.state; sail(b.id, q.x, q.z, q.heading, q.heel ?? 0, !!b.knock || struck(b.id), hull.L, hull.B, dt); }
    const A = anchored(), AK = ANCHORED.knock;
    if (A && A.active !== false && A.boats) for (const b of A.boats) sail(b.id, b.x + b.ox, b.z + b.oz, b.heading, b.kheel ?? 0, !!b.knock || struck(b.id), AK.L, AK.B, dt);
    const T = tour();
    if (T?.active && T.boat) add(T.boat.x, T.boat.z, T.boat.heading, 0, null, glass.L, glass.B, false);
    for (const e of traffic() ?? []) if (e.L >= K.minL) add(e.x, e.z, e.heading, 0, null, e.L, e.B, false);
    for (const e of rivals?.() ?? []) if (e) sail(e.id, e.x, e.z, e.heading, e.heel ?? 0, struck(e.id), e.L ?? hull.L, e.B ?? hull.B, dt);
    for (const [id, f] of falls) if (f.seen !== tick) falls.delete(id);
    return list;
  };
}
