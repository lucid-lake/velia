// The figure's buoyancy aid hugs the body (tools/v2-kayak-pfd.mjs refits it in v2/assets/kayak/kayak.kyb.gz): every kayaker, paddleboarder,
// skipper and the sloop's crew wear it. Measured as each vest vertex's height over the nearest torso skin vertex, along that skin's
// normal (the arms, the legs, the neck and the head are not the vest's skin):
//   - at the bind: a thin even panel (median under 1.8 cm, none over 4.5 cm), no collar or chest shelf (the vest's top band in front, from the shoulder joints up
//     and either side of the zip, within 2.5 cm of the skin; behind, where the shoulder blades move, 3.5 cm), the shoulder straps on the shoulders (within 2.5 cm)
//   - through the kayakers' strokes (every gait at 8 phases): never more than 7 mm into the skin
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset, CLASSES } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json;
const slots = (re) => new Set(J.bones.map((n, i) => (re.test(n) ? i : -1)).filter((i) => i >= 0));
const ARM = slots(/^(upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)_/), LEG = slots(/^(thigh|calf|foot|ball)_/), NECK = slots(/^(neck_01|Head)$/);
const share = (v, set) => v.j.reduce((s, j, k) => s + (set.has(j) ? v.w[k] : 0), 0);
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const skinP = (pal, v) => { const o3 = [0, 0, 0]; for (let k = 0; k < 4; k++) { if (!v.w[k]) continue; const o = v.j[k] * 12; for (let r = 0; r < 3; r++) o3[r] += v.w[k] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); } return o3; };
const skinN = (pal, v) => { const n = [0, 0, 0]; for (let k = 0; k < 4; k++) { if (!v.w[k]) continue; const o = v.j[k] * 12; for (let r = 0; r < 3; r++) n[r] += v.w[k] * (pal[o + r * 4] * v.n[0] + pal[o + r * 4 + 1] * v.n[1] + pal[o + r * 4 + 2] * v.n[2]); } return unit(n); };
const BIND = (() => { const p = new Float32Array(J.slots * 12); for (let s = 0; s < J.slots; s++) { p[s * 12] = 1; p[s * 12 + 5] = 1; p[s * 12 + 10] = 1; } return p; })();

function figure(sex) {
  const part = J.parts.find((p) => p.name === sex), body = [], vest = [];
  for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) { const v = asset.vertices.vertex(i); if (v.cls === CLASSES.paddler_body) body.push(v); else if (v.cls === CLASSES.paddler_pfd) vest.push(v); }
  const skin = body.filter((v) => share(v, ARM) < 0.35 && share(v, LEG) < 0.5 && share(v, NECK) < 0.5);
  const near = vest.map((v) => skin.map((s) => [s, (s.p[0] - v.p[0]) ** 2 + (s.p[1] - v.p[1]) ** 2 + (s.p[2] - v.p[2]) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 12).map((x) => x[0]));
  return { vest, near, topY: J.figures[sex].joints[J.bones.indexOf('upperarm_l')][1] - 0.02 };
}
// each vest vertex's height over the skin in one pose (cm)
function heights(F, pal) {
  return F.vest.map((v, i) => {
    const q = skinP(pal, v); let best = Infinity, bs = null;
    for (const s of F.near[i]) { const sp = skinP(pal, s), d = (sp[0] - q[0]) ** 2 + (sp[1] - q[1]) ** 2 + (sp[2] - q[2]) ** 2; if (d < best) { best = d; bs = { s, sp }; } }
    const n = skinN(pal, bs.s); return ((q[0] - bs.sp[0]) * n[0] + (q[1] - bs.sp[1]) * n[1] + (q[2] - bs.sp[2]) * n[2]) * 100;
  });
}
const isStrap = (v) => Math.round(v.c[1] * 255) === 250;
const FIG = { male: figure('male'), female: figure('female') };

test('the buoyancy aid is thin and close at the bind: no shelf at the chest or the front of the neck', () => {
  for (const [sex, F] of Object.entries(FIG)) {
    const h = heights(F, BIND), panel = h.filter((_, i) => !isStrap(F.vest[i])).sort((a, b) => a - b);
    const median = panel[panel.length >> 1], max = panel[panel.length - 1];
    assert.ok(median < 1.8, `${sex}: the panels' median height over the skin ${median.toFixed(2)} cm`);
    assert.ok(max < 4.5, `${sex}: the panels' highest point over the skin ${max.toFixed(2)} cm`);
    const where = (pick) => { let b = -Infinity, at = ''; h.forEach((x, i) => { const v = F.vest[i]; if (pick(v) && x > b) { b = x; at = `${Math.round(v.c[0] * 360)}° from the front, ${v.p[1].toFixed(2)} m up`; } }); return [b, at]; };
    // the class byte a: the panel's angle round the body, 0 at the front; the front panels either side of the zip (over the
    // sternum the panel bridges the hollow between the breasts, as a foam panel does)
    const front = (v) => Math.min(v.c[0], 1 - v.c[0]) > 0.03 && Math.min(v.c[0], 1 - v.c[0]) < 0.25;
    const [top, topAt] = where((v) => !isStrap(v) && v.p[1] > F.topY && front(v)), [back, backAt] = where((v) => !isStrap(v) && v.p[1] > F.topY && !front(v));
    assert.ok(top < 2.5, `${sex}: the vest's top band in front (from the shoulder joints up) stands ${top.toFixed(2)} cm off the chest and collarbones (${topAt})`);
    assert.ok(back < 3.5, `${sex}: the vest's top band behind stands ${back.toFixed(2)} cm off the shoulder blades (${backAt})`);
    const straps = h.filter((_, i) => isStrap(F.vest[i]));
    assert.ok(Math.max(...straps) < 2.5, `${sex}: a strap stands ${Math.max(...straps).toFixed(2)} cm off the shoulder`);
    assert.ok(Math.min(...h) > 0, `${sex}: a vest vertex inside the skin at the bind (${Math.min(...h).toFixed(2)} cm)`);
  }
});

test('the buoyancy aid stays out of the body through the kayakers\' strokes', () => {
  const C = createClips(asset), out = new Float32Array(J.slots * 12);
  for (const [sex, F] of Object.entries(FIG)) {
    let worst = Infinity, at = '';
    for (const g of J.gaits) for (let f = 0; f < 8; f++) {
      const m = Math.min(...heights(F, C.pose(sex, { [g]: 1 }, f / 8, out)));
      if (m < worst) { worst = m; at = `${g} ${f}/8`; }
    }
    assert.ok(worst > -0.7, `${sex}: a vest vertex ${(-worst).toFixed(2)} cm into the skin (${at})`);
  }
});
