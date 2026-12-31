// node src/app/shape.check.js
import assert from 'node:assert/strict';
import { cornersOf, sidesOf, stretches, pointAt, axesAt, reach, areaOf, inside, crossed, outerOf, heart } from './shape.js';
import { nearest, measure, propose, proposeOmer, elementProblems, wallZones, mirror, wallGaps, placeAt } from './rules.js';
import { twinView } from './twins.js';

const W = (o = {}) => ({ thick: 20, ext: [], openings: [], holes: [], behind: [], ...o });
const near = (a, b, t = 0.01) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= t), `${a} / ${b}`);
const base = { x0: 0, y0: 0, k: 1, w: 320, d: 400, kind: 'mamad', walls: { N: W(), E: W({ openings: [{ type: 'door', from: 12, to: 92, top: 200 }] }), S: W(), W: W({ thick: 30, ext: [[0, 400]], openings: [{ type: 'window', from: 210, to: 310, top: null }] }) } };
// a rectangle, and the older way to write an L
assert.deepEqual(cornersOf(base), [[0, 0], [320, 0], [320, 400], [0, 400]]);
assert.deepEqual(stretches({ ...base, notch: { corner: 'NW', w: 100, d: 80 } }, 'N').map((s) => [s.a, s.b, s.real]), [[0, 100, [true, false]], [100, 320, [true, true]]]);
// a west wall at an angle and a 10 cm step at the end of the east one
const room = { ...base, shape: [[0, 0], [320, 0], [320, 350], [310, 350], [310, 400], [60, 400]] };
room.area = areaOf(room.shape) / 1e4;
assert.deepEqual(sidesOf(room).map((s) => s.wall).join(''), 'NESESW');
assert.deepEqual([reach(room, 'S'), reach(room, 'W')], [[60, 320], [0, 400]]);
const [east] = stretches(room, 'E');
assert.deepEqual([stretches(room, 'E').length, east.a, east.b, east.slant], [1, 0, 400, false]); // the step does not cut the wall in two
near(pointAt(room, 'E', 380), [310, 380]);
near(pointAt(room, 'W', 200), [30, 200]);
near(pointAt(room, 'S', 100), [100, 400]);
assert.deepEqual(stretches(room, 'S').map((s) => [s.a, s.b]), [[60, 310]]); // its corner is where the slanted wall ends
const [along, into] = axesAt(room, 'W', 200);
near([along[0] * into[0] + along[1] * into[1], Math.hypot(...into)], [0, 1]);
assert.ok(into[0] > 0.9 && along[1] > 0.9);
// distances: from the true corner, and along a slanted wall's own face
assert.equal(measure(room, { t: 'cable', x: 100, y: 400 }).cm, 40);
assert.equal(measure(room, { t: 'cable', ...Object.fromEntries(['x', 'y'].map((k, i) => [k, pointAt(room, 'W', 100)[i]])) }).cm, 101);
assert.equal(nearest(room, 28, 201).wall, 'W');
const m = measure(room, { t: 'cable', x: 320, y: 250 });
assert.deepEqual([m.cm, m.ref], [150, { x: 320, y: 400 }]); // one straight line, also past the step
// 5 cm further from the corner is 5 cm, near every corner: a corner belongs to two walls
for (const r of [base, room]) for (const [wall, s] of [['N', 41], ['N', 279], ['E', 41], ['E', 359], ['S', 101], ['S', 269], ['W', 41], ['W', 359]]) {
  const [x, y] = pointAt(r, wall, s), el = { t: 'cable', x, y }, was = measure(r, el).cm, to = placeAt(r, el, was + 5);
  near([Math.hypot(to.x - x, to.y - y), measure(r, { t: 'cable', ...to }).cm], [5, was + 5], 1);
}
// nothing is offered on the slanted wall, and what is offered keeps the rules
const fixed = proposeOmer(room, { ceiling: 270 }).slice(0, 1).map((p) => ({ t: 'omer', x: p.x, y: p.y }));
const { placed, blocked } = propose(room, { fixed, ceiling: 270 });
assert.deepEqual([fixed.length, placed.length, blocked.length], [1, 3, 0]);
assert.ok(placed.every((p) => p.wall !== 'W'));
assert.ok(elementProblems(room, [...fixed, ...placed], { ceiling: 270 }).every((p) => p.every((x) => x.level === 0)));
assert.ok(wallZones(room, fixed, 'cable').filter((z) => z.wall === 'W').every((z) => z.level < 1));
{ // a sprinkler is measured to the slanted wall itself: the shortest way, square to it
  const spot = { x: 100, y: 200 }, g = wallGaps(room, spot)[0], { a, b, len } = sidesOf(room).find((q) => q.wall === 'W' && q.slant), px = (spot.x - room.x0) * room.k, py = (spot.y - room.y0) * room.k;
  assert.equal(g.wall, 'W');
  near([g.cm], [Math.abs((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / len], 0.51);
  near([((g.at.x - spot.x) * (b[0] - a[0]) + (g.at.y - spot.y) * (b[1] - a[1])) / len], [0], 1e-6);
}
// the same room in a mirror
const twin = mirror(room);
near(twin.shape.flat(), [260, 400, 10, 400, 10, 350, 0, 350, 0, 0, 320, 0]);
assert.ok(areaOf(twin.shape) > 0);
assert.equal(twinView(room, twin), 'mirrorX');
assert.equal(twinView(room, { ...base, x0: 9 }), null);
// drawing: the walls round the room, the middle of it, a point inside
near(outerOf(base, (w) => (w === 'W' ? 30 : 20)).flat(), [-30, -20, 340, -20, 340, 420, -30, 420]);
assert.ok(inside(room.shape, ...heart(room)) && !inside(room.shape, 20, 390));
assert.ok(crossed([[0, 0], [10, 10], [10, 0], [0, 10]]) && !crossed(room.shape));
console.log('shape ok');
