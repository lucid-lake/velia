// The glider's endings: the flare assist, the touchdown's grade, the calm endings and the crashes. Pure; the played thing owns one.
//   flareStrength(hFeet, pitch) → 0..1    while S is held (pitch ≤ −0.5): 0 at 1.5 m and above, 1 at 0.3 m and below
//   gradeOf(vDown, groundSpeed, tip, groundMs?) → 'clean' | 'runout' | 'hard'   groundMs: the craft's clean ground speed (polar.landMs)
//   slopeHit(height, x, z, gx, gz, vDown) → { vNormal, vInto }   the speed into the ground along its normal, and the slope's own share of it
//   const land = createLanding({ height, kindAt, canopy, nearBoat });   kindAt(x, z) → a ground kind (cover.js createKindAt);
//     canopy (optional): sim/glider/canopyTop.js (its crown(x, z)); nearBoat(x, z) (optional) → true within the craft's crash.boatM of a boat
//   land.step(craft, dt, t, ridge?) → null | an event { state, grade?, kind }   after each flight tick (t: real seconds; ridge: the air's
//     ridge term at the wing, m/s, negative in a ridge's lee: sim/glider/lift.js)
//   land.state 'aloft' | 'flare' | 'ground' | 'stand' | 'settle' | 'water' | 'crash' | 'ended';  land.end { kind, grade, … } once ended
//   land.cardDue(t) → true 2.2 s after a calm end began (a crash's card is the crash show's: living/gliderCrash.js)
// A touchdown is clean at 2.0 m/s down or less and 8 m/s over the ground or less (a craft that lands on a wheel: its polar's landMs); hard
// over 3 m/s down or with a wingtip on the ground over 40 km/h; else a run-out. A town is never touched: the settle guard begins the fade
// before contact (under 1.2 s away while descending). Everything else is a real surface, and a contact past the craft's crash lines
// (polars.js crash) is a crash: the feet or a wingtip in a crown (canopyTop) at any flying speed, the ground too fast down or into a
// slope, rock (past 31°) at more than a touch, the water fast; never within a boat's reach of the water. Under those lines water ends
// with the wing's speed fading (τ 0.4 s) and rock with a calm "Down on the rocks". A crash's end names its cause: 'stall' (a break in
// the last stallS), else 'lee' (the craft's last lee.s seconds in a ridge's sink), else its surface ('trees', 'water', 'ground'), with the numbers the
// card's line reads, and cut (the craft's row, or a crown hit over cutMs: the card at the contact, no rest shown).
import { smooth } from '../../../src/sim/core/math.js';

export const LANDING = Object.freeze({
  flare: { held: -0.5, from: 1.5, to: 0.3 },
  clean: { down: 2.0, ground: 8 }, hard: { down: 3.0, tipMs: 11.1 },
  settle: { contactS: 1.2 },
  standMs: 1, standS: 2.0, hardS: 1.5, fadeS: 0.8, cardS: 2.2, waterTau: 0.4,
  leeHz: 4, leeKeepS: 10, slopeE: 2,   // the lee's look-back: samples a second, the longest window kept (a polar's lee.s, at most this); the slope's half step (m)
});
const L = LANDING;

export const flareStrength = (hFeet, pitch) => (pitch <= L.flare.held ? 1 - smooth(L.flare.to, L.flare.from, hFeet) : 0);

export function gradeOf(vDown, groundSpeed, tip, groundMs = L.clean.ground) {
  if (vDown > L.hard.down || (tip && groundSpeed > L.hard.tipMs)) return 'hard';
  if (vDown <= L.clean.down && groundSpeed <= groundMs) return 'clean';
  return 'runout';
}

export function slopeHit(height, x, z, gx, gz, vDown) {
  const e = L.slopeE, dx = (height(x + e, z) - height(x - e, z)) / (2 * e), dz = (height(x, z + e) - height(x, z - e)) / (2 * e), n = Math.hypot(dx, 1, dz);
  const vInto = (gx * dx + gz * dz) / n;
  return { vNormal: vDown / n + vInto, vInto };
}

// the wingtips' points (the low tip first) at the wing's height: { x, y, z } × 2 into out
function tipsOf(c, out) {
  const P = c.polar, half = P.spanM / 2, ca = Math.cos(c.bank) * half, sa = Math.sin(c.bank) * half, wy = c.p.y + P.wingUpM;
  const rx = Math.cos(c.heading), rz = Math.sin(c.heading);   // the right wing's direction
  out[0].x = c.p.x + rx * ca; out[0].z = c.p.z + rz * ca; out[0].y = wy - sa;   // the right tip (low in a right bank)
  out[1].x = c.p.x - rx * ca; out[1].z = c.p.z - rz * ca; out[1].y = wy + sa;
  return out;
}

export function createLanding({ height, kindAt, canopy = null, nearBoat = null }) {
  const tips = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
  const N = L.leeKeepS * L.leeHz, lee = { sink: new Float32Array(N), ridge: new Float32Array(N), h: new Float32Array(N), n: 0, i: 0, acc: 0 };
  const brk = { last: Infinity, h: 0 };
  const self = {
    state: 'aloft', end: null, endT: null, since: 0,
    reset() { self.state = 'aloft'; self.end = null; self.endT = null; self.since = 0; lee.n = 0; lee.i = 0; lee.acc = 0; brk.last = Infinity; brk.h = 0; },
    cardDue(t) { return self.state !== 'crash' && self.endT != null && t - self.endT >= L.cardS; },
    step(c, dt, t, ridge = 0) {
      const st = self.state, k = c.contact, X = c.polar.crash;
      if (st === 'ended' || st === 'crash') return null;
      const finish = (state, kind, grade, more) => { self.state = state; self.end = { kind, grade, ...more }; self.endT = t; self.since = t; return { state, kind, grade }; };
      if (st === 'aloft' || st === 'flare') {
        const kind = kindAt(c.p.x, c.p.z), hAgl = c.p.y - c.polar.footM - Math.max(0, height(c.p.x, c.p.z));
        const sink = -(c.v.y + c.w.y), V = Math.hypot(c.v.x, c.v.y, c.v.z), gx = c.v.x + c.w.x, gz = c.v.z + c.w.z;
        // the look-backs: the stall's break (its height), the last 5 s of sink and the ridge's term (the lee)
        if (c.brkT < brk.last) brk.h = hAgl;
        brk.last = c.brkT;
        lee.acc += dt;
        if (lee.acc >= 1 / L.leeHz) { lee.acc -= 1 / L.leeHz; lee.sink[lee.i] = sink; lee.ridge[lee.i] = ridge; lee.h[lee.i] = hAgl; lee.i = (lee.i + 1) % N; lee.n = Math.min(N, lee.n + 1); }
        const crash = (surface, more) => {
          let cause = surface;
          // the lee: the craft's last lee.s seconds (the newest w samples)
          const w = Math.min(N, Math.max(1, Math.round(X.lee.s * L.leeHz))), full = lee.n >= w, first = (lee.i - w + N) % N;
          let mean = 0, mr = 0;
          if (full) { for (let q = 0; q < w; q++) { const j = (first + q) % N; mean += lee.sink[j]; mr += lee.ridge[j]; } mean /= w; mr /= w; }
          if (c.brkT < X.stallS) cause = 'stall';
          else if (full && mean > X.lee.sinkMs && mr < X.lee.ridgeMs) cause = 'lee';
          const cut = X.cut || (surface === 'trees' && V > X.cutMs);
          return finish('crash', surface, 'crash', { cause, cut, speedMs: V, groundMs: Math.hypot(gx, gz), vDown: Math.max(0, sink), at: { x: c.p.x, y: c.p.y, z: c.p.z },
            stallH: brk.h, leeH: full ? lee.h[first] : hAgl, leeSink: mean, ...more });
        };
        if (!c.ground && kind === 'town' && sink > 0 && hAgl / sink < L.settle.contactS) return finish('settle', kind, 'settle');
        // the crowns: the feet or either wingtip under a crown's top
        if (canopy && V > X.crownMs) {
          tipsOf(c, tips);
          if (c.p.y - c.polar.footM < canopy.crown(c.p.x, c.p.z) || tips.some((q) => q.y < canopy.crown(q.x, q.z))) return crash('trees');
        }
        const water = kind === 'water', boat = water && !!nearBoat?.(c.p.x, c.p.z);
        const wet = (vDown, gs) => (boat || (vDown <= X.waterDownMs && gs <= X.waterMs) ? finish('water', 'water', 'water') : crash('water', { vDown }));
        if (k.tip && !c.ground) {
          if (water) return wet(Math.max(0, sink), k.groundSpeed);
          return finish('ground', kind, gradeOf(Math.max(0, sink), k.groundSpeed, true, c.polar.landMs));
        }
        if (c.ground || k.touched) {
          // the frame's touchdown speed (flight.js: kept though a half tick after it the ground mode or the lift took the craft on)
          const vDown = k.touched ? k.hit : k.vDown;
          if (water) return wet(vDown, k.groundSpeed);
          if (kind === 'town') return finish('settle', kind, 'settle');
          const s = slopeHit(height, c.p.x, c.p.z, gx, gz, vDown);
          if (kind === 'rock') return s.vNormal > X.rockMs ? crash('ground', { vDown, vNormal: s.vNormal, rock: true }) : finish('ground', 'rock', 'hard');
          if (vDown > X.downMs || (s.vInto > 0.5 && s.vNormal > X.slopeMs)) return crash('ground', { vDown, vNormal: s.vNormal, slope: s.vInto > 0.5 });
          return finish('ground', kind, gradeOf(vDown, k.groundSpeed, k.tip, c.polar.landMs));
        }
        self.state = hAgl < L.flare.from && c.flare > 0 ? 'flare' : 'aloft';
        return self.state !== st ? { state: self.state, kind } : null;
      }
      if (st === 'water') {
        const f = Math.exp(-dt / L.waterTau);
        c.v.x *= f; c.v.z *= f; c.w.x *= f; c.w.z *= f;
        if (t - self.since >= L.fadeS) { self.state = 'ended'; return { state: 'ended', kind: 'water' }; }
        return null;
      }
      if (st === 'settle' && t - self.since >= L.fadeS) { self.state = 'ended'; return { state: 'ended', kind: self.end.kind }; }
      if (st === 'ground') {
        if (self.end.grade === 'hard' && t - self.since >= L.hardS) { self.state = 'ended'; return { state: 'ended', kind: self.end.kind }; }
        if (self.end.grade !== 'hard' && k.groundSpeed < L.standMs) { self.state = 'stand'; self.since = t; return { state: 'stand', kind: self.end.kind }; }
      }
      if (st === 'stand' && t - self.since >= L.standS) { self.state = 'ended'; return { state: 'ended', kind: self.end.kind }; }
      return null;
    },
  };
  return self;
}
