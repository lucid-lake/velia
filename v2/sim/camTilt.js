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
export const BOAT_VIEW = Object.freeze({ pitch: 8 * DEG, dist: 3.95, tiltDeg: 5.5, pitchMin: 3 * DEG, pitchMax: 75 * DEG, pitchBreath: 0, speedPull: -0.09, lookLowDeg: 3 });
// the flat controls' pose (a phone: no cockpit, the rings in the corners, a top bar 12.8 % of the height): the desk's (the vane well
// under the bar, the hull clear of the rings)
export const BOAT_VIEW_FLAT = Object.freeze({ ...BOAT_VIEW });
// ?boatcam=close (owner, 2026-11-27, the two-boats question): a closer chase camera, 1.15 hull lengths astern (about 1.5 to her bow) and
// 3 m up, her transom large in the frame; its yaw follows her heading (sim/boat.js CLOSE_YAW_TAU), no speed pull, no tilt up
// speedDropK 0: the speed camera widens the lens only (sim/speedFeel.js speedPose); its 0.6 m eye drop, 10 m from her, swung the
// horizon 0.75 px at 720p with each long swell's surge (v2/tests/follow-steady.test.mjs), and the eye at 2.7 m is low already
export const BOAT_VIEW_CLOSE = Object.freeze({ ...BOAT_VIEW, dist: 1.15, pitch: 7 * DEG, pitchMin: 2 * DEG, speedPull: 0, tiltDeg: 0, speedDropK: 0 });
// the flat controls' close pose (a phone): the desk's close pose
export const BOAT_VIEW_FLAT_CLOSE = Object.freeze({ ...BOAT_VIEW_CLOSE });
// The Boat camera (owner, 2026-11-27: "camera view use new view as default but give me a toggle to switch back if needed"): Close
// (BOAT_VIEW_CLOSE) by default, Far (BOAT_VIEW, the view before) by Setup › Screen › Boat camera (ui/boatCamRow.js) or ?boatcam=far.
// The URL wins for the start of a page; a Setup change applies at once. Sail's Boat view and Regatta's chase (the same follow camera:
// the race's own cameras are overlays on it, regatta/raceCamera.js); Cruise keeps v1's pose (followPose('cruise')).
// The marina's far view (owner, 2026-11-28, after the sail-out's close chase came in to 5.7 m of her and the crew went: the marina
// "automatically use the far camera"): the close chase takes the far view's pose (BOAT_VIEW: its distance, pitch and tilt) while she is
// tied up, inside the berth's basin or within clearM of it (the gap and the walls' heads behind her), and eases back into the close
// view over easeS once she is clear (a smoothstep on a linear ramp: no snap); in again the same way. An automatic override: the
// player's choice (Setup › Screen › boat camera) stays as it is, and the far view is already far. The arrival composes on top.
export const BOAT_MARINA = Object.freeze({ clearM: 25, easeS: 4 });
// m from (x, z) to the polygon poly (0 inside it; Infinity with none)
export function basinOff(poly, x, z) {
  if (!poly?.length) return Infinity;
  let inside = false, d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    const ux = xi - xj, uz = zi - zj, L2 = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((x - xj) * ux + (z - zj) * uz) / L2));
    d = Math.min(d, Math.hypot(x - xj - ux * t, z - zj - uz * t));
  }
  return inside ? 0 : d;
}
// the pose c (about the aim point aim: her middle at the aim's height) with its eye and target moved out k times as far, and the eye's
// elevation raised by dPitch (rad), at weight w (0..1, eased): the far view's geometry over the close chase's, its yaw (and a drag's)
// kept; a fresh pose
export function farPose(c, aim, w, k, dPitch = 0) {
  if (!c || !aim || !(w > 0)) return c;
  const dx = c.pos[0] - aim[0], dy = c.pos[1] - aim[1], dz = c.pos[2] - aim[2], h = Math.hypot(dx, dz), r = Math.hypot(h, dy);
  if (!(h > 1e-6)) return c;
  const s = 1 + (k - 1) * w, el = Math.atan2(dy, h) + dPitch * w, R = r * s, H = R * Math.cos(el);
  const pos = [aim[0] + dx / h * H, aim[1] + R * Math.sin(el), aim[2] + dz / h * H];
  const target = [aim[0] + (c.target[0] - aim[0]) * s, c.target[1], aim[2] + (c.target[2] - aim[2]) * s];
  return { ...c, pos, target };
}
// The dock look (docking phase 2, behind ?dock=1 with the berth outline: v2/sim/berthMark.js): while the outline shows inside the basin
// under offMs, the Boat view eases up and back over easeS (Reduce Motion: reducedEaseS) to pitch pitchDeg (the flat controls, a phone:
// pitchFlatDeg), distM from her middle, aimed aheadM in front of her, so the outline and the gap to the finger show past her hull; it
// keeps the view's own yaw. It blends from whatever the view is (the marina's far view included); a drag wins for the rest of the approach.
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

