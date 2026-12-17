// The start rings' names in free flight (sim/glider/startRings.js; the rings themselves: render/gates.js): each course's name under
// its ring, world-anchored, in the game's type, small: cream on the scene with the course HUD's navy shadow (ui/gliderGame.js), no
// plate. A name fades in from RING_NAMES.fadeM[0] m and is whole by fadeM[1]; it fades out again in the last metres, as the craft
// flies through. At most one small mark before it: the best medal won on this device with the craft and the flight flown.
//   nameAt(cam, aspect, ring) → { x, y, a } | null   pure: the name's place in the view (0..1 each way, y down) under the ring and
//     its alpha; null behind the eye or off the view. cam: { pos, target, up, fov (deg, vertical) }
//   const N = createRingNames({ doc });   N.paint(rings, cam, aspect, w, h, medalOf) (rings [] hides them; medalOf(id) → a medal or
//     null)   N.stats() → [{ id, x, y, a }] (the names shown, px)   N.el
import { smooth } from '../../src/sim/core/math.js';
import { courseOf } from '../sim/flightCourses.js';

export const RING_NAMES = Object.freeze({ fadeM: Object.freeze([1500, 700]), nearM: Object.freeze([30, 70]), underM: 4 });
const DEG = Math.PI / 180;

export function nameAt(cam, aspect, ring) {
  const N = RING_NAMES, [ex, ey, ez] = cam.pos, [tx, ty, tz] = cam.target, [ux, uy, uz] = cam.up;
  let fx = tx - ex, fy = ty - ey, fz = tz - ez; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
  const vx = ry * fz - rz * fy, vy = rz * fx - rx * fz, vz = rx * fy - ry * fx;
  const px = ring.at[0] - ex, py = ring.at[1] - ring.r - N.underM - ey, pz = ring.at[2] - ez, depth = px * fx + py * fy + pz * fz;
  if (!(depth > 1)) return null;
  const t = Math.tan((cam.fov * DEG) / 2), x = 0.5 + (px * rx + py * ry + pz * rz) / (depth * t * aspect) / 2, y = 0.5 - (px * vx + py * vy + pz * vz) / (depth * t) / 2;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  const d = Math.hypot(ring.at[0] - ex, ring.at[1] - ey, ring.at[2] - ez), a = smooth(N.fadeM[0], N.fadeM[1], d) * smooth(N.nearM[0], N.nearM[1], d);
  return a > 0 ? { x, y, a } : null;
}

const CSS = `#lk-gstart{position:fixed;z-index:2;inset:0;pointer-events:none;overflow:hidden}
#lk-gstart .r{position:absolute;left:0;top:0;display:flex;align-items:center;gap:.45em;white-space:nowrap;color:rgb(var(--lk-cream));
  font:500 var(--lk-fs-caption,15px)/1 var(--lk-font);font-variant:small-caps;letter-spacing:.08em;
  text-shadow:0 1px 2px rgb(var(--lk-brand-navy) / .9),0 0 10px rgb(var(--lk-brand-navy) / .55)}
#lk-gstart .r[hidden]{display:none}
#lk-gstart .mw{width:8px;height:8px;border-radius:50%}
#lk-gstart .mw:not([data-medal]){display:none}
#lk-gstart .mw[data-medal=gold]{background:#E2B24A}
#lk-gstart .mw[data-medal=silver]{background:#C3C7CC}
#lk-gstart .mw[data-medal=bronze]{background:#B87A4B}`;

export function createRingNames({ doc = globalThis.document } = {}) {
  if (!doc.getElementById('lk-gstart-css')) { const st = doc.createElement('style'); st.id = 'lk-gstart-css'; st.textContent = CSS; doc.head.appendChild(st); }
  const el = doc.createElement('div');
  el.id = 'lk-gstart'; el.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(el);
  const rows = new Map(), shown = [];
  const rowOf = (id) => {
    if (!rows.has(id)) {
      const r = doc.createElement('div');
      r.className = 'r'; r.dataset.course = id; r.hidden = true;
      r.innerHTML = '<i class="mw"></i><span></span>';
      r.lastChild.textContent = courseOf(id).name;
      el.appendChild(r); rows.set(id, r);
    }
    return rows.get(id);
  };
  return {
    el,
    paint(rings, cam, aspect, w, h, medalOf) {
      shown.length = 0;
      for (const g of rings) {
        const at = cam?.pos ? nameAt(cam, aspect, g) : null, r = rowOf(g.id);
        r.hidden = !at;
        if (!at) continue;
        const medal = medalOf(g.id), x = Math.round(at.x * w), y = Math.round(at.y * h);
        if (medal) r.firstChild.dataset.medal = medal; else delete r.firstChild.dataset.medal;
        r.style.opacity = at.a.toFixed(2); r.style.transform = `translate(${x}px,${y}px) translate(-50%,0)`;
        shown.push({ id: g.id, x, y, a: +at.a.toFixed(2) });
      }
      for (const [id, r] of rows) if (!rings.some((g) => g.id === id)) r.hidden = true;
    },
    stats: () => shown.map((s) => ({ ...s })),
  };
}
