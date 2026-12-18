// Blender's profiles (tools/cockpit-fittings.py), turned once at load time.
// Radius, axial distance in mm, radial and axial normals. The local Y axis is
// the spindle. The wheel's sockets and cuffs share one polished metal draw.
import profiles from './fittings.json' with { type: 'json' };
import { composeNodes, setRotation } from './asset.js';
import { appendParts } from './append.js';

function turn(g, profile, angle = 0, x = 0, y = 0, z = 0, steps = 10) {
  const c = Math.cos(angle), s = Math.sin(angle), start = g.p.length / 3, stride = profile.length;
  for (let i = 0; i < steps; i++) {
    const u = Math.cos(i * 2 * Math.PI / steps), v = -Math.sin(i * 2 * Math.PI / steps);
    for (const [r, h, nr, nh] of profile) {
      g.p.push((x + c * u * r + s * h) / 1000, (y - s * u * r + c * h) / 1000, (z + v * r) / 1000);
      g.n.push(c * u * nr + s * nh, -s * u * nr + c * nh, v * nr);
    }
    for (let k = 0; k < stride - 1; k++) {
      const a = start + i * stride + k, b = start + (i + 1) % steps * stride + k;
      g.i.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
}

// The baked tail of the mainsheet crosses the switch panel. Lead both
// sheets outboard and let their free ends rest on the teak. Leave the first
// turn at the drum at its original height.
function leadSheet(asset, side, tail) {
  const { nodes, meshes } = asset.json, { position } = asset.streams;
  const m = meshes.find(mesh => mesh.node === tail);
  setRotation(nodes, tail, 'y', side === 'main' ? 1.59 : 0.38);
  const drop = side === 'main' ? 0.015 : 0.04;
  for (let i = 3 * m.vfirst; i < 3 * (m.vfirst + m.vcount); i += 3) {
    const t = Math.max(0, Math.min(1, position[i + 2] / 0.28));
    position[i + 1] -= drop * t * t * (3 - 2 * t);
  }
}

export function fitControls(asset) {
  const { nodes, roles, materials, meshes } = asset.json;
  const steel = materials.findIndex(m => m.name === 'ck_stainless');
  const parts = [];
  function part(node, mat) {
    const g = { node, mat, p: [], n: [], i: [] };
    parts.push(g);
    return g;
  }
  const rim = nodes.findIndex(n => n.name === 'wheel_rim');
  const wheel = part(rim, steel);
  // Terminate the six stainless spokes in the leather rather than projecting
  // past the rim. The wheel's hit circle is still the same diameter.
  const spoke = meshes.find(m => m.node === rim), p = asset.streams.position;
  for (let i = 3 * spoke.vfirst; i < 3 * (spoke.vfirst + spoke.vcount); i += 3) {
    const r = Math.hypot(p[i], p[i + 1]);
    if (r > 0.41) { p[i] *= 0.401 / r; p[i + 1] *= 0.401 / r; }
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    turn(wheel, profiles.socket, a, 0, 0, -4);
    for (const t of [a - 0.085, a + 0.085]) {
      turn(wheel, profiles.band, t + Math.PI / 2, 391 * Math.sin(t), 391 * Math.cos(t));
    }
  }
  // Reuse the existing grip draws and transforms, including the lift when
  // letting fly. The control projection and the touch radius stay unchanged.
  const leads = part(roles.content, steel);
  for (const [side, winch] of Object.entries(roles.winch)) {
    leadSheet(asset, side, winch.tail);
    const grip = meshes.find(m => nodes[m.node].parent === winch.hd && Math.abs(nodes[m.node].p[0] - winch.grip[0]) < 1e-5);
    const handle = part(grip.node, grip.mat);
    handle.replace = grip;
    turn(handle, profiles.grip, 0, 0, 0, 0, 14);
  }
  // Place each fairlead under the centre of the free end (the final ring
  // has eight sides plus its repeated UV seam). Both bakes use the same rig.
  const world = composeNodes(nodes);
  for (const { tail } of Object.values(roles.winch)) {
    const m = meshes.find(mesh => mesh.node === tail), k = 16 * tail;
    let x = 0, z = 0;
    for (let i = m.vfirst + m.vcount - 9; i < m.vfirst + m.vcount - 1; i++) {
      for (let d = 0; d < 3; d++) {
        const v = p[3 * i + d] / 8;
        x += world[k + 4 * d] * v; z += world[k + 4 * d + 2] * v;
      }
    }
    turn(leads, profiles.fairlead, 0, 1000 * (world[k + 12] + x), 400, 1000 * (world[k + 14] + z), 14);
  }
  for (const toggle of [...Object.values(roles.toggles), roles.pro.toggle]) {
    if (!toggle.rotary) turn(part(toggle.pivot, steel), profiles.bat);
  }
  return appendParts(asset, parts);
}
