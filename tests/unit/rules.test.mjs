// The placement rules over many rooms: whatever the room, the kind and the air conditioning, the proposal keeps the rules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOMS } from '../../src/app/catalog.js';
import { HVAC_METHODS } from '../../src/app/flow.js';
import { check, countDevices, DEVICES, heightOf, KINDS, lowestCeiling, neededIn, nearest, pipeOf, propose, proposeOmer, required, RULES, rulesFor, toPlan, wallGaps } from '../../src/app/rules.js';

const W = (o = {}) => ({ thick: 30, ext: [], openings: [], holes: [], behind: [], ...o });
/** A plain room: the door in one wall, the window in the outer wall opposite. */
const room = (w, d, kind = 'mamad') => ({ x0: 0, y0: 0, k: 1, w, d, kind, walls: {
  N: W({ ext: [[0, w]], thick: 40, openings: [{ type: 'window', from: w / 2 - 50, to: w / 2 + 50, top: 215 }] }), E: W({ ext: [[0, d]], thick: 40 }), W: W(), S: W({ openings: [{ type: 'door', from: 40, to: 120, top: 200 }] }) } });
const stops = (list) => list.filter((c) => c.level < 0).map((c) => c.rule + ': ' + c.text);

for (const [w, d] of [[300, 300], [270, 340], [340, 270], [320, 404], [260, 480], [420, 420]]) for (const kind of Object.keys(KINDS)) for (const hvac of HVAC_METHODS) {
  test(`proposal ${w}x${d}, ${kind}, ${hvac}`, () => {
    const R = room(w, d, kind), needs = required({ hvac }), ceiling = Math.max(270, lowestCeiling(R)), omer = needs.includes('omer') ? proposeOmer(R, { ceiling }).slice(0, 1).map((o) => ({ ...o, t: 'omer' })) : [], p = propose(R, { needs, ceiling, fixed: omer }), els = [...omer, ...p.placed];
    const all = check(R, els, { needs, ceiling }), missing = needs.filter((t) => !els.some((e) => e.t === t));
    assert.deepEqual(stops(all).filter((t) => !t.startsWith('missing')), [], 'nothing that was placed breaks a rule');
    assert.deepEqual(missing.filter((t) => !p.blocked.some((b) => (b.t || b) === t)), [], 'what was not placed is said');
    for (const e of els) { assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y)); assert.ok(e.x > -60 && e.x < w + 60 && e.y > -60 && e.y < d + 60, e.t + ' is at the room'); }
  });
}
for (const hvac of HVAC_METHODS) for (const sprinkler of [true, false]) test(`what is needed: ${hvac}, sprinkler ${sprinkler}`, () => {
  const n = required({ hvac, sprinkler });
  assert.equal(n.includes('sprinkler'), sprinkler); assert.ok(n.includes('vent_in') && n.includes('vent_out'));
  if (hvac === 'מיני מרכזי') assert.ok(!n.includes('omer'), 'mini-central alone needs no Omer device');
  assert.ok(!n.includes('acpass'), 'the factory passage is never required');
});
for (const kind of Object.keys(KINDS)) {
  test(`numbers of ${kind}`, () => {
    const r = rulesFor({ kind }); assert.ok(r.corner.vent_in[0] >= 40 && r.corner.vent_out[0] >= 25 && r.between >= 40 && r.ceilingGap >= 25);
    assert.deepEqual(rulesFor({ kind: kind.replace('_wet', '').replace(/^wet$/, 'mamad') }).corner, r.corner, 'a wet room keeps the numbers of its kind');
    assert.equal(pipeOf({ kind, pipe: 8 }), /^(mamad|wet)$/.test(kind) ? 4 : 8);
  });
  for (const ceiling of [240, 250, 260, 270, 300]) test(`heights of ${kind} at ${ceiling}`, () => { for (const t of ['vent_in', 'vent_out', 'cable', 'ac8', 'omer', 'sprinkler', 'acpass']) { const h = heightOf(t, ceiling, room(300, 300, kind)); assert.ok(h > 100 && h < ceiling, `${t} ${h}`); } });
}
// every element, on every wall, too near the corner and far enough from it
for (const t of ['vent_in', 'vent_out', 'cable', 'ac8']) for (const wall of ['N', 'E', 'S', 'W']) {
  // two 8" pipes are placed by the point between them
  const R = { ...room(400, 400), walls: { N: W({ ext: [[0, 400]] }), E: W({ ext: [[0, 400]] }), S: W(), W: W() } }, min = RULES.corner[t][0] + (t === 'ac8' ? 30 : 0), at = (s) => check(R, [{ t, ...toPlan(R, { wall, s }) }], { needs: [] }).filter((c) => c.level < 0).map((c) => c.rule);
  test(`${t} on ${wall}: ${min - 5} cm from the corner is refused`, () => assert.ok(at(min - 5).includes('corner')));
  test(`${t} on ${wall}: ${min + 1} cm from the corner is not`, () => assert.ok(!at(min + 1).includes('corner')));
  test(`${t} on ${wall}: snap keeps it on the wall`, () => { const p = toPlan(R, { wall, s: 150 }), n = nearest(R, p.x, p.y); assert.equal(n.wall, wall); assert.ok(Math.abs(n.s - 150) < 1); });
}
test('the two rooms of the sample are mirrors and both get a plan', () => { for (const r of Object.values(ROOMS)) assert.deepEqual(propose(r, { needs: required({ hvac: 'מיני מרכזי' }) }).blocked, []); });
test('a passage may stand in for the Omer device', () => assert.ok(!neededIn(['omer', 'cable'], [{ t: 'acpass' }]).includes('omer')));
test('devices are counted, and those not decided apart', () => { const c = countDevices([...Object.keys(DEVICES), '', undefined]); assert.equal(c.all, 5); assert.equal(c.open, 2); });
test('the sprinkler is measured square to a slanted wall', () => {
  const lean = { ...room(400, 400), shape: [[0, 0], [400, 0], [400, 400], [100, 400]] }, g = wallGaps(lean, { x: 200, y: 200 });
  const len = Math.hypot(100, 400), real = Math.abs(100 * 200 - 400 * 200) / len; // the distance of a point from a line
  const w = g.find((x) => x.wall === 'W'); if (w) assert.ok(Math.abs(w.cm - real) <= 1, `${w.cm} and not ${real}`);
  assert.ok(g.length === 2 && g.every((x) => x.cm >= 0));
});
