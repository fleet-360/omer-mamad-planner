// Rooms that are the same room: typical floors repeat one ממ״ד, often mirrored. One planned room can be copied to its
// twins, each element at the same place along the same wall (mirrored where the room is).
import { cornersOf } from './shape.js';
import { nearest, toPlan, omerBody, proposeOmer, elementProblems } from './rules.js';

const TOL = 10; // cm: two plan readings of the same room differ by a few cm
const len = (room, wall) => (wall === 'N' || wall === 'S' ? room.w : room.d);

/** The ways one room can be laid over another: as it is, mirrored east-west, mirrored north-south, or turned 180°. */
export const VIEWS = {
  same: { wall: { N: 'N', S: 'S', E: 'E', W: 'W' }, flip: {} },
  mirrorX: { wall: { N: 'N', S: 'S', E: 'W', W: 'E' }, flip: { N: 1, S: 1 } },
  mirrorY: { wall: { N: 'S', S: 'N', E: 'E', W: 'W' }, flip: { E: 1, W: 1 } },
  turn: { wall: { N: 'S', S: 'N', E: 'W', W: 'E' }, flip: { N: 1, S: 1, E: 1, W: 1 } },
};

/** What makes a room the room, wall by wall, as seen through one view: its size, the outer stretches and the openings.
 * What stands behind a wall is left out: plan readings of the same room find it differently; the checks run on the copy. */
function shape(room, view) {
  const V = VIEWS[view], walls = {};
  for (const wall of ['N', 'S', 'E', 'W']) {
    const w = room.walls[wall] || {}, L = len(room, wall), f = V.flip[wall];
    const span = ([a, b]) => (f ? [L - b, L - a] : [a, b]);
    walls[V.wall[wall]] = {
      ext: (w.ext || []).map(span).sort((x, y) => x[0] - y[0]),
      openings: (w.openings || []).map(o => [o.type, ...span([o.from, o.to])]).sort((x, y) => x[1] - y[1]),
    };
  }
  // the line of the walls through the same view, clockwise again and from its top left corner
  let p = cornersOf(room).map(([x, y]) => [V.flip.N ? room.w - x : x, V.flip.E ? room.d - y : y]);
  if (!V.flip.N !== !V.flip.E) p.reverse();
  const first = p.reduce((n, q, i) => (q[0] + q[1] < p[n][0] + p[n][1] - 1 ? i : n), 0);
  p = [...p.slice(first), ...p.slice(0, first)];
  return { w: room.w, d: room.d, kind: room.kind || '', line: p, walls };
}
/** The same, number by number within TOL, word by word exactly. */
function same(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOL;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k]));
  return a === b;
}

/** How `other` lies over `room`, or null when they are not the same room. */
export function twinView(room, other) {
  if (!room || !other || room === other) return null;
  const mine = shape(room, 'same');
  return Object.keys(VIEWS).find(v => same(shape(other, v), mine)) || null;
}

/** The rooms that are the same as `key`, each with the view that lays it over: [{key, view}]. */
export function twinsOf(rooms, key) {
  return Object.keys(rooms).filter(k => k !== key).map(k => ({ key: k, view: twinView(rooms[key], rooms[k]) })).filter(t => t.view);
}

/** The elements of one room, laid into its twin: same wall (through the view), same distance along it. In a mirrored twin the
 * unit still stands to the RIGHT of the Omer's pipe, so the Omer may not fit at the mirrored place: then it goes where the
 * mirrored unit stood, or to the first proposed place that breaks no more rules than the original (`shifted` says so). */
export function copyTo(from, to, view, els, { ceiling } = {}) {
  const copy = laid(from, to, view, els.map(({ shifted, ...el }) => el)), i = copy.findIndex(el => el.t === 'omer');
  if (!view.startsWith('mirror') || i < 0) return copy;
  const count = (room, list) => elementProblems(room, list, { ceiling }).reduce((n, p) => n + p.reduce((m, x) => m + (x.level < 0 ? 100 : 1), 0), 0);
  const limit = count(from, els), n = nearest(from, els[i].x, els[i].y), [lo, hi] = omerBody(from, n);
  const other = toPlan(from, { wall: n.wall, s: n.s - lo < hi - n.s ? hi : lo });
  const [swap] = laid(from, to, view, [{ ...els[i], ...other }]);
  const spots = [copy[i], swap, ...proposeOmer(to, { fixed: copy.filter((_, j) => j !== i), ceiling }).map(p => ({ ...copy[i], x: p.x, y: p.y }))];
  const tries = spots.map((o, j) => { const list = copy.map((el, k) => (k === i ? (j ? { ...o, shifted: true } : o) : el)); return [count(to, list), list]; });
  return (tries.find(([c]) => c <= limit) || tries.sort((a, b) => a[0] - b[0])[0])[1];
}
function laid(from, to, view, els) {
  const V = VIEWS[view];
  // the view maps `to`'s walls onto `from`'s; going the other way needs the inverse
  const back = Object.fromEntries(Object.entries(V.wall).map(([a, b]) => [b, a]));
  return els.map(el => {
    if (el.t === 'sprinkler') {
      let px = (el.x - from.x0) * from.k, py = (el.y - from.y0) * from.k;
      if (V.flip.N) px = from.w - px;
      if (V.flip.E) py = from.d - py;
      const wall = back[el.passWall], pass = wall && Number.isFinite(el.passS) ? { passWall: wall, passS: V.flip[wall] ? len(to, wall) - el.passS : el.passS } : {};
      return { ...el, ...pass, x: to.x0 + px / to.k, y: to.y0 + py / to.k };
    }
    const n = nearest(from, el.x, el.y), wall = back[n.wall], s = V.flip[wall] ? len(to, wall) - n.s : n.s;
    return { ...el, ...toPlan(to, { wall, s }) };
  });
}
