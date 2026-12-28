// Who is signed in, and what this browser keeps of their work. "Remember me" keeps the sign-in in localStorage;
// without it, it lives in sessionStorage and ends with the tab.
const KEEP = ['omer-review', 'omer-tour', 'omer-move-help']; // the browser's own, not a customer's
const stores = () => { try { return [sessionStorage, localStorage]; } catch { return []; } };
const read = (k) => { for (const s of stores()) { const v = s.getItem(k); if (v) return v; } return ''; };
const drop = (k) => stores().forEach((s) => s.removeItem(k));

export const token = () => read('omer-token');
export const user = () => { try { return token() ? JSON.parse(read('omer-user')) || null : null; } catch { return null; } };

/** Everything a customer left in this browser: drafts, plans, approvals. */
export function wipe() {
  for (const s of stores()) for (const k of Object.keys(s)) if (k.startsWith('omer-') && !KEEP.includes(k)) s.removeItem(k);
}
/** r = {token, user} from the server. -> true when another customer worked here before: their work was wiped, reload the page. */
export function start(r, remember = true) {
  const owner = read('omer-owner'), other = !!owner && owner !== String(r.user.id);
  if (other) wipe();
  drop('omer-token'); drop('omer-user');
  try {
    const s = remember ? localStorage : sessionStorage;
    s.setItem('omer-token', r.token);
    s.setItem('omer-user', JSON.stringify(r.user));
    localStorage.setItem('omer-owner', String(r.user.id));
  } catch { /* storage blocked: signed in until the page is closed is not possible */ }
  return other;
}
/** The server no longer accepts the sign-in. The work stays, for the same customer to come back to. */
export function expire() {
  if (!token()) return;
  drop('omer-token'); drop('omer-user');
  window.dispatchEvent(new Event('omer-signed-out'));
}
