// The glider's camera rig: each craft's views, cycled by C in the order of its row's `views` (RIGS: the hang glider's GCAM, the
// paraglider's GCAM_PARA, the sailplane's GCAM_SAIL; a new craft adds a row). The views, as flying films frame a flight:
//   chase   behind the wing, level horizon (below)                     eye     the pilot's eye (the hang glider's pod, the sailplane's seat)
//   tip     a camera fixed out on the wingtip looking in at the pilot, the sail between (a mount: it rides the bank; the horizon kept
//           near level, only `roll` of the bank shown, at most rollMaxDeg)
//   front   a camera flying ahead and to the side, looking back at the pilot under the canopy (the paraglider's: both in one frame)
//   side    a slow three-quarter orbit: from azDeg[0] to azDeg[1] off the nose and back over periodS (at most about 4°/s), held at
//           reducedAzDeg under Reduce Motion; front and side follow the heading on the chase's yaw spring and take no roll
//           front and side pull in toward the craft (eased back out over reachS) when the ground would come between
//   ground  (the row's `spot`) a spectator within 560 m of the craft (ringM: nearer cover renders with its forest, farther looks
//           flat through the haze), near its track: a hillside near its height first (each degree of look up past goodElevDeg costs
//           the spot as much as a doubled distance), on a beach, over the treetops elsewhere (treeTopM: the forest's tallest pines;
//           the line of sight clears them) or on a boat, with the sun behind it (a spot looking toward the sun costs up to sunCost:
//           the craft would be a dark mark, the land behind it flat in the glare); with land behind the craft in the frame's lower
//           third within backM of the spot, a long lens keeps the craft a steady size against it; else the horizon stays at least
//           skyH of the frame's height over its foot, so a craft high over the spot sits high in the frame (no higher than topK) with
//           the land or the lake under it, the lens widening (to fovWide) as it must, but never so wide that the craft's span (seen
//           broadside) is under minPx of a refH-pixel screen, and only while the frame's foot meets the cover or the lake within backM;
//           past that the long lens frames the craft in the middle against the sky, a spot the search takes only when none shows land
//           or water near enough with it (skyCost); a spot that would look up more than maxElevDeg as the craft passes it on its track
//           is never taken while another sees the craft, and one looking up more than maxElevDeg is due for a new one:
//           for a craft too high over every near spot, a spot out on skyRingM frames it on the long lens (against the sky, or a hill
//           behind it within backM), keeping the craft's size; the lens eases but never wider than the craft's size allows; when the craft is far off (over farM, or farK × the spot's
//           first distance, but never so far that the longest lens shows its span under minPx) or the ground has hidden it for hideS,
//           `due` is set and the player cuts to a new spot under the veil (cam.reset())
// Every view outside the wing keeps 3 m over land and 1.5 m over water (ground; the spectator stands at eyeM on a beach), never inside
// the wing (the row's `wing`: wingClear).
// Pure (no DOM, no clock, no randomness); one rig a craft, its state kept between frames, nothing allocated per frame.
//   const cam = createGliderCam(K = GCAM);   cam.view(id) (one of cam.views)   cam.views   cam.due   cam.reset()   (the next step starts settled: no spring motion)
//   cam.step(dt, pose, look, env) → { pos, target, up, fov, near }   the camera record placeCamera reads (the same object each frame)
//   wingClear(K, pos, pose) → m from the wing's skin to pos (negative inside), in the row's simple wing (a slab, or the canopy's arc)
// pose: { x, y, z, vx, vy, vz, heading, turn, bank, gamma } (world metres, the ground velocity m/s; heading rad clockwise from north,
// turn its rate rad/s, bank rad + right wing down, gamma the climb angle rad); look: [dx, dy] rad this frame (the page's drag) or null; env: { groundAt(x, z)
// → m above the lake (negative: the lake bed), kindAt(x, z) → the ground's kind (sim/glider/cover.js: 'trees', 'town', 'meadow' …), sun
// (sim/sun.js sunAt: { x east, y up, z south }; the spectator keeps it behind), aspect, reduced }.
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
  views: Object.freeze(['chase', 'eye', 'tip', 'side', 'ground']),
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
  // the left wingtip's camera: just past the tip, under the sail's level, looking in at the pilot under it; a short lens's near plane
  tip: Object.freeze({ at: Object.freeze([-5.4, 0.8, 1.2]), look: Object.freeze([0, 0.1, -0.2]), fov: 50, near: 0.1, roll: 0.3, rollMaxDeg: 10 }),
  side: Object.freeze({ dist: 15, up: 2.5, look: Object.freeze([0, 0.7, 0]), azDeg: Object.freeze([55, 125]), periodS: 60, reducedAzDeg: 70, fov: 45 }),
  spot: Object.freeze({ ringM: Object.freeze([140, 200, 280, 400, 560]), arcDeg: 100, stepDeg: 20, elevDeg: 2, elevPerDeg: 3, goodElevDeg: 15, passM: 60, passCost: 4, bestM: 220, wetCost: 0.6, open: Object.freeze(['sand']), treeTopM: 60,
    eyeM: 1.7, look: Object.freeze([0, 0.7, 0]), frameM: 40, fovMin: 3, fovMax: 45, fovWide: 56, skyH: 0.12, skyAir: 0.04, topK: 0.82, backM: 1500, backStepM: 100, pitchTau: 1, fovTau: 2, aimTau: 0.35, farM: 700, farK: 1.8, hideS: 1.5, liftMaxM: 80,
    span: 9.9, minPx: 64, refH: 720, skyCost: 6, skyHystDeg: 1, sunCost: 4, sightDipM: 5, maxElevDeg: 40, skyRingM: Object.freeze([800, 1100, 1400]) }),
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
  views: Object.freeze(['chase', 'tip', 'front', 'side', 'ground']),
  chase: Object.freeze({ ...GCAM.chase, back: 24, backMax: 36, up: 5, pitchDeg: -6 }),
  approach: Object.freeze({ ...GCAM.approach, back: 16, up: 3, pitchDeg: 0 }),
  tip: Object.freeze({ ...GCAM.tip, at: Object.freeze([-6.2, 4.4, 3.4]), look: Object.freeze([0.3, 3.8, 0]), fov: 66 }),
  front: Object.freeze({ dist: 17, up: 1.5, look: Object.freeze([0, 3.6, 0]), azDeg: Object.freeze([28, 28]), periodS: 60, reducedAzDeg: 28, fov: 50 }),
  side: Object.freeze({ ...GCAM.side, dist: 22, up: 2, look: Object.freeze([0, 3.6, 0]) }),
  spot: Object.freeze({ ...GCAM.spot, look: Object.freeze([0, 3.6, 0]), frameM: 45, span: 8.8 }),
  // the canopy as the rules read it: its arc at the chord's mid height (x out, y up: the centre, half span, 80 % and the tip; from
  // render/paraMesh.js), as thick as halfT each side, from the leading edge z0 to the trailing edge z1
  wing: Object.freeze({ arc: Object.freeze([[0, 7.6], [2.74, 7.15], [4.01, 6.09], [4.42, 5.05]].map(Object.freeze)), halfT: 0.45, z0: -0.8, z1: 1.8 }),
});
// the sailplane's rig: its 15 m wing needs the chase farther back and lower, nearly level, so the whole span and the T-tail frame with
// the lake beyond; the pilot's eye sits under the canopy at the seated pilot's eyes, the coaming and the glass's frame low in the view;
// the wingtip's camera sits on the left tip's top looking in along the wing at the cockpit (the classic glider shot)
export const GCAM_SAIL = Object.freeze({ ...GCAM,
  chase: Object.freeze({ ...GCAM.chase, back: 22, backMax: 32, up: 3.2, pitchDeg: -6 }),
  eye: Object.freeze({ ...GCAM.eye, at: Object.freeze([0, 0.22, -1.00]), pitchDeg: -2, near: 0.05 }),
  approach: Object.freeze({ ...GCAM.approach, back: 14, up: 2.0, pitchDeg: -3 }),
  tip: Object.freeze({ ...GCAM.tip, at: Object.freeze([-7.1, 0.95, 0.9]), look: Object.freeze([0, 0.15, -1.1]), fov: 50 }),
  side: Object.freeze({ ...GCAM.side, dist: 24, up: 2, look: Object.freeze([0, 0.1, 0.4]) }),
  spot: Object.freeze({ ...GCAM.spot, look: Object.freeze([0, 0.1, 0]), frameM: 55, span: 15 }),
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
  const rollLP = createLowPass({ tau: C.tau }), pitchLP = createLowPass({ tau: C.tau }), heave = createLowPass({ tau: C.heaveTau }), lowLP = createLowPass({ tau: Ap.tau });
  const T = K.tip, O = { side: K.side, front: K.front }, Gv = K.spot;
  const lvl = { x: 0, y: 0, z: 0, heading: 0, bank: 0, gamma: 0 }, level = (q) => { lvl.x = q.x; lvl.y = q.y; lvl.z = q.z; lvl.heading = q.heading; return lvl; };   // the pose wings level
  const fovLP = createLowPass({ tau: Gv.fovTau }), gPitchLP = createLowPass({ tau: Gv.pitchTau }), aimLP = [0, 1, 2].map(() => createLowPass({ tau: Gv.aimTau }));
  const spot = [0, 0, 0], tgt = [0, 0, 0];
  const S = { view: 'chase', back: false, sky: false, lone: false, e: 0, fov: 0, off: null, fresh: true, env: null, t: 0, due: false, hidden: 0, spotM: 0, yaw: 0, goal: 0, yawV: 0, lookYaw: 0, lookPitch: 0, lookAge: 99, lift: 0, reach: 1, eyeRoll: createLowPass({ tau: HORIZON.tau }), eyePitch: createLowPass({ tau: HORIZON.tau }) };
  const out = { pos: [0, 0, 0], target: [0, 0, 0], up: [0, 1, 0], fov: C.fov, near: 0.5 };
  const p = { x: 0, y: 0, z: 0, heading: 0, bank: 0, gamma: 0 };   // the pose carried forward by this frame's dt

  function settle(pose) {
    S.yaw = pose.heading; S.goal = pose.heading; S.yawV = 0; S.lookYaw = 0; S.lookPitch = 0; S.lookAge = 99; S.lift = 0; S.reach = 1;
    rollLP.reset(pose.bank); pitchLP.reset(pose.gamma); heave.reset(pose.y); lowLP.reset(lowOf(pose, S.env));
    S.eyeRoll.reset(pose.bank); S.eyePitch.reset(pose.gamma); S.fresh = false; S.t = 0;
    if (S.view === 'ground') placeSpot(pose, S.env);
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

  // the eye lifted over the ground or the water: eased up at riseMs, never inside the ground whatever the ease
  function clearGround(dt, ga) {
    if (!ga) return;
    const need = Math.max(ga(out.pos[0], out.pos[2]) + Gd.clearM, Gd.waterM) - out.pos[1];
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
    }
    out.pos[0] = ex2; out.pos[1] = ey2; out.pos[2] = ez2;
    clearGround(dt, ga);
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
    bodyPoint(E.at, pose, out.pos);
    if (S.lookAge > (env.reduced ? C.waitReducedS : C.waitS)) { const st = C.yawMax * DEG * dt; S.lookYaw = Math.abs(S.lookYaw) <= st ? 0 : S.lookYaw - Math.sign(S.lookYaw) * st; S.lookPitch *= Math.exp(-dt * 2); }
    const roll = env.reduced ? 0 : S.eyeRoll.step(pose.bank, dt) * H.roll;
    if (env.reduced) S.eyeRoll.step(pose.bank, dt);
    const pitch = E.pitchDeg * DEG + S.eyePitch.step(pose.gamma, dt) * H.pitch + S.lookPitch;
    const [dx, dy, dz] = aim(pose.heading + S.lookYaw, pitch);
    setUp(dx, dy, dz, roll);
    out.fov = E.fov; out.near = E.near;
  }

  // the wingtip's camera: fixed to the airframe (it rides the bank), looking at the pilot; the horizon near level (a share of the bank)
  function tip(dt, pose, env) {
    bodyPoint(T.at, p, out.pos); bodyPoint(T.look, p, tgt);
    clearGround(dt, env.groundAt);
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
    out.pos[0] = tgt[0] + R.dist * (fx * ca + rx * sa); out.pos[1] = tgt[1] + R.up; out.pos[2] = tgt[2] + R.dist * (fz * ca + rz * sa);
    // a hill between: in along the line to the craft at once, to the last clear eighth (never under minBack), out again over reachS
    const ga = env.groundAt;
    let need = 1;
    if (ga) for (let i = 1; i <= 8; i++) {
      const t = i / 8, y = tgt[1] + (out.pos[1] - tgt[1]) * t;
      if (ga(tgt[0] + (out.pos[0] - tgt[0]) * t, tgt[2] + (out.pos[2] - tgt[2]) * t) + 1 > y) { need = Math.max(Gd.minBack / R.dist, (i - 1) / 8); break; }
    }
    S.reach = need < S.reach ? need : Math.min(need, S.reach + dt / K.reachS);
    for (let i = 0; i < 3; i++) out.pos[i] = tgt[i] + (out.pos[i] - tgt[i]) * S.reach;
    clearGround(dt, ga);
    const dx = tgt[0] - out.pos[0], dy = tgt[1] - out.pos[1], dz = tgt[2] - out.pos[2], l = Math.hypot(dx, dy, dz) || 1;
    out.target[0] = tgt[0]; out.target[1] = tgt[1]; out.target[2] = tgt[2];
    setUp(dx / l, dy / l, dz / l, 0);
    out.fov = R.fov; out.near = 0.5;
  }

  // the cover's top at x, z for a line of sight: the lake's face, the open sand, the forest a little under its tallest pines elsewhere
  // (the spectator stands treeTopM over the ground: the trees round it just under the lens)
  const sightTop = (ga, x, z) => { const g = ga(x, z); return g + Gv.eyeM < Gd.waterM ? g : g + (Gv.open.includes(S.env?.kindAt?.(x, z)) ? 0 : Gv.treeTopM - Gv.sightDipM); };
  // the line of sight from a to b clear of the cover by 1 m (32 samples)
  function sees(ga, a, b) {
    if (!ga) return true;
    for (let i = 1; i < 32; i++) {
      const t = i / 32, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      if (sightTop(ga, x, z) + 1 > y) return false;
    }
    return true;
  }
  // the spectator's spot: a ring of places around the craft (forward of its track first), each seeing it: on a beach at eye height
  // (env.kindAt 'sand'), over the treetops elsewhere on land (a lookout: at eye height the forest would hide the sky), on a boat on the
  // lake; the best looks at the craft from about elevDeg, past goodElevDeg only if it must, at about bestM, land before water, beside the
// track (a spot the craft would pass within passM of costs passCost: it would fly straight at the lens); none seeing it: the nearest
// ahead, lifted until it does
  function placeSpot(q, env) {
    const ga = env?.groundAt, wet = (x, z) => !ga || ga(x, z) + Gv.eyeM < Gd.waterM;
    const gy = (x, z) => (wet(x, z) ? Gd.waterM : ga(x, z) + (Gv.open.includes(env?.kindAt?.(x, z)) ? Gv.eyeM : Gv.treeTopM));
    bodyPoint(Gv.look, level(q), tgt);
    const v = Math.hypot(q.vx ?? 0, q.vz ?? 0), tr = v > 1 ? Math.atan2(q.vx, -q.vz) : q.heading;
    const sun = env?.sun, sunH = sun && sun.y > 0 ? Math.hypot(sun.x, sun.z) : 0;
    let best = Infinity;
    // the near rings first; the sky's far ring only when no near spot sees the craft within maxElevDeg
    for (const skyOnly of [false, true]) for (const r of skyOnly ? Gv.skyRingM : Gv.ringM) for (let a = -Gv.arcDeg; a <= Gv.arcDeg; a += Gv.stepDeg) {
      if (skyOnly && best < Infinity) break;
      const h = tr + a * DEG, x = q.x + Math.sin(h) * r, z = q.z - Math.cos(h) * r, y = gy(x, z);
      const c = [x, y, z];
      const elev = Math.atan2(tgt[1] - y, r) / DEG, d = Math.hypot(r, tgt[1] - y), f0 = fitOf(d);
      // the look up as the craft passes on its track (nearest abeam for a spot ahead), within maxElevDeg
      const pass = Math.abs(a) < 90 ? r * Math.abs(Math.sin(a * DEG)) : r;
      if (Math.atan2(tgt[1] - y, pass) / DEG > Gv.maxElevDeg || !sees(ga, c, tgt)) continue;
      const yaw = Math.atan2(tgt[0] - x, -(tgt[2] - z)), back = !skyOnly && landBehind(ga, c, yaw, elev * DEG - Math.atan(Math.tan(f0 * DEG / 2) / 3));
      // a spot whose frame would lose the ground (no land behind the craft, and the lens that would show the horizon too wide for
      // the craft's size, or its foot meeting only far, hazed cover) frames the craft against the sky: kept only when no spot shows
      // land or water near enough with it
      const hf = back || skyOnly ? 0 : horizonLens(elev * DEG, f0, d), bare = !skyOnly && !back && !(hf && footNear(ga, c, yaw, elev * DEG, hf));
      // the sun behind the spectator: a spot looking toward it sees the craft dark and the land behind it flat in the glare
      const sunward = sunH ? Math.max(0, (Math.sin(yaw) * sun.x - Math.cos(yaw) * sun.z) / sunH) : 0;
      const cost = (bare ? Gv.skyCost : 0) + Gv.sunCost * sunward + Math.abs(elev - Gv.elevDeg) / Gv.elevPerDeg + Math.max(0, Math.abs(elev) - Gv.goodElevDeg) * 0.5 + 3 * Math.abs(Math.log(r / Gv.bestM)) + (wet(x, z) ? Gv.wetCost : 0) + (1 - Math.cos(a * DEG)) * 0.3
        + (Math.abs(a) < 90 && r * Math.abs(Math.sin(a * DEG)) < Gv.passM ? Gv.passCost : 0);
      if (cost < best) { best = cost; spot[0] = x; spot[1] = y; spot[2] = z; }
    }
    // no spot within the limit (a craft higher than any ring allows): the nearest ahead holds however steep or small, with no cut for it
    S.lone = best === Infinity;
    if (best === Infinity) {
      const r = Gv.bestM; spot[0] = q.x + Math.sin(tr) * r; spot[2] = q.z - Math.cos(tr) * r; spot[1] = gy(spot[0], spot[2]);
      const y0 = spot[1]; for (let up = 5; up <= Gv.liftMaxM && !sees(ga, spot, tgt); up += 5) spot[1] = y0 + up;
    }
    S.due = false; S.hidden = 0;
    const d = Math.hypot(tgt[0] - spot[0], tgt[1] - spot[1], tgt[2] - spot[2]);
    S.spotM = d;
    for (let i = 0; i < 3; i++) aimLP[i].reset(tgt[i]);
    const e = Math.atan2(tgt[1] - spot[1], Math.hypot(tgt[0] - spot[0], tgt[2] - spot[2])), f0 = fitOf(d);
    S.back = landBehind(ga, spot, Math.atan2(tgt[0] - spot[0], -(tgt[2] - spot[2])), e - Math.atan(Math.tan(f0 * DEG / 2) / 3));
    S.sky = false; framing(e, f0, d, ga, spot, Math.atan2(tgt[0] - spot[0], -(tgt[2] - spot[2])));
    fovLP.reset(S.fov); gPitchLP.reset(S.off(S.fov));
  }
  // whether the land lies along a ray from the spot at yaw and pitch (rad), within backM; with cover, the cover's top instead (the
  // lake's face, the open sand, the forest's treetops elsewhere)
  function hits(ga, from, yaw, pitch, cover) {
    if (!ga) return false;
    const cp = Math.cos(pitch), sx = Math.sin(yaw) * cp, sy = Math.sin(pitch), sz = -Math.cos(yaw) * cp, kindAt = S.env?.kindAt;
    for (let d = Gv.backStepM; d <= Gv.backM; d += Gv.backStepM) {
      const x = from[0] + sx * d, z = from[2] + sz * d, g = ga(x, z);
      const top = !cover ? g : g + Gv.eyeM < Gd.waterM ? 0 : g + (Gv.open.includes(kindAt?.(x, z)) ? 0 : Gv.treeTopM);
      if (top > from[1] + sy * d) return true;
    }
    return false;
  }
  const landBehind = (ga, from, yaw, pitch) => hits(ga, from, yaw, pitch, false);
  // whether the frame's foot, for the horizon's framing of a craft e rad up on a lens of f°, meets the cover or the lake within backM
  // (a spot high on a hillside sees only far, hazed cover there: no frame to keep)
  const footNear = (ga, from, yaw, e, f) => !ga || hits(ga, from, yaw, aimPitch(e, f) - f * DEG / 2, true);
  // the spectator's lens: the craft's own frame across frameM (fovMin to fovMax), widened (to fovWide, and no wider than the craft's
  // size allows: capOf) until the craft, e rad over the level, sits no higher than topK of the frame with the horizon skyH (and skyAir
  // of slack, so the lens's ease never lets it sink under skyH) over its foot (fits); the aim's pitch for a lens of f°: the craft in
  // the middle while the horizon still shows under it, else the horizon at skyH (the craft as high as topK at most)
  const fitOf = (d) => clamp(2 * Math.atan(Gv.frameM / 2 / d) / DEG, Gv.fovMin, Gv.fovMax);
  const aimPitch = (e, f) => { const t = Math.tan(f * DEG / 2); return Math.max(Math.min(e, Math.atan((1 - 2 * Gv.skyH) * t)), e - Math.atan((2 * Gv.topK - 1) * t)); };
  const fits = (e, f) => { const t = Math.tan(f * DEG / 2); return e <= Math.atan((1 - 2 * (Gv.skyH + Gv.skyAir)) * t) + Math.atan((2 * Gv.topK - 1) * t); };
  // the widest lens that still shows the craft's span (seen broadside, d m off) minPx tall on a refH-pixel screen
  const capOf = (d) => 2 * Math.atan(Gv.span * Gv.refH / (2 * d * Gv.minPx)) / DEG;
  // the farthest the craft may be with its span still minPx on the longest lens (fovMin)
  const sizeM = () => Gv.span * Gv.refH / (2 * Gv.minPx * Math.tan(Gv.fovMin * DEG / 2));
  // the frame for a craft e rad up, d m off, its own lens f0: with a backdrop the long lens and the craft in the middle; else the lens
  // and the aim that keep the horizon in the frame, while the craft keeps its size; where they cannot (a craft high over the spot,
  // no land behind it) the long lens and the craft in the middle against the sky (S.sky, with skyHystDeg of hysteresis so it never
  // flickers at the edge); sets S.fov and S.off(f) (the aim's pitch less e for the lens f as drawn)
  const noOff = () => 0, horizonOff = (f) => aimPitch(S.e, f) - S.e;
  // the horizon's lens for a craft e rad up, d m off (its own f0, widened as the horizon needs and the craft's size allows), or 0
  function horizonLens(e, f0, d) {
    if (fits(e, f0)) return f0;
    let lo = f0, hi = Math.max(f0, Math.min(Gv.fovWide, capOf(d)));
    if (!fits(e, hi)) return 0;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (fits(e, m)) hi = m; else lo = m; }
    return hi;
  }
  function framing(e, f0, d, ga, from, yaw) {
    S.e = e;
    if (S.back) { S.sky = false; S.fov = f0; S.off = noOff; return; }
    const h = S.sky ? Gv.skyHystDeg * DEG : 0, f = horizonLens(e + h, f0, d);
    S.sky = !f || !footNear(ga, from, yaw, e + h, f);
    if (S.sky) { S.fov = f0; S.off = noOff; return; }
    S.fov = horizonLens(e, f0, d) || f; S.off = horizonOff;
  }
  function ground(dt, pose, env) {
    bodyPoint(Gv.look, level(p), tgt);
    out.pos[0] = spot[0]; out.pos[1] = spot[1]; out.pos[2] = spot[2];
    const ga = env.groundAt;
    if (ga) out.pos[1] = Math.max(out.pos[1], ga(spot[0], spot[2]) + Gv.eyeM, Gd.waterM);
    const ax = aimLP[0].step(tgt[0], dt), ay = aimLP[1].step(tgt[1], dt), az = aimLP[2].step(tgt[2], dt);
    const dx = ax - out.pos[0], dy = ay - out.pos[1], dz = az - out.pos[2], l = Math.hypot(dx, dy, dz) || 1, e = Math.atan2(dy, Math.hypot(dx, dz));
    // the land behind the craft fills the frame's lower third (a hillside's backdrop): the long lens, the craft in the middle; else
    // the lens and the aim that keep the horizon in the frame (lens, aimPitch); a change of the two eases over pitchTau and fovTau
    // (the aim's offset from the craft eases, so the aim itself follows the craft with no lag, however long the lens)
    const yaw = Math.atan2(dx, -dz), f0 = fitOf(l);
    S.back = landBehind(ga, out.pos, yaw, e - Math.atan(Math.tan(f0 * DEG / 2) / 3));
    framing(e, f0, l, ga, out.pos, yaw);
    // the lens eases, but never wider than the craft's size allows as it flies away (the ease would lag the narrowing)
    const cap = Math.max(S.fov, capOf(l));
    let lens = fovLP.step(S.fov, dt);
    if (lens > cap) { lens = cap; fovLP.reset(cap); }
    out.fov = lens; out.near = 0.5;
    const [fx, fy, fz] = aim(yaw, e + gPitchLP.step(S.off(out.fov), dt));
    setUp(fx, fy, fz, 0);
    // a new spot is due when the craft is far off, too small on the longest lens, more than maxElevDeg up or hidden for a while (the
    // player cuts to it under the veil)
    S.hidden = sees(ga, out.pos, tgt) ? 0 : S.hidden + dt;
    if (l > Math.max(Gv.farM, Gv.farK * S.spotM) || S.hidden > Gv.hideS || (!S.lone && (l > sizeM() || e > Gv.maxElevDeg * DEG))) S.due = true;
  }

  return {
    state: S,
    get mode() { return S.view; },
    get views() { return K.views; },
    get due() { return S.due; },
    view(m) { if (K.views.includes(m) && m !== S.view) { S.view = m; S.fresh = true; S.due = false; } return S.view; },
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
      if (S.view === 'eye') pilot(d, p, env);
      else if (S.view === 'tip') tip(d, p, env);
      else if (O[S.view]) orbit(d, p, env, O[S.view]);
      else if (S.view === 'ground') ground(d, p, env);
      else chase(d, p, env);
      return out;
    },
  };
}
