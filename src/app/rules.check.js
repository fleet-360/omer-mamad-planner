// Self-check of the placement rules: node src/app/rules.check.js
import assert from 'node:assert/strict';
import { ROOMS, MARKS, meta } from './catalog.js';
import { omerNote, deviceOf, countDevices, check, neededIn, propose, required, snap, toPlan, mirror, ceilingOf, proposeOmer, omerNames, measure, wallGaps, sprinklerPass, passWalls, heightOf, productNote, elementProblems, wallZones, rulesFor, sleeveOf, SOURCE, omerBody, gasRoute, unblock, ROUTE_NOTE, lowestCeiling, nearest } from './rules.js';

const A = ROOMS.A, at = (t, wall, s, room = A) => ({ t, ...toPlan(room, { wall, s }) });
const fails = (els, opt) => check(A, els, opt).filter(c => c.level < 0).map(c => c.rule);
const warns = (els, opt) => check(A, els, opt).filter(c => c.level === 0).map(c => c.rule);
const only = { needs: [] };

// what the architect drew on plan B2 passes: air in 40 from the corner, 8" pipes at 25 + 60, cable 42 further, Omer at 156
const drawn = [at('vent_in', 'N', 40), at('ac8', 'S', 55), at('cable', 'S', 127), at('omer', 'W', 156)];
assert.deepEqual(fails(drawn, only), []);

// proposals: legal in both rooms, for every AC method, and close to the architect's own choice
for (const [k, room] of Object.entries(ROOMS)) for (const hvac of ['מיני מרכזי', 'מיני מרכזי + עילי בממ״ד', 'מזגן בודד']) {
  const needs = required({ hvac }), fixed = MARKS.filter(m => m.apt === k && m.t === 'omer' && needs.includes('omer'));
  const p = propose(room, { needs, fixed });
  assert.deepEqual(p.blocked, []);
  assert.deepEqual(check(room, [...fixed, ...p.placed], { needs }).filter(c => c.level < 1), []);
}
const p = propose(A, { needs: required({ hvac: 'מיני מרכזי' }) }).placed, pos = t => p.find(e => e.t === t);
assert.equal(pos('ac8').wall + pos('ac8').s, 'S55');
assert.equal(pos('vent_in').wall + pos('vent_in').s, 'N40');
assert.equal(pos('cable').wall, 'S');
assert.ok(Math.abs(pos('cable').s - 127) <= 5);

// each rule, broken on purpose
assert.deepEqual(fails([at('vent_in', 'N', 30)], only), ['corner']);
assert.deepEqual(fails([at('vent_in', 'N', 150)], only), ['corner']);
assert.deepEqual(fails([at('vent_out', 'S', 54)], only), ['overdoor']);
assert.deepEqual(fails([at('cable', 'S', 105)], only), ['opening']);
assert.deepEqual(fails([at('cable', 'N', 200)], only), ['inner']);
assert.deepEqual(fails([at('cable', 'S', 200), at('vent_out', 'S', 285), at('cable', 'S', 230)], only), ['between']);
assert.deepEqual(fails([at('vent_in', 'N', 40), at('vent_out', 'W', 100)], only), ['inout']);
assert.deepEqual(fails([at('vent_in', 'N', 40), at('vent_out', 'N', 350)], only), ['inout']);
assert.deepEqual(fails([{ t: 'cable', x: 860, y: 210 }], only), ['wall']);
// a pipe behind the unit (110 cm to the right of the Omer's pipe, seen from inside: on the west wall, towards the north): blocked, from the unit's size, not from a regulation
assert.deepEqual(fails([at('omer', 'W', 156), at('cable', 'W', 100)], only), ['body']);
assert.deepEqual(check(A, [at('omer', 'W', 156), at('cable', 'W', 100)], only).find(c => c.rule === 'body').tags, ['אורנים · התקן עומר']);
// the exhaust pipe at 1.90 passes under the unit (Oren lowers it there on 7 plans); under a ceiling too low for that it is blocked again
assert.deepEqual(fails([at('omer', 'W', 156), at('vent_out', 'W', 100)], only), []);
assert.deepEqual(fails([at('omer', 'W', 156), at('vent_out', 'W', 100)], { ...only, ceiling: 240 }), ['body']);
assert.deepEqual(fails([{ ...at('omer', 'W', 156), drop: 60 }, at('vent_out', 'W', 100)], { ...only, ceiling: 250 }), ['body']);
// allowed, but the automatic plan takes a free stretch of wall first
for (const room of [A, ROOMS.B]) for (const o of proposeOmer(room)) for (const v of propose(room, { fixed: [{ t: 'omer', x: o.x, y: o.y }] }).placed) {
  const n = nearest(room, v.x, v.y), [lo, hi] = omerBody(room, o);
  assert.ok(n.wall !== o.wall || n.s < lo || n.s > hi, `${v.t} under the unit`);
}
// the device's underside, 200 over the floor at least: 38 + 17 under the ceiling, so 255 is the lowest one; warned, never blocked
{
  const low = (el, o) => check(A, [el], { ...only, ...o }).filter(c => c.rule === 'low').map(c => c.level), om = at('omer', 'W', 156);
  assert.deepEqual([250, 254, 255, 270].map(c => low(om, { ceiling: c })), [[0], [0], [1], [1]]);
  assert.ok(check(A, [om], { ...only, ceiling: 250 }).some(c => /195 ס״מ מהרצפה/.test(c.text) && /255/.test(c.text)));
  assert.deepEqual(low({ ...om, drop: 50 }, { ceiling: 260 }), [0]);
  assert.deepEqual(low(om, { ceiling: { cm: 280, low: 250 } }), [0]); // counted from the lowered ceiling, as the Omer is
  assert.deepEqual([low(om, {}), low(om, { ceiling: 250, assumed: true })], [[], []]); // a height nobody typed is asked for instead
  assert.equal(lowestCeiling({ ...A, kind: 'mamam' }), 262);
  assert.ok(proposeOmer(A, { ceiling: 250 }).every(p => !p.warns.length), 'it says nothing about the place on the wall');
}
assert.deepEqual(fails([at('omer', 'W', 156), at('vent_out', 'W', 230)], only), []); // on its left, 74 from its pipe
assert.deepEqual(fails([], { needs: ['cable'] }), ['missing']);
// Omer 20-24 cm from a corner warns (regulation 214(a)(5): 15 from the sleeve's edge; the guide: 25), under 20 blocks; on an outside wall it warns
assert.deepEqual([fails([at('omer', 'S', 360)], only), warns([at('omer', 'S', 360)], only)], [[], ['corner']]);
assert.deepEqual(fails([at('omer', 'S', 370)], only), ['corner']);
assert.deepEqual(fails([at('omer', 'S', 363)], only), ['corner']);
assert.ok(warns([at('omer', 'S', 357)], only).includes('corner'));
assert.ok(check(A, [at('omer', 'S', 357)], only).some(c => c.rule === 'corner' && /214/.test(c.text) && /214/.test(c.source)));
// air in through an inner wall and out through an outside wall: not allowed (regulation 214(a)(3)(c)); the other way round is fine
assert.ok(check(A, [at('vent_in', 'S', 300), at('vent_out', 'N', 50)], only).some(c => c.rule === 'inout' && c.level < 0 && /214/.test(c.text)));
assert.ok(!check(A, [at('vent_in', 'N', 40), at('vent_out', 'S', 330)], only).some(c => c.rule === 'inout' && /214/.test(c.text)));
// a sprinkler passage on an outside wall: every approved product is for inner walls only; in the room it is an illustration
assert.deepEqual(fails([at('sprinkler', 'N', 200)], only), ['sprinkler']);
assert.deepEqual(fails([{ t: 'sprinkler', x: A.x0 + A.w / A.k / 2, y: A.y0 + A.d / A.k / 2 }], only), []);
assert.equal(elementProblems(A, [at('sprinkler', 'N', 200)])[0][0].level, -1);
assert.deepEqual(warns([at('omer', 'N', 200)], only), ['inner']);
// the Omer above the door: warned, not blocked, until Oren decides
assert.deepEqual([fails([at('omer', 'S', 54)], only), warns([at('omer', 'S', 54)], only)], [[], ['opening', 'body']]); // and 54 cm are not enough for the unit
// proposing the Omer: facing the block wall behind the room first (Oren's own mark here is at 178), never on the window's wall,
// and never a place with a warning while the room has a valid one
const plain = { ...A, walls: Object.fromEntries(Object.entries(A.walls).map(([w, v]) => [w, { ...v, behind: undefined }])) };
for (const room of [A, ROOMS.B, plain]) {
  const list = proposeOmer(room), windowWall = Object.keys(room.walls).find(w => (room.walls[w].openings || []).some(o => o.type === 'window'));
  assert.equal(list.length, 3);
  assert.ok(list.every(c => c.wall !== windowWall && c.why));
  assert.deepEqual(list.map(c => c.warns.length), [0, 0, 0]);
  assert.equal(new Set(omerNames(list, { N: 'N', E: 'E', S: 'S', W: 'W' })).size, 3); // no two read the same
  for (const c of list) assert.deepEqual(check(room, [at('omer', c.wall, c.s, room)], only).filter(x => x.level < 0), []);
}
// a room whose inner walls are all outside walls has no valid place: then the ones to check are offered, each with its reason
{
  const shut = { ...A, walls: Object.fromEntries(Object.entries(A.walls).map(([w, v]) => [w, { ...v, ext: [[0, 9999]], inner: undefined, behind: undefined }])) }, list = proposeOmer(shut);
  assert.ok(list.length > 0 && list.every(c => c.warns.length > 0));
}
for (const [k, room] of Object.entries(ROOMS)) {
  const [first] = proposeOmer(room), oren = MARKS.find(m => m.t === 'omer' && m.apt === k);
  assert.equal(first.kind, 'block');
  assert.ok(Math.hypot(first.x - oren.x, first.y - oren.y) * room.k <= 5);
}
// every place offered for the Omer leaves room for the rest, for every AC method that has one
for (const room of Object.values(ROOMS)) for (const hvac of ['מיני מרכזי + עילי בממ״ד', 'מזגן בודד']) for (const c of proposeOmer(room)) {
  const needs = required({ hvac }), fixed = [{ t: 'omer', x: c.x, y: c.y }], p = propose(room, { needs, fixed });
  assert.deepEqual([p.blocked, check(room, [...fixed, ...p.placed], { needs }).filter(x => x.level < 0)], [[], []]);
}
// a pipe put by hand stays the only one of its kind, and the other is placed to suit it
{
  const hand = at('vent_in', 'N', 340), got = propose(A, { needs: ['vent_in', 'vent_out'], fixed: [hand] }).placed;
  assert.deepEqual(got.map(e => e.t), ['vent_out']);
  assert.deepEqual(fails([hand, ...got], only), []);
}
// a ceiling too low for the 8" pipes above the door: they go elsewhere, never over it
const low = propose(A, { needs: required({ hvac: 'מיני מרכזי' }), ceiling: 240 }).placed.find(e => e.t === 'ac8');
assert.ok(low && !(low.wall === 'S' && low.s < 144));
// too low for the air release at all: say what blocks
assert.deepEqual(propose(A, { ceiling: 210, needs: ['vent_in', 'vent_out'] }).blocked.map(b => [b.t, b.why]), [['vent_out', 'גובה הרכיב']]);
// 12 m² and up: only opposite corners
assert.ok(fails([at('vent_in', 'N', 40), at('vent_out', 'W', 271)], only).length === 0);
assert.ok(check({ ...A, area: 12 }, [at('vent_in', 'N', 40), at('vent_out', 'W', 271)], only).some(c => c.rule === 'inout' && c.level < 0));
// snapping and mirroring
const s = snap(A, { t: 'cable', x: 830, y: 262 });
assert.ok(Math.abs(s.y - (A.y0 + A.d / A.k)) < 0.01);
assert.deepEqual(mirror(mirror(A)).walls.S.openings, A.walls.S.openings);
// an L-shaped room: the north-west corner is missing, 100 wide and 80 deep
{
  const L = { x0: 0, y0: 0, k: 1, w: 360, d: 400, area: 13.6, notch: { corner: 'NW', w: 100, d: 80 }, walls: {
    N: { ext: [] }, E: { ext: [[0, 400]], openings: [{ type: 'window', from: 150, to: 250, top: 210 }] },
    S: { ext: [[0, 360]] }, W: { ext: [], openings: [{ type: 'door', from: 300, to: 380, top: 200 }] } } };
  const xy = (wall, s) => { const { x, y } = toPlan(L, { wall, s }); return [x, y]; };
  assert.deepEqual([xy('N', 50), xy('N', 200), xy('W', 40), xy('W', 200), xy('S', 50)], [[50, 80], [200, 0], [100, 40], [0, 200], [50, 400]]);
  const bad = (t, wall, s) => check(L, [at(t, wall, s, L)], only).filter(c => c.level < 0).map(c => c.rule);
  assert.deepEqual([bad('vent_in', 'N', 150), bad('vent_in', 'N', 110), bad('vent_in', 'N', 230)], [[], ['corner'], ['corner']]); // from the notch's own wall
  assert.deepEqual([bad('cable', 'N', 90), bad('cable', 'N', 50)], [['corner'], []]); // too near the tip of the missing corner
  assert.deepEqual(bad('ac8', 'N', 100), ['corner']); // two pipes cannot straddle it
  assert.deepEqual(check(L, [{ t: 'cable', x: 50, y: 2 }], only).filter(c => c.level < 0).map(c => c.rule), ['wall']); // there is no wall there
  for (const room of [L, mirror(L)]) for (const hvac of ['מיני מרכזי', 'מיני מרכזי + עילי בממ״ד', 'מזגן בודד']) {
    const needs = required({ hvac }), o = needs.includes('omer') ? proposeOmer(room) : [], fixed = o.slice(0, 1).map(c => ({ t: 'omer', x: c.x, y: c.y })), p = propose(room, { needs, fixed });
    assert.equal(o.length > 0, needs.includes('omer'));
    assert.deepEqual([p.blocked, check(room, [...fixed, ...p.placed], { needs }).filter(c => c.level < 0)], [[], []]);
  }
  assert.deepEqual(mirror(mirror(L)).notch, L.notch);
}
// the ceiling, from the questionnaire
assert.deepEqual([ceilingOf({}), ceilingOf({ ceilBottom: '260', floorCeil: '12' }).cm, ceilingOf({ ceilBottom: '272', floorCeil: '260' }).cm], [{ cm: 250, assumed: true }, 248, 260]);
// what the DXF says: height, and the distance from the nearest corner along the concrete face
const mv = measure(A, at('vent_in', 'N', 40)), mo = measure(A, at('omer', 'W', 156), 260);
assert.deepEqual([mv.h, mv.below, mv.cm, mv.inside, mv.ref], [150, undefined, 40, [0, 1], toPlan(A, { wall: 'N', s: 0 })]);
assert.deepEqual([mo.h, mo.below, mo.cm, mo.inside, mo.ref], [222, 38, 140, [1, 0], toPlan(A, { wall: 'W', s: A.d })]);
assert.ok(Math.hypot(mo.at.x - toPlan(A, { wall: 'W', s: 156 }).x, mo.at.y - toPlan(A, { wall: 'W', s: 156 }).y) < 1e-9);
assert.deepEqual(measure(A, { t: 'sprinkler', x: 900, y: 200 }), {});
// a sprinkler's passage: none until a wall is chosen; straight from the head, or where the architect put it; an outside wall blocks
{
  const head = { t: 'sprinkler', x: A.x0 + 120 / A.k, y: A.y0 + 150 / A.k }, p = o => sprinklerPass(A, { ...head, ...o });
  assert.equal(p({}), null);
  assert.deepEqual([p({ passWall: 'S' }).cm, p({ passWall: 'S', passS: 30 }).cm, p({ passWall: 'S', passS: A.w - 30 }).cm], [120, 30, 30]);
  assert.deepEqual([p({ passWall: 'S', passS: 30 }).inside, p({ passWall: 'S', passS: 30 }).ref], [[0, -1], toPlan(A, { wall: 'S', s: 0 })]);
  assert.ok(passWalls(A).includes('S') && !passWalls(A).includes('N'));
  assert.deepEqual([sprinklerPass(A, { ...head, passWall: 'S' }, 270).h, sprinklerPass(A, { ...head, passWall: 'S' }, 270).below], [245, 25]);
  const out = o => elementProblems(A, [{ ...head, ...o }])[0].length;
  assert.deepEqual([out({}), out({ passWall: 'S', passS: 100 }), out({ passWall: 'N', passS: 200 })], [0, 0, 1]);
}
// a sprinkler: straight to the nearer wall on each side; in an L-shaped room to the face that stands there; to a wall at an angle, square to it (never when only told that it leans)
{
  const spr = (room, x, y) => wallGaps(room, { t: 'sprinkler', x: room.x0 + x / room.k, y: room.y0 + y / room.k }).map(g => [g.wall, g.cm]);
  assert.deepEqual(spr(A, 50, 70), [['W', 50], ['N', 70]]);
  assert.deepEqual(spr(A, A.w - 30, A.d - 20), [['E', 30], ['S', 20]]);
  const g = wallGaps(A, { x: A.x0 + 50 / A.k, y: A.y0 + 70 / A.k })[0];
  assert.ok(Math.hypot(g.at.x - A.x0, g.at.y - (A.y0 + 70 / A.k)) < 1e-9);
  const L = { ...A, notch: { corner: 'NW', w: 60, d: 50 } };
  assert.deepEqual(spr(L, 70, 30), [['W', 10], ['N', 30]]);
  assert.deepEqual(spr(L, 40, 80), [['W', 40], ['N', 30]]);
  assert.deepEqual(spr({ ...L, notch: { ...L.notch, cut: true } }, 70, 30)[0][0], 'E');
  assert.equal(spr({ ...A, walls: { ...A.walls, W: { ...A.walls.W, slant: true } } }, 50, 70)[0][0], 'E');
}
const mid = measure(A, { t: 'cable', x: A.x0 + A.w / A.k / 2, y: A.y0 + A.d / A.k / 2 }); // in the middle of the room: no wall, no distance
assert.deepEqual([mid.h, mid.cm, mid.ref], [220, undefined, undefined]);
// a lowered ceiling: the Omer from its underside, the pipes still from the concrete
const lowered = ceilingOf({ ceilBottom: '272', floorCeil: '12', lowInH: '235' }, { lowIn: 'כן' });
assert.deepEqual([lowered.cm, lowered.low], [260, 235]);
assert.equal(ceilingOf({ ceilBottom: '272', floorCeil: '12', lowInH: '25' }, { lowIn: 'כן' }).low, 235); // given as how far it comes down
assert.ok(ceilingOf({ ceilBottom: '272', floorCeil: '12' }, { lowIn: 'כן' }).lowMissing);
assert.deepEqual([heightOf('omer', { cm: 260, low: 235 }), heightOf('vent_out', { cm: 260, low: 235 })], [197, 190]);
assert.deepEqual([measure(A, at('omer', 'W', 156), { cm: 260, low: 235 }).below, measure(A, at('omer', 'W', 156), { cm: 260, low: 235 }).lowered], [38, true]);
// the approval of Omer's products
assert.equal(productNote('2026-06-01'), null);
assert.equal(productNote('2026-12-24').ended, false);
assert.equal(productNote('2027-02-01').ended, true);
// per element, with the source: only the broken pipe is marked
const per = elementProblems(A, [at('vent_in', 'N', 30), at('cable', 'S', 127)]);
assert.deepEqual([per[0].map(p => p.rule), per[1]], [['corner'], []]);
assert.equal(per[0][0].source, SOURCE.corner);
assert.ok(check(A, [at('vent_in', 'N', 30)], only).every(c => c.source));
console.log('rules ok');

// zones while dragging: the air inlet on wall N is allowed only 40-100 from a corner (table 4), red elsewhere, with a reason
{
  const z = wallZones(A, [], 'vent_in').filter(q => q.wall === 'N');
  const at40 = z.find(q => q.a <= 60 && q.b >= 60), at20 = z.find(q => q.a <= 20 && q.b >= 20);
  assert.ok(at40 && at40.level >= 0, 'vent_in at 60 cm from the corner is allowed');
  assert.ok(at20 && at20.level < 0 && /מרחק מקיר ניצב/.test(at20.why), 'vent_in at 20 cm: not allowed, says why: ' + (at20 && at20.why));
  assert.ok(z.every(q => q.b > q.a - 1e-6), 'zones run forward');
}

// room kinds: a ממ״ק takes its own numbers (regulations 253א–ב, guide 6.1.2), a wet ממ״ד says what it cannot check
{
  const K = { ...A, kind: 'mamak' }, inK = (t, wall, s) => ({ t, ...toPlan(K, { wall, s }) });
  assert.equal(heightOf('vent_in', 270, K), 190);
  assert.equal(heightOf('vent_out', 270, K), 215);
  assert.ok(check(K, [inK('vent_in', 'N', 42)], only).some(c => c.rule === 'corner' && c.level < 0), 'ממ״ק: air in 42 cm from the corner is too close (45)');
  assert.ok(!check(A, [at('vent_in', 'N', 42)], only).some(c => c.rule === 'corner' && c.level < 0), 'ממ״ד: 42 cm is fine (40)');
  assert.ok(check(K, [inK('vent_in', 'N', 60)], only).every(c => c.rule !== 'corner' || c.level === 1 || /6\.1\.2/.test(c.source)), 'the source of a ממ״ק rule names the regulations');
  const big = { ...K, area: 45 }, outs = check(big, [inK('vent_in', 'N', 60), inK('vent_out', 'S', 60)], only).filter(c => c.rule === 'missing' && c.level < 0);
  assert.ok(outs.some(c => /1 מתוך 3/.test(c.text)), '45 m²: three air outlets (one per 20 m²)');
  assert.ok(outs.some(c => /1 מתוך 2/.test(c.text)), '45 m²: two air inlets (one per 40 m²)');
  const wet = check({ ...A, kind: 'wet' }, drawn, only).filter(c => c.rule === 'wet');
  assert.equal(wet.length, 3);
  assert.ok(wet.every(c => c.level === 0 && /לא נבדק/.test(c.text) && /רטובים/.test(c.source)));
  assert.deepEqual(rulesFor(A).corner, rulesFor({ ...A, kind: 'wet' }).corner);
  // the other kinds may have a wet room too: their own numbers stay, and only a ממ״ד must have the wet room's vent pipe (4.4.1)
  for (const kind of ['mamak', 'mamam']) {
    const room = { ...A, kind: kind + '_wet' }, own = check(room, drawn, only).filter(c => c.rule === 'wet');
    assert.deepEqual(rulesFor(room), rulesFor({ ...A, kind }));
    assert.equal(own.length, kind === 'mamam' ? 3 : 2);
    assert.ok(own.every(c => c.level === 0 && /לא נבדק/.test(c.text)) && !own.some(c => /נדרש צינור/.test(c.text)));
    assert.equal(own.some(c => /4\.4\.10/.test(c.source)), kind === 'mamam');
  }
  assert.ok(!check(K, drawn, only).some(c => c.rule === 'wet'), 'a dry ממ״ק says nothing of a wet room');
  // the size of the air pipes: 4 or 8 inches in a ממ״ק / ממ״מ (guide 6.1.2; regulations 187, 253א say 8), always 4 in a ממ״ד
  const pipes = (room, els = [inK('vent_in', 'N', 60)]) => check(room, els, only).filter(c => c.rule === 'pipe');
  assert.ok(pipes(K).length === 1 && pipes(K)[0].level === 0 && /תקנה 187/.test(pipes(K)[0].text) && /187/.test(pipes(K)[0].source));
  assert.ok(/253א/.test(pipes({ ...K, kind: 'mamam' })[0].source) && !pipes({ ...K, pipe: 8 }).length && !pipes({ ...A, pipe: 8 }, drawn).length);
  assert.ok(pipes({ ...K, kind: 'mamam', pipe: 8, area: 30 }).some(c => /2 כניסות/.test(c.text)), '30 m²: one inlet by the guide, two by regulation 253א');
  assert.deepEqual([sleeveOf({ ...K, pipe: 8 }, 'vent_in'), sleeveOf(K, 'vent_in'), sleeveOf({ ...A, pipe: 8 }, 'vent_in'), sleeveOf({ ...K, pipe: 8 }, 'cable')], [20, 11, 11, 12]);
  const at8 = meta('vent_in', { ...K, pipe: 8 });
  assert.deepEqual([at8.code, at8.dim, meta('vent_in', K).code, meta('vent_in', { ...A, pipe: 8 }).code], ['OM-V8-IN', 'Ø200', 'OM-V4-IN', 'OM-V4-IN']);
  assert.ok(/8״/.test(at8.name + at8.specs[0]) && /190/.test(at8.specs[1]) && !/4״/.test(JSON.stringify(at8)));
  // the air inlet is 2.5 m above the floor at most in every kind (guideline 9/2025), also under a high ceiling
  for (const kind of ['mamad', 'mamak', 'mamam']) assert.ok(heightOf('vent_in', 400, { ...A, kind }) <= 250 && rulesFor({ kind }).ventInMaxHeight === 250);
}
// the unit is always on the right of its pipe, seen from inside, on every wall; short of room it is cut and warned
{
  assert.deepEqual(['N', 'E', 'S', 'W'].map(w => omerBody(A, { wall: w, s: 150 })), [[147, 237], [147, 237], [63, 153], [63, 153]]);
  assert.deepEqual(omerBody(A, { wall: 'W', s: 60 }), [0, 63]);
  assert.ok(warns([at('omer', 'S', 60)], only).includes('body'));
  for (const room of [A, ROOMS.B, mirror(A)]) for (const c of proposeOmer(room)) { const [lo, hi] = omerBody(room, c); assert.ok(hi - lo >= 89.5, c.wall + c.s); }
}
// the gas pipes' way: a lowered ceiling outside when the pipe is over it, else the wall behind, else a cover; always marked as assumed
{
  const facing = at('omer', 'W', 175), free = at('omer', 'W', 130), kind = (el, c) => gasRoute(A, el, c).kind;
  assert.deepEqual([kind(facing, 250), kind(free, 250), kind(at('omer', 'N', 200), 250)], ['block', 'cover', 'outside']);
  assert.deepEqual([kind(facing, { cm: 250, out: 200 }), kind(free, { cm: 250, out: 206 }), kind(free, { cm: 250, out: 207 }), kind(facing, { cm: 250, out: 230 })], ['lowered', 'lowered', 'cover', 'block']); // pipe at 212, 11 across
  assert.equal(gasRoute(A, { t: 'omer', x: A.x0 + A.w / A.k / 2, y: A.y0 + A.d / A.k / 2 }), null);
  const row = check(A, [facing], only).find(c => c.rule === 'route');
  assert.ok(row.level === 1 && row.text.includes(ROUTE_NOTE));
  assert.ok(proposeOmer(A).every(p => p.route && p.route.text));
  const q = { lowOut: 'כן' };
  assert.deepEqual([ceilingOf({ floorCeil: '260', lowOutH: '230' }, q).out, ceilingOf({ floorCeil: '260', lowOutH: '30' }, q).out, ceilingOf({ floorCeil: '260', lowOutH: '270' }, q).out, ceilingOf({ floorCeil: '260', lowOutH: '230' }, {}).out], [230, 230, undefined, undefined]);
}
// nothing valid: what is wrong at the best place, and a change that really gives it one
{
  const low = unblock(A, 'vent_out', { needs: ['vent_in', 'vent_out'], ceiling: 210 });
  assert.ok(/גובה 185/.test(low.near) && /להגביה את התקרה ב‑5 ס״מ, ל‑215/.test(low.fix), JSON.stringify(low));
  assert.deepEqual(propose(A, { needs: ['vent_in', 'vent_out'], ceiling: 215 }).blocked, []);
  // a cable passage put by hand in the only clean place of a narrow wall: moving it is the smallest change
  const tight = { ...A, walls: { ...A.walls, W: { ext: [[0, 9999]] }, N: { ext: [[0, 9999]] }, E: { ext: [[0, 9999]] }, S: { openings: [{ type: 'door', from: 290, to: 360, top: 200 }] } } };
  assert.ok(proposeOmer(tight).some(p => !p.warns.length));
  const hand = [100, 160, 220].map(s => at('cable', 'S', s, tight));
  assert.ok(!proposeOmer(tight, { fixed: hand }).some(p => !p.warns.length));
  assert.match(unblock(tight, 'omer', { fixed: hand.slice(1, 2), needs: ['cable', 'omer'] }).fix, /מעבר כבילה|^$/);
  // a door in the way: shifted on its wall, and the shift is enough
  const door = { ...tight, w: 200, walls: { ...tight.walls, S: { openings: [{ type: 'door', from: 100, to: 170, top: 260 }] } } };
  assert.ok(!proposeOmer(door).some(p => !p.warns.length));
  const f = unblock(door, 'omer', {}).fix, d = +(f.match(/(\d+) ס״מ/) || [])[1];
  assert.ok(/להזיז את הדלת בקיר התחתון/.test(f), f);
  const usual = { ...door, walls: { ...door.walls, S: { openings: [{ type: 'door', from: 100, to: 170, top: 200 }] } } }, up = +(unblock(usual, 'omer', {}).fix.match(/ל‑(\d+)$/) || [])[1];
  assert.ok(up > 250 && proposeOmer(usual, { ceiling: up }).some(p => !p.warns.length) && !proposeOmer(usual, { ceiling: up - 5 }).some(p => !p.warns.length));
  const way = /ימינה/.test(f) ? d : -d, moved = { ...door, walls: { ...door.walls, S: { openings: [{ type: 'door', from: 100 + way, to: 170 + way, top: 260 }] } } };
  assert.ok(proposeOmer(moved).some(p => !p.warns.length));
}
// a wall with a bathroom behind it goes first, one shared with another ממ״ד is never offered
{
  const D = { ...A, walls: { N: { openings: [{ type: 'window', from: 100, to: 200 }] }, S: { openings: [{ type: 'door', from: 150, to: 230, top: 200 }] }, E: {}, W: {} } };
  const on = (wall, beyond) => proposeOmer({ ...D, walls: { ...D.walls, [wall]: { ...D.walls[wall], beyond } } });
  assert.ok(proposeOmer(D)[0].wall === 'S' && on('W', 'wet')[0].wall === 'W' && on('E', 'wet')[0].wall === 'E');
  assert.ok(proposeOmer(D).some(p => p.wall === 'S') && !on('S', 'shelter').some(p => p.wall === 'S'));
}
// a corner cut at an angle and a slanted wall: no straight wall to stand on, so nothing is offered there
{
  const wall = { openings: [], ext: [] }, R = { x0: 0, y0: 0, k: 1, w: 265, d: 400, area: 10, walls: { N: { openings: [{ type: 'window', from: 46, to: 146 }] }, E: wall, S: wall, W: { openings: [{ type: 'door', from: 315, to: 398, top: 200 }] } } };
  const C = { ...R, notch: { corner: 'NE', w: 82, d: 144, cut: true } };
  const spots = proposeOmer(C, { count: 9 });
  assert.ok(spots.length && !spots.some(p => (p.wall === 'E' && p.s < 144) || (p.wall === 'N' && p.s > 183)));
  assert.ok(!proposeOmer({ ...R, walls: { ...R.walls, E: { ...wall, slant: true } } }, { count: 9 }).some(p => p.wall === 'E'));
}
// the height by the kind of room, and one Omer's own height; the way, the version and the instruction as Oren writes it
{
  const M = { ...A, kind: 'mamam' }, el = at('omer', 'W', 175);
  assert.deepEqual([heightOf('omer', 270, A), heightOf('omer', 270, { ...A, kind: 'mamak' }), heightOf('omer', 270, M), heightOf('omer', { cm: 270, low: 250 }, M), heightOf('omer', 270, M, 40)], [232, 225, 225, 205, 230]);
  assert.deepEqual([measure(A, { ...el, drop: 40 }, 270).below, measure(M, el, 270).below], [40, 45]);
  assert.equal(gasRoute(A, { ...el, route: 'shaft' }).kind, 'shaft');
  assert.equal(gasRoute(A, { ...el, route: 'junk' }).kind, 'block');
  assert.deepEqual([deviceOf(A, el), deviceOf(A, { ...el, route: 'floor' }), deviceOf(A, { ...el, route: 'floor', dev: 'L' })], ['', 'S', 'L']);
  assert.deepEqual(countDevices(['L', 'S', '', 'L']), { L: 2, R: 0, S: 1, open: 1, all: 4 });
  // two ways one after the other, and where the drain goes; a second way means nothing without a first, or when it is the same one
  const two = omerNote(A, { ...el, route: 'block', route2: 'lowered', drain: 'service' }).join('\n');
  assert.ok(/בקיר הבלוק הניצב, לפני ביצוע הטיח, ומשם אל הנמכת התקרה/.test(two) && /ניקוז אל חדר השירות, עם מחסום ריח/.test(two) && !/לתאם ניקוז/.test(two), two);
  assert.ok(![{ route2: 'lowered' }, { route: 'lowered', route2: 'lowered' }, { route: 'block', route2: 'junk', drain: 'junk' }].some(o => /ומשם|junk|undefined/.test(omerNote(A, { ...el, ...o }).join())));
  const note = omerNote(A, { ...el, drop: 40, route: 'lowered', dev: 'R' }, 270).join('\n');
  assert.ok(/מינוס 40 ס״מ מתחתית התקרה/.test(note) && /אל הנמכת התקרה/.test(note) && !/הצעה/.test(note) && /R \(ימינה, במבט מבחוץ\)/.test(note) && /ניקוז/.test(note), note);
  assert.ok(omerNote(A, el).some(l => /הצעה/.test(l)), 'a way nobody chose says that it is a proposal');
  // over the door, the pipe at its left jamb: kept from a ceiling that leaves 25 cm over the door, and never offered as clean below it
  const D = { ...A, walls: { ...A.walls, W: { ext: [[0, 9999]] }, E: { ext: [[0, 9999]] }, N: { ext: [[0, 9999]] }, S: { openings: [{ type: 'door', from: 150, to: 230, top: 200 }] } } };
  assert.ok(proposeOmer(D, { ceiling: 270 }).some(p => p.kind === 'over' && p.s === 224 && !p.warns.length));
  assert.ok(!proposeOmer(D, { ceiling: 250 }).some(p => p.kind === 'over' && !p.warns.length));
}
console.log('rules: ok');

// the factory AC passage: optional, instead of the Omer or beside it; 25 under the concrete ceiling in every kind of room
{
  const all = required(), pass = at('acpass', 'W', 156), omer = at('omer', 'W', 156);
  assert.ok(!all.includes('acpass') && !propose(A).placed.some(e => e.t === 'acpass'));
  assert.deepEqual([neededIn(all, []), neededIn(all, [pass, omer])], [all, all]);
  assert.ok(!neededIn(all, [pass]).includes('omer'));
  assert.ok(!check(A, [pass]).some(c => /חסר: התקן עומר/.test(c.text)));
  for (const kind of ['mamad', 'mamak', 'mamam']) assert.deepEqual([heightOf('acpass', 260, { ...A, kind }), heightOf('sprinkler', 260, { ...A, kind })], [235, 235]);
  assert.deepEqual([measure(A, pass, { cm: 270, low: 240 }).h, measure(A, pass, 270).below], [245, 25]);
  const near = check(A, [at('omer', 'W', 156), at('acpass', 'W', 130)], only).filter(c => ['between', 'body'].includes(c.rule));
  assert.ok(near.length && near.every(c => c.level === -1));
  assert.deepEqual(fails([at('acpass', 'W', 10)], only), ['corner']);
}
