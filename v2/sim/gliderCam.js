// The glider's camera rig: each craft's views, cycled by C in the order of its row's `views` (RIGS: the hang glider's GCAM, the
// paraglider's GCAM_PARA, the sailplane's GCAM_SAIL; a new craft adds a row). The views, as flying films frame a flight:
//   chase   behind the wing, level horizon (below)                     eye     the pilot's eye (the hang glider's pod, the sailplane's seat)
//   tip     a camera fixed out on the wingtip looking in at the pilot, the sail between (a mount: it rides the bank; the horizon kept
//           near level, only `roll` of the bank shown, at most rollMaxDeg)
//   front   a camera flying ahead and to the side, looking back at the pilot under the canopy (the paraglider's: both in one frame)
//   side    a slow three-quarter orbit: from azDeg[0] to azDeg[1] off the nose and back over periodS (at most about 4°/s), held at
//           reducedAzDeg under Reduce Motion; front and side follow the heading on the chase's yaw spring and take no roll
//           front and side pull in toward the craft (eased back out over reachS) when the ground would come between
// Every view outside the wing keeps 3 m over land and 1.5 m over water (ground), never inside the wing (the row's `wing`: wingClear).
// Pure (no DOM, no clock, no randomness); one rig a craft, its state kept between frames, nothing allocated per frame.
//   const cam = createGliderCam(K = GCAM);   cam.view(id) (one of cam.views)   cam.views   cam.reset()   (the next step starts settled: no spring motion)
//   cam.step(dt, pose, look, env) → { pos, target, up, fov, near }   the camera record placeCamera reads (the same object each frame)
//   wingClear(K, pos, pose) → m from the wing's skin to pos (negative inside), in the row's simple wing (a slab, or the canopy's arc)
// pose: { x, y, z, vx, vy, vz, heading, turn, bank, gamma, pitch?, airspeed?, vTrim?, vTop? } (world metres, the ground velocity m/s; heading rad
// clockwise from north, turn its rate rad/s, bank rad + right wing down, gamma the climb angle rad, pitch the airframe's drawn attitude
// rad nose up (a seat's eye rides it; gamma without it); the airspeed and the craft's trim
// speed, m/s, for the low pass's lens); look: [dx, dy] rad this frame (the page's drag) or null; env: { groundAt(x, z) → m above the
// lake (negative: the lake bed), crownsAt?(x, z) → the trees' top there (m above the lake), aspect, reduced }.
// The comfort rules, as numbers: the chase view takes 15 % of the low-passed bank (at most 5°) and 20 % of the climb angle (at most
// 4°); its yaw follows the heading on a critically damped spring, never faster than 40°/s (20°/s under Reduce Motion, which also
// takes no roll); the lens is fixed per view; the wing's fast vertical motion reaches the eye at 30 % at most (±1.5 m), so
// turbulence moves the wing, never the camera; the pilot's eye takes its bob out up to ±0.15 m (steadyCamera.js HORIZON: ±0.22 m
// under Reduce Motion). The eye stays 3 m over land and 1.5 m over water with a clear line to the wing.
// The approach and the low pass: from 40 m over the surface (the crowns where trees stand, the ground, the lake) down the chase eases
// (τ 2.5 s) in to 11 m behind, down to 2.4 m over the wing and to a near-level look (−4°), so a landing ends on the pilot standing
// with the ground's far view behind, not on the ground, and a pass low over the pines or the water rides close behind the wing; its
// line of sight to the wing and its own clearance read the crowns too. The low pass's lens: under 60 m over the surface (full under
// 30 m) the chase's lens widens by lowFov (50° to 56°) as the airspeed runs from 1.25 to 1.75 of the craft's trim speed (the hang
// glider's 15 to 21 m/s), eased with τ 0.8 s; under Reduce Motion it stays at its own. The dive's speed lens (pose.vTop: the
// craft's top speed, over vTrim its trim): the rig's own lens at trim, widened by speedFov at the top, at any height, eased the same;
// under Reduce Motion it holds the rig's own.
// placeCamera runs before the player's step, so the pose is last frame's: it is carried forward by this frame's dt (v · dt and the
// turn's rate), which keeps a 30 fps screen free of judder and every frame rate on one path.
import { createLowPass } from './ease.js';
import { HORIZON, HORIZON_REDUCED } from './steadyCamera.js';

const DEG = Math.PI / 180;
export const GCAM = Object.freeze({
  views: Object.freeze(['chase', 'eye', 'tip', 'side']),
  chase: Object.freeze({
    back: 13.5, backMax: 24, refAspect: 16 / 9, up: 7.5, pitchDeg: -15, fov: 50,
    yawW: 6, yawMax: 40, yawMaxReduced: 20,
    roll: 0.15, rollMaxDeg: 5, pitch: 0.2, pitchReduced: 0.08, pitchMaxDeg: 4, tau: 2.5,
    heaveTau: 1.2, heaveKeep: 0.3, heaveCapM: 1.5, lagCapM: 3,
    lookUp: 20, lookDown: 14, waitS: 1.5, waitReducedS: 3,
    lowFov: 6, lowFovM: Object.freeze([60, 30]), lowFovV: Object.freeze([1.25, 1.75]), lowFovTau: 0.8, speedFov: 15,
  }),
  eye: Object.freeze({ at: Object.freeze([0, 0.12, -0.75]), pitchDeg: -12, fov: 60, near: 0.1, look: 60 }),
  ground: Object.freeze({ clearM: 3, waterM: 1.5, riseMs: 4, minBack: 8, los: 3 }),
  approach: Object.freeze({ fromM: 40, toM: 3, back: 11, up: 2.4, pitchDeg: -4, tau: 2.5 }),
  // the left wingtip's camera: just past the tip, under the sail's level, looking in at the pilot under it; a short lens's near plane
  tip: Object.freeze({ at: Object.freeze([-5.4, 0.8, 1.2]), look: Object.freeze([0, 0.1, -0.2]), fov: 50, near: 0.1, roll: 0.3, rollMaxDeg: 10 }),
  side: Object.freeze({ dist: 15, up: 2.5, look: Object.freeze([0, 0.7, 0]), azDeg: Object.freeze([55, 125]), periodS: 60, reducedAzDeg: 70, fov: 45 }),
  reachS: 4,
  // the wing as the rules read it: a slab under the sail (the keel's height ± half its depth, the span, the nose to the trailing edge)
  wing: Object.freeze({ slab: Object.freeze({ y: 1.3, halfY: 0.35, halfX: 4.95, z0: -1.3, z1: 1.8 }) }),
});
// the paraglider's rig: the pilot hangs 7.6 m under the canopy, and every view frames the two together (no pilot's eye: from the
// seat the canopy is overhead, out of any view). The chase sits farther back, a little lower, and looks nearly level, framing the
// pilot low and the canopy high in one shot; the tip camera rides on a pole out past the canopy's left tip, looking in under the arc
// at the pilot;
// the front camera flies ahead looking back at the pilot's face and the canopy over it
export const GCAM_PARA = Object.freeze({ ...GCAM,
  views: Object.freeze(['chase', 'tip', 'front', 'side']),
  chase: Object.freeze({ ...GCAM.chase, back: 24, backMax: 36, up: 5, pitchDeg: -6 }),
  approach: Object.freeze({ ...GCAM.approach, back: 16, up: 3, pitchDeg: 0 }),
  tip: Object.freeze({ ...GCAM.tip, at: Object.freeze([-6.2, 4.4, 3.4]), look: Object.freeze([0.3, 3.8, 0]), fov: 66 }),
  front: Object.freeze({ dist: 17, up: 1.5, look: Object.freeze([0, 3.6, 0]), azDeg: Object.freeze([28, 28]), periodS: 60, reducedAzDeg: 28, fov: 50 }),
  side: Object.freeze({ ...GCAM.side, dist: 22, up: 2, look: Object.freeze([0, 3.6, 0]) }),
  // the canopy as the rules read it: its arc at the chord's mid height (x out, y up: the centre, half span, 80 % and the tip; from
  // render/paraMesh.js), as thick as halfT each side, from the leading edge z0 to the trailing edge z1
  wing: Object.freeze({ arc: Object.freeze([[0, 7.6], [2.74, 7.15], [4.01, 6.09], [4.42, 5.05]].map(Object.freeze)), halfT: 0.45, z0: -0.8, z1: 1.8 }),
});
// the sailplane's rig: its 15 m wing needs the chase farther back and lower, nearly level, so the whole span and the T-tail frame with
// the lake beyond; the pilot's eye sits under the canopy at the seated pilot's eyes, pitched down over the panel, the stick and the sills.
// The seat's eye rides the airframe as it is drawn (the pose's pitch, its attitude, not the path's climb: in sink or a thermal the two
// part by several degrees, and an eye placed by the path dropped into the pilot's own chest), its bob not taken out (heaveCapM 0: the
// head is strapped to the seat, so the cockpit holds still in the frame while the world moves), and its look down over the panel is
// the airframe's, holding the horizon by at most holdDeg (more and a pull-up tips the look into the pilot's chest);
// the wingtip's camera sits on the left tip's top looking in along the wing at the cockpit (the classic glider shot)
export const GCAM_SAIL = Object.freeze({ ...GCAM,
  chase: Object.freeze({ ...GCAM.chase, back: 22, backMax: 32, up: 3.2, pitchDeg: -6 }),
  eye: Object.freeze({ ...GCAM.eye, at: Object.freeze([0, 0.16, -0.93]), pitchDeg: -6, fov: 60, near: 0.05, heaveCapM: 0, holdDeg: 2, shoulderDeg: 100, leadS: 0.8, leadDeg: 8 }),
  approach: Object.freeze({ ...GCAM.approach, back: 14, up: 2.0, pitchDeg: -3 }),
  tip: Object.freeze({ ...GCAM.tip, at: Object.freeze([-7.1, 0.95, 0.9]), look: Object.freeze([0, 0.15, -1.1]), fov: 50 }),
  side: Object.freeze({ ...GCAM.side, dist: 17.5, up: 4.6, fov: 40, bankBack: 12, minAspect: 1.28, look: Object.freeze([0, 0.1, 0.4]) }),
  // the wing as the rules read it: a slab round the 15 m wing (its dihedral lifts the tips 0.39 m), the root's chord to the tip's
  wing: Object.freeze({ slab: Object.freeze({ y: 0.2, halfY: 0.3, halfX: 7.5, z0: -0.7, z1: 0.9 }) }),
});
// the crafts' rigs, by the flight model's id (sim/glider/polars.js POLARS); a craft with no row flies the hang glider's
export const RIGS = Object.freeze({ hang: GCAM, para: GCAM_PARA, sailplane: GCAM_SAIL });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// a point of the craft's frame (x starboard, y up, z aft) in the world, by the pose's heading, climb and bank
function bodyPoint(l, q, out, o = 0) {
  const ch = Math.cos(q.heading), sh = Math.sin(q.heading), cb = Math.cos(q.bank), sb = Math.sin(q.bank), cg = Math.cos(q.gamma), sg = Math.sin(q.gamma);
  const x1 = l[0] * cb + l[1] * sb, y1 = -l[0] * sb + l[1] * cb;   // the bank (+ right wing down)
  const y2 = y1 * cg - l[2] * sg, z2 = y1 * sg + l[2] * cg;   // the climb (nose up)
  out[o] = q.x + x1 * ch - z2 * sh; out[o + 1] = q.y + y2; out[o + 2] = q.z + x1 * sh + z2 * ch;
  return out;
}
// a world point back into the craft's frame (bodyPoint's inverse)
function bodyOf(w, q, out) {
  const ch = Math.cos(q.heading), sh = Math.sin(q.heading), cb = Math.cos(q.bank), sb = Math.sin(q.bank), cg = Math.cos(q.gamma), sg = Math.sin(q.gamma);
  const dx = w[0] - q.x, dy = w[1] - q.y, dz = w[2] - q.z;
  const x1 = dx * ch + dz * sh, z2 = -dx * sh + dz * ch;
  const y1 = dy * cg + z2 * sg, z = -dy * sg + z2 * cg;
  out[0] = x1 * cb - y1 * sb; out[1] = x1 * sb + y1 * cb; out[2] = z;
  return out;
}
const segDist = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1); return Math.hypot(px - ax - vx * t, py - ay - vy * t); };
// metres from the row's wing to the world point pos (negative: inside it)
export function wingClear(K, pos, pose) {
  const W = K.wing; if (!W) return Infinity;
  const [x, y, z] = bodyOf(pos, pose, [0, 0, 0]);
  if (W.slab) {
    const S = W.slab, dx = Math.abs(x) - S.halfX, dy = Math.abs(y - S.y) - S.halfY, dz = Math.max(S.z0 - z, z - S.z1);
    const o = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
    return o > 0 ? o : Math.max(dx, dy, dz);
  }
  let d = Infinity; const ax = Math.abs(x);
  for (let i = 1; i < W.arc.length; i++) d = Math.min(d, segDist(ax, y, W.arc[i - 1][0], W.arc[i - 1][1], W.arc[i][0], W.arc[i][1]));
  const dz = Math.max(W.z0 - z, z - W.z1), ds = d - W.halfT;
  const o = Math.hypot(Math.max(ds, 0), Math.max(dz, 0));
  return o > 0 ? o : Math.max(ds, dz);
}

export function createGliderCam(K = GCAM) {
  const C = K.chase, E = K.eye, Gd = K.ground, Ap = K.approach;
  const rollLP = createLowPass({ tau: C.tau }), pitchLP = createLowPass({ tau: C.tau }), heave = createLowPass({ tau: C.heaveTau }), lowLP = createLowPass({ tau: Ap.tau }), fovLP = createLowPass({ tau: C.lowFovTau });
  const T = K.tip, O = { side: K.side, front: K.front };
  const tgt = [0, 0, 0];
  const S = { view: 'chase', fresh: true, env: null, t: 0, yaw: 0, goal: 0, yawV: 0, lookYaw: 0, lookPitch: 0, lookAge: 99, lift: 0, reach: 1, eyeRoll: createLowPass({ tau: HORIZON.tau }), eyePitch: createLowPass({ tau: HORIZON.tau }), eyeHeave: createLowPass({ tau: HORIZON.heaveTau }) };
  const out = { pos: [0, 0, 0], target: [0, 0, 0], up: [0, 1, 0], fov: C.fov, near: 0.5 };
  const p = { x: 0, y: 0, z: 0, heading: 0, bank: 0, gamma: 0, pitch: 0, airspeed: 0, vTrim: 0, vTop: 0 };   // the pose carried forward by this frame's dt
  const seat = { x: 0, y: 0, z: 0, heading: 0, bank: 0, gamma: 0 };   // the airframe as drawn: a seat's eye rides it (its attitude as gamma)
  const attOf = (q) => (Number.isFinite(q.pitch) ? q.pitch : q.gamma);

  function settle(pose) {
    S.yaw = pose.heading; S.goal = pose.heading; S.yawV = 0; S.lookYaw = 0; S.lookPitch = 0; S.lookAge = 99; S.lift = 0; S.reach = 1;
    rollLP.reset(pose.bank); pitchLP.reset(pose.gamma); heave.reset(pose.y); lowLP.reset(lowOf(pose, S.env)); fovLP.reset(lensOf(pose, S.env));
    S.glance = 0; S.response = 0; S.buffetTime = 0;
    S.eyeRoll.reset(pose.bank); S.eyePitch.reset(E.holdDeg != null ? attOf(pose) : pose.gamma); S.eyeHeave.reset(); S.fresh = false; S.t = 0;
  }
  // the camera's up, rolled by r (rad, + right) about its view direction (dx, dy, dz)
  function setUp(dx, dy, dz, r) {
    let rx = -dz, rz = dx; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l;   // the right: dir × world up
    const ux = -dy * rz, uy = rz * dx - rx * dz, uz = dy * rx;   // the camera's up before the roll: right × dir
    const c = Math.cos(r), s = Math.sin(r);
    out.up[0] = ux * c + rx * s; out.up[1] = uy * c; out.up[2] = uz * c + rz * s;
  }
  function aim(yaw, pitch) {
    const cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp;
    out.target[0] = out.pos[0] + dx * 10; out.target[1] = out.pos[1] + dy * 10; out.target[2] = out.pos[2] + dz * 10;
    return [dx, dy, dz];
  }

  // the surface the eye reads: the crowns over land where trees stand, else the ground (negative: the lake bed)
  const surfaceAt = (env, x, z) => { const g = env.groundAt(x, z); return g > 0 && env.crownsAt ? Math.max(g, env.crownsAt(x, z)) : g; };
  // the approach's share: 0 at 40 m or more over the surface (the lake at 0), 1 at 3 m (no ground known: 0)
  const lowOf = (q, env) => (env?.groundAt ? 1 - clamp((q.y - Math.max(0, surfaceAt(env, q.x, q.z)) - Ap.toM) / (Ap.fromM - Ap.toM), 0, 1) : 0);
  const lerp = (a, b, k) => a + (b - a) * k;
  // the low pass's lens: C.fov, widened by lowFov low over the surface and fast for the craft (none under Reduce Motion)
  const lensOf = (q, env) => {
    if (q.vTop > q.vTrim && C.speedFov) return env?.reduced ? C.fov : C.fov + C.speedFov * clamp((q.airspeed - q.vTrim) / (q.vTop - q.vTrim), 0, 1);
    if (!env?.groundAt || env.reduced || !(q.airspeed > 0) || !(q.vTrim > 0)) return C.fov;
    const h = q.y - Math.max(0, surfaceAt(env, q.x, q.z)), lo = clamp((C.lowFovM[0] - h) / (C.lowFovM[0] - C.lowFovM[1]), 0, 1);
    return C.fov + C.lowFov * lo * clamp((q.airspeed / q.vTrim - C.lowFovV[0]) / (C.lowFovV[1] - C.lowFovV[0]), 0, 1);
  };

  // the heading's yaw on the critically damped spring (chase, front, side), the page's look easing back after its wait; returns
  // the view's yaw
  function followYaw(dt, pose, reduced) {
    const yawMax = (reduced ? C.yawMaxReduced : C.yawMax) * DEG, wait = reduced ? C.waitReducedS : C.waitS;
    if (S.lookAge > wait && S.lookYaw !== 0) { const st = yawMax * dt; S.lookYaw = Math.abs(S.lookYaw) <= st ? 0 : S.lookYaw - Math.sign(S.lookYaw) * st; }
    // the yaw spring (critically damped at yawW), its step solved exactly for a goal turning at a steady rate over the frame (so 30,
    // 60 and 120 Hz follow one path), its rate held under the cap
    const w = C.yawW, r = dt > 0 ? wrap(pose.heading - S.goal) / dt : 0, ess = -2 * r / w, ex = Math.exp(-w * dt);
    const u0 = wrap(S.yaw - S.goal) - ess, du0 = S.yawV - r;
    const u = (u0 + (du0 + w * u0) * dt) * ex, du = (du0 - w * (du0 + w * u0) * dt) * ex;
    const next = pose.heading + u + ess, step = clamp(wrap(next - S.yaw), -yawMax * dt, yawMax * dt);
    S.yaw = wrap(S.yaw + step); S.yawV = clamp(du + r, -yawMax, yawMax); S.goal = pose.heading;
    return S.yaw + S.lookYaw;
  }

  // the eye lifted over the ground, the crowns or the water: eased up at riseMs, never inside them whatever the ease
  function clearGround(dt, env) {
    if (!env.groundAt) return;
    const need = Math.max(surfaceAt(env, out.pos[0], out.pos[2]) + Gd.clearM, Gd.waterM) - out.pos[1];
    const goal = Math.max(0, need), st = Gd.riseMs * dt;
    S.lift = goal > S.lift ? Math.min(goal, S.lift + st) : Math.max(goal, S.lift - st);
    if (need > S.lift) S.lift = need;
    out.pos[1] += S.lift;
  }

  function chase(dt, pose, env) {
    const reduced = !!env.reduced;
    const yaw = followYaw(dt, pose, reduced);
    const low = lowLP.step(lowOf(p, env), dt);
    const back = lerp(clamp(C.back * C.refAspect / (env.aspect || C.refAspect), C.back, C.backMax), Ap.back, low);
    const slow = heave.step(p.y, dt), fast = clamp(C.heaveKeep * (p.y - slow), -C.heaveCapM, C.heaveCapM);
    const eyeY = clamp(slow + fast, p.y - C.lagCapM, p.y + C.lagCapM) + lerp(C.up, Ap.up, low);
    let ex2 = p.x - back * Math.sin(yaw), ez2 = p.z + back * Math.cos(yaw), ey2 = eyeY;
    // the ground: a clear line to the wing (the eye pulled in along it, never under minBack), then lifted over the ground or water
    if (env.groundAt) {
      for (let i = 1; i <= Gd.los; i++) {
        const t = i / (Gd.los + 1), qx = ex2 + (p.x - ex2) * t, qy = ey2 + (p.y - ey2) * t, qz = ez2 + (p.z - ez2) * t;
        if (surfaceAt(env, qx, qz) + 1 > qy) {
          const d = Math.hypot(p.x - ex2, p.y - ey2, p.z - ez2), keep = Math.max(Gd.minBack / Math.max(d, 1e-6), t * 0.5);
          ex2 = p.x + (ex2 - p.x) * keep; ey2 = p.y + (ey2 - p.y) * keep; ez2 = p.z + (ez2 - p.z) * keep;
          break;
        }
      }
    }
    out.pos[0] = ex2; out.pos[1] = ey2; out.pos[2] = ez2;
    clearGround(dt, env);
    const roll = reduced ? 0 : clamp(rollLP.step(pose.bank, dt) * C.roll, -C.rollMaxDeg * DEG, C.rollMaxDeg * DEG);
    if (reduced) rollLP.step(pose.bank, dt);
    const share = reduced ? C.pitchReduced : C.pitch;
    const base = lerp(C.pitchDeg, Ap.pitchDeg, low);
    const pitch = clamp(base * DEG + clamp(pitchLP.step(pose.gamma, dt) * share, -C.pitchMaxDeg * DEG, C.pitchMaxDeg * DEG) + S.lookPitch,
      (base - C.lookDown) * DEG, (base + C.lookUp) * DEG);
    const [dx, dy, dz] = aim(yaw, pitch);
    setUp(dx, dy, dz, roll);
    out.fov = fovLP.step(lensOf(p, env), dt); out.near = 0.5;
  }

  function pilot(dt, pose, env) {
    const H = env.reduced ? HORIZON_REDUCED : HORIZON;
    // the eye rides the airframe: the head's place turned by the heading, the climb and the bank, its bob taken out up to ±heaveCapM
    // (the Helm view's rule: a gust's quick heave moves the wing, not the eye)
    const held = E.holdDeg != null;
    if (held) { seat.x = pose.x; seat.y = pose.y; seat.z = pose.z; seat.heading = pose.heading; seat.bank = pose.bank; seat.gamma = attOf(pose); }
    bodyPoint(E.at, held ? seat : pose, out.pos);
    const cap = Math.min(H.heaveCapM, E.heaveCapM ?? Infinity);   // a seat's head (E.heaveCapM) stays by its eyes, over the pilot's own body
    out.pos[1] -= clamp(out.pos[1] - S.eyeHeave.step(out.pos[1], dt), -cap, cap);
    if (S.lookAge > (env.reduced ? C.waitReducedS : C.waitS)) { const st = C.yawMax * DEG * dt; S.lookYaw = Math.abs(S.lookYaw) <= st ? 0 : S.lookYaw - Math.sign(S.lookYaw) * st; S.lookPitch *= Math.exp(-dt * 2); }
    const roll = env.reduced ? 0 : S.eyeRoll.step(pose.bank, dt) * H.roll;
    if (env.reduced) S.eyeRoll.step(pose.bank, dt);
    const pitch = held ? seat.gamma + E.pitchDeg * DEG - clamp((1 - H.pitch) * S.eyePitch.step(seat.gamma, dt), -E.holdDeg * DEG, E.holdDeg * DEG) + S.lookPitch
      : E.pitchDeg * DEG + S.eyePitch.step(pose.gamma, dt) * H.pitch + S.lookPitch;
    // The strapped eye stays in the seat. A change in vertical load
    // flexes the neck slightly. Airbrake flutter is angular only.
    let nod = 0;
    if (held && !env.reduced) {
      const force = clamp((pose.load - 1) * 0.65 + pose.gust * 0.21, -1, 1);
      S.response += (force - S.response) * (1 - Math.exp(-dt / 0.115));
      S.buffetTime += dt;
      const tremor = Math.sin(2 * Math.PI * 6.4 * S.buffetTime) * pose.spoiler;
      nod = DEG * (-0.32 * S.response + 0.043 * tremor);
    } else { S.response = 0; S.buffetTime = 0; }
    // Glance along the turn, filtering out small corrections in straight flight.
    // Keep the eye at the seat and give manual look the current angle on takeover.
    if (E.leadS && !env.reduced && S.lookAge > C.waitS && S.lookYaw === 0) {
      const rate = pose.turn;
      const lead = Math.min(E.leadDeg * DEG, Math.max(0, Math.abs(rate) - DEG) * E.leadS);
      S.glance += (Math.sign(rate) * lead - S.glance) * (1 - Math.exp(-dt / 0.32));
    } else S.glance = 0;
    // Preserve the forward camera and automatic turn lead through takeover.
    // Ease toward the wing frame only for a deliberate sideways glance.
    const pan = held && !env.reduced ? clamp((Math.abs(S.lookYaw) / DEG - 10) / 65, 0, 1) : 0;
    if (pan > 0) {
      // Yaw about the seated pilot's up axis. A horizon-relative pan
      // looks above the low wing in a bank and into the tub on the high side.
      const blend = pan * pan * (3 - 2 * pan);
      // Split the pan into world and seat rotations. Composing the two
      // keeps the axes orthogonal even when looking down in a steep bank.
      const yaw = S.lookYaw * blend, elevation = (pitch + nod - seat.gamma) * blend;
      const [fx, fy, fz] = aim(pose.heading + S.lookYaw - yaw, pitch + nod - elevation);
      setUp(fx, fy, fz, lerp(roll, pose.bank, blend));
      const [ux, uy, uz] = out.up;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const tx = cy * fx + sy * (fy * uz - fz * uy);
      const ty = cy * fy + sy * (fz * ux - fx * uz);
      const tz = cy * fz + sy * (fx * uy - fy * ux);
      const c = Math.cos(elevation), s = Math.sin(elevation);
      out.target[0] = out.pos[0] + 10 * (c * tx + s * ux);
      out.target[1] = out.pos[1] + 10 * (c * ty + s * uy);
      out.target[2] = out.pos[2] + 10 * (c * tz + s * uz);
      out.up[0] = c * ux - s * tx; out.up[1] = c * uy - s * ty; out.up[2] = c * uz - s * tz;
    } else {
      const [dx, dy, dz] = aim(pose.heading + S.lookYaw + S.glance, pitch + nod);
      setUp(dx, dy, dz, roll);
    }
    out.fov = E.fov; out.near = E.near;
  }

  // the wingtip's camera: fixed to the airframe (it rides the bank), looking at the pilot; the horizon near level (a share of the bank)
  function tip(dt, pose, env) {
    bodyPoint(T.at, p, out.pos); bodyPoint(T.look, p, tgt);
    clearGround(dt, env);
    const dx = tgt[0] - out.pos[0], dy = tgt[1] - out.pos[1], dz = tgt[2] - out.pos[2], l = Math.hypot(dx, dy, dz) || 1;
    out.target[0] = out.pos[0] + dx / l * 10; out.target[1] = out.pos[1] + dy / l * 10; out.target[2] = out.pos[2] + dz / l * 10;
    const r = S.eyeRoll.step(pose.bank, dt);
    setUp(dx / l, dy / l, dz / l, env.reduced ? 0 : clamp(r * T.roll, -T.rollMaxDeg * DEG, T.rollMaxDeg * DEG));
    out.fov = T.fov; out.near = T.near;
  }

  // front and side: a camera off the nose by the row's azimuth (a slow sweep for side), on the heading's yaw spring, level
  function orbit(dt, pose, env, R) {
    const yaw = followYaw(dt, pose, !!env.reduced) - S.lookYaw;
    S.t += dt;
    const az = (env.reduced ? R.reducedAzDeg : R.azDeg[0] + (R.azDeg[1] - R.azDeg[0]) * (1 - Math.cos(2 * Math.PI * S.t / R.periodS)) / 2) * DEG + S.lookYaw;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw), ca = Math.cos(az), sa = Math.sin(az);
    tgt[0] = p.x + R.look[0] * rx - R.look[2] * fx; tgt[1] = p.y + R.look[1]; tgt[2] = p.z + R.look[0] * rz - R.look[2] * fz;
    // A closer three-quarter view exposes the wing surface. Leave space for
    // the far tip when the viewport gets narrower than a landscape tablet.
    // Ease back as the near wing drops. Squared sine keeps small inputs
    // from pumping the camera, and reduced motion uses a fixed framing.
    const range = R.bankBack ? Math.max(
      R.dist + R.bankBack * (env.reduced ? 0.5 : Math.sin(pose.bank) ** 2),
      R.dist * R.minAspect / Math.max(0.5, env.aspect || 16 / 9),
    ) : R.dist;
    out.pos[0] = tgt[0] + range * (fx * ca + rx * sa); out.pos[1] = tgt[1] + R.up; out.pos[2] = tgt[2] + range * (fz * ca + rz * sa);
    // a hill between: in along the line to the craft at once, to the last clear eighth (never under minBack), out again over reachS
    let need = 1;
    if (env.groundAt) for (let i = 1; i <= 8; i++) {
      const t = i / 8, y = tgt[1] + (out.pos[1] - tgt[1]) * t;
      if (surfaceAt(env, tgt[0] + (out.pos[0] - tgt[0]) * t, tgt[2] + (out.pos[2] - tgt[2]) * t) + 1 > y) { need = Math.max(Gd.minBack / range, (i - 1) / 8); break; }
    }
    S.reach = need < S.reach ? need : Math.min(need, S.reach + dt / K.reachS);
    for (let i = 0; i < 3; i++) out.pos[i] = tgt[i] + (out.pos[i] - tgt[i]) * S.reach;
    clearGround(dt, env);
    const dx = tgt[0] - out.pos[0], dy = tgt[1] - out.pos[1], dz = tgt[2] - out.pos[2], l = Math.hypot(dx, dy, dz) || 1;
    out.target[0] = tgt[0]; out.target[1] = tgt[1]; out.target[2] = tgt[2];
    setUp(dx / l, dy / l, dz / l, 0);
    out.fov = R.fov; out.near = 0.5;
  }

  return {
    state: S,
    get mode() { return S.view; },
    get views() { return K.views; },
    view(m) { if (K.views.includes(m) && m !== S.view) { S.view = m; S.fresh = true; } return S.view; },
    reset() { S.fresh = true; },
    step(dt, pose, look, env = {}) {
      const d = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
      if (![pose?.x, pose?.y, pose?.z, pose?.heading, pose?.bank, pose?.gamma].every(Number.isFinite)) return out;
      S.env = env;
      if (S.fresh) settle(pose);
      p.x = pose.x + (pose.vx ?? 0) * d; p.y = pose.y + (pose.vy ?? 0) * d; p.z = pose.z + (pose.vz ?? 0) * d;
      p.gust = pose.gust ?? 0; p.load = pose.load ?? 1; p.spoiler = clamp(pose.spoiler ?? 0, 0, 1);
      p.turn = Number.isFinite(pose.turn) ? pose.turn : 0;
      p.heading = pose.heading + p.turn * d; p.bank = pose.bank; p.gamma = pose.gamma; p.pitch = pose.pitch; p.airspeed = pose.airspeed; p.vTrim = pose.vTrim; p.vTop = pose.vTop ?? 0;
      if (look && (look[0] || look[1])) {
        const lim = S.view === 'eye' ? [-E.look * DEG, E.look * DEG] : [-C.lookDown * DEG, C.lookUp * DEG];
        const yaw = S.lookYaw + (env.reduced ? 0 : S.glance) - look[0];
        const limit = S.view === 'eye' && E.shoulderDeg ? E.shoulderDeg * DEG : 0;
        S.lookYaw = limit ? clamp(yaw, -limit, limit) : wrap(yaw);
        S.lookPitch = clamp(S.lookPitch - look[1], lim[0], lim[1]); S.lookAge = 0;
      } else S.lookAge += d;
      if (S.view === 'eye') pilot(d, p, env);
      else if (S.view === 'tip') tip(d, p, env);
      else if (O[S.view]) orbit(d, p, env, O[S.view]);
      else chase(d, p, env);
      return out;
    },
  };
}
