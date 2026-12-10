// The Tessie RPG, phase 1 on the real page (on by default where she is playable; ?tessierpg=0 off; v2/sim/tessieBounty.js, v2/ui/tessieLog.js):
//   (phase 6: the bounty rows grouped by set, Emerald Bay (no rival row since phase 6b) then South Lake, each with its set row; then the skills)
//   the Logbook's Tessie page: a fifth tab after corners; her mark and "Level N · x / y XP · k points to spend"; the bounty rows by
//     boat type (from a seeded save); the five skill rows with their rank pips; a press on a skill row that can take a point spends
//     it (the save, the pips, the line), a press on a locked one does nothing
//   her level badge and XP bar over the skills row: the level, the points waiting, the fill at the share of XP inside the level
//   the door: a click on her sonar, then on her depth dial, opens the Logbook on its Tessie page
//   a real knockdown (a busy-lake sailboat laid ahead, W and Space once locked) is scored into the save and the legend
//   no flag (the RPG's default, the last block): the Tessie tab, her level line, the five slots; ?tessierpg=0: no Tessie tab, no level line, no door; today's four slots ("Lv 1" on the dash, three empty)
// Phase 2 (v2/sim/tessieLevelUp.js, the five slots in v2/ui/tessieHud.js):
//   five slots in order with four rank pips each (filled to the rank), a locked skill in the empty slot's look (glyph 25 %, no pips,
//     its number key), no "Lv" tag; the halo on the slots a point can go to
//   the row clear of the dials and the keys panel at 1280, 1180 and 1100 px wide
//   a waiting point: once she is still the skipper's line says "Level 4: click the ▲ above a skill to grow it."; a slot press or its
//     number key only fires the skill, in or out of the line; a click on the ▲ above a skill spends the point (the pips, the unlock, its
//     the halo and the ▲ move on); Alt + a number spends the last point of a fresh level, and the halo and the ▲ go
//   the free trials: a locked skill with uses left shows its glyph at 60 % and the count; a press with no
//     behaviour spends none; a real use (a stub behaviour) spends one and at 0 the slot returns to the locked look
// Phase 3 (skills v2's Sonar and Lure, v2/sim/tessieSonar.js, tessieLure.js): 3 fires the Lure (a busy-lake sailboat laid 90 m ahead of
//     her, crossing: a boil off her side, the boat notices after 1.5–4 s and bears off toward it by itself; ripples closing in, fish; no
//     line on the screen; a "?" on its blip in the dial); 2 pings (one bright cyan ring sweeping out; brackets and a pin with its range on
//     each boat found in view, an arrow at the edge for the rest; the SONAR dial rescaled to 300 m, "N FOUND"; the skipper's line);
//     a click on the Sonar slot while it runs does nothing
// The icons (the RTS pass): every slot's name under its tile (locked ones dimmed) at 1280, 1180 and 1100, the names apart; a
//     cooling slot's wipe over its tile
// The cheat (?tessiecheat=1, or G R U F F typed while she is played): "Cheat on: every skill, no cooldown." on the skipper's line,
//     every slot at rank 4, the Sonar pinging twice in a row, the Dash again the moment its burst ends; the save byte for byte as
//     seeded; the code again: "Cheat off.", the save's ranks back
// Skills v2's bar: the actives rounded squares with their key, Nimble and Pounce round with AUTO after a 22 px gap; a padlock and a
//     dashed frame on each slot not yet yours; 5 on a passive does nothing (its one line). Pounce fires itself: a boat laid upright
//     4.5 m off her middle is slapped (the tail lifts 0.6 s, the swell; over, scored); a Dash at a boat laid broadside 19 m ahead (the
//     corners amber with an arc first) ends in a leap across it (0.5x about the apex; over, scored)
// Evidence: TESSIE_POUNCE_SHOT=<prefix> saves <prefix>-slap.png and <prefix>-leap.png.
// Evidence: TESSIE_RPG3_SHOT=<prefix> saves <prefix>-lure.png (2.5 s after the lure) and <prefix>-sonar.png (1 s after the ping).
// TESSIE_RPG_SHOT=<png> saves the Tessie page as drawn; TESSIE_RPG2_SHOT=<prefix> saves her HUD during the level-up line
// at 1280 and 1180 (<prefix>-1280.png, <prefix>-1180.png). Run by `npm run test:pages:v2 -- tessieRpg`, or
// node v2/tests/pages/tessieRpg.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { CRAFT } from '../helpers/craftFacts.mjs';
import { HUNTS } from '../../sim/tessieBounty.js';
import { hoursOf, clockText } from '../../sim/lakeLife.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
// a seeded save: level 4 (52 XP: 45 at level 4, 60 to go to 5), Dash rank 2, so 2 points to spend; the HIDDEN hunt done
const SAVE = { _v: 1, xp: 52, level: 4, points: 2, ranks: { dash: 2, lure: 0, sonar: 0, surge: 0, breach: 0 }, sets: [], hunts: ['unseen'],
  byType: { sail: { wrecked: 9, splashed: 0, first: '2026-11-24', deepestM: 9.4, unseen: 2, fastestS: null }, glass: { wrecked: 1, splashed: 0, first: '2026-11-25', deepestM: 3.2, unseen: 0, fastestS: null },
    kayak: { wrecked: 0, splashed: 3, first: '2026-11-25', deepestM: 0, unseen: 0, fastestS: null } } };
// phase 2 (skills v2): the same at _v 3 with the free trials: Sonar 5 (tried in any order), Pounce 1, Lure used up (Nimble has none)
const SAVE2 = { ...SAVE, _v: 3, ranks: { dash: 2, sonar: 0, lure: 0, nimble: 0, pounce: 0 }, trials: { sonar: 5, lure: 0, pounce: 1 } };
const SEED = (save) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); localStorage.removeItem('lakeshore.course.v1');
  if (save) localStorage.setItem('lakeshore.tessie.bounty.v1', save); else localStorage.removeItem('lakeshore.tessie.bounty.v1'); sessionStorage.setItem('seeded', '1'); } } catch {} };
// birth=fannette: her water (Off Fannette); pinned, though the first visit starts there too
const Q = 'mode=sail&seed=1&wind=3&noload=1&attract=0&fv=1&once=0&hm=0&chatter=0&hour=13&stage=off&cinema=0&tessie=1&birth=fannette';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
async function open(q, save) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEED, save ? JSON.stringify(save) : null);
  await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui?.services?.get('logbook')?.logbook && window.__velia.tessiePlay, null, { timeout: 240000 });
  await page.evaluate(() => { const hm = window.__velia.m4?.front?.home; if (hm?.isOpen) hm.close(); });
  await page.waitForTimeout(600);
  return { ctx, page, errors };
}
const logState = (page) => page.evaluate(() => { const l = document.querySelector('.lk-log'); return { state: l?.dataset.state, book: l?.dataset.book, page: l?.dataset.section }; });
// her book (v2/ui/book.js): the open spread's sets (a sub-head and its rows each) and the lead line
const tessieView = (page) => page.evaluate(() => {
  const l = document.querySelector('.lk-log'); if (!l || l.dataset.book !== 'tessie') return null;
  const rowsOf = (root) => [...root.querySelectorAll('.lb-r')].map((r) => ({ id: r.dataset.row, t: r.querySelector('.t').textContent.trim(), g: r.querySelector('.g').textContent.trim(), press: r.hasAttribute('data-press'), pips: r.querySelectorAll('.pip.on').length, of: r.querySelectorAll('.pip').length }));
  const pages = [...l.querySelectorAll('.lb-spread > .lb-page')];
  return { section: l.dataset.section, lead: l.querySelector('.lb-lead')?.textContent.trim(), mark: !!l.querySelector('.lb-lead svg'), head: l.querySelector('.lb-h')?.textContent,
    sets: pages.map((p) => ({ label: p.querySelector('.lb-sub')?.textContent.replace(/\s+/g, ' ').trim(), rows: rowsOf(p) })).filter((x) => x.rows.length), rows: rowsOf(l),
    fits: pages.every((p) => { const b = p.querySelector('.lb-body'); return !b || b.scrollHeight <= b.clientHeight + 1; }) };
});
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.tessie.bounty.v1') ?? 'null'));
const xpbar = (page) => page.evaluate(() => { const g = document.querySelector('#lk-tplay .tp-lv'), b = g?.querySelector('.fl'), x = g?.querySelector('.bar'), bd = g?.querySelector('.bd'), s0 = document.querySelector('#lk-tplay .tp-slot[data-skill=dash]'), s4 = document.querySelector('#lk-tplay .tp-slot[data-skill=pounce]');
  if (!g) return {}; const X = x.getBoundingClientRect(), B = bd.getBoundingClientRect(), S0 = s0.getBoundingClientRect(), S4 = s4.getBoundingClientRect();
  return { level: g.querySelector('.ln').textContent, k: +g.dataset.k, fill: +(b.getBoundingClientRect().width / X.width).toFixed(3), h: Math.round(X.height), points: g.querySelector('.pt').textContent, nx: g.querySelector('.nx').textContent, label: g.getAttribute('aria-label'), shown: !g.hidden && getComputedStyle(g).display !== 'none',
    badgeLeft: B.right <= S0.left, barAbove: X.bottom <= S0.top, barEnds: Math.abs(X.right - S4.right) < 1.5, throughBadge: Math.abs((X.top + X.bottom) / 2 - (B.top + B.bottom) / 2) <= 1.5 }; });
const closeLog = async (page) => { await page.keyboard.press('Escape'); await page.waitForFunction(() => document.querySelector('.lk-log')?.dataset.state === 'closed', null, { timeout: 4000 }).catch(() => {}); };
try {
  {
    const { ctx, page, errors } = await open(`${Q}&tessierpg=1`, SAVE);
    // ---- the Logbook: the Sail book has no Tessie pages; her book (her door, or as Tessie) has her bounty and skills ----
    await page.evaluate(() => window.__velia.m4.ui.services.get('dock').run('logbook'));
    await page.waitForFunction(() => document.querySelector('.lk-log')?.dataset.state === 'open', null, { timeout: 8000 }).catch(() => {});
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.lk-log [role=tab]')].map((t) => t.dataset.tab));
    check(tabs.join() === 'voyages,moments,seamanship,words,places,corners,lake', `sailing: the Sail book, no Tessie tab (${tabs.join()})`);
    await closeLog(page);
    await page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.show('tessie')); await page.waitForTimeout(700);
    const tabsT = await page.evaluate(() => [...document.querySelectorAll('.lk-log [role=tab]')].map((t) => t.dataset.tab));
    check(tabsT.join() === 'bounty,boats,skills,places,corners,lake', `her book: Bounty · Boats · Skills, then the common sections (${tabsT.join()})`);
    const b = await tessieView(page);
    check(b?.section === 'bounty' && b.mark && b.lead === 'Level 4 · 52 / 70 XP · 2 points to spend', `the page: her mark and "Level 4 · 52 / 70 XP · 2 points to spend" (${JSON.stringify(b?.lead)})`);
    const em = b?.sets[0], sl = b?.sets[1];
    check(em && em.rows.map((r) => r.id).join() === 'halcyon,sail,glass,kayak,set' && em.rows[1].g === '9 wrecked' && em.rows[0].g === 'not yet' && /^3 splashed/.test(em.rows[3].g)
      && em.rows[4].t === '◇ The set · 3 of 4' && /^Emerald Bay\s*3 of 4$/.test(em.label ?? ''),
      `phase 6: the bounty by set, Emerald Bay's rows and its set row (${JSON.stringify([em?.label, em?.rows.map((r) => `${r.t}: ${r.g}`)])})`);
    check(sl && sl.rows.map((r) => r.id).join() === 'paddle,still,kayak,runabout,jetski,set' && sl.rows[5].t === '◇ The set · 1 of 5', `South Lake's rows and its set row, on the facing page (${JSON.stringify(sl?.rows.map((r) => `${r.t}: ${r.g}`))})`);
    check(b?.fits, 'the rows fit their pages');
    // G1: the Boats tab: entries with sketches; the sail entry is met with the records moved off the Bounty row; an unseen one is dashed with a timetable hint only
    await page.click('.lk-log [role=tab][data-tab=boats]'); await page.waitForTimeout(500);
    const bt = await page.evaluate(() => { const E = [...document.querySelectorAll('.lk-log .lb-en')]; const one = (id) => E.find((e) => e.dataset.entry === id);
      return { n: E.length, svgs: E.every((e) => e.querySelector('svg.bs')), sail: one('sail')?.innerText ?? '', sailState: one('sail')?.dataset.state, runabout: one('runabout')?.innerText ?? '', runaboutState: one('runabout')?.dataset.state, lead: !!document.querySelector('.lk-log .lb-lead') }; });
    check(bt.n >= 2 && bt.svgs && bt.sailState === 'met' && /9 wrecked · deepest from 9\.4 m · 2 unseen/.test(bt.sail) && /first 2026-11-24/.test(bt.sail), `Boats: the sail entry is met, the records moved here (${JSON.stringify(bt.sail)})`);
    // the runabouts' hint is their cast rows' day: the earliest hour out to the latest in, then each place they live
    const power = CRAFT.cast.filter((c) => c.kind === 'power'), hrs = power.flatMap((c) => c.out.map(([a, z]) => [hoursOf(a), hoursOf(z)]));
    const hint = `Out ${clockText(Math.min(...hrs.map((x) => x[0])))}–${clockText(Math.max(...hrs.map((x) => x[1])))} · ${[...new Set(power.map((c) => c.place))].join(', ')}`;
    check(power.length >= 3 && bt.runaboutState === 'unseen' && bt.runabout.split('\n').includes(hint) && !/Now|off Stateline/.test(bt.runabout), `Boats: an unseen entry shows its timetable hint from the craft's own rows ("${hint}"), no position (${JSON.stringify(bt.runabout)})`);
    if (process.env.TESSIE_BOATS_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.TESSIE_BOATS_SHOT }); }
    if (process.env.TESSIE_BOATS_SHOT2) {
      await page.locator('.lk-log .lb-en[data-entry=sail]').screenshot({ path: process.env.TESSIE_BOATS_CLOSE });
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500); await page.screenshot({ path: process.env.TESSIE_BOATS_SHOT2 });
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400);
    }
    await page.click('.lk-log [role=tab][data-tab=bounty]'); await page.waitForTimeout(400);
    if (process.env.TESSIE_RPG_SHOT) { await page.waitForTimeout(600); await page.screenshot({ path: process.env.TESSIE_RPG_SHOT }); }   // the bounty spread, as drawn
    // the hunts: the Bounty's next spread, a ◇ row per hunt, the done one ◆ with its line, the counted one's progress
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
    const hv = await tessieView(page), hn = hv?.sets[0];
    check(hv?.section === 'bounty' && /^Hunts\s*1 of 4$/.test(hn?.label ?? '') && hn.rows.map((r) => r.id).join() === 'unseen,lured,pinged,roam'
      && hn.rows[0].t === '◆ Knock a sailboat down from HIDDEN' && hn.rows[0].g === HUNTS[0].line && hn.rows[1].t === '◇ Splash a kayak pair a Lure called' && hn.rows[1].g === '+15 XP'
      && hn.rows[3].g === '2 of 3 · +15 XP' && hv.fits, `the Bounty's next page: the Hunts group (${JSON.stringify([hn?.label, hn?.rows.map((r) => `${r.t}: ${r.g}`)])})`);
    if (process.env.TESSIE_HUNTS_SHOT) { await page.waitForTimeout(600); await page.screenshot({ path: process.env.TESSIE_HUNTS_SHOT }); }
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400);
    await page.click('.lk-log [role=tab][data-tab=skills]'); await page.waitForTimeout(600);
    let k = await tessieView(page);
    check(k?.section === 'skills' && k.rows.map((r) => `${r.id}:${r.pips}/${r.of}:${r.press}`).join() === 'dash:2/4:true,sonar:0/4:true,lure:0/4:false,nimble:0/4:false,pounce:0/4:false',
      `the skill rows: five (skills v2 order), four pips each, Dash at rank 2; Dash and Sonar take a point, the rest wait their turn (${JSON.stringify(k?.rows.map((r) => `${r.id} ${r.pips} ${r.g}`))})`);
    await page.click('.lk-log .lb-r[data-row=lure]'); await page.waitForTimeout(300);
    check((await saved(page)).ranks.lure === 0, 'a press on a locked skill (Lure before Sonar) spends nothing');
    await page.click('.lk-log .lb-r[data-row=sonar]'); await page.waitForTimeout(400);
    k = await tessieView(page);
    const s1 = await saved(page);
    check(s1.ranks.sonar === 1 && s1.points === 1 && k.rows[1].pips === 1 && /1 point to spend/.test(k.lead) && k.rows[2].press, `a press on Sonar unlocks it: a pip, one point left, Lure next in line (${JSON.stringify({ ranks: s1.ranks, points: s1.points, lead: k.lead })})`);
    check((await logState(page)).state === 'open', 'the Logbook stays open after the press');
    await page.click('.lk-log .lb-r[data-row=dash]'); await page.waitForTimeout(400);
    k = await tessieView(page);
    const s2 = await saved(page);
    check(s2.ranks.dash === 3 && s2.points === 0 && k.rows.every((r) => !r.press) && !/to spend/.test(k.lead), `Dash grows to rank 3; no point left, no row to press (${JSON.stringify({ ranks: s2.ranks, points: s2.points })})`);
    await closeLog(page);

    // ---- as Tessie: the level badge and XP bar, the door ----
    const went = await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, `you are her (${JSON.stringify(went)})`);
    await page.waitForTimeout(800);
    const lg = await xpbar(page);
    check(lg.level === '4' && lg.h === 6 && Math.abs(lg.fill - 7 / 25) < 0.02 && lg.points === '' && lg.nx === '7 / 25 XP' && lg.label === 'Level 4, 7 / 25 XP' && lg.shown, `her level badge "4", no count (the Logbook spent both points above), a 6 px XP bar at 7 / 25 of the level (${JSON.stringify(lg)})`);
    check(lg.badgeLeft && lg.barAbove && lg.barEnds && lg.throughBadge, `the badge left of the slots, the bar over them to the row's end, through the badge's middle (${JSON.stringify(lg)})`);
    const keyRows = await page.evaluate(() => [...document.querySelectorAll('#lk-help dt')].map((d) => d.dataset.row));
    const legTxt = await page.evaluate(() => document.querySelector('#lk-help')?.textContent ?? '');
    check(keyRows.join() === 't-swim,t-dash,t-bite,t-updown,t-view,switch' && !/Tessie|Lv\b|Level/i.test(legTxt), `the keys panel: no level line, no title, no skill rows (${keyRows.join()} | ${legTxt})`);
    for (const w of [1280, 1100, 1024]) {
      await page.setViewportSize({ width: w, height: 720 }); await page.waitForTimeout(300);
      const nx = await page.evaluate(() => { const g = document.querySelector('#lk-tplay .tp-lv'); g.setAttribute('data-open', ''); const r = g.querySelector('.nx').getBoundingClientRect(), s = document.querySelector('#lk-tplay .tp-slot[data-skill=dash]').getBoundingClientRect(); g.removeAttribute('data-open'); return { l: Math.round(r.left), r: Math.round(r.right), slot: Math.round(s.left), vw: innerWidth }; });
      check(nx.l >= 0 && nx.r <= nx.vw && nx.r <= nx.slot, `${w} px: the "XP" numbers fully on screen, clear of the first slot (${JSON.stringify(nx)})`);
    }
    await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(300);
    const door = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, pe: getComputedStyle(document.querySelector(s)).pointerEvents }; }, sel);
    const so = await door('#lk-tplay .tp-sonar');
    await page.mouse.click(so.x, so.y); await page.waitForTimeout(700);
    const l1 = await logState(page);
    check(so.pe === 'auto' && l1.state === 'open' && l1.book === 'tessie' && l1.page === 'bounty', `a click on her sonar opens her book on its bounty (${JSON.stringify({ ...l1, pe: so.pe })})`);
    await closeLog(page);
    await page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.page = 'log');   // the next open must not inherit the page
    const de = await door('#lk-tplay .tp-dial');
    await page.mouse.click(de.x, de.y); await page.waitForTimeout(700);
    const l2 = await logState(page);
    check(l2.state === 'open' && l2.book === 'tessie' && l2.page === 'bounty', `a click on her depth dial does the same (${JSON.stringify(l2)})`);
    await closeLog(page);
    await page.waitForTimeout(600);

    // ---- a real knockdown, scored: a busy-lake sailboat laid 17 m ahead, W, and Space once locked ----
    const xp0 = (await saved(page)).xp, w0 = (await saved(page)).byType.sail.wrecked;
    const laid = await page.evaluate(() => {
      const V = window.__velia, L = V.busy.lake, n = V.tessie.sim.state.nose, b = V.boat.sim.state, from = b.heading + (b.trueWind?.angle ?? 0);
      const live = L?.liveBoats ?? []; if (!live.length) return null;
      const id = live[0].id; L.lay(id, { x: n.x + Math.sin(n.psi) * 17, z: n.z - Math.cos(n.psi) * 17, heading: from, speed: 0 }); return id;
    });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__velia.tessiePlay.stats().aim?.locked, null, { timeout: 8000 }).catch(() => {});
    await page.keyboard.press('Space');
    const hit = await page.waitForFunction(() => window.__velia.tessiePlay.stats().log.bounty.length > 0, null, { timeout: 12000 }).then(() => true, () => false);
    await page.keyboard.up('KeyW');
    const st = await page.evaluate(() => window.__velia.tessiePlay.stats().log), s3 = await saved(page), lg2 = await xpbar(page);
    check(!!laid && hit && s3.byType.sail.wrecked === w0 + 1 && s3.xp === xp0 + st.bounty[0].xp && st.bounty[0].kind === 'sail' && st.bounty[0].xp >= 3,
      `a knockdown scores into the bounty: sail ${w0} → ${s3.byType.sail.wrecked}, +${st.bounty[0]?.xp} XP (${JSON.stringify(st.bounty)}; ${JSON.stringify(st.lastContact)})`);
    check(lg2.level === String(s3.level) && (s3.level > 4 || lg2.k > lg.k), `the XP bar follows the save (${JSON.stringify(lg2)})`);
    const shown = await page.evaluate((names) => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (!n.parentElement?.closest('.lk-log, script, style')) out.push(n.textContent); const t = out.join('\n'); return names.filter((n) => t.includes(n)); }, HUNTS.map((h) => h.name));
    check(shown.length === 0, `the hunts live only in her Book: no hunt on screen in play (${shown.join(', ')})`);
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- phase 2: the five slots, the level-up line and its pick ----
  {
    const { ctx, page, errors } = await open(Q, SAVE2);
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, 'phase 2: you are her');
    await page.waitForTimeout(800);
    const slots = () => page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => {
      const pp = s.querySelector('.pp'), kn = s.querySelector('.kn'), gl = s.querySelector('.gl');
      const tr = s.querySelector('.tr');
      return { id: s.dataset.skill ?? null, locked: s.classList.contains('locked'), tries: tr && getComputedStyle(tr).display !== 'none' ? tr.textContent : null, pips: pp && getComputedStyle(pp).display !== 'none' ? pp.querySelectorAll('b').length : 0, on: s.querySelectorAll('.pp b.on').length,
        glyph: gl ? +getComputedStyle(gl).opacity : null, key: kn && getComputedStyle(kn).display !== 'none' ? kn.textContent : null, lv: !!s.querySelector('.lv'), halo: s.hasAttribute('data-halo') };
    }));
    let sl = await slots();
    const pip = await page.evaluate(() => { const b = document.querySelector('#lk-tplay .tp-slot[data-skill=dash] .pp b.on'), e = document.querySelector('#lk-tplay .tp-slot[data-skill=dash] .pp b:not(.on)'); const r = b?.getBoundingClientRect(); return { w: r?.width, h: r?.height, fill: b && getComputedStyle(b).backgroundColor, empty: e && getComputedStyle(e).borderTopColor }; });
    check(sl.map((x) => x.id).join() === 'dash,sonar,lure,nimble,pounce' && sl[0].pips === 4 && sl[0].on === 2 && !sl[0].locked && sl.every((x) => !x.lv),
      `five slots in order; Dash rank 2: four pips, two filled; no "Lv" tag (${JSON.stringify(sl.map((x) => `${x.id}:${x.on}/${x.pips}`))})`);
    check(pip.w === 4 && pip.h === 4 && /0\.9\)$/.test(pip.fill ?? '') && /0\.28\)$/.test(pip.empty ?? ''), `a pip is 4 px: filled cream 90 %, empty outlined 28 % (${JSON.stringify(pip)})`);
    check([sl[2], sl[3]].every((x) => x.locked && x.pips === 0 && Math.abs(x.glyph - 0.25) < 0.01 && x.tries === null) && sl.slice(1).map((x) => x.key ?? '-').join() === '2,3,-,-',
      `a locked skill with no trials: glyph at 25 %, no pips; the actives keep their number key, the passives have none (${JSON.stringify(sl.slice(1))})`);
    check(sl[1].locked && sl[1].tries === '5' && sl[1].pips === 0 && Math.abs(sl[1].glyph - 0.6) < 0.01 && sl[4].tries === '1' && Math.abs(sl[4].glyph - 0.6) < 0.01,
      `a locked skill with free trials: glyph at 60 %, the uses left (Sonar 5, Pounce 1) (${JSON.stringify([sl[1], sl[4]])})`);
    check(sl.map((x) => x.halo).join() === 'true,true,false,false,false', `the halo on Dash and Sonar, the slots a point can go to (${JSON.stringify(sl.map((x) => x.halo))})`);
    // skills v2's bar: actives rounded squares, passives round with an AUTO tag after a wider gap; a padlock and a dashed frame on every slot not yet yours
    const look = await page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => {
      const vis = (e) => !!e && getComputedStyle(e).display !== 'none', base = s.querySelector('.base'), r = s.getBoundingClientRect();
      return { id: s.dataset.skill, round: getComputedStyle(s).borderRadius === '50%', auto: vis(s.querySelector('.au')) ? s.querySelector('.au').textContent : null, lock: vis(s.querySelector('.pl')), dash: getComputedStyle(base).strokeDasharray !== 'none', l: Math.round(r.left), r: Math.round(r.right) };
    }));
    const gaps = look.slice(1).map((x, i) => x.l - look[i].r);
    check(look.map((x) => `${x.id}:${x.round ? 'o' : 'sq'}:${x.auto ?? ''}`).join() === 'dash:sq:,sonar:sq:,lure:sq:,nimble:o:AUTO,pounce:o:AUTO' && gaps[2] === 22 && gaps[0] === 12 && gaps[3] === 12,
      `the passives round with AUTO, after a 22 px gap (${JSON.stringify({ look: look.map((x) => [x.id, x.round, x.auto]), gaps })})`);
    check(look.map((x) => `${x.lock ? 'L' : '-'}${x.dash ? 'd' : '-'}`).join() === '--,Ld,Ld,Ld,Ld', `a padlock and a dashed frame on each slot not yet yours (${JSON.stringify(look.map((x) => [x.id, x.lock, x.dash]))})`);
    const chev = () => page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-grow')].filter((g) => !g.hidden && getComputedStyle(g).display !== 'none').map((g) => g.dataset.grow));
    const c00 = await chev();
    const gb = await page.evaluate(() => { const g = document.querySelector('#lk-tplay .tp-grow[data-grow=sonar]'), s = document.querySelector('#lk-tplay .tp-slot[data-skill=sonar]'), a = getComputedStyle(g, '::after'), r = g.getBoundingClientRect(), t = s.getBoundingClientRect(); return { label: g.getAttribute('aria-label'), w: r.width + 2 * Math.abs(parseFloat(a.top)), above: r.bottom <= t.top, mid: Math.abs(r.x + r.width / 2 - (t.x + t.width / 2)) < 2 }; });
    check(c00.join() === 'dash,sonar' && gb.label === 'Grow Sonar' && gb.above && gb.mid, `a ▲ above Dash and Sonar only, labelled "Grow Sonar", centred above its slot (${JSON.stringify({ c00, gb })})`);
    const lines0 = await page.evaluate(() => [...document.querySelectorAll('#lk-help dt')].map((d) => d.dataset.row));
    check(lines0.join() === 't-swim,t-dash,t-bite,t-updown,t-view,switch', `the keys panel: her keys and dash (⇧ is on no slot), no level, no skill or number-key lines (${lines0.join()})`);
    // a passive's slot (5): nothing happens, no trial spent; its one line asked
    const open0 = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.open);
    await page.keyboard.press('Digit5'); await page.waitForTimeout(250);
    const pass5 = await page.evaluate(() => window.__velia.tessiePlay.stats());
    check(!open0 && (await saved(page)).trials.pounce === 1 && (await slots())[4].tries === '1' && pass5.log.passive === 1 && pass5.tipsWant.concat(pass5.log.tips).includes('tip.tessie.passive'), `5 on a passive does nothing, spends nothing, asks its one line (${JSON.stringify({ passive: pass5.log.passive, tips: pass5.tipsWant })})`);
    // the row clear of the dials and the keys panel at three widths
    const clear = () => page.evaluate(() => {
      const R = (e) => e && !e.hidden && getComputedStyle(e).display !== 'none' ? e.getBoundingClientRect() : null;
      const rs = [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot, #lk-tplay .tp-skills .tp-slot .nm, #lk-tplay .tp-skills .tp-slot .kn')].map(R).filter(Boolean);
      const row = { l: Math.min(...rs.map((r) => r.left)), r: Math.max(...rs.map((r) => r.right)), t: Math.min(...rs.map((r) => r.top)), b: Math.max(...rs.map((r) => r.bottom)) };
      const hit = (a) => a && !(a.right <= row.l || a.left >= row.r || a.bottom <= row.t || a.top >= row.b);
      const dial = R(document.querySelector('#lk-tplay .tp-dial')), sonar = R(document.querySelector('#lk-tplay .tp-sonar')), leg = R(document.querySelector('#lk-help'));
      return { w: innerWidth, row: [Math.round(row.l), Math.round(row.r)], dial: dial && Math.round(dial.right), sonar: sonar && Math.round(sonar.left), legend: !!leg, legL: leg && Math.round(leg.left), legB: leg && Math.round(leg.bottom), rowT: Math.round(row.t),
        ok: !hit(dial) && !hit(sonar) && !hit(leg) && row.l >= 0 && row.r <= innerWidth && !!dial && !!sonar };
    });
    const names = () => page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => {
      const n = s.querySelector('.nm'), r = n?.getBoundingClientRect(), cs = n && getComputedStyle(n), t = s.getBoundingClientRect();
      return { t: n?.textContent, shown: !!n && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0, px: cs ? parseFloat(cs.fontSize) : 0, op: cs ? +cs.opacity : 0, l: r?.left, r: r?.right, top: r?.top, b: r?.bottom, under: r && r.top >= t.bottom - 1, locked: s.classList.contains('locked') };
    }));
    for (const w of [1280, 1180, 1100]) {
      await page.setViewportSize({ width: w, height: 720 }); await page.waitForTimeout(500);
      const c = await clear();
      check(c.ok && c.legend, `${w} px: the five slots clear of DEPTH, SONAR and the keys panel (${JSON.stringify(c)})`);
      const nm = await names();
      const apart = nm.every((x, i) => i === 0 || x.l >= nm[i - 1].r + 2);
      check(nm.map((x) => x.t).join() === 'DASH,SONAR,LURE,NIMBLE,POUNCE' && nm.every((x) => x.shown && x.under && x.px >= 11 && x.b <= 720) && apart,
        `${w} px: every slot's name under its icon, 11 px or more, apart, on screen (${JSON.stringify(nm.map((x) => [x.t, Math.round(x.l), Math.round(x.r), Math.round(x.b)]))})`);
      check(nm.filter((x) => x.locked).every((x) => x.op >= 0.45 && x.op < 0.8) && nm.filter((x) => !x.locked).every((x) => x.op === 1), `${w} px: a locked slot's name dimmed, an open one's full (${JSON.stringify(nm.map((x) => [x.t, x.op]))})`);
    }
    await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(400);
    // a waiting point: the line once she is still 2 s (nothing held), 7 s after her first tip (it jumps the lean skipper's 20 s gap)
    const lineUp = await page.waitForFunction(() => window.__velia.tessiePlay.stats().rpg?.open, null, { timeout: 40000 }).then(() => true, () => false);
    await page.waitForTimeout(900);
    const said = await page.evaluate(() => [...document.querySelectorAll('.lk-hint .row.in')].map((r) => r.textContent.trim()).join(' | '));
    const caps = await page.evaluate(() => [...document.querySelectorAll('.lk-hint .row.in .cap')].map((c) => c.textContent));
    check(lineUp && /^Level 4: click the ▲ above a skill to grow it\.$/.test(said ?? '') && caps.length === 0, `the skipper's line: "Level 4: click the ▲ above a skill to grow it." (${JSON.stringify(said)}, caps ${caps})`);
    if (process.env.TESSIE_RPG2_SHOT) {
      await page.screenshot({ path: `${process.env.TESSIE_RPG2_SHOT}-1280.png` });
      await page.setViewportSize({ width: 1180, height: 720 }); await page.waitForTimeout(350);
      await page.screenshot({ path: `${process.env.TESSIE_RPG2_SHOT}-1180.png` });
      await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(250);
    }
    // a slot press during the line only fires the skill: the Dash dashes, no point is spent
    const c0 = (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash.count));
    await page.keyboard.press('Digit1'); await page.waitForTimeout(400);
    const pr = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash.count);
    let sv = await saved(page);
    check(pr === c0 + 1 && sv.points === 2 && sv.ranks.dash === 2 && sv.ranks.sonar === 0, `1 during the line dashes and spends nothing (${JSON.stringify({ count: [c0, pr], points: sv.points, ranks: sv.ranks })})`);
    // the ▲ above Sonar spends a point on it
    await page.click('#lk-tplay .tp-grow[data-grow=sonar]'); await page.waitForTimeout(500);
    sv = await saved(page); sl = await slots();
    const pts1 = (await xpbar(page)).points;
    check(pts1 === '1', `the badge's count follows the spent point: 2 → ${pts1}`);
    const sonarLine = await page.evaluate(() => { const k = document.querySelector('#lk-help dt[data-row=sonar]'); return k ? k.textContent : null; });
    const c1 = (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash.count));
    check(sv.ranks.sonar === 1 && sv.points === 1 && !sl[1].locked && sl[1].on === 1 && sl[1].pips === 4 && sonarLine === null && c1 === pr,
      `the ▲ on Sonar unlocks it (a pip; no keys panel row), one point left, no skill fired (${JSON.stringify({ ranks: sv.ranks, points: sv.points, sonar: sl[1], sonarLine })})`);
    check(sl.map((x) => x.halo).join() === 'true,true,true,false,false' && (await chev()).join() === 'dash,sonar,lure', `the halo and the ▲ move on: Dash, Sonar and now Lure (${JSON.stringify({ halo: sl.map((x) => x.halo), chev: await chev() })})`);
    // after the line: a press is the skill's own
    await page.waitForFunction(() => !window.__velia.tessiePlay.stats().rpg?.open, null, { timeout: 12000 }).catch(() => {});
    await page.waitForFunction(() => window.__velia.tessiePlay.stats().rpg.dash.phase === 'ready', null, { timeout: 30000 }).catch(() => {});   // the dash pressed in the line is cooling
    const d0 = (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash.count));
    await page.keyboard.press('Digit1'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg);
    sv = await saved(page);
    check(after.dash.count === d0 + 1 && sv.ranks.dash === 2 && sv.points === 1 && after.halo.join() === 'dash,sonar,lure', `1 after the line dashes; the point still waits, the halo stays (${JSON.stringify({ count: [d0, after.dash.count], ranks: sv.ranks, halo: after.halo })})`);
    await page.keyboard.press('Digit2'); await page.waitForTimeout(200);
    const so2 = await page.evaluate(() => ({ sonar: window.__velia.tessiePlay.stats().log.sonar ?? null, phase: window.__velia.tessiePlay.stats().rpg.sonar.phase }));
    check(!!so2.sonar && so2.sonar.rank === 1 && so2.phase === 'active' && (await saved(page)).ranks.sonar === 1, `2 on the unlocked Sonar, after the line: the Sonar pings at rank 1 (${JSON.stringify(so2)})`);
    // a fresh level's line: a click on the Lure slot only fires it (nothing, it is locked); Alt + 3 spends the last point
    await page.waitForTimeout(2200);
    await page.evaluate(() => window.__velia.tessiePlay.levelUp.levelUp());
    const up2 = await page.waitForFunction(() => window.__velia.tessiePlay.stats().rpg?.open, null, { timeout: 30000 }).then(() => true, () => false);
    const lu3 = await page.evaluate(() => { const r = document.querySelector('#lk-tplay .tp-slot[data-skill=lure]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.click(lu3.x, lu3.y); await page.waitForTimeout(400);
    sv = await saved(page);
    check(up2 && sv.ranks.lure === 0 && sv.points === 1, `a click on the glowing Lure slot spends nothing (${JSON.stringify({ up2, ranks: sv.ranks, points: sv.points })})`);
    await page.keyboard.down('Alt'); await page.keyboard.press('Digit3'); await page.keyboard.up('Alt'); await page.waitForTimeout(500);
    sv = await saved(page); sl = await slots();
    const st2 = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg);
    check(sv.ranks.lure === 1 && sv.points === 0 && sl.every((x) => !x.halo) && (await chev()).length === 0 && !st2.open && st2.halo.length === 0, `Alt + 3 unlocks Lure; no point left, no halo, no ▲ (${JSON.stringify({ ranks: sv.ranks, points: sv.points, halo: sl.map((x) => x.halo), chev: await chev() })})`);
    // a passive's slot never spends a trial when pressed, however often (Pounce fires itself)
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Digit5'); await page.waitForTimeout(120); }
    sv = await saved(page); sl = await slots();
    check(sv.trials.pounce === 1 && sl[4].tries === '1', `5 pressed again: still one free Pounce (${JSON.stringify({ trials: sv.trials, pounce: sl[4] })})`);
    check(errors.length === 0, `phase 2: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- phase 3: Lure and Sonar ----
  {
    const SAVE3 = { ...SAVE, _v: 3, xp: 30, ranks: { dash: 1, sonar: 1, lure: 1, nimble: 0, pounce: 0 }, trials: { sonar: 5, lure: 5, pounce: 5 } };
    const { ctx, page, errors } = await open(`${Q}&tessierpg=1`, SAVE3);
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden && window.__velia.tessie.sim.state.nose, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, 'phase 3: you are her');
    await page.waitForTimeout(2500);
    // a busy-lake sailboat laid 90 m ahead of her, crossing her bow on a reach (she is at the surface: it would see her inside 60 m)
    const laid = await page.evaluate(() => {
      const V = window.__velia, L = V.busy.lake, n = V.tessie.sim.state.nose, b = V.boat.sim.state, from = b.heading + (b.trueWind?.angle ?? 0);
      const live = L?.liveBoats ?? []; if (!live.length) return null;
      const w = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hs = [n.psi + Math.PI / 2, n.psi - Math.PI / 2].sort((p, q) => Math.abs(w(q - from)) - Math.abs(w(p - from)));
      const id = live[0].id; L.lay(id, { x: n.x + Math.sin(n.psi) * 90, z: n.z - Math.cos(n.psi) * 90, heading: hs[0], speed: 2.6 }); return id;
    });
    await page.waitForTimeout(300);
    const offNow = (id) => page.evaluate((i) => { const V = window.__velia, b = V.busy.lake.liveBoats.find((o) => o.id === i)?.phys.state, n = V.tessie.sim.state.nose; if (!b || !n) return null; const a = Math.atan2(n.x - b.x, -(n.z - b.z)) - b.heading; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; }, id);
    const slot = (id) => page.evaluate((i) => { const s = document.querySelector(`#lk-tplay .tp-slot[data-skill=${i}]`), r = s.querySelector('.rg'); return { ink: s.dataset.ink, ring: +r.getAttribute('stroke-dasharray').split(' ')[0], full: +r.getAttribute('stroke-dasharray').split(' ')[1], shown: getComputedStyle(r).display !== 'none' }; }, id);
    // skills v2's Lure: 3 flicks a boil of fish off her side; the boat notices it after 1.5–4 s and bears off toward it by itself; no lines
    await page.keyboard.press('Digit3'); await page.waitForTimeout(700);
    const l1 = await page.evaluate(() => { const w = document.querySelector('#lk-tplay .tp-world'), V = window.__velia; return { lure: V.tessiePlay.stats().log.lure, fx: V.tessiePlay.stats().log.fx.lure, inward: V.tessie.sim.state.water.skill.filter((s) => s[3] === 2).length, ring: !!w.querySelector('.lr, .sr'), lines: w.querySelectorAll('.lu').length, world: !w.hasAttribute('hidden'), boil: V.tessiePlay.stats().rpg.boil }; });
    const r1 = await slot('lure');
    check(!!laid && l1.lure?.ids.includes(laid) && l1.lure.rangeM === 120 && l1.lure.curiousS === 15 && l1.lure.notice[laid] >= 1.5 && l1.lure.notice[laid] <= 4, `3 fires the Lure: the boat 90 m off will come to look, 120 m, a 15 s look, it notices after ${l1.lure?.notice?.[laid]} s (${JSON.stringify(l1.lure)})`);
    check(l1.world && !l1.ring && l1.inward >= 1 && ['flick', 'hop', 'inward', 'shimmer'].every((k) => l1.fx.includes(k)) && !!l1.boil, `the lure on the water: no drawn ring; ripples closing in on the boil, fish and a shimmer (${JSON.stringify({ ...l1, lure: undefined })})`);
    check(l1.lines === 0, `no line on the screen from the boat (${l1.lines})`);
    check(r1.ink === 'amber' && r1.shown, `the Lure slot's ring runs amber (${JSON.stringify(r1)})`);
    const offBoil = (id) => page.evaluate((i) => { const V = window.__velia, b = V.busy.lake.liveBoats.find((o) => o.id === i)?.phys.state, p = V.tessiePlay.stats().rpg.boil; if (!b || !p) return null; const a = Math.atan2(p.x - b.x, -(p.z - b.z)) - b.heading; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; }, id);
    const off0 = await offBoil(laid);
    await page.waitForTimeout(5300);
    if (process.env.TESSIE_RPG3_SHOT) await page.screenshot({ path: `${process.env.TESSIE_RPG3_SHOT}-lure.png` });
    const off2 = await offBoil(laid), r2 = await slot('lure'), look = await page.evaluate(() => { const so = document.querySelector('#lk-tplay .tp-sonar'); return { q: so.querySelectorAll('.pq').length, looking: window.__velia.tessiePlay.stats().rpg.looking }; });
    check(off0 != null && off2 != null && off2 < off0 - 5, `the boat noticed and bore off toward the boil by itself (${off0?.toFixed(0)}° → ${off2?.toFixed(0)}° off its bow)`);
    check(look.looking.length >= 1 && look.q >= 1, `a "?" on the curious boats' blips in the dial (${JSON.stringify(look)})`);
    check(r2.ink === 'cool', `then the ring cools, refilling (${JSON.stringify(r2)})`);
    const wipe = await page.evaluate(() => { const c = document.querySelector('#lk-tplay .tp-slot[data-skill=lure] .cd'); return { d: c?.getAttribute('d') ?? '', shown: !!c && getComputedStyle(c).display !== 'none' }; });
    check(wipe.shown && /^M32 32L/.test(wipe.d), `and a wipe over the Lure's tile while it cools (${wipe.d.slice(0, 30)})`);
    // skills v2's Sonar: 2 pings; one cyan ring sweeping out, a marker on every boat found, the dial's count
    await page.keyboard.press('Digit2'); await page.waitForTimeout(300);
    const pl = await page.evaluate(() => { const w = document.querySelector('#lk-tplay .tp-world'), sa = w.querySelector('.sa'); return { pulse: +(w.dataset.pulse || 0), sa: sa.getAttribute('visibility'), stroke: getComputedStyle(sa).stroke, waves: window.__velia.tessie.sim.state.water.skill.length }; });
    check(pl.pulse > 0 && pl.pulse < 300 && pl.sa === 'visible' && /104, 228, 240/.test(pl.stroke), `2 sends one bright cyan ring sweeping out (${pl.pulse} m at 0.3 s, ${pl.stroke})`);
    await page.waitForTimeout(1500);
    const p1 = await page.evaluate(() => {
      const so = document.querySelector('#lk-tplay .tp-sonar'), w = document.querySelector('#lk-tplay .tp-world'), V = window.__velia, n = V.tessie.sim.state.nose, R = 54;
      // each blip against its boat's true bearing and range on the ping's scale (the busy lake's sailboats: their positions are known here)
      const range = V.tessiePlay.stats().rpg.ping?.rangeM ?? 300, off = [];
      for (const e of so.querySelectorAll('.pbs path[data-id]')) {
        const b = V.busy.lake.liveBoats.find((o) => o.id === e.dataset.id)?.phys.state; if (!b || !n) continue;
        const dx = b.x - n.x, dz = b.z - n.z, d = Math.hypot(dx, dz), ahead = dx * Math.sin(n.psi) - dz * Math.cos(n.psi), right = dx * Math.cos(n.psi) + dz * Math.sin(n.psi), k = Math.min(1, d / range) * R;
        const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(e.getAttribute('transform')); if (!m) continue;
        off.push({ id: e.dataset.id, shape: e.dataset.shape, px: +Math.hypot(+e.dataset.tx - (66 + right / d * k), +e.dataset.ty - (66 - ahead / d * k)).toFixed(2), moved: +Math.hypot(+m[1] - +e.dataset.tx, +m[2] - +e.dataset.ty).toFixed(1) });
      }
      const hm = so.querySelector('.hm'), hmShown = !!hm && getComputedStyle(hm).display !== 'none' && !!hm.querySelector('.ht');
      const pts = [...so.querySelectorAll('.pbs path')].map((e) => /translate\(([-\d.]+) ([-\d.]+)\)/.exec(e.getAttribute('transform'))).filter(Boolean).map((m) => [+m[1], +m[2]]);
      let gap = Infinity; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) gap = Math.min(gap, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
      const lab = [...so.querySelectorAll('.pr text')].map((t) => t.textContent), prShown = getComputedStyle(so.querySelector('.pr')).display !== 'none';
      return { log: V.tessiePlay.stats().log.sonar, pinged: +(so.dataset.pinged ?? 0), rim: +(so.dataset.rim ?? 0), blips: so.querySelectorAll('.pbs path').length, ticks: so.querySelectorAll('.pbs line').length, lit: +(so.dataset.lit ?? 0), off, lab, prShown, hmShown, gap: +gap.toFixed(1), plain: so.querySelectorAll('.bls > *').length,
        word: so.querySelector('.sw').textContent, marks: +(w.dataset.marks ?? 0), edge: +(w.dataset.edge ?? 0), shown: [...document.querySelectorAll('#lk-tplay .tp-sm')].filter((e) => !e.hidden).length, arrows: [...document.querySelectorAll('#lk-tplay .tp-se')].filter((e) => !e.hidden).length,
        pins: [...document.querySelectorAll('#lk-tplay .tp-sm:not([hidden]) b span')].map((e) => e.textContent), found: so.querySelector('.pr .fd')?.textContent, map: so.hasAttribute('data-map') ? so.dataset.rangeM : null, line: [...document.querySelectorAll('.lk-hint .row.in')].map((r) => r.textContent.trim()).join(' | ') };
    });
    if (process.env.TESSIE_RPG3_SHOT) await page.screenshot({ path: `${process.env.TESSIE_RPG3_SHOT}-sonar.png` });
    const n3 = p1.log?.ids.length ?? 0;
    check(p1.map === String(p1.log?.rangeM), `the ping's ring on the sonar's chart at its true radius (${p1.map} m)`);
    check(n3 >= 1 && p1.log.rangeM === 300 && p1.log.markS === 8, `3 pings: ${n3} boats within 300 m marked for 8 s (${JSON.stringify(p1.log)})`);
    check(p1.blips + p1.ticks === Math.min(n3, 16) && p1.pinged === p1.blips && p1.rim === p1.ticks && p1.lit === p1.blips + p1.ticks && p1.plain === 0,
      `the SONAR dial shows the ping: a blip per marked boat, all lit 1 s on, the 160 m blips gone (${p1.blips} blips + ${p1.ticks} rim ticks of ${n3})`);
    check(p1.off.length >= 1 && p1.off.every((o) => o.px < 2.5 && o.shape === 'tri'), `each sailboat's blip at its true bearing and range on the 300 m scale, a triangle (${JSON.stringify(p1.off)})`);
    check(p1.prShown && p1.lab.join() === `150,300 m,${n3} FOUND`, `the dial's half ring and rim labelled, "${n3} FOUND" in its middle (${p1.lab.join()})`);
    check(new RegExp(`Sonar: ${n3} boats? found for 8 s\\.`).test(p1.line), `the skipper's line says how many, for how long (${p1.line})`);
    check(p1.hmShown && p1.gap >= 10, `her own mark at the dial's centre and a heading tick at the rim; no two blips closer than 10 px (closest ${p1.gap})`);
    check(/^(300 M|HIDDEN)$/.test(p1.word), `the dial's word reads the ping's range (${p1.word})`);
    check(p1.marks >= 1 && p1.shown === p1.marks && p1.arrows === p1.edge && p1.marks + p1.edge <= n3 && p1.pins.every((t) => /^\d+ m$/.test(t)), `a marker on each boat found: brackets and a pin with its range in view, an arrow at the edge off it (${p1.marks} in view, ${p1.edge} at the edge; ${p1.pins.join(', ')})`);
    // the marks are world: every HUD box (the two dials, the slots) lies inside a cut of the marks' mask (the keys panel stands above her layer)
    const under = await page.evaluate(() => {
      const cuts = [...document.querySelectorAll('#lk-tplay .tp-world .cut rect')].map((r) => ({ x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') }));
      const masked = document.querySelector('#lk-tplay .tp-world .mk')?.closest('[mask]')?.getAttribute('mask');
      const boxes = [...document.querySelectorAll('#lk-tplay .tp-sonar, #lk-tplay .tp-dial, #lk-tplay .tp-skills .tp-slot')].filter((e) => getComputedStyle(e).display !== 'none' && !e.closest('[hidden]')).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      const inside = (b) => cuts.some((c) => b.left >= c.x && b.top >= c.y && b.right <= c.x + c.w && b.bottom <= c.y + c.h);
      return { masked, cuts: cuts.length, boxes: boxes.length, uncovered: boxes.filter((b) => !inside(b)).map((b) => [Math.round(b.left), Math.round(b.top)]) };
    });
    check(under.masked === 'url(#tp-wm)' && under.boxes >= 7 && under.uncovered.length === 0, `no world ring paints over the dials or the slots: each box is cut from the marks' mask (${JSON.stringify(under)})`);
    const r3 = await slot('sonar');
    check(r3.ink === 'amber' && r3.ring < r3.full, `the Sonar slot's ring runs amber while the marks last (${JSON.stringify(r3)})`);
    const so = await page.evaluate(() => { const r = document.querySelector('#lk-tplay .tp-slot[data-skill=sonar]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.click(so.x, so.y); await page.waitForTimeout(200);
    const p2 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.sonar.at);
    check(p2 === p1.log.at, 'a click on the Sonar slot while it runs does nothing (no second ping)');
    await page.waitForTimeout(6500);
    const p3 = await page.evaluate(() => ({ rim: document.querySelector('#lk-tplay .tp-sonar').dataset.rim, pinged: document.querySelector('#lk-tplay .tp-sonar').dataset.pinged, ping: document.querySelector('#lk-tplay .tp-sonar').hasAttribute('data-ping'), word: document.querySelector('#lk-tplay .tp-sonar .sw').textContent, marks: document.querySelector('#lk-tplay .tp-world').dataset.marks }));
    check(p3.rim === '0' && p3.pinged === '0' && !p3.ping && p3.marks === '0' && /^(SONAR|HIDDEN)$/.test(p3.word), `after 8 s the marks are gone, the dial is back at 160 m and says SONAR again (${JSON.stringify(p3)})`);
    check(errors.length === 0, `phase 3: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- skills v2: Pounce fires itself (the slap beside her back half; the leap at the end of a Dash at a boat ahead) ----
  for (const move of ['slap', 'leap']) {
    const SAVEP = { ...SAVE, _v: 3, xp: 70, ranks: { dash: 1, sonar: 1, lure: 1, nimble: 1, pounce: 0 }, trials: { sonar: 5, lure: 5, pounce: 5 } };
    const { ctx, page, errors } = await open(`${Q}&tessierpg=1`, SAVEP);
    const tag = `pounce ${move}`;
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden && window.__velia.tessie.sim.state.nose, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, `${tag}: you are her`);
    await page.waitForTimeout(2500);
    const w0 = await page.evaluate(() => window.__velia.tessiePlay.bounty.state().byType.sail.wrecked);
    if (move === 'slap') {
      // a busy-lake sailboat laid upright 4 m off her middle, along her body: the slap fires by itself, the tail lifts 0.6 s, then the swell
      const laid = await page.evaluate(() => {
        const V = window.__velia, L = V.busy.lake, n = V.tessie.sim.state.nose, c = V.tessie.sim.state.centre, live = L?.liveBoats ?? []; if (!live.length) return null;
        const id = live[0].id; L.lay(id, { x: c[0] + Math.cos(n.psi) * 4.5, z: c[1] + Math.sin(n.psi) * 4.5, heading: n.psi, speed: 1.5 }); return id;
      });
      await page.waitForTimeout(300);
      const s1 = await page.evaluate(() => { const st = window.__velia.tessiePlay.stats(), sl = document.querySelector('#lk-tplay .tp-slot[data-skill=pounce]'); return { p: st.log.pounce, fx: st.rpg.slapFx, ink: sl.dataset.ink, trials: window.__velia.tessiePlay.bounty.state().trials.pounce }; });
      check(s1.p?.move === 'slap' && s1.p.target === laid && s1.ink === 'amber' && s1.trials === 4, `${tag}: a boat beside her back half: the slap fires by itself, the slot amber, a free try spent (${JSON.stringify(s1)})`);
      await page.waitForTimeout(2600);
      if (process.env.TESSIE_POUNCE_SHOT) await page.screenshot({ path: `${process.env.TESSIE_POUNCE_SHOT}-slap.png` });
      const s2 = await page.evaluate((i) => { const V = window.__velia, st = V.tessiePlay.stats(), b = V.busy.lake.liveBoats.find((o) => o.id === i); return { slap: st.log.slap, knocked: !!b?.knock, wrecked: V.tessiePlay.bounty.state().byType.sail.wrecked, kinds: st.log.fx.pounce }; }, laid);
      check(!!s2.slap?.slap && Math.abs(s2.slap.slap.at - s2.slap.at - 0.6) < 0.15 && ['swell', 'slap', 'flick'].every((k) => s2.kinds.includes(k)), `${tag}: the tail lifts 0.6 s, then the slap and its swell (${JSON.stringify(s2.slap)})`);
      check(s2.knocked && s2.wrecked === w0 + 1, `${tag}: the boat 4 m off goes over, scored (${JSON.stringify({ knocked: s2.knocked, wrecked: s2.wrecked })})`);
    } else {
      // a busy-lake sailboat laid broadside 18 m ahead; a Dash at it: she leaps by itself and lands across it
      const laid = await page.evaluate(() => {
        const V = window.__velia, L = V.busy.lake, n = V.tessie.sim.state.nose, live = L?.liveBoats ?? []; if (!live.length) return null;
        const id = live[0].id; L.lay(id, { x: n.x + Math.sin(n.psi) * 19, z: n.z - Math.cos(n.psi) * 19, heading: n.psi + Math.PI / 2, speed: 1.2 }); return id;
      });
      await page.waitForTimeout(250);
      const cue = await page.evaluate(() => ({ cue: window.__velia.tessiePlay.stats().rpg.cue, arc: document.querySelector('#lk-tplay .tp-aim')?.hasAttribute('data-pounce'), amber: document.querySelector('#lk-tplay .tp-aim')?.hasAttribute('data-reach') }));
      check(cue.cue === laid && cue.arc && cue.amber, `${tag}: a leap lined up: the corners amber with a small arc (${JSON.stringify(cue)})`);
      await page.keyboard.press('ShiftLeft');
      let minK = 1, fall = null;
      for (let i = 0; i < 160 && !fall; i++) { const q = await page.evaluate(() => { const st = window.__velia.tessiePlay.stats(); return { k: st.rpg.slowK, fall: st.log.leap?.fall ?? null }; }); minK = Math.min(minK, q.k); fall = q.fall; if (!fall) await page.waitForTimeout(25); }
      if (process.env.TESSIE_POUNCE_SHOT) await page.screenshot({ path: `${process.env.TESSIE_POUNCE_SHOT}-leap.png` });
      await page.waitForTimeout(1200);
      const r2 = await page.evaluate((i) => { const V = window.__velia, st = V.tessiePlay.stats(), b = V.busy.lake.liveBoats.find((o) => o.id === i); return { p: st.log.pounce, leap: st.log.leap, knocked: !!b?.knock, wrecked: V.tessiePlay.bounty.state().byType.sail.wrecked, playK: V.tessie.playK }; }, laid);
      check(r2.p?.move === 'leap' && r2.leap?.target === laid && !!r2.leap.fall, `${tag}: the Dash at the boat ended in a leap (${JSON.stringify(r2.p)})`);
      check(r2.leap?.fall?.hit === laid && r2.knocked && r2.wrecked === w0 + 1, `${tag}: she lands across it: a knockdown, scored (${JSON.stringify({ fall: r2.leap?.fall, knocked: r2.knocked })})`);
      check(minK === 0.5 && r2.playK === 1, `${tag}: her clock 0.5x about the apex, then 1x (${minK})`);
    }
    // a press on Pounce's slot (5) never fires it; it cools for its own time
    const at0 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.pounce?.at);
    await page.keyboard.press('Digit5'); await page.waitForTimeout(250);
    check((await page.evaluate(() => window.__velia.tessiePlay.stats().log.pounce?.at)) === at0 && (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.pounce.phase)) !== 'ready', `${tag}: 5 does nothing; the slot cools`);
    check(errors.length === 0, `${tag}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- the cheat: ?tessiecheat=1, then the typed code ----
  {
    const SAVEC = { ...SAVE, _v: 3, xp: 30, ranks: { dash: 1, sonar: 1, lure: 0, nimble: 0, pounce: 0 }, trials: { sonar: 5, lure: 2, pounce: 0 } };
    const { ctx, page, errors } = await open(`${Q}&tessiecheat=1`, SAVEC);
    const raw0 = await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1'));
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden && window.__velia.tessie.sim.state.nose, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, 'cheat: you are her');
    const line = (src) => page.waitForFunction((re) => [...document.querySelectorAll('.lk-hint .row.in')].some((r) => new RegExp(re).test(r.textContent.trim())), src, { timeout: 8000 }).then(() => true, () => false);
    check(await line('Cheat on: every skill, no cooldown\\.'), 'cheat (?tessiecheat=1): the skipper\'s line says "Cheat on: every skill, no cooldown."');
    const ranks = () => page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => `${s.dataset.skill}:${s.classList.contains('locked') ? 'L' : s.querySelectorAll('.pp b.on').length}`).join());
    check((await ranks()) === 'dash:4,sonar:4,lure:4,nimble:4,pounce:4' && (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.cheat)), `cheat: every slot unlocked at rank 4 (${await ranks()})`);
    await page.keyboard.press('Digit2'); await page.waitForTimeout(600);
    const s1 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.sonar);
    await page.keyboard.press('Digit2'); await page.waitForTimeout(600);
    const s2 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.sonar);
    check(s1?.rank === 4 && s1.rangeM === 480 && s2?.at > s1.at, `cheat: the Sonar at rank 4 (480 m) pings again 0.6 s later, no cooldown (${s1?.at} -> ${s2?.at})`);
    await page.keyboard.press('ShiftLeft'); await page.waitForTimeout(3900);   // rank 4: a 3.6 s burst
    const d1 = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash);
    check(d1.phase === 'ready' && d1.count >= 1, `cheat: the Dash is ready the moment its burst ends (${JSON.stringify(d1)})`);
    check((await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1'))) === raw0, 'cheat: the save byte for byte as seeded');
    for (const k of ['KeyG', 'KeyR', 'KeyU', 'KeyF', 'KeyF']) await page.keyboard.press(k);
    check(await line('^Cheat off\\.$'), 'the code again: "Cheat off."');
    await page.waitForTimeout(400);
    check((await ranks()) === 'dash:1,sonar:1,lure:L,nimble:L,pounce:L' && !(await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.cheat)), `cheat off: the save's ranks back (${await ranks()})`);
    // the Boats tab's seen list may grow once the cheat is off (a boat passed close) and that write re-derives the seed's level and points (its level 4 does not match its XP): everything else stays as seeded
    const sansSeen = (raw) => { const j = JSON.parse(raw); return JSON.stringify([j.xp, j.ranks, j.trials, j.sets, j.byType.sail, j.byType.glass, j.byType.kayak]); };   // what the seed set, not the write's layout
    check(sansSeen(await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1'))) === sansSeen(raw0), 'cheat off: the save still as seeded (its XP, ranks, trials and rows)'); if (process.env.DBG) console.log('DBG', await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1')), raw0);
    check(errors.length === 0, `cheat: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(Q, SAVE2);
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(800);
    for (const k of ['KeyG', 'KeyR', 'KeyU', 'KeyF', 'KeyF']) await page.keyboard.press(k);
    await page.waitForTimeout(400);
    const c = await page.evaluate(() => ({ on: window.__velia.tessiePlay.stats().rpg.cheat, line: [...document.querySelectorAll('.lk-hint .row.in')].map((r) => r.textContent.trim()).join(' | '), as: window.__velia.tessiePlay.as }));
    check(c.on && /Cheat on: every skill, no cooldown\./.test(c.line) && c.as === 'tessie', `typed G R U F F while she is played: the cheat on, said on the skipper's line, still her (${JSON.stringify(c)})`);
    check(errors.length === 0, `typed code: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- the flag off: nothing of it ----
  {
    const { ctx, page, errors } = await open(`${Q}&tessierpg=0`, SAVE);
    await page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.show('tessie')); await page.waitForTimeout(500);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.lk-log [role=tab]')].map((t) => t.dataset.tab));
    check(!tabs.includes('bounty') && !tabs.includes('skills'), `flag off: no Tessie book (${tabs.join()})`);
    await closeLog(page);
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(600);
    const off = await page.evaluate(() => ({ level: !!document.querySelector('#lk-tplay .tp-lv'), doors: document.querySelectorAll('#lk-tplay [data-door]').length, pe: getComputedStyle(document.querySelector('#lk-tplay .tp-sonar')).pointerEvents, bounty: window.__velia.tessiePlay.bounty }));
    check(!off.level && off.doors === 0 && off.pe === 'none' && off.bounty === null, `flag off: no level badge, no door, no bounty (${JSON.stringify(off)})`);
    const four = await page.evaluate(() => ({ slots: [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => s.dataset.skill ?? `empty${s.dataset.slot}`), lv: document.querySelector('#lk-tplay .tp-slot[data-skill=dash] .lv')?.textContent, pips: document.querySelectorAll('#lk-tplay .tp-slot .pp').length, halo: document.querySelectorAll('#lk-tplay [data-halo]').length, lines: document.querySelectorAll('#lk-help dt').length }));
    check(four.slots.join() === 'dash,empty2,empty3,empty4' && four.lv === 'Lv 1' && four.pips === 0 && four.halo === 0 && four.lines === 6, `flag off: today's four slots, "Lv 1" on the dash, six legend lines (${JSON.stringify(four)})`);
    await page.keyboard.press('Digit2'); await page.keyboard.press('Digit3'); await page.keyboard.press('Digit4'); await page.waitForTimeout(1500);
    const off3 = await page.evaluate(() => ({ world: !!document.querySelector('#lk-tplay .tp-world'), rim: document.querySelectorAll('#lk-tplay .tp-sonar .rim line').length, lure: window.__velia.tessiePlay.stats().log.lure ?? null, sonar: window.__velia.tessiePlay.stats().log.sonar ?? null }));
    check(!off3.world && off3.rim === 0 && off3.lure === null && off3.sonar === null, `flag off: 2, 3 and 4 do nothing, no world marks (${JSON.stringify(off3)})`);
    check(errors.length === 0, `flag off: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- no flag: the RPG is on by default where she is playable ----
  {
    const { ctx, page, errors } = await open(Q, SAVE);
    await page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.show('tessie')); await page.waitForTimeout(500);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.lk-log [role=tab]')].map((t) => t.dataset.tab));
    check(tabs.includes('bounty'), `no flag: her book in the Logbook (${tabs.join()})`);
    await closeLog(page);
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(600);
    const on = await page.evaluate(() => ({ level: !!document.querySelector('#lk-tplay .tp-lv'), slots: [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => s.dataset.skill ?? 'empty'), bounty: !!window.__velia.tessiePlay.bounty }));
    check(on.level && on.bounty && on.slots.join() === 'dash,sonar,lure,nimble,pounce', `no flag: her level badge, the bounty, five slots (${JSON.stringify(on)})`);
    check(errors.length === 0, `no flag: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAIL` : 'all PASS');
process.exit(fails ? 1 : 0);
