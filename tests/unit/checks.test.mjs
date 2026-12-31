// The self-checks that stand beside the code, as part of the same run.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
for (const f of fs.readdirSync('src/app').filter((x) => x.endsWith('.check.js'))) test(f, () => { const r = spawnSync(process.execPath, ['src/app/' + f], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); });
