// The "?" at the foot of the drawing screen: every mouse and keyboard shortcut in one small card, opened on demand (also by the ? key).
import { sx } from './dom.jsx';

const GROUPS = [
  ['עכבר', [
    ['גלגלת', 'זום'],
    ['גרירת הרקע', 'הזזת השרטוט'],
    ['גרירת רכיב', 'הזזת הרכיב על הקיר'],
    ['לחיצה על רכיב', 'פתיחת הפרטים שלו'],
  ]],
  ['מקלדת', [
    ['Z E / F', 'התאמה למסך'],
    ['M', 'מדידה בין שתי נקודות'],
    ['Ctrl+Z', 'ביטול פעולה'],
    ['?', 'פתיחה וסגירה של הרשימה'],
  ]],
  ['כשרכיב מסומן', [
    ['מקשי החצים', 'הזזה של 5 ס״מ לאורך הקיר'],
    ['Delete', 'מחיקת הרכיב'],
    ['Esc', 'סגירת הכרטיס'],
  ]],
];

export default function Shortcuts({ open, toggle, close }) {
  return (
    <div style={sx("position:relative;flex:none;font-family:Rubik,system-ui,sans-serif")}>
      <button data-keys aria-expanded={open} onClick={toggle} title="קיצורי מקלדת ועכבר (?)"
        style={sx("height:22px;padding:0 8px;display:flex;align-items:center;gap:6px;border:1px solid " + (open ? '#4C6EF5' : '#DEDCD5') + ";background:" + (open ? '#F2F4FF' : '#fff') + ";color:" + (open ? '#4C6EF5' : '#4A4943') + ";cursor:pointer;font-size:11.5px;font-family:inherit")}>
        <b>?</b><span>קיצורים</span>
      </button>
      {open ? (
        <>
          <div data-keys-away onClick={close} style={sx("position:fixed;inset:0;z-index:60")} />
          <div data-keys-card role="dialog" aria-label="קיצורי מקלדת ועכבר"
            style={sx("position:absolute;bottom:30px;inset-inline-start:0;z-index:61;width:330px;background:#fff;border:1px solid #DEDCD5;box-shadow:0 10px 30px rgba(0,0,0,.16);padding:14px 16px;color:#1A1A17")}>
            {GROUPS.map(([title, rows], g) => (
              <div key={title} style={sx(g ? "margin-top:12px" : "")}>
                <div style={sx("font-size:11.5px;font-weight:600;color:#6B6962;margin-bottom:5px")}>{title}</div>
                {rows.map(([k, what]) => (
                  <div key={k} style={sx("display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12.5px;line-height:1.9")}>
                    <span>{what}</span>
                    <kbd dir="auto" style={sx("font-family:inherit;font-size:11.5px;border:1px solid #DEDCD5;background:#F4F2ED;padding:0 7px;line-height:1.6;white-space:nowrap")}>{k}</kbd>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
