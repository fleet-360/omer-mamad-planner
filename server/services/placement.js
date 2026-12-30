// What stands on the drawing screen for one uploaded plan, as the browser sends it. Only known fields and sane values are kept.
const TYPES = ['vent_in', 'vent_out', 'omer', 'ac8', 'sprinkler', 'cable', 'acpass'];
const STATES = ['idle', 'pending', 'approved', 'rejected'];
const text = (v) => String(v ?? '').slice(0, 200);
const num = (v, lo, hi) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error('number');
  return v;
};
const list = (v, max, f) => {
  if (!Array.isArray(v) || v.length > max) throw new Error('list');
  return v.map(f);
};

// what the architect set for one Omer (src/app/rules.js): cm under the ceiling, the gas pipes' way and where it goes on to, the drain, the version
const ROUTES = ['lowered', 'block', 'channel', 'floor', 'shaft', 'cover'];
const DRAINS = ['service', 'wc', 'shaft', 'balcony', 'kitchen'];
// a sprinkler's passage: the wall it goes through, cm along it
const pass = (p) => (p.t === 'sprinkler' && ['N', 'E', 'S', 'W'].includes(p.passWall) && Number.isFinite(p.passS) ? { passWall: p.passWall, passS: num(p.passS, 0, 10000) } : {});
const omer = (p) => (p.t !== 'omer' ? {} : {
  ...(p.drop ? { drop: num(p.drop, 30, 60) } : {}), ...(ROUTES.includes(p.route) ? { route: p.route } : {}), ...(ROUTES.includes(p.route2) ? { route2: p.route2 } : {}), ...(DRAINS.includes(p.drain) ? { drain: p.drain } : {}), ...(['L', 'R', 'S'].includes(p.dev) ? { dev: p.dev } : {}),
});

/** plan = the approved rooms (services/plan.js). -> the placement to store, or null when it makes no sense */
export function cleanPlacement(body, plan) {
  try {
    const keys = plan.rooms.filter((r) => r.status === 'ok').map((r) => r.id);
    const known = (k) => { if (!keys.includes(k)) throw new Error('room'); return k; };
    const type = (t) => { if (!TYPES.includes(t)) throw new Error('type'); return t; };
    const state = (v) => (STATES.includes(v) ? v : 'idle');
    return {
      placed: list(body.placed, 2000, (p) => ({ t: type(p.t), apt: known(p.apt), x: num(p.x, -100, 1100), y: num(p.y, -100, 1e5), ...(p.manual ? { manual: true } : {}), ...omer(p), ...pass(p) })),
      apt: Object.fromEntries(keys.map((k) => [k, state(body.apt?.[k])])),
      blocked: Object.fromEntries(keys.map((k) => [k, list(body.blocked?.[k] ?? [], 20, (b) => ({ t: type(b.t), name: text(b.name), why: text(b.why) }))])),
      result: body.result === true,
      // one room's own ceiling height (cm), and the elements the architect marked as already in it
      ceil: Object.fromEntries(keys.filter((k) => body.ceil?.[k]).map((k) => [k, num(body.ceil[k], 150, 600)])),
      has: Object.fromEntries(keys.filter((k) => body.has?.[k]).map((k) => [k, [...new Set(list(body.has[k], 6, type))]])),
      pipe: Object.fromEntries(keys.filter((k) => body.pipe?.[k] === 8).map((k) => [k, 8])), // 8" air pipes; 4" is the usual
      // stretches of wall the architect marked as inner, over what the plan reading found (src/app/scene.js withInner)
      inner: Object.fromEntries(keys.map((k) => [k, list(body.inner?.[k] ?? [], 20, (w) => {
        if (!['N', 'E', 'S', 'W'].includes(w.wall)) throw new Error('wall');
        return { wall: w.wall, a: num(w.a, -10, 10000), b: num(w.b, -10, 10000) };
      })])),
    };
  } catch {
    return null;
  }
}
