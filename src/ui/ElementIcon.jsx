// The element as it is drawn on the plan (src/app/symbols.js), small: a piece of wall seen from above with the
// sleeve across it, or the Omer unit on its inner face. Used wherever the system used to show a numbered dot:
// the palette, the hover card, the review legend.
import { recolor } from '../app/theme.js';

const INK = '#1A1A17';

/** t: element type (catalog.js). size in px. `detail`: the larger drawing of the hover card, with the wall hatched. */
export default function ElementIcon({ t, color = INK, size = 26, detail = false }) {
  const c = recolor(color), sw = detail ? 1.4 : 1.6;
  const wall = (
    <g>
      <rect x="0" y="4" width="40" height="11" fill={detail ? '#fff' : '#F1EFEA'} stroke={INK} strokeWidth={sw * 0.8} />
      {detail ? [4, 10, 16, 22, 28, 34].map(x => <line key={x} x1={x} y1="15" x2={x + 6} y2="4" stroke="#C9C6BC" strokeWidth="0.6" />) : null}
    </g>
  );
  const sleeve = (x, w = 5) => (
    <g key={x}>
      <rect x={x - w / 2} y="2.5" width={w} height="14" fill="#fff" stroke={c} strokeWidth={sw} />
      <line x1={x} y1="0.5" x2={x} y2="18.5" stroke={c} strokeWidth={sw * 0.8} />
    </g>
  );
  const arrow = (x, into) => (into
    ? <path d={`M${x} 21 L${x} 31 M${x - 3} 27.5 L${x} 31 L${x + 3} 27.5`} fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" />
    : <path d={`M${x} 31 L${x} 21 M${x - 3} 24.5 L${x} 21 L${x + 3} 24.5`} fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" />);
  let body;
  if (t === 'vent_in' || t === 'vent_out') body = <>{wall}{sleeve(20)}{arrow(20, t === 'vent_in')}</>;
  else if (t === 'ac8') body = <>{wall}{sleeve(13, 7)}{sleeve(27, 7)}</>;
  else if (t === 'acpass') body = <>{wall}{sleeve(20, 7)}<circle cx="20" cy="26" r="4.5" fill="none" stroke={c} strokeWidth={sw * 0.8} /></>;
  else if (t === 'cable') body = <>{wall}{sleeve(20, 7)}<path d="M14 25 Q20 19 26 25 T38 25" fill="none" stroke={c} strokeWidth={sw * 0.8} /></>;
  else if (t === 'omer') body = <>{wall}<rect x="6" y="15" width="28" height="6" fill={c} stroke={INK} strokeWidth={sw * 0.6} />{sleeve(9)}</>;
  else if (t === 'sprinkler') body = <><circle cx="20" cy="18" r="11" fill="none" stroke={c} strokeWidth={sw} strokeDasharray="3 2" /><path d="M15 18 H25 M20 13 V23" stroke={c} strokeWidth={sw * 0.8} /></>;
  else body = <circle cx="20" cy="18" r="9" fill={c} />;
  return (
    <svg viewBox="0 0 40 34" width={size} height={size * 34 / 40} style={{ flex: 'none', display: 'block' }} aria-hidden="true">
      {body}
    </svg>
  );
}
