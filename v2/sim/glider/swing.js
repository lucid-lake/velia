// The paraglider's swing: the pilot hangs 7.5 m under the canopy, a pendulum with a 5.5 s period. Drawn only: the flight model's
// point mass stays the centre of gravity, so the flight and its tests never see it. Pure; nothing allocated per step.
//   const sw = createSwing();   sw.step(dt, bankRate, accel) → sw (its roll and pitch, rad)   sw.reset()
// bankRate: the bank's rate (rad/s, + rolling right); accel: the speed's change along the track (m/s², + faster).
// roll: the canopy's bank past the pilot's (+ more banked: a turn's entry rolls the canopy first, the pilot swings out after it);
// pitch: the canopy ahead of the pilot (+: the bar or a dive surges it forward; the brakes or a flare drop it back).
// θ'' + 2ζωθ' + ω²θ = drive, ω = √(g / L): the roll driven by the bank's acceleration, the pitch by the acceleration over L, each
// held within ±maxDeg.
export const SWING = Object.freeze({ lengthM: 7.5, zeta: 0.3, rollGain: 0.6, maxDeg: 20 });
const G = 9.81, DEG = Math.PI / 180;

export function createSwing(K = SWING) {
  const w = Math.sqrt(G / K.lengthM), cap = K.maxDeg * DEG;
  const self = { roll: 0, pitch: 0, vr: 0, vp: 0, rate: null,
    reset() { self.roll = 0; self.pitch = 0; self.vr = 0; self.vp = 0; self.rate = null; return self; },
    step(dt, bankRate, accel) {
      if (!(dt > 0)) return self;
      const br = Number.isFinite(bankRate) ? bankRate : 0, a = Number.isFinite(accel) ? accel : 0;
      const bankAcc = self.rate == null ? 0 : (br - self.rate) / dt;
      self.rate = br;
      // semi-implicit Euler: stable for the 60 Hz tick at this ω
      self.vr += (K.rollGain * bankAcc - 2 * K.zeta * w * self.vr - w * w * self.roll) * dt;
      self.vp += (a / K.lengthM - 2 * K.zeta * w * self.vp - w * w * self.pitch) * dt;
      self.roll = Math.max(-cap, Math.min(cap, self.roll + self.vr * dt));
      self.pitch = Math.max(-cap, Math.min(cap, self.pitch + self.vp * dt));
      return self;
    },
  };
  return self;
}
