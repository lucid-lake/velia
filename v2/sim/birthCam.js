// A start's opening camera. The hero further than 35° off the bow (the row's camYawDeg), or a row's own framed shot (camShot):
// the camera starts turned to it, holds for the row's camHoldS of sim (else holdS), then the chase brings it back. The hold
// counts from the first frame the lake is on screen (the card gone; a capture has no card), not from the pose: the sim runs
// behind the card and the shell, and a hold counted from the pose was over before the player saw the lake.
// The glance is the player's to end: any input (a drag, a zoom, a hand on the helm, a sheet or a winch, another view) yields it
// at once (yieldTo: the chase on and the drag applied this frame; a framed shot hands over to the follow view in yieldS).
import { blendShot } from '../../src/sim/boat/followCamera.js';

const DEG = Math.PI / 180;
export const BIRTH_CAM = Object.freeze({ easeS: 3, yieldS: 0.35 });

export function createBirthCam({ B, holdS, off = () => false, headless = false, K = BIRTH_CAM }) {
  let until = null, arm = false, hold = holdS, shot = null, ease = K.easeS;
  return {
    get active() { return until != null; },
    set(pose) {
      if (!B || !(pose?.camYawDeg || pose?.camShot) || off()) return;
      B.follow.yaw = (pose.headingDeg + (pose.camYawDeg || 0)) * DEG;   // (a row's camShot frames its hero whatever the glance)
      B.follow.chase = false; hold = pose.camHoldS ?? holdS; shot = pose.camShot ?? null; ease = K.easeS;
      until = B.t + hold; arm = !headless;   // a capture counts from the pose
    },
    // each sim step, with the card's state (null or 'gone': the lake is on screen)
    step(card) {
      if (until == null) return;
      if (arm) { if (card == null || card === 'gone') { arm = false; until = B.t + hold; } }
      else if (B.t >= until) { until = null; B.follow.chase = true; }   // the hero shown: the camera's chase on again
    },
    // the player's input: the camera is theirs now. The follow camera keeps the yaw on screen (a drag turns it from there); a framed
    // shot gives way over yieldS. → true when it yielded
    yieldTo() {
      if (until == null) return false;
      arm = false; B.follow.chase = true;
      if (!shot) { until = null; return true; }
      const left = Math.min(until - B.t, K.yieldS); until = B.t + Math.max(0, left); ease = K.yieldS;
      return true;
    },
    // the arrival is the start's camera move: the hold gives way to it, the view behind her
    cancel() { until = null; arm = false; B.follow.yaw = B.phys.state.heading; B.follow.chase = true; },
    // the row's own opening shot over the follow pose c: the hero framed with her to one side, the camera behind her and to the
    // left of her line to it; eased back into the follow view over the hold's last easeS (yieldS after an input)
    frame(c) {
      if (!B || !shot || until == null) return c;
      const s = B.state, P = shot.at, ux = P[0] - s.x, uz = P[2] - s.z, L = Math.hypot(ux, uz) || 1, fx = ux / L, fz = uz / L;
      const pos = [s.x - fx * shot.back + fz * shot.side, shot.up, s.z - fz * shot.back - fx * shot.side];
      const w = Math.max(0, Math.min(1, (until - B.t) / ease));
      return { ...c, ...blendShot(c, { pos, target: [P[0], P[1], P[2]], fov: shot.fov, w }, [s.x, 0, s.z]) };
    },
  };
}

// The opening as main.js runs it: the start's camera above and the player's input over it. Any input (a drag, a zoom, another view, a
// hand on her: the helm, a sheet, a winch, a driver such as NAV or the pilots) yields the camera at once; a hand ends the opening. The
// shore starts (rule 'along' or 'away') sail themselves along the shore; until the page's entry (enter: the home card's Set sail, or a
// capture's first frame) she sails on her spot (B.holdAt), so the entry shows the pose the card showed, the same at every visit, and
// her run along the shore starts there. A start set after the entry (a move while sailing) is never held; a hand frees her at once.
//   const O = createOpening({ B, cam, viewK })   O.set(pose)   O.enter()   O.step(hands) → null | 'hand'   O.active (no hand yet on a shore start)
export function createOpening({ B, cam, viewK = () => 0 } = {}) {
  let on = false, entered = false, seen = B?.handCount ?? 0;
  return {
    get active() { return on; },
    set(pose) { on = !!B && (pose?.rule === 'along' || pose?.rule === 'away'); seen = B?.handCount ?? 0; if (B && !entered) B.holdAt(on ? pose : null); },
    enter() { entered = true; B?.holdAt(null); },
    step(h = {}) {
      if (!B) return null;
      const n = B.handCount, moved = n !== seen; seen = n;
      if (!cam.active && !on) return null;
      const hand = moved || !!B.driven || !!h.steer || !!h.pull || !!(h.trim && Object.values(h.trim).some(Boolean));
      const look = !!(h.orbit && (h.orbit[0] || h.orbit[1])) || (!!h.zoom && h.zoom !== 1) || viewK() > 0;
      if (hand || look) cam.yieldTo();   // the camera is the player's now
      if (hand && on) { on = false; B.holdAt(null); return 'hand'; }
      return null;
    },
  };
}
