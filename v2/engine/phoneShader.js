// The lake shaders share large libraries. WebKit has to process those helpers even
// for small passes like the cabin portal. Keep every attributed function (including
// all entry points), and transitively keep anything called from retained code.
// Only handle our ASCII, line-comment WGSL subset. Leave unfamiliar input alone.
// Keep line numbers intact for getCompilationInfo.
export function phoneShader(code) {
  if (code.length < 4096 || code.includes('/*')) return code;
  const src = code.replace(/\/\/[^\r\n\v\f\u0085\u2028\u2029]*/g, (s) => ' '.repeat(s.length));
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
        helpers.set(match[1], { start, end, used: false });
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
    visit(src.slice(fn.start, fn.end));
  }
  let out = '';
  pos = 0;
  for (const fn of helpers.values()) {
    if (fn.used) continue;
    out += code.slice(pos, fn.start) + ' ' + code.slice(fn.start, fn.end).replace(/[^\r\n]+/g, '');
    pos = fn.end;
  }
  return out + code.slice(pos);
}
