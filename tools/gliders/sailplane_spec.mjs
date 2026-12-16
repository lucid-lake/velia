// The sailplane's spec for Blender (tools/gliders/build_sailplane.py): the airframe's surfaces that the game's own figures define
// (v2/render/sailplaneMesh.js: the wing's sections, the fuselage's, the root fairing, the tail's, the canopy, the instrument pod, the
// seat) sampled as point grids at each level of detail, and the numbers of the parts Blender models itself (the winglets, the gear and
// its doors, the canopy's frame, the cockpit's hardware). Blender builds the meshes from these, so the drawn skin and the figures the
// shaders, the camera and the tests read are one shape.
//   sailplaneSpec() → { consts, patches: [{ name, lod, slot, nu, nv, pts, uc, mirror, flip, weld, part, pivot, axis }], cockpit: [the
//     cockpit model's patches, the same form] }
//     pts: (nv + 1) rows of (nu + 1) points [x, y, z] (the game's frame: x starboard, y up, z aft, m); uc: the same grid's [u, c]
//     (render/glider.js reads them: the wing's span and chord, the codes); a quad (i, j) faces cross(dv, du) (flip: the other way);
//     mirror: also drawn mirrored to port (x and u negated); weld: its coincident points joined (a closed ring's seam); part: the moving
//     part's name, its pivot and axis (the GLB node's origin and extras)
import { WING, BODY, CANOPY, TAIL, WHEELS, SEAT, SEAT_BACK, COMPASS, SILL, KNOBS, KNOB_SHAPE, KNOB_CODE, PEDALS, SPOILER, WINGLET, DOOR, PANEL_POD, YAW_STRING,
  wingAt, bodyAt, bulgeAt, filletAt, podAt, seatPt } from '../../v2/render/sailplaneMesh.js';
import { SLOT } from '../../v2/render/gliderMesh.js';
import { SAIL_AIL, SAIL_GEAR } from '../../v2/render/glider.js';

const lerp = (a, b, t) => a + (b - a) * t;
const sp = (v, e) => Math.sign(v) * Math.abs(v) ** (2 / e);
const r5 = (x) => Math.round(x * 1e5) / 1e5;
// the pod's j (render/sailplaneMesh.js podAt) at z
const podJ = (z) => (z - CANOPY.panelZ - PANEL_POD.visorM) / (CANOPY.z0 + 0.005 - CANOPY.panelZ - PANEL_POD.visorM);
// the fuselage's point at z round its section (phi: 0 starboard, π/2 the top), lifted over the top by lift (the canopy's bubble)
const bodyPt = (z, phi, lift = 0) => { const b = bodyAt(z), sn = Math.sin(phi); return [b.a * sp(Math.cos(phi), BODY.e), b.yc + (sn > 0 ? b.top + lift : b.low) * sp(sn, BODY.e), z]; };

function grid(name, lod, slot, f, nu, nv, o = {}) {
  const pts = [], uc = [];
  for (let j = 0; j <= nv; j++) {
    const row = [], urow = [];
    for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); row.push(p.map(r5)); urow.push((o.uv ? o.uv(i / nu, j / nv) : [0, 0]).map(r5)); }
    pts.push(row); uc.push(urow);
  }
  return { name, lod, slot: Object.keys(SLOT).find((k) => SLOT[k] === slot), nu, nv, pts, uc, mirror: !!o.mirror, flip: !!o.flip, weld: o.weld ?? true, part: o.part ?? null };
}

// the wing's skin over a span from s0 to s1 (nu stations: spaced by `at`) and a chord from c0 to c1, wrapped from the trailing side
// over the top to the leading side and back under (nv round it, cosine-spaced to the leading edge when c0 is 0); u its span, c its
// chord (negative under)
function wingSkin(name, lod, s0, s1, c0, c1, nu, nv, o = {}) {
  const at = o.at ?? ((i) => lerp(s0, s1, i));
  const cOf = (j) => { const t = j < 0.5 ? 1 - 2 * j : 2 * j - 1; return c0 === 0 ? lerp(c0, c1, (1 - Math.cos(Math.PI * t)) / 2) : lerp(c0, c1, t); };
  return grid(name, lod, SLOT.sailWing, (i, j) => wingAt(at(i), cOf(j), j < 0.5), nu, nv,
    { uv: (i, j) => [at(i), (j < 0.5 ? 1 : -1) * cOf(j)], mirror: true, flip: true, weld: o.weld ?? true, part: o.part });
}
// the wing's stations from s0 to s1, denser toward the tip (n steps)
const tipward = (s0, s1) => (i) => s0 + (s1 - s0) * (1 - (1 - i) ** 1.35);
// a tail surface between its root and its tip (each { p: the leading edge, c: chord }), its thickness along `axis`
function tailSurface(name, lod, root, tip, axis, thick, nu, nv, mirror) {
  return grid(name, lod, SLOT.sailTail, (i, j) => {
    const ph = 2 * Math.PI * j, c = (1 + Math.cos(ph)) / 2, yt = 5 * thick * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4) * (j < 0.5 ? 1 : -1);
    const ch = lerp(root.c, tip.c, i), le = root.p.map((q, k) => lerp(q, tip.p[k], i)), tk = i > 0.9 ? Math.sqrt(Math.max(0, 1 - ((i - 0.9) / 0.1) ** 2)) : 1;
    const p = [le[0], le[1], le[2] + c * ch]; p[axis] += yt * ch * tk; return p;
  }, nu, nv, { uv: (i, j) => [i, (j < 0.5 ? 1 : -1) * (1 + Math.cos(2 * Math.PI * j)) / 2], mirror, flip: true });
}
// a closed loft along z of superellipse rings ({ y, a, b, z, e }), u across
function loft(name, lod, slot, rings, n) {
  return grid(name, lod, slot, (i, j) => {
    const k = j * (rings.length - 1), k0 = Math.min(rings.length - 2, Math.floor(k)), t = k - k0, A = rings[k0], B = rings[k0 + 1];
    const st = Object.fromEntries(Object.keys(A).map((q) => [q, lerp(A[q], B[q], t)])), ph = 2 * Math.PI * i;
    return [st.a * sp(Math.cos(ph), st.e), st.y + st.b * sp(Math.sin(ph), st.e), st.z];
  }, n, rings.length - 1, { flip: true });
}
// the seat's rounded slabs in the chest's frame (SEAT_BACK), u its part
function slab(name, lod, P, nu, nv) {
  return grid(name, lod, SLOT.seat, (i, j) => {
    const t = 2 * Math.PI * i, ph = Math.PI * (j - 0.5), ce = Math.cos(ph), se = Math.sin(ph);
    const r = sp(Math.abs(ce), P.e), x = P.half * sp(Math.cos(t), P.e) * r, th = sp(Math.sin(t), P.e) * r;
    const mid = (P.behind[0] + P.behind[1]) / 2, hw = (P.behind[1] - P.behind[0]) / 2, am = (P.along[0] + P.along[1]) / 2, ah = (P.along[1] - P.along[0]) / 2;
    const curl = (P.curl ?? 0) * (Math.abs(x) / P.half) ** 4;
    return seatPt(am + ah * sp(se, P.e), mid + hw * th - curl, x);
  }, nu, nv, { uv: () => [P.u, 0] });
}

function airframe() {
  const out = [], Z0 = BODY.noseZ, Z1 = BODY.rows[BODY.rows.length - 1][0], A = SAIL_AIL, wTo = WINGLET.from;
  const zAt = (j) => Z0 + (Z1 - Z0) * j ** 1.12;
  // ── near: the wing in panels (the aileron and its gap its own part), the spoilers, the fuselage, the fairing, the tail, the glass ──
  out.push(wingSkin('wing', 'near', 0, A.span[0], 0, 1, 12, 30, { at: (i) => A.span[0] * i }));
  out.push(wingSkin('wing', 'near', A.span[0], A.span[1], 0, A.hinge, 14, 26));
  out.push(wingSkin('wing', 'near', A.span[1], wTo, 0, 1, 2, 30));
  const hingeAt = (s) => { const a = wingAt(s, A.hinge, true), b = wingAt(s, A.hinge, false); return a.map((x, k) => r5((x + b[k]) / 2)); };
  const h0 = hingeAt(A.span[0] + A.gapS), h1 = hingeAt(A.span[1] - A.gapS), ax = h1.map((x, k) => x - h0[k]), al = Math.hypot(...ax);
  out.push(wingSkin('aileron', 'near', A.span[0] + A.gapS, A.span[1] - A.gapS, A.hinge + A.gapC, 1, 14, 10,
    { part: { pivot: h0, axis: ax.map((x) => r5(x / al)) } }));
  // the airbrake plates: round the plate's thin section (j: up its front face, over the top, down its back) along the span (i), based
  // 4 mm into the skin; c carries the code and the height over the base (the shader's fold)
  const SP = SPOILER;
  out.push(grid('spoiler', 'near', SLOT.sailWing, (i, j) => {
    const sh = lerp(SP.s[0], SP.s[1], i), b = wingAt(sh, SP.c, true), y0 = b[1] - 0.004, k = j < 1 / 3 ? 3 * j : j < 2 / 3 ? 1 : 3 * (1 - j);
    return [b[0], y0 + k * SP.h, b[2] + (j < 0.5 ? -SP.t / 2 : SP.t / 2)];
  }, 4, 3, { uv: (i, j) => [lerp(SP.s[0], SP.s[1], i), SP.code + (j < 1 / 3 ? 3 * j : j < 2 / 3 ? 1 : 3 * (1 - j)) * SP.h], mirror: true, weld: false,
    part: { pivot: wingAt(SP.s[0], SP.c, true).map(r5), axis: [1, 0, 0] } }));
  // the fuselage: below its widest line along its length, above it ahead of and behind the canopy (the canopy is the glass)
  const lower = (lod, nu, nv) => grid('fuselage', lod, SLOT.sailBody, (i, j) => bodyPt(zAt(j), Math.PI + Math.PI * i), nu, nv, { flip: true });
  const upper = (lod, za, zb, nu, nv) => grid('fuselage', lod, SLOT.sailBody, (i, j) => bodyPt(lerp(za, zb, j), Math.PI * i), nu, nv, { flip: true });
  const glass = (lod, nu, nv) => grid('glass', lod, SLOT.glass, (i, j) => { const z = lerp(CANOPY.z0, CANOPY.z1, j); return bodyPt(z, Math.PI * i, bulgeAt(z)); }, nu, nv, { flip: true, uv: (i, j) => [i, j] });
  out.push(lower('near', 16, 52), upper('near', Z0, CANOPY.z0, 16, 12), upper('near', CANOPY.z1, Z1, 16, 30));
  out.push(glass('glass', 16, 18));
  // the root fairing, top and bottom
  for (const up of [true, false]) out.push(grid('fillet', 'near', SLOT.sailBody, (i, j) => filletAt(i, j, up), 16, 6, { flip: !up, mirror: true }));
  // the tail: the fin, the stabiliser on its top, the bullet where they meet
  const fin = (lod, nu, nv) => tailSurface('fin', lod, { p: [0, TAIL.finRoot.y, TAIL.finRoot.z0], c: TAIL.finRoot.c }, { p: [0, TAIL.finTop.y, TAIL.finTop.z0], c: TAIL.finTop.c }, 0, TAIL.finThick, nu, nv, false);
  const stabY = TAIL.finTop.y + 0.02, sw = 0.10;
  const stab = (lod, nu, nv) => tailSurface('stab', lod, { p: [0, stabY, TAIL.finTop.z0 - 0.04], c: TAIL.stabRoot }, { p: [TAIL.stabSpanM / 2, stabY + 0.03, TAIL.finTop.z0 - 0.04 + sw], c: TAIL.stabTip }, 1, TAIL.stabThick, nu, nv, true);
  out.push(fin('near', 12, 18), stab('near', 12, 16));
  { const B = TAIL.bullet, z0 = TAIL.finTop.z0 - 0.04 - B.ahead, z1 = TAIL.finTop.z0 - 0.04 + TAIL.stabRoot + B.behind;
    // closed at both ends (a ring of no size), round at its nose, full from 30 % of its length, tapering aft to the trailing edge
    out.push(loft('bullet', 'near', SLOT.sailBody, [0, 0.03, 0.1, 0.3, 0.55, 0.8, 0.96, 1].map((t) => { const k = t === 0 || t === 1 ? 0 : Math.sin((Math.PI / 2) * Math.min(1, t / 0.3)) ** 0.5 * (t < 0.6 ? 1 : 1 - 0.7 * ((t - 0.6) / 0.4) ** 1.5);
      return { y: stabY + 0.005, a: B.half[0] * k, b: B.half[1] * k, z: lerp(z0, z1, t), e: 2 }; }), 14)); }
  // ── inside (seen through the glass from outside; the cockpit model takes its place in the cockpit view) ──
  out.push(...inside('inside', 10, 8));
  // ── mid: the silhouette ──
  out.push(wingSkin('wing', 'mid', 0, wTo, 0, 1, 12, 12, { at: tipward(0, wTo) }));
  out.push(lower('mid', 8, 16), upper('mid', Z0, CANOPY.z0, 8, 4), upper('mid', CANOPY.z1, Z1, 8, 8));
  out.push(fin('mid', 3, 6), stab('mid', 3, 6), glass('glassMid', 6, 5));
  out.push(...inside('mid', 4, 3, false));
  // ── far: the wing's line and the fuselage's ──
  out.push(wingSkin('wing', 'far', 0, 1, 0, 1, 3, 4));
  out.push(lower('far', 4, 5), upper('far', Z0, Z1, 4, 5), fin('far', 1, 4), stab('far', 1, 4));
  return out;
}

// the cockpit's tub inside the lower skin from the nose, the instrument pod's shroud and its visor's lip, the coaming at the canopy's
// front frame, the bulkhead behind the seat and the seat: the cockpit's own shell
function inside(lod, nu, nv, seat = true) {
  const out = [];
  out.push(grid('tub', lod, SLOT.cockpit, (i, j) => { const z = lerp(BODY.noseZ + 0.15, CANOPY.z1 - 0.02, j), p = bodyPt(z, Math.PI + Math.PI * i), b = bodyAt(z); return [p[0] * 0.94, b.yc + (p[1] - b.yc) * 0.95, z]; },
    nu, nv, { uv: (i) => [i, 0] }));
  out.push(grid('pod', lod, SLOT.hood, podAt, 2 * nu, Math.max(2, nv >> 1), { uv: (i, j) => [i, j] }));
  // the visor's lip: its edge turned in toward the outline's middle by lipH (the moulding's thickness, facing the pilot)
  out.push(grid('pod', lod, SLOT.hood, (i, j) => { const p = podAt(i, 0), k = 1 - PANEL_POD.lipH * j / PANEL_POD.half; return [p[0] * k, PANEL_POD.y0 + (p[1] - PANEL_POD.y0) * k, p[2]]; }, 2 * nu, 1, { uv: (i) => [i, -1] }));
  // the coaming: the nose closed at the canopy's front frame, sill to sill under the skin (a wall of the tub's gelcoat: u 1)
  { const z = CANOPY.z0 + 0.003, b = bodyAt(z);
    out.push(grid('coaming', lod, SLOT.cockpit, (i, j) => { const p = bodyPt(z, Math.PI * i); return [j * p[0] * 0.97, b.yc + j * (p[1] - b.yc) * 0.97, z]; }, 2 * nu, 1, { uv: () => [1, 0] })); }
  // the bulkhead behind the seat closes the fuselage under the canopy's back
  { const z = CANOPY.z1 - 0.02, b = bodyAt(z), e = BODY.e;
    out.push(grid('bulkhead', lod, SLOT.cockpit, (i, j) => { const ph = 2 * Math.PI * i, sn = Math.sin(ph);
      return [j * b.a * 0.95 * sp(Math.cos(ph), e), b.yc + j * (sn > 0 ? b.top + bulgeAt(z) : b.low * 0.95) * sp(sn, e), z]; }, 2 * nu, 1, { uv: () => [0.5, 0] })); }
  if (seat) { out.push(slab('seat', lod, SEAT_BACK.shell, 12, 8), slab('seat', lod, SEAT_BACK.chute, 10, 6), slab('seat', lod, SEAT_BACK.rest, 10, 6)); }
  return out;
}

export function sailplaneSpec() {
  const sills = [-1, 1].map((sx) => Array.from({ length: 25 }, (_, k) => { const z = lerp(CANOPY.z0, CANOPY.z1, k / 24), a = bodyPt(z, sx > 0 ? 0 : Math.PI); return [r5(a[0] - sx * SILL.in), r5(a[1]), r5(z)]; }));
  const bow = Array.from({ length: 25 }, (_, k) => { const a = bodyPt(CANOPY.z0 + SILL.frameR, Math.PI * k / 24); return [r5(a[0] * 0.93), r5(a[1] - 0.008), r5(CANOPY.z0 + SILL.frameR)]; });
  const R = SEAT_BACK.rest, S = SEAT_BACK.shell, pb = (R.behind[1] + S.behind[0]) / 2;
  const glassY = (z, x = 0) => { const b = bodyAt(z), h = b.top + bulgeAt(z), q = Math.min(1, Math.abs(x) / b.a); return r5(b.yc + h * Math.max(0, 1 - q ** BODY.e) ** (1 / BODY.e)); };
  const W = YAW_STRING, yaw = Array.from({ length: W.n + 1 }, (_, k) => { const z = CANOPY.z0 + W.at + W.len * k / W.n; return [0, glassY(z) + 0.003, r5(z)]; });
  return {
    consts: { BODY, WHEELS, SEAT, SEAT_BACK, COMPASS, SILL, KNOBS, KNOB_SHAPE, KNOB_CODE, PEDALS, WINGLET, DOOR, PANEL_POD, YAW_STRING, SAIL_GEAR,
      // the wing's last section before the winglet (its chord's leading edge, chord and the section's top and bottom by chord share),
      // the belly's height under each wheel, the frame's rails, the yaw string's line on the glass, the seat's post
      tip: { le: wingAt(WINGLET.from, 0, true).map(r5), te: wingAt(WINGLET.from, 1, true).map(r5),
        rings: Object.fromEntries([30, 12].map((nv) => [nv, Array.from({ length: nv + 1 }, (_, j) => { const q = j / nv, t = q < 0.5 ? 1 - 2 * q : 2 * q - 1, c = (1 - Math.cos(Math.PI * t)) / 2;
          return [r5(c), ...wingAt(WINGLET.from, c, q < 0.5).map(r5)]; })])) },
      bellySec: Object.fromEntries(['main', 'nose'].map((w) => { const b = bodyAt(WHEELS[w].z); return [w, { yc: r5(b.yc), a: r5(b.a), low: r5(b.low) }]; })),
      sills, bow, yaw,
      post: [seatPt(S.along[1] - 0.06, pb).map(r5), seatPt(R.along[0] + 0.04, pb).map(r5)],
      // the pod's face: its outline where the shroud crosses the face's plane (from the right foot over the top to the left), its foot
      panel: (() => { const b = bodyAt(CANOPY.panelZ), jf = podJ(CANOPY.panelZ);
        return { z: CANOPY.panelZ, y0: PANEL_POD.y0, outline: Array.from({ length: 33 }, (_, k) => { const p = podAt(k / 32, jf); return [r5(p[0]), r5(p[1])]; }), w: r5(b.a * 0.9) }; })(),
      stickFloor: r5(bodyAt(SEAT.stick[2]).yc - bodyAt(SEAT.stick[2]).low * 0.9), pedalFloor: r5(bodyAt(PEDALS.z).yc - bodyAt(PEDALS.z).low * 0.85),
      compassBase: podAt(0.5, podJ(CANOPY.panelZ - COMPASS.back)).map(r5) },
    patches: airframe(),
    cockpit: inside('cockpit', 16, 14),
  };
}
