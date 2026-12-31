// Mistakes that a person found on the screen. Each one stays here so that it does not come back.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { paperScale, remarks, rescale, scaleKnown, setOpening, moveWall, problems } from '../../src/app/plan.js';
import { floorsOf, orderRows, orderXlsx } from '../../src/app/order.js';
import { dayTime, titleOf, titles } from '../../src/app/title.js';
import { weakPassword } from '../../src/app/password.js';
import { cleanPlan } from '../../server/services/plan.js';

const door = (w) => ({ found: true, walls: { N: { openings: [{ type: 'door', from: 0, to: w }] } } }), pdf = (o) => ({ scale: 1, pages: 1, rooms: [door(80)], ...o });

for (const n of [20, 25, 50, 75, 100, 200]) { test(`1:${n} is read as itself`, () => assert.equal(paperScale(n), n)); test(`a reading a little off 1:${n} is 1:${n}`, () => { assert.equal(paperScale(n * 1.006), n); assert.equal(paperScale(n * 0.994), n); }); }
for (const n of [51.6, 47, 33, 110, 1, 0]) test(`1:${n} is no usual scale`, () => assert.equal(paperScale(n), 0));
test('the scale is known from the dimensions on the plan', () => assert.equal(scaleKnown(pdf({ known: { dims: 133, paper: 50 } })), 'dims'));
test('few dimensions at an odd scale are not enough', () => assert.equal(scaleKnown(pdf({ known: { dims: 5, paper: 51.6 } })), ''));
test('the scale the sheet names is enough when the doors are ordinary', () => assert.equal(scaleKnown(pdf({ known: { dims: 0, paper: 50, said: 50 } })), 'said'));
test('and is not when a door comes out at 160 cm', () => assert.equal(scaleKnown(pdf({ rooms: [door(160)], known: { dims: 0, paper: 50, said: 50 } })), ''));
test('a DWG is judged by its doors', () => { assert.equal(scaleKnown({ scale: 1, rooms: [door(80)] }), 'doors'); assert.equal(scaleKnown({ scale: 1, rooms: [door(203)] }), ''); });
test('a scale corrected by a person is not taken as known', () => assert.equal(scaleKnown(pdf({ scale: 2, known: { dims: 133, paper: 50 } })), ''));
for (const [m, real, want] of [[100, 254, 2.54], [40, 80, 2], [80, 80, 1], [160, 80, 0.5]]) test(`${m} cm that are really ${real}: times ${want}`, () => assert.equal(rescale(1, m, real), want));

const W = (o = {}) => ({ thick: 20, ext: [], openings: [], holes: [], behind: [], ...o });
const room = { id: 'r1', x: 0, y: 0, w: 300, d: 400, status: 'pending', check: [], walls: { N: W(), E: W({ openings: [{ type: 'window', from: 100, to: 200, top: null }] }), S: W(), W: W({ openings: [{ type: 'door', from: 300, to: 380, top: 200 }] }) } };
for (const c of ['קיר שמאלי אלכסוני: לאשר את קו הקיר', 'קיר עליון אלכסוני: לאשר את קו הקיר', 'הדלת זוהתה לפי סימון הפתיחה שלה: לאשר', 'חדר בצורת L: לאשר את הפינה', 'הקירות מצוירים בלי מילוי: לאשר']) {
  test(`"${c}" says what to look at and does not sound like a fault`, () => { const [r] = remarks({ ...room, check: [c] }); assert.ok(r.look && /כדאי לראות/.test(r.text) && !/לאשר/.test(r.text), r.text); });
}
test('a remark about a wall or a door can be shown on the plan', () => { const [a, b] = remarks({ ...room, check: ['קיר שמאלי אלכסוני: לאשר את קו הקיר', 'הדלת זוהתה לפי סימון הפתיחה שלה: לאשר'] }); assert.equal(a.wall, 'W'); assert.equal(b.opening.wall, 'W'); });
test('the same remark is said once', () => assert.equal(remarks({ ...room, check: ['קיר שמאלי אלכסוני: א', 'קיר שמאלי אלכסוני: ב'] }).length, 1));
test('a room without a door cannot be approved', () => assert.ok(problems(setOpening(room, { wall: 'W', i: 0 }, null)).stop.length));
for (const wall of ['N', 'E', 'S', 'W']) test(`moving wall ${wall} there and back changes nothing`, () => { const r = moveWall(moveWall(room, wall, 20), wall, -20); assert.deepEqual([r.x, r.y, r.w, r.d], [0, 0, 300, 400]); assert.deepEqual(r.walls.W.openings, room.walls.W.openings); });

test('a project without a name is called by its address, its file or its time', () => { assert.equal(titleOf({ name: ' ', addr: 'הדר 12' }), 'הדר 12'); assert.equal(titleOf({ file: '083.pdf' }), '083'); assert.ok(titleOf({ at: '2026-12-31T09:45:03Z' }).startsWith('פרויקט מ-')); assert.equal(titleOf({}), 'פרויקט חדש'); });
test('two projects of one name can be told apart', () => { const t = titles([{ name: 'מגדל', file: 'a.pdf' }, { name: 'מגדל', file: 'b.pdf' }, { name: 'אחר' }]); assert.equal(new Set(t).size, 3); assert.equal(t[2], 'אחר'); });
for (const bad of [null, undefined, '', 'x', NaN]) test(`no date: ${bad}`, () => assert.equal(dayTime(bad), ''));

for (const [t, n] of [['', 1], ['קרקע, 1-7, 9', 9], ['3', 1], ['7-1', 7], ['1,1,1', 1], ['א, ב', 2], ['0-3', 4]]) test(`floors "${t}" are ${n}`, () => assert.equal(floorsOf(t).length, n));
test('an order has a row for every device on every floor', () => assert.equal(orderRows([{ name: 'p', floors: '1-5', devices: [{ room: 'א', dev: 'L' }, { room: 'ב', dev: 'R' }] }]).length, 10));
test('the order file is a workbook also for odd names', () => { const x = orderXlsx(orderRows([{ name: '<&">', floors: '', devices: [{ room: '=1+1', dev: 'L' }] }])); assert.equal(Buffer.from(x.subarray(0, 2)).toString(), 'PK'); });
for (const p of ['12345678', 'password', 'qwertyui']) test(`"${p}" is a weak password`, () => assert.ok(weakPassword(p)));

const plan = { scale: 1, scaleOk: true, done: true, rooms: [{ ...room, status: 'ok' }] };
test('an approved plan is kept', () => assert.ok(cleanPlan(plan, 1).done));
test('a plan is not finished while a room waits', () => assert.equal(cleanPlan({ ...plan, rooms: [...plan.rooms, room] }, 1).done, false));
for (const [what, bad] of Object.entries({ 'another scale': { scale: 2 }, 'no rooms list': { rooms: 'x' }, 'a size of nothing': { rooms: [{ ...room, w: 0 }] }, 'a text for a number': { rooms: [{ ...room, d: '400' }] }, 'an unknown status': { rooms: [{ ...room, status: 'root' }] }, 'infinite place': { rooms: [{ ...room, x: 1e99 }] }, 'too many rooms': { rooms: Array(201).fill(room) }, 'an opening of no kind': { rooms: [{ ...room, walls: { ...room.walls, N: W({ openings: [{ type: 'x', from: 1, to: 2 }] }) } }] } })) test(`a plan with ${what} is refused`, () => assert.equal(cleanPlan({ ...plan, ...bad }, 1), null));

// the source itself: rules that were agreed about every screen
const src = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? src(path.join(d, e.name)) : /\.jsx?$/.test(e.name) && !/check/.test(e.name) ? [path.join(d, e.name)] : []));
for (const f of src('src')) test(`${f.replaceAll('\\', '/')} keeps the agreed rules`, () => {
  const t = fs.readFileSync(f, 'utf8'); assert.ok(!/['"`>][^'"`<\n]*[›‹»«]/.test(t), 'arrows are drawings: these signs turn around in Hebrew'); assert.ok(!/console\.log\(|debugger/.test(t.replace(/^\s*\/\/.*$/gm, '')), 'nothing left from debugging'); assert.ok(!/lang=['"](fr|en)/.test(t), 'Hebrew only');
});
