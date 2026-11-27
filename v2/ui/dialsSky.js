// The dials in the sky (owner, 2026-11-27; the default): the Chart and the Coach leave the cockpit's ends (render/cockpit/trim.js
// takes the pods out and closes the coaming in to just outside BINOS and VHF) and stand top-left under the top bar, side by side at
// 0.8 x --lk-d (the largest pair that clears the skipper's line at 1280 x 720), the Pro panel under them. A tablet stacks them (its
// skipper's line is wider). A phone keeps ui/flat.js's compact corners (every rule guards .lk-flat). The show rules are
// ui/dials.js's (lk-dm-off, lk-dm-dim), untouched. ?cockpit=wide: the old coaming and the dials in the bottom corners (one release).
//   mountDialsSky(doc)   → { dispose() }   adds html.lk-sky and its style
export const DIALS_SKY = Object.freeze({
  k: 0.8,     // x --lk-d: each dial (176 px at 1280 x 720, 264 at 1920 x 1080)
  gap: 12,    // px between the two dials, and above the Pro panel
  edge: 16,   // px from the left edge (and the safe area)
});

export function dialsSkyCss() {
  const { k, gap: g, edge } = DIALS_SKY, T = 'calc(var(--lk-cap-top,58px) - 4px)', X = `calc(${edge}px + var(--lk-sal,0px))`;
  const S = ':root.lk-dm.lk-sky:not(.lk-flat):not(.lk-flat):not(.lk-flat):not(.lk-flat)';
  return `${S}{--lk-skd:round(calc(var(--lk-d) * ${k}),1px);--lk-edge-foot:calc(var(--lk-my) + 12vh)}
${S} .lk-chart .small{left:${X}!important;top:${T}!important;bottom:auto!important;right:auto!important;width:var(--lk-skd)!important;height:var(--lk-skd)!important}
${S} .lk-cv{--d:var(--lk-skd)!important;left:calc(${X} + var(--lk-skd) + ${g}px)!important;top:${T}!important;bottom:auto!important;right:auto!important}
${S} .lk-proi{top:calc(${T} + var(--lk-skd) + ${g + 6}px)!important}
${S}.lk-tablet .lk-cv{left:${X}!important;top:calc(${T} + var(--lk-skd) + ${g}px)!important}
${S}.lk-tablet .lk-proi{left:calc(${X} + var(--lk-skd) + ${g + 6}px)!important;top:${T}!important}
`;
}

export function mountDialsSky(doc = globalThis.document) {
  if (!doc.getElementById('lk-sky-css')) { const st = doc.createElement('style'); st.id = 'lk-sky-css'; st.textContent = dialsSkyCss(); doc.head.appendChild(st); }
  doc.documentElement.classList.add('lk-sky');
  return { dispose() { doc.getElementById('lk-sky-css')?.remove(); doc.documentElement.classList.remove('lk-sky'); } };
}
