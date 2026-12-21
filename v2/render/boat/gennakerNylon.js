// The tri-radial's warp runs toward each loaded corner. Keep wrinkles in
// material coordinates so the highlights follow the bag as it fills.
export const NYLON = `
  if (isGk && M.q.w <= 0.5) {
    let uv = saturate(v.uv);
    let span = max(0.08, chordHere);
    let lateral = min(uv.x, 1.0 - uv.x) * span;
    let cornerM = length(vec2f(lateral, h));
    let endM = min(cornerM, hoist - h);
    let hems = 1.0 - smoothstep(0.018, 0.045 + fw, min(lateral, h));
    let plies = (1.0 - smoothstep(0.38, 0.42 + fw, endM)) +
                (1.0 - smoothstep(0.71, 0.75 + fw, endM));
    let doubled = 0.50 * seam + 0.42 * hems + 0.22 * plies;
    let plyTransmission = exp(-doubled);

    // Vary the spacing down the seam. The shorter puckers die away first
    // as the boat recedes and the cloth becomes subpixel.
    let phase = M.p.y * 1.8 - 8.0 * uv.y;
    let angle = atan2(h, max(lateral, 0.001));
    let ray = angle * 32.0 + 1.3 * sin(7.0 * angle + cornerM) + 0.35 * sin(phase + 5.2 * angle) + 1.05 * sin(cornerM * 2.1 + angle * 3.6);
    let fan = (1.0 - smoothstep(1.4, 5.2, cornerM)) * smoothstep(0.04, 0.6, cornerM)
            * smoothstep(0.0, 0.13, abs(uv.x - 0.5));
    let pleat = uv.x * 44.0 + 1.2 * sin(11.0 * uv.x + 5.0 * uv.y) + 0.47 * sin(phase + 3.0 * uv.x);
    let head = smoothstep(0.31, 0.92, uv.y);
    let grain = (1.0 - smoothstep(0.45, 2.1, fwidth(pleat))) * (0.47 + 0.53 * head);
    let ripple = sin(ray) + 0.46 * sin(2.31 * ray + 0.3 * cornerM);
    let load = ripple * fan * (1.0 - smoothstep(0.45, 2.1, fwidth(ray)));
    let warp = (sin(pleat) + 0.49 * sin(2.38 * pleat + uv.y * 5.0)) * grain;
    let crimp = (crx + cry) * (1.0 - smoothstep(0.02, 0.085, fw));
    let side = select(-1.0, 1.0, dot(n0, V) > 0.0);
    let normal = side * normalize(n0 + tU * (0.13 * warp + 0.094 * load * sin(angle) + crimp * 0.03 - v.slope)
      + tV * (0.11 * load * cos(angle) + crimp * 0.04 + 0.035 * sin(phase + 8.0 * uv.x)));
    let grainLight = 1.0 + 0.065 * warp + 0.049 * load + 0.014 * crimp;
    let nylon = pow(base, vec3f(0.70)) * CALB * grainLight;
    let inc = dot(normal, s);
    let skySide = saturate(normal.y * 0.5 + 0.5);
    let grazing = 1.0 - saturate(dot(normal, V));
    let satin = 0.018 + 0.128 * grazing * grazing;
    let skyKey = normalize(vec3f(s.x, 0.42, s.z));
    let skyFacing = dot(normal, skyKey);
    let wrap = 0.42 + 0.50 * skySide + 0.44 * abs(skyFacing);
    let reflected = reflect(-V, normal);
    let gloss = pow(saturate(dot(reflected, skyKey)), 5.0);
    // Light from the deck falls away with distance up the rig.
    let deck = ownNightLight(normal);
    let env = max(vec3f(0.0), ambientAt(normal) - deck * (0.62 * h * h / (17.0 + h * h)))
            + navLightAt(v.world, normal);
    let farSky = nightLightAt(-normal) * (0.58 * plyTransmission);
    let through = max(-inc, 0.0) * plyTransmission * 0.54;
    let lit = eSun * (max(inc, 0.0) * sh + through) + env * wrap + farSky;
    let sheen = ((env + 0.42 * farSky) * (satin + gloss * 0.19) + eSun * gloss * sh * 0.066);
    let bag = (nylon * lit * (1.0 - 0.36 * doubled) + sheen * plyTransmission) / PI;
    return vec4f(bag, -1.0);
  }`;
