// The birds' row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).

// birds: v1's ospreys, eagles (one on the snag), gulls and geese (render/birds.js, sim/birds.js). ?birds=0 off; captures and automated
// browsers leave them out unless ?birds=1 (v1's rule: the goldens see none); the registry's birdsTier (a phone, a tablet, L2–L3 or the
// phone terrain) takes v1's 'low' tier. Their chunks are fetched early by boot (birdsModP, beside the switch); the flock is made once
// the terrain's heights are whole (prime 'terrain': a capture and a film before the first frame, a live page after the stream)
const BIRD = new WeakMap();   // the flock's own parts: its sound door, the storm's shelter, the make guard
export const BIRDS = {
  id: 'birds', group: 'birds', createAt: 'birds', statsAt: 'birds',
  on: (c) => c.birdsOn,
  load: (c) => c.birdsModP,
  create: (c, [{ createBirds }, { shelterOf }, { createAudio, withGullCries }, { createBirdSound, BIRD_SOUNDS }]) => {
    const { P } = c;
    const audio = createAudio({ on: !P.headless });   // the birds' own sound door (v2/engine/birdAudio.js)
    const sound = !P.headless ? createBirdSound({ audio, base: new URL('audio/birds/', document.baseURI).href, fetchFn: (u, o) => fetch(u, o), sounds: withGullCries(BIRD_SOUNDS) }) : null;
    const b = createBirds({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: P.msaa, depthFormat: c.depthFormat, tier: c.feature('birds').tier === 'gulls' ? 'phone' : c.feature('birdsTier').tier, sound, wake: c.wake, dive: c.ospreyDiveOn, seed: P.seed });
    BIRD.set(b, { audio, shelterOf, making: false });
    return b;
  },
  at: {
    'audio.prepare': (b) => BIRD.get(b).audio.prepare(),   // its AudioContext at the page's first idle moment (refactor round 3 B6a)
    music: (b, c, music) => BIRD.get(b).audio.attach(({ master }) => music.follow(master, 1)),   // the birds' own door: the sound switch and M mute it too
    'compute.water': (b, c, pass, cc) => b.runWater(pass, cc),   // #24: the osprey's rings when the map is the birds'
    // the flock on real time (v1's scene time, never Sail's 2 ×), its records up, its calls; in the storm's rain they go to shelter (L1);
    // #24: the dive director on a live page; the splash's droplets
    'fill.birds': (b, c, f) => { if (!f.race) b.frame(c.livingNow(), f.eye, c.fwd, c.up, c.sunNow, BIRD.get(b).shelterOf(c.storm.rain), c.B && c.flags.filmui !== true && (!c.P.headless || c.stage?.state.on) ? c.birdBeat : null, f.focal); },
    'scene.solid2': (b, c, pass, cc, s) => { if (c.L.birds && !s.race && !s.uw) b.draw(pass, cc); },   // the snag and the flock, opaque (a dithered fade)
    'scene.water': (b, c, pass, cc, s) => { if (c.L.birds && !s.race && !s.uw) b.drawAfterWater(pass, cc); },   // the low birds' soft shadows on the water
  },
  // the lake's terrain: v1's (v2/sim/lake.js, through the kayaks' plug-in: the shore distance for the snag and the raft); without the
  // kayaks, heightAt over v2's grids and v1's fallback places; #24: no dive at all off a desktop (the registry's ospreyDive; ?birddive=0 too)
  prime: { stage: 'terrain', paths: ['capture', 'filmui', 'live'], run: async (b, c) => {
    const side = BIRD.get(b);
    if (b.sim || side.making) return;
    side.making = true;
    if (c.pipesDefer) await c.pipeQ.ready('birds');   // perf(v2) iOS pipelines: the flock once its pipelines are built
    const lake = await c.plugins.get('kayaks')?.lakeReady().catch(() => null);
    b.make({ terrain: lake ?? { heightAt: (x, z) => c.terrain.field.height(x, z) }, waterAt: (x, z) => c.water.heightAt(x, z), seed: c.P.seed,
      wind: c.windField,   // v1's WindField (the one wind: the birds read it twice a second, as v1's)
      boat: () => c.hook.boat?.state ?? null, dive: c.ospreyDiveOn });
  } },
  stats: (b, c) => ({ birds: b ? { ...b.stats, sim: b.sim ? { ...b.sim.stats } : null, tier: c.feature('birds').tier === 'gulls' ? 'phone' : c.feature('birdsTier').tier, gulls: b.sim?.circle?.state ?? null, dive: b.sim?.director ?? null, splash: b.splash ? { ...b.splash.stats } : null, ospreyDive: c.ospreyDiveOn } : null }),   // #24: the dive director and its splash
  // the flock for the harness (v1's director cues through sim.cue, find); frame(dt, aim): a capture's film step on the scene clock, then
  // the camera aimed by aim() → { pos, target, fov } (the goldens' birds recipe, v1's long lens)
  hook: (b, c) => ({ birds: b ? { get sim() { return b.sim; }, stats: () => b.stats, splash: b.splash, async frame(dt, aim) {
    const n = c.clock.advance(dt); c.simFrame(n, dt);
    const { eye, fwd } = c;
    b.frame(c.livingNow(), eye, fwd, c.up, c.sunNow, BIRD.get(b).shelterOf(c.storm.rain));
    const a = aim?.(b.sim);
    if (a) { eye[0] = a.pos[0]; eye[1] = a.pos[1]; eye[2] = a.pos[2]; const d = a.target.map((v, i) => v - a.pos[i]), l = Math.hypot(...d) || 1; fwd[0] = d[0] / l; fwd[1] = d[1] / l; fwd[2] = d[2] / l; if (a.fov) c.fovDeg = a.fov; }
    c.drawFrame(); await c.graph.settle();
  } } : null }),
};
