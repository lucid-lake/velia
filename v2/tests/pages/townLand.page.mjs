// The towns' land-use map on a live page (render/towns.js loadLand; v2/assets/towns/town-south.vtm.gz): air mode joins it to the towns'
// mask, Sail never fetches it.
//   air      the South Lake Tahoe air scene flying: the map in and bound (the mask on the GPU the towns' and the town's), and
//            the forest's instances read back (__velia.forest.readInst): no tree the GPU kept stands where the joined mask clearly keeps
//            it out (a street, a car park, a roof: 0.05 past the thresholds)
//   sail     a Sail page at the South Lake start, settled: the map not fetched, the mask the towns' alone
// Run by `npm run test:pages:v2 -- townLand` (LAKESHORE_BASE set), or node v2/tests/pages/townLand.page.mjs --base http://127.0.0.1:<port>
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { harness } from './lib/harness.mjs';
import { airQuery } from '../../living/airScene.js';
import { decodeMask, joinMasks, maskAt, KEEP } from '../../towns/format.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const file = (n) => new Uint8Array(gunzipSync(readFileSync(resolve(ROOT, 'v2/assets/towns', n))));
const BASE = file('mask.vtm.gz'), J = decodeMask(joinMasks(BASE, file('town-south.vtm.gz'))), T = J.rasters.at(-1);
const inTown = (x, z) => x > T.x0 && z > T.z0 && x < T.x0 + T.w * T.cell && z < T.z0 + T.h * T.cell;
const paved = (x, z) => { const m = maskAt(J, x, z); return m.road > KEEP.road + 0.05 || m.pave > KEEP.pave + 0.05; };

const h = await harness();
const { check } = h;
try {
  const t = await h.boot({ viewport: [960, 540], query: `${airQuery('town')}&attract=0&mute=1`,
    ready: () => { const L = document.getElementById('lk-load'); if (L?.dataset.state === 'home') L.querySelector('.lk-links .lk-go')?.click(); return !!window.__velia.air?.()?.flying; } });
  await t.until(() => { const s = window.__velia.stats().towns; return !!(s.land && s.maskReady); }, null, { what: 'the land-use map in and bound', within: 20, timeout: 120000 });
  await t.sailFor(1);   // the forest placed again on the new mask
  const s = await t.eval(() => window.__velia.stats().towns, null, 'the towns\' stats');
  check(s.maskGpuBytes >= J.bytes.length, `the mask on the GPU holds the towns' rasters and the town's (${s.maskGpuBytes} B, the joined file ${J.bytes.length} B)`);
  const parts = await t.eval(async () => { const F = window.__velia.forest, n = F.stats; return { trees: await F.readInst(F.OFF.trees, n.trees), region: await F.readInst(F.OFF.region, F.regionSlots) }; }, null, 'the forest\'s instances', { ms: 120000 });
  const u32 = new Uint32Array(1), f32 = new Float32Array(u32.buffer), bits = (w) => { f32[0] = w; return u32[0]; };
  let kept = 0, wrong = 0;
  for (const a of Object.values(parts)) for (let i = 0; i < a.length; i += 4) {
    const p = bits(a[i + 3]); if (!p || !inTown(a[i], a[i + 1])) continue;
    if ((p >>> 23) & 1) { kept++; if (paved(a[i], a[i + 1])) wrong++; }
  }
  check(kept > 0 && wrong === 0, `none of the ${kept} trees kept in the town stands on a street, a car park or a roof (${wrong} do)`);
  check(t.errors.length === 0, `air: no page errors (${t.errors[0] ?? 'none'})`);
  await t.close();

  const sail = await h.boot({ viewport: [640, 400], query: 'mode=sail&birth=ski-run&hour=13&seed=1&attract=0&mute=1', ready: () => !!window.__velia.stats().towns.maskReady });
  await sail.sailFor(3);
  const ss = await sail.eval(() => window.__velia.stats().towns, null, 'Sail\'s towns');
  check(!ss.land && ss.maskGpuBytes < J.bytes.length, `Sail: the map not fetched (land ${ss.land}, the mask ${ss.maskGpuBytes} B)`);
  check(sail.errors.length === 0, `sail: no page errors (${sail.errors[0] ?? 'none'})`);
  await sail.close();
} catch (e) { check(false, `${e?.stack ?? e}`); }
await h.done();
