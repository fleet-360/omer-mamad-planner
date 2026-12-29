// How close proposeOmer comes to Oren Skurnik's own marks.   node engine/omer_compare.mjs <truth.json from omer_truth.py>
//
// A hit = same wall and within 20 cm of his axis. The order of the kinds of place is scored fairly: for each plan
// it is chosen on the other plans only. "Chance" = the same number of spots thrown at random on the allowed walls.
import { readFileSync } from 'node:fs';
import { proposeOmer, OMER_ORDER } from '../src/app/rules.js';

const NEAR = 20, rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const places = (row, order) => proposeOmer(row.room, { order });
const hit = (row, list) => list.some(p => p.wall === row.wall && Math.abs(p.s - row.s) <= NEAR);
const permute = a => (a.length < 2 ? [a] : a.flatMap((x, i) => permute([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])));
const orders = permute(OMER_ORDER.slice(0, 5)).map(o => [...o, ...OMER_ORDER.slice(5)]), plans = [...new Set(rows.map(r => r.plan))];
const score = (list, order, n = 3) => list.filter(r => hit(r, places(r, order).slice(0, n))).length;

function chance(row, n) {
  const spots = Object.entries(row.room.walls).filter(([, w]) => !w.openings.some(o => o.type === 'window'))
    .flatMap(([wall]) => Array.from({ length: wall === 'N' || wall === 'S' ? row.room.w : row.room.d }, (_, s) => ({ wall, s })));
  return 1 - (1 - spots.filter(p => hit(row, [p])).length / spots.length) ** n;
}

let first = 0, three = 0, sameWall = 0;
for (const plan of plans) {
  const rest = rows.filter(r => r.plan !== plan);
  const order = orders.map(o => [o, score(rest, o)]).sort((a, b) => b[1] - a[1])[0][0];
  for (const r of rows.filter(x => x.plan === plan)) {
    const list = places(r, order);
    first += hit(r, list.slice(0, 1)); three += hit(r, list); sameWall += list.some(p => p.wall === r.wall);
  }
}
const line = (name, a, b) => console.log(`${name.padEnd(34)} first ${a}   any of 3 ${b}   of ${rows.length}`);
line('held-out plans', first, three);
line(`order in rules.js`, score(rows, OMER_ORDER, 1), score(rows, OMER_ORDER));
line('chance', rows.reduce((n, r) => n + chance(r, 1), 0).toFixed(1), rows.reduce((n, r) => n + chance(r, 3), 0).toFixed(1));
console.log(`same wall among the 3 (held-out)    ${sameWall} of ${rows.length}\n`);
for (const r of rows) {
  const list = places(r);
  console.log(`${hit(r, list) ? 'v' : '-'} ${r.plan.padEnd(10)} Oren ${r.wall} ${String(r.s).padStart(3)}   ${list.map(p => `${p.wall} ${p.s} ${p.kind}${p.warns.length ? '!' : ''}`).join(' | ')}`);
}
