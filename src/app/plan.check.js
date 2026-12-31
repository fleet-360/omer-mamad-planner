// node src/app/plan.check.js
import assert from 'node:assert/strict';
import { fromDetected, drawn, moveWall, moveCorner, addCorner, setOpening, addOpening, openings, onWall, outline, problems, remarks, rescale, scaleKnown, paperScale, isOutside } from './plan.js';
import { cleanPlan } from '../../server/services/plan.js';

const W = (o = {}) => ({ thick: 20, ext: [], openings: [], holes: [], behind: [], ...o });
const [room] = fromDetected({ rooms: [{ found: false, why: 'x' }, { found: true, x: 1000, y: 500, w: 300, d: 400, check: ['קיר W דק מהצפוי (12 ס״מ)'], walls: {
  N: W(), E: W({ ext: [[0, 400]], openings: [{ type: 'window', from: 100, to: 200, top: null }] }), S: W(), W: W({ openings: [{ type: 'door', from: 300, to: 380, top: 200 }], behind: [[10, 20]] }) } }] });
assert.equal(room.status, 'pending');
assert.equal(room.check[0], 'קיר שמאלי דק מהצפוי (12 ס״מ)');
assert.deepEqual(problems(room), { stop: [], warn: [] });
// what was read in a less certain way says where to look; a real finding stays as it is
const said = remarks({ ...room, check: ['קיר שמאלי אלכסוני: לאשר את קו הקיר', 'הדלת זוהתה לפי סימון הפתיחה שלה: לאשר', 'חדר בצורת L: לאשר את הפינה החסרה', 'החדר לא מלבני: לאשר את קו הקירות', ...room.check] });
assert.deepEqual(said.map((r) => [r.look, r.wall || (r.opening && r.opening.wall)]), [[true, 'W'], [true, 'W'], [true, undefined], [false, undefined]]);
assert(said[0].text.startsWith('הקיר השמאלי מצויר') && said[1].text.startsWith('הדלת בקיר השמאלי (80 ס״מ)'));
// a wall moves; the openings of the other walls stay where they are on the plan
const at = (r, wall) => onWall(r, wall, r.walls[wall].openings[0].from);
for (const [wall, by] of [['N', 30], ['N', -40], ['S', 25]]) {
  const m = moveWall(room, wall, by);
  assert.equal(m.d, 400 + by);
  assert.equal(at(m, 'W')[1], at(room, 'W')[1]);
  assert.deepEqual(m.walls.E.ext, [[0, 400 + by]]);
}
const e = moveWall(room, 'E', 50);
assert.deepEqual([e.x, e.w, at(e, 'E')[0]], [1000, 350, 1350]);
assert.deepEqual([moveWall(room, 'W', 50).x, moveWall(room, 'W', 50).w], [950, 350]);
assert.equal(moveWall(room, 'W', -900).w, 100);
assert.deepEqual(moveWall(room, 'S', -150).walls.W.openings, []); // the door was in the part that is gone
assert.equal(problems(moveWall(room, 'S', -150)).stop[0], 'חסרה דלת');
// openings
const moved = setOpening(room, { wall: 'W', i: 0 }, { wall: 'N', from: 10, to: 90 });
assert.deepEqual([moved.walls.W.openings.length, moved.walls.N.openings[0].type], [0, 'door']);
assert.equal(openings(setOpening(room, { wall: 'E', i: 0 }, null)).length, 1);
assert.equal(problems(setOpening(room, { wall: 'E', i: 0 }, { to: 500 })).stop[0], 'פתח חורג מהקיר');
assert.equal(openings(addOpening(room, 'window')).length, 3);
assert.ok(isOutside(room, 'E') && !isOutside(room, 'W'));
// an L: the missing corner is cut from the outline, and its walls are further in
const L = { ...room, notch: { corner: 'SW', w: 80, d: 120 } };
assert.deepEqual(outline(L), [[1000, 500], [1300, 500], [1300, 900], [1080, 900], [1080, 780], [1000, 780]]);
assert.deepEqual(onWall(L, 'W', 300), [1080, 800]);
const wider = moveWall(L, 'W', 20);
assert.deepEqual(outline(wider), [[980, 500], [1300, 500], [1300, 900], [1080, 900], [1080, 780], [980, 780]]); // the inner edge did not move
const full = moveWall(L, 'W', -80);
assert.deepEqual([full.notch, full.shape, full.x, full.w], [undefined, undefined, 1080, 220]); // the missing corner is used up: a rectangle
assert.deepEqual(outline({ ...L, notch: { ...L.notch, cut: true } }), [[1000, 500], [1300, 500], [1300, 900], [1080, 900], [1000, 780]]);
assert.equal(moveWall(L, 'E', -400).w, 130);
for (const corner of ['NW', 'NE', 'SE']) {
  const p = outline({ ...L, notch: { ...L.notch, corner } });
  p.forEach((a, i) => { const b = p[(i + 1) % 6]; assert.ok((a[0] === b[0]) !== (a[1] === b[1]), corner); }); // only straight corners
}
// a wall at an angle: the room follows it, and so does what is on the walls
const lean = { ...room, x: 1000, w: 320, d: 400, shape: [[0, 0], [320, 0], [320, 400], [60, 400]], walls: { ...room.walls, S: W({ ext: [[60, 320]] }) } };
assert.deepEqual(onWall(lean, 'W', 200), [1030, 700]);
const down = moveWall(lean, 'S', 40); // the slanted wall goes on along its own line
assert.deepEqual([outline(down)[3], down.walls.S.ext], [[1066, 940], [[66, 320]]]);
const inward = moveWall(lean, 'W', -10);
assert.deepEqual([inward.x, inward.w, outline(inward)[0], outline(inward)[3], inward.walls.S.ext], [1010, 310, [1010, 500], [1070, 900], [[60, 310]]]);
assert.equal(problems(setOpening(lean, { wall: 'W', i: 0 }, { wall: 'S', from: 10, to: 90 })).stop[0], 'פתח חורג מהקיר'); // that wall begins at 60
// a corner is dragged, added and taken away
const pulled = moveCorner(room, 3, 1050, 900);
assert.deepEqual([outline(pulled)[3], pulled.w], [[1050, 900], 300]);
assert.equal(moveCorner(pulled, 3, 1003, 898).shape, undefined); // close to straight: straight
const five = addCorner(room, 1150, 890);
assert.deepEqual([outline(five).length, outline(five)[3]], [5, [1150, 900]]);
assert.equal(outline(moveCorner(five, 3, 1150, 850)).length, 5);
assert.equal(moveCorner(five, 3, 1160, 901).shape, undefined); // back on the wall's line: gone
assert.equal(moveCorner(room, 3, 1400, 400), room); // the walls would cross
// by hand
assert.equal(drawn({ x: 0, y: 0 }, { x: 50, y: 400 }, 'm1'), null);
assert.deepEqual(problems(drawn({ x: 400, y: 380 }, { x: 0, y: 0 }, 'm1')).stop, ['חסרה דלת']);
// scale
assert.deepEqual([rescale(1, 160, 80), rescale(1, 161, 80), rescale(0.5, 100, 118)], [0.5, 0.5, 0.59]);

// the scale is asked for only when the drawing itself does not settle it
const drawn1 = (door, o) => ({ scale: 1, note: '', rooms: [{ found: true, walls: { N: { openings: [{ type: 'door', from: 10, to: 10 + door }] } } }, { found: false }], ...o });
const pdf = (door, dims, paper, said, o) => scaleKnown(drawn1(door, { pages: 1, known: { dims, paper, said }, ...o }));
assert.deepEqual([pdf(80, 9, 50.1, null), pdf(80, 86, 100.2, 50), pdf(80, 57, 54.9, 50), pdf(80, 10, 51.6, 50)], ['dims', 'dims', 'dims', '']);
assert.deepEqual([pdf(80, 0, 50, 50), pdf(40, 0, 50, 50), pdf(80, 0, 50, 100), pdf(80, 0, 50, null), pdf(80, 90, 50, 50, { scale: 2 }), pdf(80, 0, 50, 100, { scale: 2 })], ['said', '', '', '', '', 'said']);
assert.deepEqual([scaleKnown(drawn1(80, { pages: null })), scaleKnown(drawn1(200, { pages: null })), scaleKnown(drawn1(80, { pages: 1 })), scaleKnown(drawn1(80, { pages: 1, note: 'קנה המידה לא זוהה' }))], ['doors', '', 'dims', '']);
assert.deepEqual([50.2, 100.2, 54.9, 0].map(paperScale), [50, 100, 0, 0]);
// what the server keeps
const send = (over) => cleanPlan({ scale: 1, scaleOk: true, done: true, rooms: [{ ...room, status: 'ok' }], ...over }, 1);
assert.equal(send().done, true);
assert.equal(send({ rooms: [room] }).done, false);
assert.equal(send({ scaleOk: false }).done, false);
assert.equal(send({ scale: 0.5 }), null); // approved on another scale: not this drawing's rooms
assert.equal(send({ rooms: [{ ...room, status: 'no' }] }).done, false);
for (const bad of [{ rooms: 'x' }, { rooms: [{ ...room, w: 'a' }] }, { rooms: [{ ...room, status: 'zz' }] }, { rooms: [{ ...room, walls: {} }] }]) assert.equal(send(bad), null);
assert.equal(send({ rooms: [{ ...L, status: 'ok', evil: 1 }] }).rooms[0].evil, undefined);
assert.deepEqual(send({ rooms: [{ ...lean, status: 'ok' }] }).rooms[0].shape, lean.shape);
for (const shape of [[[0, 0], [1, 1]], [[0, 0], [900, 0], [0, 9]], 'x']) assert.equal(send({ rooms: [{ ...lean, status: 'ok', shape }] }), null);
console.log('plan ok');
