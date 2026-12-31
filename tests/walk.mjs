// The whole route in a real browser, the way an architect walks it: details, upload, rooms, placement, sheets, projects.
//   node tests/walk.mjs                     the drawing kept in the repo, with its approved pictures (tests/pictures)
//   node tests/walk.mjs a.pdf b.dwg         these drawings instead
//   node tests/walk.mjs --only=rooms,drag   some of the parts
//   node tests/walk.mjs --approve           the screens look right now: keep them as the approved pictures
//   TEST_PLANS=folder                       also every drawing in the folder (clients' plans stay out of git)
// One short walk prepares each stage; then the parts run side by side, each on its own copy of the site. The data of the site you work on is never touched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { OUT, ROOT, results, run, site, sleep, visitor } from './browser.mjs';
import { crawl } from './look.mjs';

const text = (sel) => `((document.querySelector('${sel}')||{}).innerText||'').replace(/\\s+/g,' ').trim()`;
const has = (sel) => `!!document.querySelector('${sel}')`;
const count = (sel) => `document.querySelectorAll('${sel}').length`;
const PERSON = { uFirst: 'דנה', uLast: 'כהן', uMobile: '0501234567', uEmail: 'test@example.com' };

const start = async (u) => { await u.open(); await u.press('button[data-start]'); await u.until(has('[data-wizard]'), 'the details'); };
const stepsOf = (u) => u.js(`return [...document.querySelectorAll('[data-wizard] [data-step]')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())`);
const at = new Map(); // where each question was last found: looked there first
const find = async (u, what) => { const n = (await stepsOf(u)).length; for (const i of [at.get(what), ...Array(n).keys()].filter((x) => x !== undefined)) { await u.step(i); if (await u.js(`return !!(${what})`)) { at.set(what, i); return i; } } throw new Error('no step with ' + what); };

/** The details an order needs, and on to the upload step. */
async function fill(u) {
  for (const [k, t] of Object.entries(PERSON)) await u.type('#f-' + k, t);
  await find(u, `document.getElementById('f-projName')`); await u.type('#f-projName', 'מגדל לדוגמה');
  await find(u, `/ספרינקלר/.test(document.querySelector('[data-wizard]').children[1].innerText)&&(${u.button('לא')})`); await u.press(u.button('לא'));
  await find(u, `document.getElementById('f-ceilBottom')`); await u.type('#f-ceilBottom', '260'); await u.type('#f-floorCeil', '12');
  await find(u, `document.querySelector('input[type=file][multiple]')`);
}
const send = (u, plan) => u.file('input[type=file][multiple]', plan);
const found = async (u) => { const t = await u.until(`${text('[data-upload-problem]')}||(${u.button('בדיקת הממ״דים')}?'found':'')`, 'the rooms', 240000); if (t !== 'found') throw new Error('the drawing was not read: ' + t); };
async function approveRooms(u) {
  if (await u.js(`return ${has('[data-scale-ok]')}&&!${has('[data-scale-known]')}`)) await u.press('[data-scale-ok]');
  for (const id of await u.js(`return [...document.querySelectorAll('[data-row]')].map(b=>b.dataset.row)`)) { await u.press(`[data-row="${id}"]`); if (await u.js(`const b=document.querySelector('[data-ok]');return !!b&&!b.disabled`)) await u.press('[data-ok]'); else if (await u.js('return ' + has('[data-no]'))) await u.press('[data-no]'); }
}
const settle = async (u) => { await u.until(has('[data-auto]'), 'the drawing'); await sleep(1500); if (await u.js('return ' + has('[data-tour-skip]'))) await u.press('[data-tour-skip]'); };
const APPROVE = `[...document.querySelectorAll('[data-approve-all]'),...document.querySelectorAll('[data-approve]')][0]`;
const propose = async (u) => { await u.press('[data-auto]'); await u.until(`!!${APPROVE}`, 'the proposal', 30000); await sleep(700); };
const checksTab = async (u) => { if (!await u.js('return ' + has('[data-checks]'))) await u.press(`document.querySelector('[data-tab=checks]')`, 'the checks'); };

/** One walk through the site that keeps a copy of it at every stage. */
async function prepare(name, plan) {
  const s = await site(name + '-base'), u = await visitor(name + '-prepare', { site: s.url }), stages = {};
  const keep = async (stage) => { await sleep(1300); const dir = path.join(run, name + '-at-' + stage); fs.cpSync(s.dir, dir, { recursive: true }); stages[stage] = { dir, seed: await u.stored() }; };
  try {
    await start(u); await fill(u); await send(u, plan); await found(u); await keep('uploaded');
    await u.press(u.button('בדיקת הממ״דים')); await u.until(count('[data-row]') + '>0', 'the list of rooms'); await sleep(500); await keep('found');
    await approveRooms(u); await u.press('[data-finish]'); await sleep(900); if (await u.js(`return location.hash!=='#/canvas'`)) await u.press(u.button('הצבת הרכיבים'));
    await settle(u); await keep('empty'); await propose(u); await keep('placed'); await u.press(APPROVE, 'approval'); await sleep(700); await keep('approved');
  } catch (e) { await u.shot('stopped').catch(() => 0); u.check('the route can be walked', false, e.message); }
  await u.close(); s.stop(); return stages;
}

// ---- the parts. Each gets a visitor standing on `at`, on a site of its own
const PARTS = {
  details: { async go(u) {
    await u.open(); await u.picture('entry'); u.check('no password is asked for', !await u.js('return ' + has('input[type=password]')));
    await u.press('button[data-start]'); await u.until(has('[data-wizard]'), 'the details'); await u.picture('details empty');
    await u.press(u.button('המשך')); u.check('an empty form says what is missing', await u.js('return ' + text('[data-missing]')));
    u.check('what must be filled is marked', await u.js('return ' + count('[data-required]')) >= 4);
    await fill(u); const steps = await stepsOf(u);
    for (let i = 0; i < steps.length; i++) { await u.step(i); await u.picture('step ' + (i + 1)); }
    const gaps = () => u.js('return ' + count('[data-gap]')), before = await gaps(); await u.step(0); u.check('going back keeps the marked steps', await gaps() === before);
    for (const [k, t] of Object.entries(PERSON)) u.check('what was typed is kept: ' + k, await u.js(`return document.getElementById('f-${k}').value`) === t);
    await u.reload(); if (!await u.js('return ' + has('#f-uFirst'))) await u.step(0); u.check('what was typed is kept after a refresh', await u.js(`return (document.getElementById('f-uFirst')||{}).value`) === PERSON.uFirst);
    await u.press(u.button('מקוצר · ניסיון')); await u.look('short form'); u.check('the short form is shorter', (await stepsOf(u)).length < steps.length);
  } },
  files: { refused: /\/uploads\//, async go(u, { name }) {
    const f = (n, body) => { const p = path.join(run, name + '-' + n); fs.writeFileSync(p, body); return p; };
    await start(u); await fill(u); const said = () => u.js(`return document.querySelector('[data-wizard]').children[1].innerText`);
    for (const [n, body, why] of [['empty.pdf', '', /ריק/], ['notes.txt', 'x', /DWG|DXF|PDF|סוג/], ['fake.dwg', 'this is not a drawing', /./], ['fake.pdf', '%PDF-1.4 broken', /./]]) {
      u.say('file ' + n); await send(u, f(n, body)); await sleep(2500); await u.until(`!document.querySelector('[data-finding]')`, 'an answer', 20000).catch(() => 0); await sleep(1500);
      const t = await said(); u.check('a bad file is refused with a reason', why.test(t) && !(await u.js(`return !!(${u.button('בדיקת הממ״דים')})`)), t.slice(-200)); await u.look('file ' + n);
      u.check('the name of the file reads the right way', !await u.js(`return [...document.querySelectorAll('[data-wizard] div,[data-wizard] span')].some(e=>!e.children.length&&/[א-ת]/.test(e.innerText)&&/\\.(pdf|dwg|txt)/.test(e.textContent)&&!/[\\u2066-\\u2068]/.test(e.textContent))`));
      for (let i = 0; i < 3 && await u.js(`return !!document.querySelector('[data-wizard] button[title="הסרה"]')`); i++) await u.press('[data-wizard] button[title="הסרה"]');
    }
  } },
  early: { env: { SLOW: 5000 }, sample: true, async go(u, { plan }) {
    await start(u); await fill(u); await send(u, plan); await sleep(1500); await u.look('while rooms are looked for');
    await u.step((await stepsOf(u)).length - 1); await u.press(u.button('שלח')); await sleep(600);
    u.check('sending early says what is waited for', await u.js(`return ${has('[data-wait-rooms]')}||location.hash==='#/rooms'`)); await u.look('waiting for rooms');
    await u.until(`location.hash==='#/rooms'&&${count('[data-row]')}>0`, 'the move to the rooms', 240000); u.check('when they are found the rooms open', true);
  } },
  names: { at: 'approved', sample: true, async go(u) { // names are text wherever they are shown, and long ones break nothing
    const evil = '<img src=x onerror="window.__ran=1">', long = 'מגדל המגורים החדש ברחוב הארוך ביותר בעיר, בניין שלישי מתוך שבעה';
    for (const name of [evil, long, '"; alert(1) //', '083.pdf']) {
      await u.open('canvas'); await settle(u); await u.press('[data-step="1"]', 'the details step'); await sleep(300); await find(u, `document.getElementById('f-projName')`); await u.type('#f-projName', name); await sleep(700);
      for (const h of ['projects', 'export', 'canvas']) { await u.go(h); await sleep(500); await u.look(h + ' name ' + name.length); }
      u.check('a name does not run as code', !await u.js('return !!window.__ran||!!document.querySelector("img[src=x]")'), name);
    }
  } },
  rooms: { at: 'found', pictures: true, async go(u, { plan }) {
    await u.open('rooms'); await u.until(count('[data-row]') + '>0', 'the rooms'); await sleep(900); await u.picture('rooms');
    const scale = await u.js('return ' + text('[data-scale-known]')), pdf = /\.pdf$/i.test(plan);
    if (scale) {
      u.check(pdf ? 'the scale is written' : 'a measure is written', pdf ? /קנה המידה 1:\d+/.test(scale) : /\d/.test(scale), scale); u.check('nothing asks to fix a good scale', !/תיקון/.test(scale), scale);
      await u.press('[data-scale-fix]'); u.check('another scale can be given', await u.js('return ' + has('[data-scale-form]'))); await u.picture('scale form'); await u.press('[data-scale-fix]');
    } else { u.check('an unknown scale is asked about', await u.js('return ' + has('[data-scale-ok]'))); await u.press('[data-scale-ok]'); }
    const ids = await u.js(`return [...document.querySelectorAll('[data-row]')].map(b=>b.dataset.row)`), fit = () => u.press(u.button('התאם למסך'));
    const view = () => u.js(`const v=document.querySelector('svg[direction]');return v.getAttribute('viewBox')+v.innerHTML`);
    const share = (id) => u.js(`const g=document.querySelector('[data-room="${id}"]'),r=g.getBoundingClientRect(),v=g.ownerSVGElement.getBoundingClientRect();return [Math.max(r.width/v.width,r.height/v.height),r.right>v.left&&r.left<v.right&&r.bottom>v.top&&r.top<v.bottom]`);
    for (const id of ids) {
      u.say('room ' + id); await fit(); await u.press(`[data-row="${id}"]`);
      let [big, seen] = await share(id); u.check('a click in the list zooms to the room', big > 0.3 && seen, big);
      await fit(); const c = await u.middle(`document.querySelector('[data-room="${id}"] circle')||document.querySelector('[data-room="${id}"]')`); await u.mouse('mousePressed', ...c); await u.mouse('mouseReleased', ...c); await sleep(300);
      [big, seen] = await share(id); u.check('a click on the plan zooms to the room', big > 0.3 && seen, big); await (id === ids[0] ? u.picture('room') : u.look('room ' + id));
      const shows = await u.js('return ' + count('[data-show]'));
      for (let i = 0; i < shows; i++) { const was = await view(); await u.press(`document.querySelectorAll('[data-show]')[${i}]`); u.check('"show on the plan" shows something', await view() !== was); }
      if (/^.*(הקיר ה|הדלת ב)/.test(await u.js('return ' + text('[data-looks]')))) u.check('a remark can be found on the plan', shows > 0);
      if (!await u.js('return ' + has('[data-resize]'))) continue;
      // the walls move only after "change the size" was pressed
      const size = () => u.js(`return ${text(`[data-row="${id}"]`)}.match(/\\d+\\s*×\\s*\\d+/)?.[0]`), wall = () => u.js(`const e=[...document.querySelectorAll('[data-side]')].map(e=>e.getBoundingClientRect()).find(r=>r.height>40&&r.width<30);return e?[e.x+e.width/2,e.y+e.height*.3]:null`);
      const form = () => u.js(`return document.querySelector('[data-room="${id}"]').outerHTML`), was = await size(); let w = await wall(); if (w) { await u.drag(w, [w[0] + 40, w[1]]); u.check('walls stay when sizing is off', await size() === was, [was, await size()]); }
      await fit(); await u.press('[data-resize]'); u.check('sizing zooms to the room', (await share(id))[0] > 0.3); w = await wall();
      if (w) { u.check('the cursor over a wall says it moves', await u.js(`return /resize/.test(getComputedStyle(document.elementFromPoint(${w})).cursor)`)); const line = await form(); await u.drag(w, [w[0] + 30, w[1]]); u.check('a wall moves when sizing is on', await form() !== line, was); await u.drag([w[0] + 30, w[1]], w); }
      await u.press('[data-resize]');
    }
    await approveRooms(u); await u.look('rooms approved'); u.check('approved rooms can be finished', !await u.js(`return document.querySelector('[data-finish]').disabled`));
  } },
  hand: { at: 'empty', async go(u) {
    await u.open('canvas'); await settle(u); await u.picture('placement empty');
    const items = await u.js(`return [...document.querySelectorAll('div[style*=grab]')].filter(e=>/גרור לשרטוט/.test(e.innerText+e.title)).map(e=>{const r=e.getBoundingClientRect();return [(e.innerText||e.title).trim().split('\\n')[0],[r.x+r.width/2,r.y+r.height/2]]})`);
    u.check('there are elements to drag', items.length >= 5, items.length);
    let box; const place = () => u.js(`const r=(document.querySelector('[data-room-hit]')||document.querySelector('[data-room-frame]')||document.querySelector('[data-lit]')||document.querySelector('[data-plan-layer]')).getBoundingClientRect();return [r.x,r.y,r.width,r.height]`), sheet = await u.js(`const r=document.querySelector('[data-plan-layer]').getBoundingClientRect();return [Math.max(r.left,320)+14,r.bottom>800?760:r.bottom-10]`);
    for (const [i, [name, at]] of items.entries()) { u.say('drag ' + name); const n = await u.js('return ' + count('[data-el]')); box = await place(); await u.drag(at, [box[0] + box[2] * (i % 2 ? 0.9 : 0.12), box[1] + box[3] * (i + 1) / (items.length + 1)]); u.check('an element dropped in a room stays', await u.js('return ' + count('[data-el]')) > n); await u.key('Escape', 'Escape'); }
    u.say('drop outside'); const n = await u.js('return ' + count('[data-el]')); const again = await u.js(`const e=[...document.querySelectorAll('div[style*=grab]')].find(e=>/גרור לשרטוט/.test(e.innerText+e.title)),r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
    await u.drag(again, sheet); u.check('an element dropped outside a room says why it was not placed', await u.js(`return ${count('[data-el]')}===${n}&&${has('[data-drop-miss]')}`)); await u.look('dropped outside');
    await u.press(u.button('ביטול פעולה')); u.check('undo takes the last one back', await u.js('return ' + count('[data-el]')) === n - 1);
  } },
  drag: { at: 'placed', pictures: true, async go(u) {
    const places = `return Object.fromEntries([...document.querySelectorAll('[data-el]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.el,[r.x+r.width/2,r.y+r.height/2]]}))`, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    await u.open('canvas'); await settle(u); await u.picture('placement proposed');
    const ids = Object.keys(await u.js(places)); u.check('elements were placed', ids.length > 0);
    for (const id of ids) {
      u.say('hold ' + id.replace(/\d{5,}/g, '')); const was = await u.js(places), [x, y] = was[id]; let held;
      if (await u.js(`const e=document.elementFromPoint(${x},${y});return !(e&&e.closest('[data-plan-layer]'))`)) continue; // under a card or outside the picture
      await u.drag([x, y], [x + 12, y + 8], async () => { await sleep(100); held = await u.js(places); });
      const now = await u.js(places), moved = ids.filter((k) => k !== id && now[k] && far(now[k], was[k]) > 2);
      u.check('nothing is lost while it is held', Object.keys(held).length === ids.length, [ids.length, Object.keys(held).length]);
      u.check('nothing is lost by a small drag', Object.keys(now).length === ids.length, [ids.length, Object.keys(now).length]); u.check('nothing else moves', !moved.length, moved);
      if (now[id] && far(now[id], was[id]) > 1) { await u.key('z', 'KeyZ', 2); const back = await u.js(places); u.check('Ctrl+Z takes it back', back[id] && far(back[id], was[id]) < 2, [was[id], back[id]]); }
      await u.key('Escape', 'Escape');
    }
    u.say('delete'); const [x, y] = (await u.js(places))[ids[0]]; await u.mouse('mousePressed', x, y); await u.mouse('mouseReleased', x, y); await sleep(200); u.check('a click opens the element', await u.js('return ' + has('[data-sel-card]'))); await u.picture('element card');
    await u.key('Delete', 'Delete'); u.check('Delete removes it', await u.js('return ' + count('[data-el]')) === ids.length - 1); await u.key('z', 'KeyZ', 2); u.check('Ctrl+Z brings it back', await u.js('return ' + count('[data-el]')) === ids.length);
    await sleep(1500); await u.reload(); await settle(u); u.check('everything is kept after a refresh', await u.js('return ' + count('[data-el]')) === ids.length);
    // a room that is looked at stays in place when the plan is made again
    u.say('one room'); const hit = await u.js(`const e=document.querySelector('[data-room-hit]');if(!e)return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
    if (hit) { const zoom = () => u.js(`return document.querySelector('[data-sheet]').getBoundingClientRect().width`), z = await zoom(); await u.mouse('mousePressed', ...hit); await u.mouse('mouseReleased', ...hit); await sleep(600); u.check('a click on a room zooms to it', await zoom() > z, [z, await zoom()]); await sleep(3300); await u.picture('one room'); } // what is missing or wrong is lit for three seconds first
  } },
  checks: { at: 'approved', pictures: true, async go(u) {
    await u.open('canvas'); await settle(u); await checksTab(u); await u.picture('checks');
    for (let i = 0; i < 12 && await u.js('return ' + has('[data-next-issue-panel]')); i++) {
      const was = await u.js('return ' + text('[data-issue-callout]')); await u.press('[data-next-issue-panel]'); await sleep(300);
      const now = await u.js('return ' + text('[data-issue-callout]')); u.check('"next problem" shows a problem', now, now); if (i === 0) await u.picture('problem'); if (now === was) break;
    }
    await u.js(`[...document.querySelectorAll('[data-room-group] span')].filter(x=>x.innerText==='הצג').forEach(x=>x.click())`); await sleep(300); await u.look('checks open');
    for (let i = 0; i < 60; i++) { if (!await u.js(`const b=[...document.querySelectorAll('[data-row-ack]')].find(x=>!x.checked);if(b)b.click();return !!b`)) break; await sleep(60); }
    await u.until(has('[data-go-export]'), 'the way to the sheets'); await u.press('[data-go-export]'); await sleep(500); u.check('the checks lead to the sheets', await u.js(`return location.hash==='#/export'`)); await sheets(u);
  } },
  after: { at: 'approved', sample: true, async go(u) {
    await u.open('canvas'); await settle(u); await u.press('[data-step="1"]', 'the details step'); await sleep(400);
    const last = (await stepsOf(u)).length - 1; await u.step(last); await u.look('summary');
    if (await u.js(`return !!(${u.button('שלח')})`)) {
      await u.forbid(/^POST .*\/projects/); await u.press(u.button('שלח')); await sleep(900); u.check('a failed sending says so and can be tried again', await u.js(`return ${has('[data-send-fail]')}&&!!(${u.button('לנסות שוב')})`)); await u.look('sending failed');
      await u.forbid(null, false); await u.press(u.button('לנסות שוב')); await sleep(1500); u.check('the second try works', !await u.js('return ' + has('[data-send-fail]')));
    }
    const save = () => u.js('return ' + has('[data-save-details]'));
    await u.go('projects'); await u.picture('projects'); await u.press('tr[data-plan]'); await sleep(900); await u.press('[data-step="1"]', 'the details step'); await sleep(400);
    u.check('no save button without a change', !await save()); await find(u, `document.getElementById('f-projName')`); await u.type('#f-projName', 'מגדל אחר'); await sleep(300); u.check('a save button after a change', await save()); await u.look('details changed');
    await u.press('[data-save-details]'); await sleep(900); await u.press('[data-step="1"]', 'the details step').catch(() => 0); u.check('no save button after saving', !await save());
    await u.go('projects'); await u.reload(); u.check('the new name is in the list', (await u.js('return document.body.innerText')).includes('מגדל אחר'));
    u.check('one line at most is marked in the menu', await u.js(`return ${count('aside [aria-current]')}`) <= 1);
    u.check('names in the menu begin at the right', await u.js(`return [...document.querySelectorAll('[data-menu-project]')].every(b=>{const r=document.createRange();r.selectNodeContents(b);const t=r.getBoundingClientRect(),p=b.getBoundingClientRect();return p.right-t.right<24})`));
    await u.press('[data-menu-fold]'); u.check('the menu folds', !await u.js('return ' + has('[data-menu-list]'))); await u.press('[data-menu-fold]');
    await u.press('[data-order-open]'); await u.until(has('[data-order-row]'), 'the order'); await u.picture('order'); await u.press('[data-order-excel]'); u.check('the order is saved for Excel', await saved(u, /\.xlsx$/));
    for (const h of ['settings', 'billing', 'export', 'rooms']) { await u.go(h); await sleep(500); await u.picture('page ' + h); }
    await u.go('projects'); await u.press('[data-remove]'); u.check('deleting asks first', await u.js('return ' + has('[data-remove-yes]'))); await u.press('[data-remove-yes]'); await sleep(1200); u.check('a deleted project is gone', !await u.js('return ' + has('tr[data-plan]'))); await u.reload(); u.check('and stays gone', !await u.js('return ' + has('tr[data-plan]')));
  } },
  ...Object.fromEntries(['projects', 'canvas', 'rooms', 'export', 'settings'].map((h) => ['buttons-' + h, { at: 'approved', sample: true, async go(u) { await u.open(h); await sleep(1200); if (h === 'canvas') await settle(u); u.say('buttons'); const dead = await crawl(u, h); u.check('every button does something', !dead.length, dead.join(' ; ')); } }])),
};

/** Waits for a file to come down: a busy computer takes its time. */
const saved = async (u, re) => { for (let i = 0; i < 60; i++) { if (fs.readdirSync(u.dir).some((f) => re.test(f))) return true; await sleep(250); } return false; };

async function sheets(u) {
  await sleep(600); await u.picture('sheets');
  for (let i = 0; i < await u.js('return ' + count('[data-device-row]')); i++) await u.press(`document.querySelectorAll('[data-device-row]')[${i}].querySelector('[data-device="L"]')`);
  const make = `[...document.querySelectorAll('button')].find(b=>/height:\\s*44px/.test(b.getAttribute('style'))&&/width:\\s*100%/.test(b.getAttribute('style')))`;
  if (await u.js(`return (document.querySelector('[data-project=address]')||{}).value===''`)) { await u.press(make, 'making the files'); u.check('a missing address is asked for', await u.js('return ' + text('[role=alert]'))); await u.look('sheets asked'); await u.type('[data-project=address]', 'רחוב הדר 12, בני ברק'); }
  await u.press(make, 'making the files');
  await u.until(`(r=>r.length&&r.every(x=>['ok','fail'].includes(x.dataset.state)))([...document.querySelectorAll('[data-job-file]')])`, 'the files', 300000); await u.look('sheets made');
  const bad = await u.js(`return [...document.querySelectorAll('[data-job-file]')].filter(x=>x.dataset.state!=='ok').map(x=>x.innerText.replace(/\\s+/g,' '))`); u.check('every file was made', !bad.length, bad);
  for (const k of await u.js(`return [...document.querySelectorAll('[data-file]')].map(e=>e.dataset.file)`)) { await u.press(`[data-file="${k}"]`); await sleep(400); }
  await saved(u, /\.zip$/); const files = fs.readdirSync(u.dir).filter((f) => !/\.(png|crdownload)$/.test(f));
  u.check('the files were saved', files.length > 0, files); for (const f of files) u.check('a saved file is not empty', fs.statSync(path.join(u.dir, f)).size > 500, f);
  const dxf = files.find((f) => /\.dxf$/i.test(f)); if (dxf) u.check('the DXF carries the elements', fs.readFileSync(path.join(u.dir, dxf), 'latin1').includes('OMER-'));
}

// ---- the run
const args = process.argv.slice(2), only = args.find((a) => a.startsWith('--only='))?.slice(7).split(','), plans = args.filter((a) => !a.startsWith('--')), own = path.join(run, 'sample.dxf');
if (!plans.length) {
  fs.writeFileSync(own, zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'api/_data/sample-floor.dxf.gz')))); plans.push(own);
  if (process.env.TEST_PLANS) plans.push(...fs.readdirSync(process.env.TEST_PLANS).filter((f) => /\.(pdf|dwg|dxf)$/i.test(f)).map((f) => path.join(process.env.TEST_PLANS, f)));
}
const took = [], t0 = Date.now(), jobs = [];
for (const plan of plans) { // one drawing at a time: finding rooms takes the whole computer
  const sample = plan === own, name = path.basename(plan).replace(/\.\w+$/, '').replace(/\W+/g, '-'), parts = Object.entries(PARTS).filter(([n, p]) => (!only || only.some((o) => n.startsWith(o))) && (sample || (!p.sample && p.at)));
  const ready = parts.some(([, p]) => p.at) ? prepare(name, plan) : {}; Promise.resolve(ready).then(() => took.push([name + ' prepare', Date.now() - t0]));
  for (const [part, p] of parts) jobs.push(async () => {
    const stages = p.at ? await ready : {}, t = Date.now(), from = p.at && stages[p.at]; if (p.at && !from) return; // the walk that prepares it stopped, and said so
    const s = await site(name + '-' + part, { from, env: p.env }), u = await visitor(name + '-' + part, { site: s.url, seed: from?.seed, refused: p.refused, pictures: path.join(ROOT, 'tests', sample ? 'pictures' : '.cache/pictures') });
    try { await p.go(u, { name, plan }); } catch (e) { await u.shot('stopped').catch(() => 0); u.check('the walk reached its end', false, e.message); }
    await u.close(); s.stop(); took.push([name + ' ' + part, Date.now() - t]);
  });
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, os.cpus().length - 2)) }, async () => { while (jobs.length) await jobs.shift()(); }));
}
const failed = results.filter((r) => !r.ok).length;
if (process.env.TIMES) console.log(took.map(([n, ms]) => `${(ms / 1000).toFixed(1)}s ${n}`).join('\n'));
console.log(`browser: ${results.length} checks, ${failed} failed, ${Math.round((Date.now() - t0) / 1000)}s. Pictures: ${OUT}`);
process.exit(failed ? 1 : 0);
