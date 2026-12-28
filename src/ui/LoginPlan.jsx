// The drawing on the login page: a generic ממ״ד and the rooms around it, drawn here with made-up measures. It is not taken
// from any architect's plan (the page is public). The Omer and the passages are not placed by hand: rules.js finds the
// places on this room, and symbols.js draws the marks, as on the drawing screen.
import { recolor } from '../app/theme.js';
import { meta } from '../app/catalog.js';
import { check, propose, proposeOmer } from '../app/rules.js';
import { NOTE, path, symbol } from '../app/symbols.js';
import { sx } from './dom.jsx';

const VIEW = { x: 0, y: 0, w: 916, h: 460 }; // cm
const X = 400, Y = 102, W = 340, D = 270; // the room, concrete face to concrete face
const plain = (thick, more) => ({ thick, ext: [], openings: [], holes: [], behind: [], ...more });
const room = {
  x0: X, y0: Y, k: 1, w: W, d: D, area: W * D / 1e4, kind: 'mamad',
  walls: {
    N: plain(30, { ext: [[0, W]] }),
    E: plain(30, { ext: [[0, D]], openings: [{ type: 'window', from: 85, to: 185, top: null }] }),
    S: plain(20, { openings: [{ type: 'door', from: 235, to: 305, top: 200 }], behind: [[150, 160]] }),
    W: plain(20, { behind: [[140, 150]] }),
  },
};

const omer = { ...proposeOmer(room, { count: 1 })[0], t: 'omer' };
const els = [omer, ...propose(room, { fixed: [omer] }).placed];
const clean = check(room, els).every(c => c.level === 1);
// where each name stands: past the wall for a passage, inside the room for the Omer
const OUT = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
// (a pipe is shown without its air arrow: the sleeve and the axis are enough at this size)
const marks = els.map((el, i) => {
  const sym = symbol(room, el), [ox, oy] = OUT[sym.wall], far = el.t === 'omer' ? -(ox ? 85 : 48) : room.walls[sym.wall].thick + (ox ? 66 : 32);
  return { t: el.t, color: meta(el.t).color, shapes: el.t === 'vent_in' || el.t === 'vent_out' ? sym.shapes.slice(0, 2) : sym.shapes, x: sym.x + ox * far - (el.t === 'cable' ? 34 : 0), y: sym.y + oy * far, delay: 0.7 + i * 0.6 };
});
const DONE = 0.7 + marks.length * 0.6 + 0.2;

const at = (x, y) => `left:${((x - VIEW.x) / VIEW.w * 100).toFixed(2)}%;top:${((y - VIEW.y) / VIEW.h * 100).toFixed(2)}%`;
const show = delay => `animation:fadeIn .45s ease-out ${delay.toFixed(1)}s both`;

/** The plan itself: concrete around the ממ״ד, thin partitions and light furniture in the rooms next to it. */
function Plan() {
  const concrete = recolor('#4A4943'), wall = recolor('#A8A69C'), thin = recolor('#C9C6BC'), text = recolor('#6B6A63');
  const R = X + W, B = Y + D;
  return (
    <g>
      {/* rooms next to it: a bedroom on the left, a bathroom and a corridor below */}
      <g fill="none" stroke={thin} strokeWidth="1.4">
        <rect x="70" y="96" width="150" height="112" rx="4" /><rect x="76" y="102" width="36" height="46" rx="5" /><rect x="76" y="156" width="36" height="46" rx="5" /><path d="M128 96V208" />
        <rect x="70" y="284" width="52" height="118" rx="3" /><rect x="138" y="352" width="104" height="50" rx="3" />
        <path d="M400 402H552M430 392V460M470 392V460M510 392V460M400 432H552" strokeWidth=".9" />
        <rect x="412" y="404" width="42" height="34" rx="8" />
      </g>
      <g fill={wall}>
        <path d="M0 72H380V84H0Z" /><path d={`M0 ${Y + 140}H140V${Y + 150}H0Z M220 ${Y + 140}H380V${Y + 150}H220Z`} />
        <path d={`M${X + 150} ${B + 20}H${X + 160}V460H${X + 150}Z`} />
        <path d={`M${R} ${B + 20}H${R + 30}V460H${R}Z`} />
      </g>
      <g fill="none" stroke={thin} strokeWidth="1.4"><path d={`M220 ${Y + 145}V${Y + 225}A80 80 0 0 1 140 ${Y + 145}`} /></g>

      {/* the ממ״ד: concrete all around, with its window and its door */}
      <path fillRule="evenodd" fill={concrete} d={`M${X - 20} ${Y - 30}H${R + 30}V${B + 20}H${X - 20}ZM${X} ${Y}V${B}H${R}V${Y}Z`} />
      <rect x={X} y={Y} width={W} height={D} fill="#fff" />
      <rect x={R - 1} y={Y + 85} width="32" height="100" fill="#fff" />
      <g fill="none" stroke={concrete} strokeWidth="1.8">
        <rect x={R} y={Y + 85} width="30" height="100" /><path d={`M${R + 11} ${Y + 85}V${Y + 185}M${R + 19} ${Y + 85}V${Y + 185}`} />
      </g>
      <rect x={X + 235} y={B - 1} width="70" height="22" fill="#fff" />
      <g fill="none" stroke={concrete} strokeWidth="1.8">
        <path d={`M${X + 235} ${B}V${B + 20}M${X + 305} ${B}V${B + 20}M${X + 305} ${B + 20}V${B + 78}`} /><path d={`M${X + 305} ${B + 78}A64 64 0 0 1 ${X + 235} ${B + 20}`} strokeWidth="1" strokeDasharray="5 4" />
      </g>
      <g fill="none" stroke={thin} strokeWidth="1.4">
        <rect x={R - 128} y={Y + 8} width="120" height="62" rx="3" /><circle cx={R - 68} cy={Y + 92} r="17" />
      </g>
      <text x={X + 232} y={Y + 188} textAnchor="middle" fontSize="17" fontWeight="600" fill={text}>ממ״ד לדוגמה</text>
      <text x={X + 232} y={Y + 208} textAnchor="middle" fontSize="13" fill={text} direction="ltr">{W} × {D}</text>
    </g>
  );
}

export default function LoginPlan() {
  return (
    <div data-login-plan style={sx(`position:relative;width:100%;max-width:calc(56vh * ${VIEW.w / VIEW.h});aspect-ratio:${VIEW.w}/${VIEW.h};background:#fff;border:1px solid #DEDCD5;overflow:hidden`)}>
      <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} style={{ display: 'block', width: '100%', height: '100%' }} aria-hidden="true">
        <Plan />
        <rect x={X} y={Y} width={W} height={D} fill={recolor('#4C6EF5')} fillOpacity=".05" stroke={recolor('#4C6EF5')} strokeWidth="3" style={sx(show(0.2))} />
        {marks.map(m => (
          <g key={m.t} style={sx(show(m.delay))}>
            {m.shapes.map((s, i) => (
              <path key={i} d={path(s.pts, s.kind === 'poly')} stroke={m.color} strokeWidth={s.axis ? 2 : 2.4}
                fill={s.kind !== 'poly' ? 'none' : s.fill === true ? m.color : '#fff'} strokeLinejoin="round" />
            ))}
          </g>
        ))}
      </svg>
      {marks.map(m => (
        <div key={m.t} data-login-mark={m.t} style={sx(`position:absolute;${at(m.x, m.y)};transform:translate(-50%,-50%)`)}>
          <div style={sx(`background:#fff;border:1.5px solid ${m.color};color:${m.color};border-radius:999px;padding:3px 11px;font-size:12px;font-weight:600;white-space:nowrap;${show(m.delay)}`)}>{NOTE[m.t]}</div>
        </div>
      ))}
      {clean ? (
        <div data-login-mark="done" style={sx(`position:absolute;top:14px;right:14px;display:flex;align-items:center;gap:7px;background:#4C6EF5;color:#fff;border-radius:999px;padding:6px 14px;font-size:12.5px;font-weight:600;${show(DONE)}`)}>
          <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7.5 5.5 11 12 3.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>נבדק מול הכללים</span>
        </div>
      ) : null}
      <div style={sx('position:absolute;bottom:10px;left:14px;font-size:11px;color:#6B6A63')}>שרטוט להמחשה</div>
    </div>
  );
}
