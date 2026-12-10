// The sailboats Tessie's chase camera keeps clear of (ui/tessieCam.js clearance): the Halcyon and the busy lake's, capsized ones too.
// A boat she is knocking over carries its fall's end (heelTo: on its side, the way the knock rolls it), so the eye moves before the rig
// comes down. Pooled rows, no per-frame allocation.
//   const camHulls = createCamHulls({ B, busy, hull });  camHulls() → [{ x, z, heading, heel, heelTo, L, B, rig }]
export function createCamHulls({ B, busy = () => null, hull }) {
  const rows = [], list = [];
  const row = (i, x, z, heading, heel, heelTo) => {
    const r = rows[i] ??= { x: 0, z: 0, heading: 0, heel: 0, heelTo: null, L: hull.L, B: hull.B, rig: true };
    r.x = x; r.z = z; r.heading = heading; r.heel = heel; r.heelTo = heelTo;
    return r;
  };
  return function camHulls() {
    list.length = 0;
    const s = B.state;
    if (s) list.push(row(0, s.x, s.z, s.heading ?? 0, s.heel ?? 0, null));
    const L = busy();
    if (L?.active) for (const b of L.liveBoats) {
      const q = b.phys.state, kn = b.knock;
      list.push(row(list.length, q.x, q.z, q.heading, q.heel ?? 0, kn && !kn.capsized && kn.K ? Math.sign(kn.K) * Math.PI / 2 : null));
    }
    return list;
  };
}
