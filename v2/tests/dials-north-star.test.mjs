// The dials' north star (owner, 2026-11-25): the Coach's cues, the Chart's nearest place and shore arcs, PRO's layer on the dials,
// the lean skipper holding the same advice while the Coach says it. No browser (the live page: v2/tests/pages/dialModules.page.mjs,
// proColumn.page.mjs).
//   the Coach writes no word (owner 2026-11-25): trimCue and heelCue only colour the sails; the skipper's trim tips are never held
//   the nearest place: the beacon's target (a mark, the race's next mark) first, else the nearest birthplace or anchorage past 200 m
//   the shore arcs: the bearings with land or shallow water within 240 m, none in open water
//   PRO's layer (2026-11-28; it replaced the Pro instruments panel): the Coach's bezel pip and target-angle marks, VMG and TGT in
//     subdials where windward and leeward stood, SPEED where it always is; Regatta keeps VMG; a phone's dials stay light
import test from 'node:test';
import assert from 'node:assert/strict';
import { trimCue, heelCue, nearestPoi, nmText, shoreArcs, poiRow, DIALS_V2 } from '../ui/dialsV2.js';
import { coachPro, PRO_DIAL } from '../../src/ui/captainView.js';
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
  assert.equal(nmText(315), '.17'); assert.equal(nmText(3000), '1.6');
});

test('the Chart\'s row: a short birthplace name or the kind; PRO adds the bearing (and shortens the kind)', () => {
  const a = poiRow({ kind: 'anchorage', name: '', dM: 315, brgDeg: 273.4 }, false);
  assert.equal(a.label, 'Anchorage'); assert.equal(a.dText, '.17'); assert.equal(a.bText, '');
  const p = poiRow({ kind: 'anchorage', name: '', dM: 315, brgDeg: 273.4 }, true);
  assert.equal(p.label, 'Anch'); assert.equal(p.bText, ' 273°');
  const f = poiRow({ kind: 'birthplace', name: 'Fannette', dM: 1111, brgDeg: 42 }, true);
  assert.equal(f.label, 'Fannette'); assert.equal(f.dText, '.60'); assert.equal(f.bText, ' 042°');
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

test('PRO\'s layer, the numbers: VMG is SOG × cos TWA; beating or running the target is the polar\'s best-VMG angle and its speed; on a reach the polar\'s speed at this angle, no mark', () => {
  const KNs = 1852 / 3600, at = (twaDeg, kn = 5, tws = 12) => ({ sog: kn * KNs, trueWind: { speed: tws * KNs, angle: -twaDeg * D } });
  const up = coachPro({ pro: true, s: at(48) }), b = bestVmg(12, true);
  assert.ok(Math.abs(up.vmgKn - 5 * Math.cos(48 * D)) < 1e-3, `VMG ${up.vmgKn}`);
  assert.equal(up.tgtTwa, b.twa); assert.ok(Math.abs(up.tgtKn - polarKn(12, b.twa)) < 1e-3);
  assert.ok(up.pip && up.vmg && up.tgt);
  const dn = coachPro({ pro: true, s: at(160) });
  assert.equal(dn.tgtTwa, bestVmg(12, false).twa, 'running: the downwind target');
  const reach = coachPro({ pro: true, s: at(100) });
  assert.equal(reach.tgtTwa, null, 'a reach: no target angle');
  assert.ok(Math.abs(reach.tgtKn - polarKn(12, 100)) < 1e-3, 'a reach: the polar\'s speed at this angle');
  assert.deepEqual([coachPro({ s: at(48) }).pip, coachPro({ s: at(48) }).vmg, coachPro({ s: at(48) }).tgt], [false, false, false], 'PRO off: nothing');
  const race = coachPro({ race: true, s: at(48) });
  assert.deepEqual([race.pip, race.vmg, race.tgt], [false, true, false], 'Regatta with PRO off: VMG only');
  assert.equal(PRO_DIAL.upTo < PRO_DIAL.downFrom, true);
});

test('PRO\'s layer on the Coach: SPEED stays put; windward and leeward give way to VMG and TGT; the bezel\'s pip and marks, lit on target; PRO off is the plain Coach', async () => {
  const dom = installDom();
  try {
    const { createCaptainView } = await import('../../src/ui/captainView.js');
    const KNs = 1852 / 3600, tgt = bestVmg(10, true).twa;
    const S = { x: 0, z: 0, heading: 0, sog: 5 * KNs, trueWind: { speed: 10 * KNs, angle: -tgt * D }, apparentWind: { speed: 6, angle: -30 * D }, mainFill: 1, jibFill: 1, boomAngle: -0.3, jibAngle: -0.25 };
    let pro = false;
    const cv = createCaptainView({ storage: null, always: true, wedge: 'apparent', luffDeg: () => 25, coach: { pro: () => pro, race: () => false, cues: () => ({}) }, state: () => S });
    const q = (c) => cv.el.querySelector(c), txt = (c) => q(c)?.textContent ?? '';
    const run = () => { for (let i = 0; i < 30; i++) cv.update(1 / 30); };
    run();
    const off = { r2: txt('.rw.c2'), ww: txt('.cg .ww'), lw: txt('.cg .lw'), vk: txt('.cg .vk'), tk: txt('.cg .tk'), pip: q('.pz .twi').getAttribute('d'), aw: txt('.cg .aw') };
    assert.match(off.r2, /^SPEED\d\.\dkn$/); assert.equal(off.ww, 'windward'); assert.equal(off.lw, 'leeward');
    assert.ok(!off.vk && !off.tk && !off.pip && !off.aw, `PRO off: no subdials, no pip, no AWA (${JSON.stringify(off)})`);
    pro = true; run();
    assert.equal(txt('.rw.c2'), off.r2, 'SPEED reads the same, in the same row, with PRO on');
    assert.ok(!txt('.cg .ww') && !txt('.cg .lw'), 'windward and leeward give way');
    assert.equal(txt('.cg .vk'), 'VMG'); assert.match(txt('.cg .vv'), /^\d\.\d$/);
    assert.equal(txt('.cg .tk'), 'TGT'); assert.match(txt('.cg .tv'), /^\d+(\.\d)?$/);
    assert.ok(+q('.cg .vk').getAttribute('x') < 50 && +q('.cg .tk').getAttribute('x') > 50, 'VMG at 9 o\'clock, TGT at 3');
    assert.ok(q('.pz .twi').getAttribute('d'), 'the true-wind pip on the bezel');
    const P = q('.pz .tgt.p'), St = q('.pz .tgt.s');
    assert.ok(P.getAttribute('d') && St.getAttribute('d'), 'a target mark on each tack');
    assert.ok(P.classList.contains('lit') && !St.classList.contains('lit') && St.classList.contains('off'), 'on target on port: its mark lit, the other tack\'s faint');
    assert.ok(!txt('.cg .aw'), 'no AWA number: the arrow on the ticked bezel reads it');
    S.trueWind.angle = -(tgt + 8) * D; run();
    assert.ok(!P.classList.contains('lit'), '8° off the target: not lit');
    S.trueWind.angle = -100 * D; run();
    assert.ok(!P.getAttribute('d') && !St.getAttribute('d') && q('.pz .twi').getAttribute('d'), 'a reach: no target marks, the pip stays');
    pro = false; run();
    assert.equal(txt('.cg .ww'), 'windward'); assert.ok(!txt('.cg .vk') && !q('.pz .twi').getAttribute('d'), 'PRO off again: the plain Coach');
  } finally { dom.restore?.(); }
});

test('PRO\'s layer by device (src/core/features.js proDials): a desktop and a tablet, never a phone; the panel\'s row is gone', () => {
  const P = POLICIES.proDials, c = { flags: {}, headless: false };
  assert.equal(P.tier({ form: 'desktop' }, c), 'on'); assert.equal(P.tier({ form: 'tablet' }, c), 'on'); assert.equal(P.tier({ form: 'phone' }, c), 'off');
  assert.equal(POLICIES.proHud, undefined, 'no Pro instruments panel');
});
