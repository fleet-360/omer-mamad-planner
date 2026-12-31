// פתיחת פרויקט
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import { Fragment, useRef, useState } from 'react';
import { sx, tx } from '../ui/dom.jsx';
import { Field } from '../ui/Field.jsx';
import Finding from '../ui/Finding.jsx';
import { PREV } from '../ui/arrows.jsx';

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
          <div id={b.id + '-label'} style={sx("font-size:13px;font-weight:500;margin-bottom:10px")}>
            {tx(b.title)}
            {b.required ? <span data-required style={sx("color:#6B6A63;font-size:12px;font-weight:400")}>{" · חובה"}</span> : null}
            {b.hint ? <span style={sx("font-weight:400;color:#8C8A82")}>{" · "}{tx(b.hint)}</span> : null}
            <NoteButton n={b.note} />
          </div>
          <div id={b.id} role="group" tabIndex={-1} aria-labelledby={b.id + '-label'} aria-describedby={b.gap && b.gap.hasErr ? b.id + '-err' : undefined} style={sx("display:flex;gap:8px;flex-wrap:wrap;outline:none")}>
            {b.opts.map((o, k) => (
              <Fragment key={k}>
                <button aria-pressed={o.on} onClick={o.go} style={sx(o.style)}>{tx(o.label)}</button>
              </Fragment>
            ))}
          </div>
          {b.gap && b.gap.hasErr ? <div id={b.id + '-err'} role="alert" style={sx("font-size:12px;font-weight:500;color:#C2255C;margin-top:6px")}>{tx(b.gap.err)}</div> : null}
          {b.help ? <div style={sx("font-size:11.5px;line-height:1.5;color:#6B6A63;margin-top:6px")}>{tx(b.help)}</div> : null}
          <NoteBox n={b.note} />
        </div>
      ) : null}
      {b.isFields ? (
        <div>
          {b.title ? <div style={sx("font-size:13px;font-weight:500;margin-bottom:10px")}>{tx(b.title)}</div> : null}
          <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
            {b.fields.map((x, k) => (
              <Fragment key={k}>
                <Field x={x} note={<NoteBox n={x.note} />}><NoteButton n={x.note} /></Field>
              </Fragment>
            ))}
          </div>
          {b.hint ? <div style={sx("font-size:11.5px;color:#8C8A82;margin-top:6px")}>{tx(b.hint)}</div> : null}
        </div>
      ) : null}
      {b.isText ? (
        <div>
          {b.title ? <div style={sx("font-size:13px;font-weight:500;margin-bottom:8px")}>{tx(b.title)}</div> : null}
          <div style={sx("font-size:13.5px;line-height:1.65;color:#4A4943;white-space:pre-line")}>{tx(b.body)}</div>
        </div>
      ) : null}
      {b.isGroup ? (
        <div style={sx("border:1px solid #EDEBE4;background:#FBFAF8;padding:16px 18px;display:flex;flex-direction:column;gap:16px")}>
          <div style={sx("font-size:14px;font-weight:600;color:#333229")}>
            {tx(b.title)}
            {b.hint ? <span style={sx("font-weight:400;color:#6B6A63")}>{" · "}{tx(b.hint)}</span> : null}
          </div>
          <Blocks list={b.blocks} />
        </div>
      ) : null}
    </Fragment>
  ));
}

const SIDE = "height:36px;padding:0 14px;display:flex;align-items:center;gap:7px;background:#fff;border:1px solid #DEDCD5;font-size:13px;cursor:pointer;font-family:inherit;white-space:nowrap";

/** Another file in the place of this drawing. What was placed on the old one is lost, so that is said before a file is chosen. */
function Replace({ u }) {
  const [ask, setAsk] = useState(false), input = useRef(null);
  return (
    <>
      <input ref={input} data-replace-file type="file" accept=".dwg,.dxf,.pdf" hidden onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; setAsk(false); if (file) u.replace(file); }} />
      <button data-replace className="hv-5" onClick={() => (u.planned ? setAsk(!ask) : input.current.click())} style={sx("height:32px;padding:0 14px;background:#fff;border:1px solid #DEDCD5;cursor:pointer;font-size:12.5px;font-weight:500;white-space:nowrap;flex:none")}>החלפת שרטוט</button>
      {ask ? (
        <div role="alert" data-replace-ask style={sx("order:1;flex-basis:100%;border:1px solid #F0C08A;background:#FFFBF5;padding:12px 14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap")}>
          <div style={sx("flex:1;min-width:240px;font-size:12.5px;line-height:1.5")}><b>ההצבה על השרטוט הזה לא תעבור לשרטוט החדש, כי הקירות שונים.</b> השרטוט הקודם וההצבה עליו יימחקו כשהשרטוט החדש יעלה. פרטי הפרויקט נשארים.</div>
          <button className="hv-5" onClick={() => setAsk(false)} style={sx("height:32px;padding:0 14px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer")}>ביטול</button>
          <button data-replace-pick className="hv-1" onClick={() => input.current.click()} style={sx("height:32px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;font-size:12.5px;font-weight:500;cursor:pointer")}>בחירת שרטוט חדש</button>
        </div>
      ) : null}
    </>
  );
}

export default function Wizard({ v }) {
  return (
    <>
      <div data-wizard style={sx("flex:1;display:grid;grid-template-columns:264px minmax(0,1fr);min-height:calc(100vh - 52px)")}>
        <div style={sx("background:#fff;border-left:1px solid #DEDCD5;padding:26px 20px")}>
          {" "}
          <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:16px")}>{v.wizSent ? 'פרטי הפרויקט' : 'פתיחת פרויקט'}</div>
          {" "}
          {v.wizSent ? null : (
            <div style={sx("display:flex;border:1px solid #DEDCD5;margin-bottom:22px")}>
              <button onClick={v.setFull} style={sx(v.fullStyle)}>מלא</button>
              <button onClick={v.setQuick} style={sx(v.quickStyle)}>מקוצר · ניסיון</button>
            </div>
          )}
          {" "}
          <div style={sx("display:flex;flex-direction:column;gap:2px")}>
            {(v.wizSteps || []).map((w, i0) => (
              <Fragment key={i0}>
                <button data-step onClick={w.go} style={sx(w.style)}>
                  {" "}
                  <span style={sx(w.numStyle)}>{tx(w.num)}</span>
                  {" "}
                  <span style={sx("text-align:right;line-height:1.35")}>{tx(w.label)}{w.gap ? <b data-gap style={sx("color:#C2255C;font-weight:600")}>{" · "}{w.gap}</b> : null}</span>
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
            {v.wizBack || v.wizSwap ? (
              <div data-details-bar style={sx("display:flex;justify-content:space-between;gap:12px;margin-bottom:22px")}>
                {v.wizBack ? <button data-details-back className="hv-5" onClick={v.wizBack.go} style={sx(SIDE)}>{PREV}{v.wizBack.label}</button> : <span />}
                {v.wizSwap ? <button data-details-swap className="hv-5" onClick={v.wizSwap.go} style={sx(SIDE)}>{v.wizSwap.label}</button> : null}
              </div>
            ) : null}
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
                  <div style={sx("font-size:14px;font-weight:600;color:#333229;margin-bottom:18px")}>הפרויקט</div>
                  {" "}
                  <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
                    {(v.fProj || []).map((x, i1) => (
                      <Fragment key={i1}>
                        <Field x={x} />
                      </Fragment>
                    ))}
                  </div>
                  {" "}
                </div>
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px")}>
                  {" "}
                  <div style={sx("font-size:14px;font-weight:600;color:#333229;margin-bottom:18px")}>יזם</div>
                  {" "}
                  <div style={sx("display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px 20px")}>
                    {(v.fDev || []).map((x, i2) => (
                      <Fragment key={i2}>
                        <Field x={x} />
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
                            <Field x={x} />
                          </Fragment>
                        ))}
                      </div>
                      {" "}
                      <div style={sx("border-top:1px solid #EDEBE4;margin-top:22px;padding-top:18px")}>
                        {" "}
                        <div style={sx("font-size:14px;font-weight:600;color:#333229;margin-bottom:14px")}>אנשי קשר</div>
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
                                      <Field x={x} />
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
                  {v.hasSup ? null : (
                    <div style={sx("font-size:12px;color:#8C8A82;margin-top:12px")}>יש לבחור ״יש״ כדי למלא את פרטי החברה ואיש הקשר</div>
                  )}
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            {v.wzIntro && v.contactKept ? (
              <div data-contact-kept style={sx("display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:13px;color:#4A4943")}>
                הפרטים מולאו מהפעם הקודמת{" · "}
                <button onClick={v.contactKept} style={sx("border:0;background:none;padding:0;color:#4C6EF5;font-size:13px;cursor:pointer;font-family:inherit;text-decoration:underline")}>ניקוי</button>
              </div>
            ) : null}
            {v.wzBlocks ? (
              <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px;display:flex;flex-direction:column;gap:22px" + (v.wzSup ? ";margin-top:16px" : ""))}>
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
                          <div style={sx("font-size:13.5px;font-weight:600")}>{tx(s.title)}{s.gap ? <span data-sum-gap style={sx("color:#C2255C")}>{" · "}{s.gap}</span> : null}</div>
                          <button className="hv-5" onClick={s.edit} style={sx("height:28px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12px;cursor:pointer")}>
                            {s.gap ? 'להשלמה' : 'עריכה'}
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
            {v.wzUpload ? (
              <>
                {v.waitRooms ? (
                  <div role="status" data-wait-rooms={v.waitRooms} style={sx("margin-bottom:16px;padding:14px 16px;font-size:14px;line-height:1.55;" + (v.waitRooms === 'wait' ? "border:1px solid #C9D2FB;background:#F7F8FF" : "border:1px solid #F0C08A;background:#FFFBF5"))}>
                    {v.waitRooms === 'wait' ? <><b>השאלון נשלח.</b> מחפש ממ״דים בשרטוט, ונעבור לבדיקה כשיימצאו</>
                      : <><b>השאלון נשלח, אבל לא זוהה ממ״ד בשרטוט.</b> אפשר לסמן אותו ידנית ב״בדיקת הממ״דים״, או להחליף שרטוט</>}
                  </div>
                ) : null}
                {" "}
                <div style={sx("background:#fff;border:1px solid #DEDCD5;padding:26px")}>
                  {" "}
                  <div style={sx("font-size:13px;font-weight:500;margin-bottom:14px")}>{tx(v.uploadNeed)}</div>
                  <input ref={v.fileInputRef} type="file" accept=".dwg,.dxf,.pdf" multiple hidden onChange={v.onDrawingInput} />
                  <div className="hv-8" onClick={v.pickFile} onDragOver={v.onDrawingDragOver} onDrop={v.onDrawingDrop} style={sx("border:1.5px dashed #C9C6BC;background:#FBFAF8;padding:46px 24px;text-align:center;cursor:pointer")}>
                    {" "}
                    <div style={sx("width:40px;height:40px;border:2px solid #4C6EF5;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;font-size:19px;color:#4C6EF5")}>
                      ↑
                    </div>
                    {" "}
                    <div style={sx("font-size:15px;font-weight:500;margin-bottom:6px")}>גרור לכאן שרטוטים אדריכליים או בחר קבצים</div>
                    {" "}
                    <div style={sx("font-size:12.5px;color:#8C8A82")}>DWG · DXF · PDF וקטורי (לא סריקה) · אפשר כמה קבצים יחד · עד 80MB לקובץ · ב-PDF מאשרים את קנה המידה במדידה</div>
                    {" "}
                  </div>
                  {v.hasUploadError ? <div style={sx("font-size:11.5px;color:#C2255C;margin-top:8px")}>{tx(v.uploadError)}</div> : null}
                  {" "}
                  {v.uploads.length ? <div style={sx("margin-top:18px;font-size:12px;color:#8C8A82")}>{tx(v.uploadCount)}</div> : null}
                  {v.uploads.map(u => (
                    <div key={u.key} style={sx("margin-top:10px;border:1px solid #DEDCD5;display:flex;align-items:center;flex-wrap:wrap;gap:14px;padding:14px 16px")}>
                      <div style={sx("width:34px;height:42px;border:1px solid #1A1A17;flex:none;display:flex;align-items:flex-end;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:9px;padding-bottom:4px")}>
                        {(u.name.split('.').pop() || 'DWG').toUpperCase()}
                      </div>
                      <div style={sx("flex:1;min-width:0")}>
                        <div style={sx("font-size:13.5px;font-weight:500")}><bdi>{u.name}</bdi></div>
                        <div style={sx("font-size:11.5px;color:#8C8A82;font-family:'IBM Plex Mono',monospace")}>{tx(u.meta)}</div>
                        {u.problem ? <div role="alert" data-upload-problem style={sx("font-size:12.5px;line-height:1.5;color:#C2255C;margin-top:4px")}>{tx(u.problem)}</div> : null}
                      </div>
                      {u.finding ? <Finding since={u.finding} hint={v.waitRooms ? '' : 'אפשר להמשיך לשלב הבא בינתיים'} /> : <div role="status" style={sx(u.statusStyle)}>{tx(u.statusText)}</div>}
                      {u.retry ? <button data-detect-retry className="hv-1" onClick={u.retry} style={sx("height:32px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;cursor:pointer;font-size:12.5px;font-weight:500;white-space:nowrap;flex:none")}>נסה שוב</button> : null}
                      {u.openCanvas ? <button className="hv-1" onClick={u.openCanvas} style={sx("height:32px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;cursor:pointer;font-size:12.5px;font-weight:500;white-space:nowrap;flex:none")}>הצבת הרכיבים</button> : null}
                      {u.openRooms ? <button className="hv-1" onClick={u.openRooms} style={sx("height:32px;padding:0 14px;" + (u.openCanvas ? "background:#fff;border:1px solid #DEDCD5" : "background:#4C6EF5;color:#fff;border:0") + ";cursor:pointer;font-size:12.5px;font-weight:500;white-space:nowrap;flex:none")}>בדיקת הממ״דים</button> : null}
                      {u.replace ? <Replace u={u} /> : null}
                      <button className="hv-5" onClick={u.remove} title="הסרה" style={sx("width:28px;height:28px;background:#fff;border:1px solid #DEDCD5;cursor:pointer;font-size:14px;color:#8C8A82;flex:none")}>✕</button>
                    </div>
                  ))}
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
            <div style={sx("display:flex;justify-content:space-between;align-items:center;margin-top:24px")}>
              <button className="hv-5" onClick={v.wizPrev} style={sx("height:42px;padding:0 20px;background:#fff;border:1px solid #DEDCD5;font-size:13.5px;cursor:pointer")}>
                חזרה
              </button>
              <div style={sx("display:flex;gap:10px")}>
                {v.wizNextLabel ? (
                  <button className={v.wizSave ? 'hv-5' : 'hv-1'} onClick={v.wizNext} style={sx("height:42px;padding:0 26px;font-size:13.5px;font-weight:500;cursor:pointer;" + (v.wizSave ? "background:#fff;border:1px solid #DEDCD5" : "background:#4C6EF5;color:#fff;border:0"))}>
                    {tx(v.wizNextLabel)}
                  </button>
                ) : null}
                {v.wizSave ? <button data-save-details className="hv-1" onClick={v.wizSave.go} style={sx("height:42px;padding:0 26px;background:#4C6EF5;color:#fff;border:0;font-size:13.5px;font-weight:500;cursor:pointer")}>{v.wizSave.label}</button> : null}
              </div>
            </div>
            {v.sendFail ? (
              <div role="alert" data-send-fail style={sx("margin-top:16px;border:1px solid #C2255C;background:#FFF5F8;padding:14px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap")}>
                <div style={sx("flex:1;min-width:240px")}>
                  <div style={sx("font-size:14px;font-weight:600;color:#C2255C")}>{tx(v.sendFail.why)}</div>
                  <div style={sx("font-size:12.5px;color:#4A4943;margin-top:2px")}>{v.sendFail.kept}</div>
                </div>
                <button className="hv-5" onClick={v.sendFail.next.go} style={sx("height:38px;padding:0 16px;background:#fff;border:1px solid #DEDCD5;font-size:13px;cursor:pointer")}>{tx(v.sendFail.next.label)}</button>
                <button className="hv-1" onClick={v.sendFail.retry} style={sx("height:38px;padding:0 16px;background:#4C6EF5;color:#fff;border:0;font-size:13px;font-weight:500;cursor:pointer")}>לנסות שוב</button>
              </div>
            ) : null}
            {v.wizMissing ? <div role="alert" data-missing style={sx("margin-top:10px;text-align:end;font-size:13px;font-weight:500;color:#C2255C")}>{tx(v.wizMissing)}</div> : null}
            {" "}
          </div>
          {" "}
        </div>
      </div>
    </>
  );
}
