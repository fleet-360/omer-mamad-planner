import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { db } from './db.js';
import { hashPassword, verifyPassword, issueToken, requireUser, revoke, newCode, scramble } from './auth.js';
import { weakPassword } from '../src/app/password.js';
import { childEnv } from './services/env.js';
import { PLANS, quote } from './plans.js';
import { paymentProvider } from './services/payments/index.js';
import { sendEmail, notifyOffice } from './services/email/index.js';
import zlib from 'node:zlib';
import { dxfToDwg, dwgToDxf, dwgAvailable } from './services/dwg.js';
import { useBlob, startUpload, blobUploadToken, readStored, removeDrawing, saveLocal, inspectDrawing, kindOf, isLocalName, ownsStored } from './services/drawings.js';
import { detectRooms, paperOf, exportDxf, readPicture, removePicture } from './services/detect.js';
import { cleanPlan } from './services/plan.js';
import { cleanPlacement } from './services/placement.js';

export const router = express.Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, error, status = 400) => res.status(status).json({ error });
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
const publicUser = (u) => ({ id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, office: u.office, plan: u.plan, ...(u.guest ? { guest: true } : {}) });

/** Refuses a body with a text longer than `max` anywhere in it: no field on a screen holds that much. */
const short = (max) => (req, res, next) => {
  const long = (x, depth) => (typeof x === 'string' ? x.length > max : x && typeof x === 'object' ? depth > 6 || Object.entries(x).length > 500 || Object.entries(x).some(([k, y]) => k.length > 200 || long(y, depth + 1)) : false);
  return long(req.body, 0) ? bad(res, 'הטקסט ארוך מדי') : next();
};
router.use(['/auth', '/payments/checkout', '/exports'], short(254));
router.use(['/projects', '/notes'], short(5000));

// ponytail: count+1 can collide under concurrent checkouts (PK rejects the 2nd); switch to a DB sequence if volume grows.
async function nextOrderId() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const n = (await db.countIdPrefix('orders', `OM-${ymd}-`)) + 1;
  return `OM-${ymd}-${String(n).padStart(4, '0')}`;
}

// ------------------------------------------------------------------ dxf of the sample plan
// On Vercel the Python function api/dxf.py makes it, called with a signed request; locally the same script runs through stdin/stdout.
async function sampleDxf(body) {
  if (process.env.VERCEL) {
    const exp = Date.now() + 110_000, bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    const r = await fetch(`https://${process.env.VERCEL_URL}/api/dxf`, {
      method: 'POST', body, signal: AbortSignal.timeout(110_000),
      headers: { 'Content-Type': 'application/json', 'x-omer-sign': `${exp}.${scramble(`dxf|${exp}|${body}`)}`, ...(bypass ? { 'x-vercel-protection-bypass': bypass } : {}) },
    });
    if (!r.ok) throw new Error('api/dxf answered ' + r.status);
    return Buffer.from(await r.arrayBuffer()); // fetch has already unpacked the gzip
  }
  return new Promise((resolve, reject) => {
    const py = spawn(process.env.PYTHON || 'python', ['api/dxf.py'], { timeout: 110_000, env: childEnv() });
    const out = [], err = [];
    py.stdout.on('data', (b) => out.push(b));
    py.stderr.on('data', (b) => err.push(b));
    py.on('error', reject);
    py.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(Buffer.concat(err).toString().trim().split('\n').pop()))));
    py.stdin.on('error', () => {}); // stopped before it read everything: 'close' tells
    py.stdin.end(body);
  });
}
router.post('/sample/dxf', requireUser, wrap(async (req, res) => {
  if (await tooMany(res, perHour(req, 'make', 300))) return undefined;
  const file = await sampleDxf(JSON.stringify(req.body || {})).catch((e) => { console.error('[dxf]', e.message); return null; });
  if (!file) return bad(res, 'ההפקה נכשלה');
  const pdf = file.subarray(0, 4).toString('latin1') === '%PDF';
  const [type, ext, data] = pdf ? ['application/pdf', 'pdf', file] : req.body?.format === 'dwg' ? ['application/acad', 'dwg', await dxfToDwg(file)] : ['application/dxf', 'dxf', file];
  return res.set({ 'Content-Type': type, 'Content-Disposition': `attachment; filename="OMER-PLAN.${ext}"` }).send(data);
}));

// ------------------------------------------------------------------ health
router.get('/health', (_req, res) => {
  res.json({ ok: true, dwg: dwgAvailable() }); // what the server runs on is for its log, not for visitors
});

// ------------------------------------------------------------------ auth
const MIN = 60_000, live = config.env === 'production' || !!process.env.VERCEL;
// Vercel sets x-real-ip itself; anywhere else the header could be made up
const ipOf = (req) => (process.env.VERCEL && req.get('x-real-ip')) || req.socket.remoteAddress || '';
/** Refuses when one of the keys was tried too often: [[key, most, window in ms], ...]. Counted before the password is looked at. */
async function tooMany(res, keys) {
  const n = await Promise.all(keys.map(([k, , ms]) => db.hit(scramble(k), ms)));
  if (n.every((x, i) => x <= keys[i][1])) return false;
  bad(res, 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד כמה דקות', 429);
  return true;
}
/** Reading and making drawings costs minutes of computing: a ceiling no office reaches by working. */
const perHour = (req, what, most) => [[`${what}|${req.user.sub}`, most, 60 * MIN]];
const loginKeys = (req, email) => [[`in|${email}|${ipOf(req)}`, 8, 15 * MIN], [`in|${email}`, 50, 15 * MIN], [`in-ip|${ipOf(req)}`, 60, 15 * MIN]];

const mailless = config.email.provider === 'console';
/** false = already answered: no way to send mail here, or too many codes were asked for this address. The same for an address with no account. */
async function mayMail(res, email) {
  if (live && mailless) { bad(res, 'שליחת הדוא״ל עוד לא הוגדרה, ולכן אי אפשר לפתוח חשבון', 503); return false; }
  return !await tooMany(res, [[`code|${email}`, 5, 60 * MIN]]);
}
/** An address becomes an account only when its owner reads the code sent to it. */
async function askCode(res, user) {
  const code = newCode();
  await db.update('users', user.id, { code: { hash: scramble(`${user.id}|${code}`), exp: Date.now() + 15 * MIN } });
  const sent = await sendEmail('verifyCode', user.email, { code });
  if (sent.error) return bad(res, 'שליחת הקוד נכשלה. אפשר לנסות שוב', 502);
  return res.json({ verify: true, ...(mailless ? { devCode: code } : {}) }); // devCode: a development computer, where no mail goes out
}

router.post('/auth/signup', wrap(async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase();
  if (!isEmail(email)) return bad(res, 'כתובת דוא״ל לא תקינה');
  const weak = !config.authDemo && weakPassword(b.password, email);
  if (weak) return bad(res, weak);
  if (!config.authDemo && await tooMany(res, [[`up|${ipOf(req)}`, 20, 60 * MIN]])) return undefined;
  let user = await db.find('users', { email });
  const profile = { email, buildTypes: Array.isArray(b.buildTypes) ? b.buildTypes.map(String) : [],
    ...Object.fromEntries(['firstName', 'lastName', 'office', 'phone', 'officeEmail', 'officeAddress', 'projectType', 'field'].map((k) => [k, String(b[k] || '')])) };
  if (!config.authDemo) {
    if (!await mayMail(res, email)) return undefined;
    const password = hashPassword(b.password);
    if (user?.verified) { // the answer is the one everybody gets; the owner reads in the mail that there is an account
      const sent = await sendEmail('accountExists', email);
      return sent.error ? bad(res, 'שליחת הקוד נכשלה. אפשר לנסות שוב', 502) : res.json({ verify: true });
    }
    // kept aside until the code is given: an account that already holds something does not change before that
    const pending = { ...profile, password };
    user = user ? await db.update('users', user.id, { pending }) : await db.insert('users', { email, verified: false, pending });
    return askCode(res, user);
  }
  user = user ? await db.update('users', user.id, profile) : await db.insert('users', { ...profile, password: hashPassword(b.password || crypto.randomUUID()) });
  return res.json({ token: issueToken(user), user: publicUser(user) });
}));

// No sign-in screen for now: a visitor gets an account of their own, with no name and no password, kept by the browser alone
router.post('/auth/guest', wrap(async (req, res) => {
  if (config.loginScreen) return bad(res, 'not found', 404);
  if (await tooMany(res, [[`guest|${ipOf(req)}`, 60, 60 * MIN]])) return undefined;
  const user = await db.insert('users', { guest: true });
  return res.json({ token: issueToken(user, 90), user: publicUser(user) });
}));

router.post('/auth/login', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const keys = loginKeys(req, email);
  if (!config.authDemo && await tooMany(res, keys)) return undefined;
  let user = await db.find('users', { email });
  if (!user && config.authDemo && isEmail(email)) user = await db.insert('users', { email, password: hashPassword(password), demo: true });
  if (!(config.authDemo && user) && !verifyPassword(password, user && (user.pending || user).password)) return bad(res, 'דוא״ל או סיסמה שגויים', 401);
  await db.unhit(scramble(keys[0][0]));
  if (!config.authDemo && (!user.verified || user.pending)) return await mayMail(res, email) ? askCode(res, user) : undefined;
  return res.json({ token: issueToken(user), user: publicUser(user) });
}));

// The password goes with the code: a code asked for by somebody else, on this address, does not open the account they prepared
router.post('/auth/verify', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase(), wrong = () => bad(res, 'הקוד שגוי או שפג תוקפו', 401);
  if (await tooMany(res, [[`in-ip|${ipOf(req)}`, 60, 15 * MIN]])) return undefined;
  const user = await db.find('users', { email });
  if (!user?.code || user.code.exp < Date.now()) return wrong();
  if (await tooMany(res, [[`try|${user.code.hash}`, 5, 15 * MIN]])) return undefined;
  if (scramble(`${user.id}|${String(req.body?.code || '').trim()}`) !== user.code.hash || !verifyPassword(String(req.body?.password || ''), (user.pending || user).password)) return wrong();
  const done = await db.update('users', user.id, { ...(user.pending || {}), pending: null, code: null, verified: true });
  return res.json({ token: issueToken(done), user: publicUser(done) });
}));

// The answer is the same, and takes as long, whether or not the address has an account
router.post('/auth/forgot', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!isEmail(email)) return bad(res, 'כתובת דוא״ל לא תקינה');
  if (await tooMany(res, [[`up|${ipOf(req)}`, 20, 60 * MIN]]) || !await mayMail(res, email)) return undefined;
  const send = async () => {
    const user = await db.find('users', { email });
    if (!user?.password) return {};
    const code = newCode();
    await db.update('users', user.id, { reset: { hash: scramble(`reset|${user.id}|${code}`), exp: Date.now() + 15 * MIN } });
    await sendEmail('resetCode', email, { code });
    return mailless ? { devCode: code } : {};
  };
  const [dev] = await Promise.all([send(), new Promise((ok) => setTimeout(ok, live ? 2500 : 300))]);
  return res.json({ ok: true, ...dev });
}));

router.post('/auth/reset', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase(), password = String(req.body?.password || '');
  if (await tooMany(res, [[`in-ip|${ipOf(req)}`, 60, 15 * MIN]])) return undefined;
  const weak = weakPassword(password, email);
  if (weak) return bad(res, weak);
  if (await tooMany(res, [[`reset|${email}`, 10, 15 * MIN]])) return undefined;
  const user = await db.find('users', { email }), given = scramble(`reset|${user?.id}|${String(req.body?.code || '').trim()}`);
  if (!user?.reset || user.reset.exp < Date.now()) return bad(res, 'הקוד שגוי או שפג תוקפו', 401);
  if (await tooMany(res, [[`try|${user.reset.hash}`, 5, 15 * MIN]])) return undefined;
  if (given !== user.reset.hash) return bad(res, 'הקוד שגוי או שפג תוקפו', 401);
  // whoever was signed in with the old password is out, on every computer
  const done = await db.update('users', user.id, { password: hashPassword(password), verified: true, reset: null, code: null, pending: null, revoked: [], validFrom: Date.now() });
  await db.unhit(scramble(loginKeys(req, email)[0][0]));
  return res.json({ token: issueToken(done), user: publicUser(done) });
}));

router.post('/auth/logout', requireUser, wrap(async (req, res) => {
  await revoke(req.user);
  res.json({ ok: true });
}));

/** The file, its picture and the row: nothing of the drawing is left. */
async function dropUpload(row) {
  await removeDrawing(row.storedAs);
  await removePicture(row.storedAs);
  await db.remove('uploads', row.id);
}

// Everything of the customer goes. Only orders that were really charged stay: the business has to keep its invoices
router.delete('/auth/account', requireUser, wrap(async (req, res) => {
  const user = await db.find('users', { id: req.user.sub });
  if (await tooMany(res, loginKeys(req, user.email))) return undefined;
  if (!verifyPassword(String(req.body?.password || ''), user.password)) return bad(res, 'הסיסמה שגויה', 401);
  const mine = { userId: user.id };
  for (const row of await db.list('uploads', mine)) await dropUpload(row);
  for (const table of ['projects', 'exports']) for (const row of await db.list(table, mine)) await db.remove(table, row.id);
  for (const o of await db.list('orders', mine)) if (o.status !== 'paid' || !(o.total > 0)) await db.remove('orders', o.id);
  await db.remove('users', user.id);
  return res.json({ ok: true });
}));

// ------------------------------------------------------------------ payments
router.get('/plans', (_req, res) => res.json({ plans: PLANS.map((p, i) => ({ ...p, ...quote(i), plan: undefined })) }));

router.post('/payments/checkout', requireUser, wrap(async (req, res) => {
  const { plan: planIndex, method } = req.body || {}, given = req.body?.customer || {};
  // the address is the account's own, proven one: the system never writes to an address that came with the request
  const customer = { ...Object.fromEntries(['firstName', 'lastName', 'phone', 'office'].map((k) => [k, String(given[k] || '').slice(0, 80)])), email: req.user.email };
  const q = quote(Number(planIndex));
  if (!q) return bad(res, 'חבילה לא קיימת');
  const provider = paymentProvider();
  if (q.total === null && provider.name !== 'mock') return bad(res, 'המחיר לחבילה זו טרם הוגדר');

  const order = await db.insert('orders', {
    id: await nextOrderId(), userId: req.user.sub, plan: q.plan.key, planName: q.plan.name, method: method || 'card',
    net: q.net, vat: q.vat, total: q.total ?? 0, currency: 'ILS', status: 'pending', provider: provider.name,
    customer,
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
  await db.update('orders', order.id, { providerRef: r.providerRef || null, providerToken: r.providerToken || null });
  if (r.status === 'paid') { await paid(); return res.json({ orderId: order.id, status: 'paid' }); }
  res.json({ orderId: order.id, status: 'pending', redirectUrl: r.redirectUrl });
}));

// provider -> server notice. Anyone can send one, so it only makes the server ask the provider itself what happened to that order
router.post('/payments/webhook/:provider', express.urlencoded({ extended: true }), wrap(async (req, res) => {
  const provider = paymentProvider();
  if (req.params.provider !== provider.name || !provider.verifyPayment) return bad(res, 'not found', 404);
  const id = provider.orderIdOf(req.body), order = typeof id === 'string' && (await db.find('orders', { id }));
  if (!order || order.provider !== provider.name) return bad(res, 'order not found', 404);
  if (order.status === 'paid') return res.json({ ok: true });
  const r = await provider.verifyPayment(order);
  if (!r.paid || !(Math.abs(r.sum - order.total) < 0.01)) { // the order stays as it was: a stranger cannot fail it either
    console.error(`[payments] notice for ${order.id} not confirmed: paid=${r.paid} sum=${r.sum} expected=${order.total}`);
    return bad(res, 'payment not confirmed', 409);
  }
  await db.update('orders', order.id, { status: 'paid', transaction: r.ref || null, paidAt: new Date().toISOString() });
  const mail = { ...order, orderId: order.id, firstName: order.customer?.firstName };
  await sendEmail('receipt', order.customer?.email, mail);
  await notifyOffice('officeNewPayment', mail);
  return res.json({ ok: true });
}));

router.get('/payments/orders/:id', requireUser, wrap(async (req, res) => {
  const o = await db.find('orders', { id: req.params.id });
  if (!o || o.userId !== req.user.sub) return bad(res, 'not found', 404);
  res.json({ id: o.id, status: o.status, planName: o.planName, total: o.total });
}));

// ------------------------------------------------------------------ drawings (DWG, DXF, vector PDF)
// 1) validate name/size and tell the browser how to upload (Vercel Blob, or local PUT)
router.post('/uploads/drawing/start', requireUser, wrap(async (req, res) => {
  const { name, size } = req.body || {};
  const kind = kindOf(name);
  if (!kind) return bad(res, 'ניתן להעלות קובץ DWG, DXF או PDF');
  if (await tooMany(res, perHour(req, 'upload', 60))) return undefined;
  if (Number(size) > config.maxUploadMb * 1024 * 1024) return bad(res, `הקובץ גדול מ‑${config.maxUploadMb}MB`);
  res.json(startUpload(kind, req.user.sub));
}));

if (useBlob) {
  // Vercel Blob: short-lived client token, then the browser uploads straight to the private store
  router.post('/uploads/blob', (req, res, next) => (req.body?.type === 'blob.generate-client-token' ? requireUser(req, res, next) : next()), wrap(async (req, res) => res.json(await blobUploadToken(req))));
} else {
  // local mode: the "storage" the browser PUTs to
  router.put('/uploads/local/:file', requireUser, express.raw({ type: () => true, limit: `${config.maxUploadMb}mb` }), (req, res) => {
    if (!isLocalName(req.params.file) || !ownsStored(req.params.file, req.user.sub)) return bad(res, 'bad name');
    saveLocal(req.params.file, req.body);
    res.json({ ok: true });
  });
}

// 2) after the upload: check it's a real DWG / DXF / PDF and register it
router.post('/uploads/drawing', requireUser, wrap(async (req, res) => {
  const { path: stored, name } = req.body || {};
  if (!ownsStored(stored, req.user.sub) || await db.find('uploads', { storedAs: stored })) return bad(res, 'לא נבחר קובץ');
  const file = await readStored(stored);
  if (!file) return bad(res, 'לא נבחר קובץ');
  const kind = kindOf(stored), info = inspectDrawing(file.head, kind);
  if (!info.ok) {
    await removeDrawing(stored).catch(() => {});
    return bad(res, `הקובץ אינו קובץ ${kind.toUpperCase()} תקין`);
  }
  const row = await db.insert('uploads', {
    userId: req.user.sub, originalName: String(name || stored).slice(0, 200),
    storedAs: stored, size: file.size, kind, dwg: info.code, version: info.version,
  });
  res.json({ id: row.id, name: row.originalName, size: row.size, version: info.version });
}));

// 3) find the ממ״ד rooms in it (5-80 seconds). The result is kept with the drawing, so asking again is free
const ownUpload = async (req) => {
  const row = await db.find('uploads', { id: String(req.params.id) });
  return row && row.userId === req.user.sub ? row : null; // a drawing without an owner (from before the sign-in was required) is nobody's
};
const DETECT_MS = 300_000;
const BORN = process.env.VERCEL ? 0 : Date.now(); // one server: what an earlier run of it was looking for ended with that run
router.post('/uploads/:id/detect', requireUser, wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  const scale = req.body?.scale === undefined ? row.detected?.scale ?? 1 : Number(req.body.scale);
  if (!(scale >= 0.01 && scale <= 100)) return bad(res, 'קנה המידה לא תקין');
  // a PDF: the page the architect chose (from 0); otherwise the one already found
  const page = Number.isInteger(req.body?.page) && req.body.page >= 0 && req.body.page < 1000 ? req.body.page : row.detected?.page ?? undefined;
  if (row.detected?.scale === scale && (page === undefined || row.detected.page === page)) return res.json({ status: 'done', ...row.detected });
  if (row.detectingSince > BORN && Date.now() - row.detectingSince < DETECT_MS) return res.status(202).json({ status: 'running' });
  if (await tooMany(res, perHour(req, 'detect', 60))) return undefined;
  await db.update('uploads', row.id, { detectingSince: Date.now() });
  try {
    const detected = await detectRooms(row.storedAs, scale, page);
    // another scale: what was approved no longer holds. No row: the customer deleted the drawing meanwhile
    if (!await db.update('uploads', row.id, { detected, plan: null, placement: null, detectingSince: 0 })) { await removePicture(row.storedAs).catch(() => {}); return bad(res, 'not found', 404); }
    res.json({ status: 'done', ...detected });
  } catch (e) {
    await db.update('uploads', row.id, { detectingSince: 0 });
    throw e;
  }
}));
// the user's drawings whose rooms are approved, newest first, one per file name: they open on the drawing screen at once
router.get('/uploads', requireUser, wrap(async (req, res) => {
  const mine = (await db.list('uploads', { userId: req.user.sub })).filter((r) => r.plan?.done);
  const project = {}; // the submitted project each drawing belongs to
  for (const p of await db.list('projects', { userId: req.user.sub })) for (const id of p.drawingIds || []) project[id] = { project: p.fields?.projName || '', addr: p.fields?.projAddr || '' };
  const seen = new Set(), plans = [];
  for (const r of mine.sort((a, b) => String(b.plan.savedAt || '').localeCompare(String(a.plan.savedAt || '')))) {
    if (seen.has(r.originalName) || plans.length >= 20) continue;
    seen.add(r.originalName);
    plans.push({ id: r.id, name: r.originalName, at: r.createdAt, rooms: r.plan.rooms.filter((x) => x.status === 'ok').length, ...project[r.id] });
  }
  res.json({ plans });
}));
router.get('/uploads/:id', requireUser, wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  const d = row.detected;
  if (d?.pages && !d.known && d.paper === undefined) { // found before its scale was kept: read once from the file
    d.paper = await paperOf(row.storedAs, d);
    await db.update('uploads', row.id, { detected: d });
  }
  res.json({ id: row.id, name: row.originalName, detected: row.detected || null, plan: row.plan || null, placement: row.placement || null });
}));
router.delete('/uploads/:id', requireUser, wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  await dropUpload(row);
  // the list shows only the last approved drawing of each name: the older ones behind it go too, or they would come up in its place
  if (row.plan?.done) for (const r of await db.list('uploads', { userId: req.user.sub })) if (r.plan?.done && r.originalName === row.originalName) await dropUpload(r);
  res.json({ ok: true });
}));
// 4) what the architect approved, corrected, rejected or marked by hand (src/screens/Rooms.jsx)
router.put('/uploads/:id/plan', requireUser, wrap(async (req, res) => {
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
router.put('/uploads/:id/placement', requireUser, wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  if (!row.plan?.done) return bad(res, 'קודם צריך לאשר את הממ״דים בתוכנית', 409);
  const placement = cleanPlacement(req.body || {}, row.plan);
  if (!placement) return bad(res, 'נתוני ההצבה לא תקינים');
  await db.update('uploads', row.id, { placement });
  res.json({ ok: true });
}));
router.post('/uploads/:id/dxf', requireUser, wrap(async (req, res) => {
  const row = await ownUpload(req);
  if (!row) return bad(res, 'not found', 404);
  if (!row.plan?.done) return bad(res, 'קודם צריך לאשר את הממ״דים בתוכנית', 409);
  const elements = req.body?.elements, pdf = req.body?.format === 'pdf', only = req.body?.only === 'omer';
  if (!Array.isArray(elements) || !elements.length || elements.length > 500) return bad(res, 'נתוני ההצבה לא תקינים');
  if (await tooMany(res, perHour(req, 'make', 300))) return undefined;
  const sheet = req.body?.sheet && typeof req.body.sheet === 'object' ? req.body.sheet : {};
  // a DXF/DWG gets print sheets from the same sheet data (api/cadsheets.py); only = the OMER layers alone, for an XREF
  // the office's layer prefix (settings): checked here too, Python takes nothing else
  const layers = typeof req.body?.layers === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(req.body.layers) ? { layers: req.body.layers } : {};
  const out = await exportDxf(row.storedAs, row.detected.scale, { items: elements, wide: row.detected.image?.w, format: pdf ? 'pdf' : 'dxf', sheet, ...(only ? { only: 'omer' } : {}), ...layers }, row.detected.page);
  if (req.body?.format === 'dwg') {
    return res.set({ 'Content-Type': 'application/acad', 'Content-Disposition': 'attachment; filename="OMER-PLAN.dwg"' }).send(await dxfToDwg(out));
  }
  if (pdf) return res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="OMER-PLAN.pdf"' }).send(out);
  res.set({ 'Content-Type': 'application/dxf', 'Content-Encoding': 'gzip', 'Content-Disposition': 'attachment; filename="OMER-PLAN.dxf"' }).send(out);
}));
router.get('/uploads/:id/plan.png', requireUser, wrap(async (req, res) => {
  const row = await ownUpload(req);
  const png = row?.detected && await readPicture(row.detected.picture);
  if (!png) return bad(res, 'not found', 404);
  res.set({ 'Content-Type': 'image/png' }).send(png);
}));

// ------------------------------------------------------------------ projects (wizard)
/** The parts of a project the browser may set, those given only. */
const projectOf = (b) => ({
  ...('mode' in b ? { mode: b.mode } : {}), ...('contacts' in b ? { contacts: b.contacts } : {}), ...('approvedFile' in b ? { approvedFile: !!b.approvedFile } : {}),
  // the sign-up form lives in the same form state on the client: a password or a card number is never kept with a project
  ...(b.fields ? { fields: Object.fromEntries(Object.entries(b.fields).filter(([k]) => !/^(su[A-Z]|card)/.test(k))) } : {}), ...(b.answers ? { answers: b.answers } : {}),
  ...(Array.isArray(b.drawingIds) ? { drawingIds: b.drawingIds.slice(0, 50), drawingId: b.drawingIds[0] || null, drawingName: b.drawingName || null } : {}),
});
router.post('/projects', requireUser, wrap(async (req, res) => {
  const b = req.body || {}, given = projectOf({ fields: {}, answers: {}, drawingIds: [], ...b }), f = given.fields;
  const project = await db.insert('projects', { userId: req.user.sub, ...given, status: 'submitted' });
  const mail = { projectName: f.projName, address: f.projAddr, drawingName: b.drawingName, projectId: project.id };
  await sendEmail('projectSubmitted', req.user.email, mail);
  await notifyOffice('officeNewProject', mail);
  res.json({ id: project.id, status: project.status });
}));
/** The customer's own projects, the newest first: their details open again for correction. */
router.get('/projects', requireUser, wrap(async (req, res) => {
  const mine = (await db.list('projects', { userId: req.user.sub })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 50);
  const names = Object.fromEntries((await db.list('uploads', { userId: req.user.sub })).map((u) => [u.id, u.originalName]));
  res.json({ projects: mine.map((p) => ({ id: p.id, at: p.createdAt, drawingName: (p.drawingIds || []).map((x) => names[x]).filter(Boolean).join(', '), mode: p.mode, fields: p.fields || {}, answers: p.answers || {}, contacts: p.contacts, approvedFile: p.approvedFile, drawingIds: p.drawingIds || [] })) });
}));
/** Details corrected, or drawings added and replaced, after it was sent: only what is given changes, and no mail goes out. */
router.put('/projects/:id', requireUser, wrap(async (req, res) => {
  const row = await db.find('projects', { id: String(req.params.id) });
  if (!row || row.userId !== req.user.sub) return bad(res, 'not found', 404);
  await db.update('projects', row.id, projectOf(req.body || {}));
  res.json({ id: row.id });
}));
/** The details go, and with them the drawings that were not approved: those are on no other list. An approved drawing is deleted by itself. */
router.delete('/projects/:id', requireUser, wrap(async (req, res) => {
  const mine = await db.list('projects', { userId: req.user.sub }), row = mine.find((p) => p.id === String(req.params.id));
  if (!row) return bad(res, 'not found', 404);
  const kept = mine.filter((p) => p !== row).flatMap((p) => p.drawingIds || []);
  for (const u of await db.list('uploads', { userId: req.user.sub })) if ((row.drawingIds || []).includes(u.id) && !kept.includes(u.id) && !u.plan?.done) await dropUpload(u);
  await db.remove('projects', row.id);
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ review notes
// One note per (wizard step, question): id = "step|question". Saved by the client 2 s after typing stops.
const reviewOk = (req) => !!config.reviewKey && req.get('x-review-key') === config.reviewKey; // no key set: closed
const noteId = (step, target) => `${step}|${target}`;
const NOTE_FIELDS = ['step', 'stepTitle', 'stepPos', 'target', 'question', 'pos', 'text', 'answers'];

router.get('/notes', requireUser, wrap(async (req, res) => {
  if (!reviewOk(req)) return bad(res, 'מפתח סקירה שגוי', 403);
  res.json({ notes: await db.list('notes') });
}));

router.put('/notes', requireUser, wrap(async (req, res) => {
  if (!reviewOk(req)) return bad(res, 'מפתח סקירה שגוי', 403);
  const b = req.body || {};
  if (!b.step || !b.target) return bad(res, 'step / target missing');
  const doc = Object.fromEntries(NOTE_FIELDS.map((k) => [k, b[k] ?? null]));
  doc.text = String(doc.text || '').slice(0, 5000);
  const id = noteId(b.step, b.target);
  const row = (await db.find('notes', { id })) ? await db.update('notes', id, doc) : await db.insert('notes', { id, status: 'open', ...doc });
  res.json({ id: row.id, updatedAt: row.updatedAt || row.createdAt });
}));

// a text that starts like a formula would run when the file opens in Excel; the apostrophe keeps it a text
const csvCell = (v) => `"${String(v ?? '').replace(/^(?=\s*[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;
router.get('/notes/export.csv', requireUser, wrap(async (req, res) => {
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
router.post('/exports/read-dwg', requireUser, express.raw({ type: () => true, limit: '80mb' }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 16 || req.body.subarray(0, 4).toString('latin1') !== 'AC10') return bad(res, 'זה אינו קובץ DWG');
  const dxf = await dwgToDxf(req.body);
  res.set({ 'Content-Type': 'application/dxf', 'Content-Encoding': 'gzip' }).send(zlib.gzipSync(dxf));
}));
router.post('/exports', requireUser, wrap(async (req, res) => {
  // The DWG/PDF generation engine plugs in here (e.g. AutoCAD / ODA worker). Queued for now.
  const job = await db.insert('exports', { userId: req.user.sub, drawingId: req.body?.drawingId || null, formats: req.body?.formats || [], status: 'queued' });
  res.json({ id: job.id, status: job.status });
}));

// ------------------------------------------------------------------ billing
router.get('/billing/invoices', requireUser, wrap(async (req, res) => {
  const orders = await db.list('orders', { userId: req.user.sub, status: 'paid' }), mine = orders.filter((o) => o.total > 0);
  const last = [...orders].sort((x, y) => String(y.paidAt || '').localeCompare(String(x.paidAt || '')))[0], month = new Date().toISOString().slice(0, 7);
  const used = (await db.list('uploads', { userId: req.user.sub })).filter((u) => String(u.createdAt || '').startsWith(month)).length;
  res.json({
    plan: last ? { key: last.plan, name: last.planName } : null, used,
    invoices: mine.reverse().map((o) => ({
      id: o.id, desc: `חבילת ${o.planName} · ${new Date(o.paidAt || o.createdAt).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}`,
      sum: `${Number(o.total).toLocaleString('he-IL')} ₪`, state: 'שולם',
    })),
  });
}));
