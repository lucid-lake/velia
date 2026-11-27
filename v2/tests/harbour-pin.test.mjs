// The harbour's pin (docking phase 1: v2/ui/chart/harbourGlyph.js, drawn by v2/ui/chart/liveChart.js and v2/ui/birthplaceCard.js): the
// birthplace that starts tied up in a slip carries its own symbol, a mooring cleat in a ring in the chart's own stroke.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listBirthplaces } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

test('the chart: the harbour\'s pin carries its own symbol (row.harbour) and only it; the glyph is one path in the chart\'s hand', async () => {
  const { buildPois } = await import('../ui/chart/chartModel.js');
  const { HARBOUR_GLYPH, harbourRingR, harbourGlyphSvg } = await import('../ui/chart/harbourGlyph.js');
  for (const mode of ['entrance', 'play']) {
    const rows = buildPois({ birthplaces: listBirthplaces(CURRENT_WATERS), current: 'harbour' }, { mode }).filter((r) => r.kind === 'birthplace');
    assert.deepEqual(rows.filter((r) => r.harbour).map((r) => r.ref), ['harbour'], `${mode}: one harbour pin`);
    const h = rows.find((r) => r.ref === 'harbour');
    assert.equal(h.lit, true); assert.equal(h.action, 'sail', 'a pin like the others: Sail from here');
  }
  assert.equal(HARBOUR_GLYPH.stroke, 1.3, 'the anchorage\'s and the birthplace pin\'s stroke');
  assert.ok(harbourRingR(16) >= 8 && harbourRingR(16) <= 11, 'about the birthplace pin\'s reach (8 px), a phone\'s too');
  assert.match(harbourGlyphSvg(), /<path d="M[^"]+" fill="none" stroke="currentColor"/);
});
