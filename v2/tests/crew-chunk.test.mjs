// The phone downloads none of the crew's code (living/lakePlugins.js CREW_ROW; src/core/features.js crew: a phone has none). The
// crew (living/crew.js, render/boatCrew.js, render/boat/crew.js, crewFeet, crewMind, crewClip) is its own chunk, fetched early in boot
// only where feature('crew') is on, as the fireworks' is. These walk the static imports from the engine's entry (v2/main.js: the main
// chunk every device loads) and from the chunks a phone loads in play, as the bundler follows them, and fail on any crew module
// reached that way, naming the path; then the row itself: no fetch where the crew is off, and where it is on the crew is made in
// create('living') once its chunk is in (boot awaits it there, so she is aboard from the first frame).
import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { staticReach } from './helpers/static-reach.mjs';
import { CREW_ROW } from '../living/lakePlugins.js';
import { createPluginList, fetchChunks } from '../engine/plugins.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CREW = ['v2/living/crew.js', 'v2/render/boatCrew.js', 'v2/render/boat/crew.js', 'v2/render/boat/crewFeet.js', 'v2/render/boat/crewMind.js', 'v2/render/boat/crewClip.js'].map((f) => resolve(ROOT, f));
// the main chunk, then the chunks a phone fetches in play (Sail's UI, the logbook, the first sail, the captain, Cruise, the Regatta)
const PHONE_ENTRIES = ['v2/main.js', 'v2/ui/m4.js', 'v2/ui/sail.js', 'v2/ui/logbook.js', 'v2/ui/firstSail.js', 'v2/ui/captain.js', 'v2/cruise/index.js', 'v2/regatta/index.js'];
const pathTo = (via, f) => { const out = []; for (let x = f; x; x = via.get(x)) out.unshift(relative(ROOT, x)); return out.join(' -> '); };

for (const entry of PHONE_ENTRIES) {
  test(`${entry} reaches no crew module through static imports`, () => {
    const via = staticReach(resolve(ROOT, entry));
    assert.ok(via.size > 1 || entry !== 'v2/main.js', `the walk found the chunk (${via.size} modules)`);
    const hits = CREW.filter((f) => via.has(f)).map((f) => pathTo(via, f));
    assert.deepEqual(hits, [], `crew code in a chunk every phone loads:\n${hits.join('\n')}`);
  });
}

test('the walk can fail: from the crew\'s own chunk it reaches every crew module', () => {
  const via = staticReach(resolve(ROOT, 'v2/living/crew.js'));
  assert.deepEqual(CREW.filter((f) => !via.has(f)).map((f) => relative(ROOT, f)), []);
});

const feature = (tier) => (id) => (id === 'crew' ? { on: tier !== 'off', tier } : { on: false, tier: 'off' });
const ORDER = { 'create.living': ['crew'], 'fill.living': ['crew'], 'sim.living': ['crew'], 'scene.solid': ['crew'], 'prime.boat': ['crew'], 'stats.living': ['crew'] };

test('a phone (crew off) fetches no crew chunk and makes no crew', () => {
  const chunks = fetchChunks([CREW_ROW], feature('off'));
  assert.equal(chunks.crew, null);
  const ctx = { boatOn: true, chunks, feature: feature('off'), inGroup: (g, f) => f(), errors: [] };
  const list = createPluginList([CREW_ROW], ORDER, ctx);
  assert.equal(list.create('living'), undefined, 'no load awaited where the crew is off');
  assert.equal(list.has('crew'), false);
});

test('a desktop (crew on) fetches the crew chunk at once and makes her in create(\'living\') once it is in', async () => {
  const chunks = fetchChunks([CREW_ROW], feature('full'));
  assert.ok(chunks.crew && typeof chunks.crew.then === 'function', 'the chunk\'s import started');
  const mod = await chunks.crew;
  assert.equal(typeof mod.createCrewPlugin, 'function', 'the chunk is living/crew.js');
  // the made plug-in, through a stand-in for createCrewPlugin (the real one needs the kayaks' GPU renderer)
  let args = null;
  const ctx = { boatOn: true, chunks: { crew: Promise.resolve({ createCrewPlugin: (o) => { args = o; return { stand: true }; } }) }, feature: feature('full'), inGroup: (g, f) => f(),
    errors: [], P: { headless: true }, flags: { crewclip: true }, plugins: null, device: {}, reg: {}, sky: {}, shadow: {} };
  ctx.plugins = { get: () => null };
  const list = createPluginList([CREW_ROW], ORDER, ctx);
  const made = list.create('living');
  assert.ok(made && typeof made.then === 'function', 'boot awaits the crew\'s chunk at create(\'living\')');
  await made;
  assert.equal(list.has('crew'), true);
  assert.equal(args.tier, 'full');
  assert.equal(args.clip, true);
  assert.equal(args.leastTurn, true, 'the least turn by default (?crewturn=0 the old crossings, the clips with them)');
});

test('a failed crew chunk leaves no crew and an error, not a broken boot', async () => {
  const errors = [];
  const ctx = { boatOn: true, chunks: { crew: Promise.reject(new Error('offline')) }, feature: feature('full'), inGroup: (g, f) => f(), errors };
  const list = createPluginList([CREW_ROW], ORDER, ctx);
  await list.create('living');
  assert.equal(list.has('crew'), false);
  assert.match(errors.join(' '), /crew chunk: offline/);
});
