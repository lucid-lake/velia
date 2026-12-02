// Safe scheduling for BiquadFilterNode parameters. Chrome logs "BiquadFilterNode: state is bad" when a filter's state goes
// non-finite (a NaN in its input is the usual cause, a Q or a frequency pushed out of range the other). These helpers keep every
// automated frequency and Q finite and inside the range the filter can hold, and skip a re-schedule that would change nothing.
export const MIN_HZ = 10;
export const MIN_Q = 0.0001, MAX_Q = 40;
export const MIN_TAU = 0.03;   // a smaller time constant than this is a step, not a ramp

// a frequency in Hz held to [10, 0.45 · sampleRate]; a non-finite value gives `fallback`
export function clampHz(hz, sampleRate = 44100, fallback = 1000) {
  const v = Number.isFinite(hz) ? hz : fallback;
  return Math.min(0.45 * sampleRate, Math.max(MIN_HZ, v));
}
export function clampQ(q, fallback = 0.7) {
  const v = Number.isFinite(q) ? q : fallback;
  return Math.min(MAX_Q, Math.max(MIN_Q, v));
}
// the last value scheduled on a param, so an unchanged target is not scheduled again (a frame's worth of setTargetAtTime for nothing)
const last = new WeakMap();
function schedule(param, v, at, tau) {
  const prev = last.get(param);
  const t = Math.max(MIN_TAU, Number.isFinite(tau) ? tau : MIN_TAU);
  if (prev !== undefined && Math.abs(prev - v) <= 1e-4 * Math.max(Math.abs(v), 1)) return false;
  last.set(param, v);
  param.setTargetAtTime(v, Number.isFinite(at) ? at : 0, t);
  return true;
}
// filter.frequency, eased to hz (clamped); returns false if skipped
export function setFilterHz(filter, hz, at, tau = MIN_TAU) {
  if (!filter?.frequency) return false;
  const sr = filter.context?.sampleRate ?? 44100;
  return schedule(filter.frequency, clampHz(hz, sr, filter.frequency.value), at, tau);
}
export function setFilterQ(filter, q, at, tau = MIN_TAU) {
  if (!filter?.Q) return false;
  return schedule(filter.Q, clampQ(q, filter.Q.value), at, tau);
}
// an AudioParam that is a filter's frequency (beds.js keeps the params, not the nodes)
export function setHzParam(param, hz, at, tau = MIN_TAU, sampleRate = 44100) {
  if (!param) return false;
  return schedule(param, clampHz(hz, sampleRate, param.value), at, tau);
}
