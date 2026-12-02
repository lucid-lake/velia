// The dial's no-go wedge is the sailing fact: about 42 degrees either side of the true wind, steady. It once took its half-angle
// from the luff angle plus the leeway (atan2(v, u)), which near a stop, in irons or going astern reached 90-180 degrees, and its
// centre from the apparent wind, which swings there too. Behaviour only: the Coach's DOM (the wedge's path) over a sweep of speeds
// (astern to 8 kn), side drift, wind angles and gusts, given the options the v2 dial used to pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { luffAwaDeg, BOAT } from '../../src/sim/boat.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';

const HZ = 60, DEG = Math.PI / 180, KN = 1.943844;
const wrapD = (a) => ((a + 540) % 360) - 180;

function wedgeOf(el) {
  const n = el.querySelector('.wedge').getAttribute('d').match(/-?\d+(\.\d+)?/g).map(Number);   // M bx by L x0 y0 A r r 0 0 1 x1 y1 Z
  const [bx, by, x0, y0] = n, [x1, y1] = n.slice(-2);
  const ang = (x, y) => Math.atan2(x - bx, -(y - by)) / DEG;
  const a0 = ang(x0, y0), half = wrapD(ang(x1, y1) - a0) / 2;
  return { half, mid: wrapD(a0 + half) };
}

test('the no-go wedge: a 38-50 degree half-angle about the true wind at every speed (astern to 8 kn), drift and wind angle; it moves smoothly', async () => {
  const dom = installDom();
  try {
    const { createCaptainView } = await import('../../src/ui/captainView.js');
    const S = { x: 0, z: 0, heading: 0, sog: 0, leeway: 0, trueWind: { speed: 5, angle: 0 }, apparentWind: { speed: 5, angle: 0 }, mainFill: 1, jibFill: 1, boomAngle: 0.2, jibAngle: 0.2 };
    const coach = { pro: () => false, race: () => false, cues: () => ({}) };
    const view = () => createCaptainView({ storage: null, always: true, wedge: 'apparent', luffDeg: (s) => Math.round(luffAwaDeg(BOAT, s.leeway ?? 0)), coach, state: () => S });
    let cv, worst = { lo: 90, hi: 0, jump: 0 }, i = 0;
    for (const uKn of [-1.5, -0.3, 0, 0.1, 0.5, 1, 2, 4, 6, 8]) for (const vMs of [0, 0.15, -0.4]) for (const twaD of [0, 10, 30, 45, 90, 135, 180, -60]) {
      let prev = null; cv?.dispose?.(); cv = view();   // a fresh dial per case: the wind does not jump between cases
      for (let f = 0; f < 3 * HZ; f++, i++) {
        const gust = 8 * Math.sin(i * 0.37) + 4 * Math.sin(i * 1.91);   // a gusty, shifty wind, ±12 degrees, changing every frame
        const u = uKn / KN, tw = (twaD + gust) * DEG, tws = 5;
        S.sog = Math.hypot(u, vMs); S.leeway = Math.abs(u) > 0.05 ? Math.atan2(vMs, u) : 0;
        S.trueWind = { speed: tws, angle: tw };
        const ax = tws * Math.sin(tw), ay = tws * Math.cos(tw) + u;   // the apparent wind off the bow, the boat's own way added
        S.apparentWind = { speed: Math.hypot(ax, ay), angle: Math.atan2(ax, ay) };
        cv.update(1 / HZ);
        const w = wedgeOf(cv.el);
        worst.lo = Math.min(worst.lo, w.half); worst.hi = Math.max(worst.hi, w.half);
        if (prev) worst.jump = Math.max(worst.jump, Math.abs(wrapD(w.mid - prev.mid)), Math.abs(w.half - prev.half));
        if (f > 2 * HZ) assert.ok(Math.abs(wrapD(w.mid - twaD)) < 8, `${uKn} kn, drift ${vMs} m/s, TWA ${twaD}: wedge centred ${w.mid.toFixed(1)} vs ${twaD}`);
        prev = w;
      }
    }
    assert.ok(worst.lo >= 38 && worst.hi <= 50, `half-angle ${worst.lo.toFixed(1)}-${worst.hi.toFixed(1)} degrees`);
    assert.ok(worst.jump < 1, `the wedge moved ${worst.jump.toFixed(2)} degrees in one frame in a gusty wind (smoothed)`);
    // her own turn moves the wedge at once (the wind did not move; the bow did)
    cv.dispose?.(); cv = view(); S.trueWind = { speed: 5, angle: 40 * DEG }; for (let f = 0; f < 5 * HZ; f++) cv.update(1 / HZ);
    S.heading = 30 * DEG; S.trueWind = { speed: 5, angle: 10 * DEG }; cv.update(1 / HZ);
    assert.ok(Math.abs(wedgeOf(cv.el).mid - 10) < 1, `after a 30 degree turn the wedge sits at ${wedgeOf(cv.el).mid.toFixed(1)} (TWA 10)`);
  } finally { dom.restore?.(); }
});
