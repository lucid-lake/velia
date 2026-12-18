// A film take's flying cameras and low pass on the real game (tools/film/gliderCam.mjs; ?filmcam=1), a hang glider placed over
// Emerald Bay off Fannette:
//   roll      a rolling chase's pose carries its own up: the frame's eye takes it (the horizon tilts with the wing's bank), and
//             the craft's bank comes back with its place for the next pose; a pose without an up is drawn level
//   lowPass   G.lowPass(m): left alone, the craft holds its feet m over the lake; a null gives the game's guard back, which lifts it
//   speed     G.place({ …, speed }): the craft starts at that airspeed, its flow and the air it had eased into dropped; without,
//             its speed and flow are kept
// Run by `npm run test:pages:v2 -- gliderCamShip` (LAKESHORE_BASE set), or node v2/tests/pages/gliderCamShip.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';
import { GliderRig, ahead } from '../../../tools/film/gliderCam.mjs';
import { takeQuery } from '../../../tools/film/glider-shot.mjs';

const h = await harness();
const { check } = h;
const DT = 1 / 60, DEG = Math.PI / 180, FOOT = 1;   // the hang glider's feet hang 1 m under its place (sim/glider/polars.js footM)

try {
  const query = takeQuery({ url: { birth: 'fannette', hour: 12, seed: 1 } }).replace(/&testclock=1$/, '');
  const t = await h.boot({ viewport: [1280, 720], query, person: true, settings: { ...SEEN, launchRun: false },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-fm[data-fm=arcade]'); await t.pause(300);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return !!g?.active && ['stand', 'aloft'].includes(g.state) && !window.__velia.airLoading?.()?.shown; }, null,
    { what: 'launched (on the ramp or aloft), the loading screen gone', within: 120, timeout: 300000, step: 0.25, alsoWall: true });
  await t.sailFor(1);
  const G = (fn, arg) => t.page.evaluate(`(${fn})(window.__velia.played.get('glider'), ${JSON.stringify(arg ?? null)})`);
  // the bay's water by the course's low gates: over the lake, 60 m up, heading east
  const place = (y) => G((g, [y, D]) => g.surface(10, 200) <= 0 && g.place({ x: 10, z: 200, y, heading: 85 * D }), [y, DEG]);
  check(await place(60), 'placed over the bay\'s water');

  // ---- the rolling chase: the frame's eye takes the pose's up; the craft's bank comes back ----
  const film = (pose, keys) => G(async (g, [p, k, d]) => { if (p !== 0) g.film(p); g.hold(k); await window.__velia.advance(d); return { craft: g.film(), s: g.stats() }; }, [pose, keys, DT]);
  let { craft, s } = await film(0, []);
  const rig = new GliderRig({ kind: 'chase', off: [0, 2.2, -9], roll: 0.8 });
  let pose = rig.pose(craft, 0), upOff = 0, tiltMax = 0;
  for (let i = 0; i < 240; i++) {   // D held 4 s: the keys' bank steepens to the full 60° past 2 s
    ({ craft, s } = await film(pose, ['KeyD']));
    upOff = Math.max(upOff, Math.hypot(...s.eye.up.map((v, j) => v - pose.up[j])));
    tiltMax = Math.max(tiltMax, Math.acos(Math.min(1, pose.up[1] / Math.hypot(...pose.up))) / DEG);
    pose = rig.pose(ahead(craft, DT), DT);
  }
  check(upOff < 1e-6, `the frame's eye takes the chase's up every frame (${upOff.toExponential(1)} off)`);
  check(Math.abs(craft.bank / DEG - s.craft.bank) < 0.5 && s.craft.bank > 50,
    `the take is handed the craft's bank: ${(craft.bank / DEG).toFixed(1)}° in a held right turn (the game's ${s.craft.bank}°)`);
  check(tiltMax > 35 && tiltMax < 52, `the horizon tilts with the wing: ${tiltMax.toFixed(1)}° at 0.8 of its bank`);
  ({ s } = await film({ pos: pose.pos, target: pose.target, fov: 40 }, []));
  check(s.eye.up[0] === 0 && s.eye.up[1] === 1 && s.eye.up[2] === 0, 'a pose with no up is drawn level');
  await film(null, []);

  // ---- the low pass: hands off over the lake ----
  const settle = async (m, y0, secs) => { await G((g, m) => g.lowPass(m), m); await place(y0); await t.sailFor(secs); const c = (await G((g) => g.stats())).craft; return c.y; };
  const game = await settle(null, 6, 5), low = await settle(3, 6, 5);
  check(game > 8, `the game's guard lifts a craft left alone at 6 m over the lake (${game} m after 5 s)`);
  check(low - FOOT > 2.6 && low - FOOT < 3.6, `a film take's low pass holds the feet 3 m over the lake (${(low - FOOT).toFixed(1)} m after 5 s)`);
  await G((g) => g.lowPass(null)); await t.sailFor(5);
  const back = (await G((g) => g.stats())).craft.y;
  check(back > low + 3, `a null gives the game's guard back: it climbs again (${back} m)`);
  // ---- a placed speed: nothing kept of the flight before ----
  const speedAt = async (speed) => { await G((g, [v, D]) => g.place({ x: 10, z: 200, y: 60, heading: 85 * D, speed: v }), [speed, DEG]); return G((g) => ({ v: g.stats().craft.airspeed, flow: g.craft.flow, w: Math.hypot(g.craft.w.x, g.craft.w.y, g.craft.w.z) })); };
  const before = (await G((g) => g.stats())).craft.airspeed, kept = await speedAt(null), set = await speedAt(31);
  check(Math.abs(kept.v - before) < 0.01 && kept.flow > 0.5, `a place keeps the craft's speed and its flow from the low run (${kept.v} m/s, flow ${kept.flow.toFixed(2)})`);
  check(Math.abs(set.v - 31) < 0.01 && set.flow === 0 && set.w === 0, `a place with a speed starts the flight afresh: ${set.v} m/s, no flow, still air to ease from`);
  check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `gliderCamShip: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
