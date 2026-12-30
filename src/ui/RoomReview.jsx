// The review of the plan, one room at a time: its own issues, the Omer's place, and the step to the next room.
// Values and handlers come from `r` (src/app/OmerApp.jsx -> reviewRoom).
import { useState } from 'react';
import { sx, tx } from './dom.jsx';
import Alert from './Alert.jsx';
import ElementIcon from './ElementIcon.jsx';
import { NEXT, PREV } from './arrows.jsx';

const LINE = 'display:flex;align-items:center;gap:8px;font-size:12.5px;line-height:1.45';
const LINK = 'border:0;background:none;padding:2px 0;font-size:12.5px;font-weight:600;font-family:inherit;color:#4C6EF5;cursor:pointer;flex:none';
const STEP = 'height:32px;padding:0 11px;display:flex;align-items:center;gap:6px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;font-family:inherit;';
const DOT = { ok: '#2F6F4E', no: '#C2255C', issue: '#D9480F', '': '#8C8A82' };
const SAYS = { ok: 'אושר', no: 'נדחה', issue: 'יש בעיות לטיפול', '': 'ממתין לאישור' };

/** The ceiling's height, for every room or for this one alone. */
function Ceiling({ c }) {
  const [cm, setCm] = useState(String(c.value || '')), [one, setOne] = useState(c.start), [bad, setBad] = useState(false);
  const save = () => (+cm >= 150 && +cm <= 600 ? c.set(+cm, !one) : setBad(true));
  return (
    <div data-ceiling style={sx("margin-top:8px;display:flex;flex-direction:column;gap:7px")}>
      <div style={sx("display:flex;align-items:center;gap:6px")}>
        <input data-ceiling-cm type="number" aria-label="גובה תקרת הבטון מפני הריצוף (ס״מ)" value={cm} placeholder="260" dir="ltr"
          onChange={(e) => { setCm(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
          style={sx("width:84px;height:32px;border:1px solid #DEDCD5;background:#fff;padding:0 8px;font-family:'IBM Plex Mono',monospace;font-size:13px")} />
        <span style={sx("font-size:12px")}>ס״מ</span>
        <button data-ceiling-save onClick={save} style={sx("height:32px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;font-size:12.5px;font-weight:600;font-family:inherit;cursor:pointer")}>שמירה</button>
      </div>
      {c.scope ? (
        <div role="radiogroup" aria-label="על מה הגובה חל" style={sx("display:flex;gap:14px;font-size:12.5px")}>
          {[[false, 'לכל הממ״דים'], [true, 'רק לממ״ד הזה']].map(([k, label]) => (
            <label key={label} style={sx("display:flex;align-items:center;gap:5px;cursor:pointer")}>
              <input type="radio" name="ceiling-scope" data-ceiling-scope={k ? 'one' : 'all'} checked={one === k} onChange={() => setOne(k)} style={sx("margin:0;accent-color:#4C6EF5")} />{label}
            </label>
          ))}
        </div>
      ) : null}
      {c.scope && !one && c.others ? <span data-ceiling-over style={sx("font-size:12px;line-height:1.45;color:#B84300")}>{tx('יחליף גם את הגובה שהוזן בנפרד בממ״ד ' + c.others)}</span> : null}
      {bad ? <span role="alert" style={sx("font-size:12px;font-weight:600;color:#C2255C")}>יש להקליד גובה בין 150 ל-600 ס״מ</span> : null}
    </div>
  );
}

/** The elements that are not on the drawing: each one is dragged to it, or told to be already in the architect's plan. */
function Todo({ c }) {
  const color = !c.left ? '#2F6F4E' : c.block ? '#C2255C' : '#4C6EF5';
  return (
    <div key={c.flash || 'still'} data-todo={c.left} data-flash={c.flash ? '' : undefined}
      style={sx("border:1.5px solid " + color + ";background:#fff;overflow:hidden;" + (c.flash ? "animation:" + (c.block ? "blockBlink" : "alertBlink") + " .55s ease-in-out 6 alternate" : ""))}>
      <div style={sx("padding:9px 11px;background:" + (!c.left ? '#EEF6F1' : c.block ? '#FFF0F4' : '#F7F8FF'))}>
        <div style={sx("font-size:13px;font-weight:700;line-height:1.4;color:" + color)}>{tx(!c.left ? 'כל הרכיבים מטופלים' : c.left === 1 ? 'נותר להציב רכיב אחד' : 'נותר להציב ' + c.left + ' רכיבים')}</div>
        {c.left ? <div style={sx("font-size:12px;line-height:1.5;color:#4A4943")}>גוררים את הרכיב אל הממ״ד, או מסמנים שהוא כבר קיים בתוכנית</div> : null}
      </div>
      {c.rows.map((g) => (
        <div key={g.t} data-todo-row style={sx("display:flex;align-items:center;gap:9px;min-height:42px;padding:5px 11px;border-top:1px solid #EDEBE4;font-size:12.5px")}>
          <span style={sx("flex:none;display:flex;" + (g.on ? 'opacity:.45' : ''))}><ElementIcon t={g.t} color={g.color} size={24} /></span>
          <span style={sx("flex:1;min-width:0;line-height:1.35;" + (g.on ? 'color:#6B6A63' : 'font-weight:500'))}>{tx(g.name)}</span>
          <button data-has={g.t} aria-pressed={g.on} disabled={!g.set} onClick={g.set || undefined} title={g.on && g.set ? 'לחיצה מבטלת את הסימון' : undefined} className={g.on ? undefined : 'hv-5'}
            style={sx("flex:none;height:30px;padding:0 11px;display:flex;align-items:center;gap:5px;font-size:12px;font-family:inherit;" + (g.set ? 'cursor:pointer;' : '') + (g.on ? 'background:#EEF6F1;color:#2F6F4E;border:1px solid #2F6F4E;font-weight:600' : 'background:#fff;color:#1A1A17;border:1px solid #DEDCD5'))}>
            {g.on ? <span aria-hidden="true">✓</span> : null}כבר קיים
          </button>
        </div>
      ))}
    </div>
  );
}

/** The AC method and the indoor unit, for the whole plan: they decide whether an Omer is needed at all. */
function Hvac({ c }) {
  const box = "height:32px;width:100%;border:1px solid #DEDCD5;background:#fff;padding:0 6px;font-size:12.5px;font-family:inherit";
  return (
    <div data-hvac-line>
      <div style={sx(LINE)}><b style={sx("font-weight:600")}>מיזוג</b><span data-hvac-now style={sx("flex:1")}>{tx(c.now)}</span><button data-hvac-edit aria-expanded={c.open} onClick={c.toggle} style={sx(LINK)}>{c.open ? 'סגירה' : 'שינוי'}</button></div>
      <div data-hvac-needs style={sx("font-size:11.5px;line-height:1.45;color:#6B6A63")}>{tx(c.needs)}</div>
      {c.open ? (
        <div style={sx("margin-top:8px;display:grid;grid-template-columns:auto 1fr;gap:7px 10px;align-items:center;font-size:12.5px")}>
          <label htmlFor="hvac-method">שיטה</label>
          <select id="hvac-method" data-hvac-method value={c.method} onChange={(e) => c.set({ hvac: e.target.value })} style={sx(box)}>{c.methods.map((m) => <option key={m}>{m}</option>)}</select>
          {c.unit ? (
            <>
              <label htmlFor="hvac-unit">יחידה בממ״ד</label>
              <select id="hvac-unit" data-hvac-unit value={c.unit} onChange={(e) => c.set({ unit: e.target.value })} style={sx(box)}>{['קירית', 'תקרתית'].map((m) => <option key={m}>{m}</option>)}</select>
            </>
          ) : null}
          <span style={sx("grid-column:1/-1;font-size:11.5px;color:#6B6A63")}>חל על כל הממ״דים בתוכנית</span>
        </div>
      ) : null}
    </div>
  );
}

export default function RoomReview({ r }) {
  const now = r.omer && r.omer.now.find((o) => o.on);
  return (
    <div data-room-review={r.key} style={sx("display:flex;flex-direction:column;min-height:calc(100% - 43px)")}>
      <div style={sx("padding:12px 14px;border-bottom:1px solid #EDEBE4;display:flex;flex-direction:column;gap:10px")}>
        <div style={sx("display:flex;align-items:center;gap:8px")}>
          {r.of > 1 ? <button data-room-prev className="hv-5" disabled={!r.prev} onClick={r.prev || undefined} style={sx(STEP + (r.prev ? 'cursor:pointer' : 'opacity:.4;cursor:default'))}>{PREV}הקודם</button> : null}
          <button onClick={r.focus} title="הצגה על התוכנית" style={sx("flex:1;min-width:0;border:0;background:none;padding:0;text-align:center;font-family:inherit;cursor:pointer;color:#1A1A17")}>
            <span style={sx("display:block;font-size:14px;font-weight:700")}>{tx(r.name)}</span>
            {r.of > 1 ? <span data-room-at style={sx("display:block;font-size:12px;color:#6B6A63")}>{tx(r.at + ' מתוך ' + r.of)}</span> : null}
          </button>
          {r.of > 1 ? <button data-room-next className="hv-5" disabled={!r.next} onClick={r.next || undefined} style={sx(STEP + (r.next ? 'cursor:pointer' : 'opacity:.4;cursor:default'))}>הבא{NEXT}</button> : null}
        </div>
        {r.of > 1 ? (
          <div style={sx("display:flex;flex-wrap:wrap;gap:5px;justify-content:center")}>
            {r.rooms.map((k) => (
              <button key={k.key} data-room-dot={k.state || 'open'} onClick={k.go} title={k.name + ' · ' + SAYS[k.state]} aria-label={k.name + ' · ' + SAYS[k.state]} aria-current={k.on || undefined}
                style={sx("min-width:34px;height:26px;padding:0 7px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:11.5px;font-weight:600;font-family:inherit;cursor:pointer;border:" + (k.on ? '2px solid #1A1A17' : '1px solid ' + DOT[k.state]) + ";background:" + (k.state === 'ok' ? '#EEF6F1' : k.state === 'no' ? '#FCEFF3' : '#fff') + ";color:" + DOT[k.state])}>
                {tx(k.short)}{k.state === 'issue' ? <span aria-hidden="true" style={sx("width:7px;height:7px;border-radius:50%;background:#D9480F")} /> : k.state === 'ok' ? <span aria-hidden="true">✓</span> : k.state === 'no' ? <span aria-hidden="true">×</span> : null}
              </button>
            ))}
          </div>
        ) : null}
        <div style={sx("font-size:11.5px;color:#6B6A63;text-align:center")}>{tx(r.meta)}</div>
      </div>

      <div style={sx("flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:12px")}>
        {r.hvac ? <Hvac c={r.hvac} /> : null}
        {r.sprinkler ? (
          <div data-spr-line style={sx(LINE)}><b style={sx("font-weight:600")}>ספרינקלר</b><span data-spr-now style={sx("flex:1")}>{r.sprinkler.open ? 'טרם נקבע' : r.sprinkler.on ? 'יש' : 'אין'} <span style={sx("color:#6B6A63")}>· {r.sprinkler.by}</span></span>
            {r.sprinkler.open ? <button data-spr-none onClick={() => r.sprinkler.set(false)} style={sx(LINK)}>אין</button> : null}
            <button data-spr-set onClick={() => r.sprinkler.set(!r.sprinkler.on)} style={sx(LINK)}>{r.sprinkler.on ? 'הסרה' : 'הוספה'}</button></div>
        ) : null}
        {r.todo && r.todo.block ? <Todo c={r.todo} /> : null}
        {r.alerts.length ? <div style={sx("display:flex;flex-direction:column;gap:7px")}>{r.alerts.map((c) => <Alert key={c.title + c.text} c={c}>{c.ceiling ? <Ceiling key={r.key} c={c.ceiling} /> : null}</Alert>)}</div> : null}
        {r.todo && !r.todo.block ? <Todo c={r.todo} /> : null}
        {r.pipe ? (
          <div data-pipe-line>
            <div style={sx(LINE)}><b style={sx("font-weight:600")}>קוטר צינורות האוויר</b><span style={sx("flex:1")} />
              {[4, 8].map((n) => (
                <button key={n} data-pipe={n} aria-pressed={r.pipe.value === n} onClick={() => r.pipe.value !== n && r.pipe.set(n)}
                  style={sx("height:28px;min-width:44px;font-size:12.5px;font-family:inherit;cursor:pointer;color:#1A1A17;background:" + (r.pipe.value === n ? '#F7F8FF' : '#fff') + ";border:1px solid " + (r.pipe.value === n ? '#4C6EF5' : '#DEDCD5') + ";font-weight:" + (r.pipe.value === n ? 600 : 400))}>{n}״</button>
              ))}
            </div>
            <div style={sx("font-size:11.5px;line-height:1.45;color:#6B6A63")}>כניסה ושחרור יחד, לפי מערכת הסינון</div>
            {r.pipe.all ? <button data-pipe-all onClick={r.pipe.all.go} style={sx(LINK)}>{tx(r.pipe.all.label)}</button> : null}
          </div>
        ) : null}
        {r.ceiling ? (
          <div data-ceiling-line>
            <div style={sx(LINE)}><b style={sx("font-weight:600")}>גובה התקרה</b><span style={sx("flex:1")}>{r.ceiling.value} ס״מ{r.ceiling.one ? ' · רק בממ״ד הזה' : ''}</span><button data-ceiling-edit aria-expanded={r.ceiling.open} onClick={r.ceiling.toggle} style={sx(LINK)}>{r.ceiling.open ? 'סגירה' : 'שינוי'}</button></div>
            {r.ceiling.open ? <Ceiling key={r.key} c={r.ceiling} /> : null}
          </div>
        ) : null}
        {r.omer ? (
          <div role="group" aria-label="מיקום העומר" style={sx("display:flex;flex-direction:column;gap:5px")}>
            <div data-omer-line style={sx(LINE)}>
              <b style={sx("font-weight:600")}>מיקום העומר</b>
              <span style={sx("flex:1")}>{tx(now ? now.label : r.omer.manual ? 'מיקום ידני' : 'לא הוצב')}</span>
              <button data-omer-swap aria-expanded={r.omer.open} onClick={r.omer.toggle} style={sx(LINK)}>{r.omer.open ? 'סגירה' : 'החלפה'}</button>
            </div>
            {r.omer.open ? r.omer.now.map((o) => (
              <button key={o.num} className="hv-5" onClick={o.pick} aria-pressed={o.on} title={o.title}
                style={sx("display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:4px 9px;text-align:start;font-size:12px;font-family:inherit;cursor:pointer;color:#1A1A17;background:" + (o.on ? '#F7F8FF' : '#fff') + ";border:1px solid " + (o.on ? '#4C6EF5' : '#DEDCD5'))}>
                <span style={sx("width:18px;height:18px;flex:none;border-radius:50%;color:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;background:" + (o.on ? r.omer.color : '#8C8A82'))}>{o.num}</span>
                <span style={sx("flex:1")}>{tx(o.label)}
                  {o.warnText ? <span data-omer-warn="" style={sx("display:block;font-size:11px;color:#B84300;line-height:1.4")}>{tx(o.warnText)}</span> : null}
                  {o.route ? <span data-omer-route="" title={o.route.text} style={sx("display:block;font-size:11px;color:#6B6A63;line-height:1.4")}>{tx('צנרת הגז:')} {tx(o.route.label)}</span> : null}
                </span>
              </button>
            )) : null}
            {r.omer.open && now ? <div style={sx("font-size:11.5px;color:#6B6A63;line-height:1.45")}>{tx(now.why)}{now.route ? <span data-omer-route-why="" style={sx("display:block")}>{tx('צנרת הגז:')} {tx(now.route.text)}. <b style={sx("font-weight:600")}>{tx(r.omer.routeNote)}</b></span> : null}</div> : null}
            {r.omer.fix ? <div data-omer-fix="" style={sx("font-size:11.5px;color:#B84300;line-height:1.45")}>{tx('אין מיקום תקין. השינוי הקטן ביותר שיפתור:')} {tx(r.omer.fix)}</div> : null}
          </div>
        ) : null}
        {r.notes.length ? (
          <div style={sx("display:flex;flex-direction:column;gap:5px")}>
            {r.notes.map((n, i) => (
              <div key={i} style={sx("display:flex;gap:7px;font-size:12px;color:#4A4943;line-height:1.5")}>
                <span style={sx("flex:none;font-weight:600;color:" + (n.level > 0 ? '#2F6F4E' : '#E8590C'))}>{n.icon}</span><span data-note="">{tx(n.text)}</span>
              </div>
            ))}
          </div>
        ) : null}
        {r.twins ? (
          <div data-twins style={sx("padding:9px 10px;background:#F2F4FF;border:1px solid #D9DFFC;display:flex;gap:8px;align-items:center")}>
            <div style={sx("flex:1;min-width:0;font-size:11.5px;line-height:1.45;color:#3B4A9C")}>{r.twins.go ? <b style={sx("display:block;color:#1A1A17;font-size:12px")}>אותו ממ״ד חוזר בשרטוט</b> : null}{tx(r.twins.who)}</div>
            {r.twins.go ? <button data-twins-go onClick={r.twins.go} className="hv-1" style={sx("height:30px;padding:0 11px;background:#4C6EF5;color:#fff;border:0;font-size:12px;font-weight:500;font-family:inherit;cursor:pointer;flex:none")}>{tx(r.twins.label)}</button> : null}
          </div>
        ) : null}
      </div>

      <div style={sx("padding:12px 14px;border-top:1px solid #EDEBE4;background:#FBFAF8;display:flex;flex-direction:column;gap:8px;position:sticky;bottom:0")}>
        {r.done ? (
          <div style={sx("display:flex;gap:6px;align-items:center")}>
            <div data-room-done style={sx("flex:1;height:40px;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:600;" + (r.state === 'approved' ? 'background:#EEF6F1;color:#2F6F4E' : 'background:#FCEFF3;color:#C2255C'))}>{tx(r.doneLabel)}</div>
            <button data-room-onward className="hv-1" onClick={r.onward.go} style={sx("height:40px;padding:0 13px;display:flex;align-items:center;gap:6px;background:#4C6EF5;color:#fff;border:0;font-size:13px;font-weight:600;font-family:inherit;cursor:pointer")}>{tx(r.onward.label)}{NEXT}</button>
          </div>
        ) : r.busy ? null : (
          <>
            <button data-approve className="hv-1" disabled={!!r.notYet} title={r.notYet || undefined} onClick={r.approve}
              style={sx("height:40px;background:#4C6EF5;color:#fff;border:0;font-size:13.5px;font-weight:600;font-family:inherit;" + (r.notYet ? 'opacity:.45;cursor:not-allowed' : 'cursor:pointer'))}>{tx(r.approveLabel)}</button>
            {r.notYet ? <div data-not-yet style={sx("font-size:11.5px;line-height:1.45;color:#5F5D56")}>{tx(r.notYet)}</div> : null}
            <div style={sx("display:flex;gap:6px")}>
              <button data-replan className="hv-5" onClick={r.retry} title="מוחק את הרכיבים בממ״ד הזה, גם את אלה שהוצבו ידנית, ומציב אותם מחדש" style={sx("flex:1;height:32px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;font-family:inherit;cursor:pointer")}>תכנון מחדש</button>
              <button className="hv-10" onClick={r.reject} style={sx("flex:1;height:32px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;font-family:inherit;color:#C2255C;cursor:pointer")}>דחה</button>
            </div>
          </>
        )}
        {r.all ? (
          <>
            {r.all.waiting ? <div data-waiting-rooms style={sx("font-size:11.5px;line-height:1.45;color:#5F5D56")}>{tx('עוד לא מוכנים לאישור: ממ״ד ' + r.all.waiting)}</div> : null}
            <button data-approve-all className="hv-5" disabled={r.all.locked} onClick={r.all.go} style={sx("height:36px;background:#fff;color:#1A1A17;border:1px solid #1A1A17;font-size:12.5px;font-weight:500;font-family:inherit;" + (r.all.locked ? 'opacity:.45;cursor:not-allowed' : 'cursor:pointer'))}>{tx('אשר את כל הממ״דים')}</button>
          </>
        ) : null}
      </div>
    </div>
  );
}
