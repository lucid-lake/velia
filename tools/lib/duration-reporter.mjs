// A node:test reporter that writes each top-level test's wall time as JSON lines (tools/test-lane.mjs reads them):
//   {"file": "v2/tests/x.test.mjs", "name": "...", "ms": 123.4, "ok": true}
// Used beside the spec reporter: node --test --test-reporter=spec --test-reporter-destination=stdout
//   --test-reporter=./tools/lib/duration-reporter.mjs --test-reporter-destination=<file>
import { relative } from 'node:path';

export default async function* durations(source) {
  for await (const ev of source) {
    if (ev.type !== 'test:pass' && ev.type !== 'test:fail') continue;
    const d = ev.data;
    if (d.nesting !== 0 || d.details?.type === 'suite' || d.details?.duration_ms == null) continue;
    yield JSON.stringify({ file: d.file ? relative(process.cwd(), d.file) : null, name: d.name, ms: d.details.duration_ms, ok: ev.type === 'test:pass' }) + '\n';
  }
}
