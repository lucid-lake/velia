// The air scenes: fixed views from the air, each a start, an hour and a scripted flight path, opened by ?airscene=<id>. They are the
// air golden frames (v2/golden/frames.json v2-air-*) and the budget harness's paths (tools/air-budget.mjs): one URL, the same frames,
// so a from-above layer's look and its frame cost are judged on the same scene. Loaded only on a page with ?airscene= (living/plugins/glider.js).
//   AIR_SCENES[id]   { birth, hour, at: [x, z] (the ground the view starts on), headingDeg, aglM (the eye over that ground), pitchDeg
//                    (the view down from level), speedMs (the path's ground speed), fovDeg, why }
//   airQuery(id)     the scene's URL query (the start, the hour, the weather and the wind pinned, ?airscene=id)
//   airPose(scene, t, groundAt) → { eye, target, craft: { x, y, z, heading } }   the path at t s: a level line along the heading at
//                    the eye's height over the view's ground; the craft ahead of the eye and a little under the view's axis (a chase
//                    view's framing), flying the same line
//   flyScene(thing, scene, { groundAt, enter, card }) → the played thing with the path on it: its step places the craft on the path
//                    and its camera is the path's eye, once it flies; until then it asks enter() each step the card is down. .air: { id, t, flying }
export const AIR_SCENES = Object.freeze({
  forest: Object.freeze({ birth: 'ski-run', hour: 19, at: Object.freeze([14826, 1707]), headingDeg: 120, aglM: 100, pitchDeg: 32, speedMs: 14, fovDeg: 55,
    why: 'the forest from 100 m, oblique, at golden hour: the dense pines on the slope above South Lake Tahoe' }),
  lake: Object.freeze({ birth: 'fannette', hour: 12.5, at: Object.freeze([-1350, -9050]), headingDeg: 0, aglM: 800, pitchDeg: 40, speedMs: 20, fovDeg: 55,
    why: 'the lake from 800 m at noon, looking north down the west shelf' }),
  emerald: Object.freeze({ birth: 'fannette', hour: 18.75, at: Object.freeze([700, -500]), headingDeg: 235, aglM: 300, pitchDeg: 30, speedMs: 16, fovDeg: 55,
    why: 'Emerald Bay from 300 m at golden hour, toward Fannette Island and the bay\'s mouth' }),
  // a path through a thermal cumulus (the near cloud march's scene): from 350 m under the base, 1.15 km short of the strongest cloud of the
  // 13:00 sky, climbing 14 m/s at 25 m/s along it: under the base, into the edge, through the middle (45 s), the level view ahead
  cumulus: Object.freeze({ birth: 'fannette', hour: 13, from: Object.freeze([-434, 800, 214]), climbMs: 14, headingDeg: 0, pitchDeg: 0, speedMs: 25, fovDeg: 55,
    why: 'a thermal cumulus over the lake at noon, flown under, into and through' }),
  town: Object.freeze({ birth: 'ski-run', hour: 15, at: Object.freeze([13300, -700]), headingDeg: 135, aglM: 600, pitchDeg: 28, speedMs: 20, fovDeg: 55,
    why: 'South Lake Tahoe and Stateline from 600 m in the afternoon, toward the casinos and Heavenly' }),
  meadow: Object.freeze({ birth: 'ski-run', hour: 15, at: Object.freeze([9300, 2300]), headingDeg: 0, aglM: 150, pitchDeg: 25, speedMs: 14, fovDeg: 55,
    why: 'the Upper Truckee marsh from 150 m in the afternoon, north over the meadow to the lake: the meadows\' ground layer' }),
  // the sunset's two views from 450 m over the lake off Emerald Bay, a quarter of an hour before the sun sets (azimuth 298 deg): into the
  // sun over the bay and the Sierra crest, and away from it over the open lake to the east shore's peaks
  sunset: Object.freeze({ birth: 'fannette', hour: 20.25, from: Object.freeze([12500, 600, -8500]), headingDeg: 298, pitchDeg: 2, speedMs: 14, fovDeg: 55,
    why: 'the low sun over Emerald Bay and the Sierra crest: the horizon\'s colour, the lit cloud bases, the glitter path' }),
  alpenglow: Object.freeze({ birth: 'fannette', hour: 20.25, from: Object.freeze([9000, 450, -9000]), headingDeg: 80, pitchDeg: 2, speedMs: 14, fovDeg: 55,
    why: 'away from the low sun, over the open lake: the last light on the east shore\'s peaks and the sky over them' }),
  // the film's look up at the evening's high deck: 25 deg up, left of the sun's bearing, the deck over half the frame and the glider under it
  deck: Object.freeze({ birth: 'fannette', hour: 20.25, from: Object.freeze([12000, 600, -8200]), headingDeg: 255, pitchDeg: -25, speedMs: 14, fovDeg: 55,
    why: 'up at the high deck a quarter of an hour before the sunset: its slate cells and their lit gold edges, drifting over the glider' }),
});
export const AIR_CRAFT = Object.freeze({ aheadM: 30, underDeg: 8 });   // the craft in the view: 30 m ahead, 8° under the view's axis

// A scenic circuit, separate from the nine straight benchmark paths.
const MINDEN = Object.freeze({ birth: 'zephyr-cove', hour: 8.2, at: Object.freeze([30248, -5050]),
  headingDeg: 326, aglM: 290, pitchDeg: 14.9, speedMs: 26, fovDeg: 48, craft: 'sailplane' });
export const airScene = (id) => id === 'minden' ? MINDEN : Object.hasOwn(AIR_SCENES, id) ? AIR_SCENES[id] : null;
export const airQuery = (id) => { const s = airScene(id); return s ? `airscene=${id}&birth=${s.birth}&hour=${s.hour}&weather=fair&wind=2&wlook=clear&seed=1` : null; };

const DEG = Math.PI / 180;
// Hold the camera off the port quarter as the sailplane turns left.
function circuit(s, t, groundAt) {
  const h = s.headingDeg * DEG, p = s.pitchDeg * DEG, bank = -0.24, run = 20;
  const rate = 9.81 * Math.tan(bank) / s.speedMs, radius = s.speedMs / rate;
  const start = h - 0.92, heading = start + rate * t, view = h + rate * t;
  const back = s.aglM / Math.tan(p) - run;
  const x = s.at[0] - Math.sin(h) * back + radius * (Math.cos(start) - Math.cos(heading));
  const z = s.at[1] + Math.cos(h) * back + radius * (Math.sin(start) - Math.sin(heading));
  const y = groundAt(...s.at) + s.aglM, fx = Math.sin(view), fz = -Math.cos(view);
  const eye = [x - fx * run, y, z - fz * run];
  const target = [eye[0] + fx * Math.cos(p) * 100, y - Math.sin(p) * 100, eye[2] + fz * Math.cos(p) * 100];
  return { eye, target, craft: { x, y: y - run * Math.tan(p + 5.6 * DEG), z, heading, bank } };
}

export function airPose(s, t, groundAt) {
  if (s === MINDEN) return circuit(s, t, groundAt);
  const h = s.headingDeg * DEG, fx = Math.sin(h), fz = -Math.cos(h), p = s.pitchDeg * DEG;
  let eye, y;
  if (s.from) { y = s.from[1] + (s.climbMs ?? 0) * t; eye = [s.from[0] + fx * s.speedMs * t, y, s.from[2] + fz * s.speedMs * t]; }   // a path from a start (climbing)
  else { const g = Math.max(0, groundAt(s.at[0], s.at[1])), back = s.aglM / Math.tan(p) - s.speedMs * t; y = g + s.aglM; eye = [s.at[0] - fx * back, y, s.at[1] - fz * back]; }
  const target = [eye[0] + fx * Math.cos(p) * 100, y - Math.sin(p) * 100, eye[2] + fz * Math.cos(p) * 100];
  const d = (s.pitchDeg + AIR_CRAFT.underDeg) * DEG, run = AIR_CRAFT.aheadM;
  return { eye, target, craft: { x: eye[0] + fx * run, y: y - run * Math.tan(d), z: eye[2] + fz * run, heading: h } };
}

export function flyScene(thing, scene, { id, groundAt, enter, card = () => false }) {
  const air = { id, t: 0, flying: false };
  let asked = false;
  const step = (dt) => {
    if (!thing.active && !thing.entering && !asked && !card()) { asked = true; Promise.resolve(enter()).then((r) => { if (!r?.ok) asked = false; }, () => { asked = false; }); }
    if (thing.active && thing.craft) {
      if (air.flying) air.t += dt;
      air.flying = true;
      thing.place(airPose(scene, air.t, groundAt).craft);
    }
    thing.step(dt);
  };
  const camera = (dt, c, orbit) => {
    const out = thing.camera(dt, c, orbit);
    if (!air.flying || !thing.active) return out;
    const P = airPose(scene, air.t, groundAt), eye = { ...out, pos: P.eye, target: P.target, up: [0, 1, 0], fov: scene.fovDeg, near: 0.5 };
    thing.seeFrom?.(eye);   // the frame's eye is the path's: the motes and the gusts round it, not round the hidden view's
    return eye;
  };
  return new Proxy(thing, { get: (o, k) => (k === 'step' ? step : k === 'camera' ? camera : k === 'air' ? air : Reflect.get(o, k)) });
}
