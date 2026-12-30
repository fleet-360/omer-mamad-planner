// One order of Omer devices for several drawings, laid out as Oren's own control table ("טבלת שליטה- התקני עומר"):
// a row per device, and how many of each version. Written as a plain .xlsx, with no library. Pure functions, no React.
// Self-check: node src/app/order.check.js
import { countDevices, DEVICES } from './rules.js';
import { zipBytes } from './zip.js';

/** The floors a drawing stands for, as typed: "קרקע, 1-7, 9" -> ['קרקע', '1', ... '7', '9']. Nothing typed = one floor, not named. */
export function floorsOf(text) {
  const out = String(text || '').split(',').map((t) => t.trim()).filter(Boolean).flatMap((t) => {
    const m = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(t);
    if (!m) return [t];
    const [a, b] = [+m[1], +m[2]].sort((x, y) => x - y);
    return Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
  });
  return out.length ? [...new Set(out)] : [''];
}

/** plans = [{name, building, floors (as typed), devices: [{room, dev}]}] -> a row per device, on every floor */
export const orderRows = (plans) => plans.flatMap((p) => floorsOf(p.floors).flatMap((floor) => p.devices.map((d) => ({ building: p.building || '', floor, room: d.room, dev: d.dev, plan: p.name }))));

const HEAD = ['בניין', 'קומה', 'דירה', 'סוג דירה', 'סוג התקן', 'סטטוס ביצוע', 'הערות'];
const esc = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/', MAIN = NS + 'spreadsheetml/2006/main', REL = NS + 'officeDocument/2006/relationships', PKG = NS + 'package/2006/';

/** rows = orderRows(...) -> Uint8Array of the workbook. The counts are formulas: they follow a version changed by hand. */
export function orderXlsx(rows, { title = '', date = new Date() } = {}) {
  const count = countDevices(rows.map((r) => r.dev)), first = 5, last = first + rows.length - 1;
  // s = a style of `styles` below: 0 plain, 1 title, 2 heading, 3 cell with a frame, 4 total, 5 note
  const text = (at, v, s = 3) => (v === '' ? `<c r="${at}" s="${s}"/>` : /^\d{1,6}$/.test(v) && (v === '0' || v[0] !== '0') ? `<c r="${at}" s="${s}"><v>${v}</v></c>` : `<c r="${at}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`);
  const formula = (at, f, v) => `<c r="${at}" s="4"><f>${esc(f)}</f><v>${v}</v></c>`;
  const row = (n, cells, tall) => `<row r="${n}"${tall ? ` ht="${tall}" customHeight="1"` : ''}>${cells.join('')}</row>`;
  const range = `$E$${first}:$E$${Math.max(first, last)}`, sums = [['L', 'I'], ['R', 'J'], ['S', 'K'], ['-', 'L']];
  const day = [date.getDate(), date.getMonth() + 1, date.getFullYear()].map((n) => String(n).padStart(2, '0')).join('.');
  const legend = 'מקרא: ' + Object.entries(DEVICES).map(([d, t]) => `${t} = ${d}`).join(' · ') + ' · טרם נקבע = - · במבט מבחוץ';
  const body = [
    row(1, [text('A1', 'טבלת שליטה - התקני עומר' + (title ? ' · ' + title : ''), 1), text('I1', 'כמויות התקנים לפי סוגים', 1)], 24),
    row(2, [text('A2', legend, 5), ...sums.map(([d, c]) => text(c + 2, d, 2)), text('M2', 'סה״כ', 2), text('O2', 'תאריך עדכון', 2)]),
    row(3, [...sums.map(([d, c]) => formula(c + 3, `COUNTIF(${range},"${d}")`, d === '-' ? count.open : count[d])), formula('M3', 'SUM(I3:L3)', count.all), text('O3', day)]),
    row(4, HEAD.map((h, i) => text('ABCDEFG'[i] + 4, h, 2))),
    ...rows.map((r, i) => row(first + i, [r.building, r.floor, r.room, '', r.dev || '-', '', r.plan].map((v, j) => text('ABCDEFG'[j] + (first + i), v)))),
  ].join('');
  const sheet = `${XML}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${[10, 10, 16, 12, 12, 14, 34, 4, 8, 8, 8, 8, 8, 4, 14].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${body}</sheetData>${rows.length ? `<autoFilter ref="A4:G${last}"/>` : ''}<mergeCells count="1"><mergeCell ref="A2:G2"/></mergeCells><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  const font = (size, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><name val="Arial"/></font>`, side = (n) => `<${n} style="thin"><color rgb="FFBFBDB5"/></${n}>`;
  const xf = (f, fill, border, center) => `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${center ? ' horizontal="center"' : ' horizontal="right" readingOrder="2"'}/></xf>`;
  const styles = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="3">${font(11)}${font(14, true)}${font(11, true)}</fonts>`
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9EDFD"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">${xf(0, 0, 0)}${xf(1, 0, 0)}${xf(2, 2, 1, true)}${xf(0, 0, 1, true)}${xf(2, 0, 1, true)}${xf(0, 0, 0)}</cellXfs></styleSheet>`;
  const rel = (id, type, to) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${to}"/>`, rels = (list) => `${XML}<Relationships xmlns="${PKG}relationships">${list}</Relationships>`;
  const type = (part, t) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${t}+xml"/>`;
  const filter = rows.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'התקני עומר'!$A$4:$G$${last}</definedName></definedNames>` : '';
  const enc = new TextEncoder();
  return zipBytes([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PKG}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type('/xl/workbook.xml', 'sheet.main')}${type('/xl/worksheets/sheet1.xml', 'worksheet')}${type('/xl/styles.xml', 'styles')}</Types>`],
    ['_rels/.rels', rels(rel('rId1', 'officeDocument', 'xl/workbook.xml'))],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="התקני עומר" sheetId="1" r:id="rId1"/></sheets>${filter}</workbook>`],
    ['xl/_rels/workbook.xml.rels', rels(rel('rId1', 'worksheet', 'worksheets/sheet1.xml') + rel('rId2', 'styles', 'styles.xml'))],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/styles.xml', styles],
  ].map(([name, t]) => ({ name, bytes: enc.encode(t) })), date);
}
