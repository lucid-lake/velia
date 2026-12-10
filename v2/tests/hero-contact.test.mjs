// Halcyon's contact with the lake (src/core/features.js heroContact; v2/render/heroContact.js, v2/render/boatContact.js,
// v2/living/plugins/heroContact.js): on every device, off by ?contact=0; one quad drawn after the water from her record (her waterline's
// centre on the drawn water, shifted to lee by her heel, her plan, a speed capped so the contact's own bow arms never double the wake
// map's bow roll, no rest ring on a glassy lake, rising with the wind); the other craft's records keep their full ring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POLICIES } from '../../src/core/features.js';
import { createHeroContact, heroContactInto, HERO_CONTACT } from '../render/heroContact.js';
import { createBoatContact } from '../render/boatContact.js';
import { HERO_CONTACT_ROW } from '../living/plugins/heroContact.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };

// a GPU stand-in that keeps the pipelines declared and each buffer's last write
function gpu() {
  const obj = (label) => ({ label, createView: () => ({}) });
  const writes = new Map(), added = [];
  const device = new Proxy({
    createBuffer: (d) => obj(d?.label),
    queue: { writeBuffer: (b, off, data, o0 = 0, n = data.length) => { if (b?.label) writes.set(b.label, Float32Array.from(data.subarray(o0, o0 + n))); } },
  }, { get: (t, k) => (k in t ? t[k] : () => obj()) });
  const reg = { shader: (l, code) => ({ l, code }), add: (name) => { added.push(name); }, get: (name) => ({ name }) };
  return { device, reg, writes, added };
}
const base = (g) => ({ device: g.device, reg: g.reg, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' } });
function pass() { const rec = []; return { rec, p: new Proxy({}, { get: (t, k) => (...a) => { rec.push([k, a]); } }) }; }
const near = (a, b, e = 1e-5) => Math.abs(a - b) < e;

test('the policy: on for every form and level, a capture too; ?contact=0 off', () => {
  const tier = (p, headless = false, flags = {}) => POLICIES.heroContact.tier(p, { headless, flags });
  for (const p of [{ form: 'desktop', gpu: 0 }, { form: 'desktop', gpu: 3 }, { form: 'tablet', gpu: 2 }, { form: 'phone', gpu: 2 }, { form: 'phone', gpu: 0, forced: true }]) {
    assert.equal(tier(p), 'on', JSON.stringify(p)); assert.equal(tier(p, true), 'on', `${JSON.stringify(p)} capture`);
  }
  assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { contact: '0' }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 2 }, true, { contact: '0' }), 'off');
  const ctx = (on) => ({ boatOn: true, feature: (n) => ({ on: n === 'heroContact' && on }) });
  assert.ok(HERO_CONTACT_ROW.on(ctx(true)) && !HERO_CONTACT_ROW.on(ctx(false)), 'the plug-in follows the row');
});

test('her record: her waterline\'s centre, her plan, the speed capped, the ring by the wind, shifted to lee by her heel', () => {
  const halfL = DEFAULT_DIMS.HULL.lwl / 2;
  const r = heroContactInto({}, { x: 10, z: -4, heading: 1.2, u: 6.5, v: 0.3, trueWind: { speed: 0.2 } }, 0.17, halfL);
  assert.equal(r.x, 10); assert.equal(r.z, -4); assert.equal(r.heading, 1.2); assert.equal(r.y, 0.17);
  assert.ok(near(r.halfL, 3.63, 0.01), `half her waterline ${r.halfL}`);
  assert.equal(r.halfB, HERO_CONTACT.halfB);
  assert.equal(r.v, HERO_CONTACT.vMax, 'under way: capped (her bow roll and foam strip are the wake map\'s)');
  assert.ok(HERO_CONTACT.vMax <= 1, 'the cap keeps the contact\'s bow arms near zero');
  assert.equal(r.ring, 0, 'a glassy lake: no ring at rest (her live waterline instead)');
  assert.equal(heroContactInto({}, { x: 0, z: 0, trueWind: { speed: 6 } }, 0, 3.63).ring, 1, 'a breeze: the full ring');
  assert.equal(heroContactInto({}, { x: 0, z: 0, u: 2.5, trueWind: { speed: 6 } }, 0, 3.63).ring, 0, 'under way: no rest ring (the wake map\'s white)');
  const mid = heroContactInto({}, { x: 0, z: 0, trueWind: { speed: 3 } }, 0, 3.63).ring;
  assert.ok(mid > 0.2 && mid < 1, `3 m/s between: ${mid}`);
  assert.equal(heroContactInto({}, { x: 0, z: 0, u: 0.4 }, 0, 3.63).v, 0.4, 'slow: her own speed');
  // heading 0 (bow to -z): starboard is +x; heeled 7° to starboard her plan moves to lee, as her flare widens that waterline
  const h = heroContactInto({}, { x: 10, z: -4, heading: 0, heel: 7 * Math.PI / 180 }, 0, 3.63);
  assert.ok(h.x - 10 > 0.04 && h.x - 10 < 0.07 && near(h.z, -4), `heeled: ${h.x - 10} m to lee`);
  assert.ok(heroContactInto({}, { x: 10, z: -4, heading: 0, heel: -7 * Math.PI / 180 }, 0, 3.63).x < 9.96, 'the other tack: to port');
  const e = heroContactInto({}, { x: 0, z: 0, heading: Math.PI / 2, heel: 0.2 }, 0, 3.63);   // bow to +x: starboard +z
  assert.ok(e.z > 0.05 && near(e.x, 0), 'her lee follows her heading');
});

test('one quad after the water from her record on the drawn water\'s mean; nothing drawn without a pose', () => {
  const g = gpu(), H = createHeroContact({ ...base(g), heightAt: (x) => 0.1 + 0.001 * x });
  assert.ok(g.added.includes('boat-contact'), 'one pipeline declared at make');
  H.fill({ x: 5, z: 7, heading: 0, heel: 0, u: 3, v: 0, trueWind: { speed: 0.3 } });
  const rec = g.writes.get('boat-contact');
  assert.ok(rec && rec.length === 16, 'her record written in the frame (her plan, then her ring events)');
  assert.ok(near(rec[0], 5) && near(rec[2], 7) && near(rec[1], 0.105, 1e-4), `x, y (the patch's mean), z ${[...rec.slice(0, 3)]}`);
  assert.ok(near(rec[4], DEFAULT_DIMS.HULL.lwl / 2 - HERO_CONTACT.endM) && near(rec[5], HERO_CONTACT.halfB), `plan ${[...rec.slice(4, 6)]}`);
  assert.ok(rec[6] === HERO_CONTACT.vMax && rec[7] === 0, `speed, ring ${[...rec.slice(6, 8)]}`);
  assert.ok(rec.slice(8).every((x) => x === 0), 'no ring events on her first frame');
  assert.equal(H.frame.on, 1, 'her plan goes to the frame'); assert.ok(near(H.frame.x, 5) && near(H.frame.z, 7), 'at her plan\'s centre');
  const { p, rec: calls } = pass(), c = { calls: 0, triangles: 0 };
  H.draw(p, c);
  assert.deepEqual(calls.filter(([k]) => k === 'draw').map(([, a]) => a), [[6, 1, 0, 0]], 'one quad');
  assert.equal(c.triangles, 2); assert.equal(H.stats.shown, 1);
  H.fill(null);
  assert.equal(H.frame.on, 0, 'no boat: no rim, no band'); assert.deepEqual(H.f4.slice(3), [0], 'the frame\'s four floats: off');
  const q = pass(); H.draw(q.p, { calls: 0, triangles: 0 });
  assert.equal(q.rec.length, 0, 'no boat: nothing drawn');
});

test('the plug-in draws her after the water, never with the eye under it or before the boat effects\' pipelines are built', () => {
  const draws = [], h = { draw: () => draws.push(1), fill: () => {} };
  const c = (o = {}) => ({ L: { boat: true, water: true }, PG: { boatfx: true }, ...o });
  const run = (ctx, s) => HERO_CONTACT_ROW.at['scene.water'](h, ctx, {}, {}, s);
  run(c(), { uw: false }); assert.equal(draws.length, 1);
  run(c(), { uw: true }); run(c({ PG: { boatfx: false } }), { uw: false }); run(c({ L: { boat: true, water: false } }), { uw: false });
  assert.equal(draws.length, 1, 'under the water, before the pipeline, without the water: none');
});

test('the ring\'s gain rides the record\'s spare float: the other craft keep the full ring', () => {
  const g = gpu(), C = createBoatContact({ ...base(g), name: 'craft', max: 2 });
  C.set(0, { x: 0, y: 0, z: 0, heading: 0, halfL: 3, halfB: 1, v: 2 });
  C.set(1, { x: 9, y: 0, z: 0, heading: 0, halfL: 3, halfB: 1, v: 0, ring: 0.4 });
  C.commit(2);
  const d = g.writes.get('craft-contact');
  assert.equal(d[7], 1, 'a power craft: unchanged'); assert.ok(near(d[15], 0.4));
});
