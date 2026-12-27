// The first visit to a drawing the architect uploaded: four short tips, each pointing at its part of the screen.
// Nothing is blocked underneath; "דלג" or the last "הבנתי" ends it for good (OmerApp keeps that in localStorage).
import { useEffect, useState } from 'react';
import { sx } from './dom.jsx';

const NEXT = <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M8 2L4 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>;
const PREV = <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>;

export default function Tour({ steps, onDone }) {
  const [i, setI] = useState(0), [rect, setRect] = useState(null);
  const st = steps[i];
  useEffect(() => {
    const find = () => {
      const el = st && document.querySelector(st.sel);
      const r = el && el.getBoundingClientRect();
      setRect(r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    };
    find();
    const t = setInterval(find, 400);
    window.addEventListener('resize', find);
    return () => { clearInterval(t); window.removeEventListener('resize', find); };
  }, [i, st]);
  if (!st) return null;
  const W = 320, vw = window.innerWidth, vh = window.innerHeight;
  // under the target, or above it when it reaches low; the middle of the drawing when the target is the drawing itself
  const big = rect && rect.h > vh * 0.5;
  const top = !rect ? vh / 2 - 80 : big ? rect.y + rect.h / 2 - 80 : rect.y + rect.h + 12 + 170 < vh ? rect.y + rect.h + 12 : Math.max(12, rect.y - 12 - 170);
  const left = !rect ? vw / 2 - W / 2 : Math.min(vw - W - 12, Math.max(12, rect.x + rect.w / 2 - W / 2));
  return (
    <>
      {rect && !big ? <div style={sx(`position:fixed;left:${rect.x - 4}px;top:${rect.y - 4}px;width:${rect.w + 8}px;height:${rect.h + 8}px;border:2px solid #4C6EF5;box-shadow:0 0 0 4px rgba(76,110,245,.18);pointer-events:none;z-index:900;transition:all .2s`)} /> : null}
      <div data-tour={i + 1} role="dialog" aria-label={st.title}
        style={sx(`position:fixed;left:${left}px;top:${top}px;width:${W}px;z-index:901;background:#1A1A17;color:#fff;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.25);direction:rtl`)}>
        <div style={sx("display:flex;align-items:center;justify-content:space-between;margin-bottom:6px")}>
          <b style={sx("font-size:13.5px")}>{st.title}</b>
          <span style={sx("font-size:11px;color:#A8A69C;font-family:'IBM Plex Mono',monospace")}>{i + 1} מתוך {steps.length}</span>
        </div>
        <div style={sx("font-size:12.5px;line-height:1.55;color:#E8E6DF")}>{st.text}</div>
        <div style={sx("display:flex;gap:8px;margin-top:12px;align-items:center")}>
          {i ? (
            <button onClick={() => setI(i - 1)} style={sx("height:30px;padding:0 10px;background:transparent;color:#fff;border:1px solid #4A4943;cursor:pointer;font-size:12px;font-family:inherit;display:flex;align-items:center;gap:5px")}>
              {PREV}הקודם
            </button>
          ) : null}
          <div style={sx("flex:1")} />
          <button data-tour-skip onClick={onDone} style={sx("height:30px;padding:0 10px;background:transparent;color:#A8A69C;border:0;cursor:pointer;font-size:12px;font-family:inherit")}>דלג</button>
          <button data-tour-next onClick={() => (i + 1 < steps.length ? setI(i + 1) : onDone())}
            style={sx("height:30px;padding:0 12px;background:#4C6EF5;color:#fff;border:0;cursor:pointer;font-size:12.5px;font-weight:500;font-family:inherit;display:flex;align-items:center;gap:5px")}>
            {i + 1 < steps.length ? <>הבא{NEXT}</> : 'הבנתי'}
          </button>
        </div>
      </div>
    </>
  );
}
