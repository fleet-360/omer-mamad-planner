// node src/app/plan.check.js
import assert from 'node:assert/strict';
import { fromDetected, drawn, moveWall, setOpening, addOpening, openings, onWall, outline, problems, rescale, isOutside } from './plan.js';
import { cleanPlan } from '../../server/services/plan.js';

const W = (o = {}) => ({ thick: 20, ext: [], openings: [], holes: [], behind: [], ...o });
const [room] = fromDetected({ rooms: [{ found: false, why: 'x' }, { found: true, x: 1000, y: 500, w: 300, d: 400, check: ['קיר W דק מהצפוי (12 ס״מ)'], walls: {
  N: W(), E: W({ ext: [[0, 400]], openings: [{ type: 'window', from: 100, to: 200, top: null }] }), S: W(), W: W({ openings: [{ type: 'door', from: 300, to: 380, top: 200 }], behind: [[10, 20]] }) } }] });
assert.equal(room.status, 'pending');
assert.equal(room.check[0], 'קיר שמאלי דק מהצפוי (12 ס״מ)');
assert.deepEqual(problems(room), { stop: [], warn: [] });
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
assert.deepEqual([wider.notch.w, outline(wider)[3][0]], [100, 1080]); // the inner edge did not move
assert.equal(moveWall(L, 'W', -80).notch, undefined);
assert.deepEqual(outline({ ...L, notch: { ...L.notch, cut: true } }), [[1000, 500], [1300, 500], [1300, 900], [1080, 900], [1000, 780]]);
assert.equal(moveWall(L, 'E', -400).w, 130);
for (const corner of ['NW', 'NE', 'SE']) {
  const p = outline({ ...L, notch: { ...L.notch, corner } });
  p.forEach((a, i) => { const b = p[(i + 1) % 6]; assert.ok((a[0] === b[0]) !== (a[1] === b[1]), corner); }); // only straight corners
}
// by hand
assert.equal(drawn({ x: 0, y: 0 }, { x: 50, y: 400 }, 'm1'), null);
assert.deepEqual(problems(drawn({ x: 400, y: 380 }, { x: 0, y: 0 }, 'm1')).stop, ['חסרה דלת']);
// scale
assert.deepEqual([rescale(1, 160, 80), rescale(1, 161, 80), rescale(0.5, 100, 118)], [0.5, 0.5, 0.59]);
// what the server keeps
const send = (over) => cleanPlan({ scale: 1, scaleOk: true, done: true, rooms: [{ ...room, status: 'ok' }], ...over }, 1);
assert.equal(send().done, true);
assert.equal(send({ rooms: [room] }).done, false);
assert.equal(send({ scaleOk: false }).done, false);
assert.equal(send({ scale: 0.5 }), null); // approved on another scale: not this drawing's rooms
assert.equal(send({ rooms: [{ ...room, status: 'no' }] }).done, false);
for (const bad of [{ rooms: 'x' }, { rooms: [{ ...room, w: 'a' }] }, { rooms: [{ ...room, status: 'zz' }] }, { rooms: [{ ...room, walls: {} }] }]) assert.equal(send(bad), null);
assert.equal(send({ rooms: [{ ...L, status: 'ok', evil: 1 }] }).rooms[0].evil, undefined);
console.log('plan ok');
