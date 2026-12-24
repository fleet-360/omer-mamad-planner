// קטלוג האלמנטים, תוכנית ההצבה האוטומטית ושלבי הריצה — מתוך העיצוב.
import { mirror } from './rules.js';

export const CAT = [
  {t:'vent_in', num:'1', short:'V4-IN', name:'צינור אוורור כניסה 4״', code:'OM-V4-IN', color:'#2F6F4E', shape:'round', dim:'Ø110', specs:['שרוול 4״ לרוחב הקיר','מרכז 150 ס״מ לפחות ועד 250 ס״מ מהריצוף','40–100 ס״מ מקיר ניצב','על קיר אחר מצינור שחרור האוויר, 2 מ׳ לפחות ממנו']},
  {t:'vent_out', num:'2', short:'V4-OUT', name:'צינור אוורור יציאה 4״', code:'OM-V4-OUT', color:'#0B7285', shape:'round', dim:'Ø110', specs:['שרוול 4״ לרוחב הקיר','מרכז 190 ס״מ לפחות מהריצוף','25–100 ס״מ מקיר ניצב','באלכסון לכניסת האוויר בממ״ד של 12 מ״ר ומעלה']},
  {t:'omer', num:'3', short:'OMER', name:'התקן עומר מקורי', code:'OM-UNIT', color:'#2D94CF', shape:'rect', dim:'110/20 · Ø110', specs:['יחידה לשילוב מזגן בממ״ד, כ‑110 ס״מ לאורך הקיר','ציר הצינור 38 ס״מ מתחתית התקרה או ההנמכה, כמו בתוכניות אורנים','ציר הצינור 25 ס״מ לפחות מקיר ניצב','קיר פנימי; על קיר חוץ רק דגם SA-3']},
  {t:'ac8', num:'4', short:'AC-8×2', name:'2 צינורות 8״ מעל הדלת', code:'OM-AC8-D', color:'#6741D9', shape:'round', dim:'2×Ø200', specs:['שני שרוולי 8״, נדרשים במיזוג מיני מרכזי','מעל משקוף הדלת','60 ס״מ בין מרכזי הצינורות','25 ס״מ לפחות מתחתית התקרה למרכז']},
  {t:'sprinkler', num:'5', short:'SPR', name:'מעבר ספרינקלר', code:'OM-SPR', color:'#C2255C', shape:'round', dim:'Ø32', specs:['מעבר לצינור כיבוי','נדרש רק כשסומן בשאלון','המיקום בתוכנית להמחשה; נקבע עם יועץ הבטיחות']},
  {t:'cable', num:'6', short:'CBL', name:'מעבר כבילה חרושתי', code:'OM-CBL', color:'#E8590C', shape:'rect', dim:'120/120', specs:['מעבר כבילה לחשמל ותקשורת','מרכז 220 ס״מ מהריצוף, 25 ס״מ לפחות מתחתית התקרה','על קיר פנימי','25 ס״מ לפחות מקיר ניצב, 40 ס״מ מרכיב אחר']}
];
// Plan coordinates are the 1000×640 viewBox of public/plans/b2-floor5.jpg: plan B2, floor 5 (lot 115),
// PDF rect (450,1390)-(1950,2350) at 1:50, so 1 unit = 1.5 PDF pt ≈ 2.65 cm.
// Inner faces of the two Mamads (369×285 cm), measured on the PDF geometry.
export const MAMADS = { A:{x:794, y:158.9, w:140.5, h:110}, B:{x:47.8, y:158.9, w:142.7, h:110} };
// The same two rooms as the rules see them (cm, concrete faces), read from the drawing's own dimensions:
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
export const STEP_OF = { vent_in:3, vent_out:3, omer:4, ac8:4, sprinkler:5, cable:5 };
export const STEPS = ['קריאת שכבות השרטוט','זיהוי גרעיני ממ״ד','מיקום צינורות אוורור 4״','התקן עומר ומעברי מיזוג 8״','ספרינקלר ומעבר כבילה','בדיקת תקן והנחיות פיקוד העורף'];
export const meta = t => CAT.find(c => c.t === t);
// Oren Skurnik's markup signs, read from the PDF annotations on the plans Oranim sent (Oct 2026):
// 10 of the 12 plans carry his marks. Colors are his, so they stay fixed in every theme.
export const OREN_SIGNS = [
  {k:'unit', name:'מיקום התקן עומר', colors:['#E52237','#38E6FF'], plans:9, draw:'מלבן מלא על הקיר, במקום ההתקן', specs:['בתוכניות 2026: מסגרת סגולה על מילוי כחול','מסגרת כחולה: הצבה מעל הדלת']},
  {k:'axis', name:'ציר צינור עומר', colors:['#E52237'], plans:10, draw:'קו אדום שחוצה את הקיר במרכז הצינור', specs:['ממנו נמדד המרחק לפינה']},
  {k:'arrow', name:'חץ הפניה', colors:['#E52237'], plans:9, draw:'חץ אדום אל ציר הצינור'},
  {k:'note', name:'הנחיית ביצוע', colors:['#E52237'], plans:10, draw:'תיבת טקסט אדום ליד הממ״ד', specs:['מיקום: מרחק מפינת קיר ניצב, חלון או דלת, או מול מרכז קיר בלוק ניצב','H = מינוס 38 ס״מ מתחתית התקרה למרכז הצינור (לפעמים 40 או 50)','הולכת צנרת גז: בחריצת קיר בלוק, אל הנמכת תקרה או בסינר גבס']},
  {k:'vent', name:'צינור 4״ שחרור אוויר', colors:['#BF38C4','#9642FC'], plans:1, draw:'קו סגול שחוצה את הקיר', specs:['ציר בגובה 1.90 מ׳ לפחות מהריצוף']},
  {k:'cable', name:'מעבר כבילה', colors:['#058A1C'], plans:1, draw:'קו ירוק שחוצה את הקיר, עם הגובה', specs:['לדוגמה H = 2.25, או מינוס 25 ס״מ במקום מיזוג']},
  {k:'same', name:'זהה לממ״ד', colors:['#058A1C'], plans:1, draw:'חץ ירוק אל ממ״ד שמסומן כמו הממ״ד הסמוך'}
];
