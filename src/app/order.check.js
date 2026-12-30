// node src/app/order.check.js: the order's rows, and the workbook as Python reads it
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { floorsOf, orderRows, orderXlsx } from './order.js';

assert.deepEqual(floorsOf('קרקע, 1-3, 9'), ['קרקע', '1', '2', '3', '9']);
assert.deepEqual([floorsOf(''), floorsOf('7-5'), floorsOf('2, 1-3'), floorsOf('-1')], [[''], ['5', '6', '7'], ['2', '1', '3'], ['-1']]);
const rows = orderRows([
  { name: 'typical.dwg', building: '10', floors: '1-3', devices: [{ room: 'ממ״ד 1', dev: 'L' }, { room: 'ממ״ד 2', dev: '' }] },
  { name: 'a & <b>.dwg', building: 'א', floors: '', devices: [{ room: 'ממ״ד 1', dev: 'S' }] },
]);
assert.equal(rows.length, 7);
assert.deepEqual(rows[2], { building: '10', floor: '2', room: 'ממ״ד 1', dev: 'L', plan: 'typical.dwg' });
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'order-')), 'order.xlsx');
fs.writeFileSync(file, orderXlsx(rows, { title: 'פרויקט', date: new Date(2026, 0, 5) }));
const read = JSON.parse(execFileSync(process.env.PYTHON || 'python', ['-X', 'utf8', '-c', `
import sys, json, zipfile, xml.dom.minidom as x
z = zipfile.ZipFile(sys.argv[1])
for n in z.namelist(): x.parseString(z.read(n))
d = x.parseString(z.read("xl/worksheets/sheet1.xml"))
print(json.dumps({c.getAttribute("r"): "".join(t.data for t in (c.getElementsByTagName("t") or c.getElementsByTagName("v"))[0].childNodes) for c in d.getElementsByTagName("c") if c.firstChild}))`, file]).toString());
assert.deepEqual(['I3', 'J3', 'K3', 'L3', 'M3', 'O3'].map((c) => read[c]), ['3', '0', '1', '3', '7', '05.01.2026']);
assert.deepEqual(['A5', 'B5', 'C5', 'E5', 'G5', 'E6', 'B7', 'A11', 'B11', 'G11'].map((c) => read[c]), ['10', '1', 'ממ״ד 1', 'L', 'typical.dwg', '-', '2', 'א', undefined, 'a & <b>.dwg']);
console.log('order ok');
