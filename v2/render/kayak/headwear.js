// Accessories for the close figure draw only. Distances are in bind-space
// metres. The glasses and gathered hair follow the same cranium as the cap.
import { builder } from '../tourBoatMesh.js';
import { CREW_EYE_Y } from '../boat/crewMaterial.js';

export function headwear(sex) {
  const b = builder(), y = CREW_EYE_Y[sex], f = sex === 'female';
  const glass = 31, frame = 32, brass = 33, hair = 34, tie = 35;
  const z = f ? .101 : .107;
  for (const sign of [-1, 1]) {
    // A swept, chamfered lens with a continuous brow and narrow returns.
    const loop = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI * 2 * i / 16, shape = v => Math.sign(v) * Math.pow(Math.abs(v), .76);
      const x = .042 + .032 * shape(Math.cos(a)), h = .021 * shape(Math.sin(a));
      loop.push([sign * x, y + h + .002 + .045 * (x - .042), z - .030 * (x / .075)**2 - h * h * 4]);
    }
    const mid = [.042 * sign, y + .002, z - .006];
    for (let i = 0; i < 16; i++) {
      const tri = [mid, loop[i], loop[i + 1]];
      for (const p of sign > 0 ? tri : tri.reverse()) b.push(p, b.norm([p[0] * 9, (p[1] - y) * 9, 1]), glass);
    }
    b.tube(loop, .0021, 4, frame);
    b.tube([[.072 * sign, y + .012, z - .028], [.08 * sign, y + .012, .047], [.084 * sign, y + .006, -.005], [.078 * sign, y - .01, -.032]], .0036, 5, frame);
    b.cyl([.08 * sign, y + .012, .049], [.081 * sign, y + .011, .042], .0041, 5, brass);
  }
  b.tube([[-.014, y + .012, z], [0, y + .014, z + .003], [.014, y + .012, z]], .003, 5, frame);

  if (f) {
    // Short knot gathered below the cap. Off-centre locks and a tie stay
    // above the collar through the full head turn, even when looking aft.
    b.ball([0, y - .032, -.099], .036, hair, 7);
    b.cyl([0, y - .036, -.121], [0, y - .038, -.132], .026, 8, tie);
    b.ball([.002, y - .045, -.155], .039, hair, 9);
    for (let k = 0; k < 6; k++) {
      const arc = [];
      for (let j = 0; j <= 5; j++) {
        const t = j * Math.PI / 6, a = k * 2.4 + t * .51, r = (.037 + .003 * Math.sin(11 * k)) * Math.sin(t);
        arc.push([.002 + Math.cos(a) * r, y - .045 + Math.sin(a) * r, -.155 + .04 * Math.cos(t)]);
      }
      b.tube(arc, .0026, 4, hair);
    }
    for (const sign of [-1, 1]) for (let k = 0; k < 3; k++) {
      const strand = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        strand.push([sign * (.073 * (1. - t * t) + .001 * k), y + .022 - .006 * k - .05 * t - .014 * Math.sin(t * Math.PI), -.036 - .094 * t]);
      }
      b.tube(strand, .0037, 4, hair);
    }
  }
  return b.v;
}

export const dayWear = classes => `
  // Daylight wardrobe detail. The bind-space masks move with the pose.
  let shirt = INS[I + 4u].w;
  let isCrew = eyeY > 1.5 && shirt > 1.5;
  if (isCrew || (shirt >= 0. && shirt < 1.5)) {
    let p = v.bp;
    if (v.cls >= 31u) {
      if (INS[I + 11u].w < .5) { discard; }
      if (v.cls == 31u) {
        let view = normalize(-v.rp);
        let r = reflect(-view, nS);
        let glass = mix(vec3f(.015, .049, .059), vec3f(.056, .106, .149), smoothstep(-.15, .22, r.y));
        return glass * ambientAt(vec3f(0., 1., 0.)) * .21 + .13 * skyMirror(r);
      }
      alb = vec3f(.012, .015, .021); rough = .44;
      if (v.cls == 33u) { alb = vec3f(.46, .26, .087); metal = .58; }
      if (v.cls == 35u) { alb = vec3f(.09, .18, .21); fabric = 1.; }
    }
    if (v.cls == 34u || v.cls == ${classes.paddler_hair}u) {
      let streak = vnoise3(p * vec3f(410., 324., 62.));
      alb = select(INS[I + 10u].rgb, vec3f(.108, .046, .021), isCrew && eyeY < 1.68) * (.58 + .7 * streak);
      fabric = .19; rough = .84; sheen = .1;
    }
    if (v.cls == ${classes.paddler_hat}u) {
      let cr = vec2f(p.x, p.z + .012);
      let seam = abs(sin(3. * atan2(cr.x, cr.y + .00001))) * length(cr);
      let join = (1. - smoothstep(.002, .006, seam)) * (1. - smoothstep(.089, .113, p.z));
      let twill = vnoise3(p * vec3f(178., 212., 168.));
      let capDye = select(vec3f(.014, .024, .046), vec3f(.41, .32, .206), eyeY < 1.68);
      alb = select(alb, capDye, isCrew) * (.78 + .38 * twill) * (1. - join * .38);
      let peak = smoothstep(.084, .105, p.z);
      if (isCrew) { alb *= 1. - .54 * peak; }
      sheen = .20;
    }
    if (v.cls == ${classes.paddler_body}u) {
      // Neck occlusion, shade cast by the cap and warm reflected light.
      let eye = select(1.674, eyeY, isCrew);
      let head = smoothstep(1.47, 1.6, p.y);
      let shade = smoothstep(-.085, .006, p.y - eye) * smoothstep(-.045, .07, p.z);
      let neck = smoothstep(-.15, -.095, p.y - eye) * (1. - smoothstep(-.075, -.02, p.y - eye));
      let beard = smoothstep(-.034, .04, p.z) * (1. - smoothstep(-.069, -.030, p.y - eye)) * smoothstep(-.13, -.10, p.y - eye);
      let warmth = vec3f(.88, .71, .62) * (1. - .32 * neck) * mix(vec3f(1.), vec3f(.45, .54, .63), select(0., beard, eyeY > 1.68));
      alb *= mix(vec3f(1.), warmth, skinK);
      sunVis *= 1. - .82 * head * shade;
      if (isCrew) {
        // Bind the neckline to the body. A continuous ribbed collar covers
        // the jagged vertex-colour border between the neck and the sleeves.
        if (abs(p.x) < .228 && p.y > eye - .31 && p.y < eye - .108) {
          let rim = p.y - eye + .169 - .048 * smoothstep(.034, .154, abs(p.x)) + .033 * smoothstep(-.06, .074, p.z);
          let edging = smoothstep(-.023, -.018, rim) * (1. - smoothstep(-.005, -.002, rim));
          let cotton = (1. - smoothstep(-.003, .001, rim)) * smoothstep(-.305, -.275, p.y - eye);
          alb = mix(alb, INS[I + 6u].rgb * (1. - .38 * edging), cotton);
          skinK *= 1. - cotton;
          rough = mix(rough, .88, cotton);
          fabric = max(fabric, cotton);
        }
        let shoulder = smoothstep(.10, .22, abs(p.x)) * (1. - smoothstep(.29, .44, abs(p.x))) * smoothstep(1.24, 1.42, p.y);
        alb *= 1. - fabric * (.095 + .17 * shoulder);
      } else if (p.y > .79 && p.y < 1.208 && abs(p.x) < .27) {
        let waist = smoothstep(1.034, 1.037, p.y);
        let seam = 1. - smoothstep(.005, .018, abs(p.y - 1.03));
        alb = mix(INS[I + 7u].rgb, max(INS[I + 6u].rgb, vec3f(.045)), waist) * (.92 - .32 * seam);
        skinK = 0.; fabric = 1.; rough = .84;
      }
    }
    if (v.cls == ${classes.paddler_pfd}u) {
      let across = abs(col.x - .5);
      let back = 1. - smoothstep(.185, .247, across);
      let panel = 1. - smoothstep(.002, .007, abs(across - .121));
      let bind = 1. - smoothstep(.013, .029, abs(across - .145));
      let thread = 1. - smoothstep(.002, .004, abs(abs(col.y - .31) - .033));
      let weave = vnoise3(p * vec3f(122., 141., 75.));
      alb *= .81 + .18 * weave - .31 * back * panel;
      alb = mix(alb, vec3f(.024, .032, .04), back * bind * smoothstep(.46, .51, col.y) * .92);
      alb += vec3f(.054, .043, .033) * thread;
      rough = .86; fabric = .93; sheen = .22;
    }
  }
`;
