// The player's sloop never sits dead still: a small slow heave and pitch on the drawn pose, a few cm, from the lake's long faint
// swell and the crew shifting. It moves her waterline on her hull and sends the rings off her side (render/heroContact.js reads
// her motion against the water); the physics never sees it. Two slow sines each, at periods with no common beat inside a minute,
// so it never reads as a metronome; it fades out under way, where the waves and her wake carry the motion.
//   bobAt(t, sog) → { heave (m), pitch (rad) } at sim time t s and speed over ground m/s;   applyBob(pose, t) adds it to a pose
// heave and pitch: [amplitude (m or rad), period s, phase rad] each; fade: m/s over which it goes (full at rest)
export const IDLE_BOB = Object.freeze({
  heave: Object.freeze([Object.freeze([0.018, 4.4, 0]), Object.freeze([0.008, 2.7, 1.3])]),
  pitch: Object.freeze([Object.freeze([0.0035, 5.9, 0.7]), Object.freeze([0.0015, 3.3, 2.1])]),
  fade: Object.freeze([0.8, 2.5]),
});
const ss = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
const sum = (rows, t) => rows.reduce((s, [a, p, f]) => s + a * Math.sin(2 * Math.PI * t / p + f), 0);
export function bobAt(t, sog = 0, B = IDLE_BOB) {
  const k = 1 - ss(B.fade[0], B.fade[1], Math.abs(sog || 0));
  return { heave: k * sum(B.heave, t), pitch: k * sum(B.pitch, t) };
}
export function applyBob(pose, t) {
  const b = bobAt(t, pose.sog ?? Math.hypot(pose.u ?? 0, pose.v ?? 0));
  pose.heave = (pose.heave ?? 0) + b.heave; pose.pitch = (pose.pitch ?? 0) + b.pitch;
  return pose;
}
