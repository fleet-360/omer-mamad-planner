// קטלוג האלמנטים, תוכנית ההצבה האוטומטית ושלבי הריצה — מתוך העיצוב.
import { mirror, pipeOf, isVent, rulesFor, KINDS } from './rules.js';

// Colours as Oren marks them on his plans: air pipes purple, cable passage green, the Omer unit blue (its pipe is red there;
// here red means a fault and orange a point to check, so no element has them). In and out share a colour: the arrow and the note tell them apart.
export const CAT = [
  {t:'vent_in', num:'1', short:'V4-IN', name:'צינור אוורור כניסה 4״', code:'OM-V4-IN', color:'#A02DB0', shape:'round', dim:'Ø110', specs:['שרוול 4״ לרוחב הקיר','מרכז 150 ס״מ לפחות ועד 250 ס״מ מהריצוף','40–100 ס״מ מקיר ניצב','על קיר אחר מצינור שחרור האוויר, 2 מ׳ לפחות ממנו']},
  {t:'vent_out', num:'2', short:'V4-OUT', name:'צינור אוורור יציאה 4״', code:'OM-V4-OUT', color:'#A02DB0', shape:'round', dim:'Ø110', specs:['שרוול 4״ לרוחב הקיר','מרכז 190 ס״מ לפחות מהריצוף','25–100 ס״מ מקיר ניצב','באלכסון לכניסת האוויר בממ״ד של 12 מ״ר ומעלה']},
  {t:'omer', num:'3', short:'OMER', name:'התקן עומר מקורי', code:'OM-UNIT', color:'#2D94CF', shape:'rect', dim:'90/20 · Ø110', specs:['יחידה לשילוב מזגן בממ״ד, כ‑90 ס״מ לאורך הקיר','ציר הצינור 38 ס״מ מתחתית התקרה או ההנמכה, כמו בתוכניות אורנים','ציר הצינור 25 ס״מ לפחות מקיר ניצב','קיר פנימי; על קיר חוץ רק דגם SA-3']},
  {t:'ac8', num:'4', short:'AC-8×2', name:'2 צינורות 8״', code:'OM-AC8-D', color:'#8A5A2B', shape:'round', dim:'2×Ø200', specs:['שני שרוולי 8״, נדרשים במיזוג מיני מרכזי','מעל משקוף הדלת','60 ס״מ בין מרכזי הצינורות','25 ס״מ לפחות מתחתית התקרה למרכז']},
  {t:'sprinkler', num:'5', short:'SPR', name:'מעבר ספרינקלר', code:'OM-SPR', color:'#C2255C', shape:'round', dim:'Ø32', specs:['מעבר לצינור כיבוי','נדרש רק כשסומן בשאלון','גובה המעבר בקיר: מרכז 25 ס״מ מתחתית התקרה','המיקום בתוכנית להמחשה; נקבע עם יועץ הבטיחות']},
  {t:'cable', num:'6', short:'CBL', name:'מעבר כבילה חרושתי', code:'OM-CBL', color:'#0B7A28', shape:'rect', dim:'120/120', specs:['מעבר כבילה לחשמל ותקשורת','מרכז 220 ס״מ מהריצוף, 25 ס״מ לפחות מתחתית התקרה','על קיר פנימי','25 ס״מ לפחות מקיר ניצב, 40 ס״מ מרכיב אחר']},
  // optional: never placed by the automatic plan. No source read so far gives its height, so none is written
  {t:'acpass', num:'7', short:'AC-4', name:'מעבר צנרת מזגן חרושתי', code:'OM-AC4', color:'#0C5A8A', shape:'round', dim:'Ø110', optional:true, specs:['לא חובה: במקום התקן עומר או בנוסף אליו','חרושתי = מיוצר במפעל ומגיע מוכן ליציקה בקיר, ולא קידוח או שרוול שמכינים באתר','צינור 4״ עם אטם מודולרי חרושתי, למיזוג מפוצל','גובה: מרכז 25 ס״מ מתחתית התקרה','25 ס״מ לפחות מקיר ניצב, 40 ס״מ מרכיב אחר']}
];
// Two mirrored ממ״דים, typed by hand: the self-checks hold the rules against them. Not on any screen.
// Units of the first 1000×640 sample picture, PDF rect (450,1390)-(1950,2350) at 1:50: 1 unit = 1.5 PDF pt ≈ 2.65 cm.
// As the rules see them (cm, concrete faces), read from the drawing's own dimensions:
// door 70 wide, 18 from the corner; window 100 wide, 53 from the corner, with its sliding-shutter pocket.
// The laundry screen behind the first 69 cm of the inner side wall counts as outside.
const ROOM_A = { x0:791.9, y0:158.9, k:2.65, w:380, d:296, area:10.5, walls:{
  N:{ ext:[[0,380]], behind:[[132,142]] },
  E:{ ext:[[0,296]], openings:[{type:'pocket', from:43, to:143, top:210},{type:'window', from:143, to:243, top:210}] },
  S:{ openings:[{type:'door', from:19, to:89, top:200}], behind:[[107,118]] },
  W:{ ext:[[0,69]], leaf:[221,296], behind:[[57,68],[165,186]] } // behind = walls meeting it from the other side (engine/rooms.py)
} };
export const ROOMS = { A:ROOM_A, B:mirror(ROOM_A, {x0:47.9}) };
// Omer: where Oren Skurnik marked it on this plan (facing the centre of the perpendicular block wall). Not placed on
// the canvas: proposeOmer chooses, and rules.check.js holds its first choice against this mark.
// Sprinkler: illustration only. All the rest is computed by rules.js.
export const MARKS = [
  {t:'omer', apt:'A', x:791.9, y:226},{t:'omer', apt:'B', x:191.3, y:226},
  {t:'sprinkler', apt:'A', x:863, y:205},{t:'sprinkler', apt:'B', x:120, y:205}
];
export const STEP_OF = { vent_in:3, vent_out:3, omer:4, ac8:4, sprinkler:5, cable:5, acpass:4 };
export const STEPS = ['קריאת שכבות השרטוט','זיהוי גרעיני ממ״ד','מיקום צינורות אוורור 4״','התקן עומר ומעברי מיזוג 8״','ספרינקלר ומעבר כבילה','בדיקת תקן והנחיות פיקוד העורף'];
/** One element of the catalog. In a ממ״ק / ממ״מ the air pipes have their own size (room.pipe) and distances. */
export const meta = (t, room) => {
  const c = CAT.find(x => x.t === t);
  if (!c || !isVent(t) || !room || !room.kind || KINDS[room.kind].startsWith('ממ״ד')) return c;
  const K = rulesFor(room), big = pipeOf(room) === 8, size = s => (big ? s.replace('4״', '8״') : s), [near, far] = K.corner[t];
  return { ...c, name: size(c.name), code: big ? c.code.replace('V4', 'V8') : c.code, dim: big ? 'Ø200' : c.dim,
    specs: [size(c.specs[0]), `מרכז ${K.minHeight[t]} ס״מ לפחות${t === 'vent_in' ? ` ועד ${K.ventInMaxHeight} ס״מ` : ''} מהריצוף`, `${near}–${far} ס״מ מקיר ניצב`, c.specs[3].replace('בממ״ד של', 'במרחב של')] };
};
