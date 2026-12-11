// The glider's hands: held keys turned into the one input record the flight reads. Pure; nothing allocated per frame.
//   const ramp = createKeyRamp();   ramp.step(dt, held, out) → out { roll, pitch }   held: a Set of key codes
// A key is on or off; the wing wants a smooth command, so each axis ramps: 0 → 1 in 0.4 s while held, back to 0 in 0.2 s when let
// go (both keys of a pair held: 0). Roll is a roll-rate command (the flight holds the bank above 10° when it is let go); pitch + is
// faster, − slower, 0 is trim.
export const KEY_RAMP = Object.freeze({ upS: 0.4, downS: 0.2 });
export const GLIDER_AXES = Object.freeze({
  roll: Object.freeze({ plus: Object.freeze(['KeyD', 'ArrowRight']), minus: Object.freeze(['KeyA', 'ArrowLeft']) }),
  pitch: Object.freeze({ plus: Object.freeze(['KeyW', 'ArrowUp']), minus: Object.freeze(['KeyS', 'ArrowDown']) }),
});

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
      out.roll = S.roll; out.pitch = S.pitch;
      return out;
    },
  };
}
