// The sailplane's winch launch at Lake Tahoe Airport on the real page (sim/glider/airfield.js, render/airfieldParts.js), from the
// south shore's start, the afternoon's south-south-westerly pinned, arcade:
//   lined up  the Launch stands the sailplane on runway 18, the runway that runs into the wind, its wing on a tip; the club's hangar,
//             trailers and tied-down sailplanes and the winch truck at the far end drawn with the landmarks; the windsock by the
//             north threshold flies downwind
//   launch    the cable is taken up, the ground run, the climb: released at 400 m over the ground within 25 s of the cable's going
//             tight, then flying on its own; the launch saved as seen
//   again     the next Launch lines up again, and R starts already flying at the release
// [--shots <dir>]: stills of the airfield from the ground and from 200 m while lined up, and of the climb, each from a fixed eye put on
// the glider's camera (the player's own views stay as they are)
// Run by `npm run test:pages:v2 -- gliderWinch` (LAKESHORE_BASE set), or node v2/tests/pages/gliderWinch.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';
import { onRunway } from '../../sim/glider/airfield.js';

const h = await harness();
const { check } = h;
const argv = process.argv;
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : process.env.LAKESHORE_SHOTS ?? null;
const BASE_Q = 'seed=1&windspeed=5&winddir=200&weather=fair&attract=0&fv=1&once=0&chatter=0&mute=1&stage=off&cinema=0';
const Q = `${BASE_Q}&hour=15&birth=ski-run`;
const G = (t) => t.eval(() => window.__velia.played.get('glider').stats(), null, 'the glider\'s stats');
const DEG = Math.PI / 180;

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'sailplane', launchWinch: false },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  // a still from a fixed eye: { pos, target } world m, or { pos, ahead } m off the craft's place [x, y, z]
  const shot = async (name, eye) => {
    if (!SHOTS) return;
    await t.eval((e) => {
      const G = window.__velia.played.get('glider'), own = G.camera.bind(G);
      G.camera = (dt, c, o) => { const out = own(dt, c, o), k = G.stats().craft, tg = e.target ?? [k.x + e.ahead[0], k.y + e.ahead[1], k.z + e.ahead[2]]; return { ...out, pos: e.pos, target: tg, up: [0, 1, 0], fov: e.fov, near: 0.5 }; };
      window.__ownCam = own;
    }, eye, 'the still\'s eye');
    await t.sailFor(0.05);
    await t.page.screenshot({ path: `${SHOTS}/${name}.png` });
    await t.eval(() => { window.__velia.played.get('glider').camera = window.__ownCam; }, null, 'the camera back');
  };
  const P = (along, across, up) => { const [x, z] = onRunway(along, across); return [x, up, z]; };
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => { const w = window.__velia.played.get?.('glider')?.stats?.()?.winch; return w?.state === 'wait' && !w.held && !window.__velia.airLoading?.()?.shown; }, null, { what: 'lined up on the runway, the veil up', within: 60, timeout: 240000, step: 0.1, alsoWall: true });
  const s0 = await G(t);
  const into = 200 * DEG, off = Math.abs(Math.atan2(Math.sin(s0.launch.heading - into), Math.cos(s0.launch.heading - into))) / DEG;
  check(s0.launch.site === 'airfield' && s0.launch.runway === '18' && off < 15, `lined up on runway 18, into the wind from 200° (${JSON.stringify(s0.launch)}, ${off.toFixed(1)}° off it)`);
  const field = await t.eval(() => window.__velia.airfield ?? null, null, 'the airfield\'s parts');
  check(field?.triangles > 10000, `the club's hangar, trailers, sailplanes and the winch truck drawn (${JSON.stringify(field)})`);
  // the north threshold's windsock: its cloth's free end downwind of its pole
  const sock = await t.eval(() => {
    const L = window.__velia.landmarks, k = L.sites.findIndex((s) => s.name === 'windsock-airfield-north'), F = L.flags, per = F.positions.length / 3 / L.sites.length, s = L.sites[k];
    const o = (k * per + 8) * 3, w = window.__velia.windField.sample(s.x, s.z, window.__velia.B?.t ?? 0);
    const dx = F.positions[o] - s.x, dz = F.positions[o + 2] - s.z, l = Math.hypot(dx, dz), sp = Math.hypot(w.vx, w.vz);
    return { k, along: (dx * w.vx + dz * w.vz) / (l * sp), l };
  }, null, 'the windsock');
  check(sock.k >= 0 && sock.along > 0.8, `the windsock flies downwind (${JSON.stringify(sock)})`);
  // the moving map over the airfield: the chart's land under the craft and to every side (its base reaches past the airport), never
  // the chart's dark ground
  const mapPx = () => t.eval(() => {
    const cv = document.querySelector('#lk-fly .fd-map canvas'), g = cv.getContext('2d'), n = cv.width;
    return [[0.5, 0.5], [0.5, 0.2], [0.2, 0.45], [0.8, 0.45], [0.35, 0.3], [0.65, 0.3]].map(([x, y]) => [...g.getImageData(Math.round(x * n), Math.round(y * n), 1, 1).data].slice(0, 3));
  }, null, 'the map dial\'s pixels');
  const land = (c) => c[0] > 40 && c[0] > c[2] + 8;   // the chart's warm land (day 64, 58, 44 and its hillshade), against its navy ground
  await h.maybe(t.until(() => { const cv = document.querySelector('#lk-fly .fd-map canvas'), n = cv?.width, c = n ? cv.getContext('2d').getImageData(n >> 1, n >> 1, 1, 1).data : null; return !!c && c[0] > 40; }, null, { what: 'the map dial\'s ground drawn', within: 20, timeout: 60000, step: 0.25, alsoWall: true }), 'the map\'s ground');
  const px = await mapPx();
  check(px.every(land), `the moving map over the airfield shows the chart's land all round the craft (${JSON.stringify(px)})`);
  await t.sailFor(0.3);
  const gy = s0.craft.y - 0.58;
  await shot('1-ground', { pos: P(2505, 28, gy + 2), target: P(2380, -150, gy + 1), fov: 40 });
  await shot('3-above-200m', { pos: P(2640, 170, gy + 200), target: P(2385, -100, gy), fov: 45 });
  const cab = await t.eval(() => window.__velia.stats().glider?.render?.cable ?? null, null, 'the cable drawn');
  check(cab > 0, `the cable drawn from the hook to the winch (${cab} spans)`);
  // the launch: the cable taken up, released at 400 m within 25 s of it
  await t.until(() => window.__velia.played.get('glider').stats().winch?.state === 'slack', null, { what: 'the cable taken up', within: 3, step: 1 / 30 });
  let up = 0, shotClimb = false, rel = null;
  for (let i = 0; i < 300 && rel == null; i++) {
    await t.sailFor(0.1); up += 0.1;
    const s = await G(t);
    if (!shotClimb && s.winch?.state === 'climb' && s.winch.aglM > 150) {
      shotClimb = true;
      const H = s.craft.heading * DEG, f = [Math.sin(H), -Math.cos(H)], r = [Math.cos(H), Math.sin(H)];
      if (SHOTS) up += 0.05;   // the still's own frame
      await shot('2-climb', { pos: [s.craft.x + r[0] * 75 - f[0] * 5, s.craft.y - 32, s.craft.z + r[1] * 75 - f[1] * 5], ahead: [f[0] * 38, -22, f[1] * 38], fov: 50 });
    }
    if (s.winch?.state === 'free' || (!s.winch && s.state === 'aloft')) rel = { t: up, agl: s.craft.y - 0.58 - (await t.eval(() => { const c = window.__velia.played.get('glider').stats().craft; return window.__velia.played.get('glider').surface(c.x, c.z); }, null, 'the ground')) };
  }
  check(rel && rel.t <= 25 && rel.agl >= 390, `released at 400 m within 25 s of the cable going tight (${JSON.stringify(rel)})`);
  await t.sailFor(4);
  const s2 = await G(t);
  check(s2.state === 'aloft' && !s2.winch && s2.craft.airspeed > 20, `flying on its own after the release (${JSON.stringify(s2.craft)})`);
  check(await t.eval(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').launchWinch === true, null, 'saved'), 'the launch saved as seen');
  // the next Launch: lined up again; R starts already flying at the release
  await t.eval(() => window.__velia.played.get('glider').again(), null, 'Launch again');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'winch', null, { what: 'lined up again', within: 3, step: 1 / 30 });
  await h.maybe(t.page.locator('canvas').first().click({ position: { x: 640, y: 360 } }), 'a click on the canvas (the keys\' focus)');
  await t.page.keyboard.press('r');
  const skip = !!await h.maybe(t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what: 'R: already flying', within: 1, step: 1 / 30 }), 'R');
  const s3 = await G(t);
  check(skip && s3.craft.y > 380, `R: already flying at the release (${JSON.stringify(s3.craft)})`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
