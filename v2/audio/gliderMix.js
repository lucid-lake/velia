// The glider's sound, pure: the coded wind bed (audio/bedsMix.js stepWind) fed the pilot's airspeed as the wind at the ear, then
// adjusted the way a flying ear hears it. No Web Audio here; the page's beds apply the result (main.js bedsInput's windAdjust).
//   gliderWind(o, s) → o   o: stepWind's output (gains, hz, rate, pan); s: { airspeed, vTrim, vs, edge, core, hAgl, overWater, craft, brake, cut }
//   craft: a VOICES row's id (the hang glider when absent); brake: 0..1, the brakes pulled (the paraglider's); cut: 0..1, the crash's
//   silence (1: the rush and the wires gone: the silence is the hit; living/gliderCrash.js)
// The wind's own level saturates by 9 m/s (src/audio.js mixAt), and the hang glider flies from 10 to 21 m/s, so the rush gets a gain
// that grows with speed: (V / Vtrim)^1.2 within 0.6–1.8. Near the stall the rush thins and darkens (−3 dB and 80 % of its cutoff at
// the stall, nothing by 1.15 × the stall); a thermal's edge deepens the buffeting, its core smooths it by up to 40 %. The lake's lap
// fades out by 30 m over the water (none over land) and the shore's birds by 150 m: there is no lap at 300 m.
// Each craft's own voice on the same bed: the paraglider's rush sits lower (the canopy and lines far over the ear, 40 km/h against the
// hang glider's 43: rush × 0.85 of its cutoff) and its canopy flutters on the brakes (the buffet deepens with them, up to flutter). The
// sailplane's pilot sits behind glass in a smooth airframe: the air is a hiss over the canopy, brighter (rush × 1.5 of the cutoff),
// quieter (gain × 0.7), with a third of the buffet; it still rises with the speed, so a 150 km/h run sounds faster than trim
import { smooth } from '../../src/sim/core/math.js';

export const VOICES = Object.freeze({ hang: Object.freeze({ rush: 1, flutter: 0, gain: 1, buffet: 1 }), para: Object.freeze({ rush: 0.85, flutter: 0.25, gain: 1, buffet: 1 }),
  sailplane: Object.freeze({ rush: 1.5, flutter: 0, gain: 0.7, buffet: 0.35 }) });

export const GLIDER_WIND = Object.freeze({ gainExp: 1.2, gain: Object.freeze([0.6, 1.8]), stall: Object.freeze([1.0, 1.15]), stallGain: 0.7, stallHz: 0.8,
  edgeBuffet: 0.20, coreSmooth: 0.4, lap: Object.freeze([3, 30]), birds: Object.freeze([30, 150]) });

export function gliderWind(o, s, K = GLIDER_WIND) {
  const V = Math.max(0, s.airspeed ?? 0), vt = s.vTrim > 0 ? s.vTrim : 12, vs = s.vs > 0 ? s.vs : 10;
  const st = smooth(K.stall[0], K.stall[1], V / vs);
  const gainK = Math.min(K.gain[1], Math.max(K.gain[0], (V / vt) ** K.gainExp)) * (K.stallGain + (1 - K.stallGain) * st);
  const voice = VOICES[s.craft] ?? VOICES.hang;
  o.gains.wind *= gainK * voice.gain;
  o.hz.wind *= (K.stallHz + (1 - K.stallHz) * st) * voice.rush;
  o.rate.buffetDepth = (o.rate.buffetDepth + K.edgeBuffet * (s.edge ?? 0) + voice.flutter * Math.max(0, Math.min(1, s.brake ?? 0))) * (1 - K.coreSmooth * (s.core ?? 0)) * voice.buffet;
  const h = Math.max(0, s.hAgl ?? 0);
  o.gains.lap *= s.overWater ? 1 - smooth(K.lap[0], K.lap[1], h) : 0;
  o.gains.birds *= 1 - smooth(K.birds[0], K.birds[1], h);
  o.gains.loon *= 1 - smooth(K.birds[0], K.birds[1], h);
  const quiet = 1 - Math.max(0, Math.min(1, s.cut ?? 0));
  o.gains.wind *= quiet; if (o.gains.rig != null) o.gains.rig *= quiet;
  o.pan.wind = 0; o.pan.rig = 0;
  return o;
}
