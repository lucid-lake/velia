import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as flush } from 'node:timers/promises';
import { createSkyActivity, skyLocations, tenderOf } from '../living/skyActivity.js';
import { createTraffic, SURFACE, SKY_FLOATS, SKY_LAYOUT, SKY_START, STRIDE } from '../render/skyTraffic.js';

const eye = [0, 0, 0];
const pose = { x: 0, y: 10, z: -30, heading: 0 };
const inst = () => new Float32Array(SKY_FLOATS);
const bytes = readFileSync(new URL('../assets/sky/tender-far.glb', import.meta.url));
const scene = () => ({ balloon: { on: true, boat: pose, basket: { ...pose, x: 8000 } } });
const success = { ok: true, arrayBuffer: async () => bytes };

function gpu(t) {
  const saved = globalThis.GPUBufferUsage;
  globalThis.GPUBufferUsage = { VERTEX: 1, COPY_DST: 2 };
  t.after(() => {
    if (saved) globalThis.GPUBufferUsage = saved;
    else delete globalThis.GPUBufferUsage;
  });
  const live = new Set();
  return {
    live, queue: { writeBuffer() {} },
    createBuffer() {
      const buffer = { destroy() { assert.ok(live.delete(buffer), 'buffer released only once'); } };
      live.add(buffer);
      return buffer;
    },
  };
}

test('a dock waits for departure and a clock cut retires the boat for every consumer', () => {
  const traffic = createSkyActivity(false);
  const plugins = new Map([['heli', { traffic }]]);
  const c = {
    plugins, B: { state: { x: 12897, z: -553 }, t: 1 }, clock: { hour: 6.2 }, P: {},
    terrain: { field: { height: () => -40 } }, water: { heightAt: () => 0 },
    windField: { sample: () => ({ vx: 1, vz: 0 }) },
  };
  traffic.step(c, .1);
  assert.equal(tenderOf(plugins), null);
  c.B.state.z -= 60;
  traffic.step(c, .1);
  const first = tenderOf(plugins);
  assert.equal(first.phase, 'inflate');
  c.clock.hour = 21;
  traffic.step(c, .1);
  assert.equal(tenderOf(plugins), null);
  c.clock.hour = 6.2;
  traffic.step(c, .1);
  assert.notEqual(tenderOf(plugins), first);
  assert.equal(tenderOf(plugins).phase, 'inflate');
  traffic.setEnabled(false);
  traffic.step(c, .1);
  assert.equal(tenderOf(plugins), null);
});

test('a late model from a retired scene cannot replace the new model or leak its buffer', async t => {
  const device = gpu(t), pending = [];
  const render = createTraffic(device, (url, { signal }) =>
    new Promise(resolve => pending.push({ resolve, signal })), true);
  const next = scene();
  render.update(eye, inst(), scene());
  render.update(eye, inst(), next);
  assert.equal(pending.length, 2);
  assert.ok(pending[0].signal.aborted);
  pending[1].resolve(success);
  pending[0].resolve(success);
  await flush();
  render.update(eye, inst(), next);
  assert.equal(device.live.size, 1);
  assert.equal(render.stats.calls, 1);
  render.update(null, inst(), null);
  assert.equal(device.live.size, 0);
  assert.equal(render.stats.bytes, 0);
  assert.deepEqual(render.stats.errors, []);
});

test('failed requests back off, recover and stop after three attempts', async t => {
  let time = 0, calls = 0;
  const device = gpu(t), s = scene();
  const render = createTraffic(device, async () => ++calls === 2 ? success : { status: 503 }, true, () => time);
  async function frame(at) {
    time = at;
    render.update(eye, inst(), s);
    await flush();
  }
  await frame(0);
  await frame(999);
  assert.equal(calls, 1);
  await frame(1000);
  await frame(1001);
  assert.equal(render.stats.calls, 1);
  s.balloon = scene().balloon;
  for (const at of [1100, 2100, 4100, 8100, 16000]) await frame(at);
  assert.equal(calls, 5);
  assert.equal(device.live.size, 0);
  assert.equal(render.stats.errors.length, 4);
});

test('the maximum scene fits the shared buffer and never writes a tour record', async t => {
  const device = gpu(t), s = scene(), data = inst();
  s.balloon.basket = pose;
  const peers = [0, 1, 2].map(index => ({ index, on: true, pose }));
  s.flight = { id: 'hang', peers, mesh: { data: new Float32Array(30), runs: { mid: { first: 0, count: 3 } } } };
  const render = createTraffic(device, async () => success, false);
  data.fill(17, 0, SKY_START);
  for (let i = 0; i < 3; i++) { render.update(eye, data, s); await flush(); }
  assert.equal(render.stats.dropped, 1);
  assert.equal(render.stats.calls, SKY_LAYOUT.wings + SKY_LAYOUT.sortie);
  assert.equal(SKY_START + render.stats.calls * STRIDE, data.length);
  assert.ok(data.subarray(0, SKY_START).every(x => x === 17));
  const surfaces = Array.from({ length: render.stats.calls }, (_, i) => data[SKY_START + i * STRIDE + 14]);
  assert.deepEqual(surfaces, [0, 0, SURFACE.tender, SURFACE.handlers, SURFACE.balloon, SURFACE.riders]);
  const draws = [];
  render.draw({ setVertexBuffer() {}, draw(n, k, first, id) { draws.push(id); } }, { calls: 0, triangles: 0 });
  assert.deepEqual(draws, [4, 5, 6, 7, 8, 9]);
  const reflected = [];
  render.drawMirror({ setVertexBuffer() {}, draw(n, k, first, id) { reflected.push(id); } }, { calls: 0, triangles: 0 });
  assert.deepEqual(reflected, [6, 8]);
  s.flight = null;
  render.update(eye, data, s);
  assert.equal(device.live.size, SKY_LAYOUT.sortie);
  render.update(null, data, null);
  assert.equal(device.live.size, 0);
});

test('locations follow live actors, ignore film passes and cannot move a real aircraft', () => {
  const s = scene();
  const h = { id: 'A', flight: 'eb', pose: { ...pose, on: true } };
  s.flight = { peers: [{ index: 0, on: true, pose, state: 'circle' }, { index: 1, on: false }] };
  const rows = skyLocations(s, [h, { ...h, flight: 'enc' }]);
  assert.deepEqual(rows.map(r => r.kind), ['tender', 'balloon', 'glider', 'helicopter']);
  rows.at(-1).x += 500;
  assert.equal(h.pose.x, 0);
  s.balloon.folded = true;
  s.flight = null;
  h.pose.on = false;
  assert.deepEqual(skyLocations(s, [h]).map(r => r.kind), ['tender']);
});

test('Tessie can find a launch away from the sailboat, switching heroes cannot move it', () => {
  const traffic = createSkyActivity(false);
  const c = {
    player: { played: true, pose: () => ({ x: 11737, z: -737 }) },
    plugins: new Map(), B: { state: { x: 210, z: 50 }, t: 1 }, clock: { hour: 6.3 }, P: {},
    terrain: { field: { height: () => -40 } }, water: { heightAt: () => 0 },
    windField: { sample: () => ({ vx: 1, vz: 0 }) },
  };
  traffic.step(c, .1);
  const departure = traffic.balloon;
  assert.equal(departure.phase, 'inflate');
  c.player.played = false;
  traffic.step(c, .1);
  assert.equal(traffic.balloon, departure);
  assert.equal(departure.boat.x, 11942);
});

test('a close pass draws the detailed model and blended rigging from one flight-owned buffer', async t => {
  const { buildHangMesh } = await import('../render/gliderMesh.js');
  const { buildParaMesh } = await import('../render/paraMesh.js');
  const { buildSailMesh } = await import('../render/sailplaneMesh.js');
  const device = gpu(t);
  let packed;
  device.queue.writeBuffer = (_, offset, data) => { packed = data; };
  for (const [id, build] of Object.entries({ hang: buildHangMesh, para: buildParaMesh, sailplane: buildSailMesh })) {
    const mesh = build(readFileSync(new URL('../assets/gliders/' + id + '.glb', import.meta.url)));
    const { mid, near, proxy, glass, glassMid } = mesh.runs;
    const low = mid.count + (glassMid?.count ?? 0);
    const high = near.count + proxy.count + (glass?.count ?? 0);
    const lines = (mesh.lines?.length ?? 0) / 2 + (mesh.wires?.length ?? 0) / 8 * 6;
    const peers = [{ index: 0, on: true, pose }];
    const activity = { flight: { mesh, id, peers } };
    for (const lite of [false, true]) {
      const render = createTraffic(device, null, lite);
      for (const [d, close] of [[102,false],[42,true],[87,true],[101,false]]) {
        render.update([0,10,d-30], inst(), activity);
        assert.equal(render.stats.calls, 1);
        assert.equal(device.live.size, 1);
        assert.equal(render.stats.bytes, (low + (lite ? 0 : high + lines)) * 28);
        const draws = [];
        render.draw({ setVertexBuffer() {}, draw(n, k, first) { draws.push([n, first]); } }, { calls: 0, triangles: 0 });
        assert.deepEqual(draws, [close && !lite ? [high, low] : [low, 0]], id);
        draws.length = 0;
        render.drawLines({ setVertexBuffer() {}, draw(n, k, first) { draws.push([n, first]); } }, { calls: 0, triangles: 0 });
        assert.deepEqual(draws, close && !lite && lines ? [[lines, low + high]] : [], id);
      }
      assert.ok(packed.every(Number.isFinite));
      for (let i = 6; i < packed.length; i += 7) {
        if (i < (low + high) * 7) assert.ok(packed[i] >= 256);
        else assert.ok(packed[i] >= 128 && packed[i] < 160);
      }
      render.update(eye, inst(), null);
      assert.equal(device.live.size, 0);
    }
  }
});
