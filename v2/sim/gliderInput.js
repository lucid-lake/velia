// The glider's hands: held keys, a gamepad and the tablet's flying finger turned into the one input record the flight reads. Pure;
// nothing allocated per frame.
//   const ramp = createKeyRamp();   ramp.step(dt, held, out, craft?, rate?) → out { roll, pitch, brake }   held: a Set of key codes;
//     craft: 'hang' (default), 'para' or 'sailplane' (KEY_FEEL's row); rate: the flight reads roll as a roll rate (PRO), not a bank
// A key is on or off; the wing wants a smooth command, so each axis is a stick the key leans on. While a key is held its axis aims at
// a target that grows with the hold: from `tap` at the press up to `mid` over riseS, held there until steepAtS, then on to full over steepS (A or D held
// rolls in to a moderate bank and keeps it; held longer, the bank steepens to the craft's limit). The command follows its target
// through a critically damped spring of natural rate w (rad/s; wOff, softer, once let go), solved exactly per 1/240 s step: no step in the command's rate, no
// overshoot, the same curve at 30, 60 or 120 Hz. Let go and the target is 0: the command settles back in about 6 / wOff s and lands
// exactly on 0 (the flight's hands off). The hold is remembered after a release, forgotten at forgetK s per s, so a key let go
// briefly and pressed again goes back to the bank it held (a thumb feathering a key); the other key starts its own hold from 0.
// Both keys of a pair held: 0. pitch + is the nose down (arcade) or faster (PRO), − up or slower; brake is Space, 0 or 1 (the arcade
// flight eases it in itself).
//   keyAxis() → { x, v, h, dir }   one axis's state; stepKeyAxis(a, key, dt, f) moves it one frame with key (+1, −1 or 0) held under
//     the feel row f (KEY_FEEL[craft].roll or .pitch): the film pilot's thumbs preview a key with it
//   readGliderPad(gp, prev, dt, out) → out { roll, pitch, brake, look, again, skip, view, menu, switchDown, switchUp }   gp: a standard-mapping Gamepad (or
//     null: hands off); prev: last frame's pressed buttons (an array of booleans, written back). The left stick flies (x banks, up is
//     the nose down), the left trigger (6) is the brake (its pull 0..1), the right stick looks, A (0) tries again after a crash, B (1) skips its replay, Y (3) steps the view, Menu (9) the menu card, d-pad up (12) is T (its press and its release)
//   touchFly(f, w, h, out) → out { roll, pitch, brake }   f: { x0, y0, x, y, brake } the flying finger (its landing point the bar's
//     centre; brake: a second finger is down), w × h the screen: sideways banks, up is the nose down, full at 0.12 of the screen's width
//     (height), the pad's curve; the second finger the full brake
//   inFlyZone(x, y, w, h) → bool   the right half, below the top bar's band and above the bottom edge's swipe band
//   mergeHands(out, ...parts) → out   each axis summed and clamped to ±1, the brake the strongest hand's
import { stickCurve, PAD, TOUCH } from '../../src/sail/pads.js';

// the feel per craft: the paraglider rolls in slower than the hang glider (a wing on lines swings under its pilot), the sailplane
// slower still (a long span). roll: a bank command (the arcade's), with the hold's moderate bank and its steepening; rate: a roll-rate
// command (PRO's: let go, the wing keeps its bank), eased straight on to full. The pitch keys alike in every craft, straight on to
// full, never porpoising the nose
const feel = (w, wOff, riseS, mid = 0.5) => Object.freeze({ w, wOff, riseS, mid, tap: 0.15, steepAtS: mid < 1 ? 2 : Infinity, steepS: 1.5, forgetK: 4 });
const PITCH_FEEL = feel(8, 7, 0.5, 1);
export const KEY_FEEL = Object.freeze({
  hang: Object.freeze({ roll: feel(9, 6, 0.5), rate: feel(9, 6, 0.5, 1), pitch: PITCH_FEEL }),
  para: Object.freeze({ roll: feel(7, 5.5, 0.6), rate: feel(7, 5.5, 0.6, 1), pitch: PITCH_FEEL }),
  sailplane: Object.freeze({ roll: feel(6.5, 5, 0.7), rate: feel(6.5, 5, 0.7, 1), pitch: PITCH_FEEL }),
});
// a command this close to 0 and this slow, with its key let go, is 0
const REST = Object.freeze({ x: 2e-3, v: 2e-2 }), SUB = 1 / 240;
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
const axisKey = (held, a) => (a.plus.some((k) => held.has(k)) ? 1 : 0) - (a.minus.some((k) => held.has(k)) ? 1 : 0);
const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// the target a hold of h s aims at (0..1)
const holdTarget = (h, f) => f.tap + (f.mid - f.tap) * Math.min(1, h / f.riseS) + (1 - f.mid) * smooth01((h - f.steepAtS) / f.steepS);

export const keyAxis = () => ({ x: 0, v: 0, h: 0, dir: 0 });
export function stepKeyAxis(a, key, dt, f) {
  const n = Math.ceil(dt / SUB - 1e-9), d = dt / n;
  for (let i = 0; i < n; i++) {
    if (key !== 0 && key !== a.dir) { a.dir = key; a.h = 0; }
    if (key !== 0) a.h += d; else a.h = Math.max(0, a.h - f.forgetK * d);
    const T = key !== 0 ? key * holdTarget(a.h, f) : 0;
    // the spring x'' = w² (T − x) − 2 w x', exact for T held over the step
    const w = key !== 0 ? f.w : f.wOff, e = a.x - T, c = a.v + w * e, k = Math.exp(-w * d);
    a.x = T + (e + c * d) * k; a.v = (a.v - w * c * d) * k;
  }
  if (key === 0 && Math.abs(a.x) < REST.x && Math.abs(a.v) < REST.v) { a.x = 0; a.v = 0; }
  return a;
}

export function createKeyRamp(F = KEY_FEEL) {
  const S = { roll: keyAxis(), pitch: keyAxis() };
  const zero = (a) => { a.x = 0; a.v = 0; a.h = 0; a.dir = 0; };
  return {
    state: S,
    reset() { zero(S.roll); zero(S.pitch); },
    step(dt, held, out, craft = 'hang', rate = false) {
      const d = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0, f = F[craft] ?? F.hang;
      if (d > 0) {
        stepKeyAxis(S.roll, axisKey(held, GLIDER_AXES.roll), d, rate ? f.rate : f.roll);
        stepKeyAxis(S.pitch, axisKey(held, GLIDER_AXES.pitch), d, f.pitch);
      }
      out.roll = S.roll.x; out.pitch = S.pitch.x; out.brake = GLIDER_AXES.brake.some((k) => held.has(k)) ? 1 : 0;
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
