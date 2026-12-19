// Dry alluvium and irrigated parcels of the valley, in world metres.
export const MINDEN_GROUND = `
fn valley(p: vec2f) -> vec3f {
  let q = p - vec2f(30200.,-5300.);
  let size = vec2f(540.,390.);
  let u = (q + vec2f(83.,-117.)) / size;
  let cell = floor(u);
  let border = abs(fract(u) - 0.5);
  let m = mxNoise(q * 0.005);
  let streak = mxNoise(q * vec2f(0.024,0.036) + m);
  let wash = mxNoise(q * vec2f(0.0016,0.0028) + 0.17*m);
  let fleck = mxNoise(q * 0.77);
  let grain = mxNoise(q * 0.38);
  let small = mxNoise(q * 0.095);
  let dust = vec3f(0.29,0.20,0.113);
  var soil = mix(vec3f(0.065,0.07,0.031), dust, smoothstep(-0.48,0.4,0.57*wash + 0.46*m + 0.3*streak + 0.4*small + 0.15));

  let allotment = mxNoise(cell*0.84 + 1.3);
  let edge = min((0.5-border.x)*size.x, (0.5-border.y)*size.y);
  let block = (cell + vec2f(0.5)) * size - vec2f(83.,-117.);
  let parcel = max(abs(block.x)/1150.,abs(block.y)/1570.);
  if (parcel > 1. && allotment < 0.26) {
    let green = mix(vec3f(0.038,0.085,0.013), vec3f(0.21,0.17,0.065), smoothstep(-0.4,0.5,allotment));
    let plow = 0.94 + 0.06*sin(q.x*0.6) + 0.12*small;
    let field = select(1.,1.-smoothstep(177.,180.,length((fract(u)-0.5)*size)),allotment < -0.37);
    soil = mix(soil,green*plow,field*smoothstep(2.,6.,edge)*0.93);
    soil = mix(soil,vec3f(0.27,0.22,0.16),1.-smoothstep(1.5,3.,edge));
    soil *= 0.6 + 0.4*smoothstep(3.,10.,edge + 6.*small);
  } else {
    let brush = 1.-smoothstep(-0.27,0.04,grain + 0.14*small);
    soil *= 1.0 - 0.38*brush;
    let path = abs(q.x - 320. - q.y * 0.36 - 80.*wash);
    soil = mix(soil, dust, 1.-smoothstep(1.,4.,path));
  }
  // Worn shoulders and access tracks between the paved strips.
  let diagonal = abs(dot(p-vec2f(29617.1,-5754.),vec2f(-0.702,0.712)));
  let runwayDist = min(abs(q.x + 8. - 0.0075*q.y),diagonal);
  let grading = 1. - smoothstep(24.,50.,runwayDist + 6.*small + 12.*m);
  let verge = max(abs(q.x)/990.,abs(q.y)/1250.);
  soil = mix(soil,dust*0.89,0.75*grading*(1.-smoothstep(0.91,1.,verge)));
  let track = abs(q.x-940.-q.y*0.11);
  soil = mix(soil,vec3f(0.11,0.096,0.084),1.-smoothstep(6.,8.,track));
  return soil * (1.0 + grain*0.24 + 0.17*small + 0.12*streak + 0.15*fleck);
}
`;
