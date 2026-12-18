// stills: the air loading screen's inlined pictures (v2/ui/airStillThumbs.js): each AIR_STILLS print at 64 x 36, webp, as a data URL,
// so the glider's loading screen paints its picture on the veil's first frame, before the full file is fetched (v2/ui/airLoading.js).
//   node tools/stills/air_thumbs.mjs           writes v2/ui/airStillThumbs.js from brand/stills/load-<id>-960.webp
//   node tools/stills/air_thumbs.mjs --check   exits 1 when the module is missing an id or is stale
// Needs cwebp. Run it after derive.mjs whenever an AIR_STILLS print changes.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIR_STILLS } from '../../v2/ui/airLoading.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(ROOT, 'v2/ui/airStillThumbs.js');
const tmp = mkdtempSync(resolve(ROOT, 'renders', '.air-thumbs-'));
const rows = [];
try {
  for (const id of new Set(AIR_STILLS.map((a) => a.id))) {
    const src = resolve(ROOT, `brand/stills/load-${id}-960.webp`), dst = resolve(tmp, `${id}.webp`);
    execFileSync('cwebp', ['-quiet', '-q', '60', '-resize', '64', '36', src, '-o', dst]);
    rows.push(`  ${id}: 'data:image/webp;base64,${readFileSync(dst).toString('base64')}',`);
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
const text = `// The air loading screen's inlined pictures (v2/ui/airLoading.js AIR_STILLS), 64 x 36 webp: painted on the veil's first frame,
// under the full file. Written by tools/stills/air_thumbs.mjs from brand/stills/load-<id>-960.webp; do not edit by hand.
export const AIR_STILL_THUMBS = Object.freeze({
${rows.join('\n')}
});
`;
if (process.argv.includes('--check')) {
  const ok = existsSync(OUT) && readFileSync(OUT, 'utf8') === text;
  console.log(ok ? 'air thumbs: up to date' : 'air thumbs: stale or missing, run node tools/stills/air_thumbs.mjs');
  process.exit(ok ? 0 : 1);
}
writeFileSync(OUT, text);
console.log(`air thumbs: ${rows.length} written to v2/ui/airStillThumbs.js (${text.length} B)`);
