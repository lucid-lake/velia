// Tessie on the paddle-wheeler (v2/sim/paddleWheeler.js PADDLE_HIT, v2/sim/tessieHits.js, v2/sim/tessieSurge.js splashKinds,
// v2/living/tessie-fx.js 'sheet', render/tessie.js fsSheet): her hit box runs from the stem to the back of the wheel, so a bite at the stern, either side or the
// bow lands; a hit is never a knockdown but the player sees it: she rolls a few degrees away from the blow and rocks back, her wheel
// stops for 3 s and turns again, she runs off faster with her course bent away from Tessie, her horn's cue; the slap soaks her
// when her hull lies within the knock radius; a soaked paddle-wheeler is a target again after 6 s, not 45 s. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPaddleWheeler, paddleRoute, PADDLE, PADDLE_HIT, wheelRate } from '../sim/paddleWheeler.js';
import { createTessieHits, hullDist, graceFor, HITS, hitRule } from '../sim/tessieHits.js';
import { surgeResolve } from '../sim/tessieSurge.js';
import { POUNCE_RANKS } from '../sim/tessiePounce.js';
import { trafficOf } from '../sim/regions.js';
import { createTessieFx, SHEET } from '../living/tessie-fx.js';
import { PADDLE_LINE } from '../living/tessiePlayer.js';
import { classOf, MUST } from '../ui/leanSkipper.js';

const DEG = Math.PI / 180;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WATERS = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
// a point in her own frame (f m forward of her middle, s m to starboard) in the world
const at = (b, f, s) => ({ x: b.x + Math.sin(b.heading) * f + Math.cos(b.heading) * s, z: b.z - Math.cos(b.heading) * f + Math.sin(b.heading) * s });

test('the hit box: the stem to the back of the wheel (not 42 m about her middle); a bite at the stern behind the wheel, either side and the bow lands', () => {
  const S = createPaddleWheeler({ x: 100, z: -50, headingDeg: 30, kn: 0 });
  const [e] = S.targets(), b = S.boat;
  assert.equal(e.L, PADDLE_HIT.fore + PADDLE_HIT.aft); assert.equal(e.B, PADDLE.beam);
  assert.equal(PADDLE_HIT.aft, PADDLE.wheel.z + PADDLE.wheel.r + 0, 'the box ends at the back of the wheel');
  // the hull's ends sit on the box's: the stem and the wheel's back are 0 m from it, a point 1 m past either is 1 m off
  for (const [f, d] of [[-PADDLE_HIT.aft, 0], [-PADDLE_HIT.aft - 1, 1], [PADDLE_HIT.fore, 0], [PADDLE_HIT.fore + 1, 1], [0, -PADDLE.beam / 2]]) {
    const p = at(b, f, 0); assert.ok(Math.abs(Math.max(d, hullDist(p.x, p.z, e)) - d) < 1e-6, `${f} m: ${hullDist(p.x, p.z, e)}`);
  }
  // her head at the surface 1.8 m behind the wheel, 1.5 m off either side, 1.5 m off the stem (unlocked: touchM 2.0) → a hit each
  const spots = { stern: at(b, -PADDLE_HIT.aft - 1.8, 0.5), port: at(b, -6, -PADDLE.beam / 2 - 1.5), starboard: at(b, 12, PADDLE.beam / 2 + 1.5), bow: at(b, PADDLE_HIT.fore + 1.5, 0) };
  for (const [name, p] of Object.entries(spots)) {
    const H = createTessieHits(), r = H.contact({ x: p.x, y: 0, z: p.z, locked: false }, S.targets(), 0);
    assert.equal(r.hit?.id, 'paddle', `${name}: ${JSON.stringify(r)}`);
  }
  // the old box (42 m about her middle) missed the stern: the same head is 4.3 m from it
  const old = { ...e, x: b.x, z: b.z, L: PADDLE.length - 4 };
  assert.ok(hullDist(spots.stern.x, spots.stern.z, old) > HITS.lock.hitM, 'the old box missed a bite behind the wheel');
  // the spine's hold keeps her outside the hull and still within the locked bite's reach of it (at the stern and abeam)
  const H = createTessieHits(), N = 8, spine = new Float32Array(N * 8);
  for (const [f, s] of [[-PADDLE_HIT.aft - 0.2, 0], [0, -PADDLE.beam / 2 + 0.5]]) {
    for (let i = 0; i < N; i++) { const p = at(b, f - (s ? 0 : i), s - (s ? i : 0)); spine[i * 8] = p.x; spine[i * 8 + 1] = -0.2; spine[i * 8 + 2] = p.z; }
    H.holdOff(spine, 19.6, S.targets(), () => 0.5);
    const d = hullDist(spine[0], spine[2], e);
    assert.ok(d > 0 && d <= HITS.lock.hitM, `held ${d.toFixed(2)} m off the hull (locked bite ${HITS.lock.hitM} m)`);
  }
});

test('a hit: never knocked down; she rolls about 4 degrees away from the blow and rocks back (a damped spring); her wheel stops 3 s, then turns again; the horn cue', () => {
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 6 });
  for (let i = 0; i < 30; i++) S.post(1 / 30);
  assert.equal(S.hit('paddle', 'knock'), false, 'no knockdown for a 46 m hull');
  assert.equal(S.boat.react, null);
  const w0 = S.boat.wheelRate;
  assert.equal(S.hit('paddle', hitRule('paddle'), -1), true);
  assert.equal(S.stats.splashes, 1); assert.equal(S.boat.hornT, S.t); assert.equal(S.boat.splashT, S.t);
  let peak = 0, back = 0, peakT = 0, t = 0;
  const wheel = [];
  for (let i = 0; i < 30 * 40; i++) {
    S.post(1 / 30); t += 1 / 30;
    if (S.boat.heel < peak) { peak = S.boat.heel; peakT = t; }
    back = Math.max(back, S.boat.heel);
    wheel.push([t, S.boat.wheelRate]);
  }
  assert.ok(peak / DEG < -3.5 && peak / DEG > -4.5, `the first roll: ${(peak / DEG).toFixed(2)} deg to port (away from a blow on her starboard side)`);
  assert.ok(peakT > 1 && peakT < 2.5, `it peaks ${peakT.toFixed(2)} s after the blow`);
  assert.ok(back / DEG > 1.5, `she rocks back past upright: ${(back / DEG).toFixed(2)} deg`);
  assert.ok(Math.abs(S.boat.heel) / DEG < 0.1, `settled after 40 s: ${(S.boat.heel / DEG).toFixed(3)}`);
  const rate = (s) => wheel.find(([tt]) => tt >= s)[1];
  assert.ok(rate(2.0) < 0.05 * w0 && rate(2.9) < 0.05 * w0, `the wheel stopped through 2-3 s: ${rate(2.0).toFixed(3)}, ${rate(2.9).toFixed(3)} of ${w0.toFixed(2)}`);
  assert.ok(rate(5) > 0.8 * wheelRate(S.boat.v) && rate(5) > 0.7 * w0, `turning again by 5 s: ${rate(5).toFixed(2)}`);
  // a second hit while she reacts kicks the roll again
  S.hit('paddle', 'splash', 1); for (let i = 0; i < 45; i++) S.post(1 / 30);
  assert.ok(S.boat.heel / DEG > 3, `the second roll: ${(S.boat.heel / DEG).toFixed(2)}`);
});

test('her run after a hit (routed): she coasts while her wheel is stopped, then runs off faster than her cruise, her course bent away from Tessie; her own accel', () => {
  const route = paddleRoute(trafficOf(WATERS, 'paddle')[0]);
  const run = (hitIt) => {
    const S = createPaddleWheeler({ route, hour: 13, seed: 1, tauS: 420 });
    for (let i = 0; i < 300; i++) S.post(0.1);
    if (S.boat.mode !== 'run') return null;
    const b0 = { x: S.boat.x, z: S.boat.z, heading: S.boat.heading, v: S.boat.v };
    if (hitIt) S.hit('paddle', 'splash', -1, { flee: 1 });   // Tessie on her port side: she rolls to port, bends to starboard
    const out = { b0, v: [], lat: 0, dvMax: 0 };
    let vPrev = S.boat.v;
    for (let i = 0; i < 300; i++) {
      S.post(0.1); out.v.push(S.boat.v); out.dvMax = Math.max(out.dvMax, Math.abs(S.boat.v - vPrev) / 0.1); vPrev = S.boat.v;
      out.lat = Math.max(out.lat, S.boat.lat ?? 0);
    }
    out.end = { x: S.boat.x, z: S.boat.z };
    return out;
  };
  const a = run(false), h = run(true);
  assert.ok(a && h, 'under way at the hit');
  assert.ok(h.v[25] <= h.b0.v + 1e-9 && h.v[25] > h.b0.v - 0.25, `coasting with the wheel stopped: ${h.b0.v.toFixed(2)} → ${h.v[25].toFixed(2)} m/s`);
  assert.ok(Math.max(...h.v) > Math.max(...a.v) + 0.3, `she runs off faster: ${Math.max(...h.v).toFixed(2)} vs ${Math.max(...a.v).toFixed(2)} m/s`);
  assert.ok(h.dvMax <= 0.06, `never faster than her own accel: ${h.dvMax.toFixed(3)} m/s²`);
  assert.ok(h.lat > 10 && h.lat <= PADDLE_HIT.bendM + 1e-6, `her course bent to starboard, away from Tessie: ${h.lat.toFixed(1)} m`);
  const f = { x: Math.sin(h.b0.heading), z: -Math.cos(h.b0.heading) }, side = (o) => (o.end.x - o.b0.x) * -f.z + (o.end.z - o.b0.z) * f.x;
  assert.ok(side(h) > side(a) + 5, `she ends up to starboard of her plain run: ${(side(h) - side(a)).toFixed(1)} m`);
});

test('the review row (straight): she turns away from the blow by PADDLE_HIT.turnDeg at her turn rate, and speeds up', () => {
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 6 });
  S.hit('paddle', 'splash', 1, { flee: -1 });
  const v0 = S.boat.v;
  for (let i = 0; i < 30 * 30; i++) S.post(1 / 30);
  assert.ok(Math.abs(S.boat.heading / DEG + PADDLE_HIT.turnDeg) < 0.01, `turned to port: ${(S.boat.heading / DEG).toFixed(2)}`);
  assert.ok(S.boat.v > v0, `faster: ${v0.toFixed(2)} → ${S.boat.v.toFixed(2)}`);
});

test('the slap soaks her when her hull (not her far middle) lies within the knock radius; a soaked paddle-wheeler is a target again after 6 s', () => {
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 4 });
  const [e] = S.targets(), row = POUNCE_RANKS[1];
  const slapAt = { x: -PADDLE.beam / 2 - 7, z: 4 };   // 7 m off her port side, 7.3 m from her middle in x only (her middle is 7 m+ away)
  const hullD = () => Math.max(0, hullDist(slapAt.x + 2, slapAt.z, e));   // her body 2 m nearer the hull than the ring's middle
  const p = surgeResolve(slapAt, [e], row, { hullD });
  assert.equal(p.splashes.length, 1); assert.equal(p.splashes[0].id, 'paddle'); assert.equal(p.knock, null); assert.deepEqual(p.heels, []);
  assert.equal(p.splashes[0].side, 1, 'she rolls away from the slap (to starboard)');
  assert.deepEqual(surgeResolve(slapAt, [e], row, { hullD, grace: () => true }).splashes, [], 'never in its grace');
  assert.deepEqual(surgeResolve({ x: -40, z: 0 }, [e], row, { hullD: () => 30 }).splashes, [], 'a hull past the knock radius: no soak');
  // the grace: 6 s for her, 45 s for a knockdown
  assert.equal(graceFor('paddle'), HITS.splashGraceS); assert.equal(graceFor('sail'), HITS.graceS); assert.ok(HITS.splashGraceS <= 6);
  const H = createTessieHits(), head = at(S.boat, 0, -PADDLE.beam / 2 - 1);
  assert.equal(H.contact({ x: head.x, y: 0, z: head.z }, S.targets(), 0).hit?.id, 'paddle');
  assert.equal(H.contact({ x: head.x, y: 0, z: head.z }, S.targets(), 3).hit, null, 'in her grace 3 s later');
  assert.equal(H.contact({ x: head.x, y: 0, z: head.z }, S.targets(), 6.5).hit?.id, 'paddle', 'a target again 6.5 s later');
});

test('the soak\'s look and line: a thin sheet up her side arching in over the rail, torn at its edge into droplets that fall back; water runs off the decks after; no mist; "Paddle-wheeler soaked. +N XP", said at once', () => {
  const fx = createTessieFx({ seed: 3 }), out = new Float32Array(SHEET.max * (SHEET.ns - 1) * (SHEET.nq - 1) * 6 * SHEET.floats);
  fx.skill('sheet', { x: 0, z: 0, nx: 1, nz: 0, len: 16, edges: PADDLE.decks.slice(0, 2), railY: PADDLE.decks[0] + 1.05, s: 1 });
  assert.equal(fx.sheets.length, 1); assert.equal(fx.mists.length, 0, 'no fog sprite');
  const at = (sec) => { while (fx.sheets[0] && fx.sheets[0].age < sec - 1e-9) fx.step(1 / 60, { visible: false }); const n = fx.sheetMesh(out), live = [];
    for (let v = 0; v < n; v++) { const o = v * SHEET.floats; if (out[o + 3] > 0.05) live.push({ x: out[o], y: out[o + 1], z: out[o + 2], k: out[o + 3], w: out[o + 7] }); } return { n, live }; };
  const a = at(0.4), b = at(0.85), c = at(1.3);
  // the run-off by then: drops just outboard of the skin, leaving the deck edges and the scuppers
  const run = fx.drops.filter((d) => d.x < 0.05 && d.x > -2.5 && d.y > 0.3); assert.ok(run.length > 20, `run-off: ${run.length}`);
  assert.ok(a.live.length > b.live.length && b.live.length > c.live.length && c.live.length > 0, `it tears away: ${a.live.length} → ${b.live.length} → ${c.live.length} live vertices`);
  const top = Math.max(...b.live.map((p) => p.y)), over = b.live.filter((p) => p.y > PADDLE.decks[0] + 1.0 && p.x > 1.0);
  assert.ok(top > PADDLE.decks[0] + 1.0 && top < PADDLE.decks[2], `up past the main deck's rail, under the sun deck: ${top.toFixed(2)} m`);
  assert.ok(over.length > 20, `arching in over the rail: ${over.length} vertices inboard above it`);
  const zs = b.live.map((p) => p.z); assert.ok(Math.max(...zs) - Math.min(...zs) > 12, 'along the hull');
  const white = b.live.filter((p) => p.w > 0.5).length / b.live.length;
  assert.ok(white < 0.35, `mostly clear water, white only where it breaks: ${(white * 100).toFixed(0)} % white`);
  assert.ok(fx.drops.some((d) => d.y > PADDLE.decks[0] && d.vy < 0), 'droplets off its torn edge falling back');
  at(1.7); assert.equal(fx.sheets.length, 0, 'gone after its life');
  assert.equal(fx.mists.length, 0, 'still no mist');
  assert.equal(PADDLE_LINE.text(10), 'Paddle-wheeler soaked. +10 XP'); assert.equal(PADDLE_LINE.text(null), 'Paddle-wheeler soaked.');
  assert.equal(classOf(PADDLE_LINE.kind), MUST, 'the answer to the player\'s strike: shown at once');
});
