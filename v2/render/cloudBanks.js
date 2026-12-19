// Clip each ray against the bank and the actual pixel depth. In particular,
// cockpit fittings remain clear while the chase camera can lose the wing.
export const BANK_WGSL = `
@group(1) @binding(5) var bankNoise: texture_3d<f32>;
@group(1) @binding(6) var bankSampler: sampler;
// Long wisps along the basin diagonal, narrow through the core.
fn bankSpace(v: vec3f) -> vec3f {
  return vec3f((v.x+v.z)*0.707107, v.y, (v.x-v.z)*0.707107);
}
fn throughBanks(dir: vec3f, scene: f32, bg: vec4f) -> vec4f {
  let radii = vec3f(210.0, 86.0, 67.0);
  let v = bankSpace(dir) / radii;
  let vv = dot(v,v);
  var T = 1.0;
  var light = vec3f(0.0);
  for (var k=0u; k<u32(NU.banks.x); k++) {
    let bank = NU.centres[k];
    let p = bankSpace(F.cam.xyz - bank.xyz) / radii;
    let mid = -dot(p,v) / vv;
    let closest = p + v * mid;
    let halfChord = sqrt(max(0.0, (1.0 - dot(closest,closest)) / vv));
    let a = max(2.5, mid - halfChord);
    let b = min(scene, mid + halfChord);
    if (b <= a) { continue; }
    let stepM = (b-a) / 12.0;
    for (var i=0; i<12; i++) {
      let q = p + v * (a + (f32(i)+0.5)*stepM);
      let warp = textureSampleLevel(bankNoise, bankSampler, q*radii/294.0, 0.0);
      let fine = textureSampleLevel(bankNoise, bankSampler, (q*radii + 22.0*(warp.rgb-0.5))/112.0, 0.0);
      let noise = dot(fine,vec4f(0.53,0.29,0.13,0.05));
      let r = length(q) + 0.48*(0.5-warp.r) + 0.29*(0.5-noise);
      let edge = smoothstep(0.24,0.93,r);
      let density = (1.0-edge)*smoothstep(0.10,0.57,noise+warp.g*0.32);
      let lit = smoothstep(-0.65,0.78,q.y+0.38*dot(q,bankSpace(F.sun.xyz))+0.42*(warp.b-0.55));
      let silver = edge*edge*(0.31+noise)*(0.38+lit);
      let colour = vec3f(0.115,0.165,0.23)*(0.38+lit)*(0.57+noise)+silver*vec3f(0.67,0.75,0.85);
      let trans = exp(-bank.w*density*stepM*0.24);
      light += colour*T*(1.0-trans);
      T *= trans;
      if (T < 0.001) { break; }
    }
    if (T < 0.001) { break; }
  }
  let daylight = mix(0.018,1.0,smoothstep(-0.12,0.21,F.sun.y));
  return vec4f(light*daylight/max(F.params.x,0.0001)+T*bg.rgb,T*bg.a);
}`;
