// תקן ובדיקות: what the system checks for each element, and the one preference of the files.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { sx, tx } from '../ui/dom.jsx';
import ElementIcon from '../ui/ElementIcon.jsx';
import { DOCUMENTS, DOCS_CHECKED } from '../app/documents.js';

const KIND = {
  block: ['חוסם', 'background:#FCEFF3;color:#A01B4B', 'אי אפשר לאשר את הממ״ד עד לתיקון'],
  warn: ['אזהרה', 'background:#FFF4E6;color:#B84300', 'האדריכל בודק ומאשר'],
  auto: ['אוטומטי', 'background:#EEF6F1;color:#2F6F4E', 'המערכת קובעת את הערך בעצמה'],
  none: ['לא נבדק', 'background:#F4F2ED;color:#5F5D56', 'באחריות האדריכל'],
};
const CARD = 'background:#fff;border:1px solid #DEDCD5;padding:18px 22px';
const Chip = ({ k }) => <span data-kind={k} style={sx("flex:none;min-width:62px;text-align:center;font-size:11.5px;font-weight:600;padding:3px 9px;border-radius:999px;" + KIND[k][1])}>{KIND[k][0]}</span>;

export default function Settings({ v }) {
  return (
    <div style={sx("flex:1;padding:28px 28px 60px;display:flex;justify-content:center")}>
      <div style={sx("width:100%;max-width:900px")}>
        <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 6px")}>תקן ובדיקות</h1>
        <p style={sx("font-size:13.5px;color:#6B6A63;margin:0 0 16px")}>הכללים שלפיהם המערכת מציבה ובודקת כל רכיב. הם קבועים ואינם ניתנים לשינוי.{' '}
          <button data-docs-go onClick={() => document.getElementById('documents').scrollIntoView({ behavior: 'smooth' })} style={sx("border:0;background:none;padding:0;font:inherit;font-weight:600;color:#4C6EF5;cursor:pointer")}>למסמכים הרשמיים</button></p>
        <div style={sx("display:flex;flex-wrap:wrap;gap:8px 20px;margin-bottom:18px")}>
          {Object.keys(KIND).map((k) => <span key={k} style={sx("display:inline-flex;align-items:center;gap:7px;font-size:12.5px;color:#4A4943")}><Chip k={k} />{KIND[k][2]}</span>)}
        </div>
        <div style={sx("display:flex;flex-direction:column;gap:14px")}>
          {v.standards.map((g) => (
            <section key={g.label} data-standard={g.t || ''} style={sx(CARD)}>
              <h2 style={sx("display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600;margin:0 0 8px")}>{g.t ? <ElementIcon t={g.t} color={g.color} size={28} /> : null}{tx(g.label)}</h2>
              {g.rows.map((r) => (
                <div key={r.name} style={sx("display:grid;grid-template-columns:150px minmax(0,1fr) auto;gap:14px;align-items:start;padding:10px 0;border-top:1px solid #F4F2ED")}>
                  <div style={sx("font-size:13px;font-weight:600;line-height:1.5")}>{tx(r.name)}</div>
                  <div>
                    <div style={sx("font-size:13px;line-height:1.5;color:#1A1A17")}>{tx(r.text)}</div>
                    {r.source ? <div style={sx("font-size:11.5px;line-height:1.5;color:#6B6A63;margin-top:2px")}>מקור: {tx(r.source)}</div> : null}
                  </div>
                  <Chip k={r.kind} />
                </div>
              ))}
            </section>
          ))}
          <section id="documents" data-documents style={sx(CARD)}>
            <h2 style={sx("font-size:15px;font-weight:600;margin:0 0 4px")}>המסמכים הרשמיים</h2>
            <p style={sx("font-size:12.5px;line-height:1.5;color:#6B6A63;margin:0 0 8px")}>הכללים מבוססים על המהדורות האלה. נבדק מול הפרסום הרשמי ב‑{DOCS_CHECKED}. הנוסח המחייב הוא זה שמפורסם באתר הרשמי.</p>
            {DOCUMENTS.map(([name, edition, use, url]) => (
              <div key={name} style={sx("display:grid;grid-template-columns:minmax(0,1fr) 170px 110px;gap:14px;align-items:start;padding:10px 0;border-top:1px solid #F4F2ED")}>
                <div>
                  <div style={sx("font-size:13px;font-weight:600;line-height:1.5")}>{tx(name)}</div>
                  <div style={sx("font-size:11.5px;line-height:1.5;color:#6B6A63")}>{tx(use)}</div>
                </div>
                <div style={sx("font-size:13px;line-height:1.5")}>{tx(edition)}</div>
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={name + ', נפתח בלשונית חדשה'} style={sx("font-size:12.5px;font-weight:600;line-height:1.6;color:#4C6EF5;white-space:nowrap")}>{url.includes('nevo') ? 'לנוסח בנבו' : 'לאתר פיקוד העורף'}</a>
              </div>
            ))}
          </section>
          <div style={sx("font-size:12.5px;color:#6B6A63")}>{tx(v.productApproval)}</div>
        </div>
        <h2 style={sx("font-size:18px;font-weight:600;margin:30px 0 12px")}>העדפות</h2>
        <section style={sx(CARD + ";display:flex;align-items:center;gap:16px")}>
          <label htmlFor="layer-prefix" style={sx("flex:1;min-width:0")}>
            <span style={sx("display:block;font-size:13px;font-weight:600")}>תחילית לשמות השכבות</span>
            <span style={sx("display:block;font-size:12.5px;line-height:1.5;color:#6B6A63")}>לפי תקן השכבות של המשרד. לדוגמה: <bdi>{(v.layerPrefix.bad ? 'OMER-' : v.layerPrefix.value) + 'UNIT'}</bdi></span>
            {v.layerPrefix.bad ? <span role="alert" style={sx("display:block;font-size:12.5px;font-weight:600;color:#C2255C")}>אותיות לטיניות, ספרות, מקף וקו תחתון בלבד, עד 16 תווים. עד לתיקון הקבצים יופקו עם OMER-</span> : null}
          </label>
          <input id="layer-prefix" data-setting="layerPrefix" dir="ltr" value={v.layerPrefix.value} onChange={(e) => v.layerPrefix.set(e.target.value)}
            style={sx("width:130px;height:36px;padding:0 10px;background:#FBFAF8;font-family:'IBM Plex Mono',monospace;font-size:13px;border:1px solid " + (v.layerPrefix.bad ? '#C2255C' : '#DEDCD5'))} />
        </section>
      </div>
    </div>
  );
}
