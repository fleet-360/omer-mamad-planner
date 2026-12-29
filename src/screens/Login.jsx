// התחברות
// Variant A was redesigned on 2026-12-28 (a generic drawing with real placement); variant B is still the approved design.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { useState } from 'react';
import { sx } from '../ui/dom.jsx';
import LoginPlan from '../ui/LoginPlan.jsx';
import { INTRO_TEXT } from '../app/flow.js';

const STEPS = [
  ['העלאת השרטוט', 'DWG, DXF או PDF וקטורי. המערכת מזהה את הממ״דים והאדריכל מאשר.'],
  ['תכנון ובדיקה', 'מיקום מוצע לעומר ולמעברים, ובדיקה מול הנחיות פיקוד העורף.'],
  ['הפקת הנספח', 'קובצי DWG, DXF ו‑PDF מוכנים להגשה.'],
];

/** The entry page while there are no accounts: Oren's explanation and one way in. The office's details are the next step. */
const Welcome = ({ v }) => (
  <div style={sx("width:100%;max-width:440px")}>
    <div style={sx("display:flex;align-items:center;gap:12px;margin-bottom:36px")}>
      <div style={sx("width:32px;height:32px;border:2.5px solid #1A1A17;position:relative")}>
        <div style={sx("position:absolute;inset:5px;background:#4C6EF5;border-radius:4px")} />
      </div>
      <div style={sx("font-size:17px;font-weight:600")}>התקן עומר · תכנון ממ״ד</div>
    </div>
    <h1 style={sx("font-size:32px;font-weight:600;letter-spacing:-.02em;line-height:1.2;margin:0 0 20px")}>תכנון ממ״ד עם התקן עומר</h1>
    {INTRO_TEXT.split('\n').map(line => <p key={line} style={sx("font-size:15px;color:#4A4943;line-height:1.6;margin:0 0 14px")}>{line}</p>)}
    <button type="button" data-start onClick={v.start} className="hv-1" style={sx("width:100%;height:52px;margin-top:16px;background:#4C6EF5;color:#fff;border:0;font-size:16px;font-weight:600;cursor:pointer")}>
      התחלת פרויקט
    </button>
  </div>
);

export default function Login({ v }) {
  const [showPass, setShowPass] = useState(false);
  return (
    <>
      <div style={sx("flex:1;display:flex;flex-direction:column")}>
        {v.brandA ? (
          <>
            <div style={sx("flex:1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)")}>
              <div style={sx("background:#fff;display:flex;align-items:center;justify-content:center;padding:48px 40px")}>
                {v.guest ? <Welcome v={v} /> : <form onSubmit={e => { e.preventDefault(); v.doLogin(); }} style={sx("width:100%;max-width:400px")}>
                  <div style={sx("display:flex;align-items:center;gap:12px;margin-bottom:44px")}>
                    <div style={sx("width:32px;height:32px;border:2.5px solid #1A1A17;position:relative")}>
                      <div style={sx("position:absolute;inset:5px;background:#4C6EF5;border-radius:4px")} />
                    </div>
                    <div style={sx("font-size:17px;font-weight:600")}>התקן עומר · תכנון ממ״ד</div>
                  </div>
                  <h1 style={sx("font-size:32px;font-weight:600;letter-spacing:-.02em;line-height:1.2;margin:0 0 10px")}>התחברות למערכת</h1>
                  <p style={sx("font-size:15px;color:#55544D;line-height:1.55;margin:0 0 32px")}>
                    תכנון ובדיקה של התקן עומר והמעברים בממ״ד, על גבי שרטוט האדריכל.
                  </p>
                  <label htmlFor="login-email" style={sx("display:block;font-size:13.5px;font-weight:600;color:#333229;margin-bottom:7px")}>דואר אלקטרוני</label>
                  <input id="login-email" type="email" autoComplete="username" value={v.loginEmail} onChange={v.setLoginEmail} style={sx("width:100%;height:50px;padding:0 14px;border:1px solid #C9C6BC;background:#fff;box-shadow:none;font-size:15px;margin-bottom:20px")} />
                  <label htmlFor="login-pass" style={sx("display:block;font-size:13.5px;font-weight:600;color:#333229;margin-bottom:7px")}>סיסמה</label>
                  <div style={sx("position:relative;margin-bottom:18px")}>
                    <input id="login-pass" type={showPass ? 'text' : 'password'} autoComplete="current-password" value={v.loginPass} onChange={v.setLoginPass} style={sx("width:100%;height:50px;padding-inline:14px 52px;border:1px solid #C9C6BC;background:#fff;box-shadow:none;font-size:15px")} />
                    <button type="button" className="hv-3" onClick={() => setShowPass(!showPass)} aria-pressed={showPass} aria-label={showPass ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'} title={showPass ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
                      style={sx("position:absolute;inset-inline-end:5px;top:5px;width:40px;height:40px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;color:#6B6A63;cursor:pointer")}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
                        <circle cx="12" cy="12" r="3" />
                        {showPass ? <path d="M4 20 20 4" /> : null}
                      </svg>
                    </button>
                  </div>
                  <label style={sx("display:inline-flex;align-items:center;gap:8px;color:#4A4943;cursor:pointer;margin-bottom:26px;font-size:14px")}>
                    <input type="checkbox" checked={v.loginKeep} onChange={v.setLoginKeep} style={sx("width:17px;height:17px;margin:0;accent-color:#4C6EF5")} />
                    זכור אותי
                  </label>
                  <button type="button" data-forgot onClick={v.openReset} style={sx("float:inline-end;border:0;background:none;padding:0;color:#4C6EF5;font-size:14px;font-weight:600;font-family:inherit;cursor:pointer")}>שכחתי סיסמה</button>
                  {v.loginError ? <div role="alert" style={sx("background:#FFF5F8;border:1px solid #C2255C;color:#A01B4B;padding:10px 14px;font-size:13.5px;font-weight:600;margin-bottom:16px;box-shadow:none")}>{v.loginError}</div> : null}
                  <button type="submit" disabled={v.loginBusy} className="hv-1" style={sx("width:100%;height:52px;background:#4C6EF5;color:#fff;border:0;font-size:16px;font-weight:600;cursor:pointer")}>
                    {v.loginBusy ? 'מתחבר…' : 'כניסה'}
                  </button>
                  <div style={sx("text-align:center;margin-top:22px;font-size:14px;color:#55544D")}>
                    {"אין לך חשבון? "}
                    <a href="#" onClick={v.goSignup} style={sx("font-weight:600;text-decoration:underline;text-underline-offset:3px")}>הרשמה</a>
                  </div>
                </form>}
              </div>
              <div style={sx("background:#F4F2ED;border-inline-start:1px solid #DEDCD5;display:flex;align-items:center;justify-content:center;padding:40px 48px;min-width:0")}>
                <div style={sx("width:100%;max-width:860px")}>
                  <LoginPlan />
                  <h2 style={sx("font-size:28px;font-weight:600;line-height:1.25;letter-spacing:-.01em;margin:30px 0 22px")}>מעלים שרטוט, מקבלים נספח ממ״ד להגשה</h2>
                  <ol style={sx("list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:26px")}>
                    {STEPS.map(([title, text], i) => (
                      <li key={title} style={sx("display:flex;gap:12px;align-items:flex-start")}>
                        <span style={sx("flex:none;width:28px;height:28px;border-radius:999px;background:#4C6EF5;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:600")}>{i + 1}</span>
                        <div>
                          <div style={sx("font-size:15.5px;font-weight:600;line-height:28px")}>{title}</div>
                          <div style={sx("font-size:13.5px;color:#55544D;line-height:1.5")}>{text}</div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </>
        ) : null}
        {v.brandB ? (
          <>
            <div style={sx("flex:1;display:flex;align-items:center;justify-content:center;padding:60px 24px;min-height:calc(100vh - 52px);background:#F4F2ED")}>
              <div style={sx("width:100%;max-width:440px")}>
                {" "}
                <div style={sx("text-align:center;margin-bottom:26px")}>
                  {" "}
                  <div style={sx("width:44px;height:44px;border:3px solid #1A1A17;margin:0 auto 16px;position:relative")}>
                    <div style={sx("position:absolute;inset:6px;background:#4C6EF5")} />
                  </div>
                  {" "}
                  <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.14em;color:#8C8A82")}>OMER · MAMAD PLANNING</div>
                  {" "}
                </div>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:34px 32px")}>
                  {" "}
                  <h1 style={sx("font-size:22px;font-weight:600;margin:0 0 4px;text-align:center")}>התחברות</h1>
                  {" "}
                  <p style={sx("font-size:13px;color:#6B6A63;margin:0 0 26px;text-align:center")}>מערכת תכנון פרטי ממ״ד — התקן עומר המקורי</p>
                  {" "}
                  <label style={sx("display:block;font-size:12px;font-weight:500;color:#4A4943;margin-bottom:6px")}>דואר אלקטרוני</label>
                  {" "}
                  <input type="email" value={v.loginEmail} onChange={v.setLoginEmail} style={sx("width:100%;height:42px;padding:0 12px;border:1px solid #DEDCD5;background:#FBFAF8;font-size:14px;margin-bottom:14px")} />
                  {" "}
                  <label style={sx("display:block;font-size:12px;font-weight:500;color:#4A4943;margin-bottom:6px")}>סיסמה</label>
                  {" "}
                  <input type="password" value={v.loginPass} onChange={v.setLoginPass} style={sx("width:100%;height:42px;padding:0 12px;border:1px solid #DEDCD5;background:#FBFAF8;font-size:14px;margin-bottom:20px")} />
                  {" "}
                  <button className="hv-2" onClick={v.doLogin} style={sx("width:100%;height:44px;background:#1A1A17;color:#fff;border:0;font-size:14px;font-weight:500;cursor:pointer")}>
                    כניסה
                  </button>
                  {" "}
                  <div style={sx("text-align:center;margin-top:16px;font-size:13px;color:#6B6A63")}>
                    {"חדש כאן? "}
                    <a href="#" onClick={v.goSignup}>פתיחת חשבון</a>
                  </div>
                  {" "}
                </div>
                {" "}
                <div style={sx("display:flex;justify-content:center;gap:16px;margin-top:22px;font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#A8A69C;flex-wrap:wrap")}>
                  <span>V4-IN</span>
                  <span>V4-OUT</span>
                  <span>OMER-U</span>
                  <span>AC-8×2</span>
                  <span>SPR</span>
                  <span>CBL</span>
                </div>
                {" "}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
