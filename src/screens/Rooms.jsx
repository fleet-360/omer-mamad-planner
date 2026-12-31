// אישור ממ״דים: the rooms found on the uploaded plan, for the architect to check before the elements are placed.
// First the scale (a wrong one finds wrong rooms), then every room: approve, correct or reject; a missed one is drawn by hand.
// The geometry is in src/app/plan.js; every change is saved to the server (PUT /uploads/:id/plan).
import { usePicture } from '../ui/usePicture.js';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { recolor } from '../app/theme.js';
import { sx } from '../ui/dom.jsx';
import { WheelDiv } from '../ui/WheelDiv.jsx';
import Finding from '../ui/Finding.jsx';
import { KINDS } from '../app/rules.js';
import { WALLS, WALL_NAME, TYPE_NAME, fromDetected, drawn, moveWall, moveSide, moveCorner, addCorner, setWall, setOpening, addOpening, openings, isOutside, onWall, outline, problems, remarks, rescale, scaleKnown, paperScale } from '../app/plan.js';
import { sidesOf, reach, heart } from '../app/shape.js';

// waiting is not a fault: only a room with something to look at is orange
const STATUS = { pending: ['ממתין לאישור', '#4C6EF5'], ok: ['אושר', '#2F6F4E'], no: ['נדחה', '#8C8A82'] };
const toneOf = (r) => (r.status === 'pending' && r.check.length ? '#E8590C' : STATUS[r.status][1]);
const OPENING = { door: '#E8590C', window: '#0B7285', pocket: '#6741D9' };
const BTN = "height:32px;padding:0 12px;border:1px solid #DEDCD5;background:#fff;cursor:pointer;font-size:12.5px;font-family:inherit;white-space:nowrap";
const MAIN = "height:34px;padding:0 14px;border:1px solid #4C6EF5;background:#4C6EF5;color:#fff;cursor:pointer;font-size:12.5px;font-weight:500;font-family:inherit;white-space:nowrap";
const OFF = ";opacity:.45;cursor:not-allowed";
const FIELD = "height:30px;width:64px;padding:0 6px;border:1px solid #DEDCD5;background:#fff;font-size:12.5px;font-family:inherit";
const SELECT = "height:30px;padding:0 4px;border:1px solid #DEDCD5;background:#fff;font-size:12px;font-family:inherit";
const H = "font-size:13px;font-weight:600;margin-bottom:8px";
const SMALL = "font-size:12px;color:#6B6A63;line-height:1.5";
const dist = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);

/** A number typed freely, taken when leaving the field or pressing Enter. */
function Num({ value, onCommit, label }) {
  const [text, setText] = useState(null);
  const commit = () => {
    const n = parseFloat(text);
    if (text !== null && Number.isFinite(n) && n !== value) onCommit(n);
    setText(null);
  };
  return <input aria-label={label} inputMode="decimal" dir="ltr" value={text ?? String(Math.round(value * 10) / 10)} onChange={(e) => setText(e.target.value)}
    onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} style={sx(FIELD)} />;
}

export default function Rooms({ v }) {
  const id = v.roomsId;
  const [found, setFound] = useState(null);     // what the server found, with its picture
  const [pic, setPic] = useState('');
  const step = usePicture(pic); // the plan first, then the rooms found on it
  const [rooms, setRooms] = useState([]);
  const [scaleOk, setScaleOk] = useState(false);
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState('');         // '' | 'draw' (a room) | 'corner' (one more corner) | 'measure' (two points)
  const [sizing, setSizing] = useState(null);   // the room whose walls may be moved now, by the button; else the plan is only looked at
  const [held, setHeld] = useState('');         // the pointer of the wall or corner being dragged
  const [draft, setDraft] = useState(null);     // [corner, corner] while drawing
  const [ends, setEnds] = useState([]);         // measured points
  const [real, setReal] = useState('');
  const [fixing, setFixing] = useState(false);  // the sizes are wrong: the true one is being typed
  const [known, setKnown] = useState(null);     // [name, as found, unit]: what the true number typed is of; none = two points measured
  const [spot, setSpot] = useState(null);       // the remark shown on the drawing: { wall | opening }
  const [view, setView] = useState(null);
  const [size, setSize] = useState([1, 1]);
  const [note, setNote] = useState('טוען את התוכנית…'); // or, while the rooms are looked for again, when that began
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const svg = useRef(null), drag = useRef(null), timer = useRef(0), last = useRef(null), chain = useRef(Promise.resolve());
  const turn = useRef(0);                       // the newest load: an older one that ends late must not undo what was approved since

  // ---- load, and find the rooms again at another scale
  async function load(scale, page, typed) { // typed = the scale comes from a true size the architect gave: nothing more to ask
    const mine = ++turn.current;
    setNote(scale || page != null ? Date.now() : 'טוען את התוכנית…'); setError('');
    try {
      let row = scale || page != null ? null : await api.uploads.get(id);
      if (!row?.detected?.scale) row = { ...row, detected: await api.uploads.detect(id, scale, page), plan: null };
      const url = await api.uploads.picture(id, row.detected.scale);
      if (mine !== turn.current) { URL.revokeObjectURL(url); return; }
      setPic((old) => { if (old) URL.revokeObjectURL(old); return url; });
      setFound(row.detected); setView(null); setEnds([]); setReal(''); setMode(''); setSizing(null); setFixing(false); setKnown(null);
      // a room found now takes the kind the questionnaire gives this drawing; the architect can change it
      const list = row.plan ? row.plan.rooms : fromDetected(row.detected).map((r) => ({ ...r, kind: v.kindFor ? v.kindFor(id) : 'mamad' }));
      setRooms(list); setScaleOk(!!(row.plan?.scaleOk || typed || scaleKnown(row.detected))); setSel(null);
      setSaved(row.plan ? 'נשמר' : '');
      v.roomsFound(id, row.detected, row.plan);
    } catch (e) { if (mine === turn.current) setError(e.message); }
    if (mine === turn.current) setNote('');
  }
  useEffect(() => {
    if (id) load(); else setNote('');
    return () => { turn.current++; flush(); };
  }, [id]);
  useEffect(() => {
    if (!svg.current) return undefined;
    const o = new ResizeObserver(([e]) => setSize([Math.max(1, e.contentRect.width), Math.max(1, e.contentRect.height)]));
    o.observe(svg.current);
    return () => o.disconnect();
  }, [!found]);

  // ---- saving: one request at a time, always the newest state
  function send(plan) {
    setSaved('שומר…');
    chain.current = chain.current.then(() => api.uploads.savePlan(id, plan)).then((r) => { setSaved('נשמר'); return r; }, (e) => { setSaved(''); setError('השמירה נכשלה: ' + e.message); return null; });
    return chain.current;
  }
  function flush() {
    clearTimeout(timer.current);
    if (last.current) { const p = last.current; last.current = null; return send(p); }
    return chain.current;
  }
  function keep(nextRooms, ok = scaleOk) {
    setRooms(nextRooms); setScaleOk(ok); setError('');
    v.planChanged(id); // what stands on the drawing screen belongs to the rooms as they were
    last.current = { scale: found.scale, scaleOk: ok, rooms: nextRooms, done: false };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  }
  // a corrected room goes back to waiting for approval
  const change = (room) => keep(rooms.map((r) => (r.id === room.id ? { ...room, status: 'pending' } : r)));
  const decide = (room, status) => {
    const list = rooms.map((r) => (r.id === room.id ? { ...r, status } : r));
    keep(list); setSizing(null);
    const next = status === 'pending' ? null : list.find((r) => r.status === 'pending');
    if (next) focus(next);
  };
  async function finish() {
    clearTimeout(timer.current); last.current = null;
    const r = await send({ scale: found.scale, scaleOk, rooms, done: true });
    if (r?.plan?.done) { v.roomsFound(id, found, r.plan); v.go('wizard'); }
  }

  // ---- the view: a window on the plan, in cm
  const [W, HH] = size;
  const fit = (b, pad) => { const w = Math.max(b.w + 2 * pad, ((b.h + 2 * pad) * W) / HH), h = (w * HH) / W; return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w }; };
  const box = found ? view || fit(found.image, 20) : { x: 0, y: 0, w: 1 };
  const cm = box.w / W; // cm on the plan per screen pixel
  const at = (e) => { const r = svg.current.getBoundingClientRect(); return { x: box.x + (e.clientX - r.left) * cm, y: box.y + (e.clientY - r.top) * cm }; };
  const zoomAt = (p, f) => { const w = Math.min(found.image.w * 6, Math.max(100, box.w * f)), k = w / box.w; setView({ w, x: p.x - (p.x - box.x) * k, y: p.y - (p.y - box.y) * k }); };
  const middle = () => ({ x: box.x + box.w / 2, y: box.y + (box.w * HH) / W / 2 });
  const focus = (r) => { setSel(r.id); setSpot(null); setView(fit({ x: r.x, y: r.y, w: r.w, h: r.d }, 180)); };
  const small = (r) => fit({ x: r.x, y: r.y, w: r.w, h: r.d }, 180).w < box.w * 0.7; // seen from far: coming closer helps

  function down(e, what) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p = at(e);
    if (mode === 'measure') { setEnds((v0) => (v0.length === 2 ? [p] : [...v0, p])); return; }
    if (mode === 'corner') { const r = rooms.find((x) => x.id === sel); if (r) change(addCorner(r, p.x, p.y)); setMode(''); return; }
    e.currentTarget.ownerSVGElement ? svg.current.setPointerCapture(e.pointerId) : e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = mode === 'draw' ? { kind: 'draw', from: p } : { ...(what || { kind: 'pan' }), from: p, box, sx: e.clientX, sy: e.clientY };
    if (mode === 'draw') setDraft([p, p]);
    else if (what?.cursor) setHeld(what.cursor);
  }
  function move(e) {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'pan' || d.kind === 'pick') { setView({ ...d.box, x: d.box.x - (e.clientX - d.sx) * cm, y: d.box.y - (e.clientY - d.sy) * cm }); return; }
    const p = at(e);
    if (d.kind === 'draw') { setDraft([d.from, p]); return; }
    if (d.kind === 'corner') {
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
      d.moved = true;
      change(moveCorner(d.room, d.i, p.x, p.y));
      return;
    }
    const by = { N: d.from.y - p.y, S: p.y - d.from.y, W: d.from.x - p.x, E: p.x - d.from.x }[d.wall];
    if (!d.moved && Math.abs(by) < 3 * cm) return; // a click on the handle is not a move
    d.moved = true;
    change(moveSide(d.room, d.i, Math.round(by)));
  }
  function up(e) {
    const d = drag.current;
    drag.current = null; setHeld('');
    if (!d) return;
    if (d.kind === 'draw') {
      setDraft(null);
      const nr = 1 + Math.max(0, ...rooms.filter((r) => r.by === 'manual').map((r) => +r.id.slice(1)));
      const room = drawn(d.from, at(e), 'm' + nr);
      if (!room) { setError('החדר קטן מדי. גוררים מפינה פנימית אחת לפינה שמולה.'); return; }
      setMode(''); keep([...rooms, room]); setSel(room.id); setSizing(room.id);
    } else if ((d.kind === 'pan' || d.kind === 'pick') && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) {
      const r = d.kind === 'pick' && rooms.find((x) => x.id === d.id);
      if (!r) setSel(null); else if (r.id !== sel || small(r)) focus(r); // chosen already and seen well: the view stays
    }
  }

  if (!id) {
    return (
      <div style={sx("padding:60px;text-align:center")}>
        <div style={sx("font-size:15px;margin-bottom:16px")}>עוד לא הועלתה תוכנית</div>
        <button className="hv-1" onClick={() => v.go('wizard')} style={sx(MAIN)}>להעלאת שרטוט</button>
      </div>
    );
  }
  const room = rooms.find((r) => r.id === sel), left = rooms.filter((r) => r.status === 'pending').length, ok = rooms.filter((r) => r.status === 'ok').length;
  const why = room ? problems(room) : null;
  const resizing = !!room && room.status !== 'no' && sizing === room.id;
  const ready = scaleOk && ok > 0 && !left;
  const realCm = parseFloat(real);
  const tries = found ? [...new Set(found.rooms.flatMap((r) => r.try_scale || []))].map((s) => +(s * found.scale).toPrecision(4)) : [];
  const missed = Object.entries((found ? found.rooms : []).filter((r) => !r.found).reduce((n, r) => ({ ...n, [r.why]: (n[r.why] || 0) + 1 }), {}));
  const name = (r) => (r.by === 'manual' ? 'סימון ידני ' : (KINDS[r.kind] || 'ממ״ד') + ' ') + r.id.slice(1);
  const paper = found?.known ? found.known.paper * found.scale : found?.paper || 0, usual = paperScale(paper), said = found?.known?.said; // 1:N of the sheet, and the one written on it
  const sizes = [...(paper ? [['קנה המידה שרשום בתוכנית', usual || +paper.toPrecision(3), '1:']] : []),
    ...rooms.filter((r) => r.by !== 'manual').flatMap((r) => openings(r).filter((o) => o.type !== 'pocket').map((o) => [(o.type === 'door' ? 'רוחב הדלת' : 'רוחב החלון') + ' ב' + name(r), Math.round(o.to - o.from), 'ס״מ'])).slice(0, 4)];
  const sheet = usual || Math.round(paper), sample = sizes.find((x) => x[0].startsWith('רוחב הדלת')) || sizes.find((x) => x[2] !== '1:'); // what the sheet is at; a DWG has no scale of its own, so one measure tells
  const proof = found && scaleKnown(found);
  const measured = known ? known[1] : ends.length === 2 ? dist(ends) : 0;
  const toLook = rooms.filter((r) => r.status === 'pending' && r.check.length);
  const told = room && room.status === 'pending' ? remarks(room) : [], looks = told.filter((r) => r.look);
  const spotEnds = !room || !spot ? [] : spot.wall ? sidesOf(room).filter((s) => s.wall === spot.wall).map((s) => [s.a, s.b].map(([x, y]) => [room.x + x, room.y + y]))
    : openings(room).filter((o) => o.wall === spot.opening.wall && o.i === spot.opening.i).map((o) => [o.from, o.to].map((n) => onWall(room, o.wall, n, 0, (o.from + o.to) / 2)));
  const show = (r) => {
    setSpot(r);
    const p = r.wall ? outline(room) : [onWall(room, r.opening.wall, r.opening.from), onWall(room, r.opening.wall, r.opening.to)], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    setView(fit({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }, r.wall ? 60 : 110));
  };
  const accent = recolor('#4C6EF5');
  const openFix = () => { setFixing(!fixing); setKnown(null); setMode(''); setEnds([]); setReal(''); };
  // a PDF of several pages: the architect picks the page of the plan (the biggest one is taken first)
  const toPage = (p) => { clearTimeout(timer.current); last.current = null; chain.current.then(() => load(found.scale, p)); };
  const again = (s, typed) => { if (!(s >= 0.01 && s <= 100)) { setError('קנה המידה לא תקין'); return; } clearTimeout(timer.current); last.current = null; chain.current.then(() => load(s, undefined, typed)); };

  return (
    <div style={sx("height:calc(100vh - 52px);display:flex;flex-direction:column;overflow:hidden")}>
      <div style={sx("height:48px;flex:none;background:#fff;border-bottom:1px solid #DEDCD5;display:flex;align-items:center;gap:8px;padding:0 16px")}>
        <button className="hv-5" disabled={!found} onClick={() => zoomAt(middle(), 1.25)} aria-label="הקטנה" style={sx(BTN + ";width:32px;padding:0")}>−</button>
        <button className="hv-5" disabled={!found} onClick={() => zoomAt(middle(), 0.8)} aria-label="הגדלה" style={sx(BTN + ";width:32px;padding:0")}>+</button>
        <button className="hv-5" disabled={!found} onClick={() => setView(null)} style={sx(BTN)}>התאם למסך</button>
        <button className="hv-5" disabled={!found} onClick={() => { setMode(mode === 'draw' ? '' : 'draw'); setEnds([]); }} style={sx(mode === 'draw' ? MAIN : BTN)}>סימון ממ״ד ידני</button>
        <div style={sx(SMALL + ";flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap")}>
          {mode === 'draw' ? 'גוררים על התוכנית מפינה פנימית אחת של הממ״ד לפינה שמולה' : mode === 'corner' ? 'לוחצים על הקיר במקום שבו הוא נשבר, ואז גוררים את הפינה החדשה למקומה' : mode === 'measure' ? 'לוחצים על שתי נקודות שהמרחק ביניהן ידוע' : resizing ? 'גוררים קיר או פינה למקום הנכון. בסיום לוחצים "סיום שינוי הגודל"' : ''}
        </div>
        <span data-saved style={sx(SMALL)}>{saved}</span>
        <button className="hv-5" onClick={() => v.go('wizard')} style={sx(BTN)}>חזרה להעלאה</button>
        <button data-finish className="hv-1" disabled={!ready} onClick={finish} style={sx(MAIN + (ready ? '' : OFF))}>סיום ואישור</button>
      </div>
      {error ? <div role="alert" style={sx("flex:none;padding:8px 16px;background:#FFF4F6;color:#C2255C;font-size:12.5px")}>{error}</div> : null}
      <div style={sx("flex:1;min-height:0;display:flex")}>
        <WheelDiv onWheelNP={(e) => { if (!found) return; e.preventDefault(); zoomAt(at(e), Math.exp(e.deltaY * 0.0015)); }} style={sx("flex:1;min-width:0;position:relative;background:#F4F2ED")}>
          {found ? (
            <svg ref={svg} direction="ltr" viewBox={`${box.x} ${box.y} ${box.w} ${(box.w * HH) / W}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setHeld(''); setDraft(null); }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', touchAction: 'none', userSelect: 'none', cursor: held || (mode ? 'crosshair' : 'grab') }}>
              <image href={pic} x={found.image.x} y={found.image.y} width={found.image.w} height={found.image.h} preserveAspectRatio="none" opacity={step ? 1 : 0} style={{ transition: 'opacity .15s' }} />
              <g data-marks={pic ? step : 0} style={{ opacity: pic && step === 2 ? 1 : 0, transition: 'opacity .35s' }}>
              {rooms.map((r) => {
                const on = r.id === sel, color = recolor(toneOf(r)), [hx, hy] = heart(r), mid = [r.x + hx, r.y + hy];
                return (
                  <g key={r.id} data-room={r.id} onPointerDown={(e) => down(e, { kind: 'pick', id: r.id })} style={{ cursor: mode ? 'crosshair' : 'pointer' }}>
                    <polygon points={outline(r).map((p) => p.join(',')).join(' ')} fill={color} fillOpacity={r.status === 'no' ? 0.08 : 0.16} stroke={on ? accent : color} strokeWidth={(on ? 3 : 2) * cm} strokeDasharray={r.status === 'no' ? `${6 * cm} ${4 * cm}` : undefined} />
                    {r.status === 'no' ? null : openings(r).map((o, i) => {
                      const m = (o.from + o.to) / 2, a = onWall(r, o.wall, o.from, 0, m), b = onWall(r, o.wall, o.to, 0, m);
                      return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={OPENING[o.type]} strokeWidth={6 * cm} />;
                    })}
                    <circle cx={mid[0]} cy={mid[1]} r={13 * cm} fill={color} />
                    <text x={mid[0]} y={mid[1]} dy=".35em" textAnchor="middle" fontSize={13 * cm} fontWeight="600" fill="#fff">{r.id.slice(1)}</text>
                    {on ? (
                      <g fontSize={12 * cm} fontWeight="600" fill="#1A1A17" stroke="#fff" strokeWidth={3 * cm} paintOrder="stroke" textAnchor="middle">
                        <text x={mid[0]} y={r.y + r.d - 10 * cm}>{Math.round(r.w)}</text>
                        <text x={r.x + 18 * cm} y={mid[1]} dy=".35em">{Math.round(r.d)}</text>
                      </g>
                    ) : null}
                  </g>
                );
              })}
              {resizing && !mode ? sidesOf(room).map((s) => {
                const cursor = s.wall === 'N' || s.wall === 'S' ? 'ns-resize' : 'ew-resize'; // the whole wall can be taken, not only its handle
                return <line key={'side' + s.i} data-side={s.wall} x1={room.x + s.a[0]} y1={room.y + s.a[1]} x2={room.x + s.b[0]} y2={room.y + s.b[1]} stroke="transparent" strokeWidth={16 * cm} pointerEvents="stroke" style={{ cursor }}
                  onPointerDown={(e) => down(e, { kind: 'wall', wall: s.wall, i: s.i, room, cursor })} />;
              }) : null}
              {resizing && !mode ? sidesOf(room).filter((s) => s.len > 40 * cm || s.len > 60).map((s) => {
                const flat = s.wall === 'N' || s.wall === 'S', cx = room.x + (s.a[0] + s.b[0]) / 2, cy = room.y + (s.a[1] + s.b[1]) / 2;
                const long = 26 * cm, thin = 9 * cm, a = flat ? long : thin, b = flat ? thin : long, turn = (Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) * 180) / Math.PI - { N: 0, E: 90, S: 180, W: -90 }[s.wall];
                return <rect key={s.i} data-wall={s.wall} x={cx - a / 2} y={cy - b / 2} width={a} height={b} rx={thin / 3} transform={`rotate(${turn} ${cx} ${cy})`} fill="#fff" stroke={accent} strokeWidth={2 * cm} style={{ cursor: flat ? 'ns-resize' : 'ew-resize' }}
                  onPointerDown={(e) => down(e, { kind: 'wall', wall: s.wall, i: s.i, room, cursor: flat ? 'ns-resize' : 'ew-resize' })}><title>גרירת הקיר</title></rect>;
              }) : null}
              {resizing && !mode ? outline(room).map(([x, y], i) => (
                <circle key={'c' + i} data-corner={i} cx={x} cy={y} r={6 * cm} fill="#fff" stroke={accent} strokeWidth={2 * cm} style={{ cursor: 'move' }} onPointerDown={(e) => down(e, { kind: 'corner', i, room, cursor: 'move' })}><title>גרירת הפינה</title></circle>
              )) : null}
              {spotEnds.map(([a, b], i) => <line key={'spot' + i} data-spot x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#E8590C" strokeWidth={8 * cm} strokeLinecap="round" pointerEvents="none" style={{ animation: 'issueBlink .45s ease-in-out 6 alternate' }} />)}
              {draft ? <rect x={Math.min(draft[0].x, draft[1].x)} y={Math.min(draft[0].y, draft[1].y)} width={Math.abs(draft[0].x - draft[1].x)} height={Math.abs(draft[0].y - draft[1].y)} fill={accent} fillOpacity=".15" stroke={accent} strokeWidth={2 * cm} /> : null}
              {ends.length === 2 ? <line x1={ends[0].x} y1={ends[0].y} x2={ends[1].x} y2={ends[1].y} stroke="#C2255C" strokeWidth={2 * cm} /> : null}
              {ends.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={5 * cm} fill="#C2255C" />)}
              </g>
            </svg>
          ) : null}
          {note ? <div style={sx("position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(244,242,237,.8);font-size:15px;font-weight:500")}>{typeof note === 'number' ? <Finding since={note} /> : note}</div> : null}
        </WheelDiv>

        <aside inert={note ? '' : undefined} style={sx("width:348px;flex:none;background:#fff;border-inline-start:1px solid #DEDCD5;overflow:auto;padding-bottom:64px")}>
          {found ? (
            <>
              {ready || !rooms.length ? null : (
                <div data-left style={sx("padding:14px 16px;border-bottom:1px solid #EDEBE4;background:#FBFAF8;font-size:12.5px;line-height:1.55")}>
                  <b>{'נשאר לאשר: ' + [scaleOk ? '' : 'קנה מידה', left === 1 ? 'ממ״ד אחד' : left ? left + ' ממ״דים' : ''].filter(Boolean).join(' ו-')}</b>
                  <div style={sx("color:#6B6A63")}>{toLook.length ? 'כדאי להשוות לשרטוט: ' + toLook.map(name).join(', ') : tries.length || !scaleOk ? '' : 'לא נמצאו בעיות'}</div>
                </div>
              )}
              <section style={sx("padding:16px;border-bottom:1px solid #EDEBE4")}>
                <div style={sx(H)}>1. קנה מידה</div>
                {found.note ? <div style={sx("margin:0 0 8px;padding:8px 10px;background:#FFF4E6;border-inline-start:3px solid #E8590C;font-size:12px")}>{found.note}</div> : null}
                {found.pages > 1 ? (
                  <div data-pages style={sx("display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px;font-size:12px")}>
                    <span>עמוד התוכנית:</span>
                    {Array.from({ length: found.pages }, (_, p) => (
                      <button key={p} data-page={p} disabled={p === found.page || !!note} onClick={() => toPage(p)}
                        style={sx("min-width:30px;height:28px;border:1px solid " + (p === found.page ? '#4C6EF5' : '#DEDCD5') + ";background:" + (p === found.page ? '#EEF1FE' : '#fff') + ";cursor:" + (p === found.page ? 'default' : 'pointer') + ";font-family:'IBM Plex Mono',monospace;font-size:12px")}>{p + 1}</button>
                    ))}
                  </div>
                ) : null}
                {tries.length ? (
                  <div style={sx("margin-top:8px;padding:8px 10px;background:#FFF9F2;font-size:12px")}>
                    <div style={sx("margin-bottom:6px")}>קנה המידה כנראה שגוי. אפשר לנסות תיקון:</div>
                    <div style={sx("display:flex;gap:6px;flex-wrap:wrap")}>{tries.map((s) => <button key={s} className="hv-5" onClick={() => again(s)} style={sx(BTN)} dir="ltr">{'× ' + s}</button>)}</div>
                  </div>
                ) : null}
                {scaleOk ? (
                  <div data-scale-known>
                    <div style={sx("font-size:12.5px;line-height:1.5")}>
                      <b style={sx("font-weight:600;color:#2F6F4E")}>{'✓ ' + (sheet ? 'קנה המידה 1:' + sheet : 'המידות תקינות')}</b>
                      <div style={sx("color:#6B6A63")}>{proof === 'dims' ? found.known ? 'נבדק מול ' + found.known.dims + ' מידות שרשומות בתוכנית' : 'נבדק מול המידות שרשומות בתוכנית' : proof === 'said' ? 'לפי מה שרשום בתוכנית, ורוחב הדלתות סביר' : proof === 'doors' ? 'לפי היחידות שבקובץ, ורוחב הדלתות סביר' : 'לפי מה שאישרת'}</div>
                      {!sheet && sample ? <div data-sample style={sx("color:#6B6A63")}>{'לדוגמה, ' + sample[0] + ': ' + sample[1] + ' ' + sample[2]}</div> : null}
                    </div>
                    <button data-scale-fix aria-expanded={fixing} onClick={openFix} style={sx("border:0;background:none;padding:0;margin-top:4px;color:#6B6A63;font-size:12px;text-decoration:underline;cursor:pointer;font-family:inherit")}>{fixing ? 'סגירה' : sheet ? 'בתוכנית רשום קנה מידה אחר, לא 1:' + sheet + '?' : 'בתוכנית רשומה מידה אחרת?'}</button>
                  </div>
                ) : (
                  <>
                    <div style={sx(SMALL + ";margin-bottom:8px")}>{found.pages ? 'בתוכנית הזאת אין מספיק מידות כתובות שאפשר לקרוא, ולכן קנה המידה לא אומת. צריך ממך פרט אחד שרשום בה.' : 'לא היה אפשר לאמת לבד את יחידות המידה של הקובץ. צריך ממך מידה אחת שרשומה בתוכנית.'}</div>
                    <button data-scale-ok className="hv-5" onClick={() => { if (said && said !== usual) { again(rescale(found.scale, paper, said), true); return; } setMode(''); setEnds([]); setFixing(false); keep(rooms, true); }} style={sx(MAIN)}>{said ? 'בתוכנית רשום 1:' + said : usual ? 'קנה המידה הוא 1:' + usual : 'המידות נכונות'}</button>
                  </>
                )}
                {fixing || !scaleOk ? (
                  <div data-scale-form style={sx("margin-top:10px;padding:12px;background:#FBFAF8;font-size:12.5px")}>
                    <div style={sx("font-weight:600;margin-bottom:6px")}>{scaleOk ? 'מה רשום בתוכנית?' : 'משהו אחר רשום בתוכנית?'}</div>
                    {[...sizes, null].map((x) => (
                      <label key={x ? x[0] + x[1] : 'other'} style={sx("display:flex;gap:7px;align-items:center;padding:3px 0;cursor:pointer")}>
                        <input type="radio" name="known" data-known={x ? x[2] : 'other'} checked={x ? !!known && known[0] === x[0] && known[1] === x[1] : !known && mode === 'measure'} onChange={() => { setKnown(x); setEnds([]); setReal(''); setMode(x ? '' : 'measure'); }} />
                        <span>{!x ? 'מרחק אחר, שמסמנים על התוכנית' : x[2] === '1:' ? x[0] : x[0] + ' · זוהה ' + x[1] + ' ס״מ'}</span>
                      </label>
                    ))}
                    {!known && mode === 'measure' ? <div data-how style={sx(SMALL + ";margin-top:4px")}>{measured ? <><span>המרחק שסומן, בס״מ:</span>{' '}<b data-measured>{Math.round(measured)}</b></> : 'לוחצים עם העכבר על שתי נקודות בתוכנית, למשל על שני הקצוות של קו מידה. אפשר להתקרב עם הגלגלת.'}</div> : null}
                    {measured ? (
                      <form onSubmit={(e) => { e.preventDefault(); if (realCm > 0) again(rescale(found.scale, measured, realCm), true); }}>
                        <div style={sx("display:flex;gap:8px;align-items:center;margin-top:8px")}>
                          <label htmlFor="real-cm">{known && known[2] === '1:' ? 'קנה המידה  1:' : 'המידה שרשומה, בס״מ'}</label>
                          <input id="real-cm" inputMode="decimal" dir="ltr" value={real} onChange={(e) => setReal(e.target.value)} style={sx(FIELD)} />
                        </div>
                        {rooms.some((r) => r.edited || r.status !== 'pending') ? <div style={sx("font-size:12px;color:#C2255C;margin-top:6px")}>זיהוי מחדש מוחק את התיקונים והאישורים שנעשו.</div> : null}
                        <button data-again className="hv-1" disabled={!(realCm > 0)} style={sx(MAIN + ";margin-top:8px" + (realCm > 0 ? '' : OFF))}>תיקון וזיהוי מחדש</button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </section>

              <section style={sx("padding:16px;border-bottom:1px solid #EDEBE4")}>
                <div style={sx(H)}>2. ממ״דים</div>
                {left ? <div data-why style={sx(SMALL + ";line-height:1.5")}>הרכיבים מוצבים לפי המרחק מהקירות, מהדלת ומהחלון. לכן צריך לראות שהסימון יושב עליהם, ולאשר כל ממ״ד.</div> : null}
                {rooms.length ? null : <div style={sx(SMALL)}>לא זוהה ממ״ד. אפשר לתקן את קנה המידה או לסמן ממ״ד ידנית.</div>}
                {rooms.map((r) => (
                  <button key={r.id} data-row={r.id} className="hv-4" onClick={() => focus(r)} style={sx("width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;padding:8px 10px;margin-top:6px;border:1px solid " + (r.id === sel ? '#4C6EF5' : '#DEDCD5') + ";background:#fff;cursor:pointer;font-family:inherit;font-size:12.5px;text-align:start")}>
                    <b>{name(r)}</b>
                    <span dir="ltr" style={sx("color:#6B6A63;flex:1;text-align:start")}>{Math.round(r.w)} × {Math.round(r.d)}</span>
                    <span style={sx("font-weight:500;color:" + STATUS[r.status][1])}>{STATUS[r.status][0]}</span>
                    {r.status === 'pending' && r.id !== sel ? [...remarks(r).filter((c) => !c.look), ...(remarks(r).some((c) => c.look) ? [{ look: true, text: remarks(r).filter((c) => c.look).length === 1 ? 'פרט אחד להשוות לשרטוט' : remarks(r).filter((c) => c.look).length + ' פרטים להשוות לשרטוט' }] : [])]
                      .map((c) => <span key={c.text} data-remark style={sx("flex-basis:100%;font-size:12px;line-height:1.45;color:" + (c.look ? '#6B6A63' : '#B54708'))}>{c.text}</span>) : null}
                  </button>
                ))}
                {missed.length ? (
                  <div style={sx(SMALL + ";margin-top:10px")}>
                    <div>כיתובי ממ״ד בלי חדר שזוהה:</div>
                    {missed.map(([text, n]) => <div key={text}><span>{text}</span>{' '}<b dir="ltr">{'× ' + n}</b></div>)}
                  </div>
                ) : null}
              </section>

              {room ? (
                <section data-edit style={sx("padding:16px")}>
                  <div style={sx(H)}><span>{name(room)}</span></div>
                  {told.filter((c) => !c.look).map((c) => <div key={c.text} style={sx("font-size:12px;color:#B54708;margin-bottom:4px")}>{c.text}</div>)}
                  {looks.length ? (
                    <div data-looks style={sx("background:#FBFAF8;border:1px solid #EDEBE4;padding:10px 12px;margin-bottom:10px;font-size:12.5px;line-height:1.5")}>
                      <b>{looks.length === 1 ? 'פרט אחד להשוות לשרטוט' : looks.length + ' פרטים להשוות לשרטוט'}</b>
                      {looks.map((c) => (
                        <div key={c.text} style={sx("margin-top:8px")}>
                          <div>{c.text}</div>
                          {c.wall || c.opening ? <button data-show={c.wall ? 'wall' : 'opening'} className="hv-5" onClick={() => show(c)} style={sx(BTN + ";height:28px;margin-top:4px")}>הצגה בשרטוט</button> : null}
                        </div>
                      ))}
                      <div style={sx("color:#6B6A63;margin-top:8px")}>אם קיר לא יושב במקום, לוחצים "שינוי גודל הממ״ד". את הדלת והחלון מתקנים למטה.</div>
                    </div>
                  ) : null}
                  {[...why.stop, ...why.warn].map((c) => <div key={c} style={sx("font-size:12px;color:#C2255C;margin-bottom:4px")}>{c}</div>)}
                  {room.status === 'pending' ? (
                    <>
                      <div style={sx("display:flex;gap:8px")}>
                        <button data-ok className="hv-1" disabled={!scaleOk || why.stop.length > 0} onClick={() => decide(room, 'ok')} style={sx(MAIN + (!scaleOk || why.stop.length ? OFF : ''))}>אישור הממ״ד</button>
                        {room.by === 'manual'
                          ? <button className="hv-10" onClick={() => { setSel(null); keep(rooms.filter((r) => r.id !== room.id)); }} style={sx(BTN)}>מחיקת הסימון</button>
                          : <button data-no className="hv-10" onClick={() => decide(room, 'no')} style={sx(BTN)}>זה לא ממ״ד</button>}
                      </div>
                      {scaleOk ? null : <div style={sx(SMALL + ";margin-top:8px")}>לפני אישור ממ״ד צריך לאשר את קנה המידה.</div>}
                    </>
                  ) : <button className="hv-5" onClick={() => decide(room, 'pending')} style={sx(BTN)}>החזרה לבדיקה</button>}
                  {room.status === 'no' ? null : (
                    <>
                      <div data-size style={sx("margin:12px 0" + (resizing ? ";padding:10px 12px;border:1px solid #4C6EF5" : ''))}>
                        <button data-resize aria-pressed={resizing} className={resizing ? 'hv-1' : 'hv-5'} onClick={() => { setMode(''); setEnds([]); setSpot(null); setSizing(resizing ? null : room.id); if (!resizing && small(room)) focus(room); }} style={sx(resizing ? MAIN : BTN)}>{resizing ? 'סיום שינוי הגודל' : 'שינוי גודל הממ״ד'}</button>
                        {resizing ? (
                          <>
                            <div style={sx("font-size:12.5px;line-height:1.5;margin-top:8px")}>גוררים קיר או פינה בשרטוט, או כותבים מידה בס״מ:</div>
                            <div style={sx("display:flex;gap:14px;align-items:center;font-size:12.5px;margin:10px 0")}>
                              <span>רוחב</span><Num label="רוחב" value={room.w} onCommit={(n) => change(moveWall(room, 'E', n - room.w))} />
                              <span>אורך</span><Num label="אורך" value={room.d} onCommit={(n) => change(moveWall(room, 'S', n - room.d))} />
                            </div>
                            <button data-add-corner className="hv-5" onClick={() => { setMode(mode === 'corner' ? '' : 'corner'); setEnds([]); }} title="לחדר שאינו מלבני: פינה נוספת על אחד הקירות" style={sx((mode === 'corner' ? MAIN : BTN) + "")}>הוספת פינה</button>
                          </>
                        ) : null}
                      </div>
                      <div style={sx("font-size:12px;font-weight:600;margin-bottom:6px")}>סוג המרחב <span style={sx("font-weight:400;color:#8C8A82")}>{v.kindFor ? '· לפי השאלון: ' + KINDS[v.kindFor(id)] : ''}</span></div>
                      <div data-kind style={sx("display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px")}>
                        {Object.entries(KINDS).map(([k, n]) => (
                          <label key={k} style={sx("display:flex;gap:6px;align-items:center;font-size:12.5px;cursor:pointer")}>
                            <input type="radio" name={'kind-' + room.id} checked={(room.kind || 'mamad') === k} onChange={() => change({ ...room, kind: k })} />
                            <span>{n}</span>
                          </label>
                        ))}
                      </div>
                      <div style={sx("font-size:12px;font-weight:600;margin-bottom:6px")}>קירות חוץ</div>
                      <div style={sx("display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px")}>
                        {WALLS.map((w) => (
                          <label key={w} style={sx("display:flex;gap:6px;align-items:center;font-size:12.5px;cursor:pointer")}>
                            <input type="checkbox" checked={isOutside(room, w)} onChange={(e) => change(setWall(room, w, { ext: e.target.checked ? [reach(room, w).map(Math.round)] : [] }))} />
                            <span>{WALL_NAME[w]}</span>
                          </label>
                        ))}
                      </div>
                      <div style={sx("font-size:12px;font-weight:600;margin-bottom:6px")}>דלת וחלונות</div>
                      {openings(room).map((o) => (
                        <div key={o.wall + o.i} data-opening={o.type} style={sx("border:1px solid #EDEBE4;padding:8px;margin-bottom:6px")}>
                          <div style={sx("display:flex;gap:6px;margin-bottom:6px")}>
                            <select aria-label="סוג הפתח" value={o.type} onChange={(e) => change(setOpening(room, o, { type: e.target.value }))} style={sx(SELECT)}>{Object.entries(TYPE_NAME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                            <select aria-label="קיר" value={o.wall} onChange={(e) => change(setOpening(room, o, { wall: e.target.value }))} style={sx(SELECT + ";flex:1")}>{WALLS.map((w) => <option key={w} value={w}>{WALL_NAME[w]}</option>)}</select>
                            <button className="hv-10" onClick={() => change(setOpening(room, o, null))} aria-label="מחיקת הפתח" title="מחיקת הפתח" style={sx(BTN + ";height:30px;width:30px;padding:0")}>✕</button>
                          </div>
                          <div style={sx("display:flex;gap:8px;align-items:center;font-size:12px")}>
                            <span>רוחב</span><Num label="רוחב הפתח" value={o.to - o.from} onCommit={(n) => change(setOpening(room, o, { to: o.from + n }))} />
                            <span>{o.wall === 'N' || o.wall === 'S' ? 'מהפינה השמאלית' : 'מהפינה העליונה'}</span><Num label="מרחק מהפינה" value={o.from} onCommit={(n) => change(setOpening(room, o, { from: n, to: n + o.to - o.from }))} />
                          </div>
                        </div>
                      ))}
                      <div style={sx("display:flex;gap:6px;margin-bottom:14px")}>
                        {['door', 'window'].map((k) => <button key={k} data-add={k} className="hv-5" onClick={() => change(addOpening(room, k))} style={sx(BTN)}>{k === 'door' ? 'הוספת דלת' : 'הוספת חלון'}</button>)}
                      </div>
                    </>
                  )}
                </section>
              ) : rooms.length ? <div style={sx(SMALL + ";padding:16px")}>בוחרים ממ״ד ברשימה או על התוכנית.</div> : null}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
