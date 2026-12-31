// Security tests of the server: every line says what must hold; a FAIL is an open hole.
//   node tests/security.mjs            starts its own servers, with empty data in a temp folder
// Never point it at a real site: it signs up accounts, forges tokens and payments, and floods the login.
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omer-sec-'));
const results = [], running = [];
const check = (id, level, holds, what, found = '') => results.push({ id, level, ok: !!holds, what, found: String(found).slice(0, 160) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

async function server(name, env) {
  const port = await freePort(), log = [];
  const p = spawn(process.execPath, [name === 'docs' ? 'tests/site.mjs' : 'server/index.js'], // the rooms of a drawing are found once and kept, see there
    { cwd: ROOT, env: {
    ...process.env, VERCEL: '', NODE_ENV: 'development', API_PORT: port, DATA_DIR: path.join(tmp, name), UPLOAD_DIR: path.join(tmp, name + '-up'),
    DATABASE_URL: '', POSTGRES_URL: '', BLOB_READ_WRITE_TOKEN: '', EMAIL_PROVIDER: 'console', PAYMENT_PROVIDER: 'mock', AUTH_DEMO: 'false', LOGIN_SCREEN: 'true', AUTH_SECRET: 'test-' + name, REVIEW_KEY: '', NOTIFY_EMAIL: '', ...env } });
  p.stdout.on('data', (b) => log.push(b)); p.stderr.on('data', (b) => log.push(b));
  running.push(p);
  const base = `http://127.0.0.1:${port}/api`;
  for (let i = 0; i < 100; i++) { if (await fetch(base + '/health').catch(() => null)) break; await sleep(150); }
  const call = async (p2, { method, token, body, raw, headers = {} } = {}) => {
    const r = await fetch(base + p2, { method: method || (body || raw ? 'POST' : 'GET'), body: raw || (body && JSON.stringify(body)),
      headers: { ...(raw ? { 'Content-Type': 'application/octet-stream' } : body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers } });
    const buf = Buffer.from(await r.arrayBuffer()); let json = null;
    try { json = JSON.parse(buf.toString()); } catch { /* a file */ }
    return { status: r.status, json, buf, text: buf.toString(), headers: r.headers };
  };
  const join = async (tag) => {
    const email = `${tag}-${crypto.randomBytes(4).toString('hex')}@x.test`, password = crypto.randomUUID();
    const code = (await call('/auth/signup', { body: { email, password, firstName: tag } })).json?.devCode;
    const r = await call('/auth/verify', { body: { email, password, code } });
    return { email, password, token: r.json?.token, id: r.json?.user?.id };
  };
  return { call, join, log: () => Buffer.concat(log).toString(), db: () => fs.readFileSync(path.join(tmp, name, 'db.json'), 'utf8'), files: () => fs.readdirSync(path.join(tmp, name + '-up')) };
}

const forge = (data, secret) => { const p = Buffer.from(JSON.stringify(data)).toString('base64url'); return `${p}.${crypto.createHmac('sha256', secret).update(p).digest('base64url')}`; };
const DXF = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'api/_data/sample-floor.dxf.gz')));

async function documents() { // one customer's drawings against another's hands
  const s = await server('docs', {}), [a, b] = [await s.join('a'), await s.join('b')];
  const put = async (u) => { const st = (await s.call('/uploads/drawing/start', { token: u.token, body: { name: 'p.dxf', size: DXF.length } })).json; await s.call(st.uploadUrl, { method: 'PUT', token: u.token, raw: DXF }); return st.path; };
  const file = await put(a), row = (await s.call('/uploads/drawing', { token: a.token, body: { name: 'secret.dxf', path: file } })).json;
  const routes = [['GET', ''], ['POST', '/detect', {}], ['PUT', '/plan', {}], ['PUT', '/placement', {}], ['POST', '/dxf', { elements: [{}] }], ['GET', '/plan.png']];
  const other = await Promise.all(routes.map(([method, p, body]) => s.call(`/uploads/${row.id}${p}`, { method, body, token: b.token })));
  check('DOC-1', 'critical', other.every((r) => r.status === 404), 'לקוח אחר לא פותח, משנה או מפיק שרטוט שאינו שלו', other.map((r) => r.status));
  const guest = await Promise.all(routes.map(([method, p, body]) => s.call(`/uploads/${row.id}${p}`, { method, body })));
  check('DOC-2', 'critical', guest.every((r) => r.status === 401), 'מי שלא מחובר לא מגיע לשרטוט', guest.map((r) => r.status));
  const claim = await s.call('/uploads/drawing', { token: b.token, body: { name: 'mine.dxf', path: file } });
  check('DOC-3', 'high', claim.status >= 400, 'קובץ שלקוח אחד העלה לא נרשם על שם לקוח אחר, גם אם שמו באחסון ידוע', `HTTP ${claim.status}`);
  const over = await s.call('/uploads/local/' + file, { method: 'PUT', token: b.token, raw: Buffer.from('changed by b') });
  check('DOC-4', 'medium', over.status >= 400, 'לקוח אחד לא דורס קובץ של אחר (אחסון מקומי בלבד)', `HTTP ${over.status}`);
  for (const p of ['..%2f..%2fpackage.json', '1-aaaaaaaaaaaa.dxf%2f..%2f..%2fx.dxf', 'x.html']) over[p] = (await s.call('/uploads/local/' + p, { method: 'PUT', token: b.token, raw: Buffer.from('x') })).status;
  check('DOC-5', 'critical', [over['..%2f..%2fpackage.json'], over['1-aaaaaaaaaaaa.dxf%2f..%2f..%2fx.dxf'], over['x.html']].every((x) => x === 400 || x === 404), 'אי אפשר לכתוב קובץ מחוץ לתיקיית ההעלאות');
  const exe = (await s.call('/uploads/drawing/start', { token: b.token, body: { name: 'x.dwg', size: 100 } })).json.path;
  await s.call('/uploads/local/' + exe, { method: 'PUT', token: b.token, raw: Buffer.from('MZ' + 'x'.repeat(100)) });
  check('DOC-6', 'high', (await s.call('/uploads/drawing', { token: b.token, body: { name: 'x.dwg', path: exe } })).status === 400, 'קובץ שאינו שרטוט נדחה גם כשהסיומת נכונה');
  // the trial allows one drawing
  const more = []; for (let i = 0; i < 3; i++) more.push((await s.call('/uploads/drawing', { token: b.token, body: { name: `n${i}.dxf`, path: await put(b) } })).status);
  check('ABU-1', 'medium', more.some((x) => x >= 400), 'מכסת השרטוטים של החבילה נאכפת בשרת', `3 העלאות נוספות: ${more}`);
  const c = await s.join('c'), st = await put(c), rc = (await s.call('/uploads/drawing', { token: c.token, body: { name: 'c.dxf', path: st } })).json;
  const old = JSON.parse(s.db()).uploads.find((u) => u.id === rc.id);
  let d; for (let i = 0; i < 40; i++) { d = await s.call(`/uploads/${rc.id}/detect`, { token: c.token, body: {} }); if (d.status !== 202) break; await sleep(1000); }
  const pic = await s.call(`/uploads/${rc.id}/plan.png`, { token: c.token });
  check('PRV-3', 'medium', pic.status === 200 && /no-store/.test(pic.headers.get('cache-control') || ''), 'תמונת השרטוט לא נשארת במטמון של מחשב משותף אחרי התנתקות', `HTTP ${pic.status} · ${pic.headers.get('cache-control')}`);
  // deleting: the file and its picture leave the disk, not only the list; nobody deletes for somebody else
  const base = old.storedAs.replace(/\.dxf$/, ''), had = s.files().filter((f) => f.startsWith(base)).length;
  const foreign = [(await s.call(`/uploads/${rc.id}`, { method: 'DELETE', token: b.token })).status, (await s.call(`/uploads/${rc.id}`, { method: 'DELETE' })).status];
  const gone = await s.call(`/uploads/${rc.id}`, { method: 'DELETE', token: c.token });
  check('PRV-1', 'high', had === 2 && gone.status === 200 && !s.files().some((f) => f.startsWith(base)) && !s.db().includes(rc.id), 'לקוח מוחק שרטוט שלו, והקובץ והתמונה נמחקים מהאחסון', `HTTP ${gone.status}, קבצים לפני: ${had}`);
  check('DOC-7', 'critical', foreign[0] === 404 && foreign[1] === 401, 'לקוח אחר או אורח לא מוחקים שרטוט', foreign);
  await s.call('/projects', { token: b.token, body: { fields: { projName: 'PROJECT-OF-B' } } });
  await s.call('/projects', { token: a.token, body: { fields: { projName: 'PROJECT-OF-A' } } });
  const mine = JSON.parse(s.db()).uploads.filter((u) => u.userId === b.id).map((u) => u.storedAs);
  const no = await s.call('/auth/account', { method: 'DELETE', token: b.token, body: { password: 'wrong-password' } });
  const yes = await s.call('/auth/account', { method: 'DELETE', token: b.token, body: { password: b.password } });
  check('PRV-2', 'high', mine.length && no.status === 401 && yes.status === 200 && !s.db().includes(b.id) && !s.db().includes(b.email) && !s.db().includes('PROJECT-OF-B') && !s.files().some((f) => mine.includes(f))
    && (await s.call('/uploads', { token: b.token })).status === 401 && s.db().includes('PROJECT-OF-A') && s.files().includes(file), 'לקוח מוחק את החשבון וכל המידע שלו (עם סיסמה), ושל אחרים נשאר', `HTTP ${no.status}/${yes.status}`);
}

async function identity() {
  const s = await server('auth', {}), a = await s.join('a');
  check('AUT-1', 'critical', (await s.call('/auth/login', { body: { email: a.email, password: 'wrong-password' } })).status === 401, 'סיסמה שגויה נדחית');
  const now = Date.now(), t = (over) => forge({ sub: a.id, email: a.email, jti: 'j', exp: now + 1e6, ...over }, 'test-auth');
  check('AUT-2', 'critical', (await s.call('/uploads', { token: t({}) })).status === 200 && (await s.call('/uploads', { token: t({ exp: now - 1 }) })).status === 401
    && (await s.call('/uploads', { token: forge({ sub: a.id, jti: 'j', exp: now + 1e6 }, 'dev-only-change-me') })).status === 401, 'אסימון כניסה מזויף או שפג נדחה');
  const odd = await s.call('/uploads', { token: a.token.split('.')[0] + '.' + '\u00e9'.repeat(43) });
  check('AUT-3', 'low', odd.status === 401, 'אסימון משובש מקבל דחייה מסודרת ולא שגיאת שרת', `HTTP ${odd.status}`);
  const taken = await s.call('/auth/signup', { body: { email: a.email, password: 'another-pass-1', firstName: 'x' } });
  const fresh = await s.call('/auth/signup', { body: { email: 'fresh@x.test', password: 'another-pass-1', firstName: 'x' } });
  check('AUT-4', 'critical', !taken.json?.token && !taken.json?.devCode && (await s.call('/auth/login', { body: { email: a.email, password: 'another-pass-1' } })).status === 401 && (await s.call('/auth/login', { body: { email: a.email, password: a.password } })).json?.token,
    'הרשמה חוזרת לא משתלטת על חשבון קיים', `HTTP ${taken.status}`);
  check('AUT-15', 'medium', taken.status === fresh.status && taken.json.verify === fresh.json.verify, 'ההרשמה לא מגלה אם לכתובת יש חשבון', `${taken.status}/${fresh.status}`);
  check('AUT-5', 'high', !(await s.call('/auth/signup', { body: { email: 'someone.else@victim.test', password: 'Aa12345678' } })).json?.token, 'חשבון נפתח רק אחרי אימות הדוא״ל', 'נפתח מיד על שם כתובת של אדם אחר');
  // somebody prepares an account on the owner's address; the owner's own code must not open it with the stranger's password
  const own = 'owner@x.test', bad1 = { email: own, password: 'Stranger-pass-1' }, good = { email: own, password: 'Owner-pass-22' };
  const c1 = (await s.call('/auth/signup', { body: bad1 })).json.devCode, c2 = (await s.call('/auth/signup', { body: good })).json.devCode;
  const v = (b, code) => s.call('/auth/verify', { body: { ...b, code } });
  const wrongs = [(await v(good, c1 === c2 ? '000000' : c1)).status, (await v(bad1, c2)).status, (await v(good, undefined)).status], right = await v(good, c2);
  check('AUT-12', 'critical', wrongs.every((x) => x === 401) && right.status === 200 && (await v(good, c2)).status === 401, 'קוד שגוי, ישן, של אדם אחר או שכבר שימש לא פותח חשבון', `${wrongs} / ${right.status}`);
  const c3 = (await s.call('/auth/signup', { body: { email: 'brute@x.test', password: 'Brute-pass-1' } })).json.devCode, g = [];
  for (let i = 0; i < 8; i++) g.push((await v({ email: 'brute@x.test', password: 'Brute-pass-1' }, String((Number(c3) + 1 + i) % 1e6).padStart(6, '0'))).status);
  check('AUT-13', 'high', g.filter((x) => x === 401).length <= 5 && (await v({ email: 'brute@x.test', password: 'Brute-pass-1' }, c3)).status === 429, 'ניחוש קוד האימות נחסם אחרי 5 ניסיונות', g);
  const mails = []; for (let i = 0; i < 7; i++) mails.push((await s.call('/auth/signup', { body: { email: 'flood@x.test', password: 'Flood-pass-1' } })).status);
  check('AUT-14', 'medium', mails.at(-1) === 429, 'אי אפשר להציף כתובת במיילים של קוד אימות', mails);
  const weak = []; for (const password of ['12345678', 'password', 'Password123', 'aaaaaaaa', 'qwertyui', '87654321', 'weak@x.test', 'short']) weak.push((await s.call('/auth/signup', { body: { email: 'weak@x.test', password } })).status);
  check('AUT-6', 'medium', weak.every((x) => x === 400), 'סיסמאות נפוצות נדחות', weak);
  const time = async (email) => { const x = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(), r = await s.call('/auth/login', { body: { email, password: 'nope-nope' } }); if (r.status !== 401) throw Error('AUT-8 measures refusals, got ' + r.status); x.push(performance.now() - t0); } return x.sort((p, q) => p - q)[2]; };
  const [known, unknown] = [await time(a.email), await time('nobody@x.test')];
  check('AUT-8', 'medium', known / unknown < 2, 'זמן התגובה לא מגלה אם לכתובת יש חשבון', `קיים ${known.toFixed(0)}ms, לא קיים ${unknown.toFixed(0)}ms`);
  const tries = await Promise.all(Array.from({ length: 30 }, (_, i) => s.call('/auth/login', { body: { email: a.email, password: 'guess-' + i } })));
  check('AUT-7', 'critical', tries.some((r) => r.status === 429), 'ניחוש סיסמאות נחסם אחרי כמה ניסיונות', `30 ניסיונות, חסימות: ${tries.filter((r) => r.status === 429).length}`);
  const big = await s.call('/auth/signup', { body: { email: 'big@x.test', password: 'Aa12345678', firstName: 'x'.repeat(500000) } });
  check('INP-1', 'medium', big.status === 400, 'שדות טקסט מוגבלים באורך', `שם של 500,000 תווים: HTTP ${big.status}`);
  const pw = JSON.parse(s.db()).users.find((u) => u.id === a.id).password;
  check('AUT-11', 'critical', !pw.includes(a.password) && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(pw), 'סיסמאות נשמרות מוצפנות (scrypt עם salt)');
  // privacy of what is kept with a project
  await s.call('/projects', { token: a.token, body: { fields: { projName: 'p', suPass: 'SECRET-PW', cardNo: '4111111111111111' } } });
  check('PRV-4', 'critical', !/SECRET-PW|4111111111111111/.test(s.db()), 'סיסמה או מספר כרטיס לא נשמרים עם הפרויקט');
  // mail in the system's name to anybody
  await s.call('/payments/checkout', { token: a.token, body: { plan: 0, customer: { email: 'stranger@victim.test', firstName: 'win at http://evil.test' } } });
  await sleep(200);
  check('ABU-2', 'high', !/stranger@victim\.test/.test(s.log()) && s.log().includes('to=' + a.email) && !/evil\.test/.test(s.log().split('to=stranger')[1] || ''), 'המערכת לא שולחת דוא״ל לכתובת זרה עם טקסט של המשתמש', 'נשלח, עם קישור שהמשתמש כתב');
  // review notes
  await s.call('/notes', { method: 'PUT', token: a.token, body: { step: 's', target: 't', text: '=HYPERLINK("http://evil.test","x")' } });
  const b = await s.join('b');
  const seen = await s.call('/notes', { token: b.token });
  check('PRV-5', 'high', !/evil/.test(seen.text), 'הערות הסקירה סגורות כשלא הוגדר מפתח', 'בלי REVIEW_KEY כל לקוח קורא ומשנה אותן');
  const out = await s.call('/auth/logout', { token: a.token, body: {} });
  check('AUT-9', 'high', out.status < 400 && (await s.call('/uploads', { token: a.token })).status === 401, 'התנתקות מבטלת את הכניסה גם בשרת', `האסימון תקף 14 יום ואין ביטול (HTTP ${out.status})`);
  const free = await s.call('/sample/dxf', { body: { elements: [{ t: 'omer', code: 'OM-UNIT', x: 395, y: 1515, dim: '340/240' }] } });
  check('ABU-3', 'medium', free.status === 401 && (await s.call('/dxf', { body: {} })).status === 404, 'הפקת קבצים דורשת כניסה', `אורח קיבל HTTP ${free.status}, ${free.buf.length} בתים`);
  const h = await s.call('/health');
  check('CFG-1', 'low', !['db', 'payments', 'demo'].some((k) => k in h.json), 'בדיקת הבריאות לא חושפת הגדרות', Object.keys(h.json));
}

async function guests() { // the sign-in screen set aside: everybody has an account of their own, nobody has another's
  const s = await server('guests', { LOGIN_SCREEN: '' }), one = (await s.call('/auth/guest', { body: {} })).json, two = (await s.call('/auth/guest', { body: {} })).json;
  const st = (await s.call('/uploads/drawing/start', { token: one.token, body: { name: 'g.dxf', size: DXF.length } })).json;
  await s.call(st.uploadUrl, { method: 'PUT', token: one.token, raw: DXF });
  const row = (await s.call('/uploads/drawing', { token: one.token, body: { name: 'g.dxf', path: st.path } })).json;
  const seen = [await s.call('/uploads/' + row.id, { token: one.token }), await s.call('/uploads/' + row.id, { token: two.token }), await s.call('/uploads/' + row.id)].map((r) => r.status);
  check('GST-1', 'critical', one.user.id !== two.user.id && seen.join() === '200,404,401', 'בלי מסך כניסה: כל אורח רואה רק את השרטוטים שלו', seen);
  const pass = (await s.call('/auth/login', { body: { email: '', password: '' } })).status;
  check('GST-2', 'critical', pass === 401, 'לחשבון אורח אי אפשר להיכנס בלי האסימון שלו', pass);
  const on = await server('guests', {}), shut = [(await on.call('/auth/guest', { body: {} })).status, (await on.call('/uploads', { token: one.token })).status];
  check('GST-3', 'critical', shut.join() === '404,401', 'כשמסך הכניסה חוזר, אורחים לא נכנסים', shut);
}

async function reset() {
  const s = await server('reset', {}), a = await s.join('a'), next = 'Fresh-start-77', ask = (email) => s.call('/auth/forgot', { body: { email } }), set = (code, password = next, email = a.email) => s.call('/auth/reset', { body: { email, code, password } });
  const timedAsk = async (email) => { const t = performance.now(), r = await ask(email); r.ms = performance.now() - t; return r; }, runs = []; // twice each: the first answer of a busy computer is slow for any address
  for (const email of ['nobody@x.test', a.email, 'nobody@x.test', a.email]) runs.push(await timedAsk(email));
  const [none, known] = [runs[2], runs[3]], [no, yes] = [Math.min(runs[0].ms, none.ms), Math.min(runs[1].ms, known.ms)], code = known.json.devCode;
  check('AUT-16', 'medium', known.status === none.status && none.json.ok && !none.json.devCode && Math.abs(yes - no) < 120, 'איפוס סיסמה לא מגלה אם לכתובת יש חשבון', `${yes.toFixed(0)}ms / ${no.toFixed(0)}ms`);
  const b = await s.join('b'), bad = [(await set(String((Number(code) + 1) % 1e6).padStart(6, '0'))).status, (await set(code, next, b.email)).status, (await set(code, '12345678')).status, (await set(undefined)).status];
  const good = await set(code), again = await set(code);
  const after = [(await s.call('/uploads', { token: a.token })).status, (await s.call('/uploads', { token: good.json?.token })).status, (await s.call('/auth/login', { body: { email: a.email, password: a.password } })).status, (await s.call('/auth/login', { body: { email: a.email, password: next } })).status];
  check('AUT-10', 'medium', `${bad}` === '401,401,400,401' && good.status === 200 && again.status === 401 && `${after}` === '401,200,401,200', 'איפוס סיסמה: רק עם הקוד מהמייל, פעם אחת, ומנתק כניסות קודמות', `${bad} · ${good.status} · ${after}`);
  const c = (await ask(a.email)).json.devCode, g = []; for (let i = 1; i < 8; i++) g.push((await set(String((Number(c) + i) % 1e6).padStart(6, '0'))).status);
  check('AUT-17', 'critical', g.filter((x) => x === 401).length <= 5 && (await set(c)).status === 429, 'ניחוש קוד האיפוס נחסם', g);
}

async function payments() {
  const tx = {}; // processId -> what the provider will say about it
  // a provider that knows nothing about these payments, as it would answer a forged notice
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (x) => { b += x; }); req.on('end', () => {
    const id = b.match(/name="processId"\r\n\r\n(\w+)/)?.[1] || new URLSearchParams(b).get('processId');
    const data = /createPaymentProcess/.test(req.url) ? { url: 'http://pay.test', processId: 'p' + (++made), processToken: 't' } : /Info/.test(req.url) ? tx[id] : { ok: 1 };
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify(data ? { status: 1, data } : { status: 0, err: { message: 'no such transaction' } }));
  }); });
  let made = 0;
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const s = await server('pay', { PAYMENT_PROVIDER: 'grow', GROW_API_URL: `http://127.0.0.1:${fake.address().port}`, GROW_PAGE_CODE: 'x', GROW_USER_ID: 'x', REVIEW_KEY: 'k', PLAN_PRICE_PRO: '100', PLAN_PRICE_BASIC: '50' });
  const a = await s.join('a'), b = await s.join('b');
  const order = async (plan) => (await s.call('/payments/checkout', { token: a.token, body: { plan, customer: { email: a.email } } })).json.orderId;
  const state = async (id) => (await s.call('/payments/orders/' + id, { token: a.token })).json?.status;
  const one = await order(2); await s.call('/payments/webhook/mock', { body: { orderId: one } });
  check('PAY-1', 'critical', await state(one) !== 'paid', 'אי אפשר לאשר תשלום דרך ספק ההדגמה כשיש ספק אמיתי', `מצב ההזמנה: ${await state(one)}`);
  const two = await order(2); await s.call('/payments/webhook/grow', { body: { status: '1', data: { cField1: two, sum: 1 } } });
  check('PAY-2', 'critical', await state(two) !== 'paid', 'הודעת תשלום מזויפת, שהספק לא מכיר, נדחית', `מצב ההזמנה: ${await state(two)}`);
  const three = await order(1); await s.call('/payments/webhook/grow', { body: { status: '0', data: { cField1: three } } });
  check('PAY-3', 'medium', await state(three) === 'pending', 'אדם זר לא מבטל הזמנה של לקוח', `מצב ההזמנה: ${await state(three)}`);
  const four = await order(2), sum = JSON.parse(s.db()).orders.find((o) => o.id === four), notice = () => s.call('/payments/webhook/grow', { body: { status: '1', data: { cField1: four, sum: sum.total } } });
  tx[sum.providerRef] = { transactions: [{ statusCode: '2', sum: '1', transactionId: '9' }] }; await notice();
  const cheap = await state(four);
  tx[sum.providerRef] = { transactions: [{ statusCode: '1', sum: String(sum.total), transactionId: '9' }] }; await notice();
  const unpaid = await state(four);
  check('PAY-5', 'critical', cheap === 'pending' && unpaid === 'pending', 'תשלום בסכום אחר, או עסקה שלא הושלמה אצל הספק, לא מאשרים הזמנה', `${cheap}/${unpaid}`);
  tx[sum.providerRef] = { transactions: [{ statusCode: '2', sum: String(sum.total), transactionId: '9' }] }; await notice(); await notice();
  check('PAY-6', 'high', await state(four) === 'paid' && s.log().split('to=' + a.email).length - 1 >= 2, 'תשלום אמיתי, בסכום הנכון, כן מאושר', `מצב ההזמנה: ${await state(four)}`);
  check('PAY-4', 'high', (await s.call('/payments/orders/' + one, { token: b.token })).status === 404, 'לקוח לא רואה הזמנה של אחר');
  const key = { 'x-review-key': 'k' };
  await s.call('/notes', { method: 'PUT', token: a.token, headers: key, body: { step: 's', target: 't', text: '=HYPERLINK("http://evil.test","x")' } });
  const csv = await s.call('/notes/export.csv', { token: a.token, headers: key });
  check('INP-2', 'medium', csv.status === 200 && /HYPERLINK/.test(csv.text) && !/"=HYPERLINK/.test(csv.text), 'קובץ ה-CSV לא מריץ נוסחאות באקסל', `HTTP ${csv.status}`);
  check('PRV-6', 'high', (await s.call('/notes?key=k', { token: a.token })).status === 403, 'מפתח הסקירה לא מתקבל בכתובת, שנשמרת ביומנים');
  fake.close();
}

async function attacks() { // what somebody who means harm would send
  const s = await server('attack', {}), [a, b] = [await s.join('a'), await s.join('b')], fine = (r) => r.status < 500 && !/node_modules|\.js:\d|Traceback/.test(r.text);
  const mine = (await s.call('/projects', { token: a.token, body: { fields: { projName: 'A' }, drawingIds: [] } })).json.id, list = async (t) => (await s.call('/projects', { token: t })).json.projects;
  const put = await s.call('/projects/' + mine, { method: 'PUT', token: b.token, body: { fields: { projName: 'B' } } }), del = await s.call('/projects/' + mine, { method: 'DELETE', token: b.token });
  check('ATK-1', 'critical', put.status === 404 && del.status === 404 && (await list(a.token))[0].fields.projName === 'A' && !(await list(b.token)).length, 'לקוח אחר לא קורא, משנה או מוחק פרויקט', `${put.status}/${del.status}`);
  await s.call('/projects/' + mine, { method: 'PUT', token: a.token, body: { userId: b.id, id: 'x', status: 'paid', fields: { projName: 'A2' } } });
  check('ATK-2', 'critical', !(await list(b.token)).length && (await list(a.token))[0]?.id === mine && !/"status": ?"paid"/.test(s.db()), 'שדות שהלקוח לא אמור לקבוע (בעלים, מצב) לא נשמרים');
  const raw = await s.call('/projects', { token: a.token, raw: Buffer.from('{"fields":{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}},"__proto__":{"polluted":1},"drawingIds":[]}'), headers: { 'Content-Type': 'application/json' } });
  check('ATK-3', 'high', fine(raw) && !(await list(b.token)).length && !/polluted/.test((await s.call('/projects', { token: b.token })).text), 'קלט שמנסה לשנות את בסיס הקוד (prototype) לא משפיע', `HTTP ${raw.status}`);
  const up = (await s.call('/auth/signup', { body: { email: 'root@x.test', password: crypto.randomUUID(), firstName: 'x', verified: true, plan: 'pro', role: 'admin', guest: false } }));
  check('ATK-4', 'high', !up.json?.token && !/"role"|"plan": ?"pro"/.test(s.db()), 'ההרשמה לא מאפשרת לקבוע הרשאה או חבילה');
  const tries = [{ email: { $gt: '' }, password: { $gt: '' } }, { email: "' OR 1=1--", password: "' OR 1=1--" }, { email: [a.email], password: ['x', a.password] }, { email: a.email, password: { length: 12 } }, { email: null }, []];
  const got = await Promise.all(tries.map((body) => s.call('/auth/login', { body }))); check('ATK-5', 'critical', got.every((r) => fine(r) && r.status >= 400 && !r.json?.token), 'הזרקה בשדות הכניסה נדחית', got.map((r) => r.status));
  const [head, sig] = a.token.split('.'), swap = Buffer.from(JSON.stringify({ sub: b.id, jti: 'j', exp: Date.now() + 1e9 })).toString('base64url');
  const forged = await Promise.all([`${swap}.${sig}`, `${swap}.`, head, `${head}.${sig.slice(0, -2)}`, 'null', ''].map((token) => s.call('/projects', { headers: { Authorization: 'Bearer ' + token } })));
  check('ATK-6', 'critical', forged.every((r) => r.status === 401), 'אסימון ששונה או קוצץ נדחה', forged.map((r) => r.status));
  const huge = await s.call('/projects', { token: a.token, body: { fields: { x: 'x'.repeat(2e6) } } }), deep = await s.call('/projects', { token: a.token, raw: Buffer.from('{"fields":' + '['.repeat(20000) + ']'.repeat(20000) + '}'), headers: { 'Content-Type': 'application/json' } });
  check('ATK-7', 'high', [huge, deep].every((r) => fine(r) && r.status >= 400), 'גוף ענק או מקונן מאוד נדחה', `${huge.status}/${deep.status}`);
  const odd = await Promise.all([['GET', '/nothing'], ['DELETE', '/projects'], ['PATCH', '/projects/' + mine], ['GET', '/uploads/%00'], ['GET', '/uploads/..%2f..%2fdata'], ['GET', '/uploads/' + 'x'.repeat(5000)], ['POST', '/uploads/nope/detect']].map(([method, p]) => s.call(p, { method, token: a.token })));
  check('ATK-8', 'medium', odd.every((r) => fine(r) && r.status >= 400), 'כתובות ופעולות שלא קיימות מקבלות דחייה מסודרת', odd.map((r) => r.status));
  const st = (await s.call('/uploads/drawing/start', { token: a.token, body: { name: 'p.dxf', size: DXF.length } })).json; await s.call(st.uploadUrl, { method: 'PUT', token: a.token, raw: DXF });
  const row = (await s.call('/uploads/drawing', { token: a.token, body: { name: '../../<script>x</script>\r\nX-Evil: 1.dxf', path: st.path } })).json, at = (p, method, body) => s.call(`/uploads/${row.id}${p}`, { method, token: a.token, body });
  check('ATK-9', 'high', row?.id && !fs.existsSync(path.join(tmp, '<script>x')) && s.files().every((f) => /^[\w.-]+$/.test(f)), 'שם קובץ זדוני לא נכנס לשם הקובץ בשרת', s.files());
  const junk = [{}, { rooms: 'x' }, { scale: 1, rooms: [{ w: -1 }] }, { scale: 1, rooms: Array(500).fill({}) }, { elements: 'x' }, { elements: [{ x: 'NaN' }] }, { placed: [{ t: '<b>', x: 1e99, y: null }] }, []];
  const plans = await Promise.all(junk.flatMap((x) => [at('/plan', 'PUT', x), at('/placement', 'PUT', x)])); check('ATK-10', 'high', plans.every(fine), 'ממ״דים והצבות משובשים לא מפילים את השרת', plans.map((r) => r.status));
  const scales = await Promise.all([-1, 0, 1e12, 'x', null, { a: 1 }].map((scale) => at('/detect', 'POST', { scale }))); check('ATK-11', 'medium', scales.every(fine), 'קנה מידה חסר היגיון לא מפיל את הזיהוי', scales.map((r) => r.status));
  const from = await s.call('/projects', { token: a.token, headers: { Origin: 'https://evil.test' } }); check('ATK-12', 'high', !from.headers.get('access-control-allow-origin'), 'אתר אחר לא קורא נתונים דרך הדפדפן של הלקוח', from.headers.get('access-control-allow-origin'));
  const said = (await Promise.all([s.call('/auth/login', { body: { email: a.email, password: a.password } }), s.call('/projects', { token: a.token }), s.call('/uploads', { token: a.token })])).map((r) => r.text).join(); check('ATK-13', 'critical', !/scrypt|passwordHash|salt|storedAs|[A-Z]:\\\\/.test(said), 'תשובות השרת לא מגלות סיסמאות מוצפנות או נתיבים', said.match(/scrypt|passwordHash|salt|storedAs/));
  const flood = await Promise.all(Array.from({ length: 60 }, () => s.call('/projects', { token: a.token }))); check('ATK-14', 'high', flood.every(fine) && (await s.call('/health')).status === 200, 'השרת עומד אחרי כל הניסיונות, גם ב-60 בקשות יחד');
}

async function setup() {
  fs.mkdirSync(path.join(tmp, 'prod'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'prod', 'db.json'), JSON.stringify({ users: [{ id: 'x', email: 'p@x.test', verified: true }], orders: [], projects: [], uploads: [], exports: [], notes: [] }));
  const s = await server('prod', { NODE_ENV: 'production', AUTH_SECRET: '' });
  const r = await s.call('/uploads', { token: forge({ sub: 'x', jti: 'j', exp: Date.now() + 1e6 }, 'dev-only-change-me') });
  check('CFG-2', 'critical', r.status === 401, 'באתר חי בלי AUTH_SECRET הכניסה חסומה', `HTTP ${r.status}`);
  const up = await s.call('/auth/signup', { body: { email: 'q@x.test', password: 'Aa12345678' } });
  check('CFG-6', 'critical', up.status === 503 && !up.json?.devCode, 'באתר חי קוד האימות לעולם לא מוצג על המסך', `HTTP ${up.status}`);
  const broken = await s.call('/auth/login', { method: 'POST', raw: Buffer.from('{'), headers: { 'Content-Type': 'application/json' } });
  check('CFG-3', 'low', !/JSON|at |\\/.test(broken.text), 'שגיאות באתר חי לא חושפות פרטים פנימיים', broken.text);
  // the Python function that draws the sample answers only to our own server
  const py = await new Promise((done) => execFile(process.env.PYTHON || 'python', ['-c', `import sys, hmac, hashlib, time; sys.path.insert(0, 'api'); import dxf
e = str(int(time.time() * 1000) + 60000); old = '1000'; b = b'{}'; k = b'S1'
s = lambda x, key=k: x + '.' + hmac.new(key, f'dxf|{x}|'.encode() + b, hashlib.sha256).hexdigest()
print(dxf.signed(s(e), b), dxf.signed(s(e), b'{ }'), dxf.signed(s(old), b), dxf.signed(s(e, b'x'), b), dxf.signed(None, b), dxf.signed('a.b', b))`], { cwd: ROOT, env: { ...process.env, AUTH_SECRET: 'S1' } }, (_e, stdout, stderr) => done({ stdout, stderr }))); // not spawnSync: other checks measure time meanwhile
  check('ABU-4', 'medium', String(py.stdout).trim() === 'True False False False False False', 'פונקציית ההפקה עונה רק לבקשה חתומה של השרת', `${py.stdout}${py.stderr}`);
  const vercel = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
  const missing = ['Content-Security-Policy', 'X-Content-Type-Options', 'Referrer-Policy', 'frame-ancestors'].filter((h) => !vercel.includes(h));
  check('CFG-4', 'medium', !missing.length, 'כותרות הגנה לדפדפן מוגדרות', 'חסר: ' + missing.join(', '));
process.env.AUTH_SECRET = 'S1'; process.env.DATABASE_URL = 'S2'; process.env.SMTP_PASS = 'S3';
  const { childEnv } = await import('../server/services/env.js'), kid = JSON.stringify(childEnv());
  const src = (f) => fs.readFileSync(path.join(ROOT, 'server', f), 'utf8'), spawns = ['services/detect.js', 'services/dwg.js', 'routes.js'].map((f) => [src(f).match(/\bspawn\(/g)?.length, src(f).match(/env: childEnv\(/g)?.length]);
  check('CFG-5', 'high', !/"S[123]"/.test(kid) && spawns.every(([n, k]) => n && n === k), 'התהליכים שקוראים קבצים זרים לא מקבלים את הסודות של השרת', JSON.stringify(spawns));
}

const timed = (f) => { const t = Date.now(); return f().finally(() => process.env.TIMES && console.log(`${((Date.now() - t) / 1000).toFixed(1)}s ${f.name}`)); };
try { const all = (list) => Promise.all(list.map((f) => timed(f).catch((e) => check('ERR', 'critical', false, 'הבדיקה עצמה נעצרה', e.stack))));
  await Promise.all([all([documents]), all([guests, identity, reset, payments, setup]).then(() => all([attacks]))]); } // the flood last: some of the others measure time
finally { running.forEach((p) => p.kill()); await sleep(300); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
const order = ['critical', 'high', 'medium', 'low'];
results.sort((a, b) => a.ok - b.ok || order.indexOf(a.level) - order.indexOf(b.level) || a.id.localeCompare(b.id));
for (const r of results) console.log(r.ok ? 'PASS' : 'FAIL', r.level.padEnd(8), r.id.padEnd(6), r.what, r.ok || !r.found ? '' : '· ' + r.found);
const open = results.filter((r) => !r.ok), KNOWN = ['ABU-1']; // open by decision, until the packages are really charged for
console.log(`\n${results.length} checks, ${open.length} open: ` + order.map((l) => `${l} ${open.filter((r) => r.level === l).length}`).join(', '));
process.exit(open.some((r) => !KNOWN.includes(r.id)) ? 1 : 0);
