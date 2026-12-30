// One text field of a form: its label (a quiet "· חובה" when it has to be filled in; red is kept for a real problem), the input, and what is wrong with it.
// x comes from OmerApp.jsx fld() / need(); children = whatever stands beside the label, note = under the field.
import { sx, tx } from './dom.jsx';

export function Field({ x, children, note }) {
  const id = "f-" + x.key;
  return (
    <div style={sx("min-width:0")}>
      <div style={sx("font-size:13px;font-weight:500;margin-bottom:6px")}>
        <label htmlFor={id}>{tx(x.label)}{x.required ? <span aria-hidden="true" data-required style={sx("color:#6B6A63;font-size:12px;font-weight:400")}>{" · חובה"}</span> : null}</label>
        {children}
      </div>
      <input id={id} value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)}
        aria-required={!!x.required} aria-invalid={x.hasErr} aria-describedby={x.hasErr ? id + "-err" : undefined} />
      {x.hasErr ? <div id={id + "-err"} style={sx("font-size:12px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div> : null}
      {note}
    </div>
  );
}
