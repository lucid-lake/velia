// Regatta's props on the water (BACKLOG-v2 #12): the committee boat (the lake's 8.8 m cruiser on the power craft's renderer, render/smallCraft.js,
// anchored, her signal mast and flags here), the pin, the marks (W an orange inflatable cylinder, I a yellow inflatable pyramid, smooth; 2026-11-18;
// was a faceted sphere and a cylinder) and the sailboats' middle and far bands (regatta/lod.js: the race's rivals, the lake's boats; the
// middle boat render/boat/midSloop.js since 2026-11-28, its sails from per-boat blocks). ONE pipeline ('race-props': lit, solid,
// instanced), declared at load. The meshes are made once at load (triangle lists in one vertex buffer); a frame writes the instances
// (≤ MAX_PROPS × 64 B, one writeBuffer from a Float32Array made at load), a middle boat's sail block only when her trim moved, and draws
// each mesh's run (≤ 7 draws). Opaque, before the water (the water's blend covers a hull's part below the waterline, as the player's
// boat). Outside a race and with no lake boats nothing is recorded (stats.draws: the guard test). The committee boat is the moored
// fleet's and the charter's cruiser kit (render/runaboutMesh.js) drawn by its own instance of the power craft's renderer ('race-craft':
// its four levels, its water contact on a desktop), posed on the drawn water as the lake's power craft; her signal rig is this mesh's.
//   const RP = createRaceProps({ device, reg, frameBGL, frameBG, U, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, water, tier });
//     (water: the drawn surface, water.heightAt(x, z) her ride; tier: src/core/features.js powerBoats, the craft's levels and contact)
//   RP.fillCraft(eye, focal)   once a frame after the puts: the committee boats' levels and records;   RP.drawContact(pass, c)   after the water
//   RP.setActive(on); RP.begin(); RP.put(kind, x, y, z, yaw, heel, boom, colour[, label, seed, pitch]); RP.end()   once a frame in a race
//   (pitch: rad, bow up; a rival's float, regatta/rivalFloat.js, as the near boats' Rx(pitch) in render/boat.js)
//   RP.putBoat('sloop' | 'far', pose, colour, label, dither, tint)   a sailboat with her own trim and her crossfade's screen door
//   RP.lakeBegin(); RP.lakePutBoat(kind, pose, colour, art, dither, tint); RP.lakeEnd()   the lake's layer
//   RP.draw(pass, c)
import { ATMO_WGSL, SKY_READ, AP_READ } from './sky.js';
import { LOD_CUT_WGSL } from './lodCut.js';
import { sailArtAtlas, SAIL_ART_WGSL, CLOTH_LIN } from './sailArt.js';
import { BOAT_LIGHT_WGSL, CLOTH, CLOTH_AMB } from './boat.js';
import { HULL_COL, SPAR_CARBON } from './boat/mesh.js';
import { MAT as SPAR_MAT } from '../../src/boat/spars.js';
import { hexLinear } from './boat/models.js';
import { canvasHex } from '../../src/sim/boat/canvasHex.js';
import { buildMidSloop, midScratch, fillMidSails, sailDescInto, rivalSailKey, MID_NODE_N, MID_NODES, MID_PART } from './boat/midSloop.js';
import { createSmallCraftRender, ridePose } from './smallCraft.js';
import { KIT_DIMS } from './smallCraftMesh.js';
import { CRUISER_ARCH, HULLS as RB_HULLS } from './runaboutMesh.js';
import { hullAt } from './loft.js';

export const MAX_PROPS = 48;
// the busy lake's layer (v2/living/busyLake.js): its mid and far sailboats and the boats at anchor, written with lakeBegin/lakePut/lakeEnd
// beside a race's or Sail's practice marks (their own begin/put/end), uploaded together, drawn while either has instances (a boat
// crossfading between two bands takes two entries)
export const MAX_LAKE_PROPS = 24;
// the middle boats' sail blocks (render/boat/midSloop.js): one per boat drawn mid this frame, bound to her key while she stays mid
export const MID_SLOTS = 16;
// 'sloop' is the fleet's MID band (2026-11-28: render/boat/midSloop.js, the near boat's hull lines, spars and sails at her own trim,
// about 1,100 triangles, lit as the near boat; was R4's 102-triangle lite boat); 'far' the silhouette (11 triangles: a thin hull wedge
// and two sail triangles), only when a boat is a few pixels tall (v2/regatta/lod.js)
// 'committee' the committee boat's rig, put with her pose (the boat herself: the power craft's renderer): the signal mast stepped on her
// radar arch with the race committee's orange flag and the class flag, her anchor rode from the bow
// 'finishFlag': a cream-and-navy banded flag on a staff over the signal mast, put with the committee boat's pose on the race's last
// leg only (the finish is there)
export const PROP_KINDS = Object.freeze(['sloop', 'committee', 'pin', 'markW', 'markI', 'far', 'finishFlag']);
// an sRGB hex ('#1f2c4a') as the instance colour put() takes (rgba8, r in the low byte)
// the committee boat's rig in the props' frame (x starboard, y up from her waterline, z toward the bow; metres): the signal mast on the
// arch's crossbar, to starboard of the radome (x, z, its foot and top), the yard's height; deck: the finish's lamp on the crossbar to
// port (regatta/nightMarks.js); bow: the rode's foot at the stem
const ARCH_TOP = CRUISER_ARCH.y + 0.08;
export const COMMITTEE_RIG = Object.freeze({ x: 0.6, z: -CRUISER_ARCH.z, foot: ARCH_TOP, top: ARCH_TOP + 2.4, yard: ARCH_TOP + 2.0,
  deck: Object.freeze({ x: -0.6, y: ARCH_TOP + 0.12 }), bow: Object.freeze([0, hullAt(RB_HULLS.cruiser, 0.02).ys + 0.04, RB_HULLS.cruiser.L / 2 - 0.15]) });
// the committee boat's livery: her hull the put's colour, a navy cove stripe (render/runaboutMesh.js)
const COMMITTEE_STRIPE = '#1d3557';
export const rgbaOf = (hex) => { const h = parseInt(String(hex).replace('#', ''), 16); return (0xff000000 | ((h & 255) << 16) | (h & 0xff00) | ((h >> 16) & 255)) >>> 0; };
// the marks forwarded to render/navAids.js (setMarkSink) and their default colours (the photos: a yellow cylinder, an orange
// tetrahedron, the dan buoy's orange float)
const MARK_KIND = Object.freeze({ markW: 'raceCyl', markI: 'raceTetra', pin: 'danBuoy' });
export const MARK_RGBA = Object.freeze({ markW: rgbaOf('#f2c21b'), markI: rgbaOf('#f2601a'), pin: rgbaOf('#f05a14') });
const BUF = globalThis.GPUBufferUsage ?? { COPY_DST: 8, UNIFORM: 64, STORAGE: 128, VERTEX: 32 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const VF = 8;   // a vertex: position, normal, the colour slot, the part (0 fixed, 1 the main on the mast, 2 the jib on the forestay, 3 a flag: cloth, fixed)

// ---- the meshes (local frame: x starboard, y up, z toward the bow; metres) ----
export function buildPropMeshes() {
  const out = {};
  for (const k of PROP_KINDS) {
    const v = [];
    const tri = (a, b, c, slot, part = 0, two = false) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      for (const p of [a, b, c]) v.push(p[0], p[1], p[2], n[0], n[1], n[2], slot, part);
      if (two) for (const p of [a, c, b]) v.push(p[0], p[1], p[2], -n[0], -n[1], -n[2], slot, part);
    };
    const quad = (a, b, c, d, slot, part = 0) => { tri(a, b, c, slot, part); tri(a, c, d, slot, part); };
    const box = (cx, cy, cz, sx, sy, sz, slot, part = 0) => {
      const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
      quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], slot, part); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], slot, part);
      quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], slot, part); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], slot, part);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], slot, part); quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], slot, part);
    };
    // a rod from a to b (r its half width): four sides, its ends open
    const rod = (a, b, r, slot) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t = d.map((x) => x / l);
      const u0 = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ux = [t[1] * u0[2] - t[2] * u0[1], t[2] * u0[0] - t[0] * u0[2], t[0] * u0[1] - t[1] * u0[0]], ul = Math.hypot(...ux);
      const e1 = ux.map((x) => (x / ul) * r), e2 = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]];
      const c = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([p, q]) => [p * e1[0] + q * e2[0], p * e1[1] + q * e2[1], p * e1[2] + q * e2[2]]);
      for (let k = 0; k < 4; k++) { const m = c[k], n = c[(k + 1) % 4]; quad([a[0] + m[0], a[1] + m[1], a[2] + m[2]], [b[0] + m[0], b[1] + m[1], b[2] + m[2]], [b[0] + n[0], b[1] + n[1], b[2] + n[2]], [a[0] + n[0], a[1] + n[1], a[2] + n[2]], slot); }
    };
    // smooth shading (the 2026-11-18 marks): a lathe about the y axis through a profile [[r, y], …] bottom to top, its normals from the
    // profile's slope, n segments round; a band [y0, y1] of the profile may take another slot
    const lathe = (cx, cz, prof, n, slot, band = null) => {
      const N = prof.map((q, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], tr = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tr, ty) || 1; return [ty / l, -tr / l]; });
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI;
        for (let j = 0; j + 1 < prof.length; j++) {
          const P = (a, k) => [cx + Math.cos(a) * prof[k][0], prof[k][1], cz + Math.sin(a) * prof[k][0]], Nn = (a, k) => [Math.cos(a) * N[k][0], N[k][1], Math.sin(a) * N[k][0]];
          const sl = band && (prof[j][1] + prof[j + 1][1]) / 2 > band[0] && (prof[j][1] + prof[j + 1][1]) / 2 < band[1] ? band[2] : slot;
          const q = [[a0, j], [a0, j + 1], [a1, j + 1], [a1, j]];
          for (const [x, y, z] of [[0, 1, 2], [0, 2, 3]]) for (const k of [x, y, z]) { const pp = P(q[k][0], q[k][1]), nn = Nn(q[k][0], q[k][1]); v.push(pp[0], pp[1], pp[2], nn[0], nn[1], nn[2], sl, 0); }
        }
      }
    };
    const flag = (x, y, z, w, h, slot) => tri([x, y, z], [x, y - h, z], [x, y - h / 2, z - w], slot, 3, true);   // part 3: cloth (lit through), fixed
    if (k === 'sloop') {   // the middle boat (render/boat/midSloop.js: HULL-frame parts 5-7, posed in the shader as render/boat.js poses the near boat)
      out[k] = MID.verts; continue;
    } else if (k === 'committee') {   // the rig on the cruiser (COMMITTEE_RIG): a stainless signal mast on a foot plate, its yard, three flags flying aft, the rode
      const R = COMMITTEE_RIG;
      box(R.x, R.foot + 0.01, R.z, 0.12, 0.02, 0.12, 4);
      lathe(R.x, R.z, [[0.03, R.foot], [0.022, R.top], [0, R.top + 0.02]], 8, 4);
      box(R.x, R.yard, R.z, 1.5, 0.035, 0.035, 4);
      flag(R.x + 0.68, R.yard - 0.03, R.z, 0.9, 0.6, 3); flag(R.x - 0.68, R.yard - 0.03, R.z, 0.9, 0.6, 6);   // the committee's orange, the class flag's blue
      flag(R.x, R.top - 0.04, R.z, 0.8, 0.5, 3);
      // her anchor rode: from the bow roller forward and down into the lake, about 3 : 1 in the depth a start line is laid in
      rod(R.bow, [0, -0.6, R.bow[2] + 4.2], 0.012, 2);
    } else if (k === 'far') {   // R4: the far band's silhouette: 12 triangles (slot 0 the hull's colour, 1 the cloth, parts 1 and 2 swing)
      const h0 = 0.9, k0 = -0.3, b = 1.3;
      quad([b, h0, -4.3], [0, h0, 4.3], [0, k0, 4.0], [b * 0.6, k0, -4.0], 0); quad([-b, h0, -4.3], [-b * 0.6, k0, -4.0], [0, k0, 4.0], [0, h0, 4.3], 0);
      quad([b, h0, -4.3], [b * 0.6, k0, -4.0], [-b * 0.6, k0, -4.0], [-b, h0, -4.3], 0);
      tri([b, h0, -4.3], [-b, h0, -4.3], [0, h0, 4.3], 4);
      tri([0, 1.6, 0.85], [0, 11.7, 0.85], [0, 1.6, -2.3], 1, 1, true);
      tri([0, 1.15, 4.1], [0, 10.4, 0.95], [0, 1.25, 1.2], 1, 2, true);
    } else if (k === 'pin') {   // the pin (2026-11-18): a round orange float with a dark collar, its pole and flag (smooth, 24 round)
      const fl = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; fl.push([Math.max(0.0, Math.cos(a) * 0.62), 0.25 + Math.sin(a) * 0.55]); }
      fl[0][0] = 0; fl[10][0] = 0;
      lathe(0, 0, fl, 24, 3, [0.05, 0.3, 5]);
      lathe(0, 0, [[0.07, 0.75], [0.06, 3.8], [0, 3.85]], 8, 2);
      flag(0, 3.8, 0, 1.1, 0.75, 3);
    } else if (k === 'finishFlag') {   // a staff on the signal mast's top, a 1.8 × 1.2 m flag in four bands (cream, navy, cream, navy)
      const R = COMMITTEE_RIG, top = R.top + 1.65, bh = 0.3, w = 1.8;
      lathe(R.x, R.z, [[0.02, R.top], [0.016, R.top + 1.7], [0, R.top + 1.72]], 6, 4);
      for (let i = 0; i < 4; i++) { const y0 = top - i * bh, y1 = y0 - bh, sl = i % 2 ? 8 : 7; tri([R.x, y0, R.z], [R.x, y1, R.z], [R.x, y1, R.z - w], sl, 3, true); tri([R.x, y0, R.z], [R.x, y1, R.z - w], [R.x, y0, R.z - w], sl, 3, true); }
    } else if (k === 'markW') {   // 2026-11-18: an inflatable racing mark, a tall orange cylinder with rounded ends and a cream band (top 1.95 m: the lantern)
      const r = 0.72, top = 1.95, sh = 0.22, pr = [[0, -0.45], [r * 0.9, -0.42], [r, -0.3], [r, top - sh]];
      for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pr.push([r - sh + Math.cos(a) * sh, top - sh + Math.sin(a) * sh]); }
      pr.push([0, top]);
      lathe(0, 0, pr.flatMap((q, i) => (i === 3 ? [[r, 1.05], [r, 1.15], [r, 1.4], [r, 1.5], q] : [q])), 32, 3, [1.15, 1.4, 7]);
    } else if (k === 'markI') {   // 2026-11-18: an inflatable racing pyramid, yellow, tall and rounded (top 2.25 m: the lantern)
      const pr = [[0, -0.4], [0.95, -0.35], [1.0, -0.1], [0.98, 0.1]];
      for (let i = 1; i <= 8; i++) { const f = i / 8; pr.push([0.98 * (1 - f) + 0.08 * f, 0.1 + 2.0 * f]); }
      pr.push([0.04, 2.23], [0, 2.25]);
      lathe(0, 0, pr, 32, 9);
    }
    out[k] = new Float32Array(v);
  }
  return out;
}
const MID = buildMidSloop();
// the middle boat's look (2026-11-28; measured against the near boat at the switch's size, renders/boat-lod): the white gelcoat's
// albedo (v1's gelcoat COLOR_0 scaled, render/boat/models.js), the deck's (the non-skid and the gelcoat at that size), the cloth's mean
// across the chord (render/boat.js clothCol across); each cloth's light through it (render/boat.js clothCol: ct by code)
export const MID_LOOK = Object.freeze({ gelcoat: [0.48, 0.47, 0.44], deck: [0.42, 0.42, 0.40], cockpit: [0.14, 0.12, 0.10], glass: [0.10, 0.11, 0.12], clothAcross: 0.95 });
const UV_STRIP = hexLinear(canvasHex(0.78));   // the furling jib's UV strip (render/boat.js UV_STRIP)
// the dodger's and the lazy bag's canvas: the cockpit model's (render/boat/models.js canvasColours: sun-faded toward a warm grey), seen
// through its frame and its clear panels at that size (half toward the deck's grey)
const MID_CANVAS = SPAR_MAT.canvas.c.map((c, i) => 0.5 * c + 0.5 * MID_LOOK.deck[i]);
const CLOTH_TAU = Object.freeze([0.22, 0.24, 0.21, 0.07, 0.02, 0.10]);

export const RACE_PROPS_WGSL = (fs) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
// per instance: (x, y, z, yaw), (heel, boom, pitch, dither), (rgba8 bits, sail block, flags, tint), the main's print (render/sailArt.js
// packArt; 0: none). dither: render/lodCut.js lodDither (0 whole). flags: 1 a sailboat (the boats' light and air), 2 bare poles (at
// anchor). tint: render/boat.js packTint (0: the white gelcoat)
@group(2) @binding(0) var<storage, read> I: array<vec4f>;
// the mainsail's graphics on the middle and far boats (2026-11-18): the near boats' print, the same atlas and composer, read at its small mips
@group(2) @binding(1) var tArt: texture_2d<f32>;
@group(2) @binding(2) var sArt: sampler;
// the middle boats' sails (render/boat/midSloop.js fillMidSails): MID_NODE_N nodes a block, two vec4 a node
@group(2) @binding(3) var<storage, read> SN: array<vec4f>;
${SAIL_ART_WGSL}
fn sunPerp() -> vec3f { let rC = Rg + F.sky.z; let s = normalize(F.sun.xyz); return F.sky.x * transAt(rC, s.y) * step(0.0, raySphere(vec3f(0.0, rC, 0.0), s, Rg) * -1.0) * F.storm.y; }
fn ggxSpec(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f) -> vec3f {
  let a2 = max(rough * rough * rough * rough, 1e-4);
  let h = normalize(v + l);
  let nh = max(dot(n, h), 0.0); let nv = max(dot(n, v), 1e-3); let nl = max(dot(n, l), 0.0); let vh = max(dot(v, h), 0.0);
  let d = a2 / (PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
  let f = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  let vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  return d * f * vis * nl;
}
${BOAT_LIGHT_WGSL}
const CLOTHS = array<vec3f, 6>(${CLOTH_LIN.map((c) => `vec3f(${c.join(', ')})`).join(', ')});
const CLOTH_T = array<f32, 6>(${CLOTH_TAU.join(', ')});
const CALB = ${CLOTH.albedo}; const CTAU = ${CLOTH.transmit};
const CLOTH_AMB_K = ${CLOTH_AMB.k}; const CLOTH_AMB_D = ${CLOTH_AMB.d}; const CLOTH_AMB_BW = ${CLOTH_AMB.back.w}; const CLOTH_AMB_BP = ${CLOTH_AMB.back.p}; const CLOTH_AMB_BS = ${CLOTH_AMB.back.sunY};
const MID_STEP = vec3f(${MID.step.join(', ')}); const MID_PIN = vec3f(${MID.pin.join(', ')});
const MID_NODES = ${MID_NODE_N}u; const MID_MAIN = ${MID_NODES.main}u;
const GELCOAT = vec3f(${MID_LOOK.gelcoat.join(', ')}); const BOOT = vec3f(${HULL_COL.boot.join(', ')}); const BOTTOM = vec3f(${HULL_COL.bottom.join(', ')});
const DECK = vec3f(${MID_LOOK.deck.join(', ')}); const CARBON = vec3f(${SPAR_CARBON.c.join(', ')}); const CANVAS = vec3f(${MID_CANVAS.map((x) => x.toFixed(4)).join(', ')});
const COCKPIT = vec3f(${MID_LOOK.cockpit.join(', ')}); const GLASS = vec3f(${MID_LOOK.glass.join(', ')}); const UVSTRIP = vec3f(${UV_STRIP.map((x) => x.toFixed(5)).join(', ')});
struct PV { @builtin(position) pos: vec4f, @location(0) n: vec3f, @location(1) @interpolate(flat) col: vec3f, @location(2) @interpolate(flat) cloth: f32, @location(3) wp: vec3f, @location(4) yl: f32, @location(5) @interpolate(flat) hull: f32, @location(6) sm: vec2f, @location(7) @interpolate(flat) art: vec4f, @location(8) @interpolate(flat) pn: vec3f, @location(9) @interpolate(flat) boat: vec4f, @location(10) uvs: vec2f }
fn unpackCol(u: u32) -> vec3f { return vec3f(f32(u & 255u), f32((u >> 8u) & 255u), f32((u >> 16u) & 255u)) / 255.0; }
fn tintOf(pw: f32) -> vec3f { let u = u32(pw - 1.0 + 0.5); let c = vec3f(f32((u >> 16u) & 255u), f32((u >> 8u) & 255u), f32(u & 255u)) / 255.0; return pow(c, vec3f(2.2)); }
fn spin(p: vec3f, a: f32, pivotZ: f32) -> vec3f { let q = vec3f(p.x, p.y, p.z - pivotZ); let c = cos(a); let s = sin(a); return vec3f(q.x * c + q.z * s, q.y, -q.x * s + q.z * c + pivotZ); }
// render/boat.js's pose of a HULL-frame point (z aft): T(x, heave, z) · Ry(−heading) · Rx(pitch) · Rz(−heel)
fn hullPose(p: vec3f, heel: f32, pitch: f32, heading: f32) -> vec3f {
  let ch = cos(heel); let sh = sin(heel); let cp = cos(pitch); let sp = sin(pitch); let cy = cos(heading); let sy = sin(heading);
  let q = vec3f(p.x * ch + p.y * sh, -p.x * sh + p.y * ch, p.z);
  let r = vec3f(q.x, q.y * cp - q.z * sp, q.y * sp + q.z * cp);
  return vec3f(r.x * cy - r.z * sy, r.y, r.x * sy + r.z * cy);
}
@vertex fn vs(@location(0) p0: vec3f, @location(1) n0: vec3f, @location(2) slot: f32, @location(3) part: f32, @builtin(instance_index) ii: u32) -> PV {
  var o: PV;
  let a = I[4u * ii]; let b = I[4u * ii + 1u]; let c = I[4u * ii + 2u];
  let flags = u32(c.z + 0.5); let bare = (flags & 2u) != 0u;
  o.boat = vec4f(f32(flags & 1u), b.w, c.w, 0.0);
  o.uvs = vec2f(0.5);
  var col = unpackCol(bitcast<u32>(c.x));
  o.art = vec4f(0.0); o.sm = vec2f(0.0); o.pn = vec3f(-1.0, 0.0, 0.0);
  if (part > ${MID_PART.fixed - 0.5}) {
    // the middle boat (render/boat/midSloop.js): HULL-frame parts posed as the near boat; the boom about the gooseneck, the sails from
    // her block (the near boat's surfaces at her trim)
    var ph = p0; var nh = n0; var isMain = false;
    if (part < ${MID_PART.boom - 0.5}) { }
    else if (part < ${MID_PART.node - 0.5}) {
      let cb = cos(b.y); let sb = sin(b.y);   // render/boat.js rotY(boom): x' = c x + s z, z' = −s x + c z
      ph = vec3f(cb * p0.x + sb * p0.z, p0.y, -sb * p0.x + cb * p0.z) + MID_PIN + MID_STEP; nh = vec3f(cb * n0.x + sb * n0.z, n0.y, -sb * n0.x + cb * n0.z);
    } else {
      let k = u32(p0.x + 0.5); let at = (u32(c.y + 0.5) * MID_NODES + k) * 2u;
      let q = SN[at]; let r = SN[at + 1u];
      ph = q.xyz + MID_STEP; nh = r.xyz; o.sm = vec2f(q.w, r.w); o.uvs = p0.yz;
      isMain = k < MID_MAIN; o.boat.w = select(10.0, 1.0, isMain);   // 1 the main, 10 the jib (its UV strip)
      o.pn = hullPose(r.xyz, b.x, b.z, a.w);   // the cloth's port normal (the grid's winding), for the print's side
    }
    o.yl = ph.y;
    let w = hullPose(ph, b.x, b.z, a.w) + a.xyz;
    o.n = hullPose(nh, b.x, b.z, a.w);
    o.wp = w; o.pos = F.viewProj * vec4f(w, 1.0);
    if (bare && part > ${MID_PART.node - 0.5}) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); }   // at anchor: no sails (a degenerate triangle)
    o.hull = select(0.0, 1.0, slot < 0.5);
    o.cloth = select(0.0, 1.0, slot > 0.5 && slot < 1.5);
    if (part > ${MID_PART.node - 0.5}) { o.art = select(vec4f(I[4u * ii + 3u].x, 0.0, 0.0, 0.0), I[4u * ii + 3u], isMain); }   // the jib takes her cloth, the main her print
    if (slot > 0.5 && slot < 1.5) { col = CLOTHS[0]; } else if (slot > 1.5 && slot < 2.5) { col = CARBON; } else if (slot > 3.5 && slot < 4.5) { col = DECK; }
    else if (slot > 5.5 && slot < 6.5) { col = CANVAS; } else if (slot > 6.5 && slot < 7.5) { col = GLASS; } else if (slot > 7.5) { col = COCKPIT; }
    if (part < ${MID_PART.node - 0.5}) { o.boat.w = slot; }   // the solid's slot (its gloss)
    o.col = col;
    return o;
  }
  var pn = vec3f(-1.0, 0.0, 0.0);   // the main's port normal (the side seen picks the face's print; both coincident faces agree)
  var p = p0; var n = n0;
  if (part > 0.5 && part < 1.5) { p = spin(p, b.y, 0.85); n = spin(n, b.y, 0.0); pn = spin(pn, b.y, 0.0); }
  else if (part > 1.5 && part < 2.5) { p = spin(p, b.y * 0.8, 4.1); n = spin(n, b.y * 0.8, 0.0); }
  // the heel: a roll about the bow-stern axis (+: the starboard side goes down)
  let ch = cos(b.x); let sh = sin(b.x);
  p = vec3f(p.x * ch + p.y * sh, -p.x * sh + p.y * ch, p.z); n = vec3f(n.x * ch + n.y * sh, -n.x * sh + n.y * ch, n.z); pn = vec3f(pn.x * ch + pn.y * sh, -pn.x * sh + pn.y * ch, pn.z);
  // the pitch after the heel (render/boat.js: Ry(-heading) Rx(pitch) Rz(-heel)): + the bow (local +z) up
  let cp = cos(b.z); let sp = sin(b.z);
  p = vec3f(p.x, p.y * cp + p.z * sp, -p.y * sp + p.z * cp); n = vec3f(n.x, n.y * cp + n.z * sp, -n.y * sp + n.z * cp); pn = vec3f(pn.x, pn.y * cp + pn.z * sp, -pn.y * sp + pn.z * cp);
  // the heading: local +z to (sin h, −cos h), local +x to (cos h, sin h)
  let cy = cos(a.w); let sy = sin(a.w);
  let w = vec3f(p.x * cy + p.z * sy, p.y, p.x * sy - p.z * cy) + a.xyz;
  o.n = vec3f(n.x * cy + n.z * sy, n.y, n.x * sy - n.z * cy);
  o.pn = vec3f(pn.x * cy + pn.z * sy, pn.y, pn.x * sy - pn.z * cy);
  // the main's own metres (the near boats' frame: along the chord from the luff, up the luff), its 10.1 m luff on the near sail's 9.45 m
  let isMain = part > 0.5 && part < 1.5 && slot > 0.5 && slot < 1.5;
  o.sm = vec2f(0.85 - p0.z, (p0.y - 1.6) * ${(9.4488 / 10.1).toFixed(5)});
  o.art = select(vec4f(0.0), I[4u * ii + 3u], isMain);
  o.pos = F.viewProj * vec4f(w, 1.0);
  if (bare && part > 0.5 && part < 2.5) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); }   // at anchor: no sails
  o.wp = w; o.yl = p0.y; o.hull = select(0.0, 1.0, slot < 0.5);
  if (slot > 0.5 && slot < 1.5) { col = vec3f(0.86, 0.85, 0.80); }        // sail cloth
  else if (slot > 1.5 && slot < 2.5) { col = vec3f(0.18, 0.18, 0.20); }   // spars
  else if (slot > 2.5 && slot < 3.5) { col = vec3f(0.95, 0.30, 0.03); }   // v1's orange (the marks, the pin, the flag)
  else if (slot > 3.5 && slot < 4.5) { col = vec3f(0.72, 0.70, 0.66); }   // the far boat's deck, the signal mast's stainless
  else if (slot > 4.5 && slot < 5.5) { col = vec3f(0.035, 0.045, 0.06); }  // the pin's dark collar
  else if (slot > 5.5 && slot < 6.5) { col = vec3f(0.06, 0.22, 0.62); }    // R4: the blue flag
  else if (slot > 6.5 && slot < 7.5) { col = vec3f(0.93, 0.88, 0.74); }    // the finish flag's cream
  else if (slot > 7.5 && slot < 8.5) { col = vec3f(0.035, 0.055, 0.16); }  // the finish flag's navy
  else if (slot > 8.5) { col = vec3f(0.98, 0.72, 0.04); }                   // 2026-11-18: the yellow inflatable mark
  if (o.boat.x > 0.5) { if (slot > 0.5 && slot < 1.5) { col = CLOTHS[0]; } else if (slot > 3.5 && slot < 4.5) { col = DECK; } }   // the far boat: the middle boat's cloth and deck
  o.col = col;
  o.cloth = select(0.0, 1.0, (slot > 0.5 && slot < 1.5) || part > 2.5);   // the sails and the flags (part 3)
  return o;
}
// the level of detail's crossfade (render/lodCut.js), the near boat's screen door complemented (render/boat.js rivalCut)
${LOD_CUT_WGSL}@fragment fn fs(v: PV) -> @location(0) vec4f {
  if (lodCut(v.pos.xy, v.boat.y)) { discard; }
  // the side seen (2026-11-18): the normal turned toward the eye (front_facing's winding read the decks, the sails' backs and the
  // buoys' tops from above as their undersides: black)
  var n = normalize(v.n); if (dot(n, F.cam.xyz - v.wp) < 0.0) { n = -n; }
  var col = v.col;
  // the mainsail's graphics: the cloth, the near face's print (one face: at this size the show-through is under a pixel)
  let gr = vec4f(dpdx(v.sm.x), dpdy(v.sm.x), dpdx(v.sm.y), dpdy(v.sm.y));
  var tau = CTAU;
  if (v.art.x > 0.5) {
    let code = u32(v.art.x + 0.5) - 1u;
    col = CLOTHS[min(code % 16u, 5u)]; tau = CLOTH_T[min(code % 16u, 5u)];
    if (v.art.w > 0.0) {
      var ink = artInk(v.sm.x, v.sm.y, dot(v.pn, F.cam.xyz - v.wp) < 0.0, v.art.w, gr);
      ink.y *= f32(code / 16u) * 0.01;
      col = mix(col, artInkC(vec3f(v.art.z, 0.0, 0.0)), ink.y);
      col = mix(col, artInkC(vec3f(v.art.y, 0.0, 0.0)), ink.x);
    }
  }
  if (v.boat.x > 0.5) { return vec4f(boatCol(v, n, col, tau), 1.0); }
  // a hull's colour on its topsides only (the near boats' tint band, render/boat.js topsides): the colour stays with the boat
  if (v.hull > 0.5) { col = mix(vec3f(0.80, 0.77, 0.70), v.col, smoothstep(0.112, 0.124, v.yl)); }
  let d = dot(n, normalize(F.sun.xyz));
  // R4: the cloth lets the sun through from behind (v1's sails: the panel is bright, not black, on its shade side) and takes the sky on
  // both faces
  // 2026-11-18: the solids' shade side keeps a soft wrap of the sun and more of the sky (with the normal turned to the eye, a backlit
  // hull or a buoy's far half read black under plain Lambert)
  let sun = mix((max(d + 0.35, 0.0)) / 1.35, max(d, 0.0) + 0.9 * max(-d, 0.0), v.cloth);
  let sky = mix(0.72 + 0.28 * n.y, 1.1, v.cloth);
  let light = LIGHT.sky.rgb * sky + LIGHT.sun.rgb * sun;
  return vec4f(col * light / PI, 1.0);
}
// a sailboat's light (the middle and the far boats; 2026-11-28): the near boat's terms at the size it is seen (render/boat.js clothCol
// and the solids: the sun, the sky by the normal, the cloth's v1 lift and the sun through it, a gloss), then the air (aerialParts), so
// the two models read the same when the dither hands one to the other
fn boatCol(v: PV, n: vec3f, alb0: vec3f, tau: f32) -> vec3f {
  let V = normalize(F.cam.xyz - v.wp);
  let s = normalize(F.sun.xyz);
  let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp(); let day = boatDay(); let amb = ambientAt(n);
  let F0 = vec3f(0.04);
  let fres = F0 + (1.0 - F0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  var R = reflect(-V, n); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  var col = vec3f(0.0);
  if (v.cloth > 0.5) {
    var a0 = alb0; var tu = tau;
    // the furling jib's UV strip on its leech and foot (render/boat.js clothCol: canvas on Dacron, graphite on a laminate), a pixel soft
    if (v.boat.w > 5.0) {
      let sx = v.sm.x; let h = v.sm.y; let chord = sx / max(v.uvs.x, 1e-3);
      let strip = max(1.0 - smoothstep(${0.16}, ${0.16} + max(fwidth(chord - sx), 1e-4), chord - sx), 1.0 - smoothstep(${0.12}, ${0.12} + max(fwidth(h), 1e-4), h));
      a0 = mix(a0, select(UVSTRIP, vec3f(0.035), tau < 0.15), strip);
      tu = tau * (1.0 - strip);
    }
    let back = max(dot(-n, s), 0.0);
    let eSky = clothAmb(mix(amb, LIGHT.sky.rgb * (0.5 + 0.5 * n.y) + amb + LIGHT.sky.rgb * 0.25 * (0.5 - 0.5 * n.y), day), mix(1.0, CLOTH_AMB_K * (1.0 - CLOTH_AMB_BW * pow(max(back, 1e-6), CLOTH_AMB_BP) * smoothstep(0.0, CLOTH_AMB_BS, s.y)), day), CLOTH_AMB_D * day);
    let alb = a0 * CALB * ${MID_LOOK.clothAcross};
    col = alb / PI * (eSun * nl + eSky) + ggxSpec(n, V, s, ${CLOTH.roughness}, F0) * eSun + skyMirror(R) * fres * (1.0 - 0.7 * ${CLOTH.roughness});
    col += eSun / PI * tu * back * a0;
  } else {
    var alb = alb0; var rough = 0.35;
    if (v.hull > 0.5) {   // the hull's bands (render/boatModels.js livery): the antifouling to 3 cm, the cream boot top, the topsides (her tint, or the gelcoat)
      if (v.yl < -0.02) { discard; }   // below her own waterline nothing is drawn (render/boat.js: the water covers it)
      let top = select(GELCOAT, tintOf(v.boat.z), v.boat.z > 0.5);
      alb = mix(BOTTOM, mix(BOOT, top, smoothstep(0.112, 0.124, v.yl)), smoothstep(0.024, 0.036, v.yl));
      rough = select(0.30, 0.10, v.boat.z > 0.5);
    } else if (v.boat.w > 1.5 && v.boat.w < 2.5) { rough = 0.30; }   // the carbon spars
    else if (v.boat.w > 5.5 && v.boat.w < 6.5) { rough = 0.85; }      // canvas: the dodger, the lazy bag
    else if (v.boat.w > 6.5 && v.boat.w < 7.5) { rough = 0.08; }      // the dodger's windows
    else { rough = 0.6; }                                             // the deck, the well
    col = alb / PI * (eSun * nl + amb) + ggxSpec(n, V, s, rough, F0) * eSun + skyMirror(R) * fres * (1.0 - 0.7 * rough);
  }
  var Tair = vec3f(1.0);
  let inS = aerialParts(v.pos.xy, v.wp, &Tair);
  return col * Tair + inS;
}
fn clothAmb(e: vec3f, k: f32, d: f32) -> vec3f { let l = dot(e, vec3f(0.2126, 0.7152, 0.0722)); return mix(e, vec3f(l), d) * k; }`;


export function createRaceProps({ device, reg, frameBGL, frameBG, U, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', water = null, tier = 'full' }) {
  const meshes = buildPropMeshes();
  const heightAt = water ? (x, z) => water.heightAt(x, z) : null;
  // the committee boats (the start's, a place race's finish): the cruiser kit alone, at most two
  const craft = createSmallCraftRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier: tier === 'full' ? 'full' : 'lite', name: 'race-craft', kits: ['cruiser'], jetski: false, max: 2 });
  const boats = [0, 1].map((i) => ({ id: `committee-${i}`, kind: 'power', row: { kit: 'cruiser', hull: '#f4f0ec', stripe: COMMITTEE_STRIPE }, x: 0, z: 0, heading: 0, v: 0, plane: 0, trim: 0, heel: 0, docked: true, pose: { water: 0, y: 0, pitch: 0, roll: 0 } }));
  const shown = [];
  const runs = {}; let total = 0;
  for (const k of PROP_KINDS) { runs[k] = { first: total, count: meshes[k].length / VF }; total += meshes[k].length / VF; }
  const all = new Float32Array(total * VF); for (const k of PROP_KINDS) all.set(meshes[k], runs[k].first * VF);
  const vbuf = device.createBuffer({ label: 'race-props-mesh', size: all.byteLength, usage: BUF.VERTEX | BUF.COPY_DST });
  device.queue.writeBuffer(vbuf, 0, all);
  const inst = new Float32Array(MAX_PROPS * 16), instU = new Uint32Array(inst.buffer);
  const atlas = sailArtAtlas(device), artTable = [];   // the mains' print (setArt)
  const ibuf = device.createBuffer({ label: 'race-props', size: inst.byteLength, usage: BUF.STORAGE | BUF.COPY_DST });
  // the middle boats' sail blocks (render/boat/midSloop.js), made at load; a block is written only when its boat's trim moves
  const BLOCK = MID_NODE_N * 8, sails = new Float32Array(MID_SLOTS * BLOCK);
  const sbuf = device.createBuffer({ label: 'race-props-sails', size: sails.byteLength, usage: BUF.STORAGE | BUF.COPY_DST });
  const slotKey = new Array(MID_SLOTS).fill(null), slotTrim = new Float64Array(MID_SLOTS).fill(-1), slotUsed = new Float64Array(MID_SLOTS).fill(-1e9);
  const scratch = midScratch();
  const bgl = device.createBindGroupLayout({ label: 'race-props', entries: [{ binding: 0, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: STAGE.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } }, { binding: 2, visibility: STAGE.FRAGMENT, sampler: { type: 'filtering' } },
    { binding: 3, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 1, resource: atlas.view }, { binding: 2, resource: atlas.sampler }, { binding: 3, resource: { buffer: sbuf } }] });
  const m = reg.shader('race-props', RACE_PROPS_WGSL(frameStruct));
  reg.add('race-props', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }),
    vertex: { module: m, entryPoint: 'vs', buffers: [{ arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }, { shaderLocation: 3, offset: 28, format: 'float32' }] }] },
    fragment: { module: m, entryPoint: 'fs', targets: [hdrTarget] }, primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  // this frame's instances, grouped by kind (each kind's run drawn with its firstInstance)
  const byKind = Object.fromEntries(PROP_KINDS.map((k) => [k, { first: 0, n: 0 }]));
  const NQ = MAX_PROPS + MAX_LAKE_PROPS, QF = 12, scratchQ = new Float32Array(NQ * QF), kindOf = new Uint8Array(NQ), colours = new Uint32Array(NQ), artOf = new Float32Array(NQ * 4); let nq = 0, nl = 0, sink = null, tick = 0;   // made once (the lake's entries from MAX_PROPS)
  const stats = { active: false, lake: 0, instances: 0, total: 0, draws: 0, lakeDraws: 0, uploads: 0, committee: 0, craft: craft.stats, vertices: total, meshBytes: all.byteLength, instBytes: inst.byteLength, midTriangles: MID.triangles, sailFills: 0, sailSlots: 0 };
  const POSE = { x: 0, heave: 0, z: 0, heading: 0, heel: 0, pitch: 0, boomAngle: 0, jibAngle: 0, mainFill: 1, jibFill: 1, mainDraft: 1, jibDraft: 1, jibBacked: 0, bare: 0, key: null };
  // a middle boat's sail block: bound to her key while she is drawn (or a free one), refilled when her quantised trim moves
  function sailSlot(p) {
    const key = p.key ?? null;
    let j = key == null ? -1 : slotKey.indexOf(key);
    if (j < 0) {
      let old = tick - 3;   // a block unused for two ticks is free (a race's and the lake's layers each tick once a frame)
      for (let i = 0; i < MID_SLOTS; i++) if (slotUsed[i] < old) { old = slotUsed[i]; j = i; }
      if (j < 0) return -1;
      slotKey[j] = key; slotTrim[j] = -1;
    }
    slotUsed[j] = tick;
    const trim = rivalSailKey(p);
    if (trim !== slotTrim[j]) {
      slotTrim[j] = trim; stats.sailFills++;
      sailDescInto(p, scratch.desc.main, scratch.desc.jib);
      fillMidSails(sails, j * BLOCK, scratch.desc, scratch);
      device.queue.writeBuffer(sbuf, j * BLOCK * 4, sails.buffer, j * BLOCK * 4, BLOCK * 4);
    }
    return j;
  }
  // a sailboat's entry: kind 'sloop' (the middle boat) or 'far'; p her pose (render/boat.js setRivals' fields: x, heave, z, heading, heel,
  // pitch, boomAngle, jibAngle, mainFill, jibFill, mainDraft, jibDraft, jibBacked, bare, key), rgba her hull (sRGB), art her main's
  // packed print or null, dither her screen door (render/lodCut.js lodDither), tint her topsides (render/boat.js packTint; 0 the gelcoat)
  function boatEntry(i, kind, p, rgba, art, dither, tint) {
    const bare = !!p.bare, mid = kind === 'sloop';
    const slot = mid && !bare ? sailSlot(p) : 0;
    if (slot < 0) return false;
    return queue(i, kind, p.x, p.heave ?? 0, p.z, p.heading ?? 0, p.heel ?? 0, p.boomAngle ?? 0, rgba, p.pitch ?? 0, art, dither > 0 ? dither : 0, slot, 1 | (bare ? 2 : 0), tint ?? 0);
  }
  return {
    stats, meshes, runs,
    get active() { return stats.active; },
    setActive(on) { stats.active = !!on; if (!on) { nq = 0; shown.length = 0; craft.update([]); sink?.raceClear(); upload(); } },
    // the race marks on the channel buoys' pipeline (render/navAids.js: the inflatable cylinder, the tetrahedron, the dan buoy; the
    // race fixes round 2, owner 2026-11-18); without one (no channel marks on these waters) the meshes above
    setMarkSink(na) { sink = na ?? null; },
    get markSink() { return sink; },
    // the mains' print: list[i] the packed record (render/sailArt.js packArt) a 'sloop' or 'far' put with label i + 1 draws
    setArt(list) { artTable.length = 0; for (const a of list ?? []) artTable.push(a); },
    begin() { nq = 0; shown.length = 0; tick++; sink?.raceBegin(); },
    // marks (markW, markI, pin) with a sink: yaw the face (the dan buoy's flag downwind), heel and boom the tilt (rad, x and z), label
    // the mark's number (+ 100 left to starboard), seed the flutter's phase. A 'sloop' put here sails at a boom-led trim (putBoat has hers)
    put(kind, x, y, z, yaw = 0, heel = 0, boom = 0, rgba = 0xffffffff, label = 0, seed = 0, pitch = 0) {
      if (sink && MARK_KIND[kind]) return stats.active && sink.racePut(MARK_KIND[kind], x, y, z, yaw, heel, boom, rgba === 0xffffffff ? MARK_RGBA[kind] : rgba, label, seed);
      if (nq >= MAX_PROPS) return false;
      const art = (kind === 'sloop' || kind === 'far') && label > 0 ? artTable[label - 1] : null;
      if (kind === 'committee') {   // the boat on the craft's renderer (rgba her hull), her rig here, both on her ride (smallCraft.js ridePose)
        if (shown.length >= boats.length) return false;
        const b = boats[shown.length];
        if (b.rgba !== rgba) { b.rgba = rgba; b.row = { ...b.row, hull: `#${[0, 8, 16].map((s) => ((rgba >>> s) & 255).toString(16).padStart(2, '0')).join('')}` }; }
        b.x = x; b.z = z; b.heading = yaw;
        const P = heightAt ? ridePose(b, KIT_DIMS.cruiser, heightAt, b.pose) : Object.assign(b.pose, { water: y, y, pitch: 0, roll: 0 });
        shown.push(b);
        return queue(nq++, kind, x, P.y, z, yaw, -P.roll, 0, rgba, P.pitch);
      }
      if (kind === 'finishFlag') { const b = shown.find((q) => q.x === x && q.z === z); if (b) return queue(nq++, kind, x, b.pose.y, z, yaw, -b.pose.roll, 0, rgba, b.pose.pitch); }
      if (kind === 'sloop' || kind === 'far') { Object.assign(POSE, { x, heave: y, z, heading: yaw, heel, pitch, boomAngle: boom, jibAngle: boom * 0.8, mainFill: 1, jibFill: 1, mainDraft: 1, jibDraft: 1, jibBacked: 0, bare: 0, key: `put${nq}` }); return boatEntry(nq++, kind, POSE, rgba, art, 0, 0) || (nq--, false); }
      return queue(nq++, kind, x, y, z, yaw, heel, boom, rgba, pitch, art);
    },
    // a race's sailboat (the middle boat or the far one) with her own trim (boatEntry); label her print (setArt's list, 1-based)
    putBoat(kind, p, rgba = 0xffffffff, label = 0, dither = 0, tint = 0) {
      if (nq >= MAX_PROPS) return false;
      const ok = boatEntry(nq, kind, p, rgba, label > 0 ? artTable[label - 1] : null, dither, tint);
      if (ok) nq++;
      return ok;
    },
    // the busy lake's layer: its own entries (sloop, far), kept until its next lakeBegin; art: the main's packed print (render/sailArt.js
    // packArt) or null (plain cloth)
    lakeBegin() { nl = 0; tick++; },
    lakePut(kind, x, y, z, yaw = 0, heel = 0, boom = 0, rgba = 0xffffffff, pitch = 0, art = null) {
      if (nl >= MAX_LAKE_PROPS) return false;
      Object.assign(POSE, { x, heave: y, z, heading: yaw, heel, pitch, boomAngle: boom, jibAngle: boom * 0.8, mainFill: 1, jibFill: 1, mainDraft: 1, jibDraft: 1, jibBacked: 0, bare: 0, key: `lake${nl}` });
      const ok = boatEntry(MAX_PROPS + nl, kind, POSE, rgba, art, 0, 0); if (ok) nl++; return ok;
    },
    // a lake boat with her own pose (putBoat's fields) and her topsides' tint (packTint)
    lakePutBoat(kind, p, rgba = 0xffffffff, art = null, dither = 0, tint = 0) {
      if (nl >= MAX_LAKE_PROPS) return false;
      const ok = boatEntry(MAX_PROPS + nl, kind, p, rgba, art, dither, tint); if (ok) nl++; return ok;
    },
    lakeEnd() { stats.lake = nl; upload(); },
    end() {
      if (!stats.active) return;
      sink?.raceEnd();
      upload();
    },
    // the committee boats' levels and records at this frame's eye (focal: px, for the figures she never carries: docked)
    fillCraft(eye, focal = 1000) {
      craft.update(stats.active ? shown : [], { eye, focal });   // each boat carries her pose (put's)
      stats.committee = craft.stats.shown;
    },
    drawContact(pass, c) { if (stats.active) craft.drawContact(pass, c); },   // after the water: her waterline's dark line and the ring round her
    draw(pass, c) {
      if (stats.active) craft.draw(pass, c);   // the committee boats (their own pipeline), then this one's runs
      if (!(stats.active || stats.lake) || !stats.total) return;   // outside a race and with no lake boats: nothing recorded
      pass.setPipeline(reg.get('race-props'));
      pass.setBindGroup(0, frameBG, [U.byteOffset]); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.setVertexBuffer(0, vbuf);
      for (const k of PROP_KINDS) { const r = byKind[k]; if (!r.n) continue; pass.draw(runs[k].count, r.n, runs[k].first, r.first); c.calls++; c.triangles += (runs[k].count / 3) * r.n; }
      if (stats.active) stats.draws++; else stats.lakeDraws++;   // draws: a race's or the marks' passes (the guard tests); lakeDraws: the lake's alone
    },
  };
  // q: x, y, z, yaw, heel, boom, pitch, dither, sail block, flags, tint
  function queue(i, kind, x, y, z, yaw, heel, boom, rgba, pitch, art = null, dither = 0, slot = 0, flags = 0, tint = 0) {
      const o = i * QF; scratchQ[o] = x; scratchQ[o + 1] = y; scratchQ[o + 2] = z; scratchQ[o + 3] = yaw; scratchQ[o + 4] = heel; scratchQ[o + 5] = boom; scratchQ[o + 6] = pitch;
      scratchQ[o + 7] = dither; scratchQ[o + 8] = slot; scratchQ[o + 9] = flags; scratchQ[o + 10] = tint;
      kindOf[i] = PROP_KINDS.indexOf(kind); colours[i] = rgba >>> 0;
      for (let j = 0; j < 4; j++) artOf[i * 4 + j] = art ? art[j] : 0;
      return true;
  }
  // the instances: a race's or the marks' (while active), then the lake's, grouped by kind
  function upload() {
      let w = 0;
      const nMain = stats.active ? nq : 0; let nm = 0;
      for (let k = 0; k < PROP_KINDS.length; k++) {
        const r = byKind[PROP_KINDS[k]]; r.first = w; r.n = 0;
        for (let j = 0; j < nMain + nl; j++) {
          const i = j < nMain ? j : MAX_PROPS + (j - nMain);
          if (kindOf[i] !== k || w >= MAX_PROPS) continue;
          const s = i * QF, o = w * 16;
          inst[o] = scratchQ[s]; inst[o + 1] = scratchQ[s + 1]; inst[o + 2] = scratchQ[s + 2]; inst[o + 3] = scratchQ[s + 3];
          inst[o + 4] = scratchQ[s + 4]; inst[o + 5] = scratchQ[s + 5]; inst[o + 6] = scratchQ[s + 6]; inst[o + 7] = scratchQ[s + 7];
          instU[o + 8] = colours[i]; inst[o + 9] = scratchQ[s + 8]; inst[o + 10] = scratchQ[s + 9]; inst[o + 11] = scratchQ[s + 10];
          inst[o + 12] = artOf[i * 4]; inst[o + 13] = artOf[i * 4 + 1]; inst[o + 14] = artOf[i * 4 + 2]; inst[o + 15] = artOf[i * 4 + 3];
          w++; r.n++; if (j < nMain) nm++;
        }
      }
      if (w) device.queue.writeBuffer(ibuf, 0, inst.buffer, 0, w * 64);
      let used = 0; for (let i = 0; i < MID_SLOTS; i++) if (slotUsed[i] >= tick - 2) used++;
      stats.instances = nm; stats.total = w; stats.uploads++; stats.sailSlots = used;   // instances: a race's or the marks' (the lake's: stats.lake)
  }
}
