// בדיקה ואישור
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { Fragment } from 'react';
import { recolor } from '../app/theme.js';
import { sx, tx } from '../ui/dom.jsx';
import ElementIcon from '../ui/ElementIcon.jsx';
import Tags from '../ui/Tags.jsx';

export default function Review({ v }) {
  return (
    <>
      <div style={sx("flex:1;padding:32px 28px 60px;display:flex;justify-content:center")}>
        <div style={sx("width:100%;max-width:1120px")}>
          {" "}
          <div style={sx("display:flex;align-items:flex-end;justify-content:space-between;gap:20px;flex-wrap:wrap;margin-bottom:24px")}>
            <div>
              {" "}
              <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 4px")}>בדיקה ואישור לפני הפקה</h1>
              {" "}
              <p style={sx("font-size:13.5px;color:#6B6A63;margin:0")}>{v.scene.title}</p>
              {" "}
            </div>
            <div style={sx("display:flex;gap:8px")}>
              <button className="hv-5" onClick={v.goCanvas} style={sx("height:38px;padding:0 16px;background:#fff;border:1px solid #DEDCD5;font-size:13px;cursor:pointer")}>
                חזרה לשרטוט
              </button>
              <button className="hv-1" data-go-export onClick={v.goExport} disabled={!!v.exportWhy} title={v.exportWhy || undefined}
                style={sx("height:38px;padding:0 20px;background:#4C6EF5;color:#fff;border:0;font-size:13px;font-weight:500;" + (v.exportWhy ? "opacity:.45;cursor:not-allowed" : "cursor:pointer"))}>
                אשר והפק קובץ
              </button>
            </div>
          </div>
          {" "}
          <div style={sx("display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:16px;align-items:start")}>
            <div style={sx("background:#fff;border:1px solid #DEDCD5")}>
              {" "}
              <div style={sx("padding:14px 18px;border-bottom:1px solid #EDEBE4;display:flex;gap:14px;align-items:center;flex-wrap:wrap")}>
                <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82")}>בדיקות</div>
                <div style={sx("display:flex;gap:12px;font-size:12px")}>
                  <span style={sx("display:flex;align-items:center;gap:6px")}>
                    <span style={sx("width:8px;height:8px;background:#2F6F4E")} />
                    {tx(v.checkCounts.pass + ' עברו')}
                  </span>
                  <span style={sx("display:flex;align-items:center;gap:6px")}>
                    <span style={sx("width:8px;height:8px;background:#E8590C")} />
                    {tx(v.checkCounts.warn + ' אזהרות' + (v.checkCounts.open ? ' · ' + v.checkCounts.open + ' לטיפול' : ''))}
                  </span>
                  <span style={sx("display:flex;align-items:center;gap:6px")}>
                    <span style={sx("width:8px;height:8px;background:#C2255C")} />
                    {tx(v.checkCounts.block + ' חוסמות')}
                  </span>
                </div>
              </div>
              {" "}
              {v.exportWhy ? <div data-export-why style={sx("padding:10px 18px;background:#FFF4E6;border-bottom:1px solid #F4E4D0;font-size:12px;color:#8A3B0A")}>{v.exportWhy}</div> : null}
              {(v.reviewGroups || []).map((g) => (
                <div key={g.key} data-room-group={g.key}>
                  <div style={sx("display:flex;gap:12px;align-items:center;padding:10px 18px;background:#F7F6F2;border-top:1px solid #EDEBE4;border-bottom:1px solid #EDEBE4")}>
                    {g.box ? (
                      <svg viewBox={g.box} preserveAspectRatio="xMidYMid slice" style={sx("width:104px;height:76px;flex:none;background:#fff;border:1px solid #DEDCD5;display:block")}>
                        {v.scene.img ? <image href={v.scene.img} x="0" y="0" width="1000" height={v.scene.h} preserveAspectRatio="none" /> : null}
                        {g.marks.map((m) => (
                          <g key={m.key}>
                            {m.shapes.map((sh, j) => sh.circle
                              ? <circle key={j} cx={sh.cx} cy={sh.cy} r={sh.r} fill="none" stroke={m.stroke} strokeWidth={g.sw} />
                              : <path key={j} d={sh.d} fill={sh.fill === true ? recolor(m.color) : sh.fill === 'soft' ? '#fff' : 'none'} stroke={m.stroke} strokeWidth={g.sw} />)}
                          </g>
                        ))}
                      </svg>
                    ) : null}
                    <div style={sx("flex:1;min-width:0")}>
                      <div style={sx("font-size:14px;font-weight:600;margin-bottom:2px")}>{tx(g.name)}</div>
                      <div style={sx("font-size:12px;color:" + g.color)}>{tx(g.summary)}</div>
                    </div>
                    {g.go ? <button data-group-go onClick={g.go} className="hv-5" style={sx("height:30px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12px;cursor:pointer;flex:none")}>הצג בשרטוט</button> : null}
                  </div>
                  {g.rows.map((c, i0) => <CheckRow key={c.key + '|' + i0} c={c} />)}
                </div>
              ))}
              {" "}
            </div>
            <div style={sx("display:flex;flex-direction:column;gap:16px")}>
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:14px")}>
                {" "}
                <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:10px")}>תצוגה מקדימה</div>
                {" "}
                <div style={sx("border:1px solid #EDEBE4;background:#fff;padding:8px")}>
                  {" "}
                  <svg viewBox={`0 0 1000 ${v.scene.h}`} style={sx("width:100%;display:block")}>
                    {v.scene.img ? <image href={v.scene.img} x="0" y="0" width="1000" height={v.scene.h} preserveAspectRatio="none" /> : null}
                    {(v.sheetMarks || []).map((m) => (
                      <g key={m.key}>
                        {m.shapes.map((sh, j) => sh.circle
                          ? <circle key={j} cx={sh.cx} cy={sh.cy} r={sh.r} fill="none" stroke={m.stroke} strokeWidth="2.6" strokeDasharray="6 4" />
                          : <path key={j} d={sh.d} fill={sh.fill === true ? recolor(m.color) : sh.fill === 'soft' ? '#fff' : 'none'} stroke={m.stroke} strokeWidth={sh.axis ? 3.4 : 2.6} />)}
                      </g>
                    ))}
                  </svg>
                  {" "}
                </div>
                {" "}
              </div>
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:16px 18px")}>
                {" "}
                <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:12px")}>רשימת סימונים</div>
                {" "}
                {(v.legend || []).map((l, i2) => (
                  <Fragment key={i2}>
                    {" "}
                    <div style={sx("display:flex;align-items:center;gap:10px;padding:6px 0;border-top:1px solid #F4F2ED")}>
                      <ElementIcon t={l.t} color={l.color} size={24} />
                      <div style={sx("flex:1;font-size:12.5px")}>{tx(l.name)}</div>
                      <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:11px;color:#8C8A82")}>
                        ×
                        {tx(l.count)}
                      </div>
                    </div>
                    {" "}
                  </Fragment>
                ))}
                {" "}
              </div>
            </div>
          </div>
          {" "}
        </div>
      </div>
    </>
  );
}

/** One check: what was found, who set the rule, and what the architect can do about it here. */
function CheckRow({ c }) {
  return (
    <>
    {" "}
    <div data-check-row={c.warn ? (c.acked ? 'acked' : 'open') : c.ok} style={sx("display:flex;gap:12px;padding:13px 18px;border-bottom:1px solid #F4F2ED;align-items:flex-start" + (c.warn && !c.acked ? ";background:#FFFBF6" : ""))}>
      <span style={sx(c.mark)}>{tx(c.icon)}</span>
      <div style={sx("flex:1;min-width:0")}>
        {" "}
        <div style={sx("font-size:13px;font-weight:500;margin-bottom:2px")}>{tx(c.title)} {c.ok < 1 ? <Tags tags={c.tags} /> : null}</div>
        {" "}
        <div style={sx("font-size:12px;color:#6B6A63;line-height:1.55")}>{tx(c.desc)}</div>
        {c.source ? <div style={sx("font-size:10.5px;color:#8C8A82;margin-top:3px")}>{tx('מקור: ' + c.source)}</div> : null}
        {c.input ? (
          <label style={sx("display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px")}>
            {c.input.label}
            <input data-row-input type="number" defaultValue={c.input.value} placeholder={c.input.ph} dir="ltr"
              onBlur={(e) => e.target.value && c.input.set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value) c.input.set(e.target.value); }}
              style={sx("width:80px;height:28px;border:1px solid #DEDCD5;padding:0 8px;font-family:'IBM Plex Mono',monospace;font-size:12px")} />
          </label>
        ) : null}
        {c.warn || c.go ? (
          <div style={sx("display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px")}>
            {c.inner ? <button data-row-inner onClick={c.inner} className="hv-5" style={sx("height:28px;padding:0 12px;background:#F7F8FF;color:#4C6EF5;border:1px solid #C9D0F7;font-size:12px;cursor:pointer")}>הקיר פנימי, לא קיר חוץ</button> : null}
            {c.fix ? <button data-row-fix onClick={c.fix} className="hv-1" style={sx("height:28px;padding:0 12px;background:#4C6EF5;color:#fff;border:0;font-size:12px;cursor:pointer")}>תקן אוטומטית</button> : null}
            {c.go ? <button data-row-go onClick={c.go} className="hv-5" style={sx("height:28px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12px;cursor:pointer")}>הצג בשרטוט</button> : null}
            {c.warn ? (
              <label style={sx("display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;margin-inline-start:auto;color:" + (c.acked ? '#2F6F4E' : '#1A1A17'))}>
                <input data-row-ack type="checkbox" checked={c.acked} onChange={(e) => c.ack(e.target.checked)} style={sx("width:15px;height:15px;accent-color:#2F6F4E")} />
                {c.acked ? 'אושר על ידי האדריכל' : 'בדקתי ואני מאשר'}
              </label>
            ) : null}
          </div>
        ) : null}
        {c.fixMsg ? <div style={sx("font-size:11.5px;color:#C2255C;margin-top:6px")}>{c.fixMsg}</div> : null}
        {" "}
      </div>
      <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#A8A69C;flex:none")}>{tx(c.apt)}</div>
    </div>
    {" "}
    </>
  );
}
