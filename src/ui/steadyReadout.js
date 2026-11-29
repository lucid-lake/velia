// A steady number for a dial (2026-11-28): what a boat-speed display does with a jumpy sensor. The raw speed over the ground
// surges with every wave (the slopes and the orbital current) and with every gust; read raw each frame, its tenths flipped
// two to five times a second. A marine display damps it instead, then shows it at a calm rate:
//   1. damping: a critically damped low-pass (time constant tau, solved exactly per step, so 30, 60 and 120 Hz agree): half of a
//      real step shows in about 0.84 tau, nine tenths in about 1.9 tau; a 2.7 s wave's surge passes at 1 / (1 + (π tau / P)²)
//   2. a calm rate: the shown number is looked at hz times a second, never more
//   3. hysteresis: it moves only once the damped value is past the shown one by (0.5 + hyst) of a step, so it never flickers
//      between two neighbours on a boundary; a value that settles inside the band still gets its own digit once its rounding has
//      differed from the shown one for settleS (a steady 5.0 never stays at 4.9)
// The step: a speed shows tenths under 10 and whole numbers from 10 (9.4 kn, 12 kn); the wind whole knots.
//   const r = createReadout(READOUT.speed);   r.step(rawKn, dt) → the shown number; r.text → its string; r.reset()
//   splitTenths('5.3') → ['5', '.3']   (the Coach prints the tenths smaller: the eye reads the whole knots)
export const READOUT = Object.freeze({
  speed: Object.freeze({ tau: 1.2, hz: 2, hyst: 0.5, settleS: 2, tenthsUnder: 10 }),   // a boat-speed display's default damping (1 to 3 s)
  wind: Object.freeze({ tau: 2, hz: 2, hyst: 0.3, settleS: 2, tenthsUnder: 0 }),       // whole knots: the gusts' breath, not each puff
});

const stepOf = (v, tenthsUnder) => (Math.abs(v) < tenthsUnder ? 0.1 : 1);
const fmt = (v, tenthsUnder) => (stepOf(v, tenthsUnder) < 1 ? v.toFixed(1) : String(Math.round(v)));

export function createReadout({ tau = 1.5, hz = 2, hyst = 0.3, settleS = 2, tenthsUnder = 10 } = {}) {
  let x = null, v = 0, since = Infinity, shown = null, off = 0;
  const w = 2 / tau;
  return {
    step(raw, dt) {
      if (!Number.isFinite(raw)) return shown ?? 0;
      if (x == null || !(dt >= 0)) { x = raw; v = 0; }
      else if (dt > 0) { const e = Math.exp(-w * dt), d = x - raw, t = (v + w * d) * dt; x = raw + (d + t) * e; v = (v - w * t) * e; }
      since += dt > 0 ? dt : 0;
      if (shown == null) { shown = +fmt(x, tenthsUnder); since = 0; return shown; }
      if (since >= 1 / hz - 1e-9) {
        since = 0;
        const st = stepOf(x, tenthsUnder), r = +fmt(x, tenthsUnder);
        off = r !== shown ? off + 1 / hz : 0;
        if (Math.abs(x - shown) >= st * (0.5 + hyst) - 1e-9 || off >= settleS - 1e-9) { shown = r; off = 0; }
      }
      return shown;
    },
    reset() { x = null; v = 0; since = Infinity; shown = null; off = 0; },
    get value() { return x; },
    get shown() { return shown; },
    get text() { return shown == null ? '' : fmt(shown, tenthsUnder); },
  };
}

export const splitTenths = (s) => { const i = s.indexOf('.'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i)]; };
