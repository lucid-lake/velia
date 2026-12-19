// Cloth reinforcement and batten masks shared by both lighting paths.
export const sailLayers = (RIG, CLOTH_UV) => `
  let tapes = max(max(band(sx, 0.07), band(chordHere - sx, 0.045)), band(h, 0.05));
  let tack = 1.0 - smoothstep(0.55, 0.75, sqrt(sx * sx + h * h));
  let clew = 1.0 - smoothstep(0.65, 0.85, sqrt((chordFoot - sx) * (chordFoot - sx) + h * h));
  let head = 1.0 - smoothstep(0.4, 0.55, abs(hoist - h));
  var pockets = 0.0; var reefBand = 0.0; var reefPts = 0.0; var uvStrip = 0.0;
  if (isMain) {
    ${RIG.battens.map((b) => `pockets = max(pockets, band(abs(h - hoist * ${b}), 0.035) * smoothstep(0.0, 0.03, v.uv.x));`).join(' ')}
    ${RIG.reefs.slice(1).map((r) => `{ let dy = abs(h - ${(RIG.mainLuff * r).toFixed(4)}); reefBand = max(reefBand, band(dy, 0.03) * 0.6);
      let dx = abs(fract(sx / 0.30) - 0.5) * 0.30; let tie = 1.0 - smoothstep(0.012, 0.016, sqrt(dx * dx + dy * dy));
      let endD = min(sx, chordHere - sx); let cr = 1.0 - smoothstep(0.022, 0.028, abs(sqrt(endD * endD + dy * dy) - 0.07) + 0.02);
      reefPts = max(reefPts, max(tie, cr)); }`).join(' ')}
  } else if (!isGk) {
    uvStrip = max(band(chordHere - sx, ${CLOTH_UV.leech}), band(h, ${CLOTH_UV.foot}));   // the furling jib's UV strip on the leech and foot
  }
  // Staggered reinforcement plies. Resolve the cut edges only when the cloth
  // covers enough pixels. Keep the original average weight at a distance.
  let detail = select(1.0 - smoothstep(0.025, 0.085, fw), 0.0, isGk);
  let corner = max(max(tack, clew), head);
  let radius = min(min(length(vec2f(sx, h)) / 0.65, length(vec2f(chordFoot - sx, h)) / 0.75), abs(hoist - h) / 0.475);
  let plies = band(radius, 0.46) + band(radius, 0.74) + band(radius, 1.04);
  let layers = seam * 0.35 + tapes + mix(corner * 2.0, plies, detail) + pockets + reefBand;
`;
