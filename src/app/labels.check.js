// node src/app/labels.check.js: on every room of the sample floor, no name stands on another, on an element or on the room's tag.
import assert from 'node:assert/strict';
import { DEMO } from './scene.js';
import { propose, proposeOmer, required } from './rules.js';
import { symbol } from './symbols.js';
import { cross, place, placeNumbers, shared, spots, through, wrap } from './labels.js';

assert.equal(shared({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }), 25);
assert.equal(shared({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 5, h: 5 }), 0);
assert.ok(through([0, 0, 100, 0], { x: 40, y: -5, w: 20, h: 10 }) > 0 && through([0, 0, 100, 0], { x: 40, y: 5, w: 20, h: 10 }) === 0);
assert.deepEqual(wrap('אחת שתיים שלוש', 10), ['אחת שתיים', 'שלוש']);

assert.ok(cross([0, 0, 10, 10], [0, 10, 10, 0]) && !cross([0, 0, 10, 0], [0, 5, 10, 5]));
// numbers of dimensions that meet in a corner stand apart, on their own lines when there is room
const nums = placeNumbers([{ id: 'a', line: [0, 10, 60, 10], w: 20, h: 10 }, { id: 'b', line: [30, 0, 30, 60], w: 20, h: 10 }]);
assert.equal(shared(nums.a.box, nums.b.box), 0);
assert.equal(nums.b.x, 30);

const bounds = (pts) => { const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]); return { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; };
for (const key of DEMO.keys) {
  const room = DEMO.rooms[key], needs = required({ hvac: 'מיני מרכזי + עילי בממ״ד', sprinkler: true });
  const omer = { ...proposeOmer(room)[0], t: 'omer' }, els = [omer, ...propose(room, { needs, fixed: [omer] }).placed];
  for (const px of [230, 290, 420]) { // the room's width on the screen, from the narrowest that shows names
    const upx = room.w / room.k / px, fs = 12.5 * upx, syms = els.map((e) => symbol(room, e));
    const labels = syms.map((s, i) => {
      const n = s.note.lines, o = symbol(room, els[i], undefined, { noteAt: 0 }).note, u = symbol(room, els[i], undefined, { noteAt: 0, noteU: 100 }).note, v = symbol(room, els[i], undefined, { noteAt: 100 }).note;
      return { id: i, from: [s.x, s.y], w: Math.max(...n.map((l) => l.length)) * fs * 0.62 + fs, h: (n.length - 1) * fs * 1.25 + fs * 1.45,
        spots: spots((a, b) => [o.x + (u.x - o.x) * a / 100 + (v.x - o.x) * b / 100, o.y + (u.y - o.y) * a / 100 + (v.y - o.y) * b / 100]) };
    });
    const tag = { x: room.x0, y: room.y0 - 45 * upx, w: 170 * upx, h: 36 * upx }, blocks = syms.map((s) => bounds(s.hit));
    const at = place(labels, { blocks, tags: [tag], rooms: [{ x: room.x0, y: room.y0, w: room.w / room.k, h: room.d / room.k }] });
    const boxes = labels.map((l) => ({ x: at[l.id].x - l.w / 2, y: at[l.id].y - l.h / 2, w: l.w, h: l.h }));
    boxes.forEach((b, i) => {
      assert.ok(boxes.slice(0, i).every((c) => shared(b, c) === 0), `${key} at ${px}px: two names on one another`);
      assert.ok(shared(b, tag) === 0, `${key} at ${px}px: a name on the room's tag`);
      assert.ok(through([...labels[i].from, at[i].x, at[i].y], tag, 24) === 0, `${key} at ${px}px: a line across the room's tag`);
      assert.ok(blocks.every((c) => shared(b, c) < 0.02 * b.w * b.h), `${key} at ${px}px: a name on an element`);
    });
  }
}
console.log('labels ok');
