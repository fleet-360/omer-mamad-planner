// Where the names of the elements stand on the drawing: never one on another, and clear of the elements, their dimensions
// and the room's own tag. Around the room comes first, so that what the architect wrote inside it can still be read.
// Pure functions, no React. Self-check: node src/app/labels.check.js

/** Boxes are {x, y, w, h}, x/y the top left corner. -> the area two of them share. */
export const shared = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** How much of the line from (x1, y1) to (x2, y2) runs through a box, 0..1. */
export function through([x1, y1, x2, y2], b, n = 12) {
  let hits = 0;
  for (let i = 1; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n;
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) hits++;
  }
  return hits / n;
}

/** Two lines [x1, y1, x2, y2] that cross one another. */
export function cross([a, b, c, d], [e, f, g, h]) {
  const side = (x1, y1, x2, y2, x, y) => Math.sign((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1));
  return side(a, b, c, d, e, f) * side(a, b, c, d, g, h) < 0 && side(e, f, g, h, a, b) * side(e, f, g, h, c, d) < 0;
}

const ALONG = [0, 45, -45, 90, -90, 140, -140, 190, -190, 240, -240];
const OFF = [62, 90, 120, 155, 190, 230, 280, -70, -95, -125, -160, -200, -245];

/** The places a name may take. at(u, v) = the point u cm along the wall and v cm into the room (minus: out of it). */
export const spots = (at) => OFF.flatMap((v) => ALONG.map((u) => { const [x, y] = at(u, v); return { x, y, far: Math.hypot(u, v) }; }));

/**
 * labels = [{id, from: [x, y], w, h, spots}] (w, h of the box, spots = its middle); blocks = boxes to keep clear of;
 * lines = the dimensions, better not crossed; tags = the rooms' own tags: neither a name nor its line may cross one;
 * rooms = boxes better left readable; view = what is seen on the screen, or null.
 * -> {id: {x, y}}, the middle of each box. Each takes its best place in turn, and then again with all the others in place.
 */
export function place(labels, { blocks = [], tags = [], lines = [], rooms = [], view = null } = {}) {
  const at = {}, box = (l, s) => ({ x: s.x - l.w / 2, y: s.y - l.h / 2, w: l.w, h: l.h });
  for (let round = 0; round < 4; round++) {
    let moved = false;
    for (const l of labels) {
      const others = labels.filter((o) => o !== l && at[o.id]).map((o) => ({ b: box(o, at[o.id]), line: [...o.from, at[o.id].x, at[o.id].y] }));
      let best = null;
      for (const s of l.spots) {
        const b = box(l, s), area = b.w * b.h, line = [...l.from, s.x, s.y];
        let cost = s.far * 0.1;
        for (const r of rooms) cost += 35 * shared(b, r) / area;
        if (view) cost += 3000 * (1 - shared(b, view) / area);
        for (const k of blocks) {
          const own = l.from[0] >= k.x && l.from[0] <= k.x + k.w && l.from[1] >= k.y && l.from[1] <= k.y + k.h; // the line starts on its own element
          cost += 1500 * shared(b, k) / area + (own ? 0 : 400 * through(line, k, 24));
        }
        for (const k of tags) cost += 8000 * shared(b, k) / area + (shared(b, k) ? 2000 : 0) + 1200 * through(line, k, 24);
        for (const o of others) cost += 4000 * shared(b, o.b) / area + 60 * through(line, o.b) + 60 * through(o.line, b) + (cross(line, o.line) ? 60 : 0);
        for (const d of lines) if (cross(line, d)) cost += 30;
        if (!best || cost < best.cost) best = { cost, x: s.x, y: s.y };
      }
      if (!at[l.id] || at[l.id].x !== best.x || at[l.id].y !== best.y) { at[l.id] = { x: best.x, y: best.y }; moved = true; }
    }
    if (!moved) break;
  }
  return at;
}

/**
 * Where the number of each dimension stands: on its own line, or just beside or past its end when the line is short, never
 * on another number, an element or a mark. dims = [{id, line: [x1, y1, x2, y2], w, h}] (box of the number as it reads
 * along the line); blocks = boxes to keep clear of. -> {id: {x, y, box}}, x/y the middle.
 */
export function placeNumbers(dims, blocks = []) {
  const at = {};
  for (let round = 0; round < 3; round++) for (const d of dims) {
    const [x1, y1, x2, y2] = d.line, len = Math.hypot(x2 - x1, y2 - y1) || 1, u = [(x2 - x1) / len, (y2 - y1) / len], v = [-u[1], u[0]];
    const w = Math.abs(u[0]) * d.w + Math.abs(u[1]) * d.h, h = Math.abs(u[0]) * d.h + Math.abs(u[1]) * d.w, tries = [];
    if (len > d.w * 1.25) for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) if (Math.min(t, 1 - t) * len > d.w * 0.55) tries.push([t * len, 0, Math.abs(t - 0.5)]);
    for (const side of [1, -1]) for (const t of [0.5, 0.25, 0.75]) tries.push([t * len, side * d.h * 0.75, 1 + Math.abs(t - 0.5)]);
    tries.push([len + d.w * 0.75, 0, 1.2], [-d.w * 0.75, 0, 1.6]);
    let best = null;
    for (const [a, b, far] of tries) {
      const x = x1 + u[0] * a + v[0] * b, y = y1 + u[1] * a + v[1] * b, box = { x: x - w / 2, y: y - h / 2, w, h };
      let cost = far;
      for (const k of blocks) cost += 12 * shared(box, k) / (w * h);
      for (const o of dims) if (o !== d) cost += (at[o.id] ? 40 * shared(box, at[o.id].box) / (w * h) : 0) + 5 * through(o.line, box, 40);
      if (!best || cost < best.cost) best = { cost, x, y, box };
    }
    at[d.id] = { x: best.x, y: best.y, box: best.box };
  }
  return at;
}

/** A sentence cut into lines of at most n letters. */
export function wrap(text, n = 34) {
  const out = [''];
  for (const w of String(text).split(' ')) {
    const last = out[out.length - 1];
    if (last && last.length + w.length + 1 > n) out.push(w); else out[out.length - 1] = last ? last + ' ' + w : w;
  }
  return out;
}
