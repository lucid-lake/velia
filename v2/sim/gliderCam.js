// The glider's camera rig: a level-horizon chase behind the wing and the pilot's eye under it. Pure (no DOM, no clock, no
// randomness); one rig a glider player, its state kept between frames, nothing allocated per frame.
//   const cam = createGliderCam(K = GCAM);   cam.view('chase' | 'eye');   (GCAM_PARA: the paraglider's, GCAM_SAIL: the sailplane's)   cam.reset()   (the next step starts settled: no spring motion)
//   cam.step(dt, pose, look, env) → { pos, target, up, fov, near }   the camera record placeCamera reads (the same object each frame)
// pose: { x, y, z, vx, vy, vz, heading, turn, bank, gamma } (world metres, the ground velocity m/s; heading rad clockwise from north,
// turn its rate rad/s, bank rad + right wing down, gamma the climb angle rad); look: [dx, dy] rad this frame (the page's drag) or null; env: { groundAt(x, z)
// → m above the lake (negative: the lake bed), aspect, reduced }.
// The comfort rules, as numbers: the chase view takes 15 % of the low-passed bank (at most 5°) and 20 % of the climb angle (at most
// 4°); its yaw follows the heading on a critically damped spring, never faster than 40°/s (20°/s under Reduce Motion, which also
// takes no roll); the lens is fixed per view; the wing's fast vertical motion reaches the eye at 30 % at most (±1.5 m), so
// turbulence moves the wing, never the camera. The eye stays 3 m over land and 1.5 m over water with a clear line to the wing.
// The approach: from 40 m over the ground down to the landing the chase eases (τ 2.5 s) in to 11 m behind, down to 2.4 m over the
// wing and to a near-level look (−4°), so a landing ends on the pilot standing with the ground's far view behind, not on the ground.
// placeCamera runs before the player's step, so the pose is last frame's: it is carried forward by this frame's dt (v · dt and the
// turn's rate), which keeps a 30 fps screen free of judder and every frame rate on one path.
import { createLowPass } from './ease.js';
import { HORIZON, HORIZON_REDUCED } from './steadyCamera.js';

const DEG = Math.PI / 180;
export const GCAM = Object.freeze({
  views: Object.freeze(['chase', 'eye']),
  chase: Object.freeze({
    back: 13.5, backMax: 24, refAspect: 16 / 9, up: 7.5, pitchDeg: -15, fov: 50,
    yawW: 6, yawMax: 40, yawMaxReduced: 20,
    roll: 0.15, rollMaxDeg: 5, pitch: 0.2, pitchReduced: 0.08, pitchMaxDeg: 4, tau: 2.5,
    heaveTau: 1.2, heaveKeep: 0.3, heaveCapM: 1.5, lagCapM: 3,
    lookUp: 20, lookDown: 14, waitS: 1.5, waitReducedS: 3,
  }),
  eye: Object.freeze({ at: Object.freeze([0, 0.12, -0.75]), pitchDeg: -12, fov: 60, near: 0.1, look: 60 }),
  ground: Object.freeze({ clearM: 3, waterM: 1.5, riseMs: 4, minBack: 8, los: 3 }),
  approach: Object.freeze({ fromM: 40, toM: 3, back: 11, up: 2.4, pitchDeg: -4, tau: 2.5 }),
});
// the paraglider's rig: the pilot hangs 7.6 m under the canopy, so the chase sits farther back, a little lower, and looks nearly level,
// framing the pilot low and the canopy high in one shot; the pilot's eye sits in the seated harness, the canopy above it out of view
export const GCAM_PARA = Object.freeze({ ...GCAM,
  chase: Object.freeze({ ...GCAM.chase, back: 24, backMax: 36, up: 5, pitchDeg: -6 }),
  eye: Object.freeze({ ...GCAM.eye, at: Object.freeze([0, 0.74, -0.14]) }),
  approach: Object.freeze({ ...GCAM.approach, back: 16, up: 3, pitchDeg: 0 }),
});
// the sailplane's rig: its 15 m wing needs the chase farther back and lower, nearly level, so the whole span and the T-tail frame with
// the lake beyond; the pilot's eye sits under the canopy at the seated pilot's eyes, the coaming and the glass's frame low in the view
export const GCAM_SAIL = Object.freeze({ ...GCAM,
  chase: Object.freeze({ ...GCAM.chase, back: 22, backMax: 32, up: 3.2, pitchDeg: -6 }),
  eye: Object.freeze({ ...GCAM.eye, at: Object.freeze([0, 0.22, -1.00]), pitchDeg: -2, near: 0.05 }),
  approach: Object.freeze({ ...GCAM.approach, back: 14, up: 2.0, pitchDeg: -3 }),
});
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createGliderCam(K = GCAM) {
  const C = K.chase, E = K.eye, Gd = K.ground, Ap = K.approach;
  const rollLP = createLowPass({ tau: C.tau }), pitchLP = createLowPass({ tau: C.tau }), heave = createLowPass({ tau: C.heaveTau }), lowLP = createLowPass({ tau: Ap.tau });
  const S = { view: 'chase', fresh: true, env: null, yaw: 0, goal: 0, yawV: 0, lookYaw: 0, lookPitch: 0, lookAge: 99, lift: 0, eyeRoll: createLowPass({ tau: HORIZON.tau }), eyePitch: createLowPass({ tau: HORIZON.tau }) };
  const out = { pos: [0, 0, 0], target: [0, 0, 0], up: [0, 1, 0], fov: C.fov, near: 0.5 };
  const p = { x: 0, y: 0, z: 0, heading: 0, bank: 0, gamma: 0 };   // the pose carried forward by this frame's dt

  function settle(pose) {
    S.yaw = pose.heading; S.goal = pose.heading; S.yawV = 0; S.lookYaw = 0; S.lookPitch = 0; S.lookAge = 99; S.lift = 0;
    rollLP.reset(pose.bank); pitchLP.reset(pose.gamma); heave.reset(pose.y); lowLP.reset(lowOf(pose, S.env));
    S.eyeRoll.reset(pose.bank); S.eyePitch.reset(pose.gamma); S.fresh = false;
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

  // the approach's share: 0 at 40 m or more over the ground, 1 at 3 m (no ground known: 0)
  const lowOf = (q, env) => (env?.groundAt ? 1 - clamp((q.y - Math.max(0, env.groundAt(q.x, q.z)) - Ap.toM) / (Ap.fromM - Ap.toM), 0, 1) : 0);
  const lerp = (a, b, k) => a + (b - a) * k;

  function chase(dt, pose, env) {
    const reduced = !!env.reduced, yawMax = (reduced ? C.yawMaxReduced : C.yawMax) * DEG, wait = reduced ? C.waitReducedS : C.waitS;
    if (S.lookAge > wait && S.lookYaw !== 0) { const st = yawMax * dt; S.lookYaw = Math.abs(S.lookYaw) <= st ? 0 : S.lookYaw - Math.sign(S.lookYaw) * st; }
    // the yaw spring (critically damped at yawW), its step solved exactly for a goal turning at a steady rate over the frame (so 30,
    // 60 and 120 Hz follow one path), its rate held under the cap
    const w = C.yawW, r = dt > 0 ? wrap(pose.heading - S.goal) / dt : 0, ess = -2 * r / w, ex = Math.exp(-w * dt);
    const u0 = wrap(S.yaw - S.goal) - ess, du0 = S.yawV - r;
    const u = (u0 + (du0 + w * u0) * dt) * ex, du = (du0 - w * (du0 + w * u0) * dt) * ex;
    const next = pose.heading + u + ess, step = clamp(wrap(next - S.yaw), -yawMax * dt, yawMax * dt);
    S.yaw = wrap(S.yaw + step); S.yawV = clamp(du + r, -yawMax, yawMax); S.goal = pose.heading;
    const yaw = S.yaw + S.lookYaw;
    const low = lowLP.step(lowOf(p, env), dt);
    const back = lerp(clamp(C.back * C.refAspect / (env.aspect || C.refAspect), C.back, C.backMax), Ap.back, low);
    const slow = heave.step(p.y, dt), fast = clamp(C.heaveKeep * (p.y - slow), -C.heaveCapM, C.heaveCapM);
    const eyeY = clamp(slow + fast, p.y - C.lagCapM, p.y + C.lagCapM) + lerp(C.up, Ap.up, low);
    let ex2 = p.x - back * Math.sin(yaw), ez2 = p.z + back * Math.cos(yaw), ey2 = eyeY;
    // the ground: a clear line to the wing (the eye pulled in along it, never under minBack), then lifted over the ground or water
    const ga = env.groundAt;
    if (ga) {
      for (let i = 1; i <= Gd.los; i++) {
        const t = i / (Gd.los + 1), qx = ex2 + (p.x - ex2) * t, qy = ey2 + (p.y - ey2) * t, qz = ez2 + (p.z - ez2) * t;
        if (ga(qx, qz) + 1 > qy) {
          const d = Math.hypot(p.x - ex2, p.y - ey2, p.z - ez2), keep = Math.max(Gd.minBack / Math.max(d, 1e-6), t * 0.5);
          ex2 = p.x + (ex2 - p.x) * keep; ey2 = p.y + (ey2 - p.y) * keep; ez2 = p.z + (ez2 - p.z) * keep;
          break;
        }
      }
      const need = Math.max(ga(ex2, ez2) + Gd.clearM, Gd.waterM) - ey2;
      const goal = Math.max(0, need), st = Gd.riseMs * dt;
      S.lift = goal > S.lift ? Math.min(goal, S.lift + st) : Math.max(goal, S.lift - st);
      if (need > S.lift) S.lift = need;   // never inside the ground, whatever the ease
      ey2 += S.lift;
    }
    out.pos[0] = ex2; out.pos[1] = ey2; out.pos[2] = ez2;
    const roll = reduced ? 0 : clamp(rollLP.step(pose.bank, dt) * C.roll, -C.rollMaxDeg * DEG, C.rollMaxDeg * DEG);
    if (reduced) rollLP.step(pose.bank, dt);
    const share = reduced ? C.pitchReduced : C.pitch;
    const base = lerp(C.pitchDeg, Ap.pitchDeg, low);
    const pitch = clamp(base * DEG + clamp(pitchLP.step(pose.gamma, dt) * share, -C.pitchMaxDeg * DEG, C.pitchMaxDeg * DEG) + S.lookPitch,
      (base - C.lookDown) * DEG, (base + C.lookUp) * DEG);
    const [dx, dy, dz] = aim(yaw, pitch);
    setUp(dx, dy, dz, roll);
    out.fov = C.fov; out.near = 0.5;
  }

  function pilot(dt, pose, env) {
    const H = env.reduced ? HORIZON_REDUCED : HORIZON;
    // the eye rides the airframe: the head's place turned by the heading, the climb and the bank
    const [ax, ay, az] = E.at, ch = Math.cos(pose.heading), sh = Math.sin(pose.heading), cb = Math.cos(pose.bank), sb = Math.sin(pose.bank), cg = Math.cos(pose.gamma), sg = Math.sin(pose.gamma);
    const x1 = ax * cb + ay * sb, y1 = -ax * sb + ay * cb;   // the bank (+ right wing down)
    const y2 = y1 * cg - az * sg, z2 = y1 * sg + az * cg;   // the climb (nose up)
    out.pos[0] = p.x + x1 * ch - z2 * sh; out.pos[1] = p.y + y2; out.pos[2] = p.z + x1 * sh + z2 * ch;
    if (S.lookAge > (env.reduced ? C.waitReducedS : C.waitS)) { const st = C.yawMax * DEG * dt; S.lookYaw = Math.abs(S.lookYaw) <= st ? 0 : S.lookYaw - Math.sign(S.lookYaw) * st; S.lookPitch *= Math.exp(-dt * 2); }
    const roll = env.reduced ? 0 : S.eyeRoll.step(pose.bank, dt) * H.roll;
    if (env.reduced) S.eyeRoll.step(pose.bank, dt);
    const pitch = E.pitchDeg * DEG + S.eyePitch.step(pose.gamma, dt) * H.pitch + S.lookPitch;
    const [dx, dy, dz] = aim(pose.heading + S.lookYaw, pitch);
    setUp(dx, dy, dz, roll);
    out.fov = E.fov; out.near = E.near;
  }

  return {
    state: S,
    get mode() { return S.view; },
    view(m) { if (K.views.includes(m) && m !== S.view) { S.view = m; S.fresh = true; } return S.view; },
    reset() { S.fresh = true; },
    step(dt, pose, look, env = {}) {
      const d = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
      if (![pose?.x, pose?.y, pose?.z, pose?.heading, pose?.bank, pose?.gamma].every(Number.isFinite)) return out;
      S.env = env;
      if (S.fresh) settle(pose);
      p.x = pose.x + (pose.vx ?? 0) * d; p.y = pose.y + (pose.vy ?? 0) * d; p.z = pose.z + (pose.vz ?? 0) * d;
      p.heading = pose.heading + (pose.turn ?? 0) * d; p.bank = pose.bank; p.gamma = pose.gamma;
      if (look && (look[0] || look[1])) {
        const lim = S.view === 'eye' ? [-E.look * DEG, E.look * DEG] : [-C.lookDown * DEG, C.lookUp * DEG];
        S.lookYaw = wrap(S.lookYaw - look[0]); S.lookPitch = clamp(S.lookPitch - look[1], lim[0], lim[1]); S.lookAge = 0;
      } else S.lookAge += d;
      if (S.view === 'eye') pilot(d, p, env); else chase(d, p, env);
      return out;
    },
  };
}
