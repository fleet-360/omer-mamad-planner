// What a person would notice on a screen, whatever the screen is. Used by walk.mjs.

/** Runs inside the page. -> what is wrong with the way it looks, one line each */
export function faults() {
  const out = [], say = (kind, t) => { const l = kind + ': ' + t.replace(/\s+/g, ' ').trim().slice(0, 60); if (!out.includes(l)) out.push(l); };
  const css = (e) => getComputedStyle(e), W = innerWidth, H = innerHeight;
  if (document.documentElement.scrollWidth > W + 1) say('the page is wider than the window', String(document.documentElement.scrollWidth - W));
  const bad = document.body.innerText.match(/.{0,20}\b(undefined|NaN|Infinity|null)\b.{0,20}|.{0,20}\[object.{0,20}/); if (bad) say('broken text', bad[0]);
  const free = document.createElement('style'); free.textContent = '*{pointer-events:auto!important}'; document.head.append(free); // so that labels which let the mouse through are found too
  const kin = (a, b) => a && b && (a.contains(b) || b.contains(a));
  // a label on the drawing may pass under a floating button, as the drawing does; under the card that is about it, it may not
  const over = (r) => [...document.querySelectorAll('[data-sel-card]')].some((c) => { const b = c.getBoundingClientRect(); return Math.min(r.right, b.right) - Math.max(r.left, b.left) > 4 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 4; });
  const texts = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, e = n.parentElement; if (!n.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || /^(SCRIPT|STYLE|OPTION|TITLE)$/i.test(e.tagName)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 4 || r.height < 6 || r.left < 0 || r.right > W || r.top < 0 || r.bottom > H) continue;
      const y = r.top + r.height / 2, shown = [r.left + 2, r.left + r.width / 2, r.right - 2].map((x) => kin(e, document.elementFromPoint(x, y)));
      if (shown.some(Boolean)) { texts.push([n, e, r]); if (!shown.every(Boolean) && (!e.ownerSVGElement || over(r))) say('text partly covered', n.data); }
    }
    const box = e.closest('button') || e, c = css(e); if (/hidden|clip/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1 && !(c.textOverflow === 'ellipsis' && e.closest('[title]'))) say('cut text', n.data);
    if (box.tagName === 'BUTTON' && box.scrollWidth > box.clientWidth + 2) say('text wider than its button', n.data);
  }
  texts.forEach(([n, , a], i) => texts.slice(i + 1).forEach(([m, , b]) => { if (n !== m && n.data.trim().length > 1 && m.data.trim().length > 1 && (!n.parentElement.ownerSVGElement === !m.parentElement.ownerSVGElement || over(a) || over(b)) && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 5) say('text over text', n.data.trim().slice(0, 28) + ' / ' + m.data); }));
  free.remove();
  for (const b of document.querySelectorAll('button, a[href], select, input:not([type=file]):not([hidden])')) {
    const r = b.getBoundingClientRect(); if (!b.checkVisibility() || r.width < 1 || r.height < 1) continue;
    const name = (b.innerText || b.getAttribute('aria-label') || b.title || b.placeholder || (b.labels && b.labels[0]?.innerText) || '').trim(); if (!name) say('a control without a name', b.outerHTML);
    if (r.left < 0 || r.top < 0 || r.right > W || r.bottom > H) continue;
    if (!b.disabled && !kin(b, document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && !(b.labels && [...b.labels].some((l) => l.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))))) say('a covered control', name || b.outerHTML);
  }
  return out;
}

const SKIP = /מחיקה|מחק|הסרה|התנתק|יציאה|תשלום/; // these end the visit
const THERE = /^(התאם למסך|חזרה לבעיה)$/; // nothing to do when the view is there already

/** Presses every button of a screen once. -> the names of those after which nothing changed */
export async function crawl(u, screen) {
  const seen = [], dead = [];
  const state = () => u.js(`const f=document.activeElement;return location.hash+document.body.innerHTML.length+'|'+[...document.querySelectorAll('svg[viewBox],[style*=transform]')].map(e=>e.getAttribute('viewBox')+e.getAttribute('style')).join()+[...document.querySelectorAll('*')].filter(e=>e.scrollTop).map(e=>e.scrollTop).join()+[...document.querySelectorAll('input,select')].map(e=>e.value+e.checked).join()+document.body.innerText`);
  for (let i = 0; i < 60; i++) {
    const next = await u.js((done, skip) => {
      const name = (b) => (b.innerText || b.getAttribute('aria-label') || b.title || '').replace(/\s+/g, ' ').trim().replace(/\d+/g, '#');
      const list = [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return !b.disabled && r.width && b.checkVisibility() && !done.includes(name(b)) && !new RegExp(skip).test(name(b)); });
      const b = list[0]; if (!b) return null; b.scrollIntoViewIfNeeded(); const r = b.getBoundingClientRect();
      return { name: name(b), at: [r.x + r.width / 2, r.y + r.height / 2], on: b.getAttribute('aria-pressed') === 'true' || !!b.getAttribute('aria-current') || !!b.closest('aside') };
    }, seen, SKIP.source);
    if (!next) break; seen.push(next.name);
    const was = await state(); await u.mouse('mousePressed', ...next.at); await u.mouse('mouseReleased', ...next.at); await new Promise((r) => setTimeout(r, 450));
    if (!next.on && !THERE.test(next.name) && await state() === was) dead.push(next.name);
    if (await u.js('return location.hash') !== '#/' + screen) await u.go(screen);
  }
  return dead;
}
