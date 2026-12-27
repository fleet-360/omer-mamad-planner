// node src/app/twins.check.js: twin rooms are found, and a planned room copies into its twin where it belongs.
import assert from 'node:assert/strict';
import { DEMO } from './scene.js';
import { ROOMS } from './catalog.js';
import { twinView, twinsOf, copyTo } from './twins.js';
import { propose, check, nearest, required } from './rules.js';

const { A, B } = ROOMS;
assert.equal(twinView(A, B), 'mirrorX', 'the sample apartments are mirror images');
assert.equal(twinView(A, A), null);
assert.equal(twinView(A, { ...B, w: B.w + 30 }), null, 'a wider room is another room');
assert.equal(twinView(A, { ...A, walls: { ...A.walls, S: { openings: [{ type: 'door', from: 200, to: 270, top: 200 }] } } }), null, 'a door elsewhere is another room');
assert.deepEqual(twinsOf(ROOMS, 'A'), [{ key: 'B', view: 'mirrorX' }]);
assert.ok(twinsOf(DEMO.rooms, 'r3').some((t) => t.key === 'r4'), 'the two lower rooms of the sample floor are twins');

// a room planned in A, copied into B, is a good plan for B: the same checks pass
const needs = required({ hvac: 'מיני מרכזי + עילי בממ״ד', sprinkler: true });
const pa = propose(A, { needs }).placed.map((p, i) => ({ id: 'a' + i, apt: 'A', ...p }));
const pb = copyTo(A, B, 'mirrorX', pa).map(p => ({ ...p, apt: 'B' }));
assert.ok(pa.length >= 3, 'the room was planned');
assert.equal(pb.length, pa.length);
const bad = rows => rows.filter(r => r.ok < 0).map(r => r.rule || r.title);
assert.deepEqual(bad(check(B, pb, { needs })), bad(check(A, pa, { needs })), 'the copy breaks no rule the original keeps');
// each element stands on the mirrored wall, at the mirrored distance
const flipWall = { N: 'N', S: 'S', E: 'W', W: 'E' };
for (const [a, b] of pa.map((p, i) => [p, pb[i]]).filter(([p]) => p.t !== 'sprinkler')) {
  const na = nearest(A, a.x, a.y), nb = nearest(B, b.x, b.y);
  assert.equal(nb.wall, flipWall[na.wall], a.t);
  const want = na.wall === 'N' || na.wall === 'S' ? A.w - na.s : na.s;
  assert.ok(Math.abs(nb.s - want) < 0.5, a.t + ' ' + nb.s + ' vs ' + want);
}
console.log('twins: ok');
