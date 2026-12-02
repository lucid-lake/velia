// South Lake's show night on its shore (2026-12-02): the people who watch "Lights on the Lake" from the beaches (Lakeview Commons and
// El Dorado Beach, Lakeside, Nevada, Timber Cove, Pope, Camp Richardson, the Tallac site, Baldwin), the campground fires behind Camp
// Richardson and Nevada beaches, and the spectators' boats at anchor round the barges off Stateline. Where they are is baked once
// from the terrain (tools/v2-fireworks-viewers.mjs → fireworksViewers.json); this file turns that into what the show's renderer
// draws (render/fireworks.js: the people and the fires as its lamps, the boats as its small hull) and the boats' white anchor lights
// on the night's glow list (COLREGs rule 30, the far point lights of render/night.js). Out with the barges (20:30-23:30), lit after
// dusk. Cheap: a few hundred fixed-size points, one instanced draw of a small hull, a few dozen glows; the phone tier (src/core/
// features.js fireworksTier) keeps half the people and half the boats. Pure: no DOM, no GPU; deterministic (the bake's own order).
//   viewerLamps(data, { tier }) → [{ p, col, px, kind }]   kind 5 a warm lantern or a screen's glow (steady), 6 a campfire (flickers),
//                                                          7 a phone held up to film (comes and goes, the most during the show)
//   viewerBoats(data, { tier }) → [{ x, z, yaw }]          the spectators' boats (yaw: the drawn rotation, rad)
//   anchorLights(out, o, { boats, eye, sunElevDeg, cap }) → n glow records (GLOW_FLOATS each), the nearest boats first
import { GLOW_FLOATS, NAV_GLOW, navLevel } from './night.js';
import DATA from './fireworksViewers.json' with { type: 'json' };

export { DATA as VIEWERS };
export const VIEWER = Object.freeze({
  personPx: 1.25, firePx: 3.2, cabinPx: 1.6,   // a point's size on screen (px at 720 lines: render/fireworks.js LAMP_WGSL)
  phoneShare: 0.3, cabinShare: 0.35,           // the share of the people holding a phone up, of the boats with a cabin or cockpit lamp
  mastY: 2.9, cabinY: 1.3,                     // m over the water: the anchor light on the boat's light bar, the cabin's lamp
  anchorMax: 40,                               // the most anchor lights on the glow list (the nearest)
});
const WARM = [[1.0, 0.72, 0.42], [1.0, 0.82, 0.6], [0.95, 0.62, 0.32]], PHONE = [0.75, 0.85, 1.0], FIRE = [1.0, 0.45, 0.12];
const h01 = (a, b) => { let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x5bd1e995, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const thin = (list, tier) => (tier === 'phone' ? list.filter((_, i) => i % 2 === 0) : list);

export function viewerBoats(data = DATA, { tier = 'desktop' } = {}) {
  return thin(data.boats, tier).map(([x, z, deg]) => ({ x, z, yaw: deg * Math.PI / 180 }));
}

export function viewerLamps(data = DATA, { tier = 'desktop' } = {}, V = VIEWER) {
  const lamps = [];
  data.beaches.forEach((b, bi) => thin(b.people, tier).forEach((p, i) => {
    const phone = h01(bi * 1009 + i, 3) < V.phoneShare;
    lamps.push({ p: [p[0], p[1], p[2]], col: phone ? PHONE : WARM[i % WARM.length], px: V.personPx, kind: phone ? 7 : 5 });
  }));
  for (const f of data.campfires) lamps.push({ p: [f[0], f[1], f[2]], col: FIRE, px: V.firePx, kind: 6 });
  viewerBoats(data, { tier }).forEach((b, i) => {
    if (h01(i, 17) >= V.cabinShare) return;
    lamps.push({ p: [b.x, V.cabinY, b.z], col: WARM[1], px: V.cabinPx, kind: 5 });
  });
  return lamps;
}

// the boats' white all-round anchor lights as far point lights (a negative size: render/night.js keeps the nav halo near the eye and
// shrinks and dims it far off), the nearest first, at most cap (the glow list is shared with the marks and the lake's boats)
export function anchorLights(out, o, { boats, eye, sunElevDeg, cap = VIEWER.anchorMax, heightAt = null } = {}, V = VIEWER) {
  const level = navLevel(sunElevDeg);
  if (!(level > 0) || !boats?.length) return 0;
  const room = Math.min(cap, Math.floor((out.length - o) / GLOW_FLOATS));
  if (room <= 0) return 0;
  const order = boats.map((b, i) => ({ i, d: Math.hypot(b.x - eye[0], b.z - eye[2]) })).sort((a, b) => a.d - b.d || a.i - b.i);
  let n = 0;
  for (const { i } of order) {
    if (n >= room) break;
    const b = boats[i], w = o + n * GLOW_FLOATS, y0 = heightAt ? heightAt(b.x, b.z) : 0;
    out[w] = b.x; out[w + 1] = y0 + V.mastY; out[w + 2] = b.z; out[w + 3] = -NAV_GLOW.size * 0.8;
    out[w + 4] = 1.0; out[w + 5] = 0.95; out[w + 6] = 0.85; out[w + 7] = NAV_GLOW.radiance * level;
    n++;
  }
  return n;
}
