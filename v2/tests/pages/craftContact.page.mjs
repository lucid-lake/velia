// The kayaks' and paddleboards' contact with the lake on a live headless page (v2/living/kayaks.js through render/paddlerContact.js;
// src/core/features.js craftContact).
//   the lake start at 13:00   once the kayak fleet is out, its kayaks are in the contact quad (beside the paddleboards) and the quad draws
//                             once a frame; no page error
//   ?craftcontact=0           the A/B: no contact quad made
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/craftContact.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// the kayaks' stats once the fleet is out (frames rendered until it is, up to n)
const open = async (q, n = 240) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&hour=13&seed=1&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  const k = await page.evaluate(async (n) => {
    let s = null;
    for (let i = 0; i < n; i++) { window.__velia.renderOnce(); s = window.__velia.kayaks?.stats?.() ?? null; if (window.__velia.kayaks?.fleet && i > 4) break; await new Promise((r) => setTimeout(r, 25)); }
    window.__velia.renderOnce(); s = window.__velia.kayaks?.stats?.() ?? null;
    const d = window.__velia.kayaks?.fleet?.draws;
    return { fleet: !!d, kayaks: d ? d.full.length + d.mid.length + d.far.length : 0, contact: s?.contact ?? null, errors: window.__velia.errors.slice(0, 3) };
  }, n);
  return { page, errors: errors.concat(k.errors), ...k };
};
try {
  {
    const { page, errors, fleet, kayaks, contact } = await open('birth=lake');
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(fleet && kayaks > 0, `the kayak fleet is out (${kayaks} drawn)`);
    check(contact?.kayaks === kayaks, `every kayak in the contact quad (${contact?.kayaks ?? 'no quad'} of ${kayaks}; ${contact?.boards ?? 0} boards beside them)`);
    check(contact?.calls === 1, `the quad drawn once a frame (${contact?.calls ?? 'no quad'})`);
    await page.close();
  }
  {
    const { page, contact } = await open('birth=lake&craftcontact=0', 8);
    check(contact === null, '?craftcontact=0: no contact quad made');
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
