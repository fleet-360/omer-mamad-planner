import crypto from 'node:crypto';
import { config } from './config.js';
import { db } from './db.js';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(pw, stored) {
  const [salt, hash] = (stored || NOBODY).split(':'); // no such account: the same work, so the time does not tell
  const test = crypto.scryptSync(String(pw), salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex')) && !!stored;
}
const NOBODY = hashPassword(crypto.randomUUID());

const b64 = (s) => Buffer.from(s).toString('base64url');
const live = config.env === 'production' || !!process.env.VERCEL;
/** The fallback secret is in the public code: with it anyone could sign in as anyone, so it never works on the live site. */
const secretMissing = () => live && (!process.env.AUTH_SECRET || config.authSecret === 'dev-only-change-me');
const sign = (s) => crypto.createHmac('sha256', config.authSecret).update(s).digest('base64url');

export function issueToken(user, days = 14) {
  if (secretMissing()) throw Object.assign(new Error('הכניסה למערכת עוד לא הוגדרה בשרת'), { status: 503, expose: true });
  const payload = b64(JSON.stringify({ sub: user.id, email: user.email, jti: crypto.randomUUID(), iat: Date.now(), exp: Date.now() + days * 864e5 }));
  return `${payload}.${sign(payload)}`;
}

export function readToken(token) {
  if (!token || !token.includes('.') || secretMissing()) return null;
  const [payload, sig] = token.split('.');
  const expected = sign(payload);
  const [got, want] = [Buffer.from(sig), Buffer.from(expected)];
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Express middleware: req.user ({sub, email, jti, exp}) for a valid Bearer token of an account that still exists and has not logged out of it. */
export async function attachUser(req, _res, next) {
  try {
    const h = req.headers.authorization || '', data = h.startsWith('Bearer ') ? readToken(h.slice(7)) : null;
    const user = data?.jti ? await db.find('users', { id: String(data.sub) }) : null;
    // validFrom: a password was reset, and every sign-in from before it ended
    req.user = user && !(user.guest && config.loginScreen) && !(user.revoked || []).some((r) => r.jti === data.jti) && !(user.validFrom && !(data.iat >= user.validFrom)) ? { ...data, email: user.email } : null;
    next();
  } catch (e) { next(e); }
}

/** Logging out ends the sign-in on the server too: a copy of the token is worth nothing afterwards. */
export async function revoke(session) {
  const user = await db.find('users', { id: session.sub });
  if (user) await db.update('users', user.id, { revoked: [...(user.revoked || []).filter((r) => r.exp > Date.now()), { jti: session.jti, exp: session.exp }] });
}

/** A short code sent by mail; only its keyed hash is kept. */
export const newCode = () => String(crypto.randomInt(1e6)).padStart(6, '0');
export const scramble = (s) => crypto.createHmac('sha256', config.authSecret).update(s).digest('hex');

/** For everything that belongs to a customer: no valid sign-in, no answer. */
export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'צריך להתחבר למערכת' });
  next();
}
