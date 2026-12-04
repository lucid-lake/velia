// The Keys page's stills (Menu › Keys › On screen, v2/ui/keysPage.js): real frames of the game, with the boxes of the controls the
// picture numbers (v2/ui/keyMap.js KEY_SCREEN, KEY_FLAT), written to v2/assets/keys/ (webp, under 100 kB each) and its manifest.json.
//   node tools/keys-stills.mjs [--base http://127.0.0.1:<port>] [--only cockpit|mark|phone|mark-phone] [--check]
//   cockpit     the desktop's 3D cockpit at 1280 × 720 (2× pixels), cropped to the band that holds the five controls
//   mark        a real double-click on the water: the mark's beam, cropped round its foot (the inset)
//   phone       a sideways phone's flat controls at 844 × 390 (3× pixels), the lake dimmed so the controls lead
//   mark-phone  a real double-tap on a phone: the beam, cropped round its foot
//   --check     shoots in memory and compares the boxes with the manifest: exit 1 if a box moved more than 1 % of the still's width
// The page runs with ?stillui=1 (no skipper's line, key legend, hover pill or glow) and ?hud=full; before each shot the tool checks
// none of those shows and exits 1 naming it. Each dot must stand out: the tool samples the still in a ring round the dot's place and
// exits 1 if, at any point of the ring, neither the dot's cream ring nor its navy disc reaches 3:1 against the still there. Needs a v2 dev server (--base, or PORT,
// default 5174) and Chrome.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_SCREEN, KEY_FLAT } from '../v2/ui/keyMap.js';
import { CONTROL_TIPS } from '../v2/ui/controlTips.js';
import { FLAT_TARGETS } from '../v2/ui/flat.js';
import { dotAnchor } from '../v2/ui/keysPage.js';
import { pickMode } from '../v2/tests/pages/pick.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'v2/assets/keys');
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const BASE = arg('--base', `http://127.0.0.1:${process.env.PORT ?? 5174}`), ONLY = arg('--only'), CHECK = argv.includes('--check');
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, autoReef: false };
const Q = 'mode=sail&birth=fannette&hour=13&seed=1&wind=2&attract=0&kayaks=0&music=0&hud=full&stillui=1&once=0';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const OVERLAYS = ['.lk-hint', '.lk-help', '.lk-help-tab', '.lk-ntag'];   // what ?stillui=1 keeps off
const CREAM = [239, 230, 210], NAVY = [28, 35, 64];   // the dot's ring and disc (keysPage.js .kdot)
const MANIFEST = resolve(OUT, 'manifest.json');
const old = (() => { try { return JSON.parse(readFileSync(MANIFEST, 'utf8')); } catch { return {}; } })();
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const die = (msg) => { console.error(`keys-stills: ${msg}`); process.exit(1); };

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
async function open(phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA }
    : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?${Q}${phone ? '&noload=1' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => ['gone', 'off'].includes(window.__veliaLoading?.state) || (window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front), null, { timeout: 240000 });
  if (await page.evaluate(() => window.__veliaLoading.state === 'home')) await pickMode(page, 'sail', { tap: phone });
  await page.waitForFunction(() => ['gone', 'off'].includes(window.__veliaLoading.state), null, { timeout: 60000 });   // off: a ?noload page
  await page.waitForFunction((p) => window.__velia?.ready && window.__velia.beacon?.mark && window.__velia.boat?.sim?.t > 1 && (!p || window.__velia.m4.ui.flat?.shown), phone, { timeout: 120000 });
  await page.waitForTimeout(5000);   // the warm frames: the ground's detail, the cockpit's lamps, the dials settle
  return { ctx, page, errors };
}
async function clean(page) {
  const shown = await page.evaluate((sels) => sels.filter((s) => [...document.querySelectorAll(s)].some((e) => {
    const c = getComputedStyle(e); return e.getClientRects().length && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && e.textContent.trim();
  })), OVERLAYS);
  if (shown.length) die(`an overlay is on the frame: ${shown.join(', ')} (is ?stillui=1 honoured?)`);
}
// the page's boxes (css px) of each callout: the union of its elements' rects
async function boxes(page, callouts, selOf) {
  return page.evaluate((list) => Object.fromEntries(list.map(([id, sels]) => {
    const rs = sels.flatMap((s) => [...document.querySelectorAll(s)]).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1);
    if (!rs.length) return [id, null];
    const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y)), x1 = Math.max(...rs.map((r) => r.right)), y1 = Math.max(...rs.map((r) => r.bottom));
    return [id, [x0, y0, x1 - x0, y1 - y0]];
  })), callouts.map((c) => [c.id, selOf(c)]));
}
const tipSel = (c) => (c.sel ? [c.sel] : c.tip.map((id) => { const r = CONTROL_TIPS.find((t) => t.id === id); if (!r) die(`callout ${c.n} names '${id}', not in CONTROL_TIPS`); return r.sel; }));
const flatSel = (c) => c.tip.map((id) => FLAT_TARGETS[id] ?? die(`callout ${c.n} names '${id}', not in FLAT_TARGETS`));
// a box in the still's fractions, cut to the still (a control's hit area may run past the screen's edge)
const norm = (b, crop) => { const x0 = Math.max(b[0], crop.x), y0 = Math.max(b[1], crop.y), x1 = Math.min(b[0] + b[2], crop.x + crop.w), y1 = Math.min(b[1] + b[3], crop.y + crop.h);
  return [(x0 - crop.x) / crop.w, (y0 - crop.y) / crop.h, (x1 - x0) / crop.w, (y1 - y0) / crop.h].map((v) => +v.toFixed(4)); };

// the PNG of a page region → webp at `width` px, plus the dot contrast check (a ring 2 px outside each dot, in the page's dot size
// at the Keys page's column width `colPx`) in the encoding page's canvas
async function encode(png, width, { dotsAt = [], colPx = 440, quality = 0.84, edgeOk = false } = {}) {   // edgeOk: a dot may stand past the still's edge, on the page's paper
  const p = await browser.newPage();
  const r = await p.evaluate(async ([b64, width, dotsAt, colPx, quality, CREAM, NAVY, edgeOk]) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const h = Math.round(img.height * width / img.width), c = document.createElement('canvas'); c.width = width; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, width, h);
    const lum = ([r, gg, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const px = width / colPx, data = g.getImageData(0, 0, width, h).data, worst = [];
    for (const [n, fx, fy, side, gap = 3] of dotsAt) {   // the dot's centre: 15 px (half the 24 px dot and its 3 px gap) off its anchor on its side (keysPage.js)
      const cx = fx * width + (side === 'l' ? -(12 + gap) : side === 'r' ? 12 + gap : 0) * px, cy = fy * h - (side === 't' ? 15 : 0) * px, rr = 14 * px;
      if (!edgeOk && (cx - 12 * px < 0 || cy - 12 * px < 0 || cx + 12 * px > width || cy + 12 * px > h)) { worst.push({ n, edge: 0, out: true }); continue; }
      let edge = Infinity;   // per sample, the better of the cream ring and the navy disc: the dot's edge shows if either does
      for (let a = 0; a < 32; a++) {
        const x = Math.round(cx + rr * Math.cos(a / 32 * 2 * Math.PI)), y = Math.round(cy + rr * Math.sin(a / 32 * 2 * Math.PI));
        if (x < 0 || y < 0 || x >= width || y >= h) continue;
        const i = (y * width + x) * 4, s = [data[i], data[i + 1], data[i + 2]];
        edge = Math.min(edge, Math.max(ratio(CREAM, s), ratio(NAVY, s)));
      }
      worst.push({ n, edge: edge === Infinity ? null : +edge.toFixed(2) });   // null: every sample on the paper past the edge
    }
    return { webp: c.toDataURL('image/webp', quality).split(',')[1], w: width, h, worst };
  }, [png.toString('base64'), width, dotsAt, colPx, quality, CREAM, NAVY, edgeOk]);
  await p.close();
  for (const d of r.worst) if (d.out) die(`dot ${d.n} falls outside the still`); else if (d.edge != null && d.edge < 3) die(`dot ${d.n} does not stand out (${d.edge}:1 at its worst point, need 3:1)`);
  return { buf: Buffer.from(r.webp, 'base64'), size: [r.w, r.h], contrast: r.worst };
}
// the files are written after the last shot: a dev server reloads the page when an asset it serves changes
const outs = [];
const write = (name, buf) => { if (buf.length > 100 * 1024) die(`${name} is ${(buf.length / 1024).toFixed(0)} kB (over 100 kB)`); outs.push([name, buf]); };

// a double-click (or double-tap) on open water the mark accepts, then the beam's foot on screen, cropped round it
async function markShot(page, phone) {
  const vp = page.viewportSize();
  const spot = await page.evaluate(([w, h]) => {
    const M = window.__velia.beacon.mark;
    for (const [fx, fy] of [[0.4, 0.52], [0.6, 0.52], [0.38, 0.58], [0.62, 0.58]]) {
      let got = null; const keep = M.set; M.set = (x, z) => { got = { x, z }; return got; };
      try { M.at(w * fx, h * fy); } finally { M.set = keep; M.clear(); }
      if (got) return { x: w * fx, y: h * fy };
    }
    return null;
  }, [vp.width, vp.height]);
  if (!spot) throw new Error('no water spot takes a mark');
  await page.waitForTimeout(600);
  if (phone) { await page.touchscreen.tap(spot.x, spot.y); await page.waitForTimeout(90); await page.touchscreen.tap(spot.x, spot.y); } else await page.mouse.dblclick(spot.x, spot.y);
  await page.waitForFunction(() => window.__velia.beacon.state().phase === 'on', null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(250);
  await clean(page);
  const foot = await page.evaluate(() => {   // the beam's foot on the water, through the page's camera (vertical field of view)
    const V = window.__velia, s = V.beacon.state(), C = V.camera, W = innerWidth, H = innerHeight;
    const f = C.fwd, n = Math.hypot(...f), F = f.map((v) => v / n), R = [-F[2], 0, F[0]], rl = Math.hypot(...R), Rn = R.map((v) => v / rl);
    const U = [Rn[1] * F[2] - Rn[2] * F[1], Rn[2] * F[0] - Rn[0] * F[2], Rn[0] * F[1] - Rn[1] * F[0]];
    const p = [s.x - C.eye[0], 0 - C.eye[1], s.z - C.eye[2]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = d(p, F), t = Math.tan(C.fov * Math.PI / 360);
    return { x: (1 + d(p, Rn) / (z * t * W / H)) / 2 * W, y: (1 - d(p, U) / (z * t)) / 2 * H, phase: s.phase };
  });
  if (foot.phase !== 'on') throw new Error(`the beam did not light (${foot.phase})`);
  const cw = phone ? 225 : 300, ch = phone ? 144 : 192;   // the inset's 150 × 96 shape
  const x = Math.round(Math.min(Math.max(foot.x - cw / 2, 0), vp.width - cw)), y = Math.round(Math.min(Math.max(foot.y - ch * (phone ? 0.28 : 0.35), 0), vp.height - ch));   // the foot a third down: water below, the dials above out of frame
  const png = await page.screenshot({ clip: { x, y, width: cw, height: ch } });
  return { png, crop: { x, y, w: cw, h: ch }, at: [+((foot.x - x) / cw).toFixed(3), +((foot.y - y) / ch).toFixed(3)] };   // at: the mark, where the inset's gesture is drawn
}

const man = { ...old, shot: new Date().toLocaleDateString('en-CA'), url: `/?${Q}`, bake: { 'desktop.ckb.gz': sha(resolve(ROOT, 'v2/assets/cockpit/desktop.ckb.gz')) } };
try { man.commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).toString().trim(); } catch { /* not a checkout */ }
const want = (k) => !ONLY || ONLY === k;
let moved = [];
const compare = (key, fresh) => { const was = old[key]?.boxes ?? {};
  for (const [id, b] of Object.entries(fresh)) { const o = was[id]; if (!o || Math.abs(o[0] - b[0]) > 0.01 || Math.abs(o[0] + o[2] - b[0] - b[2]) > 0.01) moved.push(`${key} callout ${id}`); } };
mkdirSync(OUT, { recursive: true });
try {
  if (want('cockpit') || want('mark')) {
    const { ctx, page, errors } = await open(false);
    if (want('cockpit')) {
      await clean(page);
      const raw = await boxes(page, KEY_SCREEN, tipSel);
      for (const c of KEY_SCREEN) if (!raw[c.id]) die(`callout ${c.n} (${c.id}) has no control on the page`);
      // the band of the five controls, close so they read at the card's size: their width plus a margin, 2.55:1, down to the frame's foot
      const all = Object.values(raw), pad = 36;   // room for a dot (24 px and its gap) beside the outer controls
      const x0 = Math.max(0, Math.floor(Math.min(...all.map((b) => b[0])) - pad)), x1 = Math.min(1280, Math.ceil(Math.max(...all.map((b) => b[0] + b[2])) + pad));
      const h = Math.round((x1 - x0) / 2.55), crop = { x: x0, y: 720 - h, w: x1 - x0, h };
      for (const c of KEY_SCREEN) { const b = raw[c.id]; if (b[1] + b[3] / 2 < crop.y) die(`callout ${c.n} (${c.id}) lies above the band`); }
      const bx = Object.fromEntries(Object.entries(raw).map(([id, b]) => [id, norm(b, crop)]));
      const png = await page.screenshot({ clip: { x: crop.x, y: crop.y, width: crop.w, height: crop.h } });
      const enc = await encode(png, Math.min(1600, crop.w * 2), { dotsAt: KEY_SCREEN.map((c) => [c.n, ...dotAnchor(bx[c.id], c.side, c.at), c.side, c.gap]) });
      if (CHECK) compare('desktop', bx);
      write('cockpit.webp', enc.buf);
      man.viewport = { desktop: [1280, 720, 2] };
      man.desktop = { size: enc.size, crop, boxes: bx, contrast: enc.contrast };
    }
    if (want('mark')) { const m = await markShot(page, false); const enc = await encode(m.png, 450); write('mark.webp', enc.buf); man.mark = { size: enc.size, crop: m.crop, at: m.at }; }
    if (errors.length) die(`page errors: ${errors.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  if (want('phone') || want('mark-phone')) {
    const { ctx, page, errors } = await open(true);
    if (want('phone')) {
      await clean(page);
      const raw = await boxes(page, KEY_FLAT, flatSel);
      for (const c of KEY_FLAT) if (!raw[c.id]) die(`phone callout ${c.n} (${c.id}) has no control on the page`);
      await page.evaluate(() => { for (const c of document.querySelectorAll('canvas')) c.style.filter = 'brightness(0.7)'; });   // the lake dimmed 30 %: the controls lead
      await page.waitForTimeout(200);
      const crop = { x: 0, y: 0, w: 844, h: 390 }, bx = Object.fromEntries(Object.entries(raw).map(([id, b]) => [id, norm(b, crop)]));
      const png = await page.screenshot();
      await page.evaluate(() => { for (const c of document.querySelectorAll('canvas')) c.style.filter = ''; });
      const enc = await encode(png, 1266, { dotsAt: KEY_FLAT.map((c) => [c.n, ...dotAnchor(bx[c.id], c.side, c.at), c.side, c.gap]), colPx: 360, edgeOk: true });
      if (CHECK) compare('phone', bx);
      write('phone.webp', enc.buf);
      man.viewport = { ...man.viewport, phone: [844, 390, 3] };
      man.phone = { size: enc.size, crop, boxes: bx, contrast: enc.contrast };
    }
    if (want('mark-phone')) { const m = await markShot(page, true); const enc = await encode(m.png, 450); write('mark-phone.webp', enc.buf); man.markPhone = { size: enc.size, crop: m.crop, at: m.at }; }
    if (errors.length) die(`page errors: ${errors.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
} finally { await browser.close(); }
if (CHECK) { if (moved.length) die(`moved more than 1 % of the still's width: ${moved.join(', ')} (reshoot: node tools/keys-stills.mjs)`); console.log('keys-stills: boxes match the manifest'); }
else {
  for (const [name, buf] of outs) { writeFileSync(resolve(OUT, name), buf); console.log(`wrote v2/assets/keys/${name} (${(buf.length / 1024).toFixed(1)} kB)`); }
  writeFileSync(MANIFEST, `${JSON.stringify(man, null, 1)}\n`); console.log('wrote v2/assets/keys/manifest.json');
}
