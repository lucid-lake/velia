// The hang glider's pilot: the kayakers' own figure (the UBC figure baked in v2/assets/kayak, CC0) on the kayaks' skin pipeline
// ('kayak-skin', render/kayaks.js share), posed by render/figureRig.js in the WING frame (render/gliderMesh.js: x starboard, y up,
// z aft) and carried by the wing's own rows, so the pilot banks, pitches and flexes with it. In flight the pilot lies prone along the
// keel under the hang point, chest just over the basetube, the head held up to look ahead, both hands closed over the basetube a
// shoulder's width apart, the legs together inside the pod. For a landing the body swings upright about the hips by k × 80° (the pod's
// own turn in render/glider.js) and the legs come down out of the pod, the hands moving one at a time (the left first, the right
// 1.25 s later, as the T2 manual asks) from the basetube to the uprights at shoulder height. Dressed as a pilot: a
// slate-blue long-sleeved top, charcoal trousers, dark approach shoes, the harness's chest straps a charcoal vest. The pod, the
// helmet and its visor are the wing's mesh: the helmet is carried by the figure's head (headRows), so it sits on the real head.
//   pilotTargets(k) → the figure's targets in the wing frame (k: 0 prone … 1 upright)   pure
//   headRows(pal, o, joint, scale, out) → out: the helmet's frame in the wing frame (three rows of a 3 × 4: x the head's left, y its
//                                         up, z its face, origin the head joint), from the head slot's palette rows   pure
//   proneHead(k, out)                     the same frame without the figure (its asset still streaming): the prone head turned by k
//   const R = createGliderPilotRender({ device, reg, sky, shadow, kayakRender })
//   R.update(rows, k, { eye, focal, sunShare, targets }) → the helmet's rows (12 floats; the figure drawn) or null (not drawn: draw the
//                                         pilot proxy); sunShare: the sun the figure sees through the wing (render/glider.js pilotSunShare);
//                                         targets: the pose (the paraglider's seated pilot, render/paraMesh.js seatedTargets), else pilotTargets(k);
//                                         cap: a twill cap on the bare head (the sailplane's pilot), else none (a helmet's head)
//   R.draw(pass, c)   R.stats
import { SLOTS, IREC, KIT } from './kayaks.js';
import { createFigureRig } from './figureRig.js';
import { PILOT, HANG, GRIP } from './gliderMesh.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';

// the look: one fixed seed (the same pilot every flight); no red or green (they mean port and starboard here)
export const PILOT_LOOK = Object.freeze({ seed: 9301, o: Object.freeze({ sex: 'male', pfd: '#2B2E33' }),
  kit: Object.freeze({ top: '#3E5470', shorts: '#2B2D31', shoes: '#3A3530' }), cap: Object.freeze([0.36, 0.30, 0.19, 1]), cut: Object.freeze({ shirtHem: 1.02, cuff: 0.74, hem: 0.1, knee: 0.548, elbow: 0.463 }) });
export const PILOT_DRAW = Object.freeze({ detailPx: 140 });
const DEG = Math.PI / 180;

// a point or a direction of the prone pose turned nose-up by a about the hips (render/glider.js pilotRot, the same turn)
const rotP = (q, a) => { const H = PILOT.hips, dy = q[1] - H[1], dz = q[2] - H[2], c = Math.cos(a), s = Math.sin(a); return [q[0], H[1] + dy * c - dz * s, H[2] + dy * s + dz * c]; };
const rotD = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c]; };

// each hand's move to its upright over the upright turn k: the left from k 0.15 to 0.45, the right from 0.5 to 0.8 (one at a time,
// 1.25 s apart over the 2.5 s turn); 0 on the basetube, 1 on the upright
export const HANDS = Object.freeze({ left: Object.freeze([0.15, 0.45]), right: Object.freeze([0.5, 0.8]), upAt: 0.40 });
const ease = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// a point on the downtube (side −1 left, 1 right) u of the way up from the basetube, the wrist 3 cm inboard of the tube
const onTube = (side, u) => { const F = HANG.frame; return [side * (F.base[0] + (F.top[0] - F.base[0]) * u - 0.03), F.base[1] + (F.top[1] - F.base[1]) * u, F.base[2] + (F.top[2] - F.base[2]) * u]; };
// a hand's place (m: its move, 0 … 1): over the basetube, then along it to the corner and up the upright to shoulder height
const grip = (side, m) => {
  const bar = [side * GRIP[0], GRIP[1], GRIP[2]], corner = onTube(side, 0.08);
  return m < 0.5 ? lerp(bar, corner, ease(m, 0, 0.5)) : onTube(side, 0.08 + (HANDS.upAt - 0.08) * ease(m, 0.5, 1));
};
export function pilotTargets(k = 0) {
  const a = Math.max(0, Math.min(1, k)) * PILOT.uprightDeg * DEG, H = PILOT.hips;
  // prone: the spine from the hips toward the shoulders (forward, 11° up), the shoulders across to starboard (her right); the feet
  // aft in the pod, toes back, turning out and on to point ahead as the legs come down; the knees toward the ground
  const up = rotD([0, 0.2, -1], a), headUp = [0, 1, 0.12 * (1 - k)], toe = Math.PI * (1 - Math.min(1, k / 0.8));
  // on the bar the palms face down over it and the elbows go out and back, level with the shoulders; on the uprights the palms face
  // the tubes and the elbows hang
  const mL = ease(k, ...HANDS.left), mR = ease(k, ...HANDS.right);
  return {
    hip: H.slice(), up, across: [1, 0, 0],
    hands: [grip(-1, mL), grip(1, mR)],
    elbowPole: [lerp([-1, 0.15, 0.45], [-1, -0.35, 0.25], mL), lerp([1, 0.15, 0.45], [1, -0.35, 0.25], mR)],
    palm: [lerp([0, -1, 0.15], [-1, 0, 0.2], mL), lerp([0, -1, 0.15], [1, 0, 0.2], mR)],
    feet: [rotP([-0.09, H[1] + 0.02, H[2] + 0.84], a), rotP([0.09, H[1] + 0.02, H[2] + 0.84], a)],
    kneePole: [rotD([0, -1, 0.1], a), rotD([0, -1, 0.1], a)], footFwds: [[-Math.sin(toe), 0, -Math.cos(toe)], [Math.sin(toe), 0, -Math.cos(toe)]], footTurn: 0.08,
    headLevel: 0.85, headUp, armReach: 1.06,
  };
}

// the head slot's rows (s · R, and the joint's place) → the helmet's frame: R without the scale, the origin at the head joint
export function headRows(pal, o, J, s, out) {
  for (let r = 0; r < 3; r++) {
    const m0 = pal[o + r * 4], m1 = pal[o + r * 4 + 1], m2 = pal[o + r * 4 + 2];
    out[r * 4] = m0 / s; out[r * 4 + 1] = m1 / s; out[r * 4 + 2] = m2 / s;
    out[r * 4 + 3] = m0 * J[0] + m1 * J[1] + m2 * J[2] + pal[o + r * 4 + 3];
  }
  return out;
}
// without the figure: the head joint 0.56 m forward of the hips, its face ahead (the bind's +z to the wing's −z), turned by k
export function proneHead(k, out) {
  const a = Math.max(0, Math.min(1, k)) * PILOT.uprightDeg * DEG, p = rotP([0, PILOT.hips[1] + 0.12, PILOT.hips[2] - 0.72], a);
  const x = [-1, 0, 0], y = rotD([0, 1, 0], a), z = rotD([0, 0, -1], a);
  for (let r = 0; r < 3; r++) { out[r * 4] = x[r]; out[r * 4 + 1] = y[r]; out[r * 4 + 2] = z[r]; out[r * 4 + 3] = p[r]; }
  return out;
}

export function createGliderPilotRender({ device, reg, sky, shadow, kayakRender }) {
  const look = { ...pickLook(PILOT_LOOK.seed, PILOT_LOOK.o), ...PILOT_LOOK.kit };
  let rig = null, rigClips = null, pal = null, ins = null, insU = null, palBuf = null, insBuf = null, bg = null, bgl = null, detail = false, drawn = false;
  const helmet = new Float32Array(12);
  const stats = { drawn: false, detail: false, calls: 0, triangles: 0 };
  const ensure = (share, clips) => {
    if (!share || !clips) return false;
    if (rig && rigClips === clips && bg && bgl === share.skinBGL) return true;
    rig = createFigureRig(kayakRender.json, clips); rigClips = clips;
    pal = new Float32Array(SLOTS * 12); ins = new Float32Array(IREC * 4); insU = new Uint32Array(ins.buffer);
    palBuf = device.createBuffer({ label: 'glider-pilot-palette', size: pal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    insBuf = device.createBuffer({ label: 'glider-pilot-instance', size: ins.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    bgl = share.skinBGL;
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: palBuf } }, { binding: 1, resource: { buffer: insBuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }, { binding: 5, resource: { buffer: share.afloat } }] });
    return true;
  };
  // rows: the wing's three world rows (render/glider.js); k the upright share; null rows: nothing drawn
  function update(rows, k = 0, { eye = [0, 0, 0], focal = 1000, sunShare = 1, targets = null, cap = false } = {}) {
    drawn = false; stats.drawn = false;
    const share = kayakRender?.share, clips = kayakRender?.clips;
    if (!rows || !ensure(share, clips)) return null;
    rig.pose(look.sex, targets ?? pilotTargets(k), pal, 0);
    share.writeInst(0, rows, 0, -1e4, share.colours({ colour: 'yellow', look }), null, ins, insU);
    const cut = PILOT_LOOK.cut;
    ins[19] = KIT.sailing;   // the long sleeves and trousers over the figure's limbs (render/kayaks.js KIT)
    ins[23] = cut.shirtHem; ins[27] = cut.cuff; ins[31] = cut.hem; ins[35] = cut.knee; ins[39] = cut.elbow;
    // no cap under the helmet; the sailplane's pilot, bareheaded under the glass, wears a sand twill cap (the cap colour: render/kayaks.js)
    if (cap) ins.set(PILOT_LOOK.cap, 44); else ins[47] = 0;
    ins[51] = -sunShare;   // the sun through the wing, and the terrain's shadow over the land (the blade colour's alpha: render/kayaks.js skinLit)
    device.queue.writeBuffer(palBuf, 0, pal); device.queue.writeBuffer(insBuf, 0, ins);
    const d = Math.hypot(eye[0] - rows[3], eye[1] - rows[7], eye[2] - rows[11]);
    detail = 1.8 * focal / Math.max(1, d) > PILOT_DRAW.detailPx;
    drawn = true; stats.drawn = true; stats.detail = detail;
    const hi = kayakRender.json.bones.indexOf('Head');
    return headRows(pal, hi * 12, rig.joints(look.sex)[hi], rig.scale(look.sex), helmet);
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    const share = kayakRender?.share; if (!drawn || !share) return;
    const p = share.parts[look.sex], n = detail ? p.indexCount : p.coreIndexCount ?? p.indexCount;
    pass.setPipeline(reg.get('kayak-skin')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
    pass.drawIndexed(n, 1, p.firstIndex, p.firstVertex, 0);
    stats.calls = 1; stats.triangles = n / 3; c.calls++; c.triangles += n / 3;
  }
  return { update, draw, stats, look };
}
