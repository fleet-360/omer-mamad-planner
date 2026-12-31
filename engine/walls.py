"""The true line of a room's walls, whatever its shape: walls at an angle, missing corners, steps.

rooms.py finds a room as a rectangle; trace() walks along the inner faces of the same walls and gives the polygon they
make, and leaf() finds a door by its swing where the wall's hatching runs on through the opening. All on 1 cm rasters.
"""
import numpy as np

SLOT = 10      # a window-shutter pocket: a slot inside the wall
OPENING = 135  # the widest door or window closed while walking round the room
THICK = 60     # no wall is thicker
THIN = 18      # anything smaller than this both ways is not a wall
STEP = 8       # a smaller step in a wall is not drawn
MOST = 16      # corners; more than that is not a room


def flood(free, y, x):
    """The free pixels joined to a point, along rows and columns."""
    got, count = np.zeros_like(free), -1
    got[y, x] = free[y, x]
    while got.sum() != count:
        count = got.sum()
        for turned in (False, True):
            a, g = (free.T, got.T) if turned else (free, got)
            flat = a.ravel()
            start = np.ones(flat.size, bool)
            start[1:] = flat[1:] != flat[:-1]
            start[::a.shape[1]] = True
            at = np.flatnonzero(start)
            hit = np.logical_or.reduceat(g.ravel(), at)
            out = (np.repeat(hit, np.diff(np.append(at, flat.size))) & flat).reshape(a.shape)
            got = out.T if turned else out
    return got


AHEAD = np.array([(1, 0), (0, 1), (-1, 0), (0, -1)])
LEFT, RIGHT = np.array([(0, -1), (0, 0), (-1, 0), (-1, -1)]), np.array([(0, 0), (-1, 0), (-1, -1), (0, -1)])


def border(area):
    """Round the area clockwise (y down), pixel by pixel: x, y, direction."""
    ys, xs = np.nonzero(area)
    y = int(ys.min())
    p = first = (int(xs[ys == y].min()), y)
    out, d = [], 0
    while len(out) < 9000:
        out.append((*p, d))
        p = p[0] + int(AHEAD[d][0]), p[1] + int(AHEAD[d][1])
        if area[p[1] + LEFT[d][1], p[0] + LEFT[d][0]]:
            d = (d - 1) % 4
        elif not area[p[1] + RIGHT[d][1], p[0] + RIGHT[d][0]]:
            d = (d + 1) % 4
        if p == first:
            break
    return np.array(out)


def bends(p, eps):
    """The points where a closed line turns (Douglas-Peucker), as indices."""
    n = len(p)

    def go(a, b):
        if b - a < 2:
            return []
        q, s, v = p[np.arange(a + 1, b) % n], p[a % n], p[b % n] - p[a % n]
        d = np.abs((q[:, 0] - s[0]) * v[1] - (q[:, 1] - s[1]) * v[0]) / (np.hypot(*v) or 1)
        k = int(d.argmax())
        return [*go(a, a + 1 + k), a + 1 + k, *go(a + 1 + k, b)] if d[k] > eps else []

    far = int(((p - p[0]) ** 2).sum(1).argmax())
    return [0, *go(0, far), far, *go(far, n)]


def across(line):
    return np.array([-line[1][1], line[1][0]])


def lines_of(p):
    """Straight pieces of wall round the room: (a point on it, direction, how much of it is wall, first point, last point)."""
    at, n, out = bends(p, 3.0), len(p), []
    for a, b in zip(at, [*at[1:], n + at[0]]):
        k, ends = min(4, (b - a) // 5), (p[a % n], p[b % n])
        s, way = p[np.arange(a + k, b - k + 1) % n], ends[1] - ends[0]
        if len(s) < 4 or b - a < 0.3 * np.hypot(*way):  # a jump over an opening or a sharp corner, not a wall
            continue
        c = s.mean(0)
        u = np.linalg.svd(s - c, full_matrices=False)[2][0]
        u = u * (np.sign(u @ way) or 1)
        angle = np.degrees(np.arctan2(u[1], u[0]))
        near = round(angle / 90) * 90
        if abs(angle - near) < 1.5 or abs(np.sin(np.radians(angle - near))) * np.hypot(*way) < 5:
            u, c = np.round([np.cos(np.radians(near)), np.sin(np.radians(near))]), np.median(s, 0)
        # 45 degree hatching leaves its corners cut
        if b - a >= (6 if min(abs(u)) == 0 else 16):
            out.append((c, u, b - a, *ends))
    i = 0
    while i < len(out) and len(out) >= 8:  # an opening the walk went into: out through the wall and back to the same face
        turn = [out[(i + k) % len(out)] for k in range(5)]
        a, c = turn[0], turn[4]
        deep = [(v[0] - a[0]) @ across(a) for v in turn[1:]]
        if a[1] @ c[1] > 0.99 and abs(deep[3]) < STEP and -THICK <= deep[1] < 0 and turn[2][1] @ a[1] > 0.9:
            gone = [id(v) for v in turn[1:4]]
            out = [v for v in out if id(v) not in gone]
            i = 0
        else:
            i += 1
    for _ in range(2):  # a scrap of wall joined in the first round can uncover another reveal
        i = 0
        while i < len(out) and len(out) > 4:  # the reveal of an opening, between two pieces of one wall
            a, b = out[i - 1], out[(i + 1) % len(out)]
            if out[i][2] < 30 and a[1] @ b[1] > 0.99 and max(abs((b[0] - a[0]) @ across(a)), abs((b[0] - a[0]) @ across(b))) < STEP:
                out.pop(i)
                i = 0
            else:
                i += 1
        i = 0
        while i < len(out) and len(out) > 3:
            j = (i + 1) % len(out)
            a, b = out[i], out[j]
            if a[1] @ b[1] > 0.99:
                off = (b[0] - a[0]) @ across(a)
                if abs(off) >= STEP and min(abs(a[1])) == 0 == min(abs(b[1])):  # a step whose short side was dropped above
                    out.insert(i + 1, ((a[4] + b[3]) / 2, across(a) * np.sign(off), abs(off), a[4], b[3]))
                    i += 2
                    continue
                long = a if a[2] >= b[2] else b
                out[i] = (long[0], long[1], a[2] + b[2], a[3], b[4])
                out.pop(j)
                i = 0
            else:
                i += 1
    return out


def size(p):
    """Area of a polygon, cm2; positive when it runs clockwise (y down)."""
    q = np.roll(p, -1, 0)
    return float((p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum() / 2)


def apart(p, q):
    """How far the outlines of two polygons get from one another, cm: from the corners of each to the line of the other."""
    def far(p, q):
        a, b = q[None], np.roll(q, -1, 0)[None] - q[None]
        t = (((p[:, None] - a) * b).sum(2) / np.maximum((b ** 2).sum(2), 1e-9)).clip(0, 1)
        return float(np.hypot(*np.moveaxis(p[:, None] - a - t[..., None] * b, 2, 0)).min(1).max())
    return max(far(p, q), far(q, p))


def crossed(p):
    """Does the polygon cross itself?"""
    n = len(p)
    side = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])  # noqa: E731
    for i in range(n):
        for j in range(i + 2, n - (i == 0)):
            a, b, c, d = p[i], p[i + 1], p[j], p[(j + 1) % n]
            if side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0:
                return True
    return False


def leaks(area):
    return area[0].any() or area[-1].any() or area[:, 0].any() or area[:, -1].any()


def trace(m, x, y, close, keep):
    """The corners of the room around a point, clockwise from the top left, or None when its walls do not close."""
    m = keep(m, THIN, 0) | keep(m, THIN, 1)  # a filled symbol on the plan is no piece of wall
    wall = close(m, SLOT, 0) | close(m, SLOT, 1)
    sealed = wall.copy()
    for axis in (0, 1):
        gap = close(wall, OPENING, axis) & ~wall
        sealed |= gap & ~keep(gap, THICK, 1 - axis)
    area = flood(~sealed, y, x)
    if not area.any() or leaks(area):
        return None
    left = sealed & ~wall  # what was closed in a sharp corner is no opening: with it free, nothing leaks out
    while True:
        beside = np.zeros_like(area)
        beside[1:] |= area[:-1]
        beside[:-1] |= area[1:]
        beside[:, 1:] |= area[:, :-1]
        beside[:, :-1] |= area[:, 1:]
        at = np.argwhere(beside & left)
        if not len(at):
            break
        one = flood(left, *at[0])
        left &= ~one
        more = flood(area | one | ~sealed, y, x)
        if not leaks(more) and more.sum() <= area.sum() + one.sum():
            area = more
    b = border(area)
    q = b[:, :2] + LEFT[b[:, 2]]
    b = b[wall[q[:, 1], q[:, 0]]]  # where it runs along a wall, not across an opening
    if len(b) < 200:
        return None
    lines, out = lines_of(b[:, :2] + AHEAD[b[:, 2]] * 0.5), []
    if not 3 <= len(lines) <= MOST:
        return None
    for (p, u, *_), (q, v, *_) in zip([lines[-1], *lines[:-1]], lines):
        turn = u[0] * v[1] - u[1] * v[0]
        if abs(turn) < 0.1:
            return None
        out.append(p + u * (((q - p)[0] * v[1] - (q - p)[1] * v[0]) / turn))
    out = np.array(out).round(1)
    return None if size(out) < 40_000 or crossed(out) else out


def facing(p):
    """Which wall each side of the polygon belongs to, by where it looks: [(wall, from, to)], one per corner."""
    out = []
    for a, b in zip(p, np.roll(p, -1, 0)):
        dx, dy = b - a
        out.append((("N" if dx > 0 else "S") if abs(dx) >= abs(dy) else ("E" if dy > 0 else "W"), a, b))
    return out


def reach(p, wall):
    """From where to where a wall runs, along it; None when no side looks that way."""
    k = 0 if wall in "NS" else 1
    v = [q[k] for w, a, b in facing(p) if w == wall for q in (a, b)]
    return (min(v), max(v)) if v else None


def lean(p):
    """The sides at an angle: {wall: cm it moves away from the room per cm along it}, by the longest side of each wall."""
    longest, out = {}, {}
    for w, a, b in facing(p):
        if np.hypot(*(b - a)) > longest.get(w, 0):
            longest[w] = np.hypot(*(b - a))
            (s, t), (d, e) = ((a[0], b[0]), (a[1], b[1])) if w in "NS" else ((a[1], b[1]), (a[0], b[0]))
            out[w] = (e - d) / (t - s) * (1 if w in "SE" else -1)
    return {w: v for w, v in out.items() if abs(v) > 0.02}


# ---------- a door by its swing ----------

def strokes(parts, u):
    """Every short straight piece drawn: x, y of its middle, its direction; y down. A dashed arc is many of these."""
    out = []
    for e in parts["LINE"] + parts["LWPOLYLINE"] + parts["ARC"]:
        if e.dxf.layer.startswith("OMER"):
            continue
        if e.dxftype() == "LINE":
            p = [e.dxf.start, e.dxf.end]
        elif e.dxftype() == "ARC":
            p = list(e.flattening(0.5 / u))
        else:
            p = list(e.vertices_in_wcs())
            p += p[:1] if e.closed else []
        out += [(a[0] * u, -a[1] * u, b[0] * u, -b[1] * u) for a, b in zip(p, p[1:])]
    s = np.array(out, float).reshape(-1, 4)
    d = s[:, 2:] - s[:, :2]
    long = np.hypot(*d.T)
    ok = (long > 0.3) & (long < 25)
    return np.c_[(s[ok, :2] + s[ok, 2:]) / 2, d[ok] / long[ok, None]]


def leaf(pieces, wall, face, lo, hi):
    """A quarter circle of a door's width that swings from this wall, whole or dashed -> (how sure, from, to), or None.
    Every piece of a circle points at its centre: each votes for a hinge on the wall and a radius."""
    k = 0 if wall in "NS" else 1
    p = pieces[(pieces[:, k] > lo - 10) & (pieces[:, k] < hi + 10) & (abs(pieces[:, 1 - k] - face) < 140)]
    a, b, na, nb = p[:, k], p[:, 1 - k] - face, -p[:, 3 - k], p[:, 2 + k]  # place, and the normal, along and across the wall
    best = None
    for lift in (0, 10, -10, 22, -22):  # the hinge stands on the face, or a little off it
        ok = abs(nb) > 0.02
        r = (b[ok] - lift) / nb[ok]
        h = a[ok] - r * na[ok]
        ok = (abs(r) > 66) & (abs(r) < 106) & (h > lo - 3) & (h < hi + 3)
        votes = {}
        for cell in zip((h[ok] / 4).round().astype(int).tolist(), (abs(r[ok]) / 4).round().astype(int).tolist()):
            votes[cell] = votes.get(cell, 0) + 1
        for (ch, cr), n in sorted(votes.items(), key=lambda v: -v[1])[:12]:
            if n < 4:
                break
            for hinge in range(ch * 4 - 3, ch * 4 + 4):
                for width in range(cr * 4 - 3, cr * 4 + 4):
                    s, t = a - hinge, b - lift
                    on = (abs(np.hypot(s, t) - width) < 1.6) & (abs(s * nb - t * na) < 0.15 * width)
                    for way in (1, -1):
                        for side in (1, -1):
                            turn = np.degrees(np.arctan2(t[on] * side, s[on] * way))
                            turn = turn[(turn > 2) & (turn < 88)]
                            seen, ends = len(set((turn // 8.6).astype(int).tolist())), sorted((hinge, hinge + way * width))
                            if seen >= 8 and lo - 3 <= ends[0] and ends[1] <= hi + 3:
                                score = (-abs(lift), seen, len(turn))
                                if best is None or score > best[0]:
                                    best = score, *ends
    return best
