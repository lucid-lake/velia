// The hill launches' props (v2/render/launchSite.js, the Blender pieces tools/gliders/build_launch.py writes to v2/assets/gliders/
// launch.glb): each ramp decked in boards with a rail each side, on posts to the slope; a windsock on its mast beside the deck's top,
// clear of a hang glider's wing, that turns downwind and fills with the wind; a hang glider waiting on the far side, nose into the
// wind, its sail clear of the ground; three cars on their four wheels in the pull-out by the road; none of it on the line behind the
// ramp's top, where the run's camera stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heightAt } from '../../src/sim/terrain.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { gliderSitesOf } from '../sim/regions.js';
import { HILL } from '../sim/hillLaunch.js';
import { POLARS } from '../sim/glider/polars.js';
import { LAUNCH_SLOTS, LAUNCH_LOOK, SOCK, DECK, launchModels, launchParts, launchPlan, sockFlight, sockPose, createLaunchProps } from '../render/launchSite.js';
import { loadCraftsFromDisk } from './helpers/crafts.mjs';

const DEG = Math.PI / 180;
await loadCraftsFromDisk();   // the air pack's own load: the props' model among the crafts'
const models = launchModels();
const ramps = gliderSitesOf(CURRENT_WATERS).hills.flatMap((h) => h.ramps);
const ground = (x, z) => Math.max(0, heightAt(x, z));
const { parts, socks } = launchParts(models, heightAt, ramps);
const pts = (names) => parts.filter((p) => names.includes(Object.keys(LAUNCH_LOOK).find((k) => LAUNCH_LOOK[k].a === p.a && LAUNCH_LOOK[k].rough === p.rough)))
  .flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i) => p.pos.slice(i * 3, i * 3 + 3)));
const near = (P, r, m) => P.filter((p) => Math.hypot(p[0] - r.at[0], p[2] - r.at[1]) < m);
const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u); };

test('launch.glb: every piece the game places, each face a material the game colours, the occlusion baked', () => {
  for (const g of ['ramp', 'post', 'footing', 'beam', 'pole', 'sock', 'carA', 'carB', 'carC']) assert.ok(models.launch[g]?.length > 0, `the ${g}`);
  const ao = models.launch.carA.filter((_, i) => i % 10 === 9);
  assert.ok(Math.min(...ao) < 0.5 && Math.max(...ao) === 1, `the occlusion baked (${Math.min(...ao)} to ${Math.max(...ao)})`);
});

test('each ramp: boards across its deck, a rail each side, posts from the slope to its joists', () => {
  for (const r of ramps) {
    const boards = near(pts(['timberA', 'timberB', 'timberC']), r, HILL.rampM + 1), f = [Math.sin(r.facingDeg * DEG), -Math.cos(r.facingDeg * DEG)];
    const along = new Set(boards.map((p) => Math.round(((p[0] - r.at[0]) * f[0] + (p[2] - r.at[1]) * f[1]) * 1000)));
    assert.ok(along.size >= 2 * Math.floor(HILL.rampM / (DECK.boardM + DECK.gapM)), `${r.id}: ${along.size} board edges down the deck`);
    const top = ground(r.at[0], r.at[1]), rail = boards.filter((p) => p[1] > top + DECK.rail.top - 0.3 - Math.max(0, (p[0] - r.at[0]) * f[0] + (p[2] - r.at[1]) * f[1]) * Math.tan(HILL.deckDeg * DEG));
    assert.ok(rail.length > 20, `${r.id}: a top rail (${rail.length} points)`);
    const posts = near(pts(['timberDark']), r, HILL.rampM + 1), feet = posts.filter((p) => Math.abs(p[1] - ground(p[0], p[2])) < 0.05);
    assert.ok(feet.length >= 8, `${r.id}: posts standing on the slope (${feet.length} feet)`);
  }
});

test('each windsock beside its deck\'s top, past half a hang glider\'s span; the waiting wing on the far side, a hang glider\'s span, over the ground', () => {
  const sail = pts(['wingNavy', 'wingCream']);
  ramps.forEach((r, k) => {
    const s = [Math.cos(r.facingDeg * DEG), Math.sin(r.facingDeg * DEG)], sock = socks[k], off = Math.hypot(sock.x - r.at[0], sock.z - r.at[1]);
    assert.ok(off >= POLARS.hang.spanM / 2 + 2 && off < 10, `${r.id}: the windsock ${off.toFixed(1)} m beside the deck's top`);
    const mine = near(sail, r, 30), abeam = (p) => (p[0] - r.at[0]) * s[0] + (p[2] - r.at[1]) * s[1], side = Math.sign(abeam([sock.x, 0, sock.z]));
    assert.ok(mine.length > 1000, `${r.id}: a waiting wing's sail (${mine.length} points)`);
    const least = Math.min(...mine.map((p) => abeam(p) * -side)), mid = [0, 2].map((k) => mine.reduce((a, p) => a + p[k], 0) / mine.length), xs = mine.map((p) => 2 * Math.hypot(p[0] - mid[0], p[2] - mid[1]));
    assert.ok(least >= POLARS.hang.spanM / 2 + 1, `${r.id}: the waiting wing ${least.toFixed(1)} m abeam, away from the windsock`);
    assert.ok(Math.abs(Math.max(...xs) - POLARS.hang.spanM) < 1.5, `${r.id}: about a hang glider's span (${Math.max(...xs).toFixed(1)} m)`);
    for (const p of mine) assert.ok(p[1] > ground(p[0], p[2]) - 0.02, `${r.id}: the sail over the ground`);
  });
});

test('three cars on their four wheels on each graded pull-out, the gravel darker under them; nothing on the line behind the ramp\'s top', () => {
  for (const P of launchPlan(ramps, heightAt)) {
    const r = P.ramp, { x, z, yaw, plane } = P.park, f = [Math.sin(yaw), -Math.cos(yaw)];
    const pad = (p) => Math.max(plane.y0 + plane.g * ((p[0] - x) * f[0] + (p[2] - z) * f[1]), ground(p[0], p[2]) + 0.05);
    const tyres = pts(['tyre']).filter((p) => Math.hypot(p[0] - x, p[2] - z) < 15), low = new Map();
    for (const p of tyres) { const k = `${Math.round(p[0] / 0.9)},${Math.round(p[2] / 0.9)}`; low.set(k, Math.min(low.get(k) ?? Infinity, p[1] - pad(p))); }
    const wheels = [...low.values()].filter((v) => v < 0.05);
    assert.ok(wheels.length >= 12 && wheels.every((v) => v > -0.06), `${r.id}: twelve wheels on the gravel (${wheels.length}; lowest ${Math.min(...wheels).toFixed(2)} m)`);
    assert.ok(Math.abs(plane.g) <= 0.1, `${r.id}: the pull-out's grade ${plane.g.toFixed(3)}`);
    const back = [r.at[0] - Math.sin(r.facingDeg * DEG) * HILL.backM, r.at[1] + Math.cos(r.facingDeg * DEG) * HILL.backM];
    const built = pts(['gravel', 'fill', 'paintA', 'paintB', 'paintC', 'tyre', 'wingNavy', 'wingCream', 'bag', 'pack']);
    const least = Math.min(...built.map((p) => segDist([p[0], p[2]], r.at, back)));
    assert.ok(least >= 5.5, `${r.id}: ${least.toFixed(1)} m off the line behind the ramp`);
  }
  const gravel = parts.find((p) => p.a === LAUNCH_LOOK.gravel.a);
  assert.ok(Math.min(...gravel.ao) < 0.5 && Math.max(...gravel.ao) === 1, 'the gravel darkened under the cars, open round them');
});

test('every face wound as its normals face (the landmarks\' shader turns a back face\'s normal round)', () => {
  for (const p of parts) {
    let bad = 0;
    for (let t = 0; t < p.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p.idx[t + k] * 3), e1 = [0, 1, 2].map((k) => p.pos[b + k] - p.pos[a + k]), e2 = [0, 1, 2].map((k) => p.pos[c + k] - p.pos[a + k]);
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (Math.hypot(...n) < 1e-9) continue;
      if (n[0] * (p.nrm[a] + p.nrm[b] + p.nrm[c]) + n[1] * (p.nrm[a + 1] + p.nrm[b + 1] + p.nrm[c + 1]) + n[2] * (p.nrm[a + 2] + p.nrm[b + 2] + p.nrm[c + 2]) < 0) bad++;
    }
    assert.ok(bad <= p.idx.length / 3 * 0.01, `${Object.keys(LAUNCH_LOOK).find((k) => LAUNCH_LOOK[k].a === p.a)}: ${bad} of ${p.idx.length / 3} faces wound against their normals`);
  }
});

test('a windsock turns downwind and fills with the wind: limp it hangs from its hoop, at 15 kn it stands out level', () => {
  const src = models.launch.sock, n = src.length / 10, rest = { pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), cloth: new Uint8Array(n) };
  const names = Object.keys(LAUNCH_SLOTS);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { rest.pos[3 * i + k] = src[i * 10 + k]; rest.nrm[3 * i + k] = src[i * 10 + 3 + k]; } rest.cloth[i] = names[src[i * 10 + 6]].startsWith('sock') ? 1 : 0; }
  const top = [100, 50, -20], out = new Float32Array(n * 6);
  const tail = (w) => {
    sockPose(rest, top, sockFlight(w), 0, out);
    let best = null, far = -1;
    for (let i = 0; i < n; i++) { const d = Math.hypot(out[3 * i] - top[0], out[3 * i + 1] - top[1], out[3 * i + 2] - top[2]); if (rest.cloth[i] && d > far) { far = d; best = [out[3 * i] - top[0], out[3 * i + 1] - top[1], out[3 * i + 2] - top[2]]; } }
    return best;
  };
  for (const dir of [0.4, 2.2, 4.0]) {
    const t = tail({ vx: 9 * Math.sin(dir), vz: 9 * Math.cos(dir) }), h = Math.hypot(t[0], t[2]);
    assert.ok((t[0] * Math.sin(dir) + t[2] * Math.cos(dir)) / h > 0.98 && h > SOCK.L, `downwind: the tail ${h.toFixed(2)} m out along ${dir}`);
    assert.ok(Math.abs(t[1]) < 0.35, `at 9 m/s level (the tail ${t[1].toFixed(2)} m)`);
  }
  const limp = tail({ vx: 0.3, vz: 0 }), half = tail({ vx: 3.5, vz: 0 });
  assert.ok(limp[1] < -1.3 && half[1] > limp[1] + 0.3 && half[1] < -0.2, `limp it hangs (${limp[1].toFixed(2)} m), half full between (${half[1].toFixed(2)} m)`);
});

test('the props go to the landmarks once: the static set, and the socks as a live set written from the wind each frame', () => {
  const sets = {};
  const landmarks = { addParts: (p, o) => { sets[o.key] = { parts: p, live: !!o.live, V: new Float32Array(p.reduce((s, q) => s + q.pos.length / 3, 0) * 16) };
    return o.live ? { write: (fn) => fn(sets[o.key].V, 16) } : {}; } };
  let wind = { vx: 8, vz: 0 };
  const L = createLaunchProps({ landmarks, height: heightAt, ramps, wind: { sample: () => wind } });
  assert.deepEqual(Object.keys(sets).sort(), ['launch', 'socks']);
  assert.ok(!sets.launch.live && sets.socks.live && sets.socks.parts.every((p) => p.who === 'launch'));
  L.update(0); const a = sets.socks.V.slice();
  wind = { vx: 0, vz: 8 }; for (let t = 0.1; t < 6; t += 0.1) L.update(t);
  const f = L.flight(0);
  assert.ok(Math.abs(f.fz - 1) < 0.01 && f.fill > 0.9, `the sock turned to the new wind (${f.fx.toFixed(2)}, ${f.fz.toFixed(2)}), full`);
  let moved = 0; for (let i = 0; i < a.length; i += 16) moved = Math.max(moved, Math.hypot(sets.socks.V[i] - a[i], sets.socks.V[i + 2] - a[i + 2]));
  assert.ok(moved > 2, `its cloth written again (${moved.toFixed(2)} m)`);
});

test('offscreen windsocks keep easing and match a continuously drawn set on the first frame back', () => {
  function make() {
    let writes = 0, data;
    const landmarks = { addParts(parts, o) {
      if (!o.live) return {};
      data = new Float32Array(parts.reduce((n, p) => n + p.pos.length / 3, 0) * 16);
      return { write(fn) { writes++; fn(data, 16); } };
    } };
    const wind = { sample: (x, z, t) => ({ vx: 3 * Math.cos(t), vz: 5 * Math.sin(t) }) };
    const props = createLaunchProps({ landmarks, height: heightAt, ramps, wind });
    return { props, data, writes: () => writes };
  }
  const a = make(), b = make();
  const away = new Float64Array(16);
  away[0] = away[5] = away[10] = away[15] = 1;
  away[12] = 1e6;
  for (let i = 0; i < 12; i++) { a.props.update(i / 4, away); b.props.update(i / 4); }
  assert.equal(a.writes(), 0);
  assert.equal(a.props.stats.samples, b.props.stats.samples);
  a.props.update(3); b.props.update(3);
  assert.equal(a.writes(), 1);
  assert.deepEqual(a.data, b.data);
});
