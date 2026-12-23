"""Find the ממ״ד rooms of a DXF plan: inner faces, wall thickness, door, window, window pocket, outside walls.

    python engine/rooms.py <plan.dxf | plan.dxf.gz>     -> JSON, one entry per ממ״ד label

Needs walls drawn as filled areas (HATCH), as on plan B2, and rooms parallel to the axes. A room is either
found whole or reported with the reason it was not: never a guess. Everything is in cm; wall positions run
from the west corner (N, S) or from the north corner (W, E), exactly like ROOMS in src/app/catalog.js.
"""
import gzip
import json
import re
import sys

import ezdxf
import numpy as np

UNIT_CM = {1: 2.54, 4: 0.1, 5: 1.0, 6: 100.0}  # $INSUNITS: inch, mm, cm, m
REACH = 700        # cm around the label
MIN_WALL = 18      # a ממ״ד wall is at least this thick; plaster and block facing are not
OUTSIDE_WALL = 25  # from this thickness the wall is taken as an outside wall
SLOT = 10          # a window-shutter pocket is a slot inside the wall, narrower than this
LABELS = ("מרחב מוגן", "ממ״ד", "ממ\"ד", "ממד")
SKIP = ("לבצע", "תכנית")  # "build the ממ״ד by the approved plan" is a remark, not a room name
OPEN_AIR = ("מסתור", "מרפסת", "גינה", "חצר")


# ---------- reading ----------

def read(path):
    if path.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            return ezdxf.read(fh)
    return ezdxf.readfile(path)


def texts(msp, u):
    """Text lines as (text, x, y, height), y down. Pieces on one baseline are joined."""
    items = []
    for e in msp.query("TEXT MTEXT"):
        t = e.dxf.text if e.dxftype() == "TEXT" else e.plain_text()
        h = (e.dxf.height if e.dxftype() == "TEXT" else e.dxf.char_height) * u
        if t.strip() and abs(e.dxf.get("rotation", 0)) < 1:
            items.append([t, e.dxf.insert.x * u, -e.dxf.insert.y * u, h])
    items.sort(key=lambda i: (round(i[2]), i[1]))
    out = []
    for t, x, y, h in items:
        last = out[-1] if out else None
        if last and abs(y - last[2]) < 1.5 and 0 <= x - last[4] < 8 * h and re.search("[א-ת]", t + last[0]):
            last[0], last[4] = last[0] + t, x
        else:
            out.append([t, x, y, h, x])
    return [tuple(i[:4]) for i in out]


def says(text, words):
    """PDF conversions store Hebrew in visual order, a real DWG in logical order: accept both."""
    return any(w in text or w in text[::-1] for w in words)


def fills(msp, u):
    """Filled areas grouped by (layer, colour): {key: [[ring, ...], ...]}, y down."""
    out = {}
    for e in msp.query("HATCH"):
        rings = [np.array([(v[0] * u, -v[1] * u) for v in p.vertices]) for p in e.paths if hasattr(p, "vertices") and len(p.vertices) > 2]
        if rings:
            out.setdefault((e.dxf.layer, tuple(e.rgb) if e.rgb else e.dxf.color), []).append(rings)
    return out


def raster(shapes, x0, y0, n):
    """1 cm pixels, even-odd fill."""
    m = np.zeros((n, n), bool)
    for rings in shapes:
        pts = np.vstack(rings)
        lo, hi = pts.min(0) - (x0, y0), pts.max(0) - (x0, y0)
        if hi[0] < 0 or hi[1] < 0 or lo[0] > n or lo[1] > n:
            continue
        for row in range(max(0, int(lo[1])), min(n, int(hi[1]) + 1)):
            y, xs = y0 + row + 0.5, []
            for r in rings:
                a, b = r, np.roll(r, -1, 0)
                c = (a[:, 1] <= y) != (b[:, 1] <= y)
                xs += list(a[c, 0] + (y - a[c, 1]) / (b[c, 1] - a[c, 1]) * (b[c, 0] - a[c, 0]))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                m[row, max(0, round(a - x0)):max(0, round(b - x0))] = True
    return m


# ---------- geometry ----------

def runs(v):
    """[start, end) of the True stretches of a 1-D boolean array."""
    d = np.flatnonzero(np.diff(np.concatenate(([0], np.asarray(v, int), [0]))))
    return list(zip(d[::2].tolist(), d[1::2].tolist()))


def first_wall(line):
    """(distance, thickness) of the first real wall along a ray; slots inside it count as wall."""
    rs = runs(line)
    joined = []
    for a, b in rs:
        if joined and a - joined[-1][1] <= SLOT:
            joined[-1][1] = b
        else:
            joined.append([a, b])
    return next(((a, b - a) for a, b in joined if b - a >= MIN_WALL), None)


def view(m, wall, face, lo, hi):
    """The wall seen from the room: rows = positions along it, columns = cm behind its face."""
    if wall == "N":
        return m[:face, lo:hi][::-1].T
    if wall == "S":
        return m[face:, lo:hi].T
    if wall == "W":
        return m[lo:hi, :face][:, ::-1]
    return m[lo:hi, face:]


def box(m, sx, sy):
    """Inner faces {N, S, W, E} around a point, or the reason there are none."""
    f, thick = {"N": sy - 30, "S": sy + 30, "W": sx - 30, "E": sx + 30}, {}
    for turn in range(6):  # each turn looks along the full length the last one found
        old, why = dict(f), ""
        for w in "NSWE":
            start = sy if w in "NS" else sx
            lo, hi = (f["W"], f["E"]) if w in "NS" else (f["N"], f["S"])
            hits = [h for h in map(first_wall, view(m, w, start, lo, hi)) if h]
            hits = [h for h in hits if h[0] < 600]
            if hi - lo < 60 or len(hits) < 0.3 * (hi - lo):
                why = "קיר חסר"  # maybe just a door or a window in front of the label: look again, wider
                continue
            d = np.bincount([h[0] for h in hits]).argmax()
            if sum(abs(h[0] - d) <= 1 for h in hits) < 0.3 * (hi - lo):
                why = "קיר לא רציף"
                continue
            f[w] = start - int(d) if w in "NW" else start + int(d)
            thick[w] = int(np.median([h[1] for h in hits if abs(h[0] - d) <= 1 and h[1] < 60] or [0]))
        if f == old and turn:
            break
    if why:
        return None, why
    if not all(thick.values()):  # a floor or a background fill, not walls
        return None, "לא נמצאו קירות מלאים"
    size = f["E"] - f["W"], f["S"] - f["N"]
    if not all(150 <= s <= 700 for s in size):
        return None, "מידות חדר לא סבירות"
    return (f, thick), ""


def opening_height(words, x, y, width):
    """'70' with '200' right under it, near the opening -> 200."""
    best = None
    for t, tx, ty, h in words:
        if t.strip().isdigit() and abs(int(t) - width) <= 2 and abs(tx - x) < 150 and abs(ty - y) < 150:
            for t2, tx2, ty2, _ in words:
                if t2.strip().isdigit() and 180 <= int(t2) <= 260 and abs(tx2 - tx) < 2 * h and 0 < ty2 - ty < 2.5 * h:
                    d = abs(tx - x) + abs(ty - y)
                    if best is None or d < best[0]:
                        best = (d, int(t2))
    return best and best[1]


def outside(wall, face, lo, hi, thick, every, words, x0, y0):
    """Stretches of the wall with open air behind: a thick wall, or a laundry screen / balcony behind it."""
    if thick >= OUTSIDE_WALL:
        return [[0, hi - lo]]
    behind = view(every, wall, face, lo, hi)[:, thick:thick + 40]
    cross = [(a, b) for a, b in runs(behind.mean(1) > 0.7) if b - a >= 7]  # walls meeting this one from behind
    ends = [0] + [v for ab in cross for v in ab] + [hi - lo]
    out = []
    for a, b in zip(ends[::2], ends[1::2]):
        if b - a < 20:
            continue
        near = []
        for t, x, y, _ in words:
            px, py = x - x0, y - y0
            s, d = (px, face - py if wall == "N" else py - face) if wall in "NS" else (py, face - px if wall == "W" else px - face)
            # the space may continue past the room's corner: its label only has to be on this side of the cross wall
            left, right = (-250 if a == 0 else a), (hi - lo + 250 if b == hi - lo else b)
            if len(re.findall("[א-ת]", t)) > 3 and thick < d < 300 and left <= s - lo <= right:
                near.append((abs(s - lo - (a + b) / 2) + d, t))
        if near and says(min(near)[1], OPEN_AIR):
            out.append([a, next((d for c, d in cross if c == b), b)])
    return out


def room(shapes, words, seed):
    x0, y0, n = round(seed[0]) - REACH, round(seed[1]) - REACH, 2 * REACH
    masks = {k: raster(v, x0, y0, n) for k, v in shapes.items()}
    masks = {k: m for k, m in masks.items() if m.any()}
    why, best = "לא נמצאו קירות מלאים", None
    for k, m in masks.items():
        found, reason = box(m, REACH, REACH)
        if found:
            f, _ = found
            cover = sum(view(m, w, f[w], *((f["W"], f["E"]) if w in "NS" else (f["N"], f["S"])))[:, 2].mean() for w in "NESW")
            if best is None or cover > best[0]:
                best = (cover, k, m, found)
        elif reason != "קיר חסר" or m.sum() > 20000:
            why = reason
    if not best:
        return {"found": False, "why": why}
    _, key, m, (f, thick) = best
    every = np.zeros_like(m)
    for (_, colour), mk in masks.items():
        if not (isinstance(colour, tuple) and min(colour) >= 170):  # white and pale fills are backgrounds and tags
            every |= mk
    walls, doors, windows = {}, 0, 0
    for w in "NESW":
        lo, hi = (f["W"], f["E"]) if w in "NS" else (f["N"], f["S"])
        band = view(m, w, f[w], lo, hi)[:, :thick[w]]
        gaps = runs(band.mean(1) < 0.3)
        slots = [(a, b) for a, b in runs([any(3 <= q - p <= SLOT and p > 0 and q < thick[w] for p, q in runs(~row)) for row in band]) if b - a >= 40]
        item = {"thick": thick[w], "ext": outside(w, f[w], lo, hi, thick[w], every, words, x0, y0), "openings": [], "holes": []}
        for a, b in gaps:
            if b - a < 50:
                item["holes"].append([a, b])  # a passage the architect already drew (Omer, cables)
                continue
            pocket = next(((p, q) for p, q in slots if abs(q - a) <= 5 or abs(p - b) <= 5), None)
            kind = "window" if pocket or thick[w] >= OUTSIDE_WALL else "door"
            mid = lo + (a + b) / 2
            cx, cy = (mid, f[w]) if w in "NS" else (f[w], mid)
            item["openings"].append({"type": kind, "from": a, "to": b, "top": opening_height(words, cx + x0, cy + y0, b - a)})
            if pocket:
                item["openings"].append({"type": "pocket", "from": pocket[0], "to": pocket[1], "top": None})
            doors, windows = doors + (kind == "door"), windows + (kind == "window")
        walls[w] = item
    w, d = f["E"] - f["W"], f["S"] - f["N"]
    notes = [] if doors == 1 and windows == 1 else [f"דלתות: {doors}, חלונות: {windows}"]
    return {"found": True, "x": f["W"] + x0, "y": f["N"] + y0, "w": w, "d": d, "wall_fill": [str(v) for v in key], "walls": walls, "check": notes}


def rooms(doc):
    u = UNIT_CM.get(doc.header.get("$INSUNITS", 5), 1.0)
    msp = doc.modelspace()
    words, shapes, out = texts(msp, u), fills(msp, u), []
    for t, x, y, h in words:
        if not says(t, LABELS) or says(t, SKIP):
            continue
        r = {"label": [round(x), round(y)], **room(shapes, words, (x, y))}
        if not any(o["found"] and r["found"] and abs(o["x"] - r["x"]) + abs(o["y"] - r["y"]) < 10 for o in out):
            out.append(r)
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(rooms(read(sys.argv[1])), ensure_ascii=False, indent=1))
