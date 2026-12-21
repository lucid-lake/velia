// The glider course's gates on the real page (render/gates.js), The Narrows in the hang glider, read off the screen: the next gate is
// one thin steady ring whose drawn width follows its width in metres, and it never moves on the clock.
//   width      the craft placed level 30 m and 70 m short of gate 4 (index 3), heading through it: the ring's two sides, on the row
//              of its centre, are as wide as GATES.w.ring at their distance through the lens (within 1.5 px), never wider, and the
//              nearer ring is the wider
//   steady     the same pose drawn four times, 0.5 to 0.8 s of test time apart: the same width each time, and the same light, summed as
//              the luma of the ring's pixels under saturation (a clipped pixel cannot show a flicker), within 3 % (no pulse, no breath, no flash)
//   far        800 m short: the ring still drawn, a thin ring of light where its centre falls, at least the width floor (raceLines.js
//              LINE_LOOK.minPx) thick: each side's run of lit pixels on the centre's row is 2 px or more where the ring is a fraction of one,
//              and the lit pixels round it are at least 2.5 a pixel of its circumference (a ring drawn at its true width lights about 2)
// Run by `npm run test:pages:v2 -- gliderGates` (LAKESHORE_BASE set), or node v2/tests/pages/gliderGates.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const K = 3;   // the gate: low over the lake, the bay behind it

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang' }, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-ledger [data-cs=narrows]'); await t.pause(300);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.course?.state === 'countdown', null, { what: 'The Narrows\' countdown', within: 60, timeout: 180000, step: 0.1, alsoWall: true });
  await t.eval(() => window.__velia.played.get('glider').autopilot(true), null, 'the pilot\'s hands');
  check((await t.eval(() => window.__velia.played.get('glider').stats().smoke?.on, null, 'the smoke')) === false, 'straight entry leaves no vapor');
  await t.until((k) => window.__velia.played.get('glider').stats().course?.next >= k, K, { what: `gate ${K + 1} next`, within: 120, step: 0.25 });
  const { gate, ringM } = await t.eval((k) => Promise.all([import('/sim/flightCourses.js'), import('/render/gates.js')])
    .then(([c, g]) => ({ gate: c.courseOf('narrows').gates[k], ringM: g.GATES.w.ring })), K, 'the gate and the ring\'s width');
  // the craft d m short of the gate, level (40 m over the ground where it rises), heading through it; the eye settled 0.4 s
  const place = (d) => t.eval(([g, d]) => {
    const P = window.__velia.played.get('glider'), hd = (g.heading * Math.PI) / 180;
    P.autopilot(false); P.hold([]);
    const x = g.at[0] - Math.sin(hd) * d, z = g.at[2] + Math.cos(hd) * d;
    P.place({ x, y: Math.max(g.at[1] + 2, window.__velia.terrain.field.height(x, z) + 40), z, heading: hd, climb: 0 });
  }, [gate, d], `placed ${d} m short`).then(() => t.sailFor(0.4));
  // a world point through the last view's lens (1280 x 720): screen x, y, its view depth and the lens's focal length (px)
  const project = (e, q) => {
    const f = e.target.map((v, i) => v - e.pos[i]), fl = Math.hypot(...f), F = f.map((v) => v / fl);
    const R = [F[1] * e.up[2] - F[2] * e.up[1], F[2] * e.up[0] - F[0] * e.up[2], F[0] * e.up[1] - F[1] * e.up[0]], rl = Math.hypot(...R), Rn = R.map((v) => v / rl);
    const U = [Rn[1] * F[2] - Rn[2] * F[1], Rn[2] * F[0] - Rn[0] * F[2], Rn[0] * F[1] - Rn[1] * F[0]], w = q.map((v, i) => v - e.pos[i]);
    const zf = w[0] * F[0] + w[1] * F[1] + w[2] * F[2], fy = 360 / Math.tan((e.fov * Math.PI) / 360);
    return { x: 640 + ((w[0] * Rn[0] + w[1] * Rn[1] + w[2] * Rn[2]) / zf) * fy, y: 360 - ((w[0] * U[0] + w[1] * U[1] + w[2] * U[2]) / zf) * fy, zf, fy };
  };
  const hd = (gate.heading * Math.PI) / 180, across = [Math.cos(hd), 0, Math.sin(hd)];
  const sides = [-1, 1].map((s) => gate.at.map((v, i) => v + across[i] * gate.r * s));
  // the frame: each side's run of ring pixels on the centre's row (contiguous amber above 150 red), its width
  // and the ring's light: the luma summed over the run's inner pixels (its two edge pixels, which a sub-pixel shift moves, left out)
  // that have no channel clipped (a clipped pixel cannot show a flicker), and how many there were
  const read = async () => {
    const e = (await t.eval(() => window.__velia.played.get('glider').stats().eye, null, 'the eye'));
    const png = PNG.sync.read(await t.page.screenshot({ type: 'png' })), W = png.width;
    const red = (x, y) => png.data[(y * W + x) * 4];
    const c = project(e, gate.at), y = Math.round(c.y);
    return sides.map((q) => {
      const p = project(e, q), x0 = Math.round(p.x);
      let a = -1, b = -1, light = 0, under = 0;
      const px = (x) => png.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 3), luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      // Granite can also exceed 150 red. Find the amber run nearest
      // the projected gate, then interpolate its two subpixel edges.
      const amber = (x) => red(x, y) > 150 && red(x, y) - px(x)[1] > 20;
      for (let dx = 0; dx <= 12 && a < 0; dx++) {
        for (const x of [x0 - dx, x0 + dx]) if (amber(x)) { a = b = x; break; }
      }
      if (a >= 0) {
        while (a > 0 && amber(a - 1)) a--;
        while (b + 1 < W && amber(b + 1)) b++;
      }
      // Measure the half-contrast width against each side's local background.
      // A fixed red cutoff counts illuminated terrain in the antialiased edge.
      let peak = 0;
      for (let x = a; x >= 0 && x <= b; x++) peak = Math.max(peak, red(x, y));
      const edge = (x, step) => {
        const background = [2, 3, 4].map(i => red(x + step * i, y)).sort((l, r) => l - r)[1];
        const half = Math.max(150, (background + peak) / 2);
        let inner = x;
        while (inner >= a && inner <= b && red(inner, y) < half) inner -= step;
        if (inner < a || inner > b) return NaN;
        const hi = red(inner, y), lo = Math.min(half, red(inner + step, y));
        return (hi - half) / Math.max(1, hi - lo) - Math.abs(inner - x);
      };
      if (a >= 0) for (let x = a + 1; x < b; x++) if (Math.max(...px(x)) < 255) { light += luma(px(x)); under++; }
      return { px: a < 0 ? 0 : b - a + edge(a, -1) + edge(b, 1), want: (ringM * p.fy) / p.zf, light, under, at: [x0, y] };
    });
  };
  const near = (await place(30), await read());
  // three more draws of the same pose, each after 0.1, 0.25 and 0.4 s more of test time than the place's own settling
  const later = [];
  for (const extra of [0.1, 0.25, 0.4]) later.push((await t.sailFor(extra), await place(30), await read()));
  const mid = (await place(70), await read());
  for (const [s, r] of [['30 m', near], ['70 m', mid]]) {
    check(r.every((q) => q.px > 0 && Math.abs(q.px - q.want) <= 1.5 && q.px <= q.want + 1.5),
      `${s} short: the ring's sides ${r.map((q) => q.px.toFixed(2)).join(' and ')} px wide, its ${ringM} m through the lens ${r.map((q) => q.want.toFixed(1)).join(' and ')} px (${JSON.stringify(r.map((q) => q.at))})`);
  }
  check(near[0].px + near[1].px > mid[0].px + mid[1].px, `nearer, wider: ${near[0].px + near[1].px} px at 30 m against ${mid[0].px + mid[1].px} px at 70 m`);
  const lightOf = (r) => (r[0].light + r[1].light) / Math.max(1, r[0].under + r[1].under), draws = [near, ...later], lights = draws.map(lightOf);
  check(draws.every((r) => r[0].under + r[1].under > 0), `steady: the ring's light is read under saturation (${draws.map((r) => r[0].under + r[1].under).join(', ')} unclipped pixels a draw)`);
  check(draws.every((r) => r.every((q, i) => Math.abs(q.px - near[i].px) <= 1)) && Math.max(...lights) - Math.min(...lights) <= 0.03 * Math.max(...lights),
    `steady: four draws of the same pose 0.5 to 0.8 s apart, the same ring (${draws.map((r) => r.map((q) => q.px.toFixed(2)).join('/')).join(', ')} px; mean luma ${lights.map((l) => l.toFixed(1)).join(', ')})`);
  // 800 m short: a ring of light where the centre falls (red over the window's median by 40)
  await place(800);
  const e = await t.eval(() => window.__velia.played.get('glider').stats().eye, null, 'the eye');
  const png = PNG.sync.read(await t.page.screenshot({ type: 'png' })), c = project(e, gate.at), cx = Math.round(c.x), cy = Math.round(c.y), rpx = (gate.r * c.fy) / c.zf;
  const reds = [];
  for (let y = cy - 20; y <= cy + 20; y++) for (let x = cx - 20; x <= cx + 20; x++) reds.push(png.data[(y * png.width + x) * 4]);
  const med = [...reds].sort((a, b) => a - b)[reds.length >> 1], lit = reds.filter((r) => r > med + 40).length;
  check(lit >= 2 * rpx, `800 m short: the ring drawn, ${lit} lit pixels round (${cx}, ${cy}) for a ring ${(2 * rpx).toFixed(1)} px across`);
  // the floor: on the centre's row each side's run of lit pixels (red over the window's median by 40) about its projected point
  const farSides = sides.map((q) => {
    const x0 = Math.round(project(e, q).x);
    let run = 0, best = 0;
    for (let x = x0 - 4; x <= x0 + 4; x++) { run = png.data[(cy * png.width + x) * 4] > med + 40 ? run + 1 : 0; best = Math.max(best, run); }
    return best;
  });
  const farPx = (ringM * c.fy) / c.zf;
  const round = 2 * Math.PI * rpx;
  check(farSides.every((r) => r >= 2) && lit >= 2.5 * round,
    `800 m short: the ring held at its width floor, each side ${farSides.join(' and ')} px on the centre's row where its ${ringM} m is ${farPx.toFixed(2)} px; ${lit} lit pixels for ${round.toFixed(0)} px round`);
  const gs = await t.eval(() => window.__velia.played.get('glider').stats().gates, null, 'the gates\' stats');
  check(gs.course === 'narrows' && gs.next === K && gs.draws > 0, `the gates drawn: ${JSON.stringify(gs)}`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  h.check(false, `the gates' page: ${e.stack ?? e}`);
}
await h.done();
