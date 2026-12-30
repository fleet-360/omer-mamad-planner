// One text field of a form: its label (a red star when it has to be filled in), the input, and what is wrong with it.
// x comes from OmerApp.jsx fld() / need(); children = whatever stands beside the label, note = under the field.
import { sx, tx } from './dom.jsx';

export function Field({ x, children, note }) {
  const id = "f-" + x.key;
  return (
    <div style={sx("min-width:0")}>
      <div style={sx("font-size:13px;font-weight:500;margin-bottom:6px")}>
        <label htmlFor={id}>{tx(x.label)}{x.required ? <span aria-hidden="true" data-required style={sx("color:#C2255C;font-weight:700;margin-inline-start:4px")}>*</span> : null}</label>
        {children}
      </div>
      <input id={id} value={x.value} onChange={x.set} onBlur={x.blur} type={x.type} placeholder={x.ph} style={sx(x.style)}
        aria-required={!!x.required} aria-invalid={x.hasErr} aria-describedby={x.hasErr ? id + "-err" : undefined} />
      {x.hasErr ? <div id={id + "-err"} style={sx("font-size:12px;color:#C2255C;margin-top:5px")}>{tx(x.err)}</div> : null}
      {note}
    </div>
  );
}

/** What the star means, over a form that has one. */
export const RequiredNote = () => <div data-required-note style={sx("font-size:12.5px;color:#55544D;margin-bottom:14px")}><span style={sx("color:#C2255C;font-weight:700")}>*</span> שדה חובה</div>;
