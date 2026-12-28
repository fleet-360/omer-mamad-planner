// Drawing upload: DWG, DXF or a vector PDF. The browser sends the file straight to storage (Vercel caps request bodies at 4.5MB),
// then the API checks the file's signature and deletes anything that isn't a real DWG, DXF or PDF.
//   Vercel Blob (BLOB_READ_WRITE_TOKEN set): private store, client upload with a token from POST /api/uploads/blob.
//   Local (no token): PUT /api/uploads/local/:file -> uploads/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { get, head, del } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import { config } from '../config.js';
import { scramble } from '../auth.js';

export const useBlob = !!config.blobToken;
const LOCAL_NAME = /^\d+-[0-9a-f]{12}(-[0-9a-f]{16})?\.(dwg|dxf|pdf)$/; // without the owner's mark: files from before 28-12-2026
// same shape before and after Blob appends its random suffix (drawings/drawing.dwg -> drawings/drawing-AbC123.dwg)
const BLOB_NAME = /^drawings\/[A-Za-z0-9_-]+\.(dwg|dxf|pdf)$/;
export const KINDS = ['dwg', 'dxf', 'pdf'];
export const kindOf = (name) => KINDS.find((k) => String(name || '').toLowerCase().endsWith('.' + k)) || null;

export const isStoredName = (p) => (useBlob ? BLOB_NAME : LOCAL_NAME).test(String(p || ''));
export const isLocalName = (p) => LOCAL_NAME.test(String(p || ''));
/** The owner's mark inside a stored name: only the server can make it, so a name says whose file it is before anything is registered. */
const mark = (userId) => scramble('files|' + userId).slice(0, 16);
export const ownsStored = (p, userId) => isStoredName(p) && (useBlob ? String(p).startsWith(`drawings/${mark(userId)}-`) : String(p).includes(`-${mark(userId)}.`));

/** -> { blob: true, path } (client uploads with @vercel/blob) or { path, uploadUrl } (local PUT, relative to /api) */
export function startUpload(kind, userId) {
  if (useBlob) return { blob: true, kind, path: `drawings/${mark(userId)}-drawing.${kind}` };
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${mark(userId)}.${kind}`;
  return { path: name, uploadUrl: `/uploads/local/${name}` };
}

/** Blob only: issues the short-lived client upload token (DWG name, size cap, random suffix, overwrite off) */
export function blobUploadToken(req) {
  return handleUpload({
    request: req,
    body: req.body,
    onBeforeGenerateToken: async (pathname) => {
      if (!ownsStored(pathname, req.user?.sub)) throw Object.assign(new Error('ניתן להעלות קובץ DWG, DXF או PDF'), { status: 400, expose: true });
      return { maximumSizeInBytes: config.maxUploadMb * 1024 * 1024, addRandomSuffix: true, allowOverwrite: false };
    },
  });
}

/** -> { head: first 64 bytes, size } of a stored drawing, or null if it doesn't exist */
export async function readStored(name) {
  if (!useBlob) {
    const file = path.join(config.uploadDir, name);
    if (!fs.existsSync(file)) return null;
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(64);
    const n = fs.readSync(fd, buf, 0, 64, 0);
    fs.closeSync(fd);
    return { head: buf.subarray(0, n), size: fs.statSync(file).size };
  }
  const meta = await head(name).catch(() => null);
  if (!meta) return null;
  const r = await get(name, { access: 'private', headers: { Range: 'bytes=0-63' } });
  if (!r?.stream) return null;
  // read only the first chunk even if Range is ignored
  const reader = r.stream.getReader();
  let buf = Buffer.alloc(0);
  while (buf.length < 64) {
    const { done, value } = await reader.read();
    if (done) break;
    buf = Buffer.concat([buf, value]);
  }
  reader.cancel().catch(() => {});
  return { head: buf.subarray(0, 64), size: meta.size };
}

/** Throws when the file is still there afterwards; a file that was already gone is fine. */
export async function removeDrawing(name) {
  if (useBlob) await del(name);
  else await fs.promises.rm(path.join(config.uploadDir, name), { force: true });
}

/** local mode only: raw PUT body -> uploads/<name> */
export function saveLocal(name, body) {
  fs.mkdirSync(config.uploadDir, { recursive: true });
  fs.writeFileSync(path.join(config.uploadDir, name), body);
}

// AutoCAD release by DWG header (first 6 bytes)
const VERSIONS = {
  AC1009: 'AutoCAD R12', AC1012: 'AutoCAD R13', AC1014: 'AutoCAD R14', AC1015: 'AutoCAD 2000',
  AC1018: 'AutoCAD 2004', AC1021: 'AutoCAD 2007', AC1024: 'AutoCAD 2010', AC1027: 'AutoCAD 2013', AC1032: 'AutoCAD 2018',
};

/** returns { ok, code, version } from the file's magic bytes */
export function inspectDwg(head) {
  const code = head ? head.subarray(0, 6).toString('latin1') : '';
  const ok = /^AC(10\d\d|1\.\d\d|2\.\d\d)$/.test(code);
  return { ok, code, version: VERSIONS[code] || (ok ? code : null) };
}

/** Is the stored file really what its name says? -> { ok, code, version } */
export function inspectDrawing(head, kind) {
  if (kind === 'dwg') return inspectDwg(head);
  const text = head ? head.toString('latin1') : '';
  if (kind === 'pdf') return { ok: text.startsWith('%PDF-'), code: 'PDF', version: 'PDF ' + (text.match(/^%PDF-(\d\.\d)/)?.[1] || '') };
  // DXF: text ("  0\nSECTION", maybe after a comment) or binary
  const ok = text.startsWith('AutoCAD Binary DXF') || /^\s*(999\s*\r?\n[^\n]*\r?\n\s*)?0\s*\r?\nSECTION/.test(text);
  return { ok, code: 'DXF', version: 'DXF' };
}
