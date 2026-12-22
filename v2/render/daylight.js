import { BITS } from './windWater.js';

const wind = BITS.tex | BITS.gust | BITS.caps;
export function dayFrame({ view: f, layout: { offsets: o } }) {
  const n = o.night, s = o.storm, r = o.rain;
  return f[n] === 0 && f[n + 1] === 0 && f[n + 2] === 0 && f[n + 3] === 0 &&
    f[s] === 0 && f[s + 1] === 1 && f[s + 2] === 0 && f[s + 3] === 0 &&
    f[r] === 0 && f[r + 1] === 0 && f[r + 2] === 0 && f[r + 3] === 0 &&
    f[o.mist] === 0 && f[o.mist + 1] === 0 && f[o.windfx + 2] === wind;
}

// Only complete scalar reads are folded. Shared functions and vector reads otherwise
// stay identical to the general shader. No surface setting changes with the pipeline.
export function daySource(src) {
  return src.replace(/\bF\.(storm\.[xzw]|rain\.[xyzw]|night\.[xyzw]|mist\.[xy])\b/g, '0.0')
    .replace(/\bF\.storm\.y\b/g, '1.0').replace(/\bF\.windfx\.z\b/g, wind + '.0');
}

// Build at the deferred water stage. All other states use the original pipelines.
export function addDaylight(reg, name, desc, source, clear = false) {
  if (reg.phoneLoad) return;   // Sail uses the full all-hours shader at every sun angle
  const prev = reg.group('water-alt');
  const code = daySource(source);
  const module = reg.shader(name, clear ? noonSource(code).replaceAll('CL.f.w', '0.0') : code);
  reg.add(name, { ...desc, vertex: { ...desc.vertex, module }, fragment: { ...desc.fragment, module } });
  reg.group(prev);
}

export function clearDeck(U, high) {
  return high === 0 || U.view[U.layout.offsets.sun] >= 0;
}

// With the noon grade fully engaged (40 degrees), the evening tint, ridge
// shadow, alpenglow and twilight weights are all exactly zero.
export function noon(U) {
  const o = U.layout.offsets;
  return U.view[o.skyNoon] === 1 && U.view[o.sun + 1] >= 0.6;
}

export function noonSource(code) {
  return code.replaceAll('F.skyNoon.x', '1.0').replaceAll('LOW_SUN_POSSIBLE = true', 'LOW_SUN_POSSIBLE = false');
}
