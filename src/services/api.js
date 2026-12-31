// Client-side API layer. Every screen talks to the server only through this file.
// All endpoints live under /api (proxied to the Express server in dev — see vite.config.js).

import { token, expire } from './session.js';

const BASE = import.meta.env.VITE_API_BASE || '/api';

const auth = () => (token() ? { Authorization: 'Bearer ' + token() } : {});
/** The error of a failed answer; 401 on anything but the sign-in itself means the sign-in has ended. */
function failed(res, data, path = '') {
  if (res.status === 401 && !path.startsWith('/auth/')) expire();
  return Object.assign(new Error((data && data.error) || `שגיאת שרת (${res.status})`), { status: res.status });
}
const failure = async (res) => failed(res, await res.json().catch(() => null));

async function request(path, { method = 'GET', body, key } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...auth(),
      ...(key ? { 'x-review-key': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw failed(res, data, path);
  return data;
}

/** PUT the raw file to a storage URL, with progress (fetch has no upload progress, so XHR). */
function putFile(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    for (const [k, v] of Object.entries(auth())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('ההעלאה נכשלה')));
    xhr.onerror = () => reject(new Error('אין חיבור לשרת'));
    xhr.send(file);
  });
}

/** Drawing upload (DWG, DXF or vector PDF): server validates name/size -> browser uploads straight to storage -> server checks the signature */
async function uploadDrawing(file, onProgress) {
  const meta = { name: file.name, size: file.size };
  const s = await request('/uploads/drawing/start', { method: 'POST', body: meta });
  let path = s.path;
  if (s.blob) {
    // Vercel Blob client, loaded only when used (keeps it out of the main bundle)
    const { upload } = await import('@vercel/blob/client');
    const b = await upload('drawings/drawing.' + (s.kind || 'dwg'), file, {
      access: 'private',
      handleUploadUrl: BASE + '/uploads/blob',
      headers: auth(),
      contentType: 'application/octet-stream',
      multipart: file.size > 10 * 1024 * 1024,
      onUploadProgress: (e) => onProgress && onProgress(Math.round(e.percentage)),
    }).catch(() => { throw new Error('ההעלאה נכשלה'); });
    path = b.pathname;
  } else {
    await putFile(BASE + s.uploadUrl, file, onProgress);
  }
  return request('/uploads/drawing', { method: 'POST', body: { name: file.name, path } });
}

/** The ממ״ד rooms of an uploaded drawing. Takes up to a minute or so; a second request while it runs just waits for it. */
async function detectRooms(id, scale, page) {
  for (let i = 0; i < 60; i++) {
    const r = await request(`/uploads/${id}/detect`, { method: 'POST', body: { ...(scale ? { scale } : {}), ...(page != null ? { page } : {}) } });
    if (r.status === 'done') return r;
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  throw new Error('הזיהוי לא הצליח');
}

export const api = {
  health: () => request('/health'),
  auth: {
    login: (body) => request('/auth/login', { method: 'POST', body }),
    signup: (body) => request('/auth/signup', { method: 'POST', body }),
    /** Both answer { verify: true } when the address has to be proven first; this gives the code back -> { token, user } */
    verify: (body) => request('/auth/verify', { method: 'POST', body }),
    /** Always the same answer; the code is in the mail, if the address has an account */
    forgot: (body) => request('/auth/forgot', { method: 'POST', body }),
    reset: (body) => request('/auth/reset', { method: 'POST', body }),
    /** No sign-in screen: an account for this browser. 404 when the server wants people to sign in. */
    guest: () => request('/auth/guest', { method: 'POST', body: {} }),
    logout: () => request('/auth/logout', { method: 'POST', body: {} }),
    removeAccount: (password) => request('/auth/account', { method: 'DELETE', body: { password } }),
  },
  payments: {
    /** returns { orderId, status } (direct) or { redirectUrl } (hosted payment page) */
    checkout: (body) => request('/payments/checkout', { method: 'POST', body }),
  },
  projects: {
    submit: (body) => request('/projects', { method: 'POST', body }),
    list: () => request('/projects'),
    update: (id, body) => request('/projects/' + id, { method: 'PUT', body }),
    remove: (id) => request('/projects/' + id, { method: 'DELETE' }),
  },
  uploads: {
    drawing: uploadDrawing,
    detect: detectRooms,
    get: (id) => request('/uploads/' + id),
    list: () => request('/uploads'),
    remove: (id) => request('/uploads/' + id, { method: 'DELETE' }),
    savePlan: (id, plan) => request(`/uploads/${id}/plan`, { method: 'PUT', body: plan }),
    savePlacement: (id, placement) => request(`/uploads/${id}/placement`, { method: 'PUT', body: placement }),
    /** The picture is fetched with the user's token, so it is handed to <image> as a blob URL. */
    picture: async (id, scale) => {
      const res = await fetch(`${BASE}/uploads/${id}/plan.png?s=${scale}`, { headers: auth() });
      if (!res.ok) throw new Error('תמונת התוכנית לא נטענה');
      return URL.createObjectURL(await res.blob());
    },
  },
  exports: {
    /** The uploaded drawing itself with the placed elements on it, as a DXF file (Blob). Up to a minute or so. */
    plan: async (id, body) => {
      const res = await fetch(`${BASE}/uploads/${id}/dxf`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify(body) });
      if (!res.ok) throw await failure(res);
      return res.blob();
    },
    create: (body) => request('/exports', { method: 'POST', body }),
    /** A produced DWG, read back by the server as DXF text: to check what it holds. */
    readDwg: async (blob) => {
      const res = await fetch(BASE + '/exports/read-dwg', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...auth() }, body: blob });
      if (!res.ok) throw await failure(res);
      return res.text();
    },
    /** The placed elements drawn on the plan, as a DXF file (Blob). */
    dxf: async (body) => {
      const res = await fetch(BASE + '/sample/dxf', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify(body) });
      if (!res.ok) throw await failure(res);
      return res.blob();
    },
  },
  billing: {
    invoices: () => request('/billing/invoices'),
  },
  notes: {
    list: (key) => request('/notes', { key }),
    save: (body, key) => request('/notes', { method: 'PUT', body, key }),
    /** All notes as a CSV file (Blob), ordered by wizard step then question. */
    exportCsv: async (key) => {
      const res = await fetch(BASE + '/notes/export.csv', { headers: { ...auth(), ...(key ? { 'x-review-key': key } : {}) } });
      if (!res.ok) throw await failure(res);
      return res.blob();
    },
  },
};
