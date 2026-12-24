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
// the Omer: its unit, 110 × 20 cm, between its pipe and the corner, as Oren draws it; the height as he writes it
const o = symbol(A, at('omer', 'W', 156), 260), unit = o.shapes.find((s) => s.fill === true).pts;
assert.ok(Math.abs(cm(unit[0], unit[1]) - 110) < 0.01 && Math.abs(cm(unit[1], unit[2]) - 20) < 0.01);
assert.ok(unit.every(([, y]) => y >= o.y - 0.01), 'the unit lies towards the nearer corner, 140 cm away: there is room for it there');
assert.equal(o.note.lines[1], 'H = ‎-38 מתחתית התקרה (222)');
// 2 × 8": two sleeves 60 apart
assert.equal(symbol(A, at('ac8', 'S', 55), 250).shapes.filter((s) => s.kind === 'poly').length, 2);
assert.equal(heightNote({}), '');
console.log('symbols ok');
