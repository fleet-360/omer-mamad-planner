// פתיחת פרויקט
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { Fragment } from 'react';
import { sx, tx } from '../ui/dom.jsx';

// Review mode: the 💬 button beside a question, and its note (auto-saved 2 s after typing stops).
function NoteButton({ n }) {
  return n ? <button onClick={n.toggle} title="הערה" style={sx(n.btnStyle)}>{n.has ? "💬 ✎" : "💬"}</button> : null;
}
function NoteBox({ n }) {
  if (!n || !n.open) return null;
  return (
    <div style={sx("margin-top:8px")}>
      <textarea value={n.text} onChange={n.change} onBlur={n.blur} dir="rtl" rows={3} placeholder="הערה על השאלה הזו"
        style={sx("width:100%;padding:8px 10px;border:1px solid #F0C08A;background:#FFFBF5;font-family:inherit;font-size:13px;resize:vertical")} />
      <div style={sx("font-size:11px;margin-top:3px;color:" + (n.bad ? "#C2255C" : "#8C8A82"))}>{tx(n.status || "נשמר אוטומטית")}</div>
    </div>
  );
}

// One questionnaire step, generated from src/app/flow.js (choice buttons, number fields, floor-type cards).
function Blocks({ list }) {
  return (list || []).map((b, i) => (
    <Fragment key={i}>
      {b.isChoice ? (
        <div>
          <div style={sx("font-size:13px;font-weight:500;margin-bottom:10px")}>
            {tx(b.title)}
            {b.hint ? <span style={sx("font-weight:400;color:#8C8A82")}>{" · "}{tx(b.hint)}</span> : null}
            <NoteButton n={b.note} />
          </div>
          <div style={sx("display:flex;gap:8px;flex-wrap:wrap")}>
            {b.opts.map((o, k) => (
              <Fragment key={k}>
                <button onClick={o.go} style={sx(o.style)}>{tx(o.label)}</button>
              </Fragment>
            ))}
          </div>
          <NoteBox n={b.note} />
        </div>
      ) : null}
      {b.isFields ? (
        <div>
          {b.title ? <div style={sx("font-size:13px;font-weight:500;margin-bottom:10px")}>{tx(b.title)}</div> : null}
          <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
            {b.fields.map((x, k) => (
              <Fragment key={k}>
                <div style={sx("min-width:0")}>
                  <label style={sx("display:block;font-size:12px;font-weight:500;margin-bottom:6px")}>{tx(x.label)}<NoteButton n={x.note} /></label>
                  <input value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)} />
                  {x.hasErr ? <div style={sx("font-size:11.5px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div> : null}
                  <NoteBox n={x.note} />
                </div>
              </Fragment>
            ))}
          </div>
          {b.hint ? <div style={sx("font-size:11.5px;color:#8C8A82;margin-top:6px")}>{tx(b.hint)}</div> : null}
        </div>
      ) : null}
      {b.isText ? (
        <div>
          {b.title ? <div style={sx("font-size:13px;font-weight:500;margin-bottom:8px")}>{tx(b.title)}</div> : null}
          <div style={sx("font-size:13.5px;line-height:1.65;color:#4A4943")}>{tx(b.body)}</div>
        </div>
      ) : null}
      {b.isGroup ? (
        <div style={sx("border:1px solid #EDEBE4;background:#FBFAF8;padding:16px 18px;display:flex;flex-direction:column;gap:16px")}>
          <div style={sx("font-size:12px;font-family:'IBM Plex Mono',monospace;letter-spacing:.06em;color:#6B6A63")}>
            {tx(b.title)}
            {b.hint ? <span style={sx("color:#A8A69C")}>{" · "}{tx(b.hint)}</span> : null}
          </div>
          <Blocks list={b.blocks} />
        </div>
      ) : null}
    </Fragment>
  ));
}

export default function Wizard({ v }) {
  return (
    <>
      <div style={sx("flex:1;display:grid;grid-template-columns:264px minmax(0,1fr);min-height:calc(100vh - 52px)")}>
        <div style={sx("background:#fff;border-left:1px solid #DEDCD5;padding:26px 20px")}>
          {" "}
          <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:16px")}>פתיחת פרויקט</div>
          {" "}
          <div style={sx("display:flex;border:1px solid #DEDCD5;margin-bottom:22px")}>
            <button onClick={v.setFull} style={sx(v.fullStyle)}>מלא</button>
            <button onClick={v.setQuick} style={sx(v.quickStyle)}>מקוצר · ניסיון</button>
          </div>
          {" "}
          <div style={sx("display:flex;flex-direction:column;gap:2px")}>
            {(v.wizSteps || []).map((w, i0) => (
              <Fragment key={i0}>
                <button onClick={w.go} style={sx(w.style)}>
                  {" "}
                  <span style={sx(w.numStyle)}>{tx(w.num)}</span>
                  {" "}
                  <span style={sx("text-align:right;line-height:1.35")}>{tx(w.label)}</span>
                  {" "}
                </button>
              </Fragment>
            ))}
          </div>
          {" "}
        </div>
        <div style={sx("padding:28px 34px 60px;overflow:auto")}>
          {" "}
          <div style={sx("max-width:820px")}>
            {" "}
            <div style={sx("display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:8px")}>
              <div style={sx("font-size:11.5px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82")}>
                {"שלב "}
                {tx(v.wizNum)}
                {" מתוך "}
                {tx(v.wizTotal)}
              </div>
              <div style={sx("font-size:11.5px;color:#8C8A82")}>{tx(v.draftLabel)}</div>
            </div>
            {" "}
            <div style={sx("height:4px;background:#EDEBE4;margin-bottom:22px")}>
              <div style={sx(v.progressStyle)} />
            </div>
            {" "}
            <h1 style={sx("font-size:24px;font-weight:600;margin:0 0 18px;letter-spacing:-.015em")}>{tx(v.wizTitle)}</h1>
            {v.review ? (
              <div style={sx("border:1px solid #F0C08A;background:#FFFBF5;padding:12px 14px;margin-bottom:16px")}>
                <div style={sx("display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap")}>
                  <div style={sx("font-size:12.5px")}>
                    <b>{"מצב סקירה"}</b>{" · לחצו 💬 ליד שאלה כדי לכתוב הערה · נשמר אוטומטית"}
                    <NoteButton n={v.stepNote} />
                  </div>
                  <button onClick={v.exportNotes} style={sx("height:30px;padding:0 12px;border:1px solid #E8590C;background:#fff;color:#C04A06;font-size:12px;cursor:pointer;font-family:inherit")}>
                    {"ייצוא הערות (CSV) · "}{v.notesCount}
                  </button>
                </div>
                <NoteBox n={v.stepNote} />
                {v.notesError ? <div style={sx("font-size:11.5px;color:#C2255C;margin-top:6px")}>{tx(v.notesError)}</div> : null}
              </div>
            ) : null}
            {" "}
            {v.wzProj ? (
              <>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px;margin-bottom:16px")}>
                  {" "}
                  <div style={sx("font-size:12px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:18px")}>הפרויקט</div>
                  {" "}
                  <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
                    {(v.fProj || []).map((x, i1) => (
                      <Fragment key={i1}>
                        <div style={sx("min-width:0")}>
                          <label style={sx("display:block;font-size:12px;font-weight:500;margin-bottom:6px")}>{tx(x.label)}</label>
                          <input value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)} />
                          {x.hasErr ? (
                            <>
                              <div style={sx("font-size:11.5px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div>
                            </>
                          ) : null}
                        </div>
                      </Fragment>
                    ))}
                  </div>
                  {" "}
                </div>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px")}>
                  {" "}
                  <div style={sx("font-size:12px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:18px")}>יזם</div>
                  {" "}
                  <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
                    {(v.fDev || []).map((x, i2) => (
                      <Fragment key={i2}>
                        <div style={sx("min-width:0")}>
                          <label style={sx("display:block;font-size:12px;font-weight:500;margin-bottom:6px")}>{tx(x.label)}</label>
                          <input value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)} />
                          {x.hasErr ? (
                            <>
                              <div style={sx("font-size:11.5px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div>
                            </>
                          ) : null}
                        </div>
                      </Fragment>
                    ))}
                  </div>
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.wzExec ? (
              <>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px")}>
                  {" "}
                  <div style={sx("display:flex;align-items:center;justify-content:space-between;gap:12px")}>
                    <div style={sx("font-size:13px;font-weight:500")}>קבלן ביצוע</div>
                    <div style={sx("display:flex;gap:6px")}>
                      {(v.qExec || []).map((o, i3) => (
                        <Fragment key={i3}>
                          <button onClick={o.go} style={sx(o.style)}>{tx(o.label)}</button>
                        </Fragment>
                      ))}
                    </div>
                  </div>
                  {" "}
                  {v.hasExec ? (
                    <>
                      {" "}
                      <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px;margin-top:20px")}>
                        {(v.fExec || []).map((x, i4) => (
                          <Fragment key={i4}>
                            <div style={sx("min-width:0")}>
                              <label style={sx("display:block;font-size:12px;font-weight:500;margin-bottom:6px")}>{tx(x.label)}</label>
                              <input value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)} />
                            </div>
                          </Fragment>
                        ))}
                      </div>
                      {" "}
                      <div style={sx("border-top:1px solid #EDEBE4;margin-top:22px;padding-top:18px")}>
                        {" "}
                        <div style={sx("font-size:12px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:14px")}>אנשי קשר</div>
                        {" "}
                        <div style={sx("display:flex;flex-direction:column;gap:14px")}>
                          {(v.execContacts || []).map((c, i5) => (
                            <Fragment key={i5}>
                              <div style={sx("display:flex;gap:12px;align-items:flex-start")}>
                                <div style={sx("width:24px;height:40px;margin-top:21px;flex:none;display:flex;align-items:center;font-family:'IBM Plex Mono',monospace;font-size:12px;color:#8C8A82")}>
                                  {tx(c.num)}
                                </div>
                                <div style={sx("flex:1;min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px 16px")}>
                                  {(c.fields || []).map((x, i6) => (
                                    <Fragment key={i6}>
                                      <div style={sx("min-width:0")}>
                                        <label style={sx("display:block;font-size:12px;font-weight:500;margin-bottom:6px")}>{tx(x.label)}</label>
                                        <input value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)} />
                                        {x.hasErr ? (
                                          <>
                                            <div style={sx("font-size:11.5px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div>
                                          </>
                                        ) : null}
                                      </div>
                                    </Fragment>
                                  ))}
                                </div>
                                {c.canRemove ? (
                                  <>
                                    <button className="hv-6" onClick={c.remove} style={sx("width:34px;height:40px;margin-top:21px;flex:none;background:#fff;border:1px solid #DEDCD5;cursor:pointer;font-size:15px;color:#6B6A63")}>
                                      ×
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </Fragment>
                          ))}
                        </div>
                        {" "}
                        <button className="hv-7" onClick={v.addContact} style={sx("margin-top:14px;height:34px;padding:0 14px;background:#fff;border:1px dashed #C9C6BC;font-size:12.5px;cursor:pointer;color:#26398F")}>
                          + הוסף איש קשר
                        </button>
                        {" "}
                      </div>
                      {" "}
                    </>
                  ) : null}
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.wzSup ? (
              <>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px")}>
                  {" "}
                  <div style={sx("display:flex;align-items:center;justify-content:space-between;gap:12px")}>
                    <div style={sx("font-size:13px;font-weight:500")}>חברת פיקוח</div>
                    <div style={sx("display:flex;gap:6px")}>
                      {(v.qSup || []).map((o, i7) => (
                        <Fragment key={i7}>
                          <button onClick={o.go} style={sx(o.style)}>{tx(o.label)}</button>
                        </Fragment>
                      ))}
                    </div>
                  </div>
                  {" "}
                  {v.hasSup ? (
                    <>
                      {" "}
                      <div style={sx("font-size:12px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin:22px 0 14px;border-top:1px solid #EDEBE4;padding-top:18px")}>
                        איש קשר
                      </div>
                      {" "}
                      <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
                        {(v.fSup || []).map((x, i8) => (
                          <Fragment key={i8}>
                            <div style={sx("min-width:0")}>
                              <label style={sx("display:block;font-size:12px;font-weight:500;margin-bottom:6px")}>{tx(x.label)}</label>
                              <input value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)} />
                              {x.hasErr ? (
                                <>
                                  <div style={sx("font-size:11.5px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div>
                                </>
                              ) : null}
                            </div>
                          </Fragment>
                        ))}
                      </div>
                      {" "}
                    </>
                  ) : null}
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.wzBlocks ? (
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px;display:flex;flex-direction:column;gap:22px" + (v.wzProj ? ";margin-top:16px" : ""))}>
                <Blocks list={v.secBlocks} />
                {v.wzChar ? (
                  <div>
                    {v.approvedYes ? (
                      <>
                        {" "}
                        {v.approvedNoFile ? (
                          <>
                            {" "}
                            <div className="hv-8" onClick={v.pickApproved} style={sx("margin-top:14px;border:1.5px dashed #C9C6BC;background:#FBFAF8;padding:22px;text-align:center;cursor:pointer;font-size:13px")}>
                              העלאת תוכנית מיגון מאושרת · PDF או DWG
                            </div>
                            {" "}
                          </>
                        ) : null}
                        {" "}
                        {v.approvedFile ? (
                          <>
                            {" "}
                            <div style={sx("margin-top:14px;border:1px solid #DEDCD5;display:flex;align-items:center;gap:14px;padding:12px 14px")}>
                              <div style={sx("width:30px;height:38px;border:1px solid #1A1A17;flex:none;display:flex;align-items:flex-end;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:9px;padding-bottom:4px")}>
                                PDF
                              </div>
                              <div style={sx("flex:1;min-width:0;font-size:13px;font-weight:500")}>תוכנית-מיגון-מאושרת.pdf</div>
                              <button className="hv-5" onClick={v.removeApproved} style={sx("height:28px;padding:0 10px;background:#fff;border:1px solid #DEDCD5;font-size:12px;cursor:pointer")}>
                                הסר
                              </button>
                            </div>
                            {" "}
                          </>
                        ) : null}
                        {" "}
                      </>
                    ) : null}
                    {" "}
                  </div>
                ) : null}
              </div>
            ) : null}
            {" "}
            {v.wzSummary ? (
              <>
                {" "}
                <div style={sx("display:flex;flex-direction:column;gap:12px")}>
                  {(v.sumSecs || []).map((s, i23) => (
                    <Fragment key={i23}>
                      <div style={sx("background:#fff;border:1px solid #DEDCD5")}>
                        {" "}
                        <div style={sx("display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid #EDEBE4")}>
                          <div style={sx("font-size:13.5px;font-weight:600")}>{tx(s.title)}</div>
                          <button className="hv-5" onClick={s.edit} style={sx("height:28px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12px;cursor:pointer")}>
                            עריכה
                          </button>
                        </div>
                        {" "}
                        <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 24px;padding:6px 18px 10px")}>
                          {(s.rows || []).map((r, i24) => (
                            <Fragment key={i24}>
                              <div style={sx("display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid #F4F2ED;font-size:12.5px")}>
                                <span style={sx("color:#8C8A82")}>{tx(r.label)}</span>
                                <span style={sx("text-align:left")}>{tx(r.value)}</span>
                              </div>
                            </Fragment>
                          ))}
                        </div>
                        {" "}
                      </div>
                    </Fragment>
                  ))}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.wzSent ? (
              <>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:40px 26px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px")}>
                  <div style={sx("width:44px;height:44px;border-radius:50%;background:#2F6F4E;color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px")}>
                    ✓
                  </div>
                  <div style={sx("font-size:19px;font-weight:600")}>השאלון נשלח</div>
                  <div style={sx("font-size:13px;color:#6B6A63")}>הפרויקט נפתח והשרטוט מוכן להצבה</div>
                  <button className="hv-1" onClick={v.goCanvas} style={sx("margin-top:10px;height:42px;padding:0 26px;background:#4C6EF5;color:#fff;border:0;font-size:13.5px;font-weight:500;cursor:pointer")}>
                    פתח את השרטוט
                  </button>
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.wzUpload ? (
              <>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px")}>
                  {" "}
                  <div style={sx("font-size:13px;font-weight:500;margin-bottom:14px")}>{tx(v.uploadNeed)}</div>
                  <input ref={v.fileInputRef} type="file" accept=".dwg" multiple hidden onChange={v.onDrawingInput} />
                  <div className="hv-8" onClick={v.pickFile} onDragOver={v.onDrawingDragOver} onDrop={v.onDrawingDrop} style={sx("border:1.5px dashed #C9C6BC;background:#FBFAF8;padding:46px 24px;text-align:center;cursor:pointer")}>
                    {" "}
                    <div style={sx("width:40px;height:40px;border:2px solid #4C6EF5;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;font-size:19px;color:#4C6EF5")}>
                      ↑
                    </div>
                    {" "}
                    <div style={sx("font-size:15px;font-weight:500;margin-bottom:6px")}>גרור לכאן שרטוטים אדריכליים או בחר קבצים</div>
                    {" "}
                    <div style={sx("font-size:12.5px;color:#8C8A82")}>DWG בלבד · אפשר כמה קבצים יחד · קנה מידה 1:100 או 1:50 · עד 80MB לקובץ</div>
                    {" "}
                  </div>
                  {v.hasUploadError ? <div style={sx("font-size:11.5px;color:#C2255C;margin-top:8px")}>{tx(v.uploadError)}</div> : null}
                  {" "}
                  {v.uploads.length ? <div style={sx("margin-top:18px;font-size:12px;color:#8C8A82")}>{tx(v.uploadCount)}</div> : null}
                  {v.uploads.map(u => (
                    <div key={u.key} style={sx("margin-top:10px;border:1px solid #DEDCD5;display:flex;align-items:center;gap:14px;padding:14px 16px")}>
                      <div style={sx("width:34px;height:42px;border:1px solid #1A1A17;flex:none;display:flex;align-items:flex-end;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:9px;padding-bottom:4px")}>
                        DWG
                      </div>
                      <div style={sx("flex:1;min-width:0")}>
                        <div style={sx("font-size:13.5px;font-weight:500")}>{tx(u.name)}</div>
                        <div style={sx("font-size:11.5px;color:#8C8A82;font-family:'IBM Plex Mono',monospace")}>{tx(u.meta)}</div>
                      </div>
                      <div style={sx(u.statusStyle)}>{tx(u.statusText)}</div>
                      <button className="hv-5" onClick={u.remove} title="הסרה" style={sx("width:28px;height:28px;background:#fff;border:1px solid #DEDCD5;cursor:pointer;font-size:14px;color:#8C8A82;flex:none")}>✕</button>
                    </div>
                  ))}
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.showWizNav ? (
              <>
                {" "}
                <div style={sx("display:flex;justify-content:space-between;align-items:center;margin-top:24px")}>
                  <button className="hv-5" onClick={v.wizPrev} style={sx("height:42px;padding:0 20px;background:#fff;border:1px solid #DEDCD5;font-size:13.5px;cursor:pointer")}>
                    חזרה
                  </button>
                  <button className="hv-1" onClick={v.wizNext} style={sx("height:42px;padding:0 26px;background:#4C6EF5;color:#fff;border:0;font-size:13.5px;font-weight:500;cursor:pointer")}>
                    {tx(v.wizNextLabel)}
                  </button>
                </div>
                {" "}
              </>
            ) : null}
            {" "}
          </div>
          {" "}
        </div>
      </div>
    </>
  );
}
