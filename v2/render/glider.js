// The gliders' drawing: the hang glider (render/gliderMesh.js: the wing, the frame, the wires, the harness and the helmet), the
// paraglider (render/paraMesh.js: the canopy, its lines and risers, the seated harness, the helmet) and the sailplane
// (render/sailplaneMesh.js: the wing, the fuselage, the T-tail, the wheels, the cockpit and its canopy), each pilot the kayakers' figure
// (render/gliderPilot.js, on its own twin of their skin pipeline): six pipelines in the 'glider' group, built when the activity is first
// picked (or with the load in a capture that asks for it). The pose names its craft; the paraglider's mesh is built on its first
// frame. The paraglider's canopy, lines and risers swing about the carabiners by the pose's swing (sim/glider/swing.js) and its trailing
// edge bends down with each brake (paraDefl); its pilot sits, hands on the toggles, and stands for the landing.
//   'glider-solid'  lit, opaque, both faces: the sail's top surface in three panels by chord (PANELS, gliderMesh.js: the navy
//                   Dacron leading-edge panel, narrower toward the tips; the film laminate over the cream and a diamond scrim; the cream
//                   trailing-edge Dacron; a navy tip panel over all three), navy piping on the seams and the keel's
//                   centre seam, the batten pockets a shade darker, the cloth sagging a little between the battens' ridges so each bay
//                   catches the light on one side and falls off on the other, a soft gloss with the sky in it, translucent against the
//                   sun; the lower surface cream Dacron with navy outer panels, a navy band behind the leading edge, the keel's navy
//                   pocket, chordwise seams, glowing in its own colours with the sun through the top's panel over it (the top's batten
//                   pockets dark lines through both); dull grey anodised tubes, the carbon basetube with its grip tape, steel fittings and
//                   the carabiner; the harness's Cordura (near-black sides, a charcoal belly, a faded charcoal back panel, its piping a shade over,
//                   grey webbing: the shoulder straps over the shoulders to the chest strap and its buckle, the leg bag's
//                   compression straps, the hang and suspension straps; the zip along each side; soft creases; the armholes bound
//                   round the sleeves), the reserve's container, the full-face helmet (satin grey over a carbon-look chin bar and
//                   lower band, a black rubber seal, trim and visor pivots, a charcoal chin curtain round the neck) and its wide smoked
//                   visor with a bronze mirror on the figure's head. Worn, not new: sun
//                   fade at the nose, dust under the root, scuffed tubes. No maker's mark, no red or green. In the terrain's shadow where
//                   the land's shadow map has it, the faces turned down lit by the sunlit ground; the pilot's things in the pilot's
//                   light (render/pilotLight.js: the sail's shade, the body's capsules, the wing's cover of the sky). Three levels by the
//                   span's size on the screen (LOD_PX), handed over by a 0.5 s screen door (render/lodCut.js): near, mid (the
//                   silhouette), far (the planform). The paraglider's canopy: ripstop nylon in three
//                   colours (cream, a navy centre panel, navy tips: paraMesh.js PARA_DYE), each cell's seams and its sheen on the bulge, glowing
//                   against the sun; the lower skin a shade deeper with the cells' rounded mouths behind the nose; the risers' webbing;
//                   its seated pilot in the canopy's shade (pilotSunShare)
//   'glider-wire'   premultiplied, depth-tested, no depth written: the eight 3 mm wires (the paraglider's 198 lines, colour-coded by
//                   row and thinner up the cascade: render/paraMesh.js LINE_LOOK; its 26 mains alone at the mid level; the sailplane's winch
//                   cable while it is on, pale rope: CABLE) as ribbons facing the eye, at least a pixel
//                   wide with their coverage scaled by their true width, so a far wire thins out instead of crawling
//   'glider-shadow' premultiplied black, no depth written: the wing's and the pilot's soft shadow on the ground or the lake under the
//                   sun (gliderShadow: the planform and the pilot projected along the sun onto the first ground they meet, blurred
//                   by the sun's disc with the distance, fading out 400 to 600 m up)
//   'glider-glass'  premultiplied, depth-tested, no depth written, both faces: the sailplane's canopy over the cockpit and the pilot
//                   (fsGlass: the world by Fresnel, the sun's glint, the acrylic's smoke, the frame's black band at its ends). The sailplane's
//                   skin is white gelcoat polished under a clear coat, mirroring the sky, the horizon and the lake or the land under it, its
//                   navy wing bands and cheat line (SAIL_MARKS)
//                   (render/gliderLook.js envAt), with its control surfaces' gaps and sealing tape, the contest letters on its fin, bugs on
//                   the leading edges and grime on the belly; its cockpit's colour-coded handles and its lit displays; its wing bends up
//                   SAIL_FLEX m a g at the tip
//   'glider-motes'  premultiplied, no depth written: a few pollen and dust motes lifting in a slow spiral at working thermals' bases
//                   near the eye, forward-scattering toward the sun, each at least 1.5 px with its energy kept; and the feet's spray
//                   on a skim (kind 4: fine white drops)
//   'glider-wash'   premultiplied, no depth written: the downwash's ruffled patch on the lake under a skimming wing, its ripples catching
//                   the sky (WASH)
// The wing flexes in the vertex shader (the frame never moves): the tips rise with the load, the trailing edge twists with the weight
// shift (the low wing's edge up), the sail between the battens flattens with speed, and a small flutter at the trailing edge above
// 14 m/s. Lit as the kayaks and the boats (render/kayaks.js COMMON); aerial perspective as every far thing.
//   const R = createGliderRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, kayakRender, height, sun })
//     height(x, z): the ground in m above the lake (negative: the lake bed); sun(): the unit vector to the sun { x, y, z }
//   R.update(pose, motes, count, eye, focal)   once a frame: pose { craft ('hang' | 'para' | 'sailplane'), x, y, z, heading, pitch, bank, n, shift, V,
//                           t, flutter, upright, swing { roll, pitch }, brake [left, right] (the paraglider's), wave (0..1: the pilot's
//                           right hand up and waving after a crash), fold (the hang glider's broken side, the paraglider's collapse),
//                           limbs (a crash's: { hands, feet } in the craft's frame, over the pilot's own targets: sim/glider/tumble.js)
//                           cable (the sailplane's winch cable: world points from its hook to the drum, 3 floats each, or null)
//                           and wash { x, z, ux, uz, k } (the downwash under it on the lake:
//                           its place, the track's unit vector, its strength; or null) }
//                           or null (nothing drawn; t the real seconds, which time the level's fade); motes: Float32Array of
//                           (x, y, z, alpha) × count; eye and focal (px) for the level and the figure's detail
//   R.drawSolid(pass, c)  scene.solid2      R.drawClear(pass, c)  scene.clear: the shadow, the wires, the motes      R.stats
//   lodOfPx(px, last)     the level for a span of px on the screen, with 8 % of hysteresis about last; null past the far limit   pure
//   pilotSunShare(rows, sun, upright, shape)  the share of the sun the paraglider's pilot sees through the canopy (1 none of it in shade)  pure
//   gliderShadow(rows, sun, height, eye, upright, out, shape, canopy) → out filled (SHADE.rec floats) or null (no shadow this frame);
//                                         canopy: the swing's rows (canopyRows) the outline moves by, or null                     pure
//   SHAPES[craft]  { planform, wingY, points(k), transmit }: the outline the shade and the shadow read, its height, the pilot's points
import { terrainInset, chartShader, CHART_FLOATS, TRACE_POINTS, soaringTrace } from './soaringDisplay.js';
import { COMMON } from './kayaks.js';
import { lodDither, lodDraws, lodFade, lodFadeState, LOD_CUT_WGSL } from './lodCut.js';
import { CRAFT_FILE, craftBytes } from './craftModels.js';
import { buildHangMesh, VF, SLOT, HANG, PILOT, GRIP, WIRE, PLANFORM, PANELS, HANG_PT, CURTAIN, POD, CROSSBAR, chordAt, leZ } from './gliderMesh.js';
import { PILOT_LIGHT_WGSL, BODY } from './pilotLight.js';
import { GLIDER_LOOK_WGSL, LOOK, HZ_N, DYE, CRAFT_RIM, throughTint } from './gliderLook.js';
import { buildParaMesh, PARA_DYE, LINE, LINE_LOOK, LINE_ROW, RISER_MAILLON, PARA, PARA_PLANFORM, seatedTargets, seatedHead, paraPilotPoints, chordAt as paraChord } from './paraMesh.js';
import { createCanopyRain } from '../sim/glider/canopyRain.js';
import { indicatedAt } from '../sim/glider/flight.js';
import { SAIL_SHED } from '../sim/glider/tumble.js';   // the sailplane's shed panel's joint and tip as built
import { FX } from '../sim/glider/crashFx.js';   // the crash's mote kinds
import { BRAKE_ARM, BRAKE_TRAVEL, KNOB_CODE, STICK_BASE, stickRotation, buildSailMesh, buildSailCockpit, DOOR, YAW_STRING, PANEL_POD, SAIL_PLANFORM, WING as SAIL_WING, TAIL, CANOPY as SAIL_CANOPY, BODY as SAIL_BODY, COCKPIT_SUN_WGSL, COCKPIT_SUN, FRAME_CODE, sailTargets, sailHead, sailPoints, SEAT, SEAT_BACK, SEAT_PART, WHEELS, SPOILER } from './sailplaneMesh.js';
import { createGliderPilotRender, proneHead, pilotTargets, waveTargets, runTargets, pilotLook, SEAT_HARNESS, PILOT_LOOK, GLOVE, COCKPIT_BOUNCE } from './gliderPilot.js';
import { CAP_FORM, HEAD_LOOK, BRIM_SHADE, FACE_AO } from './pilotHead.js';
import { hexLinear } from './boat/colour.js';
import { poseRows } from '../sim/kayak-clip.js';
import { yawSwing, yawRest } from './yawString.js';

// the pilot's stand-in's colours (linear): the figure's own kit (render/gliderPilot.js PILOT_LOOK), its gloves, a tanned skin and the
// sailplane pilot's cap
export const STAND_IN = Object.freeze({ top: Object.freeze(hexLinear(PILOT_LOOK.kit.top)), trouser: Object.freeze(hexLinear(PILOT_LOOK.kit.shorts)),
  shoe: Object.freeze(hexLinear(PILOT_LOOK.kit.shoes)), glove: GLOVE.palm, skin: Object.freeze([0.30, 0.19, 0.13]), cap: Object.freeze(PILOT_LOOK.cap.slice(0, 3)) });
// the sailplane pilot's sculpted head is drawn with the figure only (its body; the stand-in has its own), never round an eye in it
export const drawsHead = (runs, figure, eyeInHead) => !!runs.head && !!figure && !eyeInHead;
// the solid pass's draws: [count, first, level] for each level drawn (draws(level): the level shown; near: the airframe, the sailplane's
// inside seen through its glass (not while the cockpit model takes its place: cockpit true) and the pilot's stand-in while the figure is
// not drawn, contiguous runs in one draw), then the sailplane pilot's sculpted head with the figure (never round the eye in it)
export function solidRuns(R, draws, figure, eyeInHead, cockpit = false) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    if (!draws(LEVELS[i])) continue;
    if (i > 0) { out.push([R[LEVELS[i]].count, R[LEVELS[i]].first, i]); continue; }
    for (const r of [R.near, R.inside && !cockpit ? R.inside : null, figure ? null : R.proxy]) {
      if (!r) continue;
      const last = out[out.length - 1];
      if (last && last[2] === 0 && last[1] + last[0] === r.first) last[0] += r.count; else out.push([r.count, r.first, 0]);
    }
  }
  if (drawsHead(R, figure, eyeInHead)) out.push([R.head.count, R.head.first, 0]);
  return out;
}
export const MOTES_MAX = 320;
const CABLE_MAX = 32;   // the winch cable's spans at most (living/gliderPlayer.js draws it in 24)
// the winch's cable: 5 mm synthetic rope, its sheath a pale weathered grey (the albedo, linear); a far span keeps minCover of its pixel,
// so the line from the hook to the drum still reads as a line
const CABLE = Object.freeze({ r: 0.0025, alb: Object.freeze([0.42, 0.41, 0.37]), minCover: 0.6 });
// the splash's foam on the lake (crashFx's sheet, kind 6: its radius in the record's y): one thin sheet flat on the water at y m, its
// spreading edge a ring ring wide (a share of the radius) at edge of the alpha, wandering wob of the radius round the sheet and broken
// along its length, a little whiter than the film inside it (fill); its alpha varied by a soft noise lace m across down to grain of it
// (never holes: one sheet, not blotches); at most max (the water shows through it everywhere); its colour a thin film's (albedo alb:
// wet foam over dark water, never cotton-white)
export const FOAM_SHEET = Object.freeze({ y: 0.04, ring: 0.2, edge: 0.42, wob: 0.24, fill: 0.11, lace: 0.7, grain: 0.45, max: 0.18, alb: 0.42 });
// a falling twig from a struck crown (crashFx kind 5): a stick len m long, aspect its width's share, tumbling end over end at spin rad/s;
// a clump of needles (kind 1) a sliver needleAspect as wide as long, never a round dot
export const TWIG = Object.freeze({ len: 0.18, aspect: 0.22, needleAspect: 0.4, spin: 7, alb: Object.freeze([0.16, 0.1, 0.05]) });
// the motes' colours (linear, by kind): a thermal's pollen, a crown's needles (a brown-green: dead and live needles mixed, lit as
// leaves, never black specks nor pale dots), the ground's dust (the dry soil's brown, a haze, never a white cloud), the crash's spray (a grey-blue: water, never snow-white), the feet's spray
export const MOTE_ALB = Object.freeze([[0.9, 0.82, 0.62], [0.14, 0.15, 0.06], [0.34, 0.27, 0.19], [0.55, 0.62, 0.66], [0.85, 0.9, 0.95]].map(Object.freeze));   // the thermals' 160, then the feet's spray (sim/glider/skim.js) or the crash's particles (sim/glider/crashFx.js)
// the sailplane's wing bends up with the load: its tip SAIL_FLEX m per g over the 1 g shape
export const SAIL_FLEX = 0.30;
// the harness's armholes: the pod is open within this of each upper arm's bone (m)
export const ARMHOLE_M = 0.072;
// the harness's webbing and trim (m): the webbing's width, where each shoulder strap meets the chest (half spacing at the collar and
// at the chest strap, its z), the chest strap's width, the buckle's half sizes (across, along) and the armholes' bound edge
export const HARNESS = Object.freeze({ webM: 0.045, chestX: Object.freeze([0.10, 0.105]), chestZ: -0.38, chestWebM: 0.025, bindM: 0.014 });
// the pod's cloth: the back's centre panel's seams (m across from the keel line) and the weave's share of the nylon's light up close
export const POD_CLOTH = Object.freeze({ seamX: 0.07, weave: 0.2 });
// the leg bag's compression straps: their places along the body (m, the wing frame's z), the webbing's width, each ladder-lock buckle's
// place out on the side and its half sizes (across, along)
export const POD_STRAP = Object.freeze({ z: Object.freeze([0.62, 0.98]), webM: 0.038, buckleX: 0.12, buckle: Object.freeze([0.022, 0.026]) });
// the harness's webbing (linear): black nylon under the pod's Cordura, its weave's ribs (their pitch along the strap, m; their share of
// its colour), the bar-tack thread a grey over it (the pale grey of the old straps read as stickers), its satin sheen (rough: the woven
// nylon's, against the Cordura's matte) and the strap's shade on the bag either side where it cinches it (shadeM: its reach, m; shade: how dark)
export const WEB = Object.freeze({ nylon: Object.freeze([0.008, 0.008, 0.010]), ribM: 0.0025, rib: 0.3, thread: Object.freeze([0.16, 0.16, 0.165]), rough: 0.55, shadeM: 0.012, shade: 0.4 });
// the pod's Cordura (linear): one cloth from the chest to the end, its sides a navy near black, the belly a shade apart (a competition pod's
// dark kit, so its folds and seams read in the sun, never a pale float); the piping and the zip's tapes a grey a shade over it (a pale
// piping outlined the pod like a toy's moulding). Its seams run along the bag by its UV map's place round the body (u: 0 the top, ±1
// the belly's centre; Blender's): the back panel inside back, the zip along each flank at zip (its tapes tape either side), the
// belly's piped seam at belly; never by the normal (a fold turned a normal's line into rings round the bag)
export const POD_SIDE = Object.freeze({ side: Object.freeze([0.013, 0.015, 0.024]), belly: Object.freeze([0.017, 0.019, 0.028]),
  pipe: Object.freeze([0.032, 0.034, 0.042]), tapeC: Object.freeze([0.045, 0.047, 0.054]), back: 0.30, zip: 0.55, tape: 0.016, bellyU: 0.80 });
// the pod's folds (m): the cloth bunched at the waist where the pod bends and behind the knees (their z, the band's half width), the
// folds' height and their spacing along the body, large enough to shade at a chase camera's 2 m; cavity: how much darker a trough's
// cloth is than a crest's; lumpM: the slack lumps' height along the leg bag (they break the pod's outline); uneven: how far each fold's
// depth runs apart from the next (0 … 1: some folds deep, some gone, never the even rings of a caterpillar); sheen: the nylon's grazing
// sheen (matte: a high one ringed the pod's outline like a pool float's); crease: the long soft creases' height down the body (m);
// pull: the straps' tension creases over the back (height, spacing, how far back they run, m); gather: the cloth bunched either side of
// each leg strap where it cinches the bag (the ridges' height, their distance from the strap's middle, their half width, m); lumpK: the
// lumps' rate along the body (per m: a few long slack bulges, so the chase camera's outline wanders); end: the bag's rounded end
// (z where its folds start to fade, where they are gone, m: the cloth pulled taut over it); knee: the folds' share
// behind the knees against the waist's; spiral: how far a fold turns round the body along its length (rad per rad: diagonal folds, never
// rings); long: the taut cloth's long creases (their height, m; how many per radian round the body; their rate along it, per m); cinch: how far each leg strap pulls the cloth in under it (against the gathers' ridges: a light cinch, never a
// caterpillar's waist between segments)
export const POD_FOLD = Object.freeze({ m: 0.009, waveM: 0.14, waistZ: 0.10, kneeZ: 0.62, waistW: 0.18, knee: 0.25, spiral: 2.4, cavity: 0.25, lumpM: 0.008, lumpK: 2.6, uneven: 0.85, sheen: 0.06, crease: 0.007,
  end: Object.freeze([1.22, 1.5]), long: Object.freeze([0.006, 1.3, 1.1]), cinch: 0.1,
  pull: Object.freeze([0.004, 0.06, 0.45]), gather: Object.freeze([0.003, 0.045, 0.025]) });
// the chest strap's quick-release buckle, on the strap (m: half sizes across and along it): its body and corner radius, the black
// tongue in its middle, the webbing's bar slot in the tongue (half sizes, its offset along), the squeeze tabs (from across, their
// width, half length) and their ribs' pitch, how far the body stands off the webbing and its bevel's width
export const BUCKLE = Object.freeze({ body: Object.freeze([0.03, 0.019]), corner: 0.007, tongue: Object.freeze([0.012, 0.0165]), slot: Object.freeze([0.0075, 0.0022, 0.009]),
  tabs: Object.freeze([0.019, 0.008, 0.011]), rib: 0.0032, raise: 0.003, bevel: 0.004 });
// the helmet's paint: a sun-faded mid grey in a satin finish, light enough that its vents and its carbon band read over the dark pod
// from the chase camera (an anthracite shell read as a plain dark ball there) (linear; its clear coat's share coat and roughness: a gloss
// blue metallic read as a toy's ball), the carbon-look band's top edge (the direction's height from the centre at the sides,
// rising by rise toward the nape), the visor pivots (the disc's centre as a direction: across, up and forward, just behind the visor's
// side edge; its radius in the direction's units: a round black disc with a black screw, never a lit slot), the visor's bronze mirror and the
// shell's vents (a plain ball from the chase camera without them); gloss: the clear coat polished by the wind and the hands over the
// crown and dull low on the sides (its roughness and its share from low to crown, by the direction's height over gloss.y), so the shell's
// sheen runs as a gradient, never one even satin; flash: the two-tone shell, a dark lower panel behind the visor under a line swept
// from over the visor's top back and down toward the nape (the line's height lo + slant × d.z − taper × d.z², the gap to its pin line
// over it, how far forward the panel runs in d.z, its colour); scratch: the coat's fine scuffs (lines per direction unit, the share of the shell they
// cover, how much paler a scratch is), most on the sides and the back where a helmet is set down
export const HELMET = Object.freeze({ shell: Object.freeze([0.17, 0.172, 0.176]), coat: 0.15, rough: 0.55, band: Object.freeze({ y: -0.34, rise: 0.30 }),
  pivot: Object.freeze([0.93, 0.18, 0.30, 0.10]), mirror: Object.freeze([0.05, 0.042, 0.03]),
  gloss: Object.freeze({ rough: Object.freeze([0.62, 0.30]), coat: Object.freeze([0.10, 0.40]), y: Object.freeze([-0.3, 0.8]) }),
  flash: Object.freeze({ lo: 0.32, pin: 0.035, slant: 0.42, taper: 0.1, x: 0.6, colour: Object.freeze([0.030, 0.031, 0.034]) }),
  scratch: Object.freeze({ k: 55, share: 0.45, lift: 0.9 }),
  pin: Object.freeze([0.23, 0.232, 0.238]),   // the pin lines: a shade over the shell (silver ones read as a toy's white trim)
  // the vents, in the shell's direction from its centre: the crown's slots (across, their half length along, their middle along; a
  // second pair further out at crown2 across), the rear exhausts (across, up, their half height), the slots' half widths (crown, rear),
  // the moulded lip round each (its width in the direction's units, its height, m)
  vents: Object.freeze({ crown: Object.freeze([0.13, 0.32, -0.38]), crown2: 0.4, rear: Object.freeze([0.28, 0.12, 0.1]), half: Object.freeze([0.06, 0.09]), lip: 0.06, lipM: 0.0015 }) });
// the sail's tension wrinkles (m: their height at 1 g, each ridge its own share of it; the cloth pulled from the nose and from each
// tip): ridges fanning aft from the nose (noseN of them across a half circle's angle, fading over noseL m) and in from each tip's
// leading edge (tipN, tipL); a ridge is gone where a pixel covers a quarter of its spacing; lower: the lower skin's share. The film's
// X-ply: its dark fibres' pitch and width (m) and how much of the light they take
export const WRINKLE = Object.freeze({ m: 0.0025, noseN: 22, noseL: 1.6, tipN: 16, tipL: 1.1, lower: 0.4 });
export const XPLY = Object.freeze({ pitchM: 0.08, wM: 0.0025, dark: 0.6 });
// the light through the hang glider's sail (gliderLook.js cloth): the share of the far face's sky light that comes through (the sun's
// always does, by PANELS.transmit), the share the frame inside the sail (the keel, the crossbar: CROSSBAR) takes of it, and the share
// a batten takes (its tube's half width battenM, m)
export const SAIL_THROUGH = Object.freeze({ sky: 1.0, frame: 0.6, batten: 0.8, battenM: 0.010 });
// the film laminate's gloss: a crinkled, scrim-backed sheet, not a pane. Its mirror a share (sheen) of the Fresnel's, blurred over
// blur rad of the world (the sky and the shore soft in it, never a sharp streak), the sun's highlight a broad lobe (rough)
export const FILM = Object.freeze({ sheen: 0.3, blur: 0.25, rough: 0.5 });
// the anodised tubes: a dark grey oxide over the metal, shaded as a dielectric satin (its sheen the sun's colour on a dark grey, never a
// metal's mirror tinted by the low sun: that read beige, a painted part's colour) at this roughness
export const TUBE_ROUGH = 0.8;
// how much of the sky's mirror and the sun's highlight the oxide's satin drops (shadeM's fabric term): a low sun's glowing sky in a
// dielectric's full mirror tinted the dark tubes tan
export const TUBE_MATTE = 0.8;
// the camber's slope added once more to the top surface's shading normal (1: twice the true slope's tilt)
const FILM_CAMBER = 1.0;
// the hang glider's broken wing after a hard crash (the pose's fold: its side, the amount 0 … 1, living/gliderCrash.js): outboard of
// hingeU of the half span the wing turns up about a line along the keel by deg at the full amount, bending over bendU of the half span
// (a tube bent and a sail creased over a span, never one sharp fold), and back by sweep of the distance it turns through (the leading
// edge snapped at the crossbar's end); the broken side's sail slack: rippled down by slackM toward the trailing edge, slackK rad per
// unit of span
export const HANG_FOLD = Object.freeze({ hingeU: 0.42, bendU: 0.22, deg: 65, sweep: 0.35, slackM: 0.12, slackK: 38 });
// the paraglider's canopy deflating after a crash (the pose's fold for the paraglider: 0 flying … 1 collapsed, sim/glider/tumble.js):
// its span drawn in by span and its chord by chord, the cloth slumped sagM down over the lines' ends, then laid flat (lay) and
// crumpled crumpleM up and down in soft folds (waveK rad per m); the line ends on the cloth move with it
export const COLLAPSED_NO_SHADOW = 0.3;
export const PARA_COLLAPSE = Object.freeze({ span: 0.45, chord: 0.35, sagM: 0.8, crumpleM: 0.35, lay: 0.85, waveK: Object.freeze([2.1, 3.3, 1.7, 1.3]) });
export const FLEX = Object.freeze({ rise: 0.10, twist: 0.06, scallop: 0.006, flutter: 0.004, flutterHz: 9, vTrim: 12.0, maxM: 0.25 });
// the levels by the span's size on the screen (px): near at 160 px or more, mid down to 16, far down to 3, none under (8 % of
// hysteresis about the last level); and the 6 km draw limit
export const LOD_PX = Object.freeze({ near: 160, mid: 16, far: 3, hyst: 0.08, drawM: 6000 });
const LEVELS = ['near', 'mid', 'far'];
// the shadow: none with the sun under 3°, full from 8°; its darkness on land and on the lake; faded out from 400 to 600 m along the sun;
// blurred by the sun's disc (0.53°) with the distance and never sharper than softM (a landed wing's shadow a knife-edged dark strip
// on the photo's soft ground read as a fault, not a shadow), a 1.44 m chord keeping chord / (chord + blur) of its dark; drawn within 1.2 km
// of the eye; the pilot a capsule of radius pilotR; the march along the sun (each step drops half the height left, stepM to capM)
const DEG = Math.PI / 180;
export const SHADE = Object.freeze({ sunY: Object.freeze([Math.sin(3 * DEG), Math.sin(8 * DEG)]), land: 0.55, water: 0.38, fadeM: Object.freeze([400, 600]),
  disc: Math.tan(0.53 * DEG), softM: 0.35, chordM: 1.44, eyeM: 1200, pilotR: 0.2, stepM: 4, capM: 40, steps: 24, bisect: 6, rec: 28 });
const f = (x) => x.toFixed(4), v3 = (a) => `vec3f(${a.map(f).join(', ')})`, v2 = (a) => `vec2f(${f(a[0])}, ${f(a[1])})`;
const norm3 = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
// vec4 a glider: three pose rows; (n, shift, V, t); (flutter, upright, the paraglider's pilot's sun share, the sailplane's climb m/s: its vario); the helmet's three rows in the wing
// frame; the levels' screen-door codes (near, mid, far: render/lodCut.js lodDither); the shadow (SHADE.rec floats: gliderShadow); the
// canopy's three rows in the wing frame (its swing about the carabiners; the hang glider: none); (brake left, brake right, craft: 0 the
// hang glider, 1 the paraglider, the land's share under it: landShare); the downwash on the water (x, z, the track's unit x, z), (its strength 0..1, the time, the wheels, the broken wing); stick rotation, chart origin and heading; the skyline's ring
// and its waterline's (horizonRing); (the craft's height over the ground under it, the sailplane's airbrakes 0..1, 0, 0); the sailplane's
// shed panel (its side −1 port, 1 starboard, 0 none; its joint's x, y, z), (its tip's x, y, z, 0) in the airframe's frame
const CR = 9 + SHADE.rec / 4, PR = CR + 3, WR = PR + 1, STICK_ROW = WR + 2, CHART_ROW = STICK_ROW + 1;
const HR = CHART_ROW + 1, GR = HR + HZ_N / 2, SR = GR + 1, RAIN_ROW = SR + 2, REC = RAIN_ROW + 1;
// The grid follows the fixed record. Only complete changes require a second upload.
const TRACE_OFFSET = REC * 16 + CHART_FLOATS * 4;
const INSTANCE_BYTES = TRACE_OFFSET + TRACE_POINTS * 16;
// the downwash: a skim under 5 m over the water ruffles a patch under the wing (its gusts roughen the water as a cat's paw does), the
// ripples' faces catching the bright sky over the deep blue lake (a dark patch is lost on it), WASH.widthM wide, trailing WASH.lenM
// behind, drifting back along the track; glint: the ripples' sky share at full strength, cover: how much of the lake under them they hide
export const WASH = Object.freeze({ widthM: 6, lenM: 20, aheadM: 2, glint: 0.7, cover: 0.3 });
// the sailplane's contest letters on the fin (m, the airframe's frame): their centre's height and place along, each glyph's width and
// height, the pitch from one to the next, the stroke's width
// the airbrake's cover: its flush seam's width (m) and its darkness's share of a hinge gap's
export const AIRBRAKE = Object.freeze({ seamM: 0.0012, dark: 0.5 });
// the wing's root mirrors the fuselage and the canopy: within reachM of the skin (m), the fuselage's hit taken ahead of tailZ (its boom
// thins to nothing a mirror would show)
export const SAIL_MIRROR = Object.freeze({ reachM: 3.0, tailZ: 1.3 });
// the hinge's sealing tape's tint over the gelcoat's white (a clear film's cooler, greyer band)
export const SAIL_TAPE = Object.freeze([0.90, 0.92, 0.95]);
// the ailerons: on the outer wing (span shares) aft of the hinge (chord share), up to maxDeg on a full roll's input, the rising wing's
// trailing edge down and the falling wing's up, so a turn's entry shows each as its own panel in the polish; the model's aileron is its
// own part, inset gapS of the half span at each end and gapC of the chord behind the hinge (the gaps a close camera sees through)
export const SAIL_AIL = Object.freeze({ span: Object.freeze([0.55, 0.95]), hinge: 0.80, maxDeg: 12, gapS: 0.0006, gapC: 0.004 });
// the flaps inboard of the ailerons (span shares; the hinge the ailerons'), as a flapped racing sailplane's whole trailing edge is
// hinged, set at the cruise's neutral; the gap between the panels and at their ends (m)
export const SAIL_FLAP = Object.freeze({ span: Object.freeze([0.05, 0.55]), gapM: 0.004 });
export const SAIL_MARK = Object.freeze({ y: 0.48, z: 3.97, w: 0.17, h: 0.30, pitch: 0.235, stroke: 0.045 });
// the sailplane's navy marks on the white gelcoat (paint, gliderLook.js DYE), under its clear coat: a band round each wing (its centre
// tipM out along the half span and its half width halfM, inboard of the tip's own curve) and the cheat line along each side of the
// fuselage (its half width lineM, lineAt of the section's half height over its widest, from lineZ[0] behind the nose to lineZ[1] at the
// fin's root)
export const SAIL_MARKS = Object.freeze({ tipM: 6.8, halfM: 0.35, lineM: 0.025, lineAt: 0.3, lineZ: Object.freeze([-2.5, 3.5]), paint: DYE.navy });
// the sailplane's canopy from outside: the acrylic's smoke (its share over what is under it) and the smoke's tint (linear, a cool grey-green);
// from inside, the share of its cells carrying a speck of dust or a scratch that lights up toward the sun, the lit tub's share in its
// mirror (tubRefl), the frame's black band along the sills (frameW: its share of the canopy's width each side); inboard of it the
// black frit printed on the acrylic's inner face, its dots shrinking over frit (share of the width) on a pitch of fritM (m, across
// the canopy's girth girthM and along its length lenM; drawn as dots only where a cell spans over 1 / fritFade[0] pixels, its share
// alone (a smooth grey ramp, as the eye sees a printed frit) by 1 / fritFade[1]: dots of a few pixels read as a screen door), the outer face's mirror over both; the rubber seal at the sill (sealW, share);
// from the seat the black band along the sills narrows to frameIn (share), so the gelcoat's lip meets the glass at the seal as in the photo;
// bugs: the day's insects on the windscreen's outer face, ahead of front (c, its share along the canopy): a cell of cellM (m) holding
// one at its share, its radius from r[0] to r[1] (m), dark, so the pane carries specks the yaw string lies among;
// blue: the share of the mirrored sky's colour kept over its brightness; mirror: the least the outer face mirrors (over the two faces'
// own 8 % head on, so the world's horizon reads along the bubble's flank from the wingtip, never a flat black blob)
// the sailplane's wheels retracted: how far each rises into the fuselage (m: its foot to inside the belly's skin over it,
// render/sailplaneMesh.js WHEELS and BODY), and the gear doors' seams on the belly over the bay (half width across, half length along, m)
export const SAIL_GEAR = Object.freeze({ mainUp: 0.22, noseUp: 0.14, door: Object.freeze({ main: Object.freeze([0.07, 0.24]), nose: Object.freeze([0.045, 0.14]) }), seamM: 0.0025 });
export const SAIL_GLASS = Object.freeze({ smoke: 0.46, tint: Object.freeze([0.030, 0.040, 0.034]), dust: 0.004, tubRefl: 0.6, frameW: 0.03,
  frit: 0.025, fritM: 0.004, fritFade: Object.freeze([0.1, 0.2]), girthM: 1.15, lenM: 1.35, sealW: 0.007, blue: 0.2, mirror: 0.2,
  streak: Object.freeze([0.2, 0.45]), frameIn: 0.008,
  bugs: Object.freeze({ front: 0.4, cellM: 0.03, share: 0.03, r: Object.freeze([0.0006, 0.0012]) }) });
// the compass's domed glass over its card: its share of a clear coat's mirror and glint, the most its mirrored sky may give against a
// white card's light (a bright sky near the sun in the whole dome read as a white ball), its glint's roughness (one tight spot)
export const COMPASS_GLASS = Object.freeze({ share: 0.3, envMax: 0.35, rough: 0.03 });
// the compass's face (the sphere's u, c: −1 … 1 across it): the card's band (its centre under the middle, its half height) and the
// lubber's cross (the vertical line, the horizontal one at crossY under the middle), as the photo's compass shows them
export const COMPASS_CARD = Object.freeze({ bandY: 0.05, bandH: 0.17, crossY: 0.3 });
// the sailplane's cockpit tub (linear): its gelcoat, the floor's share of the walls' span (under it the floor), the light left deep in
// the footwell, and on the floor's middle under the legs; the side pocket on each wall (its centre: the share across and z, half sizes: across and along, m)
// the moulding's occlusion: the crease where the walls meet the floor (its darkness, its half width in the walls' share) and the shade
// under the sills' overhang (its darkness, from the share up the wall where it starts); the bond line where the tub meets the fuselage's
// shell (its share up the wall, its width, m); the painted speckle (its share of the flecks, how far they part from the grey); the
// share of the light the whole tub gets down in the cockpit's shade (open: the sky it sees through the opening, the walls and the
// pilot hiding the rest), so it reads a mid grey under the dark rim as in the photo, never a lit white bowl; low: the light left on the
// floor against the walls' (the walls see more of the opening), so the tub darkens down into it
export const TUB = Object.freeze({ gelcoat: Object.freeze([0.52, 0.52, 0.50]), floor: 0.25, deep: 0.16, legs: 0.45, open: 0.55, low: 0.6,
  pocket: Object.freeze({ c: Object.freeze([0.72, -1.25]), half: Object.freeze([0.13, 0.17]) }),
  crease: Object.freeze([0.45, 0.07]), sill: Object.freeze([0.5, 0.8]), bond: Object.freeze([0.9, 0.004]), speckle: Object.freeze([0.12, 0.35]) });
// the parachute pack on the sailplane pilot's back (linear): its grey Cordura, its harness's black webs
export const SEAT_CHUTE = Object.freeze({ cloth: Object.freeze([0.13, 0.125, 0.11]), web: Object.freeze([0.02, 0.02, 0.022]) });
// the sailplane's handle knobs (linear, by render/sailplaneMesh.js KNOB_CODE): the airbrake blue, the canopy red and the trim green each
// the dull dye of a moulded handle years in the sun, greyed (its weakest channel at least a fifth of its strongest: a pure hue read as a
// toy's candy); the release the saturated yellow every tow release wears (the photo's: a greyed yellow read as khaki); KNOB_GRIP: the
// moulded grip's rings along the knob (pitch, m; their depth), the grime in them (its share) and the thumb's polish on the end (its
// share of the paint rubbed thin)
export const KNOB_COLOUR = Object.freeze([Object.freeze([0.045, 0.06, 0.2]), Object.freeze([0.75, 0.47, 0.01]), Object.freeze([0.2, 0.05, 0.042]), Object.freeze([0.04, 0.13, 0.035])]);
export const KNOB_GRIP = Object.freeze({ pitch: 0.01, m: 0.00025, grime: 0.2, rub: 0.25 });
// the sailplane's frame parts (linear, render/sailplaneMesh.js FRAME_CODE): the shell's gelcoat round the opening as the pilot sees it
// in the reference photo, an aged off-white gelcoat, matte, never a clean white band or a polished tube: its colour on the lip (wall:
// the share of it on the wall under the lip, the cockpit's grey); its rounded lip (c, the depth from the opening's edge, m: the grime
// line by the seal fading out over edgeM, the lip's bevel to lipM) whose worn clear coat gives a weak sheen there (coat, falling to
// wallCoat on the face under it; rough: the gelcoat's own roughness); the face under the lip in the cockpit's shade the deeper it runs
// (occ: lip at lipM … face at faceM … deep at wallM); the grime: dark streaks along the lip (their colour, their share on the lip,
// none on the wall; streakM: their length along the edge and their width across it, m); thin scuffs in the lip's gelcoat (scuff: the
// noise's cell along the edge and across it, m: long and hairline thin, as a canopy's edge is rubbed, never blotchy chips; its
// threshold; their darker share of the gelcoat; the slant of each scuff off the edge, m across per m along); the rubber seal; the yaw
// string's clear tape (the sky seen through it, through: its share; frost: the share of that light the thin film scatters grey, so the
// tab reads as a translucent strip on the pane, the sky through it; its cut edges a faint line; gloss: the sky's sheen on its film; the
// wool's red under it where the wool runs); the cross tube's grey paint
export const FRAME_LOOK = Object.freeze({ gelcoat: Object.freeze([0.36, 0.355, 0.33]), wall: 0.55, edgeM: Object.freeze([0.0045, 0.0075]), lipM: 0.03, faceM: 0.045, wallM: 0.12,
  coat: 0.11, wallCoat: 0.02, rough: 0.7, occ: Object.freeze([1.0, 0.8, 0.45]), grime: Object.freeze([0.07, 0.056, 0.04]), streak: 0.6,
  streakM: Object.freeze([0.06, 0.005]), scuff: Object.freeze({ cellM: Object.freeze([0.035, 0.0007]), cut: 0.74, dark: 0.4, slant: 0.04 }),
  seal: Object.freeze([0.016, 0.015, 0.014]), through: 0.97, frost: 0.2, gloss: 0.06, tube: Object.freeze([0.10, 0.10, 0.10]) });
// the yaw string's wool (linear): its matte red-orange dye, the share of the sky's light through its fibres; the yarn as drawn (the
// model's strip is its centre line: render/sailplaneMesh.js YAW_STRING): w its width (m) at the tape and at the free end, tuftM the
// frayed end's spread, bendM its lazy double bend across the pane (wool never lies ruled straight), flutter: the free end's flutter
// over YAW_STRING.flutterM, in two beats; ply: the two plies' twist (its pitch, m, and how much darker a valley reads), round: how
// much darker the yarn's flanks turn from the light, fibre: its fibres' mottle
export const WOOL = Object.freeze({ dye: Object.freeze([0.23, 0.024, 0.012]), through: 0.15, w: Object.freeze([0.0065, 0.0045]), tuftM: 0.004, bendM: 0.009, flutter: 2.2,
  ply: Object.freeze({ pitchM: 0.009, dark: 0.35 }), round: 0.55, fibre: 0.3 });
// the power of the canopy's section where the yaw string lies (render/sailplaneMesh.js BODY's rows there), for its swing along the pane
const YAW_PANE_E = 2.45;
// the reach along z (m) over which the canopy's smooth normal takes its slope (render/glider.js glassN)
const GLASS_DZ = 0.05;
// the pod's face (m, the airframe's x across and y up in the panel's plane): the radio's LCD (centre, half sizes); the placards ([x, y]
// centre, half sizes, its kind: PLACARD) and their print: its rows' pitch, a word's cell (wordM: each cell inked or a space, each row
// its own length, so the print reads as lines of text, never a dot grid); each round instrument's four mounting screws (at screw × its
// radius out on the diagonals, their head's radius), the face's wrinkle paint (its share); each instrument's scale (dials, in
// PANEL_POD.gauges' order: its first major graduation's angle from twelve o'clock and the step to the next, deg clockwise, as the
// needle's own (render/glider.js ang); the major graduations' count, the fine ones a step; the value at the first and a step, its
// figures printed at each major: the vario ±5 m/s, the airspeed 0 to 140 kn, the altimeter's 0 to 9 a turn); the numerals (numeral:
// their place in the radius, a figure's half width and half height in it, the stroke, m); the airspeed's green and yellow arcs (arcs:
// from and to, in its major steps); the lower instrument's faceplate and LCD (m);
// the paint's wear (wear: the worn patches where hands and the checklist rub the face, each [x, y, half across, half up]; the chips'
// noise cell, m, and the noise's threshold at a patch's middle: a few crisp flakes worn to the pale primer and a few scratches)
// PLACARD: the kinds of card: a white label with dark print, the limits card (black, a white heading, a red band under it, white
// print), a pale red warning card with red print
export const PLACARD = Object.freeze({ label: 0, limits: 1, warning: 2 });
export const PANEL = Object.freeze({ radio: Object.freeze({ c: Object.freeze([-0.04, -0.085]), half: Object.freeze([0.039, 0.014]) }),
  placards: Object.freeze([[-0.149, 0.045, 0.032, 0.021, PLACARD.limits], [-0.17, -0.09, 0.022, 0.008, PLACARD.label], [0.16, -0.093, 0.022, 0.008, PLACARD.label],
    [0.065, -0.012, 0.02, 0.007, PLACARD.label], [0.165, 0.045, 0.026, 0.011, PLACARD.warning]].map(Object.freeze)),
  height: Object.freeze({ c: Object.freeze([-0.045, -0.019]), half: Object.freeze([0.056, 0.023]) }),
  printM: 0.0042, wordM: 0.006, screw: 1.3, screwR: 0.0024, crinkle: 0.3,
  dials: Object.freeze([[-225, 27, 11, 2, -5, 1], [-150, 300 / 7, 8, 4, 0, 20], [0, 36, 10, 5, 0, 1]].map(Object.freeze)),
  numeral: Object.freeze([0.56, 0.037, 0.068, 0.00051]), arcs: Object.freeze([Object.freeze([2, 4.7]), Object.freeze([4.7, 6.5])]),
  plate: Object.freeze([0.058, 0.021]),
  wear: Object.freeze({ at: Object.freeze([[-0.112, -0.041, 0.009, 0.022], [0.105, -0.08, 0.03, 0.022]].map(Object.freeze)), cellM: 0.003, cut: 0.9 }) });
// the paraglider's harness (linear): the seat's and the back's Cordura a dark navy (the harness's cloth, never a pale grey slab), the
// airbag's matte nylon a navy-charcoal a shade apart from it (never a glossy saturated blue: an inflatable's), the seat's piping a welt
// a shade under the Cordura (a pale piping read as a hard plastic lip) and its distance out along the seat's sides (m), the airbag's
// sewn panels' length (m), the seams' shade (the share of the cloth's colour in a seam's groove) and their groove's depth (m), the
// reserve's handle (its centre along and up, m; its colour: a worn sand webbing loop, never a pale plastic tag); the webbing (the leg
// loops, the back's straps on into the shoulder straps, the chest and side straps: linear) a shade darker and greyer than the Cordura,
// and its edges' shade (the share of its colour lost where it rolls over at each side)
export const PARA_HARNESS = Object.freeze({ seat: Object.freeze([0.020, 0.024, 0.044]), airbag: Object.freeze([0.029, 0.032, 0.042]), pipe: Object.freeze([0.012, 0.014, 0.024]),
  pipeX: 0.19, panelM: 0.12, seam: 0.6, seamM: 0.004, handle: Object.freeze([-0.02, -0.15]), handleC: Object.freeze([0.12, 0.105, 0.075]),
  web: Object.freeze([0.013, 0.015, 0.024]), webEdge: 0.45 });
// the paraglider's risers (linear): the webbing; its bar-tacks only where its loops are sewn, as on a real riser: their thread a shade
// over the webbing (a pale grey bar every 7 cm read as a toy's candy stripe), their places in from each end (m), each stitch's soft
// width along it (m) and its share of the webbing's width (short of the edges); the webbing's foot over the carabiners (m, as
// tools/gliders/build_free.py risers); the front riser's coloured tab's length
export const RISER_LOOK = Object.freeze({ web: Object.freeze([0.035, 0.04, 0.065]), tack: Object.freeze([0.065, 0.068, 0.085]), tackIn: Object.freeze([0.03, 0.065]),
  tackW: 0.0025, tackSpan: 0.7, foot: 0.04, tabM: 0.06 });
// the paraglider's canopy: its colours by span (paraMesh.js PARA_DYE); the lower skin's share of them; the cloth's finish (top, lower)
export const CANOPY = Object.freeze({ ...PARA_DYE, transmit: 0.30, under: 0.75,
  lot: 0.07,   // each cell's dye lot: its share of the colour apart
  sagM: 0.03,   // the lower skin's sag up into each cell between its ribs (m)
  // the line tabs on the lower skin: a reinforced patch at every second rib (the load-bearing ones) where a line attaches, on rows of the chord (A, B, C, D: tabC), its
  // half size (m) and how much darker its doubled cloth reads; the cloth gathered toward each tab (pull: its height, m)
  tabC: Object.freeze([0.12, 0.36, 0.6, 0.82]), tabM: 0.02, tabDark: 0.18, tabPull: 0.006,
  // the coated ripstop's finish (render/kayaks.js shadeM: roughness, the fabric share): a soft satin, the top skin's sky mirror over
  // its cells' bulges a low sheen, never a wet streak; the lower skin rougher, its colour its own seen from under the wing
  rough: Object.freeze([0.62, 0.8]), fabric: Object.freeze([0.55, 0.0]),
  // each cell's mouth on the lower skin behind the nose: an ellipse at chord c, its half height hc (chord) and half width hw (the cell),
  // its reinforced lip lip × its radius wide; inside, the cloth's light × deep (at the rim, at the middle); vary: how far each cell's
  // mouth is sized and placed apart from the next (a share of its size); shark: how much wider its lower lip than its upper; squash: how
  // far each mouth's height runs apart from its width (some cells breathe open, some pinch)
  mouth: Object.freeze({ c: 0.022, hc: 0.02, hw: 0.27, lip: 0.22, deep: Object.freeze([0.6, 0.25]), vary: 0.2, shark: 0.25, squash: 0.35 }) });

export const GLIDER_WGSL = (fs) => `${COMMON(fs)}
@group(2) @binding(0) var<storage, read> GI: array<vec4f>;
${chartShader(CHART_ROW, REC)}
${LOD_CUT_WGSL}
${PILOT_LIGHT_WGSL}
${GLIDER_LOOK_WGSL}
${COCKPIT_SUN_WGSL}
struct GV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) uc: vec2f, @location(5) @interpolate(flat) cut: f32, @location(6) wf: vec3f, @location(7) wn: vec3f, @location(8) rp: vec3f, @location(9) ao: f32 }
// the flex (m, up) at span u (−1 … 1) and chord c (0 … 1); the frame, wires and pilot (u = 0, c = 0) never move
fn flexY(u: f32, c: f32, lpx: f32) -> f32 {
  let r1 = GI[3]; let r2 = GI[4];
  let au = abs(u); let n = clamp(r1.x, 0.0, 2.2); let V = max(r1.z, 1.0);
  let rise = ${f(FLEX.rise)} * (n - 1.0) * au * au;
  let twist = ${f(FLEX.twist)} * r1.y * sign(u) * au * c;
  let bt = fract(au * ${HANG.battens}.0);
  let scal = ${f(FLEX.scallop)} * min(1.0, (${f(FLEX.vTrim)} / V) * (${f(FLEX.vTrim)} / V)) * sin(3.14159 * bt) * c * c;
  let flut = ${f(FLEX.flutter)} * r2.x * c * c * c * c * sin(6.28318 * (${f(FLEX.flutterHz)} * r1.w + 3.0 * u));
  return clamp(rise + twist - scal + flut, -${f(FLEX.maxM)}, ${f(FLEX.maxM)}) * step(0.0005, au + c);
}
// the pilot swings upright for a landing about the hips (k: 0 prone … 1 upright): the body turns nose-up by k × 80°, the pod's leg bag
// folds up behind the hips (the legs come out), the arms bend from the hands (fixed on the uprights) to the shoulders (with the body)
const HANG_SUSP = vec3f(${f(HANG_PT.suspension[0][0])}, ${f(HANG_PT.suspension[0][1])}, ${f(HANG_PT.suspension[0][2])});   // the shoulder straps' anchor (render/gliderMesh.js HANG_PT)
const HIPS = vec3f(${f(PILOT.hips[0])}, ${f(PILOT.hips[1])}, ${f(PILOT.hips[2])});
const SHOULDER = vec3f(${f(PILOT.shoulder[0])}, ${f(PILOT.shoulder[1])}, ${f(PILOT.shoulder[2])});
// the helmet (render/gliderMesh.js PILOT.helmet): its centre, the visor's port (visorAt's rounded rectangle) and the chin bar's share (chinShare), the same rules
const HELMET_C = ${v3(PILOT.helmet.c)};
// a point of the shell (or the visor over it) back to the direction it was built along (render/gliderMesh.js shellAt: the half sizes and the
// box power undone; the nape's taper and the chin bar's reach are left in, small where the paint reads it)
fn helmetDir(lp: vec3f) -> vec3f { let q = (lp - HELMET_C) / ${v3(PILOT.helmet.r)}; return normalize(sign(q) * pow(abs(q), vec3f(${f(1 / PILOT.helmet.box)}))); }
fn helmetPort(d: vec3f) -> f32 {
  let e = ${f(PILOT.helmet.port.e)};
  return pow(pow(abs(d.x / ${f(PILOT.helmet.port.x)}), e) + pow(abs((d.y - ${f(PILOT.helmet.port.at)}) / ${f(PILOT.helmet.port.y)}), e), 1.0 / e);
}
fn chinK(d: vec3f) -> f32 {
  let below = max(0.0, ${f(PILOT.helmet.port.at - PILOT.helmet.port.y - PILOT.helmet.chin.gap)} - d.y) / 0.6;
  return clamp(pow(max(d.z, 0.0), 1.5) * min(1.0, below * 2.2), 0.0, 1.0);
}
fn pilotW(p: vec3f, sl: u32) -> f32 {
  if (sl == ${SLOT.glove}u) { return 0.0; }
  if (sl == ${SLOT.strap}u || sl == ${SLOT.carabiner}u) { return clamp((${f(HANG.keelY)} - p.y) / ${f(HANG.keelY - 0.07)}, 0.0, 1.0); }
  if (sl == ${SLOT.sleeve}u) {
    let sh = vec3f(sign(p.x) * SHOULDER.x, SHOULDER.y, SHOULDER.z); let hand = vec3f(sign(p.x) * ${f(GRIP[0])}, ${f(GRIP[1])}, ${f(GRIP[2])});
    let ax = sh - hand; return clamp(dot(p - hand, ax) / dot(ax, ax), 0.0, 1.0);
  }
  return 1.0;
}
// the paraglider: the trailing edge pulled down its section's plane by its side's brake (render/paraMesh.js paraDefl); the canopy's rows
fn paraDefl(s: f32, c: f32) -> vec2f {
  let b = select(GI[${PR}].y, GI[${PR}].x, s < 0.0); let th = ${f(PARA.arcDeg * DEG)} * pow(abs(s), ${f(PARA.arcPow)});
  let fc = smoothstep(${f(PARA.defl.from)}, 1.0, c);
  let d = b * ${f(PARA.defl.m)} * fc * sqrt(fc) * (0.4 + 0.6 * smoothstep(${f(PARA.defl.s0)}, ${f(PARA.defl.s1)}, abs(s)));
  return vec2f(-sign(s) * sin(th) * d, -cos(th) * d);
}
fn paraCollapse(q: vec3f) -> vec3f {
  let k = clamp(GI[${WR + 1}].w, 0.0, 1.0); if (k <= 0.0) { return q; }
  return vec3f(q.x * (1.0 - ${f(PARA_COLLAPSE.span)} * k), q.y - k * ${f(PARA_COLLAPSE.sagM)}, q.z * (1.0 - ${f(PARA_COLLAPSE.chord)} * k));
}
// the collapsed cloth laid down (in the craft's frame, after the swing): drawn toward its middle's height by lay of the collapse, so a
// canopy down on the lake, the ground or a crown lies flat on it whichever way its lines run, in soft crumpled folds
fn paraLay(p: vec3f, q: vec3f) -> vec3f {
  let k = clamp(GI[${WR + 1}].w, 0.0, 1.0); if (k <= 0.0) { return p; }
  let c = canopyAt(vec3f(0.0, ${f(PARA.wingY - PARA_COLLAPSE.sagM)}, 0.0));
  let w = ${v2(PARA_COLLAPSE.waveK.slice(0, 2))}; let w2 = ${v2(PARA_COLLAPSE.waveK.slice(2))};
  let fold = sin(q.x * w.x + q.z * w.y) * sin(q.z * w2.x - q.x * w2.y);
  return vec3f(p.x, mix(p.y, c.y, k * ${f(PARA_COLLAPSE.lay)}) + k * ${f(PARA_COLLAPSE.crumpleM)} * fold, p.z);
}
fn canopyAt(q: vec3f) -> vec3f { let q4 = vec4f(q, 1.0); return vec3f(dot(GI[${CR}], q4), dot(GI[${CR + 1}], q4), dot(GI[${CR + 2}], q4)); }
fn canopyDir(q: vec3f) -> vec3f { let q4 = vec4f(q, 0.0); return vec3f(dot(GI[${CR}], q4), dot(GI[${CR + 1}], q4), dot(GI[${CR + 2}], q4)); }
fn pilotRot(q: vec3f, a: f32) -> vec3f {   // nose-up by a about the hips (x axis)
  let d = q - HIPS; let c = cos(a); let s = sin(a);
  return HIPS + vec3f(d.x, d.y * c - d.z * s, d.y * s + d.z * c);
}
fn pilotAt(p: vec3f, sl: u32) -> vec3f {
  let k = clamp(GI[4].y, 0.0, 1.0); if (k <= 0.0) { return p; }
  var q = p;
  if ((sl == ${SLOT.pod}u || sl == ${SLOT.chute}u) && q.z > HIPS.z) { q.z = HIPS.z + (q.z - HIPS.z) * (1.0 - ${f(PILOT.podFold)} * k); q.y += 0.05 * k * smoothstep(HIPS.z, HIPS.z + 0.6, p.z); }
  return pilotRot(q, k * ${f(PILOT.uprightDeg * Math.PI / 180)} * pilotW(p, sl));
}
fn pilotN(n: vec3f, p: vec3f, sl: u32) -> vec3f {
  let a = clamp(GI[4].y, 0.0, 1.0) * ${f(PILOT.uprightDeg * Math.PI / 180)} * pilotW(p, sl); let c = cos(a); let s = sin(a);
  return vec3f(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}
// the hang glider's pod's folds (POD_FOLD), at a point of the pod in the wing frame: diagonal folds of bunched cloth at the waist
// and a few behind the knees, each one wandering round the body, the taut cloth's long creases down it, and a few slack lumps along the leg bag (m, out along the normal).
// The vertex shader moves the pod's skin by it (its outline breaks), the fragment shader shades its slope (podSlope) and its troughs
fn podFold(p: vec3f) -> f32 {
  let ang = atan2(p.y + 0.12, p.x);
  let waist = exp(-pow((p.z - ${f(POD_FOLD.waistZ)}) / ${f(POD_FOLD.waistW)}, 2.0)) + ${f(POD_FOLD.knee)} * exp(-pow((p.z - ${f(POD_FOLD.kneeZ)}) / ${f(POD_FOLD.waistW * 0.7)}, 2.0));
  let ring = sin(p.z * ${f(2 * Math.PI / POD_FOLD.waveM)} + ang * ${f(POD_FOLD.spiral)} + 1.2 * gn(vec2f(p.z * 2.5, ang * 0.7))) * waist
    * (1.0 + ${f(POD_FOLD.uneven)} * (2.0 * gn(vec2f(p.z * ${f(1 / POD_FOLD.waveM)}, ang * 0.5 + 3.7)) - 1.0));
  let lump = (gn(vec2f(p.z * ${f(POD_FOLD.lumpK)}, ang * 1.6)) - 0.5) * smoothstep(-0.35, -0.2, p.z);
  // the cloth gathered either side of each leg strap (POD_STRAP), cinched under it: a ridge each side, the webbing's line pulled in
  var gather = 0.0;
  for (var k = 0; k < 2; k++) {
    let dz = p.z - select(${f(POD_STRAP.z[0])}, ${f(POD_STRAP.z[1])}, k == 1);
    gather += (exp(-pow((abs(dz) - ${f(POD_FOLD.gather[1])}) / ${f(POD_FOLD.gather[2])}, 2.0)) * (0.7 + 0.6 * gn(vec2f(ang * 3.0, f32(k) * 7.0))) - ${f(POD_FOLD.cinch)} * exp(-pow(dz / ${f(POD_STRAP.webM * 0.6)}, 2.0)));
  }
  // the long creases of the taut nylon down the body (POD_FOLD.long): sharp valleys between broad crowns, wandering round the body as
  // they run aft, so the pod reads as cloth pulled along its length, never a stack of rings
  let lw = gn(vec2f(p.z * ${f(POD_FOLD.long[2])}, ang * 0.9 + 4.1));
  let lc = 2.0 * abs(gn(vec2f(ang * ${f(POD_FOLD.long[1])} + 2.0 * lw, p.z * ${f(POD_FOLD.long[2])})) - 0.5) - 0.3;
  let longK = smoothstep(-0.30, -0.12, p.z);
  // the bag's rounded end (POD_FOLD.end): the cloth pulled taut over it, every fold fading out
  let soft = 1.0 - smoothstep(${f(POD_FOLD.end[0])}, ${f(POD_FOLD.end[1])}, p.z);
  return ((${f(POD_FOLD.m)} * ring + ${f(POD_FOLD.lumpM)} * lump + ${f(POD_FOLD.gather[0])} * gather) + ${f(POD_FOLD.long[0])} * lc * longK) * soft;
}
// the folds' slope along the pod (z) and round it (per m of arc), by central differences
fn podSlope(p: vec3f) -> vec2f {
  let e = 0.006; let r = max(length(vec2f(p.x, p.y + 0.12)), 0.08); let a = atan2(p.y + 0.12, p.x);
  let ra = vec3f(cos(a + e / r), sin(a + e / r), 0.0) * r - vec3f(0.0, 0.12, 0.0); let rb = vec3f(cos(a - e / r), sin(a - e / r), 0.0) * r - vec3f(0.0, 0.12, 0.0);
  return vec2f(podFold(p + vec3f(0.0, 0.0, e)) - podFold(p - vec3f(0.0, 0.0, e)), podFold(vec3f(ra.xy, p.z)) - podFold(vec3f(rb.xy, p.z))) / (2.0 * e);
}
// the instance index is the level (0 near, 1 mid, 2 far): its screen-door code from the record
@vertex fn vs(@location(0) pIn: vec3f, @location(1) nIn: vec3f, @location(2) slot: f32, @location(3) uc: vec2f, @location(4) ao: f32, @builtin(instance_index) lvl: u32) -> GV {
  let r0 = GI[0]; let r1 = GI[1]; let r2 = GI[2];
  var p = pIn; var n = nIn;
  let sl = u32(slot + 0.5);
  let inHead = sl == ${SLOT.helmet}u || sl == ${SLOT.visor}u || (sl >= ${SLOT.face}u && sl <= ${SLOT.shades}u);
  if (inHead) {   // the helmet and its visor, the sailplane pilot's head, in the head's frame, carried by the figure's head
    let p4h = vec4f(pIn, 1.0); let n4h = vec4f(nIn, 0.0);
    p = vec3f(dot(GI[5], p4h), dot(GI[6], p4h), dot(GI[7], p4h)); n = vec3f(dot(GI[5], n4h), dot(GI[6], n4h), dot(GI[7], n4h));
  } else if (sl >= ${SLOT.pod}u && sl <= ${SLOT.carabiner}u) {   // the pilot's things; the hang glider's pod's folds at the near level
    if (sl == ${SLOT.pod}u && lvl == 0u && GI[${PR}].z < 0.5) { p += nIn * podFold(pIn); }
    p = pilotAt(p, sl); n = pilotN(nIn, pIn, sl);
  }
  else if (sl >= ${SLOT.cell}u && sl <= ${SLOT.riser}u) {   // the paraglider's canopy and risers: the brake's pull, then the swing about the carabiners
    if (sl != ${SLOT.riser}u) { let d = paraDefl(uc.x, uc.y); let q = paraCollapse(p + vec3f(d.x, d.y, 0.0)); p = paraLay(canopyAt(q), q); }
    else { p = canopyAt(p); }
    n = canopyDir(n);
  }
  if ((sl == ${SLOT.frame}u && uc.x == ${f(FRAME_CODE.brakeArm)}) ||
      (sl == ${SLOT.knob}u && uc.x == ${f(KNOB_CODE.airbrake)})) {
    let angle = ${f(BRAKE_TRAVEL)} * clamp(GI[${GR}].y, 0.0, 1.0);
    let cs = cos(angle); let sn = sin(angle);
    let turn = mat2x2f(cs, sn, -sn, cs);
    let pivot = ${v3(BRAKE_ARM.from)};
    p = vec3f(p.x, pivot.yz + turn * (p.yz - pivot.yz));
    n = vec3f(n.x, turn * n.yz);
  }
  if (sl == ${SLOT.frame}u && uc.x == ${f(FRAME_CODE.stick)}) {
    let r = GI[${STICK_ROW}];
    let turn = mat3x3f(vec3f(r.x, -r.y, 0.0), vec3f(r.y*r.z, r.x*r.z, -r.w), vec3f(r.y*r.w, r.x*r.w, r.z));
    let base = ${v3(STICK_BASE)};
    p = base + turn * (p - base);
    n = turn * n;
  }
  if (sl == ${SLOT.sailWing}u) {
    // the airbrake plates (SPOILER: c past its code) fold down into the skin as the pose's spoiler goes from 1 (out) to 0
    if (uc.y >= ${f(SPOILER.code - 0.5)}) { p.y -= (1.0 - clamp(GI[${GR}].y, 0.0, 1.0)) * (uc.y - ${f(SPOILER.code)}); }
    p.y += ${f(SAIL_FLEX)} * (clamp(GI[3].x, 0.0, 3.2) - 1.0) * uc.x * uc.x;
    // the ailerons (SAIL_AIL) turn on their hinge with the roll's input, the rising wing's down: its trailing edge and its normal
    let ca = abs(uc.y); let ua = abs(uc.x);
    let ail = smoothstep(${f(SAIL_AIL.span[0])}, ${f(SAIL_AIL.span[0] + 0.012)}, ua) * (1.0 - smoothstep(${f(SAIL_AIL.span[1] - 0.012)}, ${f(SAIL_AIL.span[1])}, ua)) * step(${f(SAIL_AIL.hinge)}, ca);
    let dA = ${f(SAIL_AIL.maxDeg * DEG)} * clamp(GI[3].y, -1.0, 1.0) * sign(uc.x) * ail;
    p.y += (ca - ${f(SAIL_AIL.hinge)}) * sailChord(ua) * tan(dA);
    n = vec3f(n.x, n.y * cos(dA) + n.z * sin(dA), -n.y * sin(dA) + n.z * cos(dA));
    // a crash's shed outer panel (sim/glider/tumble.js SAIL_SHED): outboard of its joint the wing goes where the panel lies, turned
    // from its span as built to the joint-to-tip line now (the turn about their cross)
    let side = GI[${SR}].x;
    if (side != 0.0 && pIn.x * side > ${f(SAIL_SHED.joint[0])}) {
      let j0 = vec3f(side * ${f(SAIL_SHED.joint[0])}, ${f(SAIL_SHED.joint[1])}, ${f(SAIL_SHED.joint[2])}); let j1 = GI[${SR}].yzw;
      let a0 = normalize(vec3f(side * ${f(SAIL_SHED.tip[0] - SAIL_SHED.joint[0])}, ${f(SAIL_SHED.tip[1] - SAIL_SHED.joint[1])}, ${f(SAIL_SHED.tip[2] - SAIL_SHED.joint[2])})); let a1 = normalize(GI[${SR + 1}].xyz - j1);
      let ax = cross(a0, a1); let sn = length(ax); let cs = dot(a0, a1); let k = select(vec3f(0.0, 0.0, 1.0), ax / max(sn, 1e-6), sn > 1e-6);
      let d = p - j0;
      p = j1 + d * cs + cross(k, d) * sn + k * dot(k, d) * (1.0 - cs);
      n = n * cs + cross(k, n) * sn + k * dot(k, n) * (1.0 - cs);
    }
  }
  // the sailplane's wheels retract up into the fuselage (the record's gear: 1 down, 0 up), each by its own rise (SAIL_GEAR)
  if (sl == ${SLOT.tyre}u) {
    let nose = pIn.z < ${f((WHEELS.main.z + WHEELS.nose.z) / 2)};
    p.y += (1.0 - clamp(GI[${WR + 1}].z, 0.0, 1.0)) * select(${f(SAIL_GEAR.mainUp)}, ${f(SAIL_GEAR.noseUp)}, nose);
  }
  // the gear doors (render/sailplaneMesh.js DOOR: c past its code) swing open about their outer hinge (u its x, c − code its depth
  // under the axis) as the wheels come down, flush shut with them up
  if (sl == ${SLOT.sailBody}u && uc.y >= ${f(DOOR.code - 0.5)}) {
    let hy = ${f(DOOR.code)} - uc.y; let da = clamp(GI[${WR + 1}].z, 0.0, 1.0) * ${f(DOOR.openDeg * DEG)} * sign(uc.x);
    let dq = p.xy - vec2f(uc.x, hy);
    p = vec3f(uc.x + dq.x * cos(da) - dq.y * sin(da), hy + dq.x * sin(da) + dq.y * cos(da), p.z);
    n = vec3f(n.x * cos(da) - n.y * sin(da), n.x * sin(da) + n.y * cos(da), n.z);
  }
  // the yaw string streams aft from its tape: its free end (u 1) swung across the glass by the slip (render/yawString.js) and
  // fluttering with the airspeed, lying on the pane as it goes: down the section's curve away from the centre line (the canopy's
  // top over the section, sailSec; its power the cockpit's sections' YAW_PANE_E)
  // The yarn itself (WOOL): the model's thin strip is its centre line (mid: as built, render/sailplaneMesh.js YAW_STRING's curl), drawn
  // as wide as wool with a frayed tuft at the free end, lying in a lazy double bend; side: the strip's edge (the fragment's share across)
  var woolSide = 0.0;
  if (sl == ${SLOT.wool}u) {
    let mid = ${f(YAW_STRING.curlM)} * pow(uc.x, 1.3);
    let side = sign(p.x - mid);
    let half = 0.5 * mix(${f(WOOL.w[0])}, ${f(WOOL.w[1])}, uc.x) + ${f(WOOL.tuftM / 2)} * smoothstep(0.86, 1.0, uc.x);
    let lie = mid + ${f(WOOL.bendM)} * uc.x * sin(uc.x * 5.4);
    p.x = lie + side * half; woolSide = side;
    let along = max(p.z - ${f(SAIL_CANOPY.z0 + YAW_STRING.at)}, 0.0);
    p.x += along * tan(GI[${GR}].z) + ${f(YAW_STRING.flutterM * WOOL.flutter)} * uc.x * (sin(GI[3].w * 31.0 - uc.x * 4.0) + 0.5 * sin(GI[3].w * 53.0 - uc.x * 9.0 + 2.6)) * clamp(GI[3].z / 30.0, 0.0, 1.5);
    let sec = sailSec(p.z); let q = clamp(abs(p.x) / sec.y, 1e-6, 1.0);
    p.y -= sec.z * (1.0 - pow(max(1.0 - pow(q, ${f(YAW_PANE_E)}), 1e-6), ${f(1 / YAW_PANE_E)}));
  }
  if (sl <= ${SLOT.under}u) {
    p.y += flexY(uc.x, uc.y, pIn.x);
    // a hard crash's broken wing (HANG_FOLD): the side that struck turned up and back outboard of the hinge
    let fd = GI[${WR + 1}].w; let fs = select(-1.0, 1.0, fd >= 0.0);
    let fk = smoothstep(${f(HANG_FOLD.hingeU)}, ${f(HANG_FOLD.hingeU + HANG_FOLD.bendU)}, uc.x * fs) * abs(fd);
    let fa = fk * ${f(HANG_FOLD.deg * DEG)};
    if (fa > 0.0) {
      // the broken side's sail gone slack: its cloth rippled loose between the battens
      p.y -= ${f(HANG_FOLD.slackM)} * fk * (0.5 + 0.5 * sin(uc.x * ${f(HANG_FOLD.slackK)} + uc.y * 7.0)) * uc.y;
      let fx0 = fs * ${f(HANG_FOLD.hingeU * HANG.spanM / 2)}; let fdx = p.x - fx0; let ft = fs * fa;
      p = vec3f(fx0 + fdx * cos(ft) - p.y * sin(ft), fdx * sin(ft) + p.y * cos(ft), p.z + abs(fdx) * sin(fa) * ${f(HANG_FOLD.sweep)});
      n = vec3f(n.x * cos(ft) - n.y * sin(ft), n.x * sin(ft) + n.y * cos(ft), n.z);
    }
    let du = 2.0 * ${f(FLEX.rise)} * (clamp(GI[3].x, 0.0, 2.2) - 1.0) * uc.x / ${f(HANG.spanM / 2)};   // the tip rise's slope across the span
    n = normalize(vec3f(n.x - du * n.y, n.y, n.z));
  }
  let p4 = vec4f(p, 1.0); let n4 = vec4f(n, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  // lp: the wing frame's point, the head's own frame for the helmet, the visor and the sailplane pilot's head (where their paint is drawn), the
  // canopy's unswung; wf, wn: the wing frame's point and normal (the pilot's light: render/pilotLight.js)
  var o: GV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = select(p, pIn, inHead || sl >= ${SLOT.cell}u); o.slot = sl; o.uc = select(uc, vec2f(uc.x, woolSide), sl == ${SLOT.wool}u); o.ao = ao; o.cut = GI[8][min(lvl, 2u)];
  // rp: the point from the eye, the turn and the offset summed apart (small numbers for the harness's bump: render/kayaks.js bumpN)
  o.wf = p; o.wn = n; o.rp = vec3f(dot(r0.xyz, p), dot(r1.xyz, p), dot(r2.xyz, p)) + (vec3f(r0.w, r1.w, r2.w) - F.cam.xyz); return o;
}
// the marks' share at a point of the skin (SAIL_MARKS; lp the airframe's frame, au the wing's span share, aa a pixel in m): the band on
// the wing, the cheat line on the fuselage, none on the tail (their edges a pixel soft)
fn sailMarks(lp: vec3f, wing: bool, tail: bool, au: f32, aa: f32) -> f32 {
  if (wing) { return gband(au * ${f(SAIL_WING.spanM / 2)} - ${f(SAIL_MARKS.tipM)}, ${f(SAIL_MARKS.halfM)}, aa); }
  let sec = sailSec(lp.z);
  let line = gband(lp.y - sec.x - ${f(SAIL_MARKS.lineAt)} * sec.z, ${f(SAIL_MARKS.lineM)}, aa) * step(${f(SAIL_MARKS.lineZ[0])}, lp.z) * step(lp.z, ${f(SAIL_MARKS.lineZ[1])});
  return select(line, 0.0, tail);
}
// the fin's contest letters (SAIL_MARK: a fictional pair, black vinyl on both sides), read nose to tail from either side: by the
// segments of each glyph in the fin's plane (along z, up y), their stroke's coverage at least a pixel soft
fn sailSeg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
fn sailLetters(lp: vec3f, aa: f32) -> f32 {
  let side = select(-1.0, 1.0, lp.x < 0.0);
  let q = vec2f(side * (lp.z - ${f(SAIL_MARK.z)}) + ${f((SAIL_MARK.pitch + SAIL_MARK.w) / 2)}, lp.y - ${f(SAIL_MARK.y - SAIL_MARK.h / 2)});
  return contestInk(q, aa);
}
fn contestInk(q: vec2f, aa: f32) -> f32 {
  let W = ${f(SAIL_MARK.w)}; let H = ${f(SAIL_MARK.h)};
  var d = 1e3;
  // K: the stem, the arm up to the right, the leg from the arm down to the right
  d = min(d, sailSeg(q, vec2f(0.0, 0.0), vec2f(0.0, H)));
  d = min(d, sailSeg(q, vec2f(0.0, 0.40 * H), vec2f(W, H)));
  d = min(d, sailSeg(q, vec2f(0.38 * W, 0.628 * H), vec2f(W, 0.0)));
  // T, one pitch on
  let t = q - vec2f(${f(SAIL_MARK.pitch)}, 0.0);
  d = min(d, sailSeg(t, vec2f(0.0, H), vec2f(W, H)));
  d = min(d, sailSeg(t, vec2f(0.5 * W, 0.0), vec2f(0.5 * W, H)));
  return 1.0 - smoothstep(${f(SAIL_MARK.stroke / 2)} - aa, ${f(SAIL_MARK.stroke / 2)} + aa, d);
}
// how far a ray from the wing's skin at p along R (both in the airframe's frame) runs to the fuselage's section s (its centre's height,
// half width, half height over the centre: sailSec), or −1: no hit ahead within SAIL_NEAR_M (the root's mirror)
const SAIL_NEAR_M = ${f(SAIL_MIRROR.reachM)};
fn sailFuseT(p: vec3f, R: vec3f, s: vec3f) -> f32 {
  let ia = 1.0 / (s.y * s.y); let ih = 1.0 / (s.z * s.z); let dy = p.y - s.x;
  let A = max(R.x * R.x * ia + R.y * R.y * ih, 1e-6); let B = 2.0 * (p.x * R.x * ia + dy * R.y * ih); let C = p.x * p.x * ia + dy * dy * ih - 1.0;
  let disc = B * B - 4.0 * A * C;
  let t = (-B - sqrt(max(disc, 0.0))) / (2.0 * A);
  let hit = select(t, -1.0, disc < 0.0 || t <= 0.0 || t > SAIL_NEAR_M);
  return hit;
}
// the same, its section taken again at the first pass's hit (the fuselage tapers along z); none behind tailZ
fn sailFuseHit(p: vec3f, R: vec3f) -> f32 {
  let t0 = sailFuseT(p, R, sailSec(p.z));
  let t1 = sailFuseT(p, R, sailSec(p.z + R.z * max(t0, 0.0)));
  let hz = p.z + R.z * t1;
  return select(t1, -1.0, t0 < 0.0 || t1 < 0.0 || hz < ${f(SAIL_BODY.rows[0][0])} || hz > ${f(SAIL_MIRROR.tailZ)});
}
// the fuselage in the wing's mirror at the root: its white gelcoat (and its marks) lit by the sun and the sky, the canopy's smoked acrylic dark over
// the cockpit with the sky's sheen in it (rgb, the share of the mirror it fills)
fn sailFuseMirror(p: vec3f, R: vec3f) -> vec4f {
  let t = sailFuseHit(p, R); if (t < 0.0) { return vec4f(0.0); }
  let q = p + R * t; let s2 = sailSec(q.z);
  let nl = normalize(vec3f(q.x / (s2.y * s2.y), (q.y - s2.x) / (s2.z * s2.z), 0.0));
  let nw = normalize(vec3f(dot(GI[0].xyz, nl), dot(GI[1].xyz, nl), dot(GI[2].xyz, nl)));
  let lit = (sunPerp() * max(dot(nw, normalize(F.sun.xyz)), 0.0) + ambientAt(nw)) / PI;
  let glass = step(${f(SAIL_CANOPY.z0 + 0.05)}, q.z) * step(q.z, ${f(SAIL_CANOPY.z1 - 0.05)}) * smoothstep(0.05, 0.12, q.y - s2.x - 0.6 * s2.z);
  let white = mix(${v3(LOOK.gelcoat)}, ${v3(SAIL_MARKS.paint)}, sailMarks(q, false, false, 0.0, 0.01)) * lit;
  let smoke = ${v3(SAIL_GLASS.tint)} * lit + skyMirror(normalize(vec3f(nw.x, abs(nw.y) + 0.2, nw.z))) * 0.12;
  return vec4f(mix(white, smoke, glass), 1.0);
}
// the share of the sun the cap's brim takes from a point of the pilot's head under it (head frame; sH: the sun in it): where the ray
// to the sun crosses the brim's plane inside its plan (BRIM_SHADE)
fn pilotBrim(hp: vec3f, sH: vec3f) -> f32 {
  if (sH.y <= 0.02 || hp.y >= ${f(BRIM_SHADE.y)}) { return 0.0; }
  let t = (${f(BRIM_SHADE.y)} - hp.y) / sH.y; let qx = hp.x + sH.x * t; let qz = hp.z + sH.z * t; let u = qx / ${f(BRIM_SHADE.half)};
  let reach = ${f(BRIM_SHADE.z0)} + ${f(BRIM_SHADE.reach)} * sqrt(max(1.0 - u * u, 0.0));
  return (1.0 - smoothstep(0.9, 1.0, abs(u))) * smoothstep(${f(BRIM_SHADE.z0)}, ${f(BRIM_SHADE.z0 + 0.012)}, qz) * (1.0 - smoothstep(reach - 0.006, reach + 0.006, qz));
}
// the face's hollows (FACE_AO) at a point of the head (head frame): 1 open … less in the eye sockets, under the nose, in the folds to
// the mouth's corners and under the lower lip
fn faceAO(hp: vec3f) -> f32 {
  let q = vec3f(abs(hp.x), hp.y, hp.z); var ao = 1.0;
${FACE_AO.blobs.map((b) => `  ao *= 1.0 - ${f(b.d)} * exp(-pow(length(q - ${v3(b.c)}) / ${f(b.r)}, 2.0));`).join('\n')}
  return ao;
}
// The moulded liner overlaps the tub. Work in airframe metres on both
// surfaces so the inset, its piping and the rail shadow cross that seam.
fn cockpitLiner(base: vec3f, p: vec3f, px: f32) -> vec3f {
  if (abs(p.x) < 0.235 || p.z < -1.81 || p.z > -0.87) { return base; }
  let reach = smoothstep(-1.79, -1.70, p.z) * (1.0 - smoothstep(-1.10, -1.04, p.z));
  let shadow = gband(p.y + 0.143, 0.013, 0.014 + px) * reach;
  let seam = gline(p.y + 0.101, 0.0017, px) * reach;
  var liner = base * (1.0 - 0.60 * shadow - 0.43 * seam);
  // Charcoal textile insert on the starboard side, below the rail.
  // Leave room for the trim and brake linkage on the port wall.
  let right = p.x > 0.0;
  let insertDist = rbox(p.zy - vec2f(-1.393, -0.225), vec2f(0.285, 0.073), 0.025);
  if (right && insertDist < 0.012) {
    let yarn = gn(p.zy * vec2f(360.0, 550.0));
    let cloth = vec3f(0.037, 0.048, 0.064) * (0.83 + 0.34 * yarn);
    let seamLight = gline(insertDist + 0.004, 0.002, px);
    let thread = gline(insertDist + 0.010, 0.0008, px) * (1.0 - smoothstep(0.001, 0.004, px))
               * smoothstep(0.18, 0.42, abs(fract(p.z * 150.0) - 0.5));
    liner = mix(liner, cloth * (1.0 + 0.95 * seamLight + 2.3 * thread), 1.0 - smoothstep(-px, px, insertDist));
  }
  // A satin backing plate seats the red catch in the sidewall.
  let catchAt = p.zy - vec2f(-1.020, -0.110);
  let plate = rbox(catchAt, vec2f(0.044, 0.029), 0.008);
  let socket = length(vec2f(abs(catchAt.x) - 0.033, catchAt.y + 0.011));
  let rivet = 1.0 - smoothstep(0.002 - px, 0.003 + px, socket);
  let mount = vec3f(0.082, 0.088, 0.093) * (1.0 + rivet * 2.2 + gline(plate + 0.002, 0.001, px));
  return mix(liner, mount, 1.0 - smoothstep(-px, px, plate));
}

fn sailChord(a: f32) -> f32 {
  let brk = ${f(SAIL_WING.brkAt)};
  let panel = select(mix(${f(SAIL_WING.root)}, ${f(SAIL_WING.brk)}, a / brk),
                     mix(${f(SAIL_WING.brk)}, ${f(SAIL_WING.tip)}, (a - brk) / (1.0 - brk)), a > brk);
  let tip = max(0.0, a - ${f(SAIL_WING.tipFrom)}) / ${f(1 - SAIL_WING.tipFrom)};
  return panel * (1.0 - 0.45 * tip * tip);
}

@fragment fn fsSolid(v: GV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (lodCut(floor(v.pos.xy), v.cut)) { discard; }
  var n = normalize(v.n); if (!ff) { n = -n; }
  let sun = normalize(F.sun.xyz);
  rimGlow = ${f(CRAFT_RIM)};
  // the terrain's shadow (either face: the sail lit from behind is lit by the same sun) and the west crest's at sunset (the near
  // shadow map holds only the ground round the eye; a low sun behind the Sierra crest lights no craft over the lake); the sunlit
  // ground's light on the faces turned down (the sail's lower surface, the tubes' undersides)
  sunVis = shadowAt(v.world, abs(dot(n, sun))) * crestLit(v.world, sun) * cloudSunAt(v.world, sun);
  // the sky's light and the ground's bounce where the craft hides them from itself (the occlusion Blender baked: the sailplane's)
  skyAdd = groundBounce(n.y) * v.ao; skyMul *= v.ao;
  gEnvLand = GI[${PR}].w; gGround = GI[${GR}].x; gCraft = vec2f(GI[0].w, GI[2].w); gHz = array<vec4f, ${HZ_N / 4}>(${[0, 1, 2, 3].map((i) => `GI[${HR + i}]`).join(', ')}); gSh = array<vec4f, ${HZ_N / 4}>(${[4, 5, 6, 7].map((i) => `GI[${HR + i}]`).join(', ')});
  // the pilot's things: the sail's shade, the body's own and the sky the wing hides, in the wing's frame (render/pilotLight.js)
  if (v.slot >= ${SLOT.pod}u && v.slot <= ${SLOT.carabiner}u) {
    let sw = vec3f(dot(vec3f(GI[0].x, GI[1].x, GI[2].x), sun), dot(vec3f(GI[0].y, GI[1].y, GI[2].y), sun), dot(vec3f(GI[0].z, GI[1].z, GI[2].z), sun));
    var nw = normalize(v.wn); if (!ff) { nw = -nw; }
    pilotLight(v.wf, nw, sw, clamp(GI[4].y, 0.0, 1.0), select(-1.0, GI[4].z, GI[${PR}].z > 0.5));   // the paraglider's: its sun share
  }
  let lp = v.lp; let au = abs(v.uc.x); let c = v.uc.y;
  let aa = max(length(fwidth(lp)), 1e-4);
  // Only spanwise coverage filters the navy wing bands. The chord
  // spans a whole pixel viewed from aft and would wash them out.
  let spanPixel = max(fwidth(v.uc.x) * ${f(SAIL_WING.spanM / 2)}, 1e-4);
  // the sailplane's cockpit in the sills' shade: its tub, the handles and the stick lit only where the sun climbs in over the sills
  if (v.slot == ${SLOT.cockpit}u || v.slot == ${SLOT.knob}u || v.slot == ${SLOT.seat}u || (v.slot == ${SLOT.frame}u && (v.uc.x < 0.5 || v.uc.x > ${f(FRAME_CODE.tube - 0.5)}))) {
    sunVis *= cockpitSun(lp, vec3f(dot(vec3f(GI[0].x, GI[1].x, GI[2].x), sun), dot(vec3f(GI[0].y, GI[1].y, GI[2].y), sun), dot(vec3f(GI[0].z, GI[1].z, GI[2].z), sun)));
  }
  // the sailplane pilot's head under the glass (render/pilotHead.js): the sun through the acrylic, the white cockpit's warm bounce from
  // below, the cap's brim shading the face and the glasses under it from the sun and the sky (pilotBrim)
  if (v.slot >= ${SLOT.face}u && v.slot <= ${SLOT.shades}u) {
    let sw = vec3f(dot(vec3f(GI[0].x, GI[1].x, GI[2].x), sun), dot(vec3f(GI[0].y, GI[1].y, GI[2].y), sun), dot(vec3f(GI[0].z, GI[1].z, GI[2].z), sun));
    sunVis *= cockpitSun(v.wf, sw); skyMul *= ${f(COCKPIT_SUN.glass)};   // the sky's light through the smoked acrylic too
    skyAdd += sunPerp() * ${v3(COCKPIT_BOUNCE.warm)} * ${f(COCKPIT_BOUNCE.k)} * (0.5 - 0.5 * dot(vec3f(GI[0].y, GI[1].y, GI[2].y), n));
    if (v.slot != ${SLOT.capCloth}u) {
      let sH = vec3f(dot(vec3f(GI[5].x, GI[6].x, GI[7].x), sw), dot(vec3f(GI[5].y, GI[6].y, GI[7].y), sw), dot(vec3f(GI[5].z, GI[6].z, GI[7].z), sw));
      sunVis *= 1.0 - pilotBrim(lp, sH);
      skyMul *= 1.0 - ${f(BRIM_SHADE.sky)} * smoothstep(${f(BRIM_SHADE.y - 0.09)}, ${f(BRIM_SHADE.y - 0.05)}, lp.y) * (1.0 - step(${f(BRIM_SHADE.y)}, lp.y)) * smoothstep(0.02, 0.06, lp.z);
    }
  }
  var col = vec3f(0.0);
  switch (v.slot) {
    case ${SLOT.film}u, ${SLOT.dacronLE}u, ${SLOT.dacronTE}u, ${SLOT.under}u: {
      // the battens: chordwise lines at their stations (a pocket a shade darker on top, dark against the light); the seams along the
      // panels; the scrim
      let ch = max(${f(chordAt(0))} * (1.0 - au) + ${f(HANG.tipChordM)} * au, 0.3);
      let bu = au * ${HANG.battens}.0; let bd = (fract(bu + 0.5) - 0.5) / ${HANG.battens}.0 * ${f(HANG.spanM / 2)};
      let top = v.slot == ${SLOT.film}u; let low = v.slot == ${SLOT.under}u;
      // the batten's sewn pocket on top: a channel 25 mm
      let batten = gline(bd, 0.025, aa) * smoothstep(0.02, 0.08, c) * (1.0 - smoothstep(0.9, 0.98, c));
      // the top surface's panel by chord (the lower surface's light comes through the top's panel over it), its piping where the panels
      // meet and along the tip panel's edge, the centre seam over the keel
      let le = ${f(PANELS.le0)} - ${f(PANELS.leTip)} * au;
      let over = select(select(${SLOT.film}u, ${SLOT.dacronTE}u, c > ${f(PANELS.te)}), ${SLOT.dacronLE}u, c < le);
      var kind = v.slot;
      if (top) { kind = over; }
      let seam = select(0.0, max(max(max(gline((c - le) * ch, 0.012, aa), gline((c - ${f(PANELS.te)}) * ch, 0.012, aa)), gline(lp.x, 0.012, aa) * (1.0 - smoothstep(0.0, 0.05, au))),
        gline((au - ${f(PANELS.tipS)}) * ${f(HANG.spanM / 2)}, 0.012, aa)), top);
      // the film's X-ply: dark fibres on the diagonals under the clear film (gline keeps its energy: a far scrim greys to its mean)
      let xk = ${f(1 / XPLY.pitchM)}; let sx = (lp.x + lp.z) * xk; let sz = (lp.x - lp.z) * xk;
      let scrim = (gline(fract(sx) - 0.5, ${f(XPLY.wM)} * xk, aa * xk) + gline(fract(sz) - 0.5, ${f(XPLY.wM)} * xk, aa * xk)) * 0.5;
      let wearN = (1.0 - smoothstep(0.0, 0.35, au)) * (1.0 - smoothstep(0.0, 0.25, c));   // sun fade and scuffs toward the nose
      let crinkle = 0.03 * (gn(vec2f(lp.x * 3.0, lp.z * 22.0)) - 0.5);
      // the billow between the battens (PANELS.sagM): the taut sail flat over the battens' run, each bay lifting a few millimetres only
      // over the trailing edge's free cloth; its spanwise slope tilts the normal along the wing's span (the world's way of the wing's x).
      // Only on the sail's sunlit side: the side away from the sun takes no direct light whatever its slope, so it glows evenly with the
      // sun through it, the battens faint lines
      if (top) {
        let ax = normalize(vec3f(GI[0].x, GI[1].x, GI[2].x));
        let lit = smoothstep(-0.02, 0.12, dot(n, sun));
        let slope = ${f(PANELS.sagM)} * 3.14159 * ${HANG.battens}.0 / ${f(HANG.spanM / 2)} * cos(3.14159 * fract(bu)) * smoothstep(${f(PANELS.billow[0])}, ${f(PANELS.billow[1])}, c) * lit;
        n = normalize(n + ax * sign(v.uc.x) * slope);
        // the camber read from above: the section's chordwise slope (render/gliderMesh.js sailTop) once more on the normal, so the film
        // brightens up its rising front and falls off over the long aft run, the way a cambered sail reads in the sun
        let az = normalize(vec3f(GI[0].z, GI[1].z, GI[2].z)); let at = ${f(HANG.camber.at)};
        let cs = mix(${f(HANG.camber.root)}, ${f(HANG.camber.tip)}, au) * select(-2.0 * (c - at) / ((1.0 - at) * (1.0 - at)), 2.0 * (at - c) / (at * at), c < at);
        n = normalize(n - az * cs * ${f(FILM_CAMBER)} * lit);
      }
      // the tension wrinkles (WRINKLE): from the nose and from each tip, deeper with the load, on both skins (the lower a little less)
      if (top || low) {
        let load = clamp(GI[3].x, 0.5, 2.0);
        let qn = vec2f(abs(lp.x), lp.z - ${f(HANG.noseZ)}); let rn = length(qn);
        let an = atan2(qn.x, qn.y) * ${f(2 * WRINKLE.noseN / Math.PI)};
        let wN = sin(6.28318 * an) * (0.5 + gh(vec2f(floor(an + 0.5), 3.1))) * exp(-rn / ${f(WRINKLE.noseL)}) * smoothstep(0.1, 0.35, rn)
          * (1.0 - smoothstep(0.25, 0.5, aa * ${f(2 * WRINKLE.noseN / Math.PI)} / max(rn, 0.1)));
        let qt = vec2f(${f(HANG.spanM / 2)} - abs(lp.x), lp.z - ${f(leZ(1))}); let rt = length(qt);
        let aT = atan2(qt.y, qt.x) * ${f(2 * WRINKLE.tipN / Math.PI)};
        let wT = sin(6.28318 * aT) * (0.5 + gh(vec2f(floor(aT + 0.5), 7.7))) * exp(-rt / ${f(WRINKLE.tipL)}) * smoothstep(0.05, 0.25, rt)
          * (1.0 - smoothstep(0.25, 0.5, aa * ${f(2 * WRINKLE.tipN / Math.PI)} / max(rt, 0.1)));
        n = bumpN(n, v.rp, ${f(WRINKLE.m)} * load * select(${f(WRINKLE.lower)}, 1.0, top) * (wN + 0.8 * wT));
      }
      // the lower surface's panels (PANELS.dye): cream Dacron, the outer panels and the band behind the leading edge in navy, chordwise
      // seams between its panels, the keel's pocket along the root in navy
      let uSeam = max(max(gline(au - 0.22, 0.004, aa / 4.95), gline(au - 0.42, 0.004, aa / 4.95)), max(gline(au - 0.60, 0.004, aa / 4.95), gline(au - 0.78, 0.004, aa / 4.95)));
      let outer = smoothstep(0.595, 0.605, au); let band = 1.0 - smoothstep(0.15, 0.16, c / ${f(HANG.lower.closeAt)}); let keelP = 1.0 - smoothstep(0.05, 0.06, abs(lp.x));
      var alb = vec3f(0.0); var rough = 0.4; var fabric = 0.3; var tr = 0.12; var back = vec3f(0.9);
      // the film a clear laminate over the cream, with a gloss; the Dacron matte woven: navy at the leading edge (paler where the sun
      // has faded it toward the nose), cream aft; the keel's pocket (the trailing edge's cloth sewn round the keel) navy; the tip panel
      // over all three outboard of PANELS.tipS
      if (kind == ${SLOT.film}u) { alb = ${v3(PANELS.dye.film)} * (1.0 + crinkle) * (1.0 - ${f(XPLY.dark)} * scrim);
        rough = 0.6; fabric = 1.0; tr = ${f(PANELS.transmit.film)}; back = ${v3(PANELS.tint.film)}; }
      else if (kind == ${SLOT.dacronLE}u) { alb = ${v3(PANELS.dye.le)} * (1.0 + 0.25 * wearN) * (1.0 + 0.5 * crinkle);
        rough = 0.75; fabric = 0.9; tr = ${f(PANELS.transmit.le)}; back = ${v3(PANELS.tint.le)}; }
      else if (kind == ${SLOT.dacronTE}u) {
        let pocket = select(0.0, 1.0, v.slot == ${SLOT.dacronTE}u && abs(lp.x) < 0.1);
        let hemK = ${f(PANELS.hem)} * smoothstep(0.99, 1.0, c);   // the hem tape along the trailing edge: a thin crisp line
        alb = mix(${v3(PANELS.dye.te)}, ${v3(PANELS.dye.keel)}, pocket) * (1.0 - hemK) * (1.0 + crinkle); rough = 0.75; fabric = 0.9; tr = ${f(PANELS.transmit.te)};
        back = mix(${v3(PANELS.tint.te)}, ${v3(throughTint(PANELS.dye.keel))}, pocket);
      }
      else {
        alb = mix(mix(mix(${v3(PANELS.dye.under)}, ${v3(PANELS.dye.outer)}, outer), ${v3(PANELS.dye.band)}, band), ${v3(PANELS.dye.keel)}, keelP);
        alb *= (1.0 + crinkle) * (1.0 - 0.35 * uSeam); rough = 0.75; fabric = 0.9; tr = ${f(PANELS.transmit.under)};
        // the light through it: its own colour (a cream panel glows cream, never the product of two layers' dyes), dimmed by
        // the top's panel over it and that panel's batten pockets
        let topT = select(${f(PANELS.transmit.film)}, ${f(PANELS.transmit.le)}, over != ${SLOT.film}u);
        back = mix(mix(mix(${v3(throughTint(PANELS.dye.under))}, ${v3(throughTint(PANELS.dye.outer))}, outer), ${v3(throughTint(PANELS.dye.band))}, band),
          ${v3(throughTint(PANELS.dye.keel))}, keelP) * topT * (1.0 - ${f(SAIL_THROUGH.batten)} * gline(bd, ${f(SAIL_THROUGH.battenM)}, aa)) * (1.0 - 0.5 * uSeam);
      }
      let tipP = select(0.0, smoothstep(-aa, aa, (au - ${f(PANELS.tipS)}) * ${f(HANG.spanM / 2)}), top);
      alb = mix(alb, ${v3(PANELS.dye.tip)} * (1.0 + crinkle), tipP); back = mix(back, ${v3(PANELS.tint.tip)}, tipP); tr = mix(tr, ${f(PANELS.transmit.le)}, tipP);
      let pocketK = select(0.0, ${f(PANELS.pocket)}, top) * batten;   // the batten pockets a faint line on top, never a rib
      alb *= (1.0 - 0.15 * seam) * (1.0 - pocketK);
      alb = mix(alb, ${v3(PANELS.dye.pipe)}, select(0.0, 0.85, top) * seam);   // the navy piping on the panels' seams
      // A shaped load panel behind the leading edge. Its narrow piping
      // and translucent backing travel with the sewn seam during flex.
      if (top) {
        let sweep = (c - le) * ch;
        let depthM = 0.035 + 0.39 * au * au;
        let taper = smoothstep(0.03, 0.28, au) * (1.0 - tipP);
        let cutPx = max(fwidth(sweep), 0.0001);
        let panel = taper * gband(sweep - depthM * 0.5, depthM * 0.5, cutPx);
        let piping = taper * gline(sweep - depthM - 0.041, 0.022, cutPx);
        let dye = clamp(panel + piping, 0.0, 1.0);
        alb = mix(alb, ${v3(DYE.chart)} * (1.0 + crinkle), dye);
        back = mix(back, ${v3(throughTint(DYE.chart))}, dye);
        tr = mix(tr, 0.19, dye);
        // Fan-shaped doubler and a tension tab at each batten end.
        let aft = (1.0 - c) * ch;
        let tab = gband(bd, 0.011 + 0.27 * max(aft, 0.0), aa) * (1.0 - smoothstep(0.04, 0.105, aft));
        alb *= 1.0 - 0.35 * tab;
        tr *= 1.0 - 0.65 * tab;
      }
      // the batten itself (a tube about 2 cm across in its pocket) a dark line in the light through the sheet; thin, so far off it greys
      if (!low) { back *= (1.0 - ${f(SAIL_THROUGH.batten)} * gline(bd, ${f(SAIL_THROUGH.battenM)}, aa) * smoothstep(0.02, 0.08, c)) * (1.0 - 0.6 * seam); }
      // the frame inside the sail, soft shadows in the light through it (they ride a few centimetres under the cloth): the keel along
      // the root, the crossbar from the keel at the hang point out to the leading edge at the side wires' junction (CROSSBAR)
      let xbarK = clamp(abs(lp.x) / ${f(CROSSBAR.x)}, 0.0, 1.0);
      let xbar = gline(lp.z - ${f(CROSSBAR.z0)} - ${f(CROSSBAR.z - CROSSBAR.z0)} * xbarK, ${f(CROSSBAR.r)}, aa) * (1.0 - step(${f(CROSSBAR.x)}, abs(lp.x)));
      let frameShade = ${f(SAIL_THROUGH.frame)} * max(xbar, gline(lp.x, ${f(CROSSBAR.r)}, aa));
      back *= 1.0 - frameShade;
      col = cloth(v.world, n, alb, rough, fabric, tr, back, ${f(SAIL_THROUGH.sky)});
      // the film over the scrim: a soft sheen (FILM) mirroring the sky and the shore's skyline blurred, the sun's broad highlight on it
      if (kind == ${SLOT.film}u) {
        let V = normalize(F.cam.xyz - v.world); let fF = (0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0)) * ${f(FILM.sheen)};
        col = col * (1.0 - fF) + envSkyline(reflect(-V, n), ${f(FILM.blur)}) * fF + ggxSpec(n, V, sun, ${f(FILM.rough)}, vec3f(0.04)) * sunPerp() * ${f(FILM.sheen)};
      }
    }
    case ${SLOT.tube}u: {   // 7075 aluminium, satin anodised in a dark grey (never chrome); scuffed, a fine grain along the tube
      let scr = gn(vec2f(lp.y * 40.0, lp.x * 40.0 + lp.z * 40.0));
      col = shadeM(v.world, n, ${v3(LOOK.anodised)} * (0.9 + 0.15 * scr), ${f(TUBE_ROUGH)}, 0.0, 0.0, ${f(TUBE_MATTE)}, 0.0);
    }
    case ${SLOT.carbon}u: {   // the carbon basetube under a clear coat; lighter matte grip tape at the hands
      let grip = smoothstep(0.30, 0.34, abs(lp.x)) * (1.0 - smoothstep(0.5, 0.54, abs(lp.x)));
      col = paint(v.world, n, mix(vec3f(0.025, 0.026, 0.028), vec3f(0.05, 0.05, 0.05), grip), mix(0.4, 0.85, grip), mix(0.6, 0.0, grip), 1.0, 1.0);
    }
    case ${SLOT.fitting}u: { col = metalShade(v.world, n, ${v3(LOOK.steel)}, 0.45, 0.9, 1.0); }
    case ${SLOT.carabiner}u: { col = metalShade(v.world, n, ${v3(LOOK.steel)}, 0.35, 1.0, 1.0); }
    case ${SLOT.pod}u, ${SLOT.chute}u: {
      if (GI[${PR}].z > 0.5) {
        // the paraglider's seated harness (PARA_HARNESS): the seat and the back in navy Cordura, a welt a shade darker along the
        // seat's edges, the reserve's handle on the right of the seat; the airbag under the seat a navy-charcoal nylon, its panels'
        // seams soft grooves across it (seamM deep, darker in them), the cloth's creases along the body; all of it matte cloth
        let crease = gn(vec2f(lp.z * 9.0, atan2(lp.y + 0.1, lp.x) * 3.0));
        let bag = v.slot == ${SLOT.chute}u;
        var alb = select(${v3(PARA_HARNESS.seat)}, ${v3(PARA_HARNESS.airbag)}, bag) * (0.9 + 0.2 * crease);
        let seam = gline(fract(lp.z / ${f(PARA_HARNESS.panelM)} + 0.5) - 0.5, 0.05, aa / ${f(PARA_HARNESS.panelM)});
        let pipe = select(gline(abs(lp.x) - ${f(PARA_HARNESS.pipeX)}, 0.008, aa), 0.0, bag);
        alb = mix(alb, ${v3(PARA_HARNESS.pipe)}, 0.85 * pipe) * select(1.0, 1.0 - ${f(1 - PARA_HARNESS.seam)} * seam, bag);
        if (bag) { let sg = fract(lp.z / ${f(PARA_HARNESS.panelM)} + 0.5) - 0.5; n = bumpN(n, v.rp, -${f(PARA_HARNESS.seamM)} * exp(-pow(sg * ${f(PARA_HARNESS.panelM)} / 0.012, 2.0)) * (1.0 - smoothstep(0.004, 0.02, aa))); }
        let hq = vec2f(lp.z - ${f(PARA_HARNESS.handle[0])}, lp.y - ${f(PARA_HARNESS.handle[1])});
        let handle = select(0.0, 1.0 - smoothstep(-0.002, 0.002, rbox(hq, vec2f(0.04, 0.015), 0.008)), !bag && lp.x > 0.15);
        alb = mix(alb, ${v3(PARA_HARNESS.handleC)}, handle);
        col = shadeM(v.world, n, alb, 0.95, 0.0, 0.12, mix(1.0, 0.5, handle), 0.0);
        return finish(col, v.pos.xy, v.world);
      }
      // the hang glider's harness in Cordura (POD_SIDE): one bag of near-black sides over a charcoal belly with a piped seam between, a
      // navy-black nylon panel over the back from behind the shoulders to the end (LOOK.podBack, its edge piped a shade over
      // it), every seam along the bag by its UV map's place round it (v.uc.x), the reserve's container under the chest a shade apart with
      // its grey handle. The webbing (45 mm, a lighter grey, raised, stitched along both edges): each shoulder strap from its suspension
      // anchor over the shoulder and down the chest, the chest strap across between them with its aluminium buckle; the armholes bound
      // in a raised charcoal edge round the sleeves; the zip along each side between its tapes.
      // Its folds: long soft creases down the body and tension wrinkles at the waist (a few mm, gone at a distance). Every line here
      // is by the harness's place (lp), not its coarse rings' normals, ahead of the back panel
      // the armholes: the pod opens round each upper arm where it leaves the harness (the arms' bones from render/pilotLight.js BODY)
      let k = clamp(GI[4].y, 0.0, 1.0); let q = vec3f(abs(lp.x), lp.y, lp.z);
      let dArm = length(q - plSeg(q, plRot(${v3(BODY[3][0])}, k), plRot(${v3(BODY[3][1])}, k)));
      let fore = step(lp.z, -0.12);
      if (fore > 0.5 && dArm < ${f(ARMHOLE_M)}) { discard; }
      let bindT = clamp((dArm - ${f(ARMHOLE_M)}) / ${f(HARNESS.bindM)}, 0.0, 1.0);
      let bind = (1.0 - smoothstep(0.8, 1.0, bindT)) * fore;
      var nw = normalize(v.wn); if (!ff) { nw = -nw; }
      let ang = atan2(lp.y + 0.12, lp.x);
      // the pod's axis height ahead of the waist (its rings' centres, render/gliderMesh.js POD): which side of it is the back
      let yc = mix(${f(POD[1].y)}, ${f(POD[5].y)}, clamp((lp.z - ${f(POD[1].z)}) / ${f(POD[5].z - POD[1].z)}, 0.0, 1.0));
      let ends = HANG_SUSP;
      let back = lp.y > yc;
      // each shoulder strap: along the back from its anchor to the collar, over the front of the shoulder (the pod's rounded nose) at
      // HARNESS.chestX[0] out, then aft under the chest to the chest strap
      let sx = select(mix(${f(HARNESS.chestX[0])}, ${f(HARNESS.chestX[1])}, smoothstep(-0.43, ${f(HARNESS.chestZ)}, lp.z)), mix(${f(HARNESS.chestX[0])}, ends.x, smoothstep(-0.43, ends.z, lp.z)), back);
      let sD = abs(lp.x) - sx;
      let sOn = select(1.0 - smoothstep(${f(HARNESS.chestZ)}, ${f(HARNESS.chestZ + 0.06)}, lp.z), step(lp.z, ends.z), back);
      let wHalf = ${f(HARNESS.webM / 2)};
      let shoulder = gband(sD, wHalf, aa) * sOn;
      let chestD = lp.z - ${f(HARNESS.chestZ)};
      let under = select(1.0, 0.0, back) * smoothstep(0.02, 0.06, yc - lp.y);
      let chest = gband(chestD, ${f(HARNESS.chestWebM / 2)}, aa) * (1.0 - smoothstep(sx - 0.005, sx + 0.005, abs(lp.x))) * under;
      // the chest strap's quick-release buckle (BUCKLE): a satin aluminium body with rounded corners and a bevelled edge, a ribbed
      // squeeze tab each side, the black anodised tongue in its middle with the webbing's bar slot
      let bq = vec2f(lp.x, chestD);
      let dBody = rbox(bq, ${v2(BUCKLE.body)}, ${f(BUCKLE.corner)});
      let bk = (1.0 - smoothstep(-0.0006, 0.0006, dBody)) * under;
      let dTongue = rbox(bq, ${v2(BUCKLE.tongue)}, ${f(BUCKLE.corner * 0.6)});
      let tongue = (1.0 - smoothstep(-0.0006, 0.0006, dTongue)) * bk;
      let bkSlot = (1.0 - smoothstep(-0.0005, 0.0005, rbox(bq - vec2f(0.0, ${f(BUCKLE.slot[2])}), ${v2(BUCKLE.slot)}, 0.0015))) * tongue;
      let tabX = abs(lp.x) - ${f(BUCKLE.tabs[0])};
      let tab = step(0.0, tabX) * step(tabX, ${f(BUCKLE.tabs[1])}) * step(abs(chestD), ${f(BUCKLE.tabs[2])}) * bk;
      let rib = gline(fract(chestD / ${f(BUCKLE.rib)} + 0.5) - 0.5, 0.25, aa / ${f(BUCKLE.rib)}) * tab;
      let stitch = max(gline(abs(sD) - wHalf * 0.72, 0.0012, aa) * shoulder, gline(abs(chestD) - ${f(HARNESS.chestWebM / 2)} * 0.7, 0.0012, aa) * chest) * step(0.45, fract((lp.z + lp.x) * 140.0));
      // the leg bag's compression straps round its top and sides (POD_STRAP), each with its ladder-lock buckle on the side: the
      // webbing's grey across the dark Cordura, so the bag reads as a harness's, never a smooth float
      let legStrap = max(gband(lp.z - ${f(POD_STRAP.z[0])}, ${f(POD_STRAP.webM / 2)}, aa), gband(lp.z - ${f(POD_STRAP.z[1])}, ${f(POD_STRAP.webM / 2)}, aa)) * smoothstep(-0.35, -0.15, nw.y);
      let lad = min(rbox(vec2f(abs(lp.x) - ${f(POD_STRAP.buckleX)}, lp.z - ${f(POD_STRAP.z[0])}), ${v2(POD_STRAP.buckle)}, 0.004), rbox(vec2f(abs(lp.x) - ${f(POD_STRAP.buckleX)}, lp.z - ${f(POD_STRAP.z[1])}), ${v2(POD_STRAP.buckle)}, 0.004));
      let ladder = (1.0 - smoothstep(-0.0008, 0.0008, lad)) * step(-0.2, nw.y);
      let web = max(max(shoulder, chest), legStrap);
      let legDz = min(abs(lp.z - ${f(POD_STRAP.z[0])}), abs(lp.z - ${f(POD_STRAP.z[1])}));
      let legStitch = gline(legDz - ${f(POD_STRAP.webM / 2 * 0.72)}, 0.0012, aa) * legStrap * step(0.45, fract((lp.x + lp.y) * 140.0));
      // none over the rounded end, none on the chest's rounded front (its rings' angle would streak there)
      let near = (1.0 - smoothstep(0.004, 0.02, aa)) * smoothstep(-0.40, -0.28, lp.z) * (1.0 - smoothstep(${f(POD_FOLD.end[0])}, ${f(POD_FOLD.end[1])}, lp.z));
      let noseF = 1.0 - smoothstep(-0.40, -0.30, lp.z);   // the rounded front's own soft folds, by its face (x, y) where the angle round would streak
      // the back's cloth pulled by the shoulder straps and the weight in the harness: creases running back and out from each strap's
      // anchor over the shoulders, fading down the back (POD_FOLD.pull: their height, their spacing across, how far back they run)
      let pullK = exp(-max(lp.z - ends.z, 0.0) / ${f(POD_FOLD.pull[2])}) * smoothstep(ends.z - 0.12, ends.z, lp.z) * select(0.0, 1.0, back);
      let pull = sin((abs(lp.x) * 0.8 + (lp.z - ends.z) * 0.6) * ${f(2 * Math.PI / POD_FOLD.pull[1])} + 2.0 * gn(vec2f(lp.x * 9.0, lp.z * 3.0))) * pullK;
      let h = (${f(POD_FOLD.crease)} * (gn(vec2f(lp.z * 5.0, ang * 4.0)) - 0.5) * near + ${f(POD_FOLD.pull[0])} * pull * near
        + 0.005 * (gn(vec2f(lp.x * 11.0, lp.y * 7.0 + lp.z * 4.0)) - 0.5) * noseF * (1.0 - smoothstep(0.004, 0.02, aa))) * (1.0 - web)
        + (0.002 * web + 0.003 * sin(3.14159 * bindT) * fore * step(bindT, 0.999)) * (1.0 - smoothstep(0.004, 0.02, aa))
        + (${f(BUCKLE.raise)} * (1.0 - smoothstep(-${f(BUCKLE.bevel)}, 0.0, dBody)) + 0.0012 * (1.0 - smoothstep(-0.0015, 0.0, dTongue)) - 0.0015 * bkSlot - 0.0006 * rib)
          * under * (1.0 - smoothstep(0.002, 0.008, aa));
      n = bumpN(n, v.rp, h);
      // the folds' slope (podFold, which moved the skin at the near level) tilts the normal along the pod and round it, the troughs
      // in their own shade: by their function's own slope, smooth at any size on the screen (no 2 × 2 steps of a derivative)
      let fold = podFold(lp) * (1.0 - web);
      let sl2 = podSlope(lp) * (1.0 - web) * (1.0 - smoothstep(0.004, 0.03, aa));
      let az = normalize(vec3f(GI[0].z, GI[1].z, GI[2].z)); let tw = normalize(cross(az, n) + vec3f(1e-5, 0.0, 0.0));
      n = normalize(n - az * sl2.x + tw * sl2.y);
      // the seams' place round the bag (Blender's UV map: 0 the top, 1 the belly's centre) and a pixel of it
      let ru = abs(v.uc.x); let nu = max(fwidth(v.uc.x), 1e-4);
      let along = smoothstep(-0.32, -0.28, lp.z) * (1.0 - smoothstep(${f(POD_FOLD.end[0])}, ${f(POD_FOLD.end[1])}, lp.z));
      let backW = (1.0 - smoothstep(${f(POD_SIDE.back - 0.02)}, ${f(POD_SIDE.back)}, ru)) * along;
      let pipe = gline(ru - ${f(POD_SIDE.back)}, 0.01, nu) * along;
      let zipD = ru - ${f(POD_SIDE.zip)};
      let zip = gline(zipD, 0.006, nu) * along;
      let tape = gline(abs(zipD) - ${f(POD_SIDE.tape)}, 0.006, nu) * along;
      let belly = smoothstep(${f(POD_SIDE.bellyU - 0.03)}, ${f(POD_SIDE.bellyU)}, ru);
      var alb = mix(${v3(POD_SIDE.side)}, ${v3(POD_SIDE.belly)}, belly) * (0.92 + 0.16 * gn(vec2f(lp.z * 3.0, ang * 2.0)));
      alb = mix(alb, ${v3(POD_SIDE.pipe)}, gline(ru - ${f(POD_SIDE.bellyU)}, 0.008, nu) * along * 0.85);   // the belly panel's piped seam
      alb = mix(alb, ${v3(LOOK.podBack)}, backW);
      // Two bias-cut side gussets and reflective piping, under the webbing.
      let bias = ru - 0.205 - 0.115 * smoothstep(0.1, 0.94, lp.z);
      let gusset = gband(bias, 0.086, nu) * along;
      let edgeTape = gline(bias + 0.088, 0.011, nu) * along;
      alb = mix(alb, ${v3(DYE.chart)}, 0.65 * gusset);
      alb = mix(alb, ${v3(DYE.cream)}, 0.68 * edgeTape);
      // the back's centre panel sewn in along the body (POD_CLOTH: its seams' place across, each a darker welt with its stitching), and
      // the nylon's weave up close: cloth, never a moulded float
      let cseam = gline(abs(lp.x) - ${f(POD_CLOTH.seamX)}, 0.004, aa) * backW;
      let weaveP = (gn(vec2f(lp.x, lp.z) * 1400.0) - 0.5) * (1.0 - smoothstep(0.0006, 0.0018, aa));
      alb *= (1.0 - 0.45 * cseam) * (1.0 + ${f(POD_CLOTH.weave)} * weaveP);
      if (v.slot == ${SLOT.chute}u) { alb = vec3f(0.07, 0.072, 0.078); alb = mix(alb, ${v3(POD_SIDE.tapeC)}, gline(lp.x, 0.012, aa)); }
      alb = mix(alb, ${v3(POD_SIDE.pipe)}, pipe * 0.9);
      alb = mix(alb, ${v3(POD_SIDE.tapeC)}, tape * 0.9);   // the zip's tapes a grey the chase camera sees along each side
      // the webbing: black nylon a shade over the Cordura, its tight weave's ribs along it and its edges rolled darker (WEB), so it reads
      // as strapping, never a pale band
      let wAlong = select(select(lp.x, lp.z, shoulder > 0.0), lp.x, legStrap > max(shoulder, chest));
      let wRib = 0.5 + 0.5 * sin(wAlong * ${f(2 * Math.PI / WEB.ribM)}) * (1.0 - smoothstep(0.0004, 0.0012, aa));
      alb = mix(alb, ${v3(WEB.nylon)} * (1.0 + ${f(WEB.rib)} * (wRib - 0.5)), web);
      alb = mix(alb, ${v3(WEB.thread)}, max(stitch, legStitch) * 0.7);
      alb = mix(alb, vec3f(0.03, 0.031, 0.034), bind);
      alb = mix(alb, vec3f(0.012), zip * 0.9);
      alb *= 1.0 - clamp(-fold / ${f(POD_FOLD.m)}, 0.0, 1.0) * ${f(POD_FOLD.cavity)};   // the folds' deep troughs in their own shade (the crowns keep the cloth's colour: shaped by the light, never painted stripes)
      let legEdge = legDz - ${f(POD_STRAP.webM / 2)};
      alb *= 1.0 - ${f(WEB.shade)} * (1.0 - smoothstep(0.0, ${f(WEB.shadeM)}, legEdge)) * step(0.0, legEdge) * smoothstep(-0.35, -0.15, nw.y);   // the strap's shade on the bag
      let metalA = mix(mix(vec3f(0.58, 0.585, 0.6), vec3f(0.30, 0.305, 0.31), rib), mix(vec3f(0.035, 0.036, 0.04), vec3f(0.006), bkSlot), tongue);
      alb = mix(alb, metalA, bk);
      alb = mix(alb, vec3f(0.035, 0.036, 0.04), ladder);   // the ladder locks' black anodised aluminium
      // the sides' matte Cordura against the back panel's smoother nylon (a soft sheen along the back's folds)
      col = shadeM(v.world, n, alb, mix(mix(mix(0.9, 0.75, backW), ${f(WEB.rough)}, web), mix(0.42, 0.4, tongue), bk), bk * mix(0.8, 0.6, tongue) * (1.0 - bkSlot), ${f(POD_FOLD.sheen)},
        mix(mix(0.95, 0.9, backW), 0.0, bk), 0.0);
    }
    case ${SLOT.helmet}u: {
      if (v.uc.y > 0.5) {   // the chin curtain (render/gliderMesh.js curtainAt): charcoal padded nylon, quilted in rings round the neck, a seam at the rim
        let r = length(vec2f(lp.x / ${f(CURTAIN.neck.rx)}, (lp.z - ${f(CURTAIN.neck.z)}) / ${f(CURTAIN.neck.rz)}));
        let quilt = 0.5 + 0.5 * cos(r * 18.0); let pleat = gn(vec2f(atan2(lp.z, lp.x) * 6.0, r * 2.0));
        let alb = vec3f(0.055, 0.057, 0.062) * (0.8 + 0.25 * quilt + 0.15 * pleat);
        col = shadeM(v.world, n, alb, 0.85, 0.0, 0.5, 0.9, 0.0);
        return finish(col, v.pos.xy, v.world);
      }
      // a two-tone full-face shell (HELMET): satin anthracite over the crown and the upper sides, scuffed low; the chin bar and a
      // band along the lower rim, rising toward the nape, in carbon look (a fine 2/2 twill, gone at a distance), a thin pin line a
      // shade over the shell between the two (HELMET.pin); the wide visor's port ringed by a black rubber seal; a black visor pivot at each temple with its screw;
      // a black rubber trim round the neck
      let d = helmetDir(lp);
      let port = helmetPort(d);
      let ew = max(fwidth(port), 1e-3); let front = smoothstep(-0.05, 0.05, d.z);
      let seal = (1.0 - smoothstep(1.08 - ew, 1.08 + ew, port)) * front;
      let dw = max(length(fwidth(d)), 1e-3);
      let split = max(chinK(d) - 0.12, (${f(HELMET.band.y)} + ${f(HELMET.band.rise)} * max(-d.z, 0.0)) - d.y);
      let carbon = smoothstep(-dw, dw, split);
      let pin = gline(split - 0.012, 0.008, dw) * (1.0 - seal);
      // the visor pivot: a round disc about its centre's direction on each side (a disc in the across and up plane stretched along the side's curve to a slot)
      let pv = select(1.0, length(vec3f(abs(d.x), d.y, d.z) - ${v3(norm3(HELMET.pivot.slice(0, 3)))}), abs(d.x) > 0.6);
      let pivot = 1.0 - smoothstep(${f(HELMET.pivot[3])} - dw, ${f(HELMET.pivot[3])} + dw, pv); let screw = 1.0 - smoothstep(${f(HELMET.pivot[3] * 0.35)} - dw, ${f(HELMET.pivot[3] * 0.35)} + dw, pv);
      let trim = 1.0 - smoothstep(-0.84, -0.80, d.y + 0.25 * d.z);
      let tw = lp * 260.0; let weave = step(0.5, fract((tw.x + tw.y + tw.z) * 0.5 + 0.25 * step(0.5, fract((tw.x - tw.y) * 0.5))));
      let fine = 1.0 - smoothstep(0.001, 0.0025, aa);
      let scuff = gn(vec2f(lp.x * 60.0, lp.y * 60.0)) * (1.0 - smoothstep(-0.08, 0.0, d.y));
      // the vents (HELMET.vents): slots along the crown and two exhausts low at the back, each a black hole in a raised moulded lip
      let V0 = ${v3(HELMET.vents.crown)}; let V1 = ${v3(HELMET.vents.rear)};
      let vCrown = min(rbox(vec2f(abs(d.x) - V0.x, d.z - V0.z), vec2f(${f(HELMET.vents.half[0])}, V0.y), ${f(HELMET.vents.half[0])}),
        rbox(vec2f(abs(d.x) - ${f(HELMET.vents.crown2)}, d.z - V0.z + 0.08), vec2f(${f(HELMET.vents.half[0])}, V0.y * 0.7), ${f(HELMET.vents.half[0])})) + select(1.0, 0.0, d.y > 0.2);
      let vRear = rbox(vec2f(abs(d.x) - V1.x, d.y - V1.y), vec2f(${f(HELMET.vents.half[1])}, V1.z), ${f(HELMET.vents.half[1])}) + select(1.0, 0.0, d.z < -0.5);
      let vd = min(vCrown, vRear);
      let hole = 1.0 - smoothstep(-dw, dw, vd);
      let lip = (1.0 - smoothstep(0.0, ${f(HELMET.vents.lip)}, vd)) * (1.0 - hole);
      n = bumpN(n, v.rp, ${f(HELMET.vents.lipM)} * lip * (1.0 - smoothstep(0.002, 0.008, aa)));
      // the two-tone shell (HELMET.flash): a dark lower panel behind the visor under a line swept from over the visor's top back and
      // down toward the nape, a thin pin line along it (HELMET.pin)
      let FL = d.y - ${f(HELMET.flash.slant)} * d.z;
      let behind = 1.0 - smoothstep(${f(HELMET.flash.x)}, ${f(HELMET.flash.x + 0.1)}, d.z);
      let flash = (1.0 - smoothstep(${f(HELMET.flash.lo)} - dw, ${f(HELMET.flash.lo)} + dw, FL + ${f(HELMET.flash.taper)} * d.z * d.z)) * behind;
      let flashPin = gline(FL + ${f(HELMET.flash.taper)} * d.z * d.z - ${f(HELMET.flash.lo + HELMET.flash.pin)}, 0.007, dw) * behind;
      // the coat's fine scratches (HELMET.scratch): short straight scuffs in two crossing families, in patches, most low and behind, gone at a distance
      let sk = lp * ${f(HELMET.scratch.k)} / ${f(PILOT.helmet.r[1])};
      let sA = fract(dot(sk, vec3f(0.83, 0.31, 0.46)) + 2.0 * gn(vec2f(sk.x, sk.z) * 0.13)); let sB = fract(dot(sk, vec3f(-0.27, 0.62, 0.74)) + 2.0 * gn(vec2f(sk.y, sk.x) * 0.13));
      let sw = max(fwidth(dot(sk, vec3f(0.83, 0.31, 0.46))), 1e-4);
      let patchS = smoothstep(${f(1 - HELMET.scratch.share)}, ${f(1 - HELMET.scratch.share + 0.15)}, gn(vec2f(lp.x + lp.y, lp.z) * 40.0 + vec2f(2.3, 7.1)) * (1.2 - 0.5 * smoothstep(-0.2, 0.6, d.y + max(d.z, 0.0))));
      let scratch = max(gline(sA - 0.5, 0.03, sw), gline(sB - 0.5, 0.03, sw)) * patchS * fine;
      var alb = ${v3(HELMET.shell)} * (1.0 - 0.15 * scuff) * (0.94 + 0.12 * gn(vec2f(lp.x * 9.0, lp.z * 9.0)));
      alb = mix(alb, ${v3(HELMET.flash.colour)}, flash * (1.0 - hole));
      alb = mix(alb, ${v3(HELMET.pin)}, flashPin * 0.8);
      alb *= 1.0 + ${f(HELMET.scratch.lift)} * scratch;
      alb = mix(alb, vec3f(0.006), hole);
      alb = mix(alb, vec3f(0.022, 0.023, 0.026) * (1.0 + 0.25 * (weave - 0.5) * fine), carbon);
      alb = mix(alb, ${v3(HELMET.pin)}, pin * 0.9);
      // the coat's sheen by height (HELMET.gloss): polished over the crown, dull and scuffed low on the sides
      let gy = smoothstep(${f(HELMET.gloss.y[0])}, ${f(HELMET.gloss.y[1])}, d.y);
      let gRough = mix(${f(HELMET.gloss.rough[0])}, ${f(HELMET.gloss.rough[1])}, gy) + 0.2 * scratch;
      let gCoat = mix(${f(HELMET.gloss.coat[0])}, ${f(HELMET.gloss.coat[1])}, gy) * (1.0 - 0.6 * scratch);
      let shell = paint(v.world, n, alb, mix(gRough, 0.22, carbon), mix(gCoat, 1.0, carbon) * (1.0 - hole), 1.0 - 0.8 * hole, 1.0);
      let rubber = shadeM(v.world, n, vec3f(0.02), 0.7, 0.0, 0.2, 0.3, 0.0);
      col = mix(shell, rubber, max(max(seal, trim), pivot * (1.0 - seal)));
      col = mix(col, metalShade(v.world, n, vec3f(0.05, 0.05, 0.055), 0.45, 1.0, 1.0), screw * (1.0 - seal));   // the screw: black oxide steel
    }
    case ${SLOT.visor}u: {   // the wide smoked visor: dark polycarbonate with a light bronze mirror, a shade deeper at its top, the sky and the sun in it; its edge in the seal's black
      let d = helmetDir(lp);
      let port = helmetPort(d);
      let V = normalize(F.cam.xyz - v.world); let R = reflect(-V, n);
      let tint = mix(0.6, 1.0, 1.0 - smoothstep(-0.1, 0.35, (d.y - ${f(PILOT.helmet.port.at)}) / ${f(PILOT.helmet.port.y)}));
      let lens = paint(v.world, n, vec3f(0.010, 0.011, 0.016) * tint, 0.05, 1.0, 1.0, 1.0) + envAt(R) * ${v3(HELMET.mirror)} * tint;
      col = mix(lens, shadeM(v.world, n, vec3f(0.02), 0.7, 0.0, 0.2, 0.3, 0.0), smoothstep(0.96, 1.0, port));
    }
    case ${SLOT.cell}u, ${SLOT.cellUnder}u: {
      // ripstop nylon: the colour by span (CANOPY: the centre panel, the main cloth, the tips), the
      // seams along each rib and where the colours meet, the ripstop grid up close; the cell's top skin bulges between its ribs (the
      // mesh), so its sheen rolls across each cell. The lower skin a shade deeper; at its nose each cell's mouth is open and dark inside
      let s = v.uc.x; let au = abs(s); let c = v.uc.y; let top = v.slot == ${SLOT.cell}u;
      let ch = ${f(paraChord(0))} * sqrt(max(1.0 - ${f(PARA.ellK * PARA.ellK)} * s * s, 0.05));
      let fc = fract((s + 1.0) * ${f(PARA.cells / 2)});   // the place across the cell (0 and 1 its ribs)
      let cw = ${f(2 * PARA.flatSpanM / 2 / PARA.cells)};   // a cell's width (m)
      let rib = gline((min(fc, 1.0 - fc)) * cw, 0.006, aa);
      let cell = floor((s + 1.0) * ${f(PARA.cells / 2)}); let ch1 = gh(vec2f(cell, 4.7)); let ch2 = gh(vec2f(cell, 9.1));   // each cell its own
      var alb = select(select(${v3(CANOPY.main)}, ${v3(CANOPY.centre)}, au < ${f(CANOPY.centreS)}), ${v3(CANOPY.tip)}, au > ${f(CANOPY.tipS)});
      let seam = max(gline((au - ${f(CANOPY.centreS)}) * ${f(PARA.flatSpanM / 2)}, 0.005, aa), gline((au - ${f(CANOPY.tipS)}) * ${f(PARA.flatSpanM / 2)}, 0.005, aa));
      let rs = (gline(fract(lp.x * 40.0) - 0.5, 0.03, aa * 40.0) + gline(fract(lp.z * 40.0) - 0.5, 0.03, aa * 40.0)) * (1.0 - smoothstep(3.0, 10.0, length(F.cam.xyz - v.world)));
      let crinkle = 0.04 * (gn(vec2f(lp.x * 4.0, lp.z * 9.0)) - 0.5);
      // each cell's panel a dye lot apart (the cloth cut from different rolls) and its tension across the cell shading it unevenly
      alb *= (1.0 + crinkle) * (1.0 + ${f(CANOPY.lot)} * (ch1 - 0.5)) * (1.0 - 0.06 * rs) * (1.0 - 0.12 * rib) * (1.0 - 0.18 * seam);
      if (!top) { alb *= ${f(CANOPY.under)}; }
      // A swept inset pieced one cell at a time. Keep the seam continuous
      // across ribs, with a little scallop where the pressurised skin swells.
      let arc = (c - 0.11 - 0.52 * au * au) * ch - 0.016 * sin(3.14159 * fc);
      let arcPx = max(fwidth(arc), 0.0001);
      let widthM = 0.035 + 0.15 * au;
      let inset = gband(arc, widthM, arcPx) * smoothstep(0.06, 0.25, au);
      let piping = gline(arc - widthM - 0.048, 0.017, arcPx);
      let tint = select(${v3(DYE.navy)}, ${v3(DYE.cream)}, au > ${f(CANOPY.tipS)});
      alb = mix(alb, ${v3(DYE.chart)} * (0.9 + 0.16 * ch1), inset);
      alb = mix(alb, tint, piping) * (1.0 - 0.14 * rib);
      // Short internal ribs hold the trailing seam between suspension ribs.
      let mini = smoothstep(0.72, 0.94, c) * gline((fc - 0.5) * cw, 0.012, aa);
      alb *= 1.0 - 0.22 * mini;
      // the lower skin sags up into each cell between its ribs (CANOPY.sagM), so from under the wing each cell catches the light on one
      // side and falls off on the other, never one flat sheet
      // the line tabs (CANOPY.tabC): a doubled patch over each load-bearing rib on each row, the cloth gathered toward it in a few short creases
      // every second rib carries lines: the nearest rib's index (round of the cells' count across) even
      let tx = select(9.0, min(fc, 1.0 - fc) * cw, (u32(round((s + 1.0) * ${f(PARA.cells / 2)})) & 1u) == 0u);
      let ty = min(min(abs(c - ${f(CANOPY.tabC[0])}), abs(c - ${f(CANOPY.tabC[1])})), min(abs(c - ${f(CANOPY.tabC[2])}), abs(c - ${f(CANOPY.tabC[3])}))) * ch;
      let tab = select(0.0, 1.0 - smoothstep(${f(CANOPY.tabM)} - aa, ${f(CANOPY.tabM)} + aa, max(tx, ty)), !top);
      let gather = select(0.0, exp(-length(vec2f(tx, ty)) / 0.08) * sin(atan2(ty, tx) * 6.0), !top) * (1.0 - smoothstep(0.004, 0.02, aa));
      alb *= 1.0 - ${f(CANOPY.tabDark)} * tab;
      let sagH = select(0.0, -${f(CANOPY.sagM)} * sin(3.14159 * fc), !top) + ${f(CANOPY.tabPull)} * gather;
      n = bumpN(n, v.rp, sagH);
      // the cell's mouth (CANOPY.mouth): a rounded opening between its ribs behind the nose, its lip a reinforced band a shade paler,
      // inside the cell's own cloth lit through it, deeper toward the middle
      // each mouth its own: its size and its place a little apart cell by cell (CANOPY.mouth.vary), the shark nose's lower lip pulled
      // wider than its upper (the rods hold it open)
      let mk = 1.0 + ${f(CANOPY.mouth.vary)} * (ch2 - 0.5) * 2.0;
      let mc = c - ${f(CANOPY.mouth.c)} - ${f(CANOPY.mouth.vary * CANOPY.mouth.hc)} * (ch1 - 0.5);
      let mq = vec2f((fc - 0.5) / (${f(CANOPY.mouth.hw)} * mk * (1.0 + ${f(CANOPY.mouth.shark)} * smoothstep(-1.0, 1.0, mc / ${f(CANOPY.mouth.hc)}))), mc / (${f(CANOPY.mouth.hc)} * mk * (1.0 + ${f(CANOPY.mouth.squash)} * (ch1 - 0.5) * 2.0))); let md = length(mq);
      let me = clamp(fwidth(md), 0.02, 0.5);
      let inMouth = select(0.0, 1.0 - smoothstep(1.0 - me, 1.0 + me, md), !top);
      let lip = select(0.0, smoothstep(1.0 - me, 1.0 + me, md) * (1.0 - smoothstep(${f(1 + CANOPY.mouth.lip)} - me, ${f(1 + CANOPY.mouth.lip)} + me, md)), !top);
      alb *= 1.0 + 0.18 * lip;
      // the sun through the cloth: filtered by both skins' dye, so it glows deeper than the cloth's own colour
      let back = mix(alb, alb * alb * 2.5, 0.5) * (1.0 - 0.8 * rib) * (1.0 - 0.5 * seam);
      col = cloth(v.world, n, alb, select(${f(CANOPY.rough[1])}, ${f(CANOPY.rough[0])}, top), select(${f(CANOPY.fabric[1])}, ${f(CANOPY.fabric[0])}, top), ${f(CANOPY.transmit)}, back, 0.0);
      col = mix(col, col * mix(${f(CANOPY.mouth.deep[0])}, ${f(CANOPY.mouth.deep[1])}, clamp(1.0 - md, 0.0, 1.0)), inMouth);
    }
    case ${SLOT.riser}u: {
      // the risers' webbing: dark nylon with its weave along it, a few narrow bar-tacks a shade over it where its loops are sewn
      // (RISER_LOOK: in from each end, soft, short of its edges), the front (A) riser's red tab near its top (the line code's colour);
      // the maillons at their tops steel
      if (v.uc.x > ${(RISER_MAILLON - 0.5).toFixed(1)}) { col = metalShade(v.world, n, ${v3(LOOK.steel)}, 0.3, 1.0, 1.0); }
      else {
        let inM = min(lp.y - ${f(PARA.pivot[1] + RISER_LOOK.foot)}, ${f(PARA.riserTop[1])} - lp.y);
        let tack = max(gline(inM - ${f(RISER_LOOK.tackIn[0])}, ${f(RISER_LOOK.tackW)}, aa), gline(inM - ${f(RISER_LOOK.tackIn[1])}, ${f(RISER_LOOK.tackW)}, aa))
          * (1.0 - smoothstep(${f(RISER_LOOK.tackSpan - 0.15)}, ${f(RISER_LOOK.tackSpan)}, abs(v.uc.y)));
        let tab = select(0.0, 1.0, lp.z < ${f(PARA.riserTop[2] - 0.01)} && lp.y > ${f(PARA.riserTop[1] - RISER_LOOK.tabM)});
        var alb = ${v3(RISER_LOOK.web)} * (0.9 + 0.2 * gn(vec2f(lp.y * 300.0, lp.x * 40.0)));
        alb = mix(alb, ${v3(RISER_LOOK.tack)}, tack); alb = mix(alb, ${v3(LINE_LOOK.colour[LINE_ROW.a])}, tab);
        col = shadeM(v.world, n, alb, 0.75, 0.0, 0.4, 0.9, 0.0);
      }
    }
    case ${SLOT.sailWing}u, ${SLOT.sailTail}u, ${SLOT.sailBody}u: {
      // white gelcoat polished under a clear coat, as the glass-fibre skin is finished: it mirrors the sky, the horizon's line and
      // the lake or the land under it (envAt); the laminate's long waves and the orange peel break that mirror (faded where a pixel
      // covers the pebble), the spar's line printing through the wing's top. The control surfaces' hinge gaps: a dark slot with its
      // shadow side and the sealing tape's satin band along the top skin; the airbrake's cover; the day's bugs along the leading edges;
      // a little grime on the belly behind the wheel; the contest letters on the fin (sailLetters); the painted marks (sailMarks)
      let wing = v.slot == ${SLOT.sailWing}u; let tail = v.slot == ${SLOT.sailTail}u;
      let top = v.uc.y >= 0.0; let c = abs(v.uc.y); let au = abs(v.uc.x);
      var gap = 0.0; var tape = 0.0; var ch = 1.0;
      if (wing) {
        ch = sailChord(au);
        // the hinge runs the whole trailing edge: the flaps inboard (SAIL_FLAP), the ailerons outboard, a gap between each pair and at
        // their ends
        let hinge = (c - ${f(SAIL_AIL.hinge)}) * ch; let outer = smoothstep(${f(SAIL_FLAP.span[0] - 0.005)}, ${f(SAIL_FLAP.span[0])}, au) * (1.0 - smoothstep(${f(SAIL_AIL.span[1])}, ${f(SAIL_AIL.span[1] + 0.005)}, au));
        gap = gline(hinge, 0.003, aa) * outer + 0.45 * gline(hinge - 0.006, 0.006, aa) * outer;   // the slot, then its shadow aft of it
        gap = max(gap, gline(min(min(abs(au - ${f(SAIL_FLAP.span[0])}), abs(au - ${f(SAIL_AIL.span[0])})), abs(au - ${f(SAIL_AIL.span[1])})) * ${f(SAIL_WING.spanM / 2)}, ${f(SAIL_FLAP.gapM)}, aa) * step(${f(SAIL_AIL.hinge)}, c));
        tape = gband(hinge + 0.03, 0.022, aa) * outer * select(0.0, 1.0, top);
        // the airbrake's cover on the top skin: a box from 30 to 42 % of the half span, 48 to 52 % of the chord, flush: a hairline
        // seam (AIRBRAKE: its width, how dark), faded to its mean where a pixel covers it
        let box = gline(max((abs(au - 0.36) - 0.06) * ${f(SAIL_WING.spanM / 2)}, (abs(c - 0.50) - 0.02) * ch), ${f(AIRBRAKE.seamM)}, aa);
        gap = max(gap, ${f(AIRBRAKE.dark)} * box * select(0.0, 1.0, top));
      }
      // the gear doors' seams on the belly round each wheel's bay (SAIL_GEAR.door), closed over the wheel once it is up
      if (v.slot == ${SLOT.sailBody}u && v.lp.y < -0.2) {
        let dm = rbox(vec2f(v.lp.x, v.lp.z - ${f(WHEELS.main.z)}), ${v2(SAIL_GEAR.door.main)}, 0.03);
        let dn = rbox(vec2f(v.lp.x, v.lp.z - ${f(WHEELS.nose.z)}), ${v2(SAIL_GEAR.door.nose)}, 0.02);
        gap = max(gap, gline(min(abs(dm), abs(dn)), ${f(SAIL_GEAR.seamM)}, aa) + 0.6 * gline(v.lp.x, ${f(SAIL_GEAR.seamM)}, aa) * step(min(dm, dn), 0.0));
      }
      if (tail) { let fin = v.lp.y < ${f(TAIL.finTop.y - 0.01)}; let hz = (c - select(0.68, 0.62, fin)) * select(0.5, 0.7, fin); gap = gline(hz, 0.003, aa) + 0.45 * gline(hz - 0.006, 0.006, aa); }
      // Spot impacts on the leading edge. Map around its curve so one
      // cell never smears into a rectangular stripe down the front.
      let speckUV = vec2f(v.lp.x, v.lp.y) * 80.0;
      let speckRadius = 0.06 + 0.13 * gh(floor(speckUV) + vec2f(3.2, 7.1));
      let footprint = max(0.01, aa * 80.0);
      let spot = (1.0 - smoothstep(speckRadius - footprint, speckRadius + footprint, length(fract(speckUV) - vec2f(0.5)))) * (1.0 - smoothstep(0.12, 0.42, footprint));
      let bugs = select(0.0, spot * step(0.93, gh(floor(speckUV))) * (1.0 - smoothstep(0.004, 0.03, c)) * (1.0 - smoothstep(0.9, 0.95, au)), wing || tail);
      let belly = select(0.0, (1.0 - smoothstep(-0.38, -0.25, v.lp.y)) * smoothstep(0.1, 0.3, v.lp.z) * (1.0 - smoothstep(0.6, 1.6, v.lp.z)), v.slot == ${SLOT.sailBody}u);
      let ink = select(0.0, sailLetters(v.lp, aa), tail);
      let fine = 1.0 - smoothstep(0.004, 0.015, aa);
      let lam = ${f(LOOK.waveM)} * gn(vec2f(v.lp.x * 1.3 + v.lp.y * 0.7, v.lp.z * 2.1)) + select(0.0, 0.0008 * exp(-pow((c - 0.32) * ch / 0.05, 2.0)), wing && top);
      let nm = bumpN(n, v.rp, lam);
      n = bumpN(n, v.rp, lam + ${f(LOOK.peelM)} * gn(vec2f(v.lp.x * 47.0 + v.lp.y * 31.0, v.lp.z * 53.0)) * fine);
      // the sealing tape a cooler white than the gelcoat (a clear film over the hinge, its edge a band a chase camera still sees)
      let paint = mix(${v3(LOOK.gelcoat)}, ${v3(SAIL_MARKS.paint)}, sailMarks(v.lp, wing, tail, au, select(aa, spanPixel, wing)));
      let alb = paint * (1.0 - 0.85 * clamp(gap, 0.0, 1.0)) * (1.0 - 0.5 * bugs) * (1.0 - 0.22 * belly) * (1.0 - 0.93 * ink) * mix(vec3f(1.0), ${v3(SAIL_TAPE)}, tape);
      // the root's mirror: the fuselage and the canopy in the wing's polish (the wing's top inboard), from the airframe's frame
      var near = vec4f(0.0);
      if (wing && top && au < ${f(2 * SAIL_MIRROR.reachM / SAIL_WING.spanM)}) {
        let Rw = reflect(normalize(v.world - F.cam.xyz), nm);
        near = sailFuseMirror(v.lp, vec3f(dot(vec3f(GI[0].x, GI[1].x, GI[2].x), Rw), dot(vec3f(GI[0].y, GI[1].y, GI[2].y), Rw), dot(vec3f(GI[0].z, GI[1].z, GI[2].z), Rw)));
      }
      // Lacquer over the narrow blue trim, split at the wing root.
      // The service hatches and the spoiler lid have their own satin finish.
      var finish = alb;
      var satin = max(tape, ink);
      if (wing) {
        let spanM = au * ${f(SAIL_WING.spanM / 2)};
        let trim = gband(spanM - 6.29, 0.073, spanPixel) + gline(spanM - 6.12, 0.026, spanPixel);
        finish = mix(finish, ${v3(DYE.chart)}, clamp(trim, 0.0, 1.0));
        let chordPx = max(fwidth(c) * ch, 0.0001);
        let hatch = length(vec2f(spanM - 0.74, (c - 0.38) * ch));
        let capEdge = gline(hatch - 0.067, 0.004, aa);
        let lid = gband(spanM - 2.7, 0.45, spanPixel) * gband((c - 0.50) * ch, 0.02 * ch, chordPx);
        // Repeat the fin code on the port wing. Put the baseline ahead of
        // the hinge so the vinyl never crosses a moving control surface.
        if (top && v.lp.x < -3.5 && v.lp.x > -5.2) {
          let scale = 1.38;
          let letter = vec2f((v.lp.x + 4.36) / scale + ${f((SAIL_MARK.pitch + SAIL_MARK.w) / 2)}, (0.68 - c) * ch / scale);
          let mark = contestInk(letter, max(spanPixel, chordPx) / scale) * (1.0 - smoothstep(0.03, 0.09, spanPixel));
          finish = mix(finish, ${v3(DYE.navy)}, mark);
          satin = max(satin, mark);
        }
        // Flush inspection lid with three recessed quarter-turn fittings.
        // Keep the gelcoat continuous elsewhere on this composite wing.
        let join = gline(spanM - 0.42, 0.007, spanPixel);
        let rootSeal = gband(spanM - 0.42, 0.024, spanPixel);
        let breakSeal = gline(spanM - ${f(SAIL_WING.tipFrom * SAIL_WING.spanM / 2)}, 0.004, spanPixel);
        finish *= 1.0 - 0.42 * breakSeal - 0.08 * rootSeal;
        satin = max(satin, rootSeal);
        if (top && hatch < 0.10) {
          let u = vec2f(spanM - 0.74, (c - 0.38) * ch);
          let edgePx = max(spanPixel, chordPx);
          let bolt = min(length(u - vec2f(0.053, 0.0)), length(vec2f(u.x, abs(u.y)) - vec2f(-0.0265, 0.0459)));
          let screw = gband(bolt, 0.004, edgePx) * (1.0 - smoothstep(0.004, 0.016, edgePx));
          let cover = gband(hatch, 0.066, edgePx);
          finish *= 1.0 - 0.06 * cover - 0.69 * screw;
          satin = max(satin, 0.65 * cover);
        }
        // A protective film wraps the leading edge. Its rear edge is a
        // change in specular response, with no painted stripe across it.
        let film = 1.0 - smoothstep(0.085 - chordPx, 0.085 + chordPx, c * ch);
        satin = max(satin, film * 0.46);
        finish *= 1.0 - 0.17 * gline(c * ch - 0.085, 0.002, chordPx);
        finish *= 1.0 - 0.64 * join - select(0.0, 0.22 * lid + 0.55 * capEdge, top);
        // Flexible sealing strip casts a thin shadow on the recessed surface.
        // Use chord coverage for the hinge, even when looking along the wing.
        let slotM = (c - ${f(SAIL_AIL.hinge)}) * ch;
        let working = smoothstep(${f(SAIL_FLAP.span[0] - 0.005)}, ${f(SAIL_FLAP.span[0])}, au) * (1.0 - smoothstep(${f(SAIL_AIL.span[1])}, ${f(SAIL_AIL.span[1] + 0.005)}, au));
        // Radial and chordwise gaps have different projected widths.
        // Keep the break visible along the span at the wingtip camera.
        let split = gline(spanM - ${f(SAIL_AIL.span[0] * SAIL_WING.spanM / 2)}, 0.006, spanPixel);
        let joint = split * smoothstep(-chordPx, chordPx, slotM);
        let slotShade = gline(slotM, 0.009, chordPx) * working;
        let flexSeal = gband(slotM + 0.037, 0.022, chordPx) * working;
        finish *= (1.0 - 0.66 * slotShade) * (1.0 - 0.1 * flexSeal) * (1.0 - 0.72 * joint);
        satin = max(satin, max(slotShade, joint));
        // Separate the moving panels from the spanwise reflection. The
        // coloured tip vinyl and its narrow stripes share the tape finish.
        let moving = smoothstep(-chordPx, chordPx, slotM) * working;
        let vinyl = max(gband(spanM - ${f(SAIL_MARKS.tipM)}, ${f(SAIL_MARKS.halfM)}, spanPixel), clamp(trim, 0.0, 1.0));
        satin = max(satin, max(0.62 * moving, vinyl));
        satin = max(satin, max(flexSeal, select(0.0, lid, top)));
        // The blade vertices encode extension height in place of chord.
        // The white cap closes flush. Only the raised web shows red.
        if (v.uc.y >= ${f(SPOILER.code - 0.5)}) {
          let bladeY = v.uc.y - ${f(SPOILER.code)};
          let travel = clamp(GI[${GR}].y, 0.0, 1.0);
          let exposed = smoothstep(0.004, 0.018, bladeY * travel);
          let cap = smoothstep(${f(SPOILER.h - 0.012)}, ${f(SPOILER.h - 0.005)}, bladeY);
          let enamel = vec3f(0.54, 0.036, 0.018) * mix(0.34, 1.0, exposed);
          finish = mix(enamel, ${v3(LOOK.gelcoat)}, cap);
          satin = 0.96;
        }
      } else if (tail) {
        // A matching cap on the vertical fin below the tailplane.
        let cap = gband(lp.y - 0.735, 0.049, aa) * (1.0 - smoothstep(0.065, 0.1, abs(lp.x)));
        finish = mix(finish, ${v3(DYE.chart)}, cap);
      } else if (!tail) {
        let section = sailSec(lp.z);
        let trim = lp.y - section.x - ${f(SAIL_MARKS.lineAt)} * section.z + 0.049;
        let stripe = gband(trim, 0.012, aa) * smoothstep(-2.48, -1.84, lp.z) * (1.0 - smoothstep(1.85, 3.25, lp.z));
        finish = mix(finish, ${v3(DYE.chart)}, stripe);
        satin = max(satin, max(stripe, sailMarks(v.lp, false, false, au, aa)));
      }
      col = gelcoat(v.world, n, nm, finish, mix(1.0, 0.55, satin), near, select(vec3f(0.0), vec3f(GI[0].x, GI[1].x, GI[2].x), wing), v.ao);
    }
    case ${SLOT.cockpit}u: {
      // the tub: the glass-fibre's own light grey gelcoat (TUB), darker down the walls into the floor (the light it gets from the canopy
      // over it) and into the footwell under the pod; a pocket of black nylon on each wall by the pilot's hips,
      // its elastic hem a paler band; scuffs and dust on the floor where the boots go
      let ac = abs(v.uc.x - 0.5) * 2.0;   // 0 the floor's middle … 1 the sill
      let well = smoothstep(${f(SAIL_CANOPY.panelZ - 0.15)}, ${f(SAIL_CANOPY.panelZ + 0.45)}, v.lp.z);
      let up = smoothstep(${f(TUB.floor)}, 0.95, ac);
      let pk = rbox(vec2f(ac - ${f(TUB.pocket.c[0])}, v.lp.z - ${f(TUB.pocket.c[1])}), ${v2(TUB.pocket.half)}, 0.02);
      let pocket = 1.0 - smoothstep(-0.003, 0.003, pk);
      let hem = gline(v.lp.z - ${f(TUB.pocket.c[1] - TUB.pocket.half[1])}, 0.012, aa) * pocket;
      let scuff = (1.0 - up) * gn(vec2f(v.lp.x * 30.0, v.lp.z * 9.0)) * (1.0 - well * 0.5);
      // the moulding (TUB): the crease's shade where the walls meet the floor and the sills' overhang darkening the walls' top; the
      // bond line a hairline under the sills; the painted grey's speckle up close (gone where a pixel covers a fleck)
      let occ = (1.0 - ${f(TUB.crease[0])} * exp(-pow((ac - ${f(TUB.floor)}) / ${f(TUB.crease[1])}, 2.0))) * (1.0 - ${f(TUB.sill[0])} * smoothstep(${f(TUB.sill[1])}, 1.0, ac));
      let bond = gline((ac - ${f(TUB.bond[0])}) * 0.3, ${f(TUB.bond[1])}, aa);
      let fleck = step(${f(1 - TUB.speckle[0])}, gh(floor(v.lp.xz * 700.0 + v.lp.y * 300.0))) * (1.0 - smoothstep(0.0008, 0.002, aa));
      var alb = ${v3(TUB.gelcoat)} * (1.0 - 0.35 * scuff) * (0.94 + 0.12 * gn(vec2f(v.lp.x * 6.0, v.lp.z * 3.0))) * (1.0 + ${f(TUB.speckle[1])} * (fleck * 2.0 * (gh(floor(v.lp.zx * 700.0)) - 0.5)));
      alb = mix(alb, vec3f(0.022, 0.023, 0.026) * (0.85 + 0.3 * gn(vec2f(v.lp.y * 60.0, v.lp.z * 40.0))), pocket);
      alb = mix(alb, vec3f(0.08, 0.08, 0.085), max(hem, 0.6 * bond * (1.0 - pocket)));
      alb = cockpitLiner(alb, lp, aa);
      col = shadeM(v.world, n, alb, mix(0.7, 0.9, pocket), 0.0, 0.3, mix(0.15, 0.8, pocket), 0.0) * mix(${f(TUB.deep)}, 1.0, well * mix(0.35, 1.0, up))
        * mix(${f(TUB.legs)}, 1.0, smoothstep(0.05, 0.4, ac)) * mix(${f(TUB.low)}, 1.0, up) * occ * ${f(TUB.open)};   // the floor's middle in the legs' shade
    }
    case ${SLOT.panel}u: {
      // the pod's face in its visor's shade (the more the higher under it): matte black wrinkle paint, a club sailplane's few
      // round instruments (render/sailplaneMesh.js PANEL_POD.gauges, their bezels the model's) with black faces, white ticks and needles:
      // the airspeed (0 to 140 kn round 300°, on indicated airspeed), the vario (±5 m/s round ±135° from nine o'clock, total energy)
      // and the altimeter (a turn a 1000 ft, on the height over the lake), each instrument's four screws; the placards (PANEL.placards:
      // the black limits card with its red band, a label under each instrument, a warning card; their lines of print too small to read); the
      // signed climb rate below the altitude counter
      // A thin hand covers a fraction of a pixel. Integrate its width
      // across the pixel instead of attenuating both edges at the centre.
      let pixel = max(0.00001, aa * 0.707107);
      let q = v.lp.xy; var face = 0.0; var ink = 0.0;
      let kn = GI[${GR}].w / 0.514444; let climb = clamp(GI[4].w, -5.0, 5.0); let ft = GI[1].w / 0.3048;
      let ang = array<f32, 3>(radians(-90.0 + 27.0 * climb), radians(-150.0 + 300.0 * clamp(kn / 140.0, 0.0, 1.0)), 6.28318 * fract(ft / 1000.0));
      let ctr = array<vec3f, 3>(${PANEL_POD.gauges.map(v3).join(', ')});
      // Project the sun into the plane of the instruments. The bezel
      // shadows move across the face in a turn and stop at the glass edge.
      let rightAxis = vec3f(GI[0].x, GI[1].x, GI[2].x);
      let upAxis = vec3f(GI[0].y, GI[1].y, GI[2].y);
      let paneSun = vec2f(dot(rightAxis, sun), dot(upAxis, sun));
      let lightDir = paneSun / max(0.32, length(paneSun));
      let bezelOffset = lightDir * ${f(PANEL_POD.bezelM)};
      var watchGlass = 0.0; var recess = 0.0; var occlusion = 0.0;
      let reflected = reflect(normalize(v.world - F.cam.xyz), n);
      let horizon = dot(reflected, vec3f(GI[0].y, GI[1].y, GI[2].y));
      var needle = 0.0; var cap = 0.0; var arcC = vec3f(0.0); var arc = 0.0;
      for (var k = 0; k < 3; k++) {
        let d = q - ctr[k].xy; let l = length(d); let r = ctr[k].z;
        face = max(face, 1.0 - smoothstep(r - 0.002, r, l));
        // Curved cover glass catches a soft band of sky. The bezel casts
        // a crescent across the top of each recessed dial.
        let lensY = d.y / r;
        watchGlass = max(watchGlass, (1.0 - smoothstep(0.82, 0.98, l / r)) *
          smoothstep(0.1, 0.95, lensY + horizon * 0.65 + 0.13 * d.x / r));
        let footprint = r + ${f(2 * PANEL_POD.bezelR)};
        let lip = 1.0 - smoothstep(footprint, footprint + 0.009, length(d + bezelOffset));
        occlusion = max(occlusion, lip * smoothstep(r - pixel, r + pixel, l));
        recess = max(recess, smoothstep(r - 0.007, r + 0.001, length(d + bezelOffset)) * step(l, r));
        // its scale (PANEL.dials): the angle from its first major graduation, wrapped so the first's tick is whole
        let D = array<vec4f, 3>(${PANEL.dials.map((g) => `vec4f(${f(g[0] * DEG)}, ${f(g[1] * DEG)}, ${f(g[2])}, ${f(g[3])})`).join(', ')})[k];
        let rel0 = atan2(d.x, d.y) - D.x + 0.5 * D.y; let rel = rel0 - 6.28318 * floor(rel0 / 6.28318) - 0.5 * D.y;
        let t = rel / D.y; let i = round(t); let on = step(0.0, i) * step(i, D.z - 1.0);
        ink = max(ink, dialStroke(abs(t - i) * D.y * l, 0.0009, pixel) * on * step(0.72 * r, l) * step(l, 0.92 * r));
        let tm = t * D.w; let im = round(tm);
        ink = max(ink, dialStroke(abs(tm - im) * D.y / D.w * l, 0.00045, pixel) * step(0.0, im) * step(im, (D.z - 1.0) * D.w) * step(0.83 * r, l) * step(l, 0.92 * r));
        // the numeral at each major graduation, upright inside it (PANEL.numeral: its place in the radius, a figure's half width and
        // height in it, its stroke, m): the scale's value there in figures, too small to read from the seat
        let val = u32(abs(array<f32, 3>(${PANEL.dials.map((g) => f(g[4])).join(', ')})[k] + i * array<f32, 3>(${PANEL.dials.map((g) => f(g[5])).join(', ')})[k]));
        let nd = select(select(1u, 2u, val >= 10u), 3u, val >= 100u);
        let nc = d - vec2f(sin(D.x + i * D.y), cos(D.x + i * D.y)) * ${f(PANEL.numeral[0])} * r;
        for (var j = 0u; j < nd; j++) {
          let dg = (val / array<u32, 3>(1u, 10u, 100u)[nd - 1u - j]) % 10u;
          let gq = nc - vec2f((f32(j) - 0.5 * f32(nd - 1u)) * ${f(PANEL.numeral[1] * 2.8)} * r, 0.0);
          ink = max(ink, seg7(gq, dg, ${f(PANEL.numeral[1])} * r, ${f(PANEL.numeral[2])} * r, ${f(PANEL.numeral[3])}, pixel) * on * select(1.0, step(0.5, f32(val)), k == 1));
        }
        // the airspeed's coloured arcs just outside its graduations (PANEL.arcs: green, yellow, in its major steps), dull printed inks
        let band = step(0.925 * r, l) * step(l, 0.965 * r) * select(0.0, 1.0, k == 1);
        let green = step(${f(PANEL.arcs[0][0])}, t) * step(t, ${f(PANEL.arcs[0][1])}); let amber = step(${f(PANEL.arcs[1][0])}, t) * step(t, ${f(PANEL.arcs[1][1])});
        arcC = mix(arcC, mix(vec3f(0.05, 0.16, 0.05), vec3f(0.42, 0.30, 0.03), amber), band * max(green, amber)); arc = max(arc, band * max(green, amber));
        // the needle: white, tapering to its tip, a short counterweight behind its black hub cap; the glass's retaining ring at the dial's edge
        let dir = vec2f(sin(ang[k]), cos(ang[k])); let tn = clamp(dot(d, dir), -0.2 * r, 0.85 * r);
        needle = max(needle, dialStroke(length(d - dir * tn), mix(0.00175, 0.00085, clamp(tn / (0.85 * r), 0.0, 1.0)) + 0.0006 * step(tn, 0.0), pixel));
        ink = max(ink, 0.5 * gline(l - r + 0.0008, 0.0004, aa));
        cap = max(cap, 1.0 - smoothstep(0.0032, 0.0038, l));
      }
      // The visor blocks direct sun. The white tub still returns diffuse
      // skylight onto the face, even under a cloud. Keep this local to the pod.
      let shade = mix(0.25, 1.0, 1.0 - smoothstep(-0.12, ${f(PANEL_POD.top)}, q.y));
      let cabinUp = vec3f(GI[0].y, GI[1].y, GI[2].y);
      let windowLight = ambientAt(cabinUp) * ${f(COCKPIT_SUN.glass)};
      skyAdd += ${v3(COCKPIT_BOUNCE.warm)} * (windowLight * 0.42 + sunPerp() * max(0.0, dot(cabinUp, sun)) * ${f(COCKPIT_BOUNCE.k)});
      // each instrument's four screws on its diagonals (PANEL.screw), a dull steel head with its slot
      var screw = 0.0; var slot = 0.0;
      for (var k = 0; k < 3; k++) {
        let r = ctr[k].z; let d = abs(q - ctr[k].xy) - vec2f(${f(PANEL.screw * Math.SQRT1_2)} * r);
        let sd = length(d); screw = max(screw, 1.0 - smoothstep(${f(PANEL.screwR)} - aa, ${f(PANEL.screwR)} + aa, sd));
        slot = max(slot, gline(d.x - d.y, 0.0006, aa) * step(sd, ${f(PANEL.screwR * 0.8)}));
      }
      // the placards (PANEL.placards, by PLACARD kind), their print in lines of words: each row its own length, each word cell inked
      // or a space
      var card = 0.0; var cardAlb = vec3f(0.0);
      for (var k = 0; k < ${PANEL.placards.length}; k++) {
        let P = array<vec4f, ${PANEL.placards.length}>(${PANEL.placards.map((c) => `vec4f(${f(c[0])}, ${f(c[1])}, ${f(c[2])}, ${f(c[3])})`).join(', ')})[k];
        let kind = array<f32, ${PANEL.placards.length}>(${PANEL.placards.map((c) => f(c[4])).join(', ')})[k];
        let d = abs(q - P.xy) - P.zw; let inC = 1.0 - smoothstep(-0.0004, 0.0004, max(d.x, d.y));
        if (inC <= 0.0) { continue; }
        let fromTop = (P.y + P.w - q.y) / (2.0 * P.w); let along = (q.x - P.x + P.z) / (2.0 * P.z);
        let r = floor((P.y + P.w - q.y) / ${f(PANEL.printM)});
        let row = gline(fract((P.y + P.w - q.y) / ${f(PANEL.printM)}) - 0.5, 0.2, aa / ${f(PANEL.printM)}) * step(d.x, -0.003) * step(d.y, -0.002);
        let words = step(0.3, gh(floor(vec2f((q.x - P.x) / ${f(PANEL.wordM)} + r * 0.37, r + f32(k) * 13.0))));
        let print = row * step(along, 0.4 + 0.55 * gh(vec2f(r, f32(k) * 7.0))) * words;
        var base = vec3f(0.62, 0.60, 0.55); var inkC = vec3f(0.05);
        if (kind > ${f(PLACARD.limits + 0.5)}) { base = vec3f(0.50, 0.20, 0.18); inkC = vec3f(0.28, 0.02, 0.02); }
        else if (kind > ${f(PLACARD.label + 0.5)}) {
          // the limits card as the photo's: black, a white keyline round it, a red band under its heading, white print on both
          let band = step(0.17, fromTop) * step(fromTop, 0.36);
          let key = gline(min(-d.x, -d.y) - 0.0012, 0.0004, aa);
          base = mix(mix(vec3f(0.012, 0.012, 0.014), vec3f(0.42, 0.04, 0.035), band), vec3f(0.6, 0.59, 0.56), key);
          inkC = vec3f(0.60, 0.59, 0.56);
        }
        cardAlb = mix(cardAlb, mix(base, inkC, 0.85 * print), inC); card = max(card, inC);
      }
      let crinkle = (gn(q * 2200.0) - 0.5) * (1.0 - smoothstep(0.0002, 0.0006, aa));
      var alb = mix(vec3f(0.014, 0.014, 0.015) * (1.0 + ${f(PANEL.crinkle)} * crinkle), vec3f(0.008), face);
      alb = mix(alb, mix(vec3f(0.30, 0.30, 0.31), vec3f(0.02), slot), screw);
      alb = mix(alb, vec3f(0.80, 0.79, 0.74), ink * face);
      alb = mix(alb, arcC, arc);
      alb = mix(alb, vec3f(0.98, 0.90, 0.70), needle * face);
      alb = mix(alb, vec3f(0.01), cap);
      alb = mix(alb, cardAlb, card);
      // the lower instrument's faceplate round its display (PANEL.plate: a shade off the face's black, its edge a lit line, a screw in each
      // corner)
      let pd = abs(q - ${v2(PANEL.radio.c)}) - ${v2(PANEL.plate)}; let plate = 1.0 - smoothstep(-0.0004, 0.0004, max(pd.x, pd.y));
      alb = mix(alb, vec3f(0.024, 0.024, 0.026), plate);
      alb += vec3f(0.05) * gline(max(pd.x, pd.y), 0.0005, aa);
      let pc = abs(q - ${v2(PANEL.radio.c)}) - (${v2(PANEL.plate)} - vec2f(0.004)); let pscrew = 1.0 - smoothstep(0.0018 - aa, 0.0018 + aa, length(pc));
      // the paint's wear (PANEL.wear): in each worn patch, a few crisp flakes where the black is chipped through to the primer (a
      // noise's peaks, more of them toward the patch's middle) and a few short scratches across it; none elsewhere
      var zone = 0.0;
      for (var k = 0; k < ${PANEL.wear.at.length}; k++) {
        let Z = array<vec4f, ${PANEL.wear.at.length}>(${PANEL.wear.at.map((z) => `vec4f(${z.map(f).join(', ')})`).join(', ')})[k];
        zone = max(zone, 1.0 - smoothstep(0.35, 1.0, length((q - Z.xy) / Z.zw)));
      }
      let wq = q / ${f(PANEL.wear.cellM)};
      let fl = gn(wq) + 0.3 * (gn(wq * 2.7 + vec2f(5.2, 1.3)) - 0.5);
      let cut = mix(1.6, ${f(PANEL.wear.cut)}, zone);
      let sd = dot(q, vec2f(0.86, 0.5)) / 0.0035;
      let scratch = gline(fract(sd) - 0.5, 0.05, aa / 0.0035) * step(0.88, gn(vec2f(floor(sd) * 3.1, dot(q, vec2f(-0.5, 0.86)) * 90.0))) * zone * (1.0 - smoothstep(0.0008, 0.002, aa));
      let worn = max(smoothstep(cut, cut + 0.01, fl), 0.7 * scratch) * (1.0 - face);
      alb = mix(alb, vec3f(0.40, 0.395, 0.375), worn * (1.0 - plate) * (1.0 - card) * (1.0 - screw));
      alb = mix(alb, vec3f(0.28, 0.28, 0.29), pscrew);
      // A signed decimal repeats the total-energy needle (m/s). Use
      // the rounded magnitude for the sign so a near-zero glide reads 0.0.
      let rq = q - ${v2(PANEL.radio.c)};
      let lcd = 1.0 - smoothstep(-pixel, pixel, rbox(rq, ${v2(PANEL.radio.half)}, 0.002));
      var rateInk = 0.0;
      if (lcd > 0.0) {
        let rate10 = u32(round(abs(climb) * 10.0));
        let whole = seg7(rq + vec2f(0.004, 0.0), rate10 / 10u, 0.0051, 0.0086, 0.00145, pixel);
        let tenths = seg7(rq - vec2f(0.018, 0.0), rate10 % 10u, 0.0051, 0.0086, 0.00145, pixel);
        let point = dialStroke(length(rq - vec2f(0.007, -0.008)), 0.0018, pixel);
        let op = rq + vec2f(0.023, 0.0);
        let minus = length(vec2f(max(abs(op.x) - 0.005, 0.0), op.y));
        let plus = length(vec2f(op.x, max(abs(op.y) - 0.005, 0.0)));
        let symbol = select(0.0, dialStroke(select(minus, min(minus, plus), climb > 0.0), 0.0013, pixel), rate10 > 0u);
        rateInk = max(max(whole, tenths), max(symbol, point));
      }
      alb = mix(alb, vec3f(0.008, 0.014, 0.015), lcd);
      // The hand repeats every thousand feet. A recessed counter above
      // the rate display reads the full height above the lake to the nearest ten.
      let hq = q - ${v2(PANEL.height.c)};
      let hb = rbox(hq, ${v2(PANEL.height.half)}, 0.005);
      let rimH = 1.0 - smoothstep(-pixel, pixel, hb);
      let glassH = 1.0 - smoothstep(-pixel, pixel, hb + 0.004);
      alb = mix(alb, vec3f(0.07, 0.073, 0.078) * (1.0 - 0.6 * step(0.0, hq.y)), rimH);
      alb = mix(alb, vec3f(0.009, 0.015, 0.016), glassH);
      var digits = 0.0;
      if (glassH > 0.0) {
        let feet = u32(clamp(round(ft * 0.1), 0.0, 9999.0)) * 10u;
        let cell = u32(clamp(floor((hq.x + 0.0475) / 0.015), 0.0, 4.0));
        let unit = array<u32, 5>(10000u, 1000u, 100u, 10u, 1u)[cell];
        let digit = (feet / unit) % 10u;
        let xy = hq - vec2f(-0.04 + 0.015 * f32(cell), 0.0);
        if (feet >= unit || cell == 4u) { digits = seg7(xy, digit, 0.0047, 0.0095, 0.00145, pixel); }
        // ft, in smaller capitals at the right of the register.
        let label = hq - vec2f(0.037, -0.003);
        let stem = length(vec2f(min(abs(label.x + 0.005), abs(label.x - 0.005)), max(abs(label.y) - 0.005, 0.0)));
        let bar = length(vec2f(max(abs(label.x + 0.0025) - 0.0025, 0.0), label.y));
        let top = length(vec2f(max(abs(label.x - 0.0015) - 0.0065, 0.0), label.y - 0.005));
        digits = max(digits, dialStroke(min(stem, min(bar, top)), 0.00085, pixel));
      }
      col = paint(v.world, n, alb, mix(mix(mix(mix(0.8, 0.15, face), 0.1, lcd), 0.35, screw), 0.7, card), max(0.6 * face, 0.8 * lcd), mix(0.64, 1.0, shade), shade);
      // Dimmable dial illumination. Preserve the face's paint and the
      // glass reflections while keeping the markings legible in a squall.
      let fill = dot(windowLight + skyAdd, vec3f(0.2126, 0.7152, 0.0722)) * F.params.x / PI;
      let lamp = mix(3.2, 1.0, smoothstep(0.02, 0.24, fill));
      let panelLight = vec3f(1.0, 0.82, 0.56) * lamp / max(F.params.x, 0.0001);
      // The moulded brow and instrument rims occlude the diffuse sky.
      // Apply this before the lamp and LCD so numerals remain legible.
      let edge = length(vec2f(q.x / ${f(PANEL_POD.half)}, max(0.0, (q.y - ${f(PANEL_POD.y0)}) / ${f(PANEL_POD.top - PANEL_POD.y0)})));
      let hood = smoothstep(0.83, 1.08, edge);
      let housing = rbox(q - vec2f(${f(PANEL_POD.chart.x)}, ${f(PANEL_POD.chart.y)}) + lightDir * 0.007,
                          vec2f(${f(PANEL_POD.chart.halfW + 0.007)}, ${f(PANEL_POD.chart.halfH + 0.007)}), 0.004);
      let lipShadow = max(occlusion, 1.0 - smoothstep(0.0, 0.008, housing));
      col *= (1.0 - 0.46 * lipShadow) * (1.0 - 0.43 * hood);
      let clearInk = 1.0 - max(needle, ink);
      col *= 1.0 - recess * 0.38 * clearInk;
      col += watchGlass * clearInk * (windowLight + skyAdd) * vec3f(0.053, 0.073, 0.092) / PI;
      // A small porcelain highlight on the polished metal hub.
      col += cap * watchGlass * windowLight * 0.08 / PI;
      // A shielded lamp grazes the face, with cool light on the rate strip.
      col += panelLight * (alb * 0.055 + vec3f(0.0015)) * (1.0 - glassH);
      // Rain and the storm grade reduce the contrast of small strokes.
      // Compensate at the digits without raising the black level.
      let wetBoost = smoothstep(0.0, 0.85, F.rain.x);
      let rateLight = vec3f(0.60, 1.12, 1.38) * (0.36 + 0.29 * wetBoost);
      col += panelLight * rateLight * rateInk * lcd;
      col += panelLight * face * max(ink * 0.135, needle * 0.29) * (1.0 - cap);
      let screen = (q - vec2f(${f(PANEL_POD.chart.x)}, ${f(PANEL_POD.chart.y)})) / vec2f(${f(PANEL_POD.chart.halfW)}, ${f(PANEL_POD.chart.halfH)});
      if (max(abs(screen.x), abs(screen.y)) < 1.0 && GI[${CHART_ROW}].z > 0.5) {
        let heading = GI[${CHART_ROW}].w;
        let color = insetColor(screen, vec2f(sin(heading), cos(heading)));
        col = color * (0.56 + 0.25 * smoothstep(-0.8, 0.9, screen.y)) / max(F.params.x, 0.0001);
      }
      col += digits * glassH * (vec3f(1.0, 0.67, 0.31) * (windowLight + skyAdd) / PI + panelLight * (0.24 + 0.11 * wetBoost));
    }
    case ${SLOT.hood}u: {
      // the pod's shroud: black flock (it kills the panel's reflection in the glass: no gloss) laid in sheets, its nap catching the
      // light in soft patches a few centimetres across and a velvet sheen toward grazing; the day's dust settled thicker toward the
      // windscreen where the sun bakes it; its visor's lip facing the pilot the panel's own black moulding, satin
      let rim = select(0.0, 1.0, v.uc.y < -0.5);
      let nap = gn(v.lp.xz * 28.0) * 0.6 + gn(v.lp.xz * 90.0) * 0.4;
      let fine = 1.0 - smoothstep(0.0008, 0.002, aa);
      let dust = (step(0.985, gh(floor(v.lp.xz * 900.0))) * fine + 0.35 * smoothstep(0.3, 1.0, v.uc.y) * gn(v.lp.xz * 12.0)) * (1.0 - rim);   // on its top, never streaked down the rim
      let alb = vec3f(0.018, 0.018, 0.019) * (0.75 + 0.6 * nap) + vec3f(0.035, 0.032, 0.028) * dust;
      col = shadeM(v.world, n, alb, mix(1.0, 0.6, rim), 0.0, 0.0, 1.0 - 0.6 * rim, 0.0) * mix(0.75, 0.85, rim);
    }
    case ${SLOT.compass}u: {
      // the compass (render/sailplaneMesh.js COMPASS): a dark sphere in its liquid behind a domed glass; round its middle the card's
      // band, its ticks every 5° (longer every 10°, tall every 30°) scrolling past the lubber's cross with the heading
      if (v.uc.x > 1.5) { col = paint(v.world, n, vec3f(0.03, 0.03, 0.032), 0.7, 0.0, 0.6, 1.0); }   // its housing, hood and post: a black moulding gone grey, matte
      else {
        let fw = -normalize(vec2f(GI[0].z, GI[2].z)); let hd = degrees(atan2(fw.x, -fw.y));
        let q = v.uc; let r = length(q); let px = max(fwidth(q.x), 1e-3);
        let deg = hd + q.x * 40.0;   // the card's arc across the face: ±40° of heading
        let tk = abs(fract(deg / 5.0 + 0.5) - 0.5) * 5.0 / 40.0;   // the distance to the nearest 5° tick, in the face's units
        let ten = step(abs(fract(deg / 10.0 + 0.5) - 0.5), 0.26); let thirty = step(abs(fract(deg / 30.0 + 0.5) - 0.5), 0.09);
        let band = step(abs(q.y + ${f(COMPASS_CARD.bandY)}), ${f(COMPASS_CARD.bandH)});
        let tall = mix(mix(0.35, 0.6, ten), 1.0, thirty);
        let ink = gline(tk, 0.012, px) * step(q.y + ${f(COMPASS_CARD.bandY)}, ${f(COMPASS_CARD.bandH)} * (2.0 * tall - 1.0)) * band;
        // Every third long tick carries tens of degrees. Wrap 360 to
        // 36 at north, including bearings just west of zero.
        let major = round(deg / 30.0);
        let value = 3u * (1u + u32(major + 11.0) % 12u);
        let at = vec2f((deg - major * 30.0) / 40.0, q.y - 0.34);
        // Fade a whole pair at the rim. A partial 21 could read as 1.
        let center = abs(q.x - at.x);
        let figures = max(seg7(at + vec2f(0.101, 0.0), value / 10u, 0.062, 0.128, 0.021, px),
                          seg7(at - vec2f(0.101, 0.0), value % 10u, 0.062, 0.128, 0.021, px))
                    * (1.0 - smoothstep(0.44, 0.64, center));
        let lubber = max(gline(q.x, 0.012, px) * (1.0 - smoothstep(0.12, 0.18, q.y)), gline(q.y + ${f(COMPASS_CARD.crossY)}, 0.012, px) * step(abs(q.x), 0.8)) * step(r, 0.85);
        var alb = mix(vec3f(0.010, 0.010, 0.012), vec3f(0.035, 0.034, 0.032), band);
        alb = mix(alb, vec3f(0.62, 0.60, 0.55), ink * step(r, 0.9));
        alb = mix(alb, vec3f(0.84, 0.80, 0.68), figures);
        alb = mix(alb, vec3f(0.79, 0.45, 0.17), lubber);
        // a matte card under its domed glass: the glass's Fresnel mirror (COMPASS_GLASS of a clear coat's, the bright sky round the sun
        // held under a white card's light, so the dome never fills with it) and the sun's tight glint, one small spot on the dome
        let V = normalize(F.cam.xyz - v.world); let R = reflect(-V, n);
        let face = shadeM(v.world, n, alb, 0.75, 0.0, 0.2, 0.3, 0.0);
        let cardLit = dot(ambientAt(vec3f(0.0, 1.0, 0.0)) + sunPerp(), vec3f(0.2126, 0.7152, 0.0722)) / PI;
        let env = envAt(R); let envL = min(dot(env, vec3f(0.2126, 0.7152, 0.0722)), cardLit * ${f(COMPASS_GLASS.envMax)});
        let fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        col = face + env * (envL / max(dot(env, vec3f(0.2126, 0.7152, 0.0722)), 1e-5)) * fr * ${f(COMPASS_GLASS.share)} + ggxSpec(n, V, normalize(F.sun.xyz), ${f(COMPASS_GLASS.rough)}, vec3f(0.04)) * sunPerp() * ${f(COMPASS_GLASS.share)};
      }
    }
    case ${SLOT.knob}u: {   // the handles' moulded knobs in their colour code (KNOB_COLOUR by KNOB_CODE: render/sailplaneMesh.js), satin, a little worn
      let k = u32(clamp(round(v.uc.x), 0.0, 3.0));
      // the moulded grip's rings along the knob (its length v.uc.y, 0 at the lever), grime in their valleys, the end rubbed by the thumb
      let ring = sin(v.uc.y * ${f(2 * Math.PI * 0.04 / KNOB_GRIP.pitch)}); let rk = 1.0 - smoothstep(0.0005, 0.002, aa);
      n = bumpN(n, v.rp, ${f(KNOB_GRIP.m)} * ring * rk * smoothstep(0.1, 0.25, v.uc.y) * (1.0 - smoothstep(0.75, 0.9, v.uc.y)));
      var alb = array<vec3f, 4>(${KNOB_COLOUR.map(v3).join(', ')})[k] * (0.9 + 0.2 * gn(vec2f(v.lp.y * 300.0, v.lp.z * 300.0)));
      alb *= 1.0 - ${f(KNOB_GRIP.grime)} * max(-ring, 0.0) * rk;
      alb = mix(alb, vec3f(dot(alb, vec3f(0.2126, 0.7152, 0.0722)) * 1.4 + 0.01), ${f(KNOB_GRIP.rub)} * smoothstep(0.8, 1.0, v.uc.y));
      col = paint(v.world, n, alb, 0.6, 0.1, 0.7, 1.0);
    }
    case ${SLOT.wool}u: {
      // the yaw string: a strand of red wool on the pane, lit from the sky over it whichever face the eye sees (a round strand, never
      // its shaded underside), the light through its fibres from behind. Its yarn (WOOL): two plies twisted (a valley between them
      // every pitch, gone once a pixel spans it), its fibres' mottle, its round flanks darker than its crown (wc: its share across)
      let up = select(n, -n, dot(n, normalize(F.cam.xyz - v.world)) > 0.0);
      let wc = v.uc.y; let wu = v.uc.x * ${f(YAW_STRING.len / WOOL.ply.pitchM)};
      let plyOn = 1.0 - smoothstep(0.25, 0.6, fwidth(wu));
      let ply = 0.5 + 0.5 * sin(6.2831853 * (wu + 0.35 * wc));
      let fibre = gn(vec2f(v.uc.x * 150.0, wc * 2.0 + 7.0));
      let dye = ${v3(WOOL.dye)} * (1.0 - ${f(WOOL.ply.dark)} * (1.0 - ply) * plyOn) * (${f(1 - WOOL.fibre / 2)} + ${f(WOOL.fibre)} * fibre) * (${f(1 - WOOL.round)} + ${f(WOOL.round)} * sqrt(max(1.0 - wc * wc, 0.0)));
      col = shadeM(v.world, up, dye, 0.9, 0.0, 0.8, 1.0, 0.0) + dye * ${f(WOOL.through)} * (ambientAt(up) + sunPerp() * max(dot(up, normalize(F.sun.xyz)), 0.0)) / PI * skyMul;
    }
    case ${SLOT.tyre}u: { col = shadeM(v.world, n, vec3f(0.018, 0.018, 0.019), 0.85, 0.0, 0.3, 0.6, 0.0); }
    case ${SLOT.frame}u: {
      // by its part (render/sailplaneMesh.js FRAME_CODE); black satin: the stick, the levers, the bezels
      let fk = u32(round(v.uc.x));
      if (fk == ${FRAME_CODE.gelcoat}u) {
        // the shell's moulded edge round the opening, under the canopy's smoked acrylic (FRAME_LOOK; c its depth from the opening's
        // edge): an aged off-white gelcoat on the rounded lip, matte with a weak sheen on its bevel; a dark grime line along the seal,
        // grime streaks and thin scuffs along the lip; the wall under it the cockpit's grey, in its shade the deeper it runs
        let dep = v.uc.y;
        let onLip = 1.0 - smoothstep(${f(FRAME_LOOK.lipM)}, ${f(FRAME_LOOK.faceM)}, dep);
        let occ = mix(mix(${f(FRAME_LOOK.occ[0])}, ${f(FRAME_LOOK.occ[1])}, 1.0 - onLip), ${f(FRAME_LOOK.occ[2])},
          smoothstep(${f(FRAME_LOOK.faceM)}, ${f(FRAME_LOOK.wallM)}, dep));
        let along = v.lp.z + abs(v.lp.x) + v.lp.y;
        let streak = smoothstep(0.4, 0.75, gn(vec2f(along / ${f(FRAME_LOOK.streakM[0])}, dep / ${f(FRAME_LOOK.streakM[1])} + 7.0 * gn(vec2f(along * 3.0, 1.7)))))
          * smoothstep(0.15, 0.45, gn(vec2f(along * 2.5, 4.1)));
        let grime = max(0.85 * (1.0 - smoothstep(${f(FRAME_LOOK.edgeM[0])}, ${f(FRAME_LOOK.edgeM[1])}, dep)), streak * ${f(FRAME_LOOK.streak)} * onLip);
        let sc = smoothstep(${f(FRAME_LOOK.scuff.cut)}, ${f(FRAME_LOOK.scuff.cut + 0.08)},
          gn(vec2f(along / ${f(FRAME_LOOK.scuff.cellM[0])} + 3.7, (dep + ${f(FRAME_LOOK.scuff.slant)} * along) / ${f(FRAME_LOOK.scuff.cellM[1])} + 3.7)));
        let chip = sc * onLip * (1.0 - smoothstep(0.0005, 0.0015, aa));
        var alb = ${v3(FRAME_LOOK.gelcoat)} * mix(${f(FRAME_LOOK.wall)}, 1.0, onLip) * (0.94 + 0.08 * gn(vec2f(along * 30.0, dep * 200.0))) * (1.0 - ${f(FRAME_LOOK.scuff.dark)} * chip);
        alb = mix(alb, ${v3(FRAME_LOOK.grime)}, grime);
        alb = cockpitLiner(alb, lp, aa);
        let lit = occ * ${f(COCKPIT_SUN.glass)};
        let cc = mix(${f(FRAME_LOOK.coat)}, ${f(FRAME_LOOK.wallCoat)}, smoothstep(${f(FRAME_LOOK.edgeM[1])}, ${f(FRAME_LOOK.lipM)}, dep)) * (1.0 - grime) * (1.0 - chip);
        col = paint(v.world, n, alb, ${f(FRAME_LOOK.rough)}, cc, lit, lit);
      } else if (fk == ${FRAME_CODE.sill}u) {
        // Anodised return, rubber channel and three countersunk fasteners.
        let railPx = max(fwidth(lp.z), 0.0001);
        let station = (fract((lp.z + 1.415) / 0.262 + 0.5) - 0.5) * 0.262;
        let q = vec2f(station, lp.y + 0.126);
        let radius = length(q);
        let metal = 1.0 - smoothstep(0.004 - aa, 0.004 + aa, radius);
        let drive = gline(q.x + 0.55 * q.y, 0.00075, railPx);
        let channel = gband(lp.y + 0.116, 0.0016, aa);
        let rail = vec3f(0.068, 0.083, 0.096) * (1.0 - 0.76 * channel);
        let steel = vec3f(0.38, 0.39, 0.38) * (1.0 - 0.88 * drive);
        col = paint(v.world, n, mix(rail, steel, metal), 0.44, 0.24, 0.9, 1.0);
      } else if (fk == ${FRAME_CODE.seal}u) { col = paint(v.world, n, ${v3(FRAME_LOOK.seal)}, 0.8, 0.05, 1.0, 1.0); }   // the canopy's rubber seal
      else if (fk == ${FRAME_CODE.tape}u) {
        // the yaw string's clear tape on the pane, seen from the seat against the sky (c its share across, u past its code its share
        // along: render/sailplaneMesh.js YAW_STRING): the sky through the thin film (FRAME_LOOK.through, frost) with the sky's sheen on
        // it (gloss), a translucent strip; its cut edges a faint line; the wool's taped end under it, from the wool's start aft (its share
        // of the tape's width)
        let ta = (v.uc.x - ${f(FRAME_CODE.tape)}) / ${f(YAW_STRING.tapeU)}; let px = max(fwidth(v.uc.y), 1e-4);
        let edge = gline(min(min(v.uc.y, 1.0 - v.uc.y), min(ta, 1.0 - ta)), 0.06, px);
        let under = gband(v.uc.y - 0.5, ${f(YAW_STRING.w / (4 * YAW_STRING.tape[0]))}, px) * step(${f(YAW_STRING.ahead)}, ta);
        let V = normalize(F.cam.xyz - v.world); let sky = skyMirror(normalize(vec3f(-V.x, max(-V.y, 0.02), -V.z))) * ${f(FRAME_LOOK.through)};
        let film = mix(sky, vec3f(dot(sky, vec3f(0.2126, 0.7152, 0.0722))), ${f(FRAME_LOOK.frost)});
        col = mix(film * (1.0 - 0.15 * edge) + vec3f(${f(FRAME_LOOK.gloss)} * dot(sky, vec3f(0.2126, 0.7152, 0.0722))), ${v3(WOOL.dye)} * dot(sky, vec3f(0.2126, 0.7152, 0.0722)) * 2.0, under * 0.8) + ggxSpec(n, V, normalize(F.sun.xyz), 0.1, vec3f(0.04)) * sunPerp();
      } else if (fk == ${FRAME_CODE.tube}u) {
        // the cross tube: grey painted steel, worn to a lighter grey where hands and boots rub it
        let rub = smoothstep(0.55, 0.9, gn(vec2f(v.lp.x * 30.0, v.lp.y * 200.0)));
        col = paint(v.world, n, mix(${v3(FRAME_LOOK.tube)}, ${v3(FRAME_LOOK.tube)} * 1.6, rub), 0.45, 0.15, 1.0, 1.0);
      } else if (fk == ${FRAME_CODE.screw}u) { col = metalShade(v.world, n, ${v3(LOOK.anodised)} * 0.8, 0.5, 1.0, 1.0); }   // a steel screw head
      else { col = paint(v.world, n, vec3f(0.012, 0.012, 0.013), 0.6, 0.12, 1.0, 1.0); }
    }
    case ${SLOT.seat}u: {
      // the seat (render/sailplaneMesh.js SEAT_BACK), by its part (u): in the chest's frame (along up the back, behind aft of it)
      let dh = v.lp - vec3f(0.0, ${f(SEAT.hip[1])}, ${f(SEAT.hip[2])});
      let along = dot(dh, vec3f(0.0, ${f(Math.cos(SEAT.leanDeg * Math.PI / 180))}, ${f(Math.sin(SEAT.leanDeg * Math.PI / 180))}));
      let ax = abs(v.lp.x); let part = u32(v.uc.x + 0.5);
      if (part == ${SEAT_PART.chute}u) {
        // the parachute's container: sun-faded grey Cordura (a shade apart from the jacket's blue and the headrest's black, so it reads
        // behind the shoulders), a piped seam round its edge, the closing flap's seam up its middle and the harness's main webs down its
        // sides (SEAT_HARNESS's straps' line) in black, their stitched boxes where they meet the pack's top
        let edge = min(${f(SEAT_BACK.chute.half)} - ax, min(along - ${f(SEAT_BACK.chute.along[0])}, ${f(SEAT_BACK.chute.along[1])} - along));
        let pipe = gline(edge - 0.018, 0.004, aa); let flap = gline(v.lp.x, 0.0025, aa) * step(0.03, edge);
        let web = gband(ax - ${f(SEAT_HARNESS.strapX)}, ${f(SEAT_HARNESS.webM / 2)}, aa);
        let box = web * gline(along - ${f(SEAT_BACK.chute.along[1] - 0.06)}, 0.003, aa);
        var alb = ${v3(SEAT_CHUTE.cloth)} * (0.9 + 0.2 * gn(vec2f(v.lp.x * 20.0, along * 14.0)));
        alb = mix(alb, alb * 0.55, max(pipe, flap));
        alb = mix(alb, ${v3(SEAT_CHUTE.web)} * (1.0 + 2.0 * box), web);
        col = shadeM(v.world, n, alb, 0.8, 0.0, 0.5, 0.9, 0.0);
      } else if (part == ${SEAT_PART.rest}u) {
        // the headrest's pad: black vinyl over foam, its front's piping a shade lighter, a soft gloss worn duller where the head rests
        let edge = ${f(SEAT_BACK.rest.half)} - ax;
        let pipe = gline(edge - 0.012, 0.003, aa);
        let rub = 1.0 - smoothstep(0.0, 0.06, ax);
        col = shadeM(v.world, n, mix(vec3f(0.020, 0.020, 0.022), vec3f(0.05), pipe), mix(0.4, 0.65, rub), 0.0, 0.3, 0.2, 0.0);
      } else if (part == ${SEAT_PART.post}u) {
        col = paint(v.world, n, vec3f(0.012), 0.45, 0.3, 1.0, 1.0);
      } else {
        // the moulded shell: the tub's grey gelcoat, satin, its rim scuffed paler where the pilot climbs in
        let rim = smoothstep(${f(SEAT_BACK.shell.half - 0.03)}, ${f(SEAT_BACK.shell.half)}, ax) + smoothstep(${f(SEAT_BACK.shell.along[1] - 0.04)}, ${f(SEAT_BACK.shell.along[1])}, along);
        let alb = ${v3(TUB.gelcoat)} * (0.92 + 0.1 * gn(vec2f(v.lp.x * 8.0, along * 5.0))) * (1.0 + 0.15 * min(rim, 1.0));
        col = paint(v.world, n, alb, 0.5, 0.15, 0.8, 1.0);
      }
    }
    // the sailplane pilot's head (render/pilotHead.js, lp its own frame): the tanned skin mottled with the blood under it, the sun's
    // flush on the nose, the cheeks and the ears, the stubble over the jaw and the lip, the throat in the jaw's shade; the hair a dark
    // brown under the cap from the nape to the temples; the shirt's collar standing round the neck
    case ${SLOT.face}u: {
      let ax = abs(lp.x); let ear = step(0.5, v.uc.x); let fine = 1.0 - smoothstep(0.0004, 0.0012, aa);
      var alb = ${v3(HEAD_LOOK.skin)} * (1.0 + 0.1 * (gn(vec2f(lp.x * 70.0, lp.y * 70.0)) + gn(vec2f(lp.z * 70.0 + 3.7, lp.y * 70.0)) - 1.0)) * mix(vec3f(1.0), vec3f(1.06, 0.97, 0.95), gn(vec2f(lp.y * 30.0 + 4.1, lp.z * 30.0 + lp.x * 30.0)));
      let fl = max(max(exp(-pow(length(lp - ${v3(HEAD_LOOK.flush.nose)}) / ${f(HEAD_LOOK.flush.r)}, 2.0)), exp(-pow(length(vec3f(ax, lp.y, lp.z) - ${v3(HEAD_LOOK.flush.cheek)}) / ${f(HEAD_LOOK.flush.r)}, 2.0))), ${f(HEAD_LOOK.flush.ear)} * ear);
      alb *= mix(vec3f(1.0), ${v3(HEAD_LOOK.flush.warm)}, fl);
      let stub = smoothstep(${f(HEAD_LOOK.stubble.y[0])}, ${f(HEAD_LOOK.stubble.y[0] + 0.012)}, lp.y) * (1.0 - smoothstep(${f(HEAD_LOOK.stubble.y[1] - 0.008)}, ${f(HEAD_LOOK.stubble.y[1])}, lp.y))
        * smoothstep(${f(HEAD_LOOK.stubble.z - 0.02)}, ${f(HEAD_LOOK.stubble.z)}, lp.z) * (1.0 - ear);
      alb *= mix(vec3f(1.0), ${v3(HEAD_LOOK.stubble.shade)}, stub * (0.7 + 0.3 * gn(lp.xy * 900.0 + lp.z * 300.0) * fine));
      alb *= 1.0 - ${f(HEAD_LOOK.jaw)} * (1.0 - smoothstep(-0.035, 0.0, lp.y)) * smoothstep(-0.02, 0.04, lp.z);
      let hl = mix(${f(HEAD_LOOK.hair[0])}, ${f(HEAD_LOOK.hair[1])}, smoothstep(${f(HEAD_LOOK.hairZ[0])}, ${f(HEAD_LOOK.hairZ[1])}, lp.z));
      let hair = smoothstep(hl - 0.004, hl + 0.004, lp.y) * (1.0 - smoothstep(${f(HEAD_LOOK.hairZ[1])}, ${f(HEAD_LOOK.hairZ[1] + 0.015)}, lp.z)) * (1.0 - ear);
      alb = mix(alb, ${v3(HEAD_LOOK.hairCol)} * (0.8 + 0.4 * gn(vec2f(lp.x * 600.0 + lp.z * 600.0, lp.y * 40.0)) * fine + 0.2 * (1.0 - fine)), hair);
      let cy = mix(${f(HEAD_LOOK.collar.y[0])}, ${f(HEAD_LOOK.collar.y[1])}, 1.0 - smoothstep(-0.05, 0.03, lp.z));
      let shirt = (1.0 - smoothstep(cy - aa, cy + aa, lp.y)) * (1.0 - ear);
      let collar = (1.0 - smoothstep(${f(HEAD_LOOK.collar.m)} - aa, ${f(HEAD_LOOK.collar.m)} + aa, cy - lp.y)) * shirt;
      alb = mix(alb, ${v3(STAND_IN.top)} * (1.0 - 0.25 * collar), shirt);
      let skinK = (1.0 - shirt) * (1.0 - hair);
      // the face's hollows in their own shade (FACE_AO), the ear's bowl (its inner half) too: the sky's light first, a share of the skin
      let ao = mix(faceAO(lp), 1.0 - ${f(FACE_AO.ear)} * (1.0 - smoothstep(0.35, 0.6, v.uc.y)), ear) * (1.0 - hair * 0.5) + hair * 0.5;
      skyMul *= ao; skyAdd *= ao; alb *= mix(1.0, ao, ${f(FACE_AO.k)} * skinK);
      col = shadeM(v.world, n, alb, mix(0.55, 0.85, 1.0 - skinK), 0.0, mix(0.15, 0.5, shirt), shirt + 0.6 * hair, skinK);
    }
    // the cap: cotton twill (its diagonal weave gone once a pixel spans it), its six gores' seams up to the button with the top
    // stitching beside them, the sweatband's stitch over the band and the sweat darkening the cloth there, the crown faded by the sun;
    // the brim's rows of stitching across its reach, its underside and edge (u 2) in its own shade; the button (u 3)
    case ${SLOT.capCloth}u: {
      let part = v.uc.x; let fine = 1.0 - smoothstep(0.0003, 0.0008, aa);
      var alb = ${v3(PILOT_LOOK.cap.slice(0, 3))} * (0.96 + 0.08 * sin((lp.x + lp.y) * 2400.0) * fine);
      let ga = atan2(lp.x, lp.z - ${f(CAP_FORM.c[2])}); let gr = length(vec2f(lp.x, lp.z - ${f(CAP_FORM.c[2])}));
      let gs = abs(fract(ga * ${f(CAP_FORM.gores / (2 * Math.PI))} + 0.5) - 0.5) * gr * ${f(2 * Math.PI / CAP_FORM.gores)};   // m to the nearest seam
      let crown = 1.0 - step(0.5, part);
      let band = ${f((CAP_FORM.band[0] + CAP_FORM.band[1]) / 2)} + ${f((CAP_FORM.band[0] - CAP_FORM.band[1]) / 2)} * cos(ga);
      let seam = gline(gs, ${f(HEAD_LOOK.seam)}, aa) * crown;
      // the worn cotton's creases across the crown and the seams puckered by their stitching (HEAD_LOOK.crumple), in the normal only
      // and gone where a pixel spans them; the sun-faded blotches and the sweat's tide marks in the twill's dye
      let wr = gn(vec2f(ga * ${f(HEAD_LOOK.crumple.across)} + lp.y * 20.0, lp.y * ${f(HEAD_LOOK.crumple.along)})) - 0.5;
      let puck = exp(-pow(gs / 0.0035, 2.0)) * (0.5 + 0.5 * sin((gr + lp.y) * 700.0));
      n = bumpN(n, v.rp, (${f(HEAD_LOOK.crumple.m)} * wr + ${f(HEAD_LOOK.crumple.pucker)} * puck) * crown * (1.0 - smoothstep(0.001, 0.004, aa)));
      alb *= 1.0 - ${f(HEAD_LOOK.crumple.blotch)} * smoothstep(0.55, 0.8, gn(vec2f(lp.x * 45.0 + lp.y * 20.0, lp.z * 45.0))) * crown;
      let topst = max(gline(gs - 0.004, ${f(HEAD_LOOK.stitch)}, aa), gline(lp.y - band - 0.009, ${f(HEAD_LOOK.stitch)}, aa)) * crown * step(0.5, fract((gr + lp.y) * 300.0));
      let rows = gline((fract(v.uc.y * ${HEAD_LOOK.brimRows}.0 + 0.5) - 0.5) * ${f(CAP_FORM.brim.reach / HEAD_LOOK.brimRows)}, ${f(HEAD_LOOK.stitch)}, aa) * select(0.0, 1.0, part > 0.5 && part < 1.5) * step(0.08, v.uc.y);
      alb *= (1.0 - 0.45 * seam) * (1.0 + 0.5 * max(topst, rows)) * (1.0 - ${f(HEAD_LOOK.sweat)} * crown * (1.0 - smoothstep(0.0, 0.025, lp.y - band)))
        * (1.0 + ${f(HEAD_LOOK.fade)} * crown * smoothstep(0.15, 0.21, lp.y)) * select(1.0, 0.75, part > 1.5 && part < 2.5);
      col = shadeM(v.world, n, alb, 0.9, 0.0, 0.45, 1.0, 0.0);
    }
    // the sunglasses: the wrap lens a smoked shield under a bronze mirror coat (the world's light in it, the sun's glint), the frame
    // and the temples matte black (u 1); the brim over it and the canopy round it hide the open sky's blue (skyMul), so it mirrors the
    // world's brightness in the coat's own bronze
    case ${SLOT.shades}u: {
      if (v.uc.x < 0.5) {
        let V = normalize(F.cam.xyz - v.world); let fr = ${f(HEAD_LOOK.lens.f0)} + ${f(1 - HEAD_LOOK.lens.f0)} * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        col = ${v3(HEAD_LOOK.lens.smoke)} * (ambientAt(n) * skyMul + sunPerp() * sunVis * max(dot(n, sun), 0.0)) / PI + vec3f(dot(envAt(reflect(-V, n)), vec3f(0.2126, 0.7152, 0.0722))) * skyMul * ${v3(HEAD_LOOK.lens.tint)} * fr
          + ggxSpec(n, V, sun, 0.05, vec3f(${f(HEAD_LOOK.lens.f0)})) * sunPerp() * sunVis;
      } else { col = shadeM(v.world, n, ${v3(HEAD_LOOK.frame)}, 0.45, 0.0, 0.3, 0.2, 0.0); }
    }
    // the pilot's stand-in (the mid level, a replay's far tripod): the figure's own kit (STAND_IN), so a far pilot keeps their
    // colours; the sailplane's head in its skin and its cap (u 1)
    case ${SLOT.sleeve}u: { col = shadeM(v.world, n, ${v3(STAND_IN.top)}, 0.8, 0.0, 0.6, 0.9, 0.0); }
    case ${SLOT.glove}u: { col = shadeM(v.world, n, select(${v3(STAND_IN.glove)}, ${v3(STAND_IN.skin)}, v.uc.x > 0.5), 0.65, 0.0, 0.5, select(0.6, 0.0, v.uc.x > 0.5), select(0.0, 1.0, v.uc.x > 0.5)); }
    // the webbing: the paraglider's harness's (PARA_HARNESS.web) dark nylon a shade off its navy Cordura, matte, each edge rolled darker
    // across it (the strap's c: its side, −1 … 1), never a pale band on the pilot; the hang glider's hang and suspension straps grey
    case ${SLOT.strap}u: {
      if (GI[${PR}].z > 0.5) {
        let webC = ${v3(PARA_HARNESS.web)}; let webShade = 1.0 - ${f(PARA_HARNESS.webEdge)} * smoothstep(0.5, 1.0, abs(v.uc.y));
        col = shadeM(v.world, n, webC * webShade, 0.9, 0.0, 0.15, 1.0, 0.0);
      }
      else { col = shadeM(v.world, n, vec3f(0.12, 0.12, 0.125), 0.75, 0.0, 0.4, 0.9, 0.0); }
    }
    case ${SLOT.trouser}u: { col = shadeM(v.world, n, select(${v3(STAND_IN.trouser)}, ${v3(STAND_IN.cap)}, v.uc.x > 0.5), 0.8, 0.0, 0.6, 0.9, 0.0); }
    case ${SLOT.shoe}u: { col = shadeM(v.world, n, ${v3(STAND_IN.shoe)}, 0.6, 0.0, 0.4, 0.5, 0.0); }
    default: {}
  }
  return finish(col, v.pos.xy, v.world);
}
// the motes: camera-facing quads, at least 1.5 px across with the alpha scaled to keep their energy
@group(2) @binding(1) var<storage, read> MO: array<vec4f>;
// a record's alpha carries its kind: alpha + 2 × kind (0 a thermal's mote; the crash's 1 needles, 2 dust, 3 spray, 5 a twig, 6 the
// foam sheet: sim/glider/crashFx.js FX; 4 the feet's skim, sim/glider/skim.js: finer drops than a crash's, many close to the eye)
struct MV { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) a: f32, @location(2) world: vec3f, @location(3) @interpolate(flat) kind: u32 }
@vertex fn vsMote(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> MV {
  let m = MO[ii]; let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  let kind = u32(clamp(floor(m.w * 0.5), 0.0, 6.0));
  let alpha = m.w - 2.0 * f32(kind);
  var o: MV; o.q = corner; o.kind = kind;
  // the foam sheet (FOAM_SHEET): a quad flat on the lake, its radius the record's y
  if (kind == ${FX.water.foam.kind}u) {
    let w = vec3f(m.x, ${f(FOAM_SHEET.y)}, m.z) + vec3f(corner.x, 0.0, corner.y) * m.y;
    o.pos = F.viewProj * vec4f(w, 1.0); o.a = alpha; o.world = w; return o;
  }
  let cp = F.viewProj * vec4f(m.xyz, 1.0);
  let sizeM = array<f32, 6>(0.006, 0.074, 0.55, 0.14, 0.022, ${f(TWIG.len / 2)})[kind]; let rN = sizeM * 2.1445 / max(cp.w, 0.1);   // its radius on the screen (NDC, the 50° lens), at least 1.5 px
  let rMin = 3.0 * F.res.w; let r = max(rN, rMin);
  // a twig or a clump of needles: a thin stick (TWIG; the needles' a stubbier sliver) turning in the screen's plane at its own rate
  var c = corner;
  if (kind == ${FX.trees.twigKind}u || kind == 1u) { let h = fract(sin(f32(ii) * 12.9898) * 43758.5453); let an = h * 6.2831853 + F.cam.w * ${f(TWIG.spin)} * (h - 0.5);
    let sc = vec2f(corner.x, corner.y * select(${f(TWIG.needleAspect)}, ${f(TWIG.aspect)}, kind == ${FX.trees.twigKind}u)); c = vec2f(sc.x * cos(an) - sc.y * sin(an), sc.x * sin(an) + sc.y * cos(an)); }
  // A fan of spray. Vary each plume by its stable slot so it stays coherent in replay.
  if (kind == 3u) {
    let h = fract(f32(ii) * 0.618034);
    c = vec2f(corner.x * (0.28 + h * 0.35) + corner.y * (h - 0.5), corner.y * (0.8 + h));
  }
  let gain = select(1.0, 40.0, kind == 0u);   // a thermal's mote carries a faint alpha; the crash's carry their own
  o.pos = vec4f(cp.xy + c * r * cp.w * vec2f(F.res.y * F.res.z, 1.0), cp.zw);
  o.a = alpha * min(1.0, (rN / r) * (rN / r)) * gain; o.world = m.xyz; return o;
}
@fragment fn fsMote(v: MV) -> @location(0) vec4f {
  let r2 = dot(v.q, v.q); if (r2 > 1.0) { discard; }
  let s = normalize(F.sun.xyz); let V = normalize(v.world - F.cam.xyz);
  let sky = ambientAt(vec3f(0.0, 1.0, 0.0));
  var Tair = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &Tair);
  // the foam sheet: a thin film of white water with its spreading edge a little whiter, broken into lace, the lake through it all
  if (v.kind == ${FX.water.foam.kind}u) {
    let rr = sqrt(r2);
    let dir = v.q / max(rr, 1e-4);
    let wob = (gn(dir * 1.7 + vec2f(4.0, 9.0)) - 0.5) * ${f(FOAM_SHEET.wob)};   // the edge's own wander round the sheet (still, never crawling)
    let lp = v.world.xz / ${f(FOAM_SHEET.lace)};
    let ring = exp(-pow((rr + wob - (1.0 - ${f(FOAM_SHEET.ring)})) / ${f(FOAM_SHEET.ring / 2)}, 2.0)) * smoothstep(0.2, 0.65, gn(lp * 0.8 + vec2f(3.1, 7.4)));   // broken along its length
    let film = ${f(FOAM_SHEET.fill)} * (1.0 - smoothstep(0.5, 1.0, rr + wob));
    let lace = ${f(FOAM_SHEET.grain)} + ${f(1 - FOAM_SHEET.grain)} * smoothstep(0.2, 0.8, gn(lp) * 0.65 + gn(lp * 2.7 + vec2f(5.2, 1.3)) * 0.35);
    let a = clamp(v.a * (${f(FOAM_SHEET.edge)} * ring + film) * lace, 0.0, ${f(FOAM_SHEET.max)});
    let rgb = vec3f(${f(FOAM_SHEET.alb)}) * vec3f(0.95, 0.99, 1.0) * (sunPerp() * 0.35 + sky * 0.6);
    return vec4f(rgb * a * Tair + inS * a * 0.2, a);
  }
  let wet = v.kind == 3u || v.kind == 4u; let g = select(0.3, 0.6, v.kind == 0u || wet); let mu = dot(V, s); let hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
  // the crash's spray and dust soft to their edge (a drop seen through its own blur, a puff of dust; never a hard pale dot)
  let edge = select(1.0 - r2, (1.0 - r2) * (1.0 - r2), v.kind == 3u || v.kind == 2u);
  var opacity = edge;
  if (v.kind == 3u) { opacity *= 0.22 + 0.54 * gn(v.q * vec2f(4.0, 2.0) + v.world.xz); }
  let a = clamp(v.a * opacity, 0.0, select(0.9, 0.6, v.kind == 0u));
  let alb = select(array<vec3f, 5>(${MOTE_ALB.map(v3).join(', ')})[min(v.kind, 4u)], ${v3(TWIG.alb)}, v.kind == ${FX.trees.twigKind}u);
  // needles, twigs and dust: lit like leaves, bark and soil (the sun's diffuse share and the sky); spray: forward-scattering, as the motes
  let lit = select(alb * (sunPerp() * 0.3 + sky * 0.5), alb * (sunPerp() * (0.25 + hg * 2.0) + sky * 0.6), wet);
  let rgb = select(lit, alb * sunPerp() * hg * 0.8 + sky * 0.05, v.kind == 0u);
  return vec4f(rgb * a * Tair + inS * a * 0.2, a);
}
// the wires: a ribbon facing the eye along each wire, its two ends in the wing frame (the leading-edge end rising with the sail's
// flex at its span), a pixel wider than the wire on each side for its soft edge; across: px from the wire's axis, w: its true width
@group(2) @binding(5) var<storage, read> WI: array<vec4f>;
struct WV { @builtin(position) pos: vec4f, @location(0) across: f32, @location(1) @interpolate(flat) w: f32, @location(2) world: vec3f, @location(3) @interpolate(flat) row: f32, @location(4) @interpolate(flat) lvl: f32 }
fn wireEnd(e: vec4f) -> vec3f {
  var p = e.xyz; p.y += flexY(e.w, 0.0, p.x);
  let p4 = vec4f(p, 1.0); return vec3f(dot(GI[0], p4), dot(GI[1], p4), dot(GI[2], p4));
}
// a paraglider's line end: on the canopy (w 1) pulled by the brake at its (s, c); every end swings with the canopy
fn lineEnd(e: vec4f, sc: vec2f) -> vec3f {
  var p = e.xyz;
  var w = canopyAt(p);
  if (e.w > 0.5) { let d = paraDefl(sc.x, sc.y); let q = paraCollapse(p + vec3f(d.x, d.y, 0.0)); w = paraLay(canopyAt(q), q); }
  let p4 = vec4f(w, 1.0); return vec3f(dot(GI[0], p4), dot(GI[1], p4), dot(GI[2], p4));
}
@vertex fn vsWire(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> WV {
  var o: WV;
  let para = GI[${PR}].z > 0.5;
  var a: vec3f; var b: vec3f; var r = ${f(HANG.wireR)}; o.row = -1.0; o.lvl = 0.0;
  if (para) { let x = WI[3u * ii + 2u]; a = lineEnd(WI[3u * ii], vec2f(0.0)); b = lineEnd(WI[3u * ii + 1u], x.zw); o.row = x.x;
    r = array<f32, 3>(${LINE_LOOK.r.map(f).join(', ')})[u32(clamp(x.y, 0.0, 2.0))]; o.lvl = x.y; }
  else if (WI[2u * ii].w < -1.5) {   // the winch's cable (its ends' w −2: no flex), its own width and colour (row −2)
    a = wireEnd(vec4f(WI[2u * ii].xyz, 0.0)); b = wireEnd(vec4f(WI[2u * ii + 1u].xyz, 0.0)); r = ${f(CABLE.r)}; o.row = -2.0; }
  else { a = wireEnd(WI[2u * ii]); b = wireEnd(WI[2u * ii + 1u]); }
  var A = F.viewProj * vec4f(a, 1.0); var B = F.viewProj * vec4f(b, 1.0);
  let eps = 0.05;
  if (A.w < eps && B.w < eps) { o.pos = vec4f(0.0, 0.0, -2.0, 1.0); return o; }
  var pa = a; var pb = b;
  if (A.w < eps) { let t = (eps - A.w) / (B.w - A.w); A = mix(A, B, t); pa = mix(a, b, t); }
  if (B.w < eps) { let t = (eps - B.w) / (A.w - B.w); B = mix(B, A, t); pb = mix(b, a, t); }
  let half = F.res.xy * 0.5;
  let sa = A.xy / A.w * half; let sb = B.xy / B.w * half;
  var d = sb - sa; let dl = length(d); d = select(vec2f(1.0, 0.0), d / dl, dl > 1e-4);
  let nrm = vec2f(-d.y, d.x);
  let k = array<vec2f, 6>(vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0))[vi];
  var P = select(A, B, k.x > 0.5); let wp = select(pa, pb, k.x > 0.5);
  // the wire's true width in px at this end: its diameter across the line of sight, projected
  let side = normalize(cross(b - a, wp - F.cam.xyz) + vec3f(1e-6, 0.0, 0.0));
  let Q = F.viewProj * vec4f(wp + side * 2.0 * r, 1.0);
  let w = length(Q.xy / Q.w * half - P.xy / P.w * half);
  let wide = 0.5 * max(w, 1.0) + 1.0;
  P = vec4f(P.xy + nrm * k.y * wide / half * P.w, P.zw);
  o.pos = P; o.across = k.y * wide; o.w = w; o.world = wp; return o;
}
@fragment fn fsWire(v: WV) -> @location(0) vec4f {
  // a paraglider's line keeps at least its level's weight (LINE_LOOK.minCover): its sheath's sheen in the sun reads wider than its core
  let least = select(select(${f(LINE_LOOK.minCover[2])}, ${f(LINE_LOOK.minCover[1])}, v.lvl < 1.5), ${f(LINE_LOOK.minCover[0])}, v.lvl < 0.5);
  let weight = select(select(min(1.0, v.w), max(min(1.0, v.w), least), v.row >= 0.0), max(min(1.0, v.w), ${f(CABLE.minCover)}), v.row < -1.5);
  let cover = clamp(0.5 * max(v.w, 1.0) + 0.5 - abs(v.across), 0.0, 1.0) * weight;
  // the hang glider's black-coated steel: the sky's light on a dark sheath and a thin glint of the sun along it; the paraglider's
  // lines in their row's colour (LINE_LOOK), matte sheathed Dyneema
  sunVis = shadowAt(v.world, 0.5) * crestLit(v.world, normalize(F.sun.xyz)) * cloudSunAt(v.world, normalize(F.sun.xyz));
  var alb = vec3f(0.018); var glint = 0.004;
  if (v.row >= 0.0) { alb = array<vec3f, 4>(${LINE_LOOK.colour.map(v3).join(', ')})[u32(clamp(v.row, 0.0, 3.0))]; glint = 0.0015; }
  if (v.row < -1.5) { alb = ${v3(CABLE.alb)}; glint = 0.002; }
  let rgb = alb / PI * (ambientAt(vec3f(0.0, 1.0, 0.0)) + sunPerp() * 0.5) + sunPerp() * glint;
  var Tair = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &Tair);
  return vec4f((rgb * Tair + inS) * cover, cover);
}
fn dialStroke(d: f32, halfWidth: f32, pixel: f32) -> f32 {
  return clamp((halfWidth - d) / pixel + 0.5, 0.0, min(1.0, 2.0 * halfWidth / pixel));
}
// a seven-segment figure (dg 0 … 9) centred at q: hw, hh its half width and height, w its stroke (m)
fn seg7(q: vec2f, dg: u32, hw: f32, hh: f32, w: f32, aa: f32) -> f32 {
  let m = array<u32, 10>(63u, 6u, 91u, 79u, 102u, 109u, 125u, 7u, 127u, 111u)[dg];
  let hx = max(abs(q.x) - hw, 0.0); let vu = max(abs(q.y - 0.5 * hh) - 0.5 * hh, 0.0); let vd = max(abs(q.y + 0.5 * hh) - 0.5 * hh, 0.0);
  let sg = array<f32, 7>(length(vec2f(hx, q.y - hh)), length(vec2f(q.x - hw, vu)), length(vec2f(q.x - hw, vd)), length(vec2f(hx, q.y + hh)),
    length(vec2f(q.x + hw, vd)), length(vec2f(q.x + hw, vu)), length(vec2f(hx, q.y)));
  var k = 0.0;
  for (var i = 0u; i < 7u; i++) { if (((m >> i) & 1u) != 0u) { k = max(k, dialStroke(sg[i], w, aa)); } }
  return k;
}
// the canopy's smooth surface's normal at p (the airframe's frame) in the world: the section's superellipse (sailSec, its power the
// cockpit's YAW_PANE_E) over x, its slope along z taken over glassDzM each way (sailSec is linear between the sections)
fn glassY(x: f32, z: f32) -> f32 { let s = sailSec(z); return s.x + s.z * pow(max(1.0 - pow(min(abs(x) / s.y, 0.999), ${f(YAW_PANE_E)}), 1e-6), ${f(1 / YAW_PANE_E)}); }
fn glassN(p: vec3f) -> vec3f {
  let dx = glassY(p.x + 0.002, p.z) - glassY(p.x - 0.002, p.z); let dz = glassY(p.x, p.z + ${f(GLASS_DZ)}) - glassY(p.x, p.z - ${f(GLASS_DZ)});
  let na = normalize(vec3f(-dx / 0.004, 1.0, -dz / ${f(2 * GLASS_DZ)}));
  return normalize(vec3f(dot(GI[0].xyz, na), dot(GI[1].xyz, na), dot(GI[2].xyz, na)));
}
// the sailplane's canopy: a clear pane, premultiplied over what lies behind (the cockpit and the pilot drawn in the solid pass): the sky
// mirrored by Fresnel (a pane at normal sight lets almost all through, a grazing one is a mirror), the sun's glint, a faint smoke tint;
// its frame a black band at both ends
@fragment fn fsGlass(v: GV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (lodCut(floor(v.pos.xy), v.cut)) { discard; }
  var n = normalize(v.n); if (!ff) { n = -n; }
  let s = normalize(F.sun.xyz); let V = normalize(F.cam.xyz - v.world);
  sunVis = shadowAt(v.world, abs(dot(n, s))) * crestLit(v.world, s) * cloudSunAt(v.world, s);
  gEnvLand = GI[${PR}].w; gGround = GI[${GR}].x; gCraft = vec2f(GI[0].w, GI[2].w); gHz = array<vec4f, ${HZ_N / 4}>(${[0, 1, 2, 3].map((i) => `GI[${HR + i}]`).join(', ')}); gSh = array<vec4f, ${HZ_N / 4}>(${[4, 5, 6, 7].map((i) => `GI[${HR + i}]`).join(', ')});
  let fr = 0.04 + 0.96 * pow(1.0 - abs(dot(n, V)), 5.0);
  // the eye in the airframe: inside, under the glass (the pilot's)
  let dc = F.cam.xyz - vec3f(GI[0].w, GI[1].w, GI[2].w);
  let ce = dc.x * GI[0].xyz + dc.y * GI[1].xyz + dc.z * GI[2].xyz;
  let inside = ce.z > ${f(SAIL_CANOPY.z0)} && ce.z < ${f(SAIL_CANOPY.z1)} && abs(ce.x) < 0.33 && ce.y < 0.5 && ce.y > -0.4;
  // the frame: the rim's black band at the ends and along both sills (narrower from the seat: SAIL_GLASS.frameIn)
  let fw = max(fwidth(v.uc.x), 1e-4);
  let edge = min(v.uc.x, 1.0 - v.uc.x); let fW = select(${f(SAIL_GLASS.frameW)}, ${f(SAIL_GLASS.frameIn)}, inside);
  let frame = max(1.0 - smoothstep(0.008, 0.014, min(v.uc.y, 1.0 - v.uc.y)), 1.0 - smoothstep(fW - fw, fW + fw, edge));
  // the frit inboard of the band: printed dots whose share falls from all to none across SAIL_GLASS.frit, each dot's radius by its
  // share; where a cell spans few pixels (SAIL_GLASS.fritFade), the share itself
  let cov = 1.0 - smoothstep(${f(SAIL_GLASS.frameW)}, ${f(SAIL_GLASS.frameW + SAIL_GLASS.frit)}, edge);
  let cell = vec2f(v.uc.x * ${f(SAIL_GLASS.girthM / SAIL_GLASS.fritM)}, v.uc.y * ${f(SAIL_GLASS.lenM / SAIL_GLASS.fritM)});
  let cpx = max(length(fwidth(cell)), 1e-4);
  let dotD = length(fract(cell + vec2f(0.0, 0.5 * floor(cell.x % 2.0))) - 0.5); let dotR = sqrt(cov / 3.14159);
  let frit = mix(1.0 - smoothstep(dotR - cpx, dotR + cpx, dotD), cov, smoothstep(${f(SAIL_GLASS.fritFade[0])}, ${f(SAIL_GLASS.fritFade[1])}, cpx)) * select(0.0, 1.0, cov > 0.0);
  let seal = 1.0 - smoothstep(${f(SAIL_GLASS.sealW)} - fw, ${f(SAIL_GLASS.sealW)} + fw, edge);
  let fine = 1.0 - smoothstep(0.0015, 0.004, length(fwidth(v.wf)));
  var a: f32; var rgb: vec3f; var refl: vec3f;   // refl: the outer face's mirror alone (over the frit's black)
  if (inside) {
    // seen from inside (the eye in the cockpit, under the glass: the pilot's): the cockpit mirrored at a grazing angle (dark, the pod's
    // visor and the panel's faint shapes low in the windscreen), the sky only where the reflection looks up; a light haze where the
    // sun shines through the pane toward the eye (the glare a pilot squints through), and a soft sheen along the bubble's curve;
    // the pane's angle to the eye is taken on the bubble's own smooth surface (glassN), never the mesh's interpolated
    // normal: its rows' creases drew rings of sheen over the sky
    let ns = glassN(v.lp); let nv = abs(dot(ns, V)); let R = reflect(-V, ns);
    // from the seat, where the pane mostly mirrors the cockpit: the sky alone where the reflection looks up
    let lookUp = smoothstep(-0.1, 0.35, dot(R, normalize(vec3f(GI[0].y, GI[1].y, GI[2].y))));
    let env = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
    // what the pane mirrors under the horizon of the airframe: ahead, the black pod; to the sides and behind, the lit grey tub
    // and the pilot's shirt (SAIL_GLASS.tubRefl of the tub's own light), so the side panes carry the cockpit's pale shapes as real acrylic does
    let fwd = dot(R, -normalize(vec3f(GI[0].z, GI[1].z, GI[2].z)));
    let tubLit = ${v3(TUB.gelcoat)} * (ambientAt(n) + sunPerp() * 0.5) / PI * ${f(SAIL_GLASS.tubRefl)};
    let low = mix(tubLit, vec3f(0.012, 0.012, 0.014) * (ambientAt(n) * 0.5 + sunPerp() * 0.05), smoothstep(0.3, 0.75, fwd));
    // Reflect the brow, instrument rims and sill in aircraft space.
    // Intersections are softened in metres as the virtual image recedes.
    let ray = R.x * GI[0].xyz + R.y * GI[1].xyz + R.z * GI[2].xyz;
    let distPanel = max(0.0, v.lp.z - ${f(SAIL_CANOPY.panelZ)}) / max(0.001, -ray.z);
    let q = v.lp.xy + ray.xy * distPanel;
    let blur = 0.006 + 0.024 * min(distPanel, 2.0);
    let pod = rbox(q - vec2f(0.0, 0.012), vec2f(${f(PANEL_POD.half)}, 0.132), 0.088);
    let face = (1.0 - smoothstep(-blur, blur, pod)) * smoothstep(0.0, 0.15, -ray.z) * smoothstep(0.0, 0.04, distPanel);
    let rim = 1.0 - smoothstep(0.0, blur, abs(pod + 0.009));
    var rings = 0.0;
    if (face > 0.0) {
      ${PANEL_POD.gauges.map(([x,y,r]) => `rings = max(rings, 1.0 - smoothstep(0.0, blur, abs(length(q - vec2f(${f(x)}, ${f(y)})) - ${f(r)})));`).join('\n      ')}
    }
    let hit = v.lp + ray * ((v.lp.y + 0.112) / max(-ray.y, 0.001));
    let rail = (1.0 - smoothstep(0.004, 0.037, abs(abs(hit.x) - 0.292)))
             * (1.0 - smoothstep(0.30, 0.37, abs(hit.z + 1.415))) * smoothstep(0.03, 0.2, -ray.y);
    // The shrouded instruments receive skylight through the acrylic and a
    // little cabin bounce. Direct sunlight on the pale tub overlights the
    // instrument reflections, especially over dark water at a steep pitch.
    let panelUp = normalize(vec3f(GI[0].y, GI[1].y, GI[2].y));
    let panelFill = ambientAt(panelUp) * ${f(COCKPIT_SUN.glass)}
      + sunPerp() * max(dot(panelUp, s), 0.0) * ${f(COCKPIT_BOUNCE.k)};
    let deck = mix(low, panelFill / PI * (0.018 + 0.043 * rim + 0.031 * rings), face);
    let cockpitRefl = mix(deck + tubLit * (0.62 * rail), env * 0.22, lookUp);
    let glare = pow(max(dot(-V, s), 0.0), 6.0) * 0.10 * sunVis;
    // the pane's own read from the seat: the sky mirrored faintly where the bubble turns away (a soft gradient toward the sills and the
    // bow, never a shape of its own)
    let sheen = 0.15 * pow(1.0 - nv, 3.0);
    let fi = 0.06 + 0.94 * pow(1.0 - nv, 4.0);
    // the day's dust and fine scratches on the acrylic, lit only toward the sun (forward scatter): a speck in a few cells where a cell
    // spans several pixels; where a pixel holds a cell or more, the cells' mean (their share: a faint even veil round the sun), so the
    // pane never carries pixel specks; gone where a pixel covers several (fine)
    let dc = vec2f(v.uc.x * 700.0, v.uc.y * 1100.0); let dpx = length(fwidth(dc));
    let dust = mix(step(${f(1 - SAIL_GLASS.dust)}, gh(floor(dc))), ${f(SAIL_GLASS.dust)}, smoothstep(0.12, 0.3, dpx)) * fine * pow(max(dot(-V, s), 0.0), 4.0) * sunVis;
    // the bugs on the windscreen (SAIL_GLASS.bugs): a dark speck in a few cells of the pane ahead, each its own size and place
    let bc = vec2f(v.uc.x * ${f(SAIL_GLASS.girthM / SAIL_GLASS.bugs.cellM)}, v.uc.y * ${f(SAIL_GLASS.lenM / SAIL_GLASS.bugs.cellM)}); let bi = floor(bc);
    let bo = vec2f(gh(bi + vec2f(3.1, 7.7)), gh(bi + vec2f(9.2, 1.4))) * 0.6 + 0.2; let br = mix(${f(SAIL_GLASS.bugs.r[0])}, ${f(SAIL_GLASS.bugs.r[1])}, gh(bi + vec2f(5.5, 2.2)));
    let bpx = max(length(fwidth(bc)), 1e-5) * ${f(SAIL_GLASS.bugs.cellM)};
    let bug = (1.0 - smoothstep(br - bpx, br + bpx, length(bc - bi - bo) * ${f(SAIL_GLASS.bugs.cellM)})) * step(1.0 - ${f(SAIL_GLASS.bugs.share)}, gh(bi)) * step(v.uc.y, ${f(SAIL_GLASS.bugs.front)});
    a = clamp(0.05 + 0.3 * fi + glare + sheen + 0.5 * dust + 0.8 * bug, 0.0, 1.0);
    // Sills catch a moving strip of reflected sky as the aircraft banks.
    // The existing lightning envelope also lights the glass at grazing
    // incidence and is zeroed by reduced motion upstream.
    let rimSky = smoothstep(0.32, 0.86, 1.0 - nv) * smoothstep(-0.18, 0.38, R.y);
    let flashSky = vec3f(0.66, 0.78, 1.0) * F.bow.z * 0.06 / max(F.params.x, 0.0001);
    refl = cockpitRefl * fi + env * sheen + rimSky * (env * 0.065 + flashSky) + ggxSpec(ns, V, s, 0.03, vec3f(0.04)) * sunPerp();
    rgb = refl * (1.0 - bug) + (sunPerp() * vec3f(1.0, 0.97, 0.92)) * (glare * 0.25 + dust * 0.08) + vec3f(0.006, 0.005, 0.004) * ambientAt(n) / PI * bug;
  } else {
    // from outside: the tinted acrylic (its smoke over what is under it) and the world mirrored by Fresnel, the sky over the shore's
    // skyline, the shore and the lake or the land under it (envSkyline), so the bubble reads as glass and the pilot sits behind it
    // the acrylic's own Fresnel (n 1.49, unpolarised: over Schlick's curve at the bubble's mid angles, where a wingtip camera sees its
    // sides); the inner face mirrors too, its light through the smoked pane twice (fr2), over a floor (SAIL_GLASS.mirror); seen from the
    // level view (levelView), so the world's sky, its horizon and the shore under it run along the bubble's flank over the dark pane
    let ci = clamp(abs(dot(n, V)), 0.0, 1.0); let ct = sqrt(1.0 - (1.0 - ci * ci) / ${f(1.49 * 1.49)});
    let rs = (ci - 1.49 * ct) / (ci + 1.49 * ct); let rp = (ct - 1.49 * ci) / (ct + 1.49 * ci);
    let fa = 0.5 * (rs * rs + rp * rp);
    let smoke = ${f(SAIL_GLASS.smoke)};
    let fr2 = max(2.0 * fa / (1.0 + fa), ${f(SAIL_GLASS.mirror)});
    // the sky's blue is polarised and a pane near Brewster's angle mirrors it weakly (SAIL_GLASS.blue: the share of its colour kept
    // over its brightness), so the bubble carries the sky's light and the horizon's line, never a royal-blue cast
    // Keep the horizon legible from above while letting the true reflected
    // direction move through the crown as the camera passes the wing.
    let Rl = reflect(-levelView(V, n), n);
    // the sky streak along the bubble's crown and its upper flank: the bright low sky over the shore's skyline seen through the gloss's
    // lobe (SAIL_GLASS.streak: its half width in the mirror's elevation, the low sky's band over the skyline, rad), so where the
    // crown's curve turns the mirror through that band (from over the top, or up the flank) the band spreads as a soft curved streak
    // over the pane, never the zenith's deep blue alone
    let el = asin(clamp(Rl.y, -1.0, 1.0)); let sk = skylineAt(Rl);
    let lobe = smoothstep(sk - ${f(SAIL_GLASS.streak[0])}, sk + ${f(SAIL_GLASS.streak[0])}, el) * (1.0 - smoothstep(sk + ${f(SAIL_GLASS.streak[1] - SAIL_GLASS.streak[0])}, sk + ${f(SAIL_GLASS.streak[1] + SAIL_GLASS.streak[0])}, el));
    let low = skyMirror(normalize(vec3f(Rl.x, 0.0, Rl.z) * cos(sk + 0.06) + vec3f(0.0, sin(sk + 0.06), 0.0)));
    let env1 = envSkyline(Rl, 0.0);
    // the band's own Fresnel: the low sky meets the crown at grazing (its sine over the face, cb), the acrylic's two faces as fr2's
    let cb = clamp(abs(dot(n, normalize(vec3f(Rl.x, 0.0, Rl.z) + vec3f(0.0, sin(sk + 0.06), 0.0)))), 0.05, 1.0); let tb = sqrt(1.0 - (1.0 - cb * cb) / ${f(1.49 * 1.49)});
    let rsb = (cb - 1.49 * tb) / (cb + 1.49 * tb); let rpb = (tb - 1.49 * cb) / (tb + 1.49 * cb); let fb = 0.5 * (rsb * rsb + rpb * rpb);
    let env0 = env1 + max(low * max(2.0 * fb / (1.0 + fb), fr2) / fr2 - env1, vec3f(0.0)) * lobe; let env = mix(vec3f(dot(env0, vec3f(0.2126, 0.7152, 0.0722))), env0, ${f(SAIL_GLASS.blue)});
    a = clamp(smoke + (1.0 - smoke) * fr2, 0.0, 1.0);
    // The ridge interrupts the bright band. A cool second surface is
    // strongest near the edge of the acrylic and falls off at the crown.
    let secondary = reflect(-V, n);
    let skyEdge = 1.0 - smoothstep(0.0, 0.042, abs(secondary.y - sin(skylineAt(secondary) + 0.018)));
    let ridgeLight = low * skyEdge * (0.035 + 0.12 * (1.0 - ci));
    refl = env * fr2 + ggxSpec(n, V, s, 0.028, vec3f(0.04)) * sunPerp();
    refl += ridgeLight * fr2;
    // the smoked acrylic's own body: a grey-green glow of the light it scatters (SAIL_GLASS.tint), never a clear pane's black
    rgb = ${v3(SAIL_GLASS.tint)} * dot(ambientAt(n), vec3f(0.2126, 0.7152, 0.0722)) * smoke * (1.0 - fr2) / PI + refl;
  }
  // Sliding vent on the port pane. The two rails sit over the curved
  // acrylic. Fade the millimetre-scale lip before it aliases at a distance.
  let windowP = v.lp.zy - vec2f(-1.21, 0.105);
  let windowPx = max(length(fwidth(windowP)), 0.0001);
  if (v.lp.x < -0.14 && windowPx < 0.032) {
    let rim = gline(rbox(windowP, vec2f(0.152, 0.061), 0.015), 0.0035, windowPx);
    let rails = gline(abs(windowP.y) - 0.067, 0.004, windowPx) * gband(windowP.x - 0.064, 0.23, windowPx);
    let grip = gband(windowP.x + 0.123, 0.006, windowPx) * gband(windowP.y, 0.026, windowPx);
    // The acrylic edges have a bright and a dark side. A pair of
    // fasteners anchors each rail, fading as its head falls below a pixel.
    let fastener = length(abs(windowP - vec2f(0.064, 0.0)) - vec2f(0.216, 0.067));
    let screw = (1.0 - smoothstep(0.003, 0.005 + windowPx, fastener)) * (1.0 - smoothstep(0.004, 0.009, windowPx));
    let lower = gline(abs(windowP.y + 0.005) - 0.067, 0.002, windowPx) * gband(windowP.x - 0.064, 0.23, windowPx);
    let edgeLight = max(max(rim, rails), grip) * (1.0 - smoothstep(0.01, 0.032, windowPx));
    rgb = mix(rgb, refl + ambientAt(n) * 0.17, edgeLight * 0.72);
    let hardware = max(screw, lower * 0.7);
    rgb = mix(rgb, ambientAt(n) * 0.021, hardware);
    a = mix(a, 1.0, max(edgeLight * 0.72, hardware));
  }
  // A canopy-space rain field, shared by the seated and outside views.
  // Each site fills, stretches aft, then drains. The rim catches the sky
  // opposite the dark foot. The seal and frame cover the water at the edges.
  let film = GI[${RAIN_ROW}];
  let pane = v.uc * vec2f(${f(SAIL_GLASS.girthM)}, ${f(SAIL_GLASS.lenM)});
  let footprint = max(length(fwidth(pane)), 0.0001);
  if (film.x > 0.001 && footprint < 0.009) {
    let flow = film.yz / max(18.0, length(film.yz));
    let gleam = ambientAt(vec3f(0.0, 1.0, 0.0)) / PI;
    let rimLight = max(gleam, vec3f(0.32, 0.39, 0.46) / max(F.params.x, 0.0001));
    for (var layer = 0; layer < 2; layer++) {
      let size = select(0.031, 0.014, layer == 1);
      let lattice = pane / size;
      let grid = lattice + vec2f(0.35 * sin(lattice.y * 0.91), 0.27 * cos(lattice.x * 1.23)) + f32(layer) * 13.51;
      let site = floor(grid);
      let seed = gh(site);
      let age = fract(film.w * (0.65 + 0.7 * seed) + gh(site + 7.0));
      let run = smoothstep(0.18, 1.0, age);
      let offset = vec2f(gh(site + 29.0), gh(site + 41.0)) - 0.5;
      let q = fract(grid) - 0.5 - offset * 0.51 - flow * (run - 0.5) * 0.18;
      let drop = q - flow * dot(q, flow) * run * 0.53;
      let radius = mix(0.04, 0.121, seed * seed);
      let aaDrop = clamp(footprint / size * 0.4, 0.01, 0.22);
      let live = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.72, 1.0, age));
      let fill = smoothstep(0.0, 0.2, film.x - gh(site + 19.0) * 0.84);
      let cover = live * fill * (1.0 - smoothstep(radius - aaDrop, radius + aaDrop, length(drop)))
        * (1.0 - smoothstep(0.12, 0.35, footprint / size));
      let bead = drop / radius;
      let crescent = smoothstep(0.04, 0.75, dot(bead, vec2f(-0.45, 0.89)));
      let glint = 1.0 - smoothstep(0.0, 0.47 + aaDrop, length(bead - vec2f(0.28, -0.56)));
      let opacity = cover * 0.49;
      rgb = mix(rgb, rimLight * (0.02 + 0.65 * crescent + 2.6 * glint), opacity);
      a = mix(a, 1.0, opacity);
    }
  }
  // the frame's black band and the frit: black behind the acrylic, its outer face still mirroring over them (the frit's dots from
  // outside only: from the seat a hand's width away they read as a printed halftone over the view); the rubber seal at the sill, matte
  let black = max(frame, select(frit, 0.0, inside));
  if (black > 0.0) { a = mix(a, 1.0, black); rgb = mix(rgb, refl + vec3f(0.004) * ambientAt(n) / PI, black); }
  if (seal > 0.0) { a = mix(a, 1.0, seal); rgb = mix(rgb, shadeM(v.world, n, vec3f(0.035, 0.035, 0.038), 0.6, 0.0, 0.5, 0.6, 0.0), seal); }
  var Tair = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &Tair);
  return vec4f(rgb * Tair + inS * a, a);
}
// the shadow: a quad over the projected outline on the ground's plane (its frame and outline from gliderShadow), lifted toward the eye;
// the fragment darkens by the signed distance to the planform's six corners and the pilot's capsule, softened over the blur
struct SV { @builtin(position) pos: vec4f, @location(0) q: vec2f }
const SH0 = ${9 + 0}u;
fn shCorner(i: u32) -> vec2f { let r = GI[SH0 + 3u + i / 2u]; return select(r.xy, r.zw, (i & 1u) == 1u); }
@vertex fn vsShadow(@builtin(vertex_index) vi: u32) -> SV {
  let c = GI[SH0]; let e1 = GI[SH0 + 1u]; let e2 = GI[SH0 + 2u]; let cap = GI[SH0 + 6u];
  var lo = min(cap.xy, cap.zw); var hi = max(cap.xy, cap.zw);
  for (var i = 0u; i < 6u; i++) { lo = min(lo, shCorner(i)); hi = max(hi, shCorner(i)); }
  let m = e1.w + ${f(SHADE.pilotR)};
  lo -= vec2f(m); hi += vec2f(m);
  let k = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0))[vi];
  let q = mix(lo, hi, k);
  let nP = cross(e1.xyz, e2.xyz);
  // pulled toward the eye along its own line of sight (its place on the screen unchanged): the drawn ground lies up to a metre off
  // the height field (the terrain's mesh between its samples, the sand's ripples), and a lake's waves
  let w0 = c.xyz + e1.xyz * q.x + e2.xyz * q.y + nP * 0.05; let toEye = F.cam.xyz - w0;
  let w = w0 + normalize(toEye) * min(1.5 + 0.01 * length(toEye), 0.5 * length(toEye));
  var o: SV; o.pos = F.viewProj * vec4f(w, 1.0); o.q = q; return o;
}
// the signed distance to a polygon (negative inside; concave allowed: the crossing count), Quilez's method
fn sdPlanform(p: vec2f) -> f32 {
  var d = dot(p - shCorner(0u), p - shCorner(0u)); var s = 1.0;
  var j = 5u;
  for (var i = 0u; i < 6u; i++) {
    let vi = shCorner(i); let vj = shCorner(j);
    let e = vj - vi; let w = p - vi;
    let b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    let c = vec3<bool>(p.y >= vi.y, (p.y < vj.y), (e.x * w.y > e.y * w.x));
    if (all(c) || !any(c)) { s = -s; }
    j = i;
  }
  return s * sqrt(d);
}
fn sdCapsule(p: vec2f, a: vec2f, b: vec2f, r: f32) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(pa - ba * h) - r; }
@fragment fn fsShadow(v: SV) -> @location(0) vec4f {
  let c = GI[SH0]; let blur = max(GI[SH0 + 1u].w, 0.02); let cap = GI[SH0 + 6u];
  let sd = min(sdPlanform(v.q), sdCapsule(v.q, cap.xy, cap.zw, ${f(SHADE.pilotR)}));
  let a = (1.0 - smoothstep(-0.5 * blur, 0.5 * blur, sd)) * c.w * F.storm.y;
  return vec4f(0.0, 0.0, 0.0, a);
}
// the downwash: a quad on the lake under the wing along its track (q.x across, ±1; q.y from aheadM in front to lenM behind), pulled
// toward the eye like the shadow; strongest at the middle and near the wing, thin ripple crests catching the sky, drifting back
struct DV { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) world: vec3f }
@vertex fn vsWash(@builtin(vertex_index) vi: u32) -> DV {
  let a = GI[${WR}u]; let k = array<vec2f, 6>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0))[vi];
  let along = mix(${f(WASH.aheadM)}, -${f(WASH.lenM)}, k.y); let across = k.x * ${f(WASH.widthM / 2)};
  let w0 = vec3f(a.x + a.z * along - a.w * across, 0.06, a.y + a.w * along + a.z * across);
  let toEye = F.cam.xyz - w0; let w = w0 + normalize(toEye) * min(0.5 + 0.005 * length(toEye), 0.5 * length(toEye));
  var o: DV; o.pos = F.viewProj * vec4f(w, 1.0); o.q = vec2f(k.x, along); o.world = w0; return o;
}
fn washHash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.547); }
fn washNoise(p: vec2f) -> f32 {
  let i = floor(p); let u = fract(p); let s = u * u * (3.0 - 2.0 * u);
  return mix(mix(washHash(i), washHash(i + vec2f(1.0, 0.0)), s.x), mix(washHash(i + vec2f(0.0, 1.0)), washHash(i + vec2f(1.0, 1.0)), s.x), s.y);
}
@fragment fn fsWash(v: DV) -> @location(0) vec4f {
  let b = GI[${WR + 1}u]; let t = b.y;
  let across = 1.0 - smoothstep(0.1, 1.0, abs(v.q.x));
  let along = (1.0 - smoothstep(0.0, ${f(WASH.aheadM)}, v.q.y)) * smoothstep(-${f(WASH.lenM)}, -${f(WASH.lenM * 0.3)}, v.q.y);
  // the gusts' wavelets: two octaves of value noise (cells 0.6 and 0.25 m) stirring in place, their lit faces in scattered flecks, over
  // a faint roughening; the patch's edge broken by a coarser noise (cells 2 m) so it reads as a cat's paw, not a shape
  let w = v.world.xz;
  let n = 0.65 * washNoise(w * 1.7 + vec2f(t * 1.3, -t * 0.9)) + 0.35 * washNoise(w * 4.0 + vec2f(-t * 2.1, t * 1.7));
  let edge = smoothstep(0.25, 0.75, washNoise(w * 0.5 + vec2f(t * 0.3, 0.0)));
  let rip = (0.15 + 0.85 * smoothstep(0.5, 0.85, n)) * (0.35 + 0.65 * edge);
  let k = b.x * across * along * rip;
  let sky = ambientAt(vec3f(0.0, 1.0, 0.0));   // within a wing's length of the eye: no air between (no aerial perspective)
  return vec4f(sky * ${f(WASH.glint)} * k, k * ${f(WASH.cover)});
}`;

// the level for a span of px on the screen, with hysteresis about the last level
export function lodOfPx(px, last = null) {
  const h = LOD_PX.hyst, k = (b, lo) => (last === lo ? b * (1 - h) : last == null ? b : b * (1 + h));
  if (px >= k(LOD_PX.near, 'near')) return 'near';
  if (px >= k(LOD_PX.mid, 'mid')) return 'mid';
  if (px >= k(LOD_PX.far, 'far')) return 'far';
  return null;
}
// a point or a direction of the wing frame to the world by the three pose rows, and back (the rows are a rotation and a place)
const toW = (R, p, o) => { for (let r = 0; r < 3; r++) o[r] = R[r * 4] * p[0] + R[r * 4 + 1] * p[1] + R[r * 4 + 2] * p[2] + R[r * 4 + 3]; return o; };
const dirIn = (R, d) => [R[0] * d.x + R[4] * d.y + R[8] * d.z, R[1] * d.x + R[5] * d.y + R[9] * d.z, R[2] * d.x + R[6] * d.y + R[10] * d.z];
// the pilot's head, chest, hips and feet in the wing frame, prone or turned upright about the hips by k × uprightDeg
function pilotPoints(k) {
  const a = Math.max(0, Math.min(1, k)) * PILOT.uprightDeg * DEG, H = PILOT.hips, c = Math.cos(a), sn = Math.sin(a);
  return [[0, -0.02, -0.80], [0, -0.06, -0.35], [0, H[1], H[2]], [0, -0.13, 1.0]].map((q) => { const dy = q[1] - H[1], dz = q[2] - H[2]; return [q[0], H[1] + dy * c - dz * sn, H[2] + dy * sn + dz * c]; });
}
// the outline each craft's shade and shadow read: its planform, the height it flies at over the CG, the pilot's points, the cloth's light
export const SHAPES = Object.freeze({
  hang: Object.freeze({ planform: PLANFORM, wingY: HANG.keelY, points: pilotPoints, transmit: PANELS.transmit.film }),
  para: Object.freeze({ planform: PARA_PLANFORM, wingY: PARA.wingY, points: paraPilotPoints, transmit: CANOPY.transmit }),
  // the sailplane: its wing's outline; the points run along the fuselage from the nose to the tail (the shadow's capsule), the glass
  // lets the sun through to the pilot
  sailplane: Object.freeze({ planform: SAIL_PLANFORM, wingY: SAIL_WING.y, points: sailPoints, transmit: 1 }),
});
function inside(poly, x, z) {
  let s = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) s = !s;
  }
  return s;
}
// the share of the sun the hanging pilot sees: each of four points on the body is in the sail's shade when the ray to the sun crosses
// the planform; there the cloth lets its transmit share through (the paraglider's seated pilot reads it; the hang glider's prone pilot
// has its own light, render/pilotLight.js)
export function pilotSunShare(rows, sun, upright = 0, shape = SHAPES.hang) {
  const d = dirIn(rows, sun);
  if (d[1] <= 1e-3) return 1;
  let hits = 0;
  for (const p of shape.points(upright)) { const t = (shape.wingY - p[1]) / d[1]; if (inside(shape.planform, p[0] + d[0] * t, p[2] + d[2] * t)) hits++; }
  return 1 - (1 - shape.transmit) * hits / 4;
}
// the shadow this frame: the first ground the ray from the wing toward the sun's opposite meets (marched in steps that drop half the
// height left, then bisected), the ground's plane there (the lake's level, or the land's slope by finite differences), the planform's six
// corners and the pilot's ends projected along the sun onto it, in the plane's own 2D frame; its blur and darkness by the distance
export function gliderShadow(rows, sun, height, eye, upright, out, shape = SHAPES.hang, canopy = null) {
  const S = SHADE;
  if (!sun || sun.y < S.sunY[0]) return null;
  const p = [rows[3], rows[7], rows[11]];
  if (Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) > S.eyeM) return null;
  const g = (x, z) => Math.max(height(x, z), 0);
  const hAt = (t) => p[1] - sun.y * t - g(p[0] - sun.x * t, p[2] - sun.z * t);
  let t0 = 0, t1 = -1, h = hAt(0);
  if (h > S.fadeM[1]) return null;
  for (let i = 0; i < S.steps && t1 < 0; i++) { const t = t0 + Math.max(S.stepM, Math.min(S.capM, 0.5 * h / sun.y)); const ht = hAt(t); if (ht <= 0) t1 = t; else { t0 = t; h = ht; } if (t0 > S.fadeM[1] / Math.max(sun.y, 0.05)) return null; }
  if (t1 < 0) return null;
  for (let i = 0; i < S.bisect; i++) { const m = 0.5 * (t0 + t1); if (hAt(m) > 0) t0 = m; else t1 = m; }
  const t = t1;
  if (t > S.fadeM[1]) return null;
  const q = [p[0] - sun.x * t, 0, p[2] - sun.z * t], water = height(q[0], q[2]) <= 0;
  q[1] = g(q[0], q[2]);
  let n = [0, 1, 0];
  if (!water) { const e = 2, dx = g(q[0] + e, q[2]) - g(q[0] - e, q[2]), dz = g(q[0], q[2] + e) - g(q[0], q[2] - e), l = Math.hypot(dx, 2 * e, dz); n = [-dx / l, 2 * e / l, -dz / l]; }
  // the plane's frame: e1 across the sun's way, e2 = n × e1
  let e1 = [n[1], -n[0], 0]; if (Math.hypot(e1[0], e1[1]) < 1e-3) e1 = [1, 0, 0];
  { const l = Math.hypot(...e1); e1 = e1.map((v) => v / l); }
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  const sn = sun.x * n[0] + sun.y * n[1] + sun.z * n[2];
  if (sn < 0.05) return null;
  const W = [0, 0, 0];
  const flat = (pw, o) => { toW(rows, pw, W); const k = ((W[0] - q[0]) * n[0] + (W[1] - q[1]) * n[1] + (W[2] - q[2]) * n[2]) / sn;
    const x = W[0] - sun.x * k - q[0], y = W[1] - sun.y * k - q[1], z = W[2] - sun.z * k - q[2]; out[o] = x * e1[0] + y * e1[1] + z * e1[2]; out[o + 1] = x * e2[0] + y * e2[1] + z * e2[2]; };
  const blur = Math.max(S.softM, t * S.disc);
  const fade = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const op = (water ? S.water : S.land) * S.chordM / (S.chordM + blur) * fade(sun.y, S.sunY[0], S.sunY[1]) * (1 - fade(t, S.fadeM[0], S.fadeM[1]));
  out[0] = q[0]; out[1] = q[1]; out[2] = q[2]; out[3] = op;
  out[4] = e1[0]; out[5] = e1[1]; out[6] = e1[2]; out[7] = blur;
  out[8] = e2[0]; out[9] = e2[1]; out[10] = e2[2]; out[11] = water ? 1 : 0;
  const C = [0, 0, 0];
  for (let i = 0; i < 6; i++) { const q = [shape.planform[i][0], shape.wingY, shape.planform[i][1]]; flat(canopy ? toW(canopy, q, C).slice() : q, 12 + 2 * i); }
  const P = shape.points(upright); flat(P[0], 24); flat(P[3], 26);
  return out;
}

// a craft's swing about its carabiners as the canopy's rows in the wing frame (roll + more banked, pitch + the canopy ahead): R = Rx · Rz
// about the pivot; the rows poseRows's turn takes (Rz by −roll, as the bank)
export function canopyRows(swing, out, pivot = PARA.pivot) {
  const r = -(swing?.roll ?? 0), a = -(swing?.pitch ?? 0), cz = Math.cos(r), sz = Math.sin(r), cx = Math.cos(a), sx = Math.sin(a);
  const R = [cz, -sz, 0, cx * sz, cx * cz, -sx, sx * sz, sx * cz, cx];
  for (let k = 0; k < 3; k++) {
    out[k * 4] = R[k * 3]; out[k * 4 + 1] = R[k * 3 + 1]; out[k * 4 + 2] = R[k * 3 + 2];
    out[k * 4 + 3] = pivot[k] - (R[k * 3] * pivot[0] + R[k * 3 + 1] * pivot[1] + R[k * 3 + 2] * pivot[2]);
  }
  return out;
}

// the share of land under a craft at (x, z) that its gloss mirrors (render/gliderLook.js envAt): the ground's samples on a ring of
// LAND_RING.r m about it and under it, 0 all lake … 1 all land
export const LAND_RING = Object.freeze({ r: 150, n: 8 });
export function landShare(height, x, z) {
  let land = height(x, z) > 0 ? 1 : 0;
  for (let i = 0; i < LAND_RING.n; i++) { const a = (2 * Math.PI * i) / LAND_RING.n; if (height(x + LAND_RING.r * Math.cos(a), z + LAND_RING.r * Math.sin(a)) > 0) land++; }
  return land / (LAND_RING.n + 1);
}

// the shore round a craft at (x, y, z) as its gloss mirrors it (render/gliderLook.js envSkyline): on each of HZ_N bearings (east first,
// counter-clockwise toward −z) the highest the terrain stands over the craft's level along it, as an angle (radians), and the angle down
// to its waterline (the first land along the bearing, found between the samples by halving; over open water the lake's far edge at
// the last sample). The skyline never under the waterline (a low shore: the far ridges stand on it), nor under HORIZON.floor. Written
// to out[at + i] (the skyline) and out[at + HZ_N + i] (the waterline); sampled again once the craft has moved againM
export const HORIZON = Object.freeze({ distM: Object.freeze([150, 250, 400, 600, 900, 1400, 2000, 3000, 4500, 6000]), floor: -0.05, againM: 30, halve: 5 });
export function horizonRing(height, x, y, z, out, at = 0) {
  for (let i = 0; i < HZ_N; i++) {
    const a = (2 * Math.PI * i) / HZ_N, dx = Math.cos(a), dz = -Math.sin(a), h = (d) => height(x + dx * d, z + dz * d);
    let e = HORIZON.floor, shore = HORIZON.distM.at(-1);
    for (const d of HORIZON.distM) e = Math.max(e, Math.atan2(Math.max(h(d), 0) - y, d));
    // the waterline: the first sample over land, then halved toward the step before it
    let lo = 0, hi = null;
    for (const d of HORIZON.distM) { if (h(d) > 0) { hi = d; break; } lo = d; }
    if (hi != null) { for (let k = 0; k < HORIZON.halve; k++) { const m = 0.5 * (lo + hi); if (h(m) > 0) hi = m; else lo = m; } shore = hi; }
    const sh = Math.atan2(-y, shore);
    out[at + i] = Math.max(e, sh); out[at + HZ_N + i] = sh;
  }
  return out;
}

export function createGliderRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', kayakRender = null, height = null, sun = null, canopyWeather, rainWind, clockCut }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const inset = terrainInset(), trail = soaringTrace();
  const inst = new Float32Array(REC * 4);
  const stick = inst.subarray(STICK_ROW * 4, STICK_ROW * 4 + 4);
  // the instance's and the motes' buffers, made with the first craft's mesh and dropped by free() (air mode left)
  let ibuf = null, mbuf = null;
  const bufs = () => {
    if (ibuf) return;
    ibuf = device.createBuffer({ label: 'glider-instance', size: INSTANCE_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    mbuf = device.createBuffer({ label: 'glider-motes', size: MOTES_MAX * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    stats.bytes += INSTANCE_BYTES + MOTES_MAX * 16;
  };
  const bgl = device.createBindGroupLayout({ label: 'glider', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: VX, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } },
    { binding: 5, visibility: VX, buffer: { type: 'read-only-storage' } }] });
  // each craft's mesh, its wires or lines and its bind group (the wires' buffer is its own), made on its first frame
  const KINDS = {
    hang: () => { const m = buildHangMesh(craftBytes('hang')); return { mesh: m, lines: m.wires, nWires: m.wires.length / WIRE, mains: m.wires.length / WIRE, spanM: HANG.spanM, shape: SHAPES.hang, targets: (k) => pilotTargets(k), head: proneHead, flag: 0 }; },
    para: () => { const m = buildParaMesh(craftBytes('para')); return { mesh: m, lines: m.lines, nWires: m.lines.length / LINE, mains: m.mains, spanM: 2 * PARA_PLANFORM[1][0], shape: SHAPES.para, targets: seatedTargets, head: seatedHead, flag: 1 }; },
    // the sailplane: its wires are the winch's cable while it is on (pose.cable, written each frame; none in flight); its pilot in a cap under the glass
    sailplane: () => { const m = buildSailMesh(craftBytes('sailplane')); return { mesh: m, lines: new Float32Array(WIRE * CABLE_MAX), nWires: 0, mains: 0, spanM: SAIL_WING.spanM, shape: SHAPES.sailplane, targets: (up, brake, spoiler) => sailTargets(stick, spoiler), head: sailHead, flag: 0, cap: true }; },
  };
  let kinds = {};
  function kindOf(craft) {
    const id = KINDS[craft] ? craft : 'hang';
    if (kinds[id]) return kinds[id];
    bufs();
    const k = KINDS[id](); k.id = id;
    k.vb = device.createBuffer({ label: `glider-mesh-${id}`, size: k.mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(k.vb, 0, k.mesh.data);
    k.wbuf = device.createBuffer({ label: `glider-wires-${id}`, size: k.lines.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(k.wbuf, 0, k.lines);
    k.bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 1, resource: { buffer: mbuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } },
      { binding: 5, resource: { buffer: k.wbuf } }] });
    stats.bytes += k.mesh.data.byteLength + k.lines.byteLength;
    return (kinds[id] = k);
  }
  // the sailplane's cockpit model (render/sailplaneMesh.js buildSailCockpit): fetched the first time the eye sits in its pilot's head,
  // drawn in the inside's place while it does
  let ck = { vb: null, count: 0, loading: null };
  function cockpitReady() {
    if (ck.vb) return true;
    const c = ck;
    c.loading ??= fetch(CRAFT_FILE.cockpit).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then((b) => {
      if (c !== ck) return;
      const m = buildSailCockpit(b);
      c.vb = device.createBuffer({ label: 'glider-cockpit', size: m.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(c.vb, 0, m.data); c.count = m.count; stats.bytes += m.data.byteLength;
    }, (e) => { c.loading = null; stats.cockpitError = `sailplane cockpit: ${e?.message ?? e}`; });
    return false;
  }
  const mod = reg.shader('glider', GLIDER_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }, { shaderLocation: 3, offset: 28, format: 'float32x2' }, { shaderLocation: 4, offset: 36, format: 'float32' }] };
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  const clear = (entry, topology = 'triangle-list') => ({ layout, vertex: { module: mod, entryPoint: `vs${entry}` }, fragment: { module: mod, entryPoint: `fs${entry}`, targets: [{ ...hdrTarget, blend }] },
    primitive: { topology }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('glider-solid', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsSolid', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('glider-wire', clear('Wire'));
  reg.add('glider-shadow', clear('Shadow'));
  reg.add('glider-wash', clear('Wash'));
  reg.add('glider-motes', clear('Mote', 'triangle-strip'));
  reg.add('glider-glass', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsGlass', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const pilot = createGliderPilotRender({ device, reg, sky, shadow, kayakRender, frameBGL, frameStruct, hdrTarget, msaa, depthFormat });
  const waterFilm = createCanopyRain();
  const stats = { canopyRain: waterFilm.out, craft: null, shown: false, lod: null, from: null, px: 0, calls: 0, triangles: 0, motes: 0, shadow: false, wash: false, wires: 0, sunShare: 1, gear: 1, spoiler: 0, yaw: 0, cockpit: false, bytes: 0, pilot: pilot.stats };
  let K = kindOf('hang');
  stats.triangles = K.mesh.tris;
  const rows = new Float32Array(12), helmet = new Float32Array(12), canopy = new Float32Array(12), shade = new Float32Array(SHADE.rec), LV = lodFadeState();
  const hz = { at: null };   // where the skyline in the record was sampled
  let shown = false, motes = 0, figure = false, shadowOn = false, washOn = false, lastT = null;
  const yaw = { h: null, b: 0, swing: 0 };   // the yaw string's swing (render/yawString.js), kept between frames
  function update(pose, moteData = null, moteCount = 0, eye = [0, 0, 0], focal = 1000) {
    shown = !!pose && [pose.x, pose.y, pose.z, pose.heading, pose.pitch, pose.bank].every(Number.isFinite);
    if (shown) K = kindOf(pose.craft); else waterFilm.clear();
    const para = K.id === 'para';
    stats.craft = shown ? K.id : null;
    const t = shown ? pose.t ?? 0 : null, dt = t != null && lastT != null ? Math.max(0, Math.min(0.25, t - lastT)) : 0; lastT = t;
    const d = shown ? Math.hypot(eye[0] - pose.x, eye[1] - pose.y, eye[2] - pose.z) : Infinity, px = K.spanM * focal / Math.max(d, 1e-3);
    if (shown && d < LOD_PX.drawM) { lodFade(LV, px, { dt, pick: lodOfPx }); if (!LV.band && !LV.from) shown = false; } else { LV.band = null; LV.from = null; shown = false; }
    stats.shown = shown; stats.lod = LV.band; stats.from = LV.from; stats.px = +px.toFixed(1);
    figure = false; shadowOn = false;
    if (shown) {
      poseRows({ x: pose.x, y: pose.y, z: pose.z, yaw: -pose.heading, pitch: pose.pitch, roll: -pose.bank }, rows);
      inst.set(rows, 0);
      // the paraglider's seated pilot in its canopy's shade (pilotSunShare); the hang glider's prone pilot in the pilot's light
      const up = pose.upright ?? 0, s = sun?.() ?? null, share = para && s ? pilotSunShare(rows, s, up, K.shape) : 1;
      inst[12] = pose.n ?? 1; inst[13] = pose.shift ?? 0; inst[14] = pose.V ?? FLEX.vTrim; inst[15] = pose.t ?? 0;
      // the shader's upright turn is the hang glider's prone pod (the others' pilots sit by the figure's own targets)
      inst[16] = pose.flutter ?? 0; inst[17] = K.id === 'hang' ? up : 0; inst[18] = share; inst[19] = pose.vario ?? 0;
      const brake = pose.brake ?? [0, 0];
      // the figure only where the near level draws (it never dithers; the mid level's stand-in limbs take its place)
      if (K.id === 'sailplane') stickRotation(stick, pose.shift ?? 0, pose.stickPitch ?? 0);
      const head = lodDraws(LV, 'near') ? pilot.update(rows, up, { eye, focal, sunShare: K.id === 'hang' ? null : share, targets: runTargets(waveTargets(pilotLook(Object.assign(K.targets(up, brake, pose.spoiler), pose.limbs), rows, pose.t ?? 0, pose.spanLift), pose.wave ?? 0, pose.t ?? 0), pose.run ?? 0, pose.runPhase ?? 0), cap: !!K.cap }) : pilot.update(null);
      figure = !!head;
      inst.set(head ?? K.head(up, helmet), 20);
      for (let i = 0; i < 3; i++) inst[32 + i] = lodDraws(LV, LEVELS[i]) ? lodDither(LV, LEVELS[i]) : -1;
      canopyRows(para ? pose.swing : null, canopy);
      // (a paraglider's canopy collapsed on the lake, the ground or a crown casts no wing's shadow: its outline is gone)
      shadowOn = !!(height && !(para && (pose.fold ?? 0) > COLLAPSED_NO_SHADOW) && gliderShadow(rows, s, height, eye, up, shade, K.shape, para ? canopy : null));
      if (shadowOn) inst.set(shade, 36);
      inst.set(canopy, CR * 4);
      inst[PR * 4] = brake[0]; inst[PR * 4 + 1] = brake[1]; inst[PR * 4 + 2] = K.flag; inst[PR * 4 + 3] = height ? landShare(height, pose.x, pose.z) : 0;
      // the skyline again only once the craft has moved HORIZON.againM (it changes slowly; its samples cost a frame's time)
      inst[GR * 4] = height ? pose.y - height(pose.x, pose.z) : pose.y;   // the craft's height over the ground under it (the gloss's mirror: render/gliderLook.js groundMirror)
      inst[GR * 4 + 1] = pose.spoiler ?? 0; stats.spoiler = inst[GR * 4 + 1];   // the sailplane's airbrakes as drawn: 0 in, 1 out
      inst[GR * 4 + 2] = K.id === 'sailplane' ? yawSwing(yaw, pose, dt) : yawRest(yaw); stats.yaw = inst[GR * 4 + 2];   // the yaw string's swing across the glass (rad)
      inst[GR * 4 + 3] = K.id === 'sailplane' ? indicatedAt(inst[14], pose.y) : 0;
      const film = waterFilm.step(pose, rows, canopyWeather?.(), rainWind?.(), clockCut?.());
      const base = RAIN_ROW * 4;
      inst[base] = film.wet; inst[base + 1] = film.side; inst[base + 2] = film.aft; inst[base + 3] = film.phase;
      const sh = pose.shed;   // a crash's shed panel (sim/glider/tumble.js), or none
      inst[SR * 4] = sh ? sh.side : 0; stats.shed = inst[SR * 4];
      if (sh) { inst[SR * 4 + 1] = sh.joint[0]; inst[SR * 4 + 2] = sh.joint[1]; inst[SR * 4 + 3] = sh.joint[2]; inst[SR * 4 + 4] = sh.tip[0]; inst[SR * 4 + 5] = sh.tip[1]; inst[SR * 4 + 6] = sh.tip[2]; }
      if (!height) inst.fill(HORIZON.floor, HR * 4, GR * 4);   // no terrain: a flat skyline and waterline under the level
      else if (!hz.at || Math.hypot(pose.x - hz.at[0], pose.y - hz.at[1], pose.z - hz.at[2]) > HORIZON.againM) {
        horizonRing(height, pose.x, pose.y, pose.z, inst, HR * 4); hz.at = [pose.x, pose.y, pose.z];
      }
      const w = pose.wash ?? null;
      washOn = !!w && w.k > 0.01;
      if (K.id === 'sailplane') cableWires(pose.cable ?? null);
      inst[WR * 4 + 6] = pose.gear ?? 1; stats.gear = inst[WR * 4 + 6];   // the sailplane's wheels as drawn: 1 down, 0 retracted
      inst[WR * 4 + 7] = pose.fold ?? 0; stats.fold = inst[WR * 4 + 7];   // the hang glider's broken wing (HANG_FOLD), the paraglider's collapse (PARA_COLLAPSE)
      if (washOn) { inst[WR * 4] = w.x; inst[WR * 4 + 1] = w.z; inst[WR * 4 + 2] = w.ux; inst[WR * 4 + 3] = w.uz; inst[WR * 4 + 4] = w.k; inst[WR * 4 + 5] = pose.t ?? 0; }
      inst[CHART_ROW * 4 + 2] = 0;
      if (K.id === 'sailplane') {
        const history = trail.step(pose.x, pose.z, t, pose.vario ?? 0);
        if (history) device.queue.writeBuffer(ibuf, TRACE_OFFSET, history);
      } else trail.clear();
      if (K.id === 'sailplane' && pilot.stats.eyeInHead && height) {
        const grid = inset.step(height, pose.x, pose.z, inst, CHART_ROW * 4);
        if (grid) device.queue.writeBuffer(ibuf, inst.byteLength, grid);
        if (inst[CHART_ROW * 4 + 2]) inst[CHART_ROW * 4 + 2] = trail.count;
        inst[CHART_ROW * 4 + 3] = pose.heading;
      } else if (K.id !== 'sailplane' || !height) inset.clear();
      device.queue.writeBuffer(ibuf, 0, inst);
      stats.sunShare = +share.toFixed(2);
    } else { trail.clear(); inset.clear(); pilot.update(null); washOn = false; yawRest(yaw); }
    stats.shadow = shadowOn; stats.wash = washOn;
    motes = shown && moteData ? Math.min(MOTES_MAX, moteCount) : 0;
    stats.motes = motes;
    if (motes) device.queue.writeBuffer(mbuf, 0, moteData, 0, motes * 4);
  }
  // the winch's cable (world points from the hook to the drum) as the sailplane's wires: each span's ends carried into the wing's frame
  // (the rows' inverse), so the wire pipeline draws it as it draws the hang glider's; none: no wires
  function cableWires(pts) {
    const n = pts ? Math.min(CABLE_MAX, pts.length / 3 - 1) : 0;
    K.nWires = n; K.mains = n; stats.cable = n;
    if (!n) return;
    const L = K.lines, R = rows;
    for (let i = 0; i < n; i++) for (let e = 0; e < 2; e++) {
      const o = (i + e) * 3, w = [pts[o] - R[3], pts[o + 1] - R[7], pts[o + 2] - R[11]], q = (i * 2 + e) * 4;
      for (let j = 0; j < 3; j++) L[q + j] = R[j] * w[0] + R[4 + j] * w[1] + R[8 + j] * w[2];
      L[q + 3] = -2;   // the cable's mark (vsWire)
    }
    device.queue.writeBuffer(K.wbuf, 0, L, 0, n * WIRE);
  }
  function drawSolid(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    if (!shown) return;
    pass.setPipeline(reg.get('glider-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, K.bg); pass.setVertexBuffer(0, K.vb);
    const inCockpit = K.id === 'sailplane' && !!pilot.stats.eyeInHead && cockpitReady();
    stats.cockpit = inCockpit;
    for (const [count, first, lvl] of solidRuns(K.mesh.runs, (l) => lodDraws(LV, l), figure, pilot.stats.eyeInHead, inCockpit)) {
      pass.draw(count, 1, first, lvl); c.calls++; c.triangles += count / 3; stats.calls++; stats.triangles += count / 3;
    }
    if (inCockpit) { pass.setVertexBuffer(0, ck.vb); pass.draw(ck.count, 1, 0, 0); c.calls++; c.triangles += ck.count / 3; stats.calls++; stats.triangles += ck.count / 3; }
    pilot.draw(pass, c);
  }
  // after the sky: the shadow on the ground, the wires (near and mid only: a far wing's wires are under a pixel; the paraglider's mid
  // level draws its mains alone), the motes
  function drawClear(pass, c) {
    stats.wires = 0;
    if (!shown) return;
    pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, K.bg);
    if (shadowOn) { pass.setPipeline(reg.get('glider-shadow')); pass.draw(6, 1, 0, 0); c.calls++; c.triangles += 2; stats.calls++; }
    if (washOn) { pass.setPipeline(reg.get('glider-wash')); pass.draw(6, 1, 0, 0); c.calls++; c.triangles += 2; stats.calls++; }
    const n = lodDraws(LV, 'near') ? K.nWires : lodDraws(LV, 'mid') ? K.mains : 0;
    if (n) { pass.setPipeline(reg.get('glider-wire')); pass.draw(6, n, 0, 0); c.calls++; c.triangles += 2 * n; stats.calls++; stats.wires = n; }
    if (motes) { pass.setPipeline(reg.get('glider-motes')); pass.draw(4, motes, 0, 0); c.calls++; c.triangles += motes * 2; stats.calls++; }
    // the sailplane's canopy over its cockpit and pilot (near and mid, each level's own pane, under its screen door)
    const G = K.mesh.runs.glass ? (lodDraws(LV, 'near') ? [K.mesh.runs.glass, 0] : lodDraws(LV, 'mid') ? [K.mesh.runs.glassMid, 1] : null) : null;
    if (G) { pass.setPipeline(reg.get('glider-glass')); pass.setVertexBuffer(0, K.vb); pass.draw(G[0].count, 1, G[0].first, G[1]); c.calls++; c.triangles += G[0].count / 3; stats.calls++; }
  }
  // air mode left: every GPU buffer the wing holds is given back (the meshes, the wires, the instance, the motes, the pilot's); the
  // pipelines stay built. The next frame drawn makes the flown craft's again
  function free() {
    waterFilm.clear(); lastT = null;
    for (const k of Object.values(kinds)) { k.vb.destroy(); k.wbuf.destroy(); }
    ck.vb?.destroy(); ck = { vb: null, count: 0, loading: null };
    inset.clear(); trail.clear();
    ibuf?.destroy(); mbuf?.destroy();
    kinds = {}; ibuf = null; mbuf = null; shown = false; motes = 0; stats.bytes = 0;
    pilot.free();
  }
  return { update, drawSolid, drawClear, free, stats, get live() { return !!ibuf; }, meshFor: id => kindOf(id).mesh, get mesh() { return K.mesh; } };
}
