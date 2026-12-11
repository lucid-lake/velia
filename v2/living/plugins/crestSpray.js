// The crests' storm spray's row of the plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createCrestSpray } from '../../render/crestSpray.js';
import { crestSprayWeight, crestSprayLevel } from '../../sim/crestSpray.js';
import { reducedNow } from '../../sim/steadyCamera.js';

// the spray blown off a storm's breaking crests (render/crestSpray.js): a desktop and a tablet (src/core/features.js
// crestSpray) whose water keeps the foam map the caps are drawn from (waterDetail), its pipelines in the storm's group; made
// with the living lake, its weight and level filled each frame after the sea's wind is set (the wind its caps are built
// from), its throws in the water-sim pass after the foam map, drawn with the blended draws after the water (scene.clear);
// none under the water, none while the water draws its lite path, none under Reduced Motion (a live page; captures keep it)
export const CREST_SPRAY_ROW = {
  id: 'crestSpray', group: 'storm', createAt: 'living',
  on: (c) => c.feature('crestSpray').on && !!c.water.foamMap,
  create: (c) => createCrestSpray({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky,
    terrainBGL: c.terrain.hbgl, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, disp: c.water.disp, foamMap: c.water.foamMap }),
  at: {
    'fill.living': (s, c) => {
      const w = c.storm.weather;
      const level = crestSprayLevel({ reduced: !c.P.headless && reducedNow(), lite: c.water.look.lite, flag: c.flags.crestspray });
      s.update({ weight: crestSprayWeight(c.water.sea?.speedMs ?? 0, w.on * w.front[3]), level });
    },
    'compute.water': (s, c, pass, cc) => { if (c.PG.storm) s.toss(pass, cc, c.water.bindFrame, c.terrain.heightsBindGroup); },
    'scene.clear': (s, c, pass, cc, st) => { if (!st.uw && c.L.water && c.PG.storm) s.draw(pass, cc); },
  },
  hook: (s) => ({ crestSpray: s }),
};
