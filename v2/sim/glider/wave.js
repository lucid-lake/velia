// Lee waves and the rotor under them, from the terrain along the wind line: the glider's air's fifth term (sim/glider/lift.js), read
// only on a wave day (a stable west flow over the Sierra crest and the Carson Range: sim/weatherWind.js WEATHER_WIND.wave).
//
// Ported from FableFlight, src/orographic.rs (Orography::update and Orography::at, lines 70-172, commit ed11e43),
// https://github.com/FableFlightTeam/FableFlight. Its slope-flow term is left out (lift.js's ridge term is ours). Changed in the port:
// the line is read as the mean of WAVE.cross lines across the wind (one line reads every crag; the air answers the range, so the
// bands run along it), and the wave's sum over the line is kept as running sums at each read, so at() costs a few reads, not a
// loop over the line. The lift is capped at WAVE.capMs and the rotor at WAVE.rotorMaxMs (a calm game).
//   MIT License. Copyright (c) 2026 Rolandjg. Permission is hereby granted, free of charge, to any person obtaining a copy of this
//   software and associated documentation files (the "Software"), to deal in the Software without restriction, including without
//   limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
//   permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
//   this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS
//   IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
//   FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES
//   OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE
//   OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// Linear theory of trapped lee waves: every bit of upwind slope forces the air, and in stable air the answer downwind is a train of
// waves of length λ = 2πU/N (U the wind across the ridge tops, N the Brunt-Väisälä frequency), decaying slowly downstream:
// w(0) = U Σ ∂h/∂s(s) G(−s) Δs, G(ξ) = C k sin(kξ) e^(−ξ/5λ). Strongest from the ridge tops up, weak in the valleys under them; a
// rotor's turbulence under strong waves below the tops (Durran, AMS Meteor. Monogr. 23, 1990; Scorer, QJRMS 75, 1949; FAA AC 00-6B
// ch. 16). Pure: the terrain and the wind arrive as arguments.
//   const wv = createWave({ height })   height(x, z) → m above the lake (non-finite: no ground known there)
//   wv.update(p, wind, t)               once a frame: re-reads the line through p along wind { vx, vz } (the flow aloft, m/s) when
//                                       WAVE.everyS has passed or p moved WAVE.movedM; a wind under 0.5 m/s clears it
//   wv.at(x, y, z, out) → out { w, rotor }   w: the wave's vertical air (m/s), rotor: the rotor's RMS turbulence (m/s); no allocation
//   wv.view() → { lambdaM, U, top } of the last read, or null
import { Y0 } from '../../../src/sim/geo.js';
import { smooth } from '../../../src/sim/core/math.js';

export const WAVE = Object.freeze({
  upM: 50000, downM: 1000, stepM: 200,   // the line: from upM upwind to downM downwind of the wing, a height every stepM
  everyS: 1, movedM: 250,                // re-read after this long (s) or this far (m)
  cross: 5, crossM: 3000,                // the mean of this many lines across the wind, spread over crossM
  stab: 1.0,                             // the wave day's stability (0 mixed .. 1 stable): N = 0.007 + 0.009 · stab per s
  c: 0.4,                                // FableFlight's C: an 800 m ridge half a wavelength wide under 18 m/s at its top gives 4–5 m/s
  lambdaM: [3000, 25000], driveMs: [6, 12], reliefM: 1500,
  capMs: 3,                              // the wave's lift and sink at most this (the handbooks' 0.5–2.5 m/s climbs in Tahoe's wave)
  rotorMaxMs: 1.0,                       // the rotor's RMS at most this
  tropo: [10000, 15000],                 // m above sea level: gone above the tropopause
});

export function createWave({ height, W = WAVE }) {
  const n = Math.floor((W.upM + W.downM) / W.stepM) + 1;
  const H = new Float64Array(n), Pc = new Float64Array(n), Ps = new Float64Array(n), top = new Float64Array(n), known = new Int32Array(n);
  const R = { ok: false, t: 0, x: 0, z: 0, tx: 0, tz: 0, U: 0, lambda: 0, k: 0, drive: 0 };
  const span = Math.floor(W.reliefM / W.stepM);

  function read(p, wind, t) {
    R.t = t; R.x = p.x; R.z = p.z;
    const U = Math.hypot(wind?.vx ?? 0, wind?.vz ?? 0);
    if (!(U >= 0.5)) { R.ok = false; return; }
    const tx = wind.vx / U, tz = wind.vz / U;
    R.tx = tx; R.tz = tz; R.U = U;
    for (let i = 0; i < n; i++) {
      const s = -W.upM + i * W.stepM, cx = p.x + tx * s, cz = p.z + tz * s;
      let sum = 0, m = 0;
      for (let j = 0; j < W.cross; j++) {
        const o = W.cross > 1 ? (j / (W.cross - 1) - 0.5) * W.crossM : 0, h = height(cx - tz * o, cz + tx * o);
        if (Number.isFinite(h)) { sum += Math.max(0, h); m++; }
      }
      H[i] = m ? sum / m : NaN;
    }
    // Brunt-Väisälä frequency: about 0.01 per s in a standard atmosphere, more in a stable one
    const N = 0.007 + 0.009 * W.stab;
    R.lambda = Math.min(W.lambdaM[1], Math.max(W.lambdaM[0], (2 * Math.PI * U) / N));
    R.k = (2 * Math.PI) / R.lambda;
    R.drive = smooth(W.driveMs[0], W.driveMs[1], U) * (0.35 + 0.65 * W.stab);   // waves need the wind across the ridge, best in stable air
    // the running sums: Σ ∂h e^(B/5λ) (cos kB, sin kB) to each point (B its distance from the line's start), so a point's sum over its
    // upwind slope, Σ ∂h e^(−ξ/5λ) (sin kξ, cos kξ) with ξ = A − B, is a rotation of the sums to it (A: the point's own distance)
    const L5 = 5 * R.lambda;
    Pc[0] = 0; Ps[0] = 0; top[0] = Number.isFinite(H[0]) ? H[0] : -Infinity; known[0] = Number.isFinite(H[0]) ? 1 : 0;
    for (let i = 1; i < n; i++) {
      const a = H[i - 1], b = H[i], B = (i - 0.5) * W.stepM;
      let gc = 0, gs = 0;
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const g = (b - a) * Math.exp(B / L5) * (1 - smooth(0.7 * W.upM, W.upM, W.upM - B));   // the far end fades out
        gc = g * Math.cos(R.k * B); gs = g * Math.sin(R.k * B);
      }
      Pc[i] = Pc[i - 1] + gc; Ps[i] = Ps[i - 1] + gs;
      top[i] = Number.isFinite(b) ? Math.max(top[i - 1], b) : top[i - 1];
      known[i] = known[i - 1] + (Number.isFinite(b) ? 1 : 0);
    }
    R.ok = true;
  }

  function update(p, wind, t) {
    const fresh = R.ok && t - R.t < W.everyS && t >= R.t && Math.hypot(p.x - R.x, p.z - R.z) < W.movedM;
    if (!fresh) read(p, wind, t);
  }

  function at(x, y, z, out) {
    out.w = 0; out.rotor = 0;
    if (!R.ok) return out;
    const A = W.upM + (x - R.x) * R.tx + (z - R.z) * R.tz, i0 = A / W.stepM;
    const here = Math.min(n - 1, Math.max(0, Math.round(i0)));
    if (known[here] < 4) return out;
    let lo = Infinity, hi = -Infinity;
    for (let i = Math.max(0, here - span); i <= Math.min(n - 1, here + span); i++) if (Number.isFinite(H[i])) { lo = Math.min(lo, H[i]); hi = Math.max(hi, H[i]); }
    const relief = hi > lo ? hi - lo : 0;
    const e = Math.exp(-A / (5 * R.lambda)), sA = Math.sin(R.k * A), cA = Math.cos(R.k * A);
    const ws = e * (sA * Pc[here] - cA * Ps[here]), wc = e * (cA * Pc[here] + sA * Ps[here]);
    const scale = R.U * W.c * R.k * R.drive;
    let w = ws * scale, amp = Math.hypot(ws, wc) * scale;
    const cap = Math.min(0.6 * R.U, 12);   // the linear answer saturates: waves stronger than this break
    if (amp > cap) { w *= cap / amp; amp = cap; }
    // strongest from the ridge tops up through the middle troposphere, weak in the valleys under them
    const above = y - top[here];
    const env = smooth(-0.6 * Math.max(relief, 300), 600, above) * (1 - smooth(W.tropo[0], W.tropo[1], y + Y0));
    w *= 0.3 + 0.7 * env;
    // the rotor: under strong waves, below about the ridge tops
    const low = 1 - smooth(-200, 400, above);
    const rotor = 0.35 * smooth(1.5, 5, amp) * amp * low;
    const k = amp > W.capMs ? W.capMs / amp : 1;
    out.w = Number.isFinite(w) ? w * k : 0;
    out.rotor = Number.isFinite(rotor) ? Math.min(W.rotorMaxMs, rotor) : 0;
    return out;
  }

  return {
    update, at,
    view: () => (R.ok ? { lambdaM: Math.round(R.lambda), U: +R.U.toFixed(2), top: Math.round(top[Math.round(W.upM / W.stepM)]) } : null),
  };
}
