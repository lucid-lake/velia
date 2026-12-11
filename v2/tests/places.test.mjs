// The other starts' places in the harbour's detail (render/placeMesh.js, render/places.js; tools/v2-places-bake.mjs): the plans match
// their bake; each mesh builds with its parts in the order the draw needs; the beach gear has real sizes and no toy colours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPlace, earClip, PLACE, CLOTH, CAST_FLOATS } from '../render/placeMesh.js';
import { PLACES, PLACE_RANGE, PLACE_CAST_WGSL } from '../render/places.js';
import { PART, STRIDE } from '../render/harbourMesh.js';
import { CLOTH_HEX, HARBOUR_WGSL } from '../render/harbour.js';
import { bakePlaces, PLACE_FILES } from '../../tools/v2-places-bake.mjs';
import { rowsOf } from '../sim/mooredFleet.js';
import { obstaclesOf, hullBox, polysHit, polyGap, SLIP_FIT } from '../sim/slipFit.js';

const plan = (id) => JSON.parse(readFileSync(PLACE_FILES[id], 'utf8'));
const Z = plan('zephyr'), T = plan('tahoecity'), E = plan('emerald');

test('the shipped plans are the bake\'s', async () => {
  const fresh = await bakePlaces();
  for (const id of Object.keys(PLACE_FILES)) assert.equal(readFileSync(PLACE_FILES[id], 'utf8'), fresh[id], `place-${id}.json`);
});

test('each place builds: what casts first, then what is seen from far, then the beach gear; inside its box', () => {
  for (const [P, row] of [[Z, PLACES[0]], [T, PLACES[1]]]) {
    assert.equal(P.id, row.id);
    const M = buildPlace(P, { tier: 'full' }), L = buildPlace(P, { tier: 'lite' });
    assert.equal(M.V.byteLength, M.verts * STRIDE);
    assert.ok(M.shadowCount > 0 && M.shadowCount % 3 === 0 && M.shadowCount <= M.farCount && M.farCount % 3 === 0 && M.farCount < M.I.length, `${M.shadowCount} ≤ ${M.farCount} < ${M.I.length}`);
    assert.ok(M.I.every((i) => i < M.verts), 'every index a vertex');
    assert.ok(M.I.length / 3 < 120000 && L.I.length < M.I.length * 0.75, `${M.I.length / 3} triangles (lite ${L.I.length / 3})`);   // (Tahoe City's Lighthouse pier about 6,400 of them)
    const [x0, z0, x1, z1] = row.box;
    assert.ok(M.box[0] >= x0 - 20 && M.box[3] <= x1 + 20 && M.box[2] >= z0 - 20 && M.box[5] <= z1 + 20, `the mesh ${M.box.map(Math.round)} inside the place's box`);
    assert.ok(M.cast.count % 3 === 0 && M.cast.count > 60 && M.cast.V.length === M.cast.count * CAST_FLOATS, 'the cast shadows\' outlines');
    // a cast vertex: its height over its plane is real (under a canopy's peak), its plane's slope a beach's
    for (let i = 0; i < M.cast.count; i++) { const o = i * CAST_FLOATS, h = M.cast.V[o + 1], gx = M.cast.V[o + 4], gz = M.cast.V[o + 5], w = M.cast.V[o + 6]; assert.ok(h >= 0 && h < 3.2 && Math.hypot(gx, gz) < 0.2 && w >= 0 && w <= 1); }
    // the beach gear lies past farCount: no cloth before it
    const part = new Uint8Array(M.V), far = new Set(); for (let k = 0; k < M.farCount; k++) far.add(part[M.I[k] * STRIDE + 16]);
    assert.ok(!far.has(PART.cloth) || P.shore, 'no beach cloth in the far draw');   // (Zephyr's store has patio umbrellas: canopy parts, not cloth)
    assert.ok(!far.has(PART.cloth));
    const all = new Set(); for (let k = 0; k < M.verts; k++) all.add(part[k * STRIDE + 16]);
    for (const k of ['cloth', 'tube', 'deck', 'pile', 'wall', 'roof']) assert.ok(all.has(PART[k]), `${P.id} has ${k}`);
  }
});

test('Zephyr Cove: the pier on its bents with its head, shed, float and gangway; the store and the shack; the rental craft; a few real groups', () => {
  const M = buildPlace(Z, { tier: 'full' }), c = M.counts;
  assert.equal(c.buildings, 3, 'the store, the shack, the head\'s shed');
  assert.ok(c.piles >= Z.pier.bents.length * 2 + 20, `${c.piles} log piles`);
  assert.equal(c.gangways, 1); assert.ok(c.lamps >= 3 && c.kayaks >= 10 && c.pedalBoats === 4);
  assert.equal(c.umbrellas + c.canopies, Z.groups.length, 'every spot has its shade: no towels alone (flat tiles from the air)');
  assert.ok(Z.groups.length <= 50 && c.umbrellas >= 15 && c.canopies >= 3, `${c.umbrellas} umbrellas, ${c.canopies} canopies: a few camps, not a carpet`);
  assert.ok(c.chairs >= c.umbrellas && c.towels >= 30);
  assert.ok(M.shade && M.shade.count > 10, 'the rental craft\'s contact shade');
  // the deck's top at 2 m; nothing of the mesh under the bed's reach or over a lamp post
  assert.ok(M.box[1] > -9 && M.box[4] < 12);
});

// the Lighthouse Center's pier (v2/towns/buildings.js TC_PIER): the place draws it, the shared shore pack leaves its segments; its head's
// lake face is OSM's (the north-shore paddle-wheeler's berth lies 4.2-4.6 m off it: v2/tests/lake-life.test.mjs), its walk out on bents
test('Tahoe City\'s Lighthouse pier: a timber walk on bents out to an L head along OSM\'s face, the slips\' fingers on its shore side; the shore pack holds none of it', async () => {
  const P = T.lpier, H = P.head, { TC_PIER, inTcPier } = await import('../towns/buildings.js');
  assert.ok(Math.hypot(H.face[0] - TC_PIER.face[0][0], H.face[1] - TC_PIER.face[0][1]) < 0.01, 'the head from OSM\'s corner');
  const ez = [-P.dir[1], P.dir[0]], end = [H.face[0] + ez[0] * H.across, H.face[1] + ez[1] * H.across];
  assert.ok(Math.hypot(end[0] - TC_PIER.face[1][0], end[1] - TC_PIER.face[1][1]) < 0.05, 'the face runs to the head\'s far end');
  assert.ok(P.len > 80 && P.bents.length >= 12 && P.bents.every(([s, bed]) => s > P.from && s < P.len - H.along && bed < P.deckY - 0.5), `${P.bents.length} bents on ${P.len} m`);
  assert.ok(H.fingers.length === 5 && H.fingers.every(([u]) => u > 0 && u < H.across), 'the five slips\' fingers along the head');
  assert.ok(H.piles.length >= 12 && H.piles.every(([, , bed]) => bed < -1), 'the head on its piles in the lake');
  const { decodeShore, MESH } = await import('../towns/format.js'), { gunzipSync } = await import('node:zlib');
  const S = decodeShore(new Uint8Array(gunzipSync(readFileSync(new URL('../assets/towns/shore.vsh.gz', import.meta.url))))), m = S.meshes[MESH.box];
  for (let k = 0; k < m.count; k++) { const i = m.first + k; assert.ok(!inTcPier(S.mats[i * 12 + 9], S.mats[i * 12 + 11]), `shore deck ${i} on the place's pier`); }
});

// Emerald Bay's piers: OSM's lines as timber walks on capped bents (no head, no building, no flag), inside the place's box and drawn
// whole at every range (no beach gear: the far draw is the mesh); the bents' piles reach the bed, the outer bent at the head
test('Emerald Bay: its piers as timber walks on capped bents, nothing standing on them; Vikingsholm\'s worn', () => {
  const row = PLACES.find((r) => r.id === 'emerald');
  assert.equal(E.id, 'emerald'); assert.equal(E.piers.length, 15);
  for (const tier of ['full', 'lite']) {
    const M = buildPlace(E, { tier });
    assert.ok(M.shadowCount > 0 && M.farCount === M.I.length && M.cast.count === 0, `${tier}: decks cast; the whole mesh in the far draw`);
    assert.equal(M.counts.buildings, 0, 'no building on a pier');
    assert.ok(M.I.length / 3 < 40000, `${M.I.length / 3} triangles`);
    const [x0, z0, x1, z1] = row.box;
    assert.ok(M.box[0] >= x0 - 20 && M.box[3] <= x1 + 20 && M.box[2] >= z0 - 20 && M.box[5] <= z1 + 20, `the mesh ${M.box.map(Math.round)} inside the place's box`);
    assert.ok(M.box[4] < 3.2, `nothing stands more than a ladder's rail over a deck (${M.box[4].toFixed(2)} m)`);
    const part = new Uint8Array(M.V), all = new Set(); for (let k = 0; k < M.verts; k++) all.add(part[k * STRIDE + 16]);
    for (const k of ['wall', 'roof', 'cloth', 'glass']) assert.ok(!all.has(PART[k]), `no ${k}`);
    const onSand = E.piers.reduce((a, q) => a + q.bents.filter(([, bed]) => bed > q.deckY - q.landM).length, 0);
    assert.equal(M.counts.piles, E.piers.reduce((a, q) => a + q.bents.length * 2, 0) - onSand * 2, 'two log piles a bent in the water');
    assert.equal(M.counts.sleepers, onSand, 'a mudsill and its posts under each bent on the beach');
  }
  for (const q of E.piers) {
    assert.ok(q.bents.length >= 4 && q.bents.every(([s, bed]) => s > q.from && s <= q.len && bed < q.deckY - 0.2), `${q.name}: ${q.bents.length} bents`);
    assert.ok(q.len - q.bents.at(-1)[0] < 1, `${q.name}: a bent under its head`);
    // no deck span unsupported: from where the deck meets the ground (its landward end) bent to bent, sleeper or piles, at most 4 m
    const at = [q.from, ...q.bents.map(([s]) => s)]; let worst = 0;
    for (let i = 1; i < at.length; i++) worst = Math.max(worst, at[i] - at[i - 1]);
    assert.ok(worst <= 4, `${q.name}: its longest unsupported span ${worst.toFixed(2)} m`);
  }
});

// Vikingsholm's worn pier ("in a state of deterioration"): planks gone from its deck and broken pile tops standing proud of it,
// against the same pier sound
test('Emerald Bay: Vikingsholm\'s pier worn: fewer deck planks, broken piles standing proud', () => {
  const V = E.piers.find((q) => q.name === 'vikingsholm'), one = (wear) => ({ ...E, piers: [{ ...V, wear }] });
  assert.equal(V.wear, 1);
  const stats = (M, y) => {   // the deck's top area (the timber's up faces at the deck's height) and the piles standing over it
    const pos = new Float32Array(M.V), u8 = new Uint8Array(M.V), F = STRIDE / 4; let top = 0, proud = 0;
    for (let t = 0; t < M.I.length; t += 3) {
      const v = [0, 1, 2].map((k) => M.I[t + k]), p = v.map((i) => [pos[i * F], pos[i * F + 1], pos[i * F + 2]]);
      if (v.every((i) => u8[i * STRIDE + 16] === PART.pile) && p.some((q) => q[1] > y + 0.12)) proud++;
      if (v.some((i) => u8[i * STRIDE + 16] !== PART.timber)) continue;
      if (p.every((q) => Math.abs(q[1] - y) < 0.01)) { const a = [p[1][0] - p[0][0], p[1][2] - p[0][2]], b = [p[2][0] - p[0][0], p[2][2] - p[0][2]]; top += Math.abs(a[0] * b[1] - a[1] * b[0]) / 2; }
    }
    return { top, proud };
  };
  const worn = stats(buildPlace(one(1)), V.deckY), sound = stats(buildPlace(one(0)), V.deckY);
  assert.ok(worn.top < sound.top * 0.93, `planks gone: the deck's top ${worn.top.toFixed(1)} m² against ${sound.top.toFixed(1)} m² sound`);
  assert.ok(worn.proud > 20 && sound.proud === 0, `broken pile tops over the deck (${worn.proud} triangles; sound ${sound.proud})`);
});

test('Tahoe City: OSM\'s dock outlines filled as decks, the breakwater, the fuel dock\'s kiosk, guide piles, Commons Beach\'s groups', () => {
  const M = buildPlace(T, { tier: 'full' }), c = M.counts;
  assert.ok(c.docks >= T.docks.length + T.walks.length + 1); assert.equal(c.fingers, T.fingers.length); assert.ok(c.fingers > 150, `${c.fingers} fingers`); assert.equal(c.piles, T.piles.length + T.lpier.bents.length * 2 + T.lpier.head.piles.length + T.lpier.head.fingers.length * 2); assert.equal(c.buildings, 3 + T.buildings.length, 'the kiosk, its store shed, the pier\'s shed, the waterfront\'s buildings');
  assert.ok(T.buildings.length >= 6 && T.buildings.every((b) => b.wings.length >= 2 && b.wings.every((w) => w.y >= w.base && w.y > 0.5 && Math.abs(Math.hypot(...w.dir) - 1) < 0.01)), 'each a plan of wings on its ground');
  assert.ok(T.fuel.link && T.fuel.link[1] > T.fuel.wid / 2, 'the fuel dock is joined to a dock');
  assert.ok(T.groups.length >= 6 && T.groups.length <= 32 && c.umbrellas >= 2);
  // every outline is covered by its triangles (ear clipping: n − 2 a ring, the same area)
  for (const ring of T.docks) {
    const tris = earClip(ring), area = (q) => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length]; a += p[0] * r[1] - r[0] * p[1]; } return Math.abs(a) / 2; };
    const sum = tris.reduce((s, [a, b, c2]) => s + area([ring[a], ring[b], ring[c2]]), 0);
    // (an outline that crosses itself at a finger's root is covered twice there: no upper bound)
    assert.ok(sum > 0.9 * area(ring) && tris.length >= 0.8 * (ring.length - 2), `a dock of ${ring.length} corners: ${tris.length} triangles, ${sum.toFixed(1)} of ${area(ring).toFixed(1)} m²`);
  }
});

test('real sizes and no toy colours: a 2 m umbrella, a 3 m canopy; every cloth muted, none white, none saturated', () => {
  assert.ok(PLACE.umbrella.R[0] >= 0.85 && PLACE.umbrella.R[1] <= 1.3 && PLACE.umbrella.H[1] <= 2.3 && PLACE.canopy.half === 1.5 && PLACE.chair.w < 0.65);
  assert.equal(CLOTH_HEX.length, 16);
  for (const h of CLOTH_HEX) {
    const [r, g, b] = [(h >> 16) & 255, (h >> 8) & 255, h & 255], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    assert.ok(mx <= 200, `#${h.toString(16)}: no white, no bright cloth`);
    assert.ok(0.2126 * r + 0.7152 * g + 0.0722 * b <= 145, `#${h.toString(16)}: no near-white canvas or tan (a sunlit umbrella must not glow)`);
    assert.ok((mx - mn) / mx <= 0.65, `#${h.toString(16)}: not saturated`);
  }
  assert.ok((CLOTH.striped & 15) === 0 && (CLOTH.towel & 31) === 0);
  assert.ok(PLACE_RANGE.draw > PLACE.propsM && PLACE_RANGE.load >= PLACE_RANGE.draw);
  // the shaders name the new parts and the cast draw's plane
  const w = HARBOUR_WGSL('struct Frame { x: f32 }');
  assert.ok(w.includes(`case ${PART.cloth}u`) && w.includes(`case ${PART.tube}u`));
  assert.ok(PLACE_CAST_WGSL('').includes('fn vs(@location(0) p: vec3f, @location(1) g: vec3f, @location(2) w: f32)'));
});

test('Tahoe City: every slip boat lies in clear water: her hull box crosses no deck, finger, walkway, breakwater or fuel dock, and no other boat\'s', () => {
  const box = PLACES[1].box, boats = rowsOf(JSON.parse(readFileSync(new URL('../assets/towns/moored.json', import.meta.url), 'utf8')))
    .filter((r) => r.kind !== 'ball' && r.heading != null && r.x > box[0] && r.x < box[2] && r.z > box[1] && r.z < box[3]);
  const obs = obstaclesOf(T), hulls = boats.map((r) => hullBox(r));
  assert.ok(boats.length >= 90, `${boats.length} slip boats`);
  hulls.forEach((R, i) => {
    const o = obs.find((q) => polysHit(R, q.poly));
    assert.ok(!o, `boat ${i} at ${boats[i].x}, ${boats[i].z} crosses a ${o?.kind}`);
    assert.ok(Math.min(...obs.map((q) => polyGap(R, q.poly))) <= 1.2, `boat ${i} floats off every dock`);
    for (let j = i + 1; j < hulls.length; j++) assert.ok(!polysHit(R, hulls[j]), `boats ${i} and ${j} overlap`);
  });
  assert.ok(SLIP_FIT.floatMaxM <= 1.2);
});
