// terrain/region.js farMoveOf: in play, a move to a start on another detail level reloads into it (sailing there in the same mode);
// a start on the page's own level, a refusal (a race, a knockdown) or a move under way leaves the service's own in-place move
import test from 'node:test';
import assert from 'node:assert/strict';
import { farMoveOf, levelKeyOfBirth } from '../terrain/region.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const service = (current) => { const picks = []; return { picks, current, moving: false, list: () => listBirthplaces(CURRENT_WATERS), pick: (id) => picks.push(id) }; };
const make = (o = {}) => { const reloads = [], bp = o.bp ?? service('zephyr-cove');
  const f = farMoveOf({ waters: CURRENT_WATERS, levelKey: o.levelKey ?? 'zephyr-cove', birthplaces: bp, cruiseId: 'cruise', mode: () => o.mode ?? 'sail', blocked: () => !!o.blocked, enter: () => o.enter ?? true, reload: (id, go) => reloads.push({ id, go }) });
  return { f, bp, reloads }; };

test('Zephyr Cove → Sand Harbor (another level): the pick saved, the page reloads into it in Sail', () => {
  assert.notEqual(levelKeyOfBirth(CURRENT_WATERS, 'sand-harbor'), levelKeyOfBirth(CURRENT_WATERS, 'zephyr-cove'));
  const { f, bp, reloads } = make();
  assert.deepEqual(f('sand-harbor'), { ok: true, id: 'sand-harbor', reload: true });
  assert.deepEqual(bp.picks, ['sand-harbor']); assert.deepEqual(reloads, [{ id: 'sand-harbor', go: 'sail' }]);
});
test('every pair of starts on different levels reloads; on the same level, none does', () => {
  const ids = listBirthplaces(CURRENT_WATERS).map((r) => r.id);
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    const la = levelKeyOfBirth(CURRENT_WATERS, a), { f, reloads } = make({ levelKey: la, bp: service(a) });
    const r = f(b);
    assert.equal(!!r, la !== levelKeyOfBirth(CURRENT_WATERS, b), `${a} → ${b}`);
    assert.equal(reloads.length, r ? 1 : 0);
  }
});
test('Cruise: its entry saved for the new load (no go); when it cannot be saved, no reload', () => {
  const a = make({ mode: 'cruise' }); a.f('sand-harbor'); assert.deepEqual(a.reloads, [{ id: 'sand-harbor', go: null }]);
  const b = make({ mode: 'cruise', enter: false }); assert.equal(b.f('sand-harbor'), null); assert.equal(b.reloads.length, 0); assert.equal(b.bp.picks.length, 0);
});
test('a refusal, a move under way, the current start or an unknown id: no reload (the service answers)', () => {
  assert.equal(make({ blocked: true }).f('sand-harbor'), null);
  const bp = service('zephyr-cove'); bp.moving = true; assert.equal(make({ bp }).f('sand-harbor'), null);
  assert.equal(make().f('zephyr-cove'), null);
  assert.equal(make().f('nowhere'), null);
});
