// What the drawing screen works on: a plan and its ממ״דים. The demo is one floor of an architect's plan (samplePlan.js); any other scene is
// an uploaded drawing with the rooms the architect approved (src/app/plan.js). Pure functions, no React.
// The sheet is always 1000 units wide and `h` high. Self-check: node src/app/scene.check.js
import SAMPLE from './samplePlan.js';
import { nearest as nearestWall, measure, omerNote, sprinklerPass, CABLE_NOTE, ACPASS_NOTE, KINDS as KIND_NAME } from './rules.js';
import { symbol, noteOf } from './symbols.js';
import { WALL_NAME } from './plan.js';
import { cornersOf, areaOf, heart, inside, outerOf } from './shape.js';

/** A plan that cannot be worked on yet (loading, or its rooms are not approved). */
export const blank = (id, file = '') => ({ id, file, img: '', h: 640, m: 1, keys: [], rooms: {}, boxes: {}, marks: [], name: {}, short: {}, size: {} });

const DEMO_K = 2.65; // cm per unit the marks were designed at

export function fromPlan(id, file, image, plan, img) {
  const k = image.w / 1000, ok = plan.rooms.filter((r) => r.status === 'ok');
  const by = (f) => Object.fromEntries(ok.map((r) => [r.id, f(r)]));
  const name = (r) => (r.by === 'manual' ? 'סימון ידני ' : (KIND_NAME[r.kind] || 'ממ״ד') + ' ') + r.id.slice(1);
  const box = (r) => ({ x: (r.x - image.x) / k, y: (r.y - image.y) / k, w: r.w / k, h: r.d / k });
  return {
    id, file, img, x0: image.x, y0: image.y, k, h: image.h / k, m: DEMO_K / k, keys: ok.map((r) => r.id), boxes: by(box), name: by(name),
    short: by((r) => (r.by === 'manual' ? '+' : '') + r.id.slice(1)), size: by((r) => Math.round(r.w) + '/' + Math.round(r.d)),
    // concrete face to concrete face: a little more than the net area, so the rule for 12 m² applies slightly early
    rooms: by((r) => ({ x0: box(r).x, y0: box(r).y, k, w: r.w, d: r.d, area: areaOf(cornersOf(r)) / 1e4, kind: r.kind || 'mamad', walls: r.walls, ...(r.notch ? { notch: r.notch } : {}), ...(r.shape ? { shape: r.shape } : {}) })),
    marks: ok.map((r) => ({ t: 'sprinkler', apt: r.id, ...middle(r, box(r), k) })), // illustration only, as in the demo
  };
}
/** The sample plan: worked on like an uploaded one, but it has no id, so nothing of it is saved on the server. */
export const DEMO = fromPlan(null, '', SAMPLE.image, SAMPLE, '/plans/sample-floor.webp');

/**
 * Stretches of wall the architect marked as inner (a room behind them, not open air), over what the plan reading found.
 * inner = {room: [{wall, a, b}]}; each wall keeps what was found as extAuto, so a mark can be taken back.
 */
export function withInner(scene, inner) {
  if (!scene.rooms) return scene;
  const rooms = Object.fromEntries(Object.entries(scene.rooms).map(([k, r]) => {
    if (!r.walls) return [k, r];
    const marks = (inner && inner[k]) || [];
    const walls = Object.fromEntries(Object.entries(r.walls).map(([w, v]) => {
      const auto = v.extAuto || v.ext || [];
      return [w, { ...v, extAuto: auto, ext: auto.filter(([a, b]) => !marks.some((m) => m.wall === w && m.a === a && m.b === b)) }];
    }));
    return [k, { ...r, walls }];
  }));
  return { ...scene, rooms };
}
/** The scene with what the architect told about single rooms: a ceiling height of its own (cm), the elements already in it, 8" air pipes. */
export function withOwn(scene, ceil = {}, has = {}, pipe = {}) {
  if (!scene.rooms) return scene;
  return { ...scene, rooms: Object.fromEntries(Object.entries(scene.rooms).map(([k, r]) => [k, { ...r, ceiling: ceil[k] || null, has: has[k] || [], pipe: pipe[k] === 8 ? 8 : 4 }])) };
}
/** The stretch of the room's wall that a point of the plan stands on, as found by the plan reading: {wall, s, a, b, ext, marked}. */
export function wallStretch(room, at, inner) {
  if (!room || !room.walls) return null;
  const n = nearestWall(room, at.x, at.y), v = room.walls[n.wall] || {};
  const hit = (v.extAuto || v.ext || []).find(([a, b]) => n.s >= a - 0.5 && n.s <= b + 0.5);
  if (!hit) return { wall: n.wall, s: n.s, ext: false, marked: false };
  const marked = !!(inner || []).find((m) => m.wall === n.wall && m.a === hit[0] && m.b === hit[1]);
  return { wall: n.wall, s: n.s, a: hit[0], b: hit[1], ext: !marked, marked };
}
const line = (room, p) => 'M' + p.map(([x, y]) => (room.x0 + x / room.k).toFixed(2) + ' ' + (room.y0 + y / room.k).toFixed(2)).join('L') + 'Z';
/** The room's inner faces as SVG path data, in the sheet's units. */
export const roomPath = (room) => line(room, cornersOf(room));
/** The same with its walls. 38 cm covers an outer wall whose thickness is not known. */
export const wallsPath = (room) => line(room, outerOf(room, (w) => (room.walls && room.walls[w] && room.walls[w].thick) || 38));
/** Is a point of the sheet inside the room's own walls? */
export const inRoom = (room, x, y) => inside(cornersOf(room), (x - room.x0) * room.k, (y - room.y0) * room.k);

/** The middle of the room, or of its widest part when it is not a rectangle. */
function middle(r, b, k) {
  const [x, y] = heart(r);
  return { x: b.x + x / k, y: b.y + y / k };
}

/**
 * Placed elements as the DXF export wants them: cm on the plan, y down, turned when their wall runs up and down, with
 * their height and the corner their distance is measured from (rules.js measure).
 */
export function toCm(scene, placed, meta, ceiling) {
  const cm = (q) => ({ x: scene.x0 + q.x * scene.k, y: scene.y0 + q.y * scene.k });
  return placed.map((p) => {
    const room = scene.rooms[p.apt], c = meta(p.t, room);
    if (!room) return { code: c.code, color: c.color, shape: c.shape, dim: c.dim, ...cm(p) };
    const n = nearestWall(room, p.x, p.y), pass = sprinklerPass(room, p, ceiling);
    const { ref, at, ...m } = pass ? { cm: pass.cm, h: pass.h, below: pass.below, ref: pass.ref, at: pass.at, inside: pass.inside, wall: WALL_NAME[pass.wall] } : measure(room, p, ceiling);
    // the very shapes the drawing screen shows (symbols.js), so that the file is what the architect saw
    const pt = ([x, y]) => { const q = cm({ x, y }); return [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]; };
    const ring = (s) => Array.from({ length: 24 }, (_, i) => [s.cx + s.r * Math.cos(i * Math.PI / 12), s.cy + s.r * Math.sin(i * Math.PI / 12)]);
    const draw = symbol(room, p, ceiling).shapes.map((s) => (s.kind === 'circle'
      ? { kind: 'poly', pts: ring(s).map(pt) }
      : { kind: s.kind, pts: s.pts.map(pt), ...(s.fill === true ? { fill: true } : {}) }));
    return { code: c.code, color: c.color, shape: c.shape, dim: c.dim, turn: n.off <= 10 && (n.wall === 'W' || n.wall === 'E'), ...cm(p), ...m, ...(ref ? { ref: cm(ref), at: cm(at) } : {}), draw,
      name: c.name, label: noteOf(p, room) || c.name, room: scene.name[p.apt], ...(p.t === 'omer' ? { guide: omerNote(room, p, ceiling) } : p.t === 'cable' ? { guide: CABLE_NOTE } : p.t === 'acpass' ? { guide: ACPASS_NOTE } : {}), ...(p.t !== 'sprinkler' && n.off <= 10 ? { wall: WALL_NAME[n.wall] } : {}) };
  });
}

/** The rooms as the submission sheet wants them (api/sheet.py): their box in the same units as toCm's elements. */
export function sheetRooms(scene, keys) {
  const cm = (x, y) => ({ x: scene.x0 + x * scene.k, y: scene.y0 + y * scene.k });
  return keys.filter((a) => scene.rooms[a]).map((a) => {
    const r = scene.rooms[a], p = cm(r.x0, r.y0), q = cm(r.x0 + r.w / r.k, r.y0 + r.d / r.k);
    return { id: a, name: scene.name[a], short: scene.short[a], x: p.x, y: p.y, w: q.x - p.x, d: q.y - p.y, size: scene.size[a] || Math.round(r.w) + '/' + Math.round(r.d),
      ...(r.shape || r.notch ? { shape: cornersOf(r).map(([u, v]) => { const c = cm(r.x0 + u / r.k, r.y0 + v / r.k); return [Math.round(c.x * 10) / 10, Math.round(c.y * 10) / 10]; }) } : {}) };
  });
}

/** The room an element dropped at (x, y) belongs to: the nearest one. */
export function nearestRoom(scene, x, y) {
  const far = (b) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
  return scene.keys.map((k) => [k, far(scene.boxes[k])]).sort((a, b) => a[1] - b[1])[0]?.[0];
}

/** The zoom and pan that bring `keys` to the middle of a view of W × H pixels. sheetW = the sheet's width at zoom 1. */
export function focusOn(scene, keys, { W, H, sheetW, left = 0, right = 0, max = 3, around = 130 }) {
  const b = keys.map((k) => scene.boxes[k]), u = sheetW / 1000;
  const x0 = Math.min(...b.map((r) => r.x)), y0 = Math.min(...b.map((r) => r.y)), x1 = Math.max(...b.map((r) => r.x + r.w)), y1 = Math.max(...b.map((r) => r.y + r.h));
  const air = around * scene.m, z = Math.min((W - left - right) / ((x1 - x0 + 2 * air) * u), H / ((y1 - y0 + 2 * air) * u));
  const zoom = Math.max(0.5, Math.min(max / scene.m, z));
  return { zoom, pan: { x: (left - right) / 2 - ((x0 + x1) / 2 - 500) * u * zoom, y: -((y0 + y1) / 2 - scene.h / 2) * u * zoom } };
}
