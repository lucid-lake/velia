// The glider's hill launches as the landmarks draw them (tools/v2-landmarks-bake.mjs → v2/assets/towns/landmarks.json): for each ramp
// of a hill (the region rows' hills, v2/sim/hillLaunch.js), the timber deck down its slope, planked across, on its stringers and
// posts, a windsock beside its top clear of a hang glider's wing (a shore flag: an orange pennant flown from the local wind,
// render/landmarks.js), a hang glider set up and waiting beside the deck's top on the far side from the windsock (rigged on its
// control frame, nose into the wind, its sail navy at the leading edge and cream behind, as the game's wings are), and a gravel car
// park on the road above with three cars on their wheels, one with a hang glider's bag on its roof rack, one with a paraglider's pack
// in its open boot, one bare. The car park keeps off the ground behind the ramp's top (HILL.backM, SITE.backHalfM either
// side of its line), where the run's camera stands: it slides along the road, the nearer way, until it is clear. Plain boxes (the
// gravel laid on the ground as a grid), world-space triangles, the landmarks' plain material (kind 0); fine: a phone, which flies no
// glider, leaves them out.
//   launchParts(heightAt) → { parts, flags }   flags: the windsocks' sites in the bake's flag rows (the hills' and the airfield's)
//   carParkOf(ramp) → { x, z, yaw }   the gravel pull-out's centre and its yaw (along the road)
import { CURRENT_WATERS } from '../src/sim/waters/current.js';
import { gliderSitesOf } from '../v2/sim/regions.js';
import { HILL } from '../v2/sim/hillLaunch.js';
import { POLARS } from '../v2/sim/glider/polars.js';
import { AIRFIELD, onRunway } from '../v2/sim/glider/airfield.js';

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;
const DEG = Math.PI / 180;
// the site's layout (m): the windsock abeam of the deck's top, past half a hang glider's span and a margin; the car park's gravel (half
// sizes along and across the road) set in from the road toward the ramp, kept backHalfM off the line behind the ramp's top; the planks
export const SITE = Object.freeze({ sockM: POLARS.hang.spanM / 2 + 2.5, parkHalf: Object.freeze([9, 4]), parkInM: 7, backHalfM: 6, plankM: 0.45, gapM: 0.05,
  carsM: Object.freeze([-5.5, 0, 5.5]), wheel: Object.freeze({ r: 0.32, w: 0.11, at: Object.freeze([1.4, 0.78]) }) });
// the waiting wing (m): its centre wingM abeam of the deck's top on the side away from the windsock (its tip clear of the flown wing's
// and of the line behind the top) and backM behind it; the keel nose to tail, the tip's leading edge's sweep back from the nose and
// its chord, the sail's billow (its sag over the chord, most at the root), the tips' rise, the nose's pitch down (deg); the control
// frame: the keel's height over the ground at the hang point (hangM back from the nose), the base bar's half width and how far ahead
// of the hang point it stands; the leading edge's navy band (its share of the chord); the grid (chord, span)
export const WING = Object.freeze({ wingM: SITE.sockM + POLARS.hang.spanM / 2 + 1.5, backM: 3, keelM: POLARS.hang.lengthM + 0.4, sweepM: 2.2, tipChordM: 0.75,
  billowM: 0.16, tipRiseM: 0.35, pitchDeg: 6, hangM: 1.45, hangYM: 1.62, barHalfM: 0.7, barAheadM: 0.45, leBand: 0.32, grid: Object.freeze([6, 10]) });
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u);
};
export function carParkOf(r) {
  const yaw = r.roadDeg * DEG, along = [Math.sin(yaw), -Math.cos(yaw)], across = [Math.cos(yaw), Math.sin(yaw)], toRamp = [r.at[0] - r.road[0], r.at[1] - r.road[1]], l = Math.hypot(...toRamp) || 1;
  const f = [Math.sin(r.facingDeg * DEG), -Math.cos(r.facingDeg * DEG)], a = r.at, b = [a[0] - f[0] * HILL.backM, a[1] - f[1] * HILL.backM];
  const x0 = r.road[0] + (toRamp[0] / l) * SITE.parkInM, z0 = r.road[1] + (toRamp[1] / l) * SITE.parkInM, [hl, hw] = SITE.parkHalf;
  const clear = (x, z) => {
    for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) {
      if (segDist([x + along[0] * u * hl + across[0] * v * hw, z + along[1] * u * hl + across[1] * v * hw], a, b) < SITE.backHalfM) return false;
    }
    return true;
  };
  for (let k = 0; k <= 60; k++) for (const sgn of [1, -1]) { const x = x0 + along[0] * k * sgn, z = z0 + along[1] * k * sgn; if (clear(x, z)) return { x, z, yaw }; }
  throw new Error(`launch ${r.id}: no car park clear of the ramp's back`);
}
// the materials: weathered timber, its darker posts, the gravel, two car colours, glass, the bags' dark nylon
export const LAUNCH_LOOK = Object.freeze({
  deck: { kind: 0, a: 0x8c6c4c, rough: 0.9 }, post: { kind: 0, a: 0x5e4630, rough: 0.9 }, gravel: { kind: 0, a: 0x5a5244, rough: 1 },
  carA: { kind: 0, a: 0xd9dad6, rough: 0.35 }, carB: { kind: 0, a: 0x2e3b4c, rough: 0.35 }, glass: { kind: 0, a: 0x1b2026, rough: 0.15 },
  bag: { kind: 0, a: 0x2a2a2c, rough: 0.8 }, rack: { kind: 0, a: 0x18181a, rough: 0.6 }, carC: { kind: 0, a: 0x8f8a80, rough: 0.4 },
  tyre: { kind: 0, a: 0x141416, rough: 0.85 },
  sailLE: { kind: 0, a: 0x1c2340, rough: 0.7, double: true }, sailFilm: { kind: 0, a: 0xbcb4a2, rough: 0.6, double: true }, tube: { kind: 0, a: 0x6b6e72, rough: 0.45 },
  sock: Object.freeze({ h: 5, shape: 'pennant', col: 0xe0712c, L: 2.6, H: 0.8 }),
  // the airfield's: on a taller mast, a longer sock (its foot sunk sinkM, so the pole meets the ground the page's finer level draws)
  fieldSock: Object.freeze({ h: 6.4, shape: 'pennant', col: 0xe0712c, L: 3.4, H: 0.9, sinkM: 0.4 }),
});

export function launchParts(heightAt) {
  const L = LAUNCH_LOOK, parts = new Map(), flags = [];
  const ground = (x, z) => Math.max(0, heightAt(x, z));
  const part = (name) => { if (!parts.has(name)) parts.set(name, { who: 'launch', double: false, ...L[name], b: L[name].a, fine: true, pos: [], nrm: [], idx: [] }); return parts.get(name); };
  // a box: its centre's foot (x, y, z), its yaw (rad, its length along the heading), half sizes (along, across), its height; pitch
  // (rad) tips its length down ahead
  const box = (name, x, y, z, yaw, hl, hw, h, pitch = 0) => {
    const p = part(name), f = [Math.sin(yaw), -Math.cos(yaw)], s = [Math.cos(yaw), Math.sin(yaw)];
    const P = (a, b, c) => { const along = a * hl * Math.cos(pitch), drop = -a * hl * Math.sin(pitch); return [x + f[0] * along + s[0] * b * hw, y + drop + c * h, z + f[1] * along + s[1] * b * hw]; };
    const quad = (q, n) => { const base = p.pos.length / 3; for (const v of q) { p.pos.push(...v.map(r3)); p.nrm.push(...n.map(r4)); } p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); };
    const fn = [f[0] * Math.cos(pitch), Math.sin(pitch), f[1] * Math.cos(pitch)], up = [f[0] * Math.sin(pitch), Math.cos(pitch), f[1] * Math.sin(pitch)];
    quad([P(-1, -1, 1), P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1)], up);
    quad([P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)], fn);
    quad([P(-1, 1, 0), P(-1, -1, 0), P(-1, -1, 1), P(-1, 1, 1)], fn.map((v) => -v));
    quad([P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)], [s[0], 0, s[1]]);
    quad([P(1, -1, 0), P(-1, -1, 0), P(-1, -1, 1), P(1, -1, 1)], [-s[0], 0, -s[1]]);
  };
  // a patch laid on the ground: a grid hl × hw (half sizes, m) along yaw, each vertex lift m over the terrain
  const drape = (name, cx, cz, yaw, hl, hw, lift = 0.08, n = 8) => {
    const p = part(name), f = [Math.sin(yaw), -Math.cos(yaw)], sd = [Math.cos(yaw), Math.sin(yaw)], base = p.pos.length / 3, m = Math.max(2, Math.round(n * hw / hl));
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = (2 * i / n - 1) * hl, b = (2 * j / m - 1) * hw, x = cx + f[0] * a + sd[0] * b, z = cz + f[1] * a + sd[1] * b;
      const e = 1, gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz);
      p.pos.push(r3(x), r3(ground(x, z) + lift), r3(z)); p.nrm.push(r4(-gx / l), r4(1 / l), r4(-gz / l));
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; p.idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  };
  // a tube between two points (a thin square section, m)
  const tube = (name, a, b, hw) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), yaw = Math.atan2(d[0], -d[2]), pitch = -Math.asin(d[1] / len);
    box(name, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - hw, (a[2] + b[2]) / 2, yaw, len / 2, hw, 2 * hw, pitch);
  };
  // the wing set up and waiting: its sail a billowed grid each side of the keel (the leading edge's band navy), the keel, the leading
  // edges and the control frame's uprights and base bar standing it on the ground, the nose a little down into the wind
  const wing = (cx, cz, yaw) => {
    const W = WING, f = [Math.sin(yaw), -Math.cos(yaw)], sd = [Math.cos(yaw), Math.sin(yaw)], pitch = W.pitchDeg * DEG, half = POLARS.hang.spanM / 2;
    let g = ground(cx, cz) + W.hangYM;
    // a point in the wing's frame (a: m ahead of the hang point along the keel, b: m to the right, h: m up) to the world
    const P = (a, b, h) => [cx + f[0] * a * Math.cos(pitch) + sd[0] * b, g + h - a * Math.sin(pitch), cz + f[1] * a * Math.cos(pitch) + sd[1] * b];
    const nose = W.hangM, tail = W.hangM - W.keelM, [nu, nv] = W.grid;
    // on a cross slope the wing stands higher on its frame, so no tip, nose or tail meets the ground (its uprights reach down to it)
    let lift = 0;
    for (const [a, b] of [[nose, 0], [tail, 0], [nose - W.sweepM, half], [nose - W.sweepM, -half], [nose - W.sweepM - W.tipChordM, half], [nose - W.sweepM - W.tipChordM, -half], [0, half / 2], [0, -half / 2]]) {
      const q = P(a, b, -W.billowM); lift = Math.max(lift, ground(q[0], q[2]) + 0.15 - q[1]);
    }
    g += lift;
    for (const side of [-1, 1]) {
      const at = (u, v) => {   // u 0 the leading edge … 1 the trailing edge, v 0 the root … 1 the tip
        const le = nose - W.sweepM * v, te = tail + (nose - W.sweepM - W.tipChordM - tail) * v, a = le + (te - le) * u;
        return P(a, side * half * v, W.tipRiseM * v * v - W.billowM * Math.sin(Math.PI * u) * (1 - 0.7 * v));
      };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv, q = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
        const p = part((u0 + u1) / 2 < W.leBand ? 'sailLE' : 'sailFilm'), base = p.pos.length / 3;
        const e1 = q[1].map((c, k) => c - q[0][k]), e2 = q[3].map((c, k) => c - q[0][k]);
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const l = Math.hypot(...n) || 1; n = n.map((c) => c / l * Math.sign(n[1] || 1));
        for (const v of q) { p.pos.push(...v.map(r3)); p.nrm.push(...n.map(r4)); }
        p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      tube('tube', P(nose, 0, 0), P(nose - W.sweepM, side * half, W.tipRiseM), 0.025);   // the leading edge
      // the control frame: an upright from the hang point down to the base bar's end, ahead of it
      tube('tube', P(0, 0, -0.05), [...P(W.barAheadM, side * W.barHalfM, 0)].map((c, k) => (k === 1 ? ground(cx, cz) + 0.03 : c)), 0.018);
    }
    tube('tube', P(nose, 0, 0), P(tail, 0, 0), 0.03);   // the keel
    const bl = P(W.barAheadM, -W.barHalfM, 0), br = P(W.barAheadM, W.barHalfM, 0);
    bl[1] = br[1] = ground(cx, cz) + 0.03;
    tube('tube', bl, br, 0.018);   // the base bar on the ground
  };
  const car = (x, z, yaw, colour, roof) => {
    const y = ground(x, z), f = [Math.sin(yaw), -Math.cos(yaw)], sd = [Math.cos(yaw), Math.sin(yaw)], Wh = SITE.wheel;
    // on its four wheels (the body's floor over their axles)
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const wx = x + f[0] * a * Wh.at[0] + sd[0] * b * Wh.at[1], wz = z + f[1] * a * Wh.at[0] + sd[1] * b * Wh.at[1];
      box('tyre', wx, ground(wx, wz), wz, yaw, Wh.r, Wh.w, 2 * Wh.r);
    }
    box(colour, x, y + 0.3, z, yaw, 2.2, 0.88, 0.75);
    box('glass', x - f[0] * 0.3, y + 1.05, z - f[1] * 0.3, yaw, 1.2, 0.8, 0.45);
    box(colour, x - f[0] * 0.3, y + 1.5, z - f[1] * 0.3, yaw, 1.1, 0.78, 0.04);
    if (roof === 'hang') { box('rack', x - f[0] * 0.3, y + 1.54, z - f[1] * 0.3, yaw + Math.PI / 2, 0.04, 0.85, 0.06); box('bag', x - f[0] * 0.4, y + 1.6, z - f[1] * 0.4, yaw, 2.9, 0.14, 0.26); }
    else if (roof === 'para') box('bag', x - f[0] * 1.9, y + 0.9, z - f[1] * 1.9, yaw, 0.3, 0.35, 0.45);
  };
  for (const hill of gliderSitesOf(CURRENT_WATERS).hills) for (const r of hill.ramps) {
    const yaw = r.facingDeg * DEG, f = [Math.sin(yaw), -Math.cos(yaw)], s = [Math.cos(yaw), Math.sin(yaw)], top = ground(r.at[0], r.at[1]), tilt = HILL.deckDeg * DEG;
    // the deck: 3 m wide, from its top on the ground down its line, planked across with a finger's gap, on two stringers; posts every
    // 2.5 m down to the slope
    const mid = HILL.rampM / 2, n = Math.floor(HILL.rampM / (SITE.plankM + SITE.gapM)), step = HILL.rampM / n;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * step; box('deck', r.at[0] + f[0] * a, top - a * Math.tan(tilt) - 0.12, r.at[1] + f[1] * a, yaw, (step - SITE.gapM) / 2, 1.5, 0.06, tilt); }
    for (const side of [-1, 1]) box('post', r.at[0] + f[0] * mid + s[0] * side * 1.3, top - mid * Math.tan(tilt) - 0.32, r.at[1] + f[1] * mid + s[1] * side * 1.3, yaw, mid, 0.07, 0.2, tilt);
    for (let a = 2.5; a <= HILL.rampM; a += 2.5) for (const side of [-1, 1]) {
      const x = r.at[0] + f[0] * a + s[0] * side * 1.3, z = r.at[1] + f[1] * a + s[1] * side * 1.3, yTop = top - a * Math.tan(tilt) - 0.15, g = ground(x, z);
      if (yTop - g > 0.2) box('post', x, g - 0.3, z, yaw, 0.08, 0.08, yTop - g + 0.3);
    }
    // the windsock beside the deck's top, on the side away from the road's bend, clear of a hang glider's wing on the deck
    const sx = r.at[0] - s[0] * SITE.sockM, sz = r.at[1] - s[1] * SITE.sockM;
    flags.push({ name: `windsock-${hill.id}-${r.id}`, x: r3(sx), z: r3(sz), y: r3(ground(sx, sz)), ...L.sock, col: L.sock.col });
    // the car park: a gravel pull-out beside the road on the ramp's side, two cars nosed in
    const { x: px, z: pz, yaw: roadYaw } = carParkOf(r), along = [Math.sin(roadYaw), -Math.cos(roadYaw)];
    drape('gravel', px, pz, roadYaw, ...SITE.parkHalf);
    const nose = Math.atan2(r.at[0] - r.road[0], -(r.at[1] - r.road[1]));   // nosed in toward the ramp
    const [c0, c1, c2] = SITE.carsM;
    car(px + along[0] * c2, pz + along[1] * c2, nose, 'carA', 'hang');
    car(px + along[0] * c1, pz + along[1] * c1, nose, 'carC', null);
    car(px + along[0] * c0, pz + along[1] * c0, nose, 'carB', 'para');
    // the wing set up and waiting beside the deck's top, on the side away from the windsock, nose into the wind (down the ramp)
    wing(r.at[0] + s[0] * WING.wingM - f[0] * WING.backM, r.at[1] + s[1] * WING.wingM - f[1] * WING.backM, yaw);
  }
  // the airfield's windsocks (sim/glider/airfield.js AIRFIELD.socks): one by each threshold, on the open east side
  AIRFIELD.socks.forEach(([along, across], k) => {
    const [x, z] = onRunway(along, across), { sinkM, ...sock } = L.fieldSock;
    flags.push({ name: `windsock-airfield-${k ? 'north' : 'south'}`, x: r3(x), z: r3(z), y: r3(ground(x, z) - sinkM), ...sock });
  });
  return { parts: [...parts.values()], flags };
}
