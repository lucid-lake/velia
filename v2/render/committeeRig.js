// The committee boat's geometry for the race's picture (pure: no GPU). She is the lake's 8.8 m cruiser (render/runaboutMesh.js),
// put at the line's committee end with the wind's heading (regatta/racePicture.js; Sail's practice course, ui/course.js): her bow
// to windward, local +z to (sin h, -cos h), local +x (starboard) to (cos h, sin h).
// The line's committee end is drawn off her, never through her: the line on the water stops just off her side (committeeEnd), the
// finish's pillar stands there (regatta/raceCamera.js beaconView), and the start's post is a glow on her signal mast's top
// (committeeMast). The sim's line still runs to the boat's mark (src/sim/race/line.js): only the picture changes.
//   COMMITTEE_RIG                      the signal mast on her arch (render/raceProps.js draws it; regatta/nightMarks.js lights it)
//   committeeEnd(at, toward, yaw)      → [x, z]: on the line from her mark toward the pin, END.offM off her hull
//   committeeMast(at, yaw)             → [x, y, z]: the signal mast's top (y over her waterline)
//   committeeInside(at, yaw, x, y, z)  → true when a point is inside her (the hull to her coachroof and arch: the test's probe)
import { CRUISER_ARCH, HULLS } from './runaboutMesh.js';
import { hullAt } from './loft.js';

const H = HULLS.cruiser;
// the committee boat's rig in her frame (x starboard, y up from her waterline, z toward the bow; metres): the signal mast on the
// arch's crossbar, to starboard of the radome (x, z, its foot and top), the yard's height; deck: the finish's lamp on the crossbar to
// port (regatta/nightMarks.js); bow: the rode's foot at the stem
const ARCH_TOP = CRUISER_ARCH.y + 0.08;
export const COMMITTEE_RIG = Object.freeze({ x: 0.6, z: -CRUISER_ARCH.z, foot: ARCH_TOP, top: ARCH_TOP + 2.4, yard: ARCH_TOP + 2.0,
  deck: Object.freeze({ x: -0.6, y: ARCH_TOP + 0.12 }), bow: Object.freeze([0, hullAt(H, 0.02).ys + 0.04, H.L / 2 - 0.15]) });
// offM: the line's end off her hull (m, about her beam: clear of the line's 0.9 m pull toward the eye and its soft end, render/
// raceLines.js, and of the finish pillar's 1.4 m core, render/waymark.js, so neither reads inside her from the race camera astern); aftM: her swim platform and sterndrive past the transom;
// glowM: the start's post on her masthead, from glow0M over the mast's top (0: the glow sits on its tip), glowM tall
export const END = Object.freeze({ offM: 3, aftM: 0.7, glow0M: 0, glowM: 2.4 });

// her half beam (m) at z along her (z toward the bow; 0 past her ends)
export function committeeHalfBeam(z) {
  if (z > H.L / 2 || z < -H.L / 2 - END.aftM) return 0;
  return hullAt(H, Math.min(1, (H.L / 2 - z) / H.L)).hb;
}
const local = (at, yaw, x, z) => { const s = Math.sin(yaw), c = Math.cos(yaw), dx = x - at[0], dz = z - at[1]; return [dx * c + dz * s, dx * s - dz * c]; };
const world = (at, yaw, x, z) => { const s = Math.sin(yaw), c = Math.cos(yaw); return [at[0] + x * c + z * s, at[1] + x * s - z * c]; };

// the line's end: from her mark toward `toward` (the pin), the first point offM clear of her hull's plan (her beam at each station,
// her stem and her transom with its platform)
export function committeeEnd(at, toward, yaw = 0, offM = END.offM) {
  const len = Math.hypot(toward[0] - at[0], toward[1] - at[1]);
  if (!(len > 0)) return [at[0], at[1]];
  const [ux, uz] = local([0, 0], yaw, (toward[0] - at[0]) / len, (toward[1] - at[1]) / len);
  const step = 0.05, max = Math.min(len, H.L / 2 + END.aftM + offM + 1);
  let d = 0;
  for (; d < max; d += step) {
    const x = ux * d, z = uz * d, zs = [z - offM, z, z + offM];
    if (zs.every((q) => Math.abs(x) >= committeeHalfBeam(q) + offM) || z > H.L / 2 + offM || z < -H.L / 2 - END.aftM - offM) break;
  }
  return world(at, yaw, ux * d, uz * d);
}
// the signal mast's top
export function committeeMast(at, yaw = 0) {
  const [x, z] = world(at, yaw, COMMITTEE_RIG.x, COMMITTEE_RIG.z);
  return [x, COMMITTEE_RIG.top, z];
}
// inside her: under her sheer within her beam, or under her arch and coachroof (up to the arch's top) inside the sheer's plan
export function committeeInside(at, yaw, x, y, z) {
  const [lx, lz] = local(at, yaw, x, z), hb = committeeHalfBeam(lz);
  return hb > 0 && Math.abs(lx) < hb && y < ARCH_TOP && y > H.keel - 0.2;
}
