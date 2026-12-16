// A phone whose line drops the card's UI chunks once (engine/chunkRecover.js importRetry, ui/m4.js): the field's iPhone load_fails
// "Importing a module script failed." at ui:m4 and ui:front, both at once, a few seconds into the load.
//   an iPhone (844 × 390, Safari's UA, touch), the live page: the first request of each of the two chunks the card's UI waits on
//   (ui/front.js, ui/sail.js: the two load_fail stages) fails as a dropped line does; the page boots on the
//   same load, with no reload (no ?_r= in its address, one navigation), Sail's UI and the front door up, no Couldn't-load line,
//   no UI chunk error in __velia.errors; each chunk was asked for again, at its own address with ?retry=
// Run by `npm run test:pages:v2 -- bootChunkDrop`, or node v2/tests/pages/bootChunkDrop.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const CHUNKS = ['front', 'sail'];
const asked = Object.fromEntries(CHUNKS.map((c) => [c, []]));
let navigations = 0;

// the drop: the DevTools protocol fails each chunk's first request (the line dropped) and lets every later one through
const dropOnce = async (s) => {
  await s.send('Fetch.enable', { patterns: CHUNKS.map((c) => ({ urlPattern: `*/ui/${c}.js*` })) });
  s.on('Fetch.requestPaused', (ev) => {
    const c = CHUNKS.find((k) => new URL(ev.request.url).pathname.endsWith(`/ui/${k}.js`));
    const first = c && asked[c].push(ev.request.url) === 1;
    s.send(first ? 'Fetch.failRequest' : 'Fetch.continueRequest', first ? { requestId: ev.requestId, errorReason: 'InternetDisconnected' } : { requestId: ev.requestId }).catch(() => {});
  });
};

try {
  const t = await h.boot({ viewport: [844, 390], query: 'seed=1&hour=13&mute=1&attract=0', person: true, cdp: dropOnce,
    context: { userAgent: UA, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
    ready: () => !!window.__velia.m4?.ui && !!window.__velia.m4?.front });
  t.page.on('framenavigated', (f) => { if (f === t.page.mainFrame()) navigations++; });
  await t.sailFor(1);
  const s = await t.eval(() => ({
    href: location.href, navs: performance.getEntriesByType('navigation').length,
    ui: document.body.classList.contains('m4ui'), failed: document.getElementById('lk-load')?.hasAttribute('data-load-failed') ?? false,
    errors: (window.__velia.errors ?? []).filter((e) => /^(m4 ui|front door):/.test(e)),
  }), null, 'the page after the drop');
  check(!new URL(s.href).searchParams.has('_r') && navigations === 0, `the same load, no reload (${s.href.split('?')[1]}; ${navigations} navigations since the boot)`);
  check(s.ui && !s.failed, `Sail's UI and the front door up, no Couldn't-load line (m4ui ${s.ui}, load-failed ${s.failed})`);
  check(s.errors.length === 0, `no UI chunk error kept (${s.errors[0] ?? 'none'})`);
  for (const c of CHUNKS) {
    const again = asked[c].slice(1);
    const seen = asked[c].map((u) => new URL(u).search || '(plain)').join(', ');
    check(asked[c].length >= 2 && again.every((u) => new URL(u).searchParams.has('retry')), `${c}.js: dropped once, asked for again at its own address with ?retry= (${seen})`);
  }
  check(t.errors.length === 0, `no page errors (${t.errors[0] ?? 'none'})`);
  await t.close();
} catch (e) {
  check(false, `run: ${String(e?.message ?? e).split('\n')[0]}`);
}
h.done();
