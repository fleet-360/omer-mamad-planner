// Every test of the project, in one command. What each part checks is in tests/README.md.
//   npm run test:quick   calculations, rules and attacks on the server: seconds, for every small change
//   npm test             the same, and the whole route in a browser on the drawing kept in the repo
//   npm run test:full    the same on every drawing in tests/plans too, and the rooms are found again: before a push
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';

try { process.env.DWG2DXF ||= fs.readFileSync('.env', 'utf8').match(/^DWG2DXF=(.+)$/m)?.[1].trim() || ''; } catch { /* no settings here: DWG files are not read */ }
const quick = process.argv.includes('--quick'), full = process.argv.includes('--full'), py = process.env.PYTHON || 'python', failed = [], t0 = Date.now();
const go = (name, cmd, args, env = {}) => new Promise((done) => {
  const t = Date.now(), p = spawn(cmd, args, { env: { ...process.env, ...env }, windowsHide: true }), out = [];
  p.stdout.on('data', (b) => out.push(b)); p.stderr.on('data', (b) => out.push(b)); p.on('error', (e) => out.push(Buffer.from(String(e))));
  p.on('close', (code) => { const text = Buffer.concat(out).toString(); if (code) failed.push(name); console.log(`${code ? 'FAIL' : 'ok  '} ${name} · ${((Date.now() - t) / 1000).toFixed(0)}s`); if (code) console.log(text.split('\n').filter((l) => !/^(PASS|ok|✔|\s*$)/.test(l)).slice(-40).join('\n')); done(); });
});
if (spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--logLevel', 'error'], { stdio: 'inherit' }).status) { console.log('FAIL build'); process.exit(1); }
const engine = full && fs.existsSync('engine/test_engine.py') ? ['engine/test_engine.py'] : []; // needs the clients' plans, so it is not in git
await Promise.all([
  go('unit', process.execPath, ['--test', '--test-reporter=dot', 'tests/unit/*.test.mjs']),
  go('scale and engine', py, ['-m', 'pytest', '-q', 'tests/python', ...engine]),
  go('security', process.execPath, ['tests/security.mjs']),
]);
if (!quick) await go('browser', process.execPath, ['tests/walk.mjs'], full ? { FRESH: String(t0), ...(fs.existsSync('tests/plans') ? { TEST_PLANS: 'tests/plans' } : {}) } : {});
console.log(failed.length ? `\nFAILED: ${failed.join(', ')} · ${Math.round((Date.now() - t0) / 1000)}s` : `\nEverything passed · ${Math.round((Date.now() - t0) / 1000)}s`);
process.exit(failed.length ? 1 : 0);
