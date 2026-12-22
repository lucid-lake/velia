import { HEAD, FULLSCREEN, TONEMAP, TONEMAP_MODES } from './shaders.js';

const flat = `${HEAD}${FULLSCREEN}\n@fragment fn fs(v: VOut) -> @location(0) vec4f { return vec4f(0.1, 0.12, 0.2, 1.0); }`;

function pipeline(module, layout, format) {
  return {
    layout,
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  };
}

// Return the same depth requirement to the frame graph and draw pass. A live
// desktop can switch sample counts between frames without building a pipeline.
export function registerTonemaps({ reg, inGroup, format, msaa, desk, stormOn, rainbowOn, spray, layouts, liteLayout }) {
  const contactLight = (n) => desk && n > 1;
  inGroup('sweep', () => reg.add('tonemap-none', pipeline(reg.shader('tonemap-none', flat), liteLayout, format)));
  for (const mode of TONEMAP_MODES) {
    if (mode !== 'plain' && !stormOn) continue;
    if (mode === 'bow' && !rainbowOn) continue;
    const name = mode === 'bow' ? 'tonemap' : `tonemap-${mode}`;
    const desc = (n) => {
      const contact = contactLight(n);
      const mod = reg.shader(n === msaa ? name : `${name}@${n}x`, TONEMAP(n, mode, { spray, contact }));
      return pipeline(mod, mode === 'bow' || contact ? layouts.get(n) : liteLayout, format);
    };
    inGroup(mode === 'plain' ? 'core' : 'storm', () => reg.add(name, mode === 'bow' || desk ? desc : desc(msaa)));
  }
  return contactLight;
}
