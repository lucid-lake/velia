// A paddler's session (the kayakers' cast rows, v2/sim/lakeLife.js `drives: 'kayak'`): launch from her home beach, paddle out to her
// lane, round it to its far point (the goal), rest there, on round the lane, and back to the beach. One closed path a session (the
// beach, the way out, the lane from its nearest vertex, the way back), so v1's agent paddles it as any lane; the rests are the route's
// own (src/sim/kayaks/agent.js: { s, dur }). The last rest is on the beach: she waits there until the fleet retires her out of sight.
// Where she is at the clock is her time since the session's departure walked at her pace, the goal's rest held (cheat on when, never on
// motion: the paddling is v1's own). Pure: plain arrays, no v1 code (the caller makes the polyline from `pts`).
//   sessionPlan(lane, home, { via, restS, laps, speedMs }) → { pts (closed: the beach first), goalS, L, restS, runS (s: the session's
//                                                           length, the goal's rest in it), entry (the lane vertex she joins at) }
//   sessionAt(plan, tIn) → { s (m along pts), restLeft (s, at the goal), done (back on the beach) }
export const SESSION = Object.freeze({ speedMs: 1.25, restS: 480, beachRestS: 3600, laps: 1 });

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function sessionPlan(lane, home, { via = [], restS = SESSION.restS, laps = SESSION.laps, speedMs = SESSION.speedMs } = {}) {
  const n = lane.length;
  let e = 0; for (let i = 1; i < n; i++) if (d2(lane[i], home) < d2(lane[e], home)) e = i;
  const ring = Array.from({ length: n }, (_, k) => lane[(e + k) % n]);
  // the goal: the lane's vertex farthest from the beach (where she rests)
  let g = 0; for (let k = 1; k < n; k++) if (d2(ring[k], home) > d2(ring[g], home)) g = k;
  const out = [home.slice(), ...via.map((p) => p.slice())];
  const pts = [...out];
  for (let l = 0; l < laps; l++) for (const p of ring) pts.push(p.slice());
  pts.push(ring[0].slice());
  for (const p of via.slice().reverse()) pts.push(p.slice());
  // arc lengths: the goal on the first lap; the whole closed loop back to the beach
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + d2(pts[i], pts[i - 1]));
  const L = cum[cum.length - 1] + d2(pts[pts.length - 1], pts[0]);
  const goalS = cum[out.length + g];
  return Object.freeze({ pts: Object.freeze(pts), goalS, L, restS, speedMs, runS: L / speedMs + restS, entry: e });
}

export function sessionAt(plan, tIn) {
  const t = Math.max(0, tIn), tg = plan.goalS / plan.speedMs;
  if (t < tg) return { s: t * plan.speedMs, restLeft: 0, done: false };
  if (t < tg + plan.restS) return { s: plan.goalS, restLeft: tg + plan.restS - t, done: false };
  const s = plan.goalS + (t - tg - plan.restS) * plan.speedMs;
  return s >= plan.L ? { s: plan.L, restLeft: 0, done: true } : { s, restLeft: 0, done: false };
}
