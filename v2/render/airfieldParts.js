// Lake Tahoe Airport's gliding club, the mesh (sim/glider/airfield.js holds where each thing stands): the club's steel hangar (clad in
// ribbed sheet, a low gable roof, two of its four sliding doors run back to show the dark inside, a concrete apron), three closed glider
// trailers (rounded fibreglass and aluminium bodies on one axle, a drawbar on a jockey wheel), three sailplanes tied down on the grass
// (the game's own Blender airframe, render/craftModels.js: resting on the main wheel and the tail with one wingtip down, the canopy
// under a silver cover, a rope from each wing and the tail to its stake, a soft contact shadow on the grass under each) and the winch
// truck: for a winch launch at the far end of the runway the wind picks (its cab away from the field, the drum in its cage facing the
// gliders), else parked in the club's yard (AIRFIELD.truckPark: the runway and the taxiway stay clear for a landing). Lit by the
// landmarks' neutral plain (kind 6), in their pipeline (render/landmarks.js addParts); built in the air pack when a launch lines up on
// the runway, again only when the runway flips.
//   AIRFIELD_LOOK   each part's colour (sRGB), roughness and kind
//   airfieldParts({ line, height, glb, winch }) → { parts, stats: { verts, triangles } }   line: sim/glider/airfield.js lineup's;
//     height(x, z): the ground (m over the lake); glb: the sailplane's model (an ArrayBuffer); winch: a winch launch uses the runway
//     (the truck at line.winch), false: the truck parked in the yard
import { dressRamp, RAMP_LOOK } from './clubRamp.js';
import { AIRFIELD, onRunway } from '../sim/glider/airfield.js';
import { readModel } from './craftModels.js';
import { SLOT, VF } from './gliderMesh.js';
import { CONTACT } from './landmarks.js';

const DEG = Math.PI / 180;
const KIND = 6;   // the landmarks' neutral plain (render/landmarks.js litTea): a shaded wall in the sky's light reads grey, not blue
// the palette (sRGB): the hangar's weathered tan cladding, its galvanised roof and doors, the dark inside, the apron's concrete; the
// trailers' gelcoat and bare aluminium; the sailplanes' gelcoat, tyres and canopy covers; the winch truck's faded olive cab, its steel
// drum and cage; the ropes; the sailplanes' contact shadow (render/landmarks.js CONTACT: its darkness in rough)
export const AIRFIELD_LOOK = Object.freeze({
  ...RAMP_LOOK,
  clad: { a: 0x6f695e, rough: 0.75 }, rib: { a: 0x625d53, rough: 0.75 }, roof: { a: 0x434547, rough: 0.8 }, door: { a: 0x66655f, rough: 0.65 },
  inside: { a: 0x18191a, rough: 1 }, apron: { a: 0x6e6b65, rough: 0.95 }, plinth: { a: 0x5a5852, rough: 0.95 },
  trailerA: { a: 0xa9a59b, rough: 0.5 }, trailerB: { a: 0x8d908e, rough: 0.4 }, trailerC: { a: 0x9f9a8e, rough: 0.55 }, seam: { a: 0x45433e, rough: 0.6 },
  tyre: { a: 0x161617, rough: 0.85 }, steel: { a: 0x55585a, rough: 0.45 },
  gelcoat: { a: 0x8c8b87, rough: 0.5 }, cover: { a: 0x8f9393, rough: 0.75 }, frame: { a: 0x2a2b2d, rough: 0.6 }, rope: { a: 0x7a6a4e, rough: 0.9 },
  cab: { a: 0x5d6048, rough: 0.6 }, contact: { a: 0x000000, rough: 0.7, kind: CONTACT.kind },
  contactWing: { a: 0x000000, rough: 0.4, kind: CONTACT.kind }, glass: { a: 0x1b2026, rough: 0.15 }, drum: { a: 0x6e7072, rough: 0.4 }, cage: { a: 0x3a3c3e, rough: 0.6 },
});
const SAIL = Object.freeze({ [SLOT.sailWing]: 'gelcoat', [SLOT.sailBody]: 'gelcoat', [SLOT.sailTail]: 'gelcoat', [SLOT.tyre]: 'tyre', [SLOT.glass]: 'cover' });

export function airfieldParts({ line, height, glb, winch = true }) {
  const parts = new Map(), ground = (x, z) => Math.max(0, height(x, z));
  const part = (name) => { if (!parts.has(name)) parts.set(name, { who: 'airfield', kind: KIND, double: false, ...AIRFIELD_LOOK[name], b: AIRFIELD_LOOK[name].a, pos: [], nrm: [], idx: [], ...(AIRFIELD_LOOK[name].kind === CONTACT.kind ? { uv: [] } : {}) }); return parts.get(name); };
  const push = (p, v, n) => { p.pos.push(v[0], v[1], v[2]); p.nrm.push(n[0], n[1], n[2]); };
  const quad = (name, q, n) => { const p = part(name), b = p.pos.length / 3; for (const v of q) push(p, v, n); p.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  // a box: its foot's centre (x, y, z), its yaw (rad: its length along that heading), half sizes (along, across), its height
  const box = (name, x, y, z, yaw, hl, hw, h) => {
    const f = [Math.sin(yaw), 0, -Math.cos(yaw)], s = [Math.cos(yaw), 0, Math.sin(yaw)];
    const P = (a, b, c) => [x + f[0] * a * hl + s[0] * b * hw, y + c * h, z + f[2] * a * hl + s[2] * b * hw];
    quad(name, [P(-1, -1, 1), P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1)], [0, 1, 0]);
    quad(name, [P(1, -1, 0), P(1, 1, 0), P(1, 1, 1), P(1, -1, 1)], f);
    quad(name, [P(-1, 1, 0), P(-1, -1, 0), P(-1, -1, 1), P(-1, 1, 1)], f.map((v) => -v));
    quad(name, [P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)], s);
    quad(name, [P(1, -1, 0), P(-1, -1, 0), P(-1, -1, 1), P(1, -1, 1)], s.map((v) => -v));
  };
  // a cylinder between a and b of radius r, n sides, its ends capped
  const cyl = (name, a, b, r, n = 14) => {
    const ax = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), e1 = unit(Math.abs(ax[1]) < 0.9 ? cross(ax, [0, 1, 0]) : cross(ax, [1, 0, 0])), e2 = cross(ax, e1);
    const at = (c, k) => { const t = (2 * Math.PI * k) / n, d = [e1[0] * Math.cos(t) + e2[0] * Math.sin(t), e1[1] * Math.cos(t) + e2[1] * Math.sin(t), e1[2] * Math.cos(t) + e2[2] * Math.sin(t)]; return [[c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], d]; };
    for (let k = 0; k < n; k++) {
      const [p0, n0] = at(a, k), [p1, n1] = at(a, k + 1), [q1] = at(b, k + 1), [q0] = at(b, k), p = part(name), base = p.pos.length / 3;
      push(p, p0, n0); push(p, p1, n1); push(p, q1, n1); push(p, q0, n0); p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      quad(name, [a, a, p1, p0], ax.map((v) => -v)); quad(name, [b, b, q0, q1], ax);
    }
  };
  // a rope or a thin tube between two points (a square section)
  const tube = (name, a, b, hw) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = unit(cross(d, [0, 1, 0])), u = unit(cross(s, d));
    for (const [e, g] of [[s, u], [u, s.map((v) => -v)], [s.map((v) => -v), u.map((v) => -v)], [u.map((v) => -v), s]]) {
      const o = (p, k1, k2) => [p[0] + (e[0] * k1 + g[0] * k2) * hw, p[1] + (e[1] * k1 + g[1] * k2) * hw, p[2] + (e[2] * k1 + g[2] * k2) * hw];
      quad(name, [o(a, 1, -1), o(a, 1, 1), o(b, 1, 1), o(b, 1, -1)], e);
    }
  };
  // a slab laid on the ground: a grid hl × hw (half sizes) along yaw, lift m over the terrain
  const drape = (name, cx, cz, yaw, hl, hw, lift = 0.06, n = 8) => {
    const p = part(name), f = [Math.sin(yaw), -Math.cos(yaw)], sd = [Math.cos(yaw), Math.sin(yaw)], base = p.pos.length / 3, m = Math.max(2, Math.round((n * hw) / hl));
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = (2 * i / n - 1) * hl, b = (2 * j / m - 1) * hw, x = cx + f[0] * a + sd[0] * b, z = cz + f[1] * a + sd[1] * b;
      push(p, [x, ground(x, z) + lift, z], [0, 1, 0]); p.uv?.push(2 * i / n - 1, 2 * j / m - 1);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; p.idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  };
  const north = Math.atan2(...(() => { const a = onRunway(0), b = onRunway(1); return [b[0] - a[0], -(b[1] - a[1])]; })());   // runway 36's heading
  const east = north + Math.PI / 2;

  // ---- the hangar: its length along the runway, its doors on the east face ----
  {
    const H = AIRFIELD.hangar, [cx, cz] = onRunway(H.along, H.across), f = [Math.sin(north), -Math.cos(north)], s = [Math.cos(north), Math.sin(north)];
    const y0 = ground(cx, cz) - 0.3, hl = H.len / 2, hw = H.depth / 2;
    const W = (a, b, y) => [cx + f[0] * a + s[0] * b, y0 + y, cz + f[1] * a + s[1] * b];
    box('plinth', cx, y0, cz, north, hl + 0.15, hw + 0.15, 0.6);
    // the walls: west and the two gable ends whole; the east face over the doors' lintel
    quad('clad', [W(hl, -hw, 0), W(-hl, -hw, 0), W(-hl, -hw, H.eaveM), W(hl, -hw, H.eaveM)], [-s[0], 0, -s[1]]);
    for (const e of [1, -1]) {
      const n = [f[0] * e, 0, f[1] * e];
      quad('clad', [W(e * hl, -hw, 0), W(e * hl, hw, 0), W(e * hl, hw, H.eaveM), W(e * hl, -hw, H.eaveM)], n);
      quad('clad', [W(e * hl, -hw, H.eaveM), W(e * hl, hw, H.eaveM), W(e * hl, 0, H.ridgeM), W(e * hl, 0, H.ridgeM)], n);
    }
    const doorTop = H.eaveM - 1.1;
    quad('clad', [W(-hl, hw, doorTop), W(hl, hw, doorTop), W(hl, hw, H.eaveM), W(-hl, hw, H.eaveM)], [s[0], 0, s[1]]);
    // the ribs of the sheet, every metre, on the west wall and the gable ends
    for (let a = -hl + 0.5; a < hl; a += 1) { const p = W(a, -hw - 0.03, 0); box('rib', p[0], y0, p[2], north, 0.06, 0.04, H.eaveM); }
    for (const e of [1, -1]) for (let b = -hw + 0.5; b < hw; b += 1) { const p = W(e * (hl + 0.03), b, 0); box('rib', p[0], y0, p[2], east, 0.06, 0.04, H.eaveM + (H.ridgeM - H.eaveM) * (1 - Math.abs(b) / hw) - 0.1); }
    // the roof: two slabs from the eaves to the ridge, 0.4 m over every wall
    for (const e of [1, -1]) {
      const o = 0.4, slope = (H.ridgeM - H.eaveM) / hw, a0 = W(-hl - o, e * (hw + o), H.eaveM - o * slope), a1 = W(hl + o, e * (hw + o), H.eaveM - o * slope), r0 = W(-hl - o, 0, H.ridgeM), r1 = W(hl + o, 0, H.ridgeM);
      const n = unit(cross([a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], [r0[0] - a0[0], r0[1] - a0[1], r0[2] - a0[2]]));
      quad('roof', e > 0 ? [a0, a1, r1, r0] : [a1, a0, r0, r1], n[1] < 0 ? n.map((v) => -v) : n);
    }
    // the doors: four panels on two tracks; the north pair run back behind the south pair, so the north half stands open
    const pw = H.len / 4;
    const panel = (a, b) => { const p = W(a, b, 0); box('door', p[0], y0, p[2], north, pw / 2 - 0.05, 0.08, doorTop); for (let y = 1.2; y < doorTop; y += 1.2) { const q = W(a, b + 0.09, 0); box('rib', q[0], y0 + y, q[2], north, pw / 2 - 0.1, 0.02, 0.08); } };
    panel(-hl + pw * 0.5, hw + 0.1); panel(-hl + pw * 1.5, hw + 0.1); panel(-hl + pw * 0.5, hw + 0.3); panel(-hl + pw * 1.5, hw + 0.3);
    // the dark inside behind the open half: its floor, its back wall, its roof's underside
    quad('inside', [W(0, hw - 0.2, 0.62), W(hl, hw - 0.2, 0.62), W(hl, -hw + 0.2, 0.62), W(0, -hw + 0.2, 0.62)], [0, 1, 0]);
    quad('inside', [W(hl - 0.2, -hw + 0.2, 0), W(-0, -hw + 0.2, 0), W(-0, -hw + 0.2, H.eaveM), W(hl - 0.2, -hw + 0.2, H.eaveM)], [s[0], 0, s[1]]);
    quad('inside', [W(0, hw - 0.2, doorTop), W(hl, hw - 0.2, doorTop), W(hl, -hw + 0.2, H.eaveM), W(0, -hw + 0.2, H.eaveM)], [0, -1, 0]);
    quad('inside', [W(0, hw - 0.2, 0), W(0, -hw + 0.2, 0), W(0, -hw + 0.2, H.eaveM), W(0, hw - 0.2, H.eaveM)], [f[0], 0, f[1]]);
    quad('inside', [W(hl - 0.2, -hw + 0.2, 0), W(hl - 0.2, hw - 0.2, 0), W(hl - 0.2, hw - 0.2, H.eaveM), W(hl - 0.2, -hw + 0.2, H.eaveM)], [-f[0], 0, -f[1]]);
    // The apron is terrain paint, avoiding z-fighting with a separate slab.
  }

  // ---- the trailers: nose east, side by side north of the hangar ----
  AIRFIELD.trailers.forEach(([along, across], k) => {
    const [x, z] = onRunway(along, across), y = ground(x, z), L = 8.6, w = 0.86, h = 1.55, lift = 0.5, nose = 1.6, look = ['trailerA', 'trailerB', 'trailerC'][k % 3];
    const f = [Math.sin(east), -Math.cos(east)], s = [Math.cos(east), Math.sin(east)];
    // the section: upright sides to 0.55 of the height, a rounded roof over them (u across, v up); stations from the tail door to the
    // rounded nose, each narrower and a little lower
    const sec = [[-1, 0]]; for (let i = 0; i <= 12; i++) { const t = (Math.PI * i) / 12; sec.push([-Math.cos(t), 0.55 + 0.45 * Math.sin(t)]); } sec.push([1, 0]);
    const ring = (a, k2) => sec.map(([u, v]) => [x + f[0] * a + s[0] * u * w * k2, y + lift + h * v * (0.5 + 0.5 * k2), z + f[1] * a + s[1] * u * w * k2]);
    const st = [[-L / 2, 1], [L / 2 - nose, 1], [L / 2 - nose * 0.55, 0.93], [L / 2 - nose * 0.2, 0.72], [L / 2, 0.35]];
    const p = part(look), rings = st.map(([a, k2]) => ring(a, k2));
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i + 1 < sec.length; i++) {
      const q = [rings[r][i], rings[r][i + 1], rings[r + 1][i + 1], rings[r + 1][i]];
      let n = unit(cross([q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]]));
      const mid = [(q[0][0] + q[2][0]) / 2 - x, (q[0][1] + q[2][1]) / 2 - (y + lift + h * 0.3), (q[0][2] + q[2][2]) / 2 - z];   // outward: away from the body's middle
      if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = n.map((c) => -c);
      const b = p.pos.length / 3; for (const v of q) push(p, v, n); p.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    // the floor and the tail door (a fan over the first ring), its seam
    const r0 = rings[0], c0 = [x - f[0] * L / 2, y + lift + h * 0.4, z - f[1] * L / 2];
    for (let i = 0; i + 1 < sec.length; i++) quad(look, [c0, c0, r0[i + 1], r0[i]], [-f[0], 0, -f[1]]);
    box('seam', x - f[0] * (L / 2 + 0.01), y + lift + 0.05, z - f[1] * (L / 2 + 0.01), east, 0.02, w * 0.92, h * 0.9);
    // one axle under the middle, its two wheels and their guards; the drawbar to the jockey wheel at the hitch
    for (const e of [-1, 1]) {
      const c = [x + s[0] * e * (w + 0.12), y + 0.33, z + s[1] * e * (w + 0.12)];
      cyl('tyre', [c[0] - s[0] * 0.09, c[1], c[2] - s[1] * 0.09], [c[0] + s[0] * 0.09, c[1], c[2] + s[1] * 0.09], 0.33);
      box('steel', c[0], y + 0.72, c[2], east, 0.42, 0.12, 0.04);
    }
    const hitch = [x + f[0] * (L / 2 + 1.5), y + 0.42, z + f[1] * (L / 2 + 1.5)];
    for (const e of [-1, 1]) tube('steel', [x + f[0] * (L / 2 - 0.6) + s[0] * e * 0.6, y + lift, z + f[1] * (L / 2 - 0.6) + s[1] * e * 0.6], hitch, 0.035);
    tube('steel', hitch, [hitch[0], y + 0.1, hitch[2]], 0.03);
    cyl('tyre', [hitch[0] - s[0] * 0.04, y + 0.1, hitch[2] - s[1] * 0.04], [hitch[0] + s[0] * 0.04, y + 0.1, hitch[2] + s[1] * 0.04], 0.1, 10);
  });

  // ---- the sailplanes tied down: the airframe on its main wheel and its tail, one tip down, the canopy covered ----
  const { groups } = readModel(glb, 'sailplane', SLOT);
  const air = [...groups.near, ...groups.glass];
  // the resting attitude, found on the mesh: pitched about the main wheel's foot until the tail's lowest point meets the ground, then
  // rolled about the fuselage's foot line until the right tip does
  const foot = [0, -0.58, 0.05];
  // pitch th (nose up), then roll ph (right wing down), about the main wheel's foot; dir: a normal, turned alone
  const rot = (v, th, ph, dir = false) => {
    let x = v[0], y = v[1] - (dir ? 0 : foot[1]), z = v[2] - (dir ? 0 : foot[2]);
    [y, z] = [y * Math.cos(th) - z * Math.sin(th), y * Math.sin(th) + z * Math.cos(th)];
    [x, y] = [x * Math.cos(ph) + y * Math.sin(ph), -x * Math.sin(ph) + y * Math.cos(ph)];
    return [x, y, z];
  };
  const low = (pick, th, ph) => { let m = Infinity; for (let i = 0; i < air.length; i += VF) if (pick(air[i], air[i + 2])) m = Math.min(m, rot([air[i], air[i + 1], air[i + 2]], th, ph)[1]); return m; };
  const solve = (f) => { let a = 0, b = 20 * DEG; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } return (a + b) / 2; };
  const th = solve((t) => low((x, z) => z > 2.5, t, 0)), ph = solve((p) => low((x) => x > 5, th, p));
  // the airframe's plan for its contact shadow (the craft frame, m): the fuselage's ends, the wing's half span and its chord's middle
  const plan = { z0: Infinity, z1: -Infinity, span: 0, wz: 0, wn: 0 };
  for (let i = 0; i < air.length; i += VF) {
    const x = Math.abs(air[i]), z = air[i + 2];
    if (x < 0.4) { plan.z0 = Math.min(plan.z0, z); plan.z1 = Math.max(plan.z1, z); }
    if (x > 1.5 && air[i + 6] === SLOT.sailWing) { plan.span = Math.max(plan.span, x); plan.wz += z; plan.wn++; }
  }
  plan.wz /= Math.max(1, plan.wn);
  AIRFIELD.tied.forEach(([along, across], k) => {
    const [x, z] = onRunway(along, across), h = north + Math.PI + (k - 1) * 4 * DEG, c = Math.cos(h), sn = Math.sin(h), side = k % 2 ? -1 : 1, roll = side * ph;
    // the craft frame (x right, y up, z aft) to the world at heading h, its lowest point on the uneven ground (every other one rests on
    // its left tip: rolled the other way)
    let y = 0;
    const W = (v) => [x + v[0] * c - v[2] * sn, y + v[1], z + v[0] * sn + v[2] * c];
    let gap = Infinity;
    for (let j = 0; j < air.length; j += VF) { const q = W(rot([air[j], air[j + 1], air[j + 2]], th, roll)); gap = Math.min(gap, q[1] - ground(q[0], q[2])); }
    y = -gap;
    // the contact shadow on the grass: a soft patch under the fuselage, a fainter strip under the wing
    const on = (vz) => { const q = W([0, 0, vz]); return [q[0], q[2]]; };
    drape('contact', ...on((plan.z0 + plan.z1) / 2), h, (plan.z1 - plan.z0) / 2, 0.8, 0.05);
    drape('contactWing', ...on(plan.wz), h + Math.PI / 2, plan.span, 0.75, 0.05, 16);
    // the model's triangles share their corners (the GLB's are unindexed): one vertex a corner, kept per part
    const seen = new Map();
    for (let j = 0; j < air.length; j += VF) {
      const p = part(SAIL[air[j + 6]] ?? 'frame'), key = `${p.a} ${air.slice(j, j + 6).map((v) => v.toFixed(4)).join(' ')}`;
      let at = seen.get(key);
      if (at == null) {
        const n = rot([air[j + 3], air[j + 4], air[j + 5]], th, roll, true);
        at = p.pos.length / 3; seen.set(key, at); push(p, W(rot([air[j], air[j + 1], air[j + 2]], th, roll)), [n[0] * c - n[2] * sn, n[1], n[0] * sn + n[2] * c]);
      }
      p.idx.push(at);
    }
    // the ropes: each wing 4.5 m out and the tail to a stake 0.6 m outboard
    for (const [rx, rz] of [[4.5, 0.2], [-4.5, 0.2], [0, 4.1]]) {
      const a = W(rot([rx, 0.0, rz], th, roll)), g = W([rx + Math.sign(rx) * 0.6, 0, rz + (rx ? 0 : 0.6)]);
      g[1] = ground(g[0], g[2]) + 0.15; tube('rope', a, g, 0.008); tube('steel', [g[0], g[1] - 0.3, g[2]], [g[0], g[1] + 0.05, g[2]], 0.015);
    }
  });

  // ---- the winch truck: at the runway's far end, its cab away from the field, the drum at the back facing the gliders; with no winch
  // launch, in the club's yard ----
  {
    const [x, z] = winch ? line.winch : onRunway(...AIRFIELD.truckPark), y = ground(x, z), yaw = winch ? line.heading : Math.PI / 2, f = [Math.sin(yaw), -Math.cos(yaw)], s = [Math.cos(yaw), Math.sin(yaw)];
    const at = (a, b) => [x + f[0] * a + s[0] * b, z + f[1] * a + s[1] * b];
    // the chassis, the cab and its glass, the drum's cage over the back axles, the drum and the fairlead's rollers
    const ch = at(1.6, 0); box('steel', ch[0], y + 0.75, ch[1], yaw, 3.6, 1.1, 0.35);
    const cab = at(4.0, 0); box('cab', cab[0], y + 1.1, cab[1], yaw, 1.1, 1.2, 1.6); box('cab', ...at(4.95, 0).slice(0, 1), y + 0.9, at(4.95, 0)[1], yaw, 0.35, 1.2, 0.9);
    const gl = at(4.55, 0); box('glass', gl[0], y + 2.0, gl[1], yaw, 0.62, 1.22, 0.62);
    box('cab', cab[0], y + 2.68, cab[1], yaw, 1.12, 1.22, 0.06);
    const cg = at(0.4, 0); for (const e of [-1, 1]) for (const a of [-1.2, 1.2]) { const p = at(0.4 + a, e * 1.05); box('cage', p[0], y + 1.1, p[1], yaw, 0.06, 0.06, 1.7); }
    for (const e of [-1, 1]) { const p = at(0.4, e * 1.05); box('cage', p[0], y + 2.75, p[1], yaw, 1.26, 0.06, 0.08); }
    box('cage', cg[0], y + 2.75, cg[1], yaw + Math.PI / 2, 0.06, 1.26, 0.08);
    const d0 = at(-0.2, -0.85), d1 = at(-0.2, 0.85);
    cyl('drum', [d0[0], y + AIRFIELD.drumM, d0[1]], [d1[0], y + AIRFIELD.drumM, d1[1]], 0.55, 18);
    for (const e of [-1, 1]) { const p = at(-0.2, e * 0.9); cyl('steel', [p[0] - s[0] * 0.04, y + AIRFIELD.drumM, p[1] - s[1] * 0.04], [p[0] + s[0] * 0.04, y + AIRFIELD.drumM, p[1] + s[1] * 0.04], 0.75, 18); }
    const fl = at(-1.9, 0); box('cage', fl[0], y + 1.2, fl[1], yaw, 0.15, 0.35, 0.6);
    // six wheels: the front axle under the cab, two at the back under the cage
    for (const a of [4.2, 0.9, -0.5]) for (const e of [-1, 1]) {
      const p = at(a, e * 1.05);
      cyl('tyre', [p[0] - s[0] * 0.17, y + 0.5, p[1] - s[1] * 0.17], [p[0] + s[0] * 0.17, y + 0.5, p[1] + s[1] * 0.17], 0.5, 14);
    }
  }
  dressRamp({ ground, north, quad, tube, box, cyl, drape, cross, unit });
  const out = [...parts.values()];
  return { parts: out, stats: { verts: out.reduce((n, p) => n + p.pos.length / 3, 0), triangles: out.reduce((n, p) => n + p.idx.length / 3, 0) } };
}
