// The dials in the sky (owner, 2026-11-27; the default): the Chart and the Coach leave the cockpit's ends (render/cockpit/trim.js
// takes the pods out) and stand in the sky under the top bar, the Chart top-left and the Coach top-right (owner: "left and right"),
// mirrored, at 0.8 x --lk-d. The Pro panel (PRO on) and the performance panel (?perfhud=1, Setup) step inward beside their dial (the Pro
// panel right of the Chart, the perf panel left of the Coach), so nothing overlaps whichever are up. A tablet stacks the dials on the
// left as before (its skipper's line is wider). A phone keeps ui/flat.js's compact corners (every rule guards .lk-flat). The show rules are
// ui/dials.js's (lk-dm-off, lk-dm-dim), untouched. ?cockpit=wide: the old coaming and the dials in the bottom corners (one release).
// A race (html.v2-regatta, v2/regatta/ui.js) owns the top corners (the clock pill top-left, the timing tower top-right): the sky rules
// stand down there and the dials take ui/dials.js's bottom corners again, still shown (the owner: the dials always shown in Regatta).
//   mountDialsSky(doc)   → { dispose() }   adds html.lk-sky and its style
export const DIALS_SKY = Object.freeze({
  k: 0.8,     // x --lk-d: each dial (176 px at 1280 x 720, 264 at 1920 x 1080)
  gap: 12,    // px between the two dials, and above the Pro panel
  edge: 16,   // px from the left and right edges (and the safe areas)
  drop: 0.3,  // x the dial: the panels beside the dials sit this far below the dials' top, clear of the skipper's line under the bar
});

export function dialsSkyCss() {
  const { k, gap: g, edge } = DIALS_SKY, T = 'calc(var(--lk-cap-top,58px) - 4px)', X = `calc(${edge}px + var(--lk-sal,0px))`, XR = `calc(${edge}px + var(--lk-sar,0px))`;
  const S = ':root.lk-dm.lk-sky:not(.lk-flat):not(.lk-flat):not(.lk-flat):not(.lk-flat):not(.v2-regatta)';   // never in a race (above)
  return `${S}{--lk-skd:round(calc(var(--lk-d) * ${k}),1px);--lk-edge-foot:calc(var(--lk-my) + 12vh)}
${S} .lk-chart .small{left:${X}!important;top:${T}!important;bottom:auto!important;right:auto!important;width:var(--lk-skd)!important;height:var(--lk-skd)!important}
${S} .lk-cv{--d:var(--lk-skd)!important;left:calc(100vw - ${XR} - var(--lk-skd))!important;top:${T}!important;bottom:auto!important;right:auto!important}
${S} .lk-proi{left:calc(${X} + var(--lk-skd) + ${g + 6}px)!important;top:calc(${T} + var(--lk-skd) * ${DIALS_SKY.drop})!important}
${S} .lk-perf{right:calc(${XR} + var(--lk-skd) + ${g + 6}px)!important;top:calc(${T} + var(--lk-skd) * ${DIALS_SKY.drop})!important}
${S}.lk-tablet .lk-cv{left:${X}!important;top:calc(${T} + var(--lk-skd) + ${g}px)!important}
${S}.lk-tablet .lk-proi{left:calc(${X} + var(--lk-skd) + ${g + 6}px)!important;top:${T}!important}
`;
}

export function mountDialsSky(doc = globalThis.document) {
  if (!doc.getElementById('lk-sky-css')) { const st = doc.createElement('style'); st.id = 'lk-sky-css'; st.textContent = dialsSkyCss(); doc.head.appendChild(st); }
  doc.documentElement.classList.add('lk-sky');
  return { dispose() { doc.getElementById('lk-sky-css')?.remove(); doc.documentElement.classList.remove('lk-sky'); } };
}
