// Self-check of the questionnaire tree: node src/app/flow.check.js
import assert from 'node:assert/strict';
import * as flow from './flow.js';

const titles = bs => bs.flatMap(b => (b.kind === 'group' ? [b.title, ...titles(b.blocks)] : b.kind === 'choice' ? [b.title] : b.kind === 'text' ? [b.title] : b.items.map(x => x.label)));

// mixed project: one step per building type, in a fixed order
assert.deepEqual(flow.buildSteps({ ptype: 'חדש', builds: ['מסחרי', 'מגורים'] }), ['b:מגורים', 'b:מסחרי']);
// TAMA 38/1 is residential only: no building-type question
assert.equal(flow.charBlocks({ ptype: 'תמ״א 38/1' }).some(b => b.key === 'builds'), false);
assert.deepEqual(flow.builds({ ptype: 'תמ״א 38/1', builds: ['ציבורי'] }), ['מגורים']);
// urban renewal: residential or commercial only, no public
assert.deepEqual(flow.allowedBuilds({ ptype: 'התחדשות עירונית / פינוי בינוי' }), ['מגורים', 'מסחרי']);

// private house: no apartment count, only the shelter type
const priv = titles(flow.buildBlocks('מגורים', { ptype: 'חדש', ressub: 'צמודי קרקע', resland: 'פרטי' }, {}));
assert.ok(priv.includes('סוג הממ״ד') && !priv.some(t => t.includes('דירות')));
// neighbourhood: + units
assert.ok(titles(flow.buildBlocks('מגורים', { ptype: 'חדש', ressub: 'צמודי קרקע', resland: 'שכונה' }, {})).includes('מספר יחידות (בתים)'));
// tower: floor types + technical floor; 3 types -> 3 type cards and 3 plans
const tower = flow.buildBlocks('מגורים', { ptype: 'חדש', ressub: 'מגדלים' }, { restypes: '3' });
assert.equal(tower.filter(b => b.kind === 'group').length, 3);
assert.ok(titles(tower).includes('קומה טכנית'));
assert.equal(flow.plansNeeded({ ptype: 'חדש', builds: ['מגורים'], ressub: 'מגדלים' }, { restypes: '3' }), 3);
// a ממ״ק type asks for shelters per floor, a ממ״ד type for apartments per floor
const t0 = q => titles(flow.buildBlocks('מגורים', { ptype: 'חדש', ressub: 'בנייה רוויה', ...q }, {}));
assert.ok(t0({ rest0space: 'ממ״ק' }).includes('מספר ממ״קים בקומה'));
assert.ok(t0({}).includes('מספר דירות בקומה'));
// sprinkler is asked for every shelter type, wet ממ״ד included (meeting 2026-12-09)
assert.ok(t0({ rest0space: 'ממ״ד רטוב' }).includes('האם יש ספרינקלר?'));
// public offices -> ממ״ק, other public -> ממ״מ; each of them with or without a wet room
const pub = sub => flow.buildBlocks('ציבורי', { ptype: 'חדש', pubsub: sub }, {}).find(b => b.kind === 'group').blocks.find(b => b.key === 'pubt0space').options;
assert.deepEqual(pub('משרדים'), ['ממ״ק', 'ממ״ק רטוב']);
assert.deepEqual(pub('בית ספר'), ['ממ״מ', 'ממ״מ רטוב']);

// AC: lowered-ceiling height only when there is one, and then required
const req = q => flow.hvacBlocks(q).flatMap(b => (b.kind === 'fields' ? b.items : [])).filter(x => x.required).map(x => x.key);
assert.deepEqual(req({ lowIn: 'לא' }), ['ceilBottom', 'floorCeil']);
assert.deepEqual(req({ lowIn: 'כן', lowOut: 'כן' }), ['ceilBottom', 'floorCeil', 'lowInH', 'lowOutH']);
// engine location follows the residential type
const motor = q => flow.hvacBlocks(q).find(b => b.key === 'motor').options;
assert.ok(motor({ ptype: 'חדש', builds: ['מגורים'], ressub: 'מגדלים' }).includes('קומה טכנית'));
assert.ok(!motor({ ptype: 'חדש', builds: ['מגורים'], ressub: 'צמודי קרקע' }).includes('קומה טכנית'));

// industrial is never part of a mixed project
assert.deepEqual(flow.toggleBuild({ ptype: 'חדש', builds: ['מגורים', 'מסחרי'] }, 'תעשייתי'), ['תעשייתי']);
assert.deepEqual(flow.toggleBuild({ ptype: 'חדש', builds: ['תעשייתי'] }, 'מגורים'), ['מגורים']);
assert.deepEqual(flow.toggleBuild({ ptype: 'חדש', builds: ['מגורים'] }, 'ציבורי'), ['מגורים', 'ציבורי']);
// per floor type: shelter type, count per floor, then floors (Oren's order)
const g = flow.buildBlocks('מסחרי', { ptype: 'חדש' }, {}).find(b => b.kind === 'group').blocks;
assert.deepEqual(g.flatMap(b => (b.kind === 'fields' ? b.items.map(x => x.key) : [b.key])).slice(0, 3), ['comt0space', 'comt0count', 'comt0floors']);

// Oren's review notes (2026-12-16, 2026-12-22): landing step = contact person + architects' office; full office cards
const items = list => list.flatMap(b => (b.kind === 'fields' ? b.items : b.kind === 'group' ? items(b.blocks) : []));
const intro = items(flow.introBlocks());
assert.deepEqual(intro.map(x => x.label), ['שם', 'שם משפחה', 'טלפון נייד', 'טלפון קווי', 'שלוחה', 'דוא״ל', 'שם המשרד', 'כתובת', 'טלפון משרד', 'דוא״ל']);
assert.deepEqual(intro.filter(x => x.required).map(x => x.key), ['uFirst', 'uLast', 'uMobile', 'uEmail']);
assert.deepEqual(items(flow.supBlocks()).map(x => x.key), ['supCompany', 'supName', 'supPhone', 'supLandline', 'supEmail']);
const office = ['שם המשרד', 'איש קשר מטפל', 'טלפון נייד', 'טלפון משרד', 'דוא״ל'];
flow.prosBlocks().forEach(g => assert.deepEqual(g.blocks[0].items.map(x => x.label), office));
assert.ok(titles(flow.hvacBlocks({})).includes('האם קיימת הנמכת תקרה בממ״ד / ממ״מ / ממ״ק?'));
assert.deepEqual(flow.summarize(flow.introBlocks(), { uFirst: 'דנה' })[0], ['איש קשר מטפל · שם', 'דנה']);

{
  // the kind of protected space for each plan to upload, as plansNeeded counts them
  assert.deepEqual(flow.spacesByPlan({}, {}), ['ממ״ד']);
  assert.deepEqual(flow.spacesByPlan({ ressub: 'בנייה רוויה', rest0space: 'ממ״ד רטוב', rest1space: 'ממ״ק' }, { restypes: '2' }), ['ממ״ד רטוב', 'ממ״ק']);
  assert.deepEqual(flow.spacesByPlan({ builds: ['ציבורי'], pubt0space: 'ממ״מ רטוב' }, {}), ['ממ״מ רטוב']); // a wet room in any kind
  assert.deepEqual(flow.sprinklersByPlan({}, {}), [null]); // not answered is not a no
  assert.deepEqual(flow.sprinklersByPlan({ resspr: 'לא' }, {}), ['לא']);
  assert.deepEqual(flow.sprinklersByPlan({ ressub: 'בנייה רוויה', rest1spr: 'כן' }, { restypes: '2' }), [null, 'כן']);
  assert.equal(flow.spacesByPlan({ ressub: 'בנייה רוויה' }, { restypes: '3' }).length, flow.plansNeeded({ ressub: 'בנייה רוויה' }, { restypes: '3' }));
}
console.log('flow: ok');
