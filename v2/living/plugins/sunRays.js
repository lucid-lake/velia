// The sun's rays' row of the plug-in list (living/lakePlugins.js holds the list and ORDER; the pass: render/sunRays.js).
import { createSunRays, raysStrength, raysLow } from '../../render/sunRays.js';
import { UNDER_STATE } from '../../render/underState.js';

// desktop and tablet (src/core/features.js sunRays; ?rays= scales them, 0 builds none): three pipelines in the post group, its pass after the
// scene (graph.post: the march, the blur, the add), the scene's depth kept while it draws, its strength set in the frame's fill from
// the sun's height and the storm's clearing; none while the eye is under the water
export const SUN_RAYS = {
  id: 'sunRays', group: 'post', createAt: 'living', statsAt: 'lake',
  on: (c) => c.feature('sunRays').on,
  create: (c) => createSunRays({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, sky: c.sky, frameStruct: c.frameStruct, hdrFormat: c.hdrTarget.format }),
  at: {
    'graph.post': (r, c, graph, { frameBG, offsets }) => graph.addPass({ name: 'sun-rays', kind: 'custom', encode(enc, ctx, cc, ts) {
      if (UNDER_STATE.on) return false;
      const done = r.encode(enc, { targets: graph.targets, msaa: graph.msaa, ts, frameBG: { bg: frameBG, offset: offsets()[0] } });
      if (done) cc.calls += 3;
      return done;
    } }),
    'scene.depth': (r) => !UNDER_STATE.on && r.wantsDepth(),
    'fill.living': (r, c, f) => {
      const w = c.storm.weather, elevDeg = c.sunNow.elevDeg;
      r.update({ strength: raysStrength({ elevDeg, deckOn: c.flags.clouds !== false, storm: w.on, rain: w.rain ?? 0, gold: w.gold ?? 0, k: c.flags.rays, eyeM: f.eye[1] }), low: raysLow(elevDeg) });
    },
  },
  stats: (r) => ({ sunRays: r ? { ...r.stats } : null }),
  hook: (r) => ({ sunRays: () => (r ? { ...r.stats } : null) }),   // this frame's strength and the frames drawn; null: not built
};
