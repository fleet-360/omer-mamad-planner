// The rooms found on an uploaded plan, while the architect checks and corrects them. Pure functions, no React.
// Everything is in cm, y down, on the plan's own coordinates. A position along a wall runs from its left end
// (walls N and S) or its top end (W and E), as in rules.js. Self-check: node src/app/plan.check.js
import { cornersOf, sidesOf, reach, pointAt, sideAt, areaOf, crossed, meet } from './shape.js';
export const WALLS = ['N', 'E', 'S', 'W'];
export const WALL_NAME = { N: 'קיר עליון', E: 'קיר ימני', S: 'קיר תחתון', W: 'קיר שמאלי' };
export const TYPE_NAME = { door: 'דלת', window: 'חלון', pocket: 'כיס חלון' };
const MIN = 100;
export const wallLen = (room, wall) => (wall === 'N' || wall === 'S' ? room.w : room.d);

/** Detection result -> rooms waiting for a decision. */
export function fromDetected(detected) {
  return detected.rooms.filter((r) => r.found).map((r, i) => ({
    id: 'r' + (i + 1), by: 'auto', edited: false, status: 'pending', x: r.x, y: r.y, w: r.w, d: r.d, notch: r.notch, ...(r.shape ? { shape: r.shape } : {}),
    walls: r.walls, check: r.check.map((t) => t.replace(/קיר ([NESW])(?= )/, (_, w) => WALL_NAME[w])),
  }));
}

/** A room drawn by hand between two corners. */
export function drawn(a, b, id) {
  const w = Math.round(Math.abs(a.x - b.x)), d = Math.round(Math.abs(a.y - b.y));
  if (w < MIN || d < MIN) return null;
  const walls = Object.fromEntries(WALLS.map((k) => [k, { thick: 0, ext: [], openings: [], holes: [], behind: [] }]));
  return { id, by: 'manual', edited: true, status: 'pending', x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)), w, d, walls, check: [] };
}

/** The same room with other corners (on the plan, clockwise). What is on the walls stays where it is on the plan. */
export function reshaped(room, corners) {
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]), x = Math.round(Math.min(...xs)), y = Math.round(Math.min(...ys));
  const w = Math.round(Math.max(...xs)) - x, d = Math.round(Math.max(...ys)) - y;
  const shape = corners.map(([p, q]) => [Math.max(0, Math.min(w, Math.round((p - x) * 10) / 10)), Math.max(0, Math.min(d, Math.round((q - y) * 10) / 10))]);
  const plain = shape.length === 4 && shape.every(([p, q]) => (p < 1 || p > w - 1) && (q < 1 || q > d - 1)); // a rectangle again
  const { notch, shape: _, ...rest } = room, next = { ...rest, edited: true, x, y, w, d, ...(plain ? {} : { shape }) };
  next.walls = Object.fromEntries(WALLS.map((k) => {
    const v = room.walls[k], slide = k === 'N' || k === 'S' ? room.x - x : room.y - y, [a0, b0] = reach(room, k), [a, b] = reach(next, k).map(Math.round);
    const clip = (s) => Math.max(a, Math.min(b, s + slide)), whole = (s) => (s <= a0 + 1 ? a : s >= b0 - 1 ? b : clip(s)); // an outer wall is outer up to its corner
    const spans = (list, f) => (list || []).map((s) => s.map(f)).filter(([s, t]) => t - s >= 1);
    return [k, { ...v, ext: spans(v.ext, whole), holes: spans(v.holes, clip), behind: spans(v.behind, clip),
      openings: v.openings.map((o) => ({ ...o, from: clip(o.from), to: clip(o.to) })).filter((o) => o.to - o.from >= 1) }];
  }));
  return next;
}
const onPlan = (room) => cornersOf(room).map(([x, y]) => [room.x + x, room.y + y]);

/** One side moved outwards by `by` cm (negative: inwards). The sides next to it grow or shrink along their own lines. */
export function moveSide(room, i, by) {
  const all = sidesOf(room), n = all.length, at = (k) => all[(k + n) % n], me = at(i), p = onPlan(room);
  const way = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[me.wall], line = (s) => [s.b[0] - s.a[0], s.b[1] - s.a[1]];
  // moving inwards stops while the sides next to it still have a length, unless a missing corner ends there
  const ends = [[at(i - 1), at(i - 2)], [at(i + 1), at(i + 2)]], closes = ([s, t]) => t.wall === me.wall && n > 4 && s.len + by <= 5;
  const room100 = MIN - (way[0] ? room.w : room.d), short = Math.min(...ends.filter((e) => e[1].wall !== me.wall || n <= 4).map(([s]) => s.len));
  const move = Math.max(by, Math.min(0, Math.max(room100, 50 - short))), from = [p[i][0] + way[0] * move, p[i][1] + way[1] * move];
  const gone = by < 0 && n > 4 ? ends.findIndex(closes) : -1;
  const next = p.map((q) => q);
  if (gone >= 0) { // the step between this side and the next one that looks the same way is used up: they are one wall now
    const [k, far] = gone === 0 ? [i - 2, i + 1] : [i + 2, i - 1], m = meet(p[(k + n) % n], line(at(k)), p[(far + n) % n], line(at(far)));
    if (!m) return room;
    if (gone === 0) next[(i + 1) % n] = m; else next[i] = m;
    const drop = gone === 0 ? [(i - 1 + n) % n, i] : [(i + 1) % n, (i + 2) % n];
    return reshaped(room, next.filter((_, j) => !drop.includes(j)));
  }
  const a = meet(from, line(me), p[(i - 1 + n) % n], line(at(i - 1))), b = meet(from, line(me), p[(i + 1) % n], line(at(i + 1)));
  if (!a || !b) return room;
  next[i] = a; next[(i + 1) % n] = b;
  return crossed(next) || areaOf(next) < 1e4 ? room : reshaped(room, next);
}
/** The side that stands for a whole wall: the one furthest out. */
export function mainSide(room, wall) {
  const out = (s) => ({ N: -1, S: 1, W: -1, E: 1 }[wall]) * (wall === 'N' || wall === 'S' ? s.a[1] + s.b[1] : s.a[0] + s.b[0]);
  return sidesOf(room).filter((s) => s.wall === wall).sort((a, b) => out(b) - out(a))[0];
}
export function moveWall(room, wall, by) {
  const side = mainSide(room, wall);
  return side && by ? moveSide(room, side.i, by) : room;
}
/** One corner put somewhere else on the plan. Close to straight with the corners beside it: exactly straight. Between them, on one line: gone. */
export function moveCorner(room, i, x, y) {
  const p = onPlan(room), n = p.length, prev = p[(i - 1 + n) % n], after = p[(i + 1) % n];
  const near = (v, k) => [prev[k], after[k]].find((t) => Math.abs(t - v) <= 6) ?? Math.round(v);
  const to = [near(x, 0), near(y, 1)], next = p.map((q, k) => (k === i ? to : q));
  const run = Math.hypot(after[0] - prev[0], after[1] - prev[1]) || 1, off = Math.abs((to[0] - prev[0]) * (after[1] - prev[1]) - (to[1] - prev[1]) * (after[0] - prev[0])) / run;
  if (n > 3 && off < 3) next.splice(i, 1);
  return next.length < 3 || crossed(next) || areaOf(next) < 2e4 ? room : reshaped(room, next);
}
/** One more corner, on the side nearest to a point of the plan: from there it is dragged to its place. */
export function addCorner(room, x, y) {
  const p = onPlan(room);
  if (p.length >= 24) return room;
  const [i, at] = p.map((a, k) => {
    const b = p[(k + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0.05, Math.min(0.95, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
    const q = [a[0] + t * dx, a[1] + t * dy];
    return [k, q, Math.hypot(q[0] - x, q[1] - y)];
  }).sort((a, b) => a[2] - b[2])[0];
  return reshaped(room, [...p.slice(0, i + 1), at, ...p.slice(i + 1)]);
}

export const setWall = (room, wall, patch) => ({ ...room, edited: true, walls: { ...room.walls, [wall]: { ...room.walls[wall], ...patch } } });
export const isOutside = (room, wall) => (room.walls[wall].ext || []).reduce((n, [a, b]) => n + b - a, 0) > wallLen(room, wall) / 2;

/** Openings of the whole room as one list, each with its wall and place in it. */
export const openings = (room) => WALLS.flatMap((wall) => room.walls[wall].openings.map((o, i) => ({ ...o, wall, i })));
export function setOpening(room, { wall, i }, next) {
  const rest = room.walls[wall].openings.filter((_, k) => k !== i);
  if (!next) return setWall(room, wall, { openings: rest });
  const { wall: to = wall, i: _, ...o } = { ...room.walls[wall].openings[i], ...next };
  if (to === wall) return setWall(room, wall, { openings: room.walls[wall].openings.map((v, k) => (k === i ? o : v)) });
  return setWall(setWall(room, wall, { openings: rest }), to, { openings: [...room.walls[to].openings, o] });
}
export function addOpening(room, type) {
  const width = type === 'door' ? 80 : 100;
  const free = WALLS.find((k) => !room.walls[k].openings.length) || 'N', [a, b] = reach(room, free), from = Math.max(0, Math.round((a + b - width) / 2));
  return setWall(room, free, { openings: [...room.walls[free].openings, { type, from, to: from + width, top: null }] });
}

/** The point at `s` along a wall, on the plan. `out`: that many cm behind the wall's face; `at`: the part of the wall it belongs to. */
export function onWall(room, wall, s, out = 0, at = s) {
  const [x, y] = pointAt(room, wall, s, out, sideAt(room, wall, at));
  return [room.x + x, room.y + y];
}
export const outline = onPlan;

/** -> { stop: what must be corrected before approving, warn: what only deserves a look } */
export function problems(room) {
  const stop = [], warn = [], all = openings(room);
  if (!all.some((o) => o.type === 'door')) stop.push('חסרה דלת');
  if (!all.some((o) => o.type === 'window')) warn.push('לא סומן חלון');
  if (Math.min(room.w, room.d) < 150 || Math.max(room.w, room.d) > 1000) stop.push('מידות החדר לא סבירות');
  if (all.some((o) => !(o.from >= reach(room, o.wall)[0] - 1 && o.to <= reach(room, o.wall)[1] + 1 && o.to - o.from >= 20))) stop.push('פתח חורג מהקיר');
  for (const wall of WALLS) {
    const row = [...room.walls[wall].openings].sort((a, b) => a.from - b.from);
    if (row.some((o, i) => i && o.from < row[i - 1].to - 1)) { stop.push('שני פתחים חופפים'); break; }
  }
  return { stop, warn };
}

/**
 * What was found on the plan for the architect to look at: { text, look, wall | opening }. look = nothing is wrong, the program read it in a
 * less certain way and says what to compare; wall / opening = where it is on the drawing. Any other finding is told as it is.
 */
export function remarks(room) {
  const door = openings(room).find((o) => o.type === 'door');
  return room.check.map((c) => {
    const wall = WALLS.find((w) => c.startsWith(WALL_NAME[w] + ' אלכסוני'));
    if (wall) return { look: true, wall, text: `ה${WALL_NAME[wall].replace(' ', ' ה')} מצויר באלכסון. כדאי לראות שהקו המסומן עובר בדיוק על הקיר.` };
    if (c.startsWith('הדלת זוהתה')) return door ? { look: true, opening: door, text: `הדלת ב${WALL_NAME[door.wall].replace(' ', ' ה')} (${Math.round(door.to - door.from)} ס״מ) זוהתה לפי קשת הפתיחה שלה, כי הקיר מצויר רצוף גם במקום הפתח. כדאי לראות שהמקום והרוחב נכונים.` } : null;
    if (/^(חדר בצורת L|פינה חתוכה|החדר לא מלבני)/.test(c)) return { look: true, text: 'החדר לא מלבני. כדאי לראות שהקו המסומן עובר על כל הקירות, גם בפינות.' };
    if (c.startsWith('הקירות מצוירים בלי מילוי')) return { look: true, text: 'הקירות מצוירים בקווים בלבד, בלי מילוי, ולכן הזיהוי פחות ודאי. כדאי לראות שהמידות, הדלת והחלון נכונים.' };
    return { look: false, text: c };
  }).filter((r, i, all) => r && all.findIndex((x) => x && x.text === r.text) === i);
}

const PAPER = [20, 25, 50, 75, 100, 200];
/** 1:N of a sheet as an architect says it, when it is one of the usual scales (a little off is the reading), else 0. */
export const paperScale = (n) => PAPER.find((p) => Math.abs(n / p - 1) < 0.01) || 0;
/**
 * Is the scale of the drawing known without asking? found = what the server detected. -> by what, or '' when a person has to say
 * 'dims'  PDF: the dimensions written on the plan agree with its lines. Few of them, at an odd scale, are not enough.
 * 'said'  PDF without such dimensions: the scale the sheet names, and the doors come out at an ordinary width.
 * 'doors' DWG / DXF: drawn at true size in the units the file names; a wrong unit is 2.54 or ten times off, and the doors show it.
 */
export function scaleKnown(found) {
  const doors = found.rooms.filter((r) => r.found).flatMap((r) => Object.values(r.walls)).flatMap((w) => w.openings).filter((o) => o.type === 'door').map((o) => o.to - o.from);
  const plausible = doors.length > 0 && doors.every((d) => d >= 60 && d <= 120), k = found.known;
  if (!found.pages) return plausible ? 'doors' : '';
  if (k && !k.dims && k.said && k.said === paperScale(k.paper * found.scale) && plausible) return 'said';
  if (found.scale !== 1) return ''; // already corrected once
  if (!k) return /לא זוהה/.test(found.note) ? '' : 'dims'; // detected before this was kept: only the note tells
  return k.dims >= 40 || (k.dims && paperScale(k.paper)) ? 'dims' : '';
}

const COMMON = [0.01, 0.1, 0.254, 0.4, 0.5, 1, 2, 2.5, 2.54, 10, 100];
/** The new scale of the drawing, when what measures `measured` cm is really `real` cm. Close to a common one: that one. */
export function rescale(scale, measured, real) {
  const s = (scale * real) / measured;
  const off = (c) => Math.abs(s / c - 1), near = COMMON.reduce((a, b) => (off(b) < off(a) ? b : a)); // the closest: 2.54 (inches) is not 2.5
  return off(near) < 0.02 ? near : +s.toPrecision(4);
}
