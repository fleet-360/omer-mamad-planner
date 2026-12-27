// Who set the rule behind a warning, as small tags before it: פיקוד העורף, תקנות ההתגוננות, אורנים, מוצרים מאושרים.

import { sx } from './dom.jsx';

const COLOR = { 'פיקוד העורף': '#C2410C', 'תקנות ההתגוננות': '#5F3DC4', 'אורנים · התקן עומר': '#2B8A3E', 'מוצרים מאושרים': '#495057' };

export default function Tags({ tags, size = 10.5 }) {
  if (!tags || !tags.length) return null;
  return (
    <span data-tags style={sx('display:inline-flex;gap:4px;flex-wrap:wrap;vertical-align:middle;margin-inline-end:6px')}>
      {tags.map(t => {
        const c = COLOR[t] || '#495057';
        return (
          <span key={t} data-tag={t} style={sx(`font-size:${size}px;font-weight:600;line-height:1.55;padding:0 6px;border-radius:9px;white-space:nowrap;color:${c};background:${c}14;border:1px solid ${c}40`)}>
            {t}
          </span>
        );
      })}
    </span>
  );
}
