// The lake shaders share large libraries. WebKit has to process those helpers even
// for small passes like the cabin portal. Keep every attributed function (including
// all entry points), and transitively keep anything called from retained code.
// Only handle our ASCII WGSL subset with non-nested comments. Leave unfamiliar input alone.
// Keep line numbers intact for getCompilationInfo.
export function phoneShader(code) {
  if (code.length < 4096) return code;
  // Water has an inline block comment. Blank comments for the brace scan only.
  // A nested or incomplete block falls back to the original module.
  const src = code.replace(/\/\/[^\r\n\v\f\u0085\u2028\u2029]*|\/\*(?:(?!\/\*)[\s\S])*?\*\//g, (s) => ' '.repeat(s.length));
  if (src.includes('/*') || src.includes('*/')) return code;
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(src)) return code;
  const helpers = new Map();
  let start = 0, depth = 0;
  for (const token of src.matchAll(/[{};]/g)) {
    const end = token.index + 1;
    if (token[0] === '{') { depth++; continue; }
    if (token[0] === '}' && --depth < 0) return code;
    if (depth) continue;
    if (token[0] === '}') {
      const match = /^\s*fn\s+(\w+)\s*\(/.exec(src.slice(start, end));
      if (match) {
        if (helpers.has(match[1])) return code;
        // stormOff.fillFrame always writes storm.x = 0. Keep the exact
        // first return of a guarded helper and drop only its unreachable tail.
        const guard = /\{\s*if\s*\(F\.storm\.x < 0\.5(?: \|\| \(F\.rain\.z <= 0\.0 && F\.track\.z <= 0\.0\))?\)\s*\{\s*(return (?:k|0\.0|vec2f\(0\.0\));)\s*\}/;
        const body = src.slice(start, end);
        const early = guard.exec(body);
        const stub = early && early.index === body.indexOf('{')
          ? { brace: start + early.index, result: early[1] } : null;
        helpers.set(match[1], { start, end, used: false, stub });
      }
    }
    start = end;
  }
  if (depth || !helpers.size) return code;

  const pending = [];
  function visit(text) {
    for (const call of text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) {
      const fn = helpers.get(call[1]);
      if (fn && !fn.used) { fn.used = true; pending.push(fn); }
    }
  }
  let pos = 0;
  for (const fn of helpers.values()) { visit(src.slice(pos, fn.start)); pos = fn.end; }
  visit(src.slice(pos));
  while (pending.length) {
    const fn = pending.pop();
    if (!fn.stub) visit(src.slice(fn.start, fn.end));
  }
  let out = '';
  pos = 0;
  for (const fn of helpers.values()) {
    if (fn.used && !fn.stub) continue;
    const cut = fn.used ? fn.stub.brace + 1 : fn.start;
    out += code.slice(pos, cut) + (fn.used ? ' ' + fn.stub.result + ' }' : ' ');
    out += code.slice(cut, fn.end).replace(/[^\r\n]+/g, '');
    pos = fn.end;
  }
  return out + code.slice(pos);
}
