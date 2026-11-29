// The marina's opening overview (2026-11-29): the arrival's form for a start tied up in Lakeside Marina's slip. The first look at
// the lake is from high over the marina, north up as the Chart and the home card's map: the basin, the slips and the moored boats, her
// own berth on the north dock, the gap between the walls with its red and green lights, the free wall's head, the old pilings and the
// open lake beyond, so the route out reads bottom to top before the player takes the helm. It holds holdS, then one continuous move
// down and round, like a drone's descent, into the Boat view (the marina view behind her) over descS. No cut and no new UI.
//   The move: the aim glides from the basin to her, the eye's bearing round the aim swings the short way (north up to the marina view's
//   bearing), its elevation comes down and its distance shrinks on a log scale (an even sense of approach). All four follow one
//   progress curve, introEase: a smooth trapezoid (the speed rises on a sin² ramp over rampK of the move, holds, falls the same way), so
//   the speed and the acceleration are zero at both ends and the acceleration stays bounded; the live Boat view is the end point
//   each frame, so the move lands on whatever that view does (the marina view's crane, the pilot backing her out).
//   The player never waits: any key, click, touch or wheel during it shortens the rest (the progress rate ramps to 1/skipS over rampS:
//   no velocity step); the input itself still reaches the game. The harbour pilot waits only through the hold (main.js sailOutFrame):
//   she casts off during the descent, as the arrival's start did.
// Where: as the arrival (src/core/features.js arrival: every live page, a phone too; never a capture, ?headless=1, an automated browser
// unless ?arrival=1, nor Reduce Motion); the first Sail of a page load when the start is tied up in the slip. The camera is on the
// overview from the first frame behind the cards (armed), so the loading card's gate (engine/firstView.js) checks the overview's eye.
//   const m = createMarinaIntro({ enabled, reduced: () => bool });
//   m.arm()            the start is the slip: the camera on the overview (behind the cards)    m.disarm()   another start or mode
//   m.start()          the home card's entry into Sail → true if it plays (Reduce Motion: false)
//   m.step(dt)         each frame (wall seconds)          m.skip()   an input (its own listeners call it)
//   m.camera(c)        the view's pose → the intro's      m.active (armed or playing), m.holding (the pilot waits), m.state
const DEG = Math.PI / 180;

export const MARINA_INTRO = Object.freeze({
  holdS: 2.5,      // the overview held still: the eye reads the basin, the gap and the way out
  descS: 5.0,      // the move down into the Boat view
  skipS: 2.0,      // an input: the rest of the move at this pace (a whole move's length)
  rampS: 0.5,      // the pace's change after an input, eased (no velocity step, no acceleration step)
  rampK: 0.35,     // the share of the move spent speeding up (and slowing down) on the sin² ramp
  // the overview (world m: x east, z south; Lakeside Marina, v2/assets/towns/harbour.json): north up (the eye due south of the aim),
  // 48° down, 125 m from the aim: the eye 93 m up, 135 m from her (inside the crew's 160 m draw: render/boat/crew.js crewShown).
  // 16:9 and 4:3 frames (the height binds; v2/tests/marina-intro.test.mjs): her berth a quarter above the middle, the gap 44 %, the
  // free wall's head 58 %, the water beyond to the top edge; the moored boats under the middle, the slips' far end under a desktop's
  // cockpit
  aim: Object.freeze([12892, 0, -538]),
  azDeg: 180, elDeg: 48, distM: 125, fov: 40,
});

// the progress of the move at u (0..1): a smooth trapezoid (sin² ramps over k at each end, a steady pace between); 0 → 0, 1 → 1,
// the speed and the acceleration zero at both ends
export function introEase(u, k = MARINA_INTRO.rampK) {
  const x = Math.min(1, Math.max(0, u)), V = 1 / (1 - k);
  const up = (w) => V * (w / 2 - (k / (2 * Math.PI)) * Math.sin((Math.PI * w) / k));
  if (x <= k) return up(x);
  if (x >= 1 - k) return 1 - up(1 - x);
  return V * (k / 2 + (x - k));
}

// the overview's pose { pos, target, fov }
export function overviewPose(I = MARINA_INTRO) {
  const az = I.azDeg * DEG, el = I.elDeg * DEG, a = I.aim;
  return { pos: [a[0] + Math.sin(az) * Math.cos(el) * I.distM, a[1] + Math.sin(el) * I.distM, a[2] - Math.cos(az) * Math.cos(el) * I.distM], target: [a[0], a[1], a[2]], fov: I.fov };
}

// a pose's eye round its target: { az (clockwise from north, the eye's bearing), el, r }
const sph = (p) => { const dx = p.pos[0] - p.target[0], dy = p.pos[1] - p.target[1], dz = p.pos[2] - p.target[2], h = Math.hypot(dx, dz); return { az: Math.atan2(dx, -dz), el: Math.atan2(dy, h), r: Math.hypot(h, dy) }; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the pose s (0: the overview o, 1: the view c) of the way: the target lerped, the bearing swung by the turn (the short way, kept
// continuous with prevTurn when given), the elevation lerped, the distance on a log scale, the lens lerped. → { pose, turn }
export function introPose(c, o, s, prevTurn = null) {
  const a = sph(o), b = sph(c);
  let turn = wrap(b.az - a.az);
  if (prevTurn != null) turn = prevTurn + wrap(turn - prevTurn);
  if (!(s < 1)) return { pose: c, turn };
  const az = a.az + turn * s, el = a.el + (b.el - a.el) * s, r = Math.exp(Math.log(a.r) + (Math.log(Math.max(1e-3, b.r)) - Math.log(a.r)) * s);
  const t = [0, 1, 2].map((i) => o.target[i] + (c.target[i] - o.target[i]) * s);
  const pos = [t[0] + Math.sin(az) * Math.cos(el) * r, t[1] + Math.sin(el) * r, t[2] - Math.cos(az) * Math.cos(el) * r];
  return { pose: { ...c, pos, target: t, fov: o.fov + ((c.fov ?? o.fov) - o.fov) * s }, turn };
}

export function createMarinaIntro({ enabled = false, reduced = () => false, win = globalThis, I = MARINA_INTRO } = {}) {
  let phase = enabled ? 'idle' : 'off', t = 0, u = 0, rate = 1 / I.descS, r0 = rate, rampT = 0, turn = null, endedBy = null, skipped = false, off = null;
  const o = overviewPose(I);
  const finish = (why) => { phase = 'done'; endedBy = why; off?.(); off = null; };
  const skip = () => {
    if (phase !== 'hold' && phase !== 'descend') return false;
    if (skipped) return false;
    skipped = true; r0 = rate; rampT = 0;
    if (phase === 'hold') phase = 'descend';   // the move starts now, at rest, its pace ramping up as in the move
    return true;
  };
  const listen = () => {
    if (!win?.addEventListener) return;
    const ac = new AbortController(), opt = { capture: true, passive: true, signal: ac.signal };
    for (const k of ['keydown', 'pointerdown', 'touchstart', 'wheel']) win.addEventListener(k, skip, opt);   // the input still reaches the game
    off = () => ac.abort();
  };
  const s = () => (phase === 'armed' || phase === 'hold' ? 0 : phase === 'descend' ? introEase(u, I.rampK) : 1);
  return {
    get enabled() { return phase !== 'off'; },
    get active() { return phase === 'armed' || phase === 'hold' || phase === 'descend'; },
    get playing() { return phase === 'hold' || phase === 'descend'; },
    get holding() { return phase === 'armed' || phase === 'hold'; },
    get progress() { return s(); },
    get state() { return { phase, t: +t.toFixed(3), u: +u.toFixed(4), s: +s().toFixed(4), skipped, endedBy }; },
    overview: o,
    arm() { if (phase === 'idle') phase = 'armed'; return phase === 'armed'; },
    disarm() { if (phase === 'armed' || phase === 'idle') finish('other'); },
    start() {
      if (phase !== 'armed' && phase !== 'idle') return false;
      if (reduced()) { finish('reduced'); return false; }
      phase = 'hold'; t = 0; u = 0; listen();
      return true;
    },
    step(dt) {
      if (phase !== 'hold' && phase !== 'descend') return;
      const d = Math.min(Math.max(dt, 0), 0.1);
      t += d;
      if (phase === 'hold') { if (t >= I.holdS) phase = 'descend'; return; }
      if (skipped) { rampT += d; const w = Math.min(1, rampT / I.rampS); rate = r0 + (1 / I.skipS - r0) * w * w * (3 - 2 * w); }   // the quicker pace, eased in
      u = Math.min(1, u + rate * d);
      if (u >= 1) finish(skipped ? 'input' : 'time');
    },
    skip,
    camera(c) {
      if (!c || !(phase === 'armed' || phase === 'hold' || phase === 'descend')) return c;
      const r = introPose(c, o, s(), turn); turn = r.turn;
      return r.pose;
    },
    dispose() { off?.(); off = null; },
  };
}
