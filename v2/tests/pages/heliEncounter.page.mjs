// The helicopter encounter in the real page (v2/sim/heliEncounter.js, living/helicopters.js HP.encounter, render/helicopter.js): on
// the live Sail page with ?heli=1, a glider's pose fed at the follow camera's eye and a formation asked through the hook:
//   - the Blender model (v2/assets/helicopter/r44.glb) loads and is drawn: the near LOD (its open windows, the cabin's inside), the
//     blended glass and discs, 2 draws, no GPU or page errors
//   - the helicopter comes in and holds station beside the pose (closest 20 to 45 m), banked and moving as it joins
import { harness } from './lib/harness.mjs';

const h = await harness();
const check = h.check;
try {
  const t = await h.boot({ viewport: [1280, 720], query: 'birth=ski-run&mode=sail&hour=17&seed=1&noload=1&chatter=0&heli=1',
    ready: () => !!(window.__velia.heli?.render?.stats?.ready && window.__velia.camera?.eye), warm: 1.0 });
  // her pose: at the camera's eye, facing its way, 40 m up (the lake's 15 m floor stays under the station)
  const feed = () => t.eval(() => {
    const C = window.__velia.camera, e = C.eye, f = C.fwd, hd = Math.atan2(f[0], -f[2]) * 180 / Math.PI;
    window.__velia.heli.glider({ x: e[0], y: e[1] + 40, z: e[2], vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, headingDeg: hd, turnDegS: 0 });
    return hd;
  }, null, 'her pose');
  await feed();
  const asked = await t.eval(() => window.__velia.heli.encounter({ kind: 'form', distM: 30, atS: 8, aheadM: 20 }), null, 'the encounter asked');
  check(asked?.kind === 'form', `asked (${JSON.stringify(asked)})`);
  let banked = 0, seen = null;
  for (let i = 0; i < 24; i++) {
    await feed(); await t.sailFor(0.5);
    const s = await t.eval(() => window.__velia.heli.stats(), null, 'the helicopter');
    const H = s.helis.find((q) => q.flight === 'enc');
    if (H && Math.abs(H.bankDeg) > 3) banked++;
    if (s.render.lods.includes('near')) seen = s;
  }
  const s = seen ?? await t.eval(() => window.__velia.heli.stats(), null, 'the helicopter');
  check(!!s.render.ready && !s.render.error, `the model loaded (${s.render.bytes} B, ${s.render.error ?? 'no error'})`);
  check(s.render.lods.includes('near') && s.render.triangles > 15000, `drawn near: ${JSON.stringify(s.render.lods)}, ${s.render.triangles} triangles`);
  check(s.enc && s.enc.closestM >= 20 && s.enc.closestM <= 45, `on station beside her (closest ${s.enc?.closestM} m)`);
  check(banked >= 2, `banked as it joins (${banked} samples over 3°)`);
  check(t.errors.length === 0, `no page or GPU errors (${t.errors.slice(0, 2).join(' | ')})`);
  await t.close();
} finally {
  await h.done();
}
