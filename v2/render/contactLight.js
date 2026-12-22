// Near-field contact shading for the multisampled desktop view. Sample opposite
// horizons together so planar surfaces (especially sloping water) cancel.
// Use view depth from the homogeneous divisor. No subtraction of km-scale
// world positions, no random phase per frame and no temporal history.
export const CONTACT_LIGHT = `
fn viewDistance(px: vec2i, hi: vec2i) -> f32 {
  let rawZ = textureLoad(tDepth, clamp(px, vec2i(0), hi), 0);
  let iw = F.invViewProj[2].w * rawZ + F.invViewProj[3].w;
  return 1.0 / max(1e-6, iw);
}
fn localHorizon(p: vec2i, d: vec2i, hi: vec2i, z: f32, footprint: f32) -> f32 {
  let h = z - viewDistance(p+d,hi);
  let width = length(vec2f(d)) * footprint;
  let fall = 1.0 - smoothstep(width * 2.0, width * 6.0, abs(h));
  return h * inverseSqrt(width*width + h*h) * fall;
}
fn contactLight(p: vec2i, dim: vec2f) -> f32 {
  let hi = vec2i(dim) - vec2i(1);
  let z = viewDistance(p,hi);
  if (z > 210.0) { return 1.0; }
  let focal = length(vec3f(F.viewProj[0].y,F.viewProj[1].y,F.viewProj[2].y))*dim.y*.5;
  let footprint = z/max(1.,focal);
  let radius = clamp(0.42/footprint,4.,24.);
  var occ = 0.;
  var v = vec2f(.995004,.099833);
  for (var k=0; k<4; k++) {
    let t = (f32(k)+.5)/4.;
    let d = vec2i(round((1.65 + t*t*radius)*v));
    let ridge = localHorizon(p,d,hi,z,footprint) + localHorizon(p,-d,hi,z,footprint);
    occ += clamp(ridge-.082,0.,1.);
    v = vec2f(-.737369*v.x-.675490*v.y,.675490*v.x-.737369*v.y);
  }
  let weight = 1.-smoothstep(65.,210.,z);
  return exp(-0.81*weight*occ/4.);
}
// A modest loss of light at the image circle, with neutral white balance
// at night. Meter daylight in scene-linear space before the AgX shoulder.
fn lensResponse(rgb: vec3f, r2: f32) -> vec3f {
  let day = smoothstep(.025,.43,F.sun.y);
  let edge = 1.0 - (.11 + .04*day)*min(1.,r2);
  let lum = dot(rgb,vec3f(.2126,.7152,.0722));
  let sun = smoothstep(.14,1.5,lum)*day;
  let tint = mix(vec3f(.984,1.002,1.021),vec3f(1.045,1.01,.956),sun);
  return rgb * edge * tint * mix(1.055,1.025,day);
}`;
