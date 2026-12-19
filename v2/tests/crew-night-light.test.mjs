// The crew aboard take their boat's own night light (render/kayaks.js COMMON aboard; render/boat.js navLightWgsl, ownNightLight): the
// figures' skin draws bind the hull's Shadow record at @group(2) @binding(5), so her nav lenses and her deck light reach them as they
// reach her. Every other figure on the skin pipeline (the kayakers, the paddleboarders, the glass boat's paddlers, the lure crew)
// binds the kayaks' all-zero record and takes none. No browser: a recording device stands in for the GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IREC, KIT } from '../render/kayaks.js';
import { parseKayakAsset, CLASSES } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createBoatCrewRender } from '../render/boatCrew.js';
import { navLightsInto, SHADOW_U_FLOATS } from '../render/boat.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

globalThis.GPUBufferUsage ??= { STORAGE: 0x80, COPY_DST: 0x8, UNIFORM: 0x40 };
const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const clips = createClips(asset);

const H = DEFAULT_DIMS.HULL, MAST = [0, H.mastStepY + DEFAULT_DIMS.RIG.mastTop + 0.05, H.mastStepZ];
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function rig() {
  const groups = [], records = [];
  const device = {
    createBuffer: (d) => ({ ...d }),
    createBindGroup: (d) => { groups.push(d); return d; },
    queue: { writeBuffer(buffer, offset, data) { if (buffer.label === 'crew-instances') records.push(data.slice()); } },
  };
  const afloat = { label: 'afloat' };
  const share = { skinBGL: { label: 'skin' }, afloat, parts: {}, writeInst() {}, colours: () => ({}) };
  const kayakRender = { json: asset.json, clips, share };
  const shadow = { view: {}, sampler: {}, buffer: {} };
  const R = createBoatCrewRender({ device, reg: {}, sky: {}, shadow, kayakRender });
  const frame = (lights) => ({ M: I4, heel: 0, pitch: 0, boom: 0.3, rudder: 0, heave: 0, u: 2, yawRate: 0, sheet: 0.6, jibSheet: 0.3, jibFill: 1, furl: 0, awa: 0.8, aws: 6, lights });
  const lightsOf = (g) => g.entries.find((e) => e.binding === 5)?.resource.buffer;
  return { R, groups, afloat, frame, lightsOf, records, opt: { dt: 1 / 60, eye: [0, 3, 20], focal: 1000 } };
}

test('the crew bind their hull\'s Shadow record: the same lenses and deck light as the hull', () => {
  const { R, groups, frame, lightsOf, opt } = rig();
  const hullRecord = { label: 'boat-shadow' };
  R.update(frame(hullRecord), opt);
  assert.equal(R.stats.figures, 2, 'both drawn at 20 m');
  assert.equal(lightsOf(groups.at(-1)), hullRecord);
  const n = groups.length;
  R.update(frame(hullRecord), opt);
  assert.equal(groups.length, n, 'the same record: no new bind group a frame');
});

test('without the hull\'s record the crew take none (the all-zero record, as a kayaker); a new record rebinds', () => {
  const { R, groups, afloat, frame, lightsOf, opt } = rig();
  R.update(frame(null), opt);
  assert.equal(lightsOf(groups.at(-1)), afloat);
  const other = { label: 'boat-shadow-2' };
  R.update(frame(other), opt);
  assert.equal(lightsOf(groups.at(-1)), other);
});

test('the hull\'s record carries the deck light\'s share for a figure aboard; its lenses stay dark by day', () => {
  const u = new Float32Array(SHADOW_U_FLOATS);
  navLightsInto(u, I4, 20, false, H, MAST);
  assert.equal(u[35], 1, 'nav[3].w: the crew take her own deck light in full (its own sun fade keeps it 0 by day)');
  assert.deepEqual([u[23], u[27], u[31]], [0, 0, 0], 'the sun 20 degrees up: no lens lit, so the crew\'s day light is unchanged');
  navLightsInto(u, I4, -10, false, H, MAST);
  assert.deepEqual([u[23], u[27], u[31]], [1, 1, 0], 'at night under sail: the bow and stern lenses, on the crew as on the hull');
});

test('each sailing kit carries its own eye centre above the paddle alpha range', () => {
  const { R, records, frame, opt } = rig();
  R.update(frame(null), opt);
  const [data] = records;
  for (const [i, name] of ['male', 'female'].entries()) {
    const part = asset.json.parts.find(p => p.name === name);
    const eyes = [];
    for (let j = 0; j < part.vertexCount; j++) {
      const v = asset.vertices.vertex(part.firstVertex + j);
      if (v.cls === CLASSES.paddler_eyes) eyes.push(v.p[1]);
    }
    const base = i * IREC * 4;
    assert.equal(data[base + 19], KIT.sailing);
    assert.ok(data[base + 51] > 1.5);
    assert.ok(Math.abs(data[base + 51] - (Math.min(...eyes) + Math.max(...eyes)) / 2) < 0.001);
  }
});
