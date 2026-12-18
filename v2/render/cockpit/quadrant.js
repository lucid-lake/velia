// All dimensions in mm. The crown shares the stem pivot, so the boot
// follows its slot through full travel. Keep the switch face at z = 65.
import profiles from './fittings.json' with { type: 'json' };
import { turn } from './fittings.js';

function shell(body, trim, slot, pivot) {
  const steps = 12, radius = 65 * Math.SQRT2;
  // Section from the front of the pedestal over the crown to the back.
  const section = [[0, 65, 0, 1]];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI * (0.25 - i / (2 * steps)), c = Math.cos(a), s = Math.sin(a);
    section.push([pivot + radius * c, radius * s, c, s]);
  }
  section.push([0, -65, 0, -1]);

  function strip(g, x0, x1, lift, path) {
    const start = g.p.length / 3;
    for (const [y, z, ny, nz] of path) {
      const a = g.p.length / 3;
      for (const x of [x0, x1]) {
        g.p.push(x / 1000, (y + ny * lift) / 1000, (z + nz * lift) / 1000);
        g.n.push(0, ny, nz);
      }
      if (a > start) g.i.push(a - 2, a - 1, a, a, a - 1, a + 1);
    }
  }
  strip(body, -65, 65, 0, section);
  const crown = section.slice(1, -1);
  strip(slot, -24, 24, 1, crown);
  for (const sign of [-1, 1]) {
    const first = body.p.length / 3;
    for (const [y, z] of section) {
      const k = body.p.length / 3;
      body.p.push(sign * 0.065, y / 1000, z / 1000);
      body.n.push(sign, 0, 0);
      if (k >= first + 2) body.i.push(first, k - (sign < 0 ? 1 : 0), k - (sign > 0 ? 1 : 0));
    }
    strip(trim, sign * 29 - 5, sign * 29 + 5, 2, crown);
  }
}

export function quadrantParts(asset) {
  const { nodes, roles, meshes, materials, anchors } = asset.json;
  const stem = roles.stem, base = nodes[stem].parent;
  // Locate the two fixed draws under the tilted plate by material so
  // the nearby engine push-button remains independent of this hardware.
  const under = (node, name) => meshes.find(m => nodes[m.node].parent === node && materials[m.mat].name === name);
  const box = under(base, 'ck_lever_box');
  const plate = nodes.findIndex((n, i) => n.parent === base && under(i, 'ck_stainless_tube'));
  const rails = under(plate, 'ck_stainless_tube'), track = under(plate, 'rubber.007');
  const shaft = under(stem, 'ck_stainless'), boot = under(stem, 'rubber.007');
  const grip = meshes.find(m => nodes[m.node].parent === stem && m !== boot && m !== shaft);
  const parts = [];
  function part(node, replace) {
    const g = { node, mat: replace.mat, replace, p: [], n: [], i: [] };
    parts.push(g);
    return g;
  }
  shell(part(base, box), part(base, rails), part(base, track), nodes[stem].p[1] * 1000);
  const metal = part(stem, shaft), height = nodes[anchors.knob].p[1] * 1000;
  turn(metal, profiles.throttle, 0, 0, 0, 0, 12);
  turn(part(stem, boot), profiles.boot, 0, 0, 0, 0, 12);
  turn(part(stem, grip), profiles.palm, Math.PI / 2, 0, height, 0, 16);
  for (const side of [-1, 1]) turn(metal, profiles.cap, side * Math.PI / 2, 0, height, 0, 16);
  return parts;
}
