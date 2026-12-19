// The live Conditions arc covers a whole Tahoe day. The home card still
// selects named starts. Never advance the simulation during a drag.
import { SKY, arcPoint } from './chart/condChart.js';

export const STEP_MIN = 5;
export function minuteAt(x, width) {
  const fraction = (x - SKY.pad) / Math.max(1, width - 2 * SKY.pad);
  return Math.max(0, Math.min(1440 - STEP_MIN, Math.round(fraction * 1440 / STEP_MIN) * STEP_MIN));
}

export function bindTimeArc(svg, { fireworks, preview, commit, show }) {
  let drag = null;
  const read = (e) => {
    const box = svg.getBoundingClientRect();
    return minuteAt(e.clientX - box.left, box.width);
  };
  function down(e) {
    if (drag || e.button !== 0) return;
    const box = svg.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    const burst = fireworks && Math.hypot(x - arcPoint(fireworks.hour, box.width).x, y - (SKY.hz - 10)) <= 10;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, burst };
    svg.setPointerCapture(e.pointerId);
    if (!burst) preview(read(e));
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.burst = false;
    if (!drag.burst) preview(read(e));
  }
  function up(e) {
    if (drag?.id !== e.pointerId) return;
    move(e);
    const { burst } = drag;
    drag = null;
    if (burst) show();
    else commit(read(e));
  }
  function cancel(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null;
    preview(null);
  }
  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, lostpointercapture: cancel };
  for (const [type, fn] of Object.entries(events)) svg.addEventListener(type, fn);
  return { cancel, dispose() { for (const [type, fn] of Object.entries(events)) svg.removeEventListener(type, fn); } };
}
