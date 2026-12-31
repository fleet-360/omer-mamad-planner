// The true line of a room's walls. A room is a rectangle (w × d, cm) unless it has a `shape`: the corners of its inner
// faces, clockwise from the top left, in cm from the rectangle's corner (engine/walls.py). `notch`, one missing corner,
// is the older way to write an L and is read as such a shape. Pure functions, no React. Self-check: node src/app/shape.check.js
const FLAT = { N: 1, S: 1 };
/** A shorter side is a step in a wall, not a wall of its own: nothing stands on it and no distance is measured from it. */
const STEP = 20;

function cornersOfNotch({ w, d, notch: n }) {
  const all = { NW: [0, 0], NE: [w, 0], SE: [w, d], SW: [0, d] };
  return ['NW', 'NE', 'SE', 'SW'].flatMap((c) => {
    if (!n || n.corner !== c) return [all[c]];
    const sx = c[1] === 'W' ? 1 : -1, sy = c[0] === 'N' ? 1 : -1, [cx, cy] = all[c];
    const side = [cx, cy + sy * n.d], inner = [cx + sx * n.w, cy + sy * n.d], top = [cx + sx * n.w, cy];
    if (n.cut) return c === 'NW' || c === 'SE' ? [side, top] : [top, side]; // a corner cut at an angle
    return c === 'NW' || c === 'SE' ? [side, inner, top] : [top, inner, side];
  });
}
/** The corners of the room, cm from the corner of its rectangle. */
export const cornersOf = (room) => room.shape || cornersOfNotch(room);

/** Its sides, clockwise: {i, wall: the way it looks, a, b: its ends, from, to: along the wall, len, slant}. */
export function sidesOf(room) {
  const p = cornersOf(room);
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1];
    const wall = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'N' : 'S') : dy > 0 ? 'E' : 'W', k = FLAT[wall] ? 0 : 1;
    return { i, wall, a, b, from: Math.min(a[k], b[k]), to: Math.max(a[k], b[k]), len: Math.hypot(dx, dy), slant: Math.min(Math.abs(dx), Math.abs(dy)) > 1 || !!(room.walls && room.walls[wall] && room.walls[wall].slant) };
  });
}
/** How far inside the rectangle a side stands at `s` along its wall. */
export function depthAt(room, side, s) {
  const k = FLAT[side.wall] ? 0 : 1, { a, b } = side, v = a[1 - k] + ((b[1 - k] - a[1 - k]) * (s - a[k])) / (b[k] - a[k] || 1);
  return side.wall === 'S' ? room.d - v : side.wall === 'E' ? room.w - v : v;
}
/**
 * The stretches of wall that look one way, along that wall: [{a, b, real, sides, slant}]. Small steps stay inside a stretch.
 * An end is `real` when a wall stands there across it; at the tip of a missing corner the wall just ends.
 */
export function stretches(room, wall) {
  const all = sidesOf(room), n = all.length, k = FLAT[wall] ? 0 : 1, out = [];
  const inward = (i) => { const p = all[(i + n - 1) % n], q = all[i % n]; return (p.b[0] - p.a[0]) * (q.b[1] - q.a[1]) - (p.b[1] - p.a[1]) * (q.b[0] - q.a[0]) > 0; }; // the corner where side i begins
  const own = (s) => s.wall === wall && s.len >= STEP;
  const joined = (s, t) => t === (s + 2) % n && own(all[s]) && own(all[t]) && all[(s + 1) % n].len < STEP;
  for (const side of all.filter(own)) {
    if (joined((side.i + n - 2) % n, side.i)) continue; // taken with the one before it
    const sides = [side];
    while (joined(sides[sides.length - 1].i, (sides[sides.length - 1].i + 2) % n) && sides.length < n) sides.push(all[(sides[sides.length - 1].i + 2) % n]);
    const last = sides[sides.length - 1], ends = [[side.a[k], inward(side.i)], [last.b[k], inward(last.i + 1)]].sort((p, q) => p[0] - q[0]);
    out.push({ a: ends[0][0], b: ends[1][0], real: [ends[0][1], ends[1][1]], sides: sides.sort((p, q) => p.from - q.from), slant: sides.some((s) => s.slant) });
  }
  const len = FLAT[wall] ? room.w : room.d; // no side looks this way (a triangle): nothing can stand there
  return out.length ? out.sort((p, q) => p.a - q.a) : [{ a: 0, b: len, real: [true, true], slant: true, sides: [{ wall, a: wall === 'E' ? [room.w, 0] : wall === 'S' ? [room.w, room.d] : [0, wall === 'W' ? room.d : 0], b: wall === 'N' ? [room.w, 0] : wall === 'E' ? [room.w, room.d] : wall === 'S' ? [0, room.d] : [0, 0], from: 0, to: len, len, slant: true }] }];
}
export const stretchAt = (room, wall, s) => { const p = stretches(room, wall); return p.find((x) => s < x.b) || p[p.length - 1]; };
export const sideAt = (room, wall, s) => { const { sides } = stretchAt(room, wall, s); return sides.find((x) => s < x.to) || sides[sides.length - 1]; };
/** The point at `s` along a wall, cm from the rectangle's corner; `out` = that many cm behind the face. */
export function pointAt(room, wall, s, out = 0, side = sideAt(room, wall, s)) {
  const deep = depthAt(room, side, s) - out;
  return wall === 'N' ? [s, deep] : wall === 'S' ? [s, room.d - deep] : wall === 'W' ? [deep, s] : [room.w - deep, s];
}
/** Along the wall (the way `s` runs) and into the room, as unit steps. */
export function axesAt(room, wall, s) {
  const base = { N: [[1, 0], [0, 1]], S: [[1, 0], [0, -1]], W: [[0, 1], [1, 0]], E: [[0, 1], [-1, 0]] }[wall], { a, b, slant, len } = sideAt(room, wall, s);
  if (!slant || Math.min(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) <= 1) return base;
  const k = FLAT[wall] ? 0 : 1, way = Math.sign(b[k] - a[k]) || 1, u = [((b[0] - a[0]) * way) / len, ((b[1] - a[1]) * way) / len], v = [-u[1], u[0]];
  return [u, v[0] * base[1][0] + v[1] * base[1][1] > 0 ? v : [-v[0], -v[1]]];
}
/** From where to where a wall runs. */
export function reach(room, wall) {
  const own = sidesOf(room).filter((s) => s.wall === wall);
  return own.length ? [Math.min(...own.map((s) => s.from)), Math.max(...own.map((s) => s.to))] : [0, FLAT[wall] ? room.w : room.d];
}

export const areaOf = (p) => p.reduce((n, [x, y], i) => { const q = p[(i + 1) % p.length]; return n + x * q[1] - y * q[0]; }, 0) / 2;
export function inside(p, x, y) {
  let hit = false;
  p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) hit = !hit; });
  return hit;
}
/** Does the line cross itself, or run over one of its own corners? */
export function crossed(p) {
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return p.some((a, i) => { const b = p[(i + 1) % p.length]; return p.some((c, j) => {
    if (j === i || (j + 1) % p.length === i || (i + 1) % p.length === j) return false;
    const e = p[(j + 1) % p.length];
    return side(a, b, c) * side(a, b, e) <= 0 && side(c, e, a) * side(c, e, b) <= 0;
  }); });
}
/** Where two lines meet, each by a point and a direction; null when they run together. */
export function meet(p, u, q, v) {
  const t = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(t) < 1e-6 * Math.hypot(...u) * Math.hypot(...v)) return null;
  const m = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / t;
  return [p[0] + u[0] * m, p[1] + u[1] * m];
}
/** The room with its walls: each side moved outwards by its wall's thickness. thick(wall) -> cm. */
export function outerOf(room, thick) {
  const all = sidesOf(room).map((s) => { const t = thick(s.wall), u = [(s.b[0] - s.a[0]) / (s.len || 1), (s.b[1] - s.a[1]) / (s.len || 1)]; return { p: [s.a[0] + u[1] * t, s.a[1] - u[0] * t], u, a: s.a }; });
  return all.map((s, i) => { const q = all[(i + all.length - 1) % all.length]; return meet(q.p, q.u, s.p, s.u) || s.p; });
}
/** The middle of the widest part of the room: for its number, and for what hangs from its ceiling. */
export function heart(room) {
  if (!room.shape && !room.notch) return [room.w / 2, room.d / 2];
  const p = cornersOf(room), far = (x, y) => Math.min(...p.map((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); }));
  const spots = [];
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { const x = (room.w * i) / 24, y = (room.d * j) / 24; if (inside(p, x, y)) spots.push([x, y, far(x, y)]); }
  if (!spots.length) return [room.w / 2, room.d / 2];
  const best = Math.max(...spots.map((s) => s[2])), top = spots.filter((s) => s[2] > best * 0.92);
  const mid = [0, 1].map((k) => top.reduce((n, s) => n + s[k], 0) / top.length);
  return inside(p, ...mid) ? mid : top[0].slice(0, 2);
}
