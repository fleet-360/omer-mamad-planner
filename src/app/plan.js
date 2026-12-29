// The rooms found on an uploaded plan, while the architect checks and corrects them. Pure functions, no React.
// Everything is in cm, y down, on the plan's own coordinates. A position along a wall runs from its left end
// (walls N and S) or its top end (W and E), as in rules.js. Self-check: node src/app/plan.check.js
export const WALLS = ['N', 'E', 'S', 'W'];
export const WALL_NAME = { N: 'קיר עליון', E: 'קיר ימני', S: 'קיר תחתון', W: 'קיר שמאלי' };
export const TYPE_NAME = { door: 'דלת', window: 'חלון', pocket: 'כיס חלון' };
const MIN = 100;
export const wallLen = (room, wall) => (wall === 'N' || wall === 'S' ? room.w : room.d);

/** Detection result -> rooms waiting for a decision. */
export function fromDetected(detected) {
  return detected.rooms.filter((r) => r.found).map((r, i) => ({
    id: 'r' + (i + 1), by: 'auto', edited: false, status: 'pending', x: r.x, y: r.y, w: r.w, d: r.d, notch: r.notch,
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

/** One wall moved outwards by `by` cm (negative: inwards). What is on the other walls stays where it is on the plan. */
export function moveWall(room, wall, by) {
  const side = wall === 'N' || wall === 'S' ? 'd' : 'w', old = room[side];
  const near = room.notch && room.notch.corner.includes(wall); // the missing corner is on the moving wall
  const smallest = Math.max(MIN, room.notch && !near ? room.notch[side] + 50 : 0);
  const len = Math.max(smallest, Math.round(old + by)), grow = len - old, start = wall === 'N' || wall === 'W';
  const slide = (v) => (start ? v + grow : v);
  const span = ([a, b]) => [start && a === 0 ? 0 : slide(a), !start && b === old ? len : slide(b)];
  const inside = ([a, b]) => b - a >= 1;
  const clip = ([a, b]) => [Math.max(0, a), Math.min(len, b)];
  const walls = { ...room.walls };
  for (const k of side === 'w' ? ['N', 'S'] : ['W', 'E']) {
    const v = room.walls[k];
    walls[k] = {
      ...v, ext: (v.ext || []).map(span).map(clip).filter(inside),
      holes: (v.holes || []).map((s) => clip(s.map(slide))).filter(inside), behind: (v.behind || []).map((s) => clip(s.map(slide))).filter(inside),
      openings: v.openings.map((o) => { const [from, to] = clip([slide(o.from), slide(o.to)]); return { ...o, from, to }; }).filter((o) => o.to - o.from >= 1),
    };
  }
  let notch = room.notch;
  if (near) notch = notch[side] + grow > 5 ? { ...notch, [side]: notch[side] + grow } : undefined; // its inner edge stays in place
  return { ...room, edited: true, notch, [side]: len, ...(wall === 'N' ? { y: room.y - grow } : wall === 'W' ? { x: room.x - grow } : {}), walls };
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
  const free = WALLS.find((k) => !room.walls[k].openings.length) || 'N', from = Math.max(0, Math.round((wallLen(room, free) - width) / 2));
  return setWall(room, free, { openings: [...room.walls[free].openings, { type, from, to: from + width, top: null }] });
}

/** How far a wall is pushed into the room at `s`, by a missing corner (an L-shaped room). */
function inset(room, wall, s) {
  const n = room.notch;
  if (!n || !n.corner.includes(wall)) return 0;
  const flat = wall === 'N' || wall === 'S', along = flat ? n.w : n.d, first = n.corner.includes(flat ? 'W' : 'N');
  return (first ? s < along : s > wallLen(room, wall) - along) ? (flat ? n.d : n.w) : 0;
}
/** The point at `s` along a wall, on the plan. `out`: that many cm behind the wall's face. */
export function onWall(room, wall, s, out = 0, at = s) {
  const deep = inset(room, wall, at) - out;
  if (wall === 'N') return [room.x + s, room.y + deep];
  if (wall === 'S') return [room.x + s, room.y + room.d - deep];
  if (wall === 'W') return [room.x + deep, room.y + s];
  return [room.x + room.w - deep, room.y + s];
}
export function outline(room) {
  const { x, y, w, d, notch: n } = room, all = { NW: [x, y], NE: [x + w, y], SE: [x + w, y + d], SW: [x, y + d] };
  return ['NW', 'NE', 'SE', 'SW'].flatMap((c) => {
    if (!n || n.corner !== c) return [all[c]];
    const sx = c[1] === 'W' ? 1 : -1, sy = c[0] === 'N' ? 1 : -1, [cx, cy] = all[c];
    const side = [cx, cy + sy * n.d], inner = [cx + sx * n.w, cy + sy * n.d], top = [cx + sx * n.w, cy];
    if (n.cut) return c === 'NW' || c === 'SE' ? [side, top] : [top, side]; // a corner cut at an angle
    return c === 'NW' || c === 'SE' ? [side, inner, top] : [top, inner, side];
  });
}

/** -> { stop: what must be corrected before approving, warn: what only deserves a look } */
export function problems(room) {
  const stop = [], warn = [], all = openings(room);
  if (!all.some((o) => o.type === 'door')) stop.push('חסרה דלת');
  if (!all.some((o) => o.type === 'window')) warn.push('לא סומן חלון');
  if (Math.min(room.w, room.d) < 150 || Math.max(room.w, room.d) > 1000) stop.push('מידות החדר לא סבירות');
  if (all.some((o) => !(o.from >= 0 && o.to <= wallLen(room, o.wall) && o.to - o.from >= 20))) stop.push('פתח חורג מהקיר');
  for (const wall of WALLS) {
    const row = [...room.walls[wall].openings].sort((a, b) => a.from - b.from);
    if (row.some((o, i) => i && o.from < row[i - 1].to - 1)) { stop.push('שני פתחים חופפים'); break; }
  }
  return { stop, warn };
}

const COMMON = [0.01, 0.1, 0.254, 0.4, 0.5, 1, 2, 2.5, 2.54, 10, 100];
/** The new scale of the drawing, when what measures `measured` cm is really `real` cm. Close to a common one: that one. */
export function rescale(scale, measured, real) {
  const s = (scale * real) / measured;
  return COMMON.find((c) => Math.abs(s / c - 1) < 0.02) || +s.toPrecision(4);
}
