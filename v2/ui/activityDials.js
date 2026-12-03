// Every activity's two dials stand in the same two spots (the activities' pattern): under the top bar, the left dial in the top-left
// corner (where am I: Sail's Chart, Tessie's depth and heading) and the right dial in the top-right corner (what is round me: Sail's
// Coach, Tessie's sonar), each 0.8 x --lk-d (176 px at 1280 x 720, 264 at 1920 x 1080), 16 px from the edges and the safe areas. A
// tablet stacks the right dial under the left one (its skipper's line is wider), leaving room for both PRO bezels. One module, read by
// ui/dialsSky.js (Sail's Chart and Coach) and ui/tessieHud.js (her dials); a new activity places its pair with dialSpotCss.
import { BEZEL } from '../../src/ui/proBezel.js';

export const ACTIVITY_DIALS = Object.freeze({
  k: 0.8,     // x --lk-d: each dial
  gap: 12,    // px between the two dials, and beside a panel next to them
  edge: 16,   // px from the left and right edges (and the safe areas)
  lift: 4,    // px above the top bar's foot (--lk-cap-top)
  drop: 0.3,  // x the dial: a panel beside the dials sits this far below the dials' top, clear of the skipper's line under the bar
  capTop: 58, // px: --lk-cap-top's fallback
});
// the spots as CSS values (strings): size (a var name holding the dial's diameter), top, the left dial's left, the right dial's left,
// a tablet's stacked right dial's top
export function dialSpots(sizeVar = '--lk-skd') {
  const A = ACTIVITY_DIALS, S = `var(${sizeVar})`;
  const T = `calc(var(--lk-cap-top,${A.capTop}px) - ${A.lift}px)`, X = `calc(${A.edge}px + var(--lk-sal,0px))`, XR = `calc(${A.edge}px + var(--lk-sar,0px))`;
  return { size: `round(calc(var(--lk-d) * ${A.k}),1px)`, top: T, left: X, edgeRight: XR, rightLeft: `calc(100vw - ${XR} - ${S})`, stackTop: `calc(${T} + ${S} + ${2 * BEZEL.widthPx + 4}px)` };
}
// the CSS that places a pair (scope: the rule's root selector; left, right: the two dials' selectors under it; imp: '!important' when
// it must beat older rules; tablet: the selector for a tablet's scope)
export function dialSpotCss({ scope = ':root', left, right, sizeVar = '--lk-skd', imp = '', tablet = null } = {}) {
  const P = dialSpots(sizeVar), i = imp ? ` ${imp.trim()}` : '';
  return `${scope}{${sizeVar}:${P.size}}
${scope} ${left}{left:${P.left}${i};top:${P.top}${i};bottom:auto${i};right:auto${i};width:var(${sizeVar})${i};height:var(${sizeVar})${i}}
${scope} ${right}{left:${P.rightLeft}${i};top:${P.top}${i};bottom:auto${i};right:auto${i};width:var(${sizeVar})${i};height:var(${sizeVar})${i}}
${tablet ? `${tablet} ${right}{left:${P.left}${i};top:${P.stackTop}${i}}\n` : ''}`;
}
// the spots in px (pure, for layout checks): w, h the frame, d the --lk-d in px (a desktop's own formula when absent: min(clamp(140,
// 30.6 vh, 340), 40 vw)), capTop the bar's foot, tablet (stacked) → { size, left: { x, y }, right: { x, y } }
export function dialSpotsPx({ w = 1280, h = 720, d = null, capTop = ACTIVITY_DIALS.capTop, tablet = false, sal = 0, sar = 0 } = {}) {
  const A = ACTIVITY_DIALS, D = d ?? Math.min(Math.max(140, Math.min(0.306 * h, 340)), 0.4 * w), size = Math.round(D * A.k), y = capTop - A.lift;
  const left = { x: A.edge + sal, y };
  return { size, left, right: tablet ? { x: left.x, y: y + size + 2 * BEZEL.widthPx + 4 } : { x: w - A.edge - sar - size, y } };
}
