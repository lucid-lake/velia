// The player's sloop's crew drawn (the choreography: render/boat/crew.js): the helmsman and the crew as the
// kayakers' figure on the kayaks' skin pipeline ('kayak-skin', render/kayaks.js share), posed by render/figureRig.js in the HULL
// frame and carried by the hull's own matrix (render/boat.js crewFrame), so they heel, pitch and heave with her exactly.
// Two figures, two indexed draws at most; nothing on the rivals or the lake's boats (their cost stays flat).
//   const R = createBoatCrewRender({ device, reg, sky, shadow, kayakRender, tier })   tier: 'full' (the detail LOD near) | 'lite' (the core LOD, nearer)
//   R.update(frame, { dt, eye, focal, helmK, action, aware })   (action: the Action camera's share: its pole is nearer than the on-board cut)
//     once a frame (frame: render/boat.js crewFrame; null draws nothing; aware: what
//                                               the crew can see, WORLD frame: { gust: { x, z, ratio, inS } | null, boat: { x, z, cpa, tcpa,
//                                               dist } | null, dock, call ('tack' | 'gybe' | null), jibHand, hoist, moor: { on, x, z,
//                                               made } | null } (living/crew.js senses it), turned into the hull's frame here)
//   R.tail                                       the jib sheet's tail in her hand for the boat's line set (render/boat.js setCrewTail), or null
//   R.draw(pass, c)                               in the scene pass, opaque, before the water
import { SLOTS, IREC, KIT } from './kayaks.js';
import { createFigureRig } from './figureRig.js';
import { CREW_EYE_Y } from './boat/crewMaterial.js';
import { createBoatCrew, crewShown, CREW_NEAR } from './boat/crew.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';
import { kayakColours, linear } from '../sim/kayaks.js';

// the two looks (fixed: the same people every sail), dressed as a summer crew on the lake (July, 15-17 kn; 2026-12-02: the
// shell and the graphite salopettes read as rubber leggings): a technical long-sleeved sun shirt (UPF knit) in a muted signal colour
// under the buoyancy aid (a shade apart; his worn untucked over the waistband, hers tucked into high-waisted trousers). Him:
// black deck shorts (the hem a hand above the knee, a slight flare) over matching black base-layer tights, brown leather deck shoes.
// Her: loose navy sailing trousers cut just over the ankle, pale canvas deck shoes. Both keep their dark navy caps (matte cotton).
// No pure red or green on them: those mean port and starboard here. cut: the garments' edges in the figure's bind frame (m;
// render/kayaks.js KIT_PUFF, kitCut): the shirt's hem, the sleeve's cuff (his pushed up to mid-forearm), the leg's hem, the knee,
// the elbow, and the tights' hem (near the ankle) when a base layer is worn under shorts
export const CREW_LOOKS = Object.freeze({
  helm: Object.freeze({ seed: 9101, o: Object.freeze({ sex: 'male', pfd: '#B8492C', hatColour: '#1D2433' }),
    kit: Object.freeze({ top: '#36485B', shorts: '#222428', shoes: '#6B4A30', tights: '#222428' }),
    cut: Object.freeze({ shirtHem: 1.02, cuff: 0.6, hem: 0.62, knee: 0.548, elbow: 0.463, tights: 0.07 }) }),
  crew: Object.freeze({ seed: 9102, o: Object.freeze({ sex: 'female', pfd: '#C99A2C', hatColour: '#1D2433' }),
    kit: Object.freeze({ top: '#C1BBA6', shorts: '#2E3A55', shoes: '#CFC8B8' }),
    cut: Object.freeze({ shirtHem: 1.06, cuff: 0.625, hem: 0.13, knee: 0.524, elbow: 0.39 }) }),
});
// draw distances (m from the eye to the hull) and the detail LOD's switch (the figure's height on screen, px)
export const CREW_DRAW = Object.freeze({ full: Object.freeze({ maxM: 160, detailPx: 140 }), lite: Object.freeze({ maxM: 90, detailPx: Infinity }) });

export function createBoatCrewRender({ device, reg, sky, shadow, kayakRender, tier = 'full' }) {
  const lim = CREW_DRAW[tier] ?? CREW_DRAW.full;
  const C = createBoatCrew();
  const looks = { helm: { ...pickLook(CREW_LOOKS.helm.seed, CREW_LOOKS.helm.o), ...CREW_LOOKS.helm.kit }, crew: { ...pickLook(CREW_LOOKS.crew.seed, CREW_LOOKS.crew.o), ...CREW_LOOKS.crew.kit } };
  // A rival reuses the base actor with a different shirt and PFD.
  // Spectators can also share an actor seed. Cache by the actual outfit.
  const palettes = new WeakMap();
  function paletteOf(look) {
    if (!palettes.has(look)) palettes.set(look, kayakColours({ colour: 'yellow', look }));
    return palettes.get(look);
  }
  const WHO = ['helm', 'crew'];
  const maxPairs = tier === 'full' ? 6 : 1;
  const crews = new Map();
  const colours = ['#476777','#954633','#286866','#d2bd81','#435288'];
  function pairFor(id) {
    if (!crews.has(id)) {
      let k = 0;
      for (const ch of String(id)) k = (k*31 + ch.charCodeAt(0)) >>> 0;
      const tint = (role, offset) => {
        const top = colours[(k + offset) % colours.length];
        return { ...looks[role], top, pfd: top };
      };
      crews.set(id,{ motion:createBoatCrew(), outfits:{ helm:tint('helm',0), crew:tint('crew',2) } });
    }
    return crews.get(id);
  }
  let rig = null, rigClips = null, pal = null, ins = null, insU = null, palBuf = null, insBuf = null, bg = null, bgl = null, bgLights = null;
  const rows = new Float32Array(12), figs = [];
  const stats = { tier, figures: 0, calls: 0, triangles: 0, side: 0, cross: -1, hold: 0, at: '', work: 0, hidden: '', us: 0, gaze: '', helmGaze: '', helmAct: '', beat: '', act: '', tail: 0, gust: '', boat: '' };
  // lights: the hull's Shadow record (render/boat.js crewFrame.lights): her nav lenses and her own deck light light the crew as
  // they light her (render/kayaks.js COMMON aboard); without it the figures take none, as a kayaker
  const ensure = (share, clips, lights) => {
    if (!share || !clips) return false;
    const L = lights ?? share.afloat;
    if (rig && rigClips === clips && bg && bgl === share.skinBGL && bgLights === L) return true;
    if (!(rig && rigClips === clips)) {
      rig = createFigureRig(kayakRender.json, clips); rigClips = clips;
      pal = new Float32Array(maxPairs * 2 * SLOTS * 12); ins = new Float32Array(maxPairs * 2 * IREC * 4); insU = new Uint32Array(ins.buffer);
      palBuf = device.createBuffer({ label: 'crew-palette', size: pal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      insBuf = device.createBuffer({ label: 'crew-instances', size: ins.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    }
    bgl = share.skinBGL; bgLights = L;
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: palBuf } }, { binding: 1, resource: { buffer: insBuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }, { binding: 5, resource: { buffer: L } }] });
    return true;
  };
  // a WORLD direction toward (x, z) from the hull's origin, in the HULL frame (the hull's matrix's axes: x starboard, y up, z aft)
  const toHull = (M, x, z, y, out) => {
    const dx = x - M[12], dy = y - M[13], dz = z - M[14], l = Math.hypot(dx, dy, dz) || 1;
    out[0] = (M[0] * dx + M[1] * dy + M[2] * dz) / l; out[1] = (M[4] * dx + M[5] * dy + M[6] * dz) / l; out[2] = (M[8] * dx + M[9] * dy + M[10] * dz) / l;
    const n = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= n; out[1] /= n; out[2] /= n; return out;
  };
  const GUST = { dir: [0, 0, -1], ratio: 1, inS: 0 }, BOAT = { dir: [0, 0, -1], dist: 0, cpa: 0, tcpa: 0 };
  const CALL = { kind: null }, MOOR = { on: false, dir: [0, 0, -1], dist: 0, made: false };
  let tail = null;
  const perf = { stepUs: 0, n: 0 };
  function update(frame, { dt = 0, eye = [0, 0, 0], focal = 1000, helmK = 0, action = 0, aware = null } = {}) {
    figs.length = 0; stats.figures = 0; stats.hidden = ''; tail = null;
    if (!frame) { stats.hidden = 'no boat'; return; }
    const M = frame.M;
    if (aware?.gust && M) { toHull(M, aware.gust.x, aware.gust.z, M[13], GUST.dir); GUST.ratio = aware.gust.ratio; GUST.inS = aware.gust.inS; frame.gust = GUST; } else frame.gust = null;
    if (aware?.boat && M) { toHull(M, aware.boat.x, aware.boat.z, M[13] + 1, BOAT.dir); BOAT.dist = aware.boat.dist; BOAT.cpa = aware.boat.cpa; BOAT.tcpa = aware.boat.tcpa; frame.boat = BOAT; } else frame.boat = null;
    frame.dock = aware?.dock ?? null;
    // the job in hand: the helm's call, whose hand the jib sheet is in, the gennaker's hoist, the ball she is brought to (its way in the hull's frame)
    if (aware) { CALL.kind = aware.call ?? null; frame.call = aware.call ? CALL : null; frame.jibHand = !!aware.jibHand; frame.hoist = aware.hoist ?? null; frame.engine = !!aware.engine; }
    else { frame.call = undefined; frame.jibHand = undefined; frame.hoist = null; }
    if (aware?.moor && M) { const m = aware.moor; toHull(M, m.x, m.z, M[13], MOOR.dir); MOOR.dist = Math.hypot(m.x - M[12], m.z - M[14]); MOOR.on = m.on; MOOR.made = m.made; frame.moor = MOOR; } else frame.moor = null;
    stats.gust = aware?.gust ? `${aware.gust.ratio.toFixed(2)}@${aware.gust.inS.toFixed(1)}s` : ''; stats.boat = aware?.boat ? `${aware.boat.dist.toFixed(0)}m cpa ${aware.boat.cpa.toFixed(0)}m in ${aware.boat.tcpa.toFixed(0)}s` : '';
    const c0 = performance.now();
    C.step(dt, frame);   // the choreography runs whether or not they are drawn (a view back from the helm finds them where they were)
    const st = C.state; stats.side = st.side; stats.cross = +st.cross.toFixed(3); stats.hold = +st.hold.toFixed(2); stats.at = st.mv ? 'moving' : `${st.at.k}${st.at.s}`; stats.work = st.work; stats.gaze = st.mind.gaze.k; stats.helmGaze = st.helmMind.gaze.k; stats.helmAct = st.helmMind.idle.act ?? ''; stats.beat = st.couple.beat?.k ?? ''; stats.act = st.mind.idle.act ?? st.task?.k ?? ''; stats.tail = +st.tail.held.toFixed(2); stats.point = +st.mind.point.k.toFixed(2); stats.clip = st.mv?.clip ? +st.mv.u.toFixed(3) : -1;
    const d = Math.hypot(eye[0] - M[12], eye[1] - M[13], eye[2] - M[14]);
    const why = crewShown({ helmK, distM: d, maxM: lim.maxM, nearM: action > 0.5 ? CREW_NEAR.actionM : CREW_NEAR.m });
    if (why) { stats.hidden = why; perfAdd(c0); return; }
    const share = kayakRender?.share, clips = kayakRender?.clips;
    if (!ensure(share, clips, frame.lights)) { stats.hidden = 'asset'; return; }
    function addPair(M, d, motion, outfits) {
      // the hull's rows (column-major mat4 → three rows of a 3 × 4)
      for (let r = 0; r < 3; r++) { rows[r * 4] = M[r]; rows[r * 4 + 1] = M[4 + r]; rows[r * 4 + 2] = M[8 + r]; rows[r * 4 + 3] = M[12 + r]; }
      const px = 1.75 * focal / Math.max(1, d);   // a standing figure's height on screen
      for (let j = 0; j < 2; j++) {
        const i = figs.length;
        const lk = outfits[WHO[j]], sc = rig.scale(lk.sex);
        rig.pose(lk.sex, motion.targets(WHO[j], sc), pal, i * SLOTS * 12);
        share.writeInst(i, rows, i * SLOTS, -1, paletteOf(lk), null, ins, insU);
        const o = i * IREC * 4, cut = CREW_LOOKS[WHO[j]].cut;
        ins[o + 19] = KIT.sailing;   // the sailing kit (kayaks.js KIT): the sun shirt's sleeves, the shorts or trousers over the figure's bare limbs
        ins[o + 51] = CREW_EYE_Y[lk.sex];
        ins[o + 23] = cut.shirtHem; ins[o + 27] = cut.cuff; ins[o + 31] = cut.hem; ins[o + 35] = cut.knee; ins[o + 39] = cut.elbow;   // INS[5..9].w: the kit's cut
        const tl = CREW_LOOKS[WHO[j]].kit.tights;   // a base layer under the shorts: its colour in the spare INS[12] (no paddle on board), its hem in INS[10].w
        ins[o + 43] = tl ? cut.tights : 0; if (tl) { const c = linear(tl); ins[o + 48] = c[0]; ins[o + 49] = c[1]; ins[o + 50] = c[2]; }
        figs.push({ part: lk.sex, detail: motion === C && px > lim.detailPx });
      }
    }
    addPair(M, d, C, looks);
    if (!frame.fleet) crews.clear();
    else if (maxPairs > 1) {
      for (const hull of frame.fleet) {
        if (figs.length >= maxPairs * 2) break;
        const p = hull.pose, dist = Math.hypot(eye[0]-p.x, eye[2]-p.z);
        // The long lens can still resolve sailors across the whole starting line.
        if (dist > 260 || (dist > 110 && 1.75 * focal < 18 * dist) || p.bare || !hull.boat) continue;
        const { motion, outfits } = pairFor(hull.boat);
        motion.step(dt, { heel:p.heel, pitch:p.pitch, heave:p.heave, rudder:p.rudderAngle,
          boom:p.boomAngle, jibFill:p.jibFill, u:3, sheet:0, awa:-p.boomAngle });
        addPair(hull.Mroot, dist, motion, outfits);
      }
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
      const p = share.parts[figs[i].part], cnt = figs[i].detail ? (p.dressedCount ?? p.indexCount) : p.coreIndexCount ?? p.indexCount;
      pass.drawIndexed(cnt, 1, p.firstIndex, p.firstVertex, i); c.calls++; c.triangles += cnt / 3; stats.calls++; stats.triangles += cnt / 3;
    }
  }
  return { update, draw, stats, crew: C, get tail() { return tail; } };
}
