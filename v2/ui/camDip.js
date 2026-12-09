// The camera picker's dip cut: a switch of camera (Sail's Chase, Helm, Action; Cruise's five) never flies the eye between two
// poses. The view fades to dark over CAM_DIP.outS, the camera cuts to the new camera's settled pose on the frame the view is
// fully dark, and the view fades back in over CAM_DIP.inS. Pure (no DOM, no wall clock): the page paints `dark` on its veil.
//   const D = createCamDip({ apply: (v) => cut the camera to v, reduced: () => bool })
//   D.request(v, shown)   v the camera asked for, shown the one on screen: 'dip' (a dip starts or retargets), 'same' (nothing to
//                         do), 'cut' (Reduce Motion: apply(v) now, no fade)
//   D.step(dt, shown)     once a frame before the camera's pose; calls apply(want) on the frame it reaches full dark; returns dark
//   D.dark                the veil's opacity, 0 … 1 (eased); D.want the camera asked for while a dip runs (else null);
//   D.active              a dip is under way (the frame does nothing else when false); D.cancel() lets the veil fade back in;
//                         D.reset() drops it at once
//   createVeilPaint(veil) → { paint(d), last }: the veil written only when its opacity changes
// Rapid presses retarget: during the fade out the newest pick wins (a pick back to the camera on screen fades back in, no cut);
// during the fade in a new pick fades out again from the darkness on screen. The fades never stack and the veil never steps.
export const CAM_DIP = Object.freeze({ outS: 0.15, inS: 0.25 });
const smooth = (u) => u * u * (3 - 2 * u);

export function createCamDip({ apply, reduced = () => false, D = CAM_DIP } = {}) {
  let k = 0, phase = null, want = null;   // k: the darkness before the ease (linear in time); phase: 'out' | 'in' | null
  const dip = {
    get dark() { return smooth(k); },
    get raw() { return k; },
    get phase() { return phase; },
    get want() { return want; },
    get active() { return phase !== null; },
    request(v, shown) {
      if (reduced()) { want = null; phase = k > 0 ? 'in' : null; apply(v); return 'cut'; }
      if (v === shown) {   // back to the camera on screen: no cut; fade back in from here
        if (phase === 'out') { want = null; phase = 'in'; return 'dip'; }
        return 'same';
      }
      want = v; phase = 'out';
      return 'dip';
    },
    step(dt, shown) {
      if (!phase) return 0;
      const s = Math.max(0, dt) || 0;
      if (phase === 'out') {
        k = Math.min(1, k + s / D.outS);
        if (k >= 1) {   // full dark: the one cut, then the fade in
          const v = want; want = null; phase = 'in';
          if (v != null && v !== shown) apply(v);
        }
      } else {
        k = Math.max(0, k - s / D.inS);
        if (k <= 0) phase = null;
      }
      return smooth(k);
    },
    cancel() { want = null; if (phase) phase = k > 0 ? 'in' : null; },
    reset() { want = null; phase = null; k = 0; },   // another camera took the screen (Cruise): no fade left to run
  };
  return dip;
}

// the page's side: the veil's opacity written only when it changes (the frame writes nothing while no dip runs).
// veil(op, secs): the sunrise veil (ui/seamanship.js sea.hooks.veil), over the 3D view and under the bar and the HUD
export function createVeilPaint(veil) {
  let last = 0;
  return {
    get last() { return last; },
    paint(d) { const v = Math.round(Math.min(1, Math.max(0, d)) * 1000) / 1000; if (v === last) return; last = v; veil(v, 0); },
  };
}
