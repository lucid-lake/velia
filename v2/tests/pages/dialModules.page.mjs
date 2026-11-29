// The two dials (v2/ui/dials.js, the default; ?dials=cockpit the old dials for one release) as the Chart and the Coach (owner,
// 2026-11-25; v2/ui/dialsV2.js) on live pages:
//   the trimmed coaming (the default, owner 2026-11-27: render/cockpit/trim.js, lens.js, ui/dialsSky.js): no dial pods, no BINOS or
//     VHF; the ends are a boat's quarters (the unit test holds their radius) and no point of them is higher on screen than the console's top line;
//     the 3D binoculars on deck glow under the pointer and a click raises the glasses
//   desktop 1280 x 720 and 1920 x 1080: both modules at 0.8 x --lk-d, side by side top-left in the sky under the bar (the Chart, then the Coach), the
//     cockpit's faces plain; nothing overlaps them: the top bar, the skipper's line, the key legend, the
//     performance panel, the throttle, the fold tabs; no left-edge column
//   the Coach: the no-go wedge centred on the apparent wind, its half-angle luffAwaDeg; the point of sail (no tack chip); SPEED and
//     WIND; no sector ring; no action word and no "feels N" ever (an eased jib: amber on the jib, nothing written, and the skipper's
//     trim tip is not held); PRO's layer (2026-11-28) adds TWA by the point of sail and a watch bezel round each dial (the Coach's TWA
//     pointer, target chevrons, VMG and TGT; the Chart's COG and mark chevrons and DPT), keeps SPEED where it is; windward, leeward and
//     the AWA number give way; PRO off takes it away; Regatta shows the Coach's bezel with PRO off
//   the Chart: the nearest place (the set mark first, else the nearest birthplace or anchorage past 200 m) in its stats; the glance
//     (ui/chart/chartGlance.js): north-up, an amber N on the band, the bold boat mark and its heading line, a fixed zoom with its
//     scale label, the place line saying where she is, no more than 3 lines of text; a set mark's row (and line) in place of the
//     depth; the shore arcs within 240 m in a narrow bay; PRO adds the bezel (COG and the mark's bearing as chevrons, DPT on its foot) and the mark's laylines
//   the show rules: Calm's idle dims them (still drawn, both), Clear hides them, a played thing (the played seam) hides them,
//     Cruise hides them and Sail brings them back; Regatta shows them; the helm view keeps their size
//   a tablet (no cockpit): the dials stacked top-left (its skipper line is wider), clear of the sheet buttons (ui/touch.js)
//   a phone 844 x 390: the compact dials under the top bar's corners, clear of the flat controls, the Coach's words and rows hidden;
//     a real tap enlarges it with the words and the point of sail, and steps "⋯" out; a second tap brings it back
// Run by `npm run test:pages:v2 -- dialModules`, or node v2/tests/pages/dialModules.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { luffAwaDeg, BOAT } from '../../../src/sim/boat.js';
import { nearestPoi } from '../../ui/dialsV2.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = (profile) => ({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'mode=sail&hour=15&seed=1&noload=1&quality=1&kayaks=0&chatter=0&attract=0&fv=1&hm=0&mute=1';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });

async function open(q, { w = 1280, h = 720, profile = 'new', ctxOpts = {}, ready = 'm4', slow = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...ctxOpts });
  await ctx.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN(profile));
  if (slow) await ctx.route(slow.re, async (r) => { await new Promise((ok) => setTimeout(ok, slow.ms)); await r.continue(); });   // a module that arrives late
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction((r) => window.__velia?.ready && window.__velia.m4?.ui && (r !== 'flat' || window.__velia.m4.ui.flat?.shown), ready, { timeout: 240000 });
  await page.waitForFunction(() => document.querySelector('.lk-chart .small'), null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  return { ctx, page, errors };
}
// the boxes on screen (drawn: a size, visible, opacity > 0); the modules' opacity; the html classes
const boxes = (page) => page.evaluate(() => {
  const sel = { wind: '.lk-cv', chart: '.lk-chart .small', skipper: '.lk-hint .row.in', bar: '.nb .isl', nav: '.lk-nav', perf: '.lk-perf', keys: '.lk-keys:not(.tp-keys)', thr: '.lk-thr', fold: '.lk-ftab',
    more: '.lk-flat .b.more', sideL: '.lk-flat .side.l', sideR: '.lk-flat .side.r', rc: '.lk-flat .b.rc:not(.off)', sheet: '#hands .sheet', strip: '#hands .helm' };
  const out = {};
  const seen = (e) => { for (let p = e; p && p !== document.documentElement; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
  for (const [k, s] of Object.entries(sel)) [...document.querySelectorAll(s)].forEach((e, i) => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || !seen(e)) return;
    out[i ? `${k}${i}` : k] = { x: r.left, y: r.top, w: r.width, h: r.height, op: +getComputedStyle(e).opacity };
  });
  out.cls = document.documentElement.className;
  out.d = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lk-d')) || null;
  return out;
});
// the trimmed coaming's ends: the shell (gelcoat and teak cap) trimmed as the page trims it (the same asset and modules), projected
// through the live rig, on screen only: where the teak cap ends and where anything of the shell ends, each side; the console's own top
// line (the front cap amidships) and the highest point of the ends (outboard of 2.2 m)
const coamingEnds = (page) => page.evaluate(async () => {
  const rig = window.__velia.m4.cockpit?.rig ?? window.__velia.m4.rig, { parseCockpit } = await import('/render/cockpit/asset.js'), { trimCockpit } = await import('/render/cockpit/trim.js'), { dropConsoleTools } = await import('/render/cockpit/lens.js');
  const a = await parseCockpit(new Uint8Array(await (await fetch(`/assets/cockpit/${window.__velia.m4.cockpit?.stats?.bake ?? 'desktop'}.ckb.gz`)).arrayBuffer()));
  dropConsoleTools(a); trimCockpit(a);
  const P = a.streams.position, H = innerHeight, o = { teakL: Infinity, teakR: -Infinity, shellL: Infinity, shellR: -Infinity, top: Infinity, endTop: Infinity };
  const I = a.indices;
  for (const m of a.json.meshes) { const mat = a.json.materials[m.mat].name; if (mat !== 'ck_gelcoat' && mat !== 'ck_teak_cap') continue;
    const drawn = new Set(); for (let k = m.first; k < m.first + m.count; k += 3) if (!(I[k] === I[k + 1] && I[k + 1] === I[k + 2])) { drawn.add(I[k]); drawn.add(I[k + 1]); drawn.add(I[k + 2]); }   // the triangles drawn (the cut folds the rest)
    for (const v of drawn) { const q = rig.projectNode(m.node, [P[3 * v], P[3 * v + 1], P[3 * v + 2]]); if (q.y < 0 || q.y > H) continue;
      o.shellL = Math.min(o.shellL, q.x); o.shellR = Math.max(o.shellR, q.x);
      if (mat === 'ck_teak_cap') { o.teakL = Math.min(o.teakL, q.x); o.teakR = Math.max(o.teakR, q.x); }
      if (Math.abs(P[3 * v]) < 1.5) o.top = Math.min(o.top, q.y); else if (Math.abs(P[3 * v]) > 2.2) o.endTop = Math.min(o.endTop, q.y); } }
  const g = a.json.roles.inst.g;   // the instruments group (both pods)
  return { ...o, pods: !!rig.nodes[g].visible };
});
const probeD = (page) => page.evaluate(() => { const p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;width:var(--lk-d)'; document.body.appendChild(p); const w = p.getBoundingClientRect().width; p.remove(); return w; });
// a round module against a box (the module's circle and its 5 px bezel)
const circleHits = (c, b, pad = 5) => { const cx = c.x + c.w / 2, cy = c.y + c.h / 2, r = c.w / 2 + pad; const nx = Math.max(b.x, Math.min(cx, b.x + b.w)), ny = Math.max(b.y, Math.min(cy, b.y + b.h)); return Math.hypot(nx - cx, ny - cy) < r; };
const rectHits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fmt = (b) => (b ? `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}` : '-');
function noHits(B, others, label) {
  const hits = [];
  for (const m of ['chart', 'wind']) for (const k of Object.keys(B)) if (others.some((o) => k === o || k.startsWith(o) && /\d$/.test(k)) && B[m] && circleHits(B[m], B[k])) hits.push(`${m}×${k} (${fmt(B[k])})`);
  check(!hits.length, `${label}: nothing over the modules (${hits.join('; ') || `chart ${fmt(B.chart)}, wind ${fmt(B.wind)}`})`);
}

try {
  // ---------------- desktop, two sizes ----------------
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const { ctx, page, errors } = await open(`${Q}&hud=full&perfhud=1&winddir=180&windspeed=7&heading=232`, { w, h });
    let B = await boxes(page);
    const D = Math.round(0.8 * await probeD(page));
    check(B.chart && B.wind && Math.abs(B.chart.w - D) <= 1 && Math.abs(B.wind.w - D) <= 1, `${w}×${h}: both modules at 0.8 × --lk-d, ${D} px (chart ${fmt(B.chart)}, wind ${fmt(B.wind)})`);
    // the glance: north-up, N drawn in amber on the band, the boat mark's size, the zoom, the place line, at most 3 lines of text
    const G = await page.evaluate(() => { const st = window.__velia.m4.ui.chart.chart.stats().glance, rows = [...document.querySelectorAll('.lk-chart .small .rw')].filter((e) => !e.hidden && getComputedStyle(e).display !== 'none' && e.offsetHeight > 0 && getComputedStyle(e).visibility !== 'hidden');
      return { ...st, rows: rows.map((e) => e.textContent.trim()), placeEl: document.querySelector('.lk-chart .small .place')?.textContent ?? '' }; });
    check(G.up === 'north' && G.north && G.north.fs >= 15 && G.north.y < G.size * 0.15 && Math.abs(G.north.x - G.size / 2) < 2, `${w}×${h}: the Chart north-up, an amber N at the top of the band (${JSON.stringify(G.north)})`);
    check(G.boat && G.boat.len >= Math.max(28, G.size * 0.14) && G.boat.head >= G.size * 0.15, `${w}×${h}: the bold boat mark (${G.boat?.len} px long) and its heading line (${G.boat?.head} px)`);
    check([1600, 3200, 6400, 12800].includes(G.rimM) && /nm$/.test(G.label), `${w}×${h}: a fixed zoom (${G.rimM} m to the rim, the ring "${G.label}")`);
    check(G.place && G.place === G.placeEl && G.place.length <= 18 && G.rows.length <= 3 && G.rows.includes(G.place), `${w}×${h}: the place line "${G.place}"; ${G.rows.length} lines of text (${G.rows.join(' | ')})`);
    check(!B.nav && !!B.perf && !(await page.evaluate(() => !!document.querySelector('.lk-proi'))), `${w}×${h}: no left-edge column, no Pro panel; the perf panel (?perfhud=1) up (${fmt(B.perf)})`);
    check(B.chart.x + B.chart.w <= w / 2 && B.wind.x >= w / 2 && Math.abs(B.chart.x - (w - B.wind.x - B.wind.w)) <= 2 && Math.abs(B.chart.y - B.wind.y) <= 1 && Math.abs(B.chart.w - B.wind.w) <= 1
      && [B.chart, B.wind].every((c) => c.y >= B.bar.y + B.bar.h + 4 && c.y + c.h <= 0.6 * h),
      `${w}×${h}: the Chart top-left and the Coach top-right, mirrored, the same size and height, under the bar (chart ${fmt(B.chart)}, wind ${fmt(B.wind)})`);
    // the two combinations: dials only, + perf: nothing overlaps among the dials, the panel, the bar, the skipper's line, the legend
    for (const perf of [false, true]) {
      await page.evaluate((b) => { const Q = document.querySelector('.lk-perf'); if (Q) Q.style.setProperty('display', b ? '' : 'none', b ? '' : 'important'); }, perf);
      await page.waitForTimeout(200);
      const C = await boxes(page), ks = ['chart', 'wind', 'bar', 'skipper', 'keys', 'perf'].filter((k) => C[k]), hits = [];
      for (let a = 0; a < ks.length; a++) for (let b2 = a + 1; b2 < ks.length; b2++) if (rectHits(C[ks[a]], C[ks[b2]])) hits.push(`${ks[a]}×${ks[b2]}`);
      check(!hits.length && (!perf || !!C.perf) && (!C.perf || C.perf.x + C.perf.w <= C.wind.x),
        `${w}×${h} ${perf ? '+perf' : 'dials only'}: nothing overlaps; the perf panel inboard of the Coach (${hits.join(', ') || `perf ${fmt(C.perf)}`})`);
    }
    await page.evaluate(() => { document.querySelector('.lk-perf')?.style.removeProperty('display'); });
    const E = await coamingEnds(page);
    check(E.pods === false, `${w}×${h}: no dial pods`);
    check(E.endTop >= E.top - 0.5, `${w}×${h}: the ends never rise above the console's top line (highest end point y ${E.endTop.toFixed(0)} px, the console's top ${E.top.toFixed(0)} px)`);
    // BINOS and VHF are gone from the console; the binoculars on the deck are the control: hover glows, a click raises the glasses
    const T = await page.evaluate(() => { const r = window.__velia.m4.cockpit.rig, J = r.json; return { vhf: r.has('vhf'), radio: !!J.roles.tools.radio, at: r.project('binos'), lens: J.lens?.kind ?? null,
      gone: J.roles.labels.filter((L) => L.text === 'BINOS' || L.text === 'VHF').every((L) => r.nodes[L.mesh].visible === false) }; });
    check(!T.vhf && !T.radio && T.gone && T.lens === 'bino', `${w}×${h}: no VHF or BINOS button or word on the console; the binoculars on deck (${T.lens})`);
    if (w === 1280) {
      const pk0 = await page.evaluate(() => window.__velia.m4.cockpit.stats.peekFrames ?? 0);
      await page.waitForTimeout(1000);
      const pk1 = await page.evaluate(() => ({ n: window.__velia.m4.cockpit.stats.peekFrames ?? 0, glass: window.__velia.m4.cockpit.rig.json.meshes.some((m) => window.__velia.m4.cockpit.rig.json.materials[m.mat].name === 'lens_peek') }));
      check(pk1.glass && pk1.n - pk0 >= 10, `the eyepieces' peek: their glass drawn, the frame's centre copied every frame (${pk1.n - pk0} copies in 1 s)`);
      await page.mouse.move(T.at.x, T.at.y); await page.waitForTimeout(500);
      const glow = await page.evaluate(() => { const r = window.__velia.m4.cockpit.rig, Q = r.json.roles.tools.binoculars; return r.matState[Q.capMat].emissive; });
      await page.mouse.click(T.at.x, T.at.y); await page.waitForTimeout(1200);
      const up = await page.evaluate(() => { const r = window.__velia.m4.cockpit.rig, Q = r.json.roles.tools.binoculars; return { up: document.documentElement.classList.contains('lk-bino-up'), lit: r.matOf[r.json.meshes.findIndex((m) => m.node === Q.ring)] === r.json.roles.amberOn }; });
      check(glow > 0 && up.up && up.lit, `a hover on the 3D binoculars glows (${glow}); a click raises the glasses (${up.up}) and lights its eyecups (${up.lit})`);
      await page.keyboard.press('KeyB'); await page.waitForTimeout(1200);
      check(!(await page.evaluate(() => document.documentElement.classList.contains('lk-bino-up'))), 'B lowers them again');
      await page.mouse.move(w / 2, h * 0.3); await page.waitForTimeout(400);
    }
    const st = await page.evaluate(() => ({ dials: window.__velia.m4.ui.station?.dials, dm: document.documentElement.classList.contains('lk-dm') }));
    check(st.dials === 'modules' && st.dm, `${w}×${h}: the cockpit's faces plain (station dials ${st.dials})`);
    noHits(B, ['bar', 'skipper', 'keys', 'perf', 'thr', 'fold'], `${w}×${h}`);
    // the dials' text: PRO off is the default design; PRO on adds its layer; off takes it away; SPEED keeps its row and its box
    const txt = () => page.evaluate(() => ({ aw: document.querySelector('.lk-cv .cg .aw')?.textContent ?? '', tw: document.querySelector('.lk-cv .rw.c1 .tw')?.textContent ?? '', c3: document.querySelector('.lk-cv .rw.c2')?.textContent ?? '',
      bz: (() => { const b = window.__velia.m4.ui.captain.bezel?.state; return b ? { on: b.on, ptr: b.pointer != null, bugs: b.bugs.length, foot: b.foot.map((f) => `${f.k}${f.v}`) } : null; })(),
      cbz: (() => { const b = window.__velia.m4.ui.chart.bezel?.bezel.state; return b ? { on: b.on, bugs: b.bugs.map((x) => x[2]), foot: b.foot.map((f) => `${f.k}${f.v}${f.u}`) } : null; })(),
      ww: document.querySelector('.lk-cv .cg .ww')?.textContent ?? '',
      sp: (() => { const b = document.querySelector('.lk-cv .rw.c2 i')?.getBoundingClientRect(), d = document.querySelector('.lk-cv')?.getBoundingClientRect(); return b && d ? [Math.round(b.x - d.x), Math.round(b.y - d.y)] : null; })(),
      cog: (() => { const r = document.querySelector('.lk-chart .small .cogr'); return !!r && !r.hidden && getComputedStyle(r).display !== 'none' ? r.textContent : ''; })(), poi: document.querySelector('.lk-chart .small .poi')?.textContent ?? '' }));
    const t0 = await txt();
    check(!t0.aw && !t0.tw && !/VMG/.test(t0.c3) && !t0.bz?.on && !t0.cbz?.on && t0.ww === 'windward' && !t0.cog && !/°/.test(t0.poi), `${w}×${h} PRO off: no TWA, no bezels, no COG or bearing on the dials (${JSON.stringify(t0)})`);
    await page.evaluate(() => window.__velia.m4.ui.setPro(true)); await page.waitForTimeout(2000);
    const t1 = await txt();
    check(!t1.aw && !t1.tw && /^SPEED\d+(\.\d)?kn$/.test(t1.c3) && t1.bz?.on && t1.bz.ptr && /^VMG\d+\.\d$/.test(t1.bz.foot[0]) && /^TGT/.test(t1.bz.foot[1] ?? '') && !t1.ww
      && t1.cbz?.on && t1.cbz.bugs[0] === 'cream' && !t1.cbz.foot.length && !t1.cog,
      `${w}×${h} PRO on: the Coach's bezel (pointer, VMG and TGT on its foot), SPEED in its place, no point-of-sail line, no AWA or TWA number; the Chart's bezel (COG chevron), no COG row (${JSON.stringify(t1)})`);
    check(t0.sp && t1.sp && Math.abs(t0.sp[0] - t1.sp[0]) <= 1 && Math.abs(t0.sp[1] - t1.sp[1]) <= 1, `${w}×${h}: SPEED in the same place PRO off and on (${JSON.stringify([t0.sp, t1.sp])})`);
    // the bezels grow outward round faces that never move: the faces where they were with PRO off; the rings at most a few px past
    // the page's sides, clear of the top bar
    const B1 = await boxes(page);
    check(Math.abs(B1.chart.x - B.chart.x) < 1 && Math.abs(B1.chart.y - B.chart.y) < 1 && Math.abs(B1.wind.x - B.wind.x) < 1 && Math.abs(B1.wind.y - B.wind.y) < 1, `${w}×${h}: PRO on, the faces stay put (chart ${fmt(B1.chart)}, wind ${fmt(B1.wind)})`);
    const ring = await page.evaluate(() => [...document.querySelectorAll('.lk-bz.on')].map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom }; }));
    const barB = B.bar ? { x: B.bar.x, y: B.bar.y, r: B.bar.x + B.bar.w, b: B.bar.y + B.bar.h } : null;
    check(ring.length === 2 && ring.every((q) => q.x >= -6 && q.r <= w + 6 && q.y >= 0 && (!barB || q.r <= barB.x || q.x >= barB.r || q.y >= barB.b)), `${w}×${h}: both bezels on the page (at most 6 px past a side), clear of the top bar (${JSON.stringify(ring.map((q) => [q.x, q.y, q.r, q.b].map(Math.round)))})`);
    B = await boxes(page);
    noHits(B, ['bar', 'skipper', 'keys', 'perf', 'thr', 'fold'], `${w}×${h} PRO`);
    await page.evaluate(() => window.__velia.m4.ui.setPro(false)); await page.waitForTimeout(1200);
    const t2 = await txt();
    check(!t2.aw && !t2.tw && !/VMG/.test(t2.c3) && !t2.bz?.on && !t2.cbz?.on && t2.ww === 'windward' && !t2.cog, `${w}×${h} PRO off again: the layer gone (${JSON.stringify(t2)})`);
    if (w === 1280) {
      // the wind dial: the wedge about the apparent wind, its half-angle the luff angle
      const wd = await page.evaluate(() => {
        const s = window.__velia.m4.ui.services.get('player').phys.state, d = document.querySelector('.lk-cv .wedge').getAttribute('d');
        const n = d.match(/-?\d+(\.\d+)?/g).map(Number);   // M bx by L x0 y0 A r r 0 0 1 x1 y1 Z
        return { awa: s.apparentWind.angle, leeway: s.leeway ?? 0, n, pos: document.querySelector('.lk-cv .rw.c1 b')?.textContent, chip: document.querySelectorAll('.lk-cv .rw.c1 em').length,
          c2: document.querySelector('.lk-cv .rw.c2')?.textContent, c3: document.querySelector('.lk-cv .rw.c3')?.textContent, fw: document.querySelectorAll('.lk-cv .cg .fw').length, arcs: document.querySelectorAll('.lk-cv .sect path').length,
          ww: document.querySelector('.lk-cv .cg .ww')?.textContent, lw: document.querySelector('.lk-cv .cg .lw')?.textContent };
      });
      const [bx, by, x0, y0] = wd.n, [x1, y1] = wd.n.slice(-2);
      const ang = (x, y) => Math.atan2(x - bx, -(y - by)) * 180 / Math.PI;
      const a0 = ang(x0, y0), a1 = ang(x1, y1), half = ((a1 - a0 + 540) % 360 - 180) / 2, mid = a0 + half;
      const want = Math.round(luffAwaDeg(BOAT, wd.leeway)), awa = wd.awa * 180 / Math.PI;
      check(Math.abs(((mid - awa + 540) % 360) - 180) < 1.5 && Math.abs(half - want) < 1.2, `the wedge centred on the apparent wind (mid ${mid.toFixed(1)}° vs AWA ${awa.toFixed(1)}°), half-angle ${half.toFixed(1)}° = luffAwaDeg ${want}°`);
      check(['In irons', 'Close-hauled', 'Close reach', 'Beam reach', 'Broad reach', 'Running'].includes(wd.pos) && wd.chip === 0 && !/tack/i.test(wd.pos), `the point of sail, no tack chip ("${wd.pos}")`);
      check(/^SPEED\d+\.\dkn$/.test(wd.c2) && /^WIND\d+kn$/.test(wd.c3) && wd.fw === 0 && wd.ww === 'windward' && wd.lw === 'leeward', `SPEED, WIND, no "feels N", windward and leeward (${wd.c2} | ${wd.c3})`);
      check(wd.arcs === 0, `no sector ring for anyone (${wd.arcs})`);
      // no word, ever: ease the jib past its luff and read the dial's text
      const words = () => page.evaluate(() => { const s = window.__velia.m4.ui.services.get('player').phys.state, q = (c) => document.querySelector(`.lk-cv .cg ${c}`)?.textContent ?? '';
        return { jibFill: +(s.jibFill ?? 1).toFixed(2), mainFill: +(s.mainFill ?? 1).toFixed(2), mainStall: +(s.mainStall ?? 0).toFixed(2), jibStall: +(s.jibStall ?? 0).toFixed(2), text: document.querySelector('.lk-cv').textContent,
          jibAmber: document.querySelector('.lk-cv .sail.jib').classList.contains('warn'), held: 'coachSays' in window.__velia.m4.ui.captain, line: document.querySelector('.lk-hint .row.in')?.textContent ?? '' }; });
      await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
      await page.keyboard.down('KeyS'); await page.waitForTimeout(400); await page.keyboard.up('KeyS');
      await page.evaluate(() => { let n = 0; const id = setInterval(() => { window.__velia.boat.sim.station({ jib: -0.04 }); if (++n > 60) clearInterval(id); }, 50); });
      await page.waitForTimeout(3600);
      const w1 = await words();
      const jibLuff = w1.jibFill < 0.5, mainLuff = w1.mainFill < 0.5;
      check(jibLuff && w1.jibAmber, `an eased jib luffing (fill ${w1.jibFill}): amber on the jib (${JSON.stringify(w1)})`);
      check(!/pull in|ease out|ease or reef|bear away|head up|no-go|gybe zone|feels|tack/i.test(w1.text), `the dial writes no action word, no "feels", no tack chip ("${w1.text}")`);
      check(!w1.held, 'the skipper holds no tip for the Coach (coachSays gone)');
      // the Chart: the nearest place and the shore arcs (the default start lies in a narrow bay)
      const cp = () => page.evaluate(() => { const st = window.__velia.m4.ui.chart.chart.stats(), s = window.__velia.m4.ui.services.get('player').phys.state;
        const bp = (window.__velia.m4.ui.services.get('birthplace')?.list?.() ?? []).map((r) => ({ kind: 'birthplace', name: r.name, x: r.x, z: r.z }));
        const an = (window.__velia.boat.sim.sea?.anchorages ?? []).map((r) => ({ kind: 'anchorage', name: '', x: r.x, z: r.z }));
        const rw = document.querySelector('.lk-chart .small .poi'), dr = document.querySelector('.lk-chart .small .dep')?.closest('.rw');
        return { poi: st.poi, arcs: st.shoreArcs, boat: { x: s.x, z: s.z }, list: [...bp, ...an], place: st.glance?.place ?? '', row: rw && !rw.hidden ? rw.textContent : '', depth: !!dr && !dr.hidden }; });
      const c1 = await cp(), want1 = nearestPoi(c1.boat, c1.list);
      check(!!c1.poi && c1.poi.kind === want1?.kind && Math.abs(c1.poi.dM - want1.dM) < 40 && c1.place.length > 4 && !c1.row && c1.depth, `the nearest place: ${c1.poi?.kind} at ${c1.poi?.dM} m (want ${want1?.kind} at ${Math.round(want1?.dM)} m); the place line "${c1.place}", the depth, no row`);
      check(Array.isArray(c1.arcs) && c1.arcs.length > 0 && c1.arcs.every((a) => a.m > 0 && a.m <= 240), `the shore arcs in the bay: ${c1.arcs?.length} bearings within 240 m (${JSON.stringify(c1.arcs?.slice(0, 4))})`);
      await page.evaluate(() => { const s = window.__velia.m4.ui.services.get('player').phys.state; window.__velia.beacon.mark?.set?.(s.x + 900, s.z); });
      await page.waitForTimeout(1500);
      const c2 = await cp();
      check(c2.poi?.kind === 'mark' && Math.abs(c2.poi.dM - 900) < 80 && Math.abs(((c2.poi.brg - 90 + 540) % 360) - 180) < 8 && /^Mark/.test(c2.row) && !c2.depth, `a set mark wins: ${JSON.stringify(c2.poi)} (900 m east); its row "${c2.row}" in place of the depth`);
      // PRO's layer: the set mark's laylines on the Chart (the polar's target angle), gone with PRO off
      await page.evaluate(() => window.__velia.m4.ui.setPro(true)); await page.waitForTimeout(1500);
      const ll = await page.evaluate(() => window.__velia.m4.ui.chart.chart.state.laylines);
      await page.evaluate(() => window.__velia.m4.ui.setPro(false)); await page.waitForTimeout(1500);
      const ll0 = await page.evaluate(() => window.__velia.m4.ui.chart.chart.state.laylines);
      check(!!ll && ll.twaDeg > 25 && ll.twaDeg < 180 && !ll0, `PRO: the mark's laylines on the Chart at ${ll?.twaDeg}° (${ll?.upwind ? 'upwind' : 'downwind'}); PRO off: none (${JSON.stringify(ll0)})`);
      await page.evaluate(() => window.__velia.m4.ui.setPro(true)); await page.waitForTimeout(1500);
      const c3 = await cp();
      const mb = await page.evaluate(() => window.__velia.m4.ui.chart.bezel.bezel.state.bugs);
      const am = mb.find((b) => b[2] === 'amber');
      check(!/°/.test(c3.row) && !!am && Math.abs(((+am[0] - c2.poi.brg + 540) % 360) - 180) < 4, `PRO: the mark's bearing an amber chevron on the Chart's bezel at ${am?.[0]}° (the mark at ${c2.poi.brg}°), no digits on its row ("${c3.row}")`);
      await page.evaluate(() => window.__velia.m4.ui.setPro(false)); await page.waitForTimeout(800);
      await page.evaluate(() => window.__velia.beacon.mark?.clear?.()); await page.waitForTimeout(800);
      // the show rules on this page: Clear, a played thing, Cruise and back
      const cls = () => page.evaluate(() => ({ off: document.documentElement.classList.contains('lk-dm-off'), dim: document.documentElement.classList.contains('lk-dm-dim') }));
      await page.evaluate(() => window.__velia.m4.ui.calm.setPreset('clear')); await page.waitForTimeout(900);
      B = await boxes(page);
      check((await cls()).off && !B.chart && !B.wind, 'Clear: both modules hidden');
      await page.evaluate(() => window.__velia.m4.ui.calm.setPreset('full')); await page.waitForTimeout(900);
      B = await boxes(page);
      check(!(await cls()).off && B.chart && B.wind, 'Full: back');
      await page.evaluate(() => { const S = window.__velia.m4.ui.services; window.__realPlayed = S.get('played'); S.provide('played', { played: true }); }); await page.waitForTimeout(1300);   // past Calm's 600 ms fade (its visibility flips at the end)
      B = await boxes(page);
      { const c = await cls(); check(c.off && !B.chart && !B.wind, `a played thing (Tessie): both modules hidden (${JSON.stringify(c)}, chart ${fmt(B.chart)}, wind ${fmt(B.wind)})`); }
      await page.evaluate(() => window.__velia.m4.ui.services.provide('played', window.__realPlayed)); await page.waitForTimeout(600);
      await page.evaluate(() => window.__velia.mode.go('cruise')); await page.waitForFunction(() => window.__velia.mode.current === 'cruise', null, { timeout: 60000 }); await page.waitForTimeout(1500);
      B = await boxes(page);
      check((await cls()).off && !B.chart && !B.wind, 'Cruise: no dials');
      await page.evaluate(() => window.__velia.mode.go('sail')); await page.waitForFunction(() => window.__velia.mode.current === 'sail', null, { timeout: 60000 }); await page.waitForTimeout(1500);
      B = await boxes(page);
      check(!(await cls()).off && B.chart && B.wind, 'back in Sail: both modules');
      // the helm view keeps their size
      await page.evaluate(() => window.__velia.m4.ui.views.set('helm')); await page.waitForTimeout(1800);
      B = await boxes(page);
      check(B.wind && Math.abs(B.wind.w - D) <= 1, `the helm view keeps the module size (${fmt(B.wind)})`);
    }
    const ve = await page.evaluate(() => window.__velia.errors.slice());
    check(!errors.length && !ve.length, `${w}×${h}: no page errors (${[...errors, ...ve].join(' | ').slice(0, 300) || 'none'})`);
    await ctx.close();
  }

  // ---------------- Calm: dims, never hides ----------------
  {
    const { ctx, page, errors } = await open(`${Q}&hud=calm`);
    await page.waitForFunction(() => document.documentElement.classList.contains('lk-calm-dash'), null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    const B = await boxes(page);
    const vis = await page.evaluate(() => ['.lk-chart', '.lk-chart .small', '.lk-cv'].map((s) => { const c = getComputedStyle(document.querySelector(s)); return `${c.visibility}/${(+c.opacity).toFixed(2)}`; }));
    check(B.cls.includes('lk-dm-dim') && B.chart && B.wind && B.chart.op < 0.7 && B.wind.op < 0.7 && B.chart.op > 0.2, `Calm's idle dims both modules and keeps them (chart ${B.chart?.op}, wind ${B.wind?.op}; ${vis.join(' ')})`);
    await page.mouse.move(640, 360); await page.keyboard.down('KeyA'); await page.waitForTimeout(150); await page.keyboard.up('KeyA'); await page.waitForTimeout(1000);
    check(!(await page.evaluate(() => document.documentElement.classList.contains('lk-dm-dim'))), 'a helm key wakes them');
    check(!errors.length, `Calm: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }

  // ---------------- Regatta ----------------
  {
    const { ctx, page, errors } = await open('mode=regatta&quick=1&hour=15&seed=1&noload=1&quality=1&kayaks=0&hud=full&attract=0&fv=1&hm=0&mute=1');
    await page.waitForFunction(() => window.__velia.mode.current === 'regatta', null, { timeout: 60000 }); await page.waitForTimeout(3000);
    const B = await boxes(page);
    check(B.chart && B.wind && !B.cls.includes('lk-dm-off'), `Regatta: both modules (chart ${fmt(B.chart)}, wind ${fmt(B.wind)})`);
    const rv = await page.evaluate(() => ({ pro: window.__velia.m4.ui.pro, c3: document.querySelector('.lk-cv .rw.c2')?.textContent ?? '', bz: window.__velia.m4.ui.captain.bezel?.state.on, foot: (window.__velia.m4.ui.captain.bezel?.state.foot ?? []).map((f) => f.k).join() }));
    check(!rv.pro && rv.bz && /^VMG/.test(rv.foot) && /^SPEED/.test(rv.c3) && !/VMG/.test(rv.c3), `Regatta: the Coach's bezel with VMG on its foot with PRO off, SPEED alone in its row (${JSON.stringify(rv)})`);
    check(!errors.length, `Regatta: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }

  // ---------------- a click opens the page (owner 2026-11-25: "click new chart dial does not really open the chart") ----------------
  // The chart page is the live map under the Menu card: what Menu, Esc and N open (the top bar has no Chart button since 2026-11-18). The
  // click must open it even in the beat before the map's module has loaded (the old pin drew nothing then); Esc closes; the wind dial's click opens the logbook.
  {
    const { ctx, page, errors } = await open(`${Q}&hud=full`);
    const S = () => page.evaluate(() => { const sv = window.__velia.m4.ui.services, m = sv.get('menu'), lc = document.querySelector('.lk-livechart');
      return { menu: !!m?.isOpen, state: m?.state, map: !!lc && !lc.hidden && getComputedStyle(lc).display !== 'none', log: !!sv.get('logbook')?.logbook?.isOpen, pinned: !!window.__velia.m4.ui.chart?.chart?.toggle?.pinned }; });
    const click = async (sel, dx = 0, dy = 0) => { const r = await page.evaluate(([q, f, g]) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left + b.width * (0.5 + f), b.top + b.height * (0.5 + g)]; }, [sel, dx, dy]);   // dx: off the centre (the wind dial's centre line is the rudder's drag handle, which a click leaves alone)
      await page.mouse.click(r[0], r[1]); await page.waitForTimeout(1200); };
    // the reference: the page Esc opens
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    const ref = await S();
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    check(ref.menu && ref.map && !(await S()).menu, `the reference chart page (Esc): the map under the Menu card (${JSON.stringify(ref)}); Esc closes it`);
    await click('.lk-chart .small');
    let s1 = await S();
    check(s1.menu && s1.map && s1.state === ref.state && !s1.pinned && !s1.log, `a click on the chart module opens the same chart page (${JSON.stringify(s1)})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    s1 = await S();
    check(!s1.menu && !s1.map, `Escape closes the chart page (${JSON.stringify(s1)})`);
    await click('.lk-cv .dial', -0.22, -0.28);   // the face's upper left: clear of the larger boat's sail and rudder handles (they drag)
    s1 = await S();
    check(s1.log && !s1.menu, `a click on the Coach opens the logbook (${JSON.stringify(s1)})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
    check(!(await S()).log, 'Escape closes the logbook');
    check(!errors.length, `click-to-open: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }

  // the beat before the map's module has loaded (slow network, a cold start): the click opens the Menu card at once; the old pin drew nothing
  {
    const { ctx, page, errors } = await open(`${Q}&hud=full`, { slow: { re: /chart\/mapScreen\.js/, ms: 9000 } });
    const early = await page.evaluate(() => !window.__velia.m4.ui.services.get('mapScreen'));
    const r = await page.evaluate(() => { const b = document.querySelector('.lk-chart .small').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await page.mouse.click(r[0], r[1]); await page.waitForTimeout(800);
    const s2 = await page.evaluate(() => ({ menu: !!window.__velia.m4.ui.services.get('menu')?.isOpen, pinned: !!window.__velia.m4.ui.chart?.chart?.toggle?.pinned, map: !!window.__velia.m4.ui.services.get('mapScreen') }));
    check(early && !s2.map && s2.menu && !s2.pinned, `the map module not yet loaded: a click opens the page at once, pins nothing (${JSON.stringify(s2)})`);
    await page.waitForFunction(() => window.__velia.m4.ui.services.get('mapScreen'), null, { timeout: 60000 }); await page.waitForTimeout(800);
    check(await page.evaluate(() => { const lc = document.querySelector('.lk-livechart'); return !!lc && !lc.hidden && getComputedStyle(lc).display !== 'none'; }), 'then the map shows under the card');
    check(!errors.length, `late map: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }

  // ---------------- a tablet (no cockpit: the finger's hands) ----------------
  {
    const { ctx, page, errors } = await open(`${Q}&hud=full`, { w: 1180, h: 820, ctxOpts: { isMobile: true, hasTouch: true, userAgent: IPAD } });
    const B = await boxes(page);
    noHits(B, ['bar', 'skipper', 'sheet', 'strip', 'keys', 'nav'], 'tablet 1180×820');
    check(!!B.chart && !!B.wind, `tablet: both modules (${fmt(B.chart)}, ${fmt(B.wind)}; sheet ${fmt(B.sheet)})`);
    check(B.chart && B.wind && Math.abs(B.chart.x - B.wind.x) <= 1 && B.chart.y + B.chart.h + 4 <= B.wind.y && B.chart.y >= B.bar.y + B.bar.h + 4 && B.wind.y + B.wind.h <= 0.6 * 820 && B.chart.x + B.chart.w <= 590, `tablet: the dials stacked top-left in the sky under the bar`);
    check(!errors.length, `tablet: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }

  // ---------------- the point of sail clears windward and leeward (a tablet's 160 px dial, a desktop's 176 px one), and waits for way ----------------
  for (const [name, o] of [['tablet', { w: 1180, h: 820, ctxOpts: { isMobile: true, hasTouch: true, userAgent: IPAD } }], ['desktop', { w: 1280, h: 720 }]]) {
    const { ctx, page, errors } = await open(`${Q}&hud=full&birth=lake&windspeed=6&winddir=100`, o);
    await page.waitForFunction(() => (window.__velia.boat?.sim?.state?.sog ?? 0) * 1.944 > 1, null, { timeout: 60000 });
    await page.waitForTimeout(800);
    const G = await page.evaluate(() => {
      const r1 = document.querySelector('.lk-cv .rw.c1'), b1 = r1.querySelector('b'), out = { word: b1?.textContent ?? '', top: r1.getBoundingClientRect().top };
      for (const k of ['ww', 'lw']) {   // the baseline of each SVG word, in client px
        const t = document.querySelector(`.lk-cv .cg .${k}`), svg = t.ownerSVGElement, p = svg.createSVGPoint(); p.x = +t.getAttribute('x'); p.y = +t.getAttribute('y');
        const q = p.matrixTransform(t.getScreenCTM()); const r = t.getBoundingClientRect();
        out[k] = { base: q.y, left: r.left, right: r.right };
      }
      const w = b1?.getBoundingClientRect(); out.l = w?.left; out.r = w?.right; return out;
    });
    const wordsOverlapX = G.l < G.ww.right && G.r > G.ww.left || G.l < G.lw.right && G.r > G.lw.left;
    check(!!G.word && (!wordsOverlapX || G.top >= Math.max(G.ww.base, G.lw.base) - 2), `${name}: the point of sail ("${G.word}", top ${Math.round(G.top)}) starts no higher than windward's and leeward's baseline (${Math.round(G.ww.base)})`);
    check(!errors.length, `${name} dial: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
  // ---------------- a phone sideways ----------------
  {
    const { ctx, page, errors } = await open(`${Q}&hud=full&once=0`, { w: 844, h: 390, ready: 'flat', ctxOpts: { deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IPHONE } });
    let B = await boxes(page);
    check(B.chart && B.wind && B.bar && B.chart.y >= B.bar.y + B.bar.h - 1 && B.wind.y >= B.bar.y + B.bar.h - 1 && B.chart.x < 200 && B.wind.x > 600, `phone: the compact dials under the top bar's corners (bar ${fmt(B.bar)}; ${fmt(B.chart)}, ${fmt(B.wind)})`);
    noHits(B, ['bar', 'more', 'sideL', 'sideR', 'rc'], 'phone 844×390 compact');
    const PG = await page.evaluate(() => { const st = window.__velia.m4.ui.chart.chart.stats().glance, pl = document.querySelector('.lk-chart .small .rw.pl');
      return { ...st, plShown: !!pl && getComputedStyle(pl).display !== 'none' }; });
    check(PG.up === 'north' && PG.north && PG.boat && PG.boat.len >= Math.max(22, PG.size * 0.18) && [1600, 3200, 6400, 12800].includes(PG.rimM) && !PG.plShown,
      `phone: the compact Chart keeps north-up, the amber N, the bold boat mark and the zoom (${PG.rimM} m); no place line at its size (${JSON.stringify({ n: PG.north, b: PG.boat })})`);
    const posShown = () => page.evaluate(() => { const e = document.querySelector('.lk-cv .rw.c1'), g = document.querySelector('.lk-cv .cg'); return !!e && getComputedStyle(e).display !== 'none' && !!g && getComputedStyle(g).display !== 'none'; });
    check(!(await posShown()), 'phone compact: no words and no point of sail (the boat, the sails\' colours and SPEED)');
    const tapWind = async () => { const r = await page.evaluate(() => { const b = document.querySelector('.lk-flat .b.dl[data-k=wind]').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await page.touchscreen.tap(r[0], r[1]); await page.waitForTimeout(700); };
    await tapWind();
    B = await boxes(page);
    const D0 = (await boxes(page)).chart.w;
    check(B.cls.includes('lk-fl-wup') && B.wind.w > D0 * 1.4 && await posShown() && !B.more, `phone: a tap enlarges the wind dial (${fmt(B.wind)}), its words and point of sail show, "⋯" steps out`);
    await tapWind();
    B = await boxes(page);
    check(!B.cls.includes('lk-fl-wup') && Math.abs(B.wind.w - D0) < 2 && !!B.more, `phone: a second tap brings it back (${fmt(B.wind)})`);
    check(!errors.length, `phone: no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
