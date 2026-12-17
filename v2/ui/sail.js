// Sail's screen on v2 (M4): v1's Sail UI mounted on v2's page. What src/deck/index.js, src/controllers/sail.js,
// src/stations/sloop/index.js and src/shell.js put on a v1 Sail page, wired here to v2's sim (v2/sim/boat.js) and the shared
// WindField, with v1's own three-free modules as they are:
//   the top bar          src/ui/viewSwitch.js (Menu, the camera ▾ Chase · Helm · Action, Music, Full, Setup, Wind, the ship's clock)
//   the Calm HUD         src/ui/calmHud.js (the presets, the fade, the fold, H)
//   the skipper's line   src/ui/controlsHint.js with the sloop's skills and words (src/lessons/sail.js)
//   the dials            src/ui/captainView.js (the wind dial) and src/ui/chartplotter.js (the small chart): their DOM is the
//                        raised view over each coaming-end instrument and the source of its face (dialFaces.js)
//   the helm station     v2/ui/station.js (helmStation's cockpit form on v2/render/cockpit.js), src/stations/sloop/
//                        controlPanel.js (SAILS · ANCHOR · REEF · the key), throttleLever.js, tackButton.js, proRecess.js
//                        (the PRO sliders, BINOS, VHF: ui/captain.js), trimPanel.js
//   the views            v2/ui/views.js (Chase, Helm, Action and the moves between), C and the bar's camera menu
//   the wind             keys 1–4 and the bar's Wind picker → WindField.setLevel, as controllers/sail.js
//   the day clock        v2/ui/dayClock.js: the bar's clock opens v1's time menu (src/ui/timeMenu.js), v1's night-sky line
//                        ("The stars come out…" once a night); no fireworks evening (a time event), no target for it
//   the keys panel       v2/ui/keyHelp.js (H or its tab; the keys for what is on top: the boat, Cruise, Tessie, the map, a book, a card)
//   PRO's layer          on the dials themselves (2026-11-28: the Coach's bezel marks and its VMG and TGT subdials, the Chart's COG
//                        and laylines to a set mark; src/core/features.js pro: not a phone); no panel of its own; the passage service stays
// Live pages only (a headless capture has no UI; ?filmui=1 is a live page on the film clock).
//   const ui = createSailUi({ B, windField, clock, rig, terrain, flags, canvas });
//   each frame: ui.update(dt, hands) (before the boat steps: the station's hands go in; hands: main.js's keys and fingers this
//   frame, { steer, pull }, read before it: the skill model sees them, v1's controllers/sail.js), ui.camera(dt, follow) → the pose
import { createServices } from '../../src/sim/core/services.js';
import { FLAGS } from '../../src/sim/core/flags.js';
import { createViewSwitch, barClock, WIND_LEVELS, VIEW_ICONS } from '../../src/ui/viewSwitch.js';
import { reducedNow } from '../sim/steadyCamera.js';   // Reduce Motion: the one accessibility signal
import { anchorageCue } from '../sim/anchorages.js';   // the chart's lit anchorage (the one she is inside)
import { createCalmHud } from '../../src/ui/calmHud.js';
import { createControlsHint } from '../../src/ui/controlsHint.js';
import { reefNow, reefLever, reefWords } from './reefState.js';
import { nextReef } from './autoReef.js';   // the reef selector A · 0 · 1 · 2 (owner 2026-11-17)
import { createControlHints } from './controlHints.js';   // the control hints: the skipper names the switch to flip while it glows (2026-11-28)
import { mountControlTips } from './controlTips.js';   // every cockpit control's pill (name · key) from one table
import { createSkills } from '../../src/sail/skills.js';
import { createWords } from '../../src/ui/words.js';
import { createCaptainView } from '../../src/ui/captainView.js';
import { createChartplotter } from '../../src/ui/chartplotter.js';
import { sharedSailor, SAILOR_URL, drawSailorDial } from './chart/sailor.js';   // the dial's share of the sailor layers
import { cockpitUp } from './cockpitUp.js';   // the cockpit up: the helm line asks for it
import { createDialModules } from './dials.js';
import { mountDialsSky } from './dialsSky.js';   // the two dials as 2D modules (?dials=cockpit: the old dials in the cockpit, one release)
import { trimCue, heelCue, nearestPoi, poiRow, shoreArcs, mountDialsLayout, DIALS_V2 } from './dialsV2.js';   // the dials' north star: the Chart and the Coach
import { probeAround, glanceScale, placeLine } from './chart/chartGlance.js';
import { mountChartBezel } from './proDials.js';   // PRO's bezel round the Chart   // the Chart dial at a glance: north-up, the zoom, the place line
import { showsDials, homeId } from '../engine/modes.js';
import { listed } from '../engine/activities.js';   // the menu card's activity tabs: the activities this device offers
import { MARKS as ACT_MARKS } from './activityMarks.js';
import { flightMenu } from './crafts.js';   // the glider's flights in the craft menu   // a played thing's own view icons
import { proWanted } from './modeSwitch.js';   // the flight the glider flies: ?pro, else Setup's proMode
import { REFUSALS } from './birthplaceCard.js';   // the birthplace move's refusals, in plain words
import { createToolDock, ICONS } from '../../src/ui/toolDock.js';
import { createModality } from '../../src/ui/pointer.js';
import { isCoarse } from '../../src/ui/touchMap.js';
import { touchInit } from '../../src/ui/touchUi.js';
import { deviceKindNow, deviceClasses, ALL_DEVICE_CLASSES } from '../../src/ui/device.js';
import { createControlPanel } from '../../src/stations/sloop/controlPanel.js';
import { steadyOn, steadyUrl } from './steadyHands.js';   // steady hands: the let-go heading hold, on except in a race
import { createPilot, createHelmHud } from './autopilot.js';   // the pilot pad in the cockpit's rudder-readout spot: the round assist key and AUTO's half-moon
import { createAssist } from './assist.js';   // the one assist key: TACK, GYBE, FREE, REFLOAT by the boat's state (owner 2026-11-16)
import { createThrottleColumn } from '../../src/stations/sloop/throttleLever.js';
import { createTackButton } from '../../src/stations/sloop/tackButton.js';
import { createProRecess, demoAllowed, DEMO } from '../../src/stations/sloop/proRecess.js';
import { createTrimPanel, STEP as TP_STEP } from '../../src/stations/sloop/trimPanel.js';
import { LEVEL_BLOW } from '../../src/sim/wind.js';
import { createStation } from './station.js';
import { createViews, VIEWS, VIEW_WORDS, ACTION_ICON } from './views.js';
import { createVeilPaint } from './camDip.js';   // the camera pick's dip on the sunrise veil's twin layer
import { keyAction } from './keys.js';
import { barCap } from './keyMap.js';   // the top bar's "(K)": only keys Sail binds
import { createTheme } from '../../src/ui/theme.js';   // M5e: the instruments' night palette after sunset (auto: −1° / +1° hysteresis)
import { GAME_SPEED, parseV2Flags, liveChartOn as liveChartFlag } from '../engine/flags.js';
import { createDayClock } from './dayClock.js';
import { createKeyHelp } from './keyHelp.js';
import { readMoments } from '../../src/ui/moments.js';
import { createPassage } from '../../src/ui/passage.js';   // the 'passage' service: the mark in force and the leg to it (main.js's beacon reads it)
import { mountSeamanship, seaKey, isLeverKey, SEA_NOTES, homeRefusal } from './seamanship.js';   // #8, #14: the engine's and the tackle's keys, switches and lines (v1's seamanship.js)
import { createSkipperVoice } from '../../src/ui/skipperVoice.js';   // music: the old skipper speaks each hint line once (v1's controllers/sail.js)
import { touchDevice } from '../../src/ui/device.js';
import { attachGrounding } from '../../src/sail/grounding.js';   // Setup's shallow water: v1's assist, sounder and words (three-free)
import { groundTerrain } from '../../src/sim/boat/groundTerrain.js';
import { mountTopBar } from './topBar.js';   // the top bar
import { PLACE } from '../../src/sim/place.js';
import { StatusWatch } from '../../src/ui/statusLine.js';   // U12: v1's status line in the top bar's event line ("Sails coming down…", "Reefing…", "Stop", "Engine off")
import { createThrottleWord } from './throttleWord.js';   // the lever's lit word only while it is touched (owner, 2026-11-14)
import { createFlat } from './flat.js';
import { markLine } from './sailMark.js';   // what a set mark says: "Mark set. Click NAV to sail there."
import { feature } from '../../src/core/features.js';
import { createPhotoShot } from './photoShot.js';   // Photo: the bar's button after Full and P (none on a phone)
import { photoName } from '../../src/ui/photo.js';
import { TEA_HOUSE } from '../sim/teaHouse.js';   // the tea house's spot and name: the enlarged chart's label on a desktop (owner 2026-11-18)
import { setTouchLine } from '../../src/ui/controlsHint.js';   // a phone's flat controls in place of the 3D cockpit (C, owner 2026-11-16)
import { createPhoneQuiet } from '../../src/ui/phoneQuiet.js';   // a phone's quiet skipper (owner 2026-11-16)
import { createLeanSkipper, textKind, helmLineAsk } from './leanSkipper.js';
import { touchHand } from '../../src/ui/hand.js';
import { createFirstHints, FIRST, KIND as FIRST_KIND, h2Line, h3Line } from './firstHints.js';   // the first sail's NAV and irons lines
export const HELM_LINE = 'That\u2019s her ahead \u2014 the Halcyon. You\u2019re at her helm.';   // the two-boats cue's once-ever line (leanSkipper.js 'tip.helm.halcyon')   // the lean skipper (owner 2026-11-17): MUST at once, a tip once ever, no chatter, one line per 20 s
import { PILOT_SAY, navForPoint, LATER_LINE } from './autopilot.js';
import { MARINA_ROUTE } from '../sim/sailOut.js';   // Lakeside Marina's mouth (Sail here home)
import { SAIL_HOME } from '../sim/sailHome.js';
const HOME_WAIT = SAIL_HOME.waitAt;   // where NAV hands her to the harbour pilot home
import { COURSE_KINDS } from '../../src/sim/marks/course.js';   // U15: the course tool's two kinds (the marks' sim is its own chunk: ui/course.js)
import { LAKE_BOX, LAKE_CHART } from './lakeBox.js';   // the whole lake's box and its chart square: the enlarged chart's lake zooms
import { cheapestInsert } from './routeInsert.js';   // Add stop: the cheapest place before the destination
import { saveMute } from './settingsStore.js';   // Conditions' mute is saved
import { forBase, pageFocus } from '../../src/ui/focusStack.js';   // the boat's keys: only those no layer above took
import { LAKE_ATTR } from './lakePage.js';   // a page over the live lake: the bar and the cockpit step aside

const tabStore = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

// the camera menu's icons: Chase the boat from astern, Helm the wheel, Action a sports camera (a box, its lens, a clamp under it)
const CAM_ICONS = Object.freeze({ follow: VIEW_ICONS.boat, helm: VIEW_ICONS.helm, action: ACTION_ICON });
export function createSailUi({ B, windField, clock, cockpit = null, terrain, canvas, views: viewsIn = null, exposure = () => 1, settings = null, sun = () => 20, weather = null, day = {}, music = null, world = {}, afterFrame = null }) {   // world also: race() (Regatta's view and plates), takeHelm() (Cruise's hand-over): the phone's flat controls   // world: the page's pieces the chart and the marks read (main.js): { props (render/raceProps.js), water, raceOn(), kayakMarks() }   // music: the page's (v2/audio/music.js): the bar's Music, the voice's bus   // day: the day clock's page facts ({ fireworks, show, stars, cue }: main.js, v2/ui/dayClock.js)   // settings: the page's store (settingsStore.js; the Calm HUD's preset); M5e: sun() the frame's sun elevation (the theme), weather the Weather menu's state (src/sim/weather/weatherMenu.js)
  const flags = FLAGS;
  const GAME_SPEED_NOW = Number.isFinite(parseFloat(flags.speed)) ? Math.min(8, Math.max(0.1, parseFloat(flags.speed))) : GAME_SPEED;   // engine/flags.js sceneParams' speed
  const services = createServices();
  const once = flags.once !== '0' && flags.once !== false;
  const phys = B.phys, ctl = B.ctl;
  let homePending = false;   // Sail here home: NAV on its way to the waiting spot outside the marina (chartTarget.sailHere)
  const H = document.documentElement;
  touchInit();
  // the device classes (src/ui/device.js; v1's shell): lk-phone, lk-phone-l, lk-tablet, for the JS that reads them (CSS reads the profile's data-*)
  const deviceNow = () => { const kind = deviceKindNow(); for (const c of ALL_DEVICE_CLASSES) H.classList.toggle(c, deviceClasses(kind).includes(c)); return kind; };
  deviceNow(); addEventListener('resize', deviceNow);
  const modality = createModality({ coarse: () => isCoarse() }); services.provide('modality', modality);
  services.provide('player', { phys });
  services.provide('modeOptions', { hud: 'calm' });   // Sail's default (calmHud.js: Calm in Sail and Cruise)

  // the views (deck.js): follow and helm; C, the bar's switch
  const views = viewsIn ?? createViews({ vessel: B.vessel, view: flags.view === 'helm' || flags.view === 'action' ? flags.view : 'follow', followYaw: () => B.follow.yaw });
  let lastUse = 0, t = 0;
  const used = () => { lastUse = t; };
  // the mode on screen (v2/cruise: Cruise's passenger UI takes the page while its autopilot sails; Sail's bar, keys, station,
  // hints and legend step aside, as v1's Cruise mounts none of them until the hand-over)
  let mode = 'sail';
  // a point added (the double-tap mark, a chart target or anchorage, a plan route point): NAV turns itself on and sails her there
  // (ui/autopilot.js navForPoint: Sail only, not a race, not Cruise, whose own autopilot sails, not as Tessie); NAV already on takes the
  // new point up by itself (ui/autopilot.js update). Where it does not turn on, the mark's nudge stays: the line says what comes next
  // and NAV pulses once, calm, when it is off; a pulse waits while the menu or the chart covers the cockpit
  const navNow = () => ({ on: !!services.get('pilot')?.engaged, later: !!services.get('pilot')?.later, touch: !!services.get('modality')?.touch });
  let navPulseWait = false;
  const pulseNav = () => { navPulseWait = true; };
  services.provide('navPulse', pulseNav);
  services.provide('introHold', () => !!world.sailOut?.()?.holding);   // the first sail's intro waits while the marina's pilot is about to cast off or motors her out (src/ui/firstSailGuide.js holdIntro)
  const navToMark = () => navForPoint({ pilot: services.get('pilot'), sailing: mode === 'sail', race: !!world.raceOn?.(), played: !!services.get('played')?.played });
  services.provide('navAuto', navToMark);   // main.js: the double-tap mark (ui/sailMark.js onSet)
  const sailing = () => mode === 'sail';

  // the wind level (controllers/sail.js setLevel): set on the open bay, blown in over ≈ 25 s
  const setLevel = (n) => windField?.setLevel?.(n, { t: B.t, at: { x: phys.state.x, z: phys.state.z }, overS: LEVEL_BLOW.overS * GAME_SPEED_NOW });   // v1: LEVEL_BLOW.overS × timeScale (≈ 25 s of play on the sim's clock)
  const windPick = { level: () => windField?.level ?? 3, set: (n) => setLevel(n) };

  // the sloop's lessons: the skills and the words (src/lessons/sail.js), the quiet hint line under the bar
  let store = null; try { store = once ? globalThis.localStorage ?? null : null; } catch { store = null; }
  const skills = createSkills({ storage: store });
  const words = createWords({ storage: store, skills, mode: flags.words === 'sailor' ? 'sailor' : 'both' });
  services.provide('skills', skills); services.provide('words', words);
  // the skipper's voice (v1's controllers/sail.js): on the music's voice bus, ducking the music; the Conditions mute silences it. Not without
  // the page's music (a ?filmui=1 film, ?music=0): text only
  const voice = music ? createSkipperVoice({ audio: music.core, prefetch: true, base: new URL('audio/skipper/', document.baseURI).href,
    ...(touchDevice() ? { prefetchFirst: 3, prefetchRestGapMs: 4000 } : {}), blocked: () => services.get('captainTools')?.radio?.state?.playing === true }) : null;
  // the anchor's own lines (v2/ui/seamanship.js SEA_NOTES, voiced by tools/v2-sea-voice.py into audio/skipper-v2/): the same voice
  // rules on their own folder; one never talks over the other
  const seaVoice = music ? createSkipperVoice({ audio: music.core, base: new URL('audio/skipper-v2/', document.baseURI).href,
    blocked: () => services.get('captainTools')?.radio?.state?.playing === true }) : null;
  if (voice && seaVoice) { const set = voice.setEnabled.bind(voice); voice.setEnabled = (on) => { seaVoice.setEnabled(on); return set(on); }; }
  // a phone's quiet skipper (src/ui/phoneQuiet.js, owner 2026-11-16): trying to sail = sails up, not made fast, no engine, not aground
  const phoneQuiet = createPhoneQuiet({ storage: store, trying: (s) => !s.held && !B.sea?.held && (s.furl ?? 0) < 0.5 && !phys.engine?.on && B.ground?.state?.mode !== 'aground' });
  // the lean skipper (v2/ui/leanSkipper.js, owner 2026-11-17) on top of the phone's rule: every line on the row by its kind; nothing
  // but a MUST line during a manoeuvre: a tack, gybe, FREE or REFLOAT running, the bow turning through the wind (the tack carry), the
  // sails going up or down, the anchor going down or coming up
  const ANCHOR_WORK = new Set(['falling', 'down', 'weighing', 'up']);   // not 'held' (nor 'stowed'): at anchor is quiet water, so "Anchor's holding." (a tip) can show
  const leanBusy = () => !!world.sailOut?.()?.running || !!assist?.active || !!B.carryKeep ||   // the harbour pilot motoring her out: its one line only (v2/sim/sailOut.js); the first sail's lines after it
    Math.abs((phys.state.furl ?? 0) - furlWantNow()) > 0.03 || ANCHOR_WORK.has(B.sea?.tackle?.state?.anchor?.phase);
  // the first sail's intro is due (v2/ui/firstSail.js: Sail, welcomed, not yet said; never on a ?filmui=1 film, which builds no first sail)
  const firstDue = () => mode === homeId() && flags.filmui !== true && !!settings?.get && settings.get('welcomed') === true && settings.get('introShown') === false;
  let helmLineAt = 3;   // s until the two-boats line is next offered
  const firstHints = createFirstHints();
  // ?stillui=1 (tools/keys-stills.mjs): the Keys page's stills show the controls alone: no skipper's line, keys panel or hover pill, no glow
  const stillUi = parseV2Flags(globalThis.location?.search ?? '').stillui === true;
  if (stillUi && !document.getElementById('lk-stillui-css')) {
    const st = document.createElement('style'); st.id = 'lk-stillui-css';
    st.textContent = '.lk-hint,.lk-help,.lk-help-tab,.lk-ntag{visibility:hidden!important}'; document.head.appendChild(st);
  }
  services.provide('firstHints', firstHints);   // the page tests read its clocks
  let firstAskAt = 2, navGlowFrom = -1, navGlowUntil = -1;   // s until the NAV and irons lines are next offered; the clock (t) NAV's lamp is lit from and until
  const lean = createLeanSkipper({ phone: phoneQuiet, storage: store, busy: leanBusy, firstDue });
  services.provide('lean', lean);
  const hint = createControlsHint({ services, state: () => phys.state, once, skills, words, proKeys: () => pro, pilot: () => B.assists?.pilot !== false, voice, phoneQuiet: lean,
    lean: true });   // the lean key set: no H list (the keys panel shows the keys; Menu › Keys has them all), no H+5/6/7 (Setup › Aids has them), no "hold H" whisper
  // a line with no kind (the shared modules: the bar, the Calm HUD, the logbook's find, the marks, the kayaks, Tessie) gets one from
  // its text before the row sees it (leanSkipper.js textKind: a few tips and refusals, else chatter)
  { const note0 = hint.note, flash0 = hint.flash;
    hint.note = (text, key, speak = null, o = {}) => note0(text, key, speak, o?.kind ? o : { ...o, kind: textKind(text) });
    hint.flash = (text, o = {}) => flash0(text, o?.kind ? o : { ...o, kind: textKind(text) }); }
  services.provide('hint', hint);

  // the dock (toolDock.js): the station's switches read their specs from it (controlPanel.js); its own icons stay hidden in Sail
  const dock = createToolDock({ ready: () => true, hidden: () => true }); services.provide('dock', dock);
  const proOk = feature('pro').on;   // src/core/features.js: a phone has no Pro
  let pro = proOk && flags.pro === '1';
  let sailCourse = null;   // U15: the practice marks (ui/course.js), once the chart has fetched them
  let chart = null;   // the small chart (mountChart, below): Pro's switch reaches it (v1's attachChart: cp.setPro on a change)
  // Pro on and off (v1's controllers/sail.js setPro): only what shows: the chart's Pro marks, the H list redraws (hint.setPro), the
  // PRO recess and the dials read pro. The boat sails the same either way (v2/sim/boat.js reads no Pro), and the four trims stay as
  // they are (who trims them is the crew-trim rule, v2/sim/boat.js owned); a player's own switch (the dock's pro, the PRO recess, the TRIM button: user)
  // tells the page, which saves Setup's proMode (lk-pro, front.js; CAP-2, U6)
  const setPro = (on, { user = false } = {}) => {
    pro = proOk && !!on; chart?.chart?.setPro?.(pro); hint.setPro?.(pro);
    if (user) dispatchEvent(new CustomEvent('lk-pro', { detail: { pro } }));
    return pro;
  };
  if (pro) setPro(true);
  // the switches (seamanship.js's rows): #8, #14: the sails, the anchor, the engine, MOOR and DAWN are v1's seamanship on v2's
  // sim (v2/sim/seamanship.js: B.sea; its keys, dock rows and lines: ui/seamanship.js); the reef here
  const sea = B.sea;
  const seaUi = sea ? mountSeamanship({ sea, services, dock, hint, icons: ICONS, used, statusLine: true, moorSwitch: () => station?.form === 'cockpit', speak: seaVoice ? (text) => { voice?.stop?.(); return seaVoice.say(text); } : null }) : null;
  // the reef now (the physics' target: the player's or the automatic one, whichever is deeper); REEF's tip and the lever say it
  const reefLevel = () => reefNow(phys.state, ctl);
  dock.register({ id: 'reef', key: '', name: 'reef', label: () => reefWords(B.reefSel, reefLevel()), icon: ICONS.reef ?? ICONS.pro, order: 32, action: () => { B.setReef(nextReef(B.reefSel)); used(); }, lit: () => B.reefSel === 'A' || !!B.kdWarn?.(), badge: () => (reefLevel() ? String(reefLevel()) : '') });   // a click steps A → 0 → 1 → 2 → A
  // the cockpit's switches (render/cockpit/rig.js): SAILS in the old key's recess, MOOR · ANCHOR · REEF on the panel; the engine's start / stop on
  // the lever's box. The control hints (ui/controlHints.js): each frame they say which switch is wanted (its lamp glows faintly) and when
  // the skipper's line should say so (once per situation)
  const hints = sea && !stillUi ? createControlHints({ sea, B, pilot: () => !!world.sailOut?.()?.running || !!world.sailHome?.()?.running || !!B.driven, race: () => !!world.raceOn?.() }) : null;
  let hintCue = { sails: false, engine: false };
  // the chart's anchorages (main.js: v2/sim/anchorages.json): hints on the chart only; the one she is inside drawn lit while the chart draws
  const anchorages = world.anchorages ?? [];
  let litSpot = null;
  const chartAnchorages = () => {
    if (world.raceOn?.()) return [];
    const s = phys.state; litSpot = s ? anchorageCue(anchorages, s.x, s.z, litSpot) : null;
    return litSpot ? anchorages.map((a) => (a === litSpot ? { ...a, lit: true } : a)) : anchorages;
  };
  const eng = phys.engine;
  const furlWantNow = () => sea?.furlWant ?? ctl.furl ?? 0;
  dock.register({ id: 'pro', key: '', name: 'pro trim', icon: ICONS.pro, order: 80, action: () => setPro(!pro, { user: true }), visible: () => true });
  // #5, #6: the binoculars and the VHF (ui/captain.js, its own chunk after this one: 'captainTools', v1's service name); until it is
  // in, a press does nothing
  const tools = () => services.get('captainTools') ?? null;
  const binoLit = () => !!tools() && (tools().latched || tools().k > 0.5);
  const radioLit = () => !!tools()?.on;
  dock.register({ id: 'binoculars', key: 'B', name: 'binoculars', icon: ICONS.binoculars ?? ICONS.pro, order: 40, action: () => { const T = tools(); T?.setLatch(!T.latched); } });
  // no 'radio' tool: the VHF speaks by itself and the player never sets it (owner, 2026-11-27)
  dock.register({ id: 'logbook', key: '', name: 'logbook', icon: ICONS.logbook, order: 20, action: () => { services.get('logbook')?.logbook?.toggle?.(); } });   // no key (L went): Menu › Logbook

  // the dials: the wind dial (captainView) and the small chart (chartplotter): the raised views over the instruments
  const dialMods = flags.dials !== 'cockpit' && flags.dials !== 'top';
  const dialsV2 = dialMods;   // the Chart and the Coach (owner, 2026-11-25): the modules' one design; ?dials=cockpit keeps the old dials
  if (dialsV2) mountDialsLayout();
  if (dialMods) mountDialsSky();   // the dials in the sky top-left; the trimmed coaming (render/cockpit/trim.js)
  let heelS = 0;   // the heel, smoothed (about 0.3 s at 60 fps), for the overpowered amber
  const proLayer = () => pro;   // PRO's layer on the dials (none on a phone: no Pro)
  const coach = dialsV2 ? { face: true, pro: proLayer, race: () => !!world.raceOn?.(), cues: (s, posId) => {
    heelS += ((s.heel ?? 0) * 180 / Math.PI - heelS) * 0.05;
    return { main: trimCue(s, 'main'), jib: trimCue(s, 'jib'), heel: heelCue(heelS) };
  } } : null;
  const captain = createCaptainView({ state: () => phys.state, once, always: true,
    ...(dialMods ? { pos: !dialsV2, coach } : {}) });
  services.provide('captain', captain);
  const terrainShim = { heightAt: (x, z) => terrain.field.height(x, z) };
  // Setup's shallow water (v1's src/sail/grounding.js: the assist bears away from a shoal, the sounder, R.'s words), on the boat's
  // own bottom; the boat's hands ask it each frame (v2/sim/boat.js assists.shoal); ?shoal=0 starts it off (v1's row). Not on a ?filmui=1
  // film (the goldens' hud frames: its sounder would change the chart face's DPT reading; v1's rule, captures build no extras)
  const grounding = B.ground && B.assists && flags.filmui !== true && flags.filmui !== '1' ? attachGrounding({ flags }, { phys, ground: B.ground, groundTerrain: (B.groundTerrain ?? groundTerrain({ heightAt: terrainShim.heightAt })) }, { hint, sea: B.sea ?? null }) : null;   // #8: sea as v1's: the assist stands down at anchor, on the lines and coming alongside
  if (grounding) B.assists.shoal = (dt, o) => grounding.update(dt, o);
  if (grounding && B.sea) B.sea.hooks.kedge = () => grounding.kedge();   // #8: J aground kedges off (v1's seamanship hooks.kedge)
  const mountChart = () => {
    if (chart) return chart;
    // the passage plan (feat(v2); v1's attachChart with plan: true): the enlarged chart is the planner. v1's planner
    // and course (ui/plan.js) on v1's navigator chart from the baked grid (ui/planChart.js): both their own chunk, from here
    //, 2026-11-17: "the plan chart loads on first open"; every device): the planner and its whole-lake
    // chart (planChart.bin, 169 KB) come on the enlarged chart's first opening (or its first pick, or planReady: a film, a probe)
    let plan = null, planP = null;
    const planLoad = () => (planP ??= Promise.all([import('./plan.js'), import('./planChart.js')]).then(([{ mountPlan }, { loadPlanChart }]) => {
      plan = mountPlan({ services, cp, flags, clock, chartP: loadPlanChart(), isTouch: () => document.documentElement.dataset.input === 'touch',
        cruisePick: (p) => services.get('cruisePick')?.(p) ?? null,   // Cruise's mark from the chart (v2/cruise/index.js)
        offChart: (p, why) => world.sailMark?.()?.place(p, { line: why === 'route' ? 'No safe course there, so no route. The mark is lit.' : 'Past my chart, so no course. The mark is lit: sail to the light.' }) ?? null,   // Sail's mark (main.js: the beacon on it; drawn on the chart)
        onAdd: () => navToMark() });   // a route point added: NAV takes her there
      plan.setMode(mode);
      return plan.ready;
    }).catch((e) => { console.error(e); return null; }));
    // today's track (#44): the logbook's line (v1's src/sail/logbook.js on v2, ui/logbook.js: a point every 1.5 s of sim time, thinned
    // to one per 20 m past 1,200), plus the boat now, as v1's attachChart (src/sail/chart.js); the chartplotter draws it as v1's
    const nowPt = { x: 0, z: 0, v: 0 };
    const track = () => { const tr = services.get('logbook')?.track ?? [], s = phys.state; nowPt.x = s.x; nowPt.z = s.z; nowPt.v = s.sog; return tr.length ? [...tr, nowPt] : tr; };
    // U15: the practice marks (v1's src/marks/scene.js course tool on the enlarged chart): the marks' sim and their props, their own
    // chunk (ui/course.js), fetched with the chart; a Lay pressed before it lands waits for it. Racing practice: none on a phone
    // (extraModes: it plays Sail alone), so neither the chunk nor Regatta's props are fetched there
    const racing = feature('extraModes').on;
    const courseP = !racing ? Promise.resolve(null) : import('./course.js').then(({ createSailCourse }) => {
      const water = world.water ?? null, wat = (x, z) => (water?.heightAt ? water.heightAt(x, z) : 0);
      sailCourse = createSailCourse({ B, windAt: (x, z, tt) => B.env(tt).windAt(x, z, tt), depthAt: (x, z) => -terrain.field.height(x, z), surface: { heightAt: (x, z) => wat(x, z) },
        note: (text) => hint.note?.(text), time: () => B.t, props: typeof world.props === 'function' ? world.props : world.props ?? null, wantProps: () => world.raceKit?.(), raceOn: () => !!world.raceOn?.() });   //: the props' chunk on the first laid course
      services.provide('marks', sailCourse);
      return sailCourse;
    }).catch((e) => { console.error(e); return null; });
    const courseTool = {
      kinds: Object.values(COURSE_KINDS).map((k) => ({ id: k.name, label: k.name === 'triangle' ? 'Triangle' : 'Windward-leeward' })),
      lay: (kind) => courseP.then((c) => c?.chart.lay(kind) ?? null), clear: () => { sailCourse?.chart.clear(); },
      get laid() { return !!sailCourse?.chart.laid; }, marks: () => sailCourse?.chart.marks() ?? [],
      get next() { return sailCourse?.chart.next ?? null; }, get sequence() { return sailCourse?.chart.sequence ?? []; },
      get label() { return sailCourse?.chart.label ?? null; }, get done() { return !!sailCourse?.chart.done; },
    };
    // U10: v1's night palette (the sun's elevation, src/sail/chart.js), hidden under the logbook and the menu (cards over its
    // corner), the kayakers' marks
    // no Tessie mark on the cockpit's chart dial: Off Fannette's pin carries her tiny logo on the map (ui/chart/tessieGlyph.js)
    // the tea house's name on the enlarged chart (owner, 2026-11-18: desktop only, as the ruin itself: feature('teaHouse'))
    // the Chart dial at a glance (ui/chart/chartGlance.js): the land and the landmarks probed again each 40 m she moves, the zoom
    // stepped from them, the place line from the map's names; north-up (mapGlance: a second one for another dial's map, Tessie's sonar)
    function chartGlance() {
      const up = 'north';
      let at = null, out = null;
      return (s) => {
        if (out && Math.hypot(s.x - at.x, s.z - at.z) < 40) return out;
        const race = !!world.raceOn?.(), bps = services.get('birthplace')?.list?.() ?? [];
        const marks = race ? [] : [...bps, ...anchorages];
        const pr = probeAround((x, z) => terrain.field.height(x, z), s.x, s.z, marks);
        const sc = glanceScale(race ? { landM: pr.landM, markM: 0 } : pr, out?.rimM ?? null);
        at = { x: s.x, z: s.z };
        out = { ...sc, up, place: placeLine(s, { places: bps, landM: pr.landM }) };
        return out;
      };
    }
    const places = feature('teaHouse').on ? { teahouse: { x: TEA_HOUSE.x, z: TEA_HOUSE.z, name: TEA_HOUSE.chartName } } : {};
    const cp = createChartplotter({ terrain: terrainShim, places, boat: () => phys.state, track, targets: () => [], kayaks: () => world.kayakMarks?.() ?? [], areas: () => [],
      sunElevDeg: () => sun(), hidden: () => logOpen() || cardUp(), pro, course: racing ? courseTool : null,
      onPick: (p) => { planLoad().then(() => { return plan?.pick(p); }); }, plan: true,   // v1's: every tap and button of the plan to the planner (the planner loads on the first pick or opening)
      windAt: windField?.sample ? (x, z, t) => windField.sample(x, z, t) : null, time: () => clock?.t ?? 0,   // the barbs: the wind field's 60 s mean
      chartKey: null,   // no N on v2: Menu on the top bar and the chart dial open it
      lake: { bounds: LAKE_CHART, keep: LAKE_BOX, gridM: 40, baseM: 30 },   // the whole lake: two far zooms over its coarse base (the planner charts it all)
      mark: () => world.sailMark?.()?.mark ?? null,   // Sail's double-tap mark on the chart (main.js: the beacon's)
      aids: () => world.navAids?.() ?? [],   // channel markers (v2/sim/channelMarks.js): the buoys' chart symbols
      // the sailor layers' share of the dial (chart/sailor.js drawSailorDial): the 2 m and 5 m lines, rocks, the wreck, the 5 mph line; the file loads at the dial's first draw
      sailor: parseV2Flags(globalThis.location?.search ?? '').chartlayers === false ? null : (g, view, c) => { const st = sharedSailor(SAILOR_URL); st.ask(); return drawSailorDial(g, view, st.data, c); },
      // the anchor seen (2026-11-17): the good anchoring spots (v2/sim/anchorages.js); a tap on one sets it as Sail's mark, the
      // beacon and AUTO's target (main.js navTarget), so AUTO can take her there
      // the one she is inside is drawn lifted (lit)
      anchorages: chartAnchorages,
      // the birthplaces (Phase 1b): the pins on the enlarged chart, "Sail from here" the veiled move (main.js's service)
      pins: () => { const svc = services.get('birthplace'); if (!svc || world.raceOn?.()) return []; const cur = svc.current; return svc.list().map((r) => ({ id: r.id, name: r.name, x: r.x, z: r.z, why: r.why, lit: r.id === cur })); },
      onPin: async (p) => { const r = await services.get('birthplace')?.moveTo(p.id); return r?.ok ? { ok: true } : { ok: false, text: REFUSALS[r?.why] ?? REFUSALS.unknown }; },
      onAnchorage: (a) => { const m = world.sailMark?.(); if (!m) return; m.set(a.x, a.z); navToMark(); hint.flash?.(`${a.name}: the mark is set. ${services.get('pilot')?.later ? LATER_LINE : 'NAV takes her there.'}`, { secs: 5, kind: 'sea.anchorage' }); used(); },
      ...(dialsV2 ? { glance: chartGlance(), mapGlance: chartGlance(), shoreWarn: Object.assign((h, x, z) => shoreArcs(h, x, z), { reach: DIALS_V2.shoreReachM }), cogOn: () => false, laylinesOn: proLayer, bezelOn: proLayer, poi: () => {   // the mini map: the nearest place
        const s = phys.state; if (!s) return null;
        const list = [], tg = world.navTarget?.(), mk = world.sailMark?.()?.mark;
        const rc = !world.raceOn?.() ? plan?.course : null, rw = rc?.active ? rc.route?.[Math.max(0, rc.leg ?? 0)] : null;
        if (rw) list.push({ kind: 'mark', name: '', leg: Math.max(0, rc.leg ?? 0) + 1, x: rw.x, z: rw.z });   // a route under way: the next leg alone, its distance and bearing
        else if (tg && !tg.arrived) list.push({ kind: tg.kind === 'race' ? 'race' : 'mark', name: tg.name ?? '', x: tg.x, z: tg.z });   // the beacon's target: a pin, the race's next mark, the set mark
        else if (mk) list.push({ kind: 'mark', name: '', x: mk.x, z: mk.z });
        if (!world.raceOn?.()) {
          for (const r of services.get('birthplace')?.list?.() ?? []) list.push({ kind: 'birthplace', name: r.name, x: r.x, z: r.z });
          for (const a of anchorages) list.push({ kind: 'anchorage', name: '', x: a.x, z: a.z });
        }
        return poiRow(nearestPoi(s, list), false);   // PRO: the bearing is the bezel's amber chevron (ui/proDials.js)
      } } : {}) });
    // the live chart (Phase 2b; on by default, ?livechart=0 keeps today's card and enlarged chart for one release): the map
    // behind the card at the voyage start and in the menu (v2/ui/chart/mapScreen.js). N and the bar's Chart open the menu, the same screen
    const liveSync = liveChartOn() ? mountLiveChart({ cp, track, courseTool, planLoad, getPlan: () => plan }) : null;
    // PRO's bezel round the Chart (ui/proDials.js): COG and the set mark's bearing as chevrons, the depth on its foot
    const chartBezel = dialsV2 ? mountChartBezel({ pane: cp.el.querySelector('.small'), state: () => phys.state, shown: proLayer,
      mark: () => { const tg = world.navTarget?.(), mk = world.sailMark?.()?.mark; return tg && !tg.arrived ? tg : mk ?? null; } }) : null;
    chart = { chart: cp, bezel: chartBezel, update: (dt) => { if (!planP && cp.toggle?.big && !liveSync) planLoad(); plan?.update(dt); cp.update(dt); chartBezel?.update(); liveSync?.(); }, course: courseTool, courseReady: courseP, get state() { return cp.state; },   // state: v1's chart service's (src/sail/chart.js), the passage's mark (Sail Pro's waypoint)
      get plan() { return cp.plan; }, get planner() { return plan?.planner ?? null; }, get course() { return plan?.course ?? null; }, get planReady() { return planLoad(); }, get planLoaded() { return !!planP; }, setMode: (m) => plan?.setMode(m) };   // v1's chart service's plan and planner (tools/probe_chart.mjs)
    services.provide('chart', chart);
    // U15: the course tool is Sail's (v1's Cruise chart has none): hidden while Cruise has the page (cruise/index.js sets lk-m-cruise)
    if (!document.getElementById('lk-course-v2-css')) { const st = document.createElement('style'); st.id = 'lk-course-v2-css';
      st.textContent = 'html.lk-m-cruise .lk-chart .tools button[data-key="windward-leeward"],html.lk-m-cruise .lk-chart .tools button[data-key="triangle"],html.lk-m-cruise .lk-chart .tools button[data-key="clear"],html.lk-m-cruise .lk-chart .tools .say{display:none}';
      document.head.appendChild(st); }
    return chart;
  };

  // the live chart (Phase 2b): its own chunk; the map screen (ui/chart/mapScreen.js) mounts it in the shell under the card and
  // shows it with the card (the entrance, the menu). Returns the per-frame sync: the enlarged chart's own openers (N, the bar's Chart) open the menu
  function liveChartOn() {
    return liveChartFlag(location.search, !!document.getElementById('lk-load'));
  }
  // the map's cursor reading, layers and wake: your wake kept per device, sampled each step below
  let wakeStore = null;
  function mountLiveChart({ cp, track, courseTool, planLoad = () => Promise.resolve(null), getPlan = () => null }) {
    const sailPlan = () => (mode === 'cruise' ? null : getPlan());   // the passage plan (Cruise has none on the map)
    // line: a string, or null for the mark's own (markLine: "Mark set. NAV is sailing there."); NAV turns itself on (navToMark), and
    // where it cannot (Cruise, a race) the line says "Click NAV" and NAV pulses once
    const markAt = (p, line, { name = '' } = {}) => {
      const m = world.sailMark?.(); if (!m) return { ok: false, why: 'unknown' };
      const was = !!m.mark, n0 = navNow(); m.set(p.x, p.z);
      const on = navToMark() || n0.on, n = { ...n0, on, later: navNow().later };
      hint.flash?.(line ?? `${name}${markLine(was, n)}`, { secs: 5, kind: line ? 'chart.target' : 'mark.set' }); if (!line && !on) pulseNav(); used(); return { ok: true };
    };
    // the open water's card on the live chart (owner, 2026-11-18: "I can no longer set a target on the map"): the depth from the terrain;
    // Set as target is Sail's mark (the beacon, NAV) after the mark's own rule (2 m of water); Add waypoint, Set course and Clear route
    // are the passage plan's (ui/plan.js: the navigator's checks, its route on both charts)
    const depthAt = (x, z) => -terrain.field.height(x, z);
    const LAND = 'That is dry land. Pick open water.', SHOAL = 'Too shallow there. Pick deeper water.';
    const waterCheck = (p) => { const d = depthAt(p.x, p.z); return !Number.isFinite(d) ? null : d <= 0 ? LAND : d < 2 ? SHOAL : null; };
    // Cruise: the navigator's one mark (cruisePick: its own checks, its own line); the chartplotter's setDestination is wrapped so the
    // live chart can draw it too
    let cruiseDest = null;
    const cpSet = cp.setDestination;
    if (cpSet) cp.setDestination = (d) => { cruiseDest = d && Number.isFinite(d.x) ? { x: d.x, z: d.z } : null; return cpSet(d); };
    const setWater = (p, line = null) => {   // a double-click on the water: "Mark set. Click NAV to sail there." (NAV does not start itself: owner 2026-11-15)
      const no = waterCheck(p); if (no) return { ok: false, text: no };
      if (mode === 'cruise') { const r = services.get('cruisePick')?.({ op: 'add', x: p.x, z: p.z }); return r === 'set' ? { ok: true } : { ok: false, text: 'No safe way there for her. Pick another spot.' }; }
      return markAt(p, line);
    };
    // Lakeside Marina's mouth and the spot outside it where NAV hands her to the harbour pilot (v2/sim/sailOut.js MARINA_ROUTE, sailHome.js)
    const nearMarina = (p) => /lakeside marina/i.test(p?.name ?? '') || Math.hypot((p?.x ?? 1e9) - MARINA_ROUTE.entrance[0], (p?.z ?? 1e9) - MARINA_ROUTE.entrance[1]) < 220;
    services.provide('chartTarget', {
      set: (p) => markAt(p, null, { name: `${p.name}: ` }),
      // Anchor here: the mark, and NAV sails her there (the line said so while nothing engaged it; fix 2026-11-18)
      anchor: (p) => {
        const r = markAt(p, `${p.name}: the mark is set. NAV takes her there.`);
        if (r.ok) navToMark();
        return r;
      },
      depth: depthAt, setWater,
      // Sail here (the chart's routing, 2026-11-25): the target, then NAV takes her there at once; the chart stays open and the boat
      // sails under it (the pilot's own routing off land and shoal: sim/autoNav.js); a hand on the helm takes over as with NAV
      sailHere(p) {
        if (mode === 'cruise') return setWater(p);
        // Lakeside Marina (its pin, or a spot by its mouth): home to her berth. Near it the harbour pilot brings her in (v2/sim/sailHome.js);
        // further off NAV sails her to the waiting spot outside the gap first, and the pilot takes her from there
        if (world.sailHomeStart && nearMarina(p)) {
          const r = world.sailHomeStart();
          if (r.ok) return { ok: true };
          if (r.why === 'far') { const m = markAt({ x: HOME_WAIT[0], z: HOME_WAIT[1], name: 'Lakeside Marina' }, 'Lakeside Marina: NAV takes her to the mouth; the pilot brings her in from there.', { name: 'Lakeside Marina' }); if (m.ok) { homePending = true; navToMark(); } return m; }
          if (r.why === 'busy') return { ok: true };   // the pilot already brings her in
          const no = homeRefusal(r.why);   // tied up: "She is already in."; too fresh at the waiting spot: the wind line (on the skipper's row too)
          if (no) hint.flash?.(no, { secs: 6, kind: 'refuse.mark' });
          return { ok: false, text: no ?? '' };
        }
        const no = waterCheck(p); if (no) return { ok: false, text: no };
        const r = markAt(p, p.name ? `${p.name}: NAV takes her there.` : 'NAV takes her there.', { name: p.name ?? '' });
        if (r.ok) navToMark();
        return r;
      },
      async addWaypoint(p) {
        const no = waterCheck(p); if (no) return { ok: false, text: no };
        await planLoad();
        const pl = getPlan(); if (pl) await pl.ready;
        const c = pl?.check(p.x, p.z);
        if (!c) return { ok: false, text: 'The chart is still loading. Try again in a moment.' };
        if (!c.ok && (c.reason === 'route' || c.reason === 'off')) return setWater(p, c.reason === 'route' ? 'No safe course there, so no route. The mark is lit.' : 'Past my chart, so no course. The mark is lit: sail to the light.');   // as the old chart: the mark instead
        if (!c.ok) return { ok: false, text: c.say };
        pl.pick({ op: 'add', x: c.at[0], z: c.at[1] }); used();
        return { ok: true };
      },
      mode: () => mode,
      clearTarget() { if (mode === 'cruise') { services.get('cruisePick')?.({ op: 'clear' }); return { ok: true }; } world.sailMark?.()?.clear?.(); hint.flash?.('Mark cleared.', { secs: 4, kind: 'chart.target' }); return { ok: true }; },
      canWaypoint(p) { const c = getPlan()?.check(p.x, p.z); return c ? c.ok : null; },   // the navigator's verdict now (null: its chart not in yet)
      setCourse() { const pl = getPlan(); if (!pl?.course?.route.length) return { ok: false, text: 'Add a waypoint first.' }; pl.pick({ op: 'set' }); used(); return { ok: true }; },
      clearRoute() { const pl = getPlan(); if (!pl) return { ok: false, text: 'No route to clear.' }; pl.pick({ op: 'clear' }); return { ok: true }; },
      // the route, Google-Maps-like (owner, 2026-12-01): one destination and its stops. A lone Sail here is the mark; a stop added while
      // she sails to it makes a route of the two (the stop first), and NAV sails it leg by leg
      async addStop(p, index = null) {
        const no = waterCheck(p); if (no) return { ok: false, text: no };
        await planLoad(); const pl = getPlan(); if (pl) await pl.ready;
        if (!pl?.course) return { ok: false, text: 'The chart is still loading. Try again in a moment.' };
        const m = world.sailMark?.(), mk = m?.mark ? { x: m.mark.x, z: m.mark.z } : null, n0 = pl.course.route.length;
        if (!n0 && mk) {   // sailing to the mark: [stop, mark], then go (strict: a refusal keeps the mark where it was)
          pl.pick({ op: 'add', x: mk.x, z: mk.z, strict: true });
          if (pl.course.route.length !== 1) { pl.pick({ op: 'clear' }); return { ok: false, text: 'No safe course to your mark from here.' }; }
          pl.pick({ op: 'insert', index: 0, x: p.x, z: p.z, strict: true });
          if (pl.course.route.length !== 2) { pl.pick({ op: 'clear' }); return { ok: false, text: 'No safe course through there.' }; }
          m.clear?.(); pl.pick({ op: 'set' }); navToMark(); used(); return { ok: true };
        }
        if (!n0) return { ok: false, text: 'Pick a destination first.' };
        const lo = pl.course.active ? Math.max(0, pl.course.leg) : 0;
        const at = index ?? cheapestInsert(phys.state, pl.course.route, p, lo);
        if (at < lo) return { ok: false, text: 'That leg is behind her.' };
        pl.pick({ op: 'insert', index: at, x: p.x, z: p.z, strict: true });
        if (pl.course.route.length !== n0 + 1) return { ok: false, text: 'No safe course through there.' };
        used(); return { ok: true };
      },
      async planRoute(p) { world.sailMark?.()?.clear?.(); return this.addWaypoint(p); },   // the destination, nothing moves yet
      newDestination(p) { getPlan()?.pick({ op: 'clear' }); return this.sailHere(p); },   // while sailing: a fresh route, go now
      sailRoute() { const r = this.setCourse(); if (r.ok) { world.sailMark?.()?.clear?.(); navToMark(); } return r; },
      removeStop(i) { const pl = getPlan(); if (!pl?.course?.route.length) return { ok: false, text: 'No route.' }; pl.pick({ op: 'remove', index: i }); return { ok: true }; },
      endRoute() { getPlan()?.pick({ op: 'clear' }); world.sailMark?.()?.clear?.(); return { ok: true }; },   // the planner says its own cleared line
      skipTo(i) { const pl = getPlan(), c = pl?.course; if (!c?.active || i <= c.leg) return { ok: false, text: '' }; for (let k = c.leg; k < i; k++) pl.pick({ op: 'remove', index: c.leg }); return { ok: true }; },
    });
    const host = document.createElement('div'); host.className = 'lk-livechart'; host.hidden = true;
    document.body.appendChild(host);   // the map screen moves it into the shell
    let screen = null, mapBoatLayer = null;
    document.documentElement.classList.add('lk-livechart-on');
    if (!document.getElementById('lk-livechart-host-css')) { const st = document.createElement('style'); st.id = 'lk-livechart-host-css';
      st.textContent = 'html.lk-livechart-on .lk-chart .big{display:none!important}.lk-livechart[hidden]{display:none}'; document.head.appendChild(st); }
    Promise.all([import('./chart/mapScreen.js'), import('../stage/areas.js'), import('../terrain/channel.js'), import('./chart/mapUx.js'), import('./chart/wakeStore.js'), import('../sim/racePlaces.js'), import('./chart/chartModel.js')]).then(([{ mountMapScreen }, { areaOf }, { CHANNEL }, uxMod, { createWakeStore }, placesMod, modelMod]) => {
      if (uxMod) {
        let ls = null; try { ls = globalThis.localStorage; } catch { /* blocked */ }
        wakeStore = createWakeStore({ storage: ls }); services.provide('mapWake', wakeStore);
      }
      const places = [
        { id: 'fannette', name: 'Fannette Island', x: 0, z: 0, line: 'The only island in Lake Tahoe. A stone tea house on its summit.' },
        { id: 'vikingsholm', name: 'Vikingsholm', x: -549, z: 217, line: 'A 1929 house in the old Scandinavian style, at the head of the bay.' },
        { id: 'falls', name: 'Eagle Falls', x: -896, z: 173, line: 'The creek from Eagle Lake falls into the head of the bay.' },
        ...(feature('teaHouse').on ? [{ id: 'teahouse', name: 'Tea house', x: TEA_HOUSE.x, z: TEA_HOUSE.z, zoomClass: 'C', line: 'A 16 ft square stone ruin from 1929.' }] : []),
      ];
      const herWater = areaOf('tessieWaters');
      const seenRows = () => {
        if (!feature('playTessie').on) return [];
        const t = services.get('played')?.get?.('tessie'), s = t?.seen?.(), w = t?.water?.() ?? herWater;
        if (s) return [{ x: s.x, z: s.z, when: 'today' }];   // a note on the chart, not a point (ui/chart/chartLenses.js sightingNotes)
        return w ? [{ x: w.x, z: w.z, text: 'Tessie often seen here' }] : [];
      };
      screen = mountMapScreen({ host, services, ux: wakeStore ? { wake: wakeStore, layers: true, cursor: true, sailor: parseV2Flags(globalThis.location?.search ?? '').chartlayers !== false } : null, mapHint: { seen: () => !!settings?.get('mapHintSeen'), done: () => settings?.set('mapHintSeen', true), sailSeen: () => !!settings?.get('sailHereSeen'), sailDone: () => settings?.set('sailHereSeen', true) }, box: feature('phoneCard').on, glass: feature('chartGlass').on, setupScene: feature('setupScene').on,
        sources: { boat: () => phys.state, track,
          windAt: () => (windField?.sample ? (x, z, over) => windField.sampleWithin(x, z, B.t, over) : null),   // the Wind row's streaks and the lake buoys' arrows
          // the played thing while it is not the boat (Tessie: { x, z, heading, depth }; the glider: { x, z, heading, alt, craft }), with
          // its id: its lens draws its mark and its own track (trail), the boat a quiet second one; the glider's lens its air (flight)
          player: () => { const pl = services.get('played'), p = pl?.played ? pl.pose?.() ?? null : null; return p ? { ...p, as: pl.as } : null; },
          trail: () => { const pl = services.get('played'); return pl?.played ? pl.get?.(pl.as)?.trail?.() ?? [] : []; },
          flight: () => { const pl = services.get('played'); return pl?.played ? pl.get?.(pl.as)?.chart?.() ?? null : null; },
          // Tessie's Sightings (her lens's second pill): the last time the sailor saw her, else her water (stage/areas.js); the form is
          fireworks: () => day.places?.() ?? [],   // the July 4th shows' places and start times: starbursts and notes on the chart (chartLenses.js showNotes)
          seen: () => seenRows(), mark: () => (mode === 'cruise' ? cruiseDest : world.sailMark?.()?.mark ?? null),
          navLine: () => { const pl = services.get('pilot'), m = world.sailMark?.()?.mark, c = sailPlan()?.course; return (m || c?.active) && pl?.engaged ? pl.nav?.line ?? null : null; },   // the pilot's routed line to the target (NAV on: Sail's mark or the route's active waypoint): the planner's legs round land
          // the route and each leg's bend path round land and shoal (the planner's plan, from the active leg on: v2/ui/routeLine.js draws them)
          route: () => { const P = sailPlan(), c = P?.course; if (!c || !c.route.length) return null; const from = c.active ? Math.max(0, c.leg) : 0, legs = P.planner?.plan?.legs ?? []; return { pts: c.route, active: !!c.active, leg: c.leg ?? 0, paths: c.route.map((_, i) => (i < from ? null : legs[i - from]?.path ?? null)) }; },
          anchorages: chartAnchorages, aids: () => world.navAids?.() ?? [], places: () => places,
          beTessie: () => feature('playTessie').on && !world.raceOn?.(),   // Be Tessie on Off Fannette's card (her water's pin): desktop and tablet, never in a race
          channel: () => ({ pts: CHANNEL.pts }), raceMarks: () => (courseTool.laid ? courseTool.marks() : []),
          racePins: () => { if (!world.raceOn?.()) return []; let st = null; try { st = globalThis.localStorage; } catch { /* blocked */ } return modelMod.racePins(placesMod.listCups({ store: st, has: placesMod.hasFrom(feature) })); },
          corners: () => services.get('hunts')?.chart?.() ?? [] },   //: the cups' hunts' corners (◇, filled once found), in every mode   //: the place races' pins (Races layer), only while Regatta is the mode (owner 2026-11-19); Tessie's Deep only where she can go
        ground: { live: feature('chartGround').tier === 'live', heightAt: terrainShim.heightAt, ready: () => terrain.field?.slot?.(1)?.variant === 'full' },
        touch: () => feature('fingerTargets').on, reduced: () => reducedNow(), edgePan: () => feature('chartEdgePan').on,
        offers: (id) => listed(feature).some((r) => r.id === id), deepAt: (x, z) => -terrainShim.heightAt(x, z),   // the activity row's tabs (the activities this device offers) and Tessie's deep pins
        factDate: () => (flags.hour == null ? new Date() : null) });   // the chart's lake fact: the day's; ?hour (a deterministic page): the first
      if (!screen) return;
      // what the binoculars can name and act on (ui/captain.js, ui/binoAim.js): the chart's places (sailed to by their anchorage's water
      // when one shares the name), the anchorages, the route's stops and the mark
      const lookPlaces = (A) => places.map((p) => { const a = A.find((q) => q.name && p.name.toLowerCase().includes(String(q.name).replace(/^the /i, '').toLowerCase())); return { id: `p:${p.id}`, name: p.name, x: p.x, z: p.z, y: Math.max(0, terrainShim.heightAt(p.x, p.z)), r: 120, ...(a ? { go: { x: a.x, z: a.z } } : {}) }; });
      services.provide('chartLook', {
        targets: () => { const A = world.raceOn?.() ? [] : anchorages; return lookPlaces(A).concat(A.map((a, i) => ({ id: `a:${i}`, name: a.name, x: a.x, z: a.z, r: 60 }))); },
        route: () => { const c = sailPlan()?.course; return c?.route?.length ? c.route : []; },
        mark: () => world.sailMark?.()?.mark ?? null });
      screen.chart.on('mark', (p) => { const ct = services.get('chartTarget'), r = ct?.sailHere ? ct.sailHere(p) : setWater(p); if (!r.ok && r.text) hint.flash?.(r.text, { secs: 5, kind: 'refuse.mark' }); });   // a double-click (a double-tap) on the map's water: Sail here's shortcut (the target, NAV on it)
      // the Coach's boat on the map in play (mapBoat.js: the cockpit Coach's own drawing, turned to her heading), in place of the sloop glyph
      import('./chart/mapBoat.js').then(({ mountMapBoatLayer }) => { mapBoatLayer = mountMapBoatLayer({ chart: screen.chart, host, state: () => phys.state, shown: () => !screen.entrance && !host.hidden && !(services.get('played')?.played) && screen.chart.lens?.routes !== false }); }).catch((e) => console.error(e));   // Sail's lens only: as Tessie or the glider the chart draws the boat as a quiet second mark, and another activity's lens picked on the boat draws her plain sloop (no speed, no point of sail)
      services.provide('liveChart', screen.chart);
      services.provide('raceHere', async (id) => { const r = await world.racePlace?.(id); if (!r) return { ok: false, why: 'unknown' }; services.get('menu')?.close?.(); return { ok: true }; });   // a race pin's Race here
      services.provide('mapScreen', screen);
    }).catch((e) => console.error(e));
    // N and the bar's Chart pin the enlarged chart (v1's toggle); with the map screen they open the menu instead: the same screen
    return () => {
      if (!cp.toggle?.big) return;
      cp.toggle.unpin?.();
      const m = services.get('menu');
      if (screen && m && !m.isOpen && m.state === 'gone') m.open?.();
    };
  }

  const pads = { ext: { steer: 0, on: false } };   // the Tack assist's hand (pads.js ext)
  // the pro trim panel shows only once the station has placed it for the layout in force (fix/v2-pro-slider, 2026-11-14: an upright
  // phone's layout has no trim rect, so the panel, never placed, drew at 0,0 over the top bar; v1 leaves it unplaced below the
  // screen there, so v1 hides it on an upright phone and v2 now does the same; the cockpit's PRO recess is its own layer)
  let trimLay = null;
  const trimPlaced = () => { const r = station?.rects; return !!r && r === trimLay && r.form !== 'cockpit' && !!r.trim; };
  const trimPanel = createTrimPanel({ get: () => ({ traveller: ctl.traveller, twist: ctl.twist, backstay: ctl.backstay, jibLead: ctl.jibLead, wing: !!ctl.jibSide }),
    set: (k, v) => { B.setTrim(k, v); used(); }, wing: () => { B.wing(); used(); }, vhf: null, shown: () => pro && trimPlaced(), step: 2 * TP_STEP, wingKey: '' });   // Pro's steps twice v1's; no G on v2
  const logOpen = () => !!services.get('logbook')?.logbook?.isOpen;   // the logbook's card (ui/logbook.js): v1's stations and bar step aside under it
  // the card is up: the in-play Menu card, or a page over the live lake (ui/lakePage.js: Setup and the Help pages from the home card,
  // a book over the card or in play; ui/chart/mapScreen.js sets the attribute): the bar and the cockpit step aside under it
  const cardUp = () => !!services.get('menu')?.isOpen || document.documentElement.hasAttribute(LAKE_ATTR);
  const binoUp = () => !!tools()?.binoUp;   // v1's deck.binoUp: the bar and the station step aside under the glasses
  const chartBig = () => !!chart?.chart?.toggle?.big;   // U9: the enlarged chart takes the screen: the bar and the cockpit fade out and go inert (v1's deck switchShown, station dashHidden)
  const hubUp = () => document.documentElement.classList.contains('v2-rg-hub');   // Regatta's hub (v2/regatta/hub.js) holds the screen as a menu does
  // The chart page (the enlarged chart, pinned: left) and the logbook (its mirror on the right, v2's side card below) are one page at a
  // time (owner 2026-11-17: "make sure the chart page and the log page can't overlap awkwardly"): opening one closes the other,
  // whichever path opened it (the dials, N, L, the bar's Chart, the card's CHART or LOG); pageWatch() settles it each frame
  const logApi = () => services.get('logbook')?.logbook ?? null;
  // the live map (Phase 2b): the chart dial opens the same screen as Menu, Esc and N (owner, 2026-11-18): the live
  // chart centred on the boat with the panel, never the old enlarged chart
  // the map screen's module loads a beat after the dial does: until it does, the class lk-livechart-on (set at mount) says it is coming,
  // and the card opens now (the map follows the shell's state when it mounts); the old pin would draw nothing (its pane is hidden then)
  function openMapScreen() { const m = services.get('menu'); if (!m || !(services.get('mapScreen') || document.documentElement.classList.contains('lk-livechart-on'))) return false; if (logOpen()) logApi()?.close?.(); if (!m.isOpen) m.open?.(); return true; }
  function openChartPage() { if (openMapScreen()) return; if (logOpen()) logApi()?.close?.(); const tg = chart?.chart?.toggle; if (!tg) return; tg.shown = true; if (!tg.pinned) tg.pin(); pageWas.pin = true; pageWas.log = false; }
  function openLogPage() { const tg = chart?.chart?.toggle; if (tg?.pinned) tg.unpin(); logApi()?.open?.(); pageWas.pin = false; pageWas.log = true; }
  const pageWas = { pin: false, log: false };
  function pageWatch() {
    const tg = chart?.chart?.toggle, pin = !!tg?.pinned, lg = logOpen();
    if (pin && lg) { if (!pageWas.pin) logApi()?.close?.(); else tg.unpin(); }   // the one that just opened stays
    pageWas.pin = !!tg?.pinned; pageWas.log = logOpen();
  }
  let dialModules = null;   // made below, once calm is
  let ckUp = false;   // the cockpit up this frame (ui/cockpitUp.js; ui.cockpitUp)
  const dashHidden = () => !sailing() || !!services.get('played')?.played || cardUp() || logOpen() || binoUp() || chartBig() || hubUp();
  // quiet: the phone's flat controls never fade, so "Tap to show the helm" is stale there
  const calm = createCalmHud({ services, settings, getOptions: () => services.get('modeOptions') ?? {}, quiet: () => document.documentElement.classList.contains('lk-flat'), foldKey: false });   // H is the keys panel's (ui/keyHelp.js); the fold tabs fold
  if (dialMods) dialModules = createDialModules({ calm, inMode: () => showsDials(world.modeId?.() ?? homeId()), played: () => !!services.get('played')?.played, open: { chart: () => openChartPage(), log: () => openLogPage() } });
  services.provide('calm', calm);
  services.provide('controls', { hint, get tools() { return { bino: { k: binoUp() ? 1 : 0 } }; }, ctl, get pro() { return pro; } });   // tools.bino.k: v1's shape the Calm HUD reads (it steps aside under the glasses)
  // the keys panel's moments read v1's terrain object (src/ui/moments.js readMoments: the shore's distance, the depth; the landmarks for
  // the binoculars' row): v2's heights and v1's baked lake and landmarks (the logbook's world, its own small chunk)
  import('./logbookWorld.json').then((m) => {   // (no import attribute: Vite serves JSON as a JS module and refuses a json-typed dynamic import)
    const T = (m.default ?? m).terrain;
    services.provide('terrain', { heightAt: terrainShim.heightAt, lake: T.lake, landmarks: T.landmarks, mouth: T.mouth, waterfall: () => T.waterfall });
    if (T.lake?.island) B.setIsland?.(T.lake.island); })   // ENG-2: the island grounds as rock (v1's islandR)
    .catch(() => services.provide('terrain', terrainShim));
  // AUTO's once-only tips (ui/autopilot.js tip; owner 2026-11-17: the beat's first tack): once per device (once per page with ?once=0); a
  // reply to the player's own NAV press, so a phone's quiet skipper keeps it
  const tipSeen = new Set();
  const pilotTip = (id, text) => {
    const k = `lakeshore.v2.tip.${id}`;
    try { if (tipSeen.has(k) || store?.getItem?.(k)) return; store?.setItem?.(k, '1'); } catch { /* blocked: this page only */ }
    tipSeen.add(k); services.get('hint')?.flash?.(text, { secs: 4, kind: `nav.${id}` });
  };
  let pilot = null, apHead = null, assist = null;   // apHead: the pilot pad (createHelmHud); assist: the one assist key's rules (ui/assist.js)
  // the assist's beginner: auto-FREE for the New profile in Sail, and for Beginner aids in a race (owner 2026-11-16)
  const beginner = () => { const r = world.race?.(); return r ? r.aids?.level === 'beginner' : settings?.get?.('profile') === 'new'; };
  const makeAssist = () => createAssist({ B, tack: tackBtn, grounding, beginner, depthAt: (x, z) => B.ground?.depthAt?.(x, z) ?? 10, pilotTurn: () => pilot?.turning ?? null,
    say: (text, kind) => services.get('hint')?.flash?.(text, { secs: 4, kind }) });
  // the pilot's lines: "Plotting a course" is a status (the lean skipper drops it); anything else is a refusal that says why (MUST)
  const pilotSay = (t) => services.get('hint')?.flash?.(t, { secs: 4, kind: t === PILOT_SAY.plotting ? 'pilot.plotting' : 'refuse.pilot' });
  // NAV starts to beat up to a new point: one line on the skipper's row (why she bears away onto a board), 'nav.beat' as the tip;
  // the point's words: a place's name, a route point's number ("point 2"), else "the mark"
  const pilotNote = (t) => services.get('hint')?.flash?.(t, { secs: 4, kind: 'nav.beat' });
  const pointLabel = (tg) => {
    const wp = /^WP\s*(\d+)/.exec(tg?.name ?? '');   // the set course's waypoint ("WP 2 · 3", src/ui/passage.js)
    if (wp) return `point ${wp[1]}`;
    if (tg?.name) return tg.name;
    const r = services.get('course')?.route ?? [], i = r.findIndex((w) => Math.round(w.x) === Math.round(tg?.x) && Math.round(w.z) === Math.round(tg?.z));
    return i >= 0 ? `point ${i + 1}` : 'the mark';
  };
  let station = null, panel = null, proRecess = null, tackBtn = null, throttle = null, thrWord = null, flat = null;
  let controlTips = null;   // the cockpit's pills (ui/controlTips.js): mounted with the station
  // the station waits for the cockpit's asset (streamed beside the first frame); the rig's GPU half is the cockpit's
  function mountStation(rigIn) {
    const fns = { show: (v) => cockpit.show(v), setOpacity: (v) => cockpit.setOpacity(v), setFaces: (c) => cockpit.setFaces(c), faceDrawn: (sd) => cockpit.faceDrawn(sd) };
    const rig = new Proxy(rigIn, { get: (t, k) => (k in fns ? fns[k] : t[k]) });
  const proLit = { binoculars: binoLit, radio: radioLit };
  proRecess = rig ? createProRecess({ get: () => ({ traveller: ctl.traveller, twist: ctl.twist, backstay: ctl.backstay ?? phys.state.backstay, jibLead: ctl.jibLead }),
    set: (k, v) => { B.setTrim(k, v); used(); }, open: () => pro, onPro: () => dock.run('pro'),
    onTool: (id) => { if (id !== 'radio') dock.run(id); }, lit: proLit, onUse: () => used(),
    demo: demoAllowed({ flags, webdriver: !!globalThis.navigator?.webdriver, reduced: reducedNow(), storage: tabStore() }),
    onDemo: () => tabStore()?.setItem(DEMO.key, '1'), step: 0.1 }) : null;   // a scroll notch or an arrow: a tenth of the track (v1 a twentieth; owner 2026-11-16)
  // the panel's switches: in the cockpit (a desktop, a tablet)
  panel = rig ? createControlPanel({ dock, hidden: () => dashHidden() || station?.form !== 'cockpit', onPress: () => {}, dawnFirst: true, words: { pro: 'PRO' },   // one word for the trims' switch: PRO
    lit: { sails: () => furlWantNow() >= 0.5, anchor: () => !!seaUi?.toggles().anchor, moor: () => !!seaUi?.toggles().moor, binoculars: binoLit, pro: () => pro },
    progress: { sails: () => { const f = phys.state.furl ?? 0, w = furlWantNow(); return Math.abs(f - w) > 0.03 ? (w >= 0.5 ? f : 1 - f) : null; }, anchor: () => seaUi?.anchorProgress() ?? null,
      reef: () => { const s = phys.state, d = Math.abs((s.reefing ?? 0) - (s.reef ?? 0)); return d > 0.03 ? 1 - d : null; } } }) : null;
  const cockpitStates = () => ({
    pro: { open: pro, f: proRecess?.shownF, lit: { pro, binoculars: binoLit(), radio: radioLit() } },
    hover: proRecess?.hover ?? null,
    hideTool: { binoculars: !feature('binoculars').on },   // a finger-only device has no binoculars (owner 2026-11-15; src/core/features.js): BINOS's button leaves the 3D cockpit too
    toggles: { sails: furlWantNow() < 0.5, moor: !!seaUi?.toggles().moor, anchor: !!seaUi?.toggles().anchor, reef: reefLever(B.reefSel) },   // ANCHOR: the windlass buttons (a pressed cap, the lower ring amber while she is held, the upper while the windlass hauls)
    reduced: reducedNow(),   // the hint glow holds steady under Reduce Motion (render/cockpit/rig.js HINT_STEADY)
    cue: { ...hintCue, moor: !!sea?.moorAssist?.running },   // the control hints' faint lamps (SAILS, the engine's ring) and MOOR's while the crew brings her in (render/cockpit/rig.js CUE_GLOW)   // REEF: the selector, 0 · 1 · 2 then A at the top, its lamp amber on A (render/cockpit/rig.js)
    reefWarn: !!B.kdWarn?.(),   // K2: the knockdown's warning lights REEF's lamp amber (ease the sails or reef)
    moor: seaUi?.moor() === 'dawn' || (dock.spec?.('dawn') && dock.visible?.('dawn')) ? 'dawn' : null,   // DAWN at anchor after dark (MOOR's button is DAWN's alone: the lines are the MOOR toggle's)
    engine: eng?.state ?? 'off', rpm: eng?.rpm ?? 0, lever: eng?.lever ?? 0,
    tack: { offer: !!tackBtn?.offer, active: !!tackBtn?.active, kind: tackBtn?.kind },
  });
  station = rig ? createStation({ rig, state: () => phys.state, furl: () => ctl.furl ?? 0, hidden: dashHidden, helmView: () => views.view === 'helm' || views.k > 0.5,
    onUse: used, once, flags,
    panelRect: (lay) => { panel?.place(lay.panel, lay.form, lay); throttle?.place(lay.thr, { word: lay.word, knob: lay.knob, eng: lay.eng, steps: lay.steps, litAt: lay.litAt, form: lay.form === 'cockpit' ? 'cockpit' : null }); trimPanel.place(lay.trim); trimLay = lay; },
    jibOn: () => true, fade: () => calm.slotTargets ?? null, free: () => B.free, cockpit: cockpitStates, calm: () => calm, pro: proRecess, exposure,
    open: { chart: openChartPage, log: openLogPage } }) : null;   // the cockpit's dials open their pages (owner 2026-11-17): the chart dial the chart, the wind dial the logbook
  services.provide('station', station); services.provide('panel', panel);
  tackBtn = station ? createTackButton({ pads, state: () => phys.state, rects: () => station.rects, shown: () => station.shown && station.form !== 'cockpit' && views.view !== 'helm' && views.k < 0.5, onUse: used }) : null;   // the cockpit: TACK is the pilot head's key (ui/autopilot.js), the pill stands down
  services.provide('tackBtn', tackBtn);
  // the pilot pad (ui/autopilot.js) in the cockpit's rudder-readout spot (station.apHud): AUTO holds her course or sails to the beacon's
  // target (world.autoNav: sim/autoNav.js); the round key is the assist (ui/assist.js: the auto-tack or gybe, FREE out of irons, REFLOAT
  // aground; the coaming's TACK button is gone: the bake's tackOff)
  assist = makeAssist(); services.provide('assist', assist);
  pilot = createPilot({ B, target: () => world.navTarget?.() ?? null, nav: () => world.autoNav?.() ?? null, tack: assist, say: pilotSay, tip: pilotTip, note: pilotNote, label: pointLabel, harbour: () => (world.sailHome?.()?.running ? world.sailHome() : world.sailOut?.() ?? null) });
  apHead = station ? createHelmHud({ el: station.apHud, pilot, assist, onUse: () => used() }) : null;
  // (the navigator loads at the first AUTO with a target:; pilot.load() still asks for it at once, for a probe)
  services.provide('pilot', pilot); services.provide('apHud', apHead);
  // the throttle (v1's stations/sloop/index.js: sea.actions, the lever's notches, an auto start out of neutral; #14: the engine's own
  // lever, which the seamanship's pre puts into ctl.throttle each step)
  if (panel && eng && sea) {
    // the word wakes on the player's own touch only (throttleWord.js): the column's drag, tap, scroll and arrows here, the + − 0
    // keys below; Cruise's driver and the engine's own rules move the lever without waking it
    const touch = () => thrWord?.wake();
    throttle = createThrottleColumn({ lever: () => eng.lever, engineState: () => eng.state, step: (d) => { sea.actions.step(d); touch(); }, set: (v, o) => { sea.actions.lever(v, o); touch(); }, onUse: () => { used(); touch(); } });
    thrWord = createThrottleWord({ el: throttle.el });
    addEventListener('keydown', (e) => {
      if (e.lkVirtual || !forBase(e)) return;
      const a = seaKey({ code: e.code, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, typing: /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') });
      if (a?.lever) thrWord.hold(true);
    });
    addEventListener('keyup', (e) => { if (isLeverKey(e.code)) thrWord.hold(false); });
    addEventListener('blur', () => thrWord.hold(false));
    panel.attach(throttle); station?.relayout();
  }
  services.provide('throttle', throttle);

    ui.station = station; ui.panel = panel; ui.tackBtn = tackBtn; ui.throttle = throttle; ui.proRecess = proRecess; ui.throttleWord = thrWord;
    if (station) { controlTips = mountControlTips(); ui.controlTips = controlTips; }
    ui.hints = hints;   // the control hints (a page test reads them)
    ui.cockpitStates = cockpitStates;   // #8, #14: what the 3D cockpit draws (the key, the lever, ANCHOR, MOOR): the page test reads it
  }
  // a phone (C, owner 2026-11-16): no 3D cockpit (main.js never loads it on a touch phone), so no station, panel, lever or
  // PRO recess; the flat controls (ui/flat.js) call the same code: the dock, the seamanship, the Tack assist (its pill hidden)
  function mountFlat() {
    tackBtn = createTackButton({ pads, state: () => phys.state, rects: () => null, shown: () => false, onUse: used });
    services.provide('tackBtn', tackBtn);
    assist = makeAssist(); services.provide('assist', assist);
    // the phone's Auto is the desktop's AUTO (owner 2026-11-16): the same pilot, so a double-tap mark or a chart target is sailed to
    pilot = createPilot({ B, target: () => world.navTarget?.() ?? null, nav: () => world.autoNav?.() ?? null, tack: assist, say: pilotSay, tip: pilotTip, note: pilotNote, label: pointLabel, harbour: () => (world.sailHome?.()?.running ? world.sailHome() : world.sailOut?.() ?? null) });
    services.provide('pilot', pilot);   // the navigator at the first Auto with a target
    const overlay = () => cardUp() || logOpen() || binoUp() || chartBig() || hubUp();
    flat = createFlat({ active: () => deviceKindNow() === 'phone-land', hidden: overlay, mode: () => mode, race: () => world.race?.() ?? null, state: () => phys.state, B, views,
      tack: tackBtn, assist, pilot, sea, eng, run: (id) => dock.run(id), onUse: used, canvas, warn: () => !!B.kdWarn?.(),
      lit: { sails: () => furlWantNow() < 0.5, anchor: () => !!seaUi?.toggles().anchor },
      // MOOR: always there, as the anchor's control (the crew looks round on the press: v2/sim/seaCrew.js); the seamanship's one spec
      moor: seaUi ? { lit: seaUi.moorSpec.lit, press: () => { seaUi.moorSpec.press(); used(); } } : null,
      chart: () => { const tg = chart?.chart?.toggle; if (tg) { tg.shown = true; tg.pin(); } },
      takeHelm: () => world.takeHelm?.() });
    services.provide('flat', flat);
    setTouchLine('look', 'Have a look round: drag the water, pinch to come closer');   // one finger looks on the flat controls (ui/touch.js oneLook)
    ui.tackBtn = tackBtn; ui.flat = flat;
  }
  // the day clock's glue (v2/ui/dayClock.js): the time menu, v1's night-sky line (the show is a time
  // event: nothing here touches the clock, the boat or the camera for it)
  const dayClock = createDayClock({ clock, fireworks: !!day.fireworks, show: day.show ?? (() => null), stars: day.stars ?? (() => null), cue: day.cue !== false, moon: day.moon ?? null,
    say: (text) => viewSwitch?.say?.(text),   // no target for the show: no chart destination, no beacon on the jump (owner, 2026-11-18)
    veil: sea?.hooks?.veil ? (op, s) => sea.hooks.veil(op, s) : null,   // a pick jumps under a short fade (owner, 2026-11-18): the sunrise's veil (ui/seamanship.js)
    reduced: () => reducedNow() });   // reduced motion: an instant cut
  // the camera pick's dip (ui/camDip.js): a pick of camera (the bar's menu, C, the phone's buttons) fades the 3D view to dark,
  // cuts, fades back in, on the sunrise veil's twin layer (over the view, under the bar and the HUD); m4.js and Cruise paint it
  const camVeil = sea?.hooks?.dip ? createVeilPaint((op) => sea.hooks.dip(op)) : null;
  if (camVeil) views.setDip(true);
  // the top bar (deck.mountBar)
  const SAIL_CAMS = VIEWS.map((id) => [id, CAM_ICONS[id], VIEW_WORDS[id]]);
  const markPaths = (id) => (ACT_MARKS[id] ?? '').replace(/^<svg[^>]*>|<\/svg>$/g, '');   // an activity's mark (ui/activityMarks.js) as the bar's icon paths
  const ownViews = () => { const p = services.get('played'), t = p?.played ? p.get?.(p.as) : null; return t?.views ? t : null; };
  const ownFlight = () => { const t = ownCrafts()?.flight; return t ? t === 'pro' : null; };   // the glider's flight flown: Sim (true), Arcade (false); null on the boat
  const bayWind = () => { const b = windField?.base; return b ? { kn: b.speedMs / 0.514444, fromDeg: b.dirDeg } : null; };
  const ownCrafts = () => { const p = services.get('played'), t = p?.played ? p.get?.(p.as) : null; return t?.crafts ? t : null; };   // a played thing with crafts of its own (the glider)
  // the camera menu (Cruise's camera drop-down, the same look): the one on screen on the button, Chase · Helm · Action under it
  const viewSwitch = createViewSwitch({
    services, view: () => views.view, set: (v) => { const r = views.set(v); used(); return r; }, moveS: views.dur,
    segments: [], nudge: false,   // no Helm segment to glow: the camera menu names all three
    // the camera ▾: Sail's three; a played thing with views of its own (the glider: its craft's views) lists those while it is played; a
    // view's icon is a camera's id, an activity's mark or its own paths
    views: { get cameras() { const t = ownViews(); return t ? t.views.map(([id, word, icon]) => [id, CAM_ICONS[icon] ?? (icon.startsWith('<') ? icon : markPaths(icon)), word]) : SAIL_CAMS; },
      get: () => ownViews()?.view().view ?? views.view, set: (v) => { const t = ownViews(); if (t) t.setView(v); else { views.set(v); used(); } } },
    subtitle: (text, o) => hint.flash?.(text, o), windPick, hidden: () => !sailing() || cardUp() || logOpen() || binoUp() || chartBig(),
    clock: barClock({ get sun() { return { hour: clock.hour }; } }), clockMenu: dayClock.menu, weatherMenu: weather,
    quiet: () => (hint.current === 'none' || hint.current === 'whisper'), modality: () => modality.hand ?? 'mouse', once,
    music: music ? () => music.player : null,   // the ♪ Music menu: the beds in Sail (v1's createBedMusic), Cruise's playlist in Cruise
    fullKey: false,   // v2 has no Shift+F: the bar's Full button is full screen
    keyCap: (k) => barCap(mode)(k),   // a label names a key only where this mode binds it (no ], ` or L on v2's Sail)
    sound: music?.core ? { toggle: () => saveMute(music.core.toggleMute(), settings) } : null,   // the Music menu's mute: the sound itself (M moors the boat on v2)
  });
  services.provide('viewSwitch', viewSwitch);
  // the top bar: Menu · Full │ the activity ▾ │ the sub-mode ▾ (Just sail · Cruise; flying: the craft ▾) │ the camera ▾ │ Conditions
  const shot = createPhotoShot({ afterFrame, canvas, name: () => photoName(null, clock.hour), share: () => isCoarse() });
  mountTopBar(viewSwitch, { mode: 'sail', hour: () => clock.hour, date: () => PLACE.date, windPick, weather, clockMenu: dayClock.menu,
    photo: shot.on ? { go: () => shot.go() } : null,   // Photo after Full, as in Cruise; a phone has none
    music: music ? () => music.player : () => null,
    radio: null,   // no VHF in the sheet: the radio speaks by itself (owner, 2026-11-27)
    sound: music?.core ? { muted: () => !!music.core.muted, toggle: () => saveMute(music.core.toggleMute(), settings) } : null,   // the sheet's sound on/off (M went)
    // the craft in the sub-mode's place while a played thing flies one of its crafts: its mark and word, its menu the crafts
    // and the flights (Arcade · Sim: Setup's proMode, the PRO recess's own setting; a pick flies from the next launch or retry), then
    // the wingtip smoke's on/off row
    craft: { now: () => ownCrafts()?.craftId ?? null, list: () => (ownCrafts()?.crafts ?? []).map(([id, word, mark]) => [id, word, markPaths(mark)]), go: (id) => ownCrafts()?.switchCraft(id),
      ...flightMenu({ proOk, pinned: flags.pro != null, wanted: () => proWanted(flags, settings), set: (on) => settings?.set?.('proMode', on) }),
      smoke: () => ownCrafts()?.smoking ?? null, toggleSmoke: () => ownCrafts()?.toggleSmoke() },   // the wingtip smoke's row, lit while it smokes (G)
    swap: feature('extraModes').on && { home: true, to: () => 'cruise', go: () => world.swapMode?.(), warm: () => world.warmCruise?.(), show: () => !!world.swapMode && !world.raceOn?.() && !services.get('played')?.played },   // Sail ⇄ Cruise in place; dropped in a race and while another thing is played
    wind: () => ownCrafts()?.courseWind ?? bayWind() });   // the bay's wind (the levels' own reference, the debug line's); a glider course's own while one is flown
  // the conditions the panel's float plan reads and sets (ui/chart/panelPlan.js): the ship's clock, the weather and the wind, the
  // top bar's own quick picks (the time menu's cut under its fade, the Weather menu, the wind's level)
  services.provide('conditions', { hour: () => clock.hour, date: () => PLACE.date, time: dayClock.menu, weather, levels: WIND_LEVELS,
    level: () => windPick.level(), setLevel: (n) => windPick.set(n),
    wind: bayWind });
  views.onChange(() => viewSwitch.used?.());
  // the keys panel: H or its tab, where a keyboard is the hand; the keys for what is on top of the focus stack. The stats button above
  // it opens the system stats in its place (main.js provides 'perfStats', ui/perfHud.js). Out of the way while the page loads, on the
  // first card, the attract reel, a page over the live lake (the boat framed beside it), a glider crash's show until its card, and a
  // veiled entry (the glider's) until its thing plays under the dark: the panel sits over the card, so a Launch from the first card never shows the boat's keys
  const loadState = () => { const l = document.getElementById('lk-load'); return !l || H.classList.contains('lk-nol') ? 'gone' : l.dataset.state ?? 'company'; };   // ?noload: no card
  const keyHelp = createKeyHelp({ focus: pageFocus(), settings, moments: readMoments(services), stats: () => services.get('perfStats') ?? null,
    // out: the loading card went straight to play; data-glider-show: a glider crash's replay and word, a glider end card (living/gliderPlayer.js)
    hidden: () => { const st = loadState(); return (st !== 'gone' && st !== 'out' && st !== 'menu') || H.hasAttribute(LAKE_ATTR) || H.hasAttribute('data-glider-show')
      || !!services.get('activities')?.covering; },
    // pro: the boat's PRO, or a played thing's own flight (the glider's Sim: its rows and tips follow the flight flown, not the pick)
    facts: () => ({ played: services.get('played')?.played ? services.get('played').as : null, cruise: !sailing(), pro: ownFlight() ?? pro, wheel: !!services.get('activities')?.open, sailing: sailing() && !services.get('played')?.played }) });
  services.provide('keyHelp', keyHelp);
  if (!services.get('passage')) services.provide('passage', createPassage({ services }));   // the nav column went (PRO's numbers live on the dials); the passage service stays

  // the keys this page owns beside the boat's (the boat's: the key map, v2/ui/keys.js): C the camera, Space the assist, N the pilot, P a photo
  addEventListener('keydown', (e) => {
    if (e.lkVirtual || !forBase(e)) return;
    const a = keyAction({ code: e.code, shiftKey: e.shiftKey, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, typing: /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') });
    if (!a) return;
    if (a.nav && !sailing() && !services.get('played')?.played) world.takeHelm?.();   // N in Cruise takes the helm, then acts, as J and Y do (Cruise's own listener may have taken it already)
    if (!sailing()) return;
    if (a.photo) { if (shot.on) shot.go(); return; }   // P: Photo (a clean frame; no key on a phone)
    if (a.view) views.next();   // C: Chase → Helm → Action
    else if (a.tack) { e.preventDefault(); if (assist) assist.press(); else tackBtn?.press?.(); }   // Space: the assist key's press (TACK, GYBE, FREE, REFLOAT)
    else if (a.nav) { if (services.get('played')?.played || !pilot) return; pilot.auto(); }   // N: the NAV button's own action (ui/autopilot.js)
    used();
  });

  // round 2 (owner, 2026-11-21: "this UX of G should not exist"): no key, no pill, no drawer row; the crew flies the gennaker
  // (v2/sim/gennakerCrew.js) and says one quiet line as it goes up or comes down (leanSkipper.js 'gk.*': a phone once each a session)
  // the take-over (v2/sim/boat.js owned): the first W/S or R/F with crew trim on says it once a page
  let sheetsSaid = false;
  B.onTakeOver = () => { if (sheetsSaid) return; sheetsSaid = true; hint.note?.('You have the sheets.', null, null, { kind: 'crew.sheets' }); };
  B.onGennaker = (up, said) => { if (said?.said) hint.note?.(said.said === 'up' ? 'Gennaker up!' : 'Gennaker down.', null, null, { kind: `gk.${said.said}` }); };
  // the gust field around the boat for the skill model (v1's sampleGust: at the boat and 150 m out at 45° either side of the bow)
  let gust = null, gustAt = -9;
  const sampleGust = () => {
    if (!windField?.gustAt) return null;
    const s = phys.state, at = (da) => { const h = s.heading + da; return windField.gustAt(s.x + Math.sin(h) * 150, s.z - Math.cos(h) * 150, B.t); };
    return { here: windField.gustAt(s.x, s.z, B.t), left: at(-Math.PI / 4), right: at(Math.PI / 4) };
  };
  // U12: the status line (v1's controllers/sail.js, src/ui/statusLine.js): every action on the boat in plain words in the top bar's
  // event line, at once, with a multi-second job said again each second until it ends. After the boat's step (v1 reads it after
  // sea.pre, before the sim: the same frame's furl, lever and anchor)
  const status = new StatusWatch();
  let crewSaidAt = -9; let upSaidAt = -9, holdTry = null;
  const HOLD_TRY_S = 60;
  let statusNow = null;
  function sayStatus() {
    const a = sea?.tackle?.state?.anchor ?? {}, T = tools(), s = phys.state;
    // the anchor seen: while the crew works the lever or the engine it started, no notch or engine lines (the skipper said
    // "Rounding up to anchor"); "Anchor going down" stays up until the skipper's "Anchor's holding." (v1's "Anchor holding" came
    // at the end of the chain, before it bit)
    const crew = !!sea && (sea.crewHands || sea.crewEngine), crewHeld = a.phase === 'held' && !sea?.holdSaid;
    if (hints && station?.form === 'cockpit') { const h = hints.step(); hintCue = h.cue; if (h.say) seaUi?.say(h.say); } else hintCue = { sails: false, engine: false };   // the control hints: the desktop cockpit's switches only
    const line = status.step({ furl: s.furl ?? 0, furlWant: furlWantNow(), engine: crew ? 'off' : eng?.state, lever: crew ? 0 : eng?.lever ?? 0, anchor: { phase: crewHeld ? 'down' : a.phase, depth: a.depth },
      tackle: sea?.tackle?.mode ?? 'free', bino: !!T && (!!T.latched || T.k > 0.5), radio: T?.channel, reef: s.reef ?? 0, reefing: s.reefing ?? 0, view: views.view, viewWord: `${VIEW_WORDS[views.view] ?? 'Chase'} view` }, t);
    // the crew's own work on the same line: "Rounding up to anchor" while they stop her (said again each second, over the sails'
    // and the lever's lines), and the skipper's "Anchor's holding." in place of v1's "Anchor holding"
    if (sea?.stopping) { if (t - crewSaidAt >= 1) { crewSaidAt = t; const said = `${sea.stopping.line ?? SEA_NOTES.rounding.speak.replace(/\.$/, '')}…`; viewSwitch?.say?.(said, { kind: 'sea.rounding' }); statusNow = { text: said, at: t }; } return; }   // the crew's own words for this stop (the depth, the chain, the breeze: v2/sim/seaCrew.js)
    crewSaidAt = -9;
    if (line && t - upSaidAt < 2.2) return;   // "Anchor's up." stays up 2 s before the sails' own line
    const out = line === 'Anchor holding' && sea?.holdSaid ? 'Anchor’s holding.' : line === 'Anchor up' ? 'Anchor’s up.' : line;
    if (out === 'Anchor’s up.') upSaidAt = t;
    if (out === 'Anchor’s holding.') holdTry = { until: t + HOLD_TRY_S, at: -9 };
    if (out !== line) { viewSwitch?.say?.(out, { kind: out === 'Anchor’s up.' ? 'sea.up' : 'sea.holding' }); statusNow = { text: out, at: t }; seaUi?.armVoice?.(out === 'Anchor’s up.' ? 'up' : 'holding'); if (holdTry) holdTry.at = t; return; }   // the anchor's kinds (ui/seamanship.js SEA_KINDS)
    // "Anchor's holding." is a tip (the lean skipper: once ever, never within 20 s of another line): dropped for the gap, it is offered
    // again each second while she still lies to it (up to HOLD_TRY_S), until the row shows it or the tip is spent
    if (holdTry) {
      const lean = services.get('lean'), spent = !!lean?.state?.seen?.includes?.('sea.holding'), shown = (hint.el?.textContent ?? '').includes('Anchor’s holding');
      if (spent || shown || t > holdTry.until || a.phase !== 'held' || !sea?.holdSaid) holdTry = null;
      else if (!line && t - holdTry.at >= 1) { holdTry.at = t; viewSwitch?.say?.('Anchor’s holding.', { kind: 'sea.holding' }); seaUi?.armVoice?.('holding'); }
    }
    if (line) { viewSwitch?.say?.(line, { kind: status.kind ?? 'status' }); statusNow = { text: line, at: t }; }   // 'reply': the reef set with the sails down   // status: a phone keeps it (it answers the player's own tap)
  }
  // the chart's grid needs the whole terrain: mounted when the stream is done (a capture: at once)
  const ui = {
    services, views, camVeil, station, calm, hint, viewSwitch, captain, panel, throttle, tackBtn, proRecess, trimPanel, skills, words, pads, dayClock, keyHelp, voice, grounding, music, seaUi,
    get cockpitUp() { return ckUp; },   // ui/cockpitUp.js: the cockpit up this frame
    get chart() { return chart; }, get course() { return sailCourse; }, get assist() { return assist; }, get status() { return statusNow; },
    mountChart, setLevel, setPro, get pro() { return pro; }, weather, anchorages,   // anchorages: the chart's hints (the dial's nearest place reads them)
    get mode() { return mode; }, setMode(m) { mode = m === 'cruise' ? 'cruise' : 'sail'; if (mode === 'cruise') { assist?.cancel(); B.station({ free: null }); } H.dataset.lkPlay = mode; /* data-lk-play: Cruise's autopilot sails, so the Tack pill stands down (tackButton.js CSS; owner 2026-11-15) */ services.provide('modeOptions', { hud: 'calm' }); chart?.setMode(mode); if (mode === 'cruise' && sailCourse) { sailCourse.clear(); sailCourse.update(0); } },   // U15: Cruise has no practice marks (v1's Cruise chart has no course tool)   // v2/cruise
    // before the boat steps: the station's hands into the sim (B.station), the Tack pill's frame
    update(dt, hands = null) {
      t += dt;
      theme.update(dt);   // M5e: data-lk-theme=night under the sun's −1° (the station's night ink, the DOM's red set)
      // first in the frame, before any DOM write: the Calm HUD's hover tests read the bar's box (v1's calmHud.js), and a read on a
      // clean layout never forces one
      calm.update(Math.min(0.1, dt));
      dialModules?.update();
      keyHelp.frame();   // the keys panel: its rows again when the page's facts differ, the boat's moments while it is open (ui/keyHelp.js)
      // the cockpit up (ui/cockpitUp.js): the helm line reads it
      ckUp = cockpitUp({ form: station?.form ?? null, stationShown: !!station?.shown, fold: !!calm.fold, preset: calm.mode, modeDials: showsDials(world.modeId?.() ?? homeId()), played: !!services.get('played')?.played || !!services.get('activities')?.entering });
      dayClock.step(dt);   // a time pick's fade and its cut, in every mode (Cruise's sheet picks too), before the frame draws
      if (!sailing()) { flat?.update(dt); chart?.update(dt); return; }   // Cruise: the Calm HUD, the edges (they hide by mode), the chart
      // the two-boats cue (owner, 2026-11-27): one line, once ever, with the cockpit up in Sail; the lean skipper's TIP rule places it
      // (after the first sail's intro, never mid-manoeuvre, its 20 s gap) and remembers it, so asking every 2 s costs nothing
      if (helmLineAsk({ cockpit: station?.form === 'cockpit', up: ckUp, race: !!world.race?.(), pilotRuns: !!world.sailOut?.()?.running || !!world.sailHome?.()?.running }) && (helmLineAt -= dt) <= 0) { helmLineAt = 2; hint.flash?.(HELM_LINE, { secs: 6, kind: 'tip.helm.halcyon' }); }
      flat?.update(dt);   // a phone's flat controls: the arcs' helm and holds go in below
      const helmHeld = station?.steer != null || !!flat?.steering;
      if (!stillUi) {   // the first sail's new lines: NAV after 90 s of the player's own steering, the way out of irons at the first stall (ui/firstHints.js)
        const st = phys.state, pl = services.get('pilot'), touchH = touchHand();
        const want = firstHints.step(dt, { sailing: sailing(), race: !!world.raceOn?.(), pilot: !!pl?.engaged || !!world.sailOut?.()?.running || !!world.sailHome?.()?.running,
          steering: helmHeld || !!hands?.steer, open: !sea?.inBasin && !sea?.berthed, mark: !!world.sailMark?.()?.mark,
          wind: { s: st, engine: !!sea?.engine?.on, aground: !!sea?.aground, held: !!B.driven } });
        if ((firstAskAt -= dt) <= 0) {
          firstAskAt = 2;   // asked every 2 s: the lean skipper's TIP rule places each line and remembers it, so asking costs nothing
          if (want.irons) hint.flash?.(h3Line({ touch: touchH, word: assist?.word || 'FREE' }), { secs: 6, kind: FIRST_KIND.irons });
          if (want.nav && !lean.state.seen.includes(FIRST_KIND.nav)) {
            hint.flash?.(h2Line({ touch: touchH }), { secs: 8, kind: FIRST_KIND.nav });
            if (lean.state.seen.includes(FIRST_KIND.nav)) { navGlowFrom = t; navGlowUntil = t + FIRST.glowS; }   // said: NAV glows faintly while the line is up
          }
        }
        const glow = t < navGlowUntil && (t - navGlowFrom < 0.5 || hint.current === 'flash') && !pl?.engaged && !world.sailMark?.()?.mark;   // the row shows the flash a frame after it is asked
        if (!glow && navGlowUntil > 0) navGlowUntil = -1;
        apHead?.glow?.(glow); flat?.glow?.(glow);
      }
      // steady hands (ui/steadyHands.js): the let-go heading hold, on except in a race; AUTO keeps its own while on
      if (!pilot?.engaged) { const sh = steadyOn({ race: !!world.race?.(), url: steadyUrl(flags) }); if (!!B.assists.pilot !== sh) B.setPilot(sh); }
      tackBtn?.update(dt, { handHeld: helmHeld });
      assist?.update(dt, { handHeld: helmHeld || !!hands?.steer, input: helmHeld || !!hands?.steer || !!hands?.pull });   // FREE's hands; a hand on the helm or a steering key cancels it
      if (assist) { const k = assist.assist?.kind ?? pilot?.turning ?? null; B.station({ free: assist.hands, call: k === 'tack' || k === 'gybe' ? k : null }); }   // (the call: the crew's weight stands the helm for it, sim/crewWeight.js)
      if (flat?.on) B.station({ helm: flat.helm, ext: pads.ext.on ? pads.ext.steer : null, main: flat.take(), jib: 0, mainHold: 0, jibHold: 0, fly: { main: false, jib: false } });   // the rings' drags and taps (rad, + = in)
      else if (station) B.station({ helm: station.steer, ext: pads.ext.on ? pads.ext.steer : null, main: station.take('main'), jib: station.take('jib'), mainHold: station.hold('main'), jibHold: station.hold('jib'), fly: { main: station.takeFly('main'), jib: station.takeFly('jib') } });
      trimPanel.update(dt); proRecess?.update(dt);
      B.gennakerCrew = { race: !!world.race?.() };   // round 2: the crew's gennaker, no flight in a race
      const s = phys.state;
      // DRV-9, U13: the skill model sees the player's own hands, as v1's: the keys and fingers (main.js reads them before this
      // frame's UI), the wheel in the hand, the winches; and the gusts around the boat at 4 Hz (here and 150 m out either bow)
      const hSteer = hands?.steer ?? 0, hPull = hands?.pull ?? 0;
      const skSteer = hSteer ? Math.sign(hSteer) : station?.steer != null ? Math.sign(station.steer) : flat?.helm != null ? Math.sign(flat.helm) : 0;
      const skPull = Math.max(-1, Math.min(1, hPull + (station ? station.hold('main') : 0)));
      if (hSteer || hPull) used();
      if (t - gustAt >= 0.25) { gustAt = t; gust = sampleGust(); }
      skills.update(dt, { twa: s.trueWind.angle, tws: s.trueWind.speed, awa: s.apparentWind.angle, sog: s.sog, heading: s.heading, heel: s.heel,
        mainFill: s.mainFill, mainStall: s.mainStall, boomAngle: s.boomAngle, surf: s.surf, roundUp: s.roundUp, groove: s.groove,
        level: windField?.level ?? null, steer: skSteer, pull: skPull, crew: B.hand.crew, gust, x: s.x, z: s.z, furl: s.furl });
      B.hand.netAfter = skills.netAfter;
      hint.keep?.(B.carryKeep ?? 0);   // DRV-5: the tack carry's keep-turning line
      hint.quiet?.(!!B.fly?.any);      // the skill hints wait while a sheet flies (v1's letFlyOut)
      hint.update(dt);
      viewSwitch.update(dt);
      dayClock.update(dt);   // v1's night-sky line in the bar
      if (navPulseWait && !dashHidden()) { navPulseWait = false; apHead?.pulse?.(); flat?.pulse?.(); }   // NAV's one calm pulse once the cockpit is in view
      captain?.update(dt, { sinceUse: t - lastUse, hands: B.hand.crew ? 'crew' : null, trend: null, nogo: false, cue: hint.current === 'pull' || hint.current === 'ease' ? 'sails' : null });
      pageWatch();   // the chart page and the logbook: one at a time
      chart?.update(dt);
      wakeStore?.sample(phys.state.x, phys.state.z);   // your wake (a point each 12 m)
      sailCourse?.update(dt);   // U15: the tracker, the marks' props
    },
    // after the boat stepped: the station draws the boat's own rudder and sheets, the panel its lit states
    after(dt, hands = null) {
      controlTips?.update(dt);   // a control that mounts later (the chart dial, MOOR) gets its pill
      if (!sailing()) { station?.update(dt); panel?.update(dt); thrWord?.update(dt); apHead?.update(); return; }   // Cruise: the station and its panel fade out (dashHidden), no hands
      if (station) { station.trim('main', hands?.pull ?? 0); station.trim('jib', 0); }
      station?.update(dt); panel?.update(dt); thrWord?.update(dt); apHead?.update();
      if (!apHead) pilot?.update();   // the phone's Auto: the same pilot rules each frame (the desktop's pad runs them in its update)
      // Sail here home from far off: NAV to the waiting spot, then the harbour pilot from there (a hand on the helm meanwhile: no pilot)
      if (homePending) { if (!pilot?.engaged) homePending = false; else if (Math.hypot(phys.state.x - HOME_WAIT[0], phys.state.z - HOME_WAIT[1]) < 150) { homePending = false; pilot.release(); const r = world.sailHomeStart?.(), no = r && !r.ok ? homeRefusal(r.why) : null; if (no) hint.flash?.(no, { secs: 6, kind: 'refuse.mark' }); } }
      sayStatus();
    },
    camera(dt, follow) { return views.pose(dt, follow, B.pose, B.helmLook); },
  };
  const theme = createTheme({ sunElev: sun });   // display auto (red after sunset), normal text size
  ui.theme = theme;
  if (cockpit) cockpit.ready.then((r) => { if (r) { try { mountStation(r); } catch (e) { console.error(e); } } });
  else if (feature('flatControls').on) { try { mountFlat(); } catch (e) { console.error(e); } }
  return ui;
}

