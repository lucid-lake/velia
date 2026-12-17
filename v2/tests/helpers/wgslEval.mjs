// Run a few scalar statements of a generated WGSL string in JS, so a test can check the shader against its JS twin by what it
// computes, not by its text: the shader's own `let` lines (in order, from a start marker), its numeric `const`s, and the WGSL
// built-ins a scalar line uses. Vectors only as stubs the caller passes (a noise read, a uniform's member).
//   const W = wgslScope(src, 'fn livery(');   W.lets(['y', 'tops'], env) → { y, tops }
//   W.expr('(*s).alb *= ', env) → the value after a marker up to its ';' (with the lets so far in scope); W.cond('lk > 0.0', env)
//   W.args('livery(', env, [8, 9]) → the picked top-level arguments of the next call, evaluated;   W.text(marker) → a statement's text
//   W.vec('let nW = ', env, ['nW0', 'V']) → a vec3 expression, one component at a time (each named vector's component in scope;
//     normalize: done on the whole vector after; dot and length: the caller's stubs over the whole vectors)
const BUILTINS = {
  smoothstep: (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); },
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)), mix: (a, b, t) => a + (b - a) * t, step: (e, x) => (x < e ? 0 : 1),
  select: (f, t, c) => (c ? t : f), max: Math.max, min: Math.min, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs, pow: Math.pow,
  sin: Math.sin, cos: Math.cos, sign: Math.sign, floor: Math.floor, fract: (x) => x - Math.floor(x), f32: (x) => x,
  vec2f: (...a) => a, vec3f: (...a) => a,
};
// the text from i to the ';' that closes the statement (outside brackets)
function statementEnd(src, i) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth--;
    else if (ch === ';' && depth === 0) return j;
  }
  throw new Error(`no ';' after ${src.slice(i, i + 40)}`);
}
// a source's numeric consts and a compiled expression, each kept once (a sweep reads the same lines thousands of times)
const CONSTS = new Map(), FNS = new Map();
const constsOf = (src) => {
  let c = CONSTS.get(src);
  if (!c) { c = {}; for (const m of src.matchAll(/\bconst (\w+) = (-?[\d.]+(?:e-?\d+)?);/g)) c[m[1]] = Number(m[2]); CONSTS.set(src, c); }
  return c;
};
const compiled = (keys, js) => { const k = `${keys.join(',')}|${js}`; let f = FNS.get(k); if (!f) { f = Function(...keys, `return (${js});`); FNS.set(k, f); } return f; };
const toJs = (e) => e.replace(/\(\*s\)\./g, 's.').replace(/\b(0x[0-9a-fA-F]+)u\b/g, '$1').replace(/(\d)u\b/g, '$1');
export function wgslScope(src, start = '') {
  const from = start ? src.indexOf(start) : 0;
  if (from < 0) throw new Error(`no ${start} in the WGSL`);
  const consts = constsOf(src);
  let at = from;
  const scope = {};
  const run = (expr, env) => {
    const all = { ...BUILTINS, ...consts, ...scope, ...env };
    const keys = Object.keys(all).filter((k) => /^[A-Za-z_]\w*$/.test(k));
    return compiled(keys, toJs(expr))(...keys.map((k) => all[k]));
  };
  return {
    // each named `let`, the next one after the last read, evaluated with env and the lets so far
    lets(names, env = {}) {
      const out = {};
      for (const n of names) {
        const re = new RegExp(`\\blet ${n} = `, 'g'); re.lastIndex = at;
        const m = re.exec(src); if (!m) throw new Error(`no let ${n} after ${start}`);
        const s = m.index + m[0].length, e = statementEnd(src, s);
        out[n] = scope[n] = run(src.slice(s, e), env); at = e;
      }
      return out;
    },
    // the expression after a marker (the next one after the last read) up to its ';', evaluated
    expr(marker, env = {}) {
      const i = src.indexOf(marker, at); if (i < 0) throw new Error(`no ${marker} after ${start}`);
      const s = i + marker.length, e = statementEnd(src, s); at = e;
      return run(src.slice(s, e), env);
    },
    // every statement after a marker up to the end marker (or the source's end), each evaluated (the same line in several blocks)
    every(marker, env = {}, end = null) {
      const stop = end ? src.indexOf(end, at) : src.length;
      const out = []; let i = src.indexOf(marker, at);
      while (i >= 0 && i < stop) { const s = i + marker.length, e = statementEnd(src, s); out.push(run(src.slice(s, e), env)); i = src.indexOf(marker, e); }
      return out;
    },
    // the top-level arguments of the next call (the marker includes its '('), those at the indices pick evaluated with env and
    // the lets so far (the others null)
    args(marker, env = {}, pick = null) {
      const i = src.indexOf(marker, at); if (i < 0) throw new Error(`no ${marker} after ${start}`);
      const s = i + marker.length, out = []; let depth = 0, a = s, j = s;
      for (; j < src.length; j++) {
        const ch = src[j];
        if (ch === '(' || ch === '[') depth++;
        else if ((ch === ')' || ch === ']') && depth > 0) depth--;
        else if (ch === ',' && depth === 0) { out.push(src.slice(a, j)); a = j + 1; }
        else if (ch === ')' && depth === 0) { out.push(src.slice(a, j)); break; }
      }
      at = j; return out.map((e, k) => (!pick || pick.includes(k) ? run(e.trim(), env) : null));
    },
    // the text of the statement after a marker (the next one after the last read)
    text(marker) {
      const i = src.indexOf(marker, at); if (i < 0) throw new Error(`no ${marker} after ${start}`);
      const s = i + marker.length, e = statementEnd(src, s); at = e; return src.slice(s, e);
    },
    // a vec3 expression after a marker, evaluated one component at a time: each name in vecs is a 3-array in env, bound to its
    // component k; normalize(x) is the identity per component and the whole result is normalized after (so a select of
    // normalized arms comes out unit); dot and length come from env as stubs over the whole vectors
    vec(marker, env, vecs) {
      const i = src.indexOf(marker, at); if (i < 0) throw new Error(`no ${marker} after ${start}`);
      const s = i + marker.length, e = statementEnd(src, s); at = e;
      const r = [0, 1, 2].map((k) => run(src.slice(s, e), { ...env, normalize: (x) => x, ...Object.fromEntries(vecs.map((n) => [n, env[n][k]])) }));
      const l = Math.hypot(...r); return r.map((x) => x / l);
    },
    // the condition of the next `if (` whose text starts with head, evaluated
    cond(head, env = {}) {
      const i = src.indexOf(`if (${head}`, at); if (i < 0) throw new Error(`no if (${head} after ${start}`);
      let depth = 0, j = i + 3;
      for (; j < src.length; j++) { if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break; }
      at = j; return run(src.slice(i + 4, j), env);
    },
  };
}
