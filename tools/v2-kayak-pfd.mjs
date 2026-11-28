// The figure's buoyancy aid refitted to the body, in place in the kayaks' asset (v2/assets/kayak/kayak.kyb.gz, KYB1).
//   node tools/v2-kayak-pfd.mjs [--in v2/assets/kayak/kayak.kyb.gz] [--out <same>] [--dry] [--check]
// The bake (v1's figure.js buildPfd) stood the vest off the body: each ring's radius was the widest body point in a wide angular
// window, low-passed, lifted until no point was outside, held up between rings by the raw maximum, plus 2–4.5 cm of foam. Over the
// chest that is 5–8 cm clear of the body, and above the chest, where the body falls back to the collarbones and the neck, the
// rings kept the chest's radius up to the collar: a flat shelf 9–13 cm proud of the throat (the hump at the chest and front neck).
// The shoulder straps arced over the shoulder between the two panels' tops, a hoop in front of the neck.
// This keeps the vest's mesh, its class bytes and its vertex count, and moves its vertices and re-skins them:
//   panels  each vertex on its own ray from the torso's axis (its angle kept, so the zip, the quilting and the hem stay where
//           they are) to the body's convex outline in its horizontal slice (a foam panel spans the hollows: between the breasts,
//           over the sternum), eased over 1 cm vertically, plus a thin even foam: FOAM.front at the chest and the back, FOAM.side
//           at the sides
//   straps  the shoulder straps laid on the shoulders and pressed into flat bands: each tube's centre (its vertices' mean height
//           over the skin, along the skin's normal) at FOAM.strapGap plus its new half-thickness, its section FOAM.strapFlat as thick
//           and FOAM.strapWide as wide; the side webbing across the side gap on the panels' own rays, half as thick
//   skin    each vertex takes the bones and weights of the skin under it (the 4 nearest skin vertices, by inverse distance), so the
//           vest rides the shoulder blades and the chest as they move, not only the spine
//   poses   then, through the kayakers' baked strokes and the sloop crew's behaviours (buildPoses), any vertex that comes within
//           FOAM.clear of the skin is pushed out by the shortfall, spread smoothly over its neighbours (4 cm), FOAM.maxPush at most
//   normals recomputed from the moved triangles
// Run it once on the baked asset (tools/v2-kayak-bake.mjs's output): a second run would press the straps flatter again. --check
// prints the vest's height over the skin through the poses before and after (min, p1, median, max, cm).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseKayakAsset, CLASSES } from '../v2/render/kayak/asset.js';
import { createClips } from '../v2/sim/kayak-clip.js';
import { createFigureRig } from '../v2/render/figureRig.js';
import { createBoatCrew } from '../v2/render/boat/crew.js';
import { CREW_LOOKS } from '../v2/render/boatCrew.js';
import { parseCrewClip, createClipPlayer } from '../v2/render/boat/crewClip.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith('--') ? [a.slice(2), arr[i + 1]?.startsWith('--') || arr[i + 1] === undefined ? true : arr[i + 1]] : [])).filter((x) => x.length));
const IN = resolve(ROOT, args.in ?? 'v2/assets/kayak/kayak.kyb.gz'), OUT = resolve(ROOT, args.out ?? args.in ?? 'v2/assets/kayak/kayak.kyb.gz');

// m: the foam over the body's outline (the front and back panels, the sides), the straps' clearance over the skin, and the least
// clearance any vest vertex keeps over the skin in any pose (pushed out at most maxPush for it)
export const FOAM = Object.freeze({ front: 0.013, side: 0.008, strapGap: 0.002, strapFlat: 0.35, strapWide: 1.6, clear: 0.004, maxPush: 0.025 });
const STRAP_V = 250;   // the bake's class byte b for a strap (v1's attribute 0.98); a panel's is its height 0–1 (v = j/16)

const src = readFileSync(IN), bytes = gunzipSync(src);
const asset = await parseKayakAsset(bytes);
const J = asset.json, R = J.posRange, stride = J.vertexStride;
const jl = bytes.readUInt32LE(4), b0 = 8 + jl + ((4 - ((8 + jl) % 4)) % 4), vOff = b0 + J.buffers.vertices[0], iOff = b0 + J.buffers.indices[0];
const indices = new Uint16Array(bytes.buffer.slice(bytes.byteOffset + iOff, bytes.byteOffset + iOff + J.buffers.indices[1]));
const slotsOf = (re) => new Set(J.bones.map((n, i) => (re.test(n) ? i : -1)).filter((i) => i >= 0));
const UPPER = slotsOf(/^upperarm_/), FORE = slotsOf(/^(lowerarm|hand|index|middle|pinky|ring|thumb)_/), LEG = slotsOf(/^(thigh|calf|foot|ball)_/), HEAD = slotsOf(/^Head$/), NECK = slotsOf(/^(neck_01|Head)$/);
const share = (v, set) => v.j.reduce((s, j, k) => s + (set.has(j) ? v.w[k] : 0), 0);
// the skin a vest lies on and is checked against: the torso, the neck, the shoulder blades and the collarbones (the arms hang out
// at the bind and the vest never wraps them: an arm across the chest is the arm's own reach, render/figureRig.js torsoR; the neck
// turns with the head's look, and a vest does not)
const isSkin = (v) => share(v, FORE) + share(v, UPPER) < 0.35 && share(v, LEG) < 0.5 && share(v, NECK) < 0.5;
const isStrap = (v) => Math.round(v.c[1] * 255) === STRAP_V;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// ---- the poses: each a palette (slots × 12, the rows the GPU skins with) ----
function buildPoses() {
  const C = createClips(asset), rig = createFigureRig(J, C), poses = { male: [], female: [] };
  for (const sex of ['male', 'female']) for (const g of J.gaits) for (let f = 0; f < 16; f++) poses[sex].push([`kayak ${g}`, C.pose(sex, { [g]: 1 }, f / 16, new Float32Array(J.slots * 12)).slice()]);
  const DEG = Math.PI / 180, SEX = { helm: CREW_LOOKS.helm.o.sex, crew: CREW_LOOKS.crew.o.sex };
  const ramp = (t, t0, d) => Math.min(1, Math.max(0, (t - t0) / d));
  const tack = (fromBoom, heelDeg, swingS = 1.6) => (t) => { const k = ramp(t, 2, swingS), sw = Math.cos(Math.PI * k); return { heel: Math.sign(fromBoom) * heelDeg * DEG * sw, pitch: 0, boom: fromBoom * sw, rudder: 0.3 * ramp(t, 1.5, 0.4) * (1 - ramp(t, 2 + swingS, 0.4)) }; };
  const clip = (n) => parseCrewClip(JSON.parse(readFileSync(resolve(ROOT, `v2/assets/crew/${n}.json`), 'utf8')));
  const CLIPS = { rail: clip('tack-cross'), winch: clip('winch-cross') };
  const scenes = {
    hike: { f: (t) => ({ heel: (6 + 18 * ramp(t, 3, 0.6)) * DEG, pitch: 0, boom: 0.4, rudder: 0 }) },
    hold: { f: (t) => ({ heel: t < 2 ? 0.15 : Math.min(55 * DEG, 0.15 + (t - 2) * 0.9), pitch: 0, boom: 0.5, rudder: 0 }) },
    winch: { f: (() => { let sheet = 0.5; return (t) => { if (t > 2 && t < 7) sheet -= 0.12 / 60; return { heel: 0.15, pitch: 0, boom: 0.4, rudder: 0, sheet }; }; })() },
    wheel: { f: (t) => ({ heel: 0.1 + 0.15 * Math.sin(t * 0.9), pitch: 0, boom: 0.4, rudder: 25 * DEG * Math.sin(t * 1.2) }) },
    work: { f: (t) => ({ heel: (10 + 10 * ramp(t, 7, 2)) * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4 + 0.05 * Math.sin(t * 0.8), gust: t > 4 && t < 9 ? { dir: [-0.6, 0, -0.8], ratio: 1.25, inS: 9 - t } : null }) },
    tack: { f: tack(0.42, 14) },
    gybe: { f: tack(1.2, 6, 0.5) },
    tackClip: { f: tack(0.42, 14), clip: true },
    tackBackClip: { f: tack(-0.42, 14), clip: true },
  };
  for (const [name, S] of Object.entries(scenes)) {
    const B = createBoatCrew();
    if (S.clip) B.useClip({ rail: createClipPlayer(CLIPS.rail, J, SEX.crew, rig.scale(SEX.crew)), winch: createClipPlayer(CLIPS.winch, J, SEX.crew, rig.scale(SEX.crew)) });
    for (let i = 0, t = 0; i < 660; i++, t += 1 / 60) {
      B.step(1 / 60, S.f(t));
      if (i % 15) continue;
      for (const who of ['helm', 'crew']) { const pal = new Float32Array(J.slots * 12); rig.pose(SEX[who], B.targets(who, rig.scale(SEX[who])), pal); poses[SEX[who]].push([`crew ${name} ${who}`, pal]); }
    }
  }
  return poses;
}
const skinP = (pal, p, v) => { const o3 = [0, 0, 0]; for (let k = 0; k < 4; k++) { if (!v.w[k]) continue; const o = v.j[k] * 12; for (let r = 0; r < 3; r++) o3[r] += v.w[k] * (pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); } return o3; };
const skinN = (pal, v) => { const n = [0, 0, 0]; for (let k = 0; k < 4; k++) { if (!v.w[k]) continue; const o = v.j[k] * 12; for (let r = 0; r < 3; r++) n[r] += v.w[k] * (pal[o + r * 4] * v.n[0] + pal[o + r * 4 + 1] * v.n[1] + pal[o + r * 4 + 2] * v.n[2]); } return unit(n); };

function figure(part) {
  const body = [], pfd = [];
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
    const v = asset.vertices.vertex(i); v.i = i;
    if (v.cls === CLASSES.paddler_body) body.push(v); else if (v.cls === CLASSES.paddler_pfd) pfd.push(v);
  }
  const ys = pfd.map((v) => v.p[1]), lo = Math.min(...ys) - 0.06, hi = Math.max(...ys) + 0.08;
  return { body, pfd, skin: body.filter((v) => v.p[1] > lo && v.p[1] < hi && isSkin(v)) };
}
// the k nearest of a list to p (bind frame)
function knn(list, p, k) {
  const best = [];
  for (const v of list) { const d = d2(v.p, p); if (best.length < k || d < best[best.length - 1].d) { best.push({ v, d }); best.sort((a, b) => a.d - b.d); if (best.length > k) best.pop(); } }
  return best;
}

// the body's convex outline in horizontal slices round the torso's axis (x 0, z the slice's mean): r(y, θ), θ 0 at the front (+z)
function outline(torso, y0, y1) {
  const DY = 0.005, NA = 360, rows = [];
  for (let y = y0; y <= y1 + 1e-9; y += DY) {
    const band = torso.filter((v) => Math.abs(v.p[1] - y) < 0.012), wide = torso.filter((v) => Math.abs(v.p[1] - y) < 0.08);
    const cz = wide.reduce((s, v) => s + v.p[2], 0) / (wide.length || 1);
    const pts = band.map((v) => [v.p[0], v.p[2] - cz]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let k = pts.length - 1; k >= 0; k--) { const p = pts[k]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const hull = lo.slice(0, -1).concat(hi.slice(0, -1)), r = new Float64Array(NA);
    for (let a = 0; a < NA; a++) {
      const th = (a / NA) * Math.PI * 2, d = [Math.sin(th), Math.cos(th)];
      for (let k = 0; k < hull.length; k++) {   // the ray from the axis out to the hull's edge
        const p = hull[k], q = hull[(k + 1) % hull.length], e = [q[0] - p[0], q[1] - p[1]], den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) < 1e-12) continue;
        const t = (p[0] * e[1] - p[1] * e[0]) / den, s = (p[0] * d[1] - p[1] * d[0]) / den;
        if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) r[a] = Math.max(r[a], t);
      }
    }
    rows.push({ cz, r });
  }
  const out = rows.map((row, j) => {   // eased over ±1 cm vertically, never inside the slice's own outline
    const r = new Float64Array(NA);
    for (let a = 0; a < NA; a++) {
      let s = 0, ws = 0;
      for (let k = -4; k <= 4; k++) { const q = rows[Math.min(rows.length - 1, Math.max(0, j + k))], w = Math.exp(-(k * k) / 8); s += q.r[a] * w; ws += w; }
      r[a] = Math.max(row.r[a], s / ws);
    }
    return { cz: row.cz, r };
  });
  const at = (y, th) => {
    const f = Math.min(out.length - 1, Math.max(0, (y - y0) / DY)), j0 = Math.floor(f), j1 = Math.min(out.length - 1, j0 + 1), wy = f - j0;
    const g = ((th / (Math.PI * 2)) % 1 + 1) % 1 * NA, a0 = Math.floor(g) % NA, a1 = (a0 + 1) % NA, wa = g - Math.floor(g);
    const rr = (row) => row.r[a0] * (1 - wa) + row.r[a1] * wa;
    return { r: rr(out[j0]) * (1 - wy) + rr(out[j1]) * wy, cz: out[j0].cz * (1 - wy) + out[j1].cz * wy };
  };
  return at;
}

// a vertex's height over the skin in each pose: its nearest skin vertex (of its bind neighbours) and that vertex's normal
function heights(v, p, cand, poses) {
  const hs = new Float64Array(poses.length);
  for (let k = 0; k < poses.length; k++) {
    const pal = poses[k][1], q = skinP(pal, p, v);
    let best = Infinity, bs = null;
    for (const c of cand) { const sp = skinP(pal, c.p, c); const d = d2(sp, q); if (d < best) { best = d; bs = { c, sp }; } }
    hs[k] = dot(sub(q, bs.sp), skinN(pal, bs.c));
  }
  return hs;
}

function refit(part, poses) {
  const { pfd, skin, body } = figure(part);
  const panels = pfd.filter((v) => !isStrap(v)), straps = pfd.filter(isStrap);
  const ys = panels.map((v) => v.p[1]), y0 = Math.min(...ys) - 0.02, y1 = Math.max(...ys) + 0.02;
  const torso = body.filter(isSkin);
  const O = outline(torso, y0, y1);
  const st = new Map();   // per vest vertex: its new place, the way it moves out (ray or skin normal)
  for (const v of panels) {
    const cz = O(v.p[1], 0).cz, th = Math.atan2(v.p[0], v.p[2] - cz);
    const r = O(v.p[1], th).r + FOAM.side + (FOAM.front - FOAM.side) * Math.abs(Math.cos(th));
    st.set(v.i, { v, p: [Math.sin(th) * r, v.p[1], cz + Math.cos(th) * r], out: [Math.sin(th), 0, Math.cos(th)] });
  }
  // the straps: each tube laid on the skin and pressed flat into a band (webbing over foam, not a hose): its centre FOAM.strapGap
  // plus its new half-thickness over the skin, its section FOAM.strapFlat as thick and FOAM.strapWide as wide
  const isWeb = (v) => Math.round(v.c[2] * 255) === 255;   // the side webbing (its third class byte 1: the shader draws it black)
  // the side webbing: across the side gap at the body's outline, on its own rays as the panels (their outline is smooth; the nearest
  // skin's is not), its section half as thick
  const webs = straps.filter(isWeb);
  for (const v of webs) {
    const cz = O(v.p[1], 0).cz, rad = (q) => Math.hypot(q.p[0], q.p[2] - cz), th = Math.atan2(v.p[0], v.p[2] - cz);
    const near = webs.filter((q) => d2(q.p, v.p) < 0.015 ** 2), rc = near.reduce((a, q) => a + rad(q), 0) / near.length;
    const r = O(v.p[1], th).r + FOAM.side + (rad(v) - rc) * 0.5;
    st.set(v.i, { v, p: [Math.sin(th) * r, v.p[1], cz + Math.cos(th) * r], out: [Math.sin(th), 0, Math.cos(th)] });
  }
  const info = straps.filter((v) => !isWeb(v)).map((v) => {
    let h = 0, n = [0, 0, 0], ws = 0;
    for (const { v: b, d } of knn(skin, v.p, 4)) { const w = 1 / (Math.sqrt(d) + 0.003), bn = unit(b.n); h += dot(sub(v.p, b.p), bn) * w; n = [n[0] + bn[0] * w, n[1] + bn[1] * w, n[2] + bn[2] * w]; ws += w; }
    return { v, n: unit(n), h: h / ws };
  });
  for (const s of info) {
    const near = info.filter((q) => d2(q.v.p, s.v.p) < 0.03 ** 2);
    let h = 0, n = [0, 0, 0], c = [0, 0, 0], ws = 0;
    for (const q of near) { const w = 1 - Math.sqrt(d2(q.v.p, s.v.p)) / 0.03; h += q.h * w; n = [n[0] + q.n[0] * w, n[1] + q.n[1] * w, n[2] + q.n[2] * w]; c = [c[0] + q.v.p[0] * w, c[1] + q.v.p[1] * w, c[2] + q.v.p[2] * w]; ws += w; }
    h /= ws; n = unit(n); c = [c[0] / ws, c[1] / ws, c[2] / ws];
    // the tube's axis here (the neighbours' long direction, by power iteration on their spread), made square to the normal
    let ax = [1, 0.3, 0.2];
    for (let it = 0; it < 12; it++) { let m = [0, 0, 0]; for (const q of near) { const o = sub(q.v.p, c), k = dot(o, ax); m = [m[0] + o[0] * k, m[1] + o[1] * k, m[2] + o[2] * k]; } ax = unit(m); }
    ax = unit(sub(ax, [n[0] * dot(ax, n), n[1] * dot(ax, n), n[2] * dot(ax, n)]));
    const side = crs(n, ax);
    let rmax = 0; for (const q of near) if (d2(q.v.p, s.v.p) < 0.015 ** 2) rmax = Math.max(rmax, Math.abs(dot(sub(q.v.p, c), n)));
    const o = sub(s.v.p, c), on = dot(o, n), os = dot(o, side), oa = dot(o, ax);
    const hc = h - on, lift = rmax * FOAM.strapFlat + FOAM.strapGap - hc;   // hc: the centre's height over the skin
    const p = [0, 1, 2].map((k) => c[k] + n[k] * (lift + on * FOAM.strapFlat) + side[k] * os * FOAM.strapWide + ax[k] * oa);
    st.set(s.v.i, { v: s.v, p, out: n });
  }
  // re-skinned from the skin under each vertex
  for (const s of st.values()) {
    const nb = knn(skin, s.p, 4), acc = new Map();
    for (const { v: b, d } of nb) { const w = 1 / (Math.sqrt(d) + 0.004); for (let k = 0; k < 4; k++) if (b.w[k] > 0 && !NECK.has(b.j[k])) acc.set(b.j[k], (acc.get(b.j[k]) ?? 0) + w * b.w[k]); }   // the neck's share to the spine below it (dropped, the rest renormalised)
    if (!acc.size) acc.set(J.bones.indexOf('spine_03'), 1);
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((x, y) => x + y[1], 0);
    const w8 = top.map(([, w]) => Math.round((w / sum) * 255)); w8[0] += 255 - w8.reduce((x, y) => x + y, 0);
    s.j = [0, 1, 2, 3].map((k) => top[k]?.[0] ?? 0); s.w8 = [0, 1, 2, 3].map((k) => w8[k] ?? 0);
    s.sk = { j: s.j, w: s.w8.map((x) => x / 255), p: s.p };
    s.cand = knn(skin, s.p, 16).map((x) => x.v);
  }
  // through the poses: push out where the vest comes within FOAM.clear of the skin, spread over 4 cm of its own kind
  const all = [...st.values()];
  let worst = 0;
  for (let it = 0; it < 4; it++) {
    for (const s of all) { s.sk.p = s.p; const hs = heights(s.sk, s.p, s.cand, poses); s.def = Math.max(0, FOAM.clear - Math.min(...hs)); }
    worst = Math.max(...all.map((s) => s.def));
    if (worst < 0.0005) break;
    for (const s of all) {
      const kind = isStrap(s.v);
      let d = 0; for (const q of all) { if (isStrap(q.v) !== kind || !q.def) continue; const r = Math.sqrt(d2(q.p, s.p)); if (r < 0.04) d = Math.max(d, q.def * (1 - r / 0.04)); }
      s.push = Math.min(d * 1.15, FOAM.maxPush - (s.pushed ?? 0)); s.pushed = (s.pushed ?? 0) + s.push;
    }
    for (const s of all) { if (s.push) s.p = [s.p[0] + s.out[0] * s.push, s.p[1] + s.out[1] * s.push, s.p[2] + s.out[2] * s.push]; }
  }
  // normals from the moved triangles (oriented as the bake's), averaged where vertices share a place
  const acc = new Map();
  for (let k = part.firstIndex; k < part.firstIndex + part.indexCount; k += 3) {
    const t = [indices[k], indices[k + 1], indices[k + 2]].map((i) => i + part.firstVertex);
    if (!t.every((i) => st.has(i))) continue;
    const [a, b, c] = t.map((i) => st.get(i).p), fn = crs(sub(b, a), sub(c, a));
    for (const i of t) { const s = acc.get(i) ?? [0, 0, 0]; acc.set(i, [s[0] + fn[0], s[1] + fn[1], s[2] + fn[2]]); }
  }
  const byPlace = new Map();
  for (const [i, n0] of acc) {
    const s = st.get(i), n = dot(n0, s.v.n) < 0 ? [-n0[0], -n0[1], -n0[2]] : n0;
    const key = `${s.p.map((x) => Math.round(x * 1e4)).join(',')}|${isStrap(s.v)}`;
    const g = byPlace.get(key) ?? { n: [0, 0, 0], ids: [] }; g.n = [g.n[0] + n[0], g.n[1] + n[1], g.n[2] + n[2]]; g.ids.push(i); byPlace.set(key, g);
  }
  for (const { n, ids } of byPlace.values()) for (const i of ids) st.get(i).n = unit(n);
  return { st, panels: panels.length, straps: straps.length, worst };
}

// the vest's height over the skin through the poses (cm), from an asset's bytes
async function report(label, u8, poses) {
  const a = await parseKayakAsset(u8);
  for (const part of a.json.parts.filter((p) => p.name === 'male' || p.name === 'female')) {
    const body = [], pfd = [];
    for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) { const v = a.vertices.vertex(i); if (v.cls === CLASSES.paddler_body) body.push(v); else if (v.cls === CLASSES.paddler_pfd) pfd.push(v); }
    const skin = body.filter(isSkin);
    for (const [kind, list] of [['panels', pfd.filter((v) => !isStrap(v))], ['straps', pfd.filter(isStrap)]]) {
      const hs = [], worst = { h: Infinity, at: '' };
      for (const v of list) {
        const h = heights(v, v.p, knn(skin, v.p, 16).map((x) => x.v), poses[part.name]);
        for (let k = 0; k < h.length; k++) { hs.push(h[k]); if (h[k] < worst.h) { worst.h = h[k]; worst.at = poses[part.name][k][0]; } }
      }
      hs.sort((x, y) => x - y);
      const q = (k) => (hs[Math.floor(k * (hs.length - 1))] * 100).toFixed(2);
      console.log(`${label} ${part.name} ${kind}: over the skin, cm: min ${(worst.h * 100).toFixed(2)} (${worst.at}), p1 ${q(0.01)}, median ${q(0.5)}, p90 ${q(0.9)}, max ${q(1)}`);
    }
  }
}

const poses = buildPoses();
console.log(`poses: ${poses.male.length} male, ${poses.female.length} female`);
if (args.check) await report('before', bytes, poses);
const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
for (const part of J.parts.filter((p) => p.name === 'male' || p.name === 'female')) {
  const { st, panels, straps, worst } = refit(part, poses[part.name]);
  for (const [i, s] of st) {
    const o = vOff + i * stride;
    for (let c = 0; c < 3; c++) dv.setInt16(o + c * 2, Math.round(Math.max(-1, Math.min(1, s.p[c] / R)) * 32767), true);
    for (let c = 0; c < 3; c++) dv.setInt8(o + 8 + c, Math.round(Math.max(-1, Math.min(1, s.n[c])) * 127));
    for (let k = 0; k < 4; k++) { dv.setUint8(o + 12 + k, s.j[k]); dv.setUint8(o + 16 + k, s.w8[k]); }
  }
  console.log(`${part.name}: ${panels} panel and ${straps} strap vertices refitted (last shortfall ${(worst * 1000).toFixed(1)} mm)`);
}
if (args.check) await report('after', bytes, poses);
const gz = gzipSync(bytes, { level: 9 });
if (!args.dry) writeFileSync(OUT, gz);
console.log(`${args.dry ? '(dry) ' : ''}${OUT.slice(ROOT.length + 1)}: ${src.length} B → ${gz.length} B`);
