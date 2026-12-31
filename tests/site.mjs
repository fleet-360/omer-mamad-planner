// The server for the browser tests: the real one, except that what Python answers about a drawing is kept and used again.
// Finding the rooms takes about a minute a drawing. The answer is thrown away when the drawing, the question or any Python file changes; FRESH=<time in ms> asks again for answers older than that: once a drawing, however many parts need it.
import child from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';

const KEEP = path.resolve('tests/.cache'), sha = (...x) => { const h = crypto.createHash('sha256'); x.forEach((b) => h.update(b)); return h.digest('hex'); };
const code = sha(...['api', 'engine'].flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.py')).sort().map((f) => fs.readFileSync(path.join(d, f)))));
const real = child.spawn;
fs.mkdirSync(KEEP, { recursive: true });

child.spawn = (cmd, args, opt) => {
  if (args?.[0] !== 'api/detect.py') return real(cmd, args, opt);
  const p = Object.assign(new EventEmitter(), { stdout: new Readable({ read() {} }), stderr: new Readable({ read() {} }) }), asked = [];
  const answer = (out, err) => { if (err.length) p.stderr.push(err); p.stdout.push(out); p.stdout.push(null); p.stderr.push(null); p.stdout.on('end', () => setImmediate(() => p.emit('close'))); };
  p.stdin = new Writable({ write(b, _e, next) { asked.push(b); next(); }, final(next) {
    next();
    const q = JSON.parse(Buffer.concat(asked)), kept = path.join(KEEP, sha(code, fs.readFileSync(path.join(opt.env.UPLOAD_DIR, q.path)), JSON.stringify({ ...q, path: path.extname(q.path) })));
    if (fs.existsSync(kept) && fs.statSync(kept).mtimeMs > +(process.env.FRESH || 0)) { setTimeout(() => answer(fs.readFileSync(kept), ''), +process.env.SLOW || 0); return; } // SLOW: ms to wait, to see what happens meanwhile
    const py = real(cmd, args, opt), out = [], err = [];
    py.stdout.on('data', (b) => out.push(b)); py.stderr.on('data', (b) => err.push(b)); py.on('error', (e) => p.emit('error', e));
    py.on('close', (status) => { const all = Buffer.concat(out); if (!status && all.length && !all.subarray(0, 9).toString().includes('"error"')) fs.writeFileSync(kept, all); answer(all, Buffer.concat(err)); });
    py.stdin.end(Buffer.concat(asked));
  } });
  return p;
};
syncBuiltinESMExports();
if (process.env.CLOCK) { const D = Date, t0 = D.now(), now = () => +process.env.CLOCK + (D.now() - t0) / 20; globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return Math.floor(now()); } }; }
await import('../server/index.js');
