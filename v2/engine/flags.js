// v2's URL flags: the shared contract rows come from v1's table (src/core/flags.js, no three.js), so ?hour=&cam=&seed=
// &headless=1&exposure=&t=&day= mean the same on both pages; the engine's own switches are rows here.
//   const f = parseV2Flags(location.search);   f.hour, f.gov, f.maxpx …  (frozen)
// v1's table test (tests/flags.test.mjs) demands that every row of its table is read in src/, so v2-only flags cannot
// live there; they live in V2_ROWS. A v2 module reads flags only through this object.
import { parseFlags } from '../../src/sim/core/flags.js';
import { SAIL_HOUR, DEFAULT_TIMERATE } from '../../src/sim/timeOfDay.js';   // v1's Sail start hour (18:45) and its day clock's base rate

const num = (name, dflt, doc) => ({ name, type: 'number', default: dflt, doc, parse: (v) => (v == null || v === '' || Number.isNaN(parseFloat(v)) ? dflt : parseFloat(v)) });
const on = (name, doc) => ({ name, type: 'bool', default: true, doc, parse: (v) => v !== '0' });
const opt = (name, doc) => ({ name, type: 'bool', default: false, doc, parse: (v) => v === '1' });   // only ?name=1 turns it on
const str = (name, doc) => ({ name, type: 'string', default: null, doc, parse: (v) => v });

export const V2_ROWS = Object.freeze([
  on('terrainpack', 'the terrain\'s height and cover grids as .lsz (v2/terrain/pack.js: the same codes, lossless, about a third fewer bytes than the .lsh); ?terrainpack=0 fetches the gzip .lsh files: the A/B'),
  on('gov', 'the dynamic-resolution governor (?gov=0 pins the scale; off anyway under ?headless)'),
  str('keyhelp', 'the keys panel (v2/ui/keyHelp.js; src/core/features.js keyHelp): ?keyhelp=1 on whatever the hand (a test or a capture), =0 off; unset: where a keyboard is the hand, never in a capture'),
  opt('stillui', 'the Keys page\'s stills (tools/keys-stills.mjs): ?stillui=1 keeps the skipper\'s line, the keys panel, the hover pills and the control and first-sail glows off, so a still shows the controls alone'),
  opt('testclock', 'page tests: ?testclock=1 stops the live loop\'s own frames; __velia.advance(seconds) steps it in fixed '
    + 'steps of test time (engine/frameDriver.js, v2/tests/pages/lib/harness.mjs)'),
  on('pace', 'perf(v2) phone 30 fps: a phone or tablet held at 30 fps by the frame limiter (engine/pacer.js; ?pace=0: every vsync, the A/B; off anyway under ?headless and on a desk)'),
  num('maxpx', 3.4e6, 'the pixel budget of the backing canvas, px (Cold Smoke: 3.4 Mpx)'),
  str('genn', 'the gennaker\'s look (render/boat.js GK_LOOKS): unset, the tri-radial navy over cream (the default); ?genn=b the horizontal-cut navy-to-cream steps; =old the first look (navy, one brass stripe, a cream head)'),
  num('dpr', 2, 'the device-pixel-ratio cap'),
  num('msaa', 4, 'samples of the HDR scene target: 4 (the default since M1: the horizon and the far waves) or 1'),
  num('scale', 1, 'the starting render scale (0.5–1); the governor moves it from here'),
  str('w', 'a fixed backing width, px (tests); with ?h'),
  str('h', 'a fixed backing height, px (tests); with ?w'),
  str('autotier', 'Regatta R4: with ?autoplay=1, the tier of the mind that sails her after the start (easy, medium, hard; v1\'s pro without it)'),
  str('rivals', 'Regatta R4: the fleet\'s computer boats, 0–5 (5 by default; the budget\'s 1, 3 and 6 boats)'),
  str('quick', 'Regatta\'s front door: ?quick=1 deals today\'s hand and goes straight in the box (no hub); a URL with a race flag (rivals, course, autoplay, racet, speed, wind) skips the hub and sails the URL\'s race'),
  str('handseed', 'Regatta\'s front door: pins the hands\' seed (hand n of the day is hash(seed, n)) in place of today\'s date, for the page tests and a shared hand'),
  str('flyover', 'Regatta\'s course preview before the start (v2/regatta/flyover.js: an overview, then a still shot per mark, joined by cuts): ?flyover=1 plays it (an automated browser too), ?flyover=0 never; unset: on the first race of a course a session (reduce motion: no drift), off in an automated browser'),
  str('levers', 'perf(v2) phone: the phone path\'s rows over the level\'s (engine/quality.js LEVER_ROWS): none | all | a comma list of grid, aniso, lite, clouds, sim, air (the A/B on a phone or in tools/v2-perf.mjs)'),
  str('airscene', 'an air scene (an id of v2/living/airScene.js AIR_SCENES): the glider entered as the card goes, flying the scene\'s scripted path with its camera; the air golden frames and tools/air-budget.mjs (pass the scene\'s own start and hour: airQuery)'),
  str('layers', 'the scene draws to keep, comma-separated (terrain,forest,water,sky,boat; profiling: ?layers=terrain,sky); all by default'),
  str('windshift', 'Sail\'s wind shifts by experience: ?windshift=new|sail|race pins the profile (0: none, the lake\'s own shifts as before); unset: the player\'s profile (Pro or I race: race; New to it: new; else sail), none in Cruise and Regatta'),   // owner, 2026-11-17 (src/sim/sail-shifts.js)
  on('slowbreach', 'the Tessie RPG\'s Breach (v2/sim/tessieBreach.js, with the RPG on): her play clock runs at 0.5x for 0.8 s about the arc\'s apex (a dt scale on her own step; never in a race); ?slowbreach=0 keeps it at 1x'),
  str('tessie', 'Tessie (desktop only: v2/living/tessie-policy.js): ?tessie=0 off; =1 on (a capture too: captures leave her out without it); =now a sighting at the first frame, 11 s into it (captures, films); =breach one breaching at once; =<s> the first sighting\'s humps break at that play time (25 s by default)'),
  on('tessierpg', 'the Tessie RPG, on by default wherever Tessie is playable (a desktop, a tablet; a phone loads none of her code); ?tessierpg=0 turns it off (phase 1, v2/sim/tessieBounty.js): it scores her wrecks into a bounty, her level and points; the Logbook\'s Tessie tab; her legend\'s level line and XP fill; a click on her sonar or depth dial opens that tab; phase 2: five skill slots with rank pips, the level-up line and its pick on the slots, the Dash\'s ranks, the South Lake runabouts and jet skis in the bounty; phase 6b: in Tessie\'s Deep the staged Tessie carries the save\'s ranks (Dash rank 2 a dash, Tail Surge a heel wave, Breach a breach beside the boat; no save: today\'s race)'),
  opt('tessiecheat', 'the Tessie RPG\'s cheat mode (v2/sim/tessieCheat.js; with the RPG on, where Tessie is playable): every skill at rank 4, no cooldowns, no free trial spent; play in memory only (the save is never written while it is on); typing G R U F F while she is played turns it on or off too'),
  str('treevariety', 'the forest\'s variety (v2/forest/variety.js): ?treevariety=0 the stand without it (no openings, granite breaks, lean, crown jitter, nor the cards\' stand tone; the far canopy keeps its tone; the A/B), =aspen the start\'s region with aspens on its wet ground (a look check); unset: the region\'s own knobs'),
  num('nearhand', 0, 'stills and the seam test: the near cloud march\'s hand-over distance to the far key, m (0: NEAR.handM, 4,000; v2/sim/cloudsNear.js)'),
  str('nearclouds', 'air mode\'s near cloud march (v2/render/cloudsNear.js; src/core/features.js nearClouds): ?nearclouds=0 the far key alone, =1 the march within 4 km (a desktop\'s and L0-L1\'s default)'),
  str('neartrees', 'the near trees (v2/forest/near.js; src/core/features.js nearTrees): ?neartrees=0 every tree a baked card (a phone\'s and L2-L3\'s), =1 the trees big on the screen as their real meshes (a desktop\'s at L0-L1)'),
  str('teahouse', 'Fannette Island\'s tea house (desktop only: src/core/features.js teaHouse): ?teahouse=0 off (v1\'s simple ruin stays on the summit, as on a phone or a tablet)'),
  str('buildings', 'the lake\'s buildings, the Stateline towers, the gondola and the marina\'s boats (v2/render/buildings.js; src/core/features.js buildings): ?buildings=0 off, =1 on (a phone too)'),
  on('moored', 'the moored fleet: the slips\' and buoy fields\' boats and balls (v2/render/mooredCraft.js, v2/sim/mooredBodies.js; the cost measurement\'s A/B): ?moored=0 draws, steps and bumps none of them (?kayaks=0, v1\'s row, is the kayakers\' kill switch)'),
  str('anchored', 'boats at anchor in the bay\'s anchorages and on a Boat Camp ball (src/core/features.js anchoredBoats): ?anchored=0 off, =1 on (a phone too)'),
  str('mirrors', 'the boats\' mirrors in the water (src/core/features.js boatMirrors): ?mirrors=0 off, =1 the glass boat\'s (a phone too), =all every boat\'s and kayak\'s (parked)'),
  str('regionkayaks', 'the regions\' own kayakers (v2/living/busyLake.js residentKayaks; src/core/features.js regionKayaks): ?regionkayaks=0 off (v1\'s day kayakers and the staged pairs), =1 on (a phone too)'),
  str('traffic', 'the busy lake\'s sailboats (v2/living/busyLake.js; src/core/features.js busyLake): ?traffic=0 off, =full|lite that tier (=1: full, a phone too)'),
  str('crew', 'the helmsman and the crew on the player\'s sloop (v2/render/boatCrew.js; src/core/features.js crew): ?crew=0 off, =1 full (a phone too), =lite the core LOD'),
  str('sup', 'the stand-up paddleboarders off South Lake\'s beach (v2/living/sup.js; src/core/features.js paddleboards): ?sup=0 off, =1 full (a phone too), =lite two boards'),
  str('glassboat', 'the glass boat, "Velia Travel", and her clear kayaks (src/core/features.js glassBoat): ?glassboat=0 off, =1 full (a phone too), =lite the weak GPU\'s'),
  str('paddle', 'the paddle-wheeler (src/core/features.js paddleWheeler; on her route in play): ?paddle=0 off; ?paddle=x,z,heading[,kn[,2deck]] places her straight for review (world m, m, degrees true, knots: 8 by default; 0 lies stopped; 2deck: the two-deck boat)'),
  str('heli', 'the sightseeing helicopters (v2/sim/helicopter.js; src/core/features.js helicopters): ?heli=0 off, =1 on (any device, a capture too), =lite the mid and far LODs, =near[,m[,s]] one flyby past the boat (closest m abeam at 60 s; s pre-rolls it) for captures, =glider[,head|cross|form[,m[,s[,side[,ahead]]]]] one encounter with the glider (closest m off at s from her first flown moment; v2/sim/heliEncounter.js)'),
  str('heliglance', 'the look up at a passing helicopter (v2/sim/heliGlance.js): ?heliglance=0 off (the reduced-motion preference turns it off too)'),
  num('helit', 0, 'the sightseeing helicopters\' clock run on by this many seconds after the start\'s placement (captures of a natural pass; v2/living/helicopters.js)'),
  str('power', 'South Lake\'s runabouts and jet ski (v2/living/powerTraffic.js; src/core/features.js powerBoats; a South Lake start only): ?power=0 off, =full|lite that tier (=1: full)'),
  str('tourt', 'the glass boat\'s timetable pinned: s into her loop (0: arriving at the head of the bay\'s stop; v2/sim/tourBoat.js tourPhase) in place of the clock\'s natural schedule (the evidence\'s stills)'),
  str('bag', 'the stowed main\'s lazy bag colour (render/boat/boomBag.js): ?bag=canvas the boat\'s canvas (the dodger\'s), =navy navy'),
  str('ropes', 'Halcyon\'s loose ropes (v2/render/boat/deckRopes.js; src/core/features.js deckRopes): ?ropes=off none (the A/B), =full on (a phone too)'),
  str('brokenwater', 'the broken water at the player\'s lee bow (src/core/features.js brokenWater): ?brokenwater=0 off (a phone\'s solid sheets), =1 on (a phone too)'),
  str('lap', 'the player\'s live waterline on her hull (src/core/features.js heroLap): ?lap=0 off (a phone\'s), =1 on (a phone too)'),
  str('lace', 'the broken lace by the player\'s side in the water (src/core/features.js heroLace): ?lace=0 off (a phone\'s), =1 on (a phone too)'),
  str('contact', 'the player\'s sloop\'s contact with the lake (src/core/features.js heroContact): ?contact=0 off (the A/B)'),
  str('craftcontact', 'the other craft\'s contact with the lake (src/core/features.js craftContact: the rival slots\' sloops, the kayaks and paddleboards, the glass boat\'s logs): ?craftcontact=0 off (the A/B), =1 on (a phone too)'),
  str('boomdetail', 'the boom\'s fine parts seen close (src/core/features.js boomDetail): ?boomdetail=0 off (a phone\'s boom and bag without them), =1 on (a phone too)'),
  str('anchordetail', 'the ground tackle seen close (src/core/features.js anchorDetail): ?anchordetail=0 off (a phone\'s plain anchor and line), =1 on (a phone too)'),
  str('granite', 'Fannette Island\'s granite look (src/core/features.js islandGranite): ?granite=full the detailed rock, =lite the colours alone (a phone\'s), =off the photo alone (the A/B)'),
  str('boulders', 'the lake bed\'s big boulders (src/core/features.js bedBoulders): ?boulders=full the two packed layers (a desktop\'s, a tablet\'s at L0-L1), =lite v1\'s one layer in the new colours (a phone\'s; the A/B)'),
  str('tessiem', 'Tessie\'s staged moment, forced (captures, films and tests; with ?tessie=1 and ?stage=tessie): =alongside she swims beside the boat; =under she dives under the hull; =breach the sunset breach; =lightning her neck staged across the next flash of a storm; =glow her night wake glows at any hour; =sighting the plain sighting'),
  on('fwsouth', 'South Lake\'s own July 4th show off Stateline beside the one past the mouth (v2/sim/fireworksSite.js southSite): ?fwsouth=0 leaves only the mouth\'s (the A/B)'),
  str('fwnorth', 'the north shore\'s July 4th shows (Tahoe City, Kings Beach, Incline Village; v2/sim/fireworksSite.js NORTH_SHOWS): by default only where the map holds them (a region covers the barges); ?fwnorth=1 forces them on (tests, evidence), =0 off'),
  num('fwsited', 1000, 'the barges\' distance past the mouth (the channel\'s lake end), m (300–2500; 1,000 by default)'),
  str('birth', 'the birthplace this load starts from (v2/sim/birthplace.js): ?birth=<id> (tessie, fannette, narrows, lake, ski-run: South Lake, which loads its own detail level; zephyr-cove: Zephyr Cove on the east shore, its own level; harbour or lakeside: Lakeside Marina by Ski Run, tied up in a slip until the first throttle touch, whatever ?heading= says) (an unknown id reads as the default row); wins over the saved pick for one load and is never saved (with site data blocked, a first card\'s start on another level carries its pick here across the reload, and that load drops it from the address); ?start= / ?heading= without it pin today\'s fixed pose'),
  str('chartground', 'the live chart\'s ground (src/core/features.js chartGround): ?chartground=live bakes it from the terrain, =webp draws the shipped WebP (a phone\'s, and every capture\'s)'),
  on('chartlayers', 'the map\'s Depth, Marks, Wind and Services rows and their layers (v2/ui/chart/sailor.js: contours, soundings, the 5 mph line, buoys, rocks, moorings; windStreaks.js; services.js): on by default, ?chartlayers=0 turns the rows and the layers off'),
  on('livechart','the live chart (v2/ui/chart/liveChart.js) as the voyage start and the in-game menu: the card is a slim panel over the full-window map; on by default, ?livechart=0 keeps today\'s card and enlarged chart for one release'),
  str('stage','the opening stage and its acts: ?stage=off no acts; =<act id> (kayaks, tessie, ospreyDive) that act alone, its opening then its cooldown (a capture too: captures have no stage without it)'),
  str('pipes', 'perf(v2) iOS pipelines: ?pipes=all builds every pipeline before the first frame (the A/B; a live page builds the first frame\'s set, then the rest one group at a time after it: main.js PIPE_ORDER)'),
  num('pipedelay', 0, 'perf(v2) phone build: ms added before each pipeline build, one at a time (an emulated slow compiler: iPhone WebKit builds one pipeline at a time, about 280 ms each; tools/v2-phone-load.mjs --slow); 0 by default'),
  num('tshadow', 1, 'M5c: the terrain\'s sun shadow map: 1 re-drawn every 4th live frame or when the sun or the box moved (the default), 2 every frame (the budget\'s measure), 0 off (the map stays empty, everything sunlit: the A/B)'),
  num('boatdebug', 0, 'the cloth shader\'s debug view: 1 the sun term, 2 the back light, 3 the sun, 4 the layers, 5 the shadow (0: the sail)'),
  str('bino', '#5: the binoculars raised from the start on a live page (?bino=1; ?bino=228.4,1 aimed at that bearing and pitch, degrees)'),
  on('timer', '#32: the GPU timer where the page asks for one (?timer=0: none, as Safari or iOS without timestamp-query: the forced no-timer mode for the quality ladder\'s work-done probe; with ?diag the panel still shows)'),
  str('webgpu', 'the launch gate: ?webgpu=0 shows the WebGPU page as a browser without WebGPU would (the live check of the page; v2/start.js)'),
  str('meadow', 'the meadows\' ground layer (src/core/features.js meadowGround): ?meadow=0 off (the ground before, the A/B), =1 on (a phone too)'),
  str('rockdetail', 'the close rock detail (src/core/features.js rockDetail): ?rockdetail=0 off (the ground before, the A/B), =1 on (a phone too)'),
  str('waterdetail', 'the water\'s detail (src/core/features.js waterDetail; waterDetail): ?waterdetail=0 off (the water before, the A/B), =1 on (a phone too)'),
  str('fit', 'a phone\'s safe areas (ui/screenFit.js): cover (never the fallback), bars (always the fallback: the insets an iPhone has, set by hand); unset: the fallback only on a notched iPhone whose insets read 0 while the page reaches the notch (the Safari 26 viewport-fit bug)'),
  str('install', 'the Home Screen card (ui/install.js): ios or android shows that card at once (the page tests and stills); 0 never shows it'),
  str('gennaker', 'the gennaker (src/sim/sail/gennaker.js): ?gennaker=1 starts with it flying, full (captures, page tests); ?gennaker=hoist starts the hoist at the first tick (the sock, then the bang); unset: down until the crew hoists it (v2/sim/gennakerCrew.js) or Pro\'s F held at the jib\'s full ease'),   // 2026-11-21
  on('knockdown', 'the knockdown: the large-angle model past 35 deg, the gust\'s downdraft, the rig in the water, the rudder\'s grip gone past 50 deg, the watch (sim/knockdown.js: the warning 1.5 s ahead of 38 deg, the knockdown at 55 deg for 0.5 s), its look and sound (sim/knockdownFx.js, audio/knockdownSound.js) and the game end (sim/knockdownGame.js, ui/endCard.js); on by default since 2026-11-17, ?knockdown=0 none'),   // 2026-11-17
  str('camtilt', 'the Boat view\'s tilt up, degrees, over the pose\'s own (sim/camTilt.js BOAT_VIEW 5.5°; the eye stays); ?camtilt=0 none: the A/B'),   // owner, 2026-11-17
  str('wavehit', 'the bow\'s wave hits (slaps and slams): rec a recorded slap of water on a hull (the default), synth soft low-passed noise, today v1\'s layered noise hits, off none (the hull\'s rush and chuckle stay; v2/audio/recorded.js WAVE_HIT)'),
  str('loadreport', 'the load report (ui/loadReportDoor.js): cold-N or pair-N varies phone shader source for trial N (1–999999999). '
    + 'pair or quad tests two or four concurrent deferred builds on a single-lane phone. ?loadreport=1 records the load from the first module (the long tasks, the main thread\'s stalls) and shows the report card once the home card is live: the stages\' waterfall, the slowest stages and files, the likely blocker; Copy, Share, Download JSON'),
  str('bloom', 'the post chain\'s bloom (render/bloom.js; src/core/features.js \'bloom\': a desktop and a tablet, never a phone): ?bloom=0 off everywhere, =1 on everywhere (a phone too: its 3 pipelines built behind the card); unset: the feature row'),   // owner, 2026-11-18
  str('wlook', 'the weather\'s look (v2/sim/weatherLook.js): ?wlook=clear|fair|overcast|storm|rain|clearing pins that row whatever the weather (the review A/B), ?wlook=off the identity; unset: the look follows the weather'),
  str('spraymist', 'the spray mist off the crests in a strong wind (from 11 m/s) and the storm (v2/sim/mist.js, render/mist.js): ?spraymist=0 none (the A/B), =1 on at any quality level and under Reduced Motion; unset: the quality level\'s (engine/quality.js LEVELS mist: full on L0 and L1, half on L2, none on L3), none under Reduced Motion'),
  str('spray', 'the spray mist off the crests (render/mist.js; ?mist= is v1\'s valley mist): OFF by default (2026-11-26: in a storm it read as wind lines detached from the waves); ?spray=1 restores it at any quality level (the level\'s own amount is not used), ?spray=0 off; overrides ?spraymist='),
  str('crestspray', 'the spray blown off a storm\'s breaking crests (v2/sim/crestSpray.js, render/crestSpray.js; a desktop or a tablet '
    + 'with the foam map): ?crestspray=0 none (the A/B), =1 on under Reduced Motion too; unset: on, none under Reduced Motion; none '
    + 'while the water draws its lite path'),
  str('moon', 'the night\'s moon (v2/sim/moon.js setMode; the Time of day sheet\'s Moon pick): ?moon=full the full moon nearest the map\'s day at the same clock hour, =tonight (unset) the real phase and place'),
  num('bloomk', 1, 'the bloom\'s strength, a multiple of the calm default (render/bloom.js BLOOM.strength): ?bloomk=0.5 half, 2 double; 1 by default'),   // owner, 2026-11-18
  num('rays', 1, 'the sun\'s rays through the cloud deck (render/sunRays.js; src/core/features.js sunRays, desktop and tablet only): '
    + 'the strength, a multiple of the calm default (RAYS.gain); 1 by default, 0 builds none'),
  str('phoneclouds', 'the clouds (render/clouds.js; src/core/features.js \'phoneClouds\'): ?phoneclouds=off no clouds (no key, no cloud pipeline, a clean sky: a phone\'s default), =full the live march into the sky key (a tablet\'s and a desktop\'s default; a phone too: the A/B)'),
  str('hdrresolve', 'the scene\'s 4x MSAA resolved by tone (render/resolve.js; src/core/features.js hdrResolve): ?hdrresolve=0 the hardware\'s plain average (the A/B), =1 on; unset: the feature row'),
  str('postaa', 'SMAA 1x on the frames drawn at one sample (render/smaa.js; src/core/features.js postAA): ?postaa=0 none (the A/B), =1 on (a phone too); unset: the feature row'),
  on('dither', 'the final pass\'s dither (render/bloom.js: a fixed ±1 LSB triangular pattern before the 8-bit output, so no bands in the dusk and night sky, the navy, the fog); ?dither=0 none: the A/B'),   // owner, 2026-11-18
  str('sailout', 'the marina\'s way out (v2/sim/sailOut.js; src/core/features.js \'sailOut\'): at the marina start the harbour pilot casts off after the arrival and motors her out to open water, then the sails go up and she is the player\'s; any steering, throttle, sail or winch input hands her over; ?sailout=0 never, =1 on (a capture or an automated browser too); unset: on a live page, off in a capture and an automated browser'),
  str('arrival', 'the short arrival on the first Sail or Cruise of a page load (ui/arrival.js; src/core/features.js \'arrival\'): the camera eases from a wider start into the Boat view in 2.6 s, any input ends it; ?arrival=0 never, =1 on (a capture or an automated browser too); unset: on a live page, off in a capture and an automated browser; Reduce Motion skips it'),
  str('musicpick', 'the music\'s order (v2/audio/music.js): ?musicpick=time plays the beds by time of day, as before Shuffle (page tests, captures); unset: Shuffle always, no setting'),
  str('boatcam', 'the Chase view\'s camera in Sail and Regatta (sim/camTilt.js boatCamMode): ?boatcam=close the close chase (the default: about 1.5 hull lengths astern and 3 m up, her transom large in the frame, its yaw following her heading), =far the far view before it (about 36 m off, 6.4 m up); the default is close (Setup has no camera row)'),
  opt('compileOnly', 'CI\'s shader check (tools/ci/compile-wgsl.mjs): ?compileOnly=1 boots, builds the pipelines and stops '
    + 'before the first frame; __velia.compile holds { ok, failure, late, built, declared, errors }, __velia.wgsl() every '
    + 'module\'s text; with ?headless=1 every group is built at load'),
  on('lensrain', 'the rain on the camera\'s lens in a storm (src/core/features.js lensRain); ?lensrain=0 a dry lens (stills: a photographer wipes it)'),
  on('tellfloor', 'the telltales\' and the vane\'s floor on screen (render/boat/telltales.js TELL.screen); ?tellfloor=0 draws them at their own size (stills: at 4K the floor grows them to 4.5x a real yarn)'),
  str('mwmap', 'stills: ?mwmap=8k draws the Milky Way from data/sky/milkyway-8k.png (8192 x 4096, tools/stills/mw8k.mjs from NASA SVS 4851\'s 8K map; not shipped) in place of the 4K'),
  str('cloudkey', 'stills: the cloud key\'s size, azimuth,elevation texels (render/clouds.js; 2048,512 a desktop\'s by default): ?cloudkey=16384,2048 for a 4K still, where a low cloud\'s texel spans 8 px'),
  num('cloudsteps', 0, 'stills: the cloud march\'s samples per ray (0: KEY.steps, 64)'),
  opt('filmcam', 'a film take (tools/film/glider.mjs): ?filmcam=1 lets the take put its own camera on the glider, a pose a frame '
    + '(G.film(pose): a tripod, a fly-by, a side track, an orbit, a rolling chase, a camera ship; tools/film/gliderCam.mjs); '
    + 'no player UI sets it'),
  num('filmrate', 0,'M5e: a headless film\'s day clock, game seconds per sim second (tools/v2-film.mjs --timerate; 0: frozen, as every capture)'),
]);

// v1's game speed (src/sim/boat/contract.js DEFAULT_SPEED; controllers/sail.js timeScale): a live Sail page runs its sim, the
// wind, the water and the scene clock at 2 × real time ("no fast-forward in Day Sail", owner 2026-10-29); the hands, the
// camera and the UI stay on real time. ?speed= sets it (1: real time). Captures step the clock themselves and ignore it.
export const GAME_SPEED = 2;

// the rows v2 reads from the shared table (the capture contract and the day)
export const SHARED = Object.freeze(['headless', 'hour', 'cam', 'seed', 'exposure', 't', 'day', 'timerate', 'clock', 'pixelratio', 'camyaw', 'campitch', 'camfov', 'diag', 'gputime',
  'quality',   // the phone pass: v1's row; v2 reads ?quality=0|1|2 (or high | balanced | low) as a pinned level (engine/quality.js); ?diag=1 the panel (engine/diag.js); perf(v2) phone: ?quality=3 (L3), ?diag=2 the panel and its sweep (engine/sweep.js)
  'wind', 'windspeed', 'winddir',   // M1: v1's wind rows (?wind=1–4 the level; ?windspeed m/s and ?winddir compass pin it)
  'menu',   // ?menu=0: no shell and no home card (v1's row; read by ui/m4.js and ui/loading.js)
  'windref', 'nogust', 'fv', 'shifts', 'gustfx', 'advisory',   // v1's Sail wind (src/sail/options.js): the level's reference, the first gust, the shifts, the gust cells, an advisory day
  'campos', 'camlook', 'terrain',   // M2: v1's proof viewpoint rows and its terrain set (?terrain=phone|full)
  'camdist', 'settle', 'start', 'heading', 'rudder', 'touch', 'profile', 'boat', 'speed',   // M3: v1's capture rows for the boat (its settle, start pose, a held helm), the phone hands (?touch=1|0), ?boat=0; v1's game speed (?speed=, 2 by default)
  'clouds', 'cloudcov', 'cloudtype', 'cloudbase', 'cloudthick',   // M5a: v1's deck rows (?clouds=0 none; the deck's coverage, type, base and thickness; src/sim/core/params.js CLOUD_DECK)
  'shot', 'canvas',   // M3b: v1's close shots (?shot=cockpit-astern …) and its canvas colour (?canvas=a|b|c)
  'kayaks',   // the living lake: v1's kayaks' kill switch (?kayaks=0 | off: src/sim/kayaks/on.js), on by default
  'view', 'filmui', 'hud', 'pro', 'dials', 'panel', 'once',
  'pilot', 'hand',   // DRV-6: v1's assists rows (?pilot=0 the pilot off, ?hand=0 the crew trims the main: v2/sim/boat.js assists)
  'birds', 'birddive',   // birds: v1's rows (?birds=0|1; captures leave them out unless =1; ?birddive=0|1 the osprey's plunge)   // M4: the helm view (?view=helm), the live UI on the film clock (?filmui=1), v1's HUD preset, Pro, the dials' place, the panel, the once marks
  'fireworks', 'fwt', 'fwsound', 'show',   // the July 4th show: ?fireworks=0 off, ?fwt= pins the show time, ?fwsound=0 silent, ?show=fireworks (v1's share link: the highlight day)
  'weather', 'stormt', 'stormrate', 'stormref', 'storms',   // M5e: v1's storm rows (?weather=storm&stormt=&stormrate=&stormref=x,z; ?storms=natural); ?weather=fair|clear|wave: the sky the page opens on (v2 opens Clear: sim/clouds.js startSky)
  'nowake', 'wake_amp', 'wake_rc', 'wake_r0', 'wake_bow',   // the wake: v1's ?nowake=1 and its four tuning knobs
  'mode', 'cruisecam', 'chillsettle',   // Cruise (v2/cruise): v1's ?mode=cruise (or chill), its start camera, a capture's sailing before the frame
  'autoplay', 'racet', 'course',   // Regatta (v2/regatta): v1's ?autoplay=1 (a pro skipper sails the player's boat after the start), ?racet= (a capture's race sailed that long), ?course= (short | full | a place race's id: v2/sim/racePlaces.js)
  'music',   // music: v1's ?music=0 (no pieces; v2/audio/music.js)
  'grade']);   // fix(v2) frame look: v1's ?grade=0 (no LUT, no sky polariser), =lut (the LUT only), =sky (the polariser only)

export function parseV2Flags(search = '') {
  const q = typeof search === 'string' ? new URLSearchParams(search) : search;
  const base = parseFlags(q);
  const o = {};
  for (const k of SHARED) o[k] = base[k];
  for (const r of V2_ROWS) o[r.name] = r.parse(q.get(r.name) ?? null);
  return Object.freeze(o);
}

// ?livechart, one rule for both readers (ui/loading.js, ui/sail.js): on with ?livechart=1 (a page with no shell too), off with
// ?livechart=0, otherwise on when the page has the shell (the #lk-load card).
// the stills tool's cloud rows (?cloudkey=W,H the key's texels, ?cloudsteps=n the march's samples) → createClouds' keySize and steps
export function cloudStills(f) {
  return { keySize: /^\d+,\d+$/.test(f.cloudkey ?? '') ? f.cloudkey.split(',').map(Number) : null, steps: f.cloudsteps > 0 ? Math.round(f.cloudsteps) : undefined };
}
export function liveChartOn(search = '', hasShell = false) {
  const v = (typeof search === 'string' ? new URLSearchParams(search) : search).get('livechart');
  return v === '1' || (v !== '0' && !!hasShell);
}

// The scene parameters a frame needs, typed and defaulted (the URL contract: "URL contract").
//   hour: local clock time at the lake, 0–24 (live Sail starts in the afternoon, captures keep 18:45); the sail camera yaw/pitch/fov in degrees;
//   exposure as v1's number (6 = the base; the tonemap uses exposure / 6 as its factor).
// The day clock (v1's Sail: src/sail/options.js timeSchedule, timeRate; src/core/index.js), clockMode:
//   'day'     a live page with no ?timerate: v1's day clock (slow golden hours, a quick night) at its base rate,
//             DEFAULT_TIMERATE game s per sim s (1 game hour per 3 real minutes at the 2 × game speed), from ?hour when given
//             or 16:30 on a first visit. The opening afternoon eases into this schedule (clock.js).
//   'rate'    ?timerate= on a live page, or ?clock=flat: a constant rate (v1: an explicit rate has no schedule)
//   'film'    a headless film's ?filmrate= (constant)
//   'frozen'  every capture (?headless), ?timerate=0, and a ?filmui=1 film with ?hour (the goldens' live hud frames keep
//             their hour: the film clock steps a pinned scene; v1's films are pinned by their own harness)
export function clockParams(f) {
  const n = (v, d) => { const x = parseFloat(v); return Number.isFinite(x) ? x : d; };
  if (f.headless != null) { const r = Math.max(0, n(f.filmrate, 0)); return { clockMode: r > 0 ? 'film' : 'frozen', timerate: r }; }
  if (f.timerate != null && f.timerate !== '') { const r = Math.max(0, n(f.timerate, 0)); return { clockMode: r > 0 ? 'rate' : 'frozen', timerate: r }; }
  if (f.filmui === true && f.hour != null && f.hour !== '') return { clockMode: 'frozen', timerate: 0 };
  return { clockMode: f.clock === 'flat' ? 'rate' : 'day', timerate: DEFAULT_TIMERATE };
}
export function sceneParams(f, { returning = false, visit = 0 } = {}) {
  const n = (v, d) => { const x = parseFloat(v); return Number.isFinite(x) ? x : d; };
  // Draw one minute from the visit seed. An explicit hour and scripted views always win.
  const scripted = f.headless != null || f.filmui || f.golden || f.testclock || f.airscene;
  const afternoon = returning ? 16 + (visit % 61) / 60 : 16.5;
  const hour = ((n(f.hour, scripted ? parseFloat(SAIL_HOUR) : afternoon) % 24) + 24) % 24;
  const opening = !scripted && (f.hour == null || f.hour === '') && f.timerate == null && f.clock !== 'flat';
  return Object.freeze({
    hour, opening, seed: Math.trunc(n(f.seed, 1)), cam: f.cam ?? 'A',
    headless: f.headless != null,
    exposure: Number.isFinite(f.exposure) ? f.exposure : 6,
    t0: Number.isFinite(f.t) ? f.t : 0,
    ...clockParams(f),   // timerate (game s per sim s) and clockMode (above): frozen in captures, ?timerate=0 and a ?filmui=1 film with ?hour; v1's day clock otherwise (from ?hour)
    speed: Math.min(8, Math.max(0.1, n(f.speed, GAME_SPEED))),   // the sim seconds a live second runs (v1's timeScale)
    // the camera's pose is v2/engine/camera.js cameraPose(flags) (v1's presets); these are the URL's turns, null when absent
    camYawDeg: f.camyaw != null ? n(f.camyaw, null) : null, camPitchDeg: f.campitch != null ? n(f.campitch, null) : null, camFovDeg: f.camfov != null ? n(f.camfov, null) : null,
    gov: f.gov && f.headless == null, maxPx: f.maxpx, dprCap: f.dpr, msaa: f.msaa === 1 ? 1 : 4,
    scale: Math.min(1, Math.max(0.5, f.scale)),
    pixelRatio: f.pixelratio != null ? n(f.pixelratio, NaN) : NaN,
    fixed: f.w != null && f.h != null ? [Math.trunc(n(f.w, 0)), Math.trunc(n(f.h, 0))] : null,
    timing: f.timer && (f.headless != null || f.diag != null || f.gputime === true),
    // the wind (v2/sim/wind.js): a level pins the speed at its band's mean; speed and direction pin the numbers; else the day's wind
    windLevel: f.wind != null ? Math.min(4, Math.max(1, Math.trunc(n(f.wind, 3)))) : null,
    windSpeed: f.windspeed != null ? n(f.windspeed, NaN) : null,
    windDir: f.winddir != null ? n(f.winddir, NaN) : null,
  });
}
