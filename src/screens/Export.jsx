// הפקת קובץ
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { Fragment } from 'react';
import { recolor } from '../app/theme.js';
import { sx, tx } from '../ui/dom.jsx';

/** The devices to order: which version each room gets (one click sets it), and how many of each. */
function Devices({ d }) {
  const sums = [['L', d.count.L], ['R', d.count.R], ['S', d.count.S], ['טרם נקבע', d.count.open], ['סה״כ', d.count.all]];
  return (
    <div data-devices style={sx("background:#fff;border:1px solid #DEDCD5;padding:14px 18px;margin-bottom:16px")}>
      <div style={sx("display:flex;gap:18px;align-items:center;flex-wrap:wrap")}>
        <div style={sx("flex:1;min-width:240px")}>
          <div style={sx("font-size:15px;font-weight:600")}>התקני עומר להזמנה</div>
          <div style={sx("font-size:12px;color:#6B6A63;margin-top:2px")}>{d.legend}</div>
        </div>
        <div style={sx("display:flex;border:1px solid #DEDCD5")}>
          {sums.map(([name, n], i) => (
            <div key={name} data-device-sum={name} style={sx("min-width:56px;padding:5px 12px;text-align:center;" + (i ? "border-inline-start:1px solid #DEDCD5;" : "") + (name === 'טרם נקבע' && n ? "background:#FFF4E6;color:#8A3B0A" : ""))}>
              <div style={sx("font-size:11.5px")}>{name}</div>
              <div style={sx("font-size:17px;font-weight:600")}>{n}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={sx("display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px 24px;margin-top:12px;max-height:232px;overflow:auto")}>
        {d.rows.map((r) => (
          <div key={r.key} data-device-row style={sx("display:flex;align-items:center;gap:8px;min-height:32px")}>
            <span style={sx("flex:1;font-size:13px")}>{r.name}{r.dev ? null : <span style={sx("color:#B84300;font-size:12px")}> · טרם נקבע</span>}</span>
            {r.picks.map((p) => (
              <button key={p.d} data-device={p.d} aria-pressed={p.on} aria-label={r.name + ': ' + p.title} title={p.title} onClick={p.go}
                style={sx("width:32px;height:28px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid " + (p.on ? "#4C6EF5;background:#4C6EF5;color:#fff" : "#DEDCD5;background:#fff;color:#1A1A17"))}>{p.d}</button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Export({ v }) {
  return (
    <>
      <div style={sx("flex:1;padding:32px 28px 60px;display:flex;justify-content:center")}>
        <div style={sx("width:100%;max-width:1120px")}>
          {" "}
          <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 4px")}>נספח ממ״ד להגשה</h1>
          {" "}
          <p style={sx("font-size:13.5px;color:#6B6A63;margin:0 0 16px")}>{v.scene.exportTitle}</p>
          {v.exportSummary ? (
            <div data-export-summary style={sx("background:#fff;border:1px solid #DEDCD5;padding:14px 18px;margin-bottom:16px;display:flex;gap:18px;align-items:flex-start")}>
              <div style={sx("flex:1;min-width:0")}>
                <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:6px")}>סיכום הבדיקה</div>
                {v.exportSummary.lines.map((l) => <div key={l} style={sx("font-size:13px;line-height:1.6")}>{l}</div>)}
                {v.exportSummary.left ? <div data-left-out style={sx("font-size:13px;line-height:1.6;color:#C2255C;font-weight:600")}>לא נכלל בנספח, התכנון נדחה: {v.exportSummary.left}</div> : null}
                {v.exportSummary.acked.length ? (
                  <div style={sx("margin-top:8px;display:flex;flex-direction:column;gap:4px")}>
                    {v.exportSummary.acked.map((a) => (
                      <div key={a.key} data-acked style={sx("font-size:12px;color:#4A4943;line-height:1.45")}>
                        <span style={sx("color:#2F6F4E;font-weight:600")}>✓ נבדק ואושר · </span>{a.title}{a.apt ? ' (' + a.apt + ')' : ''}: {a.text}
                        {a.by ? <span style={sx("color:#8C8A82")}>{' · אושר ' + a.by}</span> : null}
                      </div>
                    ))}
                  </div>
                ) : null}
                {(v.exportSummary.fixed || []).map((a) => (
                  <div key={a.key} data-fixed-summary style={sx("font-size:12px;color:#4A4943;line-height:1.45;margin-top:4px")}>
                    <span style={sx("color:#2F6F4E;font-weight:600")}>✓ תוקן · </span>{a.title}{a.apt ? ' (' + a.apt + ')' : ''}: {a.text}
                    <span style={sx("color:#8C8A82")}>{' · ' + a.by}</span>
                  </div>
                ))}
                {v.exportSummary.inner.map((t) => <div key={t} style={sx("font-size:12px;color:#4A4943;margin-top:4px")}><span style={sx("color:#4C6EF5;font-weight:600")}>סימון האדריכל · </span>{t}</div>)}
                {v.exportSummary.product ? (
                  <div data-product-note style={sx("margin-top:8px;font-size:12px;line-height:1.5;" + (v.exportSummary.product.ended ? "color:#8A3B0A;background:#FFF4E6;padding:7px 10px" : "color:#4A4943"))}>
                    <span style={sx("font-weight:600")}>אישור המוצר · </span>{v.exportSummary.product.text}
                    <span style={sx("color:#8C8A82")}>{' מקור: ' + v.exportSummary.product.source}</span>
                  </div>
                ) : null}
                {v.exportSummary.why ? <div role="alert" style={sx("margin-top:8px;font-size:12.5px;color:#8A3B0A;background:#FFF4E6;padding:7px 10px")}>{v.exportSummary.why}</div> : null}
              </div>
              <button onClick={v.exportSummary.back} className="hv-5" style={sx("height:34px;padding:0 14px;display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer;flex:none;white-space:nowrap")}>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
                חזרה לתכנון ובדיקה
              </button>
            </div>
          ) : null}
          {v.exportSummary && v.exportSummary.devices ? <Devices d={v.exportSummary.devices} /> : null}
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
                      <text x="918" y="179" textAnchor="end">התקן עומר 90 × 20</text>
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
                <div data-sheet-note style={sx("font-size:11.5px;color:#5F5D56;line-height:1.5;padding:8px 10px;background:#F7F6F2")}>{tx(v.sheetNote)}</div>
              </div>
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:18px")}>
                {" "}
                {v.projectFields ? (
                  <div style={sx("margin-bottom:14px")}>
                    <div style={sx("font-size:13px;font-weight:600;margin-bottom:8px")}>פרטי הפרויקט בנספח</div>
                    {v.projectFields.map((x) => (
                      <label key={x.k} style={sx("display:block;font-size:12px;margin-bottom:8px")}>
                        {x.label}
                        <input data-project={x.k} value={x.value} onChange={x.set} placeholder={x.ph} aria-invalid={x.bad}
                          style={sx("display:block;width:100%;height:36px;margin-top:4px;padding:0 10px;font-family:inherit;font-size:13px;border:1px solid " + (x.bad ? "#C2255C;background:#FFF5F8" : "#DEDCD5;background:#FBFAF8"))} />
                      </label>
                    ))}
                  </div>
                ) : null}
                <button className="hv-1" onClick={v.doExport} style={sx("width:100%;height:44px;background:#4C6EF5;color:#fff;border:0;font-size:14px;font-weight:500;cursor:pointer")}>
                  {tx(v.exportLabel)}
                </button>
                {" "}
                {v.exportError ? <div role="alert" style={sx("margin-top:12px;font-size:12.5px;color:#C2255C")}>{v.exportError}</div> : null}
                {v.exportJob ? (
                  <div data-job style={sx("margin-top:14px;border:1px solid #EDEBE4;background:#FBFAF8;padding:12px 14px;animation:fadeUp .3s ease both")}>
                    <div style={sx("font-size:12.5px;font-weight:600;color:" + v.exportJob.headColor)}>{v.exportJob.head}</div>
                    {v.exportStale && !v.exporting ? <div style={sx("font-size:12px;color:#D9480F;margin-top:4px")}>התכנון השתנה מאז ההפקה האחרונה. כדאי להפיק שוב</div> : null}
                    {v.exportJob.rows.map((f) => (
                      <div key={f.fmt} data-job-file={f.fmt} data-state={f.state} style={sx("display:flex;flex-direction:column;gap:3px;padding:10px 0 9px;border-top:1px solid #EDEBE4;margin-top:9px")}>
                        <div style={sx("display:flex;align-items:center;gap:8px;font-size:12.5px")}>
                          {f.busy
                            ? <span style={sx("width:14px;height:14px;flex:none;border:2px solid #DDE3FD;border-top-color:" + f.color + ";border-radius:50%;animation:spin .9s linear infinite")} />
                            : <span style={sx("width:16px;height:16px;flex:none;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:700;color:#fff;background:" + f.color + (f.state === 'wait' ? ";background:#fff;border:1px solid #DEDCD5;color:#A8A69C" : ""))}>{f.icon}</span>}
                          <span style={sx("font-weight:600")}>{f.kind}</span>
                          <span style={sx("color:" + f.color)}>{f.label}</span>
                          <span style={sx("margin-inline-start:auto;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#8C8A82")}>{f.time}</span>
                        </div>
                        <div dir="ltr" style={sx("font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#8C8A82;text-align:right")}>{f.name}{f.size ? ' · ' + f.size : ''}</div>
                        {f.info ? <div data-check-info style={sx("font-size:11.5px;color:" + (f.unchecked ? '#8C8A82' : f.state === 'ok' ? '#2F6F4E' : '#6B6A63'))}>{f.state === 'ok' && !f.unchecked ? 'נבדק: ' : ''}{f.info}</div> : null}
                        {f.error ? <div role="alert" style={sx("font-size:11.5px;color:#C2255C")}>{f.error}</div> : null}
                        {f.problems.map((pr) => <div key={pr} style={sx("font-size:11.5px;color:#C2255C")}>· {pr}</div>)}
                        {f.save || f.retry ? (
                          <div style={sx("display:flex;gap:6px;margin-top:3px")}>
                            {f.save ? (
                              <button data-file={f.fmt} onClick={f.save} className="hv-5" style={sx("height:28px;padding:0 10px;display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #DEDCD5;font-size:12px;cursor:pointer")}>
                                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10" /></svg>
                                הורדה
                              </button>
                            ) : null}
                            {f.retry ? <button data-retry={f.fmt} onClick={f.retry} className="hv-1" style={sx("height:28px;padding:0 12px;background:#4C6EF5;color:#fff;border:0;font-size:12px;cursor:pointer")}>נסה שוב</button> : null}
                          </div>
                        ) : null}
                      </div>
                    ))}
                    {v.exportJob.zip ? (
                      <button data-file="zip" onClick={v.exportJob.zip.save} className="hv-5"
                        style={sx("width:100%;display:flex;align-items:center;gap:10px;height:36px;margin-top:6px;padding:0 10px;background:#fff;border:1px solid #4C6EF5;color:#4C6EF5;cursor:pointer;font-size:12.5px;font-weight:500;text-align:start")}>
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10" /></svg>
                        הכול בקובץ ZIP אחד
                        <span dir="ltr" style={sx("margin-inline-start:auto;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:400;color:#6B6A63")}>{v.exportJob.zip.size}</span>
                      </button>
                    ) : null}
                    {v.exportSaved ? (
                      <div data-saved style={sx("margin-top:10px;padding:9px 11px;background:#EEF6F1;border:1px solid #CFE3D6;font-size:12px;line-height:1.55;color:#1F5136")}>
                        <div style={sx("font-weight:600")}>{v.exportSaved.text}</div>
                        <div>{v.exportSaved.rev}{v.exportSaved.change ? ' · ' + v.exportSaved.change : ''}</div>
                      </div>
                    ) : null}
                  </div>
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
