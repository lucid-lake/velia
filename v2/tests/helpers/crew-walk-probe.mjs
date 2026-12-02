// The crew's walk, measured from the posed figure (render/figureRig.js: the joints as the skin is drawn), for the tests of her
// crossings and the skeleton strips: run a scenario (a pose per time), read every frame's pelvis, neck, hips, knees and ankles
// and which feet are down, then the measures of each frame she is on her feet.
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../../render/kayak/asset.js';
import { createClips } from '../../sim/kayak-clip.js';
import { createFigureRig } from '../../render/figureRig.js';
import { createBoatCrew, worldUpInHull, HALCYON } from '../../render/boat/crew.js';
import { CREW_LOOKS } from '../../render/boatCrew.js';

const asset = await parseKayakAsset(readFileSync(new URL('../../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json, rig = createFigureRig(J, createClips(asset)), bi = (n) => J.bones.indexOf(n);
const sex = CREW_LOOKS.crew.o.sex, Jt = J.figures[sex].joints, pal = new Float32Array(J.slots * 12);
export const SC = rig.scale(sex);
const at = (n) => { const s = bi(n), p = Jt[s], o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(...a), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ang = (h, k, f) => { const a = sub(h, k), b = sub(f, k); return Math.acos(clamp(dot(a, b) / len(a) / len(b), -1, 1)) / DEG; };
const PLANT = HALCYON.sole + 0.085 * SC + 0.002;
export const HZ = 60;

// a tack through the wind at 2 s (dir 1: she starts to port and ends to starboard; -1 the other way), heelDeg each side
export const tack = (dir, heelDeg = 14) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: heelDeg * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0, jibSheet: 0.4, aws: 6, awa: -sw * 40 * DEG }; };

export function run(poseAt, T = 12, sc = SC, opts = { idle: false }) {
  const C = createBoatCrew(opts), F = [];
  for (let i = 0; i < T * HZ; i++) {
    const t = i / HZ, P = poseAt(t); C.step(1 / HZ, P); const tg = C.targets('crew', sc); rig.pose(sex, tg, pal);
    const mv = C.state.mv;
    F.push({ t, any: mv ? `${mv.a.k}>${mv.b.k} ${mv.u.toFixed(2)}` : '', mv: mv && (mv.cross || mv.walk) ? { id: `${mv.a.k}${mv.a.s > 0 ? '+' : '-'}>${mv.b.k}${mv.b.s > 0 ? '+' : '-'}`, cross: !!mv.cross, u: mv.u, dur: mv.dur } : null,
      hip: at('pelvis'), neck: at('neck_01'), head: at('Head'), thighs: [at('thigh_l'), at('thigh_r')], calves: [at('calf_l'), at('calf_r')], feet: [at('foot_l'), at('foot_r')],
      arms: [[at('upperarm_l'), at('lowerarm_l'), at('hand_l'), at('middle_03_l')], [at('upperarm_r'), at('lowerarm_r'), at('hand_r'), at('middle_03_r')]],
      want: tg.feet.map((p) => [p[0], p[1], p[2]]), holds: [...C.state.holds], planted: tg.feet.map((p) => p[1] < HALCYON.sole + 0.085 * sc + 0.002),
      knees: [ang(at('thigh_l'), at('calf_l'), at('foot_l')), ang(at('thigh_r'), at('calf_r'), at('foot_r'))], up: worldUpInHull(P.heel, P.pitch), heel: P.heel });
  }
  return F;
}
// on her feet: walking, her hips inboard of the seats' fronts (nothing to sit on there) or at standing height
export const onFeet = (x) => !!x.mv && (Math.abs(x.hip[0]) < 0.72 || x.hip[1] - HALCYON.sole >= 0.8);
const segDist = (p, a, b) => { const vx = b[0] - a[0], vz = b[2] - a[2], l2 = vx * vx + vz * vz, k = l2 > 0 ? clamp(((p[0] - a[0]) * vx + (p[2] - a[2]) * vz) / l2, 0, 1) : 0; return Math.hypot(p[0] - a[0] - vx * k, p[2] - a[2] - vz * k); };

// the measures over a run's frames (those of the moves `pick` keeps; default: every walk)
export function measure(F, pick = () => true) {
  const r = { n: 0, lead: 0, off: 0, sup: 0, lift: 0, front: -9, straight: 0, tummy: 0, tilt: 0, swingKnee: 0, slide: 0, steps: 0, moves: [], planted: [] };
  const anchor = [null, null];
  let cur = null;
  for (let i = 0; i < F.length; i++) {
    const x = F[i], m = x.mv && pick(x.mv) ? x.mv : null;
    if (m && (!cur || cur.id !== m.id || m.u < cur.u1 - 0.5)) { cur = { id: m.id, cross: m.cross, t0: x.t, t1: x.t, u1: m.u, steps: 0 }; r.moves.push(cur); }
    if (m) { cur.t1 = x.t + 1 / HZ; cur.u1 = m.u; } else cur = null;
    // a planted foot stays where it was set down (the ankle as posed: an over-reached leg would drag it)
    for (let f = 0; f < 2; f++) {
      if (m && x.planted[f]) {
        if (!anchor[f]) { anchor[f] = x.feet[f]; if (F[i - 1]?.mv && !F[i - 1].planted[f]) { r.steps++; cur.steps++; r.planted.push([x.want[f][0], x.want[f][2], x.t]); } }
        else { const d = Math.hypot(x.feet[f][0] - anchor[f][0], x.feet[f][2] - anchor[f][2]); if (d > r.slide) { r.slide = d; r.slideAt = x.t; } }
      } else anchor[f] = null;
    }
    if (!m || !onFeet(x)) continue;
    r.n++;
    const pl = [0, 1].filter((f) => x.planted[f]);
    // the pelvis off its support (the planted ankle, or the line between two), any way
    // on one foot: the pelvis over the foot that bears her (any way), and at the lift of the other
    if (pl.length === 1) { const d = segDist(x.hip, x.feet[pl[0]], x.feet[pl[0]]); if (d > r.sup) { r.sup = d; r.supAt = x.t; } if (F[i - 1]?.planted[1 - pl[0]] && d > r.lift) { r.lift = d; r.liftAt = x.t; } }
    if (pl.length) { const d = pl.length === 2 ? segDist(x.hip, x.feet[0], x.feet[1]) : segDist(x.hip, x.feet[pl[0]], x.feet[pl[0]]); if (d > r.off) { r.off = d; r.offAt = x.t; } }
    for (const f of [0, 1]) if (!x.planted[f] && x.knees[f] > r.swingKnee) { r.swingKnee = x.knees[f]; r.swingAt = x.t; }
    if (x.knees[0] > 170 && x.knees[1] > 170) r.straight++;
    const sp = sub(x.neck, x.hip), tl = Math.acos(clamp(dot(sp, x.up) / len(sp), -1, 1)) / DEG; if (tl > r.tilt) { r.tilt = tl; r.tiltAt = x.t; r.tiltIn = `${m.id} u ${m.u.toFixed(2)}`; }
    // along her way (where the pelvis is going over the next 0.25 s, at 0.24 m/s or more)
    const y = F[Math.min(F.length - 1, i + 15)], d = [y.hip[0] - x.hip[0], 0, y.hip[2] - x.hip[2]], l = len(d); if (l < 0.06) continue;
    const u = [d[0] / l, 0, d[2] / l], hp = dot(x.hip, u), fp = x.feet.map((f) => dot(f, u)), pp = pl.map((f) => fp[f]);
    if (pp.length && hp - Math.max(...pp) > r.lead) { r.lead = hp - Math.max(...pp); r.leadAt = x.t; }
    if (hp - Math.max(...fp) > r.front) r.front = hp - Math.max(...fp);
    if (hp > Math.max(...fp) + 0.05 && hp > dot(x.neck, u) + 0.05) r.tummy++;
  }
  return r;
}
export const line = (r) => `${r.n} frames on her feet; pelvis lead ${r.lead.toFixed(2)} m (${r.leadAt?.toFixed(2)} s), over the stance foot ${r.sup.toFixed(2)} m (${r.supAt?.toFixed(2)} s; at a lift ${r.lift.toFixed(2)} m), off support ${r.off.toFixed(2)} m (${r.offAt?.toFixed(2)} s); swing knee at most ${r.swingKnee.toFixed(0)}° (${r.swingAt?.toFixed(2)} s); both straight ${r.straight}; tummy first ${r.tummy}; torso ${r.tilt.toFixed(1)}° (${r.tiltIn}); slide ${(r.slide * 100).toFixed(1)} cm; ` + r.moves.map((m) => `${m.id} ${(m.t1 - m.t0).toFixed(2)} s ${m.steps} steps`).join(', ');
