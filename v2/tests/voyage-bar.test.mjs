// The voyage bar (owner, 2026-11-17: "consider using it in the loading bar as well, i.e. boat + Tessie"): the shell's loading line
// carries the engraved sloop, Tessie's humps and the hang glider behind her inline (src/ui/voyageBar.js, the one source), painted
// before any script, no new request, small in bytes; the helper sets the progress and the aria value; reduced motion stills the
// bobs and the surfacing; the travel keeps the glider's wingtip on the line at 0 (v2/tests/pages/voyageGlider.page.mjs checks it on screen).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOYAGE_CSS, VOYAGE_SVG, voyageBarHtml, setVoyage } from '../../src/ui/voyageBar.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the shell: the boat and Tessie inline in the loading line, before any script, with no request', () => {
  const bar = page.indexOf('class="lk-prog"'), svg = page.indexOf(VOYAGE_SVG), firstScript = page.search(/<script[^>]*\ssrc=/);   // the head's tiny inline stub aside: before any fetched script
  assert.ok(bar > 0 && svg > bar, 'the voyage SVG sits in the progress bar');
  assert.ok(firstScript < 0 || svg < firstScript, 'before the first script');
  assert.ok(page.includes(VOYAGE_CSS), 'its CSS inline in the shell');
  assert.ok(!/(href|src)=/.test(VOYAGE_SVG) && !/url\((?!#)/.test(VOYAGE_CSS + VOYAGE_SVG), 'no request: no href, src or url() but its own clip');
  assert.match(VOYAGE_SVG, /class="lk-tw"/); assert.match(VOYAGE_SVG, /#c9a45a|class="gd"/); assert.match(VOYAGE_CSS, /#c9a45a/);
  const bytes = Buffer.byteLength(VOYAGE_SVG) + Buffer.byteLength(VOYAGE_CSS);
  assert.ok(bytes < 4800, `${bytes} bytes (SVG ${Buffer.byteLength(VOYAGE_SVG)}, CSS ${Buffer.byteLength(VOYAGE_CSS)})`);
});

test('reduced motion: no bob, no surfacing, only the position', () => {
  assert.match(VOYAGE_CSS, /@media \(prefers-reduced-motion:reduce\)\{[^}]*\.lk-tw[^}]*animation:none/);
  assert.match(VOYAGE_CSS, /@media \(prefers-reduced-motion:reduce\)\{[^}]*\.lk-gl[^}]*animation:none/);
  assert.match(VOYAGE_CSS, /\.lk-psloop\{[^}]*left:calc\(var\(--gw\) \* 4\.8 \+ var\(--p\) \* \(100% - var\(--gw\) \* 6\.7\)\)/);
});

// the glyph frame's x extent (sloop units: the sloop 0..140, sailing toward +x) of one group: its translate plus its paths' and
// circles' absolute coordinates (the glider draws with absolute commands only), widened by half the outline's 6-unit stroke
function extent(svg, cls) {
  const m = new RegExp(`<g class="${cls}" transform="translate\\((-?[\\d.]+) (-?[\\d.]+)\\)">(.*?)</g>`).exec(svg);
  if (!m) return null;
  const xs = [];
  for (const [, d] of m[3].matchAll(/ d="([^"]+)"/g)) {
    assert.doesNotMatch(d, /[a-z]/, 'absolute commands only');
    const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
    for (let i = 0; i < n.length; i += 2) xs.push(n[i]);
  }
  for (const [, cx, r] of m[3].matchAll(/cx="(-?[\d.]+)" cy="-?[\d.]+" r="([\d.]+)"/g)) xs.push(+cx - +r, +cx + +r);
  return [Math.min(...xs) + +m[1] - 3, Math.max(...xs) + +m[1] + 3];
}

test('the glider: last in line behind Tessie, and the travel keeps its wingtip on the line at 0', () => {
  const g = extent(VOYAGE_SVG, 'lk-gl');
  assert.ok(g, 'a glider group in the procession');
  assert.ok(VOYAGE_SVG.indexOf('class="lk-gl"') > VOYAGE_SVG.indexOf('class="lk-tw"'), 'drawn after Tessie');
  const tessieTail = -26 - 12 * 28;   // her silhouette (x 1..28) mirrored at scale -12 from x -26
  assert.ok(VOYAGE_SVG.includes('translate(-26 -55) scale(-12 12)'), 'Tessie where the tail sum reads her');
  assert.ok(g[1] < tessieTail, `the glider's nose (${g[1]}) behind Tessie's tail (${tessieTail})`);
  const left = +/left:calc\(var\(--gw\) \* ([\d.]+) \+/.exec(VOYAGE_CSS)[1];
  const behind = (70 - g[0]) / 140;   // glyph widths from the sloop's middle back to the wingtip
  assert.ok(behind > 4 && behind < left, `the wingtip ${behind.toFixed(2)} widths behind, inside the travel's ${left} at 0`);
  assert.match(VOYAGE_CSS, /\.lk-gl\{animation:lk-gbob [\d.]+s ease-in-out infinite\}/, 'one slow bob');
  const steps = [.../@keyframes lk-gbob\{((?:[^{}]*\{[^}]*\})*)\}/.exec(VOYAGE_CSS)[1].matchAll(/\{([^}]*)\}/g)].map((x) => x[1]);
  assert.ok(steps.length >= 2 && steps.every((d) => /^transform:[^;]*$/.test(d)), `the bob moves by transform only (${steps.join(' | ')})`);
});

test('the helper: the markup for another screen, --p and aria-valuenow', () => {
  assert.ok(voyageBarHtml().startsWith('<div class="lk-line"><i class="lk-sailed"></i><span class="lk-psloop"'));
  const attrs = {}, props = {};
  const bar = { getAttribute: (k) => (k === 'role' ? 'progressbar' : null), setAttribute: (k, v) => { attrs[k] = v; }, style: { setProperty: (k, v) => { props[k] = v; } } };
  setVoyage(bar, 0.426); assert.equal(props['--p'], '0.4260'); assert.equal(attrs['aria-valuenow'], '43');
  setVoyage(bar, 7); assert.equal(props['--p'], '1.0000');
  setVoyage(null, 0.5);   // no element: nothing, no throw
});
