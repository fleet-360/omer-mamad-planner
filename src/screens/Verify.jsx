// אימות דוא״ל: the code that was sent to the address. An account opens only after it (server: POST /auth/verify)
import { sx } from '../ui/dom.jsx';

export default function Verify({ v }) {
  const V = v.verify;
  return (
    <div style={sx("flex:1;display:flex;justify-content:center;padding:72px 24px;background:#F4F2ED")}>
      <form data-verify onSubmit={e => { e.preventDefault(); V.submit(); }} style={sx("width:100%;max-width:440px;align-self:flex-start;background:#fff;border:1px solid #DEDCD5;padding:36px 34px")}>
        <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 10px")}>אימות הדואר האלקטרוני</h1>
        <p style={sx("font-size:14.5px;color:#55544D;line-height:1.6;margin:0 0 24px")}>
          <span>שלחנו קוד בן 6 ספרות לכתובת</span>{' '}<b dir="ltr">{V.email}</b>
        </p>
        {V.devCode ? (
          <div style={sx("background:#FFF8E5;border:1px solid #E3C878;color:#6B5310;padding:10px 14px;font-size:13px;margin-bottom:18px")}>
            <span>מחשב פיתוח, לא נשלח דוא״ל. הקוד:</span>{' '}<b data-dev-code>{V.devCode}</b>
          </div>
        ) : null}
        <label htmlFor="verify-code" style={sx("display:block;font-size:13.5px;font-weight:600;color:#333229;margin-bottom:7px")}>קוד האימות</label>
        <input id="verify-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" value={V.code} onChange={e => V.setCode(e.target.value)}
          style={sx("width:100%;height:54px;padding:0 14px;border:1px solid #C9C6BC;background:#fff;box-shadow:none;font-size:24px;letter-spacing:.3em;text-align:center;margin-bottom:18px")} />
        {V.error ? <div role="alert" style={sx("background:#FFF5F8;border:1px solid #C2255C;color:#A01B4B;padding:10px 14px;font-size:13.5px;font-weight:600;margin-bottom:16px")}>{V.error}</div> : null}
        {V.note ? <div role="status" style={sx("font-size:13.5px;color:#2F6F4E;margin-bottom:16px")}>{V.note}</div> : null}
        <button type="submit" disabled={V.busy} className="hv-1" style={sx("width:100%;height:50px;background:#4C6EF5;color:#fff;border:0;font-size:15.5px;font-weight:600;cursor:pointer")}>{V.busy ? 'בודק…' : 'אישור'}</button>
        <div style={sx("display:flex;justify-content:space-between;margin-top:18px;font-size:13.5px")}>
          <button type="button" onClick={V.resend} style={sx("border:0;background:none;padding:0;color:#4C6EF5;font-size:13.5px;font-weight:600;font-family:inherit;cursor:pointer")}>שליחת קוד חדש</button>
          <button type="button" onClick={V.cancel} style={sx("border:0;background:none;padding:0;color:#55544D;font-size:13.5px;font-family:inherit;cursor:pointer")}>חזרה</button>
        </div>
      </form>
    </div>
  );
}
