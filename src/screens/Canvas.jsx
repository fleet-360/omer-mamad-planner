// קנבס שרטוט + הצבה אוטומטית
// Generated from the approved design (omer-mamad-planner) and kept 1:1 with it.
// Values and handlers come from `v` (see src/app/OmerApp.jsx -> renderVals).
import Shortcuts from '../ui/Shortcuts.jsx';
import { Fragment, useRef, useState } from 'react';
import { recolor } from '../app/theme.js';
import { sx, tx } from '../ui/dom.jsx';
import ElementIcon from '../ui/ElementIcon.jsx';
import Tags from '../ui/Tags.jsx';
import CheckRow from '../ui/CheckRow.jsx';

/** "Next" points left in Hebrew and stands to the left of its word (inline SVG: the browser never mirrors it). */
const NEXT = <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ flex: 'none' }}><path d="M8 2L4 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>;
import { WheelDiv } from '../ui/WheelDiv.jsx';
import { usePicture } from '../ui/usePicture.js';

/** Something open, told at first sight: orange = to be checked, red = it blocks the files. A click leads to where it is dealt with. */
function Alert({ c, where }) {
  const field = useRef(null), [bad, setBad] = useState(false);
  const save = () => { const x = field.current ? field.current.value : ''; if (!x || (c.input.min && (+x < c.input.min || +x > c.input.max))) setBad(true); else c.input.set(x); };
  const color = c.talk ? '#4A5568' : c.todo ? '#4C6EF5' : c.block ? '#C2255C' : '#D9480F', Tag = c.show && !c.input ? 'button' : 'div';
  const show = c.show && ((e) => { if (c.input) { if (e.target.closest('input,button')) return; field.current.focus(); } c.show(); });
  return (
    <Tag key={c.flash || 'still'} data-flash={c.flash ? '' : undefined} data-alert={c.talk ? 'talk' : c.todo ? 'todo' : c.block ? 'block' : 'warn'} data-alert-go={c.show ? '' : undefined} title={c.show ? 'הצגה בשרטוט' : undefined} onClick={show} style={sx("display:flex;gap:9px;align-items:flex-start;width:100%;text-align:start;font-family:inherit;padding:9px 11px;border:1.5px solid " + color + ";background:" + (c.talk ? '#F3F5F7' : c.todo ? '#F7F8FF' : c.block ? '#FFF0F4' : '#FFF1E6') + ";color:#1A1A17;" + (c.show ? "cursor:pointer;" : "") + (c.flash ? "animation:" + (c.talk ? "talkBlink" : c.block ? "blockBlink" : "alertBlink") + " .55s ease-in-out 6 alternate" : ""))}>
      <span aria-hidden="true" style={sx("flex:none;width:22px;height:22px;border-radius:50%;background:" + color + ";color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700")}>{c.talk ? 'i' : c.todo ? '+' : c.block ? '×' : '!'}</span>
      <span style={sx("flex:1;min-width:0")}>
        <span style={sx("display:block;font-size:13px;font-weight:700;line-height:1.4;color:" + color)}>{tx(c.todo ? 'נותר להציב' : (c.block ? 'חוסם: ' : c.talk ? 'לתיאום: ' : 'לבדיקה: ') + c.title)}</span>
        <span style={sx("display:block;font-size:12px;line-height:1.5")}>{where ? tx(where + ' · ') : ''}{tx(c.text)}</span>
        {c.input ? (
          <span style={sx("display:flex;align-items:center;gap:6px;margin-top:8px")}>
            <input ref={field} data-alert-input type="number" aria-label={c.input.label} defaultValue={c.input.value} placeholder={c.input.ph} dir="ltr"
              onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
              style={sx("width:84px;height:32px;border:1px solid #DEDCD5;background:#fff;padding:0 8px;font-family:'IBM Plex Mono',monospace;font-size:13px")} />
            <span style={sx("font-size:12px")}>ס״מ</span>
            <button data-alert-save onClick={save} style={sx("height:32px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;font-size:12.5px;font-weight:600;font-family:inherit;cursor:pointer")}>שמירה</button>
          </span>
        ) : null}
        {c.input && bad ? <span role="alert" style={sx("display:block;margin-top:5px;font-size:12px;font-weight:600;color:#C2255C")}>{c.input.min ? `יש להקליד גובה בין ${c.input.min} ל-${c.input.max} ס״מ` : 'יש להקליד גובה'}</span> : null}
      </span>
    </Tag>
  );
}

export default function Canvas({ v }) {
  const step = usePicture(v.scene.img); // the whole plan first, then the rooms and the elements on it
  return (
    <>
      <div style={sx("flex:1;display:flex;flex-direction:column;height:calc(100vh - 52px);max-height:calc(100vh - 52px);overflow:hidden;position:relative")}>
        <div style={sx("height:46px;flex:none;background:#fff;border-bottom:1px solid #DEDCD5;display:flex;align-items:center;gap:14px;padding:0 16px;overflow-x:auto")}>
          <div style={sx("display:flex;align-items:center;gap:9px;min-width:0")}>
            {v.sheets.length ? (
              <select aria-label="תוכנית" value={v.planId} onChange={e => v.openPlan(e.target.value)} style={sx("height:28px;max-width:220px;padding:0 6px;border:1px solid #DEDCD5;background:#fff;font-size:12px;font-family:inherit")}>
                {v.sheets.map(p => <option key={p.id} value={p.id}>{'\u2068' + p.name + '\u2069'}</option>)}
              </select>
            ) : <span style={sx("font-size:12px;color:#6B6A63;white-space:nowrap")}>{v.planLabel}</span>}
          </div>
          <div style={sx("width:1px;height:22px;background:#EDEBE4")} />
          <div style={sx("display:flex;gap:6px;align-items:center")}>
            <button className="hv-5" onClick={v.zoomOut} style={sx("width:28px;height:28px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-size:15px;line-height:1")}>
              −
            </button>
            <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:11.5px;color:#4A4943;width:42px;text-align:center")}>
              {tx(v.zoomPct)}
              %
            </div>
            <button className="hv-5" onClick={v.zoomIn} style={sx("width:28px;height:28px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-size:15px;line-height:1")}>
              +
            </button>
            <button className="hv-5" onClick={v.resetView} title="מקלדת: Z ואז E, כמו Zoom Extents" style={sx("height:28px;padding:0 10px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-size:12px;white-space:nowrap;flex:none")}>
              התאם למסך
            </button>
            <button data-measure={v.measureOn ? 'on' : 'off'} onClick={v.toggleMeasure} title="מדידה בין שתי נקודות (M)"
              style={sx("height:28px;padding:0 10px;border:1px solid " + (v.measureOn ? '#4C6EF5' : '#DEDCD5') + ";background:" + (v.measureOn ? '#F2F4FF' : '#fff') + ";color:" + (v.measureOn ? '#4C6EF5' : 'inherit') + ";cursor:pointer;font-size:12px;white-space:nowrap;flex:none;display:flex;align-items:center;gap:5px")}>
              <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 10L10 1l3 3-9 9z M4 7l1.5 1.5 M6 5l1.5 1.5 M8 3l1.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
              מדידה
            </button>
          </div>
          <div style={sx("width:1px;height:22px;background:#EDEBE4")} />
          <div style={sx("display:flex;gap:6px")}>
            {(v.layers || []).map((l, i0) => (
              <Fragment key={i0}>
                <button onClick={l.go} style={sx(l.style)}>{tx(l.label)}</button>
              </Fragment>
            ))}
          </div>
          <div style={sx("flex:1")} />
          <button className="hv-5" onClick={v.undo} disabled={!v.canUndo} title="Ctrl+Z" style={sx("height:28px;padding:0 11px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-size:12px;white-space:nowrap;flex:none" + (v.canUndo ? "" : ";opacity:.45;cursor:default"))}>
            ביטול פעולה
          </button>
          {v.paletteDocked ? null : (
            <button data-auto className="hv-1" onClick={v.startAuto} style={sx("height:32px;padding:0 16px;background:#4C6EF5;color:#fff;border:0;cursor:pointer;font-size:13px;font-weight:500;display:flex;align-items:center;gap:8px;white-space:nowrap;flex:none")}>
              <span style={sx("width:6px;height:6px;background:#fff;border-radius:50%")} />
              {v.autoLabel}
            </button>
          )}
        </div>
        <div style={sx("flex:1;display:flex;min-height:0;position:relative")}>
          <WheelDiv onPointerDown={v.onCanvasDown} style={sx(v.canvasWrapStyle)} onWheelNP={v.onWheel}>
            {v.issueCallout ? (
              <div key={v.issueCallout.key} data-issue-callout onPointerDown={e => e.stopPropagation()}
                style={sx("position:absolute;bottom:16px;left:50%;transform:translateX(-50%);z-index:31;max-width:560px;background:#fff;border:1px solid " + (v.issueCallout.block ? "#C2255C" : v.issueCallout.talk ? "#4A5568" : "#E8590C") + ";border-right:5px solid " + (v.issueCallout.block ? "#C2255C" : v.issueCallout.talk ? "#4A5568" : "#E8590C") + ";box-shadow:0 6px 20px rgba(0,0,0,.14);padding:9px 12px;display:flex;gap:10px;align-items:flex-start;animation:fadeUp .25s ease-out")}>
                <div style={sx("flex:1;min-width:0")}>
                  <div style={sx("font-size:11px;font-weight:600;color:" + (v.issueCallout.block ? "#C2255C" : v.issueCallout.talk ? "#4A5568" : "#E8590C"))}>{[v.issueCallout.block ? 'חוסם' : v.issueCallout.talk ? 'לתיאום' : 'לבדיקה', v.issueCallout.apt, v.issueCallout.n].filter(Boolean).join(' · ')}</div>
                  <div style={sx("font-size:13.5px;font-weight:600;margin-top:2px")}>{v.issueCallout.title}</div>
                  <div style={sx("font-size:12px;color:#4A4943;margin-top:2px;line-height:1.45")}>{v.issueCallout.text}</div>
                  <div style={sx("font-size:11px;color:#8C8A82;margin-top:3px")}>{v.issueCallout.where}</div>
                </div>
                <button onClick={v.issueCallout.close} aria-label="סגור" style={sx("border:none;background:none;cursor:pointer;font-size:16px;color:#8C8A82;line-height:1;padding:0 2px")}>×</button>
              </div>
            ) : null}
            {v.only ? (
              <button data-show-all onPointerDown={e => e.stopPropagation()} onClick={v.only.back} title="Esc"
                style={sx("position:absolute;top:12px;left:12px;z-index:30;height:34px;padding:0 14px;border:1px solid #4C6EF5;background:#fff;color:#1A1A17;font-size:12.5px;font-weight:600;font-family:inherit;cursor:pointer;box-shadow:0 4px 14px rgba(26,26,23,.14)")}>{tx('חזרה לכל הממ״דים')}</button>
            ) : null}
            {v.omerMsg ? (
              <div data-omer-msg role="status" onPointerDown={e => e.stopPropagation()}
                style={sx("position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:33;background:#1A1A17;color:#fff;box-shadow:0 6px 20px rgba(0,0,0,.2);padding:8px 10px 8px 14px;display:flex;gap:14px;align-items:center;white-space:nowrap;font-size:13px")}>
                <span>{tx(v.omerMsg.text)}</span>
                <button data-omer-undo onClick={v.omerMsg.undo} style={sx("height:30px;padding:0 14px;background:#fff;color:#1A1A17;border:0;font-size:12.5px;font-weight:600;font-family:inherit;cursor:pointer")}>ביטול</button>
                <button onClick={v.omerMsg.close} aria-label="סגור" style={sx("border:none;background:none;cursor:pointer;font-size:16px;color:#fff;line-height:1;padding:0 2px")}>×</button>
              </div>
            ) : null}
            {v.dropMiss ? (
              <div data-drop-miss role="status" onPointerDown={e => e.stopPropagation()}
                style={sx("position:absolute;bottom:16px;left:50%;transform:translateX(-50%);z-index:32;background:#fff;border:1.5px solid #D9480F;box-shadow:0 6px 20px rgba(0,0,0,.14);padding:10px 14px;display:flex;gap:14px;align-items:center;white-space:nowrap")}>
                <div>
                  <div style={sx("font-size:13px;font-weight:700;color:#D9480F")}>{tx(v.dropMiss.text)}</div>
                  <div style={sx("font-size:12px;margin-top:2px")}>{tx(v.dropMiss.why)}</div>
                </div>
                <button onClick={v.dropMiss.show} style={sx("height:34px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;font-size:12.5px;font-weight:600;font-family:inherit;cursor:pointer")}>{tx(v.dropMiss.label)}</button>
                <button onClick={v.dropMiss.close} aria-label="סגור" style={sx("border:none;background:none;cursor:pointer;font-size:16px;color:#6B6A63;line-height:1;padding:0 2px")}>×</button>
              </div>
            ) : null}
            {v.measureHint ? <div data-measure-hint style={sx("position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:30;background:#1A1A17;color:#fff;font-size:12px;padding:6px 12px;pointer-events:none;white-space:nowrap")}>{v.measureHint}</div> : null}
            {" "}
            <div style={sx("position:absolute;inset:0;background-image:linear-gradient(#EAE8E1 1px,transparent 1px),linear-gradient(90deg,#EAE8E1 1px,transparent 1px);background-size:24px 24px;opacity:.55")} />
            {" "}
            {step === 0 ? <div data-plan-wait role="status" style={sx("position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:500;pointer-events:none")}>טוען את התוכנית…</div> : null}
            <div data-sheet data-wait={step < 2 ? '' : undefined} ref={v.sheetRef} style={sx(v.sheetStyle)}>
              {(v.issueRooms || []).map((z) => <div key={z.key} data-issue-room style={sx(z.style)} />)}
              {" "}
              <svg data-plan-layer viewBox={`0 0 1000 ${v.scene.h}`} style={sx("position:absolute;inset:0;width:100%;height:100%;display:block")}>
                {/* The plan: the sample floor (samplePlan.js), or the uploaded drawing. */}
                {v.scene.img ? <image href={v.scene.img} x="0" y="0" width="1000" height={v.scene.h} preserveAspectRatio="none" data-plan-img opacity={step ? v.sheetImgOpacity : 0} style={{ transition: 'opacity .15s' }} /> : null}
                {v.scene.img && step === 2 && v.litRooms.length ? (
                  <g data-lit-rooms>
                    <clipPath id="lit-rooms">{v.litRooms.map((r) => <rect key={r.key} x={r.inner.x} y={r.inner.y} width={r.inner.w} height={r.inner.h} />)}</clipPath>
                    <clipPath id="lit-walls">{v.litRooms.map((r) => <path key={r.key} clipRule="evenodd" d={`M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}z M${r.inner.x} ${r.inner.y}h${r.inner.w}v${r.inner.h}h${-r.inner.w}z`} />)}</clipPath>
                    {v.litRooms.map((r) => <rect key={'b' + r.key} x={r.x} y={r.y} width={r.w} height={r.h} fill="#fff" />)}
                    <image href={v.scene.img} x="0" y="0" width="1000" height={v.scene.h} preserveAspectRatio="none" opacity={v.litWalls} clipPath="url(#lit-walls)" />
                    <image href={v.scene.img} x="0" y="0" width="1000" height={v.scene.h} preserveAspectRatio="none" opacity={v.litInside} clipPath="url(#lit-rooms)" />
                    {v.litRooms.map((r) => <rect key={r.key} data-lit={r.key} x={r.x} y={r.y} width={r.w} height={r.h} fill="none" stroke={recolor('#4C6EF5')} strokeWidth={v.litSw} />)}
                  </g>
                ) : null}
              </svg>
              {" "}
              {/* The elements, to scale, as marked on the architects' plans: sleeves across the wall, the Omer unit on its face,
                  a note with the height, and the distance from the corner. Red = breaks a rule, orange = a warning. */}
              <svg viewBox={`0 0 1000 ${v.scene.h}`} preserveAspectRatio="none" style={sx("position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:10")}>
                {(v.roomHits || []).map((r) => <rect key={'hit' + r.key} data-room-hit={r.key} x={r.x} y={r.y} width={r.w} height={r.h} fill={recolor('#4C6EF5')} stroke={recolor('#4C6EF5')} strokeWidth={v.litSw * 1.8}><title>התמקדות בממ״ד הזה בלבד</title></rect>)}
                {(v.omerSpots || []).map((o, i) => (
                  <g key={'o' + i} onPointerDown={e => e.stopPropagation()} onClick={o.pick} style={{ cursor: 'pointer', pointerEvents: 'auto' }}>
                    <title>{o.title}</title>
                    <path d={o.hit} fill="transparent" pointerEvents="all" />
                    {o.shapes.map((d, j) => <path key={j} d={d} fill="rgba(255,255,255,.75)" stroke={recolor(o.color)} strokeWidth={o.sw} strokeDasharray={`${4 * o.sw} ${3 * o.sw}`} />)}
                    <circle data-omer-num={o.label.num} cx={o.label.x} cy={o.label.y} r={o.label.r} fill={recolor(o.color)} stroke="#fff" strokeWidth={o.sw} pointerEvents="all" />
                    <text x={o.label.x} y={o.label.y} dy=".35em" fontSize={o.fs} fontWeight="600" textAnchor="middle" fill="#fff" fontFamily="Rubik" pointerEvents="none">{o.label.num}</text>
                  </g>
                ))}
                {(v.roomFrames || []).map((r) => <rect key={'fr' + r.key} data-room-frame={r.key} x={r.x} y={r.y} width={r.w} height={r.h} pointerEvents="none"
                  fill={recolor('#4C6EF5')} fillOpacity={r.on ? 0 : r.carry ? .12 : .04} stroke={recolor('#4C6EF5')} strokeWidth={v.litSw * (r.carry ? 1.5 : 1)} />)}
                {(v.dragZones || []).map((z, i) => (
                  <line key={'z' + i} x1={z.x1} y1={z.y1} x2={z.x2} y2={z.y2} stroke={z.color} strokeOpacity=".6" strokeWidth={v.zoneSw} strokeLinecap="butt"><title>{z.why}</title></line>
                ))}
                {/* the lines to the names first, so that none runs over a name */}
                {(v.markers || []).map((m) => m.note ? <line key={'l' + m.id} data-leader x1={m.note.leader[0]} y1={m.note.leader[1]} x2={m.note.leader[2]} y2={m.note.leader[3]} stroke={m.stroke} strokeWidth={m.sw * 0.9} pointerEvents="none" /> : null)}
                {(v.markers || []).map((m) => (
                  <g key={m.id} onPointerDown={m.down} onMouseEnter={m.enter} onMouseLeave={m.leave} style={{ cursor: 'grab', pointerEvents: 'auto', touchAction: 'none' }}>
                    <title>גרור להזזה · לחיצה לפרטים</title>
                    <path data-el={m.id} d={m.hit} fill={m.focus && !m.selected ? 'rgba(76,110,245,.08)' : 'transparent'} pointerEvents="all" />
                    {m.current ? <path key={m.current} d={m.hit} fill={m.currentTalk ? 'rgba(74,85,104,.3)' : m.currentBlock ? 'rgba(224,49,49,.3)' : 'rgba(232,89,12,.3)'} stroke={m.currentTalk ? '#4A5568' : m.currentBlock ? '#E03131' : '#E8590C'} strokeWidth={m.sw * 3.2} style={{ animation: 'issueBlink .55s ease-in-out 6 alternate', transformBox: 'fill-box' }} data-current-el pointerEvents="none" /> : null}
                    {m.selected ? <path d={m.hit} fill="none" stroke={m.stroke} strokeOpacity=".55" strokeWidth={m.sw * 0.7} strokeDasharray={`${2.5 * m.sw} ${2 * m.sw}`} /> : null}
                    {m.level < 1 ? <path d={m.hit} fill="none" stroke={m.stroke} strokeWidth={m.sw * 1.2} strokeDasharray={`${3 * m.sw} ${2 * m.sw}`} /> : null}
                    {m.bold ? m.shapes.map((s, j) => s.circle ? null : <path key={'h' + j} d={s.d} fill="none" stroke="#fff" strokeWidth={m.sw * 3.4} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />) : null}
                    {m.shapes.map((s, j) => s.circle
                      ? <circle key={j} cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={m.stroke} strokeWidth={m.sw} strokeDasharray={s.dash ? `${3 * m.sw} ${2 * m.sw}` : undefined} />
                      : <path key={j} d={s.d} fill={s.fill === true ? recolor(m.level < 1 ? m.stroke : m.color) : s.fill === 'soft' ? '#fff' : 'none'} stroke={m.stroke} strokeWidth={s.axis ? m.sw * (m.bold ? 1.3 : 1.6) : m.sw} strokeLinecap="round" />)}
                    {m.bold ? m.shapes.map((s, j) => s.fill === 'soft' ? <path key={'f' + j} d={s.d} fill={recolor(m.level < 1 ? m.stroke : m.color)} fillOpacity=".35" pointerEvents="none" /> : null) : null}
                    {m.dim ? (
                      <g pointerEvents="none" stroke={m.dim.bad ? '#E03131' : m.bold ? m.stroke : '#1A1A17'} strokeWidth={m.sw * (m.bold ? 0.6 : 0.8)} fill={m.dim.bad ? '#E03131' : m.bold ? m.stroke : '#1A1A17'}>
                        {m.dim.ext.map((e, j) => <line key={j} x1={e[0]} y1={e[1]} x2={e[2]} y2={e[3]} strokeOpacity=".55" />)}
                        <line x1={m.dim.x1} y1={m.dim.y1} x2={m.dim.x2} y2={m.dim.y2} />
                        {[[m.dim.x1, m.dim.y1], [m.dim.x2, m.dim.y2]].map(([x, y], j) => <line key={'t' + j} x1={x - 3 * m.sw} y1={y + 3 * m.sw} x2={x + 3 * m.sw} y2={y - 3 * m.sw} strokeWidth={m.sw * 1.3} />)}
                        {m.dim.box ? <rect data-dim x={m.dim.box.x} y={m.dim.box.y} width={m.dim.box.w} height={m.dim.box.h} rx={m.fs * 0.2} fill="#fff" stroke="none" /> : null}
                        <text x={m.dim.tx} y={m.dim.ty} fontWeight={m.bold ? 600 : 400} fontSize={m.fs * 0.95} textAnchor="middle" dominantBaseline="middle" stroke="#fff" strokeWidth={m.sw * 2.4} paintOrder="stroke" fontFamily="IBM Plex Mono" transform={m.dim.vertical ? `rotate(-90 ${m.dim.tx} ${m.dim.ty})` : undefined}>{m.dim.text}</text>
                      </g>
                    ) : null}
                    {m.note ? (
                      <g pointerEvents="none">
                        <circle cx={m.note.leader[0]} cy={m.note.leader[1]} r={m.sw * 1.8} fill={m.stroke} />
                        {m.note.box ? <rect x={m.note.box.x} y={m.note.box.y} width={m.note.box.w} height={m.note.box.h} rx={m.fs * 0.25} fill={m.note.issue ? m.stroke : '#fff'} fillOpacity={1} stroke={m.stroke} strokeWidth={m.sw * 0.6} /> : null}
                        <text x={m.note.x} y={m.note.y} fontSize={m.fs} textAnchor="middle" fontFamily="Rubik" direction="rtl" stroke={m.note.box ? 'none' : '#fff'} strokeWidth={m.sw * 2.6} paintOrder="stroke">
                          {m.note.lines.map((l, j) => <tspan key={j} x={m.note.x} dy={j ? m.fs * 1.25 : m.fs * 0.35} fill={m.note.issue ? '#fff' : j ? '#4A4943' : '#1A1A17'} fontWeight={!j || (m.note.issue && j >= m.note.from) ? 600 : 400}>{l}</tspan>)}
                        </text>
                      </g>
                    ) : null}
                    {m.badge ? (
                      <g pointerEvents="none" data-badge={m.badge.n}>
                        <circle cx={m.badge.x} cy={m.badge.y} r={m.badge.r} fill={m.stroke} stroke="#fff" strokeWidth={m.sw} />
                        <text x={m.badge.x} y={m.badge.y} fontSize={m.badge.fs} textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight="700" fontFamily="IBM Plex Mono">!</text>
                      </g>
                    ) : null}
                  </g>
                ))}
                {v.measureLine ? (
                  <g data-measure-line pointerEvents="none">
                    <line x1={v.measureLine.x1} y1={v.measureLine.y1} x2={v.measureLine.x2} y2={v.measureLine.y2} stroke="#4C6EF5" strokeWidth={v.measureLine.sw} strokeDasharray={v.measureLine.done ? undefined : `${4 * v.measureLine.sw} ${3 * v.measureLine.sw}`} />
                    {[[v.measureLine.x1, v.measureLine.y1], [v.measureLine.x2, v.measureLine.y2]].map(([x, y], j) => <circle key={j} cx={x} cy={y} r={v.measureLine.r} fill="#fff" stroke="#4C6EF5" strokeWidth={v.measureLine.sw} />)}
                    {v.measureLine.label ? <text x={v.measureLine.lx} y={v.measureLine.ly} fontSize={v.measureLine.fs} textAnchor="middle" fill="#4C6EF5" fontWeight="700" stroke="#fff" strokeWidth={v.measureLine.sw * 3} paintOrder="stroke" fontFamily="IBM Plex Mono" direction="rtl">{v.measureLine.label}</text> : null}
                  </g>
                ) : null}
              </svg>
              {" "}
              {v.autoRunning ? (
                <>
                  {" "}
                  <div style={sx("position:absolute;inset:0;pointer-events:none")}>
                    {" "}
                    {(v.scanZones || []).map((z, i2) => (
                      <Fragment key={i2}>
                        {" "}
                        <div style={sx(z.style)} />
                        {" "}
                      </Fragment>
                    ))}
                    {" "}
                  </div>
                  {" "}
                </>
              ) : null}
              {" "}
              {(v.aptBadges || []).map((b, i3) => (
                <Fragment key={i3}>
                  {" "}
                  <div style={sx(b.style)} data-room-tag={b.apt} {...(b.go ? { role: 'button', tabIndex: 0, 'aria-pressed': b.on, onPointerDown: e => e.stopPropagation(), onClick: b.go,
                    onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.go(); } }, title: b.issue ? 'הצגת הבעיה לטיפול' : b.on ? 'חזרה לכל הממ״דים' : 'התמקדות בממ״ד הזה בלבד' } : {})}>
                    {" "}
                    <span style={sx(b.dotStyle)} />
                    {tx(b.text)}
                    {" "}
                  </div>
                  {" "}
                </Fragment>
              ))}
              {" "}
            </div>
            {" "}
            {v.selCard ? (
              <div data-sel-card onPointerDown={e => e.stopPropagation()} style={sx("position:absolute;z-index:35;top:12px;right:12px;width:290px;background:#fff;border:1px solid #C5CCF9;box-shadow:0 14px 36px rgba(26,26,23,.16);animation:fadeIn .16s ease both")}>
                <div style={sx("display:flex;align-items:center;gap:9px;padding:12px 14px;border-bottom:1px solid #EDEBE4")}>
                  <ElementIcon t={v.selCard.t} color={v.selCard.color} size={30} />
                  <div style={sx("min-width:0;flex:1")}>
                    <div style={sx("font-size:13.5px;font-weight:600;line-height:1.3")}>{tx(v.selCard.name)}</div>
                    <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#8C8A82")}>{tx(v.selCard.code)}{" · "}{tx(v.selCard.apt)}{v.selCard.manual ? ' · הוזז ידנית' : ''}</div>
                  </div>
                  <button onClick={v.selCard.close} aria-label="סגירה" title="סגירה (Esc)" style={sx("width:26px;height:26px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;flex:none")}>✕</button>
                </div>
                <div style={sx("padding:10px 14px;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:12px;border-bottom:1px solid #EDEBE4")}>
                  {v.selCard.facts.map(([k, val]) => (
                    <Fragment key={k}>
                      <span style={sx("color:#8C8A82")}>{k}</span>
                      <span style={sx("font-family:'IBM Plex Mono',monospace;color:#1A1A17")}>{val}</span>
                    </Fragment>
                  ))}
                  {v.selCard.issues.length
                    ? v.selCard.issues.map((i, j) => <div key={j} data-issue style={sx("grid-column:1 / -1;color:" + (i.level < 0 ? "#C92A2A" : "#D9480F") + ";line-height:1.4")}><Tags tags={i.tags} />{i.text}{i.source ? <div style={sx("font-size:10px;color:#8C8A82;margin-top:1px")}>{i.source}</div> : null}</div>)
                    : <div style={sx("grid-column:1 / -1;color:#2F6F4E")}>המיקום עומד בכללים</div>}
                </div>
                {v.selCard.canMove ? (
                  <div style={sx("padding:12px 14px;border-bottom:1px solid #EDEBE4")}>
                    <div style={sx("font-size:12px;font-weight:600;margin-bottom:8px")}>מרחק מהפינה (ס״מ)</div>
                    <div style={sx("display:flex;gap:6px;align-items:center")}>
                      <button dir="ltr" data-nudge="-5" onClick={() => v.selCard.nudge(-5)} title="5 ס״מ קרוב יותר לפינה (חץ ימינה)" style={sx("height:32px;padding:0 10px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:12px")}>−5</button>
                      <input key={v.selCard.id + ':' + v.selCard.cm} data-sel-cm type="number" min="0" step="1" defaultValue={v.selCard.cm} aria-label="מרחק מהפינה בס״מ"
                        onKeyDown={e => { if(e.key === 'Enter') e.currentTarget.blur(); }}
                        onBlur={e => { const n = Number(e.currentTarget.value); if(Number.isFinite(n) && n !== v.selCard.cm) v.selCard.setCm(n); }}
                        style={sx("flex:1;min-width:0;height:32px;border:1px solid #DEDCD5;padding:0 8px;font-family:'IBM Plex Mono',monospace;font-size:13px;text-align:center")} />
                      <button dir="ltr" data-nudge="5" onClick={() => v.selCard.nudge(5)} title="5 ס״מ רחוק יותר מהפינה (חץ שמאלה)" style={sx("height:32px;padding:0 10px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:12px")}>+5</button>
                    </div>
                    <div style={sx("font-size:11px;color:#8C8A82;margin-top:6px;line-height:1.45")}>לאורך אותו קיר. אפשר גם לגרור את הרכיב לקיר אחר.</div>
                  </div>
                ) : (
                  <div style={sx("padding:10px 14px;border-bottom:1px solid #EDEBE4;font-size:11.5px;color:#8C8A82")}>אפשר לגרור את הרכיב למיקום אחר.</div>
                )}
                {v.selCard.omer ? (
                  <div data-sel-omer style={sx("padding:12px 14px;border-bottom:1px solid #EDEBE4;display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center;font-size:12px")}>
                    <label htmlFor="omer-drop" style={sx("font-weight:600")}>מתחת לתקרה (ס״מ)</label>
                    <input id="omer-drop" key={v.selCard.id + ':' + v.selCard.omer.drop} data-omer-drop type="number" min={v.selCard.omer.limits[0]} max={v.selCard.omer.limits[1]} step="1" defaultValue={v.selCard.omer.drop} title={tx('הרגיל:') + ' ' + v.selCard.omer.usual}
                      onKeyDown={e => { if(e.key === 'Enter') e.currentTarget.blur(); }}
                      onBlur={e => { const n = Number(e.currentTarget.value); if(n !== v.selCard.omer.drop) v.selCard.omer.set({drop:n === v.selCard.omer.usual ? 0 : n}); }}
                      style={sx("min-width:0;height:32px;border:1px solid #DEDCD5;padding:0 8px;font-family:'IBM Plex Mono',monospace;font-size:13px;text-align:center")} />
                    <label htmlFor="omer-route" style={sx("font-weight:600")}>צנרת הגז</label>
                    <select id="omer-route" data-omer-way value={v.selCard.omer.route} onChange={e => v.selCard.omer.set({route:e.target.value || undefined})} style={sx("min-width:0;height:32px;border:1px solid #DEDCD5;background:#fff;font-family:inherit;font-size:12px")}>
                      {v.selCard.omer.routes.map(([k, t]) => <option key={k} value={k}>{tx(t)}</option>)}
                    </select>
                    <label htmlFor="omer-dev" title="כיוון יציאת הצנרת, במבט מבחוץ אל הממ״ד" style={sx("font-weight:600")}>סוג ההתקן</label>
                    <select id="omer-dev" data-omer-dev value={v.selCard.omer.dev} onChange={e => v.selCard.omer.set({dev:e.target.value || undefined})} style={sx("min-width:0;height:32px;border:1px solid #DEDCD5;background:#fff;font-family:inherit;font-size:12px")}>
                      {v.selCard.omer.devs.map(([k, t]) => <option key={k} value={k}>{tx(t)}</option>)}
                    </select>
                    <div style={sx("grid-column:1 / -1;font-size:11px;color:#8C8A82;line-height:1.45")}>L / R: הצד שאליו יוצאת הצנרת, במבט מבחוץ אל הממ״ד</div>
                  </div>
                ) : null}
                {v.selCard.msg ? <div style={sx("padding:8px 14px;font-size:12px;color:#C92A2A;border-bottom:1px solid #EDEBE4")}>{v.selCard.msg}</div> : null}
                {v.selCard.wallMark ? (
                  <div style={sx("padding:10px 14px 0")}>
                    <button data-wall-inner={v.selCard.wallMark.on ? 'on' : 'off'} onClick={v.selCard.wallMark.act}
                      style={sx("width:100%;height:32px;background:" + (v.selCard.wallMark.on ? '#fff;color:#6B6A63' : '#F7F8FF;color:#4C6EF5') + ";border:1px solid " + (v.selCard.wallMark.on ? '#DEDCD5' : '#C9D0F7') + ";cursor:pointer;font-size:12.5px;font-family:inherit")}>
                      {v.selCard.wallMark.label}
                    </button>
                  </div>
                ) : null}
                <div style={sx("padding:12px 14px;display:flex;gap:6px")}>
                  <button data-sel-auto onClick={v.selCard.auto} style={sx("flex:1;height:32px;background:#fff;border:1px solid #DEDCD5;cursor:pointer;font-size:12.5px;font-family:inherit")}>חזרה להצעה האוטומטית</button>
                  <button data-sel-del onClick={v.selCard.del} title="מחיקה (Delete)" style={sx("height:32px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;cursor:pointer;font-size:12.5px;color:#C2255C;font-family:inherit")}>מחיקה</button>
                </div>
              </div>
            ) : null}
            {v.moveHelp && !v.issueCallout ? (
              <div data-move-help onPointerDown={e => e.stopPropagation()} style={sx("position:absolute;z-index:40;bottom:14px;right:12px;max-width:520px;background:#1A1A17;color:#fff;padding:12px 14px;display:flex;gap:14px;align-items:center;box-shadow:0 12px 30px rgba(26,26,23,.25);animation:fadeIn .2s ease both")}>
                <div style={sx("font-size:12.5px;line-height:1.55")}>
                  <b>אפשר להזיז כל רכיב.</b> גוררים אותו בעכבר, והקירות מראים איפה מותר: ירוק מותר, כתום לבדיקה, אדום אסור. לחיצה על רכיב פותחת כרטיס להקלדת מרחק, למחיקה או לחזרה להצעה.
                </div>
                <button onClick={v.closeMoveHelp} style={sx("height:30px;padding:0 14px;background:#fff;color:#1A1A17;border:0;cursor:pointer;font-size:12.5px;font-weight:500;flex:none;font-family:inherit")}>הבנתי</button>
              </div>
            ) : null}
            {v.hoverCard ? (
              <>
                {" "}
                <div onMouseEnter={v.keepHover} onMouseLeave={v.dropHover} style={sx(v.hoverCardStyle)}>
                  {" "}
                  <div style={sx("display:flex;align-items:center;gap:9px;padding:12px 14px;border-bottom:1px solid #EDEBE4")}>
                    <ElementIcon t={v.hv.t} color={v.hv.color} size={30} />
                    <div style={sx("min-width:0")}>
                      {" "}
                      <div style={sx("font-size:13.5px;font-weight:600;line-height:1.3")}>{tx(v.hv.name)}</div>
                      {" "}
                      <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#8C8A82")}>
                        {tx(v.hv.code)}
                        {" · "}
                        {tx(v.hv.apt)}
                      </div>
                      {" "}
                    </div>
                  </div>
                  {" "}
                  <div style={sx("background:#FBFAF8;border-bottom:1px solid #EDEBE4;padding:10px")}>
                    {" "}
                    <div style={sx("display:flex;justify-content:center")}><ElementIcon t={v.hv.t} color={v.hv.color} size={132} detail /></div>
                    {" "}
                    <div style={sx("text-align:center;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#8C8A82;margin-top:2px")}>{tx(v.hv.dim)}</div>
                    {" "}
                  </div>
                  {" "}
                  <div style={sx("padding:11px 14px;display:flex;flex-direction:column;gap:6px")}>
                    {(v.hv.specs || []).map((s, i4) => (
                      <Fragment key={i4}>
                        <div style={sx("display:flex;gap:7px;font-size:12px;color:#4A4943;line-height:1.45")}>
                          <span style={sx("color:#C9C6BC;flex:none")}>·</span>
                          <span>{tx(s)}</span>
                        </div>
                      </Fragment>
                    ))}
                  </div>
                  {" "}
                  <div style={sx("padding:10px 14px;border-top:1px solid #EDEBE4;background:#FBFAF8;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:12px")}>
                    {(v.hv.facts || []).map(([k, val]) => (
                      <Fragment key={k}>
                        <span style={sx("color:#8C8A82")}>{k}</span>
                        <span style={sx("font-family:'IBM Plex Mono',monospace;color:#1A1A17")}>{val}</span>
                      </Fragment>
                    ))}
                    {(v.hv.issues || []).map((i, j) => <div key={j} data-issue style={sx("grid-column:1 / -1;color:" + (i.level < 0 ? "#C92A2A" : "#D9480F") + ";line-height:1.4")}><Tags tags={i.tags} />{i.text}{i.source ? <div style={sx("font-size:10px;color:#8C8A82;margin-top:1px")}>{i.source}</div> : null}</div>)}
                  </div>
                  <div style={sx("padding:8px 14px;border-top:1px solid #EDEBE4;font-size:11.5px;color:#4C6EF5")}>גרור להזזה · לחיצה לפרטים ולמחיקה</div>
                  {" "}
                </div>
                {" "}
              </>
            ) : null}
            {" "}
          </WheelDiv>
          {v.paletteDocked && v.palSlim ? (
            <div data-pal-slim style={sx("order:2;width:56px;flex:none;background:#fff;border-right:1px solid #DEDCD5;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 0;overflow:auto")}>
              <button data-pal-open onClick={v.palToggle} title="פתיחת רשימת הרכיבים" aria-label="פתיחת רשימת הרכיבים"
                style={sx("width:40px;height:32px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#4A4943")}>
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 2l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
              </button>
              <div style={sx("width:32px;height:1px;background:#EDEBE4;margin:2px 0")} />
              {(v.palette || []).map((p, i) => (
                <div key={i} data-pal-icon onPointerDown={p.down} title={p.name + ' · ' + p.code + ' · גרור לשרטוט'}
                  style={sx("width:40px;height:40px;border:1px solid #E5E3DC;background:#fff;cursor:grab;display:flex;align-items:center;justify-content:center;position:relative;touch-action:none")}>
                  <ElementIcon t={p.t} color={p.color} size={24} />
                  {p.count ? <span style={sx("position:absolute;bottom:1px;left:2px;font-size:9px;font-family:'IBM Plex Mono',monospace;color:#8C8A82")}>{p.count}</span> : null}
                </div>
              ))}
            </div>
          ) : null}
          {v.paletteDocked && !v.palSlim ? (
            <>
              <div style={sx("order:2;width:282px;flex:none;background:#fff;border-right:1px solid #DEDCD5;display:flex;flex-direction:column;overflow:auto")}>
                <div style={sx("padding:16px 16px 12px;border-bottom:1px solid #EDEBE4")}>
                  {" "}
                  <div style={sx("display:flex;align-items:center;justify-content:space-between")}>
                    <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82")}>רכיבי ממ״ד</div>
                    {v.palCanFold ? (
                      <button data-pal-fold onClick={v.palToggle} title="כיווץ לפס אייקונים" aria-label="כיווץ לפס אייקונים" style={sx("border:0;background:none;cursor:pointer;color:#8C8A82;padding:2px;display:flex")}>
                        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 2L4 7l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
                      </button>
                    ) : null}
                  </div>
                  {/* two ways to the same plan, side by side: the automatic proposal, or the elements one by one */}
                  <button data-auto className="hv-1" onClick={v.startAuto} style={sx("margin-top:10px;width:100%;height:38px;padding:0 14px;background:#4C6EF5;color:#fff;border:0;cursor:pointer;font-size:13.5px;font-weight:500;display:flex;align-items:center;justify-content:center;gap:8px;font-family:inherit")}>
                    <span style={sx("width:6px;height:6px;background:#fff;border-radius:50%")} />
                    {v.autoLabel}
                  </button>
                  <div style={sx("display:flex;align-items:center;gap:8px;margin-top:10px;font-size:11.5px;color:#8C8A82")}>
                    <span style={sx("flex:1;height:1px;background:#EDEBE4")} />או גרירת רכיב אל ממ״ד בשרטוט<span style={sx("flex:1;height:1px;background:#EDEBE4")} />
                  </div>
                </div>
                <div style={sx("padding:10px;display:flex;flex-direction:column;gap:6px")}>
                  {(v.palette || []).map((p, i5) => (
                    <Fragment key={i5}>
                      <div onPointerDown={p.down} style={sx(p.style)}>
                        {" "}
                        <ElementIcon t={p.t} color={p.color} size={28} />
                        {" "}
                        <div style={sx("flex:1;min-width:0")}>
                          {" "}
                          <div style={sx("font-size:12.5px;font-weight:500;line-height:1.35")}>{tx(p.name)}</div>
                          {" "}
                          <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:10px;color:#8C8A82")}>{tx(p.code)}<span style={sx("font-family:Rubik,sans-serif;color:#4C6EF5;margin-inline-start:8px")}>גרור לשרטוט</span></div>
                          {" "}
                        </div>
                        {" "}
                        <div style={sx(p.countStyle)}>{tx(p.count)}</div>
                        {" "}
                      </div>
                    </Fragment>
                  ))}
                </div>
              </div>
            </>
          ) : null}
          {v.paletteFloating ? (
            <>
              <div style={sx("position:absolute;top:14px;right:14px;z-index:20;background:#fff;border:1px solid #DEDCD5;box-shadow:0 8px 24px rgba(26,26,23,.1);width:66px;padding:8px;display:flex;flex-direction:column;gap:6px")}>
                {(v.palette || []).map((p, i7) => (
                  <Fragment key={i7}>
                    <div onPointerDown={p.down} onMouseEnter={p.enter} onMouseLeave={p.leave} style={sx(p.railStyle)}>
                      {" "}
                      <ElementIcon t={p.t} color={p.color} size={30} />
                      {" "}
                      <div style={sx("font-family:'IBM Plex Mono',monospace;font-size:8.5px;color:#8C8A82;margin-top:3px")}>{tx(p.short)}</div>
                      {" "}
                      {p.tip ? (
                        <>
                          {" "}
                          <div style={sx("position:absolute;left:100%;margin-left:8px;top:50%;transform:translateY(-50%);background:#1A1A17;color:#fff;padding:5px 9px;font-size:11.5px;white-space:nowrap;z-index:30")}>
                            {tx(p.name)}
                          </div>
                          {" "}
                        </>
                      ) : null}
                      {" "}
                    </div>
                  </Fragment>
                ))}
              </div>
              <div style={sx("position:absolute;bottom:14px;right:14px;z-index:20;background:rgba(255,255,255,.96);border:1px solid #DEDCD5;padding:12px 14px;min-width:210px;box-shadow:0 8px 24px rgba(26,26,23,.08)")}>
                {" "}
                <div style={sx("font-size:11px;font-family:'IBM Plex Mono',monospace;letter-spacing:.1em;color:#8C8A82;margin-bottom:9px")}>מצב ההצבה</div>
                {" "}
                {(v.aptStatusList || []).map((a, i8) => (
                  <Fragment key={i8}>
                    {" "}
                    <div style={sx("display:flex;align-items:center;justify-content:space-between;padding:6px 0;font-size:12.5px;border-top:1px solid #F4F2ED")}>
                      {a.go ? <button onClick={a.go} title="הצגה על התוכנית" style={sx("border:0;background:none;padding:0;font-size:12.5px;font-family:inherit;color:#4C6EF5;cursor:pointer")}>{tx(a.name)}</button> : <span>{tx(a.name)}</span>}
                      <span style={sx(a.style)}>{tx(a.label)}</span>
                    </div>
                    {" "}
                  </Fragment>
                ))}
                {" "}
              </div>
            </>
          ) : null}
          {v.scene.note ? (
            <div style={sx("position:absolute;inset:0;z-index:45;background:rgba(244,242,237,.9);display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;font-size:15px;font-weight:500")}>
              <span data-scene-note>{v.scene.note}</span>
              {v.scene.note.startsWith('קודם') ? <button className="hv-1" onClick={v.scene.toRooms} style={sx("height:36px;padding:0 16px;background:#4C6EF5;color:#fff;border:0;font-size:13px;font-weight:500;cursor:pointer;font-family:inherit")}>בדיקת הממ״דים</button> : null}
            </div>
          ) : null}
          {/* הצבה אוטומטית: גרסה א — שכבת ריצה מרכזית */}
          {v.autoOverlayA ? (
            <>
              <div style={sx("position:absolute;inset:0;z-index:40;background:rgba(244,242,237,.72);backdrop-filter:blur(1.5px);display:flex;align-items:center;justify-content:center")}>
                <div style={sx("background:#fff;border:1px solid #DEDCD5;box-shadow:0 20px 50px rgba(26,26,23,.14);width:min(460px,90%);padding:26px 28px;animation:fadeUp .3s ease both")}>
                  {" "}
                  <div style={sx("display:flex;align-items:center;gap:14px;margin-bottom:20px")}>
                    <div style={sx("position:relative;width:38px;height:38px;flex:none")}>
                      {" "}
                      <div style={sx("position:absolute;inset:0;border:2px solid #EDEBE4")} />
                      {" "}
                      <div style={sx("position:absolute;inset:0;border:2px solid transparent;border-top-color:#4C6EF5;animation:spin 1s linear infinite")} />
                      {" "}
                    </div>
                    <div>
                      {" "}
                      <div style={sx("font-size:16px;font-weight:600;letter-spacing:-.01em")}>תכנון ממ״דים אוטומטי</div>
                      {" "}
                      <div style={sx("font-size:12.5px;color:#8C8A82")}>
                        {tx(v.scene.running)}
                        {tx(v.autoLeft)}
                        {" שניות"}
                      </div>
                      {" "}
                    </div>
                  </div>
                  {" "}
                  <div style={sx("height:3px;background:#EDEBE4;margin-bottom:20px")}>
                    <div style={sx(v.autoBarStyle)} />
                  </div>
                  {" "}
                  <div style={sx("display:flex;flex-direction:column;gap:9px")}>
                    {(v.autoSteps || []).map((s, i9) => (
                      <Fragment key={i9}>
                        <div style={sx("display:flex;align-items:center;gap:10px;font-size:13px")}>
                          <span style={sx(s.iconStyle)}>{tx(s.icon)}</span>
                          <span style={sx(s.textStyle)}>{tx(s.label)}</span>
                          <span style={sx("flex:1")} />
                          <span style={sx(s.metaStyle)}>{tx(s.meta)}</span>
                        </div>
                      </Fragment>
                    ))}
                  </div>
                  {" "}
                </div>
              </div>
            </>
          ) : null}
          {/* הצבה אוטומטית: גרסה ב — יומן ריצה בצד, הקנבס גלוי */}
          {v.autoOverlayB ? (
            <>
              <div style={sx("position:absolute;top:14px;left:14px;z-index:40;width:300px;background:#1A1A17;color:#F4F2ED;box-shadow:0 16px 40px rgba(26,26,23,.24);animation:fadeUp .25s ease both")}>
                {" "}
                <div style={sx("padding:14px 16px;border-bottom:1px solid #333229;display:flex;align-items:center;gap:10px")}>
                  <div style={sx("position:relative;width:22px;height:22px;flex:none")}>
                    {" "}
                    <div style={sx("position:absolute;inset:0;border:2px solid #333229;border-radius:50%")} />
                    {" "}
                    <div style={sx("position:absolute;inset:0;border:2px solid transparent;border-top-color:#4C6EF5;border-radius:50%;animation:spin .9s linear infinite")} />
                    {" "}
                  </div>
                  <div style={sx("flex:1")}>
                    <div style={sx("font-size:13px;font-weight:500")}>הצבה אוטומטית פועלת</div>
                    <div style={sx("font-size:11px;color:#8C8A82;font-family:'IBM Plex Mono',monospace")}>
                      {tx(v.autoLeft)}
                      {"s · "}
                      {tx(v.scene.runningShort)}
                    </div>
                  </div>
                </div>
                {" "}
                <div style={sx("padding:10px 16px 14px;display:flex;flex-direction:column;gap:2px")}>
                  {(v.autoSteps || []).map((s, i10) => (
                    <Fragment key={i10}>
                      <div style={sx("display:flex;align-items:center;gap:9px;padding:5px 0;font-family:'IBM Plex Mono',monospace;font-size:11.5px")}>
                        <span style={sx(s.logIconStyle)}>{tx(s.icon)}</span>
                        <span style={sx(s.logTextStyle)}>{tx(s.label)}</span>
                      </div>
                    </Fragment>
                  ))}
                </div>
                {" "}
                <div style={sx("height:2px;background:#333229")}>
                  <div style={sx(v.autoBarStyle)} />
                </div>
                {" "}
              </div>
            </>
          ) : null}
          {/* תוצאות ההרצה: אישור לכל דירה */}
          {v.autoResult ? (
            <>
              <div key={v.side} data-side-panel style={sx(v.resultPanelStyle)}>
                {" "}
                <div data-panel-tabs style={sx("display:flex;align-items:stretch;border-bottom:1px solid #EDEBE4;position:sticky;top:0;background:#fff;z-index:2")}>
                  {[['rooms', 'אישור ממ״דים', v.roomsTab], ['checks', 'בדיקות', v.issues.open ? String(v.issues.open) : '✓']].map(([k, label, n]) => (
                    <button key={k} data-tab={k} onClick={() => v.setSide(k)}
                      style={sx("flex:1;height:42px;display:flex;align-items:center;justify-content:center;gap:7px;border:0;border-bottom:2px solid " + (v.side === k ? '#4C6EF5' : 'transparent') + ";background:#fff;cursor:pointer;font-size:13px;font-family:inherit;" + (v.side === k ? 'font-weight:600;color:#1A1A17' : 'color:#6B6A63'))}>
                      {label}
                      <span style={sx("min-width:18px;height:18px;padding:0 5px;display:inline-flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:600;font-family:'IBM Plex Mono',monospace;"
                        + (k === 'checks' && v.issues.open ? 'background:' + v.issues.color + ';color:#fff' : 'background:#F1EFEA;color:#6B6A63'))}>{n}</span>
                    </button>
                  ))}
                  <button className="hv-5" onClick={v.hideResult} title="הסתרת הלוח" style={sx("width:42px;border:0;border-inline-start:1px solid #EDEBE4;background:#fff;font-size:12px;cursor:pointer;color:#6B6A63")}>✕</button>
                </div>
                {v.side === 'rooms' ? (
                  <>
                    <div style={sx("padding:10px 14px 0;font-size:12px;color:#6B6A63;line-height:1.5")}>{tx(v.resultSummary)}</div>
                <div style={sx("padding:12px;display:flex;flex-direction:column;gap:10px")}>
                  {(v.openForAll || []).map((c) => <Alert key={c.key} c={c} where={c.where} />)}
                  {(v.resultApts || []).map((a, i11) => (
                    <Fragment key={i11}>
                      <div style={sx(a.cardStyle)}>
                        {" "}
                        <div style={sx("display:flex;align-items:center;gap:9px;margin-bottom:9px")}>
                          <div style={sx(a.badgeStyle)}>{tx(a.badge)}</div>
                          <div style={sx("flex:1;min-width:0")}>
                            {" "}
                            {a.go
                              ? <button onClick={a.go} title="הצגה על התוכנית" style={sx("border:0;background:none;padding:0;font-size:13.5px;font-weight:500;font-family:inherit;color:#4C6EF5;cursor:pointer")}>{tx(a.name)}</button>
                              : <div style={sx("font-size:13.5px;font-weight:500")}>{tx(a.name)}</div>}
                            {" "}
                            <div style={sx("font-size:11.5px;color:#8C8A82;font-family:'IBM Plex Mono',monospace")}>{tx(a.meta)}</div>
                            {" "}
                          </div>
                        </div>
                        {(a.alerts || []).length ? <div style={sx("display:flex;flex-direction:column;gap:6px;margin-bottom:12px")}>{a.alerts.map((c) => <Alert key={c.title + c.text} c={c} />)}</div> : null}
                        {a.omer ? (
                          <div role="group" aria-label="מיקום העומר" style={sx("display:flex;flex-direction:column;gap:5px;margin-bottom:11px")}>
                            <div style={sx("display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:600")}>
                              <span>{tx("מיקום העומר")}</span>
                              {a.omer.manual ? <span style={sx("font-weight:500;color:#6B6A63")}>{tx("מיקום ידני")}</span> : null}
                            </div>
                            {a.omer.list.map(o => (
                              <button key={o.num} className="hv-5" onClick={o.pick} aria-pressed={o.on} title={o.title} style={sx(o.style)}>
                                <span style={sx(o.numStyle)}>{o.num}</span>
                                <span style={sx("flex:1")}>{tx(o.label)}{o.warn ? <span data-omer-warn="" style={sx("display:block;font-size:11px;color:#B84300;line-height:1.4")}>{tx(o.warnText)}</span> : null}{o.route ? <span data-omer-route="" title={o.route.text} style={sx("display:block;font-size:11px;color:#6B6A63;line-height:1.4")}>{tx("צנרת הגז:")} {tx(o.route.label)}</span> : null}</span>
                                {o.warn ? <span style={sx("color:#B84300;font-weight:500")}>{tx("לבדיקה")}</span> : null}
                              </button>
                            ))}
                            {a.omer.why ? <div style={sx("font-size:11.5px;color:#6B6A63;line-height:1.45")}>{tx(a.omer.why)}</div> : null}
                            {a.omer.route ? <div data-omer-route-why="" style={sx("font-size:11.5px;color:#6B6A63;line-height:1.45")}>{tx("צנרת הגז:")} {tx(a.omer.route)}. <b style={sx("font-weight:600")}>{tx(a.omer.routeNote)}</b></div> : null}
                            {a.omer.fix ? <div data-omer-fix="" style={sx("font-size:11.5px;color:#B84300;line-height:1.45")}>{tx("אין מיקום תקין. השינוי הקטן ביותר שיפתור:")} {tx(a.omer.fix)}</div> : null}
                          </div>
                        ) : null}
                        {" "}
                        <div style={sx("display:flex;flex-direction:column;gap:5px;margin-bottom:11px")}>
                          {(a.notes || []).map((n, i12) => (
                            <Fragment key={i12}>
                              <div style={sx("display:flex;gap:7px;font-size:12px;color:#4A4943;line-height:1.5")}>
                                <span style={sx(n.mark)}>{tx(n.icon)}</span>
                                <span data-note="">{tx(n.text)}</span>
                              </div>
                            </Fragment>
                          ))}
                        </div>
                        {" "}
                        {a.pending ? (
                          <>
                            {" "}
                            <div style={sx("display:flex;gap:6px")}>
                              <button data-approve className="hv-1" disabled={!!a.notYet} title={a.notYet || undefined} onClick={a.approve} style={sx("flex:1;height:32px;background:#4C6EF5;color:#fff;border:0;font-size:12.5px;font-weight:500;cursor:pointer" + (a.notYet ? ";opacity:.45;cursor:not-allowed" : ""))}>
                                {tx(v.scene.approve)}
                              </button>
                              <button className="hv-5" onClick={a.retry} style={sx("height:32px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer")}>
                                נסה שוב
                              </button>
                              <button className="hv-10" onClick={a.reject} style={sx("height:32px;padding:0 12px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;color:#C2255C;cursor:pointer")}>
                                דחה
                              </button>
                            </div>
                            {a.notYet ? <div data-not-yet style={sx("font-size:11.5px;line-height:1.45;color:#5F5D56;margin-top:6px")}>{tx(a.notYet)}</div> : null}
                            {" "}
                          </>
                        ) : null}
                        {" "}
                        {a.done ? (
                          <>
                            {" "}
                            <div style={sx(a.doneStyle)}>{tx(a.doneLabel)}</div>
                            {a.twins ? (
                              <div data-twins style={sx("margin-top:8px;padding:9px 10px;background:#F2F4FF;border:1px solid #D9DFFC;display:flex;gap:8px;align-items:center")}>
                                <div style={sx("flex:1;min-width:0;font-size:11.5px;line-height:1.45;color:#3B4A9C")}>
                                  {a.twins.go ? <b style={sx("display:block;color:#1A1A17;font-size:12px")}>אותו ממ״ד חוזר בשרטוט</b> : null}
                                  {a.twins.who}
                                </div>
                                {a.twins.go ? (
                                  <button data-twins-go onClick={a.twins.go} className="hv-1" style={sx("height:30px;padding:0 11px;background:#4C6EF5;color:#fff;border:0;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;flex:none")}>{a.twins.label}</button>
                                ) : null}
                              </div>
                            ) : null}
                            {" "}
                          </>
                        ) : null}
                        {" "}
                      </div>
                    </Fragment>
                  ))}
                </div>
                {" "}
                <div style={sx("padding:12px 14px;border-top:1px solid #EDEBE4;background:#FBFAF8;display:flex;flex-wrap:wrap;gap:8px;position:sticky;bottom:0")}>
                  {!v.only && v.waitingRooms ? <div data-waiting-rooms style={sx("font-size:11.5px;line-height:1.45;color:#5F5D56;width:100%")}>{tx('עוד לא מוכנים לאישור: ממ״ד ') + v.waitingRooms}</div> : null}
                  <button className="hv-2" disabled={!v.only && v.noneReady} onClick={v.only ? v.only.back : v.approveAll} style={sx("flex:1;height:36px;background:#1A1A17;color:#fff;border:0;font-size:13px;font-weight:500;cursor:pointer" + (!v.only && v.noneReady ? ";opacity:.45;cursor:not-allowed" : ""))}>
                    {tx(v.only ? 'חזרה לכל הממ״דים' : v.scene.approveAll)}
                  </button>
                </div>
                {" "}
                  </>
                ) : (
                  <>
                    <div data-checks style={sx("padding:10px 14px;border-bottom:1px solid #EDEBE4;display:flex;flex-direction:column;gap:7px")}>
                      <div style={sx("display:flex;gap:12px;font-size:11.5px;flex-wrap:wrap")}>
                        <span style={sx("display:flex;align-items:center;gap:5px")}><span style={sx("width:8px;height:8px;background:#2F6F4E")} />{v.checkCounts.pass} עברו</span>
                        <span style={sx("display:flex;align-items:center;gap:5px")}><span style={sx("width:8px;height:8px;background:#E8590C")} />{v.checkCounts.warn} לבדיקה{v.checkCounts.open ? ' · ' + v.checkCounts.open + ' בעיות לטיפול' : ''}</span>
                        <span style={sx("display:flex;align-items:center;gap:5px")}><span style={sx("width:8px;height:8px;background:#C2255C")} />{v.checkCounts.block} חוסמות</span>
                      </div>
                      {v.exportWhy
                        ? <div data-export-why style={sx("font-size:11.5px;color:#8A3B0A;background:#FFF4E6;padding:6px 9px;line-height:1.45")}>{v.exportWhy}</div>
                        : <div style={sx("font-size:11.5px;color:#2F6F4E;background:#EEF6F1;padding:6px 9px")}>הבדיקות הושלמו. אפשר להמשיך להפקה.</div>}
                    </div>
                    {(v.fixedRows || []).length ? (
                      <div data-fixed style={sx("border-bottom:1px solid #EDEBE4")}>
                        <div style={sx("padding:8px 14px;background:#EEF6F1;font-size:12.5px;font-weight:600;color:#2F6F4E")}>תיקונים שבוצעו ({v.fixedRows.length})</div>
                        {v.fixedRows.map((x) => (
                          <div key={x.id} data-fixed-row={x.id} style={sx("padding:9px 14px;border-top:1px solid #EDEBE4;display:flex;gap:9px;align-items:flex-start;background:#FAFDFB")}>
                            <span style={sx("width:18px;height:18px;flex:none;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff;background:#2F6F4E")}>✓</span>
                            <div style={sx("flex:1;min-width:0")}>
                              <div style={sx("font-size:12.5px;font-weight:600")}>{x.title}{x.apt ? <span style={sx("font-weight:400;color:#8C8A82")}>{' · ' + x.apt}</span> : null}</div>
                              <div data-fixed-text style={sx("font-size:12px;color:#1A1A17;margin-top:2px")}>{x.text}</div>
                              <div style={sx("font-size:11px;color:#8C8A82;margin-top:2px")}>{x.when}</div>
                              {x.edit ? (
                                <label style={sx("display:flex;align-items:center;gap:6px;margin-top:6px;font-size:11.5px;color:#4A4943")}>
                                  שינוי:
                                  <input data-fixed-input type="number" key={x.edit.value} defaultValue={x.edit.value} placeholder={x.edit.ph} dir="ltr"
                                    onBlur={(e) => e.target.value && e.target.value !== String(x.edit.value) && x.edit.set(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value) x.edit.set(e.target.value); }}
                                    style={sx("width:72px;height:26px;padding:0 6px;border:1px solid #DEDCD5;font-family:'IBM Plex Mono',monospace;font-size:12px")} />
                                  ס״מ
                                </label>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {(v.checkGroups || []).map((g) => (
                      <div key={g.key} data-room-group={g.key}>
                        <div onClick={g.toggle || g.go || undefined}
                          style={sx("display:flex;gap:9px;align-items:center;padding:8px 14px;background:#F7F6F2;border-bottom:1px solid #EDEBE4;" + (g.toggle || g.go ? "cursor:pointer" : ""))}>
                          {g.box ? (
                            <svg viewBox={g.box} preserveAspectRatio="xMidYMid slice" style={sx("width:54px;height:40px;flex:none;background:#fff;border:1px solid #DEDCD5;display:block")}>
                              {v.scene.img ? <image href={v.scene.img} x="0" y="0" width="1000" height={v.scene.h} preserveAspectRatio="none" /> : null}
                              {g.marks.map((m) => (
                                <g key={m.key}>
                                  {m.shapes.map((sh, j) => sh.circle
                                    ? <circle key={j} cx={sh.cx} cy={sh.cy} r={sh.r} fill="none" stroke={m.stroke} strokeWidth={g.sw} />
                                    : <path key={j} d={sh.d} fill={sh.fill === true ? recolor(m.color) : sh.fill === 'soft' ? '#fff' : 'none'} stroke={m.stroke} strokeWidth={g.sw} />)}
                                </g>
                              ))}
                            </svg>
                          ) : null}
                          <div style={sx("flex:1;min-width:0")}>
                            <div style={sx("font-size:12.5px;font-weight:600")}>{tx(g.name)}</div>
                            <div style={sx("font-size:11px;color:" + g.color)}>{tx(g.summary)}</div>
                          </div>
                          {g.toggle ? <span style={sx("font-size:11.5px;color:#4C6EF5")}>{g.open ? 'הסתר' : 'הצג'}</span> : g.go ? <span data-group-go style={sx("font-size:11.5px;color:#4C6EF5")}>הצג בשרטוט</span> : null}
                        </div>
                        {g.open ? g.rows.map((c, i) => <CheckRow key={c.key + '|' + i} c={c} />) : null}
                      </div>
                    ))}
                    <div style={sx("padding:12px 14px;border-top:1px solid #EDEBE4;background:#FBFAF8;display:flex;gap:8px;position:sticky;bottom:0")}>
                      {v.issues.next ? (
                        <button data-next-issue-panel onClick={v.issues.next} className="hv-2" style={sx("flex:1;height:36px;display:flex;align-items:center;justify-content:center;gap:7px;background:#1A1A17;color:#fff;border:0;font-size:13px;font-weight:500;cursor:pointer")}>
                          {v.issues.at ? (v.issues.open > 1 ? 'לבעיה הבאה: ' + (v.issues.at % v.issues.open + 1) + ' מתוך ' + v.issues.open : 'חזרה לבעיה') : 'לבעיה הראשונה מתוך ' + v.issues.open}
                          {NEXT}
                        </button>
                      ) : v.flow && v.flow.cta && v.flow.cta.tone === 'go' ? (
                        <button data-go-export onClick={v.flow.cta.go} className="hv-1" style={sx("flex:1;height:36px;display:flex;align-items:center;justify-content:center;gap:7px;background:#4C6EF5;color:#fff;border:0;font-size:13px;font-weight:500;cursor:pointer")}>
                          המשך להפקה
                          {NEXT}
                        </button>
                      ) : v.flow && v.flow.cta ? (
                        <button onClick={v.flow.cta.go} className="hv-5" style={sx("flex:1;height:36px;background:#fff;border:1px solid #DEDCD5;font-size:12.5px;cursor:pointer")}>{v.flow.cta.label}</button>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            </>
          ) : null}
          {v.resultHidden ? (
            <>
              <div style={sx(v.resultChipWrapStyle)}>
                {" "}
                <button className="hv-2" onClick={v.showResult} style={sx("height:34px;padding:0 14px;background:#1A1A17;color:#fff;border:0;font-size:12.5px;font-weight:500;cursor:pointer;box-shadow:0 10px 28px rgba(26,26,23,.2);display:flex;align-items:center;gap:8px")}>
                  <span style={sx("width:7px;height:7px;border-radius:50%;background:#E8590C")} />
                  {tx(v.panelChip)}
                </button>
                {" "}
              </div>
            </>
          ) : null}
          {v.dragTip ? (
            <div data-drag-tip style={sx(v.dragTip.style)}>
              <div style={sx("font-weight:600")}>{tx(v.dragTip.head)}</div>
              {v.dragTip.why ? <div style={sx("color:" + (v.dragTip.level < 0 ? "#C92A2A" : "#D9480F"))}>{tx(v.dragTip.why)}</div> : null}
              {v.dragTip.why && v.dragTip.tags.length ? <div style={sx("margin-top:3px")}><Tags tags={v.dragTip.tags} size={10} /></div> : null}
            </div>
          ) : null}
          {v.ghost ? (
            <>
              <div style={sx(v.ghostStyle)}><ElementIcon t={v.ghostT} color={v.ghostColor} size={34} /></div>
            </>
          ) : null}
        </div>
        <div style={sx("height:30px;flex:none;background:#fff;border-top:1px solid #DEDCD5;display:flex;align-items:center;gap:16px;padding:0 16px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#8C8A82")}>
          {v.statusHint ? <span>{tx(v.statusHint)}</span> : <Shortcuts open={v.keysOpen} toggle={v.toggleKeys} close={v.closeKeys} />}
          {v.saved ? <span data-placement-saved>{v.saved}</span> : null}
          <span style={sx("flex:1")} />
          <span>
            {"אלמנטים: "}
            {tx(v.placedCount)}
          </span>
        </div>
      </div>
    </>
  );
}
