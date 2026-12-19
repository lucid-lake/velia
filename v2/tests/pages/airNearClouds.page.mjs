// The near cloud march on the real page (air mode, desktop tier): off for Sail, on for the glider with its grid under the pixel cap; the
// seam: one cumulus 4.3 km off, straddling the hand-over, draws the same whether the hand-over sits at 4,000 m or 2,200 m (two loads,
// the same pose: the whole sky's mean difference stays under a few levels, and the cloud is there); the near march's own cloud draws
// over the sky (the frame differs from the same pose with the march off).
// Run by `npm run test:pages:v2 -- airNearClouds` (LAKESHORE_BASE set), or node v2/tests/pages/airNearClouds.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&wind=2&attract=0&fv=1&once=0&chatter=0&hour=13&mute=1&stage=off&cinema=0&birth=fannette&weather=fair&quality=high';
const settings = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '', glider: 'hang' };
const withoutNear = 'terrain,rocks,forest,boat,kayaks,birds,water,sky,night,storm,fireworks,cockpit,towns,glider,smoke,canopymap,airfloor,airdensity';

// The load can take a different number of frames per page. Pin the simulation time (wind drift) and
// hour (light) as in tools/film/glider.mjs. Reapply a complete pose before each settled test step.
let fixture;
async function capture(label, extra = '', off = false) {
  const t = await h.boot({ query: Q + extra, person: true, settings,
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  if (label === 'A') {
    const sail = await t.eval(() => window.__velia._stats().cloudsNear);
    check(sail && sail.on === false && sail.frames === 0, `Sail draws no near march (${JSON.stringify(sail)})`);
  }
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => {
    const v = window.__velia, g = v.played.get?.('glider'), s = g?.stats?.();
    if (!s?.active || v.airLoading?.()?.shown) return false;
    if (s.state === 'stand') g.runNow();
    return s.state === 'aloft' && v._stats().clouds.air?.weight === 1;
  }, null, { what: 'hang glider aloft with a full sky', within: 90, timeout: 300000, step: 0.25, alsoWall: true });

  const state = await t.eval(async ({ layers, fixture }) => {
    const v = window.__velia, g = v.played.get('glider'), clock = v.clock;
    // The thermal survey has its own refresh clock. Reuse the full first
    // live survey as input to both marches. The density, projection, wind
    // advection, shading and history all remain the production paths.
    const live = g.sky();
    const s = fixture ?? {
      clouds: live.clouds.slice(0, live.n), n: live.n, ceilM: live.ceilM,
      x: live.x, z: live.z, version: live.version,
    };
    g.sky = () => s;
    const c = s.clouds.slice(0, s.n).filter((o) => o.w > 0.9).sort((a, b) => b.rM - a.rM)[0];
    const cloud = [c.id, c.x, c.z, c.rM];
    const pose = { x: c.x, y: 1300, z: c.z + 4300, heading: 0, speed: 14 };
    s.x = pose.x; s.z = pose.z;
    const pin = 36;   // Allow the full launch and Fair transition before all four views settle.
    const target = clock.steps + Math.round((pin - clock.t) / clock.dt);
    if (clock.steps >= target) throw new Error(`launch passed ${pin} s pin at ${clock.t}`);
    for (let i = 0; clock.steps < target; i++) {
      if (i > 900) throw new Error(`clock stalled at ${clock.t} before ${pin} s pin`);
      g.place(pose);
      // Land halfway through the target tick. Subtract the launch's fractional
      // remainder so rounding cannot lose a tick during the 120 settled frames.
      const remaining = (target - clock.steps + 0.5) * clock.dt - clock.acc;
      await v.advance(target - clock.steps <= 8 ? remaining / 2 : 1 / 30);
    }
    clock.setHour(13);
    if (layers) v.setLayers(layers);
    for (let i = 0; i < 120; i++) {
      g.place(pose);
      await v.advance(1 / 30);
    }
    if (clock.steps !== target + 120 * 8) throw new Error(`unexpected settled clock at ${clock.t}`);
    const stats = g.stats();
    return { survey: fixture ? null : s, cloud, view: stats.view, time: +clock.t.toFixed(4), drift: v.weatherWind.drift.map((x) => +x.toFixed(3)), near: v._stats().cloudsNear };
  }, { layers: off ? withoutNear : null, fixture }, 'hold 4.3 km south of the cloud', { ms: 180000 });
  fixture ??= state.survey;
  delete state.survey;
  console.log(label, JSON.stringify(state));
  const pixels = await shot(t.page);
  check(t.errors.length === 0, `${label}: no page errors ${t.errors.join(' | ')}`);
  await t.close();
  const { near, ...scene } = state;
  return { pixels, near, scene };
}

// the sky's pixels (the top 55 % of the frame, the HUD's bar and dials masked) as a grey array
const shot = async (page) => {
  const png = await page.screenshot({ type: 'png', clip: { x: 200, y: 70, width: 880, height: 330 } });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, g = new Float32Array(d.length / 4);
    for (let i = 0; i < g.length; i++) g[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    return Array.from(g);
  }, png.toString('base64'));
};
const meanDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const bright = (a) => a.filter((v) => v > 190).length / a.length;

try {
  const { pixels: A, near: air, scene } = await capture('A');
  check(air.on === true && air.frames > 60, `aloft: the near march runs (${JSON.stringify(air)})`);
  check(air.grid[0] * air.grid[1] <= 5e5 && air.scale >= 2, `its grid ${air.grid} stays under 0.5 Mpx`);
  check(air.rays === Math.ceil(air.grid[0] / 2) * Math.ceil(air.grid[1] / 2) && air.rays <= 0.26e6, `one texel in four a frame: ${air.rays} rays`);
  check(bright(A) > 0.01, `a cloud stands in the sky at ${scene.cloud} (${(bright(A) * 100).toFixed(1)} % bright pixels)`);
  const { pixels: B, near: off, scene: without } = await capture('B', '', true);
  check(off.on === false, 'the layer switch drops the march');
  const { pixels: C, scene: farKey } = await capture('C', '&nearhand=2200');
  const { pixels: A2, scene: control } = await capture('A2');
  check([without, farKey, control].every((s) => JSON.stringify(s) === JSON.stringify(scene)), 'same cloud, view, time and drift in all four captures');
  const seam = meanDiff(A, C), far = meanDiff(A, B), floor = meanDiff(A, A2);
  check(seam < floor + 1.5, `the seam: a cloud at the hand-over reads the same at 4,000 m and 2,200 m (mean grey difference ${seam.toFixed(2)} of 255; the page against itself ${floor.toFixed(2)})`);
  check(Math.abs(bright(A) - bright(C)) < 0.02, `and holds as much cloud (${(bright(A) * 100).toFixed(1)} % against ${(bright(C) * 100).toFixed(1)} %)`);
  check(far > 1, `the march draws: the same page's frame differs from the same pose with it off (mean grey difference ${far.toFixed(2)})`);
} catch (e) { check(false, e?.stack ?? String(e)); }
await h.done();
