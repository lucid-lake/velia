// The dials' north star (owner, 2026-11-25; the design: the private research note 98), the cues both dials read. Two dials with one
// job each:
//   the Chart (geo-centric: a compass and the mini map, src/ui/chartplotter.js poi/shoreWarn/glance): north-up since 2026-11-28
//     (ui/chart/chartGlance.js: a shore and a landmark always in view, an amber N, the bold boat mark, where she is in words), the
//     shore and the shallows as amber arcs on the compass band, the depth; a set mark's row and line
//   the Coach (boat-centric: a new sailor's cheat sheet, src/ui/captainView.js coach): no action words (owner 2026-11-25: too
//     noisy): the sail colours (amber on a sail that needs trim), the point of sail, windward and leeward, SPEED and WIND
// The experts' numbers are PRO's layer on the two dials (2026-11-28; src/ui/captainView.js coachPro: the Coach's bezel marks, its VMG
// and TGT subdials; the Chart's COG, bearing and laylines to a set mark). Pure helpers, exported for the tests.
import { DIAL_MODULES } from './dials.js';
import { BEZEL } from '../../src/ui/proBezel.js';
const BZ = BEZEL.widthPx;

const DEG = Math.PI / 180;
export const DIALS_V2 = Object.freeze({
  boatK: 1.0,          // × --lk-d: both dials' size (was 0.8: the words and the mini map need the room)
  liftPx: 26,          // px above --lk-by: the larger circles clear the cockpit's fold tabs in the bottom corners (was 12)
  overHeelDeg: 20,     // heel past this (smoothed) is overpowered, the main amber (the auto-reef starts at 21°)
  luffFill: 0.5,       // a sail's fill under this is luffing
  stallAt: 0.6,        // a sail's stall over this (and the wind forward of 80°) is stalled
  hereM: 200,          // a point of interest closer than this is where she is: the next one is shown
  poiShort: Object.freeze({ mark: 'Mark', anchorage: 'Anch', race: 'Mark', birthplace: 'Harbour' }),   // with PRO's bearing: the row stays inside the circle
  poiKinds: Object.freeze({ mark: 'Mark', birthplace: 'Harbour', anchorage: 'Anchorage', race: 'Next mark' }),
  shoreReachM: 240,    // the shore arcs: land or shallow water this close, on 24 bearings
  shoreStepM: 30,
  shoreDepthM: 2.2,    // shallower than this (the draft 1.6 m + 0.6 m) counts
});

// One sail's state, which colours it: 'draw' | 'luff' (fill under luffFill) | 'stall' (stalled, wind forward of 80°). s: the boat state;
// sail: 'main' | 'jib'. The Coach shows it as amber on the sail and says nothing.
export function trimCue(s, sail = 'main') {
  if (!s) return { state: 'draw' };
  const fill = sail === 'jib' ? s.jibFill ?? 1 : s.mainFill ?? 1, stall = sail === 'jib' ? s.jibStall ?? 0 : s.mainStall ?? 0;
  const awa = Math.abs(s.apparentWind?.angle ?? 0);
  if (fill < DIALS_V2.luffFill) return { state: 'luff' };
  if (stall > DIALS_V2.stallAt && awa < 80 * DEG) return { state: 'stall' };
  return { state: 'draw' };
}
// Overpowered: the heel past overHeelDeg (heelDeg smoothed by the caller); the main goes amber
export const heelCue = (heelDeg) => Math.abs(heelDeg) > DIALS_V2.overHeelDeg;

// The single nearest point of interest: the set mark first (or the next race mark), else the nearest of the rest.
// boat { x, z }; list [{ kind, name, x, z }] → { kind, name, x, z, dM, brgDeg (true, 0 = north) } | null
// World axes: +x east, −z north (the chart's own: view.dirPx(0) points up for north).
export function nearestPoi(boat, list = []) {
  if (!boat || !list.length) return null;
  const first = list.find((p) => p.kind === 'mark' || p.kind === 'race');
  let best = first ?? null, bd = Infinity;
  if (!best) for (const p of list) { const d = Math.hypot(p.x - boat.x, p.z - boat.z); if (d >= DIALS_V2.hereM && d < bd) { bd = d; best = p; } }
  if (!best) return null;
  const dx = best.x - boat.x, dz = best.z - boat.z;
  return { ...best, dM: Math.hypot(dx, dz), brgDeg: ((Math.atan2(dx, -dz) / DEG) % 360 + 360) % 360 };
}
// nm for the chart's foot: under 1 nm to two places, else one
export const nmText = (m) => { const nm = m / 1852; return nm < 1 ? nm.toFixed(2).replace(/^0/, '') : nm.toFixed(1); };

// ---- the dials' layout: both at 1.0 x --lk-d (the words and the mini map need the room); a phone's compact Coach keeps the boat, the
// sails' colours and SPEED, and its tap-to-enlarge brings the words and the rows back ----
const CSS = `
:root.lk-dm.lk-dv2:not(.lk-flat):not(.lk-flat):not(.lk-flat){--lk-dmw:round(calc(var(--lk-d) * ${DIALS_V2.boatK}),1px);--lk-edge-foot:calc(var(--lk-by) + ${DIALS_V2.liftPx}px + var(--lk-dmw) + ${DIAL_MODULES.gap}px)}
:root.lk-dm.lk-dv2:not(.lk-flat):not(.lk-flat):not(.lk-flat) .lk-chart .small{width:var(--lk-dmw);height:var(--lk-dmw);left:calc(var(--lk-dm-cx,calc(var(--lk-mx) + var(--lk-sal,0px) + var(--lk-dmw) / 2)) - var(--lk-dmw) / 2);bottom:calc(var(--lk-by) + ${DIALS_V2.liftPx}px)}
:root.lk-dv2 .lk-chart .small .poi i{text-transform:none;letter-spacing:.02em}
:root.lk-dv2 .lk-chart .small .cogr[hidden]{display:none}
:root.lk-dm.lk-dv2:not(.lk-flat):not(.lk-flat):not(.lk-flat) .lk-cv{--d:var(--lk-dmw);left:calc(var(--lk-dm-wx,calc(100vw - var(--lk-mx) - var(--lk-sar,0px) - var(--lk-dmw) / 2)) - var(--lk-dmw) / 2);bottom:calc(var(--lk-by) + ${DIALS_V2.liftPx}px)}
:root.lk-dm.lk-dv2:not(.lk-flat):not(.lk-flat):not(.lk-flat):not(.lk-cockpit):has(#hands) .lk-cv{left:calc(100vw - ${DIAL_MODULES.hands}px - var(--lk-sar,0px) - var(--lk-dmw))}
:root.lk-dm.lk-dv2.lk-flat:not(.lk-fl-wup) .lk-cv.coach :is(.cg,.rw.c1,.rw.c3){display:none}
/* a phone's enlarged Coach is still small: the point of sail; windward, leeward and PRO's layer stay off */
:root.lk-dm.lk-dv2.lk-flat .lk-cv.coach :is(.cg .ww,.cg .lw,.cg .aw,.lk-bz,.rw.c1 .tw){display:none}
/* PRO's bezel (src/ui/proBezel.js, 20 px round each face) grows outward: the face never moves; at the screen's side its outer lip may
   be cut by a few px (no numeral stands there). The chart's pane lets its ring out and clips its own canvas round; the perf panel
   beside the Coach steps clear of the ring */
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-chart .small.pro{overflow:visible}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-chart .small.pro canvas{clip-path:circle(50%)}
:root.lk-flat .lk-bz{display:none}
:root.lk-dm.lk-dv2.lk-sky:not(.lk-flat):not(.v2-regatta):has(.lk-cv.pro) .lk-perf{translate:-${BZ}px 0}
/* the Coach's face (round 3): the boat the hero; SPEED (label over number) at the lower left beside the stern, WIND at the lower
   right, on a navy halo, no scrim band; the point of sail one small word at the foot (PRO drops it); windward and leeward by the rim */
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .dial::after{display:none}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .inr{top:0;bottom:0;display:block}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw{position:absolute;line-height:1;text-shadow:0 0 3px rgb(var(--lk-brand-navy) / .95),0 0 7px rgb(var(--lk-brand-navy) / .8)}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach :is(.rw.c2,.rw.c3){top:61%;display:grid;grid-template-columns:auto auto;align-items:baseline;column-gap:.12em;row-gap:.08em}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach :is(.rw.c2,.rw.c3) i{grid-column:1 / -1;font-size:var(--lk-fs-caption);letter-spacing:.06em;color:rgb(var(--lk-cream) / .82)}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw.c2{left:12%;justify-items:start}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw.c3{right:12%;justify-items:end}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw.c3 i{text-align:right}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw.c2 b{font-size:var(--lk-fs-num)}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw.c1{left:0;right:0;bottom:7%;display:flex;justify-content:center}
:root.lk-dm.lk-dv2:not(.lk-flat) .lk-cv.coach .rw.c1 b{font-size:var(--lk-fs-caption)}
:root.lk-dm.lk-dv2.lk-flat .lk-chart .small :is(.poi,.cogr){display:none}
/* the glance (ui/chart/chartGlance.js): lighter, shorter scrims inside the compass band (the amber N stays bright) so the map shows; the place line in the foot, over a small depth or
   mark row; a phone's compact dial keeps the map, north and the boat (its place line would be under 8 px) */
.lk-chart.glance .small .sc.t{top:10%;height:22%;background:linear-gradient(rgb(var(--lk-brand-navy) / .82) 0 45%,transparent)}
.lk-chart.glance .small .sc.b{bottom:10%;height:30%;background:linear-gradient(0deg,rgb(var(--lk-brand-navy) / .82) 0 55%,transparent)}
.lk-chart.glance .small .inr.t{top:9%}
.lk-chart.glance .small .inr.b{bottom:10%;gap:.18em}
.lk-chart.glance .small .rw.pl b{font-size:var(--lk-fs-label);font-weight:var(--lk-semibold,600);color:var(--lk-ink);letter-spacing:.01em}
.lk-chart.glance .small .rw.s b{font-size:var(--lk-fs-caption)}
.lk-chart.glance .small .rw[hidden]{display:none}
:root.lk-flat .lk-chart.glance .small .rw.pl{display:none}
:root.lk-flat .lk-chart.glance .small .inr.t{top:15%}
`;
export function mountDialsLayout(doc = globalThis.document) {
  if (!doc.getElementById('lk-dv2-css')) { const st = doc.createElement('style'); st.id = 'lk-dv2-css'; st.textContent = CSS; doc.head.appendChild(st); }
  doc.documentElement.classList.add('lk-dv2');
  return { dispose() { doc.getElementById('lk-dv2-css')?.remove(); doc.documentElement.classList.remove('lk-dv2'); } };
}

// The shore arcs (pure): for each of n bearings (true, 0 = north; world x east, z south), the first distance within reach where the
// ground is above -depth (land, or water too shallow), else 0. heightAt(x, z): m above the lake (negative: the bed).
export function shoreArcs(heightAt, x, z, { n = 24, reach = DIALS_V2.shoreReachM, step = DIALS_V2.shoreStepM, depth = DIALS_V2.shoreDepthM } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const b = (i * 2 * Math.PI) / n, sx = Math.sin(b), sz = -Math.cos(b);
    let hit = 0;
    for (let d = step; d <= reach; d += step) if (heightAt(x + sx * d, z + sz * d) > -depth) { hit = d; break; }
    out.push(hit);
  }
  return out;
}

// the Chart's foot row for the nearest place: a short birthplace name, else its kind; PRO adds the bearing (and the label shortens).
// A route under way (n.leg: the leg's number): "Leg 3", the distance and the bearing to its stop, PRO or not
export function poiRow(n, pro = false) {
  if (!n) return null;
  if (n.leg) return { ...n, name: '', label: `Leg ${n.leg}`, dText: nmText(n.dM), bText: ` ${String(Math.round(n.brgDeg) % 360).padStart(3, '0')}°` };
  const named = n.kind === 'birthplace' && n.name && n.name.length <= 14;
  const nm = named ? n.name : DIALS_V2.poiKinds[n.kind];
  return { ...n, name: named ? '' : n.name, label: pro && !named ? (DIALS_V2.poiShort[n.kind] ?? nm) : nm, dText: nmText(n.dM),
    bText: pro ? ` ${String(Math.round(n.brgDeg) % 360).padStart(3, '0')}°` : '' };
}
