"""Print sheets inside the exported DXF/DWG, as AutoCAD layouts: one A3 sheet for the whole floor and one for each
protected space, at a standard scale, with the elements' table, the legend and the title block (as in api/sheet.py's PDF),
and a file with the OMER layers only, to attach to the architect's own drawing as an XREF.

Hebrew goes through api/dxf.py mtext, in the order AutoCAD shows it.
"""
import re
import textwrap

import ezdxf
from ezdxf.enums import TextEntityAlignment as AL

W, H, M = 420.0, 297.0, 10.0  # A3 landscape, mm; margin
SIDE = 128.0  # the column of tables on the right of the sheet
SCALES = (20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500)
TXT = 2.6  # mm on paper
INK, GREY, LINE = 7, 8, 9
MAX_SHEETS = 40
BAD_NAME = re.compile(r'[<>/\\":;?*|,=`]')


def _style(doc):
    if "OMER" not in doc.styles:
        doc.styles.new("OMER", dxfattribs={"font": "arial.ttf"})
    return "OMER"


def _layer(doc):
    if "OMER-SHEET" not in doc.layers:
        doc.layers.add("OMER-SHEET", color=INK)
    return "OMER-SHEET"


class Paper:
    """Drawing on one layout in mm, y up from the sheet's bottom left corner."""

    def __init__(self, doc, lay):
        self.lay, self.style, self.layer = lay, _style(doc), _layer(doc)

    def text(self, s, x, y, h=TXT, align=AL.MIDDLE_RIGHT, color=INK):
        """As MTEXT: its place is one point and how the text hangs on it. A TEXT also stores where its left end falls, which
        the converter to DWG does not work out, so AutoCAD drew every right-aligned text out of the sheet."""
        import dxf
        t = self.lay.add_mtext("\\W0.92;" + dxf.mtext(str(s if s is not None else "—")), dxfattribs={"style": self.style, "layer": self.layer, "color": color, "char_height": h,
                                                              "attachment_point": {AL.MIDDLE_LEFT: 4, AL.MIDDLE_CENTER: 5, AL.MIDDLE_RIGHT: 6}[align]})
        t.set_location((x, y))
        return t

    def line(self, a, b, color=INK, lw=25):
        self.lay.add_line(a, b, dxfattribs={"layer": self.layer, "color": color, "lineweight": lw})

    def rect(self, x0, y0, x1, y1, color=INK, lw=25):
        self.lay.add_lwpolyline([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], close=True, dxfattribs={"layer": self.layer, "color": color, "lineweight": lw})

    def table(self, x0, x1, top, head, rows, widths, h=TXT, title=None):
        """Columns from right to left, as the sheet is read. widths: parts of (x1 - x0). -> the y under it."""
        y = top
        if title:
            self.text(title, x1, y - h * 0.9, h * 1.25, color=INK)
            y -= h * 2.6
        row_h = h * 2.0
        total = sum(widths)
        edges = [x1]
        for w in widths:
            edges.append(edges[-1] - (x1 - x0) * w / total)
        for r, cells in enumerate([head] + rows):
            yb = y - row_h
            for c, v in enumerate(cells):
                right, left = edges[c], edges[c + 1]
                num = r > 0 and re.fullmatch(r"[-0-9 ./()=HR+]+", str(v or "")) is not None
                if num:
                    self.text(v, (right + left) / 2, (y + yb) / 2, h, AL.MIDDLE_CENTER, GREY if r == 0 else INK)
                else:
                    self.text(v, right - h * 0.5, (y + yb) / 2, h, AL.MIDDLE_RIGHT, GREY if r == 0 else INK)
            self.line((x0, yb), (x1, yb), LINE if r else INK, 13 if r else 25)
            y = yb
        return y


def _bbox(place, x, y, w, d):
    (ax, ay), (bx, by) = place({"x": x, "y": y}), place({"x": x + w, "y": y + d})
    return min(ax, bx), min(ay, by), max(ax, bx), max(ay, by)


def _scale(box, k, vw, vh):
    """The smallest standard scale at which box (drawing units) fits a viewport of vw x vh mm. k = units per cm."""
    bw, bh = (box[2] - box[0]) / k * 10, (box[3] - box[1]) / k * 10  # mm, real
    for s in SCALES:
        if bw / s <= vw and bh / s <= vh:
            return s
    return SCALES[-1]


def _title(p, sheet, what, scale, n, of, x0, x1, y0):
    pr = sheet.get("project") or {}
    rev = str(sheet.get("rev") or "")
    rows = [("פרויקט", pr.get("name")), ("כתובת", pr.get("address")), ("משרד אדריכלים", pr.get("office")), ("יזם", pr.get("developer")),
            ("שרטוט", sheet.get("file")), *([("מיזוג", str(sheet["hvac"])[:80])] if sheet.get("hvac") else []), ("תוכן הגיליון", what), ("קנה מידה", "1:%d" % scale if scale else "—"),
            ("תאריך", sheet.get("date")), ("גרסה", ("R" + rev) if rev else "—"), ("גיליון", "%d מתוך %d" % (n, of))]
    row_h, top = TXT * 2.0, y0 + TXT * 2.0 * (len(rows) + 1.6)
    p.rect(x0, y0, x1, top, INK, 35)
    split = x1 - (x1 - x0) * 0.36
    y = top
    for a, b in rows:
        yb = y - row_h
        p.text(a, x1 - TXT * 0.6, (y + yb) / 2, TXT * 0.9, AL.MIDDLE_RIGHT, GREY)
        p.text(b or "—", split - TXT * 0.6, (y + yb) / 2, TXT, AL.MIDDLE_RIGHT, INK)
        p.line((x0, yb), (x1, yb), LINE, 13)
        y = yb
    p.line((split, top), (split, y), LINE, 13)
    p.text("התקן עומר · תכנון מעברים בממ״ד · אורנים מערכות מיגון", x1 - TXT * 0.6, y0 + TXT * 0.9, TXT * 0.85, AL.MIDDLE_RIGHT, GREY)
    return top


def _revs(p, sheet, x0, x1, top):
    """The revision table over the title block: each revision, its date, and what changed in it. -> the new top."""
    revs = [r for r in (sheet.get("revs") or []) if isinstance(r, dict)][-6:]
    if not revs:
        return top
    h = TXT * 0.85
    start = top + h * 2.6 + (len(revs) + 1) * h * 2.0 + 2
    p.table(x0, x1, start, ["גרסה", "תאריך", "תיאור השינוי"], [[str(r.get("rev") or "")[:6], str(r.get("date") or "")[:12], str(r.get("text") or "")[:70]] for r in revs],
            [1, 1.5, 5], h=h, title="טבלת עדכונים")
    return start


LEGEND = ["מקרא",
          "שרוול: מלבן לרוחב הקיר, עם ציר הצינור",
          "התקן עומר: מלבן מלא על פני הקיר הפנימיים, 90 × 20 ס״מ",
          "קו מידה: מהפינה הקרובה למרכז הרכיב, מפני הבטון",
          "H: גובה המרכז מפני הריצוף; בעומר גם המרחק מתחתית התקרה",
          "כל המידות בס״מ"]


def given(room):
    """The names of the elements the architect marked as already in this room."""
    return [str(t)[:40] for t in room.get("given")[:6]] if isinstance(room.get("given"), list) else []


DEVS = ("L", "R", "S")
COUNT_HEAD = [*DEVS, "טרם נקבע", "סה״כ"]


def device(room):
    """The version of the Omer to order for this room, for the list of rooms. "—" when no Omer was placed in it."""
    d = room.get("dev")
    return d if d in DEVS else "טרם נקבע" if d == "" else "—"


def device_count(rooms):
    """How many of each version, under COUNT_HEAD, as in Oren's order tables. [] when no Omer was placed."""
    got = [device(r) for r in rooms if device(r) != "—"]
    return [str(got.count(d)) for d in COUNT_HEAD[:-1]] + [str(len(got))] if got else []


def guide_title(e):
    """Over the installation lines of one element (src/app/rules.js omerNote, CABLE_NOTE)."""
    return "הנחיות להתקנת העומר" if e.get("code") == "OM-UNIT" else "הנחיות · " + str(e.get("name") or "")[:40]


def left_out(sheet):
    """What the sheets say about the rooms whose plan the architect rejected: they are not in the file. '' when there are none."""
    names = [str(t)[:40] for t in sheet["left"][:MAX_SHEETS]] if isinstance(sheet.get("left"), list) else []
    return "לא נכלל בנספח, התכנון נדחה: " + ", ".join(names) if names else ""


def _legend(p, x1, top):
    y = top
    for i, s in enumerate(LEGEND):
        p.text(s, x1, y - TXT, TXT * (1.25 if i == 0 else 0.95), AL.MIDDLE_RIGHT, INK if i == 0 else GREY)
        y -= TXT * (2.6 if i == 0 else 1.8)
    return y


def _new_layout(doc, name, taken):
    name = BAD_NAME.sub(" ", name).strip()[:60] or "OMER"
    base, i = name, 2
    while name in taken or name in doc.layouts:
        name, i = "%s (%d)" % (base, i), i + 1
    taken.add(name)
    lay = doc.layouts.new(name)
    lay.page_setup(size=(W, H), margins=(0, 0, 0, 0), units="mm", device="DWG To PDF.pc3", name="ISO_full_bleed_A3_(420.00_x_297.00_MM)")
    for e in list(lay.query("VIEWPORT"))[1:]:  # a viewport ezdxf may add for the whole model: ours replaces it
        lay.delete_entity(e)
    return lay


def _sheet(doc, lay, sheet, k, box, heading, what, n, of, side_fill):
    p = Paper(doc, lay)
    p.rect(M, M, W - M, H - M, INK, 50)
    vx0, vx1, vy0, vy1 = M + 4, W - M - SIDE - 8, M + 4, H - M - 14
    scale = _scale(box, k, vx1 - vx0, vy1 - vy0)
    vw, vh = vx1 - vx0, vy1 - vy0
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    vp = lay.add_viewport(center=((vx0 + vx1) / 2, (vy0 + vy1) / 2), size=(vw, vh), view_center_point=(cx, cy),
                          view_height=vh * scale / 10 * k, dxfattribs={"layer": p.layer})
    vp.dxf.flags = vp.dxf.flags | 16384  # display locked: the scale stays as printed
    p.rect(vx0, vy0, vx1, vy1, LINE, 13)
    p.text("%s · קנ״מ 1:%d" % (heading, scale), vx1, H - M - 7, TXT * 1.5)
    sx0, sx1 = W - M - SIDE, W - M - 3
    p.line((sx0 - 4, M), (sx0 - 4, H - M), INK, 25)
    tb = _title(p, sheet, what, scale, n, of, sx0, sx1, M + 3)
    tb = _revs(p, sheet, sx0, sx1, tb)
    side_fill(p, sx0, sx1, H - M - 4, tb + 6)
    return scale


ELEV_COLOR = {"wall": (INK, 50), "thin": (LINE, 13), "grey": (GREY, 13), "open": (GREY, 18), "dim": (GREY, 9), "el": (5, 25), "omer": (5, 13)}


def _elev_sheet(doc, lay, sheet, room, n, of):
    """The room's four walls seen from inside (api/elev.py), drawn on the layout itself in mm, at their own scale."""
    import elev
    p = Paper(doc, lay)
    p.rect(M, M, W - M, H - M, INK, 50)
    vx1 = W - M - SIDE - 8
    scale, shapes = elev.shapes(room, M + 4, M + 4, vx1, H - M - 14, TXT)
    for s in shapes:
        if s[0] == "line":
            c, lw = ELEV_COLOR.get(s[3], (LINE, 13))
            p.line(s[1], s[2], c, lw)
        elif s[0] == "circle":
            lay.add_circle(s[1], s[2], dxfattribs={"layer": p.layer, "color": 5, "lineweight": 25})
        else:
            align = {"c": AL.MIDDLE_CENTER, "r": AL.MIDDLE_RIGHT, "l": AL.MIDDLE_LEFT}[s[4]]
            p.text(s[1], s[2][0], s[2][1], s[3], align, 5 if s[5] in ("el", "omer") else GREY if s[5] in ("grey", "dim") else INK)
    p.text("פריסות קירות · %s · קנ״מ 1:%d" % (room.get("room"), scale), vx1, H - M - 7, TXT * 1.5)
    sx0, sx1 = W - M - SIDE, W - M - 3
    p.line((sx0 - 4, M), (sx0 - 4, H - M), INK, 25)
    tb = _title(p, sheet, "פריסות קירות · %s" % room.get("room"), scale, n, of, sx0, sx1, M + 3)
    tb = _revs(p, sheet, sx0, sx1, tb)
    y = H - M - 4
    for i, line in enumerate(["פריסות", "כל קיר כפי שהוא נראה מתוך הממ״ד.", "עיגול: צינור בקוטרו, עם השם והגובה של מרכזו.",
                              "המספר מתחת לרצפה: המרחק מקצה הקיר השמאלי, בס״מ.", "מלבן מקווקו: גוף התקן העומר.",
                              ] + elev.note(room).split(". ")):
        p.text(line, sx1, y - TXT, TXT * (1.25 if i == 0 else 0.95), AL.MIDDLE_RIGHT, INK if i == 0 else GREY)
        y -= TXT * (2.6 if i == 0 else 1.8)


def add(doc, place, k, items, sheet):
    """Layouts for the floor and for each room in sheet["rooms"] (boxes in the elements' units). k = drawing units per cm."""
    rooms = [r for r in (sheet.get("rooms") or [])[:MAX_SHEETS] if all(isinstance(r.get(a), (int, float)) for a in ("x", "y", "w", "d"))]
    if not rooms:
        return 0
    boxes = []
    for r in rooms:
        x0, y0, x1, y1 = _bbox(place, r["x"], r["y"], r["w"], r["d"])
        pad = max(110.0, 0.35 * max((x1 - x0), (y1 - y0)) / k) * k
        boxes.append((x0 - pad, y0 - pad, x1 + pad, y1 + pad))
    whole = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    import elev
    walls = {e["room"]: e for e in elev.clean(sheet.get("elev"))}
    per = 2 if walls else 1  # with elevations, each room has two sheets: its plan, then its walls
    of, taken = 1 + per * len(rooms), set()
    empty = [n for n in doc.layouts.names() if n != "Model" and re.fullmatch(r"Layout\d+", n)
             and not [e for e in doc.layouts.get(n) if e.dxftype() != "VIEWPORT"]]

    def floor_side(p, x0, x1, top, bottom):
        rows = [[r.get("name"), r.get("size") or "%d/%d" % (round(r["w"]), round(r["d"])), str(sum(1 for e in items if e.get("room") == r.get("name"))), device(r), str(2 + per * i)]
                for i, r in enumerate(rooms)]
        y = p.table(x0, x1, top, ["ממ״ד", "מידות", "רכיבים", "סוג עומר", "גיליון"], rows, [2.6, 1.8, 1.3, 1.6, 1.2], title="הממ״דים בגיליון")
        if device_count(rooms):
            y = p.table(x0, x1, y - TXT * 1.5, COUNT_HEAD, [device_count(rooms)], [1, 1, 1, 1.6, 1.2], title="התקני עומר לפי סוג")
        for t in textwrap.wrap(left_out(sheet), 60):
            y -= TXT * 1.9
            p.text(t, x1, y, TXT, AL.MIDDLE_RIGHT, 1)
        _legend(p, x1, y - TXT * 2)

    pr = sheet.get("project") or {}
    lay = _new_layout(doc, "OMER כללי", taken)
    _sheet(doc, lay, sheet, k, whole, "תכנון מעברים בממ״ד · " + str(pr.get("name") or sheet.get("file") or ""), "ריכוז", 1, of, floor_side)
    for i, (r, box) in enumerate(zip(rooms, boxes)):
        mine = [e for e in items if e.get("room") == r.get("name")]

        def room_side(p, x0, x1, top, bottom, mine=mine):
            rows = [[e.get("name") or e.get("code"), e.get("code"), e.get("wall") or "—", _n(e.get("cm")), "לתיאום" if e.get("hOpen") else _n(e.get("h")), _n(e.get("below"))] for e in mine]
            rows += [[t, "קיים", "—", "—", "—", "—"] for t in given(r)]
            y = p.table(x0, x1, top, ["רכיב", "קוד", "קיר", "מהפינה", "גובה", "מתחת לתקרה"], rows, [3.2, 2.4, 1.3, 1.4, 1.2, 1.6], h=TXT * 0.92, title="רכיבי הממ״ד")
            for e in mine:  # how to install the Omer, in Oren's wording, and the cables
                lines = e.get("guide") if isinstance(e.get("guide"), list) else []
                for i, t in enumerate(([guide_title(e)] + [str(t)[:160] for t in lines[:6]]) if lines else []):
                    for part in textwrap.wrap(t, 62):  # two gas ways make a long line
                        y -= TXT * 1.7
                        p.text(part, x1, y, TXT * (1.0 if i == 0 else 0.9), AL.MIDDLE_RIGHT, INK)
            _legend(p, x1, y - TXT * 2)

        size = r.get("size") or "%d/%d" % (round(r["w"]), round(r["d"]))
        lay = _new_layout(doc, "OMER %s" % r.get("name"), taken)
        _sheet(doc, lay, sheet, k, box, "%s · %s ס״מ" % (r.get("name"), size), "פרט ממ״ד · %s" % r.get("name"), 2 + per * i, of, room_side)
        if walls.get(r.get("name")):
            _elev_sheet(doc, _new_layout(doc, "OMER פריסות %s" % r.get("name"), taken), sheet, walls[r.get("name")], 3 + per * i, of)
    for n in empty:  # an empty "Layout1" the converter left behind goes; an architect's own sheets stay
        doc.layouts.delete(n)
    return of


def _n(v):
    if v is None or v == "":
        return "—"
    try:
        return str(round(float(v)))
    except (TypeError, ValueError):
        return str(v)


def omer_only(doc, ours):
    """A new drawing with only the elements we drew (ours), at the same coordinates and units: to attach as an XREF.
    Oren's marks the converter copied from a PDF (OMER-NOTE and the like) stay out: they are his notes, not the plan."""
    from ezdxf.addons.importer import Importer
    out = ezdxf.new(doc.dxfversion, setup=False)
    out.header["$INSUNITS"] = doc.header.get("$INSUNITS", 5)
    out.header["$MEASUREMENT"] = doc.header.get("$MEASUREMENT", 1)
    imp = Importer(doc, out)
    imp.import_entities(ours, out.modelspace())
    imp.finalize()
    return out
