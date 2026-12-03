// The dials in the sky (owner, 2026-11-27; the default): the Chart and the Coach leave the cockpit's ends (render/cockpit/trim.js
// takes the pods out) and stand in the sky under the top bar, the Chart top-left and the Coach top-right (owner: "left and right"),
// mirrored, at 0.8 x --lk-d (the spots: ui/activityDials.js, every activity's pair). The performance panel (?perfhud=1, Setup) steps inward beside the Coach, so nothing overlaps it (PRO's
// numbers live on the dials themselves since 2026-11-28). A tablet stacks the dials on the
// left as before (its skipper's line is wider). A phone keeps ui/flat.js's compact corners (every rule guards .lk-flat). The show rules are
// ui/dials.js's (lk-dm-off, lk-dm-dim), untouched. ?dials=cockpit or top: the old coaming and the dials in the cockpit.
// A race (html.v2-regatta, v2/regatta/ui.js) owns the top corners (the clock pill top-left, the timing tower top-right): the sky rules
// stand down there and the dials take ui/dials.js's bottom corners again, still shown (the owner: the dials always shown in Regatta).
//   mountDialsSky(doc)   → { dispose() }   adds html.lk-sky and its style
import { ACTIVITY_DIALS, dialSpots } from './activityDials.js';
// the spots are every activity's (ui/activityDials.js): the same numbers, re-exported under the old name
export const DIALS_SKY = ACTIVITY_DIALS;

export function dialsSkyCss() {
  const { gap: g } = DIALS_SKY, P = dialSpots('--lk-skd'), T = P.top, X = P.left, XR = P.edgeRight;
  const S = ':root.lk-dm.lk-sky:not(.lk-flat):not(.lk-flat):not(.lk-flat):not(.lk-flat):not(.v2-regatta)';   // never in a race (above)
  return `${S}{--lk-skd:${P.size};--lk-edge-foot:calc(var(--lk-my) + 12vh)}
${S} .lk-chart .small{left:${X}!important;top:${T}!important;bottom:auto!important;right:auto!important;width:var(--lk-skd)!important;height:var(--lk-skd)!important}
${S} .lk-cv{--d:var(--lk-skd)!important;left:${P.rightLeft}!important;top:${T}!important;bottom:auto!important;right:auto!important}
${S} .lk-perf{right:calc(${XR} + var(--lk-skd) + ${g + 6}px)!important;top:calc(${T} + var(--lk-skd) * ${DIALS_SKY.drop})!important}
${S}.lk-tablet .lk-cv{left:${X}!important;top:${P.stackTop}!important}   /* room for both PRO bezels (src/ui/proBezel.js), so nothing moves when PRO turns on */
`;
}

export function mountDialsSky(doc = globalThis.document) {
  if (!doc.getElementById('lk-sky-css')) { const st = doc.createElement('style'); st.id = 'lk-sky-css'; st.textContent = dialsSkyCss(); doc.head.appendChild(st); }
  doc.documentElement.classList.add('lk-sky');
  return { dispose() { doc.getElementById('lk-sky-css')?.remove(); doc.documentElement.classList.remove('lk-sky'); } };
}
