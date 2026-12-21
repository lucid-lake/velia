export const DECK_LIGHT_WGSL = `// Cabin spill is local to the companionway. Approximate its centre from
// the actual navigation lamps so pitch and roll carry the pool of light.
// Reuse the ambient term for the sky, moon and twilight without dimming
// them. Other boats do not inherit the player's light.
fn deckIrradiance(n: vec3f, world: vec3f) -> vec3f {
  let sky = ambientAt(n);
  if (F.sun.y >= 0.0) { return sky; }
  let hatch = mix(SH.nav[0].xyz, SH.nav[1].xyz, 0.62);
  let offset = world - hatch;
  let d2 = dot(offset, offset);
  let pool = 1.0 / (1.0 + d2 * 0.24);
  let facing = clamp(0.55 - 0.45 * dot(n, offset) * inverseSqrt(0.16 + d2), 0.0, 1.0);
  let rail = smoothstep(-1.1, -0.25, offset.y);
  // A small diffuse return from the lit deck reaches rigging and canvas.
  let spill = (pool * (0.27 + facing) + 0.16 / (1.0 + 0.08 * abs(offset.y))) * mix(0.18, 1.0, rail);
  return max(sky - ownNightLight(n) * (1.0 - spill), vec3f(0.0));
}`;
