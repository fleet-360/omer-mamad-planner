// Wall elevations (פריסות): each wall of a ממ״ד seen from inside the room, with its openings and the elements at their
// heights. The browser works out the numbers (the rules already know every wall, height and distance); the sheets
// (api/elev.py) only draw them. Along a wall, a = cm from the left end as seen from inside, facing the wall.
import { nearest, measure, omerBody, sprinklerPass, sleeveOf, RULES, ceilingParts } from './rules.js';
import { WALL_NAME, TYPE_NAME } from './plan.js';
import { noteOf } from './symbols.js';
import { reach, stretches } from './shape.js';

const ORDER = ['N', 'E', 'S', 'W'];
// facing N the room's east is on the right (s grows to the right); facing S or W it is the other way round
const flips = wall => wall === 'S' || wall === 'W';
const r1 = n => Math.round(n * 10) / 10;

/** -> [{room, short, ceiling, low, walls: [{key, name, len, openings: [{type, label, a, b, top}], els: [{code, name, a, h, d, pipes, body}]}]}] */
export function elevations(scene, keys, placed, meta, ceiling) {
  return keys.filter(k => scene.rooms[k]).map(k => {
    const room = scene.rooms[k], { cm, low } = ceilingParts(ceiling, room), mine = placed.filter(p => p.apt === k).map(p => {
      const pass = sprinklerPass(room, p, ceiling); // of a sprinkler only its passage is on a wall, once a wall was chosen for it
      return p.t === 'sprinkler' ? pass && { p, n: { ...pass, off: 0 }, m: pass } : { p, n: nearest(room, p.x, p.y), m: measure(room, p, ceiling) };
    }).filter(Boolean);
    const walls = ORDER.map(wall => {
      const [from, to] = reach(room, wall), one = stretches(room, wall), side = one[0].sides[0];
      const long = one.length === 1 && one[0].sides.length === 1 && one[0].slant ? side.len / (side.to - side.from || 1) : 1; // a wall at an angle, along its own face
      const L = (to - from) * long, at = s => (flips(wall) ? to - s : s - from) * long;
      const span = (a, b) => { const x = [at(a), at(b)].sort((p, q) => p - q); return [r1(x[0]), r1(x[1])]; };
      const openings = ((room.walls[wall] || {}).openings || []).map(o => {
        const [a, b] = span(o.from, o.to);
        return { type: o.type, label: TYPE_NAME[o.type] || o.type, a, b, top: o.top || (o.type === 'door' ? 200 : 210) };
      });
      const els = mine.filter(x => x.n.wall === wall && x.n.off <= RULES.onWall).map(({ p, n, m }) => {
        const c = meta(p.t, room) || {}, d = sleeveOf(room, p.t), label = p.t === 'sprinkler' ? c.name : noteOf(p, room);
        const pipes = p.t === 'ac8' ? [n.s - RULES.between8 / 2, n.s + RULES.between8 / 2] : [n.s];
        return { code: c.code || p.t, name: c.name || p.t, label: label || c.name || p.t, a: r1(at(n.s)), h: m.h, d, pipes: pipes.map(s => r1(at(s))),
          ...(m.cm != null ? { cm: m.cm } : {}), ...(p.t === 'omer' ? { body: span(...omerBody(room, { wall, s: n.s })) } : {}) };
      }).sort((a, b) => a.a - b.a);
      return { key: wall, name: WALL_NAME[wall], len: r1(L), openings, els };
    });
    return { room: scene.name[k], short: scene.short[k], ceiling: cm, ...(low ? { low } : {}), walls };
  });
}
