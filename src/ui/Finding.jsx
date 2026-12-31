import { useEffect, useState } from 'react';
import { sx } from './dom.jsx';

const LONG = 90; // seconds: most drawings are read in less

/** The rooms are being looked for: something moves, the seconds count, and what can be done meanwhile. since = when it began. */
export default function Finding({ since, hint }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const sec = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <div data-finding style={sx("display:flex;align-items:center;gap:12px")}>
      <div aria-hidden="true" style={sx("width:18px;height:18px;flex:none;border-radius:50%;border:2px solid #DEDCD5;border-top-color:#4C6EF5;animation:spin 1s linear infinite")} />
      <div>
        <div style={sx("font-size:13px;font-weight:500")}><span role="status">מחפש ממ״דים בשרטוט</span>{" · "}<span data-finding-sec style={sx("font-variant-numeric:tabular-nums")}>{sec} שנ׳</span></div>
        <div style={sx("font-size:12px;font-weight:400;color:#6B6A63;margin-top:2px")}>{sec < LONG ? 'בדרך כלל עד דקה וחצי' : 'השרטוט הזה לוקח יותר מהרגיל, החיפוש נמשך'}{hint ? ". " + hint : ''}</div>
      </div>
    </div>
  );
}
