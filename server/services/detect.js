// Finds the ממ״ד rooms of an uploaded drawing: api/detect.py converts the DWG, runs engine/rooms.py and draws the plan.
// On Vercel it is a Python function of its own, called with a signed request; locally the same script runs through stdin/stdout.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { get, put } from '@vercel/blob';
import { config, ROOT } from '../config.js';
import { useBlob } from './drawings.js';

const LIMIT_MS = 280_000; // the function itself is stopped at 300 seconds
const fail = (message, status = 422) => Object.assign(new Error(message), { status, expose: true });

function runLocal(stored, scale) {
  return new Promise((resolve, reject) => {
    const py = spawn(process.env.PYTHON || 'python', ['api/detect.py'], {
      cwd: ROOT, timeout: LIMIT_MS, env: { ...process.env, UPLOAD_DIR: config.uploadDir },
    });
    const out = [], err = [];
    py.stdout.on('data', (b) => out.push(b));
    py.stderr.on('data', (b) => err.push(b));
    py.on('error', reject);
    py.on('close', () => {
      if (err.length) console.error(Buffer.concat(err).toString().trim());
      try { resolve(JSON.parse(Buffer.concat(out).toString('utf8'))); } catch { reject(fail('הזיהוי לא הצליח', 500)); }
    });
    py.stdin.end(JSON.stringify({ path: stored, scale }));
  });
}

async function runVercel(stored, scale) {
  const exp = Date.now() + LIMIT_MS;
  const sig = crypto.createHmac('sha256', config.blobToken).update(`${stored}\n${scale}\n${exp}`).digest('hex');
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET; // previews are behind Vercel's own login
  const r = await fetch(`https://${process.env.VERCEL_URL}/api/detect`, {
    method: 'POST', signal: AbortSignal.timeout(LIMIT_MS),
    headers: { 'Content-Type': 'application/json', ...(bypass ? { 'x-vercel-protection-bypass': bypass } : {}) },
    body: JSON.stringify({ path: stored, scale, exp, sig }),
  });
  return r.json();
}

/** -> { scale, rooms, image, picture (stored name), seconds }; throws an error whose text can be shown */
export async function detectRooms(stored, scale = 1) {
  const { error, png, ...found } = await (process.env.VERCEL ? runVercel(stored, scale) : runLocal(stored, scale)).catch((e) => {
    console.error('[detect]', e.message);
    throw e.expose ? e : fail('הזיהוי לא הצליח', 500);
  });
  if (error) throw fail(error);
  return { ...found, picture: await savePicture(stored, Buffer.from(png, 'base64')) };
}

const pictureName = (stored) => stored.replace(/\.dwg$/, '.png');

async function savePicture(stored, png) {
  const name = pictureName(stored);
  if (useBlob) await put(name, png, { access: 'private', contentType: 'image/png', addRandomSuffix: false, allowOverwrite: true });
  else await fs.promises.writeFile(path.join(config.uploadDir, name), png);
  return name;
}

export async function readPicture(name) {
  if (!useBlob) return fs.promises.readFile(path.join(config.uploadDir, name)).catch(() => null);
  const r = await get(name, { access: 'private' }).catch(() => null);
  return r?.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
}
