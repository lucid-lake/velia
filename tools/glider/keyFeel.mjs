// The keys' feel, frame by frame: a scripted key sequence (taps, holds, releases) flown through the page's own path (the key ramp of
// v2/sim/gliderInput.js, then the flight of v2/sim/glider/glide.js) at 1/60 s in still air, 300 m over flat ground. Prints a
// JSON record per craft: each frame's keys, the command (roll, pitch), the bank (°), its rate (°/s), the path angle (°) and its rate.
//   node tools/glider/keyFeel.mjs [--root <checkout>] [--craft hang,para,sailplane] > out.json
//   --root: the checkout whose modules fly it (default: this one), so two checkouts' feel can be set side by side
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const root = resolve(arg('--root', resolve(dirname(fileURLToPath(import.meta.url)), '../..')));
const crafts = arg('--craft', 'hang,para,sailplane').split(',');
const { createKeyRamp } = await import(pathToFileURL(resolve(root, 'v2/sim/gliderInput.js')).href);
const A = await import(pathToFileURL(resolve(root, 'v2/sim/glider/glide.js')).href);

const DT = 1 / 60, DEG = 180 / Math.PI;
// [start s, end s, key]: the sequence, the same for every craft
export const SEQUENCE = Object.freeze([
  [1.0, 1.1, 'KeyD'], [2.5, 2.6, 'KeyD'],      // two 0.1 s taps
  [4.0, 6.0, 'KeyD'],                          // a 2 s hold
  [9.0, 13.0, 'KeyA'],                         // a 4 s hold the other way
  [16.0, 16.1, 'KeyW'], [17.5, 17.6, 'KeyW'],  // two W taps
  [19.0, 20.5, 'KeyW'],                        // a 1.5 s dive
  [22.0, 22.1, 'KeyS'],                        // an S tap
]);
const END = 25;

function flyOne(craft) {
  const c = A.createCraft(craft, { p: { x: 0, y: 300, z: 0 }, heading: 0, speedMs: A.trimMs(craft, 300), w: { x: 0, y: 0, z: 0 } });
  const path = () => Math.asin(c.v.y / A.airspeed(c));
  const ramp = createKeyRamp(), ctl = { roll: 0, pitch: 0, brake: 0 }, still = { wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, gw: 0, gx: 0, gz: 0 };
  const ground = () => 0, rows = [];
  let bank = 0, gam = path();
  for (let i = 0; i < END / DT; i++) {
    const t = i * DT, held = new Set(SEQUENCE.filter(([a, b]) => t >= a - 1e-9 && t < b - 1e-9).map((s) => s[2]));
    ramp.step(DT, held, ctl, craft);
    // the height kept: the craft is set back to 300 m each frame, so a dive never reaches the ground and the ground guard never acts
    c.p.y = 300;
    A.stepFrame(c, { pitch: ctl.pitch, roll: ctl.roll, brake: 0 }, still, ground, DT);
    const g = path();
    rows.push({ t: +t.toFixed(4), keys: [...held], roll: ctl.roll, pitch: ctl.pitch, bank: c.bank * DEG, bankRate: (c.bank - bank) / DT * DEG, gamma: g * DEG, gammaRate: (g - gam) / DT * DEG });
    bank = c.bank; gam = g;
  }
  return rows;
}

const out = { root, dt: DT, sequence: SEQUENCE, crafts: {} };
for (const k of crafts) out.crafts[k] = flyOne(k);
process.stdout.write(JSON.stringify(out));
