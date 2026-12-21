// The helicopters' row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createHeliPlugin } from '../helicopters.js';
import { createSun } from '../../sim/sun.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

// the sightseeing helicopters (living/helicopters.js): two R44s on the real tours' routes, the first pass shifted to the player's
// start; opaque bodies with the birds (scene.solid2), the rotors' blended discs after the sky (scene.clear), their nav lights, their
// sound on the page's; on the living clock (real seconds); none in a race. A capture or an automated browser: only with ?heli=
// sunset on the map's day (the sun's centre 0.83° under the horizon), searched once: the sunset flight's take-off is 30 min before it
let heliSunsetH = null;
const heliSunset = () => { if (heliSunsetH == null) { const sun = createSun(); let lo = 17, hi = 23; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (sun.sunAt(m).elevDeg > -0.83) lo = m; else hi = m; } heliSunsetH = (lo + hi) / 2; } return heliSunsetH; };
const heliCardUp = () => { const r = globalThis.document?.getElementById?.('lk-load'); return !!r && r.dataset.state !== 'gone'; };
// the player's start for the first pass: where the boat is and the way the camera will look (a berth: toward the open lake, where the
// harbour pilot takes her), the sails' side of the frame (the wind over the starboard side: the sails to port, the frame's left)
const heliBirth = (c, first, out = false) => {
  // The swimming camera follows the nose, often 150 m from the sailboat.
  // Use that sight line for the opening tour. No sail covers this frame.
  if (c.player?.as === 'tessie') {
    const p = c.player.pose();
    if (p && p.depth <= 1) return { x: p.x, z: p.z, headingDeg: p.heading * 180 / Math.PI,
      speed: .5, berth: false, sailSide: 0, swimming: true };
    return null;
  }
  const s = c.B?.state; if (!s) return null;
  const sp = first && c.sailBirth ? c.startPose : null, x = sp ? sp.x : s.x, z = sp ? sp.z : s.z;
  const berth = !out && !!(c.B?.sea?.berthed ?? sp?.berth), lake = CURRENT_WATERS.terrain?.lakeCentre ?? [x, z - 1000];
  const hd = berth ? Math.atan2(lake[0] - x, -(lake[1] - z)) * 180 / Math.PI : sp ? sp.headingDeg ?? 0 : (s.heading ?? 0) * 180 / Math.PI;
  const wd = c.windField?.sample?.(x, z, 0)?.dirDeg;
  const sailSide = !berth && Number.isFinite(wd) ? ((((wd - hd + 540) % 360) - 180) > 0 ? -1 : 1) : 0;
  const speed = berth ? null : Math.max(0, Math.hypot(s.u ?? 0, s.v ?? 0) || (sp?.speed ?? 0));   // m/s along her heading (the eye's drift)
  return { x, z, headingDeg: hd, berth, sailSide, speed };
};
export const HELI = {
  id: 'heli', group: 'boatfx', createAt: 'living', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('helicopters').tier !== 'off' && (c.flags.heli != null || !globalThis.navigator?.webdriver),
  create: (c) => createHeliPlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, flags: c.flags, tier: c.feature('helicopters').tier }),
  at: {
    boat: (h, c) => {
      const { B } = c;
      if (!B) return;
      const s = B.state, boat = { x: s.x, z: s.z, headingDeg: (s.heading ?? 0) * 180 / Math.PI };
      h.attach({ groundAt: (x, z) => c.terrain.field.height(x, z), hour: c.clock.hour, seed: c.P.seed, birth: heliBirth(c, true), boat, sunsetH: heliSunset(), birthNow: (out = false) => heliBirth(c, false, out) });
    },
    'audio.late': (h, c, audio) => h.setAudio(audio),
    'camera.sail': (h, c, pose, dt, input) => h.look(dt, pose, input),   // the look up at a passing helicopter (Sail's follow camera)
    'fill.boats': (h, c, f) => h.fill(f.eye, f.sun.elevDeg, { race: f.race, view: f.view, launch: c.plugins.get('crew')?.launch }),
    'night.lights': (h, c, n, out, o) => (o.on && !c.regatta?.on ? n + h.lights(out, n * 8, { sunElevDeg: o.sunElevDeg }) : n),
    'scene.solid2': (h, c, pass, cc, s) => { if (!s.race && !s.uw && c.PG.boatfx) h.draw(pass, cc); },
    'scene.mirror': (h, c, pass, cc, s) => { if (c.L.water && !s.race && !s.uw && c.PG.boatfx) h.drawMirror(pass, cc); },
    'scene.clear': (h, c, pass, cc, s) => { if (!s.race && !s.uw && c.PG.boatfx) h.drawRotors(pass, cc); },
    // held while the menu card is up (the scene is behind the chart: the first pass counts from the player's first look), then
    // placed again for where and when the player sets out
    'sim.living': (h, c, dt) => {
      if (!c.P.headless && heliCardUp()) { h.hold(); return; }
      const s = c.player?.as === 'tessie' ? c.player.pose() : c.B?.state;
      h.traffic?.step(c, dt);
      h.post(dt, { hour: c.clock.hour, rate: (c.clock.rate ?? 0) * (c.P.speed ?? 1), player: s ? { x: s.x, z: s.z, heading: s.heading ?? 0 } : null });
    },
  },
  stats: (h) => ({ heli: h?.stats() ?? null }),
  hook: (h) => ({ heli: h }),
};
