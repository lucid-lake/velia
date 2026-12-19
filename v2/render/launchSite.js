// The glider's hill launches as the air pack draws them: for each ramp of a hill (the region rows' hills, sim/hillLaunch.js), the timber
// ramp down its slope (decked in boards on three joists, its fascia, a rail each side; tools/gliders/build_launch.py: v2/assets/gliders/
// launch.glb), stood on posts to the slope, each on its concrete footing, the tall pairs cross-braced; a windsock on its mast beside the
// deck's top, clear of a hang glider's wing (a striped cone on a swivelling hoop that turns downwind and fills with the local wind); a
// hang glider set up and waiting on its control frame on the far side (the flown wing's own model, render/gliderMesh.js, its pilot
// left out), nose into the wind, turned out and down a little so its sail reads from the deck and from above; and a gravel pull-out on
// the road above, graded level across, three cars parked along it (an estate with a hang glider's bag on its roof bars, an SUV with a
// paraglider's rucksack by its tailgate, a hatchback), each on its four wheels with the gravel darkened under it. The pull-out keeps off
// the ground behind the ramp's top (HILL.backM, SITE.backHalfM either side of its line), where the run's camera stands. Drawn by the
// landmarks' own pipeline (render/landmarks.js addParts: plain kind 0, each vertex's colour by the Blender-baked ambient occlusion); the sock's cloth is its own live set, written on the CPU a frame (a few hundred
// vertices a launch). The same windsock on its mast stands by each threshold of Lake Tahoe Airport's runway (sim/glider/airfield.js
// AIRFIELD.socks: fieldSocks). Only the air pack loads it: a phone, which flies no glider, never does.
//   carParkOf(ramp, height) → { x, z, yaw }   the gravel pull-out's centre (on the road's bench, clear of the run's line) and its yaw (along the road)
//   launchPlan(ramps, height) → [{ ramp, deck, posts, braces, sock, wing, park, cars }]   where each piece stands (pure)
//   fieldSocks() → [[x, z]]   the airfield's windsocks' masts (world m)
//   launchParts(models, height, ramps, masts) → { parts, socks }   models: { launch, hang } (readModel's groups); masts: windsocks
//                                    standing alone ([x, z], after the ramps'); parts: the landmarks' parts; socks: each windsock's
//                                    mast's top, the ramps' first
//   sockFlight(w, out) → { fx, fz, fill }   a sock in a wind sample (w: { vx, vz } m/s, the air's travel): downwind and how full (0..1)
//   sockPose(rest, top, fl, t, out)       the sock's vertices (positions then normals, 3 floats each) flown at fl, t s on its flutter
//   launchModels() → { launch, hang }   the props' pieces and the flown hang glider's levels (readModel's groups; loadCrafts first)
//   createLaunchProps({ landmarks, height, ramps, wind, models, masts }) → { stats, update(t), flight(k) }   the parts added to the
//                                    landmarks (masts: fieldSocks()'s unless given), the socks flown each frame from the wind's clock t
import { boxInFrustum, frustumPlanes } from '../terrain/quadtree.js';
import { HILL } from '../sim/hillLaunch.js';
import { POLARS } from '../sim/glider/polars.js';
import { AIRFIELD, onRunway } from '../sim/glider/airfield.js';
import { SLOT, PANELS } from './gliderMesh.js';
import { readModel, craftBytes } from './craftModels.js';

const DEG = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the deck (m): its half width, the boards' width and the gap between them, their thickness; the joists' places across it and their
// size; the fascia's; the rail: its posts' place across, their pitch along the deck, the top rail's and the mid rail's heights over the deck
export const DECK = Object.freeze({ halfW: 1.5, boardM: 0.14, gapM: 0.008, thickM: 0.038, joists: Object.freeze([-1.3, 0, 1.3]), joist: Object.freeze([0.05, 0.2]),
  fascia: Object.freeze([0.03, 0.24]), rail: Object.freeze({ x: 1.56, every: 2.5, post: 0.09, top: 0.95, mid: 0.5 }) });
// the posts under the deck: square timber (w), on a concrete footing (its half size and its height, half of it in the ground); the
// braces' section (thick, deep); a pair taller than braceM is cross-braced; the posts' places across (the outer joists)
export const POST = Object.freeze({ w: 0.14, foot: Object.freeze([0.18, 0.3]), brace: Object.freeze([0.045, 0.14]), braceM: 0.8, every: 2.5 });
// the windsock (m): the mast's height and radius; the hoop's arm from the swivel, the cloth's length, its mouth's and tail's radii,
// its bands (orange and white in turn from the mouth: one a 3 kn step) and rings a band, the rings' points; the wind it hangs limp
// under and stands out level at (15 kn, the aviation sock's), its droop at a calm (deg) and the share of its length the droop bends
// over; the slack cloth's radius share at a calm; the ease (s) and the flutter (its amplitude, m, and its rate a m/s)
export const SOCK = Object.freeze({ poleH: 5, poleR: 0.045, armM: 0.32, L: 2.4, r0: 0.21, r1: 0.1, bands: 5, perBand: 3, around: 16,
  limpMs: 0.8, fullMs: 7.7, droopDeg: 84, bendS: 0.45, slack: 0.55, tauS: 0.8, flutter: Object.freeze([0.03, 0.22]) });
// the site's layout (m): the windsock abeam of the deck's top, past half a hang glider's span and a margin; the car park's gravel (half
// sizes along and across the road), its centre sought parkIn m from the road's point toward the ramp and slideM either way along the
// road (carParkOf), kept backHalfM off the line behind the ramp's top; the cars'
// places along it and their order (launch.glb's car groups); the pull-out's steepest grade along the road
export const SITE = Object.freeze({ sockM: POLARS.hang.spanM / 2 + 2.5, parkHalf: Object.freeze([9, 2.1]), parkIn: Object.freeze([-3, 4]), slideM: 20, backHalfM: 6,
  cars: Object.freeze([Object.freeze(['carA', 6.2]), Object.freeze(['carC', 0]), Object.freeze(['carB', -6.2])]), grade: 0.1 });
// the waiting wing (m): its hang point wingM abeam of the deck's top on the side away from the windsock (its tip clear of the flown
// wing's and of the line behind the top) and aheadM down the deck's line from it, in the launch camera's view; its nose turned turnDeg out from the deck's line and pitched pitchDeg
// down, as a wing parked into the wind sits, so a camera behind the deck or over it sees the top of the sail, not its edge; the parts of the flown
// wing it keeps (the pilot, the pod, the harness and the chute stay home)
export const WING = Object.freeze({ wingM: SITE.sockM + POLARS.hang.spanM / 2 + 1.5, aheadM: 4, turnDeg: 25, pitchDeg: 22,
  keep: Object.freeze(['film', 'dacronLE', 'dacronTE', 'under', 'tube', 'carbon', 'fitting']) });
// the materials (sRGB; kind 0 plain, the gravel and its bank kind 10, the landmarks' packed granite sand: its grain between a and b): weathered decking in three tones, the joists' and posts' darker timber, the footings'
// concrete, the mast's galvanised steel, the sock's dyes, three paints, glass, black trim, tyres, alloy rims, lamp lenses, tail
// lamps, the bars, the bags' nylon, the gravel and its fill bank; the waiting wing's sail (the game's navy and cream, render/gliderLook.js DYE) and
// its tubes, fittings and carbon
export const LAUNCH_LOOK = Object.freeze(Object.fromEntries(Object.entries({
  timberA: [0x8a6a4a, 0.9], timberB: [0x7a5d42, 0.9], timberC: [0x96785a, 0.9], timberDark: [0x5a4430, 0.9], concrete: [0x9a968c, 0.95],
  steel: [0x8e9296, 0.4], sockOrange: [0xe2672a, 0.8], sockWhite: [0xe6e1d6, 0.8],
  paintA: [0xa8acae, 0.45], paintB: [0x1f2c40, 0.3], paintC: [0x7c8672, 0.4], glass: [0x15191e, 0.08], trim: [0x1d1e20, 0.75],
  tyre: [0x161618, 0.85], rim: [0x6c6f72, 0.4], lamp: [0xc6c9c6, 0.15], tail: [0x7a1c18, 0.3], rack: [0x1a1a1c, 0.5], bag: [0x2b2c2e, 0.8],
  pack: [0x3a4a5e, 0.8], gravel: [0x7a6e5c, 1, 10, 0x5a5142], fill: [0x6a5f4c, 1, 10, 0x4a4234],
  wingNavy: [0x1c2340, 0.7], wingCream: [0xbcb5a3, 0.6], tube: [0x6b6e72, 0.45], fitting: [0x3a3c40, 0.5], carbon: [0x1e1f22, 0.5],
}).map(([k, [a, rough, kind = 0, b = a]]) => [k, Object.freeze({ kind, a, b, rough, double: k.startsWith('wing') || k.startsWith('sock') })])));
// the launch.glb material names (the slots readModel files each triangle under), in a fixed order
export const LAUNCH_SLOTS = Object.freeze(Object.fromEntries(Object.keys(LAUNCH_LOOK).map((k, i) => [k, i])));
const SLOT_NAME = Object.keys(LAUNCH_LOOK);
const VF = 10;   // readModel's floats a vertex: position, normal, slot, u, c, ambient occlusion

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u);
};
export function carParkOf(r, height) {
  const yaw = r.roadDeg * DEG, along = [Math.sin(yaw), -Math.cos(yaw)], across = [Math.cos(yaw), Math.sin(yaw)], toRamp = [r.at[0] - r.road[0], r.at[1] - r.road[1]], l = Math.hypot(...toRamp) || 1;
  const f = [Math.sin(r.facingDeg * DEG), -Math.cos(r.facingDeg * DEG)], a = r.at, b = [a[0] - f[0] * HILL.backM, a[1] - f[1] * HILL.backM], [hl, hw] = SITE.parkHalf;
  const clear = (x, z) => {
    for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) {
      if (segDist([x + along[0] * u * hl + across[0] * v * hw, z + along[1] * u * hl + across[1] * v * hw], a, b) < SITE.backHalfM) return false;
    }
    return true;
  };
  // on the road's bench: of the places clear of the line, the one whose ground lies nearest a plane level across it and graded along
  // it (the terrain carries the road's cut and fill only roughly), a little nearer the road's own point the better
  let best = null, bs = Infinity;
  for (let k = SITE.parkIn[0]; k <= SITE.parkIn[1]; k++) for (let m = -SITE.slideM; m <= SITE.slideM; m += 2) {
    const x = r.road[0] + (toRamp[0] / l) * k + along[0] * m, z = r.road[1] + (toRamp[1] / l) * k + along[1] * m;
    if (!clear(x, z)) continue;
    const h = (u, v) => height(x + along[0] * u + across[0] * v, z + along[1] * u + across[1] * v), g = (h(hl - 1, 0) - h(1 - hl, 0)) / (2 * hl - 2), h0 = h(0, 0);
    let lo = Infinity, hi = -Infinity;
    for (let u = -hl; u <= hl; u += 1.5) for (let v = -hw; v <= hw; v += hw / 2) { const d = h(u, v) - h0 - g * u; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const score = hi - lo + Math.max(0, Math.abs(g) - SITE.grade) * 2 * hl + 0.02 * (Math.abs(m) + Math.abs(k));
    if (score < bs) { bs = score; best = { x, z, yaw }; }
  }
  if (!best) throw new Error(`launch ${r.id}: no car park clear of the ramp's back`);
  return best;
}

// a placement: a piece's frame (x right, y up, z aft: its nose at −z) in the world, turned yaw about y (its nose to [sin, −cos]) after
// pitch about x (its nose down) and scaled along its own axes
function place(x, y, z, yaw, { pitch = 0, scale = [1, 1, 1] } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // the piece's axes in the world: x → (c, 0, s); y → pitched (0, cp, −sp) then turned; z → (0, sp, cp) turned
  const ex = [c, 0, s], ey = [s * sp, cp, -c * sp], ez = [-s * cp, sp, c * cp];
  return { o: [x, y, z], ex: ex.map((v) => v * scale[0]), ey: ey.map((v) => v * scale[1]), ez: ez.map((v) => v * scale[2]) };
}
// a beam piece (its length along x, 0 to 1 m) laid from a to b, its depth (y) kept upright
function beam(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), ex = d.map((v) => v / len);
  let ez = [ex[2], 0, -ex[0]]; const lz = Math.hypot(...ez) || 1; ez = ez.map((v) => v / lz);
  const ey = [ez[1] * ex[2] - ez[2] * ex[1], ez[2] * ex[0] - ez[0] * ex[2], ez[0] * ex[1] - ez[1] * ex[0]];
  return { o: a, ex: ex.map((v) => v * len), ey, ez };
}
const at = (T, p) => [T.o[0] + T.ex[0] * p[0] + T.ey[0] * p[1] + T.ez[0] * p[2], T.o[1] + T.ex[1] * p[0] + T.ey[1] * p[1] + T.ez[1] * p[2], T.o[2] + T.ex[2] * p[0] + T.ey[2] * p[1] + T.ez[2] * p[2]];
// a normal through the placement (the axes' inverse transpose: a scaled axis divides)
const nrmAt = (T, n) => {
  const q = [0, 1, 2].map((k) => T.ex[k] * n[0] / (T.ex[0] ** 2 + T.ex[1] ** 2 + T.ex[2] ** 2) + T.ey[k] * n[1] / (T.ey[0] ** 2 + T.ey[1] ** 2 + T.ey[2] ** 2) + T.ez[k] * n[2] / (T.ez[0] ** 2 + T.ez[1] ** 2 + T.ez[2] ** 2));
  const l = Math.hypot(...q) || 1; return q.map((v) => v / l);
};

// where each piece of each ramp stands
export function launchPlan(ramps, height) {
  const ground = (x, z) => Math.max(0, height(x, z)), tilt = HILL.deckDeg * DEG, out = [];
  for (const r of ramps) {
    const yaw = r.facingDeg * DEG, f = [Math.sin(yaw), -Math.cos(yaw)], s = [Math.cos(yaw), Math.sin(yaw)], top = ground(r.at[0], r.at[1]);
    const deck = place(r.at[0], top, r.at[1], yaw);   // the model's deck falls HILL.deckDeg from its top already
    // the posts: a pair every POST.every m down the deck under the outer joists, from the footing to the joists' underside
    const posts = [], braces = [];
    const under = DECK.thickM + DECK.joist[1];
    for (let a = POST.every; a <= HILL.rampM / Math.cos(tilt) + 1e-6; a += POST.every) {   // a: m down the deck's slope
      const pair = [];
      for (const side of [-1, 1]) {
        const xo = DECK.joists[side < 0 ? 0 : 2], x = r.at[0] + f[0] * a * Math.cos(tilt) + s[0] * xo, z = r.at[1] + f[1] * a * Math.cos(tilt) + s[1] * xo;
        const yTop = top - a * Math.sin(tilt) - under / Math.cos(tilt), g = ground(x, z);
        if (yTop - g > 0.15) { posts.push({ x, z, g, h: yTop - g, yaw }); pair.push([x, g, z, yTop]); }
      }
      if (pair.length === 2 && Math.min(pair[0][3] - pair[0][1], pair[1][3] - pair[1][1]) > POST.braceM) {
        const [L, R] = pair, lo = 0.25;
        braces.push([[L[0], L[3] - 0.1, L[2]], [R[0], R[1] + lo, R[2]]], [[R[0], R[3] - 0.1, R[2]], [L[0], L[1] + lo, L[2]]]);
      }
    }
    const sx = r.at[0] - s[0] * SITE.sockM, sz = r.at[1] - s[1] * SITE.sockM, sock = { x: sx, z: sz, y: ground(sx, sz) };
    const wx = r.at[0] + s[0] * WING.wingM + f[0] * WING.aheadM, wz = r.at[1] + s[1] * WING.wingM + f[1] * WING.aheadM;
    const wing = { x: wx, z: wz, y: ground(wx, wz), yaw: yaw + WING.turnDeg * DEG, pitch: WING.pitchDeg * DEG };
    // the pull-out graded as a road's is: level across, along the road at the ground's own grade (at most SITE.grade), as high as the
    // ground under its cars' places so no wheel is buried; the cars parked along it, each on its four wheels on that plane
    const park = carParkOf(r, ground), along = [Math.sin(park.yaw), -Math.cos(park.yaw)], across = [Math.cos(park.yaw), Math.sin(park.yaw)];
    const g = Math.max(-SITE.grade, Math.min(SITE.grade, (ground(park.x + along[0] * 8, park.z + along[1] * 8) - ground(park.x - along[0] * 8, park.z - along[1] * 8)) / 16));
    let y0 = -Infinity;
    for (const [, m] of SITE.cars) for (let u = -2.4; u <= 2.4; u += 0.4) for (const v of [-1, -0.5, 0, 0.5, 1]) {
      y0 = Math.max(y0, ground(park.x + along[0] * (m + u) + across[0] * v, park.z + along[1] * (m + u) + across[1] * v) - g * (m + u));
    }
    park.plane = { y0, g };
    const cars = SITE.cars.map(([id, m]) => ({ id, x: park.x + along[0] * m, z: park.z + along[1] * m, y: y0 + g * m, yaw: park.yaw, pitch: -Math.atan(g) }));
    out.push({ ramp: r, deck, posts, braces, sock, wing, park, cars });
  }
  return out;
}

// the landmarks' parts: one a material, its vertices' ambient occlusion beside them
function partsSet() {
  const by = new Map();
  const part = (name) => { if (!by.has(name)) by.set(name, { who: 'launch', fine: true, ...LAUNCH_LOOK[name], pos: [], nrm: [], idx: [], ao: [] }); return by.get(name); };
  // a piece's triangles (readModel's flat vertices) through a placement, each corner shared by every triangle that repeats it (the
  // same point, normal and occlusion in the same material); name(slot, verts, i) picks each triangle's material
  const put = (verts, T, name = (k) => SLOT_NAME[k], lift = 0) => {
    const seen = new Map();
    for (let i = 0; i < verts.length; i += 3 * VF) {
      const nm = name(verts[i + 6], verts, i), p = part(nm);
      for (let q = 0; q < 3; q++) {
        const o = i + q * VF, key = `${nm}|${verts[o]}|${verts[o + 1]}|${verts[o + 2]}|${verts[o + 3]}|${verts[o + 4]}|${verts[o + 5]}|${verts[o + 9]}`;
        let v = seen.get(key);
        if (v == null) {
          const w = at(T, [verts[o], verts[o + 1], verts[o + 2]]);
          v = p.pos.length / 3; seen.set(key, v);
          p.pos.push(w[0], w[1] + lift, w[2]); p.nrm.push(...nrmAt(T, [verts[o + 3], verts[o + 4], verts[o + 5]])); p.ao.push(verts[o + 9]);
        }
        p.idx.push(v);
      }
    }
  };
  return { put, part, list: () => [...by.values()] };
}

// the waiting wing: the flown wing's near level less its pilot, its sail in the game's colours (the leading edge's Dacron and the tip
// panels navy, the rest cream), stood on its basetube on the ground and lifted where a cross slope would bury a tip
const WING_KEEP = new Set(WING.keep.map((k) => SLOT[k]));
function wingTris(near) {
  const out = [];
  for (let i = 0; i < near.length; i += 3 * VF) if (WING_KEEP.has(near[i + 6])) for (let k = 0; k < 3 * VF; k++) out.push(near[i + k]);
  return out;
}
const wingSlot = (k, v, i) => {
  if (k === SLOT.dacronLE) return 'wingNavy';
  if (k === SLOT.film || k === SLOT.dacronTE) {   // the top: the leading edge's Dacron and the tip panels navy (PANELS), by the triangle's first corner
    const u = Math.abs(v[i + 7]), c = v[i + 8];
    return u > PANELS.tipS || c < PANELS.le0 - PANELS.leTip * u ? 'wingNavy' : 'wingCream';
  }
  if (k === SLOT.under) return 'wingCream';
  return k === SLOT.tube ? 'tube' : k === SLOT.carbon ? 'carbon' : 'fitting';
};

export const fieldSocks = () => AIRFIELD.socks.map(([along, across]) => onRunway(along, across));

export function launchParts(models, height, ramps, masts = []) {
  const ground = (x, z) => Math.max(0, height(x, z)), L = models.launch, set = partsSet(), socks = [];
  const wing = wingTris(models.hang.near);
  for (const P of launchPlan(ramps, height)) {
    set.put(L.ramp, P.deck);
    for (const p of P.posts) {
      set.put(L.post, place(p.x, p.g, p.z, p.yaw, { scale: [1, p.h, 1] }));
      set.put(L.footing, place(p.x, p.g, p.z, p.yaw));
    }
    for (const [a, b] of P.braces) set.put(L.beam, beam(a, b));
    set.put(L.pole, place(P.sock.x, P.sock.y, P.sock.z, 0));
    socks.push({ x: P.sock.x, y: P.sock.y + SOCK.poleH, z: P.sock.z });
    // the wing: lowered onto the ground until its lowest point (the basetube, or a tip on a cross slope) rests on it
    const W = P.wing, T = place(W.x, 0, W.z, W.yaw, { pitch: W.pitch });
    let lift = -Infinity;
    for (let i = 0; i < wing.length; i += VF * 7) { const w = at(T, [wing[i], wing[i + 1], wing[i + 2]]); lift = Math.max(lift, ground(w[0], w[2]) + 0.03 - w[1]); }
    set.put(wing, T, wingSlot, lift);
    // the cars on the pull-out's plane, each on its four wheels (their bottoms at y 0)
    for (const c of P.cars) set.put(L[c.id], place(c.x, c.y, c.z, c.yaw, { pitch: c.pitch }));
    parkGravel(set, P, ground);
  }
  for (const [x, z] of masts) { const y = ground(x, z); set.put(L.pole, place(x, y, z, 0)); socks.push({ x, y: y + SOCK.poleH, z }); }
  return { parts: set.list(), socks };
}

// the pull-out's gravel: a grid along the road on its graded plane, or on the ground where the ground stands over it (the cut's bank),
// darkened (its ambient occlusion) under and round each car: an inner core under the body, falling off over CAR_AO.fall m past it;
// where the plane stands over the ground, a fill bank from its edge down to the ground at FILL_SLOPE (m out a m down), at most FILL_MAX m out
const CAR_AO = Object.freeze({ core: 0.42, halfL: 2.3, halfW: 0.95, fall: 0.9, step: 0.5 });
const FILL_SLOPE = 1.4, FILL_MAX = 4;
function parkGravel(set, P, ground) {
  const p = set.part('gravel'), { x: cx, z: cz, yaw, plane } = P.park, [hl, hw] = SITE.parkHalf, f = [Math.sin(yaw), -Math.cos(yaw)], sd = [Math.cos(yaw), Math.sin(yaw)];
  const n = Math.round(2 * hl / CAR_AO.step), m = Math.round(2 * hw / CAR_AO.step), base = p.pos.length / 3;
  const top = (a, b) => { const x = cx + f[0] * a + sd[0] * b, z = cz + f[1] * a + sd[1] * b; return [x, Math.max(plane.y0 + plane.g * a, ground(x, z) + 0.05), z]; };
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = (2 * i / n - 1) * hl, b = (2 * j / m - 1) * hw, [x, y, z] = top(a, b);
    const e = 1, gx = (top(a + e, b)[1] - top(a - e, b)[1]) / (2 * e), gz = (top(a, b + e)[1] - top(a, b - e)[1]) / (2 * e);
    const nx = -(gx * f[0] + gz * sd[0]), nz = -(gx * f[1] + gz * sd[1]), l = Math.hypot(nx, 1, nz);
    let ao = 1;
    for (const c of P.cars) {
      const dx = x - c.x, dz = z - c.z, cf = [Math.sin(c.yaw), -Math.cos(c.yaw)], u = Math.abs(dx * cf[0] + dz * cf[1]) - CAR_AO.halfL, v = Math.abs(dx * cf[1] - dz * cf[0]) - CAR_AO.halfW;
      ao = Math.min(ao, CAR_AO.core + (1 - CAR_AO.core) * smooth(0, CAR_AO.fall, Math.hypot(Math.max(u, 0), Math.max(v, 0))));
    }
    p.pos.push(x, y, z); p.nrm.push(nx / l, 1 / l, nz / l); p.ao.push(ao);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; p.idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  // the fill bank round the edge: each edge point out along its outward direction to where the ground meets the bank's slope
  const fill = set.part('fill'), ring = [];
  for (let i = 0; i <= n; i++) ring.push([(2 * i / n - 1) * hl, -hw, 0, -1]);
  for (let j = 0; j <= m; j++) ring.push([hl, (2 * j / m - 1) * hw, 1, 0]);
  for (let i = n; i >= 0; i--) ring.push([(2 * i / n - 1) * hl, hw, 0, 1]);
  for (let j = m; j >= 0; j--) ring.push([-hl, (2 * j / m - 1) * hw, -1, 0]);
  const fb = fill.pos.length / 3;
  for (const [a, b, oa, ob] of ring) {
    const [x, y, z] = top(a, b), o = [f[0] * oa + sd[0] * ob, f[1] * oa + sd[1] * ob];
    let d = 0; while (d < FILL_MAX && y - d / FILL_SLOPE > ground(x + o[0] * d, z + o[1] * d)) d += 0.25;
    const x1 = x + o[0] * d, z1 = z + o[1] * d, l = Math.hypot(1, FILL_SLOPE);
    fill.pos.push(x, y, z, x1, Math.min(y, ground(x1, z1) + 0.02), z1);
    for (let k = 0; k < 2; k++) fill.nrm.push(o[0] * 1 / l, FILL_SLOPE / l, o[1] * 1 / l);
    fill.ao.push(0.9, 1);
  }
  for (let k = 0; k < ring.length - 1; k++) { const q = fb + 2 * k; fill.idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); }
}

// a sock in the wind: downwind (the air's travel) and how full: limp under limpMs, standing out level from fullMs
export function sockFlight(w, out = { fx: 0, fz: -1, fill: 0 }) {
  const sp = Math.hypot(w.vx, w.vz);
  if (sp > 1e-3) { out.fx = w.vx / sp; out.fz = w.vz / sp; }
  out.fill = smooth(SOCK.limpMs, SOCK.fullMs, sp);
  return out;
}
// the sock's own vertices (its rest frame: the swivel at the origin, the cloth flown toward −z from the hoop at armM): the hoop and
// its arm turned downwind; the cloth's axis from the hoop bent down along its first bendS of length by the droop a calm gives
// (none when full), its slack rings narrowed toward the tail, a flutter across it growing to the tail
//   rest: { pos, nrm, cloth: 1 a cloth vertex, 0 the hoop's steel }, top: the swivel in the world; out: positions, then normals
export function sockPose(rest, top, fl, t, out) {
  const S = SOCK, droop = S.droopDeg * DEG * (1 - fl.fill), fx = fl.fx, fz = fl.fz, sx = -fz, sz = fx;   // side: downwind turned right
  const P = rest.pos, N = rest.nrm, n = P.length / 3, amp = S.flutter[0] * (0.3 + fl.fill), bend = S.bendS * S.L;
  for (let i = 0; i < n; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], o = 3 * i;
    let a = 0, cx = -z, cy = 0, ux = x, uy = y;
    if (rest.cloth[i]) {
      // the axis: level out of the hoop, then turning down evenly over bendS of the cloth, straight past it
      const d = Math.max(0, -z - S.armM), s = d / S.L, d1 = Math.min(d, bend), d2 = d - d1, k = droop / bend;
      a = k * d1;
      cx = S.armM + (k > 1e-6 ? Math.sin(a) / k : d1) + d2 * Math.cos(a); cy = -(k > 1e-6 ? (1 - Math.cos(a)) / k : 0) - d2 * Math.sin(a);
      const slack = 1 - (1 - S.slack) * (1 - fl.fill) * smooth(0.15, 0.85, s);
      ux = x * slack + amp * s ** 1.5 * Math.sin(2 * Math.PI * (s * 1.1 - S.flutter[1] * t * (2 + 6 * fl.fill)));
      uy = y * slack;
    }
    // the frame at the axis: forward (downwind, pitched down a), the level side, up
    const ca = Math.cos(a), sa = Math.sin(a), F = [fx * ca, -sa, fz * ca], U = [fx * sa, ca, fz * sa];
    out[o] = top[0] + fx * cx + sx * ux + U[0] * uy; out[o + 1] = top[1] + cy + U[1] * uy; out[o + 2] = top[2] + fz * cx + sz * ux + U[2] * uy;
    const nx = N[o], ny = N[o + 1], nz = N[o + 2];
    out[3 * n + o] = sx * nx + U[0] * ny - F[0] * nz; out[3 * n + o + 1] = U[1] * ny - F[1] * nz; out[3 * n + o + 2] = sz * nx + U[2] * ny - F[2] * nz;
  }
  return out;
}

// the props added to the landmarks (static: the ramps, posts, masts, wings, cars, gravel) and the socks' cloth as a live set, flown
// each frame from the wind at the swivel (eased over SOCK.tauS); a sock's set: a part a material, its vertices the rest's in order
export const launchModels = () => ({ launch: readModel(craftBytes('launch'), 'launch', LAUNCH_SLOTS).groups, hang: readModel(craftBytes('hang'), 'hang', SLOT).groups });
export function createLaunchProps({ landmarks, height, ramps, wind, models = launchModels(), masts = fieldSocks() }) {
  const { parts, socks } = launchParts(models, height, ramps, masts);
  const stats = { props: landmarks.addParts(parts, { key: 'launch' }), socks: socks.length, samples: 0 };
  const src = models.launch.sock, nv = src.length / VF, rest = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), cloth: new Uint8Array(nv) };
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) { rest.pos[3 * i + k] = src[i * VF + k]; rest.nrm[3 * i + k] = src[i * VF + 3 + k]; }
    rest.cloth[i] = SLOT_NAME[src[i * VF + 6]].startsWith('sock') ? 1 : 0;
  }
  const order = [...new Set(Array.from({ length: nv }, (_, i) => SLOT_NAME[src[i * VF + 6]]))];
  const flights = socks.map(() => ({ fx: 0, fz: -1, fill: 0, has: false })), target = { fx: 0, fz: -1, fill: 0 }, pose = new Float32Array(nv * 6);
  const live = [], map = [];
  for (const top of socks) {
    sockPose(rest, [top.x, top.y, top.z], flights[0], 0, pose);
    for (const name of order) {
      const p = { who: 'launch', ...LAUNCH_LOOK[name], pos: [], nrm: [], idx: [], ao: [] };
      for (let i = 0; i < nv; i++) if (SLOT_NAME[src[i * VF + 6]] === name) {
        p.idx.push(p.pos.length / 3); map.push(i);
        p.pos.push(pose[3 * i], pose[3 * i + 1], pose[3 * i + 2]); p.nrm.push(pose[3 * nv + 3 * i], pose[3 * nv + 3 * i + 1], pose[3 * nv + 3 * i + 2]); p.ao.push(src[i * VF + 9]);
      }
      live.push(p);
    }
  }
  const sockSet = landmarks.addParts(live, { key: 'socks', live: true });
  const per = map.length / socks.length;
  // The cloth does not cast into other views. Enclose its full swing plus slack and flutter.
  const reach = SOCK.armM + SOCK.L + SOCK.r0 + 0.5;
  const planes = new Float64Array(20), visible = new Uint8Array(socks.length);
  const tops = socks.map(({ x, y, z }) => [x, y, z]);
  let last = null;
  return {
    stats,
    // t: the wind's clock (s): each sock's flight eased toward the local wind at its swivel, its cloth written
    update(t, viewProj) {
      const dt = last == null ? 1 : Math.min(1, Math.max(0, t - last)); last = t;
      const e = 1 - Math.exp(-dt / SOCK.tauS);
      if (viewProj) frustumPlanes(viewProj, planes);
      let any = false;
      for (let k = 0; k < socks.length; k++) {
        const top = socks[k];
        const fl = flights[k];
        sockFlight(wind.sample(top.x, top.z, t), target); stats.samples++;
        if (!fl.has) { Object.assign(fl, target); fl.has = true; } else {
          const x = fl.fx + (target.fx - fl.fx) * e, z = fl.fz + (target.fz - fl.fz) * e, l = Math.hypot(x, z) || 1;
          fl.fx = x / l; fl.fz = z / l; fl.fill += (target.fill - fl.fill) * e;
        }
        const { x, y, z } = top;
        visible[k] = !viewProj || boxInFrustum(planes, x - reach, y - reach, z - reach, x + reach, y + reach, z + reach);
        if (visible[k]) any = true;
      }
      // Keep the wind history even behind the camera. Rebuild before the first visible draw.
      if (!any) return;
      sockSet.write((V, floats) => {
        for (let k = 0; k < socks.length; k++) {
          if (!visible[k]) continue;
          sockPose(rest, tops[k], flights[k], t, pose);
          for (let j = 0; j < per; j++) {
            const i = map[k * per + j], o = (k * per + j) * floats;
            V[o] = pose[3 * i]; V[o + 1] = pose[3 * i + 1]; V[o + 2] = pose[3 * i + 2];
            V[o + 3] = pose[3 * nv + 3 * i]; V[o + 4] = pose[3 * nv + 3 * i + 1]; V[o + 5] = pose[3 * nv + 3 * i + 2];
          }
        }
      });
    },
    flight: (k) => ({ ...flights[k] }),
  };
}
