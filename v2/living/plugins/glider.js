// The glider's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER): wiring only, so a page that
// never flies loads none of its files. Its chunk (living/gliderPlay.js: the player and the wing's drawing) is fetched by the activity
// switch on the first pick and its pipelines are built then, in their own group 'glider' (after the first frame: a late group the
// registry builds paced); a page without the deferred build (a capture) loads the chunk and builds them with the load.
//   create.glider   the side record (the drawing made here only on a capture's load)
//   attach          the recipe the switch makes the player by (activities.maker), added to the played seam as 'glider'
//   pipes.held      a load whose compiles hold the page's thread: the chunk and the group built under the home card
//   audio           the page's sound door, kept for the crash's voices
//   fill.boats      the hill launches' and the airfield's windsocks flown (their props added to the landmarks with the first glider made); the lake's wakes from above
//   scene.solid2    the wing and its pilot, opaque, with the birds and the helicopters
//   scene.clear     the wing's shadow on the ground, its wires, the motes at thermal bases (blended, after the sky); a course's gates
//                   or free flight's start rings;
//                   the wingtip smoke's trails
//   towns.loadLand  the towns' land-use map, fetched with the first glider made and at each entry (the air pack's; a phone has none);
//                   towns.dropLand as air mode is left (its GPU buffer back)
//   ground.loadDrape the air drape (render/ground.js: the real aerial photo from the air, a desktop's) at each entry, ground.steerDrape
//                   each frame (its windows follow the flight), ground.dropDrape as
//                   air mode is left (its array back)
//   farMove         a course over another start's detail level (its row's birth: Runway 18 over South Lake from Emerald Bay) reloads
//                   the page into that start, the glider carried and the course flown there (main.js farMove)
//   landmarks       the airfield's gliding club (render/airfieldParts.js), added to the landmarks' parts at a launch (hook.airfield: its stats)
//   prime.glider    a capture with ?airscene=<id> (living/airScene.js): the glider entered and flying the scene's path before the first frame
// The chunk is the air pack (living/airPack.js: its import retried on a dropped line); a glider pick shows the pack's loading screen
// in the veil (ui/airLoading.js) until the glider flies, and air mode left gives the wing's GPU buffers back (render/glider.js free).
import { createSun } from '../../sim/sun.js';
import { reducedNow } from '../../sim/steadyCamera.js';
import { regionNamesOf, gliderSitesOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { levelKeyOfBirth } from '../../terrain/region.js';
import { pageSettings } from '../../ui/settingsStore.js';
import { proWanted } from '../../ui/modeSwitch.js';
import { cardUp } from '../../ui/cardUp.js';
import { loadAirPack, groupBuilt, PACK } from '../airPack.js';
import { createAirLoading } from '../../ui/airLoading.js';
import { lakeVessels, createWakeTracks } from '../farWakes.js';
import { AIR_WATER } from '../../render/waterAir.js';
import { COURSES, medalOf } from '../../sim/flightCourses.js';
import { COURSE_KINDS } from '../../ui/chart/panelPlates.js';
import { bestKey } from '../../ui/gliderGame.js';
import { flightOf } from '../../ui/crafts.js';

// the first standard-mapping gamepad (the glider polls it while you fly), or null
const firstPad = () => { for (const g of globalThis.navigator?.getGamepads?.() ?? []) if (g?.connected && g.mapping === 'standard') return g; return null; };
// the wing's drawing in its group; on a live page the group is released (built paced) and `ready` set when it is whole
function makeRender(c, side) {
  side.render = c.inGroup('glider', () => side.mod.createGliderRender({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat,
    kayakRender: c.plugins.get('kayaks')?.render ?? null,   // the pilot is the kayakers' figure (none where the kayaks are off: the pilot's stand-in)
    height: (x, z) => c.terrain.field.height(x, z), sun: () => c.sunNow }));   // the ground and the sun for the wing's shadow and the pilot's shade
  // the course's world cues (render/gates.js), in the same group: drawn only during a course
  side.gates = c.inGroup('glider', () => side.mod.createGates({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, hdrTarget: c.hdrTarget, msaa: c.P.msaa,
    depthFormat: c.depthFormat, height: (x, z) => c.terrain.field.height(x, z) }));
  // the wingtip smoke (render/wingSmoke.js), in the same group: drawn while a trail hangs in the air
  side.smoke = c.inGroup('glider', () => side.mod.createWingSmoke({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, hdrTarget: c.hdrTarget,
    msaa: c.P.msaa, depthFormat: c.depthFormat }));
  if (!c.pipesDefer) { side.ready = true; return; }
  c.reg.release('glider').then(() => { side.ready = true; }, (e) => c.errors.push(`glider pipelines: ${e?.message ?? e}`));
}
// the loading screen's courses: each one's medal in the craft it is flown in (the craft picked, else its first) and the flight picked
function courseList(c) {
  const st = pageSettings(), pick = st.get('glider'), bests = st.get('gliderBests') ?? {}, flight = flightOf(c.feature('pro').on && proWanted(c.flags, st));
  return COURSES.map((k) => {
    const craft = k.crafts.includes(pick) ? pick : k.crafts[0];
    return { name: k.name, kind: COURSE_KINDS[k.type], medal: medalOf(k, craft, bests[bestKey(k.id, craft, flight)] ?? null), on: st.get('gliderCourse') === k.id };
  });
}
// where the air pack's load stands (the loading screen's phase): the chunk, the wing's compiles, the trees and the launch; null once it flies
function airPhase(g, c) {
  if (!g.mod) return { stage: 'fetch', retry: PACK.retrying };
  if (!g.ready || !g.play) return { stage: 'build', ...groupBuilt(c.reg, 'glider') };
  if (g.play.entering) return { stage: 'trees' };
  return g.play.active && g.play.craft ? null : { stage: 'launch' };
}
// the airfield's gliding club for a launch: made once a runway and a kind of launch (a winch launch: the truck at the runway's far
// end; any other: the truck parked in the yard), into the landmarks' own pipeline
function airfieldOn(g, c, line, winch) {
  const lm = c.hook.landmarks, key = winch ? line.id : 'parked';
  if (!lm || !g.mod || g.fieldFor === key) return;
  g.fieldFor = key;
  try { c.hook.airfield = lm.addParts(g.mod.airfieldParts({ line, winch, height: (x, z) => c.terrain.field.height(x, z), glb: g.mod.craftBytes('sailplane') }).parts, { key: 'airfield', cast: true }); }
  catch (e) { c.errors.push(`airfield: ${e?.message ?? e}`); }
}
// ?airscene=<id>: the scene's module, once (null on every other page)
const sceneOf = (c) => (c.flags.airscene ? import('../airScene.js').then((m) => (m.AIR_SCENES[c.flags.airscene] ? m : null)) : null);

export const GLIDER = {
  id: 'glider', group: 'glider', createAt: 'glider', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('playGlider').on,
  load: (c) => (c.pipesDefer ? null : loadAirPack()),
  create: (c, mod) => { const side = { mod: mod ?? null, launch: null, render: null, gates: null, smoke: null, ready: false, play: null, audio: null, screen: null, scene: sceneOf(c) }; if (mod) makeRender(c, side); return side; },
  prime: { stage: 'glider', paths: ['capture'], run: async (g, c) => {
    const S = await g.scene;
    if (!S || !c.activities) return;
    await c.activities.load('glider');
    await c.towns?.loadLand(); while (c.towns?.queued) c.towns.pump(Infinity);   // the land-use map whole before the first frame
    const gr = c.hook?.ground; await gr?.loadDrape(c.eye); while (gr?.queued) gr.pump(Infinity);   // and the air drape
    // the scene's step asks for the entry; the trees read back, then the launch's cut: stepped here until the path flies
    for (let i = 0; i < 600 && !g.play?.air?.flying; i++) { g.play.step(1 / 60); await new Promise((ok) => setTimeout(ok, 16)); }
    const at = g.play?.stats?.().craft;   // the drape's windows round the flight's own place, whole before the first frame
    if (at) { await gr?.loadDrape([at.x, at.y, at.z]); while (gr?.queued) gr.pump(Infinity); }
  } },
  at: {
    // the lake's boats' wakes from above (render/farWake.js): recorded and drawn only while the eye is high; dropped as it comes down
    'fill.boats': (g, c, f) => {
      g.launch?.update(c.B?.t ?? c.clock.t);   // the hill launches' and the airfield's windsocks flown from the wind's clock
      if (f.eye[1] <= AIR_WATER.eye[0]) { if (g.wakes) { g.wakes.clear(); c.water.farWake.off(); } return; }
      g.wakes ??= createWakeTracks({ depthAt: (x, z) => -c.terrain.field.height(x, z) });
      g.wakes.update(lakeVessels(c.plugins, g.vessels ??= [], c.B?.state), c.clock.t);
      c.water.farWake.put(g.wakes.nearest(f.eye[0], f.eye[2]), c.clock.t);
    },
    attach: (g, c) => {
      if (!c.B || !c.activities?.maker) return;
      const sun = createSun(), towns = regionNamesOf(CURRENT_WATERS), sites = gliderSitesOf(CURRENT_WATERS);
      if (!c.P.headless) { g.screen = createAirLoading({ host: () => c.sea?.hooks?.layer ?? null, phase: () => airPhase(g, c), courses: () => courseList(c) }); c.activities.covered('glider', () => g.screen.start()); }
      c.activities.maker('glider', (mod) => {
        g.mod ??= mod;
        c.towns?.loadLand();   // the air pack's land-use map (the towns' streets, paving and roofs; render/towns.js)
        if (!g.render) makeRender(c, g);
        // the hill launches' props (render/launchSite.js), added once to the landmarks' drawing; they stay for the page's life
        g.launch ??= c.landmarks ? mod.createLaunchProps({ landmarks: c.landmarks, height: (x, z) => c.terrain.field.height(x, z), ramps: sites.hills.flatMap((h) => h.ramps), wind: c.windField }) : null;
        g.play = mod.createGliderPlayer({ B: c.B, height: (x, z) => c.terrain.field.height(x, z), windField: c.windField, windT: () => c.B?.t ?? c.clock.t,
          aloft: () => c.weatherWind?.aloft ?? null, wave: () => c.weatherWind?.wave ?? 0, waveDay: () => !!c.weatherWind?.waveDay, hour: () => c.clock.hour, glideHour: (h, s) => c.clock.glide(h, s), sunAt: (h) => sun.sunAt(h), towns, sites, seed: c.P.seed,
          render: () => (g.ready ? g.render : null), veil: (op, s) => c.sea?.hooks?.veil?.(op, s), dark: () => !!c.sea?.hooks?.dark?.(), services: () => c.m4?.ui?.services ?? null, reduced: () => reducedNow(),
          headless: !!c.P.headless, film: c.flags.filmcam === true, aspect: () => c.canvas.width / Math.max(1, c.canvas.height), screenH: () => c.canvas.height, birds: () => c.plugins.get('birds')?.sim ?? null, heli: () => c.plugins.get('heli') ?? null,
          openMenu: () => c.m4?.front?.home?.open?.(), card: c.P.headless ? () => false : cardUp, wheelOpen: () => !!c.activities.open, played: () => c.player.as,
          touch: () => c.feature('gliderTouch').on, pad: firstPad, craft: () => pageSettings().get('glider'), setCraft: (id) => pageSettings().set('glider', id),
          // the course picked on the menu card ('' free flight; a fixed air scene flies its free air, whatever the last pick), the courses'
          // bests on this device (ui/gliderGame.js bestKey), the cues
          course: () => (c.flags.airscene ? '' : pageSettings().get('gliderCourse')), setCourse: (id) => pageSettings().set('gliderCourse', id),
          bests: () => pageSettings().get('gliderBests'), saveBest: (k, v) => { const st = pageSettings(); st.set('gliderBests', { ...st.get('gliderBests'), [k]: v }); },
          gates: () => (g.ready ? g.gates : null),
          // the wingtip smoke's drawing and the G key's choice (off until a player turns it on, in a course too), kept on this device
          smoke: () => (g.ready ? g.smoke : null), smokePick: () => pageSettings().get('gliderSmoke'), setSmoke: (v) => pageSettings().set('gliderSmoke', !!v),
          ranOnce: () => pageSettings().get('launchRun'), setRan: (v) => pageSettings().set('launchRun', !!v),   // the hill launch's run seen once
          winchedOnce: () => pageSettings().get('launchWinch'), setWinched: (v) => pageSettings().set('launchWinch', !!v),   // the winch launch seen once
          // the airfield's gliding club, its winch truck at the runway's far end for a winch launch (render/airfieldParts.js), drawn with the landmarks
          airfield: (line, winch) => airfieldOn(g, c, line, winch),
          pro: () => c.feature('pro').on && proWanted(c.flags, pageSettings()),   // PRO (?pro, else Setup's proMode; no phone has it): the real polar, else the arcade
          farCourse: (k) => !!c.farMove?.(k.birth),
          // a course flown on the level loaded has its start ring in free flight (none in a fixed air scene's view)
          courseHere: (k) => !c.flags.airscene && levelKeyOfBirth(CURRENT_WATERS, k.birth) === c.levelKey,
          forest: () => c.forest ?? null, roofAt: (x, z) => c.buildings?.roofAt?.(x, z) ?? -Infinity, audio: () => g.audio ?? null, gusts: () => c.terrain.gust ?? null,
          startCarried: () => (c.hook.pickCarried?.as === 'glider' ? c.hook.pickCarried.pick : null) });
        if (g.air) {   // ?airscene=: the scene's path on the player
          g.play = g.air.flyScene(g.play, g.air.scene, { id: c.flags.airscene, groundAt: (x, z) => c.terrain.field.height(x, z),
            enter: () => c.activities.enter('glider', { entry: 'swap' }), card: c.P.headless ? () => false : cardUp });
        }
        return g.play;
      });
      // ?airscene=<id> on a live page: the pack fetched at once, and the glider entered as the card goes (the scene's step asks)
      g.scene?.then((m) => { if (!m) return; g.air = { flyScene: m.flyScene, scene: m.AIR_SCENES[c.flags.airscene] }; if (!c.P.headless) c.activities.load('glider'); });
    },
    audio: (g, c, audio) => { g.audio = audio; },   // the page's sound door: the crash's voices (audio/gliderCrashSound.js)
    // a held-compiler load (main.js): the wing's chunk and pipelines now, under the home card, so the first pick compiles nothing
    'pipes.held': (g, c) => { if (!g || g.render || !c.pipesDefer) return; (g.mod ? Promise.resolve(g.mod) : loadAirPack()).then((m) => { g.mod ??= m; if (!g.render) makeRender(c, g); }, (e) => c.errors.push(`glider chunk: ${e?.message ?? e}`)); },
    'scene.solid2': (g, c, pass, cc, s) => {
      const air = !!(g.play?.active || g.play?.entering);
      if (air !== !!g.inAir) { g.inAir = air; if (air) { c.towns?.loadLand(); c.hook?.ground?.loadDrape(c.eye); } else { c.towns?.dropLand(); c.hook?.ground?.dropDrape(); } }   // the land-use map and the air drape while in air mode only
      if (air) c.hook?.ground?.steerDrape(c.eye, c.clock.t);   // the drape's windows after the flight
      if (c.L.glider && !s.race && !s.uw && g.ready && g.play?.active) g.render.drawSolid(pass, cc);
      else if (g.render?.live && !g.play?.active && !g.play?.entering) { g.render.free(); g.smoke?.free(); g.gates?.free(); }   // air mode left: the wing's, smoke's, gates' buffers back
    },
    'scene.clear': (g, c, pass, cc, s) => { if (c.L.glider && !s.race && !s.uw && g.ready && g.play?.active) { g.render.drawClear(pass, cc); g.gates?.draw(pass, cc); if (c.L.smoke) g.smoke?.draw(pass, cc); } },
  },
  // the flight's (its launch: where it started), the drawing's (its craft, level, lines) and the hill launches' props' (launchProps)
  stats: (g) => ({ glider: g?.play ? { ...g.play.stats(), render: g.render?.stats ?? null, launchProps: g.launch?.stats ?? null } : null }),
  // glider: the player once made (null before the first pick); gliderLoad(): fetch and make it (the page tests, the captures)
  // airLoading: the pack's loading screen (shown, its line, the bar's share); air: the ?airscene= scene's path ({ id, t, flying }) or null
  hook: (g, c) => ({ glider: g?.play ?? null, launchProps: () => g?.launch ?? null, gliderLoad: async () => { if (!g) return null; if (!g.play) await c.activities?.load?.('glider'); return g.play ?? null; },
    airLoading: () => g?.screen?.stats() ?? null, air: () => g?.play?.air ?? null }),
};
