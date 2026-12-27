// node src/app/verify.check.js — reads back the files of the last B2 export, when they are at hand (argument: their folder)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dxfFacts, pdfFacts, judge } from './verify.js';

// a small DXF written by hand: two layers, one label, a layout
const tiny = ['0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '0', 'LAYER', '2', 'OMER-CBL', '0', 'LAYER', '2', 'A-WALL', '0', 'ENDTAB', '0', 'ENDSEC',
  '0', 'SECTION', '2', 'ENTITIES', '0', 'MTEXT', '8', 'OMER-CBL', '0', 'LINE', '8', 'A-WALL', '0', 'MTEXT', '8', 'OMER-CBL', '67', '1', '0', 'ENDSEC',
  '0', 'SECTION', '2', 'OBJECTS', '0', 'LAYOUT', '100', 'AcDbPlotSettings', '1', 'setup', '100', 'AcDbLayout', '1', 'OMER ממ״ד 1', '0', 'LAYOUT', '100', 'AcDbLayout', '1', 'Model', '0', 'ENDSEC', '0', 'EOF'].join('\n');
const f = dxfFacts(tiny);
assert.deepEqual(f, { layers: ['OMER-CBL', 'A-WALL'], labels: { 'OMER-CBL': 1 }, omer: 1, foreign: 1, layouts: ['OMER ממ״ד 1'] });
const want = { elements: [{ code: 'OM-CBL', name: 'מעבר כבילה' }], rooms: ['ממ״ד 1'] };
assert.deepEqual(judge('cad', f, want).problems, ['חסרים גיליונות: OMER כללי']);
assert.deepEqual(judge('xref', f, want).problems, ['1 ישויות שאינן של עומר: הקובץ צריך להכיל רק את שכבות עומר']);
assert.deepEqual(judge('cad', f, { elements: [...want.elements, ...want.elements], rooms: [] }).problems, ['מעבר כבילה: 1 מתוך 2 בשרטוט']);
assert.deepEqual(judge('pdf', { pages: 2, sizes: ['1191x842'] }, want), { info: '2 עמודים · A3', problems: [] });
assert.equal(judge('pdf', { pages: 3, sizes: [] }, want).problems.length, 1);

const dir = process.argv[2];
if (dir && fs.existsSync(dir)) {
  const body = JSON.parse(fs.readFileSync(path.join(dir, 'body-0.json'), 'utf8')), w = { elements: body.elements, rooms: body.sheet.rooms.map(r => r.name) };
  const pick = re => fs.readdirSync(dir).find(n => re.test(n));
  const dxf = pick(/OMER-R\d+-\d+\.dxf$/), pdf = pick(/OMER-R\d+-\d+\.pdf$/);
  if (dxf) console.log(dxf, judge('cad', dxfFacts(fs.readFileSync(path.join(dir, dxf), 'utf8')), w));
  if (pdf) console.log(pdf, judge('pdf', pdfFacts(new Uint8Array(fs.readFileSync(path.join(dir, pdf)))), w));
}
console.log('verify ok');
