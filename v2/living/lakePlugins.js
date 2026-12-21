// The living lake's plug-ins (refactor round 3, Phase C step C2; the contract: engine/plugins.js). Each feature is one object
// here and one row per anchor in ORDER; boot() calls plugins.run(anchor) where it called the feature by hand before.
// ORDER is boot()'s order before the move, anchor by anchor (tests/plugins.test.mjs asserts it): a moved feature keeps its place
// between the hand-wired calls round it (the boat, the water, the sky), so the step and draw order is the same frame for frame.
//   create.<x>   where it is made (its pipelines declared there: the pipeline order unchanged)
//   attach       after the boat (its clocks, the boat's tick)
//   boat         the boat's tick (B.sea.addPost), in the order the posts were added
//   audio        the page's sound handed over (after the first frame's audio is made)
//   compute.water   the water-sim pass (after the wake's and Tessie's maps)
//   fill.boats / fill.living / fill.birds   the frame's CPU fill (records up), round the boat's update, Tessie's fill
//   night.lights the lit records (reduce: the count so far → the count after)
//   scene.*      the scene pass's draw slots (sceneDraw), each between the same hand-wired draws as before
//   sim.living   the living clock's step (after the camera, before the stage and Tessie)
//   prime.<x>    the data in before the first frame (capture, ?filmui=1, live: each plug-in's prime.paths)
//   stats.<x>    its keys in hook._stats at the same place
// Each row is one file in living/plugins/ (helpers two rows read: plugins/shared.js, plugins/lake.js); this file holds the list and ORDER.
// the draw slots' and fills' shared frame state: s = { race, uw } (sceneDraw), f = { eye, focal, race } (fill)
import { KAYAKS } from './plugins/kayaks.js';
import { TOUR } from './plugins/tour.js';
import { PADDLE } from './plugins/paddle.js';
import { POWER_BOATS } from './plugins/power.js';
import { HELI } from './plugins/heli.js';
import { CREW_ROW } from './plugins/crew.js';
import { TESSIE } from './plugins/tessie.js';
import { FIREWORKS } from './plugins/fireworks.js';
import { BIRDS } from './plugins/birds.js';
import { ANCHORED } from './plugins/anchored.js';
import { BUSY_LAKE } from './plugins/busy.js';
import { HERO_CONTACT_ROW } from './plugins/heroContact.js';
import { RIVAL_CONTACT_ROW } from './plugins/rivalContact.js';
import { SUN_RAYS } from './plugins/sunRays.js';
import { CREST_SPRAY_ROW } from './plugins/crestSpray.js';
import { GLIDER } from './plugins/glider.js';
export { CREW_ROW, TESSIE, FIREWORKS };
export { MOORED_KEEP } from './plugins/shared.js';

export const LAKE_PLUGINS = [KAYAKS, TOUR, PADDLE, POWER_BOATS, HELI, CREW_ROW, TESSIE, FIREWORKS, BIRDS, ANCHORED, BUSY_LAKE, HERO_CONTACT_ROW, RIVAL_CONTACT_ROW, SUN_RAYS, CREST_SPRAY_ROW, GLIDER];

export const ORDER = {
  'create.living': ['kayaks', 'tour', 'paddle', 'power', 'heli', 'crew', 'contact', 'rivals', 'sunRays', 'crestSpray'],
  'create.birds': ['birds'],
  'create.tessie': ['tessie'],
  'create.glider': ['glider'],
  'create.fireworks': ['fireworks'],
  'create.anchorage': ['anchored', 'busy'],
  boat: ['anchored', 'tour', 'busy', 'paddle', 'power', 'heli'],
  'boot.night': ['fireworks'],
  'boot.pipes': ['fireworks'],
  'pipes.held': ['glider'],
  'graph.post': ['fireworks', 'sunRays'],
  'compute.forest': ['fireworks'],
  'scene.depth': ['fireworks', 'sunRays'],
  'start.pose': ['fireworks'],
  attach: ['fireworks', 'kayaks', 'tessie', 'glider'],
  audio: ['kayaks', 'tessie', 'glider'],
  'audio.late': ['tour', 'power', 'heli'],
  'audio.prepare': ['birds'],
  music: ['birds'],
  'compute.water': ['tessie', 'tour', 'paddle', 'power', 'birds', 'crestSpray'],
  'fill.boats': ['anchored', 'busy', 'tour', 'paddle', 'power', 'heli', 'glider'],
  'fill.living': ['kayaks', 'crew', 'tessie', 'contact', 'rivals', 'sunRays', 'crestSpray'],
  'fill.birds': ['birds'],
  'night.lights': ['anchored', 'power', 'tour', 'paddle', 'heli'],
  'scene.solid': ['kayaks', 'crew', 'tessie'],
  'scene.solid2': ['birds', 'fireworks', 'heli', 'glider'],
  'scene.solid3': ['tour', 'paddle', 'power'],
  'scene.water': ['contact', 'rivals', 'kayaks', 'birds', 'tour', 'paddle', 'power'],
  'scene.mirror': ['heli', 'kayaks', 'tessie'],
  'scene.light': ['fireworks'],
  'scene.clear': ['tour', 'heli', 'crestSpray', 'glider'],
  'sim.living': ['kayaks', 'crew', 'heli'],
  'sim.tessie': ['tessie'],
  'camera.cruise': ['fireworks'],
  'camera.race': ['fireworks'],
  'camera.sail': ['heli'],
  'race.salute': ['fireworks'],
  'show.t': ['fireworks'],
  'show.places': ['fireworks'],
  'sim.show': ['fireworks'],
  'post.bloom': ['fireworks'],
  'prime.terrain': ['birds'],
  'prime.boat': ['kayaks', 'tour', 'crew'],
  'prime.tessie': ['tessie'],
  'prime.glider': ['glider'],
  'prime.show': ['fireworks'],
  'stats.living': ['kayaks', 'crew'],
  'stats.tessie': ['tessie'],
  'stats.birds': ['birds'],
  'stats.show': ['fireworks'],
  'stats.lake': ['anchored', 'busy', 'tour', 'paddle', 'power', 'heli', 'sunRays', 'glider'],
};
