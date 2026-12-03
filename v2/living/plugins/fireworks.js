// The fireworks' row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).

// --- the fireworks' row (refactor round 3 follow-up): the July 4th show (living/fireworksPlugin.js) at the anchors where boot() called
// it by hand. Its chunk is fetched by boot() early (fetch: plugins.js fetchChunks) where feature('fireworks') is on (a phone fetches
// none of it), made after Tessie in its pipeline group 'fireworks'; fireworksOn(flags) (the highlight day, ?fireworks not 0) is the
// switch: off → create null, every anchor skipped. Its four couplings, as hooks:
//   the music door   ctx.musicDoor (the page's music bus, null where the page has no music: a capture, a film, ?music=0)
//   the post pass    graph.post: its own pass after the scene and the under-water split, before the bloom (as before)
//   the start        start.pose: the start code asks the list for a show's start and facing (a page opened, a birth, a cut in the show)
//   the salute       race.salute: Regatta's onSalute is an event the list fans out (plugins.some), no import of the show
const shown = (fw, c) => !c.regatta?.on || fw.saluting || c.regatta.showRace;   // a race cuts the show but its salute and a show race
export const FIREWORKS = {
  id: 'fireworks', group: 'fireworks', createAt: 'fireworks', statsAt: 'show',
  fetch: (feature) => (feature('fireworks').on ? import('../fireworksPlugin.js') : null),
  on: (c) => c.chunks.fireworks != null,
  load: (c) => c.chunks.fireworks,
  create: (c, mod) => (mod.fireworksOn(c.flags) ? mod.createFireworksPlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, hdrTarget: c.hdrTarget, msaa: c.P.msaa, msaaCounts: c.msaaCounts, depthFormat: c.depthFormat, flags: c.flags, P: c.P, water: c.water, errors: c.errors,
    audioCore: c.musicDoor, race: () => !!c.regatta?.on, heightAt: (x, z) => c.terrain.field.height(x, z) }) : null),   // L3: no solid props in a race
  at: {
    // the pipelines a boot draws in its first frames: an evening page's show (and a pinned ?fwt, a night page)
    'boot.night': (fw, c) => c.flags.fwt != null,
    'boot.pipes': (fw, c, evening) => { if (evening || c.flags.fwt != null) c.reg.release('fireworks'); },
    // the show's own post after the scene (render/fireworks.js POST: the bloom, the far land's silhouette, the bursts' wash on the land
    // and the boat; the stars' target the water's reflection reads next frame), only while the show is in the air at night; offsets() is read at encode time (the frame block's offset moves
    // every frame)
    'graph.post': (fw, c, graph, { frameBG, offsets }) => graph.addPass({ name: 'fw-post', kind: 'custom', encode(enc, ctx, cc, ts) { return c.L.fireworks && c.PG.fireworks && shown(fw, c) ? fw.encodePost(enc, cc, ts, frameBG, offsets(), graph.targets, graph.msaa) : false; } }),
    'compute.forest': (fw, c, pass, cc) => { if (c.PG.fireworks) fw.run(pass, cc); },   // v1's star step, after the forest's and the boulders'
    'scene.depth': (fw, c) => c.L.fireworks && c.PG.fireworks && shown(fw, c) && fw.wantsDepth(),   // the scene pass keeps its depth for the post
    'scene.solid2': (fw, c, pass, cc, s) => { if (c.L.fireworks && (!s.race || fw.saluting) && c.PG.fireworks && !s.uw) fw.drawSolid(pass, cc); },   // the barges, tugs and patrol boats (their evening only), after the birds
    'scene.light': (fw, c, pass, cc, s) => { if (c.L.fireworks && (!s.race || fw.saluting) && c.PG.fireworks && !s.uw) fw.drawLight(pass, cc); },   // the stars and their reflection, the smoke, the glow, the lamps (additive), after the sky
    // the fireworks scene faces the show (sim/fireworksSite.js): in the show's window, the show's start and the heading toward it; a
    // cut asks at its own hour (no pin), the boot and a birth at the page's (a pinned ?fwt is in the show)
    'start.pose': (fw, c, hour, { cut = false } = {}) => (fw.site && fw.inScene(hour, !cut && c.flags.fwt != null) ? { at: () => fw.startAt(), facing: (x, z, windFromDeg) => fw.facing(x, z, windFromDeg) } : null),
    attach: (fw, c) => fw.attach(c.B, c.windField, { thud: (k, o) => c.beds?.cue(k, o) }),   // the show's wind; L3: the solids in the boat's tick, a bump's thud
    'camera.cruise': (fw, c, pose, dt, o) => fw.cruiseCamera(dt, pose, o()),   // Cruise in the show: the rig's shot turned toward the bursts
    'camera.race': (fw, c, pose, dt, o) => (fw.saluting ? fw.saluteCamera(dt, pose, o) : pose),   // Pass the Channel's salute in the frame
    'race.salute': (fw) => !!fw.salute?.(),   // a place race's finish: the barges' salute
    'night.lights': (fw, c, n, out, o) => (o.on && !c.regatta?.on ? n + fw.lights(out, n * 8, { sunElevDeg: o.sunElevDeg, heightAt: o.heightAt }) : n),   // the spectators' boats' anchor lights (0 by day, out with the barges)
    'show.places': (fw) => fw.places(),   // the shows' places and start times (the chart's fireworks notes)
    'show.t': (fw) => fw.showT,   // the show's clock (null outside it): the day clock, the night's cover
    // before the graph, every frame: the show's clock, the GPU's step, the look, the sound; a race cuts it (its stars, smoke, post and
    // sound cleared once) but its salute and a show race
    'sim.show': (fw, c, race, o) => { if (!race || fw.saluting || c.regatta?.showRace) fw.frame(o()); else fw.idle(); },
    'post.bloom': (fw, c, k) => k * fw.mainBloom(),   // the page's bloom's share while the show's own post blooms the stars
  },
  prime: { stage: 'show', paths: ['capture'], run: (fw, c, simT) => fw.prime(simT, c.eye) },   // a capture: the show seeked to its pinned time before the first frame
  stats: (fw) => ({ fireworks: fw ? fw.stats() : null }),
  hook: (fw) => ({ fireworks: fw }),   // the show (stats, the state, the GPU side)
};
