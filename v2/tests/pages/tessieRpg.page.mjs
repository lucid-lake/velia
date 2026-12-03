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
//   the row clear of the dials and the legend at 1280, 1180 and 1100 px wide
//   a waiting point: once she is still the skipper's line says "Level 4: click the ▲ above a skill to grow it."; a slot press or its
//     number key only fires the skill, in or out of the line; a click on the ▲ above a skill spends the point (the pips, the unlock, its
//     legend line, the halo and the ▲ move on); Alt + a number spends the last point of a fresh level, and the halo and the ▲ go
//   the free trials: a locked skill with uses left shows its glyph at 60 % and the count (its legend line too); a press with no
//     behaviour spends none; a real use (a stub behaviour) spends one and at 0 the slot returns to the locked look
// Phase 3 (Lure and Sonar, v2/sim/tessieLure.js, tessieSonar.js): 2 fires the Lure (a busy-lake sailboat laid 90 m ahead of her,
//     crossing, turns toward her; the slot's ring amber then cooling; no ring on the water: ripples closing in, fish flicking toward
//     her, a dashed line flowing from the lured boat toward her); 3 pings (one thin pulse running out; the marks under the
//     hulls in the world; the SONAR dial rescaled to 300 m, a type-coded blip per marked boat at its true bearing and range, the half
//     ring and the rim labelled; the ring); a click on the Sonar slot while it cools does nothing
// The icons (the RTS pass): every slot's name under its tile (locked ones dimmed) at 1280, 1180 and 1100, the names apart; a
//     cooling slot's wipe over its tile
// The cheat (?tessiecheat=1, or G R U F F typed while she is played): "Cheat on: every skill, no cooldown." on the skipper's line,
//     every slot at rank 4, the Sonar pinging twice in a row, the Dash again the moment its burst ends; the save byte for byte as
//     seeded; the code again: "Cheat off.", the save's ranks back
// Phase 4 (Tail Surge, v2/sim/tessieSurge.js): 4 winds up 1.2 s (the slot amber), then the slap: a swell on her water (no drawn ring)
//     runs out to 40 m, a busy-lake sailboat laid 20 m abeam heels away from her; a click on the slot while it cools does nothing; in a
//     strong wind (?wind=4, the fleet out 25 s, then a gust laying one past 22°) a boat leaning past 20° moved 9 m off her just before the slap goes over (scored as wrecked)
// Phase 5 (Breach, v2/sim/tessieBreach.js): 5 held from 7 m down with a busy-lake sailboat laid 45 m ahead crossing her bow: the run at
//     6 m (the slot amber, a free trial spent), the corners on it turning amber; let go then: the arc, her play clock 0.5x about the apex
//     (?slowbreach=0: never), the eye eased back; her fall on its rail knocks it over (scored as wrecked); a press while it cools does nothing
// Evidence: TESSIE_RPG5_SHOT=<prefix> saves <prefix>-apex.png (the arc's apex).
// Evidence: TESSIE_RPG4_SHOT=<prefix> saves <prefix>-wave.png (0.9 s after the slap) and <prefix>-knock.png (the knockdown, 2.5 s after).
// Evidence: TESSIE_RPG3_SHOT=<prefix> saves <prefix>-lure.png (2.5 s after the lure) and <prefix>-sonar.png (1 s after the ping).
// TESSIE_RPG_SHOT=<png> saves the Tessie page as drawn; TESSIE_RPG2_SHOT=<prefix> saves her HUD during the level-up line
// at 1280 and 1180 (<prefix>-1280.png, <prefix>-1180.png). Run by `npm run test:pages:v2 -- tessieRpg`, or
// node v2/tests/pages/tessieRpg.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
// a seeded save: level 4 (52 XP: 45 at level 4, 60 to go to 5), Dash rank 2, so 2 points to spend
const SAVE = { _v: 1, xp: 52, level: 4, points: 2, ranks: { dash: 2, lure: 0, sonar: 0, surge: 0, breach: 0 }, sets: [],
  byType: { sail: { wrecked: 9, splashed: 0, first: '2026-11-24', deepestM: 9.4, unseen: 2, fastestS: null }, glass: { wrecked: 1, splashed: 0, first: '2026-11-25', deepestM: 3.2, unseen: 0, fastestS: null },
    kayak: { wrecked: 0, splashed: 3, first: '2026-11-25', deepestM: 0, unseen: 0, fastestS: null } } };
// phase 2: the same at _v 2 with the free trials: Lure 5 (tried in any order), Breach 1, Sonar and Surge used up
const SAVE2 = { ...SAVE, _v: 2, trials: { lure: 5, sonar: 0, surge: 0, breach: 1 } };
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
const xpbar = (page) => page.evaluate(() => { const g = document.querySelector('#lk-tplay .tp-lv'), b = g?.querySelector('.fl'), x = g?.querySelector('.bar'), bd = g?.querySelector('.bd'), s0 = document.querySelector('#lk-tplay .tp-slot[data-skill=dash]'), s4 = document.querySelector('#lk-tplay .tp-slot[data-skill=breach]');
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
    check(tabsT.join() === 'bounty,skills,places,corners,lake', `her book: Bounty · Skills, then the common sections (${tabsT.join()})`);
    const b = await tessieView(page);
    check(b?.section === 'bounty' && b.mark && b.lead === 'Level 4 · 52 / 70 XP · 2 points to spend', `the page: her mark and "Level 4 · 52 / 70 XP · 2 points to spend" (${JSON.stringify(b?.lead)})`);
    const em = b?.sets[0], sl = b?.sets[1];
    check(em && em.rows.map((r) => r.id).join() === 'halcyon,sail,glass,kayak,set' && /9 wrecked · deepest from 9\.4 m · 2 unseen · first 2026-11-24/.test(em.rows[1].g) && em.rows[0].g === 'not yet' && /^3 splashed/.test(em.rows[3].g)
      && em.rows[4].t === '◇ The set · 3 of 4' && /^Emerald Bay\s*3 of 4$/.test(em.label ?? ''),
      `phase 6: the bounty by set, Emerald Bay's rows and its set row (${JSON.stringify([em?.label, em?.rows.map((r) => `${r.t}: ${r.g}`)])})`);
    check(sl && sl.rows.map((r) => r.id).join() === 'paddle,still,kayak,runabout,jetski,set' && sl.rows[5].t === '◇ The set · 1 of 5', `South Lake's rows and its set row, on the facing page (${JSON.stringify(sl?.rows.map((r) => `${r.t}: ${r.g}`))})`);
    check(b?.fits, 'the rows fit their pages');
    if (process.env.TESSIE_RPG_SHOT) { await page.waitForTimeout(600); await page.screenshot({ path: process.env.TESSIE_RPG_SHOT }); }   // the bounty spread, as drawn
    await page.click('.lk-log [role=tab][data-tab=skills]'); await page.waitForTimeout(600);
    let k = await tessieView(page);
    check(k?.section === 'skills' && k.rows.map((r) => `${r.id}:${r.pips}/${r.of}:${r.press}`).join() === 'dash:2/4:true,lure:0/4:true,sonar:0/4:false,surge:0/4:false,breach:0/4:false',
      `the skill rows: five, four pips each, Dash at rank 2; Dash and Lure take a point, the rest wait their turn (${JSON.stringify(k?.rows.map((r) => `${r.id} ${r.pips} ${r.g}`))})`);
    await page.click('.lk-log .lb-r[data-row=sonar]'); await page.waitForTimeout(300);
    check((await saved(page)).ranks.sonar === 0, 'a press on a locked skill (Sonar before Lure) spends nothing');
    await page.click('.lk-log .lb-r[data-row=lure]'); await page.waitForTimeout(400);
    k = await tessieView(page);
    const s1 = await saved(page);
    check(s1.ranks.lure === 1 && s1.points === 1 && k.rows[1].pips === 1 && /1 point to spend/.test(k.lead) && k.rows[2].press, `a press on Lure unlocks it: a pip, one point left, Sonar next in line (${JSON.stringify({ ranks: s1.ranks, points: s1.points, lead: k.lead })})`);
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
    const keyRows = await page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-keys .kl')].map((k) => k.dataset.id));
    const legTxt = await page.evaluate(() => document.querySelector('#lk-tplay .tp-keys')?.textContent ?? '');
    check(keyRows.join() === 'swim,bite,updown,view,boat' && !/Tessie|Lv\b|Level/i.test(legTxt), `the key legend: no level line, no title, no skill rows (${keyRows.join()} | ${legTxt})`);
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
    check(sl.map((x) => x.id).join() === 'dash,lure,sonar,surge,breach' && sl[0].pips === 4 && sl[0].on === 2 && !sl[0].locked && sl.every((x) => !x.lv),
      `five slots in order; Dash rank 2: four pips, two filled; no "Lv" tag (${JSON.stringify(sl.map((x) => `${x.id}:${x.on}/${x.pips}`))})`);
    check(pip.w === 4 && pip.h === 4 && /0\.9\)$/.test(pip.fill ?? '') && /0\.28\)$/.test(pip.empty ?? ''), `a pip is 4 px: filled cream 90 %, empty outlined 28 % (${JSON.stringify(pip)})`);
    check([sl[2], sl[3]].every((x) => x.locked && x.pips === 0 && Math.abs(x.glyph - 0.25) < 0.01 && x.tries === null) && sl.slice(1).map((x) => x.key).join() === '2,3,4,5',
      `a locked skill with no trials: glyph at 25 %, no pips, its number key (${JSON.stringify(sl.slice(1))})`);
    check(sl[1].locked && sl[1].tries === '5' && sl[1].pips === 0 && Math.abs(sl[1].glyph - 0.6) < 0.01 && sl[4].tries === '1' && Math.abs(sl[4].glyph - 0.6) < 0.01,
      `a locked skill with free trials: glyph at 60 %, the uses left (Lure 5, Breach 1) (${JSON.stringify([sl[1], sl[4]])})`);
    check(sl.map((x) => x.halo).join() === 'true,true,false,false,false', `the halo on Dash and Lure, the slots a point can go to (${JSON.stringify(sl.map((x) => x.halo))})`);
    const chev = () => page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-grow')].filter((g) => !g.hidden && getComputedStyle(g).display !== 'none').map((g) => g.dataset.grow));
    const c00 = await chev();
    const gb = await page.evaluate(() => { const g = document.querySelector('#lk-tplay .tp-grow[data-grow=lure]'), s = document.querySelector('#lk-tplay .tp-slot[data-skill=lure]'), a = getComputedStyle(g, '::after'), r = g.getBoundingClientRect(), t = s.getBoundingClientRect(); return { label: g.getAttribute('aria-label'), w: r.width + 2 * Math.abs(parseFloat(a.top)), above: r.bottom <= t.top, mid: Math.abs(r.x + r.width / 2 - (t.x + t.width / 2)) < 2 }; });
    check(c00.join() === 'dash,lure' && gb.label === 'Grow Lure' && gb.above && gb.mid, `a ▲ above Dash and Lure only, labelled "Grow Lure", centred above its slot (${JSON.stringify({ c00, gb })})`);
    const lines0 = await page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-keys .kl')].filter((k) => getComputedStyle(k).display !== 'none').map((k) => k.dataset.id));
    check(lines0.join() === 'swim,bite,updown,view,boat', `the legend: only the keys the slots don't show, no level, no skill or number-key lines (${lines0.join()})`);
    // a press with no behaviour yet (Breach until its phase): nothing happens, no trial spent
    const open0 = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.open);
    await page.keyboard.press('Digit5'); await page.waitForTimeout(250);
    check(!open0 && (await saved(page)).trials.breach === 1 && (await slots())[4].tries === '1', 'a trial press with no behaviour spends nothing');
    // the row clear of the dials and the legend at three widths
    const clear = () => page.evaluate(() => {
      const R = (e) => e && !e.hidden && getComputedStyle(e).display !== 'none' ? e.getBoundingClientRect() : null;
      const rs = [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot, #lk-tplay .tp-skills .tp-slot .nm, #lk-tplay .tp-skills .tp-slot .kn')].map(R).filter(Boolean);
      const row = { l: Math.min(...rs.map((r) => r.left)), r: Math.max(...rs.map((r) => r.right)), t: Math.min(...rs.map((r) => r.top)), b: Math.max(...rs.map((r) => r.bottom)) };
      const hit = (a) => a && !(a.right <= row.l || a.left >= row.r || a.bottom <= row.t || a.top >= row.b);
      const dial = R(document.querySelector('#lk-tplay .tp-dial')), sonar = R(document.querySelector('#lk-tplay .tp-sonar')), leg = R(document.querySelector('#lk-tplay .tp-keys'));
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
      check(c.ok && c.legend, `${w} px: the five slots clear of DEPTH, SONAR and the legend (${JSON.stringify(c)})`);
      const nm = await names();
      const apart = nm.every((x, i) => i === 0 || x.l >= nm[i - 1].r + 2);
      check(nm.map((x) => x.t).join() === 'DASH,LURE,SONAR,SURGE,BREACH' && nm.every((x) => x.shown && x.under && x.px >= 11 && x.b <= 720) && apart,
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
    check(pr === c0 + 1 && sv.points === 2 && sv.ranks.dash === 2 && sv.ranks.lure === 0, `1 during the line dashes and spends nothing (${JSON.stringify({ count: [c0, pr], points: sv.points, ranks: sv.ranks })})`);
    // the ▲ above Lure spends a point on it
    await page.click('#lk-tplay .tp-grow[data-grow=lure]'); await page.waitForTimeout(500);
    sv = await saved(page); sl = await slots();
    const pts1 = (await xpbar(page)).points;
    check(pts1 === '1', `the badge's count follows the spent point: 2 → ${pts1}`);
    const lureLine = await page.evaluate(() => { const k = document.querySelector('#lk-tplay .tp-keys .kl[data-id=lure]'); return k ? getComputedStyle(k).display !== 'none' && k.textContent : null; });
    const c1 = (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash.count));
    check(sv.ranks.lure === 1 && sv.points === 1 && !sl[1].locked && sl[1].on === 1 && sl[1].pips === 4 && lureLine === null && c1 === pr,
      `the ▲ on Lure unlocks it (a pip; no legend line), one point left, no skill fired (${JSON.stringify({ ranks: sv.ranks, points: sv.points, lure: sl[1], lureLine })})`);
    check(sl.map((x) => x.halo).join() === 'true,true,true,false,false' && (await chev()).join() === 'dash,lure,sonar', `the halo and the ▲ move on: Dash, Lure and now Sonar (${JSON.stringify({ halo: sl.map((x) => x.halo), chev: await chev() })})`);
    // after the line: a press is the skill's own
    await page.waitForFunction(() => !window.__velia.tessiePlay.stats().rpg?.open, null, { timeout: 12000 }).catch(() => {});
    await page.waitForFunction(() => window.__velia.tessiePlay.stats().rpg.dash.phase === 'ready', null, { timeout: 30000 }).catch(() => {});   // the dash pressed in the line is cooling
    const d0 = (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash.count));
    await page.keyboard.press('Digit1'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg);
    sv = await saved(page);
    check(after.dash.count === d0 + 1 && sv.ranks.dash === 2 && sv.points === 1 && after.halo.join() === 'dash,lure,sonar', `1 after the line dashes; the point still waits, the halo stays (${JSON.stringify({ count: [d0, after.dash.count], ranks: sv.ranks, halo: after.halo })})`);
    await page.keyboard.press('Digit2'); await page.waitForTimeout(200);
    const lu = await page.evaluate(() => ({ lure: window.__velia.tessiePlay.stats().log.lure ?? null, phase: window.__velia.tessiePlay.stats().rpg.lure.phase }));
    check(!!lu.lure && lu.lure.rank === 1 && lu.phase === 'active' && (await saved(page)).ranks.lure === 1, `2 on the unlocked Lure, after the line: the Lure fires at rank 1 (${JSON.stringify(lu)})`);
    // a fresh level's line: a click on the Sonar slot only fires it (nothing, it is locked); Alt + 3 spends the last point
    await page.waitForTimeout(2200);
    await page.evaluate(() => window.__velia.tessiePlay.levelUp.levelUp());
    const up2 = await page.waitForFunction(() => window.__velia.tessiePlay.stats().rpg?.open, null, { timeout: 30000 }).then(() => true, () => false);
    const so = await page.evaluate(() => { const r = document.querySelector('#lk-tplay .tp-slot[data-skill=sonar]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.click(so.x, so.y); await page.waitForTimeout(400);
    sv = await saved(page);
    check(up2 && sv.ranks.sonar === 0 && sv.points === 1, `a click on the glowing Sonar slot spends nothing (${JSON.stringify({ up2, ranks: sv.ranks, points: sv.points })})`);
    await page.keyboard.down('Alt'); await page.keyboard.press('Digit3'); await page.keyboard.up('Alt'); await page.waitForTimeout(500);
    sv = await saved(page); sl = await slots();
    const st2 = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg);
    check(sv.ranks.sonar === 1 && sv.points === 0 && sl.every((x) => !x.halo) && (await chev()).length === 0 && !st2.open && st2.halo.length === 0, `Alt + 3 unlocks Sonar; no point left, no halo, no ▲ (${JSON.stringify({ ranks: sv.ranks, points: sv.points, halo: sl.map((x) => x.halo), chev: await chev() })})`);
    // a real use (a stub behaviour, as phases 3–5 will register theirs): the last free Breach spent; the slot locked again
    await page.evaluate(() => { window.__velia.tessiePlay.skillRun.breach = (rank) => rank === 1; });
    await page.keyboard.press('Digit5'); await page.waitForTimeout(400);
    sl = await slots(); sv = await saved(page);
    const brLine = await page.evaluate(() => { const k = document.querySelector('#lk-tplay .tp-keys .kl[data-id=breach]'); return k ? getComputedStyle(k).display !== 'none' : null; });
    await page.keyboard.press('Digit5'); await page.waitForTimeout(250);
    const sv2 = await saved(page);
    check(sv.trials.breach === 0 && sv.ranks.breach === 0 && sl[4].locked && sl[4].tries === null && Math.abs(sl[4].glyph - 0.25) < 0.01 && brLine === null && sv2.trials.breach === 0,
      `a real trial use spends the last one: the locked look again, never below 0 (${JSON.stringify({ trials: sv.trials, breach: sl[4], brLine })})`);
    check(errors.length === 0, `phase 2: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- phase 3: Lure and Sonar ----
  {
    const SAVE3 = { ...SAVE, _v: 2, xp: 30, ranks: { dash: 1, lure: 1, sonar: 1, surge: 0, breach: 0 }, trials: { lure: 5, sonar: 5, surge: 5, breach: 5 } };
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
    const off0 = await offNow(laid);
    await page.keyboard.press('Digit2'); await page.waitForTimeout(700);
    const l1 = await page.evaluate(() => { const w = document.querySelector('#lk-tplay .tp-world'), V = window.__velia; return { lure: V.tessiePlay.stats().log.lure, fx: V.tessiePlay.stats().log.fx.lure, inward: V.tessie.sim.state.water.skill.filter((s) => s[3] === 2).length, ring: !!w.querySelector('.lr, .sr'), lines: [...w.querySelectorAll('.lu')].filter((e) => e.getAttribute('visibility') === 'visible').length, lured: +(w.dataset.lured ?? 0), world: getComputedStyle(w).display !== 'none' }; });
    const r1 = await slot('lure');
    check(!!laid && l1.lure?.ids.includes(laid) && l1.lure.rangeM === 120 && l1.lure.curiousS === 12, `2 fires the Lure: the boat 90 m off is lured, 120 m, 12 s (${JSON.stringify(l1.lure)})`);
    check(l1.world && !l1.ring && l1.inward >= 1 && ['flick', 'hop', 'inward', 'shimmer'].every((k) => l1.fx.includes(k)), `the lure on the water: no drawn ring; ripples closing in, fish and a shimmer (${JSON.stringify({ ...l1, lure: undefined })})`);
    check(l1.lines >= 1 && l1.lines === l1.lured, `a dashed line flows from the lured boat toward her (${l1.lines})`);
    check(r1.ink === 'amber' && r1.shown, `the Lure slot's ring runs amber (${JSON.stringify(r1)})`);
    await page.waitForTimeout(2350);
    if (process.env.TESSIE_RPG3_SHOT) await page.screenshot({ path: `${process.env.TESSIE_RPG3_SHOT}-lure.png` });
    const off2 = await offNow(laid), r2 = await slot('lure');
    check(off0 != null && off2 != null && off2 < off0 - 5, `the lured boat turned toward her within 2.5 s (${off0?.toFixed(0)}° → ${off2?.toFixed(0)}° off its bow)`);
    check(r2.ink === 'cool' && r2.ring < r2.full * 0.3, `then the ring cools, refilling (${JSON.stringify(r2)})`);
    const wipe = await page.evaluate(() => { const c = document.querySelector('#lk-tplay .tp-slot[data-skill=lure] .cd'); return { d: c?.getAttribute('d') ?? '', shown: !!c && getComputedStyle(c).display !== 'none' }; });
    check(wipe.shown && /^M32 32L/.test(wipe.d), `and a wipe over the Lure's tile while it cools (${wipe.d.slice(0, 30)})`);
    // the Sonar: 3 pings; its rings under the hulls, the rim, the word
    await page.keyboard.press('Digit3'); await page.waitForTimeout(250);
    const pl = await page.evaluate(() => { const w = document.querySelector('#lk-tplay .tp-world'); return { pulse: +(w.dataset.pulse || 0), sp: w.querySelector('.sp').getAttribute('visibility'), waves: window.__velia.tessie.sim.state.water.skill.length }; });
    check(pl.pulse > 0 && pl.pulse < 300 && pl.sp === 'visible', `3 sends one thin pulse running out (${pl.pulse} m at 0.25 s)`);
    await page.waitForTimeout(750);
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
        word: so.querySelector('.sw').textContent, marks: +(w.dataset.marks ?? 0), shown: [...w.querySelectorAll('.mk')].filter((e) => e.getAttribute('visibility') === 'visible').length };
    });
    if (process.env.TESSIE_RPG3_SHOT) await page.screenshot({ path: `${process.env.TESSIE_RPG3_SHOT}-sonar.png` });
    const n3 = p1.log?.ids.length ?? 0;
    check(n3 >= 1 && p1.log.rangeM === 300 && p1.log.markS === 8, `3 pings: ${n3} boats within 300 m marked for 8 s (${JSON.stringify(p1.log)})`);
    check(p1.blips + p1.ticks === Math.min(n3, 16) && p1.pinged === p1.blips && p1.rim === p1.ticks && p1.lit === p1.blips + p1.ticks && p1.plain === 0,
      `the SONAR dial shows the ping: a blip per marked boat, all lit 1 s on, the 160 m blips gone (${p1.blips} blips + ${p1.ticks} rim ticks of ${n3})`);
    check(p1.off.length >= 1 && p1.off.every((o) => o.px < 2.5 && o.shape === 'tri'), `each sailboat's blip at its true bearing and range on the 300 m scale, a triangle (${JSON.stringify(p1.off)})`);
    check(p1.prShown && p1.lab.join() === '150,300 m', `the dial's half ring and rim labelled (${p1.lab.join()})`);
    check(p1.hmShown && p1.gap >= 10, `her own mark at the dial's centre and a heading tick at the rim; no two blips closer than 10 px (closest ${p1.gap})`);
    check(/^(300 M|HIDDEN)$/.test(p1.word), `the dial's word reads the ping's range (${p1.word})`);
    check(p1.marks >= 1 && p1.shown === p1.marks, `the marks in the world: a ring under each hull in view (${p1.marks} drawn)`);
    // the marks are world: every HUD box (each legend line, the two dials, the slots) lies inside a cut of the marks' mask
    const under = await page.evaluate(() => {
      const cuts = [...document.querySelectorAll('#lk-tplay .tp-world .cut rect')].map((r) => ({ x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') }));
      const masked = document.querySelector('#lk-tplay .tp-world .mk')?.closest('[mask]')?.getAttribute('mask');
      const boxes = [...document.querySelectorAll('#lk-tplay .tp-keys .kl, #lk-tplay .tp-sonar, #lk-tplay .tp-dial, #lk-tplay .tp-skills .tp-slot')].filter((e) => getComputedStyle(e).display !== 'none' && !e.closest('[hidden]')).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      const inside = (b) => cuts.some((c) => b.left >= c.x && b.top >= c.y && b.right <= c.x + c.w && b.bottom <= c.y + c.h);
      return { masked, cuts: cuts.length, boxes: boxes.length, uncovered: boxes.filter((b) => !inside(b)).map((b) => [Math.round(b.left), Math.round(b.top)]) };
    });
    check(under.masked === 'url(#tp-wm)' && under.boxes >= 10 && under.uncovered.length === 0, `no world ring paints over the legend, the dials or the slots: each box is cut from the marks' mask (${JSON.stringify(under)})`);
    const r3 = await slot('sonar');
    check(r3.ink === 'amber' && r3.ring < r3.full, `the Sonar slot's ring runs amber while the marks last (${JSON.stringify(r3)})`);
    const so = await page.evaluate(() => { const r = document.querySelector('#lk-tplay .tp-slot[data-skill=sonar]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.click(so.x, so.y); await page.waitForTimeout(200);
    const p2 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.sonar.at);
    check(p2 === p1.log.at, 'a click on the Sonar slot while it runs does nothing (no second ping)');
    await page.waitForTimeout(7500);
    const p3 = await page.evaluate(() => ({ rim: document.querySelector('#lk-tplay .tp-sonar').dataset.rim, pinged: document.querySelector('#lk-tplay .tp-sonar').dataset.pinged, ping: document.querySelector('#lk-tplay .tp-sonar').hasAttribute('data-ping'), word: document.querySelector('#lk-tplay .tp-sonar .sw').textContent, marks: document.querySelector('#lk-tplay .tp-world').dataset.marks }));
    check(p3.rim === '0' && p3.pinged === '0' && !p3.ping && p3.marks === '0' && /^(SONAR|HIDDEN)$/.test(p3.word), `after 8 s the marks are gone, the dial is back at 160 m and says SONAR again (${JSON.stringify(p3)})`);
    check(errors.length === 0, `phase 3: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- phase 4: Tail Surge ----
  for (const strong of [false, true]) {
    const SAVE4 = { ...SAVE, _v: 2, xp: 52, ranks: { dash: 1, lure: 1, sonar: 1, surge: 1, breach: 0 }, trials: { lure: 5, sonar: 5, surge: 5, breach: 5 } };
    const { ctx, page, errors } = await open(`${strong ? Q.replace('wind=3', 'wind=4') : Q}&tessierpg=1`, SAVE4);
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden && window.__velia.tessie.sim.state.nose, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, `phase 4${strong ? ' (strong wind)' : ''}: you are her`);
    await page.waitForTimeout(2500);
    const tag = strong ? 'strong wind' : 'phase 4';
    if (!strong) {
      // a busy-lake sailboat laid 20 m off her middle, 35° off her bow (in the camera's view), on her heading (she is at the surface)
      const laid = await page.evaluate(() => {
        const V = window.__velia, L = V.busy.lake, n = V.tessie.sim.state.nose, c = V.tessie.sim.state.centre, live = L?.liveBoats ?? []; if (!live.length) return null;
        const a = n.psi + 35 * Math.PI / 180, id = live[0].id; L.lay(id, { x: c[0] + Math.sin(a) * 20, z: c[1] - Math.cos(a) * 20, heading: n.psi, speed: 1.5 }); return id;
      });
      await page.waitForTimeout(400);
      const heel0 = await page.evaluate((i) => Math.abs(window.__velia.busy.lake.liveBoats.find((o) => o.id === i)?.phys.state.heel ?? 0) * 180 / Math.PI, laid);
      await page.keyboard.press('Digit4'); await page.waitForTimeout(400);
      const w1 = await page.evaluate(() => { const st = window.__velia.tessiePlay.stats(), s = document.querySelector('#lk-tplay .tp-slot[data-skill=surge]'); return { surge: st.log.surge, fx: st.rpg.surgeFx, ink: s.dataset.ink, ring: !!document.querySelector('#lk-tplay .tp-world .sr, #lk-tplay .tp-world .lr'), swell: (window.__velia.tessie.sim.state.water.skill ?? []).filter((x) => x[3] === 1).length }; });
      check(w1.surge?.rank === 1 && w1.surge.ringM === 40 && w1.fx?.phase === 'windup' && !w1.surge.slap, `4 winds up: rank 1, 40 m, no slap yet at 0.4 s (${JSON.stringify(w1)})`);
      check(w1.ink === 'amber' && !w1.ring && w1.swell === 0, `the Surge slot runs amber; no swell before the slap, no drawn ring at all (${JSON.stringify({ ink: w1.ink, ring: w1.ring, swell: w1.swell })})`);
      await page.waitForTimeout(1700);
      if (process.env.TESSIE_RPG4_SHOT) await page.screenshot({ path: `${process.env.TESSIE_RPG4_SHOT}-wave.png` });
      const w2 = await page.evaluate((i) => { const st = window.__velia.tessiePlay.stats(), w = document.querySelector('#lk-tplay .tp-world'), sk = window.__velia.tessie.sim.state.water.skill ?? []; return { slap: st.log.surge.slap, swell: sk.filter((x) => x[3] === 1).length, extent: window.__velia.tessie.stats().render.extent, kinds: st.log.fx.surge, r: +(w.dataset.surge || 0), heel: Math.abs(window.__velia.busy.lake.liveBoats.find((o) => o.id === i)?.phys.state.heel ?? 0) * 180 / Math.PI }; }, laid);
      const h = w2.slap?.heels.find((x) => x.id === laid);
      // the boat's peak heel over the 2 s after this (the wave reaches it at its distance / 20 m/s)
      // and the ring's radius as it runs (read 2.1 s after the press it is only about 0.9 s into its 2 s run: about 18 m; it reaches
      // 40 m at 2 s, then fades); each read also checks the drawn ring against the wave's own clock (ringM / waveS = 20 m/s)
      const ringAt = () => page.evaluate(() => { const w = document.querySelector('#lk-tplay .tp-world'), fx = window.__velia.tessiePlay.stats().rpg.surgeFx; return { r: w.dataset.surge === '' || w.dataset.surge == null ? null : +w.dataset.surge, t: fx?.phase === 'wave' ? fx.t : null }; });
      const ring = { max: w2.r, off: [] };
      const ringRead = (q) => { if (q.r == null) return; ring.max = Math.max(ring.max, q.r); if (q.t != null) { const want = 40 * Math.min(1, Math.max(0, q.t - 1.2) / 2); if (Math.abs(q.r - want) > 3) ring.off.push([q.t, q.r]); } };
      for (let i = 0; i < 20; i++) { w2.heel = Math.max(w2.heel, await page.evaluate((id) => Math.abs(window.__velia.busy.lake.liveBoats.find((o) => o.id === id)?.phys.state.heel ?? 0) * 180 / Math.PI, laid)); ringRead(await ringAt()); await page.waitForTimeout(100); }
      for (let i = 0; i < 30 && ring.max < 40; i++) { const q = await ringAt(); if (q.r == null) break; ringRead(q); await page.waitForTimeout(100); }
      check(!!w2.slap && Math.abs(w2.slap.at - w1.surge.at - 1.2) < 0.15, `the slap 1.2 s after the press (${JSON.stringify(w2.slap && { at: w2.slap.at, press: w1.surge.at })})`);
      check(w2.swell === 1 && w2.extent > 64 && w2.r > 0 && ring.max === 40 && !ring.off.length && ['swell', 'crest', 'slap'].every((k) => w2.kinds.includes(k)), `the swell on her water (her map ${Math.round(w2.extent)} m wide), spume off its crest, running out to 40 m at 20 m/s (${w2.r} m at the first read, ${ring.max} m at most; off its clock: ${JSON.stringify(ring.off)}; ${w2.kinds})`);
      check(!!h && h.heelDeg > 15 && Math.abs(w2.heel - h.heelDeg) < 4 && w2.heel > heel0 + 8, `the boat ${h?.d} m off heels away from her (${heel0.toFixed(0)}° → ${w2.heel.toFixed(0)}°, the wave's ${h?.heelDeg}°)`);
      const so = await page.evaluate(() => { const r = document.querySelector('#lk-tplay .tp-slot[data-skill=surge]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await page.mouse.click(so.x, so.y); await page.waitForTimeout(200);
      const again = await page.evaluate(() => window.__velia.tessiePlay.stats().log.surge.at);
      check(again === w1.surge.at, 'a click on the Surge slot while it cools does nothing (no second slap)');
    } else {
      // the boat leaning most (about 20° in 21 kn, once the fleet has sailed 25 s) moved 9 m off her middle, 30° off her bow, in the
      // wind-up's last 0.5 s (kept there, its heel kept, the most-heeled re-picked each 50 ms); a slap that finds no boat past 20° is
      // tried again after the 30 s cooldown (up to four slaps: the gusts come and go)
      await page.waitForTimeout(25000);
      let mv = null, k = null;
      for (let tries = 0; tries < 4; tries++) {
        if (tries) await page.waitForTimeout(29000);
        await page.waitForFunction(() => (window.__velia.busy.lake?.liveBoats ?? []).some((b) => !b.knock && Math.abs(b.phys.state.heel) > 21 * Math.PI / 180), null, { timeout: 30000, polling: 50 }).catch(() => {});
        const at0 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.surge?.at ?? null);
        await page.keyboard.press('Digit4'); await page.waitForTimeout(700);
        for (let i = 0; i < 12; i++) {
          const m = await page.evaluate(() => {
            const V = window.__velia, st = V.tessiePlay.stats(); if (st.log.surge?.slap) return null;   // slapped: leave it be
            const c = V.tessie.sim.state.centre, n = V.tessie.sim.state.nose, live = (V.busy.lake?.liveBoats ?? []).filter((b) => !b.knock);
            const b = live.sort((p, q) => Math.abs(q.phys.state.heel) - Math.abs(p.phys.state.heel))[0]; if (!b) return null;
            const q = b.phys.state, a = n.psi + 30 * Math.PI / 180; q.x = c[0] + Math.sin(a) * 9; q.z = c[1] - Math.cos(a) * 9;
            return { id: b.id, lean: +(q.heel * 180 / Math.PI).toFixed(1) };
          });
          if (!m) break; mv = m; await page.waitForTimeout(50);
        }
        await page.waitForTimeout(2600);
        k = await page.evaluate((i) => { const V = window.__velia, st = V.tessiePlay.stats(), b = V.busy.lake.liveBoats.find((o) => o.id === i); return { at: st.log.surge?.at, slap: st.log.surge?.slap, capsized: !!b?.knock?.capsized, wrecked: V.tessiePlay.bounty.state().byType.sail.wrecked }; }, mv?.id);
        if (k.at === at0) continue;   // (no new press: the cooldown)
        if (k.slap?.knock) break;
      }
      if (process.env.TESSIE_RPG4_SHOT) await page.screenshot({ path: `${process.env.TESSIE_RPG4_SHOT}-knock.png` });
      // the rule as the slap saw it (its lean then: a gust comes and goes in the 0.15 s after the move)
      const lean = k.slap?.knock?.lean ?? k.slap?.heels.find((x) => x.id === mv?.id)?.lean;
      if (k.slap?.knock) check(k.slap.knock.id === mv.id && k.slap.over.includes(mv.id) && k.capsized && k.wrecked === 10, `strong wind: the boat leaning ${lean}° 9 m off goes over and is scored (${JSON.stringify({ knock: k.slap?.knock, over: k.slap?.over, capsized: k.capsized, wrecked: k.wrecked })})`);
      else check(!!mv && Math.abs(lean) <= 20 && !k.capsized, `strong wind: the boat leaning only ${lean}° at the slap (not past 20°) only heels (${JSON.stringify(k.slap?.heels)})`);
    }
    check(errors.length === 0, `${tag}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- phase 5: Breach ----
  for (const slow of [true, false]) {
    const SAVE5 = { ...SAVE, _v: 2, xp: 52, ranks: { dash: 1, lure: 1, sonar: 1, surge: 1, breach: 0 }, trials: { lure: 5, sonar: 5, surge: 5, breach: 5 } };
    const { ctx, page, errors } = await open(`${Q}&tessierpg=1${slow ? '' : '&slowbreach=0'}`, SAVE5);
    const tag = slow ? 'phase 5' : 'phase 5 (?slowbreach=0)';
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden && window.__velia.tessie.sim.state.nose, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, `${tag}: you are her`);
    await page.waitForTimeout(2000);
    // 7 m down (the boats see her at 15 m there), then a busy-lake sailboat laid 45 m ahead, crossing her bow
    await page.evaluate(() => window.__velia.tessiePlay.pin({ nose: 7 }));
    await page.waitForFunction(() => window.__velia.tessiePlay.ctl.state.nose > 6, null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => window.__velia.tessiePlay.pin(null));
    const laid = await page.evaluate(() => {
      const V = window.__velia, L = V.busy.lake, n = V.tessie.sim.state.nose, live = L?.liveBoats ?? []; if (!live.length) return null;
      const id = live[0].id; L.lay(id, { x: n.x + Math.sin(n.psi) * 45, z: n.z - Math.cos(n.psi) * 45, heading: n.psi + 2.1, speed: 2.5 }); return id;
    });
    await page.waitForTimeout(200);
    const w0 = await page.evaluate(() => window.__velia.tessiePlay.bounty.state().byType.sail.wrecked);
    await page.keyboard.down('Digit5'); await page.waitForTimeout(500);
    const r1 = await page.evaluate(() => { const st = window.__velia.tessiePlay.stats(), s = document.querySelector('#lk-tplay .tp-slot[data-skill=breach]'); return { b: st.log.breach, fx: st.rpg.breachFx, ink: s?.dataset.ink, trials: window.__velia.tessiePlay.bounty.state().trials.breach }; });
    check(r1.fx?.phase === 'run' && r1.b?.target === laid && r1.trials === 4 && r1.ink === 'amber', `${tag}: 5 held: the run at the laid boat, the slot amber, a free trial spent (${JSON.stringify({ fx: r1.fx, target: r1.b?.target, laid, trials: r1.trials, ink: r1.ink })})`);
    // held until the corners turn amber (a release now lands the arc on it), then let go. The release is made in the page on the
    // frame the corners turn amber (raf polling, the slot's own release as the key-up calls it): a key-up sent from here arrives a
    // round trip later, and under load that is a second or more of game time, long enough for the crew to see the run-up within
    // 25 m and bear away (the game's rule: she then lands where the boat was). The key-up itself follows and changes nothing.
    const amber = await page.waitForFunction(() => {
      const P = window.__velia.tessiePlay, fx = P.stats().rpg.breachFx;
      if (!fx?.near || !document.querySelector('#lk-tplay .tp-aim')?.hasAttribute('data-reach')) return false;
      return { released: P.releaseSlot('breach'), phase: fx.phase };
    }, null, { timeout: 8000, polling: 'raf' }).then((h) => h.jsonValue(), () => null);
    await page.keyboard.up('Digit5');
    check(!!amber?.released, `${tag}: the corners on the boat turn amber before the release (${JSON.stringify(amber)})`);
    let minK = 1, slowMs = 0, eyeMax = 0, shot = false, t0 = Date.now(), last = t0;
    for (let i = 0; i < 160; i++) {
      const s = await page.evaluate(() => { const V = window.__velia, st = V.tessiePlay.stats(), n = V.tessie.sim.state.nose, e = st.eye; return { k: st.rpg.slowK, fall: st.log.breach?.fall ?? null, phase: st.rpg.breachFx?.phase, d: e && n ? Math.hypot(e[0] - n.x, e[2] - n.z) : 0 }; });
      const now = Date.now(); if (s.k < 1) slowMs += now - last; last = now;
      minK = Math.min(minK, s.k); eyeMax = Math.max(eyeMax, s.d);
      if (s.k < 1 && !shot && process.env.TESSIE_RPG5_SHOT) { shot = true; await page.screenshot({ path: `${process.env.TESSIE_RPG5_SHOT}-apex.png` }); }
      if (s.fall) break;
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(1500);
    const r2 = await page.evaluate((i) => { const V = window.__velia, st = V.tessiePlay.stats(), b = V.busy.lake.liveBoats.find((o) => o.id === i); return { b: st.log.breach, knocked: !!b?.knock, wrecked: V.tessiePlay.bounty.state().byType.sail.wrecked, playK: V.tessie.playK }; }, laid);
    check(r2.b?.launch?.why === 'release' && !!r2.b.fall, `${tag}: let go: the arc and her fall (${JSON.stringify(r2.b?.launch)})`);
    check(r2.b?.fall?.hit === laid && r2.knocked && r2.wrecked === w0 + 1, `${tag}: her fall on its rail knocks it over, scored (${JSON.stringify({ fall: r2.b?.fall, knocked: r2.knocked, wrecked: r2.wrecked })})`);
    if (slow) check(minK === 0.5 && slowMs > 300 && slowMs < 2500, `${tag}: her clock 0.5x about the apex (${slowMs} ms of samples at ${minK})`);
    else check(minK === 1, `${tag}: no slow clock under ?slowbreach=0 (${minK})`);
    check(r2.playK === 1, `${tag}: her clock back to 1x after the fall`);
    check(eyeMax > 14, `${tag}: the eye eased back from her (${eyeMax.toFixed(1)} m)`);
    await page.keyboard.down('Digit5'); await page.waitForTimeout(200); await page.keyboard.up('Digit5');
    const again = await page.evaluate(() => window.__velia.tessiePlay.stats().log.breach.at);
    check(again === r1.b.at, `${tag}: 5 while it cools does nothing`);
    check(errors.length === 0, `${tag}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- the cheat: ?tessiecheat=1, then the typed code ----
  {
    const SAVEC = { ...SAVE, _v: 2, xp: 30, ranks: { dash: 1, lure: 1, sonar: 0, surge: 0, breach: 0 }, trials: { lure: 5, sonar: 2, surge: 0, breach: 5 } };
    const { ctx, page, errors } = await open(`${Q}&tessiecheat=1`, SAVEC);
    const raw0 = await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1'));
    await page.evaluate(() => window.__velia.tessiePlay.become('menu'));
    const inT = await page.waitForFunction(() => window.__velia.tessiePlay?.as === 'tessie' && !document.querySelector('#lk-tplay .tp-sonar')?.hidden && window.__velia.tessie.sim.state.nose, null, { timeout: 30000 }).then(() => true, () => false);
    check(inT, 'cheat: you are her');
    const line = (src) => page.waitForFunction((re) => [...document.querySelectorAll('.lk-hint .row.in')].some((r) => new RegExp(re).test(r.textContent.trim())), src, { timeout: 8000 }).then(() => true, () => false);
    check(await line('Cheat on: every skill, no cooldown\\.'), 'cheat (?tessiecheat=1): the skipper\'s line says "Cheat on: every skill, no cooldown."');
    const ranks = () => page.evaluate(() => [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => `${s.dataset.skill}:${s.classList.contains('locked') ? 'L' : s.querySelectorAll('.pp b.on').length}`).join());
    check((await ranks()) === 'dash:4,lure:4,sonar:4,surge:4,breach:4' && (await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.cheat)), `cheat: every slot unlocked at rank 4 (${await ranks()})`);
    await page.keyboard.press('Digit3'); await page.waitForTimeout(600);
    const s1 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.sonar);
    await page.keyboard.press('Digit3'); await page.waitForTimeout(600);
    const s2 = await page.evaluate(() => window.__velia.tessiePlay.stats().log.sonar);
    check(s1?.rank === 4 && s1.rangeM === 480 && s2?.at > s1.at, `cheat: the Sonar at rank 4 (480 m) pings again 0.6 s later, no cooldown (${s1?.at} -> ${s2?.at})`);
    await page.keyboard.press('ShiftLeft'); await page.waitForTimeout(3900);   // rank 4: a 3.6 s burst
    const d1 = await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.dash);
    check(d1.phase === 'ready' && d1.count >= 1, `cheat: the Dash is ready the moment its burst ends (${JSON.stringify(d1)})`);
    check((await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1'))) === raw0, 'cheat: the save byte for byte as seeded');
    for (const k of ['KeyG', 'KeyR', 'KeyU', 'KeyF', 'KeyF']) await page.keyboard.press(k);
    check(await line('^Cheat off\\.$'), 'the code again: "Cheat off."');
    await page.waitForTimeout(400);
    check((await ranks()) === 'dash:1,lure:1,sonar:L,surge:L,breach:L' && !(await page.evaluate(() => window.__velia.tessiePlay.stats().rpg.cheat)), `cheat off: the save's ranks back (${await ranks()})`);
    check((await page.evaluate(() => localStorage.getItem('lakeshore.tessie.bounty.v1'))) === raw0, 'cheat off: the save still as seeded');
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
    const four = await page.evaluate(() => ({ slots: [...document.querySelectorAll('#lk-tplay .tp-skills .tp-slot')].map((s) => s.dataset.skill ?? `empty${s.dataset.slot}`), lv: document.querySelector('#lk-tplay .tp-slot[data-skill=dash] .lv')?.textContent, pips: document.querySelectorAll('#lk-tplay .tp-slot .pp').length, halo: document.querySelectorAll('#lk-tplay [data-halo]').length, lines: document.querySelectorAll('#lk-tplay .tp-keys .kl').length }));
    check(four.slots.join() === 'dash,empty2,empty3,empty4' && four.lv === 'Lv 1' && four.pips === 0 && four.halo === 0 && four.lines === 5, `flag off: today's four slots, "Lv 1" on the dash, five legend lines (${JSON.stringify(four)})`);
    await page.keyboard.press('Digit2'); await page.keyboard.press('Digit3'); await page.keyboard.press('Digit4'); await page.waitForTimeout(1500);
    const off3 = await page.evaluate(() => ({ world: !!document.querySelector('#lk-tplay .tp-world'), rim: document.querySelectorAll('#lk-tplay .tp-sonar .rim line').length, lure: window.__velia.tessiePlay.stats().log.lure ?? null, surge: window.__velia.tessiePlay.stats().log.surge ?? null }));
    check(!off3.world && off3.rim === 0 && off3.lure === null && off3.surge === null, `flag off: 2, 3 and 4 do nothing, no world marks (${JSON.stringify(off3)})`);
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
    check(on.level && on.bounty && on.slots.join() === 'dash,lure,sonar,surge,breach', `no flag: her level badge, the bounty, five slots (${JSON.stringify(on)})`);
    check(errors.length === 0, `no flag: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAIL` : 'all PASS');
process.exit(fails ? 1 : 0);
