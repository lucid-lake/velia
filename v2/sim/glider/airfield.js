// Lake Tahoe Airport as the sailplane's marina, and its winch launch (the sailplane's start near the south shore). Pure: no DOM, no clock.
// The runway is the towns' (sim/runway.js: its two thresholds); every place here is in the runway's frame, `along` m from
// the south threshold toward the north one and `across` m east of the centre line, so the props sit on the real field: the gliding
// club's hangar west of the parallel taxiway at the north end (where runway 18's launches line up, into the prevailing south-westerly),
// its trailers beside it, three sailplanes tied down on the grass between the taxiway and the runway, a windsock by each threshold on
// the open east side.
//   AIRFIELD                         the layout and the launch's numbers
//   onRunway(along, across) → [x, z]  a place in the runway's frame, in world m
//   fieldClearings() → [{ a, b, r }]   the forest's clearings over the field and the club's yard (world capsules)
//   airfieldNear(x, z) → AIRFIELD or null   the airfield when (x, z) is within reachM of the runway's middle (the south shore's starts)
//   lineup(wind) → { id, heading, at: [x, z], winch: [x, z], cableM }   the runway the wind blows down (its heading the nearest to the
//     wind's own direction: a launch runs into the wind; a calm takes runway 18, the prevailing south-westerly's); the glider lined up
//     lineInM in from its threshold, the winch truck winchInM in from the far one; wind { vx, vz } the air's travel (m/s)
//   createWinch(line, groundAt) → W   the launch: waiting on the runway (the wing on its tip), the cable taken up, the ground run, the
//     rotation, the steep climb, the release at topM over the ground and the push over to the glide. W.step(dt) → W.pose
//     { x, y (the CG), z, heading, gamma (the path's angle, rad), V (m/s), vx, vy, vz, level (0 the wing on its tip … 1 level),
//     aglM, gear }; W.state 'wait' | 'slack' | 'roll' | 'climb' | 'free' | 'done' (the cable released at the end of 'climb');
//     W.go() takes up the cable at once; W.releasedAt (s from the go) once released; W.cable(out, n) → out filled with n + 1 points
//     [x, y, z] from the glider's hook to the winch's drum (null once released)
//   winchFlight(line, groundAt) → { releaseS, releaseAglM, end: pose }   the whole launch run through at once (the thermal's pin, the tests)
import { RUNWAY } from '../runway.js';
import { smooth } from '../../../src/sim/core/math.js';

const DEG = Math.PI / 180;
const AX = [RUNWAY.b[0] - RUNWAY.a[0], RUNWAY.b[1] - RUNWAY.a[1]], LEN = Math.hypot(AX[0], AX[1]), U = [AX[0] / LEN, AX[1] / LEN], V = [-U[1], U[0]];
export const onRunway = (along, across = 0) => [RUNWAY.a[0] + U[0] * along + V[0] * across, RUNWAY.a[1] + U[1] * along + V[1] * across];
const NORTH = Math.atan2(U[0], -U[1]);   // runway 36's heading (rad: 0 north, clockwise)

export const AIRFIELD = Object.freeze({
  id: 'lake-tahoe-airport', name: 'Lake Tahoe Airport', lengthM: LEN, reachM: 9000,
  lineInM: 120, winchInM: 60, calmMs: 1,
  // the club's hangar: its centre, its size (along the runway, across, the eaves' height), its doors on the east face
  hangar: Object.freeze({ along: 2380, across: -240, len: 32, depth: 18, eaveM: 7.2, ridgeM: 8.6 }),
  // the closed trailers each sailplane travels in, parked side by side south of the hangar, nose to the east
  trailers: Object.freeze([Object.freeze([2344, -236]), Object.freeze([2347.4, -236]), Object.freeze([2350.8, -236])]),
  // the winch truck's place while no winch launch uses the runway (a hang glider's landing course, a tow's release): in the club's yard,
  // south of the trailers, nose to the east, never on the runway or the taxiway
  truckPark: Object.freeze([2326, -236]),
  // the sailplanes tied down on the grass, nose into the prevailing wind (runway 18's way), one behind another
  tied: Object.freeze([Object.freeze([2400, -56]), Object.freeze([2385, -58]), Object.freeze([2370, -55])]),
  // the forest's clearing over the field (towns/clearings.js): the runway, the taxiway and the grass between, threshold to threshold;
  // and the club's yard round the hangar and its trailers
  clearM: 110, yard: Object.freeze({ a: Object.freeze([2336, -238]), b: Object.freeze([2400, -240]), r: 30 }),
  // the windsocks: by each threshold, 60 m east of the centre line
  socks: Object.freeze([Object.freeze([150, 60]), Object.freeze([2450, 60])]),
  // the launch: waitS on the runway before the cable is taken up (W takes it up at once), slackS to take it up; the ground run
  // at accelMs2 to liftMs; the rotation at rotDegS to climbDeg at climbMs; from easeM under the top the climb eases to releaseDeg;
  // released at topM over the ground; the push over at pushDegS to glideDeg and to about the sailplane's hands-off speed (flyMs)
  waitS: 1.5, slackS: 1.2, accelMs2: 10, liftMs: 22, rotDegS: 18, climbDeg: 48, climbMs: 32, accelUpMs2: 3, easeM: 60, releaseDeg: 25,
  topM: 400, pushDegS: 18, glideDeg: -2, flyMs: 90 / 3.6, levelMs: 6,
  hookM: 0.45,   // the hook under the CG
  drumM: 1.6,    // the winch's drum over the ground
  sag: Object.freeze({ looseM: 60, tight: 0.008 }),   // the cable's sag: lying on the runway before it is taken up; taut, its share of the span
});
const A = AIRFIELD;
const MID = onRunway(LEN / 2);

export const fieldClearings = () => [{ a: onRunway(0), b: onRunway(LEN), r: A.clearM }, { a: onRunway(...A.yard.a), b: onRunway(...A.yard.b), r: A.yard.r }];
export const airfieldNear = (x, z) => (Math.hypot(x - MID[0], z - MID[1]) <= A.reachM ? A : null);

export function lineup(wind) {
  const sp = Math.hypot(wind?.vx ?? 0, wind?.vz ?? 0);
  // runway 36 runs north (from the south threshold), 18 south; into the wind: the heading nearest the wind's source
  const into = sp >= A.calmMs ? Math.atan2(-wind.vx, wind.vz) : NORTH + Math.PI;
  const north = Math.cos(into - NORTH) > 0;
  const at = north ? onRunway(A.lineInM) : onRunway(LEN - A.lineInM), winch = north ? onRunway(LEN - A.winchInM) : onRunway(A.winchInM);
  return { id: north ? '36' : '18', heading: north ? NORTH : NORTH + Math.PI, at, winch, cableM: Math.hypot(winch[0] - at[0], winch[1] - at[1]) };
}

export function createWinch(line, groundAt) {
  const g = (x, z) => Math.max(0, groundAt(x, z));
  const fx = Math.sin(line.heading), fz = -Math.cos(line.heading), foot = 0.58;
  const pose = { x: line.at[0], y: g(line.at[0], line.at[1]) + foot, z: line.at[1], heading: line.heading, gamma: 0, V: 0, vx: 0, vy: 0, vz: 0, level: 0, aglM: 0, gear: 1 };
  let state = 'wait', t = 0, tGo = null, tSlack = 0, releasedAt = null;
  const W = {
    get state() { return state; }, get releasedAt() { return releasedAt; }, pose,
    go() { if (state === 'wait') { state = 'slack'; tGo = t; tSlack = 0; } },
    step(dt) {
      t += dt;
      if (state === 'wait') { if (t >= A.waitS) W.go(); return pose; }
      if (state === 'slack') { tSlack += dt; if (tSlack >= A.slackS) state = 'roll'; return pose; }
      if (state === 'done') return pose;
      if (state === 'roll') {
        pose.V += A.accelMs2 * smooth(0, 0.4, tSlack - A.slackS + dt) * dt; tSlack += dt;   // the drum bites in over 0.4 s
        if (pose.V >= A.liftMs) state = 'climb';
      } else if (state === 'climb') {
        // the climb's angle: up to climbDeg, then from easeM under the top down to releaseDeg as the cable pulls her over the winch
        const target = (A.climbDeg + (A.releaseDeg - A.climbDeg) * smooth(A.topM - A.easeM, A.topM, pose.aglM)) * DEG;
        pose.gamma += Math.max(-A.rotDegS * DEG * dt, Math.min(A.rotDegS * DEG * dt, target - pose.gamma));
        pose.V = Math.min(A.climbMs, pose.V + A.accelUpMs2 * dt);
        if (pose.aglM >= A.topM) { state = 'free'; releasedAt = t - tGo; }
      } else if (state === 'free') {
        // released: the nose lowered to the glide, the speed to the hands-off glide's
        pose.gamma -= Math.min(A.pushDegS * DEG * dt, pose.gamma - A.glideDeg * DEG);
        pose.V += (A.flyMs - pose.V) * Math.min(1, dt / 0.8);
        if (pose.gamma <= A.glideDeg * DEG + 1e-6) state = 'done';
      }
      const h = pose.V * Math.cos(pose.gamma);
      pose.vx = fx * h; pose.vz = fz * h; pose.vy = pose.V * Math.sin(pose.gamma);
      pose.x += pose.vx * dt; pose.z += pose.vz * dt;
      const g1 = g(pose.x, pose.z) + foot;
      pose.y = state === 'roll' ? g1 : Math.max(pose.y + pose.vy * dt, g1);   // on its wheels the ground carries it
      pose.aglM = pose.y - foot - g(pose.x, pose.z);
      pose.level = smooth(0, A.levelMs, pose.V);
      pose.gear = pose.aglM < 30 ? 1 : 0;
      return pose;
    },
    cable(out, n) {
      if (state === 'free' || state === 'done') return null;
      const hx = pose.x, hy = pose.y - A.hookM, hz = pose.z, wx = line.winch[0], wz = line.winch[1], wy = g(wx, wz) + A.drumM;
      const span = Math.hypot(wx - hx, wz - hz);
      // lying slack until it is taken up, then drawn taut over slackS (a catenary's sag, as a parabola)
      const k = state === 'wait' ? 0 : state === 'slack' ? smooth(0, A.slackS, tSlack) : 1;
      const sag = A.sag.looseM + (A.sag.tight * span - A.sag.looseM) * k;
      for (let i = 0; i <= n; i++) {
        const s = i / n, x = hx + (wx - hx) * s, z = hz + (wz - hz) * s;
        out[i] ??= [0, 0, 0];
        out[i][0] = x; out[i][2] = z; out[i][1] = Math.max(g(x, z) + 0.03, hy + (wy - hy) * s - 4 * sag * s * (1 - s));
      }
      return out;
    },
  };
  return W;
}

export function winchFlight(line, groundAt) {
  const W = createWinch(line, groundAt);
  W.go();
  for (let i = 0; i < 60 * 120 && W.state !== 'done'; i++) W.step(1 / 60);
  return { releaseS: W.releasedAt, end: { ...W.pose } };
}
