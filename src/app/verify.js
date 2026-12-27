// What a produced file really holds, read back from its own bytes in the browser, and whether that is what was asked
// for: every element's label on its OMER layer, a print sheet per ממ״ד, nothing but OMER in the XREF, a PDF page per ממ״ד.
// A DWG is read back as DXF by the server (ODA, /api/exports/read-dwg). Pure functions. Self-check: node src/app/verify.check.js

/** DXF text -> {layers: [names], labels: {layer: MTEXT count in model space}, omer: model-space entities on OMER layers,
 *  foreign: the other model-space entities, layouts: [names other than Model]} */
export function dxfFacts(text, prefix = 'OMER-') {
  const P = String(prefix).toUpperCase(), ours = l => /^OMER/i.test(l) || String(l).toUpperCase().startsWith(P);
  const lines = text.split(/\r?\n/), layers = new Set(), labels = {}, layouts = [];
  let section = '', ent = null, obj = null, omer = 0, foreign = 0;
  const done = () => {
    if (ent && !ent.paper && ent.type !== 'ENDSEC') {
      if (ours(ent.layer)) { omer++; if (ent.type === 'MTEXT') labels[ent.layer] = (labels[ent.layer] || 0) + 1; }
      else foreign++;
    }
    ent = null;
  };
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim(), val = lines[i + 1].trim();
    if (code === '0' && val === 'SECTION') { done(); section = ''; continue; }
    if (code === '2' && !section) { section = val; continue; }
    if (code === '0' && val === 'ENDSEC') { done(); section = ''; obj = null; continue; }
    if (section === 'TABLES') {
      if (code === '0') obj = val === 'LAYER' ? 'layer' : null; // an entry of the LAYER table; its name follows as code 2
      else if (obj === 'layer' && code === '2') { layers.add(val); obj = null; }
    } else if (section === 'ENTITIES') {
      if (code === '0') { done(); ent = { type: val, layer: '', paper: false }; }
      else if (ent && code === '8') ent.layer = val;
      else if (ent && code === '67') ent.paper = val === '1';
    } else if (section === 'OBJECTS') {
      if (code === '0') obj = val === 'LAYOUT' ? { sub: '' } : null;
      else if (obj && code === '100') obj.sub = val;
      else if (obj && code === '1' && obj.sub === 'AcDbLayout') { if (val !== 'Model') layouts.push(val); obj = null; }
    }
  }
  done();
  return { layers: [...layers], labels, omer, foreign, layouts };
}

/** PDF bytes -> {pages, sizes: ['1191x842', ...]}; pages = null when they are packed where a plain read cannot count them */
export function pdfFacts(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 65536) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 65536));
  const pages = (s.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length;
  const sizes = [...new Set((s.match(/\/MediaBox\s*\[[^\]]*\]/g) || []).map(m => m.replace(/[^\d. ]/g, ' ').trim().split(/\s+/).slice(2, 4).map(n => Math.round(+n)).join('x')))];
  return { pages: pages || (/\/ObjStm/.test(s) ? null : 0), sizes };
}

const LAYER = (code, prefix = 'OMER-') => String(code || '').replace(/^OM-/, prefix);

/**
 * Whether a file holds what it should. kind: 'cad' | 'xref' | 'pdf'; want = {elements: [{code, name}], rooms: [names]}
 * -> {info: short line of what was found, problems: [what is missing or wrong]}
 */
export function judge(kind, facts, want) {
  const problems = [], els = want.elements || [], rooms = want.rooms || [];
  if (kind === 'pdf') {
    const need = rooms.length * (want.elev ? 2 : 1) + 1;
    if (facts.pages == null) return { info: 'לא ניתן לספור את העמודים בקובץ', problems: [] };
    if (facts.pages !== need) problems.push(`${facts.pages} עמודים, צפויים ${need}: ריכוז ועמוד לכל ממ״ד` + (want.elev ? ' ועמוד פריסות לכל ממ״ד' : ''));
    const a3 = facts.sizes.length && facts.sizes.every(z => z === '1191x842' || z === '842x1191');
    return { info: `${facts.pages} עמודים` + (a3 ? ' · A3' : ''), problems };
  }
  // every element writes one label (MTEXT) on its own layer
  const byCode = {};
  els.forEach(e => { byCode[e.code] = byCode[e.code] || { n: 0, name: e.name }; byCode[e.code].n++; });
  let found = 0;
  Object.entries(byCode).forEach(([code, { n, name }]) => {
    const want1 = LAYER(code, want.prefix).toUpperCase(), got = Object.entries(facts.labels).filter(([l]) => l.toUpperCase() === want1).reduce((n, [, c]) => n + c, 0);
    found += Math.min(got, n);
    if (got < n) problems.push(`${name || code}: ${got} מתוך ${n} בשרטוט`);
  });
  const P = String(want.prefix || 'OMER-').toUpperCase(), omerLayers = facts.layers.filter(l => /^OMER/i.test(l) || l.toUpperCase().startsWith(P)).length;
  let info = `${found} מתוך ${els.length} רכיבים · ${omerLayers} שכבות OMER`;
  if (kind === 'xref') {
    if (facts.foreign) problems.push(`${facts.foreign} ישויות שאינן של עומר: הקובץ צריך להכיל רק את שכבות עומר`);
    info += facts.foreign ? '' : ' · רק שכבות עומר';
  } else if (rooms.length) {
    const sheets = ['OMER כללי', ...rooms.map(r => 'OMER ' + r), ...(want.elev ? rooms.map(r => 'OMER פריסות ' + r) : [])];
    const norm = s => s.replace(/[\u05F4"<>/\\:;?*|,=`]/g, ' ').replace(/\s+/g, ' ').trim(); // as api/cadsheets.py BAD_NAME, and ״
    const have = new Set(facts.layouts.map(norm)), missing = sheets.filter(s => !have.has(norm(s)));
    if (missing.length) problems.push('חסרים גיליונות: ' + missing.join(', '));
    info += ` · ${sheets.length - missing.length} גיליונות`;
  }
  return { info, problems };
}
