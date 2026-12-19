// The body never runs ahead of its feet (v2/render/boat/crew.js STEP): crossing the cockpit either way (a tack from port, a tack
// from starboard), while she walks upright the pelvis is at most 0.2 m past both feet along her way (the swing foot comes through
// before the body goes on; its lead over the stance foot is logged), both legs are never straight at once, the pelvis is never the front-most point
// of her (ahead of both feet and her chest: the "tummy first" fold), and the torso stays within 22° of the world's up. Read from
// the posed figure (render/figureRig.js), as the skin is drawn; her way is where the pelvis is going over the next 0.25 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { createBoatCrew, worldUpInHull, HALCYON } from '../render/boat/crew.js';
import { CREW_LOOKS } from '../render/boatCrew.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json, rig = createFigureRig(J, createClips(asset)), bi = (n) => J.bones.indexOf(n);
const sex = CREW_LOOKS.crew.o.sex, sc = rig.scale(sex), Jt = J.figures[sex].joints, pal = new Float32Array(J.slots * 12);
const at = (n) => { const s = bi(n), p = Jt[s], o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(...a), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const knee = (h, k, f) => { const a = sub(h, k), b = sub(f, k); return Math.acos(clamp(dot(a, b) / len(a) / len(b), -1, 1)) / DEG; };
const PLANT = HALCYON.sole + 0.085 * sc + 0.002;

function cross(dir, fps) {
  const tack = (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0, jibSheet: 0.4, aws: 6, awa: -sw * 40 * DEG }; };
  const C = createBoatCrew({ idle: false }), F = [];
  for (let t = 0; t < 12; t += 1 / fps) {
    const P = tack(t); C.step(1 / fps, P); const T = C.targets('crew', sc); rig.pose(sex, T, pal);
    const mv = C.state.mv;
    F.push({ moving: !!(mv && (mv.cross || mv.walk)), hip: at('pelvis'), neck: at('neck_01'), feet: [at('foot_l'), at('foot_r')], planted: T.feet.map((p) => p[1] < PLANT),
      knees: [knee(at('thigh_l'), at('calf_l'), at('foot_l')), knee(at('thigh_r'), at('calf_r'), at('foot_r'))], up: worldUpInHull(P.heel, P.pitch) });
  }
  const r = { ahead: 0, front: -9, straight: 0, tummy: 0, tilt: 0, n: 0 };
  for (let i = 0; i + fps / 4 < F.length; i++) {
    const x = F[i], y = F[i + fps / 4]; if (!x.moving || !(Math.abs(x.hip[0]) < 0.72 || x.hip[1] - HALCYON.sole >= 0.8)) continue;   // (on her feet, upright or crouched to the holds: inboard of the seats' fronts or at standing height; rising off and sitting back onto a seat the hips pass the feet, as anyone's do)
    const d = [y.hip[0] - x.hip[0], 0, y.hip[2] - x.hip[2]], l = len(d); if (l < 0.06) continue;   // (walking: at least 0.24 m/s on her way)
    const u = [d[0] / l, 0, d[2] / l], hp = dot(x.hip, u), fp = x.feet.map((f) => dot(f, u)), pl = fp.filter((_, k) => x.planted[k]);
    r.n++;
    if (pl.length && hp - Math.max(...pl) > r.ahead) { r.ahead = hp - Math.max(...pl); r.at = i / fps; }
    if (x.knees[0] > 170 && x.knees[1] > 170) r.straight++;
    if (hp - Math.max(...fp) > r.front) { r.front = hp - Math.max(...fp); r.frontAt = i / fps; }
    if (hp > Math.max(...fp) + 0.05 && hp > dot(x.neck, u) + 0.05) r.tummy++;
    const sp = sub(x.neck, x.hip); r.tilt = Math.max(r.tilt, Math.acos(clamp(dot(sp, x.up) / len(sp), -1, 1)) / DEG);
  }
  return r;
}

for (const fps of [60, 20]) test(fps + ' fps ' + 'crossing either way: the pelvis not past both feet, never both knees straight, never tummy first, the torso upright', () => {
  for (const [dir, name] of [[1, 'port to starboard'], [-1, 'starboard to port']]) {
    const r = cross(dir, fps);
    console.log(`${name}: ${r.n} walking frames; the pelvis at most ${r.ahead.toFixed(2)} m over its stance foot (at ${r.at?.toFixed(2)} s) and ${r.front.toFixed(2)} m past its front foot (at ${r.frontAt?.toFixed(2)} s); both knees straight ${r.straight}; tummy first ${r.tummy}; torso tilt ${r.tilt.toFixed(0)}°`);
    assert.ok(r.n > fps / 2, `${name}: she walked (${r.n} frames)`);
    assert.ok(r.front <= 0.2, `${name}: the pelvis ${r.front.toFixed(2)} m past both feet (the swing foot lands ahead of it before it passes)`);
    assert.equal(r.straight, 0, `${name}: ${r.straight} frames with both knees straight`);
    assert.equal(r.tummy, 0, `${name}: ${r.tummy} frames with the pelvis the front-most point`);
    assert.ok(r.tilt <= 22, `${name}: the torso ${r.tilt.toFixed(0)}° off the world's up`);
  }
});
