// הלוגיקה של הממשק — הועברה מהעיצוב כמו שהיא, ומחוברת לשכבת ה-API (src/services/api.js).
import { weakPassword } from './password.js';
import React from 'react';
import Layout from './Layout.jsx';
import { CAT, STEP_OF, STEPS, meta } from './catalog.js';
import { DEMO, blank, fromPlan, nearestRoom, focusOn, toCm, sheetRooms, withInner, withOwn, wallStretch, roomPath, wallsPath, inRoom } from './scene.js';
import { zipBlobs } from './zip.js';
import { dxfFacts, pdfFacts, judge } from './verify.js';
import { twinsOf, copyTo } from './twins.js';
import { elevations } from './elev.js';
import { floorsOf, orderRows, orderXlsx } from './order.js';
import { KINDS, check, neededIn, OREN, ACPASS_NOTE, omerLow, lowestCeiling, propose, proposeOmer, unblock, ROUTE_NOTE, ROUTE_LABEL, ROUTES, ROUTES2, DRAINS, DEVICES, RULES, gasRoute, deviceOf, countDevices, rulesFor, pipeOf, omerNames, required, snap, ceilingOf, elementProblems, wallZones, nearest as nearestWall, productNote, SOURCE, measure, wallGaps, placeAt, sprinklerPass, passWalls, CABLE_NOTE, toPlan } from './rules.js';
import { WALL_NAME } from './plan.js';
import { symbol, path } from './symbols.js';
import { place, placeNumbers, spots, wrap } from './labels.js';
import { api } from '../services/api.js';
import * as session from '../services/session.js';
import * as flow from './flow.js';

/** Checks that wait for somebody's agreement, not faults: told calmly, in a colour of their own. */
const TALK_RULES = ['sprinkler'];
const LTR = name => '\u2068' + name + '\u2069'; // a file name inside a Hebrew line keeps its own order: 083.pdf, not pdf.083
const SCREENS = ['login','signup','projects','wizard','rooms','canvas','review','export','billing','settings'];
/** When a warning was approved and by whom: '27.12 · רונן' (an older approval kept the date alone). */
const ackText = v => { const d = typeof v === 'string' ? v : v && v.d, by = v && typeof v === 'object' ? v.by : ''; return [d ? d.split('-').reverse().slice(0, 2).join('.') : '', by].filter(Boolean).join(' · '); };
const screenFromHash = () => { const s = location.hash.replace(/^#\/?/, ''); return s === 'review' ? 'canvas' : SCREENS.includes(s) ? s : null; };
export const MAX_DRAWING_BYTES = 80 * 1024 * 1024;
const EXPORT_NAME = 'SAMPLE-OMER.dxf', SAMPLE_NAME = 'תוכנית לדוגמה'; // the sample plan: a floor from an architect's plan (engine/sample_plan.py)
// Review mode (Oren's remarks next to each question): opened by a link ?review=KEY, remembered in this browser.
const reviewKey = (() => {
  try {
    const q = new URLSearchParams(location.search).get('review');
    if(q === 'off') localStorage.removeItem('omer-review');
    else if(q !== null) localStorage.setItem('omer-review', q || '1');
    return localStorage.getItem('omer-review');
  } catch(e) { return null; }
})();
const NOTE_DELAY_MS = 2000; // auto-save once typing has stopped for 2 s
const stored = k => { try { return sessionStorage.getItem(k); } catch(e) { return null; } };
const store = (k,v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch(e) {} };
const NOT_APPROVED = 'קודם צריך לאשר את הממ״דים בתוכנית';
const fmtSize = b => b >= 1048576 ? (b/1048576).toFixed(1)+'MB' : Math.max(1, Math.round(b/1024))+'KB';
/** Is the downloaded file really what its button says? (the first bytes of a PDF / DWG / DXF) */
const isFormat = async (blob, fmt) => {
  const head = new TextDecoder('latin1').decode(await blob.slice(0, 64).arrayBuffer());
  return fmt === 'pdf' ? head.startsWith('%PDF-') : fmt === 'dwg' ? /^AC1\d{3}/.test(head) : /^\s*(999\s*\r?\n[^\n]*\r?\n\s*)?0\s*\r?\nSECTION/.test(head);
};
const validateDrawing = file => {
  if(!/\.(dwg|dxf|pdf)$/i.test(file.name)) return 'ניתן להעלות קובץ DWG, DXF או PDF';
  if(file.size > MAX_DRAWING_BYTES) return 'הקובץ גדול מ‑80MB';
  if(file.size === 0) return 'הקובץ ריק';
  return '';
};

const OPEN = ['login','signup']; // the only screens without signing in
/** The questionnaire alone: the sign-up form shares the form state, and a password or a card number is never kept or sent with it. */
const formOnly = f => Object.fromEntries(Object.entries(f).filter(([k]) => !/^(su[A-Z]|card)/.test(k)));

/** A drawing is still on its way up, or its rooms are still looked for. */
const looking = uploads => uploads.some(u => u.status === 'uploading' || u.finding);
/** What the customer wrote, to tell whether anything changed. */
const formText = ({f, q, ecN, approvedFile}) => JSON.stringify([Object.entries(formOnly(f)).filter(([, v]) => v).sort(), Object.entries({...q, ptype:flow.ptype(q), builds:flow.builds(q)}).sort(), ecN || 1, !!approvedFile]);
const foundText = (detected, n) => {
  const hits = detected.rooms.filter(r => r.found).length;
  return n === 1 ? 'אושר ממ״ד אחד' : n ? 'אושרו '+n+' ממ״דים' : hits === 0 ? 'לא זוהה ממ״ד' : hits === 1 ? 'זוהה ממ״ד אחד' : 'זוהו '+hits+' ממ״דים';
};
/** The answers a new questionnaire starts with. */
const Q0 = {exec:'יש', sup:'אין', ptype:'חדש', builds:['מגורים'], approved:'לא', hvac:'מיני מרכזי + עילי בממ״ד', unit:'קירית', lowIn:'לא', lowOut:'לא'};
const kept = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e) { return null; } };
const keep = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch(e) { /* private mode */ } };
/** A questionnaire not sent yet, or the corrections not saved yet of a project that was sent. */
const draftKey = id => id ? 'omer-edit-'+id : 'omer-draft-v1';
/** Who the customer is: the part of the form that is the same in every project, kept for the next one. */
const contactOf = f => Object.fromEntries(Object.entries(f).filter(([k, v]) => v && /^(u|arch)[A-Z]/.test(k)));

/** The source of the ממ״ק / ממ״מ rows on the standards page: a regulation for each, one guide. */
const SHARED = 'תקנות ההתגוננות האזרחית: ממ״ק 187, ממ״מ 253א–ב, 254 · אוגדן פיקוד העורף 9/2024 · סעיף 6.1.2 וטבלה 4';
export default class OmerApp extends React.Component {
  static defaultProps = { accent: '#4C6EF5' };

  state = {
    screen:'login', vBrand:'a', vDraw:'a', vAuto:'a',
    suStep:1, suBuild:['מגורים'], suPType:'חדש', suField:'אדריכל', classOpen:false, pay:'card', plan:2, paid:false,
    f:{}, touched:{}, wizTried:'', wizFix:false, ecN:1,
    q:Q0,
    approvedFile:false, projectId:'', sent:[], back:'', waitRooms:'', savedAt:'', // projectId = the form on hand is of a project already sent (sent = all of those); back = the screen its details were opened from; waitRooms = sent while the rooms are still looked for: 'wait', then 'none' if there are none
    wizMode:'full', wizStep:1, wizSeen:[], // wizSeen = the steps already gone past: what they lack stays marked wherever the architect goes back to
    placed:[], blocked:{}, ceil:{}, has:{}, pipe:{}, reviewAt:null, nextId:1, zoom:1, pan:{x:0,y:0}, hover:null, hoverPos:null, tip:null, sel:null, selMsg:'', moveHelp:!stored('omer-move-help'),
    acks:JSON.parse(stored('omer-acks') || '{}'), fixMsg:{},
    fixes:(() => { try { return JSON.parse(localStorage.getItem('omer-fixes') || '[]'); } catch(e) { return []; } })(), // warnings the architect checked and approved, by row; why a fix found no place
    drag:null, dragXY:null, measure:null, mHover:null,
    // where each drawing stands in the architect's own process: set by hand (draft and approved also follow the checks)
    tourDone:(() => { try { return !!localStorage.getItem('omer-tour'); } catch(e) { return true; } })(),
    status:(() => { try { return JSON.parse(localStorage.getItem('omer-status') || '{}'); } catch(e) { return {}; } })(),
    autoPhase:'idle', autoStep:0, autoLeft:5, palFold:false, resultHidden:false,
    side:'rooms', passOpen:false, issueKey:null, // the panel beside the drawing: approving the rooms, or the checks; the issue shown
    apt:Object.fromEntries(DEMO.keys.map(k => [k, 'idle'])), dropMiss:null,
    scene:DEMO, sceneNote:'', saved:'', plans:JSON.parse(stored('omer-plans') || '[]'), // the plan on the drawing screen; the uploaded plans whose rooms are approved
    layer:'all', onlyApt:null, preview:null, inner:{}, exportDone:false, formats:{dxf:true, dwg:true, omer:true, pdf:true}, dwgOk:false, exportedAs:'', exportRev:0,
    settings:{layerPrefix:(() => { try { return localStorage.getItem('omer-layer-prefix') || 'OMER-'; } catch(e) { return 'OMER-'; } })()},
    // ---- חיבור לשרת (לא משנה את הנראות)
    loginEmail:'', loginPass:'', loginKeep:true, loginError:'',
    projects:(() => { try { return JSON.parse(localStorage.getItem('omer-projects') || '{}'); } catch(e) { return {}; } })(), askProject:false, order:null, // each plan's project details; asked for at export when missing
    uploads:[], uploadError:'', user:session.user(), billing:null,
    orderId:'', verify:null, resetting:false, busy:false, sendError:'', toast:'', invoices:null,
    roomsId:stored('omer-rooms'),
    notes:{}, noteOpen:{}, noteState:{}, notesError:''
  };

  componentDidMount(){
    this._mv = e => this.onMove(e);
    this._up = e => this.onUp(e);
    window.addEventListener('pointermove', this._mv);
    window.addEventListener('pointerup', this._up);
    this._hash = () => { const s = screenFromHash(); if(s && s !== this.state.screen) this.go(s); };
    window.addEventListener('hashchange', this._hash);
    this.checkDwg();
    this._out = () => { if(this.state.user && this.state.user.guest) return location.reload(); this._next = this.state.screen; this.setState({user:null, loginError:'החיבור הסתיים. יש להתחבר שוב.'}, () => this.go('login')); };
    window.addEventListener('omer-signed-out', this._out);
    // Ctrl+Z on the drawing screen: back one step (a move, a drop, an automatic run, another Omer place)
    this._key = e => {
      if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z' || e.code === 'KeyZ') && this.state.screen === 'canvas' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){
        e.preventDefault(); this.undo(); return;
      }
      if(this.state.screen === 'canvas' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey){
        if(e.key === '?'){ e.preventDefault(); this.setState(s => ({keysOpen:!s.keysOpen})); return; }
        if(e.key === 'Escape' && this.state.keysOpen){ this.setState({keysOpen:false}); return; }
        if(e.code === 'KeyM'){ e.preventDefault(); this.toggleMeasure(); return; }
        if(e.key === 'Escape' && this.state.measure){ this.setState({measure:null, mHover:null}); return; }
        if(e.code === 'KeyZ'){ this._zAt = Date.now(); return; }
        if((e.code === 'KeyE' && Date.now() - (this._zAt || 0) < 1500) || e.code === 'KeyF'){ e.preventDefault(); this._zAt = 0; this.setState({zoom:1, pan:{x:0, y:0}, onlyApt:null}); return; }
      }
      if(e.key === 'Escape' && this.state.screen === 'canvas' && this.state.onlyApt && !this.state.sel && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){ this.showAll(); return; }
      // the selected element: Delete removes it, the arrows move it 5 cm along its wall, Esc lets it go
      if(this.state.screen !== 'canvas' || !this.state.sel || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
      const by = {ArrowLeft:5, ArrowUp:5, ArrowRight:-5, ArrowDown:-5}[e.key]; // as the card's buttons stand: +5 on the left
      if(e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); this.removeSel(); }
      else if(e.key === 'Escape') this.setState({sel:null, selMsg:''});
      else if(by){ e.preventDefault(); this.moveSel({by}); }
    };
    window.addEventListener('keydown', this._key);
    const initial = screenFromHash();
    // a visitor without an account starts at the entry page; whoever already has work here goes straight to it
    let been = null; try { been = localStorage.getItem('omer-started'); } catch(e) {}
    const fresh = this.state.user && this.state.user.guest && !been;
    this.go(initial && !(initial === 'login' && this.state.user) ? initial : this.state.user && !fresh ? 'projects' : 'login');
    this.handlePaymentReturn();
    if(this.state.user) this.loadMine();
  }
  /** What belongs to the signed-in customer: their approved drawings, the plan left open, the questionnaire's draft. */
  loadMine(){
    // drawings approved earlier, also in another browser session: they open on the drawing screen without waiting
    api.uploads.list().then(r => r && r.plans && this.setState(s => {
      const plans = [...r.plans, ...s.plans.filter(p => !r.plans.some(x => x.id === p.id))];
      store('omer-plans', JSON.stringify(plans));
      return {plans};
    })).catch(() => {});
    if(stored('omer-plan')) this.openPlan(stored('omer-plan'));
    if(reviewKey) api.notes.list(reviewKey).then(r => this.setState({notes:Object.fromEntries(r.notes.map(n => [n.id, n.text || '']))})).catch(e => this.setState({notesError:e.message}));
    api.billing.invoices().then(r => r && this.setState({billing:r, invoices:r.invoices})).catch(() => {});
    const open = stored('omer-project'); // reloaded while the details of a project were on hand
    this.putForm(kept(draftKey('')));
    api.projects.list().then(r => this.setState({sent:r.projects}, () => {
      const p = this.state.screen === 'wizard' && r.projects.find(x => x.id === open);
      if(p) this.putForm(p); else this.formFor(this.state.screen);
    })).catch(() => {});
  }
  /** Another questionnaire on hand: a project that was sent (with the corrections not saved yet), a draft, or null = a new one. */
  putForm(p){
    if(this._sd) this.writeDraft(); // of the one that is left
    const id = p && p.id || '', d = id ? kept(draftKey(id)) : p, sent = id ? {f:p.fields, q:p.answers, ecN:p.contacts, wizMode:p.mode, approvedFile:p.approvedFile} : {};
    const form = x => ({f:x.f || {}, q:{...Q0, ...x.q}, ecN:x.ecN || 1, wizMode:x.wizMode || 'full', approvedFile:!!x.approvedFile});
    this._base = id ? formText(form(sent)) : '';
    const now = form(d || (id ? sent : {f:kept('omer-contact')}));
    const drawings = id ? p.drawingIds.map(x => ({id:x})) : d && d.drawings || [];
    this._drawings = drawings.map(x => x.id).join();
    const uploads = drawings.map(x => ({key:this.upKey(), name:x.name || (this.state.plans.find(q => q.id === x.id) || {}).name || 'שרטוט', meta:'', status:'ok', pct:100, id:x.id}));
    this.setState(s => ({...now, f:{...Object.fromEntries(Object.entries(s.f).filter(([k]) => !(k in formOnly({[k]:1})))), ...now.f}, uploads, uploadError:'', projectId:id,
      wizStep:id ? 1 : d && d.wizStep || 1, wizSeen:d && d.wizSeen || [], wizFix:!!id, touched:{}, wizTried:'', sendError:'', back:'', waitRooms:'', savedAt:d && d.savedAt || ''}));
    store('omer-project', id || null);
    uploads.forEach(u => this.restoreUpload(u));
  }
  /** What the server knows of a drawing whose file was uploaded in an earlier visit. */
  restoreUpload({id, key}){
    const patch = p => this.setState(s => ({uploads:s.uploads.map(u => u.key === key ? {...u, ...p} : u)}));
    api.uploads.get(id).then(r => {
      const n = r.plan && r.plan.done ? r.plan.rooms.filter(x => x.status === 'ok').length : 0;
      patch({name:r.name, meta:r.name.split('.').pop().toUpperCase(), planned:n > 0, ...(r.detected ? {detected:r.detected, found:foundText(r.detected, n)} : {finding:Date.now()})});
      if(!r.detected) this.findRooms(id, patch);
    }).catch(e => { if(e.status === 404) this.setState(s => ({uploads:s.uploads.filter(u => u.key !== key)})); }); // deleted meanwhile
  }
  /** The questionnaire that goes with the drawing on this screen: its answers are what the drawing is checked by. */
  formFor(screen, id = screen === 'rooms' ? this.state.roomsId : ['canvas', 'export'].includes(screen) ? this.state.scene.id : null){
    if(!id || this.state.uploads.some(u => u.id === id)) return;
    const p = this.state.sent.find(x => x.drawingIds.includes(id)), d = kept(draftKey(''));
    if(p) this.putForm(p); else if(d && (d.drawings || []).some(x => x.id === id)) this.putForm(d);
  }
  /** The details of the project on the screen, to correct them or to replace the drawing. */
  openDetails(){
    const {screen, scene, roomsId, plans, projectId, uploads} = this.state, id = screen === 'rooms' ? roomsId : scene.id;
    if(!this.formIsOf(id)) { // from a visit that kept no list of drawings: it joins the draft, unless that is of another drawing
      const d = projectId ? kept(draftKey('')) || {} : {f:formOnly(this.state.f), q:this.state.q, ecN:this.state.ecN, wizMode:this.state.wizMode, drawings:uploads.filter(u => u.id)};
      if((d.drawings || []).length) { this.toast('הפרטים של השרטוט הזה לא נשמרו. השאלון שבטיוטה שייך לשרטוט אחר'); return; }
      this.putForm({f:kept('omer-contact'), ...d, wizStep:1, drawings:[{id, name:(plans.find(p => p.id === id) || {}).name}]});
      this.saveDraft();
    }
    this.setState(s => ({back:screen, sendError:'', ...(s.projectId ? {wizStep:1, wizFix:true} : {})}), () => this.go('wizard'));
  }
  saveDraft(){
    clearTimeout(this._sd);
    this._sd = setTimeout(() => this.writeDraft(), 250);
  }
  writeDraft(){
    clearTimeout(this._sd); this._sd = 0;
    const S = this.state, d = new Date(), form = {f:formOnly(S.f), q:S.q, ecN:S.ecN, wizMode:S.wizMode, approvedFile:S.approvedFile};
    const same = !!S.projectId && formText(form) === this._base; // looked at, or corrected and put back
    const savedAt = same ? '' : String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
    keep(draftKey(S.projectId), same ? null : {...form, wizStep:S.wizStep, wizSeen:S.wizSeen, drawings:S.uploads.filter(u => u.id).map(({id, name}) => ({id, name})), savedAt});
    this.setState({savedAt});
    S.uploads.forEach(u => this.keepProject(u.id));
  }
  /** Whether the form on hand is about this plan: the sample, or a drawing uploaded with it. Any other plan keeps its own details. */
  formIsOf(id){ return !id || this.state.uploads.some(u => u.id === id); }
  /** One order for all the customer's drawings (src/screens/Order.jsx): the devices in the approved rooms of each, as saved. */
  async openOrder(){
    if(this.state.order) { this.setState({order:null}); return; }
    let at = {};
    try { at = JSON.parse(localStorage.getItem('omer-order') || '{}'); } catch(e) { /* private mode */ }
    const mine = {busy:true, plans:{}, off:[], at}; // at = building and floors typed for each plan, kept on this computer
    this.setState({order:mine});
    if(this._ps) this.savePlacement();
    await (this._pq || Promise.resolve());
    const {ceiling} = this.ruleOpts(), plans = {};
    await Promise.all(this.state.plans.map(async ({id}) => {
      try {
        const row = await api.uploads.get(id), kept = row.placement;
        if(!row.plan || !row.plan.done) { plans[id] = {devices:[], warn:'הממ״דים בשרטוט עוד לא אושרו'}; return; }
        const s = withOwn(withInner(fromPlan(id, row.name, row.detected.image, row.plan, ''), kept && kept.inner), kept ? kept.ceil : {}, kept ? kept.has : {}, kept && kept.pipe || {});
        const ok = s.keys.filter(k => kept && kept.apt[k] === 'approved'), left = s.keys.length - ok.length;
        plans[id] = {devices:ok.flatMap(k => kept.placed.filter(p => p.apt === k && p.t === 'omer').map(p => ({room:s.name[k], dev:deviceOf(s.rooms[k], p, ceiling)}))),
          warn:left ? (left === s.keys.length ? 'אף ממ״ד עוד לא אושר' : left === 1 ? 'ממ״ד אחד לא אושר ולא נספר' : left+' ממ״דים לא אושרו ולא נספרו') : ''};
      } catch(e) { plans[id] = {devices:[], warn:'השרטוט לא נטען ולא נספר: '+e.message}; }
    }));
    this.setState(s => (s.order && s.order.at === at ? {order:{...s.order, busy:false, plans}} : null));
  }
  /** The project details of the plan on the screen, as the submission files carry them. */
  projectOf(){
    const {f, scene, plans, projects} = this.state, p = plans.find(x => x.id === scene.id) || {};
    if(this.formIsOf(scene.id)) return {name:f.projName || '', address:f.projAddr || '', office:f.archOffice || '', developer:f.devName || ''};
    return {name:p.project || '', address:p.addr || '', office:'', developer:'', ...projects[scene.id]};
  }
  /** The details of a plan stay with it on this computer: from the form it was uploaded with, or as typed on the export screen. */
  keepProject(id, typed){
    const {f} = this.state;
    if(!id || !typed && !(this.formIsOf(id) && (f.projName || f.projAddr))) return;
    this.setState(s => ({projects:{...s.projects, [id]:typed ? {...s.projects[id], ...typed} : {name:f.projName || '', address:f.projAddr || '', office:f.archOffice || '', developer:f.devName || ''}}}),
      () => { try { localStorage.setItem('omer-projects', JSON.stringify(this.state.projects)); } catch(e) { /* private mode */ } });
  }
  setProject(k, v){
    const {id} = this.state.scene;
    if(this.formIsOf(id)) this.setF({name:'projName', address:'projAddr'}[k], v); else this.keepProject(id, {[k]:v});
  }
  setF(k,v){ this.setState(s => ({f:{...s.f, [k]:v}}), () => k in formOnly({[k]:1}) && this.saveDraft()); }
  touch(k){ this.setState(s => ({touched:{...s.touched, [k]:true}})); }
  pickQ(k,v){ this.setState(s => ({q:{...s.q, [k]:v, ...(k === 'hvac' ? {hvacSet:true} : {})}}), () => this.saveDraft()); }
  setStep(n){ this.setState(s => ({wizStep:n, wizSeen:this.seenAt(s, n), sendError:'', waitRooms:''}), () => this.saveDraft()); }
  /** The steps gone past once step n opens: by name, because the answers add steps and take them away. */
  seenAt(s, n){ return [...new Set([...s.wizSeen, ...(this._secs || []).slice(0, Math.max(s.wizStep, n - 1))])]; }
  removeContact(i){
    this.setState(s => {
      const f = {...s.f}, T = ['Name','Phone','Email'];
      for(let j = i; j < s.ecN - 1; j++) T.forEach(t => { f['ec'+j+t] = s.f['ec'+(j+1)+t] || ''; });
      T.forEach(t => { delete f['ec'+(s.ecN-1)+t]; });
      return {f, ecN:s.ecN - 1};
    }, () => this.saveDraft());
  }
  componentDidUpdate(_, was){
    // the issue chosen ("next issue", a badge, the bar's button) scrolled into view in the checks panel, once
    if(this.state.issueKey && this.state.issueKey !== this._shownKey) {
      const el = [...document.querySelectorAll('[data-check-key]')].find(e => e.getAttribute('data-check-key') === this.state.issueKey);
      if(el) { el.scrollIntoView({block:'nearest'}); this._shownKey = this.state.issueKey; }
    }
    // what stands on an uploaded plan is saved a moment after every change
    this.drawingsChanged(was.uploads);
    const S = this.state, same = ['placed','apt','blocked','autoPhase','inner','ceil','has','pipe'].every(k => S[k] === was[k]);
    if(same || !S.scene.id || !S.scene.keys.length || (S.scene !== was.scene && S.inner === was.inner && S.ceil === was.ceil && S.has === was.has && S.pipe === was.pipe) || S.autoPhase === 'running' || (S.drag && S.drag.kind === 'marker')) return;
    clearTimeout(this._ps);
    this._ps = setTimeout(() => this.savePlacement(), 700);
  }
  /** A drawing was added to the project on hand, replaced or removed: a project already sent is told at once, a draft keeps it. */
  drawingsChanged(before){
    const {uploads, projectId} = this.state;
    if(uploads === before) return;
    if(this.state.waitRooms === 'wait') { // the questionnaire was sent meanwhile: on to the rooms as soon as there are any
      const next = this.afterForm(this.state.wizStep);
      if(!next.stay) next.go();
      else if(!looking(uploads)) this.setState({waitRooms:uploads.some(u => u.detected) ? 'none' : ''});
    }
    const ids = uploads.map(u => u.id).filter(Boolean);
    if(ids.join() === (this._drawings || '')) return;
    this._drawings = ids.join();
    if(!projectId) { this.saveDraft(); return; }
    this.setState(s => ({sent:s.sent.map(p => p.id === projectId ? {...p, drawingIds:ids, drawingName:uploads.map(u => u.name).join(', ')} : p)}));
    api.projects.update(projectId, {drawingIds:ids, drawingName:uploads.map(u => u.name).join(', ')}).catch(() => { if(this.state.projectId === projectId) { this._base = ''; this.saveDraft(); } }); // left as a change to save
  }
  savePlacement(){
    clearTimeout(this._ps); this._ps = 0;
    const {scene, placed, blocked, apt, autoPhase, inner, ceil, has, pipe} = this.state;
    if(!scene.id || !scene.keys.length) return;
    this.setState({saved:'שומר…'});
    // one at a time, so an older state never lands on a newer one
    this._pq = (this._pq || Promise.resolve()).then(() => api.uploads.savePlacement(scene.id, {placed:placed.map(({t, apt, x, y, manual, drop, route, route2, drain, dev, passWall, passS}) => ({t, apt, x, y, manual, drop, route, route2, drain, dev, passWall, passS})), blocked, apt, result:autoPhase === 'result', inner, ceil, has, pipe}))
      .then(() => this.setState({saved:'נשמר'})).catch(e => this.setState({saved:'השמירה נכשלה: '+e.message}));
  }
  componentWillUnmount(){
    window.removeEventListener('pointermove', this._mv);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('hashchange', this._hash);
    window.removeEventListener('omer-signed-out', this._out);
    window.removeEventListener('keydown', this._key);
    clearInterval(this._t); clearInterval(this._c); clearTimeout(this._nx); clearInterval(this._tick);
    Object.keys(this._nt || {}).forEach(id => this.saveNote(id)); // flush notes still waiting for their 2 s
  }

  // ================================================================ review notes
  /** Typing in a note: kept on screen at once, sent to the server 2 s after the last keystroke (or on blur). */
  typeNote(id, meta, text){
    this._nt = this._nt || {}; this._nm = this._nm || {};
    this._nm[id] = meta;
    clearTimeout(this._nt[id]);
    this._nt[id] = setTimeout(() => this.saveNote(id), NOTE_DELAY_MS);
    this.setState(s => ({notes:{...s.notes, [id]:text}, noteState:{...s.noteState, [id]:'dirty'}}));
  }
  saveNote(id){
    if(!this._nt || !(id in this._nt)) return;
    clearTimeout(this._nt[id]); delete this._nt[id];
    const S = this.state, m = this._nm[id];
    this.setState(s => ({noteState:{...s.noteState, [id]:'saving'}}));
    api.notes.save({...m, text:S.notes[id] || '', answers:{...S.q, ptype:flow.ptype(S.q), builds:flow.builds(S.q)}}, reviewKey)
      .then(() => this.setState(s => ({noteState:{...s.noteState, [id]:s.noteState[id] === 'saving' ? 'saved' : s.noteState[id]}})))
      .catch(() => this.setState(s => ({noteState:{...s.noteState, [id]:'error'}})));
  }
  async exportNotes(){
    Object.keys(this._nt || {}).forEach(id => this.saveNote(id));
    try {
      const blob = await api.notes.exportCsv(reviewKey);
      const a = Object.assign(document.createElement('a'), {href:URL.createObjectURL(blob), download:'omer-review-notes.csv'});
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      this.setState({notesError:''});
    } catch(e) { this.setState({notesError:e.message || 'הייצוא נכשל'}); }
  }

  set(k,v){ this.setState({[k]:v}); }
  go(screen, plan){
    // the checks live beside the drawing now: the old review screen opens them there
    if(screen === 'review') { this.setState({side:'checks', resultHidden:false}); screen = 'canvas'; }
    // without signing in only the sign-in screens open; the one asked for opens after it
    if(!OPEN.includes(screen) && !session.token()) { this._next = screen; screen = 'login'; }
    if(this._fresh && !OPEN.includes(screen)) { location.hash = '#/'+screen; location.reload(); return; } // another customer worked in this page before
    this.setState(s => ({screen, hover:null, order:null, waitRooms:screen === 'wizard' ? s.waitRooms : ''})); // the order is counted again each time it is opened
    this.formFor(screen, plan);
    // each screen is a step of its own, so that the browser's back button returns to the one before it
    if(location.hash !== '#/'+screen) history[location.hash ? 'pushState' : 'replaceState'](null, '', '#/'+screen);
  }

  /** r = {token, user} from the server: from here on everything shown is this customer's. */
  signedIn(r, remember){
    if(session.start(r, remember)) this._fresh = true;
    this.setState({user:r.user, loginPass:'', loginError:''});
    if(!this._fresh) this.loadMine();
  }

  // ================================================================ server integration
  async doLogin(){
    const S = this.state;
    if(S.busy) return;
    if(!S.loginEmail.trim() || !S.loginPass) { this.setState({loginError:'יש למלא דואר אלקטרוני וסיסמה'}); return; }
    this.setState({busy:true, loginError:''});
    try {
      const r = await api.auth.login({email:S.loginEmail, password:S.loginPass});
      this.setState({busy:false});
      if(r.verify) this.askCode(r, {email:S.loginEmail, password:S.loginPass}, x => this.enter(x));
      else this.enter(r);
    } catch(e) { this.setState({busy:false, loginError:e.message || 'הכניסה לא הצליחה'}); }
  }
  enter(r){
    this.setState({resetting:false});
    this.signedIn(r, this.state.loginKeep);
    this.go(this._next || 'projects');
    this._next = null;
  }
  /** The address has to be proven first: a code was sent to it. `who` = {email, password}, `then` gets {token, user}. */
  askCode(r, who, then){
    this._who = who; this._then = then; // the password stays out of the state
    this.setState({verify:{email:who.email.trim(), code:'', error:'', note:'', devCode:r.devCode || ''}});
  }
  async sendCode(){
    const V = this.state.verify, patch = p => this.setState(s => ({busy:false, verify:s.verify && {...s.verify, ...p}}));
    if(this.state.busy) return;
    if(V.code.length !== 6) { patch({error:'יש להזין קוד בן 6 ספרות', note:''}); return; }
    this.setState({busy:true});
    try {
      const r = await api.auth.verify({...this._who, code:V.code}), then = this._then;
      this._who = this._then = null;
      this.setState({busy:false, verify:null}, () => then(r));
    } catch(e) { patch({error:e.message || 'הכניסה לא הצליחה', note:''}); }
  }
  async newCode(){
    const patch = p => this.setState(s => ({busy:false, verify:s.verify && {...s.verify, ...p}}));
    if(this.state.busy) return;
    this.setState({busy:true});
    try { patch({code:'', error:'', note:'נשלח קוד חדש', devCode:(await api.auth.login(this._who)).devCode || ''}); }
    catch(e) { patch({error:e.message || 'שליחת הקוד נכשלה. אפשר לנסות שוב', note:''}); }
  }
  /** Leaving wipes this customer's work from the browser; what was uploaded and approved stays on the server. */
  logout(){
    if(this._ps) this.savePlacement();
    const leave = () => { session.wipe(); location.hash = '#/login'; location.reload(); };
    // the server ends the sign-in too; without a connection the browser leaves anyway
    (this._pq || Promise.resolve()).finally(() => Promise.race([api.auth.logout().catch(() => {}), new Promise(r => setTimeout(r, 4000))]).then(leave));
  }
  async removeAccount(password){
    await api.auth.removeAccount(password);
    clearTimeout(this._ps); this._ps = 0;
    session.wipe(); location.hash = '#/login'; location.reload();
  }
  /** The drawing goes for good, with its rooms and what was placed on it. */
  async removePlan(id){
    if(this.state.scene.id === id) { clearTimeout(this._ps); this._ps = 0; }
    await (this._pq || Promise.resolve());
    await api.uploads.remove(id);
    if(this.state.scene.id === id) await this.openPlan(null);
    if(this._work) delete this._work[id];
    if(stored('omer-rooms') === id) store('omer-rooms', null);
    this.setState(s => {
      const plans = s.plans.filter(p => p.id !== id);
      store('omer-plans', JSON.stringify(plans));
      return {plans, uploads:s.uploads.filter(u => u.id !== id)};
    });
  }

  /** The details of a project already sent (id), or the questionnaire begun (''): with the drawings that were not approved yet. */
  async removeProject(id, drawingIds){
    const here = this.state.projectId === id;
    if(here) { clearTimeout(this._sd); this._sd = 0; }
    if(id) await api.projects.remove(id);
    else for(const x of drawingIds.filter(x => x && !this.state.plans.some(p => p.id === x))) await api.uploads.remove(x).catch(e => { if(e.status !== 404) throw e; });
    keep(draftKey(id), null);
    if(drawingIds.includes(this.state.roomsId)) { store('omer-rooms', null); this.setState({roomsId:null, back:''}); }
    this.setState(s => ({sent:s.sent.filter(p => p.id !== id)}));
    if(here) this.putForm(id ? kept(draftKey('')) : null);
  }

  /** Signup step 3: open the account, then charge through the payment provider. */
  async checkout(){
    const S = this.state, F = S.f;
    const customer = {
      firstName:F.suFirst || '', lastName:F.suLast || '', email:F.suEmail || (S.user && S.user.email) || '',
      office:F.suOffice || '', phone:F.suCPhone || F.suOfficePhone || ''
    };
    this.setState({busy:true, payError:''});
    try {
      if(!S.user) {
        const r = await api.auth.signup({...customer, password:F.suPass || '', officeEmail:F.suOfficeEmail || '', officeAddress:F.suAddr || '',
        buildTypes:S.suBuild, projectType:S.suPType, field:S.suField === 'אחר' ? (F.suFieldOther || 'אחר') : S.suField});
        if(r.verify) { // the order goes on once the address is proven
          this.setState({busy:false});
          this.askCode(r, {email:customer.email, password:F.suPass || ''}, x => { this.signedIn(x); this.setState({}, () => this.checkout()); });
          return;
        }
        this.signedIn(r);
      }
      this.setState(s => ({f:{...s.f, suPass:''}}));
      // The card fields on screen are a visual placeholder only. Card data is NEVER sent to our server:
      // with a live provider the customer is redirected to (or shown in an iframe) the provider's secure page.
      const r = await api.payments.checkout({plan:S.plan, method:S.pay, customer});
      if(r.redirectUrl){ window.location.href = r.redirectUrl; return; }
      this.setState({paid:true, orderId:r.orderId || S.orderId, busy:false});
    } catch(e) {
      this.setState({busy:false, payError:e.message || 'התשלום נכשל'});
    }
  }

  /** Back from the provider's hosted payment page: ?payment=success&order=OM-... */
  handlePaymentReturn(){
    const q = new URLSearchParams(location.search);
    const st = q.get('payment');
    if(!st) return;
    const order = q.get('order');
    history.replaceState(null, '', location.pathname + '#/signup');
    if(st === 'success') this.setState({screen:'signup', suStep:3, paid:true, orderId:order || this.state.orderId});
    else this.setState({screen:'signup', suStep:3, paid:false, payError:'התשלום בוטל או נכשל — אפשר לנסות שוב'});
  }

  /** A new project starts clean, with who the customer is already filled in. A questionnaire begun and not sent yet is gone on with. */
  newProject(){
    if(this.state.projectId) this.putForm(kept(draftKey('')));
    this.setState({back:''}, () => this.go('wizard'));
  }
  /** Straight to the name of a project: one already sent, or the draft (null). */
  nameProject(p){
    if(p ? this.state.projectId !== p.id : this.state.projectId) this.putForm(p || kept(draftKey('')));
    this.setState({back:'', wizMode:'full', wizStep:2}, () => { this.go('wizard'); this.setState({}, () => { const el = document.getElementById('f-projName'); if(el) el.focus(); }); });
  }
  /** Where the work goes on after the questionnaire: rooms still to be approved, then the placing, else a drawing to upload. */
  afterForm(uploadStep){
    const ups = this.state.uploads, rooms = ups.find(u => u.id && !u.planned && u.detected && u.detected.rooms.some(r => r.found)), ready = ups.find(u => u.planned && u.id === this.state.scene.id) || ups.find(u => u.planned);
    const to = rooms ? ['לבדיקת הממ״דים', () => this.openRooms(rooms.id)] : ready ? ['להצבת הרכיבים', () => this.openCanvas(ready.id)] : ['להעלאת השרטוט', () => {}];
    return {label:'להמשיך '+to[0], stay:!rooms && !ready, go:() => this.setState({wizStep:uploadStep}, to[1])}; // back in the questionnaire, the drawings are what is left to do
  }
  toast(text){
    clearTimeout(this._toast);
    this.setState({toast:text});
    this._toast = setTimeout(() => this.setState({toast:''}), 6000);
  }
  /** The questionnaire goes to the server: a new project, or the corrections of the one that was already sent. */
  async submitProject(uploadStep){
    const S = this.state, ids = S.uploads.map(u => u.id).filter(Boolean), was = S.projectId;
    const body = {mode:S.wizMode, fields:formOnly(S.f), answers:{...S.q, ptype:flow.ptype(S.q), builds:flow.builds(S.q)}, contacts:S.ecN, approvedFile:S.approvedFile, drawingIds:ids, drawingName:S.uploads.map(u => u.name).join(', ')};
    this.setState({busy:true, sendError:''});
    try {
      const id = was ? (await api.projects.update(was, body), was) : (await api.projects.submit(body)).id;
      clearTimeout(this._sd); this._sd = 0; // a draft about to be saved would come back after it was sent
      keep(draftKey(was), null);
      keep('omer-contact', contactOf(S.f));
      store('omer-project', id);
      this._base = formText(S);
      this.toast(was ? 'השינויים נשמרו' : 'השאלון נשלח');
      this.setState(s => ({projectId:id, sent:[{id, at:(s.sent.find(p => p.id === id) || {at:new Date().toISOString()}).at, ...body}, ...s.sent.filter(p => p.id !== id)], wizFix:true, savedAt:'', busy:false}), () => {
        const {back} = this.state;
        S.uploads.forEach(u => this.keepProject(u.id));
        if(back) { this.setState({back:''}, () => this.go(back)); return; }
        const next = this.afterForm(uploadStep);
        if(next.stay && looking(this.state.uploads)) this.setState({waitRooms:'wait'});
        next.go();
      });
    } catch(e) {
      this.saveDraft();
      this.setState({busy:false, sendError:e.status ? e.message : 'אין חיבור לשרת'});
    }
  }

  /** DWG, DXF or vector PDF, up to 80MB each; several drawings (one per floor / house type). Validated here and again on the server. */
  onDrawingFiles(files){
    [...(files || [])].forEach(file => this.onDrawingFile(file));
  }
  upKey(){ return 'u'+(this._upSeq = (this._upSeq || 0) + 1); }
  /** instead = the drawing on the list this one takes the place of; the old one goes only once the new one is up. */
  onDrawingFile(file, instead){
    if(!file) return;
    const err = validateDrawing(file);
    if(err){ this.setState({uploadError:LTR(file.name)+' · '+err}); return; }
    if(this.state.waitRooms === 'none') this.setState({waitRooms:'wait'}); // another drawing instead of the one without rooms
    const key = this.upKey(), name = file.name, size = fmtSize(file.size);
    const patch = p => this.setState(s => ({uploads:s.uploads.map(u => u.key === key ? {...u, ...p} : u)}));
    const row = {key, name, meta:size+' · מעלה…', status:'uploading', pct:0, id:null};
    this.setState(s => ({uploadError:'', uploads:instead ? s.uploads.flatMap(u => u.key === instead ? [u, row] : [u]) : [...s.uploads, row]}));
    api.uploads.drawing(file, pct => patch({pct, meta:size+' · מעלה… '+pct+'%'}))
      .then(r => patch({meta:[size, r.version].filter(Boolean).join(' · '), status:'ok', pct:100, id:r.id, finding:Date.now()}) ||
        (this.state.uploads.some(u => u.key === key) ? (this.findRooms(r.id, patch), instead && this.removeDrawing(instead, true)) : api.uploads.remove(r.id))) // taken off the list while it was still uploading
      .catch(e => this.setState(s => ({uploads:s.uploads.filter(u => u.key !== key), uploadError:LTR(name)+' · '+(e.message || 'ההעלאה נכשלה')})));
  }
  /** The rooms are looked for after the upload; the drawing stays uploaded also when none is found. */
  findRooms(id, patch){
    patch({finding:Date.now(), problem:'', retry:null});
    api.uploads.detect(id).then(r => {
      const rooms = r.rooms.filter(x => x.found), check = rooms.filter(x => x.check.length).length, scale = r.rooms.some(x => x.try_scale);
      const text = rooms.length === 1 ? 'זוהה ממ״ד אחד' : rooms.length ? 'זוהו '+rooms.length+' ממ״דים' : scale ? 'לא זוהה ממ״ד · קנה המידה כנראה שגוי' : 'לא זוהה ממ״ד';
      patch({finding:0, detected:r, found:text+(check ? ' · לבדיקה: '+check : '')});
    }).catch(e => { // cut off on the way: the drawing itself is up, so looking again is enough
      const cut = !e.status || e.status >= 500;
      patch({finding:0, problem:cut ? 'הזיהוי נקטע לפני שהסתיים. השרטוט נשמר, ואין צורך להעלות אותו שוב' : e.message, retry:cut || e.status === 429 ? () => this.findRooms(id, patch) : null});
    });
  }
  openRooms(id){
    store('omer-rooms', id);
    this.setState({roomsId:id}, () => this.go('rooms'));
  }
  /** The rooms screen found again (another scale) or approved: the upload list says so. */
  /** The kind of protected space the questionnaire gives this drawing: its floor type, by upload order; or the one kind
   *  all floor types share. 'mamad' when the questionnaire does not say. */
  kindFor(id){
    const KIND = Object.fromEntries(Object.entries(KINDS).map(([k, name]) => [name, k]));
    const sp = flow.spacesByPlan(this.state.q, this.state.f).map(x => KIND[x] || null), i = this.state.uploads.findIndex(u => u.id === id);
    const same = sp.length && sp.every(x => x === sp[0]) ? sp[0] : null;
    return (i >= 0 && sp[i]) || same || 'mamad';
  }
  roomsFound(id, detected, plan){
    const n = plan && plan.done ? plan.rooms.filter(r => r.status === 'ok').length : 0;
    this.setState(s => ({uploads:s.uploads.map(u => u.id === id ? {...u, detected, found:foundText(detected, n), planned:n > 0} : u)}));
    this.planReady(id, n > 0);
  }
  /** The rooms of a drawing were approved, or are being changed again: what was placed on the old ones no longer holds. */
  planReady(id, ready){
    if(this.state.plans.some(p => p.id === id) === ready) return; // just looked at: any change takes it off the list first
    if(this._work) delete this._work[id];
    this.setState(s => {
      const file = (s.uploads.find(u => u.id === id) || {}).name || (s.scene.id === id && s.scene.file) || 'תוכנית שהועלתה';
      const plans = [...(ready ? [{id, name:file, at:new Date().toISOString()}] : []), ...s.plans.filter(p => p.id !== id)];
      store('omer-plans', JSON.stringify(plans));
      return {plans, uploads:s.uploads.map(u => u.id === id ? {...u, planned:ready} : u)};
    }, () => {
      const {scene} = this.state;
      if(scene.id !== id) return;
      if(ready) { this.openPlan(id); return; }
      clearTimeout(this._ps); this._ps = 0;
      this._turn = (this._turn || 0) + 1; clearInterval(this._t); clearInterval(this._c);
      this.setState({scene:blank(id, scene.file), sceneNote:NOT_APPROVED, placed:[], blocked:{}, apt:{}, autoPhase:'idle'});
    });
  }
  /** Another plan on the drawing screen: null = the demo. What was placed on the plan that is left waits for its return. */
  async openPlan(id){
    const S = this.state, turn = this._turn = (this._turn || 0) + 1;
    this._work = this._work || {};
    clearInterval(this._t); clearInterval(this._c); clearTimeout(this._nx);
    this._hist = []; // undo belongs to the plan it was made on
    if(this._ps) this.savePlacement();
    if(S.scene.keys.length && S.autoPhase !== 'running' && !(S.scene.id && !S.plans.some(p => p.id === S.scene.id)))
      this._work[S.scene.id] = {scene:S.scene, placed:S.placed, blocked:S.blocked, ceil:S.ceil, has:S.has, pipe:S.pipe, apt:S.apt, autoPhase:S.autoPhase, palFold:S.palFold, layer:S.layer, resultHidden:S.resultHidden};
    store('omer-plan', id);
    this.formFor(S.screen, S.screen === 'canvas' || S.screen === 'export' ? id : null);
    this.keepProject(id);
    const show = (scene, work, note = '') => turn === this._turn && this.setState({
      scene, sceneNote:note, saved:'', placed:[], blocked:{}, inner:{}, ceil:{}, has:{}, pipe:{}, reviewAt:null, roomEdit:'', autoPhase:'idle', autoStep:0, palFold:false, layer:'all', resultHidden:false, hover:null, drag:null, dropMiss:null, omerMsg:null, onlyApt:null, exportDone:false, exportError:'', askProject:false,
      apt:Object.fromEntries(scene.keys.map(k => [k, 'idle'])), zoom:1, pan:{x:0,y:0}, ...work
    }, () => { if(scene.id && scene.keys.length) this.focusRooms(scene.keys); });
    if(!id || this._work[id]) { const w = this._work[id] || {}; show(w.scene || DEMO, w); return; }
    show(blank(id), null, 'טוען את התוכנית…');
    try {
      const row = await api.uploads.get(id);
      if(!row.plan || !row.plan.done) { show(blank(id, row.name), null, NOT_APPROVED); return; }
      const img = await api.uploads.picture(id, row.detected.scale);
      this.setState(s => { // also after the page was reloaded
        const plans = s.plans.some(p => p.id === id) ? s.plans : [{id, name:row.name, rooms:row.plan.rooms.filter(r => r.status === 'ok').length}, ...s.plans];
        store('omer-plans', JSON.stringify(plans));
        return {plans};
      });
      const kept = row.placement;
      show(withOwn(withInner(fromPlan(id, row.name, row.detected.image, row.plan, img), kept && kept.inner), kept ? kept.ceil : {}, kept ? kept.has : {}, kept && kept.pipe || {}), kept && {ceil:kept.ceil || {}, has:kept.has || {}, pipe:kept.pipe || {}, placed:kept.placed.map((p,i) => ({id:'s'+i, step:STEP_OF[p.t], ...p})), apt:kept.apt, blocked:kept.blocked, inner:kept.inner || {}, autoPhase:kept.result ? 'result' : 'idle'});
    } catch(e) { show(blank(id), null, 'התוכנית לא נטענה'); }
  }
  openCanvas(id){ this.setState({screen:'canvas'}, () => { this.go('canvas', id); this.openPlan(id); }); }
  /** Zoom to these rooms, in the part of the screen the summary panel leaves free. */
  focusRooms(keys){
    const el = this._sheet && this._sheet.current, S = this.state;
    if(!el || !keys.length) return;
    const wrap = el.parentElement, W = wrap.clientWidth, left = 0; // the checks panel sits beside the drawing now, not over it
    this.setState({...focusOn(S.scene, keys, {W, H:wrap.clientHeight, sheetW:el.offsetWidth, left, ...(S.onlyApt && keys.length === 1 ? {max:4.5, around:60} : {})}), hover:null,
      onlyApt:S.onlyApt && keys.length === 1 ? keys[0] : null}); // a room shown alone gives way to the next one asked for
  }
  /** An element was let go in a room: that room stays shown alone, as it was while carried, and the view moves only when the
   * room is small on the screen or not all in the part the element's card leaves free. */
  keepOn(a){
    this.setState({onlyApt:a, reviewAt:a}, () => {
      const el = this._sheet && this._sheet.current, S = this.state, b = S.scene.boxes[a];
      if(!el || !b) return;
      const wrap = el.parentElement, W = wrap.clientWidth, H = wrap.clientHeight, u = el.offsetWidth/1000*S.zoom, card = 300;
      const x = W/2 + S.pan.x + (b.x - 500)*u, y = H/2 + S.pan.y + (b.y - S.scene.h/2)*u, w = b.w*u, h = b.h*u;
      if(w > 300 && x > 30 && y > 60 && x + w < W - card && y + h < H - 30) return;
      this.setState(focusOn(S.scene, [a], {W, H, sheetW:el.offsetWidth, right:card, max:4.5, around:60}));
    });
  }
  /** Where a room stands on the screen, and putting it back there: the panels beside the drawing change its width, not the view. */
  roomAt(a){
    const el = this._sheet && this._sheet.current, S = this.state, b = S.scene.boxes && S.scene.boxes[a];
    if(!el || !b) return null;
    const r = el.parentElement.getBoundingClientRect(), u = el.offsetWidth/1000*S.zoom;
    return {a, u, x:r.left + r.width/2 + S.pan.x + (b.x + b.w/2 - 500)*u, y:r.top + r.height/2 + S.pan.y + (b.y + b.h/2 - S.scene.h/2)*u};
  }
  holdRoom(at){
    const now = at && this.state.onlyApt === at.a && this.roomAt(at.a);
    if(!now) return;
    const el = this._sheet.current, S = this.state, b = S.scene.boxes[at.a], r = el.parentElement.getBoundingClientRect(), half = b.w*at.u/2 + 20;
    const x = 2*half > r.width ? r.left + r.width/2 : Math.min(Math.max(at.x, r.left + half), r.right - half); // a panel opened over it: just clear of the panel
    this.setState({zoom:at.u*1000/el.offsetWidth, pan:{x:x - r.left - r.width/2 - (b.x + b.w/2 - 500)*at.u, y:at.y - r.top - r.height/2 - (b.y + b.h/2 - S.scene.h/2)*at.u}});
  }
  /** A click on a room's tag: close in on that room and show it alone, its card open beside it. Again, or Esc: all the rooms. */
  showOnly(a){
    if(this.state.onlyApt === a) return this.showAll();
    this.setState({onlyApt:a, reviewAt:a, roomEdit:'', side:'rooms', resultHidden:false, sel:null, selMsg:'', issueKey:null, dropMiss:null}, () => this.focusRooms([a]));
  }
  /** A click on the tag of a room with open issues: the issue blinks on the drawing and in the room's card, one issue a click.
   * The view stays; only a room that was not shown alone is first closed in on. */
  tagClick(a, rows){
    const S = this.state, there = S.onlyApt === a;
    if(!rows.length) return this.showOnly(a);
    const was = S.lastFlash && S.lastFlash.apt === a ? rows.findIndex(c => c.key === S.lastFlash.key) : -1, row = rows[(was + 1) % rows.length];
    const mine = row.ids.filter(id => S.placed.some(p => p.id === id && p.apt === a)), flash = {apt:a, key:row.key, ids:mine, block:row.ok < 0, talk:TALK_RULES.includes(row.rule) && row.ok === 0, at:Date.now()};
    // the approval panel was closed: it stays closed when the element's own card can tell the issue
    const closed = there && S.resultHidden && mine.length > 0, at = there ? this.roomAt(a) : null;
    clearTimeout(this._fl);
    this.setState({onlyApt:a, reviewAt:a, side:'rooms', resultHidden:closed, sel:closed ? mine[0] : null, selMsg:'', issueKey:null, dropMiss:null, hover:null, flash, lastFlash:flash}, () => {
      if(there) this.holdRoom(at); else this.focusRooms([a]);
      const card = document.querySelector('[data-flash]');
      if(card) card.scrollIntoView({block:'nearest', behavior:'smooth'});
      this._fl = setTimeout(() => this.setState({flash:null}), 3400);
    });
  }
  /** A click on the alert of a missing ceiling height: the room's Omer, whose height is counted from it, blinks. The view stays. */
  flashOmers(key, a){
    const ids = this.state.placed.filter(p => p.t === 'omer' && (!a || p.apt === a)).map(p => p.id);
    clearTimeout(this._fl);
    if(!ids.length) return;
    this.setState({flash:{apt:null, key, ids, at:Date.now()}, hover:null});
    this._fl = setTimeout(() => this.setState({flash:null}), 3400);
  }
  /** The height of the ceiling: of this room alone, or of every room (then no room keeps one of its own). */
  setCeiling(a, cm, all){
    const S = this.state, title = 'גובה התקרה לא הוזן', ceil = all ? {} : {...S.ceil, [a]:+cm};
    this.setState({ceil, scene:withOwn(S.scene, ceil, S.has, S.pipe), roomEdit:''});
    if(!all) return this.keepFix({id:'ceil|' + a, title, text:'גובה תקרת הבטון: ' + cm + ' ס״מ', apt:S.scene.short[a]});
    this.setF('floorCeil', cm);
    this.setState(s => ({fixes:s.fixes.filter(x => !(x.id.startsWith('ceil|') && x.plan === (s.scene.id || 'sample')))}));
    this.keepFix({id:'input|floorCeil', title, field:'floorCeil', label:'גובה תקרת הבטון מפני הריצוף (ס״מ)', ph:'260', apt:S.scene.keys.map(k => S.scene.short[k]).join(' · ')});
  }
  /** An element that is already in the architect's plan: it counts as handled, is not proposed, and is told on the sheets. */
  markHas(a, t, on){
    this.remember();
    this.setState(s => { const has = {...s.has, [a]:[...(s.has[a] || []).filter(x => x !== t), ...(on ? [t] : [])]};
      return {has, scene:withOwn(s.scene, s.ceil, has, s.pipe)}; });
  }
  /** The size of the air pipes in these rooms (ממ״ק / ממ״מ only): 4 or 8 inches. */
  setPipe(keys, size){
    this.remember();
    this.setState(s => { const pipe = {...s.pipe, ...Object.fromEntries(keys.map(k => [k, size]))};
      return {pipe, scene:withOwn(s.scene, s.ceil, s.has, pipe)}; });
  }
  showAll(){ this.setState({flash:null, onlyApt:null, sel:null, selMsg:''}, () => this.focusRooms(this.state.scene.keys)); }
  /** Zoom by a factor around a point given from the middle of the view: what is under it stays under it. */
  zoomBy(f, mx = 0, my = 0){
    this.setState(s => {
      const zoom = Math.max(.5, Math.min(4.5/Math.min(1, s.scene.m), s.zoom*f)), k = zoom/s.zoom;
      return {zoom, pan:{x:mx - (mx - s.pan.x)*k, y:my - (my - s.pan.y)*k}};
    });
  }
  /** Off the questionnaire. A drawing whose rooms were not approved is on no other list, so its file goes too. */
  removeDrawing(key, planToo){
    const u = this.state.uploads.find(x => x.key === key);
    if(planToo && u && [this.state.scene.id, this.state.roomsId].includes(u.id)) this.setState({back:'', roomsId:null}); // nothing of it to go back to
    if(planToo && u && this.state.plans.some(p => p.id === u.id)) { // replaced: what was placed on the old drawing goes with it
      this.removePlan(u.id).catch(e => this.setState({uploadError:LTR(u.name)+' · '+e.message}));
      return;
    }
    this.setState(s => ({uploads:s.uploads.filter(x => x.key !== key)}));
    if(u && u.id && !this.state.plans.some(p => p.id === u.id)) api.uploads.remove(u.id).catch(e => this.setState({uploadError:LTR(u.name)+' · '+e.message}));
  }

  /** What the plan is now, so that the export screen can tell when it has changed since the last download. */
  planSignature(){
    const {placed, apt, f, q} = this.state;
    return JSON.stringify([placed.map(p => [p.t, p.apt, Math.round(p.x*10), Math.round(p.y*10), p.drop || 0, p.route || '', p.route2 || '', p.drain || '', p.dev || '', p.passWall || '', Math.round(p.passS || 0)]), apt, this.state.ceil, this.state.has, this.state.pipe, f.ceilBottom, f.floorCeil, f.lowInH, q.lowIn, q.hvac, f.lowOutH, q.lowOut]);
  }
  /** The submission sheet's own data (api/sheet.py): project, rooms, and the check rows shown on the review screen. */
  /** One produced file to the user's downloads. */
  saveFile(f){ if(f) Object.assign(document.createElement('a'), {href:f.url, download:f.name}).click(); }
  /** The rooms whose plan was rejected: not in the files, and the files say so. */
  leftOut(){ const {scene, apt} = this.state; return scene.keys.filter(k => apt[k] === 'rejected').map(k => scene.name[k]); }
  sheetOf(keys, rows, rev){
    const {f, scene, ceil} = this.state, opts = this.ruleOpts();
    const d = new Date(), date = [d.getDate(), d.getMonth() + 1, d.getFullYear()].map(n => String(n).padStart(2, '0')).join('.');
    return {
      project:this.projectOf(), left:this.leftOut(), hvac:this.hvacText(),
      file:scene.id ? scene.file : SAMPLE_NAME, date, rev:String(rev),
      ceiling:[...(keys.every(k => ceil[k]) ? [] : ['גובה תקרת הבטון '+opts.ceilingCm+' ס״מ'+(opts.assumed ? ' (לא הוזן; ברירת מחדל)' : '')]),
        ...keys.filter(k => ceil[k]).map(k => 'גובה התקרה ב'+scene.name[k]+': '+ceil[k]+' ס״מ'), ...(opts.low ? ['הנמכה '+opts.low+' ס״מ'] : [])].join(' · '),
      rooms:sheetRooms(scene, keys).map(r => { const m = this.state.placed.find(p => p.apt === r.id && p.t === 'omer');
        return {...r, given:this.givenIn(r.id).map(t => meta(t, scene.rooms[r.id]).name), ...(m ? {dev:deviceOf(scene.rooms[r.id], m, opts.ceiling)} : {})}; }), // dev: the version to order, '' = still open
      // the walls of each room seen from inside (api/elev.py): only for a drawing the architect uploaded
      // the questionnaire's unit height and window sill; empty = the usual values, said on the sheet as assumed
      elev:scene.keys.length ? elevations(scene, keys, this.drawn(this.state.placed.filter(p => keys.includes(p.apt))), meta, opts.ceiling).map(r => ({...r,
        bodyH:Number(f.omerH) > 0 ? Number(f.omerH) : 30, sill:Number(f.sill) >= 0 && f.sill !== '' && f.sill != null ? Number(f.sill) : 90,
        guessed:[!(Number(f.omerH) > 0) && 'body', (f.sill === '' || f.sill == null) && 'sill'].filter(Boolean)})) : [],
      rows:[...this.fixRowsForSheet(),
        ...rows.map(r => ({level:r.ok, title:r.title, text:r.rule === 'route' ? r.desc.replace('. ' + ROUTE_NOTE, '') : r.desc, source:r.source || '', apts:r.apt, acked:!!r.acked, ...(r.rule === 'route' ? {proposal:true} : r.rule === 'given' ? {given:true} : {})})),
        ...keys.flatMap(k => (this.state.inner[k] || []).map(m => ({level:1, title:'סוג קיר', text:'קיר '+WALL_NAME[m.wall]+' ('+Math.round(m.a)+'–'+Math.round(m.b)+' ס״מ מהפינה) סומן כקיר פנימי על ידי האדריכל. הזיהוי האוטומטי סימן אותו כקיר חוץ.', source:'', apts:scene.short[k], acked:true})))]
    };
  }
  /** The files' common name: project, drawing, OMER, revision, date ('מגדלי-הים-b2-OMER-R2-20261227'); extra after OMER. */
  fileBase(rev, extra){
    const {scene} = this.state, safe = s => String(s || '').trim().replace(/[\\/:*?"<>|.]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 40);
    const d = new Date(), date = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const plan = scene.id ? scene.file.replace(/\.(dwg|dxf|pdf)$/i, '') : EXPORT_NAME.replace(/-OMER\.dxf$/, '');
    return [safe(this.projectOf().name), safe(plan), 'OMER', extra, 'R' + rev, date].filter(Boolean).join('-');
  }
  /** The last revision exported of this plan, kept on this computer, so a reload goes on from it. */
  revOf(){ try { return JSON.parse(localStorage.getItem('omer-revs') || '{}')[this.state.scene.id || 'sample'] || 0; } catch(e) { return 0; } }
  saveRev(rev){
    try { const m = JSON.parse(localStorage.getItem('omer-revs') || '{}'); m[this.state.scene.id || 'sample'] = rev; localStorage.setItem('omer-revs', JSON.stringify(m)); } catch(e) { /* private mode */ }
  }
  /**
   * Make the chosen files one after the other. Each one shows where it stands (waiting, being made, being checked, ready
   * or failed), is read back from its own bytes and compared with what was asked for (src/app/verify.js), and a file that
   * fails does not stop the others. only = one format to make again, in the same revision, after it failed.
   */
  async doExportFiles(rows, only){
    const {scene, apt, placed, formats, dwgOk} = this.state, {ceiling} = this.ruleOpts(), old = this.state.job;
    const retry = !!(only && old), rev = retry ? old.rev : Math.max(this.state.exportRev, this.revOf()) + 1;
    const keys = scene.keys.filter(k => apt[k] === 'approved');
    const chosen = retry ? [only] : this.exportKinds().filter(k => formats[k]);
    if(!chosen.length) return this.setState({exportError:'יש לבחור לפחות פורמט אחד'});
    const elements = toCm(scene, this.drawn(placed.filter(p => apt[p.apt] === 'approved')), (k, room) => meta(k, room) || {}, ceiling);
    const sheet = {...this.sheetOf(keys, rows, rev), ...this.revSheet(rev, elements)}, cad = dwgOk ? 'dwg' : 'dxf';
    const want = {elements, rooms:sheetRooms(scene, keys).map(r => r.name), prefix:this.layerPrefix(), elev:!!(sheet.elev && sheet.elev.length)};
    const entry = fmt => { const ext = fmt === 'omer' ? cad : fmt; return {fmt, ext, name:this.fileBase(rev, fmt === 'omer' ? 'XREF' : '') + '.' + ext, state:'wait', info:'', problems:[], error:''}; };
    const job = retry ? {...old, files:old.files.map(f => f.fmt === only ? entry(only) : f)} : {rev, t0:Date.now(), files:chosen.map(entry)};
    this.setState({exporting:true, exportError:'', job, outSaved:null, now:Date.now()});
    clearInterval(this._tick);
    this._tick = setInterval(() => this.setState({now:Date.now()}), 1000);
    // where each file stands, kept here too: React applies the state later, and the end of this run must not read it stale
    const now = Object.fromEntries(job.files.map(f => [f.fmt, f.state]));
    const set = (fmt, o) => { if(o.state) now[fmt] = o.state; this.setState(s => ({job:{...s.job, files:s.job.files.map(f => f.fmt === fmt ? {...f, ...o} : f)}})); };
    const blobs = retry ? {...(this._blobs || {})} : {};
    for(const fmt of chosen){
      const f = job.files.find(x => x.fmt === fmt);
      set(fmt, {state:'make', t0:Date.now()});
      try {
        // the OMER layers alone (an XREF for the architect's own drawing) come as DWG where the server makes DWG
        const layers = this.layerPrefix();
        const body = fmt === 'omer' ? {elements, format:cad, only:'omer', layers} : {elements, format:fmt, sheet, layers};
        const pv = this.state.preview, ready = fmt === 'pdf' && pv && pv.blob && pv.sig === this.previewSig(rev);
        const blob = ready ? pv.blob : scene.id ? await api.exports.plan(scene.id, body) : await api.exports.dxf(body);
        if(!(await isFormat(blob, f.ext))) throw new Error('הקובץ שהתקבל אינו '+f.ext.toUpperCase()+' תקין');
        set(fmt, {state:'check', made:Date.now(), size:blob.size});
        const v = await this.checkFile(blob, fmt === 'omer' ? 'xref' : fmt === 'pdf' ? 'pdf' : 'cad', f.ext, want);
        if(v.problems.length) { set(fmt, {state:'fail', t1:Date.now(), info:v.info, problems:v.problems, error:'הקובץ נוצר, אבל הבדיקה מצאה בו חוסר'}); continue; }
        blobs[fmt] = blob;
        set(fmt, {state:'ok', t1:Date.now(), info:v.info, unchecked:!!v.unchecked});
      } catch(e) {
        delete blobs[fmt];
        set(fmt, {state:'fail', t1:Date.now(), error:/Failed to fetch|NetworkError|Load failed/i.test(e.message || '') ? 'אין חיבור לשרת. בדקו את החיבור ונסו שוב' : (e.message || 'ההפקה נכשלה')});
      }
    }
    clearInterval(this._tick);
    this._blobs = blobs;
    const done = job.files.filter(x => now[x.fmt] === 'ok' && blobs[x.fmt]).map(x => ({fmt:x.fmt, name:x.name, blob:blobs[x.fmt]}));
    // every file on its own, and the good ones as one ZIP: one download, so the browser asks nothing about several files
    const all = done.length > 1 ? {fmt:'zip', name:this.fileBase(rev) + '.zip', blob:await zipBlobs(done)} : null;
    (this.state.outFiles || []).forEach(x => URL.revokeObjectURL(x.url));
    const outFiles = [...done, ...(all ? [all] : [])].map(x => ({fmt:x.fmt, name:x.name, size:x.blob.size, url:URL.createObjectURL(x.blob)}));
    if(!done.length) return this.setState({exporting:false, outFiles:[], exportError:'אף קובץ לא הופק. אפשר לנסות שוב כל קובץ בנפרד'});
    // a retry brings the one file that was missing; a first run brings all of them in one go
    const got = retry ? outFiles.find(x => x.fmt === only) : outFiles[outFiles.length - 1];
    if(got) this.saveFile(got);
    const change = retry ? (this.state.outSaved && this.state.outSaved.change) : this.sinceLast(rev, elements);
    if(!retry) { this.saveRev(rev); this.keepExport(rev, elements); }
    const pdf = done.find(x => x.fmt === 'pdf');
    if(pdf && !(this.state.preview && this.state.preview.blob === pdf.blob)) this.showPreview(pdf.blob, this.previewSig(rev), keys);
    this.setState({exporting:false, exportDone:true, exportedAs:this.planSignature(), exportRev:rev, outFiles,
      outSaved:got ? {name:got.name, rev:'R' + rev, change} : null});
  }
  /** What a produced file holds, read back from its bytes. A DWG is read back as DXF by the server, where it makes DWG. */
  async checkFile(blob, kind, ext, want){
    try {
      if(ext === 'pdf') return judge('pdf', pdfFacts(new Uint8Array(await blob.arrayBuffer())), want);
      const text = ext === 'dwg' ? await api.exports.readDwg(blob) : await blob.text();
      return judge(kind, dxfFacts(text, want.prefix), want);
    } catch(e) {
      return {info:'לא נבדק: ' + (e.message || 'הקריאה חזרה נכשלה'), problems:[], unchecked:true};
    }
  }
  /** The elements of the last export of this plan, kept on this computer, to say what changed in the next one. */
  /** The layer prefix the files are made with: the one in the settings when it is a valid one, else OMER-. */
  layerPrefix(){ const p = String(this.state.settings.layerPrefix || '').trim(); return /^[A-Za-z0-9_-]{1,16}$/.test(p) ? p : 'OMER-'; }
  lastExport(){
    try { return JSON.parse(localStorage.getItem('omer-exports') || '{}')[this.state.scene.id || 'sample'] || null; } catch(e) { return null; }
  }
  /** What changed since the last export of this plan, element by element: moved (where it is now), added, removed (where it was). */
  diffLast(rev, elements){
    const last = this.lastExport();
    if(!last || last.rev >= rev) return null;
    const now = elements.map(e => [e.code, e.room || '', Math.round(e.x), Math.round(e.y)]), was = last.els.map(x => [...x]);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1], at = (a, b) => Math.abs(a[2] - b[2]) <= 1 && Math.abs(a[3] - b[3]) <= 1;
    const restNow = now.filter(a => { const i = was.findIndex(b => same(a, b) && at(a, b)); if(i < 0) return true; was.splice(i, 1); return false; });
    const moved = [], added = [];
    restNow.forEach(a => { const i = was.findIndex(b => same(a, b)); if(i < 0) added.push(a); else { was.splice(i, 1); moved.push(a); } });
    return {last, moved, added, removed:was};
  }
  /** The plan's revisions as the title block lists them, newest last; this one included. */
  keepExport(rev, elements){
    try {
      const m = JSON.parse(localStorage.getItem('omer-exports') || '{}'), key = this.state.scene.id || 'sample';
      m[key] = {rev, at:new Date().toISOString().slice(0, 10), els:elements.map(e => [e.code, e.room || '', Math.round(e.x), Math.round(e.y)]),
        revs:this.revSheet(rev, elements).revs};
      localStorage.setItem('omer-exports', JSON.stringify(m));
    } catch(e) { /* private mode */ }
  }
  changeText(d){
    if(!d) return 'גרסה ראשונה';
    const n = (list, one, many) => list.length && (list.length === 1 ? one : list.length + ' ' + many);
    const parts = [n(d.moved, 'רכיב אחד הוזז', 'רכיבים הוזזו'), n(d.added, 'רכיב אחד נוסף', 'רכיבים נוספו'), n(d.removed, 'רכיב אחד הוסר', 'רכיבים הוסרו')].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'ללא שינוי ברכיבים';
  }
  /** For the sheets: the revision table, and a revision cloud around every element that changed since the last revision. */
  revSheet(rev, elements){
    const d = this.diffLast(rev, elements), last = this.lastExport(), day = new Date();
    const date = String(day.getDate()).padStart(2, '0') + '.' + String(day.getMonth() + 1).padStart(2, '0') + '.' + day.getFullYear();
    const before = ((last && last.revs) || (last ? [{rev:'R' + last.rev, date:String(last.at || '').split('-').reverse().join('.'), text:'גרסה קודמת'}] : []))
      .filter(r => r.rev !== 'R' + rev);
    const revs = [...before, {rev:'R' + rev, date, text:this.changeText(d)}].slice(-6);
    const changes = d ? [...d.moved.map(a => ({kind:'moved', code:a[0], room:a[1], x:a[2], y:a[3]})), ...d.added.map(a => ({kind:'added', code:a[0], room:a[1], x:a[2], y:a[3]})),
      ...d.removed.map(a => ({kind:'removed', code:a[0], room:a[1], x:a[2], y:a[3]}))].slice(0, 200) : [];
    return {revs, changes, cloudRev:'R' + rev};
  }
  /** What changed since the last export of this plan, in words, for the download note. */
  sinceLast(rev, elements){
    const d = this.diffLast(rev, elements);
    if(!d) return 'גרסה ראשונה של השרטוט הזה';
    const day = String(d.last.at || '').split('-').reverse().slice(0, 2).join('.');
    return 'מאז R' + d.last.rev + (day ? ' (' + day + ')' : '') + ': ' + this.changeText(d);
  }


  /** The architect marks the stretch of wall an element stands on as inner (a room behind it, not open air), or takes it back. */
  markInner(apt, at, on = true){
    this.setState(s => {
      const room = s.scene.rooms[apt], mine = (s.inner[apt] || []), w = wallStretch(room, at, mine);
      if(!w || w.a === undefined) return null;
      const rest = mine.filter(m => !(m.wall === w.wall && m.a === w.a && m.b === w.b));
      const inner = {...s.inner, [apt]:on ? [...rest, {wall:w.wall, a:w.a, b:w.b}] : rest};
      return {inner, scene:withInner(s.scene, inner), exportError:''};
    });
  }
  /** From a review row: every element of these rooms that the outer-wall rule stops, its stretch marked as inner. */
  innerRow(rooms, rule){
    const S = this.state, {ceiling} = this.ruleOpts();
    rooms.forEach(a => {
      const room = S.scene.rooms[a], own = S.placed.filter(p => p.apt === a);
      if(!room) return;
      elementProblems(room, own, {ceiling}).forEach((list, i) => {
        if(list.some(p => p.rule === rule) && wallStretch(room, own[i], S.inner[a]) && wallStretch(room, own[i], S.inner[a]).ext) this.markInner(a, own[i]);
      });
    });
  }
  /** What the PDF depends on, so that a preview made for it can stand in for it at export. */
  previewSig(rev){ return this.planSignature() + '|' + rev + '|' + JSON.stringify(this.state.acks) + '|' + JSON.stringify([this.state.f, this.projectOf()]); }
  /** The submission sheet as it will be exported, to leaf through page by page before downloading anything. */
  async makePreview(rows){
    const {scene, apt, placed} = this.state, {ceiling} = this.ruleOpts(), rev = Math.max(this.state.exportRev, this.revOf()) + 1;
    const keys = scene.keys.filter(k => apt[k] === 'approved');
    this.setState(s => ({preview:{...(s.preview || {}), busy:true, error:''}}));
    try {
      const elements = toCm(scene, this.drawn(placed.filter(p => apt[p.apt] === 'approved')), (k, room) => meta(k, room) || {}, ceiling);
      const body = {elements, format:'pdf', sheet:{...this.sheetOf(keys, rows, rev), ...this.revSheet(rev, elements)}};
      const blob = scene.id ? await api.exports.plan(scene.id, body) : await api.exports.dxf(body);
      if(!(await isFormat(blob, 'pdf'))) throw new Error('הגיליון שהתקבל אינו PDF תקין. נסו שוב');
      this.showPreview(blob, this.previewSig(rev), keys);
    } catch(e) {
      this.setState(s => ({preview:{...(s.preview || {}), busy:false, error:e.message || 'התצוגה המקדימה נכשלה'}}));
    }
  }
  showPreview(blob, sig, keys){
    const old = this.state.preview;
    if(old && old.url) URL.revokeObjectURL(old.url);
    this.setState({preview:{sig, blob, url:URL.createObjectURL(blob), page:0, busy:false, error:'', pages:['ריכוז', ...sheetRooms(this.state.scene, keys).map(r => r.name)]}});
  }
  /** the export formats this server can make: DWG only where a converter is set up (server/services/dwg.js) */
  /** Whether the server can make DWG. Asked again until it answers: a server restarting at that moment must not hide DWG. */
  checkDwg(tries = 20){
    api.health().then(h => this.setState({dwgOk:!!(h && h.dwg)}), () => tries > 1 && setTimeout(() => this.checkDwg(tries - 1), 3000));
  }
  exportKinds(){ return this.state.dwgOk ? ['dxf', 'dwg', 'omer', 'pdf'] : ['dxf', 'omer', 'pdf']; }

  toSvg(cx, cy){
    const el = this._sheet && this._sheet.current;
    if(!el) return null;
    const r = el.getBoundingClientRect();
    return {x:(cx - r.left)/r.width*1000, y:(cy - r.top)/r.height*this.state.scene.h};
  }

  /** The point of the drawing (sheet units) under the pointer. */
  scenePoint(e){
    const el = this._sheet && this._sheet.current;
    if(!el) return null;
    const b = el.getBoundingClientRect();
    return {x:(e.clientX - b.left)/b.width*1000, y:(e.clientY - b.top)/b.height*this.state.scene.h};
  }
  toggleMeasure(){ this.setState(s => ({measure:s.measure ? null : {pts:[]}, mHover:null, sel:null, hover:null})); }
  onMove(e){
    if(this.state.measure && this.state.measure.pts.length === 1){ const p = this.scenePoint(e); if(p) this.setState({mHover:p}); }
    const d = this.state.drag;
    if(!d) return;
    if(d.kind === 'palette'){ this.setState({dragXY:{x:e.clientX, y:e.clientY}}); return; }
    if(d.kind === 'marker'){
      const p = this.toSvg(e.clientX, e.clientY);
      if(!p) return;
      const at = {x:p.x + d.ox, y:p.y + d.oy};
      this.setState(s => ({dragXY:{x:e.clientX, y:e.clientY}, placed:s.placed.map(m => m.id === d.id ? {...m, ...this.onWalls(m, at)} : m)}));
      return;
    }
    if(d.kind === 'pan'){
      this.setState({pan:{x:d.px + (e.clientX - d.sx), y:d.py + (e.clientY - d.sy)}});
    }
  }
  /** Undo: every change to the placed elements first keeps what was there (up to 50 steps, for the open plan). */
  remember(placed = this.state.placed){
    if(this.state.omerMsg) this.setState({omerMsg:null}); // its "undo" would now take back something else
    this._hist = [...(this._hist || []).slice(-49), {placed, apt:this.state.apt, blocked:this.state.blocked, has:this.state.has, pipe:this.state.pipe, q:this.state.q, phase:this.state.autoPhase === 'running' ? 'result' : this.state.autoPhase}];
    if(this._hist.length === 1) this.forceUpdate();
  }
  undo(){
    const last = (this._hist || []).pop();
    if(!last) return;
    clearInterval(this._t);
    this.setState({placed:last.placed, apt:last.apt, blocked:last.blocked, has:last.has, pipe:last.pipe, q:last.q, scene:withOwn(this.state.scene, this.state.ceil, last.has, last.pipe), omerMsg:null, hover:null, drag:null, autoPhase:last.phase}, () => this.saveDraft());
  }
  /** Where an element may stand while dragged: on the nearest wall of its own room (it never leaves the wall or the room);
   * a sprinkler, in the ceiling, anywhere inside its room. at = where the pointer would put it. */
  onWalls(m, at){
    const room = this.state.scene.rooms[m.apt];
    if(!room) return at;
    if(m.t === 'sprinkler' && inRoom(room, at.x, at.y)) return {x:at.x, y:at.y};
    return toPlan(room, nearestWall(room, at.x, at.y));
  }
  onUp(e){
    const d = this.state.drag;
    if(d && d.kind === 'palette'){
      const p = this.toSvg(e.clientX, e.clientY);
      const apt = p && this.state.scene.keys.length ? nearestRoom(this.state.scene, p.x, p.y) : null, room = apt && this.state.scene.rooms[apt];
      // far from every protected space (more than 1.5 m outside its walls): not added
      const inside = room && inRoom(room, p.x, p.y);
      if(room && (inside || nearestWall(room, p.x, p.y).off <= 150)){
        this.remember();
        // the first element placed by hand: where the list and the approval panel (350 px) leave the drawing too narrow, the panel waits behind its button
        const tight = !this.state.placed.length && this._sheet.current.parentElement.clientWidth - 350 < 900;
        this.setState(s => {
          const m = {id:'m'+s.nextId, t:d.t, apt, manual:true};
          return {placed:[...s.placed, {...m, ...this.onWalls(m, p)}], nextId:s.nextId+1, sel:m.id, selMsg:'', dropMiss:null, resultHidden:tight || s.resultHidden};
        }, () => this.keepOn(apt));
      } else if(room) { // let go on the drawing but not at a ממ״ד: say so, and lead to the nearest one
        const w = this._sheet.current.parentElement.getBoundingClientRect();
        if(e.clientX >= w.left && e.clientX <= w.right && e.clientY >= w.top && e.clientY <= w.bottom) this.setState({dropMiss:{t:d.t, apt}});
      }
    }
    if(d && d.kind === 'marker' && this.state.placed.some(m => m.id === d.id && (m.x !== d.x0 || m.y !== d.y0)))
      this.remember(this.state.placed.map(m => m.id === d.id ? {...m, x:d.x0, y:d.y0} : m));
    if(d && d.kind === 'marker') this.setState(s => ({sel:d.id, selMsg:'', placed:s.placed.map(m => m.id === d.id && (m.x !== d.x0 || m.y !== d.y0) ? {...m, manual:true} : m)}), () => {
      const m = this.state.placed.find(p => p.id === d.id);
      if(m && (m.x !== d.x0 || m.y !== d.y0)) this.keepOn(m.apt);
    });
    if(d && d.kind === 'pan' && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4){
      if(d.tap && !this.state.sel) d.tap(); // a click on a room does what its tag does; with an element's card open it only closes the card
      else this.setState({sel:null, selMsg:''});
    }
    if(d) this.setState({drag:null, dragXY:null});
  }

  /** The needed elements that are already in this room and were not placed on the drawing. */
  givenIn(a){ return (this.state.has[a] || []).filter(t => this.ruleOpts().needs.includes(t) && !this.state.placed.some(p => p.apt === a && p.t === t)); }
  /** Whether this plan has a sprinkler, and who says so: the architect on the drawing, else the questionnaire (the floor type of
   * this drawing), else, for a plan opened without its questionnaire, whether one is placed on it. */
  sprinklerNow(){
    const {q, f, scene, uploads, placed} = this.state, own = q['spr@' + (scene.id || 'sample')];
    if(own) return {on:own === 'כן', by:'לפי בחירתך'};
    if(!this.formIsOf(scene.id)) return {on:placed.some(p => p.t === 'sprinkler'), by:'לפי השרטוט'};
    const said = flow.sprinklersByPlan(q, f), i = uploads.findIndex(u => u.id === scene.id);
    const is = i in said ? said[i] : said.includes('כן') ? 'כן' : said.includes(null) ? null : 'לא';
    return {on:is === 'כן', open:!is, by:is ? 'לפי השאלון' : 'לא נענה בשאלון'};
  }
  /** What the rules need from the questionnaire; for one room, without what is already in it. */
  ruleOpts(a){
    const {q, f} = this.state, c = ceilingOf(f, q), had = (a && this.state.has[a]) || [];
    const all = required({hvac:q.hvac, sprinkler:this.sprinklerNow().on});
    return {needs:(a ? neededIn(all, this.state.placed.filter(p => p.apt === a)) : all).filter(t => !had.includes(t)), ceiling:c.low || c.out ? {cm:c.cm, low:c.low, out:c.out} : c.cm, ceilingCm:c.cm, low:c.low, lowMissing:c.lowMissing, assumed:c.assumed};
  }
  /** What the architect put or dragged by hand in this apartment (Omer apart): it never moves by itself. */
  byHand(a){ return this.state.placed.filter(p => p.apt === a && p.manual && p.t !== 'omer'); }
  /** Up to 3 places for the Omer, best first; none when this AC method has no Omer. */
  omerPlaces(a, hand){
    const o = this.ruleOpts(a);
    return o.needs.includes('omer') ? proposeOmer(this.state.scene.rooms[a], {fixed:hand, ceiling:o.ceiling}) : [];
  }
  /** When every place offered needs a warning: the smallest change that would give a clean one. Worked out once per state. */
  omerFix(a, list){
    if(!list.every(p => p.warns.length)) return '';
    const {ceiling, needs} = this.ruleOpts(a), room = this.state.scene.rooms[a], fixed = this.byHand(a).map(({t, x, y}) => ({t, x, y}));
    const key = JSON.stringify([ceiling, fixed, needs, room]), had = (this._fix = this._fix || {})[a];
    if(!had || had.key !== key) this._fix[a] = {key, fix:unblock(room, 'omer', {fixed, needs, ceiling}).fix};
    return this._fix[a].fix;
  }
  /** One apartment: the Omer (the given place, or the first proposal), then the pipes and cable passage around it. */
  autoApt(a, hand = [], omer = this.omerPlaces(a, hand)[0]){
    if((this.state.has[a] || []).includes('omer')) omer = null; // it is already in the plan
    const o = this.ruleOpts(a), byHand = t => hand.some(h => h.t === t);
    const was = this.state.placed.find(p => p.apt === a && p.t === 'omer') || {}; // its own height, version and drain stay when it moves
    const fixed = [...(omer ? [{t:'omer', x:omer.x, y:omer.y, drop:was.drop, dev:was.dev, drain:was.drain}] : []), ...this.state.scene.marks.filter(m => m.apt === a && m.t !== 'omer' && o.needs.includes(m.t) && !byHand(m.t)).map(m => {
      const s = this.state.placed.find(p => p.apt === a && p.t === 'sprinkler'); // the passage stays where the architect put it
      return m.t === 'sprinkler' && s && s.passWall ? {...m, passWall:s.passWall, passS:s.passS} : m; })];
    const p = propose(this.state.scene.rooms[a], {fixed:[...hand, ...fixed], ...o});
    const missing = o.needs.includes('omer') && !omer ? [{t:'omer', name:'התקן עומר', why:''}] : [];
    // what stands in the way of each one, and the smallest change that would make room for it (kept in `why`, saved with the plan)
    const say = b => { const u = unblock(this.state.scene.rooms[a], b.t, {fixed:[...hand, ...fixed], needs:o.needs, ceiling:o.ceiling});
      return {...b, why:[b.why, u.near, u.fix ? 'השינוי הקטן ביותר שיפתור: '+u.fix : 'לא נמצא שינוי יחיד שפותר'].filter(Boolean).join('. ')}; };
    return {placed:[...fixed, ...p.placed].map(({t, x, y, drop, dev, drain, passWall, passS}) => ({t, x, y, ...(t === 'omer' ? {drop, dev, drain} : passWall ? {passWall, passS} : {}), apt:a, step:STEP_OF[t]})), blocked:[...missing, ...p.blocked].map(say)};
  }
  /** The indoor unit the Omer serves; '' when this AC method has no Omer. */
  unitNow(){ const {q} = this.state; return required({hvac:q.hvac}).includes('omer') ? q.unit || '' : ''; }
  /** Placed elements as they are drawn: the Omer with its indoor unit. */
  drawn(placed){ const unit = this.unitNow(); return unit ? placed.map(p => p.t === 'omer' ? {...p, unit} : p) : placed; }
  /** The AC method in words. The short questionnaire does not ask for it: until somebody chooses, the default is called one. */
  hvacText(){ const {q, wizMode} = this.state, unit = this.unitNow(); return [q.hvac, unit && 'יחידה ' + unit].filter(Boolean).join(' · ') + (wizMode === 'quick' && !q.hvacSet ? ' (ברירת מחדל)' : ''); }
  /** Another AC method or indoor unit, or a sprinkler or none, chosen on the drawing. */
  setHvac(o){ this.answer({...o, hvacSet:true}, ['omer', 'ac8'], 'unit' in o); }
  setSprinkler(on){ this.answer({['spr@' + (this.state.scene.id || 'sample')]:on ? 'כן' : 'לא'}, ['sprinkler']); }
  /** An answer changed on the drawing. Of the `types` it decides about, what is not needed leaves the rooms and what is newly needed
   * is placed around the rest; nothing else moves. An approved room that changed waits for approval again. */
  answer(o, types, again){
    this.remember();
    this.setState(s => ({selMsg:'', q:{...s.q, ...o}}), () => {
      this.saveDraft();
      const {scene, placed, apt, blocked} = this.state, needs = this.ruleOpts().needs, k = Date.now(), next = [], state = {...apt}, stuck = {...blocked}, went = new Set(), came = new Set();
      scene.keys.forEach(a => {
        const mine = placed.filter(p => p.apt === a), kept = mine.filter(p => !types.includes(p.t) || needs.includes(p.t));
        const plan = mine.length && ['pending', 'approved'].includes(apt[a]), r = plan ? this.autoApt(a, kept, kept.some(p => p.t === 'omer') ? null : undefined) : {placed:[], blocked:[]};
        const added = r.placed.filter(p => types.includes(p.t)); // only what the answer is about: an element the architect deleted does not come back
        mine.filter(p => !kept.includes(p)).forEach(p => went.add(p.t)); added.forEach(p => came.add(p.t));
        next.push(...kept, ...added.map((p, i) => ({id:'h'+a+i+k, ...p})));
        if(plan) stuck[a] = r.blocked.filter(b => !kept.some(p => p.t === b.t));
        if(apt[a] === 'approved' && (again || added.length || kept.length < mine.length)) state[a] = 'pending';
      });
      const names = t => [...t].map(x => meta(x).name).join(', ');
      this.setState({placed:next, apt:state, blocked:stuck, hover:null, sel:null, issueKey:null,
        omerMsg:went.size || came.size ? {text:[went.size && 'הוסר: ' + names(went), came.size && 'נוסף: ' + names(came)].filter(Boolean).join(' · ')} : null});
    });
  }
  /** The architect picks another place for the Omer: the automatic elements are arranged again around it. */
  pickOmer(a, place, num){
    const hand = this.byHand(a), r = this.autoApt(a, hand, place), k = Date.now();
    this.remember();
    clearTimeout(this._om);
    this._om = setTimeout(() => this.setState({omerMsg:null}), 9000);
    this.setState(s => ({
      apt:{...s.apt, [a]:'pending'}, blocked:{...s.blocked, [a]:r.blocked}, hover:null, issueKey:null, omerMsg:{apt:a, num},
      placed:[...s.placed.filter(p => p.apt !== a), ...hand, ...r.placed.map((p,i) => ({id:'o'+a+i+k, ...p}))]
    }));
  }
  /** On drop: the element belongs to the nearer apartment, and lands on its wall when it is close to one. */

  /** The selected element along its wall: to `d` cm from its corner, or `by` cm further from it. */
  moveSel({d, by}){
    const S = this.state, m = S.placed.find(p => p.id === S.sel), room = m && S.scene.rooms[m.apt];
    if(!room) return;
    const ms = measure(room, m, this.ruleOpts().ceiling);
    if(ms.cm == null) return;
    const p = snap(room, {...m, ...placeAt(room, m, d != null ? d : ms.cm + by)});
    this.remember();
    this.setState(s => ({selMsg:'', placed:s.placed.map(x => x.id === m.id ? {...x, x:p.x, y:p.y, manual:true} : x)}));
  }
  /** What the architect sets for one Omer, the selected one unless told: its height under the ceiling (drop), the gas pipes' way and where it goes on to, the drain, the version. */
  setOmer(o, id = this.state.sel){
    if('drop' in o) { const [lo, hi] = RULES.omerDrops; o = {drop:o.drop ? Math.max(lo, Math.min(hi, Math.round(o.drop))) : undefined}; }
    this.remember();
    this.setState(s => ({selMsg:'', placed:s.placed.map(x => x.id === id && x.t === 'omer' ? {...x, ...o} : x)}));
  }
  /** The selected sprinkler's passage: on another wall ('' = open again), or cm from the corner it is measured from. */
  setPass({wall, cm}){
    const S = this.state, m = S.placed.find(p => p.id === S.sel), room = m && S.scene.rooms[m.apt];
    if(!room || m.t !== 'sprinkler') return;
    let o = {passWall:undefined, passS:undefined};
    if(cm != null || wall) {
      const p = sprinklerPass(room, cm != null ? m : {...m, passWall:wall, passS:undefined}); // a new wall: straight from the head
      if(!p) return;
      const corner = nearestWall(room, p.ref.x, p.ref.y), s0 = ['N', 'S'].includes(p.wall) ? (p.ref.x - room.x0)*room.k : (p.ref.y - room.y0)*room.k;
      o = {passWall:p.wall, passS:cm != null && corner ? s0 + (p.s >= s0 ? 1 : -1)*Math.max(0, cm) : p.s};
    }
    this.remember();
    this.setState(s => ({selMsg:'', placed:s.placed.map(x => x.id === m.id ? {...x, ...o} : x)}));
  }
  /** A warning approved by the architect, or taken back. key = the row's own text, so a change makes it a new warning. */
  /** The fixes on this plan as rows of the compliance report: passed, said what was done. */
  fixRowsForSheet(){
    const S = this.state, plan = S.scene.id || 'sample';
    return S.fixes.filter(x => x.plan === plan).map(x => ({level:1, title:'תוקן · ' + x.title,
      text:(x.field ? x.label.replace(/\s*\(ס״מ\)$/, '') + ': ' + (S.f[x.field] ? S.f[x.field] + ' ס״מ' : 'נמחק') : x.text) + ' · ' + String(x.d || '').split('-').reverse().join('.') + (x.by ? ' · ' + x.by : ''),
      source:'', apts:x.apt || '', acked:false}));
  }
  /** One fix on record (replacing an earlier one with the same id): kept after the warning it fixed is gone. */
  keepFix(fix){
    this.setState(s => {
      const u = s.user || {}, by = [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || '';
      const fixes = [...s.fixes.filter(x => x.id !== fix.id), {...fix, plan:s.scene.id || 'sample', d:new Date().toISOString().slice(0, 10), by}].slice(-100);
      try { localStorage.setItem('omer-fixes', JSON.stringify(fixes)); } catch(e) {}
      return {fixes};
    });
  }
  ackRow(key, on){
    this.setState(s => {
      const acks = {...s.acks};
      const u = s.user || {}, by = [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || '';
      if(on) acks[key] = {d:new Date().toISOString().slice(0, 10), by}; else delete acks[key];
      store('omer-acks', JSON.stringify(acks));
      return {acks};
    });
  }
  /** The elements of a warning row moved to the nearest place where they raise nothing, the rest staying where they are.
   * rooms: the apartments of the row; text: the warning as the rules wrote it. */
  fixRow(key, rooms, text){
    const S = this.state, {ceiling} = this.ruleOpts(), bad = l => l.filter(p => p.level < 1).length;
    let placed = S.placed, moved = 0, failed = 0;
    for(const a of rooms){
      const room = S.scene.rooms[a];
      if(!room) continue;
      const own = () => placed.filter(p => p.apt === a);
      own().forEach((el, i) => {
        if(el.t === 'sprinkler' || !elementProblems(room, own(), {ceiling})[i].some(p => p.level === 0 && p.text === text)) return;
        const before = elementProblems(room, own(), {ceiling}).reduce((n, l, j) => n + (j === i ? 0 : bad(l)), 0);
        const here = nearestWall(room, el.x, el.y), spots = [];
        for(const wall of ['N', 'E', 'S', 'W']) for(let s = 0; s <= 1500; s += 5) {
          const p = toPlan(room, {wall, s}), n = nearestWall(room, p.x, p.y);
          if(n.wall === wall && Math.abs(n.s - s) < 1 && n.off < 1) spots.push({...p, d:wall === here.wall ? Math.abs(s - here.s) : 10000 + Math.hypot(p.x - el.x, p.y - el.y)});
        }
        spots.sort((x, y) => x.d - y.d);
        const ok = spots.find(p => {
          const trial = own().map(x => x.id === el.id ? {...x, x:p.x, y:p.y} : x), per = elementProblems(room, trial, {ceiling});
          return !per[i].some(q => q.level < 1) && per.reduce((n, l, j) => n + (j === i ? 0 : bad(l)), 0) <= before;
        });
        if(!ok) { failed++; return; }
        placed = placed.map(x => x.id === el.id ? {...x, x:ok.x, y:ok.y, manual:true} : x);
        moved++;
      });
    }
    if(!moved) return this.setState(s => ({fixMsg:{...s.fixMsg, [key]:failed ? 'לא נמצא מקום שבו הרכיב עומד בכל הכללים כשהשאר נשארים במקומם. אפשר להזיז בשרטוט או לאשר.' : 'אין רכיב לתיקון'}}));
    this.remember();
    this.setState(s => ({placed, fixMsg:{...s.fixMsg, [key]:''}}));
    const title = key.split('|')[1] || '';
    this.keepFix({id:'move|' + key, title, text:'תיקון אוטומטי: ' + (moved === 1 ? 'רכיב אחד הוזז' : moved + ' רכיבים הוזזו') + ' למקום שעומד בכללים (' + text + ')',
      apt:(key.split('|')[3] || '').split(',').join(' · ')});
  }
  removeSel(){
    const id = this.state.sel;
    if(!this.state.placed.some(p => p.id === id)) return;
    this.remember();
    this.setState(s => ({sel:null, selMsg:'', placed:s.placed.filter(p => p.id !== id)}));
  }
  /** The selected element back where the automatic proposal puts it, the others staying where they are. */
  autoSel(){
    const S = this.state, m = S.placed.find(p => p.id === S.sel), room = m && S.scene.rooms[m.apt];
    if(!room) return;
    const o = this.ruleOpts(), others = S.placed.filter(p => p.apt === m.apt && p.id !== m.id).map(({t, x, y, drop}) => ({t, x, y, drop}));
    let p = null;
    if(m.t === 'omer') p = proposeOmer(room, {fixed:others, ceiling:o.ceiling})[0];
    else if(m.t === 'sprinkler') p = S.scene.marks.find(k => k.apt === m.apt && k.t === 'sprinkler');
    else p = propose(room, {fixed:others, needs:m.t.startsWith('vent') ? ['vent_in', 'vent_out'] : [m.t], ceiling:o.ceiling}).placed.find(k => k.t === m.t);
    if(!p) return this.setState({selMsg:'אין לרכיב הזה מיקום מותר אוטומטי כשהשאר נשארים במקומם'});
    this.remember();
    this.setState(s => ({selMsg:'', placed:s.placed.map(x => x.id === m.id ? {...x, x:p.x, y:p.y, manual:false, ...(x.t === 'omer' ? {drop:undefined, route:undefined, route2:undefined} : {passWall:undefined, passS:undefined})} : x)}));
  }

  startAuto(){
    const {keys} = this.state.scene, each = v => Object.fromEntries(keys.map(k => [k, v]));
    if(!keys.length) return;
    clearInterval(this._t); clearInterval(this._c);
    if(this.state.placed.length) this.remember();
    const at = this.state.onlyApt ? this.roomAt(this.state.onlyApt) : null;
    this.setState({autoPhase:'running', autoStep:0, autoLeft:5, palFold:true, placed:[], apt:each('idle'), hover:null, layer:'omer', resultHidden:false}, () => this.holdRoom(at)); // the rooms' details alone; a room in focus stays in focus
    let n = 0;
    const made = keys.map(k => [k, this.autoApt(k)]), all = made.flatMap(([, r]) => r.placed), blocked = Object.fromEntries(made.map(([k, r]) => [k, r.blocked]));
    this._t = setInterval(() => {
      n++;
      const placed = all.filter(p => p.step <= n).map((p,i) => ({id:'a'+i, ...p}));
      if(n >= 6){
        clearInterval(this._t); clearInterval(this._c);
        const now = this.state.onlyApt ? this.roomAt(this.state.onlyApt) : null;
        this.setState({autoStep:6, placed, blocked, autoPhase:'result', apt:each('pending')}, () => this.state.onlyApt ? this.holdRoom(now) : this.focusRooms(keys));
      } else {
        this.setState({autoStep:n, placed});
      }
    }, 830);
    this._c = setInterval(() => this.setState(s => ({autoLeft:Math.max(0, +(s.autoLeft - 1).toFixed(0))})), 1000);
  }
  /** Approve/reject rooms; once every room is decided, the checks open beside the drawing (a short pause, so "approved" is seen). */
  setApt(patch){
    this.setState(s => ({apt:{...s.apt, ...patch}}), () => {
      clearTimeout(this._nx);
      if(Object.values(this.state.apt).every(v => v === 'approved' || v === 'rejected'))
        this._nx = setTimeout(() => { if(this.state.screen === 'canvas') this.setState({side:'checks', resultHidden:false}); }, 700);
    });
  }
  /** The plan of one room laid into its twins (the same room, maybe mirrored): what was there is replaced, Ctrl+Z brings it back. */
  copyToTwins(a, keys){
    const S = this.state, from = S.scene.rooms[a], src = S.placed.filter(p => p.apt === a);
    if(!from || !src.length || !keys.length) return;
    this.remember();
    const twins = twinsOf(S.scene.rooms, a).filter(t => keys.includes(t.key));
    let id = S.nextId;
    const added = twins.flatMap(t => copyTo(from, S.scene.rooms[t.key], t.view, src, {ceiling:this.ruleOpts().ceiling}).filter(p => !(S.has[t.key] || []).includes(p.t)).map(p => ({...p, id:'m' + (id++), apt:t.key, manual:false, twin:a})));
    const pipe = {...S.pipe, ...Object.fromEntries(twins.map(t => [t.key, from.pipe]))}; // the same pipes, also in size
    this.setState(s => ({placed:[...s.placed.filter(p => !keys.includes(p.apt)), ...added], nextId:id, sel:null, pipe, scene:withOwn(s.scene, s.ceil, s.has, pipe),
      apt:{...s.apt, ...Object.fromEntries(keys.map(k => [k, 'pending']))},
      twinMsg:{from:a, keys, moved:added.filter(p => p.shifted).map(p => p.apt), at:Date.now()}}));
  }
  /** One issue of the checks: its row marked, its first element selected, its room brought into view. */
  showIssue(key, rooms, ids){
    this.setState({issueKey:key, issueAt:Date.now(), side:'checks', resultHidden:false, sel:ids[0] || null, selMsg:'', hover:null, layer:this.state.layer === 'arch' ? 'all' : this.state.layer}, () => {
      if(rooms.length) this.focusRooms(rooms);
      setTimeout(() => { try { const row = document.querySelector('[data-check-key="' + CSS.escape(key) + '"]'); row && row.scrollIntoView({block:'nearest', behavior:'smooth'}); } catch(e) {} }, 60);
    });
  }
  retryApt(a){
    this.remember();
    this.setState(s => ({apt:{...s.apt, [a]:'running'}, placed:s.placed.filter(p => p.apt !== a)}));
    const r = this.autoApt(a), {scene} = this.state;
    setTimeout(() => this.setState(s => s.scene !== scene ? null : ({
      apt:{...s.apt, [a]:'pending'}, blocked:{...s.blocked, [a]:r.blocked},
      placed:[...s.placed, ...r.placed.map((p,i) => ({id:'r'+a+i+Date.now(), ...p}))]
    })), 1300);
  }

  renderVals(){
    const S = this.state, acc = this.props.accent || '#4C6EF5';
    const V = k => S['v'+k];
    const upxM = () => { const el = this._sheet && this._sheet.current; return 1000/((el ? el.offsetWidth : 1000)*S.zoom); };

    const brandScreen = ['login','signup'].includes(S.screen);
    const vKey = brandScreen ? 'vBrand' : (S.autoPhase !== 'idle' ? 'vAuto' : 'vDraw');
    const vShow = brandScreen || S.screen === 'canvas';
    const vLabel = brandScreen ? 'זהות' : (S.autoPhase !== 'idle' ? 'חוויית הצבה' : 'עמוד שרטוט');
    const chip = on => 'width:26px;height:22px;border:0;cursor:pointer;font-size:11px;font-family:inherit;'+(on?'background:'+acc+';color:#fff':'background:transparent;color:#8C8A82');

    const dot = (c, size, fs) => 'width:'+size+'px;height:'+size+'px;border-radius:50%;background:'+c+';color:#fff;display:flex;align-items:center;justify-content:center;font-size:'+fs+'px;font-weight:600;flex:none;font-family:Rubik';
    const opt = on => 'height:36px;padding:0 14px;border:1px solid '+(on?acc:'#DEDCD5')+';background:'+(on?'#F2F4FF':'#fff')+';color:'+(on?'#26398F':'#4A4943')+';font-size:12.5px;cursor:pointer;font-family:inherit;'+(on?'font-weight:500':'');

    // ---- form fields + validation
    const vErr = (kind, v) => {
      if(!v) return '';
      const t = String(v).replace(/[\s-]/g, '');
      if(kind === 'phone' && !/^0\d{8,9}$/.test(t)) return 'מספר טלפון לא תקין';
      if(kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim())) return 'כתובת דוא״ל לא תקינה';
      if(kind === 'num' && !/^\d+(\.\d+)?$/.test(t)) return 'יש להזין מספר';
      if(kind === 'pw' && String(v).length < 8) return 'לפחות 8 תווים';
      if(kind === 'pw') return weakPassword(v, String(S.f.suEmail || '').trim().toLowerCase());
      return '';
    };
    const inp = bad => 'width:100%;height:40px;padding:0 11px;border:1px solid '+(bad ? '#C2255C' : '#DEDCD5')+';background:'+(bad ? '#FFF5F8' : '#FBFAF8')+';font-family:inherit;font-size:13px';
    const fld = (key, label, kind, ph, wrap) => {
      const v = S.f[key] || '', err = vErr(kind, v), show = !!err && !!S.touched[key];
      const ltr = kind && kind !== 'text';
      return {key, label, value:v, err, hasErr:show,
        ph:ph || (kind === 'phone' ? '050-0000000' : kind === 'email' ? 'name@company.co.il' : ''),
        type:kind === 'email' ? 'email' : kind === 'phone' ? 'tel' : kind === 'pw' ? 'password' : 'text',
        set:e => this.setF(key, e.target.value), blur:() => this.touch(key),
        style:inp(show)+(ltr ? ';direction:ltr;text-align:right' : ''), wrap:wrap || 'min-width:0'};
    };
    const qOpts = (k, arr, small) => arr.map(o => ({label:o, style:opt(S.q[k] === o)+(small ? ';height:30px;padding:0 14px' : ''), go:() => this.pickQ(k, o)}));
    const need = x => x.value || x.err ? {...x, required:true} : {...x, required:true, err:'יש למלא '+x.label.replace(/ \(.*\)$/, ''), hasErr:!!S.touched[x.key], style:inp(!!S.touched[x.key])+(x.type === 'text' ? '' : ';direction:ltr;text-align:right')};
    const fSuUser = [need(fld('suFirst','שם פרטי','text','ישראל')), fld('suLast','שם משפחה','text','כהן'), need(fld('suEmail','דואר אלקטרוני','email','name@office.co.il')), need(fld('suPass','סיסמה','pw','לפחות 8 תווים'))];
    const fSuOffice = [fld('suOffice','שם המשרד','text','אדריכלים בע״מ'), fld('suOfficePhone','טלפון המשרד','phone','03-0000000'), fld('suOfficeEmail','דוא״ל המשרד','email','office@company.co.il'), fld('suAddr','כתובת','text','רחוב, עיר')];
    const fSuContact = [fld('suCName','שם'), fld('suCPhone','טלפון נייד','phone'), fld('suCEmail','דוא״ל','email')];
    const fCard = [fld('cardNo','מספר כרטיס','ltr','0000 0000 0000 0000','min-width:0;grid-column:1/-1'), fld('cardExp','תוקף','ltr','MM/YY'), fld('cardCvv','CVV','ltr','123'), fld('cardId','ת״ז בעל הכרטיס','ltr'), fld('cardName','שם בעל הכרטיס')];
    const PLANS = [['ניסיון','שרטוט בודד, ללא חיוב','0 ₪'],['בסיס','עד 10 שרטוטים · משתמש אחד','— ₪'],['מקצועי','עד 40 שרטוטים · 3 משתמשים','— ₪'],['משרד','ללא הגבלה','— ₪']];
    const isTrial = S.plan === 0;
    const suStepFields = {1:fSuUser, 2:[...fSuOffice, ...fSuContact], 3:[]};

    const fProj = [fld('projName','שם הפרויקט'), fld('projAddr','כתובת הפרויקט','text','רחוב, עיר')];
    const fDev = [fld('devName','שם יזם'), fld('devContact','איש קשר'), fld('devPhone','טלפון','phone'), fld('devEmail','מייל','email')];
    const fExec = [fld('execCompany','שם חברה'), fld('execPM','מנהל פרויקט'), fld('execEng','מהנדס ביצוע')];
    const execContacts = Array.from({length:S.ecN}, (_, i) => ({
      num:String(i+1), canRemove:S.ecN > 1, remove:() => this.removeContact(i),
      fields:[fld('ec'+i+'Name','שם'), fld('ec'+i+'Phone','טלפון','phone'), fld('ec'+i+'Email','מייל','email')]
    }));

    // ---- the questionnaire tree (src/app/flow.js) -> view blocks
    // a note next to a question (review mode only): id "step|question"
    const NOTE_LABEL = {dirty:'…', saving:'שומר…', saved:'נשמר', error:'השמירה נכשלה'};
    const noteFor = (sec, target, question, pos) => {
      if(!reviewKey || !sec) return null;
      const id = sec+'|'+target, text = S.notes[id] || '', st = S.noteState[id];
      const meta = {step:sec, stepTitle:secName(sec), stepPos:SECS.indexOf(sec), target, question, pos};
      return {open:!!S.noteOpen[id], has:!!text.trim(), text, status:NOTE_LABEL[st] || '', bad:st === 'error',
        btnStyle:'height:22px;min-width:26px;padding:0 6px;margin-inline-start:8px;border:1px solid '+(text.trim() ? '#E8590C' : '#DEDCD5')+';background:'+(text.trim() ? '#FFF4E6' : '#fff')+';cursor:pointer;font-size:11.5px;vertical-align:middle',
        toggle:() => this.setState(s => ({noteOpen:{...s.noteOpen, [id]:!s.noteOpen[id]}})),
        change:e => this.typeNote(id, meta, e.target.value), blur:() => this.saveNote(id)};
    };
    let notePos = 0;
    const viewBlocks = (list, sec) => list.map(b => {
      if(b.kind === 'choice') return {isChoice:true, title:b.title, hint:b.hint || '', help:b.help || '', required:!!b.required,
        gap:b.required && !b.value ? {key:b.key, label:b.short, value:'', err:'יש לבחור תשובה', hasErr:!!S.touched[b.key]} : null, id:'f-' + b.key, note:noteFor(sec, b.key, b.title, notePos++), opts:b.options.map(o => {
        const on = b.multi ? b.value.includes(o) : b.value === o;
        return {label:o, on, style:opt(on), go:() => b.multi
          ? this.setState(s => ({q:{...s.q, [b.key]:flow.toggleBuild(s.q, o)}}), () => this.saveDraft())
          : this.pickQ(b.key, o)};
      })};
      if(b.kind === 'fields') return {isFields:true, title:b.title || '', hint:b.hint || '', fields:b.items.map(x => { const v = fld(x.key, x.label, x.kind, x.ph); return {...(x.required ? need(v) : v), note:noteFor(sec, x.key, x.label, notePos++)}; })};
      if(b.kind === 'text') return {isText:true, title:b.title || '', body:b.body};
      return {isGroup:true, title:b.title, hint:b.hint || '', blocks:viewBlocks(b.blocks, sec)};
    });
    const rawBlocks = sec => sec === 'char' ? flow.charBlocks(S.q) : sec === 'hvac' ? flow.hvacBlocks(S.q) : sec === 'pros' ? flow.prosBlocks()
      : sec === 'intro' ? flow.introBlocks().filter(b => !(this.state.user && this.state.user.guest && b.kind === 'text')) : sec === 'sup' ? (S.q.sup === 'יש' ? flow.supBlocks() : null)
      : sec.startsWith('b:') ? flow.buildBlocks(sec.slice(2), S.q, S.f) : null;
    const blockFields = list => list.flatMap(b => b.isFields ? b.fields : b.gap ? [b.gap]
      : b.isGroup ? blockFields(b.blocks).map(x => x.key.endsWith('spr') && list.filter(g => g.isGroup).length > 1 ? {...x, label:x.label + ' ב' + b.title} : x) : []); // which floor type lacks it
    const buildSecs = flow.buildSteps(S.q);
    const SECS = S.wizMode === 'quick' ? ['intro','char', ...buildSecs, 'upload','summary'] : ['intro','proj','exec','sup','pros','char', ...buildSecs, 'hvac','upload','summary'];
    this._secs = SECS;
    const SEC_NAMES = {intro:'כניסה למערכת', proj:'פרטי פרויקט', exec:'קבלן ביצוע', sup:'חברת פיקוח', pros:'יועצים', char:'אפיון פרויקט', hvac:'מיזוג', upload:'העלאת השרטוט', summary:'סיכום ושליחה'};
    const secName = k => SEC_NAMES[k] || flow.stepTitle(k);
    const wStep = Math.min(S.wizStep, SECS.length), cur = SECS[wStep-1];
    const curBlocks = rawBlocks(cur) ? viewBlocks(rawBlocks(cur), cur) : null;
    const stepNote = noteFor(cur, '*', 'הערה כללית על השלב', -1);
    const stepFields = sec => {
      const own = {
        proj:[...fProj, ...fDev],
        exec:S.q.exec === 'יש' ? [...fExec, ...execContacts.flatMap(c => c.fields)] : []
      }[sec] || [];
      return rawBlocks(sec) ? [...own, ...blockFields(viewBlocks(rawBlocks(sec)))] : own;
    };
    // what each step still lacks, or has wrong: the step list and the summary say so, and nothing is sent until it is done
    const gaps = Object.fromEntries(SECS.map(k => [k, stepFields(k).filter(x => x.err)])), gapStep = SECS.find(k => gaps[k].length);
    const gapWord = k => !gaps[k].length ? '' : gaps[k].some(x => !x.value) ? 'חסר' : 'לתיקון';
    // a step where nothing has to be filled is done only when something was: an empty one keeps its number
    const filled = k => k === 'upload' ? S.uploads.length > 0 && !S.uploads.some(u => u.problem) : !['proj','exec','sup','pros'].includes(k) || !stepFields(k).length || stepFields(k).some(x => x.value);
    // straight to a step's first missing field; from the summary, "continue" then leads to the next gap or back to the summary
    const goGap = k => {
      this.setState(s => ({wizStep:SECS.indexOf(k) + 1, wizSeen:this.seenAt(s, SECS.indexOf(k) + 1), wizTried:k, touched:{...s.touched, ...Object.fromEntries(gaps[k].map(x => [x.key, true]))}}), () => {
        this.saveDraft();
        const e = document.getElementById('f-' + gaps[k][0].key);
        if(e){ e.focus({preventScroll:true}); e.scrollIntoView({block:'center', behavior:'smooth'}); }
      });
    };
    const plansNeeded = flow.plansNeeded(S.q, S.f), uploadStep = SECS.indexOf('upload') + 1;
    // of a project already sent: corrections the server does not have yet, and where its summary leads when there are none
    const unsaved = !!S.projectId && !!S.savedAt;
    const goOn = S.back ? {label:{rooms:'חזרה לזיהוי הממ״דים', export:'חזרה לנספח'}[S.back] || 'חזרה לתכנון', go:() => { const to = S.back; this.setState({back:''}, () => this.go(to)); }} : this.afterForm(uploadStep);
    const gateOk = fields => {
      if(!fields.some(x => x.err)) return true;
      this.setState(s => ({touched:{...s.touched, ...Object.fromEntries(fields.map(x => [x.key, true]))}}));
      return false;
    };
    const dash = v => (v && String(v).trim()) ? String(v) : '—';
    const rows = arr => arr.map(([label, value]) => ({label, value:dash(value)}));
    const F = S.f, Q = S.q;
    const SUM = {
      proj:rows([['שם הפרויקט',F.projName],['כתובת',F.projAddr],['שם יזם',F.devName],['איש קשר',F.devContact],['טלפון',F.devPhone],['מייל',F.devEmail]]),
      exec:Q.exec === 'אין' ? rows([['קבלן ביצוע','אין']]) : rows([['שם חברה',F.execCompany],['מנהל פרויקט',F.execPM],['מהנדס ביצוע',F.execEng],
        ...Array.from({length:S.ecN}, (_, i) => ['איש קשר '+(i+1), [F['ec'+i+'Name'],F['ec'+i+'Phone'],F['ec'+i+'Email']].filter(Boolean).join(' · ')])]),
      sup:rows(Q.sup === 'אין' ? [['חברת פיקוח','אין']] : flow.summarize(flow.supBlocks(), F)),
      upload:rows([['שרטוטים נדרשים', String(plansNeeded)], ['קבצים', S.uploads.length ? S.uploads.length+' · '+S.uploads.map(u => u.name).join(', ') : '']])
    };
    const sumOf = k => SUM[k] || rows(flow.summarize(rawBlocks(k) || [], S.f));

    // ---- the plan on the screen
    const SC = S.scene, KEYS = SC.keys, sample = !SC.id, mark = Math.min(SC.m, 1.25/S.zoom), sized = ';scale:'+mark.toFixed(4); // marks keep their size against the rooms, up to a point
    const nRooms = KEYS.length === 1 ? 'ממ״ד אחד' : KEYS.length+' ממ״דים', allApproved = KEYS.length > 0 && KEYS.every(k => S.apt[k] === 'approved');
    const notReady = !KEYS.length ? NOT_APPROVED : KEYS.some(k => !['approved','rejected'].includes(S.apt[k])) ? 'יש ממ״דים שההצבה בהם עוד לא אושרה' : KEYS.every(k => S.apt[k] === 'rejected') ? 'כל ההצבות נדחו' : '';

    // ---- the elements on the plan, drawn to scale as on the architects' plans (src/app/symbols.js)
    const sheetPx = (this._sheet && this._sheet.current && this._sheet.current.offsetWidth) || 1000;
    const upx = 1000/(sheetPx*S.zoom); // sheet units per screen pixel
    const roomPx = a => SC.rooms[a] ? SC.rooms[a].w/SC.rooms[a].k/upx : 0;
    const ceilingNow = this.ruleOpts().ceiling;
    // an element dragged in from the list stands on the nearest room's wall as it goes, just as one moved on the drawing does:
    // the same zones, the same dimmed plan and the same tip beside the pointer
    const probe = (() => {
      const d = S.drag;
      if(!d || d.kind !== 'palette' || !S.dragXY || !SC.keys.length) return null;
      const p = this.toSvg(S.dragXY.x, S.dragXY.y);
      const apt = p && nearestRoom(SC, p.x, p.y), room = apt && SC.rooms[apt];
      if(!room) return null;
      const inside = inRoom(room, p.x, p.y);
      if(!inside && nearestWall(room, p.x, p.y).off > 150) return null; // too far from every room: it would not be added
      const m = {id:'probe', t:d.t, apt, manual:true};
      return {...m, ...this.onWalls(m, p)};
    })();
    const P = this.drawn(probe ? [...S.placed, probe] : S.placed);
    const issuesOf = {}, ackedText = c => Object.keys(S.acks).some(k => k.startsWith((SC.id || 'sample') + '|' + c.title + '|' + c.text + '|'));
    KEYS.forEach(a => {
      const own = P.filter(p => p.apt === a);
      const per = SC.rooms[a] ? elementProblems(SC.rooms[a], own, {ceiling:ceilingNow}) : [];
      own.forEach((p, i) => { issuesOf[p.id] = per[i] || []; });
      // the sprinkler's place is open until it is agreed: marked on the drawing too, until approved
      const talks = SC.rooms[a] && own.length ? check(SC.rooms[a], own, {needs:[], ceiling:ceilingNow}).filter(c => TALK_RULES.includes(c.rule) && c.level === 0 && !ackedText(c)) : [];
      talks.forEach(c => own.filter(p => p.t === c.rule && !issuesOf[p.id].length).forEach(p => { issuesOf[p.id] = [{...c, short:'לתיאום עם יועץ הבטיחות'}]; }));
    });
    // a device too close to the floor: marked on the drawing until fixed or approved. One height for the whole room, so it is not in elementProblems
    P.filter(p => p.t === 'omer' && SC.rooms[p.apt] && (!this.ruleOpts().assumed || ceilingNow.low || S.ceil[p.apt])).forEach(p => {
      const low = omerLow(SC.rooms[p.apt], p, ceilingNow);
      if(low && !ackedText(low)) issuesOf[p.id] = [...issuesOf[p.id], low];
    });
    const RED = '#E03131', ORANGE = '#E8590C';
    const dragging = S.drag && S.drag.kind === 'marker' ? S.drag.id : probe ? 'probe' : null;
    // while an element is dragged: where on its room's walls it may stand, the others staying put (rules.js wallZones)
    const dragged = dragging && P.find(p => p.id === dragging);
    let zones = [];
    if(dragged && dragged.t !== 'sprinkler' && SC.rooms[dragged.apt]){
      const others = S.placed.filter(p => p.apt === dragged.apt && p.id !== dragged.id);
      const key = dragged.id+'|'+dragged.apt+'|'+JSON.stringify(others.map(p => [p.t, Math.round(p.x*10), Math.round(p.y*10)]))+'|'+JSON.stringify([ceilingNow, S.ceil[dragged.apt]]);
      if(!this._zones || this._zones.key !== key) this._zones = {key, list:wallZones(SC.rooms[dragged.apt], others, dragged.t, {ceiling:ceilingNow})};
      zones = this._zones.list.map(z => ({...z, color:z.level < 0 ? '#E03131' : z.level === 0 ? '#E8590C' : '#2F9E44'}));
    }
    const gapText = p => wallGaps(SC.rooms[p.apt], p).map(g => g.cm + ' ס״מ מ' + WALL_NAME[g.wall].replace('קיר ', 'הקיר ה'));
    // beside the pointer while an element is dragged: its distance from the corner (a sprinkler: from two walls), and why the spot is orange or red
    const TIP_AT = S.dragXY ? 'position:fixed;left:'+(S.dragXY.x + 18)+'px;top:'+(S.dragXY.y + 18)+'px;z-index:80;pointer-events:none;max-width:300px;background:#fff;border:1px solid ' : '';
    const dragTip = dragged && S.dragXY && SC.rooms[dragged.apt] ? (() => {
      const ms = measure(SC.rooms[dragged.apt], dragged, ceilingNow), iss = issuesOf[dragged.id] || [], worst = iss.find(i => i.level < 0) || iss[0];
      return {
        head:[meta(dragged.t, SC.rooms[dragged.apt]).name, ...(dragged.t === 'sprinkler' ? gapText(dragged) : ms.cm != null ? [ms.cm + ' ס״מ מהפינה'] : [])].join(' · '),
        tags:worst ? worst.tags || [] : [],
        why:worst ? (worst.text.startsWith(meta(dragged.t).name + ': ') ? worst.text.slice(meta(dragged.t).name.length + 2) : worst.text) : '', level:worst ? worst.level : 1,
        style:TIP_AT + (!worst ? '#2F9E44' : worst.level < 0 ? '#E03131' : '#E8590C')+';padding:6px 9px;font-size:12px;line-height:1.45;box-shadow:0 4px 14px rgba(0,0,0,.12)'
      };
    })() : S.drag && S.drag.kind === 'palette' && S.dragXY && KEYS.length ? (() => { // over the drawing, but not at a ממ״ד
      const w = this._sheet && this._sheet.current && this._sheet.current.parentElement.getBoundingClientRect(), p = this.toSvg(S.dragXY.x, S.dragXY.y);
      if(!p || S.dragXY.x < w.left || S.dragXY.x > w.right || S.dragXY.y < w.top || S.dragXY.y > w.bottom) return null;
      return {head:'גוררים אל ממ״ד. הקרוב ביותר: '+SC.name[nearestRoom(SC, p.x, p.y)], why:'', tags:[], level:0, style:TIP_AT + '#E8590C;padding:6px 9px;font-size:12px;line-height:1.45;box-shadow:0 4px 14px rgba(0,0,0,.12);transform:translateY(-100%);margin-top:-42px'};
    })() : null;
    // dimensions on the same wall stand one above the other, nearest element nearest the wall, as on a drawing
    const dimAt = {};
    KEYS.forEach(a => {
      const room = SC.rooms[a], byWall = {};
      if(!room) return;
      S.placed.filter(p => p.apt === a && p.t !== 'sprinkler').forEach(p => { const n = nearestWall(room, p.x, p.y); (byWall[n.wall] = byWall[n.wall] || []).push({id:p.id, s:n.s}); });
      Object.values(byWall).forEach(list => list.sort((x, y) => x.s - y.s).forEach((e, i) => { dimAt[e.id] = 18 + 13*i; }));
    });
    // to be agreed with the safety consultant, not a fault: told calmly, in a colour of its own; it still waits for approval in the checks
    const isTalk = c => TALK_RULES.includes(c.rule) && (c.level === 0 || c.ok === 0), TALK = '#4A5568';
    const FS = 12.5*upx; // the names of the elements; where each one stands is set below, once the rooms' tags are known (labels.js)
    const markers = P.filter(m => SC.rooms[m.apt]).map(m => {
      const c = meta(m.t, SC.rooms[m.apt]), hovered = S.hover === m.id, issues = issuesOf[m.id] || [], talk = issues.length > 0 && issues.every(isTalk);
      const level = talk ? 1 : issues.some(i => i.level < 0) ? -1 : issues.length ? 0 : 1, color = talk ? TALK : level < 0 ? RED : level === 0 ? ORANGE : c.color;
      const near = roomPx(m.apt), focus = hovered || dragging === m.id || S.sel === m.id;
      const sym = symbol(SC.rooms[m.apt], m, ceilingNow, {dimAt:dimAt[m.id] || 22});
      // what is wrong stands under the name, in short lines
      const lines = [...sym.note.lines, ...(issues.length ? wrap(issues[0].short || issues[0].title || issues[0].text, 30) : [])];
      const w = Math.max(...lines.map(l => l.length))*FS*0.62 + FS, h = (lines.length - 1)*FS*1.25 + FS*1.45;
      const named = !dragging && (focus || near > 230);
      return {
        id:m.id, apt:m.apt, bx:sym.x, by:sym.y, color:talk ? TALK : c.color, stroke:color, level, focus, selected:S.sel === m.id,
        shapes:sym.shapes.map(s => s.kind === 'circle' ? {circle:true, cx:s.cx, cy:s.cy, r:s.r, dash:s.dash} : {d:path(s.pts, s.kind === 'poly'), closed:s.kind === 'poly', fill:s.fill, axis:s.axis, dash:s.dash}),
        hit:path(sym.hit, true),
        sw:1.4*upx, fs:FS,
        // a sprinkler is measured only while it is dragged, pointed at or selected
        dims:m.t === 'sprinkler' ? [...((dragging ? dragging === m.id : focus || S.onlyApt === m.apt && near > 200) && sym.dim ? [sym.dim] : []), ...((dragging ? dragging === m.id : focus) ? wallGaps(SC.rooms[m.apt], m).filter(g => g.cm > 0).map(g => ({x1:g.at.x, y1:g.at.y, x2:m.x, y2:m.y, text:String(g.cm), vertical:g.wall === 'N' || g.wall === 'S', ext:[]})) : [])]
          : (dragging ? dragging === m.id : focus || near > 380 || S.onlyApt === m.apt && near > 200) && sym.dim ? [{...sym.dim, bad:issues.some(i => i.rule === 'corner')}] : [],
        note:named ? {lines, w, h, issue:level < 1, from:sym.note.lines.length} : null, at:[sym.x, sym.y], el:m, body:sym.hit,
        down:e => { e.stopPropagation(); e.preventDefault(); const p = this.toSvg(e.clientX, e.clientY); this.setState({drag:{kind:'marker', id:m.id, ox:m.x - p.x, oy:m.y - p.y, x0:m.x, y0:m.y}, hover:null}); },
        enter:e => {
          clearTimeout(this._ht);
          const r = e.currentTarget.getBoundingClientRect();
          const wrapEl = this._sheet.current && this._sheet.current.parentElement;
          const w = wrapEl ? wrapEl.getBoundingClientRect() : {left:0, top:0, width:900, height:600};
          this.setState({hover:m.id, hoverPos:{
            cx:r.left + r.width/2 - w.left, below:r.bottom - w.top, above:r.top - w.top, l:r.left - w.left, r:r.right - w.left,
            ww:w.width, wh:w.height
          }});
        },
        leave:() => { clearTimeout(this._ht); this._ht = setTimeout(() => this.setState({hover:null}), 140); }
      };
    });

    // the hover card's numbers: the same as the DXF writes (rules.js measure)
    const hoverFacts = p => {
      const room = SC.rooms[p.apt];
      if(!room) return [];
      const m = measure(room, p, ceilingNow), n = nearestWall(room, p.x, p.y);
      return [
        ...(p.t !== 'sprinkler' && n.off <= 10 ? [['קיר', WALL_NAME[n.wall] + (() => { const w = wallStretch(room, p, S.inner[p.apt]); return !w ? '' : w.marked ? ' · פנימי (סימון האדריכל)' : w.ext ? ' · קיר חוץ' : ' · פנימי'; })()]] : []),
        ...(p.t === 'sprinkler' ? [...gapText(p).map((g, i) => [i ? '' : 'מרחק', g]), ...[sprinklerPass(room, p, ceilingNow)].filter(Boolean).flatMap(q => [['מעבר', WALL_NAME[q.wall] + ' · ' + q.cm + ' ס״מ מהפינה'], ['גובה המעבר', q.h + ' ס״מ · ' + q.below + ' מתחת לתקרה']])] : m.cm != null ? [['מהפינה', m.cm+' ס״מ']] : []),
        ...(m.h != null ? [['גובה מרכז', m.h+' ס״מ'+(m.below ? ' · '+m.below+' מתחת ל'+(m.lowered ? 'הנמכה' : 'תקרה') : '')]] : []),
      ];
    };
    const hm = S.placed.find(p => p.id === S.hover);
    const hc = hm && meta(hm.t, SC.rooms[hm.apt]);
    const hv = hc ? {
      t:hm.t, name:hc.name, code:hc.code, color:hc.color, dim:hc.dim, specs:hc.specs,
      apt:SC.name[hm.apt], facts:hoverFacts(hm), issues:issuesOf[hm.id] || []
    } : {specs:[]};
    // the card of the selected element: what it is, where it stands, and what the architect can do with it
    const sm = S.placed.find(p => p.id === S.sel && SC.rooms[p.apt]);
    const selCard = sm ? (() => {
      const c = meta(sm.t, SC.rooms[sm.apt]), ms = measure(SC.rooms[sm.apt], sm, ceilingNow);
      return {id:sm.id, t:sm.t, name:c.name, code:c.code, color:c.color, apt:SC.name[sm.apt], facts:hoverFacts(sm), issues:issuesOf[sm.id] || [],
        cm:ms.cm, canMove:ms.cm != null, manual:!!sm.manual, msg:S.selMsg,
        note:sm.t === 'cable' ? CABLE_NOTE : sm.t === 'acpass' ? ['לא חובה: במקום התקן עומר או בנוסף אליו', ...ACPASS_NOTE] : null,
        pass:sm.t === 'sprinkler' ? {wall:sm.passWall || '', walls:[['', 'טרם נקבע'], ...passWalls(SC.rooms[sm.apt]).map(w => [w, WALL_NAME[w]])], cm:(sprinklerPass(SC.rooms[sm.apt], sm) || {}).cm, set:o => this.setPass(o)} : null,
        omer:sm.t === 'omer' && ms.cm != null ? {drop:ms.below, usual:rulesFor(SC.rooms[sm.apt]).omerDrop, own:!!sm.drop, limits:RULES.omerDrops,
          route:sm.route || '', routes:[['', 'הצעה: ' + ROUTE_LABEL[(gasRoute(SC.rooms[sm.apt], {...sm, route:''}, ceilingNow) || {}).kind]], ...ROUTES.map(k => [k, ROUTE_LABEL[k]])],
          // a second way only after one that was chosen, and never the same one twice
          route2:sm.route2 !== sm.route && sm.route2 || '', routes2:ROUTES.includes(sm.route) ? [['', 'אין המשך'], ...Object.entries(ROUTES2).filter(([k]) => k !== sm.route)] : [['', 'קודם לבחור מסלול']], one:!ROUTES.includes(sm.route),
          drain:sm.drain || '', drains:[['', 'טרם נקבע'], ...Object.entries(DRAINS)],
          dev:sm.dev || '', devs:[['', deviceOf(SC.rooms[sm.apt], {...sm, dev:''}, ceilingNow) ? 'הצעה: S' : 'טרם נקבע'], ...Object.entries(DEVICES).map(([k, t]) => [k, k + ' · ' + t])],
          set:o => this.setOmer(o)} : null,
        wallMark:(() => {
          const w = wallStretch(SC.rooms[sm.apt], sm, S.inner[sm.apt]);
          if(!w || w.a === undefined || nearestWall(SC.rooms[sm.apt], sm.x, sm.y).off > 10) return null;
          return w.marked ? {label:'בטל את הסימון: קיר חוץ, כפי שזוהה', act:() => this.markInner(sm.apt, sm, false), on:true}
            : {label:'הקיר הזה פנימי (מאחוריו חדר, לא חוץ)', act:() => this.markInner(sm.apt, sm, true), on:false};
        })(),
        setCm:n => this.moveSel({d:n}), nudge:by => this.moveSel({by}), del:() => this.removeSel(), auto:() => this.autoSel(), close:() => this.setState({sel:null, selMsg:''})};
    })() : null;
    // the hover card stands beside the element, never on it: right, left, below or above, where there is room
    const HP = S.hoverPos || {cx:0, below:0, above:0, l:0, r:0, ww:900, wh:600};
    const cardW = 262, cardH = 372, gap = 16, midY = (HP.above + HP.below)/2;
    const clampY = y => Math.max(8, Math.min(HP.wh - cardH - 8, y)), clampX = x => Math.max(8, Math.min(HP.ww - cardW - 8, x));
    const sides = [
      {room:HP.ww - HP.r - gap - 8 - cardW, left:HP.r + gap, top:clampY(midY - cardH/2)},
      {room:HP.l - gap - 8 - cardW, left:HP.l - gap - cardW, top:clampY(midY - cardH/2)},
      {room:HP.wh - HP.below - gap - 8 - cardH, left:clampX(HP.cx - cardW/2), top:HP.below + gap},
      {room:HP.above - gap - 8 - cardH, left:clampX(HP.cx - cardW/2), top:HP.above - gap - cardH}
    ];
    const side = sides.find(c => c.room >= 0) || sides.reduce((a, b) => (b.room > a.room ? b : a));
    const cardLeft = side.left, cardTop = side.top;

    // ---- palette
    const counts = {};
    S.placed.forEach(p => counts[p.t] = (counts[p.t] || 0) + 1);
    const palette = CAT.map(c => ({
      t:c.t, color:c.color, name:c.name, code:c.code, short:c.short, optional:!!c.optional,
      count:counts[c.t] || 0,
      style:'display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid '+(S.drag && S.drag.t === c.t ? acc : '#EDEBE4')+';background:#fff;cursor:grab;touch-action:none',
      railStyle:'position:relative;display:flex;flex-direction:column;align-items:center;padding:7px 0;border:1px solid '+(S.tip === c.t ? acc : 'transparent')+';cursor:grab;touch-action:none;background:'+(S.tip === c.t ? '#F7F8FF' : 'transparent'),
      countStyle:'font-family:IBM Plex Mono,monospace;font-size:11px;color:'+((counts[c.t]||0) ? '#4A4943' : '#C9C6BC'),
      tip:S.tip === c.t,
      enter:() => this.set('tip', c.t),
      leave:() => this.set('tip', null),
      down:e => { e.preventDefault(); this.setState({dropMiss:null, drag:{kind:'palette', t:c.t}, dragXY:{x:e.clientX, y:e.clientY}}); }
    }));

    const aptName = a => SC.name[a];
    const stLabel = {idle:'ממתין', running:'מריץ…', pending:'לאישור', approved:'אושר', rejected:'נדחה'};
    const stColor = {idle:'#A8A69C', running:acc, pending:'#E8590C', approved:'#2F6F4E', rejected:'#C2255C'};
    const aptStatusList = KEYS.map(a => ({
      go:() => this.focusRooms([a]),
      name:aptName(a), label:stLabel[S.apt[a]],
      style:'font-size:11.5px;font-weight:500;color:'+stColor[S.apt[a]]
    }));

    const autoSteps = STEPS.map((label,i) => {
      const done = S.autoStep > i, now = S.autoStep === i;
      return {
        label, icon:done ? '✓' : (now ? '•' : '·'),
        iconStyle:'width:18px;height:18px;display:flex;align-items:center;justify-content:center;font-size:11px;flex:none;'+(done?'background:'+acc+';color:#fff':(now?'border:1px solid '+acc+';color:'+acc:'color:#C9C6BC')),
        textStyle:'color:'+(done?'#1A1A17':(now?'#1A1A17':'#A8A69C'))+';font-weight:'+(now?'500':'400'),
        meta:done ? 'הושלם' : (now ? 'פועל' : ''),
        metaStyle:'font-family:IBM Plex Mono,monospace;font-size:10.5px;color:'+(now?acc:'#A8A69C'),
        logIconStyle:'width:12px;color:'+(done?'#2F6F4E':(now?acc:'#55544D')),
        logTextStyle:'color:'+(done?'#D7D5CC':(now?'#fff':'#55544D'))
      };
    });

    // ---- the rules (src/app/rules.js), run on what is placed right now
    const opts = this.ruleOpts();
    const checksOf = Object.fromEntries(KEYS.map(a => [a, check(SC.rooms[a], S.placed.filter(p => p.apt === a), opts)]));
    // a room is approved only when everything it needs is placed and nothing in it is blocking
    const notYet = a => { const bad = checksOf[a].filter(c => c.level < 0);
      return !bad.length ? '' : bad.some(c => c.rule === 'missing') ? 'האישור ייפתח אחרי שכל הרכיבים יוצבו או יסומנו "כבר קיים"' : 'האישור ייפתח אחרי תיקון הבעיות החוסמות'; };
    const noOmer = opts.needs.includes('omer') ? [] : KEYS.filter(a => S.placed.some(p => p.apt === a && p.t === 'omer'));
    const noCeil = KEYS.filter(a => !S.ceil[a] && S.apt[a] !== 'rejected');
    const general = [
      ...(S.q.hvac === 'ייקבע על ידי יועץ המיזוג' ? [{level:0, title:'שיטת המיזוג טרם נקבעה', text:'השיטה תיקבע על ידי יועץ המיזוג. בינתיים התכנון לפי מזגן עילי עם התקן עומר. כשהשיטה תיקבע, יש לעדכן בשאלון ולהריץ תכנון מחדש.'}] : []),
      ...(noOmer.length ? [{level:0, title:'התקן עומר לא נדרש', text:'שיטת המיזוג היא '+S.q.hvac+', ואין בה צורך בהתקן עומר. אפשר למחוק אותו, או לשנות את שיטת המיזוג.', in:noOmer}] : []),
      ...(this.unitNow() === 'תקרתית' && S.placed.some(p => p.t === 'omer') ? [{level:0, title:'יחידת מיזוג תקרתית', text:'המידות בשרטוט הן של יחידה קירית: גובה העומר וגוף היחידה על הקיר. ליחידה תקרתית הן טרם נקבעו, ויש לתאם אותן לפני ההגשה.', in:KEYS.filter(a => S.placed.some(p => p.apt === a && p.t === 'omer'))}] : []),
      ...(opts.assumed && noCeil.length ? [{level:0, title:'גובה התקרה לא הוזן', text:'החישוב לפי '+opts.ceilingCm+' ס״מ מפני הריצוף. '+(opts.needs.includes('omer') && !opts.low ? 'לתחתית התקן עומר בגובה 200 ס״מ מהרצפה נדרשת תקרה של '+lowestCeiling(SC.rooms[noCeil[0]])+' ס״מ לפחות. ' : '')+'יש להשלים בשלב המיזוג.', in:noCeil}] : []),
      ...(opts.lowMissing ? [{level:0, title:'הנמכת תקרה בממ״ד', text:'גובה ההנמכה לא הוזן, ולכן גובה העומר חושב מתקרת הבטון. יש להשלים בשלב המיזוג.'}] : []),
      ...(opts.low ? [{level:1, title:'הנמכת תקרה בממ״ד', text:'גובה העומר נמדד מתחתית ההנמכה ('+opts.low+' ס״מ). הצינורות נמדדים מתקרת הבטון.', source:'הנחיית אורנים · '+SOURCE.height}] : [])
    ];
    // the same line in both apartments is shown once, marked "3א · 3ב"
    const merged = new Map(general.map(c => [c.title, {...c, apts:(c.in || KEYS).map(a => SC.short[a])}]));
    KEYS.filter(a => S.apt[a] !== 'rejected').forEach(a => checksOf[a].forEach(c => { // a rejected room stays out of the file

      const k = c.level+c.title+c.text, apt = SC.short[a], had = merged.get(k);
      if(!had) merged.set(k, {...c, apts:[apt]});
      else if(!had.apts.includes(apt)) had.apts.push(apt);
    }));
    const keyOf = Object.fromEntries(KEYS.map(a => [SC.short[a], a]));
    // a missing height is typed right on the row; a misplaced element can be moved by itself; any warning can be approved
    const INPUT = {'גובה התקרה לא הוזן':{key:'floorCeil', label:'גובה תקרת הבטון מפני הריצוף (ס״מ)', ph:'260', min:150, max:600},
      'הנמכת תקרה בממ״ד':{key:'lowInH', label:'גובה הנמכת התקרה מפני הריצוף (ס״מ)', ph:'252'}};
    const FIXABLE = ['corner', 'opening', 'leaf', 'inner', 'body'], plan = SC.id || 'sample';
    const checkRows = [...merged.values()].sort((x,y) => x.level - y.level).map(c => {
      const rooms = c.apts.map(x => keyOf[x]).filter(Boolean), key = plan + '|' + c.title + '|' + c.text + '|' + c.apts.join(','), warn = c.level === 0;
      const inp = warn && INPUT[c.title] && !c.source ? INPUT[c.title] : null;
      return {ok:c.level, rule:c.rule, icon:c.rule === 'route' ? 'i' : c.level > 0 ? '✓' : c.level === 0 ? '!' : '×', title:c.title, desc:c.text, source:c.source, tags:c.tags || [], apt:c.apts.join(' · '),
        key, warn, acked:warn && !!S.acks[key], ack:on => this.ackRow(key, on),
        input:inp && {label:inp.label, ph:inp.ph, min:inp.min, max:inp.max, value:S.f[inp.key] || '', set:v => { this.setF(inp.key, v); this.keepFix({id:'input|' + inp.key, title:c.title, field:inp.key, label:inp.label, ph:inp.ph, apt:c.apts.join(' · ')}); }},
        fix:warn && FIXABLE.includes(c.rule) && rooms.length ? () => this.fixRow(key, rooms, c.text) : null, fixMsg:S.fixMsg[key] || '',
        inner:c.level < 1 && ['inner', 'sprinkler', 'inout'].includes(c.rule) && rooms.length ? () => this.innerRow(rooms, c.rule) : null,
        ackedBy:warn && S.acks[key] ? ackText(S.acks[key]) : '', rooms,
        ids:c.level < 1 ? S.placed.filter(p => rooms.includes(p.apt) && (issuesOf[p.id] || []).some(i => i.text === c.text)).map(p => p.id) : []};
    }).map(c => ({...c, current:c.key === S.issueKey, show:c.ok < 1 ? () => this.showIssue(c.key, c.rooms, c.ids) : null}));
    // what still stands between the plan and the files: blocking checks first, then warnings not yet approved
    const openRows = checkRows.filter(c => c.ok < 0 || (c.warn && !c.acked));
    // the fixes made from warnings on this plan: a typed value reads what is there now, and can be changed right here
    const fixedRows = S.fixes.filter(x => x.plan === plan).map(x => {
      const value = x.field ? S.f[x.field] : null;
      return {id:x.id, title:x.title, apt:x.apt || '',
        text:x.field ? x.label.replace(/\s*\(ס״מ\)$/, '') + ': ' + (value ? value + ' ס״מ' : 'נמחק') : x.text,
        when:'תוקן ' + String(x.d || '').split('-').reverse().slice(0, 2).join('.') + (x.by ? ' · ' + x.by : ''),
        edit:x.field ? {label:x.label, ph:x.ph, value:value || '', set:v => { this.setF(x.field, v); this.keepFix({...x}); }} : null};
    }).reverse();
    const atIssue = openRows.findIndex(c => c.key === S.issueKey), nextRow = openRows.length ? openRows[(atIssue + 1) % openRows.length] : null;
    const nextIssue = nextRow ? () => nextRow.show() : null;
    // the issue a click on a room's tag asked for, as it stands in that room's card
    const flashRow = S.flash && checkRows.find(c => c.key === S.flash.key);
    const isRowOf = (c, n) => n.title === c.title && n.text === c.desc || c.rule === 'missing' && (n.rule === 'missing' || !n.rule && n.level < 0);
    const flashOf = (a, n) => flashRow && S.flash.apt === a && isRowOf(flashRow, n) ? S.flash.at : 0;
    // a click on an issue in the room's card: that same issue blinks on the drawing
    const showNote = (a, n) => { const row = openRows.find(c => c.rooms.includes(a) && isRowOf(c, n)); return row ? () => this.tagClick(a, [row]) : null; };
    // a numbered badge on each element of an open issue, the number of the issue in the list
    const badgeOf = {};
    openRows.forEach((c, i) => !isTalk(c) && c.ids.forEach(id => { if(!badgeOf[id]) badgeOf[id] = i + 1; }));
    markers.forEach(m => { m.badge = badgeOf[m.id] && !dragging ? {n:badgeOf[m.id], x:m.bx - 14*upx, y:m.by - 14*upx, r:8*upx, fs:9.5*upx} : null; });
    const curRow = checkRows.find(c => c.current), curIds = curRow ? curRow.ids : [];
    markers.forEach(m => { m.current = !dragging && S.flash && S.flash.ids.includes(m.id) ? 'flash|' + S.flash.at : !dragging && curIds.includes(m.id) ? S.issueKey + '|' + (S.issueAt || 0) : ''; m.currentBlock = S.flash ? !!S.flash.block : !!(curRow && curRow.ok < 0); m.currentTalk = S.flash ? !!S.flash.talk : !!(curRow && isTalk(curRow)); });
    // what is open in one room alone (what holds for every room stands under "כל הממ״דים" in the panel, as in its groups)
    const own = c => KEYS.length === 1 || c.rooms.length < KEYS.length;
    const countOf = l => checkRows.filter(c => c.ok === l && c.rule !== 'route' && c.rule !== 'given').length; // the gas route is a proposal, and what is already in the plan was not checked: neither passed
    const checkCounts = {pass:countOf(1), warn:countOf(0), block:countOf(-1), open:checkRows.filter(c => c.warn && !c.acked).length};
    const exportWhy = checkCounts.block ? 'יש לתקן את הבדיקות החוסמות לפני ההפקה' : checkCounts.open ? 'יש לטפל בכל נושא לבדיקה לפני ההפקה: לתקן, או לסמן "בדקתי ואני מאשר"' : '';
    const exportStale = S.exportDone && S.exportedAs !== this.planSignature();
    const countIn = a => S.placed.filter(p => p.apt === a).length;
    const blockedIn = a => (S.blocked[a] || []).filter(b => this.ruleOpts(a).needs.includes(b.t));
    const notesFor = a => [
      ...blockedIn(a).map(b => ({icon:'×', level:-1, title:b.name+': לא נמצא מיקום תקין', text:b.why})),
      ...checksOf[a].filter(c => c.level < 1 && !(c.rule === 'missing' && blockedIn(a).length)).map(c => ({icon:c.level < 0 ? '×' : '!', level:c.level, title:c.title, text:c.text, rule:c.rule, acked:c.level === 0 && ackedText(c)})),
      ...(checksOf[a].every(c => c.level > -1) ? [{icon:'✓', level:1, text:'אין בדיקה חוסמת'}] : [])
    ];

    // ---- the Omer: up to 3 proposed places per apartment, the chosen one marked
    const omerOf = {};
    if(S.autoPhase === 'result') KEYS.forEach(a => {
      const places = S.apt[a] === 'running' ? [] : this.omerPlaces(a, this.byHand(a)), now = S.placed.filter(p => p.apt === a && p.t === 'omer');
      if(!places.length) return;
      const names = omerNames(places, WALL_NAME);
      const list = places.map((p,i) => ({...p, num:i+1, name:names[i], on:now.some(m => Math.hypot(m.x - p.x, m.y - p.y) < 1.5*SC.m), pick:() => this.pickOmer(a, p, i + 1)}));
      omerOf[a] = {list, manual:now.length > 0 && !list.some(p => p.on)};
    });
    const omerColor = meta('omer').color;
    const omerSpots = KEYS.flatMap(a => (omerOf[a] && S.apt[a] === 'pending' && roomPx(a) > 230 ? omerOf[a].list : []).filter(p => !p.on).map(p => {
      // another place for the unit: its outline, dashed, where it would stand; a click moves it there
      const sym = symbol(SC.rooms[a], {t:'omer', x:p.x, y:p.y}, ceilingNow);
      return {num:p.num, pick:p.pick, title:'חלופה '+p.num+' לעומר: '+p.name, color:omerColor, sw:1.4*upx, fs:10.5*upx,
        shapes:sym.shapes.filter(s => s.kind === 'poly' && s.fill === true).map(s => path(s.pts, true)), hit:path(sym.hit, true),
        label:{x:sym.note.x, y:sym.note.y, r:8*upx, num:p.num}, room:SC.rooms[a]};
    }));

    omerSpots.forEach((o,i) => omerSpots.slice(0,i).forEach(q => { // two places close by: the second number moves into the room, clear of the first
      const l = o.label, d = 2.3*l.r;
      if(q.room !== o.room || Math.hypot(l.x - q.label.x, l.y - q.label.y) >= d) return;
      const cx = o.room.x0 + o.room.w/o.room.k/2 - l.x, cy = o.room.y0 + o.room.d/o.room.k/2 - l.y, len = Math.hypot(cx, cy) || 1;
      Object.assign(l, Math.abs(cx) > Math.abs(cy)*2 ? {x:q.label.x + d*cx/len} : {y:q.label.y + Math.sign(cy || 1)*d});
    }));
    // a room filled by hand: what is still to be placed is told as progress, not as a fault
    const byHandNow = a => S.apt[a] === 'idle', faults = a => openRows.filter(c => c.rooms.includes(a) && !(c.rule === 'missing' && byHandNow(a)));
    // ---- the review, one room at a time: its own issues, the Omer's place, and the step to the next room
    const decided = a => ['approved', 'rejected'].includes(S.apt[a]);
    const reviewRoom = (() => {
      if(!KEYS.length) return null;
      const a = KEYS.includes(S.onlyApt) ? S.onlyApt : KEYS.includes(S.reviewAt) ? S.reviewAt : KEYS.find(k => !decided(k)) || KEYS[0];
      const st = S.apt[a], at = KEYS.indexOf(a), omer = omerOf[a], go = k => k ? () => { if(S.onlyApt !== k) this.showOnly(k); } : null, edit = k => () => this.setState(s => ({roomEdit:s.roomEdit === k ? '' : k})), had = S.has[a] || [];
      const next = [...KEYS.slice(at + 1), ...KEYS.slice(0, at)].find(k => !decided(k)); // the next room still to be decided
      const alertOf = (n, row) => ({title:n.title, text:n.text, block:n.level < 0, talk:isTalk(n), ack:row && row.warn ? {all:row.rooms.length > 1, on:() => row.ack(true)} : null});
      const rowOf = n => openRows.find(c => c.rooms.includes(a) && isRowOf(c, n));
      const lines = notesFor(a), ownCeiling = S.ceil[a];
      const need = neededIn(opts.needs, S.placed.filter(p => p.apt === a));
      const missing = need.filter(t => !S.placed.some(p => p.apt === a && p.t === t) && !(S.has[a] || []).includes(t)), given = this.givenIn(a);
      const nameIn = t => aptName(t.key) + (t.view === 'same' ? '' : ' (' + ({mirrorX:'תמונת מראה', mirrorY:'תמונת מראה', turn:'מסובב'})[t.view] + ')');
      const moved = S.twinMsg && S.twinMsg.moved.length ? ' העומר הוזז ב' + S.twinMsg.moved.map(aptName).join(', ') + ', כדי שהמזגן יישאר מימין לצינור.' : '';
      const field = {value:ownCeiling || (opts.assumed ? '' : opts.ceilingCm), one:!!ownCeiling, scope:KEYS.length > 1,
        // once heights are set room by room, the next room is offered the same way, and a height for all says whose it replaces
        start:Object.keys(S.ceil).length > 0, others:KEYS.filter(k => k !== a && S.ceil[k]).map(k => SC.short[k]).join(', '), set:(cm, all) => this.setCeiling(a, cm, all)};
      return {
        key:a, name:aptName(a), at:at + 1, of:KEYS.length, meta:countIn(a) + ' אלמנטים · ' + SC.size[a],
        focus:() => this.focusRooms([a]), prev:go(KEYS[at - 1]), next:go(KEYS[at + 1]),
        rooms:KEYS.map(k => ({key:k, short:SC.short[k], name:aptName(k), on:k === a, state:S.apt[k] === 'approved' ? 'ok' : S.apt[k] === 'rejected' ? 'no' : faults(k).some(c => !isTalk(c)) ? 'issue' : '', go:go(k)})),
        // what is open in the room stands first, in full colour; what was approved goes down to the quiet lines
        alerts:st === 'running' || st === 'rejected' ? [] : [
          ...openRows.filter(c => !c.rule && !c.ids.length && c.rooms.includes(a)).map(c => c.title === 'גובה התקרה לא הוזן'
            ? {title:c.title, text:c.desc, ceiling:field, show:() => this.flashOmers(c.key, a)}
            : {...alertOf({title:c.title, text:c.desc, level:c.ok}, c), input:c.input, ack:c.input ? null : alertOf({}, c).ack}),
          ...lines.filter(n => n.level < 1 && !n.acked && n.rule !== 'missing').map(n => ({...alertOf(n, rowOf(n)), show:showNote(a, n), flash:flashOf(a, n)}))],
        // the elements that are not on the drawing, each to be placed or told to be already there: one list, one line for each
        todo:st === 'running' || st === 'rejected' ? null : (() => {
          const list = need.filter(t => given.includes(t) || (!decided(a) && missing.includes(t)));
          return !list.length ? null : {left:missing.length, block:missing.length > 0 && S.apt[a] !== 'idle', flash:missing.length ? flashOf(a, {rule:'missing'}) : 0,
            rows:list.map(t => ({t, name:meta(t, SC.rooms[a]).name, color:meta(t).color, on:given.includes(t), set:decided(a) ? null : () => this.markHas(a, t, !given.includes(t))}))};
        })(),
        hvac:st === 'running' ? null : {now:this.hvacText(), needs:opts.needs.includes('omer') ? 'בשיטה הזו נדרש התקן עומר' : 'בשיטה הזו לא נדרש התקן עומר', method:S.q.hvac, methods:flow.HVAC_METHODS, unit:this.unitNow(),
          open:S.roomEdit === 'hvac', toggle:edit('hvac'), set:o => this.setHvac(o)},
        sprinkler:st === 'running' ? null : {...this.sprinklerNow(), set:on => this.setSprinkler(on)},
        // the size of the air pipes is a question only in a ממ״ק / ממ״מ
        pipe:st === 'running' || !rulesFor(SC.rooms[a]).perArea ? null : (() => {
          const others = KEYS.filter(k => k !== a && S.apt[k] !== 'rejected' && rulesFor(SC.rooms[k]).perArea && pipeOf(SC.rooms[k]) !== pipeOf(SC.rooms[a]));
          return {value:pipeOf(SC.rooms[a]), set:n => this.setPipe([a], n), all:others.length ? {label:'להחיל גם על ' + others.map(aptName).join(', '), go:() => this.setPipe(others, pipeOf(SC.rooms[a]))} : null};
        })(),
        ceiling:opts.assumed && !ownCeiling || st === 'running' ? null : {...field, open:S.roomEdit === 'ceiling', toggle:edit('ceiling')},
        omer:omer && !had.includes('omer') && {manual:omer.manual, open:S.roomEdit === 'omer', toggle:edit('omer'), now:omer.list.map(p => ({num:p.num, label:p.name, on:p.on, pick:() => { this.setState({roomEdit:''}); p.pick(); },
          warnText:p.warns.join(' · '), route:p.route && {label:ROUTE_LABEL[p.route.kind], text:p.route.text}, title:[p.why, ...p.warns].join(' · '), why:p.why})), color:omerColor, routeNote:ROUTE_NOTE, fix:this.omerFix(a, omer.list)},
        notes:st === 'running' ? [{icon:'·', text:'מריץ מחדש את ההצבה…', level:0}] : lines.filter(n => n.level > 0 || n.acked).map(n => n.acked ? {icon:'✓', level:1, text:'נבדק ואושר · '+n.title} : n),
        state:st, busy:st === 'running', done:decided(a), doneLabel:st === 'approved' ? 'הממ״ד אושר' : 'הממ״ד נדחה — נדרש תכנון מחדש',
        notYet:notYet(a), approve:() => { this.setApt({[a]:'approved'}); if(next) this.showOnly(next); }, approveLabel:next ? 'אשר ועבור לממ״ד הבא' : 'אשר ממ״ד',
        reject:() => this.setApt({[a]:'rejected'}), retry:() => this.retryApt(a),
        onward:next ? {label:'לממ״ד הבא', go:go(next)} : {label:'לכל הבדיקות', go:() => this.setState({side:'checks'})},
        // the same room elsewhere in the building: its approved plan can come here, or go from here to the others, in one click
        twins:(() => {
          if(st === 'running' || st === 'rejected') return null;
          const ts = twinsOf(SC.rooms, a), msg = S.twinMsg;
          if(st !== 'approved') {
            const from = ts.find(t => S.apt[t.key] === 'approved' && countIn(t.key));
            if(msg && msg.keys.includes(a)) return {who:'התכנון הועתק מ' + aptName(msg.from) + '. נשאר לבדוק ולאשר.' + moved};
            return from ? {label:'העתקת התכנון', who:'זהה ל' + nameIn(from) + ', שכבר אושר.', go:() => this.copyToTwins(from.key, [a])} : null;
          }
          const open = countIn(a) ? ts.filter(t => !decided(t.key) && !(msg && msg.from === a && msg.keys.includes(t.key))) : [];
          return open.length ? {label:'להחיל על ' + (open.length === 1 ? 'הממ״ד הזהה' : open.length + ' ממ״דים זהים'), who:open.map(nameIn).join(', '), go:() => this.copyToTwins(a, open.map(t => t.key))} : null;
        })(),
        all:KEYS.filter(k => !decided(k)).length > 1 ? {locked:KEYS.every(k => decided(k) || notYet(k)), go:() => this.setApt(Object.fromEntries(KEYS.filter(k => !decided(k) && !notYet(k)).map(k => [k, 'approved']))),
          waiting:KEYS.some(k => !decided(k) && !notYet(k)) ? KEYS.filter(k => !decided(k) && notYet(k)).map(k => SC.short[k]).join(', ') : ''} : null
      };
    })();

    const pct = z => 'left:'+(z.x/10)+'%;top:'+(z.y/SC.h*100)+'%';
    const scanZones = KEYS.map(k => ({key:k, d:roomPath(SC.rooms[k]), sw:1.5*Math.min(1, SC.m)*upx}));
    // a room's tag counts what is marked in the room itself, also when the same thing is open in every room
    const toFix = openRows.filter(c => !(c.rule === 'missing' && c.rooms.every(byHandNow))).length;
    const doneIn = a => { const need = neededIn(opts.needs, S.placed.filter(p => p.apt === a));
      return ' · הוצבו ' + need.filter(t => (S.has[a] || []).includes(t) || S.placed.some(p => p.apt === a && p.t === t)).length + ' מתוך ' + need.length; };
    const rowsIn = a => faults(a).filter(c => (own(c) || c.ids.some(id => S.placed.some(p => p.id === id && p.apt === a)))), hereIn = a => rowsIn(a).filter(c => !isTalk(c)).length;
    const talkIn = a => S.apt[a] !== 'rejected' && rowsIn(a).some(isTalk), tagRows = a => started ? [...rowsIn(a).filter(c => !isTalk(c)), ...rowsIn(a).filter(isTalk)] : [];
    const started = S.autoPhase === 'result' || S.placed.length > 0;
    const tagIssue = a => (S.placed.length || S.autoPhase === 'result') && S.apt[a] !== 'rejected' && hereIn(a) ? ' · ' + (hereIn(a) === 1 ? 'בעיה אחת לטיפול' : hereIn(a) + ' בעיות לטיפול') : '';
    const badgeColor = a => faults(a).some(c => c.ok < 0 && own(c)) && tagIssue(a) ? '#C2255C' : tagIssue(a) ? '#D9480F' : byHandNow(a) || talkIn(a) ? acc : stColor[S.apt[a]];
    // "פרטי ממ״ד": each room with its walls, door and window keeps its full colours, framed and named, while the rest of the plan steps back
    const litBox = a => { const z = SC.boxes[a], R = SC.rooms[a] || {}, t = w => ((R.walls && R.walls[w] && R.walls[w].thick) || 38)/(R.k || 2.65); // the sample has no wall thickness: 38 cm covers its outer walls
      return {key:a, x:z.x - t('W'), y:z.y - t('N'), w:z.w + t('W') + t('E'), h:z.h + t('N') + t('S'), d:R.k ? wallsPath(R) : '', inner:R.k ? roomPath(R) : ''}; };
    // the room in focus (it, or its tag, was clicked): the view closes in on it and its card stands alone; the other rooms stay marked
    const lit = k => S.layer === k && (!only || k === 'omer');
    const only = KEYS.includes(S.onlyApt) && SC.boxes && SC.boxes[S.onlyApt] ? S.onlyApt : null;
    const litRooms = (S.layer === 'omer' || only) && SC.boxes ? KEYS.filter(a => SC.boxes[a]).map(litBox) : [];
    // what is seen of the sheet, in its own units; a room's tag moves along the wall when it would run off the edge of the view
    const wrapEl = this._sheet && this._sheet.current && this._sheet.current.parentElement, pad = 6*upx, big = mark*S.zoom*upx;
    const view = wrapEl ? {w:wrapEl.clientWidth*upx - 2*pad, h:wrapEl.clientHeight*upx - 2*pad} : null;
    if(view) Object.assign(view, {x:500 - S.pan.x*upx - view.w/2, y:SC.h/2 - S.pan.y*upx - view.h/2});
    const free = view && S.sel && !dragging ? {...view, w:view.w - 300*upx} : view; // the card of the selected element stands on the right
    const tagBox = (a, text) => {
      const z = litBox(a), w = (text.length*7.2 + 40)*big, h = 34*big, mid = z.x + z.w/2, foot = z.y - 18/((SC.rooms[a] || {}).k || 2.65); // above the pipes, which stand out of the wall
      const x = view && w < view.w && mid > view.x && mid < view.x + view.w ? Math.max(view.x, Math.min(z.x, view.x + view.w - w)) : z.x;
      return {x, y:foot - 6*big - h, w, h, foot};
    };
    const badgeAt = (a, text) => { const b = tagBox(a, text); return pct({x:b.x, y:b.foot}); };
    const highOf = a => S.ceil[a] || !opts.assumed ? ' · תקרה ' + (S.ceil[a] || opts.ceilingCm) + ' ס״מ' : ''; // the height the room's plan goes by
    const tagText = a => aptName(a) + highOf(a) + (!S.placed.length && S.autoPhase !== 'result' ? '' : tagIssue(a) || (byHandNow(a) ? (countIn(a) ? doneIn(a) : '') : talkIn(a) ? ' · לתיאום: ' + rowsIn(a).filter(isTalk).map(() => 'ספרינקלר').join(', ') : ' · ' + stLabel[S.apt[a]]));
    const aptBadges = S.autoPhase !== 'running' && !dragging ? KEYS.filter(a => SC.boxes && SC.boxes[a]).map(a => ({
      text:tagText(a), apt:a, go:() => this.tagClick(a, S.apt[a] === 'rejected' ? [] : tagRows(a)), on:only === a, issue:S.apt[a] !== 'rejected' && tagRows(a).length > 0,
      style:'position:absolute;'+badgeAt(a, tagText(a))+';margin-top:'+(-6*mark)+'px;transform:translateY(-100%);background:'+(tagIssue(a) ? badgeColor(a)+';color:#fff;font-weight:600' : '#fff')+';border:1px solid '+badgeColor(a)+';padding:4px 9px;font-size:11.5px;display:flex;align-items:center;gap:6px;white-space:nowrap;pointer-events:auto;cursor:pointer'+';transform-origin:0 0'+sized,
      dotStyle:'width:7px;height:7px;border-radius:50%;background:'+(tagIssue(a) ? '#fff' : badgeColor(a))
    })) : [];

    if(litRooms.length && !aptBadges.length && !dragging && S.autoPhase !== 'running') litRooms.forEach(({key:a}) => aptBadges.push({text:aptName(a), apt:a,
      style:'position:absolute;'+badgeAt(a, aptName(a))+';margin-top:'+(-6*mark)+'px;transform:translateY(-100%);background:#fff;border:1px solid '+acc+';padding:4px 9px;font-size:11.5px;display:flex;align-items:center;gap:6px;white-space:nowrap;pointer-events:none;transform-origin:0 0'+sized,
      dotStyle:'width:7px;height:7px;border-radius:50%;background:'+acc}));

    // ---- the names of the elements, each in a place of its own: clear of the others, the elements, the dimensions and the tags
    // rooms shown up close: the elements in heavier lines, each distance in the colour of its element
    const bold = litRooms.length > 0;
    if(bold) markers.forEach(m => { m.bold = true; m.sw = 2.1*upx; });
    const spotsSeen = omerSpots;
    const named = markers.filter(m => m.note);
    const around = pts => { const x = pts.map(p => p[0]), y = pts.map(p => p[1]), l = Math.min(...x), t = Math.min(...y); return {x:l, y:t, w:Math.max(...x) - l, h:Math.max(...y) - t}; };
    const rings = [...spotsSeen.map(o => ({x:o.label.x, y:o.label.y, r:o.label.r})), ...markers.filter(m => m.badge).map(m => m.badge)].map(c => ({x:c.x - c.r, y:c.y - c.r, w:2*c.r, h:2*c.r}));
    const dims = markers.flatMap(m => m.dims);
    if(dims.length) {
      const nums = placeNumbers(dims.map((d, i) => ({id:i, line:[d.x1, d.y1, d.x2, d.y2], w:d.text.length*FS*.6 + FS*.6, h:FS*1.2})), [...rings, ...markers.map(m => around(m.body))]);
      dims.forEach((d, i) => { const n = nums[i]; Object.assign(d, {tx:n.x, ty:n.y, box:n.box}); });
    }
    if(named.length) {
      const blocks = [
        ...markers.map(m => around(m.body)),
        ...dims.flatMap(d => [around([[d.x1, d.y1], [d.x2, d.y2]]), d.box]),
        ...rings,
      ];
      const at = place(named.map(m => {
        const n = (noteAt, noteU) => symbol(SC.rooms[m.apt], m.el, ceilingNow, {noteAt, noteU}).note, o = n(0, 0), u = n(0, 100), v = n(100, 0);
        return {id:m.id, from:m.at, w:m.note.w, h:m.note.h, spots:spots((a, b) => [o.x + (u.x - o.x)*a/100 + (v.x - o.x)*b/100, o.y + (u.y - o.y)*a/100 + (v.y - o.y)*b/100])};
      }), {blocks, lines:dims.map(d => [d.x1, d.y1, d.x2, d.y2]), tags:aptBadges.map(b => tagBox(b.apt, b.text)), view:free, rooms:KEYS.filter(a => SC.boxes[a]).map(a => SC.boxes[a])});
      named.forEach(m => {
        const {x, y} = at[m.id], {w, h} = m.note;
        Object.assign(m.note, {x, y:y - h/2 + FS*.8, box:{x:x - w/2, y:y - h/2, w, h}, leader:[...m.at, x, y]});
      });
    }

    const legend = CAT.map(c => ({t:c.t, color:c.color, name:c.name, count:counts[c.t] || 0}));
    // The export sheet shows the same plan image, centred in its 700×480 frame: see Export.jsx.
    const fitK = Math.min(.7, 480/SC.h), sheetBox = {x:30 + (700 - 1000*fitK)/2, y:30 + (480 - SC.h*fitK)/2, width:1000*fitK, height:SC.h*fitK};
    // the same symbols as on the drawing screen, in the plan's own units under one transform
    const sheetSw = 1.1/fitK;
    const sheetMarks = markers.map(m => ({key:m.id, color:m.level < 1 ? m.stroke : m.color, stroke:m.level < 1 ? m.stroke : '#1A1A17', shapes:m.shapes}));
    // the review screen room by room: what holds for every room first, then each room with a picture of it, then what passed
    const reviewGroups = (() => {
      const per = Object.fromEntries(KEYS.map(k => [k, []])), general = [], passed = [], routes = [], given = [];
      checkRows.forEach(c => {
        if(c.rule === 'route') return routes.push(c); // a proposal, not a check that passed
        if(c.rule === 'given') return given.push(c);
        if(c.ok === 1) return passed.push(c);
        const rs = String(c.apt || '').split(' · ').map(x => keyOf[x]).filter(k => per[k]);
        if(!rs.length || (KEYS.length > 1 && rs.length === KEYS.length)) general.push(c); else rs.forEach(k => per[k].push(c));
      });
      const sum = rows => {
        const b = rows.filter(c => c.ok < 0).length, w = rows.filter(c => c.ok === 0).length, o = rows.filter(c => c.warn && !c.acked).length;
        return {summary:b ? b + ' חוסמות' + (w ? ' · ' + w + ' לבדיקה' : '') : w ? w + ' לבדיקה' + (o ? ' · ' + o + ' בעיות לטיפול' : ' · כולן אושרו') : 'אין הערות: הממ״ד עומד בכללים',
          color:b ? '#C2255C' : o ? '#E8590C' : '#2F6F4E'};
      };
      const aptOf = Object.fromEntries(S.placed.map(p => [p.id, p.apt])), groups = [];
      if(general.length) groups.push({key:'all', name:'כל הממ״דים', rows:general, ...sum(general)});
      KEYS.forEach(k => {
        const b = SC.boxes && SC.boxes[k], pad = b ? Math.max(b.w, b.h) * .3 : 0;
        groups.push({key:k, name:SC.name[k], rows:per[k], ...sum(per[k]),
          box:b ? [b.x - pad, b.y - pad, b.w + 2*pad, b.h + 2*pad].map(n => Math.round(n*10)/10).join(' ') : '', sw:b ? (b.w + 2*pad)/90 : 1,
          marks:sheetMarks.filter(m => aptOf[m.key] === k),
          go:() => this.setState({issueKey:null}, () => this.focusRooms([k]))});
      });
      if(given.length) groups.push({key:'given', name:'רכיבים שכבר קיימים בתוכנית', rows:given, summary:'סומנו על ידי האדריכל', color:'#6B6A63', fold:true});
      if(passed.length) groups.push({key:'pass', name:'בדיקות שעברו', rows:passed, summary:passed.length + ' בדיקות', color:'#2F6F4E', fold:true});
      if(routes.length) groups.push({key:'route', name:'מסלול צנרת הגז (הצעה)', rows:routes, summary:'סדר העדיפות טרם אושר', color:'#6B6A63', fold:true});
      return groups;
    })();
    const today = new Date(), todayText = [today.getDate(), today.getMonth() + 1, today.getFullYear()].map(n => String(n).padStart(2, '0')).join('.');
    const project = this.projectOf(), noProject = sample ? [] : [['name', 'שם הפרויקט'], ['address', 'כתובת הפרויקט']].filter(([k]) => !project[k].trim()); // the sample is not for submission
    const sheetTitle = [
      ['פרויקט', project.name || '—'], ['שרטוט', sample ? SAMPLE_NAME : SC.file], ['ממ״דים', String(KEYS.length)],
      ['תאריך', todayText], ['גרסה', Math.max(S.exportRev, this.revOf()) ? 'R'+Math.max(S.exportRev, this.revOf())+(exportStale ? ' · השתנה מאז' : '') : 'טרם הופק'], ['בדיקות', checkCounts.block ? checkCounts.block+' חוסמות' : checkCounts.warn ? checkCounts.warn+' לבדיקה' : 'כולן עברו'],
    ];

    const STAT = {draft:['טיוטה', '#8C8A82'], ok:['אושר', '#2F6F4E'], sent:['נשלח לאורנים', '#4C6EF5'], filed:['הוגש', '#1A1A17']};
    const setStatusOf = (key, k2) => this.setState(s => { const status = {...s.status, [key]:k2}; try { localStorage.setItem('omer-status', JSON.stringify(status)); } catch(e) {} return {status}; });
    return {
      variantSwitch:vShow, variantLabel:vLabel,
      setVarA:() => this.set(vKey,'a'), setVarB:() => this.set(vKey,'b'),
      varAStyle:chip(S[vKey] === 'a'), varBStyle:chip(S[vKey] === 'b'),

      isLogin:S.screen === 'login', isSignup:S.screen === 'signup',
      isWizard:S.screen === 'wizard', isCanvas:S.screen === 'canvas',
      isExport:S.screen === 'export',
      isBilling:S.screen === 'billing', isSettings:S.screen === 'settings', isProjects:S.screen === 'projects',
      // System shell (sidebar, header, projects list)
      screen:S.screen, go:k => this.go(k),
      // the project on the screen, as the side menu may list it: by its drawing, by its questionnaire, or as the draft
      hereIs:(() => {
        const ups = S.uploads.map(u => u.id).filter(Boolean), sentOf = id => (S.sent.find(p => p.drawingIds.includes(id)) || {}).id;
        if(S.screen === 'wizard') return S.projectId ? [...ups.filter(id => id === SC.id), ...ups, S.projectId] : ['draft', ...ups];
        if(S.screen === 'rooms') return [S.roomsId, sentOf(S.roomsId), 'draft'];
        return ['canvas', 'export'].includes(S.screen) ? [SC.id] : [];
      })(),
      // the customer's own work: a questionnaire begun, and every drawing whose rooms were approved. A new account has none
      draft:(() => {
        const d = S.projectId ? kept(draftKey('')) : {f:S.f, drawings:S.uploads}, f = d && formOnly(d.f || {}), own = f && contactOf(f);
        if(!d || !(d.drawings || []).some(u => !S.plans.some(p => p.id === u.id)) && !Object.keys(f).some(k => f[k] && !(k in own))) return null;
        return {name:f.projName || '', addr:f.projAddr || '', drawings:(d.drawings || []).map(u => u.name).join(', '), ids:(d.drawings || []).map(u => u.id), open:() => this.newProject(), setName:() => this.nameProject(null), remove:() => this.removeProject('', (d.drawings || []).map(u => u.id))};
      })(),
      // sent, and no drawing of theirs was approved yet: on no other list
      waiting:S.sent.filter(p => !p.drawingIds.some(id => S.plans.some(x => x.id === id))).map(p => ({id:p.id, name:p.fields.projName || '', addr:p.fields.projAddr || '', at:p.at, drawings:p.drawingName || '', setName:() => this.nameProject(p), remove:() => this.removeProject(p.id, p.drawingIds),
        open:() => { if(S.projectId !== p.id) this.putForm(p); this.setState({back:'', wizStep:uploadStep}, () => this.go('wizard')); }})),
      myPlans:S.plans.map(p => {
        const own = S.sent.find(x => x.drawingIds.includes(p.id)), of = (own || {}).fields || {}, here = p.id === SC.id, k = S.status[p.id] || (here && allApproved ? 'ok' : 'draft');
        return {...p, project:of.projName || p.project || (S.uploads.some(u => u.id === p.id) && S.f.projName) || '', addr:of.projAddr || p.addr || (S.uploads.some(u => u.id === p.id) && S.f.projAddr) || '', statusKey:k, setName:own ? () => this.nameProject(own) : null, open:() => this.openCanvas(p.id), remove:() => this.removePlan(p.id), setStatus:k2 => setStatusOf(p.id, k2)};
      }),
      toggleOrder:() => this.openOrder(),
      order:S.order ? (() => {
        const o = S.order, put = p => this.setState(s => ({order:{...s.order, ...p}}));
        const rows = S.plans.filter(p => o.plans[p.id]).map(p => {
          const {devices, warn} = o.plans[p.id], {building = '', floors = ''} = o.at[p.id] || {}, own = S.projects[p.id] || {}, times = floorsOf(floors).length;
          return {id:p.id, name:p.name, devices, warn, building, floors, times, can:devices.length > 0, on:devices.length > 0 && !o.off.includes(p.id),
            project:p.project || own.name || '', sub:[p.project || own.name, p.addr || own.address].filter(Boolean).join(' · '), count:countDevices(orderRows([{floors, devices}]).map(r => r.dev)),
            toggle:() => put({off:o.off.includes(p.id) ? o.off.filter(x => x !== p.id) : [...o.off, p.id]}),
            set:v => { const at = {...o.at, [p.id]:{building, floors, ...v}}; try { localStorage.setItem('omer-order', JSON.stringify(at)); } catch(e) { /* private mode */ } put({at}); }};
        });
        const all = orderRows(rows.filter(r => r.on)), names = [...new Set(rows.filter(r => r.on).map(r => r.project).filter(Boolean))], title = names.length === 1 ? names[0] : '';
        return {busy:o.busy, rows, total:countDevices(all.map(r => r.dev)), close:() => this.openOrder(),
          legend:Object.entries(DEVICES).map(([d, t]) => d + ' ' + t).join(' · ') + ' · במבט מבחוץ. את הסוג קובעים במסך הנספח של כל שרטוט.',
          excel:() => {
            const url = URL.createObjectURL(new Blob([orderXlsx(all, {title})], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
            this.saveFile({url, name:('התקני עומר' + (title ? ' - ' + title : '')).replace(/[\\/:*?"<>|]/g, ' ') + '.xlsx'});
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          }};
      })() : null,
      statuses:Object.entries(STAT).map(([k, [label, color]]) => ({k, label, color})),
      trySample:() => this.openCanvas(null),
      project:{name:project.name, addr:project.address, drawing:sample ? 'תוכנית לדוגמה' : SC.file,
        ...(() => {
          const key = SC.id || 'sample', k = S.status[key] || (allApproved ? 'ok' : 'draft');
          return {statusKey:k, status:STAT[k][0], statusColor:STAT[k][1],
            statusOptions:Object.entries(STAT).map(([k2, [label]]) => ({k:k2, label})),
            setStatus:k2 => setStatusOf(key, k2)};
        })()},
      brandA:S.vBrand === 'a', brandB:S.vBrand === 'b',
      goSignup:e => { if(e) e.preventDefault(); this.go('signup'); },
      goWizard:() => this.go('wizard'), newProject:() => this.newProject(), start:() => { try { localStorage.setItem('omer-started', '1'); } catch(e) {} this.go('wizard'); },

      // signup
      signupSteps:[['פרטי המשתמש','שם, דוא״ל, סיסמה'],['פעילות ומשרד','סיווג ותחום עיסוק'],['תשלום','סליקה מאובטחת']].map(([label,hint],i) => ({
        label, hint, num:S.suStep > i+1 || S.paid ? '✓' : String(i+1),
        style:'flex:1;display:flex;align-items:center;gap:10px;padding:14px 16px;'+(i ? 'border-right:1px solid #EDEBE4;' : '')+(S.suStep === i+1 && !S.paid ? 'background:#F7F8FF' : ''),
        numStyle:dot(S.suStep > i+1 || S.paid ? '#2F6F4E' : S.suStep === i+1 ? acc : '#DEDCD5', 24, 11)
      })),
      su1:S.suStep === 1, su2:S.suStep === 2, su3:S.suStep === 3 && !S.paid, suPaid:S.paid, showSuNav:!S.paid,
      fSuUser, fSuOffice, fSuContact, fCard,
      fSuOther:[fld('suFieldOther','פירוט המקצוע')], fieldOther:S.suField === 'אחר',
      suNextLabel:S.busy && S.suStep === 3 ? 'מעבד…' : S.suStep === 3 ? (isTrial ? 'התחל ניסיון' : 'תשלום ואישור') : 'המשך',
      suNext:() => {
        if(S.busy || !gateOk(suStepFields[S.suStep] || [])) return;
        if(S.suStep === 3 && !S.user && !gateOk(fSuUser)) { this.set('suStep', 1); return; } // a plan was chosen before the account was opened
        if(S.suStep === 3) this.checkout(); else this.set('suStep', S.suStep + 1);
      },
      orderId:S.orderId, hasPayError:!!S.payError, payError:S.payError,
      loginEmail:S.loginEmail, loginPass:S.loginPass, loginKeep:S.loginKeep, loginError:S.loginError, loginBusy:S.busy, setLoginKeep:e => this.set('loginKeep', e.target.checked),
      setLoginEmail:e => this.set('loginEmail', e.target.value), setLoginPass:e => this.set('loginPass', e.target.value),
      doLogin:() => this.doLogin(),
      verify:S.verify && {...S.verify, busy:S.busy, submit:() => this.sendCode(), resend:() => this.newCode(), cancel:() => { this._who = this._then = null; this.setState({verify:null, busy:false}); },
        setCode:x => this.setState(s => ({verify:{...s.verify, code:x.replace(/\D/g, '').slice(0, 6), error:''}}))},
      removeAccount:p => this.removeAccount(p),
      resetting:S.resetting, enter:r => this.enter(r), closeReset:() => this.setState({resetting:false}), openReset:() => this.setState({resetting:true, loginError:''}),
      suPrev:() => S.suStep === 1 ? this.go('login') : this.set('suStep', S.suStep - 1),
      fieldOpts:['יזם','קבלן','חברת פיקוח','אדריכל','מהנדס ביצוע','אחר'].map(o => ({label:o, style:opt(S.suField === o), go:() => this.set('suField', o)})),
      ptypeOpts:flow.PTYPES.map(o => ({label:o, style:opt(S.suPType === o), go:() => this.set('suPType', o)})),
      classOpen:S.classOpen, classEmpty:!S.suBuild.length,
      toggleClass:() => this.set('classOpen', !S.classOpen),
      classFieldStyle:'display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 11px;border:1px solid '+(S.classOpen ? acc : '#DEDCD5')+';background:#FBFAF8;cursor:pointer',
      classTags:S.suBuild.map(o => ({label:o, remove:e => { e.stopPropagation(); this.setState(s => ({suBuild:s.suBuild.filter(x => x !== o)})); }})),
      classOpts:['ציבורי','מסחרי','תעשייתי','מגורים'].map(o => {
        const on = S.suBuild.includes(o);
        return {label:o, mark:on ? '✓' : '',
          boxStyle:'width:16px;height:16px;flex:none;display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;border:1px solid '+(on ? acc : '#C9C6BC')+';background:'+(on ? acc : '#fff'),
          go:() => this.setState(s => ({suBuild:on ? s.suBuild.filter(x => x !== o) : [...s.suBuild, o]}))};
      }),
      isTrial, notTrial:!isTrial,
      planOpts:PLANS.map(([name, sub, price], i) => ({name, sub, price,
        go:() => this.set('plan', i),
        rowStyle:'display:flex;align-items:center;gap:10px;padding:10px 12px;cursor:pointer;border:1px solid '+(S.plan === i ? acc : '#EDEBE4')+';background:'+(S.plan === i ? '#F7F8FF' : '#fff'),
        radioStyle:'width:14px;height:14px;border-radius:50%;flex:none;background:#fff;border:'+(S.plan === i ? '4px solid '+acc : '1px solid #C9C6BC')})),
      coName:PLANS[S.plan][0], coPrice:PLANS[S.plan][2], coVat:isTrial ? '0 ₪' : '— ₪', coTotal:PLANS[S.plan][2],
      paidTitle:isTrial ? 'החשבון נפתח' : 'התשלום התקבל',
      paidSub:isTrial ? 'חבילת ניסיון · שרטוט אחד' : 'קבלה נשלחה ל‑'+(S.f.suEmail || S.f.suOfficeEmail || 'דוא״ל המשרד'),
      payMethods:[['card','כרטיס אשראי'],['bit','ביט'],['wallet','Apple / Google Pay']].map(([k,label]) => ({label, style:opt(S.pay === k)+';flex:1;height:34px;padding:0 8px;font-size:12px', go:() => this.set('pay', k)})),
      payCard:S.pay === 'card', payBit:S.pay === 'bit', payWallet:S.pay === 'wallet',

      // wizard
      wizSteps:SECS.map((k, idx) => {
        const n = idx + 1, here = wStep === n, passed = k !== 'summary' && (S.wizStep > n || S.wizFix || S.wizSeen.includes(k)), gap = passed ? gapWord(k) : '', done = passed && !gap && filled(k);
        return {num:here ? String(n) : gap ? '!' : done || (S.projectId && n === SECS.length) ? '✓' : String(n), label:secName(k), gap,
          style:'display:flex;align-items:center;gap:10px;padding:10px;border:0;background:'+(wStep === n ? '#F7F8FF' : 'transparent')+';cursor:pointer;font-size:12.5px;font-family:inherit;text-align:right;color:'+(wStep === n ? '#26398F' : '#4A4943'),
          // only what is missing stands out; a step that is done steps back
          numStyle:here ? dot(acc, 22, 10) : gap ? dot('#C2255C', 22, 10) : done || (S.projectId && n === SECS.length) ? dot('#E8F1EC', 22, 10)+';color:#2F6F4E' : dot('#fff', 22, 10)+';color:#6B6A63;border:1px solid #DEDCD5',
          go:() => this.setStep(n)};
      }),
      setFull:() => this.setState({wizMode:'full', wizStep:1, wizFix:false}, () => this.saveDraft()),
      setQuick:() => this.setState({wizMode:'quick', wizStep:1, wizFix:false}, () => this.saveDraft()),
      fullStyle:'flex:1;height:34px;border:0;cursor:pointer;font-size:12px;font-family:inherit;'+(S.wizMode === 'full' ? 'background:'+acc+';color:#fff' : 'background:#fff;color:#6B6A63'),
      quickStyle:'flex:1;height:34px;border:0;cursor:pointer;font-size:12px;font-family:inherit;'+(S.wizMode === 'quick' ? 'background:'+acc+';color:#fff' : 'background:#fff;color:#6B6A63'),
      wizNum:String(wStep), wizTotal:String(SECS.length), wizTitle:secName(cur),
      progressStyle:'height:100%;background:'+acc+';transition:width .25s;width:'+(S.projectId ? 100 : Math.round((wStep - 1) / SECS.length * 100))+'%',
      draftLabel:!S.savedAt ? '' : S.projectId ? 'יש שינויים שעוד לא נשמרו' : 'טיוטה נשמרה · '+S.savedAt,
      toast:S.toast, sendFail:S.sendError ? {why:(S.projectId ? 'השינויים לא נשמרו' : 'השאלון לא נשלח')+' · '+S.sendError, kept:S.projectId ? 'השינויים שמורים בדפדפן. אפשר להמשיך לעבוד ולשמור אחר כך' : 'הפרטים שמורים כטיוטה. אפשר להמשיך לעבוד ולשלוח אחר כך', retry:() => S.busy || this.submitProject(uploadStep), next:this.afterForm(uploadStep)} : null,
      // the details of a project that was already sent, or opened from its drawing
      wizBack:S.back ? goOn : null,
      wizSwap:(S.back || S.projectId) && cur !== 'upload' ? {label:S.uploads.length ? 'החלפת שרטוט' : 'העלאת שרטוט', go:() => this.setStep(uploadStep)} : null,
      wizSent:!!S.projectId, wizProject:S.f.projName || '',
      wizSave:unsaved ? {label:S.busy ? 'שומר…' : 'שמירת השינויים', go:() => { if(S.busy) return; if(gapStep) goGap(gapStep); else this.submitProject(uploadStep); }} : null,
      contactKept:(() => { const c = !S.projectId && kept('omer-contact'); return c && Object.keys(c).length && JSON.stringify(Object.entries(contactOf(S.f)).sort()) === JSON.stringify(Object.entries(c).sort())
        ? () => { keep('omer-contact', null); this.setState(s => ({f:Object.fromEntries(Object.entries(s.f).filter(([k]) => !/^(u|arch)[A-Z]/.test(k)))}), () => this.saveDraft()); } : null; })(),
      review:!!reviewKey, stepNote, notesError:S.notesError, exportNotes:() => this.exportNotes(),
      notesCount:Object.values(S.notes).filter(x => String(x).trim()).length,
      wzProj:cur === 'proj', wzExec:cur === 'exec', wzSup:cur === 'sup', wzChar:cur === 'char', wzBlocks:!!curBlocks, secBlocks:curBlocks || [], wzUpload:cur === 'upload',
      uploadNeed:'נדרש שרטוט לכל טיפוס קומה / בית: '+(plansNeeded === 1 ? 'שרטוט אחד' : plansNeeded+' שרטוטים'), waitRooms:S.waitRooms,
      wzIntro:cur === 'intro', wzSummary:cur === 'summary',
      wizMissing:(() => { const bad = S.wizTried === cur ? gaps[cur] : [], names = bad.map(x => x.label.replace(/ \(.*\)$/, '')).join(', ');
        return !bad.length ? '' : (bad.length === 1 ? 'כדי להמשיך יש להשלים או לתקן שדה אחד: ' : 'כדי להמשיך יש להשלים או לתקן '+bad.length+' שדות: ')+names; })(),
      wizNextLabel:S.projectId ? (cur !== 'summary' ? 'המשך' : unsaved ? '' : goOn.label) : cur === 'summary' ? (S.busy ? 'שולח…' : 'שלח') : S.wizFix && cur !== 'char' && !SECS.some(k => k !== cur && gaps[k].length) ? 'חזרה לסיכום' : 'המשך',
      wizNext:() => {
        if(S.busy) return;
        if(S.projectId && cur === 'summary'){ goOn.go(); return; }
        if(gaps[cur].length){ goGap(cur); return; }
        if(S.projectId){ this.setStep(wStep + 1); return; }
        if(cur === 'summary' && !gapStep){ this.submitProject(uploadStep); return; }
        if(cur === 'summary') this.setState({wizFix:true});
        if(cur === 'summary' || S.wizFix && cur !== 'char'){ // "אפיון" may add steps: from there on, one by one
          if(gapStep) goGap(gapStep); else this.setStep(SECS.length);
          return;
        }
        this.setStep(wStep + 1);
      },
      wizPrev:() => wStep === 1 ? this.go('projects') : this.setStep(wStep - 1),
      fProj, fDev, fExec, execContacts,
      addContact:() => this.setState(s => ({ecN:s.ecN + 1}), () => this.saveDraft()),
      qExec:qOpts('exec',['יש','אין'],true), hasExec:Q.exec === 'יש',
      qSup:qOpts('sup',['יש','אין'],true), hasSup:Q.sup === 'יש',
      approvedYes:Q.approved === 'כן', approvedFile:S.approvedFile, approvedNoFile:!S.approvedFile,
      pickApproved:() => this.setState({approvedFile:true}, () => this.saveDraft()),
      removeApproved:() => this.setState({approvedFile:false}, () => this.saveDraft()),
      sumSecs:SECS.filter(k => k !== 'summary').map((k, idx) => ({title:secName(k), rows:sumOf(k), gap:gapWord(k), edit:() => { this.setState({wizFix:true}); if(gaps[k].length) goGap(k); else this.setStep(idx + 1); }})),
      // DWG upload (click or drag & drop)
      fileInputRef:(this._file = this._file || React.createRef()),
      pickFile:() => this._file.current && this._file.current.click(),
      onDrawingInput:e => { this.onDrawingFiles(e.target.files); e.target.value = ''; },
      onDrawingDragOver:e => e.preventDefault(),
      onDrawingDrop:e => { e.preventDefault(); this.onDrawingFiles(e.dataTransfer.files); },
      roomsId:S.roomsId, roomsFound:(...a) => this.roomsFound(...a), kindFor:id => this.kindFor(id),
      uploads:S.uploads.map(u => ({...u, openRooms:u.id && u.detected ? () => this.openRooms(u.id) : null, openCanvas:u.planned ? () => this.openCanvas(u.id) : null, statusText:u.status === 'uploading' ? 'מעלה…' : u.problem ? '' : u.found || 'נקרא בהצלחה',
        replace:u.id ? file => this.onDrawingFile(file, u.key) : null,
        statusStyle:'font-size:12px;font-weight:500;color:'+(u.status === 'uploading' ? acc : !u.found || (u.detected && u.detected.rooms.some(x => x.found)) ? '#2F6F4E' : '#C2255C'), remove:() => this.removeDrawing(u.key)})),
      uploadCount:'שרטוטים שהועלו: '+S.uploads.length+' מתוך '+plansNeeded,
      hasUploadError:!!S.uploadError, uploadError:S.uploadError,

      // canvas
      sheetRef:(this._sheet = this._sheet || React.createRef()),
      canvasWrapStyle:'flex:1;position:relative;overflow:hidden;background:#F4F2ED;user-select:none;-webkit-user-select:none;cursor:'+(S.measure ? 'crosshair' : S.drag && S.drag.kind === 'pan' ? 'grabbing' : 'default')+';touch-action:none',
      sheetStyle:'position:absolute;left:50%;top:50%;width:min(92%,1120px,calc((100vh - 170px)*'+(1000/SC.h).toFixed(4)+'));aspect-ratio:1000/'+SC.h+';background:#fff;border:1px solid #DEDCD5;box-shadow:0 6px 26px rgba(26,26,23,.09);transform:translate(calc(-50% + '+S.pan.x+'px),calc(-50% + '+S.pan.y+'px)) scale('+S.zoom+');transform-origin:center',
      onCanvasDown:e => {
        if(S.measure){ const p = this.scenePoint(e); if(p) this.setState(s => ({measure:{pts:s.measure.pts.length === 1 ? [s.measure.pts[0], p] : [p]}, mHover:null})); return; }
        const hit = e.button ? null : e.target.closest && e.target.closest('[data-room-hit]'), a = hit && hit.getAttribute('data-room-hit');
        this.setState({drag:{kind:'pan', sx:e.clientX, sy:e.clientY, px:S.pan.x, py:S.pan.y, tap:a ? () => this.tagClick(a, S.apt[a] === 'rejected' ? [] : tagRows(a)) : null}, hover:null});
      },
      // the first time on a drawing the architect uploaded (not the sample): four tips over the real screen
      tour:S.tourDone || !SC.id ? null : [
        {sel:'[data-flow]', title:'איפה אני בתהליך', text:'ארבעת השלבים של העבודה. הכפתור הכחול שלידם אומר מה עוד חסר, ומוביל לשלב הבא כשהכול מוכן.'},
        {sel:'[data-auto]', title:'תכנון אוטומטי', text:'מציב את כל המעברים בכל הממ״דים בשרטוט שלך, לפי התקן ולפי מה שענית בשאלון.'},
        {sel:'[data-sheet]', title:'הזזה בגרירה', text:'כל רכיב אפשר לגרור. בזמן הגרירה הקירות נצבעים: ירוק מותר, כתום לבדיקה, אדום אסור. M מודד בין שתי נקודות, Z ואז E מתאים למסך.'},
        {sel:'[data-cta]', title:'בדיקות', text:'אחרי התכנון, מספר הבעיות מופיע כאן. לחיצה מובילה לבעיה הבאה בשרטוט, ושם מתקנים או מסמנים "בדקתי ואני מאשר". אחרי זה ממשיכים להגשה.'},
      ],
      endTour:() => { try { localStorage.setItem('omer-tour', '1'); } catch(e) {} store('omer-move-help', '1'); this.setState({tourDone:true, moveHelp:false}); }, // the tour said it already
      measureOn:!!S.measure, toggleMeasure:() => this.toggleMeasure(),
      measureLine:(() => {
        if(!S.measure || !S.measure.pts.length) return null;
        const [a, b0] = S.measure.pts, b = b0 || S.mHover;
        if(!b) return {x1:a.x, y1:a.y, x2:a.x, y2:a.y, label:'', sw:1.6*upxM(), r:3*upxM(), fs:13*upxM(), lx:a.x, ly:a.y};
        const room = Object.values(S.scene.rooms || {})[0], k = room ? room.k : 0, d = Math.hypot(b.x - a.x, b.y - a.y);
        const label = k ? Math.round(d*k) + ' ס״מ' : '';
        return {x1:a.x, y1:a.y, x2:b.x, y2:b.y, label, done:!!b0, sw:1.6*upxM(), r:3*upxM(), fs:13*upxM(), lx:(a.x + b.x)/2, ly:(a.y + b.y)/2 - 9*upxM()};
      })(),
      measureHint:S.measure ? (S.measure.pts.length === 1 ? 'מדידה: לחצו על הנקודה השנייה' : S.measure.pts.length === 2 ? 'לחיצה נוספת מתחילה מדידה חדשה · Esc או M ליציאה' : 'מדידה: לחצו על הנקודה הראשונה · Esc או M ליציאה') : '',
      // Zoom around the mouse: the point of the plan under the cursor stays under it (the sheet scales from its centre).
      onWheel:e => {
        const r = e.currentTarget.getBoundingClientRect(), mx = e.clientX - r.left - r.width/2, my = e.clientY - r.top - r.height/2;
        this.zoomBy(Math.exp(-e.deltaY*0.0016), mx, my);
      },
      zoomPct:Math.round(S.zoom*100), zoomIn:() => this.zoomBy(1.15),
      zoomOut:() => this.zoomBy(1/1.15),
      resetView:() => this.setState({zoom:1, pan:{x:0,y:0}, onlyApt:null}),
      layers:[['all','כל השכבות'],['arch','אדריכלות'],['omer','פרטי ממ״ד']].map(([k,label]) => ({
        label, style:'height:28px;padding:0 10px;border:1px solid '+(lit(k) ? acc : '#DEDCD5')+';background:'+(lit(k) ? '#F2F4FF' : '#fff')+';font-size:12px;cursor:pointer;font-family:inherit;white-space:nowrap',
        on:lit(k), go:() => this.setState({layer:k, onlyApt:null})
      })),
      undo:() => this.undo(), canUndo:!!(this._hist && this._hist.length),
      // the issue on show, named over the drawing: each step of "next issue" changes it, also when the view stays put
      issueCallout:(() => { const c = checkRows.find(r => r.current); if(!c || dragging) return null;
        const i = openRows.findIndex(r => r.key === c.key);
        return {key:c.key + '|' + (S.issueAt || 0), n:i >= 0 && openRows.length > 1 ? 'נושא ' + (i + 1) + ' מתוך ' + openRows.length : '', title:c.title, text:c.desc, block:c.ok < 0, talk:isTalk(c),
          apt:c.rooms.length > 1 && c.rooms.length === KEYS.length ? 'בכל הממ״דים' : c.rooms.length === 1 ? SC.name[c.rooms[0]] : c.rooms.length ? 'ממ״דים ' + c.rooms.map(a => SC.short[a]).join(', ') : '',
          where:c.ids.length ? (isTalk(c) ? 'מסומן במסגרת אפורה בשרטוט' : c.ok < 0 ? 'מסומן במסגרת אדומה בשרטוט' : 'מסומן במסגרת כתומה בשרטוט') : 'נוגע לממ״ד כולו: הממ״ד מסומן בשרטוט', close:() => this.setState({issueKey:null})}; })(),
      // an issue of the whole room (no element of its own): the room itself blinks
      issueRooms:(() => { const f = S.flash && !S.flash.ids.length ? flashRow : null, c = f || checkRows.find(r => r.current); return c && (f || !c.ids.length) && !dragging ? (f ? [S.flash.apt] : c.rooms).filter(a => SC.boxes && SC.boxes[a]).map(a => ({key:a + '|' + (f ? S.flash.at : S.issueAt || 0), d:roomPath(SC.rooms[a]), block:c.ok < 0, sw:3*upx, style:{animation:'roomBlink .55s ease-in-out ' + (f ? 6 : 4) + ' alternate'}})) : []; })(),
      // before anything is placed, and while an element is carried from the list: where the ממ״דים are
      // every room can be clicked, wall to wall; dragging from inside it still moves the drawing
      roomHits:SC.boxes && !S.measure && S.autoPhase !== 'running' ? KEYS.filter(a => SC.boxes[a] && a !== only).map(litBox) : [],
      roomFrames:SC.boxes && S.autoPhase !== 'running' && (S.drag && S.drag.kind === 'palette' || !started) ? KEYS.filter(a => SC.boxes[a]).map(a => ({...litBox(a), on:!!probe && probe.apt === a, carry:!!(S.drag && S.drag.kind === 'palette')})) : [],
      dropMiss:S.dropMiss && !S.drag && SC.rooms[S.dropMiss.apt] ? {text:meta(S.dropMiss.t).name + ': לא הוצב', why:'רכיב מוצב רק על קיר של ממ״ד, וכאן אין ממ״ד.', label:'הצגת ' + aptName(S.dropMiss.apt),
        show:() => { const a = S.dropMiss.apt; this.setState({dropMiss:null}, () => { if(this.state.onlyApt === a) this.focusRooms([a]); else this.showOnly(a); }); }, close:() => this.setState({dropMiss:null})} : null,
      omerMsg:S.omerMsg && (S.omerMsg.text || SC.rooms[S.omerMsg.apt]) && !dragging ? {text:S.omerMsg.text || 'העומר ב' + aptName(S.omerMsg.apt) + ' הוזז לחלופה ' + S.omerMsg.num, undo:() => this.undo(), close:() => this.setState({omerMsg:null})} : null,
      only:only ? {name:aptName(only), back:() => this.showAll()} : null,
      markers:S.layer === 'arch' && !only ? [] : markers, dragZones:zones, zoneSw:8*upx, omerSpots:dragging || S.layer === 'arch' && !only ? [] : spotsSeen, palette, aptStatusList, scanZones, aptBadges,
      paletteDocked:S.vDraw === 'a', paletteFloating:S.vDraw === 'b',
      placedCount:S.placed.length,
      litRooms, litSw:1.6*upx, litWalls:dragging ? .5 : .8, litInside:dragging ? .4 : .26, // the architect's drawing steps back inside the room, its walls less
      dragging:!!dragging, dragTip, sheetImgOpacity:only && !dragging || S.layer === 'omer' ? .2 : dragging ? .35 : SC.keys.some(a => roomPx(a) > 380) ? .6 : 1, // close in on a room: the plan steps back
      statusHint:S.drag ? (S.drag.kind === 'palette' ? 'שחרר על השרטוט להצבה' : 'גרור למיקום · על הקיר: ירוק = מותר · כתום = לבדיקה · אדום = אסור, והסיבה ליד הרכיב') : '', // only while dragging; the shortcuts are behind the ? button
      keysOpen:!!S.keysOpen && !S.drag, toggleKeys:() => this.setState(s => ({keysOpen:!s.keysOpen})), closeKeys:() => this.setState({keysOpen:false}),
      hoverCard:!dragging && !!hm && hm.id !== S.sel, hv, selCard:dragging ? null : selCard,
      // the card of an element stands at the right, and at the left when the element itself, with its label, is there
      cardLeft:(() => { const el = this._sheet && this._sheet.current; if(!sm || !el) return false;
        const W = el.parentElement.clientWidth, at = W/2 + S.pan.x + (sm.x - 500)*el.offsetWidth/1000*S.zoom; return at > W - 480 && at > 480; })(),
      moveHelp:(() => { const on = S.moveHelp && !only && !S.omerMsg && S.placed.length > 0 && S.autoPhase !== 'running' && !dragging && (S.tourDone || !SC.id) && !S.placed.some(p => p.manual);
        if(S.moveHelp && S.placed.some(p => p.manual)) setTimeout(() => this.state.moveHelp && (store('omer-move-help', '1'), this.setState({moveHelp:false})), 0);
        if(on && !this._mhT) this._mhT = setTimeout(() => { store('omer-move-help', '1'); this.setState({moveHelp:false}); }, 10000);
        return on; })(),
      closeMoveHelp:() => { store('omer-move-help', '1'); this.setState({moveHelp:false}); },
      keepHover:() => clearTimeout(this._ht),
      dropHover:() => { clearTimeout(this._ht); this._ht = setTimeout(() => this.setState({hover:null}), 140); },
      hoverCardStyle:'position:absolute;z-index:30;width:'+cardW+'px;background:#fff;border:1px solid #DEDCD5;box-shadow:0 14px 36px rgba(26,26,23,.16);left:'+cardLeft+'px;top:'+cardTop+'px;pointer-events:none;animation:fadeIn .16s ease both',
      ghost:!!(S.drag && S.drag.kind === 'palette' && S.dragXY && !probe),
      ghostT:S.drag && S.drag.t || '', ghostColor:S.drag && S.drag.t ? meta(S.drag.t).color : '#1A1A17',
      ghostStyle:S.dragXY ? 'position:fixed;left:'+S.dragXY.x+'px;top:'+S.dragXY.y+'px;transform:translate(-50%,-50%);z-index:80;pointer-events:none;background:#fff;border:1px solid #C9D0F7;padding:4px;box-shadow:0 6px 18px rgba(26,26,23,.15)' : 'display:none',
      autoRunning:S.autoPhase === 'running',
      autoOverlayA:S.autoPhase === 'running' && S.vAuto === 'a',
      autoOverlayB:S.autoPhase === 'running' && S.vAuto === 'b',
      autoResult:(S.autoPhase === 'result' || S.placed.length > 0) && S.autoPhase !== 'running' && KEYS.length > 0 && !S.resultHidden,
      resultHidden:(S.autoPhase === 'result' || S.placed.length > 0) && S.autoPhase !== 'running' && KEYS.length > 0 && S.resultHidden,
      hideResult:() => this.set('resultHidden', true),
      showResult:() => this.set('resultHidden', false),
      resultChipWrapStyle:'position:absolute;top:12px;left:'+((S.vDraw !== 'a' ? 14 : S.palFold && S.placed.length ? 70 : 296) + (only ? 160 : 0))+'px'+';z-index:40',
      autoSteps, autoLeft:S.autoLeft,
      autoBarStyle:'height:100%;width:'+Math.round(S.autoStep/6*100)+'%;background:'+acc+';transition:width .4s ease',
      // once there is a plan the elements panel folds to a strip of icons (dragging still works); a click opens it again
      // the list of elements folds to a strip for the automatic plan alone: placing by hand, one element after another, needs it open
      palSlim:S.palFold && (S.placed.length > 0 || S.autoPhase === 'running'), palToggle:() => this.setState(s => ({palFold:!s.palFold})), palCanFold:S.placed.length > 0,
      startAuto:() => this.startAuto(), autoLabel:S.placed.length ? 'תכנן מחדש אוטומטית' : 'תכנון ממ״דים אוטומטי',
      resultPanelStyle:'position:relative;order:1;flex:none;width:350px;align-self:stretch;overflow:auto;background:#fff;border-left:1px solid #DEDCD5;border-right:1px solid #DEDCD5;animation:fadeIn .2s ease both', // beside the drawing, never over it
      reviewRoom,
      scene:{img:SC.img, h:SC.h, note:S.sceneNote, toRooms:SC.id ? () => this.openRooms(SC.id) : null,
        title:sample ? SAMPLE_NAME+' · '+nRooms : nRooms+' · \u2068'+SC.file+'\u2069',
        exportTitle:sample ? 'תוכנית לדוגמה · '+nRooms : nRooms+' · \u2068'+SC.file+'\u2069',
        running:'מריץ על התוכנית · '+nRooms+' · נותרו ', runningShort:nRooms},
      planLabel:SAMPLE_NAME,
      logout:() => this.logout(), guest:!!(S.user && S.user.guest),
      ...(() => {
        const u = S.user || {}, name = [u.firstName, u.lastName].filter(Boolean).join(' ');
        return {userName:name || u.email || 'אורח', userSub:name ? (u.office || u.email || '') : u.email || u.guest ? '' : 'לא מחובר',
          userInitials:(name ? name.split(' ').map(w => w[0]).join('').slice(0, 2) : (u.email || '?')[0].toUpperCase()),
          office:u.office || ''};
      })(),
      sheets:S.plans.length || SC.id ? [{id:'', name:SAMPLE_NAME}, ...S.plans, ...(SC.id && !S.plans.some(p => p.id === SC.id) ? [{id:SC.id, name:SC.file || 'תוכנית שהועלתה'}] : [])] : [],
      saved:SC.id ? S.saved : '', planId:SC.id || '', openPlan:id => this.openPlan(id || null), planChanged:id => this.planReady(id, false),
      sheetBox,
      // the panel beside the drawing: approving the rooms, and the checks
      side:S.side === 'checks' ? 'checks' : 'rooms', setSide:k => this.setState({side:k, resultHidden:false}),
      roomsTab:KEYS.filter(k => ['approved', 'rejected'].includes(S.apt[k])).length + '/' + KEYS.length,
      checkGroups:reviewGroups.filter(g => g.rows.length || g.key !== 'all').map(g => ({...g, open:!g.fold || S.passOpen === g.key,
        toggle:g.fold ? () => this.setState(s => ({passOpen:s.passOpen === g.key ? '' : g.key})) : null})),
      issues:{open:openRows.length, block:checkCounts.block, next:nextIssue, at:atIssue >= 0 ? atIssue + 1 : 0,
        color:checkCounts.block ? '#C2255C' : checkCounts.open ? '#E8590C' : '#2F6F4E'},
      panelChip:'לוח הבדיקה' + (toFix ? ' · ' + (toFix === 1 ? 'בעיה אחת לטיפול' : toFix + ' בעיות לטיפול') : notReady ? ' · ממ״דים לאישור' : ''),
      exporting:!!S.exporting,
      // the steps of the work, at the top of the screen, and the one button that leads to the next one
      flow:['rooms', 'canvas', 'export'].includes(S.screen) ? (() => {
        const scr = S.screen, ready = !!KEYS.length && !notReady && !exportWhy && S.placed.length > 0;
        const steps = [
          {n:1, label:'פרטים והעלאה', state:'done', go:() => this.openDetails()},
          {n:2, label:'זיהוי ממ״דים', state:scr === 'rooms' ? 'now' : 'done', go:scr !== 'rooms' && SC.id ? () => this.openRooms(SC.id) : null},
          {n:3, label:'תכנון ובדיקה', state:scr === 'canvas' ? 'now' : scr === 'export' ? 'done' : 'next', go:scr !== 'canvas' && KEYS.length ? () => this.go('canvas') : null},
          {n:4, label:'נספח להגשה', state:scr === 'export' ? 'now' : 'next', go:scr === 'canvas' && ready ? () => this.go('export') : null},
        ];
        const undecided = KEYS.filter(k => !['approved', 'rejected'].includes(S.apt[k])).length;
        const cta = scr !== 'canvas' || !KEYS.length || !S.placed.length ? null // nothing placed yet: the button beside the elements starts it
          : undecided ? {tone:'warn', label:'עוד ' + undecided + ' ממ״דים לאישור ההצבה', go:() => { const k = KEYS.find(a => !decided(a)); if(only && !decided(only) || only === k) this.setState({side:'rooms', resultHidden:false}); else this.showOnly(k); }}
          : checkCounts.block ? {tone:'block', label:'עוד ' + checkCounts.block + ' חוסמות לתיקון', go:nextIssue}
          : checkCounts.open ? {tone:'warn', label:'עוד ' + checkCounts.open + ' בעיות לטיפול', go:nextIssue}
          : {tone:'go', label:'המשך להפקה', go:() => this.go('export')};
        return {steps, cta};
      })() : null,
      // the export screen opens with what was checked and approved
      fixedRows,
      exportSummary:(() => {
        const ok = KEYS.filter(k => S.apt[k] === 'approved'), n = S.placed.filter(p => S.apt[p.apt] === 'approved').length;
        const acked = checkRows.filter(c => c.warn && c.acked);
        return {
          product:S.placed.some(p => p.t === 'omer') ? productNote(new Date().toISOString().slice(0, 10)) : null, // a note, not an issue
          lines:[ok.length + ' מתוך ' + KEYS.length + ' ממ״דים אושרו' + ' · ' + n + ' רכיבים',
            'בדיקות: ' + checkCounts.pass + ' עברו · ' + checkCounts.warn + ' לבדיקה' + (checkCounts.warn ? ' (' + acked.length + ' אושרו)' : '') + ' · ' + checkCounts.block + ' חוסמות'],
          left:this.leftOut().join(', '),
          // which version of the device each approved room gets, and how many of each to order
          devices:(() => {
            const rows = ok.flatMap(k => S.placed.filter(p => p.apt === k && p.t === 'omer').map(p => {
              const dev = deviceOf(SC.rooms[k], p, ceilingNow);
              return {key:p.id, name:SC.name[k], dev, picks:Object.keys(DEVICES).map(d => ({d, on:d === dev, title:d + ' · ' + DEVICES[d], go:() => this.setOmer({dev:p.dev === d ? '' : d}, p.id)}))};
            }));
            return rows.length ? {rows, count:countDevices(rows.map(r => r.dev)), legend:Object.entries(DEVICES).map(([d, t]) => d + ' ' + t).join(' · ') + ' · במבט מבחוץ'} : null;
          })(),
          acked:acked.map(c => ({key:c.key, title:c.title, text:c.desc, apt:c.apt, by:c.ackedBy})),
          fixed:fixedRows.map(x => ({key:x.id, title:x.title, text:x.text, apt:x.apt, by:x.when})),
          inner:KEYS.flatMap(k => (S.inner[k] || []).map(m => SC.name[k] + ': ' + WALL_NAME[m.wall] + ' (' + Math.round(m.a) + '–' + Math.round(m.b) + ' ס״מ) סומן כקיר פנימי')),
          why:exportWhy || notReady || '', back:() => this.go('review')};
      })(),

      // review
      exportWhy, checks:checkRows.map(c => ({...c, mark:'width:20px;height:20px;flex:none;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;color:#fff;background:'+(c.ok === 1 ? '#2F6F4E' : c.ok === 0 ? '#E8590C' : '#C2255C')})),
      checkCounts, legend, sheetMarks, sheetSw, sheetTitle, sheetT:'translate('+sheetBox.x+' '+sheetBox.y+') scale('+fitK+')',

      // export
      formats:[
        {k:'dxf', name:'DXF · לשרטוט באוטוקאד', desc:'שרטוט האדריכל עם הרכיבים בשכבות OMER, קווי מידה וגבהים, בס״מ'+(S.dwgOk ? '' : '. לשמירה כ‑DWG: Save As באוטוקאד'), size:''},
        ...(S.dwgOk ? [{k:'dwg', name:'DWG · AutoCAD 2018', desc:'אותו שרטוט כקובץ DWG, נפתח ישירות באוטוקאד, עם גיליון A3 לכל ממ״ד בלשוניות ההדפסה', size:''}] : []),
        {k:'omer', name:(S.dwgOk ? 'DWG' : 'DXF')+' · שכבת עומר בלבד (XREF)', desc:'רק הרכיבים, קווי המידה והכיתובים, באותן קואורדינטות. מצרפים לשרטוט של האדריכל ב‑XREF ‏(Attach)', size:''},
        {k:'pdf', name:'PDF · גיליונות הגשה A3', desc:'ריכוז ודוח תאימות לפי סעיפי התקן, ודף A3 לכל ממ״ד בקנה מידה, עם טבלת הרכיבים', size:''}
      ].map(f => ({...f, checked:!!S.formats[f.k], toggle:() => this.setState(s => ({formats:{...s.formats, [f.k]:!s.formats[f.k]}, exportError:''})),
        style:'display:flex;align-items:center;gap:11px;padding:11px 12px;border:1px solid '+(S.formats[f.k] ? '#C9D0F7' : '#EDEBE4')+';background:'+(S.formats[f.k] ? '#F7F8FF' : '#fff')+';margin-bottom:8px;cursor:pointer'})),
      exportLabel:S.exporting ? (() => { const fs = (S.job && S.job.files) || [], i = fs.findIndex(f => f.state === 'make' || f.state === 'check'); return i < 0 ? 'מפיק…' : 'מפיק קובץ ' + (i + 1) + ' מתוך ' + fs.length + '…'; })() : exportStale ? 'התכנון השתנה · הפק מחדש' : S.exportDone ? 'הופק · הפק שוב' : 'הפק והורד',
      exportStale,
      preview:S.preview ? (() => {
        const P = S.preview, n = (P.pages || []).length, at = i => this.setState(s => ({preview:{...s.preview, page:Math.max(0, Math.min(n - 1, i))}}));
        return {busy:!!P.busy, error:P.error || '', src:P.url ? P.url + '#page=' + (P.page + 1) + '&toolbar=0&navpanes=0&view=Fit' : '',
          stale:!!P.sig && P.sig !== this.previewSig(Math.max(S.exportRev, this.revOf()) + (S.exportDone && !exportStale ? 0 : 1)) && P.sig !== this.previewSig(Math.max(S.exportRev, this.revOf()) + 1),
          pages:(P.pages || []).map((name, i) => ({name, on:i === P.page, go:() => at(i)})),
          prev:P.page > 0 ? () => at(P.page - 1) : null, next:P.page < n - 1 ? () => at(P.page + 1) : null};
      })() : null,
      makePreview:() => S.preview && S.preview.busy ? null : notReady ? this.setState({exportError:notReady}) : this.makePreview(checkRows),
      // what the architect should know before handing the files on: said here, not printed on the submission sheets
      sheetNote:'לפני ההגשה: גיליון הפריסות נוסף לנוחות ועוד לא אומת מול דרישות ההגשה, ומסלול צנרת הגז הוא הצעה שטרם אושרה על ידי אורנים.',
      dwfHelp:'צריך DWF להגשה? פותחים באוטוקאד את קובץ ה‑'+(S.dwgOk ? 'DWG' : 'DXF')+' שהופק, ובוחרים Publish (או Export ‏← DWF).',
      // each file of the current export: where it stands, how long it took, what the check found
      exportJob:S.job ? (() => {
        const ST = {wait:['ממתין', '#A8A69C', '·'], make:['מכין את הקובץ', acc, '•'], check:['בודק את התוכן', acc, '•'], ok:['מוכן', '#2F6F4E', '✓'], fail:['נכשל', '#C2255C', '×']};
        const out = Object.fromEntries((S.outFiles || []).map(f => [f.fmt, f])), secs = ms => Math.max(0, Math.round(ms/1000)) + ' שנ׳';
        const rowsOf = S.job.files.map(f => {
          const [label, color, icon] = ST[f.state], o = out[f.fmt];
          return {fmt:f.fmt, name:f.name, kind:f.fmt === 'omer' ? 'XREF · שכבת עומר' : f.fmt.toUpperCase(), state:f.state, label, color, icon,
            time:f.t0 ? secs((f.t1 || S.now || Date.now()) - f.t0) : '', info:f.info, unchecked:!!f.unchecked, problems:f.problems || [], error:f.error,
            size:o ? (o.size > 1048576 ? (o.size/1048576).toFixed(1)+' MB' : Math.max(1, Math.round(o.size/1024))+' KB') : '',
            save:o ? () => this.saveFile(o) : null, retry:f.state === 'fail' && !S.exporting ? () => this.doExportFiles(checkRows, f.fmt) : null,
            busy:f.state === 'make' || f.state === 'check'};
        });
        const ok = rowsOf.filter(r => r.state === 'ok').length, failed = rowsOf.filter(r => r.state === 'fail').length;
        return {rows:rowsOf, zip:out.zip ? {name:out.zip.name, size:(out.zip.size/1048576).toFixed(1)+' MB', save:() => this.saveFile(out.zip)} : null,
          head:S.exporting ? 'מפיק ובודק כל קובץ, אחד אחרי השני' : failed ? ok + ' מתוך ' + rowsOf.length + ' קבצים הופקו ונבדקו · ' + failed + ' נכשלו' : 'כל ' + rowsOf.length + ' הקבצים הופקו ונבדקו',
          headColor:S.exporting ? '#1A1A17' : failed ? '#C2255C' : '#2F6F4E'};
      })() : null,
      exportSaved:S.outSaved && !S.exporting ? {...S.outSaved, text:'הקובץ ' + S.outSaved.name + ' הורד לתיקיית ההורדות'} : null,
      exportDone:S.exportDone, exportError:S.exportError || (S.askProject && noProject.length ? 'לפני ההפקה יש להשלים: ' + noProject.map(([, t]) => t).join(', ') : ''),
      projectFields:sample ? null : [['name', 'שם הפרויקט', ''], ['address', 'כתובת הפרויקט', 'רחוב, עיר']].map(([k, label, ph]) => ({k, label, ph, value:project[k], bad:S.askProject && !project[k].trim(), set:e => this.setProject(k, e.target.value)})),
      doExport:() => S.exporting || (notReady ? this.setState({exportError:notReady}) : exportWhy ? this.setState({exportError:exportWhy}) : noProject.length ? this.setState({askProject:true, exportError:''}, () => { const el = document.querySelector('[data-project=' + noProject[0][0] + ']'); if(el) el.focus(); }) : this.doExportFiles(checkRows)),

      // billing
      billing:S.billing, invoices:(S.invoices || []).map(v => ({...v, stateStyle:'font-size:12px;font-weight:500;color:'+(v.state === 'שולם' ? '#2F6F4E' : '#6B6A63')})),

      // settings
      // What the system checks, element by element: what happens when a rule is broken, and where the rule comes from. Read-only:
      // these are the Home Front Command's and Oranim's numbers, not preferences (src/app/rules.js RULES, SOURCE).
      // [name, rule, what happens, source]
      standards:[
        ['vent_in', 'כניסת אוויר 4״', [
          ['גובה', 'מרכז 150–250 ס״מ מפני הריצוף', 'block', SOURCE.height],
          ['מרחק מקיר ניצב', '40–100 ס״מ', 'block', SOURCE.corner],
          ['מול שחרור האוויר', 'קיר נפרד, 2 מ׳ לפחות ביניהם, ומ‑12 מ״ר באלכסון. לא כניסה בקיר פנימי עם שחרור בקיר חיצוני', 'block', SOURCE.inout]]],
        ['vent_out', 'שחרור אוויר 4״', [
          ['גובה', 'מרכז 190 ס״מ לפחות מפני הריצוף', 'block', SOURCE.height],
          ['מרחק מקיר ניצב', '25–100 ס״מ', 'block', SOURCE.corner]]],
        ['omer', 'התקן עומר', [
          ['מתי נדרש', 'במזגן עילי, ובמיני מרכזי עם מזגן עילי בממ״ד. לא נדרש במיני מרכזי בלבד', 'block', OREN],
          ['גובה הצינור', RULES.omerDrop+' ס״מ מתחתית התקרה או ההנמכה. בממ״ק ובממ״מ 45. אפשר לשנות לכל עומר בין '+RULES.omerDrops.join(' ל‑')+' ס״מ', 'auto', OREN],
          ['תחתית ההתקן', RULES.omerFloor+' ס״מ לפחות מהרצפה. התחתית נמצאת '+RULES.omerFoot+' ס״מ מתחת לציר הצינור', 'warn', SOURCE.low],
          ['מקום לגוף המזגן', 'כ‑'+(RULES.omerUnit + RULES.omerBefore)+' ס״מ לאורך הקיר, מימין לצינור במבט מתוך הממ״ד', 'warn', SOURCE.body],
          ['צינור מאחורי המזגן', 'רכיב אחר לא עובר מאחורי גוף המזגן, אלא אם הוא נמוך מספיק כדי לעבור מתחתיו', 'block', SOURCE.body],
          ['מרחק מקיר ניצב', '25 ס״מ לציר הצינור לפי האוגדן. 20–24 ס״מ: אזהרה (תקנה 214(א)(5)). פחות מ‑20: חוסם', 'block', SOURCE.corner],
          ['מרחק מדלת', '25 ס״מ', 'warn', SOURCE.opening],
          ['סוג הקיר', 'קיר פנימי. בקיר חוץ מותר רק דגם SA-3', 'warn', SOURCE.inner]]],
        ['ac8', '2 צינורות 8״', [
          ['מרחק בין הצינורות', '60 ס״מ בין המרכזים', 'auto', SOURCE.between],
          ['מרחק מקיר ניצב', '25 ס״מ לפחות', 'block', SOURCE.corner],
          ['סוג הקיר', 'קיר פנימי בלבד', 'block', SOURCE.inner]]],
        ['cable', 'מעבר כבילה', [
          ['גובה', 'מרכז 220 ס״מ מפני הריצוף, או נמוך יותר לפי התקרה', 'auto', SOURCE.height],
          ['מרחק מקיר ניצב', '25 ס״מ לפחות', 'block', SOURCE.corner],
          ['סוג הקיר', 'קיר פנימי בלבד', 'block', SOURCE.inner]]],
        ['sprinkler', 'מעבר ספרינקלר', [
          ['מתי נדרש', 'לפי התשובה בשאלון. אפשר לשנות במסך התכנון', 'block', ''],
          ['סוג הקיר', 'קיר פנימי בלבד', 'block', SOURCE.sprinkler],
          ['גובה המעבר', 'מרכז '+RULES.ceilingGap+' ס״מ מתחתית תקרת הבטון, כמקובל בתוכניות אדריכלים', 'auto', ''],
          ['מיקום', 'להמחשה בלבד, לתיאום עם יועץ הבטיחות', 'warn', SOURCE.sprinkler]]],
        ['acpass', 'מעבר צנרת מזגן חרושתי · לא חובה', [
          ['גובה', 'מרכז '+RULES.ceilingGap+' ס״מ מתחתית תקרת הבטון, המרחק המזערי', 'auto', SOURCE.height],
          ['מרחק מקיר ניצב', '25 ס״מ לפחות', 'block', SOURCE.corner]]],
        [null, 'כל הרכיבים', [
          ['רכיבי חובה', 'כניסת אוויר, שחרור אוויר ומעבר כבילה בכל ממ״ד. מיזוג לפי השיטה שנבחרה', 'block', SOURCE.missing],
          ['מרחק בין רכיבים', '40 ס״מ בין המרכזים', 'block', SOURCE.between],
          ['מרחק מהתקרה', 'המרכז 25 ס״מ לפחות מתחתית תקרת הבטון', 'auto', SOURCE.height],
          ['מרחק מפתחים', '25 ס״מ מדלת ומכיס חלון, 35 ס״מ מפתח חלון, לצד הפתח ומעליו', 'block', SOURCE.opening],
          ['מעל דלת הממ״ד', 'אין צינור אוורור מעל הדלת', 'block', SOURCE.overdoor],
          ['מאחורי דלת פתוחה', 'רכיב שהדלת הפתוחה מכסה מסומן', 'warn', SOURCE.leaf]]],
        [null, 'ממ״ק וממ״מ', [
          ['צינורות אוויר', 'כניסה 190 ס״מ ושחרור 215 ס״מ לפחות מהרצפה. מקיר ניצב: כניסה 45–150, שחרור 35–135', 'block', SHARED],
          ['קוטר צינורות האוויר', '4״ או 8״ לפי מערכת הסינון, לבחירה בכל מרחב. התקנות מציינות 8״: ב‑4״ מוצגת הערה', 'warn', SHARED],
          ['כמות', 'כניסה לכל 40 מ״ר ושחרור לכל 20 מ״ר, לפי האוגדן. בממ״מ תקנה 253א מציינת גם כניסה לכל 20 מ״ר: מוצגת הערה', 'block', SHARED],
          ['מרחק בין רכיבים', '60 ס״מ בין המרכזים, ו‑35 ס״מ מהתקרה', 'block', SHARED]]],
        [null, 'מה עוד לא נבדק', [
          ['קיר חוץ לפי קו החזית', 'קיר מקביל לחזית במרחק של פחות מ‑3 מ׳ נחשב קיר חוץ. קו החזית אינו נקרא מהשרטוט', 'none', 'מפרט לאישור והתקנת מוצרי מיגון 7/2023, סעיף 5'],
          ['שסתומי שחרור והערת ת״י 4570', 'סימון השסתומים וגודלם אינו חלק מהשרטוט שהמערכת מפיקה', 'none', SOURCE.inner.split(' · ')[0]+', סעיף 6.3'],
          ['מרחב מוגן עם חדר רטוב', 'בכל סוג מרחב: מעברי מים וניקוז, וצינור האוורור של החדר הרטוב (חובה בממ״ד). בממ״ד: צינורות האוויר רק בעיקר המרחב. בממ״מ: חלון בחדר הרטוב רק בנוסף לחלון בעיקר המרחב. מוצג "לא נבדק" בכל מרחב רטוב', 'none', SOURCE.wet]]],
      ].map(([t, label, rows]) => ({t, color:t && meta(t).color, label, rows:rows.map(([name, text, kind, source]) => ({name, text, kind, source}))})),
      productApproval:'אישורי מוצרי עומר בתוקף עד 27.01.2027 · '+SOURCE.product,
      layerPrefix:{value:S.settings.layerPrefix, bad:!/^[A-Za-z0-9_-]{1,16}$/.test(S.settings.layerPrefix),
        set:v0 => { const v = v0.trim(); if(/^[A-Za-z0-9_-]{1,16}$/.test(v)) try { localStorage.setItem('omer-layer-prefix', v); } catch(e) {} this.setState(s => ({settings:{...s.settings, layerPrefix:v}})); }}
    };
  }

  render(){
    return <Layout v={this.renderVals()} />;
  }
}
