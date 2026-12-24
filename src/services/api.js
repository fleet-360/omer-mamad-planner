// Client-side API layer. Every screen talks to the server only through this file.
// All endpoints live under /api (proxied to the Express server in dev — see vite.config.js).

const BASE = import.meta.env.VITE_API_BASE || '/api';

function token() {
  try { return localStorage.getItem('omer-token') || ''; } catch { return ''; }
}

async function request(path, { method = 'GET', body, key } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token() ? { Authorization: 'Bearer ' + token() } : {}),
      ...(key ? { 'x-review-key': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new Error((data && data.error) || `שגיאת שרת (${res.status})`);
  return data;
}

function saveToken(r) {
  if (r && r.token) { try { localStorage.setItem('omer-token', r.token); } catch { /* ignore */ } }
  return r;
}

/** PUT the raw file to a storage URL, with progress (fetch has no upload progress, so XHR). */
function putFile(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('ההעלאה נכשלה')));
    xhr.onerror = () => reject(new Error('אין חיבור לשרת'));
    xhr.send(file);
  });
}

/** DWG upload: server validates name/size -> browser uploads straight to storage -> server checks the DWG signature */
async function uploadDrawing(file, onProgress) {
  const meta = { name: file.name, size: file.size };
  const s = await request('/uploads/drawing/start', { method: 'POST', body: meta });
  let path = s.path;
  if (s.blob) {
    // Vercel Blob client, loaded only when used (keeps it out of the main bundle)
    const { upload } = await import('@vercel/blob/client');
    const b = await upload('drawings/drawing.dwg', file, {
      access: 'private',
      handleUploadUrl: BASE + '/uploads/blob',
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
async function detectRooms(id) {
  for (let i = 0; i < 60; i++) {
    const r = await request(`/uploads/${id}/detect`, { method: 'POST' });
    if (r.status === 'done') return r;
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  throw new Error('הזיהוי לא הצליח');
}

export const api = {
  health: () => request('/health'),
  auth: {
    login: (body) => request('/auth/login', { method: 'POST', body }).then(saveToken),
    signup: (body) => request('/auth/signup', { method: 'POST', body }).then(saveToken),
  },
  payments: {
    /** returns { orderId, status } (direct) or { redirectUrl } (hosted payment page) */
    checkout: (body) => request('/payments/checkout', { method: 'POST', body }),
  },
  projects: {
    submit: (body) => request('/projects', { method: 'POST', body }),
  },
  uploads: {
    drawing: uploadDrawing,
    detect: detectRooms,
  },
  exports: {
    create: (body) => request('/exports', { method: 'POST', body }),
    /** The placed elements drawn on the plan, as a DXF file (Blob). */
    dxf: async (body) => {
      const res = await fetch(BASE + '/dxf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `שגיאת שרת (${res.status})`);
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
      const res = await fetch(BASE + '/notes/export.csv', { headers: key ? { 'x-review-key': key } : {} });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `שגיאת שרת (${res.status})`);
      return res.blob();
    },
  },
};
