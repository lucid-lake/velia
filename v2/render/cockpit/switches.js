// The console's toggle switches seated as on a boat's switch panel: each bat stands above its engraved word, clear of it in both
// positions. In the bake the words sit just under the bats' pivots, so a bat thrown down (off) lay across the middle letters
// ("MO|OR", "ANC|HOR", "PRO"). Here each toggle's bat, with its hex nut, rubber boot and the soft shadow behind them, rises SEAT.lift
// on the panel, and its word drops SEAT.drop onto the line of REEF's word (one engraved row along the panel's foot); the lamp and the
// hit cell's anchor stay where they were. DAWN's placard on the cap above ANCHOR is cut down to clear ANCHOR's lit bat. The bat's
// throw is the rig's (rig.js TOGGLE_THROW). Pure (no DOM, no GPU): it edits a parsed asset (asset.js parseCockpit) before the upload.
//   const s = seatSwitches(asset)  → { seated: [{ id, label, moved }], placard: { at, k } }   moved: the shell vertices that rose with the bat
import { composeNodes } from './asset.js';

export const SEAT = Object.freeze({
  lift: 0.025,    // m: the bat's pivot, nut, boot and shadow rise this far up the panel face (the face is vertical there)
  drop: 0.085,    // m: the word drops this far, onto REEF's word's line (the panel's foot)
  nut: { dx: 0.06, dy: 0.065, dz: 0.05 },      // m: the hex nut and boot round the pivot (the shell's own vertices; the lamp's ring lies outside)
  shadow: { dx: 0.09, dy: 0.09, dz: 0.05 },    // m: the soft square shadow behind the switch (a basic, see-through black quad)
  placard: 0.8,   // DAWN's placard (and its words) at this size, about its top edge on the cap: it hangs over ANCHOR's raised bat
});

const identity = (W, o) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].every((v, i) => Math.abs(W[o + i] - v) < 1e-6);
const isShadow = (m) => m.type === 'basic' && m.transparent && (m.color ?? [1]).every((c) => c === 0);

export function seatSwitches({ json, streams }, { lift = SEAT.lift, drop = SEAT.drop, placard = SEAT.placard } = {}) {
  const R = json.roles, N = json.nodes, P = streams.position, W = composeNodes(N);
  const bats = [...Object.entries(R.toggles ?? {}).filter(([, t]) => !t.rotary).map(([id, t]) => ({ id, pivot: t.pivot, text: id.toUpperCase() })),
    ...(R.pro?.toggle ? [{ id: 'pro', pivot: R.pro.toggle.pivot, text: 'PRO' }] : [])];
  const labelNodes = new Set(R.labels.map((L) => L.mesh));
  const shell = json.meshes.filter((m) => identity(W, 16 * m.node) && !labelNodes.has(m.node));
  const centreX = (node) => {
    let s = 0, n = 0;
    for (const m of json.meshes) if (m.node === node) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { s += P[3 * v]; n++; }
    return n ? s / n : NaN;
  };
  const seated = [];
  for (const b of bats) {
    const o = 16 * b.pivot, px = W[o + 12], py = W[o + 13], pz = W[o + 14];
    // the word: this switch's own (its text, engraved on the panel, nearest the pivot)
    const words = R.labels.filter((L) => L.text === b.text && L.plateNode == null && !L.cap);
    const L = words.sort((a, c) => Math.abs(centreX(a.mesh) - px) - Math.abs(centreX(c.mesh) - px))[0];
    if (L) N[L.mesh].p[1] -= drop;
    N[b.pivot].p[1] += lift;
    let moved = 0;
    for (const m of shell) {
      const box = isShadow(json.materials[m.mat]) ? SEAT.shadow : SEAT.nut;
      for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
        if (Math.abs(P[3 * v] - px) < box.dx && Math.abs(P[3 * v + 1] - py) < box.dy && Math.abs(P[3 * v + 2] - pz) < box.dz) { P[3 * v + 1] += lift; moved++; }
      }
    }
    seated.push({ id: b.id, label: L?.mesh ?? null, moved });
  }
  return { seated, placard: shrinkPlacard(json, P, placard) };
}

// the cap's placard (roles.moor: its plate group and its words, MOOR and DAWN) scaled about the middle of its top edge, where it
// meets the cap; the nodes stay (render/cockpit/moor.js places them), so this works before or after the slide along the coaming
function shrinkPlacard(json, P, k) {
  const mo = json.roles.moor, N = json.nodes;
  if (mo?.plate == null || k === 1) return null;
  const under = (node, top) => { for (let p = node; p != null && p >= 0; p = N[p].parent) if (p === top) return true; return false; };
  const plate = json.meshes.filter((m) => under(m.node, mo.plate)), all = json.meshes.filter((m) => [mo.plate, mo.lines, mo.dawn].some((t) => t != null && under(m.node, t)));
  let sx = 0, n = 0, c = null;
  for (const m of plate) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { sx += P[3 * v]; n++; if (!c || P[3 * v + 1] > c[1]) c = [0, P[3 * v + 1], P[3 * v + 2]]; }
  if (!n) return null;
  c[0] = sx / n;
  const seen = new Set();
  for (const m of all) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
    if (seen.has(v)) continue; seen.add(v);
    for (let j = 0; j < 3; j++) P[3 * v + j] = c[j] + k * (P[3 * v + j] - c[j]);
  }
  return { at: c, k };
}
