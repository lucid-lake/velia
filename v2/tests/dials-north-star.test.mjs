// The dials' north star (owner, 2026-11-25): the Coach's cues, the Chart's nearest place and shore arcs, PRO's layer on the dials,
// the lean skipper holding the same advice while the Coach says it. No browser (the live page: v2/tests/pages/dialModules.page.mjs,
// proColumn.page.mjs).
//   the Coach writes no word (owner 2026-11-25): trimCue and heelCue only colour the sails; the skipper's trim tips are never held
//   the nearest place: the beacon's target (a mark, the race's next mark) first, else the nearest birthplace or anchorage past 200 m
//   the shore arcs: the bearings with land or shallow water within 240 m, none in open water
//   PRO's layer (2026-11-28; it replaced the Pro instruments panel): a watch bezel round each dial (src/ui/proBezel.js): the Coach's
//     TWA pointer, target chevrons, VMG and TGT on its foot, SPEED where it always is; the Chart's COG and mark chevrons and DPT;
//     Regatta shows the Coach's; a phone's dials stay light
import test from 'node:test';
import assert from 'node:assert/strict';
import { trimCue, heelCue, nearestPoi, nmText, shoreArcs, poiRow, DIALS_V2 } from '../ui/dialsV2.js';
import { coachPro, PRO_DIAL } from '../../src/ui/captainView.js';
import { bezelLayout, BEZEL } from '../../src/ui/proBezel.js';
import { chartBugs } from '../ui/proDials.js';
import { polarKn, bestVmg } from '../../src/sim/boat/groove.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { POLICIES } from '../../src/core/features.js';
import { createLeanSkipper, COACH_HINTS } from '../ui/leanSkipper.js';

const D = Math.PI / 180;
const boat = (o = {}) => ({ mainFill: 1, jibFill: 1, mainStall: 0, jibStall: 0, boomAngle: 35 * D, jibAngle: 32 * D, apparentWind: { angle: -60 * D, speed: 5 }, trueWind: { angle: -75 * D, speed: 4 }, heel: 0, sog: 2.5, cog: 0, rudderAngle: 0, ...o });

test('the Coach colours a sail and says nothing: luffing (fill < 0.5), stalled (stall > 0.6, wind forward of 80°), overpowered over 20° of heel', () => {
  assert.deepEqual(trimCue(boat(), 'main'), { state: 'draw' });
  assert.equal(heelCue(5), false);
  assert.deepEqual(trimCue(boat({ jibFill: 0.3 }), 'jib'), { state: 'luff' });
  assert.deepEqual(trimCue(boat({ mainStall: 0.8 }), 'main'), { state: 'stall' });
  // a run's sails are stalled by nature: no amber with the wind aft of 80°
  assert.equal(trimCue(boat({ mainStall: 0.9, apparentWind: { angle: 150 * D, speed: 3 } }), 'main').state, 'draw');
  // the thresholds themselves
  assert.equal(trimCue(boat({ mainFill: DIALS_V2.luffFill + 0.01 }), 'main').state, 'draw');
  assert.equal(trimCue(boat({ mainStall: DIALS_V2.stallAt - 0.01 }), 'main').state, 'draw');
  assert.equal(heelCue(DIALS_V2.overHeelDeg + 1), true); assert.equal(heelCue(-(DIALS_V2.overHeelDeg + 1)), true); assert.equal(heelCue(DIALS_V2.overHeelDeg - 1), false);
});

test('the nearest place: the beacon\'s target first, else the nearest birthplace or anchorage past 200 m; the bearing is true', () => {
  const b = { x: 0, z: 0 };
  const list = [{ kind: 'birthplace', name: 'Here', x: 50, z: 0 }, { kind: 'anchorage', name: '', x: 0, z: -600 }, { kind: 'birthplace', name: 'Far', x: 2000, z: 0 }];
  const n = nearestPoi(b, list);
  assert.equal(n.kind, 'anchorage'); assert.equal(Math.round(n.dM), 600); assert.equal(Math.round(n.brgDeg), 0, 'north (−z) is 0°');
  const m = nearestPoi(b, [{ kind: 'race', name: '', x: 3000, z: 0 }, ...list]);
  assert.equal(m.kind, 'race'); assert.equal(Math.round(m.brgDeg), 90, 'a far race mark east still wins');
  assert.equal(nearestPoi(b, [{ kind: 'mark', name: '', x: 0, z: 900 }, ...list]).kind, 'mark');
  assert.equal(nearestPoi(b, []), null);
  assert.equal(nmText(315), '0.17'); assert.equal(nmText(3000), '1.6');
});

test('the Chart\'s row: a short birthplace name or the kind; PRO adds the bearing (and shortens the kind)', () => {
  const a = poiRow({ kind: 'anchorage', name: '', dM: 315, brgDeg: 273.4 }, false);
  assert.equal(a.label, 'Anchorage'); assert.equal(a.dText, '0.17'); assert.equal(a.bText, '');
  const p = poiRow({ kind: 'anchorage', name: '', dM: 315, brgDeg: 273.4 }, true);
  assert.equal(p.label, 'Anch'); assert.equal(p.bText, ' 273°');
  const f = poiRow({ kind: 'birthplace', name: 'Fannette', dM: 1111, brgDeg: 42 }, true);
  assert.equal(f.label, 'Fannette'); assert.equal(f.dText, '0.60'); assert.equal(f.bText, ' 042°');
  assert.equal(poiRow(null), null);
});

test('the shore arcs: land or water under 2.2 m within 240 m, on 24 bearings; none in open water', () => {
  const open = () => -30;
  assert.deepEqual(shoreArcs(open, 0, 0), new Array(24).fill(0));
  // a shore 100 m east (x > 100 is land), a shoal 1.5 m deep 200 m north (z < −200)
  const h = (x, z) => (x > 100 ? 5 : z < -200 ? -1.5 : -20);
  const arcs = shoreArcs(h, 0, 0);
  assert.equal(arcs.length, 24);
  assert.equal(arcs[6], 120, 'east (90°, index 6): the first 30 m step past 100 m');
  assert.equal(arcs[0], 210, 'north: the shoal at 210 m');
  assert.equal(arcs[12], 0, 'south: open');
  assert.equal(arcs[18], 0, 'west: open');
  // deeper than 2.2 m is not a hazard
  assert.deepEqual(shoreArcs(() => -2.3, 0, 0), new Array(24).fill(0));
});

test('the lean skipper still holds its trim tips for a Coach that says a word (the hook stays); the Coach says none now, so none wait', () => {
  let says = true;
  const store = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const lean = createLeanSkipper({ storage: store, coachSays: () => says });
  lean.update(30);
  for (const h of COACH_HINTS) assert.deepEqual(lean.wants([{ hint: h }]), [], `${h} waits while the Coach speaks`);
  assert.deepEqual(lean.wants([{ hint: 'gusts' }]), [{ hint: 'gusts' }], 'another tip still shows');
  assert.equal(lean.allow('knock.warn'), true, 'a MUST line passes');
  says = false; lean.update(30);
  assert.deepEqual(lean.wants([{ hint: 'pull' }]), [{ hint: 'pull' }], 'the Coach quiet: the tip may show');
});

test('PRO\'s layer, the numbers: VMG is SOG × cos TWA; beating or running the target is the polar\'s best-VMG angle and its speed; on a reach the polar\'s speed at this angle, no target angle', () => {
  const KNs = 1852 / 3600, at = (twaDeg, kn = 5, tws = 12) => ({ sog: kn * KNs, trueWind: { speed: tws * KNs, angle: -twaDeg * D } });
  const up = coachPro({ pro: true, s: at(48) }), b = bestVmg(12, true);
  assert.ok(Math.abs(up.vmgKn - 5 * Math.cos(48 * D)) < 1e-3, `VMG ${up.vmgKn}`);
  assert.equal(up.tgtTwa, b.twa); assert.ok(Math.abs(up.tgtKn - polarKn(12, b.twa)) < 1e-3);
  assert.ok(up.pip && up.vmg && up.tgt);
  assert.equal(coachPro({ pro: true, s: at(160) }).tgtTwa, bestVmg(12, false).twa, 'running: the downwind target');
  const reach = coachPro({ pro: true, s: at(100) });
  assert.equal(reach.tgtTwa, null, 'a reach: no target angle');
  assert.ok(Math.abs(reach.tgtKn - polarKn(12, 100)) < 1e-3, 'a reach: the polar\'s speed at this angle');
  const off = coachPro({ s: at(48) });
  assert.deepEqual([off.pip, off.vmg, off.tgt], [false, false, false], 'PRO off: nothing');
  const race = coachPro({ race: true, s: at(48) });
  assert.deepEqual([race.pip, race.vmg, race.tgt], [true, true, true], 'Regatta with PRO off: the bezel too (Regatta always showed VMG)');
  assert.equal(PRO_DIAL.upTo < PRO_DIAL.downFrom, true);
});

test('the bezel\'s static layer: 20 px outside the face; minor ticks every 5°, majors every 10°, numerals every 30° (30 60 120 each side; or N E S W bold with 03 … 33 between), none in the wind ring\'s foot', () => {
  for (const px of [176, 264]) {
    const W = bezelLayout('wind', px), Cp = bezelLayout('compass', px);
    assert.equal(W.S, px + 2 * BEZEL.widthPx); assert.equal(W.R, px / 2);
    assert.deepEqual(W.nums.map((n) => n.t), ['30', '60', '120', '120', '60', '30'], 'no numeral at 90: clear of the screen\'s edge');
    assert.deepEqual(Cp.nums.map((n) => n.t), ['03', '06', '12', '15', '21', '24', '30', '33']);
    assert.deepEqual(Cp.cards.map((n) => n.t), ['N', 'E', 'S', 'W'], 'the compass ring\'s bold cardinals');
    assert.ok(W.ticks.some((t) => t.a === 90 && t.major) && W.ticks.some((t) => t.a === 270 && t.major), 'the wind ring keeps a major tick at 90');
    assert.ok(W.ticks.every((t) => t.a % 5 === 0 && (t.a % 30 !== 0 || t.a % 90 === 0) && !(t.a > BEZEL.foot[0] && t.a < BEZEL.foot[1])), 'no tick on a numeral or in the foot');
    assert.ok(Cp.ticks.every((t) => t.a % 30 !== 0) && Cp.ticks.some((t) => t.a > BEZEL.foot[0] && t.a < BEZEL.foot[1]), 'the compass ring: no foot');
    assert.ok(W.ticks.filter((t) => t.major).every((t) => t.a % 10 === 0) && W.ticks.some((t) => !t.major), 'majors every 10°, minors between');
    assert.ok(BEZEL.numPx >= 15 && BEZEL.valPx > BEZEL.numPx, 'no text under 15 px; the values a size up');
  }
});

test('PRO\'s bezel on the Coach: SPEED stays put; windward and leeward give way; the TWA pointer, the target chevrons (own tack solid, the other an outline), lit on target; VMG and TGT along the foot; PRO off is the plain Coach', async () => {
  const dom = installDom();
  try {
    const { createCaptainView } = await import('../../src/ui/captainView.js');
    const KNs = 1852 / 3600, tgt = bestVmg(10, true).twa;
    const S = { x: 0, z: 0, heading: 0, sog: 5 * KNs, trueWind: { speed: 10 * KNs, angle: -tgt * D }, apparentWind: { speed: 6, angle: -30 * D }, mainFill: 1, jibFill: 1, boomAngle: -0.3, jibAngle: -0.25 };
    let pro = false;
    const cv = createCaptainView({ storage: null, always: true, wedge: 'apparent', luffDeg: () => 25, coach: { pro: () => pro, race: () => false, cues: () => ({}) }, state: () => S });
    cv.bezel.layout(176);
    const txt = (c) => cv.el.querySelector(c)?.textContent ?? '';
    const run = () => { for (let i = 0; i < 30; i++) cv.update(1 / 30); };
    run();
    const r2 = txt('.rw.c2');
    assert.match(r2, /^SPEED\d\.\dkn$/); assert.equal(txt('.cg .ww'), 'windward');
    assert.ok(!cv.bezel.state.on && !cv.el.classList.contains('pro') && !txt('.cg .aw'), 'PRO off: no bezel, no AWA number');
    pro = true; run();
    const B = cv.bezel.state;
    assert.equal(txt('.rw.c2'), r2, 'SPEED reads the same, in the same row, with PRO on');
    assert.ok(B.on && cv.el.classList.contains('pro') && !txt('.cg .ww') && !txt('.cg .lw') && !txt('.rw.c1'), 'the bezel on; windward, leeward and the point-of-sail line give way');
    assert.ok(Math.abs(B.pointer + tgt) < 0.11, `the pointer at the TWA (${B.pointer})`);
    assert.equal(B.bugs.length, 2); assert.deepEqual(B.bugs.map((b) => [Math.round(+b[0]), b[1]]), [[-tgt, false], [tgt, true]], 'own tack (port) solid, starboard an outline');
    assert.ok(B.lit, 'on target: the pointer lit');
    assert.deepEqual(B.foot.map((f) => f.k), ['VMG', 'TGT']); assert.match(B.foot[0].v, /^\d\.\d$/);
    S.trueWind.angle = -(tgt + 8) * D; run();
    assert.ok(!cv.bezel.state.lit, '8° off the target: not lit');
    S.trueWind.angle = -100 * D; run();
    assert.ok(cv.bezel.state.bugs.length === 0 && cv.bezel.state.pointer != null, 'a reach: no target chevrons, the pointer stays');
    pro = false; run();
    assert.equal(txt('.cg .ww'), 'windward'); assert.ok(!cv.bezel.state.on && !cv.el.classList.contains('pro'), 'PRO off again: the plain Coach');
  } finally { dom.restore?.(); }
});

test('PRO\'s bezel on the Chart: COG a cream chevron, the mark\'s true bearing an amber one', () => {
  assert.deepEqual(chartBugs(null, null), []);
  const b = chartBugs({ x: 0, z: 0, cog: 90 * D, heading: 80 * D }, { x: 0, z: 500 });
  assert.deepEqual(b.map((x) => [Math.round(x.deg), x.tone]), [[90, 'cream'], [180, 'amber']]);
  assert.equal(chartBugs({ x: 0, z: 0, cog: -10 * D }, null).length, 1, 'no mark: COG alone');
});

test('PRO\'s layer by device (src/core/features.js proDials): a desktop and a tablet, never a phone; the panel\'s row is gone', () => {
  const P = POLICIES.proDials, c = { flags: {}, headless: false };
  assert.equal(P.tier({ form: 'desktop' }, c), 'on'); assert.equal(P.tier({ form: 'tablet' }, c), 'on'); assert.equal(P.tier({ form: 'phone' }, c), 'off');
  assert.equal(POLICIES.proHud, undefined, 'no Pro instruments panel');
});
