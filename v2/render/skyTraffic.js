// Opaque traffic shares heli-solid. Values above 255 in the material lane encode
// square-root compressed linear RGB (7 bits/channel, exact in float32).
import { parseGlb, meshPrimitives, sceneNodes } from '../engine/gltf.js';
import { poseRows } from '../sim/kayak-clip.js';

const q = x => Math.round(127 * Math.sqrt(Math.min(1, Math.max(0, x))));
const dye = (r, g, b) => 256 + q(r) + 128 * q(g) + 16384 * q(b);
const files = Object.fromEntries(['sierra','tender','deckhands','passengers','stowed','sierra-mid','sierra-far','tender-mid','tender-far']
  .map(k => [k, new URL(`../assets/sky/${k}.glb`, import.meta.url)]));

export function propData(bytes) {
  // The reduced Sierra files have separate envelope and gondola meshes.
  // The exporter bakes each node into the common metre frame.
  const g = parseGlb(bytes);
  const parts = sceneNodes(g).filter(n => n.mesh != null).flatMap(n => meshPrimitives(g,n.mesh));
  const size = p => p.indices?.count ?? p.attributes.POSITION.count;
  const out = new Float32Array(7 * parts.reduce((total,p) => total + size(p),0));
  let offset = 0;
  for (const p of parts) {
    const { POSITION: P, NORMAL: N, COLOR_0: C } = p.attributes;
    for (let j = 0; j < size(p); j++) {
      const i = p.indices?.array[j] ?? j, k = i * C.size;
      for (let n = 0; n < 3; n++) {
        out[offset+n] = P.array[i*3+n];
        out[offset+n+3] = N.array[i*3+n];
      }
      out[offset+6] = dye(C.array[k], C.array[k+1], C.array[k+2]);
      offset += 7;
    }
  }
  return out;
}

// Keep the flight-only mesh modules out of sailing's initial bundle. Slot
// numbers follow gliderMesh.SLOT. The pilot wears the wing's team colours.
const KIT = {
  4: dye(.39,.43,.47), 6: dye(.24,.25,.28), 8: dye(.56,.23,.045),
  9: dye(.92,.88,.76), 13: dye(.055,.09,.15), 15: dye(.015,.068,.11),
  16: dye(.55,.52,.46), 27: dye(.82,.81,.75),
};
// Each suspension segment becomes a screen-facing ribbon in the clear
// pass. Its normal lane carries the tangent. Slots 128–159 encode the
// side, row and cascade level, below the packed colours starting at 256.
function rigging(out, k, lines, stride) {
  for (let i = 0; i < lines.length; i += stride) {
    const row = stride === 8 ? 3 : lines[i+8], level = stride === 8 ? 0 : lines[i+9];
    for (const j of [0, 1, 2, 2, 1, 3]) {
      const a = i + (j >> 1) * 4;
      for (let d = 0; d < 3; d++) out[k++] = lines[a+d];
      for (let d = 0; d < 3; d++) out[k++] = lines[i+4+d] - lines[i+d];
      out[k++] = 128 + 8 * level + 2 * row + (j & 1);
    }
  }
}

// Reuse the already decoded Blender model. The two club wings have distinct tip
// and stripe widths so the pilots stay identifiable when turning away.
export function wingData({ data, runs, lines, wires }, id, blue, near = false) {
  const span = id === 'sailplane' ? 7.5 : id === 'hang' ? 4.952 : 4.5;
  const parts = near ? [runs.near, runs.proxy, runs.glass] : [runs.mid, runs.glassMid];
  const cord = near && (lines ?? wires), stride = lines ? 12 : 8;
  const vertices = parts.reduce((n, run) => n + (run?.count ?? 0), 0);
  const out = new Float32Array((vertices + (cord ? cord.length / stride * 6 : 0)) * 7);
  const jacket = blue ? dye(.03,.35,.64) : dye(.89,.09,.02);
  let k = 0;
  for (const run of parts) if (run) {
    for (let i = run.first * 10; i < (run.first + run.count) * 10; i += 10) {
      const s = data[i+6], u = Math.abs(data[i]) / span;
      for (let j = 0; j < 6; j++) out[k++] = data[i+j];
      // The flight shader normally folds deployed spoiler geometry
      // flush (SPOILER.code) and retracts both wheels at cruise.
      if (s === 20 && data[i+8] >= 9.5) out[k-5] -= data[i+8] - 10;
      if (s === 26) out[k-5] += data[i+2] < -.95 ? .14 : .22;
      let color = s === 10 ? jacket : KIT[s] ?? dye(.025,.037,.055);
      if (s <= 3 || s === 17 || s === 18 || (s >= 20 && s <= 22)) {
        color = dye(.92,.88,.76);
        if (blue && (u > .64 || (u > .31 && u < .41))) color = dye(.015,.29,.58);
        else if (blue && u > .57) color = dye(.01,.03,.11);
        else if (!blue && u > .70) color = dye(.84,.045,.018);
        else if (!blue && u > .63) color = dye(.95,.45,.07);
      } else if (s === 23) {
        // Opaque canopy at traffic distances. Grade the blue acrylic from
        // its dark sill to the sky-facing crown using its local normal.
        const sky = Math.max(0, data[i+4]);
        color = dye(.018 + .13*sky, .046 + .23*sky, .072 + .32*sky);
      }
      out[k++] = color;
    }
  }
  if (cord) rigging(out, k, cord, stride);
  return out;
}

// The opaque pass keeps the tour slots first. A wing occupies one record,
// each balloon assembly at most four (boat, basket, two crews).
export const SKY_LAYOUT = Object.freeze({ tours: 4, wings: 2, sortie: 4, vec4s: 4 });
export const STRIDE = SKY_LAYOUT.vec4s * 4;
export const SKY_START = SKY_LAYOUT.tours * STRIDE;
export const SKY_FLOATS = SKY_START + (SKY_LAYOUT.wings + SKY_LAYOUT.sortie) * STRIDE;
const LEVELS = ['-mid', '-far', ''];
const WING_KEYS = Array.from({ length: SKY_LAYOUT.wings }, (_, i) => 'wing' + i);
// Instance lane z selects the local material model without another draw.
export const SURFACE = Object.freeze({ wing: 0, tender: 1, balloon: 2, handlers: 3, riders: 4 });
const ASSEMBLIES = [
  { name: 'tender', actor: 'boat', surface: SURFACE.tender, crew: 'deckhands', range: 1850 },
  { name: 'sierra', actor: 'basket', surface: SURFACE.balloon, crew: 'passengers', range: 3400 },
];

function distance(eye, p) {
  return Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]);
}

// Hysteresis avoids swapping detail on every crest of the swell.
function levelFor(d, previous, lite) {
  if (!lite && d < (previous === '' ? 130 : 112)) return '';
  return d < (previous === '-far' ? 775 : 870) ? '-mid' : '-far';
}

export function createTraffic(device, fetchFn, lite, now = () => performance.now()) {
  const cache = new Map(), list = [], levels = new Map();
  const stats = { calls: 0, lines: 0, triangles: 0, bytes: 0, dropped: 0, errors: [] };
  let flight = null, sortie = null, mirrors = 0, contact = -1, launch = null;
  function upload(entry, data) {
    const vb = device.createBuffer({ label: entry.key, size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    try {
      device.queue.writeBuffer(vb, 0, data);
    } catch (error) {
      vb.destroy();
      throw error;
    }
    entry.vb = vb;
    entry.count = data.length / 7;
    entry.bytes = data.byteLength;
    stats.bytes += entry.bytes;
  }

  function release(owner) {
    if (!owner) return;
    for (const [key, entry] of cache) {
      if (entry.flight !== owner) continue;
      cache.delete(key);
      entry.controller?.abort();
      entry.vb?.destroy();
      stats.bytes -= entry.bytes ?? 0;
    }
  }

  function report(key, error) {
    if (stats.errors.length >= 8) stats.errors.shift();
    stats.errors.push(key + ' ' + error.message);
  }

  function request(key) {
    const previous = cache.get(key);
    if (previous?.vb) return previous;
    if (previous && (!previous.retryAt || now() < previous.retryAt)) return null;
    const entry = { key, flight: sortie, controller: new AbortController(), attempts: (previous?.attempts ?? 0) + 1 };
    cache.set(key, entry);
    load(entry);
    return null;
  }

  async function load(entry) {
    const { key, controller } = entry;
    try {
      const response = await fetchFn(files[key], { signal: controller.signal });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const bytes = await response.arrayBuffer();
      // A completed old request must never populate a new flight's cache.
      if (cache.get(key) === entry) upload(entry, propData(bytes));
    } catch (error) {
      if (cache.get(key) !== entry) return;
      report(key, error);
      if (entry.attempts < 3) entry.retryAt = now() + 1000 * entry.attempts;
    } finally {
      entry.controller = null;
    }
  }

  function sync(activity) {
    const nextFlight = activity?.flight ?? null, nextSortie = activity?.balloon ?? null;
    if (nextSortie !== sortie) {
      release(sortie);
      levels.clear();
      sortie = nextSortie;
    }
    if (nextFlight === flight) return;
    release(flight);
    flight = nextFlight;
    if (!flight) return;
    for (const p of flight.peers) {
      const key = WING_KEYS[p.index];
      if (!key || cache.has(key)) continue;
      const entry = { key, flight };
      try {
        const mid = wingData(flight.mesh, flight.id, p.index);
        if (lite || !flight.mesh.runs.near) upload(entry, mid);
        else {
          // Both ranges live in one buffer. Crossing the LOD boundary during
          // a pass costs no allocations, model fetches or extra draw calls.
          const near = wingData(flight.mesh, flight.id, p.index, true);
          const packed = new Float32Array(mid.length + near.length);
          packed.set(mid); packed.set(near, mid.length);
          upload(entry, packed);
          entry.count = mid.length / 7;
          const { lines, wires } = flight.mesh;
          const cords = lines ? lines.length / 2 : wires ? wires.length / 8 * 6 : 0;
          entry.close = { vb: entry.vb, first: entry.count, count: near.length / 7 - cords, cords };
        }
        cache.set(key, entry);
      } catch (error) {
        report(key, error);
      }
    }
  }

  function add(inst, mesh, p, surface = SURFACE.wing, heat = 0, inflation = 1) {
    if (!mesh?.vb) return;
    const offset = SKY_START + list.length * STRIDE;
    if (offset + STRIDE > Math.min(inst.length, SKY_FLOATS)) {
      stats.dropped++;
      return;
    }
    poseRows({ x: p.x, y: p.y, z: p.z, yaw: -p.heading, pitch: p.pitch ?? 0, roll: -(p.bank ?? 0) }, inst, offset);
    inst[offset + 12] = heat;
    inst[offset + 13] = inflation;
    inst[offset + 14] = surface;
    inst[offset + 15] = surface === SURFACE.tender ? p.v ?? 0 : 0;
    list.push(mesh);
    stats.calls++;
    if (mesh.cords) stats.lines++;
    stats.triangles += (mesh.count + (mesh.cords ?? 0)) / 3;
  }

  function assembly(eye, inst, part) {
    const { name, actor, crew, range } = part;
    const p = sortie[actor], d = distance(eye, p);
    if (d > range) return;
    const airborne = actor === 'basket';
    if (airborne && sortie.folded) {
      if (d < 300 && !lite) add(inst, request('stowed'), p, part.surface);
      return;
    }
    const level = levelFor(d, levels.get(name), lite);
    levels.set(name, level);
    let mesh = request(name + level);
    if (!mesh) {
      for (const suffix of LEVELS) {
        const loaded = cache.get(name + suffix);
        if (loaded?.vb) { mesh = loaded; break; }
      }
    }
    if (!mesh) return;
    if (airborne) add(inst, mesh, p, part.surface, sortie.heat, sortie.inflation);
    else add(inst, mesh, p, part.surface, sortie.basket.y - p.y);
    if (!airborne && !lite && d < 234 && eye[1] < 85) contact = SKY_LAYOUT.tours + list.length - 1;
    if (!lite && d < 360 && eye[1] < 90 && !sortie.folded) mirrors |= 1 << (list.length - 1);
    if (level === '' && mesh.key === name) {
      if (launch?.add(sortie, airborne, d)) return;
      add(inst, request(crew), p, airborne ? SURFACE.riders : SURFACE.handlers, airborne ? sortie.heat : sortie.basket.y - p.y);
    }
  }

  return {
    stats,
    update(eye, inst, activity, crewRenderer = null) {
      launch = crewRenderer;
      launch?.begin();
      list.length = stats.calls = stats.lines = stats.triangles = stats.dropped = 0;
      mirrors = 0; contact = -1;
      sync(activity);
      if (!eye) return;
      if (flight) for (const p of flight.peers) {
        if (!p.on) continue;
        const range = distance(eye, p.pose);
        if (range >= (lite ? 900 : 1850)) continue;
        const key = WING_KEYS[p.index];
        if (!key) { stats.dropped++; continue; }
        const wing = cache.get(key);
        if (wing?.close) wing.near = range < (wing.near ? 95 : 80);
        // The first material parameter is the wing fabric's transmission.
        const cloth = flight.id === 'sailplane' ? 0 : flight.id === 'para' ? .32 : .24;
        add(inst, wing?.near ? wing.close : wing, p.pose, SURFACE.wing, cloth);
      }
      if (sortie?.on) for (const part of ASSEMBLIES) assembly(eye, inst, part);
    },
    get contact() { return contact; },
    get mirrors() { return mirrors; },
    drawMirror(pass, c) {
      for (let i = 0; i < list.length; i++) {
        if (!(mirrors & (1 << i))) continue;
        const m = list[i];
        pass.setVertexBuffer(0, m.vb);
        pass.draw(m.count, 1, m.first ?? 0, SKY_LAYOUT.tours + i);
        c.calls++;
        c.triangles += m.count / 3;
      }
    },
    drawLines(pass, c) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m.cords) continue;
        pass.setVertexBuffer(0, m.vb);
        pass.draw(m.cords, 1, m.first + m.count, SKY_LAYOUT.tours + i);
        c.calls++;
        c.triangles += m.cords / 3;
      }
    },
    draw(pass, c) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        pass.setVertexBuffer(0, m.vb);
        pass.draw(m.count, 1, m.first ?? 0, SKY_LAYOUT.tours + i);
        c.calls++;
        c.triangles += m.count / 3;
      }
      launch?.draw(pass, c);
    },
  };
}
