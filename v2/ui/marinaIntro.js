// The marina's opening fly-over (2026-11-29): the arrival's form for a start tied up in Lakeside Marina's slip. The first look at the
// lake is from high over the marina, already moving, as a racing game's opening fly-over shows the track: the basin, the slips and the
// moored boats, her own berth on the north dock, the gap between the walls with its red and green lights, the free wall's head, the old
// pilings and the open lake beyond, so the route out reads before the player takes the helm. Then one continuous move down and round
// into the Boat view (the marina view behind her). No hold, no cut, no new UI: the camera is never still until it lands.
//   The path (one clock, tau, 0..totalS): the eye orbits the aim clockwise at spinDegS from the first moments (a sin² ramp in over
//   spinInS, out over spinOutS before the landing), looking up the route out to the north-north-west first; from descFromS the descent
//   (introEase: a smooth trapezoid, its speed and acceleration zero at both ends) carries the aim from the basin to her, the rest of the
//   bearing round to the marina view's, the elevation down and the distance in on a log scale. The orbit's speed plus the descent's never
//   reaches zero before the landing; every term has bounded acceleration. The live Boat view is the end point each frame, so the move
//   lands on whatever that view does (the marina view's crane, the pilot backing her out).
//   The player never waits: any key, click, touch or wheel speeds the clock up (eased over rampS) so the rest takes about skipS; the
//   input itself still reaches the game. The harbour pilot waits until pilotAtS of the path (main.js sailOutFrame), or the first input.
// Where: as the arrival (src/core/features.js arrival: every live page, a phone too; never a capture, ?headless=1, an automated browser
// unless ?arrival=1, nor Reduce Motion); the first Sail of a page load when the start is tied up in the slip. The camera is on the
// opening pose from the first frame behind the cards (armed), so the loading card's gate (engine/firstView.js) checks that eye.
//   const m = createMarinaIntro({ enabled, reduced: () => bool });
//   m.arm()            the start is the slip: the camera on the opening pose (behind the cards)    m.disarm()   another start or mode
//   m.start()          the home card's entry into Sail → true if it plays (Reduce Motion: false)
//   m.step(dt)         each frame (wall seconds)          m.skip()   an input (its own listeners call it)
//   m.cancel()         a drag or a zoom (a hand on the camera): the overview ends, its last pose easing into the live view over handS; the pilot is released
//   m.camera(c)        the view's pose → the intro's      m.active (armed or playing), m.holding (the pilot waits), m.state
const DEG = Math.PI / 180;

export const MARINA_INTRO = Object.freeze({
  totalS: 9.0,     // the whole path, start to landing
  descFromS: 2.5,  // the descent's start (its sin² ramp keeps the first seconds a gentle push in: the overview still reads)
  spinDegS: 6,     // the orbit round the aim (°/s) from the first moments to the landing's ease
  spinInS: 0.6,    // the orbit's ease in (under the home card's 0.9 s fade)
  spinOutS: 2.0,   // the orbit's ease out before the landing
  pilotAtS: 3.0,   // the pilot may cast off from here (she backs out as the camera comes down)
  skipS: 2.0,      // an input: the rest of the path in about this long
  rampS: 0.5,      // the clock's speed-up after an input, eased (no velocity step)
  handS: 0.8,      // a drag or a zoom takes the camera: the overview's last pose eases into the live Boat view over this
  rampK: 0.35,     // the descent's share spent speeding up (and slowing down) on its sin² ramp
  // the opening (world m: x east, z south; Lakeside Marina, v2/assets/towns/harbour.json): the eye south-south-east of the aim (bearing
  // 150°), looking up the route out (330°), 48° down, 130 m from the aim: the eye 97 m up, 137 m from her (inside the crew's 160 m
  // draw: render/boat/crew.js crewShown, so they never appear on the way down). 16:9 and 4:3 frames (v2/tests/marina-intro.test.mjs):
  // her berth, the gap, the free wall's head and the moored boats in frame through the orbit's first seconds; the way out bottom to top
  aim: Object.freeze([12892, 0, -538]),
  azDeg: 150, elDeg: 48, distM: 130, fov: 40,
});

// the progress of the descent at u (0..1): a smooth trapezoid (sin² ramps over k at each end, a steady pace between); 0 → 0, 1 → 1,
// the speed and the acceleration zero at both ends
export function introEase(u, k = MARINA_INTRO.rampK) {
  const x = Math.min(1, Math.max(0, u)), V = 1 / (1 - k);
  const up = (w) => V * (w / 2 - (k / (2 * Math.PI)) * Math.sin((Math.PI * w) / k));
  if (x <= k) return up(x);
  if (x >= 1 - k) return 1 - up(1 - x);
  return V * (k / 2 + (x - k));
}
// the integral of a sin² ramp 0 → 1 over r, at t (0..r): the distance covered at unit top speed
const rampInt = (t, r) => (r > 0 ? Math.max(0, Math.min(t, r)) / 2 - (r / (2 * Math.PI)) * Math.sin((Math.PI * Math.max(0, Math.min(t, r))) / r) : 0);
// the orbit's seconds at full rate by tau (its speed: a sin² ramp in over spinInS, full, a sin² ramp out over spinOutS ending at totalS)
export function spinS(tau, I = MARINA_INTRO) {
  const T = I.totalS, t = Math.min(T, Math.max(0, tau)), a = I.spinInS, b = I.spinOutS;
  const full = (T - a - b) + a / 2 + b / 2;   // the whole path's
  if (t <= a) return rampInt(t, a);
  if (t <= T - b) return a / 2 + (t - a);
  return full - rampInt(T - t, b);
}
// the descent's progress at tau
export const descentAt = (tau, I = MARINA_INTRO) => introEase((tau - I.descFromS) / (I.totalS - I.descFromS), I.rampK);

// the opening pose { pos, target, fov }
export function overviewPose(I = MARINA_INTRO, azDeg = I.azDeg) {
  const az = azDeg * DEG, el = I.elDeg * DEG, a = I.aim;
  return { pos: [a[0] + Math.sin(az) * Math.cos(el) * I.distM, a[1] + Math.sin(el) * I.distM, a[2] - Math.cos(az) * Math.cos(el) * I.distM], target: [a[0], a[1], a[2]], fov: I.fov };
}

// a pose's eye round its target: { az (clockwise from north, the eye's bearing), el, r }
const sph = (p) => { const dx = p.pos[0] - p.target[0], dy = p.pos[1] - p.target[1], dz = p.pos[2] - p.target[2], h = Math.hypot(dx, dz); return { az: Math.atan2(dx, -dz), el: Math.atan2(dy, h), r: Math.hypot(h, dy) }; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the pose at descent s (0: the opening o, 1: the view c) with spin rad of orbit added (spinTot: the whole path's orbit, so the bearing
// lands on the view's at s 1): the target lerped, the bearing the opening's + spin + the rest of the turn × s (clockwise first: the turn
// in −30°..330°, kept continuous with prevTurn), the elevation lerped, the distance on a log scale, the lens lerped. → { pose, turn }
export function introPose(c, o, s, prevTurn = null, spin = 0, spinTot = 0) {
  const a = sph(o), b = sph(c);
  let turn = ((b.az - a.az) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  if (turn > 330 * DEG) turn -= 2 * Math.PI;
  if (prevTurn != null) turn = prevTurn + wrap(turn - prevTurn);
  if (!(s < 1)) return { pose: c, turn };
  const az = a.az + spin + (turn - spinTot) * s, el = a.el + (b.el - a.el) * s, r = Math.exp(Math.log(a.r) + (Math.log(Math.max(1e-3, b.r)) - Math.log(a.r)) * s);
  const t = [0, 1, 2].map((i) => o.target[i] + (c.target[i] - o.target[i]) * s);
  const pos = [t[0] + Math.sin(az) * Math.cos(el) * r, t[1] + Math.sin(el) * r, t[2] - Math.cos(az) * Math.cos(el) * r];
  return { pose: { ...c, pos, target: t, fov: o.fov + ((c.fov ?? o.fov) - o.fov) * s }, turn };
}

export function createMarinaIntro({ enabled = false, reduced = () => false, win = globalThis, I = MARINA_INTRO } = {}) {
  let handT = 0, last = null, phase = enabled ? 'idle' : 'off', t = 0, tau = 0, rate = 1, r0 = 1, r1 = 1, rampT = 0, turn = null, endedBy = null, skipped = false, off = null;
  const o = overviewPose(I), spinTot = I.spinDegS * DEG * spinS(I.totalS, I);
  const finish = (why) => { phase = 'done'; endedBy = why; off?.(); off = null; };
  const skip = () => {
    if (phase !== 'move' || skipped) return false;
    skipped = true; r0 = rate; rampT = 0; r1 = Math.max(1, (I.totalS - tau) / I.skipS);
    return true;
  };
  const listen = () => {
    if (!win?.addEventListener) return;
    const ac = new AbortController(), opt = { capture: true, passive: true, signal: ac.signal };
    for (const k of ['keydown', 'pointerdown', 'touchstart', 'wheel']) win.addEventListener(k, skip, opt);   // the input still reaches the game
    off = () => ac.abort();
  };
  const at = () => (phase === 'move' ? tau : phase === 'armed' ? 0 : I.totalS);
  const smooth = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
  return {
    get enabled() { return phase !== 'off'; },
    get active() { return phase === 'armed' || phase === 'move' || phase === 'hand'; },
    get playing() { return phase === 'move'; },
    get holding() { return phase === 'armed' || (phase === 'move' && !skipped && tau < I.pilotAtS); },
    get progress() { return descentAt(at(), I); },
    get state() { return { phase, t: +t.toFixed(3), tau: +tau.toFixed(3), s: +descentAt(at(), I).toFixed(4), rate: +rate.toFixed(3), skipped, endedBy }; },
    overview: o,
    arm() { if (phase === 'idle') phase = 'armed'; return phase === 'armed'; },
    disarm() { if (phase === 'armed' || phase === 'idle') finish('other'); },
    start() {
      if (phase !== 'armed' && phase !== 'idle') return false;
      if (reduced()) { finish('reduced'); return false; }
      phase = 'move'; t = 0; tau = 0; listen();
      return true;
    },
    step(dt) {
      if (phase === 'hand') { handT += Math.min(Math.max(dt, 0), 0.1); if (handT >= I.handS) finish('camera'); return; }
      if (phase !== 'move') return;
      const d = Math.min(Math.max(dt, 0), 0.1);
      t += d;
      if (skipped) { rampT += d; const w = Math.min(1, rampT / I.rampS); rate = r0 + (r1 - r0) * w * w * (3 - 2 * w); }   // the quicker clock, eased in
      tau = Math.min(I.totalS, tau + rate * d);
      if (tau >= I.totalS) finish(skipped ? 'input' : 'time');
    },
    skip,
    cancel() {
      if (phase !== 'move') return false;
      phase = 'hand'; handT = 0; off?.(); off = null;
      return true;
    },
    camera(c) {
      if (c && phase === 'hand' && last) {
        const w = 1 - smooth(handT / I.handS), mix = (a, b) => [0, 1, 2].map((i) => b[i] + (a[i] - b[i]) * w);
        return { ...c, pos: mix(last.pos, c.pos), target: mix(last.target, c.target), fov: c.fov + ((last.fov ?? c.fov) - c.fov) * w };
      }
      if (!c || !(phase === 'armed' || phase === 'move')) return c;
      const x = at(), r = introPose(c, o, descentAt(x, I), turn, I.spinDegS * DEG * spinS(x, I), spinTot); turn = r.turn; last = r.pose;
      return r.pose;
    },
    dispose() { off?.(); off = null; },
  };
}
