// The approved rooms of one drawing, as the browser sends them. Only known fields and sane numbers are kept.
const WALLS = ['N', 'E', 'S', 'W'];
const TYPES = ['door', 'window', 'pocket'];
const num = (v, lo, hi) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error('number');
  return Math.round(v * 10) / 10;
};
const list = (v, max, f) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) throw new Error('list');
  return v.map(f);
};
const spans = (v, len) => list(v, 50, ([a, b]) => [num(a, 0, len), num(b, 0, len)]);

function room(r) {
  const w = num(r.w, 50, 3000), d = num(r.d, 50, 3000);
  if (!['pending', 'ok', 'no'].includes(r.status)) throw new Error('status');
  const walls = Object.fromEntries(WALLS.map((k) => {
    const v = r.walls[k], len = k === 'N' || k === 'S' ? w : d;
    return [k, {
      thick: num(v.thick ?? 0, 0, 300), ext: spans(v.ext, len), holes: spans(v.holes, len), behind: spans(v.behind, len),
      ...(['wet', 'shelter'].includes(v.beyond) ? { beyond: v.beyond } : {}), ...(v.slant ? { slant: true } : {}),
      openings: list(v.openings, 20, (o) => {
        if (!TYPES.includes(o.type)) throw new Error('opening');
        return { type: o.type, from: num(o.from, 0, len), to: num(o.to, 0, len), top: o.top == null ? null : num(o.top, 0, 1000) };
      }),
    }];
  }));
  const n = r.notch, shape = list(r.shape, 40, ([x, y]) => [num(x, 0, w), num(y, 0, d)]);
  if (r.shape && shape.length < 3) throw new Error('shape');
  return {
    id: String(r.id).slice(0, 20), by: r.by === 'manual' ? 'manual' : 'auto', edited: !!r.edited, status: r.status,
    kind: ['mamad', 'wet', 'mamak', 'mamak_wet', 'mamam', 'mamam_wet'].includes(r.kind) ? r.kind : 'mamad',
    x: num(r.x, -1e7, 1e7), y: num(r.y, -1e7, 1e7), w, d, walls,
    ...(n ? { notch: { corner: ['NW', 'NE', 'SW', 'SE'].includes(n.corner) ? n.corner : 'NW', w: num(n.w, 0, w), d: num(n.d, 0, d), ...(n.cut ? { cut: true } : {}) } } : {}),
    ...(shape.length ? { shape } : {}),
    check: list(r.check, 20, (t) => String(t).slice(0, 200)),
  };
}

/** -> the plan to store, or null when it makes no sense. `done` only when the scale and every room were decided. */
export function cleanPlan(body, scale) {
  try {
    if (body.scale !== scale) return null;
    const rooms = list(body.rooms, 200, room), scaleOk = body.scaleOk === true;
    const decided = scaleOk && rooms.some((r) => r.status === 'ok') && rooms.every((r) => r.status !== 'pending');
    return { scale, scaleOk, rooms, done: body.done === true && decided, savedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}
