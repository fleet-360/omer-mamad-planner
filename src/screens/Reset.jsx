// איפוס סיסמה: an address, then the code that was sent to it with the new password (server: POST /auth/forgot, /auth/reset)
import { useState } from 'react';
import { sx } from '../ui/dom.jsx';
import { api } from '../services/api.js';

const INPUT = "width:100%;height:50px;padding:0 14px;border:1px solid #C9C6BC;background:#fff;box-shadow:none;font-size:15px;margin-bottom:18px";
const LABEL = "display:block;font-size:13.5px;font-weight:600;color:#333229;margin-bottom:7px";

export default function Reset({ v }) {
  const [email, setEmail] = useState(v.loginEmail || ''), [code, setCode] = useState(''), [password, setPassword] = useState('');
  const [sent, setSent] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = (fn) => async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  const ask = run(async () => setSent(await api.auth.forgot({ email })));
  const save = run(async () => v.enter(await api.auth.reset({ email, code, password })));
  return (
    <div style={sx("flex:1;display:flex;justify-content:center;padding:72px 24px;background:#F4F2ED")}>
      <form data-reset onSubmit={sent ? save : ask} style={sx("width:100%;max-width:440px;align-self:flex-start;background:#fff;border:1px solid #DEDCD5;padding:36px 34px")}>
        <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 10px")}>איפוס סיסמה</h1>
        {sent ? (
          <>
            <p style={sx("font-size:14.5px;color:#55544D;line-height:1.6;margin:0 0 24px")}>אם יש חשבון עם הכתובת הזו, נשלח אליה קוד בן 6 ספרות.</p>
            {sent.devCode ? (
              <div style={sx("background:#FFF8E5;border:1px solid #E3C878;color:#6B5310;padding:10px 14px;font-size:13px;margin-bottom:18px")}>
                <span>מחשב פיתוח, לא נשלח דוא״ל. הקוד:</span>{' '}<b data-dev-code>{sent.devCode}</b>
              </div>
            ) : null}
            <label htmlFor="reset-code" style={sx(LABEL)}>קוד האימות</label>
            <input id="reset-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} style={sx(INPUT + ";font-size:22px;letter-spacing:.3em;text-align:center")} />
            <label htmlFor="reset-pass" style={sx(LABEL)}>סיסמה חדשה</label>
            <input id="reset-pass" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} style={sx(INPUT)} />
          </>
        ) : (
          <>
            <p style={sx("font-size:14.5px;color:#55544D;line-height:1.6;margin:0 0 24px")}>נשלח קוד לכתובת הדואר של החשבון, ואיתו בוחרים סיסמה חדשה.</p>
            <label htmlFor="reset-email" style={sx(LABEL)}>דואר אלקטרוני</label>
            <input id="reset-email" type="email" autoFocus autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} style={sx(INPUT)} />
          </>
        )}
        {error ? <div role="alert" style={sx("background:#FFF5F8;border:1px solid #C2255C;color:#A01B4B;padding:10px 14px;font-size:13.5px;font-weight:600;margin-bottom:16px")}>{error}</div> : null}
        <button type="submit" disabled={busy || (sent ? code.length !== 6 || !password : !email.trim())} className="hv-1" style={sx("width:100%;height:50px;background:#4C6EF5;color:#fff;border:0;font-size:15.5px;font-weight:600;cursor:pointer")}>{busy ? 'בודק…' : sent ? 'שמירה וכניסה' : 'שליחת קוד'}</button>
        <button type="button" onClick={v.closeReset} style={sx("margin-top:18px;border:0;background:none;padding:0;color:#55544D;font-size:13.5px;font-family:inherit;cursor:pointer")}>חזרה להתחברות</button>
      </form>
    </div>
  );
}
