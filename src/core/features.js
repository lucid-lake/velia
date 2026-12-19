// The feature registry (owner, 2026-11-17): each device-dependent feature declares its policy once, here, on the
// device profile's axes (src/core/profile.js: input, form, screen, gpu, quirks), never on a raw device check. A feature is
//   fixed   decided once, at its first read, and kept for the page's life (an asset tier, the mounted control set: like the
//           quality ladder's BUILD_KEYS, a change waits for the next load)
//   live    decided again on every profile change (a level step, a resize, the turn) and every mount change
// It reads as feature(name).tier (its tier word) and feature(name).on (tier 'on'); CSS reads <html data-f-NAME="tier">
// (data-f-towns-tier="lite"), published once a fixed feature has been decided and at once for a live one.
//   features.configure({ headless, flags })   the page, before its first read (v2/main.js; v1 reads its own URL)
//   features.mounted(name, on)               a mount the page reports (the flat controls' layout up: ui/flat.js)
//   features.state() / lines()               every feature's tier, for the diag panel and the tests
// A new device-dependent feature adds a row to POLICIES (its axes, its tier rule, fixed or live, its URL aliases) and reads
// it through feature(name); v2/tests/features.test.mjs forces the six devices and checks every row.
import { profile as pageProfile } from './profile.js';
import { toFlags } from '../sim/core/flags.js';

// THE TABLET RULE (owner, 2026-11-18: "Tablets get desktop features, scaled by GPU power"): a tablet (an iPad asking for desktop
// sites too) is a desktop for every FEATURE; only a phone is not. The GPU level then scales it exactly as it scales a desktop (the
// ladder's L0-L1 full, L2-L3 the lite tiers). A row reads desktopLike(p) and, where it scales, lite(p); never p.form directly.
// Layout and input rows (flatControls, fingerTargets, phoneCard, deskTrim, binoculars, deskEnter) are
// about the screen and the finger, not features: they keep their own axes. Memory rows keep the tablet's lite tier and say so
// (terrainSet is the one).
const desktopLike = (p) => p.form !== 'phone';
// a phone, or a weak GPU's level (the ladder's L2 and L3): the lite asset tiers
const lite = (p) => !desktopLike(p) || (p.gpu != null && p.gpu >= 2);
// a phone's own page (a capture only when ?profile= forces an axis): the desktop-only features' rule
const phoneOnly = (p, c) => p.form === 'phone' && (!c.headless || !!p.forced);
// the rows: tier(p, c, m, get) with p the profile, c the context ({ headless, flags: the page's own, levers }), m the mounts,
// get(name) another feature's tier. why: one line for the diag panel and.
export const POLICIES = Object.freeze({
  // --- asset tiers: fixed (their grids, buffers and pipelines are sized by them, as the ladder's BUILD_KEYS) ---
  terrainSet: { fixed: true, axes: 'form', aliases: '?terrain=phone|full',
    why: 'the phone grid set (3.5 MB, a quarter of the memory) on a phone or a tablet; captures take the full land. A MEMORY row (a tablet tab has a phone\'s memory ceiling), so the tablet keeps the lite tier whatever its GPU',
    tier: (p, c) => (c.flags.terrain === 'phone' || c.flags.terrain === 'full' ? c.flags.terrain : c.headless ? 'full' : p.form !== 'desktop' ? 'phone' : 'full') },   // memory: the one row that reads the form itself
  townsTier: { fixed: true, axes: 'form, gpu', aliases: '?terrain=phone',
    why: 'the lite towns on a phone or at L2-L3 (a tablet by its level, like a desktop); never in a capture',
    tier: (p, c) => (c.flags.terrain === 'phone' || (!c.headless && lite(p)) ? 'lite' : 'full') },
  birdsTier: { fixed: true, axes: 'form, gpu', aliases: '?terrain=phone',
    why: 'v1\'s low bird tier on a phone or at L2-L3 (a tablet by its level); never in a capture',
    tier: (p, c) => (c.flags.terrain === 'phone' || (!c.headless && lite(p)) ? 'low' : 'high') },
  // --- the near trees (v2/forest/near.js): a tree big on the screen drawn as its real mesh, not its card ---
  nearTrees: { fixed: true, axes: 'form, gpu', aliases: '?neartrees=0 (cards), =1 (meshes)',
    why: 'the near trees as their real meshes (boughs, sprays and tufts in 3D, the needles cut at the screen\'s resolution, about 0.3-1.5 M triangles near a forest) on a desktop or a tablet at L0-L1; the baked cards alone on a phone and at L2-L3',
    tier: (p, c) => { const f = c.flags.neartrees == null ? '' : String(c.flags.neartrees);
      return f === '0' || f === 'false' ? 'cards' : f === '1' || f === 'true' ? 'mesh' : lite(p) ? 'cards' : 'mesh'; } },
  // --- the canopy map (v2/render/canopyMap.js): air mode's tree shade and shadows on the ground round the eye ---
  canopyMap: { fixed: true, axes: 'form, gpu', aliases: '?profile=form:phone',
    why: 'air mode\'s canopy map: 1 km round the eye at 1 m on a desktop or a tablet at L0-L1; at 2 m at L2-L3 (and the air step coarsens it again when a level is slow); none on a phone (no air mode there)',
    tier: (p) => (!desktopLike(p) ? 'off' : lite(p) ? 'half' : 'full') },
  // --- the osprey's dive (owner, 2026-11-17: desktop only; 2026-11-18: a tablet is a desktop; BACKLOG #24) ---
  ospreyDive: { fixed: true, axes: 'form, gpu', aliases: '?birddive=0 (off)',
    why: 'the osprey\'s staged dive, its splash and rings on a desktop or a tablet at L0-L2; a phone never dives (no director, no splash, no rings map: 0 cost), the other birds fly as before',
    tier: (p, c) => (c.flags.birddive === '0' || c.flags.birddive === false || !desktopLike(p) || (p.gpu != null && p.gpu >= 3) ? 'off' : 'on') },
  kayaksTier: { fixed: true, axes: 'form, gpu', aliases: '?profile=form:phone',
    why: 'the kayaks: none on a phone (the phone is a demo of the sailing: no fleet, no pipelines); the lite tier at L2-L3 (a tablet by its level); never lite in a capture',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : !c.headless && lite(p) ? 'lite' : 'full') },
  fireworksTier: { fixed: true, axes: 'form, gpu', aliases: '?touch=1 (phone), ?touch=0 (desktop)',
    why: 'v1\'s phone show (half the stars, no streaks) on a phone or at L2-L3 (a tablet by its level); never in a capture',
    tier: (p, c) => (c.flags.touch === '1' || (c.flags.touch !== '0' && !c.headless && lite(p)) ? 'phone' : 'desktop') },
  cockpitMaterials: { fixed: true, axes: 'form, gpu', aliases: '',
    why: 'v1\'s lite cockpit materials (no print-through, grain relief or knurl) on a phone or at L2-L3 (a tablet by its level)',
    tier: (p) => (lite(p) ? 'lite' : 'full') },
  // --- the controls: fixed (a phone never loads the cockpit's asset) ---
  flatControls: { fixed: true, axes: 'form, input, screen', aliases: '',
    why: 'the flat glass controls on a phone (any input), and on a phone-sized frame of a tablet or of a finger-only device; never in a capture',
    tier: (p, c) => (!c.headless && (p.form === 'phone' || (p.screen !== 'full' && (p.form === 'tablet' || p.input === 'touch'))) ? 'on' : 'off') },
  // --- CSS: a finger may tap here (the 44 px targets the stylesheets' finger rules give; was @media (pointer: coarse)) ---
  fingerTargets: { fixed: false, axes: 'input, form', aliases: '?touch=1|0',
    why: 'finger-sized targets on a finger-only device, a phone or a tablet (an iPad with a trackpad too); a touch laptop keeps the desktop\'s',
    tier: (p) => (p.input === 'touch' || p.form !== 'desktop' ? 'on' : 'off') },
  deskTrim: { fixed: true, axes: 'form', aliases: '',
    why: 'the desk\'s sheet rates (a held winch\'s pull, the ease) on a desktop or a tablet (the iPad runs the cockpit); not on a phone or with the flat controls',
    tier: (p, c, m, get) => (p.form !== 'phone' && get('flatControls') !== 'on' ? 'on' : 'off') },
  // --- what a finger-only device never gets ---
  binoculars: { fixed: true, axes: 'input', aliases: '',
    why: 'no binoculars for a finger-only device (every way in hidden); keys and mixed keep them',
    tier: (p) => (p.input !== 'touch' ? 'on' : 'off') },
  deskEnter: { fixed: true, axes: 'input', aliases: '',
    why: 'the home card lights Sail and Enter starts it unless the device is finger-only',
    tier: (p) => (p.input !== 'touch' ? 'on' : 'off') },
  // owner, 2026-11-18: the phone's card is built for a thumb (v2/ui/phoneCard.js): the chart and its big pins on the left, the modes on
  // the right with Sail in the corner, the links in one ⋯ menu; a pin on it asks twice in play. A tablet and a desktop keep the card
  phoneCard: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the phone\'s thumb-first home card (chart and pins left, modes right, one ⋯ menu); a tablet and a desktop keep the desktop card',
    tier: (p) => (p.form === 'phone' ? 'on' : 'off') },
  // owner, 2026-11-21: the loading page tells a phone to add Velia to the Home Screen or use a computer (v2/ui/loadWords.js)
  loadStillFireworks: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the loading page\'s night and theme stills (the fireworks, Tessie, the Milky Way, the double rainbow; v2/ui/loadStills.js) on a desktop or a tablet; a phone shows the glass boat and the starts\' day and dusk signatures only',
    tier: (p) => (desktopLike(p) ? 'on' : 'off') },
  loadPhoneAdvice: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the loading page\'s advice on a phone: Add to Home Screen, or a computer for the best performance and every feature',
    tier: (p) => (p.form === 'phone' ? 'on' : 'off') },
  // --- Tessie (owner, 2026-11-17: desktop only; 2026-11-18: a tablet is a desktop; her code is a separate chunk loaded only when this is on) ---
  tessie: { fixed: true, axes: 'form, gpu', aliases: '?tessie=0|off (off), ?tessie=1|now|<s> (on in a capture)',
    why: 'Tessie on a desktop or a tablet at L0-L2 (a phone never loads her model, sounds or pipelines); never in a capture unless ?tessie= asks',
    tier: (p, c) => { const f = c.flags.tessie == null ? '' : String(c.flags.tessie).toLowerCase();
      if (f === '0' || f === 'off' || f === 'false') return 'off';
      if (!desktopLike(p) || (p.gpu != null && p.gpu >= 3)) return 'off';
      return c.headless && (f === '' || f === 'true') ? 'off' : 'on'; } },
  // play as Tessie (owner, 2026-11-20): she is a vessel where she exists at all (a desktop or a tablet at L0-L2); a phone
  // never sees her in the panel's activity row, never gets the swap line or "Be Tessie" (it never loads her)
  playTessie: { fixed: true, axes: 'form, gpu', aliases: '?tessie=0 (off)',
    why: 'Tessie as an activity (v2/engine/activities.js: her row in the activity list, T, the menu\'s Dive in, Be Tessie on her chart mark; her player chunk fetched only when picked) wherever Tessie herself is on; never on a phone, which lists Sail alone',
    tier: (p, c, m, decide) => (decide('tessie') === 'on' ? 'on' : 'off') },
  // the glider, the third activity (v2/engine/activities.js: its row, its chunk living/gliderPlay.js fetched on the first pick): a
  // desktop or a tablet at L0-L2; never a phone, which lists Sail alone
  playGlider: { fixed: true, axes: 'form, gpu', aliases: '?profile=form:phone',
    why: 'the glider as an activity (its tab on the menu card, T and the wheel, its player chunk fetched only when picked) on a desktop or a tablet at L0-L2; never on a phone',
    tier: (p) => (desktopLike(p) && !(p.gpu != null && p.gpu >= 3) ? 'on' : 'off') },
  // the glider's tablet hands: a finger on the right half flies the wing like the bar, nothing drawn at rest (living/gliderPlayer.js)
  gliderTouch: { fixed: false, axes: 'input', aliases: '?touch=1 (on), ?touch=0 (off)',
    why: 'the glider\'s flying finger (a touch on the right half banks and sets the speed) on a touch or mixed input (a tablet, a touch laptop); keys only: the keys',
    tier: (p, c, m, decide) => (decide('playGlider') !== 'on' ? 'off' : c.flags.touch === '1' ? 'on' : c.flags.touch === '0' ? 'off' : p.input === 'keys' ? 'off' : 'on') },
  // play as Tessie, phase 2a (owner, 2026-11-20): the eye goes under the water with her. Full at L0-L1 (a desktop or a
  // tablet: every under-water draw; 2b's shafts and motes join it), lite at L2 (the medium, the underside, the bed, the crossing; no shafts,
  // no motes), none at L3 and on a phone (Tessie herself is off there: her under-water pipelines are never declared)
  tessieUnder: { fixed: true, axes: 'form, gpu', aliases: '?tessie=0 (none)',
    why: 'the eye under the water as Tessie (the medium, Snell\'s window, the crossing): full at L0-L1, lite at L2, none at L3 or on a phone (no Tessie there)',
    tier: (p, c, m, decide) => (decide('playTessie') !== 'on' ? 'none' : p.gpu != null && p.gpu >= 2 ? 'lite' : 'full') },
  // the Tessie RPG's skill effects (each skill its own look: the Dash's bow spray and boil, the Lure's inward ripples and fish, the
  // ping's pulse, the Surge's swell and crest spray, the Breach's column and landing wave): full at L0-L1, lite at L2 (about half the
  // spray, the swell's crest spray thinner, no hull spray), none where she is not playable
  tessieSkillFx: { fixed: true, axes: 'form, gpu', aliases: '?tessie=0 (none)',
    why: 'the Tessie RPG skills\' own water effects: full at L0-L1, lite at L2 (half the spray), none where she is not playable',
    tier: (p, c, m, decide) => (decide('playTessie') !== 'on' ? 'none' : p.gpu != null && p.gpu >= 2 ? 'lite' : 'full') },
  // her tablet controls: the floating thumbstick, Lunge and Dive, on a finger's device where she is playable
  tessieTouch: { fixed: false, axes: 'input', aliases: '?touch=1 (on), ?touch=0 (off)',
    why: 'play as Tessie\'s thumbstick, Lunge and Dive buttons on a touch or mixed input (a tablet, a touch laptop); keys only: the keys',
    tier: (p, c, m, decide) => (decide('playTessie') !== 'on' ? 'off' : c.flags.touch === '1' ? 'on' : c.flags.touch === '0' ? 'off' : p.input === 'keys' ? 'off' : 'on') },
  // --- Fannette Island's tea house (owner, 2026-11-18: "build it, desktop only"): its mesh is a separate chunk,
  // fetched and built only when this is on; a phone never fetches it (and draws no ruin: main.js hides it where no tea house replaces it) ---
  teaHouse: { fixed: true, axes: 'form', aliases: '?teahouse=0 (off), ?profile=form:phone',
    why: 'the tea house on Fannette Island\'s summit (its chunk, about 13,600 triangles in the landmarks\' own draw, no new pipeline) on a desktop or a tablet; a phone never fetches it',
    tier: (p, c) => (c.flags.teahouse === '0' || c.flags.teahouse === false || !desktopLike(p) ? 'off' : 'on') },
  // Vikingsholm's fine detail (tools/vikingsholm.mjs `fine` parts: the window frames, the carvings, the turf's fringe, the fence):
  // a desktop and a tablet draw it; a phone draws the house's walls, roofs, glass and path alone (about half its triangles)
  landmarkDetail: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'Vikingsholm\'s fine detail (window frames, carvings, the sod\'s fringe, the fence) on a desktop or a tablet; a phone draws the house without it',
    tier: (p) => (desktopLike(p) ? 'full' : 'lite') },
  //): the live chart's ground: a desktop or a tablet bakes it from the terrain in 4 ms slices (crisp at a cove's zoom, its
  // night palette); a phone draws the shipped WebP (no bake); a capture draws the WebP (the same pixels on every machine)
  chartGround: { fixed: true, axes: 'form', aliases: '?chartground=webp|live',
    why: 'the live chart\'s ground baked live from the terrain on a desktop or a tablet; the shipped WebP on a phone and in a capture',
    tier: (p, c) => (c.flags.chartground === 'webp' || c.flags.chartground === 'live' ? c.flags.chartground : !c.headless && desktopLike(p) ? 'live' : 'webp') },
  //, § 6 (Phase 2b): the in-game menu's map. A desktop and a tablet draw its ground as glass over the live lake (90 %,
  // the lake tints it, a 14 px blur); a phone draws it opaque and pauses the lake under it (30 fps held)
  chartGlass: { fixed: true, axes: 'form', aliases: '?profile=form:phone (opaque)',
    why: 'the in-game menu map as glass (90 % over the live lake, blur 14 px) on a desktop and a tablet; opaque with the lake paused on a phone',
    tier: (p) => (p.form === 'phone' ? 'off' : 'on') },
  // pages over the live scene (v2/ui/lakePage.js): a change shows at once. A desktop and a tablet take the chart away while a Help page
  // (Setup, Keys, What's new, Credits, About) or a book (the Photobook, the Logbook) is open and show the lake beside it, the camera turned
  // so the boat sits in what the page leaves; a phone's pages fill the screen, so the lake stays paused under them (no frame drawn, as the menu)
  // the map moves while the pointer rests at its edge (v2/ui/chart/edgePan.js): it needs a hovering pointer, so a desktop with a mouse
  // or a trackpad (a touch laptop too); a finger has no hover, and a tablet's map takes a finger's targets (fingerTargets), so neither
  chartEdgePan: { fixed: false, axes: 'input, form', aliases: '?touch=1|0',
    why: 'the chart pans while a mouse rests in a band at its edge (after 0.3 s; none beside the open panel) on a desktop with a mouse or trackpad; never on a finger device or a tablet',
    tier: (p) => (p.input !== 'touch' && p.form === 'desktop' ? 'on' : 'off') },
  setupScene: { fixed: true, axes: 'form', aliases: '',
    why: 'the Help pages and the books over the live lake (no chart behind them, the boat beside them) on a desktop and a tablet; a phone keeps its full-screen pages and the paused lake',
    tier: (p) => (p.form === 'phone' ? 'off' : 'on') },
  // Fannette Island's granite (owner, 2026-11-18: "our island is not close to the photo"): the terrain's island look; a desktop and a tablet the
  // detailed rock (boulders, cracks, lichen, the boulders' relief), a phone the same colours on their cheap path
  islandGranite: { fixed: true, axes: 'form', aliases: '?granite=full|lite|off (off: the photo alone, the A/B)',
    why: 'the island\'s pale granite: boulders, cracks, lichen and their relief on a desktop or a tablet; the colours alone on a phone (no new pipeline)',
    tier: (p, c) => (['full', 'lite', 'off'].includes(c.flags.granite) ? c.flags.granite : desktopLike(p) ? 'full' : 'lite') },
  // --- the lake bed's big boulders (owner, 2026-11-18: "the similar clear water, big stone effect" of the Emerald Bay
  // photos, desktop only; tablets take desktop features scaled by the GPU: L0-L1 full, L2-L3 lite): two packed layers of rounded,
  // mossy boulders on the rocky shallows in the terrain's draw, and near the eye the same stones in 3D (render/rocks.js, one
  // pipeline); 'lite' (a phone, or a desktop or tablet at L2-L3) keeps v1's one boulder layer in the new colours (today's cost) ---
  bedBoulders: { fixed: true, axes: 'form, gpu', aliases: '?boulders=full|lite',
    why: 'the bed\'s big mossy boulders (packed layers, 3D near the eye) on a desktop or a tablet at L0-L1; a phone and L2-L3 keep v1\'s one layer in the new colours',
    tier: (p, c) => (['full', 'lite'].includes(c.flags.boulders) ? c.flags.boulders : lite(p) ? 'lite' : 'full') },
  // --- the close rock (owner, 2026-11-20: "Look comparison", the close-range rock detail layer; render/rockDetail.js): within
  // 40 m of the eye the steep faces and the shore's rock take a hex-tiled CC0 rock layer (two more layers of the detail array, 0.37 MB);
  // a desktop or a tablet at L0-L1; a phone and L2-L3 keep the ground as it was (no fetch, no shader code) ---
  rockDetail: { fixed: true, axes: 'form, gpu', aliases: '?rockdetail=0 (off, the A/B), ?rockdetail=1 (on, a phone too)',
    why: 'the close rock detail (a hex-tiled CC0 rock face on steep and shore rock inside 40 m) on a desktop or a tablet at L0-L1; none on a phone or at L2-L3',
    tier: (p, c) => { const f = c.flags.rockdetail; if (f === '0' || f === 0 || f === false) return 'off'; if (f === '1' || f === 1 || f === true) return 'on'; return (!c.headless || !!p.forced) && lite(p) ? 'off' : 'on'; } },   // a capture: on (the same frame on every machine)
  // --- the meadows' ground layer (render/meadow.js): the grass's kinds, gaps, panicles, sheen and the gusts' waves on the cover's
  // meadows, the photo's open grassy ground and the ski runs; a shader branch on those pixels only (no texture, no draw) on a desktop
  // or a tablet; a phone keeps the ground as it was (no shader code) ---
  meadowGround: { fixed: true, axes: 'form', aliases: '?meadow=0 (off, the A/B), ?meadow=1 (on, a phone too)',
    why: 'the meadows\' ground layer (kinds, gaps, sheen, the gusts\' waves) on a desktop or a tablet; none on a phone',
    tier: (p, c) => { const f = c.flags.meadow; if (f === '0' || f === 0 || f === false) return 'off'; if (f === '1' || f === 1 || f === true) return 'on'; return phoneOnly(p, c) ? 'off' : 'on'; } },
  // --- the ground tackle seen close (owner, 2026-11-18: "The anchor line is too thin to be noticed, and too simple, missing details
  // ... These details are desktop only"; v2/render/anchorGear.js): the real anchor, the chain's links on its catenary, the windlass, one
  // pipeline; a phone keeps hardware.glb's anchor and the one dark line (0 cost: no meshes, no pipeline) ---
  // --- the boom seen close (v2/render/boat/boomBag.js): with the sails down the boom and the stowed main's bag fill the Boat view, so
  // inside the models' detail distance (24 m) the boom carries its fine parts (the reefing horns, pins, slots, saddles, the second
  // mainsheet block, the vang's fork, the end cap's sheaves) and the bag its D-rings. A phone keeps the boom and the bag without them ---
  boomDetail: { fixed: true, axes: 'form', aliases: '?boomdetail=0 (off), ?boomdetail=1 (on, a phone too), ?profile=form:phone',
    why: 'the boom\'s fine parts and the bag\'s D-rings inside 24 m (about 2,300 triangles, no new pipeline or draw) on a tablet or a desktop; a phone keeps the boom and the bag without them',
    tier: (p, c) => (c.flags.boomdetail === '0' ? 'off' : c.flags.boomdetail === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- Halcyon's loose ropes (v2/render/boat/deckRopes.js): the sheets' wraps and heaps in the cockpit, the halyards' hung coils, the clutch
  // tails, the mainsheet's tail and the furling line, as braided tubes inside the models' detail distance (24 m), the player's boat only
  // (8 sides, 2 cm steps, about 72,000 triangles and a 21,500-triangle contact shade; one pipeline, no texture). A phone has none ---
  deckRopes: { fixed: true, axes: 'form', aliases: '?ropes=full|off (the A/B), ?profile=form:phone',
    why: 'the loose ropes on the player\'s boat (sheet heaps, hung coils, clutch tails) inside 24 m on a tablet or a desktop; none on a phone; one pipeline (their contact shade), no texture',
    tier: (p, c) => (['full', 'off'].includes(c.flags.ropes) ? c.flags.ropes : phoneOnly(p, c) ? 'off' : 'full') },
  // --- the broken water at the player's lee bow seen from the Chase view (v2/render/wake.js BOW_PEEL): the bow wave's crest peels off aft and the
  // churned strip and the lee foam are aerated. A desktop or a tablet; a phone compiles the water's shader as before (0 draws, 0 textures, 0 pipelines more) ---
  brokenWater: { fixed: true, axes: 'form', aliases: '?brokenwater=0 (off), ?brokenwater=1 (on, a phone too), ?profile=form:phone',
    why: 'the broken water streaming aft from her lee bow (the crest torn into tufts, the churned strip and lee foam aerated), on a tablet or a desktop (no new draw, texture or pipeline); a phone keeps the solid sheets',
    tier: (p, c) => (c.flags.brokenwater === '0' ? 'off' : c.flags.brokenwater === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- Halcyon's contact with the lake (v2/render/boatContact.js, v2/render/boat.js HERO_CONTACT): the dark line where her hull meets the
  // water, the shade her flare takes off it and a broken ripple ring, one instanced quad after the water (no texture, no new pass). Every form:
  // she is in every Chase frame, and the quad costs about as much as one far boat ---
  heroContact: { fixed: true, axes: 'flags', aliases: '?contact=0 (off, the A/B)',
    why: 'the player\'s sloop sits in the water: the contact line, the shade beside her and the ripple ring (one quad) on every device; ?contact=0 the A/B',
    tier: (p, c) => (c.flags.contact === '0' || c.flags.contact === 0 || c.flags.contact === false ? 'off' : 'on') },
  // --- the other craft's contact with the lake (v2/render/boatContact.js): the sloops on the boat's rival slots (Regatta's rivals, the busy
  // lake, the boats at anchor), the kayaks and paddleboards, the glass boat's logs: one instanced quad per kind after the water (no
  // texture, no new pass). A desktop or a tablet; a phone has none of these craft but Regatta's one near rival, and the phone is
  // smooth sailing first ---
  craftContact: { fixed: true, axes: 'form', aliases: '?craftcontact=0 (off, the A/B), ?craftcontact=1 (on, a phone too), ?profile=form:phone',
    why: 'the other craft sit in the water (the sloops on the rival slots, the kayaks and paddleboards, the glass boat\'s logs: their line, shade, lace and bow water, one quad each kind) on a tablet or a desktop; a phone has none',
    tier: (p, c) => (c.flags.craftcontact === '0' ? 'off' : c.flags.craftcontact === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- Halcyon's live waterline on her hull (v2/render/boat/meniscus.js: the lap climbing her boot top, the wet strip over it and the
  // water's colour up to it): a desktop or a tablet; a phone keeps the contact tone on the drawn water (no lap noise or sines per hull
  // pixel: the phone is smooth sailing first) ---
  heroLap: { fixed: true, axes: 'form', aliases: '?lap=0 (off), ?lap=1 (on, a phone too), ?profile=form:phone',
    why: 'the player\'s live waterline on her hull (the lap, the wet strip and the film: three noise reads and a few sines per hull pixel) on a tablet or a desktop; a phone keeps the contact tone on the drawn water',
    tier: (p, c) => (c.flags.lap === '0' ? 'off' : c.flags.lap === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- the broken lace by Halcyon's side in the water (v2/render/boat/hullRim.js heroLace): a desktop or a tablet; a phone keeps her rim,
  // band and contact line (the phone is smooth sailing first: the lace's two noise reads per water pixel near her earn least there) ---
  heroLace: { fixed: true, axes: 'form', aliases: '?lace=0 (off), ?lace=1 (on, a phone too), ?profile=form:phone',
    why: 'the broken foam lace by the player\'s side in the water (no new draw or texture; two noise reads per water pixel near her) on a tablet or a desktop; a phone keeps the rim, the band and the contact line',
    tier: (p, c) => (c.flags.lace === '0' ? 'off' : c.flags.lace === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  anchorDetail: { fixed: true, axes: 'form', aliases: '?anchordetail=0 (off), ?anchordetail=1 (on, a phone too), ?profile=form:phone',
    why: 'the anchor model, the chain as links on its catenary, the windlass and roller detail (1 pipeline, about 600 links near the eye) on a tablet or a desktop; a phone keeps the plain anchor and line',
    tier: (p, c) => (c.flags.anchordetail === '0' ? 'off' : c.flags.anchordetail === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- the water's detail (owner, 2026-11-19:'s fixes 1, 2 and 4, "desktop and strong tablets"; v2/render/water.js
  // WATER2_WGSL, v2/render/web-ocean/foamMap.js): the variation layer on each cascade's slopes, the 2.1 m layer turned, the persistent
  // whitecap foam (two 512² world maps, one compute pass, 4 MB). A desktop or a tablet at L0-L1; a phone and L2-L3 keep the water as
  // it was (the lite water; no map, no pass) ---
  waterDetail: { fixed: true, axes: 'form, gpu', aliases: '?waterdetail=0 (off, the A/B), ?waterdetail=1 (on, a phone too)',
    why: 'the water\'s variation layer and persistent foam on a desktop or a tablet at L0-L1; none on a phone or at L2-L3 (the lite water)',
    tier: (p, c) => { const f = c.flags.waterdetail; if (f === '0' || f === 0 || f === false) return 'off'; if (f === '1' || f === 1 || f === true) return 'on'; return (!c.headless || !!p.forced) && lite(p) ? 'off' : 'on'; } },   // a capture: on (the same frame on every machine)
  // --- the boats' mirrors in the water (owner, 2026-11-19: "Add the same reflection to the Halcyon and the busy lake's sailboats ...";
  // "this reflection is also a desktop-only feature"): the glass boat's, the player's, the rivals' and the lake's boats' flipped draws
  // after the water. A desktop or a tablet at L0-L1; off on a phone and at L2-L3 (no pipeline built, no draw) ---
  boatMirrors: { fixed: true, axes: 'form, gpu', aliases: '?mirrors=0 (off), ?mirrors=1 (on, a phone too), ?mirrors=all (every boat\'s and kayak\'s, parked)',
    why: 'the glass boat\'s mirror in the water on a desktop or a tablet at L0-L1; none on a phone or at L2-L3. The other boats\' and the kayaks\' mirrors are parked behind ?mirrors=all',   // parked 2026-11-19 (owner: "The reflection doesn't look good; disable it for all boats except the pontoon for now")
    tier: (p, c) => { const f = c.flags.mirrors; if (f === 'all') return 'all'; if (f === '0' || f === 0 || f === false) return 'off'; if (f === '1' || f === 1 || f === true) return 'on'; return (!c.headless || !!p.forced) && lite(p) ? 'off' : 'on'; } },   // a capture: on (the same frame on every machine)
  // --- the regions' kayakers (owner, 2026-11-19: "1–3 kayaks around each birthplace ... kayaks can't teleport with our sailboat";
  // v2/living/busyLake.js residentKayaks): each region's kayakers live on their lanes all day, in v1's fleet (v2/sim/kayaks.js
  // residents); they replace v1's day kayakers and the stage's staged pairs wherever there are kayaks (a phone has none: kayaksTier) ---
  regionKayaks: { fixed: true, axes: 'flags', aliases: '?regionkayaks=0 (off: v1\'s day kayakers and the staged pairs, the A/B)',
    why: 'the regions\' own kayakers on their lanes all day (no staged pairs, none placed for the camera) wherever there are kayaks; ?regionkayaks=0 brings back v1\'s day kayakers and the staged pairs',
    tier: (p, c) => { const f = c.flags.regionkayaks; return f === '0' || f === 0 || f === false ? 'off' : 'on'; } },
  // the stage's staged kayak pairs (v2/stage/acts.js 'kayaks'): only where the regions' kayakers are off (one source of kayaks)
  stagedKayaks: { fixed: true, axes: 'flags (regionKayaks, kayaksTier)', aliases: '?regionkayaks=',
    why: 'the stage director\'s random kayak pair laid in view: only where the regions\' kayakers are off (?regionkayaks=0) and there are kayaks',
    tier: (p, c, m, get) => (get('regionKayaks') === 'on' || get('kayaksTier') === 'off' ? 'off' : 'on') },
  // --- the busy lake (owner, 2026-11-18: "it's a busy lake"; v2/living/busyLake.js): sailboats cruising the birthplace regions on v1's
  // physics and computer skipper, near the eye on the boat's rival slots (no new pipeline), farther as Regatta's lite and far boats.
  // full: up to 6 at once (a desktop or a tablet at L0-L1: the tablet rule); lite: 3 (L2-L3); a phone none; ?traffic= overrides ---
  busyLake: { fixed: true, axes: 'form, gpu', aliases: '?traffic=0 (off), ?traffic=full|lite, ?traffic=1 (full), ?profile=form:phone',
    why: 'the busy lake\'s cruising sailboats: up to 6 at once on a desktop or a tablet at L0-L1, 3 at L2-L3, none on a phone',
    tier: (p, c) => { const f = c.flags.traffic; if (f === '0' || f === 0 || f === false) return 'off'; if (f === '1' || f === 1 || f === true) return 'full'; if (['full', 'lite'].includes(f)) return f;
      const live = !c.headless || !!p.forced;   // a capture: full (the same frame on every machine)
      return live && !desktopLike(p) ? 'off' : live && lite(p) ? 'lite' : 'full'; } },
  // --- boats at anchor in the bay's anchorages (owner, 2026-11-18: "one or two boats at anchor in each anchorage in the bay (desktop/
  // tablet only)", v2/sim/anchoredBoats.js): up to 4 of the fleet's full-detail boats bare-poled on the boat's rival slots
  // (no new pipeline), a riding light at night; a phone never makes them (the mooring balls are every device's) ---
  anchoredBoats: { fixed: true, axes: 'form', aliases: '?anchored=0 (off), ?anchored=1 (on, a phone too), ?profile=form:phone',
    why: 'boats lying at anchor in the bay\'s anchorages and on a Boat Camp ball (the fleet\'s full-detail model, up to 4, no new pipeline) on a tablet or a desktop; a phone has none',
    tier: (p, c) => (c.flags.anchored === '0' || c.flags.anchored === false ? 'off' : c.flags.anchored === '1' || c.flags.anchored === true ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- the glass boat (owner, 2026-11-18: "the next thing to add is Tahoe's signature glass boat", v2/sim/tourBoat.js):
  // "Velia Travel", a clear-view tour pontoon on a slow loop through Emerald Bay, her clear kayaks (paddlers in three) and their night
  // LEDs. Owner ruling 2026-11-18: tablets get desktop features, scaled by the GPU level: L0-L1 full, L2-L3 lite (the pontoon and her
  // two empty kayaks, no wake foam, kayaks drawn half as far); a phone never makes it (no sim, no pipelines) ---
  glassBoat: { fixed: true, axes: 'form, gpu', aliases: '?glassboat=0 (off), ?glassboat=1 (full, a phone too), ?glassboat=lite, ?profile=form:phone',
    why: 'the glass-bottom tour pontoon and her clear kayaks (2 pipelines, the kayaks\' skin for the paddlers) on a desktop or a tablet: full at L0-L1, lite at L2-L3; a phone has none',
    tier: (p, c) => { const f = c.flags.glassboat == null ? '' : String(c.flags.glassboat);
      if (f === '0' || f === 'false' || f === 'off') return 'off';
      if (f === '1' || f === 'true' || f === 'full') return 'full';
      if (f === 'lite') return 'lite';
      if (phoneOnly(p, c)) return 'off';
      return !c.headless && lite(p) ? 'lite' : 'full'; } },   // the tablet rule: desktopLike, scaled by lite(p)
  // --- the player's sloop crewed (v2/render/boatCrew.js): a helmsman at the wheel and one crew on the windward
  // side, the kayakers' figure (two draws on their skin pipeline), seen from the Boat view (never in the Helm view). full: the detail
  // LOD near, drawn to 160 m (a desktop or a tablet at L0-L1); lite: the core LOD only, drawn to 90 m (L2-L3); a phone none. A capture: full ---
  crew: { fixed: true, axes: 'form, gpu', aliases: '?crew=0 (off), ?crew=1 (full, a phone too), ?crew=lite, ?profile=form:phone',
    why: 'the helmsman and the crew on the player\'s sloop (2 indexed draws on the kayaks\' skin pipeline): full at L0-L1, lite (the core LOD, nearer) at L2-L3; a phone has none',
    tier: (p, c) => { const f = c.flags.crew == null ? '' : String(c.flags.crew);
      if (f === '0' || f === 'false' || f === 'off') return 'off';
      if (f === '1' || f === 'true' || f === 'full') return 'full';
      if (f === 'lite') return 'lite';
      if (phoneOnly(p, c)) return 'off';
      return !c.headless && lite(p) ? 'lite' : 'full'; } },
  // --- the stand-up paddleboarders (South Lake's rows, v2/living/sup.js): a few boards on slow lanes off the beach, each a standing paddler.
  // full: 4 boards (a desktop or a tablet at L0-L1); lite: 2 (L2-L3); a phone has none (no sim, no pipeline). A capture: full ---
  paddleboards: { fixed: true, axes: 'form, gpu', aliases: '?sup=0 (off), ?sup=1 (full, a phone too), ?sup=lite, ?profile=form:phone',
    why: 'the stand-up paddleboarders off South Lake\'s beach (1 pipeline, 5 instanced draws): 4 boards on a desktop or a tablet at L0-L1, 2 at L2-L3, none on a phone',
    tier: (p, c) => { const f = c.flags.sup == null ? '' : String(c.flags.sup);
      if (f === '0' || f === 'false' || f === 'off') return 'off';
      if (f === '1' || f === 'true' || f === 'full') return 'full';
      if (f === 'lite') return 'lite';
      if (phoneOnly(p, c)) return 'off';
      return !c.headless && lite(p) ? 'lite' : 'full'; } },
  // --- the paddle-wheeler: a generic 46 m stern-wheeler (v2/sim/paddleWheeler.js) on her day from Zephyr Cove (v2/sim/lakeLife.js), at
  // every start her laps come near (drawn wherever she lies within the draw distance); ?paddle=x,z,heading[,kn] places
  // her straight for review. full: every LOD and the vessels' wake map (a desktop or a tablet at L0-L1: the tablet rule); lite: the
  // mid and far LODs only, drawn half as far, no wake map (L2-L3); a phone none ---
  paddleWheeler: { fixed: true, axes: 'form, gpu', aliases: '?paddle=0 (off), ?paddle=x,z,heading[,kn] (placed for review), ?profile=form:phone',
    why: 'the paddle-wheeler on her route (one pipeline, one draw): full at L0-L1 on a desktop or a tablet, lite (mid and far LODs, no wake map) at L2-L3; none on a phone',
    tier: (p, c) => { const f = c.flags.paddle == null ? '' : String(c.flags.paddle);
      if (f === '0' || f === 'false' || f === 'off' || (f === '' && phoneOnly(p, c))) return 'off';
      const live = !c.headless || !!p.forced;   // a capture: full (the same frame on every machine)
      return live && lite(p) ? 'lite' : 'full'; } },
  // --- the sightseeing helicopters (v2/sim/helicopter.js): two R44 tour helicopters out of the airport on the real tours' routes; a
  // body and a rotor-disc draw each (two pipelines, code-built meshes, no fetch). full: every LOD and their sound (a desktop or a tablet
  // at L0-L1); lite: the mid and far LODs (L2-L3); a phone none. A capture leaves them out unless ?heli= is given (the birds' rule) ---
  helicopters: { fixed: true, axes: 'form, gpu', aliases: '?heli=0 (off), ?heli=1 (on, a capture too), ?heli=lite, ?heli=near[,m[,s]] (a flyby for captures), ?heli=glider[,kind,…] (an encounter with the glider), ?profile=form:phone',
    why: 'the sightseeing helicopters (2 pipelines, up to 4 draws): full with sound at L0-L1 on a desktop or a tablet, lite (mid and far LODs) at L2-L3; none on a phone',
    tier: (p, c) => { const f = c.flags.heli == null ? '' : String(c.flags.heli);
      if (f === '0' || f === 'false' || f === 'off' || (f === '' && phoneOnly(p, c))) return 'off';
      if (f === 'lite') return 'lite';
      if (f !== '') return 'full';
      if (c.headless) return 'off';
      return lite(p) ? 'lite' : 'full'; } },
  // --- South Lake's power traffic (phase C, v2/living/powerTraffic.js): two runabouts out of the Tahoe Keys and a jet ski, made only
  // for a start in South Lake. full: all three and their wakes (a desktop or a tablet at L0-L1); lite: two (the jet ski and the
  // runabout that passes Ski Run; L2-L3); a phone none; ?power= overrides ---
  powerBoats: { fixed: true, axes: 'form, gpu', aliases: '?power=0 (off), ?power=full|lite, ?power=1 (full), ?profile=form:phone',
    why: 'South Lake\'s runabouts and jet ski (one pipeline, an instanced draw per kind and LOD): 3 boats on a desktop or a tablet at L0-L1, 2 at L2-L3, none on a phone',
    tier: (p, c) => { const f = c.flags.power == null ? '' : String(c.flags.power);
      if (f === '0' || f === 'false' || f === 'off') return 'off';
      if (f === '1' || f === 'true') return 'full';
      if (['full', 'lite'].includes(f)) return f;
      const live = !c.headless || !!p.forced;
      return live && !desktopLike(p) ? 'off' : live && lite(p) ? 'lite' : 'full'; } },
  // --- the phone is for the sail sim (owner, 2026-11-17: "No fireworks, Milky Way, rainbow [on phones]"): desktop
  // only on a phone (a tablet and a desktop keep them); their code, assets and pipelines are never fetched or built there. A
  // capture keeps them unless ?profile= forces the form (v2-perf's phone A/B) ---
  fireworks: { fixed: true, axes: 'form', aliases: '?fireworks=0 (off everywhere: the plug-in\'s own rule), ?profile=form:phone',
    why: 'the July 4th show (its chunk, sounds, 10 pipelines, the strip\'s marker) on a tablet or a desktop; never on a phone',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  milkyWay: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the Milky Way\'s maps (v1\'s 4K map and its tint, 2.5 MB, fetched at dusk) on a tablet or a desktop; a phone\'s night keeps the sky, the moon, the stars and the lights',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  rainbow: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the clearing\'s rainbow (the composite\'s bow variant and the stored depth) on a tablet or a desktop; a phone\'s storm clears without it',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  // --- round 2 (owner, 2026-11-17: "cut all six on phones"): the same rule, the same 0 cost where off ---
  // gulls (feat/gulls, 2026-11-24): a light phone tier, OFF by default (the owner's 2026-11-17 rule stands): ?birds=gulls on a
  // phone loads the chunk with v2/sim/birds.js's 'phone' tier only: 3 gulls that come to the boat, no other species, no snag,
  // no shadows, no dive (v2/notes/living.md § the gulls at the boat: its cost)
  birds: { fixed: true, axes: 'form', aliases: '?birds=0 (off everywhere: the plug-in\'s own rule), ?birds=gulls (a phone: the light gulls), ?profile=form:phone',
    why: 'the birds (gulls, geese, eagles, the osprey: their chunk, sim, draws, 4 pipelines and calls) on a tablet or a desktop; never on a phone by default (?birds=gulls: 3 gulls at the boat, tier gulls)',
    tier: (p, c) => (phoneOnly(p, c) ? (c.flags.birds === 'gulls' ? 'gulls' : 'off') : 'on') },
  farTowns: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the ski runs and the far towns\' decks on a tablet or a desktop; a phone loads the bay\'s set (its piers and Hwy 89\'s cut)',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  // --- the buildings (owner, 2026-11-24: off on phones; v2/render/buildings.js): OpenStreetMap's footprints as boxes, the Stateline
  // towers, the gondola and the marina's boats in one instanced draw within 4 km (the landmarks 16 km); a phone keeps the photo and
  // the night's lights ---
  buildings: { fixed: true, axes: 'form', aliases: '?buildings=0 (off), ?buildings=1 (on, a phone too), ?profile=form:phone',
    why: 'the buildings, the Stateline towers, the gondola and the marina\'s boats (one pipeline, one instanced draw, a compute pass to ground them) on a tablet or a desktop; a phone has none (the ground photo and the night\'s lights only)',
    tier: (p, c) => (c.flags.buildings === '0' || c.flags.buildings === false ? 'off' : c.flags.buildings === '1' || c.flags.buildings === true ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- the whole lake (2026-12-02): how much of the lake's detail a page holds. A phone one half at a time: the far half's chart sheets are
  // freed when the view leaves them and no building set or pier file streams in mid-sail; its terrain level is its start's alone (one level
  // a page, v2/terrain/region.js). A tablet or a desktop both: the half ahead's building set and piers stream in as she sails into them ---
  lakeHalf: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the lake\'s detail a page holds: a phone one half at a time (the far half\'s chart sheets freed, nothing streamed in mid-sail); a tablet or a desktop both halves (the half ahead\'s buildings and piers stream in as she sails into them)',
    tier: (p, c) => (phoneOnly(p, c) ? 'one' : 'both') },
  // --- the chart's far ground past the lake's portrait extent (the wide map, 2026-12-02; v2/ui/chart/ground.js WIDE, FAR): fetched only
  // when the view shows ground past the extent. A phone takes the lake grid's 128 m copy (about 10 kB); a tablet the 160 km far ground at
  // 96 m (about 42 kB, 3 MB decoded); a desktop at 48 m (about 127 kB, 12 MB decoded). A MEMORY row, as terrainSet: the tablet keeps
  // the lighter tier whatever its GPU ---
  chartFarGround: { fixed: true, axes: 'form', aliases: '?profile=form:phone|form:tablet',
    why: 'the chart\'s far ground past the lake\'s extent, fetched on the first view that shows it: a phone the lake grid\'s 128 m copy (about 10 kB); a tablet the 160 km far ground at 96 m (about 42 kB); a desktop at 48 m (about 127 kB). A MEMORY row: a tablet keeps the 96 m one',
    tier: (p, c) => (phoneOnly(p, c) ? 'lite' : p.form === 'tablet' && (!c.headless || !!p.forced) ? 'mid' : 'full') },
  // --- the chart's wind streaks (v2/ui/chart/windStreaks.js): an animated overlay while the map is open with Wind on; a CPU cost, so its count
  // follows the screen: 300 on a desktop, 200 on a tablet, 150 on a phone (like chartFarGround, a tablet does not take the desktop's) ---
  chartStreaks: { fixed: true, axes: 'form', aliases: '?profile=form:phone|form:tablet',
    why: 'the most wind streaks the chart draws over the water while the map is open with Wind on: 300 on a desktop, 200 on a tablet, 150 on a phone (about 0.6 ms a frame at 300)',
    tier: (p, c) => (phoneOnly(p, c) ? 'lite' : p.form === 'tablet' && (!c.headless || !!p.forced) ? 'mid' : 'full') },
  buildingsTier: { fixed: true, axes: 'form, gpu', aliases: '',
    why: 'the buildings\' far mesh everywhere (walls, slopes, gables and the wing; no fascia, soffit or chimney) on a phone forced on or at L2-L3 (a tablet by its level); the full mesh within 800 m on a desktop or a strong tablet; never lite in a capture',
    tier: (p, c) => (!c.headless && lite(p) ? 'lite' : 'full') },
  // --- Lakeside Marina in detail (docking phase 1; v2/render/harbour.js): every device draws it near the marina (its floating docks,
  // piles, cleats, sheet-pile walls, the shore's buildings, cars and rental craft), a phone at the lite tier: fewer pile sides, the
  // fingers' tip cleats only, no corner bumpers, fewer cars, no racks or patio sets, the neighbours' lines left out ---
  harbourDetail: { fixed: true, axes: 'form, gpu', aliases: '',
    why: 'the marina\'s detailed docks, piles, cleats, pedestals, walls and shore buildings: full on a desktop or a strong tablet (about 31k triangles, one draw), lite on a phone or at L2-L3 and every device\'s far level (about 13k); never lite in a capture',
    tier: (p, c) => (!c.headless && lite(p) ? 'lite' : 'full') },
  // --- rain on the lens (owner, 2026-11-24: "rain on the lens" per weather; phones only if within budget, behind a policy row): the
  // storm composites' lens pass (render/weatherLook.js: three lattices of drops, one extra texel read a pixel). A phone has no storm
  // (the storm row below), so it never draws; the row keeps the rule in one place if a phone storm comes back ---
  lensRain: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'rain on the camera\'s lens in a storm (the follow and chase cameras) on a tablet or a desktop; a phone has no storm',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  lightningBolts: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the lightning bolt\'s channel (its mesh and pipeline) on a tablet or a desktop; a phone\'s storm keeps the rain, the flashes and the thunder',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  // --- round 3 (owner, 2026-11-18: "Remove storm from phone"): the same rule. Off: no storm ever runs (no rain, flashes,
  // thunder, storm sky or storm waves); the weather stays fair; ?weather=storm, ?storms=natural and the Weather menu's Storm row
  // are skipped or hidden; the storm's chunk (its sim, draws and thunder), its 4 pipelines and the rain's sound are never fetched ---
  storm: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the thunderstorm (its chunk, the rain and bolt pipelines, the storm and bow composites, the thunder, the rain\'s sound, the Weather menu\'s Storm) on a tablet or a desktop; a phone\'s weather stays fair',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  // --- the post chain's bloom (owner, 2026-11-18: desktop on; phones by cost): its 3 pipelines, its mip texture and its 11 small
  // render passes a frame. A phone is for the sail sim and builds every pipeline before play: off there (0 pipelines, 0 passes);
  // a tablet and a desktop keep it. A capture keeps it unless ?profile= forces a phone ---
  bloom: { fixed: true, axes: 'form', aliases: '?bloom=0 (off everywhere), ?bloom=1 (on everywhere, a phone too), ?profile=form:phone',
    why: 'the soft glow round bright lights (render/bloom.js: 3 pipelines, a half-size mip chain, 11 small passes) on a tablet or a desktop; never on a phone unless ?bloom=1',
    tier: (p, c) => (c.flags.bloom === '0' ? 'off' : c.flags.bloom === '1' ? 'on' : phoneOnly(p, c) ? 'off' : 'on') },
  // --- the sun's rays through the cloud deck (render/sunRays.js): a half-size ray march, a blur and an add after the scene, at a low
  // sun and as a storm clears. Desktop and tablet only; ?rays= scales them, ?rays=0 builds none ---
  sunRays: { fixed: true, axes: 'form', aliases: '?rays=0 (off), ?rays=2 (double strength), ?profile=form:phone',
    why: 'the sun\'s rays through gaps in the cloud deck at a low sun and as a storm clears (render/sunRays.js: 3 pipelines, 3 small passes, half size) on a tablet or a desktop; never on a phone',
    tier: (p, c) => (!(parseFloat(c.flags.rays ?? 1) > 0) || phoneOnly(p, c) ? 'off' : 'on') },
  // owner, 2026-11-27: the short arrival (v2/ui/arrival.js; it replaced the cinematic intro's letterbox, lens look and staged HUD):
  // on the first Sail or Cruise of a page load the camera eases from a wider start into the Boat view in 2.6 s; on every form (a camera
  // ease only: no DOM, no pass); never in a capture or an automated browser unless ?arrival=1. At a start tied up in the marina's slip
  // its form is the marina's fly-over (v2/ui/marinaIntro.js, 2026-11-29): high over the basin, orbiting from the first moments, then
  // down and round into the Boat view in 9 s, never still; the same on every form (the frame's height binds the fit)
  arrival: { fixed: true, axes: 'form', aliases: '?arrival=0 (off), ?arrival=1 (on: a capture or an automated browser too)',
    why: 'the first Sail or Cruise of a page load eases in from a slightly wider view of the start (at the marina\'s slip: a fly-over of the marina, then a move down behind her); any input ends or shortens it',
    tier: (p, c) => (c.flags.arrival === '0' ? 'off' : c.flags.arrival === '1' ? 'on' : !c.headless && !globalThis.navigator?.webdriver ? 'on' : 'off') },
  // owner, 2026-11-27: the marina's way out (v2/sim/sailOut.js): a berth start casts off by itself after the arrival and the harbour
  // pilot motors her out to open water (throttle and helm only, the real physics), then sails up and the player's; every form (no DOM, a
  // pilot on the boat's own controls); never in a capture or an automated browser (she stays in the slip, as the goldens and the page
  // tests expect) unless ?sailout=1
  sailOut: { fixed: true, axes: 'form', aliases: '?sailout=0 (off), ?sailout=1 (on: a capture or an automated browser too)',
    why: 'at the marina start the harbour pilot takes her out to open water by herself; any steering, throttle, sail or winch input hands her over',
    tier: (p, c) => (c.flags.sailout === '0' ? 'off' : c.flags.sailout === '1' ? 'on' : !c.headless && !globalThis.navigator?.webdriver ? 'on' : 'off') },
  // --- the phone's clouds (owner, 2026-11-18: "remove the clouds on phones"): a phone's sky is the clean gradient with the sun, the moon
  // and the stars; its key, 5 cloud pipelines and ~15 MB of textures are never made. A tablet and a desktop keep the live march. ?phoneclouds=full
  // puts them back on a phone, =off takes them off anywhere (the A/B) ---
  phoneClouds: { fixed: true, axes: 'form', aliases: '?phoneclouds=full|off, ?profile=form:phone',
    why: 'the clouds (the live march into the sky key: 5 compute pipelines, about 15 MB of textures) on a tablet or a desktop; a phone\'s sky stays clear',
    tier: (p, c) => (c.flags.phoneclouds === 'full' ? 'full' : c.flags.phoneclouds === 'off' ? 'off' : phoneOnly(p, c) ? 'off' : 'full') },
  // --- the near clouds (v2/render/cloudsNear.js): air mode's per-pixel march of the clouds within 4 km, over the thermals ---
  nearClouds: { fixed: true, axes: 'form, gpu', aliases: '?nearclouds=0|1',
    why: 'air mode\'s near cloud march (a quarter-resolution march with reprojection, about 40 MB of textures) on a desktop or a tablet at L0-L1, where the ladder has measured the room; at L2-L3 and on a phone the far key alone draws the clouds',
    tier: (p, c) => (c.flags.nearclouds === '0' ? 'off' : c.flags.nearclouds === '1' ? 'on' : !desktopLike(p) || lite(p) ? 'off' : 'on') },
  // v2's keys panel and its H tab (v2/ui/keyHelp.js): the desktop's help wherever the cockpit is (a desktop, a tablet; its H tab is a
  // tap target); a phone's flat controls keep their own. Live: a keyboard that joins brings the tab
  keyHelp: { fixed: false, axes: 'input, form', aliases: '?keyhelp=0|1',
    why: 'the keys panel and its H tab on a desktop or a tablet (keys, mixed or a finger: the iPad runs the cockpit); never on a finger-only phone, never in a capture',
    tier: (p, c) => (c.flags.keyhelp === '1' ? 'on' : c.flags.keyhelp === '0' || c.headless ? 'off' : p.input !== 'touch' || p.form === 'tablet' ? 'on' : 'off') },
  // Photo (the top bar's button after Full, the P key, src/ui/photo.js's clean frame saved as a PNG) in Sail and in Cruise on a tablet or
  // a desktop; a phone has no button and no function
  photo: { fixed: true, axes: 'form', aliases: '?profile=form:phone (off)',
    why: 'Photo (a clean frame saved as a PNG: the top bar\'s button after Full, the P key) in Sail and Cruise on a tablet or a desktop; a phone has neither the button nor the function',
    tier: (p) => (desktopLike(p) ? 'on' : 'off') },
  // Full screen on the map (the home map's round button over + and -, v2/ui/chart/mapUx.js, the same toggle as the top bar's Full): a tablet or a
  // desktop; a phone's map box has no room for it (and an iPhone has no Fullscreen API: the button also hides itself where it is missing)
  mapFull: { fixed: true, axes: 'form', aliases: '?profile=form:phone (off)',
    why: 'the map Full screen button (the same toggle as the top bar Full) on a tablet or a desktop; a phone map box keeps the two choices and + / -',
    tier: (p) => (desktopLike(p) ? 'on' : 'off') },
  // The Action camera is a sports camera: spray that reaches its lens leaves drops on the glass (render/weatherLook.js
  // lensRain in the plain composite too, fed by v2/sim/actionCam.js lensSpray). Its code is in the composite's every variant, so a phone
  // and L2-L3 never build it
  lensSpray: { fixed: true, axes: 'form, gpu', aliases: '?profile=form:phone (off)',
    why: 'drops on the Action camera\'s lens when spray reaches it (the rain-on-the-lens code in the plain composite) on a desktop or a tablet at L0-L1; none on a phone or at L2-L3',
    tier: (p) => (lite(p) ? 'off' : 'on') },
  // --- live ---
  quietSkipper: { fixed: false, axes: 'flatControls (mounted)', aliases: '',
    why: 'the quiet skipper follows the flat controls\' layout while it is up',
    tier: (p, c, m) => (m.flatControls ? 'on' : 'off') },
  // --- the gennaker (owner, 2026-11-21:; v2/render/boat/gennaker.js) ---
  gennakerCloth: { fixed: true, axes: 'form, gpu', aliases: '?gennaker=1 (a capture: full)',
    why: 'the gennaker\'s cloth grid: full (28 x 48, 2,688 triangles) on a desktop or a tablet at L0-L1 and in a capture; lite (14 x 24, 672 triangles: the same shape, a quarter of the refill) on a phone or at L2-L3. Every device flies it',
    tier: (p, c) => (!c.headless && lite(p) ? 'lite' : 'full') },
  // two water passes a phone pays for and does not show: at its Battery level neither changes more than 600 of the frame's 3 M
  // pixels at the starts; the caustics cost 0.07-0.08 ms of GPU work, the shore 0.04-0.05 ms
  caustics: { fixed: true, axes: 'form', aliases: '?profile=form:phone (off)',
    why: 'the sun\'s caustics on the bed (render/caustics.js: their splat pass and texture) on a desktop or a tablet; none on a phone (the bed keeps flat light)',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  shoreField: { fixed: true, axes: 'form', aliases: '?profile=form:phone (off)',
    why: 'the shore field (render/shore.js: the breakers, the swash and the wet sand on the water, the spray, its baked file) on a desktop or a tablet; none on a phone',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  shoreSpray: { fixed: false, axes: 'gpu', aliases: '?levers=lite (main.js pins it)',
    why: 'the shore\'s lite train (one train, no lean, lace or spray) at L2-L3',
    tier: (p) => (p.gpu != null && p.gpu >= 2 ? 'lite' : 'full') },
  // the spray blown off a storm's breaking crests (v2/render/crestSpray.js: one compute and one billboard pass, its pipelines in
  // the storm's group, thrown from the foam map's caps): a desktop and a tablet whose water keeps the foam map (waterDetail); a
  // phone never builds it
  crestSpray: { fixed: true, axes: 'form', aliases: '?profile=form:phone (off)',
    why: 'the spray blown off the breaking crests in a storm or a gale (v2/render/crestSpray.js) on a desktop or a tablet with the foam map (waterDetail); none on a phone',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  // --- Regatta's fleet (the race fixes, 2026-11-18) ---
  fleetDetail: { fixed: false, axes: 'form, gpu', aliases: '',
    why: 'the sailboats\' full-detail budget (Regatta\'s rivals, the lake\'s cruising boats and the boats at anchor): every boat 72 px tall or more on a desktop at L0-L1; one on a phone or at L2-L3 (a tablet by its level; v2/regatta/lod.js LOD_BANDS.lite). The rest draw the middle boat',
    tier: (p) => (lite(p) ? 'lite' : 'full') },
  // --- the quality: Setup's quality row when the player has saved none (v2/ui/retiredSettings.js), the phone's Battery as a
  // ceiling the ladder may step under, and the 30 fps pixel raise a tablet keeps (v2/engine/quality.js MOBILE30_CAPS) ---
  qualityDefault: { fixed: true, axes: 'form', aliases: '?profile=form:phone|form:tablet',
    why: 'Setup\'s quality when none is saved: Battery (L2) on a phone or a tablet, Auto on a desktop; a saved choice wins',
    tier: (p) => (p.form === 'desktop' ? 'auto' : 'low') },
  batteryLadder: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'Battery on a phone is a ceiling: the ladder may step L2 to L3 when the phone still misses its 30 fps aim, never above L2; a tablet and a desktop hold L2',
    tier: (p) => (p.form === 'phone' ? 'ceiling' : 'held') },
  extraModes: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'Cruise and Regatta on the cards and the top bar (its Just sail · Cruise menu) on a tablet or a desktop; a phone is a demo of the sailing: Sail alone',
    tier: (p, c) => (phoneOnly(p, c) ? 'off' : 'on') },
  forestThin: { fixed: true, axes: 'form', aliases: '?profile=form:phone',
    why: 'the forest\'s reach at L3\'s (x 0.4) at every level on a phone: the trees stay (they are Lake Tahoe), the far slopes thin; a tablet and a desktop follow the level',
    tier: (p, c) => (phoneOnly(p, c) ? 'on' : 'off') },
  pixelRaise: { fixed: true, axes: 'form', aliases: '?profile=form:tablet',
    why: 'a live tablet held at 30 fps draws more pixels at L2-L3 (0.95 Mpx at DPR 2, 0.6 Mpx at DPR 1.5); a phone keeps the level\'s own caps (L2: 0.7 Mpx at DPR 1.5), a desktop its own',
    tier: (p) => (p.form === 'tablet' ? 'on' : 'off') },
  // --- the load ---
  pipelineDeferral: { fixed: true, axes: '(a live page)', aliases: '?pipes=all (off)',
    why: 'the first frame\'s pipelines first, every plug-in after it, one at a time (every live page; captures and films build all first)',
    tier: (p, c) => (!c.headless && c.flags.filmui !== true && c.flags.pipes !== 'all' ? 'on' : 'off') },
  // the deferred build's parallel compiles (2026-12-02): a cold first visit compiled the first view's deferred groups one at a time
  // for 20 s on an M5 desktop; Chrome compiles off the main thread on a pool, so several in flight cost no frame. iOS WebKit compiles
  // one at a time in its GPU process (a frame could queue behind the batch): it keeps one
  pipelineLanes: { fixed: true, axes: 'quirks', aliases: '',
    why: 'after the first frame, four pipelines compile at once (a browser that compiles off the page\'s thread); ios-webkit: one at a time',
    tier: (p) => (p.quirks.includes('ios-webkit') ? 'one' : 'four') },
  // owner, 2026-11-17: "For phones, the best experience is to build the shaders, then present": a phone builds every pipeline the
  // modes need behind the home card (the lake live beside it), and the modes start only once the build is done; nothing compiles
  // in play. A tablet and a desktop keep the deferral above (the modes start at once; the rest builds in the background)
  buildAllFirst: { fixed: true, axes: 'form', aliases: '?profile=form:phone (on), ?pipes=all (off: all before the first frame)',
    why: 'a phone builds every pipeline behind the home card before Sail, Cruise or Regatta can start (none in play); a tablet and a desktop start at once',
    tier: (p, c, m, get) => (p.form === 'phone' && get('pipelineDeferral') === 'on' ? 'on' : 'off') },
  // PRO (src/ui/captainView.js coachPro, src/ui/chartplotter.js): the switch adds the Coach's bezel marks and subdials and the Chart's
  // COG and laylines to a set mark. A layout row: a desktop and a tablet; a phone has no Pro (its flat controls have no switch, and
  // its small dials stay light: the boat, the sails' colours, SPEED)
  pro: { fixed: true, axes: 'form', aliases: '?profile=form:phone (off)',
    why: 'PRO on a desktop or a tablet: the target angles and the true-wind pip on the Coach\'s bezel, VMG and the target speed in its subdials, COG and the laylines on the Chart; a phone has no Pro',
    tier: (p) => (p.form === 'phone' ? 'off' : 'on') },
  // the sound's front door (v2/engine/audioDoor.js, opened by v2/start.js): the first key or tap while the engine loads makes and
  // resumes the page's AudioContext, so the music never waits for a second click; an iOS or iPadOS browser also asks for the playback
  // session first (the silent switch must not mute the game). Never in a capture (captures are silent)
  audioDoor: { fixed: true, axes: 'quirks', aliases: '?headless (off)',
    why: 'the first gesture during the load starts the sound (the page\'s AudioContext made in it); ios-webkit: the playback session first; off in a capture',
    tier: (p, c) => (c.headless ? 'off' : p.quirks.includes('ios-webkit') ? 'playback' : 'on') },
  // the scene's sample count where 4x MSAA shades every sample (v2/engine/msaaProbe.js: about 4 times the fragment work, the water's
  // pass 118 ms a frame at L0 against 17 ms at 1x): every level draws at 1x there, so the ladder keeps the pixels instead of cutting
  // them, and no second sample count's pipelines are built or switched to in play
  sceneMsaa: { fixed: true, axes: 'quirks', aliases: '?msaa=1|4 (the URL pins the count)',
    why: 'the levels\' own MSAA (4 at L0-L1, 1 at L2-L3); msaa-per-sample: 1 at every level (this GPU path shades each sample at 4x)',
    tier: (p) => (p.quirks.includes('msaa-per-sample') ? 'one' : 'level') },
  // the scene's 4x MSAA resolved by tone (v2/render/resolve.js: each sample weighted by 1 / (1 + its exposed brightness), so a bright
  // sky behind a thin mast or leech keeps the edge's steps). Where the scene draws at 4 samples (L0-L1) at or under 3.4 Mpx
  // (render/resolve.js toneResolveAt; a larger desk frame keeps the hardware resolve); a phone draws no 4x level by default; the
  // msaa-per-sample path draws every level at 1x
  hdrResolve: { fixed: true, axes: 'form, quirks', aliases: '?hdrresolve=0 (the hardware resolve), =1 (on)',
    why: 'the scene\'s 4x samples averaged by tone (render/resolve.js) on a desktop or a tablet at L0-L1 up to 3.4 Mpx; off on a phone and on the msaa-per-sample path; ?hdrresolve=0 the hardware average',
    tier: (p, c) => (c.flags.hdrresolve === '0' ? 'off' : c.flags.hdrresolve === '1' ? 'on' : !desktopLike(p) || p.quirks.includes('msaa-per-sample') ? 'off' : 'on') },
  // SMAA 1x (v2/render/smaa.js) on the frames the scene draws at one sample: an iPad at Battery (L2-L3), the msaa-per-sample desk,
  // any level at MSAA 1. Its three passes cost about 0.5 ms at the iPad's 0.95 Mpx, more than a phone held at 30 fps should pay:
  // a phone only with ?postaa=1 (the A/B)
  postAA: { fixed: true, axes: 'form', aliases: '?postaa=0 (off), =1 (on, a phone too)',
    why: 'SMAA 1x on the frames drawn at MSAA 1 (an iPad at Battery, the msaa-per-sample desk, L2-L3) on a desktop or a tablet; none at MSAA 4; a phone only with ?postaa=1',
    tier: (p, c) => (c.flags.postaa === '0' ? 'off' : c.flags.postaa === '1' ? 'on' : p.form === 'phone' ? 'off' : 'on') },
  // where the deferred pipelines compile when this load's compiles hold the page's thread (held-compiler, seen in its frames: WebKit
  // with a cold shader cache): the card waits for the whole build order (night, storm, the fireworks and the view under the water too),
  // so none compiles in play; elsewhere it waits for the first view's groups and the rest builds in the background
  compileCover: { fixed: false, axes: 'quirks', aliases: '',
    why: 'the home card waits for the first view\'s pipelines; held-compiler: for every deferred group, none compiles in play',
    tier: (p) => (p.quirks.includes('held-compiler') ? 'card' : 'view') },
  levelRetry: { fixed: true, axes: 'quirks', aliases: '',
    why: 'a level settled on the frame interval alone is retried one up, unless this GPU compiles slowly (slow-compiler)',
    tier: (p) => (p.quirks.includes('slow-compiler') ? 'off' : 'on') },
  // v1's sky (classic/src/core/index.js): its atmosphere LUTs are a precompute at load (four heavy passes, the scattering one 32
  // draws). A weak GPU's driver can reset during it, and the load then never ends: a device that lost its GPU in a recent
  // load skips it and draws the plain sky. Any loss before the first frame marks the device (not only one in the sky's
  // steps): the field's losses fell in warm, probe and lut alike, and each of those runs the precompute
  plainSky: { fixed: true, axes: 'quirks', aliases: '?sky=fallback (on), ?sky=full (off)',
    why: 'v1 skips its sky precompute and draws the plain sky on a device whose GPU was lost during a recent load (boot-gpu-loss); never in a capture; ?sky=full forces the full sky',
    tier: (p, c) => (c.flags.sky === 'full' ? 'off' : c.flags.sky === 'fallback' || (!c.headless && p.quirks.includes('boot-gpu-loss')) ? 'on' : 'off') },
});

const attrKey = (n) => `f${n[0].toUpperCase()}${n.slice(1)}`;   // the dataset key: fTownsTier is data-f-towns-tier

export function createFeatures({ profile = pageProfile, doc = globalThis.document, policies = POLICIES } = {}) {
  let ctx = null;
  const fixed = new Map(), published = new Map(), mounts = {};
  const pageCtx = () => { let s = ''; try { s = globalThis.location?.search ?? ''; } catch { /* none */ } const f = toFlags(s); return { headless: f.headless != null, flags: f }; };
  const context = () => (ctx ??= pageCtx());
  const decide = (name) => {
    const P = policies[name]; if (!P) throw new Error(`features: no feature "${name}" (src/core/features.js POLICIES)`);
    if (P.fixed && fixed.has(name)) return fixed.get(name);
    const tier = P.tier(profile.get(), context(), mounts, decide);
    if (P.fixed) fixed.set(name, tier);
    return tier;
  };
  const publish = () => {
    const H = doc?.documentElement; if (!H?.dataset) return;
    for (const n of Object.keys(policies)) {
      if (policies[n].fixed && !fixed.has(n)) continue;
      const t = decide(n), k = attrKey(n);
      if (H.dataset[k] !== t) H.dataset[k] = t;
      published.set(n, t);
    }
  };
  profile.on?.('change', () => publish());
  profile.on?.('publish', () => publish());
  const api = {
    configure(c = {}) { ctx = { ...pageCtx(), ...c }; fixed.clear(); published.clear(); publish(); return api; },
    feature(name) {
      // Live reads still evaluate their own policy. Only a first or changed tier needs a registry-wide refresh.
      const tier = decide(name);
      if (published.get(name) !== tier) publish();
      return { name, tier, on: tier === 'on', fixed: !!policies[name].fixed };
    },
    mounted(name, on) { if (mounts[name] === !!on) return; mounts[name] = !!on; publish(); },
    state() { return Object.keys(policies).map((n) => ({ name: n, tier: decide(n), fixed: !!policies[n].fixed, axes: policies[n].axes })); },
    lines() { return api.state().map((s) => `${s.name} ${s.tier}${s.fixed ? '' : ' (live)'}`); },
    publish,
  };
  return api;
}
export const features = createFeatures();
export const feature = (name) => features.feature(name);
