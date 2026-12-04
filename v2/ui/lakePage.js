// A page over the live lake: on a desktop and a tablet (feature setupScene) the menu card's Help pages (Setup, Keys, What's new,
// Credits, About and its Send feedback) and the books that open in their place (the Photobook, the Logbook) show the live lake
// beside them, not the chart, with the boat framed in what they leave on the right. One path for every page:
//   the place      a page sits where Setup's card sits: its left edge at pagePlace(vw).x, and it keeps left of pagePlace(vw).right
//                  so at least LAKE_VIEW.minFree of the width stays lake
//   the pages      the card's Help pages are pages by themselves; a book opens over the card with openOver(id, box): #lk-load gets
//                  data-over=<id> (the Menu card steps aside while it is open, the book is the frame) and the returned call ends it.
//                  A book may open in play too (the Logbook from the dock or the wind dial): the lake is already there, the boat is
//                  framed beside it the same way
//   the scene      lakePageWanted(root) says whether a page is over the lake now; the map screen (ui/chart/mapScreen.js) acts on
//                  it: the chart fades out and stops, <html data-lake-page> is set (LAKE_PAGE_CSS), and back on close
//   the camera     main.js reads frameRight() and turns the camera about its own eye so the boat's aim sits in the middle of what the
//                  page leaves (createLakeView: eased in and out at a rate per second, compounded for the frame (sim/ease.js), a cut
//                  under Reduce Motion); the eye, the boat, the sim and the clock are untouched
// A phone's pages fill the screen, so it keeps the paused lake (setupScene off): nothing here acts there.
//   lakeShift(pageRight, width)       → the free area's centre in NDC x (0…1), 0 when the page leaves too little to frame her
//   const lv = createLakeView();  pose = lv.step(dt, open, pose, { shift, aspect, reduced })   (the same pose object when the turn is 0)
import { easeK } from '../sim/ease.js';

export const LAKE_ATTR = 'data-lake-page';
export const LAKE_VIEW = Object.freeze({ inRate: 3, minFree: 0.34, maxShift: 0.7, gap: 16 });   // minFree: the share of the width a page must leave; gap: the lake's margin at the page's right

// ---- the place: Setup's card's left edge, and the edge a page keeps within ----
export function pagePlace(vw, o = LAKE_VIEW) {
  return { x: Math.round(Math.min(84, Math.max(24, 0.047 * vw))), right: Math.floor(vw * (1 - o.minFree) - o.gap) };
}

// ---- the pages ----
const books = new Map();   // an open book's id → the element the boat stands beside
const isHelpPage = (root) => !!root?.hasAttribute?.('data-help') && !!root.dataset.pg;   // Setup, Keys, What's new, Credits, About, Send feedback
export function openOver(id, box, root = globalThis.document?.getElementById?.('lk-load')) {
  books.set(id, box);
  if (root) root.dataset.over = id;
  return () => { if (books.get(id) === box) books.delete(id); if (root?.dataset.over === id) delete root.dataset.over; };
}
// a page is over the lake: a Help page on the card at home or in the menu, or a book opened over it (or in play)
export function lakePageWanted(root) {
  if (!root) return false;
  const s = root.dataset.state, off = root.hasAttribute('data-off');
  if (root.dataset.over && books.has(root.dataset.over)) return s === 'home' || s === 'gone' || (s === 'menu' && !off);
  return isHelpPage(root) && (s === 'home' || (s === 'menu' && !off));
}
// the right edge of what covers the left of the screen: the open book, else the card
export function frameRight(doc = globalThis.document) {
  const root = doc?.getElementById?.('lk-load'), over = root?.dataset.over;
  const el = over && books.has(over) ? books.get(over) : root?.querySelector?.('.lk-card');
  const r = el?.getBoundingClientRect?.();
  return r && r.width > 0 ? r.right : null;
}

// the chart out and inert while a page is over the lake; the Menu card aside while a book sits in its place
export const LAKE_PAGE_CSS = `
html[${LAKE_ATTR}] #lk-load .lk-livechart{opacity:0!important;visibility:hidden;pointer-events:none;transition:opacity .35s var(--lk-ease),visibility 0s .35s}
html[${LAKE_ATTR}] #lk-load[data-over] .lk-card{opacity:0!important;visibility:hidden!important;pointer-events:none!important;transition:opacity .25s ease,visibility 0s linear .25s}
html[${LAKE_ATTR}] #lk-load[data-over] .lk-veil{opacity:0!important}
@media (prefers-reduced-motion:reduce){html[${LAKE_ATTR}] #lk-load .lk-livechart{transition:none}}`;

// ---- the camera ----
export function lakeShift(pageRight, width, o = LAKE_VIEW) {
  if (!(width > 0) || !Number.isFinite(pageRight)) return 0;
  const right = Math.max(0, Math.min(width, pageRight));
  if (width - right < o.minFree * width) return 0;
  const ndc = ((right + width) / 2 / width) * 2 - 1;
  return Math.max(0, Math.min(o.maxShift, ndc));
}

// the yaw (rad) that puts a point on the old aim at NDC x = shift: tan(a) = shift · aspect · tan(fovY / 2)
export function lakeYaw(shift, aspect, fovDeg) {
  if (!shift || !(aspect > 0) || !(fovDeg > 0)) return 0;
  return Math.atan(shift * aspect * Math.tan((fovDeg * Math.PI) / 360));
}

export function createLakeView(o = {}) {
  const D = { ...LAKE_VIEW, ...o };
  let w = 0, last = 0;
  return {
    get w() { return w; },
    step(dt, open, pose, { shift = 0, aspect = 16 / 9, reduced = false } = {}) {
      const want = open && shift > 0 ? 1 : 0;
      if (want) last = shift;
      w = reduced ? want : w + (want - w) * easeK(D.inRate, dt);
      if (w < 1e-3 || !pose?.pos || !pose?.target) return pose;
      const k = w * w * (3 - 2 * w), a = lakeYaw(last, aspect, pose.fov ?? 50) * k, c = Math.cos(a), s = Math.sin(a);
      const [px, , pz] = pose.pos, dx = pose.target[0] - px, dz = pose.target[2] - pz;
      // turned left by a about the eye (the right vector is fwd × up = (−dz, 0, dx)): the old aim lands right of centre
      return { ...pose, target: [px + dx * c + dz * s, pose.target[1], pz + dz * c - dx * s] };
    },
  };
}
