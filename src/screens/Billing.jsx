// חיוב וחשבוניות
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { Fragment, useState } from 'react';
import { sx, tx } from '../ui/dom.jsx';

function RemoveAccount({ v }) {
  const [open, setOpen] = useState(false), [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = (e) => { e.preventDefault(); if (busy || !pass) return; setBusy(true); v.removeAccount(pass).catch((x) => { setBusy(false); setError(x.message); }); };
  return (
    <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px;margin-top:16px")}>
      <div style={sx("font-size:15px;font-weight:600;margin-bottom:6px")}>מחיקת החשבון</div>
      <div style={sx("font-size:13px;color:#4A4943;line-height:1.6;margin-bottom:14px")}>כל השרטוטים, הפרויקטים ופרטי החשבון יימחקו לצמיתות. חשבוניות של תשלומים שבוצעו נשמרות.</div>
      {open ? (
        <form onSubmit={run} style={sx("display:flex;align-items:center;gap:10px;flex-wrap:wrap")}>
          <input data-remove-pass type="password" autoComplete="current-password" aria-label="סיסמה" placeholder="סיסמה" value={pass} onChange={(e) => { setPass(e.target.value); setError(''); }} style={sx("width:220px;height:38px;padding:0 12px;border:1px solid #C9C6BC;background:#fff;font-size:14px")} />
          <button data-remove-account type="submit" disabled={busy || !pass} style={sx("height:38px;padding:0 16px;background:#A01B4B;color:#fff;border:0;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit")}>{busy ? 'מוחק…' : 'למחוק את החשבון'}</button>
          <button type="button" onClick={() => { setOpen(false); setPass(''); setError(''); }} style={sx("height:38px;padding:0 16px;background:#fff;border:1px solid #DEDCD5;font-size:13px;cursor:pointer;font-family:inherit")}>ביטול</button>
          {error ? <span role="alert" style={sx("font-size:13px;color:#A01B4B;font-weight:600")}>{error}</span> : null}
        </form>
      ) : <button data-remove-open className="hv-5" onClick={() => setOpen(true)} style={sx("height:34px;padding:0 14px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;color:#A01B4B;cursor:pointer;font-family:inherit")}>מחיקת החשבון</button>}
    </div>
  );
}

export default function Billing({ v }) {
  return (
    <>
      <div style={sx("flex:1;padding:32px 28px 60px;display:flex;justify-content:center")}>
        <div style={sx("width:100%;max-width:1000px")}>
          {" "}
          <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 24px")}>חיוב וחשבוניות</h1>
          {" "}
          <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin-bottom:16px")}>
            <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px")}>
              {" "}
              <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:10px")}>החבילה הנוכחית</div>
              {" "}
              <div style={sx("font-size:19px;font-weight:600;margin-bottom:14px")}>{tx(v.billing && v.billing.plan ? v.billing.plan.name : 'עוד לא נבחרה חבילה')}</div>
              {" "}
              <button className="hv-5" onClick={v.goPlans} style={sx("height:34px;padding:0 14px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer")}>
                שינוי חבילה
              </button>
              {" "}
            </div>
            <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px")}>
              {" "}
              <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:10px")}>ניצול שרטוטים</div>
              {" "}
              <div style={sx("display:flex;align-items:baseline;gap:5px;margin-bottom:10px")}>
                <span style={sx("font-size:26px;font-weight:600")}>{tx(v.billing ? v.billing.used : 0)}</span>
                <span style={sx("font-size:13px;color:#8C8A82")}>שרטוטים הועלו החודש</span>
              </div>
              {" "}
            </div>
            <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px")}>
              {" "}
              <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:10px")}>אמצעי תשלום</div>
              {" "}
              <div style={sx("font-size:12.5px;color:#4A4943;line-height:1.55;margin-bottom:14px")}>התשלום מתבצע בעמוד המאובטח של חברת הסליקה. פרטי הכרטיס אינם נשמרים במערכת.</div>
              {" "}
              <button className="hv-5" onClick={() => v.go('plans')} style={sx("height:34px;padding:0 14px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer;font-family:inherit")}>שינוי מסלול</button>
              {" "}
            </div>
          </div>
          {" "}
          <div style={sx("background:#fff;border:1px solid #DEDCD5")}>
            {" "}
            <div style={sx("display:grid;grid-template-columns:110px minmax(0,1fr) 110px 90px 90px;gap:12px;padding:11px 18px;border-bottom:1px solid #DEDCD5;font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.06em;color:#8C8A82")}>
              <div>חשבונית</div>
              <div>תיאור</div>
              <div>סכום</div>
              <div>מצב</div>
              <div />
            </div>
            {" "}
            {(v.invoices || []).length ? null : <div style={sx("padding:22px 18px;font-size:13.5px;color:#6B6A63")}>אין עדיין חשבוניות</div>}
            {(v.invoices || []).map((v, i0) => (
              <Fragment key={i0}>
                {" "}
                <div style={sx("display:grid;grid-template-columns:110px minmax(0,1fr) 110px 90px 90px;gap:12px;padding:13px 18px;border-bottom:1px solid #F4F2ED;align-items:center")}>
                  <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:12.5px")}>{tx(v.id)}</div>
                  <div style={sx("font-size:13px")}>{tx(v.desc)}</div>
                  <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:12.5px")}>{tx(v.sum)}</div>
                  <div style={sx(v.stateStyle)}>{tx(v.state)}</div>
                  <div style={sx("text-align:left")}>
                    <a href="#" style={sx("font-size:12px")}>PDF</a>
                  </div>
                </div>
                {" "}
              </Fragment>
            ))}
            {" "}
          </div>
          {v.guest ? null : <RemoveAccount v={v} />}
        </div>
      </div>
    </>
  );
}
