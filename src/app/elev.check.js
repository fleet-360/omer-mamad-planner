// node src/app/elev.check.js: each wall is seen from inside, left to right, with its openings and elements where they are.
import assert from 'node:assert/strict';
import { DEMO } from './scene.js';
import { ROOMS } from './catalog.js';
import { propose, required } from './rules.js';
import { elevations } from './elev.js';

const room = ROOMS.A, needs = required({ hvac: 'מיני מרכזי + עילי בממ״ד' });
const placed = propose(room, { needs }).placed.map((p, i) => ({ id: 'a' + i, apt: 'A', ...p }));
const [e] = elevations({ ...DEMO, keys: ['A'], rooms: ROOMS, name: { A: 'א' } }, ['A'], placed, t => ({ code: t, name: t }), 260);
assert.deepEqual(e.walls.map(w => w.key), ['N', 'E', 'S', 'W']);
assert.equal(e.ceiling, 260);
const S = e.walls[2];
// the door at 19-89 cm from the west end of the south wall: seen from inside, facing south, it stands on the right
assert.deepEqual([S.openings[0].a, S.openings[0].b], [380 - 89, 380 - 19]);
// every element on a wall appears once, on its own wall, inside it
const onWalls = e.walls.flatMap(w => w.els.map(x => ({ ...x, L: w.len })));
assert.equal(onWalls.length, placed.filter(p => p.t !== 'sprinkler').length);
for (const x of onWalls) assert.ok(x.a >= 0 && x.a <= x.L && x.h > 0 && x.h < 260, x.code);
console.log('elev: ok');
