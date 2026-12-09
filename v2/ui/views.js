// Sail's three cameras: Chase (the follow view: the close chase astern, or Setup's far view), Helm (the eye in the cockpit) and
// Action (a sports camera clamped to her port stern pulpit: sim/actionCam.js). Chase ↔ Helm is v1's ≈ 1 s move, as
// src/deck/index.js runs it, on v1's own pure pieces: the helm camera (src/sim/boat/helmCamera.js), its horizon held level
// (sim/steadyCamera.js HelmHorizonCamera), the blend (src/boat/viewBlend.js: ViewBlend, blendPose) and the sloop's camera numbers.
// Action is a layer over that pair: a move into it eases from the pose on screen to the pulpit camera's (ACTION_MOVE.durS, a smootherstep,
// both ends live), and a move out eases back to the Chase or Helm pose under it; once Action is in, the pair under it is cut to the
// view it will return to. Pure (no DOM): a capture (?view=helm, ?view=action on a headless page) and the live page share it.
//   const V = createViews({ vessel, view: 'follow' | 'helm' | 'action' });
//   V.set('helm'), V.next() (C: Chase → Helm → Action → Chase), V.toggle() (the same), V.cut('follow') (no move)
//   V.view ('follow' | 'helm' | 'action'), V.k (the Helm view's share of the picture, 0 … 1), V.actionK (Action's share, eased)
//   V.pose(dt, followPose, boatPose, { look, zoom, twa }) → { pos, target, up, fov, near }
//   The Helm view holds the horizon, always (no setting): the view keeps 20 % of the hull's slow pitch and 15 % of its slow heel
//   (2.5 s low-pass), the eye's wave bob out to ± 0.15 m; the cockpit heels and pitches in the frame. The OS's Reduce Motion holds
//   HORIZON_REDUCED (steadier still). V.helmCam.horizon → the numbers in force. Action is fixed to her port stern pulpit: her heel, pitch and heave exactly.
//   The dip (V.setDip(true): a live page with a veil; ./camDip.js): the player's pick never flies the eye. set() fades the view
//   to dark, cuts to the new camera's settled pose on the dark frame (onCut(fn) hears it, so the page settles its own eases),
//   and fades back in. V.view is the pick at once (the menu, the status line); V.shown the camera on screen; V.dark the veil's
//   opacity. Reduce Motion: a plain cut. Off (a capture, the unit tests): set() is the eased move above.
import { ViewBlend, blendPose, ease } from '../../src/boat/viewBlend.js';
import { cameras as sloopCameras } from '../../src/sim/craft/sloop/cameras.js';
import { HORIZON, HORIZON_REDUCED, HelmHorizonCamera, reducedNow } from '../sim/steadyCamera.js';
import { createActionCam } from '../sim/actionCam.js';
import { createCamDip } from './camDip.js';

export const VIEWS = Object.freeze(['follow', 'helm', 'action']);
// the player's words for them (the top bar's camera menu, the status line, the keys)
export const VIEW_WORDS = Object.freeze({ follow: 'Chase', helm: 'Helm', action: 'Action' });
// the Action camera's icon (a sports camera on a clamp): the top bar's camera menu in Sail and Cruise
export const ACTION_ICON = '<rect x="4.2" y="5.4" width="15.6" height="10.2" rx="2"/><circle cx="12" cy="10.5" r="3.1"/><path d="M9.4 15.6v3.6h5.2v-3.6M7 21h10"/><path d="M6.8 7.8h1.6"/>';
export const ACTION_MOVE = Object.freeze({ durS: 1.1 });
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mix = (a, b, e) => a + (b - a) * e;
// a pose between a and b (both live this frame): the eye in a line, the look and the up turned (normalised lerp), the lens between
export function mixPose(a, b, e) {
  if (e <= 0) return a;
  if (e >= 1) return b;
  const da = norm([a.target[0] - a.pos[0], a.target[1] - a.pos[1], a.target[2] - a.pos[2]]), db = norm([b.target[0] - b.pos[0], b.target[1] - b.pos[1], b.target[2] - b.pos[2]]);
  const pos = [0, 1, 2].map((i) => mix(a.pos[i], b.pos[i], e)), d = norm([0, 1, 2].map((i) => mix(da[i], db[i], e)));
  const ua = a.up ?? [0, 1, 0], ub = b.up ?? [0, 1, 0], up = norm([0, 1, 2].map((i) => mix(ua[i], ub[i], e)));
  return { pos, target: [pos[0] + d[0] * 10, pos[1] + d[1] * 10, pos[2] + d[2] * 10], up, fov: mix(a.fov, b.fov, e), near: Math.exp(mix(Math.log(a.near ?? 0.5), Math.log(b.near ?? 0.5), e)) };
}

export function createViews({ vessel, view: start = 'follow', followYaw = () => null, reduced = reducedNow } = {}) {
  const helmCam = new HelmHorizonCamera(sloopCameras(vessel).helm, reduced() ? HORIZON_REDUCED : HORIZON);
  const actionCam = createActionCam({ vessel });
  let view = VIEWS.includes(start) ? start : 'follow';
  const blend = new ViewBlend(view === 'helm' ? 'helm' : 'follow');
  // Action's layer: ak 0 (the pair under it) … 1 (the pulpit camera), dir its move
  let ak = view === 'action' ? 1 : 0, adir = 0;
  let followPose = null, lastBoat = null, onSet = null, onCut = null, dipOn = false;
  // a cut to v at its settled pose: the helm camera's filters and the pulpit camera start from this frame's boat, no ease after
  const settle = (v) => {
    if (v === 'helm') helmCam.reset();
    if (v === 'action') actionCam.reset();
    V.cut(v, { keepDip: true });
    onCut?.(v);
  };
  const dip = createCamDip({ apply: settle, reduced });
  const V = {
    helmCam, actionCam, blend,
    get view() { return dip.want ?? view; },
    get shown() { return view; },
    get dark() { return dip.dark; },
    get dipping() { return dip.active; },
    setDip(on) { dipOn = !!on; if (!dipOn) dip.reset(); return V; },
    dropDip() { dip.reset(); },   // another camera has the screen (Cruise): the pick stays as it is on screen
    onCut(fn) { onCut = fn; },
    get k() { return blend.k * (1 - ease(ak)); },
    get actionK() { return ease(ak); },
    get moving() { return (blend.k > 0 && blend.k < 1) || adir !== 0; },
    onChange(fn) { onSet = fn; },
    // deck.setView: a move from the camera's place now, slower when the chase had orbited away from astern
    // { dip: false }: the eased move even when the dip is on (Cruise's hand-over carries its own ease)
    set(v, { dip: dipIt = true } = {}) {
      if (!VIEWS.includes(v)) return V.view;
      if (dipOn && dipIt) {
        const was = V.view, r = dip.request(v, view);
        if (V.view !== was) onSet?.(V.view);
        return r === 'same' ? view : V.view;
      }
      if (v === view) return view;
      const was = view;
      view = v;
      if (v === 'action') { if (ak === 0) actionCam.reset(); adir = 1; }
      else if (was === 'action' || adir > 0) {   // out of Action: the pair under it cut to the view it lands on, the layer eases out
        if (blend.view !== v || blend.moving) { if (v === 'helm') helmCam.reset(); blend.jump(v); }
        adir = ak > 0 ? -1 : 0;
      } else {
        if (v === 'helm' && blend.k === 0) helmCam.reset();
        const s = lastBoat, d = followPose && s ? Math.hypot(followPose.pos[0] - s.x, followPose.pos[1], followPose.pos[2] - s.z) : undefined;
        blend.to(v, { distM: d, swingRad: s && followYaw() != null ? followYaw() - s.heading : 0 });   // the chase orbited away from astern: a slower swing
      }
      onSet?.(view);
      return view;
    },
    // C: the next camera, Chase → Helm → Action → Chase
    next() { return V.set(VIEWS[(VIEWS.indexOf(V.view) + 1) % VIEWS.length]); },
    toggle() { return V.next(1); },
    // a cut, no move (K2: knocked down past 45° the Helm and Action views cut to Chase: a 90° horizon makes people sick)
    cut(v, { keepDip = false } = {}) {
      if (!VIEWS.includes(v)) return view;
      if (!keepDip) dip.cancel();   // a cut of its own (the knockdown) wins over a pick still fading out
      const was = view; view = v;
      if (v === 'action') { ak = 1; adir = 0; } else { ak = 0; adir = 0; blend.jump(v); }
      if (was !== v) onSet?.(view);
      return view;
    },
    get dur() { return blend.dur; },
    // the camera chain's views part (deck.camera): the helm camera runs while it is the view or on the way; then the blend; then
    // Action's layer over it
    pose(dt, follow, boat, { look = null, zoom = 1, twa = null } = {}) {
      followPose = follow; lastBoat = boat;
      if (dip.active) dip.step(dt, view);   // before the pose: the dark frame is the cut's frame
      helmCam.horizon = reduced() ? HORIZON_REDUCED : HORIZON;   // read live: the filters keep their state, so the switch never pops
      const helmP = view === 'helm' || blend.k > 0 ? helmCam.update(dt, boat, { look: view === 'helm' ? look : null, zoom: view === 'helm' ? zoom : 1 }) : null;
      blend.step(dt);
      if (adir) {
        ak = Math.min(1, Math.max(0, ak + adir * Math.max(0, dt) / ACTION_MOVE.durS));
        if (ak === 1 || ak === 0) adir = 0;
        if (ak === 1 && view === 'action' && blend.k > 0) blend.jump('follow');   // Action is in: the pair under it waits on Chase
      }
      const base = blend.k <= 0 || !helmP ? { ...follow, near: follow.near ?? 0.5 } : blend.k >= 1 ? helmP : blendPose(follow, helmP, blend.e, { eye: helmP.pos, heading: boat.heading });
      if (ak <= 0 && view !== 'action') return base;
      const ap = actionCam.update(dt, boat);   // a fixed mount: no look, no zoom, no side
      return mixPose(base, ap, ease(ak));
    },
  };
  return V;
}
