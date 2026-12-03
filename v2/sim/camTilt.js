// The Boat view's pose (owner, 2026-11-17, the last of the day's rounds: "To me this angle and distance is already good enough", with
// their frame: 1564 x 888, cockpit up, 5.3 kn on a broad reach: horizon about 53 % from the top, the vane about 27 %, the hull's
// bottom about 77 %, a strip of water over the cockpit's top, about 84 %). That frame is main's own Boat view with the orbit dragged
// to its floor: v1's distance (3.5 hull lengths, +0.08 per m/s of speed, and the follow's lag: about 36 m from her deck at 5.3 kn),
// pitch 8° (v1's lowest orbit), the 5.5° tilt. v1's follow camera (src/sim/boat/followCamera.js) with v2's own default:
//   BOAT_VIEW: pitch 8°, 3.95 hull lengths (35.9 m from her deck at rest), the tilt 5.5°, the eye about 6.4 m over the water.
//     Underway the follow camera lags behind her (about 0.86 m per m/s on the page): the negative speed pull (−0.09 hull lengths per
//     m/s) takes it back, so she keeps the owner's size from rest to hull speed (no pull-back with speed). At rest (no speed camera:
//     the narrowest lens, the boat largest) her stern still clears the guard bar; at speed the speed camera (sim/speedFeel.js) lowers
//     the eye 0.6 m and widens the lens 4°, eased per real dt (v1's 2° pitch breath is off in v2).
//   The drag's range: 3° to 75° (v1's floor was 8°, the default: now room both ways; the floor's eye 3.4 m over the water).
//   BOAT_VIEW_FLAT (a phone's flat controls: no cockpit, the rings in the corners, a top bar 12.8 % of the height): the same pose
//     (the vane about 26 %, well under the bar; the hull clear of the rings and the ⋯ button); its own row for a later change.
//   The tilt is a fixed angle (no time in it: every frame rate frames the same), applied last, after the speed camera, the trim
//     nudge and the knockdown's ease-out, so they compose.
// Sail's Boat view and Regatta (which takes the same follow pose); never Cruise (its astern view and director keep v1's pose:
// v2/sim/boat.js followPose('cruise')). ?camtilt=<deg> over the pose's tilt (0 none: the A/B); ?campitch, ?camdist: the orbit.
// Pure: v2/tests/cam-tilt.test.mjs.
const DEG = Math.PI / 180;
export { actionLens, actionShare, lensSpray, createSprayLens } from './actionCam.js';   // the page's one camera import (main.js)
export const BOAT_VIEW = Object.freeze({ pitch: 8 * DEG, dist: 3.95, tiltDeg: 5.5, pitchMin: 3 * DEG, pitchMax: 75 * DEG, pitchBreath: 0, speedPull: -0.09, lookLowDeg: 3 });
// the flat controls' pose (a phone: no cockpit, the rings in the corners, a top bar 12.8 % of the height): the desk's (the vane well
// under the bar, the hull clear of the rings)
export const BOAT_VIEW_FLAT = Object.freeze({ ...BOAT_VIEW });
// ?boatcam=close (owner, 2026-11-27, the two-boats question): a closer chase camera, 1.15 hull lengths astern (about 1.5 to her bow) and
// 3 m up, her transom large in the frame; its yaw follows her heading (sim/boat.js CLOSE_YAW_TAU), no speed pull, no tilt up
// speedDropK 0: the speed camera widens the lens only (sim/speedFeel.js speedPose); its 0.6 m eye drop, 10 m from her, swung the
// horizon 0.75 px at 720p with each long swell's surge (v2/tests/follow-steady.test.mjs), and the eye at 2.7 m is low already
// distMin 0.85: the wheel may bring her a little closer than the default (owner, 2026-12-01: "zoom in little bit"), the eye still clear astern of her transom
export const BOAT_VIEW_CLOSE = Object.freeze({ ...BOAT_VIEW, dist: 1.15, distMin: 0.85, pitch: 7 * DEG, pitchMin: 2 * DEG, speedPull: 0, tiltDeg: 0, speedDropK: 0 });
// the flat controls' close pose (a phone): the desk's close pose
export const BOAT_VIEW_FLAT_CLOSE = Object.freeze({ ...BOAT_VIEW_CLOSE });
// The Boat camera (owner, 2026-11-27: "camera view use new view as default but give me a toggle to switch back if needed"): Close
// (BOAT_VIEW_CLOSE) by default, Far (BOAT_VIEW, the view before) by Setup › Screen › Boat camera (ui/boatCamRow.js) or ?boatcam=far.
// The URL wins for the start of a page; a Setup change applies at once. Sail's Boat view and Regatta's chase (the same follow camera:
// the race's own cameras are overlays on it, regatta/raceCamera.js); Cruise keeps v1's pose (followPose('cruise')).
// The marina view (2026-11-28: the sail-out's chase came in to 5.7 m of her and the crew went; the boat and her crew must read
// clearly through the whole departure). While she is
// tied up, inside the berth's basin or within clearM of it, the Boat view (close or far) stands distM from her, looking down at her
// from elDeg, on her side of every wall: over the basin's water or a dock, never across a breakwater from her, never over land, with a
// clear line from the eye to her deck and cockpit (marinaOk). Its bearing round her is the nearest to astern of her that passes
// (stepDeg candidates, a cost for moving off the bearing it holds); if none passes at the lowest elevation it rises (els) and looks
// further down. The camera moves like an operator's crane (marinaStep): the pick is its goal, held until the goal truly fails (a wall,
// a pier in the line, land, out of the basin) or, after holdS, a pick that beats it by repickCost; the bearing and the elevation
// follow the goal on a critically damped spring (omega) whose acceleration (azAcc, elAcc) and speed (azRate, elRate) are bounded, so
// every move eases in and out and none starts or stops in a frame. A move that would carry the eye off fair ground brakes early
// (its stopping distance looked ahead) and rises instead. Clear of
// the basin it eases into the player's chosen view over easeS (a smoothstep on a linear ramp); in again the same way. An automatic
// override: Setup's choice stays as it is. The arrival composes on top.
export const BOAT_MARINA = Object.freeze({ clearM: 25, easeS: 4, distM: 14, els: Object.freeze([12, 22, 34, 48, 64, 80]), stepDeg: 15, azRate: 18, elRate: 9, azAcc: 12, elAcc: 7, omega: 1.4, holdS: 3, repickCost: 40, aheadS: 2.5, holdK: 0.6, elCost: 70, roomK: 1.3, roomCost: 60, slipSteps: 2,
  aimY: 1.2, lookDownM: 0.5, wallM: 2.0, insetM: 1.0, wallTopM: 1.4, deckTopM: 0.7, overM: 0.25, pts: Object.freeze([Object.freeze([0, 1.2, 0]), Object.freeze([0, 1.4, 2.6])]) });
const insidePoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const segDist = (x, z, a, b) => { const ux = b[0] - a[0], uz = b[1] - a[1], L2 = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / L2)); return Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t); };
// m from (x, z) to the polygon poly (0 inside it; Infinity with none)
export function basinOff(poly, x, z) {
  if (!poly?.length) return Infinity;
  if (insidePoly(poly, x, z)) return 0;
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, segDist(x, z, poly[j], poly[i]));
  return d;
}
// where the 2D segment p0→p1 crosses the segment a→b (widened by half and m at its ends): the fraction along p0→p1, or null
function crossAt(p0, p1, a, b, half = 0, endM = 0) {
  const ux = b[0] - a[0], uz = b[1] - a[1], wl = Math.hypot(ux, uz) || 1, nx = -uz / wl, nz = ux / wl;
  const s0 = (p0[0] - a[0]) * nx + (p0[1] - a[1]) * nz, s1 = (p1[0] - a[0]) * nx + (p1[1] - a[1]) * nz;
  if ((s0 > half && s1 > half) || (s0 < -half && s1 < -half)) return null;
  const t = Math.abs(s1 - s0) < 1e-9 ? 0 : Math.max(0, Math.min(1, s0 / (s0 - s1)));
  const hx = p0[0] + (p1[0] - p0[0]) * t, hz = p0[1] + (p1[1] - p0[1]) * t, along = ((hx - a[0]) * ux + (hz - a[1]) * uz) / wl;
  return along < -endM || along > wl + endM ? null : t;
}
// her deck and cockpit points (the hull frame: x starboard, y up, z aft) in the world, her middle at centre [x, y, z] heading h
export function marinaPoints(centre, h, M = BOAT_MARINA) {
  const fx = Math.sin(h), fz = -Math.cos(h);
  return M.pts.map((p) => [centre[0] + p[0] * -fz - p[2] * fx, centre[1] + p[1], centre[2] + p[0] * fx - p[2] * fz]);
}
// the line from the eye to the point q clears every pier (its top: a breakwater's wallTopM, a dock's deckTopM, by overM)
export function lineClear(eye, q, piers, M = BOAT_MARINA) {
  for (const p of piers ?? []) {
    const t = crossAt([eye[0], eye[2]], [q[0], q[2]], p.a, p.b, p.half, 0);
    if (t == null) continue;
    const y = eye[1] + (q[1] - eye[1]) * t, top = p.kind === 'breakwater' ? M.wallTopM : M.deckTopM;
    if (y < top + M.overM) return false;
  }
  return true;
}
// is the eye a fair marina view of her? centre her middle [x, water y, z], h her heading; walls the breakwaters, piers every pier;
// basin the berth's polygon (the eye inside it, inset, while she is); landAt(x, z) the terrain's height (> 0: land) or null
export function marinaOk(eye, centre, h, env = {}, M = BOAT_MARINA) {
  // env.ahead [dx, dz]: where she will be soon (her drift over aheadS); the view must pass there too (eye and boat moved together)
  if (env.ahead) {
    const [dx, dz] = env.ahead, rest = { ...env, ahead: null };
    return marinaOk(eye, centre, h, rest, M) && marinaOk([eye[0] + dx, eye[1], eye[2] + dz], [centre[0] + dx, centre[1], centre[2] + dz], h, rest, M);
  }
  const { walls = [], piers = [], basin = null, landAt = null } = env;
  if (landAt && landAt(eye[0], eye[2]) > 0) return false;
  if (basin && insidePoly(basin, centre[0], centre[2]) && (!insidePoly(basin, eye[0], eye[2]) || basinOffEdge(basin, eye[0], eye[2]) < M.insetM)) return false;
  for (const w of walls) {
    if (segDist(eye[0], eye[2], w.a, w.b) < w.half + M.wallM) return false;   // over or by a wall
    if (crossAt([centre[0], centre[2]], [eye[0], eye[2]], w.a, w.b, w.half, M.wallM) != null) return false;   // across a wall from her
  }
  for (const q of marinaPoints(centre, h, M)) if (!lineClear(eye, q, piers, M)) return false;
  return true;
}
const basinOffEdge = (poly, x, z) => { let d = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, segDist(x, z, poly[j], poly[i])); return d; };
// the eye for bearing az (clockwise from north, the eye's direction from her) and elevation el (rad) round the aim point
export const marinaEye = (aim, az, el, D = BOAT_MARINA.distM) => [aim[0] + Math.sin(az) * Math.cos(el) * D, aim[1] + Math.sin(el) * D, aim[2] - Math.cos(az) * Math.cos(el) * D];
// the marina view's pick: { az, el, ok } the passing candidate of least cost (astern of her first, then near the bearing held, then
// low, then with room: a bearing whose eye would still pass roomK as far out costs less, so the swing starts before the wall is
// reached). With a bearing held, only the candidates it can swing to over fair ground count: the arc of passing bearings round the
// held one at each elevation (if the held bearing itself no longer passes there, the arc from the nearest passing one within
// slipSteps); none: the best anywhere (ok false when nothing passes: the highest elevation over the held bearing)
export function marinaPick(aim, centre, h, held, env, M = BOAT_MARINA) {
  const astern = h + Math.PI, n = Math.round(360 / M.stepDeg), step = M.stepDeg * DEG;
  const azOf = (i) => astern + (i <= n / 2 ? i : i - n) * step, ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) / DEG;
  let best = null, anyBest = null;
  for (let ei = 0; ei < M.els.length; ei++) {
    const el = M.els[ei] * DEG, ok = [], cost = [];
    for (let i = 0; i < n; i++) {
      const az = azOf(i);
      ok.push(marinaOk(marinaEye(aim, az, el, M.distM), centre, h, env, M));
      cost.push(ang(az, astern) + (held ? M.holdK * ang(az, held.az) : 0) + ei * M.elCost + (ok[i] && !marinaOk(marinaEye(aim, az, el, M.distM * M.roomK), centre, h, env, M) ? M.roomCost : 0));
      if (ok[i] && (!anyBest || cost[i] < anyBest.cost)) anyBest = { az, el, cost: cost[i], ok: true };
    }
    if (!held) continue;
    const rel = Math.atan2(Math.sin(held.az - astern), Math.cos(held.az - astern)), i0 = ((Math.round(rel / step) % n) + n) % n;
    const starts = [];
    if (ok[i0]) starts.push(i0); else for (let j = 1; j <= M.slipSteps; j++) for (const dir of [1, -1]) { const i = (i0 + dir * j + n) % n; if (ok[i]) starts.push(i); }
    for (const i1 of starts) for (const dir of [1, -1]) for (let j = 0, i = i1; j < n && ok[i]; j++, i = (i + dir + n) % n) {
      if (!best || cost[i] < best.cost) best = { az: held.az + Math.atan2(Math.sin(azOf(i) - held.az), Math.cos(azOf(i) - held.az)), el, cost: cost[i], ok: true };
    }
  }
  const out = (held ? best : null) ?? anyBest;
  if (!out && env?.ahead) return marinaPick(aim, centre, h, held, { ...env, ahead: null }, M);   // nothing passes where she will be: now only
  return out ?? { az: held?.az ?? astern, el: M.els.at(-1) * DEG, ok: false };
}
// the cost of a view (az, el) of her: degrees off astern, an elevation's level (elCost each) and too little room (roomK) out there
export function marinaCost(az, el, aim, centre, h, env, M = BOAT_MARINA) {
  const astern = h + Math.PI, off = Math.abs(Math.atan2(Math.sin(az - astern), Math.cos(az - astern))) / DEG;
  const ei = M.els.reduce((b, e, k) => (Math.abs(e * DEG - el) < Math.abs(M.els[b] * DEG - el) ? k : b), 0);
  return off + ei * M.elCost + (marinaOk(marinaEye(aim, az, el, M.distM * M.roomK), centre, h, env, M) ? 0 : M.roomCost);
}
// one axis of the crane one frame on: a critically damped spring toward goal (omega), its acceleration within acc and its speed
// within rate (rad, rad/s); → [x, v]
function craneAxis(x, v, goal, dt, omega, acc, rate) {
  const a = Math.max(-acc, Math.min(acc, omega * omega * (goal - x) - 2 * omega * v));
  const v1 = Math.max(-rate, Math.min(rate, v + a * dt));
  return [x + (v + v1) / 2 * dt, v1];
}
// the held view one frame on: { az, el, vAz, vEl, goal: { az, el }, since } (a fresh object). pick: this frame's marinaPick. The goal
// is kept until it fails (scene given) or until holdS has passed and the pick beats it by repickCost; the bearing and elevation move
// on the crane (craneAxis: eased in and out, bounded acceleration and speed). With the scene (aim, centre, h, env): a move that would
// leave fair ground from fair ground (the eye where it would come to rest if it braked now, looked ahead) brakes and rises instead;
// as a last resort, a step that would still land off fair ground holds the bearing for that frame.
export function marinaStep(held, pick, dt, scene = null, M = BOAT_MARINA) {
  if (!held) return { az: pick.az, el: pick.el, vAz: 0, vEl: 0, goal: { az: pick.az, el: pick.el }, since: 0 };
  const t = Math.max(0, dt);
  const fair = scene ? (az, el) => marinaOk(marinaEye(scene.aim, az, el, M.distM), scene.centre, scene.h, scene.env, M) : () => true;
  let goal = held.goal ?? { az: held.az, el: held.el }, since = (held.since ?? 0) + t;
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a.az - b.az), Math.cos(a.az - b.az))) < 1e-6 && Math.abs(a.el - b.el) < 1e-6;
  if (!near(goal, pick)) {
    const goalFails = !fair(goal.az, goal.el);
    const better = scene && since >= M.holdS && pick.ok
      && marinaCost(goal.az, goal.el, scene.aim, scene.centre, scene.h, scene.env, M) - marinaCost(pick.az, pick.el, scene.aim, scene.centre, scene.h, scene.env, M) >= M.repickCost;
    if (goalFails || better || !scene) { goal = { az: pick.az, el: pick.el }; since = 0; }
  }
  const gAz = held.az + Math.atan2(Math.sin(goal.az - held.az), Math.cos(goal.az - held.az));   // the shorter way round
  let [az, vAz] = craneAxis(held.az, held.vAz ?? 0, gAz, t, M.omega, M.azAcc * DEG, M.azRate * DEG);
  let [el, vEl] = craneAxis(held.el, held.vEl ?? 0, goal.el, t, M.omega, M.elAcc * DEG, M.elRate * DEG);
  if (scene && fair(held.az, held.el)) {
    // look ahead: where the bearing would rest if it braked now; off fair ground there, brake now and rise (both eased)
    const stop = vAz * Math.abs(vAz) / (2 * M.azAcc * DEG);
    if (!fair(held.az + stop, held.el) || !fair(az, el)) {
      const top = M.els.at(-1) * DEG;
      const v0 = held.vAz ?? 0;
      vAz = Math.sign(v0) * Math.max(0, Math.abs(v0) - M.azAcc * DEG * t);   // the bearing brakes at azAcc
      az = held.az + (v0 + vAz) / 2 * t;
      [el, vEl] = craneAxis(held.el, held.vEl ?? 0, top, t, M.omega, M.elAcc * DEG, M.elRate * DEG);
      if (!fair(az, el)) { az = held.az; vAz = 0; }   // the last resort: never onto unfair ground from fair
    }
  }
  return { az, el, vAz, vEl, goal, since };
}
// the pose c blended toward the marina view at weight w (0..1, eased): round the aim point, the bearing on the shorter way, the
// elevation and the distance lerped, the target toward lookDownM under the aim; a fresh pose
export function marinaPose(c, aim, w, held, D = BOAT_MARINA.distM) {
  if (!c || !aim || !held || !(w > 0)) return c;
  const dx = c.pos[0] - aim[0], dy = c.pos[1] - aim[1], dz = c.pos[2] - aim[2], h = Math.hypot(dx, dz);
  const az0 = Math.atan2(dx, -dz), el0 = Math.atan2(dy, h), r0 = Math.hypot(h, dy);
  const az = az0 + Math.atan2(Math.sin(held.az - az0), Math.cos(held.az - az0)) * w, el = el0 + (held.el - el0) * w, r = r0 + (D - r0) * w;
  const pos = marinaEye(aim, az, el, r);
  const ty = aim[1] - BOAT_MARINA.lookDownM;   // the aim below her: she sits above the frame's middle, clear of the console
  const target = [c.target[0] + (aim[0] - c.target[0]) * w, c.target[1] + (ty - c.target[1]) * w, c.target[2] + (aim[2] - c.target[2]) * w];
  return { ...c, pos, target };
}
// The dock look (docking phase 2, behind ?dock=1 with the berth outline: v2/sim/berthMark.js): while the outline shows inside the basin
// under offMs, the Boat view eases up and back over easeS (Reduce Motion: reducedEaseS) to pitch pitchDeg (the flat controls, a phone:
// pitchFlatDeg), distM from her middle, aimed aheadM in front of her, so the outline and the gap to the finger show past her hull; it
// keeps the view's own yaw. It blends from whatever the view is (the marina view included); a drag wins for the rest of the approach.
export const DOCK_LOOK = Object.freeze({ pitchDeg: 46, pitchFlatDeg: 54, distM: 20, aheadM: 4, easeS: 0.8, reducedEaseS: 0.4, offMs: 2 });
// the pose c with the dock look at weight w (0..1, eased): centre her middle [x, y, z]; a fresh pose
export function dockPose(c, centre, w, { flat = false } = {}, D = DOCK_LOOK) {
  if (!c || !centre || !(w > 0)) return c;
  let hx = c.pos[0] - centre[0], hz = c.pos[2] - centre[2];
  const hl = Math.hypot(hx, hz);
  if (hl > 1e-6) { hx /= hl; hz /= hl; } else { hx = 0; hz = 1; }
  const p = (flat ? D.pitchFlatDeg : D.pitchDeg) * DEG;
  const eye = [centre[0] + hx * D.distM * Math.cos(p), centre[1] + D.distM * Math.sin(p), centre[2] + hz * D.distM * Math.cos(p)];
  const aim = [centre[0] - hx * D.aheadM, centre[1], centre[2] - hz * D.aheadM];
  const mix = (a, b) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
  return { ...c, pos: mix(c.pos, eye), target: mix(c.target, aim) };
}
// the dock look's weight one frame on: k (0..1, linear) toward want over the ease (Reduce Motion: shorter) → { k, e } (e: smoothstep)
export function dockStep(k, want, dt, reduced = false, D = DOCK_LOOK) {
  const step = Math.max(0, dt) / (reduced ? D.reducedEaseS : D.easeS);
  const n = k + Math.max(-step, Math.min(step, (want ? 1 : 0) - k));
  return { k: n, e: n * n * (3 - 2 * n) };
}
// The wall rule (owner, 2026-11-27: the close chase behind the marina's freestanding wall): seen from the Boat view's eye, the line of
// sight down to her sheer (sheerM over the water) clears every breakwater's crest (crestM: the marina's walls are 1.2 to 1.4 m,
// v2/assets/towns/harbour.json) by clearM; where a wall's face lies between her and the eye (seen from above) and the line would pass
// under that, the eye rises (at most riseMaxM), eased (inS up, outS down, exponential: no snap). It never comes in toward her (2026-11-28:
// pulling in brought the sail-out's eye to 5.7 m of her and hid the crew; CAM_GUARD). Walls nearer her middle than nearM count at nearM.
// Under way only: tied up in the slip, the opening views look over the walls (sim/boat.js). walls: [{ a: [x, z], b: [x, z], half }]
export const WALL_CAM = Object.freeze({ crestM: 1.4, clearM: 0.3, sheerM: 1.0, nearM: 3, riseMaxM: 6, inS: 0.4, outS: 0.8, farM: 80, endM: 1.2 });
// the rise (m, 0..riseMaxM) that lifts the eye pos over the walls between it and her middle centre [x, y, z] (y: the water at her)
export function wallRise(centre, pos, walls, W = WALL_CAM) {
  const dx = pos[0] - centre[0], dz = pos[2] - centre[2], L = Math.hypot(dx, dz);
  if (!(L > 1e-6) || !walls?.length) return 0;
  let rise = 0;
  for (const w of walls) {
    const ux = w.b[0] - w.a[0], uz = w.b[1] - w.a[1], wl = Math.hypot(ux, uz) || 1, nx = -uz / wl, nz = ux / wl;
    if (Math.abs(centre[0] - w.a[0]) > W.farM + wl && Math.abs(centre[2] - w.a[1]) > W.farM + wl) continue;
    // both faces of the wall: the near one as seen from her (her side of the wall's centre line)
    const sc = (centre[0] - w.a[0]) * nx + (centre[2] - w.a[1]) * nz, side = sc >= 0 ? 1 : -1, off = side * w.half;
    const s0 = sc - off, s1 = (pos[0] - w.a[0]) * nx + (pos[2] - w.a[1]) * nz - off;   // signed distance of her middle and of the eye from that face
    if (side * s0 <= 0 || side * s1 > 0) continue;   // she is inside the wall (never) or the eye is on her side
    const t = s0 / (s0 - s1), hx = centre[0] + dx * t, hz = centre[2] + dz * t;   // where the line meets the face
    const along = (hx - w.a[0]) * ux / wl + (hz - w.a[1]) * uz / wl;
    if (along < -W.endM || along > wl + W.endM) continue;   // past the wall's end: the line goes round it
    const f = Math.max(t, Math.min(1, W.nearM / L)), sheer = centre[1] + W.sheerM, need = sheer + (W.crestM + W.clearM - sheer) / f;
    rise = Math.max(rise, need - pos[1]);
  }
  return Math.min(W.riseMaxM, Math.max(0, rise));
}
// The eye's guard (2026-11-28): no Boat-view logic (the marina, the wall rule, the speed camera, a nudge, a lag astern) puts the eye
// nearer her middle (the hull's origin on the water) than minM: outside her hull (8.64 m long) and past the crew's on-board cut
// (render/boat/crew.js crewShown: under 10 m from the eye they are not drawn), so the crew stay in the frame. The eye moves straight out
// from her middle (the view's own direction kept), the target with it.
export const CAM_GUARD = Object.freeze({ minM: 10.3 });
export function guardPose(c, centre, G = CAM_GUARD) {
  if (!c || !centre) return c;
  const dx = c.pos[0] - centre[0], dy = c.pos[1] - centre[1], dz = c.pos[2] - centre[2], d = Math.hypot(dx, dy, dz);
  if (d >= G.minM) return c;
  const u = d > 1e-6 ? [dx / d, dy / d, dz / d] : [0, 0.25, 0.97], m = G.minM - d;
  return { ...c, pos: [c.pos[0] + u[0] * m, c.pos[1] + u[1] * m, c.pos[2] + u[2] * m], target: [c.target[0] + u[0] * m, c.target[1] + u[1] * m, c.target[2] + u[2] * m] };
}
export const BOAT_CAMS = Object.freeze(['close', 'far']);
export const BOAT_CAM_DEFAULT = 'close';
export function boatCamMode({ flag = null, stored = null } = {}) {
  if (BOAT_CAMS.includes(flag)) return flag;
  if (BOAT_CAMS.includes(stored)) return stored;
  return BOAT_CAM_DEFAULT;
}
export const boatViewPose = (mode, flat = false) => (mode === 'far' ? (flat ? BOAT_VIEW_FLAT : BOAT_VIEW) : (flat ? BOAT_VIEW_FLAT_CLOSE : BOAT_VIEW_CLOSE));
export const TILT = Object.freeze({ deg: BOAT_VIEW.tiltDeg });

// p { pos, target, fov } with the aim turned up by deg (about the eye, keeping the aim's distance and its yaw). A fresh pose.
export function tiltPose(p, deg = TILT.deg) {
  if (!p || !(deg !== 0)) return p;
  const d = [p.target[0] - p.pos[0], p.target[1] - p.pos[1], p.target[2] - p.pos[2]], hd = Math.hypot(d[0], d[2]), R = Math.hypot(hd, d[1]);
  if (!(hd > 1e-6)) return p;
  const el = Math.atan2(d[1], hd) + deg * DEG, c = Math.cos(el);
  return { ...p, target: [p.pos[0] + d[0] / hd * c * R, p.pos[1] + Math.sin(el) * R, p.pos[2] + d[2] / hd * c * R] };
}

