// A shore start's opening is the same at every visit (sim/birthCam.js createOpening, sim/boat.js holdAt): on the real page, at the
// three shore starts (Off Tahoe City, Zephyr Cove, Sand Harbor), with the home card up:
//   - under the card she sails on her spot: 3 s of sim leave her x and z where the card first showed her, on the start heading, way on
//   - Set sail: the pose at the entry is the pose the card showed, and the page moves no start (no birthplace 'moved' event)
//   - from the entry she sails on along her heading, from that spot
// The pages run on the test clock (lib/harness.mjs).
// Run by `npm run test:pages:v2 -- openingHold`, or node v2/tests/pages/openingHold.page.mjs --base http://127.0.0.1:<port>
import { pickMode } from './pick.mjs';
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'mode=sail&hour=15&seed=1&attract=0&kayaks=0&chatter=0&arrival=1';
const POSE = () => {
  const V = window.__velia, s = V.boat.sim.phys.state;
  return { x: s.x, z: s.z, hd: s.heading * 180 / Math.PI, sog: s.sog, moved: V.__moved, card: document.getElementById('lk-load')?.dataset.state };
};
const dh = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

try {
  for (const id of ['tahoe-city', 'zephyr-cove', 'sand-harbor']) {
    const ready = () => window.__veliaLoading?.state === 'home' && !!window.__velia?.m4?.front && !!window.__velia.birthplaces;
    const t = await h.boot({ person: true, query: `${Q}&birth=${id}`, ready });
    await t.eval(() => { const V = window.__velia; V.__moved = 0; V.birthplaces.on('moved', () => { V.__moved++; }); }, null, 'count the moves');
    const shown = await t.eval(POSE, null, 'the pose under the card');
    await t.sailFor(3);
    const held = await t.eval(POSE, null, 'the pose 3 s later');
    const drift = Math.hypot(held.x - shown.x, held.z - shown.z);
    check(held.card === 'home' && held.x === shown.x && held.z === shown.z, `${id}: under the home card she stays on her spot (${drift.toFixed(2)} m in 3 s; card ${held.card})`);
    check(Math.abs(dh(shown.hd, held.hd)) < 3 && held.sog > 0.5, `${id}: on her heading with way on (${dh(shown.hd, held.hd).toFixed(1)}°, ${held.sog.toFixed(2)} m/s)`);
    await pickMode(t.page, 'sail');
    const entry = await t.eval(POSE, null, 'the pose at the entry');
    const off = Math.hypot(entry.x - shown.x, entry.z - shown.z);
    check(entry.x === shown.x && entry.z === shown.z && entry.moved === 0, `${id}: the entry shows the pose the card showed, no start moved (${off.toFixed(2)} m; ${entry.moved} moves)`);
    await t.sailFor(2);
    const run = await t.eval(POSE, null, 'the pose 2 s after the entry');
    const d = Math.hypot(run.x - shown.x, run.z - shown.z), brg = Math.atan2(run.x - shown.x, -(run.z - shown.z)) * 180 / Math.PI;
    const a = dh(shown.hd, brg);
    check(d > 2 && Math.abs(a) < 15 && run.moved === 0, `${id}: from the entry she sails on along her heading (${d.toFixed(1)} m, ${a.toFixed(0)}° off it; ${run.moved} moves)`);
    check(!t.errors.length, `${id}: no page errors (${t.errors.join(' | ').slice(0, 160) || 'none'})`);
    await t.close();
  }
} catch (e) {
  check(false, `the run: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
