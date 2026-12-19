// Cache the low and high altitude endpoints. Intermediate heights keep the general pipeline.
// Match the uploaded floats, including debug switches and independent weather fades.
import { AIR_WATER } from './waterAir.js';
import { SURF_BITS, SURF_DEFAULT } from './water-surface.js';
import { dayFrame, daySource, clearDeck, noon, noonSource } from './daylight.js';

export function dayWater(U, bits, high, band, shore, wake) {
  if (band !== 0 || !dayFrame(U)) return 'water';
  const f = U.view, o = U.layout.offsets;
  // highShare is zero either with no deck or when its directional weight is zero.
  if (!clearDeck(U, high)) return 'water';
  const y = f[o.cam + 1];
  // awEye is exactly zero at boat height with either setting. Use the same
  // shader so toggling the inactive layer cannot change rounding.
  if (y <= AIR_WATER.eye[0] && (bits === SURF_DEFAULT || bits === (SURF_DEFAULT & ~SURF_BITS.air))) return 'water-day';
  if (bits !== SURF_DEFAULT) return 'water';
  if (y < AIR_WATER.eye[1] || shore || !Number.isFinite(y)) return 'water';
  if (noon(U) && (!wake || wake.simple)) return 'water-noon';
  return 'water-air';
}

export function addDayWater(reg, desc, source) {
  const prev = reg.group('water-alt');
  const common = daySource(source).replace(/\b(NU\.p\.x|CL\.f\.w)\b/g, '0.0')
    .replaceAll('u32(SU.hs.w)', SURF_DEFAULT + 'u');
  for (const name of ['water-day', 'water-air', 'water-noon']) {
    const air = name !== 'water-day';
    let code = common.replaceAll('= awEye();', air ? '= 1.0;' : '= 0.0;');
    if (name === 'water-noon') {
      code = noonSource(code).replace(/\bWAKEU\.(cr\.w|vs\.w|cr2\.w|lee\.x)\b/g, '0.0');
    }
    const module = reg.shader(name, air ? code.replaceAll('SH[0] != 0u', 'false') : code);
    reg.add(name, { ...desc, vertex: { ...desc.vertex, module }, fragment: { ...desc.fragment, module } });
  }
  reg.group(prev);
}
