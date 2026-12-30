"""Wall elevations (פריסות): the four walls of a ממ״ד seen from inside, in a 2 x 2 grid at a standard scale, with the
openings and the elements at their heights, a dimension from the left end of the wall and the height of each centre.

The browser sends the numbers (src/app/elev.js): per room, its ceiling and walls, each wall's length, openings and
elements (a = cm from the left end seen from inside, h = height of the centre, d = diameter). This module turns them into
plain shapes in mm on the sheet (y up), which api/cadsheets.py draws on an AutoCAD layout and api/sheet.py on a PDF page.
"""
SCALES = (20, 25, 50, 75, 100)
SILL = 90  # cm: the sill of a window, which the plan does not give; drawn dashed and said in the note


def _num(v, lo=-1e5, hi=1e5):
    v = float(v)
    if not lo <= v <= hi or v != v:
        raise ValueError("elevation value out of range")
    return v


def note(room):
    """What the sheet says about the unit height and the sill: from the questionnaire, or assumed."""
    g = room.get("guessed") or []
    body = "גוף התקן העומר: %d ס״מ גובה%s." % (round(room.get("bodyH", 30)), " (ערך ברירת מחדל)" if "body" in g else " (מהשאלון)")
    sill = "אדן החלון: %d ס״מ%s." % (round(room.get("sill", SILL)), " (ערך ברירת מחדל)" if "sill" in g else " (מהשאלון)")
    return body + " " + sill


def clean(rooms):
    """Only the fields drawn, as numbers and short strings; anything else is dropped. -> list"""
    out = []
    for r in (rooms or [])[:40]:
        if not isinstance(r, dict):
            continue
        walls = []
        for w in (r.get("walls") or [])[:4]:
            if not isinstance(w, dict):
                continue
            L = _num(w.get("len"), 1, 5000)
            ops = [{"type": str(o.get("type") or "")[:10], "label": str(o.get("label") or "")[:20], "a": _num(o.get("a"), -50, L + 50),
                    "b": _num(o.get("b"), -50, L + 50), "top": _num(o.get("top") or 210, 0, 1000)} for o in (w.get("openings") or [])[:12] if isinstance(o, dict)]
            els = []
            for e in (w.get("els") or [])[:30]:
                if not isinstance(e, dict):
                    continue
                body = e.get("body")
                els.append({"code": str(e.get("code") or "")[:16], "label": str(e.get("label") or e.get("code") or "")[:40], "a": _num(e.get("a"), -50, L + 50), "h": None if e.get("h") is None else _num(e["h"], 0, 1000),
                            "d": _num(e.get("d") or 11, 1, 60), "pipes": [_num(p, -50, L + 50) for p in (e.get("pipes") or [e.get("a")])[:2]],
                            "cm": e.get("cm") if isinstance(e.get("cm"), (int, float)) else None,
                            "body": [_num(body[0], -200, L + 200), _num(body[1], -200, L + 200)] if isinstance(body, list) and len(body) == 2 else None})
            walls.append({"name": str(w.get("name") or "")[:20], "len": L, "openings": ops, "els": els})
        if walls:
            out.append({"room": str(r.get("room") or "")[:40], "ceiling": _num(r.get("ceiling") or 260, 100, 1000),
                        "bodyH": _num(r.get("bodyH") or 30, 5, 200), "sill": _num(r["sill"] if isinstance(r.get("sill"), (int, float)) else SILL, 0, 300),
                        "guessed": [g for g in (r.get("guessed") or []) if g in ("body", "sill")],
                        "low": _num(r["low"], 50, 1000) if isinstance(r.get("low"), (int, float)) else None, "walls": walls})
    return out


def shapes(room, x0, y0, x1, y1, txt):
    """The room's four elevations in the box (mm, y up). txt = text height in mm.
    -> (scale, [shape]): ("line", (xa, ya), (xb, yb), kind) | ("circle", (x, y), r, kind) | ("text", s, (x, y), h, align, kind)
    kind: "wall" (thick), "thin", "dash", "open", "el", "omer", "dim", "grey"; align: "c" centre, "r" right, "l" left."""
    walls, H = room["walls"], room["ceiling"]
    cw, ch = (x1 - x0) / 2, (y1 - y0) / 2
    longest = max(w["len"] for w in walls)
    scale = next((s for s in SCALES if longest / s * 10 <= cw - 16 and H / s * 10 <= ch - txt * 9), SCALES[-1])
    k = 10 / scale  # mm on the sheet per cm
    out = []
    for i, w in enumerate(walls):
        # the grid: the first wall top right, then right to left, as the sheet is read
        col, row = (1 - i % 2), (1 - i // 2)
        cx0, cy0 = x0 + col * cw, y0 + row * ch
        L = w["len"]
        ox = cx0 + (cw - L * k) / 2          # the wall's left end
        oy = cy0 + max(txt * 6, (ch - H * k - txt * 4) / 2)  # the floor: the wall in the middle of its cell, its title over it
        X = lambda a: ox + a * k              # noqa: E731
        Y = lambda h: oy + h * k              # noqa: E731
        out.append(("text", "%s · מבט מבפנים · אורך %d ס״מ" % (w["name"], round(L)), (cx0 + cw / 2, Y(H) + txt * 5.2), txt * 1.05, "c", "head"))
        # the wall: floor and ceiling thick, the ends thin; a lowered ceiling dashed
        out += [("line", (X(-6), Y(0)), (X(L + 6), Y(0)), "wall"), ("line", (X(0), Y(H)), (X(L), Y(H)), "wall"),
                ("line", (X(0), Y(0)), (X(0), Y(H)), "thin"), ("line", (X(L), Y(0)), (X(L), Y(H)), "thin")]
        out.append(("text", "תקרה %d" % round(H), (X(L) + txt * 0.5, Y(H)), txt * 0.8, "l", "grey"))
        if room.get("low"):
            out.append(("line", (X(0), Y(room["low"])), (X(L), Y(room["low"])), "dash"))
            out.append(("text", "הנמכה %d" % round(room["low"]), (X(L) + txt * 0.5, Y(room["low"])), txt * 0.8, "l", "grey"))
        for o in w["openings"]:
            a, b, top = max(0, o["a"]), min(L, o["b"]), min(H, o["top"])
            bottom = 0 if o["type"] == "door" else room.get("sill", SILL)
            kind = "open"
            out += [("line", (X(a), Y(bottom)), (X(a), Y(top)), kind), ("line", (X(b), Y(bottom)), (X(b), Y(top)), kind),
                    ("line", (X(a), Y(top)), (X(b), Y(top)), kind), ("line", (X(a), Y(bottom)), (X(b), Y(bottom)), "dash" if bottom else kind)]
            out.append(("text", o["label"], (X((a + b) / 2), Y((bottom + top) / 2)), txt * 0.85, "c", "grey"))
        # the elements: the pipe as a circle to scale, its name and height over it, its distance from the left end under the floor
        rows = []  # the right end of the last label on each row, so that neighbours' labels never overlap
        for j, e in enumerate(w["els"]):
            if e.get("body") and e["h"] is not None:
                b0, b1 = max(0, e["body"][0]), min(L, e["body"][1])
                hb = room.get("bodyH", 30) / 2
                out += [("line", (X(b0), Y(e["h"] - hb)), (X(b1), Y(e["h"] - hb)), "omer"), ("line", (X(b0), Y(e["h"] + hb)), (X(b1), Y(e["h"] + hb)), "omer"),
                        ("line", (X(b0), Y(e["h"] - hb)), (X(b0), Y(e["h"] + hb)), "omer"), ("line", (X(b1), Y(e["h"] - hb)), (X(b1), Y(e["h"] + hb)), "omer")]
                out.append(("text", "גוף התקן העומר %d×%d" % (round(b1 - b0), round(hb * 2)), (X((b0 + b1) / 2), Y(e["h"] - hb) - txt * 0.9), txt * 0.75, "c", "omer"))
            known = e["h"] is not None  # an unknown height: the axis alone, dashed from floor to ceiling, never a made-up circle
            if not known:
                out.append(("line", (X(e["a"]), Y(0)), (X(e["a"]), Y(H)), "dash"))
            for p in e["pipes"] if known else []:
                r = max(e["d"] / 2 * k, 0.6)
                out.append(("circle", (X(p), Y(e["h"])), r, "el"))
                out += [("line", (X(p) - r * 1.6, Y(e["h"])), (X(p) + r * 1.6, Y(e["h"])), "thin"), ("line", (X(p), Y(e["h"]) - r * 1.6), (X(p), Y(e["h"]) + r * 1.6), "thin")]
            label = "%s · H=%d" % (e["label"], round(e["h"])) if known else "%s · גובה לתיאום" % e["label"]
            h = e["h"] if known else H
            half = len(label) * txt * 0.8 * 0.3
            row = next((i for i, right in enumerate(rows) if X(e["a"]) - half > right + txt * 0.6), len(rows))
            rows[row:row + 1] = [X(e["a"]) + half]
            # over the ceiling line when the element is close to it, as a leader from the circle
            ly = max(Y(h) + max(e["d"] / 2 * k, 0.6) + txt * 1.2, Y(H) + txt * 1.0) + row * txt * 1.15
            out.append(("text", label, (X(e["a"]), ly), txt * 0.8, "c", "el"))
            if ly - Y(h) > txt * 1.6:
                out.append(("line", (X(e["a"]), Y(h) + max(e["d"] / 2 * k, 0.6)), (X(e["a"]), ly - txt * 0.45), "dim"))
            # the distance from the left end, on a dimension line under the floor
            dy = Y(0) - txt * (1.6 + 1.5 * (j % 3))
            out += [("line", (X(0), dy), (X(e["a"]), dy), "dim"), ("line", (X(e["a"]), dy - txt * 0.4), (X(e["a"]), Y(0)), "dim"),
                    ("text", "%d" % round(e["a"]), (X(e["a"] / 2), dy + txt * 0.55), txt * 0.75, "c", "dim")]
    return scale, _dashed(out)


def _dashed(out, dash=2.0, gap=1.2):
    """Dashed lines ("dash", "omer") as short segments: the same on an AutoCAD layout and on the PDF, whatever linetypes
    the architect's drawing has."""
    res = []
    for s in out:
        if s[0] != "line" or s[3] not in ("dash", "omer"):
            res.append(s)
            continue
        (xa, ya), (xb, yb), kind = s[1], s[2], s[3]
        n = ((xb - xa) ** 2 + (yb - ya) ** 2) ** 0.5
        t = 0.0
        while t < n:
            u = min(n, t + dash)
            res.append(("line", (xa + (xb - xa) * t / n, ya + (yb - ya) * t / n), (xa + (xb - xa) * u / n, ya + (yb - ya) * u / n), "omer" if kind == "omer" else "grey"))
            t = u + gap
    return res
