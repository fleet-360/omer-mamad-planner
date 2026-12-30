const arrow = (d) => <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ flex: 'none' }}><path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>;
/** "Next" points left in Hebrew and stands to the left of its word, "previous" the other way (inline SVG: the browser never mirrors it). */
export const NEXT = arrow('M8 2L4 6l4 4');
export const PREV = arrow('M4 2l4 4-4 4');
