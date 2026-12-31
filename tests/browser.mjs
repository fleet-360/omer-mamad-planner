// One headless Chrome, sites with empty data of their own, and a visitor who presses with a real mouse. Used by walk.mjs.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faults } from './look.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(os.tmpdir(), 'omer-walk'), run = fs.mkdtempSync(path.join(os.tmpdir(), 'omer-walk-'));
export const CLOCK = Date.UTC(2026, 11, 31, 8); // every page and server begins at this moment, so that dates on the pictures stay the same
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
if (!CHROME) { console.error('Chrome was not found: set CHROME to its path'); process.exit(2); }

const kids = [], stop = (k) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(k.pid), '/T', '/F'], { stdio: 'ignore' }) : k.kill(); } catch { /* already closed */ } };
const start = (cmd, args, env, log) => { const f = fs.openSync(path.join(run, log), 'w'), k = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', f, f], windowsHide: true }); kids.push(k); return k; };
process.on('exit', () => { kids.forEach(stop); try { fs.rmSync(run, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Windows still holds a file: the temp folder is cleaned by itself */ } });
const upTo = async (what, get) => { for (let i = 0; i < 300; i++) { const v = await get().catch(() => null); if (v) return v; await sleep(100); } throw new Error(what + ' did not start'); };

/** The site with data of its own: empty, or a copy of what another one holds. */
export async function site(name, { from, env = {} } = {}) {
  const dir = path.join(run, name), port = await freePort(), url = `http://localhost:${port}`;
  if (from) fs.cpSync(from.dir, dir, { recursive: true }); else fs.mkdirSync(dir);
  const k = start(process.execPath, ['tests/site.mjs'], { API_PORT: port, DATA_DIR: path.join(dir, 'data'), UPLOAD_DIR: path.join(dir, 'up'), DATABASE_URL: '', POSTGRES_URL: '', BLOB_READ_WRITE_TOKEN: '', EMAIL_PROVIDER: 'console', LOGIN_SCREEN: 'false', NOTIFY_EMAIL: '', ODA_CONVERTER: '', CLOCK, APP_URL: url, ...env }, name + '.log');
  await upTo('the site', async () => (await fetch(url + '/api/health')).ok);
  return { url, dir, stop: () => stop(k) };
}

const dev = await freePort();
start(CHROME, ['--headless=new', `--remote-debugging-port=${dev}`, `--user-data-dir=${path.join(run, 'chrome')}`, '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', '--disable-lcd-text', '--font-render-hinting=none', 'about:blank'], {}, 'chrome.log');
const chrome = await upTo('Chrome', async () => (await fetch(`http://127.0.0.1:${dev}/json/version`)).json());
const sock = new WebSocket(chrome.webSocketDebuggerUrl), waiting = new Map(), heard = []; let calls = 0;
await new Promise((r) => { sock.onopen = r; });
sock.onmessage = (m) => { const d = JSON.parse(m.data), w = waiting.get(d.id); if (!w) { heard.forEach((f) => f(d)); return; } waiting.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); };
const cdp = (method, params = {}, sessionId) => new Promise((a, b) => { waiting.set(++calls, [a, b]); sock.send(JSON.stringify({ id: calls, method, params, sessionId })); });

export const results = [];

// Approved pictures. Another Chrome or another system draws letters a little differently, so they are compared only where they were made.
const MADE = process.platform + ' ' + chrome.Browser.split('.')[0], approve = process.argv.includes('--approve');
let judge;
async function compare(folder, name, png, dir) {
  const f = path.join(folder, name + '.png'), made = path.join(folder, 'made-with.txt');
  if (approve) { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(f, png); fs.writeFileSync(made, MADE + '\n'); return null; }
  if (!fs.existsSync(made) || fs.readFileSync(made, 'utf8').trim() !== MADE) return null;
  if (!fs.existsSync(f)) return 'a new screen, not approved yet:';
  const was = fs.readFileSync(f); if (was.equals(png)) return 0;
  judge ||= (async () => { const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' }); return (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId; })();
  const r = await cdp('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(async(...p)=>{const [a,b]=await Promise.all(p.map(async x=>{const i=new Image();i.src='data:image/png;base64,'+x;await i.decode();const c=new OffscreenCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return [c,g,g.getImageData(0,0,i.width,i.height)]}));
    if(a[2].data.length!==b[2].data.length)return [999999,''];let n=0;const A=a[2].data,B=b[2].data,W=a[0].width,H=a[0].height;b[1].strokeStyle='red';const like=(P,i,Q)=>{for(const v of [0,-W,W])for(const u of [0,-1,1]){const j=i+(v+u)*4;if(j>=0&&j<Q.length&&Math.abs(P[i]-Q[j])+Math.abs(P[i+1]-Q[j+1])+Math.abs(P[i+2]-Q[j+2])<90)return true}return false};for(let i=0;i<A.length;i+=4)if(!like(A,i,B)||!like(B,i,A)){n++;b[1].strokeRect(i/4%W-3,Math.floor(i/4/W)-3,6,6)}
    const u=new Uint8Array(await (await b[0].convertToBlob()).arrayBuffer());let s='';for(let i=0;i<u.length;i+=9999)s+=String.fromCharCode(...u.subarray(i,i+9999));return [n,btoa(s)]})('${was.toString('base64')}','${png.toString('base64')}')` }, await judge);
  // a pixel counts when nothing like it is beside it in the other picture: a letter that moved by half a pixel is no change, another word is
  const [n, red] = r.result.value; if (n > 12) fs.writeFileSync(path.join(dir, 'changed-' + name + '.png'), Buffer.from(red, 'base64')); return n;
}

/** One browser window of its own, with the checks written into `results`. */
export async function visitor(name, { site, seed, pictures, refused }) {
  const dir = path.join(OUT, name); fs.mkdirSync(dir, { recursive: true });
  const { browserContextId } = await cdp('Target.createBrowserContext');
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', browserContextId, downloadPath: dir });
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId, width: 1600, height: 950 });
  const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  let where = 'start', shots = 0, closing = false;
  const page = `(()=>{const T=${CLOCK},t0=Date.now(),D=Date,now=()=>T+(D.now()-t0)/20;window.Date=class extends D{constructor(...a){a.length?super(...a):super(now())}static now(){return Math.floor(now())}};
    const seed=${JSON.stringify(seed || null)};if(seed&&!sessionStorage.__seeded){for(const [k,v] of Object.entries(seed.local))localStorage.setItem(k,v);for(const [k,v] of Object.entries(seed.session))sessionStorage.setItem(k,v);sessionStorage.__seeded=1}
    addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='*,*::before,*::after{animation-duration:1ms!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}';document.head.append(s)})})()`;
  const check = (what, holds, found = '') => { const r = { name, where, what, ok: !!holds, found: String(typeof found === 'object' ? JSON.stringify(found) : found).slice(0, 400) }; results.push(r); if (!r.ok) console.log(`FAIL  ${name} · ${where} · ${what}${r.found ? ' · ' + r.found : ''}`); return r.ok; };
  heard.push((d) => {
    if (d.sessionId !== s || closing) return;
    if (d.method === 'Runtime.exceptionThrown') check('no error in the page', false, d.params.exceptionDetails.exception?.description);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') check('no error in the console', false, d.params.args.map((a) => a.value || a.description).join(' '));
    if (d.method === 'Network.responseReceived' && d.params.response.status >= 400 && !refused?.test(d.params.response.url)) check('no failed request', false, d.params.response.status + ' ' + d.params.response.url);
  });
  for (const m of ['Page', 'Runtime', 'DOM', 'Network']) await cdp(m + '.enable', {}, s);
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: page }, s);
  const js = async (body, ...args) => {
    const r = await cdp('Runtime.evaluate', { expression: `(${typeof body === 'function' ? body : `() => {${body}}`})(${args.map((a) => JSON.stringify(a)).join(',')})`, returnByValue: true, awaitPromise: true }, s);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'the page threw');
    return r.result.value;
  };
  let failing = null;
  const grab = async (scale = 1) => Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', ...(scale < 1 ? { clip: { ...(await js('return {x:scrollX,y:scrollY,width:innerWidth,height:innerHeight}')), scale } } : {}) }, s)).data, 'base64');
  const shot = async (x) => fs.writeFileSync(path.join(dir, `${String(++shots).padStart(2, '0')}-${x}.png`), await grab());
  const until = async (expr, what, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) { const v = await js('return ' + expr); if (v) return v; } await shot('stuck'); throw new Error('waited for ' + what); };
  /** A press of the real mouse on the middle of an element, so a covered or tiny button fails here as it would for a person. */
  const mouse = (type, x, y, held = type !== 'mouseReleased') => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: held ? 1 : 0, clickCount: 1 }, s);
  const middle = (find) => js(`const e=${find};if(!e)return null;e.scrollIntoViewIfNeeded&&!e.ownerSVGElement&&e.scrollIntoViewIfNeeded();const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
  const at = (sel) => (/^[a-z\[#.]/i.test(sel) && !sel.startsWith('[...') && !sel.startsWith('document') ? `document.querySelector(${JSON.stringify(sel)})` : sel);
  const button = (t) => `[...document.querySelectorAll('button')].find(b=>!b.disabled&&b.innerText.replace(/\\s+/g,' ').trim()===${JSON.stringify(t)})`;
  const press = async (sel, what = sel) => {
    const find = at(sel); await until(`(()=>{const e=${find};return e&&!e.disabled&&e.getBoundingClientRect().width>0})()`, what);
    const [x, y] = await middle(find); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(200);
  };
  const drag = async (from, to, hold) => { await mouse('mouseMoved', ...from, false); await mouse('mousePressed', ...from); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await sleep(20); } if (hold) await hold(); await mouse('mouseReleased', ...to); await sleep(200); };
  const type = async (sel, text) => { await js(`const e=${at(sel)};e.focus();e.select()`); await cdp('Input.insertText', { text }, s); await sleep(120); };
  const key = async (k, code, modifiers = 0) => { for (const t of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type: t, key: k, code, modifiers, windowsVirtualKeyCode: k.length === 1 ? k.toUpperCase().charCodeAt(0) : { Escape: 27, Delete: 46 }[k] }, s); await sleep(350); };
  const file = async (sel, f) => { const { root } = await cdp('DOM.getDocument', {}, s), q = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: sel }, s); await cdp('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [path.resolve(f)] }, s); };
  const go = async (h) => { await js(`location.hash='#/${h}'`); await sleep(700); };
  const reload = async () => { await cdp('Page.reload', {}, s); await sleep(300); await until(`document.readyState==='complete'&&!!document.querySelector('aside')`, 'the page again', 60000); await sleep(700); };
  /** Names the screen for the lines that follow, keeps a picture of it, and looks for what a person would notice. */
  const look = async (screen) => { where = screen; await sleep(250); await shot(screen.replace(/\W+/g, '-')); const f = await js(faults); check('looks right', !f.length, f.join(' ; ')); };
  /** The same, and the picture is compared with the approved one. */
  const picture = async (screen) => { await js('return document.fonts.ready.then(()=>1)'); await look(screen); let r; for (let i = 0; i < 4 && !(r <= 12); i++) { if (i) await sleep(700); r = await compare(pictures, name + '-' + screen.replace(/\W+/g, '-'), await still(), dir); if (typeof r === 'string') break; } // a screen caught while it was still being drawn gets another look
    if (r !== null) check('looks as approved', r <= 12, r + (r > 12 ? ' points changed, see changed-*.png' : '')); };
  /** The picture once it stopped changing. */
  const still = async () => { let was = await grab(0.5); for (let i = 0; i < 6; i++) { await sleep(150); const now = await grab(0.5); if (now.equals(was)) break; was = now; } return was; };
  const forbid = async (re, on = true) => { failing = on ? re : null; await cdp('Fetch.' + (on ? 'enable' : 'disable'), {}, s); };
  heard.push((d) => { if (d.sessionId === s && d.method === 'Fetch.requestPaused') { const bad = failing && failing.test(d.params.request.method + ' ' + d.params.request.url); cdp(bad ? 'Fetch.failRequest' : 'Fetch.continueRequest', { requestId: d.params.requestId, ...(bad ? { errorReason: 'ConnectionFailed' } : {}) }, s).catch(() => 0); } });
  const open = async (h = '') => { await cdp('Page.navigate', { url: site + '/' + (h ? '#/' + h : '') }, s); await until(`document.readyState==='complete'&&!!document.querySelector('#root>*')`, 'the page', 60000); await sleep(500); };
  const stored = () => js(`return {local:{...localStorage},session:{...sessionStorage}}`);
  const close = async () => { closing = true; await cdp('Target.disposeBrowserContext', { browserContextId }).catch(() => 0); };
  const step = (n) => press(`[...document.querySelectorAll('[data-step]')].filter(e=>e.closest('[data-wizard]'))[${n}]`, 'step ' + (n + 1));
  return { cdp: (m, p) => cdp(m, p, s), dir, picture, forbid, open, stored, close, check, js, until, press, button, middle, mouse, drag, type, key, file, go, reload, look, shot, step, say: (w) => { where = w; } };
}
