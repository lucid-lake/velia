// The glider's sound, pure: the coded wind bed (audio/bedsMix.js stepWind) fed the pilot's airspeed as the wind at the ear, then
// adjusted the way a flying ear hears it. No Web Audio here; the page's beds apply the result (main.js bedsInput's windAdjust).
//   gliderWind(o, s) → o   o: stepWind's output (gains, hz, rate, pan, shots); s: { airspeed, vTrim, vTop?, vs, edge, core, hAgl, overWater, craft,
//     brake, hOver, shots, hiss, cut }   craft: a VOICES row's id (the hang glider when absent); brake: 0..1, the brakes pulled (the paraglider's);
//     hOver: the feet over the surface (the crowns, the ground, the lake); shots: this frame's crown swishes (createCrownSwish), passed on;
//     hiss: 0..1 the feet's spray on a skim (sim/glider/skim.js), its hiss at GLIDER_WIND.hiss; cut: 0..1, the crash's silence (1: the rush
//     and the wires gone: the silence is the hit; living/gliderCrash.js)
//   const sw = createCrownSwish(); sw.step(dt, wing, treeTop, out) → out   wing { x, y, z (the feet), vx, vz (the ground track) }, treeTop(x, z)
//     the trees' top there (m above the lake), NaN where none stand: each
//     crown top that passes abeam within SWISH.nearM of the feet this frame gives one shot { gain, pan } (gain SWISH.gain × (1 − d /
//     nearM), pan by its side, −1 left), at most SWISH.perS a second. The crowns: one a SWISH.cellM cell at a hashed place in it, its
//     top the canopy's ± SWISH.jitterM
// The wind's own level saturates by 9 m/s (src/audio.js mixAt), and the hang glider flies from 10 to 21 m/s, so the rush gets a gain
// that grows with speed: (V / Vtrim)^1.2 within 0.6–1.8. Near the stall the rush thins and darkens (−3 dB and 80 % of its cutoff at
// the stall, nothing by 1.15 × the stall); a thermal's edge deepens the buffeting, its core smooths it by up to 40 %. The lake's lap
// fades out by 30 m over the water (none over land) and the shore's birds by 150 m: there is no lap at 300 m.
// Each craft's own voice on the same bed: the paraglider's rush sits lower (the canopy and lines far over the ear, 40 km/h against the
// hang glider's 43: rush × 0.85 of its cutoff) and its canopy flutters on the brakes (the buffet deepens with them, up to flutter). The
// sailplane's pilot sits behind glass in a smooth airframe: the air is a hiss over the canopy, brighter (rush × 1.5 of the cutoff),
// quieter (gain × 0.7), with a third of the buffet; it still rises with the speed, so a 150 km/h run sounds faster than trim.
// The dive (s.vTop: the craft's top speed, vTrim its trim): from trim to top the rush brightens (its cutoff up to topHz × its own) and
// gains up to topGain more, past the gain's cap, so a dive's speed is heard.
// Low over the surface the rush gains (the ground's own: + rushNear × smooth(30 m, 5 m, hOver)), and each crown top that passes close
// gives one short swish of band-passed noise (1.2–3 kHz, 80 ms: audio/beds.js plays the shots), panned to its side.
import { smooth } from '../../src/sim/core/math.js';

export const VOICES = Object.freeze({ hang: Object.freeze({ rush: 1, flutter: 0, gain: 1, buffet: 1 }), para: Object.freeze({ rush: 0.85, flutter: 0.25, gain: 1, buffet: 1 }),
  sailplane: Object.freeze({ rush: 1.5, flutter: 0, gain: 0.7, buffet: 0.35 }) });

export const GLIDER_WIND = Object.freeze({ gainExp: 1.2, gain: Object.freeze([0.6, 1.8]), stall: Object.freeze([1.0, 1.15]), stallGain: 0.7, stallHz: 0.8,
  edgeBuffet: 0.20, coreSmooth: 0.4, lap: Object.freeze([3, 30]), birds: Object.freeze([30, 150]), rushNear: 0.25, rushM: Object.freeze([30, 5]), hiss: 0.08,
  topHz: 0.5, topGain: 0.4 });
export const SWISH = Object.freeze({ nearM: 8, gain: 0.05, perS: 6, cellM: 7, jitterM: 2.5, panM: 6 });

export function gliderWind(o, s, K = GLIDER_WIND) {
  const V = Math.max(0, s.airspeed ?? 0), vt = s.vTrim > 0 ? s.vTrim : 12, vs = s.vs > 0 ? s.vs : 10;
  const st = smooth(K.stall[0], K.stall[1], V / vs);
  const gainK = Math.min(K.gain[1], Math.max(K.gain[0], (V / vt) ** K.gainExp)) * (K.stallGain + (1 - K.stallGain) * st);
  const voice = VOICES[s.craft] ?? VOICES.hang;
  o.gains.wind *= gainK * voice.gain * (1 + K.rushNear * smooth(K.rushM[0], K.rushM[1], s.hOver ?? Infinity));
  o.hz.wind *= (K.stallHz + (1 - K.stallHz) * st) * voice.rush;
  if (s.vTop > vt) {
    const fast = Math.max(0, Math.min(1, (V - vt) / (s.vTop - vt)));
    o.gains.wind *= 1 + K.topGain * fast; o.hz.wind *= 1 + K.topHz * fast;
  }
  o.rate.buffetDepth = (o.rate.buffetDepth + K.edgeBuffet * (s.edge ?? 0) + voice.flutter * Math.max(0, Math.min(1, s.brake ?? 0))) * (1 - K.coreSmooth * (s.core ?? 0)) * voice.buffet;
  const h = Math.max(0, s.hAgl ?? 0);
  o.gains.lap *= s.overWater ? 1 - smooth(K.lap[0], K.lap[1], h) : 0;
  o.gains.birds *= 1 - smooth(K.birds[0], K.birds[1], h);
  o.gains.loon *= 1 - smooth(K.birds[0], K.birds[1], h);
  const quiet = 1 - Math.max(0, Math.min(1, s.cut ?? 0));
  o.gains.wind *= quiet; if (o.gains.rig != null) o.gains.rig *= quiet;
  o.pan.wind = 0; o.pan.rig = 0;
  if (s.seated && s.craft === 'sailplane') {
    // The shell damps the upper wind. Pressure at the tips biases the
    // stereo field toward the rising wing. The panel rings under load.
    const side = Math.tanh(s.spanLift ?? 0);
    const brakes = Math.max(0, Math.min(1, s.spoiler ?? 0));
    const flex = Math.min(1, Math.abs((s.load ?? 1) - 1) + 0.4 * Math.abs(s.gust ?? 0));
    o.hz.wind *= 0.78 + 0.12 * brakes;
    o.pan.wind = -0.22 * side;
    o.rate.buffetDepth += 0.14 * brakes + 0.08 * flex;
    o.gains.airframe = quiet * smooth(5, 16, V) * (0.028 + 0.21 * flex + 0.12 * brakes);
    o.hz.airframe = 96 + Math.min(60, V) * 1.7;
  }
  if (s.shots?.length && o.shots) o.shots.push(...s.shots);
  o.gains.hiss = K.hiss * Math.max(0, Math.min(1, s.hiss ?? 0));
  return o;
}

// a cell's crown: its place (a hash of the cell) and its top's offset (m)
const hash2 = (i, j, k) => { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
export function createCrownSwish(W = SWISH) {
  let last = null, t = 0, k = 0;
  const times = new Float64Array(W.perS).fill(-Infinity);   // the last perS shots' times: a new one only a second after the oldest
  return {
    reset() { last = null; times.fill(-Infinity); },
    step(dt, wing, treeTop, out = []) {
      out.length = 0;
      t += dt;
      const vh = Math.hypot(wing.vx, wing.vz);
      if (!last || !(vh > 0.5)) { last = { x: wing.x, z: wing.z }; return out; }
      // A retry or a placement can skip kilometres. Only sweep the
      // continuous track, allowing one cell for the step accumulator.
      if (Math.hypot(wing.x - last.x, wing.z - last.z) > vh * dt + W.cellM) {
        last.x = wing.x; last.z = wing.z;
        times.fill(-Infinity);
        return out;
      }
      const ux = wing.vx / vh, uz = wing.vz / vh, C = W.cellM, R = W.nearM;
      const x0 = Math.min(last.x, wing.x) - R, x1 = Math.max(last.x, wing.x) + R, z0 = Math.min(last.z, wing.z) - R, z1 = Math.max(last.z, wing.z) + R;
      for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) {
        const cx = (i + hash2(i, j, 1)) * C, cz = (j + hash2(i, j, 2)) * C;
        // abeam this frame: the crown was ahead of last frame's place and is now behind this frame's (along the track)
        if (!((cx - last.x) * ux + (cz - last.z) * uz > 0 && (cx - wing.x) * ux + (cz - wing.z) * uz <= 0)) continue;
        const top = treeTop(cx, cz) + W.jitterM * (2 * hash2(i, j, 3) - 1), side = (cx - wing.x) * uz - (cz - wing.z) * ux;   // + on the right
        if (!(top > 0)) continue;
        const d = Math.hypot(side, wing.y - top);
        if (d >= R || t - times[k] < 1) continue;
        times[k] = t; k = (k + 1) % W.perS;
        out.push({ gain: W.gain * (1 - d / R), pan: Math.max(-1, Math.min(1, side / W.panM)) });
      }
      last.x = wing.x; last.z = wing.z;
      return out;
    },
  };
}
