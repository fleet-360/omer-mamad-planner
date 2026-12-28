// One check beside the drawing: what was found, who set the rule, and what the architect can do about it right here.
// A click on the row selects its element on the drawing and brings it into view (c.show).
import { sx, tx } from './dom.jsx';
import Tags from './Tags.jsx';

const MARK = (ok) => 'width:18px;height:18px;flex:none;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;color:#fff;margin-top:1px;background:' + (ok === 1 ? '#2F6F4E' : ok === 0 ? '#E8590C' : '#C2255C');

export default function CheckRow({ c }) {
  const open = c.ok < 0 || (c.warn && !c.acked);
  return (
    <div data-check-row={c.warn ? (c.acked ? 'acked' : 'open') : c.ok} data-check-key={c.key} data-current={c.current ? '1' : undefined}
      onClick={c.show || undefined}
      style={sx("display:flex;gap:10px;padding:11px 14px;border-bottom:1px solid #F4F2ED;align-items:flex-start;" + (c.show ? "cursor:pointer;" : "")
        + (c.current ? "background:#F2F4FF;box-shadow:inset -3px 0 0 #4C6EF5" : open && c.ok === 0 ? "background:#FFFBF6" : open ? "background:#FFF8FA" : ""))}>
      <span style={sx(c.rule === 'route' ? MARK(1).replace('#2F6F4E', '#8C8A82') : MARK(c.ok))}>{c.rule === 'route' ? 'i' : c.ok > 0 ? '✓' : c.ok === 0 ? '!' : '×'}</span>
      <div style={sx("flex:1;min-width:0")}>
        <div style={sx("display:flex;gap:6px;align-items:baseline;flex-wrap:wrap;font-size:12.5px;font-weight:600;line-height:1.35")}>
          <span>{tx(c.title)}</span>
          {c.apt ? <span style={sx("font-family:'IBM Plex Mono',monospace;font-size:10.5px;font-weight:400;color:#A8A69C")}>{tx(c.apt)}</span> : null}
        </div>
        {c.ok < 1 && c.tags && c.tags.length ? <div style={sx("margin-top:3px")}><Tags tags={c.tags} size={10} /></div> : null}
        <div style={sx("font-size:11.5px;color:#6B6A63;line-height:1.5;margin-top:2px")}>{tx(c.desc)}</div>
        {c.source && c.ok < 1 ? <div style={sx("font-size:10.5px;color:#8C8A82;margin-top:2px")}>{tx('מקור: ' + c.source)}</div> : null}
        {c.input ? (
          <label onClick={(e) => e.stopPropagation()} style={sx("display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11.5px;flex-wrap:wrap")}>
            {c.input.label}
            <input data-row-input type="number" defaultValue={c.input.value} placeholder={c.input.ph} dir="ltr"
              onBlur={(e) => e.target.value && c.input.set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value) c.input.set(e.target.value); }}
              style={sx("width:72px;height:26px;border:1px solid #DEDCD5;padding:0 6px;font-family:'IBM Plex Mono',monospace;font-size:12px")} />
          </label>
        ) : null}
        {c.warn || c.inner || c.fix ? (
          <div onClick={(e) => e.stopPropagation()} style={sx("display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:7px")}>
            {c.inner ? <button data-row-inner onClick={c.inner} className="hv-5" style={sx("height:26px;padding:0 9px;background:#F7F8FF;color:#4C6EF5;border:1px solid #C9D0F7;font-size:11.5px;cursor:pointer")}>הקיר פנימי, לא קיר חוץ</button> : null}
            {c.fix ? <button data-row-fix onClick={c.fix} className="hv-1" style={sx("height:26px;padding:0 10px;background:#4C6EF5;color:#fff;border:0;font-size:11.5px;cursor:pointer")}>תקן אוטומטית</button> : null}
            {c.warn ? (
              <label style={sx("display:flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer;margin-inline-start:auto;color:" + (c.acked ? '#2F6F4E' : '#1A1A17'))}>
                <input data-row-ack type="checkbox" checked={c.acked} onChange={(e) => c.ack(e.target.checked)} style={sx("width:14px;height:14px;accent-color:#2F6F4E")} />
                {c.acked ? 'אושר' + (c.ackedBy ? ' · ' + c.ackedBy : '') : 'בדקתי ואני מאשר'}
              </label>
            ) : null}
          </div>
        ) : null}
        {c.fixMsg ? <div style={sx("font-size:11px;color:#C2255C;margin-top:5px")}>{c.fixMsg}</div> : null}
      </div>
    </div>
  );
}
