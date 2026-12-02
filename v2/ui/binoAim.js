// The binoculars' hands (ui/captain.js): the zoom, the aim point under the reticle, the rangefinder's line, the name of what the
// reticle rests on, and the clicks (left: Sail here or a stop, as the map's; right: the stop or mark under the aim, else the last).
// Pure: no DOM, no engine (v2/tests/binoAim.test.mjs).
//   zoom:   mag steps 2× … 12× (a wheel notch or a trackpad's 60 px a step), eased; fovFor(mag) keeps the glasses' 7× = 6.5°
//   aim:    reticleRay(camera, fovDeg, aspectH) → the ray through the left eyepiece's cross; aimAt(o, d, heightAt) → { x, z, dist, land }
//   name:   pickTarget(targets, o, d, fovDeg) → the nearest named thing inside the reticle's ring; a dwell of DWELL_S names it
//   clicks: binoClick({ button, aim, target, route, mark, ct }) → the chartTarget call (chartTarget's own checks refuse land/shoal)
import { BINO } from '../../src/boat/binoculars.js';
import { rangeTo, bearingOf } from '../../src/ui/binocularsHud.js';
import { VIGNETTE } from '../../src/ui/binocularsView.js';

export const ZOOM = { steps: [2, 3, 4, 5, 6, 7, 8, 10, 12], start: 7, notchPx: 60, tau: 0.09 };
export const DWELL_S = 0.4;
export const NM = 1852;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// the field for a magnification: the glasses' own 6.5° at 7×, inverse to the power
export const fovFor = (mag) => BINO.fov * BINO.mag / mag;
// the next step from a magnification (dir +1 in, −1 out), clamped to the ends
export function zoomStep(mag, dir) {
  const S = ZOOM.steps;
  if (dir > 0) return S.find((s) => s > mag + 1e-6) ?? S[S.length - 1];
  if (dir < 0) return [...S].reverse().find((s) => s < mag - 1e-6) ?? S[0];
  return mag;
}
// the wheel: a mouse's notch (a line, or 60 px and more) is one step; a trackpad's small deltas add up to one; scroll up zooms in
export function wheelZoom(state, deltaY, deltaMode = 0) {
  const px = deltaMode === 1 ? deltaY * 40 : deltaMode === 2 ? deltaY * 400 : deltaY;
  if (Math.abs(px) >= ZOOM.notchPx) { state.acc = 0; state.target = zoomStep(state.target, px < 0 ? 1 : -1); return state.target; }   // a mouse's notch: one step
  state.acc = (state.acc ?? 0) + px;
  while (Math.abs(state.acc) >= ZOOM.notchPx) { const d = state.acc < 0 ? 1 : -1; state.target = zoomStep(state.target, d); state.acc += d * ZOOM.notchPx; }
  if (state.target === ZOOM.steps[0] || state.target === ZOOM.steps[ZOOM.steps.length - 1]) state.acc = 0;   // no store past an end
  return state.target;
}
// a pinch: the magnification at the start times the fingers' spread, clamped to the ends
export const pinchZoom = (mag0, d0, d) => clamp(mag0 * (d0 > 0 ? d / d0 : 1), ZOOM.steps[0], ZOOM.steps[ZOOM.steps.length - 1]);
// the eased magnification (in log space: each step feels the same)
export function easeZoom(mag, target, dt, tau = ZOOM.tau) {
  if (Math.abs(mag - target) < 1e-3) return target;
  const k = 1 - Math.exp(-Math.max(0, dt) / tau);
  return Math.exp(Math.log(mag) + (Math.log(target) - Math.log(mag)) * k);
}
export const fmtMag = (mag) => `${Math.round(mag)}×`;

// the reticle's cross sits in the left eyepiece, left of the view's centre by the circles' half-separation (binocularsView.js);
// the ray through it: forward + right · ndcX · tan(fov/2), ndcX in units of the half-height
export const RETICLE_NDC_X = -VIGNETTE.sep * VIGNETTE.r;
export function reticleRay(e, fovDeg, ndcX = RETICLE_NDC_X) {
  const t = Math.tan(fovDeg * DEG / 2) * ndcX;
  const d = { x: -e[8] + e[0] * t, y: -e[9] + e[1] * t, z: -e[10] + e[2] * t }, l = Math.hypot(d.x, d.y, d.z) || 1;
  d.x /= l; d.y /= l; d.z /= l;
  return d;
}
// the point the ray meets (the terrain, else the water): land when the ground stands there at or over the water
export function aimAt(o, d, heightAt, opts) {
  const dist = rangeTo(o, d, heightAt, opts);
  if (dist == null) return null;
  const x = o.x + d.x * dist, z = o.z + d.z * dist;
  return { x, z, dist, bearing: bearingOf(x - o.x, z - o.z), land: !!heightAt && heightAt(x, z) >= 0 };
}
// the rangefinder's line: "087°T · 1.4 nm" (two decimals under half a mile, metres under 0.1 nm)
export function fmtRangeLine(bearing, m) {
  if (bearing == null || m == null) return '– – –°T · – – nm';
  const b = String(Math.round(bearing) % 360).padStart(3, '0'), nm = m / NM;
  const d = nm < 0.1 ? `${Math.round(m / 10) * 10} m` : nm < 0.5 ? `${nm.toFixed(2)} nm` : `${nm.toFixed(1)} nm`;
  return `${b}°T · ${d}`;
}

// the named thing under the reticle: each target { id, name, x, z, y?, r (its half-size, m) }; inside the ring when the angle off
// the ray is under 4 % of the field plus the target's own half-size seen from the eye; the best fit wins
export function pickTarget(targets, o, d, fovDeg, { maxM = 6000 } = {}) {
  let best = null, bestQ = 1;
  const ring = fovDeg * DEG * 0.04;
  for (const t of targets ?? []) {
    if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
    const vx = t.x - o.x, vy = (t.y ?? 0) - o.y, vz = t.z - o.z, l = Math.hypot(vx, vy, vz);
    if (l < 1 || l > maxM) continue;
    const ang = Math.acos(clamp((vx * d.x + vy * d.y + vz * d.z) / l, -1, 1)), lim = ring + Math.atan((t.r ?? 5) / l);
    const q = ang / lim;
    if (q < bestQ) { bestQ = q; best = t; }
  }
  return best;
}
// the dwell: the same target held DWELL_S names it; a new one restarts the clock; none clears
export function dwellStep(s, target, dt) {
  if (!target) { s.id = null; s.t = 0; s.named = null; return null; }
  if (target.id !== s.id) { s.id = target.id; s.t = 0; s.named = null; }
  s.t += dt;
  if (s.t >= DWELL_S) s.named = target;
  return s.named;
}

// the stop (or the mark) near a point: within 40 m, or 5 % of the range
const nearR = (aim) => Math.max(40, (aim?.dist ?? 0) * 0.05);
export function stopUnder(route, aim) {
  if (!aim || !route?.length) return -1;
  let bi = -1, bd = nearR(aim);
  route.forEach((p, i) => { const x = p.x ?? p[0], z = p.z ?? p[1], dd = Math.hypot(x - aim.x, z - aim.z); if (dd <= bd) { bd = dd; bi = i; } });
  return bi;
}
// a click through the glasses: what chartTarget is asked (its own checks refuse land and shoal water with the map's short lines)
//   left:  named → that place by its name (its water spot, else the aim on water, else its own spot); a route → a stop; else Sail here
//   right: the stop under the aim, else the mark under it, else the last stop, else the mark
export async function binoClick({ button, aim, target = null, route = [], mark = null, ct }) {
  if (!ct) return { ok: false, text: '' };
  if (button === 0) {
    if (!aim && !target) return { ok: false, text: '' };
    const at = target ? (target.go ?? (aim && !aim.land ? aim : target)) : aim;
    const p = { x: at.x, z: at.z, ...(target?.name ? { name: target.name } : {}) };
    return route?.length ? { op: 'addStop', ...(await ct.addStop(p)) } : { op: 'sailHere', ...ct.sailHere(p) };
  }
  if (button === 2) {
    const i = stopUnder(route, aim);
    if (i >= 0) return { op: 'removeStop', index: i, ...ct.removeStop(i) };
    if (mark && aim && Math.hypot(mark.x - aim.x, mark.z - aim.z) <= nearR(aim)) return { op: 'clearTarget', ...ct.clearTarget() };
    if (route?.length) return { op: 'removeStop', index: route.length - 1, ...ct.removeStop(route.length - 1) };
    if (mark) return { op: 'clearTarget', ...ct.clearTarget() };
    return { ok: false, text: '' };
  }
  return { ok: false, text: '' };
}
