// The glider's turbulence as a field in space: a frozen von Kármán gust field that drifts with the air, which the wing flies
// through. Any point can be sampled, so each part of the craft (the centre of gravity, each tip, the nose, the tail: lift.js
// feel) meets the gust where it is: a vertical gust that differs tip to tip rolls the wing, nose to tail pitches it, and a
// long wing spans many small eddies and averages them out. Pure and seeded; no allocation after construction.
//   const g = createGustField(seed)
//   g.set(sigmaH, lenH, sigmaW, lenW, chordM, cutW)   the RMS gust (m/s) and length scale (m) of the horizontal and the vertical gusts
//                                              here, the craft's mean chord (m; 0: the air itself, untapered), and the size (m) over
//                                              which the vertical gusts taper (a shell of wavelength λ keeps 1 / (1 + (λ / cutW)²) of its
//                                              amplitude; Infinity: none)
//   g.advance(dt, wx, wz, sigma)               carry the field with the air (m/s) and let its eddies turn over at sigma (m/s)
//   g.at(x, y, z, out) → out { x, y, z }       the gust (m/s) at a point; zeros while calm
//   g.visible(cx, cy, cz, slipX, slipZ, alongX, alongZ, lenM, out, o)   the drawn band (render/gustDraw.js): the waves of shells
//                                              VIS_FIRST.. (1.5 km down to 31 m) with their phases at the eye, the field read at
//                                              (eye − slip), and each wave's weight in the gust along (alongX, alongZ), shared as
//                                              a von Kármán spectrum of scale lenM asks and scaled to a unit RMS; VIS_ROWS rows of
//                                              four floats into out from o: the waves (kx, ky, kz, phase), then their weights,
//                                              two rows a shell (four, then two)
//   g.calm() → true while every amplitude is 0
//   g.reset()                                   back to its first state (no drift, the seeded phases): a new flight
// The field is a sum of random Fourier modes (Kraichnan's method): plane waves of velocity across 30 log-spaced wavenumber shells
// (6 km down to 2 m), each shell two orthogonal triads so the gusts are isotropic per component, each wave's velocity across its
// wavevector so the air is incompressible. The shells' amplitudes follow the von Kármán energy spectrum for the scale and
// intensity asked (MIL-HDBK-1797 § B.4.9, L' = 1.339 L), apart for the horizontal and the vertical gusts. Changing a scale or an
// intensity changes only the amplitudes, never where the waves are, so the field never jumps. The eddies turn over slowly (each
// wave's phase drifts at about its own eddy's speed), so still air still gusts. Eddies much shorter than the chord barely lift a
// wing: each shell's share is tapered by the Sears function |S| ≈ 1 / √(1 + π k c). Ours, not FableFlight's: the vertical gusts taper
// above cutW (lift.js: the larger vertical air is the thermals' and the ridge's, a column the wing circles in for minutes).
// Frame: x east, y up, z south (m); the field's own positions are the world's less its drift.
//
// Ported from FableFlight, src/gust.rs (`GustField::new`, `set`, `advance`, `at`, `visible`, `shares`, `Mix`),
// https://github.com/FableFlightTeam/FableFlight @ ed11e43, from Rust to JavaScript: our own short cosine (fcos) for its vectorised
// one, the craft's few probes in place of the airframe's eleven, the vertical fixed to +y.
//   MIT License. Copyright (c) 2026 Rolandjg
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files
//   (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify,
//   merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
//   furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be
//   included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
//   EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
//   NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
//   IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
//   DEALINGS IN THE SOFTWARE.
// (The full text: LICENSES/fableflight-MIT.txt.)

import { PER, VIS_FIRST, VIS_SHELLS, VIS_WAVES, VIS_ROWS } from '../gustRows.js';   // the drawn band's layout (shared with render/gustDraw.js)
export { PER, VIS_FIRST, VIS_SHELLS, VIS_WAVES, VIS_ROWS };

const TAU = 2 * Math.PI;
export const SHELLS = 30, WAVES = SHELLS * PER;
const K_MIN = TAU / 6000, K_MAX = TAU / 2;
const SKIP = 0.02;
// cos(x) within 2e-9, about 3 times Math.cos's speed (the launch's look-ahead samples the field 5 times a tick for minutes): the
// quadrant by π/2 in two parts, then Taylor terms to z^5 on |r| ≤ π/4
const P1 = 1.5707963267341256, P2 = 6.077100506506192e-11, INV = 2 / Math.PI;
export function fcos(x) {
  const q = Math.round(x * INV), r = (x - q * P1) - q * P2, z = r * r;
  const c = 1 + z * (-0.5 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800)))));
  const sn = r * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880)))));
  switch (q & 3) { case 0: return c; case 1: return -sn; case 2: return -c; default: return sn; }
}
const M64 = (1n << 64n) - 1n;

// splitmix64, for laying the waves out from a seed (BigInt: it runs once per field)
function mix(seed) {
  let s = BigInt.asUintN(64, BigInt(seed)) ^ 0x6a09e667f3bcc909n;
  const next = () => {
    s = (s + 0x9e3779b97f4a7c15n) & M64;
    let z = s;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M64;
    return z ^ (z >> 31n);
  };
  return () => Number(next() >> 11n) / 2 ** 53;
}

// the share of the variance in each shell for a von Kármán spectrum of scale len (m): E(k) ∝ (kL')⁴ / (1 + (kL')²)^(17/6), summed to 1
function sharesInto(k, dk, len, out) {
  const lp = 1.339 * Math.max(1, len);
  let sum = 0;
  for (let i = 0; i < SHELLS; i++) { const x2 = (k[i] * lp) ** 2; out[i] = (x2 * x2 / (1 + x2) ** (17 / 6)) * dk[i]; sum += out[i]; }
  for (let i = 0; i < SHELLS; i++) out[i] /= Math.max(sum, 1e-30);
  return out;
}

// a quaternion's rotation of a unit axis (0 x, 1 y, 2 z) into out[o..o+3)
function rotAxis(qx, qy, qz, qw, a, out, o) {
  const vx = a === 0 ? 1 : 0, vy = a === 1 ? 1 : 0, vz = a === 2 ? 1 : 0;
  const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
  out[o] = vx + qw * tx + (qy * tz - qz * ty); out[o + 1] = vy + qw * ty + (qz * tx - qx * tz); out[o + 2] = vz + qw * tz + (qx * ty - qy * tx);
}

export function createGustField(seed = 1) {
  const r = mix(seed);
  const ratio = Math.log(K_MAX / K_MIN) / (SHELLS - 1);
  const k = new Float64Array(SHELLS), dk = new Float64Array(SHELLS);
  const kx = new Float64Array(WAVES), ky = new Float64Array(WAVES), kz = new Float64Array(WAVES);
  const px = new Float64Array(WAVES), py = new Float64Array(WAVES), pz = new Float64Array(WAVES);
  const phase = new Float64Array(WAVES), turn = new Float64Array(WAVES);
  const e = new Float64Array(9);
  let n = 0;
  for (let i = 0; i < SHELLS; i++) {
    k[i] = K_MIN * Math.exp(ratio * i);
    dk[i] = k[i] * 2 * Math.sinh(0.5 * ratio);   // the shell covers half a step either side, in log space
    for (let t = 0; t < PER / 3; t++) {
      // an orthonormal triad turned at random (Shoemake): each wave runs along one axis and moves the air along the next
      const u1 = r(), u2 = r() * TAU, u3 = r() * TAU, a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
      let qx = a * Math.sin(u2), qy = a * Math.cos(u2), qz = b * Math.sin(u3), qw = b * Math.cos(u3);
      const ql = Math.hypot(qx, qy, qz, qw); qx /= ql; qy /= ql; qz /= ql; qw /= ql;
      for (let ax = 0; ax < 3; ax++) rotAxis(qx, qy, qz, qw, ax, e, 3 * ax);
      for (let ax = 0; ax < 3; ax++) {
        const kk = k[i] * Math.exp(ratio * (r() - 0.5)), b2 = 3 * ((ax + 1) % 3);   // each triad's wavenumber jittered a little
        kx[n] = e[3 * ax] * kk; ky[n] = e[3 * ax + 1] * kk; kz[n] = e[3 * ax + 2] * kk;
        px[n] = e[b2]; py[n] = e[b2 + 1]; pz[n] = e[b2 + 2];
        phase[n] = r() * TAU;
        turn[n] = kk * (0.2 + 0.3 * r()) * (r() < 0.5 ? -1 : 1);
        n++;
      }
    }
  }
  const phase0 = phase.slice();
  const ampH = new Float64Array(SHELLS), ampW = new Float64Array(SHELLS);
  const shH = new Float64Array(SHELLS), shW = new Float64Array(SHELLS), shV = new Float64Array(SHELLS), cw = new Float64Array(VIS_WAVES);
  let lenH = NaN, lenW = NaN, lo = 0, hi = 0;   // the shells [lo, hi) with any amplitude
  const drift = { x: 0, z: 0 };

  function set(sigmaH, lH, sigmaW, lW, chordM = 0, cutW = Infinity) {
    if (lH !== lenH) { lenH = lH; sharesInto(k, dk, lH, shH); }
    if (lW !== lenW) { lenW = lW; sharesInto(k, dk, lW, shW); }
    const per = PER / 3, sh = Math.max(0, sigmaH) || 0, sw = Math.max(0, sigmaW) || 0, c = Math.max(0, chordM) || 0;
    let top = 0;
    for (let i = 0; i < SHELLS; i++) {
      const sears = 1 / Math.sqrt(1 + Math.PI * k[i] * c);   // a wing in a sinusoidal gust of reduced frequency k c / 2
      ampH[i] = sh * Math.sqrt((2 * shH[i]) / per) * sears;   // each wave carries a²/2 along its direction; a shell's two triads 2 · a²/2 a component
      ampW[i] = sw * Math.sqrt((2 * shW[i]) / per) * sears / (1 + (TAU / (k[i] * cutW)) ** 2);
      top = Math.max(top, ampH[i], ampW[i]);
    }
    // the sum skips the far tails: shells under SKIP of the strongest (each under 0.04 % of the variance)
    lo = SHELLS; hi = 0;
    for (let i = 0; i < SHELLS; i++) if (Math.max(ampH[i], ampW[i]) > top * SKIP) { lo = Math.min(lo, i); hi = i + 1; }
  }

  function advance(dt, wx, wz, sigma) {
    if (!(dt > 0)) return;
    drift.x += (Number.isFinite(wx) ? wx : 0) * dt; drift.z += (Number.isFinite(wz) ? wz : 0) * dt;
    const s = Math.min(15, Math.max(0, sigma || 0)) * dt;
    for (let i = 0; i < WAVES; i++) { let p = phase[i] + turn[i] * s; if (p >= TAU || p < 0) p -= TAU * Math.floor(p / TAU); phase[i] = p; }
  }

  function at(x, y, z, out) {
    let hx = 0, hz = 0, wy = 0;
    const X = x - drift.x, Y = y, Z = z - drift.z;
    for (let i = lo; i < hi; i++) {
      const ah = ampH[i], aw = ampW[i];
      for (let j = i * PER, e2 = j + PER; j < e2; j++) {
        const c = fcos(kx[j] * X + ky[j] * Y + kz[j] * Z + phase[j]);
        hx += px[j] * c * ah; hz += pz[j] * c * ah; wy += py[j] * c * aw;
      }
    }
    out.x = hx; out.y = wy; out.z = hz;
    return out;
  }

  function visible(cx, cy, cz, slipX, slipZ, alongX, alongZ, lenM, out, o = 0) {
    sharesInto(k, dk, lenM, shV);
    const X = cx - drift.x - slipX, Y = cy, Z = cz - drift.z - slipZ;
    let v = 0;
    for (let j = 0; j < VIS_WAVES; j++) {
      const w = VIS_FIRST * PER + j, q = o + 4 * j;
      let ph = kx[w] * X + ky[w] * Y + kz[w] * Z + phase[w];
      ph -= TAU * Math.floor(ph / TAU);
      out[q] = kx[w]; out[q + 1] = ky[w]; out[q + 2] = kz[w]; out[q + 3] = ph;
      cw[j] = Math.sqrt(shV[(w / PER) | 0]) * (px[w] * alongX + pz[w] * alongZ);
      v += 0.5 * cw[j] * cw[j];
    }
    const s = 1 / Math.sqrt(Math.max(v, 1e-12));
    for (let j = 0; j < VIS_WAVES; j++) out[o + 4 * (VIS_WAVES + 2 * ((j / PER) | 0)) + 4 * (((j % PER) / 4) | 0) + ((j % PER) % 4)] = cw[j] * s;
    return out;
  }

  const calm = () => { for (let i = 0; i < SHELLS; i++) if (ampH[i] !== 0 || ampW[i] !== 0) return false; return true; };
  const reset = () => { phase.set(phase0); drift.x = 0; drift.z = 0; };
  return { set, advance, at, visible, calm, reset, drift };
}
