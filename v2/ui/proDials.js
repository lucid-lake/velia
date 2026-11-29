// PRO's bezel on the Chart (2026-11-28; the Coach's own is src/ui/captainView.js): the same watch bezel (src/ui/proBezel.js) round the
// north-up Chart as a compass ring: bold cardinals (N amber, an amber marker over it), numerals between; COG a cream chevron on its
// inner edge, the set mark's bearing an amber one. The depth stays on the face's foot row (a safety read; the ring's foot holds S).
//   const cb = mountChartBezel({ pane, state, mark, shown })   pane: the chart's .small; state(): the boat; mark(): { x, z } | null;
//   shown(): PRO's layer on.  cb.update() each frame (cheap: the bezel writes only what changed); cb.bezel; cb.dispose()
import { createProBezel } from '../../src/ui/proBezel.js';

const DEG = 180 / Math.PI;

// the bugs (pure: the tests read it): COG cream, the mark's true bearing amber
export function chartBugs(s, mark) {
  if (!s) return [];
  const out = [{ deg: (((s.cog ?? s.heading ?? 0) * DEG) % 360 + 360) % 360, tone: 'cream' }];
  if (mark) out.push({ deg: ((Math.atan2(mark.x - s.x, -(mark.z - s.z)) * DEG) % 360 + 360) % 360, tone: 'amber' });
  return out;
}

export function mountChartBezel({ pane, state = () => null, mark = () => null, shown = () => false, doc = globalThis.document } = {}) {
  if (!pane) return null;
  const bezel = createProBezel({ host: pane, kind: 'compass', doc });
  return {
    bezel,
    update() {
      const on = !!shown();
      if (pane.classList.contains('pro') !== on) pane.classList.toggle('pro', on);
      if (on) bezel.layout(pane.offsetWidth);
      const s = state();
      bezel.set({ on, bugs: chartBugs(s, mark()) });
    },
    dispose() { bezel.dispose(); pane.classList.remove('pro'); },
  };
}
