// One order of Omer devices for all the customer's drawings, on the projects screen: which drawings, which building and
// floors each stands for, how many of each version, and an Excel table as Oren keeps it (src/app/order.js).
import { sx } from '../ui/dom.jsx';

const TH = "padding:9px 12px;font-size:11.5px;font-weight:600;color:#6B6A63;text-align:start;border-bottom:1px solid #DEDCD5;background:#FBFAF8";
const TD = "padding:8px 12px;font-size:13px;color:#4A4943;border-bottom:1px solid #EDEBE4;text-align:start";
const NUM = ";text-align:center;font-variant-numeric:tabular-nums;width:62px";
const IN = "height:32px;border:1px solid #DEDCD5;background:#fff;padding:0 8px;font-family:inherit;font-size:13px;box-sizing:border-box;width:";
const OPEN = ";background:#FFF4E6;color:#8A3B0A;font-weight:600";
const HEAD = ['L', 'R', 'S', 'טרם נקבע', 'סה״כ'], KEYS = ['L', 'R', 'S', 'open', 'all'];

export default function Order({ o }) {
  return (
    <section data-order style={sx("background:#fff;border:1px solid #DEDCD5;margin-top:20px")}>
      <div style={sx("display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:16px 18px")}>
        <div style={sx("flex:1;min-width:260px")}>
          <h2 style={sx("font-size:17px;font-weight:600;margin:0 0 3px")}>סיכום הזמנה · התקני עומר</h2>
          <div style={sx("font-size:12.5px;color:#6B6A63;line-height:1.5")}>נספרים רק ממ״דים שאושרו. לשרטוט של קומה שחוזרת כותבים את כל הקומות, למשל: קרקע, 1-7</div>
        </div>
        <button data-order-excel className="hv-1" disabled={!o.total.all} onClick={o.excel}
          style={sx("height:40px;padding:0 20px;border:0;font-size:14px;font-weight:600;font-family:inherit;" + (o.total.all ? "background:#4C6EF5;color:#fff;cursor:pointer" : "background:#EDEBE4;color:#8C8A82;cursor:default"))}>הורדה לאקסל</button>
        <button onClick={o.close} style={sx("height:40px;padding:0 14px;background:#fff;border:1px solid #DEDCD5;font-size:13.5px;cursor:pointer;font-family:inherit")}>סגירה</button>
      </div>
      {o.busy ? <div style={sx("padding:0 18px 18px;font-size:13px;color:#6B6A63")}>טוען את התכנון של כל השרטוטים…</div> : (
        <table style={sx("width:100%;border-collapse:collapse")}>
          <thead>
            <tr><th style={sx(TH + ";width:34px")} /><th style={sx(TH)}>שרטוט</th><th style={sx(TH)}>בניין</th><th style={sx(TH)}>קומות</th>{HEAD.map((h) => <th key={h} style={sx(TH + NUM)}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {o.rows.map((r) => (
              <tr key={r.id} data-order-row={r.id} style={sx(r.on ? "" : "opacity:.5")}>
                <td style={sx(TD)}><input type="checkbox" checked={r.on} disabled={!r.can} onChange={r.toggle} aria-label={'לכלול בהזמנה: ' + r.name} style={sx("width:16px;height:16px;cursor:pointer")} /></td>
                <td style={sx(TD)}>
                  <div style={sx("font-weight:600;color:#1A1A17")}><bdi>{r.name}</bdi></div>
                  {r.sub ? <div style={sx("font-size:12px;color:#6B6A63")}>{r.sub}</div> : null}
                  {r.warn ? <div data-order-warn style={sx("font-size:12px;color:#B84300")}>{r.warn}</div> : null}
                </td>
                <td style={sx(TD)}><input data-order-building value={r.building} maxLength={30} onChange={(e) => r.set({ building: e.target.value })} aria-label={'בניין: ' + r.name} style={sx(IN + "80px")} /></td>
                <td style={sx(TD)}>
                  <input data-order-floors value={r.floors} maxLength={80} onChange={(e) => r.set({ floors: e.target.value })} aria-label={'קומות: ' + r.name} style={sx(IN + "130px")} />
                  {r.times > 1 ? <span style={sx("font-size:12px;color:#6B6A63;margin-inline-start:8px")}>{r.times} קומות</span> : null}
                </td>
                {KEYS.map((k) => <td key={k} data-order-count={k} style={sx(TD + NUM + (k === 'open' && r.count.open ? OPEN : ""))}>{r.count[k]}</td>)}
              </tr>
            ))}
            <tr data-order-total>
              <td style={sx(TD)} /><td colSpan={3} style={sx(TD + ";font-weight:600;color:#1A1A17")}>סה״כ להזמנה</td>
              {KEYS.map((k) => <td key={k} data-order-sum={k} style={sx(TD + NUM + ";font-weight:600;font-size:15px;color:#1A1A17" + (k === 'open' && o.total.open ? OPEN : ""))}>{o.total[k]}</td>)}
            </tr>
          </tbody>
        </table>
      )}
      <div style={sx("padding:10px 18px 14px;font-size:12px;color:#6B6A63")}>{o.legend}</div>
    </section>
  );
}
