// The wind field's modifiers (refactor Phase 2 step 4): what changes the one
// wind field (src/wind.js) on top of its day, gusts, shifts and terrain, as a list run in a fixed order. Plain JS.
//
// Each modifier is driven by the field's own plain-data state, so the water's wind worker (src/wind-texture.js
// windState / applyWindState) runs the same list with the same numbers. Two stages, in the field's order:
//   'gust'  a factor on the raw gust, before the gust cap (WindField.gustRaw; toTexture: one value a texel)
//             at(field, x, z, t, adv) → factor;  raster(field, T, sizePx, cellM, t, adv) → the factor per texel of T
//   'flow'  the wind vector after the terrain (WindField.sample; toTexture: after every texel's speed)
//             frame(field, t) → (vx, vz, x, z, out) → out, the new [vx, vz] written into out (no allocation a sample)
// key: the field's property holding its state (plain data, or null: off); windState carries it to the worker.
// on(field): whether it acts now. Off, the field's numbers are what they were without it, bit for bit.
//
//   field.modifiers                      // WIND_MODIFIERS: the gust cells, then the storm's outflow, then the shelters
// More weather adds a modifier here (a front, a sea breeze), driven by a plain-data state on the field.
import { cellFactor, cellRaster } from './wind-cells.js';
import { stormWindFrameInto, applyStormInto } from './weather/stormWind.js';

// gust cells (wow/gusts, src/wind-cells.js): puffs with a sharp leading edge, carried with the air; field.cells: their
// options or null. At the point itself, not on the gust grid: their leading edge stays sharp.
export const gustCells = Object.freeze({
  id: 'cells', key: 'cells', stage: 'gust',
  on: (f) => !!f.cells,
  at: (f, x, z, t, adv) => cellFactor(x, z, t, adv, f.base.dirDeg, f.seed, f.cells),
  raster: (f, T, sizePx, cellM, t, adv) => cellRaster(T.px, T.pz, sizePx, cellM, t, adv, f.base.dirDeg, f.seed, f.cells, T.cells ??= new Float64Array(T.px.length)),
});

// the afternoon thunderstorm's outflow (wow/storm, src/weather/stormWind.js); field.storm: its state or null. The
// frame's part is made once per (state, t) and kept on the field, so sample() allocates nothing per point.
const STORM_POINT = Symbol('storm point');
export const stormOutflow = Object.freeze({
  id: 'storm', key: 'storm', stage: 'flow',
  on: (f) => !!f.storm,
  frame(f, t) {
    const st = f.storm, k = f[STORM_POINT];
    if (k && k.state === st && k.t === t && k.s0 === st.s0 && k.t0 === st.t0 && k.rate === st.rate) return k.fn;
    const at = stormWindFrameInto(st, t), o = { gain: 1, fromDeg: 0, w: 0 };
    const fn = (vx, vz, x, z, out) => applyStormInto(vx, vz, at(x, z, o), out);
    f[STORM_POINT] = { state: st, t, s0: st.s0, t0: st.t0, rate: st.rate, fn };
    return fn;
  },
});

// a harbour's shelter (v2/sim/shelter.js): inside a walled basin the wind is a fraction of the lake's, as a real marina is sheltered by
// its breakwater; the factor ramps smoothly across the walls and the gap (no step). field.shelter: { zones: [{ poly: [[x, z] …], k,
// inM, outM }] } or null. k: the factor deep inside; the ramp runs from outM outside the basin's outline (1) to inM inside it (k), a
// smoothstep on the signed distance to the outline. Speed only: the direction is the lake's (the walls do not turn the air here).
const SHELTER_FN = Symbol('shelter fn');
const insideOf = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const edgeDist = (P, x, z) => {
  let d2 = Infinity;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ax = P[j][0], az = P[j][1], ux = P[i][0] - ax, uz = P[i][1] - az, L2 = ux * ux + uz * uz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / L2)), dx = ax + ux * t - x, dz = az + uz * t - z;
    d2 = Math.min(d2, dx * dx + dz * dz);
  }
  return Math.sqrt(d2);
};
const inBox = (q, x, z) => {
  const P = q.poly, o = q.outM;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
  return !(x < x0 - o || x > x1 + o || z < z0 - o || z > z1 + o);
};
// the factor on the wind's speed at (x, z): 1 outside every zone's ramp, k deep inside
export function shelterAt(shelter, x, z) {
  const Z = shelter?.zones;
  if (!Z) return 1;
  let f = 1;
  for (let n = 0; n < Z.length; n++) {
    const q = Z[n], P = q.poly, o = q.outM;
    if (!inBox(q, x, z)) continue;
    const d = (insideOf(P, x, z) ? 1 : -1) * edgeDist(P, x, z);   // m inside the outline (negative: outside)
    const u = Math.max(0, Math.min(1, (d + o) / (o + q.inM))), w = u * u * (3 - 2 * u);
    f = Math.min(f, 1 - (1 - q.k) * w);
  }
  return f;
}
export const harbourShelter = Object.freeze({
  id: 'shelter', key: 'shelter', stage: 'flow',
  on: (f) => !!f.shelter?.zones?.length,
  near: (f, x, z) => { const Z = f.shelter.zones; for (let n = 0; n < Z.length; n++) if (inBox(Z[n], x, z)) return true; return false; },   // sample(): a point outside every zone's box is not touched
  frame(f) {
    const st = f.shelter, k = f[SHELTER_FN];
    if (k && k.state === st) return k.fn;
    const fn = (vx, vz, x, z, out) => { const m = shelterAt(st, x, z); out[0] = vx * m; out[1] = vz * m; return out; };
    f[SHELTER_FN] = { state: st, fn };
    return fn;
  },
});

export const WIND_MODIFIERS = Object.freeze([gustCells, stormOutflow, harbourShelter]);
