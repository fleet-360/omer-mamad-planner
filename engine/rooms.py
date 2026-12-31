"""Find the ממ״ד rooms of a DXF plan: inner faces, wall thickness, door, window, window pocket, outside walls.

    python engine/rooms.py <plan.dxf | plan.dxf.gz> [--scale 2]     -> JSON, one entry per ממ״ד label

Walls may be filled areas (HATCH), as on plan B2, or drawn line by line as 45 degree hatching, as in most plans
that went through a PDF. Walls and labels inside blocks count too; layers that are off or frozen do not.
Most walls must be parallel to the axes. A room is found by its label; when no label leads
to one (text turned into lines, a label outside the room) the sheet is searched for the shape of a ממ״ד: thick
walls all round, one door, one window. Those come back with "by": "shape" and have to be confirmed by a person.
A room is either found whole or reported with the reason it was not: never a guess. If the sheet only makes
sense at another scale, that scale is suggested, not applied: run again with --scale. x, y, w and d are the outer
rectangle; a room of another shape also has "shape", the corners of its inner faces in cm from (x, y), clockwise
(walls.py), or "notch" when all it lacks is one square corner (an L). Where the architect's own dimensions span the
room they are compared with what was found ("dims"). Everything is in cm; wall
positions run from the west corner (N, S) or from the north corner (W, E), like ROOMS in src/app/catalog.js.
"""
import gzip
import json
import re
import sys
from collections import defaultdict

import ezdxf
import ezdxf.path
import numpy as np
import walls as outer
from ezdxf.lldxf.encoding import decode_dxf_unicode

UNIT_CM = {1: 2.54, 4: 0.1, 5: 1.0, 6: 100.0}  # $INSUNITS: inch, mm, cm, m
REACH = 700        # cm around the label
MIN_WALL = 18      # a ממ״ד wall is at least this thick; plaster and block facing are not
OUTSIDE_WALL = 25  # from this thickness the wall is taken as an outside wall
SLOT = 10          # a window-shutter pocket is a slot inside the wall, narrower than this
LINED_WALL = 52    # the thickest wall read from its lines, without a fill
USUAL_WALL = 20    # an inner wall whose other face is not drawn
CUT_WALL = 9       # one wall may be this thin when the sheet cuts through it
SHEET = 30_000_000  # cm2: a bigger sheet is only searched around its labels
SCALES = (0.4, 0.5, 2, 2.5)  # tried when nothing fits, only to suggest one
LABELS = re.compile("""מרחב מוגן|ממ[\\s]*["״'׳]{1,2}[\\s]*[דמק](?![א-ת])|(?<![א-ת])ממ[דמק](?![א-ת])""")
SHARED = re.compile("""(?<![א-ת])ממ[\\s]*["״'׳]{0,2}[\\s]*[מק](?![א-ת])""")  # a shelter of several flats or a floor
SKIP = ("לבצע", "תכנית", "קירות", "עבור")  # "build the ממ״ד by the approved plan" is a remark, not a room name
OPEN_AIR = ("מסתור", "מרפסת", "גינה", "חצר")
WET = ("רחצה", "אמבט", "מקלחת", "שירות", "שרות", "כביסה", "נוחיות")
ROOM = (*WET, *OPEN_AIR, "מגורים", "סלון", "מטבח", "אוכל", "שינה", "הורים", "ילדים", "ארונות", "לובי", "מבוא", "מדרגות", "מעלית", "מוגן")
# Old AutoCAD fonts draw Hebrew but store the key that types it: ממ״ד is saved as nn"s
KEYS = str.maketrans("tcdsvuzjyhlfkonibxg;p.mera,w", "אבגדהוזחטיךכלםמןנסעףפץצקרשת'")


# ---------- reading ----------

def read(path):
    if path.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            return ezdxf.read(fh)
    return ezdxf.readfile(path)


def flatten(doc):
    """{type: [entity]} of the model space with every block opened, without layers that are off or frozen."""
    out, hidden = defaultdict(list), {la.dxf.name.lower() for la in doc.layers if la.is_off() or la.is_frozen()} - {"plan-read"}

    def add(e, layer, depth):
        if e.dxf.layer == "0" and layer:  # inside a block, layer 0 means the layer of the block itself
            e.dxf.layer = layer
        if e.dxf.layer.lower() in hidden:
            return
        if e.dxftype() != "INSERT":
            out[e.dxftype()].append(e)
        elif depth < 6:
            for part in [*e.attribs, *e.virtual_entities()]:
                add(part, e.dxf.layer, depth + 1)

    for e in doc.modelspace():
        add(e, None, 0)
    return out


def texts(parts, u):
    """Text lines as (text, x, y, height), y down. Pieces on one baseline are joined."""
    items, turned = [], []
    for e in parts["TEXT"] + parts["ATTRIB"] + parts["MTEXT"]:
        t = decode_dxf_unicode(e.plain_text() if e.dxftype() == "MTEXT" else e.dxf.text)  # older files hold Hebrew as \U+05DE
        h = (e.dxf.char_height if e.dxftype() == "MTEXT" else e.dxf.height) * u
        if t.strip():
            at = e.dxf.insert if e.dxftype() == "MTEXT" else e.ocs().to_wcs(e.dxf.insert)
            straight = abs((e.dxf.get("rotation", 0) + 180) % 360 - 180) < 1
            (items if straight else turned).append([t, at.x * u, -at.y * u, h])
    latin = [i for i in items + turned if re.search("[a-z]", i[0]) and not re.search("[א-ת]", i[0])]
    if any(LABELS.search(i[0].translate(KEYS)) for i in latin):  # this drawing was typed in an old font
        for i in latin:
            i[0] = i[0].translate(KEYS)
    items.sort(key=lambda i: (round(i[2]), i[1]))
    out = []
    for t, x, y, h in items:
        last = out[-1] if out else None
        if last and abs(y - last[2]) < 1.5 and 0 <= x - last[4] < 8 * h and re.search("[א-ת]", t + last[0]):
            last[0], last[4] = last[0] + t, x
        else:
            out.append([t, x, y, h, x])
    return [tuple(i[:4]) for i in out] + [tuple(i) for i in turned if labelled(i[0])]  # a label may stand sideways


def says(text, words):
    """PDF conversions store Hebrew in visual order, a real DWG in logical order: accept both."""
    return any(w in text or w in text[::-1] for w in words)


def labelled(text):
    return bool(LABELS.search(text) or LABELS.search(text[::-1]))


def hatching(parts, u):
    """45 degree hatching drawn line by line: {(colour, angle): array of x, y, dx, dy, length}, y down."""
    out = defaultdict(list)
    for e in parts["LWPOLYLINE"] + parts["LINE"]:
        if e.dxf.layer.startswith("OMER"):  # marks, not the plan
            continue
        if e.dxftype() == "LINE":
            v = [e.dxf.start, e.dxf.end]
        elif len(e) == 2:
            v = list(e.vertices_in_wcs())
        else:
            continue
        x, y, dx, dy = v[0][0] * u, -v[0][1] * u, (v[1][0] - v[0][0]) * u, (v[0][1] - v[1][1]) * u
        long, angle = np.hypot(dx, dy), np.degrees(np.arctan2(dy, dx)) % 180
        for a in (45, 135):
            if 5 <= long <= 400 and abs(angle - a) <= 4:
                out["קווקוו", str(tuple(e.rgb) if e.rgb else e.dxf.color), a].append((x, y, dx, dy, long))
    # rounded: a line lying exactly on a whole cm must not change pixel with the last digit a converter wrote
    return {k: np.array(v).round(6) for k, v in out.items() if len(v) >= 40}


def contours(parts, u, pen):
    """Level and upright lines by layer and colour, once for every pen: that pen and all the thicker ones.
    {key: [(x1, y1, x2, y2)]}, y down. A room whose walls have no fill is a box of such lines, in the thickest pens."""
    out = defaultdict(list)
    for e in parts["LINE"] + parts["LWPOLYLINE"]:
        if e.dxf.layer.startswith("OMER"):
            continue
        if e.dxftype() == "LINE":
            p = [e.dxf.start, e.dxf.end]
        else:
            p = list(e.vertices_in_wcs())
            p += p[:1] if e.closed else []
        s = [(a[0] * u, -a[1] * u, b[0] * u, -b[1] * u) for a, b in zip(p, p[1:])]
        s = [v for v in s if min(abs(v[2] - v[0]), abs(v[3] - v[1])) < 0.5 and max(abs(v[2] - v[0]), abs(v[3] - v[1])) >= 5]
        if s:
            key = "קו", f"{e.dxf.layer} {tuple(e.rgb) if e.rgb else e.dxf.color}", pen.get(e.dxf.handle, e.dxf.get("lineweight", 0))
            out[key] += s
    for (layer, colour), v in fills(parts, u).items():  # a plotter may save a thick line as a thin filled bar
        for rings in v:
            lo, hi = rings[0].min(0), rings[0].max(0)
            thin, long = sorted(hi - lo)
            if len(rings) == 1 and thin <= 4 and long >= 30 and not pale((layer, colour)):
                mid, flat = (lo + hi) / 2, hi[0] - lo[0] > hi[1] - lo[1]
                out["קו", f"{layer} {colour}", 0].append((lo[0], mid[1], hi[0], mid[1]) if flat else (mid[0], lo[1], mid[0], hi[1]))
    one = {k: np.array(v, float).round(6) for k, v in out.items()}
    return {k: np.vstack([v for q, v in one.items() if q[1] == k[1] and q[2] >= k[2]]) for k in one}


def outline(e, u):
    """The rings of a filled area. Its boundary is a list of points, or edges (lines, arcs) in most original DWG files."""
    if all(hasattr(p, "vertices") for p in e.paths) and e.dxf.extrusion.z > 0:
        rings = [p.vertices for p in e.paths]
    else:
        try:
            rings = [[(q.x, q.y) for q in p.flattening(1 / u)] for p in ezdxf.path.from_hatch(e)]
        except (ValueError, TypeError, ezdxf.DXFError):  # a broken boundary: no area to read
            return []
    return [np.array([(v[0] * u, -v[1] * u) for v in ring]) for ring in rings if len(ring) > 2]


def fills(parts, u):
    """Filled areas grouped by (layer, colour): {key: [[ring, ...], ...]}, y down."""
    out = {}
    for e in parts["HATCH"]:
        if e.dxf.layer.startswith("OMER"):
            continue
        rings = outline(e, u)
        if rings:
            out.setdefault((e.dxf.layer, tuple(e.rgb) if e.rgb else e.dxf.color), []).append(rings)
    return out


def spans(parts, u):
    """The architect's own straight dimensions: (along x?, from, to, where across), y down."""
    out = []
    for e in parts["DIMENSION"]:
        if e.dimtype not in (0, 1) or not e.dxf.hasattr("defpoint2") or not e.dxf.hasattr("defpoint3"):
            continue
        a, b = e.dxf.defpoint2, e.dxf.defpoint3
        turn = e.dxf.get("angle", 0) % 180 if e.dimtype == 0 else np.degrees(np.arctan2(b.y - a.y, b.x - a.x)) % 180
        if min(turn, 180 - turn) < 1:
            out.append((True, *sorted((a.x * u, b.x * u)), (-a.y * u, -b.y * u)))
        elif abs(turn - 90) < 1:
            out.append((False, *sorted((-a.y * u, -b.y * u)), (a.x * u, b.x * u)))
    return out


def raster(shapes, x0, y0, w, h):
    """1 cm pixels, even-odd fill."""
    m = np.zeros((h, w), bool)
    for rings in shapes:
        pts = np.vstack(rings)
        lo, hi = pts.min(0) - (x0, y0), pts.max(0) - (x0, y0)
        if hi[0] < 0 or hi[1] < 0 or lo[0] > w or lo[1] > h:
            continue
        a, b = pts, np.vstack([np.roll(r, -1, 0) for r in rings])
        up = a[:, 1] != b[:, 1]  # a level edge never crosses a row's middle
        a, b = a[up], b[up]
        rows = np.arange(max(0, int(lo[1])), min(h, int(hi[1]) + 1))
        for part in np.array_split(rows, len(rows) * len(a) // 2_000_000 + 1):  # all crossings at once, in bounded memory
            y = (y0 + part + 0.5)[:, None]
            r, e = np.nonzero((a[:, 1] <= y) != (b[:, 1] <= y))
            x = a[e, 0] + (y[r, 0] - a[e, 1]) / (b[e, 1] - a[e, 1]) * (b[e, 0] - a[e, 0])
            order = np.lexsort((x, r))
            r, x = part[r[order]], np.maximum(0, np.round(x[order] - x0)).astype(int).tolist()
            for row, p, q in zip(r[::2].tolist(), x[::2], x[1::2]):
                m[row, p:q] = True
    return m


def close(m, k, axis):
    """Fill gaps of up to k pixels along an axis."""
    a = m if axis else m.T
    h, w = a.shape
    p = np.flatnonzero(a.ravel())
    d = np.diff(p)
    ok = (d > 1) & (d <= k + 1) & (p[1:] // w == p[:-1] // w)
    s = np.zeros(h * w + 1, np.int8)
    s[p[:-1][ok]] += 1
    s[p[1:][ok]] -= 1
    out = (np.cumsum(s[:-1], dtype=np.int8) > 0).reshape(h, w) | a
    return out if axis else out.T


def keep(m, k, axis):
    """Drop runs shorter than k pixels along an axis."""
    a = m if axis else m.T
    h, w = a.shape
    d = np.diff(np.pad(a.astype(np.int8), ((0, 0), (1, 1))), axis=1).ravel()
    s, e = np.flatnonzero(d == 1), np.flatnonzero(d == -1)
    ok = e - s >= k
    c = np.zeros(d.size, np.int8)
    c[s[ok]] += 1
    c[e[ok]] -= 1
    out = (np.cumsum(c, dtype=np.int8) > 0).reshape(h, w + 1)[:, :w]
    return out if axis else out.T


def solid(lines, x0, y0, w, h):
    """Hatching as the filled area it stands for: lines closed over their own spacing, stray ones dropped."""
    m = np.zeros((h, w), bool)
    a, b = lines[:, :2] - (x0, y0), lines[:, :2] + lines[:, 2:4] - (x0, y0)
    lines = lines[(np.maximum(a, b) > 0).all(1) & (np.minimum(a, b) < (w, h)).all(1)]
    lines = lines[np.argsort(lines[:, 4])]
    for i in range(0, len(lines), 500):
        q = lines[i:i + 500]
        t = np.linspace(0, 1, int(q[-1, 4] / 0.5) + 2)[None]
        x = np.floor(q[:, :1] + q[:, 2:3] * t - x0).astype(int).ravel()
        y = np.floor(q[:, 1:2] + q[:, 3:4] * t - y0).astype(int).ravel()
        ok = (x >= 0) & (y >= 0) & (x < w) & (y < h)
        m[y[ok], x[ok]] = True
    d = np.concatenate([np.diff(np.flatnonzero(v.ravel())) for v in (m, m.T)])
    d = d[(d > 2) & (d < 26)]
    if not len(d):
        return np.zeros_like(m)
    k = int(np.bincount(d).argmax()) + 2
    m = close(m, k, 0) | close(m, k, 1)
    return keep(m, 9, 0) & keep(m, 9, 1)


def ahead(m, axis, back):
    """For every pixel, how far the next True is along the axis (32000 = none)."""
    a = m if axis else m.T
    a = a[:, ::-1] if back else a
    i = np.arange(a.shape[1], dtype=np.int32)
    o = np.minimum.accumulate(np.where(a, i, 10 ** 6)[:, ::-1], 1)[:, ::-1] - i
    o = np.minimum(o, 32000).astype(np.int16)
    o = o[:, ::-1] if back else o
    return o if axis else o.T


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
    return next(((a, b - a) for a, b in joined if b - a >= CUT_WALL), None)


def view(m, wall, face, lo, hi):
    """The wall seen from the room: rows = positions along it, columns = cm behind its face."""
    if wall == "N":
        return m[:face, lo:hi][::-1].T
    if wall == "S":
        return m[face:, lo:hi].T
    if wall == "W":
        return m[lo:hi, :face][:, ::-1]
    return m[lo:hi, face:]


def rays(m, thin):
    """Distance to the first wall of at least `thin` cm, looking N, S, W and E; slots inside a wall count as wall."""
    v, h = keep(close(m, SLOT, 0), thin, 0), keep(close(m, SLOT, 1), thin, 1)
    return {"N": ahead(v, 0, True), "S": ahead(v, 0, False), "W": ahead(h, 1, True), "E": ahead(h, 1, False)}


def box(m, look, sx, sy):
    """Inner faces {N, S, W, E} around a point and the wall thickness, or the reason there are none."""
    f = {"N": sy - 30, "S": sy + 30, "W": sx - 30, "E": sx + 30}
    for turn in range(6):  # each turn looks along the full length the last one found
        old, why = dict(f), ""
        for w in "NSWE":
            d = look[w][sy, max(0, f["W"]):f["E"]] if w in "NS" else look[w][max(0, f["N"]):f["S"], sx]
            near = d[d < 600]
            if len(d) < 60 or len(near) < 0.3 * len(d):
                why = "קיר חסר"  # maybe just a door or a window in front of the label: look again, wider
                continue
            at = int(np.bincount(near).argmax())
            if (abs(near - at) <= 1).sum() < 0.3 * len(d):
                why = "קיר לא רציף"
                continue
            f[w] = {"N": sy - at + 1, "S": sy + at, "W": sx - at + 1, "E": sx + at}[w]
        if f == old and turn:
            break
    if why:
        return None, why
    if not all(150 <= s <= 700 for s in (f["E"] - f["W"], f["S"] - f["N"])):
        return None, "מידות חדר לא סבירות"
    thick = {}
    for w in "NSWE":
        hits = [h for h in map(first_wall, view(m, w, f[w], *span(f, w))[:, :90]) if h and h[0] <= 2 and h[1] < 60]
        thick[w] = int(np.median([h[1] for h in hits] or [0]))
    if not all(thick.values()) or sorted(thick.values())[1] < MIN_WALL:  # a floor or a background fill, not walls
        return None, "לא נמצאו קירות מלאים"
    return (f, thick), ""


def upright(m, wall, b, sx, sy, at):
    """The plan with that wall turned straight: every row (or column) on its side of the point slides until the wall stands
    where it is at `at`. The rest of the plan does not move."""
    q = m.T if wall in "NS" else m
    s = sx if wall in "WE" else sy
    out, back = q.copy(), wall in "NW"
    for i in range(q.shape[0]):
        by = round(b * (i - at))  # how much further the wall is here
        if not by:
            continue
        side = q[i, :s][::-1] if back else q[i, s:]
        moved = np.zeros_like(side)
        if by > 0:
            moved[:-by] = side[by:]
        else:
            moved[-by:] = side[:by]
        if back:
            out[i, :s] = moved[::-1]
        else:
            out[i, s:] = moved
    return out.T if wall in "NS" else out


def span(f, w):
    return (f["W"], f["E"]) if w in "NS" else (f["N"], f["S"])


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


def behind_walls(wall, face, lo, hi, thick, every):
    """Walls that meet this one from the other side: [from, to] along it. Oren measures the Omer from these."""
    beyond = view(every, wall, face, lo, hi)[:, thick + 3:thick + 43]
    if not beyond.shape[1]:
        return []
    return [[a, b] for a, b in runs(beyond.mean(1) > 0.7) if 7 <= b - a <= 45]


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


def beyond(room, wall, words, found):
    """What stands behind a wall: "shelter" (another ממ״ד shares it), "wet" (the nearest room name there is a bathroom,
    toilet or laundry room), or None. Oren never marks an Omer on the first, and prefers the second: the drain and the gas go there."""
    flat, x0, y0, x1, y1 = wall in "NS", room["x"], room["y"], room["x"] + room["w"], room["y"] + room["d"]
    for o in found:
        ox1, oy1 = o["x"] + o["w"], o["y"] + o["d"]
        gap = {"N": y0 - oy1, "S": o["y"] - y1, "W": x0 - ox1, "E": o["x"] - x1}[wall]
        over = min(x1, ox1) - max(x0, o["x"]) if flat else min(y1, oy1) - max(y0, o["y"])
        if o is not room and 5 < gap < 60 and over > 0.3 * (room["w"] if flat else room["d"]):
            return "shelter"
    near = []
    for t, x, y, h in words:
        if len(t.strip()) > 24 or not (labelled(t) or says(t, ROOM)):  # a sentence is a remark, not a room name
            continue
        x += len(t) * h * 0.3  # from the start of the text to its middle
        off = {"N": y0 - y, "S": y - y1, "W": x0 - x, "E": x - x1}[wall]
        if 10 < off < 260 and (x0 - 40 < x < x1 + 40 if flat else y0 - 40 < y < y1 + 40):
            near.append((off, t))
    return "wet" if near and says(min(near)[1], WET) else None


def notch(m, f):
    """A corner cut out of the room, which makes it an L: (corner, along x, along y) from the outer rectangle, or None.
    One of its two walls is whole; the other may hold the door."""
    best = None
    for corner in ("NW", "NE", "SW", "SE"):
        a = m[f["N"]:f["S"], f["W"]:f["E"]]
        a = a[::-1] if corner[0] == "S" else a
        a = a[:, ::-1] if corner[1] == "E" else a
        for turned in (False, True):
            q = a.T if turned else a
            face = q[:-1] & ~q[1:]  # wall here, room right after it
            for y in range(49, q.shape[0] - 100):
                x = next(iter(runs(~face[y])), (q.shape[1],))[0]
                if not 50 <= x <= q.shape[1] - 100 or not q[y - CUT_WALL + 1:y + 1, :x].mean() > 0.95:
                    continue
                side = q[:y + 1, x - CUT_WALL:x].mean(1) > 0.9
                open_ = [t - s for s, t in runs(~side)]
                if side.mean() < 0.25 or len(open_) > 1 or max(open_, default=0) > 130 or q[:y + 1, x].mean() > 0.1:
                    continue
                size = (corner, y + 1, x) if turned else (corner, x, y + 1)
                if best is None or size[1] * size[2] > best[1] * best[2]:
                    best = size
    return best


def masks(shapes, lines, x0, y0, w, h):
    """Every fill and every hatching as its own 1 cm raster."""
    for k, v in shapes.items():
        yield k, raster(v, x0, y0, w, h)
    for k, v in lines.items():
        yield k, solid(v, x0, y0, w, h)


def pale(key):
    return isinstance(key[1], tuple) and min(key[1]) >= 170  # white and pale fills are backgrounds and tags


def measured(f, x0, y0, dims):
    """Which of the room's two sizes the architect wrote too, and a note for each one that differs."""
    agree, notes = [], []
    for name, word, flat, (lo, hi), (a, b) in (("w", "רוחב", True, span(f, "N"), span(f, "W")), ("d", "אורך", False, span(f, "W"), span(f, "N"))):
        (o, across) = (x0, y0) if flat else (y0, x0)
        near = [(abs(s - o - lo) + abs(t - o - hi), t - s) for along, s, t, at in dims if along == flat
                and abs(s - o - lo) <= 15 and abs(t - o - hi) <= 15 and all(a - 40 <= p - across <= b + 40 for p in at)]
        if near and min(near)[0] <= 4:
            agree.append(name)
        elif near:
            notes.append(f"{word} לפי המידה בשרטוט {round(min(near)[1])} ס״מ, זוהה {hi - lo}")
    return agree, notes


def describe(key, m, every, found, words, dims, x0, y0):
    f, thick = found
    cut = notch(m, f)
    walls, doors, windows, slotted = {}, [], [], False
    for w in "NESW":
        lo, hi = span(f, w)
        band = view(m, w, f[w], lo, hi)[:, :thick[w]]
        gone = None  # the stretch of this wall that a cut-out corner replaces, by a wall further in
        if cut and w in cut[0]:
            along, deep = (cut[1], cut[2]) if w in "NS" else (cut[2], cut[1])
            gone = (0, along) if (cut[0][1] == "W" if w in "NS" else cut[0][0] == "N") else (hi - lo - along, hi - lo)
            inner = view(m, w, f[w] + (deep if w in "NW" else -deep), lo, hi)[:, :thick[w]]
            band = band.copy()
            band[gone[0]:gone[1]] = inner[gone[0]:gone[1]]
        gaps = runs(band.mean(1) < 0.3)
        slots = [(a, b) for a, b in runs([any(3 <= q - p <= SLOT and p > 0 and q < thick[w] for p, q in runs(~row)) for row in band]) if b - a >= 40]
        item = {"thick": thick[w], "ext": outside(w, f[w], lo, hi, thick[w], every, words, x0, y0), "openings": [], "holes": [],
                "behind": behind_walls(w, f[w], lo, hi, thick[w], every)}
        if gone:
            item["ext"] = [[a, b] for a, b in ([max(a, gone[1]) if gone[0] == 0 else a, b if gone[0] == 0 else min(b, gone[0])] for a, b in item["ext"]) if b - a >= 20]
            item["behind"] = [v for v in item["behind"] if v[1] <= gone[0] or v[0] >= gone[1]]
        for a, b in gaps:
            if b - a < 50:
                item["holes"].append([a, b])  # a passage the architect already drew (Omer, cables)
                continue
            pocket = next(((p, q) for p, q in slots if abs(q - a) <= 5 or abs(p - b) <= 5), None)
            slotted = slotted or bool(pocket)
            mid = lo + (a + b) / 2
            cx, cy = (mid, f[w]) if w in "NS" else (f[w], mid)
            hole = {"type": "window" if pocket or thick[w] >= OUTSIDE_WALL and not (gone and gone[0] <= a < gone[1]) else "door", "from": a, "to": b, "top": opening_height(words, cx + x0, cy + y0, b - a)}
            item["openings"].append(hole)
            if pocket:
                item["openings"].append({"type": "pocket", "from": pocket[0], "to": pocket[1], "top": None})
        walls[w] = item
    holes = [(w, o) for w in walls for o in walls[w]["openings"] if o["type"] != "pocket"]
    if len(holes) == 2 and len({o["type"] for _, o in holes}) == 1 and not slotted:
        small, big = sorted(holes, key=lambda h: h[1]["to"] - h[1]["from"])
        if big[1]["to"] - big[1]["from"] - small[1]["to"] + small[1]["from"] >= 8:  # same walls: the wider one is the window
            small[1]["type"], big[1]["type"] = "door", "window"
            walls[big[0]]["ext"] = walls[big[0]]["ext"] or [[0, span(f, big[0])[1] - span(f, big[0])[0]]]
    doors, windows = (sum(o["type"] == t for _, o in holes) for t in ("door", "window"))
    notes = [] if doors == 1 and windows == 1 else [f"דלתות: {doors}, חלונות: {windows}"]
    notes += [f"קיר {w} דק מהצפוי ({t} ס״מ)" for w, t in thick.items() if t < MIN_WALL]
    notes += ["רוחב דלת לא סביר: לבדוק קנה מידה" for _, o in holes if o["type"] == "door" and not 60 <= o["to"] - o["from"] <= 130]
    if doors == 1 and windows == 1:
        way, light = (next(w for w, o in holes if o["type"] == t) for t in ("door", "window"))
        if way != light and thick[way] >= OUTSIDE_WALL:  # thick, but its door opens to the flat: not an outside wall
            walls[way]["ext"] = []
        door, window = (next(o["to"] - o["from"] for _, o in holes if o["type"] == t) for t in ("door", "window"))
        if abs(window / door - 1.25) < 0.03 and abs(window - 100) > 8:  # an 80 door with a 100 window, both off alike
            notes.append(f"לבדוק קנה מידה: אולי פי {100 / window:.2f}")
    agree, differ = measured(f, x0, y0, dims)
    out = {"found": True, "x": f["W"] + x0, "y": f["N"] + y0, "w": f["E"] - f["W"], "d": f["S"] - f["N"],
           "wall_fill": [str(v) for v in key], "walls": walls, "dims": agree, "check": notes + differ}
    if cut:
        out["notch"] = {"corner": cut[0], "w": cut[1], "d": cut[2]}
    return out


def closed(m, f):
    """How much of each inner face really has a wall behind it."""
    return [view(m, w, f[w], *span(f, w))[:, 2].mean() for w in "NESW"]


def reshape(r, shape):
    """The room by the true line of its walls (corners on the plan): its outer rectangle, and what stands on each wall, follow it."""
    lo, hi = shape.min(0), shape.max(0)
    x, y = (int(v) for v in np.floor(lo + 0.5))
    own, wide, deep = shape - (x, y), int(np.ceil(hi[0] - x - 0.5)), int(np.ceil(hi[1] - y - 0.5))
    for w, v in r["walls"].items():
        slide, old, new = (r["x"] - x, r["w"], wide) if w in "NS" else (r["y"] - y, r["d"], deep)
        a, b = outer.reach(own, w) or (0, new)
        a, b = max(0, round(a)), min(new, round(b))
        fit = lambda s, t: (a if s <= 0 else min(max(s + slide, a), b), b if t >= old else min(max(t + slide, a), b))  # noqa: E731, B023
        for name in ("ext", "holes", "behind"):
            v[name] = [[s, t] for s, t in (fit(*q) for q in v[name]) if t - s >= 5]
        for o in v["openings"]:
            o["from"], o["to"] = min(max(o["from"] + slide, a), b), min(max(o["to"] + slide, a), b)
        v["openings"] = [o for o in v["openings"] if o["to"] - o["from"] >= 20]
    r.pop("notch", None)
    r["dims"] = [n for n in r["dims"] if abs(r[n] - {"w": wide, "d": deep}[n]) <= 4]
    return {**r, "x": x, "y": y, "w": wide, "d": deep, "shape": [[min(max(p, 0), wide), min(max(q, 0), deep)] for p, q in own.round(1).tolist()]}


def follow(r, m, x0, y0):
    """A room found as a rectangle (or an L), with the true line of its walls when that is something else."""
    if r["wall_fill"][0] == "קו" or r.get("shape"):
        return r
    x, y, far = r["x"] - x0, r["y"] - y0, 160
    left, top = max(0, x - far), max(0, y - far)
    part = m[top:y + r["d"] + far, left:x + r["w"] + far]
    shape = outer.trace(part, x + r["w"] // 2 - left, y + r["d"] // 2 - top, close, keep)
    if shape is None:
        return r
    w, d, n = r["w"], r["d"], r.get("notch")
    known = [(0, 0), (w, 0), (w, d), (0, d)]
    if n:
        at = ("NW", "NE", "SE", "SW").index(n["corner"])
        x, y = known[at]
        inner = abs(x - n["w"]), abs(y - n["d"])
        sides = [(x, inner[1]), inner, (inner[0], y)]
        known[at:at + 1] = sides if at in (0, 2) else sides[::-1]
    known = np.array(known, float) + (r["x"] - x0 - left, r["y"] - y0 - top)
    if not 0.7 < outer.size(shape) / outer.size(known) < 1.4 or outer.apart(shape, known) < (20 if r["wall_fill"][0] == "קווקוו" else outer.STEP - 1):
        return r  # a rectangle after all: where the lines of a hatching are far apart, its edge is only known that well
    r["check"] = [c for c in r["check"] if "בצורת L" not in c] + ["החדר לא מלבני: לאשר את קו הקירות"]
    return reshape(r, shape + (left + x0, top + y0))


def swung(room, pieces):
    """The door of a room that came out without one: the hatching of its wall runs on through the opening, but its swing is drawn."""
    if any(o["type"] == "door" for w in room["walls"].values() for o in w["openings"]):
        return
    p = np.array(room.get("shape") or [(0, 0), (room["w"], 0), (room["w"], room["d"]), (0, room["d"])], float) + (room["x"], room["y"])
    best = None
    for wall, a, b in outer.facing(p):
        k, own = 0 if wall in "NS" else 1, room["x"] if wall in "NS" else room["y"]
        lo, hi = sorted((a[k], b[k]))
        if hi - lo < 60 or abs(a[1 - k] - b[1 - k]) > 3:
            continue
        hit = outer.leaf(pieces, wall, a[1 - k], lo, hi)
        if hit and (best is None or hit[0] > best[1][0]) and all(hit[2] - own <= o["from"] or hit[1] - own >= o["to"] for o in room["walls"][wall]["openings"]):
            best = wall, hit, own
    if best:
        wall, (_, a, b), own = best
        size = room["w"] if wall in "NS" else room["d"]
        room["walls"][wall]["openings"].append({"type": "door", "from": max(0, round(a - own)), "to": min(size, round(b - own)), "top": None})
        room["walls"][wall]["holes"] = [h for h in room["walls"][wall]["holes"] if h[1] <= a - own or h[0] >= b - own]
        room["check"] = [c for c in room["check"] if not c.startswith("דלתות:")] + ["הדלת זוהתה לפי סימון הפתיחה שלה: לאשר"]


def by_label(shapes, lines, words, dims, seed):
    x0, y0, n = round(seed[0]) - REACH, round(seed[1]) - REACH, 2 * REACH
    near = {}
    for k, v in shapes.items():
        hit = [r for r in v if (r[0].max(0) > (x0, y0)).all() and (r[0].min(0) < (x0 + n, y0 + n)).all()]
        if hit:
            near[k] = hit
    layers = {k: m for k, m in masks(near, lines, x0, y0, n, n) if m.sum() > 2000}
    why, fits, looks = "לא נמצאו קירות מלאים", [], {}
    for k, m in layers.items():
        looks[k] = rays(m, MIN_WALL)
        found, reason = box(m, looks[k], REACH, REACH)
        if found:
            cover = sum(closed(m, found[0])) + (k[0] != "קווקוו") * 0.2  # a fill has cleaner edges than its hatching
            fits.append((cover, k, m, found))
        elif reason != "קיר חסר" or m.sum() > 20000:
            why = reason
    every = np.zeros((n, n), bool)
    for k, mk in layers.items():
        if not pale(k):
            every |= mk
    if not fits:  # the label may stand just outside its room, or over a wall: look from points around it, whole rooms only
        for k, m in layers.items():
            for dx, dy in ((0, -130), (0, 130), (-130, 0), (130, 0), (-130, -130), (130, -130), (-130, 130), (130, 130)):
                found, _ = box(m, looks[k], REACH + dx, REACH + dy)
                if found:
                    r = describe(k, m, every, found, words, dims, x0, y0)
                    if not r["check"] and min(closed(m, found[0])) > 0.4:
                        return {"by": "label", **r}
        for k, m in layers.items():  # or some of its walls stand at an angle: read each one as if it were turned straight
            shape = outer.trace(m, REACH, REACH, close, keep)
            leans = {} if shape is None else outer.lean(shape)
            if not leans or max(map(abs, leans.values())) > 1 or outer.size(shape) > 400_000:
                continue
            flat, whole = m, every
            for wall, b in leans.items():
                lo, hi = outer.reach(shape, wall)
                at = round(lo if b > 0 else hi)
                flat, whole = (upright(v, wall, b, REACH, REACH, at) for v in (flat, whole))
            found, _ = box(flat, rays(flat, MIN_WALL), REACH, REACH)
            if found and min(closed(flat, found[0])) > 0.4:
                r = describe(k, flat, whole, found, words, dims, x0, y0)
                r["check"] += [f"קיר {w} אלכסוני: לאשר את קו הקיר" for w in leans]
                return {"by": "label", **reshape(r, shape + (x0, y0))}
        return {"found": False, "why": why}
    # the wall core and its cladding are often two layers: take the one that gives a whole ממ״ד, then the cleanest
    seen = [(cover, describe(k, m, every, found, words, dims, x0, y0), m) for cover, k, m, found in fits]
    _, best, m = max(seen, key=lambda s: (not s[1]["check"], s[0]))
    if best.get("notch"):
        best["check"].append("חדר בצורת L: לאשר את הפינה החסרה")
    return {"by": "label", **follow(best, m, x0, y0)}


def drawn(lines, x0, y0, n, least=0):
    """Level and upright lines on a 1 cm raster: (the level ones, the upright ones)."""
    a, b = np.minimum(lines[:, :2], lines[:, 2:]) - (x0, y0), np.maximum(lines[:, :2], lines[:, 2:]) - (x0, y0)
    ok = (b > 0).all(1) & (a < n).all(1) & ((b - a).max(1) >= least)
    a, b = np.floor(a[ok]).astype(int).clip(0), np.floor(b[ok]).astype(int).clip(None, n - 1)
    level, up = np.zeros((n, n), bool), np.zeros((n, n), bool)
    for (xa, ya), (xb, yb) in zip(a.tolist(), b.tolist()):
        (level if xb - xa > yb - ya else up)[ya:yb + 1, xa:xb + 1] = True
    return level, up


def by_lines(lined, hatched, words, dims, seed):
    """A room whose walls have no fill: the box of the inner faces around the label, in the thickest pens that give one.
    A wall is as thick as the next line behind its face; an opening is where the face is broken."""
    x0, y0, n = round(seed[0]) - REACH, round(seed[1]) - REACH, 2 * REACH
    every = np.zeros((n, n), bool)
    for _, m in masks({}, hatched, x0, y0, n, n):
        every |= m
    back = [np.zeros((n, n), bool), np.zeros((n, n), bool)]
    thinnest = {k[1]: k for k in sorted(lined, key=lambda k: -k[2])}  # its lines include those of the thicker pens
    for k in thinnest.values():
        for q, m in zip(back, drawn(lined[k], x0, y0, n, 30)):
            q |= m
    back = [q | every for q in back]
    best = None
    for key in sorted(lined, key=lambda k: -k[2]):
        level, up = drawn(lined[key], x0, y0, n, 30)
        if level.sum() < 300 or up.sum() < 300:
            continue
        look = {"N": ahead(level, 0, True), "S": ahead(level, 0, False), "W": ahead(up, 1, True), "E": ahead(up, 1, False)}
        for dx, dy in ((0, 0), (0, -60), (0, 60), (-60, 0), (60, 0)):
            f = {"N": REACH + dy, "S": REACH + dy + 1, "W": REACH + dx, "E": REACH + dx + 1}
            wide = {w: 60 for w in "NSWE"}
            for _ in range(4):  # each side: the line that closes most of it, seen from the middle
                for w in "NSWE":
                    lo, hi = (max(0, f["W"] - wide["W"]), f["E"] + wide["E"]) if w in "NS" else (max(0, f["N"] - wide["N"]), f["S"] + wide["S"])
                    d = look[w][REACH + dy, lo:hi] if w in "NS" else look[w][lo:hi, REACH + dx]
                    d = d[(d > 60) & (d < 600)]
                    if len(d) < 40:
                        break
                    at = int(np.bincount(d).argmax())
                    f[w] = {"N": REACH + dy - at + 1, "S": REACH + dy + at, "W": REACH + dx - at + 1, "E": REACH + dx + at}[w]
                    wide[w] = 0
                else:
                    continue
                break
            else:
                if not all(200 <= v <= 700 for v in (f["E"] - f["W"], f["S"] - f["N"])) or (f["E"] - f["W"]) * (f["S"] - f["N"]) > 300_000:
                    continue
                # the inner face of a wall ends at the corner; a dimension line or a table's line goes on
                goes_on = 0
                for w in "NESW":
                    lo, hi = span(f, w)
                    past = view(level if w in "NS" else up, w, f[w], max(0, lo - 20), hi + 20)[:, :3].any(1)
                    goes_on += past[:15].mean() > 0.9 or past[-15:].mean() > 0.9
                if goes_on > 1:
                    continue
                faces = {w: close(view(level if w in "NS" else up, w, f[w], *span(f, w))[:, :3].any(1)[None], 3, 1)[0] for w in "NESW"}
                cut = None  # a corner cut at an angle: both its walls stop short of it
                for corner in ("NW", "NE", "SW", "SE"):
                    a, b = faces[corner[0]], faces[corner[1]]
                    a, b = a if corner[1] == "W" else a[::-1], b if corner[0] == "N" else b[::-1]  # both from the corner on
                    if a.any() and b.any() and 25 <= a.argmax() <= 160 and 25 <= b.argmax() <= 160 and cut is None:
                        cut = corner, int(a.argmax()), int(b.argmax())
                        a[:cut[1]] = b[:cut[2]] = True
                if min(v.mean() for v in faces.values()) < 0.4 or sum(v.mean() for v in faces.values()) < 2.8:
                    continue
                m, thick = np.zeros((n, n), bool), {}
                for w, face in faces.items():
                    lo, hi = span(f, w)
                    behind = view(back[0 if w in "NS" else 1], w, f[w], lo, hi)[:, 15:LINED_WALL]
                    near = np.bincount((behind.argmax(1) + 15)[face & behind.any(1)], minlength=1)
                    thick[w] = int(near.argmax()) if near.max() >= 0.3 * face.sum() else USUAL_WALL
                    view(m, w, f[w], lo, hi)[:, :thick[w]] = face[:, None]
                r = describe(key, m, every, (f, thick), words, dims, x0, y0)
                if any(c.startswith("רוחב דלת") for c in r["check"]) or not any(v["openings"] for v in r["walls"].values()):
                    continue
                r["check"].append("הקירות מצוירים בלי מילוי: לאשר את המידות והפתחים")
                if cut:
                    r["notch"] = {"corner": cut[0], "w": cut[1], "d": cut[2], "cut": True}
                    for w, v in r["walls"].items():
                        if w in cut[0]:
                            size, first = span(f, w)[1] - span(f, w)[0], "W" in cut[0] if w in "NS" else "N" in cut[0]
                            a, b = (cut[1 if w in "NS" else 2], size) if first else (0, size - cut[1 if w in "NS" else 2])
                            v["ext"] = [[max(p, a), min(q, b)] for p, q in v["ext"] if min(q, b) - max(p, a) >= 20]
                    r["check"].append("פינה חתוכה באלכסון: לאשר את הפינה החסרה")
                if best is None or len(r["check"]) - bool(cut) < best[0]:
                    best = len(r["check"]) - bool(cut), r
                break
        if best and best[0] == 1:
            break
    return best and {"found": True, "label": [round(seed[0]), round(seed[1])], "by": "label", **best[1]}


def by_shape(shapes, lines, words, dims):
    """Every place on the sheet that looks like a ממ״ד: thick walls all round, one door and one window."""
    wide = {k: v for k, v in shapes.items() if sum(np.ptp(np.vstack(r), 0).prod() for r in v) > 40000}
    ends = [np.vstack(r) for v in wide.values() for r in v] + [v[:, :2] for v in lines.values()]
    if not ends:
        return []
    ends = np.vstack(ends)
    lo, hi = np.percentile(ends, 0.3, 0) - 100, np.percentile(ends, 99.7, 0) + 100
    (x0, y0), (w, h) = np.floor(lo).astype(int).tolist(), np.ceil(hi - lo).astype(int).tolist()
    if w * h > SHEET:
        return []
    out, every, spots = [], np.zeros((h, w), bool), []
    for key, m in masks(wide, lines, x0, y0, w, h):
        if not pale(key):
            every |= m
        if m.sum() < 15000 or (pale(key) and min(key[1]) >= 240):  # walls may be light grey, but white is paper
            continue
        for thin in (MIN_WALL, CUT_WALL):
            look, seen = rays(m, thin), []
            for y in range(40, h - 40, 50):
                for x in range(40, w - 40, 50):
                    if any(f["W"] < x < f["E"] and f["N"] < y < f["S"] for f, _ in seen) or min(int(look[s][y, x]) for s in "NSWE") < 5:
                        continue
                    found, _ = box(m, look, x, y)
                    if found:
                        seen.append(found)
            for f, thick in seen:
                part = closed(m, f)
                inner = m[f["N"] + 5:f["S"] - 5, f["W"] + 5:f["E"] - 5].mean()
                if min(part) > 0.4 and sum(part) > 2.8 and inner < 0.03:
                    spots.append((key, m, (f, thick)))
    for key, m, found in sorted(spots, key=lambda s: s[0][0] == "קווקוו"):  # fills first: cleaner edges
        r = {"label": None, "by": "shape", **describe(key, m, every, found, words, dims, x0, y0)}
        if not [n for n in r["check"] if n.startswith(("דלתות", "רוחב דלת"))] and not any(same(o, r) for o in out):
            out.append(follow(r, m, x0, y0))
    return out


def same(a, b):
    return a["found"] and b["found"] and abs(a["x"] - b["x"]) + abs(a["y"] - b["y"]) < 40


def swings(parts, u):
    """Door leaves as drawn: quarter circles of a door's width. -> [(centre x, y, radius)], cm, y down.
    A plan that went through a PDF has them as polylines; an architect's own drawing has arcs."""
    out = []
    for e in parts["ARC"]:
        sweep = (e.dxf.end_angle - e.dxf.start_angle) % 360
        if 60 <= sweep <= 100 and 55 <= e.dxf.radius * u <= 140:
            c = e.ocs().to_wcs(e.dxf.center)
            out.append((c.x * u, -c.y * u, e.dxf.radius * u))
    for e in parts["LWPOLYLINE"]:
        if len(e) < 6 or e.closed:
            continue
        p = np.array([(v[0] * u, -v[1] * u) for v in e.vertices_in_wcs()])
        if not 45 <= np.ptp(p, 0).max() <= 145 or np.ptp(p, 0).min() < 40:
            continue
        a, *_ = np.linalg.lstsq(np.c_[2 * p, np.ones(len(p))], (p ** 2).sum(1), rcond=None)  # the circle through the points
        r = float(np.sqrt(max(a[2] + a[0] ** 2 + a[1] ** 2, 0)))
        if 55 <= r <= 140 and np.abs(np.hypot(*(p - a[:2]).T) - r).max() < 1.5:
            chord = np.hypot(*(p[-1] - p[0])) / (2 * r)
            if 0.5 <= chord <= 0.77:  # 60 to 100 degrees
                out.append((float(a[0]), float(a[1]), r))
    return out


def two_doors(room, leaves):
    """A ממ״מ has two doors and may have no window. Both stand in thick walls, where an opening is taken for a window:
    when the room came out with two windows and no door, each one a door leaf swings from is a door."""
    holes = [(w, o) for w, v in room["walls"].items() for o in v["openings"]]
    if len(holes) != 2 or any(o["type"] != "window" for _, o in holes):
        return
    for w, o in holes:
        across, face, sign = (1, room["y"] if w == "N" else room["y"] + room["d"], -1 if w == "N" else 1) if w in "NS" else (0, room["x"] if w == "W" else room["x"] + room["w"], -1 if w == "W" else 1)
        start = room["x"] if w in "NS" else room["y"]
        for cx, cy, r in leaves:
            deep, along = ((cx, cy)[across] - face) * sign, (cx, cy)[1 - across] - start
            if abs(r - (o["to"] - o["from"])) <= 15 and -20 <= deep <= room["walls"][w]["thick"] + 20 and min(abs(along - o["from"]), abs(along - o["to"])) <= 15:
                o["type"] = "door"
                break
    doors = sum(o["type"] == "door" for _, o in holes)
    count = ["זוהתה דלת אחת: לבדוק אם הפתח השני דלת או חלון"] if doors == 1 else [f"דלתות: {doors}, חלונות: {2 - doors}"]
    room["check"] = count + [n for n in room["check"] if not n.startswith("דלתות:")]


def rooms(doc, scale=1.0, suggest=True, parts=None):
    u = UNIT_CM.get(doc.header.get("$INSUNITS", 5), 1.0) * scale
    parts, lined = parts or flatten(doc), None
    words, shapes, lines, dims, out = texts(parts, u), fills(parts, u), hatching(parts, u), spans(parts, u), []
    shapes = {k: v for k, v in shapes.items() if sum(np.ptp(np.vstack(r), 0).prod() for r in v) > 20000}  # too little to be walls
    for t, x, y, h in words:
        if not labelled(t) or says(t, SKIP) or any(o["found"] and 0 < x - o["x"] < o["w"] and 0 < y - o["y"] < o["d"] for o in out):
            continue
        r = {"label": [round(x), round(y)], **by_label(shapes, lines, words, dims, (x, y))}
        if suggest and not r["found"] and len(t.strip()) <= 24 and not says(t, ("דלת",)):  # a name without filled walls around it: maybe only lines
            lined = contours(parts, u, getattr(doc, "pen", {})) if lined is None else lined
            r = by_lines(lined, lines, words, dims, (x, y)) or r
        if r["found"] and SHARED.search(t) and "דלתות: 0, חלונות: 2" in r["check"]:
            two_doors(r, swings(parts, u))
        if not any(same(o, r) for o in out):
            out.append(r)
    # no label led to a room; or the labels were read from a plotter's comments (pdf2dwg.py), where some are often missing
    if not any(r["found"] for r in out) or any(e.dxf.layer == "PLAN-READ" for e in parts["TEXT"]):
        out += [r for r in by_shape(shapes, lines, words, dims) if not any(same(o, r) for o in out)]
    found = [r for r in out if r["found"]]
    bare = [r for r in found if not any(o["type"] == "door" for w in r["walls"].values() for o in w["openings"])]
    if suggest and bare:
        pieces = outer.strokes(parts, u)
        for r in bare:
            swung(r, pieces)
    for r in found:
        for wall, w in r["walls"].items():
            w["beyond"] = beyond(r, wall, words, found)
    if suggest and not found:
        fits = [s for s in SCALES if any(r["found"] and not r["check"] for r in rooms(doc, scale * s, False, parts))]
        if fits:
            out.append({"label": None, "found": False, "why": "קנה המידה כנראה שגוי", "try_scale": fits})
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    at = float(sys.argv[sys.argv.index("--scale") + 1]) if "--scale" in sys.argv else 1.0
    print(json.dumps(rooms(read(sys.argv[1]), at), ensure_ascii=False, indent=1))
