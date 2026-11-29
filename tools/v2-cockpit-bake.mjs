// M4 (Velia v2): bake v1's 3D cockpit (src/stations/sloop/cockpit3d.js, built by helmStation.js) into a binary asset v2 reads
// without three.js (v2/render/cockpit/asset.js). It starts its own v1 Vite, opens v1 Sail live with the cockpit up in headless
// Chrome, serializes everything under the cockpit's root (cameras and lights skipped) in the root's frame (the root's turn and
// the content's sink zeroed for the read), packs every texture image into one atlas and writes CKB1 (format below), gzip -9.
//   node tools/v2-cockpit-bake.mjs [--only desktop|phone|wide] [--out v2/assets/cockpit] [--port 5291]
// Out: v2/assets/cockpit/desktop.ckb.gz (1280 x 720), phone.ckb.gz (844 x 390, a phone held sideways: touch + coarse pointer) and
// wide.ckb.gz (1920 x 720: an ultrawide's longer coaming, #46).
//
// CKB1 (little endian): 'CKB1', u32 jsonBytes, the JSON (utf8), zero pad to a multiple of 4, one binary blob. The JSON says
// where everything is in the blob (`buffers`: [byteOffset, byteLength] from the blob's start), the vertex layout (`layout`), the
// uv rule for the atlas (`atlas.uvRule`). Same input → same bytes (no timestamps; DFS order; first-seen order for materials and
// images; pngjs encodes the atlas from the raw RGBA, so the PNG bytes do not depend on a browser encoder).
//
// helmStation's cockpit getter has no anchors: the bake patches the served helmStation.js (in this browser only, through a
// route) to add `anchors: ck.anchors` to that getter; the page's own objects are then read as they are.
import { chromium } from 'playwright-core';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer as netServer } from 'node:net';
import { PNG } from 'pngjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const OUT = resolve(ROOT, arg('out', 'v2/assets/cockpit'));
const ONLY = arg('only', null);
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) { console.error(`Chrome not found at ${CHROME}; set LAKESHORE_CHROME`); process.exit(2); }
const QUERY = '/?mode=sail&seed=1&hour=15&wind=2&hud=full&birds=0&noload=1&filmui=1&once=0&attract=0&quality=high&music=0&metrics=0&mute=1&keylegend=0';
const SEEN = { welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const BAKES = [
  { kind: 'desktop', viewport: [1280, 720], ctx: {} },
  { kind: 'phone', viewport: [844, 390], ctx: { hasTouch: true, isMobile: true, userAgent: UA_IPHONE } },
  // BACKLOG-v2 #46: an ultrawide's longer coaming (v1 rebuilds the shell at hw = 3.3 × aspect / (16:9)); baked at 8:3 (hw 4.95),
  // v2 takes it for a desktop wider than WIDE_AT (render/cockpit.js): its ends leave the frame up to 8:3 and the instruments
  // stay on screen down to about 1.9:1
  { kind: 'wide', viewport: [1920, 720], ctx: {} },
].filter((b) => !ONLY || b.kind === ONLY);

const portFree = (p) => new Promise((ok) => { const s = netServer(); s.once('error', () => ok(false)); s.listen(p, '127.0.0.1', () => s.close(() => ok(true))); });
const freePort = () => new Promise((ok, no) => { const s = netServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

// ---- in the page: read the cockpit ------------------------------------------------------------------------------------------
// Runs synchronously inside one evaluate (the page's own frame loop cannot interleave); everything it changes it puts back.
function readCockpit() {
  const L = window.__lakeshore, st = L.station, c = st.cockpit;
  if (!c) throw new Error('no cockpit mounted');
  const root = c.root, P = c.parts, A = c.anchors;
  if (!A) throw new Error('the cockpit getter has no anchors (the helmStation.js patch did not apply)');
  const content = root.children.find((o) => o.children.some((k) => k.name === 'helm'));
  const saved = { ry: root.rotation.y, cy: content.position.y, crx: content.rotation.x };
  const PR = P.pro;
  const b64 = (ta) => { const u = new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const ease = (k) => k * k * (3 - 2 * k);
  try {
    root.rotation.y = 0; content.position.y = 0; content.rotation.x = 0;
    if (PR) PR.cover(0);   // the bake's state: the PRO cover closed (the default); its motion is sampled below
    root.updateMatrixWorld(true);
    const rootInv = root.matrixWorld.clone().invert();

    // ---- the nodes: depth first, root first; cameras and lights (and anything under them) skipped
    const nodes = [], nodeIx = new Map(), objs = [];
    const visit = (o, parent) => {
      if (o.isCamera || o.isLight) return;
      const i = objs.length; nodeIx.set(o, i); objs.push(o);
      const isRoot = parent < 0;
      nodes.push({ name: o.name ?? '', parent,
        p: isRoot ? [0, 0, 0] : [o.position.x, o.position.y, o.position.z],
        q: isRoot ? [0, 0, 0, 1] : [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w],
        s: isRoot ? [1, 1, 1] : [o.scale.x, o.scale.y, o.scale.z],
        r: isRoot ? [0, 0, 0] : [o.rotation.x, o.rotation.y, o.rotation.z],
        ...(o.rotation.order !== 'XYZ' ? { order: o.rotation.order } : {}),
        visible: o.visible });
      for (const k of o.children) visit(k, i);
    };
    visit(root, -1);
    const N = (o, what) => { const i = nodeIx.get(o); if (i == null) throw new Error(`role ${what}: not in the tree`); return i; };

    // ---- the textures (by image: one canvas used as map and emissiveMap is one image)
    const faceTex = new Set(['chart', 'wind'].map((s) => P.inst?.[s]?.face?.material?.map).filter(Boolean));
    const images = [], imgIx = new Map(), texFlags = [];
    const texIndex = (t, where) => {
      if (!t) return null;
      if (faceTex.has(t)) return 'liveFace';
      const img = t.image ?? t.source?.data;
      if (imgIx.has(img)) return imgIx.get(img);
      const rep = t.repeat, off = t.offset;
      const notId = rep.x !== 1 || rep.y !== 1 || off.x !== 0 || off.y !== 0 || (t.rotation ?? 0) !== 0;
      const wraps = t.wrapS !== 1001 || t.wrapT !== 1001;   // 1001: ClampToEdgeWrapping
      let w, h, rgba, src;
      if (t.isDataTexture) {
        w = img.width; h = img.height; src = 'data';
        if (!(img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray) || img.data.length !== w * h * 4) { texFlags.push({ where, flag: `DataTexture data ${img.data?.constructor?.name} ${img.data?.length} for ${w}x${h}` }); return null; }
        rgba = new Uint8Array(img.data);
      } else {
        w = img.width; h = img.height;
        src = (img instanceof HTMLCanvasElement || (globalThis.OffscreenCanvas && img instanceof OffscreenCanvas)) ? 'canvas' : (globalThis.ImageBitmap && img instanceof ImageBitmap) ? 'bitmap' : img?.constructor?.name ?? 'unknown';
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0);
        rgba = new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
      }
      const i = images.length; imgIx.set(img, i);
      images.push({ w, h, flipY: !!t.flipY, srgb: t.colorSpace === 'srgb', src, name: t.name ?? '', rgba: b64(rgba), where });
      if (notId || wraps) texFlags.push({ where, image: i, repeat: [rep.x, rep.y], offset: [off.x, off.y], wrapS: t.wrapS, wrapT: t.wrapT, flag: notId ? 'repeat/offset not identity' : 'wrap is not clamp (uvs stay 0..1 here?)' });
      return i;
    };

    // ---- the materials
    const mats = [], matIx = new Map();
    const lin = (col) => (col ? [col.r, col.g, col.b] : null);
    const OTHER_MAPS = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'envMap', 'specularIntensityMap', 'specularColorMap'];
    const M = (m, what = '') => {
      if (!m) throw new Error(`role ${what}: no material`);
      if (matIx.has(m)) return matIx.get(m);
      const i = mats.length; matIx.set(m, i);
      const type = m.isMeshPhysicalMaterial ? 'physical' : m.isMeshStandardMaterial ? 'standard' : m.isMeshBasicMaterial ? 'basic' : m.type;
      const rec = { name: m.name ?? '', type, color: lin(m.color), opacity: m.opacity, transparent: !!m.transparent, depthWrite: m.depthWrite !== false,
        side: m.side === 2 ? 'double' : m.side === 1 ? 'back' : 'front',
        roughness: m.roughness ?? null, metalness: m.metalness ?? null, clearcoat: m.clearcoat ?? null, clearcoatRoughness: m.clearcoatRoughness ?? null,
        ior: m.ior ?? null, specularIntensity: m.specularIntensity ?? null,
        emissive: lin(m.emissive), emissiveIntensity: m.emissiveIntensity ?? null,
        polygonOffset: !!m.polygonOffset, polygonOffsetFactor: m.polygonOffset ? m.polygonOffsetFactor : 0, polygonOffsetUnits: m.polygonOffset ? m.polygonOffsetUnits : 0,
        map: null, emissiveMap: null, mapSrgb: null };
      mats.push(rec);
      const mi = texIndex(m.map, `${m.name || i}.map`), ei = texIndex(m.emissiveMap, `${m.name || i}.emissiveMap`);
      rec.map = mi; rec.emissiveMap = ei;   // image indices for now (rects filled in node); 'liveFace' for the two dials
      if (m.map) rec.mapSrgb = m.map.colorSpace === 'srgb';
      const nodeSlots = Object.keys(m).filter((k) => k.endsWith('Node') && m[k] && typeof m[k] === 'object' && m[k].isNode);
      if (nodeSlots.length) rec.nodes = nodeSlots.sort();   // TSL slots: v2 ports these by the material's name
      const other = OTHER_MAPS.filter((k) => m[k]);
      if (other.length) rec.otherMaps = other;
      return i;
    };

    // ---- the meshes
    const meshes = [], flags = [];
    for (let ni = 0; ni < objs.length; ni++) {
      const o = objs[ni];
      if (!o.isMesh) { if (o.isLine || o.isPoints || o.isSprite) flags.push(`node ${ni} ${o.type}: not a mesh, skipped`); continue; }
      if (o.isInstancedMesh || o.isSkinnedMesh) flags.push(`node ${ni} ${o.type}: drawn as a plain mesh`);
      if (o.morphTargetInfluences?.length) flags.push(`node ${ni}: morph targets ignored`);
      let g = o.geometry;
      const pos = g.attributes.position, n = pos.count;
      if (!g.attributes.normal) { g = g.clone(); g.computeVertexNormals(); flags.push(`node ${ni} (${o.name}): normals computed`); }
      const nor = g.attributes.normal, uvA = g.attributes.uv, shA = g.attributes.sh;
      const P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), U2 = new Float32Array(n * 2), S3 = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) {
        P3[3 * v] = pos.getX(v); P3[3 * v + 1] = pos.getY(v); P3[3 * v + 2] = pos.getZ(v);
        N3[3 * v] = nor.getX(v); N3[3 * v + 1] = nor.getY(v); N3[3 * v + 2] = nor.getZ(v);
        if (uvA) { U2[2 * v] = uvA.getX(v); U2[2 * v + 1] = uvA.getY(v); }
        if (shA) { S3[3 * v] = shA.getX(v); S3[3 * v + 1] = shA.getY(v); S3[3 * v + 2] = shA.getZ(v); } else { S3[3 * v] = 0; S3[3 * v + 1] = 0.2; S3[3 * v + 2] = 0.35; }   // cockpit3d.js's default: (0, 0.2, C.CH)
      }
      const idxAll = g.index ? Uint32Array.from({ length: g.index.count }, (_, k) => g.index.getX(k)) : Uint32Array.from({ length: n }, (_, k) => k);
      const dr = g.drawRange, d0 = dr.start, d1 = Math.min(idxAll.length, dr.start + (Number.isFinite(dr.count) ? dr.count : Infinity));
      const groups = Array.isArray(o.material) ? g.groups.map((gr) => ({ start: gr.start, count: gr.count, mat: o.material[gr.materialIndex] })) : [{ start: d0, count: d1 - d0, mat: o.material }];
      const mesh = { node: ni, renderOrder: o.renderOrder, pos: b64(P3), nor: b64(N3), uv: b64(U2), sh: b64(S3), hasUv: !!uvA, hasSh: !!shA, parts: [] };
      for (const gr of groups) {
        const a = Math.max(d0, gr.start), b = Math.min(d1, gr.start + gr.count);
        mesh.parts.push({ mat: M(gr.mat, `mesh ${ni}`), idx: b64(idxAll.slice(a, b)) });
      }
      meshes.push(mesh);
    }

    // ---- roles
    const R = {};
    R.content = N(content, 'content');
    const helm = content.children.find((k) => k.name === 'helm'); R.helm = N(helm, 'helm');
    let wheelItem = null; helm.traverse((o) => { if (o.name === 'hud:wheel') wheelItem = o; });
    R.wheelSpin = N(wheelItem.children[0], 'wheelSpin');
    let card = null; helm.traverse((o) => { if (!card && o.isMesh && o.geometry.type === 'CircleGeometry' && Math.abs((o.geometry.parameters?.radius ?? 0) - 0.095) < 1e-6) card = o; });
    R.card = N(card, 'card'); R.cardMat = M(card.material, 'card');
    // the switch materials, by identity: a lit toggle's LED (amberOn), an unlit one's (ledOff), TACK's ring while not offered (ringOff)
    const togs = Object.entries(P.toggles);
    // set() may not have run yet (T.on null, T.k -1): then every LED still has the material it was built with (ledOff) and TACK's
    // ring ringOff; amberOn is then the compass's lubber line's (built with it: a stick on the helm, lit amber)
    const lit = togs.find(([, T]) => T.on === true), unlit = togs.find(([, T]) => T.on !== true);
    let amberOn = lit?.[1].led.material ?? null; const ledOff = unlit?.[1].led.material ?? null;
    const why = { amberOn: lit ? `toggle ${lit[0]}'s LED (on)` : null, ledOff: unlit ? `toggle ${unlit[0]}'s LED (${unlit[1].on === false ? 'off' : 'as built: set() not yet run'})` : null };
    if (!amberOn && PR?.toggle?.on === true) { amberOn = PR.toggle.led.material; why.amberOn = "the PRO toggle's LED (on)"; }
    if (!amberOn) helm.traverse((o) => { if (!amberOn && o.isMesh && o.geometry.type === 'BoxGeometry' && o.material?.emissive?.getHexString() === 'ff9a1f' && o.material.color?.getHexString() === 'ffb13b') { amberOn = o.material; why.amberOn = 'the compass lubber line (built with amberOn)'; } });
    const tackKey = P.tack?.key ?? null;
    const ringOff = !P.tack ? (P.tools?.binoculars ?? P.tools?.radio)?.ring.material   // no TACK on the cap (v2): a tool's ring, built with ringOff and off at the bake
      : !tackKey || tackKey.startsWith('false|false') ? P.tack.ring.material : Object.values(P.tools ?? {}).find((T) => String(T.on).startsWith('false'))?.ring.material;
    why.ringOff = !tackKey ? "TACK's ring (as built: set() not yet run)" : tackKey.startsWith('false|false') ? `TACK's ring (not offered: ${tackKey})` : 'a tool ring (off)';
    R.amberOn = M(amberOn, 'amberOn'); R.ledOff = M(ledOff, 'ledOff'); R.ringOff = M(ringOff, 'ringOff');
    R.roleNotes = why;
    R.bakeState = { toggles: Object.fromEntries(togs.map(([id, T]) => [id, { on: T.on, k: T.k }])), pro: PR ? { k: PR.k, toggle: PR.toggle ? { on: PR.toggle.on, k: PR.toggle.k } : null } : null, tackKey };
    // the anchor's windlass buttons (COCKPIT.anchorPush): push: true, the two caps and rings (led is the lower ring)
    R.toggles = {}; for (const [id, T] of togs) R.toggles[id] = { pivot: N(T.pivot, `toggle ${id}`), led: N(T.led, `led ${id}`), on: !!T.on, ...(T.rotary ? { rotary: true } : {}), ...(T.push ? { push: true, upCap: N(T.up.cap, `${id} up cap`), upRing: N(T.up.ring, `${id} up ring`), downCap: N(T.down.cap, `${id} down cap`) } : {}) };   // the anchor's rotary: its own stops (REEF's four: the rig's default)
    const MO = P.moor; R.moor = { g: N(MO.g, 'moor.g'), ring: N(MO.ring, 'moor.ring'), lines: N(MO.w1.m, 'moor.lines'), dawn: N(MO.w2.m, 'moor.dawn'), plate: MO.plate ? N(MO.plate, 'moor.plate') : null };
    R.reefWords = (P.reefWords ?? []).map((L, i) => N(L.m, `reef word ${i}`));
    R.key = N(P.key, 'key'); R.needle = P.needle ? N(P.needle, 'needle') : null; R.tach = P.tach ? M(P.tach, 'tach') : null;   // no engine dial in v2 (COCKPIT.noTach)
    R.eng = P.engBtn ? { cap: N(P.engBtn.cap, 'eng.cap'), ring: N(P.engBtn.ring, 'eng.ring') } : null;   // the engine's start / stop push-button on the lever's box (COCKPIT.engineOnLever)
    R.tools = {}; for (const [id, T] of Object.entries(P.tools ?? {})) R.tools[id] = { ring: N(T.ring, `${id}.ring`), cap: N(T.cap, `${id}.cap`), capMat: M(T.cap.material, `${id}.cap`) };
    R.stem = N(P.stem, 'stem');
    R.tack = P.tack ? { ring: N(P.tack.ring, 'tack.ring'), cap: N(P.tack.cap, 'tack.cap'), tack: N(P.tack.tack.m, 'tack.word'), gybe: N(P.tack.gybe.m, 'gybe.word') } : null;   // v2: TACK is the pilot head's
    if (PR) {
      R.pro = { toggle: PR.toggle ? { pivot: N(PR.toggle.pivot, 'pro.toggle'), led: N(PR.toggle.led, 'pro.led') } : null, buttons: {}, sliders: {}, s0: PR.s0, s1: PR.s1, W: PR.W };
      for (const [id, B] of Object.entries(PR.buttons)) R.pro.buttons[id] = { ring: N(B.ring, `pro.${id}.ring`), cap: N(B.cap, `pro.${id}.cap`) };
      for (const [id, S] of Object.entries(PR.sliders)) R.pro.sliders[id] = { car: N(S.car, `pro.${id}.car`), travel: S.travel, ridgeMat: S.ridge ? M(S.ridge, `pro.${id}.ridge`) : null };
      R.pro.words = PR.words.map((w) => N(w.m, 'pro.word'));
    }
    // the winches: winchAt[side] (content's 'winch-<side>') → the item ('hud:winch-<side>') → spin (the group holding the handle) →
    // the cut body ('winch'), the turns (a tube) and the handle ('handle', userData.grip); the tail (a tube) on the item
    R.winch = {};
    for (const side of ['jib', 'main']) {
      const at = content.children.find((k) => k.name === `winch-${side}`);
      const item = at?.children.find((k) => k.name === `hud:winch-${side}`);
      const spin = item?.children.find((k) => k.children.some((q) => q.name === 'handle'));
      const body = spin?.children.find((k) => k.name === 'winch');
      const turns = spin?.children.find((k) => k.isMesh && k.geometry.type === 'TubeGeometry');
      const hd = spin?.children.find((k) => k.name === 'handle');
      const tail = item?.children.find((k) => k.isMesh && k.geometry.type === 'TubeGeometry');
      if (!at || !item || !spin || !body || !turns || !hd || !tail || !hd.userData.grip) throw new Error(`winch ${side}: structure not found`);
      const gp = hd.userData.grip;
      R.winch[side] = { at: N(at, 'winchAt'), item: N(item, 'item'), spin: N(spin, 'spin'), body: N(body, 'body'), turns: N(turns, 'turns'), tail: N(tail, 'tail'), hd: N(hd, 'hd'), grip: [gp.x, gp.y, gp.z] };
    }
    const IN = P.inst;
    R.inst = { g: N(IN.g, 'inst.g') };
    for (const side of ['chart', 'wind']) R.inst[side] = { g: N(IN[side].g, `inst.${side}`), face: N(IN[side].face, `inst.${side}.face`), faceMat: M(IN[side].face.material, `inst.${side}.face`) };
    R.labels = P.labels.map((Lb, i) => {
      const day = texIndex(Lb.day, `label ${Lb.text}.day`), night = texIndex(Lb.night, `label ${Lb.text}.night`);
      return { text: Lb.text, mesh: N(Lb.m, `label ${i}`), mat: M(Lb.mat, `label ${i}`), day, night, plate: !!Lb.plate, plateNode: Lb.plate2 ? N(Lb.plate2, `label ${i} plate`) : null, cap: !!Lb.cap, floorK: Lb.floorK ?? null };
    });

    // ---- the sole's AO: the sole material's aoNode → its TextureNode (a DataTexture) and, in that node's uv, the soleBox uniform
    let soleAo = null;
    { let soleMat = null; root.traverse((o) => { if (!soleMat && o.isMesh && o.material?.name === 'ck_teak_sole') soleMat = o.material; });
      const walk = (n, pred, seen = new Set(), depth = 0) => {
        if (!n || typeof n !== 'object' || seen.has(n) || depth > 60) return null; seen.add(n);
        if (pred(n)) return n;
        for (const k of Object.keys(n)) { if (k === 'parent' || k.startsWith('_')) continue; const v = n[k]; if (v && typeof v === 'object' && (v.isNode || Array.isArray(v))) { const r = walk(v, pred, seen, depth + 1); if (r) return r; } }
        return null;
      };
      const tn = soleMat && walk(soleMat.aoNode, (n) => n.isTextureNode && n.value?.isDataTexture && n.value.image.width > 1);
      const bx = tn && walk(tn.uvNode, (n) => n.isUniformNode && n.value?.isVector4);
      if (tn) soleAo = { image: texIndex(tn.value, 'soleAo'), box: bx ? [bx.value.x, bx.value.y, bx.value.z, bx.value.w] : null, mat: M(soleMat, 'sole') };
    }

    // ---- the PRO cover: PR.cover(e) rewrites vertices (no node moves) and switches visibility; sampled at e = 0 … 1
    let cover = null;
    if (PR) {
      const live = objs.filter((o) => o.isMesh);
      const snap = () => live.map((o) => Float32Array.from(o.geometry.attributes.position.array));
      PR.cover(0); const a0 = snap(); PR.cover(1); const a1 = snap();
      const moved = live.map((o, i) => (a0[i].some((v, k) => v !== a1[i][k]) ? i : -1)).filter((i) => i >= 0);
      const ES = Array.from({ length: 21 }, (_, i) => i / 20);
      const frames = [], vis = objs.map(() => []);
      for (const e of ES) { PR.cover(e); for (const i of moved) frames.push(Float32Array.from(live[i].geometry.attributes.position.array)); objs.forEach((o, j) => vis[j].push(o.visible)); }
      // linear in e? the largest |p(0.5) − lerp(p(0), p(1), 0.5)|
      let dev = 0; const i5 = 10;
      moved.forEach((li, m) => { const f0 = frames[m], f1 = frames[20 * moved.length + m], f5 = frames[i5 * moved.length + m]; for (let k = 0; k < f0.length; k++) dev = Math.max(dev, Math.abs(f5[k] - (f0[k] + f1[k]) / 2)); });
      const flat = new Float32Array(frames.reduce((s, f) => s + f.length, 0)); let o2 = 0; for (const f of frames) { flat.set(f, o2); o2 += f.length; }
      cover = { e: ES, meshNodes: moved.map((i) => nodeIx.get(live[i])), vertexCounts: moved.map((i) => live[i].geometry.attributes.position.count), frames: b64(flat),
        visibility: vis.map((v, j) => ({ node: j, v })).filter((x) => x.v.some((b) => b !== x.v[0])).map((x) => ({ node: x.node, on: x.v })),
        lerpDev: dev, s0: PR.s0, s1: PR.s1 };
      PR.cover(0);
    }

    // ---- the anchors and the check
    const anchors = {}; for (const [k, o] of Object.entries(A)) anchors[k] = N(o, `anchor ${k}`);
    root.updateMatrixWorld(true);
    const V = A.hub.position.clone(); A.hub.getWorldPosition(V); V.applyMatrix4(rootInv);
    const count = c.count;
    return { nodes, meshes, mats, images, texFlags, flags, roles: R, anchors, soleAo, cover, check: { hub: [V.x, V.y, V.z] },
      kind: st.rects.kind, form: st.rects.form, hw: c.view.hw, view: { f: c.view.f, vfov: c.view.vfov, yc: c.view.yc, th: c.view.th }, rect: c.rect, v1Count: count };
  } finally {
    root.rotation.y = saved.ry; content.position.y = saved.cy; content.rotation.x = saved.crx;
    if (PR) PR.cover(ease(Math.max(0, PR.k)));
    root.updateMatrixWorld(true);
  }
}

// ---- in node: weld, pack, write ---------------------------------------------------------------------------------------------
const buf = (s) => Buffer.from(s, 'base64');
const f32 = (s) => { const b = buf(s); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u32 = (s) => { const b = buf(s); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const snorm8 = (v) => Math.max(-127, Math.min(127, Math.round(v * 127)));

function shelfPack(images, pad = 2) {
  // tallest first (ties: first seen), shelves left to right; width 2048 unless an image needs more (≤ 4096)
  const order = images.map((im, i) => i).sort((a, b) => images[b].h - images[a].h || a - b);
  const maxW = Math.max(...images.map((im) => im.w + 2 * pad));
  for (const W of [1024, 2048, 4096]) {
    if (maxW > W) continue;
    const at = new Array(images.length); let x = 0, y = 0, shelf = 0;
    for (const i of order) {
      const w = images[i].w + 2 * pad, h = images[i].h + 2 * pad;
      if (x + w > W) { x = 0; y += shelf; shelf = 0; }
      at[i] = { x: x + pad, y: y + pad }; x += w; shelf = Math.max(shelf, h);
    }
    const H = Math.ceil((y + shelf) / 4) * 4;
    if (H <= W) return { W, H, at };
  }
  throw new Error('the atlas does not fit in 4096 x 4096');
}

function buildAtlas(images) {
  if (!images.length) return { W: 4, H: 4, at: [], png: PNG.sync.write(Object.assign(new PNG({ width: 4, height: 4 }), {})) };
  const pad = 2, { W, H, at } = shelfPack(images, pad);
  const png = new PNG({ width: W, height: H, colorType: 6, inputHasAlpha: true });
  png.data.fill(0);
  images.forEach((im, i) => {
    const src = buf(im.rgba), { x, y } = at[i];
    for (let yy = -pad; yy < im.h + pad; yy++) {
      const sy = Math.min(im.h - 1, Math.max(0, yy));
      for (let xx = -pad; xx < im.w + pad; xx++) {
        const sx = Math.min(im.w - 1, Math.max(0, xx)), s = 4 * (sy * im.w + sx), d = 4 * ((y + yy) * W + (x + xx));
        png.data[d] = src[s]; png.data[d + 1] = src[s + 1]; png.data[d + 2] = src[s + 2]; png.data[d + 3] = src[s + 3];
      }
    }
  });
  return { W, H, at, png: PNG.sync.write(png, { colorType: 6, deflateLevel: 9, filterType: -1 }) };
}

function encode(R, bake) {
  // weld each mesh's vertices (identical position bits, snorm8 normal, uv bits, sh bits → one), keeping the cover's meshes 1:1
  const dyn = new Set(R.cover?.meshNodes ?? []);
  const P = [], Nn = [], U = [], S = [], I = [], meshes = [];
  let nv = 0, tris = 0;
  for (const m of R.meshes) {
    const pos = f32(m.pos), nor = f32(m.nor), uv = f32(m.uv), sh = f32(m.sh), n = pos.length / 3;
    const remap = new Uint32Array(n), keyMap = new Map(), vfirst = nv;
    const kb = Buffer.alloc(12 + 3 + 8 + 12), kf = new Float32Array(kb.buffer, kb.byteOffset, 0);
    for (let v = 0; v < n; v++) {
      const nx = snorm8(nor[3 * v]), ny = snorm8(nor[3 * v + 1]), nz = snorm8(nor[3 * v + 2]);
      let key = null;
      if (!dyn.has(m.node)) {
        kb.writeFloatLE(pos[3 * v], 0); kb.writeFloatLE(pos[3 * v + 1], 4); kb.writeFloatLE(pos[3 * v + 2], 8);
        kb.writeInt8(nx, 12); kb.writeInt8(ny, 13); kb.writeInt8(nz, 14);
        kb.writeFloatLE(uv[2 * v], 15); kb.writeFloatLE(uv[2 * v + 1], 19);
        kb.writeFloatLE(sh[3 * v], 23); kb.writeFloatLE(sh[3 * v + 1], 27); kb.writeFloatLE(sh[3 * v + 2], 31);
        key = kb.toString('latin1');
        const hit = keyMap.get(key);
        if (hit != null) { remap[v] = hit; continue; }
      }
      remap[v] = nv; if (key) keyMap.set(key, nv); nv++;
      P.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); Nn.push(nx, ny, nz, 0); U.push(uv[2 * v], uv[2 * v + 1]); S.push(sh[3 * v], sh[3 * v + 1], sh[3 * v + 2]);
    }
    void kf;
    for (const part of m.parts) {
      const idx = u32(part.idx), first = I.length;
      for (const k of idx) I.push(remap[k]);
      tris += idx.length / 3;
      meshes.push({ node: m.node, mat: part.mat, first, count: idx.length, renderOrder: m.renderOrder, vfirst, vcount: nv - vfirst, ...(dyn.has(m.node) ? { dynamic: 'cover' } : {}) });
    }
  }
  const atlas = buildAtlas(R.images);
  const rect = (i) => {
    if (i == null || i === 'liveFace') return null;
    const im = R.images[i], { x, y } = atlas.at[i];
    return [x / atlas.W, y / atlas.H, (x + im.w) / atlas.W, (y + im.h) / atlas.H];
  };
  const imgMeta = R.images.map((im, i) => ({ rect: rect(i), px: [atlas.at[i].x, atlas.at[i].y, im.w, im.h], flipY: im.flipY, srgb: im.srgb, src: im.src, where: im.where }));
  const materials = R.mats.map((m) => ({ ...m,
    map: rect(m.map), mapImage: m.map === 'liveFace' ? 'liveFace' : m.map, mapFlipY: typeof m.map === 'number' ? R.images[m.map].flipY : null,
    emissiveMap: rect(m.emissiveMap), emissiveMapImage: m.emissiveMap === 'liveFace' ? 'liveFace' : m.emissiveMap, emissiveMapFlipY: typeof m.emissiveMap === 'number' ? R.images[m.emissiveMap].flipY : null }));
  const roles = structuredClone(R.roles);
  roles.labels = R.roles.labels.map((L) => ({ ...L, day: rect(L.day), night: rect(L.night), dayImage: L.day, nightImage: L.night }));

  // the blob: vertices (planar streams), indices, the atlas PNG, the cover's frames
  const n = nv, al = (x) => Math.ceil(x / 4) * 4;
  const posB = Buffer.from(new Float32Array(P).buffer), norB = Buffer.from(new Int8Array(Nn).buffer), uvB = Buffer.from(new Float32Array(U).buffer), shB = Buffer.from(new Float32Array(S).buffer);
  const streams = []; let vo = 0;
  for (const [name, format, b, stride] of [['position', 'float32x3', posB, 12], ['normal', 'snorm8x4', norB, 4], ['uv', 'float32x2', uvB, 8], ['sh', 'float32x3', shB, 12]]) { streams.push({ name, format, offset: vo, stride }); vo += al(b.length); }
  const vbuf = Buffer.alloc(vo); let q = 0; for (const b of [posB, norB, uvB, shB]) { b.copy(vbuf, q); q += al(b.length); }
  const ibuf = Buffer.from(new Uint32Array(I).buffer);
  const coverB = R.cover ? buf(R.cover.frames) : Buffer.alloc(0);
  const parts = [vbuf, ibuf, atlas.png, coverB], offs = []; let bo = 0;
  for (const b of parts) { offs.push([bo, b.length]); bo += al(b.length); }
  const blob = Buffer.alloc(bo); parts.forEach((b, i) => b.copy(blob, offs[i][0]));

  const json = {
    version: 1, magic: 'CKB1', kind: bake.kind, pageKind: R.kind, viewport: bake.viewport, hw: R.hw, view: R.view, rect: R.rect,
    tris, v1Count: R.v1Count,
    frame: 'the cockpit root (root.rotation.y = 0, content sink 0); metres; +x starboard, +y up, +z aft; matrices column-major',
    euler: 'XYZ (three default): q = qx(r.x) * qy(r.y) * qz(r.z)',
    layout: { vertexCount: n, planar: true, streams, note: 'one vertex buffer, planar: each stream is vertexCount elements at its offset (buffers.vertices-relative). normal snorm8x4: xyz / 127, w = 0. sh: the shell\'s (u, y, head) (cockpitMaterials.js); (0, 0.2, 0.35) where the geometry had none. Vertices are in each mesh\'s own node frame.' },
    indexFormat: 'uint32 (absolute vertex indices)',
    buffers: { vertices: offs[0], indices: offs[1], atlasPng: offs[2], coverFrames: offs[3] },
    nodes: R.nodes, meshes, materials,
    atlas: { w: atlas.W, h: atlas.H, png: offs[2], pad: 2, edge: 'extended', vOrigin: 'top (PNG row 0)',
      uvRule: 'rect [u0, v0, u1, v1] in atlas units from its top-left. flipY true (canvas textures): atlasV = v0 + (1 - v) * (v1 - v0) (v = 0 is the image\'s bottom row); flipY false (data textures, glb images): atlasV = v0 + v * (v1 - v0). atlasU = u0 + u * (u1 - u0); uvs stay 0..1 in the vertex data.',
      images: imgMeta, flags: R.texFlags },
    soleAo: R.soleAo ? { rect: rect(R.soleAo.image), image: R.soleAo.image, box: R.soleAo.box, boxOrder: '[x0, x1, z0, z1]', mat: R.soleAo.mat, uv: 'u = (x - x0) / (x1 - x0), v = (z - z0) / (z1 - z0) on the sole mesh\'s local x, z (cockpitMaterials.js soleUv); flipY false' } : null,
    roles, anchors: R.anchors,
    cover: R.cover ? { e: R.cover.e, meshNodes: R.cover.meshNodes, vertexCounts: R.cover.vertexCounts, frames: offs[3], frameLayout: 'for each e (in order), for each meshNode (in order): vertexCount x float32x3 positions in its node frame, the vertices in the mesh\'s own order (those meshes are not welded)',
      visibility: R.cover.visibility, lerpDevAtHalf: R.cover.lerpDev, linear: R.cover.lerpDev < 1e-6,
      note: 'PR.cover(e) moves no node: it rewrites the cover\'s and its word\'s vertices along the coaming\'s curve (arc shift d = e * coverWidth * 1.03, so linear in arc length, not in space) and recomputes their normals; set() passes e = k*k*(3-2k) (k toward open at 1/openS per s). visibility[]: the nodes whose visible flips with e (the slider cars, the words: e > 0.02; the cover: e < 0.999).' } : null,
    check: R.check,
    flags: R.flags,
  };
  const jb = Buffer.from(JSON.stringify(json), 'utf8');
  const head = Buffer.alloc(8); head.write('CKB1', 0, 'latin1'); head.writeUInt32LE(jb.length, 4);
  const jpad = Buffer.alloc((4 - ((8 + jb.length) % 4)) % 4);
  const file = Buffer.concat([head, jb, jpad, blob]);
  return { file, gz: gzipSync(file, { level: 9 }), tris, nv, nMat: materials.length, atlas, json };
}

// ---- main ------------------------------------------------------------------------------------------------------------------
const { createServer } = await import('vite');
const want = +arg('port', 5291), port = (await portFree(want)) ? want : await freePort();
const server = await createServer({ root: ROOT, configFile: resolve(ROOT, 'vite.config.js'), cacheDir: resolve(ROOT, 'renders/.vite-bake'),
  clearScreen: false, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true, hmr: false } });
await server.listen();
let browser = null;
const stop = async () => { try { await browser?.close(); } catch { /* closed */ } try { await server.close(); } catch { /* closed */ } };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await stop(); process.exit(130); });
mkdirSync(OUT, { recursive: true });
try {
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
  for (const bake of BAKES) {
    const [w, h] = bake.viewport;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...bake.ctx });
    await ctx.addInitScript((s) => { try { for (const k of ['lakeshore.settings.v1', 'velia.settings.v1']) localStorage.setItem(k, JSON.stringify(s)); } catch { /* no storage */ } }, SEEN);
    let patched = false;
    await ctx.route(/\/src\/stations\/sloop\/helmStation\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch(); let body = await res.text();
      const from = 'parts: ck.parts }';
      if (body.includes(from)) { body = body.replace(from, 'parts: ck.parts, anchors: ck.anchors }'); patched = true; }
      await route.fulfill({ response: res, body });
    });
    // v2's cockpit over v1's numbers, in this browser only (cockpit3d.js's seams; v1 never sets them): the engine key at its recess's
    // outboard end, no TACK on the cap (owner 2026-11-16: TACK is the helm readout's button, v2/ui/autopilot.js)
    let v2Patched = false;
    await ctx.route(/\/src\/stations\/sloop\/cockpitView\.js(\?.*)?$/, async (route) => {
      const res = await route.fetch(); let body = await res.text();
      // the anchor's windlass buttons ▲ ▼ (they replace the ANCHOR toggle and MOOR's button; the UP · ANCHOR · MOOR rotary of the same
      // day is gone) and the engine's start / stop push-button on the lever's box (the key and its recess are gone): one recess for
      // SAILS · ANCHOR · REEF, widened to the left (1.295 → 1.18 m) now that no engine panel stands there, its three parts spread evenly
      // (SAILS 1.45, the buttons 1.78, REEF 2.11 m: about 50 px apart at 1280 × 720; the right edge 2.29 m clear of VHF as before)
      // owner 2026-11-17 (round 2): the switch panel moves left off VHF (a clear cream gap: its right edge 2.38 → 2.29 m, VHF's
      // button from 2.376 m); the two dials grow 17 % (R 0.27 → 0.315 m) upward: their foot stays,
      // the centre rises 0.045 m and the coaming's end steps up 0.09 m more round them (rise 0.32 → 0.41)
      body += `\nCOCKPIT.keyOut = true; COCKPIT.tackOff = true; COCKPIT.reefDial = true; COCKPIT.noTach = true; COCKPIT.wordScale = 0.8;
COCKPIT.anchorPush = true; COCKPIT.engineOnLever = true;
COCKPIT.holes = { pro: COCKPIT.holes.pro, switches: [1.18, 2.29, undefined, -0.06] };
COCKPIT.toggles = [['sails', 'SAILS', 1.45], ['anchor', 'ANCHOR', 1.78], ['reef', 'REEF', 2.11]];
COCKPIT.inst = { ...COCKPIT.inst, R: 0.315, y: 0.41, rise: 0.41 };\n`; v2Patched = true;
      await route.fulfill({ response: res, body });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    await page.goto(`http://127.0.0.1:${port}${QUERY}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!window.__lakeshore?.station?.cockpit, null, { timeout: 300000 });
    await page.waitForTimeout(3000);   // a few frames: the layout, the toggles' first states
    if (!patched) throw new Error('helmStation.js was not patched (its cockpit getter changed?)');
    if (!v2Patched) throw new Error('cockpitView.js was not patched (v2\'s key and TACK)');
    const R = await page.evaluate(readCockpit);
    const wantKind = bake.kind === 'phone' ? 'phone-land' : 'desktop';   // the wide bake is a desktop page
    if (R.kind !== wantKind) throw new Error(`${bake.kind}: the page's layout kind is ${R.kind}, wanted ${wantKind}`);
    if (R.form !== 'cockpit') throw new Error(`${bake.kind}: the cockpit is not mounted (form ${R.form})`);
    const E = encode(R, bake);
    const file = resolve(OUT, `${bake.kind}.ckb.gz`);
    writeFileSync(file, E.gz);
    console.log(`${bake.kind}: ${E.tris} tris (v1 count ${R.v1Count.tris} in ${R.v1Count.meshes} meshes), ${E.nv} vertices, ${E.json.meshes.length} draws, ${E.nMat} materials, ${R.nodes.length} nodes, atlas ${E.atlas.W}x${E.atlas.H} (${R.images.length} images, png ${E.atlas.png.length} B), raw ${E.file.length} B, gz ${E.gz.length} B → ${file}`);
    if (R.texFlags.length) console.log(`  texture flags: ${JSON.stringify(R.texFlags)}`);
    if (R.flags.length) console.log(`  flags: ${R.flags.join('; ')}`);
    if (R.cover) console.log(`  cover: ${R.cover.meshNodes.length} meshes move, lerp deviation at e=0.5 ${R.cover.lerpDev.toExponential(2)} m; soleAo ${R.soleAo ? `box ${JSON.stringify(R.soleAo.box)}` : 'not found'}`);
    if (errors.length) console.log(`  page errors: ${errors.join(' | ')}`);
    await ctx.close();
  }
} finally {
  await stop();
}
