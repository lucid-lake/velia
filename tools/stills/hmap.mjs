// stills: a height map of a box as a PGM (water black, land by height) to pick places: node hmap.mjs x0 z0 x1 z1 step out.pgm
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const [x0, z0, x1, z1, step, out] = process.argv.slice(2).map((v, i) => (i < 5 ? +v : v));
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } });
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5620}/?mode=sail&hour=12&seed=1&start=${(x0 + x1) / 2},${(z0 + z1) / 2}&headless=1&w=320&h=180&boat=0`, { timeout: 180000 });
await p.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 600000, polling: 500 });
const r = await p.evaluate(([x0, z0, x1, z1, s]) => { const f = window.__velia.terrain.field, a = []; for (let z = z0; z < z1; z += s) for (let x = x0; x < x1; x += s) a.push(f.height(x, z)); return a; }, [x0, z0, x1, z1, step]);
await b.close();
const w = Math.ceil((x1 - x0) / step), h = Math.ceil((z1 - z0) / step);
const lake = 0;
const px = Buffer.from(r.map((y) => (y <= lake + 0.5 ? 0 : Math.min(255, 60 + (y - lake) * 0.2))));
writeFileSync(out, Buffer.concat([Buffer.from(`P5 ${w} ${h} 255\n`), px]));
console.log(w, h, Math.min(...r).toFixed(1), Math.max(...r).toFixed(1));
