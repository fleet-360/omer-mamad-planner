// פרויקטים: the system's home after login. Not in the original design. Only the signed-in customer's own drawings;
// a new account starts empty, with the sample plan one click away.
import { useState } from 'react';
import { sx } from '../ui/dom.jsx';
import { dayTime, titleOf } from '../app/title.js';
import Order from './Order.jsx';

const TH = "padding:10px 16px;font-size:11.5px;font-weight:600;color:#6B6A63;text-align:start;border-bottom:1px solid #DEDCD5;background:#FBFAF8";
const TD = "padding:14px 16px;font-size:13.5px;color:#4A4943;border-bottom:1px solid #EDEBE4;text-align:start";
const NAME = "border:0;background:none;padding:0;color:#1A1A17;font-size:13.5px;font-weight:600;cursor:pointer;font-family:inherit;text-align:start";
const MAIN = "height:44px;padding:0 22px;background:#4C6EF5;color:#fff;border:0;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit";
const LINK = "border:0;background:none;padding:0;color:#4C6EF5;font-size:13.5px;font-weight:600;cursor:pointer;font-family:inherit;text-decoration:underline;text-underline-offset:3px";

/** Deleting asks once more in the same place, and says that it cannot be undone. */
function Remove({ p, what }) {
  const [step, setStep] = useState(''), [error, setError] = useState('');
  const run = () => { setStep('busy'); p.remove().catch(e => { setStep('ask'); setError(e.message); }); };
  if (!step) return <button data-remove onClick={() => setStep('ask')} style={sx("border:0;background:none;padding:0;color:#A01B4B;font-size:13px;cursor:pointer;font-family:inherit")}>מחיקה</button>;
  return (
    <div style={sx("display:flex;flex-direction:column;gap:7px;font-size:12.5px;color:#4A4943")}>
      <span>{error || what + ' יימחקו לצמיתות'}</span>
      <span style={sx("display:flex;gap:8px")}>
        <button data-remove-yes disabled={step === 'busy'} onClick={run} style={sx("height:30px;padding:0 12px;background:#A01B4B;color:#fff;border:0;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit")}>{step === 'busy' ? 'מוחק…' : 'למחוק'}</button>
        <button onClick={() => { setStep(''); setError(''); }} style={sx("height:30px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer;font-family:inherit")}>ביטול</button>
      </span>
    </div>
  );
}

const Empty = ({ v }) => (
  <div data-empty style={sx("background:#fff;border:1px solid #DEDCD5;padding:64px 24px;display:flex;flex-direction:column;align-items:center;text-align:center")}>
    <h2 style={sx("font-size:20px;font-weight:600;margin:0 0 8px")}>אין עדיין פרויקטים</h2>
    <p style={sx("font-size:14px;color:#55544D;line-height:1.6;margin:0 0 24px;max-width:460px")}>ממלאים שאלון קצר, מעלים את השרטוט, ומקבלים תכנון ובדיקה של רכיבי הממ״ד.</p>
    <button className="hv-1" onClick={v.newProject} style={sx(MAIN)}>+ פרויקט חדש</button>
    <button data-try-sample onClick={v.trySample} style={sx(LINK + ";margin-top:20px")}>לנסות על תוכנית לדוגמה</button>
  </div>
);

/** The project by name; without one, by what is known of it, in grey, and the way to give it a name. */
function Title({ p, file }) {
  const own = (p.name || '').trim();
  return (
    <div style={sx("display:flex;flex-direction:column;align-items:flex-start;gap:3px")}>
      <button data-title style={sx(NAME + (own ? '' : ';color:#6B6A63;font-weight:500'))}><bdi>{titleOf({ ...p, file })}</bdi></button>
      {own || !p.setName ? null : <button data-set-name onClick={(e) => { e.stopPropagation(); p.setName(); }} style={sx("border:0;background:none;padding:0;color:#4C6EF5;font-size:12px;cursor:pointer;font-family:inherit")}>+ הוספת שם</button>}
    </div>
  );
}

export default function Projects({ v }) {
  const count = (v.draft ? 1 : 0) + v.waiting.length + v.myPlans.length;
  const empty = !v.draft && !v.myPlans.length && !v.waiting.length;
  return (
    <div style={sx("flex:1;padding:32px 28px 60px;display:flex;justify-content:center")}>
      <div style={sx("width:100%;max-width:1120px")}>
        <div style={sx("display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:20px")}>
          <div>
            <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 4px")}>פרויקטים</h1>
            <div style={sx("font-size:13px;color:#6B6A63")}>{[count === 1 ? 'פרויקט אחד' : count + ' פרויקטים', v.office].filter(Boolean).join(' · ')}</div>
          </div>
          {empty ? null : (
            <div style={sx("display:flex;gap:10px")}>
              {v.myPlans.length ? <button data-order-open aria-expanded={!!v.order} onClick={v.toggleOrder} style={sx("height:44px;padding:0 18px;background:#fff;color:#1A1A17;border:1px solid #DEDCD5;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit")}>סיכום הזמנה</button> : null}
              <button className="hv-1" onClick={v.newProject} style={sx(MAIN)}>+ פרויקט חדש</button>
            </div>
          )}
        </div>
        {empty ? <Empty v={v} /> : (
          <>
            <div style={sx("background:#fff;border:1px solid #DEDCD5;overflow:hidden")}>
              <table style={sx("width:100%;border-collapse:collapse")}>
                <thead>
                  <tr>
                    <th style={sx(TH)}>פרויקט</th><th style={sx(TH)}>שרטוט</th><th style={sx(TH)}>כתובת</th><th style={sx(TH)}>נוצר</th>
                    <th style={sx(TH + ";text-align:end")}>ממ״דים</th><th style={sx(TH)}>סטטוס</th><th style={sx(TH + ";width:190px")} />
                  </tr>
                </thead>
                <tbody>
                  {v.draft ? (
                    <tr data-draft className="hv-4" onClick={v.draft.open} style={sx("cursor:pointer")}>
                      <td style={sx(TD)}><Title p={v.draft} file={v.draft.drawings} /></td>
                      <td style={sx(TD)}><bdi>{v.draft.drawings || 'עוד לא הועלה'}</bdi></td>
                      <td style={sx(TD)}>{v.draft.addr || '—'}</td>
                      <td style={sx(TD)}>—</td>
                      <td style={sx(TD + ";text-align:end")}>—</td>
                      <td style={sx(TD)}>שאלון בטיוטה</td>
                      <td style={sx(TD)} onClick={e => e.stopPropagation()}><Remove p={v.draft} what="הטיוטה והשרטוטים שהועלו בה" /></td>
                    </tr>
                  ) : null}
                  {v.waiting.map(p => (
                    <tr key={p.id} data-waiting className="hv-4" onClick={p.open} style={sx("cursor:pointer")}>
                      <td style={sx(TD)}><Title p={p} file={p.drawings} /></td>
                      <td style={sx(TD)}><bdi>{p.drawings || 'עוד לא הועלה'}</bdi></td>
                      <td style={sx(TD)}>{p.addr || '—'}</td>
                      <td style={sx(TD + ";white-space:nowrap")}><bdi>{dayTime(p.at) || '—'}</bdi></td>
                      <td style={sx(TD + ";text-align:end")}>—</td>
                      <td style={sx(TD)}>{p.drawings ? 'הממ״דים עוד לא אושרו' : 'חסר שרטוט'}</td>
                      <td style={sx(TD)} onClick={e => e.stopPropagation()}><Remove p={p} what="פרטי הפרויקט והשרטוטים שלו" /></td>
                    </tr>
                  ))}
                  {v.myPlans.map(p => {
                    const color = v.statuses.find(s => s.k === p.statusKey).color;
                    return (
                      <tr key={p.id} data-plan={p.id} className="hv-4" onClick={p.open} style={sx("cursor:pointer")}>
                        <td style={sx(TD)}><Title p={{ ...p, name: p.project }} file={p.name} /></td>
                        <td style={sx(TD)}><bdi>{p.name}</bdi></td>
                        <td style={sx(TD)}>{p.addr || '—'}</td>
                        <td style={sx(TD + ";white-space:nowrap")}><bdi>{dayTime(p.at) || '—'}</bdi></td>
                        <td style={sx(TD + ";text-align:end;font-variant-numeric:tabular-nums")}>{p.rooms ?? '—'}</td>
                        <td style={sx(TD)}>
                          <span style={sx("display:inline-flex;align-items:center;gap:6px")}>
                            <span style={sx("width:7px;height:7px;border-radius:50%;background:" + color)} />
                            <select data-status value={p.statusKey} onClick={e => e.stopPropagation()} onChange={e => p.setStatus(e.target.value)} title="סטטוס השרטוט"
                              style={sx("height:28px;padding:0 6px;border:1px solid #DEDCD5;background:#fff;font-size:12.5px;font-family:inherit;color:" + color)}>
                              {v.statuses.map(o => <option key={o.k} value={o.k}>{o.label}</option>)}
                            </select>
                          </span>
                        </td>
                        <td style={sx(TD)} onClick={e => e.stopPropagation()}><Remove p={p} what="השרטוט וכל התכנון עליו" /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {v.order ? <Order o={v.order} /> : null}
            <button data-try-sample onClick={v.trySample} style={sx(LINK + ";margin-top:16px")}>לנסות על תוכנית לדוגמה</button>
          </>
        )}
      </div>
    </div>
  );
}
