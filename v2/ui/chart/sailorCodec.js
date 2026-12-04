// The sailor layers' data file (v2/assets/chart/sailor.bin): contour lines, soundings, marks, moorings, hazards and the 5 mph line in
// one small binary, built by tools/v2-chart-sailor-bake.mjs and decoded here after first paint. Plain JS, no DOM.
// Format: 'SLR1', then varints (LEB128; z = zigzag for signed). Positions are whole metres from the file's origin (ORIGIN), polylines
// as a start and zigzag deltas.
//   lines     count, then per line: closed (0/1), n points, x0, z0, (dx, dz) × (n − 1)
//   contours  level count, then per level: depth m, lines
//   mph       lines (the 5 mph line)
//   soundings count, then per sounding: tier (0 ring, 1 near, 2 far; +4 forced), dz from the last, zx from the last, depth in decimetres
//   marks     count, then per mark: kind, x, z, flags (bit 0 starboard green, bit 1 lit, bit 2 a chart point already carries it)
//   moorings  count, then x, z zigzag deltas
//   hazards   count, then per hazard: kind (0 rock under water, 1 rock awash, 2 wreck), x, z
// decodeSailor(bytes) → { contours: Map(level → [{ closed, pts: Float32Array(x, z world m …) }]), mph, soundings, marks, moorings, hazards }
// encodeSailor(data) → Uint8Array (data as decodeSailor returns it, pts plain numbers in whole metres)
export const ORIGIN = Object.freeze({ x: -9600, z: -35200 });
export const MARK_KINDS = Object.freeze(['buoy', 'beacon', 'special']);
const MAGIC = [0x53, 0x4c, 0x52, 0x31];

class W {
  constructor() { this.b = []; }
  u(v) { v = Math.max(0, Math.round(v)); while (v >= 128) { this.b.push((v % 128) | 128); v = Math.floor(v / 128); } this.b.push(v); }
  z(v) { v = Math.round(v); this.u(v < 0 ? -2 * v - 1 : 2 * v); }
}
class R {
  constructor(b) { this.b = b; this.i = 0; }
  u() { let v = 0, m = 1, c; do { c = this.b[this.i++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }
  z() { const v = this.u(); return v & 1 ? -(v + 1) / 2 : v / 2; }
}
const putLines = (w, lines) => {
  w.u(lines.length);
  for (const L of lines) {
    const n = L.pts.length / 2;
    w.u(L.closed ? 1 : 0); w.u(n);
    w.u(L.pts[0] - ORIGIN.x); w.u(L.pts[1] - ORIGIN.z);
    for (let i = 1; i < n; i++) { w.z(L.pts[2 * i] - L.pts[2 * i - 2]); w.z(L.pts[2 * i + 1] - L.pts[2 * i - 1]); }
  }
};
const getLines = (r) => {
  const out = [], m = r.u();
  for (let k = 0; k < m; k++) {
    const closed = r.u() === 1, n = r.u(), pts = new Float32Array(2 * n);
    pts[0] = r.u() + ORIGIN.x; pts[1] = r.u() + ORIGIN.z;
    for (let i = 1; i < n; i++) { pts[2 * i] = pts[2 * i - 2] + r.z(); pts[2 * i + 1] = pts[2 * i - 1] + r.z(); }
    out.push({ closed, pts });
  }
  return out;
};

export function encodeSailor(d) {
  const w = new W();
  w.b.push(...MAGIC);
  w.u(d.contours.size);
  for (const [lvl, lines] of d.contours) { w.u(lvl); putLines(w, lines); }
  putLines(w, d.mph);
  w.u(d.soundings.length);
  let pz = 0, px = 0;
  for (const s of d.soundings) {
    w.u(s.tier + (s.must ? 4 : 0)); w.u(s.z - ORIGIN.z - pz); pz = s.z - ORIGIN.z; w.z(s.x - ORIGIN.x - px); px = s.x - ORIGIN.x; w.u(s.dm);
  }
  w.u(d.marks.length);
  for (const m of d.marks) { w.u(MARK_KINDS.indexOf(m.kind)); w.u(m.x - ORIGIN.x); w.u(m.z - ORIGIN.z); w.u((m.green ? 1 : 0) | (m.lit ? 2 : 0) | (m.poi ? 4 : 0)); }
  w.u(d.moorings.length);
  px = 0; pz = 0;
  for (const [x, z] of d.moorings) { w.z(x - ORIGIN.x - px); w.z(z - ORIGIN.z - pz); px = x - ORIGIN.x; pz = z - ORIGIN.z; }
  w.u(d.hazards.length);
  for (const h of d.hazards) { w.u(h.kind); w.u(h.x - ORIGIN.x); w.u(h.z - ORIGIN.z); }
  return Uint8Array.from(w.b);
}

export function decodeSailor(bytes) {
  if (MAGIC.some((c, i) => bytes[i] !== c)) throw new Error('sailor: not a sailor file');
  const r = new R(bytes); r.i = 4;
  const contours = new Map(), nl = r.u();
  for (let k = 0; k < nl; k++) { const lvl = r.u(); contours.set(lvl, getLines(r)); }
  const mph = getLines(r), soundings = [], ns = r.u();
  let pz = 0, px = 0;
  for (let k = 0; k < ns; k++) {
    const t = r.u(); pz += r.u(); px += r.z();
    soundings.push({ tier: t & 3, must: !!(t & 4), x: px + ORIGIN.x, z: pz + ORIGIN.z, dm: r.u() });
  }
  const marks = [], nm = r.u();
  for (let k = 0; k < nm; k++) { const kind = MARK_KINDS[r.u()], x = r.u() + ORIGIN.x, z = r.u() + ORIGIN.z, f = r.u(); marks.push({ kind, x, z, green: !!(f & 1), lit: !!(f & 2), poi: !!(f & 4) }); }
  const moorings = [], nb = r.u();
  px = 0; pz = 0;
  for (let k = 0; k < nb; k++) { px += r.z(); pz += r.z(); moorings.push([px + ORIGIN.x, pz + ORIGIN.z]); }
  const hazards = [], nh = r.u();
  for (let k = 0; k < nh; k++) hazards.push({ kind: r.u(), x: r.u() + ORIGIN.x, z: r.u() + ORIGIN.z });
  return { contours, mph, soundings, marks, moorings, hazards };
}
