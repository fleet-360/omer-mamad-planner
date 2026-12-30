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
// a sprinkler: only its passage, on the wall chosen for it, 25 under the ceiling
const spr = o => elevations({ ...DEMO, keys: ['A'], rooms: ROOMS, name: { A: 'א' } }, ['A'], [{ id: 's', apt: 'A', t: 'sprinkler', x: room.x0 + 120 / room.k, y: room.y0 + 150 / room.k, ...o }], t => ({ code: t, name: t }), 260)[0].walls.flatMap(w => w.els.map(x => [w.key, x.h, x.cm]));
assert.deepEqual([spr({}), spr({ passWall: 'S', passS: 100 })], [[], [['S', 235, 100]]]);
console.log('elev: ok');
