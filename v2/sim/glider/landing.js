// The glider's landings: the flare assist, the touchdown's grade and the calm endings. Pure; the played thing owns one.
//   flareStrength(hFeet, pitch) → 0..1    while S is held (pitch ≤ −0.5): 0 at 1.5 m and above, 1 at 0.3 m and below
//   gradeOf(vDown, groundSpeed, tip, groundMs?) → 'clean' | 'runout' | 'hard'   groundMs: the craft's clean ground speed (polar.landMs)
//   const land = createLanding({ height, kindAt, coverOf });   kindAt(x, z) → a ground kind; coverOf(x, z, out) (cover.js)
//   land.step(craft, dt, t) → null | an event { state, grade?, kind }   after each flight tick (t: real seconds)
//   land.state 'aloft' | 'flare' | 'ground' | 'stand' | 'settle' | 'water' | 'ended';  land.end { kind, grade } once ended
//   land.cardDue(t) → true 2.2 s after the end began
// A touchdown is clean at 2.0 m/s down or less and 8 m/s over the ground or less (a craft that lands on a wheel: its polar's landMs); hard over 3 m/s down or with a wingtip on
// the ground over 40 km/h; else a run-out. Trees, town and rock are never touched: the settle guard begins the fade before
// contact (contact under 1.2 s away while descending, or under 25 m over forest). Water ends with the wing's speed fading
// (τ 0.4 s). No crash is ever shown; every ending is calm.
import { smooth } from '../../../src/sim/core/math.js';

export const LANDING = Object.freeze({
  flare: { held: -0.5, from: 1.5, to: 0.3 },
  clean: { down: 2.0, ground: 8 }, hard: { down: 3.0, tipMs: 11.1 },
  settle: { contactS: 1.2, forestM: 25, forest: 0.5 },
  standMs: 1, standS: 2.0, hardS: 1.5, fadeS: 0.8, cardS: 2.2, waterTau: 0.4,
});
const L = LANDING;

export const flareStrength = (hFeet, pitch) => (pitch <= L.flare.held ? 1 - smooth(L.flare.to, L.flare.from, hFeet) : 0);

export function gradeOf(vDown, groundSpeed, tip, groundMs = L.clean.ground) {
  if (vDown > L.hard.down || (tip && groundSpeed > L.hard.tipMs)) return 'hard';
  if (vDown <= L.clean.down && groundSpeed <= groundMs) return 'clean';
  return 'runout';
}

const SETTLE = new Set(['trees', 'town', 'rock']);

export function createLanding({ height, kindAt, coverOf }) {
  const cv = {};
  const self = {
    state: 'aloft', end: null, endT: null, since: 0,
    reset() { self.state = 'aloft'; self.end = null; self.endT = null; self.since = 0; },
    cardDue(t) { return self.endT != null && t - self.endT >= L.cardS; },
    step(c, dt, t) {
      const st = self.state, k = c.contact;
      if (st === 'ended') return null;
      const finish = (state, kind, grade) => { self.state = state; self.end = { kind, grade }; self.endT = t; self.since = t; return { state, kind, grade }; };
      if (st === 'aloft' || st === 'flare') {
        const kind = kindAt(c.p.x, c.p.z), hAgl = c.p.y - c.polar.footM - Math.max(0, height(c.p.x, c.p.z));
        const sink = -(c.v.y + c.w.y);
        coverOf(c.p.x, c.p.z, cv);
        if (!c.ground && SETTLE.has(kind) && ((sink > 0 && hAgl / sink < L.settle.contactS) || (cv.forest >= L.settle.forest && hAgl < L.settle.forestM)))
          return finish('settle', kind, 'settle');
        if (k.tip && !c.ground) return finish('ground', kind, gradeOf(Math.max(0, sink), k.groundSpeed, true, c.polar.landMs));
        if (c.ground) {
          if (kind === 'water') return finish('water', 'water', 'water');
          if (SETTLE.has(kind)) return finish('settle', kind, 'settle');
          return finish('ground', kind, gradeOf(k.vDown, k.groundSpeed, k.tip, c.polar.landMs));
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
