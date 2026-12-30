// node src/app/symbols.check.js
import assert from 'node:assert/strict';
import { ROOMS } from './catalog.js';
import { toPlan } from './rules.js';
import { symbol, heightNote } from './symbols.js';

const A = ROOMS.A, at = (t, wall, s) => ({ t, ...toPlan(A, { wall, s }) }), cm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * A.k;
// a 4" pipe: a sleeve 11 cm across, through the whole wall (25 cm when the wall's thickness is unknown), its axis across it
const v = symbol(A, at('vent_in', 'N', 40), 250), sleeve = v.shapes[0].pts;
assert.equal(v.shapes[0].kind, 'poly');
assert.ok(Math.abs(cm(sleeve[0], sleeve[1]) - 11) < 0.01 && Math.abs(cm(sleeve[1], sleeve[2]) - 25) < 0.01);
assert.ok(v.shapes.some((s) => s.axis));
assert.deepEqual([v.note.lines, v.dim.text], [['כניסת אוויר 4״', 'H = 150'], '40']);
// the Omer: its unit, 90 × 20 cm, to the right of its pipe seen from inside, as Oren draws it; the height as he writes it
const o = symbol(A, at('omer', 'W', 156), 260), unit = o.shapes.find((s) => s.fill === true).pts;
assert.ok(Math.abs(cm(unit[0], unit[1]) - 90) < 0.01 && Math.abs(cm(unit[1], unit[2]) - 20) < 0.01);
assert.ok(unit.every(([, y]) => y <= o.y + 3 / A.k + 0.01), 'facing the west wall, right is north');
// the arrows: air in points into the room, air out points at the wall
const tip = (t) => { const q = symbol(A, at(t, 'N', 60), 250), l = q.shapes.find((s) => s.kind === 'line' && !s.axis); return l.pts[1][1] - l.pts[0][1]; };
assert.ok(tip('vent_in') > 0 && tip('vent_out') < 0);
assert.equal(o.note.lines[1], 'H = ‎-38 מתחתית התקרה (222)');
// 2 × 8": two sleeves 60 apart
assert.equal(symbol(A, at('ac8', 'S', 55), 250).shapes.filter((s) => s.kind === 'poly').length, 2);
assert.equal(heightNote({}), '');
assert.equal(symbol(A, { ...at('omer', 'W', 156), unit: 'תקרתית' }, 260).note.lines[0], 'התקן עומר · יחידה תקרתית'); // the indoor unit it serves
assert.deepEqual(symbol(A, at('acpass', 'W', 156), 260).note.lines, ['מעבר מזגן 4״', 'H = ‎-25 מתחתית התקרה (235)']);
assert.equal(symbol(A, { ...at('sprinkler', 'S', 100), passWall: 'S' }, 260).note.lines[1], 'מעבר: H = ‎-25 מתחתית התקרה (235)');
assert.equal(symbol(A, at('sprinkler', 'S', 100), 260).note.lines.length, 1); // no wall chosen for its passage: no height
console.log('symbols ok');
