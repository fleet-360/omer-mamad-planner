import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { db, dbKind } from './db.js';
import { hashPassword, verifyPassword, issueToken } from './auth.js';
import { PLANS, quote } from './plans.js';
import { paymentProvider } from './services/payments/index.js';
import { sendEmail, notifyOffice } from './services/email/index.js';
import zlib from 'node:zlib';
import { dxfToDwg, dwgToDxf, dwgAvailable } from './services/dwg.js';
import { useBlob, startUpload, blobUploadToken, readStored, removeDrawing, saveLocal, inspectDrawing, kindOf, isStoredName, isLocalName } from './services/drawings.js';
import { detectRooms, exportDxf, readPicture } from './services/detect.js';
import { cleanPlan } from './services/plan.js';
import { cleanPlacement } from './services/placement.js';

export const router = express.Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, error, status = 400) => res.status(status).json({ error });
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
const publicUser = (u) => ({ id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, office: u.office, plan: u.plan });

// ponytail: count+1 can collide under concurrent checkouts (PK rejects the 2nd); switch to a DB sequence if volume grows.
async function nextOrderId() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const n = (await db.countIdPrefix('orders', `OM-${ymd}-`)) + 1;
  return `OM-${ymd}-${String(n).padStart(4, '0')}`;
}

// ------------------------------------------------------------------ dxf (local dev)
// On Vercel /api/dxf is the Python function api/dxf.py; locally the same script runs through stdin/stdout.
if (!process.env.VERCEL) {
  router.post('/dxf', (req, res) => {
    const py = spawn(process.env.PYTHON || 'python', ['api/dxf.py']);
    const out = [], err = [];
    py.stdout.on('data', (b) => out.push(b));
    py.stderr.on('data', (b) => err.push(b));
    py.on('error', (e) => res.headersSent || bad(res, 'python not available: ' + e.message, 500));
    py.on('close', (code) => {
      if (res.headersSent) return;
      if (code) return bad(res, Buffer.concat(err).toString().trim().split('\n').pop());
      const file = Buffer.concat(out), pdf = file.subarray(0, 4).toString('latin1') === '%PDF';
      if (!pdf && req.body?.format === 'dwg') {
        return dxfToDwg(file).then((dwg) => res.set({ 'Content-Type': 'application/acad', 'Content-Disposition': 'attachment; filename="OMER-PLAN.dwg"' }).send(dwg),
          (e) => bad(res, e.expose ? e.message : 'ההמרה ל‑DWG נכשלה', e.status || 500));
      }
      res.set({ 'Content-Type': pdf ? 'application/pdf' : 'application/dxf', 'Content-Disposition': `attachment; filename="OMER-PLAN.${pdf ? 'pdf' : 'dxf'}"` }).send(file);
    });
    py.stdin.end(JSON.stringify(req.body || {}));
  });
}

// ------------------------------------------------------------------ health
router.get('/health', (_req, res) => {
  res.json({ ok: true, dwg: dwgAvailable(), db: dbKind, files: useBlob ? 'blob' : 'local', payments: config.payments.provider, email: config.email.provider, demo: config.authDemo });
});

// ------------------------------------------------------------------ auth
router.post('/auth/signup', wrap(async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase();
  if (!isEmail(email)) return bad(res, 'כתובת דוא״ל לא תקינה');
  if (!config.authDemo && String(b.password || '').length < 8) return bad(res, 'סיסמה — לפחות 8 תווים');
  let user = await db.find('users', { email });
  if (user && !config.authDemo) return bad(res, 'קיים כבר חשבון עם הדוא״ל הזה', 409);
  const profile = {
    email, firstName: b.firstName || '', lastName: b.lastName || '', office: b.office || '', phone: b.phone || '',
    officeEmail: b.officeEmail || '', officeAddress: b.officeAddress || '',
    buildTypes: b.buildTypes || [], projectType: b.projectType || '', field: b.field || '',
  };
  user = user ? await db.update('users', user.id, profile) : await db.insert('users', { ...profile, password: hashPassword(b.password || crypto.randomUUID()) });
  res.json({ token: issueToken(user), user: publicUser(user) });
}));

router.post('/auth/login', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  let user = await db.find('users', { email });
  if (!user && config.authDemo && isEmail(email)) user = await db.insert('users', { email, password: hashPassword(password), demo: true });
  if (!user || (!config.authDemo && !verifyPassword(password, user.password))) return bad(res, 'דוא״ל או סיסמה שגויים', 401);
  res.json({ token: issueToken(user), user: publicUser(user) });
}));

// ------------------------------------------------------------------ payments
router.get('/plans', (_req, res) => res.json({ plans: PLANS.map((p, i) => ({ ...p, ...quote(i), plan: undefined })) }));

router.post('/payments/checkout', wrap(async (req, res) => {
  const { plan: planIndex, method, customer = {} } = req.body || {};
  const q = quote(Number(planIndex));
  if (!q) return bad(res, 'חבילה לא קיימת');
  const provider = paymentProvider();
  if (q.total === null && provider.name !== 'mock') return bad(res, 'המחיר לחבילה זו טרם הוגדר');

  const order = await db.insert('orders', {
    id: await nextOrderId(), userId: req.user?.sub || null, plan: q.plan.key, planName: q.plan.name, method: method || 'card',
    net: q.net, vat: q.vat, total: q.total ?? 0, currency: 'ILS', status: 'pending', provider: provider.name,
    customer: { firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone, office: customer.office },
  });

  const paid = async () => {
    await db.update('orders', order.id, { status: 'paid', paidAt: new Date().toISOString() });
    const mail = { ...order, orderId: order.id, firstName: customer.firstName };
    if (q.plan.key === 'trial') await sendEmail('welcome', customer.email, { firstName: customer.firstName, planName: q.plan.name });
    else await sendEmail('receipt', customer.email, mail);
    await notifyOffice('officeNewPayment', mail);
  };

  // trial: no charge at all
  if (q.plan.key === 'trial') { await paid(); return res.json({ orderId: order.id, status: 'paid' }); }

  const r = await provider.createPayment({
    order,
    customer,
    successUrl: `${config.appUrl}/?payment=success&order=${order.id}#/signup`,
    cancelUrl: `${config.appUrl}/?payment=cancel&order=${order.id}#/signup`,
    notifyUrl: `${config.apiPublicUrl}/api/payments/webhook/${provider.name}`,
  });
  await db.update('orders', order.id, { providerRef: r.providerRef || null });
  if (r.status === 'paid') { await paid(); return res.json({ orderId: order.id, status: 'paid' }); }
  res.json({ orderId: order.id, status: 'pending', redirectUrl: r.redirectUrl });
}));

// provider -> server notification (source of truth for live payments)
router.post('/payments/webhook/:provider', express.urlencoded({ extended: true }), wrap(async (req, res) => {
  const provider = paymentProvider(req.params.provider);
  const r = await provider.verifyWebhook(req);
  const order = r.orderId && (await db.find('orders', { id: String(r.orderId) }));
  if (!order) return bad(res, 'order not found', 404);
  if (order.status !== 'paid') {
    await db.update('orders', order.id, { status: r.paid ? 'paid' : 'failed', providerRef: r.providerRef, paidAt: r.paid ? new Date().toISOString() : null });
    if (r.paid) {
      const mail = { ...order, orderId: order.id, firstName: order.customer?.firstName };
      await sendEmail('receipt', order.customer?.email, mail);
      await notifyOffice('officeNewPayment', mail);
    }
  }
  res.json({ ok: true });
}));

router.get('/payments/orders/:id', wrap(async (req, res) => {
  const o = await db.find('orders', { id: req.params.id });
  if (!o) return bad(res, 'not found', 404);
  res.json({ id: o.id, status: o.status, planName: o.planName, total: o.total });
}));

// ------------------------------------------------------------------ drawings (DWG, DXF, vector PDF)
// 1) validate name/size and tell the browser how to upload (Vercel Blob, or local PUT)
router.post('/uploads/drawing/start', wrap(async (req, res) => {
  const { name, size } = req.body || {};
  const kind = kindOf(name);
  if (!kind) return bad(res, 'ניתן להעלות קובץ DWG, DXF או PDF');
  if (Number(size) > config.maxUploadMb * 1024 * 1024) return bad(res, `הקובץ גדול מ‑${config.maxUploadMb}MB`);
  res.json(startUpload(kind));
}));

if (useBlob) {
  // Vercel Blob: short-lived client token, then the browser uploads straight to the private store
  router.post('/uploads/blob', wrap(async (req, res) => res.json(await blobUploadToken(req))));
} else {
  // local mode: the "storage" the browser PUTs to
  router.put('/uploads/local/:file', express.raw({ type: () => true, limit: `${config.maxUploadMb}mb` }), (req, res) => {
    if (!isLocalName(req.params.file)) return bad(res, 'bad name');
    saveLocal(req.params.file, req.body);
    res.json({ ok: true });
  });
}

// 2) after the upload: check it's a real DWG / DXF / PDF and register it
router.post('/uploads/drawing', wrap(async (req, res) => {
  const { path: stored, name } = req.body || {};
  if (!isStoredName(stored)) return bad(res, 'לא נבחר קובץ');
  const file = await readStored(stored);
  if (!file) return bad(res, 'לא נבחר קובץ');
  const kind = kindOf(stored), info = inspectDrawing(file.head, kind);
  if (!info.ok) {
    await removeDrawing(stored);
    return bad(res, `הקובץ אינו קובץ ${kind.toUpperCase()} תקין`);
  }
  const row = await db.insert('uploads', {
    userId: req.user?.sub || null, originalName: String(name || stored),
    storedAs: stored, size: file.size, kind, dwg: info.code, version: info.version,
  });
  res.json({ id: row.id, name: row.originalName, size: row.size, version: info.version });
}));

// 3) find the ממ״ד rooms in it (5-80 seconds). The result is kept with the drawing, so asking again is free
const ownUpload = async (req) => {
  const row = await db.find('uploads', { id: String(req.params.id) });
  return row && (!row.userId || row.userId === req.user?.sub) ? row : null;
};
const DETECT_MS = 300_000;
router.post('/uploads/:id/detect', wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  const scale = req.body?.scale === undefined ? row.detected?.scale ?? 1 : Number(req.body.scale);
  if (!(scale >= 0.01 && scale <= 100)) return bad(res, 'קנה המידה לא תקין');
  // a PDF: the page the architect chose (from 0); otherwise the one already found
  const page = Number.isInteger(req.body?.page) && req.body.page >= 0 && req.body.page < 1000 ? req.body.page : row.detected?.page ?? undefined;
  if (row.detected?.scale === scale && (page === undefined || row.detected.page === page)) return res.json({ status: 'done', ...row.detected });
  if (Date.now() - (row.detectingSince || 0) < DETECT_MS) return res.status(202).json({ status: 'running' });
  await db.update('uploads', row.id, { detectingSince: Date.now() });
  try {
    const detected = await detectRooms(row.storedAs, scale, page);
    await db.update('uploads', row.id, { detected, plan: null, placement: null, detectingSince: 0 }); // another scale: what was approved no longer holds
    res.json({ status: 'done', ...detected });
  } catch (e) {
    await db.update('uploads', row.id, { detectingSince: 0 });
    throw e;
  }
}));
// the user's drawings whose rooms are approved, newest first, one per file name: they open on the drawing screen at once
router.get('/uploads', wrap(async (req, res) => {
  const mine = (await db.list('uploads')).filter((r) => r.plan?.done && (!r.userId || r.userId === req.user?.sub));
  const seen = new Set(), plans = [];
  for (const r of mine.sort((a, b) => String(b.plan.savedAt || '').localeCompare(String(a.plan.savedAt || '')))) {
    if (seen.has(r.originalName) || plans.length >= 20) continue;
    seen.add(r.originalName);
    plans.push({ id: r.id, name: r.originalName, rooms: r.plan.rooms.filter((x) => x.status === 'ok').length });
  }
  res.json({ plans });
}));
router.get('/uploads/:id', wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  res.json({ id: row.id, name: row.originalName, detected: row.detected || null, plan: row.plan || null, placement: row.placement || null });
}));
// 4) what the architect approved, corrected, rejected or marked by hand (src/screens/Rooms.jsx)
router.put('/uploads/:id/plan', wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  if (!row.detected) return bad(res, 'השרטוט עוד לא נבדק', 409);
  const plan = cleanPlan(req.body, row.detected.scale);
  if (!plan) return bad(res, 'נתוני הממ״דים לא תקינים');
  // the rooms are being changed: what was placed on the old ones no longer holds
  await db.update('uploads', row.id, { plan, ...(plan.done ? {} : { placement: null }) });
  res.json({ plan });
}));
// 5) what was placed in the approved rooms (src/app/scene.js), and the drawing with it as DXF
router.put('/uploads/:id/placement', wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  if (!row.plan?.done) return bad(res, 'קודם צריך לאשר את הממ״דים בתוכנית', 409);
  const placement = cleanPlacement(req.body || {}, row.plan);
  if (!placement) return bad(res, 'נתוני ההצבה לא תקינים');
  await db.update('uploads', row.id, { placement });
  res.json({ ok: true });
}));
router.post('/uploads/:id/dxf', wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  if (!row.plan?.done) return bad(res, 'קודם צריך לאשר את הממ״דים בתוכנית', 409);
  const elements = req.body?.elements, pdf = req.body?.format === 'pdf', only = req.body?.only === 'omer';
  if (!Array.isArray(elements) || !elements.length || elements.length > 500) return bad(res, 'נתוני ההצבה לא תקינים');
  const sheet = req.body?.sheet && typeof req.body.sheet === 'object' ? req.body.sheet : {};
  // a DXF/DWG gets print sheets from the same sheet data (api/cadsheets.py); only = the OMER layers alone, for an XREF
  // the office's layer prefix (settings): checked here too, Python takes nothing else
  const layers = typeof req.body?.layers === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(req.body.layers) ? { layers: req.body.layers } : {};
  const out = await exportDxf(row.storedAs, row.detected.scale, { items: elements, format: pdf ? 'pdf' : 'dxf', sheet, ...(only ? { only: 'omer' } : {}), ...layers }, row.detected.page);
  if (req.body?.format === 'dwg') {
    return res.set({ 'Content-Type': 'application/acad', 'Content-Disposition': 'attachment; filename="OMER-PLAN.dwg"' }).send(await dxfToDwg(out));
  }
  if (pdf) return res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="OMER-PLAN.pdf"' }).send(out);
  res.set({ 'Content-Type': 'application/dxf', 'Content-Encoding': 'gzip', 'Content-Disposition': 'attachment; filename="OMER-PLAN.dxf"' }).send(out);
}));
router.get('/uploads/:id/plan.png', wrap(async (req, res) => {
  const row = await ownUpload(req);
  const png = row?.detected && await readPicture(row.detected.picture);
  if (!png) return bad(res, 'not found', 404);
  res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600' }).send(png);
}));

// ------------------------------------------------------------------ projects (wizard)
router.post('/projects', wrap(async (req, res) => {
  const b = req.body || {};
  const f = b.fields || {};
  const project = await db.insert('projects', {
    userId: req.user?.sub || null, mode: b.mode, fields: f, answers: b.answers || {}, contacts: b.contacts,
    approvedFile: !!b.approvedFile, drawingId: b.drawingId || null, drawingIds: Array.isArray(b.drawingIds) ? b.drawingIds.slice(0, 50) : [], drawingName: b.drawingName || null, status: 'submitted',
  });
  const mail = { projectName: f.projName, address: f.projAddr, drawingName: b.drawingName, projectId: project.id };
  const owner = req.user?.email || f.devEmail;
  if (owner) await sendEmail('projectSubmitted', owner, mail);
  await notifyOffice('officeNewProject', mail);
  res.json({ id: project.id, status: project.status });
}));

// ------------------------------------------------------------------ review notes
// One note per (wizard step, question): id = "step|question". Saved by the client 2 s after typing stops.
const reviewOk = (req) => !config.reviewKey || (req.get('x-review-key') || req.query.key) === config.reviewKey;
const noteId = (step, target) => `${step}|${target}`;
const NOTE_FIELDS = ['step', 'stepTitle', 'stepPos', 'target', 'question', 'pos', 'text', 'answers'];

router.get('/notes', wrap(async (req, res) => {
  if (!reviewOk(req)) return bad(res, 'מפתח סקירה שגוי', 403);
  res.json({ notes: await db.list('notes') });
}));

router.put('/notes', wrap(async (req, res) => {
  if (!reviewOk(req)) return bad(res, 'מפתח סקירה שגוי', 403);
  const b = req.body || {};
  if (!b.step || !b.target) return bad(res, 'step / target missing');
  const doc = Object.fromEntries(NOTE_FIELDS.map((k) => [k, b[k] ?? null]));
  doc.text = String(doc.text || '').slice(0, 5000);
  const id = noteId(b.step, b.target);
  const row = (await db.find('notes', { id })) ? await db.update('notes', id, doc) : await db.insert('notes', { id, status: 'open', ...doc });
  res.json({ id: row.id, updatedAt: row.updatedAt || row.createdAt });
}));

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
router.get('/notes/export.csv', wrap(async (req, res) => {
  if (!reviewOk(req)) return bad(res, 'מפתח סקירה שגוי', 403);
  const notes = (await db.list('notes')).filter((n) => String(n.text || '').trim())
    .sort((a, b) => (a.stepPos ?? 99) - (b.stepPos ?? 99) || (a.pos ?? 999) - (b.pos ?? 999));
  const head = ['שלב', 'שאלה', 'הערה', 'סטטוס', 'סוג פרויקט', 'סוג בנייה', 'עודכן', 'מזהה'];
  const lines = notes.map((n) => [n.stepTitle || n.step, n.question || n.target, n.text, n.status,
    n.answers?.ptype, (n.answers?.builds || []).join(' + '), n.updatedAt || n.createdAt, n.id].map(csvCell).join(','));
  // BOM: Excel opens UTF-8 (Hebrew) correctly only with it
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="omer-review-notes.csv"' })
    .send('\uFEFF' + [head.map(csvCell).join(','), ...lines].join('\r\n'));
}));

// ------------------------------------------------------------------ exports
// A DWG the export made, read back as DXF (gzipped), so the browser can check what it really holds (src/app/verify.js).
// Only where ODA is installed, as the DWG export itself.
router.post('/exports/read-dwg', express.raw({ type: () => true, limit: '80mb' }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 16 || req.body.subarray(0, 4).toString('latin1') !== 'AC10') return bad(res, 'זה אינו קובץ DWG');
  const dxf = await dwgToDxf(req.body);
  res.set({ 'Content-Type': 'application/dxf', 'Content-Encoding': 'gzip' }).send(zlib.gzipSync(dxf));
}));
router.post('/exports', wrap(async (req, res) => {
  // The DWG/PDF generation engine plugs in here (e.g. AutoCAD / ODA worker). Queued for now.
  const job = await db.insert('exports', { userId: req.user?.sub || null, drawingId: req.body?.drawingId || null, formats: req.body?.formats || [], status: 'queued' });
  res.json({ id: job.id, status: job.status });
}));

// ------------------------------------------------------------------ billing
const DEMO_INVOICES = [
  { id: 'INV-2609-11', desc: 'חבילת מקצועי · ספטמבר 2026', sum: '—', state: 'שולם' },
  { id: 'INV-2608-08', desc: 'חבילת מקצועי · אוגוסט 2026', sum: '—', state: 'שולם' },
  { id: 'INV-2607-04', desc: 'חבילת בסיס · יולי 2026', sum: '—', state: 'שולם' },
  { id: 'INV-2606-02', desc: 'שדרוג חבילה · יוני 2026', sum: '—', state: 'זוכה' },
];

router.get('/billing/invoices', wrap(async (req, res) => {
  const mine = req.user ? (await db.list('orders', { userId: req.user.sub, status: 'paid' })).filter((o) => o.total > 0) : [];
  if (!mine.length) return res.json({ invoices: DEMO_INVOICES, demo: true });
  res.json({
    invoices: mine.reverse().map((o) => ({
      id: o.id, desc: `חבילת ${o.planName} · ${new Date(o.paidAt || o.createdAt).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}`,
      sum: `${Number(o.total).toLocaleString('he-IL')} ₪`, state: 'שולם',
    })),
  });
}));
