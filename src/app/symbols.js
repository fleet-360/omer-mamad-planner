// How each ממ״ד element is drawn on the plan: to scale, in the sheet's own units, as Oren and the architects mark it on
// their plans: a sleeve across the wall with the pipe's axis through it, the Omer unit as a
// filled rectangle on the inner face, a leader to a short note with the height. api/dxf.py draws the same in the DXF.
// Pure functions, no React. Self-check: node src/app/symbols.check.js
import { nearest, toPlan, measure, omerBody, sprinklerPass, sleeveOf, sized, RULES } from './rules.js';

const UNIT = RULES.omerUnit;  // the unit along the wall, cm, to the right of the Omer's pipe (rules.js omerBody)
const DEPTH = 20;  // the unit off the wall, cm
const SLEEVE = RULES.sleeve; // cm across, from catalog.js dim
const AXES = { N: [[1, 0], [0, 1]], S: [[1, 0], [0, -1]], W: [[0, 1], [1, 0]], E: [[0, 1], [-1, 0]] }; // along, into the room

/** Short names for the notes, in the words used on the plans ("צ.א 4״ שחרור אויר", "מעבר כבילה H=2.25"). */
export const NOTE = {
  vent_in: 'כניסת אוויר 4״', vent_out: 'שחרור אוויר 4״', omer: 'התקן עומר', ac8: '2 × 8״ מיזוג', cable: 'מעבר כבילה', sprinkler: 'ספרינקלר · להמחשה', acpass: 'מעבר מזגן 4״',
};
/** The name on a note; the Omer says which indoor unit it serves, once that is known (el.unit). */
export const noteOf = (el, room) => NOTE[el.t] && sized(room, el.t, NOTE[el.t]) + (el.unit ? ' · יחידה ' + el.unit : '');
/** The height line of a note: centre above the finished floor; the Omer (as Oren writes it) and the passages under the ceiling. */
export function heightNote(m) {
  if (m.h == null) return '';
  return m.below != null ? `H = ‎-${m.below} מתחתית ${m.lowered ? 'ההנמכה' : 'התקרה'} (${m.h})` : `H = ${m.h}`;
}

/**
 * One element as drawing parts. el = {t, x, y}; room = rules.js room (k = cm per sheet unit); noteAt = how far into the
 * room its note stands, cm (further out when it would cover another note); dimAt = the same for its dimension line.
 * -> {x, y, wall, shapes: [{kind: 'poly'|'line'|'circle', ...}], note: {x, y, lines, side}, leader: [x1, y1, x2, y2],
 *     dim: {x1, y1, x2, y2, tx, ty, text, ext: [[x, y, x, y], ...]} | null, hit: [[x, y], ...]}
 * Shapes are in sheet units; `fill: true` = filled with the element's colour.
 */
export function symbol(room, el, ceiling, { noteAt = 62, noteU = 0, dimAt = 22 } = {}) {
  const k = room.k, n = nearest(room, el.x, el.y), onWall = n.off <= RULES.onWall || el.t === 'sprinkler';
  const base = el.t !== 'sprinkler' && onWall ? toPlan(room, n) : { x: el.x, y: el.y };
  const [U, V] = AXES[n.wall], thick = (room.walls[n.wall] && room.walls[n.wall].thick) || 25;
  const P = (u, v) => [base.x + (U[0] * u + V[0] * v) / k, base.y + (U[1] * u + V[1] * v) / k];
  const box = (u0, u1, v0, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  const pass = sprinklerPass(room, el, ceiling), m = pass || measure(room, el, ceiling), shapes = []; // a sprinkler's dimension is that of its passage
  const sleeve = (u, w) => {
    shapes.push({ kind: 'poly', pts: box(u - w / 2, u + w / 2, -thick, 0), fill: 'soft' });
    shapes.push({ kind: 'line', pts: [P(u, -thick - 14), P(u, 22)], axis: true }); // the pipe's axis across the wall
  };
  const arrow = (from, to) => { // air in or out, beside the sleeve
    const [a, b] = [P(0, from), P(0, to)], dir = Math.sign(to - from);
    shapes.push({ kind: 'line', pts: [a, b] });
    shapes.push({ kind: 'poly', pts: [P(-4, to - dir * 7), b, P(4, to - dir * 7)], fill: true });
  };

  if (el.t === 'sprinkler') {
    shapes.push({ kind: 'circle', cx: base.x, cy: base.y, r: 12 / k, dash: true });
    shapes.push({ kind: 'line', pts: [[base.x - 16 / k, base.y], [base.x + 16 / k, base.y]] }, { kind: 'line', pts: [[base.x, base.y - 16 / k], [base.x, base.y + 16 / k]] });
    if (pass) { // the sleeve in the wall, and the pipe from it to the head: square to the wall, then along it
      const [Q, R] = AXES[pass.wall], t = (room.walls[pass.wall] && room.walls[pass.wall].thick) || 25;
      const at = (u, v) => [pass.at.x + (Q[0] * u + R[0] * v) / k, pass.at.y + (Q[1] * u + R[1] * v) / k];
      shapes.push({ kind: 'poly', pts: [at(-5, -t), at(5, -t), at(5, 0), at(-5, 0)], fill: 'soft' }, { kind: 'line', pts: [at(0, -t - 14), at(0, 0)], axis: true });
      shapes.push({ kind: 'line', pts: [at(0, 0), Q[0] ? [pass.at.x, base.y] : [base.x, pass.at.y], [base.x, base.y]], dash: true });
    }
  } else if (el.t === 'omer') {
    const [lo, hi] = omerBody(room, n);
    shapes.push({ kind: 'poly', pts: box(lo - n.s, hi - n.s, 0, DEPTH), fill: true });
    shapes.push({ kind: 'line', pts: [P(0, -thick - 14), P(0, DEPTH + 10)], axis: true });
    shapes.push({ kind: 'poly', pts: box(-SLEEVE.omer / 2, SLEEVE.omer / 2, -thick, 0), fill: 'soft' });
  } else if (el.t === 'ac8') {
    sleeve(-RULES.between8 / 2, SLEEVE.ac8);
    sleeve(RULES.between8 / 2, SLEEVE.ac8);
  } else {
    sleeve(0, sleeveOf(room, el.t));
    if (el.t === 'vent_in') arrow(8, 30); // into the room
    if (el.t === 'vent_out') arrow(30, 8); // out through the wall
  }

  // the note: off the wall into the room, its leader from the element
  // noteU moves it along the wall, so that notes of elements close to one another stand clear of each other
  const [lx, ly] = el.t === 'sprinkler' ? [base.x + (26 + noteU) / k, base.y - (26 + noteAt - 62) / k] : P(noteU, noteAt);
  const lines = [noteOf(el, room), (pass ? 'מעבר: ' : '') + heightNote(m)].filter(Boolean);
  // a dimension from the corner, drawn inside the room
  let dim = null;
  if (m.ref && m.cm >= 1) {
    const [U, V] = AXES[pass ? pass.wall : n.wall], off = dimAt, a = [m.ref.x + V[0] * off / k, m.ref.y + V[1] * off / k], b = [m.at.x + V[0] * off / k, m.at.y + V[1] * off / k];
    dim = { x1: a[0], y1: a[1], x2: b[0], y2: b[1], tx: (a[0] + b[0]) / 2 + V[0] * 7 / k, ty: (a[1] + b[1]) / 2 + V[1] * 7 / k, text: String(m.cm), vertical: U[0] === 0,
      ext: [[m.ref.x, m.ref.y, a[0] + V[0] * 5 / k, a[1] + V[1] * 5 / k], [m.at.x, m.at.y, b[0] + V[0] * 5 / k, b[1] + V[1] * 5 / k]] };
  }
  const reach = el.t === 'ac8' ? 48 : 16;
  return { x: base.x, y: base.y, wall: n.wall, onWall, shapes, note: { x: lx, y: ly, lines }, leader: [base.x, base.y, lx, ly], dim, m,
    hit: el.t === 'sprinkler' ? box(-18, 18, -18, 18) : el.t === 'omer' ? box(Math.min(omerBody(room, n)[0] - n.s, -SLEEVE.omer / 2) - 7, Math.max(omerBody(room, n)[1] - n.s, SLEEVE.omer / 2) + 7, -thick - 8, DEPTH + 8) : box(-reach, reach, -thick - 10, 34) };
}

/** SVG path data for a list of points, closed or open. */
export const path = (pts, closed) => pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join('') + (closed ? 'Z' : '');
