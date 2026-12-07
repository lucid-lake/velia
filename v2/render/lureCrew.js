// Play as Tessie's Lure (skills v2): a crew member standing in the cockpit of the two nearest lured sailboats, pointing at the fish
// boil (the lake's sailboats carry no crew of their own: render/boatCrew.js crews only the player's boat). The kayakers' figure on the
// kayaks' skin pipeline ('kayak-skin', render/kayaks.js share), posed by render/figureRig.js in the HULL frame (x starboard, y up, z aft)
// and carried by the boat's drawn pose (the near rivals' matrix: render/boat.js updateRivals), so she heels and heaves with the hull.
// At most LURE_CREW.max figures, one indexed draw each, only while a lured boat is near enough to read (LURE_CREW.maxM).
//   const R = createLureCrewRender({ device, reg, sky, shadow, kayakRender })
//   R.update(list, { eye, focal })   once a frame: list [{ id, x, z, heading, heel, pitch, heave, at: { x, z } (the boil), seed }] (null: none)
//   R.draw(pass, c)                  in the scene pass, opaque, before the water;  R.stats
import { SLOTS, IREC } from './kayaks.js';
import { createFigureRig } from './figureRig.js';
import { poseRows } from '../sim/kayak-clip.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';

export const LURE_CREW = Object.freeze({ max: 2, maxM: 260, detailPx: 140,
  sole: 0.49, hipY: 0.84, z: 1.75,   // the cockpit sole (HULL frame, m: render/boat/crew.js HALCYON), the hips standing over it, her place aft of the mast
  looks: Object.freeze([Object.freeze({ seed: 9201, pfd: '#C24A2A', hat: '#1D2433' }), Object.freeze({ seed: 9202, pfd: '#2D5E9E', hat: '#E9E6DC' })]) });

export function createLureCrewRender({ device, reg, sky, shadow, kayakRender }) {
  const K = LURE_CREW;
  let rig = null, rigClips = null, pal = null, ins = null, insU = null, palBuf = null, insBuf = null, bg = null, bgl = null;
  const rows = new Float32Array(12), figs = [], looks = K.looks.map((l) => pickLook(l.seed, { pfd: l.pfd, hat: 'cap', hatColour: l.hat }));
  const stats = { figures: 0, calls: 0, triangles: 0, ids: '' };
  const ensure = (share, clips) => {
    if (!share || !clips) return false;
    if (rig && rigClips === clips && bg && bgl === share.skinBGL) return true;
    rig = createFigureRig(kayakRender.json, clips); rigClips = clips;
    pal = new Float32Array(K.max * SLOTS * 12); ins = new Float32Array(K.max * IREC * 4); insU = new Uint32Array(ins.buffer);
    palBuf = device.createBuffer({ label: 'lure-crew-palette', size: pal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    insBuf = device.createBuffer({ label: 'lure-crew-instances', size: ins.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    bgl = share.skinBGL;
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: palBuf } }, { binding: 1, resource: { buffer: insBuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }, { binding: 5, resource: { buffer: share.afloat } }] });
    return true;
  };
  // her targets in the HULL frame: standing on the sole, turned to the boil (f: the way to it, flat), her right arm pointing at it
  const T = { hip: [0, 0, 0], up: [0, 1, 0], across: [1, 0, 0], hands: [[0, 0, 0], [0, 0, 0]], elbowPole: [[-0.4, -0.7, 0.3], [0.5, -0.5, 0.2]], feet: [[0, 0, 0], [0, 0, 0]], kneePole: [[0, 0, -1], [0, 0, -1]], headLevel: 0.85, armReach: 1.05, footTurn: 0.18, headPitch: -0.05 };
  function targets(f, sc, side) {
    const r = [-f[2], 0, f[0]], y0 = K.sole, hy = y0 + K.hipY, x0 = 0.18 * side;
    T.hip = [x0, hy, K.z]; T.across = r;
    const at = (a, u, fw) => [x0 + r[0] * a + f[0] * fw, u, K.z + r[2] * a + f[2] * fw];
    T.feet = [at(-0.16, y0 + 0.085 * sc, 0.04), at(0.16, y0 + 0.085 * sc, -0.04)];
    T.kneePole = [[f[0], 0, f[2]], [f[0], 0, f[2]]];
    // the left hand on the coaming's edge by her hip; the right arm out at the boil, a little up
    T.hands = [at(-0.32, hy + 0.08, 0.06), at(0.22, hy + 0.62, 0.62)];
    T.elbowPole = [[-r[0] * 0.6, -0.7, -r[2] * 0.6], [r[0] * 0.5, -0.6, r[2] * 0.5]];
    return T;
  }
  function update(list, { eye = [0, 0, 0], focal = 1000 } = {}) {
    figs.length = 0; stats.figures = 0; stats.ids = '';
    const share = kayakRender?.share, clips = kayakRender?.clips;
    if (!list?.length || !ensure(share, clips)) return;
    const near = list.map((b) => ({ b, d: Math.hypot(b.x - eye[0], b.z - eye[2]) })).filter((e) => e.d <= K.maxM).sort((p, q) => p.d - q.d).slice(0, K.max);
    for (const { b, d } of near) {
      const i = figs.length, lk = looks[i % looks.length], sc = rig.scale(lk.sex), base = i * SLOTS;
      poseRows({ x: b.x, y: b.heave ?? 0, z: b.z, yaw: -b.heading, pitch: b.pitch ?? 0, roll: -(b.heel ?? 0) }, rows);
      // the boil in the hull's frame (flat): the world's way to it turned by the heading (x starboard, z aft)
      const wx = b.at.x - b.x, wz = b.at.z - b.z, c = Math.cos(b.heading), s = Math.sin(b.heading);
      let fx = wx * c + wz * s, fz = -wx * s + wz * c; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
      rig.pose(lk.sex, targets([fx, 0, fz], sc, fx >= 0 ? 1 : -1), pal, base * 12);
      share.writeInst(i, rows, base, -1, share.colours({ colour: 'yellow', look: lk }), null, ins, insU);
      figs.push({ part: lk.sex, detail: 1.7 * focal / Math.max(1, d) > K.detailPx });
    }
    if (figs.length) { device.queue.writeBuffer(palBuf, 0, pal, 0, figs.length * SLOTS * 12); device.queue.writeBuffer(insBuf, 0, ins, 0, figs.length * IREC * 4); }
    stats.figures = figs.length; stats.ids = near.map((e) => e.b.id).join();
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    const share = kayakRender?.share; if (!figs.length || !share) return;
    pass.setPipeline(reg.get('kayak-skin')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
    for (let i = 0; i < figs.length; i++) { const p = share.parts[figs[i].part], n = figs[i].detail ? p.indexCount : p.coreIndexCount ?? p.indexCount; pass.drawIndexed(n, 1, p.firstIndex, p.firstVertex, i); stats.calls++; stats.triangles += n / 3; }
    c.calls += stats.calls; c.triangles += stats.triangles;
  }
  return { update, draw, stats };
}
