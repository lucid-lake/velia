// Blender's profiles (tools/cockpit-fittings.py), turned once at load time.
// Radius, axial distance in mm, radial and axial normals. The local Y axis is
// the spindle. The wheel's blades and cuffs share one polished metal draw.
import profiles from './fittings.json' with { type: 'json' };
import { composeNodes, setRotation } from './asset.js';
import { appendParts } from './append.js';

export function turn(g, profile, angle = 0, x = 0, y = 0, z = 0, steps = 10, fork = 0) {
  const c = Math.cos(angle), s = Math.sin(angle), start = g.p.length / 3, stride = profile.length;
  for (let i = 0; i < steps; i++) {
    const u = Math.cos(i * 2 * Math.PI / steps), v = -Math.sin(i * 2 * Math.PI / steps);
    for (const [r, h, nr, nh] of profile) {
      // Bow each half of the spoke outward, then rejoin inside the rim.
      // Apply the inverse transpose of that shear to the Blender normals.
      const phase = (h - 40) * Math.PI / 340;
      const w = u * r + (fork ? fork * (7 + 19 * Math.sin(phase)) : 0);
      const slope = fork ? fork * 19 * Math.PI / 340 * Math.cos(phase) : 0;
      const axial = nh - nr * (u * slope + v * Math.abs(fork) * 0.05);
      const length = Math.hypot(nr, axial);
      g.p.push((x + c * w + s * h) / 1000, (y - s * w + c * h) / 1000,
        (z + v * r + Math.abs(fork) * (h - 380) * 0.05) / 1000);
      g.n.push((c * u * nr + s * axial) / length, (-s * u * nr + c * axial) / length, v * nr / length);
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

function sculptWheel(asset, wheel) {
  const { nodes, meshes, materials } = asset.json, { position: p } = asset.streams;
  const mesh = name => meshes.find(m => nodes[m.node].name === name);
  // Both bakes combine the old spokes and the two hub cylinders. Keep
  // the hub triangles in their draw range, leaving adjacent ranges intact.
  const hub = mesh('wheel_rim');
  const onHub = i => Math.hypot(p[3 * i], p[3 * i + 1]) < 0.06 &&
    (p[3 * i + 2] > 0 || p[3 * i + 2] < -0.045);
  const idx = asset.indices;
  let end = hub.first;
  for (let i = hub.first; i < hub.first + hub.count; i += 3) {
    if (onHub(idx[i]) && onHub(idx[i + 1]) && onHub(idx[i + 2])) {
      idx.copyWithin(end, i, i + 3);
      end += 3;
    }
  }
  hub.count = end - hub.first;

  // Thicken the grip inward at the three spoke junctions. The original
  // outer radius and wheel hit circle remain fixed.
  const leather = mesh('wheel_leather');
  materials[leather.mat].color = [0.014, 0.026, 0.042];
  for (let i = 3 * leather.vfirst; i < 3 * (leather.vfirst + leather.vcount); i += 3) {
    const r = Math.hypot(p[i], p[i + 1]), a = Math.atan2(p[i], p[i + 1]);
    const gain = 1.2 + 0.38 * ((1 - Math.cos(3 * a)) / 2) ** 8;
    const scale = (0.4089 + (r - 0.4089) * gain) / r;
    p[i] *= scale;
    p[i + 1] *= scale;
    p[i + 2] *= gain;
  }
  const knot = mesh('wheel_turks');
  materials[knot.mat].color = [0.92, 0.78, 0.49];
  for (let i = 3 * knot.vfirst; i < 3 * (knot.vfirst + knot.vcount); i += 3) {
    p[i] *= 1.85;
    p[i + 1] = 0.386 + (p[i + 1] - 0.3904) * 1.22;
    p[i + 2] *= 1.22;
  }
  for (const side of [-1, 1]) {
    const mark = side * 0.115;
    turn(wheel, profiles.ferrule, mark + Math.PI / 2, 386 * Math.sin(mark), 386 * Math.cos(mark));
    for (let i = 0; i < 3; i++) {
      const a = (2 * i + 1) * Math.PI / 3, t = a + side * 0.10;
      turn(wheel, profiles.blade, a, 0, 0, 0, 12, side);
      turn(wheel, profiles.band, t + Math.PI / 2, 381 * Math.sin(t), 381 * Math.cos(t));
    }
  }
}

export function fitControls(asset, extraParts = []) {
  const { nodes, roles, materials, meshes } = asset.json;
  const steel = materials.findIndex(m => m.name === 'ck_stainless');
  const parts = [];
  function part(node, mat) {
    const g = { node, mat, p: [], n: [], i: [] };
    parts.push(g);
    return g;
  }
  const rim = nodes.findIndex(n => n.name === 'wheel_rim');
  sculptWheel(asset, part(rim, steel));
  const p = asset.streams.position;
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
  // Repack the planar buffers once for all hardware.
  return appendParts(asset, parts.concat(extraParts));
}
