// The player's sloop's crew drawn (the choreography: render/boat/crew.js): the helmsman and the crew as the
// kayakers' figure on the kayaks' skin pipeline ('kayak-skin', render/kayaks.js share), posed by render/figureRig.js in the HULL
// frame and carried by the hull's own matrix (render/boat.js crewFrame), so they heel, pitch and heave with her exactly.
// Two figures, two indexed draws at most; nothing on the rivals or the lake's boats (their cost stays flat).
//   const R = createBoatCrewRender({ device, reg, sky, shadow, kayakRender, tier, leastTurn })   tier: 'full' (the detail LOD near) | 'lite' (the core LOD, nearer); leastTurn false: ?crewturn=0
//   R.update(frame, { dt, eye, focal, helmK, aware })   once a frame (frame: render/boat.js crewFrame; null draws nothing; aware: what
//                                               the crew can see, WORLD frame: { gust: { x, z, ratio, inS } | null, boat: { x, z, cpa, tcpa,
//                                               dist } | null, dock } (living/crew.js senses it), turned into the hull's frame here)
//   R.tail                                       the jib sheet's tail in her hand for the boat's line set (render/boat.js setCrewTail), or null
//   R.draw(pass, c)                               in the scene pass, opaque, before the water
//   R.setClip({ rail, winch })                     her authored crossings (render/boat/crewClip.js parseCrewClip each; the default mix), or
//                                                 null (all procedural: ?crewclip=0)
import { SLOTS, IREC, KIT } from './kayaks.js';
import { createFigureRig } from './figureRig.js';
import { createBoatCrew, crewShown } from './boat/crew.js';
import { createClipPlayer } from './boat/crewClip.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';

// the two looks (fixed: the same people every sail), dressed to be found at the Boat view's 36 m: a foul-weather jacket in a muted
// signal colour over the body (the buoyancy aid and the shell the jacket's colour, a shade apart), graphite salopettes and a dark
// cap for the value contrast against the white deck. Him in a muted orange-red, her in a muted mustard (no pure red or green on
// them: those mean port and starboard here). The close chase camera (2026-11-27): the shell's sleeves and the salopettes' legs
// are drawn over the figure's bare limbs (render/kayaks.js KIT.sailing); the trousers a graphite, not the black shorts' colour,
// so their folds read against the teak
export const CREW_LOOKS = Object.freeze({
  helm: Object.freeze({ seed: 9101, o: Object.freeze({ sex: 'male', pfd: '#B8492C', hatColour: '#1D2433' }), kit: Object.freeze({ top: '#A3412A', shorts: '#2E333C' }) }),
  crew: Object.freeze({ seed: 9102, o: Object.freeze({ sex: 'female', pfd: '#C99A2C', hatColour: '#1D2433' }), kit: Object.freeze({ top: '#B38A2A', shorts: '#2E333C' }) }),
});
// draw distances (m from the eye to the hull) and the detail LOD's switch (the figure's height on screen, px)
export const CREW_DRAW = Object.freeze({ full: Object.freeze({ maxM: 160, detailPx: 140 }), lite: Object.freeze({ maxM: 90, detailPx: Infinity }) });

export function createBoatCrewRender({ device, reg, sky, shadow, kayakRender, tier = 'full', leastTurn = true }) {
  const lim = CREW_DRAW[tier] ?? CREW_DRAW.full;
  const C = createBoatCrew({ leastTurn });
  const looks = { helm: { ...pickLook(CREW_LOOKS.helm.seed, CREW_LOOKS.helm.o), ...CREW_LOOKS.helm.kit }, crew: { ...pickLook(CREW_LOOKS.crew.seed, CREW_LOOKS.crew.o), ...CREW_LOOKS.crew.kit } };
  const WHO = ['helm', 'crew'];
  let clip = null, clipFor = null;   // the authored crossings (setClip: { rail, winch }) and the rig they were built for
  let rig = null, rigClips = null, pal = null, ins = null, insU = null, palBuf = null, insBuf = null, bg = null, bgl = null;
  const rows = new Float32Array(12), figs = [];
  const stats = { tier, figures: 0, calls: 0, triangles: 0, side: 0, cross: -1, hold: 0, at: '', work: 0, hidden: '', us: 0, gaze: '', act: '', tail: 0, gust: '', boat: '' };
  const ensure = (share, clips) => {
    if (!share || !clips) return false;
    if (rig && rigClips === clips && bg && bgl === share.skinBGL) return true;
    rig = createFigureRig(kayakRender.json, clips); rigClips = clips;
    pal = new Float32Array(2 * SLOTS * 12); ins = new Float32Array(2 * IREC * 4); insU = new Uint32Array(ins.buffer);
    palBuf = device.createBuffer({ label: 'crew-palette', size: pal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    insBuf = device.createBuffer({ label: 'crew-instances', size: ins.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    bgl = share.skinBGL;
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: palBuf } }, { binding: 1, resource: { buffer: insBuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
    return true;
  };
  // a WORLD direction toward (x, z) from the hull's origin, in the HULL frame (the hull's matrix's axes: x starboard, y up, z aft)
  const toHull = (M, x, z, y, out) => {
    const dx = x - M[12], dy = y - M[13], dz = z - M[14], l = Math.hypot(dx, dy, dz) || 1;
    out[0] = (M[0] * dx + M[1] * dy + M[2] * dz) / l; out[1] = (M[4] * dx + M[5] * dy + M[6] * dz) / l; out[2] = (M[8] * dx + M[9] * dy + M[10] * dz) / l;
    const n = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= n; out[1] /= n; out[2] /= n; return out;
  };
  const GUST = { dir: [0, 0, -1], ratio: 1, inS: 0 }, BOAT = { dir: [0, 0, -1], dist: 0, cpa: 0, tcpa: 0 };
  let tail = null;
  const perf = { stepUs: 0, n: 0 };
  function update(frame, { dt = 0, eye = [0, 0, 0], focal = 1000, helmK = 0, aware = null } = {}) {
    figs.length = 0; stats.figures = 0; stats.hidden = ''; tail = null;
    if (!frame) { stats.hidden = 'no boat'; return; }
    const M = frame.M;
    if (aware?.gust && M) { toHull(M, aware.gust.x, aware.gust.z, M[13], GUST.dir); GUST.ratio = aware.gust.ratio; GUST.inS = aware.gust.inS; frame.gust = GUST; } else frame.gust = null;
    if (aware?.boat && M) { toHull(M, aware.boat.x, aware.boat.z, M[13] + 1, BOAT.dir); BOAT.dist = aware.boat.dist; BOAT.cpa = aware.boat.cpa; BOAT.tcpa = aware.boat.tcpa; frame.boat = BOAT; } else frame.boat = null;
    frame.dock = aware?.dock ?? null;
    stats.gust = aware?.gust ? `${aware.gust.ratio.toFixed(2)}@${aware.gust.inS.toFixed(1)}s` : ''; stats.boat = aware?.boat ? `${aware.boat.dist.toFixed(0)}m cpa ${aware.boat.cpa.toFixed(0)}m in ${aware.boat.tcpa.toFixed(0)}s` : '';
    const c0 = performance.now();
    C.step(dt, frame);   // the choreography runs whether or not they are drawn (a view back from the helm finds them where they were)
    const st = C.state; stats.side = st.side; stats.cross = +st.cross.toFixed(3); stats.hold = +st.hold.toFixed(2); stats.at = st.mv ? 'moving' : `${st.at.k}${st.at.s}`; stats.work = st.work; stats.gaze = st.mind.gaze.k; stats.act = st.mind.idle.act ?? st.task?.k ?? ''; stats.tail = +st.tail.held.toFixed(2); stats.point = +st.mind.point.k.toFixed(2); stats.clip = st.mv?.clip ? +st.mv.u.toFixed(3) : -1;
    const d = Math.hypot(eye[0] - M[12], eye[1] - M[13], eye[2] - M[14]);
    const why = crewShown({ helmK, distM: d, maxM: lim.maxM });
    if (why) { stats.hidden = why; perfAdd(c0); return; }
    const share = kayakRender?.share, clips = kayakRender?.clips;
    if (!ensure(share, clips)) { stats.hidden = 'asset'; return; }
    if (clip && clipFor !== rig) { clipFor = rig; const mk = (c) => (c ? createClipPlayer(c, kayakRender.json, looks.crew.sex, rig.scale(looks.crew.sex)) : null); C.useClip({ rail: mk(clip.rail), winch: mk(clip.winch) }); }
    // the hull's rows (column-major mat4 → three rows of a 3 × 4)
    for (let r = 0; r < 3; r++) { rows[r * 4] = M[r]; rows[r * 4 + 1] = M[4 + r]; rows[r * 4 + 2] = M[8 + r]; rows[r * 4 + 3] = M[12 + r]; }
    const px = 1.75 * focal / Math.max(1, d);   // a standing figure's height on screen
    for (let i = 0; i < 2; i++) {
      const lk = looks[WHO[i]], sc = rig.scale(lk.sex);
      rig.pose(lk.sex, C.targets(WHO[i], sc), pal, i * SLOTS * 12);
      share.writeInst(i, rows, i * SLOTS, -1, share.colours({ colour: 'yellow', look: lk }), null, ins, insU);
      ins[i * IREC * 4 + 16 + 3] = KIT.sailing;   // the sailing kit (kayaks.js KIT): the shell's sleeves and long trousers over the figure's bare limbs
      figs.push({ part: lk.sex, detail: px > lim.detailPx });
    }
    tail = C.tail();   // after the pose: her hand where it is drawn
    perfAdd(c0);
    device.queue.writeBuffer(palBuf, 0, pal, 0, figs.length * SLOTS * 12);
    device.queue.writeBuffer(insBuf, 0, ins, 0, figs.length * IREC * 4);
    stats.figures = figs.length;
  }
  // the choreography's and the two poses' CPU time (µs a frame, averaged over 120 frames: stats.us)
  function perfAdd(c0) { perf.stepUs += (performance.now() - c0) * 1000; if (++perf.n >= 120) { stats.us = +(perf.stepUs / perf.n).toFixed(1); perf.stepUs = 0; perf.n = 0; } }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    const share = kayakRender?.share;
    if (!figs.length || !share) return;
    pass.setPipeline(reg.get('kayak-skin')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
    for (let i = 0; i < figs.length; i++) {
      const p = share.parts[figs[i].part], cnt = figs[i].detail ? p.indexCount : p.coreIndexCount ?? p.indexCount;
      pass.drawIndexed(cnt, 1, p.firstIndex, p.firstVertex, i); c.calls++; c.triangles += cnt / 3; stats.calls++; stats.triangles += cnt / 3;
    }
  }
  function setClip(c) { clip = c && (c.rail || c.winch) ? c : null; clipFor = null; if (!clip) C.useClip(null); }
  return { update, draw, stats, crew: C, setClip, get tail() { return tail; } };
}
