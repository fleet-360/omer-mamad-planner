// Finds the ממ״ד rooms of an uploaded drawing: api/detect.py reads the DWG / DXF / PDF, runs engine/rooms.py and draws the plan.
// On Vercel it is a Python function of its own, called with a signed request; locally the same script runs through stdin/stdout.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { get, put } from '@vercel/blob';
import { config, ROOT } from '../config.js';
import { useBlob, removeDrawing } from './drawings.js';
import { childEnv } from './env.js';

const LIMIT_MS = 280_000; // the function itself is stopped at 300 seconds
const fail = (message, status = 422) => Object.assign(new Error(message), { status, expose: true });

/** -> what the Python side answered, as bytes: JSON, or a gzipped DXF. `elements` is a JSON text, or nothing */
function runLocal(stored, scale, elements, page) {
  return new Promise((resolve, reject) => {
    const py = spawn(process.env.PYTHON || 'python', ['api/detect.py'], {
      cwd: ROOT, timeout: LIMIT_MS, env: childEnv({ UPLOAD_DIR: config.uploadDir, ...(useBlob ? { BLOB_READ_WRITE_TOKEN: config.blobToken } : {}) }),
    });
    const out = [], err = [];
    py.stdout.on('data', (b) => out.push(b));
    py.stderr.on('data', (b) => err.push(b));
    py.on('error', reject);
    py.on('close', () => {
      if (err.length) console.error(Buffer.concat(err).toString().trim());
      resolve(Buffer.concat(out));
    });
    py.stdin.end(JSON.stringify({ path: stored, scale, elements, page }));
  });
}

async function runVercel(stored, scale, elements, page) {
  const exp = Date.now() + LIMIT_MS;
  const sig = crypto.createHmac('sha256', config.blobToken).update(`${stored}\n${scale}\n${exp}\n${elements || ''}${page == null ? '' : '\n' + page}`).digest('hex');
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET; // previews are behind Vercel's own login
  const r = await fetch(`https://${process.env.VERCEL_URL}/api/detect`, {
    method: 'POST', signal: AbortSignal.timeout(LIMIT_MS),
    headers: { 'Content-Type': 'application/json', ...(bypass ? { 'x-vercel-protection-bypass': bypass } : {}) },
    body: JSON.stringify({ path: stored, scale, elements, page, exp, sig }),
  });
  return Buffer.from(await r.arrayBuffer());
}

const run = (...a) => (process.env.VERCEL ? runVercel(...a) : runLocal(...a));
const failed = (text) => (e) => {
  console.error('[detect]', e.message);
  throw e.expose ? e : fail(text, 500);
};

/** The drawing itself with the placed elements on it -> a gzipped DXF, or with {items, format: 'pdf', sheet} the
 * submission sheet as PDF. elements: see api/detect.py */
export async function exportDxf(stored, scale, elements, page) {
  const out = await run(stored, scale, JSON.stringify(elements), page ?? undefined).catch(failed('ההפקה נכשלה'));
  if (out[0] === 0x1f && out[1] === 0x8b) return out;
  if (out.subarray(0, 4).toString('latin1') === '%PDF') return out;
  let error;
  try { ({ error } = JSON.parse(out.toString('utf8'))); } catch { /* not ours: a timeout page, or nothing */ }
  throw fail(error || 'ההפקה נכשלה', error ? 422 : 500);
}

/** -> { scale, rooms, image, picture (stored name), seconds, page, pages (a PDF) }; throws an error whose text can be shown */
export async function detectRooms(stored, scale = 1, page) {
  const { error, png, ...found } = await run(stored, scale, undefined, page ?? undefined).then((b) => JSON.parse(b.toString('utf8'))).catch(failed('הזיהוי לא הצליח'));
  if (error) throw fail(error);
  return { ...found, picture: await savePicture(stored, Buffer.from(png, 'base64')) };
}

/** The 1:N of a PDF whose rooms were found before it was kept (0 = could not be read). */
export async function paperOf(stored, { scale, page, image }) {
  try { return JSON.parse((await run(stored, scale, JSON.stringify({ paper: image.w }), page ?? undefined)).toString('utf8')).paper || 0; } catch { return 0; }
}

const pictureName = (stored) => stored.replace(/\.(dwg|dxf|pdf)$/, '.png');

async function savePicture(stored, png) {
  const name = pictureName(stored);
  if (useBlob) await put(name, png, { access: 'private', contentType: 'image/png', addRandomSuffix: false, allowOverwrite: true });
  else await fs.promises.writeFile(path.join(config.uploadDir, name), png);
  return name;
}

export async function removePicture(stored) {
  await removeDrawing(pictureName(stored));
}

export async function readPicture(name) {
  if (!useBlob) return fs.promises.readFile(path.join(config.uploadDir, name)).catch(() => null);
  const r = await get(name, { access: 'private' }).catch(() => null);
  return r?.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
}
