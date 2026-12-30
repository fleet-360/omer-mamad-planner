// node src/app/scene.check.js
import SAMPLE from './samplePlan.js';
import assert from 'node:assert/strict';
import { DEMO, fromPlan, nearestRoom, focusOn, toCm, withInner, wallStretch, withOwn } from './scene.js';
import { check, propose, proposeOmer, required, snap, elementProblems, toPlan, heightOf } from './rules.js';
import { cleanPlacement } from '../../server/services/placement.js';

const W = (o = {}) => ({ thick: 25, ext: [], openings: [], holes: [], behind: [], ...o });
const walls = { N: W({ ext: [[0, 350]] }), E: W({ ext: [[0, 300]], openings: [{ type: 'window', from: 100, to: 200, top: null }] }), S: W({ openings: [{ type: 'door', from: 20, to: 100, top: null }] }), W: W() };
const room = (id, x, y, over) => ({ id, by: id[0] === 'm' ? 'manual' : 'auto', status: 'ok', x, y, w: 350, d: 300, walls, check: [], ...over });
const image = { x: -500, y: 200, w: 8000, h: 6000 };
const s = fromPlan('u1', 'plan.dwg', image, { rooms: [room('r1', 500, 1200), room('r2', 5000, 4000, { status: 'no' }), room('m1', 5000, 1200, { notch: { corner: 'NW', w: 100, d: 60 } })] }, 'blob:x');
assert.deepEqual([s.keys, s.h, s.short.m1, s.size.r1], [['r1', 'm1'], 750, '+1', '350/300']); // a rejected room is left out
assert.deepEqual(s.boxes.r1, { x: 125, y: 125, w: 43.75, h: 37.5 });
assert.deepEqual([nearestRoom(s, 130, 130), nearestRoom(s, 600, 300), nearestRoom(DEMO, 0, 1200), nearestRoom(DEMO, 1000, 1200)], ['r1', 'm1', 'r3', 'r4']);
// proposals on an uploaded plan are legal, land on the walls, and survive a drop
for (const k of s.keys) for (const hvac of ['מיני מרכזי', 'מיני מרכזי + עילי בממ״ד', 'מזגן בודד']) {
  const needs = required({ hvac }), omer = needs.includes('omer') ? proposeOmer(s.rooms[k]).slice(0, 1) : [];
  const fixed = omer.map((c) => ({ t: 'omer', x: c.x, y: c.y })), p = propose(s.rooms[k], { needs, fixed });
  assert.deepEqual([p.blocked, check(s.rooms[k], [...fixed, ...p.placed], { needs }).filter((c) => c.level < 0)], [[], []]);
  for (const e of p.placed) { const d = snap(s.rooms[k], e); assert.ok(Math.hypot(d.x - e.x, d.y - e.y) < 0.01); assert.equal(nearestRoom(s, e.x, e.y), k); }
}
// focusing: the room's middle comes to the middle of the free part of the view
const view = { W: 900, H: 700, sheetW: 800, left: 340 }, f = focusOn(s, ['r1'], view);
const px = (x) => 450 + f.pan.x + (x - 500) * 0.8 * f.zoom, py = (y) => 350 + f.pan.y + (y - s.h / 2) * 0.8 * f.zoom;
assert.ok(Math.abs(px(125 + 43.75 / 2) - (340 + 560 / 2)) < 0.01 && Math.abs(py(125 + 37.5 / 2) - 350) < 0.01);
assert.ok(px(125) > 340 && px(168.75) < 900 && py(125) > 0 && py(162.5) < 700);
// the export gets real cm on the plan, and knows which wall the element is on
const cm = toCm(s, [{ t: 'omer', apt: 'r1', x: 125, y: 140 }, { t: 'omer', apt: 'r1', x: 140, y: 125 }], () => ({ code: 'OM-UNIT' }));
assert.deepEqual(cm.map((e) => [e.x, e.y, e.turn]), [[500, 1320, true], [620, 1200, false]]);
// with its height and the corner it is measured from, in the same cm (r1's west corner is at 500, 1200)
assert.deepEqual(cm.map((e) => [e.h, e.below, e.cm, e.ref, e.at, e.inside]), [[212, 38, 120, { x: 500, y: 1200 }, { x: 500, y: 1320 }, [1, 0]], [212, 38, 120, { x: 500, y: 1200 }, { x: 620, y: 1200 }, [0, 1]]]);
// the sample floor is a plan like any other: four rooms, real cm, a legal plan in each
assert.deepEqual([DEMO.id, DEMO.keys], [null, ['r1', 'r2', 'r3', 'r4']]);
for (const k of DEMO.keys) { const needs = required({ hvac: 'מיני מרכזי + עילי בממ״ד' }), fixed = proposeOmer(DEMO.rooms[k]).slice(0, 1).map((c) => ({ t: 'omer', x: c.x, y: c.y })), p = propose(DEMO.rooms[k], { needs, fixed }); assert.deepEqual([p.blocked, check(DEMO.rooms[k], [...fixed, ...p.placed], { needs }).filter((c) => c.level < 0)], [[], []]); }
const [demo] = toCm(DEMO, [{ t: 'cable', apt: 'r3', x: DEMO.boxes.r3.x, y: DEMO.boxes.r3.y + 20 }], () => ({ code: 'OM-CBL' }), 270);
assert.ok(Math.abs(demo.x - SAMPLE.rooms[2].x) < 1 && demo.h === 220);
// what the server keeps of a placement
const plan = { rooms: [{ id: 'r1', status: 'ok' }, { id: 'r2', status: 'no' }] }, el = { t: 'omer', apt: 'r1', x: 1, y: 2 };
assert.deepEqual(cleanPlacement({ placed: [{ ...el, evil: 1 }], apt: { r1: 'approved', r9: 'approved' }, result: true }, plan), { placed: [el], apt: { r1: 'approved' }, blocked: { r1: [] }, result: true, ceil: {}, has: {}, pipe: {}, inner: { r1: [] } });
assert.deepEqual(cleanPlacement({ placed: [el], pipe: { r1: 8, r9: 8 } }, plan).pipe, { r1: 8 });
assert.deepEqual(cleanPlacement({ placed: [el], pipe: { r1: 6 } }, plan).pipe, {});
assert.deepEqual((({ ceil, has }) => [ceil, has])(cleanPlacement({ placed: [el], ceil: { r1: 300, r9: 300 }, has: { r1: ['cable', 'cable'] } }, plan)), [{ r1: 300 }, { r1: ['cable'] }]);
assert.equal(cleanPlacement({ placed: [{ ...el, t: 'acpass' }] }, plan).placed[0].t, 'acpass'); // the optional AC passage is saved too
for (const bad of [{ ceil: { r1: 90 } }, { has: { r1: ['x'] } }]) assert.equal(cleanPlacement({ placed: [el], ...bad }, plan), null);
assert.deepEqual(cleanPlacement({ placed: [el], inner: { r1: [{ wall: 'W', a: 0, b: 67, evil: 1 }] } }, plan).inner, { r1: [{ wall: 'W', a: 0, b: 67 }] });
assert.equal(cleanPlacement({ placed: [el], inner: { r1: [{ wall: 'X', a: 0, b: 67 }] } }, plan), null);
for (const bad of [{}, { placed: [{ ...el, apt: 'r2' }] }, { placed: [{ ...el, t: 'x' }] }, { placed: [{ ...el, x: 1e9 }] }, { placed: [{ ...el, x: '1' }] }]) assert.equal(cleanPlacement(bad, plan), null);
// the architect marks a stretch the plan reading took for an outer wall as inner: the rule for inner walls is then met
{
  const at = toPlan(s.rooms.r1, { wall: 'N', s: 100 }), cable = { t: 'cable', ...at };
  assert.ok(elementProblems(s.rooms.r1, [cable])[0].some((p) => p.rule === 'inner'));
  assert.deepEqual(wallStretch(s.rooms.r1, at, []), { wall: 'N', s: 100, a: 0, b: 350, ext: true, marked: false });
  const inner = { r1: [{ wall: 'N', a: 0, b: 350 }] }, m = withInner(s, inner);
  assert.ok(!elementProblems(m.rooms.r1, [cable])[0].some((p) => p.rule === 'inner'));
  assert.deepEqual([m.rooms.r1.walls.N.ext, m.rooms.r1.walls.N.extAuto, wallStretch(m.rooms.r1, at, inner.r1).marked], [[], [[0, 350]], true]);
  assert.deepEqual(withInner(m, {}).rooms.r1.walls.N.ext, [[0, 350]]); // taken back
}
// one room with a ceiling of its own and an element that is already in it: the others stay as they were
{
  const k = DEMO.keys, m = withOwn(DEMO, { [k[0]]: 300 }, { [k[0]]: ['cable'] }), needs = required({ hvac: 'מיני מרכזי + עילי בממ״ד' });
  assert.deepEqual([heightOf('omer', 270, m.rooms[k[0]]) - heightOf('omer', 270, m.rooms[k[1]]), heightOf('omer', 270, withOwn(m).rooms[k[0]])], [30, heightOf('omer', 270, DEMO.rooms[k[0]])]);
  const missing = (r) => check(m.rooms[r], [], { needs }).filter((c) => c.rule === 'missing' && c.level < 0).length;
  assert.equal(missing(k[1]) - missing(k[0]), 1);
  assert.ok(check(m.rooms[k[0]], [], { needs }).some((c) => c.rule === 'given' && c.level === 1));
  assert.ok(['vent_in', 'vent_out'].every((t) => propose(m.rooms[k[0]], { needs: [t] }).placed.some((p) => p.t === t))); // one pipe is still proposed when the other is already there
}
console.log('scene ok');
