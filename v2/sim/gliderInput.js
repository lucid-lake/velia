// The glider's hands: held keys, a gamepad and the tablet's flying finger turned into the one input record the flight reads. Pure;
// nothing allocated per frame.
//   const ramp = createKeyRamp();   ramp.step(dt, held, out) → out { roll, pitch, brake }   held: a Set of key codes
// A key is on or off; the wing wants a smooth command, so each axis ramps: 0 → 1 in 0.4 s while held, back to 0 in 0.2 s when let
// go (both keys of a pair held: 0). pitch + is the nose down (arcade) or faster (PRO), − up or slower; brake is Space, 0 or 1 (the arcade
// flight eases it in itself).
//   readGliderPad(gp, prev, dt, out) → out { roll, pitch, brake, look, again, skip, view, menu, switchDown, switchUp }   gp: a standard-mapping Gamepad (or
//     null: hands off); prev: last frame's pressed buttons (an array of booleans, written back). The left stick flies (x banks, up is
//     the nose down), the left trigger (6) is the brake (its pull 0..1), the right stick looks, A (0) tries again after a crash, B (1) skips its replay, Y (3) steps the view, Menu (9) the menu card, d-pad up (12) is T (its press and its release)
//   touchFly(f, w, h, out) → out { roll, pitch, brake }   f: { x0, y0, x, y, brake } the flying finger (its landing point the bar's
//     centre; brake: a second finger is down), w × h the screen: sideways banks, up is the nose down, full at 0.12 of the screen's width
//     (height), the pad's curve; the second finger the full brake
//   inFlyZone(x, y, w, h) → bool   the right half, below the top bar's band and above the bottom edge's swipe band
//   mergeHands(out, ...parts) → out   each axis summed and clamped to ±1, the brake the strongest hand's
import { stickCurve, PAD, TOUCH } from '../../src/sail/pads.js';

export const KEY_RAMP = Object.freeze({ upS: 0.4, downS: 0.2 });
export const GLIDER_AXES = Object.freeze({
  roll: Object.freeze({ plus: Object.freeze(['KeyD', 'ArrowRight']), minus: Object.freeze(['KeyA', 'ArrowLeft']) }),
  pitch: Object.freeze({ plus: Object.freeze(['KeyW', 'ArrowUp']), minus: Object.freeze(['KeyS', 'ArrowDown']) }),
  brake: Object.freeze(['Space']),
});
// the pad: the dead zone of Sail's pad; the look slower than v1's 2.2 rad/s (a calm view); the buttons by the standard mapping
export const GPAD = Object.freeze({ dead: PAD.dead, lookX: 1.2, lookY: 0.96, againBtn: 0, skipBtn: 1, viewBtn: 3, brakeBtn: 6, menuBtn: 9, switchBtn: 12 });
// the flying finger: full deflection at helmFrac of the screen; the zone below topPx (the top bar) and above the bottom swipe band
export const FLY = Object.freeze({ frac: TOUCH.helmFrac, topPx: 70, edgePx: TOUCH.edgePx });

const clamp1 = (v) => (v > 1 ? 1 : v < -1 ? -1 : v);
const axisTarget = (held, a) => (a.plus.some((k) => held.has(k)) ? 1 : 0) - (a.minus.some((k) => held.has(k)) ? 1 : 0);
const toward = (x, target, dt, K) => {
  const rate = dt / (target === 0 ? K.downS : K.upS), d = target - x;
  return x + (d > rate ? rate : d < -rate ? -rate : d);
};

export function createKeyRamp(K = KEY_RAMP) {
  const S = { roll: 0, pitch: 0 };
  return {
    state: S,
    reset() { S.roll = 0; S.pitch = 0; },
    step(dt, held, out) {
      const d = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      S.roll = toward(S.roll, axisTarget(held, GLIDER_AXES.roll), d, K);
      S.pitch = toward(S.pitch, axisTarget(held, GLIDER_AXES.pitch), d, K);
      out.roll = S.roll; out.pitch = S.pitch; out.brake = GLIDER_AXES.brake.some((k) => held.has(k)) ? 1 : 0;
      return out;
    },
  };
}

export function readGliderPad(gp, prev, dt, out) {
  const down = (i) => !!gp?.buttons?.[i]?.pressed;
  const edge = (i) => down(i) && !prev[i];
  out.roll = 0; out.pitch = 0; out.brake = 0; out.look = null; out.again = false; out.skip = false; out.view = false; out.menu = false; out.switchDown = false; out.switchUp = false;
  if (gp) {
    out.roll = stickCurve(gp.axes?.[0] ?? 0, GPAD.dead);
    out.pitch = -stickCurve(gp.axes?.[1] ?? 0, GPAD.dead) || 0;   // the axis is negative up
    const tr = gp.buttons?.[GPAD.brakeBtn];
    out.brake = Math.max(0, Math.min(1, Number.isFinite(tr?.value) ? tr.value : tr?.pressed ? 1 : 0));
    const lx = stickCurve(gp.axes?.[2] ?? 0, GPAD.dead), ly = stickCurve(gp.axes?.[3] ?? 0, GPAD.dead);
    out.look = lx || ly ? [lx * GPAD.lookX * dt, ly * GPAD.lookY * dt] : null;
    out.again = edge(GPAD.againBtn); out.skip = edge(GPAD.skipBtn); out.view = edge(GPAD.viewBtn); out.menu = edge(GPAD.menuBtn); out.switchDown = edge(GPAD.switchBtn);
  }
  out.switchUp = !down(GPAD.switchBtn) && !!prev[GPAD.switchBtn];
  for (const i of [GPAD.againBtn, GPAD.skipBtn, GPAD.viewBtn, GPAD.menuBtn, GPAD.switchBtn]) prev[i] = down(i);
  return out;
}

export function touchFly(f, w, h, out) {
  if (!f) { out.roll = 0; out.pitch = 0; out.brake = 0; return out; }
  out.brake = f.brake ? 1 : 0;
  out.roll = stickCurve(clamp1((f.x - f.x0) / (FLY.frac * w)), GPAD.dead);
  out.pitch = stickCurve(clamp1((f.y0 - f.y) / (FLY.frac * h)), GPAD.dead);
  return out;
}

export const inFlyZone = (x, y, w, h) => x >= 0.5 * w && y > FLY.topPx && y < h - FLY.edgePx;

export function mergeHands(out, ...parts) {
  let r = 0, p = 0, b = 0;
  for (const q of parts) { r += q.roll ?? 0; p += q.pitch ?? 0; b = Math.max(b, q.brake ?? 0); }
  out.roll = clamp1(r); out.pitch = clamp1(p); out.brake = b;
  return out;
}
