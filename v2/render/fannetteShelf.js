// A single patch on the east shelf of Fannette Island, in bay coordinates.
// Ribbon leaves and larger fish share a static vertex buffer. Motion is evaluated from the lake clock.
import { mulberry32 } from '../../src/sim/core/rng.js';
import { ATMO_WGSL, SKY_READ } from './sky.js';
import { WATER_WGSL } from './terrain.js';
import { UNDER_WGSL } from './underMedium.js';

import { habitat, HABITAT_WGSL } from './fannetteHabitat.js';

const beds = [[57,-12],[58,-8],[56,-4],[59,-2],[57,1],[60,4],[57,7],[59,9],[56,11],[55,14]];
// Centre x, z, depth, count and starting phase. The two inshore groups swim across the shelf.
const schools = [[60,-1,3.76,7,1.12],[61.7,3,3.29,6,-1.08],[62.7,-8,4.31,5,-1.5],[58,8,2.49,5,1.5]];
const clumps = 14, blades = 11, segments = 5, stride = 12;
export function shelfMesh(height) {
  const grassMax = beds.length * clumps * blades * segments * 6;
  const fishMax = schools.reduce((sum, school) => sum + school[3] * (6 * 10 * 6 + 8 * 3), 0);
  const data = new Float32Array((grassMax + fishMax) * stride), rand = mulberry32(721), tau = Math.PI * 2;
  let cursor = 0;
  const tri = (a, b, c) => {
    data.set(a, cursor); data.set(b, cursor + 12); data.set(c, cursor + 24);
    cursor += 36;
  };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(c, b, d); };
  // Broken bands of ribbon leaves follow the bottom contour. Each rosette shares a root.

  for (const [r,u] of beds) {
    for (let i = 0; i < clumps; i++) {
      const x = r + (rand() - 0.5) * 1.9, z = u + (rand() - 0.5) * 3.4;
      if (Math.hypot(x - 58.6, z + 2.45) < 1.02) continue;
      const y = height(x, z);
      if (!(y < -2 && y > -9)) continue;
      const size = 0.29 + rand() ** 1.5 * 0.6, hue = 0.64 + rand() * 0.44;
      for (let j = 0; j < blades; j++) {
        const a = j * 2.4 + rand(), dx = Math.cos(a), dz = Math.sin(a);
        const length = size * (0.62 + rand() * 0.53), bend = 0.12 + rand() * 0.92;
        const w = 0.009 + rand() * 0.014, phase = rand() * tau;
        function leaf(t, k) {
          const width = w * k * (1 - t ** 2.6), lateral = length * (bend * t * t + Math.sin(phase + 4 * t) * t * 0.19) + 0.025;
          return [x + dx * lateral - dz * width, y - 0.11 + t * length, z + dz * lateral + dx * width,
            -1, dx, t, dz, phase, hue, k, 0, 0];
        }
        for (let k = 0; k < segments; k++) {
          const a = k / segments, b = (k + 1) / segments;
          quad(leaf(a,-1), leaf(a,1), leaf(b,-1), leaf(b,1));
        }
      }
    }
  }
  const plantVertices = cursor / 12;
  // Silver-sided fish. Local x runs from snout to fork. Individual lengths in metres.
  for (const [r,u,depth,count,dir] of schools) {
    for (let k = 0; k < count; k++) {
      const x = r + (rand() - 0.5) * 1.27, z = u + (k - count / 2) * 0.49;
      const y = -depth + (rand() - 0.5) * 0.83, length = 0.18 + rand() * 0.22, phase = rand() * tau;
      if (height(x,z) > y - 0.6) continue;
      const v = (a,b,c,kind=0) => [x,y,z,length,a,b,c,phase,kind,dir,0,0];
      const profile = [[0,.004],[.095,.059],[.22,.095],[.39,.106],[.58,.082],[.72,.042],[.82,.024]];
      function ring(i,j) {
        const [l,b] = profile[i], a = tau * j / 10;
        return v(l, b * Math.sin(a), b * Math.cos(a) * 0.62);
      }
      for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < 10; j++)
        quad(ring(i,j), ring(i,j+1), ring(i+1,j), ring(i+1,j+1));
      for (const side of [-1,1]) {
        const fin = (l,h,d=0) => v(l,h,d,1);
        quad(fin(.78,0),fin(.8,.026*side),fin(.936,0),fin(1,.116*side));
        tri(fin(.24,-.02,.052*side),fin(.32,-.03,.058*side),fin(.43,-.09,.12*side));
      }
      tri(v(.32,.089,0,1),v(.46,.174,0,1),v(.56,.075,0,1));
      tri(v(.53,-.064,0,1),v(.68,-.122,0,1),v(.64,-.05,0,1));
    }
  }
  return { vertices: data.subarray(0, cursor), plantVertices };
}

const shader = frame => `diagnostic(off, derivative_uniformity);
${frame}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${WATER_WGSL}
${UNDER_WGSL}
struct Out { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) q: vec4f, @location(2) param: vec4f }
@vertex fn vs(@location(0) root: vec4f, @location(1) local: vec4f, @location(2) attr: vec4f) -> Out {
  var o: Out;
  let t = F.cam.w; let u = local.x; let phase = local.w;
  var p = root.xyz;
  if (root.w < 0.0) {
    let h = local.y;
    p += vec3f(0.047, 0.0, 0.029) * h * h * (sin(t * 1.3 + p.x * 0.6 + p.z + h) + 0.46 * sin(phase + t * 1.6));
  } else {
    let a = t * 0.25 + attr.y * 1.57 + 0.17 * sin(phase + t*.48);
    let bearing = select(0.0, 0.74, abs(attr.y) < 1.25);
    let along = vec3f(sin(bearing),0.0,cos(bearing)); let outward = vec3f(along.z,0.0,-along.x);
    let fw = normalize(along * (2.3 * sin(a)) + outward * (0.63 * cos(a)));
    let lateral = vec3f(fw.z,0.0,-fw.x);
    p += outward * (0.63 * sin(a)) - along * (2.3 * cos(a));
    let flick = sin(phase + 13.0 * t - 5.8 * u) * u * u * 0.12;
    p += root.w * (fw * (0.4 - u) + lateral * (local.z + flick) + vec3f(0.0,local.y,0.0));
    p.y += 0.09 * sin(t * 1.8 + phase);
  }
  o.p = p; o.q = local; o.param = vec4f(root.w, attr.xyz); o.pos = F.viewProj * vec4f(p,1.0);
  return o;
}
@fragment fn fs(i: Out) -> @location(0) vec4f {
  let v = normalize(F.cam.xyz - i.p); let q = i.q;
  let f = normalize(cross(dpdx(i.p), dpdy(i.p)));
  let n = select(-f,f,dot(f,v)>0.0); let d = max(0.0,-i.p.y);
  let w = i.p.xz + umSunU().xz * d;
  let shimmer = 1.0 + 0.28 * sin(w.x * 7.0 + F.cam.w * 1.7 + sin(w.y * 6.4 - F.cam.w));
  var lit: vec3f;
  if (i.param.x < 0.0) {
    let rib = 1.0 - smoothstep(0.0,0.19,abs(i.param.z));
    let alb = mix(vec3f(0.036,0.084,0.008),vec3f(0.33,0.46,0.038),q.y) * i.param.y * (0.92 + 0.32 * rib);
    lit = umLit(alb, normalize(n + vec3f(0.0,0.45,0.0)),d,shimmer) + alb * umEd(d) * umKeep() * q.y * 0.22;
  } else {
    let stripe = smoothstep(-0.03,0.045,q.y);
    let eye = distance(q.xy,vec2f(0.113,0.017));
    let gill = abs(q.x - 0.20 + q.y * q.y * 3.6);
    var alb = mix(vec3f(0.63,0.67,0.59),vec3f(0.068,0.106,0.079),stripe);
    alb *= (0.73 + 0.27 * smoothstep(0.0,0.013,gill)) * (0.88 + 0.12 * cos(q.x*67.0));
    alb = mix(alb,vec3f(0.13,0.119,0.064),i.param.y);
    alb = mix(vec3f(0.004),alb,smoothstep(0.015,0.023,eye));
    let flash = pow(max(0.0,dot(reflect(-v,n),umSunU())),16.0);
    let flank = exp(-abs(q.y)*49.0) * smoothstep(0.02,0.06,eye) * (1.0-i.param.y);
    lit = umLit(alb,n,d,shimmer) + umEd(d) * umKeep() / PI * (flash*0.34 + flank * 0.52);
  }
  return vec4f(umFog(lit,i.p),1.0);
}
${HABITAT_WGSL}`;

export function createShelf({ device, frameBGL, sky, frameStruct, hdrTarget, depthFormat, height, errors, detailGroups }) {
  const module = device.createShaderModule({ label: 'Fannette shelf', code: shader(frameStruct) });
  const vertices = detailGroups ? null : shelfMesh(height).vertices;
  if (!detailGroups && !vertices.length) return () => {};
  function upload(data) {
    const gpu=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.VERTEX,mappedAtCreation:true});
    new Float32Array(gpu.getMappedRange()).set(data);
    gpu.unmap();
    return gpu;
  }
  const buffer = vertices && upload(vertices);
  const detail = (detailGroups ?? habitat(height)).map(({model,instances})=>({
    model:upload(model),instances:upload(instances),n:model.length/8,count:instances.length/12
  }));
  const pipes = new Map();
  return function draw(pass, c, count) {
    if (!pipes.has(count)) {
      const attributes = [0,1,2].map(shaderLocation => ({ shaderLocation, offset: shaderLocation * 16, format: 'float32x4' }));
      pipes.set(count, null);
      const base = {
        label: 'Fannette shelf', layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL] }),
        vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 48, attributes }] },
        fragment: { module, entryPoint: 'fs', targets: [hdrTarget] },
        depthStencil: { format: depthFormat, depthCompare: 'greater', depthWriteEnabled: true },
        multisample: { count }
      };
      const slot = shaderLocation=>({shaderLocation,offset:(shaderLocation<2?shaderLocation:shaderLocation-2)*16,format:'float32x4'});
      const extra = { ...base,
        vertex: {module,entryPoint:'detail',buffers:[
          {arrayStride:32,attributes:[0,1].map(slot)},
          {arrayStride:48,stepMode:'instance',attributes:[2,3,4].map(slot)}
        ]},
        fragment:{...base.fragment,entryPoint:'habitatFS'}
      };
      Promise.all([base,extra].map(spec=>device.createRenderPipelineAsync(spec))).then(pair => pipes.set(count,pair)).catch(e => errors.push('Fannette shader: ' + e.message));
    }
    if (!pipes.get(count)) return;
    pass.setBindGroup(1, sky.skyBG);
    if (buffer) {
      pass.setPipeline(pipes.get(count)[0]); pass.setVertexBuffer(0,buffer);
      pass.draw(vertices.length / 12); c.calls++; c.triangles += vertices.length / 36;
    }
    pass.setPipeline(pipes.get(count)[1]);
    for (const g of detail) {
      pass.setVertexBuffer(0,g.model); pass.setVertexBuffer(1,g.instances);
      pass.draw(g.n,g.count); c.calls++; c.triangles += g.n*g.count/3;
    }
  };
}
