"""Oren Skurnik's own Omer positions, measured on the ממ״ד walls rooms.py finds.

    python engine/omer_truth.py <out.json> <plan.dxf[=scale]> ...

The plans must be DXF files made by pdf2dwg.py with his marks on (OMER-AXIS = the line he draws through the wall
at the pipe's centre). Client plans stay out of the repo. Compare with: node engine/omer_compare.mjs <out.json>
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

import rooms as R


def axes(doc, u):
    for e in doc.modelspace().query("LINE LWPOLYLINE"):
        if e.dxf.layer == "OMER-AXIS":
            v = [e.dxf.start, e.dxf.end] if e.dxftype() == "LINE" else e.get_points()
            a = np.array([(p[0] * u, -p[1] * u) for p in v])
            size = np.ptp(a, 0)
            if min(size) < 0.15 * max(size):  # straight through the wall, not a leader line
                yield a


def crossing(room, a):
    """(wall, s, how far inside the axis' centre is) if the axis crosses a wall of this room, else None."""
    (x0, y0), (x1, y1) = a.min(0) - (room["x"], room["y"]), a.max(0) - (room["x"], room["y"])
    upright = y1 - y0 > x1 - x0
    s, lo, hi = ((x0 + x1) / 2, y0, y1) if upright else ((y0 + y1) / 2, x0, x1)
    size, depth = (room["w"], room["d"]) if upright else (room["d"], room["w"])
    if not 0 <= s <= size:
        return None
    for wall, face in zip("NS" if upright else "WE", (0, depth)):
        if lo - 5 <= face <= hi + 5:
            return wall, float(s)
    return None


def plan(job):
    path, scale = job
    doc = R.read(path)
    u = R.UNIT_CM.get(doc.header.get("$INSUNITS", 5), 1.0) * scale
    found = [r for r in R.rooms(doc, scale) if r["found"]]
    out, lost = [], 0
    for a in axes(doc, u):
        hits = [(r, c) for r in found for c in [crossing(r, a)] if c]
        lost += not hits
        for r, (wall, s) in hits[:1]:
            out.append({"plan": Path(path).stem, "room": {k: r[k] for k in ("w", "d", "walls")}, "wall": wall, "s": round(s)})
    return out, lost


def main(out, args):
    jobs = [(p, float(s or 1)) for p, _, s in (a.partition("=") for a in args)]
    with ProcessPoolExecutor(5) as ex:
        res = list(ex.map(plan, jobs))
    rows = [r for got, _ in res for r in got]
    Path(out).write_text(json.dumps(rows, ensure_ascii=False, default=int), encoding="utf-8")
    print(f"{len(rows)} axes on ממ״ד walls, {sum(n for _, n in res)} not on any found room")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(sys.argv[1], sys.argv[2:])
