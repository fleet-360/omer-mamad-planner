// node src/app/zip.check.js: the ZIP opens with Python's zipfile and holds the same bytes
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crc32, zipBytes } from './zip.js';

assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
const a = new TextEncoder().encode('AC1032 dwg'), b = new Uint8Array(70000).map((_, i) => i % 251);
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zip-')), 'out.zip');
fs.writeFileSync(file, zipBytes([{ name: 'plan-OMER.dwg', bytes: a }, { name: 'plan-OMER.pdf', bytes: b }]));
const out = execFileSync(process.env.PYTHON || 'python', ['-c',
  'import sys,zipfile,hashlib;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(" ".join(f"{i.filename}:{i.file_size}:{hashlib.md5(z.read(i)).hexdigest()}" for i in z.infolist()))', file]).toString().trim();
const md5 = (u) => crypto.createHash('md5').update(u).digest('hex');
assert.equal(out, `plan-OMER.dwg:${a.length}:${md5(a)} plan-OMER.pdf:${b.length}:${md5(b)}`);
console.log('zip ok');
