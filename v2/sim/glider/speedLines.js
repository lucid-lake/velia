// The arcade's speed lines: thin streaks hung in the air round the eye, which the wing flies past, so its speed reads in the air itself
// (the dial's needle is not the only cue). Each line is a point fixed in the air, drawn from it to where the eye saw it SPEED.lenS
// seconds ago (on along the ground track: the streak a passing point leaves on a moving eye; render/glider.js draws a head record of
// kind 5 and its tail, the next, of kind 6). A line that falls behind the eye or out of reach is set again ahead, in a ring round the
// track at innerM to outerM off it, a hashed place each time (no randomness).
// Its strength: none at cruise, full at the top speed, the flow adding its share; nothing under Reduce Motion (the caller's share 0).
// Pure; nothing allocated per frame.
//   const L = createSpeedLines(S = SPEED);   L.reset()
//   L.step(eye [x, y, z], v { x, y, z } (the ground velocity, m/s), share 0..1, out Float32Array, at (records), max (records)) → records written
export const SPEED = Object.freeze({ n: 24, aheadM: Object.freeze([20, 90]), innerM: 4, outerM: 16, lenS: 0.08, alpha: 0.55, minMs: 8 });
const SPEED_KIND = 5, TAIL_KIND = 6;
const hash = (i, j) => { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

export function createSpeedLines(S = SPEED) {
  const lines = Array.from({ length: S.n }, () => ({ x: 0, y: 0, z: 0, on: false }));
  let seq = 0;
  // a line set again ahead of the eye along the unit track (ux, uy, uz), in the ring round it
  function place(L, eye, ux, uy, uz) {
    const k = seq++, a = 2 * Math.PI * hash(k, 1), r = S.innerM + (S.outerM - S.innerM) * hash(k, 2), d = S.aheadM[0] + (S.aheadM[1] - S.aheadM[0]) * hash(k, 3);
    let px = -uz, pz = ux; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl;   // the track's horizontal side
    const qx = uy * pz, qy = uz * px - ux * pz, qz = -uy * px;   // up across the track: side × track
    L.x = eye[0] + ux * d + (px * Math.cos(a) + qx * Math.sin(a)) * r;
    L.y = eye[1] + uy * d + qy * Math.sin(a) * r;
    L.z = eye[2] + uz * d + (pz * Math.cos(a) + qz * Math.sin(a)) * r;
    L.on = true;
  }
  return {
    reset() { for (const L of lines) L.on = false; },
    step(eye, v, share, out, at, max) {
      const V = Math.hypot(v.x, v.y, v.z);
      if (!eye || !(share > 0.01) || !(V > S.minMs)) { for (const L of lines) L.on = false; return 0; }
      const ux = v.x / V, uy = v.y / V, uz = v.z / V;
      let m = 0;
      for (const L of lines) {
        if (at + m + 2 > max) break;
        const ahead = L.on ? (L.x - eye[0]) * ux + (L.y - eye[1]) * uy + (L.z - eye[2]) * uz : -1;
        if (!L.on || ahead < 0 || ahead > S.aheadM[1] * 1.5) place(L, eye, ux, uy, uz);
        const o = (at + m) * 4, a = Math.min(0.999, S.alpha * share);
        out[o] = L.x; out[o + 1] = L.y; out[o + 2] = L.z; out[o + 3] = 2 * SPEED_KIND + a;
        out[o + 4] = L.x + v.x * S.lenS; out[o + 5] = L.y + v.y * S.lenS; out[o + 6] = L.z + v.z * S.lenS; out[o + 7] = 2 * TAIL_KIND;
        m += 2;
      }
      return m;
    },
  };
}
