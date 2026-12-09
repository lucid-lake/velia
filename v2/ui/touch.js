// The pointer on the canvas, v1's deck (src/deck/index.js) and touch look (src/ui/touchLook.js): a press is a click
// until it travels 5 px (v1's Press), then a drag, with any mouse button (the right one too: no context menu); the drag
// looks, the follow camera's orbit in the follow view and the helm camera's look in the helm view (sim/controls.js
// routeLook, in v2/sim/boat.js camera()); the wheel zooms (the follow camera's distance, the helm view's lens); two fingers
// drag to look and pinch to zoom (v1's TwoFinger). One finger is v1's (src/sail/pads.js, BACKLOG-v2 #2): the left half of the
// canvas is the helm, a tiller (drag sideways from where the finger landed, full at TOUCH.helmFrac of the width); the right
// half is the sheet, a rope (drag down to pull in, up to ease: each move's px × 200 / (ropeFrac × the height) into v1's
// TouchSheet, hauled at most at the winch's rate, a finger held still holds the sheet); a second finger turns both off until
// every finger is up (the look's and the pinch's); nothing within edgePx of the bottom edge (the phone's own swipe); ?lefty=1
// mirrors the halves. The station's controls are DOM above the canvas (v2/ui/station.js), so a press on them never reaches it.
//   const hands = createTouch({ canvas, lefty, oneLook });  each frame: const { steer, pull, orbit, zoom } = hands.read(dt)
//   orbit: the frame's look [dx, dy] rad, [0, 0] while a drag is held still, null with no drag
import { helmFromDrag, orbitFromDrag, zoomFromWheel } from '../sim/controls.js';
import { Press } from '../../src/ui/pointer.js';
import { TwoFinger } from '../../src/ui/touchLook.js';
import { TOUCH as V1_TOUCH, TouchSheet } from '../../src/sail/pads.js';

export const TOUCH = Object.freeze({ helmFrac: V1_TOUCH.helmFrac, ropeFrac: V1_TOUCH.ropeFrac, edgePx: V1_TOUCH.edgePx });
// one finger's helm (v1 pads.js pollTouch): its offset from where it landed, full at helmFrac of the width
export const tillerFromDrag = (dx, w) => helmFromDrag(dx, TOUCH.helmFrac * w);
// one move of the rope finger (+ down) → v1's TouchSheet drag (its full rate is 200 px/s)
export const ropeDrag = (dy, h) => dy * 200 / (TOUCH.ropeFrac * h);

// oneLook(): a phone's flat controls (v2/ui/flat.js): one finger on the water looks round (the follow camera's orbit)
// instead of the tiller and the rope; it moves only past LOOK_SLOP_PX, so a tap (the double-tap mark) never turns the camera
export const LOOK_SLOP_PX = 6;
export function createTouch({ canvas, lefty = false, oneLook = () => false } = {}) {
  const state = { orbitX: 0, orbitY: 0, zoom: 1, active: false };
  const fingers = new Map(), rope = new TouchSheet();   // pointerId → { side, x0, x, y } (v1 pads.js touches)
  let multi = false;
  // the camera on the canvas: a mouse drag looks, the wheel zooms; two fingers look and pinch
  let press = null, last = null, dragging = false;
  const two = new TwoFinger();
  if (canvas) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());   // v1: the right button drags too
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        if (e.clientY > innerHeight - TOUCH.edgePx) return;   // the phone's own swipe band
        e.preventDefault();
        const left = e.clientX < innerWidth / 2;
        fingers.set(e.pointerId, { side: oneLook() ? 'look' : left !== lefty ? 'helm' : 'sheet', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false });
        two.down(e.pointerId, e.clientX, e.clientY);
        if (fingers.size >= 2) multi = true;   // two fingers: the camera's, not the helm (v1), until every finger is up
      } else { press = new Press(e.clientX, e.clientY, performance.now(), e.button); press.id = e.pointerId; last = [e.clientX, e.clientY]; }
      try { canvas.setPointerCapture?.(e.pointerId); } catch { /* a synthetic or gone pointer */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        const f = fingers.get(e.pointerId); if (!f) return;
        const g = two.move(e.pointerId, e.clientX, e.clientY);
        if (g) { dragging = true; state.orbitX += g.look[0]; state.orbitY += g.look[1]; if (g.zoom !== 1) state.zoom *= g.zoom; }
        const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
        if (f.side === 'look' && fingers.size === 1 && !multi) {
          if (!f.moved && Math.hypot(f.x - f.x0, f.y - f.y0) < LOOK_SLOP_PX) return;
          const [ox, oy] = f.moved ? orbitFromDrag(dx, dy) : orbitFromDrag(f.x - f.x0, f.y - f.y0);
          f.moved = true; dragging = true; state.orbitX += ox; state.orbitY += oy;
          return;
        }
        if (f.side === 'sheet' && fingers.size === 1) rope.drag(ropeDrag(dy, innerHeight));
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
      if (f) { fingers.delete(e.pointerId); two.up(e.pointerId); if (!fingers.size) multi = false; if (f.side === 'sheet') rope.release(); }
      if (press && e.pointerId === press.id) press = null;
      dragging = !!press?.dragging || fingers.size >= 2 || [...fingers.values()].some((q) => q.side === 'look' && q.moved);
    };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { state.zoom *= zoomFromWheel(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  return {
    state, get fingers() { return fingers.size; }, get multi() { return multi; },
    // this frame's hands (dt: the frame's real seconds, the rope's haul); the orbit and zoom are consumed
    read(dt = 0) {
      // one finger: the tiller and the rope (v1 pads.js pollTouch)
      let tiller = 0, haul = 0;
      if (fingers.size && !multi) {
        for (const f of fingers.values()) if (f.side === 'helm') tiller = tillerFromDrag(f.x - f.x0, innerWidth);
        haul = rope.update(dt);
      } else if (!fingers.size) rope.release();
      const steer = Math.max(-1, Math.min(1, tiller)), pull = Math.max(-1, Math.min(1, haul));
      const o = { steer, pull, tiller, haul, orbit: dragging || state.orbitX || state.orbitY ? [state.orbitX, state.orbitY] : null, zoom: state.zoom !== 1 ? state.zoom : 0, active: dragging || steer !== 0 || pull !== 0 || fingers.size > 0 };
      state.orbitX = 0; state.orbitY = 0; state.zoom = 1;
      return o;
    },
  };
}

