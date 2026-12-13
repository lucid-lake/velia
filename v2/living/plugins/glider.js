// The glider's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER): wiring only, so a page that
// never flies loads none of its files. Its chunk (living/gliderPlay.js: the player and the wing's drawing) is fetched by the activity
// switch on the first pick and its pipelines are built then, in their own group 'glider' (after the first frame: a late group the
// registry builds paced); a page without the deferred build (a capture) loads the chunk and builds them with the load.
//   create.glider   the side record (the drawing made here only on a capture's load)
//   attach          the recipe the switch makes the player by (activities.maker), added to the played seam as 'glider'
//   pipes.held      a load whose compiles hold the page's thread: the chunk and the group built under the home card
//   audio           the page's sound door, kept for the crash's voices
//   scene.solid2    the wing and its pilot, opaque, with the birds and the helicopters
//   scene.clear     the wing's shadow on the ground, its wires, the motes at thermal bases (blended, after the sky); a course's gates
import { createSun } from '../../sim/sun.js';
import { reducedNow } from '../../sim/steadyCamera.js';
import { regionNamesOf, gliderSitesOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { pageSettings } from '../../ui/settingsStore.js';
import { proWanted } from '../../ui/modeSwitch.js';

const cardUp = () => { const el = globalThis.document?.getElementById?.('lk-load'); if (!el) return false; const s = el.dataset.state; return ((s === 'home' || s === 'menu' || s === 'attract' || s === 'company') && !el.hasAttribute('data-off')) || !!el.dataset.pg; };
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
  if (!c.pipesDefer) { side.ready = true; return; }
  c.reg.release('glider').then(() => { side.ready = true; }, (e) => c.errors.push(`glider pipelines: ${e?.message ?? e}`));
}

export const GLIDER = {
  id: 'glider', group: 'glider', createAt: 'glider', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('playGlider').on,
  load: (c) => (c.pipesDefer ? null : import('../gliderPlay.js')),
  create: (c, mod) => { const side = { mod: mod ?? null, render: null, gates: null, ready: false, play: null, audio: null }; if (mod) makeRender(c, side); return side; },
  at: {
    attach: (g, c) => {
      if (!c.B || !c.activities?.maker) return;
      const sun = createSun(), towns = regionNamesOf(CURRENT_WATERS), sites = gliderSitesOf(CURRENT_WATERS);
      c.activities.maker('glider', (mod) => {
        g.mod ??= mod;
        if (!g.render) makeRender(c, g);
        g.play = mod.createGliderPlayer({ B: c.B, height: (x, z) => c.terrain.field.height(x, z), windField: c.windField, windT: () => c.B?.t ?? c.clock.t,
          aloft: () => c.weatherWind?.aloft ?? null, wave: () => c.weatherWind?.wave ?? 0, waveDay: () => !!c.weatherWind?.waveDay, hour: () => c.clock.hour, glideHour: (h, s) => c.clock.glide(h, s), sunAt: (h) => sun.sunAt(h), towns, sites, seed: c.P.seed,
          render: () => (g.ready ? g.render : null), veil: (op, s) => c.sea?.hooks?.veil?.(op, s), dark: () => !!c.sea?.hooks?.dark?.(), services: () => c.m4?.ui?.services ?? null, reduced: () => reducedNow(),
          headless: !!c.P.headless, aspect: () => c.canvas.width / Math.max(1, c.canvas.height), screenH: () => c.canvas.height, birds: () => c.plugins.get('birds')?.sim ?? null, heli: () => c.plugins.get('heli') ?? null,
          openMenu: () => c.m4?.front?.home?.open?.(), card: c.P.headless ? () => false : cardUp, wheelOpen: () => !!c.activities.open, played: () => c.player.as,
          touch: () => c.feature('gliderTouch').on, pad: firstPad, craft: () => pageSettings().get('glider'), setCraft: (id) => pageSettings().set('glider', id),
          // the course picked on the menu card ('' free flight), the courses' bests on this device (ui/gliderGame.js bestKey), the cues
          course: () => pageSettings().get('gliderCourse'), setCourse: (id) => pageSettings().set('gliderCourse', id),
          bests: () => pageSettings().get('gliderBests'), saveBest: (k, v) => { const st = pageSettings(); st.set('gliderBests', { ...st.get('gliderBests'), [k]: v }); },
          gates: () => (g.ready ? g.gates : null),
          ranOnce: () => pageSettings().get('launchRun'), setRan: (v) => pageSettings().set('launchRun', !!v),   // the hill launch's run seen once
          pro: () => c.feature('pro').on && proWanted(c.flags, pageSettings()),   // PRO (?pro, else Setup's proMode; no phone has it): the real polar, else the arcade
          forest: () => c.forest ?? null, roofAt: (x, z) => c.buildings?.roofAt?.(x, z) ?? -Infinity, audio: () => g.audio ?? null, gusts: () => c.terrain.gust ?? null,
          startCarried: () => (c.hook.pickCarried?.as === 'glider' ? c.hook.pickCarried.pick : null) });
        return g.play;
      });
    },
    audio: (g, c, audio) => { g.audio = audio; },   // the page's sound door: the crash's voices (audio/gliderCrashSound.js)
    // a held-compiler load (main.js): the wing's chunk and pipelines now, under the home card, so the first pick compiles nothing
    'pipes.held': (g, c) => { if (!g || g.render || !c.pipesDefer) return; (g.mod ? Promise.resolve(g.mod) : import('../gliderPlay.js')).then((m) => { g.mod ??= m; if (!g.render) makeRender(c, g); }, (e) => c.errors.push(`glider chunk: ${e?.message ?? e}`)); },
    'scene.solid2': (g, c, pass, cc, s) => { if (c.L.glider && !s.race && !s.uw && g.ready && g.play?.active) g.render.drawSolid(pass, cc); },
    'scene.clear': (g, c, pass, cc, s) => { if (c.L.glider && !s.race && !s.uw && g.ready && g.play?.active) { g.render.drawClear(pass, cc); g.gates?.draw(pass, cc); } },
  },
  stats: (g) => ({ glider: g?.play ? { ...g.play.stats(), render: g.render?.stats ?? null } : null }),   // the flight's and the drawing's (its craft, level, lines)
  // glider: the player once made (null before the first pick); gliderLoad(): fetch and make it (the page tests, the captures)
  hook: (g, c) => ({ glider: g?.play ?? null, gliderLoad: async () => { if (!g) return null; if (!g.play) await c.activities?.load?.('glider'); return g.play ?? null; } }),
};
