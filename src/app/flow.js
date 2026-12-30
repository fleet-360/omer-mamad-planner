// The project questionnaire as a decision tree (meeting with Oren, 2026-12-09).
// Pure data: each function returns the blocks a step shows for the current answers.
// OmerApp turns blocks into view objects; Wizard renders them generically.
//
// Block kinds:
//   {kind:'choice', key, title, hint?, help?, options, multi?, value}   answers live in q[key];
//                                                 required + short: no answer is marked in advance (value ''), short = its name among the missing
//   {kind:'fields', title?, hint?, items:[{key, label, kind?, required?, ph?}]}   values live in f[key]
//   {kind:'group',  title, blocks}                                a bordered sub-card (one floor type)
//   {kind:'text',   title, body}                                  a short explanation paragraph
//
// Oren's flow: project type -> building type(s) -> one step per building type, in turn
// (a mixed project picks several and walks each) -> AC -> plans upload.

export const PTYPES = ['חדש', 'תוספת ממ״ד', 'תמ״א 38/1', 'התחדשות עירונית / פינוי בינוי'];
const BUILDS_BY_PTYPE = {
  'חדש': ['מגורים', 'ציבורי', 'מסחרי', 'תעשייתי'],
  'תוספת ממ״ד': ['מגורים', 'ציבורי', 'תעשייתי'],
  'תמ״א 38/1': ['מגורים'],                       // residential only, so the question is not asked
  'התחדשות עירונית / פינוי בינוי': ['מגורים', 'מסחרי'],
};
const PREFIX = { 'מגורים': 'res', 'ציבורי': 'pub', 'מסחרי': 'com', 'תעשייתי': 'ind' };
const MAX_TYPES = 8;

const pick = (q, key, opts) => (opts.includes(q[key]) ? q[key] : opts[0]);
const choice = (q, key, title, options, extra) => ({ kind: 'choice', key, title, options, value: pick(q, key, options), ...extra });
const yesNo = (q, key, title, dflt = 'לא') => ({ kind: 'choice', key, title, options: ['כן', 'לא'], value: ['כן', 'לא'].includes(q[key]) ? q[key] : dflt });
/** Asked with no answer marked in advance: a "no" nobody chose would leave the sprinkler out of the plan unseen. */
const sprinkler = (q, key) => ({ ...yesNo(q, key, 'האם יש ספרינקלר?', ''), required: true, short: 'ספרינקלר', help: 'אם כן, יוצב מעבר ספרינקלר בכל מרחב מוגן בשרטוט. המיקום הסופי נקבע עם יועץ הבטיחות' });
const num = (key, label, extra) => ({ key, label, kind: 'num', ...extra });

export const ptype = q => pick(q, 'ptype', PTYPES);
export const allowedBuilds = q => BUILDS_BY_PTYPE[ptype(q)];
/** The building types chosen, in a fixed order (several = a mixed project). */
export function builds(q) {
  const allowed = allowedBuilds(q);
  if (allowed.length === 1) return allowed;
  const chosen = allowed.filter(b => (q.builds || []).includes(b));
  if (chosen.length > 1 && chosen.includes('תעשייתי')) return chosen.filter(b => b !== 'תעשייתי');
  return chosen.length ? chosen : [allowed[0]];
}
/** Clicking a building type: toggles it; industrial is never combined (Oren 01:28:30: "אין תעשייתי"). */
export function toggleBuild(q, b) {
  const cur = builds(q);
  if (b === 'תעשייתי') return cur.includes(b) ? cur : [b];
  const rest = cur.filter(x => x !== 'תעשייתי');
  return rest.includes(b) ? rest.filter(x => x !== b) : [...rest, b];
}

/** Steps of the characterization: the general one, then one per building type. */
export const buildSteps = q => builds(q).map(b => 'b:' + b);
export const stepTitle = sec => (sec.startsWith('b:') ? 'אפיון · ' + sec.slice(2) : null);

/** Step "אפיון פרויקט": project type, building types, approved plans. */
export function charBlocks(q) {
  const out = [choice(q, 'ptype', 'סוג הפרויקט', PTYPES)];
  const allowed = allowedBuilds(q);
  if (allowed.length > 1)
    out.push({ kind: 'choice', key: 'builds', title: 'סוג הבנייה', hint: 'לפרויקט משולב (מגורים, ציבורי, מסחרי) ניתן לבחור יותר מאחד',
      options: allowed, multi: true, value: builds(q) });
  out.push(yesNo(q, 'approved', 'קיימות תוכניות מיגון מאושרות לפרויקט?'));
  return out;
}

// every kind of protected space may have a wet room (specification for wet rooms 5/2026, 1.8)
const withWet = spaces => spaces.flatMap(s => [s, s + ' רטוב']);
const countLabel = space => (space.startsWith('ממ״ק') ? 'מספר ממ״קים בקומה' : space.startsWith('ממ״מ') ? 'מספר ממ״מים בקומה' : 'מספר דירות בקומה');

/** Number of floor types, then per type: floors, shelter type, count per floor, sprinkler. */
function floorTypes(q, f, p, spaces, perFloorLabel) {
  const n = Math.max(1, Math.min(MAX_TYPES, parseInt(f[p + 'types'], 10) || 1));
  spaces = withWet(spaces);
  const out = [{ kind: 'fields', items: [num(p + 'types', 'מספר טיפוסי קומות', { ph: '1' })],
    hint: 'קומה טיפוסית = קומות זהות. לכל טיפוס יועלה שרטוט משלו.' }];
  for (let i = 0; i < n; i++) {
    const k = p + 't' + i, space = pick(q, k + 'space', spaces), blocks = [];
    // order per Oren (01:19:16): shelter type, count per floor, then floors of this type
    blocks.push(choice(q, k + 'space', 'סוג מרחב מוגן', spaces));
    blocks.push({ kind: 'fields', items: [num(k + 'count', perFloorLabel || countLabel(space)), num(k + 'floors', 'מספר קומות מטיפוס זה', { ph: '1' })] });
    blocks.push(sprinkler(q, k + 'spr'));
    out.push({ kind: 'group', title: 'טיפוס ' + (i + 1), blocks });
  }
  return out;
}

/** One building type's step. */
export function buildBlocks(build, q, f) {
  const p = PREFIX[build], pt = ptype(q);
  const isAdd = pt === 'תוספת ממ״ד', isTama = pt === 'תמ״א 38/1', isRenew = pt.startsWith('התחדשות');
  if (isTama) return floorTypes(q, f, p, ['ממ״ד'], 'מספר ממ״דים בקומה');

  if (build === 'מגורים' && isAdd) {
    const to = pick(q, p + 'addTo', ['צמוד קרקע פרטי', 'צמוד קרקע שכונה', 'תמ״א 38/1']);
    const space = pick(q, p + 'space', ['ממ״ד', 'ממ״ד רטוב']);
    const out = [choice(q, p + 'addTo', 'תוספת ממ״ד ל־', ['צמוד קרקע פרטי', 'צמוד קרקע שכונה', 'תמ״א 38/1']),
      choice(q, p + 'space', 'סוג הממ״ד', ['ממ״ד', 'ממ״ד רטוב'])];
    if (to !== 'צמוד קרקע פרטי') out.push({ kind: 'fields', items: [num(p + 'units', to === 'צמוד קרקע שכונה' ? 'מספר יחידות (בתים)' : 'מספר ממ״דים להוספה')] });
    out.push(sprinkler(q, p + 'spr'));
    return out;
  }
  if (build === 'מגורים') {
    const subs = isRenew ? ['בנייה רוויה', 'מגדלים'] : ['צמודי קרקע', 'בנייה רוויה', 'מגדלים'];
    const sub = pick(q, p + 'sub', subs), out = [choice(q, p + 'sub', 'סוג המגורים', subs)];
    if (sub === 'צמודי קרקע') {
      const land = pick(q, p + 'land', ['פרטי', 'שכונה']), space = pick(q, p + 'space', ['ממ״ד', 'ממ״ד רטוב']);
      out.push(choice(q, p + 'land', 'צמודי קרקע', ['פרטי', 'שכונה']), choice(q, p + 'space', 'סוג הממ״ד', ['ממ״ד', 'ממ״ד רטוב']));
      if (land === 'שכונה') out.push({ kind: 'fields', items: [num(p + 'units', 'מספר יחידות (בתים)'), num(p + 'houseTypes', 'מספר טיפוסי בתים')] });
      out.push(sprinkler(q, p + 'spr'));
      return out;
    }
    out.push(...floorTypes(q, f, p, ['ממ״ד', 'ממ״ק']));
    if (sub === 'מגדלים') {
      out.push(yesNo(q, p + 'tech', 'קומה טכנית', 'כן'));
      if (q[p + 'tech'] !== 'לא') out.push({ kind: 'fields', items: [num(p + 'techN', 'מספר קומות טכניות')] });
    }
    return out;
  }
  if (build === 'ציבורי') {
    const subs = isAdd ? ['גן ילדים', 'בית ספר'] : ['גן ילדים', 'בית ספר', 'משרדים', 'אחר'];
    const sub = pick(q, p + 'sub', subs), out = [choice(q, p + 'sub', 'סוג המבנה', subs)];
    if (sub === 'אחר') out.push({ kind: 'fields', items: [{ key: p + 'other', label: 'פירוט (מקווה, אולם…)' }] });
    const spaces = isAdd ? ['ממ״ד', 'ממ״מ'] : sub === 'משרדים' ? ['ממ״ק'] : ['ממ״מ'];
    return [...out, ...floorTypes(q, f, p, spaces)];
  }
  // commercial / industrial: institutional shelters; an industrial addition may also be an apartment-type one
  return floorTypes(q, f, p, build === 'תעשייתי' && isAdd ? ['ממ״ד', 'ממ״מ'] : ['ממ״מ']);
}

// The architect often does not decide the HVAC method: the HVAC consultant does. "Not yet" is an answer, not a gap.
export const HVAC_TBD = 'ייקבע על ידי יועץ המיזוג';
export const HVAC_METHODS = ['מיני מרכזי', 'מיני מרכזי + עילי בממ״ד', 'עילי לכל החדרים', 'מזגן בודד', HVAC_TBD];

/** Where the AC engines sit (the gas / AC feed), from the residential types chosen. */
function motorPlaces(q) {
  const all = ['מסתור כביסה', 'קומה טכנית', 'גג המבנה', 'קרקע'];
  if (!builds(q).every(b => b === 'מגורים')) return all;
  const pt = ptype(q);
  if (pt === 'תוספת ממ״ד') return ['גג המבנה', 'קרקע', 'מסתור כביסה'];
  const sub = pick(q, 'res' + 'sub', pt.startsWith('התחדשות') ? ['בנייה רוויה', 'מגדלים'] : ['צמודי קרקע', 'בנייה רוויה', 'מגדלים']);
  if (pt === 'תמ״א 38/1' || sub === 'בנייה רוויה') return ['מסתור כביסה', 'גג המבנה'];
  if (sub === 'מגדלים') return ['קומה טכנית', 'מסתור כביסה'];
  return ['גג המבנה', 'קרקע'];
}

/** Step "מיזוג". */
export function hvacBlocks(q) {
  const tower = builds(q).includes('מגורים') && q.ressub === 'מגדלים' && ptype(q) !== 'תוספת ממ״ד';
  const out = [
    choice(q, 'hvac', 'שיטת מיזוג', HVAC_METHODS),
    choice(q, 'acTech', 'טכנולוגיה', ['VRF', 'אינוורטר', 'מולטי אינוורטר', 'צ׳ילר'],
      tower ? { hint: 'במגדל: VRF עילי, VRF מיני מרכזי או צ׳ילרים' } : {}),
    choice(q, 'unit', 'יחידת מיזוג קירית או תקרתית', ['קירית', 'תקרתית']),
    { kind: 'fields', items: [num('unitW', 'רוחב יחידת המיזוג (ס״מ)'), num('unitH', 'גובה יחידת המיזוג (ס״מ)')] },
    { kind: 'fields', hint: 'לפריסות הקירות. בלי ערך משורטט 30 ו‑90 ומסומן כהנחה',
      items: [num('omerH', 'גובה גוף התקן העומר (ס״מ)', { ph: '30' }), num('sill', 'גובה אדן החלון בממ״ד (ס״מ)', { ph: '90' })] },
    { kind: 'fields', items: [num('ceilBottom', 'גובה תחתית תקרת בטון (ס״מ)', { required: true, ph: '260' }),
      num('floorCeil', 'גובה פני ריצוף עד תחתית תקרת בטון (ס״מ)', { required: true, ph: '12' })] },
    { ...yesNo(q, 'lowIn', 'האם קיימת הנמכת תקרה בממ״ד / ממ״מ / ממ״ק?'), hint: 'אם כן, יש לציין את גובה ההנמכה' },
  ];
  if (q.lowIn === 'כן') out.push({ kind: 'fields', items: [num('lowInH', 'גובה הנמכת התקרה בממ״ד / ממ״מ / ממ״ק (ס״מ)', { required: true })] });
  out.push({ ...yesNo(q, 'lowOut', 'האם קיימת הנמכת תקרה חיצונית?'), hint: 'אם כן, יש לציין את גובה ההנמכה' });
  if (q.lowOut === 'כן') out.push({ kind: 'fields', items: [num('lowOutH', 'גובה הנמכת התקרה החיצונית (ס״מ)', { required: true })] });
  const places = motorPlaces(q);
  out.push(choice(q, 'motor', 'מיקום מנועי המיזוג (מקור הזנת גז מזגן)', places));
  return out;
}

const CONSULTANTS = ['יועץ מיגון', 'יועץ אינסטלציה', 'יועץ מיזוג'];
// An office's contact card (Oren's review notes, 2026-12-16): office, handling contact, mobile, landline, email.
const officeFields = (p, officeLabel = 'שם המשרד') => [{ key: p + 'Office', label: officeLabel }, { key: p + 'Name', label: 'איש קשר מטפל' },
  { key: p + 'Phone', label: 'טלפון נייד', kind: 'phone' }, { key: p + 'Landline', label: 'טלפון משרד', kind: 'phone' },
  { key: p + 'Email', label: 'דוא״ל', kind: 'email' }];
/** Step "יועצים": optional consultants (Oren: alongside the contractor), each with full office details. */
export const prosBlocks = () => CONSULTANTS.map((title, i) => ({ kind: 'group', title, blocks: [
  { kind: 'fields', items: officeFields('cons' + i) }] }));

/** Step "חברת פיקוח", shown once "יש" is chosen (Oren, 2026-12-22): the company, then its contact person. */
export const supBlocks = () => [
  { kind: 'group', title: 'פרטי החברה', blocks: [{ kind: 'fields', items: [{ key: 'supCompany', label: 'שם חברה' }] }] },
  { kind: 'group', title: 'איש קשר מטפל', blocks: [{ kind: 'fields', items: [
    { key: 'supName', label: 'שם' }, { key: 'supPhone', label: 'טלפון נייד', kind: 'phone' },
    { key: 'supLandline', label: 'טלפון קווי', kind: 'phone' }, { key: 'supEmail', label: 'דוא״ל', kind: 'email' }] }] },
];

/** Landing step "כניסה למערכת" (Oren, 2026-12-16 and 2026-12-22): what the system does, the contact person, the
 * architects' office. The contact person is first: every required field is there (Ronen, 2026-12-30). */
export const INTRO_TEXT = [
  'מערכת אוטומטית לתכנון ממ״ד ומפרטיו, המותאמת לשילוב התקן עומר (עומר מקורי) ושאר הרכיבים (צינורות אוורור, מעברי כבילה, מעבר צנרת מזגן חרושתי, ספרינקלר וכד׳).',
  'יש להעלות תוכנית מבנה וממ״ד ללא רכיבי ממ״ד. המערכת בודקת את תוכנית המבנה / הקומה ומשלבת את כלל רכיבי הממ״ד בהתאם להנחיות פיקוד העורף, כולל התקן עומר במקרה של מזגנים עיליים או תקרתיים בממ״ד.',
  'יש למלא שאלון טכני קצר, שלאחריו המערכת תפיק קובץ הגשה מדויק.',
  'זמן ודיוק שווים כסף: המערכת חוסכת זמן עבודה יקר ומונעת טעויות תכנון והגשות מחודשות.',
].join('\n');
export const introBlocks = () => [
  { kind: 'text', title: 'על המערכת', body: INTRO_TEXT },
  { kind: 'group', title: 'איש קשר מטפל', blocks: [{ kind: 'fields', items: [
    { key: 'uFirst', label: 'שם', required: true }, { key: 'uLast', label: 'שם משפחה', required: true },
    { key: 'uMobile', label: 'טלפון נייד', kind: 'phone', required: true }, { key: 'uPhone', label: 'טלפון קווי', kind: 'phone' },
    num('uExt', 'שלוחה'), { key: 'uEmail', label: 'דוא״ל', kind: 'email', required: true }] }] },
  { kind: 'group', title: 'פרטי משרד האדריכלים', blocks: [{ kind: 'fields', items: [
    { key: 'archOffice', label: 'שם המשרד' }, { key: 'archAddr', label: 'כתובת' },
    { key: 'archLandline', label: 'טלפון משרד', kind: 'phone' }, { key: 'archEmail', label: 'דוא״ל', kind: 'email' }] }] },
];

/** Plans to upload: one per floor type (or one per house type / one for an addition). */
export function plansNeeded(q, f) {
  let n = 0;
  for (const b of builds(q)) {
    const p = PREFIX[b], types = buildBlocks(b, q, f).filter(x => x.kind === 'group').length;
    n += types || Math.max(1, parseInt(f[p + 'houseTypes'], 10) || 1);
  }
  return n;
}

/** The protected space the questionnaire gives each plan, in upload order (as plansNeeded counts them); null when not asked. */
export const spacesByPlan = (q, f) => byPlan(q, f, /space$/);
/** Whether the questionnaire says there is a sprinkler ('כן' / 'לא', null = not answered), in the same order. */
export const sprinklersByPlan = (q, f) => byPlan(q, f, /spr$/);
function byPlan(q, f, key) {
  const out = [];
  for (const b of builds(q)) {
    const blocks = buildBlocks(b, q, f), groups = blocks.filter(x => x.kind === 'group'), answer = list => (list.find(x => x.kind === 'choice' && key.test(x.key)) || {}).value || null;
    if (groups.length) for (const g of groups) out.push(answer(g.blocks));
    else for (let i = Math.max(1, parseInt(f[PREFIX[b] + 'houseTypes'], 10) || 1); i > 0; i--) out.push(answer(blocks)); // one answer for every house type
  }
  return out;
}

/** Summary rows [label, value] of a block list, in order. */
export function summarize(blocks, f) {
  const rows = [];
  for (const b of blocks) {
    if (b.kind === 'choice') rows.push([b.title, Array.isArray(b.value) ? b.value.join(' + ') : b.value]);
    else if (b.kind === 'fields') b.items.forEach(x => rows.push([x.label, f[x.key]]));
    else if (b.kind === 'text') continue;
    else if (b.kind === 'group') summarize(b.blocks, f).forEach(([l, v]) => rows.push([b.title + ' · ' + l, v]));
  }
  return rows;
}
