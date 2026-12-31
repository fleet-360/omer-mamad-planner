// Placement rules for protected spaces, and the automatic proposal. room.kind: 'mamad' (regular / dry ממ״ד, the default),
// 'mamak' (ממ״ק), 'mamam' (ממ״מ), and the same three with a toilet or shower inside: 'wet' (ממ״ד), 'mamak_wet',
// 'mamam_wet'; see rulesFor and KINDS.
// Pure functions, no React. Self-check: node src/app/rules.check.js
//
// Source: Home Front Command architecture guide, Sept 2024: table 4 (distances), 5.1, 5.2, 6.1, 6.3.
// Everything is in cm. A wall position `s` runs along the concrete inner face: N and S from the west corner,
// W and E from the north corner. Heights are to the element's centre, from the finished floor.
// The architect's own dimensions on plan B2 are taken from the concrete face, not from the plaster.

import { stretches, stretchAt, sideAt, depthAt, pointAt } from './shape.js';
export const RULES = {
  corner: { vent_in: [40, 100], vent_out: [25, 100], cable: [25, Infinity], ac8: [25, Infinity], omer: [25, Infinity], acpass: [25, Infinity] },
  minHeight: { vent_in: 150, vent_out: 190 },
  ceilingGap: 25,               // centre to the underside of the ceiling
  ventInMaxHeight: 250,         // engineering branch guideline, update 1, Sept 2025
  opening: { door: 25, pocket: 25, window: 35 }, // beside the opening, and above it
  between: 40, between8: 60,    // centre to centre; 60 between two 8" pipes
  inOut: 200, diagonalFrom: 12, // cm; m²
  omerWarn: 20,                 // regulation 214(a)(5): 15 cm from the sleeve's edge, about 20 to the axis of the Ø110 sleeve;
                                // the guide asks 25 to the axis. 20-24 warns with both sources, under 20 blocks
  // The unit is 90 long: from 3 cm before its pipe to 87 after it (Oren's plan detail, and the rectangles on his plans).
  omerUnit: 87, omerBefore: 3,
  omerBody: 115,                // pipe to the corner on its right, with the unit in between (his notes: mostly 1.00-1.30 m)
  omerFar: 130,                 // pipe to the corner on its left: 1.15-1.55 m on his plans
  omerJamb: 6,                  // right of the door's left jamb, the unit over the door ("5 cm right of the jamb", seen from inside)
  sleeve: { vent_in: 11, vent_out: 11, omer: 11, cable: 12, ac8: 20, acpass: 11, sprinkler: 3 }, // cm across, from catalog.js dim
  omerDrop: 38,                 // Oren's usual H: 38 cm under the ceiling (88 of his 141 notes with a height; 40 in 46). One Omer's own: el.drop
  omerFoot: 17, omerFloor: 200, // the device ends 17 under its pipe (its section), and stands 200 above the floor at least (an architect's Omer
                                // detail, "by the consultant's dimensions"): a warning until Oren confirms it
  unitFoot: 11,                 // the AC unit ends 49 under the ceiling (the same section): 11 under a pipe that is 38 under it
  omerDrops: [30, 60],          // what the architect may set for one Omer
  snap: 40, onWall: 6,
};
export const DEFAULT_CEILING = 250;
const PREFERRED_HEIGHT = { vent_in: 150, vent_out: 190, cable: 220 };
/** The kinds of protected space the architect picks for each room (src/screens/Rooms.jsx). */
export const KINDS = { mamad: 'ממ״ד', wet: 'ממ״ד רטוב', mamak: 'ממ״ק', mamak_wet: 'ממ״ק רטוב', mamam: 'ממ״מ', mamam_wet: 'ממ״מ רטוב' };
const isWet = room => /wet$/.test((room && room.kind) || '');
/** The kind without its wet room: the numbers for the pipes are the same with one. */
const baseKind = room => { const k = (room && room.kind) || 'mamad'; return k === 'wet' ? 'mamad' : k.replace('_wet', ''); };
// ממ״ק: civil defence regulation 187. ממ״מ: 253א–ב, 254. Both: the guide, 6.1.2 (read 24-12, scratchpad rules-by-room.md).
// Where the regulations and the guide differ (air in from a door: 45 / 25) the guide is kept and the question is open.
const SHARED_SPACE = {
  corner: { ...RULES.corner, vent_in: [45, 150], vent_out: [35, 135] }, minHeight: { vent_in: 190, vent_out: 215 },
  ceilingGap: 35, between: 60, preferred: { vent_in: 190, vent_out: 215, cable: 220 },
  perArea: { vent_in: 40, vent_out: 20 }, // one air inlet for every 40 m², one outlet for every 20 m²
};
/** The numbers for one room, by its kind. A wet room keeps the numbers of its kind and adds its own checks (kindChecks). */
export function rulesFor(room) {
  const kind = baseKind(room);
  // ממ״ק: "not less than 45" in Oren's one note on it. ממ״מ: 45 in the maker's section and in most of his notes, 40 in
  // some (kindergartens): the architect can set it for one Omer
  if (kind === 'mamak' || kind === 'mamam') return { ...RULES, ...SHARED_SPACE, omerDrop: 45 };
  return { ...RULES, preferred: PREFERRED_HEIGHT };
}
/** The air pipes of a ממ״ק / ממ״מ, in inches: 4 or 8, by the filter system (the guide, 6.1.2). Always 4 in a ממ״ד. */
export const pipeOf = room => (baseKind(room) !== 'mamad' && room && room.pipe === 8 ? 8 : 4);
export const isVent = t => t === 'vent_in' || t === 'vent_out';
/** The sleeve across, cm: that of the room's own air pipes. */
export const sleeveOf = (room, t) => (isVent(t) && pipeOf(room) === 8 ? RULES.sleeve.ac8 : RULES.sleeve[t] || 11);
/** A name that says the size, for the room's own air pipes. */
export const sized = (room, t, text) => (isVent(t) && pipeOf(room) === 8 ? text.replace('4״', '8״') : text);
const WALLS = ['N', 'E', 'S', 'W'];
const NAME = { vent_in: 'צינור כניסת אוויר 4״', vent_out: 'צינור שחרור אוויר 4״', omer: 'התקן עומר', ac8: 'שני צינורות 8״', cable: 'מעבר כבילה', sprinkler: 'מעבר ספרינקלר', acpass: 'מעבר צנרת מזגן חרושתי' };
const nameIn = (room, t) => sized(room, t, NAME[t]);
const OPENING = { door: 'מהדלת', window: 'מפתח החלון', pocket: 'מכיס החלון' };
const TITLE = {
  missing: 'רכיבים נדרשים', wall: 'מיקום על קיר הממ״ד', height: 'גובה הרכיב', corner: 'מרחק מקיר ניצב', opening: 'מרחק מדלת ומחלון',
  between: 'מרחק בין רכיבים', body: 'גוף התקן העומר', low: 'גובה תחתית התקן העומר', inout: 'כניסת אוויר מול שחרור אוויר', inner: 'סוג הקיר', wet: 'חדר רטוב', pipe: 'צינורות אוויר: האוגדן והתקנות', overdoor: 'צינור אוורור מעל הדלת', leaf: 'רכיב מאחורי דלת פתוחה',
};
// Where each rule comes from. The guide = Home Front Command, architectural design guide for protected spaces,
// Sept 2024 (the binding version; the licensing system still shows May 2022). Read in the project's Notion knowledge
// base, section "כללי פיקוד העורף לצנרת ולמעברים". Products = the approved products list, 01.06.2026.
const GUIDE = 'אוגדן פיקוד העורף 9/2024', WET = 'מפרט חדרים רטובים במרחבים מוגנים 5/2026';
export const SOURCE = {
  missing: GUIDE + ' · סעיף 6.1 וטבלה 3', wall: GUIDE + ' · פרק 6', height: GUIDE + ' · טבלה 4 · הנחיית אוורור 9/2025',
  corner: GUIDE + ' · טבלה 4 · תקנה 214(א)(5)', opening: GUIDE + ' · טבלה 4 · תקנה 214(א)(3)(ד)', between: GUIDE + ' · טבלה 4, הערות', inout: GUIDE + ' · סעיפים 5.1, 5.2, 6.3 · תקנה 214(א)(3)',
  wet: WET + ' · סעיפים 1.8, 4.2, 4.4, 4.7', mamak: 'תקנות ההתגוננות האזרחית, תקנה 187 · ' + GUIDE + ' · סעיף 6.1.2 וטבלה 4', mamam: 'תקנות ההתגוננות האזרחית 253א–ב, 254 · ' + GUIDE + ' · סעיף 6.1.2 וטבלה 4',
  inner: GUIDE + ' · סעיף 6.3 · רשימת המוצרים המאושרים 06/2026', overdoor: GUIDE + ' · טבלה 4 · הנחיית אורנים', leaf: GUIDE + ' · סעיף 6.3',
  sprinkler: GUIDE + ' · סעיף 6.3 · רשימת המוצרים המאושרים 06/2026', product: 'רשימת המוצרים המאושרים 06/2026',
  // not in the guide nor in the specification: the unit stands on the wall's inner face and covers what passes behind it
  body: 'מידות התקן עומר (אורנים) · כ‑90 ס״מ לאורך הקיר', low: 'מידות התקן עומר · פרט עומר בממ״ד',
};
/** Who set a rule, in a word or two, read off its source: shown as tags before each warning (src/ui/Tags.jsx). */
const AUTHORITY = [
  [/אוגדן פיקוד העורף|הנחיית אוורור|מפרט חדרים רטובים/, 'פיקוד העורף'],
  [/תקנה|תקנות ההתגוננות/, 'תקנות ההתגוננות'],
  [/הנחיית אורנים|מידות התקן עומר/, 'אורנים · התקן עומר'],
  [/רשימת המוצרים/, 'מוצרים מאושרים'],
];
export function tagsOf(issue) {
  if (!issue || !issue.source) return [];
  const tags = AUTHORITY.filter(([re]) => re.test(issue.source)).map(([, t]) => t);
  // regulation 214(a)(5) is about Omer's own sleeve: another element's distance from the corner is the guide's alone
  return issue.source === SOURCE.corner && !String(issue.text || '').startsWith(NAME.omer) ? tags.filter(t => t !== 'תקנות ההתגוננות') : tags;
}
const tag = o => ({ ...o, tags: tagsOf(o) });
/** Oren's own placement notes that the guide does not cover: a warning, never a block. */
export const OREN = 'הנחיית אורנים';
const PASS = {
  missing: 'כל הרכיבים הנדרשים הוצבו.', wall: 'כל הרכיבים על קירות הממ״ד.', height: 'הגבהים המוצעים בתחום המותר.', corner: 'כל המרחקים בתחום המותר.',
  opening: 'כל הרכיבים במרחק הנדרש.', between: 'כל המרחקים בתחום המותר.', body: 'גוף התקן העומר לא מכסה צינור או מעבר.', low: 'תחתית ההתקן 200 ס״מ לפחות מהרצפה.', inout: 'על קירות נפרדים ובמרחק 2 מ׳ לפחות.', inner: 'המיזוג והכבילה על קיר פנימי.',
};

const wallLen = (room, wall) => (wall === 'N' || wall === 'S' ? room.w : room.d);
// The walls follow the room's true line (shape.js): a wall may have several stretches, each from a to b along it.
// An end is `real` when a wall stands there across it. Nothing is offered on a stretch at an angle.
const parts = stretches, partAt = stretchAt;
const point = (room, { wall, s }) => pointAt(room, wall, s);
const deepAt = (room, wall, s) => depthAt(room, sideAt(room, wall, s), s);
const isExt = (room, wall, s) => (room.walls[wall].ext || []).some(([a, b]) => s >= a && s <= b);
const extShare = (room, wall) => (room.walls[wall].ext || []).reduce((n, [a, b]) => n + b - a, 0) / wallLen(room, wall);
const r = Math.round;

/** The same room seen in a mirror (east <-> west). */
export function mirror(room, over) {
  const flip = ([a, b]) => [room.w - b, room.w - a];
  const h = w => ({ ...w, ext: (w.ext || []).map(flip), openings: (w.openings || []).map(o => { const [from, to] = flip([o.from, o.to]); return { ...o, from, to }; }),
    leaf: w.leaf && flip(w.leaf), behind: w.behind && w.behind.map(flip) });
  const n = room.notch, notch = n && { ...n, corner: n.corner[0] + (n.corner[1] === 'W' ? 'E' : 'W') };
  const shape = room.shape && room.shape.map(([x, y]) => [room.w - x, y]).reverse(); // still clockwise
  return { ...room, ...(n ? { notch } : {}), ...(shape ? { shape } : {}), ...over, walls: { N: h(room.walls.N), S: h(room.walls.S), W: room.walls.E, E: room.walls.W } };
}

// ---- plan coordinates (the 1000x640 viewBox) <-> wall positions
export function toPlan(room, pos) {
  const [x, y] = point(room, pos);
  return { x: room.x0 + x / room.k, y: room.y0 + y / room.k };
}
/** The wall nearest to a point of the plan: {wall, s, off (cm)}. */
export function nearest(room, x, y) {
  const px = (x - room.x0) * room.k, py = (y - room.y0) * room.k;
  return WALLS.flatMap(wall => parts(room, wall).flatMap(p => p.sides.map(q => [wall, p, q]))).map(([wall, p, q]) => {
    const end = p.b < wallLen(room, wall) && q.to === p.b ? q.to - 0.01 : q.to; // still on this part, not on the next one
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], t = Math.max(0, Math.min(1, ((px - q.a[0]) * dx + (py - q.a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const s = Math.max(q.from, Math.min(end, wall === 'N' || wall === 'S' ? q.a[0] + t * dx : q.a[1] + t * dy));
    const [wx, wy] = pointAt(room, wall, s, 0, q);
    return { wall, s, off: Math.hypot(px - wx, py - wy) };
  }).sort((a, b) => a.off - b.off)[0];
}
/** An element dropped close to a wall lands on it; anywhere else it stays where it was dropped. */
export function snap(room, el) {
  if (el.t === 'sprinkler') return el;
  const n = nearest(room, el.x, el.y);
  return n.off <= RULES.snap ? { ...el, ...toPlan(room, n) } : el;
}

/** The ceiling as the rules take it: a number (concrete ceiling, cm above the finished floor), or {cm, low} when the
 * ממ״ד has a lowered ceiling. The Omer is measured from the lowered ceiling (Oren, first meeting); the pipes from the
 * concrete, as the guide measures the room's height (section 2.2). `out` = the lowered ceiling outside the ממ״ד, for the
 * gas pipes' way (gasRoute). A room with a height of its own (room.ceiling, src/app/scene.js withOwn) goes by that one. */
export const ceilingParts = (c, room) => {
  const p = c && typeof c === 'object' ? { cm: c.cm, low: c.low || null, out: c.out || null } : { cm: c ?? DEFAULT_CEILING, low: null, out: null };
  return room && room.ceiling ? { cm: room.ceiling, low: p.low < room.ceiling ? p.low : null, out: p.out < room.ceiling ? p.out : null } : p;
};

/** Passages that stand right at the least distance from the ceiling, in every kind of room. The guide (table 4) asks 25 at
 * least for an AC passage; 25 is also what the architects' plans write for factory and sprinkler passages. */
const UNDER_CEILING = ['acpass', 'sprinkler'];

/** drop = this Omer's own height under the ceiling, when the architect set one. */
export function heightOf(t, ceiling, room, drop) {
  const { cm, low } = ceilingParts(ceiling, room), K = rulesFor(room);
  if (UNDER_CEILING.includes(t)) return cm - RULES.ceilingGap;
  if (t === 'omer') return (low || cm) - (drop || K.omerDrop);
  return Math.min(K.preferred[t] ?? Infinity, cm - K.ceilingGap);
}
/** The corner a distance along a wall is taken from, and how long the wall's own face is for each cm along it. */
function corner(room, { wall, s }) {
  const p = partAt(room, wall, s), ends = [[p.real[0], p.a], [p.real[1], p.b]].filter(e => e[0]).map(e => e[1]);
  const side = sideAt(room, wall, s), { len, from, to } = side;
  return { s0: (ends.length ? ends : [p.a, p.b]).sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0], side, along: p.slant && to > from ? len / (to - from) : 1 };
}
/** The place on the element's own wall that is `cm` from the corner measure() gives, on the side the element is on. */
export function placeAt(room, el, cm) {
  const n = nearest(room, el.x, el.y), { s0, along } = corner(room, n);
  return toPlan(room, { wall: n.wall, s: s0 + (n.s >= s0 ? 1 : -1) * Math.max(0, cm) / along });
}
/**
 * What the drawing says about one placed element: its height, and its distance along the concrete face from the
 * nearest corner where a wall stands. el = {t, x, y} in plan coordinates.
 * -> {h?, below?, cm?, ref?, at?, inside?}: h = centre above the finished floor; below = under the ceiling (the Omer,
 * as Oren writes it, and the factory AC passage); ref = the corner and at = the element on the wall, in plan coordinates; inside = a unit step into
 * the room (y down). No distance when the element is not on a wall; nothing at all for the sprinkler.
 */
export function measure(room, el, ceiling = DEFAULT_CEILING) {
  if (el.t === 'sprinkler') return {};
  const { cm, low } = ceilingParts(ceiling, room), h = heightOf(el.t, ceiling, room, el.drop);
  const out = { h: r(h), ...(UNDER_CEILING.includes(el.t) ? { below: r(cm - h) } : el.t === 'omer' ? { below: r((low || cm) - h), ...(low ? { lowered: true } : {}) } : {}) };
  const n = nearest(room, el.x, el.y);
  if (n.off > RULES.onWall) return out;
  const { s0, side, along } = corner(room, n); // a wall at an angle is measured along its own face
  const inside = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[n.wall], [rx, ry] = pointAt(room, n.wall, s0, 0, side); // on the element's own face, also past a small step
  return { ...out, cm: r(Math.abs(n.s - s0) * along), ref: { x: room.x0 + rx / room.k, y: room.y0 + ry / room.k }, at: toPlan(room, n), inside };
}

/**
 * Where a sprinkler stands in its room: from its centre straight to the nearer wall on each side, from the concrete face.
 * -> [{wall, cm, at}], across the room first; at = the point on the wall, in plan coordinates. To a wall at an
 * angle the shortest way is square to it, so its line leans too. On the screen only: the place is an illustration until the safety consultant sets it, so no file carries these.
 */
export function wallGaps(room, el) {
  const px = (el.x - room.x0) * room.k, py = (el.y - room.y0) * room.k;
  return [['W', 'E'], ['N', 'S']].map(pair => pair.map(wall => {
    // a wall at an angle: the foot of the square line from the sprinkler, when it falls on the wall
    const lean = parts(room, wall).filter(q => q.slant).flatMap(q => q.sides).filter(q => Math.min(Math.abs(q.b[0] - q.a[0]), Math.abs(q.b[1] - q.a[1])) > 1).map(({ a, b, len }) => {
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], t = (px - a[0]) * u[0] + (py - a[1]) * u[1], gap = (py - a[1]) * u[0] - (px - a[0]) * u[1];
      return { wall, cm: r(gap), at: { x: room.x0 + (a[0] + t * u[0]) / room.k, y: room.y0 + (a[1] + t * u[1]) / room.k }, ok: t >= 0 && t <= len && gap > -1 };
    }).filter(g => g.ok).sort((a, b) => a.cm - b.cm)[0];
    if (lean) return lean;
    const s = pair[0] === 'W' ? py : px, [wx, wy] = point(room, { wall, s }), gap = { W: px - wx, E: wx - px, N: py - wy, S: wy - py }[wall];
    const p = partAt(room, wall, s);
    return { wall, cm: r(gap), at: toPlan(room, { wall, s }), ok: !p.slant && s >= p.a && s <= p.b && gap > -1 };
  }).filter(g => g.ok).sort((a, b) => a.cm - b.cm)[0]).filter(Boolean).map(({ wall, cm, at }) => ({ wall, cm: Math.max(0, cm), at }));
}

/**
 * The sprinkler's passage through the wall, once the architect chose a wall for it (el.passWall, el.passS cm along it).
 * Oren dimensions it from the corner; the safety consultant has the last word on its place.
 * -> {wall, s, cm, h, below, ref, at, inside, ext} as measure() has them, or null while it is open
 */
export function sprinklerPass(room, el, ceiling = DEFAULT_CEILING) {
  if (el.t !== 'sprinkler' || !room.walls || !room.walls[el.passWall]) return null;
  const wall = el.passWall, own = Number.isFinite(el.passS) ? el.passS : ['N', 'S'].includes(wall) ? (el.x - room.x0) * room.k : (el.y - room.y0) * room.k;
  const s = Math.max(0, Math.min(wallLen(room, wall), own)), { cm, ref, inside } = measure(room, { t: 'cable', ...toPlan(room, { wall, s }) });
  const h = heightOf('sprinkler', ceiling, room), below = ceilingParts(ceiling, room).cm - h;
  return cm != null ? { wall, s, cm, h: r(h), below: r(below), ref, at: toPlan(room, { wall, s }), inside, ext: isExt(room, wall, s) } : null;
}
/** The walls a sprinkler's pipe may pass: those with an inner stretch. */
export const passWalls = room => WALLS.filter(w => room.walls[w] && parts(room, w).some(p => !p.slant) && extShare(room, w) < 0.95);
/** A sprinkler, or its passage, on an outside wall. */
const sprinklerOut = (room, e) => { const w = nearest(room, e.x, e.y), p = sprinklerPass(room, e); return (p && p.ext) || (w.off <= RULES.onWall && isExt(room, w.wall, w.s)); };

/** For whoever pulls the cables, from the Home Front Command's installation specification. */
export const CABLE_NOTE = ['הכבלים ניצבים לפתח, 25 ס״מ לפחות לפני המעבר ואחריו', 'עד 14 כבלים במעבר של 4״', 'מקור: מפרט ההתקנה של פיקוד העורף, סעיפים 8.2.3, 10.3.5'];

/** For the factory AC passage: the plans that show it, and the installation specification. */
export const ACPASS_NOTE = ['צינור 4״ עם אטם מודולרי חרושתי מאושר פיקוד העורף, למיזוג מפוצל', 'מעבר קבוע, יצוק בקיר: 12 בר לפחות בקיר פנימי, 20 בר בקיר חוץ', 'גובה: מרכז 25 ס״מ מתחתית התקרה, המרחק המזערי לפי האוגדן'];

const pipes = el => (el.t === 'ac8' ? [el.s - RULES.between8 / 2, el.s + RULES.between8 / 2] : [el.s]);
/** Which way `s` runs when going right along a wall, seen from inside the room and facing it. */
const RIGHT = { N: 1, E: 1, S: -1, W: -1 };
/** The stretch of wall the unit covers, cm along the wall: always to the right of the Omer's pipe, seen from inside the room
 * (16 of the 17 units Oren drew; the maker's SA-3 leaflet). Cut at the end of the wall; problems() warns when it is short. */
export function omerBody(room, om) {
  const p = partAt(room, om.wall, om.s);
  const [lo, hi] = RIGHT[om.wall] > 0 ? [om.s - RULES.omerBefore, om.s + RULES.omerUnit] : [om.s - RULES.omerUnit, om.s + RULES.omerBefore];
  return [Math.max(p.a, lo), Math.min(p.b, hi)];
}

/** Where the gas pipes can go hidden once they leave the ממ״ד behind the Omer. The order (a lowered ceiling outside that the
 * pipe enters straight; else the wall meeting this one from behind; else a cover) follows what Oren described and is an
 * ASSUMPTION until he confirms it: every text shown says so. Never a check: it blocks nothing.
 * -> {kind: 'lowered' | 'block' | 'outside' | 'cover', text} or null when the Omer is not on a wall */
export const ROUTE_NOTE = 'הנחה: סדר העדיפות טרם אושר על ידי אורנים';
export const ROUTE_LABEL = { lowered: 'ישירות להנמכה החיצונית', block: 'בתוך הקיר הניצב', channel: 'תעלה שקועה בקיר', floor: 'לכיוון הרצפה', shaft: 'אל המסתור', outside: 'כיסוי חיצוני', cover: 'סינר גבס או תעלה שקועה' };
/** The same as an instruction, in the words of Oren's notes on the plans (omerNote). */
const ROUTE_ORDER = {
  lowered: 'הולכת צנרת גז אל הנמכת התקרה', block: 'הולכת צנרת גז בחריצה בקיר הבלוק הניצב, לפני ביצוע הטיח', channel: 'הולכת צנרת גז בתעלה שקועה בקיר',
  floor: 'הולכת צנרת גז בתעלה שקועה לכיוון הרצפה', shaft: 'הולכת צנרת גז אל המסתור', outside: 'הולכת צנרת גז בתעלה שקועה, לפני חיפוי הקיר', cover: 'הולכת צנרת גז בסינר גבס או בתעלה שקועה',
};
/** What the architect may choose for one Omer instead of the proposal (el.route). */
export const ROUTES = ['lowered', 'block', 'channel', 'floor', 'shaft', 'cover'];
/** Where the pipes go on to after that (el.route2): on 17 of Oren's notes there are two ways, as in the block wall and then to the lowered ceiling. */
export const ROUTES2 = { lowered: 'אל הנמכת התקרה', shaft: 'אל המסתור', floor: 'לכיוון הרצפה', cover: 'בסינר גבס' };
/** Where the drain goes (el.drain), from the same notes; '' = still to be coordinated. */
export const DRAINS = { service: 'אל חדר השירות', wc: 'אל השירותים', shaft: 'אל המסתור', balcony: 'אל ניקוז המרפסת', kitchen: 'אל המטבח' };
/** The Omer's version, by the side its pipes leave to, SEEN FROM OUTSIDE the ממ״ד (Oren's control table): S = straight down. */
export const DEVICES = { L: 'שמאלה', R: 'ימינה', S: 'סטנדרטי, כלפי מטה' };
export function gasRoute(room, el, ceiling = DEFAULT_CEILING) {
  if (ROUTES.includes(el.route)) {
    const on = el.route2 !== el.route && ROUTES2[el.route2];
    return { kind: el.route, text: ROUTE_ORDER[el.route] + (on ? `, ומשם ${on}` : ''), chosen: true };
  }
  const n = nearest(room, el.x, el.y);
  if (n.off > RULES.onWall) return null;
  const h = heightOf('omer', ceiling, room, el.drop), { out } = ceilingParts(ceiling, room), w = room.walls[n.wall];
  if (isExt(room, n.wall, n.s)) return { kind: 'outside', text: 'הצינור יוצא אל מחוץ לבניין: נדרש כיסוי חיצוני לצנרת' };
  if (out && h - RULES.sleeve.omer / 2 >= out) return { kind: 'lowered', text: `הצינור (${r(h)} ס״מ) מעל תחתית ההנמכה החיצונית (${r(out)} ס״מ): הצנרת נכנסת אליה ישירות` };
  const low = out ? `הצינור (${r(h)} ס״מ) לא נכנס ישירות להנמכה החיצונית (${r(out)} ס״מ). ` : '';
  if ((w.behind || []).some(([a, b]) => n.s >= a && n.s <= b)) return { kind: 'block', text: low + 'מול קיר ניצב מאחורי הממ״ד: הצנרת עוברת בתוכו. יש לוודא שזה קיר קל (בלוק או גבס)' };
  return { kind: 'cover', text: low + 'אין קיר ניצב מאחורי הצינור: נדרש סינר גבס, או תעלה שקועה בבטון' };
}

/** The version to order: the architect's choice (el.dev), or S when the pipes go down to the floor; '' = still open. */
export const deviceOf = (room, el, ceiling) => (DEVICES[el.dev] ? el.dev : (gasRoute(room, el, ceiling) || {}).kind === 'floor' ? 'S' : '');

/** How many devices of each version to order, as in Oren's order tables. devs = one version per device, '' = still open. */
export const countDevices = devs => ({ ...Object.fromEntries(Object.keys(DEVICES).map(k => [k, devs.filter(d => d === k).length])), open: devs.filter(d => !DEVICES[d]).length, all: devs.length });

/** The instruction for one Omer, line by line, as Oren writes it on the plans. [] when it is not on a wall. */
export function omerNote(room, el, ceiling = DEFAULT_CEILING) {
  const m = measure(room, el, ceiling), route = gasRoute(room, el, ceiling), n = nearest(room, el.x, el.y);
  if (m.cm == null || !route) return [];
  const facing = !route.chosen && (room.walls[n.wall].behind || []).some(([a, b]) => Math.abs((a + b) / 2 - n.s) <= 5);
  const dev = deviceOf(room, el, ceiling);
  return [
    `למקם מרכז צינור עומר כ־${m.cm >= 100 ? (m.cm / 100).toFixed(2) + ' מטר' : m.cm + ' ס״מ'} מפינת קיר ניצב${facing ? ', מול מרכז קיר ניצב' : ''}`,
    `H = מינוס ${m.below} ס״מ מתחתית ${m.lowered ? 'ההנמכה' : 'התקרה'} למרכז הצינור (${m.h} ס״מ מהרצפה)`,
    route.chosen ? route.text : ROUTE_ORDER[route.kind] + ' (הצעה)',
    `סוג ההתקן: ${dev ? `${dev} (${DEVICES[dev]}, במבט מבחוץ)` : 'טרם נקבע (L / R / S)'}`,
    DRAINS[el.drain] ? `הולכת ניקוז ${DRAINS[el.drain]}, עם מחסום ריח פעיל` : 'לתאם ניקוז ומחסום ריח פעיל',
  ];
}

/** Is this place behind the AC unit, along the wall? Its height is not asked here. */
function behindUnit(room, om, sl) {
  if (om.wall !== sl.wall || partAt(room, sl.wall, sl.s).a !== partAt(room, om.wall, om.s).a) return false;
  const [lo, hi] = omerBody(room, om), half = sleeveOf(room, sl.t) / 2;
  return pipes(sl).some(s => s > lo - half && s < hi + half);
}
/** Low enough to pass under the unit, open to the room: Oren lowers the exhaust pipe to 1.90 "so that the unit does not cover the valve". */
const underUnit = (room, om, sl, ceiling) =>
  heightOf(sl.t, ceiling, room, sl.drop) + sleeveOf(room, sl.t) / 2 <= heightOf('omer', ceiling, room, om.drop) - RULES.unitFoot;

/**
 * The device's own underside, over the floor: a warning when it is too low, null when it is fine. It says nothing about
 * where on the wall the Omer stands, so it is no part of problems(): the proposals and the drag colours do not go by it.
 */
export function omerLow(room, el, ceiling = DEFAULT_CEILING) {
  const { low } = ceilingParts(ceiling, room), drop = el.drop || rulesFor(room).omerDrop, foot = heightOf('omer', ceiling, room, el.drop) - RULES.omerFoot;
  if (foot >= RULES.omerFloor - 0.5) return null;
  return tag({ rule: 'low', level: 0, title: TITLE.low, source: SOURCE.low,
    text: `${NAME.omer}: תחתית ההתקן ${r(foot)} ס״מ מהרצפה, נדרש לפחות ${RULES.omerFloor}. כשהצינור ${r(drop)} ס״מ מתחת ל${low ? 'הנמכה' : 'תקרה'}, נדרשת ${low ? 'הנמכה' : 'תקרה'} בגובה ${lowestCeiling(room, drop)} ס״מ לפחות` });
}
/** The lowest ceiling that leaves the device high enough over the floor. */
export const lowestCeiling = (room, drop) => RULES.omerFloor + RULES.omerFoot + (drop || rulesFor(room).omerDrop);

/** Everything wrong with one placed element: [{rule, level: -1 blocks | 0 warns, text}]. */
function problems(room, el, others, ceiling) {
  const out = [], part = partAt(room, el.wall, el.s), w = room.walls[el.wall], h = heightOf(el.t, ceiling, room, el.drop), name = nameIn(room, el.t), K = rulesFor(room);
  const add = (rule, level, text) => out.push({ rule, level, text });

  if (part.slant) add('corner', 0, `${name}: על קיר אלכסוני, המרחקים לא נבדקו`);
  if (h < (K.minHeight[el.t] || 0)) add('height', -1, `${name}: גובה ${r(h)} ס״מ, נדרש לפחות ${K.minHeight[el.t]}`);
  if (el.t === 'vent_in' && h > K.ventInMaxHeight) add('height', -1, `${name}: גובה ${r(h)} ס״מ, מותר עד ${K.ventInMaxHeight}`);

  const [min, max] = K.corner[el.t], gap = Math.min(...pipes(el).map(s => Math.min(s - part.a, part.b - s)));
  const far = Math.min(...pipes(el).flatMap(s => [part.real[0] ? s - part.a : Infinity, part.real[1] ? part.b - s : Infinity]));
  if (gap < min - 0.5 && el.t === 'omer' && gap >= K.omerWarn - 0.5) add('corner', 0, `${name}: ${r(gap)} ס״מ מהפינה. תקנה 214(א)(5) מתירה מ-20 לציר (15 מדופן השרוול), האוגדן דורש ${min}`);
  else if (gap < min - 0.5) add('corner', -1, `${name}: ${r(gap)} ס״מ מפינת הקיר, נדרש לפחות ${el.t === 'omer' ? K.omerWarn + ' (תקנה 214(א)(5))' : min}`);
  else if (far > max + 0.5) add('corner', -1, `${name}: ${r(far)} ס״מ מפינת הקיר, מותר עד ${max}`);

  for (const o of w.openings || []) {
    const need = K.opening[o.type];
    const beside = Math.min(...pipes(el).map(s => Math.max(o.from - s, s - o.to)));
    if (beside < 0 && o.type === 'door' && el.t.startsWith('vent')) add('overdoor', -1, `${name}: אין להציב מעל הדלת`);
    // Omer: Oren marks it above the door or at its edge on 8 of 20 plans, the guide asks for 25 cm. Open question: warn only
    else if (beside < need - 0.5 && h < (o.top ?? 200) + need) add('opening', el.t === 'omer' && o.type === 'door' ? 0 : -1, `${name}: ${r(Math.max(0, beside))} ס״מ ${OPENING[o.type]}, נדרש לפחות ${need}`);
  }
  if (el.t === 'omer') { // the unit needs its length to the right of the pipe: from its size, not from a regulation
    const [lo, hi] = omerBody(room, el);
    const right = RIGHT[el.wall] > 0 ? hi - el.s : el.s - lo;
    if (right < K.omerUnit - 0.5) add('body', 0, `${name}: מימין לצינור נשארו ${r(right)} ס״מ עד סוף הקיר, והמזגן תופס כ‑${K.omerUnit}`);
  }
  if (w.leaf && h < 200 && el.s >= w.leaf[0] && el.s <= w.leaf[1]) add('leaf', 0, `${name}: הדלת הפתוחה מכסה את הרכיב`);

  for (const o of others) {
    if (o.wall !== el.wall) continue;
    const dh = Math.hypot(h - heightOf(o.t, ceiling, room, o.drop), deepAt(room, el.wall, el.s) - deepAt(room, o.wall, o.s));
    const d = Math.min(...pipes(el).flatMap(a => pipes(o).map(b => Math.hypot(a - b, dh))));
    if (d < K.between - 0.5) add('between', -1, `${name}: ${r(d)} ס״מ מ${/^\d/.test(nameIn(room, o.t)) ? '-' : ''}${nameIn(room, o.t)}, נדרש לפחות ${K.between}`);
    // a sleeve behind the Omer unit: the unit covers its opening in the room (whichever of the two is checked)
    const [om, sl] = el.t === 'omer' ? [el, o] : o.t === 'omer' ? [o, el] : [];
    if (om && sl.t !== 'omer' && behindUnit(room, om, sl) && !underUnit(room, om, sl, ceiling))
      add('body', -1, `${nameIn(room, sl.t)}: עובר מאחורי גוף התקן העומר, שתופס כ‑${RULES.omerUnit + RULES.omerBefore} ס״מ לאורך הקיר, מימין לצינור העומר, ואינו נמוך מספיק כדי לעבור מתחתיו`);
  }
  if (pipes(el).some(s => isExt(room, el.wall, s))) {
    if (el.t === 'omer') add('inner', 0, `${name}: מאושר לקיר פנימי בלבד. על קיר חוץ מותר רק דגם SA-3, שמאושר לקיר חוץ`);
    else if (el.t === 'ac8' || el.t === 'cable') add('inner', -1, `${name}: נדרש קיר פנימי`);
  }
  return out;
}

function pairProblems(room, a, b) {
  const [ax, ay] = point(room, a), [bx, by] = point(room, b), d = Math.hypot(ax - bx, ay - by), out = [];
  if (a.wall === b.wall && partAt(room, a.wall, a.s).a === partAt(room, b.wall, b.s).a) out.push({ rule: 'inout', level: -1, text: 'שני הצינורות על אותו קיר' });
  if (d < RULES.inOut - 0.5) out.push({ rule: 'inout', level: -1, text: `המרחק בין הצינורות ${r(d)} ס״מ, נדרש לפחות ${RULES.inOut}` });
  if (!isExt(room, a.wall, a.s) && isExt(room, b.wall, b.s)) out.push({ rule: 'inout', level: -1, text: 'כניסת אוויר בקיר פנימי ושחרור בקיר חיצוני: אסור (תקנה 214(א)(3)(ג))' });
  if (room.area >= RULES.diagonalFrom && ((ax < room.w / 2) === (bx < room.w / 2) || (ay < room.d / 2) === (by < room.d / 2)))
    out.push({ rule: 'inout', level: -1, text: 'מ‑12 מ״ר ומעלה נדרש מיקום באלכסון' });
  return out;
}

/** Which elements this ממ״ד needs. hvac = the questionnaire's AC method. */
export function required({ hvac, sprinkler } = {}) {
  // Mini-central = two 8" pipes and no Omer (Oren, 2026-12-09). With a wall unit in the ממ״ד: both, as drawn on plan B2.
  const ac = hvac === 'מיני מרכזי' ? ['ac8'] : hvac === 'מיני מרכזי + עילי בממ״ד' ? ['ac8', 'omer'] : ['omer'];
  return ['vent_in', 'vent_out', 'cable', ...ac, ...(sprinkler ? ['sprinkler'] : [])];
}

/** What one room needs: with a factory passage for the AC pipes and no Omer, the passage stands in the Omer's place (Oren: one, the other, or both). */
export const neededIn = (needs, els) => (els.some(e => e.t === 'acpass') && !els.some(e => e.t === 'omer') ? needs.filter(t => t !== 'omer') : needs);

/** What the room's kind adds: how many air pipes a ממ״ק / ממ״מ needs by its area, and what a wet room needs that the
 * drawing cannot show yet (its own vent pipe, the water and drain passages): said, never passed silently. */
function kindChecks(room, els) {
  const out = [], K = rulesFor(room), count = t => els.filter(e => e.t === t).length;
  if (K.perArea && room.area) for (const t of ['vent_in', 'vent_out']) {
    const need = Math.max(1, Math.ceil(room.area / K.perArea[t]));
    if (count(t) && count(t) < need) out.push({ rule: 'missing', level: -1, text: `${nameIn(room, t)}: ${count(t)} מתוך ${need} הנדרשים (אחד לכל ${K.perArea[t]} מ״ר)` });
  }
  if (baseKind(room) === 'mamak' && room.area && room.area < 10) out.push({ rule: 'missing', level: 0, text: `ממ״ק של ${room.area.toFixed(1)} מ״ר: נדרשים 10 מ״ר לפחות` });
  // the guide and the regulations differ: the drawing goes by the guide, and says so
  if (K.perArea && els.some(e => isVent(e.t))) {
    const reg = baseKind(room) === 'mamak' ? '187' : '253א', say = text => out.push({ rule: 'pipe', level: 0, text });
    if (pipeOf(room) === 4) say(`צינורות האוויר בקוטר 4״: האוגדן מתיר 4״ או 8״ לפי מערכת הסינון, ותקנה ${reg} מציינת 8״. יש לוודא איזה קוטר המערכת דורשת`);
    const has = count('vent_in'), pairs = Math.ceil((room.area || 0) / 20);
    if (baseKind(room) === 'mamam' && has && has < pairs && has >= Math.ceil(room.area / K.perArea.vent_in)) say(`כניסות אוויר: ${has}, לפי האוגדן (אחת לכל 40 מ״ר). תקנה 253א מציינת כניסה ושחרור לכל 20 מ״ר, כלומר ${pairs} כניסות. יש לוודא את הכמות מול פיקוד העורף`);
  }
  if (isWet(room)) {
    const kind = baseKind(room), wet = (text, at) => out.push({ rule: 'wet', level: 0, text, source: `${WET} · ${at}` });
    const pipe = 'עד 8״, מרכז 190–250 ס״מ מהרצפה, 25 ס״מ לפחות מקצה קיר ומהתקרה, גלוי';
    if (kind === 'mamad') wet(`נדרש צינור אוורור לחדר הרטוב: ${pipe}. לא נבדק: יש לסמן אותו בשרטוט`, 'סעיפים 4.4.1–4.4.7');
    else wet(`צינור אוורור לחדר הרטוב: המפרט מחייב אותו בממ״ד. אם הוא מתוכנן גם כאן: ${pipe}. לא נבדק בשרטוט`, 'סעיפים 4.4.1–4.4.7');
    wet('צנרת מים וניקוז: בבנייה חדשה רק דרך קיר פנימי, ניצבת לקיר, במילוי הריצוף (מרכז 10 ס״מ מעל הבטון), 40 ס״מ בין מעברים. לא נבדק בשרטוט', 'סעיפים 4.2.2, 4.2.5, 4.2.12 · איור 3');
    if (kind === 'mamad') wet('צינורות הכניסה והשחרור: רק בעיקר המרחב, לא בחדר הרטוב. לא נבדק: עיקר המרחב לא מסומן בשרטוט', 'סעיף 4.7.2');
    if (kind === 'mamam') wet('חלון בחדר הרטוב: מותר רק כשיש לפחות חלון אחד נוסף בעיקר המרחב, והוא נספר בשטח הפתחים המותר. לא נבדק: החדר הרטוב לא מסומן בשרטוט', 'סעיף 4.4.10');
  }
  return out;
}

/** Where a rule comes from, in this kind of room. */
const sourceIn = (room, rule) => (baseKind(room) !== 'mamad' && ['height', 'corner', 'between', 'missing', 'pipe'].includes(rule) ? SOURCE[baseKind(room)] : SOURCE[rule]);

/** Check one ממ״ד. els = [{t, x, y}] in plan coordinates. -> [{rule, level: 1 | 0 | -1, title, text}] */
export function check(room, els, { needs = required(), ceiling, assumed = ceiling == null } = {}) {
  needs = neededIn(needs, els);
  const bad = [], on = [], given = (room.has || []).filter(t => needs.includes(t) && !els.some(e => e.t === t));
  for (const t of needs) if (!els.some(e => e.t === t) && !given.includes(t)) bad.push({ rule: 'missing', level: -1, text: `חסר: ${nameIn(room, t)}` });
  for (const e of els) {
    if (e.t === 'sprinkler') {
      if (sprinklerOut(room, e)) bad.push({ rule: 'sprinkler', level: -1, title: 'מיקום הספרינקלר', text: 'מעבר ספרינקלר בקיר חוץ: כל המעברים המאושרים לספרינקלר מיועדים לקיר פנימי בלבד' });
      bad.push({ rule: 'sprinkler', level: 0, title: 'מיקום הספרינקלר', text: 'המיקום בשרטוט הוא להמחשה בלבד. יש לתאם את המיקום הסופי עם יועץ הבטיחות. הצינור יכול לעבור רק דרך קיר פנימי.' });
      continue;
    }
    const n = nearest(room, e.x, e.y);
    if (n.off > RULES.onWall) bad.push({ rule: 'wall', level: -1, text: `${nameIn(room, e.t)}: לא על קיר` });
    else on.push({ t: e.t, wall: n.wall, s: n.s, drop: e.drop });
  }
  on.forEach((e, i) => bad.push(...problems(room, e, on.slice(0, i), ceiling)));
  const heightKnown = !assumed || room.ceiling || ceilingParts(ceiling, room).low; // a height nobody typed: the app asks for it, and says there what the Omer needs
  if (heightKnown) bad.push(...els.filter(e => e.t === 'omer').map(e => omerLow(room, e, ceiling)).filter(Boolean));
  bad.push(...kindChecks(room, els));
  for (const a of on.filter(e => e.t === 'vent_in')) for (const b of on.filter(e => e.t === 'vent_out')) bad.push(...pairProblems(room, a, b));
  const failed = new Set(bad.map(b => b.rule));
  const passed = Object.keys(PASS).filter(k => !failed.has(k) && (on.length || k === 'missing')
    && (k !== 'inout' || (on.some(e => e.t === 'vent_in') && on.some(e => e.t === 'vent_out')))
    && (k !== 'low' || (heightKnown && on.some(e => e.t === 'omer')))
    && (k !== 'body' || (on.some(e => e.t === 'omer') && on.some(e => e.t !== 'omer'))));
  const src = rule => sourceIn(room, rule);
  const routes = els.filter(e => e.t === 'omer').map(e => gasRoute(room, e, ceiling)).filter(Boolean)
    .map(g => tag({ rule: 'route', level: 1, title: 'מסלול צנרת הגז (הצעה)', text: g.chosen ? g.text : `${g.text}. ${ROUTE_NOTE}`, source: OREN }));
  return [...bad.map(b => tag({ title: TITLE[b.rule], source: src(b.rule), ...b })), ...routes, ...given.map(t => tag({ rule: 'given', level: 1, title: 'רכיב שכבר קיים בתוכנית', text: `${nameIn(room, t)}: סומן כקיים על ידי האדריכל. המיקום והמרחקים שלו לא נבדקו`, source: '' })),
    ...passed.map(rule => tag({ rule, level: 1, title: TITLE[rule], text: rule === 'missing' && given.length ? 'כל הרכיבים הנדרשים הוצבו או סומנו כקיימים.' : PASS[rule], source: src(rule) }))]
    .sort((a, b) => a.level - b.level);
}

/**
 * The same rules, per element: what is wrong with each one, for marking it on the drawing.
 * -> [[{rule, level: -1 | 0, title, text}], ...] in the order of els; [] = nothing wrong.
 */
export function elementProblems(room, els, { ceiling = DEFAULT_CEILING } = {}) {
  const at = els.map(e => (e.t === 'sprinkler' ? null : { t: e.t, drop: e.drop, ...nearest(room, e.x, e.y) }));
  const on = at.map(a => (a && a.off <= RULES.onWall ? a : null));
  return els.map((e, i) => {
    if (e.t === 'sprinkler') {
      return sprinklerOut(room, e) ? [tag({ rule: 'sprinkler', level: -1, title: 'מיקום הספרינקלר', source: SOURCE.sprinkler, text: 'מעבר ספרינקלר בקיר חוץ: כל המעברים המאושרים לספרינקלר מיועדים לקיר פנימי בלבד' })] : [];
    }
    if (!at[i]) return [];
    if (!on[i]) return [tag({ rule: 'wall', level: -1, title: TITLE.wall, source: SOURCE.wall, text: `${nameIn(room, e.t)}: לא על קיר` })];
    const others = on.filter((o, j) => o && j !== i), own = problems(room, on[i], others, ceiling);
    if (e.t === 'vent_in' || e.t === 'vent_out') {
      const pair = e.t === 'vent_in' ? 'vent_out' : 'vent_in';
      for (const o of others.filter(x => x.t === pair)) own.push(...(e.t === 'vent_in' ? pairProblems(room, on[i], o) : pairProblems(room, o, on[i])));
    }
    return own.map(p => tag({ title: TITLE[p.rule], source: sourceIn(room, p.rule), ...p }));
  });
}

/**
 * Where on the room's walls one element may stand, the others staying put: for showing the architect, while dragging,
 * where it is allowed (green), allowed with a warning (orange) or not allowed (red), and why.
 * -> [{wall, a, b, level: 1 | 0 | -1, rule, why, x1, y1, x2, y2}] — a..b cm along the wall, x/y the plan points of its ends;
 *    why = the first rule broken there and what it requires ("מרחק מקיר ניצב · נדרש לפחות 40").
 */
export function wallZones(room, others, t, { ceiling = DEFAULT_CEILING, step = 5 } = {}) {
  const out = [];
  for (const wall of WALLS) for (const { from, to } of parts(room, wall).flatMap(x => x.sides)) {
    let cur = null;
    const close = () => { if (cur) { const a = toPlan(room, { wall, s: cur.a }), b = toPlan(room, { wall, s: cur.b }); out.push({ ...cur, x1: a.x, y1: a.y, x2: b.x, y2: b.y }); } };
    for (let s = from; s <= to + 1e-6; s += step) {
      const at = toPlan(room, { wall, s: Math.min(s, to - 0.01) });
      const own = elementProblems(room, [...others, { t, x: at.x, y: at.y }], { ceiling }).pop() || [];
      const bad = own.find(i => i.level < 0), warn = own.find(i => i.level === 0);
      const hit = bad || warn, level = bad ? -1 : warn ? 0 : 1, why = hit ? `${hit.title} · ${(hit.text.match(/, ((?:נדרש|מותר)[^,]*)$/) || [])[1] || hit.text}` : 'מותר', rule = hit ? hit.rule : '';
      if (cur && cur.level === level && cur.rule === rule) { cur.b = Math.min(s, to); continue; }
      close();
      cur = { wall, a: Math.max(from, s - step / 2), b: Math.min(s, to), level, rule, why };
    }
    close();
  }
  return out;
}

/**
 * Propose positions for the pipes and the cable passage, around what is already fixed.
 * Omer is not chosen here: see proposeOmer, whose places a person picks from.
 * -> {placed: [{t, x, y}], blocked: [{t, name, why}]}
 */
export function propose(room, { fixed = [], needs = required(), ceiling = DEFAULT_CEILING, step = 5 } = {}) {
  const taken = fixed.filter(e => e.t !== 'sprinkler').map(e => ({ t: e.t, drop: e.drop, ...nearest(room, e.x, e.y) }));
  const placed = [], blocked = [];
  const spots = t => WALLS.flatMap(wall => Array.from({ length: Math.floor(wallLen(room, wall) / step) + 1 }, (_, i) => ({ t, wall, s: i * step })));
  const options = t => {
    const why = {}, ok = [];
    for (const c of spots(t)) {
      const p = problems(room, c, taken, ceiling), stop = p.filter(x => x.level < 0);
      // under the unit is allowed, but a free stretch of wall goes first
      if (!stop.length) ok.push({ ...c, warns: p.length, under: taken.some(o => o.t === 'omer' && behindUnit(room, o, c)) ? 1 : 0 });
      else for (const k of new Set(stop.map(x => x.rule))) why[k] = (why[k] || 0) + 1;
    }
    return { ok, why };
  };
  const reason = why => TITLE[Object.entries(why).sort((a, b) => b[1] - a[1])[0]?.[0]] || '';
  const put = c => { taken.push(c); placed.push({ t: c.t, wall: c.wall, s: c.s, ...toPlan(room, c) }); };
  const best = (list, cost) => list.map(c => [c, cost(c)]).sort((a, b) => a[1] - b[1])[0]?.[0];
  const door = WALLS.flatMap(wall => (room.walls[wall].openings || []).filter(o => o.type === 'door').map(o => ({ wall, mid: (o.from + o.to) / 2, to: o.to, from: o.from })))[0];
  const single = (t, by) => {
    const cost = c => by(c) + c.under * 4000;
    if (!needs.includes(t) || taken.some(e => e.t === t)) return;
    const { ok, why } = options(t), c = best(ok, cost);
    if (c) put(c); else blocked.push({ t, name: nameIn(room, t), why: reason(why) });
  };
  const fromDoor = c => (door && c.wall === door.wall ? Math.abs(c.s - door.mid) : 1000) + c.warns * 5000;

  single('ac8', fromDoor); // above the door when the ceiling allows it: the tightest one goes first
  if (needs.includes('vent_in') && needs.includes('vent_out')) {
    // a pipe that is already there (put by hand) is the only option for its kind
    const have = t => { const e = taken.find(x => x.t === t); return e && { ok: [{ ...e, warns: 0 }], why: {} }; };
    const hadIn = have('vent_in'), hadOut = have('vent_out'), a = hadIn || options('vent_in'), b = hadOut || options('vent_out');
    let win = null;
    for (const i of a.ok) for (const o of b.ok) {
      if (pairProblems(room, i, o).length) continue;
      const [ix, iy] = point(room, i), [ox, oy] = point(room, o);
      // air in from an outside wall (a whole one before a short exposed strip), then as far apart as possible
      const score = Math.hypot(ix - ox, iy - oy) + (isExt(room, i.wall, i.s) ? 2000 * extShare(room, i.wall) : 0) - (i.warns + o.warns) * 5000 - ((i.under || 0) + (o.under || 0)) * 4000;
      if (!win || score > win.score) win = { i, o, score };
    }
    if (hadIn && hadOut) { /* both by hand: check() says what is wrong, if anything */ }
    else if (win) { if (!hadIn) put(win.i); if (!hadOut) put(win.o); }
    else for (const [t, x] of [['vent_in', a], ['vent_out', b]]) if (!x.ok.length || (a.ok.length && b.ok.length)) blocked.push({ t, name: nameIn(room, t), why: x.ok.length ? TITLE.inout : reason(x.why) });
  } else { // the other pipe is already in the plan, its place unknown: air in still prefers an outside wall
    single('vent_in', c => c.warns * 5000 - (isExt(room, c.wall, c.s) ? 2000 * extShare(room, c.wall) : 0));
    single('vent_out', c => c.warns * 5000);
  }
  single('cable', fromDoor);
  single('acpass', fromDoor); // never needed by itself: only when the architect asks for its place (autoSel)
  return { placed, blocked };
}

// Where Oren measures the Omer from, in his own notes on the plans. First what keeps every distance in the guide.
const OMER_WHY = {
  block: 'מול מרכז קיר ניצב מאחורי הממ״ד',
  over: 'ליד המשקוף השמאלי של הדלת, והמזגן מעל הדלת',
  far: 'כ‑1.30 מ׳ מהפינה, כמו ברוב הסימונים של אורן בקיר בלי דלת',
  beside: 'ליד הדלת, במרחק המותר ממנה',
  body: 'המזגן כולו נכנס בין הצינור לפינה שמימינו',
  corner: 'סמוך לפינה, במרחק המותר מהקיר הניצב',
  edge: 'בקצה הדלת או מעליה',
};
/** The same, in a few words, for a button. */
export const OMER_LABEL = { block: 'מול קיר ניצב', over: 'מעל הדלת', far: '1.30 מ׳ מהפינה', body: '1.15 מ׳ מהפינה', beside: 'ליד הדלת', corner: 'סמוך לפינה', edge: 'מעל קצה הדלת' };
/** A name for each proposed place: what it is, on which wall, and which side of it when two would read the same. */
export function omerNames(list, wallName) {
  const base = list.map(p => OMER_LABEL[p.kind] + ' · ' + wallName[p.wall]);
  return list.map((p, i) => {
    const twin = list.find((o, j) => j !== i && base[j] === base[i]);
    if (!twin) return base[i];
    return base[i] + ' · ' + (p.wall === 'N' || p.wall === 'S' ? (p.x > twin.x ? 'צד ימין' : 'צד שמאל') : (p.y > twin.y ? 'צד תחתון' : 'צד עליון'));
  });
}
export const OMER_ORDER = ['block', 'over', 'beside', 'body', 'far', 'corner', 'edge'];

/**
 * Up to `count` places for the Omer, best first, for a person to choose from. Only places that keep every rule; one that
 * needs a warning (such as above the door) is offered only when the room has no other, never next to a valid one.
 * `room.walls[w].behind` = walls that meet this one from the other side ([from, to]), as engine/rooms.py returns them.
 * Never on the window's wall or on a wall shared with another ממ״ד (Oren never does), and on an outside wall only when
 * nothing else is left. A wall with a bathroom or a laundry room behind it goes first: he chose 35 of 52 such walls, and
 * 61 of the 243 others. `room.walls[w].beyond` = 'wet' | 'shelter', from engine/rooms.py.
 * -> [{wall, s, x, y, kind, why, warns: [text], route: gasRoute}]
 */
export function proposeOmer(room, { fixed = [], ceiling = DEFAULT_CEILING, count = 3, order = OMER_ORDER, apart = 40 } = {}) {
  const taken = fixed.filter(e => e.t !== 'sprinkler' && e.t !== 'omer').map(e => ({ t: e.t, drop: e.drop, ...nearest(room, e.x, e.y) }));
  const all = [], gap = RULES.opening.door, corner = RULES.corner.omer[0];
  for (const wall of WALLS) {
    const w = room.walls[wall], open = w.openings || [];
    if (open.some(o => o.type === 'window') || w.beyond === 'shelter') continue;
    const doors = open.filter(o => o.type === 'door'); // Oren stays on the door's wall on 14 of 20 plans
    const add = (kind, s) => {
      const c = { t: 'omer', wall, s: r(s) }, { a, b } = partAt(room, wall, s), len = b - a, bad = s > a && s < b ? problems(room, c, taken, ceiling) : [{ level: -1 }];
      if (bad.some(b => b.level < 0)) return;
      const mid = Math.abs(s - a - len / 2) / len; // between equals: the one further from the corners
      all.push({ wall, s: c.s, kind, why: OMER_WHY[kind], warns: bad.map(b => b.text), out: isExt(room, wall, s), rank: order.indexOf(kind) + mid + (w.beyond === 'wet' ? -3 : doors.length || kind === 'block' ? 0 : 10) });
    };
    for (const [a, b] of w.behind || []) add('block', (a + b) / 2);
    for (const o of doors) add('over', RIGHT[wall] > 0 ? o.from + RULES.omerJamb : o.to - RULES.omerJamb);
    for (const o of doors) { add('beside', o.from - gap); add('beside', o.to + gap); add('edge', o.from); add('edge', o.to); }
    for (const p of parts(room, wall)) {
      if (p.b - p.a > RULES.omerBody) add('body', RIGHT[wall] > 0 ? p.b - RULES.omerBody : p.a + RULES.omerBody); // the unit between its pipe and the corner on its right
      if (p.b - p.a > RULES.omerFar) add('far', RIGHT[wall] > 0 ? p.a + RULES.omerFar : p.b - RULES.omerFar);
      if (p.b - p.a > corner) { add('corner', p.a + corner); add('corner', p.b - corner); }
    }
  }
  all.sort((a, b) => a.out - b.out || a.rank - b.rank);
  const out = [], take = (list, n) => {
    for (const c of list) if (out.length < n && !out.some(o => o.wall === c.wall && Math.abs(o.s - c.s) < (c.warns.length ? 20 : apart))) out.push(c);
  };
  // all with a warning: over the door first, as Oren does, but never before a place where the whole unit fits
  const noRoom = c => { const [lo, hi] = omerBody(room, c); return Math.max(hi - c.s, c.s - lo) < RULES.omerUnit - 0.5 ? 1 : 0; };
  const kept = all.filter(c => order.includes(c.kind)), clean = kept.filter(c => !c.warns.length), warned = kept.filter(c => c.warns.length).sort((a, b) => noRoom(a) - noRoom(b) || (b.kind === 'over') - (a.kind === 'over') || (b.kind === 'edge') - (a.kind === 'edge'));
  take(clean.length ? clean : warned, count);
  return out.map(({ wall, s, kind, why, warns }) => { const at = toPlan(room, { wall, s }); return { wall, s, kind, why, warns, route: gasRoute(room, at, ceiling), ...at }; });
}

const WALL = { N: 'העליון', E: 'הימני', S: 'התחתון', W: 'השמאלי' };
/**
 * An element with no valid place: what blocks it, and the smallest single change found that gives it one. Each change is
 * tried on the room and the rules are run again, so what is said was checked. Tried in this order (an assumption): moving
 * another element, then the smallest of raising the ceiling or moving a door, up to 60 cm.
 * -> {near: what is wrong at the place closest to being valid, fix: the change, or '' when no single one is enough}
 */
export function unblock(room, t, { fixed = [], needs = required(), ceiling = DEFAULT_CEILING } = {}) {
  const others = fixed.filter(e => e.t !== t), bare = e => ({ t: e.t, x: e.x, y: e.y, drop: e.drop });
  const plan = (rm, fx, c) => propose(rm, { fixed: fx, needs, ceiling: c }).blocked;
  const was = t === 'omer' ? 0 : plan(room, others, ceiling).length;
  const works = (rm, fx, c) => (t === 'omer' ? proposeOmer(rm, { fixed: fx, ceiling: c }).some(p => !p.warns.length)
    : (b => b.length < was && !b.some(x => x.t === t))(plan(rm, fx, c)));
  // a new run after the room changed chooses the Omer again: the change has to help with that place too
  const again = (rm, c) => { const rest = others.filter(e => e.t !== 'omer'), [p] = t !== 'omer' && rest.length < others.length ? proposeOmer(rm, { fixed: rest, ceiling: c }) : [];
    return works(rm, others, c) && (!p || works(rm, [...rest, { ...bare(p), t: 'omer' }], c)); };
  // the place closest to being valid, and what is wrong there
  const taken = others.filter(e => e.t !== 'sprinkler').map(e => ({ t: e.t, drop: e.drop, ...nearest(room, e.x, e.y) }));
  let near = null, free = false; // free: a place with nothing wrong by itself, so what blocks is the pairing, not a distance
  for (const wall of WALLS) {
    if (t === 'omer' && (room.walls[wall].openings || []).some(o => o.type === 'window')) continue;
    for (const p of parts(room, wall)) for (let s = p.a + 5; s < p.b; s += 5) {
      const bad = problems(room, { t, wall, s }, taken, ceiling).filter(x => x.level < (t === 'omer' ? 1 : 0)), cost = bad.reduce((n, x) => n + (x.level < 0 ? 10 : 1), 0);
      if (!bad.length) free = true;
      if (bad.length && (!near || cost < near.cost)) near = { cost, text: bad[0].text.replace(nameIn(room, t) + ': ', '') };
    }
  }
  const out = fix => ({ near: near && !free ? near.text : '', fix });
  for (const e of others.filter(x => x.t !== 'sprinkler')) {
    const rest = others.filter(x => x !== e);
    // moving it helps only when it has another valid place itself
    const spots = e.t === 'omer' ? proposeOmer(room, { fixed: rest, ceiling, count: 9 }).filter(p => !p.warns.length) : null;
    if (spots ? spots.some(p => works(room, [...rest, { ...bare(p), t: 'omer' }], ceiling)) : t === 'omer'
      ? proposeOmer(room, { fixed: rest, ceiling, count: 9 }).some(p => !p.warns.length && !plan(room, [...rest, { ...bare(p), t }], ceiling).some(b => b.t === e.t))
      : works(room, rest, ceiling) && !plan(room, rest, ceiling).some(b => b.t === e.t)) return out(`להזיז את ${nameIn(room, e.t)}`);
  }
  const c = ceilingParts(ceiling, room), free60 = { ...room, ceiling: null }; // tried with other heights than its own
  for (let d = 5; d <= 60; d += 5) {
    if (t === 'omer' && c.low ? c.low + d <= c.cm && again(free60, { ...c, low: c.low + d }) : again(free60, { ...c, cm: c.cm + d }))
      return out(t === 'omer' && c.low ? `להגביה את ההנמכה בממ״ד ב‑${d} ס״מ, ל‑${r(c.low + d)}` : `להגביה את התקרה ב‑${d} ס״מ, ל‑${r(c.cm + d)}`);
    for (const wall of WALLS) for (const o of (room.walls[wall].openings || []).filter(x => x.type === 'door')) for (const way of [d, -d]) {
      const from = o.from + way, to = o.to + way, p = partAt(room, wall, (o.from + o.to) / 2);
      if (from < p.a || to > p.b || room.walls[wall].openings.some(x => x !== o && from < x.to && to > x.from)) continue;
      const w = room.walls[wall], moved = { ...room, walls: { ...room.walls, [wall]: { ...w, openings: w.openings.map(x => (x === o ? { ...o, from, to } : x)) } } };
      if (again(moved, ceiling)) return out(`להזיז את הדלת בקיר ${WALL[wall]} ${d} ס״מ ${wall === 'N' || wall === 'S' ? (way > 0 ? 'ימינה' : 'שמאלה') : (way > 0 ? 'למטה' : 'למעלה')} בשרטוט`);
    }
  }
  return out('');
}

/**
 * Ceiling height above the finished floor, from the questionnaire's two answers. The second question is answered
 * either with the full height (its wording) or with the floor build-up (its 12 cm example), so both are accepted.
 */
export function ceilingOf(f = {}, q = {}) {
  const a = parseFloat(f.ceilBottom), b = parseFloat(f.floorCeil);
  const cm = b >= 150 ? b : a >= 150 ? a - (b > 0 ? b : 0) : NaN;
  const out = cm >= 150 && cm <= 600 ? { cm, assumed: false } : { cm: DEFAULT_CEILING, assumed: true };
  if (q.lowOut === 'כן') { // the lowered ceiling outside the ממ״ד, given either way too: only the gas pipes' way needs it
    const o = parseFloat(f.lowOutH), v = o >= 150 ? o : o > 0 ? out.cm - o : NaN;
    if (v >= 150 && v < out.cm) out.out = v;
  }
  if (q.lowIn !== 'כן') return out;
  // the lowered ceiling: its height above the floor (as on the plans, "הנמכת תקרה 2.52"), or how far it comes down
  const l = parseFloat(f.lowInH), low = l >= 150 ? l : l > 0 ? out.cm - l : NaN;
  return { ...out, low: low >= 150 && low < out.cm ? low : null, lowMissing: !(low >= 150 && low < out.cm) };
}

/** Approval of Omer's products on the approved list (01.06.2026): every one valid until 27.01.2027. */
export const OMER_APPROVAL = '2027-01-27';
/** A note for the export screen when the approval ends within `days`, or has ended. Not a check: renewing it is the maker's job,
 *  and the date here is only what the list said, so it never blocks the architect. today = 'YYYY-MM-DD'. */
export function productNote(today, days = 90) {
  const left = (Date.parse(OMER_APPROVAL) - Date.parse(today)) / 864e5, date = OMER_APPROVAL.split('-').reverse().join('.');
  if (left < 0) return { ended: true, source: SOURCE.product, text: `לפי הרשימה שבמערכת, אישור פיקוד העורף למוצרי עומר פג ב-${date}. לפני ההתקנה יש לוודא מול אורנים שהאישור חודש.` };
  if (left <= days) return { ended: false, source: SOURCE.product, text: `אישור פיקוד העורף למוצרי עומר בתוקף עד ${date}. מועד ההתקנה צריך להיות לפני פקיעת האישור.` };
  return null;
}
