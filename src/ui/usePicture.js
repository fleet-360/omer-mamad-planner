import { useEffect, useState } from 'react';

const seen = new Set(); // pictures already shown once: coming back to them needs no pause

/** The plan first, and only then what is marked on it. -> 0 the picture is on its way, 1 the plan is on the screen, 2 the marks too.
 * `decode` and not onLoad: a big plan is painted a moment after it has loaded. */
export function usePicture(src) {
  const [at, setAt] = useState({ src: '', step: 0 });
  useEffect(() => {
    if (!src) return undefined;
    let live = true, timer = 0;
    const set = (step) => { if (live) setAt({ src, step }); };
    const img = new Image();
    img.src = src;
    img.decode().then(() => {
      if (!live) return;
      if (seen.has(src)) { set(2); return; }
      seen.add(src);
      set(1);
      timer = setTimeout(() => set(2), 1500);
    }, () => set(2)); // no picture: the marks are still of use
    return () => { live = false; clearTimeout(timer); };
  }, [src]);
  return !src ? 2 : at.src === src ? at.step : 0;
}
