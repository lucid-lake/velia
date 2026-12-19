// Flying the sailplane through a cumulus on the real page (air mode, desktop tier, Fair at 15:00 from Ski Run), heading west through the
// launch's own cloud (born full with the launch, over the same place every boot; its lobes drift with the wind, so where its rim stands
// differs from boot to boot), each frame taken a second or more into the flight from its pose (the march's history in motion):
//   deep      at the cloud's middle, 130 m over the base: the view is bright white, not a grey wash
// then flying on west and out, sinking 2 m/s, the frame read each half second until both have been seen:
//   thinning  the blue beyond shows in the gaps while white veils still pass the craft (not all cloud until the cloud ends)
//   leaving   the ground shows through the last veils (the frame under the craft part veil-bright, part dark ground)
// Run by `npm run test:pages:v2 -- airCloudInside` (LAKESHORE_BASE set), or node v2/tests/pages/airCloudInside.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&attract=0&fv=1&once=0&chatter=0&mute=1&stage=off&cinema=0&quality=high&birth=ski-run&hour=15&weather=fair';
// the frame's pixels clear of the dials and the top bar, as { luma, blue: b − r } arrays with the clip's width
const read = async (t, clip) => {
  const png = await t.page.screenshot({ type: 'png', clip });
  return t.eval(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, luma = [], blue = [];
    for (let i = 0; i < d.length; i += 4) { luma.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); blue.push(d[i + 2] - d[i]); }
    return { luma, blue, w: c.width };
  }, png.toString('base64'), 'the frame\'s pixels');
};
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const share = (a, f) => a.filter(f).length / a.length;

// Each flight gets its own clock. After a whole crossing the wind can
// carry the rim beyond the starting point of the short exit test.
async function launch() {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '', glider: 'sailplane', launchWinch: true },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return !!(g?.active && !window.__velia.airLoading?.()?.shown && ['stand', 'aloft', 'winch'].includes(g.state)); },
    null, { what: 'the sailplane flying', within: 90, timeout: 300000, step: 0.25, alsoWall: true });
  await t.sailFor(1);
  await t.page.keyboard.press('r'); await t.sailFor(3);
  if (await t.eval(() => !!document.getElementById('lk-help')?.checkVisibility(), null, 'the keys panel')) { await t.page.keyboard.press('h'); await t.pause(300); }
  check((await t.eval(() => window.__velia._stats().cloudsNear?.on, null, 'the near march')) === true, 'the near march runs');
  // the launch's cloud: the first of the sky's (sim/thermalClouds.js pickClouds: the launch's pin holds its place first), kept for every pose
  const sky = await t.eval(() => {
    const G = window.__velia.played.get('glider'), s = G.sky(), c = G.stats().craft, k = s.clouds[0];
    return { id: k.id, x: k.x, z: k.z, rM: k.rM, topM: k.topM, w: k.w, ceilM: s.ceilM, n: s.n, tReal: G.stats().tReal, awayM: Math.hypot(k.x - c.x, k.z - c.z) };
  }, null, 'the sky');
  check(sky.w > 0.9, `the launch's cloud stands whole: id ${sky.id} at x ${sky.x.toFixed(0)}, z ${sky.z.toFixed(0)}, radius ${sky.rM.toFixed(0)} m, top ${sky.topM.toFixed(0)} m, share ${sky.w.toFixed(2)}, ${sky.awayM.toFixed(0)} m from the craft; the ceiling ${sky.ceilM.toFixed(0)} m; ${sky.n} clouds in the sky ${sky.tReal} s into the page's flying`);
  return { t, sky };
}

async function exitFlight() {
  const { t, sky } = await launch();
  // 30 m east of the place f cloud radii west of the cloud's middle, dy over the base, heading west; then a second of flight
  const fly = async (f, dy, climb = 0) => {
    await t.eval(({ x, y, z, climb }) => window.__velia.played.get('glider').place({ x, y, z, heading: -Math.PI / 2, climb }),
      { x: sky.x - (sky.rM * f - 30), y: sky.ceilM + dy - climb, z: sky.z, climb }, 'the pose');
    await t.sailFor(1);
  };
  await fly(-0.05, 130);
  const deep = await read(t, SKY);
  check(mean(deep.luma) > 205, `deep in the cloud the view is bright white (mean ${mean(deep.luma).toFixed(0)} of 255)`);

  await fly(0.15, 115, -2);
  const OUT_S = 16, EACH_S = 0.5, seen = [];
  let thin = null, left = null;
  for (let s = 1; s <= OUT_S && !(thin && left); s += EACH_S) {
    if (s > 1) await t.sailFor(EACH_S);
    const up = await read(t, SKY), low = await read(t, LOW);
    const gaps = share(up.blue, (v) => v > 40), veiled = share(low.luma, (v) => v > 205), ground = share(low.luma, (v) => v < 150);
    seen.push(`${s} s: ${(gaps * 100).toFixed(0)} % of the sky blue; under the craft ${(veiled * 100).toFixed(0)} % veil-bright, ${(ground * 100).toFixed(0)} % dark ground`);
    if (gaps > 0.1 && veiled > 0.05) thin ??= { s, gaps, veiled };
    if (veiled > 0.05 && ground > 0.1) left ??= { s, veiled, ground };
  }
  console.log(`flying out:\n  ${seen.join('\n  ')}`);
  check(!!thin, thin ? `toward the rim: the blue shows in the gaps (${(thin.gaps * 100).toFixed(0)} % of the sky) while the veils still pass the craft (${(thin.veiled * 100).toFixed(0)} % of the frame under it veil-bright), ${thin.s} s on`
    : `toward the rim: no frame of ${OUT_S} s of flight out showed the blue in gaps between the veils`);
  check(!!left, left ? `leaving: the ground shows through the last veils (${(left.veiled * 100).toFixed(0)} % of the frame under the craft veil-bright, ${(left.ground * 100).toFixed(0)} % dark ground), ${left.s} s on`
    : `leaving: no frame of ${OUT_S} s of flight out showed the ground through the veils`);
  await t.close();
}
const SKY = { x: 250, y: 70, width: 780, height: 240 }, LOW = { x: 200, y: 440, width: 880, height: 270 };   // the sky between the dials; the frame under the craft

await exitFlight();
const { t, sky } = await launch();
// The ordinary high start finds rising air below base. A separate staged approach
// starts above base. No pose or input changes between the east and west edges.
const flight = () => t.eval(() => {
  const { craft, view } = window.__velia.played.get('glider').stats();
  return { craft, view, resets: window.__velia._stats().cloudsNear.resets };
}, null, 'sailplane and cloud history');
const { craft, view } = await flight();
check(view === 'eye', 'sailplane launches in the cockpit');
// LOW must see the ground below the aircraft throughout the crossing.
// The cockpit now fills that region by default. Start the Chase → Eye
// test in Chase and let its camera cut settle before recording history.
await t.eval(() => window.__velia.played.get('glider').setView('chase'), null, 'select chase');
await t.until(() => window.__velia.played.get('glider').stats().view === 'chase', null,
  { what: 'chase before entering cloud', within: 1, step: 1 / 30 });
await t.sailFor(0.5);
check(craft.y < sky.ceilM && craft.climb > 0, `below base at ${craft.y} m, rising ${craft.climb} m/s`);
await t.eval(({ x, y, z }) => window.__velia.played.get('glider').place({ x, y, z, heading: -Math.PI / 2, speed: 34, climb: -1 }),
  { x: sky.x + 730, y: sky.ceilM + 162, z: sky.z }, 'approach from the east');
let previous = 0, entered = false, emerged = false, resets;
for (const sec of [2, 12, 16, 20, 24, 28, 34, 38, 42, 48, 54, 60]) {
  await t.sailFor(sec - previous);
  previous = sec;
  const f = await flight(), { luma } = await read(t, LOW);
  const veil = share(luma, (v) => v > 205), ground = share(luma, (v) => v < 150);
  console.log(`${sec}s, ${Math.round(f.craft.x - sky.x)} m east, ${Math.round(100 * veil)}% white, ${Math.round(100 * ground)}% ground`);
  if (sec === 2) {
    resets = f.resets;
    check(veil < 0.2 && ground > 0.1, 'ground visible on approach');
  }
  if (veil > 0.7 && ground < 0.05) entered = true;
  if (entered && f.craft.x < sky.x && veil < 0.2 && ground > 0.2) { emerged = true; break; }
}
check(entered && emerged, 'the lower view fills with cloud and clears west of centre in one pass');
check((await flight()).resets === resets, 'history stays live throughout the crossing');

// Chase and seated eye can face the same direction across a cut.
const before = await flight();
await t.page.keyboard.press('c');
await t.until(() => window.__velia.played.get('glider').stats().view === 'eye', null,
  { what: 'seated view', within: 1, step: 1 / 30 });
const first = await flight();
await t.sailFor(1 / 30);
const second = await flight();
check(first.resets === before.resets + 1 && second.resets === first.resets,
  `cockpit cut drops history once (${before.resets} → ${first.resets} → ${second.resets})`);

// Cross the wind field's tile boundaries from Ski Run to the north face
// of Tallac. A cold cloud survey used to stop a single frame for 300 ms.
// Only read the renderer's published version. Asking the player for sky()
// again would give the survey another work slice inside the measured frame.
const move = await t.eval(async () => {
  const v = window.__velia, g = v.played.get('glider');
  const before = v._stats().clouds.air.version;
  g.place({ x: 1950, z: 2850, y: 995, speed: 27, climb: -1, heading: Math.atan2(127 - 1950, 2850 - 5346) });
  let worst = 0;
  for (let i = 0; i < 150; i++) {
    const start = performance.now();
    await v.advance(1 / 30);
    worst = Math.max(worst, performance.now() - start);
  }
  const s = v._stats();
  return { worst, before, after: s.clouds.air.version, cleared: s.ground.drape.cleared };
}, null, 'Tallac relocation and wind survey', { ms: 180000 });
check(move.cleared > 0 && move.after > move.before, `new terrain and cloud map after relocation (${JSON.stringify(move)})`);
h.budget(move.worst, 100, 'slowest frame during a cold flight relocation');
await t.close();
await h.done();
