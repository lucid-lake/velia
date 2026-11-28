// The Chart dial at a glance (owner, 2026-11-28: "with a quick glance i did not find the direction and where we are"): the two
// answers the round mini map gives in one look, which way she heads and where she is. Pure: no DOM; src/ui/chartplotter.js draws
// what these return (its `glance` option, v2/ui/sail.js).
//   north-up by default: players know Lake Tahoe's outline north-up (the bay opening east, the long lake north), so the shore on the
//     dial matches the lake in their head; the boat mark turns with her heading. ?chartup=head keeps the old heading-up card.
//   the zoom: the smallest of GLANCE.scales (the rim's radius, m) with land and one landmark (a birthplace or an anchorage other than
//     the one she is at) inside GLANCE.fit of the rim, so a shore she can name is always on the card; a step down waits for a margin
//   the place line: where she IS in plain words, from the map's own names: a birthplace she is at ("Lakeside Marina", "Off
//     Fannette"), a named point she is off ("Off Emerald Point"), Emerald Bay inside the bay, "Mid-lake" far from every shore, else the
//     region's name ("South Lake Tahoe")
//   glanceScale(probe, prevR)  → { rimM, ringNm, label }   probe: { landM, markM } (distances, Infinity: none within reach)
//   probeAround(heightAt, x, z, marks) → { landM, markM }   land: the nearest ground above the lake on 24 bearings, out to reach
//   placeLine({ x, z }, { places, names, regions, landM }) → a short string (≤ GLANCE.maxChars)
//   chartUp(flag)              → 'north' | 'head'   (?chartup=head: heading-up)
import { NAMES } from './chartModel.js';
import { regionsOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

export const GLANCE = Object.freeze({
  scales: Object.freeze([1600, 3200, 6400, 12800]),   // m from the dial's centre to its rim, one step doubles (1600: all of Emerald Bay)
  rings: Object.freeze([0.5, 1, 2, 4]),                // nm: the range ring drawn at each scale (its label is the scale label)
  fit: 0.7,          // × the rim: the land and the landmark lie inside this (the compass band takes the outer fifth)
  fitIn: 0.55,       // × the rim: a step in waits until both lie inside this on the smaller scale (no flapping on a boundary)
  hereM: 250,        // a landmark closer than this is where she is, not one to find her by
  atM: 320,          // a birthplace closer than this names the place line ("Off Fannette")
  offM: 900,         // a named point on the land closer than this: "Off <name>"
  midM: 1500,        // every shore farther than this: "Mid-lake" (outside Emerald Bay)
  bearings: 24,
  maxChars: 18,      // the place line fits the dial's foot at 176 px
});

export const chartUp = (flag) => (flag === 'head' ? 'head' : 'north');   // flag: ?chartup= (v2/engine/flags.js)

// the probe: the nearest land (ground above the lake, the shore itself) on n bearings, out to the largest scale's fit; and the
// nearest landmark past hereM. heightAt(x, z): m above the lake (negative: the bed). marks: [{ x, z }].
export function probeAround(heightAt, x, z, marks = [], { n = GLANCE.bearings, reach = GLANCE.scales.at(-1) * GLANCE.fit } = {}) {
  let landM = Infinity;
  for (let i = 0; i < n; i++) {
    const b = (i * 2 * Math.PI) / n, sx = Math.sin(b), sz = -Math.cos(b);
    for (let d = 20; d <= Math.min(reach, landM); d += Math.max(20, d * 0.06)) if (heightAt(x + sx * d, z + sz * d) > 0) { landM = Math.min(landM, d); break; }
  }
  let markM = Infinity;
  for (const m of marks) { const d = Math.hypot(m.x - x, m.z - z); if (d >= GLANCE.hereM && d < markM) markM = d; }
  return { landM, markM };
}

// the scale: the smallest whose fit holds the land and a landmark; prevR (the scale shown now) steps in only past the margin
export function glanceScale({ landM = Infinity, markM = Infinity } = {}, prevR = null) {
  const S = GLANCE.scales, need = Math.max(landM, markM), top = S.length - 1;
  const first = (k) => { const j = S.findIndex((r) => need <= r * k); return j < 0 ? top : j; };
  let i = first(GLANCE.fit);
  const p = S.indexOf(prevR);
  if (p > i) i = Math.min(p, first(GLANCE.fitIn));   // a step in: only as far as the margin allows
  const nm = GLANCE.rings[i];
  return { rimM: S[i], ringNm: nm, label: `${nm === 0.25 ? '¼' : nm === 0.5 ? '½' : nm} nm` };
}

const inBay = (rows, x, z) => { const r = rows.find((q) => q.id === 'emerald-bay'); return !!r && Math.hypot(x - r.centre[0], z - r.centre[1]) < r.radiusM; };
const fits = (s) => s.length <= GLANCE.maxChars;

// where she is, in a few words. places: the birthplaces [{ name, x, z }]; names: the chart's names (chartModel NAMES' shape);
// regions: the region rows; landM: the nearest land (probeAround), Infinity: none in reach
export function placeLine(boat, { places = [], names = NAMES, regions = regionsOf(CURRENT_WATERS), landM = Infinity } = {}) {
  if (!boat) return '';
  const { x, z } = boat, d = (p) => Math.hypot(p.x - x, p.z - z);
  let best = null, bd = GLANCE.atM;
  for (const p of places) { const q = d(p); if (q < bd && fits(p.name)) { bd = q; best = p.name; } }
  if (best) return best;
  // inside Emerald Bay the bay is the answer (its points are all "off" something)
  const bay = inBay(regions, x, z);
  if (bay && landM < GLANCE.midM) {
    for (const n of names) if (n.kind === 'water' && n.cls === 'B' && d(n) < GLANCE.atM && fits(n.text)) return n.text;   // the narrows
    return 'Emerald Bay';
  }
  if (!(landM < GLANCE.midM)) return 'Mid-lake';
  let off = null, od = GLANCE.offM;
  for (const n of names) { if (n.kind !== 'land' || n.cls === 'A') continue; const q = d(n), t = `Off ${n.text}`; if (q < od && fits(t)) { od = q; off = t; } }
  if (off) return off;
  // the region she is in: the nearest centre within its radius; its label, the open lake's own name past them
  let reg = null, rd = Infinity;
  for (const r of regions) { const q = Math.hypot(x - r.centre[0], z - r.centre[1]); if (q < r.radiusM && q < rd) { rd = q; reg = r; } }
  const t = reg?.label?.text ?? reg?.name ?? 'Lake Tahoe';
  return fits(t) ? t : reg?.name ?? 'Lake Tahoe';
}
