import { hexLinear } from './models.js';

// the gennaker's looks: a is the default; ?genn=b the other candidate, ?genn=old the first look (GK_CLOTH: navy,
// one brass stripe, a cream head). a and b are nylon: a little
// more translucent than the Dacron (transmit) with a soft satin sheen (rough 0.88, spec 0.3: no tight sun band); the seams a double layer that darkens against the sun,
// drawn coverage-true (gkSeam: a sub-pixel seam fades, it never widens), so they hold still from the follow camera
//   a  tri-radial: radial head panels (lines of constant u meet at the head), a horizontal-cut belly, clew and tack radials;
//      navy head and belly, one lake-blue belly panel, cream foot corners (the colours change on the seams, as cut cloth does)
//   b  horizontal cut, a stepped gradient by panel: deep navy at the head down to cream at the foot; a cream ring mark up high
export const GK_LOOKS = Object.freeze({
  a: Object.freeze({ navy: '#1F2E57', lake: '#5E86AE', cream: '#EFE6D2', seam: '#55689A', rough: 0.88, spec: 0.3, transmit: 0.3, seamW: 0.035, seamK: 0.6, headW: 0.05, seamLift: 0.26 }),
  b: Object.freeze({ bands: Object.freeze(['#EFE6D2', '#D7DCD8', '#A9BDCB', '#7593B2', '#4C6A93', '#324C78', '#24375F', '#1C2A4C', '#172241']), rough: 0.88, spec: 0.3, transmit: 0.3, seamW: 0.035, seamK: 0.6 }),
});
const v3 = (hex) => `vec3f(${hexLinear(hex).map((x) => x.toFixed(5)).join(', ')})`;
const GK_SEAM_FN = 'fn gkSeam(x: f32, period: f32, wm: f32) -> f32 { let fw = max(fwidth(x), 1e-5); let d = abs(fract(x / period + 0.5) - 0.5) * period; let we = max(wm, fw); return (wm / we) * (1.0 - smoothstep(we * 0.5 - fw * 0.5, we * 0.5 + fw * 0.5, d)); }';
// the look's module-scope WGSL (its colours, gkSeam) and its body in clothCol (sets seam and gkBase); '' for the default
export function gkLookDecl(id) {
  const L = GK_LOOKS[id];
  if (!L) return 'const GK_LOOK = 0; const GK_ROUGH = ROUGH; const GK_TAU = CTAU; const GK_SPEC = 1.0;';
  const nylon = `const GK_LOOK = 1; const GK_ROUGH = ${L.rough}; const GK_TAU = ${L.transmit}; const GK_SPEC = ${L.spec};\n${GK_SEAM_FN}\n`;
  if (id === 'a') return `${nylon}const GKA_NAVY = ${v3(L.navy)}; const GKA_LAKE = ${v3(L.lake)}; const GKA_CREAM = ${v3(L.cream)}; const GKA_SEAM = ${v3(L.seam)};`;
  return `${nylon}fn gkBand(i: f32) -> vec3f { ${L.bands.slice(0, -1).map((c, j) => `if (i < ${j}.5) { return ${v3(c)}; }`).join(' ')} return ${v3(L.bands.at(-1))}; }`;
}
export function gkLookBody(id) {
  const L = GK_LOOKS[id];
  if (!L) return '';
  const K = (L.seamK / 0.35).toFixed(4);   // seam enters layers × 0.35
  if (id === 'a') return `
    let gu = v.uv.x; let gv = v.uv.y; let lh = h / max(gv, 1e-3); let lu = max(chordHere, 1e-3);   // the luff's length, the chord here (m)
    let wv = ${L.seamW} / max(lh, 1e-3); let wu = ${L.seamW} / lu;
    var gs = 0.0;
    if (gv > 0.62) { gs = gkSeam(gu, 1.0 / 7.0, ${L.headW} / lu); }                                                  // head radials
    else if (gv > 0.3) { gs = gkSeam(h, 1.1, ${L.seamW}); }                                              // the belly, horizontal
    else if (gu > 0.5) { gs = gkSeam(atan2(gv * lh, (1.0 - gu) * lu) / 1.5708, 1.0 / 6.0, wu * 1.5); }  // clew radials
    else { gs = gkSeam(atan2(gv * lh, gu * lu) / 1.5708, 1.0 / 5.0, wu * 1.5); }                        // tack radials
    gs = max(gs, max(gkSeam(gv - 0.62, 4.0, wv), max(gkSeam(gv - 0.3, 4.0, wv), gkSeam(gv - 0.37, 4.0, wv))));
    if (gv < 0.3) { gs = max(gs, gkSeam(gu - 0.5, 4.0, wu)); }
    seam = gs * ${K};
    let fwv = clamp(fwidth(gv), 1e-4, 0.02);
    let up = smoothstep(0.3 - fwv, 0.3 + fwv, gv);
    gkBase = mix(GKA_CREAM, mix(GKA_LAKE, GKA_NAVY, smoothstep(0.37 - fwv, 0.37 + fwv, gv)), up);
    // on the dark cloth a sewn seam reads lighter (the thread and the doubled nylon catch the light): lift it toward GKA_SEAM
    gkBase = mix(gkBase, GKA_SEAM, gs * ${L.seamLift} * smoothstep(0.37, 0.4, gv));`;
  return `
    let gu = v.uv.x; let gv = v.uv.y; let lh = h / max(gv, 1e-3);
    seam = gkSeam(gv, 1.0 / 18.0, ${L.seamW} / max(lh, 1e-3)) * ${K};                                // horizontal panels, ~0.8 m
    let k = gv * 9.0; let i = min(floor(k), 8.0); let fk = clamp(fwidth(k), 1e-4, 0.5);
    gkBase = mix(gkBand(i), gkBand(min(i + 1.0, 8.0)), smoothstep(1.0 - fk, 1.0, k - i));                // the colour steps on a seam
    let dx = (gu - 0.40) * chordHere; let dy = (gv - 0.80) * lh; let rr = sqrt(dx * dx + dy * dy); let fr = clamp(fwidth(rr), 1e-4, 0.05);   // clamped: a silhouette's helper pixels give a huge fwidth (a cream fringe on the leech)
    let ring = smoothstep(0.40 - fr, 0.40 + fr, rr) * (1.0 - smoothstep(0.55 - fr, 0.55 + fr, rr)) + (1.0 - smoothstep(0.14 - fr, 0.14 + fr, rr));
    gkBase = mix(gkBase, ${v3(L.bands[0])}, ring * (1.0 - step(0.8, rr)));   // only near the mark: no stray cream at the silhouette`;
}
