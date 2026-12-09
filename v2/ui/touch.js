// The pointer on the canvas, v1's deck (src/deck/index.js) and touch look (src/ui/touchLook.js): a press is a click
// until it travels 5 px (v1's Press), then a drag, with any mouse button (the right one too: no context menu); the drag
// looks, the follow camera's orbit in the follow view and the helm camera's look in the helm view (sim/controls.js
// routeLook, in v2/sim/boat.js camera()); the wheel zooms (the follow camera's distance, the helm view's lens). One finger on
// the water looks too, past LOOK_SLOP_PX, so a tap (the double-tap mark) never turns the camera; two fingers drag to look and
// pinch to zoom (v1's TwoFinger); nothing within edgePx of the bottom edge (the phone's own swipe). The controls are DOM above
// the canvas (v2/ui/station.js, v2/ui/flat.js), so a press on them never reaches it.
//   const hands = createTouch({ canvas });  each frame: const { orbit, zoom, active } = hands.read()
//   orbit: the frame's look [dx, dy] rad, [0, 0] while a drag is held still, null with no drag
import { orbitFromDrag, zoomFromWheel } from '../sim/controls.js';
import { Press } from '../../src/ui/pointer.js';
import { TwoFinger } from '../../src/ui/touchLook.js';
import { TOUCH as V1_TOUCH } from '../../src/sail/pads.js';

const EDGE_PX = V1_TOUCH.edgePx;   // the phone's own swipe band at the bottom edge
export const LOOK_SLOP_PX = 6;
export function createTouch({ canvas } = {}) {
  const state = { orbitX: 0, orbitY: 0, zoom: 1 };
  const fingers = new Map();   // pointerId → { x0, y0, x, y, moved }
  let multi = false;
  // the camera on the canvas: a mouse drag looks, the wheel zooms; two fingers look and pinch
  let press = null, last = null, dragging = false;
  const two = new TwoFinger();
  if (canvas) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());   // v1: the right button drags too
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        if (e.clientY > innerHeight - EDGE_PX) return;
        e.preventDefault();
        fingers.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false });
        two.down(e.pointerId, e.clientX, e.clientY);
        if (fingers.size >= 2) multi = true;   // two fingers: the look and the pinch, until every finger is up
      } else { press = new Press(e.clientX, e.clientY, performance.now(), e.button); press.id = e.pointerId; last = [e.clientX, e.clientY]; }
      try { canvas.setPointerCapture?.(e.pointerId); } catch { /* a synthetic or gone pointer */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        const f = fingers.get(e.pointerId); if (!f) return;
        const g = two.move(e.pointerId, e.clientX, e.clientY);
        if (g) { dragging = true; state.orbitX += g.look[0]; state.orbitY += g.look[1]; if (g.zoom !== 1) state.zoom *= g.zoom; }
        const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
        if (fingers.size === 1 && !multi) {
          if (!f.moved && Math.hypot(f.x - f.x0, f.y - f.y0) < LOOK_SLOP_PX) return;
          const [ox, oy] = f.moved ? orbitFromDrag(dx, dy) : orbitFromDrag(f.x - f.x0, f.y - f.y0);
          f.moved = true; dragging = true; state.orbitX += ox; state.orbitY += oy;
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const was = press.dragging;
      if (!press.move(e.clientX, e.clientY)) return;
      dragging = true;
      // the first move past the threshold carries the travel so far, so the look starts where the hand did (v1)
      const [ox, oy] = was ? orbitFromDrag(e.clientX - last[0], e.clientY - last[1]) : orbitFromDrag(e.clientX - press.x0, e.clientY - press.y0);
      state.orbitX += ox; state.orbitY += oy; last = [e.clientX, e.clientY];
    });
    const end = (e) => {
      const f = fingers.get(e.pointerId);
      if (f) { fingers.delete(e.pointerId); two.up(e.pointerId); if (!fingers.size) multi = false; }
      if (press && e.pointerId === press.id) press = null;
      dragging = !!press?.dragging || fingers.size >= 2 || [...fingers.values()].some((q) => q.moved);
    };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { state.zoom *= zoomFromWheel(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  return {
    state, get fingers() { return fingers.size; }, get multi() { return multi; },
    // this frame's look and zoom (consumed)
    read() {
      const o = { orbit: dragging || state.orbitX || state.orbitY ? [state.orbitX, state.orbitY] : null, zoom: state.zoom !== 1 ? state.zoom : 0, active: dragging || fingers.size > 0 };
      state.orbitX = 0; state.orbitY = 0; state.zoom = 1;
      return o;
    },
  };
}

