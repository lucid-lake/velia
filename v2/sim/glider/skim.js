// The skim over the water: the feet's spray and the downwash under a wing low over the lake. Pure; one per played glider.
//   const sk = createSkim();  sk.step(dt, w, out, at) → n   w: { x, y, z (the feet), vx, vz (the ground track, m/s), hWing (the wing over
//     the lake, m), water (true over the lake) }; writes n spray drops (x, y, z, then 8 + alpha: the drawing's skim kind 4, render/glider.js) into out from float
//     index at; sk.drag the added drag coefficient now, sk.hiss 0..1 (the spray's hiss), sk.wash { x, z, ux, uz, k } or null
//   sk.reset()
// The spray: the feet 0 to 0.4 m over the water at over 10 m/s throw a rooster tail of drops (SKIM.rate a second, each living lifeS,
// thrown back and up off the feet, up to about 1.3 m, and falling under gravity; it trails 5 to 15 m behind, out from under the wing
// where the chase view sees it) and drag a little (SKIM.dragCd). The downwash: under 5 m of wing height
// over the lake the wing's air darkens the water under it (k 0 at 5 m, 1 at 1.5 m and under), along its track.
export const SKIM = Object.freeze({ feetM: Object.freeze([0, 0.4]), fastMs: 10, rate: 100, lifeS: 1.0, max: 96, dragCd: 0.05, up: Object.freeze([2.5, 5]),
  back: 0.6, spread: 1.2, washM: Object.freeze([5, 1.5]) });
const G = 9.81, SPRAY_KIND = 4;   // the motes' skim kind (render/glider.js vsMote)
const hash = (n, k) => { let h = Math.imul(n, 0x27d4eb2d) ^ Math.imul(k, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

export function createSkim(K = SKIM) {
  const drops = Array.from({ length: K.max }, () => ({ t: Infinity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  const wash = { x: 0, z: 0, ux: 0, uz: 1, k: 0 };
  let n = 0, owe = 0;
  const self = {
    drag: 0, hiss: 0, wash: null,
    reset() { for (const d of drops) d.t = Infinity; owe = 0; self.drag = 0; self.hiss = 0; self.wash = null; },
    step(dt, w, out, at = 0) {
      const gs = Math.hypot(w.vx, w.vz), h = w.y, on = w.water && h >= K.feetM[0] && h <= K.feetM[1] && gs > K.fastMs;
      self.drag = on ? K.dragCd : 0;
      self.hiss = on ? Math.min(1, (gs - K.fastMs) / K.fastMs + 0.4) : 0;
      // new drops at the feet: thrown back along the track at a share of the speed, up, and out to either side
      if (on) {
        owe += K.rate * dt;
        const ux = w.vx / gs, uz = w.vz / gs;
        while (owe >= 1) {
          owe -= 1; n++;
          const d = drops[n % K.max], s = (hash(n, 1) - 0.5) * 2 * K.spread, up = K.up[0] + (K.up[1] - K.up[0]) * hash(n, 2), b = K.back * (0.6 + 0.8 * hash(n, 3));
          d.t = 0; d.x = w.x; d.y = 0.05; d.z = w.z;
          d.vx = w.vx * (1 - b) - uz * s; d.vy = up; d.vz = w.vz * (1 - b) + ux * s;
        }
      } else owe = 0;
      let m = 0;
      for (const d of drops) {
        if (!(d.t < K.lifeS)) continue;
        d.t += dt; d.x += d.vx * dt; d.z += d.vz * dt; d.vy -= G * dt; d.y += d.vy * dt;
        if (d.t >= K.lifeS || d.y < 0) { d.t = Infinity; continue; }
        if (out && at + 4 * m + 3 < out.length) { const o = at + 4 * m; out[o] = d.x; out[o + 1] = d.y; out[o + 2] = d.z; out[o + 3] = 2 * SPRAY_KIND + Math.min(0.999, 1 - d.t / K.lifeS); m++; }
      }
      // the downwash
      const k = w.water && gs > 1 ? Math.min(1, Math.max(0, (K.washM[0] - w.hWing) / (K.washM[0] - K.washM[1]))) : 0;
      if (k > 0) { wash.x = w.x; wash.z = w.z; wash.ux = w.vx / gs; wash.uz = w.vz / gs; wash.k = k; self.wash = wash; } else self.wash = null;
      return m;
    },
  };
  return self;
}
