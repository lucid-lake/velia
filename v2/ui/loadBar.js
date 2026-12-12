// The voyage bar's motion on v2's loading page (fix/v2-loading-feel; owner 2026-11-15: "the bar must always show movement,
// fake it if needed"). v1's loading screen (src/ui/loading.js) drives the bar through --p from a rAF loop, and the shell's
// first creep animates --p too: both run on the main thread, which v2's boot holds for seconds at a time on a phone (the
// world's build after the device: 2.7 s at 4× CPU), so the bar sat still. Here the sailed line (scaleX) and the sloop
// (translateX of a box as wide as the line) move by Web Animations on transform, which the compositor runs on its own.
//   the creep: from the value now, toward the next milestone's cap, along v + (cap − v) · (1 − 1/√(1 + t/τ)): fast at
//     first, slower and slower, never at the cap and never still (its tail decays as a power, not an exponential, so a
//     stage far longer than planned, a slow link's chunk or a slow phone's build, still shows the line moving)
//   a real milestone (the gate passed, each of v2's boot stages) jumps the bar up to its floor if the creep is behind, and
//     starts a new creep toward its own cap; nothing ever goes back; before ready nothing passes 0.9
//   ready: a short ease to 1 (the card's own hand-off then fades the bar, src/ui/loading.js)
// v1's own progress (api.progress, --p, aria-valuenow, the card's chart sloop) is untouched; this only moves the two pieces.

import { milestones, viewFloor } from './loadLines.js';

// name → [floor, cap, half ms]: the floor the bar jumps to when the milestone arrives, the cap its creep approaches (the next
// stage's floor), how fast (half: the creep covers half the gap in that time). The floors are each stage's measured share of the
// load (ui/loadLines.js WEIGHTS: a desk's table and a phone's, by the form policy), so the line sails as the work goes: on a desk
// the first view is two thirds of the wait, on a slow phone link the engine's chunk a fifth.
export const MILESTONES = milestones('desk');
export const MAX_BEFORE_READY = 0.9;
// the first view's wait (engine/firstView.js: after the first frame, until everything the first view draws is drawn, at most its
// ceiling): each loader that lands moves the line by its share (VIEW_PUSH of the gap left at the wait's start, shared out), never
// back; between landings it glides at an even pace toward the next loader's share (never past it), arriving at the ceiling, so it
// never sits still however long the wait; ready() then eases it to 1
export const VIEW_CAP = 0.99;
export const VIEW_MIN_RATE = 0.004;   // the first view's least glide, of the line a second (about 1.6 px/s on a 390 px phone line)
export const VIEW_PUSH = 1;   // each loader landed moves the line by its whole share (real units)
const READY_MS = 260;
// a stage that runs long past its plan (a slow link's chunk, a slow phone): every REARM_MS without a milestone, while the
// main thread is free to notice, the creep restarts from where it is toward a cap a quarter of the way on to 0.9, so the line keeps
// a visible pace (the owner's rule: never still); only a stall does this: the milestones' own creeps stay under the first view's
// floor, so a load on plan shows the measured shares
export const REARM_MS = 2500;
const AHEAD = 0.25;   // the least step a creep takes toward 0.9 (rearm's, and a milestone's that arrives past its cap)

// one creep as keyframes: offsets and values (linear between them), its length, and its value at a time (ms), the same
// piecewise line the compositor draws
const STEPS = [0, 0.1, 0.25, 0.5, 1, 1.7, 2.6, 4, 6, 9, 13, 19, 28, 40, 58, 85, 125, 180, 260, 400];   // t / τ
export function creep(v0, cap, half) {
  const tau = half / 3;   // 1 − 1/√(1 + 3) = ½
  const end = STEPS.at(-1) * tau;
  const values = STEPS.map((k) => v0 + (cap - v0) * (1 - 1 / Math.sqrt(1 + k)));
  const offsets = STEPS.map((k) => (k * tau) / end);
  const at = (ms) => {
    if (!(ms > 0)) return values[0];
    if (ms >= end) return values.at(-1);
    const x = ms / end;
    let i = 1; while (offsets[i] < x) i++;
    const f = (x - offsets[i - 1]) / (offsets[i] - offsets[i - 1]);
    return values[i - 1] + (values[i] - values[i - 1]) * f;
  };
  return { values, offsets, duration: end, at };
}

// the scale a computed transform carries (matrix(a, …) → a; none → 1)
export function scaleOf(transform) {
  if (!transform || transform === 'none') return 1;
  const m = /^matrix(3d)?\(([^)]+)\)/.exec(transform);
  if (!m) return NaN;
  return parseFloat(m[2].split(',')[0]);
}

export function installLoadBar({ root, table = 'desk', now = () => performance.now(), every = (fn, ms) => setInterval(fn, ms), clear = (id) => clearInterval(id) } = {}) {
  const sailed = root?.querySelector('.lk-sailed'), sloop = root?.querySelector('.lk-psloop');
  const noop = { mark() {}, ready() {}, stop() {}, rearm() {}, value: () => 0, log: [] };
  if (!sailed || !sloop || typeof sailed.animate !== 'function') return noop;
  const log = [];   // [name, value, ms]: what the bar did (tests and the timeline)
  const MS = milestones(table);
  // before the first frame the creeps (and the rearms against a stall) stay under the first view's floor: the line never claims
  // the view's share before the first frame is drawn
  const PRE = Math.min(MAX_BEFORE_READY, viewFloor(table));
  let cur = null;   // { c: creep, t0 }
  let stopped = false, done = false;
  // the value on screen now: the running creep's, else the shell's CSS creep's (read once, at the hand-over)
  const css = () => { const m = getComputedStyle(sailed).transform; return m && m !== 'none' ? Math.min(MAX_BEFORE_READY, scaleOf(m) || 0) : 0; };   // no transform: nothing sailed yet
  const value = () => (cur ? cur.c.at(now() - cur.t0) : css());
  const anims = [];
  function play(frames, opts) {
    for (const a of anims.splice(0)) { try { a.cancel(); } catch { /* gone */ } }
    anims.push(sailed.animate(frames.map((v, i) => ({ transform: `scaleX(${v.toFixed(4)})`, offset: opts.offsets?.[i] })), { duration: opts.duration, easing: opts.easing ?? 'linear', fill: 'forwards' }));
    anims.push(sloop.animate(frames.map((v, i) => ({ transform: `translateX(${(v * 100).toFixed(2)}%)`, offset: opts.offsets?.[i] })), { duration: opts.duration, easing: opts.easing ?? 'linear', fill: 'forwards' }));
    sailed.style.animation = 'none'; sloop.style.animation = 'none';   // the shell's CSS creep is replaced (script animations sit above it anyway)
  }
  function go(floor, cap, half, name, lim = PRE) {   // lim: a milestone's creep stays under the first view's floor; a rearm (a stall) may go on to 0.9
    if (stopped || done) return;
    // a little ahead of now: the compositor's frame runs ahead of this thread's clock, so the new creep never starts behind it
    // (the shell's CSS creep, read on this thread, can trail its compositor frame by a pixel: a hair ahead of it)
    const v = Math.min(MAX_BEFORE_READY, Math.max(floor, cur ? cur.c.at(now() - cur.t0 + 34) : css() + 0.004));
    // a bar already at or past this milestone's cap (a long gate on a slow link: its rearms carried it there) still creeps on: a
    // quarter of the way to 0.9 at least, the rearm's own step, so the build after it never sits still
    const top = v >= lim - 1e-6 ? MAX_BEFORE_READY : lim;   // a stall's rearms carried it past the view's floor: creep on toward 0.9
    const c = creep(v, Math.min(MAX_BEFORE_READY, Math.max(v + AHEAD * (top - v), Math.min(top, cap))), half);
    cur = { c, t0: now(), cap: c.values.at(-1), half };
    play(c.values, { offsets: c.offsets, duration: c.duration });
    log.push([name, +v.toFixed(4), Math.round(now())]);
  }
  let view = null;   // the first view's wait: { v0, end (ms on this clock) }
  function glide(v, name, to = VIEW_CAP) {   // an even pace from v toward the next real unit (to), arriving at the wait's ceiling
    // the least pace (VIEW_MIN_RATE a second): a loader that takes long still shows the line moving (owner's rule: never still);
    // it may pass the next loader's share by that much, never VIEW_CAP
    const left = Math.max(1000, view.end - now()), end = Math.max(v, Math.min(VIEW_CAP, Math.max(to, v + (VIEW_MIN_RATE * left) / 1000)));
    cur = { c: { at: (ms) => v + (end - v) * Math.min(1, Math.max(0, ms) / left), values: [v, end] }, t0: now(), cap: end, half: left };
    play([v, end], { duration: left });
    log.push([name, +v.toFixed(4), Math.round(now())]);
  }
  const api = {
    log, value,
    // the first view's wait: start (f = 0, leftMs: the ceiling's time left), then each loader landed (f: the share landed, 0..1)
    // next: the share once the next loader lands (the glide never passes it); omitted, the glide runs on to VIEW_CAP. Each call's
    // leftMs sets the end, so a raised ceiling (the whole shader build under the card) slows the glide to the new wait
    view(f = 0, leftMs = 22000, next = null) {
      if (stopped || done) return;
      clear(timer);   // the even glide needs no rearm
      const now0 = value();
      if (!view) view = { v0: now0 };
      view.end = now() + leftMs;
      const floor = view.v0 + VIEW_PUSH * Math.min(1, Math.max(0, f)) * (VIEW_CAP - view.v0);
      const to = next == null ? VIEW_CAP : view.v0 + Math.min(1, Math.max(0, next)) * (VIEW_CAP - view.v0);
      glide(Math.min(VIEW_CAP, Math.max(now0 + 0.0005, floor)), f > 0 ? 'landed' : 'view', to);
    },
    mark(name) { const m = MS[name]; if (m && !view) go(m[0], m[1], m[2], name); },
    // the long-stage pace (the interval below calls it): a creep older than REARM_MS restarts toward a farther cap
    rearm() {
      if (stopped || done || view || !cur || now() - cur.t0 < REARM_MS) return;
      const v = cur.c.at(now() - cur.t0 + 34);
      go(v, Math.max(cur.cap, v + AHEAD * (MAX_BEFORE_READY - v)), Math.max(cur.half, REARM_MS), 'rearm', MAX_BEFORE_READY);
    },
    ready() {
      clear(timer);
      if (stopped || done) return;
      const v = value(); done = true; cur = null;
      play([v, 1], { duration: READY_MS, easing: 'cubic-bezier(.2,.6,.3,1)' });
      log.push(['ready', +v.toFixed(4), Math.round(now())]);
    },
    stop() { stopped = true; clear(timer); for (const a of anims.splice(0)) { try { a.cancel(); } catch { /* gone */ } } },
  };
  const timer = every(() => api.rearm(), 500);
  api.mark('js');
  return api;
}
