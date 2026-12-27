// הפקת קובץ
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { Fragment } from 'react';
import { recolor } from '../app/theme.js';
import { sx, tx } from '../ui/dom.jsx';

export default function Export({ v }) {
  return (
    <>
      <div style={sx("flex:1;padding:32px 28px 60px;display:flex;justify-content:center")}>
        <div style={sx("width:100%;max-width:1120px")}>
          {" "}
          <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 4px")}>הפקת הקובץ</h1>
          {" "}
          <p style={sx("font-size:13.5px;color:#6B6A63;margin:0 0 24px")}>{v.scene.exportTitle}</p>
          {" "}
          <div style={sx("display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:16px;align-items:start")}>
            <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:16px")}>
              <div data-preview-bar style={sx("display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px")}>
                <button data-preview onClick={v.makePreview} className="hv-5" disabled={v.preview && v.preview.busy}
                  style={sx("height:32px;padding:0 14px;background:#fff;border:1px solid #4C6EF5;color:#4C6EF5;font-size:12.5px;cursor:pointer")}>
                  {v.preview && v.preview.busy ? 'מכין את הגיליונות…' : v.preview && v.preview.src ? (v.preview.stale ? 'התכנון השתנה · רענן תצוגה' : 'רענן תצוגה') : 'הצג את גיליונות ה‑PDF'}
                </button>
                {v.preview && v.preview.src ? (
                  <>
                    <button data-page-prev onClick={v.preview.prev || undefined} disabled={!v.preview.prev} className="hv-5"
                      style={sx("height:32px;padding:0 10px;display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #DEDCD5;font-size:12px;" + (v.preview.prev ? "cursor:pointer" : "opacity:.4"))}>
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
                      הקודם
                    </button>
                    {v.preview.pages.map((p) => (
                      <button key={p.name} data-page-chip={p.name} onClick={p.go}
                        style={sx("height:28px;padding:0 10px;font-size:12px;cursor:pointer;border:1px solid " + (p.on ? '#4C6EF5;background:#4C6EF5;color:#fff' : '#DEDCD5;background:#fff;color:#1A1A17'))}>
                        {p.name}
                      </button>
                    ))}
                    <button data-page-next onClick={v.preview.next || undefined} disabled={!v.preview.next} className="hv-5"
                      style={sx("height:32px;padding:0 10px;display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #DEDCD5;font-size:12px;" + (v.preview.next ? "cursor:pointer" : "opacity:.4"))}>
                      הבא
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M8 2L4 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
                    </button>
                  </>
                ) : null}
                {v.preview && v.preview.error ? <span style={sx("font-size:12px;color:#C2255C")}>{v.preview.error}</span> : null}
              </div>
              {v.preview && v.preview.src ? (
                <iframe key={v.preview.src} data-preview-pdf src={v.preview.src} title="גיליון ההגשה" style={sx("width:100%;height:620px;border:1px solid #DEDCD5;background:#fff;display:block")} />
              ) : null}
              <div style={sx("border:1px solid #DEDCD5;background:#fff;padding:14px;flex-direction:column;gap:10px;display:" + (v.preview && v.preview.src ? "none" : "flex"))}>
                <div style={sx("border:1.5px solid #1A1A17;padding:10px")}>
                  {" "}
                  {/* direction:ltr: the sheet uses fixed coordinates; under the RTL page, textAnchor="end" would flip to the left edge */}
                  <svg viewBox="0 0 1000 560" style={sx("width:100%;display:block;direction:ltr")}>
                    {/* the plan at 0.7 scale (700×448), centred in the 30..510 drawing area */}
                    {v.scene.img ? <image href={v.scene.img} {...v.sheetBox} preserveAspectRatio="none" /> : null}
                    <rect x="30" y="30" width="700" height="480" fill="none" stroke="#1A1A17" strokeWidth="1.5" />
                    <g transform={v.sheetT}>
                      {(v.sheetMarks || []).map((m) => (
                        <g key={m.key}>
                          {m.shapes.map((s, j) => s.circle
                            ? <circle key={j} cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={m.stroke} strokeWidth={v.sheetSw} strokeDasharray={s.dash ? `${3 * v.sheetSw} ${2 * v.sheetSw}` : undefined} />
                            : <path key={j} d={s.d} fill={s.fill === true ? recolor(m.color) : s.fill === 'soft' ? '#fff' : 'none'} stroke={m.stroke} strokeWidth={s.axis ? v.sheetSw * 1.4 : v.sheetSw} strokeDasharray={s.dash ? `${3 * v.sheetSw} ${2 * v.sheetSw}` : undefined} />)}
                        </g>
                      ))}
                    </g>
                    <g stroke="#1A1A17" fill="none" strokeWidth="1.5">
                      <rect x="756" y="30" width="214" height="480" />
                      <line x1="756" y1="70" x2="970" y2="70" />
                      <line x1="756" y1="290" x2="970" y2="290" />
                    </g>
                    <g fontFamily="Rubik" fill="#1A1A17">
                      <text x="960" y="56" textAnchor="end" fontSize="16" fontWeight="600">מעברים בממ״ד · התקן עומר</text>
                      <text x="960" y="94" textAnchor="end" fontSize="12" fill="#6B6A63">מקרא</text>
                    </g>
                    {/* the legend: the very symbols of the drawing (src/app/symbols.js), not coloured dots */}
                    <g fontFamily="Rubik" fontSize="12.5" fill="#1A1A17">
                      <rect x="936" y="112" width="24" height="8" fill="#fff" stroke="#1A1A17" strokeWidth="1.2" /><line x1="948" y1="108" x2="948" y2="124" stroke="#1A1A17" strokeWidth="1.6" />
                      <text x="926" y="121" textAnchor="end">שרוול 4״ · כניסה / שחרור אוויר</text>
                      <rect x="936" y="140" width="24" height="10" fill="#fff" stroke="#1A1A17" strokeWidth="1.2" /><line x1="942" y1="136" x2="942" y2="154" stroke="#1A1A17" strokeWidth="1.6" /><line x1="954" y1="136" x2="954" y2="154" stroke="#1A1A17" strokeWidth="1.6" />
                      <text x="926" y="150" textAnchor="end">מעבר מיזוג 8״ × 2</text>
                      <rect x="926" y="170" width="34" height="8" fill={recolor('#2D94CF')} stroke="#1A1A17" strokeWidth="1.2" />
                      <text x="918" y="179" textAnchor="end">התקן עומר 110 × 20</text>
                      <rect x="936" y="196" width="24" height="9" fill="#fff" stroke="#1A1A17" strokeWidth="1.2" />
                      <text x="926" y="205" textAnchor="end">מעבר כבילה</text>
                      <circle cx="948" cy="228" r="9" fill="none" stroke="#1A1A17" strokeWidth="1.2" strokeDasharray="3 2" />
                      <text x="926" y="232" textAnchor="end">ספרינקלר</text>
                      <rect x="936" y="250" width="24" height="9" fill="none" stroke="#E03131" strokeWidth="1.6" />
                      <text x="926" y="259" textAnchor="end" fill="#C92A2A">רכיב שמפר כלל</text>
                    </g>
                    {/* the title block: this project's own details */}
                    <g fontFamily="Rubik" fontSize="12.5">
                      {(v.sheetTitle || []).map(([k, val], i) => (
                        <g key={k}>
                          <line x1="756" y1={290 + 36 * (i + 1)} x2="970" y2={290 + 36 * (i + 1)} stroke="#DEDCD5" />
                          <text x="960" y={306 + 36 * i} textAnchor="end" fill="#8C8A82" fontSize="10.5">{k}</text>
                          <text x="960" y={320 + 36 * i} textAnchor="end" fill="#1A1A17">{val.length > 30 ? val.slice(0, 29) + '…' : val}</text>
                        </g>
                      ))}
                    </g>
                  </svg>
                  {" "}
                </div>
              </div>
              {" "}
            </div>
            <div style={sx("display:flex;flex-direction:column;gap:16px")}>
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px")}>
                {" "}
                <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:14px")}>פורמט הפלט</div>
                {" "}
                {(v.formats || []).map((f, i1) => (
                  <Fragment key={i1}>
                    {" "}
                    <label style={sx(f.style)}>
                      {" "}
                      <input type="checkbox" checked={f.checked} onChange={f.toggle} style={sx("width:15px;height:15px;accent-color:#4C6EF5;flex:none")} />
                      {" "}
                      <div style={sx("flex:1;min-width:0")}>
                        {" "}
                        <div style={sx("font-size:13px;font-weight:500")}>{tx(f.name)}</div>
                        {" "}
                        <div style={sx("font-size:11.5px;color:#8C8A82")}>{tx(f.desc)}</div>
                        {" "}
                      </div>
                      {" "}
                      <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#A8A69C")}>{tx(f.size)}</div>
                      {" "}
                    </label>
                    {" "}
                  </Fragment>
                ))}
                {v.dwfHelp ? <div style={sx("font-size:11.5px;color:#5F5D56;line-height:1.5;padding:8px 10px;background:#F7F6F2")}>{tx(v.dwfHelp)}</div> : null}
              </div>
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px")}>
                {" "}
                <button className="hv-1" onClick={v.doExport} style={sx("width:100%;height:44px;background:#4C6EF5;color:#fff;border:0;font-size:14px;font-weight:500;cursor:pointer")}>
                  {tx(v.exportLabel)}
                </button>
                {" "}
                {v.exportError ? <div role="alert" style={sx("margin-top:12px;font-size:12.5px;color:#C2255C")}>{v.exportError}</div> : null}
                {v.exportDone ? (
                  <>
                    {" "}
                    <div style={sx("margin-top:14px;border:1px solid #EDEBE4;background:#FBFAF8;padding:12px 14px;animation:fadeUp .3s ease both")}>
                      {" "}
                      <div style={sx("font-size:12.5px;font-weight:500;margin-bottom:5px;color:" + (v.exportStale ? "#D9480F" : "#2F6F4E"))}>{v.exportStale ? 'התכנון השתנה מאז ההורדה האחרונה. כדאי להפיק שוב' : (v.exportFiles || []).length > 1 ? 'הקבצים הופקו. ירד קובץ ZIP אחד עם כולם' : 'הקובץ הופק והורד'}</div>
                      {" "}
                      {(v.exportFiles || []).length ? (
                        <div data-files style={sx("display:flex;flex-direction:column;gap:6px;margin-top:8px")}>
                          {v.exportFiles.map((f) => (
                            <button key={f.name} data-file={f.fmt} onClick={f.save} className="hv-5"
                              style={sx("display:flex;align-items:center;gap:10px;height:34px;padding:0 10px;background:#fff;border:1px solid " + (f.fmt === 'zip' ? '#4C6EF5' : '#DEDCD5') + ";cursor:pointer;font-size:12.5px;text-align:start")}>
                              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" style={sx("flex:none")}><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10" /></svg>
                              <span style={sx("font-weight:500;" + (f.fmt === 'zip' ? 'color:#4C6EF5' : ''))}>{f.label}</span>
                              <span dir="ltr" style={sx("font-family:'IBM Plex Mono',monospace;font-size:11px;color:#6B6A63;margin-inline-start:auto")}>{f.name} · {f.size}</span>
                            </button>
                          ))}
                        </div>
                      ) : <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:11px;color:#6B6A63;line-height:1.7")}>{v.exportName}</div>}
                      {" "}
                    </div>
                    {" "}
                  </>
                ) : null}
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
