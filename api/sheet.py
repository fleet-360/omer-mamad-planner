"""The submission sheet: a PDF the architect can hand on, next to the DXF.

Page 1 sums up the project and the full compliance report, each check with its source. Then one A3 page per ממ״ד:
the architect's own drawing around the room, cut out as vector at a standard scale, with the placed elements exactly
as in the DXF (they are drawn into the same document first: api/dxf.py draw), the table of elements (wall, distance
from the corner, height) and the room's own checks, and a title block.

build(doc, place, k, items, sheet) -> PDF bytes. `place` and `k` are the ones api/dxf.py draw was given; `sheet` is
what the browser knows (src/app/OmerApp.jsx sheetOf): project details, rooms (box in the elements' own units, y down),
check rows. Hebrew is set in Rubik (SIL Open Font License 1.1, from public/fonts), right to left.
"""
import re
import html, math, time
from pathlib import Path

import fitz
from ezdxf import bbox
from ezdxf.addons.drawing import Frontend, RenderContext, layout
from ezdxf.addons.drawing.config import BackgroundPolicy, ColorPolicy, Configuration
from ezdxf.addons.drawing.pymupdf import PyMuPdfBackend

FONTS = fitz.Archive(str(Path(__file__).parent / "_data" / "fonts"))
CSS = """
@font-face { font-family: R; src: url(Rubik-400.ttf); }
@font-face { font-family: R; font-weight: bold; src: url(Rubik-600.ttf); }
* { font-family: R; font-size: 8pt; color: #1A1A17; line-height: 1.35; }
h1 { font-size: 15pt; font-weight: bold; margin: 0 0 2pt 0; }
h2 { font-size: 10pt; font-weight: bold; margin: 8pt 0 3pt 0; }
p { margin: 0 0 2pt 0; }
table { border-collapse: collapse; width: 100%; }
td, th { border: 0.5pt solid #B8B6AE; padding: 2pt 3pt; text-align: right; vertical-align: top; }
th { background-color: #EFEDE7; font-weight: bold; }
td.n { text-align: center; }
.muted { color: #6B6A63; font-size: 7pt; }
.bad { color: #C92A2A; font-weight: bold; }
.warn { color: #D9480F; font-weight: bold; }
.ok { color: #2F6F4E; font-weight: bold; }
"""
A3 = fitz.paper_rect("a3-l")  # 1190.55 x 841.89 pt
M = 24                        # page margin, pt
SIDE = 340                    # the information column, pt
SCALES = (20, 25, 50, 75, 100, 200)
RENDER = 50                   # the drawing is rendered once at 1:50 and cut out per room
MAX_PAGES = 40


def _esc(v):
    return html.escape(str(v if v is not None else "—"))


_ROW = re.compile(r"<tr>(.*?)</tr>", re.S)
_CELL = re.compile(r"<(td|th)\b[^>]*>.*?</\1>", re.S)


def _rtl_tables(body):
    """MuPDF lays table columns out left to right whatever the direction: the cells of each row are written in reverse,
    so that the first column stands on the right, as a Hebrew reader expects."""
    return _ROW.sub(lambda m: "<tr>" + "".join(reversed([c.group(0) for c in _CELL.finditer(m.group(1))])) + "</tr>", body)


def _box(page, rect, body, size=None):
    """Right-to-left HTML into rect; shrinks to fit. -> how much of rect it used (pt)."""
    spare, _ = page.insert_htmlbox(rect, f'<div dir="rtl">{_rtl_tables(body)}</div>', css=CSS + (f"* {{ font-size: {size}pt; }}" if size else ""), archive=FONTS, scale_low=0.5)
    return rect.height - spare if spare >= 0 else rect.height


def _render(doc):
    """The whole drawing as one vector PDF page at 1:50, and the mapping drawing units -> its points.
    Two marks just outside the drawing fix the page's extents, so the mapping is exact."""
    msp = doc.modelspace()
    ext = bbox.extents(msp, fast=True)
    if not ext.has_data:
        raise ValueError("empty drawing")
    pad = max(ext.size.x, ext.size.y) * 0.04
    x0, y0, x1, y1 = ext.extmin.x - pad, ext.extmin.y - pad, ext.extmax.x + pad, ext.extmax.y + pad
    marks = [msp.add_point((x0, y0), dxfattribs={"color": 7}), msp.add_point((x1, y1), dxfattribs={"color": 7})]
    marks += [msp.add_line((x0, y0), (x0 + 1e-3, y0), dxfattribs={"color": 7}), msp.add_line((x1, y1), (x1 - 1e-3, y1), dxfattribs={"color": 7})]
    backend = PyMuPdfBackend()
    config = Configuration(background_policy=BackgroundPolicy.WHITE, color_policy=ColorPolicy.COLOR)
    Frontend(RenderContext(doc), backend, config=config).draw_layout(msp, finalize=True)
    for e in marks:
        msp.delete_entity(e)
    return backend, (x0, y0, x1, y1)


def _plan_pdf(doc, cm_per_unit):
    backend, (x0, y0, x1, y1) = _render(doc)
    mm = lambda units: units * cm_per_unit * 10 / RENDER  # noqa: E731
    page = layout.Page(mm(x1 - x0), mm(y1 - y0), layout.Units.mm, margins=layout.Margins.all(0))
    src = fitz.open("pdf", backend.get_pdf_bytes(page, settings=layout.Settings(fit_page=True)))
    s = src[0].rect.width / (x1 - x0)
    return src, (lambda x, y: (fitz.Point((x - x0) * s, (y1 - y) * s)))


def _scale(clip, target):
    """The largest standard scale at which clip fits target. clip is at 1:RENDER. -> (scale, rect inside target)"""
    f = min(target.width / clip.width, target.height / clip.height)
    scale = next((sc for sc in SCALES if RENDER / sc <= f), SCALES[-1])
    w, h = clip.width * RENDER / scale, clip.height * RENDER / scale
    c = (target.tl + target.br) / 2
    return scale, fitz.Rect(c.x - w / 2, c.y - h / 2, c.x + w / 2, c.y + h / 2)


def _revs(sheet):
    """The revision table: each revision, its date, and what changed in it (revision clouds mark it on the plan)."""
    revs = [r for r in (sheet.get("revs") or []) if isinstance(r, dict)][-6:]
    if not revs:
        return ""
    return ("<h2>טבלת עדכונים</h2><table><tr><th>גרסה</th><th>תאריך</th><th>תיאור השינוי</th></tr>"
            + "".join(f"<tr><td class='n'>{_esc(str(r.get('rev') or '')[:6])}</td><td class='n'>{_esc(str(r.get('date') or '')[:12])}</td><td>{_esc(str(r.get('text') or '')[:70])}</td></tr>" for r in revs)
            + "</table>")


def _title(page, sheet, rect, what, scale=None, n=None, of=None):
    p = sheet.get("project") or {}
    rows = [("פרויקט", p.get("name")), ("כתובת", p.get("address")), ("משרד אדריכלים", p.get("office")), ("יזם", p.get("developer")),
            ("שרטוט", sheet.get("file")), ("תוכן הגיליון", what), ("קנה מידה", f"1:{scale}" if scale else "—"),
            ("תאריך", sheet.get("date")), ("גרסה", sheet.get("rev")), ("גיליון", f"{n} מתוך {of}" if n else "—")]
    body = "<table>" + "".join(f"<tr><th>{_esc(a)}</th><td>{_esc(b)}</td></tr>" for a, b in rows) + "</table>"
    body += "<p class='muted'>התקן עומר · תכנון מעברים בממ״ד · אורנים מערכות מיגון</p>"
    _box(page, rect, body)


def _level(lv, acked=False):
    if lv == 0 and acked:  # a warning the architect checked and approved on the review screen
        return "<span class='warn'>אזהרה</span><br/><span class='muted'>אושר על ידי האדריכל</span>"
    return ("<span class='bad'>חוסם</span>" if lv < 0 else "<span class='warn'>אזהרה</span>" if lv == 0 else "<span class='ok'>תקין</span>")


def _frame(page):
    page.draw_rect(A3 + (M - 8, M - 8, -(M - 8), -(M - 8)), color=(0.1, 0.1, 0.09), width=0.8)


def _summary(out, sheet, items, pages, rooms):
    page = out.new_page(width=A3.width, height=A3.height)
    _frame(page)
    p = sheet.get("project") or {}
    rows = sheet.get("rows") or []
    blocks, warns = sum(1 for r in rows if r.get("level", 1) < 0), sum(1 for r in rows if r.get("level", 1) == 0)
    head = (f"<h1>תכנון מעברים בממ״ד · {_esc(p.get('name') or sheet.get('file'))}</h1>"
            f"<p>{len(rooms)} ממ״דים · {len(items)} רכיבים · {blocks} בדיקות חוסמות · {warns} אזהרות</p>"
            f"<p class='muted'>{_esc(sheet.get('ceiling'))}</p>")
    used = _box(page, fitz.Rect(M, M, A3.width - M - SIDE - 16, M + 70), head)
    report = "<h2>דוח תאימות לתקנות פיקוד העורף</h2><table><tr><th>מצב</th><th>בדיקה</th><th>פירוט</th><th>מקור</th><th>ממ״ד</th></tr>"
    report += "".join(f"<tr><td>{_level(r.get('level', 1), r.get('acked'))}</td><td>{_esc(r.get('title'))}</td><td>{_esc(r.get('text'))}</td><td class='muted'>{_esc(r.get('source') or '')}</td><td class='n'>{_esc(r.get('apts'))}</td></tr>" for r in rows[:80])
    report += "</table><p class='muted'>הבדיקה אוטומטית, לפי אוגדן ההנחיות לתכנון אדריכלי למרחבים מוגנים של פיקוד העורף (ספטמבר 2024), הנחיית ענף הנדסה לאוורור וסינון (ספטמבר 2025) ורשימת המוצרים המאושרים (יוני 2026). היא אינה מחליפה את אישור הרשות המוסמכת.</p>"
    _box(page, fitz.Rect(M, M + used + 6, A3.width - M - SIDE - 16, A3.height - M), report)
    side = fitz.Rect(A3.width - M - SIDE, M, A3.width - M, A3.height - M)
    listing = "<h2>הממ״דים בגיליון</h2><table><tr><th>ממ״ד</th><th>מידות (ס״מ)</th><th>רכיבים</th><th>גיליון</th></tr>"
    listing += "".join(f"<tr><td>{_esc(r.get('name'))}</td><td class='n'>{_esc(r.get('size') or str(round(r['w'])) + '/' + str(round(r['d'])))}</td><td class='n'>{sum(1 for e in items if e.get('room') == r.get('name'))}</td><td class='n'>{pages.get(r.get('id'), '—')}</td></tr>" for r in rooms)
    listing += "</table>"
    legend = ("<h2>מקרא</h2><p>שרוול: מלבן לרוחב הקיר, עם ציר הצינור · התקן עומר: מלבן מלא על פני הקיר הפנימיים, 110 × 20 ס״מ · "
              "קו מידה: מהפינה הקרובה למרכז הרכיב, מפני הבטון · H: גובה המרכז מפני הריצוף; בעומר גם המרחק מתחתית התקרה. "
              "רכיב באדום מפר כלל, בכתום אזהרה.</p>")
    used = _box(page, fitz.Rect(side.x0, side.y0, side.x1, side.y1 - 230), listing + legend + _revs(sheet))
    _title(page, sheet, fitz.Rect(side.x0, side.y1 - 220, side.x1, side.y1), "ריכוז ודוח תאימות", n=1, of=max(pages.values(), default=1) + (1 if sheet.get("elev") else 0))


def _room_page(out, sheet, room, items, src, at, n, of):
    page = out.new_page(width=A3.width, height=A3.height)
    _frame(page)
    area = fitz.Rect(M, M + 22, A3.width - M - SIDE - 16, A3.height - M)
    pad = max(110.0, 0.35 * max(room["w"], room["d"]))  # cm of the plan around the room
    a, b = at(room["x0"] - pad, room["y0"] + pad), at(room["x1"] + pad, room["y1"] - pad)
    clip = fitz.Rect(min(a.x, b.x), min(a.y, b.y), max(a.x, b.x), max(a.y, b.y)) & src[0].rect
    scale, target = _scale(clip, area)
    page.show_pdf_page(target, src, 0, clip=clip)
    page.draw_rect(target, color=(0.55, 0.54, 0.51), width=0.4)
    _box(page, fitz.Rect(M, M, area.x1, M + 20), f"<h1>{_esc(room.get('name'))} · {_esc(room.get('size') or str(round(room['w'])) + '/' + str(round(room['d'])))} ס״מ · קנ״מ 1:{scale}</h1>")
    side = fitz.Rect(A3.width - M - SIDE, M, A3.width - M, A3.height - M)
    mine = [e for e in items if e.get("room") == room.get("name")]
    table = ("<h2>רכיבי הממ״ד</h2><table><tr><th>רכיב</th><th>קוד</th><th>קיר</th><th>מהפינה</th><th>גובה מרכז</th><th>מתחת לתקרה</th></tr>"
             + "".join(f"<tr><td>{_esc(e.get('name'))}</td><td class='n'>{_esc(e.get('code'))}</td><td>{_esc(e.get('wall') or '—')}</td>"
                       f"<td class='n'>{_esc(e.get('cm', '—'))}</td><td class='n'>{_esc(e.get('h', '—'))}</td><td class='n'>{_esc(e.get('below', '—'))}</td></tr>" for e in mine)
             + "</table><p class='muted'>כל המידות בס״מ. המרחק מהפינה נמדד לאורך פני הבטון; הגובה ממפלס הריצוף הגמור.</p>")
    mine_rows = [r for r in sheet.get("rows") or [] if r.get("level", 1) < 1 and room.get("short") in str(r.get("apts", "")).split(" · ")]
    checks = "<h2>בדיקות</h2>" + ("<table>" + "".join(f"<tr><td>{_level(r['level'], r.get('acked'))}</td><td>{_esc(r.get('title'))}: {_esc(r.get('text'))}<br/><span class='muted'>{_esc(r.get('source') or '')}</span></td></tr>" for r in mine_rows) + "</table>"
                                  if mine_rows else "<p class='ok'>כל הבדיקות עברו.</p>")
    _box(page, fitz.Rect(side.x0, side.y0, side.x1, side.y1 - 230), table + checks + _revs(sheet))
    _title(page, sheet, fitz.Rect(side.x0, side.y1 - 220, side.x1, side.y1), "פרט ממ״ד · " + str(room.get("name")), scale, n, of)


MM = 72 / 25.4
_HEB = re.compile(r"[\u0590-\u05FF]")
COLORS = {"wall": (0.1, 0.1, 0.09), "thin": (0.35, 0.34, 0.32), "grey": (0.55, 0.54, 0.51), "open": (0.35, 0.34, 0.32), "dim": (0.3, 0.3, 0.3),
          "el": (0.2, 0.33, 0.85), "omer": (0.2, 0.33, 0.85), "head": (0.1, 0.1, 0.09)}
WIDTHS = {"wall": 1.6, "thin": 0.45, "grey": 0.45, "open": 0.7, "dim": 0.35, "el": 0.9, "omer": 0.6}


_FONT_DIR = Path(__file__).parent / "_data" / "fonts"
_ELEV_FONTS = (fitz.Font(fontfile=str(_FONT_DIR / "Rubik-400.ttf")), fitz.Font(fontfile=str(_FONT_DIR / "Rubik-600.ttf")))


def _visual(text):
    """Hebrew as PDF text wants it, in display order: the same turn api/dxf.py logical() makes the other way."""
    import dxf
    return dxf.logical(text)


def _elev_page(out, sheet, room, n, of):
    """The room's four walls seen from inside (api/elev.py), on the left of the page; the title block on the right."""
    import elev
    page = out.new_page(width=A3.width, height=A3.height)
    _frame(page)
    page.insert_font(fontname="rubik", fontfile=str(_FONT_DIR / "Rubik-400.ttf"))
    page.insert_font(fontname="rubik-b", fontfile=str(_FONT_DIR / "Rubik-600.ttf"))
    x1 = (A3.width - M - SIDE - 16) / MM
    scale, shapes = elev.shapes(room, M / MM, M / MM, x1, (A3.height - M - 22) / MM, 3.0)
    Y = lambda y: A3.height - y * MM  # noqa: E731  mm, y up -> pt, y down
    for s in shapes:
        if s[0] == "line":
            page.draw_line(fitz.Point(s[1][0] * MM, Y(s[1][1])), fitz.Point(s[2][0] * MM, Y(s[2][1])), color=COLORS.get(s[3]), width=WIDTHS.get(s[3], 0.5))
        elif s[0] == "circle":
            page.draw_circle(fitz.Point(s[1][0] * MM, Y(s[1][1])), s[2] * MM, color=COLORS["el"], fill=(1, 1, 1), width=0.9)
        else:
            text, (x, y), h, align, kind = s[1], s[2], s[3], s[4], s[5]
            size = h * MM * 1.15
            # one embedded font for every label: an HTML box per label would embed the font each time
            bold = kind == "head"
            font = _ELEV_FONTS[1 if bold else 0]
            if not _HEB.search(text):
                font = None
            shown = _visual(text) if font else text
            tw = (font.text_length(shown, fontsize=size) if font else fitz.get_text_length(shown, fontname="helv", fontsize=size))
            left = x * MM - (tw / 2 if align == "c" else tw if align == "r" else 0)
            page.insert_text(fitz.Point(left, Y(y) + size * 0.35), shown, fontname=("rubik-b" if bold else "rubik") if font else "helv", fontsize=size,
                             color=COLORS.get(kind, COLORS["thin"]))
    _box(page, fitz.Rect(M, M, A3.width - M - SIDE - 16, M + 20), f"<h1>פריסות קירות · {_esc(room.get('room'))} · קנ״מ 1:{scale}</h1>")
    side = fitz.Rect(A3.width - M - SIDE, M, A3.width - M, A3.height - M)
    legend = ("<h2>פריסות</h2><p>כל קיר כפי שהוא נראה מתוך הממ״ד. עיגול: צינור בקוטרו, עם הקוד והגובה של מרכזו מפני הריצוף. "
              "המספר מתחת לרצפה: המרחק מקצה הקיר השמאלי, בס״מ. מלבן מקווקו: גוף התקן העומר.</p>"
              f"<p class='warn'>{_esc('לבדיקה: גיליון הפריסות נוסף לנוחות האדריכל, ועוד לא אומת מול דרישות ההגשה. גובה אדן החלון אינו נקרא מהשרטוט ומסומן בקו מקווקו (90 ס״מ).')}</p>")
    _box(page, fitz.Rect(side.x0, side.y0, side.x1, side.y1 - 230), legend + _revs(sheet))
    _title(page, sheet, fitz.Rect(side.x0, side.y1 - 220, side.x1, side.y1), "פריסות קירות · " + str(room.get("room")), scale, n, of)


def build(doc, place, k, items, sheet):
    """-> PDF bytes. k = drawing units per cm."""
    t = time.time()
    rooms = []
    for r in (sheet.get("rooms") or [])[:MAX_PAGES]:
        (x0, y0), (x1, y1) = place({"x": r["x"], "y": r["y"]}), place({"x": r["x"] + r["w"], "y": r["y"] + r["d"]})
        # back to cm, y up, for the cut-out: the plan's units are drawing units here
        cx0, cx1, cy0, cy1 = min(x0, x1) / k, max(x0, x1) / k, max(y0, y1) / k, min(y0, y1) / k
        rooms.append({**r, "x0": cx0, "x1": cx1, "y0": cy0, "y1": cy1, "w": cx1 - cx0, "d": cy0 - cy1})  # w, d in cm
    src, at_units = _plan_pdf(doc, 1 / k)
    at = lambda x, y: at_units(x * k, y * k)  # noqa: E731  cm -> points on the rendered page
    out = fitz.open()
    import elev
    walls = {e["room"]: e for e in elev.clean(sheet.get("elev"))}
    per = 2 if walls else 1  # with elevations, each room has two pages: its plan, then its walls
    pages = {r.get("id"): 2 + per * i for i, r in enumerate(rooms)}
    of = 1 + per * len(rooms)
    _summary(out, sheet, items, pages, rooms)
    for i, r in enumerate(rooms):
        _room_page(out, sheet, r, items, src, at, 2 + per * i, of)
        if walls.get(r.get("name")):
            _elev_page(out, sheet, walls[r.get("name")], 3 + per * i, of)
    out.set_metadata({"title": "תכנון מעברים בממ״ד · " + str((sheet.get("project") or {}).get("name") or sheet.get("file") or ""), "creator": "התקן עומר", "producer": "PyMuPDF"})
    # each label page and HTML box embeds Rubik again: one subset of each font for the whole file (~1 MB less on 5 rooms)
    try:
        out.subset_fonts()
    except Exception as ex:  # an older PyMuPDF: the file is only bigger
        print(f"[sheet] subset_fonts: {ex}", file=__import__("sys").stderr)
    data = out.tobytes(garbage=3, deflate=True)
    print(f"[sheet] {len(rooms)} rooms, {len(data) // 1024} KB, {time.time() - t:.1f}s", file=__import__("sys").stderr)
    return data
