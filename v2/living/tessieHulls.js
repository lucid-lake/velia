// The hulls Tessie's chase camera keeps clear of (ui/tessieCam.js clearance): every boat she can knock down and every hull the eye could
// sit inside. The Halcyon (only while she is a target: drawn and sailed), the busy lake's sailboats (capsized ones too), the boats at
// anchor (knocked or not), the glass boat, South Lake's traffic (the paddle-wheeler, the runabouts, the moored hulls; each sim's own
// entries, the small craft under minL m left out) and a race's rivals whenever a source lists them.
// A boat heeling past CAM_FALL.fromDeg and still going over carries the end its fall is heading for (heelTo: her heel now plus her
// heel rate over leadS, at most 90°, kept while she stays over), so the eye moves as the rig starts down and stays put while it falls;
// a knock that never lays her past fromDeg gets none. Pooled rows, no per-frame allocation of its own.
//   const camHulls = createCamHulls({ B, halcyon, busy, anchored, tour, traffic, rivals, hull, glass });
//   camHulls(dt) → [{ x, z, heading, heel, heelTo, L, B, rig }]
import { ANCHORED } from '../sim/anchoredBoats.js';

const DEG = Math.PI / 180;
export const CAM_FALL = Object.freeze({ fromDeg: 20, rateDeg: 15, leadS: 0.8, minL: 5 });

export function createCamHulls({ B, halcyon = () => false, busy = () => null, anchored = () => null, tour = () => null, traffic = () => [], rivals = () => null, hull, glass = hull, K = CAM_FALL }) {
  const rows = [], list = [], falls = new Map();
  const add = (x, z, heading, heel, heelTo, L, Bm, rig) => {
    const r = rows[list.length] ??= { x: 0, z: 0, heading: 0, heel: 0, heelTo: null, L: 0, B: 0, rig: false };
    r.x = x; r.z = z; r.heading = heading ?? 0; r.heel = heel; r.heelTo = heelTo; r.L = L; r.B = Bm; r.rig = rig;
    list.push(r);
  };
  // the end of a boat's fall (rad, signed as the heel), or null while she is upright or righting
  const fall = (id, heel, dt) => {
    let f = falls.get(id);
    if (!f) falls.set(id, f = { heel, to: null });
    const rate = dt > 0 ? (heel - f.heel) / dt : 0, a = Math.abs(heel);
    f.heel = heel;
    if (a < K.fromDeg * DEG) f.to = null;
    else if (Math.sign(rate) === Math.sign(heel) && Math.abs(rate) >= K.rateDeg * DEG) {
      const to = Math.min(Math.PI / 2, a + Math.abs(rate) * K.leadS);
      f.to = Math.sign(heel) * (f.to != null && Math.sign(f.to) === Math.sign(heel) ? Math.max(Math.abs(f.to), to) : to);
    }
    return f.to;
  };
  return function camHulls(dt = 0) {
    list.length = 0;
    const s = B.state;
    if (s && halcyon()) add(s.x, s.z, s.heading, s.heel ?? 0, fall('halcyon', s.heel ?? 0, dt), hull.L, hull.B, true);
    const L = busy();
    if (L?.active) for (const b of L.liveBoats) { const q = b.phys.state, h = q.heel ?? 0; add(q.x, q.z, q.heading, h, fall(b.id, h, dt), hull.L, hull.B, true); }
    const A = anchored(), AK = ANCHORED.knock;
    if (A && A.active !== false && A.boats) for (const b of A.boats) add(b.x + b.ox, b.z + b.oz, b.heading, b.kheel ?? 0, fall(b.id, b.kheel ?? 0, dt), AK.L, AK.B, true);
    const T = tour();
    if (T?.active && T.boat) add(T.boat.x, T.boat.z, T.boat.heading, 0, null, glass.L, glass.B, false);
    for (const T2 of traffic() ?? []) if (T2) for (const e of T2.targets()) if (e.L >= K.minL) add(e.x, e.z, e.heading, 0, null, e.L, e.B, false);
    for (const e of rivals?.() ?? []) if (e) { const h = e.heel ?? 0; add(e.x, e.z, e.heading, h, fall(e.id, h, dt), e.L ?? hull.L, e.B ?? hull.B, true); }
    return list;
  };
}
