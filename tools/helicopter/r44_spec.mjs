// The sightseeing helicopter's spec for Blender (tools/helicopter/build.py): the R44 Raven II's cage, from the figures the game's
// shaders and tests read (v2/render/helicopterMesh.js: the cabin's profile, the tail cone, the mast's pylon, the fins, the rotor's
// plane, the tail rotor's hub), as closed rings lofted in order at each level of detail. Blender lofts each, smooths the ones marked
// (Catmull-Clark), and exports the GLB (v2/assets/helicopter/r44.glb). The figures and the drawn skin are one shape.
//   r44Spec() → { patches: [{ name, lod, slot, rings: [[[x, y, z], …], …], close0, close1, subdiv }] }
// Frame: the game's model frame (x starboard, y up from the skids' bottom, z aft, the mast's axis at x = z = 0), metres.
import { R44 } from '../../v2/sim/helicopter.js';
import { PROFILE, BOOM, PYLON, FINS, HUB, TAIL_HUB, SKID, LAMPS, CABIN, prof, section } from '../../v2/render/helicopterMesh.js';

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const P = (p) => p.map(r5);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// a round ring about an axis through o: radius r (ry across w), n points
function ring(o, u, w, r, n, ry = r) { return Array.from({ length: n }, (_, i) => { const t = (2 * Math.PI * i) / n; return P(add(o, add(mul(u, r * Math.cos(t)), mul(w, ry * Math.sin(t))))); }); }
// a tube along a polyline (parallel-transported frames), radius r, n round
function tubeRings(path, r, n) {
  let t0 = norm(sub(path[1], path[0])), u = norm(cross(t0, Math.abs(t0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  return path.map((p, i) => {
    const t = norm(i === 0 ? sub(path[1], path[0]) : i === path.length - 1 ? sub(p, path[i - 1]) : sub(path[i + 1], path[i - 1]));
    u = norm(sub(u, mul(t, dot(u, t)))); const w = cross(t, u);
    return ring(p, u, w, r, n);
  });
}
// a box as a 4-point ring pair (x0..x1, y0..y1) from z0 to z1 (closed ends)
const boxRings = ([x0, y0, z0], [x1, y1, z1]) => [z0, z1].map((z) => [[x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]].map(P));
// a ball: lathe rings round the y axis
function ball(c, r, n) {
  const m = Math.max(3, n >> 1), out = [];
  for (let k = 1; k < m; k++) { const a = (Math.PI * k) / m, y = c[1] + r * Math.cos(a), rr = r * Math.sin(a); out.push(ring([c[0], y, c[2]], [1, 0, 0], [0, 0, 1], rr, n)); }
  return out;
}
// an aerofoil (fins, stabiliser): rings across the span, each the section's outline (round nose, thin trailing edge), thick along k
const AF = [[1, 0.01], [0.6, 0.35], [0.3, 0.5], [0.12, 0.44], [0.03, 0.26], [0, 0]];
function aerofoil(sta, k, rough) {
  const sec = rough ? [[1, 0.01], [0.3, 0.5], [0, 0]] : AF;
  return sta.map(({ le, te, t }) => {
    const at = (u) => [le[0] + (te[0] - le[0]) * u, le[1] + (te[1] - le[1]) * u, le[2] + (te[2] - le[2]) * u];
    const up = sec.map(([u, h]) => { const p = at(u); p[k] += h * t; return P(p); });
    const dn = sec.slice(1, -1).reverse().map(([u, h]) => { const p = at(u); p[k] -= h * t; return P(p); });
    return [...up, ...dn];
  });
}

const LODS = Object.freeze({
  near: Object.freeze({ cabinN: 28, cabinZ: 30, boomN: 16, boomZ: 8, tube: 10, sub: 1, rough: false, rotorN: 72, rotorR: [0.2, 1.5, 3, 4.5, 5.03] }),
  mid: Object.freeze({ cabinN: 16, cabinZ: 16, boomN: 10, boomZ: 4, tube: 6, sub: 0, rough: true, rotorN: 32, rotorR: [0.2, 2.3, 5.03] }),
  far: Object.freeze({ cabinN: 8, cabinZ: 8, boomN: 5, boomZ: 2, tube: 4, sub: 0, rough: true, rotorN: 16, rotorR: [0.2, 5.03] }),
});
// the cabin's stations: denser where the nose turns (a cosine spacing over the profile's length)
const cabinZs = (n) => { const z0 = PROFILE[0][0], z1 = PROFILE[PROFILE.length - 1][0]; return Array.from({ length: n }, (_, i) => r5(z0 + (z1 - z0) * (1 - Math.cos((Math.PI / 2) * (i / (n - 1)) ** 0.85 * 2)) / 2)); };

function lodPatches(lod) {
  const L = LODS[lod], out = [], push = (name, slot, rings, o = {}) => out.push({ name, lod, slot, rings, close0: !!o.close0, close1: !!o.close1, subdiv: o.subdiv ?? 0 });
  // the cabin and engine bay: one loft, its nose closed (the cage smoothed at near). Near, the paint is cut at the windows (the
  // hull slot: the shader opens them) and the glass is the same skin drawn see-through over the cabin's inside; farther, the glass
  // is painted on the skin (the body slot)
  const zs = cabinZs(L.cabinZ), cabin = zs.map((z) => section(z, L.cabinN).map(P));
  push('body', lod === 'near' ? 'hull' : 'body', cabin, { close0: true, subdiv: L.sub });
  if (lod === 'near') {
    push('windows', 'glass', cabin.filter((_, i) => zs[i - 1] == null || zs[i - 1] < 1.0), { close0: true, subdiv: L.sub });   // the cabin's skin to its windows' aft edge
    cabinInside(push);
  }
  // the tail cone: round, tapering, rising toward the tail, its end closed by the gearbox
  push('tailcone', 'body', Array.from({ length: L.boomZ + 1 }, (_, i) => { const u = i / L.boomZ, z = BOOM.z0 + (BOOM.z1 - BOOM.z0) * u; return ring([0, BOOM.y0 + (BOOM.y1 - BOOM.y0) * u, z], [1, 0, 0], [0, 1, 0], BOOM.r0 + (BOOM.r1 - BOOM.r0) * u, L.boomN); }), { close1: true });
  // the mast's pylon: the tall narrow fairing round the mast, and the cowl sloping from it back into the cone
  const pn = lod === 'far' ? 6 : lod === 'mid' ? 10 : 16;
  push('pylon', 'body', PYLON.filter((_, i) => lod !== 'far' || i % 2 === 0).map(([z, hw, top]) => {
    const base = Math.min(top - 0.05, PROFILE_TOP(z) - 0.14);
    return Array.from({ length: pn }, (_, i) => { const t = (2 * Math.PI * i) / pn, c = Math.cos(t), s = Math.sin(t), e = 2.4; return P([hw * Math.sign(c) * Math.abs(c) ** (2 / e), s >= 0 ? base + (top - base) * Math.abs(s) ** (2 / e) : base - 0.1 * Math.abs(s), z]); });
  }), { close0: true, close1: true, subdiv: L.sub });
  // the fins (swept, the livery's colour on their tips) and the stabiliser
  push('fin_upper', 'red', aerofoil(FINS.upper, 0, L.rough), { close0: true, close1: true });
  push('fin_lower', 'red', aerofoil(FINS.lower, 0, L.rough), { close0: true, close1: true });
  push('stabiliser', 'body', aerofoil(FINS.stab, 1, L.rough), { close0: true, close1: true });
  // the mast, the swashplate and the rotor head (turned with the blades: the head slot)
  push('mast', 'dark', [ring([0, PYLON_TOP - 0.05, 0], [1, 0, 0], [0, 0, 1], 0.056, L.tube), ring([0, HUB.y + 0.02, 0], [1, 0, 0], [0, 0, 1], 0.056, L.tube)].map((r) => r.map((p) => [p[0], p[1], p[2]])), { close1: true });
  if (lod !== 'far') {
    push('swashplate', 'dark', [ring([0, HUB.swash - 0.03, 0], [1, 0, 0], [0, 0, 1], 0.15, L.tube + 6), ring([0, HUB.swash, 0], [1, 0, 0], [0, 0, 1], 0.15, L.tube + 6)], { close0: true, close1: true });
    push('swashplate_turning', 'head', [ring([0, HUB.swash + 0.005, 0], [1, 0, 0], [0, 0, 1], 0.165, L.tube + 6), ring([0, HUB.swash + 0.045, 0], [1, 0, 0], [0, 0, 1], 0.165, L.tube + 6)], { close0: true, close1: true });
    for (const sg of [-1, 1]) {
      push(`pitch_link_${sg > 0 ? 'aft' : 'fore'}`, 'head', tubeRings([[0, HUB.swash + 0.045, sg * 0.15], [0.02, HUB.y - 0.03, sg * 0.2]], 0.012, 5), { close0: true, close1: true });
      push(`blade_grip_${sg > 0 ? 'aft' : 'fore'}`, 'head', boxRings([-0.055, HUB.y - 0.04, sg > 0 ? 0.08 : -0.7], [0.055, HUB.y + 0.035, sg > 0 ? 0.7 : -0.08]), { close0: true, close1: true });
    }
  }
  push('rotor_hub', 'head', boxRings([-0.13, HUB.y - 0.06, -0.1], [0.13, HUB.y + 0.07, 0.1]), { close0: true, close1: true });
  push('rotor_cap', 'head', [ring([0, HUB.y + 0.07, 0], [1, 0, 0], [0, 0, 1], 0.045, L.tube), ring([0, R44.height, 0], [1, 0, 0], [0, 0, 1], 0.04, L.tube)], { close1: true });
  // the tail rotor's gearbox and hub (left side of the tail)
  if (lod !== 'far') {
    push('tail_gearbox', 'dark', tubeRings([[0.02, TAIL_HUB[1], TAIL_HUB[2]], [-0.14, TAIL_HUB[1], TAIL_HUB[2]]], 0.062, L.tube), { close0: true, close1: true });
    push('tail_rotor_hub', 'dark', tubeRings([[-0.14, TAIL_HUB[1], TAIL_HUB[2]], [-0.235, TAIL_HUB[1], TAIL_HUB[2]]], 0.038, L.tube), { close1: true });
    push('tail_guard', 'metal', tubeRings(FINS.guard, lod === 'near' ? 0.018 : 0.025, L.tube >> 1), { close0: true, close1: true });
  }
  // the skids: tubes with curled toes on two cross tubes (level under the belly, then down and out to the skids at about 45°)
  if (lod !== 'far') {
    for (const sx of [-1, 1]) {
      const x = sx * R44.skidW / 2;
      push(`skid_${sx > 0 ? 'right' : 'left'}`, 'metal', tubeRings(SKID.toe.map(([y, z]) => [x, y, z]), SKID.r, L.tube), { close0: true, close1: true });
      for (const z of SKID.cross) push(`cross_tube_${sx > 0 ? 'right' : 'left'}_${z < 0 ? 'fore' : 'aft'}`, 'metal', tubeRings(crossTube(sx, z), SKID.crossR, L.tube), { close0: true, close1: true });
    }
  } else {
    for (const sx of [-1, 1]) push(`skid_${sx > 0 ? 'right' : 'left'}`, 'metal', boxRings([sx * R44.skidW / 2 - 0.04, 0, -1.6], [sx * R44.skidW / 2 + 0.04, 0.08, 1.6]), { close0: true, close1: true });
  }
  // the lamps: the beacon on the cone, the position lights, the tail light, the nose's twin landing lights; the tailpipe
  if (lod === 'near') {
    for (const [name, c, r] of LAMPS) push(name, 'lamp', ball(c, r, 10), { close0: true, close1: true });
    push('tailpipe', 'metal', tubeRings([[0.30, 1.32, 1.95], [0.36, 1.18, 2.25], [0.36, 1.05, 2.45]], 0.042, 10), { close0: false, close1: false });
    // the antennas: a VHF blade under the cone, two whips on the cowl
    push('antenna_vhf', 'dark', [[[0, 1.66, 3.55], [0.008, 1.66, 3.62], [0, 1.65, 3.72], [-0.008, 1.66, 3.62]], [[0, 1.44, 3.75], [0.006, 1.44, 3.79], [0, 1.44, 3.83], [-0.006, 1.44, 3.79]]].map((r) => r.map(P)), { close1: true });
    for (const [z, x] of [[1.25, 0.12], [1.75, -0.12]]) push(`antenna_${z < 1.5 ? 'fore' : 'aft'}`, 'dark', tubeRings([[x, PROFILE_TOP(z) + 0.1, z], [x, PROFILE_TOP(z) + 0.62, z + 0.18]], 0.006, 4), { close1: true });
  }
  // the rotors' discs (the shader cuts them into blades and their blur): the main a shallow cone, the tail a flat disc
  const R = L.rotorR, at = (r, a) => [r * Math.sin(a), HUB.y + HUB.cone * r, -r * Math.cos(a)];
  push('main_rotor', 'rotor', R.map((r) => Array.from({ length: L.rotorN }, (_, j) => P(at(r, (2 * Math.PI * j) / L.rotorN)))));
  if (lod !== 'far') {
    const tr = R44.tailRotorD / 2, m = lod === 'near' ? 24 : 12, [hx, hy, hz] = TAIL_HUB;
    push('tail_rotor', 'tail', [0.03, tr * 0.5, tr].map((r) => Array.from({ length: m }, (_, j) => { const a = (2 * Math.PI * j) / m; return P([hx, hy + r * Math.cos(a), hz + r * Math.sin(a)]); })));
  }
  return out;
}
// the cabin's inside (near only, seen through the glass): the seats, the floor, the console and its panel, the pilot (right seat,
// a navy shirt) and a passenger (left, a red jacket), each a torso, a head with a headset and its microphone, arms and legs
function cabinInside(push) {
  const C = CABIN;
  for (const [name, a, b] of C.boxes) push(name, name.startsWith('seat') ? 'seat' : 'interior', boxRings(a, b), { close0: true, close1: true, subdiv: 1 });
  for (const who of C.people) {
    const [x, y0, z0] = who.hip, k = who.name, sx = Math.sign(x) || 1;
    // the torso: hips to shoulders, an ellipse growing then rounding at the shoulders
    const tor = [[0, 0.13, 0.1], [0.12, 0.165, 0.115], [0.3, 0.19, 0.12], [0.44, 0.2, 0.11], [0.52, 0.16, 0.09], [0.56, 0.07, 0.05]];
    push(`${k}_torso`, who.cloth, tor.map(([h, rx, rz]) => ring([x, y0 + h, z0 + who.lean * h], [1, 0, 0], [0, 0, 1], rx, 12, rz)), { close0: true, close1: true, subdiv: 1 });
    const head = [x, y0 + 0.72, z0 + who.lean * 0.72 - 0.01];
    push(`${k}_neck`, 'skin', tubeRings([[x, y0 + 0.54, z0 + who.lean * 0.54], [x, y0 + 0.64, z0 + who.lean * 0.64]], 0.05, 8), { close0: true, close1: true });
    push(`${k}_head`, 'skin', ball(head, 0.1, 12), { close0: true, close1: true, subdiv: 1 });
    // the headset: a band over the head, the ear cups, the microphone's boom to the mouth
    push(`${k}_headset_band`, 'headset', tubeRings(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (i / 8); return [head[0] + Math.cos(a) * 0.112, head[1] + Math.sin(a) * 0.112, head[2]]; }), 0.012, 5), { close0: true, close1: true });
    for (const e of [-1, 1]) push(`${k}_headset_cup_${e > 0 ? 'right' : 'left'}`, 'headset', [ring([head[0] + e * 0.095, head[1] - 0.01, head[2]], [0, 1, 0], [0, 0, 1], 0.048, 10), ring([head[0] + e * 0.135, head[1] - 0.01, head[2]], [0, 1, 0], [0, 0, 1], 0.045, 10)], { close0: true, close1: true });
    push(`${k}_mic`, 'headset', tubeRings([[head[0] + 0.12, head[1] - 0.03, head[2]], [head[0] + 0.08, head[1] - 0.08, head[2] - 0.09], [head[0] + 0.02, head[1] - 0.06, head[2] - 0.11]], 0.008, 4), { close0: true, close1: true });
    // the arms: the shoulder, the elbow, the hand (on the cyclic or in the lap); the legs: the hip, the knee, the foot on the pedals
    for (const e of [-1, 1]) {
      const sh = [x + e * 0.19, y0 + 0.5, z0 + who.lean * 0.5], el = [x + e * 0.22, y0 + 0.2, z0 - 0.2], hand = who.hands(e, x, y0, z0);
      push(`${k}_arm_${e > 0 ? 'right' : 'left'}`, who.cloth, tubeRings([sh, el, hand], 0.05, 8), { close0: true, close1: true });
      push(`${k}_hand_${e > 0 ? 'right' : 'left'}`, 'skin', ball(hand, 0.04, 8), { close0: true, close1: true });
      const hip = [x + e * 0.1, y0 + 0.06, z0 - 0.02], knee = [x + e * 0.12, y0 + 0.12, z0 - 0.46], foot = [x + e * 0.11, C.floorY + 0.06, z0 - 0.8];
      push(`${k}_leg_${e > 0 ? 'right' : 'left'}`, 'pants', tubeRings([hip, knee, foot], 0.07, 8), { close0: true, close1: true });
    }
  }
}
const PROFILE_TOP = (z) => { const S = section(z, 4); return S[1][1]; };   // the roof's height at z (the ring's top point)
const PYLON_TOP = Math.max(...PYLON.map((r) => r[2]));
// a cross tube: from one skid's saddle up and in at about 45°, level under the belly to the other side's bend (this side's half and
// the middle; the two halves meet at x = 0)
function crossTube(sx, z) {
  const x = sx * R44.skidW / 2, yb = SKID.belly(z), bend = sx * SKID.bendX;
  return [[x, SKID.saddleY, z], [x - sx * 0.12, SKID.saddleY + 0.12, z], [bend + sx * 0.08, yb - 0.08, z], [bend, yb - 0.02, z], [sx * 0.25, yb, z], [0, yb + 0.005, z]].map(P);
}

export function r44Spec() {
  const raw = { patches: ['near', 'mid', 'far'].flatMap(lodPatches) };
  const near = name => raw.patches.find(p=>p.name===name && p.lod==='near');
  function add(name,slot,rings) {
    raw.patches.push({name,slot,rings,lod:'near',close0:true,close1:true,subdiv:0});
  }
  const tube = (name,slot,pts,r,n=6)=>add(name,slot,tubeRings(pts,r,n));
  // Root each fitting inside the taper, and cap the exhaust with a dark inset.
  near('tailpipe').rings=tubeRings([[.12,1.58,1.82],[.24,1.32,1.94],[.32,1.14,2.22],[.32,1.08,2.38]],.045,10);
  tube('exhaust_liner','dark',[[.32,1.10,2.33],[.32,1.081,2.379]],.041,10);
  for (const [z,x,k] of [[1.25,.12,'fore'],[1.75,-.12,'aft']]) {
    const h=prof.top(z);
    near('antenna_'+k).rings=tubeRings([[x,h-.07,z],[x,h+.50,z+.17]],.006,5);
    tube('aerial_base_'+k,'dark',[[x,h-.075,z],[x,h+.063,z+.033]],.021);
  }
  // The shader computes blade coverage from position. Preserve boundary radius and coning.
  for (const name of ['main_rotor','tail_rotor']) {
    const p=near(name);
    p.rings=[p.rings[0],p.rings.at(-1)];
  }
  // Door hardware, real shoe soles, cyclic and headset details seen in the near cabin.
  for (const s of [-1,1]) {
    const side=s>0?'right':'left', x=s*.32;
    for(const z of [-.23,.65]) {
      const w=prof.hw(z)*.954;
      tube('handle_'+side+'_'+z,'metal',[[s*(w-.05),.94,z],[s*(w+.025),.94,z],[s*(w+.025),.94,z+.105],[s*(w-.05),.94,z+.105]],.012);
    }
    for(const d of [-1,1]) {
      const u=x+d*.11;
      add('shoe_'+side+'_'+d,'pants',boxRings([u-.054,.61,-1.235],[u+.054,.70,-1.026]));
    }
    const who=s>0?'pilot':'passenger';
    const h=near(who+'_head');
    const z0=-.31+(s>0?.08:.1)*.72;
    h.rings=h.rings.map(r=>r.map(([x,y,z])=>[x,1.64+(y-1.64)*1.13,z0+(z-z0)*1.025]));
    const oval=(part,slot,center,radii)=>add(who+'_'+part,slot,ball([0,0,0],1,12)
      .map(r=>r.map(p=>p.map((u,i)=>center[i]+u*radii[i]))));
    oval('hair','pants',[x,1.713,z0+.011],[.096,.054,.103]);
    oval('nose','skin',[x,1.629,z0-.091],[.013,.025,.025]);
    for (const q of [-1,1]) {
      oval('lens_'+q,'headset',[x+q*.044,1.657,z0-.087],[.041,.026,.018]);
      tube(who+'_temple_'+q,'headset',[[x+q*.076,1.66,z0-.09],[x+q*.10,1.66,z0]],.005);
    }
    tube(who+'_bridge','headset',[[x-.022,1.66,z0-.10],[x+.022,1.66,z0-.10]],.005);
    tube(who+'_collar',s>0?'shirt':'jacket',[[x,1.436,z0],[x,1.504,z0]],.083,10);
    if(s<0)oval('bun','pants',[x,1.68,z0+.10],[.058,.067,.06]);
    tube('belt_'+side,'headset',[[x+s*.14,1.447,-.18],[x+s*.115,1.38,-.36],[x-s*.12,1.02,-.433]],.018);
    tube('seat_rail_'+side,'interior',[[x,.594,-.48],[x,.855,-.48]],.048);
  }
  tube('cyclic','interior',[[0,.6,-.79],[0,.97,-.81],[.44,.98,-.72],[.44,1.07,-.72]],.017);
  // Join the old floating aerial and the underside of the cone.
  for (const p of near('antenna_vhf').rings[0]) p[1]+=.11;
  for (const k of ['console','panel','seat_rear_back','seat_front_right_back','seat_front_left_back'])
    near(k).subdiv=0;
  for (const k of ['seat_rear_back','seat_rear_pan','floor']) {
    const factor=k==='floor'?.56:.83;
    const part=near(k);
    part.rings=part.rings.map(r=>r.map(([x,y,z])=>[x*factor,y,k==='floor'?z*.69:z]));
  }
  // Pull back the underside of the chin panel to clear the shell.
  for (const name of ['seat_front_left_pan','seat_front_right_pan']) {
    const p=near(name);
    p.rings=p.rings.map(r=>r.map(([x,y,z])=>[x*.92,y,z]));
  }
  for (let i=0;i<5;i++) {
    const y=1.56+i*.054;
    for(const s of [-1,1]) {
      const path=[];
      for(const z of [1.25,1.44,1.66,1.91,2.08]) {
        const t=(y-prof.sh(z))/(y>prof.sh(z)?prof.top(z)-prof.sh(z):prof.sh(z)-prof.bot(z));
        const e=t>0?2.35:2.9;
        const x=prof.hw(z)*Math.pow(1-Math.pow(Math.abs(t),e),1/e);
        path.push([s*(x-.006),y,z]);
      }
      tube('engine_vent_'+i+'_'+s,'dark',path,.015,4);
    }
  }
  return raw;
}
