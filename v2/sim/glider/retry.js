// The glider's fast retry: the flight's last 20 s kept four times a second, and the point a crash retries from. Pure: no DOM, no
// clock; one fixed ring, nothing allocated per frame.
//   const ring = createRetryRing();   ring.push(craft, tFlight) (call every frame: it keeps a snapshot each 1/hz s)
//   ring.clear()                      a fresh flight
//   ring.pick(tFlight, { sinceRetryS }) → a snapshot { tFlight, lift, p, v, … } or null (none kept)
//   ring.cut(snap)                    drops every snapshot after snap (a retried line goes on from there, with no loop of the failure)
//   restore(craft, snap, surfaceAt, liftM) → craft   the craft where snap had it: position, velocity, heading and bank exact; the
//     controls neutral (a bank past 10° held, as a let-go bar holds it; the arcade's brake, flow and landing off), no stall, never
//     under the craft's trim speed (the arcade's: its cruise); its feet lifted
//     to liftM over surfaceAt(x, z) (the crowns, the ground or the lake) when lower, the same velocity; the flight model's NaN
//     guard reset to this state
// The point: RETRY.backS before the crash (earlyBackS for a crash under earlyS into the flight; the oldest kept when the ring is
// shorter); within againS of a retry the next goes againBackS back and lifts to againLiftM, so a doomed line cannot loop.
import { steadyGlide } from './polars.js';
import { rho, saveGood } from './flight.js';

export const RETRY = Object.freeze({ hz: 4, keepS: 20, backS: 5, earlyBackS: 4, earlyS: 6, liftM: 30, againS: 10, againBackS: 10, againLiftM: 50 });
const SCALARS = ['heading', 'bank', 'rollRate', 'cl', 'clEff', 'vPrev', 'drop'];   // drop: the arcade's brake and floor share of v.y (sim/glider/arcade.js)
const blank = () => ({ tFlight: -Infinity, p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 }, heading: 0, bank: 0, rollRate: 0, cl: 0, clEff: 0, vPrev: 0, drop: 0, lift: RETRY.liftM });
const copy3 = (a, b) => { a.x = b.x; a.y = b.y; a.z = b.z; };

export function createRetryRing(R = RETRY) {
  const n = Math.round(R.hz * R.keepS), slots = Array.from({ length: n }, blank);
  let head = 0, count = 0, next = 0;   // head: the next slot written; next: the flight time of the next snapshot
  const at = (k) => slots[(head - 1 - k + 2 * n) % n];   // k back from the newest
  const self = {
    get count() { return count; },
    clear() { head = 0; count = 0; next = 0; },
    push(c, tFlight) {
      if (tFlight < next) return;
      next = tFlight + 1 / R.hz;
      const s = slots[head];
      s.tFlight = tFlight; copy3(s.p, c.p); copy3(s.v, c.v); copy3(s.w, c.w);
      for (const key of SCALARS) s[key] = c[key];
      head = (head + 1) % n; count = Math.min(n, count + 1);
    },
    pick(tFlight, { sinceRetryS = Infinity } = {}) {
      if (!count) return null;
      const again = sinceRetryS < R.againS, back = again ? R.againBackS : tFlight < R.earlyS ? R.earlyBackS : R.backS;
      let best = at(count - 1);   // the oldest: the launch while the flight is young
      for (let k = 0; k < count; k++) { const s = at(k); if (s.tFlight <= tFlight - back + 1e-9) { best = s; break; } }
      best.lift = again ? R.againLiftM : R.liftM;
      return best;
    },
    cut(snap) {
      for (let k = 0; k < count; k++) if (at(k) === snap) { head = (head - k + n) % n; count -= k; next = snap.tFlight + 1 / R.hz; return; }
    },
  };
  return self;
}

export function restore(c, s, surfaceAt, liftM = s.lift) {
  copy3(c.p, s.p); copy3(c.v, s.v); copy3(c.w, s.w);
  for (const key of SCALARS) c[key] = s[key];
  const floor = surfaceAt(c.p.x, c.p.z) + liftM + c.polar.footM;
  if (c.p.y < floor) c.p.y = floor;
  // the arcade's craft (sim/glider/arcade.js): its brake, flow and landing let go, and the brake's share of v.y with them, so only the
  // path's own velocity is kept (and never under its cruise)
  if (c.arcade) { c.v.y -= c.drop; c.drop = 0; c.brake = 0; c.flow = 0; c.settle = false; }
  const V = Math.hypot(c.v.x, c.v.y, c.v.z), vt = c.arcade ? c.speeds.cruiseMs : steadyGlide(c.polar, c.polar.clTrim, rho(c.p.y)).speedMs;
  if (V < vt) { const k = vt / Math.max(V, 1e-6); c.v.x *= k; c.v.y *= k; c.v.z *= k; c.vPrev = vt; }
  c.held = Math.abs(c.bank) > (10 * Math.PI) / 180 ? c.bank : null;
  c.rollRate = 0; c.flare = 0; c.stall = 0; c.latched = false; c.broke = false; c.brkT = Infinity; c.ground = false;
  c.contact.hFeet = Infinity; c.contact.vDown = 0; c.contact.tip = false;
  if (c.good) saveGood(c);   // the flight model's NaN guard falls back to this place, never to the crash
  return c;
}
