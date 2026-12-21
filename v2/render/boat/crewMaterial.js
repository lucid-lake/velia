// Bind-frame eye centres measured on the two crew meshes (metres). On
// board, the unused paddle alpha carries eye height. Other instances
// write 1 or less there, including pilots wearing the same long sleeves.
export const CREW_EYE_Y = Object.freeze({ male: 1.6986, female: 1.6561 });

export const crewMaterial = (classes) => `
  let eyeY = INS[I + 12u].w;
  if (eyeY > 1.5 && INS[I + 4u].w > 1.5) {
    rimGlow = SLOOP_RIM;
    let maleFit = eyeY > 1.68;
    let x = abs(v.bp.x);
    let y = v.bp.y;
    let face = vec2f(x - select(0.0345, 0.0338, maleFit), y - eyeY);
    if (v.cls == ${classes.paddler_body}u) {
      // The cap shades the sockets. A warm cheek just below each eye.
      let front = smoothstep(0.01, 0.055, v.bp.z) * (1.0 - smoothstep(0.07, 0.095, x));
      let brow = smoothstep(-0.045, 0.015, face.y);
      let cheek = 1.0 - smoothstep(0.01, 0.043, length(face - vec2f(0.009, -0.036)));
      alb *= mix(vec3f(1.0), vec3f(1.10, 0.92, 0.90), front * cheek) * (1.0 - 0.23 * front * brow);

      // Contrast sleeve panel and bound cuff. The open fingertips extend
      // past a suede palm and a dark wrist strap.
      let wrist = x - select(0.641, 0.706, maleFit);
      let cuff = INS[I + 6u].w - x;
      let sleeve = smoothstep(0.0, 0.005, cuff) * (1.0 - smoothstep(0.045, 0.05, cuff)) * v.g.x;
      alb *= 1.0 - sleeve * 0.30;
      let glove = smoothstep(-0.034, -0.029, wrist) * (1.0 - smoothstep(0.112, 0.118, wrist));
      let strap = 1.0 - smoothstep(0.009, 0.015, wrist);
      let binding = 1.0 - smoothstep(0.002, 0.005, abs(wrist - 0.098));
      let leather = mix(vec3f(0.105, 0.078, 0.056), vec3f(0.021, 0.027, 0.036), strap);
      alb = mix(alb, leather + vec3f(0.12, 0.11, 0.08) * binding, glove);
      rough = mix(rough, 0.74, glove);
      fabric = mix(fabric, 0.35, glove);
      skinK *= 1.0 - glove;
    } else if (v.cls == ${classes.paddler_eyes}u) {
      let r = length(face);
      let iris = 1.0 - smoothstep(0.005, 0.007, r);
      let pupil = 1.0 - smoothstep(0.002, 0.0035, r);
      alb = mix(alb, vec3f(0.068, 0.046, 0.028), iris) * (1.0 - 0.86 * pupil);
      rough = 0.33;
    } else if (v.cls == ${classes.paddler_pfd}u) {
      // A pair of pale shoulder strips on the back and a buckle on
      // each side of the zip. Keep the existing side webbing clear.
      // Broad pressure folds in the jacket above the webbing.
      let clothFold = col.y * 43.0 + 2.1 * sin(col.x * 9.7) + col.x * 4.3;
      let tuck = (0.5 + 0.5 * cos(clothFold)) * (1.0 - smoothstep(0.3, 0.65, col.y));
      alb *= 0.94 - 0.18 * tuck * tuck;
      let centre = abs(col.x - 0.5);
      let strips = (1.0 - smoothstep(0.016, 0.022, abs(centre - 0.081))) *
        smoothstep(0.59, 0.62, col.y) * (1.0 - smoothstep(0.85, 0.88, col.y));
      let buckle = (1.0 - smoothstep(0.018, 0.024, abs(centre - 0.46))) *
        (1.0 - smoothstep(0.052, 0.066, abs(col.y - 0.31)));
      alb = mix(alb, vec3f(0.58, 0.64, 0.56), strips);
      alb = mix(alb, vec3f(0.064, 0.070, 0.074), buckle);
      rough = mix(rough, 0.48, max(strips, buckle));
    }
  }`;
