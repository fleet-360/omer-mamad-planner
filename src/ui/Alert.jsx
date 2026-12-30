import { useRef, useState } from 'react';
import { sx, tx } from './dom.jsx';

/** Something open, told at first sight: orange = to be checked, red = it blocks the files. A click leads to where it is dealt with. */
export default function Alert({ c, children }) {
  const field = useRef(null), [bad, setBad] = useState(false);
  const save = () => { const x = field.current ? field.current.value : ''; if (!x || (c.input.min && (+x < c.input.min || +x > c.input.max))) setBad(true); else c.input.set(x); };
  const color = c.talk ? '#4A5568' : c.todo ? '#4C6EF5' : c.block ? '#C2255C' : '#D9480F', Tag = c.show && !c.input && !c.ceiling && !c.ack ? 'button' : 'div';
  const show = c.show && ((e) => { if (Tag === 'div' && e.target.closest('input,button,label')) return; if (c.input) field.current.focus(); c.show(); });
  return (
    <Tag key={c.flash || 'still'} data-flash={c.flash ? '' : undefined} data-alert={c.talk ? 'talk' : c.todo ? 'todo' : c.block ? 'block' : 'warn'} data-alert-go={c.show ? '' : undefined} title={c.show ? 'הצגה בשרטוט' : undefined} onClick={show} style={sx("display:flex;gap:9px;align-items:flex-start;width:100%;text-align:start;font-family:inherit;padding:9px 11px;border:1.5px solid " + color + ";background:" + (c.talk ? '#F3F5F7' : c.todo ? '#F7F8FF' : c.block ? '#FFF0F4' : '#FFF1E6') + ";color:#1A1A17;" + (c.show ? "cursor:pointer;" : "") + (c.flash ? "animation:" + (c.talk ? "talkBlink" : c.block ? "blockBlink" : "alertBlink") + " .55s ease-in-out 6 alternate" : ""))}>
      <span aria-hidden="true" style={sx("flex:none;width:22px;height:22px;border-radius:50%;background:" + color + ";color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700")}>{c.talk ? 'i' : c.todo ? '+' : c.block ? '×' : '!'}</span>
      <span style={sx("flex:1;min-width:0")}>
        <span style={sx("display:block;font-size:13px;font-weight:700;line-height:1.4;color:" + color)}>{tx(c.todo ? 'נותר להציב' : (c.block ? 'חוסם: ' : c.talk ? 'לתיאום: ' : 'לבדיקה: ') + c.title)}</span>
        <span style={sx("display:block;font-size:12px;line-height:1.5")}>{tx(c.text)}</span>
        {c.input ? (
          <span style={sx("display:flex;align-items:center;gap:6px;margin-top:8px")}>
            <input ref={field} data-alert-input type="number" aria-label={c.input.label} defaultValue={c.input.value} placeholder={c.input.ph} dir="ltr"
              onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
              style={sx("width:84px;height:32px;border:1px solid #DEDCD5;background:#fff;padding:0 8px;font-family:'IBM Plex Mono',monospace;font-size:13px")} />
            <span style={sx("font-size:12px")}>ס״מ</span>
            <button data-alert-save onClick={save} style={sx("height:32px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;font-size:12.5px;font-weight:600;font-family:inherit;cursor:pointer")}>שמירה</button>
          </span>
        ) : null}
        {c.input && bad ? <span role="alert" style={sx("display:block;margin-top:5px;font-size:12px;font-weight:600;color:#C2255C")}>{c.input.min ? `יש להקליד גובה בין ${c.input.min} ל-${c.input.max} ס״מ` : 'יש להקליד גובה'}</span> : null}
        {c.ack ? (
          <label style={sx("display:flex;align-items:center;gap:6px;margin-top:7px;font-size:12px;font-weight:600;cursor:pointer")}>
            <input data-alert-ack type="checkbox" checked={false} onChange={c.ack.on} style={sx("margin:0;width:15px;height:15px;accent-color:#2F6F4E")} />{tx(c.ack.all ? 'בדקתי ואני מאשר, בכל הממ״דים שבהם זה מופיע' : 'בדקתי ואני מאשר')}
          </label>
        ) : null}
        {children}
      </span>
    </Tag>
  );
}
