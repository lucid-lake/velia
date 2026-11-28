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
// The close chase in the marina (owner, 2026-11-27: at the slip the console covered her stern and her wheel sat on the cockpit's):
// tied up, or under BOAT_MARINA.slowMs inside the berth's basin, the eye stands `back` of its distance further from her and `upM`
// higher, so her whole transom clears the console's top edge; leaving the basin or gathering way it eases into the close view over
// easeS (a smoothstep on a linear ramp: no snap). The far view never takes it.
export const BOAT_MARINA = Object.freeze({ back: 0.55, upM: 1.6, slowMs: 1.5, easeS: 3 });
// the pose c with the marina framing at weight w (0..1): the eye back along the line from the boat's centre (level) and up; a fresh pose
export function marinaPose(c, centre, w, M = BOAT_MARINA) {
  if (!c || !centre || !(w > 0)) return c;
  const dx = c.pos[0] - centre[0], dz = c.pos[2] - centre[2];
  return { ...c, pos: [c.pos[0] + dx * M.back * w, c.pos[1] + M.upM * w, c.pos[2] + dz * M.back * w] };
}
// The dock look (docking phase 2, behind ?dock=1 with the berth outline: v2/sim/berthMark.js): while the outline shows inside the basin
// under offMs, the Boat view eases up and back over easeS (Reduce Motion: reducedEaseS) to pitch pitchDeg (the flat controls, a phone:
// pitchFlatDeg), distM from her middle, aimed aheadM in front of her, so the outline and the gap to the finger show past her hull; it
// keeps the view's own yaw. It blends from whatever the view is (the marina framing included); a drag wins for the rest of the approach.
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
// The wall rule (owner, 2026-11-27: the close chase behind the marina's freestanding wall): the Boat view's eye stays on the boat's side of
// every breakwater and sheet-pile wall. If the line from her middle to the eye (seen from above) crosses a wall's face, the eye comes in
// along that line to marginM short of it; the share is eased (inS in, outS out, exponential: no snap). Under way only: tied up in the
// slip, the opening views look over the walls (sim/boat.js). walls: [{ a: [x, z], b: [x, z], half }]
export const WALL_CAM = Object.freeze({ marginM: 1.2, inS: 0.15, outS: 0.5, nearM: 60 });
// the share of the eye's distance (0..1, 1: untouched) that keeps it on her side of the walls
export function wallKeep(centre, pos, walls, W = WALL_CAM) {
  const dx = pos[0] - centre[0], dz = pos[2] - centre[2], L = Math.hypot(dx, dz);
  if (!(L > 1e-6) || !walls?.length) return 1;
  let keep = 1;
  for (const w of walls) {
    const ux = w.b[0] - w.a[0], uz = w.b[1] - w.a[1], wl = Math.hypot(ux, uz) || 1, nx = -uz / wl, nz = ux / wl;
    if (Math.abs(centre[0] - w.a[0]) > W.nearM + wl && Math.abs(centre[2] - w.a[1]) > W.nearM + wl) continue;
    // both faces of the wall: the near one as seen from her (her side of the wall's centre line)
    const sc = (centre[0] - w.a[0]) * nx + (centre[2] - w.a[1]) * nz, side = sc >= 0 ? 1 : -1, off = side * w.half;
    const s0 = sc - off, s1 = (pos[0] - w.a[0]) * nx + (pos[2] - w.a[1]) * nz - off;   // signed distance of her middle and of the eye from that face
    if (side * s0 <= 0 || side * s1 > 0) continue;   // she is inside the wall (never) or the eye is on her side
    const t = s0 / (s0 - s1), hx = centre[0] + dx * t, hz = centre[2] + dz * t;   // where the line meets the face
    const along = (hx - w.a[0]) * ux / wl + (hz - w.a[1]) * uz / wl;
    if (along < -W.marginM || along > wl + W.marginM) continue;   // past the wall's end: the line goes round it
    keep = Math.min(keep, Math.max(0.15, (t * L - W.marginM) / L));
  }
  return keep;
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

