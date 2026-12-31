// node src/app/title.check.js
import assert from 'node:assert/strict';
import { titles, titleOf, dayTime } from './title.js';
const at = new Date(2026, 11, 31, 9, 5).toISOString(), at2 = new Date(2026, 11, 29, 14, 48).toISOString();
assert.equal(dayTime(at), '31.12.26, 09:05'); assert.equal(dayTime(null), ''); assert.equal(dayTime('x'), '');
assert.deepEqual([titleOf({ name: 'מגדל', addr: 'x', file: 'a.pdf' }), titleOf({ name: ' ', addr: 'הרצל 1' }), titleOf({ file: '083.pdf, b2.DWG' }), titleOf({ at }), titleOf({})], ['מגדל', 'הרצל 1', '083, b2', 'פרויקט מ-31.12.26, 09:05', 'פרויקט חדש']);
assert.deepEqual(titles([{ name: 'א', file: '1.pdf' }, { name: 'א', file: '2.pdf' }, { name: 'ב', file: '3.pdf' }]), ['א · 1', 'א · 2', 'ב']);
assert.deepEqual(titles([{ file: '083.pdf', at }, { file: '083.pdf', at: at2 }]), ['083 · 31.12.26, 09:05', '083 · 29.12.26, 14:48']);
console.log('title ok');
