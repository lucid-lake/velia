// The console's toggle switches as a boat's switch panel (render/cockpit/switches.js, the throw in render/cockpit/rig.js): each bat
// stands above its engraved word, never over a word, thrown on or off, on the page's own edited bake (render/cockpit.js editCockpit)
// at desktop and iPad sizes; the words sit on one line with REEF's, inside the panel's black recess.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCockpit, composeNodes } from '../render/cockpit/asset.js';
import { createCockpitRig } from '../render/cockpit/rig.js';
import { cockpitBake, editCockpit } from '../render/cockpit.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = async (k) => parseCockpit(gunzipSync(readFileSync(resolve(ROOT, `v2/assets/cockpit/${k}.ckb.gz`))));
// desktop 16:9 at two sizes, iPads in landscape (Air 1180 x 820, Pro 1366 x 1024, the 4:3 1024 x 768), a 21:9 desktop (the wide bake)
const SIZES = [[1280, 720], [1920, 1080], [1180, 820], [1366, 1024], [1024, 768], [2560, 1080]];
// off: nothing lit, no cap button; on: every bat up and DAWN's button and placard out on the cap (at anchor after dark)
const STATES = {
  off: { toggles: { sails: false, moor: false, anchor: false, reef: 1 / 3 }, pro: { open: false, lit: {} }, moor: null },
  on: { toggles: { sails: true, moor: true, anchor: true, reef: 1 }, pro: { open: false, lit: {} }, moor: 'dawn' },
};

function scene(a, w, h) {
  const J = a.json, R = J.roles, P = a.streams.position;
  const rig = createCockpitRig(J, { coverFrames: a.coverFrames });
  rig.layout({ w, h });
  const sub = (i) => { const out = new Set([i]); for (let k = i + 1; k < J.nodes.length; k++) if (out.has(J.nodes[k].parent)) out.add(k); return out; };
  // a set of nodes' drawn meshes on screen: the box of their vertices through the rig's camera, css px (null when none is drawn)
  const box = (nodes) => {
    rig.compose();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const m of J.meshes) {
      if (!nodes.has(m.node) || !rig.visible[m.node]) continue;
      for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
        const q = rig.projectNode(m.node, [P[3 * v], P[3 * v + 1], P[3 * v + 2]]);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
    }
    return x1 < x0 ? null : { x0, y0, x1, y1 };
  };
  const bats = { ...Object.fromEntries(Object.entries(R.toggles).filter(([, t]) => !t.rotary).map(([id, t]) => [id, sub(t.pivot)])), ...(R.pro?.toggle ? { pro: sub(R.pro.toggle.pivot) } : {}) };
  return { rig, R, box, bats };
}

test('every toggle\'s bat clears every word on the console, thrown off and on, at desktop and iPad sizes', async () => {
  for (const [w, h] of SIZES) {
    const k = cockpitBake({ w, h });
    const a = await load(k);
    editCockpit(a);
    const { rig, R, box, bats } = scene(a, w, h);
    for (const [state, s] of Object.entries(STATES)) {
      for (let i = 0; i < 60; i++) rig.set({ sink: 0, ...s }, 1 / 30);   // the bats' throw eases: settle it
      const words = R.labels.map((L) => ({ text: L.text, b: box(new Set([L.mesh])) })).filter((x) => x.b);
      assert.ok(words.some((x) => x.text === 'MOOR') && words.some((x) => x.text === 'ANCHOR'), `${w}x${h}: the panel's words are drawn`);
      if (state === 'on') assert.ok(words.some((x) => x.text === 'DAWN'), `${w}x${h}: DAWN's placard is out`);
      for (const [id, nodes] of Object.entries(bats)) {
        const b = box(nodes);
        assert.ok(b, `${w}x${h} ${state}: ${id}'s bat is drawn`);
        for (const { text, b: L } of words) {
          const ox = Math.min(b.x1, L.x1) - Math.max(b.x0, L.x0), oy = Math.min(b.y1, L.y1) - Math.max(b.y0, L.y0);
          const r = (q) => [q.x0, q.y0, q.x1, q.y1].map(Math.round);
          assert.ok(ox <= 0 || oy <= 0, `${w}x${h} (${k}) ${state}: ${id}'s bat [${r(b)}] over ${text} [${r(L)}] by ${ox.toFixed(1)} x ${oy.toFixed(1)} px`);
        }
        // and above its own word, as a panel's toggle stands over its engraved plate
        const off = (q) => Math.abs((q.x0 + q.x1) / 2 - (b.x0 + b.x1) / 2);
        const own = words.filter((x) => x.text === (id === 'pro' ? 'PRO' : id.toUpperCase())).sort((p, q) => off(p.b) - off(q.b))[0];
        assert.ok(own && b.y1 < own.b.y0 && b.x1 > own.b.x0 && b.x0 < own.b.x1, `${w}x${h} ${state}: ${id}'s bat stands above its word`);
      }
    }
  }
});

test('the panel\'s words sit on one line with REEF\'s word, inside the black recess', async () => {
  for (const k of ['desktop', 'wide']) {
    const a = await load(k);
    editCockpit(a);
    const J = a.json, R = J.roles, P = a.streams.position, W = composeNodes(J.nodes);
    const yRange = (node) => {   // a node's meshes' height range in the root's frame, m
      let lo = Infinity, hi = -Infinity;
      const o = 16 * node;
      for (const m of J.meshes) if (m.node === node) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
        const y = W[o + 1] * P[3 * v] + W[o + 5] * P[3 * v + 1] + W[o + 9] * P[3 * v + 2] + W[o + 13];
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      return [lo, hi];
    };
    const word = (text) => R.labels.find((L) => L.text === text && L.plateNode == null && !L.cap).mesh;
    const reef = yRange(word('REEF · 0'));
    // the recess: the powder-coated plate behind the panel's face, under the bats
    const powder = J.meshes.filter((m) => J.materials[m.mat].name === 'ck_powder' && m.node !== R.moor?.plate && !(R.moor && J.nodes[m.node].parent === R.moor.plate));
    let floor = Infinity; for (const m of powder) for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { const x = P[3 * v]; if (x > 1.0 && x < 2.0) floor = Math.min(floor, P[3 * v + 1]); }
    for (const text of ['SAILS', 'MOOR', 'ANCHOR']) {
      const [lo, hi] = yRange(word(text));
      const f = (a, b) => `${a.toFixed(3)}..${b.toFixed(3)}`;
      assert.ok(Math.abs(lo - reef[0]) < 0.005 && Math.abs(hi - reef[1]) < 0.005, `${k}: ${text} on REEF's line (${f(lo, hi)} vs ${f(...reef)} m)`);
      assert.ok(lo >= floor - 1e-3, `${k}: ${text} inside the recess (its foot ${lo.toFixed(3)} m, the recess ${floor.toFixed(3)} m)`);
    }
  }
});
